import test from "node:test";
import assert from "node:assert/strict";
import { makeField, makeSafe, reveal, chord, isWon, neighbours } from "../logic/mines.js";
import { mulberry32 } from "../lib/rng.js";

test("field has the right number of mines and correct counts", () => {
  const f = makeField(16, 16, 40, mulberry32(3));
  assert.equal(f.mine.reduce((a, b) => a + b, 0), 40);
  for (let i = 0; i < 256; i++) assert.equal(f.near[i], neighbours(16, 16, i).reduce((a, j) => a + f.mine[j], 0));
  assert.equal(f.mine[f.start], 0); assert.equal(f.near[f.start], 0);
});
test("first click is always safe and opens an area", () => {
  for (let s = 0; s < 20; s++) {
    const f = makeField(9, 9, 10, mulberry32(s));
    const i = s * 4 % 81;
    makeSafe(f, i);
    assert.equal(f.mine.reduce((a, b) => a + b, 0), 10);
    for (const j of [i, ...neighbours(9, 9, i)]) assert.equal(f.mine[j], 0);
    const st = new Uint8Array(81);
    const r = reveal(f, st, i);
    assert.equal(r.boom, -1);
    assert.ok(r.opened.length >= 1);
  }
});
test("flood fill, chord and win detection", () => {
  // 3x3 with one mine in the corner
  const f = { w: 3, h: 3, n: 1, mine: Uint8Array.from([1, 0, 0, 0, 0, 0, 0, 0, 0]), near: new Uint8Array(9) };
  for (let i = 0; i < 9; i++) f.near[i] = neighbours(3, 3, i).reduce((a, j) => a + f.mine[j], 0);
  const st = new Uint8Array(9);
  const r = reveal(f, st, 8);
  assert.equal(r.opened.length, 8);
  assert.ok(isWon(f, st));
  const st2 = new Uint8Array(9);
  reveal(f, st2, 4); // a "1"
  assert.equal(chord(f, st2, 4).opened.length, 0); // no flag yet
  st2[0] = 2;
  const c = chord(f, st2, 4);
  assert.equal(c.boom, -1);
  assert.ok(isWon(f, st2));
  const st3 = new Uint8Array(9);
  assert.equal(reveal(f, st3, 0).boom, 0);
});
test("seeded fields are deterministic", () => {
  assert.deepEqual([...makeField(24, 16, 80, mulberry32(9)).mine], [...makeField(24, 16, 80, mulberry32(9)).mine]);
});
