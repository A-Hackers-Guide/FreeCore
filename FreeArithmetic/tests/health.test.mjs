// Tests for subjects/health (Health & PE). Run from the app folder:
//   node --test "tests/health.test.mjs"
// Every skill x levels 1..5 x 100 seeds: answers are recomputed independently from problem.data.
import test from "node:test";
import assert from "node:assert/strict";
import { SUBJECT, GENERATORS, SKILLS as ALL_SKILLS, VISUALS, BANKS, SETS, ORDERS, FOODS } from "../subjects/health/index.js";
import { SKILLS as MORE_SKILLS } from "../subjects/health/more.js";
// Skills from more.js are checked by tests/health-more.test.mjs; this file covers the original set.
const SKILLS = ALL_SKILLS.filter((s) => !MORE_SKILLS.includes(s));
import { makeRng } from "../engine/rng.js";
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
const total = (a) => a.reduce((s, x) => s + x, 0);
const close = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const GROUP = { fruits: "Fruits", vegetables: "Vegetables", grains: "Grains", protein: "Protein foods", dairy: "Dairy" };
const DVT = { fat: 78, satfat: 20, sodium: 2300, carbs: 275, fibre: 28, addsugar: 50, protein: 50, calcium: 1300, iron: 18, potassium: 4700 };
const PTS = { basketball: { two: 2, three: 3, ft: 1 }, football: { td: 6, pat: 1, two: 2, fg: 3, safety: 2 }, rugby: { try: 5, con: 2, pen: 3, drop: 3 } };
const score = (sport, c) => { let s = 0; for (const k in c) s += PTS[sport][k] * c[k]; return s; };
const sleepMin = (bed, wake) => (bed > wake ? 24 * 60 - bed + wake : wake - bed);
const NUTR = {
  calcium: { src: ["milk", "cheese", "yogurt", "cottage cheese"], poor: ["apple", "grapes", "rice", "pasta", "cucumber", "watermelon"] },
  protein: { src: ["egg", "chicken", "fish", "beef", "tofu", "peanuts", "turkey", "shrimp"], poor: ["apple", "grapes", "watermelon", "cucumber", "lettuce", "celery"] },
  "vitamin C": { src: ["orange", "strawberries", "kiwi", "bell pepper", "broccoli"], poor: ["bread", "rice", "pasta", "egg", "chicken", "cheese"] },
  "vitamin A": { src: ["carrot", "sweet potato", "spinach"], poor: ["rice", "bread", "pasta", "chicken", "oatmeal", "apple"] },
  fibre: { src: ["oatmeal", "whole-wheat bread", "pear", "raspberries", "broccoli", "peas"], poor: ["milk", "cheese", "egg", "chicken", "fish", "beef"] },
  carbohydrates: { src: ["bread", "rice", "pasta", "oatmeal", "potato"], poor: ["egg", "chicken", "fish", "cheese", "beef"] },
};
// Tennis, written independently: replay points with explicit state.
function tennis(s, r) {
  const word = ["love", "15", "30", "40"];
  const lead = s - r;
  if ((s >= 4 || r >= 4) && Math.abs(lead) >= 2) return lead > 0 ? "Game to the server" : "Game to the receiver";
  if (s >= 3 && r >= 3) return lead === 0 ? "Deuce" : lead === 1 ? "Advantage server" : "Advantage receiver";
  if (lead === 0) return (s === 0 ? "Love" : word[s]) + "–all";
  const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
  return cap(word[s]) + "–" + word[r];
}

const NUM = (v, tol = 1e-6) => ({ kind: "num", v, tol });
const MONEY = (v) => ({ kind: "money", v });
const CHOICE = (label) => ({ kind: "choice", label });

/* Each solver returns the expected answer, or performs its own assertions and returns null. */
const SOLVE = {
  "hl.mc": (p, d, s, level) => {
    const it = BANKS[d.bank].items[d.item];
    assert.equal(p.choices[p.a.index], it[1], "correct option");
    p.choices.forEach((c, i) => { if (i !== p.a.index) assert.ok(it[2].includes(c), "distractor from item"); });
    assert.equal(p.choices.length, Math.min([3, 3, 4, 4, 5][level - 1], 1 + it[2].length));
    return null;
  },
  "hl.classify": (p, d) => {
    const set = SETS[d.set];
    const cat = (i) => set.items[i][1];
    if (d.mode === "one") { assert.equal(p.choices[p.a.index], set.cats[cat(d.item)]); assert.equal(new Set(p.choices).size, p.choices.length); return null; }
    if (d.mode === "all") {
      const want = d.items.map((i, k) => (cat(i) === d.target ? k : -1)).filter((k) => k >= 0);
      assert.deepEqual([...p.a.indices].sort(), want.sort());
      assert.ok(want.length >= 1 && want.length < d.items.length, "some but not all are correct");
      return null;
    }
    const cats = d.items.map(cat);
    const counts = {}; cats.forEach((c) => { counts[c] = (counts[c] || 0) + 1; });
    const oddIdx = cats.findIndex((c) => counts[c] === 1);
    assert.equal(Object.keys(counts).length, 2); assert.equal(p.a.index, oddIdx);
    return null;
  },
  "hl.order": (p, d) => {
    const seq = ORDERS[d.bank].items[d.item].seq;
    const placed = p.a.order.map((i) => seq.indexOf(p.choices[i]));
    assert.ok(placed.every((x, i) => x >= 0 && (i === 0 || x > placed[i - 1])), "order follows the sequence");
    assert.equal(p.a.order.length, p.choices.length);
    return null;
  },
  "hl.nutrient": (p, d) => {
    const pick = p.choices[p.a.index];
    if (d.mode === "food") { assert.ok(NUTR[d.nutrient].src.includes(pick)); p.choices.forEach((c, i) => i !== p.a.index && assert.ok(NUTR[d.nutrient].poor.includes(c))); }
    else if (d.mode === "name") assert.equal(pick, d.nutrient);
    else assert.ok(/./.test(pick) && !p.choices.some((c, i) => i !== p.a.index && c === pick));
    return null;
  },
  "hl.plate": (p, d) => {
    assert.equal(p.choices[p.a.index], GROUP[d.group]);
    if (d.mode === "missing") {
      assert.ok(!d.present.includes(d.group));
      p.choices.forEach((c, i) => { if (i !== p.a.index) assert.ok(d.present.map((g) => GROUP[g]).includes(c), "distractors are groups in the meal"); });
    }
    return null;
  },
  "hl.label": (p, d) => {
    if (d.mode === "cal") return d.ask ? NUM((d.ask === "fat" ? 9 : 4) * d.g) : NUM((9 * d.fat + 4 * d.carbs + 4 * d.protein) * d.servings);
    if (d.mode === "pct") {
      const cal = 9 * d.fat + 4 * d.carbs + 4 * d.protein;
      const part = { fat: 9 * d.fat, carbs: 4 * d.carbs, protein: 4 * d.protein, "carbs+protein": 4 * (d.carbs + d.protein) }[d.ask];
      return NUM(rnd((part / cal) * 100));
    }
    if (d.mode === "dv") return d.ask === "amount" ? NUM(rnd((d.pct / 100) * DVT[d.k], 1), 0.06) : NUM(rnd(((d.amt * d.servings) / DVT[d.k]) * 100));
    if (d.mode === "servings") {
      if (d.level === 1) return NUM(d.cal * d.spc);
      if (d.level <= 3) return NUM(rnd(d.per * d.eat, 1));
      if (d.level === 4) return NUM(d.total / d.size);
      return NUM(rnd((d.ate / d.size) * d.per, 1));
    }
    return NUM(total(d.foods.map(([f, c, pr], i) => (9 * f + 4 * c + 4 * pr) * d.servs[i])));
  },
  "hl.water": (p, d) => NUM({ sum: () => total(d.parts), more: () => d.goal - d.had, oz: () => d.cups * 8, bottle: () => (d.bottle * d.n) / 8 }[d.mode]()),
  "hl.sleep": (p, d) => {
    if (d.mode === "child" || d.ask === "night") return NUM(sleepMin(d.bed, d.wake) / 60);
    if (d.mode === "range") {
      const ok = d.kids.filter((k) => { const m = sleepMin(k.bed, k.wake); return m >= 540 && m <= 720; });
      assert.equal(ok.length, 1, "exactly one child in range");
      return CHOICE(ok[0].nm);
    }
    if (d.ask === "total") return NUM(total(d.nights));
    if (d.ask === "avg") return NUM(rnd(total(d.nights) / 7, 1));
    return NUM(d.target * 5 - total(d.school));
  },
  "hl.heart": (p, d) => {
    if (d.mode === "pulse") return NUM(d.beats * (60 / d.sec));
    if (d.mode === "max") return NUM(d.ask === "max" ? 220 - d.age : d.ask === "age" ? 220 - d.max : rnd(((220 - d.age) * d.pct) / 100));
    if (d.mode === "zone") {
      const mx = 220 - d.age;
      if (d.ask === "where") return CHOICE(d.bpm < mx * 0.5 ? "Below the zone" : d.bpm > mx * 0.7 ? "Above the zone" : "Inside the zone");
      return NUM(rnd((mx * d.pct) / 100));
    }
    if (d.ask === "hrr") return NUM(d.max - d.rest);
    if (d.ask === "hrr2") return NUM(220 - d.age - d.rest);
    return NUM(rnd(d.rest + ((220 - d.age - d.rest) * d.pct) / 100));
  },
  "hl.bmi": (p, d) => {
    if (d.kg !== undefined) return NUM(rnd(d.kg / (d.h * d.h), 1), 0.06);
    return NUM(rnd((703 * d.lb) / (d.inch * d.inch), 1), 0.06);
  },
  "hl.activity": (p, d) => {
    if (d.mode === "adult") {
      if (d.ask === "left") return NUM(150 - d.mod);
      if (d.ask === "eq") return NUM(d.mod + 2 * d.vig);
      return NUM(Math.max(0, 150 - total(d.ms) - 2 * total(d.vs)));
    }
    if (d.ask === "sum") return NUM(total(d.mins));
    if (d.ask === "more") return NUM(60 - total(d.mins));
    if (d.ask === "week") return NUM(total(d.mins));
    return NUM(d.mins.filter((m) => m >= 60).length);
  },
  "hl.screen": (p, d) => {
    const t = total(d.mins);
    if (d.ask === "days") return NUM(total(d.mins.slice(0, d.n)));
    if (d.ask === "hours") { assert.equal(t % 60, 0); return NUM(t / 60); }
    if (d.ask === "avg") { assert.equal(t % 7, 0); return NUM(t / 7); }
    assert.ok(t - d.plan * 60 > 0); return NUM(t - d.plan * 60);
  },
  "hl.score": (p, d) => {
    const sp = d.sport;
    if (sp === "soccer") return NUM({ team: () => total(d.goals), both: () => total(d.goals), margin: () => d.goals[0] - d.goals[1], second: () => d.fin - d.half, season: () => total(d.games) }[d.ask]());
    if (sp === "baseball") {
      if (d.ask === "total") return NUM(total(d.row));
      const [A, B] = d.rows.map(total);
      assert.notEqual(A, B);
      return d.ask === "winner" ? CHOICE(A > B ? d.teams[0] : d.teams[1]) : NUM(Math.abs(A - B));
    }
    if (sp === "stats") {
      if (d.ask === "pct") return NUM(rnd((100 * d.made) / d.att));
      if (d.ask === "avg") return NUM(rnd(d.h / d.ab, 3), 0.0006);
      if (d.ask === "ppg") return NUM(rnd(total(d.pts) / d.pts.length, 1), 0.06);
      return NUM(rnd((100 * (d.m1 + d.m2)) / (d.a1 + d.a2)));
    }
    if (d.ask === "players") return NUM(total(d.counts.map((c) => score("basketball", c))));
    if (d.ask === "team") {
      if (sp === "football" && d.counts.pat !== undefined) assert.ok(d.counts.pat + (d.counts.two || 0) <= d.counts.td, "one conversion per TD");
      if (sp === "rugby" && d.counts.con !== undefined) assert.ok(d.counts.con <= d.counts.try, "conversions <= tries");
      return NUM(score(sp, d.counts));
    }
    const [A, B] = d.counts.map((c) => score(sp, c));
    assert.notEqual(A, B);
    return NUM(Math.abs(A - B));
  },
  "hl.tennis": (p, d) => {
    let s = d.s0, r = d.r0;
    for (const w of d.pts) { assert.ok(!/Game/.test(tennis(s, r)), "no points after game end"); if (w === "S") s++; else r++; }
    return CHOICE(tennis(s, r));
  },
  "hl.epi": (p, d) => {
    if (d.mode === "rate") {
      if (d.ask === "diff") return NUM(rnd(Math.abs(d.c1 / d.n1 - d.c2 / d.n2) * 1000, 1), 0.06);
      const v = (d.cases / d.pop) * d.per;
      return d.round ? NUM(rnd(v, 1), 0.06) : NUM(v, 0.006);
    }
    if (d.mode === "prevalence") {
      if (d.ask === "flow") return NUM(rnd(((d.start + d.nw - d.rec - d.died) / d.pop) * 1000, 1), 0.06);
      if (d.ask === "pid") return NUM(d.inc * d.dur);
      return d.per === 1000 ? NUM((d.cases / d.pop) * 1000) : NUM(rnd((d.cases / d.pop) * 100, 1), 0.06);
    }
    if (d.mode === "incidence") {
      if (d.ask === "ci") return NUM(rnd((d.nw / (d.pop - d.existing)) * d.per, 1), 0.06);
      let py = 0; for (const [n, y] of d.groups) py += n * y;
      return NUM(rnd((d.nw / py) * 1000, 1), 0.06);
    }
    const re = d.a / (d.a + d.b), ru = d.c / (d.c + d.d);
    assert.ok(re > ru, "the question says the exposure raises the risk");
    const v = { re: re * 100, ru: ru * 100, rr: re / ru, rd: (re - ru) * 1000, or: (d.a * d.d) / (d.b * d.c) }[d.ask];
    return NUM(rnd(v, d.dp), d.dp === 1 ? 0.06 : 0.006);
  },
};

/* ------------------------------------------------------------ shape checks */
const TEXT_BAD = /NaN|undefined|\[object|Infinity/;
const dollarsBalanced = (s) => ((String(s).match(/(?<!\\)\$/g) || []).length % 2 === 0);
function texts(p) {
  return [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || []), p.unit || "", p.prompt || "", (p.a && p.a.display) || ""];
}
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
    assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate choice labels ${JSON.stringify(p.choices)}`);
  }
  if (p.a.kind === "choice") assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, `${where}: choice index`);
  if (p.a.kind === "multi") { assert.ok(p.a.indices.length >= 1 && p.a.indices.every((i) => Number.isInteger(i) && i >= 0 && i < p.choices.length)); assert.equal(new Set(p.a.indices).size, p.a.indices.length); }
  if (p.a.kind === "order") assert.deepEqual([...p.a.order].sort((a, b) => a - b), p.choices.map((_, i) => i), `${where}: order is a permutation`);
  if (p.a.kind === "num" || p.a.kind === "money") assert.ok(Number.isFinite(p.a.value), `${where}: finite value`);
  if (p.visual) {
    const t = p.visual.type;
    assert.ok(STD_VISUALS.has(t) || (t.startsWith("health-") && VISUALS[t]), `${where}: visual type ${t}`);
  }
}

/* ------------------------------------------------------------ tests */
test("subject metadata and skill list", () => {
  assert.equal(SUBJECT.id, "health");
  const cats = new Set(SUBJECT.categories.map((c) => c.id));
  assert.deepEqual([...cats], ["nutrition", "body", "fitness", "sports", "safety", "mind", "choices"]);
  const ids = new Set();
  for (const s of SKILLS) {
    assert.ok(s.id.startsWith("hl-"), s.id);
    assert.ok(!ids.has(s.id), "duplicate id " + s.id); ids.add(s.id);
    assert.ok(GRADES.some((g) => g.id === s.grade), "grade " + s.grade);
    assert.ok(cats.has(s.category), "category " + s.category);
    assert.ok(s.gen.startsWith("hl.") && GENERATORS[s.gen], "gen " + s.gen);
    assert.ok(s.name && s.topic, s.id);
  }
  for (const g of GRADES) assert.ok(SKILLS.filter((s) => s.grade === g.id).length >= 4, `grade ${g.id} has >= 4 skills`);
  for (const c of cats) assert.ok(SKILLS.some((s) => s.category === c), "category used " + c);
  for (const [id, g] of Object.entries(GENERATORS)) { assert.ok(id.startsWith("hl.")); assert.equal(typeof g.gen, "function"); }
});

test("banks are well formed", () => {
  for (const [k, b] of Object.entries(BANKS)) {
    assert.ok(b.lesson && b.hint && b.items.length >= 6, k);
    for (const it of b.items) { assert.ok(it[0] && it[1] && it[3], k); assert.ok(it[2].length >= 3, k + " needs 3+ distractors"); assert.ok(!it[2].includes(it[1]), k); assert.equal(new Set(it[2]).size, it[2].length, k); }
  }
  for (const [k, st] of Object.entries(SETS)) { assert.equal(new Set(st.items.map((i) => i[0])).size, st.items.length, k + " unique names"); for (const it of st.items) assert.ok(st.cats[it[1]], k + " cat " + it[1]); }
  for (const [k, o] of Object.entries(ORDERS)) for (const it of o.items) { assert.ok(it.seq.length >= 3); assert.equal(new Set(it.seq).size, it.seq.length, k); }
  assert.ok(FOODS.length >= 40);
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
  for (const s of SKILLS) {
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
        const where = `${s.id} L${level} seed ${seed}: ${p.q.slice(0, 90)}`;
        if (exp.kind === "choice") { assert.equal(p.a.kind, "choice", where); assert.equal(p.choices[p.a.index], exp.label, where); assert.equal(p.choices.filter((c) => c === exp.label).length, 1, where); }
        else if (exp.kind === "money") { assert.equal(p.a.kind, "money", where); assert.ok(close(p.a.value, exp.v, 0.005), `${where}: ${p.a.value} vs ${exp.v}`); }
        else { assert.equal(p.a.kind, "num", where); assert.ok(close(p.a.value, exp.v, exp.tol), `${where}: got ${p.a.value}, expected ${exp.v}`); }
      }
      assert.ok(seen.size >= 3, `${s.id} L${level}: only ${seen.size} distinct problems`);
    }
  }
});

test("difficulty changes with level", () => {
  const avg = (id, level, f) => { const s = SKILLS.find((x) => x.id === id); let t = 0; for (let i = 0; i < 60; i++) t += f(GENERATORS[s.gen].gen(makeRng("lv" + i), level, s.params)); return t / 60; };
  assert.ok(avg("hl-2-basketball", 5, (p) => p.a.value) > avg("hl-2-basketball", 1, (p) => p.a.value));
  assert.ok(avg("hl-k-snacks", 4, (p) => p.choices.length) > avg("hl-k-snacks", 1, (p) => p.choices.length));
  assert.ok(avg("hl-pk-wash-hands", 5, (p) => p.choices.length) > avg("hl-pk-wash-hands", 1, (p) => p.choices.length));
  assert.ok(avg("hl-k-handwash-steps", 5, (p) => p.choices.length) > avg("hl-k-handwash-steps", 1, (p) => p.choices.length));
  // Different levels produce different kinds of question text for numeric generators.
  for (const s of SKILLS.filter((x) => !["hl.mc", "hl.order"].includes(x.gen))) {
    assert.ok(levelSignature(s, 1) !== levelSignature(s, 5), `${s.id}: level 1 and 5 look identical`);
  }
});
// A level "signature": question templates (digits masked), answer kinds, and the values of categorical data fields.
function levelSignature(s, level) {
  const qs = new Set(), kinds = new Set(), vals = {};
  for (let i = 0; i < 30; i++) {
    const p = GENERATORS[s.gen].gen(makeRng("sig" + i), level, s.params);
    qs.add(p.q.replace(/[\d.,]+/g, "#").slice(0, 50)); kinds.add(p.a.kind + (p.choices ? p.choices.length : ""));
    for (const [k, v] of Object.entries(p.data)) (vals[k] = vals[k] || new Set()).add(JSON.stringify(v));
  }
  const cat = Object.entries(vals).filter(([, v]) => v.size <= 6).map(([k, v]) => k + "=" + [...v].sort().join(",")).sort();
  return [[...qs].sort().join("/"), [...kinds].sort().join(","), cat.join(";")].join("#");
}

test("determinism", () => {
  for (const s of SKILLS) for (const level of [1, 3, 5]) {
    const a = GENERATORS[s.gen].gen(makeRng("det" + s.id), level, s.params);
    const b = GENERATORS[s.gen].gen(makeRng("det" + s.id), level, s.params);
    assert.deepEqual(a, b, s.id);
  }
});

test("custom visuals render SVG/HTML strings", () => {
  const used = new Map();
  for (const s of SKILLS) for (const level of LEVELS) for (let i = 0; i < 15; i++) {
    const p = GENERATORS[s.gen].gen(makeRng(`v${s.id}${level}${i}`), level, s.params);
    if (p.visual && p.visual.type.startsWith("health-")) used.set(p.visual.type + JSON.stringify(p.visual).length, p.visual);
  }
  const types = new Set([...used.values()].map((v) => v.type));
  for (const t of Object.keys(VISUALS)) assert.ok(t.startsWith("health-"), t);
  assert.ok(types.has("health-plate") && types.has("health-label"), "both visuals are used");
  for (const v of used.values()) {
    const out = VISUALS[v.type](v);
    assert.ok(typeof out === "string" && (out.startsWith("<svg") || out.startsWith("<div")), v.type);
    assert.ok(!/NaN|undefined|\[object/.test(out), v.type + " text");
  }
  for (const [t, f] of Object.entries(VISUALS)) { const out = f({}); assert.ok(out.startsWith("<svg") || out.startsWith("<div"), t + " with empty input"); }
});

test("engine check() accepts canonical answers (if engine/check.js exists)", async () => {
  let mod;
  try { mod = await import("../engine/check.js"); } catch { return; }
  if (!mod || typeof mod.check !== "function" || typeof mod.answerToInput !== "function") return;
  for (const s of SKILLS) for (const level of [1, 3, 5]) {
    const p = GENERATORS[s.gen].gen(makeRng("chk" + s.id + level), level, s.params);
    const res = mod.check(mod.answerToInput(p.a), p.a);
    assert.ok(res && res.ok, `${s.id} L${level}: check(answerToInput(a)) failed for ${JSON.stringify(p.a)}`);
  }
});
