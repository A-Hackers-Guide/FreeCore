import test from "node:test";
import assert from "node:assert/strict";
import { N, EXIT_ROW, RANGES, validLevel, slideRange, canMove, applyMove, legalMoves, isFree, solve, generate, hint, workerApi, occupancy } from "../logic/logjam.js";

// raft at x 0, a standing log blocking at column 3 rows 1-2, a lying log in row 4
const level = () => [
  { x: 0, y: EXIT_ROW, len: 2, h: true },
  { x: 3, y: 1, len: 2, h: false },
  { x: 2, y: 4, len: 3, h: true },
];

test("levels validate shape, bounds and overlap", () => {
  assert.ok(validLevel(level()));
  assert.equal(validLevel([{ x: 0, y: 1, len: 2, h: true }]), false, "raft must be on the exit row");
  assert.equal(validLevel([...level(), { x: 3, y: 0, len: 2, h: false }]), false, "overlap");
  assert.equal(validLevel([...level(), { x: 5, y: 5, len: 2, h: true }]), false, "out of bounds");
  assert.equal(validLevel([...level(), { x: 0, y: 0, len: 4, h: true }]), false, "bad length");
  assert.equal(validLevel(null), false);
});

test("slides stay in bounds, never overlap, only along the length", () => {
  const ps = level();
  assert.deepEqual(slideRange(ps, 0), { min: 0, max: 1 });
  assert.deepEqual(slideRange(ps, 1), { min: -1, max: 1 }, "stops at the lying log in row 4");
  assert.deepEqual(slideRange(ps, 2), { min: -2, max: 1 });
  assert.ok(canMove(ps, { i: 1, d: -1 }));
  assert.equal(canMove(ps, { i: 1, d: 2 }), false);
  assert.equal(canMove(ps, { i: 0, d: 2 }), false);
  assert.equal(canMove(ps, { i: 0, d: 0 }), false);
  for (const m of legalMoves(ps)) {
    const t = applyMove(ps, m);
    assert.ok(validLevel(t), JSON.stringify(m));
    const g = occupancy(t);
    assert.equal([...g].filter((v) => v >= 0).length, 2 + 2 + 3);
  }
  assert.equal(ps[1].y, 1, "applyMove doesn't change the input");
});

test("raft is free at the right edge", () => {
  const ps = [{ x: N - 2, y: EXIT_ROW, len: 2, h: true }];
  assert.ok(isFree(ps));
  assert.equal(isFree(level()), false);
});

test("BFS finds the optimal solution on a hand-built level", () => {
  // log must go up (1 move), then raft slides out (1 move) = 2
  const r = solve(level());
  assert.equal(r.par, 2);
  let ps = level();
  for (const m of r.path) { assert.ok(canMove(ps, m)); ps = applyMove(ps, m); }
  assert.ok(isFree(ps));
  // blocked forever: lying log in front of the raft can't exist, but a full wall of standing logs can
  const stuck = [{ x: 0, y: EXIT_ROW, len: 2, h: true }, { x: 4, y: 0, len: 3, h: false }, { x: 4, y: 3, len: 3, h: false }];
  assert.equal(solve(stuck), null);
});

test("generated levels are solvable with par inside the difficulty range", () => {
  for (const diff of [0, 1]) for (let s = 1; s <= 5; s++) {
    const g = generate(s * 31 + diff, diff);
    assert.ok(validLevel(g.pieces));
    const r = solve(g.pieces);
    assert.ok(r, "solvable");
    assert.equal(r.par, g.par, "par is the true optimum");
    assert.ok(g.par >= RANGES[diff][0] && g.par <= RANGES[diff][1], `par ${g.par} in range for diff ${diff}`);
    assert.ok(!g.pieces.slice(1).some((p) => p.h && p.y === EXIT_ROW), "no lying log on the exit row");
  }
  const hard = generate(12345, 2);
  assert.ok(hard.par >= 14, "hard is hard (" + hard.par + ")");
  assert.equal(solve(hard.pieces).par, hard.par);
});

test("workerApi.generate is deterministic for a seed", () => {
  assert.deepEqual(workerApi.generate(2024, 1), workerApi.generate(2024, 1));
  assert.notDeepEqual(workerApi.generate(2024, 1), workerApi.generate(2025, 1));
});

test("hint returns a legal move that brings the raft one step closer", () => {
  const g = generate(99, 1);
  let ps = g.pieces, left = g.par;
  while (!isFree(ps)) {
    const h = workerApi.hint(ps);
    assert.ok(h && canMove(ps, h.move));
    assert.equal(h.left, left);
    ps = applyMove(ps, h.move);
    left--;
    assert.equal(solve(ps).par, left);
  }
  assert.equal(left, 0);
  assert.equal(hint(ps), null);
});
