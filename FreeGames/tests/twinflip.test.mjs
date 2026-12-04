import { test } from "node:test";
import assert from "node:assert/strict";
import { ICONS, SIZES, makeDeck, newGame, flip, hide, isOver, pairsLeft, leaders } from "../logic/twinflip.js";
import { mulberry32 } from "../lib/rng.js";

test("enough distinct icons for the largest table", () => {
  assert.ok(ICONS.length >= 24);
  assert.equal(new Set(ICONS).size, ICONS.length);
  for (const [c, r] of SIZES) { assert.equal((c * r) % 2, 0); assert.ok((c * r) / 2 <= ICONS.length); }
});

test("decks hold every icon exactly twice and are seeded", () => {
  for (let s = 1; s <= 30; s++) {
    for (const pairs of [6, 8, 15]) {
      const d = makeDeck(mulberry32(s), pairs);
      assert.equal(d.length, pairs * 2);
      const counts = {};
      for (const x of d) counts[x] = (counts[x] || 0) + 1;
      assert.equal(Object.keys(counts).length, pairs);
      for (const k in counts) { assert.equal(counts[k], 2); assert.ok(+k >= 0 && +k < ICONS.length); }
    }
  }
  assert.deepEqual(makeDeck(mulberry32(5), 8), makeDeck(mulberry32(5), 8));
  assert.notDeepEqual(makeDeck(mulberry32(5), 8), makeDeck(mulberry32(6), 8));
});

// Helper: positions of a pair and of two non-matching cards.
const pairOf = (s) => { const i = s.owner.findIndex((o) => o === -1); return [i, s.deck.findIndex((x, j) => j !== i && x === s.deck[i] && s.owner[j] === -1)]; };
const missOf = (s) => { const i = s.owner.findIndex((o) => o === -1); return [i, s.deck.findIndex((x, j) => x !== s.deck[i] && s.owner[j] === -1)]; };

test("match logic", () => {
  let s = newGame(mulberry32(1), 1, 1);
  const [a, b] = pairOf(s);
  let r = flip(s, a); assert.equal(r.result, "first");
  assert.equal(flip(r.s, a).result, "invalid", "same card twice");
  r = flip(r.s, b); assert.equal(r.result, "match");
  s = r.s;
  assert.equal(s.moves, 1); assert.equal(s.pairs[0], 1); assert.equal(s.owner[a], 0); assert.deepEqual(s.up, []);
  assert.equal(flip(s, a).result, "invalid", "matched card");
  const [c, d] = missOf(s);
  r = flip(flip(s, c).s, d); assert.equal(r.result, "miss");
  assert.equal(r.s.misses, 1); assert.equal(r.s.moves, 2);
  assert.equal(flip(r.s, pairOf(r.s)[0] === c ? d : c).result, "invalid", "third card while two are up");
  s = hide(r.s); assert.deepEqual(s.up, []); assert.equal(s.streak, 0);
});

test("turn passing: a match keeps the turn, a miss passes it", () => {
  let s = newGame(mulberry32(2), 0, 3);
  let [a, b] = pairOf(s);
  s = flip(flip(s, a).s, b).s; assert.equal(s.turn, 0);
  [a, b] = missOf(s);
  s = hide(flip(flip(s, a).s, b).s); assert.equal(s.turn, 1);
  [a, b] = missOf(s);
  s = hide(flip(flip(s, a).s, b).s); assert.equal(s.turn, 2);
  [a, b] = missOf(s);
  s = hide(flip(flip(s, a).s, b).s); assert.equal(s.turn, 0, "wraps around");
  [a, b] = pairOf(s);
  s = flip(flip(s, a).s, b).s; assert.equal(s.turn, 0); assert.equal(s.pairs[0], 2);
});

test("end detection and leaders", () => {
  let s = newGame(mulberry32(3), 0, 2);
  assert.equal(pairsLeft(s), 6);
  let guard = 0;
  while (!isOver(s) && guard++ < 100) {
    if (s.turn === 1 || pairsLeft(s) === 1) { const [a, b] = pairOf(s); s = flip(flip(s, a).s, b).s; }
    else { const [a, b] = missOf(s); s = hide(flip(flip(s, a).s, b).s); }
  }
  assert.ok(isOver(s)); assert.equal(pairsLeft(s), 0);
  assert.equal(s.pairs[0] + s.pairs[1], 6);
  assert.deepEqual(leaders(s), s.pairs[0] > s.pairs[1] ? [0] : s.pairs[1] > s.pairs[0] ? [1] : [0, 1]);
  assert.deepEqual(leaders({ pairs: [3, 3, 1] }), [0, 1]);
});
