import test from "node:test";
import assert from "node:assert/strict";
import { newMatch, deal, bidOptions, bid, legal, play, trickWinner, roundPoints, finishRound, matchOver, leaders, aiBid, aiPlay, validMatch, validRound, LENGTHS } from "../logic/calltrick.js";
import { mulberry32 } from "../lib/rng.js";

const C = (s, r) => ({ s, r });

test("deal: four hands of the round's size, a turned-up trump card, no card twice", () => {
  const m = newMatch("short"), r = deal(m, mulberry32(1));
  assert.equal(r.size, LENGTHS.short[0]);
  for (const h of r.hands) assert.equal(h.length, r.size);
  assert.equal(r.trump, r.turnup.s);
  assert.ok(validRound(r));
  assert.equal(r.turn, 1, "the player after the dealer calls first");
});

test("calls: the dealer can't make them add up to the tricks available", () => {
  const m = newMatch(), r = deal(m, mulberry32(2)); // size 5, dealer 0
  bid(r, 1); bid(r, 2); bid(r, 1);
  assert.equal(r.turn, 0);
  assert.ok(!bidOptions(r).includes(1), "1 would make 5");
  assert.equal(bid(r, 1), false);
  assert.ok(bid(r, 0));
  assert.equal(r.phase, "play");
  assert.equal(r.turn, 1);
});

test("tricks: follow suit, trumps beat everything, aces high", () => {
  assert.equal(trickWinner([{ p: 0, c: C(1, 5) }, { p: 1, c: C(1, 1) }, { p: 2, c: C(1, 13) }, { p: 3, c: C(0, 2) }], 2), 1, "ace of the suit led");
  assert.equal(trickWinner([{ p: 0, c: C(1, 5) }, { p: 1, c: C(1, 1) }, { p: 2, c: C(2, 2) }, { p: 3, c: C(0, 13) }], 2), 2, "small trump wins");
  assert.equal(trickWinner([{ p: 0, c: C(1, 5) }, { p: 1, c: C(3, 1) }, { p: 2, c: C(1, 6) }, { p: 3, c: C(0, 13) }], 2), 2, "off-suit ace doesn't");
  const r = { phase: "play", turn: 1, hands: [[], [C(1, 3), C(0, 9)], [], []], trick: [{ p: 0, c: C(1, 10) }], played: [], won: [0, 0, 0, 0], trump: 2 };
  assert.deepEqual(legal(r), [C(1, 3)], "must follow");
  assert.equal(play(r, C(0, 9)).ok, false);
  r.hands[1] = [C(0, 9), C(3, 4)];
  assert.equal(legal(r).length, 2, "void: anything goes");
});

test("scoring: exactly your call scores 10 + the call, anything else nothing", () => {
  assert.equal(roundPoints(0, 0), 10);
  assert.equal(roundPoints(3, 3), 13);
  assert.equal(roundPoints(2, 3), 0);
  assert.equal(roundPoints(2, 1), 0);
});

test("a whole match between computer players follows the rules", () => {
  for (const len of ["short", "long"]) {
    const rng = mulberry32(len.length), m = newMatch(len);
    while (!matchOver(m)) {
      const r = deal(m, rng);
      while (r.phase === "bid") assert.ok(bid(r, aiBid(r, r.turn % 3, rng)));
      assert.notEqual(r.bids.reduce((a, b) => a + b, 0), r.size, "somebody must miss");
      let tricks = 0;
      while (r.phase === "play") { const c = aiPlay(r, r.turn % 3, rng); assert.ok(legal(r).some((x) => x.s === c.s && x.r === c.r)); const res = play(r, c); assert.ok(res.ok); if (res.trickDone) tricks++; }
      assert.equal(tricks, r.size);
      assert.equal(r.won.reduce((a, b) => a + b, 0), r.size);
      const pts = finishRound(m, r);
      pts.forEach((v, p) => assert.equal(v, roundPoints(r.bids[p], r.won[p])));
    }
    assert.ok(validMatch(m));
    assert.equal(m.history.length, LENGTHS[len].length);
    assert.ok(leaders(m).length >= 1);
  }
});

test("sharp computers out-score easy ones over many matches", () => {
  const tot = [0, 0];
  for (let g = 0; g < 60; g++) {
    const rng = mulberry32(100 + g), m = newMatch("short"); m.dealer = g % 4;
    const lv = [2, 0, 2, 0];
    while (!matchOver(m)) { const r = deal(m, rng); while (r.phase === "bid") bid(r, aiBid(r, lv[r.turn], rng)); while (r.phase === "play") play(r, aiPlay(r, lv[r.turn], rng)); finishRound(m, r); }
    tot[0] += m.scores[0] + m.scores[2]; tot[1] += m.scores[1] + m.scores[3];
  }
  assert.ok(tot[0] > tot[1], `sharp ${tot[0]} vs easy ${tot[1]}`);
});

test("save validation", () => {
  const m = newMatch(), r = deal(m, mulberry32(3));
  assert.ok(validMatch(m) && validRound(r));
  assert.equal(validRound({ ...r, hands: [r.hands[0], r.hands[0], r.hands[2], r.hands[3]] }), false, "duplicate cards");
  assert.equal(validMatch({ ...m, scores: [1, 2] }), false);
});
