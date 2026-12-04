// The whole per-pixel stage of a render, in one place so the main thread
// (render.js) and the pixel worker (pixelworker.js) run exactly the same code:
//   prePass   retouching (heal / clone / healing brush), red-eye, lens corrections
//   fullPass  prePass + the colour / detail / mask / finishing pipeline (pixels.js)
// plus output sharpening for exports. Pure: ImageData-like { data, width, height }.
import { processPixels, healPass, fixRedEye, boxBlur } from "./pixels.js";
import { opticsPass } from "./optics.js";
import { hasPixelOps } from "./recipe.js";

const FULL = { x: 0, y: 0, w: 1, h: 1 };

// Does this recipe need the pre-pass at all?
export const needsPre = (r) => !!(r && (r.optics || (r.overlays || []).some((o) => o.type === "heal" || o.type === "clone" || o.type === "redeye")));

export function prePass(img, r, crop = FULL) {
  const ov = r.overlays || [];
  if (ov.some((o) => o.type === "heal" || o.type === "clone")) healPass(img, ov, crop);
  const { width: w, height: h } = img;
  for (const o of ov) if (o.type === "redeye") fixRedEye(img, o.x * w, o.y * h, o.r * Math.min(w, h));
  if (r.optics) opticsPass(img, r.optics, crop);
  return img;
}

// opts: { crop, scale, seed, A, outSharpen }
export function fullPass(img, r, opts = {}) {
  const crop = opts.crop || FULL;
  if (needsPre(r)) prePass(img, r, crop);
  if (hasPixelOps(r)) processPixels(img, r, { scale: opts.scale || 1, seed: opts.seed || 7, crop, A: opts.A });
  if (opts.outSharpen) outputSharpen(img, opts.outSharpen);
  return img;
}

// Output sharpening for the final size (a resized export looks softer than the
// original): a small unsharp mask, with a threshold so flat skies stay clean.
export const OUT_SHARPEN = [["off", "Off"], ["low", "Low"], ["std", "Standard"], ["high", "High"]];
const SHARP_AMOUNT = { low: 0.35, std: 0.6, high: 0.95 };
export function outputSharpen(img, level) {
  const k = SHARP_AMOUNT[level];
  if (!k) return img;
  const { width: w, height: h, data: d } = img;
  const blurred = boxBlur(d, w, h, 1, 1);
  for (let i = 0; i < d.length; i += 4) {
    const diff = Math.abs(d[i] - blurred[i]) + Math.abs(d[i + 1] - blurred[i + 1]) + Math.abs(d[i + 2] - blurred[i + 2]);
    if (diff < 6) continue; // noise floor
    for (let c = 0; c < 3; c++) d[i + c] = d[i + c] + (d[i + c] - blurred[i + c]) * k;
  }
  return img;
}

// Largest canvas this browser will draw. Phones and Safari refuse canvases above
// ~16.7 MP (and draw nothing at all), desktops allow 16384 px on a side.
export function canvasLimit({ apple = false, lowEnd = false, mobile = false } = {}) {
  if (apple || mobile) return { area: 16777216, side: 8192 };
  if (lowEnd) return { area: 33554432, side: 8192 };
  return { area: 268435456, side: 16384 };
}
// Fits w×h inside a canvas limit, keeping the aspect ratio. Returns { w, h, scaled }.
export function fitCanvas(w, h, limit) {
  let k = 1;
  if (w * h > limit.area) k = Math.sqrt(limit.area / (w * h));
  k = Math.min(k, limit.side / Math.max(w, h, 1));
  if (k >= 1) return { w, h, scaled: false };
  return { w: Math.max(1, Math.floor(w * k)), h: Math.max(1, Math.floor(h * k)), scaled: true };
}

// Encoder quality that lands under a file-size target: binary search over the
// quality (encode(q) → Promise<size in bytes>). Returns { quality, size, fits }.
export async function qualityForSize(encode, target, { min = 30, max = 95, steps = 6 } = {}) {
  let lo = min, hi = max, best = null;
  const top = await encode(hi);
  if (top <= target) return { quality: hi, size: top, fits: true };
  for (let i = 0; i < steps && hi - lo > 1; i++) {
    const q = Math.round((lo + hi) / 2);
    const s = await encode(q);
    if (s <= target) { best = { quality: q, size: s, fits: true }; lo = q; } else hi = q;
  }
  if (best) return best;
  const s = await encode(min);
  return { quality: min, size: s, fits: s <= target };
}
