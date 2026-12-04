// Pitch Camp (tents & trees) logic. Pure, no DOM.
// Puzzle: { n, trees: [cell], rows: [count], cols: [count], sol: [cell] } (cell = r*n + c).
// Player marks: Uint8/Array of EMPTY / TENT / GRASS per cell (tree cells stay EMPTY).
// Rules: one tent orthogonally next to each tree with a one-to-one tree↔tent matching,
// tents never touch (not even diagonally), edge numbers count tents per row / column.
export const EMPTY = 0, TENT = 1, GRASS = 2;
export const SIZES = [6, 8, 10];
const TENTS = { 6: 7, 8: 12, 10: 19 };

export function nb4(n, i) {
  const r = (i / n) | 0, c = i % n, out = [];
  if (r > 0) out.push(i - n);
  if (c > 0) out.push(i - 1);
  if (c < n - 1) out.push(i + 1);
  if (r < n - 1) out.push(i + n);
  return out;
}
export function nb8(n, i) {
  const r = (i / n) | 0, c = i % n, out = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    const rr = r + dr, cc = c + dc;
    if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(rr * n + cc);
  }
  return out;
}

// Pairs of tents that touch (each pair once).
export function touchingPairs(n, tents) {
  const set = new Set(tents), out = [];
  for (const t of tents) for (const o of nb8(n, t)) if (o > t && set.has(o)) out.push([t, o]);
  return out;
}
export function lineCounts(n, tents) {
  const rows = new Array(n).fill(0), cols = new Array(n).fill(0);
  for (const t of tents) { rows[(t / n) | 0]++; cols[t % n]++; }
  return { rows, cols };
}
// Perfect one-to-one matching between trees and tents (each pair orthogonally adjacent)?
export function hasMatching(n, trees, tents) {
  if (trees.length !== tents.length) return false;
  const tentIdx = new Map(tents.map((t, k) => [t, k]));
  const adj = trees.map((tr) => nb4(n, tr).filter((x) => tentIdx.has(x)).map((x) => tentIdx.get(x)));
  const matchT = new Array(tents.length).fill(-1);
  const tryTree = (k, seen) => {
    for (const t of adj[k]) {
      if (seen[t]) continue;
      seen[t] = 1;
      if (matchT[t] < 0 || tryTree(matchT[t], seen)) { matchT[t] = k; return true; }
    }
    return false;
  };
  for (let k = 0; k < trees.length; k++) if (!tryTree(k, new Uint8Array(tents.length))) return false;
  return true;
}
// Full check of a candidate tent set against a puzzle.
export function validSolution(p, tents) {
  const treeSet = new Set(p.trees);
  if (tents.some((t) => treeSet.has(t) || t < 0 || t >= p.n * p.n)) return false;
  if (touchingPairs(p.n, tents).length) return false;
  const { rows, cols } = lineCounts(p.n, tents);
  for (let k = 0; k < p.n; k++) if (rows[k] !== p.rows[k] || cols[k] !== p.cols[k]) return false;
  return hasMatching(p.n, p.trees, tents);
}

// Counts solutions (up to `limit`). Row-major backtracking with row/column capacity pruning,
// no-touch, "every tree keeps a neighbouring tent" and a final matching check.
export function solve(p, { limit = 2, maxNodes = 3e6 } = {}) {
  const { n, rows, cols } = p, N = n * n;
  const tree = new Uint8Array(N); for (const t of p.trees) tree[t] = 1;
  const cand = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (!tree[i] && nb4(n, i).some((x) => tree[x])) cand[i] = 1;
  // candidates left in the row from column c on / in the column from row r on
  const remRow = new Int16Array(N + 1), remCol = new Int16Array(N + n);
  for (let r = 0; r < n; r++) { let s = 0; for (let c = n - 1; c >= 0; c--) { s += cand[r * n + c]; remRow[r * n + c] = s; } }
  for (let c = 0; c < n; c++) { let s = 0; for (let r = n - 1; r >= 0; r--) { s += cand[r * n + c]; remCol[r * n + c] = s; } }
  const closeAt = Array.from({ length: N + 1 }, () => []);
  for (const t of p.trees) closeAt[Math.max(...nb4(n, t)) + 1].push(t);
  const tent = new Uint8Array(N), ru = new Int16Array(n), cu = new Int16Array(n);
  let count = 0, nodes = 0, aborted = false, first = null;
  const placed = [];
  function rec(i) {
    if (count >= limit || aborted) return;
    if (++nodes > maxNodes) { aborted = true; return; }
    for (const t of closeAt[i]) if (!nb4(n, t).some((x) => tent[x])) return;
    if (i === N) {
      if (ru[n - 1] !== rows[n - 1]) return;
      for (let c = 0; c < n; c++) if (cu[c] !== cols[c]) return;
      if (!hasMatching(n, p.trees, placed)) return;
      count++;
      if (!first) first = placed.slice().sort((a, b) => a - b);
      return;
    }
    const r = (i / n) | 0, c = i % n;
    if (c === 0 && r > 0 && ru[r - 1] !== rows[r - 1]) return;
    if (remRow[i] < rows[r] - ru[r] || remCol[i] < cols[c] - cu[c]) return;
    if (cand[i] && ru[r] < rows[r] && cu[c] < cols[c]
      && !(c > 0 && tent[i - 1]) && !(r > 0 && (tent[i - n] || (c > 0 && tent[i - n - 1]) || (c < n - 1 && tent[i - n + 1])))) {
      tent[i] = 1; ru[r]++; cu[c]++; placed.push(i);
      rec(i + 1);
      tent[i] = 0; ru[r]--; cu[c]--; placed.pop();
    }
    rec(i + 1);
  }
  rec(0);
  return { count, solution: first, aborted };
}

// → puzzle with exactly one solution. Deterministic for a given rng.
export function generate(rng, n = 8, { maxAttempts = 4000 } = {}) {
  const N = n * n, target = TENTS[n] || Math.round(N * 0.19);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const tentSet = new Set();
    for (const i of shuffle([...Array(N).keys()])) {
      if (tentSet.size >= target) break;
      if (nb8(n, i).some((x) => tentSet.has(x))) continue;
      tentSet.add(i);
    }
    if (tentSet.size < target) continue;
    const tents = shuffle([...tentSet]);
    const treeSet = new Set();
    let ok = true;
    for (const t of tents) {
      const opts = nb4(n, t).filter((x) => !tentSet.has(x) && !treeSet.has(x));
      if (!opts.length) { ok = false; break; }
      treeSet.add(opts[Math.floor(rng() * opts.length)]);
    }
    if (!ok) continue;
    const sol = [...tentSet].sort((a, b) => a - b);
    const { rows, cols } = lineCounts(n, sol);
    const p = { n, trees: [...treeSet].sort((a, b) => a - b), rows, cols, sol };
    const r = solve(p, { limit: 2, maxNodes: 400000 });
    if (r.count === 1 && !r.aborted) return p;
  }
  throw new Error("pitchcamp: could not generate a unique puzzle");
}

/* ------------------------------------------------------------ player view */
export const tentsOf = (cells) => { const out = []; for (let i = 0; i < cells.length; i++) if (cells[i] === TENT) out.push(i); return out; };
export function isSolved(p, cells) {
  const t = tentsOf(cells);
  return t.length === p.sol.length && t.every((x, k) => x === p.sol[k]);
}
// Rule breaks visible to the player: touching tents, lines over their count, trees that can no
// longer get a tent (every neighbour is grass / tree / edge and none is a tent).
export function violations(p, cells) {
  const { n } = p, tents = tentsOf(cells), tree = new Set(p.trees);
  const touch = new Set();
  for (const [a, b] of touchingPairs(n, tents)) { touch.add(a); touch.add(b); }
  const { rows, cols } = lineCounts(n, tents);
  const overRows = [], overCols = [];
  for (let k = 0; k < n; k++) { if (rows[k] > p.rows[k]) overRows.push(k); if (cols[k] > p.cols[k]) overCols.push(k); }
  const lonely = [];
  for (const t of p.trees) {
    const nbs = nb4(n, t);
    if (nbs.some((x) => cells[x] === TENT)) continue;
    if (nbs.every((x) => tree.has(x) || cells[x] === GRASS)) lonely.push(t);
  }
  return { touch, overRows, overCols, lonely, rows, cols, any: touch.size > 0 || overRows.length > 0 || overCols.length > 0 || lonely.length > 0 };
}

// A helpful next step: { i, value, reason }. Fixes wrong marks first, then a square that simple
// logic rules out, then a tent forced by a line or a tree, then simply reveals a tent.
export function hint(p, cells) {
  const { n } = p, N = n * n, tree = new Set(p.trees), sol = new Set(p.sol);
  const R = (i) => ((i / n) | 0) + 1, C = (i) => (i % n) + 1;
  for (let i = 0; i < N; i++) {
    if (cells[i] === TENT && !sol.has(i)) return { i, value: EMPTY, reason: `The tent at row ${R(i)}, column ${C(i)} doesn't belong there.` };
    if (cells[i] === GRASS && sol.has(i)) return { i, value: EMPTY, reason: `Row ${R(i)}, column ${C(i)} needs a tent, not grass.` };
  }
  const tents = tentsOf(cells), { rows, cols } = lineCounts(n, tents);
  const near = new Set(); for (const t of tents) for (const x of nb8(n, t)) near.add(x);
  const why = (i) => {
    if (!nb4(n, i).some((x) => tree.has(x))) return "no tree is next to it";
    if (near.has(i)) return "it touches a tent";
    if (rows[(i / n) | 0] >= p.rows[(i / n) | 0]) return `row ${R(i)} already has all its tents`;
    if (cols[i % n] >= p.cols[i % n]) return `column ${C(i)} already has all its tents`;
    return null;
  };
  const open = (i) => !tree.has(i) && cells[i] === EMPTY;
  for (let i = 0; i < N; i++) if (open(i)) { const w = why(i); if (w) return { i, value: GRASS, reason: `Grass at row ${R(i)}, column ${C(i)}: ${w}.` }; }
  const possible = (i) => open(i) && !why(i);
  for (let k = 0; k < n; k++) {
    const rc = [], cc = [];
    for (let j = 0; j < n; j++) { if (possible(k * n + j)) rc.push(k * n + j); if (possible(j * n + k)) cc.push(j * n + k); }
    const needR = p.rows[k] - rows[k], needC = p.cols[k] - cols[k];
    if (needR > 0 && rc.length === needR) { const i = rc.find((x) => sol.has(x)); if (i != null) return { i, value: TENT, reason: `Row ${k + 1} needs ${needR} more tent${needR > 1 ? "s" : ""} and only ${needR} square${needR > 1 ? "s" : ""} can take one.` }; }
    if (needC > 0 && cc.length === needC) { const i = cc.find((x) => sol.has(x)); if (i != null) return { i, value: TENT, reason: `Column ${k + 1} needs ${needC} more tent${needC > 1 ? "s" : ""} and only ${needC} square${needC > 1 ? "s" : ""} can take one.` }; }
  }
  for (const t of p.trees) {
    if (nb4(n, t).some((x) => cells[x] === TENT)) continue;
    const opts = nb4(n, t).filter(possible);
    if (opts.length === 1 && sol.has(opts[0])) return { i: opts[0], value: TENT, reason: `The tree at row ${R(t)}, column ${C(t)} has only one free square next to it.` };
  }
  const miss = p.sol.find((i) => cells[i] !== TENT);
  if (miss != null) return { i: miss, value: TENT, reason: `A tent goes at row ${R(miss)}, column ${C(miss)}.` };
  return null;
}

// Defensive check of a saved puzzle.
export function validPuzzle(p) {
  if (!p || !SIZES.includes(p.n)) return false;
  const N = p.n * p.n;
  const okList = (a) => Array.isArray(a) && a.every((x) => Number.isInteger(x) && x >= 0 && x < N);
  if (!okList(p.trees) || !okList(p.sol) || p.trees.length !== p.sol.length) return false;
  if (!Array.isArray(p.rows) || !Array.isArray(p.cols) || p.rows.length !== p.n || p.cols.length !== p.n) return false;
  return validSolution(p, p.sol);
}
