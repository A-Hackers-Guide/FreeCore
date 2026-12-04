// Tests for the physics simulations in sims/ (circuits, forces, gravity, waves, light, gases,
// density, pendulum, projectile, energy, magnets, springs).
// Run from the app folder:  node --test "tests/sims-physics.test.mjs"
// Part 1 checks every module's shape and quiz(r) output; part 2 checks each sim's pure `model`
// against textbook physics (closed-form results recomputed here, or conservation laws).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const IDS = ["circuits", "forces", "gravity", "waves", "light", "gases", "density", "pendulum", "projectile", "energy", "magnets", "springs"];
const GRADE_IDS = new Set(GRADES.map((g) => g.id));
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const SEEDS = 50;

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

test("all twelve physics sims exist", () => {
  assert.deepEqual(IDS.filter((id) => !M[id]), []);
});

for (const id of IDS) {
  if (!M[id]) continue;
  const sim = M[id].default;
  test(`${id}: module shape`, () => {
    assert.ok(sim && typeof sim === "object", "default export");
    assert.equal(sim.id, id);
    for (const k of ["title", "icon", "desc", "lesson"]) assert.ok(typeof sim[k] === "string" && sim[k].trim().length > 0, k);
    assert.ok(sim.lesson.length > 300, "lesson should explain the science");
    assert.equal(dollars(sim.lesson) % 2, 0, "balanced $ in lesson");
    assert.equal(sim.area, "science");
    assert.ok(["physics", "physical"].includes(sim.category), "category");
    assert.ok(Array.isArray(sim.grades) && sim.grades.length > 0, "grades");
    for (const g of sim.grades) assert.ok(GRADE_IDS.has(g), "grade id " + g);
    assert.equal(new Set(sim.grades).size, sim.grades.length, "no duplicate grades");
    assert.equal(typeof sim.mount, "function");
    assert.equal(typeof sim.quiz, "function");
    assert.ok(Array.isArray(sim.challenges) && sim.challenges.length >= 3 && sim.challenges.length <= 6, "3-6 challenges");
    for (const c of sim.challenges) {
      assert.ok(typeof c.text === "string" && c.text.trim(), "challenge text");
      assert.ok(typeof c.hint === "string" && c.hint.trim(), "challenge hint");
      assert.equal(typeof c.check, "function");
      assert.equal(dollars(c.text) % 2, 0); assert.equal(dollars(c.hint) % 2, 0);
    }
    assert.ok(M[id].model && typeof M[id].model === "object", "exports model");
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
          assert.ok(!/NaN|undefined|Infinity|\[object/.test(t), where + " bad text: " + t);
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
        if (p.a.kind === "text") assert.ok(Array.isArray(p.a.accept) && p.a.accept.length, where + " accept list");
      }
    }
  });
}

/* ====================================================================================
   Part 2: physics models
   ==================================================================================== */

/* ---------------------------------------------------------------- circuits */
if (M.circuits) {
  const model = M.circuits.model;
  test("circuits: Ohm's law and series/parallel formulas", () => {
    close(model.ohmCurrent(12, 4), 3, 1e-12);
    close(model.ohmVoltage(0.5, 6), 3, 1e-12);
    close(model.series([2, 3, 5]), 10, 1e-12);
    close(model.parallel([6, 3]), 2, 1e-12);
    close(model.parallel([10, 10, 10]), 10 / 3, 1e-12);
    assert.ok(model.parallel([5, 50]) < 5, "parallel below smallest branch");
  });
  test("circuits: MNA solver node voltages and currents", () => {
    // divider: 9 V across 1k + 2k -> middle node 6 V
    const s = model.solve({ nodes: 3, parts: [{ type: "battery", a: 0, b: 1, V: 9 }, { type: "resistor", a: 1, b: 2, R: 1000 }, { type: "resistor", a: 2, b: 0, R: 2000 }] });
    close(s.V[1], 9, 1e-6); close(s.V[2], 6, 1e-5);
    close(s.parts[0].current, 0.003, 1e-7, "battery delivers 3 mA");
    close(s.parts[1].power, 0.003 ** 2 * 1000, 1e-6);
    // bridge-free mixed: 12 V, 4 Ω in series with (6 || 12) -> 8 Ω total, 1.5 A
    const m = model.solve({ nodes: 3, parts: [{ type: "battery", a: 0, b: 1, V: 12 }, { type: "resistor", a: 1, b: 2, R: 4 }, { type: "resistor", a: 2, b: 0, R: 6 }, { type: "resistor", a: 2, b: 0, R: 12 }] });
    close(m.parts[0].current, 1.5, 1e-6); close(m.V[2], 6, 1e-5); close(m.parts[2].current, 1, 1e-6); close(m.parts[3].current, 0.5, 1e-6);
    // KCL at node 2
    close(m.parts[1].current, m.parts[2].current + m.parts[3].current, 1e-7);
    // open switch -> no current; floating node does not blow up
    const o = model.solve({ nodes: 3, parts: [{ type: "battery", a: 0, b: 1, V: 6 }, { type: "resistor", a: 1, b: 2, R: 10, closed: false }, { type: "resistor", a: 2, b: 0, R: 10 }] });
    close(o.parts[0].current, 0, 1e-6);
    for (const v of o.V) assert.ok(Number.isFinite(v));
  });
  test("circuits: builder layouts", () => {
    const S = (mode, slots, cells = 2) => model.analyze({ mode, cells, main: true, slots });
    const b = (R, closed = true) => ({ type: "bulb", R, closed }), w = { type: "wire", R: 10 }, e = { type: "empty", R: 10 };
    const ser = S("series", [b(10), b(20), w, w]);
    close(ser.batteryCurrent, 3 / 30, 1e-3); close(ser.Req, 30, 0.01);
    close(ser.slots[0].voltage + ser.slots[1].voltage, 3, 0.002, "series voltages add up");
    const par = S("parallel", [b(10), b(20), e, e]);
    close(par.Req, 20 / 3, 1e-3); close(par.slots[0].voltage, 3, 1e-3); close(par.slots[1].current, 0.15, 1e-4);
    const open = S("parallel", [b(10, false), b(20), e, e]);
    assert.ok(!open.slots[0].lit && open.slots[1].lit, "other branch stays lit");
    assert.ok(S("series", [b(10), b(10, false), w, w]).batteryCurrent < 1e-6, "series gap stops everything");
    assert.ok(S("series", [b(10), e, w, w]).batteryCurrent < 1e-6);
    const mix = S("mixed", [{ type: "resistor", R: 10 }, { type: "resistor", R: 20 }, { type: "resistor", R: 20 }, e], 4);
    close(mix.Req, 20, 0.01); close(mix.batteryCurrent, 0.3, 1e-3);
    assert.ok(S("parallel", [b(10), w, e, e]).short, "wire branch shorts the battery");
    close(S("series", [b(5), w, w, w], 1).slots[0].power, 0.45, 0.001, "1.5 V across 5 ohm = twice the 10 ohm power");
  });
}

/* ---------------------------------------------------------------- forces */
if (M.forces) {
  const model = M.forces.model;
  test("forces: Newton's second law and net force", () => {
    const F = model.forces({ applied: 100, mass: 50, frictionOn: false });
    close(F.a, 2, 1e-12); close(F.net, 100, 1e-12); close(F.normal, 50 * 9.81, 1e-9);
    close(model.netForce([30, -10, 5]), 25, 1e-12);
    close(model.forces({ applied: -60, mass: 20, frictionOn: false }).a, -3, 1e-12);
  });
  test("forces: static friction holds up to muS*N, kinetic friction above it", () => {
    const p = { mass: 100, muS: 0.5, muK: 0.4, g: 9.81, frictionOn: true };
    const max = 0.5 * 100 * 9.81;
    const held = model.forces({ ...p, applied: max - 1, v: 0 });
    close(held.net, 0, 1e-9); close(held.friction, -(max - 1), 1e-9);
    const slips = model.forces({ ...p, applied: max + 10, v: 0 });
    close(slips.friction, -0.4 * 100 * 9.81, 1e-9); assert.ok(slips.a > 0);
    const moving = model.forces({ ...p, applied: 0, v: -3 });
    close(moving.friction, 0.4 * 100 * 9.81, 1e-9, "kinetic friction opposes velocity");
    let s = { x: 0, v: 0 };
    for (let i = 0; i < 100; i++) s = model.step(s, 0.01, { ...p, applied: max - 1 });
    assert.equal(s.v, 0, "stays at rest");
  });
  test("forces: constant velocity when push equals kinetic friction", () => {
    const p = { mass: 40, muS: 0.6, muK: 0.3, g: 9.81, frictionOn: true };
    let s = { x: 0, v: 2 };
    for (let i = 0; i < 1000; i++) s = model.step(s, 0.01, { ...p, applied: 0.3 * 40 * 9.81 });
    close(s.v, 2, 1e-9); close(s.x, 20, 1e-6);
  });
  test("forces: friction stops a sliding crate in v^2/(2 mu g) and never reverses it", () => {
    for (const [v0, mu] of [[5, 0.3], [10, 0.1], [3, 0.55]]) {
      let s = { x: 0, v: v0 };
      const p = { mass: 30, muS: mu + 0.1, muK: mu, g: 9.81, frictionOn: true, applied: 0 };
      for (let i = 0; i < 200000 && s.v > 0; i++) s = model.step(s, 1e-4, p);
      assert.equal(s.v, 0);
      rel(s.x, model.stoppingDistance(v0, mu), 1e-3, `v0=${v0} mu=${mu}`);
      close(model.stoppingDistance(v0, mu), v0 * v0 / (2 * mu * 9.81), 1e-12);
      for (let i = 0; i < 100; i++) s = model.step(s, 0.01, p);
      assert.equal(s.v, 0, "stays stopped");
    }
  });
}

/* ---------------------------------------------------------------- gravity */
if (M.gravity) {
  const model = M.gravity.model;
  const measurePeriod = (s, orbits = 3, dt = 0.0005) => {
    // times at which the relative position crosses the +x axis going counter-clockwise
    const t = [];
    let prev = s.y2 - s.y1;
    for (let i = 0; i < 1e7 && t.length < orbits + 1; i++) {
      s = model.advance(s, dt);
      const y = s.y2 - s.y1;
      if (prev < 0 && y >= 0 && s.x2 - s.x1 > 0) t.push(s.t - dt * y / (y - prev));
      prev = y;
    }
    return (t[orbits] - t[0]) / orbits;
  };
  test("gravity: circular launch gives e≈0 and a 1-year period around 1 M☉ at 1 AU", () => {
    const m = 0.003 * model.MJ, v = model.circularSpeed(1 + m);
    close(v * model.KMS, 29.78, 0.05, "Earth's orbital speed in km/s");
    const el = model.elementsOf(model.init(1, m, v));
    assert.ok(el.bound); close(el.e, 0, 1e-9); close(el.a, 1, 1e-9); close(el.period, 1 / Math.sqrt(1 + m), 1e-9);
    rel(measurePeriod(model.init(1, m, v)), el.period, 2e-3, "numeric period");
  });
  test("gravity: energy and angular momentum stay put over 50 orbits (leapfrog, adaptive steps)", () => {
    for (const [M, mj, f] of [[1, 0.003, 0.75], [2, 30, 0.6], [0.5, 1, 1.2]]) {
      const m = mj * model.MJ;
      let s = model.init(M, m, f * model.circularSpeed(M + m));
      const E0 = model.energy(s), L0 = model.angularMomentum(s), T = model.elementsOf(s).period;
      s = model.advance(s, 50 * T, 0.004, 1e8);
      assert.ok(!s.crashed);
      rel(model.energy(s), E0, 1e-3, `energy M=${M} f=${f}`);
      rel(model.angularMomentum(s), L0, 1e-9, `angular momentum M=${M}`);
      close(s.M * s.x1 + s.m * s.x2, 0, 1e-9, "centre of mass stays at origin");
    }
  });
  test("gravity: Kepler's third law holds for numerically integrated ellipses", () => {
    for (const [M, f] of [[1, 0.7], [1, 1.2], [2.5, 0.85], [0.6, 1.1]]) {
      const s = model.init(M, 1e-6, f * model.circularSpeed(M));
      const el = model.elementsOf(s);
      assert.ok(el.bound && el.e > 0.1);
      const T = measurePeriod(s, 2);
      rel(T * T, el.a ** 3 / (M + 1e-6), 5e-3, `T²=a³/M for M=${M}, f=${f}`);
    }
  });
  test("gravity: escape exactly at √2 × circular speed; elements and force scaling", () => {
    const vc = model.circularSpeed(1.5);
    close(model.escapeSpeed(1.5), Math.SQRT2 * vc, 1e-12);
    assert.ok(model.elementsOf(model.init(1.5, 1e-9, 1.41 * vc)).bound);
    assert.ok(!model.elementsOf(model.init(1.5, 1e-9, 1.42 * vc)).bound);
    const el = model.elementsOf(model.init(1, 1e-9, 0.5 * model.circularSpeed(1)));
    close(el.aph, 1, 1e-6, "launch point is aphelion when slower than circular");
    close(el.peri, 1 / 7, 1e-6, "v=vc/2 → peri = r/7");
    close(model.forceRatio(2, 1, 2), 0.5, 1e-12);
    close(model.keplerPeriod(4, 1), 8, 1e-12);
  });
  test("gravity: planet that falls straight-ish in crashes", () => {
    const s = model.advance(model.init(1, 1e-6, 0.02), 1);
    assert.ok(s.crashed);
  });
}

/* ---------------------------------------------------------------- waves */
if (M.waves) {
  const model = M.waves.model;
  test("waves: v = fλ for many speeds and frequencies, and sound speed", () => {
    for (const v of [0.5, 1, 2.3, 343, 1500]) for (const f of [0.2, 1, 3.7, 440]) {
      const lam = model.wavelength(v, f);
      rel(f * lam, v, 1e-12); rel(model.frequency(v, lam), f, 1e-12); rel(model.speed(f, lam), v, 1e-12);
      rel(model.period(f) * f, 1, 1e-12);
    }
    close(model.soundSpeed(20), 343.4, 0.1); assert.ok(model.soundSpeed(30) > model.soundSpeed(0));
  });
  test("waves: standing-wave harmonics, node spacing λ/2, displacement zero at nodes for all t", () => {
    const L = model.STRING_L;
    for (const v of [0.8, 2, 3.5]) for (let n = 1; n <= 6; n++) {
      const f = model.standingFreq(n, L, v), lam = model.harmonicWavelength(n, L);
      rel(f * lam, v, 1e-12, "standing wave obeys v=fλ");
      rel(f, n * model.standingFreq(1, L, v), 1e-12, "harmonics are whole-number multiples");
      const nodes = model.nodes(n, L);
      assert.equal(nodes.length, n + 1); close(nodes[0], 0, 1e-12); close(nodes[n], L, 1e-12);
      for (let i = 1; i < nodes.length; i++) close(nodes[i] - nodes[i - 1], lam / 2, 1e-12, "node spacing");
      for (const x of nodes) for (let t = 0; t < 5; t += 0.137) close(model.standing(x, t, { A: 0.3, n, L, v }), 0, 1e-12, "node stays still");
      const peak = Math.max(...Array.from({ length: 200 }, (_, i) => Math.abs(model.standing(model.antinodes(n, L)[0], i / 200 / f, { A: 0.3, n, L, v }))));
      close(peak, 0.3, 1e-3, "antinode swings with full amplitude");
    }
  });
  test("waves: travelling wave front moves at v, crests λ apart, reflections flip only at a fixed end", () => {
    const p = { A: 0.2, f: 0.5, v: 1, L: 4, end: "none" };
    close(model.travelling(2.5, 2, p), 0, 1e-12, "ahead of the front nothing moves");
    // at t = 3.5 the wave occupies 0..3.5; crests where f(t - x/v) = k + 1/4
    const t = 3.5, lam = model.wavelength(p.v, p.f);
    const xc = p.v * (t - 0.25 / p.f);
    close(model.travelling(xc, t, p), p.A, 1e-12); close(model.travelling(xc - lam, t, p), p.A, 1e-12);
    // after reflection: at the fixed end the incident and reflected waves cancel; at a loose end they add
    const t2 = 4.7;
    close(model.travelling(4, t2, { ...p, end: "fixed" }), 0, 1e-12, "fixed end never moves");
    close(model.travelling(4, t2, { ...p, end: "loose" }), 2 * model.travelling(4, t2, p), 1e-12, "loose end doubles");
  });
}

/* ---------------------------------------------------------------- light */
if (M.light) {
  const model = M.light.model;
  test("light: thin lens equation and magnification", () => {
    const a = model.thinLens(10, 30);
    close(a.dImg, 15, 1e-9); close(a.m, -0.5, 1e-9); assert.ok(a.real && !a.upright);
    const b = model.thinLens(10, 20);
    close(b.dImg, 20, 1e-9); close(b.m, -1, 1e-9, "object at 2F -> same size");
    const c = model.thinLens(10, 5);
    close(c.dImg, -10, 1e-9); close(c.m, 2, 1e-9); assert.ok(!c.real && c.upright, "inside F -> virtual magnified");
    const d = model.thinLens(-10, 10);
    close(d.dImg, -5, 1e-9); close(d.m, 0.5, 1e-9); assert.ok(!d.real && d.upright, "diverging -> virtual, smaller");
    assert.ok(model.thinLens(10, 10).atInfinity);
    // every result satisfies 1/f = 1/do + 1/di
    for (const [f, dO] of [[7, 13], [12.5, 40], [-8, 21], [20, 6]]) {
      const r = model.thinLens(f, dO);
      close(1 / dO + 1 / r.dImg, 1 / f, 1e-12);
      close(model.focalFromDistances(dO, r.dImg), f, 1e-9);
    }
    // a diverging element never makes a real image of a real object
    for (let dO = 1; dO < 100; dO += 3.7) { const r = model.thinLens(-15, dO); assert.ok(!r.real && r.m > 0 && r.m < 1); }
  });
  test("light: Snell's law, critical angle and total internal reflection", () => {
    close(model.snell(1, 1.5, 30), Math.asin(0.5 / 1.5) * 180 / Math.PI, 1e-9);
    close(model.snell(1.33, 1.33, 42), 42, 1e-9, "same material, no bend");
    close(model.snell(1, 2.42, 0), 0, 1e-12, "along the normal, no bend");
    assert.ok(model.snell(1, 1.5, 60) < 60, "into denser bends toward normal");
    assert.ok(model.snell(1.5, 1, 30) > 30, "into faster bends away");
    const c = model.criticalAngle(1.5, 1);
    close(c, Math.asin(1 / 1.5) * 180 / Math.PI, 1e-9);
    close(model.snell(1.5, 1, c - 1e-7), 90, 0.01);
    assert.equal(model.snell(1.5, 1, c + 0.5), null, "beyond critical angle -> TIR");
    assert.equal(model.criticalAngle(1, 1.5), null);
    close(model.reflectance(1.5, 1, c + 1), 1, 1e-12);
    close(model.reflectance(1, 1.5, 0), 0.04, 1e-9, "4% at normal incidence on glass");
    // reversibility
    close(model.snell(1.33, 1, model.snell(1, 1.33, 37)), 37, 1e-9);
  });
}

/* ---------------------------------------------------------------- gases */
if (M.gases) {
  const model = M.gases.model;
  test("gases: ideal gas law PV = nRT and its proportionalities", () => {
    const P0 = model.pressure(1, 300, 5);
    close(P0, 8.314 * 300 / 5, 1e-9);
    rel(model.pressure(1, 300, 2.5), 2 * P0, 1e-12, "halve V → double P (Boyle)");
    rel(model.pressure(1, 600, 5), 2 * P0, 1e-12, "double T → double P (Gay-Lussac)");
    rel(model.pressure(2, 300, 5), 2 * P0, 1e-12, "double n → double P");
    rel(model.volume(1, 600, P0), 10, 1e-12, "double T at constant P → double V (Charles)");
    for (const [n, T, V] of [[0.3, 120, 1.5], [1.7, 640, 9.2], [2, 1000, 1]]) {
      const P = model.pressure(n, T, V);
      rel(P * V, n * model.R * T, 1e-12);
      rel(model.temperature(P, V, n), T, 1e-12); rel(model.moles(P, V, T), n, 1e-12); rel(model.volume(n, T, P), V, 1e-12);
    }
    rel(model.vrms(1200, 0.028), 2 * model.vrms(300, 0.028), 1e-12, "4x T → 2x rms speed");
    close(model.vrms(300, 0.028), 517, 1, "nitrogen at room temperature");
  });
  test("gases: heating curve has plateaus at melting and boiling points with Q = mL", () => {
    for (const key of Object.keys(model.SUBSTANCES)) {
      const s = model.SUBSTANCES[key], m = 10, [q1, q2, q3, q4, q5] = model.stages(key, m);
      close(q1, m * s.cs * (s.mp - s.start), 1e-9); close(q2 - q1, m * s.Lf, 1e-9); close(q3 - q2, m * s.cl * (s.bp - s.mp), 1e-9);
      close(q4 - q3, m * s.Lv, 1e-9); close(q5 - q4, m * s.cg * (s.top - s.bp), 1e-9);
      close(model.heatingCurve(key, 0).T, s.start, 1e-9); assert.equal(model.heatingCurve(key, 0).phase, "solid");
      for (const f of [0.01, 0.5, 0.99]) {
        const a = model.heatingCurve(key, q1 + f * (q2 - q1)); assert.equal(a.phase, "melting"); close(a.T, s.mp, 1e-9); close(a.melted, f, 1e-9);
        const b = model.heatingCurve(key, q3 + f * (q4 - q3)); assert.equal(b.phase, "boiling"); close(b.T, s.bp, 1e-9); close(b.boiled, f, 1e-9);
      }
      const mid = model.heatingCurve(key, (q2 + q3) / 2); assert.equal(mid.phase, "liquid"); close(mid.T, (s.mp + s.bp) / 2, 1e-9);
      const top = model.heatingCurve(key, q5 * 2); assert.equal(top.phase, "gas"); close(top.T, s.top, 1e-9);
      // temperature never decreases as heat is added
      let last = -Infinity;
      for (let q = 0; q <= q5; q += q5 / 500) { const T = model.heatingCurve(key, q).T; assert.ok(T >= last - 1e-9); last = T; }
    }
    // water: 10 g of ice at 0 °C needs 3340 J to melt
    const w = model.stages("water", 10); close(w[1] - w[0], 3340, 1e-9);
  });
}

/* ---------------------------------------------------------------- density */
if (M.density) {
  const model = M.density.model;
  test("density: density, sink/float decisions and floating fraction", () => {
    close(model.density(12, 4), 3, 1e-12);
    for (const [, rb] of Object.values(model.MATERIALS)) for (const [, rf] of Object.values(model.FLUIDS)) {
      assert.equal(model.floats(rb, rf), rb < rf, `${rb} in ${rf}`);
      if (rb < rf) close(model.submergedFraction(rb, rf), rb / rf, 1e-12); else assert.equal(model.submergedFraction(rb, rf), 1);
    }
    assert.equal(model.floats(7.87, 13.5), true, "iron floats on mercury");
    assert.equal(model.floats(19.3, 13.5), false, "gold sinks in mercury");
    assert.equal(model.floats(0.92, 1.0), true, "ice floats on water");
    assert.equal(model.floats(0.92, 0.92), false); assert.equal(model.classify(1, 1), "neutral");
  });
  test("density: Archimedes force equals weight of displaced fluid; apparent weight", () => {
    close(model.buoyantForce(1, 2, 9.81), 2 * 9.81, 1e-12, "2 L of water weighs 19.6 N");
    close(model.buoyantForce(13.5, 0.1, 9.8), 1.35 * 9.8, 1e-9);
    close(model.apparentWeight(4, 2, 1, 9.81), (4 - 2) * 9.81, 1e-9, "brick-like block feels half as heavy");
    assert.equal(model.apparentWeight(1, 2, 1), 0, "floating block puts nothing on the scale");
    close(model.displacedVolume(1.5, 3, 1), 1.5, 1e-12); close(model.displacedVolume(9, 3, 1), 3, 1e-12);
    close(model.waterLevelRise(1.6, 1600), 1, 1e-12, "1.6 L in a 1600 cm² tank rises 1 cm");
  });
  test("density: damped step() settles at the floating equilibrium or on the floor", () => {
    for (const [rb, rf] of [[0.6, 1], [0.5, 1], [0.92, 1.03], [7.87, 13.5], [2.7, 1], [1.2, 1.42]]) {
      const V = 2, m = rb * V, side = model.sideOf(V), level = 0.3;
      let s = { y: 0.45, v: 0 };
      for (let i = 0; i < 20000; i++) s = model.step(s, 0.001, { m, side, rhoF: rf, level, g: 9.81 });
      const sub = Math.min(side, Math.max(0, level - s.y));
      close(s.v, 0, 1e-4, `settled ${rb}/${rf}`);
      if (rb < rf) close(sub / side, rb / rf, 0.002, `fraction ${rb}/${rf}`);
      else { assert.equal(s.y, 0, "sank to the floor"); }
    }
  });
}

/* ---------------------------------------------------------------- pendulum */
if (M.pendulum) {
  const model = M.pendulum.model;
  test("pendulum: small-angle period formula", () => {
    close(model.smallAnglePeriod(1, 9.81), 2 * Math.PI * Math.sqrt(1 / 9.81), 1e-12);
    close(model.smallAnglePeriod(0.994, 9.81), 2.0, 0.002, "seconds pendulum");
    rel(model.smallAnglePeriod(4, 9.81), 2 * model.smallAnglePeriod(1, 9.81), 1e-12, "4x length doubles T");
    close(model.lengthForPeriod(model.smallAnglePeriod(1.3, 3.71), 3.71), 1.3, 1e-9);
    close(model.gravityForPeriod(model.smallAnglePeriod(0.7, 1.62), 0.7), 1.62, 1e-9);
  });
  test("pendulum: numeric RK4 period matches small-angle formula and exact large-angle period", () => {
    for (const [L, g] of [[1, 9.81], [0.25, 1.62], [2, 24.79]]) {
      rel(model.simulatePeriod(L, g, 2 * Math.PI / 180), model.smallAnglePeriod(L, g), 0.001, `L=${L} g=${g} 2deg`);
      for (const deg of [30, 60, 80]) rel(model.simulatePeriod(L, g, deg * Math.PI / 180), model.exactPeriod(L, g, deg * Math.PI / 180), 1e-4, `${deg}deg`);
    }
    assert.ok(model.exactPeriod(1, 9.81, Math.PI / 3) > 1.06 * model.smallAnglePeriod(1, 9.81), "60deg is ~7% slower");
  });
  test("pendulum: energy conserved without damping, lost with damping; mass-independent motion", () => {
    let s = { theta: 0.8, omega: 0 }, s2 = { theta: 0.8, omega: 0 };
    const E0 = model.energy(s, 1.2, 9.81, 2).total;
    for (let i = 0; i < 20000; i++) s = model.step(s, 0.001, 1.2, 9.81, 0);
    rel(model.energy(s, 1.2, 9.81, 2).total, E0, 1e-6, "undamped energy");
    for (let i = 0; i < 20000; i++) s2 = model.step(s2, 0.001, 1.2, 9.81, 0.3);
    assert.ok(model.energy(s2, 1.2, 9.81, 2).total < 0.5 * E0, "damping removes energy");
    close(model.energy({ theta: 0, omega: 2 }, 1, 9.81, 3).ke, 0.5 * 3 * 4, 1e-12);
    close(model.energy({ theta: Math.PI / 2, omega: 0 }, 1, 9.81, 3).pe, 3 * 9.81 * 1, 1e-12);
  });
}

/* ---------------------------------------------------------------- projectile */
if (M.projectile) {
  const model = M.projectile.model;
  test("projectile: closed forms (range, height, time) without drag", () => {
    const g = 9.81;
    close(model.flatRange(20, 45), 400 / g, 1e-9);
    close(model.range(20, 45, 0), 400 / g, 1e-9, "range() with h=0");
    close(model.flatRange(15, 30), model.flatRange(15, 60), 1e-9, "complementary angles");
    for (const a of [10, 30, 44, 46, 60, 80]) assert.ok(model.flatRange(18, a) < model.flatRange(18, 45), "45 deg is best");
    close(model.maxHeight(20, 90, 0), 400 / (2 * g), 1e-9);
    close(model.timeOfFlight(10, 0, 20), Math.sqrt(40 / g), 1e-9, "horizontal launch");
    close(model.range(10, 0, 20), 10 * Math.sqrt(40 / g), 1e-9);
  });
  test("projectile: RK4 simulation without drag matches the formulas", () => {
    for (const [v, a, h] of [[20, 45, 0], [12, 30, 5], [28, 70, 15], [8, 10, 0], [25, 0, 10]]) {
      const s = model.simulate({ v, angle: a, h });
      close(s.range, model.range(v, a, h), 0.01, `range v=${v} a=${a} h=${h}`);
      close(s.maxH, model.maxHeight(v, a, h), 0.01, "max height");
      close(s.t, model.timeOfFlight(v, a, h), 0.003, "time");
      close(s.vLand, Math.sqrt(v * v + 2 * 9.81 * h), 0.01, "landing speed from energy");
    }
  });
  test("projectile: air resistance shortens range and lowers the best angle", () => {
    const k = model.dragK(0.43, 0.22);
    assert.ok(k > 0);
    const free = model.simulate({ v: 25, angle: 45 }), drag = model.simulate({ v: 25, angle: 45, k });
    assert.ok(drag.range < free.range && drag.maxH < free.maxH);
    let best = 0, bestA = 0;
    for (let a = 20; a <= 60; a++) { const R = model.simulate({ v: 30, angle: a, k, dt: 0.005 }).range; if (R > best) { best = R; bestA = a; } }
    assert.ok(bestA < 45, "best angle with drag " + bestA);
    assert.ok(model.dragK(0.1, 0.4) > model.dragK(4, 0.11), "beach ball feels more drag than a cannonball");
  });
}

/* ---------------------------------------------------------------- energy */
if (M.energy) {
  const model = M.energy.model;
  test("energy: total energy conserved on frictionless tracks (bounded drift)", () => {
    for (const preset of Object.keys(model.SHAPES)) for (const k of [0.6, 1, 1.5]) {
      const tr = model.makeTrack(preset, k);
      let s = { x: -4.6, v: 0, q: 0 };
      const E0 = model.energy(s, tr, 9.81, 60).total;
      let worst = 0;
      for (let i = 0; i < 20000; i++) { s = model.step(s, 0.002, tr, 9.81, 0); worst = Math.max(worst, Math.abs(model.energy(s, tr, 9.81, 60).total - E0)); }
      assert.ok(worst <= 0.005 * E0, `${preset} k=${k}: drift ${worst} of ${E0}`);
    }
  });
  test("energy: speed at the bottom of the bowl is sqrt(2gh); rises to the release height", () => {
    for (const [g, x0] of [[9.81, -4], [1.62, -3], [24.79, -4.5]]) {
      const tr = model.makeTrack("bowl", 1), h = tr.y(x0);
      let s = { x: x0, v: 0, q: 0 }, vb = null, maxOpp = 0;
      for (let i = 0; i < 40000; i++) {
        const n = model.step(s, 0.0005, tr, g, 0);
        if (vb == null && s.x < 0 && n.x >= 0) vb = Math.abs(n.v);
        if (n.x > 0) maxOpp = Math.max(maxOpp, tr.y(n.x));
        s = n;
      }
      rel(vb, Math.sqrt(2 * g * h), 0.003, `g=${g} bottom speed`);
      rel(maxOpp, h, 0.003, `g=${g} opposite height`);
      close(model.speedFromDrop(h, g), Math.sqrt(2 * g * h), 1e-12);
      close(model.heightFromSpeed(model.speedFromDrop(h, g), g), h, 1e-9);
    }
  });
  test("energy: friction grows thermal energy while KE + PE + thermal stays constant", () => {
    const tr = model.makeTrack("halfpipe", 1);
    let s = { x: 4.5, v: 0, q: 0 };
    const E0 = model.energy(s, tr, 9.81, 50).total;
    let lastQ = 0;
    for (let i = 0; i < 30000; i++) {
      s = model.step(s, 0.002, tr, 9.81, 0.1);
      assert.ok(s.q >= lastQ - 1e-12, "thermal never decreases"); lastQ = s.q;
    }
    const e = model.energy(s, tr, 9.81, 50);
    assert.ok(e.thermal > 0.5 * E0, "most energy became heat");
    rel(e.total, E0, 0.005, "total conserved with friction");
    assert.ok(e.ke + e.pe < 0.5 * E0);
  });
}

/* ---------------------------------------------------------------- magnets */
if (M.magnets) {
  const model = M.magnets.model;
  const bar = (o = {}) => Object.assign({ x: 0, y: 0, angle: 0, d: 5, s: 1 }, o);
  test("magnets: field leaves N and enters S; reversed along the bisector", () => {
    const m = bar();
    assert.ok(model.field(m, 20, 0)[0] > 0, "beyond N, field points away from N");
    assert.ok(model.field(m, -20, 0)[0] > 0, "beyond S, field points toward S");
    const [bx, by] = model.field(m, 0, -20);
    assert.ok(bx < 0 && Math.abs(by) < 1e-12, "above the middle, field runs N->S (parallel to the axis)");
    close(model.needle(m, 20, 0), 0, 1e-9, "compass beside N points away");
    // rotating the magnet rotates the field
    const r = bar({ angle: Math.PI / 2 });
    const [rx, ry] = model.field(r, 0, 20);
    assert.ok(ry > 0 && Math.abs(rx) < 1e-12);
  });
  test("magnets: dipole far field falls as 1/r^3", () => {
    const m = bar();
    rel(model.strength(m, 400, 0) / model.strength(m, 200, 0), 1 / 8, 0.01, "axial");
    rel(model.strength(m, 0, 400) / model.strength(m, 0, 200), 1 / 8, 0.01, "equatorial");
    rel(model.strength(m, 300, 0) / model.strength(m, 0, 300), 2, 0.01, "axial field is twice the equatorial field");
  });
  test("magnets: electromagnet strength ∝ turns × current, reverses with current", () => {
    close(model.emStrength(40, 2), 2 * model.emStrength(20, 2), 1e-12);
    close(model.emStrength(20, 4), 2 * model.emStrength(20, 2), 1e-12);
    close(model.emStrength(20, -3), -model.emStrength(20, 3), 1e-12);
    const a = model.field(bar({ s: model.emStrength(30, 2) }), 15, 4), b = model.field(bar({ s: model.emStrength(30, -2) }), 15, 4), c2 = model.field(bar({ s: model.emStrength(60, 2) }), 15, 4);
    close(b[0], -a[0], 1e-12); close(b[1], -a[1], 1e-12);
    close(c2[0], 2 * a[0], 1e-12);
    close(model.solenoidB(1000, 2), 4 * Math.PI * 1e-7 * 2000, 1e-15);
  });
  test("magnets: traced field lines run from N to S", () => {
    for (const s of [1, -1]) {
      const m = bar({ s });
      const north = model.poles(m).find((p) => p[2] > 0), south = model.poles(m).find((p) => p[2] < 0);
      const pts = model.trace(m, north[0] + 0.6 * Math.cos(1), north[1] - 0.6 * Math.sin(1), { bounds: [-60, -60, 60, 60], step: 0.3, max: 3000 });
      const [ex, ey] = pts[pts.length - 1];
      assert.ok(Math.hypot(ex - south[0], ey - south[1]) < 1, `line ends at the S pole (s=${s})`);
    }
  });
}

/* ---------------------------------------------------------------- springs */
if (M.springs) {
  const model = M.springs.model;
  test("springs: Hooke's law, resting stretch and period formulas", () => {
    close(model.hooke(40, 0.15), 6, 1e-12);
    close(model.restStretch(0.5, 9.81, 25), 0.5 * 9.81 / 25, 1e-12);
    rel(model.restStretch(1, 9.81, 25), 2 * model.restStretch(0.5, 9.81, 25), 1e-12, "double mass doubles stretch");
    close(model.period(1, 4 * Math.PI ** 2), 1, 1e-12);
    rel(model.period(4, 10), 2 * model.period(1, 10), 1e-12, "4x mass doubles T");
    close(model.kForPeriod(model.period(0.3, 17), 0.3), 17, 1e-9);
    close(model.kFromStretch(0.2, 9.81, model.restStretch(0.2, 9.81, 33)), 33, 1e-9);
  });
  test("springs: simulated motion has the formula period on any world, and settles at mg/k", () => {
    for (const [m, k] of [[0.25, 10], [1, 100], [0.05, 5]]) for (const g of [9.81, 1.62, 24.79]) {
      const xe = model.restStretch(m, g, k);
      rel(model.simulatePeriod(m, k, g, xe + 0.05), model.period(m, k), 1e-4, `m=${m} k=${k} g=${g}`);
    }
    let s = { x: 0, v: 0 };
    for (let i = 0; i < 40000; i++) s = model.step(s, 0.001, 0.25, 25, 9.81, 1);
    close(s.x, model.restStretch(0.25, 9.81, 25), 1e-4, "damped settles at rest stretch");
  });
  test("springs: energy conserved without damping", () => {
    let s = { x: 0.3, v: 0 };
    const E0 = model.energy(s, 0.5, 20, 9.81).total;
    for (let i = 0; i < 30000; i++) s = model.step(s, 0.001, 0.5, 20, 9.81, 0);
    close(model.energy(s, 0.5, 20, 9.81).total, E0, 1e-7);
  });
}
