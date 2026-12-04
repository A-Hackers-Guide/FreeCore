// Lens corrections that work on pixels (the geometric "Lens distortion" lives in
// geometry.js): lateral chromatic aberration (red/cyan and blue/yellow colour
// edges that grow towards the corners), defringe (purple / green halos along
// high-contrast edges) and lens vignetting correction (corners darker than the
// centre). Pure functions on ImageData-like objects { data, width, height }, so
// they run in node tests and in the pixel worker. Everything is measured
// against the full frame (the uncropped photo), so a crop or a zoomed preview
// gets exactly the same correction as the export.
//
//   recipe.optics = { ca: -100..100, cab: -100..100, defringe: 0..100, vig: 0..100 } or null

const clampN = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clampN((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const FULL = { x: 0, y: 0, w: 1, h: 1 };

export function normalizeOptics(o) {
  if (!o || typeof o !== "object") return null;
  const i = (v, a, b) => clampN(Math.round(Number.isFinite(+v) ? +v : 0), a, b);
  const out = { ca: i(o.ca, -100, 100), cab: i(o.cab, -100, 100), defringe: i(o.defringe, 0, 100), vig: i(o.vig, 0, 100) };
  return out.ca || out.cab || out.defringe || out.vig ? out : null;
}

// Radial scale of one colour channel for a CA slider value (1 = untouched).
// 100 → 0.3 % of the distance from the centre: about 10 px in the corner of a 24 MP photo.
export const caScale = (v) => 1 + (clampN(+v || 0, -100, 100) / 100) * 0.003;

// Where the full frame sits in this output: centre and half-diagonal in output pixels.
export function frameGeom(w, h, crop = FULL) {
  const FW = w / crop.w, FH = h / crop.h;
  return { cx: (0.5 - crop.x) * FW, cy: (0.5 - crop.y) * FH, R: Math.hypot(FW, FH) / 2 };
}

// Lens vignetting correction gain at a normalised radius (0 centre, 1 corner).
// 100 lifts the far corners by one stop, following the usual r² + r⁴ fall-off.
export function vignetteGain(amount, rn) {
  const k = clampN(amount, 0, 100) / 100;
  const r2 = rn * rn;
  return Math.pow(1 + k * (0.65 * r2 + 0.35 * r2 * r2), 1 / 2.2); // linear gain → gamma-encoded values
}

// Bilinear sample of one channel (c) from a snapshot.
function sample(src, w, h, x, y, c) {
  x = clampN(x, 0, w - 1); y = clampN(y, 0, h - 1);
  const x0 = x | 0, y0 = y | 0, x1 = x0 + 1 < w ? x0 + 1 : x0, y1 = y0 + 1 < h ? y0 + 1 : y0;
  const fx = x - x0, fy = y - y0;
  const a = src[(y0 * w + x0) * 4 + c], b = src[(y0 * w + x1) * 4 + c], d = src[(y1 * w + x0) * 4 + c], e = src[(y1 * w + x1) * 4 + c];
  return (a + (b - a) * fx) * (1 - fy) + (d + (e - d) * fx) * fy;
}

// Lateral chromatic aberration: red and blue are re-scaled about the frame centre
// so their edges land on the green ones again.
export function caPass(img, ca, cab, crop = FULL) {
  const sR = caScale(ca), sB = caScale(cab);
  if (sR === 1 && sB === 1) return img;
  const { width: w, height: h, data: d } = img;
  const src = new Uint8ClampedArray(d);
  const { cx, cy } = frameGeom(w, h, crop);
  for (let y = 0; y < h; y++) {
    const dy = y + 0.5 - cy;
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - cx, i = (y * w + x) * 4;
      // sample the channel where it was drawn: a channel magnified by s is read at p / s
      if (sR !== 1) d[i] = sample(src, w, h, cx + dx / sR - 0.5, cy + dy / sR - 0.5, 0);
      if (sB !== 1) d[i + 2] = sample(src, w, h, cx + dx / sB - 0.5, cy + dy / sB - 0.5, 2);
    }
  }
  return img;
}

// How "fringe-coloured" a pixel is: purple/magenta (≈ 260-330°) or green (≈ 80-160°), 0..1.
export function fringeHueWeight(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn;
  if (c < 12) return 0;
  let hue;
  if (mx === r) hue = ((g - b) / c) * 60; else if (mx === g) hue = ((b - r) / c + 2) * 60; else hue = ((r - g) / c + 4) * 60;
  if (hue < 0) hue += 360;
  const purple = smooth(245, 270, hue) * (1 - smooth(325, 345, hue));
  const green = smooth(70, 90, hue) * (1 - smooth(150, 170, hue));
  return Math.max(purple, green) * smooth(12, 40, c);
}

// Defringe: desaturates purple / green pixels that sit right next to a strong
// brightness edge. Flat purple flowers (no edge) are left alone.
export function defringePass(img, amount) {
  const k = clampN(amount, 0, 100) / 100;
  if (!k) return img;
  const { width: w, height: h, data: d } = img;
  const n = w * h;
  const L = new Uint8ClampedArray(n);
  for (let j = 0, i = 0; j < n; j++, i += 4) L[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  const r = Math.max(1, Math.round(Math.max(w, h) / 2000)); // fringes are wider on big sensors
  // local contrast = max - min over a (2r+1)² window, separable
  const mx = new Uint8ClampedArray(n), mn = new Uint8ClampedArray(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0, b = 255;
    for (let t = Math.max(0, x - r), e = Math.min(w - 1, x + r); t <= e; t++) { const v = L[y * w + t]; if (v > a) a = v; if (v < b) b = v; }
    mx[y * w + x] = a; mn[y * w + x] = b;
  }
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    let a = 0, b = 255;
    for (let t = Math.max(0, y - r), e = Math.min(h - 1, y + r); t <= e; t++) { const j = t * w + x; if (mx[j] > a) a = mx[j]; if (mn[j] < b) b = mn[j]; }
    L[y * w + x] = a - b; // reuse as contrast
  }
  for (let j = 0, i = 0; j < n; j++, i += 4) {
    const edge = smooth(40, 110, L[j]);
    if (!edge) continue;
    const R = d[i], G = d[i + 1], B = d[i + 2];
    const wgt = edge * fringeHueWeight(R, G, B) * k;
    if (wgt <= 0.01) continue;
    const Y = 0.299 * R + 0.587 * G + 0.114 * B;
    d[i] = R + (Y - R) * wgt; d[i + 1] = G + (Y - G) * wgt; d[i + 2] = B + (Y - B) * wgt;
  }
  return img;
}

// Brightens the corners to undo the lens' natural fall-off.
export function lensVignettePass(img, amount, crop = FULL) {
  if (!amount) return img;
  const { width: w, height: h, data: d } = img;
  const { cx, cy, R } = frameGeom(w, h, crop);
  const lut = new Float32Array(257);
  for (let k = 0; k <= 256; k++) lut[k] = vignetteGain(amount, k / 256);
  for (let y = 0; y < h; y++) {
    const dy = (y + 0.5 - cy) / R;
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - cx) / R;
      const g = lut[Math.min(256, Math.round(Math.sqrt(dx * dx + dy * dy) * 256))];
      const i = (y * w + x) * 4;
      d[i] *= g; d[i + 1] *= g; d[i + 2] *= g;
    }
  }
  return img;
}

// All three, in lens order: colour edges first, then fringes, then fall-off.
export function opticsPass(img, optics, crop = FULL) {
  const o = normalizeOptics(optics);
  if (!o) return img;
  if (o.ca || o.cab) caPass(img, o.ca, o.cab, crop);
  if (o.defringe) defringePass(img, o.defringe);
  if (o.vig) lensVignettePass(img, o.vig, crop);
  return img;
}
