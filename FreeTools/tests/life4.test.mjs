import test from "node:test";
import assert from "node:assert/strict";
import {
  hourlyCost, meetingCost, agendaPlan, hhmm, decisionMatrix, prosCons, speechSeconds, scrollSpeed, findFood, parseIngredient, nutrition,
  payment, amortize, footprint, rentVsBuy, parseTyre, compareTyres, CHECKLISTS, progress, FOODS,
} from "../lib/life4.js";

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test("meeting cost", () => {
  const ph = hourlyCost([{ n: 4, rate: 50, per: "hour" }, { n: 1, rate: 104000, per: "year" }]);
  close(ph, 250);
  close(hourlyCost([{ n: 2, rate: 100 }], 2080, 30), 260);
  close(meetingCost(250, 30 * 60000), 125);
});

test("agenda", () => {
  const a = agendaPlan([{ title: "Intro", min: 5 }, { title: "Demo", min: 20 }, { title: "Q&A", min: 10 }], 9 * 60 + 30);
  assert.deepEqual(a.rows.map((r) => [hhmm(r.start), hhmm(r.end)]), [["09:30", "09:35"], ["09:35", "09:55"], ["09:55", "10:05"]]);
  assert.equal(a.total, 35);
  assert.equal(hhmm(24 * 60 + 5), "00:05");
});

test("decision matrix", () => {
  const d = decisionMatrix(["A", "B"], [{ name: "Price", weight: 3 }, { name: "Quality", weight: 1 }], [[5, 1], [2, 5]]);
  assert.equal(d.rows[0].total, 16); assert.equal(d.rows[1].total, 11);
  assert.equal(d.ranked[0].option, "A");
  close(d.rows[0].pct, 80);
  assert.equal(decisionMatrix(["A", "B"], [{ weight: 1 }], [[3], [3]]).tie, true);
});

test("pros and cons", () => {
  const r = prosCons([{ weight: 5 }, { weight: 3 }], [{ weight: 2 }]);
  assert.equal(r.net, 6); close(r.ratio, 0.8); assert.equal(r.verdict, "Clearly worth it");
  assert.equal(prosCons([{ weight: 1 }], [{ weight: 1 }]).verdict, "Too close to call");
  assert.equal(prosCons([], []).verdict, "Add some pros and cons.");
});

test("teleprompter pace", () => {
  assert.equal(speechSeconds(300, 150), 120);
  assert.equal(scrollSpeed(1200, 300, 150), 10);
});

test("nutrition parsing", () => {
  assert.equal(findFood("2 large eggs, beaten")[0], "egg");
  assert.equal(findFood("chopped sweet potato")[0], "sweet potato");
  let p = parseIngredient("2 cups flour");
  assert.equal(p.food[0], "flour"); assert.equal(p.grams, 250);
  p = parseIngredient("1 1/2 tbsp butter");
  close(p.grams, 1.5 * 227 / 16);
  assert.equal(parseIngredient("200g chicken breast").grams, 200);
  assert.equal(parseIngredient("3 eggs").grams, 150);
  assert.equal(parseIngredient("½ cup sugar").grams, 100);
  assert.equal(parseIngredient("1½ cups milk").grams, 366);
  close(parseIngredient("1 lb ground beef").grams, 453.592);
  assert.equal(parseIngredient("a pinch of unobtainium").food, null);
  const n = nutrition("2 cups flour\n3 eggs\n100 g butter\nmystery dust", 4);
  close(n.total.kcal, 364 * 2.5 + 143 * 1.5 + 717);
  close(n.per.kcal, n.total.kcal / 4);
  assert.equal(n.unknown, 1);
  assert.ok(FOODS.length >= 70);
});

test("mortgage payments and overpayment", () => {
  close(payment(200000, 6, 360), 1199.101050, 1e-8);
  close(payment(100000, 5, 360), 536.821623, 1e-8);
  close(payment(1200, 0, 12), 100);
  const base = amortize(100000, 5, 360);
  assert.equal(base.months, 360);
  close(base.interest, 536.821623 * 360 - 100000, 1e-6);
  const extra = amortize(100000, 5, 360, { extra: 100 });
  assert.ok(extra.months < 260 && extra.months > 240, String(extra.months));
  assert.ok(extra.interest < base.interest - 25000);
  const lump = amortize(100000, 5, 360, { lumps: [{ month: 12, amount: 10000 }], mode: "payment" });
  assert.equal(lump.months, 360);
  assert.ok(lump.lastPayment < base.firstPayment);
  const lumpTerm = amortize(100000, 5, 360, { lumps: [{ month: 12, amount: 10000 }] });
  assert.ok(lumpTerm.months < 360);
});

test("carbon footprint", () => {
  const f = footprint({ petrolKm: 100, kwh: 250, people: 2, diet: "vegan" });
  close(f.travel, 100 * 0.17 * 52);
  close(f.home, (250 * 12 * 0.4) / 2);
  assert.equal(f.food, 1500);
  close(footprint({ flightsLong: 1 }).flights - 2500, 2 * 6500 * 0.15 - 2500 + 0);
});

test("rent vs buy", () => {
  const r = rentVsBuy({ price: 300000, down: 60000, rate: 5, years: 25, horizon: 10, rent: 1200 });
  assert.equal(r.yearly.length, 10);
  close(r.payment, payment(240000, 5, 300));
  assert.ok(r.yearly[9].balance < 240000);
  assert.ok(["buy", "rent"].includes(r.better));
  const cheapRent = rentVsBuy({ price: 300000, down: 60000, rate: 5, horizon: 10, rent: 200 });
  assert.equal(cheapRent.better, "rent");
});

test("tyre sizes", () => {
  const t = parseTyre("205/55 R16 91V");
  close(t.sidewall, 112.75); close(t.diameter, 631.9);
  close(t.revsPerKm, 1e6 / (Math.PI * 631.9));
  const c = compareTyres("205/55R16", "225/45R17");
  close(c.b.diameter, 634.3);
  close(c.diffPct, ((634.3 - 631.9) / 631.9) * 100);
  assert.throws(() => parseTyre("big tyre"));
});

test("checklists", () => {
  assert.ok(CHECKLISTS.moving.length > 10);
  assert.deepEqual(progress([{ done: true }, { done: false }]), { done: 1, total: 2, pct: 50 });
});
