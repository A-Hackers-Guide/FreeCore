import { test } from "node:test";
import assert from "node:assert/strict";
import { THREE, isDashWord, canMake, wordsFor, scoreWord, totalScore, makeRack, rackFrom, check, ranking, MIN_WORDS } from "../logic/letterdash.js";
import { mulberry32 } from "../lib/rng.js";

test("three-letter list is clean, unique and uppercase", () => {
  assert.ok(THREE.length >= 250, "size " + THREE.length);
  assert.equal(new Set(THREE).size, THREE.length);
  for (const w of THREE) assert.match(w, /^[A-Z]{3}$/);
  assert.ok(isDashWord("cat") && isDashWord("GARDEN") && !isDashWord("QZX") && !isDashWord("AB"));
});

test("racks always hold a 7-letter word and at least 15 answers", () => {
  for (let s = 1; s <= 80; s++) {
    const r = makeRack(mulberry32(s));
    assert.equal(r.letters.length, 7);
    assert.ok(r.sevens.length >= 1, "seven-letter word");
    assert.ok(r.sevens.includes(r.key));
    assert.ok(r.answers.length >= MIN_WORDS, `answers ${r.answers.length}`);
    assert.deepEqual([...r.key].sort(), [...r.letters].sort());
    for (const w of r.answers) { assert.ok(canMake(w, r.letters), w); assert.ok(w.length >= 3 && w.length <= 7); assert.ok(isDashWord(w)); }
    assert.equal(new Set(r.answers).size, r.answers.length);
  }
});

test("racks are deterministic per seed and rebuildable from letters", () => {
  const a = makeRack(mulberry32(7)), b = makeRack(mulberry32(7));
  assert.deepEqual(a.letters, b.letters);
  assert.deepEqual(rackFrom(a.letters).answers, a.answers);
});

test("word validation from the rack", () => {
  const rack = [..."GARDENS"];
  assert.ok(canMake("DANGERS", rack));
  assert.ok(!canMake("GREED", rack), "only one E");
  assert.equal(check("RAN", rack, []).ok, true);
  assert.equal(check("ran", rack, []).points, 1);
  assert.match(check("RA", rack, []).reason, /3 letters/);
  assert.match(check("ZOO", rack, []).reason, /rack letters/);
  assert.match(check("RAN", rack, ["RAN"]).reason, /Already/);
  assert.match(check("DRN", rack, []).reason, /word list/);
  assert.ok(wordsFor(rack).includes("GARDEN"));
});

test("scoring and ranking", () => {
  assert.deepEqual([3, 4, 5, 6, 7].map((n) => scoreWord("X".repeat(n))), [1, 2, 4, 6, 20]);
  assert.equal(totalScore(["CAT", "CART", "CARTS"]), 7);
  const r = ranking([5, 9, 5, 1]);
  assert.deepEqual(r.map((o) => [o.i, o.place]), [[1, 1], [0, 2], [2, 2], [3, 4]]);
});
