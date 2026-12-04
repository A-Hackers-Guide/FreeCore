import test from "node:test";
import assert from "node:assert/strict";
import { BOARDS, parse, legalMoves, movesFrom, findMove, apply, isOver, pegCount, solve, hint, expand, isLegal } from "../logic/pegleap.js";

// Replay a move list from the start; every move must be legal.
function replay(B, moves) {
  let p = B.start.slice();
  for (const m of moves) { assert.ok(m && isLegal(B, p, m), "illegal move in replay"); p = apply(p, m); }
  return p;
}

test("boards parse: ids unique, holes counted, the four classics are there", () => {
  assert.equal(new Set(BOARDS.map((b) => b.id)).size, BOARDS.length);
  assert.ok(BOARDS.length >= 8);
  assert.equal(parse("cross").holes.length, 33);
  assert.equal(parse("tri").holes.length, 15);
  assert.equal(parse("wide").holes.length, 45);
  assert.equal(parse("diamond").holes.length, 41);
  assert.ok(BOARDS.filter((b) => /Original/.test(b.note)).length >= 4);
});

test("move generation: cross start has exactly 4 jumps into the centre", () => {
  const B = parse("cross"), c = B.at(3, 3);
  const ms = legalMoves(B, B.start);
  assert.equal(ms.length, 4);
  for (const m of ms) assert.equal(m[2], c);
  // every stored move is a straight line of three holes
  for (const [a, b, t] of B.moves) {
    const A = B.holes[a], O = B.holes[b], T = B.holes[t];
    assert.equal(O.r - A.r, T.r - O.r); assert.equal(O.c - A.c, T.c - O.c);
  }
});

test("triangle jumps include the slanted lines (6 directions)", () => {
  const B = parse("tri");
  const ms = legalMoves(B, B.start); // gap at the top
  assert.equal(ms.length, 2);
  const mid = B.at(2, 1); // a middle hole has jumps in several directions on an empty-ish board
  const lines = B.moves.filter((m) => m[0] === B.at(4, 2));
  assert.equal(lines.length, 4); // bottom-middle: left, right, up-left, up-right
  assert.ok(mid >= 0);
});

test("jump legality: needs a peg to jump over and an empty landing hole", () => {
  const B = parse("cross");
  const p = B.start.slice();
  const from = B.at(3, 1), over = B.at(3, 2), to = B.at(3, 3);
  assert.ok(findMove(B, p, from, to));
  assert.equal(findMove(B, p, B.at(3, 0), B.at(3, 2)), null); // landing hole occupied
  const q = apply(p, findMove(B, p, from, to));
  assert.equal(q[from], 0); assert.equal(q[over], 0); assert.equal(q[to], 1);
  assert.equal(pegCount(q), pegCount(p) - 1);
  assert.ok(findMove(B, q, B.at(3, 4), B.at(3, 2))); // jumping back over the new peg is legal
  assert.equal(findMove(B, q, B.at(3, 0), B.at(3, 2)), null); // (3,1) is now empty: nothing to jump over
  assert.equal(movesFrom(B, q, B.at(0, 3)).length, 0);
});

test("every board has at least one legal first move", () => {
  for (const b of BOARDS) { const B = parse(b); assert.ok(legalMoves(B, B.start).length > 0, b.id); }
});

test("every board has a verified one-peg solution (stored or found by the solver)", () => {
  for (const b of BOARDS) {
    const B = parse(b);
    let moves = B.solution ? expand(B, B.solution) : solve(B, B.start, { budget: 400000 }).moves;
    assert.ok(moves, "no solution for " + b.id);
    const end = replay(B, moves);
    assert.equal(pegCount(end), 1, b.id);
    assert.ok(isOver(B, end));
  }
});

test("solver finds a one-peg solution for the triangle from scratch", () => {
  const B = parse("tri");
  const r = solve(B, B.start);
  assert.ok(r.moves);
  assert.equal(pegCount(replay(B, r.moves)), 1);
  assert.equal(r.moves.length, 13);
});

test("33-hole cross: stored solution ends in the centre; solver also solves it", () => {
  const B = parse("cross");
  assert.ok(B.solution);
  const end = replay(B, expand(B, B.solution));
  assert.equal(pegCount(end), 1);
  assert.equal(end[B.at(3, 3)], 1);
  const r = solve(B, B.start, { budget: 2000000 });
  assert.ok(r.moves);
  assert.equal(pegCount(replay(B, r.moves)), 1);
});

test("hints follow the stored solution and lead to a finish on small boards", () => {
  const B = parse("cross");
  const sol = expand(B, B.solution);
  let p = B.start.slice();
  for (let k = 0; k < 5; k++) { assert.deepEqual(hint(B, p), sol[k]); p = apply(p, sol[k]); }
  const T = parse("tri");
  let q = T.start.slice();
  while (!isOver(T, q)) { const m = hint(T, q); assert.ok(m); q = apply(q, m); }
  assert.equal(pegCount(q), 1);
});

test("dead positions give no hint and are detected as over", () => {
  const B = parse("cross");
  const p = B.start.map(() => 0);
  p[B.at(0, 2)] = 1; p[B.at(6, 4)] = 1;
  assert.ok(isOver(B, p));
  assert.equal(hint(B, p), null);
  assert.equal(solve(B, p).moves, null);
});
