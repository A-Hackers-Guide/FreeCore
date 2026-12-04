// Lantern Maze — perfect-maze generators (recursive backtracker, Prim's,
// Wilson's loop-erased walks), a BFS solver and the level builder. Pure.
// A maze is { w, h, cells: Uint8Array } where each cell holds the bits of
// its OPEN sides: N=1, E=2, S=4, W=8.
import { mulberry32 } from "../lib/rng.js";

export const N = 1, E = 2, S = 4, Wb = 8;
export const DIRS = [
  { bit: N, dx: 0, dy: -1, opp: S, name: "up" },
  { bit: E, dx: 1, dy: 0, opp: Wb, name: "right" },
  { bit: S, dx: 0, dy: 1, opp: N, name: "down" },
  { bit: Wb, dx: -1, dy: 0, opp: E, name: "left" },
];
export const DIR_BY_NAME = Object.fromEntries(DIRS.map((d) => [d.name, d]));
export const ALGOS = ["backtracker", "prim", "wilson"];
export const ALGO_NAMES = { backtracker: "Winding tunnels", prim: "Branching roots", wilson: "Even wander" };
// Grid size per difficulty (square so a seed gives the same maze on every screen).
export const SIZES = [13, 19, 27];

const blank = (w, h) => ({ w, h, cells: new Uint8Array(w * h) });
function carve(m, i, d) {
  const x = i % m.w, y = (i / m.w) | 0, j = (y + d.dy) * m.w + x + d.dx;
  m.cells[i] |= d.bit; m.cells[j] |= d.opp;
  return j;
}
function inside(m, x, y) { return x >= 0 && y >= 0 && x < m.w && y < m.h; }
function around(m, i) {
  const x = i % m.w, y = (i / m.w) | 0, out = [];
  for (const d of DIRS) if (inside(m, x + d.dx, y + d.dy)) out.push([d, (y + d.dy) * m.w + x + d.dx]);
  return out;
}

export function backtracker(rng, w, h) {
  const m = blank(w, h), seen = new Uint8Array(w * h);
  const stack = [rng.int(w * h)];
  seen[stack[0]] = 1;
  while (stack.length) {
    const i = stack[stack.length - 1];
    const opts = around(m, i).filter(([, j]) => !seen[j]);
    if (!opts.length) { stack.pop(); continue; }
    const [d, j] = opts[rng.int(opts.length)];
    carve(m, i, d); seen[j] = 1; stack.push(j);
  }
  return m;
}

export function prim(rng, w, h) {
  const m = blank(w, h), inMaze = new Uint8Array(w * h);
  const frontier = [], inFront = new Uint8Array(w * h);
  const add = (i) => { inMaze[i] = 1; for (const [, j] of around(m, i)) if (!inMaze[j] && !inFront[j]) { inFront[j] = 1; frontier.push(j); } };
  add(rng.int(w * h));
  while (frontier.length) {
    const k = rng.int(frontier.length), i = frontier[k];
    frontier[k] = frontier[frontier.length - 1]; frontier.pop();
    const links = around(m, i).filter(([, j]) => inMaze[j]);
    const [d] = links[rng.int(links.length)];
    carve(m, i, d);
    add(i);
  }
  return m;
}

export function wilson(rng, w, h) {
  const m = blank(w, h), n = w * h, inMaze = new Uint8Array(n);
  inMaze[rng.int(n)] = 1;
  let remaining = n - 1;
  const next = new Int32Array(n).fill(-1), nextDir = new Array(n);
  const unvisited = [];
  for (let i = 0; i < n; i++) if (!inMaze[i]) unvisited.push(i);
  rng.shuffle(unvisited);
  for (const start of unvisited) {
    if (inMaze[start]) continue;
    // random walk until we hit the maze; remembering only the last exit from each cell erases loops
    let i = start;
    while (!inMaze[i]) {
      const opts = around(m, i);
      const [d, j] = opts[rng.int(opts.length)];
      next[i] = j; nextDir[i] = d; i = j;
    }
    i = start;
    while (!inMaze[i]) { inMaze[i] = 1; remaining--; const j = carve(m, i, nextDir[i]); i = j; }
  }
  return m;
}

export function generate(algo, rng, w, h) {
  const f = algo === "prim" ? prim : algo === "wilson" ? wilson : backtracker;
  const m = f(rng, w, h);
  m.algo = algo;
  return m;
}

export function openNeighbors(m, i) {
  const x = i % m.w, y = (i / m.w) | 0, out = [];
  for (const d of DIRS) if (m.cells[i] & d.bit) out.push((y + d.dy) * m.w + x + d.dx);
  return out;
}
export const canMove = (m, i, dirName) => !!(m.cells[i] & DIR_BY_NAME[dirName].bit);
export function step(m, i, dirName) { const d = DIR_BY_NAME[dirName]; return i + d.dy * m.w + d.dx; }

// BFS distances from a cell (-1 = unreachable).
export function distances(m, from) {
  const dist = new Int32Array(m.w * m.h).fill(-1), q = [from];
  dist[from] = 0;
  for (let k = 0; k < q.length; k++) { const i = q[k]; for (const j of openNeighbors(m, i)) if (dist[j] < 0) { dist[j] = dist[i] + 1; q.push(j); } }
  return dist;
}
// Shortest path a → b as a list of cell indices (inclusive), or null.
export function solve(m, a, b) {
  const prev = new Int32Array(m.w * m.h).fill(-1), q = [a];
  prev[a] = a;
  for (let k = 0; k < q.length; k++) {
    const i = q[k];
    if (i === b) break;
    for (const j of openNeighbors(m, i)) if (prev[j] < 0) { prev[j] = i; q.push(j); }
  }
  if (prev[b] < 0) return null;
  const path = [b];
  while (path[path.length - 1] !== a) path.push(prev[path[path.length - 1]]);
  return path.reverse();
}
// Perfect maze = every cell reachable and exactly cells-1 passages (no loops).
export function passageCount(m) {
  let c = 0;
  for (let i = 0; i < m.cells.length; i++) { if (m.cells[i] & E) c++; if (m.cells[i] & S) c++; }
  return c;
}
export function isPerfect(m) {
  // walls on the border must be closed and both sides of every passage must agree
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const i = y * m.w + x, c = m.cells[i];
    for (const d of DIRS) if (c & d.bit) { if (!inside(m, x + d.dx, y + d.dy)) return false; if (!(m.cells[(y + d.dy) * m.w + x + d.dx] & d.opp)) return false; }
  }
  return passageCount(m) === m.w * m.h - 1 && distances(m, 0).every((d) => d >= 0);
}
export const dirBetween = (m, a, b) => DIRS.find((d) => a + d.dy * m.w + d.dx === b && (m.cells[a] & d.bit))?.name || null;

// Build a level: maze + start (top-left corner) + exit (farthest cell) + fireflies.
export function makeLevel(seed, diff) {
  const size = SIZES[diff] ?? SIZES[1];
  const rng = mulberry32(((seed >>> 0) ^ Math.imul(size, 0x9e3779b1)) >>> 0);
  const algo = ALGOS[rng.int(ALGOS.length)];
  const m = generate(algo, rng, size, size);
  const start = 0;
  const dist = distances(m, start);
  let exit = 0;
  for (let i = 0; i < dist.length; i++) if (dist[i] > dist[exit] || (dist[i] === dist[exit] && i > exit)) exit = i;
  const nFlies = [5, 8, 12][diff] ?? 8;
  const flies = [];
  const pool = [];
  for (let i = 0; i < dist.length; i++) if (i !== start && i !== exit && dist[i] > 3) pool.push(i);
  rng.shuffle(pool);
  for (const i of pool) { if (flies.length >= nFlies) break; if (flies.every((f) => Math.abs((f % size) - (i % size)) + Math.abs(((f / size) | 0) - ((i / size) | 0)) > 3)) flies.push(i); }
  return { maze: m, algo, size, start, exit, flies, par: dist[exit] };
}
