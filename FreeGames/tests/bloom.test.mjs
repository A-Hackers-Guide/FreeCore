import { test } from "node:test";
import assert from "node:assert/strict";
import { slide, canMove, N } from "../logic/bloom.js";
const g = (arr) => arr.map((v) => (v === "S" ? { stone: 0 } : v ? { id: Math.random(), v } : null));
const vals = (grid) => grid.map((c) => (c ? (c.stone != null ? "S" + c.stone : c.v) : 0));
test("merge pairs once per move, left", () => {
  const r = slide(g([1, 1, 1, 1, 2, 0, 2, 0, 0, 0, 0, 0, 3, 3, 3, 0]), "left");
  assert.deepEqual(vals(r.grid).slice(0, 4), [2, 2, 0, 0]);
  assert.deepEqual(vals(r.grid).slice(4, 8), [3, 0, 0, 0]);
  assert.deepEqual(vals(r.grid).slice(12, 16), [4, 3, 0, 0]);
  assert.equal(r.gained, 4 + 4 + 8 + 16);
});
test("stones block and crack, two cracks remove", () => {
  let r = slide(g([1, 1, "S", 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), "right");
  assert.deepEqual(vals(r.grid).slice(0, 4), [0, 2, "S1", 0]);
  r = slide(g([0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).map((c, i) => (i === 3 ? { stone: 1 } : c)), "right");
  assert.deepEqual(vals(r.grid).slice(0, 4), [0, 0, 2, 0]);
  assert.deepEqual(r.removed, [3]);
});
test("no move when nothing slides", () => {
  const r = slide(g([1, 2, 1, 2, 2, 1, 2, 1, 1, 2, 1, 2, 2, 1, 2, 1]), "up");
  assert.equal(r.moved, false);
  assert.equal(canMove(r.grid), false);
  assert.equal(N, 4);
});
