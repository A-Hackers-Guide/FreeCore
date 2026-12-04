// Mancala (Kalah rules, 6 pits × 4 seeds) — pure logic + AI. No DOM.
// board[0..5] player 0 pits, [6] player 0 store, [7..12] player 1 pits, [13] player 1 store.
export const STORE = [6, 13];
export const newBoard = (seeds = 4) => { const b = Array(14).fill(seeds); b[6] = 0; b[13] = 0; return b; };
export const pitsOf = (p) => (p === 0 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12]);
export const opposite = (i) => 12 - i;
export const ownerOf = (i) => (i <= 6 ? 0 : 1);
export const legal = (b, p) => pitsOf(p).filter((i) => b[i] > 0);
export const isOver = (b) => pitsOf(0).every((i) => !b[i]) || pitsOf(1).every((i) => !b[i]);

// Sow from pit for player p. Returns { board, next, path, capture, sweep, over }.
export function sow(board, p, pit) {
  const b = board.slice();
  if (ownerOf(pit) !== p || pit === STORE[p] || !b[pit]) return null;
  let n = b[pit], i = pit;
  b[pit] = 0;
  const path = [];
  while (n > 0) {
    i = (i + 1) % 14;
    if (i === STORE[1 - p]) continue;
    b[i]++; n--; path.push(i);
  }
  let capture = null, next = 1 - p;
  if (i === STORE[p]) next = p;
  else if (ownerOf(i) === p && b[i] === 1 && b[opposite(i)] > 0) {
    capture = { pit: i, from: opposite(i), count: b[opposite(i)] + 1 };
    b[STORE[p]] += b[opposite(i)] + 1; b[i] = 0; b[opposite(i)] = 0;
  }
  let sweep = null;
  if (isOver(b)) {
    sweep = [0, 0];
    for (const q of [0, 1]) for (const k of pitsOf(q)) { sweep[q] += b[k]; b[STORE[q]] += b[k]; b[k] = 0; }
  }
  return { board: b, next, path, capture, sweep, over: !!sweep };
}
export function winner(b) { return b[6] > b[13] ? 0 : b[13] > b[6] ? 1 : -1; }

function search(b, p, me, depth, alpha, beta) {
  if (depth === 0 || isOver(b)) return b[STORE[me]] - b[STORE[1 - me]] + (isOver(b) ? Math.sign(b[STORE[me]] - b[STORE[1 - me]]) * 100 : 0);
  const moves = legal(b, p);
  if (p === me) {
    let v = -Infinity;
    for (const m of moves) { const r = sow(b, p, m); v = Math.max(v, search(r.board, r.next, me, r.next === p ? depth : depth - 1, alpha, beta)); alpha = Math.max(alpha, v); if (alpha >= beta) break; }
    return v;
  }
  let v = Infinity;
  for (const m of moves) { const r = sow(b, p, m); v = Math.min(v, search(r.board, r.next, me, r.next === p ? depth : depth - 1, alpha, beta)); beta = Math.min(beta, v); if (alpha >= beta) break; }
  return v;
}
export function bestMove(b, p, depth = 6, rng = Math.random) {
  const moves = legal(b, p);
  let best = -Infinity, list = [];
  for (const m of moves) {
    const r = sow(b, p, m);
    const v = search(r.board, r.next, p, r.next === p ? depth : depth - 1, -Infinity, Infinity);
    if (v > best) { best = v; list = [m]; } else if (v === best) list.push(m);
  }
  return list[Math.floor(rng() * list.length)];
}
