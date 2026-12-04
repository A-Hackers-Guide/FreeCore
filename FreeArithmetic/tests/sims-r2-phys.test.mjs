// Tests for the round-2 physics labs in sims/ (doppler, heat-transfer, induction, momentum,
// simple-machines, electric-field).
// Run from the app folder:  node --test "tests/sims-r2-phys.test.mjs"
// Part 1 checks every module's shape and quiz(r) output; part 2 checks each sim's pure `model`
// against textbook physics recomputed here; part 3 checks challenges against model states.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const IDS = ["doppler", "heat-transfer", "induction", "momentum", "simple-machines", "electric-field"];
const GRADE_IDS = new Set(GRADES.map((g) => g.id));
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const SEEDS = 60;

// Importing must not need a DOM.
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

test("all six round-2 physics sims exist", () => {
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
    assert.ok(["physics", "physical"].includes(sim.category), "category");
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
   Part 2: physics models
   ==================================================================================== */

/* ---------------------------------------------------------------- doppler */
if (M.doppler) {
  const model = M.doppler.model, v = 343;
  test("doppler: textbook observed frequencies", () => {
    // approaching source: f' = f v / (v - vs)
    for (const [f, vs] of [[500, 34.3], [440, 20], [1000, 100], [300, 171.5]]) {
      close(model.ahead(f, v, vs), f * v / (v - vs), 1e-9);
      close(model.behind(f, v, vs), f * v / (v + vs), 1e-9);
    }
    close(model.ahead(500, v, v / 2), 1000, 1e-9, "Mach 0.5 doubles the pitch ahead");
    close(model.behind(600, v, v), 300, 1e-9, "Mach 1 halves it behind");
    // moving observer, still source: f' = f (v + vo) / v
    close(model.observed(400, v, 0, 34.3), 440, 1e-9);
    close(model.observed(400, v, 0, -34.3), 360, 1e-9);
    // both moving toward each other
    close(model.observed(500, v, 30, 20), 500 * (v + 20) / (v - 30), 1e-9);
    assert.equal(model.observed(500, v, 0, 0), 500);
    assert.equal(model.ahead(500, v, v), null, "no sound reaches the listener ahead at Mach 1");
    assert.equal(model.ahead(500, v, 1.5 * v), null);
  });
  test("doppler: wavelengths, f·λ = v relative to the listener, Mach cone", () => {
    for (const vs of [0, 50, 120, 300]) {
      close(model.wavelengthAhead(500, v, vs) * model.ahead(500, v, vs), v, 1e-9, "λ ahead × f' = v");
      close(model.wavelengthBehind(500, v, vs) * model.behind(500, v, vs), v, 1e-9);
    }
    close(model.machAngle(2), 30, 1e-9);
    close(model.machAngle(1), 90, 1e-9);
    close(model.machAngle(Math.SQRT2), 45, 1e-9);
    assert.equal(model.machAngle(0.9), null);
    for (const M of [1.1, 1.5, 2.5, 4]) close(Math.sin(model.machAngle(M) * Math.PI / 180), 1 / M, 1e-12);
  });
  test("doppler: wavefront geometry — the cone is tangent to every ring", () => {
    const vs = 1.5 * v, M = vs / v, t = 2, th = Math.asin(1 / M);
    for (const te of [0, 0.4, 0.9, 1.5]) {
      const fr = model.front(te, t, v, vs);
      const sx = vs * t;
      // distance from ring centre to the cone line through the source equals the ring radius
      const dist = (sx - fr.x) * Math.sin(th);
      close(dist, fr.r, 1e-6, `ring emitted at ${te}`);
    }
    assert.ok(model.insideCone(10, 0, 1, 1.5));
    assert.ok(!model.insideCone(10, 0, 20, 1.5));
    assert.ok(!model.insideCone(10, 0, 0, 0.8), "no cone below Mach 1");
  });
}

/* ---------------------------------------------------------------- heat-transfer */
if (M["heat-transfer"]) {
  const model = M["heat-transfer"].model;
  test("heat-transfer: mixing obeys the energy balance", () => {
    close(model.mixFinal([{ m: 200, c: 4.18, T: 80 }, { m: 200, c: 4.18, T: 20 }]), 50, 1e-9);
    close(model.mixFinal([{ m: 100, c: 4.18, T: 90 }, { m: 300, c: 4.18, T: 10 }]), 30, 1e-9);
    // 100 g copper at 100 °C in 200 g water at 20 °C
    const Tf = model.mixFinal([{ m: 100, c: 0.385, T: 100 }, { m: 200, c: 4.18, T: 20 }]);
    close(Tf, (100 * 0.385 * 100 + 200 * 4.18 * 20) / (100 * 0.385 + 200 * 4.18), 1e-9);
    close(100 * 0.385 * (100 - Tf), 200 * 4.18 * (Tf - 20), 1e-6, "heat lost = heat gained");
    const r = makeRng(3);
    for (let i = 0; i < 200; i++) {
      const s = [{ m: r.int(10, 500), c: r.pick([4.18, 0.385, 0.897, 0.449]), T: r.int(0, 150) }, { m: r.int(10, 500), c: 4.18, T: r.int(0, 100) }];
      const T = model.mixFinal(s);
      close(model.heat(s[0].m, s[0].c, T - s[0].T) + model.heat(s[1].m, s[1].c, T - s[1].T), 0, 1e-6, "ΣQ = 0");
      assert.ok(T >= Math.min(s[0].T, s[1].T) - 1e-9 && T <= Math.max(s[0].T, s[1].T) + 1e-9, "between the two");
    }
    close(model.SPEC.water.c, 4.18, 0); close(model.SPEC.copper.c, 0.385, 0); close(model.SPEC.aluminium.c, 0.897, 0); close(model.SPEC.iron.c, 0.449, 0);
  });
  test("heat-transfer: finite-difference rod converges to the linear steady state", () => {
    const n = 21, dx = 0.3 / (n - 1);
    for (const mat of ["copper", "aluminium", "steel"]) {
      const a = model.diffusivity(mat);
      let T = new Float64Array(n).fill(20);
      T = model.heatAdvance(T, a, dx, 20 * 0.09 / a, 100, 20); // ~20 diffusion times
      for (let i = 0; i < n; i++) close(T[i], 100 - 80 * i / (n - 1), 0.05, `${mat} node ${i}`);
    }
    // insulated far end: whole rod approaches the hot temperature
    const a = model.diffusivity("copper");
    let T = new Float64Array(n).fill(20);
    T = model.heatAdvance(T, a, dx, 30 * 0.09 / a, 100, null);
    for (let i = 0; i < n; i++) close(T[i], 100, 0.1);
    // stable step never overshoots (maximum principle)
    let U = new Float64Array(n).fill(0); U[0] = 1;
    const dt = model.stableDt(a, dx);
    for (let k = 0; k < 500; k++) { U = model.heatStep(U, a, dx, dt, 1, 0); for (const u of U) assert.ok(u >= -1e-12 && u <= 1 + 1e-12); }
    assert.ok(a * dt / (dx * dx) <= 0.5, "explicit step obeys r <= 1/2");
  });
  test("heat-transfer: conductors heat faster than insulators; diffusivity values", () => {
    rel(model.diffusivity("copper"), 401 / (8960 * 385), 1e-9);
    const order = ["copper", "aluminium", "steel", "glass", "wood"].map((k) => model.diffusivity(k));
    for (let i = 1; i < order.length; i++) assert.ok(order[i] < order[i - 1], "diffusivity ordering");
    const n = 31, dx = 0.01, mid = {};
    for (const k of ["copper", "wood"]) mid[k] = model.heatAdvance(new Float64Array(n).fill(20), model.diffusivity(k), dx, 300, 100, 20)[15];
    assert.ok(mid.copper > 50 && mid.wood < 20.5, `copper ${mid.copper}, wood ${mid.wood}`);
  });
  test("heat-transfer: Stefan–Boltzmann radiation and divergence-free convection", () => {
    close(model.radiated(1, 1, 0, -273.15), 5.67e-8 * 273.15 ** 4, 1e-6);
    close(model.radiated(0.95, 0.05, 20, 20), 0, 1e-12, "no net radiation at room temperature");
    const P1 = model.radiated(1, 1, 300 - 273.15, -273.15), P2 = model.radiated(1, 1, 600 - 273.15, -273.15);
    rel(P2 / P1, 16, 1e-9, "doubling kelvin ×16");
    const h = 1e-5;
    for (const [x, y] of [[0.3, 0.2], [1, 0.5], [1.7, 0.8], [0.5, 0.5]]) {
      const div = (model.convection(x + h, y).u - model.convection(x - h, y).u) / (2 * h) + (model.convection(x, y + h).v - model.convection(x, y - h).v) / (2 * h);
      close(div, 0, 1e-5, "incompressible flow");
    }
    assert.ok(model.convection(1, 0.5).v > 0, "rises above the heater in the middle");
    assert.ok(model.convection(0.05, 0.5).v < 0 && model.convection(1.95, 0.5).v < 0, "sinks at the walls");
  });
}

/* ---------------------------------------------------------------- induction */
if (M.induction) {
  const model = M.induction.model;
  test("induction: Faraday EMF equals −N dΦ/dt (numeric derivative along a motion)", () => {
    for (const N of [10, 100, 400]) for (const v of [0.3, 1, 2]) {
      for (const x0 of [-0.2, -0.05, 0, 0.03, 0.1]) {
        const dt = 1e-6, x = (t) => x0 + v * t;
        const num = -N * (model.flux(x(dt)) - model.flux(x(-dt))) / (2 * dt);
        close(model.emfMagnet(N, x0, v), num, Math.max(1e-6, Math.abs(num) * 1e-5), `N=${N} v=${v} x=${x0}`);
      }
    }
    close(model.emfMagnet(100, 0.05, 0), 0, 0, "no motion, no EMF");
    close(model.emfMagnet(100, 0, 1), 0, 1e-12, "flux momentarily constant at the centre");
    close(model.emfMagnet(100, -0.03, 1), -model.emfMagnet(100, -0.03, -1), 1e-12, "reversing motion reverses EMF (Lenz)");
    close(model.emfMagnet(100, -0.03, 1, -1), -model.emfMagnet(100, -0.03, 1, 1), 1e-12, "flipping the magnet reverses EMF");
    close(model.emfMagnet(200, -0.03, 1), 2 * model.emfMagnet(100, -0.03, 1), 1e-12, "EMF ∝ N");
    close(Math.abs(model.emfAverage(100, 0.004, 0.2)), 2, 1e-12);
  });
  test("induction: generator sine output and peak NBAω", () => {
    const N = 100, B = 0.2, A = 0.01, w = model.rpmToOmega(3000);
    close(w, 100 * Math.PI, 1e-9);
    close(model.generatorPeak(N, B, A, w), N * B * A * w, 1e-12);
    // EMF = −N dΦ/dt with Φ = BA cos ωt
    for (const t of [0, 0.001, 0.0037, 0.012]) {
      const h = 1e-8, flux = (tt) => B * A * Math.cos(w * tt);
      close(model.generatorEmf(N, B, A, w, t), -N * (flux(t + h) - flux(t - h)) / (2 * h), 1e-3);
    }
    let mx = 0; for (let i = 0; i < 1000; i++) mx = Math.max(mx, model.generatorEmf(N, B, A, w, i / 1000 / 50));
    close(mx, model.generatorPeak(N, B, A, w), 0.01);
  });
  test("induction: ideal transformer ratios", () => {
    close(model.transformerVs(240, 1000, 50), 12, 1e-12);
    close(model.transformerVs(12, 100, 2000), 240, 1e-12);
    assert.equal(model.transformerVs(240, 100, 200, false), 0, "DC gives nothing");
    close(model.transformerVs(230, 400, 400), 230, 1e-12);
    // power conserved: Vp Ip = Vs Is
    const Vp = 120, Ip = 2, Np = 300, Ns = 60;
    close(Vp * Ip, model.transformerVs(Vp, Np, Ns) * model.transformerIs(Ip, Np, Ns), 1e-9);
    assert.equal(model.transformerKind(100, 500), "step-up");
    assert.equal(model.transformerKind(500, 100), "step-down");
  });
}

/* ---------------------------------------------------------------- momentum */
if (M.momentum) {
  const model = M.momentum.model;
  test("momentum: collisions conserve momentum for every e; KE only when e = 1", () => {
    const r = makeRng(11);
    for (let i = 0; i < 500; i++) {
      const m1 = r.int(1, 10) / 2, m2 = r.int(1, 10) / 2, v1 = r.int(-30, 30) / 10, v2 = r.int(-30, 30) / 10, e = r.int(0, 20) / 20;
      const f = model.collide(m1, v1, m2, v2, e);
      close(m1 * f.v1 + m2 * f.v2, m1 * v1 + m2 * v2, 1e-9, "momentum");
      close(f.v2 - f.v1, e * (v1 - v2), 1e-9, "restitution");
      const kb = model.ke(m1, v1) + model.ke(m2, v2), ka = model.ke(m1, f.v1) + model.ke(m2, f.v2);
      assert.ok(ka <= kb + 1e-9, "KE never increases");
      if (e === 1) close(ka, kb, 1e-9, "elastic keeps KE");
      // KE lost = (1 − e²) · ½ μ (v1 − v2)², μ = reduced mass
      close(kb - ka, (1 - e * e) * 0.5 * (m1 * m2 / (m1 + m2)) * (v1 - v2) ** 2, 1e-9, "loss formula");
    }
  });
  test("momentum: textbook special cases", () => {
    const sw = model.collide(2, 3, 2, 0, 1); close(sw.v1, 0, 1e-12); close(sw.v2, 3, 1e-12);
    const st = model.collide(1, 6, 2, 0, 0); close(st.v1, 2, 1e-12); close(st.v2, 2, 1e-12);
    // elastic, target at rest: v1' = (m1 − m2)/(m1 + m2) v1, v2' = 2 m1/(m1 + m2) v1
    const el = model.collide(4, 1, 1, 0, 1); close(el.v1, 0.6, 1e-12); close(el.v2, 1.6, 1e-12);
    const bk = model.collide(1, 2, 4, 0, 1); assert.ok(bk.v1 < 0, "light cart bounces back");
    close(model.restitution(3, 0, 0.5, 2), 0.5, 1e-12);
    assert.ok(model.willCollide(1, 0) && !model.willCollide(0, 1));
  });
}

/* ---------------------------------------------------------------- simple-machines */
if (M["simple-machines"]) {
  const model = M["simple-machines"].model;
  test("simple-machines: lever moments balance", () => {
    close(model.leverEffort(200, 0.5, 2), 50, 1e-12);
    const r = makeRng(5);
    for (let i = 0; i < 200; i++) {
      const W = r.int(10, 500), dl = r.int(1, 10) / 10, de = r.int(1, 10) / 10;
      const F = model.leverEffort(W, dl, de);
      close(model.torque(F, de), model.torque(W, dl), 1e-9);
      close(model.leverMA(de, dl), W / F, 1e-9, "MA = load / effort");
      assert.ok(model.leverBalanced(W, 1 - dl, F, 1 + de, 1), "balanced with the computed effort");
      assert.ok(!model.leverBalanced(W, 1 - dl, F * 1.1, 1 + de, 1), "10% too much effort is not balanced");
    }
    assert.equal(model.leverClass(1, 0.4, 1.6), 1);
    assert.equal(model.leverClass(0, 1, 2), 2);
    assert.equal(model.leverClass(0, 2, 1), 3);
    assert.equal(model.leverClass(1, 1, 2), 0);
  });
  test("simple-machines: pulleys and ramps — ideal work in = work out", () => {
    for (let n = 1; n <= 6; n++) {
      assert.equal(model.pulleyMA(n), n);
      const W = 588, h = 1.5;
      close(model.pulleyEffort(W, n), W / n, 1e-12);
      close(model.work(model.pulleyEffort(W, n), model.ropeNeeded(h, n)), model.work(W, h), 1e-9, "work in = work out");
    }
    close(model.pulleyEffort(600, 4, 0.75), 200, 1e-12);
    close(model.inclineMA(8, 2), 4, 1e-12);
    for (const [L, h] of [[4, 2], [10, 1], [5, 3]]) {
      const W = 300, F = model.inclineEffort(W, L, h, 0);
      close(F * L, W * h, 1e-9, "frictionless ramp: F L = W h");
      close(model.efficiency(W * h, F * L), 1, 1e-12);
      const Ff = model.inclineEffort(W, L, h, 0.3);
      close(Ff, W * (h / L + 0.3 * Math.sqrt(L * L - h * h) / L), 1e-9);
      assert.ok(model.efficiency(W * h, Ff * L) < 1, "friction lowers efficiency");
    }
  });
}

/* ---------------------------------------------------------------- electric-field */
if (M["electric-field"]) {
  const model = M["electric-field"].model, k = 8.99e9, u = 1e-6;
  test("electric-field: Coulomb's law and point-charge field", () => {
    close(model.force(1e-6, 1e-6, 0.1), 0.899, 1e-12);
    close(model.force(2 * u, -3 * u, 0.2), k * 6e-12 / 0.04, 1e-9);
    close(model.force(u, u, 0.2) / model.force(u, u, 0.4), 4, 1e-9, "inverse square");
    close(model.pointField(2 * u, 0.3), k * 2e-6 / 0.09, 1e-6);
    const f = model.field([{ x: 0, y: 0, q: u }], 0.3, 0.4);
    close(f.E, k * u / 0.25, 1e-6); close(f.Ex / f.E, 0.6, 1e-12); close(f.Ey / f.E, 0.8, 1e-12);
    const g = model.field([{ x: 0, y: 0, q: -u }], 0.3, 0);
    assert.ok(g.Ex < 0, "field points toward a negative charge");
    close(model.potential([{ x: 0, y: 0, q: u }], 0.5, 0), k * u / 0.5, 1e-6);
    const F = model.forceOn([{ x: 0, y: 0, q: 2 * u }], u, 0.1, 0);
    close(F.F, model.force(2 * u, u, 0.1), 1e-9);
  });
  test("electric-field: superposition symmetry and field = −∇V", () => {
    const like = [{ x: 0.3, y: 0.3, q: u }, { x: 0.7, y: 0.3, q: u }];
    const mid = model.field(like, 0.5, 0.3);
    close(mid.E, 0, 1e-6, "equal like charges cancel at the midpoint");
    const dip = [{ x: 0.3, y: 0.3, q: u }, { x: 0.7, y: 0.3, q: -u }];
    close(model.potential(dip, 0.5, 0.45), 0, 1e-6, "dipole bisector is at zero potential");
    close(model.field(dip, 0.5, 0.3).E, 2 * k * u / 0.04, 1e-3, "dipole fields add at the midpoint");
    // mirror symmetry of a like pair
    const a = model.field(like, 0.5, 0.5), b = model.field(like, 0.5, 0.1);
    close(a.Ex, 0, 1e-6); close(a.Ey, -b.Ey, 1e-6);
    // swapping the order of charges changes nothing (superposition is a plain sum)
    const many = [{ x: 0.2, y: 0.1, q: 2 * u }, { x: 0.6, y: 0.5, q: -3 * u }, { x: 0.9, y: 0.2, q: u }];
    const f1 = model.field(many, 0.4, 0.35), f2 = model.field([...many].reverse(), 0.4, 0.35);
    close(f1.Ex, f2.Ex, 1e-6); close(f1.Ey, f2.Ey, 1e-6);
    const sum = many.reduce((acc, c) => { const f = model.field([c], 0.4, 0.35); return [acc[0] + f.Ex, acc[1] + f.Ey]; }, [0, 0]);
    close(f1.Ex, sum[0], 1e-6); close(f1.Ey, sum[1], 1e-6);
    const h = 1e-6;
    for (const [x, y] of [[0.4, 0.35], [0.1, 0.5], [0.75, 0.05]]) {
      const f = model.field(many, x, y);
      rel(-(model.potential(many, x + h, y) - model.potential(many, x - h, y)) / (2 * h), f.Ex, 1e-4, "Ex = −dV/dx");
      rel(-(model.potential(many, x, y + h) - model.potential(many, x, y - h)) / (2 * h), f.Ey, 1e-4, "Ey = −dV/dy");
    }
  });
  test("electric-field: traced field line runs from + to −", () => {
    const dip = [{ x: 0.3, y: 0.3, q: u }, { x: 0.7, y: 0.3, q: -u }];
    const pts = model.traceLine(dip, 0.32, 0.3, 0.002, 2000, 1);
    const [ex, ey] = pts[pts.length - 1];
    assert.ok(Math.hypot(ex - 0.7, ey - 0.3) < 0.01, `line should end on the negative charge, ended at ${ex}, ${ey}`);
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
  reach("doppler", (S) => { S.mach = 0.5; }, [0]);
  reach("doppler", (S) => { S.mach = 1.45; S.booms = 1; }, [1, 4]);
  reach("doppler", (S) => { S.mach = 0; S.vo = 35; }, [2]);
  reach("doppler", (S) => { S.f = 440; S.mach = 0.2; }, [3]);
  reach("heat-transfer", (S, m) => { S.matA = "water"; S.mA = 100; S.TA = 50; S.mB = 100; S.TB = 20; S.mixed = true; }, [1]);
  reach("heat-transfer", (S) => { S.matA = "copper"; S.mA = 100; S.TA = 90; S.mB = 300; S.TB = 20; S.mixed = true; }, [2]);
  reach("heat-transfer", (S) => { S.mode = "convection"; S.heater = 100; }, [3]);
  reach("heat-transfer", (S, m) => { for (const k of Object.keys(S.rods)) S.rods[k] = m.heatAdvance(S.rods[k], m.diffusivity(k), m.ROD_L / (m.ROD_N - 1), 400, 100, 20); }, [0]);
  reach("induction", (S, m) => { S.N = 500; const e = m.emfMagnet(500, -0.02, 2); S.maxEmf = Math.abs(e); S.minEmf = -Math.abs(e); }, [0, 1]);
  reach("induction", (S) => { S.genN = 200; S.genB = 0.2; S.rpm = 2880; }, [2]);
  reach("induction", (S) => { S.Vp = 240; S.Np = 1000; S.Ns = 50; }, [3]);
  reach("induction", (S) => { S.ac = false; S.Np = 100; S.Ns = 300; }, [4]);
  reach("momentum", (S, m) => { const f = m.collide(1, 1, 1, 0, 1); S.collided = true; S.v1f = f.v1; S.v2f = f.v2; }, [0]);
  reach("momentum", (S, m) => { S.e = 0; const f = m.collide(1, 1, 1, 0, 0); S.collided = true; S.v1f = f.v1; S.v2f = f.v2; }, [1]);
  reach("momentum", (S, m) => { S.m1 = 4; const f = m.collide(4, 1, 1, 0, 1); S.collided = true; S.v1f = f.v1; S.v2f = f.v2; }, [2]);
  reach("momentum", (S, m) => { S.m2 = 4; const f = m.collide(1, 1, 4, 0, 1); S.collided = true; S.v1f = f.v1; S.v2f = f.v2; }, [3]);
  reach("simple-machines", (S) => { S.xL = 0.7; S.effort = 49; }, [0]);
  reach("simple-machines", (S) => { S.xF = 0; S.xE = 1; S.xL = 2; S.effort = 196; }, [1]);
  reach("simple-machines", (S) => { S.strands = 4; S.pLoadKg = 60; S.pulled = 4; }, [2]);
  reach("simple-machines", (S) => { S.L = 8; S.hgt = 2; S.mu = 0.2; }, [3]);
  reach("electric-field", (S) => { S.charges.push({ x: 0.7, y: 0.3, q: -2 }); S.charges[0].x = 0.3; S.probe = { x: 0.5, y: 0.45 }; }, [0, 3]);
  reach("electric-field", (S) => { S.charges = [{ x: 0.3, y: 0.3, q: 1 }, { x: 0.7, y: 0.3, q: 1 }]; S.probe = { x: 0.5, y: 0.3 }; }, [1]);
  reach("electric-field", (S) => { S.charges = [{ x: 0.5, y: 0.3, q: 3 }]; S.probe = { x: 0.62, y: 0.3 }; }, [2]);
});
