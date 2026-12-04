// Tests for subjects/study/more.js (extra study-skills content), the study glossary and the ELA glossary.
//   node --test tests/study-more.test.mjs
// Every answer is recomputed independently from problem.data with code written separately here
// (own alphabet comparison, own calendar maths, brute-force logic models, brute-force subset search...).
import test from "node:test";
import assert from "node:assert/strict";
import * as MORE from "../subjects/study/more.js";
import { MBANKS } from "../subjects/study/more-banks.js";
import { GLOSSARY as SGLOSS } from "../subjects/study/glossary.js";
import { SUBJECT, SKILLS as ALL_STUDY, GENERATORS as ALL_GEN, VISUALS } from "../subjects/study/index.js";
import * as ELA from "../subjects/ela/index.js";
import { GLOSSARY as EGLOSS } from "../subjects/ela/glossary.js";
import { glossaryProblems, termsFor } from "../engine/vocab.js";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";
import { renderVisual } from "../engine/visual.js";

const SEEDS = 100, LEVELS = [1, 2, 3, 4, 5];
const BAD = /NaN|undefined|\[object|Infinity/;
const dollarsBalanced = (s) => (s.replace(/\\\$/g, "").match(/\$/g) || []).length % 2 === 0;
const CH = (raw) => ({ kind: "choice", raw }), CHL = (label) => ({ kind: "choice", label }), NUM = (value, tol = 0) => ({ kind: "num", value, tol });

/* ------------------------------------------------------------ independent helpers */
const lexLess = (a, b) => { for (let i = 0; i < Math.min(a.length, b.length); i++) if (a.charCodeAt(i) !== b.charCodeAt(i)) return a.charCodeAt(i) < b.charCodeAt(i); return a.length < b.length; };
const lexSort = (arr) => arr.slice().sort((a, b) => (lexLess(a, b) ? -1 : lexLess(b, a) ? 1 : 0));
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const monthLen = (y, m) => [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
function zeller(y, m, d) { if (m < 3) { m += 12; y -= 1; } const K = y % 100, J = Math.floor(y / 100); return ((d + Math.floor((13 * (m + 1)) / 5) + K + Math.floor(K / 4) + Math.floor(J / 4) + 5 * J) % 7 + 6) % 7; } // 0 = Sunday
function addDays(y, m, d, n) { for (let i = 0; i < n; i++) { d++; if (d > monthLen(y, m)) { d = 1; m++; if (m > 12) { m = 1; y++; } } } return [y, m, d]; }
const to12 = (t) => ({ h: ((Math.floor(t / 60) + 11) % 12) + 1, m: t % 60 });
const LEFT = new Set("`12345qwertasdfgzxcvb".split("")), RIGHT = new Set("67890-=yuiop[]hjkl;'nm,./".split(""));
const ROWS = ["`1234567890-=", "qwertyuiop[]", "asdfghjkl;'", "zxcvbnm,./"], RN = ["number row", "top row", "home row", "bottom row"];
const rowIdx = (k) => ROWS.findIndex((r) => r.indexOf(k) >= 0);
const firstLetters = (arr) => arr.map((w) => w.trim()[0].toUpperCase()).join("");
const allSubsets = (arr) => { const out = [[]]; for (const x of arr) { const n = out.length; for (let i = 0; i < n; i++) out.push([...out[i], x]); } return out; };
const total = (a) => a.reduce((s, x) => s + x, 0);

// categorical logic: a model is the list of nonempty regions; region = [inA, inB, inC]
const REGIONS = []; for (const a of [0, 1]) for (const b of [0, 1]) for (const c of [0, 1]) REGIONS.push([a, b, c]);
function holds(st, nonempty) {
  const xs = nonempty.filter((g) => g[st.x]);
  if (st.t === "all") return xs.every((g) => g[st.y]);
  if (st.t === "no") return xs.every((g) => !g[st.y]);
  if (st.t === "some") return xs.some((g) => g[st.y]);
  if (st.t === "someNot") return xs.some((g) => !g[st.y]);
  throw new Error("statement type " + st.t);
}
function validRef(prem, concl) {
  const verdict = (needImport) => {
    let sat = false, ok = true;
    for (const sub of allSubsets(REGIONS)) {
      if (needImport && ![0, 1, 2].every((t) => sub.some((g) => g[t]))) continue;
      if (!prem.every((p) => holds(p, sub))) continue;
      sat = true; if (!holds(concl, sub)) ok = false;
    }
    return sat ? ok : "unsat";
  };
  const a = verdict(false), b = verdict(true);
  assert.equal(a, b, "validity must not depend on existential import");
  assert.notEqual(a, "unsat");
  return a;
}
const STXT = (s, T) => ({ all: `All ${T[s.x]} are ${T[s.y]}.`, no: `No ${T[s.x]} are ${T[s.y]}.`, some: `Some ${T[s.x]} are ${T[s.y]}.`, someNot: `Some ${T[s.x]} are not ${T[s.y]}.` })[s.t];

/* --------------------------------------------------------------------- solvers */
const SOLVE = {
  "sk.abcOrder": (p, d) => {
    if (d.mode === "next" || d.mode === "before") {
      const code = d.mode === "next" ? d.start + d.len : d.start - 1;
      for (let i = 0; i < d.len; i++) assert.ok(p.q.includes(String.fromCharCode(65 + d.start + i)));
      return CH(String.fromCharCode(65 + code));
    }
    const ws = d.words;
    assert.equal(new Set(ws).size, ws.length);
    if (d.depth) { const pre = ws[0].slice(0, d.depth); assert.ok(ws.every((w) => w.startsWith(pre) && w.length > d.depth)); assert.equal(new Set(ws.map((w) => w[d.depth])).size, ws.length, "distinct letters at the deciding position"); }
    else assert.equal(new Set(ws.map((w) => w[0])).size, ws.length);
    const s = lexSort(ws);
    if (p.a.kind === "order") { assert.deepEqual(p.choices, ws); return { kind: "order", labels: s }; }
    return CH(d.last ? s[s.length - 1] : s[0]);
  },
  "sk.guideWords": (p, d) => {
    if (d.mode === "pick") {
      assert.ok(lexLess(d.g1, d.word) && lexLess(d.word, d.g2));
      for (const o of d.opts) if (o !== d.word) assert.ok(lexLess(o, d.g1) || lexLess(d.g2, o), `${o} must be off the page ${d.g1}-${d.g2}`);
      return CH(d.word);
    }
    for (let i = 1; i < d.pages.length; i++) assert.ok(lexLess(d.pages[i - 1][1], d.pages[i][0]));
    const hits = d.pages.map(([a, b], i) => (lexLess(a, d.word) && lexLess(d.word, b) ? i : -1)).filter((i) => i >= 0);
    assert.equal(hits.length, 1);
    return CH(hits[0]);
  },
  "sk.toc": (p, d) => {
    if (d.titles) {
      const { titles, starts, end } = d;
      for (let i = 1; i < starts.length; i++) assert.ok(starts[i] > starts[i - 1]);
      assert.ok(end >= starts[starts.length - 1]);
      if (d.ask === "start") return NUM(starts[d.k]);
      if (d.ask === "length") return NUM((d.k + 1 < starts.length ? starts[d.k + 1] : end + 1) - starts[d.k]);
      let k = -1; starts.forEach((s, i) => { if (s <= d.page) k = i; });
      assert.ok(k >= 0 && d.page <= end);
      return CHL(titles[k]);
    }
    const pagesOf = (e) => { const out = []; for (const [a, b] of e.pages) for (let x = a; x <= b; x++) out.push(x); return out; };
    const all = d.entries.flatMap(pagesOf); assert.equal(new Set(all).size, all.length, "index pages do not overlap");
    if (d.ask === "turn") { const mine = new Set(pagesOf(d.entries.find((e) => e.term === d.term))); const hits = d.opts.filter((x) => mine.has(x)); assert.equal(hits.length, 1); return CH(hits[0]); }
    if (d.ask === "topic") { const owners = d.entries.filter((e) => pagesOf(e).includes(d.page)); assert.equal(owners.length, 1); return CHL(owners[0].term); }
    return NUM(pagesOf(d.entries.find((e) => e.term === d.term)).length);
  },
  "sk.timetable": (p, d) => {
    const T = d.times;
    for (const col of T) for (let s = 1; s < col.length; s++) assert.ok(col[s] > col[s - 1], "bus moves forward in time");
    if (d.ask === "arrive") { const x = to12(T[d.k][d.b]); return { kind: "time", h: x.h, m: x.m }; }
    if (d.ask === "duration") return NUM(T[d.k][d.b] - T[d.k][d.a]);
    if (d.ask === "latest") {
      let best = -1; T.forEach((col, k) => { if (col[d.b] <= d.T && (best < 0 || col[d.a] > T[best][d.a])) best = k; });
      assert.ok(best >= 0);
      return CH(T[best][d.a]);
    }
    const next = T.map((col) => col[d.a]).filter((t) => t > d.X).sort((a, b) => a - b)[0];
    return NUM(next - d.X);
  },
  "sk.picSchedule": (p, d) => {
    const idx = { first: 0, last: d.items.length - 1, after: d.i + 1, before: d.i - 1, two: d.i + 2 }[d.ask];
    assert.ok(idx >= 0 && idx < d.items.length);
    return CH(d.items[idx]);
  },
  "sk.keyRow": (p, d) => {
    if (d.mode === "match") return CH(d.letter);
    if (d.mode === "row") return CHL(RN[rowIdx(d.key)].charAt(0).toUpperCase() + RN[rowIdx(d.key)].slice(1));
    if (d.mode === "same") { const hits = d.opts.filter((k) => k !== d.key && rowIdx(k) === rowIdx(d.key)); assert.equal(hits.length, 1); return CH(hits[0]); }
    if (d.mode === "oneHand") { const set = d.left ? LEFT : RIGHT; const hits = d.opts.filter((w) => [...w].every((c) => set.has(c))); assert.equal(hits.length, 1, `one-hand words in ${d.opts}`); return CH(hits[0]); }
    if (d.mode === "which") { const set = d.right ? RIGHT : LEFT; const hits = d.opts.filter((k) => set.has(k)); assert.equal(hits.length, 1); return CH(hits[0]); }
    assert.ok(LEFT.has(d.key) !== RIGHT.has(d.key));
    return CH(RIGHT.has(d.key) ? "Right hand" : "Left hand");
  },
  "sk.chartRead": (p, d) => {
    const v = d.values;
    switch (d.ask) {
      case "most": case "least": {
        const want = d.most === false || d.ask === "least" ? Math.min(...v) : Math.max(...v);
        assert.equal(v.filter((x) => x === want).length, 1, "unique extreme");
        return CH(d.labels[v.indexOf(want)]);
      }
      case "count": return d.pcts ? NUM((d.pcts[d.i] * d.N) / 100) : NUM(v[d.i]);
      case "value": return NUM(v[d.i]);
      case "more": case "diff":
        if (d.pcts) { assert.equal(total(d.pcts), 100); return NUM(Math.abs(d.pcts[d.i] - d.pcts[d.j]) * d.N / 100); }
        return NUM(Math.abs(v[d.i] - v[d.j]));
      case "total": return v ? NUM(total(v)) : NUM(d.a + d.b + d.ab + d.out);
      case "above": return NUM(v.filter((x) => x > d.V).length);
      case "not": return NUM(d.N - (d.pcts[d.i] * d.N) / 100);
      case "both": return NUM(d.ab);
      case "onlyA": return NUM(d.a);
      case "totalA": return NUM(d.a + d.ab);
      case "either": return NUM(d.a + d.b + d.ab);
      case "neither": return NUM(d.out);
      case "rise": { let bk = -1, bd = -Infinity, cnt = 0; for (let i = 0; i + 1 < v.length; i++) { const x = v[i + 1] - v[i]; if (x > bd) { bd = x; bk = i; cnt = 1; } else if (x === bd) cnt++; } assert.equal(cnt, 1); assert.ok(bd > 0); return CH(bk); }
      case "avg": return NUM(total(v) / v.length);
      case "pct": return NUM(((v[d.pb] - v[d.pa]) * 100) / v[d.pa]);
    }
    throw new Error("ask " + d.ask);
  },
  "sk.sortFilter": (p, d) => {
    if (d.items) {
      const m = (it) => (d.ask === "shape" ? it.name === d.name : d.ask === "color" ? it.color === d.color : it.name === d.name && it.color === d.color);
      return NUM(d.items.filter(m).length);
    }
    const R = d.rows;
    assert.equal(new Set(R.map((x) => x.val)).size, R.length);
    switch (d.ask) {
      case "cat": return NUM(R.filter((x) => x.cat === d.c).length);
      case "num": return NUM(R.filter((x) => x.val > d.V).length);
      case "both": return NUM(R.filter((x) => x.cat === d.c && x.val > d.V).length);
      case "sum": return NUM(total(R.filter((x) => x.cat === d.c).map((x) => x.val)));
      case "between": return NUM(R.filter((x) => x.val > d.lo && x.val < d.hi).length);
      case "max": { let best = R[0]; for (const x of R) if (d.most ? x.val > best.val : x.val < best.val) best = x; return CH(best.name); }
      case "rank": { const s = R.slice().sort((a, b) => (d.desc ? b.val - a.val : a.val - b.val)); return CH(s[d.k - 1].name); }
    }
    throw new Error("ask " + d.ask);
  },
  "sk.countdown": (p, d) => {
    if (d.st === "same") return NUM(d.d2 - d.d1);
    if (d.st === "addDays") return CH(addDays(d.y, d.m, d.d, d.nDays));
    let c = 0; for (let x = d.d1 + 1; x < d.d2; x++) { const w = zeller(d.y, d.m, x); if (w >= 1 && w <= 5 && x !== d.hol) c++; }
    if (d.hol) { const w = zeller(d.y, d.m, d.hol); assert.ok(w >= 1 && w <= 5 && d.hol > d.d1 && d.hol < d.d2); }
    return NUM(c);
  },
  "sk.freeTime": (p, d) => {
    if (d.st === "left") return NUM(d.F - total(d.durs));
    if (d.st === "fit") {
      const R = d.F - total(d.durs); assert.equal(R, d.R);
      const mins = p.choices.map((c) => Number(c.match(/\((\d+) min\)$/)[1]));
      const ok = p.choices.filter((_, i) => mins[i] <= R); assert.equal(ok.length, 1);
      return CHL(ok[0]);
    }
    const subs = allSubsets(d.durs).filter((s) => total(s) <= d.T);
    if (d.fill) return NUM(Math.max(...subs.map(total)));
    return NUM(Math.max(...subs.map((s) => s.length)));
  },
  "sk.estimate": (p, d) => {
    const E = [d.a / d.b, d.a * d.b, (d.a * d.b) / 60, d.a * d.b * 7][d.ctx];
    assert.ok(Math.abs(E - d.E) < 1e-9);
    const err = d.opts.map((o) => Math.abs(Math.log(o / E)));
    const best = err.indexOf(Math.min(...err));
    assert.ok(err[best] < 0.3, "best estimate is close");
    err.forEach((e, i) => { if (i !== best) assert.ok(e > 0.9, `wrong estimate ${d.opts[i]} clearly off for ${E}`); });
    return CH(d.opts[best]);
  },
  "sk.typingRate": (p, d) => {
    const r = { time: () => d.N / d.W, words: () => d.W * d.m, needed: () => d.N / d.m, saved: () => d.N / d.W1 - d.N / d.W2 }[d.mode]();
    assert.ok(Number.isInteger(r) && r > 0);
    return NUM(r);
  },
  "sk.testScore": (p, d) => {
    if (d.st === "percent") { const v = d.lost !== undefined ? ((d.T - d.lost) / d.T) * 100 : (d.c / d.T) * 100; assert.ok(Math.abs(v - Math.round(v)) < 1e-9); return NUM(Math.round(v)); }
    if (d.st === "need") {
      if (d.mode === "min") { let x = 0; while ((x * 100) / d.T < d.pc) x++; return NUM(x); }
      if (d.mode === "avg") return NUM(total(d.sc) / d.sc.length);
      if (d.mode === "pct") return NUM(90);
      const need = d.target * d.k - total(d.sc); assert.ok(need >= 0 && need <= 100); return NUM(need);
    }
    assert.equal(total(d.w), 100);
    if (d.st === "final") {
      const k = d.w.length, done = total(d.sc.map((s, i) => s * d.w[i]));
      let x = 0; while ((done + x * d.w[k - 1]) / 100 < d.target) x++;
      assert.ok(x <= 100);
      return NUM(x);
    }
    let scores = d.sc;
    if (d.quiz) { const q = d.quiz.slice().sort((a, b) => a - b); q.shift(); scores = [total(q) / q.length, ...d.others]; }
    return NUM(total(scores.map((s, i) => s * d.w[i])) / 100, 1e-9);
  },
  "sk.gpa": (p, d) => {
    const pts = { A: 4, B: 3, C: 2, D: 1, F: 0 };
    if (d.st === "simple") return NUM(total(d.gs.map((g) => pts[g])) / d.gs.length, 1e-9);
    if (d.st === "credits" || d.st === "honors") {
      const b = (i) => (d.lv.length ? { Regular: 0, Honors: 0.5, AP: 1 }[d.lv[i]] : 0);
      return NUM(total(d.gs.map((g, i) => (pts[g] + b(i)) * d.cr[i])) / total(d.cr), 1e-9);
    }
    if (d.st === "need") { const x = (d.T * (d.C + d.C2) - d.g * d.C) / d.C2; assert.ok(x >= 0 && x <= 4); return NUM(x, 1e-9); }
    return NUM(total(d.terms.map((t) => t.g * t.c)) / total(d.terms.map((t) => t.c)), 1e-9);
  },
  "sk.mnemonic": (p, d) => {
    if (d.mode === "make") return CH(firstLetters(d.items));
    if (d.mode === "reverse") { const hits = d.opts.filter(([, it]) => firstLetters(it) === d.code); assert.equal(hits.length, 1); return CH(hits[0]); }
    const want = firstLetters(d.items);
    const hits = d.opts.filter((s) => firstLetters(s.replace(/\.$/, "").split(" ")) === want);
    assert.equal(hits.length, 1, "exactly one acrostic matches");
    return CH(hits[0]);
  },
  "sk.syllogism": (p, d) => {
    if (d.mode === "cond") {
      const YN = ["Yes, it must be true", "No, it must be false", "Not enough information to tell"];
      const vals = [];
      for (let m = 0; m < 2 ** d.nv; m++) {
        const v = Array.from({ length: d.nv }, (_, i) => Boolean(m & (1 << i)));
        if (v[d.fi] !== d.fpos) continue;
        let ok = true; for (let i = 0; i + 1 < d.nv; i++) if (v[i] && !v[i + 1]) ok = false;
        if (ok) vals.push(v[d.ai]);
      }
      assert.ok(vals.length > 0);
      return CHL(vals.every(Boolean) ? YN[0] : vals.some(Boolean) ? YN[2] : YN[1]);
    }
    if (d.mode === "ind") {
      const YN = ["Yes, it must be true", "No, it must be false", "Not enough information to tell"];
      const vals = [];
      for (let m = 0; m < 2 ** d.nT; m++) {
        const inn = (k) => Boolean(m & (1 << k));
        if (inn(d.ft) !== d.fpos) continue;
        if (!d.prem.every((s) => (s.t === "all" ? !inn(s.x) || inn(s.y) : !(inn(s.x) && inn(s.y))))) continue;
        vals.push(inn(d.qt));
      }
      assert.ok(vals.length > 0);
      return CHL(vals.every(Boolean) ? YN[0] : vals.some(Boolean) ? YN[2] : YN[1]);
    }
    if (d.mode === "which") {
      const good = p.choices.filter((c) => validRef(d.prem, d.stmts[c]));
      assert.equal(good.length, 1, "exactly one shown conclusion follows");
      return CHL(good[0]);
    }
    return CHL(validRef(d.prem, d.concl) ? "Valid: the conclusion must follow" : "Not valid: the conclusion might be false");
  },
  "sk.whoDidIt": (p, d) => {
    const n = d.names.length;
    const truth = (i, c) => { const s = d.stmts[i]; switch (s.t) { case "was": return c === s.x; case "wasnt": return c !== s.x; case "notMe": return c !== i; case "me": return c === i; case "liar": assert.notEqual(d.stmts[s.y].t, "liar"); return !truth(s.y, c); } throw new Error(s.t); };
    const ok = [];
    for (let c = 0; c < n; c++) { let t = 0; for (let i = 0; i < n; i++) if (truth(i, c)) t++; if (d.mode === "oneLiar" ? t === n - 1 : t === 1) ok.push(c); }
    assert.equal(ok.length, 1, "puzzle has exactly one solution");
    return CH(d.names[ok[0]]);
  },
  "sk.mbank": (p, d) => {
    const item = MBANKS[d.bank].items.find((it) => it[0] === p.q);
    assert.ok(item, "question comes from the bank");
    assert.ok(d.opts.every((o) => o === item[1] || item[2].includes(o)));
    return CH(item[1]);
  },
};
const vocabSolve = (G) => (p, d) => {
  const byTerm = Object.fromEntries(G.map((t) => [t.term, t]));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  d.opts.forEach((t, i) => assert.equal(p.choices[i], d.mode === "meaning" ? cap(byTerm[t].def) : t));
  if (d.mode === "word") assert.ok(p.q.includes(byTerm[d.term].def));
  if (d.mode === "meaning") assert.ok(p.q.includes(d.term));
  return CHL(d.mode === "meaning" ? cap(byTerm[d.term].def) : d.term);
};
SOLVE["sk.vocab"] = vocabSolve(SGLOSS);
SOLVE["ela.vocab"] = vocabSolve(EGLOSS);

let check = null, answerToInput = null;
try { const mod = await import("../engine/check.js"); check = mod.check; answerToInput = mod.answerToInput; } catch { /* no checker */ }

/* ------------------------------------------------------------------- tests */
test("glossaries are well formed", () => {
  assert.ok(SGLOSS.length >= 80, `study glossary has ${SGLOSS.length}`);
  assert.ok(EGLOSS.length >= 160, `ELA glossary has ${EGLOSS.length}`);
  assert.deepEqual(glossaryProblems(SGLOSS, SUBJECT.categories.map((c) => c.id)), []);
  assert.deepEqual(glossaryProblems(EGLOSS, ELA.SUBJECT.categories.map((c) => c.id)), []);
  for (const s of [...MORE.SKILLS, ...ELA.VOCAB_SKILLS].filter((x) => /vocab/.test(x.gen))) assert.ok(termsFor(s.gen === "sk.vocab" ? SGLOSS : EGLOSS, s.params).length >= 6, `${s.id} pool`);
});

test("study skill table: 8+ new skills per grade, 12+ in total, unique ids", () => {
  const cats = new Set(SUBJECT.categories.map((c) => c.id)), ids = new Set();
  for (const s of ALL_STUDY) { assert.ok(!ids.has(s.id), "duplicate id " + s.id); ids.add(s.id); }
  for (const g of GRADES) {
    const mine = MORE.SKILLS.filter((s) => s.grade === g.id);
    assert.ok(mine.length >= 8, `grade ${g.id}: ${mine.length} new skills`);
    assert.ok(ALL_STUDY.filter((s) => s.grade === g.id).length >= 12, `grade ${g.id} total`);
    assert.ok(mine.filter((s) => s.gen === "sk.vocab").length <= 1, `grade ${g.id}: at most one vocab skill`);
  }
  for (const s of MORE.SKILLS) {
    assert.match(s.id, /^sk-/); assert.match(s.gen, /^sk\./);
    assert.ok(cats.has(s.category), s.id); assert.ok(s.name && s.topic, s.id);
    assert.ok(ALL_GEN[s.gen] && SOLVE[s.gen], `${s.id}: generator + solver`);
    if (s.gen === "sk.mbank") { const B = MBANKS[s.params.bank]; assert.ok(B && B.items.length >= 10, s.id); }
    const g = MORE.GENERATORS[s.gen], lesson = typeof g.lesson === "function" ? g.lesson(s.params) : g.lesson;
    assert.ok(typeof lesson === "string" && lesson.length > 150 && !BAD.test(lesson) && dollarsBalanced(lesson), `${s.id} lesson`);
  }
  for (const id of Object.keys(MORE.GENERATORS)) assert.ok(MORE.SKILLS.some((s) => s.gen === id), `generator ${id} used`);
  const eids = new Set(ELA.SKILLS.map((s) => s.id)); assert.equal(eids.size, ELA.SKILLS.length, "ELA ids unique");
});

test("concept banks: one correct, 3 distinct wrongs, a reason", () => {
  for (const [k, B] of Object.entries(MBANKS)) {
    assert.ok(B.items.length >= 10 && B.lesson.length > 150 && B.tip, k);
    const qs = new Set();
    for (const [q, a, w, why] of B.items) {
      assert.ok(!qs.has(q), `${k}: duplicate question ${q}`); qs.add(q);
      assert.ok(w.length >= 3 && new Set([a, ...w]).size === w.length + 1, `${k}: ${q}`);
      assert.ok(why && why.length > 8 && !/\$/.test(q + a + w.join("") + why), `${k}: ${q}`);
    }
  }
});

const RUN = [...MORE.SKILLS.map((s) => ["study", s, ALL_GEN]), ...ELA.VOCAB_SKILLS.map((s) => ["ela", s, ELA.GENERATORS])];
for (const [area, s, GEN] of RUN) {
  test(`${s.id}: answers and shape`, () => {
    const G = GEN[s.gen], solve = SOLVE[s.gen], sig = {};
    for (const level of LEVELS) {
      sig[level] = new Set(); const distinct = new Set();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const p = G.gen(makeRng(`${s.id}:${level}:${seed}`), level, s.params || {});
        const where = `${s.id} L${level} seed ${seed}`;
        assert.ok(typeof p.q === "string" && p.q.trim(), where + " q");
        assert.ok(Array.isArray(p.hints) && p.hints.length >= 2 && p.hints.every((h) => typeof h === "string" && h.trim()), where + " hints");
        assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.trim()), where + " steps");
        assert.ok(p.data && typeof p.data === "object", where + " data");
        for (const [k, v] of Object.entries(p)) assert.notEqual(v, undefined, `${where}: undefined key ${k}`);
        const texts = [p.q, ...p.hints, ...p.steps, ...(p.choices || []), p.unit || ""];
        for (const t of texts) { assert.ok(!BAD.test(t), `${where}: bad text ${t}`); assert.ok(dollarsBalanced(t), `${where}: unbalanced $ ${t}`); }
        if (p.visual) {
          assert.ok(!/NaN|null|undefined/.test(JSON.stringify(p.visual)), `${where}: visual values`);
          const svg = VISUALS[p.visual.type] ? VISUALS[p.visual.type](p.visual) : renderVisual(p.visual, { strict: true });
          assert.ok(typeof svg === "string" && /^\s*</.test(svg) && !/NaN|="undefined"/.test(svg), `${where}: visual renders`);
        }
        if (p.choices) {
          assert.ok(p.choices.length >= 2 && p.choices.length <= 6, `${where}: 2-6 choices`);
          assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate choices ${p.choices}`);
          if (s.grade === "prek" || s.grade === "k") assert.ok(p.choices.length <= 5, where);
        }
        const sol = solve(p, p.data, s);
        assert.equal(p.a.kind, sol.kind, `${where}: kind`);
        if (sol.kind === "choice") {
          assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, where);
          if (sol.raw !== undefined) {
            const keys = p.data.opts.map((o) => JSON.stringify(o)), want = JSON.stringify(sol.raw);
            assert.equal(keys.length, p.choices.length); assert.equal(new Set(keys).size, keys.length, `${where}: duplicate options`);
            assert.equal(keys.filter((k) => k === want).length, 1, `${where}: correct option exactly once ${want}`);
            assert.equal(keys[p.a.index], want, `${where}: index -> ${want}`);
          } else {
            assert.equal(p.choices.filter((c) => c === sol.label).length, 1, `${where}: correct label exactly once (${sol.label})`);
            assert.equal(p.choices[p.a.index], sol.label, `${where}: index -> ${sol.label}`);
          }
        } else if (sol.kind === "num") {
          assert.ok(Number.isFinite(p.a.value), where);
          if (sol.tol) assert.ok(Math.abs(p.a.value - sol.value) <= sol.tol, `${where}: ${p.a.value} vs ${sol.value}`);
          else assert.equal(p.a.value, sol.value, `${where}: value`);
        } else if (sol.kind === "order") {
          assert.deepEqual([...p.a.order].sort((a, b) => a - b), p.choices.map((_, i) => i), where);
          assert.deepEqual(p.a.order.map((i) => p.choices[i]), sol.labels, `${where}: order`);
        } else if (sol.kind === "time") {
          assert.deepEqual([p.a.h, p.a.m], [sol.h, sol.m], `${where}: time`);
        }
        if (check && seed <= 10) { const res = check(answerToInput(p.a), p.a, p); assert.ok(res && res.ok, `${where}: checker rejects ${JSON.stringify(p.a)}`); }
        sig[level].add(JSON.stringify(p.data)); distinct.add(JSON.stringify([p.q, p.choices || null, p.visual || null]));
      }
      assert.ok(distinct.size >= 3, `${s.id} L${level}: only ${distinct.size} distinct problems`);
    }
    assert.ok([...sig[5]].some((x) => !sig[1].has(x)), `${s.id}: level 5 differs from level 1`);
  });
}

test("generators are deterministic", () => {
  for (const [, s, GEN] of RUN) for (const level of [1, 3, 5]) {
    const a = GEN[s.gen].gen(makeRng(`det:${s.id}:${level}`), level, s.params || {});
    const b = GEN[s.gen].gen(makeRng(`det:${s.id}:${level}`), level, s.params || {});
    assert.deepEqual(a, b, `${s.id} L${level}`);
  }
});
