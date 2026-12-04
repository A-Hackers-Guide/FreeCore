// Tests for the round-4 social studies, computer science and money labs in sims/
// (history-map, bill-to-law, sort-lab, binary-lab, savings-growth). Run from the app folder:
//   node --test tests/sims-r4-social-cs.test.mjs
// Part 1: module shape and quizzes. Part 2: each pure model against independently known facts.
// Part 3: challenges are false at the start and reachable through the model's own pure actions.
import test from "node:test";
import assert from "node:assert/strict";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const IDS = ["history-map", "bill-to-law", "sort-lab", "binary-lab", "savings-growth"];
const AREA = { "history-map": ["social", "worldhistory"], "bill-to-law": ["social", "civics"], "sort-lab": ["cs", "algorithms"], "binary-lab": ["cs", "data"], "savings-growth": ["finlit", "saving"] };
const GRADE_IDS = new Set(GRADES.map((g) => g.id));
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const SEEDS = 60;

assert.equal(typeof globalThis.document, "undefined");
const M = {};
for (const id of IDS) M[id] = await import(new URL(`../sims/${id}.js`, import.meta.url));
assert.equal(typeof globalThis.document, "undefined", "a sim touched the DOM at import time");

const dollars = (s) => (String(s).replace(/\\\$/g, "").match(/\$/g) || []).length;
const texts = (p) => [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || [])];
const choiceText = (p) => p.choices[p.a.index];
const close = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

/* ====================================================================================
   Part 1: module shape and quizzes
   ==================================================================================== */
test("sim ids are unique and match file names", () => {
  assert.equal(new Set(IDS.map((id) => M[id].default.id)).size, IDS.length);
  for (const id of IDS) assert.equal(M[id].default.id, id);
});
for (const id of IDS) {
  const sim = M[id].default, model = M[id].model;
  test(`${id}: module shape and catalogue metadata`, async () => {
    for (const k of ["title", "icon", "desc", "lesson"]) assert.ok(typeof sim[k] === "string" && sim[k].trim(), k);
    assert.ok(sim.lesson.length > 300, "lesson explains the concept");
    assert.equal(dollars(sim.lesson) % 2, 0, "balanced $ in lesson");
    assert.ok(!/ixl|khan academy|brainpop|phet/i.test(sim.lesson + sim.desc + sim.title), "no commercial names");
    assert.equal(sim.area, AREA[id][0]); assert.equal(sim.category, AREA[id][1]);
    const subj = await import(`../subjects/${sim.area}/index.js`);
    assert.ok(subj.SUBJECT.categories.some((c) => c.id === sim.category), "category exists in the subject");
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
        assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && Array.isArray(p.steps) && p.steps.length >= 1 && [...p.hints, ...p.steps].every((t) => typeof t === "string" && t.trim()), where + " hints/steps");
        assert.ok(p.data && typeof p.data === "object", where + " data");
        assert.ok(p.a && KINDS.has(p.a.kind), where + " kind");
        for (const t of texts(p)) { assert.ok(!/NaN|undefined|Infinity|\[object|null/.test(t), where + " bad text: " + t); assert.equal(dollars(t) % 2, 0, where + " $: " + t); }
        if (p.a.kind === "choice") {
          assert.ok(p.choices.length >= 2 && p.choices.length <= 6, where + " 2-6 choices");
          assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, where + " index");
          assert.equal(new Set(p.choices).size, p.choices.length, where + " duplicate choices " + JSON.stringify(p.choices));
        }
        if (p.a.kind === "order") assert.deepEqual(p.a.order.slice().sort((x, y) => x - y), p.choices.map((_, i) => i), where + " order is a permutation");
        if (p.a.kind === "num" || p.a.kind === "money") assert.ok(Number.isFinite(p.a.value), where);
        if (p.a.kind === "text") assert.ok(p.a.accept.length && p.a.accept.every((x) => typeof x === "string" && x.trim()), where);
      }
    }
  });
  test(`${id}: no challenge is met on the initial state`, () => {
    const s = JSON.parse(JSON.stringify(model.snapshot(model.initialState())));
    for (const [i, c] of sim.challenges.entries()) assert.equal(c.check(s), false, `challenge ${i + 1} true at start`);
  });
}

/* ====================================================================================
   Part 2: models against independent facts
   ==================================================================================== */
const H = M["history-map"].model;
test("history-map: years between dates with no year 0", () => {
  assert.equal(H.yearsBetween(-44, 79), 122); // 44 BCE to 79 CE
  assert.equal(H.yearsBetween(-1, 1), 1); // 1 BCE to 1 CE
  assert.equal(H.yearsBetween(-500, -200), 300);
  assert.equal(H.yearsBetween(1914, 1918), 4);
  assert.equal(H.yearsBetween(-206, 220), 425);
  assert.equal(H.fmtYear(-44), "44 BCE"); assert.equal(H.fmtYear(79), "79 CE");
});
test("history-map: data dates are sane and every marker shows at some era stop", () => {
  const known = { persia: [-550, -330], rome: [-509, 476], han: [-206, 220], byzantine: [330, 1453], abbasid: [750, 1258], mongol: [1206, 1368], ottoman: [1299, 1922], aztec: [1428, 1521], mughal: [1526, 1857], ww1: [1914, 1918], ww2: [1939, 1945] };
  for (const [id, [a, b]] of Object.entries(known)) assert.deepEqual([H.byId(id).from, H.byId(id).to], [a, b], id);
  assert.equal(new Set(H.ITEMS.map((x) => x.id)).size, H.ITEMS.length);
  for (const it of H.ITEMS) {
    assert.ok(it.from < it.to && it.from !== 0 && it.to !== 0, it.id);
    assert.ok(H.STOPS.some((y) => it.from <= y && y <= it.to), `${it.id} never visible`);
    assert.ok(it.caption.length > 40 && !/\b(evil|savage|barbaric|glorious|greatest)\b/i.test(it.caption), `${it.id} neutral caption`);
    assert.ok(it.lon >= -180 && it.lon <= 180 && it.lat > -60 && it.lat < 78, it.id);
  }
  assert.ok(!H.STOPS.includes(0), "no year 0 stop");
  for (const m of H.MOMENTS) assert.ok(m[1] !== 0);
});
test("history-map: era filter returns the right civilizations", () => {
  const at = (y) => new Set(H.activeAt(y));
  const a1 = at(1);
  for (const id of ["rome", "han", "silkroad"]) assert.ok(a1.has(id), `1 CE has ${id}`);
  for (const id of ["egypt", "persia", "maurya", "maya", "byzantine"]) assert.ok(!a1.has(id), `1 CE lacks ${id}`);
  const b = at(-2500);
  for (const id of ["egypt", "mesopotamia", "indus"]) assert.ok(b.has(id));
  assert.ok(!b.has("shang") && !b.has("greece"));
  const c = at(1500);
  for (const id of ["aztec", "inca", "ottoman", "mali", "explore"]) assert.ok(c.has(id), `1500 has ${id}`);
  assert.ok(!c.has("byzantine") && !c.has("mongol") && !c.has("mughal"));
  assert.deepEqual([...at(1942)], ["ww2"]);
  assert.deepEqual(H.overlap("rome", "han"), { from: -206, to: 220, years: 425 });
  assert.equal(H.overlap("indus", "rome"), null);
  assert.ok(H.overlap("aztec", "inca"));
  assert.ok(H.isOrdered(["egypt", "shang", "rome", "han"]) && !H.isOrdered(["han", "rome"]));
});
test("history-map: generated years-between questions are right", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const c = H.makeCalc(makeRng(seed), true);
    assert.ok(c.ya < 0 && c.yb > 0, "crosses year 1");
    assert.equal(c.answer, -c.ya + c.yb - 1);
    const d = H.makeCalc(makeRng(seed), false);
    assert.ok(!H.crossesZero(d.ya, d.yb)); assert.equal(d.answer, Math.abs(d.yb - d.ya));
  }
});

const L = M["bill-to-law"].model;
test("bill-to-law: majority, quorum and override thresholds", () => {
  assert.equal(L.majorityNeeded(435), 218); assert.equal(L.majorityNeeded(100), 51);
  assert.equal(L.overrideNeeded(435), 290); assert.equal(L.overrideNeeded(100), 67);
  assert.equal(L.overrideNeeded(99), 66); assert.equal(L.overrideNeeded(430), 287);
  assert.equal(L.vote("house", 218).passed, true); assert.equal(L.vote("house", 217).passed, false);
  assert.equal(L.vote("house", 210, 20).passed, true, "210 of 415 voting is a majority");
  assert.equal(L.vote("house", 200, 300).quorum, false);
  const tie = L.vote("senate", 50, 0, "yes");
  assert.ok(tie.tie && tie.tieBroken && tie.passed);
  assert.equal(L.vote("senate", 50, 0, "none").passed, false);
  assert.equal(L.vote("senate", 50, 0, "no").passed, false);
  assert.equal(L.vote("house", 217, 1, "yes").tieBroken, false, "no VP tie-break in the House");
  assert.equal(L.overrideVote("house", 290).passed, true); assert.equal(L.overrideVote("house", 289).passed, false);
  assert.equal(L.overrideVote("senate", 67).passed, true); assert.equal(L.overrideVote("senate", 66).passed, false);
});
test("bill-to-law: full paths through the process", () => {
  const go = (s, ...fns) => fns.reduce((x, f) => f(x), s);
  const pass = (s) => L.floor(s, L.chamberAt(s) === "house" ? 300 : 70);
  let s = go(L.initialState(), (x) => L.introduce(x, "house"), (x) => L.committee(x, "report"), pass, (x) => L.committee(x, "report"), pass);
  assert.equal(s.stage, "president");
  assert.equal(L.snapshot(L.president(s, "sign")).outcome, "signed");
  assert.equal(L.snapshot(L.president(s, "wait", false)).outcome, "noSignature");
  assert.equal(L.snapshot(L.president(s, "wait", true)).outcome, "pocket");
  const v = L.president(s, "veto");
  assert.equal(v.stage, "override");
  assert.equal(L.snapshot(L.override(v, 290, 0, 67, 0)).outcome, "override");
  assert.equal(L.snapshot(L.override(v, 290, 0, 66, 0)).outcome, "sustained");
  assert.equal(L.snapshot(L.override(v, 289, 0, 67, 0)).outcome, "sustained");
  // amended in the second chamber -> conference
  s = go(L.initialState(), (x) => L.introduce(x, "senate"), (x) => L.committee(x, "report"), pass, (x) => L.committee(x, "amend"), pass);
  assert.equal(s.stage, "conference");
  assert.equal(L.reconcile(s, "agree").stage, "president");
  assert.equal(L.snapshot(L.reconcile(s, "deadlock")).outcome, "died");
  // failing vote and tabled bill die
  assert.equal(L.snapshot(L.floor(L.committee(L.introduce(L.initialState(), "house"), "report"), 100)).outcome, "died");
  assert.equal(L.snapshot(L.committee(L.introduce(L.initialState(), "house"), "table")).outcome, "died");
  // out-of-order actions are ignored
  assert.deepEqual(L.president(L.initialState(), "sign"), L.initialState());
  // judicial review only after a law
  const law = L.president(go(L.initialState(), (x) => L.introduce(x, "house"), (x) => L.committee(x, "report"), pass, (x) => L.committee(x, "report"), pass), "sign");
  assert.equal(L.court(law, "struck").judicial, "struck");
});

const S = M["sort-lab"].model;
test("sort-lab: every algorithm sorts (including duplicates) and never changes the values", () => {
  for (const alg of Object.keys(S.ALGS)) for (let seed = 1; seed <= 60; seed++) {
    const r = makeRng(seed), n = r.int(1, 25), arr = Array.from({ length: n }, () => r.int(0, 9));
    const t = S.trace(alg, arr);
    assert.deepEqual(t.out, arr.slice().sort((a, b) => a - b), `${alg} seed ${seed}`);
    // replaying the steps reproduces the output
    const a = arr.slice(); for (const st of t.steps) { if (st.t === "swap") [a[st.i], a[st.j]] = [a[st.j], a[st.i]]; else if (st.t === "set") a[st.i] = st.v; }
    assert.deepEqual(a, t.out);
  }
});
test("sort-lab: comparison and swap counts for known inputs", () => {
  const rev5 = [5, 4, 3, 2, 1], up5 = [1, 2, 3, 4, 5];
  // classic bubble sort (no early exit): n(n-1)/2 comparisons for any input; reversed needs a swap every time
  assert.deepEqual([S.trace("bubble", rev5).comparisons, S.trace("bubble", rev5).swaps], [10, 10]);
  assert.deepEqual([S.trace("bubble", up5).comparisons, S.trace("bubble", up5).swaps], [10, 0]);
  assert.equal(S.trace("bubble", [3, 1, 2, 5, 4, 6, 8]).comparisons, 21);
  assert.equal(S.trace("selection", rev5).comparisons, 10);
  assert.equal(S.trace("selection", rev5).swaps, 2); // swap 5<->1, then 4<->2; 3 is already in place
  assert.deepEqual([S.trace("insertion", up5).comparisons, S.trace("insertion", up5).swaps], [4, 0]);
  assert.deepEqual([S.trace("insertion", rev5).comparisons, S.trace("insertion", rev5).swaps], [10, 10]);
  assert.equal(S.trace("merge", [1, 2, 3, 4, 5, 6, 7, 8]).comparisons, 12); // 4x1 + 2x2 + 1x4
  assert.equal(S.trace("merge", [8, 7, 6, 5, 4, 3, 2, 1]).comparisons, 12);
  assert.equal(S.trace("quick", up5).comparisons, 10); // Lomuto, last-element pivot: worst case on sorted input
  assert.equal(S.trace("quick", rev5).comparisons, 10);
  // bubble swaps equal the number of inversions
  const r = makeRng(9), a = Array.from({ length: 12 }, () => r.int(0, 50));
  let inv = 0; for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i] > a[j]) inv++;
  assert.equal(S.trace("bubble", a).swaps, inv); assert.equal(S.trace("insertion", a).swaps, inv);
  assert.deepEqual(S.bubblePass([5, 1, 4, 2, 8]), [1, 4, 2, 5, 8]);
});
test("sort-lab: arrays by kind and the step player", () => {
  for (let seed = 1; seed <= 30; seed++) for (const kind of Object.keys(S.KINDS)) {
    const a = S.makeArray(kind, 12, seed);
    assert.equal(a.length, 12); assert.equal(new Set(a).size, 12); assert.ok(!S.isSorted(a), kind);
  }
  assert.deepEqual(S.makeArray("reversed", 5, 1), [25, 20, 15, 10, 5]);
  let s = S.initialState();
  const t = S.trace(s.alg, s.initial);
  s = S.finish(s);
  const d = S.snapshot(s);
  assert.ok(d.done && d.sorted); assert.equal(d.comps, t.comparisons); assert.equal(d.swaps, t.swaps);
});

const Bn = M["binary-lab"].model;
test("binary-lab: binary, hex and ASCII conversions", () => {
  for (let n = 0; n <= 255; n++) {
    const bits = Bn.toBits(n);
    assert.equal(bits.length, 8); assert.equal(Bn.fromBits(bits), n);
    assert.equal(parseInt(bits.join(""), 2), n); assert.equal(Bn.bin(n), n.toString(2).padStart(8, "0"));
    assert.equal(parseInt(Bn.hex(n), 16), n); assert.equal(Bn.hex(n).length, 2);
  }
  assert.equal(Bn.bin(37), "00100101"); assert.equal(Bn.hex(37), "25"); assert.equal(Bn.hex(255), "FF"); assert.equal(Bn.hex(10), "0A");
  assert.equal(Bn.ascii(65).char, "A"); assert.equal(Bn.ascii(97).char, "a"); assert.equal(Bn.ascii(48).char, "0"); assert.equal(Bn.ascii(126).char, "~");
  assert.ok(Bn.ascii(32).printable); assert.equal(Bn.ascii(10).printable, false); assert.equal(Bn.ascii(127).printable, false); assert.equal(Bn.ascii(200).printable, false);
});
test("binary-lab: addition with carries and overflow", () => {
  for (let k = 0; k < 500; k++) {
    const r = makeRng(k), a = r.int(0, 255), b = r.int(0, 255), res = Bn.add(a, b);
    assert.equal(res.sum, a + b); assert.equal(res.kept, (a + b) % 256); assert.equal(res.overflow, a + b > 255);
    assert.equal(parseInt(res.sumBits.join(""), 2), (a + b) % 256); assert.equal(res.carryOut, a + b > 255 ? 1 : 0);
  }
  assert.equal(Bn.add(5, 3).carryCount, 3); // 101 + 011: carries out of the 1s, 2s and 4s columns
  assert.equal(Bn.add(12, 3).carryCount, 0);
  assert.equal(Bn.add(200, 100).kept, 44);
  let s = Bn.setValue(Bn.initialState(), 255); s = Bn.inc(s, 1);
  assert.equal(s.value, 0); assert.equal(s.wraps, 1);
  assert.equal(Bn.inc(Bn.initialState(), -1).value, 255);
});

const G = M["savings-growth"].model;
test("savings-growth: compound interest against A = P(1 + r/n)^(nt) and the annuity formula", () => {
  assert.ok(close(G.compound(1000, 5, 1, 10), 1628.894626777442));
  assert.ok(close(G.compound(1000, 6, 12, 1), 1000 * (1 + 0.005) ** 12));
  for (let k = 0; k < 200; k++) {
    const r = makeRng(k), P = r.int(0, 100) * 100, D = r.int(0, 50) * 10, rate = r.int(0, 24) / 2, years = r.int(1, 40), comp = r.pick(["yearly", "monthly"]);
    const n = comp === "monthly" ? 12 : 1, i = rate / 100 / n, N = n * years, dep = comp === "monthly" ? D : 12 * D;
    const want = P * (1 + i) ** N + (i === 0 ? dep * N : dep * (((1 + i) ** N - 1) / i));
    const got = G.futureValue({ P, D, rate, years, comp });
    assert.ok(close(got, want, 1e-9), `${JSON.stringify({ P, D, rate, years, comp })}: ${got} vs ${want}`);
    // the month-by-month simulation agrees with the closed form
    const ser = G.series({ P, D, rate, years, comp });
    assert.equal(ser.length, years + 1);
    assert.ok(close(ser[years].compound, want, 1e-9));
    assert.ok(close(ser[years].deposits, P + 12 * D * years));
    // simple interest: each deposit earns r per year on itself only
    // (same deposit timing as the compounding: monthly deposits, or the year's 12 deposits at each year end)
    let simple = P * (1 + (rate / 100) * years);
    if (comp === "monthly") for (let m = 1; m <= 12 * years; m++) simple += D * (1 + ((rate / 100) * (12 * years - m)) / 12);
    else for (let y = 1; y <= years; y++) simple += 12 * D * (1 + (rate / 100) * (years - y));
    assert.ok(close(G.simpleValue({ P, D, rate, years, comp }), simple, 1e-9));
    assert.ok(close(ser[years].simple, simple, 1e-9));
    assert.ok(got >= simple - 1e-9, "compound never below simple");
    if (rate > 0 && years > 2 && (P > 0 || D > 0)) assert.ok(got > simple, "compound beats simple");
  }
});
test("savings-growth: rule of 72 vs exact doubling time", () => {
  assert.equal(G.rule72(8), 9); assert.equal(G.rule72(0), null);
  assert.ok(close(G.exactDouble(8, "yearly"), Math.log(2) / Math.log(1.08)));
  assert.ok(close(G.exactDouble(6, "monthly"), Math.log(2) / (12 * Math.log(1.005))));
  assert.ok(Math.abs(G.compound(1, 7, 1, G.exactDouble(7, "yearly")) - 2) < 1e-9);
  const d = G.snapshot(G.set(G.initialState(), "rate", 8));
  assert.ok(d.ruleError < 0.01);
  assert.equal(G.set(G.initialState(), "rate", 99).rate, 12, "clamped");
});

/* ====================================================================================
   Part 3: challenges reachable through model actions
   ==================================================================================== */
const reach = (id, states) => {
  const sim = M[id].default, model = M[id].model;
  sim.challenges.forEach((c, i) => assert.ok(c.check(JSON.parse(JSON.stringify(model.snapshot(states[i])))), `${id} challenge ${i + 1} not reachable`));
};
test("history-map: challenges reachable", () => {
  const s0 = H.initialState(), stopOf = (y) => H.STOPS.indexOf(y);
  let ord = s0; // bubble the deck into order with the learner's own arrow moves
  for (let pass = 0; pass < 4; pass++) for (let i = 0; i < 3; i++) if (H.byId(ord.deck[i]).from > H.byId(ord.deck[i + 1]).from) ord = H.moveCard(ord, i, 1);
  ord = H.checkOrder(ord);
  let calc = s0; for (let seed = 1; !H.crossesZero(calc.calc.ya, calc.calc.yb); seed++) calc = H.newCalc(calc, seed);
  calc = H.answerCalc(calc, calc.calc.answer);
  reach("history-map", [H.setStop(s0, stopOf(1)), H.select(H.select(s0, "rome"), "han"), H.setStop(s0, stopOf(1500)), ord, calc]);
});
test("bill-to-law: challenges reachable", () => {
  const go = (s, ...fns) => fns.reduce((x, f) => f(x), s);
  const pass = (s) => L.floor(s, L.chamberAt(s) === "house" ? 300 : 70);
  const toPres = (origin, amend) => go(L.initialState(), (x) => L.introduce(x, origin), (x) => L.committee(x, "report"), pass, (x) => L.committee(x, amend ? "amend" : "report"), pass, (x) => (amend ? L.reconcile(x, "agree") : x));
  const tie = go(L.initialState(), (x) => L.introduce(x, "senate"), (x) => L.committee(x, "report"), (x) => L.floor(x, 50, 0, "yes"));
  reach("bill-to-law", [L.president(toPres("house"), "sign"), tie, L.override(L.president(toPres("house"), "veto"), 300, 0, 70, 0),
    L.president(toPres("senate"), "wait", true), toPres("house", true), L.president(toPres("house"), "wait", false)]);
});
test("sort-lab: challenges reachable", () => {
  const s0 = S.initialState();
  const big = S.finish(S.set(S.finish(S.set(s0, { alg: "merge", n: 20 })), { alg: "quick", n: 20 }));
  const solveYou = (alg) => { let s = S.startYou(s0, alg, 3); while (!s.you.done) s = S.youMove(s, S.youNeed(s.you)); return s; };
  const perfect = solveYou("bubble");
  assert.equal(perfect.you.mistakes, 0);
  // a wrong move counts as a mistake and does not advance
  const y0 = S.startYou(s0, "bubble", 3), wrong = S.youNeed(y0.you) === "swap" ? "keep" : "swap", y1 = S.youMove(y0, wrong);
  assert.equal(y1.you.mistakes, 1); assert.equal(y1.you.correct, 0);
  reach("sort-lab", [S.finish(S.set(s0, { alg: "bubble", kind: "reversed" })), S.finish(S.set(s0, { alg: "insertion", kind: "nearly" })), big, perfect, solveYou("selection")]);
  assert.ok(S.isSorted(solveYou("selection").you.arr));
});
test("binary-lab: challenges reachable", () => {
  const s0 = Bn.initialState();
  let t = s0; for (const i of [2, 5, 7]) t = Bn.toggle(t, i); // 32 + 4 + 1 = 37
  assert.equal(t.value, 37);
  let all = s0; for (let i = 0; i < 8; i++) all = Bn.toggle(all, i);
  reach("binary-lab", [t, Bn.toggle(Bn.toggle(s0, 1), 7), all, Bn.setAdd(s0, 7, 7), Bn.setAdd(s0, 200, 100)]);
});
test("savings-growth: challenges reachable", () => {
  const s0 = G.initialState(), set = (s, kv) => Object.entries(kv).reduce((x, [k, v]) => G.set(x, k, v), s);
  reach("savings-growth", [set(s0, { rate: 10, years: 40 }), set(s0, { rate: 8 }), set(s0, { years: 30, rate: 8 }), set(s0, { P: 0, D: 100, years: 8 }), set(s0, { comp: "monthly" })]);
});
