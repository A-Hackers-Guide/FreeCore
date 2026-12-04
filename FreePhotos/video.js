// Video editor: trim, rotate, flip, crop to a shape, speed, sound and simple
// filters for a video in the library. Export re-encodes on this device in real
// time: the trimmed part plays once into a canvas (drawn with the edits) that
// MediaRecorder records together with the video's sound. Nothing is uploaded.
//
// The app modules are loaded on demand (deps()), so the pure helpers below
// (geometry, trim, recorder type, WebM duration fix) also run in node tests.

let D = null;
async function deps() {
  if (D) return D;
  const [core, library, render, share, ui, viewer, store] = await Promise.all([
    import("../core/core.js"), import("./library.js"), import("./render.js"), import("./share.js"), import("./ui.js"), import("./viewer.js"), import("./store.js")]);
  D = { core, library, render, share, ui, viewer, store };
  return D;
}

/* ------------------------------------------------------------ pure helpers */

export const ASPECTS = [["orig", "Original"], ["1:1", "1:1"], ["9:16", "9:16"], ["16:9", "16:9"], ["4:5", "4:5"]];
export const aspectValue = (id) => { const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(id || ""); return m ? +m[1] / +m[2] : null; };
export const SPEEDS = [[0.5, "0.5×"], [1, "1×"], [1.5, "1.5×"], [2, "2×"]];
export const QUALITIES = [[1920, "1080p"], [1280, "720p"], [854, "480p"]];
// [id, label, ctx.filter, tint [colour, composite op, alpha] | null, tint only when ctx.filter is missing]
export const VFILTERS = [
  ["none", "None", "", null, false],
  ["vivid", "Vivid", "saturate(1.45) contrast(1.08)", null, false],
  ["bw", "B&W", "grayscale(1) contrast(1.1)", ["#808080", "saturation", 1], true],
  ["warm", "Warm", "sepia(.15) saturate(1.12)", ["rgb(255,150,40)", "soft-light", 0.35], false],
  ["cool", "Cool", "saturate(1.04) brightness(1.02)", ["rgb(40,130,255)", "soft-light", 0.35], false],
  ["fade", "Fade", "contrast(.82) brightness(1.08) saturate(.8)", ["rgb(255,255,255)", "source-over", 0.08], false],
];

// Output frame for a video vw×vh rotated by 0/90/180/270, centre-cropped to `aspect`
// (w/h, null = keep) and scaled so the long side is at most maxLong (even sizes for encoders).
export function videoGeometry(vw, vh, { rotate = 0, aspect = null, maxLong = 1920 } = {}) {
  const rot = ((Math.round(rotate / 90) * 90) % 360 + 360) % 360;
  const side = rot === 90 || rot === 270;
  const rw = side ? vh : vw, rh = side ? vw : vh;
  let cw = rw, ch = rh;
  if (aspect > 0) { if (rw / rh > aspect) cw = rh * aspect; else ch = rw / aspect; }
  const k = Math.min(1, maxLong / Math.max(cw, ch));
  const even = (x) => Math.max(2, Math.round(x / 2) * 2);
  return { rot, rw, rh, cw, ch, W: even(cw * k), H: even(ch * k), scale: k };
}

// Keeps a trim range inside [0, dur] and at least `min` long. → [start, end]
export function clampTrim(start, end, dur, min = 0.1) {
  dur = Math.max(0, +dur || 0);
  if (!dur) return [0, 0];
  min = Math.min(min, dur);
  let a = Math.min(Math.max(0, +start || 0), dur - min);
  let b = Math.min(Math.max(+end || 0, a + min), dur);
  if (!(b > a)) b = Math.min(dur, a + min);
  return [Math.round(a * 1000) / 1000, Math.round(b * 1000) / 1000];
}

export const fmtTime = (s) => {
  s = Math.max(0, +s || 0);
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${r < 10 ? "0" : ""}${r.toFixed(1)}`;
};

// Best recorder type this browser supports. isSupported = MediaRecorder.isTypeSupported.
export function pickMime(isSupported, withAudio = true) {
  const list = withAudio
    ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4;codecs=avc1,mp4a", "video/mp4"]
    : ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4;codecs=avc1", "video/mp4"];
  for (const t of list) { try { if (isSupported(t)) return t; } catch {} }
  return "";
}
export const baseType = (t) => (String(t || "").split(";")[0].trim() || "video/webm");
export const videoExt = (t) => ({ "video/webm": "webm", "video/mp4": "mp4", "video/quicktime": "mov", "video/x-matroska": "mkv" })[baseType(t)] || "webm";

// MediaRecorder's WebM has no duration, so players show no length and can't seek
// well. This inserts a Duration element into the Segment Info. Returns the input
// unchanged if the file isn't the simple layout recorders write (or already has one).
export function fixWebmDuration(bytes, durationMs) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const vint = (p, keepMarker) => {
    const first = b[p];
    if (!first) return null;
    let len = 1, mask = 0x80;
    while (len <= 8 && !(first & mask)) { len++; mask >>= 1; }
    if (len > 8 || p + len > b.length) return null;
    let v = keepMarker ? first : first & (mask - 1), allOnes = (first & (mask - 1)) === mask - 1;
    for (let i = 1; i < len; i++) { v = v * 256 + b[p + i]; if (b[p + i] !== 0xff) allOnes = false; }
    return { v, len, unknown: allOnes };
  };
  const el = (p) => { const id = vint(p, true); if (!id) return null; const sz = vint(p + id.len, false); if (!sz) return null; return { id: id.v, start: p, dataStart: p + id.len + sz.len, size: sz.unknown ? Infinity : sz.v, sizePos: p + id.len, sizeLen: sz.len, unknown: sz.unknown }; };
  try {
    const ebml = el(0);
    if (!ebml || ebml.id !== 0x1a45dfa3 || !isFinite(ebml.size)) return b;
    const seg = el(ebml.dataStart + ebml.size);
    if (!seg || seg.id !== 0x18538067) return b;
    let p = seg.dataStart, info = null;
    for (let n = 0; n < 16 && p < b.length; n++) {
      const e = el(p);
      if (!e || !isFinite(e.size)) return b;
      if (e.id === 0x114d9b74) return b;                 // SeekHead: positions would shift
      if (e.id === 0x1549a966) { info = e; break; }
      if (e.id === 0x1f43b675) return b;                 // reached a Cluster without Info
      p = e.dataStart + e.size;
    }
    if (!info) return b;
    let scale = 1e6;
    for (let q = info.dataStart; q < info.dataStart + info.size;) {
      const e = el(q);
      if (!e || !isFinite(e.size)) return b;
      if (e.id === 0x4489) return b;                       // already has a duration
      if (e.id === 0x2ad7b1) { scale = 0; for (let i = 0; i < e.size; i++) scale = scale * 256 + b[e.dataStart + i]; }
      q = e.dataStart + e.size;
    }
    const dur = new Uint8Array(11);
    dur[0] = 0x44; dur[1] = 0x89; dur[2] = 0x88;
    new DataView(dur.buffer).setFloat64(3, (durationMs * 1e6) / (scale || 1e6));
    const writeSize = (out, pos, len, value) => {
      if (value >= Math.pow(2, 7 * len) - 1) return false;
      for (let i = len - 1; i >= 0; i--) { out[pos + i] = value % 256; value = Math.floor(value / 256); }
      out[pos] |= 1 << (8 - len);
      return true;
    };
    const end = info.dataStart + info.size;
    const out = new Uint8Array(b.length + dur.length);
    out.set(b.subarray(0, end), 0); out.set(dur, end); out.set(b.subarray(end), end + dur.length);
    if (!writeSize(out, info.sizePos, info.sizeLen, info.size + dur.length)) return b;
    if (!seg.unknown && !writeSize(out, seg.sizePos, seg.sizeLen, seg.size + dur.length)) return b;
    return out;
  } catch { return b; }
}

// Recorded chunks → one Blob with a plain type ("video/webm"), WebM duration fixed.
export async function finishRecording(chunks, mime, durationMs) {
  const type = baseType(mime || (chunks[0] && chunks[0].type));
  const blob = new Blob(chunks, { type });
  if (type !== "video/webm" || !durationMs) return blob;
  try { return new Blob([fixWebmDuration(new Uint8Array(await blob.arrayBuffer()), durationMs)], { type }); } catch { return blob; }
}

export const canRecordVideo = () => typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement !== "undefined" && "captureStream" in HTMLCanvasElement.prototype;

/* ------------------------------------------------------- shared DOM bits */

const once = (el, ev, ms = 5000) => new Promise((res) => {
  const t = setTimeout(() => { el.removeEventListener(ev, f); res(false); }, ms);
  const f = () => { clearTimeout(t); res(true); };
  el.addEventListener(ev, f, { once: true });
});

// Download / Save to library / Share for a finished video (any recorder type).
// poster: canvas of a frame (used as the thumbnail if the browser can't make one).
export async function mediaOutputs({ blob, name, taken, copyOf, poster = null, duration = 0, title }) {
  const { core: { h, toast, downloadBlob, fmt }, library: { addGenerated, thumbFrom, dropURL }, share: { shareBlob }, store: { db, files, emit } } = await deps();
  const file = () => name + "." + videoExt(blob.type);
  const saveLib = async (b) => {
    b.disabled = true;
    try {
      const it = await addGenerated(blob, file(), { taken, copyOf });
      if (it && (!it.thumb || !it.duration)) {
        // recorder files often have no length/thumbnail the browser can read back
        if (!it.thumb && poster) { await files.put("thumbs", it.id, await thumbFrom(poster, poster.width, poster.height)); it.thumb = true; it.w = it.w || poster.width; it.h = it.h || poster.height; dropURL(it.id); }
        if (!it.duration && duration) it.duration = Math.round(duration * 10) / 10;
        await db.put("items", it.id, it);
        emit("item", it.id); emit("library");
      }
      toast(it ? "Saved to your library." : "Couldn't save the video.");
    } catch (e) { toast(e.message || "Couldn't save the video."); }
    finally { b.disabled = false; }
  };
  return h("div.row.wrap.out-actions",
    h("button.btn.primary", { type: "button", onclick: (e) => saveLib(e.currentTarget) }, "Save to library"),
    h("button.btn", { type: "button", onclick: () => { downloadBlob(blob, file()); toast(`Saved ${file()} (${fmt.bytes(blob.size)}).`); } }, "Download"),
    h("button.btn.ghost", { type: "button", onclick: () => shareBlob(blob, file(), title || file()) }, "Share"));
}

/* ----------------------------------------------------------------- editor */

export async function openVideoEditor(item) {
  const d = await deps();
  const { h, icon, iconBtn, toast, keepAwake, device, clamp, fmt, haptic } = d.core;
  const { getFile, fullURL, addGenerated } = d.library;
  const { makeCanvas, encodeCanvas, baseName } = d.render;
  const { chipRow, slider } = d.ui;
  const { modes } = d.viewer;
  if (modes.editor) return null;
  if (!item || item.kind !== "video") { toast("Choose a video to edit."); return null; }

  const loading = h("div.editor.loading-ed", h("div.spinner"));
  document.body.append(loading);
  let url = null;
  try { const f = await getFile(item, { ask: true }); url = f ? await fullURL(item) : null; } catch {}
  if (!url) { loading.remove(); toast("The video file isn't available on this device."); return null; }
  for (const v of document.querySelectorAll(".viewer video, .slideshow video")) { try { v.pause(); } catch {} }

  const video = h("video.ve-video", { playsinline: "", preload: "auto" });
  video.playsInline = true; video.src = url;
  const ok = await Promise.race([once(video, "loadeddata", 15000), once(video, "error", 15000).then(() => false)]);
  if (!ok || !video.videoWidth) { loading.remove(); video.removeAttribute("src"); video.load(); toast("This browser can't play this video."); return null; }
  let dur = video.duration;
  if (!isFinite(dur) || !dur) {                       // recorder WebM without a length: ask the browser to find the end
    video.currentTime = 1e101;
    await once(video, "durationchange", 4000);
    dur = isFinite(video.duration) ? video.duration : item.duration || 0;
    video.currentTime = 0; await once(video, "seeked", 3000);
  }
  loading.remove();
  if (!dur) { toast("Couldn't read this video's length."); return null; }

  const st = { start: 0, end: dur, rot: 0, flipH: false, flipV: false, aspect: "orig", speed: 1, pitch: true, muted: false, volume: 1, filter: "none", maxLong: 1920 };
  const urls = [];
  let exporting = null, closed = false, raf = 0, showingResult = false;
  const canF = typeof makeCanvas(1, 1).getContext("2d").filter === "string";

  /* ---------- DOM ---------- */
  const canvas = h("canvas.ve-canvas", { "aria-label": "Video preview" });
  const resultBox = h("div.ve-result-stage");
  resultBox.hidden = true;
  const stage = h("div.ve-stage", { "data-nav": "off", onclick: (e) => { if (e.target === canvas) togglePlay(); } }, canvas, resultBox);
  const playBtn = iconBtn("play", "Play (Space)", () => togglePlay(), "ve-play");
  const timeLab = h("span.ve-time.small");
  const strip = h("canvas.ve-strip", { "aria-hidden": "true" });
  const selBox = h("div.ve-sel");
  const ph = h("div.ve-ph");
  const hIn = h("button.ve-h.in", { type: "button", role: "slider", "aria-label": "Trim start (I sets it at the playhead)" });
  const hOut = h("button.ve-h.out", { type: "button", role: "slider", "aria-label": "Trim end (O sets it at the playhead)" });
  const track = h("div.ve-track", { "data-nav": "off" }, strip, selBox, ph, hIn, hOut);
  const transport = h("div.ve-transport", playBtn, h("div.ve-tl", track, timeLab));

  const num = (label, key) => h("input.input.ve-num", { type: "number", min: "0", step: "0.1", "aria-label": label, onchange: (e) => { setTrim(key === "start" ? +e.target.value : st.start, key === "end" ? +e.target.value : st.end); } });
  const inNum = num("Trim start in seconds", "start"), outNum = num("Trim end in seconds", "end");
  const lenLab = h("span.small.muted");
  const sizeLab = h("span.small.muted");
  const etaLab = h("p.small.muted");
  const rotLab = h("span.small.muted");
  const sec = (title, ...kids) => h("section.ve-sec", h("h4", title), ...kids);
  const filterOpts = VFILTERS.filter((f) => canF || f[0] === "none" || f[3]).map((f) => [f[0], f[1]]);
  const vol = slider({ label: "Volume", min: 0, max: 200, step: 5, value: 100, format: (v) => v + "%", reset: 100, onInput: (v) => { st.volume = v / 100; applyVolume(); } });
  const muteBox = h("input", { type: "checkbox", onchange: (e) => { st.muted = e.target.checked; vol.hidden = st.muted; applyVolume(); updInfo(); } });
  const pitchBox = h("input", { type: "checkbox", checked: true, onchange: (e) => { st.pitch = e.target.checked; applySpeed(); } });
  const exportBtn = h("button.btn.primary.block", { type: "button", onclick: () => doExport() }, h("span", { html: icon("movie"), style: "display:contents" }), "Export video");
  const editPanel = h("div.ve-panel-main",
    sec("Trim",
      h("div.ve-trim", h("label.field", h("span.small", "Start (s)"), inNum), h("label.field", h("span.small", "End (s)"), outNum)),
      h("div.row.wrap", h("button.btn.ghost.sm", { type: "button", onclick: () => setTrim(video.currentTime, st.end) }, "Start here (I)"), h("button.btn.ghost.sm", { type: "button", onclick: () => setTrim(st.start, video.currentTime) }, "End here (O)"), h("button.btn.ghost.sm", { type: "button", onclick: () => setTrim(0, dur) }, "Reset")),
      lenLab),
    sec("Rotate & flip",
      h("div.row.wrap.ve-btns",
        iconBtn("rotateLeft", "Rotate left", () => { st.rot = (st.rot + 270) % 360; changed(); }),
        iconBtn("rotateRight", "Rotate right", () => { st.rot = (st.rot + 90) % 360; changed(); }),
        iconBtn("flip", "Flip horizontally", (e) => { st.flipH = !st.flipH; e.currentTarget.classList.toggle("on", st.flipH); changed(); }),
        iconBtn("flip", "Flip vertically", (e) => { st.flipV = !st.flipV; e.currentTarget.classList.toggle("on", st.flipV); changed(); }, "vflip"),
        rotLab)),
    sec("Crop", chipRow(ASPECTS, st.aspect, (v) => { st.aspect = v; changed(); }, "wrap")),
    sec("Speed", chipRow(SPEEDS, st.speed, (v) => { st.speed = +v; applySpeed(); updInfo(); }),
      h("label.row.small", pitchBox, "Keep voice pitch"),
      h("p.small.muted", "Changing the speed changes the length. Without \"keep voice pitch\" voices sound higher when faster and lower when slower.")),
    sec("Sound", h("label.row", muteBox, "Mute (export without sound)"), vol),
    sec("Filter", chipRow(filterOpts, st.filter, (v) => { st.filter = v; draw(); }, "wrap")),
    sec("Export",
      h("div.field", h("span.small.muted", "Size"), chipRow(QUALITIES.filter(([q], i) => i === 0 || q < Math.max(video.videoWidth, video.videoHeight)), st.maxLong, (v) => { st.maxLong = +v; updInfo(); })),
      sizeLab, exportBtn, etaLab,
      h("p.small.muted", "Export plays the trimmed part once, in real time, and records it on this device (nothing is uploaded). Keep FreePhotos open and on screen until it finishes. Your original video stays untouched.")));
  const progFill = h("div.ve-bar-fill"), progLab = h("span.small");
  const progPanel = h("div.ve-panel-export", h("h4", "Exporting…"), h("div.ve-bar", { role: "progressbar", "aria-label": "Export progress" }, progFill), progLab,
    h("p.small.muted", "Recording in real time. Keep this screen open."), h("button.btn.danger", { type: "button", onclick: () => cancelExport() }, "Cancel"));
  const resPanel = h("div.ve-panel-result");
  progPanel.hidden = resPanel.hidden = true;
  const side = h("div.ve-side", editPanel, progPanel, resPanel);
  const frameBtn = h("button.btn.ghost.sm.ve-frame", { type: "button", title: "Save this frame as a photo", onclick: () => saveFrame() }, h("span", { html: icon("photo"), style: "display:contents" }), h("span.ve-lbl", "Save frame"));
  const top = h("div.ed-top.ve-top",
    iconBtn("close", "Close (Esc)", () => close()),
    h("div.ed-title.ellipsis", item.name),
    h("div.grow"), frameBtn,
    h("button.btn.primary.sm", { type: "button", onclick: () => doExport() }, "Export"));
  const root = h("div.editor.video-editor", { role: "dialog", "aria-modal": "true", "aria-label": "Edit video", dataset: { nav: "capture" }, tabindex: "-1" },
    top, h("div.ve-main", h("div.ve-left", stage, transport), side));
  document.body.append(root);
  root.focus();
  history.pushState({ fpVideo: 1 }, "");

  /* ---------- drawing ---------- */
  const geo = (maxLong) => videoGeometry(video.videoWidth, video.videoHeight, { rotate: st.rot, aspect: aspectValue(st.aspect), maxLong });
  function drawTo(ctx, g) {
    const f = VFILTERS.find((x) => x[0] === st.filter) || VFILTERS[0];
    const W = ctx.canvas.width, H = ctx.canvas.height, vw = video.videoWidth, vh = video.videoHeight;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    if (canF) ctx.filter = f[2] || "none";
    const k = W / g.cw;
    ctx.translate(W / 2, H / 2);
    ctx.scale(k * (st.flipH ? -1 : 1), k * (st.flipV ? -1 : 1));
    ctx.rotate((g.rot * Math.PI) / 180);
    ctx.drawImage(video, -vw / 2, -vh / 2, vw, vh);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (canF) ctx.filter = "none";
    if (f[3] && (!f[4] || !canF)) { ctx.globalCompositeOperation = f[3][1]; ctx.globalAlpha = f[3][2]; ctx.fillStyle = f[3][0]; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; }
  }
  const pctx = canvas.getContext("2d");
  function draw() {
    if (closed || !video.videoWidth) return;
    const box = stage.getBoundingClientRect();
    const long = Math.max(240, Math.min(1280, Math.max(box.width, box.height) * Math.min(2, devicePixelRatio || 1)));
    const g = geo(long);
    if (canvas.width !== g.W || canvas.height !== g.H) { canvas.width = g.W; canvas.height = g.H; }
    if (exporting && exporting.canvas) pctx.drawImage(exporting.canvas, 0, 0, g.W, g.H);
    else drawTo(pctx, g);
    updTime();
  }
  function loop() {
    cancelAnimationFrame(raf);
    if (closed) return;
    draw();
    if (!exporting && !video.paused && video.currentTime >= st.end - 0.01) { video.pause(); video.currentTime = st.end; }
    if (!video.paused) raf = requestAnimationFrame(loop);
  }

  /* ---------- timeline ---------- */
  const pct = (t) => (clamp(t / dur, 0, 1) * 100) + "%";
  function updTime() {
    const t = video.currentTime;
    ph.style.left = pct(t);
    timeLab.textContent = `${fmtTime(t)} / ${fmtTime(dur)}`;
  }
  function updTimeline() {
    hIn.style.left = pct(st.start); hOut.style.left = pct(st.end);
    selBox.style.left = pct(st.start); selBox.style.width = (clamp((st.end - st.start) / dur, 0, 1) * 100) + "%";
    for (const [b, v, lo, hi] of [[hIn, st.start, 0, st.end], [hOut, st.end, st.start, dur]]) {
      b.setAttribute("aria-valuemin", lo.toFixed(1)); b.setAttribute("aria-valuemax", hi.toFixed(1));
      b.setAttribute("aria-valuenow", v.toFixed(1)); b.setAttribute("aria-valuetext", fmtTime(v));
    }
    if (document.activeElement !== inNum) inNum.value = st.start.toFixed(1);
    if (document.activeElement !== outNum) outNum.value = st.end.toFixed(1);
    inNum.max = outNum.max = dur.toFixed(1);
    updInfo();
  }
  function updInfo() {
    const len = (st.end - st.start) / st.speed;
    lenLab.textContent = `Clip length ${fmtTime(st.end - st.start)}${st.speed !== 1 ? ` · ${fmtTime(len)} at ${st.speed}×` : ""}`;
    const g = geo(st.maxLong);
    sizeLab.textContent = `Output ${g.W} × ${g.H}${st.muted ? ", no sound" : ""}`;
    etaLab.textContent = `Export takes about ${fmt.time ? fmt.time(Math.ceil(len)) : fmtTime(len)}.`;
    rotLab.textContent = st.rot ? st.rot + "°" : "";
  }
  function setTrim(a, b) {
    [st.start, st.end] = clampTrim(a, b, dur);
    if (video.currentTime < st.start || video.currentTime > st.end) seek(clamp(video.currentTime, st.start, st.end));
    updTimeline();
  }
  function seek(t) {
    video.currentTime = clamp(t, 0, dur);
    updTime();
  }
  const timeAt = (e) => { const r = track.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * dur; };
  let drag = null;
  track.addEventListener("pointerdown", (e) => {
    if (exporting) return;
    const hd = e.target.closest(".ve-h");
    drag = hd === hIn ? "start" : hd === hOut ? "end" : "seek";
    track.setPointerCapture(e.pointerId);
    if (drag === "seek") { video.pause(); seek(timeAt(e)); }
    e.preventDefault();
  });
  track.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const t = timeAt(e);
    if (drag === "seek") seek(t);
    else { if (drag === "start") setTrim(t, st.end); else setTrim(st.start, t); seek(drag === "start" ? st.start : st.end); }
  });
  const endDrag = () => { if (drag && drag !== "seek") haptic("select"); drag = null; };
  track.addEventListener("pointerup", endDrag); track.addEventListener("pointercancel", endDrag);
  for (const [b, key] of [[hIn, "start"], [hOut, "end"]]) {
    b.addEventListener("keydown", (e) => {
      const step = e.shiftKey ? 1 : 0.1;
      let v = st[key];
      if (e.key === "ArrowLeft" || e.key === "ArrowDown") v -= step;
      else if (e.key === "ArrowRight" || e.key === "ArrowUp") v += step;
      else if (e.key === "Home") v = key === "start" ? 0 : st.start;
      else if (e.key === "End") v = key === "end" ? dur : st.end;
      else return;
      e.preventDefault(); e.stopPropagation();
      if (key === "start") setTrim(v, st.end); else setTrim(st.start, v);
      video.pause(); seek(st[key]);
    });
  }

  /* ---------- playback & sound ---------- */
  let actx = null, monitor = null, expGain = null, expDest = null, audioFailed = false;
  function ensureAudio() {
    if (actx || audioFailed) return actx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error("no Web Audio");
      actx = new AC();
      const src = actx.createMediaElementSource(video);
      monitor = actx.createGain(); expGain = actx.createGain(); expDest = actx.createMediaStreamDestination();
      src.connect(monitor); monitor.connect(actx.destination);
      src.connect(expGain); expGain.connect(expDest);
    } catch { audioFailed = true; if (actx) actx.close().catch(() => {}); actx = null; }
    applyVolume();
    return actx;
  }
  function applyVolume() {
    const v = st.muted ? 0 : st.volume;
    if (actx) { video.muted = false; video.volume = 1; monitor.gain.value = v; expGain.gain.value = v; if (actx.state === "suspended") actx.resume().catch(() => {}); }
    else { video.muted = st.muted; video.volume = Math.min(1, v); }
  }
  function applySpeed() {
    video.playbackRate = st.speed;
    for (const k of ["preservesPitch", "mozPreservesPitch", "webkitPreservesPitch"]) if (k in video) video[k] = st.pitch;
  }
  async function play() {
    if (exporting || showingResult) return;
    ensureAudio();
    if (video.currentTime >= st.end - 0.05 || video.currentTime < st.start) video.currentTime = st.start;
    applySpeed();
    try { await video.play(); } catch {}
  }
  function togglePlay() { if (video.paused) play(); else video.pause(); }
  const onPlayState = () => { playBtn.innerHTML = icon(video.paused ? "play" : "pause"); playBtn.title = video.paused ? "Play (Space)" : "Pause (Space)"; if (!video.paused) loop(); };
  video.addEventListener("play", onPlayState); video.addEventListener("pause", onPlayState);
  video.addEventListener("seeked", () => { if (video.paused) draw(); });
  function changed() { updInfo(); draw(); }

  /* ---------- thumbnails on the timeline ---------- */
  (async () => {
    const v2 = h("video", { preload: "auto" });
    v2.muted = true; v2.playsInline = true; v2.src = url;
    try {
      if (!(await once(v2, "loadeddata", 8000)) || closed) return;
      const n = clamp(Math.round(track.clientWidth / 64) || 8, 6, 16);
      const cw = 96, chh = 54;
      strip.width = n * cw; strip.height = chh;
      const sctx = strip.getContext("2d");
      for (let i = 0; i < n && !closed; i++) {
        v2.currentTime = Math.min(dur - 0.05, ((i + 0.5) * dur) / n);
        if (!(await once(v2, "seeked", 3000))) continue;
        const k = Math.max(cw / v2.videoWidth, chh / v2.videoHeight);
        const sw = cw / k, sh = chh / k;
        sctx.drawImage(v2, (v2.videoWidth - sw) / 2, (v2.videoHeight - sh) / 2, sw, sh, i * cw, 0, cw, chh);
      }
    } catch {} finally { v2.removeAttribute("src"); v2.load(); }
  })();

  /* ---------- save frame ---------- */
  async function saveFrame() {
    if (exporting) return;
    video.pause();
    const t = toast("Saving the frame…", { ms: 30000 });
    try {
      const g = geo(4096);
      const c = makeCanvas(g.W, g.H);
      drawTo(c.getContext("2d"), g);
      const blob = await encodeCanvas(c, { format: "image/jpeg", quality: 92 });
      const at = video.currentTime;
      await addGenerated(blob, `${baseName(item.name)}-frame-${fmtTime(at).replace(/[:.]/g, "-")}.jpg`, { taken: (item.taken || Date.now()) + Math.round(at * 1000), copyOf: item.id });
      toast("Frame saved to your library as a photo.");
    } catch (e) { toast(e.message || "Couldn't save the frame."); }
    finally { t.remove(); }
  }

  /* ---------- export ---------- */
  function setMode(m) {
    editPanel.hidden = m !== "edit"; progPanel.hidden = m !== "export"; resPanel.hidden = m !== "result";
    showingResult = m === "result";
    canvas.hidden = m === "result"; resultBox.hidden = m !== "result";
    root.classList.toggle("exporting", m === "export");
  }
  async function doExport() {
    if (exporting) return;
    if (showingResult) backToEdit();
    if (!canRecordVideo()) { toast("This browser can't record video. Try a recent Chrome, Edge, Firefox or Safari."); return; }
    video.pause();
    const g = geo(st.maxLong);
    const ec = makeCanvas(g.W, g.H), ectx = ec.getContext("2d");
    const job = { canvas: ec, cancelled: false, chunks: [] };
    let vstream;
    try { vstream = ec.captureStream(30); } catch { toast("This browser can't record a canvas."); return; }
    let atracks = [];
    if (!st.muted && st.volume > 0) {
      if (ensureAudio() && expDest) atracks = expDest.stream.getAudioTracks();
      else { try { const s = video.captureStream ? video.captureStream() : video.mozCaptureStream ? video.mozCaptureStream() : null; atracks = s ? s.getAudioTracks() : []; } catch {} }
    }
    const mime = pickMime((t) => MediaRecorder.isTypeSupported(t), atracks.length > 0);
    const bps = clamp(Math.round(g.W * g.H * 30 * 0.1), 1.5e6, 12e6);
    let rec;
    const stream = new MediaStream([...vstream.getVideoTracks(), ...atracks]);
    try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: bps } : { videoBitsPerSecond: bps }); }
    catch { try { rec = new MediaRecorder(stream); } catch (e) { vstream.getTracks().forEach((t) => t.stop()); toast("Couldn't start recording: " + (e.message || e)); return; } }
    exporting = job;
    setMode("export");
    progFill.style.width = "0%"; progLab.textContent = "Getting ready…";
    keepAwake(true, "video-export");
    const span = st.end - st.start, outMs = (span / st.speed) * 1000;
    let warned = false;
    const onVis = () => { if (document.hidden && !warned) { warned = true; toast("Keep FreePhotos on screen while exporting, or frames may be skipped.", { ms: 6000 }); } };
    document.addEventListener("visibilitychange", onVis);
    try {
      video.currentTime = st.start;
      await once(video, "seeked", 4000);
      applySpeed(); applyVolume();
      drawTo(ectx, g);
      rec.ondataavailable = (e) => { if (e.data && e.data.size) job.chunks.push(e.data); };
      const stopped = new Promise((res) => { rec.onstop = res; rec.onerror = res; });
      rec.start(1000);
      await video.play();
      let last = -1, stall = performance.now();
      await new Promise((res) => {
        const step = () => {
          if (job.cancelled || closed) return res();
          drawTo(ectx, g); draw();
          const t = video.currentTime;
          if (t !== last) { last = t; stall = performance.now(); }
          const p = clamp((t - st.start) / span, 0, 1);
          progFill.style.width = (p * 100).toFixed(1) + "%";
          progLab.textContent = `${Math.round(p * 100)}% · ${fmtTime((t - st.start) / st.speed)} of ${fmtTime(span / st.speed)}`;
          if (t >= st.end - 0.02 || video.ended) return res();
          if (performance.now() - stall > 8000) { job.error = "The video stopped playing during export."; return res(); }
          if (video.paused && !video.ended) video.play().catch(() => {});
          if (document.hidden) setTimeout(step, 33); else requestAnimationFrame(step);
        };
        step();
      });
      video.pause();
      if (rec.state !== "inactive") rec.stop();
      await stopped;
      vstream.getTracks().forEach((t) => t.stop());
      if (job.cancelled || closed) return;
      if (job.error) throw new Error(job.error);
      if (!job.chunks.length) throw new Error("Nothing was recorded.");
      const blob = await finishRecording(job.chunks, rec.mimeType || mime, outMs);
      exporting = null;
      await showResult(blob, g, outMs / 1000);
    } catch (e) {
      try { if (rec.state !== "inactive") rec.stop(); } catch {}
      vstream.getTracks().forEach((t) => t.stop());
      if (!closed) { toast(e.message || "Export failed."); setMode("edit"); }
    } finally {
      exporting = null;
      document.removeEventListener("visibilitychange", onVis);
      keepAwake(false, "video-export");
      if (!closed) { video.pause(); draw(); }
    }
  }
  function cancelExport() {
    if (!exporting) return;
    exporting.cancelled = true;
    video.pause();
    setMode("edit");
    toast("Export cancelled.");
  }
  async function showResult(blob, g, seconds) {
    const u = URL.createObjectURL(blob); urls.push(u);
    const pv = h("video.ve-res-video", { controls: "", playsinline: "", src: u });
    resultBox.replaceChildren(pv);
    const poster = makeCanvas(Math.min(g.W, 640), Math.min(g.W, 640) * g.H / g.W);
    try { video.currentTime = st.start + Math.min(1, (st.end - st.start) / 3); await once(video, "seeked", 2000); drawTo(poster.getContext("2d"), videoGeometry(video.videoWidth, video.videoHeight, { rotate: st.rot, aspect: aspectValue(st.aspect), maxLong: 640 })); } catch {}
    resPanel.replaceChildren(
      h("h4", "Your video is ready"),
      h("p.small.muted", `${g.W} × ${g.H} · ${fmtTime(seconds)} · ${fmt.bytes(blob.size)} · ${videoExt(blob.type).toUpperCase()}`),
      await mediaOutputs({ blob, name: baseName(item.name) + "-edited", taken: item.taken, copyOf: item.id, poster, duration: seconds, title: item.name }),
      h("button.btn.ghost", { type: "button", onclick: () => backToEdit() }, "Back to editing"));
    setMode("result");
    haptic("success");
  }
  function backToEdit() {
    const pv = resultBox.querySelector("video");
    if (pv) { pv.pause(); pv.removeAttribute("src"); pv.load(); }
    resultBox.replaceChildren();
    setMode("edit");
    draw();
  }

  /* ---------- keys, back, close ---------- */
  const onKey = (e) => {
    if (document.querySelector(".backdrop")) return;
    const t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) && t.type !== "checkbox" && t.type !== "range";
    const k = e.key;
    if (k === "Escape") { e.preventDefault(); e.stopPropagation(); if (document.querySelector(".menu")) return; if (exporting) cancelExport(); else close(); return; }
    if (typing || exporting || e.ctrlKey || e.metaKey || e.altKey) return;
    if (t && t.closest && t.closest(".ve-h") && /^Arrow|^Home$|^End$/.test(k)) return;      // trim handles move themselves
    const frame = 1 / 30;
    if (k === " " || k === "k" || k === "MediaPlayPause") togglePlay();
    else if (k === "i" || k === "I") { setTrim(video.currentTime, st.end); toast("Start set to " + fmtTime(st.start), { ms: 1200 }); }
    else if (k === "o" || k === "O") { setTrim(st.start, video.currentTime); toast("End set to " + fmtTime(st.end), { ms: 1200 }); }
    else if (k === "ArrowLeft" || k === "ArrowRight") { video.pause(); seek(video.currentTime + (k === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 1 : frame)); }
    else if (k === "Home") { video.pause(); seek(st.start); }
    else if (k === "End") { video.pause(); seek(st.end); }
    else if (k === "j") seek(video.currentTime - 2);
    else if (k === "l") seek(video.currentTime + 2);
    else if (k === "m") { muteBox.checked = !muteBox.checked; muteBox.dispatchEvent(new Event("change")); }
    else return;
    e.preventDefault(); e.stopPropagation();
  };
  document.addEventListener("keydown", onKey, true);
  const onPop = () => { if (modes.editor === api && !(history.state && history.state.fpVideo)) close(true); };
  addEventListener("popstate", onPop);
  const onBack = (e) => { if (modes.editor === api && !document.querySelector(".backdrop, .menu")) { e.preventDefault(); if (exporting) cancelExport(); else close(); } };
  addEventListener("fc:back", onBack);
  const onResize = () => { if (!closed && video.paused) draw(); };
  addEventListener("resize", onResize);

  function close(fromPop = false) {
    if (closed) return;
    closed = true;
    if (exporting) exporting.cancelled = true;
    cancelAnimationFrame(raf);
    if (modes.editor === api) modes.editor = null;
    document.removeEventListener("keydown", onKey, true);
    removeEventListener("popstate", onPop);
    removeEventListener("fc:back", onBack);
    removeEventListener("resize", onResize);
    keepAwake(false, "video-export");
    try { video.pause(); } catch {}
    for (const v of root.querySelectorAll("video")) { try { v.pause(); v.removeAttribute("src"); v.load(); } catch {} }
    video.removeAttribute("src"); video.load();
    if (actx) actx.close().catch(() => {});
    for (const u of urls) URL.revokeObjectURL(u);
    root.remove();
    if (!fromPop && history.state && history.state.fpVideo) history.back();
  }

  const api = { close, item, play, pause: () => video.pause(), exportVideo: doExport, state: () => ({ ...st }) };
  modes.editor = api;
  applySpeed(); applyVolume(); updTimeline();
  requestAnimationFrame(draw);
  void device;
  return api;
}
