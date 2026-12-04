import { test } from "node:test";
import assert from "node:assert/strict";
import { newRound, canPlay, legalPlays, play, draw, pass, canPass, canDraw, reshuffle, chooseMove, applyMove, roundPoints, bestSuit, handPoints, top, handSize } from "../logic/eights.js";

const C = (r, s) => ({ s, r, up: true });
// A hand-built position: player 0 to move.
function fixed(hands, topCard, rules = {}, stock = null) {
  const st = newRound(hands.length, 1, rules);
  st.hands = hands.map((h) => h.slice());
  st.discard = [topCard];
  st.suit = topCard.s;
  if (stock) st.stock = stock.slice();
  st.turn = 0;
  return st;
}

test("deal: right hand sizes, 52 cards in play, starter is never an eight", () => {
  for (const n of [2, 3, 4]) for (let seed = 1; seed < 40; seed++) {
    const st = newRound(n, seed);
    assert.equal(st.hands.length, n);
    for (const h of st.hands) assert.equal(h.length, handSize(n));
    assert.notEqual(top(st).r, 8);
    const all = [...st.hands.flat(), ...st.stock, ...st.discard].map((c) => c.s * 13 + c.r);
    assert.equal(new Set(all).size, 52);
  }
});

test("legality: match suit or rank, eight always", () => {
  const st = fixed([[C(5, 1), C(9, 0), C(8, 3), C(9, 2)], [C(3, 3)]], C(9, 1));
  assert.ok(canPlay(st, C(5, 1)));  // same suit
  assert.ok(canPlay(st, C(9, 0)));  // same rank
  assert.ok(canPlay(st, C(8, 3)));  // wild
  assert.ok(!canPlay(st, C(4, 3)));
  assert.deepEqual(legalPlays(st), [0, 1, 2, 3]);
  assert.equal(play(st, 0, undefined).card.r, 5);
  assert.equal(st.turn, 1);
  assert.equal(play(st, 0), null); // 3 of clubs doesn't match 5 of hearts
});

test("wild eight sets the chosen suit and needs a suit", () => {
  const st = fixed([[C(8, 0), C(4, 2)], [C(3, 3), C(6, 3)]], C(9, 1));
  assert.equal(play(st, 0), null); // no suit given
  assert.ok(play(st, 0, 3));
  assert.equal(st.suit, 3);
  assert.deepEqual(legalPlays(st), [0, 1]); // clubs now fit
});

test("draw two stacks, can be passed on, and is taken in full", () => {
  const stock = [C(10, 0), C(11, 0), C(12, 0), C(13, 0), C(10, 3), C(11, 3)];
  const st = fixed([[C(2, 1), C(5, 0)], [C(2, 0), C(7, 3)], [C(6, 3), C(9, 2)]], C(4, 1), { twos: true }, stock);
  assert.equal(play(st, 0).effect, "draw2");
  assert.equal(st.pending, 2);
  assert.deepEqual(legalPlays(st), [0]); // only a 2 answers
  assert.equal(play(st, 0).effect, "draw2");
  assert.equal(st.pending, 4);
  assert.equal(st.turn, 2);
  assert.deepEqual(legalPlays(st), []);
  const r = draw(st);
  assert.equal(r.cards.length, 4);
  assert.ok(r.ended);
  assert.equal(st.hands[2].length, 6);
  assert.equal(st.pending, 0);
  assert.equal(st.turn, 0);
});

test("queen skips, ace reverses (and skips with two players); rules can be off", () => {
  let st = fixed([[C(12, 1), C(5, 0)], [C(3, 1)], [C(4, 1)]], C(9, 1), { queens: true });
  play(st, 0); assert.equal(st.turn, 2);
  st = fixed([[C(12, 1), C(5, 0)], [C(3, 1)], [C(4, 1)]], C(9, 1), { queens: false });
  play(st, 0); assert.equal(st.turn, 1);
  st = fixed([[C(1, 1), C(5, 0)], [C(3, 1)], [C(4, 1)]], C(9, 1), { aces: true });
  play(st, 0); assert.equal(st.dir, -1); assert.equal(st.turn, 2);
  st = fixed([[C(1, 1), C(5, 0)], [C(3, 1)]], C(9, 1), { aces: true });
  play(st, 0); assert.equal(st.turn, 0);
  st = fixed([[C(2, 1), C(5, 0)], [C(3, 1)]], C(9, 1), { twos: false });
  play(st, 0); assert.equal(st.pending, 0); assert.deepEqual(legalPlays(st), [0]);
});

test("drawing: playable card may be played or passed; unplayable ends the turn", () => {
  let st = fixed([[C(3, 3)], [C(5, 0)]], C(9, 1), {}, [C(6, 1)]);
  assert.ok(!canPass(st));
  let r = draw(st);
  assert.ok(!r.ended); assert.ok(st.drew);
  assert.deepEqual(legalPlays(st), [1]); // only the drawn card
  assert.ok(!canDraw(st));
  assert.ok(pass(st)); assert.equal(st.turn, 1);
  st = fixed([[C(3, 3)], [C(5, 0)]], C(9, 1), {}, [C(6, 0)]);
  r = draw(st);
  assert.ok(r.ended); assert.equal(st.turn, 1); assert.equal(st.hands[0].length, 2);
});

test("empty stock reshuffles the discard pile under the top card", () => {
  const st = fixed([[C(3, 3)], [C(5, 0)]], C(9, 1), {}, []);
  st.discard = [C(4, 2), C(6, 2), C(7, 2), C(9, 1)];
  assert.ok(reshuffle(st));
  assert.equal(st.discard.length, 1);
  assert.equal(top(st).r, 9);
  assert.equal(st.stock.length, 3);
  st.stock = []; st.discard = [C(4, 2), C(6, 2), C(9, 1)];
  const r = draw(st);
  assert.equal(r.cards.length, 1);
  assert.equal(st.discard.length, 1);
});

test("nothing to draw and nothing to play: pass; everyone stuck ends the round", () => {
  const st = fixed([[C(3, 3), C(13, 3)], [C(5, 0)]], C(9, 1), {}, []);
  assert.ok(!canDraw(st));
  assert.ok(canPass(st));
  pass(st); pass(st);
  assert.ok(st.over);
  assert.equal(st.winner, 1); // 5 points vs 13
});

test("going out ends the round and scores the other hands", () => {
  const st = fixed([[C(8, 1)], [C(13, 0), C(8, 2), C(4, 3)], [C(1, 0)]], C(9, 1));
  const r = play(st, 0, 2);
  assert.ok(r.out); assert.ok(st.over); assert.equal(st.winner, 0);
  assert.equal(roundPoints(st), 10 + 50 + 4 + 1);
  assert.equal(handPoints([C(12, 0), C(7, 1)]), 17);
  assert.deepEqual(legalPlays(st), []);
});

test("bestSuit picks the suit we hold most of", () => {
  assert.equal(bestSuit([C(8, 0), C(3, 2), C(5, 2), C(9, 1)], 0), 2);
});

test("AI always makes legal moves and games finish", () => {
  for (const lvl of [0, 1, 2]) for (const n of [2, 3, 4]) for (let seed = 1; seed <= 25; seed++) {
    const st = newRound(n, seed * 7 + n, { twos: true, queens: true, aces: true });
    let k = 0, rs = seed;
    const rng = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
    while (!st.over && k++ < 2000) {
      const m = chooseMove(st, lvl, rng);
      if (m.type === "play") assert.ok(legalPlays(st).includes(m.idx), "AI played an illegal card");
      if (m.type === "draw") assert.ok(canDraw(st));
      if (m.type === "pass") assert.ok(canPass(st));
      assert.ok(applyMove(st, m), "move rejected: " + JSON.stringify(m));
    }
    assert.ok(st.over, `game n=${n} lvl=${lvl} seed=${seed} did not finish`);
    assert.ok(st.winner >= 0 && st.winner < n);
    const total = st.hands.flat().length + st.stock.length + st.discard.length;
    assert.equal(total, 52);
  }
});
