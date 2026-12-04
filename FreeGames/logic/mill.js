// Mill Stones (nine men's morris) — pure rules + alpha-beta AI. No DOM.
// Points 0..23: ring r (0 outer, 1 middle, 2 inner) × k (0..7 clockwise from the top-left corner).
// Even k are corners, odd k are mid-sides; mid-sides connect to the neighbouring rings.
// state = { board: [24] 0|1|2, turn: 1|2, hand: [_, n1, n2], quiet: moves since the last mill, ply }
// A move is { from: -1 (place) | point, to: point, remove: -1 | point } — the removal is part of the move.

export const N = 24;
export const DRAW_AFTER = 50; // moves in a row without a mill (after placing) → draw
export const GRID = Array.from({ length: N }, (_, i) => {
  const r = Math.floor(i / 8), k = i % 8, lo = r, hi = 6 - r, mid = 3;
  return [[lo, lo], [mid, lo], [hi, lo], [hi, mid], [hi, hi], [mid, hi], [lo, hi], [lo, mid]][k];
});
export const ADJ = Array.from({ length: N }, (_, i) => {
  const r = Math.floor(i / 8), k = i % 8, out = [r * 8 + ((k + 1) % 8), r * 8 + ((k + 7) % 8)];
  if (k % 2) { if (r > 0) out.push(i - 8); if (r < 2) out.push(i + 8); }
  return out.sort((a, b) => a - b);
});
export const MILLS = [];
for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k += 2) MILLS.push([r * 8 + k, r * 8 + k + 1, r * 8 + ((k + 2) % 8)]);
for (let k = 1; k < 8; k += 2) MILLS.push([k, k + 8, k + 16]);
export const MILLS_AT = Array.from({ length: N }, (_, i) => MILLS.filter((m) => m.includes(i)));
// Edges (for drawing): each adjacent pair once.
export const EDGES = [];
for (let i = 0; i < N; i++) for (const j of ADJ[i]) if (j > i) EDGES.push([i, j]);

export function newGame() { return { board: new Array(N).fill(0), turn: 1, hand: [0, 9, 9], quiet: 0, ply: 0 }; }
export const clone = (s) => ({ ...s, board: s.board.slice(), hand: s.hand.slice() });
export const count = (s, p) => s.board.reduce((n, v) => n + (v === p ? 1 : 0), 0);
export const total = (s, p) => count(s, p) + s.hand[p];
export const placing = (s, p = s.turn) => s.hand[p] > 0;
export const flying = (s, p = s.turn) => s.hand[p] === 0 && count(s, p) === 3;
export const phaseOf = (s, p = s.turn) => (placing(s, p) ? "place" : flying(s, p) ? "fly" : "move");
// Is point i part of a mill of colour p on board b?
export const inMill = (b, i, p = b[i]) => p !== 0 && MILLS_AT[i].some((m) => m.every((j) => b[j] === p));
// Number of mills the stone now standing on i belongs to.
export const millsAt = (b, i) => MILLS_AT[i].filter((m) => m.every((j) => b[j] === b[i])).length;
// Enemy stones that may be removed: those not in a mill, unless every one is.
export function removable(b, enemy) {
  const all = [], free = [];
  for (let i = 0; i < N; i++) if (b[i] === enemy) { all.push(i); if (!inMill(b, i, enemy)) free.push(i); }
  return free.length ? free : all;
}
// Steps (from, to) without removal for the player to move.
export function steps(s, p = s.turn) {
  const b = s.board, out = [];
  if (s.hand[p] > 0) { for (let i = 0; i < N; i++) if (!b[i]) out.push([-1, i]); return out; }
  const fly = count(s, p) === 3;
  for (let i = 0; i < N; i++) {
    if (b[i] !== p) continue;
    if (fly) { for (let j = 0; j < N; j++) if (!b[j]) out.push([i, j]); }
    else for (const j of ADJ[i]) if (!b[j]) out.push([i, j]);
  }
  return out;
}
// Would moving from → to (from -1 = place) form a mill for p?
export function formsMill(b, from, to, p) {
  return MILLS_AT[to].some((m) => m.every((j) => (j === to ? true : j === from ? false : b[j] === p)));
}
export function legalMoves(s) {
  const p = s.turn, e = 3 - p, out = [];
  if (winner(s)) return out;
  for (const [from, to] of steps(s, p)) {
    if (formsMill(s.board, from, to, p)) {
      const b = s.board.slice(); if (from >= 0) b[from] = 0; b[to] = p;
      for (const r of removable(b, e)) out.push({ from, to, remove: r });
    } else out.push({ from, to, remove: -1 });
  }
  return out;
}
export const sameMove = (a, b) => a.from === b.from && a.to === b.to && a.remove === b.remove;
export const isLegal = (s, m) => legalMoves(s).some((x) => sameMove(x, m));
// Apply a (legal) move, returning a new state.
export function apply(s, m) {
  const t = clone(s), p = s.turn;
  if (m.from < 0) t.hand[p]--; else t.board[m.from] = 0;
  t.board[m.to] = p;
  if (m.remove >= 0) { t.board[m.remove] = 0; t.quiet = 0; }
  else if (s.hand[1] === 0 && s.hand[2] === 0) t.quiet++;
  t.turn = 3 - p; t.ply++;
  return t;
}
// 0 = playing, 1 / 2 = that player won, 3 = draw. Checked for the player to move.
export function winner(s) {
  const p = s.turn, e = 3 - p;
  if (total(s, e) < 3) return p;
  if (total(s, p) < 3) return e;
  if (s.quiet >= DRAW_AFTER) return 3;
  if (s.hand[p] === 0 && !steps(s, p).length) return e;
  return 0;
}

/* ------------------------------------------------------------------ AI */
function evaluate(s, p) {
  const e = 3 - p, b = s.board;
  let v = (total(s, p) - total(s, e)) * 1000;
  let twos = 0, mills = 0;
  for (const m of MILLS) {
    let a = 0, c = 0, z = 0;
    for (const j of m) { if (b[j] === p) a++; else if (b[j] === e) c++; else z++; }
    if (a === 3) mills++; else if (c === 3) mills--;
    else if (a === 2 && z === 1) twos++; else if (c === 2 && z === 1) twos--;
  }
  v += mills * 40 + twos * 55;
  // mobility: free neighbours of each side's stones (being boxed in loses once placing ends)
  let mob = 0;
  for (let i = 0; i < N; i++) if (b[i]) { let f = 0; for (const j of ADJ[i]) if (!b[j]) f++; mob += b[i] === p ? f : -f; }
  const fp = flying(s, p), fe = flying(s, e);
  if (!fp && !fe) v += mob * (s.hand[p] || s.hand[e] ? 6 : 14);
  // corners of the middle ring / mid-sides are stronger spots during placing
  for (let i = 0; i < N; i++) if (b[i]) v += (b[i] === p ? 1 : -1) * (ADJ[i].length - 2) * 6;
  return v;
}
function order(s, ms) {
  // captures first, then moves that build twos
  return ms.map((m) => [m, (m.remove >= 0 ? 1000 : 0) + ADJ[m.to].length]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
}
// Best move for the player to move. level 0 easy, 1 normal, 2 hard.
export function aiMove(s, level = 1, rng = Math.random, { budget, depth: depthOpt } = {}) {
  const moves = legalMoves(s);
  if (!moves.length) return null;
  if (moves.length === 1) return moves[0];
  if (level <= 0 && rng() < 0.35) return moves[Math.floor(rng() * moves.length)];
  const maxDepth = depthOpt ?? [1, 3, 6][level] ?? 3;
  const limit = budget ?? [3000, 40000, 250000][level] ?? 40000;
  const me = s.turn;
  let nodes = 0, abort = false;
  function search(t, depth, alpha, beta, ply) {
    if (++nodes > limit) { abort = true; return 0; }
    const w = winner(t);
    if (w) return w === 3 ? 0 : w === t.turn ? 100000 - ply : -100000 + ply;
    if (depth <= 0) return evaluate(t, t.turn);
    let best = -Infinity;
    for (const m of order(t, legalMoves(t))) {
      const v = -search(apply(t, m), depth - 1, -beta, -alpha, ply + 1);
      if (abort) return 0;
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }
  let bestMoves = [moves[0]], prevOrder = order(s, moves);
  for (let d = 1; d <= maxDepth; d++) {
    let alpha = -Infinity, bestV = -Infinity, cand = [];
    const scored = [];
    for (const m of prevOrder) {
      const v = -search(apply(s, m), d - 1, -Infinity, -alpha + 1, 1);
      if (abort) break;
      scored.push([m, v]);
      if (v > bestV) { bestV = v; cand = [m]; } else if (v === bestV) cand.push(m);
      if (v > alpha) alpha = v;
    }
    if (abort && d > 1) break;
    if (cand.length) bestMoves = cand;
    prevOrder = scored.sort((a, b) => b[1] - a[1]).map((x) => x[0]).concat(prevOrder.filter((m) => !scored.some((x) => x[0] === m)));
    if (abort || Math.abs(bestV) > 50000) break;
  }
  void me;
  return bestMoves[Math.floor(rng() * bestMoves.length)];
}
