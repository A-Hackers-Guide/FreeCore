// Tests for subjects/finlit/more.js (Money & life skills, part 2). Run from the app folder:
//   node --test tests/finlit-more.test.mjs
// Every new skill x levels 1..5 x 100 seeds: answers recomputed INDEPENDENTLY from problem.data
// (own formulas, month-by-month simulations, bisection for loan payments, DP for fewest coins...).
import test from "node:test";
import assert from "node:assert/strict";
import { GENERATORS, SKILLS, MORE_BANKS, MORE_SETS, MORE_ORDERS, GLOSSARY } from "../subjects/finlit/more.js";
import { SUBJECT, SKILLS as ALL_SKILLS } from "../subjects/finlit/index.js";
import { glossaryProblems } from "../engine/vocab.js";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const SEEDS = 100;
const LEVELS = [1, 2, 3, 4, 5];
const CATS = SUBJECT.categories.map((c) => c.id);
const KINDS = new Set(["num", "money", "choice", "multi", "order", "time"]);

/* ------------------------------------------------------------ independent helpers */
const rnd = (x, dp = 0) => { const k = 10 ** dp; return Math.round(x * k + (x >= 0 ? 1e-9 : -1e-9)) / k; };
const c2 = (x) => rnd(x, 2);
const total = (a) => a.reduce((s, x) => s + x, 0);
const close = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const CENT = { penny: 1, nickel: 5, dime: 10, quarter: 25 };
const NUM = (v, tol = 1e-6) => ({ kind: "num", v, tol });
const MONEY = (v) => ({ kind: "money", v });
const CHOICE = (label) => ({ kind: "choice", label });
const TIME = (min) => ({ kind: "time", min });
// fewest pieces by dynamic programming (not greedy)
function minPieces(c, denoms) { const best = Array(c + 1).fill(Infinity); best[0] = 0; for (let v = 1; v <= c; v++) for (const d of denoms) if (d <= v && best[v - d] + 1 < best[v]) best[v] = best[v - d] + 1; return best[c]; }
// level payment by bisection on the amortised balance
function payBisect(P, apr, n) { const i = apr / 1200; let lo = 0, hi = P * 2; for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2; let b = P; for (let j = 0; j < n; j++) b = b * (1 + i) - m; if (b > 0) lo = m; else hi = m; } return (lo + hi) / 2; }
// month-by-month card/loan simulation (own implementation)
function sim(B, apr, payFn) { let bal = B, n = 0, int = 0; while (bal > 0.004 && n < 2000) { const I = c2((bal * apr) / 1200); int = c2(int + I); bal = c2(bal + I); bal = c2(bal - Math.min(payFn(bal), bal)); n++; } return { n, int }; }
const BANDS = [[12000, 0.10], [50000, 0.15], [120000, 0.25], [1e15, 0.35]];
function taxland(inc) { let t = 0, prev = 0; for (const [up, rt] of BANDS) { t += Math.max(0, Math.min(inc, up) - prev) * rt; prev = up; } return c2(t); }

const SOLVE = {
  "fl.mc2": (p, d, level) => {
    const it = MORE_BANKS[d.bank].items[d.item];
    assert.equal(p.choices[p.a.index], it[1]);
    p.choices.forEach((c, i) => { if (i !== p.a.index) assert.ok(it[2].includes(c), "distractor from item"); });
    assert.equal(p.choices.length, Math.min([3, 3, 4, 4, 5][level - 1], 1 + it[2].length));
    return null;
  },
  "fl.classify2": (p, d) => {
    const set = MORE_SETS[d.set], cat = (i) => set.items[i][1];
    if (d.mode === "one") { assert.equal(p.choices[p.a.index], set.cats[cat(d.item)]); return null; }
    if (d.mode === "all") { const want = d.items.map((i, k) => (cat(i) === d.target ? k : -1)).filter((k) => k >= 0); assert.deepEqual([...p.a.indices].sort(), want.sort()); return null; }
    const cats = d.items.map(cat), cnt = {}; cats.forEach((c) => { cnt[c] = (cnt[c] || 0) + 1; });
    assert.equal(p.a.index, cats.findIndex((c) => cnt[c] === 1)); return null;
  },
  "fl.order2": (p, d) => {
    const seq = MORE_ORDERS[d.bank].items[d.item].seq;
    const placed = p.a.order.map((i) => seq.indexOf(p.choices[i]));
    assert.ok(placed.every((x, i) => x >= 0 && (i === 0 || x > placed[i - 1])));
    return null;
  },
  "fl.vocab": (p, d) => {
    const t = GLOSSARY.find((x) => x.term === d.term);
    assert.ok(t);
    assert.equal(d.opts[p.a.index], t.term);
    return null;
  },
  "fl.priceMore": (p, d) => { const v = d.ask === "most" ? Math.max(...d.prices) : Math.min(...d.prices); assert.equal(new Set(d.prices).size, d.prices.length); return CHOICE(p.choices[d.prices.indexOf(v)]); },
  "fl.buyCount": (p, d) => { assert.equal(p.visual.groups[0].n, d.n); return NUM(d.price * d.n); },
  "fl.addPrices": (p, d) => NUM(total(d.prices)),
  "fl.enough": (p, d) => {
    const have = total(d.coins.map((c) => CENT[c]));
    assert.deepEqual(p.visual.coins, d.coins);
    if (d.ask === "yn") return CHOICE(have >= d.cost ? "Yes" : "No");
    if (d.ask === "left") { assert.ok(have > d.cost); return NUM(have - d.cost); }
    assert.ok(d.cost > have); return NUM(d.cost - have);
  },
  "fl.coinsEq": (p, d) => NUM((d.target - (d.have ? CENT[d.have[0]] * d.have[1] : 0)) / CENT[d.small]),
  "fl.schedule": (p, d) => {
    const end = d.start + total(d.durs);
    assert.ok(end < 12 * 60 && d.start >= 60, "stays within one morning");
    if (d.ask === "hours") return NUM(total(d.durs) / 60);
    if (d.ask === "mins") return NUM(total(d.durs));
    return d.ask === "start" ? TIME(d.start) : TIME(end);
  },
  "fl.priceDiff": (p, d) => (d.ask === "add" ? MONEY(d.a + d.d) : MONEY(d.a - total(d.b))),
  "fl.shareSplit": (p, d) => (d.ask === "total" ? MONEY(d.per * d.n) : MONEY((d.total - d.coupon) / d.n)),
  "fl.fewest": (p, d) => {
    if (d.paid !== undefined) assert.equal(d.cents, d.paid * 100 - d.price);
    return NUM(minPieces(d.cents, d.allowed));
  },
  "fl.multiBuy": (p, d) => {
    if (d.ask === "afford") { let n = 0; while (c2((n + 1) * d.price) <= d.budget + 1e-9) n++; return NUM(n); }
    const tot = total(d.lines.map(([pr, n]) => pr * n));
    if (d.ask === "change") { assert.ok(tot <= d.paid); return MONEY(d.paid - tot); }
    return MONEY(tot);
  },
  "fl.savingsTable": (p, d) => {
    const a = d.amounts, tot = c2(total(a));
    assert.equal(p.visual.rows.length, a.length);
    if (d.ask === "most") { const m = Math.max(...a); assert.equal(a.filter((x) => x === m).length, 1); return CHOICE(`Week ${a.indexOf(m) + 1}`); }
    if (d.ask === "range") return MONEY(Math.max(...a) - Math.min(...a));
    if (d.ask === "afterSpend") return MONEY(tot - d.spend);
    if (d.ask === "avg") { assert.ok(close(c2(tot / a.length) * a.length, tot, 1e-6), "average is exact"); return MONEY(tot / a.length); }
    return MONEY(tot);
  },
  "fl.timetable": (p, d) => {
    const T = d.trips, last = d.stops.length - 1;
    assert.equal(p.visual.rows.length, d.stops.length);
    if (d.ask === "read") return TIME(T[d.t][d.s]);
    if (d.ask === "arrive") return TIME(T[d.t][last]);
    if (d.ask === "travel") return NUM(T[0][d.j] - T[0][d.i]);
    if (d.ask === "next") return TIME(T.map((t) => t[0]).find((x) => x > d.x));
    const ok = T.filter((t) => t[last] <= d.D); return TIME(ok[ok.length - 1][0]);
  },
  "fl.profit": (p, d) => {
    const cost = total(d.costs);
    if (d.ask === "revenue") return MONEY(d.n * d.price);
    if (d.ask === "breakeven") { let k = 0; while (k * d.price < cost - 1e-9) k++; return NUM(k); }
    assert.ok(d.n * d.price > cost);
    return MONEY((d.n * d.price - cost) * d.days);
  },
  "fl.estimate": (p, d) => {
    const unit = d.tens ? 10 : 1;
    const est = total(d.prices.map((x) => { const lo = Math.floor(x / unit) * unit; return x - lo > unit / 2 ? lo + unit : lo; }));
    if (d.ask === "enough") { const ex = total(d.prices); assert.equal(est <= d.B, ex <= d.B, "estimate and exact agree"); return CHOICE(est <= d.B ? "Yes, I have enough" : "No, I need more"); }
    return MONEY(est);
  },
  "fl.recipe": (p, d) => NUM((d.q / d.S) * d.T, 1e-9),
  "fl.coupon": (p, d) => {
    if (d.ask === "off") return MONEY(d.pr - d.off);
    if (d.ask === "bogo") return MONEY(Math.ceil(d.n / 2) * d.pr);
    if (d.ask === "half") return MONEY(d.pairs * (d.pr + d.pr / 2));
    if (d.ask === "compare") return CHOICE((d.pr * d.pct) / 100 > d.off ? `the ${d.pct}%-off coupon` : p.choices.find((c) => c.includes("-off") && !c.includes("%")));
    const tot = c2(total(d.items)); return MONEY(tot >= d.min ? tot - d.off : tot);
  },
  "fl.percentSave": (p, d) => {
    if (d.ask === "earned") return MONEY(d.S / (d.p / 100));
    const s = (d.E * d.p) / 100;
    return d.ask === "left" ? MONEY(d.E - s - d.spend) : MONEY(s);
  },
  "fl.utility": (p, d) => {
    if (d.water || d.unitRate) { const use = d.water ? d.k : d.cur - d.prev; return MONEY((use * d.rate) / 100 + d.fee); }
    if (d.T !== undefined) {
      const ch = (u) => { let c = 0; for (let k = 1; k <= u; k++) c += k <= d.T ? d.a : d.b; return c / 100; };
      if (d.ask === "save") return MONEY(ch(d.u) - ch(d.u - d.cut));
      const sub = ch(d.u) + d.fee;
      return d.ask === "tax" ? MONEY(sub + c2((sub * d.tax) / 100)) : MONEY(sub);
    }
    if (d.ask === "diff") return MONEY((Math.abs(d.u - d.u2) * d.rate) / 100);
    if (d.prev !== undefined) {
      const use = d.cur - d.prev;
      if (d.ask === "use") return NUM(use);
      const sub = (use * d.rate) / 100 + (d.fee || 0);
      return d.ask === "tax" ? MONEY(sub + c2((sub * d.tax) / 100)) : MONEY(sub);
    }
    return MONEY((d.u * d.rate) / 100 + d.fee);
  },
  "fl.trip": (p, d) => {
    if (d.mpg) {
      const gal = d.miles / d.mpg;
      if (d.ask === "gal") return NUM(gal);
      if (d.ask === "fuel") return MONEY(((d.miles * d.trip) / d.mpg) * d.gas);
      const tot = gal * d.gas + d.nights * d.room + d.days * d.food;
      return d.ask === "each" ? MONEY(tot / d.ppl) : MONEY(tot);
    }
    const parts = [d.gal * d.gas, d.nights * d.room, d.days * d.food, d.ppl * d.tix].slice(0, d.n);
    return d.ask === "left" ? MONEY(d.budget - total(parts)) : MONEY(total(parts));
  },
  "fl.unitConv": (p, d) => {
    const perLarge = ([pr, q, large]) => (large ? pr / q : pr / (q / d.k));
    if (d.ask === "per") return MONEY(perLarge(d.opts[0]));
    const v = d.opts.map(perLarge);
    if (d.ask === "diff") return MONEY(Math.abs(c2(v[0]) - c2(v[1])));
    const sorted = v.slice().sort((a, b) => a - b); assert.ok(sorted[1] / sorted[0] > 1.03);
    return CHOICE(p.choices[v.indexOf(sorted[0])]);
  },
  "fl.commission": (p, d) => {
    if (d.ask === "com" || d.ask === "pay") return MONEY(d.base + (d.S * d.rate) / 100);
    if (d.ask === "compare") return CHOICE(d.base + (d.S * d.rate) / 100 > d.X ? p.choices.find((c) => c.startsWith("Plan B")) : p.choices.find((c) => c.startsWith("Plan A")));
    if (d.ask === "sales") return MONEY((d.T - d.base) / (d.rate / 100));
    return MONEY((Math.min(d.S, d.X) * d.r1 + Math.max(0, d.S - d.X) * d.r2) / 100);
  },
  "fl.planCompare": (p, d) => {
    if (d.ask === "gym") { let v = 1; while (v * d.pv <= d.Mb) v++; return NUM(v); }
    if (d.ask === "even2") { assert.ok(close(d.b1 + d.c1 * d.x, d.b2 + d.c2 * d.x)); return NUM((d.b2 - d.b1) / (d.c1 - d.c2)); }
    if (d.ask === "even") return NUM((d.F - d.b) / d.c);
    const B = d.b + d.c * d.u;
    if (d.ask === "cost") return MONEY(B);
    if (d.ask === "which") { assert.ok(!close(B, d.F)); return CHOICE(B < d.F ? "Plan B (pay per GB)" : "Plan A (unlimited)"); }
    if (d.ask === "save") return MONEY(Math.abs(d.F - B));
    if (d.ask === "year") return MONEY(12 * Math.abs(d.F - B));
    const C = d.base + Math.max(0, d.u - d.inc) * d.over, costs = [d.F, B, C];
    assert.equal(new Set(costs).size, 3);
    return CHOICE(["Plan A", "Plan B", "Plan C"][costs.indexOf(Math.min(...costs))]);
  },
  "fl.markup": (p, d) => {
    if (d.ask === "pct") return NUM(((d.R - d.C) / d.C) * 100);
    const R = c2(d.C * (1 + d.m / 100));
    if (d.ask === "mu") return MONEY(R - d.C);
    if (d.ask === "retail") return MONEY(R);
    if (d.ask === "profit") return MONEY(c2((R * (100 - d.d)) / 100) - d.C);
    return MONEY(R + c2((R * d.t) / 100));
  },
  "fl.saveMonthly": (p, d) => {
    if (d.ask === "months") { let m = 0; while (d.H + m * d.S < d.G) m++; return NUM(m); }
    const needC = Math.round((d.G - d.H) * 100); return MONEY(Math.ceil(needC / d.n) / 100);
  },
  "fl.breakEven": (p, d) => {
    const m = d.p - d.v;
    if (d.ask === "profit") return MONEY(d.q * m - d.F);
    let u = 0; while (u * m < d.F + d.T - 1e-9) u++; return NUM(u);
  },
  "fl.carCost": (p, d) => {
    const gal = d.miles / d.mpg;
    if (d.ask === "gal") return NUM(gal);
    const fuel = c2(gal * d.gas);
    if (d.ask === "fuel") return MONEY(fuel);
    const tot = fuel + d.ins + d.mnt + d.reg;
    return d.ask === "year" ? MONEY(tot) : d.ask === "month" ? MONEY(c2(tot / 12)) : MONEY(c2(tot / d.miles));
  },
  "fl.annualize": (p, d) => {
    if (d.ask === "hourly") return MONEY(d.S / (40 * 52));
    if (d.ask === "compare") return CHOICE(d.rate * 40 * 52 > d.S ? p.choices[0] : p.choices[1]);
    if (d.ask === "month") return MONEY(c2((d.rate * 40 * 52) / 12));
    return MONEY(d.rate * d.h * d.w);
  },
  "fl.recipeCost": (p, d) => {
    const cost = total(d.ings.map(([, pr, sz, , u]) => pr * (u / sz)));
    if (d.ask === "cost") return MONEY(c2(cost));
    const per = c2(cost / d.sv);
    return d.ask === "per" ? MONEY(per) : MONEY(d.T - per);
  },
  "fl.depreciation": (p, d) => {
    if (d.ask === "dep") return MONEY((d.C - d.sal) / d.life);
    if (d.ask === "valueSL") return MONEY(d.C - d.k * (d.dep ?? (d.C - d.sal) / d.life));
    let v = d.C; for (let y = 0; y < d.k; y++) v *= 1 - d.d / 100;
    if (d.ask === "valueDB") return MONEY(c2(v));
    return MONEY(Math.abs(d.C - d.k * d.dep - c2(v)));
  },
  "fl.pretax": (p, d) => {
    const ret = c2((d.G * d.p) / 100), taxable = c2(d.G - ret - d.H), tax = c2((taxable * d.t) / 100);
    if (d.ask === "taxable") return MONEY(taxable);
    if (d.ask === "tax") return MONEY(tax);
    if (d.ask === "net") return MONEY(taxable - tax);
    if (d.ask === "saved") return MONEY(c2(((d.G - d.H) * d.t) / 100) - tax);
    return MONEY(taxable - tax - c2(d.G * 0.0765));
  },
  "fl.emergency": (p, d) => {
    if (d.ask === "refill") { let m = 0; while (m * d.s < d.W) m++; return NUM(m); }
    const mo = total(d.ex);
    if (d.ask === "month") return MONEY(mo);
    if (d.ask === "target") return MONEY(mo * d.m);
    let m = 0; while (d.have + m * d.s < mo * d.m) m++; return NUM(m);
  },
  "fl.totalComp": (p, d) => {
    const match = (o) => o.S * (o.c / 100) * (o.m / 100), val = (o) => o.S + o.H + match(o) - 12 * o.com;
    if (d.ask === "match") return MONEY(match(d.A));
    if (d.ask === "value") return MONEY(d.A.S + d.A.H + match(d.A));
    if (d.ask === "net") return MONEY(val(d.A));
    if (d.ask === "which") return CHOICE(val(d.A) >= val(d.B) ? "Offer A" : "Offer B");
    return MONEY(Math.abs(val(d.A) - val(d.B)));
  },
  "fl.minPay": (p, d) => {
    const payFn = d.mode === "pct" ? (b) => Math.max(c2((b * d.pp) / 100), d.F) : () => d.M;
    const I1 = c2((d.B * d.apr) / 1200);
    if (d.ask === "I1") return MONEY(I1);
    if (d.ask === "m1") return MONEY(Math.min(payFn(d.B + I1), d.B + I1));
    if (d.ask === "b1" || d.ask === "b2" || d.ask === "b3") {
      const k = { b1: 1, b2: 2, b3: 3 }[d.ask]; let b = d.B;
      for (let j = 0; j < k; j++) { b = c2(b + c2((b * d.apr) / 1200)); b = c2(b - Math.min(payFn(b), b)); }
      return MONEY(b);
    }
    const s = sim(d.B, d.apr, payFn);
    assert.ok(s.n < 1200, "pays off");
    return d.ask === "months" ? NUM(s.n) : MONEY(s.int);
  },
  "fl.ownership": (p, d) => {
    const tot = (c) => c.P - c.resale + c.Y * (c2((c.miles / c.mpg) * c.gas) + c.ins + c.mnt);
    if (d.ask === "dep") return MONEY(d.A.P - d.A.resale);
    if (d.ask === "fuel") return MONEY((d.A.miles / d.A.mpg) * d.A.gas);
    if (d.ask === "total") return MONEY(tot(d.A));
    if (d.ask === "perYear") return MONEY(c2(tot(d.A) / d.A.Y));
    return MONEY(Math.abs(tot(d.A) - tot(d.B)));
  },
  "fl.reversePct": (p, d) => {
    if (d.ask === "orig") { const o = d.sale / (1 - d.d / 100); assert.ok(close(o, Math.round(o), 1e-6)); return MONEY(o); }
    if (d.ask === "pre") return MONEY(c2(d.tot / (1 + d.t / 100)));
    if (d.ask === "pct") return NUM(rnd((Math.abs(d.nw - d.old) / d.old) * 100, 1), 1e-9);
    return MONEY(d.fin / ((1 - d.d1 / 100) * (1 - d.d2 / 100)));
  },
  "fl.payFreq": (p, d) => {
    if (d.ask === "diff") return MONEY(c2(d.S / 24) - c2(d.S / 26));
    if (d.ask === "avgMonth") return MONEY(c2((d.X * 26) / 12));
    return MONEY(c2(d.S / d.n));
  },
  "fl.annuityFV": (p, d) => {
    const i = d.rate / (d.yearly ? 100 : 1200);
    const fv = (d.D * ((1 + i) ** d.n - 1)) / i; // closed form (generator simulates)
    return d.ask === "interest" ? MONEY(c2(fv) - d.D * d.n) : MONEY(c2(fv));
  },
  "fl.rebate": (p, d) => {
    const A = c2(d.P / d.n), B = c2(payBisect(d.P - d.R, d.a, d.n));
    if (d.ask === "payA") return MONEY(A);
    if (d.ask === "payB") return MONEY(B);
    if (d.ask === "totB") return MONEY(c2(B * d.n));
    if (d.ask === "which") return CHOICE(A * d.n < B * d.n ? "Option A (0% financing)" : "Option B (rebate + loan)");
    return MONEY(Math.abs(c2(A * d.n) - c2(B * d.n)));
  },
  "fl.refi": (p, d) => {
    if (d.P !== undefined) {
      const N = c2(payBisect(d.P, d.aNew, d.n));
      assert.ok(close(d.C, c2(payBisect(d.P, d.aOld, d.n)), 0.0051));
      if (d.ask === "N") return MONEY(N);
      let m = 0; while (m * (d.C - N) < d.K - 1e-9) m++; return NUM(m);
    }
    const s = d.C - d.N;
    if (d.ask === "save") return MONEY(s);
    if (d.ask === "be") { let m = 0; while (m * s < d.K) m++; return NUM(m); }
    return MONEY(s * d.m - d.K);
  },
  "fl.deductible": (p, d) => {
    const A = (k) => d.pA + k * d.dA, B = (k) => d.pB + k * d.dB;
    if (d.ask === "cost") return MONEY(d.pol === "A" ? A(d.k) : B(d.k));
    if (d.ask === "which") { assert.notEqual(A(d.k), B(d.k)); return CHOICE(A(d.k) < B(d.k) ? "Policy A" : "Policy B"); }
    if (d.ask === "diff") return MONEY(Math.abs(A(d.k) - B(d.k)));
    let k = 0; while (A(k) >= B(k)) k++; return NUM(k);
  },
  "fl.extraPay": (p, d) => {
    assert.ok(d.M >= payBisect(d.P, d.apr, d.n) - 1e-9 && d.M - payBisect(d.P, d.apr, d.n) < 0.0101, "payment is the formula rounded up");
    const I1 = c2((d.P * d.apr) / 1200);
    if (d.ask === "I1") return MONEY(I1);
    if (d.ask === "P1") return MONEY(d.M + d.E - I1);
    const base = sim(d.P, d.apr, () => d.M), fast = sim(d.P, d.apr, () => d.M + d.E);
    if (d.ask === "months") return NUM(fast.n);
    if (d.ask === "saved") return NUM(base.n - fast.n);
    return MONEY(base.int - fast.int);
  },
  "fl.afford": (p, d) => {
    let L = 0; const i = d.apr / 1200; for (let k = 1; k <= d.n; k++) L += d.M / (1 + i) ** k; // sum of discounted payments
    if (d.ask === "price") return MONEY(rnd(L) + d.down);
    if (d.inc && p.q.includes("gross monthly income")) assert.ok(close(d.M, (d.inc / 12) * (d.c / 100)));
    return MONEY(rnd(L));
  },
  "fl.deduction": (p, d) => {
    if (d.ask === "dedSave") return MONEY((d.D * d.m) / 100);
    if (d.ask === "credit") return MONEY(d.T - d.C);
    if (d.ask === "which") return CHOICE(p.choices.find((c) => c.includes((d.D * d.m) / 100 > d.C ? "deduction" : "credit")));
    if (d.ask === "tax") return MONEY(taxland(Math.max(0, d.I - d.D)));
    return MONEY(taxland(d.I) - taxland(Math.max(0, d.I - d.D)));
  },
  "fl.dti": (p, d) => {
    const tot = total(d.debts);
    if (d.ask === "room") return MONEY((d.inc * d.lim) / 100 - tot);
    return NUM(rnd((tot / d.inc) * 100, 1), 1e-9);
  },
  "fl.col": (p, d) => {
    if (d.ask === "eq") return MONEY(rnd((d.S / d.a) * d.b));
    if (d.ask === "which") return CHOICE(d.S / d.a > d.S2 / d.b ? p.choices[0] : p.choices[1]);
    if (d.ask === "pct") return NUM(rnd((Math.abs(d.b - d.a) / d.a) * 100, 1), 1e-9);
    return MONEY(Math.abs(d.S - rnd((d.S2 / d.b) * d.a)));
  },
  "fl.avalanche": (p, d) => {
    const key = d.method === "avalanche" ? (x) => -x.apr : (x) => x.bal;
    const want = d.debts.map((x, i) => [key(x), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    assert.deepEqual(p.a.order, want);
    assert.equal(new Set(d.debts.map(key)).size, d.debts.length);
    return null;
  },
  "fl.npv": (p, d) => {
    let v = 0; d.cf.forEach((c, t) => { v += c * (1 + d.rate / 100) ** -t; });
    if (d.ask === "decide") return CHOICE(v > 0 ? "Accept: NPV is positive" : "Reject: NPV is negative");
    if (d.ask === "npvNeg") { assert.ok(v < 0); return MONEY(c2(-v)); }
    assert.ok(v > 0); return MONEY(c2(v));
  },
  "fl.continuous": (p, d) => {
    const A = d.P * Math.E ** ((d.rate * d.t) / 100);
    if (d.ask === "A") return MONEY(A);
    if (d.ask === "I") return MONEY(A - d.P);
    if (d.ask === "diff") return MONEY(c2(A) - c2(d.P * (1 + d.rate / 100) ** d.t));
    if (d.ask === "double") return NUM(rnd(Math.log(2) / (d.rate / 100), 2), 1e-9);
    return NUM(rnd((100 * Math.log(2)) / d.T, 2), 1e-9);
  },
  "fl.sinking": (p, d) => {
    const i = d.rate / (d.yearly ? 100 : 1200);
    // bisection on the deposit: simulate the account
    let lo = 0, hi = d.FV; const end = (D) => { let b = d.L0; for (let k = 0; k < d.n; k++) b = b * (1 + i) + D; return b; };
    for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2; if (end(m) < d.FV) lo = m; else hi = m; }
    return MONEY(c2((lo + hi) / 2));
  },
  "fl.bond": (p, d) => {
    const C = (d.F * d.c) / 100;
    if (d.ask === "C") return MONEY(C);
    if (d.ask === "cy") return NUM(rnd((C / d.price) * 100, 2), 1e-9);
    let pr = 0; for (let t = d.n; t >= 1; t--) pr = (pr + C + (t === d.n ? d.F : 0)) / (1 + d.y / 100); // backward induction
    if (d.ask === "type") return CHOICE(Math.abs(pr - d.F) < 0.005 ? "At par (face value)" : pr > d.F ? "At a premium (above face value)" : "At a discount (below face value)");
    return MONEY(pr);
  },
};

/* ------------------------------------------------------------ shape checks */
const TEXT_BAD = /NaN|undefined|\[object|Infinity/;
const dollarsBalanced = (s) => ((String(s).match(/(?<!\\)\$/g) || []).length % 2 === 0);
const texts = (p) => [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || []), p.unit || "", p.prompt || ""];
function checkShape(p, s, level) {
  const where = `${s.id} L${level}`;
  assert.ok(typeof p.q === "string" && p.q.trim(), `${where}: q`);
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every((h) => typeof h === "string" && h.trim()), `${where}: hints`);
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.trim()), `${where}: steps`);
  assert.ok(p.data && typeof p.data === "object", `${where}: data`);
  assert.ok(p.a && KINDS.has(p.a.kind), `${where}: answer kind ${p.a && p.a.kind}`);
  for (const t of texts(p)) { assert.ok(!TEXT_BAD.test(t), `${where}: bad text "${t}"`); assert.ok(dollarsBalanced(t), `${where}: unbalanced $ in "${t}"`); }
  if (["choice", "multi", "order"].includes(p.a.kind)) {
    assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 6, `${where}: 2-6 choices`);
    assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate choices ${JSON.stringify(p.choices)}`);
  }
  if (p.a.kind === "choice") assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, `${where}: index`);
  if (p.a.kind === "order") assert.deepEqual([...p.a.order].sort((a, b) => a - b), p.choices.map((_, i) => i));
  if (p.a.kind === "num" || p.a.kind === "money") assert.ok(Number.isFinite(p.a.value), `${where}: finite`);
  if (p.a.kind === "money") { assert.ok(close(p.a.value, c2(p.a.value), 1e-9), `${where}: whole cents`); assert.ok(p.a.value >= 0, `${where}: non-negative money ${p.a.value}`); }
  if (p.a.kind === "num") assert.ok(p.a.value >= 0, `${where}: non-negative`);
  if (p.a.kind === "time") assert.ok(p.a.h >= 1 && p.a.h <= 12 && p.a.m >= 0 && p.a.m < 60, `${where}: time`);
}
const toMin = (a) => (a.h % 12) * 60 + a.m;

/* ------------------------------------------------------------ tests */
test("new skills: metadata, at least 8 per grade, ids unique", () => {
  const ids = new Set(ALL_SKILLS.map((s) => s.id));
  assert.equal(ids.size, ALL_SKILLS.length, "skill ids unique across finlit");
  for (const s of SKILLS) {
    assert.match(s.id, /^fl-/);
    assert.ok(GRADES.some((g) => g.id === s.grade), s.id);
    assert.ok(CATS.includes(s.category), s.id + " category");
    assert.ok(GENERATORS[s.gen], s.id + " gen");
  }
  for (const g of GRADES) {
    const mine = SKILLS.filter((s) => s.grade === g.id);
    assert.ok(mine.length >= 8, `grade ${g.id}: ${mine.length} new skills`);
    assert.ok(mine.filter((s) => s.gen === "fl.vocab").length <= 1, `grade ${g.id}: at most one vocab skill`);
    assert.ok(ALL_SKILLS.filter((s) => s.grade === g.id).length >= 13, `grade ${g.id} has >= 13 skills`);
  }
  for (const s of SKILLS) assert.ok(SOLVE[s.gen], "solver for " + s.gen);
});

test("glossary is well formed (>= 120 terms, every grade)", () => {
  assert.deepEqual(glossaryProblems(GLOSSARY, CATS), []);
  assert.ok(GLOSSARY.length >= 120, "terms " + GLOSSARY.length);
  for (const g of GRADES) assert.ok(GLOSSARY.filter((t) => t.grade === g.id).length >= 3, "glossary grade " + g.id);
});

test("banks, sets and orders are well formed", () => {
  for (const [k, b] of Object.entries(MORE_BANKS)) {
    assert.ok(b.lesson.length > 80 && b.hint && b.items.length >= 10, k);
    for (const it of b.items) {
      assert.ok(it[0] && it[1] && it[3], k + " item fields");
      assert.ok(it[2].length >= 3, k + " >= 3 distractors");
      assert.ok(!it[2].includes(it[1]), k + " answer not a distractor");
      assert.equal(new Set(it[2]).size, it[2].length, k + " unique distractors");
      for (const t of [it[0], it[1], ...it[2], it[3]]) assert.ok(dollarsBalanced(t) && !TEXT_BAD.test(t), k + ": " + t);
    }
  }
  for (const [k, st] of Object.entries(MORE_SETS)) {
    assert.equal(new Set(st.items.map((i) => i[0])).size, st.items.length, k);
    for (const c of Object.keys(st.cats)) assert.ok(st.items.filter((i) => i[1] === c).length >= 3, k + " " + c);
    for (const it of st.items) assert.ok(st.cats[it[1]], k);
  }
  for (const [k, o] of Object.entries(MORE_ORDERS)) for (const it of o.items) { assert.equal(new Set(it.seq).size, it.seq.length, k); assert.ok(it.seq.length >= 4, k); }
  const used = new Set(SKILLS.filter((s) => s.gen === "fl.mc2" || s.gen === "fl.order2" || s.gen === "fl.classify2").map((s) => s.params.bank || s.params.set));
  for (const k of [...Object.keys(MORE_BANKS), ...Object.keys(MORE_SETS), ...Object.keys(MORE_ORDERS)]) assert.ok(used.has(k), "bank used by a skill: " + k);
});

test("lessons exist for every new skill", () => {
  for (const s of SKILLS) {
    const g = GENERATORS[s.gen];
    const lesson = typeof g.lesson === "function" ? g.lesson(s.params) : g.lesson;
    assert.ok(typeof lesson === "string" && lesson.length > 80, `${s.id}: lesson`);
    assert.ok(!TEXT_BAD.test(lesson) && dollarsBalanced(lesson), `${s.id}: lesson text`);
  }
});

test("every new skill x level x seed: shape + independent recomputation", () => {
  for (const s of SKILLS) {
    const solver = SOLVE[s.gen];
    for (const level of LEVELS) {
      const seen = new Set();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const p = GENERATORS[s.gen].gen(makeRng(`${s.id}:${level}:${seed}`), level, s.params);
        checkShape(p, s, level);
        seen.add(p.q + "|" + (p.choices || []).join("|") + JSON.stringify(p.data));
        const exp = solver(p, p.data, level);
        if (!exp) continue;
        const where = `${s.id} L${level} seed ${seed}: ${p.q.slice(0, 120)}`;
        if (exp.kind === "choice") { assert.equal(p.a.kind, "choice", where); assert.equal(p.choices[p.a.index], exp.label, where); assert.equal(p.choices.filter((c) => c === exp.label).length, 1, where); }
        else if (exp.kind === "money") { assert.equal(p.a.kind, "money", where); assert.ok(close(p.a.value, c2(exp.v), 0.0051), `${where}: got ${p.a.value}, expected ${exp.v}`); }
        else if (exp.kind === "time") { assert.equal(p.a.kind, "time", where); assert.equal(toMin(p.a), exp.min % 720, where); }
        else { assert.equal(p.a.kind, "num", where); assert.ok(close(p.a.value, exp.v, exp.tol), `${where}: got ${p.a.value}, expected ${exp.v}`); }
      }
      assert.ok(seen.size >= 3, `${s.id} L${level}: only ${seen.size} distinct problems`);
    }
  }
});

test("difficulty changes with level", () => {
  const sig = (s, level) => { const out = []; for (let i = 0; i < 25; i++) { const p = GENERATORS[s.gen].gen(makeRng("sig" + i), level, s.params); out.push(p.q.replace(/[\d.,]+/g, "#") + "|" + p.a.kind + (p.choices ? p.choices.length : "") + "|" + Object.keys(p.data).sort().join()); } return [...new Set(out)].sort().join("/"); };
  for (const s of SKILLS.filter((x) => !["fl.mc2", "fl.order2"].includes(x.gen))) assert.notEqual(sig(s, 1), sig(s, 5), `${s.id}: level 1 and 5 look identical`);
  const avg = (id, level, f) => { const s = SKILLS.find((x) => x.id === id); let t = 0; for (let i = 0; i < 60; i++) t += f(GENERATORS[s.gen].gen(makeRng("lv" + i), level, s.params)); return t / 60; };
  assert.ok(avg("fl-1-add-prices", 5, (p) => p.a.value) > avg("fl-1-add-prices", 1, (p) => p.a.value));
  assert.ok(avg("fl-pk-costs-more", 5, (p) => p.choices.length) > avg("fl-pk-costs-more", 1, (p) => p.choices.length));
  assert.ok(avg("fl-12-debt-payoff-order", 5, (p) => p.choices.length) > avg("fl-12-debt-payoff-order", 1, (p) => p.choices.length));
  assert.ok(avg("fl-9-investing-concepts", 5, (p) => p.choices.length) > avg("fl-9-investing-concepts", 1, (p) => p.choices.length));
});

test("determinism and engine check() accepts canonical answers", async () => {
  for (const s of SKILLS) for (const level of [1, 3, 5]) assert.deepEqual(GENERATORS[s.gen].gen(makeRng("det" + s.id), level, s.params), GENERATORS[s.gen].gen(makeRng("det" + s.id), level, s.params), s.id);
  let mod; try { mod = await import("../engine/check.js"); } catch { return; }
  if (!mod || typeof mod.check !== "function" || typeof mod.answerToInput !== "function") return;
  for (const s of SKILLS) for (const level of LEVELS) for (let k = 0; k < 4; k++) {
    const p = GENERATORS[s.gen].gen(makeRng("chk" + s.id + level + k), level, s.params);
    const res = mod.check(mod.answerToInput(p.a), p.a);
    assert.ok(res && res.ok, `${s.id} L${level}: check failed for ${JSON.stringify(p.a)}`);
  }
});
