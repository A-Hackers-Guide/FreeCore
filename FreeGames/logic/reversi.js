// Flipside (reversi-style rules) — pure logic + alpha-beta AI. No DOM.
// Board: 64 cells, 0 empty, 1 dark (moves first), 2 light.
const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
export function newBoard() { const b = Array(64).fill(0); b[27] = 2; b[28] = 1; b[35] = 1; b[36] = 2; return b; }
// Discs flipped by playing p at sq (empty array = illegal).
export function flips(b, p, sq) {
  if (b[sq]) return [];
  const o = 3 - p, r = sq >> 3, c = sq & 7, out = [];
  for (const [dr, dc] of DIRS) {
    const line = [];
    let rr = r + dr, cc = c + dc;
    while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === o) { line.push(rr * 8 + cc); rr += dr; cc += dc; }
    if (line.length && rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === p) out.push(...line);
  }
  return out;
}
export function legalMoves(b, p) { const out = []; for (let i = 0; i < 64; i++) if (!b[i] && flips(b, p, i).length) out.push(i); return out; }
export function applyMove(b, p, sq) {
  const f = flips(b, p, sq);
  if (!f.length) return null;
  const nb = b.slice(); nb[sq] = p; for (const i of f) nb[i] = p;
  return nb;
}
export const count = (b) => b.reduce((a, v) => (v && a[v - 1]++, a), [0, 0]);
// → { over, winner: 1|2|0, counts } ; next player to move (handles passes)
export function nextTurn(b, justMoved) {
  const o = 3 - justMoved;
  if (legalMoves(b, o).length) return { turn: o, passed: false, over: false };
  if (legalMoves(b, justMoved).length) return { turn: justMoved, passed: true, over: false };
  const [d, l] = count(b);
  return { over: true, winner: d > l ? 1 : l > d ? 2 : 0, counts: [d, l] };
}
const W = [
  120, -20, 20, 5, 5, 20, -20, 120, -20, -40, -5, -5, -5, -5, -40, -20, 20, -5, 15, 3, 3, 15, -5, 20, 5, -5, 3, 3, 3, 3, -5, 5,
  5, -5, 3, 3, 3, 3, -5, 5, 20, -5, 15, 3, 3, 15, -5, 20, -20, -40, -5, -5, -5, -5, -40, -20, 120, -20, 20, 5, 5, 20, -20, 120,
];
const CORNERS = [[0, 1, 8, 9], [7, 6, 15, 14], [56, 57, 48, 49], [63, 62, 55, 54]];
function evaluate(b, p) {
  const o = 3 - p;
  let s = 0, empties = 0;
  for (let i = 0; i < 64; i++) { if (b[i] === p) s += W[i]; else if (b[i] === o) s -= W[i]; else empties++; }
  // once a corner is taken its neighbours stop being dangerous
  for (const [c, ...n] of CORNERS) if (b[c]) for (const x of n) { if (b[x] === p) s -= W[x]; else if (b[x] === o) s += W[x]; }
  const mob = legalMoves(b, p).length - legalMoves(b, o).length;
  s += mob * 6;
  if (empties < 14) { const [a, d] = count(b); s += (p === 1 ? a - d : d - a) * (14 - empties); }
  return s;
}
function negamax(b, p, depth, alpha, beta, passed) {
  const moves = legalMoves(b, p);
  if (!moves.length) {
    if (passed) { const [a, d] = count(b); const diff = p === 1 ? a - d : d - a; return diff * 1000; }
    return -negamax(b, 3 - p, depth, -beta, -alpha, true);
  }
  if (depth <= 0) return evaluate(b, p);
  moves.sort((x, y) => W[y] - W[x]);
  let best = -Infinity;
  for (const m of moves) {
    const v = -negamax(applyMove(b, p, m), 3 - p, depth - 1, -beta, -alpha, false);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}
export function bestMove(b, p, depth = 4, rng = Math.random, noise = 0) {
  const moves = legalMoves(b, p);
  if (moves.length <= 1) return moves[0] ?? -1;
  const empties = b.filter((v) => !v).length;
  const d = depth >= 4 && empties <= 10 ? empties : depth; // exact endgame on strong levels
  let best = -Infinity, pick = [];
  for (const m of moves) {
    const v = -negamax(applyMove(b, p, m), 3 - p, d - 1, -Infinity, Infinity, false) + (noise ? (rng() - 0.5) * noise : 0);
    if (v > best) { best = v; pick = [m]; } else if (v === best) pick.push(m);
  }
  return pick[Math.floor(rng() * pick.length)];
}
