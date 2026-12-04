// FreeTools round 3 (image3): crop/rotate/flip, photo adjustments & filters,
// colour-blindness simulator, collage maker, image splitter, watermarks,
// image compare and a sketch pad. Pictures never leave this device.
import { h, toast, downloadBlob, haptic, debounce, rangeFill } from "../../core/core.js";
import { btn as rawBtn, field, input, num, select, seg, toggle, range, kv, kvList, fmtN, errorBox, card, emptyNote, ic, dropZone as rawDrop, downloadAll, baseName, loadImage, canvasToBlob as rawToBlob, makeCanvas, parseNum } from "../ui.js";
import { makeZip } from "../lib/zip.js";
import * as I from "../lib/image3.js";
import { friendlyError } from "../lib/files3.js";
// Buttons and drop zones report failures (a damaged file, a picture too big for this
// browser) in plain words instead of failing silently.
const oops = (e) => { console.warn(e); toast(friendlyError(e)); };
const guard = (fn) => (typeof fn !== "function" ? fn : function (...a) { try { const r = fn.apply(this, a); if (r && typeof r.then === "function") r.then(null, oops); return r; } catch (e) { oops(e); } });
const btn = (i, label, fn, cls, aria) => { const b = rawBtn(i, label, guard(fn), cls); if (!label && aria) { b.setAttribute("aria-label", aria); b.title = aria; } return b; };
const dropZone = (o) => rawDrop({ ...o, onFiles: guard(o.onFiles) });
const canvasToBlob = async (c, type, q) => { const b = await rawToBlob(c, type, q); if (!b) throw new Error("This picture is too big for this browser to save, or the format isn't supported. Try a smaller size."); return b; };

/* ---------------------------------------------------------------- helpers */
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const canEncode = (() => { const cache = {}; return (type) => { if (type in cache) return cache[type]; const c = document.createElement("canvas"); c.width = c.height = 1; return (cache[type] = c.toDataURL(type).startsWith("data:" + type)); }; })();
const isImage = (f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|avif|svg|ico)$/i.test(f.name);
const closeBmp = (b) => { try { b && b.close && b.close(); } catch {} };
const dims = (b) => ({ w: b.width || b.naturalWidth, h: b.height || b.naturalHeight });
const fmtSel = (value, onchange, withPng = true) => select([...(withPng ? [["image/png", "PNG"]] : []), ["image/jpeg", "JPEG"], ...(canEncode("image/webp") ? [["image/webp", "WebP"]] : [])], value, onchange, { "aria-label": "Format", style: "max-width:130px" });
const MAX_OUT = 8192; // biggest side we export (canvas limits on phones)
async function zipDownload(items, name) {
  const files = [];
  for (const it of items) files.push({ name: it.name, data: new Uint8Array(await it.blob.arrayBuffer()) });
  const z = await makeZip(files, { level: "store" });
  downloadBlob(new Blob([z], { type: "application/zip" }), name);
}
// Single-image input with paste + handoff from other tools.
function imageInput(ctx, onFile, { label = "Open a picture", hint = "or drop or paste one here", multiple = false, onFiles } = {}) {
  const take = (files) => { const f = files.filter(isImage); if (!f.length) return toast("That isn't a picture."); if (onFiles) onFiles(f); else onFile(f[0]); };
  ctx.on(window, "paste", (e) => {
    if (e.target.closest && e.target.closest("input, textarea")) return;
    const f = [...(e.clipboardData?.files || [])].filter(isImage);
    if (f.length) { e.preventDefault(); take(f); }
  });
  if (ctx.input?.files) setTimeout(() => take(ctx.input.files), 0);
  return dropZone({ accept: "image/*", multiple, onFiles: take, label, hint });
}
// Draw a bitmap into a canvas no bigger than `max` on its longest side.
function previewCanvas(bmp, max = 1400, canvas = makeCanvas(1, 1)) {
  const { w, h: hh } = dims(bmp), s = Math.min(1, max / Math.max(w, hh));
  canvas.width = Math.max(1, Math.round(w * s)); canvas.height = Math.max(1, Math.round(hh * s));
  canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas;
}
const ptIn = (canvas, e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) }; };
const fullCanvas = (bmp) => { const { w, h: hh } = dims(bmp), s = Math.min(1, MAX_OUT / Math.max(w, hh)); const c = makeCanvas(w * s, hh * s); c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); return c; };

/* ====================================================== crop, rotate, flip */
const RATIOS = [["free", "Free"], ["orig", "Original"], ["1", "1:1"], ["circle", "Circle"], ["1.3333", "4:3"], ["1.5", "3:2"], ["1.7778", "16:9"], ["0.8", "4:5"], ["0.5625", "9:16"]];
export function imgedit(ctx) {
  let bmp = null, name = "image", rot = 0, flipH = false, flipV = false, straight = 0, ratio = ctx.pref("ratio", "free");
  let crop = null, drag = null, fmt = ctx.pref("fmt", "image/jpeg");
  const canvas = h("canvas.mdx-canvas.i3-crop", { tabindex: "0", "aria-label": "Picture with crop box. Arrow keys move the box; Shift + arrows resize it." });
  const stage = h("div.mdx-stage.i3-stage", { hidden: true }, canvas);
  const info = h("div.small.muted.mono");
  const controls = h("div.stack", { hidden: true });
  let prev = null, ps = 1; // oriented preview + its scale (preview px / oriented full px)
  const oriented = () => { const { w, h: hh } = dims(bmp); return rot % 2 ? { W: hh, H: w } : { W: w, H: hh }; };
  const aspectOf = () => { if (ratio === "free") return 0; if (ratio === "circle") return 1; if (ratio === "orig") { const { W, H } = oriented(); return W / H; } return +ratio; };
  // Paint the picture oriented (90° steps, flips, straighten) into a W×H canvas at scale s.
  const paint = (target, s) => {
    const { W, H } = oriented(), { w, h: hh } = dims(bmp);
    target.width = Math.max(1, Math.round(W * s)); target.height = Math.max(1, Math.round(H * s));
    const g = target.getContext("2d");
    g.save(); g.translate(target.width / 2, target.height / 2);
    g.rotate(((rot * 90 + straight) * Math.PI) / 180);
    const z = straight ? I.straightenScale(rot % 2 ? hh : w, rot % 2 ? w : hh, straight) : 1;
    g.scale((flipH ? -1 : 1) * z * s, (flipV ? -1 : 1) * z * s);
    g.imageSmoothingQuality = "high";
    g.drawImage(bmp, -w / 2, -hh / 2, w, hh);
    g.restore();
  };
  const rebuild = () => {
    const { W, H } = oriented();
    ps = Math.min(1, 1400 / Math.max(W, H));
    prev = prev || makeCanvas(1, 1);
    paint(prev, ps);
    canvas.width = prev.width; canvas.height = prev.height;
    if (!crop) resetCrop(); else crop = I.constrainCrop(crop, W, H, { aspect: aspectOf(), min: 8 });
    draw();
  };
  const resetCrop = () => { const { W, H } = oriented(); const a = aspectOf(); crop = a ? I.fitAspect(W, H, a) : { x: 0, y: 0, w: W, h: H }; };
  const draw = () => {
    if (!bmp) return;
    const g = canvas.getContext("2d"), W = canvas.width, H = canvas.height;
    g.drawImage(prev, 0, 0);
    const x = crop.x * ps, y = crop.y * ps, w = crop.w * ps, hh = crop.h * ps;
    g.save();
    g.fillStyle = "rgba(0,0,0,.55)";
    g.beginPath(); g.rect(0, 0, W, H);
    if (ratio === "circle") g.ellipse(x + w / 2, y + hh / 2, w / 2, hh / 2, 0, 0, Math.PI * 2, true); else { g.moveTo(x, y); g.lineTo(x, y + hh); g.lineTo(x + w, y + hh); g.lineTo(x + w, y); g.closePath(); }
    g.fill("evenodd");
    const lw = Math.max(1.5, W / 500);
    g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = lw; g.strokeRect(x, y, w, hh);
    g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = lw / 2; g.beginPath();
    for (let i = 1; i < 3; i++) { g.moveTo(x + (w * i) / 3, y); g.lineTo(x + (w * i) / 3, y + hh); g.moveTo(x, y + (hh * i) / 3); g.lineTo(x + w, y + (hh * i) / 3); }
    g.stroke();
    const hs = Math.max(10, W / 45); g.fillStyle = "#fff";
    for (const [cx, cy] of [[x, y], [x + w, y], [x, y + hh], [x + w, y + hh]]) g.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
    g.restore();
    info.textContent = `Crop ${Math.round(crop.w)} × ${Math.round(crop.h)} px · picture ${oriented().W} × ${oriented().H}${straight ? ` · straightened ${straight}°` : ""}`;
  };
  // Pointer: corners resize, inside moves, outside draws a new box.
  canvas.addEventListener("pointerdown", (e) => {
    if (!bmp) return;
    const p = ptIn(canvas, e), fx = p.x / ps, fy = p.y / ps, tol = (Math.max(canvas.width, canvas.height) / 30) / ps;
    const corners = { tl: [crop.x, crop.y], tr: [crop.x + crop.w, crop.y], bl: [crop.x, crop.y + crop.h], br: [crop.x + crop.w, crop.y + crop.h] };
    let mode = Object.keys(corners).find((k) => Math.hypot(corners[k][0] - fx, corners[k][1] - fy) < tol);
    if (!mode) mode = fx > crop.x && fx < crop.x + crop.w && fy > crop.y && fy < crop.y + crop.h ? "move" : "new";
    drag = { mode, fx, fy, start: { ...crop } };
    canvas.setPointerCapture(e.pointerId); e.preventDefault();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const p = ptIn(canvas, e), fx = p.x / ps, fy = p.y / ps, s = drag.start, { W, H } = oriented(), a = aspectOf();
    let r;
    if (drag.mode === "move") r = { ...s, x: s.x + fx - drag.fx, y: s.y + fy - drag.fy };
    else {
      // fixed opposite corner
      const ox = drag.mode === "new" ? drag.fx : drag.mode.includes("l") ? s.x + s.w : s.x;
      const oy = drag.mode === "new" ? drag.fy : drag.mode.includes("t") ? s.y + s.h : s.y;
      let w = Math.abs(fx - ox), hh = Math.abs(fy - oy);
      if (a) { if (w / hh > a) hh = w / a; else w = hh * a; }
      w = Math.max(8, Math.min(w, fx < ox ? ox : W - ox)); hh = Math.max(8, Math.min(hh, fy < oy ? oy : H - oy));
      if (a) { if (w / hh > a) w = hh * a; else hh = w / a; }
      r = { x: fx < ox ? ox - w : ox, y: fy < oy ? oy - hh : oy, w, h: hh };
    }
    crop = I.constrainCrop(r, W, H, { aspect: a, min: 8 }); draw();
  });
  const endDrag = () => { drag = null; };
  canvas.addEventListener("pointerup", endDrag); canvas.addEventListener("pointercancel", endDrag);
  const nudge = (dx, dy, resize) => {
    if (!bmp) return;
    const { W, H } = oriented(), step = Math.max(1, Math.round(Math.max(W, H) / 100)), a = aspectOf();
    let r = { ...crop };
    if (resize) { r.w += dx * step; r.h += dy * step; if (a) { if (dx) r.h = r.w / a; else r.w = r.h * a; } }
    else { r.x += dx * step; r.y += dy * step; }
    crop = I.constrainCrop(r, W, H, { aspect: a, min: 8 }); draw();
  };
  const grow = (k) => { if (!bmp) return; const { W, H } = oriented(); const cx = crop.x + crop.w / 2, cy = crop.y + crop.h / 2, w = crop.w * k, hh = crop.h * k; crop = I.constrainCrop({ x: cx - w / 2, y: cy - hh / 2, w, h: hh }, W, H, { aspect: aspectOf(), min: 8 }); draw(); };
  canvas.addEventListener("keydown", (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) { e.preventDefault(); e.stopPropagation(); nudge(d[0], d[1], e.shiftKey); }
    else if (e.key === "+" || e.key === "=") grow(1.05); else if (e.key === "-") grow(1 / 1.05);
  });
  canvas.dataset.nav = "capture";
  const open = async (f) => {
    try { closeBmp(bmp); bmp = await loadImage(f); name = baseName(f.name); rot = 0; flipH = flipV = false; straight = 0; crop = null; straightR.value = "0"; rangeFill(straightR); straightL.textContent = "Straighten: 0°"; stage.hidden = controls.hidden = false; rebuild(); }
    catch (e) { toast(e.message); }
  };
  const rotate = (d) => { if (!bmp) return; rot = (rot + d + 4) % 4; crop = null; rebuild(); };
  const straightL = h("span", "Straighten: 0°");
  const straightR = range(-45, 45, 0.5, 0, (v) => { straight = v; straightL.textContent = `Straighten: ${v}°`; if (bmp) rebuild(); }, "Straighten angle");
  const save = async () => {
    if (!bmp) return;
    const { W, H } = oriented(), s = Math.min(1, MAX_OUT / Math.max(W, H));
    const full = makeCanvas(1, 1); paint(full, s);
    const cw = Math.max(1, Math.round(crop.w * s)), ch = Math.max(1, Math.round(crop.h * s));
    const out = makeCanvas(cw, ch), g = out.getContext("2d");
    const type = ratio === "circle" && fmt === "image/jpeg" ? "image/png" : fmt;
    if (type === "image/jpeg") { g.fillStyle = "#fff"; g.fillRect(0, 0, cw, ch); }
    if (ratio === "circle") { g.beginPath(); g.ellipse(cw / 2, ch / 2, cw / 2, ch / 2, 0, 0, Math.PI * 2); g.clip(); }
    g.drawImage(full, Math.round(crop.x * s), Math.round(crop.y * s), cw, ch, 0, 0, cw, ch);
    const blob = await canvasToBlob(out, type, 0.92);
    downloadBlob(blob, `${name}-edited.${EXT[type]}`); haptic("success");
    if (type !== fmt) toast("Saved as PNG so the corners stay transparent.");
  };
  ctx.cleanup(() => closeBmp(bmp));
  controls.append(
    h("div.chips.wrap-chips", seg(RATIOS, ratio, (r) => { ratio = r; ctx.setPref("ratio", r); if (bmp) { resetCrop(); draw(); } }, "Crop shape")),
    h("div.row.wrap",
      btn("replay10", "Rotate left", () => rotate(-1), "ghost sm"), btn("forward10", "Rotate right", () => rotate(1), "ghost sm"),
      btn("sort", "Flip ↔", () => { flipH = !flipH; rebuild(); }, "ghost sm"), btn("sort", "Flip ↕", () => { flipV = !flipV; rebuild(); }, "ghost sm")),
    h("label.field", straightL, straightR),
    h("div.row.wrap.i3-nudge",
      h("span.small.muted", "Crop box:"),
      ...[["←", -1, 0], ["→", 1, 0], ["↑", 0, -1], ["↓", 0, 1]].map(([l, dx, dy]) => h("button.btn.ghost.sm", { type: "button", "aria-label": "Move crop " + l, onclick: () => nudge(dx, dy, false) }, l)),
      h("button.btn.ghost.sm", { type: "button", onclick: () => grow(1 / 1.08) }, "Smaller"), h("button.btn.ghost.sm", { type: "button", onclick: () => grow(1.08) }, "Larger"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => { resetCrop(); draw(); } }, "Reset")),
    h("div.row.wrap", fmtSel(fmt, (v) => { fmt = v; ctx.setPref("fmt", v); }), btn("download", "Save picture", save, "primary")));
  return h("div.stack", imageInput(ctx, open), stage, info, controls);
}

/* ============================================== photo adjustments & filters */
const SLIDERS = [["brightness", "Brightness", -100, 100, 1], ["contrast", "Contrast", -100, 100, 1], ["saturation", "Saturation", -100, 100, 1], ["warmth", "Warmth", -100, 100, 1],
  ["tint", "Tint (green · magenta)", -100, 100, 1], ["hue", "Hue", -180, 180, 1], ["vignette", "Vignette", 0, 1, 0.01], ["fade", "Fade", 0, 1, 0.01], ["sepia", "Sepia", 0, 1, 0.01], ["grayscale", "Black & white", 0, 1, 0.01]];
export function imgfilter(ctx) {
  let bmp = null, name = "photo", src = null, opts = { ...I.DEFAULT_ADJUST }, filter = "none", showOrig = false, fmt = ctx.pref("fmt", "image/jpeg");
  const canvas = h("canvas.mdx-canvas.i3-filter", { "aria-label": "Preview. Press and hold to see the original." });
  const stage = h("div.mdx-stage.i3-stage", { hidden: true }, canvas, h("div.i3-badge", { hidden: true }, "Original"));
  const badge = stage.lastChild;
  const controls = h("div.stack", { hidden: true });
  const sliderEls = {};
  let pending = false;
  const render = () => {
    if (pending || !src) return; pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const g = canvas.getContext("2d");
      if (showOrig) { g.putImageData(src, 0, 0); badge.hidden = false; return; }
      badge.hidden = true;
      const d = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
      I.adjustPixels(d.data, d.width, d.height, opts);
      g.putImageData(d, 0, 0);
    });
  };
  const syncSliders = () => { for (const [k] of SLIDERS) { const r = sliderEls[k]; r.input.value = String(+opts[k] || 0); rangeFill(r.input); r.label.textContent = r.text(); } };
  const filterChips = seg(Object.entries(I.FILTERS).map(([k, f]) => [k, f.name]), filter, (k) => { filter = k; opts = { ...I.DEFAULT_ADJUST, ...I.FILTERS[k] }; delete opts.name; syncSliders(); render(); }, "Filter");
  for (const [k, label, min, max, step] of SLIDERS) {
    const pct = max === 1;
    const text = () => `${label}: ${pct ? Math.round((opts[k] || 0) * 100) + "%" : (opts[k] || 0) + (k === "hue" ? "°" : "")}`;
    const lab = h("span", "");
    const r = range(min, max, step, 0, (v) => { opts[k] = v; lab.textContent = text(); render(); }, label);
    sliderEls[k] = { input: r, label: lab, text };
    lab.textContent = text();
  }
  const hold = (on) => { showOrig = on; render(); };
  canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); hold(true); });
  canvas.addEventListener("pointerup", () => hold(false)); canvas.addEventListener("pointercancel", () => hold(false));
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  const open = async (f) => {
    try {
      closeBmp(bmp); bmp = await loadImage(f); name = baseName(f.name);
      previewCanvas(bmp, 1000, canvas);
      src = canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
      stage.hidden = controls.hidden = false; render();
    } catch (e) { toast(e.message); }
  };
  const save = async () => {
    if (!bmp) return;
    saveBtn.disabled = true; saveBtn.lastChild.textContent = "Saving…";
    await new Promise((r) => setTimeout(r, 30));
    try {
      const c = fullCanvas(bmp), g = c.getContext("2d");
      const d = g.getImageData(0, 0, c.width, c.height);
      I.adjustPixels(d.data, c.width, c.height, opts); g.putImageData(d, 0, 0);
      downloadBlob(await canvasToBlob(c, fmt, 0.92), `${name}-${filter === "none" ? "edited" : filter}.${EXT[fmt]}`); haptic("success");
    } catch (e) { toast("Couldn't save: " + e.message); }
    saveBtn.disabled = false; saveBtn.lastChild.textContent = "Save full size";
  };
  const saveBtn = btn("download", "Save full size", save, "primary");
  ctx.cleanup(() => closeBmp(bmp));
  controls.append(
    h("div.chips.wrap-chips.i3-filters", filterChips),
    h("div.grid2.i3-sliders", SLIDERS.map(([k]) => h("label.field", sliderEls[k].label, sliderEls[k].input))),
    h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onpointerdown: () => hold(true), onpointerup: () => hold(false), onpointerleave: () => hold(false), onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") hold(true); }, onkeyup: () => hold(false), onblur: () => hold(false) }, ic("contrast"), "Hold to compare"),
      btn("replay10", "Reset", () => { filter = "none"; filterChips.value = "none"; opts = { ...I.DEFAULT_ADJUST }; syncSliders(); render(); }, "ghost sm")),
    h("div.row.wrap", fmtSel(fmt, (v) => { fmt = v; ctx.setPref("fmt", v); }), saveBtn));
  return h("div.stack", imageInput(ctx, open), stage, controls);
}

/* ============================================== colour-blindness simulator */
export function colorblind(ctx) {
  let bmp = null, name = "image", type = ctx.pref("type", "all"), colour = ctx.pref("colour", "#e53935");
  const out = h("div.i3-cvd");
  const sw = h("div.i3-swatches");
  const picker = h("input.i3-color", { type: "color", value: colour, "aria-label": "Colour to check", oninput: () => { colour = picker.value; ctx.setPref("colour", colour); swatches(); } });
  const hexOf = (rgb) => "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");
  const swatches = () => {
    const rgb = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
    sw.replaceChildren(h("div.i3-sw", h("span", { style: { background: colour } }), h("b", "Normal vision"), h("code", colour)),
      ...Object.entries(I.CVD).map(([k, t]) => { const c = hexOf(I.simulateColor(rgb, k)); return h("div.i3-sw", h("span", { style: { background: c } }), h("b", t.name), h("code", c)); }));
  };
  let srcData = null, pw = 0, ph = 0;
  const render = () => {
    if (!bmp) { out.replaceChildren(); return; }
    const make = (k, label) => {
      const c = makeCanvas(pw, ph), g = c.getContext("2d");
      const d = new ImageData(new Uint8ClampedArray(srcData.data), pw, ph);
      if (k !== "normal") I.simulatePixels(d.data, k);
      g.putImageData(d, 0, 0);
      c.className = "mdx-canvas";
      return h("figure.i3-fig", c, h("figcaption.small", label));
    };
    if (type === "all") out.replaceChildren(h("div.i3-cvd-grid", make("normal", "Normal vision"), ...Object.entries(I.CVD).map(([k, t]) => make(k, t.name))));
    else out.replaceChildren(make(type, I.CVD[type].name));
  };
  const open = async (f) => {
    try {
      closeBmp(bmp); bmp = await loadImage(f); name = baseName(f.name);
      const c = previewCanvas(bmp, 1000); pw = c.width; ph = c.height;
      srcData = c.getContext("2d").getImageData(0, 0, pw, ph);
      dl.hidden = false; render();
    } catch (e) { toast(e.message); }
  };
  const download = async () => {
    if (!bmp) return;
    const kinds = type === "all" ? Object.keys(I.CVD) : [type], items = [];
    for (const k of kinds) {
      const c = fullCanvas(bmp), g = c.getContext("2d"), d = g.getImageData(0, 0, c.width, c.height);
      I.simulatePixels(d.data, k); g.putImageData(d, 0, 0);
      items.push({ blob: await canvasToBlob(c, "image/png"), name: `${name}-${k}.png` });
    }
    await downloadAll(items);
  };
  const dl = btn("download", "Download simulated picture(s)", download, "ghost");
  dl.hidden = true;
  ctx.cleanup(() => closeBmp(bmp));
  swatches();
  return h("div.stack",
    imageInput(ctx, open),
    seg([["all", "All side by side"], ...Object.entries(I.CVD).map(([k, t]) => [k, t.name.split(" (")[0]])], type, (t) => { type = t; ctx.setPref("type", t); render(); }, "Type"),
    out, dl,
    card(h("h3", "Check a colour"), h("div.row", picker, h("span.small.muted", "Pick a colour to see how it looks with each deficiency.")), sw),
    h("p.small.muted", "Simulation uses the Machado et al. (2009) model at full strength; milder forms (anomalous trichromacy) are more common and look less extreme. About 1 in 12 men and 1 in 200 women have some colour-vision deficiency."));
}

/* =========================================================== collage maker */
const COLLAGE_SIZES = [["sq", "Square", 2048, 2048], ["p45", "Portrait 4:5", 1638, 2048], ["l169", "Landscape 16:9", 2048, 1152], ["s916", "Story 9:16", 1152, 2048], ["l43", "4:3", 2048, 1536]];
export function collage(ctx) {
  let imgs = []; // { bmp, name }
  let cells = []; // per cell { img, panX, panY, zoom }
  let layoutId = null, sizeId = ctx.pref("size", "sq"), gap = ctx.pref("gap", 16), radius = ctx.pref("radius", 0), bg = ctx.pref("bg", "#ffffff"), sel = -1, fmt = ctx.pref("fmt", "image/jpeg");
  const canvas = h("canvas.mdx-canvas.i3-collage", { tabindex: "0", "aria-label": "Collage. Tap a cell to select it, tap another to swap; drag to move the photo in its cell." });
  canvas.dataset.nav = "capture";
  const stage = h("div.mdx-stage.i3-stage", { hidden: true }, canvas);
  const layoutsBox = h("div.i3-layouts");
  const thumbs = h("div.i3-thumbs");
  const controls = h("div.stack", { hidden: true });
  const cellCtl = h("div.row.wrap.i3-cellctl");
  const err = errorBox();
  const size = () => COLLAGE_SIZES.find((s) => s[0] === sizeId) || COLLAGE_SIZES[0];
  const layout = () => { const list = I.LAYOUTS[Math.min(9, Math.max(2, imgs.length))] || []; return list.find((l) => l.id === layoutId) || list[0]; };
  const rects = () => { const [, , W, H] = size(); return I.collageRects(layout(), W, H, gap); };
  const draw = () => {
    if (imgs.length < 2) { stage.hidden = controls.hidden = true; return; }
    stage.hidden = controls.hidden = false;
    const [, , W, H] = size();
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext("2d");
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    rects().forEach((r, i) => {
      const c = cells[i]; if (!c) return;
      const im = imgs[c.img]; if (!im) return;
      const { w, h: hh } = dims(im.bmp), s = I.coverRect(w, hh, r.w, r.h, c.panX, c.panY, c.zoom);
      g.save();
      g.beginPath();
      const rr = Math.min(radius * (W / 1000), r.w / 2, r.h / 2);
      if (g.roundRect) g.roundRect(r.x, r.y, r.w, r.h, rr); else g.rect(r.x, r.y, r.w, r.h);
      g.clip();
      g.drawImage(im.bmp, s.x, s.y, s.w, s.h, r.x, r.y, r.w, r.h);
      g.restore();
      if (i === sel) { g.save(); g.lineWidth = Math.max(4, W / 200); g.strokeStyle = "#2979ff"; g.setLineDash([g.lineWidth * 3, g.lineWidth * 2]); g.strokeRect(r.x + g.lineWidth / 2, r.y + g.lineWidth / 2, r.w - g.lineWidth, r.h - g.lineWidth); g.restore(); }
    });
    cellCtl.hidden = sel < 0;
  };
  const ensureCells = () => {
    const n = layout().cells.length;
    cells = Array.from({ length: n }, (_, i) => cells[i] && cells[i].img < imgs.length ? cells[i] : { img: i % imgs.length, panX: 0, panY: 0, zoom: 1 });
    if (sel >= n) sel = -1;
  };
  const renderLayouts = () => {
    const list = I.LAYOUTS[Math.min(9, Math.max(2, imgs.length))] || [];
    const cur = layout();
    layoutsBox.replaceChildren(...list.map((l) => h("button.i3-lay" + (cur && l.id === cur.id ? ".on" : ""), { type: "button", title: l.name, "aria-label": l.name, onclick: () => { layoutId = l.id; ensureCells(); renderLayouts(); draw(); },
      html: `<svg viewBox="0 0 40 40">${l.cells.map(([x, y, w, hh]) => `<rect x="${x * 40 + 1.5}" y="${y * 40 + 1.5}" width="${w * 40 - 3}" height="${hh * 40 - 3}" rx="2"/>`).join("")}</svg>` })));
  };
  const renderThumbs = () => {
    thumbs.replaceChildren(...imgs.map((im, i) => {
      const c = previewCanvas(im.bmp, 120); c.className = "i3-thumb";
      return h("div.i3-tw", c, h("button.icon-btn.sm", { type: "button", "aria-label": "Remove photo " + (i + 1), title: "Remove", onclick: () => { closeBmp(im.bmp); imgs.splice(i, 1); cells = cells.map((x) => ({ ...x, img: x.img > i ? x.img - 1 : x.img === i ? 0 : x.img })); refresh(); }, html: '<svg viewBox="0 0 24 24"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>' }));
    }));
  };
  const refresh = () => {
    err.show(imgs.length === 1 ? "Add at least one more photo." : "");
    if (imgs.length >= 2 && !(I.LAYOUTS[Math.min(9, imgs.length)] || []).some((l) => l.id === layoutId)) layoutId = null;
    if (imgs.length >= 2) ensureCells();
    renderThumbs(); renderLayouts(); draw();
  };
  const add = async (files) => {
    for (const f of files) {
      if (imgs.length >= 9) { toast("Up to 9 photos."); break; }
      try { imgs.push({ bmp: await loadImage(f), name: f.name }); } catch { toast(`Couldn't read ${f.name}`); }
    }
    refresh();
  };
  // pointer: tap selects / swaps, drag pans
  let pd = null;
  const cellAt = (p) => rects().findIndex((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
  canvas.addEventListener("pointerdown", (e) => { const p = ptIn(canvas, e), i = cellAt(p); if (i < 0) return; pd = { i, p, moved: false, start: { ...cells[i] } }; canvas.setPointerCapture(e.pointerId); e.preventDefault(); });
  canvas.addEventListener("pointermove", (e) => {
    if (!pd) return;
    const p = ptIn(canvas, e), dx = p.x - pd.p.x, dy = p.y - pd.p.y;
    if (!pd.moved && Math.hypot(dx, dy) < canvas.width / 80) return;
    pd.moved = true;
    const r = rects()[pd.i], c = cells[pd.i], im = imgs[c.img], { w, h: hh } = dims(im.bmp);
    const s = Math.max(r.w / w, r.h / hh) * c.zoom, slackX = (w - r.w / s) / 2 * s, slackY = (hh - r.h / s) / 2 * s;
    c.panX = I.clamp(pd.start.panX - (slackX ? dx / slackX : 0), -1, 1); c.panY = I.clamp(pd.start.panY - (slackY ? dy / slackY : 0), -1, 1);
    draw();
  });
  canvas.addEventListener("pointerup", () => {
    if (!pd) return;
    const i = pd.i;
    if (!pd.moved) {
      if (sel >= 0 && sel !== i) { const a = cells[sel].img; cells[sel].img = cells[i].img; cells[i].img = a; cells[sel].panX = cells[sel].panY = cells[i].panX = cells[i].panY = 0; sel = -1; haptic("select"); }
      else sel = sel === i ? -1 : i;
    }
    pd = null; draw();
  });
  canvas.addEventListener("pointercancel", () => { pd = null; });
  const pan = (dx, dy) => { if (sel < 0) return; const c = cells[sel]; c.panX = I.clamp(c.panX + dx * 0.1, -1, 1); c.panY = I.clamp(c.panY + dy * 0.1, -1, 1); draw(); };
  const zoom = (k) => { if (sel < 0) return; const c = cells[sel]; c.zoom = I.clamp(c.zoom * k, 1, 5); draw(); };
  const nextPhoto = () => { if (sel < 0) return; const c = cells[sel]; c.img = (c.img + 1) % imgs.length; c.panX = c.panY = 0; c.zoom = 1; draw(); };
  canvas.addEventListener("keydown", (e) => {
    const n = layout()?.cells.length || 0;
    if (e.key === "Tab" || !n) return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) { e.preventDefault(); e.stopPropagation(); if (sel < 0) { sel = 0; draw(); } else pan(d[0], d[1]); }
    else if (e.key === "+" || e.key === "=") zoom(1.1); else if (e.key === "-") zoom(1 / 1.1);
    else if (e.key === "Enter") { sel = (sel + 1) % n; draw(); }
  });
  cellCtl.append(h("span.small.muted", "Selected cell:"),
    ...[["←", -1, 0], ["→", 1, 0], ["↑", 0, -1], ["↓", 0, 1]].map(([l, dx, dy]) => h("button.btn.ghost.sm", { type: "button", "aria-label": "Move photo " + l, onclick: () => pan(dx, dy) }, l)),
    h("button.btn.ghost.sm", { type: "button", onclick: () => zoom(1.15) }, "Zoom +"), h("button.btn.ghost.sm", { type: "button", onclick: () => zoom(1 / 1.15) }, "Zoom −"),
    h("button.btn.ghost.sm", { type: "button", onclick: nextPhoto }, "Next photo"), h("button.btn.ghost.sm", { type: "button", onclick: () => { sel = -1; draw(); } }, "Done"));
  cellCtl.hidden = true;
  const save = async () => { draw(); const s = sel; sel = -1; draw(); downloadBlob(await canvasToBlob(canvas, fmt, 0.92), `collage.${EXT[fmt]}`); sel = s; draw(); haptic("success"); };
  const bgIn = h("input.i3-color", { type: "color", value: bg, "aria-label": "Background colour", oninput: () => { bg = bgIn.value; ctx.setPref("bg", bg); draw(); } });
  ctx.cleanup(() => imgs.forEach((im) => closeBmp(im.bmp)));
  controls.append(
    h("div.small.muted", "Layout"), layoutsBox, cellCtl,
    h("div.grid2",
      field("Size", select(COLLAGE_SIZES.map((s) => [s[0], `${s[1]} (${s[2]}×${s[3]})`]), sizeId, (v) => { sizeId = v; ctx.setPref("size", v); draw(); }, { "aria-label": "Collage size" })),
      field("Background", bgIn),
      field("Gap", range(0, 80, 1, gap, (v) => { gap = v; ctx.setPref("gap", v); draw(); }, "Gap")),
      field("Rounded corners", range(0, 80, 1, radius, (v) => { radius = v; ctx.setPref("radius", v); draw(); }, "Corner radius"))),
    h("div.row.wrap", fmtSel(fmt, (v) => { fmt = v; ctx.setPref("fmt", v); }), btn("download", "Save collage", save, "primary")));
  return h("div.stack",
    imageInput(ctx, null, { label: "Add photos", hint: "2 to 9 pictures; drop or paste them here", multiple: true, onFiles: add }),
    thumbs, err, stage, controls);
}

/* ========================================================== image splitter */
export function imgsplit(ctx) {
  let bmp = null, name = "image", mode = ctx.pref("mode", "grid"), rows = ctx.pref("rows", 3), cols = ctx.pref("cols", 3), slides = ctx.pref("slides", 3), fmt = ctx.pref("fmt", "image/jpeg");
  const canvas = h("canvas.mdx-canvas");
  const stage = h("div.mdx-stage.i3-stage", { hidden: true }, canvas);
  const info = h("div.small.muted");
  const tiles = h("div.i3-tiles");
  const controls = h("div.stack", { hidden: true });
  // The part of the picture used, and the grid on it.
  const plan = () => {
    const { w, h: hh } = dims(bmp);
    // Never more rows / columns than the picture has pixels (tiles of 0 px).
    if (mode === "grid") return { src: { x: 0, y: 0, w, h: hh }, rows: Math.max(1, Math.min(rows, hh)), cols: Math.max(1, Math.min(cols, w)) };
    // carousel: n square slides side by side → crop to n:1
    const r = I.fitAspect(w, hh, slides);
    return { src: r, rows: 1, cols: Math.max(1, Math.min(slides, Math.floor(r.w))) };
  };
  let prevC = null;
  const draw = () => {
    if (!bmp) return;
    const p = plan(), s = Math.min(1, 1400 / Math.max(p.src.w, p.src.h));
    canvas.width = Math.max(1, Math.round(p.src.w * s)); canvas.height = Math.max(1, Math.round(p.src.h * s));
    const g = canvas.getContext("2d");
    g.drawImage(bmp, p.src.x, p.src.y, p.src.w, p.src.h, 0, 0, canvas.width, canvas.height);
    g.strokeStyle = "#fff"; g.lineWidth = Math.max(2, canvas.width / 300); g.setLineDash([g.lineWidth * 4, g.lineWidth * 3]);
    for (const t of I.gridRects(canvas.width, canvas.height, p.rows, p.cols)) g.strokeRect(t.x, t.y, t.w, t.h);
    const full = I.gridRects(Math.round(p.src.w), Math.round(p.src.h), p.rows, p.cols);
    info.textContent = `${full.length} tiles, each about ${full[0].w} × ${full[0].h} px`;
    prevC = canvas;
    tiles.replaceChildren(...full.map((t, i) => {
      const c = makeCanvas(Math.min(160, t.w), Math.min(160, t.w) * (t.h / t.w));
      c.getContext("2d").drawImage(bmp, p.src.x + t.x, p.src.y + t.y, t.w, t.h, 0, 0, c.width, c.height);
      return h("button.i3-tile", { type: "button", title: `Download tile ${i + 1}`, "aria-label": `Download tile ${i + 1}`, onclick: async () => downloadBlob(await tileBlob(t, p), tileName(i, t)) }, c, h("span.small", String(i + 1)));
    }));
  };
  const tileName = (i, t) => `${name}-${String(i + 1).padStart(2, "0")}${mode === "grid" ? `-r${t.row + 1}c${t.col + 1}` : ""}.${EXT[fmt]}`;
  const tileBlob = (t, p) => { const c = makeCanvas(t.w, t.h); c.getContext("2d").drawImage(bmp, p.src.x + t.x, p.src.y + t.y, t.w, t.h, 0, 0, t.w, t.h); return canvasToBlob(c, fmt, 0.92); };
  const all = async (zip) => {
    const p = plan(), list = I.gridRects(Math.round(p.src.w), Math.round(p.src.h), p.rows, p.cols), items = [];
    for (let i = 0; i < list.length; i++) items.push({ blob: await tileBlob(list[i], p), name: tileName(i, list[i]) });
    if (zip) await zipDownload(items, `${name}-tiles.zip`); else await downloadAll(items);
    haptic("success");
  };
  const open = async (f) => { try { closeBmp(bmp); bmp = await loadImage(f); name = baseName(f.name); stage.hidden = controls.hidden = false; draw(); } catch (e) { toast(e.message); } };
  const rIn = num({ value: String(rows), "aria-label": "Rows" }), cIn = num({ value: String(cols), "aria-label": "Columns" }), sIn = num({ value: String(slides), "aria-label": "Slides" });
  const upd = () => { rows = I.clamp(Math.round(parseNum(rIn.value)) || 1, 1, 20); cols = I.clamp(Math.round(parseNum(cIn.value)) || 1, 1, 20); slides = I.clamp(Math.round(parseNum(sIn.value)) || 2, 2, 20); ctx.setPref("rows", rows); ctx.setPref("cols", cols); ctx.setPref("slides", slides); draw(); };
  [rIn, cIn, sIn].forEach((e) => e.addEventListener("input", upd));
  const gridF = h("div.grid2", field("Rows", rIn), field("Columns", cIn)), slideF = h("div.grid2", field("Square slides", sIn));
  const showMode = () => { gridF.hidden = mode !== "grid"; slideF.hidden = mode === "grid"; };
  const presets = h("div.row.wrap", h("span.small.muted", "Quick:"), ...[[1, 2], [1, 3], [2, 2], [3, 3], [2, 3], [4, 4]].map(([r, c]) => h("button.btn.ghost.sm", { type: "button", onclick: () => { rIn.value = String(r); cIn.value = String(c); upd(); } }, `${r}×${c}`)));
  showMode();
  ctx.cleanup(() => closeBmp(bmp));
  controls.append(
    seg([["grid", "Grid"], ["carousel", "Carousel (square slides)"]], mode, (m) => { mode = m; ctx.setPref("mode", m); showMode(); draw(); }, "Split mode"),
    gridF, slideF, presets, info, tiles,
    h("div.row.wrap", fmtSel(fmt, (v) => { fmt = v; ctx.setPref("fmt", v); }), btn("download", "Download ZIP", () => all(true), "primary"), btn("download", "Download one by one", () => all(false), "ghost")));
  return h("div.stack", imageInput(ctx, open), stage, controls);
}

/* ============================================================== watermark */
export function watermark(ctx) {
  const st = Object.assign({ mode: "text", text: "© " + new Date().getFullYear(), pos: "br", size: 5, opacity: 0.5, color: "#ffffff", tile: false, angle: -30, margin: 3, shadow: true }, ctx.pref("st", {}));
  let pics = [], logo = null, cur = 0, fmt = ctx.pref("fmt", "image/jpeg");
  const save = () => ctx.setPref("st", st);
  const canvas = h("canvas.mdx-canvas");
  const stage = h("div.mdx-stage.i3-stage", { hidden: true }, canvas);
  const picks = h("div.chips.wrap-chips");
  const controls = h("div.stack", { hidden: true });
  // Draw picture + watermark into g (W×H).
  const render = (g, bmp, W, H) => {
    g.drawImage(bmp, 0, 0, W, H);
    const unit = Math.max(W, H) / 100;
    g.save(); g.globalAlpha = st.opacity;
    let w, hh, drawMark;
    if (st.mode === "logo" && logo) {
      const d = dims(logo); w = (st.size * 4 * unit); hh = w * (d.h / d.w);
      drawMark = (x, y) => g.drawImage(logo, x, y, w, hh);
    } else {
      const fs = st.size * unit; g.font = `600 ${fs}px system-ui, -apple-system, Segoe UI, sans-serif`; g.textBaseline = "top";
      w = g.measureText(st.text || " ").width; hh = fs * 1.15;
      drawMark = (x, y) => {
        if (st.shadow) { g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = fs / 8; g.shadowOffsetY = fs / 20; }
        g.fillStyle = st.color; g.fillText(st.text, x, y + fs * 0.05);
      };
    }
    if (st.tile) {
      g.translate(W / 2, H / 2); g.rotate((st.angle * Math.PI) / 180); g.translate(-W / 2, -H / 2);
      const D = Math.hypot(W, H), off = (D - Math.min(W, H)) / 2;
      for (const p of I.tilePositions(D, D, w, hh, Math.max(w, hh) * 0.8)) drawMark(p.x - off, p.y - off);
    } else {
      const p = I.placeBox(W, H, w, hh, st.pos, st.margin * unit);
      drawMark(p.x, p.y);
    }
    g.restore();
  };
  const draw = () => {
    const p = pics[cur];
    if (!p) { stage.hidden = controls.hidden = true; return; }
    stage.hidden = controls.hidden = false;
    const { w, h: hh } = dims(p.bmp), s = Math.min(1, 1400 / Math.max(w, hh));
    canvas.width = Math.round(w * s); canvas.height = Math.round(hh * s);
    render(canvas.getContext("2d"), p.bmp, canvas.width, canvas.height);
  };
  const renderPicks = () => picks.replaceChildren(...(pics.length > 1 ? pics.map((p, i) => h("button.chip" + (i === cur ? ".on" : ""), { type: "button", onclick: () => { cur = i; renderPicks(); draw(); } }, p.name.length > 18 ? p.name.slice(0, 16) + "…" : p.name)) : []));
  const add = async (files) => { for (const f of files) { try { pics.push({ bmp: await loadImage(f), name: f.name }); } catch { toast(`Couldn't read ${f.name}`); } } renderPicks(); draw(); };
  const outBlob = async (p) => { const c = fullCanvas(p.bmp); render(c.getContext("2d"), p.bmp, c.width, c.height); return canvasToBlob(c, fmt, 0.92); };
  const exportAll = async (zip) => {
    const items = [];
    for (const p of pics) items.push({ blob: await outBlob(p), name: `${baseName(p.name)}-watermarked.${EXT[fmt]}` });
    if (zip && items.length > 1) await zipDownload(items, "watermarked.zip"); else await downloadAll(items);
    haptic("success");
  };
  const textIn = input({ value: st.text, "aria-label": "Watermark text", oninput: () => { st.text = textIn.value; save(); draw(); } });
  const colorIn = h("input.i3-color", { type: "color", value: st.color, "aria-label": "Text colour", oninput: () => { st.color = colorIn.value; save(); draw(); } });
  const logoBtn = btn("upload", "Choose logo…", async () => {
    const { pickFiles } = await import("../../core/core.js");
    const f = (await pickFiles({ accept: "image/*" }))[0]; if (!f) return;
    try { closeBmp(logo); logo = await loadImage(f); logoBtn.lastChild.textContent = f.name; draw(); } catch (e) { toast(e.message); }
  }, "ghost");
  const textBox = h("div.grid2", field("Text", textIn), field("Colour", colorIn)), logoBox = h("div.row.wrap", logoBtn, h("span.small.muted", "A PNG with a transparent background works best."));
  const posGrid = h("div.i3-pos", { role: "radiogroup", "aria-label": "Position" }, I.POSITIONS.map((p) => h("button" + (st.pos === p ? ".on" : ""), { type: "button", role: "radio", "aria-label": p, "aria-checked": String(st.pos === p), dataset: { p }, onclick: () => { st.pos = p; save(); for (const b of posGrid.children) { b.classList.toggle("on", b.dataset.p === p); b.setAttribute("aria-checked", String(b.dataset.p === p)); } draw(); } }, h("i"))));
  const posBox = h("div.stack", h("span.small.muted", "Position"), posGrid, field("Margin", range(0, 15, 0.5, st.margin, (v) => { st.margin = v; save(); draw(); }, "Margin")));
  const tileBox = field("Angle", range(-90, 90, 5, st.angle, (v) => { st.angle = v; save(); draw(); }, "Tile angle"));
  const showMode = () => { textBox.hidden = st.mode !== "text"; logoBox.hidden = st.mode !== "logo"; posBox.hidden = st.tile; tileBox.hidden = !st.tile; };
  showMode();
  ctx.cleanup(() => { pics.forEach((p) => closeBmp(p.bmp)); closeBmp(logo); });
  controls.append(
    seg([["text", "Text"], ["logo", "Logo"]], st.mode, (m) => { st.mode = m; save(); showMode(); draw(); }, "Watermark type"),
    textBox, logoBox,
    toggle("Tile across the whole picture", st.tile, (v) => { st.tile = v; save(); showMode(); draw(); }),
    posBox, tileBox,
    h("div.grid2",
      field("Size", range(1, 25, 0.5, st.size, (v) => { st.size = v; save(); draw(); }, "Size")),
      field("Opacity", range(0.05, 1, 0.05, st.opacity, (v) => { st.opacity = v; save(); draw(); }, "Opacity"))),
    toggle("Soft shadow behind text", st.shadow, (v) => { st.shadow = v; save(); draw(); }),
    h("div.row.wrap", fmtSel(fmt, (v) => { fmt = v; ctx.setPref("fmt", v); }), btn("download", "Download all", () => exportAll(false), "primary"), btn("download", "Download as ZIP", () => exportAll(true), "ghost")));
  return h("div.stack", imageInput(ctx, null, { label: "Add pictures", hint: "one or many; drop or paste them here", multiple: true, onFiles: add }), picks, stage, controls);
}

/* ============================================================ image compare */
export function imgcompare(ctx) {
  const slots = [null, null]; // { bmp, name }
  let mode = ctx.pref("mode", "slider"), split = 0.5, opacity = 0.5, threshold = ctx.pref("th", 16);
  const canvas = h("canvas.mdx-canvas.i3-cmp", { tabindex: "0", "aria-label": "Comparison. Drag or use the arrow keys to move the divider." });
  canvas.dataset.nav = "capture";
  const stage = h("div.mdx-stage.i3-stage", { hidden: true }, canvas);
  const stats = h("div.kvs");
  const err = errorBox();
  const label = [h("div.small.muted", "Picture A (before)"), h("div.small.muted", "Picture B (after)")];
  let A = null, B = null, W = 0, H = 0, diffImg = null, diffRes = null;
  const prep = () => {
    if (!slots[0] || !slots[1]) { stage.hidden = ctlBox.hidden = true; return; }
    const da = dims(slots[0].bmp), db = dims(slots[1].bmp), s = Math.min(1, 1400 / Math.max(da.w, da.h));
    W = Math.round(da.w * s); H = Math.round(da.h * s);
    A = makeCanvas(W, H); A.getContext("2d").drawImage(slots[0].bmp, 0, 0, W, H);
    B = makeCanvas(W, H); B.getContext("2d").drawImage(slots[1].bmp, 0, 0, W, H);
    err.show(da.w !== db.w || da.h !== db.h ? `The pictures are different sizes (${da.w}×${da.h} and ${db.w}×${db.h}); B is stretched to match A.` : "");
    stage.hidden = ctlBox.hidden = false;
    computeDiff(); draw();
  };
  const computeDiff = () => {
    const a = A.getContext("2d").getImageData(0, 0, W, H).data, b = B.getContext("2d").getImageData(0, 0, W, H).data;
    diffImg = new ImageData(W, H);
    diffRes = I.diffPixels(a, b, threshold, diffImg.data);
    stats.replaceChildren(kv("Pixels that differ", `${fmtN(diffRes.count)} of ${fmtN(diffRes.total)}`), kv("Changed", `${fmtN(diffRes.percent, { max: 3 })}%`), kv("Identical?", diffRes.count === 0 ? "Yes (at this tolerance)" : "No"));
  };
  const draw = () => {
    if (!A) return;
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext("2d");
    if (mode === "diff") { g.putImageData(diffImg, 0, 0); return; }
    if (mode === "overlay") { g.drawImage(A, 0, 0); g.globalAlpha = opacity; g.drawImage(B, 0, 0); g.globalAlpha = 1; return; }
    const x = Math.round(W * split);
    g.drawImage(A, 0, 0);
    g.drawImage(B, x, 0, W - x, H, x, 0, W - x, H);
    g.fillStyle = "#fff"; g.fillRect(x - Math.max(1, W / 600), 0, Math.max(2, W / 300), H);
    const r = Math.max(12, W / 40); g.beginPath(); g.arc(x, H / 2, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#333"; g.font = `${r}px system-ui`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("⇔", x, H / 2);
    g.font = `600 ${Math.max(12, W / 50)}px system-ui`; g.textBaseline = "top"; g.fillStyle = "rgba(0,0,0,.55)";
    const tag = (t, tx, al) => { g.textAlign = al; g.fillStyle = "rgba(0,0,0,.5)"; const m = g.measureText(t).width + 12; g.fillRect(al === "left" ? tx : tx - m, 8, m, Math.max(12, W / 50) + 10); g.fillStyle = "#fff"; g.fillText(t, al === "left" ? tx + 6 : tx - 6, 13); };
    tag("A", 8, "left"); tag("B", W - 8, "right");
  };
  let dragging = false;
  const setSplit = (e) => { const p = ptIn(canvas, e); split = I.clamp(p.x / W, 0, 1); draw(); };
  canvas.addEventListener("pointerdown", (e) => { if (mode !== "slider") return; dragging = true; canvas.setPointerCapture(e.pointerId); setSplit(e); e.preventDefault(); });
  canvas.addEventListener("pointermove", (e) => { if (dragging) setSplit(e); });
  canvas.addEventListener("pointerup", () => { dragging = false; });
  canvas.addEventListener("keydown", (e) => {
    const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!d) return; e.preventDefault(); e.stopPropagation();
    if (mode === "slider") split = I.clamp(split + d * 0.05, 0, 1); else if (mode === "overlay") { opacity = I.clamp(opacity + d * 0.05, 0, 1); opR.value = String(opacity); rangeFill(opR); }
    draw();
  });
  const opR = range(0, 1, 0.01, opacity, (v) => { opacity = v; draw(); }, "B opacity");
  const thR = range(0, 128, 1, threshold, (v) => { threshold = v; ctx.setPref("th", v); thL.textContent = `Tolerance: ${v}`; if (A) { computeDiff(); draw(); } }, "Tolerance");
  const thL = h("span", `Tolerance: ${threshold}`);
  const opF = h("label.field", h("span", "Opacity of B"), opR), thF = h("label.field", thL, thR);
  const splitR = range(0, 1, 0.01, split, (v) => { split = v; draw(); }, "Divider position");
  const splitF = h("label.field", h("span", "Divider"), splitR);
  const showMode = () => { opF.hidden = mode !== "overlay"; splitF.hidden = mode !== "slider"; };
  showMode();
  const ctlBox = h("div.stack", { hidden: true },
    seg([["slider", "Slider"], ["overlay", "Overlay"], ["diff", "Difference"]], mode, (m) => { mode = m; ctx.setPref("mode", m); showMode(); draw(); }, "View"),
    splitF, opF, thF, stats,
    btn("download", "Save the difference picture", async () => { if (!diffImg) return; const c = makeCanvas(W, H); c.getContext("2d").putImageData(diffImg, 0, 0); downloadBlob(await canvasToBlob(c, "image/png"), "difference.png"); }, "ghost sm"));
  const slotIn = (i) => dropZone({ accept: "image/*", multiple: false, label: i ? "Open picture B" : "Open picture A", hint: i ? "after / new" : "before / original", onFiles: async (fs) => {
    const f = fs.find(isImage); if (!f) return toast("That isn't a picture.");
    try { closeBmp(slots[i]?.bmp); slots[i] = { bmp: await loadImage(f), name: f.name }; label[i].textContent = `${i ? "B" : "A"}: ${f.name}`; prep(); } catch (e) { toast(e.message); }
  } });
  if (ctx.input?.files) setTimeout(async () => { const fs = ctx.input.files.filter(isImage).slice(0, 2); for (let i = 0; i < fs.length; i++) { slots[i] = { bmp: await loadImage(fs[i]), name: fs[i].name }; label[i].textContent = `${i ? "B" : "A"}: ${fs[i].name}`; } prep(); }, 0);
  ctx.cleanup(() => slots.forEach((s) => closeBmp(s?.bmp)));
  return h("div.stack", h("div.grid2", h("div.stack", slotIn(0), label[0]), h("div.stack", slotIn(1), label[1])), err, stage, ctlBox);
}

/* =============================================================== sketch pad */
const SK_COLORS = ["#111111", "#ffffff", "#e53935", "#fb8c00", "#fdd835", "#43a047", "#1e88e5", "#8e24aa", "#6d4c41", "#9e9e9e"];
export async function sketch(ctx) {
  const saved = (await ctx.saved.get("sketch", null)) || { strokes: [], bg: "white", ratio: 0.625 };
  let strokes = saved.strokes || [], redo = [], bg = saved.bg || "white", ratio = saved.ratio || 0.625;
  let color = ctx.pref("color", "#111111"), size = ctx.pref("size", 6), tool = "pen", cur = null;
  const canvas = h("canvas.i3-sketch", { "aria-label": "Drawing area" });
  canvas.dataset.nav = "off";
  const wrap = h("div.i3-sketch-wrap", canvas);
  const persist = debounce(() => ctx.saved.set("sketch", { strokes, bg, ratio }), 600);
  const BGS = { white: "#ffffff", paper: "#fbf7ec", black: "#111111", grid: "#ffffff", dots: "#ffffff" };
  // Coordinates are stored as fractions of the canvas width, so the drawing scales.
  const paintBg = (g, W, H) => {
    g.fillStyle = BGS[bg] || "#fff"; g.fillRect(0, 0, W, H);
    if (bg === "grid" || bg === "dots") {
      const step = W / 32; g.fillStyle = g.strokeStyle = "rgba(30,136,229,.22)"; g.lineWidth = Math.max(1, W / 1600);
      if (bg === "grid") { g.beginPath(); for (let x = step; x < W; x += step) { g.moveTo(x, 0); g.lineTo(x, H); } for (let y = step; y < H; y += step) { g.moveTo(0, y); g.lineTo(W, y); } g.stroke(); }
      else for (let x = step; x < W; x += step) for (let y = step; y < H; y += step) { g.beginPath(); g.arc(x, y, Math.max(1, W / 900), 0, 7); g.fill(); }
    }
  };
  const strokeOn = (g, s, W) => {
    const pts = s.p; if (!pts.length) return;
    g.save();
    g.globalCompositeOperation = "source-over";
    g.strokeStyle = g.fillStyle = s.eraser ? (BGS[bg] || "#fff") : s.c;
    g.lineCap = g.lineJoin = "round";
    if (pts.length < 6) { g.beginPath(); g.arc(pts[0] * W, pts[1] * W, (s.w * W * (pts[2] || 0.5) * 1.6) / 2, 0, 7); g.fill(); }
    for (let i = 3; i < pts.length; i += 3) {
      g.lineWidth = Math.max(0.5, s.w * W * (0.35 + (pts[i + 2] ?? 0.5) * 1.3));
      g.beginPath(); g.moveTo(pts[i - 3] * W, pts[i - 2] * W); g.lineTo(pts[i] * W, pts[i + 1] * W); g.stroke();
    }
    g.restore();
  };
  const redraw = (g = canvas.getContext("2d"), W = canvas.width, H = canvas.height) => { paintBg(g, W, H); for (const s of strokes) strokeOn(g, s, W); if (cur) strokeOn(g, cur, W); };
  const fit = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.max(200, wrap.clientWidth || 800);
    const W = Math.round(w * dpr), H = Math.round(W * ratio);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    redraw();
  };
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, ((e.clientY - r.top) / r.width)]; };
  const pressureOf = (e) => (e.pointerType === "pen" && e.pressure > 0 ? e.pressure : 0.5);
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button > 0 && e.pointerType === "mouse") return;
    canvas.setPointerCapture(e.pointerId); e.preventDefault();
    const [x, y] = pos(e);
    cur = { c: color, w: size / 800, eraser: tool === "eraser", p: [x, y, pressureOf(e)] };
    redraw();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!cur) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    const g = canvas.getContext("2d"), W = canvas.width;
    for (const ev of evs.length ? evs : [e]) {
      const [x, y] = pos(ev), p = cur.p, n = p.length;
      if (Math.hypot(x - p[n - 3], y - p[n - 2]) < 0.0015) continue;
      p.push(+x.toFixed(4), +y.toFixed(4), +pressureOf(ev).toFixed(2));
      strokeOn(g, { ...cur, p: p.slice(n - 3) }, W);
    }
  });
  const end = () => { if (!cur) return; strokes.push(cur); cur = null; redo = []; persist(); redraw(); };
  canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);
  const undo = () => { if (!strokes.length) return; redo.push(strokes.pop()); persist(); redraw(); };
  const redoF = () => { if (!redo.length) return; strokes.push(redo.pop()); persist(); redraw(); };
  ctx.key("ctrl+z", "Undo", undo); ctx.key("ctrl+y", "Redo", redoF); ctx.key("ctrl+shift+z", "Redo", redoF);
  ctx.on(window, "resize", debounce(fit, 150));
  const colorBtns = h("div.i3-colors", { role: "radiogroup", "aria-label": "Colour" });
  const custom = h("input.i3-color", { type: "color", value: color, "aria-label": "Custom colour", oninput: () => setColor(custom.value) });
  const setColor = (c) => { color = c; tool = "pen"; ctx.setPref("color", c); toolSeg.value = "pen"; for (const b of colorBtns.children) if (b.dataset && b.dataset.c) b.classList.toggle("on", b.dataset.c === c); };
  colorBtns.append(...SK_COLORS.map((c) => h("button.i3-cbtn" + (c === color ? ".on" : ""), { type: "button", "aria-label": "Colour " + c, dataset: { c }, style: { background: c }, onclick: () => setColor(c) })), custom);
  const toolSeg = seg([["pen", "Pen"], ["eraser", "Eraser"]], tool, (t) => { tool = t; }, "Tool");
  const sizeL = h("span", `Size: ${size}`);
  const save = async () => {
    const W = 2400, H = Math.round(W * ratio), c = makeCanvas(W, H);
    redraw(c.getContext("2d"), W, H);
    downloadBlob(await canvasToBlob(c, "image/png"), `sketch-${new Date().toISOString().slice(0, 10)}.png`); haptic("success");
  };
  const clearAll = () => { if (!strokes.length) return; redo = strokes.slice().reverse(); strokes = []; persist(); redraw(); toast("Cleared", { action: "Undo", onAction: () => { strokes = redo.reverse(); redo = []; persist(); redraw(); } }); };
  requestAnimationFrame(fit);
  setTimeout(fit, 200);
  return h("div.stack.i3-sk",
    h("div.row.wrap.i3-sk-bar", toolSeg, btn("back", "Undo", undo, "ghost sm"), btn("forward10", "Redo", redoF, "ghost sm"), btn("delete", "Clear", clearAll, "ghost sm"), btn("download", "Save PNG", save, "primary sm")),
    colorBtns,
    wrap,
    h("div.grid2",
      h("label.field", sizeL, range(1, 40, 1, size, (v) => { size = v; ctx.setPref("size", v); sizeL.textContent = `Size: ${v}`; }, "Brush size")),
      field("Paper", select([["white", "White"], ["paper", "Cream paper"], ["black", "Blackboard"], ["grid", "Squared"], ["dots", "Dotted"]], bg, (v) => { bg = v; persist(); redraw(); }, { "aria-label": "Paper" })),
      field("Shape", select([["0.625", "Landscape 16:10"], ["0.5625", "Wide 16:9"], ["1", "Square"], ["1.414", "Portrait (A4)"]], String(ratio), (v) => { ratio = +v; persist(); fit(); }, { "aria-label": "Canvas shape" }))),
    h("p.small.muted", "Your drawing is kept on this device until you clear it. A pen's pressure changes the line width."));
}
