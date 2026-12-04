import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../lib/life.js";

const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const D = (s) => Date.parse(s + "T00:00:00Z");
const iso = (t) => new Date(t).toISOString().slice(0, 10);

test("health", () => {
  near(L.bmi(70, 175), 22.857);
  assert.equal(L.bmiCategory(22.9), "Healthy weight");
  assert.equal(L.bmiCategory(31), "Obese (class 1)");
  near(L.bmrMifflin({ sex: "male", kg: 70, cm: 175, age: 30 }), 1648.75);
  near(L.bmrMifflin({ sex: "female", kg: 60, cm: 165, age: 30 }), 1320.25);
  near(L.bmrHarris({ sex: "male", kg: 70, cm: 175, age: 30 }), 1695.667);
  const bf = L.navyBodyFat({ sex: "male", cm: 178, neck: 38, waist: 86 });
  assert.ok(bf > 12 && bf < 20, String(bf));
  const fbf = L.navyBodyFat({ sex: "female", cm: 165, neck: 33, waist: 76, hip: 97 });
  assert.ok(fbf > 20 && fbf < 35, String(fbf));
  const iw = L.idealWeights(180, "male");
  near(iw.Devine, 74.99, 0.02);
  near(iw.bmiLow, 59.94);
});
test("pregnancy", () => {
  assert.equal(iso(L.dueFromLMP(D("2026-01-01"))), "2026-10-08");
  assert.equal(iso(L.dueFromLMP(D("2026-01-01"), 30)), "2026-10-10");
  assert.equal(iso(L.dueFromConception(D("2026-01-15"))), "2026-10-08");
  assert.equal(iso(L.dueFromIVF(D("2026-01-20"), 5)), "2026-10-08");
  const g = L.gestation(D("2026-10-08"), D("2026-03-05"));
  assert.deepEqual([g.weeks, g.rem, g.trimester], [9, 0, 1]);
  const c = L.ovulationCycles(D("2026-01-01"), 28, 2);
  assert.equal(iso(c[0].ovulation), "2026-01-15");
  assert.equal(iso(c[0].fertileStart), "2026-01-10");
  assert.equal(iso(c[1].start), "2026-01-29");
});
test("fuel", () => {
  near(L.convertEconomy(30, "mpgus", "l100"), 7.8405, 0.001);
  near(L.convertEconomy(10, "l100", "kml"), 10);
  const t = L.tripCost({ distance: 100, economy: 5, price: 2 });
  near(t.litres, 5); near(t.cost, 10);
  const u = L.tripCost({ distance: 100, distUnit: "mi", economy: 25, ecoUnit: "mpgus", price: 3.5, priceUnit: "galus" });
  near(u.cost, 14);
  near(L.fillUpL100(500, "km", 40, "l"), 8);
});
test("unit prices", () => {
  const r = L.compareUnitPrices([{ price: 2, qty: 500, unit: "g" }, { price: 3.5, qty: 1, unit: "kg" }, { price: 1, qty: 1, unit: "l" }]);
  near(r.items[0].perUnit, 4); near(r.items[1].perUnit, 3.5);
  assert.ok(r.items[1].best && !r.items[0].best);
  near(r.items[0].over, 14.2857);
  assert.ok(r.mixed);
});
test("pay and tax", () => {
  const p = L.convertPay(20, "hourly");
  near(p.yearly, 41600); near(p.monthly, 3466.667); near(p.biweekly, 1600);
  near(L.convertPay(52000, "yearly", { hoursPerDay: 8, daysPerWeek: 5, weeksPerYear: 50 }).hourly, 26);
  near(L.raise(1000, { pct: 5 }), 1050);
  near(L.addTax(100, 20).gross, 120); near(L.removeTax(120, 20).net, 100);
  const t = L.taxLines([{ price: 10, qty: 2, rate: 20 }, { price: 5, qty: 1, rate: 5 }]);
  near(t.net, 25); near(t.tax, 4.25); assert.equal(t.byRate.length, 2);
});
test("savings, retirement, inflation", () => {
  near(L.futureValue(0, 100, 0, 12), 1200);
  near(L.futureValue(1000, 0, 12, 12), 1126.83);
  const m = L.monthlyNeeded(10000, 1000, 5, 36);
  near(L.futureValue(1000, m, 5, 36), 10000);
  assert.equal(L.monthsToGoal(1200, 0, 100, 0), 12);
  assert.equal(L.monthsToGoal(1e9, 0, 1, 0), Infinity);
  const r = L.retirement({ age: 30, retireAge: 31, savings: 0, monthly: 100, returnPre: 0, returnPost: 0, inflation: 0, withdrawPct: 12 });
  near(r.atRetire, 1200); near(r.sustainableMonthly, 12);
  near(r.lastsYears, 8.333, 0.01);
  near(L.inflateFuture(100, 3, 10), 134.39);
  near(L.purchasingPower(3, 10), 0.7441, 0.0001);
  near(L.doublingYears(6).rule72, 12); near(L.doublingYears(6).exact, 11.896);
});
test("grades", () => {
  near(L.gpa([{ credits: 4, grade: "A" }, { credits: 3, grade: "B+" }]).gpa, 3.7);
  near(L.gpa([{ credits: 3, grade: 91 }], "plusminus").gpa, 3.7);
  near(L.gpa([{ credits: 3, grade: "B", level: "ap" }]).weighted, 4);
  assert.equal(L.letterFor(79.9), "C+");
  near(L.cumulativeGpa(3.0, 30, { credits: 15, points: 60 }), 3.3333);
  near(L.weightedGrade([{ weight: 30, score: 90 }, { weight: 20, score: 70 }, { weight: 50, score: "" }]).grade, 82);
  near(L.neededOnFinal(80, 40, 85), 92.5);
});
test("time card", () => {
  assert.equal(L.parseClock("9:30 pm"), 1290);
  assert.equal(L.parseClock("12am"), 0);
  assert.equal(L.parseClock("0930"), 570);
  assert.equal(L.periodMinutes("22:00", "6:00"), 480);
  const day = { periods: [["9:00", "17:30"]], breakMin: 30 };
  const w = L.timecard([day, day, day, day, day, { periods: [["8", "16"]], breakMin: 0 }], { weeklyOT: 40, rate: 10 });
  assert.equal(w.total, 2880); assert.equal(w.ot, 480);
  near(w.pay, 400 + 8 * 15);
  const d = L.timecard([{ periods: [["8", "20"]], breakMin: 0 }], { dailyOT: 8, weeklyOT: 0 });
  assert.equal(d.ot, 240);
  assert.equal(L.hmm(485), "8:05");
});
test("recipe scaling", () => {
  assert.equal(L.parseQty("1 1/2"), 1.5); assert.equal(L.parseQty("½"), 0.5); assert.equal(L.parseQty("2¼"), 2.25);
  assert.equal(L.formatQty(1.5), "1 1/2"); assert.equal(L.formatQty(1 / 3), "1/3"); assert.equal(L.formatQty(3), "3");
  assert.equal(L.scaleLine("1 1/2 cups flour", 2), "3 cups flour");
  assert.equal(L.scaleLine("½ tsp salt", 2), "1 tsp salt");
  assert.equal(L.scaleLine("2-3 eggs", 2), "4–6 eggs");
  assert.equal(L.scaleLine("- 1 cup milk", 1, { metric: true }), "- 235 ml milk");
  assert.equal(L.scaleLine("Bake at 350°F", 1, { metric: true }), "Bake at 175°C");
  assert.equal(L.scaleLine("Salt to taste", 3), "Salt to taste");
});
test("cooking", () => {
  near(L.cookConvert(1, "cup", "g", "flour"), 125);
  near(L.cookConvert(100, "g", "cup", "sugar"), 0.5);
  near(L.cookConvert(1, "cup", "ml", "water"), 236.588);
  near(L.cookConvert(3, "tsp", "tbsp", "water"), 1, 0.001);
  near(L.fToC(350), 176.67);
  near(L.panArea({ shape: "round", a: 20 }) / L.panArea({ shape: "square", a: 20 }), Math.PI / 4);
});
