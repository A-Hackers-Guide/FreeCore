// Hexbridge rules + computer player (pure, no DOM).
// Board: rhombus of n×n hexagonal cells, index = r * n + c. Cell values: 0 empty, 1 / 2 players.
// Player 1 links the top row (r = 0) to the bottom row (r = n-1); player 2 links the left
// column (c = 0) to the right column (c = n-1). A full board always has exactly one winner.
// Swap rule: after the very first stone, player 2 may swap — the stone is mirrored across the
// long diagonal ((r, c) → (c, r)) and becomes player 2's, then player 1 moves again.

export const DIRS = [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]];
export const SWAP = -1;

const nbCache = new Map();
export function neighbors(n) {
  let nb = nbCache.get(n);
  if (nb) return nb;
  nb = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const l = [];
    for (const [dr, dc] of DIRS) { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < n && cc >= 0 && cc < n) l.push(rr * n + cc); }
    nb.push(l);
  }
  nbCache.set(n, nb);
  return nb;
}

export const newBoard = (n) => new Int8Array(n * n);

// Is cell i on player p's first / second edge?
const startEdge = (n, p, i) => (p === 1 ? (i / n | 0) === 0 : i % n === 0);
const endEdge = (n, p, i) => (p === 1 ? (i / n | 0) === n - 1 : i % n === n - 1);

// Returns { player, chain: [cells of a shortest connecting path] } or null.
export function winner(board, n) {
  for (const p of [1, 2]) {
    const chain = connection(board, n, p);
    if (chain) return { player: p, chain };
  }
  return null;
}
function connection(board, n, p) {
  const nb = neighbors(n), prev = new Int32Array(n * n).fill(-2), q = [];
  for (let k = 0; k < n; k++) { const i = p === 1 ? k : k * n; if (board[i] === p) { prev[i] = -1; q.push(i); } }
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    if (endEdge(n, p, i)) { const chain = []; for (let j = i; j !== -1; j = prev[j]) chain.push(j); return chain.reverse(); }
    for (const j of nb[i]) if (prev[j] === -2 && board[j] === p) { prev[j] = i; q.push(j); }
  }
  return null;
}
// Fast check used by playouts on a full board: does player 1 connect?
function p1Connects(board, n, nb, seen, stack) {
  seen.fill(0);
  let sp = 0;
  for (let c = 0; c < n; c++) if (board[c] === 1) { seen[c] = 1; stack[sp++] = c; }
  while (sp) {
    const i = stack[--sp];
    if (i >= n * (n - 1)) return true;
    const l = nb[i];
    for (let k = 0; k < l.length; k++) { const j = l[k]; if (!seen[j] && board[j] === 1) { seen[j] = 1; stack[sp++] = j; } }
  }
  return false;
}

// Replay a move list (cells, or SWAP) → { board, turn }.
export function replay(n, moves) {
  const board = newBoard(n);
  let turn = 1;
  for (const m of moves) {
    if (m === SWAP) { const i = board.findIndex((v) => v === 1); board[i] = 0; const r = i / n | 0, c = i % n; board[c * n + r] = 2; turn = 1; }
    else { board[m] = turn; turn = 3 - turn; }
  }
  return { board, turn };
}
export const canSwap = (moves, swapRule) => swapRule && moves.length === 1 && moves[0] !== SWAP;

/* ---------------------------------------------------------------- AI */

// Should the computer (as player 2) swap the opening stone? Central stones are strong.
export function wantSwap(board, n) {
  const i = board.findIndex((v) => v === 1);
  if (i < 0) return false;
  const r = i / n | 0, c = i % n, m = (n - 1) / 2;
  const dr = r - m, dc = c - m, dist = (Math.abs(dr) + Math.abs(dc) + Math.abs(dr + dc)) / 2;
  return r > 0 && r < n - 1 && dist <= n / 3;
}

// Bridge / edge-template repair: the opponent just played into one of the two links of a bridge
// between two of our stones (or a stone and our edge) → answer in the other link.
export function bridgeReply(board, n, p, last) {
  if (last == null || last < 0 || board[last] !== 3 - p) return -1;
  const nb = neighbors(n);
  const lr = last / n | 0, lc = last % n;
  for (const a of nb[last]) {
    if (board[a] !== p) continue;
    for (const x of nb[last]) {
      if (x === a || board[x] !== 0) continue;
      if (!nb[a].includes(x)) continue;
      // last and x are the two common neighbours of a and some b
      for (const b of nb[x]) {
        if (b === a || b === last || board[b] !== p || nb[a].includes(b)) continue;
        if (nb[last].includes(b)) return x;
      }
      // edge template: a on the second line, last and x both on our edge row
      const ar = a / n | 0, ac = a % n, xr = x / n | 0, xc = x % n;
      if (p === 1 && ((ar === 1 && lr === 0 && xr === 0) || (ar === n - 2 && lr === n - 1 && xr === n - 1))) return x;
      if (p === 2 && ((ac === 1 && lc === 0 && xc === 0) || (ac === n - 2 && lc === n - 1 && xc === n - 1))) return x;
    }
  }
  return -1;
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

// Flat "all moves as first" Monte-Carlo: fill the board randomly many times and score each empty
// cell by how often the side to move wins when it owns that cell.
function amaf(board, n, p, rng, { playouts = 1e9, ms = 200 } = {}) {
  const N = n * n, nb = neighbors(n), empties = [];
  for (let i = 0; i < N; i++) if (!board[i]) empties.push(i);
  const plays = new Float64Array(N), wins = new Float64Array(N);
  const work = Int8Array.from(board), seen = new Uint8Array(N), stack = new Int32Array(N), order = empties.slice();
  const t0 = now();
  for (let it = 0; it < playouts; it++) {
    if ((it & 31) === 0 && now() - t0 > ms) break;
    for (let k = order.length - 1; k > 0; k--) { const j = (rng() * (k + 1)) | 0; const t = order[k]; order[k] = order[j]; order[j] = t; }
    for (let k = 0; k < order.length; k++) work[order[k]] = k & 1 ? 3 - p : p;
    const w = p1Connects(work, n, nb, seen, stack) ? 1 : 2;
    for (let k = 0; k < order.length; k += 2) { const i = order[k]; plays[i]++; if (w === p) wins[i]++; }
  }
  return empties.map((i) => ({ i, v: plays[i] ? wins[i] / plays[i] : 0 })).sort((a, b) => b.v - a.v);
}

// Bridge table for playouts: for each cell x, the bridges it is a carrier of:
// [a, b, d] = stones a and b (b = -1 / -2: player 1's / player 2's edge) whose other carrier is d.
const bridgeCache = new Map();
export function bridges(n) {
  let T = bridgeCache.get(n);
  if (T) return T;
  const nb = neighbors(n), N = n * n;
  T = Array.from({ length: N }, () => []);
  for (let a = 0; a < N; a++) {
    const two = new Set();
    for (const x of nb[a]) for (const b of nb[x]) if (b !== a && !nb[a].includes(b)) two.add(b);
    for (const b of two) {
      if (b < a) continue;
      const common = nb[a].filter((x) => nb[b].includes(x));
      if (common.length !== 2) continue;
      T[common[0]].push([a, b, common[1]]); T[common[1]].push([a, b, common[0]]);
    }
    // edge templates: a stone on the second line + its two neighbours on the edge
    const r = a / n | 0, c = a % n;
    const edge = (cells, owner) => { if (cells.length === 2 && cells.every((x) => x >= 0)) { T[cells[0]].push([a, owner, cells[1]]); T[cells[1]].push([a, owner, cells[0]]); } };
    const at = (rr, cc) => (rr >= 0 && rr < n && cc >= 0 && cc < n ? rr * n + cc : -9);
    if (r === 1) edge([at(0, c), at(0, c + 1)], -1);
    if (r === n - 2) edge([at(n - 1, c - 1), at(n - 1, c)], -1);
    if (c === 1) edge([at(r, 0), at(r + 1, 0)], -2);
    if (c === n - 2) edge([at(r - 1, n - 1), at(r, n - 1)], -2);
  }
  bridgeCache.set(n, T);
  return T;
}
// Fill the empty cells `rest[0..m)` alternately starting with `pl`, in random order, except that
// a stone played into one of the opponent's bridges is answered in the other carrier.
function fillBridged(work, rest, m, pl, rng, T, pos) {
  for (let k = m - 1; k > 0; k--) { const j = (rng() * (k + 1)) | 0; const t = rest[k]; rest[k] = rest[j]; rest[j] = t; }
  for (let k = 0; k < m; k++) pos[rest[k]] = k;
  for (let k = 0; k < m; k++) {
    const cell = rest[k], who = k & 1 ? 3 - pl : pl;
    work[cell] = who;
    if (k + 1 >= m) break;
    const y = 3 - who, L = T[cell];
    for (let q = 0; q < L.length; q++) {
      const e = L[q], a = e[0], b = e[1], d = e[2];
      if (work[d] || work[a] !== y) continue;
      if (b >= 0 ? work[b] !== y : (b === -1 ? y !== 1 : y !== 2)) continue;
      const pd = pos[d];
      if (pd > k + 1) { const t = rest[k + 1]; rest[k + 1] = d; rest[pd] = t; pos[t] = pd; pos[d] = k + 1; }
      break;
    }
  }
}

// MCTS with RAVE. Tree nodes keep per-child statistics in typed arrays. The root is seeded with
// a quick all-moves-as-first estimate (virtual visits) and playouts keep bridges connected.
function mcts(board, n, p, rng, ms) {
  const N = n * n, nb = neighbors(n), seen = new Uint8Array(N), stack = new Int32Array(N), T = bridges(n), pos = new Int32Array(N);
  const work = new Int8Array(N), owner = new Int8Array(N);
  const mk = (b) => {
    const cells = [];
    for (let i = 0; i < N; i++) if (!b[i]) cells.push(i);
    const k = cells.length;
    return { cells, N: new Float32Array(k), W: new Float32Array(k), AN: new Float32Array(k), AW: new Float32Array(k), kids: new Array(k).fill(null), visits: 0 };
  };
  const root = mk(board);
  if (!root.cells.length) return -1;
  // prior: a slice of the budget on flat AMAF, then 8 virtual visits per cell at that win rate
  const pri = amaf(board, n, p, rng, { ms: ms * 0.15 });
  const pv = new Float64Array(N); for (const e of pri) pv[e.i] = e.v;
  for (let j = 0; j < root.cells.length; j++) { root.N[j] = 8; root.W[j] = 8 * pv[root.cells[j]]; root.visits += 8; }
  const B = 300; // RAVE equivalence parameter
  const t0 = now();
  const path = [], pathIdx = [], pathPlayer = [];
  const rest = new Int32Array(N);
  let iters = 0;
  while ((iters & 15) !== 0 || now() - t0 < ms) {
    iters++;
    work.set(board);
    let node = root, pl = p;
    path.length = 0; pathIdx.length = 0; pathPlayer.length = 0;
    // selection
    while (true) {
      const k = node.cells.length;
      let best = -1, bv = -1;
      const lv = Math.log(node.visits + 1);
      for (let j = 0; j < k; j++) {
        const c = node.cells[j];
        if (work[c]) continue;
        const n1 = node.N[j], an = node.AN[j];
        const q = n1 ? node.W[j] / n1 : 0.5, aq = an ? node.AW[j] / an : 0.5;
        const beta = an / (an + n1 + (an * n1) / B + 1e-9);
        const v = (1 - beta) * q + beta * aq + 0.25 * Math.sqrt(lv / (n1 + 1)) + rng() * 1e-6;
        if (v > bv) { bv = v; best = j; }
      }
      if (best < 0) break;
      path.push(node); pathIdx.push(best); pathPlayer.push(pl);
      work[node.cells[best]] = pl;
      const child = node.kids[best];
      pl = 3 - pl;
      if (!child) {
        if (node.N[best] >= (node === root ? 10 : 2)) node.kids[best] = mk(work);
        break;
      }
      node = child;
    }
    // playout: fill the rest at random, answering bridge intrusions
    let m = 0;
    for (let i = 0; i < N; i++) if (!work[i]) rest[m++] = i;
    fillBridged(work, rest, m, pl, rng, T, pos);
    const w = p1Connects(work, n, nb, seen, stack) ? 1 : 2;
    owner.set(work);
    // backpropagate (with AMAF over cells owned by the mover at each level)
    for (let d = path.length - 1; d >= 0; d--) {
      const nd = path[d], j = pathIdx[d], mover = pathPlayer[d], win = w === mover ? 1 : 0;
      nd.visits++; nd.N[j]++; nd.W[j] += win;
      for (let q = 0; q < nd.cells.length; q++) if (owner[nd.cells[q]] === mover) { nd.AN[q]++; nd.AW[q] += win; }
    }
  }
  let best = 0;
  for (let j = 1; j < root.cells.length; j++) if (root.N[j] > root.N[best]) best = j;
  return root.cells[best];
}

// Pick a move for player p. level 0 easy, 1 normal, 2 hard. Always returns an empty cell (or -1 if full).
export function bestMove(board, n, p, level, rng, { ms, last } = {}) {
  const empties = [];
  for (let i = 0; i < n * n; i++) if (!board[i]) empties.push(i);
  if (!empties.length) return -1;
  // immediate win
  for (const i of empties) { board[i] = p; const w = connection(board, n, p); board[i] = 0; if (w) return i; }
  if (level === 0) {
    const ranked = amaf(board, n, p, rng, { playouts: 160, ms: ms ?? 120 });
    const top = ranked.slice(0, Math.min(ranked.length, rng() < 0.4 ? 10 : 3));
    return top[(rng() * top.length) | 0].i;
  }
  // block an immediate loss
  for (const i of empties) { board[i] = 3 - p; const w = connection(board, n, 3 - p); board[i] = 0; if (w) return i; }
  const br = bridgeReply(board, n, p, last);
  if (br >= 0) return br;
  if (level === 1) return amaf(board, n, p, rng, { ms: ms ?? 220 })[0].i;
  const m = mcts(board, n, p, rng, ms ?? 1200);
  return m >= 0 ? m : empties[0];
}

// Thinking time (ms) per level; Hard searches much longer (in the worker) and uses bridge-aware playouts.
export const thinkTime = (level) => [120, 300, 1400][Math.max(0, Math.min(2, level))];

// Entry point for the shared worker (lib/worker.js).
export const workerApi = {
  bestMove(cells, n, p, level, seed, { last, ms } = {}) {
    const board = Int8Array.from(cells);
    let a = seed >>> 0;
    const rng = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return bestMove(board, n, p, level, rng, { last, ms: ms ?? thinkTime(level) });
  },
};
