// Tests for the round-4 maths labs in sims/ (fraction-line, transformations, stats-plotter, ten-frames).
// Run from the app folder:  node --test tests/sims-r4-math.test.mjs
// Part 1: module shape and quizzes. Part 2: each pure model against independently computed facts.
// Part 3: challenges are false at the start and reachable through the model's own pure actions.
import test from "node:test";
import assert from "node:assert/strict";
import { makeRng } from "../engine/rng.js";
import { GRADES, SUBJECTS } from "../engine/contract.js";

const IDS = ["fraction-line", "transformations", "stats-plotter", "ten-frames"];
const CAT = { "fraction-line": "fractions", transformations: "geometry", "stats-plotter": "data", "ten-frames": "counting" };
const GRADE_IDS = new Set(GRADES.map((g) => g.id));
const MATH_CATS = new Set(SUBJECTS.map((s) => s.id));
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const SEEDS = 60;

assert.equal(typeof globalThis.document, "undefined");
const M = {};
for (const id of IDS) M[id] = await import(new URL(`../sims/${id}.js`, import.meta.url));
assert.equal(typeof globalThis.document, "undefined", "a sim touched the DOM at import time");

const dollars = (s) => (String(s).replace(/\\\$/g, "").match(/\$/g) || []).length;
const texts = (p) => [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || [])];
const choiceText = (p) => p.choices[p.a.index];
const met = (id, s) => M[id].default.challenges.map((c) => c.check(JSON.parse(JSON.stringify(s))));
const snap = (id, S) => M[id].model.snapshot(S);

/* ====================================================================================
   Part 1: module shape and quizzes
   ==================================================================================== */
test("ids are unique and all four sims load", () => {
  const ids = IDS.map((id) => M[id].default.id);
  assert.deepEqual(ids, IDS);
  assert.equal(new Set(ids).size, ids.length);
});
for (const id of IDS) {
  const sim = M[id].default, model = M[id].model;
  test(`${id}: module shape and metadata`, () => {
    for (const k of ["title", "icon", "desc", "lesson"]) assert.ok(typeof sim[k] === "string" && sim[k].trim(), k);
    assert.ok(sim.lesson.length > 300, "lesson explains the concept");
    assert.equal(dollars(sim.lesson) % 2, 0, "balanced $ in lesson");
    assert.ok(!/ixl|khan|desmos|phet/i.test(sim.lesson + sim.desc + sim.title), "no product names");
    assert.equal(sim.area, "math");
    assert.equal(sim.category, CAT[id]);
    assert.ok(MATH_CATS.has(sim.category), "category is a maths strand");
    assert.ok(sim.grades.length && sim.grades.every((g) => GRADE_IDS.has(g)) && new Set(sim.grades).size === sim.grades.length, "grades");
    assert.ok(Array.isArray(sim.topics) && sim.topics.length >= 3 && sim.topics.every((t) => t === t.toLowerCase() && t.trim()) && new Set(sim.topics).size === sim.topics.length, "topics");
    assert.equal(typeof sim.mount, "function"); assert.equal(typeof sim.quiz, "function");
    assert.ok(sim.challenges.length >= 3 && sim.challenges.length <= 6, "3-6 challenges");
    for (const c of sim.challenges) { assert.ok(c.text && c.hint && typeof c.check === "function"); assert.equal(dollars(c.text) % 2, 0); assert.equal(dollars(c.hint) % 2, 0); }
    assert.equal(typeof model.initialState, "function"); assert.equal(typeof model.snapshot, "function");
  });
  test(`${id}: quiz(r) gives 3-5 valid, deterministic problems for ${SEEDS} seeds`, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const ps = sim.quiz(makeRng(seed * 7919 + id.length));
      assert.ok(ps.length >= 3 && ps.length <= 5, `${id} seed ${seed}: count`);
      assert.equal(JSON.stringify(sim.quiz(makeRng(seed * 7919 + id.length))), JSON.stringify(ps), "deterministic");
      for (const p of ps) {
        const where = `${id} seed ${seed}: ${String(p.q).slice(0, 70)}`;
        assert.ok(typeof p.q === "string" && p.q.trim(), where);
        assert.ok(p.hints.length >= 1 && p.steps.length >= 1 && [...p.hints, ...p.steps].every((t) => typeof t === "string" && t.trim()), where + " hints/steps");
        assert.ok(p.data && typeof p.data === "object" && Object.keys(p.data).length, where + " data");
        assert.ok(p.a && KINDS.has(p.a.kind), where + " kind");
        for (const t of texts(p)) { assert.ok(!/NaN|undefined|Infinity|\[object|null/.test(t), where + " bad text: " + t); assert.equal(dollars(t) % 2, 0, where + " $: " + t); }
        if (p.a.kind === "choice") {
          assert.ok(p.choices.length >= 2 && p.choices.length <= 6, where + " 2-6 choices");
          assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, where + " index");
          assert.equal(new Set(p.choices).size, p.choices.length, where + " duplicate choices " + JSON.stringify(p.choices));
        } else assert.equal(p.choices, undefined, where + " choices only for choice answers");
        if (p.a.kind === "num") assert.ok(Number.isFinite(p.a.value), where);
        if (p.a.kind === "frac") assert.ok(Number.isInteger(p.a.n) && Number.isInteger(p.a.d) && p.a.d > 0, where);
        if (p.a.kind === "tuple") assert.ok(p.a.items.every((x) => x.kind === "num" && Number.isFinite(x.value)), where);
        if (p.a.kind === "compare") assert.ok(["<", ">", "="].includes(p.a.value), where);
      }
    }
  });
  test(`${id}: no challenge is met on the initial state`, () => {
    assert.deepEqual(met(id, model.snapshot(model.initialState())), sim.challenges.map(() => false));
  });
}

/* ====================================================================================
   Part 2: models against independently computed facts
   ==================================================================================== */
const F = M["fraction-line"].model;
test("fraction-line: labels, words and equivalent placement", () => {
  assert.equal(F.label(3, 4), "3/4"); assert.equal(F.label(8, 4), "2"); assert.equal(F.label(0, 5), "0");
  assert.equal(F.label(7, 4), "7/4"); assert.equal(F.label(7, 4, true), "1 3/4"); assert.equal(F.label(8, 5, true), "1 3/5");
  assert.equal(F.words(1, 2), "1 half"); assert.equal(F.words(3, 8), "3 eighths"); assert.equal(F.words(5, 4), "1 and 1 fourth");
  assert.deepEqual(F.simplify(6, 8), { n: 3, d: 4 });
  // 1/2 sits on a tick of the 2, 4, 8 lines (as 1/2, 2/4, 4/8) but not on thirds
  assert.deepEqual(F.equivalents(1, 2, [2, 3, 4, 8]), [{ n: 1, d: 2 }, { n: 2, d: 4 }, { n: 4, d: 8 }]);
  assert.equal(F.numeratorOn(2, 3, 12), 8); assert.equal(F.numeratorOn(1, 4, 6), null);
  // exhaustive: numeratorOn agrees with cross-multiplication and the positions coincide
  for (let d = 2; d <= 12; d++) for (let n = 0; n <= 3 * d; n++) for (let dd = 2; dd <= 12; dd++) {
    const k = F.numeratorOn(n, d, dd);
    if (k == null) assert.ok((n * dd) % d !== 0);
    else { assert.equal(k * d, n * dd); assert.ok(Math.abs(k / dd - n / d) < 1e-12); }
  }
  assert.equal(F.compare(2, 3, 5, 8), ">"); assert.equal(F.compare(3, 4, 6, 8), "="); assert.equal(F.compare(1, 3, 2, 5), "<");
  // changing the denominator keeps the marker at the nearest tick to the same value
  let S = F.setA(F.initialState(), 2); // 2/4
  S = F.setDen(S, 8); assert.equal(S.pos, 4);
  S = F.setDen(S, 3); assert.equal(S.pos, 2); // 4/8 = 0.5 -> nearest third tick: round(1.5) = 2
  assert.equal(F.setA(F.initialState(), 99).pos, 4, "clamped to the end of 0..1");
  assert.equal(F.setA(F.setMax(F.initialState(), 3), 99).pos, 12);
});
test("fraction-line: target practice scores only on the target", () => {
  let S = F.initialState();
  for (let seed = 1; seed <= 100; seed++) {
    const T = F.newTarget({ ...S, den: 6, pos: 3, max: 2 }, makeRng(seed)).target;
    assert.ok(T.n >= 1 && T.n < 12 && T.n !== 3 && T.d === 6);
  }
  S = F.newTarget(S, makeRng(5));
  const miss = F.checkTarget(F.setA(S, (S.target.n + 1) % 4));
  assert.equal(miss.hits, 0); assert.equal(miss.tries, 1); assert.equal(miss.last, "miss");
  const hit = F.checkTarget(F.setA(S, S.target.n));
  assert.equal(hit.hits, 1); assert.equal(hit.target, null);
});
test("fraction-line: quiz answers recompute from data", () => {
  for (let seed = 1; seed <= 150; seed++) {
    const [place, eq, cmp, mix, pick] = M["fraction-line"].default.quiz(makeRng(seed));
    assert.equal(place.a.n * place.data.d, place.data.n * place.a.d);
    assert.equal(eq.a.value / eq.data.d2, eq.data.n1 / eq.data.d1);
    const x = cmp.data.n1 / cmp.data.d1 - cmp.data.n2 / cmp.data.d2;
    assert.equal(cmp.a.value, Math.abs(x) < 1e-12 ? "=" : x < 0 ? "<" : ">");
    assert.equal(mix.a.n * mix.data.d, mix.data.n * mix.a.d); assert.ok(mix.a.mixed && mix.a.n > mix.a.d);
    const [a, b] = choiceText(pick).split("/").map(Number);
    assert.equal(a * pick.data.d, b * pick.data.n);
    pick.choices.forEach((c, i) => { if (i !== pick.a.index) { const [p, q] = c.split("/").map(Number); assert.notEqual(p * pick.data.d, q * pick.data.n, c); } });
  }
});

const T = M["transformations"].model;
test("transformations: rules map sample points like the textbook formulas", () => {
  const pts = [[3, 1], [-2, 5], [0, -4], [7, -7], [-1, -3]];
  const want = { Rx: ([x, y]) => [x, -y], Ry: ([x, y]) => [-x, y], Ryx: ([x, y]) => [y, x], R90: ([x, y]) => [-y, x], R180: ([x, y]) => [-x, -y], R270: ([x, y]) => [y, -x] };
  for (const [t, f] of Object.entries(want)) for (const p of pts) assert.deepEqual(T.applyOps([{ t }], p), f(p).map((v) => v + 0), `${t} ${p}`);
  // rotation by 90° = cos/sin rotation matrix, checked numerically
  for (const p of pts) { const a = Math.PI / 2, q = T.applyOps([{ t: "R90" }], p); assert.ok(Math.abs(q[0] - (p[0] * Math.cos(a) - p[1] * Math.sin(a))) < 1e-9 && Math.abs(q[1] - (p[0] * Math.sin(a) + p[1] * Math.cos(a))) < 1e-9); }
  assert.deepEqual(T.applyOps([{ t: "T", dx: -4, dy: 6 }], [1, 1]), [-3, 7]);
  assert.deepEqual(T.applyOps([{ t: "D", k: 0.5 }], [4, -6]), [2, -3]);
  assert.equal(T.opRule({ t: "R90" }), "(x, y) → (−y, x)");
  assert.equal(T.opRule({ t: "R270" }), "(x, y) → (y, −x)");
  assert.equal(T.opRule({ t: "Ryx" }), "(x, y) → (y, x)");
  assert.equal(T.opRule({ t: "T", dx: 3, dy: -2 }), "(x, y) → (x + 3, y − 2)");
  assert.equal(T.opRule({ t: "D", k: 3 }), "(x, y) → (3x, 3y)");
  assert.equal(T.ruleText(T.composeAll([])), "(x, y) → (x, y)");
  // composition facts: two reflections in perpendicular axes = 180° rotation; R90 four times = identity; order matters
  assert.equal(T.ruleText(T.composeAll([{ t: "Rx" }, { t: "Ry" }])), T.opRule({ t: "R180" }));
  assert.equal(T.ruleText(T.composeAll([{ t: "R90" }, { t: "R90" }, { t: "R90" }, { t: "R90" }])), "(x, y) → (x, y)");
  assert.equal(T.ruleText(T.composeAll([{ t: "T", dx: 1, dy: 0 }, { t: "R90" }])), "(x, y) → (−y, x + 1)");
  assert.equal(T.ruleText(T.composeAll([{ t: "R90" }, { t: "T", dx: 1, dy: 0 }])), "(x, y) → (−y + 1, x)");
  // random compositions: the composed map equals applying the steps one by one
  const r = makeRng(42), kinds = ["Rx", "Ry", "Ryx", "R90", "R180", "R270", "T", "D"];
  for (let i = 0; i < 300; i++) {
    const ops = Array.from({ length: r.int(1, 4) }, () => { const t = r.pick(kinds); return t === "T" ? { t, dx: r.int(-5, 5), dy: r.int(-5, 5) } : t === "D" ? { t, k: r.pick([2, 3, 0.5, -1]) } : { t }; });
    const p = [r.int(-6, 6), r.int(-6, 6)];
    const step = ops.reduce((q, op) => T.applyOps([op], q), p);
    assert.deepEqual(T.applyOps(ops, p), step);
  }
});
test("transformations: targets stay on the grid; translations merge; matching scores", () => {
  for (const shape of Object.keys(T.SHAPES)) for (let i = 0; i < T.TARGETS.length; i++) for (const [x, y] of T.targetPts(shape, i)) assert.ok(Math.abs(x) <= 10 && Math.abs(y) <= 10, `${shape} target ${i}`);
  let S = T.apply(T.initialState(), { t: "T", dx: 1, dy: 0 });
  S = T.apply(S, { t: "T", dx: 2, dy: -1 });
  assert.equal(S.ops.length, 1); assert.deepEqual(S.ops[0], { t: "T", dx: 3, dy: -1 });
  S = T.apply(S, { t: "T", dx: -3, dy: 1 }); assert.equal(S.ops.length, 0, "a zero translation disappears");
  S = T.newTarget(T.initialState(), makeRng(3));
  for (const op of T.TARGETS[S.target]) S = T.apply(S, op);
  assert.equal(S.matched, 1); assert.equal(S.target, null); assert.equal(S.last, "match");
});
test("transformations: quiz answers recompute from data", () => {
  for (let seed = 1; seed <= 150; seed++) {
    const [rot, ref, tr, dil, pick] = M["transformations"].default.quiz(makeRng(seed));
    const val = (p) => p.a.items.map((x) => x.value);
    const deg = { R90: 90, R180: 180, R270: 270 }[rot.data.t] * Math.PI / 180, [x, y] = rot.data.p;
    assert.deepEqual(val(rot), [Math.round(x * Math.cos(deg) - y * Math.sin(deg)), Math.round(x * Math.sin(deg) + y * Math.cos(deg))].map((v) => v + 0));
    const [rx, ry] = ref.data.p;
    assert.deepEqual(val(ref), { Rx: [rx, -ry], Ry: [-rx, ry], Ryx: [ry, rx] }[ref.data.t].map((v) => v + 0));
    assert.deepEqual(val(tr), [tr.data.p[0] + tr.data.dx, tr.data.p[1] + tr.data.dy]);
    assert.deepEqual(val(dil), dil.data.p.map((v) => v * dil.data.k));
    assert.equal(choiceText(pick), T.opRule({ t: pick.data.t }));
  }
});

const ST = M["stats-plotter"].model;
test("stats-plotter: centre and spread on known data sets", () => {
  const a = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  assert.equal(ST.mean(a), 5); assert.equal(ST.median(a), 5); assert.deepEqual(ST.modes(a), []); assert.equal(ST.range(a), 8);
  assert.deepEqual(ST.quartiles(a), { q1: 2.5, q2: 5, q3: 7.5 }); assert.equal(ST.iqr(a), 5);
  // even n: halves are the first and last n/2 values
  const b = [7, 15, 36, 39, 40, 41];
  assert.equal(ST.median(b), 37.5); assert.deepEqual(ST.quartiles(b), { q1: 15, q2: 37.5, q3: 40 });
  // odd n: the median is excluded from both halves
  const c = [6, 7, 15, 36, 39, 40, 41, 42, 43, 47, 49];
  assert.deepEqual(ST.quartiles(c), { q1: 15, q2: 40, q3: 43 });
  assert.equal(ST.mad([2, 4, 6, 8]), 2); // mean 5, distances 3,1,1,3
  assert.equal(ST.mad([1, 1, 1]), 0);
  assert.equal(ST.mad([3, 4, 9, 12]), 3.5); // mean 7, distances 4,3,2,5
  assert.deepEqual(ST.modes([3, 3, 5, 8, 8]), [3, 8]); assert.deepEqual(ST.modes([4, 4, 4, 2]), [4]);
  // outliers by 1.5 x IQR: [1..9] plus 30 -> Q1 3, Q3 8, IQR 5, fences -4.5 and 15.5
  const d = [1, 2, 3, 4, 5, 6, 7, 8, 9, 30];
  assert.deepEqual(ST.quartiles(d), { q1: 3, q2: 5.5, q3: 8 });
  assert.deepEqual(ST.fences(d), { lo: -4.5, hi: 15.5 }); assert.deepEqual(ST.outliers(d), [30]);
  assert.deepEqual(ST.whiskers(d), { lo: 1, hi: 9 });
  assert.deepEqual(ST.outliers(a), []);
  // decimals do not drift
  assert.equal(ST.mean([0.1, 0.2, 0.3]), 0.2); assert.equal(ST.median([0.1, 0.2]), 0.15);
  assert.equal(ST.mean([]), null); assert.equal(ST.median([]), null);
  // brute-force cross-check of median and MAD on random data
  const r = makeRng(9);
  for (let i = 0; i < 300; i++) {
    const xs = Array.from({ length: r.int(1, 25) }, () => r.int(-20, 60)), s = xs.slice().sort((p, q) => p - q), n = s.length;
    const med = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
    assert.ok(Math.abs(ST.median(xs) - med) < 1e-9);
    const mean = xs.reduce((p, q) => p + q, 0) / n;
    assert.ok(Math.abs(ST.mad(xs) - xs.reduce((p, q) => p + Math.abs(q - mean), 0) / n) < 1e-9);
    assert.equal(ST.iqr(xs) >= 0, true);
  }
});
test("stats-plotter: histogram bins and data entry", () => {
  const bins = ST.histogram([12, 15, 15, 17, 18, 20, 21, 21, 21, 23, 24, 26, 28, 30], 5);
  assert.deepEqual(bins.map((b) => [b.lo, b.hi, b.count]), [[10, 15, 1], [15, 20, 4], [20, 25, 6], [25, 30, 2], [30, 35, 1]]);
  assert.equal(bins.reduce((s, b) => s + b.count, 0), 14);
  assert.equal(ST.histogram([0, 9999], 0.5), null, "too many bins");
  assert.deepEqual(ST.parseList("3, 5 ;7  −2,x, 1.256"), [3, 5, 7, -2, 1.26]);
  let S = ST.addMany(ST.clear(ST.initialState()), [4, 4, 9]);
  S = ST.removeValue(S, 4); assert.deepEqual(S.data, [4, 9]);
  S = ST.removeValue(S, 100); assert.deepEqual(S.data, [4, 9]);
  S = ST.undo(S); assert.deepEqual(S.data, [4]);
  S = ST.load(S, "plants"); assert.equal(S.data.length, 14);
  let big = ST.clear(S); for (let i = 0; i < 100; i++) big = ST.add(big, i); assert.equal(big.data.length, ST.MAXN);
});
test("stats-plotter: quiz answers recompute from data", () => {
  for (let seed = 1; seed <= 150; seed++) {
    const [mean, med, iqr, mad, pick] = M["stats-plotter"].default.quiz(makeRng(seed));
    const v = mean.data.values;
    assert.equal(mean.a.value, v.reduce((s, x) => s + x, 0) / v.length); assert.ok(Number.isInteger(mean.a.value)); assert.ok(v.every((x) => x >= 0));
    const s = med.data.values.slice().sort((a, b) => a - b), n = s.length;
    assert.equal(med.a.value, n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2);
    const t = iqr.data.values.slice().sort((a, b) => a - b), m = t.length, lo = t.slice(0, Math.floor(m / 2)), hi = t.slice(Math.ceil(m / 2));
    const md = (x) => (x.length % 2 ? x[(x.length - 1) / 2] : (x[x.length / 2 - 1] + x[x.length / 2]) / 2);
    assert.equal(iqr.a.value, md(hi) - md(lo));
    const mv = mad.data.values, mm = mv.reduce((a, b) => a + b, 0) / 4;
    assert.equal(mad.a.value, mv.reduce((a, b) => a + Math.abs(b - mm), 0) / 4);
    assert.equal(choiceText(pick), "the mean");
    const after = [...pick.data.base, pick.data.big];
    assert.ok(Math.abs(ST.mean(after) - ST.mean(pick.data.base)) > Math.abs(ST.median(after) - ST.median(pick.data.base)));
  }
});

const TF = M["ten-frames"].model;
test("ten-frames: words, make ten and decompositions", () => {
  assert.equal(TF.word(0), "zero"); assert.equal(TF.word(7), "seven"); assert.equal(TF.word(14), "fourteen"); assert.equal(TF.word(20), "twenty");
  assert.equal(TF.toTen(6), 4); assert.equal(TF.toTen(10), 0);
  assert.equal(TF.equation(8, 5), "8 + 5 = 10 + 3"); assert.equal(TF.equation(9, 4), "9 + 4 = 10 + 3"); assert.equal(TF.equation(7, 7), "7 + 7 = 10 + 4");
  for (let a = 1; a <= 10; a++) for (let b = 1; b <= 10; b++) {
    const sp = TF.makeTenSplit(a, b);
    assert.equal(sp.ok, a + b > 10);
    if (sp.ok) { assert.equal(a + sp.give, 10); assert.equal(sp.give + sp.rest, b); assert.equal(10 + sp.rest, a + b); assert.ok(sp.rest >= 0); }
  }
  // the make-ten action conserves counters and leaves frame 1 full
  for (let a = 6; a <= 9; a++) for (let b = 11 - a; b <= 9; b++) {
    const before = TF.snapshot(TF.setupSum(TF.initialState(), a, b));
    const after = TF.snapshot(TF.makeTen(TF.setupSum(TF.initialState(), a, b)));
    assert.equal(before.total, a + b); assert.equal(after.total, a + b);
    assert.equal(after.f1, 10); assert.equal(after.f2, a + b - 10);
    assert.equal(after.cells.filter((c) => c === 1).length, a); assert.equal(after.cells.filter((c) => c === 2).length, b);
    assert.deepEqual(after.made, [TF.equation(a, b)]);
  }
  // no move when the sum is 10 or less
  const s = TF.setupSum(TF.initialState(), 6, 3); assert.equal(TF.makeTen(s), s);
});
test("ten-frames: tapping, adding and frames", () => {
  let S = TF.initialState();
  S = TF.toggle(S, 3); assert.equal(TF.snapshot(S).total, 1);
  S = TF.toggle(S, 3); assert.equal(TF.snapshot(S).total, 0);
  S = TF.toggle(S, 15); assert.equal(TF.snapshot(S).total, 0, "frame 2 hidden with one frame");
  for (let i = 0; i < 12; i++) S = TF.addOne(S);
  assert.equal(TF.snapshot(S).total, 10, "one frame holds at most 10");
  S = TF.addOne(TF.setFrames(S, 2)); assert.equal(TF.snapshot(S).total, 11); assert.equal(TF.snapshot(S).f2, 1);
  S = TF.setFrames(S, 1); assert.equal(TF.snapshot(S).total, 10, "removing frame 2 clears it");
  S = TF.removeOne(S); assert.equal(TF.snapshot(S).toTen, 1);
  assert.equal(TF.snapshot(TF.show(TF.initialState(), 17)).frames, 2);
});
test("ten-frames: quiz answers recompute from data", () => {
  for (let seed = 1; seed <= 150; seed++) {
    const [count, more, make, teen, word] = M["ten-frames"].default.quiz(makeRng(seed));
    assert.equal(count.a.value, count.visual.n); assert.equal(count.a.value, count.data.n);
    assert.equal(more.a.value + more.data.n, 10);
    assert.equal(10 + make.a.value, make.data.a + make.data.b); assert.ok(make.data.a + make.data.b > 10);
    assert.equal(teen.a.value, teen.visual.n + teen.visual.n2);
    assert.equal(choiceText(word), TF.word(word.data.n));
  }
});

/* ====================================================================================
   Part 3: challenges are reachable through the models' own actions
   ==================================================================================== */
test("fraction-line: every challenge reachable", () => {
  const id = "fraction-line", c = M[id].default.challenges;
  const ok = (i, S) => assert.equal(c[i].check(JSON.parse(JSON.stringify(snap(id, S)))), true, `challenge ${i + 1}`);
  let S = F.initialState();
  ok(0, F.setA(F.setDen(S, 3), 2));
  ok(1, F.setA(F.setDen(S, 8), 4));
  ok(2, F.setA(F.setDen(F.setMax(S, 2), 5), 8));
  ok(3, F.setB(F.setA(S, 3), 6)); // 3/4 and 6/8
  ok(4, F.setB(F.setA(F.setDen(S, 3), 2), 5));
  for (let k = 0; k < 3; k++) { S = F.newTarget(S, makeRng(k + 1)); S = F.checkTarget(F.setA(S, S.target.n)); }
  ok(5, S);
});
test("transformations: every challenge reachable", () => {
  const id = "transformations", c = M[id].default.challenges;
  const ok = (i, S) => assert.equal(c[i].check(JSON.parse(JSON.stringify(snap(id, S)))), true, `challenge ${i + 1}`);
  const S0 = T.initialState();
  ok(0, T.apply(S0, { t: "Ry" }));
  ok(1, T.apply(S0, { t: "R90" }));
  ok(2, T.apply(T.apply(S0, { t: "T", dx: -2, dy: 0 }), { t: "T", dx: -2, dy: 1 }));
  ok(3, T.apply(S0, { t: "D", k: 2 }));
  ok(4, T.apply(T.apply(S0, { t: "Rx" }), { t: "Ry" }));
  assert.equal(c[4].check(snap(id, T.apply(S0, { t: "R180" }))), false, "a rotate button does not count");
  let S = S0;
  for (let k = 1; k <= 2; k++) { S = T.newTarget(S, makeRng(k)); for (const op of T.TARGETS[S.target]) S = T.apply(S, op); }
  ok(5, S);
});
test("stats-plotter: every challenge reachable", () => {
  const id = "stats-plotter", c = M[id].default.challenges;
  const ok = (i, S) => assert.equal(c[i].check(JSON.parse(JSON.stringify(snap(id, S)))), true, `challenge ${i + 1}`);
  const E = ST.clear(ST.initialState());
  ok(0, ST.addMany(E, [8, 9, 10, 11, 12]));
  ok(1, ST.addMany(E, [2, 6, 8, 20]));
  ok(2, ST.addMany(E, [3, 3, 5, 8, 8]));
  ok(3, ST.add(ST.initialState(), 40));
  ok(4, ST.setBin(ST.setView(ST.load(E, "plants"), "hist"), 2));
  ok(5, ST.addMany(E, [5, 5, 5, 5, 5, 9]));
});
test("ten-frames: every challenge reachable", () => {
  const id = "ten-frames", c = M[id].default.challenges;
  const ok = (i, S) => assert.equal(c[i].check(JSON.parse(JSON.stringify(snap(id, S)))), true, `challenge ${i + 1}`);
  const S0 = TF.initialState();
  ok(0, TF.show(S0, 7));
  ok(1, [...Array(10)].reduce((s) => TF.addOne(s), S0));
  ok(2, TF.show(S0, 6));
  assert.equal(c[2].check(snap(id, [0, 1, 2, 3, 4, 9].reduce((s, i) => TF.toggle(s, i), S0))), false, "6 not as 5 and 1");
  ok(3, TF.show(TF.setFrames(S0, 2), 14));
  ok(4, TF.makeTen(TF.setupSum(S0, 9, 4)));
});
