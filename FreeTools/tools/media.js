// Image & video tools: image compressor, redaction (blur/pixelate), favicon
// generator, meme maker, screenshot beautifier, colour palette, ASCII art,
// GIF frame splitter, video → GIF and video frame grabber. All on this device.
import { h, toast, downloadBlob, fmt, haptic, debounce } from "../../core/core.js";
import { btn as rawBtn, field, input, num, textarea, select, seg, toggle, range, kv, kvList, fmtN, copyText, copyBtn, errorBox, card, emptyNote, ic, readBytes, dropZone as rawDrop, downloadAll, baseName, loadImage, canvasToBlob as rawToBlob, makeCanvas } from "../ui.js";
import { makeZip } from "../lib/zip.js";
import { makeICO } from "../lib/ico.js";
import { medianCut, mapToPalette, hex as hexOf } from "../lib/quantize.js";
import { decodeGIF, encodeGIF } from "../lib/gif.js";
import { friendlyError } from "../lib/files3.js";
import { fitCanvasSize } from "../lib/image3.js";
// Buttons and drop zones report failures (a damaged file, a picture too big for this
// browser) in plain words instead of failing silently.
const oops = (e) => { console.warn(e); toast(friendlyError(e)); };
const guard = (fn) => (typeof fn !== "function" ? fn : function (...a) { try { const r = fn.apply(this, a); if (r && typeof r.then === "function") r.then(null, oops); return r; } catch (e) { oops(e); } });
const btn = (i, label, fn, cls, aria) => { const b = rawBtn(i, label, guard(fn), cls); if (!label && aria) { b.setAttribute("aria-label", aria); b.title = aria; } return b; };
const dropZone = (o) => rawDrop({ ...o, onFiles: guard(o.onFiles) });
const canvasToBlob = async (c, type, q) => { const b = await rawToBlob(c, type, q); if (!b) throw new Error("This picture is too big for this browser to save, or the format isn't supported. Try a smaller size."); return b; };

/* ---------------------------------------------------------------- helpers */
const canEncode = (() => { const cache = {}; return (type) => { if (type in cache) return cache[type]; const c = document.createElement("canvas"); c.width = c.height = 1; return (cache[type] = c.toDataURL(type).startsWith("data:" + type)); }; })();
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "image/gif": "gif" };
const isImage = (f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|avif|svg|ico)$/i.test(f.name);
const isVideo = (f) => /^video\//.test(f.type) || /\.(mp4|webm|mov|m4v|ogv|mkv)$/i.test(f.name);
const closeBmp = (b) => { try { b && b.close && b.close(); } catch {} };
async function zipDownload(items, name) {
  const files = [];
  for (const it of items) files.push({ name: it.name, data: new Uint8Array(await it.blob.arrayBuffer()) });
  const z = await makeZip(files, { level: "store" }); // images are already compressed
  downloadBlob(new Blob([z], { type: "application/zip" }), name);
}
function shareBlob(blob, name) {
  const f = new File([blob], name, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], title: name }).catch(() => {});
  downloadBlob(blob, name);
}
const canShareFiles = () => { try { return !!(navigator.canShare && navigator.canShare({ files: [new File([""], "a.png", { type: "image/png" })] })); } catch { return false; } };
// Single-image input: drop zone + paste (Ctrl/Cmd+V) + files handed over from elsewhere.
function imageInput(ctx, onFile, { label = "Open an image", hint = "or drop or paste one here" } = {}) {
  const take = (files) => { const f = files.find(isImage); if (f) onFile(f); else toast("That isn't an image."); };
  ctx.on(window, "paste", (e) => {
    if (e.target.closest && e.target.closest("input, textarea")) return;
    const f = [...(e.clipboardData?.files || [])].find(isImage);
    if (f) { e.preventDefault(); onFile(f); }
  });
  if (ctx.input?.files) setTimeout(() => take(ctx.input.files), 0);
  return dropZone({ accept: "image/*", multiple: false, onFiles: take, label, hint });
}
function videoInput(ctx, onFile) {
  if (ctx.input?.files) setTimeout(() => { const f = ctx.input.files.find(isVideo); if (f) onFile(f); }, 0);
  return dropZone({ accept: "video/*", multiple: false, onFiles: (fs) => { const f = fs.find(isVideo); if (f) onFile(f); else toast("That isn't a video file."); }, label: "Open a video", hint: "MP4, WebM, MOV… whatever this browser can play" });
}
function seek(video, t) {
  return new Promise((res) => {
    if (Math.abs(video.currentTime - t) < 1e-4 && video.readyState >= 2) return res();
    let timer;
    const done = () => { clearTimeout(timer); video.removeEventListener("seeked", done); res(); };
    video.addEventListener("seeked", done);
    timer = setTimeout(done, 4000);
    video.currentTime = t;
  });
}
// Recorded WebM files often have no duration until you seek to the end.
async function fixDuration(video) {
  if (Number.isFinite(video.duration)) return;
  await new Promise((res) => { const t = setTimeout(res, 4000); video.addEventListener("durationchange", function f() { if (Number.isFinite(video.duration)) { clearTimeout(t); video.removeEventListener("durationchange", f); res(); } }); video.currentTime = 1e101; });
  await seek(video, 0);
}
function loadVideo(video, url) {
  return new Promise((res, rej) => {
    video.onloadeddata = () => res();
    video.onerror = () => rej(new Error("This browser can't play that video."));
    video.src = url; video.load();
  });
}
const tstamp = (s) => { if (!Number.isFinite(s)) s = 0; const m = Math.floor(s / 60), r = s - m * 60; return `${String(m).padStart(2, "0")}m${r.toFixed(3).padStart(6, "0")}s`; };
const tlabel = (s) => { if (!Number.isFinite(s)) return "—"; const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r.toFixed(2).padStart(5, "0")}`; };
const fmtSel = (value, onchange, withPng = true) => select([...(withPng ? [["image/png", "PNG"]] : []), ["image/jpeg", "JPEG"], ...(canEncode("image/webp") ? [["image/webp", "WebP"]] : [])], value, onchange, { "aria-label": "Format", style: "max-width:120px" });
function roundRect(g, x, y, w, hh, r) {
  r = Math.max(0, Math.min(r, w / 2, hh / 2));
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + hh, r); g.arcTo(x + w, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

/* ====================================================== image compressor */
export function imgcompress(ctx) {
  const formats = [["image/jpeg", "JPEG"], ["image/webp", "WebP"], ["image/avif", "AVIF"], ["image/png", "PNG (lossless)"]].filter(([t]) => canEncode(t));
  const o = ctx.pref("o", { format: canEncode("image/webp") ? "image/webp" : "image/jpeg", quality: 75, maxDim: 0, mode: "quality", targetKB: 200 });
  if (!formats.some(([t]) => t === o.format)) o.format = "image/jpeg";
  let items = [], selIdx = -1, job = 0;
  const save = () => ctx.setPref("o", o);
  const list = h("div.list.img-list"), status = h("div.small.muted"), err = errorBox();
  const origImg = h("img.mdx-cmp-orig", { alt: "Original" }), compImg = h("img.mdx-cmp-comp", { alt: "Compressed" });
  const line = h("div.mdx-cmp-line"), split = h("input.mdx-split", { type: "range", min: 0, max: 100, value: 50, "aria-label": "Compare: drag to move the split" });
  const cmp = h("div.mdx-cmp", origImg, compImg, line, h("span.mdx-tag.l", "Compressed"), h("span.mdx-tag.r", "Original"), split);
  const cmpWrap = h("div.mdx-cmp-wrap", { hidden: true }, cmp);
  const readout = h("div.kvs");
  const setSplit = (v) => { compImg.style.clipPath = `inset(0 ${100 - v}% 0 0)`; line.style.left = v + "%"; };
  split.oninput = () => setSplit(+split.value);
  setSplit(50);
  let zoom = false;
  ctx.cleanup(() => items.forEach((it) => { URL.revokeObjectURL(it.url); it.outUrl && URL.revokeObjectURL(it.outUrl); closeBmp(it.bmp); }));

  const dims = (it) => { let w = it.w, hh = it.h; if (o.maxDim && Math.max(w, hh) > o.maxDim) { const s = o.maxDim / Math.max(w, hh); w = Math.round(w * s); hh = Math.round(hh * s); } const f = fitCanvasSize(w, hh); return [f.w, f.h]; };
  const encode = async (it, w, hh, q) => {
    const c = makeCanvas(w, hh), g = c.getContext("2d");
    if (o.format === "image/jpeg") { g.fillStyle = "#fff"; g.fillRect(0, 0, w, hh); }
    g.imageSmoothingQuality = "high"; g.drawImage(it.bmp, 0, 0, c.width, c.height);
    const b = await canvasToBlob(c, o.format, q);
    if (!b) throw new Error("This browser can't save that format.");
    return b;
  };
  async function compress(it) {
    let [w, hh] = dims(it);
    if (o.mode === "quality") return { blob: await encode(it, w, hh, o.quality / 100), w, h: hh, q: o.quality };
    const limit = Math.max(1, o.targetKB) * 1024;
    const lossy = o.format !== "image/png";
    for (let shrink = 0; shrink < 10; shrink++) {
      if (lossy) {
        let lo = 0.05, hi = 0.95, best = null;
        for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2, b = await encode(it, w, hh, mid); if (b.size <= limit) { best = { blob: b, q: Math.round(mid * 100) }; lo = mid; } else hi = mid; }
        if (!best) { const b = await encode(it, w, hh, 0.05); if (b.size <= limit) best = { blob: b, q: 5 }; }
        if (best) return { ...best, w, h: hh };
      } else { const b = await encode(it, w, hh); if (b.size <= limit) return { blob: b, w, h: hh, q: 100 }; }
      w = Math.max(1, Math.round(w * 0.82)); hh = Math.max(1, Math.round(hh * 0.82));
    }
    throw new Error("Couldn't get it that small. Try a bigger target.");
  }
  async function run(it) {
    const r = await compress(it);
    if (it.outUrl) URL.revokeObjectURL(it.outUrl);
    Object.assign(it, { out: r.blob, outUrl: URL.createObjectURL(r.blob), ow: r.w, oh: r.h, oq: r.q, outName: baseName(it.file.name) + "-small." + EXT[o.format] });
  }
  const preview = debounce(async () => {
    const it = items[selIdx];
    if (!it) { cmpWrap.hidden = true; readout.replaceChildren(); return; }
    const my = ++job;
    status.textContent = "Compressing…";
    try {
      await run(it);
      if (my !== job) return;
      err.show("");
      origImg.src = it.url; compImg.src = it.outUrl; cmpWrap.hidden = false;
      cmp.style.width = zoom ? it.ow + "px" : "";
      const saved = 1 - it.out.size / it.file.size;
      readout.replaceChildren(
        kv("Original", `${fmt.bytes(it.file.size)} · ${it.w}×${it.h}`, { copy: false }),
        kv("Compressed", `${fmt.bytes(it.out.size)} · ${it.ow}×${it.oh}${o.format !== "image/png" ? ` · quality ${it.oq}%` : ""}`, { copy: false, big: true }),
        kv(saved >= 0 ? "Saved" : "Bigger by", `${Math.abs(Math.round(saved * 100))}%`, { copy: false }));
      status.textContent = saved < 0 ? "The result is bigger than the original: try a lower quality or another format." : "";
      renderList();
    } catch (e) { if (my === job) { err.show(e.message); status.textContent = ""; } }
  }, 250);
  const stale = () => { items.forEach((it, i) => { if (i !== selIdx) it.out = null; }); preview(); renderList(); };
  function renderList() {
    list.replaceChildren(...items.map((it, i) => h("div.item" + (i === selIdx ? ".mdx-sel" : ""), { role: "button", tabindex: "0", onclick: (e) => { if (e.target.closest("button")) return; selIdx = i; preview(); renderList(); } },
      h("div.thumb", h("img", { src: it.url, alt: "" })),
      h("div.meta", h("div.title", it.file.name), h("div.sub", it.out ? `${fmt.bytes(it.file.size)} → ${fmt.bytes(it.out.size)} (${it.out.size <= it.file.size ? "−" : "+"}${Math.abs(Math.round((1 - it.out.size / it.file.size) * 100))}%)` : `${it.w}×${it.h} · ${fmt.bytes(it.file.size)}`)),
      it.out ? btn("download", "", () => downloadBlob(it.out, it.outName), "ghost sm", "Download " + it.outName) : null,
      h("button.icon-btn.sm", { type: "button", "aria-label": "Remove " + it.file.name, html: '<svg viewBox="0 0 24 24"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>',
        onclick: () => { URL.revokeObjectURL(it.url); closeBmp(it.bmp); items.splice(i, 1); if (selIdx >= items.length) selIdx = items.length - 1; preview(); renderList(); } }))));
    list.hidden = items.length < 2; actions.hidden = !items.length; opts.hidden = !items.length;
  }
  const add = async (files) => {
    for (const f of files) {
      if (!isImage(f)) { toast(`${f.name} isn't an image.`); continue; }
      try { const bmp = await loadImage(f); items.push({ file: f, url: URL.createObjectURL(f), bmp, w: bmp.width || bmp.naturalWidth, h: bmp.height || bmp.naturalHeight }); }
      catch { toast(`Can't read ${f.name} in this browser.`); }
    }
    if (selIdx < 0 && items.length) selIdx = 0;
    renderList(); preview();
  };
  const all = async () => {
    for (const [i, it] of items.entries()) { if (!it.out) { status.textContent = `Compressing ${i + 1} of ${items.length}…`; try { await run(it); } catch (e) { toast(`${it.file.name}: ${e.message}`); } } }
    status.textContent = ""; renderList();
    return items.filter((i) => i.out).map((i) => ({ blob: i.out, name: i.outName }));
  };
  const qLabel = h("span", `Quality: ${o.quality}%`);
  const optBox = h("div.stack");
  const renderOpts = () => optBox.replaceChildren(
    h("div.grid2",
      field("Format", select(formats, o.format, (v) => { o.format = v; save(); renderOpts(); stale(); })),
      field("Max width / height", select([[0, "Keep size"], [3840, "3840 px (4K)"], [2560, "2560 px"], [1920, "1920 px"], [1280, "1280 px"], [800, "800 px"], [400, "400 px"]], o.maxDim, (v) => { o.maxDim = +v; save(); stale(); }))),
    seg([["quality", "Choose quality"], ["target", "Target file size"]], o.mode, (m) => { o.mode = m; save(); renderOpts(); stale(); }, "Mode"),
    o.mode === "quality" ? (o.format === "image/png" ? h("p.small.muted", "PNG is lossless: resize to make it smaller, or pick WebP/JPEG.") :
      h("label.field", qLabel, range(5, 100, 1, o.quality, (v) => { o.quality = v; qLabel.textContent = `Quality: ${v}%`; save(); stale(); }, "Quality"))) :
      field("Target size (KB)", num({ value: String(o.targetKB), oninput: (e) => { const v = parseFloat(e.target.value); if (v > 0) { o.targetKB = v; save(); stale(); } } }), "Finds the best quality that fits; shrinks the picture if it has to."));
  renderOpts();
  const opts = h("div.stack", { hidden: true }, optBox);
  const actions = h("div.row.wrap", { hidden: true },
    btn("download", "Download", () => { const it = items[selIdx]; if (it?.out) downloadBlob(it.out, it.outName); }, "primary"),
    btn("download", "Download all", async () => downloadAll(await all()), "ghost"),
    btn("file", "All as ZIP", async () => { const d = await all(); if (d.length) zipDownload(d, "compressed-images.zip"); }, "ghost"),
    toggle("Zoom 100%", zoom, (v) => { zoom = v; const it = items[selIdx]; cmp.style.width = zoom && it ? it.ow + "px" : ""; }),
    btn("delete", "Clear", () => { items.forEach((it) => { URL.revokeObjectURL(it.url); closeBmp(it.bmp); }); items = []; selIdx = -1; renderList(); preview(); }, "ghost sm"));
  if (ctx.input?.files) add(ctx.input.files);
  return h("div.stack", dropZone({ accept: "image/*", onFiles: add, label: "Add images", hint: "JPEG, PNG, WebP… or drop them here" }), opts, err, cmpWrap, readout, status, actions, list,
    h("p.small.muted", "Drag across the picture to compare. Compressing also removes hidden photo data (EXIF, GPS). Nothing is uploaded."));
}

/* ====================================================== redact / blur */
export function redact(ctx) {
  let bmp = null, name = "image", boxes = [], drag = null;
  let mode = ctx.pref("mode", "pixelate"), strength = ctx.pref("strength", 12);
  const canvas = h("canvas.mdx-canvas.mdx-draw", { "aria-label": "Image: drag to mark areas to hide" });
  const stage = h("div.mdx-stage", { hidden: true }, canvas);
  const info = h("div.small.muted");
  const g = canvas.getContext("2d");
  const applyBox = (gg, b, W, H) => {
    const x = Math.max(0, Math.round(b.x)), y = Math.max(0, Math.round(b.y)), w = Math.min(W - x, Math.round(b.w)), hh = Math.min(H - y, Math.round(b.h));
    if (w < 1 || hh < 1) return;
    if (b.mode === "black") { gg.fillStyle = "#000"; gg.fillRect(x, y, w, hh); return; }
    const unit = Math.max(2, Math.round(b.strength * Math.max(W, H) / 800));
    if (b.mode === "blur" && "filter" in gg) {
      const pad = unit * 3, tmp = makeCanvas(w + pad * 2, hh + pad * 2), tg = tmp.getContext("2d");
      tg.filter = `blur(${unit}px)`;
      tg.drawImage(gg.canvas, x - pad, y - pad, w + pad * 2, hh + pad * 2, 0, 0, w + pad * 2, hh + pad * 2);
      tg.filter = `blur(${unit}px)`; tg.drawImage(tmp, 0, 0); // second pass: stronger
      gg.drawImage(tmp, pad, pad, w, hh, x, y, w, hh);
      return;
    }
    const sw = Math.max(1, Math.round(w / unit)), sh = Math.max(1, Math.round(hh / unit));
    const tmp = makeCanvas(sw, sh), tg = tmp.getContext("2d");
    tg.imageSmoothingEnabled = true; tg.drawImage(gg.canvas, x, y, w, hh, 0, 0, sw, sh);
    gg.imageSmoothingEnabled = false; gg.drawImage(tmp, 0, 0, sw, sh, x, y, w, hh); gg.imageSmoothingEnabled = true;
  };
  const draw = () => {
    if (!bmp) return;
    g.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    for (const b of boxes) applyBox(g, b, canvas.width, canvas.height);
    if (drag) { g.save(); g.lineWidth = Math.max(2, canvas.width / 400); g.setLineDash([g.lineWidth * 4, g.lineWidth * 3]); g.strokeStyle = "#fff"; g.strokeRect(drag.x, drag.y, drag.w, drag.h); g.strokeStyle = "#000"; g.lineDashOffset = g.lineWidth * 3; g.strokeRect(drag.x, drag.y, drag.w, drag.h); g.restore(); }
    info.textContent = `${canvas.width}×${canvas.height} · ${boxes.length} area${boxes.length === 1 ? "" : "s"} hidden`;
  };
  const pt = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) }; };
  canvas.addEventListener("pointerdown", (e) => { if (!bmp) return; canvas.setPointerCapture(e.pointerId); const p = pt(e); drag = { x0: p.x, y0: p.y, x: p.x, y: p.y, w: 0, h: 0 }; e.preventDefault(); });
  canvas.addEventListener("pointermove", (e) => { if (!drag) return; const p = pt(e); Object.assign(drag, { x: Math.min(drag.x0, p.x), y: Math.min(drag.y0, p.y), w: Math.abs(p.x - drag.x0), h: Math.abs(p.y - drag.y0) }); draw(); });
  const end = () => { if (!drag) return; if (drag.w > 3 && drag.h > 3) { boxes.push({ x: drag.x, y: drag.y, w: drag.w, h: drag.h, mode, strength }); haptic("tap"); } drag = null; draw(); };
  canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", () => { drag = null; draw(); });
  const open = async (f) => {
    try {
      closeBmp(bmp); bmp = await loadImage(f); name = baseName(f.name);
      const W = bmp.width || bmp.naturalWidth, H = bmp.height || bmp.naturalHeight, s = Math.min(1, 4096 / Math.max(W, H));
      canvas.width = Math.round(W * s); canvas.height = Math.round(H * s);
      boxes = []; stage.hidden = false; tools.hidden = false; draw();
    } catch (e) { toast(e.message); }
  };
  ctx.cleanup(() => closeBmp(bmp));
  ctx.key("ctrl+z", "Undo the last box", () => { boxes.pop(); draw(); }, { when: () => !!bmp });
  const sLabel = h("span", `Strength: ${strength}`);
  const exportAs = async (type) => { const b = await canvasToBlob(canvas, type, 0.92); downloadBlob(b, `${name}-redacted.${EXT[type]}`); haptic("success"); };
  const tools = h("div.stack", { hidden: true },
    seg([["pixelate", "Pixelate"], ["blur", "Blur"], ["black", "Black box"]], mode, (m) => { mode = m; ctx.setPref("mode", m); }, "Effect for new boxes"),
    h("label.field", sLabel, range(4, 40, 1, strength, (v) => { strength = v; ctx.setPref("strength", v); sLabel.textContent = `Strength: ${v}`; }, "Strength")),
    h("div.row.wrap",
      btn("back", "Undo", () => { boxes.pop(); draw(); }, "ghost sm"),
      btn("delete", "Clear boxes", () => { boxes = []; draw(); }, "ghost sm"),
      btn("tune", "Apply effect to all boxes", () => { boxes.forEach((b) => { b.mode = mode; b.strength = strength; }); draw(); }, "ghost sm")),
    h("div.row.wrap", btn("download", "Save PNG", () => exportAs("image/png"), "primary"), btn("download", "Save JPEG", () => exportAs("image/jpeg"), "ghost")),
    h("p.warn-text.small", "For passwords, numbers and other sensitive text use Black box: blurred or pixelated text can sometimes be guessed back."));
  return h("div.stack", imageInput(ctx, open), h("p.small.muted", "Drag on the picture to cover faces, plates or text."), stage, info, tools,
    h("p.small.muted", "The saved file is a new picture: the hidden parts are really gone, and photo data (EXIF, GPS) is removed."));
}

/* ====================================================== favicon generator */
const FAV_SIZES = [16, 32, 48, 64, 96, 128, 180, 192, 256, 512];
export function favicon(ctx) {
  const o = ctx.pref("o", { src: "text", text: "F", bg: "#5b6b7f", fg: "#ffffff", shape: "rounded", fit: "cover", pad: 0, transparent: false, weight: "700", scale: 70 });
  let bmp = null;
  const save = () => ctx.setPref("o", o);
  const previews = h("div.mdx-fav-row");
  const optBox = h("div.stack");
  const htmlOut = textarea({ rows: 7, readonly: true, class: "input ta mono", "aria-label": "HTML for your page" });
  const mfOut = textarea({ rows: 9, readonly: true, class: "input ta mono", "aria-label": "Web app manifest" });
  const drawIcon = (size) => {
    const c = makeCanvas(size, size), g = c.getContext("2d");
    const r = o.shape === "circle" ? size / 2 : o.shape === "rounded" ? size * 0.2 : 0;
    g.save();
    roundRect(g, 0, 0, size, size, r); g.clip();
    if (!(o.src === "image" && o.transparent)) { g.fillStyle = o.bg; g.fillRect(0, 0, size, size); }
    if (o.src === "image" && bmp) {
      const W = bmp.width || bmp.naturalWidth, H = bmp.height || bmp.naturalHeight;
      const inner = size * (1 - (o.pad / 100) * 2);
      const s = o.fit === "cover" ? Math.max(inner / W, inner / H) : Math.min(inner / W, inner / H);
      g.imageSmoothingQuality = "high";
      g.drawImage(bmp, (size - W * s) / 2, (size - H * s) / 2, W * s, H * s);
    } else if (o.src === "text") {
      const t = o.text || " ";
      g.fillStyle = o.fg; g.textAlign = "center"; g.textBaseline = "middle";
      let fs = size * (o.scale / 100);
      g.font = `${o.weight} ${fs}px system-ui, -apple-system, "Segoe UI", Roboto, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
      const w = g.measureText(t).width;
      if (w > size * 0.9) { fs *= (size * 0.9) / w; g.font = `${o.weight} ${fs}px system-ui, -apple-system, "Segoe UI", Roboto, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`; }
      const m = g.measureText(t);
      const asc = m.actualBoundingBoxAscent || fs * 0.7, desc = m.actualBoundingBoxDescent || 0;
      g.textBaseline = "alphabetic";
      g.fillText(t, size / 2, size / 2 + (asc - desc) / 2);
    }
    g.restore();
    return c;
  };
  const render = () => {
    save();
    previews.replaceChildren(...[16, 32, 48, 64, 128, 180].map((s) => { const c = drawIcon(s); c.className = "mdx-fav-c"; c.style.width = c.style.height = s + "px"; return h("div.mdx-fav", c, h("small.muted", `${s}`)); }),
      h("div.mdx-fav.mdx-tab", h("span.mdx-tab-ic", drawIcon(32)), h("span.ellipsis", "My website"), h("small.muted", "in a tab")));
    htmlOut.value = `<link rel="icon" href="/favicon.ico" sizes="48x48">\n<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">\n<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">\n<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">\n<link rel="manifest" href="/site.webmanifest">\n<meta name="theme-color" content="${o.bg}">`;
    mfOut.value = JSON.stringify({ name: "My website", short_name: "Website", icons: [{ src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" }, { src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" }], theme_color: o.bg, background_color: o.bg, display: "standalone" }, null, 2);
  };
  const colour = (k, label) => field(label, h("input.color-in", { type: "color", value: o[k], oninput: (e) => { o[k] = e.target.value; render(); } }));
  const drop = imageInput(ctx, async (f) => { try { closeBmp(bmp); bmp = await loadImage(f); o.src = "image"; renderOpts(); render(); } catch (e) { toast(e.message); } }, { label: "Use an image", hint: "a logo works best: square, PNG or SVG" });
  ctx.cleanup(() => closeBmp(bmp));
  const renderOpts = () => {
    optBox.replaceChildren(
      seg([["text", "Letter or emoji"], ["image", "From an image"]], o.src, (v) => { o.src = v; renderOpts(); render(); }, "Source"),
      ...(o.src === "text" ? [
        field("Text (1-3 characters or an emoji)", input({ value: o.text, maxlength: 6, oninput: (e) => { o.text = e.target.value; render(); } })),
        h("div.grid3", colour("bg", "Background"), colour("fg", "Text colour"), field("Weight", select([["400", "Regular"], ["700", "Bold"], ["900", "Black"]], o.weight, (v) => { o.weight = v; render(); }))),
        field("Size", range(30, 100, 1, o.scale, (v) => { o.scale = v; render(); }, "Text size")),
      ] : [
        drop, bmp ? null : emptyNote("Choose an image to start."),
        h("div.grid2", field("Fit", select([["cover", "Fill (crop to square)"], ["contain", "Fit inside (keep all)"]], o.fit, (v) => { o.fit = v; render(); })), colour("bg", "Background")),
        toggle("Transparent background", o.transparent, (v) => { o.transparent = v; render(); }),
        field("Padding", range(0, 30, 1, o.pad, (v) => { o.pad = v; render(); }, "Padding")),
      ]),
      field("Shape", seg([["square", "Square"], ["rounded", "Rounded"], ["circle", "Circle"]], o.shape, (v) => { o.shape = v; render(); }, "Shape")));
  };
  const makeAll = async () => {
    const files = [];
    const png = async (s) => new Uint8Array(await (await canvasToBlob(drawIcon(s), "image/png")).arrayBuffer());
    const names = { 16: ["favicon-16x16.png"], 32: ["favicon-32x32.png"], 180: ["apple-touch-icon.png"], 192: ["android-chrome-192x192.png"], 512: ["android-chrome-512x512.png"] };
    for (const s of FAV_SIZES) { const data = await png(s); for (const n of names[s] || []) files.push({ name: n, data }); files.push({ name: `icons/icon-${s}.png`, data }); }
    files.push({ name: "favicon.ico", data: makeICO([16, 32, 48].map((s) => ({ size: s, png: files.find((f) => f.name === `icons/icon-${s}.png`).data }))) });
    files.push({ name: "site.webmanifest", data: mfOut.value }, { name: "how-to-use.html.txt", data: htmlOut.value + "\n" });
    return files;
  };
  renderOpts(); render();
  return h("div.stack",
    optBox, h("h3", "Preview"), h("div.mdx-fav-wrap", previews),
    h("div.row.wrap",
      btn("download", "Download all (ZIP)", async () => { const files = await makeAll(); downloadBlob(new Blob([await makeZip(files)], { type: "application/zip" }), "favicons.zip"); haptic("success"); }, "primary"),
      btn("download", "favicon.ico", async () => { const files = await makeAll(); const ico = files.find((f) => f.name === "favicon.ico"); downloadBlob(new Blob([ico.data], { type: "image/x-icon" }), "favicon.ico"); }, "ghost"),
      btn("download", "512 px PNG", async () => downloadBlob(await canvasToBlob(drawIcon(512), "image/png"), "icon-512.png"), "ghost")),
    h("details.card", h("summary", "HTML and manifest"), field("Put this in your page's <head>", htmlOut), copyBtn(() => htmlOut.value, "Copy HTML"), field("site.webmanifest", mfOut), copyBtn(() => mfOut.value, "Copy manifest")),
    h("p.small.muted", "The ZIP has favicon.ico (16, 32, 48 px), PNGs from 16 to 512 px, the Apple touch icon and a web app manifest."));
}

/* ====================================================== meme maker */
export function meme(ctx) {
  const o = ctx.pref("o", { style: "classic", top: "WHEN THE TOOL", bottom: "RUNS OFFLINE", size: 9, upper: true, color: "#ffffff", bar: "#ffffff", barText: "#000000" });
  let bmp = null, name = "meme";
  const save = () => ctx.setPref("o", o);
  const canvas = h("canvas.mdx-canvas", { "aria-label": "Meme preview" });
  const stage = h("div.mdx-stage", { hidden: true }, canvas);
  const wrap = (g, text, maxW) => {
    const out = [];
    for (const para of text.split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const test = line ? line + " " + word : word;
        if (g.measureText(test).width > maxW && line) { out.push(line); line = word; } else line = test;
      }
      out.push(line);
    }
    return out.filter((l, i, a) => l || a.length === 1);
  };
  const render = () => {
    save();
    if (!bmp) return;
    const W0 = bmp.width || bmp.naturalWidth, H0 = bmp.height || bmp.naturalHeight, s = Math.min(1, 1600 / W0);
    const W = Math.round(W0 * s), H = Math.round(H0 * s);
    const g = canvas.getContext("2d");
    const fs = Math.max(12, Math.round(W * o.size / 100)), lh = fs * 1.12;
    const font = `${o.style === "classic" ? "900" : "700"} ${fs}px Impact, Haettenschweiler, "Arial Narrow Bold", "Anton", "Oswald", sans-serif`;
    g.font = font;
    const tx = (t) => (o.upper ? t.toUpperCase() : t).trim();
    const pad = fs * 0.4;
    const topL = tx(o.top) ? wrap(g, tx(o.top), W - pad * 2) : [], botL = tx(o.bottom) ? wrap(g, tx(o.bottom), W - pad * 2) : [];
    const barTop = o.style === "caption" && topL.length ? topL.length * lh + pad * 2 : 0, barBot = o.style === "caption" && botL.length ? botL.length * lh + pad * 2 : 0;
    canvas.width = W; canvas.height = Math.round(H + barTop + barBot);
    g.fillStyle = o.bar; g.fillRect(0, 0, W, canvas.height);
    g.drawImage(bmp, 0, barTop, W, H);
    g.font = font; g.textAlign = "center"; g.textBaseline = "top"; g.lineJoin = "round";
    const lines = (ls, y0) => ls.forEach((l, i) => {
      const y = y0 + i * lh;
      if (o.style === "classic") { g.lineWidth = Math.max(2, fs / 7); g.strokeStyle = "#000"; g.strokeText(l, W / 2, y); g.fillStyle = o.color; }
      else g.fillStyle = o.barText;
      g.fillText(l, W / 2, y);
    });
    if (o.style === "classic") { lines(topL, pad); lines(botL, H - pad - botL.length * lh); }
    else { lines(topL, pad + fs * 0.05); lines(botL, barTop + H + pad + fs * 0.05); }
  };
  const open = async (f) => { try { closeBmp(bmp); bmp = await loadImage(f); name = baseName(f.name) + "-meme"; stage.hidden = false; out.hidden = false; render(); } catch (e) { toast(e.message); } };
  const blank = () => { const c = makeCanvas(1000, 750), g = c.getContext("2d"); const gr = g.createLinearGradient(0, 0, 1000, 750); gr.addColorStop(0, "#3a4a5f"); gr.addColorStop(1, "#8a5cf6"); g.fillStyle = gr; g.fillRect(0, 0, 1000, 750); closeBmp(bmp); bmp = c; name = "meme"; stage.hidden = false; out.hidden = false; render(); };
  ctx.cleanup(() => closeBmp(bmp));
  const top = textarea({ rows: 2, value: o.top, "aria-label": "Top text", oninput: () => { o.top = top.value; render(); } });
  const bottom = textarea({ rows: 2, value: o.bottom, "aria-label": "Bottom text", oninput: () => { o.bottom = bottom.value; render(); } });
  const exportAs = async (type) => downloadBlob(await canvasToBlob(canvas, type, 0.92), `${name}.${EXT[type]}`);
  const out = h("div.row.wrap", { hidden: true },
    btn("download", "Save PNG", () => exportAs("image/png"), "primary"), btn("download", "Save JPEG", () => exportAs("image/jpeg"), "ghost"),
    canShareFiles() ? btn("share", "Share", async () => shareBlob(await canvasToBlob(canvas, "image/png"), name + ".png"), "ghost") : null);
  const styleOpts = h("div.grid3");
  const renderStyle = () => styleOpts.replaceChildren(...(o.style === "classic" ? [field("Text colour", h("input.color-in", { type: "color", value: o.color, oninput: (e) => { o.color = e.target.value; render(); } }))] :
    [field("Bar colour", h("input.color-in", { type: "color", value: o.bar, oninput: (e) => { o.bar = e.target.value; render(); } })), field("Text colour", h("input.color-in", { type: "color", value: o.barText, oninput: (e) => { o.barText = e.target.value; render(); } }))]));
  renderStyle();
  return h("div.stack",
    h("div.row.wrap", h("div.grow", imageInput(ctx, open)), btn("photo", "Start with a blank picture", blank, "ghost sm")),
    stage,
    seg([["classic", "Classic (text on picture)"], ["caption", "Caption bar"]], o.style, (v) => { o.style = v; if (v === "caption" && o.upper) o.upper = false; renderStyle(); render(); }, "Style"),
    h("div.grid2", field(o.style === "caption" ? "Caption above" : "Top text", top), field(o.style === "caption" ? "Caption below" : "Bottom text", bottom)),
    field("Text size", range(4, 18, 0.5, o.size, (v) => { o.size = v; render(); }, "Text size")),
    h("div.row.wrap", toggle("ALL CAPS", o.upper, (v) => { o.upper = v; render(); }), styleOpts),
    out);
}

/* ====================================================== screenshot beautifier */
const GRADS = [["#667eea", "#764ba2"], ["#f093fb", "#f5576c"], ["#4facfe", "#00f2fe"], ["#43e97b", "#38f9d7"], ["#fa709a", "#fee140"], ["#30cfd0", "#330867"], ["#a8edea", "#fed6e3"], ["#232526", "#414345"], ["#ff9a9e", "#fecfef"], ["#0f2027", "#2c5364"]];
export function beautify(ctx) {
  const o = ctx.pref("o", { bg: "g0", solid: "#e9edf3", pad: 8, radius: 14, shadow: 50, bar: true, dark: false, title: "", aspect: "auto" });
  let bmp = null, name = "screenshot";
  const save = () => ctx.setPref("o", o);
  const canvas = h("canvas.mdx-canvas.mdx-checker", { "aria-label": "Beautified screenshot" });
  const stage = h("div.mdx-stage", { hidden: true }, canvas);
  const render = () => {
    save();
    if (!bmp) return;
    const W0 = bmp.width || bmp.naturalWidth, H0 = bmp.height || bmp.naturalHeight, s = Math.min(1, 2400 / W0);
    const iw = Math.round(W0 * s), ih = Math.round(H0 * s);
    const barH = o.bar ? Math.round(Math.max(26, iw * 0.034)) : 0;
    const fw = iw, fh = ih + barH, pad = Math.round((o.pad / 100) * iw) + (o.shadow ? Math.round(iw * 0.01 * o.shadow / 50) : 0);
    let W = fw + pad * 2, H = fh + pad * 2;
    const ar = { auto: 0, "16:9": 16 / 9, "1:1": 1, "4:5": 4 / 5, "9:16": 9 / 16 }[o.aspect];
    if (ar) { if (W / H < ar) W = Math.round(H * ar); else H = Math.round(W / ar); }
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext("2d");
    g.clearRect(0, 0, W, H);
    if (o.bg === "solid") { g.fillStyle = o.solid; g.fillRect(0, 0, W, H); }
    else if (o.bg !== "none") { const [a, b] = GRADS[+o.bg.slice(1)] || GRADS[0]; const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
    const x = Math.round((W - fw) / 2), y = Math.round((H - fh) / 2), r = Math.round((o.radius * Math.max(iw, 600)) / 800);
    g.save();
    if (o.shadow) { g.shadowColor = `rgba(0,0,0,${0.15 + o.shadow / 250})`; g.shadowBlur = Math.round(iw * 0.03 * o.shadow / 50); g.shadowOffsetY = Math.round(iw * 0.012 * o.shadow / 50); }
    roundRect(g, x, y, fw, fh, r); g.fillStyle = o.dark ? "#1e1e1e" : "#fff"; g.fill();
    g.restore();
    g.save(); roundRect(g, x, y, fw, fh, r); g.clip();
    if (barH) {
      g.fillStyle = o.dark ? "#2d2d2d" : "#ececec"; g.fillRect(x, y, fw, barH);
      const d = barH * 0.42;
      ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => { g.beginPath(); g.arc(x + barH * 0.6 + i * d * 1.5, y + barH / 2, d / 2, 0, Math.PI * 2); g.fillStyle = c; g.fill(); });
      if (o.title) { g.fillStyle = o.dark ? "#ccc" : "#555"; g.font = `500 ${Math.round(barH * 0.42)}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(o.title, x + fw / 2, y + barH / 2, fw - barH * 4); }
    }
    g.imageSmoothingQuality = "high";
    g.drawImage(bmp, x, y + barH, iw, ih);
    g.restore();
  };
  const open = async (f) => { try { closeBmp(bmp); bmp = await loadImage(f); name = baseName(f.name || "screenshot"); stage.hidden = false; outRow.hidden = false; render(); } catch (e) { toast(e.message); } };
  ctx.cleanup(() => closeBmp(bmp));
  const pasteBtn = navigator.clipboard?.read ? btn("upload", "Paste image", async () => {
    try { for (const item of await navigator.clipboard.read()) { const t = item.types.find((x) => x.startsWith("image/")); if (t) { open(new File([await item.getType(t)], "pasted.png", { type: t })); return; } } toast("No picture on the clipboard. Take a screenshot first."); }
    catch { toast("Couldn't read the clipboard. Press Ctrl+V (⌘V) instead."); }
  }, "ghost sm") : null;
  const sample = btn("photo", "Try with a sample", () => {
    const c = makeCanvas(900, 560), g = c.getContext("2d");
    g.fillStyle = "#f6f8fb"; g.fillRect(0, 0, 900, 560); g.fillStyle = "#5b6b7f"; g.fillRect(0, 0, 900, 70);
    g.fillStyle = "#fff"; g.font = "600 30px system-ui, sans-serif"; g.fillText("FreeTools", 30, 46);
    g.fillStyle = "#dfe5ee"; for (let i = 0; i < 6; i++) { g.fillRect(30 + (i % 3) * 285, 100 + Math.floor(i / 3) * 220, 265, 195); }
    c.toBlob((b) => open(new File([b], "sample.png", { type: "image/png" })));
  }, "ghost sm");
  const bgChips = h("div.chips.wrap-chips.mdx-bgs",
    ...GRADS.map(([a, b], i) => h("button.chip.mdx-bgc" + (o.bg === "g" + i ? ".on" : ""), { type: "button", "aria-label": `Gradient ${i + 1}`, style: { background: `linear-gradient(135deg, ${a}, ${b})` }, onclick: (e) => pick("g" + i, e) })),
    h("button.chip" + (o.bg === "solid" ? ".on" : ""), { type: "button", onclick: (e) => pick("solid", e) }, "Solid"),
    h("button.chip" + (o.bg === "none" ? ".on" : ""), { type: "button", onclick: (e) => pick("none", e) }, "Transparent"));
  function pick(v, e) { o.bg = v; bgChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === e.currentTarget)); render(); }
  const outRow = h("div.row.wrap", { hidden: true },
    btn("download", "Save PNG", async () => { downloadBlob(await canvasToBlob(canvas, "image/png"), name + "-pretty.png"); haptic("success"); }, "primary"),
    navigator.clipboard?.write && window.ClipboardItem ? btn("check", "Copy image", async () => { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": canvasToBlob(canvas, "image/png") })]); toast("Image copied"); } catch { toast("This browser couldn't copy the image; save it instead."); } }, "ghost") : null,
    canShareFiles() ? btn("share", "Share", async () => shareBlob(await canvasToBlob(canvas, "image/png"), name + "-pretty.png"), "ghost") : null);
  return h("div.stack",
    imageInput(ctx, open, { label: "Open a screenshot", hint: "or paste one with Ctrl+V / ⌘V" }),
    h("div.row.wrap", pasteBtn, sample),
    stage, outRow,
    h("h3", "Background"), bgChips,
    field("Solid colour", h("input.color-in", { type: "color", value: o.solid, oninput: (e) => { o.solid = e.target.value; if (o.bg !== "solid") bgChips.querySelectorAll(".chip")[GRADS.length].click(); else render(); } })),
    h("div.grid3",
      field("Padding", range(0, 30, 1, o.pad, (v) => { o.pad = v; render(); }, "Padding")),
      field("Corners", range(0, 40, 1, o.radius, (v) => { o.radius = v; render(); }, "Corner radius")),
      field("Shadow", range(0, 100, 1, o.shadow, (v) => { o.shadow = v; render(); }, "Shadow"))),
    field("Shape", seg([["auto", "Auto"], ["16:9", "16:9"], ["1:1", "Square"], ["4:5", "4:5"], ["9:16", "9:16"]], o.aspect, (v) => { o.aspect = v; render(); }, "Aspect ratio")),
    h("div.row.wrap", toggle("Window bar", o.bar, (v) => { o.bar = v; render(); }), toggle("Dark window", o.dark, (v) => { o.dark = v; render(); })),
    field("Window title", input({ value: o.title, placeholder: "optional", oninput: (e) => { o.title = e.target.value; render(); } })));
}

/* ====================================================== colour palette */
export function palette(ctx) {
  let count = ctx.pref("count", 8), data = null, img = null;
  const canvas = h("canvas.mdx-canvas.mdx-pick", { "aria-label": "Picture: tap to pick a colour" });
  const stage = h("div.mdx-stage", { hidden: true }, canvas);
  const sw = h("div.mdx-sw"), bar = h("div.mdx-bar"), picked = h("div.row.wrap.mdx-picked");
  const cssOut = textarea({ rows: 6, readonly: true, class: "input ta mono", "aria-label": "CSS variables" });
  const result = h("div.stack", { hidden: true });
  let pal = [];
  const swatch = (c, extra) => { const x = hexOf(c); return h("button.mdx-swatch", { type: "button", title: "Copy " + x, onclick: () => copyText(x, `Copied ${x}`) }, h("span.mdx-chip", { style: { background: x } }), h("span.mono", x), h("span.small.muted", `rgb(${c.r}, ${c.g}, ${c.b})`), extra ? h("span.small.muted", extra) : null); };
  const compute = () => {
    if (!data) return;
    ctx.setPref("count", count);
    pal = medianCut(data.data, count, { step: Math.max(1, Math.floor(data.data.length / 4 / 60000)) });
    sw.replaceChildren(...pal.map((c) => swatch(c, Math.round(c.share * 100) + "%")));
    bar.replaceChildren(...pal.map((c) => h("span", { style: { background: hexOf(c), flex: String(c.share) }, title: hexOf(c) })));
    cssOut.value = ":root {\n" + pal.map((c, i) => `  --color-${i + 1}: ${hexOf(c)};`).join("\n") + "\n}";
    result.hidden = false;
  };
  const open = async (f) => {
    try {
      const b = await loadImage(f);
      const W = b.width || b.naturalWidth, H = b.height || b.naturalHeight, s = Math.min(1, 1200 / Math.max(W, H));
      canvas.width = Math.round(W * s); canvas.height = Math.round(H * s);
      const g = canvas.getContext("2d", { willReadFrequently: true });
      g.drawImage(b, 0, 0, canvas.width, canvas.height); closeBmp(b);
      const t = makeCanvas(Math.max(1, Math.round(canvas.width * Math.min(1, 300 / canvas.width))), Math.max(1, Math.round(canvas.height * Math.min(1, 300 / canvas.width))));
      t.getContext("2d").drawImage(canvas, 0, 0, t.width, t.height);
      data = t.getContext("2d").getImageData(0, 0, t.width, t.height);
      img = g; stage.hidden = false; picked.replaceChildren(); compute();
    } catch (e) { toast(e.message); }
  };
  canvas.addEventListener("click", (e) => {
    if (!img) return;
    const r = canvas.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) * canvas.width / r.width), y = Math.floor((e.clientY - r.top) * canvas.height / r.height);
    const [R, G, B] = img.getImageData(x, y, 1, 1).data;
    picked.replaceChildren(h("span.small.muted", "Picked:"), swatch({ r: R, g: G, b: B }));
  });
  const countLbl = h("span", `Colours: ${count}`);
  return h("div.stack", imageInput(ctx, open), stage, picked,
    result,
    (result.append(
      h("label.field", countLbl, range(3, 16, 1, count, (v) => { count = v; countLbl.textContent = `Colours: ${v}`; compute(); }, "Number of colours")),
      bar, sw,
      h("div.row.wrap", copyBtn(() => pal.map(hexOf).join(", "), "Copy hex list"), copyBtn(() => JSON.stringify(pal.map((c) => ({ hex: hexOf(c), rgb: [c.r, c.g, c.b], share: +c.share.toFixed(4) })), null, 2), "Copy JSON"),
        btn("download", "Download .json", () => downloadBlob(new Blob([JSON.stringify(pal.map((c) => ({ hex: hexOf(c), rgb: [c.r, c.g, c.b], share: +c.share.toFixed(4) })), null, 2)], { type: "application/json" }), "palette.json"), "ghost sm")),
      field("CSS variables", cssOut), copyBtn(() => cssOut.value, "Copy CSS")), null),
    h("p.small.muted", "Tap a swatch to copy it; tap the picture to pick any pixel."));
}

/* ====================================================== ASCII art */
const CHARSETS = { detailed: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$", simple: " .:-=+*#%@", blocks: " ░▒▓█", binary: " 01", dots: " ·•●" };
export function ascii(ctx) {
  const o = ctx.pref("o", { width: 100, set: "simple", custom: " .oO@", invert: false, contrast: 100, color: false });
  let bmp = null, name = "ascii", grid = null;
  const save = () => ctx.setPref("o", o);
  const pre = h("pre.mdx-ascii", { "aria-label": "ASCII art" });
  const out = h("div.stack", { hidden: true });
  const render = () => {
    save();
    if (!bmp) return;
    const W = bmp.width || bmp.naturalWidth, H = bmp.height || bmp.naturalHeight;
    const cols = Math.max(10, Math.min(300, o.width)), rows = Math.max(1, Math.round(cols * (H / W) * 0.5));
    const c = makeCanvas(cols, rows), g = c.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#fff"; g.fillRect(0, 0, cols, rows); g.drawImage(bmp, 0, 0, cols, rows);
    const d = g.getImageData(0, 0, cols, rows).data;
    const chars = [...(o.set === "custom" ? o.custom || " #" : CHARSETS[o.set])];
    const k = o.contrast / 100;
    grid = [];
    for (let y = 0; y < rows; y++) {
      const row = [];
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4;
        let L = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
        L = Math.min(1, Math.max(0, (L - 0.5) * k + 0.5));
        if (!o.invert) L = 1 - L; // dark pixels → dense characters (for light backgrounds)
        row.push([chars[Math.min(chars.length - 1, Math.floor(L * chars.length))], d[i], d[i + 1], d[i + 2]]);
      }
      grid.push(row);
    }
    if (o.color) pre.innerHTML = grid.map((r) => r.map(([ch, R, G, B]) => `<span style="color:rgb(${R},${G},${B})">${ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === "&" ? "&amp;" : ch}</span>`).join("")).join("\n");
    else pre.textContent = text();
    pre.classList.toggle("mdx-ascii-dark", o.invert && !o.color);
    pre.style.fontSize = `clamp(4px, ${(100 / cols) * 1.6}vw, 12px)`;
    out.hidden = false;
  };
  const text = () => (grid || []).map((r) => r.map((c) => c[0]).join("").replace(/\s+$/, "")).join("\n");
  const html = () => `<!doctype html><meta charset="utf-8"><title>ASCII art</title><pre style="font:10px/1 monospace;background:${o.invert && !o.color ? "#000;color:#fff" : "#fff"}">` +
    (o.color ? grid.map((r) => r.map(([ch, R, G, B]) => `<span style="color:rgb(${R},${G},${B})">${ch.replace(/[<>&]/g, (x) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[x])}</span>`).join("")).join("\n") : text().replace(/[<>&]/g, (x) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[x])) + "</pre>";
  const png = async () => {
    const fs = 12, cw = fs * 0.6, lh = fs, c = makeCanvas(grid[0].length * cw + 20, grid.length * lh + 20), g = c.getContext("2d");
    const dark = o.invert && !o.color;
    g.fillStyle = dark ? "#000" : "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.font = `${fs}px ui-monospace, Consolas, monospace`; g.textBaseline = "top";
    grid.forEach((r, y) => r.forEach(([ch, R, G, B], x) => { if (ch === " ") return; g.fillStyle = o.color ? `rgb(${R},${G},${B})` : dark ? "#fff" : "#000"; g.fillText(ch, 10 + x * cw, 10 + y * lh); }));
    return canvasToBlob(c, "image/png");
  };
  const open = async (f) => { try { closeBmp(bmp); bmp = await loadImage(f); name = baseName(f.name); render(); } catch (e) { toast(e.message); } };
  ctx.cleanup(() => closeBmp(bmp));
  const wl = h("span", `Width: ${o.width} characters`), cl = h("span", `Contrast: ${o.contrast}%`);
  const customIn = input({ value: o.custom, class: "input mono", "aria-label": "Your characters, light to dark", hidden: o.set !== "custom", oninput: (e) => { o.custom = e.target.value; render(); } });
  out.append(h("div.mdx-ascii-wrap", pre),
    h("div.row.wrap", copyBtn(() => text(), "Copy text", "primary"),
      btn("download", ".txt", () => downloadBlob(new Blob([text()], { type: "text/plain" }), name + "-ascii.txt"), "ghost sm"),
      btn("download", ".html", () => downloadBlob(new Blob([html()], { type: "text/html" }), name + "-ascii.html"), "ghost sm"),
      btn("download", ".png", async () => downloadBlob(await png(), name + "-ascii.png"), "ghost sm")));
  return h("div.stack", imageInput(ctx, open),
    h("label.field", wl, range(20, 240, 2, o.width, (v) => { o.width = v; wl.textContent = `Width: ${v} characters`; render(); }, "Width in characters")),
    h("div.grid2",
      field("Characters", select([["simple", "Simple  .:-=+*#%@"], ["detailed", "Detailed (70 levels)"], ["blocks", "Blocks ░▒▓█"], ["dots", "Dots ·•●"], ["binary", "Binary 01"], ["custom", "My own…"]], o.set, (v) => { o.set = v; customIn.hidden = v !== "custom"; render(); })),
      h("label.field", cl, range(50, 250, 5, o.contrast, (v) => { o.contrast = v; cl.textContent = `Contrast: ${v}%`; render(); }, "Contrast"))),
    customIn,
    h("div.row.wrap", toggle("Light on dark", o.invert, (v) => { o.invert = v; render(); }), toggle("Colour", o.color, (v) => { o.color = v; render(); })),
    out);
}

/* ====================================================== GIF frame splitter */
export function gifsplit(ctx) {
  let gif = null, name = "gif", playing = true, cur = 0, timer = null, full = null;
  const info = h("div.kvs"), err = errorBox();
  const player = h("canvas.mdx-canvas.mdx-checker", { "aria-label": "Animation preview" });
  const grid = h("div.mdx-frames");
  const body = h("div.stack", { hidden: true });
  const frameCanvas = (i) => { const c = makeCanvas(gif.width, gif.height); c.getContext("2d").putImageData(new ImageData(gif.frames[i].rgba, gif.width, gif.height), 0, 0); return c; };
  const show = (i) => { cur = i; player.getContext("2d").putImageData(new ImageData(gif.frames[i].rgba, gif.width, gif.height), 0, 0); frameLbl.textContent = `Frame ${i + 1} / ${gif.frames.length}`; };
  const tick = () => { clearTimeout(timer); if (!gif || !playing) return; show((cur + 1) % gif.frames.length); timer = setTimeout(tick, Math.max(20, gif.frames[cur].delay || 100)); };
  ctx.cleanup(() => clearTimeout(timer));
  const frameLbl = h("span.small.muted");
  const playBtn = btn("pause", "Pause", () => { playing = !playing; playBtn.replaceChildren(ic(playing ? "pause" : "play"), playing ? "Pause" : "Play"); if (playing) tick(); }, "ghost sm");
  const pngOf = async (i) => new Uint8Array(await (await canvasToBlob(frameCanvas(i), "image/png")).arrayBuffer());
  const open = async (files) => {
    const f = files[0];
    if (!f) return;
    try {
      const bytes = await readBytes(f);
      gif = null; clearTimeout(timer);
      const g = decodeGIF(bytes);
      if (g.width * g.height * g.frames.length > 250e6) throw new Error("This GIF is too large to split in the browser.");
      gif = g; name = baseName(f.name); err.show("");
    } catch (e) { err.show(e.message); body.hidden = true; return; }
    const total = gif.frames.reduce((a, x) => a + (x.delay || 100), 0);
    info.replaceChildren(kv("Size", `${gif.width}×${gif.height}`, { copy: false }), kv("Frames", String(gif.frames.length), { copy: false }),
      kv("Length", `${(total / 1000).toFixed(2)} s`, { copy: false }), kv("Loops", gif.loop === 0 ? "forever" : gif.loop < 0 ? "plays once" : `${gif.loop} times`, { copy: false }), kv("File", fmt.bytes(f.size), { copy: false }));
    player.width = gif.width; player.height = gif.height;
    const tw = 110, th = Math.max(1, Math.round(tw * gif.height / gif.width));
    full = makeCanvas(gif.width, gif.height);
    grid.replaceChildren(...gif.frames.map((fr, i) => {
      const t = makeCanvas(tw, th);
      full.getContext("2d").putImageData(new ImageData(fr.rgba, gif.width, gif.height), 0, 0);
      t.getContext("2d").drawImage(full, 0, 0, tw, th);
      return h("button.mdx-frame", { type: "button", title: `Download frame ${i + 1}`, onclick: async () => downloadBlob(new Blob([await pngOf(i)], { type: "image/png" }), `${name}-frame-${String(i + 1).padStart(3, "0")}.png`) },
        t, h("span.small", `#${i + 1}`), h("span.small.muted", `${fr.delay || 0} ms`));
    }));
    body.hidden = false; playing = true; playBtn.replaceChildren(ic("pause"), "Pause");
    show(0); timer = setTimeout(tick, gif.frames[0].delay || 100);
  };
  const sheet = async (strip) => {
    const n = gif.frames.length, cols = strip ? n : Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
    if (fitCanvasSize(cols * gif.width, rows * gif.height).capped) { toast("Too big for one sheet; use the grid layout or fewer frames."); return; }
    const c = makeCanvas(cols * gif.width, rows * gif.height), g = c.getContext("2d");
    for (let i = 0; i < n; i++) g.drawImage(frameCanvas(i), (i % cols) * gif.width, Math.floor(i / cols) * gif.height);
    downloadBlob(await canvasToBlob(c, "image/png"), `${name}-sprites-${cols}x${rows}.png`);
  };
  const zipAll = async () => {
    zipBtn.disabled = true;
    const files = [];
    for (let i = 0; i < gif.frames.length; i++) { zipBtn.lastChild.textContent = `Frame ${i + 1}/${gif.frames.length}…`; files.push({ name: `${name}-frame-${String(i + 1).padStart(3, "0")}.png`, data: await pngOf(i) }); }
    files.push({ name: "frame-delays.txt", data: gif.frames.map((f, i) => `${i + 1}\t${f.delay} ms`).join("\n") + "\n" });
    downloadBlob(new Blob([await makeZip(files, { level: "store" })], { type: "application/zip" }), name + "-frames.zip");
    zipBtn.lastChild.textContent = "All frames (ZIP)"; zipBtn.disabled = false; haptic("success");
  };
  const zipBtn = btn("download", "All frames (ZIP)", () => zipAll(), "primary");
  body.append(info, h("div.mdx-stage", player), h("div.row.wrap", playBtn, btn("back", "", () => { playing = false; playBtn.replaceChildren(ic("play"), "Play"); show((cur - 1 + gif.frames.length) % gif.frames.length); }, "ghost sm", "Previous frame"),
    btn("chevron", "", () => { playing = false; playBtn.replaceChildren(ic("play"), "Play"); show((cur + 1) % gif.frames.length); }, "ghost sm", "Next frame"), frameLbl),
    h("div.row.wrap", zipBtn, btn("grid", "Sprite sheet", () => sheet(false), "ghost"), btn("listView", "Film strip", () => sheet(true), "ghost")),
    h("h3", "Frames"), h("p.small.muted", "Tap a frame to download it as PNG."), grid);
  if (ctx.input?.files) open(ctx.input.files.filter((f) => /gif/i.test(f.type) || /\.gif$/i.test(f.name)));
  return h("div.stack", dropZone({ accept: "image/gif,.gif", multiple: false, onFiles: open, label: "Open a GIF", hint: "animated GIFs are split into frames" }), err, body);
}

/* ====================================================== video → GIF */
export function vid2gif(ctx) {
  const o = ctx.pref("o", { fps: 10, width: 320, loop: true, dither: true, colors: 256 });
  const save = () => ctx.setPref("o", o);
  let url = null, cancel = false, busy = false, result = null;
  const video = h("video.mdx-video", { controls: true, playsinline: true, muted: true, preload: "auto" });
  const start = num({ value: "0", "aria-label": "Start (seconds)" }), end = num({ value: "3", "aria-label": "End (seconds)" });
  const prog = h("progress", { max: 1, value: 0, hidden: true }), status = h("div.small.muted"), err = errorBox();
  const outImg = h("img.mdx-canvas.mdx-checker", { alt: "Your GIF" });
  const out = h("div.stack", { hidden: true });
  const body = h("div.stack", { hidden: true });
  ctx.cleanup(() => { cancel = true; if (url) URL.revokeObjectURL(url); if (result) URL.revokeObjectURL(result.url); video.removeAttribute("src"); });
  const est = h("div.small.muted");
  const estimate = () => { const s = Math.max(0, (parseFloat(end.value) || 0) - (parseFloat(start.value) || 0)); est.textContent = `${Math.ceil(s * o.fps)} frames · ${s.toFixed(1)} s`; };
  start.oninput = end.oninput = estimate;
  const open = async (f) => {
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(f);
    try {
      await loadVideo(video, url); await fixDuration(video);
      err.show(""); body.hidden = false; out.hidden = true;
      start.value = "0"; end.value = String(+Math.min(video.duration || 3, 4).toFixed(2));
      estimate();
    } catch (e) { err.show(e.message); body.hidden = true; }
  };
  const make = async () => {
    if (busy) { cancel = true; return; }
    const t0 = Math.max(0, parseFloat(start.value) || 0), t1 = Math.min(video.duration || 0, parseFloat(end.value) || 0);
    if (!(t1 > t0)) { err.show("End must be after start."); return; }
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw) { err.show("This video has no picture."); return; }
    const W = Math.min(o.width, vw) & ~1 || Math.min(o.width, vw), H = Math.max(2, Math.round((W * vh) / vw));
    const n = Math.min(600, Math.ceil((t1 - t0) * o.fps));
    if (n * W * H > 40e6) { err.show("That's a lot of frames at this size. Pick a shorter part, fewer frames per second or a smaller width."); return; }
    err.show(""); busy = true; cancel = false; makeBtn.replaceChildren(ic("stop"), "Cancel"); prog.hidden = false; prog.value = 0; video.pause();
    try {
      const c = makeCanvas(W, H), g = c.getContext("2d", { willReadFrequently: true });
      const frames = [];
      for (let i = 0; i < n; i++) {
        if (cancel) throw new Error("Cancelled.");
        await seek(video, Math.min(t1 - 0.001, t0 + i / o.fps));
        g.drawImage(video, 0, 0, W, H);
        frames.push(g.getImageData(0, 0, W, H).data);
        prog.value = (i + 1) / n * 0.6; status.textContent = `Capturing frame ${i + 1} of ${n}…`;
      }
      status.textContent = "Choosing colours…";
      await new Promise((r) => setTimeout(r, 0));
      // One palette for all frames (no colour flicker): sample pixels from up to 12 frames.
      const pick = frames.filter((_, i) => i % Math.max(1, Math.floor(frames.length / 12)) === 0).slice(0, 12);
      const sample = new Uint8ClampedArray(pick.reduce((a, f) => a + f.length, 0));
      let off = 0; for (const f of pick) { sample.set(f, off); off += f.length; }
      const pal = medianCut(sample, o.colors, { step: Math.max(1, Math.floor(sample.length / 4 / 150000)) });
      const gframes = [];
      for (let i = 0; i < frames.length; i++) {
        if (cancel) throw new Error("Cancelled.");
        gframes.push({ indices: mapToPalette(frames[i], W, H, pal, { dither: o.dither }), palette: pal, delay: 1000 / o.fps, disposal: 1 });
        prog.value = 0.6 + (i + 1) / frames.length * 0.35; status.textContent = `Encoding frame ${i + 1} of ${frames.length}…`;
        if (i % 3 === 2) await new Promise((r) => setTimeout(r, 0));
      }
      const bytes = encodeGIF({ width: W, height: H, frames: gframes, loop: o.loop ? 0 : -1 });
      if (result) URL.revokeObjectURL(result.url);
      const blob = new Blob([bytes], { type: "image/gif" });
      result = { blob, url: URL.createObjectURL(blob) };
      outImg.src = result.url; out.hidden = false; prog.value = 1;
      status.textContent = `Done: ${W}×${H}, ${n} frames, ${fmt.bytes(blob.size)}.`; haptic("success");
    } catch (e) { status.textContent = e.message; }
    busy = false; makeBtn.replaceChildren(ic("movie"), "Make GIF"); prog.hidden = true;
  };
  const makeBtn = btn("movie", "Make GIF", make, "primary");
  out.append(outImg, h("div.row.wrap", btn("download", "Download GIF", () => result && downloadBlob(result.blob, "animation.gif"), "primary"),
    canShareFiles() ? btn("share", "Share", () => result && shareBlob(result.blob, "animation.gif"), "ghost") : null));
  body.append(video,
    h("div.grid2", field("Start (s)", h("div.row", start, btn("place", "Now", () => { start.value = video.currentTime.toFixed(2); estimate(); }, "ghost sm"))),
      field("End (s)", h("div.row", end, btn("place", "Now", () => { end.value = video.currentTime.toFixed(2); estimate(); }, "ghost sm")))),
    est,
    h("div.grid3",
      field("Frames per second", select([[5, "5"], [8, "8"], [10, "10"], [12, "12"], [15, "15"], [20, "20"]], o.fps, (v) => { o.fps = +v; save(); estimate(); })),
      field("Width", select([[160, "160 px"], [240, "240 px"], [320, "320 px"], [400, "400 px"], [480, "480 px"], [640, "640 px"]], o.width, (v) => { o.width = +v; save(); })),
      field("Colours", select([[256, "256 (best)"], [128, "128"], [64, "64"], [32, "32 (smallest)"]], o.colors, (v) => { o.colors = +v; save(); }))),
    h("div.row.wrap", toggle("Loop forever", o.loop, (v) => { o.loop = v; save(); }), toggle("Dithering (smoother colours, bigger file)", o.dither, (v) => { o.dither = v; save(); })),
    h("div.row.wrap", makeBtn), prog, status, out);
  return h("div.stack", videoInput(ctx, (f) => open(f)), err, body, h("p.small.muted", "Keep clips short: GIFs get big fast. Up to 600 frames. Sound is dropped. Nothing is uploaded."));
}

/* ====================================================== video frame grabber */
export function framegrab(ctx) {
  const o = ctx.pref("o", { fps: 30, type: "image/png", every: 5, cols: 4 });
  const save = () => ctx.setPref("o", o);
  let url = null, name = "video", grabs = [], busy = false, cancel = false;
  const video = h("video.mdx-video", { playsinline: true, muted: true, preload: "auto", controls: true });
  const scrub = h("input.range", { type: "range", min: 0, max: 1, step: 0.001, value: 0, "aria-label": "Position" });
  const pos = h("span.mono.small"), status = h("div.small.muted"), err = errorBox();
  const list = h("div.mdx-grabs");
  const body = h("div.stack", { hidden: true });
  ctx.cleanup(() => { cancel = true; if (url) URL.revokeObjectURL(url); grabs.forEach((g) => URL.revokeObjectURL(g.url)); video.removeAttribute("src"); });
  const upd = () => { const d = video.duration || 0; scrub.max = String(d || 1); scrub.value = String(video.currentTime); pos.textContent = `${tlabel(video.currentTime)} / ${tlabel(d)}`; };
  video.addEventListener("timeupdate", upd); video.addEventListener("seeked", upd);
  scrub.oninput = () => { video.pause(); video.currentTime = +scrub.value; };
  const step = (s) => { video.pause(); video.currentTime = Math.min(video.duration || 0, Math.max(0, video.currentTime + s)); };
  const open = async (f) => {
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(f); name = baseName(f.name);
    try { await loadVideo(video, url); await fixDuration(video); err.show(""); body.hidden = false; upd(); }
    catch (e) { err.show(e.message); body.hidden = true; }
  };
  const capture = async (t) => {
    const c = makeCanvas(video.videoWidth, video.videoHeight);
    c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
    const blob = await canvasToBlob(c, o.type, 0.92);
    const g = { t, blob, url: URL.createObjectURL(blob), name: `${name}-${tstamp(t)}.${EXT[o.type]}`, w: c.width, h: c.height };
    grabs.push(g); renderList(); return g;
  };
  function renderList() {
    list.replaceChildren(...grabs.map((g, i) => h("div.mdx-grab", h("img", { src: g.url, alt: `Frame at ${tlabel(g.t)}` }),
      h("div.row", h("span.small.mono.grow", tlabel(g.t)),
        h("button.icon-btn.sm", { type: "button", "aria-label": "Download", html: '<svg viewBox="0 0 24 24"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>', onclick: () => downloadBlob(g.blob, g.name) }),
        h("button.icon-btn.sm", { type: "button", "aria-label": "Remove", html: '<svg viewBox="0 0 24 24"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>', onclick: () => { URL.revokeObjectURL(g.url); grabs.splice(i, 1); renderList(); } })))));
    listActions.hidden = !grabs.length;
    status.textContent = grabs.length ? `${grabs.length} frame${grabs.length > 1 ? "s" : ""} grabbed` : "";
  }
  const everyN = async () => {
    if (busy) { cancel = true; return; }
    const n = Math.max(0.1, o.every), d = video.duration || 0;
    const times = []; for (let t = 0; t < d && times.length < 500; t += n) times.push(t);
    busy = true; cancel = false; video.pause(); everyBtn.replaceChildren(ic("stop"), "Stop");
    for (const [i, t] of times.entries()) { if (cancel) break; status.textContent = `Grabbing ${i + 1} of ${times.length}…`; await seek(video, t); await capture(t); }
    busy = false; everyBtn.replaceChildren(ic("timer"), "Grab every N seconds"); renderList(); haptic("success");
  };
  const sheet = async () => {
    if (!grabs.length) return;
    const cols = Math.min(o.cols, grabs.length), tw = 320, th = Math.max(1, Math.round(tw * grabs[0].h / (grabs[0].w || 1))), gap = 8, lab = 22;
    // One sheet must stay under the browser's canvas limit (16384 px high).
    const maxRows = Math.max(1, Math.floor((16384 - 38) / (th + lab + gap)));
    const list = grabs.slice(0, cols * maxRows);
    if (list.length < grabs.length) toast(`Only the first ${list.length} frames fit on one sheet.`);
    const rows = Math.ceil(list.length / cols);
    const c = makeCanvas(cols * (tw + gap) + gap, rows * (th + lab + gap) + gap + 30), g = c.getContext("2d");
    g.fillStyle = "#111"; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#fff"; g.font = "600 16px system-ui, sans-serif"; g.textBaseline = "middle"; g.fillText(`${name} · ${tlabel(video.duration || 0)}`, gap, 18);
    g.font = "13px ui-monospace, Consolas, monospace";
    for (const [i, gr] of list.entries()) {
      const b = await loadImage(gr.blob), x = gap + (i % cols) * (tw + gap), y = 30 + gap + Math.floor(i / cols) * (th + lab + gap);
      g.drawImage(b, x, y, tw, th); closeBmp(b);
      g.fillStyle = "#ddd"; g.fillText(tlabel(gr.t), x, y + th + lab / 2 + 1);
    }
    downloadBlob(await canvasToBlob(c, "image/jpeg", 0.9), `${name}-contact-sheet.jpg`);
  };
  const everyBtn = btn("timer", "Grab every N seconds", everyN, "ghost");
  const listActions = h("div.row.wrap", { hidden: true },
    btn("file", "Download all (ZIP)", () => zipDownload(grabs, name + "-frames.zip"), "primary"),
    btn("grid", "Contact sheet", sheet, "ghost"),
    field("Columns", select([[3, "3"], [4, "4"], [5, "5"], [6, "6"]], o.cols, (v) => { o.cols = +v; save(); }, { style: "max-width:80px" })),
    btn("delete", "Clear", () => { grabs.forEach((g) => URL.revokeObjectURL(g.url)); grabs = []; renderList(); }, "ghost sm"));
  ctx.key(",", "Previous frame", () => step(-1 / o.fps), { when: () => !body.hidden });
  ctx.key(".", "Next frame", () => step(1 / o.fps), { when: () => !body.hidden });
  ctx.key("g", "Grab this frame", () => capture(video.currentTime), { when: () => !body.hidden });
  body.append(video, h("div.row", scrub), pos,
    h("div.row.wrap.mdx-steps",
      btn("back", "1 s", () => step(-1), "ghost sm"), btn("back", "1 frame", () => step(-1 / o.fps), "ghost sm"),
      btn("chevron", "1 frame", () => step(1 / o.fps), "ghost sm"), btn("chevron", "1 s", () => step(1), "ghost sm")),
    h("div.row.wrap", btn("photo", "Grab this frame", async () => { const g = await capture(video.currentTime); toast(`Grabbed ${tlabel(g.t)}`, { ms: 1200 }); haptic("tap"); }, "primary"), fmtSel(o.type, (v) => { o.type = v; save(); })),
    h("div.grid2", field("Frame rate (for stepping)", select([[24, "24 fps"], [25, "25 fps"], [30, "30 fps"], [50, "50 fps"], [60, "60 fps"]], o.fps, (v) => { o.fps = +v; save(); })),
      field("Every N seconds", num({ value: String(o.every), oninput: (e) => { const v = parseFloat(e.target.value); if (v > 0) { o.every = v; save(); } } }))),
    h("div.row.wrap", everyBtn), status, listActions, list,
    h("p.small.muted", "Keys: , and . step one frame, G grabs. Frames are full size."));
  return h("div.stack", videoInput(ctx, open), err, body);
}
