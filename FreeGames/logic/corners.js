// Corner Camps (jumping race) — pure rules and computer player. No DOM.
// 8×8 board, index r*8+c. Player 0 starts in the top-left camp, player 1 in the bottom-right camp
// (the ten squares nearest each corner). Each turn move one piece: a step to any of the 8
// neighbouring empty squares, OR a chain of jumps over single neighbouring pieces (either colour,
// straight or diagonal) onto empty squares; a chain may stop at any point. Pieces that reach the
// far camp may still move but never leave it. You win when the far camp is completely full and at
// least one piece there is yours (so blocking it with your own pieces doesn't help). After
// MAX_PLIES moves with no winner the game is a draw.
export const N = 8, MAX_PLIES = 240;
const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
export const inCamp = (p, i) => { const r = (i / N) | 0, c = i % N; return p === 0 ? r + c <= 3 : (N - 1 - r) + (N - 1 - c) <= 3; };
export const HOME = [0, 1].map((p) => [...Array(N * N).keys()].filter((i) => inCamp(p, i)));
export const TARGET = [HOME[1], HOME[0]];
export const inTarget = (p, i) => inCamp(1 - p, i);

export function newBoard() {
  const b = new Array(N * N).fill(-1);
  for (const i of HOME[0]) b[i] = 0;
  for (const i of HOME[1]) b[i] = 1;
  return b;
}
const rc = (i) => [(i / N) | 0, i % N];
const on = (r, c) => r >= 0 && r < N && c >= 0 && c < N;

// Every square the piece on `from` can reach, with the path (jump chains included).
export function destinations(b, from) {
  const p = b[from], out = new Map();
  if (p < 0) return out;
  const locked = inTarget(p, from);
  const ok = (to) => !locked || inTarget(p, to);
  const [r0, c0] = rc(from);
  for (const [dr, dc] of DIRS) {
    const r = r0 + dr, c = c0 + dc;
    if (on(r, c) && b[r * N + c] < 0 && ok(r * N + c)) out.set(r * N + c, [from, r * N + c]);
  }
  // jump chains (breadth first, shortest chain kept)
  const seen = new Set([from]), q = [[from, [from]]];
  while (q.length) {
    const [at, path] = q.shift();
    const [r1, c1] = rc(at);
    for (const [dr, dc] of DIRS) {
      const mr = r1 + dr, mc = c1 + dc, r = r1 + 2 * dr, c = c1 + 2 * dc;
      if (!on(r, c) || b[mr * N + mc] < 0) continue;
      const to = r * N + c;
      if (to !== from && b[to] >= 0) continue;
      if (seen.has(to)) continue;
      seen.add(to);
      const np = [...path, to];
      q.push([to, np]);
      if (to !== from && ok(to) && !out.has(to)) out.set(to, np);
    }
  }
  out.delete(from);
  return out;
}
export function moves(b, p) {
  const list = [];
  for (let i = 0; i < N * N; i++) if (b[i] === p) for (const [to, path] of destinations(b, i)) list.push({ from: i, to, path });
  return list;
}
export function apply(b, m) { const nb = b.slice(); nb[m.to] = nb[m.from]; nb[m.from] = -1; return nb; }
// → 0 or 1 when that player has won, else -1.
export function winner(b) {
  for (const p of [0, 1]) {
    const t = TARGET[p];
    if (t.every((i) => b[i] >= 0) && t.some((i) => b[i] === p)) return p;
  }
  return -1;
}
// Distance still to travel for player p's piece on i (steps can be diagonal: Chebyshev distance to the far corner).
export function dist(p, i) { const [r, c] = rc(i); return p === 0 ? Math.max(N - 1 - r, N - 1 - c) + ((N - 1 - r) + (N - 1 - c)) * 0.5 : Math.max(r, c) + (r + c) * 0.5; }
export function progress(b, p) { let s = 0; for (let i = 0; i < N * N; i++) if (b[i] === p) s += dist(p, i); return s; }

// Evaluation from p's point of view: less distance left is better, stragglers cost extra.
function evaluate(b, p) {
  const w = winner(b);
  if (w === p) return 1e6;
  if (w === 1 - p) return -1e6;
  let mine = 0, theirs = 0, worst = 0;
  for (let i = 0; i < N * N; i++) {
    if (b[i] === p) { const d = dist(p, i); mine += d; worst = Math.max(worst, d); if (!inTarget(p, i) && inCamp(p, i)) mine += 1.5; }
    else if (b[i] === 1 - p) theirs += dist(1 - p, i);
  }
  return theirs - mine - worst * 0.6;
}
// level 0 easy (greedy with lots of noise, and sometimes any forward move), 1 normal (greedy, avoids undoing its last move),
// 2 hard (also weighs its own best follow-up move and the opponent's best reply).
export function bestMove(b, p, level, rng = Math.random, last = null) {
  const list = moves(b, p);
  if (!list.length) return null;
  if (level === 0 && rng() < 0.25) {
    // easy: now and then just any move that doesn't go backwards
    const fwd = list.filter((m) => dist(p, m.to) <= dist(p, m.from));
    const pool = fwd.length ? fwd : list;
    return pool[Math.floor(rng() * pool.length)];
  }
  let best = null, bestV = -Infinity;
  for (const m of list) {
    const nb = apply(b, m);
    let v = evaluate(nb, p);
    if (level >= 2 && v < 1e5) {
      // look one move further: the best follow-up this move sets up (jump ladders), and the
      // opponent's best reply (so we don't open a ladder for them)
      let follow = -Infinity, worst = Infinity;
      for (const r of moves(nb, p)) { const v2 = evaluate(apply(nb, r), p); if (v2 > follow) follow = v2; }
      for (const r of moves(nb, 1 - p)) { const v2 = evaluate(apply(nb, r), p); if (v2 < worst) worst = v2; }
      if (follow > -Infinity) v = v * 0.4 + follow * 0.6 - (worst === Infinity ? 0 : (v - worst) * 0.3);
    }
    if (last && m.from === last.to && m.to === last.from) v -= 3; // don't shuffle a piece back and forth
    v += (level === 0 ? rng() * 6 : rng() * 0.05);
    if (v > bestV) { bestV = v; best = m; }
  }
  return best;
}
export function validBoard(b) {
  return Array.isArray(b) && b.length === N * N && b.every((v) => v === -1 || v === 0 || v === 1) && [0, 1].every((p) => b.filter((v) => v === p).length === HOME[p].length);
}
