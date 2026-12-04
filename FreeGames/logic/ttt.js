// Meta Tac Toe (ultimate tic-tac-toe) — pure logic + MCTS AI. No DOM.
// cells[81]: index = board*9 + cell. small[9]: 0 open, 1/2 won, 3 drawn. next: board to play in, -1 = any.
export const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export const newGame = () => ({ cells: Array(81).fill(0), small: Array(9).fill(0), next: -1, turn: 1, winner: 0, last: -1 });
export const clone = (s) => ({ ...s, cells: s.cells.slice(), small: s.small.slice() });
export function lineWinner(v) { // v: 9 values; returns 1/2 winner, 3 full/draw, 0 open
  for (const [a, b, c] of LINES) if (v[a] && v[a] !== 3 && v[a] === v[b] && v[a] === v[c]) return v[a];
  return v.every((x) => x) ? 3 : 0;
}
export const smallWinner = (cells, b) => lineWinner(cells.slice(b * 9, b * 9 + 9));
export function legalMoves(s) {
  if (s.winner) return [];
  const out = [];
  const boards = s.next >= 0 && !s.small[s.next] ? [s.next] : [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((b) => !s.small[b]);
  for (const b of boards) for (let c = 0; c < 9; c++) if (!s.cells[b * 9 + c]) out.push(b * 9 + c);
  return out;
}
export const isLegal = (s, i) => legalMoves(s).includes(i);
// Mutates s. Returns true if played.
export function play(s, i) {
  if (!isLegal(s, i)) return false;
  const b = Math.floor(i / 9), c = i % 9;
  s.cells[i] = s.turn;
  s.small[b] = smallWinner(s.cells, b);
  s.next = s.small[c] ? -1 : c;
  s.last = i;
  const w = lineWinner(s.small.map((x) => (x === 3 ? 3 : x)));
  // a drawn small board (3) counts for nobody: lineWinner ignores 3 in lines
  s.winner = w === 1 || w === 2 ? w : s.small.every((x) => x) ? 3 : 0;
  if (!s.winner && !legalMoves(s).length) s.winner = 3;
  s.turn = 3 - s.turn;
  return true;
}

// Monte Carlo tree search with a time / iteration budget.
export function bestMove(s0, { ms = 400, iters = Infinity, rng = Math.random } = {}) {
  const moves = legalMoves(s0);
  if (moves.length === 1) return moves[0];
  const me = s0.turn;
  // immediate win
  for (const m of moves) { const t = clone(s0); play(t, m); if (t.winner === me) return m; }
  const root = { n: 0, w: 0, kids: null, move: -1, untried: moves.slice(), parent: null, player: 3 - me };
  const end = Date.now() + ms;
  let it = 0;
  while (it < iters && (it % 64 || Date.now() < end)) {
    it++;
    let node = root; const s = clone(s0);
    while (!node.untried.length && node.kids && node.kids.length) {
      let best = null, bv = -Infinity;
      for (const k of node.kids) { const v = k.w / k.n + 1.25 * Math.sqrt(Math.log(node.n) / k.n); if (v > bv) { bv = v; best = k; } }
      node = best; play(s, node.move);
    }
    if (node.untried.length) {
      const m = node.untried.splice(Math.floor(rng() * node.untried.length), 1)[0];
      const mover = s.turn;
      play(s, m);
      const kid = { n: 0, w: 0, kids: [], move: m, untried: legalMoves(s), parent: node, player: mover };
      (node.kids || (node.kids = [])).push(kid);
      node = kid;
    }
    while (!s.winner) { const ms2 = legalMoves(s); play(s, ms2[Math.floor(rng() * ms2.length)]); }
    for (let n = node; n; n = n.parent) { n.n++; if (s.winner === n.player) n.w += 1; else if (s.winner === 3) n.w += 0.5; }
  }
  let best = root.kids[0];
  for (const k of root.kids) if (k.n > best.n) best = k;
  return best.move;
}
