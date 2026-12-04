import test from "node:test";
import assert from "node:assert/strict";
import { mulberry32, hashStr, todayKey, addDays, dayNumber, streakOf, dailySeed } from "../lib/rng.js";

test("mulberry32 is deterministic and in [0,1)", () => {
  const a = mulberry32(12345), b = mulberry32(12345);
  const xs = Array.from({ length: 1000 }, () => a());
  assert.deepEqual(xs, Array.from({ length: 1000 }, () => b()));
  assert.ok(xs.every((x) => x >= 0 && x < 1));
  assert.notDeepEqual(xs.slice(0, 10), Array.from({ length: 10 }, mulberry32(12346)));
});
test("rng helpers", () => {
  const r = mulberry32(7);
  for (let i = 0; i < 200; i++) { const v = r.int(6); assert.ok(Number.isInteger(v) && v >= 0 && v < 6); }
  const arr = r.shuffle([1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([...arr].sort(), [1, 2, 3, 4, 5, 6, 7, 8]);
  const mean = Array.from({ length: 20000 }, mulberry32(99)).reduce((s, x) => s + x, 0) / 20000;
  assert.ok(Math.abs(mean - 0.5) < 0.02);
});
test("hashStr is stable and spreads similar strings", () => {
  assert.equal(hashStr("freegames"), hashStr("freegames"));
  assert.notEqual(hashStr("2026-12-03:sudoku"), hashStr("2026-12-04:sudoku"));
  assert.ok(hashStr("") >= 0 && hashStr("abc") < 2 ** 32);
  assert.equal(dailySeed("sudoku", "2026-12-03"), dailySeed("sudoku", "2026-12-03"));
  assert.notEqual(dailySeed("sudoku", "2026-12-03"), dailySeed("pixel", "2026-12-03"));
});
test("calendar days", () => {
  assert.match(todayKey(new Date(2026, 0, 5)), /^2026-01-05$/);
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2024-03-01", -1), "2024-02-29");
  assert.equal(dayNumber("2026-12-04") - dayNumber("2026-12-03"), 1);
});
test("streakOf counts consecutive days ending today or yesterday", () => {
  const t = "2026-12-03";
  assert.equal(streakOf([], t), 0);
  assert.equal(streakOf(["2026-12-03"], t), 1);
  assert.equal(streakOf(["2026-12-01", "2026-12-02", "2026-12-03"], t), 3);
  assert.equal(streakOf(["2026-12-01", "2026-12-02"], t), 2); // today not done yet
  assert.equal(streakOf(["2026-11-30", "2026-12-02", "2026-12-03"], t), 2);
  assert.equal(streakOf(["2026-12-01"], t), 0);
});
