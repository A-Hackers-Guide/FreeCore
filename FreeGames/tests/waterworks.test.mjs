import test from "node:test";
import assert from "node:assert/strict";
import { N, E, S, W, rot, turnsTo, sameShape, bits, neighbor, generate, flow, isSolved, scramble, hintCell, newPuzzle } from "../logic/waterworks.js";
import { mulberry32 } from "../lib/rng.js";

test("rotation logic", () => {
  assert.equal(rot(N), E);
  assert.equal(rot(E), S);
  assert.equal(rot(W), N);
  assert.equal(rot(N | E), E | S);
  assert.equal(rot(N | S), E | W);
  assert.equal(rot(N | E | S, 2), S | W | N);
  assert.equal(rot(N, -1), W);
  for (let m = 0; m < 16; m++) { assert.equal(rot(m, 4), m); assert.equal(rot(rot(m, 1), -1), m); assert.equal(bits(rot(m)), bits(m)); }
  assert.equal(turnsTo(N, W), 3);
  assert.equal(turnsTo(N | S, E | W), 1);
  assert.equal(turnsTo(N, N | E), -1);
  assert.ok(sameShape(N | E, W | N));
  assert.ok(!sameShape(N | S, N | E));
});

test("neighbours with and without wrap", () => {
  assert.equal(neighbor(5, 0, 0), -1);
  assert.equal(neighbor(5, 0, 3), -1);
  assert.equal(neighbor(5, 0, 1), 1);
  assert.equal(neighbor(5, 0, 2), 5);
  assert.equal(neighbor(5, 0, 0, true), 20);
  assert.equal(neighbor(5, 0, 3, true), 4);
  assert.equal(neighbor(5, 24, 1, true), 20);
});

test("generator builds a connected spanning tree that counts as solved", () => {
  for (const wrap of [false, true]) for (const n of [5, 7, 9, 11]) for (let s = 1; s <= 8; s++) {
    const g = generate(mulberry32(s * 31 + n), n, { wrap });
    const ends = g.sol.reduce((a, m) => a + bits(m), 0);
    assert.equal(ends, 2 * (n * n - 1), "tree has n²-1 edges");
    assert.ok(g.sol.every((m) => m > 0), "no empty tiles");
    const f = flow(g.sol, n, g.src, wrap);
    assert.equal(f.count, n * n, "every tile reached");
    assert.equal(f.leaks.length, 0);
    assert.ok(isSolved(g.sol, n, g.src, wrap));
    if (!wrap) for (let i = 0; i < n * n; i++) for (let d = 0; d < 4; d++) if (g.sol[i] & [N, E, S, W][d]) assert.ok(neighbor(n, i, d) >= 0, "no pipe points off a non-wrapping board");
  }
});

test("scramble never leaves a solved board, and keeps tile shapes", () => {
  for (const n of [5, 7, 9]) for (let s = 0; s < 20; s++) {
    const rng = mulberry32(1000 + s * 7 + n);
    const p = newPuzzle(rng, n, s % 2 === 1);
    assert.ok(!isSolved(p.cur, n, p.src, p.wrap));
    p.cur.forEach((m, i) => assert.ok(sameShape(m, p.sol[i])));
  }
  // even a board whose random rotations happen to equal the solution is re-scrambled
  const g = generate(mulberry32(5), 5);
  const zero = () => 0; zero.int = () => 0;
  assert.ok(!isSolved(scramble(zero, g.sol, 5, g.src), 5, g.src));
});

test("leaks: open ends toward the edge or an unmatched neighbour", () => {
  // 2x2 corner: source at 0 pointing east into a tile that points west → no leak
  const n = 2;
  let cur = [E, W, 0, 0];
  let f = flow(cur, n, 0);
  assert.equal(f.count, 2); assert.equal(f.leaks.length, 0);
  cur = [E | N, W, 0, 0];
  f = flow(cur, n, 0);
  assert.equal(f.leaks.length, 1); assert.deepEqual(f.leaks[0], [0, 0]);
  assert.equal(flow(cur, n, 0, true).leaks.length, 1, "wraps to cell 2 which has no south opening");
  cur = [E, N, 0, 0];
  f = flow(cur, n, 0);
  assert.equal(f.count, 1); assert.equal(f.leaks.length, 1);
});

test("following hints solves the puzzle; any valid arrangement wins", () => {
  for (let s = 0; s < 10; s++) {
    const p = newPuzzle(mulberry32(77 + s), 7, s % 2 === 0);
    let guard = 0;
    while (!isSolved(p.cur, 7, p.src, p.wrap) && guard++ < 100) {
      const i = hintCell(p.cur, p.sol);
      assert.ok(i >= 0);
      p.cur[i] = rot(p.cur[i], turnsTo(p.cur[i], p.sol[i]));
    }
    assert.ok(isSolved(p.cur, 7, p.src, p.wrap));
    assert.equal(hintCell(p.cur, p.sol), -1);
  }
  // the win check is shape-agnostic: any leak-free arrangement feeding every tile counts
  assert.ok(isSolved([E, W | S, E, N | W], 2, 0));
  assert.ok(isSolved([S, S, N | E, N | W], 2, 0));
  assert.ok(!isSolved([S, S, N | E, N], 2, 0), "open end on cell 3");
});
