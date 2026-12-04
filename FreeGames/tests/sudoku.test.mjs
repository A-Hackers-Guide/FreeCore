import test from "node:test";
import assert from "node:assert/strict";
import { solve, countSolutions, generate, isSolved, TARGET_CLUES } from "../logic/sudoku.js";
import { mulberry32 } from "../lib/rng.js";

const parse = (s) => s.replace(/\s/g, "").split("").map((c) => (c === "." ? 0 : Number(c)));
const PUZZLE = parse("53..7.... 6..195... .98....6. 8...6...3 4..8.3..1 7...2...6 .6....28. ...419..5 ....8..79");
const SOLUTION = parse("534678912 672195348 198342567 859761423 426853791 713924856 961537284 287419635 345286179");

test("solver solves a known puzzle", () => {
  assert.deepEqual(solve(PUZZLE), SOLUTION);
  assert.equal(countSolutions(PUZZLE, 5), 1);
  assert.ok(isSolved(SOLUTION));
});
test("solution counting detects multiple and zero solutions", () => {
  const two = SOLUTION.slice();
  // Remove a "deadly pattern" rectangle: 1 and 2 swap across rows 0/... -> just empty many cells
  assert.ok(countSolutions(new Array(81).fill(0), 2) === 2);
  const bad = PUZZLE.slice(); bad[2] = 5; // duplicate 5 in row 0
  assert.equal(countSolutions(bad, 2), 0);
  assert.ok(two.length === 81);
});
test("generated puzzles have exactly one solution at every difficulty", () => {
  for (let d = 0; d < 4; d++) for (let s = 0; s < 4; s++) {
    const g = generate(mulberry32(1000 * d + s), d);
    assert.equal(countSolutions(g.puzzle, 2), 1, `diff ${d} seed ${s}`);
    assert.deepEqual(solve(g.puzzle), g.solution);
    assert.ok(isSolved(g.solution));
    assert.ok(g.puzzle.every((v, i) => v === 0 || v === g.solution[i]));
    assert.ok(g.clues <= TARGET_CLUES[d] + 4, `diff ${d} has ${g.clues} clues`);
  }
});
test("harder levels give fewer clues", () => {
  const avg = (d) => [1, 2, 3, 4, 5].reduce((a, s) => a + generate(mulberry32(s), d).clues, 0) / 5;
  assert.ok(avg(0) > avg(1) && avg(1) > avg(2) && avg(2) >= avg(3));
});
test("seeded generation is deterministic", () => {
  assert.deepEqual(generate(mulberry32(42), 2).puzzle, generate(mulberry32(42), 2).puzzle);
  assert.notDeepEqual(generate(mulberry32(42), 2).puzzle, generate(mulberry32(43), 2).puzzle);
});
