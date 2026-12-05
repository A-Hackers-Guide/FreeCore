// FreeBooks scanning: picture maths on grey pixels (Uint8Array, row by row).
// No DOM here, so every function runs in Node tests and in the page alike.
//
//   resizeGray(g, w, h, maxSide)      -> { gray, width, height, scale }   (area-averaged)
//   blurScore(g, w, h)                -> variance of the Laplacian (low = blurry)
//   meanOf(g)                         -> average brightness 0..255
//   detectQuad(g, w, h)               -> { corners: [[x,y] TL, TR, BR, BL], score } | null
//   pageSize(corners, maxSide)        -> { width, height } of the flattened page
//   warpGray(g, w, h, corners, W, H)  -> Uint8Array W*H (perspective fixed, bilinear)
//   rotateGray(g, w, h, quarterTurns) -> { gray, width, height }
//   enhance(g, w, h)                  -> Uint8Array (paper whitened, shadows evened out, contrast stretched)
//   strokeWidth(g, w, h, bbox)        -> average dark-run length inside a box (bold text has thicker strokes)

export function meanOf(g) { let s = 0; for (let i = 0; i < g.length; i++) s += g[i]; return g.length ? s / g.length : 0; }

// Area-averaging downscale (never upscales).
export function resizeGray(g, w, h, maxSide) {
  const s = Math.min(1, maxSide / Math.max(w, h));
  if (s >= 1) return { gray: g, width: w, height: h, scale: 1 };
  const W = Math.max(1, Math.round(w * s)), H = Math.max(1, Math.round(h * s));
  const out = new Uint8Array(W * H);
  const fx = w / W, fy = h / H;
  for (let y = 0; y < H; y++) {
    const y0 = Math.floor(y * fy), y1 = Math.max(y0 + 1, Math.min(h, Math.floor((y + 1) * fy)));
    for (let x = 0; x < W; x++) {
      const x0 = Math.floor(x * fx), x1 = Math.max(x0 + 1, Math.min(w, Math.floor((x + 1) * fx)));
      let sum = 0;
      for (let yy = y0; yy < y1; yy++) { const row = yy * w; for (let xx = x0; xx < x1; xx++) sum += g[row + xx]; }
      out[y * W + x] = sum / ((y1 - y0) * (x1 - x0));
    }
  }
  return { gray: out, width: W, height: H, scale: W / w };
}

// Box blur through an integral image (radius r).
export function boxBlur(g, w, h, r) {
  if (r < 1) return g.slice();
  const ii = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) { row += g[y * w + x]; ii[(y + 1) * (w + 1) + x + 1] = ii[y * (w + 1) + x + 1] + row; }
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const ya = Math.max(0, y - r), yb = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const xa = Math.max(0, x - r), xb = Math.min(w, x + r + 1);
      const s = ii[yb * (w + 1) + xb] - ii[ya * (w + 1) + xb] - ii[yb * (w + 1) + xa] + ii[ya * (w + 1) + xa];
      out[y * w + x] = s / ((yb - ya) * (xb - xa));
    }
  }
  return out;
}

// Sharpness: variance of the 4-neighbour Laplacian. Text photos in focus score in
// the hundreds or more at ~1000 px; motion/focus blur drops it sharply.
export function blurScore(g, w, h) {
  let n = 0, mean = 0, m2 = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const v = g[i - 1] + g[i + 1] + g[i - w] + g[i + w] - 4 * g[i];
      n++;
      const d = v - mean; mean += d / n; m2 += d * (v - mean);
    }
  }
  return n > 1 ? m2 / (n - 1) : 0;
}

export function otsu(g) {
  const hist = new Float64Array(256);
  for (let i = 0; i < g.length; i++) hist[g[i]]++;
  const total = g.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sumB = 0, wB = 0, best = 0, thr = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) { best = between; thr = t; }
  }
  return thr;
}

/* ------------------------------------------------------ page detection */

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
export function convexHull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  upper.pop(); lower.pop();
  return lower.concat(upper);
}
export function polyArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(a) / 2;
}
const tri = (a, b, c) => Math.abs(cross(a, b, c)) / 2;
// Largest-area quadrilateral with corners on the hull.
export function maxQuad(hull) {
  const n = hull.length;
  if (n < 4) return null;
  let best = -1, out = null;
  for (let i = 0; i < n; i++) {
    for (let k = i + 2; k < n; k++) {
      if (i === 0 && k === n - 1) continue;
      let b1 = -1, j1 = -1;
      for (let j = i + 1; j < k; j++) { const a = tri(hull[i], hull[j], hull[k]); if (a > b1) { b1 = a; j1 = j; } }
      let b2 = -1, l2 = -1;
      for (let l = k + 1; l < n + i; l++) { const a = tri(hull[k], hull[l % n], hull[i]); if (a > b2) { b2 = a; l2 = l % n; } }
      if (j1 >= 0 && l2 >= 0 && b1 + b2 > best) { best = b1 + b2; out = [hull[i], hull[j1], hull[k], hull[l2]]; }
    }
  }
  return out;
}
// Corners as top-left, top-right, bottom-right, bottom-left.
export function orderCorners(q) {
  const c = [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length];
  const byAngle = q.slice().sort((a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0]));
  // Clockwise on screen (y down) from the corner nearest the top-left.
  let start = 0, bestS = Infinity;
  byAngle.forEach((p, i) => { const s = p[0] + p[1]; if (s < bestS) { bestS = s; start = i; } });
  return [0, 1, 2, 3].map((k) => byAngle[(start + k) % 4]);
}
function isConvexQuad(q) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const z = cross(q[i], q[(i + 1) % 4], q[(i + 2) % 4]);
    if (Math.abs(z) < 1e-9) return false;
    if (!sign) sign = Math.sign(z); else if (Math.sign(z) !== sign) return false;
  }
  return true;
}

// Finds the page (a bright quadrilateral) in a photo. Works on a ~400 px copy:
// blur, Otsu threshold, largest bright region, its convex hull, the biggest
// four-corner shape inside the hull. Returns null when no clear page stands out
// (white page on a white table, or the page fills the whole photo).
export function detectQuad(g, w, h, { work = 400 } = {}) {
  const sm = resizeGray(g, w, h, work);
  const W = sm.width, H = sm.height;
  const b = boxBlur(sm.gray, W, H, 2);
  const t = otsu(b);
  // Pages are the bright part; make sure the two classes actually differ.
  let lo = 0, hi = 0, nlo = 0, nhi = 0;
  for (let i = 0; i < b.length; i++) if (b[i] > t) { hi += b[i]; nhi++; } else { lo += b[i]; nlo++; }
  if (!nhi || !nlo || hi / nhi - lo / nlo < 25) return null;
  const mask = new Uint8Array(W * H);
  for (let i = 0; i < b.length; i++) mask[i] = b[i] > t ? 1 : 0;
  // Largest 4-connected bright component.
  const label = new Int32Array(W * H);
  const stack = new Int32Array(W * H);
  let bestLabel = 0, bestSize = 0, cur = 0;
  for (let s = 0; s < W * H; s++) {
    if (!mask[s] || label[s]) continue;
    cur++;
    let sp = 0, size = 0;
    stack[sp++] = s; label[s] = cur;
    while (sp) {
      const p = stack[--sp]; size++;
      const x = p % W, y = (p - x) / W;
      if (x > 0 && mask[p - 1] && !label[p - 1]) { label[p - 1] = cur; stack[sp++] = p - 1; }
      if (x < W - 1 && mask[p + 1] && !label[p + 1]) { label[p + 1] = cur; stack[sp++] = p + 1; }
      if (y > 0 && mask[p - W] && !label[p - W]) { label[p - W] = cur; stack[sp++] = p - W; }
      if (y < H - 1 && mask[p + W] && !label[p + W]) { label[p + W] = cur; stack[sp++] = p + W; }
    }
    if (size > bestSize) { bestSize = size; bestLabel = cur; }
  }
  const frac = bestSize / (W * H);
  if (frac < 0.12 || frac > 0.97) return null;
  // Edge points of the region, row by row (left- and right-most), then the hull.
  const pts = [];
  for (let y = 0; y < H; y++) {
    let x0 = -1, x1 = -1;
    for (let x = 0; x < W; x++) if (label[y * W + x] === bestLabel) { if (x0 < 0) x0 = x; x1 = x; }
    if (x0 >= 0) { pts.push([x0, y], [x1 + 1, y]); }
  }
  if (pts.length) { const last = pts[pts.length - 1][1]; pts.push(...pts.filter((p) => p[1] === last).map((p) => [p[0], last + 1])); }
  const hull = convexHull(pts);
  const quad = maxQuad(simplify(hull, Math.max(W, H) / 200));
  if (!quad) return null;
  const q = orderCorners(quad);
  if (!isConvexQuad(q)) return null;
  const qa = polyArea(q);
  // A page fills its quadrilateral; a blob (hand, lamp) doesn't.
  const fill = bestSize / qa;
  if (qa < 0.12 * W * H || fill < 0.8) return null;
  const k = 1 / sm.scale;
  return { corners: q.map(([x, y]) => [Math.max(0, Math.min(w, x * k)), Math.max(0, Math.min(h, y * k))]), score: Math.min(1, fill) * Math.min(1, frac / 0.3) };
}
// Drops hull points closer than `d` to the previous one (keeps maxQuad fast).
function simplify(poly, d) {
  if (poly.length <= 60) return poly;
  const out = [];
  for (const p of poly) { const q = out[out.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) >= d) out.push(p); }
  return out.length >= 4 ? out : poly;
}

/* ---------------------------------------------------- perspective fix */

// 3x3 homography mapping the four `from` points onto the four `to` points.
export function homography(from, to) {
  const A = [], B = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i], [u, v] = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v);
  }
  const hv = solve(A, B);
  if (!hv) return null;
  return [hv[0], hv[1], hv[2], hv[3], hv[4], hv[5], hv[6], hv[7], 1];
}
function solve(A, B) {
  const n = B.length;
  const M = A.map((r, i) => [...r, B[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}
export const applyH = (H, x, y) => { const d = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d]; };

// Size of the flattened page: the longer of each pair of opposite edges, capped at maxSide.
export function pageSize(c, maxSide = 2000) {
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let W = Math.max(d(c[0], c[1]), d(c[3], c[2])), H = Math.max(d(c[0], c[3]), d(c[1], c[2]));
  const s = Math.min(1, maxSide / Math.max(W, H));
  W = Math.max(8, Math.round(W * s)); H = Math.max(8, Math.round(H * s));
  return { width: W, height: H };
}

export function warpGray(g, w, h, corners, W, H) {
  const Hm = homography([[0, 0], [W, 0], [W, H], [0, H]], corners);
  const out = new Uint8Array(W * H);
  if (!Hm) return out.fill(255);
  for (let y = 0; y < H; y++) {
    // Projective maps are linear in homogeneous coordinates along a row.
    const yy = y + 0.5;
    let nx = Hm[0] * 0.5 + Hm[1] * yy + Hm[2], ny = Hm[3] * 0.5 + Hm[4] * yy + Hm[5], d = Hm[6] * 0.5 + Hm[7] * yy + Hm[8];
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const sx = nx / d - 0.5, sy = ny / d - 0.5;
      nx += Hm[0]; ny += Hm[3]; d += Hm[6];
      const x0 = Math.floor(sx), y0 = Math.floor(sy);
      if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) {
        const cx = Math.max(0, Math.min(w - 1, Math.round(sx))), cy = Math.max(0, Math.min(h - 1, Math.round(sy)));
        out[row + x] = g[cy * w + cx];
        continue;
      }
      const fx = sx - x0, fy = sy - y0, i = y0 * w + x0;
      const top = g[i] + (g[i + 1] - g[i]) * fx, bot = g[i + w] + (g[i + w + 1] - g[i + w]) * fx;
      out[row + x] = top + (bot - top) * fy;
    }
  }
  return out;
}

export function rotateGray(g, w, h, turns) {
  const t = ((turns % 4) + 4) % 4;
  if (!t) return { gray: g, width: w, height: h };
  const W = t % 2 ? h : w, H = t % 2 ? w : h;
  const out = new Uint8Array(W * H);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = g[y * w + x];
    if (t === 1) out[x * W + (W - 1 - y)] = v;        // 90° clockwise
    else if (t === 2) out[(H - 1 - y) * W + (W - 1 - x)] = v;
    else out[(H - 1 - x) * W + y] = v;               // 90° anticlockwise
  }
  return { gray: out, width: W, height: H };
}
// Corners after the photo is turned by quarter turns clockwise.
export function rotateCorners(c, w, h, turns) {
  const t = ((turns % 4) + 4) % 4;
  return c.map(([x, y]) => (t === 1 ? [h - y, x] : t === 2 ? [w - x, h - y] : t === 3 ? [y, w - x] : [x, y]));
}

/* ------------------------------------------------------------ enhance */

// Divides by an estimate of the paper's brightness (shadows and uneven light go),
// then stretches so text is near black and paper white. Keeps grey levels (Tesseract
// does its own binarisation better than a fixed threshold).
export function enhance(g, w, h) {
  const cell = Math.max(8, Math.round(Math.max(w, h) / 48));
  const bw = Math.ceil(w / cell), bh = Math.ceil(h / cell);
  const bg = new Float32Array(bw * bh);
  const hist = new Uint32Array(256);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    hist.fill(0);
    let n = 0;
    const y1 = Math.min(h, (by + 1) * cell), x1 = Math.min(w, (bx + 1) * cell);
    for (let y = by * cell; y < y1; y += 2) for (let x = bx * cell; x < x1; x += 2) { hist[g[y * w + x]]++; n++; }
    // The 90th percentile of a cell is paper unless the cell is all ink.
    let acc = 0, v = 255;
    const want = n * 0.9;
    for (let t = 0; t < 256; t++) { acc += hist[t]; if (acc >= want) { v = t; break; } }
    bg[by * bw + bx] = v;
  }
  // Smooth the background map (3x3 max then mean) so ink-heavy cells borrow from neighbours.
  const mx = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    let m = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && xx >= 0 && yy < bh && xx < bw) m = Math.max(m, bg[yy * bw + xx]); }
    mx[y * bw + x] = m;
  }
  const sm = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && xx >= 0 && yy < bh && xx < bw) { s += mx[yy * bw + xx]; n++; } }
    sm[y * bw + x] = Math.max(24, s / n);
  }
  const norm = new Uint8Array(w * h);
  const hist2 = new Uint32Array(256);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(bh - 1, Math.max(0, (y + 0.5) / cell - 0.5)), y0 = Math.floor(fy), y1 = Math.min(bh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(bw - 1, Math.max(0, (x + 0.5) / cell - 0.5)), x0 = Math.floor(fx), x1 = Math.min(bw - 1, x0 + 1), tx = fx - x0;
      const b0 = sm[y0 * bw + x0] + (sm[y0 * bw + x1] - sm[y0 * bw + x0]) * tx;
      const b1 = sm[y1 * bw + x0] + (sm[y1 * bw + x1] - sm[y1 * bw + x0]) * tx;
      const v = Math.min(255, (g[y * w + x] * 255) / (b0 + (b1 - b0) * ty));
      norm[y * w + x] = v;
      hist2[v | 0]++;
    }
  }
  // Black point at the 1st percentile of ink; paper (>= 92% of white) becomes pure white.
  let acc = 0, black = 0;
  for (let t = 0; t < 256; t++) { acc += hist2[t]; if (acc >= norm.length * 0.01) { black = t; break; } }
  black = Math.min(black, 160);
  const white = 235;
  const lut = new Uint8Array(256);
  for (let t = 0; t < 256; t++) {
    const v = (t - black) / Math.max(1, white - black);
    lut[t] = Math.max(0, Math.min(255, Math.round(255 * Math.pow(Math.max(0, Math.min(1, v)), 1.25))));
  }
  for (let i = 0; i < norm.length; i++) norm[i] = lut[norm[i]];
  return norm;
}

// Average horizontal run of dark pixels in a box: a stroke-width estimate.
export function strokeWidth(g, w, h, box, thr = 128) {
  const x0 = Math.max(0, Math.floor(box.x0)), x1 = Math.min(w, Math.ceil(box.x1));
  const y0 = Math.max(0, Math.floor(box.y0)), y1 = Math.min(h, Math.ceil(box.y1));
  let dark = 0, runs = 0;
  for (let y = y0; y < y1; y++) {
    let inRun = false;
    for (let x = x0; x < x1; x++) {
      const d = g[y * w + x] < thr;
      if (d) { dark++; if (!inRun) { runs++; inRun = true; } } else inRun = false;
    }
  }
  return runs ? dark / runs : 0;
}
