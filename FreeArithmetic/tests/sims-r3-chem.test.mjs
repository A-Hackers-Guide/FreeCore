// Tests for the round-3 chemistry / earth labs in sims/ (particles, bonding, periodic-trends, rock-id, ocean-acid).
// Run from the app folder:  node --test "tests/sims-r3-chem.test.mjs"
// Part 1 checks every module's shape and quiz(r) output; part 2 checks each sim's pure `model`
// against textbook values typed in here independently; part 3 checks challenges against model states.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const IDS = ["particles", "bonding", "periodic-trends", "rock-id", "ocean-acid"];
const CATS = new Set(["method", "physical", "life", "body", "earth", "space", "environment", "chemistry", "physics"]);
const GRADE_IDS = new Set(GRADES.map((g) => g.id));
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const SEEDS = 60;

assert.equal(typeof globalThis.document, "undefined");
const M = {};
for (const id of IDS) {
  const f = new URL(`../sims/${id}.js`, import.meta.url);
  if (existsSync(f)) M[id] = await import(f);
}
assert.equal(typeof globalThis.document, "undefined", "a sim touched the DOM at import time");

const close = (got, want, tol, msg = "") => assert.ok(Math.abs(got - want) <= tol, `${msg} got ${got}, expected ${want} ± ${tol}`);
const dollars = (s) => (s.replace(/\\\$/g, "").match(/\$/g) || []).length;
const texts = (p) => [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || [])];

test("all five round-3 chemistry/earth sims exist", () => {
  assert.deepEqual(IDS.filter((id) => !M[id]), []);
});

/* ====================================================================================
   Part 1: module shape and quizzes
   ==================================================================================== */
for (const id of IDS) {
  if (!M[id]) continue;
  const sim = M[id].default;
  test(`${id}: module shape`, () => {
    assert.equal(sim.id, id);
    for (const k of ["title", "icon", "desc", "lesson"]) assert.ok(typeof sim[k] === "string" && sim[k].trim().length > 0, k);
    assert.ok(sim.lesson.length > 300, "lesson should explain the science");
    assert.equal(dollars(sim.lesson) % 2, 0, "balanced $ in lesson");
    assert.ok(!/ixl/i.test(sim.lesson + sim.desc + sim.title), "no IXL names");
    assert.equal(sim.area, "science");
    assert.ok(CATS.has(sim.category), "category " + sim.category);
    assert.ok(Array.isArray(sim.grades) && sim.grades.length > 0);
    for (const g of sim.grades) assert.ok(GRADE_IDS.has(g), "grade id " + g);
    assert.equal(new Set(sim.grades).size, sim.grades.length);
    assert.ok(Array.isArray(sim.topics) && sim.topics.length >= 3);
    for (const t of sim.topics) assert.ok(typeof t === "string" && t.trim() && t === t.toLowerCase(), "topic lowercase: " + t);
    assert.equal(new Set(sim.topics).size, sim.topics.length);
    assert.equal(typeof sim.mount, "function");
    assert.equal(typeof sim.quiz, "function");
    assert.ok(Array.isArray(sim.challenges) && sim.challenges.length >= 3 && sim.challenges.length <= 6);
    for (const c of sim.challenges) {
      assert.ok(typeof c.text === "string" && c.text.trim()); assert.ok(typeof c.hint === "string" && c.hint.trim());
      assert.equal(typeof c.check, "function");
      assert.equal(dollars(c.text) % 2, 0); assert.equal(dollars(c.hint) % 2, 0);
    }
    const model = M[id].model;
    assert.equal(typeof model.initialState, "function");
    assert.equal(typeof model.snapshot, "function");
  });

  test(`${id}: quiz(r) gives 3-5 valid problems for ${SEEDS} seeds`, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const ps = sim.quiz(makeRng(seed * 7919 + id.length));
      assert.ok(Array.isArray(ps) && ps.length >= 3 && ps.length <= 5, `${id} seed ${seed}: count`);
      assert.deepEqual(JSON.stringify(sim.quiz(makeRng(seed * 7919 + id.length))), JSON.stringify(ps), "deterministic for a seed");
      for (const p of ps) {
        const where = `${id} seed ${seed}: ${String(p.q).slice(0, 60)}`;
        assert.ok(typeof p.q === "string" && p.q.trim(), where + " q");
        assert.ok(Array.isArray(p.hints) && p.hints.length >= 1, where + " hints");
        assert.ok(Array.isArray(p.steps) && p.steps.length >= 1, where + " steps");
        for (const t of [...p.hints, ...p.steps]) assert.ok(typeof t === "string" && t.trim(), where + " empty hint/step");
        assert.ok(p.data && typeof p.data === "object", where + " data");
        assert.ok(p.a && KINDS.has(p.a.kind), where + " answer kind");
        for (const t of texts(p)) {
          assert.ok(!/NaN|undefined|Infinity|\[object|null/.test(t), where + " bad text: " + t);
          assert.equal(dollars(t) % 2, 0, where + " unbalanced $: " + t);
        }
        if (p.a.kind === "num") {
          assert.ok(Number.isFinite(p.a.value), where + " finite value");
          if (p.a.tol != null) assert.ok(p.a.tol >= 0 && p.a.tol <= Math.max(0.5, Math.abs(p.a.value) * 0.1), where + " sane tol");
        }
        if (p.a.kind === "choice") {
          assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 6, where + " 2-6 choices");
          assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, where + " index");
          assert.equal(new Set(p.choices).size, p.choices.length, where + " duplicate choices");
        }
      }
    }
  });

  test(`${id}: no challenge is already met on the initial state`, () => {
    const s = M[id].model.snapshot(M[id].model.initialState());
    for (const [i, c] of sim.challenges.entries()) assert.equal(!!c.check(s), false, `challenge ${i + 1} true at start`);
    assert.ok(!/NaN/.test(JSON.stringify(s)), "initial snapshot has no NaN");
  });
}

/* ====================================================================================
   Part 2: models against textbook values
   ==================================================================================== */

/* ---------------------------------------------------------------- particles */
if (M.particles) {
  const model = M.particles.model, S = model.SUBS;
  test("particles: melting and boiling points at 1 atm", () => {
    const want = { water: [0, 100], ethanol: [-114, 78], nitrogen: [-210, -196], iron: [1538, 2862], oxygen: [-218, -183] };
    for (const [k, [mp, bp]] of Object.entries(want)) { assert.equal(S[k].mp, mp, k + " mp"); assert.equal(S[k].bp, bp, k + " bp"); }
    // water's textbook thermal constants
    assert.equal(S.water.cl, 4186); close(S.water.cs, 2100, 50); close(S.water.cg, 2010, 50);
    assert.equal(S.water.Lf, 334000); assert.equal(S.water.Lv, 2260000);
    // room temperature (20 °C) states
    assert.equal(model.phaseAt("water", 20), "liquid"); assert.equal(model.phaseAt("ethanol", 20), "liquid");
    assert.equal(model.phaseAt("nitrogen", 20), "gas"); assert.equal(model.phaseAt("oxygen", 20), "gas"); assert.equal(model.phaseAt("iron", 20), "solid");
  });
  test("particles: Q = mcΔT and Q = mL along the heating curve", () => {
    close(model.heatQ(0.5, 4186, 20), 0.5 * 4186 * 20, 1e-9);
    close(model.latentQ(2, 334000), 668000, 1e-9);
    // 1 kg of water, -30 °C ice to 130 °C steam
    const want = 1 * 2100 * 30 + 334000 + 4186 * 100 + 2260000 + 2010 * 30;
    close(model.totalEnergy("water", 1), want, 1e-6);
    const iceEnd = 2100 * 30;
    let st = model.stateAt("water", 1, iceEnd / 2);
    close(st.T, -15, 1e-9); assert.equal(st.phase, "solid");
    st = model.stateAt("water", 1, iceEnd + 334000 / 2);
    assert.equal(st.phase, "melting"); close(st.T, 0, 1e-12); close(st.meltFrac, 0.5, 1e-9);
    st = model.stateAt("water", 1, iceEnd + 334000 + 4186 * 25);
    assert.equal(st.phase, "liquid"); close(st.T, 25, 1e-9);
    st = model.stateAt("water", 1, iceEnd + 334000 + 418600 + 2260000 * 0.25);
    assert.equal(st.phase, "boiling"); close(st.T, 100, 1e-12); close(st.boilFrac, 0.25, 1e-9);
    st = model.stateAt("water", 1, iceEnd + 334000 + 418600 + 2260000 + 2010 * 10);
    assert.equal(st.phase, "gas"); close(st.T, 110, 1e-9);
    // boiling 1 kg needs far more than warming it from 0 to 100 °C
    assert.ok(model.latentQ(1, S.water.Lv) > 5 * model.heatQ(1, S.water.cl, 100));
    // mass scaling: 2 kg needs twice the energy for the same temperature
    close(model.energyToTemp("water", 2, 50), 2 * model.energyToTemp("water", 1, 50), 1e-6);
    const T0 = model.stateAt("water", 1, 1.2e6).T, SS = { sub: "water", m: 1, E: 1.2e6, seen: [] };
    model.setMass(SS, 1.7);
    close(model.stateAt("water", 1.7, SS.E).T, T0, 1e-9, "changing mass keeps temperature");
  });
  test("particles: energyToTemp inverts stateAt for every substance; temperature never falls as energy rises", () => {
    for (const k of model.SUB_IDS) {
      const s = S[k];
      for (const T of [s.Tmin + 1, (s.Tmin + s.mp) / 2, (s.mp + s.bp) / 2, (s.bp + s.Tmax) / 2, s.Tmax - 1]) close(model.stateAt(k, 1, model.energyToTemp(k, 1, T)).T, T, 1e-6, k);
      let last = -Infinity;
      const tot = model.totalEnergy(k, 1);
      for (let i = 0; i <= 200; i++) { const t = model.stateAt(k, 1, tot * i / 200).T; assert.ok(t >= last - 1e-9, k + " monotonic"); last = t; }
      assert.ok(s.Lv > s.Lf, k + ": vaporising takes more energy than melting");
    }
    const SS = model.initialState(); model.setSub(SS, "nitrogen"); model.advance(SS, 1e9);
    assert.equal(model.snapshot(SS).phase, "gas"); assert.ok(SS.seen.includes("gas") && SS.seen.includes("solid"));
    model.advance(SS, -1e9); assert.equal(SS.E, 0);
  });
}

/* ---------------------------------------------------------------- bonding */
if (M.bonding) {
  const model = M.bonding.model, EL = model.EL;
  test("bonding: Pauling electronegativities and valence electrons", () => {
    const en = { H: 2.20, Li: 0.98, C: 2.55, N: 3.04, O: 3.44, F: 3.98, Na: 0.93, Mg: 1.31, Al: 1.61, P: 2.19, S: 2.58, Cl: 3.16, K: 0.82, Ca: 1.00 };
    const ve = { H: 1, Li: 1, Na: 1, K: 1, Mg: 2, Ca: 2, Al: 3, C: 4, N: 5, P: 5, O: 6, S: 6, F: 7, Cl: 7 };
    assert.deepEqual(Object.keys(EL).sort(), Object.keys(en).sort());
    for (const s of Object.keys(en)) { assert.equal(EL[s].en, en[s], s + " EN"); assert.equal(EL[s].ve, ve[s], s + " ve"); }
    close(model.dEN("Na", "Cl"), 2.23, 1e-9); close(model.dEN("H", "O"), 1.24, 1e-9); close(model.dEN("C", "H"), 0.35, 1e-9);
    assert.equal(model.bondClass(2.23), "ionic"); assert.equal(model.bondClass(1.24), "polar covalent"); assert.equal(model.bondClass(0.35), "nonpolar covalent");
    assert.equal(model.bondClass(0.4), "polar covalent"); assert.equal(model.bondClass(1.7), "polar covalent"); assert.equal(model.bondClass(1.71), "ionic");
    assert.deepEqual(model.lewisDots(5), [2, 1, 1, 1]); assert.deepEqual(model.lewisDots(8), [2, 2, 2, 2]);
  });
  test("bonding: ionic formulas by charge balance", () => {
    const want = [["Na", "Cl", "NaCl"], ["Mg", "Cl", "MgCl2"], ["Al", "O", "Al2O3"], ["Ca", "F", "CaF2"], ["K", "S", "K2S"], ["Mg", "N", "Mg3N2"], ["Li", "O", "Li2O"], ["Al", "Cl", "AlCl3"], ["Ca", "O", "CaO"]];
    for (const [a, b, f] of want) { assert.equal(model.compound(a, b).formula, f); assert.equal(model.compound(b, a).formula, f, "order of picking does not matter"); }
    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    for (const m of ["Li", "Na", "K", "Mg", "Ca", "Al"]) for (const x of ["H", "F", "Cl", "O", "S", "N", "P"]) {
      const c = model.compound(m, x);
      assert.equal(c.type, "ionic");
      const [nx, ny] = c.ratio;
      assert.equal(nx * EL[m].ion + ny * EL[x].ion, 0, `${m}${x} neutral`);
      assert.equal(gcd(nx, ny), 1, "lowest whole numbers");
    }
    assert.equal(model.compound("Na", "K").type, "metallic");
  });
  test("bonding: covalent molecules, bond orders, shapes and polarity", () => {
    const want = [["H", "O", "H2O", 1, "bent", true], ["N", "H", "NH3", 1, "trigonal pyramidal", true], ["C", "H", "CH4", 1, "tetrahedral", false],
      ["C", "O", "CO2", 2, "linear", false], ["N", "N", "N2", 3, null, false], ["O", "O", "O2", 2, null, false], ["H", "Cl", "HCl", 1, null, true],
      ["C", "Cl", "CCl4", 1, "tetrahedral", false], ["P", "Cl", "PCl3", 1, "trigonal pyramidal", true], ["H", "H", "H2", 1, null, false], ["C", "S", "CS2", 2, "linear", false], ["H", "S", "H2S", 1, "bent", true]];
    for (const [a, b, f, order, shape, polar] of want) {
      const c = model.compound(a, b);
      assert.equal(c.formula, f, a + b); assert.equal(c.bondOrder, order, f + " bond order");
      if (shape) assert.equal(c.shape, shape, f + " shape");
      assert.equal(c.polarMolecule, polar, f + " polarity");
    }
    assert.equal(model.sharedPairs(model.compound("C", "O")), 4); assert.equal(model.sharedPairs(model.compound("N", "N")), 3); assert.equal(model.sharedPairs(model.compound("H", "O")), 2);
    // every buildable covalent molecule obeys the octet (duet for H) on each atom
    const non = model.SYMS.filter((s) => !EL[s].metal);
    for (const a of non) for (const b of non) {
      const c = model.compound(a, b);
      if (!c.buildable) continue;
      const shell = (s) => (s === "H" ? 2 : 8);
      assert.equal(2 * c.lpCentral + 2 * c.nTerm * c.bondOrder, shell(c.central), `${c.formula} central octet`);
      assert.equal(2 * c.lpTerminal + 2 * c.bondOrder, shell(c.terminal), `${c.formula} terminal octet`);
    }
  });
}

/* ---------------------------------------------------------------- periodic-trends */
if (M["periodic-trends"]) {
  const model = M["periodic-trends"].model, v = model.value;
  test("periodic-trends: reference values", () => {
    assert.equal(model.ELS.length, 56);
    model.ELS.forEach((e, i) => assert.equal(e.Z, i + 1));
    const ie = { H: 1312, He: 2372, Li: 520, Na: 496, K: 419, F: 1681, Ne: 2081, Cl: 1251, Ar: 1521, N: 1402, O: 1314, Be: 900, B: 801, Mg: 738, Al: 578, Cs: 376 };
    for (const [s, x] of Object.entries(ie)) close(v(s, "ie"), x, 1, s + " IE1");
    const en = { F: 3.98, O: 3.44, Cl: 3.16, N: 3.04, C: 2.55, H: 2.20, Na: 0.93, K: 0.82, Cs: 0.79, Li: 0.98, Br: 2.96 };
    for (const [s, x] of Object.entries(en)) assert.equal(v(s, "en"), x, s + " EN");
    for (const s of ["He", "Ne", "Ar"]) assert.equal(v(s, "en"), null);
    close(v("Fe", "mp"), 1538, 0.5); close(v("Na", "mp"), 97.8, 0.1); close(v("Fe", "density"), 7.874, 0.01);
    close(v("Al", "density"), 2.70, 0.01); close(v("Cu", "density"), 8.96, 0.01); close(v("Br", "mp"), -7.2, 0.1);
    // positions
    assert.deepEqual(model.members("period-2"), ["Li", "Be", "B", "C", "N", "O", "F", "Ne"]);
    assert.deepEqual(model.members("group-1"), ["H", "Li", "Na", "K", "Rb", "Cs"]);
    assert.deepEqual(model.members("group-17"), ["F", "Cl", "Br", "I"]);
  });
  test("periodic-trends: trends and exceptions", () => {
    const p2 = ["Li", "Be", "B", "C", "N", "O", "F"].map((s) => v(s, "radius"));
    for (let i = 1; i < p2.length; i++) assert.ok(p2[i] < p2[i - 1], "radius falls across period 2");
    assert.equal(model.trend(model.series("period-2", "radius")), "decreasing");
    const g1 = model.series("group-1", "ie").filter((x) => x.sym !== "H").map((x) => x.v);
    for (let i = 1; i < g1.length; i++) assert.ok(g1[i] < g1[i - 1], "IE falls down group 1");
    assert.equal(model.trend(model.series("group-1", "ie")), "decreasing");
    const g1r = model.series("group-1", "radius").map((x) => x.v);
    for (let i = 1; i < g1r.length; i++) assert.ok(g1r[i] > g1r[i - 1], "radius grows down group 1");
    assert.equal(model.extreme(model.series("period-3", "ie")).sym, "Ar");
    assert.equal(model.extreme(model.ELS.map((e) => ({ sym: e.sym, v: e.en }))).sym, "F");
    assert.equal(model.extreme(model.ELS.map((e) => ({ sym: e.sym, v: e.ie }))).sym, "He");
    assert.equal(model.extreme(model.ELS.map((e) => ({ sym: e.sym, v: e.en })), "min").sym, "Cs");
    assert.ok(v("O", "ie") < v("N", "ie")); assert.ok(v("B", "ie") < v("Be", "ie")); assert.ok(v("S", "ie") < v("P", "ie")); assert.ok(v("Al", "ie") < v("Mg", "ie"));
    for (const [a, b] of model.EXCEPTIONS) assert.ok(model.isException(b, a));
    assert.equal(model.isException("Na", "Mg"), false);
    assert.equal(model.norm("ie", model.range("ie").max), 1); assert.equal(model.norm("ie", model.range("ie").min), 0);
    assert.match(model.color(0), /^rgb\(/); assert.equal(model.color(null), null);
  });
}

/* ---------------------------------------------------------------- rock-id */
if (M["rock-id"]) {
  const model = M["rock-id"].model, SM = model.SAMPLES;
  test("rock-id: Mohs scale, streaks and special tests", () => {
    const mohs = Object.fromEntries(model.MOHS);
    assert.deepEqual([mohs.talc, mohs.gypsum, mohs.calcite, mohs.fluorite, mohs.apatite, mohs["orthoclase feldspar"], mohs.quartz, mohs.topaz, mohs.corundum, mohs.diamond], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    assert.equal(SM.talc.H, 1); assert.equal(SM.gypsum.H, 2); assert.equal(SM.calcite.H, 3); assert.equal(SM.feldspar.H, 6); assert.equal(SM.quartz.H, 7);
    close(SM.halite.H, 2.5, 0.01); assert.ok(SM.pyrite.H >= 6 && SM.pyrite.H <= 6.5); assert.ok(SM.magnetite.H >= 5.5 && SM.magnetite.H <= 6.5);
    assert.equal(SM.hematite.streak, "red-brown"); assert.equal(SM.pyrite.streak, "greenish-black"); assert.equal(SM.magnetite.streak, "black");
    assert.deepEqual(model.IDS.filter((id) => SM[id].fizz).sort(), ["calcite", "limestone", "marble"]);
    assert.deepEqual(model.IDS.filter((id) => SM[id].mag), ["magnetite"]);
    // scratch tests: fingernail 2.5, coin 3.5, steel 5.5, glass 5.5
    assert.equal(model.outcome("gypsum", "nail"), "scratched"); assert.equal(model.outcome("talc", "nail"), "scratched");
    assert.equal(model.outcome("calcite", "nail"), "not scratched"); assert.equal(model.outcome("calcite", "coin"), "scratched");
    assert.equal(model.outcome("quartz", "steel"), "not scratched"); assert.equal(model.outcome("quartz", "glass"), "scratches the glass");
    assert.equal(model.outcome("calcite", "glass"), "does not scratch glass"); assert.equal(model.outcome("marble", "acid").startsWith("fizzes"), true);
    assert.equal(model.outcome("magnetite", "magnet"), "attracts the magnet");
    const groups = { obsidian: "igneous-extrusive", basalt: "igneous-extrusive", pumice: "igneous-extrusive", granite: "igneous-intrusive", slate: "metamorphic-foliated", gneiss: "metamorphic-foliated", marble: "metamorphic-nonfoliated", shale: "sedimentary", conglomerate: "sedimentary" };
    for (const [k, g] of Object.entries(groups)) assert.equal(SM[k].group, g, k);
    assert.equal(model.IDS.length, 21);
  });
  test("rock-id: the key narrows correctly and every sample can be identified", () => {
    const tests = Object.keys(model.TESTS);
    const sig = (id) => tests.map((t) => model.outcome(id, t)).join("|");
    assert.equal(new Set(model.IDS.map(sig)).size, model.IDS.length, "every sample has a unique set of results");
    for (const id of model.IDS) {
      const S = model.initialState(); model.newSample(S, id);
      let prev = model.candidates(S.tests).length;
      for (const t of tests) {
        model.runTest(S, t);
        const c = model.candidates(S.tests);
        assert.ok(c.includes(id), id + " stays a candidate"); assert.ok(c.length <= prev); prev = c.length;
      }
      assert.equal(prev, 1, id + " narrowed to one");
      assert.equal(model.identify(S, id), true); assert.equal(S.solved[0].left, 1);
    }
    const S = model.initialState(); assert.equal(model.identify(S, "basalt"), false); assert.equal(S.wrong, 1);
    let n = 0; const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 50; i++) { const id = model.pickSample("metamorphic", rnd, "slate"); assert.ok(["marble", "gneiss"].includes(id)); }
  });
}

/* ---------------------------------------------------------------- ocean-acid */
if (M["ocean-acid"]) {
  const model = M["ocean-acid"].model;
  test("ocean-acid: rain pH, scrubbers, lakes and statues", () => {
    close(model.rainPH(0, 0, false, false), 5.6, 1e-9, "clean rain");
    const worst = model.rainPH(100, 100, false, false);
    assert.ok(worst < 4.5 && worst > 3.5, "full emissions give strong acid rain");
    assert.ok(model.rainPH(100, 100, true, false) > worst, "scrubbers help");
    assert.ok(model.rainPH(100, 100, true, true) > model.rainPH(100, 100, true, false), "catalytic converters help");
    let last = 99; for (let s = 0; s <= 100; s += 10) { const p = model.rainPH(s, 20, false, false); assert.ok(p < last); last = p; }
    close(model.erosionFactor(4.6), 10, 1e-9, "one pH unit = 10× the H+");
    close(model.lakePH(5.6, "granite"), 6.8, 1e-9); assert.equal(model.survivors(model.lakePH(5.6, "granite")).length, 7);
    assert.ok(model.lakePH(worst, "granite") < 4.5); assert.ok(model.lakePH(worst, "limestone") > 7, "limestone buffers");
    assert.deepEqual(model.survivors(4.2), ["frogs"]); assert.equal(model.survivors(5.0).length, 3);
  });
  test("ocean-acid: ocean pH calibration, log scale and aragonite saturation", () => {
    close(model.oceanPH(280), 8.18, 1e-9); close(model.oceanPH(420), 8.07, 0.02); close(model.oceanPH(560), 7.95, 0.03);
    assert.ok(model.oceanPH(1000) > 7.7 && model.oceanPH(1000) < 7.85);
    close(model.hRatio(8.1, 8.0), 10 ** 0.1, 1e-12); close((model.hRatio(8.1, 8.0) - 1) * 100, 25.9, 0.1, "about 26% more H+");
    close(model.hRatio(8, 7), 10, 1e-9);
    close(model.omega(280, "polar"), 1.6, 1e-9); close(model.omega(model.dissolveCO2("polar"), "polar"), 1, 1e-9);
    const t = model.dissolveCO2("polar"); assert.ok(t > 560 && t < 640, "polar water undersaturates near 600 ppm: " + t);
    assert.ok(model.omega(420, "tropical") > 3 && model.omega(420, "tropical") < model.omega(280, "tropical"));
    assert.ok(model.dissolveCO2("tropical") > 1000);
    assert.equal(model.shellStatus(0.9), "dissolving!"); assert.equal(model.shellStatus(3.5), "healthy growth");
    const S = model.initialState(); model.setCO2(S, 420);
    assert.equal(model.checkRatio(S, 1.2).ok, false); assert.equal(model.checkRatio(S, model.hRatio(8.18, model.oceanPH(420))).ok, true); assert.ok(S.ratioSolved);
  });
}

/* ====================================================================================
   Part 3: challenges are reachable (model states that should satisfy them)
   ==================================================================================== */
const reach = (id, mutate, idx) => {
  if (!M[id]) return;
  const { model, default: sim } = M[id];
  const S = model.initialState();
  mutate(S, model);
  const s = model.snapshot(S);
  for (const i of idx) assert.ok(sim.challenges[i].check(s), `${id} challenge ${i + 1} should be met`);
};
test("challenges can be met by sensible lab settings", () => {
  reach("particles", (S, m) => { m.advance(S, m.energyToTemp("water", 1, 25)); }, [0]);
  reach("particles", (S, m) => { m.advance(S, m.energyToTemp("water", 1, 100) + 0.5 * m.SUBS.water.Lv); }, [1]);
  reach("particles", (S, m) => { m.setSub(S, "nitrogen"); m.advance(S, 1e9); }, [2, 4]);
  reach("particles", (S, m) => { m.setSub(S, "iron"); m.advance(S, m.energyToTemp("iron", 1, 2000)); }, [3]);
  reach("bonding", (S) => { S.a = "Mg"; S.b = "Cl"; }, [0]);
  reach("bonding", (S) => { S.a = "C"; S.b = "O"; }, [1]);
  reach("bonding", (S) => { S.a = "H"; S.b = "O"; }, [2]);
  reach("bonding", (S) => { S.a = "N"; S.b = "N"; }, [3]);
  reach("bonding", (S) => { S.a = "C"; S.b = "H"; }, [4]);
  reach("periodic-trends", (S) => { S.prop = "ie"; S.sel = "Ar"; }, [0]);
  reach("periodic-trends", (S) => { S.chart = "period-2"; }, [1]);
  reach("periodic-trends", (S) => { S.prop = "en"; S.sel = "F"; }, [2]);
  reach("periodic-trends", (S) => { S.prop = "ie"; S.a = "O"; S.b = "N"; S.chart = "group-1"; }, [3, 4]);
  reach("rock-id", (S, m) => { m.newSample(S, "obsidian"); m.runTest(S, "look"); m.identify(S, "obsidian"); }, [0]);
  reach("rock-id", (S, m) => { m.newSample(S, "limestone"); m.runTest(S, "acid"); m.identify(S, "limestone"); }, [1]);
  reach("rock-id", (S, m) => { m.newSample(S, "hematite"); m.runTest(S, "streak"); m.identify(S, "hematite"); }, [2]);
  reach("rock-id", (S, m) => { m.newSample(S, "slate"); for (const t of Object.keys(m.TESTS)) m.runTest(S, t); m.identify(S, "slate"); }, [3, 4]);
  reach("ocean-acid", (S, m) => { m.setRain(S, { so2: 100, nox: 100 }); m.setRain(S, { scrub: true, cat: true, nox: 50 }); }, [0]);
  reach("ocean-acid", (S, m) => { m.setRain(S, { so2: 100, nox: 100, rock: "limestone" }); }, [1]);
  reach("ocean-acid", (S, m) => { m.setCO2(S, 280); m.setCO2(S, 420); }, [2]);
  reach("ocean-acid", (S, m) => { S.region = "polar"; m.setCO2(S, 600); }, [3]);
  reach("ocean-acid", (S, m) => { m.setCO2(S, 500); m.checkRatio(S, m.hRatio(8.18, m.oceanPH(500))); }, [4]);
});
