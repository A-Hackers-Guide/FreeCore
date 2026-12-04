// Tests for subjects/study (Study skills & typing). Run from the app folder:
//   node --test "tests/study.test.mjs"
// Answers are recomputed independently from problem.data with code written separately here.
import test from "node:test";
import assert from "node:assert/strict";
import { SUBJECT, GENERATORS as ALL_GENERATORS, SKILLS as ALL_SKILLS, VISUALS, BANKS } from "../subjects/study/index.js";
import * as MORE from "../subjects/study/more.js";
// Skills/generators from more.js are tested in tests/study-more.test.mjs.
const SKILLS = ALL_SKILLS.filter((s) => !MORE.SKILLS.includes(s));
const GENERATORS = Object.fromEntries(Object.entries(ALL_GENERATORS).filter(([k]) => !(k in MORE.GENERATORS)));
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const SEEDS = 100;
const LEVELS = [1, 2, 3, 4, 5];
const ANSWER_KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const BASE_VISUALS = new Set(["table", "pattern"]);

/* ----------------------------------------------------- independent helpers */
const DAYN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const mlen = (y, m) => [31, leap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
// Zeller's congruence -> 0 = Sunday
function zeller(y, m, d) {
  if (m < 3) { m += 12; y -= 1; }
  const K = y % 100, J = Math.floor(y / 100);
  const h = (d + Math.floor((13 * (m + 1)) / 5) + K + Math.floor(K / 4) + Math.floor(J / 4) + 5 * J) % 7; // 0 = Saturday
  return (h + 6) % 7;
}
// finger by staggered column position
function fingerByPos(k) {
  const rows = ["`1234567890-=", "qwertyuiop[]", "asdfghjkl;'", "zxcvbnm,./"];
  const ri = rows.findIndex((r) => r.includes(k));
  let c = rows[ri].indexOf(k);
  if (ri === 0) c = Math.max(0, c - 1);
  return [0, 1, 2, 3, 3, 4, 4, 5, 6][c] ?? 7;
}
const FING = ["left pinky", "left ring finger", "left middle finger", "left index finger", "right index finger", "right middle finger", "right ring finger", "right pinky"];
const SC = { "copy the selected text": "Ctrl + C", "paste what you copied": "Ctrl + V", "cut the selected text": "Ctrl + X", "undo the last change": "Ctrl + Z",
  "select everything": "Ctrl + A", "save your work": "Ctrl + S", "redo a change you undid": "Ctrl + Y", "find a word on the page": "Ctrl + F", "print": "Ctrl + P",
  "open a new browser tab": "Ctrl + T", "close the current tab": "Ctrl + W", "make text bold": "Ctrl + B", "make text italic": "Ctrl + I",
  "reopen a tab you just closed": "Ctrl + Shift + T", "switch between open apps": "Alt + Tab" };
const isPrime = (x) => { if (x < 2) return false; for (let i = 2; i < x; i++) if (x % i === 0) return false; return true; };
const PROP = { even: (x) => x % 2 === 0, mult3: (x) => x % 3 === 0, mult4: (x) => x % 4 === 0, mult5: (x) => x % 5 === 0,
  square: (x) => { for (let i = 0; i * i <= x; i++) if (i * i === x) return true; return false; }, prime: isPrime };
function allPerms(a) { if (a.length <= 1) return [a]; const out = []; a.forEach((x, i) => { for (const p of allPerms([...a.slice(0, i), ...a.slice(i + 1)])) out.push([x, ...p]); }); return out; }
function says(st, A) {
  const kn = (i) => A[i];
  return ({ knight: () => kn(st.x), knave: () => !kn(st.x), same: () => kn(st.x) === kn(st.y), diff: () => kn(st.x) !== kn(st.y),
    both: () => !kn(st.x) && !kn(st.y), one: () => !(kn(st.x) && kn(st.y)), count: () => A.reduce((s, v) => s + (v ? 1 : 0), 0) === st.k })[st.t]();
}
function seqRef(kind, P, n) {
  const f = {
    arith: (i) => P.a + P.d * i, geom: (i) => P.a * Math.pow(P.k, i), halve: (i) => P.a / Math.pow(2, i), square: (i) => (P.s + i) * (P.s + i) + P.c,
    quad: (i) => P.A * (i + 1) * (i + 1) + P.B * (i + 1) + P.C,
    inter: (i) => (i % 2 ? P.b + P.e * ((i - 1) / 2) : P.a + P.d * (i / 2)),
    alt: (i) => P.a + Math.ceil(i / 2) * P.d1 + Math.floor(i / 2) * P.d2,
    fib: (i) => (i === 0 ? P.a : i === 1 ? P.b : f.fib(i - 1) + f.fib(i - 2)),
    affine: (i) => (i === 0 ? P.a : P.k * f.affine(i - 1) + P.c),
  };
  return Array.from({ length: n }, (_, i) => f[kind](i));
}

const CH = (raw) => ({ kind: "choice", raw });
const CHL = (label) => ({ kind: "choice", label });
const NUM = (value) => ({ kind: "num", value });

const SOLVE = {
  "sk.keyFind": (p, d) => { assert.deepEqual(p.visual.highlight, [d.letter]); return CH(d.letter); },
  "sk.homeRow": (p, d) => {
    if (d.mode === "bump") return CH(/right index/.test(p.q) ? "j" : "f");
    if (d.mode === "fingerOn") { assert.equal(fingerByPos(d.key), d.finger); return CH(FING[fingerByPos(d.key)]); }
    if (d.mode === "homeOf") { const k = "asdfjkl;".split("").find((x) => fingerByPos(x) === d.finger); return CH(k); }
    if (d.mode === "isHome") { const hits = d.opts.filter((k) => "asdfghjkl;'".includes(k)); assert.equal(hits.length, 1); return CH(hits[0]); }
    return { kind: "multi", indices: d.opts.map((k, i) => ("asdfghjkl;'".includes(k) ? i : -1)).filter((i) => i >= 0) };
  },
  "sk.finger": (p, d) => { assert.deepEqual(p.visual.highlight, [d.key]); return CH(FING[fingerByPos(d.key)]); },
  "sk.shortcut": (p, d) => { assert.equal(SC[d.action], d.keys); return CH(d.mode === "keys" ? SC[d.action] : d.action); },
  "sk.typePhrase": (p, d) => {
    assert.ok(p.q.includes(d.phrase) && !/[$*_`]/.test(d.phrase), "phrase shown and safe");
    if (d.stage === "home") assert.match(d.phrase, /^[asdfghjkl;' ]+$/);
    if (d.stage === "homeTop") assert.match(d.phrase, /^[qwertyuiopasdfghjkl;' ]+$/);
    assert.equal(p.a.spell, true);
    return { kind: "text", value: d.phrase };
  },
  "sk.wpm": (p, d) => { const v = (d.chars / 5 - d.errors) / (d.secs / 60); assert.ok(Number.isInteger(v) && v > 0, `wpm ${v}`); return NUM(v); },
  "sk.accuracy": (p, d) => {
    if (d.mode === "acc") return NUM(Math.round(((d.T - d.E) * 100) / d.T * 1e9) / 1e9);
    if (d.mode === "err") return NUM(d.T - (d.T * d.acc) / 100);
    assert.ok(d.e1 <= d.t1 && d.e2 <= d.t2);
    return NUM((100 * (d.t1 + d.t2 - d.e1 - d.e2)) / (d.t1 + d.t2));
  },
  "sk.calendar": (p, d) => {
    if (d.mode === "dayAfter") { let x = d.s; for (let i = 0; i < Math.abs(d.delta); i++) x = (x + Math.sign(d.delta) + 7) % 7; return CH(DAYN[x]); }
    if (d.mode === "weekday") {
      assert.equal(p.visual.year, d.year); assert.equal(p.visual.month, d.month);
      if (d.ask === "dow") return CH(DAYN[zeller(d.year, d.month, d.d)]);
      if (d.ask === "nth") { const hits = []; for (let x = 1; x <= mlen(d.year, d.month); x++) if (zeller(d.year, d.month, x) === d.w) hits.push(x); return NUM(hits[d.k - 1]); }
      const nm = d.month % 12 + 1, ny = d.month === 12 ? d.year + 1 : d.year;
      return CH(DAYN[zeller(ny, nm, 1)]);
    }
    let cnt = 0, y = d.y, m = d.m1, dd = d.d1;
    while (!(m === d.m2 && dd === d.d2)) { dd++; if (dd > mlen(y, m)) { dd = 1; m++; } cnt++; assert.ok(cnt < 400); }
    return NUM(cnt);
  },
  "sk.schedule": (p, d) => {
    const end = d.start + d.durs.reduce((a, b) => a + b, 0);
    let h = Math.floor(end / 60); while (h > 12) h -= 12; if (h === 0) h = 12;
    return { kind: "time", h, m: end - Math.floor(end / 60) * 60 };
  },
  "sk.backPlan": (p, d) => {
    const total = d.days.reduce((a, b) => a + b, 0);
    const work = (x) => !d.weekdays || (zeller(d.year, d.month, x) % 6 !== 0);
    const s = p.a.value;
    assert.ok(s >= 1 && s < d.due && work(s), "start is a working day before the due date");
    let c = 0; for (let x = s; x < d.due; x++) if (work(x)) c++;
    assert.equal(c, total, "working days from start to the day before due");
    return NUM(s);
  },
  "sk.spaced": (p, d) => {
    const days = []; let day = d.start;
    for (let i = 0; i < 12; i++) { day += d.g0 * Math.pow(d.f, i); days.push(day); }
    if (d.mode === "count") return NUM(days.filter((x) => x <= d.D).length);
    return NUM(days[d.k - 1]);
  },
  "sk.timeMath": (p, d) => {
    switch (d.kind) {
      case "total": return NUM(d.n * (d.W + d.B) - d.B);
      case "fit": { let s = 0; while ((s + 1) * d.W + s * d.B <= d.T) s++; assert.ok(s >= 1); return NUM(s); }
      case "minutes": return NUM(5 * d.a + 2 * d.b);
      case "hours": return NUM((5 * d.a + 2 * d.b) / 60);
      case "solve": return NUM((d.H * 60 - 2 * d.b) / 5);
      case "perMark": return NUM((d.M - d.R1 - d.R2) / d.T);
      case "question": return NUM(d.k * (d.M - d.R1 - d.R2) / d.T);
      case "credit": { const C = d.credits.reduce((a, b) => a + b, 0); return NUM(C * d.H + (d.withClass ? C : 0)); }
    }
    throw new Error("unknown timeMath kind " + d.kind);
  },
  "sk.elimination": (p, d) => {
    const lastA = d.a % 10, lastB = d.b % 10, digit = (lastA * lastB) % 10;
    const lo = d.b < 10 ? (d.a - lastA) * d.b : (d.a - lastA) * (d.b - lastB);
    const hi = d.b < 10 ? (d.a - lastA + 10) * d.b : (d.a - lastA + 10) * (d.b - lastB + 10);
    assert.ok(lo < d.a * d.b && d.a * d.b < hi);
    const out = d.opts.map((v) => v % 10 !== digit || v < lo || v > hi);
    assert.equal(d.opts.filter((v) => v === d.a * d.b).length, 1, "true product present once");
    assert.equal(out[d.opts.indexOf(d.a * d.b)], false, "true product survives");
    if (d.mode === "choice") { assert.equal(out.filter((x) => !x).length, 1, "only one survivor"); return CHL(String(d.a * d.b)); }
    return { kind: "multi", indices: out.map((x, i) => (x ? i : -1)).filter((i) => i >= 0) };
  },
  "sk.sequence": (p, d) => {
    const t = seqRef(d.kind, d.P, d.shown.length + 1);
    assert.deepEqual(t.slice(0, -1), d.shown, "shown terms follow the rule");
    assert.ok(Number.isInteger(t[t.length - 1]));
    return NUM(t[t.length - 1]);
  },
  "sk.letterPattern": (p, d) => {
    const items = p.visual.items;
    assert.equal(items[items.length - 1], "?"); assert.equal(items.length, d.len + 1);
    items.slice(0, -1).forEach((it, i) => assert.equal(it, d.map[d.unit[i % d.unit.length]]));
    return CH(d.map[d.unit[d.len % d.unit.length]]);
  },
  "sk.analogy": (p, d) => { assert.ok(p.q.includes(d.a) && p.q.includes(d.c)); return CH(d.d); },
  "sk.oddOne": (p, d) => {
    if (d.prop) {
      const fails = d.items.filter((x) => !PROP[d.prop](x));
      assert.equal(fails.length, 1, `exactly one item breaks ${d.prop}: ${d.items}`);
      return CHL(String(fails[0]));
    }
    assert.notEqual(d.group, d.oddCat);
    return CHL(d.odd);
  },
  "sk.deduction": (p, d) => {
    const n = d.names.length;
    const ok = (s, c) => (c.t === "pos" ? s[c.p] === c.x : c.t === "neg" ? s[c.p] !== c.x : s[c.p] === c.x || s[c.q] === c.x);
    const sols = allPerms([...Array(n).keys()]).filter((s) => d.clues.every((c) => ok(s, c)));
    assert.equal(sols.length, 1, "logic grid has exactly one solution");
    assert.deepEqual(sols[0], d.sol);
    return CH(d.names[sols[0].indexOf(d.ask)]);
  },
  "sk.knights": (p, d) => {
    const all = []; for (let m = 0; m < 2 ** d.n; m++) all.push(Array.from({ length: d.n }, (_, i) => Boolean((m >> i) & 1)));
    const good = all.filter((A) => d.stmts.every((st) => says(st, A) === A[st.s]));
    assert.equal(good.length, 1, "knights puzzle has exactly one solution");
    if (d.n === 2) return CH(good[0]);
    assert.ok(good[0].some(Boolean));
    return { kind: "multi", indices: good[0].map((v, i) => (v ? i : -1)).filter((i) => i >= 0) };
  },
  "sk.factOpinion": (p, d) => {
    if (p.a.kind === "choice") { assert.deepEqual(p.choices, ["Fact", "Opinion"]); return CH(d.labels[0]); }
    assert.deepEqual(p.choices, d.statements);
    assert.ok(d.labels.includes("Fact") && d.labels.includes("Opinion"));
    return { kind: "multi", indices: d.labels.map((l, i) => (l === "Opinion" ? i : -1)).filter((i) => i >= 0) };
  },
  "sk.sortSteps": (p, d) => {
    for (let i = 1; i < d.idx.length; i++) assert.ok(d.idx[i] > d.idx[i - 1]);
    return { kind: "order", labels: p.steps.map((s) => s.replace(/^\d+\. /, "")) };
  },
  "sk.bank": (p, d) => {
    const item = BANKS[d.bank].items.find((it) => it[0] === p.q);
    assert.ok(item, "question comes from the bank");
    assert.ok(d.opts.every((o) => o === item[1] || item[2].includes(o)), "options come from the item");
    return CH(item[1]);
  },
};

/* ------------------------------------------------------------------ utils */
function textsOf(p) {
  const out = [["q", p.q], ...p.hints.map((h, i) => [`hint${i}`, h]), ...p.steps.map((s, i) => [`step${i}`, s])];
  if (p.choices) p.choices.forEach((c, i) => out.push([`choice${i}`, c]));
  for (const k of ["prompt", "unit"]) if (p[k]) out.push([k, p[k]]);
  return out;
}
const BAD = /NaN|undefined|\[object|Infinity/;
const stripCode = (s) => s.replace(/^```[\s\S]*?^```/gm, "");
const dollarsBalanced = (s) => (stripCode(s).replace(/\\\$/g, "").match(/\$/g) || []).length % 2 === 0;

let check = null, answerToInput = null;
try {
  const mod = await import("../engine/check.js");
  if (typeof mod.check === "function" && typeof mod.answerToInput === "function") { check = mod.check; answerToInput = mod.answerToInput; }
} catch { /* checker not written yet */ }

/* ------------------------------------------------------------------ tests */
test("subject and skill table are well formed", () => {
  assert.equal(SUBJECT.id, "study");
  const cats = new Set(SUBJECT.categories.map((c) => c.id));
  assert.equal(cats.size, 6);
  const grades = new Set(GRADES.map((g) => g.id)), ids = new Set();
  for (const s of SKILLS) {
    assert.ok(!ids.has(s.id), `duplicate skill id ${s.id}`); ids.add(s.id);
    assert.match(s.id, /^sk-/);
    assert.match(s.gen, /^sk\./);
    assert.ok(grades.has(s.grade), `${s.id} grade ${s.grade}`);
    assert.ok(cats.has(s.category), `${s.id} category ${s.category}`);
    assert.ok(s.name && s.topic, `${s.id} name/topic`);
    assert.ok(GENERATORS[s.gen], `${s.id} generator exists`);
    assert.ok(SOLVE[s.gen], `${s.id} has an independent solver`);
    const g = GENERATORS[s.gen];
    const lesson = typeof g.lesson === "function" ? g.lesson(s.params || {}) : g.lesson;
    assert.ok(typeof lesson === "string" && lesson.length > 80 && !BAD.test(lesson) && dollarsBalanced(lesson), `${s.id} lesson`);
  }
  for (const g of GRADES) assert.ok(SKILLS.filter((s) => s.grade === g.id).length >= 3, `grade ${g.id} has >= 3 skills`);
  for (const c of cats) assert.ok(SKILLS.some((s) => s.category === c), `category ${c} used`);
  for (const id of Object.keys(GENERATORS)) assert.ok(SKILLS.some((s) => s.gen === id), `generator ${id} used`);
});

test("custom visuals render SVG strings", () => {
  for (const [type, fn] of Object.entries(VISUALS)) assert.match(type, /^study-/);
  const k = VISUALS["study-keyboard"]({ highlight: ["f", ";"], zones: true });
  const c = VISUALS["study-calendar"]({ year: 2026, month: 2, highlight: [14], marks: { 14: "Due" } });
  for (const s of [k, c, VISUALS["study-keyboard"]({}), VISUALS["study-calendar"]({ year: 2028, month: 12 })]) {
    assert.ok(typeof s === "string" && (s.startsWith("<svg") || s.startsWith("<div")) && !BAD.test(s));
  }
  assert.ok(c.includes(">28<") && !c.includes(">29<"), "Feb 2026 has 28 days");
});

for (const s of SKILLS) {
  test(`${s.id}: answers and shape`, () => {
    const G = GENERATORS[s.gen], solve = SOLVE[s.gen], sigs = {};
    let checked = 0;
    for (const level of LEVELS) {
      sigs[level] = new Set();
      const distinct = new Set();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const p = G.gen(makeRng(`${s.id}:${level}:${seed}`), level, s.params || {});
        const where = `${s.id} L${level} seed ${seed}`;
        assert.ok(typeof p.q === "string" && p.q.trim(), `${where}: q`);
        assert.ok(Array.isArray(p.hints) && p.hints.length >= 2 && p.hints.every((h) => typeof h === "string" && h.trim()), `${where}: hints`);
        assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.trim()), `${where}: steps`);
        assert.ok(p.data && typeof p.data === "object", `${where}: data`);
        assert.ok(p.a && ANSWER_KINDS.has(p.a.kind), `${where}: answer kind ${p.a && p.a.kind}`);
        for (const [k, t] of textsOf(p)) {
          assert.ok(!BAD.test(t), `${where}: bad text in ${k}: ${t}`);
          assert.ok(dollarsBalanced(t), `${where}: unbalanced $ in ${k}: ${t}`);
        }
        for (const [k, v] of Object.entries(p)) assert.notEqual(v, undefined, `${where}: undefined key ${k}`);
        if (p.visual) {
          const t = p.visual.type;
          assert.ok(BASE_VISUALS.has(t) || VISUALS[t], `${where}: visual type ${t}`);
          assert.ok(!/NaN|null|undefined/.test(JSON.stringify(p.visual)), `${where}: visual values`);
          if (VISUALS[t]) { const svg = VISUALS[t](p.visual); assert.ok(svg.startsWith("<svg") && !BAD.test(svg), `${where}: svg`); }
        }
        if (p.choices) {
          assert.ok(p.choices.length >= 2 && p.choices.length <= 6, `${where}: 2-6 choices`);
          assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate labels ${p.choices}`);
          if (s.grade === "prek" || s.grade === "k") assert.ok(p.choices.length <= 5, `${where}: few choices for young learners`);
        }
        const sol = solve(p, p.data, s);
        assert.equal(p.a.kind, sol.kind, `${where}: kind`);
        if (sol.kind === "choice") {
          assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, `${where}: index range`);
          if (sol.raw !== undefined) {
            const keys = p.data.opts.map((o) => JSON.stringify(o));
            assert.equal(keys.length, p.choices.length);
            assert.equal(new Set(keys).size, keys.length, `${where}: duplicate options`);
            const want = JSON.stringify(sol.raw);
            assert.equal(keys.filter((k) => k === want).length, 1, `${where}: correct option exactly once (${want})`);
            assert.equal(keys[p.a.index], want, `${where}: index -> correct (${want})`);
          } else {
            assert.equal(p.choices.filter((c) => c === sol.label).length, 1, `${where}: correct label exactly once`);
            assert.equal(p.choices[p.a.index], sol.label, `${where}: index -> ${sol.label}`);
          }
        } else if (sol.kind === "num") {
          assert.ok(Number.isFinite(p.a.value), `${where}: finite`);
          assert.equal(p.a.value, sol.value, `${where}: value`);
        } else if (sol.kind === "multi") {
          assert.ok(p.a.indices.length >= 1 && p.a.indices.every((i) => Number.isInteger(i) && i >= 0 && i < p.choices.length), `${where}: multi indices valid`);
          assert.equal(new Set(p.a.indices).size, p.a.indices.length);
          assert.deepEqual([...p.a.indices].sort((a, b) => a - b), sol.indices, `${where}: multi`);
        } else if (sol.kind === "order") {
          assert.deepEqual([...p.a.order].sort((a, b) => a - b), p.choices.map((_, i) => i), `${where}: order is a permutation`);
          assert.deepEqual(p.a.order.map((i) => p.choices[i]), sol.labels, `${where}: order`);
        } else if (sol.kind === "text") {
          assert.deepEqual(p.a.accept, [sol.value], `${where}: text`);
        } else if (sol.kind === "time") {
          assert.ok(p.a.h >= 1 && p.a.h <= 12 && p.a.m >= 0 && p.a.m < 60);
          assert.deepEqual([p.a.h, p.a.m], [sol.h, sol.m], `${where}: time`);
        }
        if (check && seed <= 10) {
          const res = check(answerToInput(p.a), p.a);
          assert.ok(res && res.ok, `${where}: checker accepts ${JSON.stringify(p.a)} -> ${answerToInput(p.a)}`);
          checked++;
        }
        sigs[level].add(JSON.stringify(p.data));
        distinct.add(JSON.stringify([p.q, p.choices || null]));
      }
      assert.ok(distinct.size >= 3, `${s.id} L${level}: only ${distinct.size} distinct problems`);
    }
    assert.ok([...sigs[5]].some((x) => !sigs[1].has(x)), `${s.id}: level 5 problems differ from level 1`);
  });
}

test("generators are deterministic for a seed", () => {
  for (const s of SKILLS) for (const level of [1, 3, 5]) {
    const a = GENERATORS[s.gen].gen(makeRng(`det:${s.id}:${level}`), level, s.params || {});
    const b = GENERATORS[s.gen].gen(makeRng(`det:${s.id}:${level}`), level, s.params || {});
    assert.deepEqual(a, b, `${s.id} L${level}`);
  }
});
