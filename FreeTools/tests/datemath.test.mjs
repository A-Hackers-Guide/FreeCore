import test from "node:test";
import assert from "node:assert/strict";
import * as D from "../lib/datemath.js";

test("days between and calendar difference", () => {
  assert.equal(D.daysBetween("2024-01-01", "2025-01-01"), 366);
  assert.equal(D.daysBetween("2025-03-30", "2025-03-31"), 1); // DST weekend in Europe doesn't matter
  assert.deepEqual(D.diffYMD("2020-01-31", "2020-03-01"), { years: 0, months: 1, days: 1 });
  assert.deepEqual(D.diffYMD("2000-02-29", "2024-02-28"), { years: 23, months: 11, days: 30 });
  assert.deepEqual(D.diffYMD("2025-05-10", "2024-05-10"), { years: -1, months: 0, days: 0 });
});
test("adding with month clamping", () => {
  assert.equal(D.addToDate("2024-01-31", { months: 1 }), "2024-02-29");
  assert.equal(D.addToDate("2023-01-31", { months: 1 }), "2023-02-28");
  assert.equal(D.addToDate("2024-12-31", { days: 1 }), "2025-01-01");
  assert.equal(D.addToDate("2024-03-15", { months: -3 }), "2023-12-15");
  assert.equal(D.addToDate("2024-02-29", { years: 1 }), "2025-02-28");
});
test("business days", () => {
  // Mon 2026-11-30 .. Mon 2026-12-07: 5 working days
  assert.equal(D.businessDays("2026-11-30", "2026-12-07"), 5);
  assert.equal(D.businessDays("2026-11-30", "2026-12-07", { holidays: ["2026-12-02"] }), 4);
  assert.equal(D.addBusinessDays("2026-12-04", 1), "2026-12-07"); // Fri + 1 = Mon
  assert.equal(D.addBusinessDays("2026-12-07", -1), "2026-12-04");
});
test("age and week numbers", () => {
  const a = D.age("1990-06-15", "2026-12-03");
  assert.equal(a.years, 36);
  assert.equal(a.months, 5);
  assert.equal(a.nextBirthday, "2027-06-15");
  assert.equal(a.turning, 37);
  assert.equal(D.isoWeek("2026-01-01"), 1);
  assert.equal(D.isoWeek("2021-01-03"), 53);
  assert.equal(D.dayOfYear("2024-12-31"), 366);
  assert.ok(D.isLeap(2000) && !D.isLeap(1900));
});
test("durations", () => {
  assert.equal(D.parseDuration("1h 30m"), 5400000);
  assert.equal(D.parseDuration("90"), 5400000);
  assert.equal(D.parseDuration("1:30"), 90000);
  assert.equal(D.parseDuration("2:00:00"), 7200000);
  assert.equal(D.parseDuration("45s"), 45000);
  assert.equal(D.clock(3723450, { hundredths: true }), "1:02:03.45");
  assert.equal(D.clock(65000), "01:05");
  assert.throws(() => D.parseDate("2025-02-30"));
});
