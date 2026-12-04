// Round 4 motivation logic (engine/motivate.js): review queue, streak shields,
// mastery collection and challenge-mode scoring. Run: node --test tests/motivate.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { DAY, reviewInterval, freshness, reviewQueue, afterReview, activeDays, streakFrom, applyShield, shieldsEarned, COLLECTION, AREA_TIERS, masteryCounts, collectionStatus, newUnlocks, challengeStart, challengeStep, challengeKey, CHALLENGE_MS } from "../engine/motivate.js";
import { addDays } from "../engine/rng.js";
import { AREAS } from "../engine/contract.js";

const NOW = Date.UTC(2026, 11, 4, 12);
const st = (o) => ({ s: 0, b: 0, n: 5, c: 3, last: NOW, area: "math", ...o });

test("review interval follows the Mastery score, then the review schedule", () => {
  assert.equal(reviewInterval(st({ s: 60 })), 2);
  assert.equal(reviewInterval(st({ s: 85 })), 4);
  assert.equal(reviewInterval(st({ s: 100 })), 7);
  assert.equal(reviewInterval(st({ s: 100, rv: { iv: 15 } })), 15);
  assert.equal(reviewInterval(null), 2);
});

test("freshness halves every review interval", () => {
  assert.equal(freshness(st({ s: 100, last: NOW }), NOW), 1);
  assert.ok(Math.abs(freshness(st({ s: 100, last: NOW - 7 * DAY }), NOW) - 0.5) < 1e-9);
  assert.ok(Math.abs(freshness(st({ s: 100, last: NOW - 14 * DAY }), NOW) - 0.25) < 1e-9);
  assert.equal(freshness({}, NOW), 0);
});

test("review queue: dropped skills first, then due ones; fresh and barely-tried skills stay out", () => {
  const skills = {
    fresh: st({ s: 90, b: 90, last: NOW - DAY }),                  // not due yet (4-day interval)
    due: st({ s: 85, b: 85, last: NOW - 6 * DAY }),                 // 2 days overdue
    veryDue: st({ s: 100, b: 100, last: NOW - 30 * DAY }),          // 23 days overdue
    dropped: st({ s: 70, b: 92, last: NOW - DAY }),                 // fell 22 points
    tiny: st({ s: 60, b: 60, n: 2, last: NOW - 40 * DAY }),         // too few answers
    low: st({ s: 20, b: 30, last: NOW - 40 * DAY }),                // never learned
  };
  const q = reviewQueue(skills, NOW);
  assert.deepEqual(q.map((x) => x.id), ["dropped", "veryDue", "due"]);
  assert.equal(q[0].reason, "dropped");
  assert.equal(q[0].drop, 22);
  assert.equal(q[1].reason, "due");
  assert.ok(Math.abs(q[2].overdue - 2) < 1e-9);
  assert.equal(reviewQueue(skills, NOW, { limit: 1 }).length, 1);
  assert.deepEqual(reviewQueue({}, NOW), []);
  assert.deepEqual(reviewQueue(null, NOW), []);
});

test("after a review: good rounds stretch the interval, weak ones reset it to 1 day", () => {
  const a = afterReview(st({ s: 100 }), 4, 4, NOW);
  assert.deepEqual(a, { iv: 15, reps: 1, last: NOW }); // 7 * 2.2 = 15.4 -> 15
  const b = afterReview(st({ s: 100, rv: a }), 5, 6, NOW);
  assert.equal(b.iv, 33); assert.equal(b.reps, 2);
  const c = afterReview(st({ s: 100, rv: b }), 2, 4, NOW);
  assert.deepEqual(c, { iv: 1, reps: 0, last: NOW });
  const d = afterReview(st({ s: 100, rv: { iv: 100, reps: 5 } }), 3, 3, NOW);
  assert.equal(d.iv, 120, "capped at 120 days");
  const e = afterReview(st({ s: 50, rv: { iv: 1 } }), 1, 1, NOW);
  assert.equal(e.iv, 2, "always grows by at least a day");
  // a skill reviewed well leaves the queue until its new interval passes
  const s = st({ s: 100, b: 100, last: NOW, rv: a });
  assert.equal(reviewQueue({ s }, NOW + 14 * DAY).length, 0);
  assert.equal(reviewQueue({ s }, NOW + 15 * DAY).length, 1);
});

test("active days and streaks (with frozen days)", () => {
  const T = "2026-12-04";
  const days = { "2026-12-04": { q: 12 }, "2026-12-03": { q: 10 }, "2026-12-02": { q: 3 }, "2026-12-01": { q: 25 } };
  const act = activeDays(days, { "2026-12-02": { score: 7 } }, 20);
  assert.deepEqual([...act].sort(), ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]);
  assert.equal(streakFrom(act, T, addDays), 4);
  // goal is capped at 10 questions for streak purposes; 9 isn't enough
  assert.equal(activeDays({ [T]: { q: 9 } }, {}, 50).size, 0);
  // today not done yet: the streak still counts up to yesterday
  assert.equal(streakFrom(new Set(["2026-12-03", "2026-12-02"]), T, addDays), 2);
  assert.equal(streakFrom(new Set(["2026-12-02"]), T, addDays), 0);
  assert.equal(streakFrom(activeDays({}, {}, 20, ["2026-12-03"]), T, addDays), 1);
});

test("streak shields cover exactly one missed day and are earned weekly", () => {
  const T = "2026-12-04";
  const act = new Set(["2026-12-02", "2026-12-01"]); // missed 12-03
  const r = applyShield(act, T, 1, [], addDays);
  assert.equal(r.used, "2026-12-03"); assert.equal(r.shields, 0); assert.deepEqual(r.frozen, ["2026-12-03"]);
  const withFrozen = new Set([...act, ...r.frozen]);
  assert.equal(streakFrom(withFrozen, T, addDays), 3);
  assert.equal(applyShield(act, T, 0, [], addDays).used, null, "no shield, no cover");
  assert.equal(applyShield(new Set(["2026-12-01"]), T, 2, [], addDays).used, null, "two missed days break the streak");
  assert.equal(applyShield(new Set(["2026-12-03"]), T, 2, [], addDays).used, null, "nothing missed");
  assert.equal(shieldsEarned(6, 0), 0);
  assert.equal(shieldsEarned(7, 0), 1);
  assert.equal(shieldsEarned(8, 7), 0, "same week is not paid twice");
  assert.equal(shieldsEarned(14, 7), 1);
  assert.equal(shieldsEarned(3, 14), 0, "a broken streak resets the award marker");
  assert.equal(shieldsEarned(7, 14), 1);
});

test("mastery collection: tiers per subject plus overall stars", () => {
  assert.equal(COLLECTION.length, AREAS.length * AREA_TIERS.length + 4);
  assert.equal(new Set(COLLECTION.map((c) => c.id)).size, COLLECTION.length, "ids unique");
  for (const a of AREAS) assert.equal(COLLECTION.filter((c) => c.area === a.id).length, 4, a.id);
  for (const c of COLLECTION) { assert.ok(c.icon && c.name && c.need > 0); }
  const skills = {};
  for (let i = 0; i < 6; i++) skills["m" + i] = { s: 100, area: "math" };
  skills.sci = { s: 100, area: "science" };
  skills.almost = { s: 99, area: "science" };
  assert.deepEqual(masteryCounts(skills), { total: 7, byArea: { math: 6, science: 1 } });
  const got = collectionStatus(skills).filter((c) => c.unlocked).map((c) => c.id).sort();
  assert.deepEqual(got, ["all-1", "math-1", "math-2", "science-1"]);
  const fresh = newUnlocks({ "math-1": 1 }, skills).map((c) => c.id).sort();
  assert.deepEqual(fresh, ["all-1", "math-2", "science-1"]);
  assert.deepEqual(newUnlocks(null, {}), []);
  const math3 = collectionStatus(skills).find((c) => c.id === "math-3");
  assert.equal(math3.have, 6); assert.equal(math3.need, 15); assert.equal(math3.unlocked, false);
});

test("challenge scoring: combos, level climbs and drops", () => {
  assert.equal(CHALLENGE_MS, 90000);
  let s = challengeStart(2);
  assert.deepEqual([s.level, s.combo, s.score], [2, 1, 0]);
  s = challengeStep(s, true); s = challengeStep(s, true);
  assert.equal(s.score, 40); // 2 x (10 x 2 x 1)
  s = challengeStep(s, true); // third in a row: +20, then level 3, combo 2
  assert.deepEqual([s.score, s.level, s.combo, s.inRow], [60, 3, 2, 3]);
  s = challengeStep(s, true); // 10 x 3 x 2 = 60
  assert.equal(s.score, 120);
  s = challengeStep(s, false);
  assert.deepEqual([s.score, s.level, s.combo, s.inRow, s.answered, s.correct, s.best], [120, 2, 1, 0, 5, 4, 4]);
  let t = challengeStart(5);
  for (let i = 0; i < 30; i++) t = challengeStep(t, true);
  assert.equal(t.level, 5); assert.equal(t.combo, 4);
  let u = challengeStart(1);
  u = challengeStep(u, false);
  assert.equal(u.level, 1, "never below level 1");
  assert.equal(challengeStart(0).level, 1); assert.equal(challengeStart(9).level, 5);
  assert.equal(challengeKey("math", "3", ""), "math|3|all");
  assert.equal(challengeKey("ela", "k", "phonics"), "ela|k|phonics");
});
