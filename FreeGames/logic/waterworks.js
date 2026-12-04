// Waterworks — pipe rotation puzzle. Pure logic (no DOM).
// A tile is a 4-bit mask of open sides: N=1 E=2 S=4 W=8. Puzzles are random
// spanning trees grown from the source, so a solution always exists; the player
// rotates tiles until every pipe is fed from the source with no open (leaking) ends.
export const N = 1, E = 2, S = 4, W = 8;
// [dx, dy, bit, opposite bit]
export const DIRS = [[0, -1, N, S], [1, 0, E, W], [0, 1, S, N], [-1, 0, W, E]];

// Rotate a mask clockwise k quarter turns (negative = counter-clockwise).
export function rot(m, k = 1) {
  k = ((k % 4) + 4) % 4;
  for (let i = 0; i < k; i++) m = ((m << 1) | (m >> 3)) & 15;
  return m;
}
// Fewest clockwise turns taking `from` to `to`, or -1 if they are different shapes.
export function turnsTo(from, to) {
  for (let k = 0; k < 4; k++) if (rot(from, k) === to) return k;
  return -1;
}
export const sameShape = (a, b) => turnsTo(a, b) >= 0;
export const bits = (m) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);

// Neighbour index of cell i in direction d (0..3), or -1 off the board.
export function neighbor(n, i, d, wrap = false) {
  let x = (i % n) + DIRS[d][0], y = ((i / n) | 0) + DIRS[d][1];
  if (wrap) { x = (x + n) % n; y = (y + n) % n; }
  else if (x < 0 || y < 0 || x >= n || y >= n) return -1;
  return y * n + x;
}

// Random spanning tree grown from the centre (randomised Prim). Degree is kept
// at 3 or less where possible (a 4-way cross can't be rotated, so it's no puzzle).
export function generate(rng, n, { wrap = false } = {}) {
  const src = ((n / 2) | 0) * n + ((n / 2) | 0);
  const sol = new Array(n * n).fill(0);
  const inTree = new Array(n * n).fill(false);
  inTree[src] = true;
  let frontier = [];
  const addEdges = (i) => { for (let d = 0; d < 4; d++) { const j = neighbor(n, i, d, wrap); if (j >= 0 && !inTree[j]) frontier.push([i, d, j]); } };
  addEdges(src);
  let count = 1;
  while (count < n * n) {
    frontier = frontier.filter((e) => !inTree[e[2]]);
    let ok = frontier.filter((e) => bits(sol[e[0]]) < 3);
    if (!ok.length) ok = frontier;
    // bias slightly toward edges from cells with few connections → longer winding runs
    const e = ok[rng.int(ok.length)];
    const [i, d, j] = e;
    sol[i] |= DIRS[d][2];
    sol[j] |= DIRS[d][3];
    inTree[j] = true; count++;
    addEdges(j);
  }
  return { n, wrap, src, sol };
}

// Water flow from the source through mutually connected pipes.
// Returns { wet: bool[], parent: int[], depth: int[], count, leaks: [[i, d]] } (leaks only for wet cells).
export function flow(cur, n, src, wrap = false) {
  const wet = new Array(n * n).fill(false), parent = new Array(n * n).fill(-1), depth = new Array(n * n).fill(-1);
  const leaks = [];
  wet[src] = true; depth[src] = 0;
  const q = [src];
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    for (let d = 0; d < 4; d++) {
      if (!(cur[i] & DIRS[d][2])) continue;
      const j = neighbor(n, i, d, wrap);
      if (j < 0 || !(cur[j] & DIRS[d][3])) { leaks.push([i, d]); continue; }
      if (!wet[j]) { wet[j] = true; parent[j] = i; depth[j] = depth[i] + 1; q.push(j); }
    }
  }
  return { wet, parent, depth, count: q.length, leaks };
}

// Solved: every tile carries water and no pipe end is open. Any arrangement that
// does this counts, not just the generated one.
export function isSolved(cur, n, src, wrap = false) {
  const f = flow(cur, n, src, wrap);
  return f.count === n * n && f.leaks.length === 0;
}

// Random rotation of every tile; never returns an already-solved board.
export function scramble(rng, sol, n, src, wrap = false) {
  const cur = sol.map((m) => rot(m, rng.int(4)));
  let guard = 0;
  while (isSolved(cur, n, src, wrap) && guard++ < 100) {
    const movable = cur.map((m, i) => (m !== 15 && m !== 0 ? i : -1)).filter((i) => i >= 0);
    const i = movable[rng.int(movable.length)];
    cur[i] = rot(cur[i], 1);
  }
  return cur;
}

// A cell that differs from the stored solution (prefers `prefer` if it is wrong), or -1.
export function hintCell(cur, sol, prefer = -1) {
  if (prefer >= 0 && cur[prefer] !== sol[prefer]) return prefer;
  for (let i = 0; i < cur.length; i++) if (cur[i] !== sol[i]) return i;
  return -1;
}

// Full new puzzle.
export function newPuzzle(rng, n, wrap = false) {
  const g = generate(rng, n, { wrap });
  return { n, wrap, src: g.src, sol: g.sol, cur: scramble(rng, g.sol, n, g.src, wrap) };
}
