import test from "node:test";
import assert from "node:assert/strict";
import { PASSAGES, CHARSET, wpm, accuracy, compare, canType, ERROR_SLACK, aiPlan, progressAt, AI_WPM } from "../logic/typesprint.js";

test("passage list: 40+ unique, ASCII, typeable, sensible length", () => {
  assert.ok(PASSAGES.length >= 40);
  assert.equal(new Set(PASSAGES).size, PASSAGES.length);
  for (const p of PASSAGES) {
    assert.match(p, CHARSET, p);
    assert.match(p, /^[\x20-\x7e]+$/);
    assert.ok(p.length >= 90 && p.length <= 220, `length ${p.length}: ${p}`);
    assert.ok(!/ {2}/.test(p) && p === p.trim(), "no double / edge spaces");
    assert.match(p, /^[A-Z]/);
    assert.match(p, /[.!?]$/);
  }
});

test("WPM maths (5 chars = 1 word)", () => {
  assert.equal(wpm(250, 60), 50);
  assert.equal(wpm(100, 30), 40);
  assert.equal(wpm(0, 10), 0);
  assert.equal(wpm(10, 0), 0);
});

test("accuracy maths", () => {
  assert.equal(accuracy(0, 0), 100);
  assert.equal(accuracy(9, 10), 90);
  assert.equal(accuracy(1, 4), 25);
});

test("compare finds the correct prefix and the errors after it", () => {
  assert.deepEqual(compare("", "hello"), { correct: 0, errors: [], done: false });
  assert.deepEqual(compare("hel", "hello"), { correct: 3, errors: [], done: false });
  assert.deepEqual(compare("hxl", "hello"), { correct: 1, errors: [1], done: false });
  assert.deepEqual(compare("hello", "hello"), { correct: 5, errors: [], done: true });
  assert.deepEqual(compare("Hello", "hello").errors, [0]);
});

test("typing past a mistake is capped until it is fixed", () => {
  const target = "abcdefghijklmnopqrstuvwxyz";
  assert.ok(canType("", target));
  let typed = "x";
  while (canType(typed, target)) typed += "y";
  assert.equal(typed.length, ERROR_SLACK);
  assert.ok(!canType(target, target));
});

test("AI plans are deterministic, monotonic and match the target speed", () => {
  for (const row of AI_WPM) for (const w of row) {
    const len = 140, a = aiPlan(42, w, len), b = aiPlan(42, w, len);
    assert.deepEqual(a, b);
    assert.equal(a.length, len);
    for (let i = 1; i < len; i++) assert.ok(a[i] > a[i - 1]);
    assert.ok(Math.abs(wpm(len, a[len - 1]) - w) < 0.01);
    assert.equal(progressAt(a, 0), 0);
    assert.equal(progressAt(a, a[len - 1]), len);
    assert.equal(progressAt(a, a[9]), 10);
  }
  assert.notDeepEqual(aiPlan(1, 40, 50), aiPlan(2, 40, 50));
});
