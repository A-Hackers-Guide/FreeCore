// Bridgewise — island-bridge puzzle logic. Pure: no DOM, importable from node.
// A puzzle: { n, islands: [{ x, y, need }], sol: [count per edge] }.
// Edges are the line-of-sight pairs between islands (computed by edgesOf), in a fixed order.
// Rules: each island's bridges add up to its number, at most 2 bridges per pair,
// bridges never cross, and every island is connected.

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

// Line-of-sight neighbour pairs. Each edge: { a, b, h (horizontal), cells: [[x,y]...] interior cells }.
export function edgesOf(puz) {
  const { n, islands } = puz;
  const at = new Map(islands.map((s, i) => [s.y * n + s.x, i]));
  const edges = [];
  islands.forEach((s, a) => {
    for (const [dx, dy] of DIRS.slice(0, 2)) {
      const cells = [];
      let x = s.x + dx, y = s.y + dy;
      while (x < n && y < n) {
        const b = at.get(y * n + x);
        if (b != null) { edges.push({ a, b, h: dy === 0, cells }); break; }
        cells.push([x, y]); x += dx; y += dy;
      }
    }
  });
  return edges;
}

// For each edge, the indices of edges it would cross.
export function crossingsOf(edges) {
  const cellMap = new Map();
  edges.forEach((e, i) => { for (const [x, y] of e.cells) { const k = x + "," + y; if (!cellMap.has(k)) cellMap.set(k, []); cellMap.get(k).push(i); } });
  const cross = edges.map(() => new Set());
  for (const list of cellMap.values()) for (const i of list) for (const j of list) if (i !== j && edges[i].h !== edges[j].h) cross[i].add(j);
  return cross.map((s) => [...s]);
}

export const crosses = (e1, e2) => e1.h !== e2.h && e1.cells.some(([x, y]) => e2.cells.some(([u, v]) => u === x && v === y));

// Neighbour of island i in direction dir ("up"/"down"/"left"/"right"): { edge, other } or null.
export function neighbourIn(edges, i, dir) {
  for (let k = 0; k < edges.length; k++) {
    const e = edges[k];
    if (e.a !== i && e.b !== i) continue;
    const forward = e.a === i; // a is always left / top of b
    if (e.h && ((dir === "right" && forward) || (dir === "left" && !forward))) return { edge: k, other: forward ? e.b : e.a };
    if (!e.h && ((dir === "down" && forward) || (dir === "up" && !forward))) return { edge: k, other: forward ? e.b : e.a };
  }
  return null;
}

export function degrees(puz, edges, counts) {
  const d = puz.islands.map(() => 0);
  edges.forEach((e, k) => { d[e.a] += counts[k] || 0; d[e.b] += counts[k] || 0; });
  return d;
}

export function connected(nIslands, edges, counts) {
  if (nIslands <= 1) return true;
  const adj = Array.from({ length: nIslands }, () => []);
  edges.forEach((e, k) => { if (counts[k] > 0) { adj[e.a].push(e.b); adj[e.b].push(e.a); } });
  const seen = new Set([0]), st = [0];
  while (st.length) { const v = st.pop(); for (const w of adj[v]) if (!seen.has(w)) { seen.add(w); st.push(w); } }
  return seen.size === nIslands;
}

// Full check: { ok, counts ok?, crossing pairs, connected }.
export function check(puz, counts, edges = edgesOf(puz)) {
  const deg = degrees(puz, edges, counts);
  const countsOk = puz.islands.every((s, i) => deg[i] === s.need);
  const crossList = [];
  const cr = crossingsOf(edges);
  cr.forEach((list, i) => { if (counts[i] > 0) for (const j of list) if (j > i && counts[j] > 0) crossList.push([i, j]); });
  const conn = connected(puz.islands.length, edges, counts);
  const maxOk = counts.every((c) => c >= 0 && c <= 2);
  return { ok: countsOk && !crossList.length && conn && maxOk, countsOk, crossings: crossList, connected: conn };
}

// Cycle a bridge 0 → 1 → 2 → 0. Returns the new count.
export const cycle = (c) => (c + 1) % 3;

/* --------------------------------------------------------------- solver */
// Counts solutions (stops at `limit`). Returns { count, solution }.
export function solve(puz, limit = 2, edges = edgesOf(puz)) {
  const N = puz.islands.length, need = puz.islands.map((s) => s.need);
  const cross = crossingsOf(edges);
  const inc = puz.islands.map(() => []);
  edges.forEach((e, k) => { inc[e.a].push(k); inc[e.b].push(k); });
  const lo0 = edges.map(() => 0), hi0 = edges.map((e) => Math.min(2, need[e.a], need[e.b]));
  // Two islands that would close themselves off can't take all their bridges from each other.
  if (N > 2) edges.forEach((e, k) => { if (need[e.a] === need[e.b] && need[e.a] <= 2) hi0[k] = Math.min(hi0[k], need[e.a] - 1); });
  let count = 0, solution = null, nodes = 0;

  function propagate(lo, hi) {
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < N; i++) {
        let sl = 0, sh = 0;
        for (const k of inc[i]) { sl += lo[k]; sh += hi[k]; }
        if (sl > need[i] || sh < need[i]) return false;
        for (const k of inc[i]) {
          const nh = Math.min(hi[k], need[i] - (sl - lo[k])), nl = Math.max(lo[k], need[i] - (sh - hi[k]));
          if (nl > nh) return false;
          if (nh !== hi[k] || nl !== lo[k]) { sl += nl - lo[k]; sh += nh - hi[k]; lo[k] = nl; hi[k] = nh; changed = true; }
        }
      }
      for (let k = 0; k < edges.length; k++) if (lo[k] > 0) for (const j of cross[k]) {
        if (lo[j] > 0) return false;
        if (hi[j] > 0) { hi[j] = 0; changed = true; }
      }
    }
    return connected(N, edges, hi);
  }
  function rec(lo, hi) {
    if (count >= limit || ++nodes > 400000) return;
    if (!propagate(lo, hi)) return;
    let pick = -1;
    for (let k = 0; k < edges.length; k++) if (lo[k] < hi[k]) { pick = k; break; }
    if (pick < 0) {
      if (connected(N, edges, lo)) { count++; if (!solution) solution = lo.slice(); }
      return;
    }
    for (let v = hi[pick]; v >= lo[pick]; v--) {
      const l2 = lo.slice(), h2 = hi.slice();
      l2[pick] = h2[pick] = v;
      rec(l2, h2);
      if (count >= limit) return;
    }
  }
  rec(lo0, hi0);
  return { count, solution, exhausted: nodes > 400000 };
}

/* ------------------------------------------------------------ generator */
export const ISLAND_TARGET = { 7: 11, 9: 17, 12: 30 };

function attempt(rng, n, target) {
  const grid = new Array(n * n).fill(0); // 0 empty, 1 island, 2 bridge path
  const islands = [];
  const bridges = []; // [a, b, count]
  const free = (x, y) => x >= 0 && y >= 0 && x < n && y < n && grid[y * n + x] === 0;
  const nearIsland = (x, y) => DIRS.some(([dx, dy]) => { const u = x + dx, v = y + dy; return u >= 0 && v >= 0 && u < n && v < n && grid[v * n + u] === 1; });
  const sx = 1 + rng.int(n - 2), sy = 1 + rng.int(n - 2);
  islands.push({ x: sx, y: sy }); grid[sy * n + sx] = 1;
  const maxLen = Math.max(3, Math.round(n * 0.45));
  for (let tries = 0; tries < 4000 && islands.length < target; tries++) {
    const a = rng.int(islands.length), [dx, dy] = DIRS[rng.int(4)], len = 2 + rng.int(maxLen - 1);
    const s = islands[a], tx = s.x + dx * len, ty = s.y + dy * len;
    if (!free(tx, ty) || nearIsland(tx, ty)) continue;
    let ok = true;
    for (let i = 1; i < len; i++) if (!free(s.x + dx * i, s.y + dy * i)) { ok = false; break; }
    if (!ok) continue;
    // an existing island must not already see past this spot with a bridge we would cut: path cells are marked, so fine
    for (let i = 1; i < len; i++) grid[(s.y + dy * i) * n + s.x + dx * i] = 2;
    grid[ty * n + tx] = 1;
    islands.push({ x: tx, y: ty });
    bridges.push([a, islands.length - 1, rng() < 0.38 ? 2 : 1]);
  }
  // Order islands by reading order so edge indices are stable.
  const order = islands.map((s, i) => i).sort((i, j) => islands[i].y - islands[j].y || islands[i].x - islands[j].x);
  const remap = new Map(order.map((old, nw) => [old, nw]));
  const sorted = order.map((i) => ({ x: islands[i].x, y: islands[i].y, need: 0 }));
  const puz = { n, islands: sorted, sol: [] };
  const edges = edgesOf(puz);
  const key = (a, b) => Math.min(a, b) + "-" + Math.max(a, b);
  const emap = new Map(edges.map((e, k) => [key(e.a, e.b), k]));
  const sol = edges.map(() => 0);
  for (const [a, b, c] of bridges) {
    const k = emap.get(key(remap.get(a), remap.get(b)));
    if (k == null) return null; // should not happen
    sol[k] = c;
  }
  // A few extra bridges make loops (more interesting deductions).
  const cr = crossingsOf(edges);
  edges.forEach((e, k) => {
    if (sol[k] === 0 && rng() < 0.22 && cr[k].every((j) => sol[j] === 0)) sol[k] = rng() < 0.25 ? 2 : 1;
  });
  const deg = degrees(puz, edges, sol);
  sorted.forEach((s, i) => { s.need = deg[i]; });
  puz.sol = sol;
  return puz;
}

// Generates a puzzle with (when possible) a unique solution.
export function generate(rng, n = 9) {
  const target = ISLAND_TARGET[n] || Math.round(n * n / 4.8);
  let best = null;
  for (let i = 0; i < 40; i++) {
    const p = attempt(rng, n, target);
    if (!p || p.islands.length < target * 0.8) continue;
    const r = solve(p, 2);
    if (r.count === 1) { p.sol = r.solution; p.unique = true; return p; }
    if (!best) best = p;
  }
  best = best || attempt(rng, n, target);
  best.unique = false;
  return best;
}
