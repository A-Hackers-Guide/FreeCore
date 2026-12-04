// Merging several shots of the same scene (pure maths, no DOM):
//  - HDR exposure fusion (Mertens, Kautz & Van Reeth): per-pixel weights from
//    contrast, saturation and well-exposedness, blended across a Laplacian
//    pyramid so there are no halos or seams. No tone mapping needed.
//  - Focus stacking: the same pyramid blend with weights from local sharpness.
//  - Long exposure (mean), light trails (lighten / max), and median (removes
//    people walking through) from a burst.
//  - Alignment: median-threshold bitmaps (Ward) searched coarse-to-fine, so
//    hand-held brackets line up even though their brightness differs.
// Images are { data: Uint8ClampedArray RGBA, width, height }.

const clampN = (v, a, b) => (v < a ? a : v > b ? b : v);

/* --------------------------------------------------------------- planes */

export function toPlanes(img) {
  const n = img.width * img.height, d = img.data;
  const r = new Float32Array(n), g = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0, j = 0; j < n; i += 4, j++) { r[j] = d[i] / 255; g[j] = d[i + 1] / 255; b[j] = d[i + 2] / 255; }
  return [r, g, b];
}
export function fromPlanes(planes, w, h) {
  const n = w * h, out = new Uint8ClampedArray(n * 4);
  for (let j = 0, i = 0; j < n; j++, i += 4) { out[i] = planes[0][j] * 255 + 0.5; out[i + 1] = planes[1][j] * 255 + 0.5; out[i + 2] = planes[2][j] * 255 + 0.5; out[i + 3] = 255; }
  return { data: out, width: w, height: h };
}
export function greyOf(img) {
  const n = img.width * img.height, d = img.data, g = new Float32Array(n);
  for (let i = 0, j = 0; j < n; i += 4, j++) g[j] = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
  return g;
}

/* -------------------------------------------------------------- pyramid */

const K = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16];
function blur5(p, w, h) {
  const t = new Float32Array(p.length), o = new Float32Array(p.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0; for (let k = -2; k <= 2; k++) s += p[y * w + clampN(x + k, 0, w - 1)] * K[k + 2];
    t[y * w + x] = s;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0; for (let k = -2; k <= 2; k++) s += t[clampN(y + k, 0, h - 1) * w + x] * K[k + 2];
    o[y * w + x] = s;
  }
  return o;
}
export function down(p, w, h) {
  const b = blur5(p, w, h), W = Math.ceil(w / 2), H = Math.ceil(h / 2), o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[y * W + x] = b[Math.min(h - 1, y * 2) * w + Math.min(w - 1, x * 2)];
  return { p: o, w: W, h: H };
}
// Bilinear expand to W×H (any expand works for exact reconstruction as long as both directions use it).
export function up(p, w, h, W, H) {
  const o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const fy = clampN(y / 2, 0, h - 1), y0 = Math.floor(fy), y1 = Math.min(h - 1, y0 + 1), v = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = clampN(x / 2, 0, w - 1), x0 = Math.floor(fx), x1 = Math.min(w - 1, x0 + 1), u = fx - x0;
      o[y * W + x] = (p[y0 * w + x0] * (1 - u) + p[y0 * w + x1] * u) * (1 - v) + (p[y1 * w + x0] * (1 - u) + p[y1 * w + x1] * u) * v;
    }
  }
  return o;
}
export const levelsFor = (w, h, max = 9) => Math.max(1, Math.min(max, Math.floor(Math.log2(Math.min(w, h) / 8)) + 1));
export function gaussianPyramid(p, w, h, levels) {
  const out = [{ p, w, h }];
  for (let l = 1; l < levels; l++) { const prev = out[l - 1]; out.push(down(prev.p, prev.w, prev.h)); }
  return out;
}
export function laplacianPyramid(p, w, h, levels) {
  const G = gaussianPyramid(p, w, h, levels), L = [];
  for (let l = 0; l < levels - 1; l++) {
    const e = up(G[l + 1].p, G[l + 1].w, G[l + 1].h, G[l].w, G[l].h), d = new Float32Array(e.length);
    for (let i = 0; i < d.length; i++) d[i] = G[l].p[i] - e[i];
    L.push({ p: d, w: G[l].w, h: G[l].h });
  }
  L.push(G[levels - 1]);
  return L;
}
export function collapse(L) {
  let cur = L[L.length - 1];
  for (let l = L.length - 2; l >= 0; l--) {
    const e = up(cur.p, cur.w, cur.h, L[l].w, L[l].h);
    for (let i = 0; i < e.length; i++) e[i] += L[l].p[i];
    cur = { p: e, w: L[l].w, h: L[l].h };
  }
  return cur.p;
}

/* -------------------------------------------------------------- weights */

function laplaceAbs(g, w, h) {
  const o = new Float32Array(g.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const c = g[i] * 4 - g[y * w + Math.max(0, x - 1)] - g[y * w + Math.min(w - 1, x + 1)] - g[Math.max(0, y - 1) * w + x] - g[Math.min(h - 1, y + 1) * w + x];
    o[i] = Math.abs(c);
  }
  return o;
}
// Mertens weights for one image: contrast^wc × saturation^ws × well-exposedness^we.
export function fusionWeights(img, { wc = 1, ws = 1, we = 1, sigma = 0.2 } = {}) {
  const { width: w, height: h } = img;
  const [r, g, b] = toPlanes(img);
  const grey = new Float32Array(w * h);
  for (let i = 0; i < grey.length; i++) grey[i] = 0.299 * r[i] + 0.587 * g[i] + 0.114 * b[i];
  const C = laplaceAbs(grey, w, h), W = new Float32Array(w * h), s2 = 2 * sigma * sigma;
  for (let i = 0; i < W.length; i++) {
    const m = (r[i] + g[i] + b[i]) / 3;
    const S = Math.sqrt(((r[i] - m) ** 2 + (g[i] - m) ** 2 + (b[i] - m) ** 2) / 3);
    const E = Math.exp(-((r[i] - 0.5) ** 2) / s2) * Math.exp(-((g[i] - 0.5) ** 2) / s2) * Math.exp(-((b[i] - 0.5) ** 2) / s2);
    W[i] = Math.pow(C[i] + 1e-3, wc) * Math.pow(S + 1e-3, ws) * Math.pow(E + 1e-6, we) + 1e-12;
  }
  return W;
}
// Sharpness weights for focus stacking: blurred |Laplacian|, sharpened by a power so the sharpest frame wins.
export function focusWeights(img, power = 4) {
  const { width: w, height: h } = img;
  let c = laplaceAbs(greyOf(img), w, h);
  c = blur5(blur5(c, w, h), w, h);
  for (let i = 0; i < c.length; i++) c[i] = Math.pow(c[i] + 1e-4, power) + 1e-20;
  return c;
}
export function normalizeWeights(list) {
  const n = list[0].length;
  for (let i = 0; i < n; i++) { let s = 0; for (const W of list) s += W[i]; for (const W of list) W[i] /= s; }
  return list;
}

// Blends images with per-pixel weights across a Laplacian pyramid.
export function pyramidBlend(imgs, weights, { levels } = {}) {
  const { width: w, height: h } = imgs[0];
  const L = levels || levelsFor(w, h);
  normalizeWeights(weights);
  const out = [];
  const Wp = weights.map((W) => gaussianPyramid(W, w, h, L));
  const planes = imgs.map(toPlanes);
  for (let c = 0; c < 3; c++) {
    let acc = null;
    for (let k = 0; k < imgs.length; k++) {
      const lp = laplacianPyramid(planes[k][c], w, h, L);
      if (!acc) acc = lp.map((x) => ({ p: new Float32Array(x.p.length), w: x.w, h: x.h }));
      for (let l = 0; l < L; l++) { const a = acc[l].p, s = lp[l].p, wt = Wp[k][l].p; for (let i = 0; i < a.length; i++) a[i] += s[i] * wt[i]; }
    }
    const res = collapse(acc);
    for (let i = 0; i < res.length; i++) res[i] = clampN(res[i], 0, 1);
    out.push(res);
  }
  return fromPlanes(out, w, h);
}

export function fuseExposures(imgs, opts = {}) {
  if (imgs.length === 1) return imgs[0];
  return pyramidBlend(imgs, imgs.map((im) => fusionWeights(im, opts)), opts);
}
export function focusStack(imgs, { power = 4, ...opts } = {}) {
  if (imgs.length === 1) return imgs[0];
  return pyramidBlend(imgs, imgs.map((im) => focusWeights(im, power)), opts);
}
// mean = long exposure, max = light trails, median = remove moving things.
export function stackFrames(imgs, mode = "mean") {
  const { width: w, height: h } = imgs[0], n = w * h * 4, out = new Uint8ClampedArray(n), N = imgs.length;
  const tmp = new Float32Array(N);
  for (let i = 0; i < n; i++) {
    if ((i & 3) === 3) { out[i] = 255; continue; }
    if (mode === "max") { let m = 0; for (const im of imgs) if (im.data[i] > m) m = im.data[i]; out[i] = m; }
    else if (mode === "min") { let m = 255; for (const im of imgs) if (im.data[i] < m) m = im.data[i]; out[i] = m; }
    else if (mode === "median") { for (let k = 0; k < N; k++) tmp[k] = imgs[k].data[i]; tmp.sort(); out[i] = N % 2 ? tmp[(N - 1) >> 1] : (tmp[N / 2 - 1] + tmp[N / 2]) / 2; }
    else { let s = 0; for (const im of imgs) s += im.data[i]; out[i] = s / N + 0.5; }
  }
  return { data: out, width: w, height: h };
}

/* ------------------------------------------------------------ alignment */

// Median threshold bitmap + exclusion mask (pixels too close to the median are ignored).
export function mtb(g, tol = 4 / 255) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < g.length; i++) hist[Math.min(255, (g[i] * 255) | 0)]++;
  let acc = 0, med = 0; for (; med < 255; med++) { acc += hist[med]; if (acc >= g.length / 2) break; }
  const m = med / 255, bits = new Uint8Array(g.length), mask = new Uint8Array(g.length);
  for (let i = 0; i < g.length; i++) { bits[i] = g[i] > m ? 1 : 0; mask[i] = Math.abs(g[i] - m) > tol ? 1 : 0; }
  return { bits, mask };
}
// Mismatch rate over the overlapping, confidently-thresholded pixels. A raw
// count would favour big shifts (less overlap = fewer mismatches).
function mtbCost(A, B, w, h, dx, dy) {
  let c = 0, n = 0;
  for (let y = Math.max(0, dy); y < Math.min(h, h + dy); y++) for (let x = Math.max(0, dx); x < Math.min(w, w + dx); x++) {
    const i = y * w + x, j = (y - dy) * w + (x - dx);
    if (A.mask[i] && B.mask[j]) { n++; if (A.bits[i] !== B.bits[j]) c++; }
  }
  return n < 16 ? Infinity : c / n;
}
// Translation (dx, dy) that moves grey image `g` onto `ref` (both w×h, 0..1).
export function alignOffset(ref, g, w, h, maxShift = 32) {
  // coarsest level stays at least ~16 px on its short side, or the bitmaps are just noise
  const fit = Math.max(1, Math.floor(Math.log2(Math.max(1, Math.min(w, h) / 16))) + 1);
  const levels = Math.max(1, Math.min(6, fit, Math.ceil(Math.log2(Math.max(2, maxShift)))));
  const pr = gaussianPyramid(ref, w, h, levels), pg = gaussianPyramid(g, w, h, levels);
  let dx = 0, dy = 0;
  for (let l = levels - 1; l >= 0; l--) {
    dx *= 2; dy *= 2;
    const A = mtb(pr[l].p), B = mtb(pg[l].p), W = pr[l].w, H = pr[l].h;
    let best = [dx, dy], bc = Infinity;
    const R = l === levels - 1 ? 2 : 1;
    for (let oy = -R; oy <= R; oy++) for (let ox = -R; ox <= R; ox++) {
      const c = mtbCost(A, B, W, H, dx + ox, dy + oy) + 1e-6 * (Math.abs(dx + ox) + Math.abs(dy + oy)); // ties → smaller shift
      if (c < bc) { bc = c; best = [dx + ox, dy + oy]; }
    }
    [dx, dy] = best;
  }
  const lim = Math.round(maxShift);
  return [Math.max(-lim, Math.min(lim, dx)), Math.max(-lim, Math.min(lim, dy))];
}
// Shifts an RGBA image by whole pixels (edges repeat).
export function shiftImage(img, dx, dy) {
  if (!dx && !dy) return img;
  const { width: w, height: h, data: d } = img, out = new Uint8ClampedArray(d.length);
  for (let y = 0; y < h; y++) {
    const sy = clampN(y - dy, 0, h - 1);
    for (let x = 0; x < w; x++) {
      const sx = clampN(x - dx, 0, w - 1), i = (y * w + x) * 4, j = (sy * w + sx) * 4;
      out[i] = d[j]; out[i + 1] = d[j + 1]; out[i + 2] = d[j + 2]; out[i + 3] = d[j + 3];
    }
  }
  return { data: out, width: w, height: h };
}
// Bracket order guess: average brightness of each image (darkest first).
export const meanBrightness = (img) => { const g = greyOf(img); let s = 0; for (let i = 0; i < g.length; i++) s += g[i]; return s / g.length; };
