// Darkroom effects for the editor ("Effects" tab): noise reduction, sharpen
// radius / threshold, B&W mixer, colour grading wheels (shadows / midtones /
// highlights), colour replace, duotone, halation, procedural light leaks,
// vignette shape / feather, and the white-balance eyedropper maths.
// Pure functions on ImageData-like objects { data, width, height } so they run
// in node tests; everything is resolution-independent so the preview matches
// the export. Stored in the recipe as `fx` (null when untouched).

const clampN = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const smooth = (a, b, x) => { const t = clampN((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const HEX = /^#[0-9a-f]{6}$/i;

export const MIX_BANDS = [
  { key: "red", label: "Reds", hue: 0, color: "#e5484d" },
  { key: "yellow", label: "Yellows", hue: 60, color: "#e8c22d" },
  { key: "green", label: "Greens", hue: 120, color: "#3fae4f" },
  { key: "aqua", label: "Aquas", hue: 180, color: "#2bb6c4" },
  { key: "blue", label: "Blues", hue: 240, color: "#3a6ff0" },
  { key: "magenta", label: "Magentas", hue: 300, color: "#db3fb2" },
];
export const DUOTONES = [
  ["Ink & paper", "#1b1f3b", "#f4ecd8"], ["Ocean", "#06283d", "#7fe7dc"], ["Sunset", "#3a0c4a", "#ffb35c"],
  ["Forest", "#0f2e1d", "#d7f2a0"], ["Berry", "#2d0b2e", "#ff8fb1"], ["Cyanotype", "#0b2a6f", "#e9f1ff"],
];

export function normalizeFx(fx) {
  if (!fx || typeof fx !== "object") return null;
  const i = (v, a, b, d = 0) => clampN(Math.round(num(v, d)), a, b);
  const out = {};
  const put = (k, v, def = 0) => { if (v !== def) out[k] = v; };
  put("denoise", i(fx.denoise, 0, 100));
  put("colorNoise", i(fx.colorNoise, 0, 100));
  put("sharpRadius", i(fx.sharpRadius, 5, 40, 10), 10); // tenths of a pixel at full size
  put("sharpThreshold", i(fx.sharpThreshold, 0, 100));
  put("halation", i(fx.halation, 0, 100));
  put("vigShape", i(fx.vigShape, 0, 100));
  put("vigFeather", i(fx.vigFeather, 0, 100, 50), 50);
  if (fx.mixer && typeof fx.mixer === "object") {
    const m = {};
    for (const b of MIX_BANDS) m[b.key] = i(fx.mixer[b.key], -100, 100);
    out.mixer = m; // present = black & white, even with every band at 0
  }
  if (fx.grade && typeof fx.grade === "object") {
    const g = {}; let any = false;
    for (const k of ["sh", "mid", "hi"]) {
      const w = fx.grade[k] || {};
      const v = { h: ((Math.round(num(w.h)) % 360) + 360) % 360, s: i(w.s, 0, 100), l: i(w.l, -100, 100) };
      g[k] = v; if (v.s || v.l) any = true;
    }
    g.bal = i(fx.grade.bal, -100, 100);
    if (any) out.grade = g;
  }
  if (fx.replace && typeof fx.replace === "object") {
    const r = fx.replace;
    const v = { from: ((Math.round(num(r.from)) % 360) + 360) % 360, range: i(r.range, 5, 90, 30), to: ((Math.round(num(r.to)) % 360) + 360) % 360, sat: i(r.sat, -100, 100), light: i(r.light, -100, 100) };
    if (v.from !== v.to || v.sat || v.light) out.replace = v;
  }
  if (fx.duotone && typeof fx.duotone === "object" && HEX.test(fx.duotone.dark) && HEX.test(fx.duotone.light)) {
    const a = i(fx.duotone.amount, 0, 100, 100);
    if (a) out.duotone = { dark: fx.duotone.dark.toLowerCase(), light: fx.duotone.light.toLowerCase(), amount: a };
  }
  if (fx.leak && typeof fx.leak === "object") {
    const a = i(fx.leak.amount, 0, 100);
    if (a) out.leak = { amount: a, seed: i(fx.leak.seed, 1, 99999, 1), hue: ((Math.round(num(fx.leak.hue, 25)) % 360) + 360) % 360 };
  }
  return Object.keys(out).length ? out : null;
}
// Which stages run (lets render.js skip work and the GPU path know a CPU pass is needed).
export const fxNeedsColor = (fx) => !!(fx && (fx.mixer || fx.grade || fx.replace || fx.duotone || fx.denoise || fx.colorNoise));
export const fxNeedsFinish = (fx) => !!(fx && (fx.halation || fx.leak));

/* ------------------------------------------------------------- colour */

export function hexRgb(hex) { const n = parseInt(String(hex).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbHsl(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hue2(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; }
function hslRgb(h, s, l) {
  if (!s) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, hh = (((h % 360) + 360) % 360) / 360;
  return [hue2(p, q, hh + 1 / 3), hue2(p, q, hh), hue2(p, q, hh - 1 / 3)];
}
export { rgbHsl, hslRgb };
const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

// Weight of each B&W mixer band for a hue (soft triangular bands 60° apart, sums to 1).
export function mixWeights(h, out = new Float32Array(MIX_BANDS.length)) {
  for (let k = 0; k < MIX_BANDS.length; k++) out[k] = Math.max(0, 1 - hueDist(h, MIX_BANDS[k].hue) / 60);
  return out;
}
// Grey value 0..1 of a colour through the B&W mixer.
export function mixGrey(R, G, B, mixer, w = new Float32Array(MIX_BANDS.length)) {
  const L = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const [h, s] = rgbHsl(R, G, B);
  if (s < 0.01) return L;
  mixWeights(h, w);
  let k = 0;
  for (let i = 0; i < MIX_BANDS.length; i++) if (w[i]) k += (mixer[MIX_BANDS[i].key] || 0) / 100 * w[i];
  const sat = Math.min(1, s * 1.4);
  return clampN(L * (1 + k * sat * 0.9), 0, 1);
}
// Colour-wheel offset (hue, 0..100 strength) as an RGB push.
export function wheelVec(hue, s) { const [r, g, b] = hslRgb(hue, 1, 0.5); const k = (s / 100) * 0.25; return [(r - 0.5) * k, (g - 0.5) * k, (b - 0.5) * k]; }
// Shadow / midtone / highlight weights of a luminance (sum ≈ 1), shifted by balance -1..1.
export function toneWeights(L, bal = 0) {
  const p = 0.5 - bal * 0.2;
  const sh = 1 - smooth(0, p, L), hi = smooth(p, 1, L);
  return [sh, Math.max(0, 1 - sh - hi), hi];
}

export function fxColorPass(img, fx, scale = 1) {
  if (!fx) return img;
  if (fx.denoise || fx.colorNoise) denoisePass(img, fx, scale);
  if (!(fx.mixer || fx.grade || fx.replace || fx.duotone)) return img;
  const d = img.data, w = new Float32Array(MIX_BANDS.length);
  const g = fx.grade, rp = fx.replace, dt = fx.duotone, mixer = fx.mixer;
  const gv = g ? [wheelVec(g.sh.h, g.sh.s), wheelVec(g.mid.h, g.mid.s), wheelVec(g.hi.h, g.hi.s)] : null;
  const gl = g ? [g.sh.l / 100 * 0.15, g.mid.l / 100 * 0.15, g.hi.l / 100 * 0.15] : null;
  const gb = g ? g.bal / 100 : 0;
  const dk = dt ? hexRgb(dt.dark).map((v) => v / 255) : null, lt = dt ? hexRgb(dt.light).map((v) => v / 255) : null, da = dt ? dt.amount / 100 : 0;
  for (let i = 0; i < d.length; i += 4) {
    let R = d[i] / 255, G = d[i + 1] / 255, B = d[i + 2] / 255;
    if (rp) {
      let [h, s, l] = rgbHsl(R, G, B);
      if (s > 0.06) {
        const dist = hueDist(h, rp.from);
        const k = (1 - smooth(rp.range * 0.5, rp.range, dist)) * Math.min(1, s * 3);
        if (k > 0.001) {
          let dh = rp.to - rp.from; if (dh > 180) dh -= 360; if (dh < -180) dh += 360;
          const h2 = h + dh * k, s2 = clampN(s * (1 + rp.sat / 100 * k), 0, 1), l2 = clampN(l + rp.light / 100 * 0.3 * k, 0, 1);
          [R, G, B] = hslRgb(h2, s2, l2);
        }
      }
    }
    if (mixer) { const v = mixGrey(R, G, B, mixer, w); R = G = B = v; }
    if (gv) {
      const L = clampN(0.2126 * R + 0.7152 * G + 0.0722 * B, 0, 1);
      const tw = toneWeights(L, gb);
      for (let t = 0; t < 3; t++) { const k = tw[t]; if (!k) continue; R += (gv[t][0] + gl[t]) * k; G += (gv[t][1] + gl[t]) * k; B += (gv[t][2] + gl[t]) * k; }
    }
    if (dk) {
      const L = clampN(0.2126 * R + 0.7152 * G + 0.0722 * B, 0, 1);
      R += (dk[0] + (lt[0] - dk[0]) * L - R) * da; G += (dk[1] + (lt[1] - dk[1]) * L - G) * da; B += (dk[2] + (lt[2] - dk[2]) * L - B) * da;
    }
    d[i] = R * 255; d[i + 1] = G * 255; d[i + 2] = B * 255;
  }
  return img;
}

/* -------------------------------------------------------------- detail */

function boxBlurF(src, w, h, r) {
  // separable running-sum box blur on a Float32Array with `c` interleaved channels (here 1)
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  const div = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = 0;
    for (let k = -r; k <= r; k++) s += src[o + clampN(k, 0, w - 1)];
    for (let x = 0; x < w; x++) { tmp[o + x] = s / div; s += src[o + clampN(x + r + 1, 0, w - 1)] - src[o + clampN(x - r, 0, w - 1)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += tmp[clampN(k, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = s / div; s += tmp[clampN(y + r + 1, 0, h - 1) * w + x] - tmp[clampN(y - r, 0, h - 1) * w + x]; }
  }
  return out;
}
export { boxBlurF };

// Edge-preserving noise reduction: a guided filter on luminance (smooths flat
// areas, keeps edges) plus a wide blur of the colour (chroma) channels.
export function denoisePass(img, fx, scale = 1) {
  const { width: w, height: h, data: d } = img;
  const n = w * h;
  const Y = new Float32Array(n), Cb = new Float32Array(n), Cr = new Float32Array(n);
  for (let i = 0, j = 0; j < n; i += 4, j++) {
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    Y[j] = y; Cb[j] = b - y; Cr[j] = r - y;
  }
  const k = (fx.denoise || 0) / 100, kc = (fx.colorNoise || 0) / 100;
  if (k > 0) {
    const r = Math.max(1, Math.round((1 + k * 2.5) * Math.min(1.5, Math.max(0.35, scale)) * 1.2));
    const eps = (0.0004 + k * k * 0.006);
    const mean = boxBlurF(Y, w, h, r);
    const sq = new Float32Array(n); for (let j = 0; j < n; j++) sq[j] = Y[j] * Y[j];
    const mean2 = boxBlurF(sq, w, h, r);
    const A = new Float32Array(n), Bc = new Float32Array(n);
    for (let j = 0; j < n; j++) { const v = mean2[j] - mean[j] * mean[j]; const a = v / (v + eps); A[j] = a; Bc[j] = mean[j] * (1 - a); }
    const mA = boxBlurF(A, w, h, r), mB = boxBlurF(Bc, w, h, r);
    for (let j = 0; j < n; j++) { const q = mA[j] * Y[j] + mB[j]; Y[j] += (q - Y[j]) * Math.min(1, k * 1.3); }
  }
  if (kc > 0) {
    const r = Math.max(1, Math.round((2 + kc * 6) * Math.min(1.5, Math.max(0.35, scale)) * 1.5));
    const b1 = boxBlurF(boxBlurF(Cb, w, h, r), w, h, r), r1 = boxBlurF(boxBlurF(Cr, w, h, r), w, h, r);
    for (let j = 0; j < n; j++) { Cb[j] += (b1[j] - Cb[j]) * kc; Cr[j] += (r1[j] - Cr[j]) * kc; }
  }
  for (let i = 0, j = 0; j < n; i += 4, j++) {
    const y = Y[j], b = Cb[j] + y, r = Cr[j] + y, g = (y - 0.299 * r - 0.114 * b) / 0.587;
    d[i] = r * 255; d[i + 1] = g * 255; d[i + 2] = b * 255;
  }
  return img;
}

/* -------------------------------------------------------------- finish */

// Light-leak blobs: positions and colours from a seed (same in preview and export).
export function leakBlobs(seed, hue, n = 3) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out = [];
  for (let i = 0; i < n; i++) {
    const edge = Math.floor(rnd() * 4), t = rnd();
    const x = edge === 0 ? -0.05 : edge === 1 ? 1.05 : t, y = edge === 2 ? -0.05 : edge === 3 ? 1.05 : edge < 2 ? t : rnd();
    const [r, g, b] = hslRgb(hue + (rnd() - 0.5) * 50, 0.95, 0.55 + rnd() * 0.15);
    out.push({ x, y, r: 0.25 + rnd() * 0.45, rgb: [r, g, b], k: 0.6 + rnd() * 0.4 });
  }
  return out;
}

export function fxFinishPass(img, fx, scale = 1) {
  if (!fxNeedsFinish(fx)) return img;
  const { width: w, height: h, data: d } = img;
  const n = w * h;
  if (fx.halation) {
    // film halation: the brightest parts bleed a warm red glow into their surroundings
    const k = fx.halation / 100;
    const glow = new Float32Array(n);
    for (let i = 0, j = 0; j < n; i += 4, j++) { const L = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; glow[j] = smooth(0.62, 0.98, L); }
    const r = Math.max(1, Math.round(Math.max(w, h) * 0.008));
    const g = boxBlurF(boxBlurF(boxBlurF(glow, w, h, r), w, h, r), w, h, r);
    for (let i = 0, j = 0; j < n; i += 4, j++) {
      const v = g[j] * k * 1.6; if (v < 0.002) continue;
      const add = [1, 0.32, 0.12];
      for (let c = 0; c < 3; c++) { const o = d[i + c] / 255; d[i + c] = (1 - (1 - o) * (1 - Math.min(1, v * add[c]))) * 255; }
    }
  }
  if (fx.leak) {
    const blobs = leakBlobs(fx.leak.seed, fx.leak.hue), k = fx.leak.amount / 100, M = Math.max(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4; let lr = 0, lg = 0, lb = 0;
      for (const b of blobs) {
        const dx = (x + 0.5) / M - (b.x * w) / M, dy = (y + 0.5) / M - (b.y * h) / M;
        const f = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / b.r);
        if (!f) continue;
        const v = f * f * b.k;
        lr += b.rgb[0] * v; lg += b.rgb[1] * v; lb += b.rgb[2] * v;
      }
      if (!(lr || lg || lb)) continue;
      const c = [lr, lg, lb];
      for (let q = 0; q < 3; q++) { const o = d[i + q] / 255; d[i + q] = (1 - (1 - o) * (1 - Math.min(1, c[q] * k))) * 255; }
    }
  }
  void scale;
  return img;
}

// Vignette distance 0..~1 for a pixel: 0 shape = round (circle), 50 = oval
// (follows the frame), 100 = rounded rectangle.
export function vignetteDist(dx, dy, cx, cy, shape = 0) {
  const maxR = Math.sqrt(cx * cx + cy * cy);
  const dc = Math.sqrt(dx * dx + dy * dy) / maxR;
  if (!shape) return dc;
  const u = dx / cx, v = dy / cy;
  const de = Math.sqrt(u * u + v * v) / Math.SQRT2;
  if (shape <= 50) return dc + (de - dc) * (shape / 50);
  const u4 = u * u * u * u, v4 = v * v * v * v;
  const dr = Math.pow((u4 + v4) / 2, 0.25);
  return de + (dr - de) * ((shape - 50) / 50);
}
// Inner edge of the vignette falloff for a feather 0..100 (50 = the classic look).
export const vignetteInner = (feather = 50) => clampN(1 - 1.3 * (feather / 100), -0.3, 0.97);

/* ------------------------------------------------------- white balance */

// Warmth / tint (-100..100) that make a sampled colour neutral grey, matching
// the gains colorPass applies: R×(1+.16t+.05i), G×(1-.12i), B×(1-.16t+.05i).
export function wbFromSample(r, g, b) {
  r = Math.max(1, r); g = Math.max(1, g); b = Math.max(1, b);
  const cost = (t, i) => {
    const R = Math.log(r * (1 + 0.16 * t + 0.05 * i)), G = Math.log(g * (1 - 0.12 * i)), B = Math.log(b * (1 - 0.16 * t + 0.05 * i));
    const m = (R + G + B) / 3;
    return (R - m) ** 2 + (G - m) ** 2 + (B - m) ** 2;
  };
  let best = [0, 0], bc = Infinity;
  for (let t = -100; t <= 100; t += 4) for (let i = -100; i <= 100; i += 4) { const c = cost(t / 100, i / 100); if (c < bc) { bc = c; best = [t, i]; } }
  const [t0, i0] = best;
  for (let t = t0 - 4; t <= t0 + 4; t++) for (let i = i0 - 4; i <= i0 + 4; i++) {
    if (t < -100 || t > 100 || i < -100 || i > 100) continue;
    const c = cost(t / 100, i / 100); if (c < bc) { bc = c; best = [t, i]; }
  }
  return { temperature: best[0], tint: best[1] };
}
// Average colour of a (2r+1)² patch, for the eyedropper.
export function samplePatch(img, x, y, r = 2) {
  const { width: w, height: h, data: d } = img;
  let R = 0, G = 0, B = 0, n = 0;
  for (let yy = Math.max(0, y - r); yy <= Math.min(h - 1, y + r); yy++) for (let xx = Math.max(0, x - r); xx <= Math.min(w - 1, x + r); xx++) {
    const i = (yy * w + xx) * 4; R += d[i]; G += d[i + 1]; B += d[i + 2]; n++;
  }
  return n ? [R / n, G / n, B / n] : [128, 128, 128];
}
export const isIdentityFx = (fx) => !normalizeFx(fx);
