// Tests for the round-2 chemistry & biology labs in sims/. Run from the app folder:
//   node --test "tests/sims-r2-chem.test.mjs"
// Each sim's pure `model` is checked against independently computed textbook values, and every module's
// contract fields, topics, challenges and quiz(r) problems are validated (no DOM is touched at import time).
import test from "node:test";
import assert from "node:assert/strict";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const IDS = ["titration", "reaction-rates", "half-life", "electron-config", "enzymes", "spectra"];
const MODS = {};
for (const id of IDS) MODS[id] = await import(`../sims/${id}.js`);
const GRADE_IDS = new Set(GRADES.map((g) => g.id));
const CATS = new Set(["method", "physical", "life", "body", "earth", "space", "environment", "chemistry", "physics"]);
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const close = (a, b, tol = 1e-9, msg = "") => assert.ok(Math.abs(a - b) <= tol, `${msg} expected ${b}, got ${a}`);

/* ------------------------------------------------------------ contract */
test("no DOM globals exist in node (imports did not need them)", () => {
  assert.equal(typeof globalThis.document, "undefined");
});

for (const id of IDS) {
  test(`${id}: module fields`, () => {
    const s = MODS[id].default;
    assert.ok(s, "default export");
    assert.equal(s.id, id);
    assert.ok(typeof s.title === "string" && s.title.length > 2);
    assert.equal(s.area, "science");
    assert.ok(CATS.has(s.category), `category ${s.category}`);
    assert.ok(Array.isArray(s.grades) && s.grades.length > 0);
    for (const g of s.grades) assert.ok(GRADE_IDS.has(g), `grade ${g}`);
    assert.ok(typeof s.icon === "string" && s.icon.length > 0);
    assert.ok(typeof s.desc === "string" && s.desc.length > 10);
    assert.ok(typeof s.lesson === "string" && s.lesson.length > 300, "lesson > 300 chars");
    assert.ok(Array.isArray(s.topics) && s.topics.length >= 3, "topics array");
    for (const t of s.topics) assert.ok(typeof t === "string" && t.length > 1 && t === t.toLowerCase(), `topic "${t}" lowercase`);
    assert.equal(new Set(s.topics).size, s.topics.length, "unique topics");
    assert.equal(typeof s.mount, "function");
    assert.equal(typeof s.quiz, "function");
    assert.ok(Array.isArray(s.challenges) && s.challenges.length >= 3 && s.challenges.length <= 6, "3-6 challenges");
    for (const c of s.challenges) {
      assert.ok(typeof c.text === "string" && c.text.length > 3);
      assert.equal(typeof c.check, "function");
      assert.ok(typeof c.hint === "string" && c.hint.length > 3);
    }
    assert.ok(MODS[id].model && typeof MODS[id].model === "object", "exports model");
    // balanced $ in lesson and challenge text
    for (const t of [s.lesson, ...s.challenges.flatMap((c) => [c.text, c.hint])]) assert.equal(dollars(t) % 2, 0, `unbalanced $ in ${t.slice(0, 60)}`);
  });

  test(`${id}: quiz(r) gives 3-5 valid problems for 60 seeds`, () => {
    const s = MODS[id].default;
    for (let seed = 1; seed <= 60; seed++) {
      const ps = s.quiz(makeRng(seed * 7919 + id.length));
      assert.ok(Array.isArray(ps) && ps.length >= 3 && ps.length <= 5, `seed ${seed}: ${ps && ps.length} problems`);
      for (const p of ps) validProblem(p, `${id} seed ${seed}`);
    }
  });
}

function dollars(t) { return (String(t).replace(/\\\$/g, "").match(/\$/g) || []).length; }

function validProblem(p, where) {
  assert.ok(p && typeof p === "object", where);
  const txt = (x) => typeof x === "string" && x.trim().length > 0;
  assert.ok(txt(p.q), `${where}: q`);
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every(txt), `${where}: hints`);
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every(txt), `${where}: steps`);
  assert.ok(p.data && typeof p.data === "object", `${where}: data`);
  assert.ok(p.a && KINDS.has(p.a.kind), `${where}: answer kind ${p.a && p.a.kind}`);
  const all = JSON.stringify(p);
  assert.ok(!/NaN|undefined|Infinity|\[object /.test(all), `${where}: bad text in ${all.slice(0, 300)}`);
  for (const t of [p.q, ...p.hints, ...p.steps, ...(p.choices || [])]) assert.equal(dollars(t) % 2, 0, `${where}: unbalanced $ in ${t}`);
  const a = p.a;
  if (a.kind === "num") assert.ok(Number.isFinite(a.value), `${where}: num value`);
  if (a.kind === "frac") assert.ok(Number.isInteger(a.n) && Number.isInteger(a.d) && a.d > 0 && gcd(a.n, a.d) === 1, `${where}: frac`);
  if (["choice", "multi", "order"].includes(a.kind)) {
    assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 6, `${where}: choices count`);
    assert.ok(p.choices.every(txt), `${where}: choice text`);
    assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate choices ${p.choices}`);
  }
  if (a.kind === "choice") {
    assert.ok(Number.isInteger(a.index) && a.index >= 0 && a.index < p.choices.length, `${where}: choice index`);
    assert.ok(p.data.correct !== undefined, `${where}: data.correct`);
    assert.equal(p.choices.filter((c) => c === p.data.correct).length, 1, `${where}: correct exactly once`);
    assert.equal(p.choices[a.index], p.data.correct, `${where}: index points at correct`);
  }
}

/* ----------------------------------------------------------- titration */
test("titration: strong/strong and weak/strong pH against textbook values", () => {
  const m = MODS.titration.model;
  const strong = { Ca: 0.1, Va: 25, Cb: 0.1, Ka: Infinity }, weak = { ...strong, Ka: 1.8e-5 };
  const pKa = -Math.log10(1.8e-5);
  close(m.eqVolume(strong), 25, 1e-12, "Veq");
  close(m.pHAt({ ...strong, Vb: 0 }), 1, 1e-6, "strong start");
  close(m.pHAt({ ...strong, Vb: 25 }), 7, 1e-6, "strong equivalence");
  close(m.pHTextbook({ ...strong, Vb: 25 }), 7, 1e-9, "strong equivalence (textbook)");
  // 12.5 mL: 1.25 mmol H+ left in 37.5 mL
  close(m.pHAt({ ...strong, Vb: 12.5 }), -Math.log10(1.25 / 37.5), 1e-4, "strong before");
  // 30 mL: 0.5 mmol OH- in 55 mL
  close(m.pHAt({ ...strong, Vb: 30 }), 14 + Math.log10(0.5 / 55), 1e-4, "strong after");
  // weak start: [H+] ≈ sqrt(Ka C)
  close(m.pHAt({ ...weak, Vb: 0 }), -Math.log10(Math.sqrt(1.8e-5 * 0.1)), 0.01, "weak start");
  // half-equivalence: pH = pKa
  close(m.pHTextbook({ ...weak, Vb: 12.5 }), pKa, 1e-9, "HH at half-eq");
  close(m.pHAt({ ...weak, Vb: 12.5 }), pKa, 0.01, "exact at half-eq");
  assert.equal(m.region({ ...weak, Vb: 12.5 }), "buffer");
  assert.equal(m.region({ ...weak, Vb: 25 }), "equivalence");
  assert.equal(m.region({ ...weak, Vb: 0 }), "start");
  assert.equal(m.region({ ...weak, Vb: 30 }), "after");
  // equivalence: salt 0.05 M, Kb = Kw/Ka, pOH = -log sqrt(Kb C)
  const eqPH = 14 + Math.log10(Math.sqrt((1e-14 / 1.8e-5) * 0.05));
  close(m.pHAt({ ...weak, Vb: 25 }), eqPH, 0.01, "weak equivalence");
  close(m.pHTextbook({ ...weak, Vb: 25 }), eqPH, 0.005, "weak equivalence textbook");
  assert.ok(eqPH > 8.6 && eqPH < 8.8);
  close(m.pHAt({ ...weak, Vb: 30 }), 14 + Math.log10(0.5 / 55), 0.01, "weak after");
  // curve is monotonic increasing
  const c = m.curve(weak, 50, 200);
  for (let i = 1; i < c.length; i++) assert.ok(c[i][1] >= c[i - 1][1] - 1e-9, "monotonic curve");
  // indicator ranges and colours
  const ind = Object.fromEntries(m.INDICATORS.map((i) => [i.id, [i.lo, i.hi]]));
  assert.deepEqual(ind, { mo: [3.1, 4.4], btb: [6.0, 7.6], php: [8.2, 10.0] });
  assert.equal(m.indicatorState("php", 7), "acid");
  assert.equal(m.indicatorState("php", 11), "base");
  assert.equal(m.indicatorState("btb", 6.8), "changing");
  assert.equal(m.bestIndicator(eqPH), "php");
  assert.equal(m.bestIndicator(7), "btb");
  // steepest segment finds the jump
  const pts = [0, 10, 20, 24, 24.9, 25.1, 26, 30].map((v) => [v, m.pHAt({ ...strong, Vb: v })]);
  const st = m.steepest(pts);
  assert.ok(st.a === 24.9 && st.b === 25.1);
  // challenges false at the start
  const ch = MODS.titration.default.challenges;
  const s0 = { acid: "strong", Ca: 0.1, vb: 0, veq: 25, pH: 1, indicator: "php", indicatorState: "acid", points: 1, detected: false };
  for (const c2 of ch) assert.equal(c2.check(s0), false);
  assert.ok(ch[0].check({ ...s0, vb: 25.05 }));
  assert.ok(ch[1].check({ ...s0, acid: "weak", vb: 12.5 }));
  assert.ok(ch[2].check({ ...s0, acid: "weak", vb: 25, indicatorState: "changing" }));
  assert.ok(!ch[2].check({ ...s0, acid: "weak", vb: 30, indicatorState: "base" }));
  assert.ok(ch[3].check({ ...s0, vb: 40, detected: true, points: 20 }));
});

/* ------------------------------------------------------ reaction-rates */
test("reaction-rates: Arrhenius, concentration and surface area", () => {
  const m = MODS["reaction-rates"].model;
  close(m.relRate({}), 1, 1e-12, "baseline");
  close(m.relRate({ conc: 2 }), 2, 1e-12, "rate ∝ conc");
  close(m.relRate({ conc: 0.5 }), 0.5, 1e-12);
  close(m.relRate({ k: 4 }), 4, 1e-12, "surface factor");
  close(m.cubeArea(2, 2) / m.cubeArea(2), 2, 1e-12, "cut into 8 cubes doubles area");
  // independent Arrhenius: ratio for Ea = 50 kJ/mol from 298 K to 308 K
  const ratio = Math.exp((50000 / 8.314) * (1 / 298 - 1 / 308));
  close(m.tempRatio(298, 308, 50000), ratio, 1e-9);
  assert.ok(ratio > 1.9 && ratio < 2.0, "10 °C roughly doubles");
  close(m.arrhenius(1e10, 50000, 300), 1e10 * Math.exp(-50000 / (8.314 * 300)), 1e-6);
  // temperature raises rate; catalyst raises rate
  assert.ok(m.relRate({ T: 35 }) > m.relRate({ T: 25 }));
  assert.ok(m.relRate({ catalyst: true }) > 10);
  close(m.relRate({ catalyst: true }), Math.exp((m.EA - m.EA_CAT) / (8.314 * 298.15)), 1e-6, "catalyst factor");
  assert.ok(m.successProb(25, false) > 0 && m.successProb(100, true) <= 1);
  close(m.doublingRule(20, 50), 8, 1e-12);
  const ch = MODS["reaction-rates"].default.challenges;
  const s0 = { T: 25, conc: 1, k: 1, catalyst: false, relRate: 1, successes: 0, catSuccesses: 0, collisions: 0, elapsed: 0, reactantsLeft: 24, running: false };
  for (const c of ch) assert.equal(c.check(s0), false);
  assert.ok(ch[0].check({ ...s0, T: 40, relRate: m.relRate({ T: 40 }) }));
  assert.ok(ch[1].check({ ...s0, conc: 0.5, relRate: 0.5 }));
  assert.ok(ch[2].check({ ...s0, k: 4, relRate: 4 }));
  assert.ok(ch[3].check({ ...s0, catalyst: true, catSuccesses: 20 }));
  assert.ok(ch[4].check({ ...s0, conc: 2, k: 4, T: 50, relRate: m.relRate({ conc: 2, k: 4, T: 50 }) }));
});

/* ----------------------------------------------------------- half-life */
test("half-life: exponential decay, dating and random sample", () => {
  const m = MODS["half-life"].model;
  close(m.remaining(800, 3 * 5730, 5730), 100, 1e-9, "N0/8 after 3 half-lives");
  close(m.fractionLeft(24, 8), 1 / 8, 1e-12);
  close(m.decayConstant(10), Math.LN2 / 10, 1e-15);
  close(m.c14Age(25), 11460, 1e-6);
  close(m.c14Age(50), 5730, 1e-6);
  close(m.ageFromFraction(0.125, 5730), 17190, 1e-6);
  close(m.halfLivesFor(1 / 16), 4, 1e-12);
  close(m.decayProb(10, 10), 0.5, 1e-12);
  const iso = Object.fromEntries(m.ISOTOPES.map((i) => [i.id, i.T]));
  assert.equal(iso.c14, 5730); assert.equal(iso.x, 10); assert.ok(Math.abs(iso.i131 - 8.0) < 0.1); assert.ok(Math.abs(iso.u238 - 4.47e9) < 0.01e9);
  // seeded lifetimes: deterministic and statistically close to the curve
  const a = m.lifetimes(4000, 42), b = m.lifetimes(4000, 42);
  assert.deepEqual(a, b);
  for (const hl of [1, 2, 3]) close(m.countLeft(a, hl) / 4000, 0.5 ** hl, 0.03, `fraction after ${hl}`);
  assert.equal(m.countLeft(a, 0), 4000);
  assert.equal(m.fmtNum(4.47e9), "4.47 billion");
  assert.equal(m.fmtNum(11460), "11,460");
  const ch = MODS["half-life"].default.challenges;
  const s0 = { isotope: "x", halfLives: 0, t: 0, unit: "seconds", remaining: 400, N0: 400, fraction: 1, predicted: 400, calcPercent: 50, calcAge: 5730, running: false };
  for (const c of ch) assert.equal(c.check(s0), false);
  assert.ok(ch[0].check({ ...s0, halfLives: 3, t: 30 }));
  assert.ok(ch[1].check({ ...s0, isotope: "c14", halfLives: 2, t: 11460 }));
  assert.ok(ch[2].check({ ...s0, fraction: 0.09 }));
  assert.ok(ch[3].check({ ...s0, calcPercent: 25 }));
  assert.ok(ch[4].check({ ...s0, isotope: "u238", halfLives: 1 }));
});

/* ----------------------------------------------------- electron-config */
test("electron-config: Aufbau, exceptions, shorthand, Hund and table position", () => {
  const m = MODS["electron-config"].model;
  const expect = {
    1: "1s1", 2: "1s2", 6: "1s2 2s2 2p2", 8: "1s2 2s2 2p4", 11: "1s2 2s2 2p6 3s1", 17: "1s2 2s2 2p6 3s2 3p5",
    20: "1s2 2s2 2p6 3s2 3p6 4s2", 24: "1s2 2s2 2p6 3s2 3p6 3d5 4s1", 26: "1s2 2s2 2p6 3s2 3p6 3d6 4s2",
    29: "1s2 2s2 2p6 3s2 3p6 3d10 4s1", 30: "1s2 2s2 2p6 3s2 3p6 3d10 4s2", 35: "1s2 2s2 2p6 3s2 3p6 3d10 4s2 4p5",
  };
  for (const [z, c] of Object.entries(expect)) assert.equal(m.config(Number(z)), c, `Z=${z}`);
  assert.equal(m.shorthand(26), "[Ar] 3d6 4s2");
  assert.equal(m.shorthand(24), "[Ar] 3d5 4s1");
  assert.equal(m.shorthand(29), "[Ar] 3d10 4s1");
  assert.equal(m.shorthand(8), "[He] 2s2 2p4");
  assert.equal(m.shorthand(11), "[Ne] 3s1");
  assert.equal(m.shorthand(1), "1s1");
  assert.equal(m.aufbauString(26), "1s2 2s2 2p6 3s2 3p6 4s2 3d6");
  for (let z = 1; z <= 36; z++) assert.equal(Object.values(m.fill(z)).reduce((a, b) => a + b, 0), z, `electrons Z=${z}`);
  // Hund's rule and unpaired counts
  assert.deepEqual(m.boxes("2p", 4), [2, 1, 1]);
  assert.deepEqual(m.boxes("3d", 6), [2, 1, 1, 1, 1]);
  const unp = { 1: 1, 2: 0, 6: 2, 7: 3, 8: 2, 10: 0, 24: 6, 25: 5, 26: 4, 29: 1, 30: 0 };
  for (const [z, u] of Object.entries(unp)) assert.equal(m.unpaired(Number(z)), u, `unpaired Z=${z}`);
  // valence, period, group, block
  const pos = { 1: [1, 1, "s"], 2: [1, 18, "s"], 6: [2, 14, "p"], 8: [2, 16, "p"], 11: [3, 1, "s"], 17: [3, 17, "p"], 20: [4, 2, "s"], 21: [4, 3, "d"], 24: [4, 6, "d"], 26: [4, 8, "d"], 29: [4, 11, "d"], 30: [4, 12, "d"], 31: [4, 13, "p"], 36: [4, 18, "p"] };
  for (const [z, [p, g, b]] of Object.entries(pos)) { assert.equal(m.period(Number(z)), p, `period ${z}`); assert.equal(m.group(Number(z)), g, `group ${z}`); assert.equal(m.block(Number(z)), b, `block ${z}`); }
  assert.equal(m.valence(8), 6); assert.equal(m.valence(17), 7); assert.equal(m.valence(11), 1); assert.equal(m.valence(35), 7);
  // learner arrangements
  assert.ok(m.checkArrangement(m.groundBoxes(26)).ground);
  const bad = m.groundBoxes(8); bad["2p"] = [2, 2, 0];
  const cb = m.checkArrangement(bad);
  assert.equal(cb.Z, 8); assert.equal(cb.hundOk, false); assert.equal(cb.ground, false);
  const skip = m.emptyBoxes(); skip["1s"] = [2]; skip["2p"] = [1, 0, 0];
  const cs = m.checkArrangement(skip);
  assert.equal(cs.aufbauOk, false); assert.equal(cs.firstGap, "2s");
  const crWrong = m.emptyBoxes(); Object.assign(crWrong, m.groundBoxes(24)); crWrong["4s"] = [2]; crWrong["3d"] = [1, 1, 1, 1, 0];
  assert.equal(m.checkArrangement(crWrong).ground, false, "Cr as 3d4 4s2 is not the ground state");
  assert.equal(m.pretty("[Ar] 3d10 4s1"), "[Ar] 3d¹⁰ 4s¹");
  const ch = MODS["electron-config"].default.challenges;
  const s0 = { Z: 0, ground: false, hundOk: true, aufbauOk: true, config: "", shorthand: null, unpaired: null };
  for (const c of ch) assert.equal(c.check(s0), false);
  assert.ok(ch[0].check({ ...s0, Z: 8, ground: true }));
  assert.ok(ch[1].check({ ...s0, Z: 7, ground: true, unpaired: 3 }));
  assert.ok(ch[3].check({ ...s0, Z: 24, ground: true }));
  assert.ok(ch[4].check({ ...s0, Z: 18, ground: true }));
  assert.ok(!ch[4].check({ ...s0, Z: 2, ground: true }));
});

/* ------------------------------------------------------------- enzymes */
test("enzymes: Michaelis-Menten, inhibition, temperature and pH optima", () => {
  const m = MODS.enzymes.model;
  close(m.mm(2, 100, 2), 50, 1e-12, "[S] = Km gives Vmax/2");
  close(m.mm(5, 80, 5), 40, 1e-12);
  close(m.mm(18, 100, 2), 90, 1e-12);
  assert.equal(m.mm(0, 100, 2), 0);
  close(m.sForFraction(0.9, 2), 18, 1e-12);
  close(m.kmApparent(2, 1, 1, "competitive"), 4, 1e-12, "competitive doubles Km at [I] = Ki");
  close(m.vmaxApparent(100, 1, 1, "noncompetitive"), 50, 1e-12, "non-competitive halves Vmax at [I] = Ki");
  close(m.kmApparent(2, 1, 1, "noncompetitive"), 2, 1e-12);
  close(m.vmaxApparent(100, 3, 1, "competitive"), 100, 1e-12);
  // optima: generic 37 °C / pH 7; pepsin pH 2
  close(m.tempFactor(37, 37), 1, 1e-12); close(m.pHFactor(7, 7), 1, 1e-12);
  const best = (f, lo, hi, st) => { let b = lo; for (let x = lo; x <= hi; x += st) if (f(x) > f(b)) b = x; return b; };
  close(best((T) => m.rate({ T, S: 10 }).v, 0, 80, 0.5), 37, 0.5, "temperature optimum");
  close(best((pH) => m.rate({ pH, S: 10 }).v, 0, 14, 0.1), 7, 0.11, "generic pH optimum");
  close(best((pH) => m.rate({ enzyme: "pepsin", pH, S: 10 }).v, 0, 14, 0.1), 2, 0.11, "pepsin pH optimum");
  // bell shape: falls steeply above the optimum (denaturation)
  assert.ok(m.tempFactor(50) < 0.2 && m.tempFactor(60) < 0.01 && m.tempFactor(25) > 0.5);
  assert.ok(37 - 25 > 0 && m.tempFactor(49) < m.tempFactor(25), "asymmetric: steeper above");
  // competitive inhibition is overcome at high [S]; non-competitive is not
  const comp = (S) => m.rate({ S, I: 2, inhibitor: "competitive" }).v, non = (S) => m.rate({ S, I: 2, inhibitor: "noncompetitive" }).v;
  assert.ok(comp(10000) > 99.5);
  assert.ok(non(10000) < 34);
  const ch = MODS.enzymes.default.challenges;
  const st = (o) => { const r = m.rate(o), e = m.enzymeById(o.enzyme || "generic"); return { enzyme: o.enzyme || "generic", T: o.T, pH: o.pH, S: o.S, I: o.I || 0, inhibitor: o.inhibitor || "none", v: r.v, vmax: e.Vmax, km: e.Km, Topt: e.Topt, pHopt: e.pHopt, vmaxApp: r.vmaxApp, kmApp: r.kmApp, fT: r.fT, fpH: r.fpH, satur: r.v / r.vmaxApp, product: 0, assayDone: false }; };
  const s0 = st({ T: 25, pH: 7, S: 5 });
  for (const c of ch) assert.equal(c.check(s0), false);
  assert.ok(ch[0].check(st({ T: 37, pH: 7, S: 20 })));
  assert.ok(ch[1].check(st({ T: 25, pH: 7, S: 2 })));
  assert.ok(ch[2].check(st({ T: 60, pH: 7, S: 5 })));
  assert.ok(ch[3].check(st({ enzyme: "pepsin", T: 37, pH: 2, S: 5 })));
  assert.ok(ch[4].check(st({ T: 37, pH: 7, S: 75, I: 2, inhibitor: "competitive" })));
  assert.ok(ch[5].check(st({ T: 37, pH: 7, S: 100, I: 1, inhibitor: "noncompetitive" })));
});

/* ------------------------------------------------------------- spectra */
test("spectra: Rydberg lines, photon energy, levels, flame colours", () => {
  const m = MODS.spectra.model;
  // independently: 1/λ = R (1/4 - 1/n²)
  const R = 1.097e7;
  const balmer = { 3: 656.3, 4: 486.1, 5: 434.0, 6: 410.2 };
  for (const [n2, nm] of Object.entries(balmer)) {
    const mine = 1e9 / (R * (1 / 4 - 1 / (n2 * n2)));
    close(m.lambdaNm(2, Number(n2)), mine, 1e-9);
    close(m.lambdaNm(2, Number(n2)), nm, 1, `Balmer ${n2}→2`);
  }
  close(m.lambdaNm(1, 2), 121.5, 1, "Lyman alpha");
  close(m.lambdaNm(3, 4), 1875, 2, "Paschen alpha");
  assert.equal(m.region(m.lambdaNm(1, 2)), "ultraviolet");
  assert.equal(m.region(m.lambdaNm(3, 4)), "infrared");
  assert.equal(m.region(656), "visible");
  assert.equal(m.colourName(656), "red"); assert.equal(m.colourName(410), "violet"); assert.equal(m.colourName(589), "yellow");
  // E = hc/λ
  close(m.photonJ(656.3), (6.626e-34 * 2.998e8) / 656.3e-9, 1e-30);
  close(m.photonEV(656.3), 1.89, 0.01);
  close(m.photonEV(m.lambdaNm(2, 3)), m.transitionEV(2, 3), 0.01, "E = hc/λ matches the level gap");
  close(m.levelEV(1), -13.6, 1e-12); close(m.levelEV(2), -3.4, 1e-12);
  assert.equal(m.seriesName(2), "Balmer"); assert.equal(m.seriesName(1), "Lyman");
  const fl = Object.fromEntries(m.FLAMES.map((f) => [f.id, f.colour]));
  assert.match(fl.li, /red|crimson/); assert.match(fl.na, /yellow/); assert.match(fl.k, /lilac/); assert.match(fl.cu, /green/); assert.match(fl.sr, /red/); assert.match(fl.ca, /orange/);
  for (const g of m.GASES) for (const nm of g.lines) assert.ok(nm >= 380 && nm <= 750, `${g.id} ${nm} visible`);
  const h = m.GASES.find((g) => g.id === "h");
  for (const nm of h.lines) assert.ok(Object.values(balmer).some((b) => Math.abs(b - nm) < 1));
  for (const nm of [380, 450, 520, 600, 700]) { const c = m.wavelengthRGB(nm); assert.ok(c.every((v) => v >= 0 && v <= 255)); }
  const ch = MODS.spectra.default.challenges;
  const s0 = { n: 1, emitted: [], absorbed: [], balmerFound: 0, redLine: false, lyman: false, absorbedFrom2: false, flame: null, flamesTested: 0, mysterySolved: 0, lastNm: null };
  for (const c of ch) assert.equal(c.check(s0), false);
  assert.ok(ch[0].check({ ...s0, redLine: true }));
  assert.ok(ch[1].check({ ...s0, balmerFound: 4 }));
  assert.ok(ch[5].check({ ...s0, mysterySolved: 2 }));
});
