// Renders an edit recipe onto a canvas: geometry (rotate, flip, straighten,
// perspective, crop), the pixel pipeline (pixels.js), privacy masks, red-eye
// and overlays (drawings, shapes, text, stickers). Also exports files.
import { normalizeRecipe, rotatedSize, coverScale, resizeTo, hasPixelOps, effectiveAdjust } from "./recipe.js";
import { processPixels, fixRedEye, pixelate, boxBlur } from "./pixels.js";
import { exifSegment, insertExifSegment, setOrientation, stripGps, stripJpegMetadata, stripPngMetadata, sniff, parseMeta, orientationSegment } from "./exif.js";
import { decodeBitmap, getFile, canvasToBlob } from "./library.js";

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

/* --------------------------------------------------------------- sources */

const bitmapCache = new Map(); // id → { bmp, full }
export async function loadBitmap(item, { maxSide = 0 } = {}) {
  const key = item.id + "|" + maxSide;
  if (bitmapCache.has(key)) return bitmapCache.get(key);
  const file = await getFile(item, { ask: true });
  if (!file) throw new Error("The original file isn't available on this device.");
  let bmp = await decodeBitmap(file);
  if (maxSide && Math.max(bmp.width, bmp.height) > maxSide) {
    const k = maxSide / Math.max(bmp.width, bmp.height);
    const c = makeCanvas(bmp.width * k, bmp.height * k);
    const ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close && bmp.close();
    bmp = c;
  }
  bitmapCache.set(key, bmp);
  while (bitmapCache.size > 4) { const [k, v] = bitmapCache.entries().next().value; v.close && v.close(); bitmapCache.delete(k); }
  return bmp;
}
export function dropBitmaps(id) {
  for (const [k, v] of bitmapCache) if (k.startsWith(id + "|")) { v.close && v.close(); bitmapCache.delete(k); }
}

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
  return p.v || p.h ? keystone(c, p.h || 0, p.v || 0) : c;
}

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

// opts: { maxSide, outW, outH, uncropped, noPixels, noOverlays, seed }
export function render(src, recipe, opts = {}) {
  const r = normalizeRecipe(recipe);
  const { w: fw, h: fh } = rotatedSize(src.width, src.height, r.rotate);
  const crop = opts.uncropped || !r.crop ? { x: 0, y: 0, w: 1, h: 1 } : r.crop;
  const cw = fw * crop.w, ch = fh * crop.h;
  let outW, outH;
  if (opts.outW && opts.outH) { outW = opts.outW; outH = opts.outH; }
  else {
    const k = opts.maxSide ? Math.min(1, opts.maxSide / Math.max(cw, ch)) : 1;
    outW = Math.max(1, Math.round(cw * k)); outH = Math.max(1, Math.round(ch * k));
  }
  // geometry at just enough resolution for the output
  const gScale = Math.min(1, Math.max(outW / cw, outH / ch) * 1.0001);
  const g = geometryCanvas(src, r, gScale);
  const out = makeCanvas(outW, outH);
  const ctx = out.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(g, crop.x * g.width, crop.y * g.height, crop.w * g.width, crop.h * g.height, 0, 0, outW, outH);
  const scale = outW / cw; // preview-to-full ratio, keeps detail effects consistent
  const redeyes = r.overlays.filter((o) => o.type === "redeye");
  if (!opts.noPixels && (hasPixelOps(r) || redeyes.length)) {
    const img = ctx.getImageData(0, 0, outW, outH);
    for (const o of redeyes) fixRedEye(img, o.x * outW, o.y * outH, o.r * Math.min(outW, outH));
    if (hasPixelOps(r)) processPixels(img, r, { scale, seed: opts.seed || 7 });
    ctx.putImageData(img, 0, 0);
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
    ctx.save();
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
  ctx.font = `${o.bold === false ? 400 : 700} ${size}px ${fontCss(o.font)}`;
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
  ctx.textBaseline = "middle";
  ctx.textAlign = o.align || "center";
  const ax = ctx.textAlign === "left" ? -m.w / 2 : ctx.textAlign === "right" ? m.w / 2 : 0;
  if (o.bg) {
    const pad = m.size * 0.28;
    ctx.fillStyle = o.bg;
    roundRect(ctx, -m.w / 2 - pad, -m.h / 2 - pad * 0.6, m.w + pad * 2, m.h + pad * 1.2, pad * 0.9);
    ctx.fill();
  }
  if (o.shadow) { ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = m.size * 0.18; ctx.shadowOffsetY = m.size * 0.05; }
  m.lines.forEach((line, i) => {
    const ly = -m.h / 2 + m.lh * (i + 0.5);
    if (o.outline) { ctx.lineWidth = Math.max(2, m.size * 0.12); ctx.strokeStyle = o.outlineColor || "#000"; ctx.lineJoin = "round"; ctx.strokeText(line, ax, ly); }
    ctx.fillStyle = o.color || "#fff";
    ctx.fillText(line, ax, ly);
  });
}
function drawSticker(ctx, o, W, H, M) {
  const size = Math.max(6, (o.size || 0.15) * M);
  ctx.translate(o.x * W, o.y * H);
  if (o.rot) ctx.rotate((o.rot * Math.PI) / 180);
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
export async function exportItem(item, recipe, opts = {}) {
  const src = await loadBitmap(item);
  const r = normalizeRecipe(recipe);
  const { w: fw, h: fh } = rotatedSize(src.width, src.height, r.rotate);
  const crop = r.crop || { w: 1, h: 1 };
  const size = resizeTo(Math.round(fw * crop.w), Math.round(fh * crop.h), opts.resize);
  const canvas = render(src, r, { outW: size.w, outH: size.h });
  return encodeCanvas(canvas, { ...opts, original: item });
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
  let blob = await new Promise((res) => c.toBlob((b) => res(b), type, (opts.quality || 90) / 100));
  if (!blob) blob = await canvasToBlob(c, "image/png");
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

// The original file, optionally without metadata (JPEG/PNG losslessly, other images re-encoded).
export async function originalForSharing(item, metadata = "strip") {
  const f = await getFile(item, { ask: true });
  if (!f) return null;
  if (metadata === "keep" || item.kind === "video") return f;
  const head = new Uint8Array(await f.slice(0, 16).arrayBuffer());
  const kind = sniff(head);
  if (kind === "jpeg") {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (metadata === "nogps") {
      const seg = exifSegment(bytes);
      return new Blob([seg ? insertExifSegment(stripJpegMetadata(bytes), stripGps(seg)) : bytes], { type: "image/jpeg" });
    }
    const orient = (parseMeta(bytes.subarray(0, 262144)) || {}).orientation || 1;
    const clean = stripJpegMetadata(bytes);
    return new Blob([orient > 1 ? insertExifSegment(clean, orientationSegment(orient)) : clean], { type: "image/jpeg" });
  }
  if (kind === "png") return new Blob([stripPngMetadata(new Uint8Array(await f.arrayBuffer()))], { type: "image/png" });
  if (kind === "gif") return f;
  // WebP/HEIC/AVIF/TIFF: re-encode (drops metadata) as high-quality JPEG
  try {
    const bmp = await decodeBitmap(f);
    const c = makeCanvas(bmp.width, bmp.height);
    c.getContext("2d").drawImage(bmp, 0, 0);
    return encodeCanvas(c, { format: "image/jpeg", quality: 95 });
  } catch { return f; }
}
