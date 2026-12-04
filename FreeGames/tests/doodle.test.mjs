import { test } from "node:test";
import assert from "node:assert/strict";
import { TIERS, TIER_NAMES, ALL_WORDS } from "../logic/doodle-words.js";
import { turnOrder, tierFor, pickWord, scoreTurn, leaders, resultText, GUESSER_PTS, DRAWER_PTS, QUICK_BONUS } from "../logic/doodle.js";
import { mulberry32 } from "../lib/rng.js";

test("word list: 300+ unique simple words in three tiers of 80+", () => {
  assert.deepEqual(TIER_NAMES, ["easy", "medium", "hard"]);
  assert.ok(ALL_WORDS.length >= 300, "size " + ALL_WORDS.length);
  assert.equal(new Set(ALL_WORDS).size, ALL_WORDS.length, "duplicates");
  for (const t of TIER_NAMES) assert.ok(TIERS[t].length >= 80, t + " " + TIERS[t].length);
  for (const w of ALL_WORDS) { assert.match(w, /^[a-z]+( [a-z]+)*$/, JSON.stringify(w)); assert.ok(w.length >= 3 && w.length <= 20, w); }
});

test("drawer rotation: everyone draws twice, in seat order", () => {
  for (let n = 3; n <= 6; n++) {
    const o = turnOrder(n);
    assert.equal(o.length, n * 2);
    for (let p = 0; p < n; p++) assert.equal(o.filter((x) => x === p).length, 2);
    assert.deepEqual(o.slice(0, n), [...Array(n).keys()]);
    assert.deepEqual(o.slice(n), [...Array(n).keys()]);
    for (let i = 1; i < o.length; i++) assert.notEqual(o[i], o[i - 1], "nobody draws twice in a row");
  }
});

test("tiers get harder on the second lap", () => {
  for (let n = 3; n <= 6; n++) {
    for (let t = 0; t < n; t++) assert.ok(["easy", "medium"].includes(tierFor(t, n)));
    for (let t = n; t < 2 * n; t++) assert.ok(["medium", "hard"].includes(tierFor(t, n)));
  }
});

test("word picking: deterministic per seed, from the tier, no repeats in a game", () => {
  for (let s = 1; s <= 40; s++) {
    const a = mulberry32(s), b = mulberry32(s), used = [], used2 = [];
    for (let t = 0; t < 12; t++) {
      const tier = tierFor(t, 6);
      const w = pickWord(a, tier, used), w2 = pickWord(b, tier, used2);
      assert.equal(w, w2);
      assert.ok(TIERS[tier].includes(w));
      assert.ok(!used.includes(w), "repeat " + w);
      used.push(w); used2.push(w2);
    }
  }
  // exhausting a tier falls back to other tiers without repeats
  const used = TIERS.easy.slice();
  const w = pickWord(mulberry32(3), "easy", used);
  assert.ok(!used.includes(w));
});

test("scoring: guesser +2, drawer +1, quick bonus, nobody scores nothing", () => {
  const s0 = [0, 0, 0, 0];
  let r = scoreTurn(s0, 1, 3, 12);
  assert.deepEqual(r.scores, [0, DRAWER_PTS, 0, GUESSER_PTS]);
  assert.deepEqual(s0, [0, 0, 0, 0], "input not mutated");
  r = scoreTurn(r.scores, 2, 0, 45);
  assert.deepEqual(r.scores, [GUESSER_PTS, DRAWER_PTS, DRAWER_PTS + QUICK_BONUS, GUESSER_PTS]);
  assert.equal(r.gained.length, 2);
  assert.deepEqual(scoreTurn(s0, 1, null, 50).scores, s0);
  assert.deepEqual(scoreTurn(s0, 1, 1, 50).scores, s0, "drawer can't guess own word");
});

test("winner and tie text", () => {
  assert.deepEqual(leaders([3, 7, 7, 1]), [1, 2]);
  const names = ["Ana", "Ben", "Cy"];
  let r = resultText([5, 9, 2], names);
  assert.equal(r.title, "Ben wins!"); assert.equal(r.winner, 1);
  assert.equal(r.detail, "Ben 9 · Ana 5 · Cy 2");
  r = resultText([4, 4, 1], names);
  assert.equal(r.title, "Tie: Ana & Ben"); assert.equal(r.winner, null);
});
