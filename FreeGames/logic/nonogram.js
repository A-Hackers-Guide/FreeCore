// Nonogram (Pixel Logic) logic: clues, a line-by-line solver and a seeded
// picture generator that only returns puzzles the line solver can finish
// (so every puzzle is solvable by pure logic, no guessing). Pure: no DOM.
// Grid: array of rows, each array of 0/1. Solver cells: -1 unknown, 0 empty, 1 filled.

export function runs(line) {
  const out = []; let n = 0;
  for (const v of line) { if (v === 1) n++; else if (n) { out.push(n); n = 0; } }
  if (n) out.push(n);
  return out.length ? out : [0];
}
export function clues(grid) {
  const h = grid.length, w = grid[0].length;
  return { rows: grid.map(runs), cols: Array.from({ length: w }, (_, x) => runs(grid.map((r) => r[x]))) };
}

// Deduce what we can about one line. Returns the new line, or null on contradiction.
export function solveLine(clue, line) {
  const n = line.length, cl = clue[0] === 0 ? [] : clue, k = cl.length;
  const B = Array.from({ length: n + 2 }, () => new Array(k + 1).fill(false));
  B[n][k] = true; B[n + 1][k] = true;
  const blockFits = (i, L) => {
    if (i + L > n) return false;
    for (let c = i; c < i + L; c++) if (line[c] === 0) return false;
    return i + L === n || line[i + L] !== 1;
  };
  for (let i = n - 1; i >= 0; i--) for (let j = k; j >= 0; j--) {
    let ok = line[i] !== 1 && B[i + 1][j];
    if (!ok && j < k && blockFits(i, cl[j])) ok = B[Math.min(n, i + cl[j] + 1)][j + 1] || (i + cl[j] === n && B[n][j + 1]);
    B[i][j] = ok;
  }
  if (!B[0][0]) return null;
  const canFill = new Array(n).fill(false), canEmpty = new Array(n).fill(false);
  const reach = Array.from({ length: n + 1 }, () => new Array(k + 1).fill(false));
  reach[0][0] = true;
  for (let i = 0; i < n; i++) for (let j = 0; j <= k; j++) {
    if (!reach[i][j] || !B[i][j]) continue;
    if (line[i] !== 1 && B[i + 1][j]) { canEmpty[i] = true; reach[i + 1][j] = true; }
    if (j < k && blockFits(i, cl[j])) {
      const L = cl[j], nx = Math.min(n, i + L + 1);
      if (B[nx][j + 1]) {
        for (let c = i; c < i + L; c++) canFill[c] = true;
        if (i + L < n) canEmpty[i + L] = true;
        reach[nx][j + 1] = true;
      }
    }
  }
  const out = line.slice();
  for (let i = 0; i < n; i++) {
    if (canFill[i] && !canEmpty[i]) out[i] = 1;
    else if (!canFill[i] && canEmpty[i]) out[i] = 0;
    else if (!canFill[i] && !canEmpty[i]) return null;
  }
  return out;
}

// Line-solve the whole puzzle. Returns { grid, solved, contradiction }.
export function solve(rowClues, colClues) {
  const h = rowClues.length, w = colClues.length;
  const g = Array.from({ length: h }, () => new Array(w).fill(-1));
  let changed = true;
  const dirtyR = new Array(h).fill(true), dirtyC = new Array(w).fill(true);
  while (changed) {
    changed = false;
    for (let y = 0; y < h; y++) {
      if (!dirtyR[y]) continue; dirtyR[y] = false;
      const r = solveLine(rowClues[y], g[y]);
      if (!r) return { grid: g, solved: false, contradiction: true };
      for (let x = 0; x < w; x++) if (r[x] !== g[y][x]) { g[y][x] = r[x]; dirtyC[x] = true; changed = true; }
    }
    for (let x = 0; x < w; x++) {
      if (!dirtyC[x]) continue; dirtyC[x] = false;
      const col = g.map((row) => row[x]);
      const r = solveLine(colClues[x], col);
      if (!r) return { grid: g, solved: false, contradiction: true };
      for (let y = 0; y < h; y++) if (r[y] !== g[y][x]) { g[y][x] = r[y]; dirtyR[y] = true; changed = true; }
    }
  }
  return { grid: g, solved: g.every((row) => row.every((v) => v !== -1)), contradiction: false };
}

// A random "picture": noise, mirrored, smoothed into blobs.
function picture(rng, w, h) {
  const density = 0.5 + rng() * 0.15;
  let g = Array.from({ length: h }, () => Array.from({ length: w }, () => (rng() < density ? 1 : 0)));
  const sym = rng() < 0.75;
  if (sym) for (const row of g) for (let x = 0; x < w / 2; x++) row[w - 1 - x] = row[x];
  const passes = w <= 5 ? 0 : 1 + (rng() < 0.5 ? 1 : 0);
  for (let p = 0; p < passes; p++) {
    g = g.map((row, y) => row.map((v, x) => {
      let n = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= h || xx >= w) continue; c++; n += g[yy][xx]; }
      return n * 2 > c ? 1 : n * 2 < c ? 0 : v;
    }));
  }
  return g;
}
// → { grid, rows, cols, tries }. Falls back to a denser picture if needed.
export function generate(rng, w, h = w) {
  for (let tries = 1; tries <= 400; tries++) {
    const grid = picture(rng, w, h);
    const filled = grid.flat().reduce((a, b) => a + b, 0);
    if (filled < w * h * 0.3 || filled > w * h * 0.8) continue;
    const c = clues(grid);
    if (solve(c.rows, c.cols).solved) return { grid, ...c, tries };
  }
  // Extremely unlikely: a fully filled border picture is always line-solvable.
  const grid = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (x === 0 || y === 0 || x === w - 1 || y === h - 1 || (x + y) % 3 === 0 ? 1 : 0)));
  return { grid, ...clues(grid), tries: -1 };
}
