// Renders an edit recipe onto a canvas: geometry (rotate, flip, straighten,
// perspective, crop), the pixel pipeline (pixels.js), privacy masks, red-eye
// and overlays (drawings, shapes, text, stickers). Also exports files.
import { normalizeRecipe, rotatedSize, coverScale, resizeTo, hasPixelOps, effectiveAdjust } from "./recipe.js";
import { processPixels, pixelate, boxBlur, airlight } from "./pixels.js";
import { prePass, needsPre, fullPass, canvasLimit, fitCanvas, qualityForSize } from "./pipeline.js";
import { runPixels } from "./pixjob.js";
import { device } from "../core/core.js";
import { warpMap, perspectiveFn, lensFn } from "./geometry.js";
import { liquifyField, liquifyMapper } from "./liquify.js";
import { glColorPass } from "./glpipe.js";
import { exifSegment, insertExifSegment, setOrientation, stripGps, stripPngMetadata, sniff, jpegWithoutGps, jpegStripAll, scrubMoov } from "./exif.js";
import { decodeBitmap, getFile, canvasToBlob, lib } from "./library.js";
import { on } from "./store.js";
import { stickerPaths } from "./stickers.js";

export const FONTS = [
  { id: "sans", label: "Sans", css: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
  { id: "serif", label: "Serif", css: "Georgia, 'Times New Roman', serif" },
  { id: "impact", label: "Poster", css: "Impact, 'Anton', 'Arial Black', 'Helvetica Neue', sans-serif" },
  { id: "mono", label: "Mono", css: "ui-monospace, 'Cascadia Code', Menlo, Consolas, monospace" },
  { id: "hand", label: "Hand", css: "'Segoe Print', 'Bradley Hand', 'Comic Sans MS', 'Chalkboard SE', cursive" },
  { id: "script", label: "Script", css: "'Brush Script MT', 'Snell Roundhand', 'Segoe Script', cursive" },
];
export const fontCss = (id) => (FONTS.find((f) => f.id === id) || FONTS[0]).css;

export function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}
// Frees a canvas' pixel memory now instead of whenever the garbage collector
// runs (matters on phones, where a few 24 MP canvases exhaust memory).
export function releaseCanvas(c) {
  if (!c) return;
  if (typeof ImageBitmap !== "undefined" && c instanceof ImageBitmap) { c.close(); return; }
  if (c.width !== undefined) { try { c.width = 0; c.height = 0; } catch {} }
}
export const deviceCanvasLimit = () => canvasLimit({ apple: device.apple || device.platform === "ios", lowEnd: device.lowEnd, mobile: device.mobile });

// A readable reason when a photo can't be decoded here (HEIC on most browsers, odd TIFFs...).
const FORMAT_NAMES = { heic: "HEIC / HEIF", avif: "AVIF", tiff: "TIFF", webp: "WebP", gif: "GIF" };
export async function decodeError(file) {
  let kind = "";
  try { kind = sniff(new Uint8Array(await file.slice(0, 32).arrayBuffer())); } catch {}
  if (!kind && /\.(heic|heif)$/i.test(file.name || "")) kind = "heic";
  const name = FORMAT_NAMES[kind];
  if (kind === "heic") return new Error("This browser can't open HEIC / HEIF photos. Some browsers can, or set your phone camera to save JPEG and import again.");
  return new Error(name ? `This browser can't decode this ${name} file.` : "This file couldn't be decoded. It may be damaged or in a format this browser doesn't support.");
}

/* --------------------------------------------------------------- sources */

const bitmapCache = new Map(); // id → { bmp, full }
export async function loadBitmap(item, { maxSide = 0 } = {}) {
  const key = item.id + "|" + maxSide;
  if (bitmapCache.has(key)) return bitmapCache.get(key);
  const file = await getFile(item, { ask: true });
  if (!file) throw new Error("The original file isn't available on this device.");
  // Never ask for more than this device can put on a canvas (a 50 MP photo on a phone).
  const lim = deviceCanvasLimit();
  if (item.w && item.h) { const f = fitCanvas(item.w, item.h, lim); if (f.scaled) maxSide = Math.min(maxSide || Infinity, Math.max(f.w, f.h)); }
  let bmp = null;
  // Decode straight to the size we need when the browser can (no full-size copy in memory).
  if (maxSide && item.w && item.h && Math.max(item.w, item.h) > maxSide * 1.5 && typeof createImageBitmap === "function" && !/\.(cr2|cr3|nef|arw|dng|raf|orf|rw2|pef|srw|tiff?)$/i.test(item.name || "")) {
    try {
      const k = maxSide / Math.max(item.w, item.h);
      bmp = await createImageBitmap(file, { imageOrientation: "from-image", resizeWidth: Math.max(1, Math.round(item.w * k)), resizeHeight: Math.max(1, Math.round(item.h * k)), resizeQuality: "high" });
      // the resize must have been applied to the oriented image; otherwise fall back
      if (Math.abs(bmp.width / bmp.height - item.w / item.h) > 0.02) { bmp.close(); bmp = null; }
    } catch { bmp = null; }
  }
  if (!bmp) {
    try { bmp = await decodeBitmap(file); }
    catch { throw await decodeError(file); }
  }
  if (!maxSide) { const f = fitCanvas(bmp.width, bmp.height, lim); if (f.scaled) maxSide = Math.max(f.w, f.h); }
  if (maxSide && Math.max(bmp.width, bmp.height) > maxSide) {
    const k = maxSide / Math.max(bmp.width, bmp.height);
    const c = makeCanvas(bmp.width * k, bmp.height * k);
    const ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close && bmp.close();
    bmp = c;
  }
  // at most one huge (> 16 MP) bitmap stays cached: each costs 64+ MB
  if (bmp.width * bmp.height > 16e6) for (const [k, v] of [...bitmapCache]) if (v.width * v.height > 16e6) bitmapCache.delete(k);
  bitmapCache.set(key, bmp);
  // evicted bitmaps are not closed: a Create tool or the editor may still be drawing them (GC frees them)
  while (bitmapCache.size > 4) bitmapCache.delete(bitmapCache.keys().next().value);
  return bmp;
}
export function dropBitmaps(id) {
  for (const k of [...bitmapCache.keys()]) if (k.startsWith(id + "|")) bitmapCache.delete(k);
}
// The Hidden vault locked: forget decoded pixels of encrypted photos.
on("vaultlock", () => {
  for (const k of [...bitmapCache.keys()]) { const it = lib.items.get(k.slice(0, k.lastIndexOf("|"))); if (it && it.enc) bitmapCache.delete(k); }
});

/* -------------------------------------------------------------- geometry */

// The rotated + flipped + straightened + perspective-corrected frame, uncropped.
// `scale` multiplies the source size.
export function geometryCanvas(src, r, scale = 1) {
  const W = src.width * scale, H = src.height * scale;
  const { w: fw, h: fh } = rotatedSize(W, H, r.rotate);
  const c = makeCanvas(fw, fh);
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  const k = r.straighten ? coverScale(c.width, c.height, r.straighten) : 1;
  ctx.translate(c.width / 2, c.height / 2);
  if (r.straighten) ctx.rotate((r.straighten * Math.PI) / 180);
  ctx.scale(k * (r.flipH ? -1 : 1), k * (r.flipV ? -1 : 1));
  if (r.rotate) ctx.rotate((r.rotate * Math.PI) / 180);
  ctx.drawImage(src, -W / 2, -H / 2, W, H);
  const p = r.perspective || {};
  const k2 = p.v || p.h ? keystone(c, p.h || 0, p.v || 0) : c;
  const k3 = r.warp || r.lens ? warpCanvas(k2, r) : k2;
  return r.liquify && r.liquify.length ? liquifyCanvas(k3, r.liquify) : k3;
}
// Liquify strokes (liquify.js) as a displacement-field warp of the whole frame.
function liquifyCanvas(src, strokes) {
  const W = src.width, H = src.height;
  const F = liquifyField(strokes, W / H);
  const map = liquifyMapper(F, W, H);
  const sctx = src.getContext("2d", { willReadFrequently: true });
  const img = sctx.getImageData(0, 0, W, H);
  const out = warpMap(img, W, H, (x, y) => { const q = map(x, y); return [Math.min(W - 0.5, Math.max(0.5, q[0])), Math.min(H - 0.5, Math.max(0.5, q[1]))]; });
  const c = makeCanvas(W, H);
  c.getContext("2d").putImageData(new ImageData(out.data, W, H), 0, 0);
  return c;
}

// True perspective (4-point homography) and lens distortion, one resampling pass.
function warpCanvas(src, r) {
  const W = src.width, H = src.height;
  const persp = r.warp ? perspectiveFn(r.warp, W, H) : null;
  const lens = r.lens ? lensFn(r.lens / 100, W, H) : null;
  if (!persp && !lens) return src;
  const sctx = src.getContext("2d", { willReadFrequently: true });
  const img = sctx.getImageData(0, 0, W, H);
  const out = warpMap(img, W, H, (x, y) => { let q = persp ? persp(x, y) : [x, y]; if (lens) q = lens(q[0], q[1]); return q; });
  const c = makeCanvas(W, H);
  c.getContext("2d").putImageData(new ImageData(out.data, W, H), 0, 0);
  return c;
}
// Haze brightness from a small copy (same for preview and export).
function hazeOf(canvas) {
  const s = makeCanvas(48, Math.max(1, Math.round(48 * canvas.height / canvas.width)));
  const x = s.getContext("2d", { willReadFrequently: true });
  x.drawImage(canvas, 0, 0, s.width, s.height);
  return airlight(x.getImageData(0, 0, s.width, s.height));
}
const needsHaze = (r) => !!(effectiveAdjust(r).dehaze || (r.local || []).some((L) => L.adj && L.adj.dehaze));
const needsCpuAfterColor = (r) => { const a = effectiveAdjust(r); return !!(a.clarity || a.sharpen || a.blur || a.vignette || a.grain || r.lut || r.fx || (r.local || []).some((L) => L.adj && Object.keys(L.adj).length)); };

// Perspective-lite: rows (vertical) or columns (horizontal) are scaled
// progressively, then the result is zoomed just enough to hide the edges.
function keystone(src, ph, pv) {
  let cur = src;
  if (pv) {
    const t = (pv / 100) * 0.3;
    const out = makeCanvas(cur.width, cur.height), ctx = out.getContext("2d");
    const minS = Math.min(1 - t, 1 + t);
    const zoom = 1 / Math.max(0.2, minS);
    const rows = cur.height, step = Math.max(1, Math.round(rows / 900));
    for (let y = 0; y < rows; y += step) {
      const u = y / rows;
      const s = (1 + t * (2 * u - 1)) * zoom;          // pv > 0: top narrower in the source → widened
      const w = cur.width * s;
      const sy = rows / 2 + (y - rows / 2) / zoom;
      ctx.drawImage(cur, 0, sy, cur.width, step / zoom + 0.5, (cur.width - w) / 2, y, w, step + 0.5);
    }
    cur = out;
  }
  if (ph) {
    const t = (ph / 100) * 0.3;
    const out = makeCanvas(cur.width, cur.height), ctx = out.getContext("2d");
    const zoom = 1 / Math.max(0.2, Math.min(1 - t, 1 + t));
    const cols = cur.width, step = Math.max(1, Math.round(cols / 900));
    for (let x = 0; x < cols; x += step) {
      const u = x / cols;
      const s = (1 + t * (2 * u - 1)) * zoom;
      const hgt = cur.height * s;
      const sx = cols / 2 + (x - cols / 2) / zoom;
      ctx.drawImage(cur, sx, 0, step / zoom + 0.5, cur.height, x, (cur.height - hgt) / 2, step + 0.5, hgt);
    }
    cur = out;
  }
  return cur;
}

/* ---------------------------------------------------------------- render */

// Only rotate / flip / crop: drawn straight from the source with one transform
// (no full-size intermediate canvas, which halves the memory of a 50 MP export).
const simpleGeometry = (r) => !r.straighten && !r.warp && !r.lens && !(r.liquify && r.liquify.length) && !(r.perspective && (r.perspective.h || r.perspective.v));
function frameDraw(ctx, src, r, crop, outW, outH, fw, fh) {
  ctx.save();
  ctx.scale(outW / (crop.w * fw), outH / (crop.h * fh));
  ctx.translate(-crop.x * fw + fw / 2, -crop.y * fh + fh / 2);
  ctx.scale(r.flipH ? -1 : 1, r.flipV ? -1 : 1);
  if (r.rotate) ctx.rotate((r.rotate * Math.PI) / 180);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  ctx.restore();
}
// Geometry + crop into an output canvas of the right size.
// Output size of render(src, recipe, opts) without rendering anything.
export function outputSize(src, recipe, opts = {}) {
  const r = normalizeRecipe(recipe);
  const { w: fw, h: fh } = rotatedSize(src.width, src.height, r.rotate);
  const crop = opts.uncropped || !r.crop ? { x: 0, y: 0, w: 1, h: 1 } : r.crop;
  const cw = fw * crop.w, ch = fh * crop.h;
  if (opts.outW && opts.outH) return { w: opts.outW, h: opts.outH, r, fw, fh, crop, cw, ch };
  const k = opts.maxSide ? Math.min(1, opts.maxSide / Math.max(cw, ch)) : 1;
  return { w: Math.max(1, Math.round(cw * k)), h: Math.max(1, Math.round(ch * k)), r, fw, fh, crop, cw, ch };
}
// Would render() run the slow per-pixel stage on the CPU (main thread) for this recipe?
// With the GPU preview only colour runs on the GPU; detail, effects, masks and retouching don't.
export const cpuPreviewWork = (recipe, gl = false) => {
  const r = normalizeRecipe(recipe);
  return needsPre(r) || (hasPixelOps(r) && (!gl || needsCpuAfterColor(r)));
};
function geometryStage(src, recipe, opts) {
  const { w: outW, h: outH, r, fw, fh, crop, cw, ch } = outputSize(src, recipe, opts);
  const out = makeCanvas(outW, outH);
  const ctx = out.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  if (simpleGeometry(r)) frameDraw(ctx, src, r, crop, outW, outH, fw, fh);
  else {
    // geometry at just enough resolution for the output
    const gScale = Math.min(1, Math.max(outW / cw, outH / ch) * 1.0001);
    const g = geometryCanvas(src, r, gScale);
    ctx.drawImage(g, crop.x * g.width, crop.y * g.height, crop.w * g.width, crop.h * g.height, 0, 0, outW, outH);
    releaseCanvas(g);
  }
  return { r, out, ctx, crop, outW, outH, scale: outW / cw }; // scale: preview-to-full ratio, keeps detail effects consistent
}

// opts: { maxSide, outW, outH, uncropped, noPixels, noOverlays, seed, gl (preview on the GPU when possible) }
export function render(src, recipe, opts = {}) {
  const { r, out, ctx, crop, outW, outH, scale } = geometryStage(src, recipe, opts);
  const pre = needsPre(r);
  if (!opts.noPixels && (hasPixelOps(r) || pre)) {
    let img = ctx.getImageData(0, 0, outW, outH);
    if (pre) prePass(img, r, crop);
    if (hasPixelOps(r)) {
      const A = needsHaze(r) ? hazeOf(out) : 0.9;
      let gpu = null;
      if (opts.gl) {
        if (pre) ctx.putImageData(img, 0, 0);
        gpu = glColorPass(out, r, A);
      }
      if (gpu) {
        ctx.clearRect(0, 0, outW, outH);
        ctx.drawImage(gpu, 0, 0);
        if (needsCpuAfterColor(r)) { img = ctx.getImageData(0, 0, outW, outH); processPixels(img, r, { scale, seed: opts.seed || 7, crop, A, skipColor: true }); ctx.putImageData(img, 0, 0); }
        img = null;
      } else processPixels(img, r, { scale, seed: opts.seed || 7, crop, A });
    }
    if (img) ctx.putImageData(img, 0, 0);
  }
  if (!opts.noOverlays) drawOverlays(out, r.overlays, { skipMasks: false });
  return out;
}

// Same result as render(), but the pixel work runs in a worker (pixjob.js) so
// the page stays responsive. opts also: lane (worker lane), outSharpen (export).
export async function renderAsync(src, recipe, opts = {}) {
  const { r, out, ctx, crop, outW, outH, scale } = geometryStage(src, recipe, opts);
  if (!opts.noPixels && (hasPixelOps(r) || needsPre(r) || (opts.outSharpen && opts.outSharpen !== "off"))) {
    const A = hasPixelOps(r) && needsHaze(r) ? hazeOf(out) : 0.9;
    const pOpts = { crop, scale, seed: opts.seed || 7, A, outSharpen: opts.outSharpen };
    let data = null;
    try { data = await runPixels(ctx.getImageData(0, 0, outW, outH), r, pOpts, opts.lane || "main"); }
    catch (e) { if (e && e.cancelled) { releaseCanvas(out); throw e; } console.warn("FreePhotos: pixel worker failed, running inline", e); data = null; }
    if (data) ctx.putImageData(new ImageData(data, outW, outH), 0, 0);
    else { const img = ctx.getImageData(0, 0, outW, outH); fullPass(img, r, pOpts); ctx.putImageData(img, 0, 0); }
  }
  if (!opts.noOverlays) drawOverlays(out, r.overlays, { skipMasks: false });
  return out;
}

/* -------------------------------------------------------------- overlays */

export function drawOverlays(canvas, overlays, { only = null, selected = null } = {}) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height, M = Math.min(W, H);
  for (const o of overlays) {
    if (only && !only.includes(o.type)) continue;
    if (o.type === "mask") applyMask(canvas, o);
  }
  for (const o of overlays) {
    if (only && !only.includes(o.type)) continue;
    if (o.hidden) continue;
    ctx.save();
    // layer opacity (0..1) and blend mode (canvas composite operation)
    if (o.opacity != null && o.opacity < 1) ctx.globalAlpha = Math.max(0, +o.opacity);
    if (o.blend && o.blend !== "normal") ctx.globalCompositeOperation = o.blend;
    if (o.type === "draw") drawStroke(ctx, o, W, H, M);
    else if (o.type === "shape") drawShape(ctx, o, W, H, M);
    else if (o.type === "text") drawText(ctx, o, W, H, M);
    else if (o.type === "sticker") drawSticker(ctx, o, W, H, M);
    ctx.restore();
    if (selected === o) drawSelection(ctx, overlayBox(o, W, H, M, ctx));
  }
}

function strokePath(ctx, pts, W, H) {
  ctx.beginPath();
  if (!pts.length) return;
  ctx.moveTo(pts[0][0] * W, pts[0][1] * H);
  if (pts.length === 1) { ctx.lineTo(pts[0][0] * W + 0.1, pts[0][1] * H); return; }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = ((pts[i][0] + pts[i + 1][0]) / 2) * W, my = ((pts[i][1] + pts[i + 1][1]) / 2) * H;
    ctx.quadraticCurveTo(pts[i][0] * W, pts[i][1] * H, mx, my);
  }
  const l = pts[pts.length - 1];
  ctx.lineTo(l[0] * W, l[1] * H);
}
function drawStroke(ctx, o, W, H, M) {
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.strokeStyle = o.color || "#ff3b30";
  ctx.lineWidth = Math.max(1, (o.width || 0.01) * M);
  if (o.tool === "highlight") { ctx.globalAlpha = 0.35; ctx.lineCap = "square"; ctx.lineWidth *= 2.4; ctx.globalCompositeOperation = "multiply"; }
  else if (o.tool === "marker") ctx.globalAlpha = 0.85;
  else if (o.tool === "neon") { ctx.shadowColor = o.color; ctx.shadowBlur = ctx.lineWidth * 2; }
  strokePath(ctx, o.points || [], W, H);
  ctx.stroke();
  if (o.tool === "neon") { ctx.shadowBlur = 0; ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth *= 0.35; ctx.stroke(); }
}
function drawShape(ctx, o, W, H, M) {
  const x1 = o.x1 * W, y1 = o.y1 * H, x2 = o.x2 * W, y2 = o.y2 * H;
  const lw = Math.max(1, (o.width || 0.008) * M);
  ctx.lineWidth = lw; ctx.strokeStyle = o.color || "#ff3b30"; ctx.fillStyle = o.color || "#ff3b30";
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  if (o.shape === "rect") { ctx.beginPath(); ctx.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)); o.fill ? ctx.fill() : ctx.stroke(); }
  else if (o.shape === "ellipse") { ctx.beginPath(); ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2 || 1, Math.abs(y2 - y1) / 2 || 1, 0, 0, Math.PI * 2); o.fill ? ctx.fill() : ctx.stroke(); }
  else {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    if (o.shape === "arrow") {
      const a = Math.atan2(y2 - y1, x2 - x1), L = Math.max(lw * 3.2, 10);
      ctx.beginPath();
      ctx.moveTo(x2 + Math.cos(a) * lw * 0.5, y2 + Math.sin(a) * lw * 0.5);
      ctx.lineTo(x2 - L * Math.cos(a - 0.45), y2 - L * Math.sin(a - 0.45));
      ctx.lineTo(x2 - L * Math.cos(a + 0.45), y2 - L * Math.sin(a + 0.45));
      ctx.closePath(); ctx.fill();
    }
  }
}
function textLines(o) { return String(o.text || "").split("\n"); }
function textMetrics(ctx, o, M) {
  const size = Math.max(4, (o.size || 0.08) * M);
  ctx.font = `${o.italic ? "italic " : ""}${o.bold === false ? 400 : 700} ${size}px ${fontCss(o.font)}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = o.spacing ? (o.spacing / 100) * size + "px" : "0px";
  const lines = textLines(o);
  const widths = lines.map((l) => ctx.measureText(l || " ").width);
  const lh = size * 1.18;
  return { size, lines, widths, w: Math.max(...widths, size * 0.5), h: lh * lines.length, lh };
}
function drawText(ctx, o, W, H, M) {
  const m = textMetrics(ctx, o, M);
  const x = o.x * W, y = o.y * H;
  ctx.translate(x, y);
  if (o.rot) ctx.rotate((o.rot * Math.PI) / 180);
  if (o.curve && m.lines.length === 1 && m.lines[0]) return drawCurvedText(ctx, o, m);
  ctx.textBaseline = "middle";
  ctx.textAlign = o.align || "center";
  const ax = ctx.textAlign === "left" ? -m.w / 2 : ctx.textAlign === "right" ? m.w / 2 : 0;
  if (o.bg) {
    const pad = m.size * 0.28;
    ctx.fillStyle = o.bg;
    roundRect(ctx, -m.w / 2 - pad, -m.h / 2 - pad * 0.6, m.w + pad * 2, m.h + pad * 1.2, pad * 0.9);
    ctx.fill();
  }
  if (o.shadow) { ctx.shadowColor = o.shadowColor || "rgba(0,0,0,.55)"; ctx.shadowBlur = m.size * 0.18; ctx.shadowOffsetY = m.size * 0.05; }
  m.lines.forEach((line, i) => {
    const ly = -m.h / 2 + m.lh * (i + 0.5);
    if (o.outline) { ctx.lineWidth = Math.max(2, m.size * 0.12); ctx.strokeStyle = o.outlineColor || "#000"; ctx.lineJoin = "round"; ctx.strokeText(line, ax, ly); }
    ctx.fillStyle = o.color || "#fff";
    ctx.fillText(line, ax, ly);
  });
}
// Text along an arc: curve -100..100 (negative bends downwards). Single line only.
function drawCurvedText(ctx, o, m) {
  const text = m.lines[0];
  const chars = [...text];
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0);
  const bend = (o.curve / 100) * Math.PI * 1.6;          // total angle the text spans
  const R = total / Math.abs(bend);
  const dir = o.curve > 0 ? 1 : -1;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  if (o.shadow) { ctx.shadowColor = o.shadowColor || "rgba(0,0,0,.55)"; ctx.shadowBlur = m.size * 0.18; ctx.shadowOffsetY = m.size * 0.05; }
  let a = -bend / 2 * dir;
  ctx.translate(0, R * dir);
  for (let i = 0; i < chars.length; i++) {
    const step = (widths[i] / total) * bend * dir;
    a += step / 2;
    ctx.save();
    ctx.rotate(a);
    ctx.translate(0, -R * dir);
    if (o.outline) { ctx.lineWidth = Math.max(2, m.size * 0.12); ctx.strokeStyle = o.outlineColor || "#000"; ctx.lineJoin = "round"; ctx.strokeText(chars[i], 0, 0); }
    ctx.fillStyle = o.color || "#fff";
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
    a += step / 2;
  }
}
function drawSticker(ctx, o, W, H, M) {
  const size = Math.max(6, (o.size || 0.15) * M);
  ctx.translate(o.x * W, o.y * H);
  if (o.rot) ctx.rotate((o.rot * Math.PI) / 180);
  if (o.flip) ctx.scale(-1, 1);
  if (o.svg) {
    const paths = stickerPaths(o.svg);
    if (!paths) return;
    const k = size / 100;
    ctx.scale(k, k); ctx.translate(-50, -50);
    if (o.shadow) { ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = 6 / k * 0.5; ctx.shadowOffsetY = 2; }
    for (const p of paths) {
      if (o.outline !== false) { ctx.lineWidth = 6; ctx.lineJoin = "round"; ctx.strokeStyle = o.outlineColor || "#fff"; ctx.stroke(p.path); }
      ctx.fillStyle = p.fill || o.color || "#ff2d55";
      ctx.fill(p.path, p.rule);
    }
    return;
  }
  ctx.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(o.emoji || "⭐", 0, size * 0.05);
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
export { roundRect };

// Bounding box (canvas px, unrotated) for hit-testing and selection outlines.
export function overlayBox(o, W, H, M, ctx) {
  if (o.type === "text") {
    const c = ctx || makeCanvas(1, 1).getContext("2d");
    const m = textMetrics(c, o, M);
    return { cx: o.x * W, cy: o.y * H, w: m.w + m.size * 0.6, h: m.h + m.size * 0.4, rot: o.rot || 0 };
  }
  if (o.type === "sticker") { const s = (o.size || 0.15) * M; return { cx: o.x * W, cy: o.y * H, w: s * 1.15, h: s * 1.15, rot: o.rot || 0 }; }
  if (o.type === "shape") { return { cx: ((o.x1 + o.x2) / 2) * W, cy: ((o.y1 + o.y2) / 2) * H, w: Math.abs(o.x2 - o.x1) * W + 16, h: Math.abs(o.y2 - o.y1) * H + 16, rot: 0 }; }
  if (o.type === "draw" || o.type === "mask") {
    const pts = o.points || [];
    if (!pts.length) return null;
    let a = 1, b = 1, c = 0, d = 0;
    for (const [x, y] of pts) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
    const pad = (o.width || 0.01) * M;
    return { cx: ((a + c) / 2) * W, cy: ((b + d) / 2) * H, w: (c - a) * W + pad * 2, h: (d - b) * H + pad * 2, rot: 0 };
  }
  if (o.type === "redeye") { const r = o.r * M; return { cx: o.x * W, cy: o.y * H, w: r * 2, h: r * 2, rot: 0 }; }
  return null;
}
export function hitOverlay(overlays, px, py, W, H) {
  const M = Math.min(W, H);
  for (let i = overlays.length - 1; i >= 0; i--) {
    const o = overlays[i];
    const b = overlayBox(o, W, H, M);
    if (!b) continue;
    const a = (-b.rot * Math.PI) / 180;
    const dx = px - b.cx, dy = py - b.cy;
    const x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a);
    if (Math.abs(x) <= Math.max(b.w, 24) / 2 && Math.abs(y) <= Math.max(b.h, 24) / 2) return o;
  }
  return null;
}
function drawSelection(ctx, b) {
  if (!b) return;
  ctx.save();
  ctx.translate(b.cx, b.cy);
  ctx.rotate((b.rot * Math.PI) / 180);
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#fff";
  ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
  ctx.strokeStyle = "#c026d3";
  ctx.lineDashOffset = 5;
  ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
  ctx.restore();
}

// Privacy masks: blur or pixelate along a brush stroke or inside a rectangle.
let filterOK = null;
function canFilter() {
  if (filterOK == null) { try { const c = makeCanvas(1, 1).getContext("2d"); c.filter = "blur(2px)"; filterOK = c.filter === "blur(2px)"; } catch { filterOK = false; } }
  return filterOK;
}
function applyMask(canvas, o) {
  const W = canvas.width, H = canvas.height, M = Math.min(W, H);
  const mask = makeCanvas(W, H), mctx = mask.getContext("2d");
  mctx.fillStyle = mctx.strokeStyle = "#000";
  if (o.rect) mctx.fillRect(o.rect.x * W, o.rect.y * H, o.rect.w * W, o.rect.h * H);
  else {
    mctx.lineCap = "round"; mctx.lineJoin = "round";
    mctx.lineWidth = Math.max(4, (o.width || 0.05) * M);
    strokePath(mctx, o.points || [], W, H);
    mctx.stroke();
  }
  const fx = makeCanvas(W, H), fctx = fx.getContext("2d");
  const strength = o.strength || 1;
  if (o.mode === "pixelate") {
    const block = Math.max(4, Math.round(M * 0.035 * strength));
    const small = makeCanvas(Math.ceil(W / block), Math.ceil(H / block));
    const sctx = small.getContext("2d");
    sctx.drawImage(canvas, 0, 0, small.width, small.height);
    fctx.imageSmoothingEnabled = false;
    fctx.drawImage(small, 0, 0, W, H);
  } else {
    const r = Math.max(3, M * 0.025 * strength);
    if (canFilter()) { fctx.filter = `blur(${r}px)`; fctx.drawImage(canvas, 0, 0); fctx.filter = "none"; }
    else {
      const ctx = canvas.getContext("2d");
      const img = ctx.getImageData(0, 0, W, H);
      const out = new ImageData(boxBlur(img.data, W, H, r / 2, 3), W, H);
      fctx.putImageData(out, 0, 0);
    }
  }
  fctx.globalCompositeOperation = "destination-in";
  fctx.drawImage(mask, 0, 0);
  canvas.getContext("2d").drawImage(fx, 0, 0);
}
void pixelate; void effectiveAdjust;

/* ---------------------------------------------------------------- export */

export const FORMATS = [
  { type: "image/jpeg", label: "JPEG", ext: "jpg", lossy: true },
  { type: "image/png", label: "PNG", ext: "png", lossy: false },
  { type: "image/webp", label: "WebP", ext: "webp", lossy: true },
  { type: "image/avif", label: "AVIF", ext: "avif", lossy: true },
];
const encodable = new Map();
export async function canEncode(type) {
  if (encodable.has(type)) return encodable.get(type);
  const b = await new Promise((res) => makeCanvas(2, 2).toBlob((x) => res(x), type, 0.8));
  const ok = !!(b && b.type === type);
  encodable.set(type, ok);
  return ok;
}
export const extFor = (type) => (FORMATS.find((f) => f.type === type) || FORMATS[0]).ext;
export const baseName = (name) => String(name || "photo").replace(/\.[^.]+$/, "");

// opts: { format, quality (1-100), resize: {mode,...}, metadata: "strip" | "nogps" | "keep", background }
// opts also: outSharpen ("off" | "low" | "std" | "high"), targetBytes (lossy formats), onLimit(w, h) when the size had to shrink.
export async function exportItem(item, recipe, opts = {}) {
  const src = await loadBitmap(item);
  const r = normalizeRecipe(recipe);
  const { w: fw, h: fh } = rotatedSize(src.width, src.height, r.rotate);
  const crop = r.crop || { w: 1, h: 1 };
  let size = resizeTo(Math.round(fw * crop.w), Math.round(fh * crop.h), opts.resize);
  const fit = fitCanvas(size.w, size.h, deviceCanvasLimit());
  if (fit.scaled) { size = fit; opts.onLimit && opts.onLimit(fit.w, fit.h); }
  const canvas = await renderAsync(src, r, { outW: size.w, outH: size.h, outSharpen: opts.outSharpen, lane: "export" });
  try { return await encodeCanvas(canvas, { ...opts, original: item }); }
  finally { releaseCanvas(canvas); }
}

export async function encodeCanvas(canvas, opts = {}) {
  let type = opts.format || "image/jpeg";
  if (!(await canEncode(type))) type = "image/jpeg";
  let c = canvas;
  if (type === "image/jpeg") {
    // JPEG has no transparency: put it on white (or the chosen background)
    const flat = makeCanvas(canvas.width, canvas.height), ctx = flat.getContext("2d");
    ctx.fillStyle = opts.background || "#fff"; ctx.fillRect(0, 0, flat.width, flat.height); ctx.drawImage(canvas, 0, 0);
    c = flat;
  }
  const enc = (q) => new Promise((res) => c.toBlob((b) => res(b), type, q / 100));
  let blob = null;
  if (opts.targetBytes && FORMATS.find((f) => f.type === type && f.lossy)) {
    // smallest loss of quality that still fits under the size the user asked for
    const cache = new Map();
    const got = await qualityForSize(async (q) => { const b = await enc(q); cache.set(q, b); return b ? b.size : Infinity; }, opts.targetBytes * 0.97, { min: 25, max: Math.min(95, opts.quality || 92) });
    blob = cache.get(got.quality) || null;
    if (opts.onTarget) opts.onTarget(got);
  }
  if (!blob) blob = await enc(opts.quality || 90);
  if (!blob) blob = await canvasToBlob(c, "image/png");
  if (c !== canvas) releaseCanvas(c);
  // Canvas output has no metadata. "Keep" carries the original EXIF over (orientation reset).
  if (type === "image/jpeg" && opts.original && opts.metadata && opts.metadata !== "strip") {
    try {
      const f = await getFile(opts.original);
      if (f) {
        const head = new Uint8Array(await f.slice(0, 262144).arrayBuffer());
        let seg = exifSegment(head);
        if (seg) {
          seg = setOrientation(seg, 1);
          if (opts.metadata === "nogps") seg = stripGps(seg);
          blob = new Blob([insertExifSegment(new Uint8Array(await blob.arrayBuffer()), seg)], { type });
        }
      }
    } catch {}
  }
  return blob;
}

// The original file, optionally without metadata (JPEG/PNG losslessly, videos in place,
// other images re-encoded). Round 8: never falls back to the untouched file when info
// should be removed - it throws instead (videos used to leave with their location, a
// JPEG the segment walker couldn't follow kept everything, and a photo this browser
// can't decode, e.g. HEIC, was shared as is).
export const NOT_CLEANED = "Couldn't remove the location and camera info from this file in this browser, so it was left out.";
export async function originalForSharing(item, metadata = "strip") {
  const f = await getFile(item, { ask: true });
  if (!f) return null;
  if (metadata === "keep") return f;
  if (item.kind === "video") return scrubVideo(f, metadata);
  const head = new Uint8Array(await f.slice(0, 16).arrayBuffer());
  const kind = sniff(head);
  if (kind === "jpeg") {
    const bytes = new Uint8Array(await f.arrayBuffer());
    const out = metadata === "nogps" ? jpegWithoutGps(bytes) : jpegStripAll(bytes);
    if (out) return new Blob([out], { type: "image/jpeg" });
    // couldn't be cleaned losslessly: re-encode below
  } else if (kind === "png") return new Blob([stripPngMetadata(new Uint8Array(await f.arrayBuffer()))], { type: "image/png" });
  else if (kind === "gif") return f;
  // WebP/HEIC/AVIF/TIFF (or an odd JPEG): re-encode (drops metadata) as high-quality JPEG
  let bmp;
  try { bmp = await decodeBitmap(f); } catch { throw new Error(NOT_CLEANED); }
  const c = makeCanvas(bmp.width, bmp.height);
  c.getContext("2d").drawImage(bmp, 0, 0);
  return encodeCanvas(c, { format: "image/jpeg", quality: 95 });
}
// MP4 / MOV: location (and for "strip" camera) atoms in the "moov" box are blanked in
// place (same size, so the file stays valid); the rest of the file is passed through.
const MAX_MOOV = 64 * 1048576;
async function scrubVideo(f, metadata) {
  let off = 0, moov = null;
  for (let n = 0; n < 64 && off + 8 <= f.size; n++) {
    const h = new Uint8Array(await f.slice(off, off + 16).arrayBuffer());
    if (h.length < 8) break;
    let size = ((h[0] << 24) >>> 0) + ((h[1] << 16) | (h[2] << 8) | h[3]);
    const type = String.fromCharCode(h[4], h[5], h[6], h[7]);
    if (size === 1) size = (((h[8] << 24) >>> 0) + ((h[9] << 16) | (h[10] << 8) | h[11])) * 4294967296 + (((h[12] << 24) >>> 0) + ((h[13] << 16) | (h[14] << 8) | h[15]));
    else if (size === 0) size = f.size - off;
    if (size < 8) break;
    if (type === "moov") { moov = { start: off, end: Math.min(f.size, off + size) }; break; }
    off += size;
  }
  if (!moov) return f; // not an MP4 / MOV (WebM, ...): no location atoms we know of
  if (moov.end - moov.start > MAX_MOOV) throw new Error(NOT_CLEANED);
  const { bytes } = scrubMoov(new Uint8Array(await f.slice(moov.start, moov.end).arrayBuffer()), { camera: metadata === "strip" });
  return new Blob([f.slice(0, moov.start), bytes, f.slice(moov.end)], { type: f.type });
}
