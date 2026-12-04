// Tests for the round-3 physics labs in sims/ (optics-bench, buoyancy, series-parallel,
// field-lines, resonance).
// Run from the app folder:  node --test "tests/sims-r3-phys.test.mjs"
// Part 1 checks every module's shape and quiz(r) output; part 2 checks each sim's pure `model`
// against textbook physics recomputed here; part 3 checks challenges against model states.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const IDS = ["optics-bench", "buoyancy", "series-parallel", "field-lines", "resonance"];
const GRADE_IDS = new Set(GRADES.map((g) => g.id));
const CATS = new Set(["method", "physical", "life", "body", "earth", "space", "environment", "chemistry", "physics"]);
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

test("all five round-3 physics sims exist", () => {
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
   Part 2: physics models
   ==================================================================================== */

/* ---------------------------------------------------------------- optics-bench */
if (M["optics-bench"]) {
  const model = M["optics-bench"].model;
  test("optics-bench: thin lens / mirror equation 1/f = 1/do + 1/di", () => {
    close(model.imageDistance(10, 30), 15, 1e-9);
    close(model.imageDistance(10, 20), 20, 1e-9, "object at 2F -> image at 2F");
    close(model.imageDistance(10, 15), 30, 1e-9);
    close(model.imageDistance(10, 5), -10, 1e-9, "inside F -> virtual");
    close(model.imageDistance(-10, 20), -20 / 3, 1e-9, "diverging lens");
    assert.equal(model.imageDistance(10, 10), null, "object at F: image at infinity");
    const r = makeRng(17);
    for (let i = 0; i < 300; i++) {
      const f = r.pick([-1, 1]) * r.int(3, 30), d = r.int(1, 120) / 2;
      const di = model.imageDistance(f, d);
      if (di == null) continue;
      close(1 / d + 1 / di, 1 / f, 1e-9, `f=${f} d=${d}`);
    }
  });
  test("optics-bench: magnification and image nature", () => {
    const a = model.image("convex-lens", 10, 30, 4);
    close(a.m, -0.5, 1e-9); close(a.hi, -2, 1e-9); assert.ok(a.real && !a.upright && !a.magnified);
    const b = model.image("convex-lens", 10, 15); close(b.m, -2, 1e-9); assert.ok(b.real && b.magnified);
    const c = model.image("convex-lens", 10, 5); close(c.m, 2, 1e-9); assert.ok(!c.real && c.upright && c.magnified, "magnifying glass");
    const d = model.image("concave-lens", 10, 20); close(d.m, 1 / 3, 1e-9); assert.ok(!d.real && d.upright && !d.magnified);
    const e = model.image("convex-mirror", 15, 30); close(e.di, -10, 1e-9); assert.ok(!e.real && e.upright && !e.magnified);
    const f = model.image("concave-mirror", 12, 8); close(f.di, -24, 1e-9); close(f.m, 3, 1e-9); assert.ok(!f.real);
    const g = model.image("concave-mirror", 10, 20); close(g.m, -1, 1e-9);
    assert.equal(model.describe(g), "real, inverted, same size");
    // diverging devices never make real images
    for (const d0 of [1, 5, 10, 30, 60]) { assert.equal(model.image("concave-lens", 10, d0).real, false); assert.equal(model.image("convex-mirror", 10, d0).real, false); }
  });
  test("optics-bench: every principal ray passes through the image point", () => {
    for (const dev of Object.keys(model.DEVICES)) for (const fm of [5, 10, 20]) for (const d of [3, 8, 15, 25, 40]) {
      const kind = model.DEVICES[dev].kind, img = model.image(dev, fm, d, 4);
      if (img.atInfinity) continue;
      const P = model.imagePoint(kind, img.di, img.hi);
      const rays = model.rays(kind, img.f, d, 4);
      assert.ok(rays.length >= 2);
      for (const ry of rays) {
        const cross = (P[0] - ry.hit[0]) * ry.dir[1] - (P[1] - ry.hit[1]) * ry.dir[0];
        close(cross / Math.hypot(...ry.dir), 0, 1e-6, `${dev} f=${fm} d=${d} ${ry.name}`);
        // incoming segment starts at the object tip and ends on the device plane
        assert.equal(ry.hit[0], 0);
      }
      // lenses send light on to +x, mirrors reflect it back to −x
      for (const ry of rays) assert.ok(kind === "lens" ? ry.dir[0] > 0 : ry.dir[0] < 0);
    }
  });
}

/* ---------------------------------------------------------------- buoyancy */
if (M.buoyancy) {
  const model = M.buoyancy.model, g = 9.8;
  test("buoyancy: Archimedes F = ρ V g and weights", () => {
    close(model.buoyantForce(1000, 0.001), 9.8, 1e-12, "1 L of water");
    close(model.buoyantForce(1025, 500e-6), 1025 * 500e-6 * g, 1e-12);
    close(model.buoyantForce(13534, 1e-4), 13534 * 1e-4 * g, 1e-12);
    close(model.weight(2), 19.6, 1e-12);
    assert.equal(model.FLUIDS.fresh.rho, 1000); assert.equal(model.FLUIDS.mercury.rho, 13534);
    assert.equal(model.FLUIDS.sea.rho, 1025); assert.equal(model.FLUIDS.oil.rho, 900); assert.equal(model.FLUIDS.honey.rho, 1420);
    assert.equal(model.MATERIALS.ice.rho, 917); assert.equal(model.MATERIALS.aluminium.rho, 2700); assert.equal(model.MATERIALS.steel.rho, 7850);
    // a fully submerged 500 cm³ aluminium block in water
    const s = model.snapshot({ obj: "aluminium", fluid: "fresh", V: 500, mass: 0, lower: 1.1 });
    close(s.mass, 1.35, 1e-12); close(s.weight, 1.35 * g, 1e-9); close(s.Fb, 1000 * 500e-6 * g, 1e-9);
    close(s.apparent, (2700 - 1000) * 500e-6 * g, 1e-9); close(s.subFrac, 1, 0); assert.equal(s.floating, false);
    close(s.overflowMl, 500, 1e-9); close(s.overflowWeight, s.Fb, 1e-12, "overflow weighs the same as the buoyant force");
  });
  test("buoyancy: floaters sink to ρ_obj/ρ_fluid and the scale reads zero", () => {
    for (const [obj, fl] of [["wood", "fresh"], ["ice", "fresh"], ["ice", "sea"], ["cork", "oil"], ["steel", "mercury"], ["plastic", "fresh"]]) {
      const ro = model.MATERIALS[obj].rho, rf = model.FLUIDS[fl].rho;
      const s = model.snapshot({ obj, fluid: fl, V: 800, mass: 0, lower: 1.2 });
      assert.ok(s.floating && s.slack, `${obj} floats on ${fl}`);
      close(s.subFrac, ro / rf, 1e-12);
      close(s.Fb, s.weight, 1e-9, "floating: buoyant force = weight");
      close(s.apparent, 0, 1e-9);
    }
    close(model.floatFraction(917, 1000), 0.917, 1e-12);
    close(model.floatFraction(500, 1000), 0.5, 1e-12);
    // partly lowered sinker: buoyancy proportional to the submerged volume
    const half = model.snapshot({ obj: "steel", fluid: "fresh", V: 1000, mass: 0, lower: 0.5 });
    close(half.Fb, 4.9, 1e-9);
    // honey sinks wood less than water does
    assert.ok(model.snapshot({ obj: "wood", fluid: "honey", V: 500, mass: 0, lower: 1 }).subFrac < 0.5);
    // custom block density = m / V
    const c = model.snapshot({ obj: "custom", fluid: "oil", V: 1000, mass: 900, lower: 1 });
    close(c.rhoObj, 900, 1e-9); close(c.apparent, 0, 1e-9);
  });
}

/* ---------------------------------------------------------------- series-parallel */
if (M["series-parallel"]) {
  const model = M["series-parallel"].model;
  const R = (R) => ({ kind: "resistor", R }), B = (R) => ({ kind: "bulb", R }), W = { kind: "wire", R: 6 }, O = { kind: "open", R: 6 };
  test("series-parallel: equivalent resistance", () => {
    close(model.solve("series", [R(2), R(3), R(5), W], 10).Req, 10, 1e-12);
    close(model.solve("parallel", [R(6), R(6), O, O], 12).Req, 3, 1e-12, "two 6 Ω in parallel");
    close(model.solve("parallel", [R(4), R(12), O, { kind: "switch-off", R: 6 }], 12).Req, 3, 1e-12);
    close(model.solve("parallel", [R(10), R(10), R(10), R(10)], 12).Req, 2.5, 1e-12);
    close(model.solve("mixed", [R(2), R(6), R(3), O], 12).Req, 4, 1e-12, "2 + (6 ∥ 3)");
    close(model.solve("pairs", [R(2), R(4), R(3), R(3)], 12).Req, 3, 1e-12, "(2+4) ∥ (3+3)");
    assert.equal(model.solve("series", [R(2), O, W, W], 9).open, true);
    assert.equal(model.solve("parallel", [R(2), W, O, O], 9).short, true);
  });
  test("series-parallel: Ohm's law, Kirchhoff's laws and power", () => {
    const r = makeRng(23), kinds = ["wire", "resistor", "bulb", "switch-on", "switch-off", "open"];
    for (let i = 0; i < 400; i++) {
      const topo = r.pick(Object.keys(model.TOPOS)), V = r.int(3, 48) / 2;
      const slots = [0, 1, 2, 3].map(() => ({ kind: r.pick(kinds), R: r.pick(model.R_OPTIONS) }));
      const s = model.snapshot({ topo, V, slots });
      if (s.short) continue;
      // energy: battery power = sum of part powers
      close(s.comps.reduce((a, c) => a + c.P, 0), V * s.I, 1e-9, "ΣP = VI");
      for (const c of s.comps) {
        if (c.kind === "resistor" || c.kind === "bulb") close(c.V, c.I * c.R, 1e-9, "V = IR");
        if (c.kind === "wire" || c.kind === "switch-on") close(c.V, 0, 1e-12);
        if (c.kind === "open" || c.kind === "switch-off") close(c.I, 0, 0);
      }
      const [a, b, c2, d] = s.comps;
      if (topo === "series") { close(a.V + b.V + c2.V + d.V, V, 1e-9, "KVL"); for (const x of s.comps) close(x.I, s.I, 1e-9); }
      if (topo === "parallel") { close(a.I + b.I + c2.I + d.I, s.I, 1e-9, "KCL"); for (const x of s.comps) close(x.V, V, 1e-9); }
      if (topo === "mixed" && !s.open) { close(a.I, s.I, 1e-9); close(b.I + c2.I + d.I, s.I, 1e-9); close(a.V + b.V, V, 1e-9); }
      if (topo === "pairs") { close(a.V + b.V, V, 1e-9); close(c2.V + d.V, V, 1e-9); close(a.I + c2.I, s.I, 1e-9); }
    }
  });
  test("series-parallel: bulbs dim in series and keep brightness in parallel", () => {
    const one = model.snapshot({ topo: "series", V: 12, slots: [B(6), W, W, W] });
    close(one.I, 2, 1e-12); close(one.comps[0].P, 24, 1e-9); close(one.comps[0].bright, 1, 1e-12);
    const two = model.snapshot({ topo: "series", V: 12, slots: [B(6), B(6), W, W] });
    close(two.comps[0].bright, 0.25, 1e-12, "two in series: quarter power each");
    const three = model.snapshot({ topo: "series", V: 12, slots: [B(6), B(6), B(6), W] });
    close(three.comps[0].bright, 1 / 9, 1e-12);
    const par = model.snapshot({ topo: "parallel", V: 12, slots: [B(6), B(6), B(6), O] });
    for (const c of par.comps.slice(0, 3)) close(c.bright, 1, 1e-12);
    close(par.I, 6, 1e-12, "three 2 A branches");
  });
}

/* ---------------------------------------------------------------- field-lines */
if (M["field-lines"]) {
  const model = M["field-lines"].model, mu0 = 4 * Math.PI * 1e-7;
  const scene = (patch) => Object.assign(model.initialState(), patch);
  const off = { magnets: [{ x: 0.2, y: 0.12, angle: 0, on: false }, { x: 0.3, y: 0.12, angle: 0, on: false }] };
  test("field-lines: long wire B = μ0 I / 2πr and the right-hand rule", () => {
    close(model.wireB(2, 0.02), 2e-5, 1e-15);
    close(model.wireB(10, 0.05), mu0 * 10 / (2 * Math.PI * 0.05), 1e-15);
    close(model.wireB(4, 0.02), 2 * model.wireB(2, 0.02), 1e-15, "double I, double B");
    close(model.wireB(2, 0.04), model.wireB(2, 0.02) / 2, 1e-15, "double r, half B");
    const out = model.wireField(2, 0, 0, 0.02, 0); // east of a wire with current out of the page
    close(out[0], 0, 1e-15); close(out[1], 2e-5, 1e-12, "points north: anticlockwise");
    const into = model.wireField(-2, 0, 0, 0, 0.02);
    assert.ok(into[0] > 0, "current into page: clockwise (east above the wire)");
    const S = scene({ ...off, wire: { x: 0.1, y: 0.12, I: 4, on: true }, compass: { x: 0.12, y: 0.12 } });
    close(model.snapshot(S).B, 4e-5, 1e-12);
  });
  test("field-lines: solenoid B = μ0 n I inside", () => {
    close(model.solenoidB(100, 0.08, 1), mu0 * 1250, 1e-15);
    close(model.solenoidB(200, 0.08, 1), 3.14159e-3, 1e-7);
    const S = scene({ ...off, sol: { x: 0.2, y: 0.05, angle: 0, N: 200, I: 2, on: true }, compass: { x: 0.2, y: 0.05 } });
    const s = model.snapshot(S);
    close(s.B, mu0 * (200 / 0.08) * 2, 1e-12); close(s.bearing, 0, 1e-9, "points along the axis toward N");
  });
  test("field-lines: bar magnet far field matches a dipole", () => {
    const mg = { x: 0, y: 0, angle: 0 }, m = model.MAG.qm * model.MAG.L;
    for (const r of [0.4, 0.8, 1.5]) {
      const ax = model.magnetField(mg, r, 0); rel(ax[0], model.dipoleAxial(m, r), 0.03, `axial r=${r}`); rel(ax[0], 2e-7 * m / r ** 3, 0.03);
      const eq = model.magnetField(mg, 0, r); rel(-eq[0], 1e-7 * m / r ** 3, 0.03, `equatorial r=${r}`); close(eq[1], 0, 1e-15);
    }
    // field lines leave N and enter S
    const S = scene({ magnets: [{ x: 0.2, y: 0.12, angle: 0, on: true }, { x: 0.3, y: 0.12, angle: 0, on: false }] });
    const p = model.magnetPoles(S.magnets[0]);
    const pts = model.trace(S, p.N[0], p.N[1] + 0.006, 1, 0.002, 2000, [p.S]);
    const [ex, ey] = pts[pts.length - 1];
    assert.ok(Math.hypot(ex - p.S[0], ey - p.S[1]) < 0.006, `line should end on S, ended at ${ex}, ${ey}`);
    assert.equal(Math.round(model.bearing(0, 1)), 90); assert.equal(Math.round(model.bearing(-1, 0)), 180);
  });
  test("field-lines: like poles repel, unlike attract, neutral point between like poles", () => {
    const mk = (a2) => scene({ magnets: [{ x: 0.2, y: 0.12, angle: 0, on: true }, { x: 0.32, y: 0.12, angle: a2, on: true }] });
    assert.equal(model.interaction(mk(0)), "attract", "N faces S");
    assert.equal(model.interaction(mk(180)), "repel", "N faces N");
    const S = mk(180); S.compass = { x: 0.26, y: 0.12 };
    const s = model.snapshot(S);
    close(s.B, 0, 1e-9, "fields cancel midway between two N poles"); assert.ok(s.neutral);
  });
}

/* ---------------------------------------------------------------- resonance */
if (M.resonance) {
  const model = M.resonance.model;
  test("resonance: strings v = √(T/μ), f_n = n v / 2L", () => {
    close(model.stringSpeed(100, 0.01), 100, 1e-12);
    close(model.freq("string", 1, 1, 100), 50, 1e-12);
    close(model.freq("string", 3, 0.65, Math.sqrt(80 / 0.002)), 3 * Math.sqrt(40000) / 1.3, 1e-9);
    const s = model.snapshot({ ...model.initialState(), L: 0.5, T: 194, mu: 0.001 });
    close(s.f, Math.sqrt(194000) / 1, 1e-9); close(s.f, 440.45, 0.01);
    assert.deepEqual(model.nodes("string", 3).map((u) => round6(u)), [0, 1 / 3, 2 / 3, 1].map(round6));
  });
  test("resonance: air columns at 343 m/s, closed pipes odd harmonics only", () => {
    close(model.soundSpeed(20), 343, 1e-12); close(model.soundSpeed(0), 331, 1e-12); close(model.soundSpeed(-10), 325, 1e-12);
    close(model.freq("open", 1, 0.5, 343), 343, 1e-12, "0.5 m open pipe");
    close(model.freq("open", 2, 0.5, 343), 686, 1e-12);
    close(model.freq("closed", 1, 0.5, 343), 171.5, 1e-12, "closed pipe fundamental v/4L");
    for (let n = 1; n <= 6; n++) {
      const f = model.freq("closed", n, 0.5, 343), ratio = f / 171.5;
      close(ratio, 2 * n - 1, 1e-12, "odd multiples");
      assert.equal(model.harmonicNumber("closed", n) % 2, 1);
      close(model.wavelength("closed", n, 0.5) * f, 343, 1e-9, "v = fλ");
      close(model.wavelength("open", n, 0.5) * model.freq("open", n, 0.5, 343), 343, 1e-9);
    }
    // boundary conditions: closed end is a node, open ends are antinodes
    for (let n = 1; n <= 5; n++) {
      close(model.shape("closed", n, 0), 0, 1e-12); close(Math.abs(model.shape("closed", n, 1)), 1, 1e-12);
      close(Math.abs(model.shape("open", n, 0)), 1, 1e-12); close(Math.abs(model.shape("open", n, 1)), 1, 1e-12);
      close(model.shape("string", n, 0), 0, 1e-12); close(model.shape("string", n, 1), 0, 1e-9);
      for (const mode of ["string", "open", "closed"]) {
        for (const u of model.nodes(mode, n)) close(model.shape(mode, n, u), 0, 1e-9, `${mode} node`);
        for (const u of model.antinodes(mode, n)) close(Math.abs(model.shape(mode, n, u)), 1, 1e-9, `${mode} antinode`);
      }
      assert.equal(model.nodes("closed", n).length, n); assert.equal(model.nodes("open", n).length, n); assert.equal(model.nodes("string", n).length, n + 1);
    }
  });
  test("resonance: driven damped oscillator response peaks at f0", () => {
    for (const z of [0.01, 0.05, 0.1]) {
      const f0 = 200, w0 = 2 * Math.PI * f0;
      const A = (f) => { const w = 2 * Math.PI * f; return 1 / Math.sqrt((w0 * w0 - w * w) ** 2 + (2 * z * w0 * w) ** 2); };
      for (const f of [20, 150, 195, 200, 205, 260, 600]) close(model.response(f, f0, z), A(f) / A(f0), 1e-9, `f=${f} ζ=${z}`);
      close(model.response(f0, f0, z), 1, 1e-12);
      assert.ok(model.response(300, f0, z) < 0.25);
    }
    const S = { ...model.initialState(), driverOn: true, drive: 150 };
    const s = model.snapshot(S); close(s.driveAmp, 1, 1e-9); assert.equal(s.driveMode, 3); assert.ok(s.atResonance);
  });
}
function round6(x) { return Math.round(x * 1e6) / 1e6; }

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
  reach("optics-bench", (S) => { S.d = 15; }, [0]);
  reach("optics-bench", (S) => { S.d = 5; }, [1]);
  reach("optics-bench", (S) => { S.d = 20; }, [2]);
  reach("optics-bench", (S) => { S.device = "concave-mirror"; S.d = 6; }, [3]);
  reach("optics-bench", (S) => { S.device = "concave-lens"; S.d = 20; }, [4]);
  reach("buoyancy", (S) => { S.obj = "wood"; S.lower = 1; }, [0]);
  reach("buoyancy", (S) => { S.obj = "steel"; S.fluid = "mercury"; S.lower = 0.8; }, [1]);
  reach("buoyancy", (S) => { S.V = 1000; S.lower = 1.1; }, [2]);
  reach("buoyancy", (S) => { S.obj = "ice"; S.fluid = "sea"; S.lower = 1; }, [3]);
  reach("buoyancy", (S) => { S.obj = "custom"; S.fluid = "oil"; S.mass = 900; S.V = 1000; S.lower = 1; }, [4]);
  const b = (R = 6) => ({ kind: "bulb", R }), o = { kind: "open", R: 6 }, w = { kind: "wire", R: 6 };
  reach("series-parallel", (S) => { S.slots = [b(), b(), b(), w]; }, [0]);
  reach("series-parallel", (S) => { S.topo = "parallel"; S.slots = [b(), b(), b(), o]; }, [1]);
  reach("series-parallel", (S) => { S.topo = "parallel"; S.slots = [{ kind: "resistor", R: 6 }, { kind: "resistor", R: 6 }, o, o]; }, [2, 3]);
  reach("series-parallel", (S) => { S.topo = "mixed"; S.slots = [b(), b(), b(), o]; }, [4]);
  reach("field-lines", (S) => { S.magnets[1].on = true; S.magnets[1].angle = 0; }, [0]);
  reach("field-lines", (S) => { S.magnets[0].angle = 270; S.compass = { x: 0.26, y: 0.12 }; }, [1]); // magnet pointing south: field beside its middle points north
  reach("field-lines", (S) => { S.magnets[0].on = false; S.wire = { x: 0.1, y: 0.12, I: 4, on: true }; S.compass = { x: 0.12, y: 0.12 }; }, [2]);
  reach("field-lines", (S) => { S.magnets[1].on = true; S.compass = { x: 0.26, y: 0.12 }; }, [3]);
  reach("field-lines", (S) => { S.sol.on = true; S.sol.N = 200; S.sol.I = 1; }, [4]);
  reach("resonance", (S) => { S.mode = "open"; S.L = 0.5; }, [0]);
  reach("resonance", (S) => { S.n = 3; }, [1]);
  reach("resonance", (S) => { S.mode = "closed"; S.n = 2; }, [2]);
  reach("resonance", (S) => { S.driverOn = true; S.drive = 50; }, [3]);
  reach("resonance", (S) => { S.L = 0.5; S.mu = 0.001; S.T = 194; }, [4]);
});
