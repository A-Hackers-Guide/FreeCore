import test from "node:test";
import assert from "node:assert/strict";
import { score, allCodes, consistent, countRemaining, generate, validGuess, revealDial, LEVELS, level } from "../logic/dial.js";
import { mulberry32 } from "../lib/rng.js";

test("score: exact and near, no double counting", () => {
  assert.deepEqual(score([0, 1, 2, 3], [0, 1, 2, 3]), { exact: 4, near: 0 });
  assert.deepEqual(score([0, 1, 2, 3], [3, 2, 1, 0]), { exact: 0, near: 4 });
  assert.deepEqual(score([0, 1, 2, 3], [4, 4, 4, 4]), { exact: 0, near: 0 });
  assert.deepEqual(score([0, 0, 1, 1], [0, 1, 0, 1]), { exact: 2, near: 2 });
});
test("score: repeats in guess or secret", () => {
  assert.deepEqual(score([0, 1, 2, 3], [0, 0, 0, 0]), { exact: 1, near: 0 }, "one 0 in the secret counts once");
  assert.deepEqual(score([1, 1, 2, 2], [2, 1, 1, 1]), { exact: 1, near: 2 });
  assert.deepEqual(score([5, 5, 5, 5, 5], [5, 4, 4, 4, 5]), { exact: 2, near: 0 });
  assert.deepEqual(score([0, 1, 1], [1, 0, 0]), { exact: 0, near: 2 });
});
test("allCodes sizes", () => {
  assert.equal(allCodes(LEVELS[0]).length, 5 * 4 * 3);
  assert.equal(allCodes(LEVELS[1]).length, 6 ** 4);
  assert.equal(allCodes(LEVELS[2]).length, 8 ** 5);
});
test("consistent keeps the secret and filters the rest", () => {
  const lv = LEVELS[1], secret = [2, 3, 3, 5];
  const hist = [[0, 0, 1, 1], [2, 2, 3, 3], [5, 3, 2, 4]].map((g) => ({ guess: g, ...score(secret, g) }));
  const left = consistent(allCodes(lv), hist);
  assert.ok(left.some((c) => c.join() === secret.join()));
  assert.ok(left.length < 1296 && left.length >= 1);
  for (const c of left) for (const h of hist) assert.deepEqual(score(c, h.guess), { exact: h.exact, near: h.near });
  assert.equal(countRemaining(lv, hist), left.length);
  assert.equal(countRemaining(lv, []), 1296);
});
test("generator: right length, range, and no repeats on 3 dials", () => {
  for (let s = 1; s <= 200; s++) {
    const c = generate(mulberry32(s), LEVELS[0]);
    assert.equal(c.length, 3); assert.equal(new Set(c).size, 3);
    assert.ok(c.every((x) => x >= 0 && x < 5));
    assert.ok(validGuess(LEVELS[0], c));
    const d = generate(mulberry32(s), LEVELS[2]);
    assert.equal(d.length, 5); assert.ok(d.every((x) => x >= 0 && x < 8));
  }
  assert.deepEqual(generate(mulberry32(9), LEVELS[1]), generate(mulberry32(9), LEVELS[1]), "same seed, same lock");
});
test("validGuess and level", () => {
  assert.equal(validGuess(LEVELS[0], [0, 0, 1]), false);
  assert.equal(validGuess(LEVELS[1], [0, 0, 1, 1]), true);
  assert.equal(validGuess(LEVELS[1], [0, 0, 1]), false);
  assert.equal(validGuess(LEVELS[1], [0, 0, 1, 6]), false);
  assert.equal(level(7), LEVELS[1]);
});
test("revealDial gives the secret's symbol on a dial", () => {
  const lv = LEVELS[1], secret = [1, 2, 3, 4];
  const r = revealDial(lv, [], secret);
  assert.equal(r.symbol, secret[r.dial]);
  const r2 = revealDial(lv, [], secret, [0, 1, 2]);
  assert.equal(r2.dial, 3); assert.equal(r2.symbol, 4);
});
