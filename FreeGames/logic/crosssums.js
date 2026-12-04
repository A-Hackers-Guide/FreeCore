// Cross Sums — sum-cross number puzzles. Pure logic (no DOM): pattern + fill
// generation, a counting solver used to guarantee a unique solution, run
// helpers and win detection.
//
// Puzzle shape: { n, sol, across, down }
//   sol[i]    0 = clue (dark) cell, 1..9 = the digit of a white cell
//   across[i] sum of the white run to the right of dark cell i (0 = none)
//   down[i]   sum of the white run below dark cell i (0 = none)
// Row 0 and column 0 are always dark. Every white run is 2..9 cells long.

export const SIZES = [6, 8, 10];
const MAXRUN = { 6: 5, 8: 7, 10: 8 };
const DENSITY = { 6: 0.2, 8: 0.26, 10: 0.3 };

export const popcount = (m) => { let c = 0; while (m) { m &= m - 1; c++; } return c; };
export const maskDigits = (m) => { const o = []; for (let d = 1; d <= 9; d++) if (m & (1 << d)) o.push(d); return o; };

// COMBOS[len][sum] = bitmasks (bit d = digit d) of len distinct digits adding to sum.
export const COMBOS = (() => {
  const t = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => []));
  for (let m = 2; m < 1024; m += 2) {
    let s = 0; for (let d = 1; d <= 9; d++) if (m & (1 << d)) s += d;
    t[popcount(m)][s].push(m);
  }
  return t;
})();

// Runs of a pattern (white = sol[i] > 0, or a boolean array). Each run: { clue, dir, cells }.
export function runsOf(n, white) {
  const isW = (i) => !!white[i];
  const runs = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const i = r * n + c;
    if (isW(i)) continue;
    if (c + 1 < n && isW(i + 1)) { const cells = []; for (let k = c + 1; k < n && isW(r * n + k); k++) cells.push(r * n + k); runs.push({ clue: i, dir: "a", cells }); }
    if (r + 1 < n && isW(i + n)) { const cells = []; for (let k = r + 1; k < n && isW(k * n + c); k++) cells.push(k * n + c); runs.push({ clue: i, dir: "d", cells }); }
  }
  return runs;
}
// For every white cell: [acrossRunIndex, downRunIndex].
export function cellRuns(n, runs) {
  const a = new Array(n * n).fill(-1), d = new Array(n * n).fill(-1);
  runs.forEach((r, k) => r.cells.forEach((i) => { if (r.dir === "a") a[i] = k; else d[i] = k; }));
  return { a, d };
}
export function puzzleRuns(p) {
  const runs = runsOf(p.n, p.sol);
  for (const r of runs) r.sum = r.dir === "a" ? p.across[r.clue] : p.down[r.clue];
  return runs;
}

/* --------------------------------------------------------------- pattern */
// Start from an all-white interior and darken random mirror-symmetric pairs,
// keeping only steps that leave a valid pattern (no 1-cell runs, one connected area).
function patternOk(n, white) {
  const N = n * n; let first = -1, count = 0;
  for (let i = 0; i < N; i++) {
    if (!white[i]) continue;
    count++; if (first < 0) first = i;
    const r = Math.floor(i / n), c = i % n;
    if (!(white[i - 1] || (c + 1 < n && white[i + 1]))) return false;
    if (!(white[i - n] || (r + 1 < n && white[i + n]))) return false;
  }
  if (first < 0) return false;
  const seen = new Uint8Array(N), q = [first]; seen[first] = 1; let got = 1;
  while (q.length) {
    const i = q.pop(), c = i % n;
    for (const j of [c > 0 ? i - 1 : -1, c < n - 1 ? i + 1 : -1, i - n, i + n]) if (j >= 0 && j < N && white[j] && !seen[j]) { seen[j] = 1; got++; q.push(j); }
  }
  return got === count;
}
function makePattern(rng, n) {
  const N = n * n, white = new Array(N).fill(false);
  for (let r = 1; r < n; r++) for (let c = 1; c < n; c++) white[r * n + c] = true;
  const mirror = (i) => (n - Math.floor(i / n)) * n + (n - (i % n));
  const maxRun = MAXRUN[n] || 7, target = Math.round((n - 1) * (n - 1) * (1 - (DENSITY[n] || 0.25)));
  const countW = () => white.reduce((a, w) => a + (w ? 1 : 0), 0);
  for (let tries = 0; tries < 600; tries++) {
    const long = runsOf(n, white).filter((r) => r.cells.length > maxRun);
    if (!long.length && countW() <= target) break;
    let i;
    if (long.length) { const r = long[Math.floor(rng() * long.length)]; i = r.cells[1 + Math.floor(rng() * (r.cells.length - 2))]; }
    else { const w = []; for (let k = 0; k < N; k++) if (white[k]) w.push(k); i = w[Math.floor(rng() * w.length)]; }
    const j = mirror(i);
    white[i] = false; white[j] = false;
    if (!patternOk(n, white)) { white[i] = true; white[j] = true; }
  }
  if (runsOf(n, white).some((r) => r.cells.length < 2 || r.cells.length > maxRun)) return null;
  return white;
}

/* ------------------------------------------------------------------ fill */
function fill(rng, n, white, runs, cr) {
  const N = n * n, sol = new Array(N).fill(0);
  const order = []; for (let i = 0; i < N; i++) if (white[i]) order.push(i);
  let steps = 0;
  const used = (k) => { let m = 0; if (k < 0) return 0; for (const j of runs[k].cells) if (sol[j]) m |= 1 << sol[j]; return m; };
  function rec(pos) {
    if (pos === order.length) return true;
    if (++steps > 20000) return false;
    // most-constrained next cell
    let best = pos, bm = -1, bc = 99;
    for (let q = pos; q < order.length; q++) {
      const i = order[q], m = ~(used(cr.a[i]) | used(cr.d[i])) & 1022, c = popcount(m);
      if (c < bc) { bc = c; best = q; bm = m; if (c <= 1) break; }
    }
    if (!bc) return false;
    [order[pos], order[best]] = [order[best], order[pos]];
    const i = order[pos], ds = rng.shuffle(maskDigits(bm));
    for (const d of ds) { sol[i] = d; if (rec(pos + 1)) return true; }
    sol[i] = 0;
    [order[pos], order[best]] = [order[best], order[pos]];
    return false;
  }
  return rec(0) ? sol : null;
}

/* ---------------------------------------------------------------- solver */
// Counts solutions up to `limit` (default 2). Returns { count, sol, alt } (first two solutions).
export function solve(p, limit = 2, maxNodes = 200000) {
  const n = p.n, N = n * n, runs = puzzleRuns(p), cr = cellRuns(n, runs);
  const whites = []; for (let i = 0; i < N; i++) if (p.sol[i]) whites.push(i);
  const runCombos = runs.map((r) => COMBOS[r.cells.length]?.[r.sum] || []);
  const sols = []; let nodes = 0, aborted = false;
  const single = (m) => m && !(m & (m - 1));
  function propagate(dom) {
    let changed = true;
    while (changed) {
      changed = false;
      for (let k = 0; k < runs.length; k++) {
        const cells = runs[k].cells;
        let P = 0;
        for (const j of cells) if (single(dom[j])) { if (P & dom[j]) return false; P |= dom[j]; }
        let U = 0;
        for (const m of runCombos[k]) {
          if ((m & P) !== P) continue;
          const rest = m & ~P;
          let ok = true;
          for (const j of cells) if (!single(dom[j]) && !(dom[j] & rest)) { ok = false; break; }
          if (ok) U |= rest;
        }
        for (const j of cells) {
          if (single(dom[j])) continue;
          const nd = dom[j] & U;
          if (!nd) return false;
          if (nd !== dom[j]) { dom[j] = nd; changed = true; }
        }
      }
    }
    return true;
  }
  function rec(dom) {
    if (sols.length >= limit || aborted) return;
    if (++nodes > maxNodes) { aborted = true; return; }
    if (!propagate(dom)) return;
    let best = -1, bc = 99;
    for (const i of whites) { const c = popcount(dom[i]); if (c > 1 && c < bc) { bc = c; best = i; if (c === 2) break; } }
    if (best < 0) { sols.push(Array.from(dom, (m, i) => (p.sol[i] ? Math.log2(m) | 0 : 0))); return; }
    for (const d of maskDigits(dom[best])) {
      const nd = dom.slice(); nd[best] = 1 << d;
      rec(nd);
      if (sols.length >= limit || aborted) return;
    }
  }
  const dom = new Uint16Array(N);
  for (const i of whites) dom[i] = 1022;
  rec(dom);
  return { count: aborted ? -1 : sols.length, sol: sols[0] || null, alt: sols[1] || null, nodes };
}

/* ------------------------------------------------------------- generator */
// Pattern → random fill → while the clues allow a second solution, re-pick one
// digit where the two solutions differ (favouring digits that leave the fewest
// combinations in its runs) and check again.
function cluesFor(n, sol, runs) {
  const p = { n, sol, across: new Array(n * n).fill(0), down: new Array(n * n).fill(0) };
  for (const r of runs) { const s = r.cells.reduce((a, i) => a + sol[i], 0); if (r.dir === "a") p.across[r.clue] = s; else p.down[r.clue] = s; }
  return p;
}
export function generate(rng, n = 8) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const white = makePattern(rng, n);
    if (!white) continue;
    const runs = runsOf(n, white), cr = cellRuns(n, runs);
    let sol = fill(rng, n, white, runs, cr);
    if (!sol) continue;
    for (let iter = 0; iter < 250; iter++) {
      const p = cluesFor(n, sol, runs);
      const res = solve(p, 2, 6000);
      if (res.count === 1) return p;
      if (res.count < 0) break;
      const other = res.sol.some((v, i) => v !== sol[i]) ? res.sol : res.alt;
      const diff = []; for (let i = 0; i < n * n; i++) if (sol[i] && other[i] !== sol[i]) diff.push(i);
      const i = diff[Math.floor(rng() * diff.length)];
      const ra = runs[cr.a[i]], rd = runs[cr.d[i]];
      let usedM = 0; for (const j of ra.cells.concat(rd.cells)) if (j !== i) usedM |= 1 << sol[j];
      const sumA = ra.cells.reduce((a, j) => a + (j === i ? 0 : sol[j]), 0), sumD = rd.cells.reduce((a, j) => a + (j === i ? 0 : sol[j]), 0);
      let best = 0, bs = Infinity;
      for (let d = 1; d <= 9; d++) {
        if (d === sol[i] || usedM & (1 << d)) continue;
        const sc = COMBOS[ra.cells.length][sumA + d].length + COMBOS[rd.cells.length][sumD + d].length + rng() * 2.5;
        if (sc < bs) { bs = sc; best = d; }
      }
      if (best) sol[i] = best;
    }
  }
  throw new Error("cross sums generator failed");
}

/* --------------------------------------------------------------- helpers */
// Digit sets that fit a run given the digits already entered in it (no repeats, must contain them).
export function fitCombos(len, sum, placed) {
  let P = 0;
  for (const d of placed) if (d) { if (P & (1 << d)) return []; P |= 1 << d; }
  return (COMBOS[len]?.[sum] || []).filter((m) => (m & P) === P);
}
// Validity of a filled grid against the clues (any valid fill wins; the solution is unique anyway).
export function isSolved(p, grid) {
  for (let i = 0; i < p.n * p.n; i++) if (p.sol[i] && !(grid[i] >= 1 && grid[i] <= 9)) return false;
  for (const r of puzzleRuns(p)) {
    let m = 0, s = 0;
    for (const i of r.cells) { if (m & (1 << grid[i])) return false; m |= 1 << grid[i]; s += grid[i]; }
    if (s !== r.sum) return false;
  }
  return true;
}
// State of one run for display: "open" (not full), "good" (full and valid), "bad" (full and wrong, or repeat).
export function runState(r, grid) {
  let m = 0, s = 0, full = true;
  for (const i of r.cells) { const v = grid[i]; if (!v) { full = false; continue; } if (m & (1 << v)) return "bad"; m |= 1 << v; s += v; }
  if (!full) return s >= r.sum ? "bad" : "open";
  return s === r.sum ? "good" : "bad";
}
