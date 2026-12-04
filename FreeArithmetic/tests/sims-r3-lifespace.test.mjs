// Tests for the round-3 life/space labs in sims/ (energy-pyramid, photo-rate, carbon-cycle, exoplanets, galaxies).
// Run from the app folder:  node --test "tests/sims-r3-lifespace.test.mjs"
// Part 1 checks every module's shape and quiz(r) output; part 2 checks each sim's pure `model`
// against textbook science recomputed here; part 3 checks challenges against model states.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const IDS = ["energy-pyramid", "photo-rate", "carbon-cycle", "exoplanets", "galaxies"];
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
const rel = (got, want, frac, msg = "") => assert.ok(Math.abs(got - want) <= frac * Math.abs(want) + 1e-12, `${msg} got ${got}, expected ${want} (±${frac * 100}%)`);
const dollars = (s) => (s.replace(/\\\$/g, "").match(/\$/g) || []).length;
const texts = (p) => [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || [])];

test("all five round-3 life/space sims exist", () => {
  assert.deepEqual(IDS.filter((id) => !M[id]), []);
});

/* ====================================================================================
   Part 1: module shape and quizzes
   ==================================================================================== */
for (const id of IDS) {
  if (!M[id]) continue;
  const sim = M[id].default;
  test(`${id}: module shape`, () => {
    assert.ok(sim && typeof sim === "object", "default export");
    assert.equal(sim.id, id);
    for (const k of ["title", "icon", "desc", "lesson"]) assert.ok(typeof sim[k] === "string" && sim[k].trim().length > 0, k);
    assert.ok(sim.lesson.length > 300, "lesson should explain the science");
    assert.equal(dollars(sim.lesson) % 2, 0, "balanced $ in lesson");
    assert.ok(!/ixl/i.test(sim.lesson + sim.desc + sim.title), "no IXL names");
    assert.equal(sim.area, "science");
    assert.ok(CATS.has(sim.category), "category");
    assert.ok(Array.isArray(sim.grades) && sim.grades.length > 0, "grades");
    for (const g of sim.grades) assert.ok(GRADE_IDS.has(g), "grade id " + g);
    assert.equal(new Set(sim.grades).size, sim.grades.length, "no duplicate grades");
    assert.ok(Array.isArray(sim.topics) && sim.topics.length >= 3, "topics array");
    for (const t of sim.topics) assert.ok(typeof t === "string" && t.trim() && t === t.toLowerCase(), "topic lowercase: " + t);
    assert.equal(new Set(sim.topics).size, sim.topics.length, "no duplicate topics");
    assert.equal(typeof sim.mount, "function");
    assert.equal(typeof sim.quiz, "function");
    assert.ok(Array.isArray(sim.challenges) && sim.challenges.length >= 3 && sim.challenges.length <= 6, "3-6 challenges");
    for (const c of sim.challenges) {
      assert.ok(typeof c.text === "string" && c.text.trim(), "challenge text");
      assert.ok(typeof c.hint === "string" && c.hint.trim(), "challenge hint");
      assert.equal(typeof c.check, "function");
      assert.equal(dollars(c.text) % 2, 0); assert.equal(dollars(c.hint) % 2, 0);
    }
    const model = M[id].model;
    assert.ok(model && typeof model === "object", "exports model");
    assert.equal(typeof model.initialState, "function");
    assert.equal(typeof model.snapshot, "function");
  });

  test(`${id}: quiz(r) gives 3-5 valid problems for ${SEEDS} seeds`, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const ps = sim.quiz(makeRng(seed * 7919 + id.length));
      assert.ok(Array.isArray(ps) && ps.length >= 3 && ps.length <= 5, `${id} seed ${seed}: count ${ps && ps.length}`);
      assert.deepEqual(JSON.stringify(sim.quiz(makeRng(seed * 7919 + id.length))), JSON.stringify(ps), "deterministic for a seed");
      for (const p of ps) {
        const where = `${id} seed ${seed}: ${String(p.q).slice(0, 60)}`;
        assert.ok(typeof p.q === "string" && p.q.trim(), where + " q");
        assert.ok(Array.isArray(p.hints) && p.hints.length >= 1, where + " hints");
        assert.ok(Array.isArray(p.steps) && p.steps.length >= 1, where + " steps");
        for (const t of [...p.hints, ...p.steps]) assert.ok(typeof t === "string" && t.trim(), where + " empty hint/step");
        assert.ok(p.data && typeof p.data === "object", where + " data");
        assert.ok(p.a && KINDS.has(p.a.kind), where + " answer kind " + (p.a && p.a.kind));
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
          assert.equal(new Set(p.choices).size, p.choices.length, where + " duplicate choices (correct must appear exactly once)");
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
   Part 2: science models vs textbook values
   ==================================================================================== */

/* ---------------------------------------------------------------- energy-pyramid */
if (M["energy-pyramid"]) {
  const m = M["energy-pyramid"].model;
  test("energy-pyramid: 10% rule", () => {
    assert.deepEqual(m.levelEnergies(10000, 10, 5).map((x) => Math.round(x * 1e6) / 1e6), [10000, 1000, 100, 10, 1]);
    close(m.energyAt(5000, 20, 3), 5000 * 0.2 * 0.2, 1e-9);
    close(m.energyAt(8000, 5, 4), 8000 * 0.05 ** 3, 1e-12);
    close(m.producerNeeded(1, 10, 3), 100, 1e-9, "1 kJ at level 3 needs 100 kJ of producers");
    close(m.producerNeeded(10, 10, 4), 10000, 1e-6);
    close(m.efficiency(10000, 1000), 10, 1e-12);
    assert.equal(m.levelsSupported(10000, 10, 1), 5);
    assert.equal(m.levelsSupported(10000, 5, 1), 4);
  });
  test("energy-pyramid: removal and inverted pyramids", () => {
    assert.deepEqual(m.afterRemoval([100, 10, 1], 2), [100, 0, 0]);
    assert.deepEqual(m.afterRemoval([100, 10, 1], 0), [100, 10, 1]);
    const S = m.initialState(); S.picks = ["oak", "caterpillar", "songbird", "snake", "hawk"]; S.n = 3; S.E0 = 10000;
    const s = m.snapshot(S);
    close(s.numbers[0], 1, 1e-9, "one oak tree"); assert.ok(s.numbers[1] > 1000, "thousands of caterpillars");
    assert.ok(s.numbersInverted);
    const g = m.snapshot(m.initialState());
    assert.ok(!g.numbersInverted && !g.biomassInverted, "grass chain is upright");
    for (let i = 1; i < g.energies.length; i++) assert.ok(g.energies[i] < g.energies[i - 1], "energy pyramid always upright");
    const A = m.initialState(); A.picks = ["algae", "zooplankton", "smallfish", "bigfish", "shark"];
    assert.ok(m.snapshot(A).biomassInverted, "aquatic biomass pyramid can be inverted");
    for (const k of Object.keys(m.ORGS)) assert.ok(m.ORGS[k].per > 0 && m.ORGS[k].stay > 0 && m.ORGS[k].level >= 1 && m.ORGS[k].level <= 5, k);
    for (let L = 1; L <= 5; L++) assert.ok(m.byLevel(L).length >= 3, "choices at level " + L);
  });
}

/* ---------------------------------------------------------------- photo-rate */
if (M["photo-rate"]) {
  const m = M["photo-rate"].model;
  test("photo-rate: inverse-square light", () => {
    close(m.intensity(10), 100, 1e-12);
    close(m.intensity(5) / m.intensity(10), 4, 1e-12, "halving the distance gives 4x light");
    close(m.intensity(30) / m.intensity(10), 1 / 9, 1e-12);
    for (const d of [5, 15, 20, 35, 50]) close(m.intensity(d) * d * d, 100 * 100, 1e-9, "I d² constant");
  });
  test("photo-rate: limiting factors and temperature optimum", () => {
    // smooth minimum approaches min(a, b) and never exceeds it
    for (const [a, b] of [[0.2, 0.9], [0.9, 0.3], [0.5, 0.5], [1, 0.01]]) { const c = m.colimit(a, b); assert.ok(c <= Math.min(a, b) + 1e-12); assert.ok(c >= 0.75 * Math.min(a, b)); }
    // in dim light with plenty of CO2, more light raises the rate a lot
    assert.ok(m.rate(25, 1, 25) > 1.5 * m.rate(50, 1, 25));
    assert.equal(m.limiting(50, 1, 25), "light");
    // in bright light with little CO2 the rate plateaus and CO2 limits
    assert.ok(m.rate(5, 0.05, 25) <= 1.05 * m.rate(10, 0.05, 25));
    assert.equal(m.limiting(5, 0.05, 25), "carbon dioxide");
    // more CO2 raises the rate when CO2 limits
    assert.ok(m.rate(5, 0.5, 25) > 1.5 * m.rate(5, 0.05, 25));
    // temperature: peak between 25 and 30 °C, falls steeply above 40 °C
    let best = 0, bestT = 0;
    for (let T = 5; T <= 50; T++) { const r = m.rate(10, 0.5, T); if (r > best) { best = r; bestT = T; } }
    assert.ok(bestT >= 25 && bestT <= 30, "optimum " + bestT);
    assert.ok(m.rate(10, 0.5, 45) < 0.2 * best, "enzymes denature");
    assert.ok(m.rate(10, 0.5, 35) > m.rate(10, 0.5, 45));
    assert.equal(m.rate(10, 0, 25), 0, "no CO2, no photosynthesis");
  });
  test("photo-rate: fair-test analysis", () => {
    const R = (d, c, T) => m.reading(d, c, T);
    const a = m.analyse([R(40, 0.5, 25), R(20, 0.5, 25), R(10, 0.5, 25)]);
    assert.ok(a.fair && a.indep === "d" && a.halvedPair && a.increasingWithLight);
    const b = m.analyse([R(40, 0.5, 25), R(20, 0.2, 25)]);
    assert.ok(!b.fair && b.indep === null && b.changed.length === 2, "two variables changed = unfair");
    const t = m.analyse([10, 20, 28, 35, 45].map((T) => R(10, 0.5, T)));
    assert.ok(t.indep === "T" && t.peakInterior && t.peakT === 28);
  });
}

/* ---------------------------------------------------------------- carbon-cycle */
if (M["carbon-cycle"]) {
  const m = M["carbon-cycle"].model;
  test("carbon-cycle: conversions and warming formula", () => {
    close(m.gtcFromPpm(560), 560 * 2.13, 1e-9);
    close(m.ppmFromGtC(2.13), 1, 1e-12);
    close(m.warming(560, 3), 3, 1e-12, "doubling gives S");
    close(m.warming(1120, 3), 6, 1e-12);
    close(m.warming(280, 3), 0, 1e-12);
    close(m.warming(420, 3), 3 * Math.log2(1.5), 1e-12);
  });
  test("carbon-cycle: reservoirs and fluxes match textbook sizes", () => {
    const P = m.PRE;
    rel(P.atm, 590, 0.03, "pre-industrial atmosphere"); close(P.atm / 2.13, 280, 1);
    rel(P.deep, 37000, 0.01); assert.ok(P.plants >= 450 && P.plants <= 650); assert.ok(P.soil >= 1500 && P.soil <= 2400);
    const f = m.fluxes(P);
    close(f.photosynthesis, 120, 1e-9); close(f.plantResp + f.decay, 120, 1e-9);
    close(f.airToSea, 80, 1e-9); close(f.seaToAir, 80, 1e-9);
    // pre-industrial balance: no drift over a century
    const P2 = m.advance(P, { fossil: 0, defor: 0, refor: 0 }, 100);
    for (const k of Object.keys(P)) close(P2[k], P[k], 1e-6, k);
  });
  test("carbon-cycle: today's state, conservation, airborne fraction", () => {
    const T = m.today();
    rel(T.atm, 870, 0.02, "today's atmosphere ≈ 870 GtC");
    const sk = m.sinks(T);
    assert.ok(sk.ocean > 1.5 && sk.ocean < 4, "ocean sink " + sk.ocean);
    assert.ok(sk.land > 1.5 && sk.land < 4, "land sink " + sk.land);
    // carbon is conserved by the internal flows (fossil + deforestation only move carbon between boxes)
    const T2 = m.advance(T, { fossil: 10, defor: 1, refor: 0 }, 20);
    close(m.total(T2), m.total(T) + 20 * 1 - 20 * 1, 1e-6, "total carbon conserved");
    const S = m.initialState(); m.run(S, 20);
    const s = m.snapshot(S);
    assert.ok(s.airborne > 0.35 && s.airborne < 0.55, "airborne fraction ≈ 0.45, got " + s.airborne);
    assert.ok(s.ppm > 408 && s.ppm < 460);
  });
}

/* ---------------------------------------------------------------- exoplanets */
if (M.exoplanets) {
  const m = M.exoplanets.model;
  test("exoplanets: transit depth (Rp/Rs)²", () => {
    close(m.depth(1, 1) * 1e6, 84.2, 0.2, "Earth transiting the Sun ≈ 84 ppm");
    close(m.depth(11.2, 1), (11.2 / 109) ** 2, 1e-12); rel(m.depth(11.2, 1), 0.0106, 0.01, "Jupiter ≈ 1%");
    close(m.depth(10.9, 1), 0.01, 1e-9);
    close(m.radiusFromDepth(0.01, 1), 10.9, 1e-9);
    close(m.depth(2, 0.5), (2 / 54.5) ** 2, 1e-12);
  });
  test("exoplanets: Kepler's third law and habitable zone", () => {
    close(m.semiMajorAU(365.25, 1), 1, 1e-12);
    close(m.semiMajorAU(4332.6, 1), 5.2, 0.01, "Jupiter at 5.2 AU");
    close(m.semiMajorAU(686.98, 1), 1.524, 0.002, "Mars at 1.52 AU");
    close(m.periodDays(1, 1), 365.25, 1e-9);
    close(m.semiMajorAU(365.25, 2), Math.cbrt(2), 1e-12);
    const hz = m.habitableZone(1);
    close(hz.inner, 0.953, 0.01); close(hz.outer, 1.374, 0.01);
    assert.ok(hz.inner < 1 && hz.outer > 1, "Earth is in the Sun's habitable zone");
  });
  test("exoplanets: overlap geometry and light curve", () => {
    const k = 0.1;
    close(m.overlap(0, k), k * k, 1e-12);
    close(m.overlap(1 - k, k), k * k, 1e-9, "continuous at second contact");
    close(m.overlap(1 + k - 1e-9, k), 0, 1e-6, "zero at first contact");
    assert.equal(m.overlap(1.2, k), 0);
    close(m.overlap(1, k), k * k / 2, 0.03 * k * k, "about half covered on the limb (the edge curves away slightly)");
    close(m.overlap(0, 1.5), 1, 1e-12);
    // impact parameter, transit type, duration
    const aAU = 1, b90 = m.impact(aAU, 1, 90); close(b90, 0, 1e-9);
    assert.equal(m.transitType(0, 0.01), "full"); assert.equal(m.transitType(1, 0.01), "grazing"); assert.equal(m.transitType(1.2, 0.01), "none");
    // Earth's central transit lasts about 13 hours
    const aRs = 215, dur = m.durationHours(365.25, aRs, 0, 1 / 109, 90);
    close(dur, 13, 0.5);
    // the sampled light curve reaches the full depth at mid-transit and is 1 out of transit
    const P = { P: 10, t0: 5, inc: 90, aRs: 20, k: 0.1 };
    close(m.flux(5, P), 1 - 0.01, 1e-12); close(m.flux(2.5, P), 1, 1e-12);
    close(m.minFlux(0, 30, P), 0.99, 1e-12);
    close(m.periodFromMarks([5, 15, 35]), 10, 1e-9);
    assert.equal(m.periodFromMarks([3]), null);
    // mystery stars are deterministic and have real dips
    const a = m.mystery(3), b = m.mystery(3);
    assert.deepEqual(a.points.slice(0, 5), b.points.slice(0, 5));
    assert.ok(a.P >= 3 && a.P <= 15 && model_ok(a));
    function model_ok(x) { return x.points.length > 100 && x.window >= 4 * x.P; }
  });
}

/* ---------------------------------------------------------------- galaxies */
if (M.galaxies) {
  const m = M.galaxies.model;
  test("galaxies: ellipticity classes E0-E7", () => {
    assert.equal(m.eClass(1), "E0"); assert.equal(m.eClass(0.5), "E5"); assert.equal(m.eClass(0.3), "E7");
    assert.equal(m.eClass(0.7), "E3"); assert.equal(m.eClass(0.2), "E7", "clamped at E7");
    close(m.ellipticity(0.6), 4, 1e-12);
    for (let n = 0; n <= 7; n++) assert.equal(m.eClass(1 - n / 10), "E" + n);
  });
  test("galaxies: features → Hubble class", () => {
    assert.equal(m.classify({ type: "S", bulge: 0.8, tight: 0.8, bar: false }), "Sa");
    assert.equal(m.classify({ type: "S", bulge: 0.5, tight: 0.5, bar: false }), "Sb");
    assert.equal(m.classify({ type: "S", bulge: 0.1, tight: 0.2, bar: true }), "SBc");
    assert.equal(m.classify({ type: "S", bulge: 0.5, tight: 0.5, bar: true }), "SBb");
    assert.equal(m.classify({ type: "S0" }), "S0"); assert.equal(m.classify({ type: "Irr" }), "Irr");
    assert.equal(m.family("SBb"), "barred spiral"); assert.equal(m.family("E4"), "elliptical"); assert.equal(m.family("S0"), "lenticular");
    // star formation rises along the sequence E < S0 < Sa < Sb < Sc < Irr
    const seq = ["E3", "S0", "Sa", "SBb", "Sc", "Irr"].map(m.starFormation);
    for (let i = 1; i < seq.length; i++) assert.ok(seq[i] > seq[i - 1]);
    for (const c of m.FORK) assert.ok(Number.isInteger(m.starFormation(c)));
  });
  test("galaxies: generated galaxies match their class; sort sets are solvable", () => {
    const seen = new Set();
    for (let s = 1; s <= 600; s++) { const g = m.makeGalaxy(s); assert.equal(m.classify(g), g.cls); seen.add(g.cls); }
    for (const c of m.FORK) assert.ok(seen.has(c), "generator can make " + c);
    for (let s = 1; s <= 50; s++) {
      const set = m.sortSet(s);
      assert.equal(set.length, 4);
      assert.equal(new Set(set.map((g) => m.starFormation(g.cls))).size, 4, "distinct ranks");
      const sorted = set.slice().sort((a, b) => m.starFormation(a.cls) - m.starFormation(b.cls));
      assert.ok(m.isSorted(sorted));
    }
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
  reach("energy-pyramid", (S) => { S.E0 = 10000; S.n = 4; }, [0]);
  reach("energy-pyramid", (S) => { S.n = 5; S.eff = 8; S.E0 = 10000; }, [1]);
  reach("energy-pyramid", (S) => { S.E0 = 100; }, [2]);
  reach("energy-pyramid", (S) => { S.picks[0] = "oak"; S.picks[1] = "caterpillar"; }, [3]);
  reach("energy-pyramid", (S) => { S.removed = 2; }, [4]);

  const rows = (m, list) => list.map(([d, c, T]) => m.reading(d, c, T));
  reach("photo-rate", (S, m) => { S.rows = rows(m, [[50, 1, 20], [30, 1, 20], [15, 1, 20]]); }, [0]);
  reach("photo-rate", (S, m) => { S.rows = rows(m, [[20, 0.05, 20], [10, 0.05, 20], [5, 0.05, 20]]); }, [1, 3]);
  reach("photo-rate", (S, m) => { S.rows = rows(m, [[10, 0.5, 10], [10, 0.5, 20], [10, 0.5, 28], [10, 0.5, 35], [10, 0.5, 45]]); }, [2]);

  reach("carbon-cycle", (S, m) => { S.fossil = 25; m.run(S, 120); }, [0]);
  reach("carbon-cycle", (S, m) => { S.fossil = 5; S.defor = 0; m.run(S, 10); }, [1]);
  reach("carbon-cycle", (S, m) => { m.run(S, 10); }, [2]);
  reach("carbon-cycle", (S) => { S.conv = 1193; }, [3]);
  reach("carbon-cycle", (S, m) => { S.fossil = 0; S.defor = 0; S.refor = 2; m.run(S, 10); }, [4]);

  reach("exoplanets", (S) => { S.rp = 10.9; }, [0]);
  reach("exoplanets", (S, m) => { S.mystery = true; S.mysteryN = 2; const P = m.mystery(2); S.marks = [P.t0, P.t0 + P.P, P.t0 + 3 * P.P]; }, [1]);
  reach("exoplanets", (S) => { S.P = 365; }, [2]);
  reach("exoplanets", (S, m) => { S.P = 10; S.inc = 87.05; S.rp = 5; const s = m.snapshot(S); assert.equal(s.transit, "grazing", "b = " + s.b); }, [3]);
  reach("exoplanets", (S) => { S.P = 10; S.inc = 85; }, [4]);

  reach("galaxies", (S) => { S.streak = 5; S.best = 5; }, [0]);
  reach("galaxies", (S) => { S.build = { type: "E", ba: 0.3, bulge: 0.5, tight: 0.5, bar: false }; }, [1]);
  reach("galaxies", (S) => { S.correctBarred = 1; }, [2]);
  reach("galaxies", (S) => { S.sortSolved = true; }, [3]);
  reach("galaxies", (S) => { S.build.bar = true; }, [4]);
});
