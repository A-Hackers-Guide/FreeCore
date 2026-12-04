import test from "node:test";
import assert from "node:assert/strict";
import { valid, solved, solve, generate, logicSolve, hint, ruleBreaks, fullGrid, SIZES, EMPTY } from "../logic/evenkeel.js";
import { mulberry32 } from "../lib/rng.js";

const G = (s) => s.replace(/\s/g, "").split("").map((c) => (c === "." ? -1 : Number(c)));
const good6 = fullGrid(mulberry32(1), 6);

test("valid / solved on a known grid", () => {
  assert.ok(solved(good6, 6));
  const three = good6.slice(); three[0] = 0; three[1] = 0; three[2] = 0;
  assert.equal(valid(three, 6), false);
  const counts = good6.slice(); counts[counts.slice(0, 6).indexOf(1)] = 0; // row 0 gets four suns
  assert.equal(valid(counts, 6), false);
  const dup = G(`
0101..
0101..
......
......
......
......`);
  assert.equal(valid(dup, 6), true, "incomplete equal rows are fine");
  const dupFull = G(`
010101
010101
......
......
......
......`);
  assert.equal(valid(dupFull, 6), false, "two equal full rows");
});
test("ruleBreaks marks triples and duplicates", () => {
  const g = new Array(36).fill(EMPTY); g[0] = g[1] = g[2] = 1;
  const b = ruleBreaks(g, 6);
  assert.deepEqual([...b].sort((a, c) => a - c), [0, 1, 2]);
  assert.equal(ruleBreaks(good6, 6).size, 0);
});
test("solver: full grid has one solution, empty grid many", () => {
  assert.equal(solve(good6, 6).count, 1);
  assert.equal(solve(new Array(36).fill(EMPTY), 6).count, 2);
});
test("generated puzzles are unique and logic-solvable for every size", () => {
  for (const n of SIZES) for (let s = 1; s <= 5; s++) {
    const p = generate(mulberry32(s * 31 + n), n);
    assert.ok(solved(p.solution, n), `${n}/${s} solution valid`);
    assert.equal(solve(p.givens, n).count, 1, `${n}/${s} unique`);
    assert.deepEqual(logicSolve(p.givens, n), p.solution, `${n}/${s} logic`);
    p.givens.forEach((v, i) => { if (v !== EMPTY) assert.equal(v, p.solution[i]); });
    assert.ok(p.givens.some((v) => v === EMPTY));
  }
});
test("full grids are random but seeded", () => {
  assert.deepEqual(fullGrid(mulberry32(3), 8), fullGrid(mulberry32(3), 8));
  assert.notDeepEqual(fullGrid(mulberry32(3), 8), fullGrid(mulberry32(4), 8));
});
test("hints point at wrong cells first, then correct deductions", () => {
  const p = generate(mulberry32(77), 8);
  const g = p.givens.slice();
  const e = g.indexOf(EMPTY);
  const bad = g.slice(); bad[e] = 1 - p.solution[e];
  assert.equal(hint(bad, 8, p.solution).kind, "wrong");
  assert.equal(hint(bad, 8, p.solution).i, e);
  // Play the whole puzzle on hints alone: every hint is the solution's value
  for (let k = 0; k < 64; k++) {
    const h = hint(g, 8, p.solution);
    if (!h) break;
    assert.equal(g[h.i], EMPTY); assert.equal(h.v, p.solution[h.i]);
    g[h.i] = h.v;
  }
  assert.deepEqual(g, p.solution);
});
test("10×10 generation is quick", () => {
  const t = Date.now();
  for (let s = 1; s <= 5; s++) generate(mulberry32(1000 + s), 10);
  assert.ok((Date.now() - t) / 5 < 1000, "under a second each");
});
