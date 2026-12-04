import { test } from "node:test";
import assert from "node:assert/strict";
import { genSeq, check, timing, newMatch, addPad, eliminate, winner, nextAlive, aliveCount, PADS } from "../logic/echo.js";

test("seeded sequences are deterministic, prefix-stable and in range", () => {
  for (let s = 1; s < 40; s++) {
    const a = genSeq(s, 60), b = genSeq(s, 60);
    assert.deepEqual(a, b);
    assert.deepEqual(genSeq(s, 25), a.slice(0, 25));
    for (const p of a) assert.ok(Number.isInteger(p) && p >= 0 && p < PADS);
    for (let i = 2; i < a.length; i++) assert.ok(!(a[i] === a[i - 1] && a[i] === a[i - 2]), "no triple");
  }
  assert.notDeepEqual(genSeq(1, 20), genSeq(2, 20));
  const counts = [0, 0, 0, 0]; for (const p of genSeq(99, 4000)) counts[p]++;
  for (const c of counts) assert.ok(c > 800, "all pads used: " + counts);
});

test("input checking: ok / done / wrong", () => {
  const seq = [0, 2, 3];
  assert.equal(check(seq, 0, 0), "ok");
  assert.equal(check(seq, 1, 2), "ok");
  assert.equal(check(seq, 2, 3), "done");
  assert.equal(check(seq, 1, 1), "wrong");
  assert.equal(check(seq, 3, 0), "wrong");
  assert.equal(check([1], 0, 1), "done");
});

test("speed mode plays faster and speeds up each round, with floors", () => {
  for (let n = 1; n < 40; n++) {
    const s = timing(n, true), d = timing(n, false);
    assert.ok(s.on < d.on && s.on + s.gap < d.on + d.gap);
    assert.ok(timing(n + 1, true).on <= s.on && timing(n + 1, false).on <= d.on);
    assert.ok(s.on >= 0.14 && d.on >= 0.3 && s.gap > 0 && d.gap > 0);
  }
  assert.ok(timing(10, true).on < timing(1, true).on);
});

test("pass and play: adding, turn passing, elimination and winner", () => {
  let m = newMatch(3);
  assert.equal(m.turn, 0); assert.equal(winner(m), -1);
  m = addPad(m, 2); assert.deepEqual(m.seq, [2]); assert.equal(m.turn, 1);
  m = addPad(m, 0); assert.equal(m.turn, 2);
  m = eliminate(m); // player 2 out
  assert.deepEqual(m.alive, [true, true, false]); assert.equal(m.turn, 0); assert.equal(aliveCount(m), 2);
  assert.deepEqual(m.seq, [2, 0], "sequence kept after a mistake");
  m = addPad(m, 1); assert.equal(m.turn, 1, "skips nobody alive between");
  m = addPad(m, 3); assert.equal(m.turn, 0, "eliminated player skipped");
  assert.equal(nextAlive(m, 0), 1);
  m = eliminate(m); // player 0 out → player 1 wins
  assert.equal(winner(m), 1); assert.equal(m.turn, 1); assert.deepEqual(m.out, [2, 0]);
  assert.throws(() => addPad(m, 4));
});

test("six players: eliminations in a row leave exactly one winner", () => {
  let m = newMatch(6);
  for (let i = 0; i < 5; i++) { assert.equal(winner(m), -1); m = eliminate(m); }
  assert.equal(aliveCount(m), 1); assert.equal(winner(m), 5);
});
