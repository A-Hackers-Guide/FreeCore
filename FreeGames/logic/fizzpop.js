// Fizzpop — pure bubble-shooter rules: hex grid, snapping, matching, floating clusters, shot tracing.
// Grid: rows of COLS cells; odd rows are shifted right by one radius and hold COLS-1 bubbles.
// grid[r][c] = colour index (0..) or -1 for empty. `drop` = how many rows the ceiling has lowered.

export const COLS = 11, ROWS = 16, DEATH = 12;
export const ROW_H = Math.sqrt(3); // row height in radii

export const rowLen = (r) => (r % 2 ? COLS - 1 : COLS);
export const valid = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < rowLen(r);
export const makeGrid = () => Array.from({ length: ROWS }, () => new Array(COLS).fill(-1));

// Centre of a cell in field coordinates (field width = 2·COLS·R).
export function cellXY(r, c, R, drop = 0) {
  return [R + c * 2 * R + (r % 2 ? R : 0), R + (r + drop) * ROW_H * R];
}

export function neighbors(r, c) {
  const odd = r % 2;
  const d = odd ? [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0], [1, 1]] : [[-1, -1], [-1, 0], [0, -1], [0, 1], [1, -1], [1, 0]];
  return d.map(([dr, dc]) => [r + dr, c + dc]).filter(([rr, cc]) => valid(rr, cc));
}

export function fillField(rng, rows, ncolors) {
  const g = makeGrid();
  for (let r = 0; r < rows; r++) for (let c = 0; c < rowLen(r); c++) {
    // Little runs of the same colour make the opening friendlier.
    const left = c > 0 ? g[r][c - 1] : -1;
    g[r][c] = left >= 0 && rng() < 0.35 ? left : Math.floor(rng() * ncolors);
  }
  return g;
}

// Nearest empty cell to (x, y) that touches the ceiling or another bubble.
export function snapCell(grid, x, y, R, drop = 0) {
  const r0 = Math.round((y - R) / (ROW_H * R) - drop);
  let best = null, bd = Infinity;
  for (let r = Math.max(0, r0 - 1); r <= Math.min(ROWS - 1, r0 + 1); r++) for (let c = 0; c < rowLen(r); c++) {
    if (grid[r][c] !== -1) continue;
    if (r > 0 && !neighbors(r, c).some(([a, b]) => grid[a][b] >= 0)) continue;
    const [cx, cy] = cellXY(r, c, R, drop), d = (cx - x) ** 2 + (cy - y) ** 2;
    if (d < bd) { bd = d; best = [r, c]; }
  }
  return best;
}

// Same-colour group connected to (r, c).
export function matchGroup(grid, r, c) {
  const col = grid[r][c];
  if (col < 0) return [];
  const seen = new Set([r * COLS + c]), out = [[r, c]], q = [[r, c]];
  while (q.length) {
    const [a, b] = q.pop();
    for (const [nr, nc] of neighbors(a, b)) {
      const k = nr * COLS + nc;
      if (seen.has(k) || grid[nr][nc] !== col) continue;
      seen.add(k); out.push([nr, nc]); q.push([nr, nc]);
    }
  }
  return out;
}

// Bubbles with no path to the ceiling row.
export function floating(grid) {
  const seen = new Set(), q = [];
  for (let c = 0; c < rowLen(0); c++) if (grid[0][c] >= 0) { seen.add(c); q.push([0, c]); }
  while (q.length) {
    const [a, b] = q.pop();
    for (const [nr, nc] of neighbors(a, b)) {
      const k = nr * COLS + nc;
      if (seen.has(k) || grid[nr][nc] < 0) continue;
      seen.add(k); q.push([nr, nc]);
    }
  }
  const out = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < rowLen(r); c++) if (grid[r][c] >= 0 && !seen.has(r * COLS + c)) out.push([r, c]);
  return out;
}

// Place a bubble and resolve it. Returns { popped: [[r,c,col]], dropped: [[r,c,col]], score }.
export function resolve(grid, r, c, col) {
  grid[r][c] = col;
  const grp = matchGroup(grid, r, c);
  const popped = [], dropped = [];
  if (grp.length >= 3) {
    for (const [a, b] of grp) { popped.push([a, b, grid[a][b]]); grid[a][b] = -1; }
    for (const [a, b] of floating(grid)) { dropped.push([a, b, grid[a][b]]); grid[a][b] = -1; }
  }
  return { popped, dropped, score: popScore(popped.length) + dropScore(dropped.length) };
}
export const popScore = (n) => (n >= 3 ? n * 10 + (n - 3) * 10 : 0);
export const dropScore = (n) => n * (n + 1) * 10;

export const count = (grid) => grid.reduce((s, row) => s + row.filter((v) => v >= 0).length, 0);
export function colorsLeft(grid) { const s = new Set(); for (const row of grid) for (const v of row) if (v >= 0) s.add(v); return [...s]; }
// Lowest occupied row index (or -1).
export function lowest(grid) { for (let r = ROWS - 1; r >= 0; r--) if (grid[r].some((v) => v >= 0)) return r; return -1; }
export const isLost = (grid, drop) => { const l = lowest(grid); return l >= 0 && l + drop >= DEATH; };

// Trace a shot from (x0, y0) at `angle` radians from straight up (negative = left), banking off the
// side walls. Returns { points: [[x,y]...] (start, each bank, end), cell: [r,c] | null }.
export function traceShot(grid, x0, y0, angle, R, drop = 0) {
  const FW = COLS * 2 * R, top = R + drop * ROW_H * R, hit2 = (2 * R * 0.86) ** 2, stepLen = R / 3;
  let x = x0, y = y0, dx = Math.sin(angle), dy = -Math.cos(angle);
  const pts = [[x, y]];
  for (let i = 0; i < 6000; i++) {
    x += dx * stepLen; y += dy * stepLen;
    if (x < R) { x = 2 * R - x; dx = -dx; pts.push([R, y]); }
    if (x > FW - R) { x = 2 * (FW - R) - x; dx = -dx; pts.push([FW - R, y]); }
    let stop = y <= top;
    if (!stop) {
      const r0 = Math.round((y - R) / (ROW_H * R) - drop);
      for (let r = Math.max(0, r0 - 1); r <= Math.min(ROWS - 1, r0 + 1) && !stop; r++) for (let c = 0; c < rowLen(r); c++) {
        if (grid[r][c] < 0) continue;
        const [cx, cy] = cellXY(r, c, R, drop);
        if ((cx - x) ** 2 + (cy - y) ** 2 < hit2) { stop = true; break; }
      }
    }
    if (stop) { if (y < top) y = top; pts.push([x, y]); return { points: pts, cell: snapCell(grid, x, y, R, drop) }; }
  }
  pts.push([x, y]);
  return { points: pts, cell: null };
}
