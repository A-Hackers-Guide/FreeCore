import { test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES, DIFFS, entriesFor, pickEntry, newRound, guess, masked, isSolved, isMelted, validSecret, normalize, letterCount } from "../logic/thaw.js";
import { mulberry32 } from "../lib/rng.js";

test("categories: 25+ lists of 20 clean entries", () => {
  assert.ok(CATEGORIES.length >= 25);
  assert.equal(new Set(CATEGORIES.map((c) => c.name)).size, CATEGORIES.length);
  let phrases = 0;
  for (const c of CATEGORIES) {
    assert.equal(c.words.length, 20, c.name);
    assert.equal(new Set(c.words).size, 20, c.name + " unique");
    for (const w of c.words) {
      assert.match(w, /^[A-Z]+( [A-Z]+)*$/, w);
      assert.ok(letterCount(w) >= 3 && w.length <= 18, w);
      if (w.includes(" ")) phrases++;
    }
  }
  assert.ok(phrases >= 50, "phrases " + phrases);
});
test("every difficulty has a big pool; hard entries are longer", () => {
  for (let d = 0; d < 3; d++) assert.ok(entriesFor(d).length >= 100, DIFFS[d].name + " " + entriesFor(d).length);
  const avg = (d) => entriesFor(d).reduce((a, e) => a + letterCount(e.answer), 0) / entriesFor(d).length;
  assert.ok(avg(2) > avg(1) && avg(1) > avg(0));
  assert.ok(DIFFS[2].melts < DIFFS[1].melts && DIFFS[1].melts < DIFFS[0].melts);
});
test("pickEntry is deterministic and avoids repeats", () => {
  const a = pickEntry(mulberry32(7), 1), b = pickEntry(mulberry32(7), 1);
  assert.deepEqual(a, b);
  const rng = mulberry32(3), used = [];
  for (let i = 0; i < 40; i++) { const e = pickEntry(rng, 0, used); assert.ok(!used.includes(e.answer)); used.push(e.answer); }
});
test("guessing reveals letters, counts misses, ignores repeats", () => {
  let st = newRound("snow angel");
  assert.equal(st.answer, "SNOW ANGEL");
  assert.equal(masked(st.answer, st.guessed), "____ _____");
  let r = guess(st, "n"); st = r.state;
  assert.equal(r.result, "hit"); assert.equal(r.count, 2);
  assert.equal(masked(st.answer, st.guessed), "_N__ _N___");
  r = guess(st, "Z"); st = r.state;
  assert.equal(r.result, "miss"); assert.equal(st.misses, 1);
  r = guess(st, "Z");
  assert.equal(r.result, "repeat"); assert.equal(r.state.misses, 1); assert.equal(r.state, st);
  r = guess(st, "N"); assert.equal(r.result, "repeat");
  assert.equal(guess(st, "3").result, "invalid");
  for (const ch of "SOWAGEL") st = guess(st, ch).state;
  assert.ok(isSolved(st)); assert.equal(st.misses, 1);
});
test("melting ends the round", () => {
  let st = newRound("FROST");
  for (const ch of "ABCDEGH") st = guess(st, ch).state;
  assert.equal(st.misses, 7);
  assert.ok(isMelted(st, 7)); assert.ok(!isMelted(st, 9)); assert.ok(!isSolved(st));
});
test("two-player secrets are validated", () => {
  assert.ok(validSecret("pumpkin pie"));
  assert.ok(!validSecret("ab"));
  assert.ok(!validSecret("a very very long secret phrase"));
  assert.equal(normalize("  hot   cocoa! "), "HOT COCOA");
});
