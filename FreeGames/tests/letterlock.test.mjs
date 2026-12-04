import { test } from "node:test";
import assert from "node:assert/strict";
import { score, marks, ANSWERS } from "../logic/letterlock.js";
test("exact and elsewhere", () => {
  assert.deepEqual(score("CRANE", "CRANE"), [2, 2, 2, 2, 2]);
  assert.deepEqual(score("NACRE", "CRANE"), [1, 1, 1, 1, 2]);
  assert.deepEqual(score("ZZZZZ", "CRANE"), [0, 0, 0, 0, 0]);
});
test("repeated letters are only credited as often as they appear", () => {
  assert.deepEqual(score("SPEED", "ABIDE"), [0, 0, 1, 0, 1]);   // one E credited, D elsewhere
  assert.deepEqual(score("EERIE", "THEME"), [1, 0, 0, 0, 2]);   // exact E first, then one elsewhere
  assert.deepEqual(score("LLAMA", "HELLO"), [1, 1, 0, 0, 0]);
  assert.deepEqual(score("ALLOW", "LOYAL"), [1, 1, 1, 1, 0]);
  assert.equal(marks([2, 1, 0, 0, 2]), "●○··●");
});
test("answer list: 500+ unique five-letter words", () => {
  assert.ok(ANSWERS.length >= 500);
  assert.equal(new Set(ANSWERS).size, ANSWERS.length);
  for (const w of ANSWERS) assert.match(w, /^[A-Z]{5}$/);
});
