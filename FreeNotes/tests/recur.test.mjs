import { test } from "node:test";
import assert from "node:assert/strict";
import { iterate, nextOccurrence, occurrences, describeRule, presetRule, rulePreset, ORD } from "../recur.js";

const take = (rule, start, n) => { const out = []; for (const d of iterate(rule, start)) { out.push(d); if (out.length >= n) break; } return out; };

test("daily with interval", () => {
  assert.deepEqual(take({ freq: "daily", interval: 2 }, "2026-12-30", 3), ["2026-12-30", "2027-01-01", "2027-01-03"]);
});
test("weekly on several days", () => {
  // 2026-12-03 is a Thursday
  assert.deepEqual(take({ freq: "weekly", byday: [1, 4] }, "2026-12-03", 4), ["2026-12-03", "2026-12-07", "2026-12-10", "2026-12-14"]);
  assert.deepEqual(take({ freq: "weekly", interval: 2 }, "2026-12-03", 3), ["2026-12-03", "2026-12-17", "2026-12-31"]);
});
test("monthly clamps to short months; nth weekday", () => {
  assert.deepEqual(take({ freq: "monthly" }, "2027-01-31", 3), ["2027-01-31", "2027-02-28", "2027-03-31"]);
  // 2nd Tuesday of each month from Dec 2026
  assert.deepEqual(take({ freq: "monthly", nth: 2, byday: [2] }, "2026-12-01", 3), ["2026-12-08", "2027-01-12", "2027-02-09"]);
  // last Friday
  assert.deepEqual(take({ freq: "monthly", nth: -1, byday: [5] }, "2026-12-01", 2), ["2026-12-25", "2027-01-29"]);
  assert.deepEqual(take({ freq: "monthly", bymonthday: 15 }, "2026-12-20", 2), ["2027-01-15", "2027-02-15"]);
});
test("yearly incl. Feb 29", () => {
  assert.deepEqual(take({ freq: "yearly" }, "2028-02-29", 3), ["2028-02-29", "2029-02-28", "2030-02-28"]);
});
test("count and until", () => {
  assert.deepEqual(take({ freq: "daily", count: 3 }, "2026-12-01", 10), ["2026-12-01", "2026-12-02", "2026-12-03"]);
  assert.deepEqual(take({ freq: "weekly", until: "2026-12-15" }, "2026-12-01", 10), ["2026-12-01", "2026-12-08", "2026-12-15"]);
});
test("nextOccurrence and occurrences in a range", () => {
  assert.equal(nextOccurrence({ freq: "weekly", byday: [1, 4] }, "2026-12-03", "2026-12-03"), "2026-12-07");
  assert.equal(nextOccurrence({ freq: "daily", count: 2 }, "2026-12-01", "2026-12-02"), null);
  assert.deepEqual(occurrences({ freq: "daily" }, "2020-01-01", "2026-12-01", "2026-12-03"), ["2026-12-01", "2026-12-02", "2026-12-03"]);
  assert.deepEqual(occurrences({ freq: "daily", interval: 3 }, "2026-11-30", "2026-12-01", "2026-12-07"), ["2026-12-03", "2026-12-06"]);
  assert.deepEqual(occurrences({ freq: "weekly" }, "2026-12-03", "2026-12-01", "2026-12-31", { exdates: ["2026-12-17"] }), ["2026-12-03", "2026-12-10", "2026-12-24", "2026-12-31"]);
  assert.deepEqual(occurrences(null, "2026-12-05", "2026-12-01", "2026-12-31"), ["2026-12-05"]);
});
test("descriptions and presets", () => {
  assert.equal(describeRule({ freq: "daily" }), "Every day");
  assert.equal(describeRule({ freq: "weekly", byday: [1, 2, 3, 4, 5] }), "Every weekday");
  assert.equal(describeRule({ freq: "weekly", interval: 2, byday: [1, 3] }), "Every 2 weeks on Mon, Wed");
  assert.equal(describeRule({ freq: "monthly", nth: 2, byday: [2] }), "Monthly on the 2nd Tue");
  assert.equal(describeRule({ freq: "monthly", bymonthday: 1, count: 5 }), "Monthly on the 1st, 5 times");
  assert.deepEqual(presetRule("weekly", "2026-12-03"), { freq: "weekly", interval: 1, byday: [4] });
  assert.equal(rulePreset({ freq: "weekly", byday: [1, 2, 3, 4, 5] }), "weekdays");
  assert.equal(rulePreset({ freq: "weekly", interval: 3 }), "custom");
  assert.equal(ORD(1) + ORD(2) + ORD(3) + ORD(11) + ORD(22) + ORD(-1), "1st2nd3rd11th22ndlast");
});
