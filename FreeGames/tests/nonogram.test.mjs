import test from "node:test";
import assert from "node:assert/strict";
import { runs, clues, solveLine, solve, generate } from "../logic/nonogram.js";
import { mulberry32 } from "../lib/rng.js";

test("runs / clues", () => {
  assert.deepEqual(runs([1, 1, 0, 1, 0, 0, 1, 1, 1]), [2, 1, 3]);
  assert.deepEqual(runs([0, 0, 0]), [0]);
  const c = clues([[1, 0, 1], [1, 1, 1], [0, 0, 0]]);
  assert.deepEqual(c.rows, [[1, 1], [3], [0]]);
  assert.deepEqual(c.cols, [[2], [1], [2]]);
});
test("line solver deductions", () => {
  // 8 in 10 cells: middle 6 must be filled
  assert.deepEqual(solveLine([8], new Array(10).fill(-1)), [-1, -1, 1, 1, 1, 1, 1, 1, -1, -1]);
  // exact fit
  assert.deepEqual(solveLine([2, 1], [-1, -1, -1, -1]), [1, 1, 0, 1]);
  // zero clue empties the line
  assert.deepEqual(solveLine([0], [-1, -1, -1]), [0, 0, 0]);
  // contradiction
  assert.equal(solveLine([3], [1, 0, 1]), null);
  // known cells constrain the block
  assert.deepEqual(solveLine([1], [-1, 1, -1, -1]), [0, 1, 0, 0]);
});
test("generated puzzles are line-solvable and the solution matches the picture", () => {
  for (const n of [5, 10, 15]) for (let s = 0; s < 5; s++) {
    const p = generate(mulberry32(n * 100 + s), n);
    const r = solve(p.rows, p.cols);
    assert.ok(r.solved && !r.contradiction, `n=${n} seed=${s}`);
    assert.deepEqual(r.grid, p.grid);
  }
});
test("seeded generation is deterministic", () => {
  assert.deepEqual(generate(mulberry32(5), 10).grid, generate(mulberry32(5), 10).grid);
});
