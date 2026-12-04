// Pixel pipeline for the editor: tone, colour, curves, colour mixer, filter
// extras, clarity / sharpen / soften, vignette and grain, plus red-eye and
// histograms. Works on ImageData-like objects { data: Uint8ClampedArray, width, height }
// so it's pure and testable in node. render.js handles the canvas side.
import { effectiveAdjust, effectiveHsl, filterExtras, channelLUTs, HSL_BANDS, clampN } from "./recipe.js";
import { getLut, applyLUT } from "./lut.js";
import { fxColorPass, fxFinishPass, vignetteDist, vignetteInner, boxBlurF } from "./fx.js";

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

// Split toning from the user's hue / saturation sliders → RGB offsets (0..1 units).
export function userSplit(sp) {
  if (!sp || (!sp.ss && !sp.hs)) return null;
  const vec = (hue, sat) => { const [r, g, b] = hslToRgb(hue, 1, 0.5); const k = (sat / 100) * 0.22; return [(r - 0.5) * k, (g - 0.5) * k, (b - 0.5) * k]; };
  return { sh: vec(sp.sh, sp.ss), hi: vec(sp.hi, sp.hs), bal: (sp.bal || 0) / 100 };
}
// Brightness of the haze ("airlight", 0..1) for dehaze: the 99th percentile of the dark channel.
export function airlight(img) {
  const d = img.data, hist = new Uint32Array(256);
  let n = 0;
  const step = Math.max(1, Math.floor(d.length / 4 / 20000)) * 4;
  for (let i = 0; i < d.length; i += step) { hist[Math.max(d[i], d[i + 1], d[i + 2]) > 0 ? Math.min(d[i], d[i + 1], d[i + 2]) : 0]++; n++; }
  let acc = 0;
  for (let k = 255; k >= 0; k--) { acc += hist[k]; if (acc >= n * 0.01) return clampN(Math.max(k / 255, 0.55) * 1.02, 0.55, 1); }
  return 0.9;
}

// The per-pixel colour pass. Mutates img.data. opts.A: haze brightness for dehaze.
export function colorPass(img, recipe, opts = {}) {
  const adj = effectiveAdjust(recipe);
  const hsl = effectiveHsl(recipe);
  const extras0 = filterExtras(recipe);
  const us = userSplit(recipe.split);
  const extras = us ? { mono: extras0 ? extras0.mono : 0, sepia: extras0 ? extras0.sepia : 0, split: { sh: us.sh.map((v, i) => v + (extras0 && extras0.split ? extras0.split.sh[i] : 0)), hi: us.hi.map((v, i) => v + (extras0 && extras0.split ? extras0.split.hi[i] : 0)) } } : extras0;
  const bal = us ? us.bal : 0;
  const dh = (adj.dehaze || 0) / 100, A = opts.A || 0.9, A255 = A * 255;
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
  const ch = channelLUTs(recipe); // levels + curves
  const cr = ch ? ch.r : null, cg = ch ? ch.g : null, cb = ch ? ch.b : null;
  const mono = extras ? extras.mono : 0, sepia = extras ? extras.sepia : 0, split = extras && extras.split;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], g = d[i + 1], b = d[i + 2];
    if (dh > 0) {
      const dark = (r < g ? (r < b ? r : b) : g < b ? g : b) / 255;
      const t = Math.max(0.3, 1 - dh * 0.85 * (dark / A));
      r = (r - A255) / t + A255; g = (g - A255) / t + A255; b = (b - A255) / t + A255;
      r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; b = b < 0 ? 0 : b > 255 ? 255 : b;
    } else if (dh < 0) { const k = -dh * 0.5; r += (A255 - r) * k; g += (A255 - g) * k; b += (A255 - b) * k; }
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
      const shw = 1 - smooth(0, 0.55 - bal * 0.25, L), hiw = smooth(0.45 - bal * 0.25, 1, L);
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
    const fx = recipe.fx || {};
    const rad = (fx.sharpRadius || 10) / 10;
    const blurred = boxBlur(d, w, h, Math.max(1, 1.2 * rad * scale * (side > 1500 ? 1.5 : 1)), 1);
    const k = adj.sharpen / 100 * 1.6;
    const th = (fx.sharpThreshold || 0) * 0.3; // ignore differences smaller than this (keeps skies and skin smooth)
    if (!th) { for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = d[i + c] + (d[i + c] - blurred[i + c]) * k; }
    else for (let i = 0; i < d.length; i += 4) {
      const diff = Math.abs(d[i] - blurred[i]) + Math.abs(d[i + 1] - blurred[i + 1]) + Math.abs(d[i + 2] - blurred[i + 2]);
      const m = smooth(th * 0.5, th * 1.5 + 1, diff / 3);
      if (m) for (let c = 0; c < 3; c++) d[i + c] = d[i + c] + (d[i + c] - blurred[i + c]) * k * m;
    }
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
  const cx = w / 2, cy = h / 2;
  const vShape = (recipe.fx && recipe.fx.vigShape) || 0, vIn = vignetteInner(recipe.fx && recipe.fx.vigFeather != null ? recipe.fx.vigFeather : 50);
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
        const r = vignetteDist(dx, dy, cx, cy, vShape);
        const f = smooth(vIn, 1.05, r);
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

// opts: { scale, seed, A (haze), crop (output → frame, for masks), skipColor (colour pass already done on the GPU) }
export function processPixels(img, recipe, { scale = 1, seed = 7, A, crop, skipColor = false } = {}) {
  const a = A || (effectiveAdjust(recipe).dehaze || (recipe.local || []).some((L) => L.adj && L.adj.dehaze) ? airlight(img) : 0.9);
  if (!skipColor) colorPass(img, recipe, { A: a });
  lutPass(img, recipe);
  if (recipe.fx) fxColorPass(img, recipe.fx, scale);
  detailPass(img, recipe, scale);
  localPass(img, recipe, { crop, A: a, scale });
  if (recipe.fx) fxFinishPass(img, recipe.fx, scale);
  finishPass(img, recipe, scale, seed);
  return img;
}

// A 3D LUT (.cube) imported by the user, applied after the colour pass. Skipped if it isn't on this device.
export function lutPass(img, recipe) {
  const l = recipe.lut && getLut(recipe.lut.id);
  if (l) applyLUT(img, l, (recipe.lut.amount == null ? 100 : recipe.lut.amount) / 100);
  return img;
}

/* ------------------------------------------------- selective adjustments */

// Weight 0..1 of a selective mask for each output pixel. Mask geometry is in
// "frame" coordinates (the rotated / straightened frame before cropping, 0..1),
// `crop` maps the output onto that frame.
export function localMask(L, w, h, crop = { x: 0, y: 0, w: 1, h: 1 }) {
  const m = new Float32Array(w * h);
  if (L.kind === "full") m.fill(1); // whole photo: a range (brightness / colour) does the selecting
  const FW = w / crop.w, FH = h / crop.h, ox = crop.x * FW, oy = crop.y * FH;
  const fe = clampN((L.feather == null ? 50 : L.feather) / 100, 0, 1);
  if (L.kind === "radial") {
    const cx = L.cx * FW - ox, cy = L.cy * FH - oy, rx = Math.max(1, L.rx * FW), ry = Math.max(1, L.ry * FH);
    const a = ((L.rot || 0) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
    const inner = 1 - fe;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const u = (dx * ca + dy * sa) / rx, v = (-dx * sa + dy * ca) / ry;
      const dd = Math.sqrt(u * u + v * v);
      m[y * w + x] = fe < 0.01 ? (dd <= 1 ? 1 : 0) : 1 - smooth(inner, 1, dd);
    }
  } else if (L.kind === "linear") {
    const x1 = L.x1 * FW - ox, y1 = L.y1 * FH - oy, x2 = L.x2 * FW - ox, y2 = L.y2 * FH - oy;
    const vx = x2 - x1, vy = y2 - y1, len2 = vx * vx + vy * vy || 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = ((x + 0.5 - x1) * vx + (y + 0.5 - y1) * vy) / len2;
      m[y * w + x] = 1 - smooth(0, 1, t);
    }
  } else if (L.kind === "brush") {
    const M = Math.min(FW, FH);
    for (const s of L.strokes || []) {
      const pts = s.points;
      const stamp = (px, py, pr) => {
        const R = Math.max(0.75, (s.size * M * pr) / 2), inner = R * (1 - fe);
        const cx = px * FW - ox, cy = py * FH - oy;
        const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(w - 1, Math.ceil(cx + R)), y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(h - 1, Math.ceil(cy + R));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const dd = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          if (dd > R) continue;
          const v = (fe < 0.01 ? 1 : 1 - smooth(inner, R, dd)) * s.flow;
          const i = y * w + x;
          if (s.erase) m[i] *= 1 - v; else if (v > m[i]) m[i] = v;
        }
      };
      for (let i = 0; i < pts.length; i++) {
        const [px, py, pr] = pts[i];
        if (i) {
          const [qx, qy, qr] = pts[i - 1];
          const dist = Math.hypot((px - qx) * FW, (py - qy) * FH), R = Math.max(1, (s.size * M * Math.min(pr, qr)) / 2);
          const n = Math.floor(dist / Math.max(1, R * 0.35));
          for (let k = 1; k < n; k++) { const t = k / n; stamp(qx + (px - qx) * t, qy + (py - qy) * t, qr + (pr - qr) * t); }
        }
        stamp(px, py, pr);
      }
    }
  }
  if (L.invert) for (let i = 0; i < m.length; i++) m[i] = 1 - m[i];
  return m;
}
// Range refinement (recipe.js normalizeRange): how much a pixel belongs to the
// chosen brightness band or colour, 0..1. Greys never belong to a colour.
export function rangeWeight(r, g, b, range) {
  if (!range) return 1;
  const soft = range.soft == null ? 30 : range.soft;
  if (range.mode === "lum") {
    const L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 2.55;
    const s = Math.max(0.5, (soft / 100) * 25);
    return (range.lo <= 0 ? 1 : smooth(range.lo - s, range.lo, L)) * (range.hi >= 100 ? 1 : 1 - smooth(range.hi, range.hi + s, L));
  }
  if (range.mode === "color") {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn;
    if (c < 6) return 0;
    let hue;
    if (mx === r) hue = ((g - b) / c) * 60; else if (mx === g) hue = ((b - r) / c + 2) * 60; else hue = ((r - g) / c + 4) * 60;
    if (hue < 0) hue += 360;
    let dd = Math.abs(hue - range.hue); if (dd > 180) dd = 360 - dd;
    const edge = range.width + 1 + (soft / 100) * 40;
    return (1 - smooth(range.width, edge, dd)) * smooth(6, 30, c);
  }
  return 1;
}
// A mask's final weights on this image: its shape, then its range refinement.
export function maskWeights(L, img, crop) {
  const m = localMask(L, img.width, img.height, crop);
  if (!L.range) return m;
  const d = img.data;
  for (let j = 0, i = 0; j < m.length; j++, i += 4) if (m[j] > 0.002) m[j] *= rangeWeight(d[i], d[i + 1], d[i + 2], L.range);
  return m;
}
// Hue rotation (degrees) for the "Hue" mask slider, on RGBA bytes.
export function shiftHue(img, deg) {
  if (!deg) return img;
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const [h, s, l] = rgbToHsl(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255);
    if (s < 0.02) continue;
    const [R, G, B] = hslToRgb(h + deg, s, l);
    d[i] = R * 255; d[i + 1] = G * 255; d[i + 2] = B * 255;
  }
  return img;
}
export const bokehRadius = (amount, w, h) => Math.max(1, Math.round((amount / 100) * Math.max(w, h) * 0.012));
export function localPass(img, recipe, { crop, A = 0.9, scale = 1 } = {}) {
  const list = (recipe.local || []).filter((L) => L.adj && Object.keys(L.adj).length);
  if (!list.length) return img;
  const { width: w, height: h, data: d } = img;
  for (const L of list) {
    const m = maskWeights(L, img, crop);
    const { bokeh = 0, smooth: skin = 0, whiten = 0, hue = 0, ...rest } = L.adj;
    // Lens blur: three box passes ≈ Gaussian, radius relative to the image so previews match exports.
    const copy = { data: bokeh ? boxBlur(d, w, h, bokehRadius(bokeh, w, h), 3) : new Uint8ClampedArray(d), width: w, height: h };
    if (skin) smoothSkin(copy, skin / 100);
    if (whiten) whitenTeeth(copy, whiten / 100);
    if (Object.keys(rest).length) colorPass(copy, { adj: rest }, { A });
    if (hue) shiftHue(copy, hue * 1.8);
    void scale;
    const c = copy.data;
    for (let i = 0, j = 0; j < m.length; i += 4, j++) {
      const k = m[j];
      if (k <= 0.002) continue;
      d[i] += (c[i] - d[i]) * k; d[i + 1] += (c[i + 1] - d[i + 1]) * k; d[i + 2] += (c[i + 2] - d[i + 2]) * k;
    }
  }
  return img;
}

// Skin smoothing, frequency-separation style: blemish-sized detail (middle
// frequencies) is smoothed while the finest texture (pores) is kept, so skin
// doesn't turn to plastic. Radii are relative to the image size.
export function smoothSkin(img, k) {
  const { width: w, height: h, data: d } = img;
  const n = w * h, side = Math.min(w, h);
  const r1 = Math.max(1, Math.round(side * 0.0015)), r2 = Math.max(2, Math.round(side * 0.008));
  for (let c = 0; c < 3; c++) {
    const ch = new Float32Array(n);
    for (let j = 0, i = c; j < n; j++, i += 4) ch[j] = d[i];
    const fine = boxBlurF(ch, w, h, r1);
    const base = boxBlurF(boxBlurF(ch, w, h, r2), w, h, r2);
    for (let j = 0, i = c; j < n; j++, i += 4) {
      const texture = ch[j] - fine[j];            // pores, kept (slightly reduced)
      const target = base[j] + texture * (1 - k * 0.35);
      d[i] = ch[j] + (target - ch[j]) * Math.min(1, k * 1.1);
    }
  }
  return img;
}
// Teeth whitening: takes the yellow out and lifts the brightness a little.
export function whitenTeeth(img, k) {
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const L = 0.299 * r + 0.587 * g + 0.114 * b;
    const yellow = Math.max(0, (r + g) / 2 - b) / 255; // how yellow the pixel is
    const desat = Math.min(1, k * (0.4 + yellow * 2.2));
    let R = r + (L - r) * desat, G = g + (L - g) * desat, B = b + (L - b) * desat;
    const lift = k * 22 * (L / 255);
    R += lift; G += lift; B += lift + yellow * k * 10;
    d[i] = R; d[i + 1] = G; d[i + 2] = B;
  }
  return img;
}

/* ------------------------------------------------- healing and cloning */

// Copies a soft-edged disc from (sx, sy) onto (cx, cy) (pixels). "heal" also
// matches the colour of the surroundings (mean of a ring around each disc).
export function healSpot(img, snap, cx, cy, R, sx, sy, mode = "heal") {
  const { width: w, height: h, data: d } = img;
  let off = [0, 0, 0];
  if (mode === "heal") {
    const ring = (x0, y0) => { let r = 0, g = 0, b = 0, n = 0; for (let k = 0; k < 48; k++) { const a = (k / 48) * Math.PI * 2; const x = Math.round(x0 + Math.cos(a) * R * 1.15), y = Math.round(y0 + Math.sin(a) * R * 1.15); if (x < 0 || y < 0 || x >= w || y >= h) continue; const i = (y * w + x) * 4; r += snap[i]; g += snap[i + 1]; b += snap[i + 2]; n++; } return n ? [r / n, g / n, b / n] : null; };
    const t = ring(cx, cy), s0 = ring(sx, sy);
    if (t && s0) off = [t[0] - s0[0], t[1] - s0[1], t[2] - s0[2]];
  }
  const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(w - 1, Math.ceil(cx + R)), y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(h - 1, Math.ceil(cy + R));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dd = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    if (dd > R) continue;
    const a = 1 - smooth(R * 0.55, R, dd);
    const qx = clampN(Math.round(x - cx + sx), 0, w - 1), qy = clampN(Math.round(y - cy + sy), 0, h - 1);
    const i = (y * w + x) * 4, j = (qy * w + qx) * 4;
    d[i] += (snap[j] + off[0] - d[i]) * a; d[i + 1] += (snap[j + 1] + off[1] - d[i + 1]) * a; d[i + 2] += (snap[j + 2] + off[2] - d[i + 2]) * a;
  }
}
// Picks a source for a spot: the nearby disc whose surrounding ring looks most like the spot's ring.
export function autoHealSource(img, cx, cy, R) {
  const { width: w, height: h, data: d } = img;
  const ringAt = (x0, y0) => { const out = []; for (let k = 0; k < 32; k++) { const a = (k / 32) * Math.PI * 2; const x = Math.round(x0 + Math.cos(a) * R * 1.2), y = Math.round(y0 + Math.sin(a) * R * 1.2); if (x < 0 || y < 0 || x >= w || y >= h) return null; const i = (y * w + x) * 4; out.push(d[i], d[i + 1], d[i + 2]); } return out; };
  const inside = (x, y) => x - R >= 0 && y - R >= 0 && x + R < w && y + R < h;
  const target = ringAt(cx, cy);
  let best = null, bestS = Infinity;
  for (const dist of [2.4, 3.2, 4.2]) for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const x = cx + Math.cos(a) * R * dist, y = cy + Math.sin(a) * R * dist;
    if (!inside(x, y)) continue;
    const ring = ringAt(x, y);
    if (!ring) continue;
    let sc = dist * 40;
    if (target) for (let i = 0; i < ring.length; i++) { const e = ring[i] - target[i]; sc += e * e; }
    if (sc < bestS) { bestS = sc; best = [x, y]; }
  }
  return best || [clampN(cx + R * 2.5, R, w - R), cy];
}
// Healing brush: copies a painted stroke from (dx, dy) away, then corrects the
// copy's colour with the difference along the stroke's border, spread smoothly
// inwards (normalised convolution, a cheap membrane fill), so the patch takes
// the light and colour of where it lands. pts: [[x, y], ...] in pixels.
export function healStroke(img, snap, pts, R, dx, dy) {
  const { width: w, height: h, data: d } = img;
  if (!pts.length) return null;
  const m = Math.ceil(R * 1.6 + 2);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  x0 = Math.max(0, Math.floor(x0 - R - m)); y0 = Math.max(0, Math.floor(y0 - R - m)); x1 = Math.min(w - 1, Math.ceil(x1 + R + m)); y1 = Math.min(h - 1, Math.ceil(y1 + R + m));
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  if (bw < 1 || bh < 1) return null;
  // coverage of the stroke, soft edge
  const cov = new Float32Array(bw * bh);
  const stamp = (cx, cy) => {
    const a0 = Math.max(x0, Math.floor(cx - R)), a1 = Math.min(x1, Math.ceil(cx + R)), b0 = Math.max(y0, Math.floor(cy - R)), b1 = Math.min(y1, Math.ceil(cy + R));
    for (let y = b0; y <= b1; y++) for (let x = a0; x <= a1; x++) {
      const dd = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (dd > R) continue;
      const v = 1 - smooth(R * 0.6, R, dd), j = (y - y0) * bw + (x - x0);
      if (v > cov[j]) cov[j] = v;
    }
  };
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (i) { const [qx, qy] = pts[i - 1]; const n = Math.floor(Math.hypot(x - qx, y - qy) / Math.max(1, R * 0.35)); for (let k = 1; k < n; k++) { const t = k / n; stamp(qx + (x - qx) * t, qy + (y - qy) * t); } }
    stamp(x, y);
  }
  // border differences (dest - source) where the stroke isn't, spread inwards
  const N = bw * bh, W = new Float32Array(N), D = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
  const src = (x, y, c) => snap[(clampN(Math.round(y + dy), 0, h - 1) * w + clampN(Math.round(x + dx), 0, w - 1)) * 4 + c];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const j = (y - y0) * bw + (x - x0);
    if (cov[j] > 0.01) continue;
    W[j] = 1;
    const i = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) D[c][j] = snap[i + c] - src(x, y, c);
  }
  const r = Math.max(1, Math.round(R * 0.9));
  const blur2 = (a) => boxBlurF(boxBlurF(a, bw, bh, r), bw, bh, r);
  const Wb = blur2(W), Db = D.map(blur2);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const j = (y - y0) * bw + (x - x0), a = cov[j];
    if (a <= 0.002) continue;
    const i = (y * w + x) * 4, ww = Wb[j] > 1e-4 ? Wb[j] : 0;
    for (let c = 0; c < 3; c++) {
      const off = ww ? Db[c][j] / ww : 0;
      d[i + c] += (src(x, y, c) + off - d[i + c]) * a;
    }
  }
  return [x0, y0, x1, y1];
}
// Picks where a healing-brush stroke copies from: the offset whose surroundings
// look most like the stroke's own surroundings, never overlapping the stroke.
export function autoStrokeSource(img, pts, R) {
  const { width: w, height: h, data: d } = img;
  if (!pts.length) return [R * 3, 0];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const span = Math.max(x1 - x0, y1 - y0);
  // sample points along the stroke, and a ring of probes around each
  const probes = [];
  const step = Math.max(1, Math.floor(pts.length / 12));
  for (let i = 0; i < pts.length; i += step) for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; probes.push([pts[i][0] + Math.cos(a) * R * 1.7, pts[i][1] + Math.sin(a) * R * 1.7]); }
  const at = (x, y) => { const X = Math.round(x), Y = Math.round(y); if (X < 0 || Y < 0 || X >= w || Y >= h) return null; const i = (Y * w + X) * 4; return [d[i], d[i + 1], d[i + 2]]; };
  const target = probes.map(([x, y]) => at(x, y));
  let best = null, bestS = Infinity;
  for (const f of [2.4, 3.4, 5]) for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const dist = R * f;
    // long strokes copy from beside them: shift past the stroke's own extent along the offset direction
    let ox = Math.cos(a) * dist, oy = Math.sin(a) * dist;
    const along = Math.abs(Math.cos(a)) * (x1 - x0) + Math.abs(Math.sin(a)) * (y1 - y0);
    if (along > span * 0.5) { const e = along + R * 2.2; ox = Math.cos(a) * Math.max(dist, e); oy = Math.sin(a) * Math.max(dist, e); }
    if (x0 + ox - R < 0 || y0 + oy - R < 0 || x1 + ox + R >= w || y1 + oy + R >= h) continue;
    let sc = Math.hypot(ox, oy) * 2, n = 0;
    for (let p = 0; p < probes.length; p++) {
      const t = target[p], s = at(probes[p][0] + ox, probes[p][1] + oy);
      if (!t || !s) continue;
      sc += (t[0] - s[0]) ** 2 + (t[1] - s[1]) ** 2 + (t[2] - s[2]) ** 2; n++;
    }
    if (!n) continue;
    sc /= n;
    if (sc < bestS) { bestS = sc; best = [ox, oy]; }
  }
  return best || [R * 3, 0];
}
// Heal / clone overlays (frame coords) onto the output image. One snapshot for
// all of them, refreshed only where each retouch changed pixels: 30 spots on a
// 24 MP photo no longer copy 96 MB thirty times.
export function healPass(img, overlays, crop = { x: 0, y: 0, w: 1, h: 1 }) {
  const list = overlays.filter((o) => o.type === "heal" || o.type === "clone");
  if (!list.length) return img;
  const { width: w, height: h } = img;
  const FW = w / crop.w, FH = h / crop.h, M = Math.min(FW, FH);
  const px = (fx, fy) => [(fx - crop.x) * FW, (fy - crop.y) * FH];
  const snap = new Uint8ClampedArray(img.data);
  const refresh = (a0, b0, a1, b1) => {
    a0 = Math.max(0, Math.floor(a0)); b0 = Math.max(0, Math.floor(b0)); a1 = Math.min(w - 1, Math.ceil(a1)); b1 = Math.min(h - 1, Math.ceil(b1));
    if (a1 < a0 || b1 < b0) return;
    for (let y = b0; y <= b1; y++) { const s = (y * w + a0) * 4, e = (y * w + a1 + 1) * 4; snap.set(img.data.subarray(s, e), s); }
  };
  for (const o of list) {
    if (o.type === "clone" && o.heal) {
      const R = Math.max(1, (o.width * M) / 2);
      const pts = (o.points || []).map((p) => px(p[0], p[1]));
      const box = healStroke(img, snap, pts, R, o.dx * FW, o.dy * FH);
      if (box) refresh(...box);
      continue;
    }
    if (o.type === "heal") {
      const [cx, cy] = px(o.x, o.y), [sx, sy] = px(o.sx, o.sy);
      const R = Math.max(1, o.r * M);
      healSpot(img, snap, cx, cy, R, sx, sy, o.mode || "heal");
      refresh(cx - R - 1, cy - R - 1, cx + R + 1, cy + R + 1);
    } else {
      const R = Math.max(1, (o.width * M) / 2), dx = o.dx * FW, dy = o.dy * FH;
      const pts = o.points || [];
      for (let i = 0; i < pts.length; i++) {
        const [x, y] = px(pts[i][0], pts[i][1]);
        if (i) {
          const [qx, qy] = px(pts[i - 1][0], pts[i - 1][1]);
          const n = Math.floor(Math.hypot(x - qx, y - qy) / Math.max(1, R * 0.4));
          for (let k = 1; k < n; k++) { const t = k / n; const ix = qx + (x - qx) * t, iy = qy + (y - qy) * t; healSpot(img, snap, ix, iy, R, ix + dx, iy + dy, "clone"); }
        }
        healSpot(img, snap, x, y, R, x + dx, y + dy, "clone");
      }
      if (pts.length) {
        let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity;
        for (const p of pts) { const [x, y] = px(p[0], p[1]); a0 = Math.min(a0, x); b0 = Math.min(b0, y); a1 = Math.max(a1, x); b1 = Math.max(b1, y); }
        refresh(a0 - R - 1, b0 - R - 1, a1 + R + 1, b1 + R + 1);
      }
      continue;
    }
  }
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

// Share of pixels clipped to pure white (any channel at 254+) and pure black (all channels at 1 or less).
export function clipStats(data, step = 1) {
  let hi = 0, lo = 0, n = 0;
  for (let i = 0; i < data.length; i += 4 * step) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (r >= 254 || g >= 254 || b >= 254) hi++;
    else if (r <= 1 && g <= 1 && b <= 1) lo++;
    n++;
  }
  return { hi: n ? hi / n : 0, lo: n ? lo / n : 0 };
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
