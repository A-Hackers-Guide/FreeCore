import test from "node:test";
import assert from "node:assert/strict";
import { generate, solve, isSolved, runState, fitCombos, puzzleRuns, COMBOS, SIZES, maskDigits } from "../logic/crosssums.js";
import { mulberry32 } from "../lib/rng.js";

const puzzles = [];
for (const n of SIZES) for (let s = 0; s < 8; s++) puzzles.push(generate(mulberry32(1000 + s * 31 + n), n));

test("combination table", () => {
  assert.deepEqual(COMBOS[2][3].map(maskDigits), [[1, 2]]);
  assert.equal(COMBOS[2][17].length, 1); // 8+9
  assert.equal(COMBOS[9][45].length, 1);
  assert.equal(COMBOS[3][6].length, 1); // 1+2+3
  assert.equal(COMBOS[2][10].length, 4); // 19 28 37 46
});

test("generated grids are valid: dark border, runs of 2–9, clue sums match, no repeats", () => {
  for (const p of puzzles) {
    const n = p.n;
    for (let k = 0; k < n; k++) { assert.equal(p.sol[k], 0); assert.equal(p.sol[k * n], 0); }
    const runs = puzzleRuns(p);
    const covered = new Map();
    for (const r of runs) {
      assert.ok(r.cells.length >= 2 && r.cells.length <= 9, "run length " + r.cells.length);
      assert.equal(r.cells.reduce((a, i) => a + p.sol[i], 0), r.sum);
      assert.equal(new Set(r.cells.map((i) => p.sol[i])).size, r.cells.length, "repeat in run");
      for (const i of r.cells) covered.set(i, (covered.get(i) || 0) + 1);
    }
    // every white cell sits in exactly one across and one down run
    for (let i = 0; i < n * n; i++) if (p.sol[i]) { assert.ok(p.sol[i] >= 1 && p.sol[i] <= 9); assert.equal(covered.get(i), 2); }
    // clues only on dark cells
    for (let i = 0; i < n * n; i++) if (p.sol[i]) { assert.equal(p.across[i], 0); assert.equal(p.down[i], 0); }
    assert.ok(isSolved(p, p.sol));
  }
});

test("every generated puzzle has exactly one solution (full solver, no node cap)", () => {
  for (const p of puzzles) {
    const r = solve(p, 2, 5e6);
    assert.equal(r.count, 1);
    assert.deepEqual(r.sol, p.sol);
  }
});

test("uniqueness check detects an ambiguous puzzle", () => {
  // 3×3 with a 2×2 white block: [1 2 / 2 1] and [2 1 / 1 2] give the same clues.
  const p = { n: 3, sol: [0, 0, 0, 0, 1, 2, 0, 2, 1], across: [0, 0, 0, 3, 0, 0, 3, 0, 0], down: [0, 3, 3, 0, 0, 0, 0, 0, 0] };
  assert.equal(solve(p).count, 2);
});

test("win detection and run states", () => {
  const p = puzzles[3];
  const g = p.sol.slice();
  assert.ok(isSolved(p, g));
  const i = g.findIndex((v) => v);
  g[i] = 0; assert.ok(!isSolved(p, g));
  g[i] = p.sol[i] === 9 ? 8 : p.sol[i] + 1; assert.ok(!isSolved(p, g));
  const run = puzzleRuns(p).find((r) => r.cells.includes(i));
  assert.equal(runState(run, g), "bad");
  assert.equal(runState(run, p.sol), "good");
  const empty = p.sol.map(() => 0);
  assert.equal(runState(run, empty), "open");
});

test("combination helper respects placed digits", () => {
  assert.deepEqual(fitCombos(3, 15, [9]).map(maskDigits).sort((a, b) => a[0] - b[0]), [[1, 5, 9], [2, 4, 9]]);
  assert.deepEqual(fitCombos(2, 5, [1, 1]), []);
  assert.equal(fitCombos(2, 10, []).length, 4);
});

test("generation is deterministic per seed and fast enough", () => {
  assert.deepEqual(generate(mulberry32(42), 8), generate(mulberry32(42), 8));
  let total = 0;
  for (let s = 0; s < 10; s++) { const t = performance.now(); generate(mulberry32(9000 + s), 10); total += performance.now() - t; }
  assert.ok(total / 10 < 600, "10×10 average " + (total / 10).toFixed(0) + " ms");
});
