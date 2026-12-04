// Even Keel (binary grid logic) — pure logic, no DOM.
// Grid: array of n*n cells, -1 empty, 0 sun, 1 moon (n even).
// Rules: no three equal in a row/column, each line half suns and half moons,
// no two equal rows, no two equal columns.
export const SIZES = [6, 8, 10];
export const EMPTY = -1, SUN = 0, MOON = 1;

const lineCache = new Map();
export function lines(n) {
  if (lineCache.has(n)) return lineCache.get(n);
  const L = [];
  for (let r = 0; r < n; r++) L.push(Array.from({ length: n }, (_, c) => r * n + c));
  for (let c = 0; c < n; c++) L.push(Array.from({ length: n }, (_, r) => r * n + c));
  lineCache.set(n, L);
  return L;
}

// true when nothing breaks a rule (empty cells allowed).
export function valid(g, n) {
  const L = lines(n), half = n / 2;
  for (const ln of L) {
    let s = 0, m = 0;
    for (let i = 0; i < n; i++) {
      const v = g[ln[i]];
      if (v === SUN) s++; else if (v === MOON) m++;
      if (i >= 2 && v !== EMPTY && v === g[ln[i - 1]] && v === g[ln[i - 2]]) return false;
    }
    if (s > half || m > half) return false;
  }
  for (const set of [L.slice(0, n), L.slice(n)]) {
    const seen = new Set();
    for (const ln of set) {
      if (ln.some((i) => g[i] === EMPTY)) continue;
      const k = ln.map((i) => g[i]).join("");
      if (seen.has(k)) return false;
      seen.add(k);
    }
  }
  return true;
}
export const complete = (g) => g.every((v) => v === SUN || v === MOON);
export const solved = (g, n) => complete(g) && valid(g, n);

// One deduction from the simple rules on a single line, or null. → { i, v, rule }
function lineStep(g, ln, n) {
  const half = n / 2;
  for (let k = 0; k < n; k++) {
    const i = ln[k];
    if (g[i] !== EMPTY) continue;
    const a = k > 0 ? g[ln[k - 1]] : EMPTY, a2 = k > 1 ? g[ln[k - 2]] : EMPTY;
    const b = k < n - 1 ? g[ln[k + 1]] : EMPTY, b2 = k < n - 2 ? g[ln[k + 2]] : EMPTY;
    if (a !== EMPTY && a === a2) return { i, v: 1 - a, rule: "pair" };
    if (b !== EMPTY && b === b2) return { i, v: 1 - b, rule: "pair" };
    if (a !== EMPTY && a === b) return { i, v: 1 - a, rule: "sandwich" };
  }
  let s = 0, m = 0;
  for (const i of ln) { if (g[i] === SUN) s++; else if (g[i] === MOON) m++; }
  if (s + m < n) {
    if (s === half) { const i = ln.find((j) => g[j] === EMPTY); return { i, v: MOON, rule: "count" }; }
    if (m === half) { const i = ln.find((j) => g[j] === EMPTY); return { i, v: SUN, rule: "count" }; }
  }
  return null;
}

// Fill everything the simple rules force. Returns false on a contradiction.
function propagate(g, n) {
  const L = lines(n);
  for (let guard = 0; guard < n * n + 5; guard++) {
    let changed = false;
    for (const ln of L) {
      let st;
      while ((st = lineStep(g, ln, n))) { g[st.i] = st.v; changed = true; }
    }
    if (!valid(g, n)) return false;
    if (!changed) return true;
  }
  return valid(g, n);
}

// Count solutions up to `limit`. → { count, solution }
export function solve(grid, n, { limit = 2, rng = null } = {}) {
  let count = 0, solution = null;
  const rec = (g) => {
    if (count >= limit) return;
    if (!propagate(g, n)) return;
    const e = g.indexOf(EMPTY);
    if (e < 0) { count++; if (!solution) solution = g.slice(); return; }
    const first = rng && rng() < 0.5 ? MOON : SUN;
    for (const v of [first, 1 - first]) { const h = g.slice(); h[e] = v; rec(h); if (count >= limit) return; }
  };
  rec(Array.from(grid));
  return { count, solution };
}

export function fullGrid(rng, n) {
  for (;;) {
    const r = solve(new Array(n * n).fill(EMPTY), n, { limit: 1, rng });
    if (r.solution) return r.solution;
  }
}

// Solve by reasoning only: the line rules, plus 'try a value; if it breaks the rules at once
// (after the line rules), the cell must be the other one'. → filled grid, or null if stuck.
export function logicSolve(grid, n) {
  const g = Array.from(grid);
  if (!propagate(g, n)) return null;
  for (let pass = 0; pass < n * n; pass++) {
    let progress = false;
    for (let i = 0; i < g.length; i++) {
      if (g[i] !== EMPTY) continue;
      for (const v of [SUN, MOON]) {
        const h = g.slice(); h[i] = v;
        if (!propagate(h, n)) { g[i] = 1 - v; if (!propagate(g, n)) return null; progress = true; break; }
      }
    }
    if (!g.includes(EMPTY)) return g;
    if (!progress) return null;
  }
  return g.includes(EMPTY) ? null : g;
}

// → { n, givens: grid with -1 holes, solution }. Every puzzle is unique and logicSolve() finishes it.
export function generate(rng, n) {
  const sol = fullGrid(rng, n);
  const g = sol.slice();
  const order = [...g.keys()];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (const i of order) {
    const keep = g[i];
    g[i] = EMPTY;
    if (!logicSolve(g, n)) g[i] = keep;
  }
  return { n, givens: g, solution: sol };
}

const REASON = {
  pair: "Two the same side by side: the cell next to them must be the other symbol.",
  sandwich: "A cell between two of the same must be the other symbol.",
  count: "This line already has all of one symbol it can take.",
};
// Hint for the player's grid. Wrong cells come first; otherwise a cell the simple rules force
// (reasoning only from cells that are correct); otherwise reveal a cell.
// → { i, v, kind: "wrong" | "logic" | "reveal", text }
export function hint(grid, n, solution) {
  for (let i = 0; i < grid.length; i++) if (grid[i] !== EMPTY && grid[i] !== solution[i]) return { i, v: solution[i], kind: "wrong", text: "This cell isn't right yet." };
  const g = grid.slice();
  for (const ln of lines(n)) {
    const st = lineStep(g, ln, n);
    if (st && st.v === solution[st.i]) return { i: st.i, v: st.v, kind: "logic", rule: st.rule, text: REASON[st.rule] };
  }
  for (let i = 0; i < g.length; i++) {
    if (g[i] !== EMPTY) continue;
    const v = 1 - solution[i], h = g.slice(); h[i] = v;
    if (!propagate(h, n)) return { i, v: solution[i], kind: "logic", rule: "trial", text: `A ${v === SUN ? "sun" : "moon"} here would soon break a rule, so it must be a ${v === SUN ? "moon" : "sun"}.` };
  }
  const e = grid.findIndex((v) => v === EMPTY);
  if (e < 0) return null;
  return { i: e, v: solution[e], kind: "reveal", text: "Here's a free cell." };
}

// Cells breaking a rule in the player's grid (for "show mistakes"). → Set of cell indexes
export function ruleBreaks(g, n) {
  const bad = new Set(), half = n / 2, L = lines(n);
  for (const ln of L) {
    let s = 0, m = 0;
    for (let k = 0; k < n; k++) {
      const v = g[ln[k]];
      if (v === SUN) s++; else if (v === MOON) m++;
      if (k >= 2 && v !== EMPTY && v === g[ln[k - 1]] && v === g[ln[k - 2]]) { bad.add(ln[k]); bad.add(ln[k - 1]); bad.add(ln[k - 2]); }
    }
    if (s > half) for (const i of ln) if (g[i] === SUN) bad.add(i);
    if (m > half) for (const i of ln) if (g[i] === MOON) bad.add(i);
  }
  for (const set of [L.slice(0, n), L.slice(n)]) {
    const seen = new Map();
    for (const ln of set) {
      if (ln.some((i) => g[i] === EMPTY)) continue;
      const k = ln.map((i) => g[i]).join("");
      if (seen.has(k)) { for (const i of ln) bad.add(i); for (const i of seen.get(k)) bad.add(i); }
      else seen.set(k, ln);
    }
  }
  return bad;
}
