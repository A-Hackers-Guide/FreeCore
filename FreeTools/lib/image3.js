// FreeTools round 3 (image3): pure picture maths used by the crop, filter,
// colour-blindness, collage, splitter, watermark and compare tools. Works on
// plain RGBA arrays (Uint8ClampedArray / Uint8Array / number[]), so it runs
// and is tested in Node without a canvas.

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const c255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

/* ------------------------------------------------------------- adjustments */
// opts: brightness/contrast/saturation/warmth/tint -100..100, hue degrees,
// sepia/grayscale/vignette/fade 0..1, invert boolean.
export const DEFAULT_ADJUST = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, tint: 0, hue: 0, sepia: 0, grayscale: 0, vignette: 0, fade: 0, invert: false };
export const isNeutral = (o) => Object.keys(DEFAULT_ADJUST).every((k) => !o[k]);

// Standard luminance-preserving hue rotation matrix (same as CSS hue-rotate()).
export function hueMatrix(deg) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [
    0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
    0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283,
    0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072,
  ];
}
const SEPIA = [0.393, 0.769, 0.189, 0.349, 0.686, 0.168, 0.272, 0.534, 0.131];
export const contrastFactor = (c) => { const C = clamp(c, -100, 100) * 2.55; return (259 * (C + 255)) / (255 * (259 - C)); };

// Adjust one pixel [r,g,b] (0-255); returns a new array. x/y in 0..1 for the vignette.
export function adjustPixel(r, g, b, o, x = 0.5, y = 0.5) {
  if (o.brightness) { const d = o.brightness * 2.55; r += d; g += d; b += d; }
  if (o.contrast) { const f = contrastFactor(o.contrast); r = f * (r - 128) + 128; g = f * (g - 128) + 128; b = f * (b - 128) + 128; }
  if (o.warmth) { const d = o.warmth * 0.4; r += d; b -= d; }
  if (o.tint) { const d = o.tint * 0.4; g -= d; r += d * 0.3; b += d * 0.3; }
  if (o.hue) { const m = hueMatrix(o.hue); [r, g, b] = [m[0] * r + m[1] * g + m[2] * b, m[3] * r + m[4] * g + m[5] * b, m[6] * r + m[7] * g + m[8] * b]; }
  if (o.saturation) { const L = 0.2126 * r + 0.7152 * g + 0.0722 * b, s = 1 + o.saturation / 100; r = L + (r - L) * s; g = L + (g - L) * s; b = L + (b - L) * s; }
  if (o.grayscale) { const L = 0.2126 * r + 0.7152 * g + 0.0722 * b, k = o.grayscale; r += (L - r) * k; g += (L - g) * k; b += (L - b) * k; }
  if (o.sepia) { r = c255(r); g = c255(g); b = c255(b); const k = o.sepia, m = SEPIA; const sr = m[0] * r + m[1] * g + m[2] * b, sg = m[3] * r + m[4] * g + m[5] * b, sb = m[6] * r + m[7] * g + m[8] * b; r += (sr - r) * k; g += (sg - g) * k; b += (sb - b) * k; }
  if (o.fade) { const k = o.fade * 0.35; r += (190 - r) * k; g += (190 - g) * k; b += (190 - b) * k; }
  if (o.invert) { r = 255 - r; g = 255 - g; b = 255 - b; }
  if (o.vignette) {
    const dx = x - 0.5, dy = y - 0.5, d = Math.sqrt(dx * dx + dy * dy) / 0.7071;
    const t = clamp((d - 0.35) / 0.65, 0, 1), f = 1 - o.vignette * t * t * (3 - 2 * t);
    r *= f; g *= f; b *= f;
  }
  return [c255(r), c255(g), c255(b)];
}
// In place on an RGBA buffer of width w and height h.
export function adjustPixels(data, w, h, o) {
  if (isNeutral(o)) return data;
  const vig = !!o.vignette;
  for (let y = 0, i = 0; y < h; y++) {
    const fy = h > 1 ? y / (h - 1) : 0.5;
    for (let x = 0; x < w; x++, i += 4) {
      const p = adjustPixel(data[i], data[i + 1], data[i + 2], o, vig ? (w > 1 ? x / (w - 1) : 0.5) : 0.5, fy);
      data[i] = p[0]; data[i + 1] = p[1]; data[i + 2] = p[2];
    }
  }
  return data;
}
export const FILTERS = {
  none: { name: "Original" },
  vivid: { name: "Vivid", saturation: 35, contrast: 12 },
  warm: { name: "Warm", warmth: 30, saturation: 8 },
  cool: { name: "Cool", warmth: -30 },
  mono: { name: "Mono", grayscale: 1, contrast: 10 },
  noir: { name: "Noir", grayscale: 1, contrast: 45, brightness: -8, vignette: 0.5 },
  sepia: { name: "Sepia", sepia: 0.9 },
  vintage: { name: "Vintage", sepia: 0.35, fade: 0.5, contrast: -10, vignette: 0.45 },
  fade: { name: "Faded", fade: 0.7, saturation: -20 },
  drama: { name: "Drama", contrast: 35, saturation: -15, vignette: 0.6 },
  bright: { name: "Bright", brightness: 15, contrast: 5, saturation: 10 },
  invert: { name: "Invert", invert: true },
};

/* ------------------------------------------------- colour-vision deficiency */
// Machado, Oliveira & Fernandes (2009), severity 1.0, applied to linear RGB.
export const CVD = {
  protanopia: { name: "Protanopia (no red cones)", m: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998] },
  deuteranopia: { name: "Deuteranopia (no green cones)", m: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881] },
  tritanopia: { name: "Tritanopia (no blue cones)", m: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.303900] },
  achromatopsia: { name: "Achromatopsia (no colour)", m: [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722] },
};
export const toLinear = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const toSRGB = (l) => { l = clamp(l, 0, 1); return Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055)); };
let LIN = null;
const linLUT = () => LIN || (LIN = Float64Array.from({ length: 256 }, (_, i) => toLinear(i)));
export function simulateColor([r, g, b], type) {
  const t = CVD[type]; if (!t) return [r, g, b];
  const L = linLUT(), m = t.m, R = L[r | 0], G = L[g | 0], B = L[b | 0];
  return [toSRGB(m[0] * R + m[1] * G + m[2] * B), toSRGB(m[3] * R + m[4] * G + m[5] * B), toSRGB(m[6] * R + m[7] * G + m[8] * B)];
}
// In place. Output via a 4096-entry inverse table (fast enough for big photos).
export function simulatePixels(data, type) {
  const t = CVD[type]; if (!t) return data;
  const L = linLUT(), m = t.m, N = 4096, inv = new Uint8Array(N + 1);
  for (let i = 0; i <= N; i++) inv[i] = toSRGB(i / N);
  const o = (v) => inv[v <= 0 ? 0 : v >= 1 ? N : Math.round(v * N)];
  for (let i = 0; i < data.length; i += 4) {
    const R = L[data[i]], G = L[data[i + 1]], B = L[data[i + 2]];
    data[i] = o(m[0] * R + m[1] * G + m[2] * B); data[i + 1] = o(m[3] * R + m[4] * G + m[5] * B); data[i + 2] = o(m[6] * R + m[7] * G + m[8] * B);
  }
  return data;
}

/* -------------------------------------------------------------------- crop */
// Largest centred rect of the given aspect (w/h) inside W×H.
export function fitAspect(W, H, aspect) {
  if (!aspect) return { x: 0, y: 0, w: W, h: H };
  let w = W, h = W / aspect;
  if (h > H) { h = H; w = H * aspect; }
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}
// Keep a crop rect inside W×H, at least `min` big, with the aspect if given.
// `anchor` = which corner stays put while resizing ("tl","tr","bl","br") or "move".
export function constrainCrop(r, W, H, { aspect = 0, min = 8 } = {}) {
  let { x, y, w, h } = r;
  w = clamp(w, min, W); h = clamp(h, min, H);
  if (aspect) {
    if (w / h > aspect) w = h * aspect; else h = w / aspect;
    if (w > W) { w = W; h = w / aspect; }
    if (h > H) { h = H; w = h * aspect; }
  }
  x = clamp(x, 0, W - w); y = clamp(y, 0, H - h);
  return { x, y, w, h };
}
// Bounding box of a w×h rectangle rotated by deg.
export function rotatedBounds(w, h, deg) {
  const a = (Math.abs(deg) % 180) * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  return { w: w * c + h * s, h: w * s + h * c };
}
// Zoom needed so a picture rotated by deg (a small straighten) still fills its own w×h frame.
export function straightenScale(w, h, deg) {
  const a = Math.abs(deg) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return Math.max((w * c + h * s) / w, (w * s + h * c) / h);
}

/* ------------------------------------------------------------- grid / tiles */
// rows×cols integer rects covering W×H exactly (no gaps, no overlaps).
export function gridRects(W, H, rows, cols) {
  const xs = Array.from({ length: cols + 1 }, (_, i) => Math.round((i * W) / cols));
  const ys = Array.from({ length: rows + 1 }, (_, i) => Math.round((i * H) / rows));
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ row: r, col: c, x: xs[c], y: ys[r], w: xs[c + 1] - xs[c], h: ys[r + 1] - ys[r] });
  return out;
}

/* ----------------------------------------------------------------- collage */
// Cells as fractions [x, y, w, h] of the canvas.
const L = (id, name, cells) => ({ id, name, cells });
export const LAYOUTS = {
  2: [L("2h", "Side by side", [[0, 0, .5, 1], [.5, 0, .5, 1]]), L("2v", "Stacked", [[0, 0, 1, .5], [0, .5, 1, .5]]), L("2big", "Big + small", [[0, 0, 2 / 3, 1], [2 / 3, 0, 1 / 3, 1]])],
  3: [L("3h", "Three columns", [[0, 0, 1 / 3, 1], [1 / 3, 0, 1 / 3, 1], [2 / 3, 0, 1 / 3, 1]]), L("3l", "One big left", [[0, 0, .5, 1], [.5, 0, .5, .5], [.5, .5, .5, .5]]),
    L("3t", "One big top", [[0, 0, 1, .5], [0, .5, .5, .5], [.5, .5, .5, .5]]), L("3v", "Three rows", [[0, 0, 1, 1 / 3], [0, 1 / 3, 1, 1 / 3], [0, 2 / 3, 1, 1 / 3]])],
  4: [L("4g", "2×2 grid", [[0, 0, .5, .5], [.5, 0, .5, .5], [0, .5, .5, .5], [.5, .5, .5, .5]]), L("4l", "One big left", [[0, 0, 2 / 3, 1], [2 / 3, 0, 1 / 3, 1 / 3], [2 / 3, 1 / 3, 1 / 3, 1 / 3], [2 / 3, 2 / 3, 1 / 3, 1 / 3]]),
    L("4t", "One big top", [[0, 0, 1, 2 / 3], [0, 2 / 3, 1 / 3, 1 / 3], [1 / 3, 2 / 3, 1 / 3, 1 / 3], [2 / 3, 2 / 3, 1 / 3, 1 / 3]]), L("4h", "Four columns", [[0, 0, .25, 1], [.25, 0, .25, 1], [.5, 0, .25, 1], [.75, 0, .25, 1]])],
  5: [L("5a", "2 over 3", [[0, 0, .5, .5], [.5, 0, .5, .5], [0, .5, 1 / 3, .5], [1 / 3, .5, 1 / 3, .5], [2 / 3, .5, 1 / 3, .5]]), L("5b", "Big centre left", [[0, 0, .5, 1], [.5, 0, .25, .5], [.75, 0, .25, .5], [.5, .5, .25, .5], [.75, .5, .25, .5]])],
  6: [L("6g", "3×2 grid", [[0, 0, 1 / 3, .5], [1 / 3, 0, 1 / 3, .5], [2 / 3, 0, 1 / 3, .5], [0, .5, 1 / 3, .5], [1 / 3, .5, 1 / 3, .5], [2 / 3, .5, 1 / 3, .5]]),
    L("6v", "2×3 grid", [[0, 0, .5, 1 / 3], [.5, 0, .5, 1 / 3], [0, 1 / 3, .5, 1 / 3], [.5, 1 / 3, .5, 1 / 3], [0, 2 / 3, .5, 1 / 3], [.5, 2 / 3, .5, 1 / 3]]),
    L("6b", "One big + 5", [[0, 0, 2 / 3, 2 / 3], [2 / 3, 0, 1 / 3, 1 / 3], [2 / 3, 1 / 3, 1 / 3, 1 / 3], [0, 2 / 3, 1 / 3, 1 / 3], [1 / 3, 2 / 3, 1 / 3, 1 / 3], [2 / 3, 2 / 3, 1 / 3, 1 / 3]])],
  7: [L("7a", "3 over 4", [[0, 0, 1 / 3, .5], [1 / 3, 0, 1 / 3, .5], [2 / 3, 0, 1 / 3, .5], [0, .5, .25, .5], [.25, .5, .25, .5], [.5, .5, .25, .5], [.75, .5, .25, .5]])],
  8: [L("8g", "4×2 grid", [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [(i % 4) * .25, Math.floor(i / 4) * .5, .25, .5])), L("8v", "2×4 grid", [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [(i % 2) * .5, Math.floor(i / 2) * .25, .5, .25]))],
  9: [L("9g", "3×3 grid", [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => [(i % 3) / 3, Math.floor(i / 3) / 3, 1 / 3, 1 / 3]))],
};
// Pixel rects for a layout on W×H with `gap` between cells and around the edge.
export function collageRects(layout, W, H, gap = 0) {
  const iw = W - gap, ih = H - gap;
  return layout.cells.map(([fx, fy, fw, fh]) => {
    const x0 = Math.round(gap + fx * iw), y0 = Math.round(gap + fy * ih);
    const x1 = Math.round(gap + (fx + fw) * iw) - gap, y1 = Math.round(gap + (fy + fh) * ih) - gap;
    return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  });
}
// Source rect for drawing an sw×sh picture to cover a dw×dh cell. pan -1..1, zoom ≥ 1.
export function coverRect(sw, sh, dw, dh, panX = 0, panY = 0, zoom = 1) {
  const s = Math.max(dw / sw, dh / sh) * Math.max(1, zoom);
  const w = dw / s, h = dh / s;
  const x = ((sw - w) / 2) * (1 + clamp(panX, -1, 1)), y = ((sh - h) / 2) * (1 + clamp(panY, -1, 1));
  return { x, y, w, h };
}

/* --------------------------------------------------------------- watermark */
export const POSITIONS = ["tl", "tc", "tr", "ml", "c", "mr", "bl", "bc", "br"];
export function placeBox(W, H, w, h, pos = "br", margin = 0) {
  const col = pos === "c" ? "c" : pos[1], row = pos === "c" ? "m" : pos[0];
  const x = col === "l" ? margin : col === "r" ? W - w - margin : (W - w) / 2;
  const y = row === "t" ? margin : row === "b" ? H - h - margin : (H - h) / 2;
  return { x, y };
}
// Top-left points of a tiled pattern (offset every other row) covering W×H.
export function tilePositions(W, H, w, h, gap) {
  const sx = w + gap, sy = h + gap, out = [];
  for (let r = 0, y = -h / 2; y < H; r++, y += sy) for (let x = (r % 2 ? -sx / 2 : 0) - w / 2; x < W; x += sx) out.push({ x, y });
  return out;
}

/* ----------------------------------------------------------------- compare */
// Count pixels whose largest channel difference exceeds `threshold`. If `out`
// is given (RGBA, same size) it gets a highlight image: changed pixels red,
// unchanged ones a faded grey copy of a.
// Canvas size browsers can actually allocate and encode: shrink (keeping the shape)
// so neither side passes maxSide and the area stays under maxArea.
export const MAX_CANVAS_SIDE = 16384, MAX_CANVAS_AREA = 8192 * 8192;
export function fitCanvasSize(w, h, { maxSide = MAX_CANVAS_SIDE, maxArea = MAX_CANVAS_AREA } = {}) {
  w = Number(w); h = Number(h);
  if (!(w > 0) || !(h > 0) || !Number.isFinite(w) || !Number.isFinite(h)) return { w: 1, h: 1, scale: 0, capped: true };
  const s = Math.min(1, maxSide / w, maxSide / h, Math.sqrt(maxArea / (w * h)));
  return { w: Math.max(1, Math.floor(w * s)), h: Math.max(1, Math.floor(h * s)), scale: s, capped: s < 1 };
}
export function diffPixels(a, b, threshold = 16, out = null) {
  let count = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 4) {
    const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]), Math.abs(a[i + 3] - b[i + 3]));
    const changed = d > threshold;
    if (changed) count++;
    if (out) {
      if (changed) { out[i] = 255; out[i + 1] = 0; out[i + 2] = 64; out[i + 3] = 255; }
      else { const L = (0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]) * 0.35 + 166; out[i] = out[i + 1] = out[i + 2] = L; out[i + 3] = 255; }
    }
  }
  return { count, total: n / 4, percent: n ? (count / (n / 4)) * 100 : 0 };
}
