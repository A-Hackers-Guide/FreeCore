// Spaced practice for missed problem types (engine/spaced.js): the 1/3/7/14 day schedule,
// leaving after two rights in a row on separate days, due lists, the warm-up and its streak,
// and that profile cleaning keeps the new fields. Run: node --test tests/spaced.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { INTERVALS, applyResult, dueEntries, dueCount, nextDue, waitingCount, blankWarm, warmStreak, warmDone, completeWarm, buildWarmup, MAX_MISSED } from "../engine/spaced.js";
import { cleanProfile } from "../engine/sanitize.js";
import { makeRng, addDays } from "../engine/rng.js";

const D0 = "2026-12-01";
const d = (n) => addDays(D0, n);

test("the schedule is 1, 3, 7, 14 days", () => assert.deepEqual(INTERVALS, [1, 3, 7, 14]));

test("a miss schedules a review tomorrow", () => {
  const m = {};
  const r = applyResult(m, "skill-a", false, D0, { level: 2 });
  assert.equal(r.event, "missed");
  assert.equal(m["skill-a"].due, d(1));
  assert.equal(m["skill-a"].level, 2);
  assert.equal(dueCount(m, D0), 0);
  assert.equal(dueCount(m, d(1)), 1);
});

test("right then right on separate days leaves the schedule", () => {
  const m = {};
  applyResult(m, "a", false, D0);
  const r1 = applyResult(m, "a", true, d(1));
  assert.deepEqual([r1.event, r1.days], ["scheduled", 3]);
  assert.equal(m.a.due, d(4));
  const r2 = applyResult(m, "a", true, d(4));
  assert.equal(r2.event, "graduated");
  assert.equal("a" in m, false);
});

test("two rights on the same day do not count as two", () => {
  const m = {};
  applyResult(m, "a", false, D0);
  applyResult(m, "a", true, d(1));
  const again = applyResult(m, "a", true, d(1));
  assert.equal(again.event, "none");
  assert.equal(m.a.streak, 1);
  assert.ok("a" in m);
});

test("a right answer on the day of the miss does not count", () => {
  const m = {};
  applyResult(m, "a", false, D0);
  assert.equal(applyResult(m, "a", true, D0).event, "none");
  assert.equal(m.a.streak, 0);
});

test("a wrong answer resets the streak, retries tomorrow, and the interval keeps expanding: 3, 7, 14", () => {
  const m = {};
  applyResult(m, "a", false, D0);
  assert.equal(applyResult(m, "a", true, d(1)).days, 3);   // box 1
  applyResult(m, "a", false, d(4));                        // slip
  assert.equal(m.a.streak, 0);
  assert.equal(m.a.due, d(5));
  assert.equal(applyResult(m, "a", true, d(5)).days, 7);   // box 2
  applyResult(m, "a", false, d(12));
  assert.equal(applyResult(m, "a", true, d(13)).days, 14); // box 3
  applyResult(m, "a", false, d(27));
  assert.equal(applyResult(m, "a", true, d(28)).days, 14); // stays at the top
  assert.equal(m.a.misses, 4);
  assert.equal(applyResult(m, "a", true, d(42)).event, "graduated");
});

test("a right answer for a type that was never missed changes nothing", () => {
  const m = {};
  assert.deepEqual(applyResult(m, "never", true, D0), { event: "none" });
  assert.deepEqual(m, {});
});

test("due list: only due ones, earliest first, then lowest box", () => {
  const m = {};
  applyResult(m, "late", false, d(-5)); // due d(-4)
  applyResult(m, "soon", false, d(-1)); // due d(0)
  applyResult(m, "future", false, d(2)); // due d(3)
  const ids = dueEntries(m, D0).map((e) => e.id);
  assert.deepEqual(ids, ["late", "soon"]);
  assert.equal(waitingCount(m, D0), 1);
  assert.equal(nextDue(m, D0), d(3));
  assert.equal(nextDue({}, D0), null);
});

test("bad input never throws", () => {
  assert.deepEqual(applyResult(null, "a", true, D0), { event: "none" });
  assert.deepEqual(applyResult({}, "", true, D0), { event: "none" });
  assert.deepEqual(dueEntries(null, D0), []);
  const m = {};
  applyResult(m, "__proto__", true, D0);
  assert.equal(({}).polluted, undefined);
});

test("the schedule is capped", () => {
  const m = {};
  for (let i = 0; i < MAX_MISSED + 20; i++) applyResult(m, "s" + i, false, d(i % 5));
  assert.equal(Object.keys(m).length, MAX_MISSED);
});

test("warm-up streak: consecutive days count, a gap resets, the same day twice changes nothing", () => {
  let w = blankWarm();
  assert.equal(warmStreak(w, D0), 0);
  w = completeWarm(w, D0, { correct: 4, total: 5 });
  assert.deepEqual([w.streak, warmDone(w, D0), warmDone(w, d(1))], [1, true, false]);
  w = completeWarm(w, D0, { correct: 5, total: 5 });
  assert.equal(w.streak, 1);
  assert.equal(w.log[D0].c, 5);
  w = completeWarm(w, d(1), { correct: 3, total: 5 });
  w = completeWarm(w, d(2), { correct: 3, total: 5 });
  assert.deepEqual([w.streak, w.best], [3, 3]);
  assert.equal(warmStreak(w, d(3)), 3, "not done today yet: still alive until the day ends");
  assert.equal(warmStreak(w, d(4)), 0, "a missed day ends it");
  w = completeWarm(w, d(5), { correct: 1, total: 5 });
  assert.deepEqual([w.streak, w.best], [1, 3]);
});

test("warm-up: due reviews first (at most 3), rest from the current level, 5 questions", () => {
  const due = ["d1", "d2", "d3", "d4", "d5"].map((id) => ({ id }));
  const q = buildWarmup({ due, current: ["c1", "c2", "c3", "c4"], rng: makeRng(7) });
  assert.equal(q.length, 5);
  assert.equal(q.filter((x) => x.review).length, 3);
  assert.equal(new Set(q.map((x) => x.skill)).size, 5);
  const none = buildWarmup({ due: [], current: ["c1", "c2", "c3", "c4", "c5", "c6"] });
  assert.equal(none.length, 5);
  assert.ok(none.every((x) => !x.review));
});

test("warm-up with little material repeats skills to still ask 5; with none asks nothing", () => {
  assert.equal(buildWarmup({ due: [{ id: "x" }], current: [] }).length, 5);
  assert.equal(buildWarmup({ due: [], current: ["only"] }).length, 5);
  assert.deepEqual(buildWarmup({}), []);
  const onlyDue = buildWarmup({ due: ["a", "b", "c", "d", "e"].map((id) => ({ id })), current: [] });
  assert.equal(onlyDue.length, 5);
});

test("profile cleaning keeps missed + warm and drops junk", () => {
  const raw = { id: "p1", name: "Kid", skills: {}, missed: { ok: { box: 2, due: "2026-12-05", streak: 1, last: "2026-12-04", lastRight: "2026-12-04", misses: 3, level: 2 }, bad: { due: "soon", last: "x" }, __proto__x: 1 },
    warm: { last: "2026-12-04", streak: 3, best: 9, log: { "2026-12-04": { c: 4, n: 5 }, nope: { c: 1 } } } };
  const p = cleanProfile(raw, { blank: () => ({ missed: {}, warm: {} }) });
  assert.deepEqual(Object.keys(p.missed), ["ok"]);
  assert.equal(p.missed.ok.box, 2);
  assert.deepEqual(p.warm, { last: "2026-12-04", streak: 3, best: 9, log: { "2026-12-04": { c: 4, n: 5 } } });
  const empty = cleanProfile({ id: "p2", skills: {} }, { blank: () => ({}) });
  assert.deepEqual(empty.missed, {});
  assert.equal(empty.warm.streak, 0);
});
