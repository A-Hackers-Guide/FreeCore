import test from "node:test";
import assert from "node:assert/strict";
import { newGame, ask, fish, aiAsk, layDown, normalize, targets, totalSets, winners, cleanState, count, kindsIn, KINDS, NAMES, PLURAL } from "../logic/fishpond.js";
import { mulberry32 } from "../lib/rng.js";

const allCards = (s) => [...s.pond, ...s.hands.flat(), ...s.sets.flat().flatMap((k) => [k, k, k, k])].sort((a, b) => a - b);
const fullDeck = Array.from({ length: 52 }, (_, i) => Math.floor(i / 4));
const blank = (n) => ({ pond: [], hands: Array.from({ length: n }, () => []), sets: Array.from({ length: n }, () => []), turn: 0, know: Array.from({ length: n }, () => Array(KINDS).fill(0)), clock: 1, over: false });

test("13 creatures with names", () => { assert.equal(NAMES.length, 13); assert.equal(PLURAL.length, 13); assert.equal(new Set(NAMES).size, 13); });

test("deal sizes: 7 each for two players, 5 each for three or four", () => {
  for (const [n, per] of [[2, 7], [3, 5], [4, 5]]) {
    const s = newGame(mulberry32(n * 11), n);
    assert.equal(s.hands.length, n);
    for (let p = 0; p < n; p++) assert.equal(s.hands[p].length + s.sets[p].length * 4, per);
    assert.deepEqual(allCards(s), fullDeck);
  }
});

test("a hit hands over every matching card and the asker goes again", () => {
  const s = blank(2);
  s.hands[0] = [2, 5]; s.hands[1] = [2, 2, 7]; s.pond = [9, 9];
  const r = ask(s, 0, 1, 2);
  assert.ok(r.ok); assert.equal(r.got, 2); assert.equal(r.again, true);
  assert.equal(count(s.hands[0], 2), 3); assert.deepEqual(s.hands[1], [7]);
  assert.equal(s.turn, 0);
  assert.equal(s.pond.length, 2, "no fishing after a hit");
});

test("a miss means fishing; catching the asked creature gives another turn", () => {
  const s = blank(2);
  s.hands[0] = [4]; s.hands[1] = [1]; s.pond = [8, 4];
  const r = ask(s, 0, 1, 4);
  assert.equal(r.got, 0); assert.equal(r.drew, 4); assert.equal(r.lucky, true); assert.equal(s.turn, 0);
  const r2 = ask(s, 0, 1, 4);
  assert.equal(r2.drew, 8); assert.equal(r2.lucky, false); assert.equal(s.turn, 1, "turn passes");
});

test("illegal asks are refused", () => {
  const s = blank(2);
  s.hands[0] = [3]; s.hands[1] = [3];
  assert.equal(ask(s, 0, 1, 5).ok, false, "must hold the creature");
  assert.equal(ask(s, 0, 0, 3).ok, false, "can't ask yourself");
  assert.equal(ask(s, 1, 0, 3).ok, false, "not your turn");
});

test("four of a kind are laid down at once", () => {
  const s = blank(2);
  s.hands[0] = [6, 6, 6, 1]; s.hands[1] = [6, 2]; s.pond = [0, 0];
  const r = ask(s, 0, 1, 6);
  assert.deepEqual(r.sets, [6]); assert.deepEqual(s.sets[0], [6]); assert.deepEqual(s.hands[0], [1]);
  const t = blank(1); t.hands[0] = [3, 3, 3, 3, 4]; assert.deepEqual(layDown(t, 0), [3]);
});

test("an empty hand draws from the pond; game ends when all 13 sets are made", () => {
  const s = blank(2);
  s.hands[0] = [0]; s.hands[1] = [0, 0, 0]; s.pond = [5];
  for (let k = 1; k < KINDS; k++) s.sets[k % 2].push(k);
  // all but creature 0 are down; card 5 in the pond would break the count, so use a clean end:
  s.pond = [];
  const r = ask(s, 0, 1, 0);
  assert.deepEqual(r.sets, [0]);
  assert.equal(totalSets(s), KINDS); assert.equal(s.over, true);
  assert.deepEqual(winners(s), [0]);
  const e = blank(2); e.hands[1] = [2]; e.pond = [7]; e.turn = 0;
  const ref = normalize(e);
  assert.deepEqual(ref.map((x) => x.p), [0]); assert.deepEqual(e.hands[0], [7]);
});

test("fishing without asking only when nobody else has cards", () => {
  const s = blank(2); s.hands[0] = [1]; s.hands[1] = []; s.pond = [1, 2];
  assert.equal(fish(s, 0).ok, true);
  const t = blank(2); t.hands[0] = [1]; t.hands[1] = [3]; t.pond = [2];
  assert.equal(fish(t, 0).ok, false);
});

test("whole games finish and conserve the deck, every level", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const n = 2 + (seed % 3), s = newGame(mulberry32(seed), n), rng = mulberry32(seed * 7);
    let guard = 0;
    while (!s.over && guard++ < 2000) {
      const p = s.turn, a = aiAsk(s, p, seed % 3, rng);
      if (a) { assert.ok(s.hands[p].includes(a.k), "AI asks only for creatures it holds"); assert.notEqual(a.to, p); assert.ok(ask(s, p, a.to, a.k).ok); }
      else assert.ok(fish(s, p).ok);
      assert.deepEqual(allCards(s), fullDeck);
    }
    assert.ok(s.over, "seed " + seed); assert.equal(totalSets(s), KINDS);
  }
});

test("Sharp computers use what they've heard; Gentle ones don't have to", () => {
  const s = blank(3);
  s.hands[0] = [9, 1]; s.hands[1] = [2, 4]; s.hands[2] = [9, 3, 3]; s.pond = [0, 0];
  s.turn = 0;
  ask(s, 0, 1, 9); // player 0 shows they hold a shrimp (9); misses and fishes
  s.turn = 2;
  for (let i = 0; i < 20; i++) assert.deepEqual(aiAsk(s, 2, 2, mulberry32(i)), { to: 0, k: 9 });
  // Normal forgets old news
  s.clock += 50;
  const seen = new Set(); for (let i = 0; i < 30; i++) seen.add(JSON.stringify(aiAsk(s, 2, 1, mulberry32(i))));
  assert.ok(seen.size > 1);
  for (let i = 0; i < 30; i++) { const a = aiAsk(s, 2, 0, mulberry32(i)); assert.ok(kindsIn(s.hands[2]).includes(a.k)); assert.ok(targets(s, 2).includes(a.to)); }
});

test("saved games are checked card by card", () => {
  const s = newGame(mulberry32(3), 3);
  const c = cleanState(JSON.parse(JSON.stringify(s)), 3);
  assert.deepEqual(allCards(c), fullDeck);
  assert.equal(cleanState(s, 2), null);
  const bad = JSON.parse(JSON.stringify(s)); bad.pond.push(4);
  assert.equal(cleanState(bad, 3), null);
  assert.equal(cleanState(null, 3), null);
});
