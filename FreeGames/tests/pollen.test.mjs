import { test } from "node:test";
import assert from "node:assert/strict";
import { WORDS, WORD_SET, isWord } from "../logic/dict.js";
import { makeHive, hiveFrom, check, scoreWord, rankOf, RANKS, totalScore, bloomWords, MIN_ANSWERS, MAX_ANSWERS } from "../logic/pollen.js";
import { ANSWERS } from "../logic/letterlock.js";
import { mulberry32 } from "../lib/rng.js";

test("dictionary: several thousand clean, unique, uppercase words of 4-9 letters", () => {
  assert.ok(WORDS.length >= 4000, "size " + WORDS.length);
  assert.equal(new Set(WORDS).size, WORDS.length);
  for (const w of WORDS) assert.match(w, /^[A-Z]{4,9}$/);
  assert.deepEqual(WORDS, [...WORDS].sort());
  assert.ok(isWord("garden") && isWord("HONEY") && !isWord("QZXV"));
  for (const bad of ["WEDNESDAY", "ALOHA", "BIGOT"]) assert.ok(!WORD_SET.has(bad), bad);
});
test("dictionary covers most common five-letter words from Letterlock", () => {
  const hit = ANSWERS.filter((w) => WORD_SET.has(w)).length;
  assert.ok(hit / ANSWERS.length > 0.5, `${hit}/${ANSWERS.length}`);
});
test("there are plenty of full-bloom (7 distinct letters, no S) words", () => {
  const b = bloomWords();
  assert.ok(b.length >= 150);
  for (const w of b) { assert.equal(new Set(w).size, 7); assert.ok(!w.includes("S")); }
});
test("generated hives are valid, rich and deterministic per seed", () => {
  for (let s = 1; s <= 60; s++) {
    const h = makeHive(mulberry32(s));
    assert.equal(h.letters.length, 7);
    assert.equal(new Set(h.letters).size, 7);
    assert.ok(!h.letters.includes("S"));
    assert.equal(h.letters[0], h.centre);
    assert.ok(h.answers.length >= MIN_ANSWERS && h.answers.length <= MAX_ANSWERS, "count " + h.answers.length);
    assert.ok(h.blooms.length >= 1, "has a full-bloom word");
    const set = new Set(h.letters);
    for (const w of h.answers) {
      assert.ok(WORD_SET.has(w));
      assert.ok(w.length >= 4);
      assert.ok(w.includes(h.centre), w + " has centre");
      assert.ok([...w].every((c) => set.has(c)), w + " only hive letters");
    }
    // completeness: every dictionary word that qualifies is an answer
    const expect = WORDS.filter((w) => w.includes(h.centre) && [...w].every((c) => set.has(c)));
    assert.deepEqual(h.answers, expect);
    assert.equal(h.max, totalScore(h.answers, h.letters));
    const again = makeHive(mulberry32(s));
    assert.deepEqual(again.letters, h.letters);
  }
});
test("scoring: 4 letters = 1, longer = length, full bloom +7", () => {
  const L = ["T", "R", "A", "I", "N", "E", "D"];
  assert.equal(scoreWord("TRAIN", L), 5);
  assert.equal(scoreWord("RAIN", L), 1);
  assert.equal(scoreWord("TRAINED", L), 14);
  assert.equal(scoreWord("DETAIN", L), 6);
});
test("check explains rejections", () => {
  const h = hiveFrom("A", ["T", "R", "I", "N", "E", "D"]);
  assert.equal(check("TEN", h).reason, "short");
  assert.equal(check("TIRED", h).reason, "centre");
  assert.equal(check("PAINT", h).reason, "letters");
  assert.equal(check("RAAD", h).reason, "unknown");
  const ok = check("train", h);
  assert.ok(ok.ok); assert.equal(ok.points, 5); assert.equal(ok.bloom, false);
  assert.equal(check("TRAIN", h, ["TRAIN"]).reason, "found");
  assert.ok(check("TRAINED", h).bloom);
});
test("rank ladder climbs with score and tops out at the max", () => {
  assert.equal(rankOf(0, 200), 0);
  assert.equal(rankOf(200, 200), RANKS.length - 1);
  assert.equal(rankOf(199, 200), RANKS.length - 2);
  let prev = 0;
  for (let s = 0; s <= 200; s++) { const r = rankOf(s, 200); assert.ok(r >= prev); prev = r; }
  assert.equal(new Set(RANKS.map((r) => r.name)).size, RANKS.length);
});
