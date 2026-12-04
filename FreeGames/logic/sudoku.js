// Sudoku logic: bitmask solver with solution counting and a seeded generator
// that only produces puzzles with exactly one solution. Pure: no DOM.
// Grid = array of 81 numbers, 0 = empty.
export const ROW = (i) => Math.floor(i / 9), COL = (i) => i % 9, BOX = (i) => Math.floor(ROW(i) / 3) * 3 + Math.floor(COL(i) / 3);
export const PEERS = Array.from({ length: 81 }, (_, i) => {
  const s = new Set();
  for (let j = 0; j < 81; j++) if (j !== i && (ROW(j) === ROW(i) || COL(j) === COL(i) || BOX(j) === BOX(i))) s.add(j);
  return [...s];
});
const bits = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };

// Count solutions up to `limit`. If `out` is given, the first solution is copied there.
// `order` (optional) is a function returning the digit order to try (for random fills).
export function countSolutions(grid, limit = 2, out = null, order = null) {
  const g = grid.slice();
  const rows = new Array(9).fill(0), cols = new Array(9).fill(0), boxes = new Array(9).fill(0);
  for (let i = 0; i < 81; i++) {
    const v = g[i];
    if (!v) continue;
    const b = 1 << v;
    if ((rows[ROW(i)] | cols[COL(i)] | boxes[BOX(i)]) & b) return 0; // contradiction
    rows[ROW(i)] |= b; cols[COL(i)] |= b; boxes[BOX(i)] |= b;
  }
  let count = 0;
  const DIG = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  function rec() {
    let best = -1, bestMask = 0, bestN = 10;
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      const m = ~(rows[ROW(i)] | cols[COL(i)] | boxes[BOX(i)]) & 0x3fe;
      const n = bits(m);
      if (n < bestN) { best = i; bestMask = m; bestN = n; if (n <= 1) break; }
    }
    if (best < 0) { count++; if (out && count === 1) for (let i = 0; i < 81; i++) out[i] = g[i]; return count >= limit; }
    if (!bestN) return false;
    const r = ROW(best), c = COL(best), x = BOX(best);
    for (const d of order ? order() : DIG) {
      const b = 1 << d;
      if (!(bestMask & b)) continue;
      g[best] = d; rows[r] |= b; cols[c] |= b; boxes[x] |= b;
      if (rec()) return true;
      g[best] = 0; rows[r] &= ~b; cols[c] &= ~b; boxes[x] &= ~b;
    }
    return false;
  }
  rec();
  return count;
}
export function solve(grid) { const out = new Array(81).fill(0); return countSolutions(grid, 1, out) ? out : null; }

// Candidates for a cell given the current grid.
export function candidates(grid, i) {
  if (grid[i]) return [];
  let m = 0;
  for (const p of PEERS[i]) if (grid[p]) m |= 1 << grid[p];
  const out = [];
  for (let d = 1; d <= 9; d++) if (!(m & (1 << d))) out.push(d);
  return out;
}

export const TARGET_CLUES = [40, 32, 27, 23]; // Easy, Medium, Hard, Expert

// Generate { puzzle, solution } with a unique solution. rng: () => [0,1)
export function generate(rng, diff = 1) {
  // Expert: keep the sparsest of a few attempts (each takes a few ms).
  if (diff >= 3) { let best = null; for (let k = 0; k < 5; k++) { const g = generateOnce(rng, diff); if (!best || g.clues < best.clues) best = g; if (best.clues <= TARGET_CLUES[diff]) break; } return best; }
  return generateOnce(rng, diff);
}
function generateOnce(rng, diff) {
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const solution = new Array(81).fill(0);
  countSolutions(new Array(81).fill(0), 1, solution, () => shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]));
  const puzzle = solution.slice();
  const target = TARGET_CLUES[diff] ?? 32;
  let clues = 81;
  // Remove symmetric pairs (looks nicer), keeping uniqueness.
  const cells = shuffle([...Array(41).keys()]);
  for (const i of cells) {
    if (clues <= target) break;
    const j = 80 - i;
    const a = puzzle[i], b = puzzle[j];
    puzzle[i] = 0; puzzle[j] = 0;
    if (countSolutions(puzzle, 2) !== 1) { puzzle[i] = a; puzzle[j] = b; }
    else clues -= i === j ? 1 : 2;
  }
  // Harder levels: try single removals to get closer to the target.
  if (clues > target) {
    for (const i of shuffle([...Array(81).keys()])) {
      if (clues <= target) break;
      if (!puzzle[i]) continue;
      const a = puzzle[i]; puzzle[i] = 0;
      if (countSolutions(puzzle, 2) !== 1) puzzle[i] = a; else clues--;
    }
  }
  return { puzzle, solution, clues };
}
// Is the grid a complete valid solution?
export function isSolved(grid) {
  for (let i = 0; i < 81; i++) { if (!grid[i]) return false; for (const p of PEERS[i]) if (grid[p] === grid[i]) return false; }
  return true;
}
