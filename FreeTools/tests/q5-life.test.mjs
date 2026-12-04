// Quality round 5: known-answer tests for the time, clock, money, health & home tools.
import test from "node:test";
import assert from "node:assert/strict";
import * as D from "../lib/datemath.js";
import * as C from "../lib/cal.js";
import { sunTimes, moonInfo } from "../lib/sun.js";
import * as L from "../lib/life.js";
import * as L3 from "../lib/life3.js";
import * as L4 from "../lib/life4.js";
import * as P from "../lib/play.js";

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);
const nearAbs = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} within ${tol} of ${b}`);
const utcHM = (ms) => new Date(ms).toISOString().slice(11, 16);
const minOf = (ms) => { const d = new Date(ms); return d.getUTCHours() * 60 + d.getUTCMinutes(); };

/* ------------------------------------------------------------ date maths */
test("leap years and month lengths", () => {
  assert.equal(D.isLeap(1900), false);
  assert.equal(D.isLeap(2000), true);
  assert.equal(D.isLeap(2024), true);
  assert.equal(D.isLeap(2100), false);
  assert.equal(D.daysInMonth(2024, 1), 29);
  assert.equal(D.daysInMonth(1900, 1), 28);
  assert.throws(() => D.parseDate("2023-02-29"), /No such date/);
  assert.throws(() => D.parseDate(""), /date like/);
  assert.throws(() => D.parseDate("garbage"));
});
test("years below 100 are not shifted to the 1900s", () => {
  assert.equal(D.toISO(D.parseDate("0050-03-01")), "0050-03-01");
  assert.equal(D.addToDate("0099-12-31", { days: 1 }), "0100-01-01");
  assert.equal(D.dayOfYear("0004-12-31"), 366);
});
test("days between dates ignore DST changes", () => {
  assert.equal(D.daysBetween("2024-03-09", "2024-03-11"), 2); // US spring forward
  assert.equal(D.daysBetween("2024-10-26", "2024-10-28"), 2); // EU fall back
  assert.equal(D.daysBetween("2000-01-01", "2024-01-01"), 8766);
  assert.equal(D.daysBetween("2024-12-31", "2024-01-01"), -365);
});
test("calendar difference and month-end clamping", () => {
  assert.deepEqual(D.diffYMD("2026-01-31", "2026-02-28"), { years: 0, months: 1, days: 0 });
  assert.deepEqual(D.diffYMD("2026-01-31", "2026-03-01"), { years: 0, months: 1, days: 1 });
  assert.deepEqual(D.diffYMD("2026-03-31", "2026-04-30"), { years: 0, months: 1, days: 0 });
  assert.deepEqual(D.diffYMD("2020-02-29", "2021-02-28"), { years: 1, months: 0, days: 0 });
  assert.deepEqual(D.diffYMD("1990-05-15", "2026-12-04"), { years: 36, months: 6, days: 19 });
  assert.equal(D.addToDate("2024-01-31", { months: 1 }), "2024-02-29");
  assert.equal(D.addToDate("2024-02-29", { years: 1 }), "2025-02-28");
  assert.equal(D.addToDate("2026-12-04", { weeks: -2 }), "2026-11-20");
});
test("age: Feb 29 birthdays and edge cases", () => {
  const a = D.age("2000-02-29", "2021-02-28");
  assert.equal(a.years, 21);
  assert.equal(a.daysToBirthday, 0);
  assert.equal(a.turning, 21);
  const b = D.age("2000-02-29", "2021-02-27");
  assert.equal(b.years, 20);
  assert.equal(b.nextBirthday, "2021-02-28");
  assert.equal(D.age("2000-02-29", "2024-02-29").years, 24);
  const c = D.age("1990-12-04", "2026-12-04");
  assert.equal(c.years, 36); assert.equal(c.months, 0); assert.equal(c.days, 0); assert.equal(c.daysToBirthday, 0);
  assert.equal(D.age("2026-12-05", "2026-12-04").totalDays, -1);
});
test("business days match a day-by-day count, incl. huge ranges", () => {
  assert.equal(D.businessDays("2026-12-07", "2026-12-14"), 5);
  assert.equal(D.businessDays("2026-12-07", "2026-12-11", { inclusive: true }), 5);
  assert.equal(D.businessDays("2026-12-21", "2026-12-28", { holidays: ["2026-12-25", "2026-12-26"] }), 4);
  assert.equal(D.businessDays("2026-12-14", "2026-12-07"), -5);
  assert.equal(D.businessDays("2026-12-05", "2026-12-12", { weekend: [5] }), 6);
  assert.equal(D.addBusinessDays("2026-12-11", 1), "2026-12-14");
  assert.equal(D.addBusinessDays("2026-12-14", -1), "2026-12-11");
  assert.equal(D.addBusinessDays("2026-12-24", 1, { holidays: ["2026-12-25"] }), "2026-12-28");
  const t0 = Date.now();
  assert.equal(D.businessDays("0001-01-01", "9999-12-31") > 2.6e6, true);
  assert.ok(Date.now() - t0 < 500, "O(1)-ish");
  assert.throws(() => D.addBusinessDays("2026-01-01", 1e9), /too many/);
  assert.throws(() => D.addBusinessDays("2026-01-01", 5, { weekend: [0, 1, 2, 3, 4, 5, 6] }));
});
test("ISO week numbers", () => {
  assert.equal(D.isoWeek("2021-01-03"), 53);
  assert.equal(D.isoWeek("2021-01-04"), 1);
  assert.equal(D.isoWeek("2008-12-29"), 1);
  assert.equal(D.isoWeek("2027-01-01"), 53);
  assert.deepEqual(C.isoWeek("2021-01-03"), { year: 2020, week: 53, day: 7 });
  assert.deepEqual(C.isoWeek("2024-12-30"), { year: 2025, week: 1, day: 1 });
  assert.equal(C.weeksInYear(2020), 53);
  assert.equal(C.weeksInYear(2021), 52);
  assert.equal(C.weeksInYear(2026), 53);
  assert.equal(C.isoDate(C.isoWeekRange(2026, 1).start), "2025-12-29");
  assert.equal(C.usWeek("2026-01-04"), 2); // Jan 1 2026 is a Thursday; the week starting Sunday Jan 4 is week 2
  assert.equal(C.dayOfYear("2024-12-31"), 366);
});
test("durations and clocks", () => {
  assert.equal(D.parseDuration("1h 30m"), 5400000);
  assert.equal(D.parseDuration("1:30"), 90000);
  assert.equal(D.parseDuration("2:00:00"), 7200000);
  assert.equal(D.parseDuration("5"), 300000);
  assert.ok(Number.isNaN(D.parseDuration("")));
  assert.ok(Number.isNaN(D.parseDuration("soon")));
  assert.equal(D.clock(3723450, { hundredths: true }), "1:02:03.45");
  assert.equal(D.clock(-61000), "-01:01");
});

/* ------------------------------------------------------------ time zones */
test("half-hour and 45-minute zones, DST", () => {
  const jan = Date.UTC(2024, 0, 15), jul = Date.UTC(2024, 6, 15);
  assert.equal(C.zoneOffset("Asia/Kolkata", jan), 330);
  assert.equal(C.zoneOffset("Asia/Kathmandu", jan), 345);
  assert.equal(C.zoneOffset("Australia/Eucla", jan), 525);
  assert.equal(C.zoneOffset("America/St_Johns", jan), -210);
  assert.equal(C.zoneOffset("America/St_Johns", jul), -150);
  assert.equal(C.zoneOffset("Australia/Adelaide", jan), 630); // southern summer
  assert.equal(C.zoneOffset("Australia/Adelaide", jul), 570);
  assert.equal(C.isDST("Europe/London", jul), true);
  assert.equal(C.isDST("Europe/London", jan), false);
  assert.equal(C.isDST("Asia/Kolkata", jul), false);
  assert.equal(C.zoneOffset("Not/AZone"), 0);
  assert.equal(C.offsetLabel(345), "UTC+5:45");
  assert.equal(C.offsetLabel(-210), "UTC−3:30");
});
test("wall-clock time in a zone → UTC, across DST gaps and overlaps", () => {
  assert.equal(new Date(C.zonedToUtc(2024, 8, 1, 9, 0, "Asia/Kolkata")).toISOString(), "2024-08-01T03:30:00.000Z");
  assert.equal(new Date(C.zonedToUtc(2024, 1, 15, 12, 0, "Asia/Kathmandu")).toISOString(), "2024-01-15T06:15:00.000Z");
  // 02:30 doesn't exist in New York on 2024-03-10: read as standard time (= 03:30 EDT).
  assert.equal(new Date(C.zonedToUtc(2024, 3, 10, 2, 30, "America/New_York")).toISOString(), "2024-03-10T07:30:00.000Z");
  // 01:30 happens twice on 2024-11-03: the first (EDT) is used.
  assert.equal(new Date(C.zonedToUtc(2024, 11, 3, 1, 30, "America/New_York")).toISOString(), "2024-11-03T05:30:00.000Z");
});
test("zone search finds modern names even when the browser lists old ones", () => {
  const zones = C.allZones();
  assert.equal(zones[0], "UTC");
  assert.ok(zones.includes("Asia/Kolkata") && !zones.includes("Asia/Calcutta"));
  assert.ok(zones.includes("Asia/Kathmandu") && zones.includes("Europe/Kyiv"));
  assert.equal(C.searchZones("kathmandu", zones)[0], "Asia/Kathmandu");
  assert.equal(C.searchZones("Kolkata", zones)[0], "Asia/Kolkata");
  assert.equal(C.searchZones("IST", zones)[0], "Asia/Kolkata");
  assert.equal(C.searchZones("pst", zones)[0], "America/Los_Angeles");
  assert.deepEqual(C.searchZones("", zones), []);
  assert.equal(C.modernZone("Asia/Calcutta"), "Asia/Kolkata");
  assert.equal(C.modernZone("Europe/Paris"), "Europe/Paris");
});

/* ------------------------------------------------------------- sun & moon */
test("sunrise and sunset match published times within 2 minutes", () => {
  let r = sunTimes(Date.UTC(2024, 5, 21), 51.5074, -0.1278); // London, solstice: 04:43 / 21:21 BST
  nearAbs(minOf(r.sunrise), 3 * 60 + 43, 2); nearAbs(minOf(r.sunset), 20 * 60 + 21, 2);
  r = sunTimes(Date.UTC(2024, 0, 1), 40.7128, -74.006); // New York: 07:20 / 16:39 EST
  nearAbs(minOf(r.sunrise), 12 * 60 + 20, 2); nearAbs(minOf(r.sunset), 21 * 60 + 39, 2);
  r = sunTimes(Date.UTC(2024, 2, 20), 35.6762, 139.6503); // Tokyo: 05:45 / 17:53 JST
  assert.equal(new Date(r.sunrise).toISOString().slice(0, 10), "2024-03-19");
  nearAbs(minOf(r.sunrise), 20 * 60 + 45, 2); assert.equal(utcHM(r.sunset).slice(0, 2), "08");
  assert.equal(sunTimes(Date.UTC(2024, 5, 21), 78.22, 15.65).polar, "day");
  assert.equal(sunTimes(Date.UTC(2024, 11, 21), 78.22, 15.65).polar, "night");
});
test("moon phases (Meeus) within 5 minutes", () => {
  nearAbs(moonInfo(Date.UTC(2024, 0, 20)).nextFull, Date.UTC(2024, 0, 25, 17, 54), 5 * 60000);
  nearAbs(moonInfo(Date.UTC(2024, 0, 5)).nextNew, Date.UTC(2024, 0, 11, 11, 57), 5 * 60000);
  assert.equal(moonInfo(Date.UTC(2024, 0, 25, 18)).name, "Full moon");
});
test("clock helpers", () => {
  assert.equal(C.tempoName(120), "Allegro");
  assert.equal(C.tempoName(NaN), "");
  assert.equal(C.tapBpm([0, 500, 1000, 1500]), 120);
  assert.equal(C.chessAfterMove(60000, 5000, { mode: "fischer", inc: 2 }), 57000);
  assert.equal(C.chessAfterMove(60000, 5000, { mode: "bronstein", inc: 3 }), 58000);
  assert.equal(C.chessAfterMove(60000, 2000, { mode: "delay", inc: 3 }), 60000);
  assert.equal(C.parseSecs("1m 30s"), 90);
  assert.equal(C.parseSecs("1:30"), 90);
  assert.equal(C.hiitPlan({ warm: 60, work: 20, rest: 10, rounds: 8, sets: 1, setRest: 60, cool: 60 }).reduce((a, x) => a + x.dur, 0), 60 + 8 * 20 + 7 * 10 + 60);
});

/* ------------------------------------------------------------------ health */
test("BMI, BMR and body fat", () => {
  near(L.bmi(70, 175), 22.857142857, 1e-8);
  assert.equal(L.bmiCategory(L.bmi(70, 175)), "Healthy weight");
  assert.equal(L.bmiCategory(30), "Obese (class 1)");
  assert.equal(L.bmrMifflin({ sex: "male", kg: 70, cm: 175, age: 30 }), 1648.75);
  assert.equal(L.bmrMifflin({ sex: "female", kg: 60, cm: 165, age: 25 }), 1345.25);
  near(L.bmrHarris({ sex: "male", kg: 70, cm: 175, age: 30 }), 1695.667, 1e-6);
  nearAbs(L.navyBodyFat({ sex: "male", cm: 178, neck: 38, waist: 86 }), 17.2, 0.05);
  assert.ok(Number.isNaN(L.navyBodyFat({ sex: "male", cm: 178, neck: 90, waist: 86 })));
  near(L.idealWeights(175, "male").Devine, 50 + 2.3 * (175 / 2.54 - 60));
});
test("pregnancy due dates (Naegele's rule)", () => {
  const lmp = D.parseDate("2026-01-01");
  assert.equal(D.toISO(L.dueFromLMP(lmp)), "2026-10-08");
  assert.equal(D.toISO(L.dueFromLMP(lmp, 32)), "2026-10-12");
  assert.equal(D.toISO(L.dueFromConception(D.parseDate("2026-01-15"))), "2026-10-08");
  assert.equal(D.toISO(L.dueFromIVF(D.parseDate("2026-01-20"), 5)), "2026-10-08");
  const g = L.gestation(L.dueFromLMP(lmp), D.parseDate("2026-03-12"));
  assert.deepEqual([g.weeks, g.rem, g.trimester], [10, 0, 1]);
  assert.equal(L.gestation(L.dueFromLMP(lmp), D.parseDate("2026-04-09")).trimester, 2);
});

/* ------------------------------------------------------------------ money */
test("fuel economy and trip cost", () => {
  near(L.convertEconomy(30, "mpgus", "l100"), 7.840486, 1e-6);
  near(L.convertEconomy(5, "l100", "mpguk"), 56.496187, 1e-6);
  near(L.convertEconomy(20, "kml", "l100"), 5);
  const t = L.tripCost({ distance: 100, distUnit: "mi", economy: 30, ecoUnit: "mpgus", price: 3.5, priceUnit: "galus" });
  near(t.cost, (100 / 30) * 3.5, 1e-6);
  near(L.fillUpL100(500, "km", 35, "l"), 7);
});
test("unit price comparison", () => {
  const r = L.compareUnitPrices([{ price: 2.49, qty: 500, unit: "g" }, { price: 4.29, qty: 1, unit: "kg" }]);
  near(r.items[0].perUnit, 4.98); near(r.items[1].perUnit, 4.29);
  assert.equal(r.items[1].best, true);
  near(r.items[0].over, (4.98 / 4.29 - 1) * 100);
  assert.ok(Number.isNaN(L.compareUnitPrices([{ price: 1, qty: 0, unit: "g" }]).items[0].perUnit));
});
test("pay conversion, overtime and raises", () => {
  const c = L.convertPay(52000, "yearly");
  near(c.hourly, 25); near(c.monthly, 52000 / 12); near(c.weekly, 1000); near(c.biweekly, 2000); near(c.semimonthly, 52000 / 24);
  near(L.convertPay(20, "hourly", { hoursPerDay: 7.5, daysPerWeek: 5, weeksPerYear: 50 }).yearly, 37500);
  near(L.raise(50000, { pct: 4 }), 52000);
  const tc = L.timecard([{ periods: [["9:00", "19:00"]], breakMin: 0 }], { dailyOT: 8, weeklyOT: 40, rate: 20, otMult: 1.5 });
  assert.deepEqual([tc.regular, tc.ot], [480, 120]); near(tc.pay, 8 * 20 + 2 * 30);
  const wk = L.timecard(Array.from({ length: 5 }, () => ({ periods: [["8", "17"]], breakMin: 0 })), { weeklyOT: 40, rate: 10 });
  assert.deepEqual([wk.regular, wk.ot], [2400, 300]); near(wk.pay, 400 + 5 * 15);
});
test("time card across midnight and clock parsing", () => {
  assert.equal(L.periodMinutes("22:00", "6:00"), 480);
  assert.equal(L.periodMinutes("9:30 pm", "5:15 am"), 465);
  assert.equal(L.parseClock("12am"), 0);
  assert.equal(L.parseClock("12:30 pm"), 750);
  assert.equal(L.parseClock("0930"), 570);
  assert.ok(Number.isNaN(L.parseClock("13pm")));
  assert.ok(Number.isNaN(L.parseClock("24:30")));
  assert.equal(L.parseClock("24:00"), 1440);
  assert.equal(L.hmm(465), "7:45");
});
test("VAT / sales tax add and remove", () => {
  assert.deepEqual(L.addTax(100, 20), { net: 100, tax: 20, gross: 120 });
  const r = L.removeTax(120, 20); near(r.net, 100); near(r.tax, 20);
  const t = L.taxLines([{ price: 10, qty: 2, rate: 20 }, { price: 5, qty: 1, rate: 5 }]);
  near(t.net, 25); near(t.tax, 4.25); near(t.gross, 29.25);
  const ti = L.taxLines([{ price: 12, qty: 1, rate: 20 }], { inclusive: true }); near(ti.net, 10); near(ti.gross, 12);
});
test("compound growth: savings, inflation, retirement", () => {
  near(L.futureValue(1000, 0, 5, 120), 1000 * (1 + 0.05 / 12) ** 120);
  near(L.futureValue(0, 100, 6, 12), 100 * (((1 + 0.005) ** 12 - 1) / 0.005));
  near(L.futureValue(1000, 50, 0, 10), 1500);
  near(L.monthlyNeeded(10000, 0, 0, 100), 100);
  near(L.futureValue(1000, L.monthlyNeeded(10000, 1000, 4, 36), 4, 36), 10000, 1e-9);
  assert.equal(L.monthlyNeeded(100, 1000, 4, 12), 0);
  assert.equal(L.monthsToGoal(1000, 0, 100, 0), 10);
  assert.equal(L.monthsToGoal(1e9, 0, 1, 0), Infinity);
  near(L.inflateFuture(100, 3, 10), 134.391638, 1e-8);
  near(L.purchasingPower(3, 10), 1 / 1.343916379, 1e-8);
  near(L.doublingYears(7).exact, 10.244768, 1e-6);
  const r = L.retirement({ age: 64, retireAge: 65, savings: 0, monthly: 100, returnPre: 0, returnPost: 0, inflation: 0, withdrawPct: 4, endAge: 70 });
  near(r.atRetire, 1200); near(r.sustainableMonthly, 4);
  const r2 = L.retirement({ age: 64, retireAge: 65, savings: 1200, monthly: 0, returnPre: 0, returnPost: 0, inflation: 0, income: 100, endAge: 80 });
  near(r2.lastsYears, 1);
});
test("GPA and grades", () => {
  const g = L.gpa([{ credits: 3, grade: "A-" }, { credits: 4, grade: "B+" }, { credits: 3, grade: "92", level: "honors" }]);
  near(g.gpa, (3 * 3.7 + 4 * 3.3 + 3 * 3.7) / 10); near(g.weighted, (3 * 3.7 + 4 * 3.3 + 3 * 4.2) / 10);
  assert.equal(L.gpa([{ credits: 3, grade: "B" }], "simple").gpa, 3);
  assert.ok(Number.isNaN(L.gpa([]).gpa));
  assert.equal(L.letterFor(89.99), "B+");
  assert.equal(L.letterFor(93), "A");
  near(L.cumulativeGpa(3.5, 30, { credits: 15, points: 45 }), (105 + 45) / 45);
  near(L.weightedGrade([{ weight: 20, score: 92 }, { weight: 30, score: 80 }, { weight: 50, score: "" }]).grade, 84.8);
  near(L.neededOnFinal(84.8, 50, 90), 95.2);
});
test("recipe scaling and cooking conversions", () => {
  assert.equal(L.scaleLine("2 1/4 cups flour", 2), "4 1/2 cups flour");
  assert.equal(L.scaleLine("½ tsp salt", 3), "1 1/2 tsp salt");
  assert.equal(L.scaleLine("1-2 tbsp milk", 2), "2–4 tbsp milk");
  assert.equal(L.scaleLine("2 eggs", 1.5), "3 eggs");
  assert.equal(L.scaleLine("Salt to taste", 2), "Salt to taste");
  assert.equal(L.scaleLine("1 cup milk", 1, { metric: true }), "235 ml milk"); // 236.6 ml, rounded to 5 ml
  assert.equal(L.scaleLine("Bake at 350°F", 1, { metric: true }), "Bake at 175°C");
  assert.equal(L.formatQty(0.33), "1/3");
  assert.equal(L.parseQty("1 1/2"), 1.5);
  near(L.cookConvert(1, "cup", "g", "flour"), 125, 1e-3);
  near(L.cookConvert(16, "tbsp", "cup", "water"), 1, 1e-3);
  near(L.cookConvert(1, "lb", "oz"), 16, 1e-3);
  near(L.cookConvert(1, "cup", "g", "no-such-food"), 236.6, 1e-3); // falls back to water
  near(L.fToC(350), 176.6667, 1e-5);
  near(L.panArea({ shape: "round", a: 20 }), Math.PI * 100);
});

/* ------------------------------------------------------------ life3 */
test("running pace, Riegel and heart-rate zones (Karvonen)", () => {
  assert.equal(L3.parseTime("50:00"), 3000);
  assert.equal(L3.parseTime("1:23:45"), 5025);
  assert.equal(L3.parseTime("1h 5m"), 3900);
  assert.ok(Number.isNaN(L3.parseTime("fast")));
  assert.deepEqual(L3.solvePace({ km: 10, sec: 3000 }), { km: 10, sec: 3000, paceSec: 300 });
  assert.equal(L3.solvePace({ km: 42.195, paceSec: 300 }).sec, 12658.5);
  assert.equal(L3.solvePace({}), null);
  assert.equal(L3.fmtTime(3725), "1:02:05");
  assert.equal(L3.fmtTime(NaN), "—");
  near(L3.riegel(1200, 5, 10), 1200 * 2 ** 1.06);
  near(L3.speedKmh(300), 12);
  assert.equal(L3.hrMax(40, "fox"), 180);
  assert.equal(L3.hrMax(40), 180);
  near(L3.hrMax(40, "gulati"), 170.8);
  const z = L3.hrZones(180, 60);
  assert.deepEqual([z[0].lo, z[0].hi, z[4].hi], [120, 132, 180]);
  assert.deepEqual([L3.hrZones(200)[2].lo, L3.hrZones(200)[2].hi], [140, 160]);
  assert.equal(L3.splits(10, 300).length, 10);
  assert.ok(L3.splits(1e9, 300).length <= 501);
});
test("calories (MET), sleep cycles", () => {
  near(L3.kcalBurned(8, 70, 30), 280);
  assert.deepEqual(L3.bedtimes(7 * 60, 15).map((x) => L3.hhmm(x.at)), ["21:45", "23:15", "00:45", "02:15"]);
  assert.deepEqual(L3.waketimes(23 * 60, 15).map((x) => L3.hhmm(x.at)), ["03:45", "05:15", "06:45", "08:15"]);
  assert.equal(L3.parseHHMM("7am"), 420);
  assert.equal(L3.parseHHMM("12:15 am"), 15);
  assert.equal(L3.parseHHMM("07:30"), 450);
  assert.ok(Number.isNaN(L3.parseHHMM("13pm")));
  assert.ok(Number.isNaN(L3.parseHHMM("")));
  assert.ok(!L3.ACTIVITIES.flatMap(([, l]) => l).some(([n]) => /spinning/i.test(n)));
});
test("sizes and home projects", () => {
  near(L3.ringDiameter(7), 17.3196);
  const c = L3.SIZE_CHARTS.shoeMen;
  assert.equal(c.rows[L3.findSize(c, 0, "9")][2], 42.5);
  assert.equal(L3.findSize(c, 2, "44.2"), L3.findSize(c, 2, "44"));
  assert.equal(L3.findSize(c, 0, "abc"), -1);
  const p = L3.paintNeeded({ length: 4, width: 3, height: 2.5, doors: 1, windows: 1, coats: 2, coverage: 10, tin: 2.5 });
  near(p.walls, 35 - 1.9 - 1.5); near(p.amount, (31.6 * 2) / 10); assert.equal(p.tins, 3);
  assert.equal(L3.tilesNeeded({ area: 12, tileW: 0.3, tileH: 0.3, waste: 10 }).tiles, 147);
  assert.deepEqual(L3.wallpaperRolls({ perimeter: 14, height: 2.5, rollWidth: 0.53, rollLength: 10.05 }), { strips: 27, perRoll: 4, rolls: 7 });
  const cc = L3.concreteNeeded({ length: 3, width: 3, depth: 0.1, waste: 0, bag: 20 });
  near(cc.volume, 0.9); assert.equal(cc.bags, 94);
  near(L3.concreteNeeded({ length: 10, width: 10, depth: 1 / 3, waste: 0, imperial: true, bag: 80 }).yd3, 33.333 / 27, 1e-3);
});
test("electricity, ROI/CAGR, margin vs markup, break-even", () => {
  const a = L3.applianceCost({ watts: 100, hours: 10, price: 0.3 });
  near(a.kwhDay, 1); near(a.day, 0.3); near(a.year, 0.3 * 365.25);
  const r = L3.investReturn(10000, 16000, 5);
  near(r.roi, 60); near(r.cagr, (1.6 ** 0.2 - 1) * 100); near(r.multiple, 1.6);
  assert.ok(Number.isNaN(L3.investReturn(100, 200, 0).cagr));
  near(L3.rule72(8), 9); near(L3.doublingYears(8), 9.006468, 1e-6);
  const m = L3.solveMargin({ cost: 75, price: 100 });
  near(m.margin, 25); near(m.markup, 33.333333, 1e-6);
  near(L3.solveMargin({ cost: 60, margin: 40 }).price, 100);
  near(L3.solveMargin({ cost: 80, markup: 25 }).price, 100);
  near(L3.solveMargin({ price: 100, markup: 25 }).cost, 80);
  near(L3.marginToMarkup(20), 25); near(L3.markupToMargin(25), 20);
  assert.deepEqual(L3.breakEven(10000, 50, 30).units, 500);
  assert.equal(L3.breakEven(100, 10, 10).units, Infinity);
});
test("debt payoff: avalanche vs snowball and impossible budgets", () => {
  const one = L3.payoffPlan([{ name: "A", balance: 1000, rate: 12, min: 0 }], 100, "avalanche");
  assert.equal(one.months, 11);
  nearAbs(one.totalInterest, 58.98, 0.05); // 1 % a month, repaid at 100/month
  const debts = [{ name: "Card", balance: 3500, rate: 22.9, min: 90 }, { name: "Car", balance: 8000, rate: 6.5, min: 220 }, { name: "Store", balance: 600, rate: 29.9, min: 25 }];
  const av = L3.payoffPlan(debts, 600, "avalanche"), sb = L3.payoffPlan(debts, 600, "snowball");
  assert.ok(av.totalInterest <= sb.totalInterest);
  assert.ok(av.months > 12 && av.months < 60);
  assert.equal(L3.payoffPlan(debts, 100).error, "budget");
  const never = L3.payoffPlan([{ name: "X", balance: 10000, rate: 30, min: 0 }], 200);
  assert.equal(never.never, true); // 250/month interest > 200 payment
  assert.equal(L3.payoffPlan([], 100).months, 0);
});
test("budget 50/30/20 and group expense settle-up", () => {
  const b = L3.budgetSummary(3000, [{ bucket: "needs", amount: 1500 }, { bucket: "wants", amount: 600 }, { bucket: "savings", amount: 300 }, { bucket: "needs", amount: NaN }]);
  assert.equal(b.left, 600); near(b.buckets[0].pct, 50); near(b.buckets[1].targetAmount, 900);
  const bal = L3.balances(["Ann", "Bob", "Cy"], [{ payer: "Ann", cents: 9000, among: [] }, { payer: "Bob", cents: 3000, among: ["Bob", "Cy"] }]);
  assert.deepEqual(bal, { Ann: 6000, Bob: -1500, Cy: -4500 });
  assert.deepEqual(L3.settleUp(bal), [{ from: "Cy", to: "Ann", cents: 4500 }, { from: "Bob", to: "Ann", cents: 1500 }]);
  const odd = L3.balances(["A", "B", "C"], [{ payer: "A", cents: 100, among: [] }]);
  assert.equal(Object.values(odd).reduce((a, x) => a + x, 0), 0);
  assert.ok(L3.settleUp(L3.balances(["A", "B", "C", "D"], [{ payer: "A", cents: 1000 }, { payer: "B", cents: 500 }])).length <= 3);
});
test("habit streaks", () => {
  const s = L3.streaks(["2026-12-01", "2026-12-02", "2026-12-03", "2026-11-20", "2026-11-21"], "2026-12-04");
  assert.deepEqual(s, { current: 3, best: 3, total: 5 });
  assert.equal(L3.streaks(["2026-12-04"], "2026-12-04").current, 1);
  assert.equal(L3.streaks(["2026-12-01"], "2026-12-04").current, 0);
  assert.equal(L3.addDays("2024-02-28", 1), "2024-02-29");
  assert.equal(L3.addDays("2026-03-29", 1), "2026-03-30"); // EU DST day
});

/* ------------------------------------------------------------ life4 */
test("meeting cost, agenda, decision matrix, pros & cons", () => {
  near(L4.hourlyCost([{ n: 4, rate: 45, per: "hour" }, { n: 1, rate: 104000, per: "year" }]), 230);
  near(L4.hourlyCost([{ n: 2, rate: 50, per: "hour" }], 2080, 20), 120);
  near(L4.meetingCost(230, 1800000), 115);
  const a = L4.agendaPlan([{ min: 5 }, { min: 15 }], 9 * 60 + 30);
  assert.equal(L4.hhmm(a.end), "09:50");
  assert.equal(L4.hhmm(23 * 60 + 90), "00:30");
  const d = L4.decisionMatrix(["A", "B"], [{ weight: 3 }, { weight: 1 }], [[5, 1], [1, 5]]);
  assert.equal(d.ranked[0].option, "A"); near(d.ranked[0].total, 16); near(d.ranked[0].pct, 80);
  assert.equal(L4.prosCons([{ weight: 4 }, { weight: 3 }], [{ weight: 3 }]).verdict, "Clearly worth it");
  assert.equal(L4.prosCons([], []).verdict, "Add some pros and cons.");
  near(L4.speechSeconds(280, 140), 120);
});
test("nutrition parsing", () => {
  const f = L4.parseIngredient("2 cups flour");
  assert.equal(f.food[0], "flour"); near(f.grams, 250);
  near(L4.parseIngredient("100g butter").grams, 100);
  near(L4.parseIngredient("3 eggs").grams, 150);
  near(L4.parseIngredient("1 1/2 tbsp olive oil").grams, 1.5 * 216 / 16);
  const n = L4.nutrition("100 g sugar\n2 unicorns", 2);
  near(n.total.kcal, 387); near(n.per.kcal, 193.5); assert.equal(n.unknown, 1);
});
test("mortgage payment and overpayments", () => {
  near(L4.payment(200000, 6, 360), 1199.101050, 1e-8);
  near(L4.payment(12000, 0, 12), 1000);
  const base = L4.amortize(100000, 5, 120);
  assert.equal(base.months, 120);
  near(base.rows[119].balance, 0, 1e-6);
  const over = L4.amortize(100000, 5, 120, { extra: 200 });
  assert.ok(over.months < 120 && over.interest < base.interest);
  const lump = L4.amortize(100000, 5, 120, { lumps: [{ month: 12, amount: 20000 }], mode: "payment" });
  assert.ok(lump.lastPayment < base.firstPayment);
});
test("carbon, rent vs buy, tyres", () => {
  const c = L4.footprint({ petrolKm: 100, people: 1, diet: "vegan" });
  near(c.travel, 100 * 0.17 * 52); near(c.food, 1500);
  const r = L4.rentVsBuy({ price: 300000, down: 60000, rate: 5, years: 25, horizon: 10, rent: 1300 });
  assert.equal(r.yearly.length, 10);
  assert.ok(["buy", "rent"].includes(r.better));
  assert.equal(L4.rentVsBuy({ price: 300000, down: 60000, rate: 5, years: 25, horizon: 0, rent: 1300 }).yearly.length, 1); // no crash
  const t = L4.parseTyre("205/55 R16");
  near(t.sidewall, 112.75); near(t.diameter, 631.9); nearAbs(t.revsPerKm, 503.7, 0.1);
  const cmp = L4.compareTyres("205/55 R16", "225/45 R17");
  nearAbs(cmp.diffPct, 0.4, 0.1);
  near(cmp.speedoAt100, 100 * (cmp.b.diameter / cmp.a.diameter));
  assert.throws(() => L4.parseTyre("big"), /205\/55/);
});

/* ------------------------------------------------------------ play */
test("durations, clock differences and download times", () => {
  assert.equal(P.parseDur("1:30"), 5400);
  assert.equal(P.parseDur("2h 15m"), 8100);
  assert.equal(P.parseDur("-20m"), -1200);
  assert.equal(P.parseDur("1d 2h"), 93600);
  assert.ok(Number.isNaN(P.parseDur("2 apples")));
  assert.equal(P.sumDurations("1:30\n45m\n2h 15m\n-20m").total, 5400 + 2700 + 8100 - 1200);
  assert.equal(P.fmtHMS(8100), "2:15:00");
  assert.equal(P.fmtWords(93784), "1 d 2 h 3 min 4 s");
  assert.equal(P.clockDiff("22:00", "06:30"), 510);
  assert.equal(P.clockDiff("9am", "5:30 pm"), 510);
  assert.ok(Number.isNaN(P.parseClockTime("24:30")));
  assert.ok(Number.isNaN(P.clockDiff("x", "9")));
  // 1 MB = 8 Mb: a 100 MB file at 8 Mbps takes 100 s.
  near(P.downloadSeconds(100 * P.SIZE_UNITS.MB, 8 * P.SPEED_UNITS.Mbps), 100);
  near(P.downloadSeconds(1 * P.SIZE_UNITS.GB, 1 * P.SPEED_UNITS["MB/s"]), 1000);
  near(P.downloadSeconds(100e6, 8e6, 20), 125);
  assert.equal(P.downloadSeconds(1, 0), Infinity);
  near(P.speedNeeded(100e6, 100), 8e6);
  assert.equal(P.SIZE_UNITS.GiB, 1073741824);
});
test("teams and tournaments", () => {
  const t = P.makeTeams(["a", "b", "c", "d", "e"], 2);
  assert.deepEqual(t.map((x) => x.length).sort(), [2, 3]);
  const caps = P.makeTeams(["C1", "C2", "x", "y"], 2, ["C1", "C2"]);
  assert.deepEqual(caps.map((x) => x[0]), ["C1", "C2"]);
  assert.equal(P.teamsForSize(10, 3), 4);
  const rr = P.roundRobin(["A", "B", "C", "D", "E"]);
  assert.equal(rr.length, 5);
  const pairs = new Set();
  for (const r of rr) for (const [a, b] of r) if (a && b) pairs.add([a, b].sort().join());
  assert.equal(pairs.size, 10); // everyone meets everyone once
  for (const r of rr) { const seen = r.flat().filter(Boolean); assert.equal(new Set(seen).size, seen.length); }
  assert.deepEqual(P.seedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);
  const ko = P.knockout(["s1", "s2", "s3", "s4", "s5", "s6"]);
  assert.equal(ko.size, 8); assert.equal(ko.rounds.length, 3);
  assert.equal(ko.rounds[1][0].a, "s1"); // top seed gets a bye into round 2
  P.setWinner(ko, 0, 1, "s4"); P.setWinner(ko, 1, 0, "s4");
  assert.equal(ko.rounds[2][0].a, "s4");
  P.setWinner(ko, 0, 1, "s5"); // changing an earlier result clears the results that depended on it
  assert.equal(ko.rounds[1][0].b, "s5");
  assert.equal(ko.rounds[1][0].winner, null);
  assert.equal(ko.rounds[2][0].a, null);
  assert.equal(P.roundName(2, 3), "Final");
  const q = P.quizQuestion({ ops: ["div"], level: 2 }, (n) => Math.floor(n / 2));
  assert.equal(q.a / q.b, q.answer);
});
