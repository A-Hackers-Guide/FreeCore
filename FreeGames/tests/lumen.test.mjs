import test from "node:test";
import assert from "node:assert/strict";
import { press, solve, generate, isDark } from "../logic/lumen.js";
import { mulberry32 } from "../lib/rng.js";

test("press toggles a plus shape", () => {
  const b = press(new Array(9).fill(0), 3, 4);
  assert.deepEqual(b, [0, 1, 0, 1, 1, 1, 0, 1, 0]);
  assert.deepEqual(press(new Array(9).fill(0), 3, 0), [1, 1, 0, 1, 0, 0, 0, 0, 0]);
});
test("generated levels are solvable and the solution is minimal-ish (≤ presses used)", () => {
  for (const n of [4, 5, 6]) for (let s = 0; s < 6; s++) {
    const g = generate(mulberry32(s * 10 + n), n);
    const sol = solve(g.board, n);
    assert.ok(sol);
    assert.equal(sol.reduce((a, v) => a + v, 0), g.par);
    const b = g.board.slice();
    sol.forEach((v, i) => v && press(b, n, i));
    assert.ok(isDark(b));
    assert.ok(!isDark(g.board));
  }
});
test("5x5 has unsolvable boards (null space), detected", () => {
  const b = new Array(25).fill(0); b[0] = 1; // a single corner lamp is unsolvable on 5x5
  assert.equal(solve(b, 5), null);
});
