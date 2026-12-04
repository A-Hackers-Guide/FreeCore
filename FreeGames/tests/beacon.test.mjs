import test from "node:test";
import assert from "node:assert/strict";
import { FLOOR, WALL, neighbours, sightOf, check, solve, generate, hint, validPuzzle, workerApi } from "../logic/beacon.js";
import { mulberry32 } from "../lib/rng.js";

// 5×5 hand-made hall: a numbered wall in the middle. F = floor.
const F = FLOOR;
const tiny = { n: 5, grid: [F, F, F, F, F, F, F, F, F, F, F, F, 4, F, F, F, F, F, F, F, F, F, F, F, F] };

test("lamps light along rows and columns until a wall", () => {
  const s = sightOf(tiny.grid, 5, 7).sort((a, b) => a - b); // row 1, col 2: up to 2, down stops at the wall (12)
  assert.deepEqual(s, [2, 5, 6, 7, 8, 9]);
  assert.equal(neighbours(5, 0).length, 2);
  assert.equal(neighbours(5, 12).length, 4);
});

test("check: dark squares, lamps that see each other, wall counts", () => {
  const st = check(tiny, [7, 9]);
  assert.ok(st.clash.has(7) && st.clash.has(9), "same row, no wall between");
  assert.equal(st.solved, false);
  const w = check(tiny, [7, 11, 13, 17]).walls.get(12);
  assert.deepEqual(w, { need: 4, have: 4 });
});

test("solver: finds answers that satisfy the rules and counts them", () => {
  const r = solve(tiny, { limit: 50 });
  assert.ok(r.count >= 1 && !r.aborted);
  for (const i of [7, 11, 13, 17]) assert.ok(r.solution.includes(i), "the 4 forces its neighbours");
  assert.ok(check(tiny, r.solution).solved);
  // without the number the hall has many answers
  const open = { n: 5, grid: tiny.grid.map((v) => (v === 4 ? WALL : v)) };
  assert.ok(solve(open, { limit: 100 }).count > r.count, "fewer answers with the number");
  // a 0 next to every floor square of a 1×3 corridor leaves no answer
  assert.equal(solve({ n: 5, grid: [F, 0, WALL, WALL, WALL, 0, WALL, WALL, WALL, WALL, WALL, WALL, WALL, WALL, WALL, WALL, WALL, WALL, WALL, WALL, WALL, WALL, WALL, WALL, WALL] }).count, 0);
});

test("generator: unique, valid, deterministic; sizes 7, 9 and 11", () => {
  for (const n of [7, 9, 11]) for (let seed = 1; seed <= 4; seed++) {
    const p = generate(mulberry32(seed * 31 + n), n);
    assert.equal(p.n, n);
    assert.ok(validPuzzle(p), `valid ${n}/${seed}`);
    assert.equal(solve(p, { limit: 2 }).count, 1, `unique ${n}/${seed}`);
    assert.ok(p.grid.some((v) => v >= 0 && v <= 4), "has numbers");
  }
  assert.deepEqual(generate(mulberry32(9), 7), generate(mulberry32(9), 7));
  assert.deepEqual(workerApi.generate(9, 7), generate(mulberry32(9), 7), "worker entry uses the same generator");
});

test("hints: wrong lamps first, then a lamp that belongs; null when solved", () => {
  const p = generate(mulberry32(77), 7);
  const wrong = [...Array(49).keys()].find((i) => p.grid[i] === FLOOR && !p.sol.includes(i));
  assert.deepEqual(hint(p, [wrong]).kind, "wrong");
  let lamps = [];
  for (let k = 0; k < p.sol.length; k++) { const h = hint(p, lamps); assert.equal(h.kind, "lamp"); assert.ok(p.sol.includes(h.i)); lamps.push(h.i); }
  assert.equal(hint(p, lamps), null);
  assert.ok(check(p, lamps).solved);
});

test("validPuzzle rejects broken saves", () => {
  const p = generate(mulberry32(5), 7);
  assert.equal(validPuzzle({ ...p, sol: p.sol.slice(1) }), false);
  assert.equal(validPuzzle({ ...p, grid: p.grid.slice(1) }), false);
  assert.equal(validPuzzle(null), false);
});
