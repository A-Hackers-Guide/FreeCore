// Tests for gen/early.js. Run from the app folder:  node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { GENERATORS, SKILLS } from "../gen/early.js";
import { makeRng } from "../engine/rng.js";
import { GRADES, SUBJECTS } from "../engine/contract.js";

const SEEDS = 200;
const LEVELS = [1, 2, 3, 4, 5];
const VISUAL_TYPES = new Set(["objects", "tenframe", "dice", "fingers", "clock", "coins", "base10", "numberline", "fracbar", "fraccircle",
  "array", "areamodel", "grid", "shape", "shapes", "polygon", "rect", "circle", "solid", "angle", "lines", "righttri", "plane", "bars",
  "pictograph", "lineplot", "linegraph", "histogram", "boxplot", "scatter", "pie", "table", "tally", "spinner", "venn", "pattern",
  "ruler", "scale", "thermometer", "cup", "tree", "graph", "unitcircle", "vectors", "transform"]);
const ANSWER_KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix"]);

/* ----------------------------------------------------- independent helpers */
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
  "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = { 2: "twenty", 3: "thirty", 4: "forty", 5: "fifty", 6: "sixty", 7: "seventy", 8: "eighty", 9: "ninety" };
function say(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "");
  return ONES[Math.floor(n / 100)] + " hundred" + (n % 100 ? " " + say(n % 100) : "");
}
const ORDW = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
const SIDES = { triangle: 3, square: 4, rectangle: 4, rhombus: 4, trapezoid: 4, parallelogram: 4, kite: 4, pentagon: 5, hexagon: 6, octagon: 8 };
const SOLID = { cube: { faces: 6, edges: 12, vertices: 8 }, prism: { faces: 6, edges: 12, vertices: 8 }, pyramid: { faces: 5, edges: 8, vertices: 5 }, cylinder: { faces: 2 }, cone: { faces: 1 } };
const SOLIDS = new Set(["sphere", "cube", "cylinder", "cone", "pyramid", "prism"]);
const CENTS = { penny: 1, nickel: 5, dime: 10, quarter: 25, dollar: 100, five: 500, ten: 1000, twenty: 2000 };
const total = (arr) => arr.reduce((s, x) => s + x, 0);
const groupsTotal = (v) => total(v.groups.map((g) => g.n));
const carries = (a, b) => { let c = 0, k = 0; let x = a, y = b; while (x || y) { const s = (x % 10) + (y % 10) + c; c = s > 9 ? 1 : 0; k += c; x = Math.floor(x / 10); y = Math.floor(y / 10); } return k; };
const borrows = (a, b) => { let c = 0, k = 0; let x = a, y = b; while (x) { const d = (x % 10) - c; c = d < (y % 10) ? 1 : 0; k += c; x = Math.floor(x / 10); y = Math.floor(y / 10); } return k; };
function phrase(h, m) {
  const nh = h === 12 ? 1 : h + 1;
  if (m === 0) return `${h} o'clock`;
  if (m === 30) return `half past ${h}`;
  if (m === 15) return `quarter past ${h}`;
  if (m === 45) return `quarter to ${nh}`;
  return m < 30 ? `${m} minutes past ${h}` : `${60 - m} minutes to ${nh}`;
}

// Each solver returns { expect, kind } where kind is "num" | "choice" | ... ; for choices expect is the raw option value.
const NUM = (v) => ({ kind: "num", expect: v });
const CH = (v) => ({ kind: "choice", expect: v });
const SOLVE = {
  "e.countObjects": (p, d) => {
    const v = p.visual;
    const seen = v.type === "objects" ? groupsTotal(v) : v.type === "dice" ? total(v.values) : v.n;
    assert.equal(seen, d.n, "visual count matches");
    return NUM(seen);
  },
  "e.numeralMatch": (p, d) => {
    if (d.mode === "qty2num") assert.equal(groupsTotal(p.visual), d.n);
    return CH(d.mode === "num2word" ? say(d.n) : d.n);
  },
  "e.countSeq": (p, d) => NUM(d.start + d.dir * d.blank),
  "e.beforeAfter": (p, d) => NUM(d.kind === "before" ? d.ref - 1 : d.ref + 1),
  "e.compareGroups": (p, d) => {
    assert.deepEqual(p.visual.groups.map((g) => g.n), [d.a, d.b]);
    if (d.a === d.b) return CH("same");
    return CH((d.ask === "more") === (d.a > d.b) ? "A" : "B");
  },
  "e.compareNum": (p, d) => {
    if (d.mode === "symbol") return { kind: "compare", expect: d.a < d.b ? "<" : d.a > d.b ? ">" : "=" };
    const s = d.nums.slice().sort((x, y) => x - y);
    return CH(d.ask === "greater" ? s[s.length - 1] : s[0]);
  },
  "e.orderNums": (p, d) => ({ kind: "list", expect: d.nums.slice().sort((x, y) => (d.dir === "asc" ? x - y : y - x)) }),
  "e.ordinal": (p, d) => (d.mode === "which" ? CH(d.items[d.pos - 1]) : CH(ORDW[d.items.indexOf(d.target)])),
  "e.placeValue": (p, d, s) => {
    const mode = s.params.mode;
    if (mode === "teen") return NUM(d.form === "make" ? 10 + d.o : d.o);
    if (mode === "hundreds") {
      if (d.ask === "number" || d.ask === "regroup") return NUM(100 * d.h + 10 * d.t + d.o);
      if (d.ask === "digit") return NUM({ hundreds: d.h, tens: d.t, ones: d.o }[d.place]);
      if (d.ask === "value") return NUM({ hundreds: 100 * d.h, tens: 10 * d.t, ones: d.o }[d.place]);
      if (d.ask === "tensIn") return NUM(d.h * 10);
    }
    if (d.ask === "number" || d.ask === "regroup") return NUM(10 * d.t + d.o);
    return NUM(d.ask === "tens" ? d.t : d.o);
  },
  "e.expanded": (p, d) => {
    // each shown part must be a single non-zero digit times a power of ten, all distinct places, summing (with the blank) to n
    const known = d.shown.filter((x) => x !== null);
    for (const v of known) assert.match(String(v), /^[1-9]0*$/);
    if (d.form === "sum") { assert.equal(total(known), d.n); return NUM(total(known)); }
    const ans = d.n - total(known);
    assert.match(String(ans), /^[1-9]0*$/, "missing part is a place value");
    return NUM(ans);
  },
  "e.skipCount": (p, d, s) => { assert.equal(d.by, s.params.by); return NUM(d.start + d.by * d.blank); },
  "e.numPattern": (p, d) => (d.mode === "rule" ? CH(`${d.dir === 1 ? "add" : "subtract"} ${d.step}`) : NUM(d.start + d.dir * d.step * d.blank)),
  "e.shape2d": (p, d) => { if (d.mode !== "clue") assert.equal(p.visual.name, d.name); else assert.match(p.q, new RegExp(String(SIDES[d.name] ?? "no straight")), "clue mentions sides"); return CH(d.name); },
  "e.shapeAttr": (p, d) => NUM(SIDES[d.name]),
  "e.shape3d": (p, d) => {
    if (d.mode === "faces") return NUM(SOLID[d.name][d.attr]);
    if (d.mode === "flat") {
      assert.equal(SOLIDS.has(d.one), d.askSolid);
      for (const o of d.others) assert.equal(SOLIDS.has(o), !d.askSolid);
      return CH(d.one);
    }
    assert.equal(p.visual.name, d.name);
    return CH(d.name);
  },
  "e.position": (p, d) => {
    const it = d.items, n = it.length;
    const map = { farLeft: it[0], top: it[0], farRight: it[n - 1], bottom: it[n - 1], leftOf: it[d.ref - 1], above: it[d.ref - 1], rightOf: it[d.ref + 1], below: it[d.ref + 1], between: it[d.ref] };
    return CH(map[d.rel]);
  },
  "e.pattern": (p, d) => {
    const items = p.visual.items;
    assert.equal(items[d.blank], "?");
    items.forEach((t, i) => { if (i !== d.blank) assert.equal(t, d.tokens[d.unit[i % d.unit.length]]); });
    return CH(d.tokens[d.unit[d.blank % d.unit.length]]);
  },
  "e.oddOneOut": (p, d) => {
    const key = d.by === "shape" ? "name" : "color";
    const odd = d.items.filter((it) => d.items.filter((o) => o[key] === it[key]).length === 1);
    assert.equal(odd.length, 1, "exactly one odd item");
    const other = d.by === "shape" ? "color" : "name";
    assert.equal(new Set(d.items.map((x) => x[other])).size, d.items.length, "other attribute all distinct (no ambiguity)");
    return CH(odd[0]);
  },
  "e.sortCount": (p, d) => NUM(p.visual.items.filter((it) => it[d.key] === d.val).length),
  "e.addPics": (p, d) => { assert.equal(groupsTotal(p.visual), d.a + d.b); return NUM(d.a + d.b); },
  "e.subPics": (p, d) => { assert.equal(p.visual.cross, d.b); return NUM(groupsTotal(p.visual) - p.visual.cross); },
  "e.addFacts": (p, d) => NUM({ a: d.a, b: d.b, c: d.a + d.b }[d.unknown]),
  "e.subFacts": (p, d) => NUM({ a: d.a, b: d.b, c: d.a - d.b }[d.unknown]),
  "e.makeTen": (p, d) => {
    if (d.form === "rest" || d.form === "sum") { const T = Math.ceil((d.a + 1) / 10) * 10; assert.ok(d.a + d.b > T); return NUM(d.form === "rest" ? d.a + d.b - T : d.a + d.b); }
    return NUM(d.target - d.a);
  },
  "e.doubles": (p, d) => NUM(d.form === "half" ? d.a : d.a + d.b),
  "e.bonds": (p, d) => { assert.equal(d.p1 + d.p2, d.w); return NUM(d.unknown === "whole" ? d.w : d.w - d.p1); },
  "e.factFamily": (p, d) => { assert.equal(d.a + d.b, d.c); return NUM({ ba: d.c, ca: d.c - d.a, cb: d.c - d.b, c_a: d.c - d.b, blank_b: d.a + d.b }[d.ask]); },
  "e.addThree": (p, d, s) => { assert.equal(d.nums.length, s.params.count); return NUM(total(d.nums)); },
  "e.trueFalse": (p, d) => {
    const ev = (e) => (e.length === 1 ? e[0] : e[1] === "+" ? e[0] + e[2] : e[0] - e[2]);
    const truths = d.opts.filter((o) => ev(o.l) === ev(o.r));
    assert.equal(truths.length, 1, "exactly one true sentence");
    for (const o of d.opts) for (const side of [o.l, o.r]) for (const x of side) if (typeof x === "number") assert.ok(x >= 0);
    return CH(truths[0]);
  },
  "e.multiDigit": (p, d, s) => {
    const { a, b, op } = d;
    if (op === "-") assert.ok(b < a);
    if (s.params.regroup === "no") assert.equal(op === "+" ? carries(a, b) : borrows(a, b), 0, "no regrouping");
    if (s.params.regroup === "yes") assert.ok((op === "+" ? carries(a, b) : borrows(a, b)) >= 1, "regrouping");
    if (s.params.kind === "3d") assert.ok(a >= 100 && a <= 999 && (op === "-" || a + b <= 1000));
    if (s.params.kind !== "3d") assert.ok(op === "-" ? a < 100 : a + b <= 100);
    return NUM(op === "+" ? a + b : a - b);
  },
  "e.tens": (p, d) => {
    if (d.op) { const res = d.op === "+" ? d.a + d.b : d.a - d.b; assert.ok(res >= 0 && d.a % 10 === 0 && d.b % 10 === 0); return NUM(d.form === "plain" ? res : d.b); }
    return NUM(d.dir === "more" ? d.n + d.d : d.n - d.d);
  },
  "e.evenOdd": (p, d) => (d.mode === "half" ? NUM(d.n / 2) : CH(d.n % 2 === 0 ? "even" : "odd")),
  "e.equalGroups": (p, d) => {
    if (p.visual && p.visual.type === "array") assert.deepEqual([p.visual.rows, p.visual.cols], [d.rows, d.cols]);
    if (p.visual && p.visual.type === "objects") assert.equal(groupsTotal(p.visual), d.rows * d.cols);
    return NUM(d.rows * d.cols);
  },
  "e.wordProblem": (p, d) => {
    const { x, y } = d;
    const f = { addTo: x + y, takeFrom: x - y, putTogether: x + y, takeApart: x - y, compare: x - y, compareBigger: x + y, compareSmaller: x - y, changeUnknown: y - x, startUnknownSub: x + y, startUnknownAdd: y - x }[d.kind];
    assert.ok(f > 0, "positive answer");
    assert.ok(p.q.includes(String(x)) && p.q.includes(String(y)), "numbers appear in the story");
    return NUM(f);
  },
  "e.twoStep": (p, d) => {
    const s1 = d.ops[0] === "+" ? d.x + d.y : d.x - d.y;
    assert.ok(s1 >= 0);
    return NUM(d.ops[1] === "+" ? s1 + d.z : s1 - d.z);
  },
  "e.coins": (p, d) => (d.mode === "name" ? CH(d.coin) : NUM(CENTS[d.coin])),
  "e.countCoins": (p, d, s) => {
    assert.deepEqual(p.visual.coins, d.coins);
    const c = total(d.coins.map((x) => CENTS[x]));
    if (s.params.set === "bills") return { kind: "money", expect: c / 100 };
    assert.ok(c <= 99);
    return NUM(c);
  },
  "e.makeAmount": (p, d) => {
    const val = (o) => 25 * (o.quarter || 0) + 10 * (o.dime || 0) + 5 * (o.nickel || 0) + (o.penny || 0);
    const hits = d.opts.filter((o) => val(o) === d.target);
    assert.equal(hits.length, 1, "exactly one set makes the amount");
    return CH(hits[0]);
  },
  "e.time": (p, d) => {
    if (d.mode === "words") assert.ok(p.q.includes(phrase(d.h, d.m)), `phrase ${phrase(d.h, d.m)} in question`);
    else assert.deepEqual([p.visual.h, p.visual.m], [d.h, d.m]);
    assert.ok(d.h >= 1 && d.h <= 12 && d.m >= 0 && d.m < 60 && d.m % 5 === 0);
    return { kind: "time", expect: [d.h, d.m] };
  },
  "e.lengthCompare": (p, d) => {
    const t = d.ask === "long" ? Math.max(...d.values) : Math.min(...d.values);
    assert.equal(d.values.filter((v) => v === t).length, 1);
    return CH(d.labels[d.values.indexOf(t)]);
  },
  "e.ruler": (p, d) => { assert.ok(d.obj <= d.len && Math.abs(d.obj - Math.round(d.obj)) !== 0.5); return NUM(Math.round(d.obj)); },
  "e.estimate": (p, d) => {
    for (const o of d.opts) if (o !== d.ans) assert.ok(o >= d.ans * 2.5 || o <= d.ans / 2.5, `estimate options far apart: ${o} vs ${d.ans}`);
    return CH(d.ans);
  },
  "e.lengthDiff": (p, d) => NUM(d.kind === "total" ? d.a + d.b : d.a - d.b),
  "e.graph": (p, d) => {
    if (d.type === "tally") { assert.equal(p.visual.n, d.n); return NUM(d.n + d.add); }
    assert.deepEqual(p.visual.values, d.values);
    if (d.type === "pictograph") for (const v of d.values) assert.equal(v % d.key, 0);
    const v = d.values;
    if (d.mode === "most" || d.mode === "least") { const t = d.mode === "most" ? Math.max(...v) : Math.min(...v); return CH(d.labels[v.indexOf(t)]); }
    return NUM({ count: v[d.i], more: v[d.i] - v[d.j], fewer: v[d.i] - v[d.j], total2: v[d.i] + v[d.j], totalAll: total(v) }[d.mode]);
  },
  "e.fractions": (p, d) => {
    if (d.mode === "parts") return NUM(d.d);
    assert.deepEqual([p.visual.n, p.visual.d], [d.n, d.d]);
    for (const o of d.opts) if (o[0] !== d.n || o[1] !== d.d) assert.notEqual(o[0] * d.d, d.n * o[1], "no equivalent fraction among wrong options");
    return CH([d.n, d.d]);
  },
  "e.numberLine": (p, d) => {
    if (d.from !== undefined) { const to = d.back ? d.from - d.b : d.from + d.b; assert.ok(to >= d.min && to <= d.max); return NUM(to); }
    assert.ok(d.x > d.min && d.x < d.max && (d.x - d.min) % d.labelEvery !== 0 && (d.x - d.min) % d.step === 0);
    return NUM(d.x);
  },
};

/* ------------------------------------------------------------------ utils */
function textsOf(p) {
  const out = [["q", p.q], ...p.hints.map((h, i) => [`hint${i}`, h]), ...p.steps.map((s, i) => [`step${i}`, s])];
  if (p.choices) p.choices.forEach((c, i) => out.push([`choice${i}`, c]));
  if (p.a.display) out.push(["display", p.a.display]);
  if (p.prompt) out.push(["prompt", p.prompt]);
  if (p.unit) out.push(["unit", p.unit]);
  return out;
}
const BAD = /NaN|undefined|\[object|Infinity/;
const dollarsBalanced = (s) => (s.replace(/\\\$/g, "").match(/\$/g) || []).length % 2 === 0;
function maxNum(x) {
  if (typeof x === "number") return Math.abs(x);
  if (Array.isArray(x)) return x.reduce((m, v) => Math.max(m, maxNum(v)), 0);
  if (x && typeof x === "object") return Object.entries(x).reduce((m, [k, v]) => (k === "opts" ? m : Math.max(m, maxNum(v))), 0);
  return 0;
}

let check = null, answerToInput = null;
try {
  const mod = await import("../engine/check.js");
  if (typeof mod.check === "function" && typeof mod.answerToInput === "function") { check = mod.check; answerToInput = mod.answerToInput; }
} catch { /* checker not written yet */ }

/* ------------------------------------------------------------------ tests */
test("skill table is well formed", () => {
  const ids = new Set();
  const grades = new Set(GRADES.map((g) => g.id)), subjects = new Set(SUBJECTS.map((s) => s.id));
  for (const s of SKILLS) {
    assert.ok(!ids.has(s.id), `duplicate skill id ${s.id}`);
    ids.add(s.id);
    assert.match(s.id, /^(pk|k|g1|g2)-/);
    assert.ok(grades.has(s.grade) && ["prek", "k", "1", "2"].includes(s.grade), `${s.id} grade`);
    assert.ok(subjects.has(s.subject), `${s.id} subject ${s.subject}`);
    assert.ok(s.name && s.topic, `${s.id} name/topic`);
    assert.ok(GENERATORS[s.gen], `${s.id} generator ${s.gen} exists`);
    assert.ok(SOLVE[s.gen], `${s.id} has an independent solver in this test`);
    assert.match(s.gen, /^e\./);
    const pre = { prek: "pk-", k: "k-", 1: "g1-", 2: "g2-" }[s.grade];
    assert.ok(s.id.startsWith(pre), `${s.id} prefix matches grade`);
  }
  for (const id of Object.keys(GENERATORS)) {
    assert.ok(SKILLS.some((s) => s.gen === id), `generator ${id} is used by a skill`);
    const g = GENERATORS[id];
    assert.equal(typeof g.gen, "function");
    for (const s of SKILLS.filter((k) => k.gen === id)) {
      const lesson = typeof g.lesson === "function" ? g.lesson(s.params || {}) : g.lesson;
      assert.ok(typeof lesson === "string" && lesson.length > 80, `${id} lesson`);
      assert.ok(!BAD.test(lesson) && dollarsBalanced(lesson), `${id} lesson text`);
    }
  }
});

// Skills whose difficulty grows through harder forms rather than bigger numbers.
const FORM_DIFFICULTY = new Set(["pk-shapes", "k-shapes-2d", "g1-shapes", "g2-shape-clues", "k-shapes-3d", "k-flat-solid", "pk-position", "k-position",
  "pk-pattern-ab", "k-patterns", "pk-odd-one-out", "pk-coins", "k-make-10", "g2-estimate-length", "g1-time-half", "g2-time-5", "g2-time-words",
  "g2-time-quarter", "g1-halves-fourths", "g2-fractions", "pk-long-short", "k-compare-length", "g1-order-length", "g1-true-false", "g2-make-amount",
  "pk-more", "pk-fewer", "k-compare-groups", "g2-even-odd", "g2-num-patterns", "k-compare-10", "g2-skip-10", "g2-expanded"]);

for (const s of SKILLS) {
  test(`${s.id}: answers, shape and difficulty`, async () => {
    const G = GENERATORS[s.gen];
    const solve = SOLVE[s.gen];
    const ansMean = {}, dataMean = {}, sigs = {};
    for (const level of LEVELS) {
      let asum = 0, acnt = 0, dsum = 0;
      sigs[level] = new Set();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const r = makeRng(`${s.id}:${level}:${seed}`);
        const p = G.gen(r, level, s.params || {});
        const where = `${s.id} L${level} seed ${seed}`;
        // shape
        assert.ok(typeof p.q === "string" && p.q.trim(), `${where}: q`);
        assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every((h) => typeof h === "string" && h.trim()), `${where}: hints`);
        assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.trim()), `${where}: steps`);
        assert.ok(p.data && typeof p.data === "object", `${where}: data`);
        assert.ok(p.a && ANSWER_KINDS.has(p.a.kind), `${where}: answer kind`);
        for (const [k, t] of textsOf(p)) {
          assert.ok(!BAD.test(t), `${where}: bad text in ${k}: ${t}`);
          assert.ok(dollarsBalanced(t), `${where}: unbalanced $ in ${k}: ${t}`);
        }
        for (const [k, v] of Object.entries(p)) assert.notEqual(v, undefined, `${where}: undefined key ${k}`);
        if (p.visual) {
          assert.ok(VISUAL_TYPES.has(p.visual.type), `${where}: visual type ${p.visual.type}`);
          assert.ok(!/NaN|null|undefined/.test(JSON.stringify(p.visual)), `${where}: visual values ${JSON.stringify(p.visual)}`);
        }
        // answer
        const sol = solve(p, p.data, s);
        if (sol.kind === "choice") {
          assert.equal(p.a.kind, "choice", `${where}: choice kind`);
          assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 6, `${where}: 2-6 choices`);
          assert.equal(p.choices.length, p.data.opts.length);
          assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate choice labels ${p.choices}`);
          const keys = p.data.opts.map((o) => JSON.stringify(o));
          assert.equal(new Set(keys).size, keys.length, `${where}: duplicate options`);
          const want = JSON.stringify(sol.expect);
          assert.equal(keys.filter((k) => k === want).length, 1, `${where}: correct option appears exactly once`);
          assert.equal(keys[p.a.index], want, `${where}: index points to the correct option (${want})`);
          if (s.grade === "prek" || s.grade === "k") assert.ok(p.choices.length <= 4);
        } else if (sol.kind === "num") {
          assert.equal(p.a.kind, "num", `${where}: num kind`);
          assert.ok(Number.isFinite(p.a.value) && Number.isInteger(p.a.value) && p.a.value >= 0, `${where}: whole number answer ${p.a.value}`);
          assert.equal(p.a.value, sol.expect, `${where}: value`);
          asum += p.a.value; acnt++;
        } else if (sol.kind === "compare") {
          assert.equal(p.a.kind, "compare"); assert.equal(p.a.value, sol.expect, `${where}: compare`);
        } else if (sol.kind === "list") {
          assert.equal(p.a.kind, "list");
          assert.deepEqual(p.a.items.map((x) => x.value), sol.expect, `${where}: list`);
        } else if (sol.kind === "time") {
          assert.equal(p.a.kind, "time"); assert.deepEqual([p.a.h, p.a.m], sol.expect, `${where}: time`);
        } else if (sol.kind === "money") {
          assert.equal(p.a.kind, "money"); assert.ok(Math.abs(p.a.value - sol.expect) < 1e-9, `${where}: money`);
          asum += p.a.value; acnt++;
        }
        if (s.fact) assert.equal(p.a.kind, "num", `${where}: fact skills answer with a number`);
        if ((s.grade === "prek" || s.grade === "k") && p.a.kind === "num") assert.ok(p.a.value <= 100, `${where}: small numbers for young learners`);
        if (check) {
          const res = check(answerToInput(p.a), p.a);
          assert.ok(res && res.ok, `${where}: checker accepts canonical answer ${JSON.stringify(p.a)} -> ${answerToInput(p.a)}`);
        }
        dsum += maxNum(p.data);
        sigs[level].add(JSON.stringify(p.data));
      }
      ansMean[level] = acnt ? asum / acnt : 0;
      dataMean[level] = dsum / SEEDS;
    }
    // difficulty grows
    if (FORM_DIFFICULTY.has(s.id)) {
      const l1 = sigs[1], l5 = sigs[5];
      assert.ok([...l5].some((x) => !l1.has(x)), `${s.id}: level 5 problems differ from level 1`);
    } else {
      assert.ok(ansMean[5] > ansMean[1] || dataMean[5] > dataMean[1],
        `${s.id}: level 5 harder than level 1 (answers ${ansMean[1].toFixed(2)} -> ${ansMean[5].toFixed(2)}, data ${dataMean[1].toFixed(2)} -> ${dataMean[5].toFixed(2)})`);
    }
  });
}

test("generators are deterministic for a seed", () => {
  for (const s of SKILLS) {
    for (const level of [1, 5]) {
      const a = GENERATORS[s.gen].gen(makeRng(`det:${s.id}:${level}`), level, s.params || {});
      const b = GENERATORS[s.gen].gen(makeRng(`det:${s.id}:${level}`), level, s.params || {});
      assert.deepEqual(a, b, `${s.id} L${level}`);
    }
  }
});
