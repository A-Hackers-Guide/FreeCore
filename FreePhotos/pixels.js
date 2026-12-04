// Pixel pipeline for the editor: tone, colour, curves, colour mixer, filter
// extras, clarity / sharpen / soften, vignette and grain, plus red-eye and
// histograms. Works on ImageData-like objects { data: Uint8ClampedArray, width, height }
// so it's pure and testable in node. render.js handles the canvas side.
import { effectiveAdjust, effectiveHsl, filterExtras, curveLUT, isIdentityCurve, HSL_BANDS, clampN } from "./recipe.js";

const smooth = (a, b, x) => { const t = clampN((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Per-channel tone curve (same for R, G, B): exposure, brightness, contrast, whites, blacks, fade.
export function toneLUT(adj) {
  const ev = ((adj.exposure || 0) / 100) * 2;           // ±2 stops
  const gain = Math.pow(2, ev);
  const gamma = Math.pow(2, -((adj.brightness || 0) / 100) * 0.85);
  const c = (adj.contrast || 0) / 100;
  const cf = 1 + c * 0.75;
  const w = (adj.whites || 0) / 100, bl = (adj.blacks || 0) / 100;
  const fade = (adj.fade || 0) / 100;
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    let x = i / 255;
    if (ev) x = Math.pow(Math.min(1, Math.pow(x, 2.2) * gain), 1 / 2.2);
    if (gamma !== 1) x = Math.pow(x, gamma);
    if (c > 0) {
      // soft S-curve: stretch the midtones, roll off into the ends instead of hard clipping
      const k = 4 + c * 8;
      const sig = (v) => 1 / (1 + Math.exp(-k * (v - 0.5)));
      const s = (sig(x) - sig(0)) / (sig(1) - sig(0));
      x = x + (s - x) * Math.min(1, c * 1.4);
    } else if (c < 0) x = 0.5 + (x - 0.5) * cf;
    if (w) x = x + w * 0.25 * smooth(0.45, 1, x);
    if (bl) x = x + bl * 0.22 * (1 - smooth(0, 0.55, x));
    if (fade) x = fade * 0.18 + x * (1 - fade * 0.28);
    lut[i] = Math.round(clampN(x, 0, 1) * 255);
  }
  return lut;
}

// Luminance curve for highlights / shadows recovery.
export function lumaLUT(adj) {
  const hi = (adj.highlights || 0) / 100, sh = (adj.shadows || 0) / 100;
  const lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const L = i / 255;
    let y = L;
    if (hi) y += hi * 0.28 * smooth(0.45, 1, L) * (hi < 0 ? 1 : 1 - L * 0.6);
    if (sh) y += sh * 0.3 * (1 - smooth(0, 0.6, L)) * (sh > 0 ? 1 : Math.min(1, L * 3));
    lut[i] = clampN(y, 0, 1);
  }
  return lut;
}

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}
function hue2rgb(p, q, t) {
  if (t < 0) t += 1; if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}
function hslToRgb(h, s, l) {
  if (s <= 0) return [l, l, l];
  h = (((h % 360) + 360) % 360) / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  return [hue2rgb(p, q, h + 1 / 3), hue2rgb(p, q, h), hue2rgb(p, q, h - 1 / 3)];
}
export { rgbToHsl, hslToRgb };

// Weight of a hue (degrees) for each colour band: smooth, overlapping bands.
function bandWeights(h, out) {
  for (let i = 0; i < HSL_BANDS.length; i++) {
    const c = HSL_BANDS[i].hue;
    const prev = HSL_BANDS[(i + HSL_BANDS.length - 1) % HSL_BANDS.length].hue;
    const next = HSL_BANDS[(i + 1) % HSL_BANDS.length].hue;
    let d = h - c; if (d > 180) d -= 360; if (d < -180) d += 360;
    let span = d >= 0 ? next - c : c - prev; if (span <= 0) span += 360;
    const t = Math.abs(d) / span;
    out[i] = t >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * t);
  }
  return out;
}

// The per-pixel colour pass. Mutates img.data.
export function colorPass(img, recipe) {
  const adj = effectiveAdjust(recipe);
  const hsl = effectiveHsl(recipe);
  const extras = filterExtras(recipe);
  const d = img.data;
  const tone = toneLUT(adj);
  const lum = lumaLUT(adj);
  const useLum = !!(adj.highlights || adj.shadows);
  const t = (adj.temperature || 0) / 100, ti = (adj.tint || 0) / 100;
  const gr = 1 + t * 0.16 + ti * 0.05, gg = 1 - ti * 0.12, gb = 1 - t * 0.16 + ti * 0.05;
  const wb = gr !== 1 || gg !== 1 || gb !== 1;
  const sat = 1 + (adj.saturation || 0) / 100, vib = (adj.vibrance || 0) / 100;
  const useSat = sat !== 1 || vib !== 0;
  const bands = hsl ? HSL_BANDS.map((b) => hsl[b.key] || { h: 0, s: 0, l: 0 }) : null;
  const useHsl = !!(bands && bands.some((b) => b.h || b.s || b.l));
  const w = new Float32Array(HSL_BANDS.length);
  const cv = recipe.curves && !(isIdentityCurve(recipe.curves.rgb) && isIdentityCurve(recipe.curves.r) && isIdentityCurve(recipe.curves.g) && isIdentityCurve(recipe.curves.b)) ? recipe.curves : null;
  let cr = null, cg = null, cb = null;
  if (cv) {
    const m = curveLUT(cv.rgb), lr = curveLUT(cv.r), lg = curveLUT(cv.g), lb = curveLUT(cv.b);
    cr = new Uint8Array(256); cg = new Uint8Array(256); cb = new Uint8Array(256);
    for (let i = 0; i < 256; i++) { cr[i] = lr[m[i]]; cg[i] = lg[m[i]]; cb[i] = lb[m[i]]; }
  }
  const mono = extras ? extras.mono : 0, sepia = extras ? extras.sepia : 0, split = extras && extras.split;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], g = d[i + 1], b = d[i + 2];
    if (wb) { r = r * gr; g = g * gg; b = b * gb; r = r > 255 ? 255 : r; g = g > 255 ? 255 : g; b = b > 255 ? 255 : b; }
    r = tone[r | 0]; g = tone[g | 0]; b = tone[b | 0];
    let R = r / 255, G = g / 255, B = b / 255;
    if (useLum) {
      const L = 0.2126 * R + 0.7152 * G + 0.0722 * B;
      const L2 = lum[(L * 255) | 0];
      if (L > 0.04) { const k = L2 / L; R *= k; G *= k; B *= k; } else { const a = L2 - L; R += a; G += a; B += a; }
    }
    if (useSat) {
      const L = 0.2126 * R + 0.7152 * G + 0.0722 * B;
      let s = sat;
      if (vib) {
        const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
        const cur = mx - mn;
        // protect skin-ish tones a little (r > g > b) when boosting
        const skin = R > G && G > B && vib > 0 ? 0.5 : 1;
        s *= 1 + vib * (1 - cur) * skin;
      }
      R = L + (R - L) * s; G = L + (G - L) * s; B = L + (B - L) * s;
    }
    if (useHsl) {
      let [h, s, l] = rgbToHsl(clampN(R, 0, 1), clampN(G, 0, 1), clampN(B, 0, 1));
      if (s > 0.02) {
        bandWeights(h, w);
        let dh = 0, ds = 0, dl = 0;
        for (let k = 0; k < bands.length; k++) { if (!w[k]) continue; dh += bands[k].h * w[k]; ds += bands[k].s * w[k]; dl += bands[k].l * w[k]; }
        const sw = Math.min(1, s * 2.5);
        h += dh * 0.3;
        s = clampN(s * (1 + ds / 100), 0, 1);
        l = clampN(l + (dl / 100) * 0.25 * sw, 0, 1);
        [R, G, B] = hslToRgb(h, s, l);
      }
    }
    if (mono) {
      const L = 0.299 * R + 0.587 * G + 0.114 * B;
      R += (L - R) * mono; G += (L - G) * mono; B += (L - B) * mono;
    }
    if (sepia) {
      const sr = R * 0.393 + G * 0.769 + B * 0.189, sg = R * 0.349 + G * 0.686 + B * 0.168, sb = R * 0.272 + G * 0.534 + B * 0.131;
      R += (sr - R) * sepia; G += (sg - G) * sepia; B += (sb - B) * sepia;
    }
    if (split) {
      const L = clampN(0.2126 * R + 0.7152 * G + 0.0722 * B, 0, 1);
      const shw = 1 - smooth(0, 0.55, L), hiw = smooth(0.45, 1, L);
      R += split.sh[0] * shw + split.hi[0] * hiw; G += split.sh[1] * shw + split.hi[1] * hiw; B += split.sh[2] * shw + split.hi[2] * hiw;
    }
    r = R * 255; g = G * 255; b = B * 255;
    r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; b = b < 0 ? 0 : b > 255 ? 255 : b;
    if (cr) { r = cr[r | 0]; g = cg[g | 0]; b = cb[b | 0]; }
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
  return img;
}

// Separable box blur (RGB, alpha untouched). Three passes ≈ Gaussian.
export function boxBlur(src, w, h, r, passes = 1) {
  r = Math.max(0, Math.round(r));
  let a = new Uint8ClampedArray(src);
  if (!r) return a;
  let b = new Uint8ClampedArray(a.length);
  for (let p = 0; p < passes; p++) {
    blurLine(a, b, w, h, r, true);
    blurLine(b, a, w, h, r, false);
  }
  return a;
}
function blurLine(src, dst, w, h, r, horizontal) {
  const len = horizontal ? w : h, lines = horizontal ? h : w;
  const step = horizontal ? 4 : w * 4;
  const div = 2 * r + 1;
  for (let l = 0; l < lines; l++) {
    const base = horizontal ? l * w * 4 : l * 4;
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += src[base + clampN(k, 0, len - 1) * step + c];
      for (let x = 0; x < len; x++) {
        dst[base + x * step + c] = sum / div;
        const add = clampN(x + r + 1, 0, len - 1), rem = clampN(x - r, 0, len - 1);
        sum += src[base + add * step + c] - src[base + rem * step + c];
      }
    }
    for (let x = 0; x < len; x++) dst[base + x * step + 3] = src[base + x * step + 3];
  }
}

// Detail pass: clarity (large-radius local contrast), sharpen (unsharp mask), soften.
// `scale` = preview size / full size so previews match the export.
export function detailPass(img, recipe, scale = 1) {
  const adj = effectiveAdjust(recipe);
  const { width: w, height: h } = img;
  let d = img.data;
  const side = Math.min(w, h);
  if (adj.clarity) {
    const blurred = boxBlur(d, w, h, Math.max(2, side * 0.015), 2);
    const k = adj.clarity / 100 * 0.8;
    for (let i = 0; i < d.length; i += 4) {
      const L = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
      const mid = 1 - Math.abs(2 * L - 1) * 0.7; // strongest in midtones
      for (let c = 0; c < 3; c++) d[i + c] = d[i + c] + (d[i + c] - blurred[i + c]) * k * mid;
    }
  }
  if (adj.sharpen) {
    const blurred = boxBlur(d, w, h, Math.max(1, 1.2 * scale * (side > 1500 ? 1.5 : 1)), 1);
    const k = adj.sharpen / 100 * 1.6;
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = d[i + c] + (d[i + c] - blurred[i + c]) * k;
  }
  if (adj.blur) {
    const r = (adj.blur / 100) * side * 0.012;
    if (r >= 0.5) { const out = boxBlur(d, w, h, r, 3); d.set(out); }
  }
  return img;
}

// Small deterministic PRNG so grain looks the same in the preview and the export.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Vignette and grain (always last, on the final framing).
export function finishPass(img, recipe, scale = 1, seed = 7) {
  const adj = effectiveAdjust(recipe);
  const vig = (adj.vignette || 0) / 100, grain = (adj.grain || 0) / 100;
  if (!vig && !grain) return img;
  const { width: w, height: h, data: d } = img;
  const cx = w / 2, cy = h / 2, maxR = Math.sqrt(cx * cx + cy * cy);
  const rnd = mulberry32(seed);
  // grain cell grows with image size so it reads the same at any resolution
  const cell = Math.max(1, Math.round(1.4 * scale * Math.max(1, Math.min(w, h) / 1400)));
  let row = cell > 1 ? new Float32Array(Math.ceil(w / cell) + 1) : null;
  for (let y = 0; y < h; y++) {
    if (row && y % cell === 0) for (let k = 0; k < row.length; k++) row[k] = rnd() - 0.5;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let m = 1, add = 0;
      if (vig) {
        const dx = x - cx, dy = y - cy;
        const r = Math.sqrt(dx * dx + dy * dy) / maxR;
        const f = smooth(0.35, 1.05, r);
        m = vig > 0 ? 1 - vig * 0.75 * f : 1;
        if (vig < 0) add = -vig * 160 * f;
      }
      if (grain) {
        const n = row ? row[(x / cell) | 0] : rnd() - 0.5;
        const L = (d[i] + d[i + 1] + d[i + 2]) / 765;
        add += n * grain * 70 * (1 - Math.abs(2 * L - 1) * 0.5);
      }
      d[i] = d[i] * m + add; d[i + 1] = d[i + 1] * m + add; d[i + 2] = d[i + 2] * m + add;
    }
  }
  return img;
}

export function processPixels(img, recipe, { scale = 1, seed = 7 } = {}) {
  colorPass(img, recipe);
  detailPass(img, recipe, scale);
  finishPass(img, recipe, scale, seed);
  return img;
}

// Red-eye: inside the circle, pixels that are clearly red lose the red.
export function fixRedEye(img, cx, cy, radius) {
  const { width: w, height: h, data: d } = img;
  const r2 = radius * radius;
  let n = 0;
  for (let y = Math.max(0, Math.floor(cy - radius)); y <= Math.min(h - 1, Math.ceil(cy + radius)); y++) {
    for (let x = Math.max(0, Math.floor(cx - radius)); x <= Math.min(w - 1, Math.ceil(cx + radius)); x++) {
      const dx = x - cx, dy = y - cy, dd = dx * dx + dy * dy;
      if (dd > r2) continue;
      const i = (y * w + x) * 4;
      const R = d[i], G = d[i + 1], B = d[i + 2];
      const gb = (G + B) / 2;
      if (R > 60 && R > gb * 1.5) {
        const edge = 1 - smooth(0.7, 1, Math.sqrt(dd) / radius);
        const nr = gb * 0.9;
        d[i] = R + (nr - R) * edge;
        n++;
      }
    }
  }
  return n;
}

export function histogram(data, step = 1) {
  const r = new Uint32Array(256), g = new Uint32Array(256), b = new Uint32Array(256), l = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4 * step) {
    r[data[i]]++; g[data[i + 1]]++; b[data[i + 2]]++;
    l[Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2])]++;
  }
  return { r, g, b, l };
}

// Mosaic (pixelate) with blocks of `size` px, only where mask alpha > 0.
export function pixelate(img, size, mask) {
  const { width: w, height: h, data: d } = img;
  size = Math.max(2, Math.round(size));
  for (let by = 0; by < h; by += size) {
    for (let bx = 0; bx < w; bx += size) {
      let r = 0, g = 0, b = 0, n = 0;
      const ex = Math.min(w, bx + size), ey = Math.min(h, by + size);
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) { const i = (y * w + x) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
      r /= n; g /= n; b /= n;
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) {
        const i = (y * w + x) * 4;
        const a = mask ? mask[i + 3] / 255 : 1;
        if (!a) continue;
        d[i] += (r - d[i]) * a; d[i + 1] += (g - d[i + 1]) * a; d[i + 2] += (b - d[i + 2]) * a;
      }
    }
  }
  return img;
}
