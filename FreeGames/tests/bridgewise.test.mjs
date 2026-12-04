import test from "node:test";
import assert from "node:assert/strict";
import { generate, edgesOf, crossingsOf, crosses, check, solve, neighbourIn, connected, cycle, degrees } from "../logic/bridgewise.js";
import { mulberry32 } from "../lib/rng.js";

// 0 . 1     islands: A(0,0) B(2,0) C(0,2) D(2,2) plus E(1,1)? no — a plus-shaped crossing case below
const square = { n: 3, islands: [{ x: 0, y: 0, need: 2 }, { x: 2, y: 0, need: 2 }, { x: 0, y: 2, need: 2 }, { x: 2, y: 2, need: 2 }], sol: [] };

test("edges are line-of-sight neighbour pairs, a is left/top of b", () => {
  const e = edgesOf(square);
  assert.equal(e.length, 4);
  for (const ed of e) {
    const a = square.islands[ed.a], b = square.islands[ed.b];
    assert.ok(ed.h ? a.y === b.y && a.x < b.x : a.x === b.x && a.y < b.y);
    assert.equal(ed.cells.length, 1);
  }
  assert.equal(neighbourIn(e, 0, "right").other, 1);
  assert.equal(neighbourIn(e, 0, "down").other, 2);
  assert.equal(neighbourIn(e, 0, "left"), null);
  assert.equal(neighbourIn(e, 3, "up").other, 1);
});

test("an island blocks the line of sight", () => {
  const p = { n: 5, islands: [{ x: 0, y: 0, need: 1 }, { x: 2, y: 0, need: 2 }, { x: 4, y: 0, need: 1 }], sol: [] };
  const e = edgesOf(p);
  assert.equal(e.length, 2);
  assert.ok(!e.some((ed) => ed.a === 0 && ed.b === 2));
});

test("crossing detection", () => {
  // plus shape: horizontal 0-1 crosses vertical 2-3 at the centre
  const p = { n: 5, islands: [{ x: 0, y: 2, need: 1 }, { x: 4, y: 2, need: 1 }, { x: 2, y: 0, need: 1 }, { x: 2, y: 4, need: 1 }], sol: [] };
  const e = edgesOf(p);
  const h = e.findIndex((ed) => ed.h), v = e.findIndex((ed) => !ed.h);
  assert.ok(crosses(e[h], e[v]));
  assert.deepEqual(crossingsOf(e)[h], [v]);
  const counts = e.map(() => 0); counts[h] = 1; counts[v] = 1;
  const r = check(p, counts, e);
  assert.equal(r.crossings.length, 1);
  assert.equal(r.ok, false);
  // parallel edges of the square never cross
  const se = edgesOf(square);
  assert.ok(crossingsOf(se).every((l) => l.length === 0));
});

test("connectivity and counts", () => {
  const e = edgesOf(square);
  // two separate double bridges: counts right but disconnected
  const top = e.findIndex((ed) => ed.a === 0 && ed.b === 1), bot = e.findIndex((ed) => ed.a === 2 && ed.b === 3);
  const c = e.map(() => 0); c[top] = 2; c[bot] = 2;
  let r = check(square, c, e);
  assert.ok(r.countsOk); assert.equal(r.connected, false); assert.equal(r.ok, false);
  // a ring of single bridges is valid
  r = check(square, e.map(() => 1), e);
  assert.ok(r.ok);
  assert.ok(connected(4, e, e.map(() => 1)));
  assert.deepEqual(degrees(square, e, e.map(() => 1)), [2, 2, 2, 2]);
});

test("solver counts solutions", () => {
  // the 2-2-2-2 square has a unique answer (ring) because double pairs would split it
  const r = solve(square, 5);
  assert.equal(r.count, 1);
  assert.ok(check(square, r.solution).ok);
  const bad = { ...square, islands: square.islands.map((s, i) => ({ ...s, need: i === 0 ? 3 : 2 })) };
  assert.equal(solve(bad, 2).count, 0);
});

test("cycle goes 0 → 1 → 2 → 0", () => {
  assert.deepEqual([cycle(0), cycle(1), cycle(2)], [1, 2, 0]);
});

test("generated puzzles are valid, solvable and (almost always) unique", () => {
  let unique = 0, total = 0;
  for (const n of [7, 9, 12]) for (let s = 1; s <= 12; s++) {
    const p = generate(mulberry32(s * 101 + n), n);
    total++;
    const e = edgesOf(p);
    assert.equal(p.sol.length, e.length);
    assert.ok(check(p, p.sol, e).ok, `solution valid n=${n} s=${s}`);
    assert.ok(p.islands.every((i) => i.need >= 1 && i.need <= 8));
    assert.ok(p.islands.every((i) => i.x >= 0 && i.y >= 0 && i.x < n && i.y < n));
    // no two islands touch
    for (const a of p.islands) for (const b of p.islands) if (a !== b) assert.ok(Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 1);
    const r = solve(p, 2, e);
    assert.ok(r.count >= 1);
    if (r.count === 1) unique++;
    assert.equal(p.unique, r.count === 1);
  }
  assert.ok(unique >= total - 2, `unique ${unique}/${total}`);
});

test("generator is deterministic for a seed (daily)", () => {
  const a = generate(mulberry32(42), 9), b = generate(mulberry32(42), 9);
  assert.deepEqual(a, b);
});

test("generation is fast enough for 12x12", () => {
  const t = performance.now();
  for (let s = 0; s < 10; s++) generate(mulberry32(900 + s), 12);
  assert.ok(performance.now() - t < 3000);
});
