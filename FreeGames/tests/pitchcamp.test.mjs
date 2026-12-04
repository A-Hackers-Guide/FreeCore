import test from "node:test";
import assert from "node:assert/strict";
import { nb4, nb8, touchingPairs, lineCounts, hasMatching, validSolution, solve, generate, isSolved, violations, hint, validPuzzle, EMPTY, TENT, GRASS } from "../logic/pitchcamp.js";
import { mulberry32 } from "../lib/rng.js";

const at = (n, r, c) => r * n + c;

test("neighbours: 4 orthogonal, 8 around, clipped at edges", () => {
  assert.deepEqual(nb4(6, 0).sort((a, b) => a - b), [1, 6]);
  assert.equal(nb4(6, at(6, 2, 2)).length, 4);
  assert.equal(nb8(6, 0).length, 3);
  assert.equal(nb8(6, at(6, 3, 3)).length, 8);
});

test("touching tents include diagonals; counts per line", () => {
  const n = 6;
  assert.equal(touchingPairs(n, [at(n, 0, 0), at(n, 1, 1)]).length, 1, "diagonal touch");
  assert.equal(touchingPairs(n, [at(n, 0, 0), at(n, 0, 1)]).length, 1, "side touch");
  assert.equal(touchingPairs(n, [at(n, 0, 0), at(n, 0, 2), at(n, 2, 0)]).length, 0);
  const { rows, cols } = lineCounts(n, [at(n, 0, 0), at(n, 0, 2), at(n, 2, 0)]);
  assert.deepEqual(rows, [2, 0, 1, 0, 0, 0]);
  assert.deepEqual(cols, [2, 0, 1, 0, 0, 0]);
});

test("matching: each tree needs its own adjacent tent", () => {
  const n = 6;
  // two trees share one possible tent → no perfect matching
  assert.equal(hasMatching(n, [at(n, 0, 1), at(n, 1, 0)], [at(n, 0, 0), at(n, 4, 4)]), false);
  assert.equal(hasMatching(n, [at(n, 0, 1), at(n, 1, 0)], [at(n, 0, 2), at(n, 2, 0)]), true);
  assert.equal(hasMatching(n, [at(n, 0, 1)], [at(n, 0, 0), at(n, 0, 2)]), false, "counts differ");
});

test("solver: unique hand puzzle and a non-unique one", () => {
  const n = 6;
  // single tree in a corner area with counts pinning its tent
  const p = { n, trees: [at(n, 0, 0)], sol: [at(n, 0, 1)], rows: [1, 0, 0, 0, 0, 0], cols: [0, 1, 0, 0, 0, 0] };
  const r = solve(p);
  assert.equal(r.count, 1);
  assert.deepEqual(r.solution, p.sol);
  // a lone tree in the middle with counts that allow left or right
  const q = { n, trees: [at(n, 2, 2)], sol: [at(n, 2, 1)], rows: [0, 0, 1, 0, 0, 0], cols: [0, 1, 0, 0, 0, 0] };
  assert.equal(solve(q).count, 1);
  const ambiguous = { n, trees: [at(n, 2, 2), at(n, 2, 3)], sol: [at(n, 1, 2), at(n, 3, 3)], rows: [0, 1, 0, 1, 0, 0], cols: [0, 0, 1, 1, 0, 0] };
  assert.ok(validSolution(ambiguous, ambiguous.sol));
  assert.equal(solve(ambiguous).count, 2, "tents can swap rows");
});

for (const n of [6, 8, 10]) {
  test(`generated ${n}×${n} puzzles have exactly one solution and generate quickly`, () => {
    for (let s = 1; s <= 6; s++) {
      const t0 = Date.now();
      const p = generate(mulberry32(1000 * n + s), n);
      assert.ok(Date.now() - t0 < 1500, "fast");
      assert.ok(validPuzzle(p));
      assert.ok(validSolution(p, p.sol));
      const r = solve(p, { limit: 2 });
      assert.equal(r.aborted, false);
      assert.equal(r.count, 1);
      assert.deepEqual(r.solution, p.sol);
    }
  });
}

test("generation is deterministic for a seed", () => {
  assert.deepEqual(generate(mulberry32(77), 8), generate(mulberry32(77), 8));
});

test("violations and solved check", () => {
  const p = generate(mulberry32(3), 6), N = 36;
  const cells = new Array(N).fill(EMPTY);
  assert.equal(violations(p, cells).any, false);
  const free = [...Array(N).keys()].filter((i) => !p.trees.includes(i));
  // two touching tents
  const a = free.find((i) => free.includes(i + 1) && (i % 6) < 5);
  cells[a] = TENT; cells[a + 1] = TENT;
  const v = violations(p, cells);
  assert.ok(v.touch.has(a) && v.touch.has(a + 1));
  // lonely tree: grass on all its free neighbours
  const c2 = new Array(N).fill(EMPTY);
  for (const x of nb4(6, p.trees[0])) if (!p.trees.includes(x)) c2[x] = GRASS;
  assert.ok(violations(p, c2).lonely.includes(p.trees[0]));
  const done = new Array(N).fill(EMPTY);
  for (const t of p.sol) done[t] = TENT;
  done[free.find((i) => !p.sol.includes(i))] = GRASS; // grass marks don't matter
  assert.ok(isSolved(p, done));
});

test("following hints always solves the puzzle and every hint is correct", () => {
  for (const n of [6, 8]) {
    const p = generate(mulberry32(42 + n), n), N = n * n, sol = new Set(p.sol);
    const cells = new Array(N).fill(EMPTY);
    // start with a wrong tent and a wrong grass mark
    const wrongTent = [...Array(N).keys()].find((i) => !sol.has(i) && !p.trees.includes(i));
    cells[wrongTent] = TENT;
    cells[p.sol[0]] = GRASS;
    let first = hint(p, cells);
    assert.equal(first.value, EMPTY);
    for (let k = 0; k < N * 2 && !isSolved(p, cells); k++) {
      const h = hint(p, cells);
      assert.ok(h && typeof h.reason === "string" && h.reason.length > 5);
      if (h.value === TENT) assert.ok(sol.has(h.i), "hinted tents are right");
      if (h.value === GRASS) assert.ok(!sol.has(h.i), "hinted grass is right");
      cells[h.i] = h.value;
    }
    assert.ok(isSolved(p, cells));
  }
});

test("validPuzzle rejects corrupt data", () => {
  const p = generate(mulberry32(9), 6);
  assert.ok(validPuzzle(p));
  assert.equal(validPuzzle({ ...p, n: 7 }), false);
  assert.equal(validPuzzle({ ...p, sol: p.sol.slice(1) }), false);
  assert.equal(validPuzzle({ ...p, rows: p.rows.map((x) => x + 1) }), false);
  assert.equal(validPuzzle(null), false);
});
