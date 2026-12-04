// Checkers (American / English draughts rules) — pure logic + alpha-beta AI. No DOM.
// Board: 64 cells (index r*8+c, row 0 at the top). Playable squares have (r+c) odd.
// 0 empty · 1 player-1 man (moves up) · 2 player-2 man (moves down) · 3 / 4 their kings.
// Move: { path: [from, ..., to], caps: [captured squares] }. Captures are compulsory and
// a jump sequence must continue while possible; a man reaching the far row is crowned and stops.
export const owner = (v) => (v === 1 || v === 3 ? 1 : v === 2 || v === 4 ? 2 : 0);
export const isKing = (v) => v >= 3;
export const DRAW_PLIES = 80; // 40 moves each without a capture or a man move

export function newBoard() {
  const b = Array(64).fill(0);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2) { if (r < 3) b[r * 8 + c] = 2; else if (r > 4) b[r * 8 + c] = 1; }
  return b;
}
export const newGame = () => ({ board: newBoard(), turn: 1, quiet: 0 });
const dirsFor = (v) => (isKing(v) ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : owner(v) === 1 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]]);
const lastRow = (p) => (p === 1 ? 0 : 7);

function jumps(b, sq, piece, path, caps, out) {
  const r = sq >> 3, c = sq & 7, me = owner(piece);
  let found = false;
  for (const [dr, dc] of dirsFor(piece)) {
    const mr = r + dr, mc = c + dc, lr = r + 2 * dr, lc = c + 2 * dc;
    if (lr < 0 || lr > 7 || lc < 0 || lc > 7) continue;
    const mid = mr * 8 + mc, land = lr * 8 + lc;
    const o = owner(b[mid]);
    if (!o || o === me || caps.includes(mid) || b[land] !== 0) continue;
    found = true;
    const promote = !isKing(piece) && lr === lastRow(me);
    b[sq] = 0; b[land] = piece;
    if (promote) out.push({ path: [...path, land], caps: [...caps, mid] });
    else jumps(b, land, piece, [...path, land], [...caps, mid], out);
    b[land] = 0; b[sq] = piece;
  }
  if (!found && caps.length) out.push({ path, caps });
}
export function legalMoves(b, p) {
  const caps = [], simple = [];
  for (let sq = 0; sq < 64; sq++) {
    const v = b[sq];
    if (owner(v) !== p) continue;
    jumps(b, sq, v, [sq], [], caps);
    if (caps.length) continue;
    const r = sq >> 3, c = sq & 7;
    for (const [dr, dc] of dirsFor(v)) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && b[nr * 8 + nc] === 0) simple.push({ path: [sq, nr * 8 + nc], caps: [] });
    }
  }
  return caps.length ? caps : simple;
}
// Returns a new board.
export function applyMove(b, m) {
  const nb = b.slice();
  const from = m.path[0], to = m.path[m.path.length - 1], v = nb[from];
  nb[from] = 0;
  for (const c of m.caps) nb[c] = 0;
  nb[to] = !isKing(v) && to >> 3 === lastRow(owner(v)) ? v + 2 : v;
  return nb;
}
// Game-level step: returns the next game state { board, turn, quiet }.
export function play(g, m) {
  const man = !isKing(g.board[m.path[0]]);
  return { board: applyMove(g.board, m), turn: 3 - g.turn, quiet: m.caps.length || man ? 0 : g.quiet + 1 };
}
// → { over, winner: 1|2|0 (draw), reason } | { over: false, moves }
export function status(g) {
  const moves = legalMoves(g.board, g.turn);
  if (!moves.length) return { over: true, winner: 3 - g.turn, reason: g.board.some((v) => owner(v) === g.turn) ? "no moves left" : "all pieces captured", moves };
  if (g.quiet >= DRAW_PLIES) return { over: true, winner: 0, reason: "40 moves without a capture", moves };
  return { over: false, moves };
}
export const sameMove = (a, b) => a && b && a.path.length === b.path.length && a.path.every((x, i) => x === b.path[i]);

function evaluate(b, p) {
  let s = 0;
  for (let sq = 0; sq < 64; sq++) {
    const v = b[sq];
    if (!v) continue;
    const r = sq >> 3, c = sq & 7, o = owner(v);
    let val = isKing(v) ? 165 : 100;
    if (!isKing(v)) { val += (o === 1 ? 7 - r : r) * 4; if ((o === 1 && r === 7) || (o === 2 && r === 0)) val += 8; }
    if (c >= 2 && c <= 5 && r >= 2 && r <= 5) val += 6;
    s += o === p ? val : -val;
  }
  return s;
}
function negamax(b, p, depth, alpha, beta, ply) {
  const moves = legalMoves(b, p);
  if (!moves.length) return -100000 + ply;
  if (depth <= 0 && !moves[0].caps.length) return evaluate(b, p);
  if (depth <= -6) return evaluate(b, p); // capture-extension cap
  moves.sort((x, y) => y.caps.length - x.caps.length);
  let best = -Infinity;
  for (const m of moves) {
    const v = -negamax(applyMove(b, m), 3 - p, depth - 1, -beta, -alpha, ply + 1);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}
export function bestMove(b, p, depth = 5, rng = Math.random, noise = 0) {
  const moves = legalMoves(b, p);
  if (moves.length <= 1) return moves[0] || null;
  let best = -Infinity, pick = [];
  for (const m of moves) {
    const v = -negamax(applyMove(b, m), 3 - p, depth - 1, -Infinity, Infinity, 1) + (noise ? (rng() - 0.5) * noise : 0);
    if (v > best + 0.001) { best = v; pick = [m]; } else if (Math.abs(v - best) <= 0.001) pick.push(m);
  }
  return pick[Math.floor(rng() * pick.length)];
}
