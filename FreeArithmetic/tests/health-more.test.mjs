// Tests for subjects/health/more.js (Health & PE expansion). Run from the app folder:
//   node --test "tests/health-more.test.mjs"
// Every new skill x levels 1..5 x 100 seeds: answers are recomputed independently from problem.data.
import test from "node:test";
import assert from "node:assert/strict";
import { SUBJECT, SKILLS as ALL_SKILLS, GENERATORS as ALL_GENERATORS } from "../subjects/health/index.js";
import { SKILLS, GENERATORS, MBANKS, MSETS, MORDERS, GLOSSARY } from "../subjects/health/more.js";
import { glossaryProblems, termsFor } from "../engine/vocab.js";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const SEEDS = 100;
const LEVELS = [1, 2, 3, 4, 5];
const STD_VISUALS = new Set(["objects", "array", "rect", "table"]);
const KINDS = new Set(["num", "choice", "multi", "order", "time"]);

/* ------------------------------------------------------------ independent helpers */
const rnd = (x, dp = 0) => { const k = 10 ** dp; return Math.round(x * k + (x >= 0 ? 1e-9 : -1e-9)) / k; };
const half = (x, dp = 0) => { const k = Math.abs(x) * 10 ** dp; return Math.abs(k - Math.floor(k) - 0.5) < 1e-6; };
const total = (a) => a.reduce((s, x) => s + x, 0);
const mean = (a) => total(a) / a.length;
const close = (a, b, tol) => Math.abs(a - b) <= tol;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const NUM = (v, tol = 1e-6) => ({ kind: "num", v, tol });
// Rounded answer: also asserts the exact value is not a rounding tie.
const RND = (x, dp, tol) => { assert.ok(!half(x, dp), `rounding tie ${x}`); return NUM(rnd(x, dp), tol ?? (dp === 0 ? 1e-6 : 0.6 * 10 ** -dp)); };
const CHOICE = (label) => ({ kind: "choice", label });

const SOLVE = {
  "hl.mc2": (p, d, s, level) => {
    const it = MBANKS[d.bank].items[d.item];
    assert.equal(p.choices[p.a.index], it[1], "correct option");
    p.choices.forEach((c, i) => { if (i !== p.a.index) assert.ok(it[2].includes(c), "distractor from item"); });
    assert.equal(p.choices.length, Math.min([3, 3, 4, 4, 5][level - 1], 1 + it[2].length));
    return null;
  },
  "hl.classify2": (p, d) => {
    const set = MSETS[d.set];
    const cat = (i) => set.items[i][1];
    if (d.mode === "one") { assert.equal(p.choices[p.a.index], set.cats[cat(d.item)]); return null; }
    if (d.mode === "all") {
      const want = d.items.map((i, k) => (cat(i) === d.target ? k : -1)).filter((k) => k >= 0);
      assert.deepEqual([...p.a.indices].sort(), want.sort());
      assert.ok(want.length >= 1 && want.length < d.items.length, "some but not all are correct");
      return null;
    }
    const cats = d.items.map(cat);
    const counts = {}; cats.forEach((c) => { counts[c] = (counts[c] || 0) + 1; });
    assert.equal(Object.keys(counts).length, 2);
    assert.equal(p.a.index, cats.findIndex((c) => counts[c] === 1));
    return null;
  },
  "hl.order2": (p, d) => {
    const seq = MORDERS[d.bank].items[d.item].seq;
    const placed = p.a.order.map((i) => seq.indexOf(p.choices[i]));
    assert.ok(placed.every((x, i) => x >= 0 && (i === 0 || x > placed[i - 1])), "order follows the sequence");
    return null;
  },
  "hl.vocab": (p, d, s) => {
    const t = GLOSSARY.find((x) => x.term === d.term);
    assert.ok(t, "term exists");
    const pool = termsFor(GLOSSARY, s.params);
    assert.ok(pool.includes(t), "term is in the skill's grade band");
    assert.equal(p.choices[p.a.index], d.mode === "meaning" ? cap(t.def) : t.term);
    d.opts.forEach((o) => assert.ok(GLOSSARY.some((x) => x.term === o)));
    return null;
  },
  "hl.count": (p, d) => {
    if (p.visual) assert.deepEqual(p.visual.groups.map((g) => g.n), d.parts);
    return NUM(total(d.parts) - d.take);
  },
  "hl.minutes": (p, d) => { if (d.a !== undefined) assert.equal(d.take, d.a + d.b); return NUM(total(d.parts) - d.take); },
  "hl.reps": (p, d) => {
    if (d.kind === "sum") return NUM(total(d.parts) - d.take);
    if (d.kind === "sets") return NUM(total(d.sets.map(([a, b]) => a * b)));
    if (d.kind === "diff") { const v = d.a[0] * d.a[1] - d.b[0] * d.b[1]; assert.ok(v > 0); return NUM(v); }
    assert.equal(d.total % d.s, 0); return NUM(d.total / d.s);
  },
  "hl.steps": (p, d) => {
    if (d.kind === "sum") { const v = total(d.parts) - d.take; assert.ok(v > 0); return NUM(v); }
    if (d.kind === "m") return NUM((d.steps * d.stride) / 100);
    if (d.kind === "km") return NUM(d.steps * d.stride / 1e5);
    if (d.kind === "steps") { const v = (d.dist * 100) / d.stride; assert.ok(Number.isInteger(v)); return NUM(v); }
    const strideM = d.X / d.n; const v = d.D / strideM; assert.ok(close(v, Math.round(v), 1e-6)); return NUM(v);
  },
  "hl.track": (p, d) => (d.kind === "dist" ? NUM(d.lap * d.n) : d.kind === "laps" ? NUM(d.total / d.lap) : NUM((d.l + d.w) * 2 * d.n)),
  "hl.sugar": (p, d) => {
    const g = { tsp: d.g, serv: d.g * d.servings, cmp: d.g - d.g2, days: d.g * d.days }[d.kind];
    assert.equal(g % 4, 0, "whole teaspoons"); return NUM(g / 4);
  },
  "hl.react": (p, d) => {
    if (d.kind === "avg") { assert.ok(Number.isInteger(mean(d.trials))); return NUM(mean(d.trials)); }
    if (d.kind === "range") return NUM(Math.max(...d.trials) - Math.min(...d.trials));
    const v = mean(d.trials) - mean(d.trials2); assert.ok(v > 0); return NUM(v);
  },
  "hl.hydrate": (p, d) => NUM({ glass: () => 250 * d.n, mix: () => 500 * d.b + 250 * d.g, left: () => d.goal - total(d.parts), pct: () => (100 * d.drank) / d.goal, plan: () => d.v * (d.T / d.m) }[d.kind]()),
  "hl.pace": (p, d) => NUM({ speed: () => d.d / d.t, pace: () => d.t / d.d, time: () => d.d * d.p, convert: () => 60 / d.p }[d.kind]()),
  "hl.fit": (p, d) => {
    if (d.kind === "diff") return NUM(d.b - d.a);
    if (d.kind === "time") return NUM(d.t1 - d.t2);
    if (d.kind === "pct") return NUM(((d.b - d.a) * 100) / d.a);
    if (d.kind === "avg") return NUM(mean(d.xs));
    return RND((100 * (d.t1 - d.t2)) / d.t1, 0);
  },
  "hl.foodtemp": (p, d) => {
    if (d.kind === "zone") {
      const [lo, hi] = d.unit === "F" ? [40, 140] : [4, 60];
      assert.ok(d.temp !== lo && d.temp !== hi, "not on a boundary");
      const z = d.temp < lo ? "Cold enough" : d.temp > hi ? "Hot enough" : "In the danger zone";
      assert.ok(p.choices[p.a.index].startsWith(z), `${d.temp}°${d.unit}: ${p.choices[p.a.index]}`);
      assert.equal(p.choices.filter((c) => c.startsWith(z)).length, 1);
      return null;
    }
    const limit = d.air > 90 ? 60 : 120; const v = limit - d.out; assert.ok(v > 0); return NUM(v);
  },
  "hl.stats": (p, d) => {
    switch (d.kind) {
      case "ppg": return NUM(d.tot / d.n);
      case "pct": return NUM((100 * d.made) / d.att);
      case "win": return RND((100 * d.w) / d.g, 0);
      case "avg": return NUM(mean(d.xs));
      case "need": { const v = d.A * (d.xs.length + 1) - total(d.xs); assert.ok(v >= 0); return NUM(v); }
      case "obp": return RND((d.H + d.BB + d.HBP) / (d.AB + d.BB + d.HBP + d.SF), 3);
      case "efg": return RND((100 * (d.FGM + d.TPM / 2)) / d.FGA, 1);
      case "slg": return RND((d.s + 2 * d.d + 3 * d.t + 4 * d.hr) / d.AB, 3);
      case "gaa": return RND((60 * d.GA) / d.min, 2);
      case "ba": return RND(d.H / d.AB, 3);
      default: throw new Error("unknown kind " + d.kind);
    }
  },
  "hl.met": (p, d) => {
    switch (d.kind) {
      case "kcal": { const v = d.M * d.kg * d.h; return close(d.h, 1 / 3, 1e-9) ? RND(v, 0) : NUM(v); }
      case "diff": return NUM((d.m1 - d.m2) * d.kg * d.h);
      case "h": return NUM(d.kcal / (d.M * d.kg));
      case "min": return NUM((60 * d.kcal) / (d.M * d.kg));
      case "met": return NUM(d.kcal / (d.kg * d.h));
      case "kg": return NUM(d.kcal / (d.M * d.h));
      default: return RND((d.kg * total(d.parts.map(([m, t]) => m * t))) / 60, 0);
    }
  },
  "hl.bedtime": (p, d) => {
    let m = d.wake - d.need - d.fall - d.read; while (m < 0) m += 1440;
    const h24 = Math.floor(m / 60); assert.ok(h24 >= 12, "evening bedtime");
    assert.equal(p.a.kind, "time"); assert.equal(p.a.h, h24 - 12 === 0 ? 12 : h24 - 12); assert.equal(p.a.m, m % 60);
    return null;
  },
  "hl.per100": (p, d, s, level) => {
    const per = ([, amt, serv]) => (100 * amt) / serv;
    if (d.kind === "per") return level === 1 ? NUM(per(d.items[0])) : RND(per(d.items[0]), 1, 0.06);
    if (d.kind === "choose") {
      const ps = d.items.map(per); const target = d.ask === "less" ? Math.min(...ps) : Math.max(...ps);
      assert.equal(ps.filter((x) => close(x, target, 1e-9)).length, 1, "unique best");
      return CHOICE(d.items[ps.indexOf(target)][0]);
    }
    return RND(Math.abs(per(d.items[0]) - per(d.items[1])), 1, 0.06);
  },
  "hl.rm": (p, d) => {
    const e = (w, k) => w + (w * k) / 30;
    if (d.kind === "orm") return RND(e(d.w, d.reps), 0);
    if (d.kind === "load") return RND((d.orm * d.pct) / 100, 0);
    if (d.kind === "orm-load") return RND((e(d.w, d.reps) * d.pct) / 100, 0);
    return RND((30 * d.orm) / (30 + d.reps), 0);
  },
  "hl.macro": (p, d) => {
    if (d.kind === "perkg") return RND(d.gpk * d.kg, 1, 0.06);
    if (d.split) assert.equal(total(d.split), 100);
    const per = d.mac === "fat" ? 9 : 4;
    return RND((d.cal * d.pct) / (100 * per), 0);
  },
  "hl.vo2": (p, d, s) => {
    if (s.params.mode === "kcal") {
      if (d.kind === "kpm") return NUM(5 * d.abs);
      if (d.kind === "tot") return RND(5 * d.abs * d.min, 0);
      if (d.kind === "rel") return RND((5 * d.rel * d.kg * d.min) / 1000, 0);
      if (d.kind === "met") return RND((5 * 3.5 * d.M * d.kg * d.min) / 1000, 0);
      return RND(d.kcal / (5 * d.abs), 0);
    }
    if (d.kind === "vo2") return NUM(3.5 * d.M);
    if (d.kind === "mets") return NUM(d.vo2 / 3.5);
    if (d.kind === "abs") return RND((d.rel * d.kg) / 1000, 2, 0.006);
    if (d.kind === "rel") return RND((1000 * d.abs) / d.kg, 1, 0.06);
    return RND((3.5 * d.M * d.kg) / 1000, 2, 0.006);
  },
  "hl.epi2": (p, d) => {
    const P = (x) => 100 * x;
    switch (d.kind) {
      case "sens": return RND(P(d.TP / (d.TP + d.FN)), 1, 0.06);
      case "spec": return RND(P(d.TN / (d.TN + d.FP)), 1, 0.06);
      case "ppv": return RND(P(d.TP / (d.TP + d.FP)), 1, 0.06);
      case "npv": return RND(P(d.TN / (d.TN + d.FN)), 1, 0.06);
      case "ppvprev": {
        const sick = 10000 * d.prev / 100, well = 10000 - sick;
        const tp = sick * d.sens / 100, fp = well * (1 - d.spec / 100);
        return RND(P(tp / (tp + fp)), 1, 0.06);
      }
      case "arr": return NUM(P((d.c - d.t) / d.n));
      case "nnt-pct": return NUM(100 / (d.cer - d.eer));
      case "rrr": return RND(P((d.cer - d.eer) / d.cer), 1, 0.06);
      case "nnt": case "nnh": {
        const diff = d.hiE / d.hiN - d.loE / d.loN; assert.ok(diff > 0);
        let n = 1; while (n * diff < 1 - 1e-9) n++; // smallest whole number with n × diff >= 1
        return NUM(n);
      }
      case "ar": return RND(P(d.ill / d.exp), 1, 0.06);
      case "cfr": return RND(P(d.deaths / d.cases), 1, 0.06);
      case "ardiff": { const v = P(d.a / d.n1) - P(d.b / d.n2); assert.ok(v > 0); return RND(v, 1, 0.06); }
      case "arbest": {
        const r = d.rows.map(([ill, n]) => ill / n); const mx = Math.max(...r);
        assert.equal(r.filter((x) => x === mx).length, 1); return CHOICE(d.foods[r.indexOf(mx)]);
      }
      default: { assert.ok(d.a / d.n1 > d.b / d.n2); return RND((d.a * d.n2) / (d.n1 * d.b), 2, 0.006); }
    }
  },
  "hl.bmr": (p, d) => {
    const bmr = (x) => 10 * x.W + 6.25 * x.H - 5 * x.A + (x.sex === "male" ? 5 : -161);
    if (d.kind === "bmr") return NUM(bmr(d));
    if (d.kind === "tdee") return RND(d.B * d.f, 0);
    if (d.kind === "full") return RND(bmr(d) * d.f, 0);
    assert.ok(d.f2 > d.f1); return RND(d.B * (d.f2 - d.f1), 0);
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
  for (const t of texts(p)) {
    assert.ok(!TEXT_BAD.test(t), `${where}: bad text in "${t}"`);
    assert.ok(dollarsBalanced(t), `${where}: unbalanced $ in "${t}"`);
  }
  if (["choice", "multi", "order"].includes(p.a.kind)) {
    assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 6, `${where}: 2-6 choices`);
    assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate choices ${JSON.stringify(p.choices)}`);
  }
  if (p.a.kind === "choice") assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, `${where}: choice index`);
  if (p.a.kind === "multi") { assert.ok(p.a.indices.length >= 1 && p.a.indices.every((i) => Number.isInteger(i) && i >= 0 && i < p.choices.length)); assert.equal(new Set(p.a.indices).size, p.a.indices.length); }
  if (p.a.kind === "order") assert.deepEqual([...p.a.order].sort((a, b) => a - b), p.choices.map((_, i) => i), `${where}: order is a permutation`);
  if (p.a.kind === "num") { assert.ok(Number.isFinite(p.a.value), `${where}: finite value`); assert.ok(p.a.value >= 0, `${where}: non-negative`); }
  if (p.visual) {
    assert.ok(STD_VISUALS.has(p.visual.type), `${where}: visual ${p.visual.type}`);
    assert.ok(!TEXT_BAD.test(JSON.stringify(p.visual)), `${where}: visual text`);
  }
}

/* ------------------------------------------------------------ tests */
test("new skills: metadata, counts per grade, no clashes", () => {
  const cats = new Set(SUBJECT.categories.map((c) => c.id));
  const ids = new Set();
  for (const s of SKILLS) {
    assert.ok(s.id.startsWith("hl-"), s.id);
    assert.ok(!ids.has(s.id), "duplicate id " + s.id); ids.add(s.id);
    assert.ok(GRADES.some((g) => g.id === s.grade), "grade " + s.grade);
    assert.ok(cats.has(s.category), "category " + s.category);
    assert.ok(GENERATORS[s.gen] && ALL_GENERATORS[s.gen] === GENERATORS[s.gen], "gen merged " + s.gen);
    assert.ok(s.name && s.topic, s.id);
    assert.ok(ALL_SKILLS.includes(s), "merged into index SKILLS: " + s.id);
  }
  const allIds = ALL_SKILLS.map((s) => s.id);
  assert.equal(new Set(allIds).size, allIds.length, "skill ids unique across health");
  for (const g of GRADES) {
    assert.ok(SKILLS.filter((s) => s.grade === g.id).length >= 8, `grade ${g.id}: >= 8 new skills`);
    assert.ok(ALL_SKILLS.filter((s) => s.grade === g.id).length >= 14, `grade ${g.id}: >= 14 skills total`);
    assert.ok(SKILLS.filter((s) => s.grade === g.id && s.gen === "hl.vocab").length <= 1, `grade ${g.id}: at most one vocab skill`);
  }
});

test("glossary is well formed and large enough", () => {
  assert.deepEqual(glossaryProblems(GLOSSARY, SUBJECT.categories.map((c) => c.id)), []);
  assert.ok(GLOSSARY.length >= 120, "at least 120 terms");
  for (const g of GRADES) assert.ok(GLOSSARY.filter((t) => t.grade === g.id).length >= 5, `glossary terms for grade ${g.id}`);
  for (const s of SKILLS.filter((x) => x.gen === "hl.vocab")) assert.ok(termsFor(GLOSSARY, s.params).length >= 8, s.id + " pool");
});

test("new banks, sets and orders are well formed", () => {
  for (const [k, b] of Object.entries(MBANKS)) {
    assert.ok(b.lesson && b.hint && b.items.length >= 10, k + " needs a lesson, a hint and >= 10 items");
    const qs = new Set();
    for (const it of b.items) {
      assert.ok(it[0] && it[1] && it[3], k);
      assert.ok(!qs.has(it[0]), k + " duplicate question"); qs.add(it[0]);
      assert.ok(it[2].length >= 3, k + " needs 3+ distractors");
      assert.ok(!it[2].includes(it[1]), k + ": answer among distractors");
      assert.equal(new Set(it[2]).size, it[2].length, k + " duplicate distractors");
      for (const t of [it[0], it[1], ...it[2], it[3]]) assert.ok(!TEXT_BAD.test(t) && dollarsBalanced(t), k + " text");
    }
  }
  for (const [k, st] of Object.entries(MSETS)) {
    assert.ok(st.lesson && st.hint && st.q1 && st.qm && st.qo, k);
    assert.equal(new Set(st.items.map((i) => i[0])).size, st.items.length, k + " unique names");
    for (const it of st.items) assert.ok(st.cats[it[1]], k + " cat " + it[1]);
    for (const c of Object.keys(st.cats)) assert.ok(st.items.filter((i) => i[1] === c).length >= 3, `${k}: category ${c} has >= 3 items`);
  }
  for (const [k, o] of Object.entries(MORDERS)) {
    assert.ok(o.lesson && o.hint && o.items.length >= 2, k);
    for (const it of o.items) { assert.ok(it.seq.length >= 4, k); assert.equal(new Set(it.seq).size, it.seq.length, k); }
  }
});

test("lessons exist for every new skill", () => {
  for (const s of SKILLS) {
    const g = GENERATORS[s.gen];
    const lesson = typeof g.lesson === "function" ? g.lesson(s.params) : g.lesson;
    assert.ok(typeof lesson === "string" && lesson.length > 120, `${s.id}: lesson`);
    assert.ok(!TEXT_BAD.test(lesson) && dollarsBalanced(lesson), `${s.id}: lesson text`);
  }
});

test("every new skill x level x seed: shape + independent recomputation", () => {
  for (const s of SKILLS) {
    const solver = SOLVE[s.gen];
    assert.ok(solver, "solver for " + s.gen);
    for (const level of LEVELS) {
      const seen = new Set();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const p = GENERATORS[s.gen].gen(makeRng(`${s.id}:${level}:${seed}`), level, s.params);
        checkShape(p, s, level);
        seen.add(p.q + "|" + (p.choices || []).join("|") + "|" + JSON.stringify(p.data));
        const where = `${s.id} L${level} seed ${seed}: ${p.q.slice(0, 100)}`;
        let exp;
        try { exp = solver(p, p.data, s, level); } catch (e) { e.message = where + " :: " + e.message; throw e; }
        if (!exp) continue;
        if (exp.kind === "choice") { assert.equal(p.a.kind, "choice", where); assert.equal(p.choices[p.a.index], exp.label, where); assert.equal(p.choices.filter((c) => c === exp.label).length, 1, where); }
        else { assert.equal(p.a.kind, "num", where); assert.ok(close(p.a.value, exp.v, exp.tol), `${where}: got ${p.a.value}, expected ${exp.v}`); }
      }
      assert.ok(seen.size >= 3, `${s.id} L${level}: only ${seen.size} distinct problems`);
    }
  }
});

// A level "signature": question templates (digits masked), answer kinds and choice counts, categorical data values.
function levelSignature(s, level) {
  const qs = new Set(), kinds = new Set(), vals = {};
  for (let i = 0; i < 30; i++) {
    const p = GENERATORS[s.gen].gen(makeRng("sig" + i), level, s.params);
    qs.add(p.q.replace(/[\d.,]+/g, "#").slice(0, 60)); kinds.add(p.a.kind + (p.choices ? p.choices.length : ""));
    for (const [k, v] of Object.entries(p.data)) (vals[k] = vals[k] || new Set()).add(JSON.stringify(v));
  }
  const cat = Object.entries(vals).filter(([, v]) => v.size <= 6).map(([k, v]) => k + "=" + [...v].sort().join(",")).sort();
  return [[...qs].sort().join("/"), [...kinds].sort().join(","), cat.join(";")].join("#");
}
test("difficulty changes with level", () => {
  for (const s of SKILLS) {
    const sig = LEVELS.map((l) => levelSignature(s, l));
    assert.ok(sig[0] !== sig[4], `${s.id}: level 1 and 5 look identical`);
    assert.ok(new Set(sig).size >= 2, `${s.id}: levels should differ`);
  }
  const avgChoices = (id, level) => { const s = SKILLS.find((x) => x.id === id); let t = 0; for (let i = 0; i < 40; i++) t += GENERATORS[s.gen].gen(makeRng("c" + i), level, s.params).choices.length; return t / 40; };
  for (const id of ["hl-k-sun-safety", "hl-c-anatomy", "hl-pk-routines", "hl-9-vocab"]) assert.ok(avgChoices(id, 5) > avgChoices(id, 1), id + " gets more options at level 5");
  const avgVal = (id, level) => { const s = SKILLS.find((x) => x.id === id); let t = 0; for (let i = 0; i < 60; i++) t += GENERATORS[s.gen].gen(makeRng("v" + i), level, s.params).a.value; return t / 60; };
  assert.ok(avgVal("hl-pk-count-food", 4) > avgVal("hl-pk-count-food", 1));
  assert.ok(avgVal("hl-1-reps", 2) > avgVal("hl-1-reps", 1));
  assert.ok(avgVal("hl-3-sets-multiply", 2) > avgVal("hl-3-sets-multiply", 1));
});

test("determinism", () => {
  for (const s of SKILLS) for (const level of [1, 3, 5]) {
    const a = GENERATORS[s.gen].gen(makeRng("det" + s.id), level, s.params);
    const b = GENERATORS[s.gen].gen(makeRng("det" + s.id), level, s.params);
    assert.deepEqual(a, b, s.id);
  }
});

test("engine check() accepts canonical answers", async () => {
  const mod = await import("../engine/check.js");
  for (const s of SKILLS) for (const level of LEVELS) for (let i = 0; i < 5; i++) {
    const p = GENERATORS[s.gen].gen(makeRng("chk" + s.id + level + i), level, s.params);
    const res = mod.check(mod.answerToInput(p.a), p.a);
    assert.ok(res && res.ok, `${s.id} L${level}: check(answerToInput(a)) failed for ${JSON.stringify(p.a)}`);
  }
});
