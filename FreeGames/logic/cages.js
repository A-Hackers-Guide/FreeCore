// Cage Sums — pure logic, no DOM. Two puzzle kinds:
//   killer: a 9×9 number-place grid (rows, columns, 3×3 boxes hold 1–9 once each)
//           split into dotted cages; each cage shows the sum of its digits and no
//           digit repeats inside a cage. Few or no givens.
//   calc:   an n×n Latin square (each row / column holds 1–n once) split into cages
//           with a target and an operation (+ − × ÷); the cage's digits must make the
//           target with that operation (− and ÷ cages have two cells, larger first).
// puzzle: { kind, n, box (3 or 0), cages: [{ cells, sum, op }], givens: [cell], solution: [n*n] }
// Generators: random solution → random cage partition → uniqueness check with a
// cage-aware solver → split cages where solutions differ until unique → (harder
// levels) merge cages while uniqueness holds. Work is node-capped (not timed) so a
// seed always gives the same puzzle on every device.

export const OPS = { "+": "+", "-": "−", "*": "×", "/": "÷", "": "" };

/* ------------------------------------------------------------- shared */
const bits = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
const neighbours = (n, i) => { const r = Math.floor(i / n), c = i % n, out = []; if (r > 0) out.push(i - n); if (r < n - 1) out.push(i + n); if (c > 0) out.push(i - 1); if (c < n - 1) out.push(i + 1); return out; };
function connected(n, cells) {
  if (cells.length <= 1) return true;
  const set = new Set(cells), seen = new Set([cells[0]]), st = [cells[0]];
  while (st.length) { const i = st.pop(); for (const j of neighbours(n, i)) if (set.has(j) && !seen.has(j)) { seen.add(j); st.push(j); } }
  return seen.size === cells.length;
}
export function cageValue(cage, digits, op = cage.op) {
  if (op === "+" || op === "") return digits.reduce((a, b) => a + b, 0);
  if (op === "*") return digits.reduce((a, b) => a * b, 1);
  const [a, b] = digits; const hi = Math.max(a, b), lo = Math.min(a, b);
  if (op === "-") return hi - lo;
  if (op === "/") return hi % lo === 0 ? hi / lo : NaN;
  return NaN;
}
// Does a fully filled cage satisfy its clue?
export function cageOk(p, cage, grid) {
  const d = cage.cells.map((i) => grid[i]);
  if (d.some((v) => !v)) return null;
  if (p.kind === "killer") return new Set(d).size === d.length && d.reduce((a, b) => a + b, 0) === cage.sum;
  return cageValue(cage, d) === cage.sum;
}
export function cageLabel(p, cage) { return p.kind === "killer" || cage.op === "" ? String(cage.sum) : cage.sum + OPS[cage.op]; }
// The cell where a cage's clue is printed (top-most, then left-most).
export const labelCell = (cage) => Math.min(...cage.cells);

// Full check of a grid against the rules (not against the stored solution).
export function isSolvedGrid(p, grid) {
  const n = p.n;
  if (grid.length !== n * n || grid.some((v) => !(v >= 1 && v <= n))) return false;
  for (let r = 0; r < n; r++) { const a = new Set(), b = new Set(); for (let c = 0; c < n; c++) { a.add(grid[r * n + c]); b.add(grid[c * n + r]); } if (a.size !== n || b.size !== n) return false; }
  if (p.box) for (let b = 0; b < n; b++) { const s = new Set(); for (let k = 0; k < n; k++) s.add(grid[(Math.floor(b / 3) * 3 + Math.floor(k / 3)) * n + (b % 3) * 3 + (k % 3)]); if (s.size !== n) return false; }
  return p.cages.every((cg) => cageOk(p, cg, grid));
}

/* ------------------------------------------------------- killer solver */
// COMBOS[k][s] = masks (bit d = digit d) of k distinct digits 1..9 summing to s.
const COMBOS = (() => {
  const t = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => []));
  for (let m = 0; m < 1 << 9; m++) { let s = 0, k = 0; for (let d = 1; d <= 9; d++) if (m & (1 << (d - 1))) { s += d; k++; } t[k][s].push(m << 1); }
  return t;
})();
const BOXOF = Array.from({ length: 81 }, (_, i) => Math.floor(Math.floor(i / 9) / 3) * 3 + Math.floor((i % 9) / 3));
const UNITS = [...Array(9).keys()].flatMap((k) => [[...Array(9).keys()].map((j) => k * 9 + j), [...Array(9).keys()].map((j) => j * 9 + k), [...Array(81).keys()].filter((i) => BOXOF[i] === k)]);

// Extra "virtual cages" from the 45 rule: in any row, column or box the cells not
// covered by cages lying wholly inside it must sum to 45 minus those cages (and,
// being in one unit, hold distinct digits). Small leftovers make strong constraints.
function virtualCages(cages) {
  const cageOf = new Int16Array(81);
  cages.forEach((cg, c) => { for (const i of cg.cells) cageOf[i] = c; });
  const out = [];
  for (const unit of UNITS) {
    const set = new Set(unit);
    let s = 45; const inside = new Set();
    for (const i of unit) { const c = cageOf[i]; if (!inside.has(c) && cages[c].cells.every((q) => set.has(q))) { inside.add(c); s -= cages[c].sum; } }
    const rest = unit.filter((i) => !inside.has(cageOf[i]));
    if (rest.length >= 1 && rest.length <= 5) out.push({ cells: rest, sum: s });
  }
  return out;
}
export function countKiller(p, { limit = 2, maxNodes = 60000, start = null } = {}) {
  const grid = new Int8Array(81), rowM = new Int32Array(9), colM = new Int32Array(9), boxM = new Int32Array(9);
  const all = [...p.cages, ...virtualCages(p.cages)];
  const nc = all.length, left = new Int8Array(nc), rem = new Int16Array(nc), used = new Int32Array(nc);
  const cellCages = Array.from({ length: 81 }, () => []);
  all.forEach((cg, c) => { for (const i of cg.cells) cellCages[i].push(c); left[c] = cg.cells.length; rem[c] = cg.sum; });
  const put = (i, d) => { const b = 1 << d; grid[i] = d; rowM[Math.floor(i / 9)] |= b; colM[i % 9] |= b; boxM[BOXOF[i]] |= b; for (const c of cellCages[i]) { used[c] |= b; left[c]--; rem[c] -= d; } };
  const unput = (i, d) => { const b = ~(1 << d); grid[i] = 0; rowM[Math.floor(i / 9)] &= b; colM[i % 9] &= b; boxM[BOXOF[i]] &= b; for (const c of cellCages[i]) { used[c] &= b; left[c]++; rem[c] += d; } };
  const init = start || (p.givens || []).reduce((g, i) => { g[i] = p.solution[i]; return g; }, new Array(81).fill(0));
  for (let i = 0; i < 81; i++) if (init[i]) {
    const d = init[i], b = 1 << d;
    if ((rowM[Math.floor(i / 9)] | colM[i % 9] | boxM[BOXOF[i]]) & b || cellCages[i].some((c) => used[c] & b)) return { count: 0, sols: [], aborted: false };
    put(i, d);
  }
  const cageAllow = new Int32Array(nc), cageNeed = new Int32Array(nc), cand = new Int32Array(81);
  const sols = [];
  let nodes = 0, aborted = false;
  function rec() {
    if (++nodes > maxNodes) { aborted = true; return; }
    for (let i = 0; i < 81; i++) cand[i] = grid[i] ? 0 : 0x3fe & ~(rowM[Math.floor(i / 9)] | colM[i % 9] | boxM[BOXOF[i]]);
    for (let c = 0; c < nc; c++) {
      if (!left[c]) { if (rem[c] !== 0) return; cageNeed[c] = 0; continue; }
      if (rem[c] < 0 || rem[c] > 45) return;
      let reach = 0;
      const cells = all[c].cells;
      for (const i of cells) reach |= cand[i];
      let a = 0, need = -1;
      for (const m of COMBOS[left[c]][rem[c]]) if (!(m & used[c]) && !(m & ~reach)) { a |= m; need &= m; }
      if (!a) return;
      cageAllow[c] = a; cageNeed[c] = need;
      for (const i of cells) cand[i] &= a;
    }
    let best = -1, bm = 0, bc = 99;
    for (let i = 0; i < 81; i++) {
      if (grid[i]) continue;
      const k = bits(cand[i]);
      if (k === 0) return;
      if (k < bc) { bc = k; best = i; bm = cand[i]; }
    }
    if (best < 0) { sols.push(Array.from(grid)); return; }
    if (bc > 1) {
      // Hidden singles: a digit with only one home in a row/column/box, or a digit
      // every remaining combination of a cage needs with only one cell left for it.
      search: for (let u = 0; u < 27 + nc; u++) {
        const cells = u < 27 ? UNITS[u] : all[u - 27].cells;
        let want, once = 0, twice = 0;
        if (u < 27) { let placed = 0; for (const i of cells) { const g = grid[i]; if (g) placed |= 1 << g; else { const m = cand[i]; twice |= once & m; once |= m; } } want = 0x3fe & ~placed; }
        else { want = cageNeed[u - 27] & ~used[u - 27]; if (!want) continue; for (const i of cells) { const m = cand[i]; twice |= once & m; once |= m; } }
        if (want & ~once) return;
        const single = want & once & ~twice;
        if (single) {
          const b = single & -single;
          for (const i of cells) if (cand[i] & b) { best = i; bm = b; bc = 1; break search; }
        }
      }
    }
    for (let d = 1; d <= 9; d++) {
      if (!(bm & (1 << d))) continue;
      put(best, d);
      rec();
      unput(best, d);
      if (sols.length >= limit || aborted) return;
    }
  }
  rec();
  return { count: sols.length, sols, aborted, nodes };
}

/* --------------------------------------------------------- calc solver */
// All digit tuples for each cage (respecting its clue and no repeats within a row
// or column of the cage). Cached on the cage object while solving.
function cageTuples(n, cg) {
  const k = cg.cells.length, out = [], cur = new Array(k);
  const rows = cg.cells.map((i) => Math.floor(i / n)), cols = cg.cells.map((i) => i % n);
  (function rec(j) {
    if (j === k) { if (cageValue(cg, cur) === cg.sum) out.push(cur.slice()); return; }
    for (let d = 1; d <= n; d++) {
      let ok = true;
      for (let q = 0; q < j; q++) if (cur[q] === d && (rows[q] === rows[j] || cols[q] === cols[j])) { ok = false; break; }
      if (!ok) continue;
      cur[j] = d; rec(j + 1);
    }
  })(0);
  return out;
}
export function countCalc(p, { limit = 2, maxNodes = 40000, start = null } = {}) {
  const n = p.n, N = n * n;
  const grid = new Int8Array(N), rowM = new Int32Array(n), colM = new Int32Array(n);
  const cageOf = new Int16Array(N), posIn = new Int8Array(N);
  const tuples = p.cages.map((cg, c) => { cg.cells.forEach((i, j) => { cageOf[i] = c; posIn[i] = j; }); return cageTuples(n, cg); });
  const init = start || (p.givens || []).reduce((g, i) => { g[i] = p.solution[i]; return g; }, new Array(N).fill(0));
  for (let i = 0; i < N; i++) if (init[i]) { const d = init[i], b = 1 << d; if ((rowM[Math.floor(i / n)] | colM[i % n]) & b) return { count: 0, sols: [], aborted: false }; grid[i] = d; rowM[Math.floor(i / n)] |= b; colM[i % n] |= b; }
  const cand = new Int32Array(N);
  const sols = [];
  let nodes = 0, aborted = false;
  function rec() {
    if (++nodes > maxNodes) { aborted = true; return; }
    cand.fill(0);
    for (let c = 0; c < p.cages.length; c++) {
      const cells = p.cages[c].cells;
      let any = false;
      for (const t of tuples[c]) {
        let ok = true;
        for (let j = 0; j < cells.length; j++) {
          const i = cells[j], g = grid[i];
          if (g ? g !== t[j] : (rowM[Math.floor(i / n)] | colM[i % n]) & (1 << t[j])) { ok = false; break; }
        }
        if (!ok) continue;
        any = true;
        for (let j = 0; j < cells.length; j++) if (!grid[cells[j]]) cand[cells[j]] |= 1 << t[j];
      }
      if (!any) return;
    }
    let best = -1, bc = 99;
    for (let i = 0; i < N; i++) {
      if (grid[i]) continue;
      const k = bits(cand[i]);
      if (k === 0) return;
      if (k < bc) { bc = k; best = i; if (k === 1) break; }
    }
    if (best < 0) { sols.push(Array.from(grid)); return; }
    const m = cand[best], r = Math.floor(best / n), cc = best % n;
    for (let d = 1; d <= n; d++) {
      if (!(m & (1 << d))) continue;
      grid[best] = d; rowM[r] |= 1 << d; colM[cc] |= 1 << d;
      rec();
      grid[best] = 0; rowM[r] &= ~(1 << d); colM[cc] &= ~(1 << d);
      if (sols.length >= limit || aborted) return;
    }
  }
  rec();
  return { count: sols.length, sols, aborted, nodes };
}
export const countSolutions = (p, o) => (p.kind === "killer" ? countKiller(p, o) : countCalc(p, o));

/* ----------------------------------------------------- solution grids */
export function randomSudoku(rng) {
  const g = new Array(81).fill(0);
  const ok = (i, d) => { const r = Math.floor(i / 9), c = i % 9; for (let k = 0; k < 9; k++) if (g[r * 9 + k] === d || g[k * 9 + c] === d) return false; const br = r - (r % 3), bc = c - (c % 3); for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) if (g[(br + y) * 9 + bc + x] === d) return false; return true; };
  (function fill(i) {
    if (i === 81) return true;
    const ds = shuffle(rng, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const d of ds) if (ok(i, d)) { g[i] = d; if (fill(i + 1)) return true; g[i] = 0; }
    return false;
  })(0);
  return g;
}
export function randomLatin(rng, n) {
  const g = new Array(n * n).fill(0);
  const ok = (i, d) => { const r = Math.floor(i / n), c = i % n; for (let k = 0; k < n; k++) if (g[r * n + k] === d || g[k * n + c] === d) return false; return true; };
  (function fill(i) {
    if (i === n * n) return true;
    const ds = shuffle(rng, Array.from({ length: n }, (_, k) => k + 1));
    for (const d of ds) if (ok(i, d)) { g[i] = d; if (fill(i + 1)) return true; g[i] = 0; }
    return false;
  })(0);
  return g;
}
function shuffle(rng, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* ----------------------------------------------------------- partitions */
// Random connected cages. `distinct`: no repeated solution digit inside a cage.
function partition(rng, n, sol, { sizes, distinct }) {
  const N = n * n, cageOf = new Array(N).fill(-1), cages = [];
  const order = shuffle(rng, Array.from({ length: N }, (_, i) => i));
  for (const s of order) {
    if (cageOf[s] >= 0) continue;
    const target = sizes[Math.floor(rng() * sizes.length)];
    const cells = [s]; cageOf[s] = cages.length;
    while (cells.length < target) {
      const opts = [];
      for (const i of cells) for (const j of neighbours(n, i)) if (cageOf[j] < 0 && !opts.includes(j) && !(distinct && cells.some((q) => sol[q] === sol[j]))) opts.push(j);
      if (!opts.length) break;
      const j = opts[Math.floor(rng() * opts.length)];
      cells.push(j); cageOf[j] = cages.length;
    }
    cages.push(cells);
  }
  // Fold lone cells into a neighbouring cage when allowed.
  const maxSize = Math.max(...sizes) + 1;
  for (let c = 0; c < cages.length; c++) {
    if (cages[c].length !== 1) continue;
    const i = cages[c][0];
    const nb = shuffle(rng, neighbours(n, i).map((j) => cageOf[j]).filter((k) => k !== c && cages[k].length && cages[k].length < maxSize && !(distinct && cages[k].some((q) => sol[q] === sol[i]))));
    if (!nb.length) continue;
    const k = nb[0];
    cages[k].push(i); cageOf[i] = k; cages[c] = [];
  }
  return cages.filter((c) => c.length).map((c) => c.sort((a, b) => a - b));
}
// Split a cage into two connected parts, the first containing `cell`.
function splitCage(n, cells, cell, rng) {
  if (cells.length === 2) return [[cells[0]], [cells[1]]];
  const want = Math.max(1, Math.floor(cells.length / 2));
  const set = new Set(cells);
  for (let attempt = 0; attempt < 8; attempt++) {
    const part = [cell], seen = new Set([cell]);
    while (part.length < want) {
      const opts = [];
      for (const i of part) for (const j of neighbours(n, i)) if (set.has(j) && !seen.has(j)) opts.push(j);
      if (!opts.length) break;
      const j = opts[Math.floor(rng() * opts.length)]; seen.add(j); part.push(j);
    }
    const rest = cells.filter((i) => !seen.has(i));
    if (rest.length && connected(n, rest) && connected(n, part)) return [part.sort((a, b) => a - b), rest];
  }
  return [[cell], cells.filter((i) => i !== cell)].filter((c) => connected(n, c)).length === 2 ? [[cell], cells.filter((i) => i !== cell)] : null;
}

/* ------------------------------------------------------------ generators */
const KILLER_SIZES = [[2, 2, 2, 3, 3], [2, 2, 3, 3, 3, 4], [2, 3, 3, 3, 4, 4, 5]];
const KILLER_MERGES = [0, 8, 10];          // merge attempts on harder levels
const MERGE_BUDGET = [0, 20000, 20000];    // solver nodes allowed for merge checks
const SPLIT_BUDGET = [30000, 30000, 30000]; // solver nodes allowed for split fixes; after that, add givens
const CALC_SIZES = { 4: [1, 2, 2, 2, 3], 5: [1, 2, 2, 3, 3, 4], 6: [2, 2, 3, 3, 3, 4] };

function killerPuzzle(sol, cells, extra = []) {
  const cages = cells.map((cs) => ({ cells: cs, sum: cs.reduce((a, i) => a + sol[i], 0), op: "+" }));
  return syncGivens({ kind: "killer", n: 9, box: 3, cages, givens: [], solution: sol }, extra);
}
// Single-cell cages are shown as givens, plus any extra given cells.
function syncGivens(p, extra = []) { p.givens = [...new Set([...p.cages.filter((c) => c.cells.length === 1).map((c) => c.cells[0]), ...extra])].sort((a, b) => a - b); return p; }

export function generateKiller(rng, diff = 1, { maxNodes = 20000 } = {}) {
  diff = Math.max(0, Math.min(2, diff));
  const sol = randomSudoku(rng);
  let cells = partition(rng, 9, sol, { sizes: KILLER_SIZES[diff], distinct: true });
  const extra = [];
  let p = killerPuzzle(sol, cells, extra), spent = 0;
  for (let fix = 0; fix < 81; fix++) {
    const r = countKiller(p, { maxNodes });
    spent += r.nodes || 0;
    if (r.count === 1 && !r.aborted) break;
    // A cell where two solutions disagree (or any open cell when the search gave up).
    let cell;
    if (r.count >= 2) { const d = []; for (let i = 0; i < 81; i++) if (r.sols[0][i] !== r.sols[1][i]) d.push(i); cell = d[Math.floor(rng() * d.length)]; }
    else { const open = []; for (let i = 0; i < 81; i++) if (!p.givens.includes(i)) open.push(i); cell = open[Math.floor(rng() * open.length)]; }
    const ci = p.cages.findIndex((c) => c.cells.includes(cell));
    const parts = spent < SPLIT_BUDGET[diff] && p.cages[ci].cells.length > 2 ? splitCage(9, p.cages[ci].cells, cell, rng) : null;
    if (parts) cells = [...p.cages.filter((_, k) => k !== ci).map((c) => c.cells), ...parts];
    else extra.push(cell);
    p = killerPuzzle(sol, cells, extra);
  }
  // Harder levels: merge neighbouring cages while the puzzle stays unique.
  const maxSize = Math.max(...KILLER_SIZES[diff]);
  let budget = MERGE_BUDGET[diff];
  for (let tries = 0; tries < KILLER_MERGES[diff] * 3 && budget > 0; tries++) {
    const a = Math.floor(rng() * p.cages.length), A = p.cages[a];
    const nb = new Set(); for (const i of A.cells) for (const j of neighbours(9, i)) { const k = p.cages.findIndex((c) => c.cells.includes(j)); if (k !== a) nb.add(k); }
    const opts = [...nb].filter((k) => A.cells.length + p.cages[k].cells.length <= maxSize && !p.cages[k].cells.some((i) => A.cells.some((q) => sol[q] === sol[i])));
    if (!opts.length) continue;
    const b = opts[Math.floor(rng() * opts.length)];
    const merged = [...A.cells, ...p.cages[b].cells].sort((x, y) => x - y);
    const q = killerPuzzle(sol, [...p.cages.filter((_, k) => k !== a && k !== b).map((c) => c.cells), merged], extra);
    const r = countKiller(q, { maxNodes: Math.min(maxNodes, budget) });
    budget -= r.nodes || 0;
    if (r.count === 1 && !r.aborted) p = q;
  }
  p.cages.sort((x, y) => x.cells[0] - y.cells[0]);
  return p;
}

function calcCage(rng, sol, cells) {
  const d = cells.map((i) => sol[i]);
  if (cells.length === 1) return { cells, sum: d[0], op: "" };
  if (cells.length === 2) {
    const hi = Math.max(...d), lo = Math.min(...d);
    const ops = [];
    if (hi % lo === 0 && hi !== lo) ops.push("/", "/", "/");
    if (hi !== lo) ops.push("-", "-");
    ops.push("+", "*");
    const op = ops[Math.floor(rng() * ops.length)];
    return { cells, sum: cageValue({ op }, d, op), op };
  }
  const prod = d.reduce((a, b) => a * b, 1);
  const op = prod <= 300 && rng() < 0.45 ? "*" : "+";
  return { cells, sum: cageValue({ op }, d, op), op };
}
export function generateCalc(rng, n = 5, { maxNodes = 40000 } = {}) {
  n = Math.max(3, Math.min(7, n));
  for (let round = 0; round < 8; round++) {
    const sol = randomLatin(rng, n);
    let cages = partition(rng, n, sol, { sizes: CALC_SIZES[n] || CALC_SIZES[6], distinct: false }).map((cs) => calcCage(rng, sol, cs));
    const mk = () => ({ kind: "calc", n, box: 0, cages, givens: [], solution: sol });
    let p = syncGivens(mk());
    let unique = false;
    for (let fix = 0; fix < 30; fix++) {
      const r = countCalc(p, { maxNodes });
      if (r.count === 1 && !r.aborted) { unique = true; break; }
      let cell;
      if (r.count >= 2) { const diffs = []; for (let i = 0; i < n * n; i++) if (r.sols[0][i] !== r.sols[1][i]) diffs.push(i); cell = diffs[Math.floor(rng() * diffs.length)]; }
      else cell = Math.floor(rng() * n * n);
      const ci = cages.findIndex((c) => c.cells.includes(cell)), cg = cages[ci];
      // First try a more telling operation; split the cage if that doesn't change anything.
      if (cg.cells.length >= 2 && cg.op === "+" && cg.cells.map((i) => sol[i]).reduce((a, b) => a * b, 1) <= 1000 && rng() < 0.5) {
        cages = cages.map((c, k) => (k === ci ? { ...c, op: "*", sum: cageValue(c, c.cells.map((i) => sol[i]), "*") } : c));
      } else if (cg.cells.length >= 2) {
        const parts = splitCage(n, cg.cells, cell, rng);
        if (parts) cages = [...cages.filter((_, k) => k !== ci), ...parts.map((cs) => calcCage(rng, sol, cs))];
      }
      p = syncGivens(mk());
    }
    if (!unique) continue;
    p.cages.sort((x, y) => x.cells[0] - y.cells[0]);
    return p;
  }
  const sol = randomLatin(rng, n);
  return syncGivens({ kind: "calc", n, box: 0, cages: sol.map((v, i) => ({ cells: [i], sum: v, op: "" })), givens: [], solution: sol });
}
export const CALC_N = [4, 5, 6];
export function generate(rng, kind = "killer", diff = 1) {
  return kind === "calc" ? generateCalc(rng, CALC_N[Math.max(0, Math.min(2, diff))]) : generateKiller(rng, diff);
}
