// Movie maker: turns photos into a video with Ken Burns pan & zoom, crossfades,
// optional title / end cards, dates and a generated soundtrack. Previewed live
// on a canvas and exported on this device in real time (canvas.captureStream +
// MediaRecorder, soundtrack audio mixed in). Nothing is uploaded.
//
// App modules load on demand (deps()), so the Ken Burns / timeline math below
// runs in node tests without a DOM.
import { MOODS, createSoundtrack, rng } from "./soundtrack.js";
import { pickMime, finishRecording, mediaOutputs, fmtTime, canRecordVideo } from "./video.js";

let D = null;
async function deps() {
  if (D) return D;
  const [core, library, render, ui] = await Promise.all([import("../core/core.js"), import("./library.js"), import("./render.js"), import("./ui.js")]);
  D = { core, library, render, ui };
  return D;
}

/* ------------------------------------------------------------ pure helpers */

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const MOVIE_ASPECTS = [["16:9", "16:9", 16 / 9], ["9:16", "9:16", 9 / 16], ["1:1", "1:1", 1]];
export const MOVIE_SIZES = [[720, "720p"], [1080, "1080p"]];
export const MAX_PHOTOS = 100;

// Output frame: `res` is the short side (720 / 1080). Even sizes for encoders.
export function movieSize(res = 1080, aspectId = "16:9") {
  const a = (MOVIE_ASPECTS.find((x) => x[0] === aspectId) || MOVIE_ASPECTS[0])[2];
  const even = (x) => Math.round(x / 2) * 2;
  return a >= 1 ? { W: even(res * a), H: even(res) } : { W: even(res), H: even(res / a) };
}

export const easeInOut = (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t));
export const lerpRect = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t });

// Largest centred rect with the output's shape inside a photo, in 0..1 photo units.
// srcAspect / outAspect are width / height in pixels.
export function baseRect(srcAspect, outAspect) {
  if (srcAspect > outAspect) { const w = outAspect / srcAspect; return { x: (1 - w) / 2, y: 0, w, h: 1 }; }
  const h = srcAspect / outAspect;
  return { x: 0, y: (1 - h) / 2, w: 1, h };
}

export const MOTIONS = ["in", "out", "left", "right", "up", "down"];
// Motion of photo `index`; never the same as the photo before it. Cards use negative indexes.
export function motionFor(seed, index) {
  const raw = (i) => Math.floor(rng(seed, "kb", i)() * MOTIONS.length);
  if (index < 0) return MOTIONS[raw(index)];
  let m = 0, prev = -1;
  for (let i = 0; i <= index; i++) {
    m = raw(i);
    if (m === prev) m = (m + 1 + Math.floor(rng(seed, "kb2", i)() * (MOTIONS.length - 1))) % MOTIONS.length;
    prev = m;
  }
  return MOTIONS[m];
}

// Start and end crop of a photo (0..1 photo units, always inside the photo and with
// the output's shape). zoom 0.15 = the close-up shows 1/1.15 of the full framing.
export function kenBurns({ seed = 1, index = 0, srcAspect = 1.5, outAspect = 16 / 9, zoom = 0.15 } = {}) {
  const base = baseRect(srcAspect, outAspect);
  const z = Math.max(0, Math.min(1, +zoom || 0));
  if (!z) return { motion: "none", from: { ...base }, to: { ...base } };
  const r = rng(seed, "kbpos", index);
  const s = 1 / (1 + z), sw = base.w * s, sh = base.h * s;
  const at = (ax, ay) => ({ x: base.x + (base.w - sw) * ax, y: base.y + (base.h - sh) * ay, w: sw, h: sh });
  const ax = 0.2 + 0.6 * r(), ay = 0.2 + 0.6 * r();
  const motion = motionFor(seed, index);
  const pair = {
    in: [base, at(ax, ay)], out: [at(ax, ay), base],
    left: [at(1, ay), at(0, ay)], right: [at(0, ay), at(1, ay)],
    up: [at(ax, 1), at(ax, 0)], down: [at(ax, 0), at(ax, 1)],
  }[motion];
  return { motion, from: { ...pair[0] }, to: { ...pair[1] } };
}

// Segments (optional title card, photos, optional end card) overlapping by the crossfade.
// → { segs: [{ type, index, start, dur }], fade, total }
export function buildTimeline({ count = 0, per = 4, fade = 1, title = false, end = false, cardDur = 3 } = {}) {
  const segs = [];
  if (title) segs.push({ type: "title", index: -1, dur: cardDur });
  for (let i = 0; i < count; i++) segs.push({ type: "photo", index: i, dur: per });
  if (end) segs.push({ type: "end", index: -1, dur: cardDur });
  const f = segs.length > 1 ? Math.max(0, Math.min(fade, ...segs.map((s) => s.dur / 2))) : 0;
  let t = 0;
  for (const s of segs) { s.start = Math.round(t * 1e6) / 1e6; t += s.dur - f; }
  const last = segs[segs.length - 1];
  return { segs, fade: f, total: last ? last.start + last.dur : 0 };
}

// Crossfade opacity of a segment starting at `start` (the first one is always opaque).
export const crossfadeAlpha = (t, start, fade, first = false) => (first || !fade ? 1 : clamp01((t - start) / fade));

// What to draw at time t, bottom to top: [{ seg, i, p (0..1 through the segment), alpha }]
export function layersAt(tl, t) {
  const out = [], n = tl.segs.length;
  tl.segs.forEach((s, i) => {
    const endT = s.start + s.dur;
    if (t >= s.start && (t < endT || (i === n - 1 && t <= endT))) out.push({ seg: s, i, p: clamp01((t - s.start) / s.dur), alpha: crossfadeAlpha(t, s.start, tl.fade, i === 0) });
  });
  return out;
}
// Fade from black at the start and to black at the end.
export const edgeAlpha = (tl, t, edge = 0.6) => { const e = Math.min(edge, tl.total / 4) || 1e-6; return Math.min(clamp01(t / e), clamp01((tl.total - t) / e)); };

/* ------------------------------------------------------------------- page */

const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
function dateRange(items) {
  const ts = items.map((i) => i.taken).filter(Boolean).sort((a, b) => a - b);
  if (!ts.length) return "";
  const a = new Date(ts[0]), b = new Date(ts[ts.length - 1]);
  const full = { day: "numeric", month: "long", year: "numeric" };
  if (a.toDateString() === b.toDateString()) return a.toLocaleDateString(undefined, full);
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.toLocaleDateString(undefined, full)}`;
  if (a.getFullYear() === b.getFullYear()) return `${a.toLocaleDateString(undefined, { day: "numeric", month: "long" })} – ${b.toLocaleDateString(undefined, full)}`;
  const my = { month: "long", year: "numeric" };
  return `${a.toLocaleDateString(undefined, my)} – ${b.toLocaleDateString(undefined, my)}`;
}

export function moviePage(items = []) {
  const page = document.createElement("div");
  page.className = "page cr-page mv-page";
  page.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
  deps().then((d) => build(page, d, items || [])).catch((e) => { page.textContent = "Couldn't open the movie maker: " + (e && e.message); });
  return page;
}

function build(page, d, initial) {
  const { h, icon, iconBtn, toast, clamp, keepAwake, device, fmt, haptic, rangeFill } = d.core;
  const { getEdit, thumbURL } = d.library;
  const { loadBitmap, render, makeCanvas, fontCss } = d.render;
  const { chipRow, slider, btn, emptyState, pickPhotos } = d.ui;

  const st = {
    items: initial.filter((i) => i && i.kind === "image").slice(0, MAX_PHOTOS),
    per: 4, fade: 1, zoom: 0.15, seed: (Math.random() * 1e9) >>> 0,
    res: 1080, aspect: "16:9", title: "", subtitle: true, end: "", captions: false,
    music: true, mood: "calm", volume: 0.6,
  };
  let tl = buildTimeline({ count: 0 });
  let t = 0, playing = false, t0 = 0, raf = 0, job = null, snd = null, listening = false;
  const urls = [];

  /* ---------- sources ---------- */
  const thumbs = new Map();
  const pool = new Map();                              // "id|size" → { v, p }
  async function sourceFor(it, maxSide) {
    const bmp = await loadBitmap(it, { maxSide: Math.max(maxSide, 1600) });
    const r = getEdit(it.id);
    return r ? render(bmp, r, { maxSide }) : bmp;
  }
  function want(it, size) {
    const key = it.id + "|" + size;
    let e = pool.get(key);
    if (e) { pool.delete(key); pool.set(key, e); return e; }
    e = { v: null };
    e.p = sourceFor(it, size).then((v) => { e.v = v; if (!playing && !job) draw(); return v; }).catch(() => null);
    pool.set(key, e);
    while (pool.size > 6) pool.delete(pool.keys().next().value);
    return e;
  }
  const srcOf = (it, size) => { const e = want(it, size); if (e.v) return e.v; const th = thumbs.get(it.id); return th && th.naturalWidth ? th : null; };
  function loadThumbs() {
    for (const it of st.items) {
      if (thumbs.has(it.id)) continue;
      const img = new Image();
      img.decoding = "async";
      thumbs.set(it.id, img);
      thumbURL(it).then((u) => { if (u) { img.onload = () => { if (!playing && !job) draw(); }; img.src = u; } }).catch(() => {});
    }
  }

  /* ---------- drawing ---------- */
  function fitText(ctx, text, maxW, size, weight, font) {
    let fs = size;
    ctx.font = `${weight} ${fs}px ${font}`;
    while (fs > 10 && ctx.measureText(text).width > maxW) { fs *= 0.92; ctx.font = `${weight} ${fs}px ${font}`; }
    return fs;
  }
  function drawPhoto(ctx, W, H, it, index, p, size) {
    const src = srcOf(it, size);
    if (!src) return false;
    const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height;
    const kb = kenBurns({ seed: st.seed, index, srcAspect: sw / sh, outAspect: W / H, zoom: st.zoom });
    const r = lerpRect(kb.from, kb.to, easeInOut(p));
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, r.x * sw, r.y * sh, r.w * sw, r.h * sh, 0, 0, W, H);
    return true;
  }
  function card(ctx, W, H, lines, alpha) {
    const M = Math.min(W, H);
    ctx.save();
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#fff";
    ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = M * 0.03;
    let y = H / 2 - (lines.length - 1) * M * 0.06;
    for (const [text, rel, weight, font] of lines) {
      const fs = fitText(ctx, text, W * 0.86, M * rel, weight, fontCss(font));
      ctx.globalAlpha = alpha; ctx.fillText(text, W / 2, y);
      y += fs * 1.35;
    }
    ctx.restore();
  }
  function drawSeg(ctx, W, H, L, size) {
    const s = L.seg, M = Math.min(W, H);
    if (s.type === "photo") {
      const it = st.items[s.index];
      if (!it || !drawPhoto(ctx, W, H, it, s.index, L.p, size)) return;
      if (st.captions && it.taken) {
        ctx.save();
        ctx.font = `600 ${M * 0.038}px ${fontCss("sans")}`; ctx.textBaseline = "bottom"; ctx.textAlign = "left";
        ctx.shadowColor = "rgba(0,0,0,.7)"; ctx.shadowBlur = M * 0.02; ctx.fillStyle = "#fff";
        ctx.fillText(new Date(it.taken).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }), M * 0.05, H - M * 0.05);
        ctx.restore();
      }
    } else {
      const it = s.type === "title" ? st.items[0] : st.items[st.items.length - 1];
      const a = ctx.globalAlpha;
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
      if (it) { ctx.globalAlpha = a * 0.42; drawPhoto(ctx, W, H, it, s.type === "title" ? -1 : -2, L.p, size); ctx.globalAlpha = a; }
      const lines = s.type === "title"
        ? [[st.title, 0.11, 700, "serif"], ...(st.subtitle && dateRange(st.items) ? [[dateRange(st.items), 0.045, 500, "sans"]] : [])]
        : st.end.split("\n").filter(Boolean).map((l, i) => [l, i ? 0.05 : 0.085, i ? 500 : 700, i ? "sans" : "serif"]);
      card(ctx, W, H, lines, a);
    }
  }
  function drawMovie(ctx, W, H, time, size) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    for (const L of layersAt(tl, time)) { ctx.globalAlpha = L.alpha; drawSeg(ctx, W, H, L, size); }
    ctx.globalAlpha = 1;
    const e = edgeAlpha(tl, time);
    if (e < 1) { ctx.fillStyle = `rgba(0,0,0,${1 - e})`; ctx.fillRect(0, 0, W, H); }
    // load what's coming up
    for (const s of tl.segs) if (s.type === "photo" && s.start <= time + st.per * 1.5 + tl.fade && s.start + s.dur >= time) want(st.items[s.index], size);
  }

  /* ---------- DOM ---------- */
  const canvas = h("canvas.cr-canvas.mv-canvas", { "aria-label": "Movie preview" });
  const pctx = canvas.getContext("2d");
  const playBtn = iconBtn("play", "Play preview", () => (playing ? pause() : play()), "mv-play");
  const scrub = h("input.range.mv-scrub", { type: "range", min: "0", max: "1", step: "0.01", value: "0", "aria-label": "Preview position", oninput: () => { t = +scrub.value; if (playing) t0 = performance.now() - t * 1000; draw(); } });
  const timeLab = h("span.small.mv-time");
  const screen = h("div.mv-screen", canvas);
  const stage = h("div.cr-stage.mv-stage", screen);
  const transport = h("div.mv-transport", playBtn, scrub, timeLab);
  const left = h("div.mv-left", stage, transport);
  const countLab = h("span.small.muted");
  const summary = h("p.small.muted");
  const progFill = h("div.ve-bar-fill"), progLab = h("span.small");
  const progBox = h("div.mv-progress.stack", h("div.ve-bar", { role: "progressbar", "aria-label": "Export progress" }, progFill), progLab,
    h("button.btn.danger.sm", { type: "button", onclick: () => cancelExport() }, "Cancel"));
  progBox.hidden = true;
  const resultBox = h("div.mv-result.stack");
  resultBox.hidden = true;
  const makeBtn = h("button.btn.primary.block", { type: "button", onclick: () => doExport() }, h("span", { html: icon("movie"), style: "display:contents" }), "Make video");
  const listenBtn = h("button.btn.ghost.sm", { type: "button", onclick: () => toggleListen() }, h("span", { html: icon("music"), style: "display:contents" }), "Listen");
  const titleIn = h("input.input", { placeholder: "Title (optional)", "aria-label": "Title card text", maxlength: "80", oninput: () => { st.title = titleIn.value.trim(); rebuild(); } });
  const endIn = h("textarea.input", { rows: 2, placeholder: "End card text (optional)", "aria-label": "End card text", maxlength: "160", oninput: () => { st.end = endIn.value.trim(); rebuild(); } });
  const vol = slider({ label: "Music volume", min: 0, max: 100, value: st.volume * 100, format: (v) => v + "%", reset: 60, onInput: (v) => { st.volume = v / 100; snd && snd.setVolume(st.volume); } });
  const moodRow = chipRow(MOODS, st.mood, (v) => { st.mood = v; if (snd) snd.setMood(v, st.seed); }, "wrap");
  const musicBits = h("div.stack", moodRow, h("div.row.wrap", listenBtn), vol);
  const controls = h("div.cr-controls.mv-controls",
    h("div.row.wrap", btn("photo", "Choose photos", () => pick(), "ghost sm"), countLab),
    slider({ label: "Seconds per photo", min: 2, max: 10, step: 0.5, value: st.per, format: (v) => v + " s", reset: 4, onInput: (v) => { st.per = v; rebuild(); } }),
    slider({ label: "Crossfade", min: 0, max: 2, step: 0.1, value: st.fade, format: (v) => (+v).toFixed(1) + " s", reset: 1, onInput: (v) => { st.fade = v; rebuild(); } }),
    slider({ label: "Pan & zoom", min: 0, max: 35, value: st.zoom * 100, format: (v) => (v ? v + "%" : "Off"), reset: 15, onInput: (v) => { st.zoom = v / 100; draw(); } }),
    h("div.row.wrap", btn("shuffle", "New motion & music", () => { st.seed = (Math.random() * 1e9) >>> 0; if (snd) snd.setMood(st.mood, st.seed); draw(); }, "ghost sm")),
    h("div.field", h("span.small.muted", "Shape"), chipRow(MOVIE_ASPECTS.map(([v, l]) => [v, l]), st.aspect, (v) => { st.aspect = v; draw(); })),
    h("div.field", h("span.small.muted", "Size"), chipRow(MOVIE_SIZES, st.res, (v) => { st.res = +v; updSummary(); })),
    h("label.field", h("span.small.muted", "Title card"), titleIn),
    h("label.row.small", h("input", { type: "checkbox", checked: st.subtitle, onchange: (e) => { st.subtitle = e.target.checked; draw(); } }), "Dates under the title"),
    h("label.field", h("span.small.muted", "End card"), endIn),
    h("label.row.small", h("input", { type: "checkbox", checked: st.captions, onchange: (e) => { st.captions = e.target.checked; draw(); } }), "Date on each photo"),
    h("div.field", h("label.row", h("input", { type: "checkbox", checked: st.music, onchange: (e) => { st.music = e.target.checked; musicBits.hidden = !st.music; if (!st.music && snd) { snd.stop({ fade: 0.4 }); listening = false; updListen(); } } }), "Soundtrack (made on this device)"), musicBits),
    summary, makeBtn,
    h("p.small.muted", "The video is recorded in real time while it plays, so making it takes as long as the movie. Keep FreePhotos open and on screen until it's done."),
    progBox, resultBox);
  const head = h("div.page-head", h("a.back-link", { href: "#/create", html: icon("back") + "<span>Create</span>" }), h("h1", "Movie"));
  page.replaceChildren(head, h("div.cr-layout.mv-layout", left, controls));

  /* ---------- state ---------- */
  function rebuild() {
    tl = buildTimeline({ count: st.items.length, per: st.per, fade: st.fade, title: !!st.title, end: !!st.end });
    t = Math.min(t, tl.total);
    scrub.max = String(tl.total || 1);
    updSummary(); draw();
  }
  function updSummary() {
    countLab.textContent = `${st.items.length} photo${st.items.length === 1 ? "" : "s"}`;
    const { W, H } = movieSize(st.res, st.aspect);
    summary.textContent = st.items.length ? `${fmt.time ? fmt.time(Math.round(tl.total)) : fmtTime(tl.total)} movie · ${W} × ${H}` : "Choose the photos for your movie.";
    makeBtn.disabled = !st.items.length || !!job;
  }
  function showEmpty() {
    screen.replaceChildren(emptyState("movie", "Make a movie", "Choose photos: they'll pan, zoom and fade into each other, with music if you like.", btn("photo", "Choose photos", () => pick(), "primary")));
    transport.hidden = true;
  }
  async function pick() {
    if (job) return;
    const got = await pickPhotos({ title: "Photos for the movie", min: 1, max: MAX_PHOTOS, preselect: st.items.map((i) => i.id) });
    if (!got.length) return;
    st.items = got; pool.clear(); loadThumbs();
    if (!screen.contains(canvas)) screen.replaceChildren(canvas);
    transport.hidden = false; t = 0; rebuild();
  }

  /* ---------- preview ---------- */
  function previewSize() {
    const { W, H } = movieSize(st.res, st.aspect);
    const box = stage.getBoundingClientRect();
    const long = Math.max(320, Math.min(960, Math.max(box.width, box.height || 400) * Math.min(2, devicePixelRatio || 1)));
    const k = long / Math.max(W, H);
    return { w: Math.round(W * k), h: Math.round(H * k) };
  }
  function draw() {
    if (!st.items.length) return;
    const ps = previewSize();
    if (canvas.width !== ps.w || canvas.height !== ps.h) { canvas.width = ps.w; canvas.height = ps.h; }
    if (job && job.canvas) pctx.drawImage(job.canvas, 0, 0, ps.w, ps.h);
    // idle at the very start: show the first picture rather than the fade from black
    else drawMovie(pctx, ps.w, ps.h, !playing && t < 0.01 ? Math.min(0.6, tl.total / 4) : t, Math.round(Math.max(ps.w, ps.h) * (1 + st.zoom)));
    scrub.value = String(t); rangeFill && rangeFill(scrub);
    timeLab.textContent = `${fmtTime(t)} / ${fmtTime(tl.total)}`;
  }
  function setPlayIcon() { playBtn.innerHTML = icon(playing ? "pause" : "play"); playBtn.title = playing ? "Pause preview" : "Play preview"; }
  function ensureSnd() {
    if (snd || !st.music) return snd;
    try { snd = createSoundtrack({ mood: st.mood, seed: st.seed, volume: st.volume }); } catch (e) { toast(e.message); st.music = false; }
    return snd;
  }
  async function play() {
    if (!st.items.length || job) return;
    if (t >= tl.total - 0.05) t = 0;
    playing = true; setPlayIcon();
    t0 = performance.now() - t * 1000;
    if (st.music && ensureSnd()) {
      if (listening) { listening = false; updListen(); }
      if (t < 0.1 && snd.playing) { await snd.stop({ fade: 0.05 }); }
      if (!snd.playing) snd.start(); else snd.resume();
    }
    loop();
  }
  function pause() {
    playing = false; setPlayIcon(); cancelAnimationFrame(raf);
    if (snd && snd.playing) snd.pause();
  }
  function loop() {
    cancelAnimationFrame(raf);
    if (!playing) return;
    t = (performance.now() - t0) / 1000;
    if (t >= tl.total) { t = tl.total; draw(); playing = false; setPlayIcon(); if (snd) snd.stop({ fade: 0.8 }); return; }
    draw();
    raf = requestAnimationFrame(loop);
  }
  function updListen() { listenBtn.lastChild.textContent = listening ? "Stop music" : "Listen"; listenBtn.classList.toggle("on", listening); }
  function toggleListen() {
    if (!ensureSnd()) return;
    if (playing) pause();
    if (listening && snd.playing) { snd.stop({ fade: 0.6 }); listening = false; }
    else { if (snd.playing) snd.resume(); else snd.start(); listening = true; }
    updListen();
  }

  /* ---------- export ---------- */
  async function doExport() {
    if (job) return;
    if (!st.items.length) return pick();
    if (!canRecordVideo()) { toast("This browser can't record video. Try a recent Chrome, Edge, Firefox or Safari."); return; }
    pause();
    if (snd && snd.playing) { snd.stop({ fade: 0.2 }); listening = false; updListen(); }
    const { W, H } = movieSize(st.res, st.aspect);
    const size = Math.round(Math.max(W, H) * (1 + st.zoom));
    // made right away (inside the click) so the browser lets it play
    let esnd = null;
    if (st.music) { try { esnd = createSoundtrack({ mood: st.mood, seed: st.seed, volume: st.volume, audible: true }); } catch {} }
    const ec = makeCanvas(W, H), ectx = ec.getContext("2d");
    job = { canvas: null, cancelled: false, chunks: [] };
    for (const u of urls.splice(0)) URL.revokeObjectURL(u);
    resultBox.hidden = true; resultBox.replaceChildren();
    progBox.hidden = false; progFill.style.width = "0%"; progLab.textContent = "Preparing photos…";
    updSummary();
    keepAwake(true, "movie-export");
    let vstream = null, rec = null, warned = false;
    const onVis = () => { if (document.hidden && !warned) { warned = true; toast("Keep FreePhotos on screen while the movie records, or frames may be skipped.", { ms: 6000 }); } };
    document.addEventListener("visibilitychange", onVis);
    try {
      const firsts = tl.segs.filter((s) => s.type === "photo").slice(0, 2).map((s) => want(st.items[s.index], size).p);
      if (tl.segs.some((s) => s.type !== "photo")) firsts.push(want(st.items[0], size).p, want(st.items[st.items.length - 1], size).p);
      await Promise.all(firsts);
      if (job.cancelled) return;
      vstream = ec.captureStream(30);
      const atracks = esnd && esnd.stream ? esnd.stream.getAudioTracks() : [];
      const mime = pickMime((x) => MediaRecorder.isTypeSupported(x), atracks.length > 0);
      const bps = clamp(Math.round(W * H * 30 * 0.12), 2e6, 14e6);
      const stream = new MediaStream([...vstream.getVideoTracks(), ...atracks]);
      try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: bps } : { videoBitsPerSecond: bps }); }
      catch { rec = new MediaRecorder(stream); }
      rec.ondataavailable = (e) => { if (e.data && e.data.size) job.chunks.push(e.data); };
      const stopped = new Promise((res) => { rec.onstop = res; rec.onerror = res; });
      drawMovie(ectx, W, H, 0, size);
      job.canvas = ec;
      rec.start(1000);
      if (esnd) esnd.start();
      const start = performance.now();
      let fading = false;
      await new Promise((res) => {
        const step = () => {
          if (job.cancelled || !page.isConnected) return res();
          const tt = (performance.now() - start) / 1000;
          drawMovie(ectx, W, H, Math.min(tt, tl.total), size);
          t = Math.min(tt, tl.total); draw();
          const p = clamp(tt / tl.total, 0, 1);
          progFill.style.width = (p * 100).toFixed(1) + "%";
          progLab.textContent = `Recording ${Math.round(p * 100)}% · ${fmtTime(Math.min(tt, tl.total))} of ${fmtTime(tl.total)}`;
          if (esnd && !fading && tt >= tl.total - 2) { fading = true; esnd.stop({ fade: Math.max(0.1, Math.min(2, tl.total - tt)) }); }
          if (tt >= tl.total + 0.15) return res();
          if (document.hidden) setTimeout(step, 33); else requestAnimationFrame(step);
        };
        step();
      });
      if (rec.state !== "inactive") rec.stop();
      await stopped;
      if (job.cancelled || !page.isConnected) return;
      if (!job.chunks.length) throw new Error("Nothing was recorded.");
      const blob = await finishRecording(job.chunks, rec.mimeType || mime, tl.total * 1000);
      await showResult(blob, W, H, size);
    } catch (e) {
      if (!job || !job.cancelled) toast((e && e.message) || "Couldn't make the video.");
      try { if (rec && rec.state !== "inactive") rec.stop(); } catch {}
    } finally {
      if (vstream) vstream.getTracks().forEach((x) => x.stop());
      if (esnd) esnd.close();
      document.removeEventListener("visibilitychange", onVis);
      keepAwake(false, "movie-export");
      job = null;
      progBox.hidden = true;
      if (page.isConnected) { t = 0; updSummary(); draw(); }
    }
  }
  function cancelExport() { if (job) { job.cancelled = true; toast("Cancelled."); } }
  async function showResult(blob, W, H, size) {
    const u = URL.createObjectURL(blob); urls.push(u);
    const poster = makeCanvas(Math.min(640, W), Math.min(640, W) * H / W);
    const firstPhoto = tl.segs.find((s) => s.type === "photo");
    try { drawMovie(poster.getContext("2d"), poster.width, poster.height, firstPhoto ? firstPhoto.start + firstPhoto.dur / 2 : 0, size); } catch {}
    resultBox.replaceChildren(
      h("h3", "Your movie is ready"),
      h("video.mv-res-video", { src: u, controls: "", playsinline: "" }),
      h("p.small.muted", `${W} × ${H} · ${fmtTime(tl.total)} · ${fmt.bytes(blob.size)}`),
      await mediaOutputs({ blob, name: "freephotos-movie-" + localDay(), taken: st.items[0] ? st.items[0].taken : undefined, poster, duration: tl.total, title: st.title || "Movie" }));
    resultBox.hidden = false;
    resultBox.scrollIntoView({ block: "nearest", behavior: "smooth" });
    haptic("success");
  }

  /* ---------- lifecycle ---------- */
  const onResize = () => { if (!playing && !job) draw(); };
  addEventListener("resize", onResize);
  let seen = false;
  const watch = setInterval(() => {
    if (page.isConnected) { seen = true; return; }
    if (!seen) return;
    clearInterval(watch);
    removeEventListener("resize", onResize);
    playing = false; cancelAnimationFrame(raf);
    if (job) job.cancelled = true;
    if (snd) snd.close();
    snd = null;
    for (const v of page.querySelectorAll("video")) { try { v.pause(); v.removeAttribute("src"); v.load(); } catch {} }
    for (const u of urls) URL.revokeObjectURL(u);
    pool.clear();
  }, 1000);

  musicBits.hidden = !st.music;
  loadThumbs();
  rebuild();
  if (!st.items.length) showEmpty();
  else requestAnimationFrame(draw);
  void device;
}
