// Four Up (connect-four rules) — pure logic + alpha-beta AI. No DOM.
// Board: array of COLS columns, each an array of ROWS cells (index 0 = bottom); 0 empty, 1/2 players.
export const COLS = 7, ROWS = 6;
export const newBoard = () => Array.from({ length: COLS }, () => Array(ROWS).fill(0));
export const clone = (b) => b.map((c) => c.slice());
export const canDrop = (b, c) => c >= 0 && c < COLS && b[c][ROWS - 1] === 0;
export const legal = (b) => [3, 2, 4, 1, 5, 0, 6].filter((c) => canDrop(b, c));
export function drop(b, c, p) {
  const r = b[c].indexOf(0);
  if (r < 0) return -1;
  b[c][r] = p;
  return r;
}
export function undrop(b, c) { for (let r = ROWS - 1; r >= 0; r--) if (b[c][r]) { b[c][r] = 0; return r; } return -1; }
const LINES = (() => {
  const out = [];
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++)
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const cells = [0, 1, 2, 3].map((k) => [c + dc * k, r + dr * k]);
      if (cells.every(([x, y]) => x >= 0 && x < COLS && y >= 0 && y < ROWS)) out.push(cells);
    }
  return out;
})();
// → { player, cells } | { draw: true } | null
export function winner(b) {
  for (const L of LINES) {
    const v = b[L[0][0]][L[0][1]];
    if (v && L.every(([x, y]) => b[x][y] === v)) return { player: v, cells: L };
  }
  if (b.every((col) => col[ROWS - 1] !== 0)) return { draw: true };
  return null;
}
function evaluate(b, p) {
  const o = 3 - p;
  let s = 0;
  for (let r = 0; r < ROWS; r++) { if (b[3][r] === p) s += 3; else if (b[3][r] === o) s -= 3; }
  for (const L of LINES) {
    let mine = 0, theirs = 0;
    for (const [x, y] of L) { const v = b[x][y]; if (v === p) mine++; else if (v === o) theirs++; }
    if (mine && theirs) continue;
    if (mine === 3) s += 50; else if (mine === 2) s += 6;
    if (theirs === 3) s -= 60; else if (theirs === 2) s -= 6;
  }
  return s;
}
function negamax(b, depth, alpha, beta, p, ply) {
  const w = winner(b);
  if (w) return w.draw ? 0 : w.player === p ? 100000 - ply : -100000 + ply;
  if (depth === 0) return evaluate(b, p);
  let best = -Infinity;
  for (const c of legal(b)) {
    drop(b, c, p);
    const v = -negamax(b, depth - 1, -beta, -alpha, 3 - p, ply + 1);
    undrop(b, c);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}
// Best column for player p. depth ~2 easy, 5 normal, 8 hard. rng adds variety among equal moves.
export function bestMove(board, p, depth, rng = Math.random) {
  const b = clone(board);
  let best = -Infinity, moves = [];
  for (const c of legal(b)) {
    drop(b, c, p);
    const v = -negamax(b, depth - 1, -Infinity, Infinity, 3 - p, 1);
    undrop(b, c);
    if (v > best) { best = v; moves = [c]; } else if (v === best) moves.push(c);
  }
  return moves[Math.floor(rng() * moves.length)] ?? legal(b)[0];
}
