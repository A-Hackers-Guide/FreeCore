import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../lib/life3.js";

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

test("time parse/format", () => {
  assert.equal(L.parseTime("50:00"), 3000);
  assert.equal(L.parseTime("1:23:45"), 5025);
  assert.equal(L.parseTime("45"), 2700);
  assert.equal(L.parseTime("1h 5m 3s"), 3903);
  assert.ok(Number.isNaN(L.parseTime("abc")));
  assert.equal(L.fmtTime(2501), "41:41");
  assert.equal(L.fmtTime(5025), "1:23:45");
  assert.equal(L.fmtTime(65, { forceHours: true }), "0:01:05");
});
test("pace", () => {
  assert.equal(L.solvePace({ km: 10, sec: 3000 }).paceSec, 300);
  assert.equal(L.solvePace({ km: 42.195, paceSec: 300 }).sec, 12658.5);
  near(L.solvePace({ sec: 3000, paceSec: 300 }).km, 10);
  assert.equal(L.solvePace({ km: 10 }), null);
  assert.equal(L.speedKmh(300), 12);
  // Riegel: 5 km in 20:00 → 10 km = 2501.9 s ≈ 41:42
  near(L.riegel(1200, 5, 10), 2501.9, 0.05);
  assert.equal(L.fmtTime(L.riegel(1200, 5, 10)), "41:42");
  const s = L.splits(5, 300);
  assert.equal(s.length, 5); assert.equal(s[4].sec, 1500);
  const s2 = L.splits(5.5, 300);
  assert.equal(s2.length, 6); assert.equal(s2[5].at, 5.5);
});
test("heart rate", () => {
  assert.equal(L.hrMax(40, "tanaka"), 180);
  assert.equal(L.hrMax(40, "fox"), 180);
  assert.equal(L.hrMax(30, "fox"), 190);
  near(L.hrMax(50, "gulati"), 162);
  // Karvonen: max 180, rest 60, 70% → 60 + 0.7×120 = 144
  assert.equal(L.hrAt(0.7, 180, 60), 144);
  near(L.hrAt(0.7, 180), 126);
  const z = L.hrZones(180, 60);
  assert.equal(z.length, 5); assert.deepEqual([z[0].lo, z[4].hi], [120, 180]);
});
test("calories", () => {
  assert.equal(L.kcalBurned(8, 70, 60), 560);
  assert.equal(L.kcalBurned(3.5, 80, 30), 140);
  const n = L.ACTIVITIES.reduce((a, [, list]) => a + list.length, 0);
  assert.ok(n >= 60, "≥60 activities, got " + n);
});
test("sleep cycles", () => {
  const wake = L.parseHHMM("07:00");
  assert.equal(wake, 420);
  const b = L.bedtimes(wake);
  assert.deepEqual(b.map((x) => L.hhmm(x.at)), ["21:45", "23:15", "00:45", "02:15"]);
  assert.deepEqual(L.waketimes(L.parseHHMM("23:00")).map((x) => L.hhmm(x.at)), ["03:45", "05:15", "06:45", "08:15"]);
  assert.equal(L.parseHHMM("7:30 pm"), 1170);
  assert.equal(L.parseHHMM("12:15am"), 15);
});
test("size charts", () => {
  const m = L.SIZE_CHARTS.shoeMen;
  const i = L.findSize(m, 0, "9");
  assert.deepEqual(m.rows[i], [9, 8, 42.5, 27]);
  assert.equal(m.rows[L.findSize(m, 2, "42.4")][0], 9); // nearest
  const w = L.SIZE_CHARTS.shoeWomen;
  assert.equal(w.rows[L.findSize(w, 0, 8)][2], 39);
  const k = L.SIZE_CHARTS.shoeKids;
  assert.equal(k.rows[L.findSize(k, 0, "13c")][1], "12.5");
  const r = L.SIZE_CHARTS.rings;
  const ri = L.findSize(r, 0, 7);
  assert.equal(r.rows[ri][1], "N½"); assert.equal(r.rows[ri][3], 17.3);
  near(L.ringDiameter(7), 17.3196, 1e-4);
  assert.equal(L.findSize(m, 0, "zz"), -1);
  for (const c of Object.values(L.SIZE_CHARTS)) for (const row of c.rows) assert.equal(row.length, c.systems.length);
});
test("home projects", () => {
  // 4×3 m room, 2.5 m high, 1 door, 1 window, 2 coats @ 10 m²/L → 31.6 m² → 6.32 L
  const p = L.paintNeeded({ length: 4, width: 3, height: 2.5, doors: 1, windows: 1, coats: 2, coverage: 10, tin: 2.5 });
  near(p.walls, 31.6); near(p.amount, 6.32); assert.equal(p.tins, 3);
  const pi = L.paintNeeded({ length: 12, width: 10, height: 8, doors: 1, windows: 2, coats: 1, coverage: 350, imperial: true, tin: 1 });
  near(pi.walls, 352 - 21 - 30); assert.equal(pi.tins, 1);
  // 10 m² with 0.3 × 0.3 tiles, 10 % waste → 111.11 × 1.1 = 122.2 → 123
  const t = L.tilesNeeded({ area: 10, tileW: 0.3, tileH: 0.3, waste: 10, perBox: 10 });
  assert.equal(t.tiles, 123); assert.equal(t.boxes, 13);
  assert.equal(L.tilesNeeded({ area: 9, tileW: 0.3, tileH: 0.3, waste: 0 }).tiles, 100);
  assert.equal(L.flooringNeeded({ area: 20, waste: 10, boxCoverage: 2.2 }).boxes, 10);
  // perimeter 14 m, 2.4 m high, standard roll: 4 strips per roll, 27 strips → 7 rolls
  const wp = L.wallpaperRolls({ perimeter: 14, height: 2.4, rollWidth: 0.53, rollLength: 10.05 });
  assert.deepEqual([wp.strips, wp.perRoll, wp.rolls], [27, 4, 7]);
  const c = L.concreteNeeded({ length: 3, width: 3, depth: 0.1, waste: 0, bag: 25 });
  near(c.volume, 0.9); assert.equal(c.bags, 75);
  const ci = L.concreteNeeded({ length: 10, width: 10, depth: 4 / 12, waste: 0, imperial: true, bag: 80 });
  near(ci.yd3, 100 / 3 / 27 * 1, 1e-9); assert.equal(ci.bags, 56);
});
test("electricity", () => {
  const a = L.applianceCost({ watts: 1000, hours: 2, qty: 1, price: 0.25 });
  assert.equal(a.kwhDay, 2); assert.equal(a.day, 0.5); near(a.year, 182.625); near(a.month, 15.21875);
  assert.equal(L.applianceCost({ watts: 10, hours: 24, qty: 3, price: 1 }).kwhDay, 0.72);
});
test("debt payoff", () => {
  const one = L.payoffPlan([{ name: "Card", balance: 1000, rate: 12, min: 25 }], 100);
  assert.equal(one.months, 11);
  near(one.totalInterest, 58.98, 0.01); // annuity: 10.59 payments of 100
  const debts = [{ name: "A", balance: 500, rate: 5, min: 25 }, { name: "B", balance: 3000, rate: 20, min: 60 }];
  const sb = L.payoffPlan(debts, 300, "snowball"), av = L.payoffPlan(debts, 300, "avalanche");
  assert.ok(av.totalInterest <= sb.totalInterest);
  assert.ok(sb.debts.find((d) => d.name === "A").paidMonth < sb.debts.find((d) => d.name === "B").paidMonth);
  assert.equal(L.payoffPlan(debts, 50).error, "budget");
  assert.ok(L.payoffPlan([{ name: "X", balance: 10000, rate: 24, min: 100 }], 100).never);
  assert.equal(L.payoffPlan([], 100).months, 0);
});
test("roi", () => {
  const r = L.investReturn(100, 200, 5);
  assert.equal(r.roi, 100); near(r.cagr, 14.8698, 1e-4);
  near(L.doublingYears(10), 7.2725, 1e-4);
  assert.equal(L.rule72(8), 9);
});
test("margin", () => {
  const a = L.solveMargin({ cost: 75, price: 100 });
  assert.equal(a.margin, 25); near(a.markup, 33.3333, 1e-4);
  near(L.solveMargin({ cost: 75, margin: 25 }).price, 100);
  near(L.solveMargin({ price: 100, markup: 25 }).cost, 80);
  near(L.solveMargin({ margin: 25 }).markup, 33.3333, 1e-4);
  near(L.marginToMarkup(25), 33.3333, 1e-4); near(L.markupToMargin(50), 33.3333, 1e-4);
  const b = L.breakEven(10000, 50, 30);
  assert.equal(b.units, 500); assert.equal(b.revenue, 25000);
  assert.equal(L.breakEven(100, 10, 10).units, Infinity);
  assert.equal(L.breakEven(1000, 7, 4).units, 334);
});
test("budget", () => {
  const s = L.budgetSummary(3000, [{ bucket: "needs", amount: 1500 }, { bucket: "wants", amount: 600 }, { bucket: "savings", amount: 300 }, { bucket: "needs", amount: NaN }]);
  assert.equal(s.spent, 2400); assert.equal(s.left, 600);
  assert.deepEqual(s.buckets.map((b) => b.pct), [50, 20, 10]);
  assert.equal(s.buckets[2].targetAmount, 600);
});
test("group expenses", () => {
  const people = ["Ann", "Bob", "Cat"];
  const bal = L.balances(people, [{ payer: "Ann", cents: L.toCents(90), among: [] }, { payer: "Bob", cents: 3000, among: ["Bob", "Cat"] }]);
  assert.deepEqual(bal, { Ann: 6000, Bob: -1500, Cat: -4500 });
  assert.deepEqual(L.settleUp(bal), [{ from: "Cat", to: "Ann", cents: 4500 }, { from: "Bob", to: "Ann", cents: 1500 }]);
  // Uneven cents: 100 split 3 ways → 34/33/33, total stays zero
  const b2 = L.balances(people, [{ payer: "Ann", cents: 100, among: people }]);
  assert.equal(Object.values(b2).reduce((a, x) => a + x, 0), 0);
  assert.deepEqual(b2, { Ann: 66, Bob: -33, Cat: -33 });
  const four = { A: 3000, B: -1000, C: -1000, D: -1000 };
  const t = L.settleUp(four);
  assert.equal(t.length, 3); assert.ok(t.every((x) => x.to === "A" && x.cents === 1000));
  const mix = { A: 500, B: 300, C: -400, D: -400 };
  const tm = L.settleUp(mix);
  assert.ok(tm.length <= 3);
  const net = { A: 0, B: 0, C: 0, D: 0 };
  for (const x of tm) { net[x.from] += x.cents; net[x.to] -= x.cents; }
  assert.deepEqual(net, { A: -500, B: -300, C: 400, D: 400 });
  assert.equal(L.toCents("12.345"), 1235); assert.equal(L.toCents(0.1 + 0.2), 30);
});
test("habit streaks", () => {
  assert.equal(L.addDays("2026-01-31", 1), "2026-02-01");
  assert.equal(L.addDays("2024-03-01", -1), "2024-02-29");
  assert.equal(L.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(L.dayKey(new Date(2026, 0, 5)), "2026-01-05");
  const done = ["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02", "2026-01-10", "2026-01-11"];
  assert.deepEqual(L.streaks(done, "2026-03-02"), { current: 4, best: 4, total: 6 });
  assert.equal(L.streaks(done, "2026-03-03").current, 4); // today not ticked yet: still counting
  assert.equal(L.streaks(done, "2026-03-04").current, 0);
  assert.deepEqual(L.streaks([], "2026-03-04"), { current: 0, best: 0, total: 0 });
});
