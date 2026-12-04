// Tests for gen/elem.js (grades 3-5). Run: node --test "tests/*.test.mjs"
// Every skill x levels 1..5 x SEEDS seeds: the answer is recomputed independently
// from problem.data (own arithmetic, no imports from engine/num.js) and compared.
import test from "node:test";
import assert from "node:assert/strict";
import { GENERATORS, SKILLS } from "../gen/elem.js";
import { makeRng } from "../engine/rng.js";
import { GRADES, SUBJECTS } from "../engine/contract.js";

let check = null, answerToInput = null;
try { ({ check, answerToInput } = await import("../engine/check.js")); } catch { /* check.js not written yet */ }

const SEEDS = 200;
const ANSWER_KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix"]);
const VISUALS = new Set(["objects", "tenframe", "dice", "fingers", "clock", "coins", "base10", "numberline", "fracbar", "fraccircle", "array", "areamodel", "grid", "shape", "shapes", "polygon", "rect", "circle", "solid", "angle", "lines", "righttri", "plane", "bars", "pictograph", "lineplot", "linegraph", "histogram", "boxplot", "scatter", "pie", "table", "tally", "spinner", "venn", "pattern", "ruler", "scale", "thermometer", "cup", "tree", "graph", "unitcircle", "vectors", "transform"]);

/* ----------------------------------------------------- independent maths */
const G = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
const Rd = (n, d) => { if (d < 0) { n = -n; d = -d; } const g = G(n, d) || 1; return [n / g, d / g]; };
const Fadd = (a, b) => Rd(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
const Fsub = (a, b) => Rd(a[0] * b[1] - b[0] * a[1], a[1] * b[1]);
const Fmul = (a, b) => Rd(a[0] * b[0], a[1] * b[1]);
const Fdiv = (a, b) => Rd(a[0] * b[1], a[1] * b[0]);
const prime = (n) => { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
const decR = (s) => { s = String(s).replace(/,/g, ""); const [i, f = ""] = s.split("."); return Rd(Number(i + f), 10 ** f.length); };
const close = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
const strip = (s) => String(s).replace(/\$/g, "").trim();
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// Assertions on the answer object.
function eqNum(p, v, ctx) {
  assert.equal(p.a.kind, "num", ctx + " kind");
  assert.ok(close(p.a.value, v), `${ctx}: expected ${v}, got ${p.a.value}`);
}
function eqFrac(p, f, ctx, ans = p.a) { // f = [n, d]
  const [n, d] = Rd(f[0], f[1]);
  if (ans.kind === "num") { assert.equal(d, 1, `${ctx}: num answer for non-integer ${n}/${d}`); assert.ok(close(ans.value, n), `${ctx}: ${ans.value} vs ${n}`); return; }
  assert.equal(ans.kind, "frac", ctx + " kind");
  assert.ok(Number.isInteger(ans.n) && Number.isInteger(ans.d) && ans.d > 0, ctx + " frac ints");
  assert.equal(ans.n * d, n * ans.d, `${ctx}: expected ${n}/${d}, got ${ans.n}/${ans.d}`);
  if (ans.simplest !== false) assert.equal(G(ans.n, ans.d), 1, `${ctx}: not in lowest terms ${ans.n}/${ans.d}`);
}
function eqChoice(p, label, ctx) {
  assert.equal(p.a.kind, "choice", ctx + " kind");
  assert.equal(strip(p.choices[p.a.index]), strip(label), `${ctx}: chose ${p.choices[p.a.index]}, expected ${label}`);
}
const eqCmp = (p, sym, ctx) => { assert.equal(p.a.kind, "compare"); assert.equal(p.a.value, sym, ctx); };
const sgn = (x) => (x < 0 ? "<" : x > 0 ? ">" : "=");

// Parse an expanded-form option ("300,000 + 40,000 + 5" or "4 \times 10 + 3 \times \frac{1}{100}") to a rational.
function expandedVal(tex) {
  return strip(tex).split(" + ").reduce((acc, term) => {
    const mm = term.match(/^(\d+) \\times (?:\\frac\{1\}\{([\d,]+)\}|([\d,]+))$/);
    if (mm) return Fadd(acc, mm[2] ? Rd(Number(mm[1]), Number(mm[2].replace(/,/g, ""))) : [Number(mm[1]) * Number(mm[3].replace(/,/g, "")), 1]);
    return Fadd(acc, [Number(term.replace(/,/g, "")), 1]);
  }, [0, 1]);
}
const texToJs = (tex) => strip(tex).replace(/\\times/g, "*").replace(/\\div/g, "/").replace(/\[/g, "(").replace(/\]/g, ")");
const evalJs = (js) => Function(`"use strict"; return (${js});`)();

const UNIT_F = { "km>m": 1000, "m>cm": 100, "cm>mm": 10, "kg>g": 1000, "L>mL": 1000, "m>mm": 1000, "km>cm": 100000, "ft>in": 12, "yd>ft": 3, "yd>in": 36, "lb>oz": 16, "gal>qt": 4, "qt>pt": 2, "pt>c": 2, "gal>pt": 8, "hr>min": 60, "min>s": 60, "day>hr": 24, "week>day": 7 };
const SYM = { square: 4, rectangle: 2, "isosceles triangle": 1, "equilateral triangle": 3, "scalene triangle": 0, rhombus: 2, parallelogram: 0, kite: 1, "isosceles trapezoid": 1, "regular pentagon": 5, "regular hexagon": 6, "regular octagon": 8 };
const IS_A = { square: ["rectangle", "rhombus", "parallelogram", "quadrilateral"], rectangle: ["parallelogram", "quadrilateral"], rhombus: ["parallelogram", "quadrilateral"], parallelogram: ["quadrilateral"], quadrilateral: [] };

/* ------------------------------------------------------- verifiers */
const V = {
  "el.multFact"(p, d) { assert.equal(d.prod, d.f * d.o); eqNum(p, d.missing ? d.o : d.f * d.o, "mult"); if (d.missing) assert.notEqual(d.f, 0); },
  "el.divFact"(p, d) {
    assert.equal(d.dividend, d.divisor * d.quotient); assert.ok(d.divisor > 0 && d.quotient > 0);
    eqNum(p, { quotient: d.dividend / d.divisor, dividend: d.divisor * d.quotient, divisor: d.dividend / d.quotient }[d.form], "div");
  },
  "el.properties"(p, d) {
    if (d.type === "name") return eqChoice(p, { comm: "Commutative", assoc: "Associative", dist: "Distributive", ident: "Identity", zero: "Zero" }[d.kind], "prop");
    const x = p.a.value;
    if (d.type === "comm") assert.equal(d.a * d.b, d.b * x);
    else if (d.type === "assoc") assert.equal((d.a * d.b) * d.c, d.a * (x * d.c));
    else if (d.type === "dist") assert.equal(d.a * (d.b + d.c), d.a * d.b + d.a * x);
    else if (d.type === "ident") assert.equal(x * 1, d.n);
    else if (d.type === "zero") assert.equal(d.n * 0, x);
    else assert.fail("type " + d.type);
  },
  "el.multDivWord"(p, d) { assert.equal(d.total, d.groups * d.size); eqNum(p, { total: d.groups * d.size, size: d.total / d.groups, groups: d.total / d.size }[d.ask], "word"); },
  "el.unknownNum"(p, d) {
    const x = p.a.value;
    const ok = { m1: d.a * x === d.c, m2: x * d.a === d.c, d1: x !== 0 && d.c % x === 0 && d.c / x === d.a, d2: x % d.a === 0 && x / d.a === d.c, eq: d.a * x === d.b * d.c }[d.form];
    assert.ok(ok, "unknown " + JSON.stringify(d) + " x=" + x);
  },
  "el.multTens"(p, d) { assert.equal(d.b % 10, 0); eqNum(p, d.a * d.b, "tens"); },
  "el.addSub"(p, d, s) {
    const v = d.op === "add" ? d.nums.reduce((a, b) => a + b, 0) : d.nums[0] - d.nums[1];
    assert.ok(v >= 0); eqNum(p, v, "addsub");
    if (s.params.max === 1000) assert.ok(d.nums.every((x) => x < 1000) && (d.op === "sub" || v <= 1000), "within 1000");
  },
  "el.round"(p, d) {
    if (d.thou !== undefined) { const k = 10 ** (3 - d.dp); eqNum(p, (Math.floor((d.thou + k / 2) / k) * k) / 1000, "rdec"); return; }
    eqNum(p, Math.floor((d.n + d.place / 2) / d.place) * d.place, "round");
  },
  "el.estimate"(p, d) {
    const rd = (x) => Math.floor((x + d.place / 2) / d.place) * d.place;
    const [a, b] = d.nums;
    eqNum(p, d.op === "mul" ? rd(a) * b : d.op === "add" ? rd(a) + rd(b) : rd(a) - rd(b), "est");
    assert.ok(p.a.value >= 0);
  },
  "el.multiStep"(p, d) {
    const v = {
      buyLeft: () => d.start - d.qty * d.price, groupsPlus: () => d.gr * d.each + d.extra,
      shareAfter: () => (d.total - d.eaten) / d.people, twoGroups: () => d.a1 * d.b1 + d.a2 * d.b2,
      saveWeeks: () => (d.goal - d.have) / d.per, boxesLeft: () => d.boxes * d.per - d.sold,
    }[d.t]();
    assert.ok(Number.isInteger(v) && v >= 0, "multistep integer"); eqNum(p, v, "multistep");
  },
  "el.ioTable"(p, d) {
    for (const [x, y] of d.rows) assert.ok(close(y, (x * d.mul) / d.div + d.add) && Number.isInteger(y) && y >= 0, "row " + x);
    const [x, y] = d.rows[d.ask];
    eqNum(p, d.back ? (y - d.add) * d.div / d.mul : (x * d.mul) / d.div + d.add, "io");
    assert.equal(p.visual.rows[d.ask][d.back ? 0 : 1], "?");
  },
  "el.sequence"(p, d) {
    const t = d.terms.slice(0, 5);
    const df = t.slice(1).map((x, i) => x - t[i]);
    let next;
    if (df.every((x) => x === df[0])) next = t[4] + df[0];
    else if (t.slice(1).every((x, i) => x === t[i] * (t[1] / t[0]))) next = t[4] * (t[1] / t[0]);
    else { const d2 = df.slice(1).map((x, i) => x - df[i]); assert.ok(d2.every((x) => x === d2[0]), "pattern"); next = t[4] + df[3] + d2[0]; }
    eqNum(p, next, "seq");
  },
  "el.placeValue"(p, d) {
    const s = d.s.replace(/,/g, "");
    const [ip, fp = ""] = s.split(".");
    const digit = Number(d.e >= 0 ? ip[ip.length - 1 - d.e] : fp[-d.e - 1]);
    if (d.ask === "digit") return eqNum(p, digit, "pv digit");
    assert.equal((ip + fp).split("").filter((c) => Number(c) === digit).length, 1, "digit must be unique: " + d.s);
    const [n, den] = d.e >= 0 ? [digit * 10 ** d.e, 1] : [digit, 10 ** -d.e];
    eqNum(p, n / den, "pv value");
  },
  "el.expandedForm"(p, d) {
    const val = d.terms.reduce((a, [dg, e]) => Fadd(a, e >= 0 ? [dg * 10 ** e, 1] : Rd(dg, 10 ** -e)), [0, 1]);
    if (d.mode !== "choice") return eqNum(p, val[0] / val[1], "std form");
    const vals = p.choices.map(expandedVal);
    const good = vals.map((v) => v[0] === val[0] && v[1] === val[1]);
    assert.equal(good.filter(Boolean).length, 1, "exactly one expanded option equals the number: " + JSON.stringify(p.choices));
    assert.ok(good[p.a.index], "chosen expanded form");
  },
  "el.compare"(p, d) { const a = decR(d.as), b = decR(d.bs); eqCmp(p, sgn(a[0] * b[1] - b[0] * a[1]), "cmp"); },
  "el.order"(p, d) {
    const vals = d.kind === "frac" ? d.items.map(([n, den]) => Rd(n, den)) : d.items.map(decR);
    const sorted = vals.slice().sort((x, y) => (x[0] * y[1] - y[0] * x[1]) * (d.desc ? -1 : 1));
    for (let i = 1; i < sorted.length; i++) assert.notEqual(sorted[i][0] * sorted[i - 1][1], sorted[i - 1][0] * sorted[i][1], "distinct items");
    assert.equal(p.a.kind, "list"); assert.equal(p.a.items.length, sorted.length);
    p.a.items.forEach((it, i) => (d.kind === "frac" ? eqFrac(p, sorted[i], "order", it) : assert.ok(close(it.value, sorted[i][0] / sorted[i][1]), "order dec")));
  },
  "el.multiDigit"(p, d, s) {
    eqNum(p, d.x * d.y, "mult");
    const ad = Array.isArray(s.params.a) ? s.params.a : [s.params.a];
    assert.ok(ad.includes(String(d.x).length), "digits a"); assert.equal(String(d.y).length, s.params.b, "digits b");
  },
  "el.longDiv"(p, d, s) {
    const q = Math.floor(d.dividend / d.divisor), r = d.dividend % d.divisor;
    if (s.params.rem) {
      assert.ok(r > 0 && r < d.divisor, "remainder in range");
      assert.equal(p.a.kind, "list"); eqNum({ a: p.a.items[0] }, q, "q"); eqNum({ a: p.a.items[1] }, r, "r");
      assert.equal(p.a.items[0].value * d.divisor + p.a.items[1].value, d.dividend);
      assert.ok(p.a.display.endsWith(`R ${r}`)); assert.equal(p.prompt, "quotient, remainder");
    } else { assert.equal(r, 0, "exact"); eqNum(p, q, "q"); }
    const dd = s.params.dd; assert.ok(dd.includes(String(d.dividend).length), "dividend digits");
    if (s.params.ds === 2) assert.equal(String(d.divisor).length, 2); else assert.equal(String(d.divisor).length, 1);
  },
  "el.interpretRem"(p, d) {
    const q = Math.floor(d.total / d.size), r = d.total % d.size;
    assert.ok(r > 0); eqNum(p, { up: q + 1, down: q, rem: r }[d.ask], "irem");
  },
  "el.multCompare"(p, d) { eqNum(p, { big: d.small * d.k, small: d.small, k: d.k }[d.ask], "mcmp"); },
  "el.factors"(p, d) {
    if (d.mode === "multiple") {
      const good = d.options.map((x) => x % d.k === 0);
      assert.equal(good.filter(Boolean).length, 1); assert.ok(good[p.a.index]); return;
    }
    const f = []; for (let i = 1; i <= d.n; i++) if (d.n % i === 0) f.push(i);
    assert.equal(p.a.kind, "set"); assert.deepEqual(p.a.items.map((x) => x.value).sort((a, b) => a - b), f);
  },
  "el.primeComposite"(p, d) {
    if (d.mode === "classify") return eqChoice(p, d.n < 2 ? "Neither" : prime(d.n) ? "Prime" : "Composite", "pc");
    const want = d.mode === "whichPrime";
    const good = d.options.map((x) => prime(x) === want);
    assert.equal(good.filter(Boolean).length, 1, "one correct option " + d.options); assert.ok(good[p.a.index]);
  },
  "el.orderOps"(p, d, s) {
    eqNum(p, evalJs(d.expr.replace(/\[/g, "(").replace(/\]/g, ")")), "ops");
    assert.equal(/[([]/.test(d.expr), !!s.params.brackets, "brackets presence");
    assert.ok(Number.isInteger(p.a.value) && p.a.value >= 0);
    assert.equal(evalJs(texToJs(p.q.split("\n\n")[1])), p.a.value, "q matches data");
  },
  "el.numExpr"(p, d) {
    if (d.mode === "times") return eqNum(p, d.k, "times");
    const v = evalJs(d.js);
    if (d.mode === "choose") {
      assert.ok(close(evalJs(texToJs(p.choices[p.a.index])), v), "chosen expression value");
      return;
    }
    eqNum(p, v, "expr");
  },
  "el.fracIdentify"(p, d) { assert.ok(d.n >= 1 && d.n < d.d); if (d.mode === "units") eqNum(p, d.n, "units"); else eqFrac(p, [d.n, d.d], "ident"); },
  "el.fracNumberLine"(p, d) {
    assert.ok(d.n > 0 && d.n < d.d * d.max && d.n % d.d !== 0); eqFrac(p, [d.n, d.d], "nl");
    assert.ok(close(p.visual.points[0].x, d.n / d.d));
  },
  "el.fracEquiv"(p, d) {
    assert.equal(d.ln * d.rd, d.ld * d.rn, "equivalent");
    eqNum(p, d[d.blank], "equiv");
  },
  "el.fracCompare"(p, d) { eqCmp(p, sgn(d.a[0] * d.b[1] - d.b[0] * d.a[1]), "fcmp"); },
  "el.fracAddSub"(p, d, s) {
    const v = d.op === "add" ? Fadd(d.a, d.b) : Fsub(d.a, d.b);
    assert.ok(v[0] > 0, "positive"); eqFrac(p, v, "addsub");
    if (s.params.like) assert.equal(d.a[1], d.b[1]); else assert.notEqual(d.a[1], d.b[1]);
    if (!s.params.like && p.a.kind === "frac") assert.notEqual(p.a.simplest, false);
  },
  "el.mixedImproper"(p, d) {
    assert.ok(d.n > 0 && d.n < d.d);
    if (d.dir === "toImproper") return eqNum(p, d.w * d.d + d.n, "imp");
    eqFrac(p, [d.w * d.d + d.n, d.d], "mixed"); assert.equal(p.a.mixedOnly, true);
  },
  "el.mixedAddSub"(p, d) {
    const A = [d.a[0] * d.a[2] + d.a[1], d.a[2]], B = [d.b[0] * d.b[2] + d.b[1], d.b[2]];
    const v = d.op === "add" ? Fadd(A, B) : Fsub(A, B);
    assert.ok(v[0] > 0); eqFrac(p, v, "mixedaddsub");
  },
  "el.fracMult"(p, d) { eqFrac(p, Fmul(d.a, d.b), "fmul"); },
  "el.fracDiv"(p, d) {
    if (d.mode === "unitByWhole") eqFrac(p, Fdiv([1, d.d], [d.w, 1]), "u/w");
    else eqNum(p, Fdiv([d.w, 1], [1, d.d])[0], "w/u");
  },
  "el.simplify"(p, d) { assert.ok(G(d.n, d.d) > 1, "needs simplifying"); eqFrac(p, [d.n, d.d], "simp"); assert.notEqual(p.a.simplest, false); },
  "el.fracWord"(p, d, s) {
    const op = { addLike: Fadd, addUnlike: Fadd, mixedAdd: Fadd, subLike: Fsub, subUnlike: Fsub, mulWhole: Fmul, ofWhole: Fmul, ofFrac: Fmul, divShare: Fdiv, wholeDiv: Fdiv }[d.t];
    const v = op(d.a, d.b); assert.ok(v[0] > 0); eqFrac(p, v, "fword " + d.t);
    if (s.params.grade === 5 && p.a.kind === "frac") assert.notEqual(p.a.simplest, false);
  },
  "el.decFrac"(p, d) {
    if (d.mode === "tenToHund") return eqNum(p, d.n * 10, "t2h");
    if (d.mode.startsWith("toFrac") || d.mode === "decToSimplest") {
      eqFrac(p, decR(d.s), "d2f"); assert.equal(p.a.decimal, false);
      const v = Fadd([d.w, 1], [d.n, d.d]); const sv = decR(d.s); assert.equal(v[0] * sv[1], sv[0] * v[1], "s matches n/d");
      return;
    }
    const v = Fadd([d.w, 1], [d.n, d.d]); eqNum(p, v[0] / v[1], "f2d");
    let den = v[1]; while (den % 2 === 0) den /= 2; while (den % 5 === 0) den /= 5; assert.equal(den, 1, "terminating");
  },
  "el.decArith"(p, d) {
    const a = decR(d.a), b = decR(d.b);
    const v = { add: Fadd, sub: Fsub, mul: Fmul, div: Fdiv }[d.op](a, b);
    assert.ok(v[0] >= 0); eqNum(p, v[0] / v[1], "dec " + d.op);
    if (d.op === "div") { let den = v[1]; while (den % 2 === 0) den /= 2; while (den % 5 === 0) den /= 5; assert.equal(den, 1, "exact quotient"); }
  },
  "el.powersOf10"(p, d) {
    if (d.missing) return eqNum(p, d.k, "exp");
    const x = decR(d.x); const v = d.op === "mul" ? Fmul(x, [10 ** d.k, 1]) : Fdiv(x, [10 ** d.k, 1]);
    eqNum(p, v[0] / v[1], "p10");
  },
  "el.area"(p, d) {
    if (d.mode === "count") { const set = new Set(d.shaded.map(([r, c]) => r + "," + c)); assert.equal(set.size, d.shaded.length, "unique cells"); assert.ok(d.shaded.every(([r, c]) => r >= 0 && r < d.rows && c >= 0 && c < d.cols)); return eqNum(p, set.size, "count"); }
    if (d.mode === "missing") return eqNum(p, d.area / (d.ask === "w" ? d.h : d.w), "missing side");
    eqNum(p, d.w * d.h, "area");
  },
  "el.perimeter"(p, d) {
    const P = d.sides.reduce((a, b) => a + b, 0);
    if (d.missing === null) return eqNum(p, P, "perim");
    assert.equal(d.P, P);
    if (d.rect) eqNum(p, (d.P - 2 * d.sides[1 - d.missing]) / 2, "rect side");
    else eqNum(p, d.P - d.sides.reduce((a, b, i) => a + (i === d.missing ? 0 : b), 0), "side");
  },
  "el.compositeArea"(p, d) {
    assert.ok(d.w < d.W && d.h < d.H);
    eqNum(p, d.ask === "area" ? d.W * d.H - d.w * d.h : 2 * (d.W + d.H), "composite");
  },
  "el.elapsedTime"(p, d) {
    const t = ((d.sh % 12) * 60 + d.sm + d.dur) % 720;
    const h = Math.floor(t / 60) || 12, mm = t % 60;
    if (d.ask === "end") { assert.equal(p.a.kind, "time"); assert.equal(p.a.h, h); assert.equal(p.a.m, mm); }
    else { assert.equal(d.eh, h); assert.equal(d.em, mm); eqNum(p, d.dur, "dur"); assert.ok(d.dur < 720); }
  },
  "el.clockRead"(p, d) { assert.equal(p.a.kind, "time"); assert.equal(p.a.h, d.h); assert.equal(p.a.m, d.m); assert.equal(p.visual.h, d.h); assert.equal(p.visual.m, d.m); },
  "el.measureWord"(p, d) {
    const v = { add: d.a + d.b, sub: d.a - d.b, mul: d.a * d.b, div: d.a / d.b }[d.op];
    assert.ok(Number.isInteger(v) && v > 0); eqNum(p, v, "measure");
  },
  "el.convert"(p, d) {
    const f = UNIT_F[`${d.from}>${d.to}`]; assert.ok(f, "known units");
    const v = d.dir === "down" ? Fadd(Fmul(decR(d.v), [f, 1]), [d.extra, 1]) : Fdiv(decR(d.v), [f, 1]);
    eqNum(p, v[0] / v[1], "convert");
    let den = v[1]; while (den % 2 === 0) den /= 2; while (den % 5 === 0) den /= 5; assert.equal(den, 1, "terminating");
    if (d.extra) assert.ok(d.extra < f);
  },
  "el.money"(p, d) {
    const tot = d.items.reduce((a, [q, c]) => a + q * c, 0);
    if (d.paid != null) assert.ok(d.paid > tot);
    assert.equal(p.a.kind, "money");
    assert.ok(close(p.a.value, (d.paid != null ? d.paid - tot : tot) / 100), "money");
  },
  "el.angle"(p, d, s) {
    if (s.params.mode === "measure") return eqNum(p, d.deg, "measure");
    eqChoice(p, d.deg < 90 ? "Acute" : d.deg === 90 ? "Right" : d.deg < 180 ? "Obtuse" : "Straight", "angle class");
  },
  "el.angleAdd"(p, d) {
    assert.equal(d.parts.reduce((a, b) => a + b, 0), d.total); assert.ok(d.parts.every((x) => x > 0));
    eqNum(p, d.missing === -1 ? d.total : d.total - d.parts.reduce((a, b, i) => a + (i === d.missing ? 0 : b), 0), "angle add");
  },
  "el.linesRel"(p, d) {
    const dir = (s) => [s[2] - s[0], s[3] - s[1]];
    const u = dir(d.s1), w = dir(d.s2);
    assert.equal(u[0] * d.d1[1] - u[1] * d.d1[0], 0, "s1 along d1"); assert.equal(w[0] * d.d2[1] - w[1] * d.d2[0], 0, "s2 along d2");
    const cross = u[0] * w[1] - u[1] * w[0], dot = u[0] * w[0] + u[1] * w[1];
    if (cross === 0) { // parallel lines must be distinct
      const off = [d.s2[0] - d.s1[0], d.s2[1] - d.s1[1]];
      assert.notEqual(off[0] * u[1] - off[1] * u[0], 0, "parallel lines distinct");
    }
    eqChoice(p, cross === 0 ? "Parallel" : dot === 0 ? "Perpendicular" : "Intersecting, but not perpendicular", "lines");
  },
  "el.classifyTriangle"(p, d) {
    const bySides = (s) => (s[0] === s[1] && s[1] === s[2] ? "equilateral" : s[0] === s[1] || s[1] === s[2] || s[0] === s[2] ? "isosceles" : "scalene");
    if (d.by === "sides") {
      const [a, b, c] = d.sides; assert.ok(a + b > c && a + c > b && b + c > a, "triangle inequality");
      return eqChoice(p, cap(bySides(d.sides)), "tri sides");
    }
    const A = d.angles; assert.equal(A[0] + A[1] + A[2], 180); assert.ok(A.every((x) => x > 0));
    const mx = Math.max(...A), ak = mx < 90 ? "acute" : mx === 90 ? "right" : "obtuse";
    eqChoice(p, d.by === "both" ? `${cap(ak)} ${bySides(A)}` : cap(ak), "tri angles");
  },
  "el.classifyQuad"(p, d) {
    if (d.X) return eqChoice(p, !IS_A[d.X] ? "Never" : IS_A[d.X].includes(d.Y) ? "Always" : "Sometimes", "hierarchy");
    eqChoice(p, cap(d.shape), "quad");
  },
  "el.symmetry"(p, d) { eqNum(p, SYM[d.shape], "sym"); },
  "el.volume"(p, d) {
    if (d.missing) return eqNum(p, d.h, "vol h");
    eqNum(p, d.l * d.w * d.h + (d.l2 ? d.l2 * d.w2 * d.h2 : 0), "vol");
  },
  "el.coord"(p, d) {
    if (d.mode === "read") { assert.equal(p.a.kind, "tuple"); assert.equal(p.a.items[0].value, d.x); assert.equal(p.a.items[1].value, d.y); const A = p.visual.points.find((q) => q.label === "A"); assert.equal(A.x, d.x); assert.equal(A.y, d.y); return; }
    if (d.mode === "plot") {
      const hits = d.points.filter((q) => q.x === d.target[0] && q.y === d.target[1]);
      assert.equal(hits.length, 1); return eqChoice(p, hits[0].label, "plot");
    }
    const [P, Q] = [d.P, d.Q]; assert.ok(P[0] === Q[0] || P[1] === Q[1]);
    eqNum(p, Math.abs(P[0] - Q[0]) + Math.abs(P[1] - Q[1]), "dist");
  },
  "el.pictograph"(p, d) {
    assert.ok(d.values.every((v) => (2 * v) % d.key === 0), "values fit the key");
    const v = d.values;
    eqNum(p, { one: v[d.i], more: v[d.i] - v[d.j], two: v[d.i] + v[d.j], total: v.reduce((a, b) => a + b, 0) }[d.ask], "picto");
    if (d.ask === "more") assert.ok(v[d.i] > v[d.j]);
  },
  "el.barGraph"(p, d) {
    const v = d.values;
    eqNum(p, { one: v[d.i], more: v[d.i] - v[d.j], total: v.reduce((a, b) => a + b, 0), fewest: Math.max(...v) - Math.min(...v) }[d.ask], "bars");
  },
  "el.linePlot"(p, d) {
    const v = d.vals, D = d.D, n = v.length;
    const ans = {
      count: () => eqNum(p, n, "lp count"),
      atLeast: () => eqNum(p, v.filter((x) => x >= d.x0).length, "lp atLeast"),
      diff: () => eqFrac(p, [Math.max(...v) - Math.min(...v), D], "lp diff"),
      sumAt: () => eqFrac(p, [v.filter((x) => x === d.x0).length * d.x0, D], "lp sumAt"),
      total: () => eqFrac(p, [v.reduce((a, b) => a + b, 0), D], "lp total"),
      share: () => eqFrac(p, [v.reduce((a, b) => a + b, 0), D * n], "lp share"),
    }[d.ask];
    assert.ok(ans, "ask " + d.ask); ans();
    assert.deepEqual(p.visual.values.map((x) => Math.round(x * D)), v);
  },
};

/* --------------------------------------------- difficulty metrics */
function numericSize(x) {
  if (typeof x === "number") return Math.log10(1 + Math.abs(x));
  if (Array.isArray(x)) return x.reduce((s, y) => s + numericSize(y), 0);
  if (x && typeof x === "object") return Object.values(x).reduce((s, y) => s + numericSize(y), 0);
  return 0;
}
const METRIC = {
  "el.properties": (d) => ({ comm: 1, ident: 1, zero: 1, assoc: 2, dist: 3, name: 3 }[d.type]),
  "el.clockRead": (d) => (d.m % 5 ? 3 : d.m % 15 ? 2 : d.m % 30 ? 1 : 0),
  "el.angle": (d, p) => (p.a.kind === "choice" ? (d.deg !== 90 && d.deg !== 180 && Math.abs(d.deg - 90) < 25 ? 1 : 0) + (d.deg === 180 ? 0.5 : 0) : (d.deg % 30 ? 1 : 0) + (d.deg % 10 ? 1 : 0) + (d.deg % 5 ? 1 : 0)),
  "el.symmetry": (d) => Object.keys(SYM).indexOf(d.shape),
  "el.classifyQuad": (d, p) => (d.X ? d.pool : (p.visual ? 0 : 3) + ["square", "rectangle", "trapezoid", "rhombus", "parallelogram"].indexOf(d.shape)),
  "el.classifyTriangle": (d) => ({ sides: 1, angles: 2, angles2: 3, both: 4 }[d.by]),
  "el.compare": (d) => d.as.length + d.bs.length,
  "el.order": (d) => (d.kind === "dec" ? d.items.join("").length : numericSize(d.items)),
  "el.placeValue": (d) => d.s.length,
  "el.decArith": (d) => d.a.length + d.b.length,
  "el.powersOf10": (d) => d.x.length + d.k + (d.missing ? 2 : 0),
  "el.decFrac": (d) => ({ toFrac10: 1, toDec10: 1, toFrac100: 2, toDec100: 2, tenToHund: 3, mixedToDec: 4, toFrac1000: 1, toDec1000: 1, fracToDec: 3, decToSimplest: 4 }[d.mode]),
  "el.orderOps": (d) => (d.expr.match(/[-+*/]/g) || []).length + (d.expr.match(/\d+/g) || []).reduce((s, x) => s + Math.log10(Number(x)), 0) / 10,
  "el.numExpr": (d) => ({ eval: 1, choose: 2, times: 2, eval3: 3 }[d.mode]),
  "el.primeComposite": (d) => (d.n !== undefined ? d.n : 100 + Math.max(...d.options)),
  "el.linesRel": (d) => Math.abs(d.d1[0]) + Math.abs(d.d1[1]) + Math.abs(d.d2[0]) + Math.abs(d.d2[1]),
  "el.convert": (d) => numericSize(d.v) + (d.extra ? 1 : 0) + (d.dir === "up" ? 1 : 0) + Math.log10(UNIT_F[`${d.from}>${d.to}`]) * 0.2,
  "el.elapsedTime": (d) => d.dur + (d.sm % 5 ? 30 : 0),
};
const metric = (gen, d, p) => (METRIC[gen] ? METRIC[gen](d, p) : numericSize(d));

/* ------------------------------------------------------------- tests */
const BAD = /NaN|undefined|\[object|Infinity/;
function allText(p) {
  const out = [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || []), p.prompt || "", p.unit || "", p.a && p.a.display ? p.a.display : ""];
  if (p.visual) out.push(JSON.stringify(p.visual));
  out.push(JSON.stringify(p.a));
  return out;
}

test("skill list is well formed", () => {
  const ids = new Set();
  const gradeIds = new Set(GRADES.map((g) => g.id)), subj = new Set(SUBJECTS.map((s) => s.id));
  for (const s of SKILLS) {
    assert.ok(!ids.has(s.id), "duplicate skill id " + s.id); ids.add(s.id);
    assert.match(s.id, /^g[345]-/);
    assert.ok(["3", "4", "5"].includes(s.grade) && gradeIds.has(s.grade), s.id + " grade");
    assert.equal(s.id[1], s.grade, s.id + " id/grade mismatch");
    assert.ok(subj.has(s.subject), s.id + " subject " + s.subject);
    assert.ok(GENERATORS[s.gen], s.id + " generator " + s.gen);
    assert.ok(s.gen.startsWith("el."));
    assert.ok(s.name && s.topic && s.std, s.id + " fields");
    const lesson = GENERATORS[s.gen].lesson;
    const text = typeof lesson === "function" ? lesson(s.params || {}) : lesson;
    assert.ok(typeof text === "string" && text.length > 80 && !BAD.test(text), s.id + " lesson");
  }
  for (const id of Object.keys(GENERATORS)) {
    assert.ok(id.startsWith("el."), id);
    assert.ok(V[id], "verifier missing for " + id);
    assert.ok(SKILLS.some((s) => s.gen === id), "generator unused: " + id);
  }
  for (let f = 0; f <= 12; f++) assert.ok(ids.has(`g3-mult-facts-${f}`), "times table " + f);
});

for (const s of SKILLS) {
  test(`${s.id} (${s.gen})`, () => {
    const gen = GENERATORS[s.gen];
    const mean = [];
    for (let level = 1; level <= 5; level++) {
      let total = 0;
      for (let seed = 1; seed <= SEEDS; seed++) {
        const r = makeRng(`${s.id}:${level}:${seed}`);
        const p = gen.gen(r, level, s.params || {});
        const ctx = `${s.id} L${level} seed ${seed}`;
        try {
          // shape
          assert.ok(typeof p.q === "string" && p.q.trim(), "q");
          assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every((h) => typeof h === "string" && h.trim()), "hints");
          assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.trim()), "steps");
          assert.ok(p.data && typeof p.data === "object", "data");
          assert.ok(p.a && ANSWER_KINDS.has(p.a.kind), "answer kind");
          for (const t of allText(p)) assert.ok(!BAD.test(t), "bad text: " + t.slice(0, 200));
          if (p.visual) assert.ok(VISUALS.has(p.visual.type), "visual type " + p.visual.type);
          if (p.a.kind === "choice") {
            assert.ok(Array.isArray(p.choices) && p.choices.length >= 3 && p.choices.length <= 5, "3-5 choices");
            assert.equal(new Set(p.choices).size, p.choices.length, "duplicate choices");
            assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, "choice index");
          } else assert.equal(p.choices, undefined, "choices without choice answer");
          if (p.a.kind === "num") assert.ok(Number.isFinite(p.a.value), "finite");
          if (p.a.kind === "frac" && p.a.simplest !== false) assert.equal(G(p.a.n, p.a.d), 1, "lowest terms");
          if (s.fact) assert.ok(p.a.kind === "num" && Number.isInteger(p.a.value) && Math.abs(p.a.value) < 1000, "fact answers are short integers");
          // maths
          V[s.gen](p, p.data, s);
          if (check && answerToInput) {
            const res = check(answerToInput(p.a), p.a);
            assert.ok(res && res.ok, "check(answerToInput(a)) " + JSON.stringify(p.a) + " -> " + answerToInput(p.a));
          }
        } catch (e) {
          throw new Error(`${ctx}: ${e.message}\n${JSON.stringify({ q: p.q, a: p.a, data: p.data, choices: p.choices }).slice(0, 700)}`);
        }
        total += metric(s.gen, p.data, p);
      }
      mean.push(total / SEEDS);
    }
    assert.ok(mean[4] > mean[0], `${s.id}: difficulty should grow with level (L1 ${mean[0].toFixed(3)}, L5 ${mean[4].toFixed(3)})`);
  });
}

test("generators are deterministic for a seed", () => {
  for (const s of SKILLS) {
    const a = GENERATORS[s.gen].gen(makeRng("det:" + s.id), 3, s.params || {});
    const b = GENERATORS[s.gen].gen(makeRng("det:" + s.id), 3, s.params || {});
    assert.deepEqual(a, b, s.id);
  }
});
