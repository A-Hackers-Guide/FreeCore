// On-device photo analysis, all pure math on small ImageData-like images
// ({ data, width, height }): perceptual hashes for duplicate / near-duplicate
// finding, a blur measure, dominant colours for colour search, document /
// receipt heuristics and an edge-based horizon estimate for auto-straighten.
// No face recognition, nothing leaves the device.

export const ANALYSIS_VERSION = 1;

export function toGray(img) {
  const { data: d, width: w, height: h } = img;
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  return g;
}
// Area-average resize of a grey image.
export function resizeGray(g, w, h, tw, th) {
  const out = new Float32Array(tw * th);
  for (let y = 0; y < th; y++) {
    const y0 = (y * h) / th, y1 = ((y + 1) * h) / th;
    for (let x = 0; x < tw; x++) {
      const x0 = (x * w) / tw, x1 = ((x + 1) * w) / tw;
      let s = 0, n = 0;
      for (let yy = Math.floor(y0); yy < Math.max(Math.floor(y0) + 1, Math.ceil(y1)); yy++) {
        for (let xx = Math.floor(x0); xx < Math.max(Math.floor(x0) + 1, Math.ceil(x1)); xx++) { s += g[Math.min(h - 1, yy) * w + Math.min(w - 1, xx)]; n++; }
      }
      out[y * tw + x] = s / n;
    }
  }
  return out;
}

/* --------------------------------------------------------- perceptual hash */

// dHash: 9×8 grey thumbnail, one bit per "is this pixel brighter than its right neighbour".
// 64 bits as 16 hex chars. Robust to resizing, recompression and small edits.
export function dHash(img) {
  const g = resizeGray(toGray(img), img.width, img.height, 9, 8);
  let hi = 0, lo = 0;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const bit = g[y * 9 + x] > g[y * 9 + x + 1] ? 1 : 0;
    const k = y * 8 + x;
    if (k < 32) hi = (hi << 1) | bit; else lo = (lo << 1) | bit;
  }
  return (hi >>> 0).toString(16).padStart(8, "0") + (lo >>> 0).toString(16).padStart(8, "0");
}
const pop = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
export function hamming(a, b) {
  if (!a || !b || a.length !== 16 || b.length !== 16) return 64;
  return pop((parseInt(a.slice(0, 8), 16) ^ parseInt(b.slice(0, 8), 16)) >>> 0) + pop((parseInt(a.slice(8), 16) ^ parseInt(b.slice(8), 16)) >>> 0);
}

// Groups entries [{ id, hash, ... }] whose hashes are within maxDist bits (union-find).
// Returns arrays of ≥2 entries, biggest groups first.
// `same(a, b)` (optional) must also agree, e.g. similar colours, so that two
// different photos with the same light/dark layout aren't paired.
export function groupSimilar(entries, maxDist = 6, same = null) {
  const list = entries.filter((e) => e && e.hash && e.hash.length === 16);
  const n = list.length;
  const hi = new Uint32Array(n), lo = new Uint32Array(n);
  list.forEach((e, i) => { hi[i] = parseInt(e.hash.slice(0, 8), 16) >>> 0; lo[i] = parseInt(e.hash.slice(8), 16) >>> 0; });
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const tryPair = (i, j) => {
    if (pop((hi[i] ^ hi[j]) >>> 0) + pop((lo[i] ^ lo[j]) >>> 0) <= maxDist && (!same || same(list[i], list[j]))) { const a = find(i), b = find(j); if (a !== b) parent[b] = a; }
  };
  if (n < 1200 || maxDist > 15) {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) tryPair(i, j);
  } else {
    // Big libraries: pigeonhole (multi-index hashing). Split the 64 bits into
    // maxDist + 1 chunks; two hashes within maxDist bits must agree exactly on
    // at least one chunk, so only pairs sharing a chunk bucket are compared
    // (each pair once: in the first chunk they share). Same result as
    // comparing every pair, with far fewer comparisons.
    const parts = maxDist + 1;
    const bounds = Array.from({ length: parts + 1 }, (_, k) => Math.round((k * 64) / parts));
    const bitAt = (i, bit) => (bit < 32 ? (hi[i] >>> (31 - bit)) & 1 : (lo[i] >>> (63 - bit)) & 1);
    const keys = bounds.slice(0, parts).map((a, p) => {
      const out = new Array(n);
      for (let i = 0; i < n; i++) { let v = ""; for (let bit = a; bit < bounds[p + 1]; bit++) v += bitAt(i, bit); out[i] = v; }
      return out;
    });
    for (let p = 0; p < parts; p++) {
      const buckets = new Map();
      for (let i = 0; i < n; i++) { const k = keys[p][i]; let b = buckets.get(k); if (!b) buckets.set(k, (b = [])); b.push(i); }
      for (const b of buckets.values()) for (let x = 0; x < b.length; x++) for (let y = x + 1; y < b.length; y++) {
        const i = b[x], j = b[y];
        let earlier = false;
        for (let q = 0; q < p && !earlier; q++) earlier = keys[q][i] === keys[q][j];
        if (!earlier) tryPair(i, j);
      }
    }
  }
  const groups = new Map();
  for (let i = 0; i < n; i++) { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(list[i]); }
  return [...groups.values()].filter((g) => g.length > 1).sort((a, b) => b.length - a.length);
}

// Which photo of a group to keep: favourite/picked/rated first, then sharper, bigger, edited, older import.
// Do two analyses have a similar colour make-up? (share a main colour, close brightness)
export function similarColours(a, b) {
  if (!a || !b || !a.c || !b.c) return true;
  if (a.l != null && b.l != null && Math.abs(a.l - b.l) > 0.18) return false;
  const top = (an) => an.c.slice(0, 2).filter(([, s]) => s >= 0.15).map(([k]) => k);
  const ta = top(a), tb = top(b);
  if (!ta.length || !tb.length) return true;
  return ta.some((k) => tb.includes(k));
}
export function bestOf(group) {
  const score = (it) => (it.fav ? 1e6 : 0) + (it.flag === "pick" ? 5e5 : 0) + (it.rating || 0) * 1e5 + (it.edited ? 5e4 : 0) +
    Math.min(4e4, ((it.an && it.an.s) || 0) * 200) + Math.min(3e4, ((it.w || 0) * (it.h || 0)) / 1e3) + (it.flag === "reject" ? -1e6 : 0);
  return group.slice().sort((a, b) => score(b) - score(a))[0];
}

/* ---------------------------------------------------------------- blur */

// Sharpness = 99.5th percentile of |Laplacian| (grey, 0..255), measured on a
// fixed-size (≈256 px) image. Flat images aren't called blurry: `detail` is
// the share of pixels with a noticeable gradient.
export function sharpness(img) {
  const { width: w, height: h } = img;
  const g = toGray(img);
  const hist = new Uint32Array(256);
  let edges = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const lap = Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]);
    hist[Math.min(255, lap | 0)]++;
    const gx = g[i + 1] - g[i - 1], gy = g[i + w] - g[i - w];
    if (gx * gx + gy * gy > 400) edges++;
    n++;
  }
  if (!n) return { sharp: 0, detail: 0 };
  let acc = 0, p = 0;
  const cut = n * 0.995;
  for (let k = 0; k < 256; k++) { acc += hist[k]; if (acc >= cut) { p = k; break; } }
  return { sharp: p, detail: edges / n };
}
export const isBlurry = (an) => !!an && an.d > 0.004 && an.s < 14;

/* -------------------------------------------------------------- colours */

export const COLOURS = [
  { id: "red", label: "Red", css: "#e5484d" }, { id: "orange", label: "Orange", css: "#f08c2e" }, { id: "yellow", label: "Yellow", css: "#e8c22d" },
  { id: "green", label: "Green", css: "#3fae4f" }, { id: "teal", label: "Teal", css: "#2bb6c4" }, { id: "blue", label: "Blue", css: "#3a6ff0" },
  { id: "purple", label: "Purple", css: "#8b5cf6" }, { id: "pink", label: "Pink", css: "#e85aad" }, { id: "brown", label: "Brown", css: "#8a5a35" },
  { id: "white", label: "White", css: "#f4f4f4" }, { id: "grey", label: "Grey", css: "#8e8e93" }, { id: "black", label: "Black", css: "#111111" },
];
export function colourName(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 510, d = (max - min) / 255;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1) || 1);
  if (l < 0.12) return "black";
  if (s < 0.16 || d < 0.08) return l > 0.82 ? "white" : l < 0.22 ? "black" : "grey";
  let hdeg;
  if (max === r) hdeg = ((g - b) / (max - min)) * 60; else if (max === g) hdeg = ((b - r) / (max - min) + 2) * 60; else hdeg = ((r - g) / (max - min) + 4) * 60;
  if (hdeg < 0) hdeg += 360;
  if (hdeg < 15 || hdeg >= 340) return l < 0.35 && s < 0.6 ? "brown" : "red";
  if (hdeg < 42) return l < 0.45 ? "brown" : "orange";
  if (hdeg < 68) return l < 0.3 ? "brown" : "yellow";
  if (hdeg < 160) return "green";
  if (hdeg < 195) return "teal";
  if (hdeg < 255) return "blue";
  if (hdeg < 290) return "purple";
  return "pink";
}
// Share of each colour name (sampling), sorted; also brightness / saturation / near-white share.
export function colourStats(img) {
  const { data: d } = img;
  const counts = {};
  let n = 0, lum = 0, sat = 0, white = 0;
  const step = Math.max(1, Math.floor(d.length / 4 / 6000)) * 4;
  for (let i = 0; i < d.length; i += step) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const name = colourName(r, g, b);
    counts[name] = (counts[name] || 0) + 1;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    lum += (mx + mn) / 510; sat += mx ? (mx - mn) / mx : 0;
    if (mn > 185 && mx - mn < 40) white++;
    n++;
  }
  const top = Object.entries(counts).map(([k, v]) => [k, Math.round((v / n) * 100) / 100]).sort((a, b) => b[1] - a[1]).slice(0, 4);
  return { top, lum: lum / n, sat: sat / n, white: white / n };
}
// "Photos that are mostly X": the colour's share, with greys/white/black needing more.
export function colourScore(an, colour) {
  if (!an || !an.c) return 0;
  const e = an.c.find(([k]) => k === colour);
  return e ? e[1] : 0;
}

/* ----------------------------------------------- documents and receipts */

// Heuristic kind from colour stats + edge detail + shape: "receipt", "document" or "".
export function docKind({ white, sat, detail, w, h }) {
  if (!w || !h) return "";
  const tall = Math.max(w, h) / Math.min(w, h);
  if (white > 0.45 && sat < 0.18 && detail > 0.03) return tall > 2.1 ? "receipt" : "document";
  if (white > 0.6 && sat < 0.12 && detail > 0.015) return "document";
  return "";
}

/* -------------------------------------------------------------- horizon */

// Edge-orientation histogram (Sobel). Returns the straighten angle (degrees,
// what to rotate by) that makes the dominant near-horizontal / near-vertical
// lines level, within ±maxDeg, with a confidence 0..1.
// Separable box blur (two passes ≈ gaussian) on a grey plane.
function smoothGray(g, w, h, r) {
  let a = Float32Array.from(g), b = new Float32Array(g.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += a[y * w + xx]; n++; } } b[y * w + x] = s / n; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += b[yy * w + x]; n++; } } a[y * w + x] = s / n; }
  }
  return a;
}
export function estimateHorizon(img, maxDeg = 15) {
  const { width: w, height: h } = img;
  // smooth first: on hard, aliased edges every local gradient looks exactly level,
  // a little blur lets the staircase average out to its true angle
  const g = smoothGray(toGray(img), w, h, 2);
  const bins = new Float32Array(Math.round(maxDeg * 8) + 1); // 0.25° bins over [-maxDeg, maxDeg]
  const half = (bins.length - 1) / 2;
  let total = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = (g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1]) - (g[i - w - 1] + 2 * g[i - 1] + g[i + w - 1]);
    const gy = (g[i + w - 1] + 2 * g[i + w] + g[i + w + 1]) - (g[i - w - 1] + 2 * g[i - w] + g[i - w + 1]);
    const m = gx * gx + gy * gy;
    if (m < 3600) continue;
    let phi = (Math.atan2(gy, gx) * 180) / Math.PI + 90;     // line direction
    phi = ((phi + 90) % 180 + 180) % 180 - 90;               // (-90, 90]
    const dev = Math.abs(phi) <= 45 ? phi : phi - 90 * Math.sign(phi);
    if (Math.abs(dev) > maxDeg) continue;
    const k = Math.round(dev * 4 + half);
    const wgt = Math.sqrt(m);
    bins[k] += wgt; total += wgt;
  }
  if (!total) return { angle: 0, confidence: 0 };
  // smooth a little, find the peak
  let best = -1, bi = half;
  for (let k = 0; k < bins.length; k++) {
    const s = (bins[k - 1] || 0) * 0.5 + bins[k] + (bins[k + 1] || 0) * 0.5;
    if (s > best) { best = s; bi = k; }
  }
  const dev = (bi - half) / 4;
  const confidence = Math.min(1, (best / total) * 6);
  return { angle: Math.round(-dev * 4) / 4 || 0, confidence };
}

// Everything the library stores per photo (`item.an`), from a ≈256 px image.
export function analyzeImage(img, { w = img.width, h = img.height } = {}) {
  const { sharp, detail } = sharpness(img);
  const cs = colourStats(img);
  return { v: ANALYSIS_VERSION, h: dHash(img), s: sharp, d: Math.round(detail * 1000) / 1000, c: cs.top, l: Math.round(cs.lum * 100) / 100, k: docKind({ white: cs.white, sat: cs.sat, detail, w, h }) };
}
