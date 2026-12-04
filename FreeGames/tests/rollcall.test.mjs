import { test } from "node:test";
import assert from "node:assert/strict";
import { CATS, scoreFor, newGame, roll, toggleHold, scoreCat, total, bonusOf, upperSum, aiStep, makePlanner, bestCat, openCats, winners } from "../logic/rollcall.js";
import { mulberry32 } from "../lib/rng.js";

const C = Object.fromEntries(CATS.map((c, i) => [c.id, i]));

test("upper boxes score the sum of that face", () => {
  assert.equal(scoreFor(C.ones, [1, 1, 2, 3, 1]), 3);
  assert.equal(scoreFor(C.twos, [2, 2, 2, 2, 5]), 8);
  assert.equal(scoreFor(C.threes, [1, 2, 4, 5, 6]), 0);
  assert.equal(scoreFor(C.fours, [4, 4, 1, 1, 1]), 8);
  assert.equal(scoreFor(C.fives, [5, 5, 5, 5, 5]), 25);
  assert.equal(scoreFor(C.sixes, [6, 1, 6, 2, 6]), 18);
});

test("lower boxes", () => {
  assert.equal(scoreFor(C.three, [3, 3, 3, 1, 6]), 16);
  assert.equal(scoreFor(C.three, [3, 3, 2, 1, 6]), 0);
  assert.equal(scoreFor(C.four, [2, 2, 2, 2, 6]), 14);
  assert.equal(scoreFor(C.four, [2, 2, 2, 5, 6]), 0);
  assert.equal(scoreFor(C.full, [2, 2, 5, 5, 5]), 25);
  assert.equal(scoreFor(C.full, [2, 2, 5, 5, 6]), 0);
  assert.equal(scoreFor(C.full, [4, 4, 4, 4, 4]), 0);
  assert.equal(scoreFor(C.small, [1, 2, 3, 4, 6]), 30);
  assert.equal(scoreFor(C.small, [3, 4, 5, 6, 6]), 30);
  assert.equal(scoreFor(C.small, [2, 3, 3, 4, 5]), 30);
  assert.equal(scoreFor(C.small, [1, 2, 3, 5, 6]), 0);
  assert.equal(scoreFor(C.big, [2, 3, 4, 5, 6]), 40);
  assert.equal(scoreFor(C.big, [1, 2, 3, 4, 5]), 40);
  assert.equal(scoreFor(C.big, [1, 2, 3, 4, 6]), 0);
  assert.equal(scoreFor(C.five, [6, 6, 6, 6, 6]), 50);
  assert.equal(scoreFor(C.five, [6, 6, 6, 6, 5]), 0);
  assert.equal(scoreFor(C.any, [6, 5, 4, 1, 1]), 17);
});

test("upper bonus at 63 and extra Five Alike bonus", () => {
  const s = newGame(1), p = s.players[0];
  p.card = [3, 6, 9, 12, 15, 18, null, null, null, null, null, null, null];
  assert.equal(upperSum(p), 63); assert.equal(bonusOf(p), 35); assert.equal(total(p), 98);
  p.card[0] = 2; assert.equal(bonusOf(p), 0);
  p.card[C.five] = 50;
  s.rolls = 1; s.dice = [4, 4, 4, 4, 4];
  const r = scoreCat(s, C.four);
  assert.equal(r.points, 20); assert.equal(r.extra, 100); assert.equal(p.extra, 100);
});

test("rolls, holds and turn rules", () => {
  const s = newGame(2), rng = mulberry32(5);
  assert.equal(toggleHold(s, 0), false, "no holding before the first roll");
  assert.equal(scoreCat(s, 0), null, "no scoring before rolling");
  roll(s, rng); assert.equal(s.rolls, 1);
  toggleHold(s, 2); const kept = s.dice[2];
  roll(s, rng); roll(s, rng);
  assert.equal(s.dice[2], kept);
  assert.equal(roll(s, rng), false, "only three rolls");
  assert.equal(toggleHold(s, 1), false);
  scoreCat(s, C.any);
  assert.equal(s.turn, 1); assert.equal(s.rolls, 0);
  roll(s, rng);
  assert.equal(scoreCat(s, C.any).points > 0, true);
  assert.equal(s.turn, 0); assert.equal(s.round, 1);
  roll(s, rng);
  assert.equal(scoreCat(s, C.any), null, "a box is used only once");
});

test("seeded rolls are the same whatever is held", () => {
  const a = newGame(1), b = newGame(1);
  roll(a, mulberry32(9)); const r2 = mulberry32(9); roll(b, r2);
  b.held = [true, false, true, false, false];
  const ra = mulberry32(9); roll(newGame(1), ra); roll(a, ra); roll(b, r2);
  for (const i of [1, 3, 4]) assert.equal(a.dice[i], b.dice[i]);
});

test("AI holds sensibly and picks legal boxes", () => {
  const p = newGame(1).players[0];
  const pl = makePlanner(p);
  const m = pl.holds([6, 6, 6, 2, 1], 2);
  assert.ok(m & 1 && m & 2 && m & 4, "keeps the three sixes");
  assert.equal(pl.holds([2, 3, 4, 5, 6], 2), 31, "stands on a big run");
  assert.equal(bestCat([2, 3, 4, 5, 6], p).cat, C.big);
  assert.equal(bestCat([5, 5, 5, 5, 5], p).cat, C.five);
  p.card[C.big] = 40;
  assert.equal(bestCat([2, 3, 4, 5, 6], p).cat, C.small);
  // full card but one box: AI must pick it
  p.card = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, null, 12];
  assert.equal(bestCat([1, 2, 3, 3, 6], p).cat, C.five);
});

test("AI plays a full 2-player game; game ends after 13 turns each", () => {
  const s = newGame(2), rng = mulberry32(42);
  let steps = 0, scored = 0;
  while (!s.over && steps++ < 2000) {
    const p = s.players[s.turn];
    const st = aiStep(s);
    if (st.type === "roll") { s.held = st.held; assert.ok(roll(s, rng)); }
    else { assert.ok(openCats(p).includes(st.cat)); assert.ok(scoreCat(s, st.cat)); scored++; }
  }
  assert.ok(s.over); assert.equal(scored, 26); assert.equal(s.round, 13);
  for (const p of s.players) { assert.equal(openCats(p).length, 0); assert.ok(total(p) > 60, "AI scores reasonably: " + total(p)); }
  assert.ok(winners(s).length >= 1);
});

test("AI averages a decent score", () => {
  let sum = 0; const N = 12;
  for (let g = 0; g < N; g++) {
    const s = newGame(1), rng = mulberry32(100 + g);
    while (!s.over) { const st = aiStep(s); if (st.type === "roll") { s.held = st.held; roll(s, rng); } else scoreCat(s, st.cat); }
    sum += total(s.players[0]);
  }
  assert.ok(sum / N > 170, "average " + sum / N);
});
