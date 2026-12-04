// Tests for subjects/finlit (Money & life skills). Run from the app folder:
//   node --test "tests/finlit.test.mjs"
// Every skill x levels 1..5 x 100 seeds: answers are recomputed independently from problem.data
// (running balances re-added, compound interest simulated period by period, tax brackets re-looped...).
import test from "node:test";
import assert from "node:assert/strict";
import { SUBJECT, GENERATORS, SKILLS, VISUALS, BANKS, SETS, ORDERS } from "../subjects/finlit/index.js";
import { makeRng } from "../engine/rng.js";
import { GENERATORS as MORE_GENERATORS } from "../subjects/finlit/more.js"; // more.js skills are checked in finlit-more.test.mjs
import { GRADES } from "../engine/contract.js";

const SEEDS = 100;
const LEVELS = [1, 2, 3, 4, 5];
const STD_VISUALS = new Set(["objects", "tenframe", "dice", "fingers", "clock", "coins", "base10", "numberline", "fracbar", "fraccircle",
  "array", "areamodel", "grid", "shape", "shapes", "polygon", "rect", "circle", "solid", "angle", "lines", "righttri", "plane", "bars",
  "pictograph", "lineplot", "linegraph", "histogram", "boxplot", "scatter", "pie", "table", "tally", "spinner", "venn", "pattern",
  "ruler", "scale", "thermometer", "cup", "tree", "graph", "unitcircle", "vectors", "transform"]);
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);

/* ------------------------------------------------------------ independent helpers */
const rnd = (x, dp = 0) => { const k = 10 ** dp; return Math.round(x * k + (x >= 0 ? 1e-9 : -1e-9)) / k; };
const c2 = (x) => rnd(x, 2);
const total = (a) => a.reduce((s, x) => s + x, 0);
const close = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const CENT = { penny: 1, nickel: 5, dime: 10, quarter: 25, dollar: 100, five: 500, ten: 1000, twenty: 2000 };
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function say(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "");
  if (n < 1000) return ONES[Math.floor(n / 100)] + " hundred" + (n % 100 ? " " + say(n % 100) : "");
  return say(Math.floor(n / 1000)) + " thousand" + (n % 1000 ? " " + say(n % 1000) : "");
}
const chequeWords = (x) => { const cents = Math.round(x * 100), d = Math.floor(cents / 100), c = cents % 100; const w = say(d); return `${w[0].toUpperCase()}${w.slice(1)} and ${String(c).padStart(2, "0")}/100 dollars`; };
// Monthly payment found by bisection on the amortised balance (independent of the closed form).
function payBisect(P, aprPct, n) {
  const i = aprPct / 1200;
  let lo = 0, hi = P;
  for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2; let b = P; for (let j = 0; j < n; j++) b = b * (1 + i) - m; if (b > 0) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
const balanceAfter = (P, aprPct, M, k) => { let b = P; for (let j = 0; j < k; j++) b = b * (1 + aprPct / 1200) - M; return b; };
// Examplia brackets re-implemented as "income stacked into bands".
const BANDS = [{ upTo: 10000, rate: 0.05 }, { upTo: 40000, rate: 0.10 }, { upTo: 100000, rate: 0.20 }, { upTo: 1e15, rate: 0.30 }];
function examplia(inc) { let tax = 0, prev = 0; for (const b of BANDS) { const part = Math.max(0, Math.min(inc, b.upTo) - prev); tax += part * b.rate; prev = b.upTo; } return c2(tax); }
const marginal = (inc) => { let prev = 0; for (const b of BANDS) { if (inc <= b.upTo && inc > prev) return b.rate * 100; prev = b.upTo; } return 30; };
function oop(B, D, met, c, max) { const left = Math.max(0, D - met); let pay = B <= left ? B : left + ((B - left) * c) / 100; if (max != null) pay = Math.min(pay, max); return pay; }

const NUM = (v, tol = 1e-6) => ({ kind: "num", v, tol });
const MONEY = (v) => ({ kind: "money", v });
const CHOICE = (label) => ({ kind: "choice", label });

const SOLVE = {
  "fl.mc": (p, d, s, level) => {
    const it = BANKS[d.bank].items[d.item];
    assert.equal(p.choices[p.a.index], it[1]);
    p.choices.forEach((c, i) => { if (i !== p.a.index) assert.ok(it[2].includes(c)); });
    assert.equal(p.choices.length, Math.min([3, 3, 4, 4, 5][level - 1], 1 + it[2].length));
    return null;
  },
  "fl.classify": (p, d) => {
    const set = SETS[d.set], cat = (i) => set.items[i][1];
    if (d.mode === "one") { assert.equal(p.choices[p.a.index], set.cats[cat(d.item)]); return null; }
    if (d.mode === "all") { const want = d.items.map((i, k) => (cat(i) === d.target ? k : -1)).filter((k) => k >= 0); assert.deepEqual([...p.a.indices].sort(), want.sort()); assert.ok(want.length < d.items.length); return null; }
    const cats = d.items.map(cat), counts = {}; cats.forEach((c) => { counts[c] = (counts[c] || 0) + 1; });
    assert.equal(p.a.index, cats.findIndex((c) => counts[c] === 1)); return null;
  },
  "fl.order": (p, d) => {
    const seq = ORDERS[d.bank].items[d.item].seq;
    const placed = p.a.order.map((i) => seq.indexOf(p.choices[i]));
    assert.ok(placed.every((x, i) => x >= 0 && (i === 0 || x > placed[i - 1])));
    return null;
  },
  "fl.coins": (p, d) => {
    if (d.mode === "name") {
      if (d.ask === "name") { assert.deepEqual(p.visual.coins, [d.coin]); return CHOICE(d.coin); }
      if (d.ask === "byValue") return CHOICE(d.coin);
      return CHOICE(d.set.reduce((b, c) => (CENT[c] > CENT[b] ? c : b), d.set[0]));
    }
    if (d.mode === "value") {
      if (d.ask === "more") return CHOICE(CENT[d.a] > CENT[d.b] ? d.a : d.b);
      return NUM(CENT[d.coin]);
    }
    if (d.mode === "pennies") return NUM(d.coins.length);
    if (d.mode === "bills") { assert.deepEqual(p.visual.coins, [...d.bills, ...d.coins]); return MONEY((total(d.bills.map((b) => CENT[b])) + total(d.coins.map((c) => CENT[c]))) / 100); }
    if (d.mode === "make") {
      const tot = (g) => total(g.map((c) => CENT[c]));
      d.groups.forEach((g, i) => assert.equal(tot(g) === d.target, i === p.a.index, "only the answer makes the target"));
      return null;
    }
    assert.deepEqual(p.visual.coins, d.coins);
    return NUM(total(d.coins.map((c) => CENT[c])));
  },
  "fl.change": (p, d) => MONEY(d.paid - total(d.prices)),
  "fl.earn": (p, d) => (d.jobs ? MONEY(total(d.jobs.map(([r, h]) => r * h))) : MONEY(total(d.chores.map(([, pay, n]) => pay * n)) * d.weeks - d.spend)),
  "fl.saveGoal": (p, d) => (d.ask === "after" ? MONEY(d.have + d.save * d.weeks) : NUM(Math.ceil((d.goal - d.have) / d.save - 1e-9))),
  "fl.budget": (p, d) => {
    if (d.ask === "left") { assert.ok(total(d.vals) < d.income); return MONEY(d.income - total(d.vals)); }
    if (d.ask === "missing") { const v = d.income - d.save - total(d.vals.filter((_, i) => i !== d.miss)); assert.ok(v > 0); return MONEY(v); }
    return NUM(rnd((100 * d.vals[d.k]) / d.income));
  },
  "fl.budgetRule": (p, d) => {
    const share = { needs: 50, wants: 30, savings: 20 };
    if (d.ask === "share" && d.income !== undefined) return MONEY(c2((d.income * share[d.which]) / 100));
    if (d.ask === "diff") { assert.notEqual(d.actual, d.income / 2); return MONEY(Math.abs(d.actual - d.income / 2)); }
    if (d.ask === "yearly") return MONEY(c2((c2(d.yearly / 12) * share[d.which]) / 100));
    const avg = c2(total(d.months) / d.months.length);
    return d.ask === "avg" ? MONEY(avg) : MONEY(c2((avg * share[d.which]) / 100));
  },
  "fl.register": (p, d) => {
    let b = d.start, low = d.start;
    for (const r of d.rows) { b = c2(b + r.dep - r.pay); low = Math.min(low, b); }
    if (d.rule && low < d.rule.min) b = c2(b - d.rule.fee);
    assert.ok(b > 0, "balance stays positive");
    assert.equal(p.visual.rows.length, d.rows.length);
    return MONEY(b);
  },
  "fl.checkWords": (p, d) => CHOICE(chequeWords(d.x)),
  "fl.simple": (p, d) => {
    if (d.ask === "rate") return NUM((d.I / (d.P * d.t)) * 100, 1e-6);
    const I = c2((d.P * d.rate * d.t) / 100);
    return MONEY(d.ask === "total" ? d.P + I : I);
  },
  "fl.compound": (p, d) => {
    let b = d.P;
    for (let k = 0; k < d.n * d.t; k++) b *= 1 + d.rate / 100 / d.n; // period-by-period simulation
    const formula = d.P * (1 + d.rate / 100 / d.n) ** (d.n * d.t);
    assert.ok(close(b, formula, 1e-6), "simulation matches formula");
    return MONEY(d.ask === "A" ? c2(b) : c2(b - d.P));
  },
  "fl.apy": (p, d) => {
    if (d.n) { let g = 1; for (let k = 0; k < d.n; k++) g *= 1 + d.apr / 100 / d.n; return NUM(c2((g - 1) * 100), 0.006); }
    let g = 1; for (let k = 0; k < 12; k++) g *= 1 + d.a / 1200;
    return CHOICE((g - 1) * 100 > d.b ? "Bank A" : "Bank B");
  },
  "fl.paycheck": (p, d) => {
    if (d.pcts) return MONEY(d.gross - total(d.pcts.map((pc) => c2((d.gross * pc) / 100))) - d.flat);
    if (d.ask === "gross") return MONEY(d.rate * d.hrs);
    if (d.ask === "net") return MONEY(d.gross - total(d.deds));
    if (d.ask === "netPct") return MONEY(d.gross - c2((d.gross * d.taxPct) / 100));
    return MONEY(40 * d.rate + (d.hrs - 40) * 1.5 * d.rate);
  },
  "fl.receipt": (p, d) => { assert.deepEqual(p.visual.items, d.items); return MONEY(total(d.items.map(([, pr, q]) => c2(pr * q))) - d.coupon); },
  "fl.salesTax": (p, d) => {
    if (d.ask === "rate") return NUM((d.tax / d.base) * 100);
    if (d.ask === "receipt") { const sub = c2(total(d.items.map((i) => i[1]))); return MONEY(sub + c2((sub * d.rate) / 100)); }
    const tax = c2((d.price * d.rate) / 100);
    return MONEY(d.ask === "total" ? d.price + tax : tax);
  },
  "fl.unit": (p, d) => {
    if (d.ask === "unit") return MONEY(d.pkgs[0][1] / d.pkgs[0][0]);
    if (d.ask === "unitRound") return MONEY(c2(d.pkgs[0][1] / d.pkgs[0][0]));
    const ups = d.pkgs.map(([u, pr]) => pr / u);
    const best = ups.indexOf(Math.min(...ups));
    assert.equal(ups.filter((x) => Math.abs(x - ups[best]) < 0.005).length, 1, "clear winner");
    return CHOICE(d.labels[best]);
  },
  "fl.discount": (p, d) => {
    if (d.tipPct !== undefined) {
      const tip = c2((d.bill * d.tipPct) / 100);
      return MONEY(d.ask === "tip" ? tip : d.ask === "total" ? d.bill + tip : c2((d.bill + tip) / d.people));
    }
    if (d.ask === "disc") return MONEY(c2((d.price * d.offs[0]) / 100));
    if (d.ask === "sale") return MONEY(d.price - c2((d.price * d.offs[0]) / 100));
    if (d.ask === "coupon") return MONEY(c2(d.price * (1 - d.offs[0] / 100)) - d.coupon);
    return MONEY(c2(c2(d.price * (1 - d.offs[0] / 100)) * (1 - d.offs[1] / 100)));
  },
  "fl.card": (p, d) => {
    if (d.ask === "m") return MONEY(c2((d.bal * d.monthlyPct) / 100));
    const i = d.apr / 1200;
    if (d.ask === "one") return MONEY(c2(d.bal * i));
    if (d.ask === "buy") return MONEY(d.bal + c2(d.bal * i) + d.buy);
    if (d.ask === "two") { let b = d.bal; for (let k = 0; k < d.months; k++) b = c2(b + c2(b * i)); return MONEY(b); }
    const mp = Math.max(25, c2(d.bal * 0.03)); const after = c2(d.bal - mp); return MONEY(after + c2(after * i));
  },
  "fl.loan": (p, d) => {
    if (d.ask === "total") return MONEY(d.M * d.n);
    if (d.ask === "interest" && d.M !== undefined) return MONEY(d.M * d.n - d.P);
    if (d.ask === "withDown") return MONEY(d.down + d.M * d.n);
    if (d.ask === "compare") return MONEY(Math.abs(d.offers[0][0] * d.offers[0][1] - d.offers[1][0] * d.offers[1][1]));
    const M = c2(payBisect(d.P, d.apr, d.n));
    if (d.ask === "interest") return MONEY(M * d.n - d.P);
    assert.ok(balanceAfter(d.P, d.apr, M - 0.01, d.n) > 0 && balanceAfter(d.P, d.apr, M + 0.01, d.n) < 0, "payment (to the cent) repays the loan");
    return MONEY(M);
  },
  "fl.amort": (p, d) => {
    if (d.M !== undefined && d.ask && ["I1", "P1", "B1", "B2", "B3"].includes(d.ask)) {
      let b = d.P; const out = {};
      for (let k = 1; k <= 3; k++) { const I = c2((b * d.apr) / 1200), pr = c2(d.M - I); b = c2(b - pr); if (k === 1) { out.I1 = I; out.P1 = pr; } out["B" + k] = b; }
      return MONEY(out[d.ask]);
    }
    if (d.ask === "M") return MONEY(c2(payBisect(d.P, d.apr, d.n)));
    if (d.ask === "life") { assert.ok(close(d.M, c2(payBisect(d.P, d.apr, d.n)), 0.006)); return MONEY(d.M * d.n - d.P); }
    const i = d.apr / 1200;
    if (d.ask === "bal") return MONEY(c2(balanceAfter(d.P, d.apr, d.M, d.k)));
    if (d.ask === "yr1") { let b = d.P, I = 0; for (let k = 0; k < 12; k++) { I += b * i; b = b * (1 + i) - d.M; } return MONEY(c2(I)); }
    const b = balanceAfter(d.P, d.apr, d.M, d.k - 1);
    return MONEY(c2(d.M - b * i));
  },
  "fl.student": (p, d) => {
    if (d.ask === "M") return MONEY(c2(payBisect(d.P, d.rate, d.n)));
    const owed = total(d.loans.map(([a, y]) => a + (a * d.rate * y) / 100));
    const prin = total(d.loans.map(([a]) => a));
    return MONEY(d.ask === "int" ? c2(owed - prin) : c2(owed));
  },
  "fl.inflation": (p, d) => {
    const grow = (x, r, t) => { for (let k = 0; k < t; k++) x *= 1 + r / 100; return x; };
    if (d.ask === "approx") return NUM(d.nom - d.inf);
    if (d.ask === "exact") return NUM(c2(((1 + d.nom / 100) / (1 + d.inf / 100) - 1) * 100), 0.006);
    if (d.ask === "realValue") return MONEY(c2(grow(d.P, d.nom, d.t) / grow(1, d.inf, d.t)));
    if (d.ask === "need") return NUM(c2(((1 + d.target / 100) * (1 + d.inf / 100) - 1) * 100), 0.006);
    if (d.ask === "salary") return MONEY(c2(d.S / grow(1, d.inf, d.t)));
    if (d.ask === "power") return MONEY(c2(d.P / grow(1, d.i, d.t)));
    const f = grow(d.P, d.i, d.t);
    return MONEY(d.ask === "more" ? c2(f - d.P) : c2(f));
  },
  "fl.portfolio": (p, d) => {
    if (d.ask === "value") return MONEY(c2(total(d.parts.map(([, v, r]) => v + (v * r) / 100))));
    assert.equal(total(d.w), 100);
    return NUM(c2(total(d.w.map((w, i) => (w * d.rets[i]) / 100))), 0.006);
  },
  "fl.rule72": (p, d) => {
    if (d.ask === "years") return NUM(72 / d.rate);
    if (d.ask === "years1") return NUM(rnd(72 / d.rate, 1), 0.06);
    if (d.ask === "rate") return NUM(72 / d.yrs);
    if (d.ask === "grow") return MONEY(d.P * 2 ** d.k);
    let y = 0, x = 1; while (x * (1 + d.rate / 100) < 2) { x *= 1 + d.rate / 100; y++; }
    const exact = y + Math.log(2 / x) / Math.log(1 + d.rate / 100);
    return NUM(rnd(exact, 1), 0.06);
  },
  "fl.stock": (p, d) => {
    if (d.ask === "per") return MONEY(d.sell - d.buy);
    if (d.ask === "total") return MONEY((d.sell - d.buy) * d.sh);
    return NUM(rnd((((d.sell - d.buy) * d.sh + (d.div || 0) * d.sh) / (d.buy * d.sh)) * 100, 1), 0.06);
  },
  "fl.match": (p, d) => {
    const own = (d.S * d.c) / 100, emp = (((d.S * Math.min(d.c, d.cap)) / 100) * d.mRate) / 100;
    return MONEY(d.ask === "match" ? emp : d.ask === "total" ? own + emp : c2((own + emp) / 26));
  },
  "fl.networth": (p, d) => { const v = total(d.assets) - total(d.liabs); assert.ok(v > 0); return MONEY(v); },
  "fl.tax": (p, d) => {
    if (d.ask === "marginal") return CHOICE(`${marginal(d.inc)}%`);
    const taxable = d.ded ? d.gross - 12000 : d.gross;
    const tax = examplia(taxable);
    return d.ask === "tax" ? MONEY(tax) : NUM(rnd((tax / d.gross) * 100, 1), 0.06);
  },
  "fl.insurance": (p, d) => {
    if (d.copays) return MONEY(total(d.copays.map(([c, n]) => c * n)));
    if (d.ask === "compare") { const cost = (pl) => 12 * pl.prem + oop(d.B, pl.D, 0, pl.c, pl.oop); return MONEY(Math.abs(cost(d.plans[0]) - cost(d.plans[1]))); }
    const pay = oop(d.B, d.D, d.met, d.c, d.oop);
    return MONEY(d.ask === "year" ? 12 * d.prem + pay : pay);
  },
  "fl.rentbuy": (p, d) => {
    if (d.ask === "movein") return MONEY(2 * d.rent);
    const down = (d.price * d.dp) / 100, close_ = (d.price * d.cc) / 100;
    if (d.ask === "down") return MONEY(down);
    if (d.ask === "upfront") return MONEY(down + close_);
    if (d.ask === "monthly") return MONEY(Math.abs(c2(d.mort + d.tax / 12 + d.ins / 12) - d.rent));
    assert.ok(down + close_ > 2 * d.rent);
    return MONEY(down + close_ - 2 * d.rent);
  },
};

/* ------------------------------------------------------------ shape checks */
const TEXT_BAD = /NaN|undefined|\[object|Infinity/;
const dollarsBalanced = (s) => ((String(s).match(/(?<!\\)\$/g) || []).length % 2 === 0);
const texts = (p) => [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || []), p.unit || "", p.prompt || "", (p.a && p.a.display) || ""];
function checkShape(p, s, level) {
  const where = `${s.id} L${level}`;
  assert.ok(typeof p.q === "string" && p.q.trim(), `${where}: q`);
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every((h) => typeof h === "string" && h.trim()), `${where}: hints`);
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.trim()), `${where}: steps`);
  assert.ok(p.data && typeof p.data === "object", `${where}: data`);
  assert.ok(p.a && KINDS.has(p.a.kind), `${where}: answer kind`);
  for (const t of texts(p)) { assert.ok(!TEXT_BAD.test(t), `${where}: bad text "${t}"`); assert.ok(dollarsBalanced(t), `${where}: unbalanced $ in "${t}"`); }
  if (["choice", "multi", "order"].includes(p.a.kind)) {
    assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 6, `${where}: 2-6 choices`);
    assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate labels ${JSON.stringify(p.choices)}`);
  }
  if (p.a.kind === "choice") assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, `${where}: index`);
  if (p.a.kind === "multi") assert.ok(p.a.indices.length >= 1 && p.a.indices.every((i) => i >= 0 && i < p.choices.length));
  if (p.a.kind === "order") assert.deepEqual([...p.a.order].sort((a, b) => a - b), p.choices.map((_, i) => i));
  if (p.a.kind === "num" || p.a.kind === "money") assert.ok(Number.isFinite(p.a.value), `${where}: finite`);
  if (p.a.kind === "money") { assert.ok(close(p.a.value, c2(p.a.value), 1e-9), `${where}: money in whole cents`); assert.ok(p.a.value >= 0, `${where}: non-negative money`); }
  if (p.visual) { const t = p.visual.type; assert.ok(STD_VISUALS.has(t) || (t.startsWith("finlit-") && VISUALS[t]), `${where}: visual ${t}`); }
}

/* ------------------------------------------------------------ tests */
test("subject metadata and skill list", () => {
  assert.equal(SUBJECT.id, "finlit");
  const cats = new Set(SUBJECT.categories.map((c) => c.id));
  assert.deepEqual([...cats], ["basics", "earning", "saving", "banking", "credit", "investing", "protect", "consumer"]);
  const ids = new Set();
  for (const s of SKILLS) {
    assert.ok(s.id.startsWith("fl-"), s.id);
    assert.ok(!ids.has(s.id), "duplicate " + s.id); ids.add(s.id);
    assert.ok(GRADES.some((g) => g.id === s.grade), "grade " + s.grade);
    assert.ok(cats.has(s.category), "category " + s.category);
    assert.ok(s.gen.startsWith("fl.") && GENERATORS[s.gen], "gen " + s.gen);
  }
  for (const g of GRADES) assert.ok(SKILLS.filter((s) => s.grade === g.id).length >= 4, `grade ${g.id} has >= 4 skills`);
  for (const c of cats) assert.ok(SKILLS.some((s) => s.category === c), "category used " + c);
});

test("banks are well formed", () => {
  for (const [k, b] of Object.entries(BANKS)) {
    assert.ok(b.lesson && b.hint && b.items.length >= 6, k);
    for (const it of b.items) { assert.ok(it[2].length >= 3, k); assert.ok(!it[2].includes(it[1]), k); assert.equal(new Set(it[2]).size, it[2].length, k); }
  }
  for (const [k, st] of Object.entries(SETS)) { assert.equal(new Set(st.items.map((i) => i[0])).size, st.items.length, k); for (const it of st.items) assert.ok(st.cats[it[1]], k); }
  for (const o of Object.values(ORDERS)) for (const it of o.items) assert.equal(new Set(it.seq).size, it.seq.length);
});

test("lessons exist for every skill", () => {
  for (const s of SKILLS) {
    const g = GENERATORS[s.gen];
    const lesson = typeof g.lesson === "function" ? g.lesson(s.params) : g.lesson;
    assert.ok(typeof lesson === "string" && lesson.length > 80, `${s.id}: lesson`);
    assert.ok(!TEXT_BAD.test(lesson) && dollarsBalanced(lesson), `${s.id}: lesson text`);
  }
});

test("every skill x level x seed: shape + independent recomputation", () => {
  for (const s of SKILLS.filter((x) => !MORE_GENERATORS[x.gen])) {
    const solver = SOLVE[s.gen];
    assert.ok(solver, "solver for " + s.gen);
    for (const level of LEVELS) {
      const seen = new Set();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const p = GENERATORS[s.gen].gen(makeRng(`${s.id}:${level}:${seed}`), level, s.params);
        checkShape(p, s, level);
        seen.add(p.q + "|" + (p.choices || []).join("|") + "|" + JSON.stringify(p.visual || "") + "|" + JSON.stringify(p.data));
        const exp = solver(p, p.data, s, level);
        if (!exp) continue;
        const where = `${s.id} L${level} seed ${seed}: ${p.q.slice(0, 100)}`;
        if (exp.kind === "choice") { assert.equal(p.a.kind, "choice", where); assert.equal(p.choices[p.a.index], exp.label, where); assert.equal(p.choices.filter((c) => c === exp.label).length, 1, where); }
        else if (exp.kind === "money") { assert.equal(p.a.kind, "money", where); assert.ok(close(p.a.value, c2(exp.v), 0.0051), `${where}: got ${p.a.value}, expected ${exp.v}`); }
        else { assert.equal(p.a.kind, "num", where); assert.ok(close(p.a.value, exp.v, exp.tol), `${where}: got ${p.a.value}, expected ${exp.v}`); }
      }
      assert.ok(seen.size >= 3, `${s.id} L${level}: only ${seen.size} distinct problems`);
    }
  }
});

function levelSignature(s, level) {
  const qs = new Set(), kinds = new Set(), vals = {};
  for (let i = 0; i < 30; i++) {
    const p = GENERATORS[s.gen].gen(makeRng("sig" + i), level, s.params);
    qs.add(p.q.replace(/[\d.,]+/g, "#").slice(0, 50)); kinds.add(p.a.kind + (p.choices ? p.choices.length : ""));
    for (const [k, v] of Object.entries(p.data)) { (vals[k] = vals[k] || new Set()).add(JSON.stringify(v)); if (Array.isArray(v)) (vals[k + "#n"] = vals[k + "#n"] || new Set()).add(v.length); }
  }
  const cat = Object.entries(vals).filter(([, v]) => v.size <= 6).map(([k, v]) => k + "=" + [...v].sort().join(",")).sort();
  return [[...qs].sort().join("/"), [...kinds].sort().join(","), cat.join(";")].join("#");
}
test("difficulty changes with level", () => {
  for (const s of SKILLS.filter((x) => !["fl.mc", "fl.order"].includes(x.gen))) assert.ok(levelSignature(s, 1) !== levelSignature(s, 5), `${s.id}: level 1 and 5 look identical`);
  const avg = (id, level, f) => { const s = SKILLS.find((x) => x.id === id); let t = 0; for (let i = 0; i < 60; i++) t += f(GENERATORS[s.gen].gen(makeRng("lv" + i), level, s.params)); return t / 60; };
  assert.ok(avg("fl-1-count-coins", 5, (p) => p.visual.coins.length) > avg("fl-1-count-coins", 1, (p) => p.visual.coins.length));
  assert.ok(avg("fl-5-register", 5, (p) => p.data.rows.length) > avg("fl-5-register", 1, (p) => p.data.rows.length));
  assert.ok(avg("fl-8-scams", 5, (p) => p.choices.length) > avg("fl-8-scams", 1, (p) => p.choices.length));
});

test("determinism", () => {
  for (const s of SKILLS) for (const level of [1, 3, 5]) assert.deepEqual(GENERATORS[s.gen].gen(makeRng("det" + s.id), level, s.params), GENERATORS[s.gen].gen(makeRng("det" + s.id), level, s.params), s.id);
});

test("custom visuals render SVG/HTML strings", () => {
  const used = [];
  for (const s of SKILLS) for (const level of LEVELS) for (let i = 0; i < 10; i++) {
    const p = GENERATORS[s.gen].gen(makeRng(`v${s.id}${level}${i}`), level, s.params);
    if (p.visual && p.visual.type.startsWith("finlit-")) used.push(p.visual);
  }
  const types = new Set(used.map((v) => v.type));
  for (const t of ["finlit-check", "finlit-budget", "finlit-receipt"]) assert.ok(types.has(t), t + " is used");
  assert.ok(used.some((v) => v.type === "finlit-check" && v.mode === "cheque") && used.some((v) => v.type === "finlit-check" && v.mode === "register"));
  assert.ok(used.some((v) => v.type === "finlit-budget" && v.kind === "pie") && used.some((v) => v.type === "finlit-budget" && v.kind === "bar"));
  for (const v of used) { const out = VISUALS[v.type](v); assert.ok(typeof out === "string" && (out.startsWith("<svg") || out.startsWith("<div")), v.type); assert.ok(!/NaN|undefined|\[object/.test(out), v.type); }
  for (const [t, f] of Object.entries(VISUALS)) { assert.ok(t.startsWith("finlit-")); const out = f({}); assert.ok(out.startsWith("<svg") || out.startsWith("<div"), t); }
});

test("engine check() accepts canonical answers (if engine/check.js exists)", async () => {
  let mod;
  try { mod = await import("../engine/check.js"); } catch { return; }
  if (!mod || typeof mod.check !== "function" || typeof mod.answerToInput !== "function") return;
  for (const s of SKILLS) for (const level of [1, 3, 5]) {
    const p = GENERATORS[s.gen].gen(makeRng("chk" + s.id + level), level, s.params);
    const res = mod.check(mod.answerToInput(p.a), p.a);
    assert.ok(res && res.ok, `${s.id} L${level}: check failed for ${JSON.stringify(p.a)}`);
  }
});
