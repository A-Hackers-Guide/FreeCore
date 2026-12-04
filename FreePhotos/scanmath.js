// Document scanning maths: page detection, thresholds and "scan look"
// enhancement. Pure functions on ImageData-like objects { data, width, height }
// (RGBA) and grey planes (Uint8ClampedArray, one byte per pixel), so it runs
// (and is tested) in node. Nothing here touches the DOM or the network.

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

// RGBA → grey plane (Rec. 601 luma).
export function toGray(img) {
  const { data: d, width: w, height: h } = img, n = w * h, g = new Uint8ClampedArray(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29 + 128) >> 8;
  return g;
}

// Otsu's threshold: pixels > t are "bright". Works on any array of 0..255 values.
export function otsu(gray) {
  const hist = new Float64Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i] | 0]++;
  const total = gray.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sumB = 0, wB = 0, best = -1, bestT = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) { best = between; bestT = t; }
  }
  return bestT;
}

// Separable box blur of a grey plane (radius r, edges clamped). Returns a new plane.
export function boxBlurGray(gray, w, h, r) {
  r = Math.max(0, Math.round(r));
  if (!r) return Uint8ClampedArray.from(gray);
  const tmp = new Float32Array(w * h), out = new Uint8ClampedArray(w * h), size = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += gray[row + Math.min(w - 1, Math.max(0, k))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = acc / size;
      acc += gray[row + Math.min(w - 1, x + r + 1)] - gray[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += tmp[Math.min(h - 1, Math.max(0, k)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / size + 0.5;
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

// Local-mean threshold through an integral image: a pixel is black when it is
// more than `c` darker than the mean of its (2r+1)² neighbourhood. → 0 / 255 plane.
export function adaptiveThreshold(gray, w, h, radius = 15, c = 10) {
  const W = w + 1, I = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) { row += gray[y * w + x]; I[(y + 1) * W + x + 1] = I[y * W + x + 1] + row; }
  }
  const out = new Uint8ClampedArray(w * h), r = Math.max(1, Math.round(radius));
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const s = I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0];
      out[y * w + x] = gray[y * w + x] * (x1 - x0) * (y1 - y0) < (s - c * (x1 - x0) * (y1 - y0)) ? 0 : 255;
    }
  }
  return out;
}

/* -------------------------------------------------------- page detection */

// Box-averaged downscale so the long edge is ≤ maxSide. → { gray, w, h, s } (s = source px per small px)
function smallGray(img, maxSide) {
  const { width: W, height: H } = img;
  const s = Math.max(1, Math.max(W, H) / maxSide);
  if (s === 1) return { gray: toGray(img), w: W, h: H, s: 1 };
  const w = Math.max(1, Math.round(W / s)), h = Math.max(1, Math.round(H / s));
  const full = toGray(img), out = new Uint8ClampedArray(w * h);
  const sx = W / w, sy = H / h;
  for (let y = 0; y < h; y++) {
    const ya = Math.floor(y * sy), yb = Math.max(ya + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < w; x++) {
      const xa = Math.floor(x * sx), xb = Math.max(xa + 1, Math.floor((x + 1) * sx));
      let acc = 0;
      for (let yy = ya; yy < yb; yy++) for (let xx = xa; xx < xb; xx++) acc += full[yy * W + xx];
      out[y * w + x] = acc / ((yb - ya) * (xb - xa));
    }
  }
  return { gray: out, w, h, s: W / w };
}

// Connected components (4-neighbour) of mask==1. Returns the components' sizes,
// bounding boxes and a label plane.
function components(mask, w, h) {
  const label = new Int32Array(w * h).fill(-1), comps = [], stack = new Int32Array(w * h);
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || label[i] >= 0) continue;
    const id = comps.length;
    let sp = 0, n = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
    stack[sp++] = i; label[i] = id;
    while (sp) {
      const p = stack[--sp], x = p % w, y = (p - x) / w;
      n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && mask[p - 1] && label[p - 1] < 0) { label[p - 1] = id; stack[sp++] = p - 1; }
      if (x < w - 1 && mask[p + 1] && label[p + 1] < 0) { label[p + 1] = id; stack[sp++] = p + 1; }
      if (y > 0 && mask[p - w] && label[p - w] < 0) { label[p - w] = id; stack[sp++] = p - w; }
      if (y < h - 1 && mask[p + w] && label[p + w] < 0) { label[p + w] = id; stack[sp++] = p + w; }
    }
    comps.push({ id, n, x0, y0, x1, y1 });
  }
  return { label, comps };
}

// Monotone-chain convex hull of [x, y] points (counter-clockwise in maths, clockwise on screen).
function hull(pts) {
  pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  lo.pop(); up.pop();
  return lo.concat(up);
}
const triArea = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
export function polyArea(q) {
  let s = 0;
  for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; }
  return Math.abs(s) / 2;
}

// Largest-area quadrilateral with corners on a convex polygon (O(n³) on ≤ 80 points).
function maxQuad(H) {
  if (H.length > 80) { const step = H.length / 80; H = Array.from({ length: 80 }, (_, i) => H[Math.floor(i * step)]); }
  const n = H.length;
  if (n < 4) return null;
  let best = -1, q = null;
  for (let i = 0; i < n; i++) {
    for (let k = i + 2; k < n; k++) {
      let a1 = -1, j1 = -1, a2 = -1, l1 = -1;
      for (let j = i + 1; j < k; j++) { const a = triArea(H[i], H[j], H[k]); if (a > a1) { a1 = a; j1 = j; } }
      for (let l = k + 1; l < n + i; l++) { const a = triArea(H[k], H[l % n], H[i]); if (a > a2) { a2 = a; l1 = l % n; } }
      if (j1 < 0 || l1 < 0 || l1 === i) continue;
      if (a1 + a2 > best) { best = a1 + a2; q = [H[i], H[j1], H[k], H[l1]]; }
    }
  }
  return q;
}

// Orders 4 corners as TL, TR, BR, BL (clockwise on screen), robust to rotation.
export function sortCorners(pts) {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const byAngle = pts.slice().sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  let first = 0;
  for (let i = 1; i < 4; i++) if (byAngle[i][0] + byAngle[i][1] < byAngle[first][0] + byAngle[first][1]) first = i;
  return [0, 1, 2, 3].map((i) => byAngle[(first + i) % 4]);
}

export const insetQuad = (w, h, f = 0.06) => [[w * f, h * f], [w * (1 - f), h * f], [w * (1 - f), h * (1 - f)], [w * f, h * (1 - f)]];

// Finds the page in a photo. → { quad: [TL, TR, BR, BL] in source px, confidence 0..1, found }
// Bright and dark regions after an Otsu threshold are both tried (light paper on a
// dark desk is the usual case); the best-scoring big, solid, quad-like region wins.
export function findDocumentQuad(img, { maxSide = 360 } = {}) {
  const { width: W, height: H } = img;
  const fallback = { quad: insetQuad(W, H), confidence: 0, found: false };
  if (W < 8 || H < 8) return fallback;
  const sm = smallGray(img, maxSide);
  const { w, h, s } = sm;
  const g = boxBlurGray(sm.gray, w, h, Math.max(1, Math.round(Math.min(w, h) / 200)));
  const t = otsu(g);
  let best = null;
  for (const bright of [true, false]) {
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < mask.length; i++) mask[i] = bright ? g[i] > t : g[i] <= t;
    const { label, comps } = components(mask, w, h);
    comps.sort((a, b) => b.n - a.n);
    for (const c of comps.slice(0, 3)) {
      if (c.n < w * h * 0.04) break;
      // touching 3+ image edges means it is the background, not the page
      const edges = (c.x0 === 0) + (c.y0 === 0) + (c.x1 === w - 1) + (c.y1 === h - 1);
      if (edges >= 3) continue;
      const pts = [];
      for (let y = c.y0; y <= c.y1; y++) {
        let l = -1, r = -1;
        for (let x = c.x0; x <= c.x1; x++) if (label[y * w + x] === c.id) { if (l < 0) l = x; r = x; }
        if (l >= 0) pts.push([l, y], [l, y + 1], [r + 1, y], [r + 1, y + 1]);
      }
      const q = maxQuad(hull(pts));
      if (!q) continue;
      const qa = polyArea(q), hullA = polyArea(hull(pts));
      const solidity = Math.min(1, c.n / Math.max(1, qa));       // region fills its quad
      const quadness = Math.min(1, qa / Math.max(1, hullA));      // hull is close to 4-sided
      const frac = qa / (w * h);
      const size = frac < 0.08 ? frac / 0.08 : frac > 0.97 ? 0.3 : 1;
      let inside = 0, outside = 0, ni = 0, no = 0;
      for (let i = 0; i < g.length; i++) { if (label[i] === c.id) { inside += g[i]; ni++; } else { outside += g[i]; no++; } }
      const contrast = no ? Math.min(1, Math.abs(inside / ni - outside / no) / 60) : 0;
      const score = solidity * quadness * size * (0.4 + 0.6 * contrast) * (bright ? 1 : 0.85) * (edges ? 0.85 : 1);
      if (!best || score > best.score) best = { score, q };
    }
  }
  if (!best || best.score < 0.35) return fallback;
  const quad = sortCorners(best.q).map(([x, y]) => [Math.min(W, Math.max(0, x * s)), Math.min(H, Math.max(0, y * s))]);
  return { quad, confidence: Math.round(best.score * 100) / 100, found: true };
}

/* ------------------------------------------------------------ enhancement */

// Low / high percentiles of a 0..255 plane (or one channel with stride).
function percentiles(arr, lo, hi, stride = 1, off = 0) {
  const hist = new Uint32Array(256);
  let n = 0;
  for (let i = off; i < arr.length; i += stride) { hist[arr[i]]++; n++; }
  let a = 0, b = 255, acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * lo) { a = v; break; } }
  acc = 0;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= n * (1 - hi)) { b = v; break; } }
  return b - a < 16 ? [Math.max(0, a - 8), Math.min(255, a + 8)] : [a, b];
}
// LUT: stretch [a, b] → [0, 255], then an S-curve of strength k (0 = none).
function levelsLUT(a, b, k = 0) {
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    let x = Math.min(1, Math.max(0, (v - a) / Math.max(1, b - a)));
    if (k) x = x + k * x * (1 - x) * (2 * x - 1) * 2;
    lut[v] = Math.round(Math.min(1, Math.max(0, x)) * 255);
  }
  return lut;
}
const grayImage = (g, w, h) => {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) { out[j] = out[j + 1] = out[j + 2] = g[i]; out[j + 3] = 255; }
  return { data: out, width: w, height: h };
};

// Scan looks. mode: "color" (auto levels + a little contrast), "gray", "bw"
// (adaptive threshold, crisp text), "magic" (flatten shadows / paper colour by
// dividing by a heavily blurred copy, then levels), "none". → new image.
export function enhance(img, mode = "color") {
  const { data: d, width: w, height: h } = img, n = w * h;
  if (mode === "none") return { data: Uint8ClampedArray.from(d), width: w, height: h };
  if (mode === "gray") {
    const g = toGray(img), [a, b] = percentiles(g, 0.01, 0.99), lut = levelsLUT(a, b, 0.25);
    for (let i = 0; i < n; i++) g[i] = lut[g[i]];
    return grayImage(g, w, h);
  }
  if (mode === "bw") {
    const g = toGray(img);
    const sm = boxBlurGray(g, w, h, Math.max(1, Math.round(Math.min(w, h) / 1000)));
    return grayImage(adaptiveThreshold(sm, w, h, Math.max(8, Math.round(Math.min(w, h) / 40)), 12), w, h);
  }
  const out = new Uint8ClampedArray(d.length);
  if (mode === "magic") {
    const r = Math.max(4, Math.round(Math.min(w, h) / 25));
    const ch = new Uint8ClampedArray(n);
    for (let c = 0; c < 3; c++) {
      for (let i = 0; i < n; i++) ch[i] = d[i * 4 + c];
      // two blur passes ≈ gaussian background estimate
      const bg = boxBlurGray(boxBlurGray(ch, w, h, r), w, h, r);
      for (let i = 0; i < n; i++) out[i * 4 + c] = clamp255((ch[i] / Math.max(16, bg[i])) * 245);
    }
    for (let i = 3; i < out.length; i += 4) out[i] = 255;
    const g = toGray({ data: out, width: w, height: h }), [a, b] = percentiles(g, 0.02, 0.995), lut = levelsLUT(a, Math.min(b, 250), 0.3);
    for (let i = 0; i < out.length; i += 4) { out[i] = lut[out[i]]; out[i + 1] = lut[out[i + 1]]; out[i + 2] = lut[out[i + 2]]; }
    return { data: out, width: w, height: h };
  }
  // colour: same stretch on all channels (keeps the hues), slight S-curve
  const g = toGray(img), [a, b] = percentiles(g, 0.005, 0.995), lut = levelsLUT(a, b, 0.15);
  for (let i = 0; i < d.length; i += 4) { out[i] = lut[d[i]]; out[i + 1] = lut[d[i + 1]]; out[i + 2] = lut[d[i + 2]]; out[i + 3] = 255; }
  return { data: out, width: w, height: h };
}
