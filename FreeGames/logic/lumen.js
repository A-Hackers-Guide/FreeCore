// Lumen (lights-out rules) logic: press toggles a lamp and its 4 neighbours.
// Levels come from random presses on a dark board, so they are always solvable.
// Solutions are found over GF(2) with Gaussian elimination, minimised over the null space.
export function press(board, n, i) {
  const x = i % n, y = (i / n) | 0;
  board[i] ^= 1;
  if (x > 0) board[i - 1] ^= 1;
  if (x < n - 1) board[i + 1] ^= 1;
  if (y > 0) board[i - n] ^= 1;
  if (y < n - 1) board[i + n] ^= 1;
  return board;
}
export const isDark = (b) => b.every((v) => !v);

// Minimal set of presses (0/1 array) that turns `board` dark, or null if impossible.
export function solve(board, n) {
  const N = n * n;
  // Augmented matrix rows: equation per lamp, columns = presses + rhs.
  const rows = [];
  for (let i = 0; i < N; i++) {
    const r = new Uint8Array(N + 1);
    const x = i % n, y = (i / n) | 0;
    r[i] = 1;
    if (x > 0) r[i - 1] = 1;
    if (x < n - 1) r[i + 1] = 1;
    if (y > 0) r[i - n] = 1;
    if (y < n - 1) r[i + n] = 1;
    r[N] = board[i] ? 1 : 0;
    rows.push(r);
  }
  const pivotCol = [];
  let row = 0;
  for (let c = 0; c < N && row < N; c++) {
    let p = -1;
    for (let r = row; r < N; r++) if (rows[r][c]) { p = r; break; }
    if (p < 0) continue;
    [rows[row], rows[p]] = [rows[p], rows[row]];
    for (let r = 0; r < N; r++) if (r !== row && rows[r][c]) for (let k = c; k <= N; k++) rows[r][k] ^= rows[row][k];
    pivotCol.push(c); row++;
  }
  for (let r = row; r < N; r++) if (rows[r][N]) return null; // inconsistent
  const isPivot = new Uint8Array(N); pivotCol.forEach((c) => (isPivot[c] = 1));
  const free = [];
  for (let c = 0; c < N; c++) if (!isPivot[c]) free.push(c);
  let best = null, bestW = Infinity;
  const combos = 1 << free.length; // free.length ≤ 4 for the sizes we use
  for (let m = 0; m < combos; m++) {
    const x = new Uint8Array(N);
    free.forEach((c, k) => (x[c] = (m >> k) & 1));
    pivotCol.forEach((c, r) => {
      let v = rows[r][N];
      for (const f of free) if (rows[r][f] && x[f]) v ^= 1;
      x[c] = v;
    });
    const w = x.reduce((a, b) => a + b, 0);
    if (w < bestW) { bestW = w; best = x; }
  }
  return best ? Array.from(best) : null;
}

const PRESSES = { 4: [5, 8], 5: [7, 12], 6: [10, 15] };
// → { board, par }
export function generate(rng, n) {
  const [lo, hi] = PRESSES[n] || [n + 2, n * 2];
  for (;;) {
    const b = new Array(n * n).fill(0);
    const cells = [...Array(n * n).keys()];
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    const k = lo + Math.floor(rng() * (hi - lo + 1));
    for (let i = 0; i < k; i++) press(b, n, cells[i]);
    const sol = solve(b, n);
    const par = sol.reduce((a, v) => a + v, 0);
    if (par >= lo - 1) return { board: b, par };
  }
}
