import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../lib/rng.js";
import { QUESTIONS, CATEGORIES, SOLO_COUNT, MAX_ROUNDS, MAX_STREAK, byCat, pickRound, pickFromCat, shuffleOrder, correctSlot, scoreAnswer, soloRating, newFeatherGame, applyAnswer, spinTarget, missingCats, leader, standings } from "../logic/owl.js";

test("question bank: size, categories, integrity", () => {
  assert.ok(QUESTIONS.length >= 240, "only " + QUESTIONS.length);
  assert.equal(CATEGORIES.length, 8);
  for (const c of CATEGORIES) assert.ok(byCat(c).length >= 25, c + " has " + byCat(c).length);
  const seen = new Set();
  for (const q of QUESTIONS) {
    assert.ok(CATEGORIES.includes(q.cat), q.cat);
    assert.ok(q.q.length > 8 && q.q.length <= 70, "question length: " + q.q);
    const key = q.q.toLowerCase();
    assert.ok(!seen.has(key), "duplicate: " + q.q);
    seen.add(key);
    assert.equal(q.a.length, 4, q.q);
    assert.equal(new Set(q.a.map((s) => s.toLowerCase())).size, 4, "options not unique: " + q.q);
    for (const a of q.a) assert.ok(a.length >= 1 && a.length <= 32, "option length: " + a);
    assert.ok(Number.isInteger(q.c) && q.c >= 0 && q.c < 4, q.q);
  }
  // correct answers are spread over all four positions
  const pos = [0, 0, 0, 0];
  for (const q of QUESTIONS) pos[q.c]++;
  for (const n of pos) assert.ok(n > QUESTIONS.length / 6);
});

test("solo rounds: no repeats, mixed categories, deterministic per seed", () => {
  for (let s = 1; s <= 50; s++) {
    const r = pickRound(mulberry32(s));
    assert.equal(r.length, SOLO_COUNT);
    assert.equal(new Set(r).size, SOLO_COUNT);
    for (const i of r) assert.ok(QUESTIONS[i]);
    assert.ok(new Set(r.map((i) => QUESTIONS[i].cat)).size >= 8);
    assert.deepEqual(pickRound(mulberry32(s)), r);
  }
  assert.notDeepEqual(pickRound(mulberry32(1)), pickRound(mulberry32(2)));
});

test("pickFromCat cycles through a category without repeats, then resets", () => {
  const rng = mulberry32(9), used = [];
  const n = byCat("Food").length, got = new Set();
  for (let k = 0; k < n; k++) { const i = pickFromCat(rng, "Food", used); assert.equal(QUESTIONS[i].cat, "Food"); got.add(i); }
  assert.equal(got.size, n);
  const again = pickFromCat(rng, "Food", used);
  assert.equal(QUESTIONS[again].cat, "Food");
});

test("option shuffling keeps track of the right answer", () => {
  const rng = mulberry32(4);
  for (let qi = 0; qi < QUESTIONS.length; qi++) {
    const o = shuffleOrder(rng);
    assert.deepEqual([...o].sort(), [0, 1, 2, 3]);
    assert.equal(QUESTIONS[qi].a[o[correctSlot(qi, o)]], QUESTIONS[qi].a[QUESTIONS[qi].c]);
  }
});

test("scoring: 100 + speed bonus, zero when wrong", () => {
  assert.equal(scoreAnswer(false, 15), 0);
  assert.equal(scoreAnswer(true, 15), 200);
  assert.equal(scoreAnswer(true, 0), 100);
  assert.equal(scoreAnswer(true, 7.5), 150);
  assert.equal(scoreAnswer(true, 99), 200);
  assert.ok(scoreAnswer(true, 10) > scoreAnswer(true, 5));
  assert.match(soloRating(10), /Wise/);
  assert.equal(typeof soloRating(0), "string");
});

test("feather game: right answer earns a feather and keeps the turn, up to the streak cap", () => {
  const fg = newFeatherGame(3);
  let r = applyAnswer(fg, "Food", true, 150);
  assert.ok(r.again); assert.equal(fg.turn, 0); assert.deepEqual(fg.players[0].feathers, ["Food"]); assert.equal(fg.players[0].points, 150);
  r = applyAnswer(fg, "Nature", true, 120); assert.ok(r.again);
  r = applyAnswer(fg, "History", true, 110); // third in a row: passes anyway
  assert.equal(MAX_STREAK, 3);
  assert.ok(r.passed); assert.equal(fg.turn, 1); assert.equal(fg.players[0].feathers.length, 3);
  r = applyAnswer(fg, "Food", false); assert.ok(r.passed); assert.equal(fg.turn, 2);
  r = applyAnswer(fg, "Food", false); assert.ok(r.passed); assert.equal(fg.turn, 0); assert.equal(fg.round, 2);
});

test("feather game: spin only lands on missing categories; collecting all 8 wins", () => {
  const fg = newFeatherGame(2), rng = mulberry32(3);
  for (let k = 0; k < 7; k++) {
    const c = spinTarget(rng, fg);
    assert.ok(missingCats(fg).includes(c));
    fg.streak = 0; // keep the turn for the test
    const r = applyAnswer(fg, c, true, 100);
    assert.ok(!r.over);
  }
  assert.equal(missingCats(fg).length, 1);
  fg.streak = 0;
  const r = applyAnswer(fg, spinTarget(rng, fg), true, 100);
  assert.ok(r.over); assert.equal(r.winner, 0); assert.ok(fg.over);
});

test("feather game: after the last round the most feathers (then points) wins", () => {
  const fg = newFeatherGame(2);
  fg.players[0].feathers = ["Food", "Nature"]; fg.players[0].points = 100;
  fg.players[1].feathers = ["Food", "Nature"]; fg.players[1].points = 300;
  fg.round = MAX_ROUNDS; fg.turn = 1;
  const r = applyAnswer(fg, "Science", false);
  assert.ok(r.over); assert.equal(r.winner, 1);
  assert.equal(leader(fg), 1);
  assert.deepEqual(standings(fg).map((s) => s.i), [1, 0]);
  fg.players[0].feathers.push("Science");
  assert.equal(leader(fg), 0);
});
