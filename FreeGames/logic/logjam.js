// Log Jam (sliding-block escape) logic. Pure, no DOM; runs in the AI worker too.
// 6×6 river. Pieces: { x, y, len, h } (h = lying, slides left/right; else standing, slides up/down).
// Piece 0 is the raft: length 2, lying on row EXIT_ROW; it's free when its right end reaches the
// gap in the right bank (x === N - 2). A move { i, d } slides piece i by d cells (d ≠ 0).
export const N = 6, EXIT_ROW = 2;
export const RANGES = [[4, 8], [9, 15], [16, 60]];

export const clonePieces = (ps) => ps.map((p) => ({ x: p.x, y: p.y, len: p.len, h: !!p.h }));
export const cellsOf = (p) => Array.from({ length: p.len }, (_, k) => (p.h ? [p.x + k, p.y] : [p.x, p.y + k]));
export function occupancy(ps, skip = -1) {
  const g = new Int8Array(N * N).fill(-1);
  ps.forEach((p, i) => { if (i !== skip) for (const [x, y] of cellsOf(p)) g[y * N + x] = i; });
  return g;
}
export const isFree = (ps) => ps[0].x + ps[0].len === N;

// Validates a level (shape, bounds, no overlap, raft rules). Returns true/false.
export function validLevel(ps) {
  if (!Array.isArray(ps) || ps.length < 1 || ps.length > 16) return false;
  const g = new Int8Array(N * N);
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (!p || !Number.isInteger(p.x) || !Number.isInteger(p.y) || ![2, 3].includes(p.len)) return false;
    for (const [x, y] of cellsOf(p)) { if (x < 0 || y < 0 || x >= N || y >= N || g[y * N + x]) return false; g[y * N + x] = 1; }
  }
  return !!ps[0].h && ps[0].len === 2 && ps[0].y === EXIT_ROW;
}

// How far piece i can slide: { min, max } (negative = left/up).
export function slideRange(ps, i) {
  const g = occupancy(ps, i), p = ps[i];
  let min = 0, max = 0;
  if (p.h) {
    while (p.x + min - 1 >= 0 && g[p.y * N + p.x + min - 1] < 0) min--;
    while (p.x + p.len + max < N && g[p.y * N + p.x + p.len + max] < 0) max++;
  } else {
    while (p.y + min - 1 >= 0 && g[(p.y + min - 1) * N + p.x] < 0) min--;
    while (p.y + p.len + max < N && g[(p.y + p.len + max) * N + p.x] < 0) max++;
  }
  return { min, max };
}
export function canMove(ps, m) {
  if (!m || !ps[m.i] || !Number.isInteger(m.d) || m.d === 0) return false;
  const r = slideRange(ps, m.i);
  return m.d >= r.min && m.d <= r.max;
}
export function applyMove(ps, m) {
  const out = clonePieces(ps), p = out[m.i];
  if (p.h) p.x += m.d; else p.y += m.d;
  return out;
}
export function legalMoves(ps) {
  const out = [];
  for (let i = 0; i < ps.length; i++) { const r = slideRange(ps, i); for (let d = r.min; d <= r.max; d++) if (d) out.push({ i, d }); }
  return out;
}

/* ------------------------------------------------------------------ search */
// Fast search: a state is a number whose base-6 digits are each piece's moving coordinate.
function compile(ps) {
  const P = ps.length, pow = [], h = [], len = [], fix = [];
  for (let i = 0; i < P; i++) { pow.push(6 ** i); h.push(!!ps[i].h); len.push(ps[i].len); fix.push(ps[i].h ? ps[i].y : ps[i].x); }
  const keyOf = (pieces) => pieces.reduce((k, p, i) => k + (p.h ? p.x : p.y) * pow[i], 0);
  const pos = new Int8Array(P), grid = new Int8Array(N * N);
  const decode = (k) => { for (let i = 0; i < P; i++) { pos[i] = k % 6; k = (k - pos[i]) / 6; } };
  const fill = () => {
    grid.fill(-1);
    for (let i = 0; i < P; i++) for (let j = 0; j < len[i]; j++) grid[h[i] ? fix[i] * N + pos[i] + j : (pos[i] + j) * N + fix[i]] = i;
  };
  // calls fn(newKey, i, d) for every legal slide from key k
  const each = (k, fn) => {
    decode(k); fill();
    for (let i = 0; i < P; i++) {
      const p = pos[i];
      for (let d = -1; p + d >= 0 && grid[h[i] ? fix[i] * N + p + d : (p + d) * N + fix[i]] < 0; d--) fn(k + d * pow[i], i, d);
      for (let d = 1; p + len[i] - 1 + d < N && grid[h[i] ? fix[i] * N + p + len[i] - 1 + d : (p + len[i] - 1 + d) * N + fix[i]] < 0; d++) fn(k + d * pow[i], i, d);
    }
  };
  const free = (k) => k % 6 === N - 2;
  const toPieces = (k) => { decode(k); return ps.map((p, i) => (p.h ? { ...p, x: pos[i] } : { ...p, y: pos[i] })); };
  return { keyOf, each, free, toPieces };
}

// Fewest moves to free the raft: { par, path: [moves] } or null when stuck for good.
export function solve(ps, { maxStates = 300000 } = {}) {
  const C = compile(ps), start = C.keyOf(ps);
  if (C.free(start)) return { par: 0, path: [] };
  const prev = new Map([[start, null]]);
  let frontier = [start], found = -1;
  while (frontier.length && prev.size < maxStates && found < 0) {
    const next = [];
    for (const k of frontier) {
      C.each(k, (t, i, d) => { if (found >= 0 || prev.has(t)) return; prev.set(t, [k, i, d]); if (C.free(t)) found = t; else next.push(t); });
      if (found >= 0) break;
    }
    frontier = next;
  }
  if (found < 0) return null;
  const path = [];
  for (let cur = found; prev.get(cur); cur = prev.get(cur)[0]) { const [, i, d] = prev.get(cur); path.unshift({ i, d }); }
  return { par: path.length, path };
}

// Every state reachable from ps with its distance (moves) to the nearest free-raft state:
// { C, dist: Map key → distance } (states that can never free the raft are absent), or null
// when the reachable set is too big to finish.
function goalDistances(ps, maxStates = 30000) {
  const C = compile(ps), s0 = C.keyOf(ps);
  const seen = new Set([s0]), order = [s0];
  for (let q = 0; q < order.length; q++) {
    if (order.length > maxStates) return null;
    C.each(order[q], (t) => { if (!seen.has(t)) { seen.add(t); order.push(t); } });
  }
  const dist = new Map();
  let f = order.filter(C.free);
  for (const g of f) dist.set(g, 0);
  while (f.length) {
    const nx = [];
    for (const k of f) { const dk = dist.get(k); C.each(k, (t) => { if (!dist.has(t)) { dist.set(t, dk + 1); nx.push(t); } }); }
    f = nx;
  }
  return { C, dist };
}

function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Random layout: raft on the exit row, then logs dropped wherever they fit. A lying log on the
// exit row would block the gap for good, so logs on that row always stand.
function randomLayout(rng, count) {
  const ps = [{ x: Math.floor(rng() * 3), y: EXIT_ROW, len: 2, h: true }];
  let g = occupancy(ps);
  for (let tries = 0; tries < 300 && ps.length < count + 1; tries++) {
    const h = rng() < 0.5, len = rng() < 0.3 ? 3 : 2;
    const x = Math.floor(rng() * (h ? N - len + 1 : N)), y = Math.floor(rng() * (h ? N : N - len + 1));
    if (h && y === EXIT_ROW) continue;
    const p = { x, y, len, h };
    if (cellsOf(p).some(([cx, cy]) => g[cy * N + cx] >= 0)) continue;
    ps.push(p);
    g = occupancy(ps);
  }
  return ps;
}

// → { pieces, par } with par inside the difficulty's range (Hard: the deeper of two that reach it). Deterministic.
export function generate(seed, diff = 1) {
  const rng = rngOf(seed);
  const [lo, hi] = RANGES[diff] || RANGES[1];
  let best = null, hardFound = 0;
  for (let attempt = 0; attempt < 400; attempt++) {
    const ps = randomLayout(rng, 8 + Math.floor(rng() * 5) + (diff === 2 ? 1 : 0));
    const gd = goalDistances(ps);
    if (!gd || !gd.dist.size) continue;
    const { C, dist } = gd;
    let pick = null, pickD = -1;
    const keys = [...dist.keys()].sort((a, b) => a - b);
    for (const k of keys) {
      const d = dist.get(k);
      if (diff === 2 ? d > pickD : d >= lo && d <= hi && (pick == null || Math.abs(d - (lo + hi) / 2) < Math.abs(pickD - (lo + hi) / 2))) { pick = k; pickD = d; }
    }
    if (pick == null) continue;
    const level = C.toPieces(pick);
    if (diff !== 2 && pickD >= lo && pickD <= hi) return { pieces: clonePieces(level), par: pickD };
    if (!best || pickD > best.par) best = { pieces: clonePieces(level), par: pickD };
    // Hard: the deeper of the first two jams that reach the range (a single one was often only just 16)
    if (diff === 2 && pickD >= lo && ++hardFound >= 2) return best;
    if (diff !== 2 && attempt > 150 && best) break;
  }
  return best;
}

// Next optimal move from this position: { move, left } or null.
export function hint(ps) {
  const r = solve(ps);
  if (!r || !r.path.length) return null;
  return { move: r.path[0], left: r.par };
}

export const workerApi = {
  generate: (seed, diff) => generate(seed >>> 0, diff),
  hint: (pieces) => hint(clonePieces(pieces)),
};
