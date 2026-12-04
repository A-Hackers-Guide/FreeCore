// Tests for the round-2 earth/space/body simulations: seismic, erosion, hubble, heart, neuron, winds.
// Module shape, quiz validity over many seeds, and the pure science models checked against values
// computed independently here. Run from the app folder:
//   node --test "tests/sims-r2-earth.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const IDS = ["seismic", "erosion", "hubble", "heart", "neuron", "winds"];
const mods = {};
for (const id of IDS) mods[id] = await import(`../sims/${id}.js`);

const GRADE_IDS = new Set(GRADES.map((g) => g.id));
const CATS = new Set(["method", "physical", "life", "body", "earth", "space", "environment", "chemistry", "physics"]);
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""} expected ${b} ± ${tol}, got ${a}`);
const nonEmpty = (s) => typeof s === "string" && s.trim().length > 0;
const dollarsBalanced = (s) => (s.replace(/\\\$/g, "").match(/\$/g) || []).length % 2 === 0;

/* ------------------------------------------------------------------ module shape */
test("modules import in node without a DOM", () => {
  assert.equal(typeof globalThis.document, "undefined");
  for (const id of IDS) { assert.ok(mods[id].default, id + " default export"); assert.ok(mods[id].model && typeof mods[id].model === "object", id + " model export"); }
});

test("every sim has the required fields", () => {
  const seen = new Set();
  for (const id of IDS) {
    const s = mods[id].default;
    assert.equal(s.id, id); assert.ok(!seen.has(s.id)); seen.add(s.id);
    assert.ok(nonEmpty(s.title), id + " title"); assert.equal(s.area, "science");
    assert.ok(CATS.has(s.category), id + " category " + s.category);
    assert.ok(Array.isArray(s.grades) && s.grades.length > 0, id + " grades");
    for (const g of s.grades) assert.ok(GRADE_IDS.has(g), `${id} grade ${g}`);
    assert.ok(nonEmpty(s.icon) && nonEmpty(s.desc) && nonEmpty(s.lesson), id + " icon/desc/lesson");
    assert.ok(s.lesson.length > 300, id + " lesson length");
    assert.ok(dollarsBalanced(s.lesson), id + " lesson $ balanced");
    assert.ok(Array.isArray(s.topics) && s.topics.length >= 3, id + " topics");
    for (const t of s.topics) assert.ok(nonEmpty(t) && t === t.toLowerCase(), `${id} topic "${t}" lowercase`);
    assert.equal(typeof s.mount, "function"); assert.equal(typeof s.quiz, "function");
    assert.ok(Array.isArray(s.challenges) && s.challenges.length >= 3 && s.challenges.length <= 6, id + " challenges 3-6");
    for (const c of s.challenges) { assert.ok(nonEmpty(c.text) && nonEmpty(c.hint), id + " challenge text/hint"); assert.equal(typeof c.check, "function"); assert.ok(dollarsBalanced(c.text) && dollarsBalanced(c.hint), id + " challenge $"); }
    assert.ok(!/\bIXL\b/i.test(s.lesson + s.desc + s.title), id + " no IXL names");
  }
});

function checkProblem(id, p, seed) {
  const where = `${id} seed ${seed}`;
  assert.ok(nonEmpty(p.q), where + " q");
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every(nonEmpty), where + " hints");
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every(nonEmpty), where + " steps");
  assert.ok(p.a && KINDS.has(p.a.kind), where + " answer kind " + (p.a && p.a.kind));
  assert.ok(p.data && typeof p.data === "object", where + " data");
  const parts = [p.q, ...p.hints, ...p.steps, ...(p.choices || [])];
  for (const t of parts) assert.ok(dollarsBalanced(t), where + " unbalanced $: " + t);
  const text = parts.join(" ") + JSON.stringify(p.a) + JSON.stringify(p.data);
  assert.ok(!/NaN|undefined|Infinity|\[object/.test(text), where + " bad text: " + text.slice(0, 200));
  if (p.a.kind === "choice" || p.a.kind === "multi" || p.a.kind === "order") {
    assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 8, where + " choices count");
    assert.equal(new Set(p.choices).size, p.choices.length, where + " duplicate choices: " + p.choices.join(" | "));
    assert.ok(p.choices.every(nonEmpty), where + " empty choice");
  }
  if (p.a.kind === "choice") {
    assert.ok(p.choices.length <= 6);
    assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, where + " index");
    assert.equal(p.choices.filter((c) => c === p.choices[p.a.index]).length, 1, where);
  }
  if (p.a.kind === "order") assert.deepEqual([...p.a.order].sort((a, b) => a - b), p.choices.map((_, i) => i), where + " order permutation");
  if (p.a.kind === "num") { assert.ok(Number.isFinite(p.a.value), where + " num value"); if (p.a.tol != null) assert.ok(p.a.tol >= 0); }
}

test("quiz(r) returns 3-5 valid problems for 60 seeds", () => {
  for (const id of IDS) for (let seed = 1; seed <= 60; seed++) {
    const ps = mods[id].default.quiz(makeRng(seed * 7 + 3));
    assert.ok(Array.isArray(ps) && ps.length >= 3 && ps.length <= 5, `${id} count ${ps && ps.length}`);
    for (const p of ps) checkProblem(id, p, seed);
  }
});

test("quiz is deterministic for a seed", () => {
  for (const id of IDS) assert.equal(JSON.stringify(mods[id].default.quiz(makeRng(99))), JSON.stringify(mods[id].default.quiz(makeRng(99))), id);
});

test("numeric quiz answers match an independent recomputation from data", () => {
  for (let seed = 1; seed <= 200; seed++) {
    for (const id of IDS) for (const p of mods[id].default.quiz(makeRng(seed))) {
      if (p.a.kind !== "num") continue;
      const d = p.data, tol = (p.a.tol ?? 1e-9) + 1e-9;
      let want = null;
      if (id === "seismic" && d.lag != null) want = d.lag * (d.vp * d.vs) / (d.vp - d.vs);
      else if (id === "seismic" && d.d != null) want = d.d / d.vs - d.d / d.vp;
      else if (id === "seismic" && d.hi != null) want = 10 ** (d.hi - d.lo);
      else if (id === "hubble" && d.d != null) want = d.H0 * d.d;
      else if (id === "hubble" && d.v != null && d.H0 != null) want = d.v / d.H0;
      else if (id === "hubble" && d.c != null) want = d.v / 299792.458;
      else if (id === "heart" && d.sv != null) want = (d.hr * d.sv) / 1000;
      else if (id === "heart" && d.coMl != null) want = d.coMl / d.hr;
      else if (id === "neuron" && d.d != null) want = Math.sqrt(2 * (d.d / 100) / d.g);
      else if (id === "neuron" && d.t != null) want = 0.5 * d.g * d.t * d.t * 100;
      assert.ok(want != null, `${id} num problem without a recompute rule: ${JSON.stringify(d)}`);
      near(p.a.value, want, tol, `${id} seed ${seed}`);
    }
  }
});

/* ------------------------------------------------------------------ seismic */
test("seismic: S–P distance formula, lag inverse and triangulation", () => {
  const M = mods.seismic.model;
  assert.equal(M.VP, 6); assert.equal(M.VS, 3.5);
  near(M.spFactor(), 8.4, 1e-12, "6·3.5/(6−3.5)");
  for (const lag of [1, 5, 12.5, 30, 47]) near(M.spDistance(lag), lag * 8.4, 1e-9);
  near(M.spDistance(10, 8, 4), 80, 1e-9, "other speeds: 10·32/4");
  for (const d of [10, 84, 250, 500]) {
    const lagByHand = d / 3.5 - d / 6;
    near(M.spLag(d), lagByHand, 1e-12); near(M.spDistance(M.spLag(d)), d, 1e-9, "round trip");
    near(M.arrivalS(d) - M.arrivalP(d), lagByHand, 1e-12); assert.ok(M.arrivalP(d) < M.arrivalS(d));
  }
  // triangulation recovers known epicentres from exact distances, and stays close with reading errors
  const rng = makeRng(5);
  for (let k = 0; k < 300; k++) {
    const e = M.makeQuake(rng);
    assert.ok(e.x >= 0 && e.x <= M.MAP_W && e.y >= 0 && e.y <= M.MAP_H);
    const exact = M.STATIONS.map((s) => ({ x: s.x, y: s.y, d: M.spDistance(M.spLag(Math.hypot(s.x - e.x, s.y - e.y))) }));
    const got = M.trilaterate(exact); near(got.x, e.x, 1e-6); near(got.y, e.y, 1e-6);
    const noisy = M.STATIONS.map((s) => ({ x: s.x, y: s.y, d: M.spDistance(Math.round(M.spLag(Math.hypot(s.x - e.x, s.y - e.y)) * 2) / 2) })); // readings to 0.5 s
    const g2 = M.trilaterate(noisy); assert.ok(Math.hypot(g2.x - e.x, g2.y - e.y) < 15, "half-second readings land within 15 km");
  }
  assert.equal(M.trilaterate([{ x: 0, y: 0, d: 1 }, { x: 1, y: 0, d: 1 }]), null, "two circles are not enough");
  near(M.amplitudeRatio(4, 6), 100, 1e-9); near(M.energyRatio(5, 6), 31.62, 0.01); near(M.energyRatio(4, 6), 1000, 1e-6);
  // the seismogram is quiet before the P wave and the S wave is the big one
  const d = 168, tp = d / 6, ts = d / 3.5;
  let pre = 0, pMax = 0, sMax = 0;
  for (let t = 0; t < tp - 0.05; t += 0.05) pre = Math.max(pre, Math.abs(M.trace(t, d, 5)));
  for (let t = tp; t < ts - 0.05; t += 0.05) pMax = Math.max(pMax, Math.abs(M.trace(t, d, 5)));
  for (let t = ts; t < ts + 15; t += 0.05) sMax = Math.max(sMax, Math.abs(M.trace(t, d, 5)));
  assert.ok(pre < 0.05 && pMax > pre * 3 && sMax > pMax * 1.5, `${pre} ${pMax} ${sMax}`);
});

/* ------------------------------------------------------------------ erosion */
test("erosion: speeds, grain behaviour, deposition order and meanders", () => {
  const M = mods.erosion.model;
  near(M.velocity(4, 8), 12 * 2 * 2, 1e-9);
  assert.ok(M.velocity(6, 5) > M.velocity(3, 5) && M.velocity(3, 8) > M.velocity(3, 2), "steeper / fuller = faster");
  let prev = -1; for (const v of [0, 5, 10, 20, 40, 80]) { const c = M.capacity(v); assert.ok(c > prev, "capacity rises with speed"); prev = c; }
  near(M.capacity(40) / M.capacity(20), 8, 1e-9, "doubling speed: 2³");
  assert.deepEqual(M.depositionOrder(), ["gravel", "sand", "silt", "clay"]);
  assert.equal(M.firstDeposited(100, 50), "gravel"); assert.equal(M.firstDeposited(60, 5), "sand"); assert.equal(M.firstDeposited(5, 1), "silt"); assert.equal(M.firstDeposited(1, 0.1), "clay");
  assert.equal(M.firstDeposited(50, 40), null, "nothing drops while still fast enough");
  // Hjulström-style surprise: sand is picked up at a lower speed than either clay or gravel
  const erodeAt = (id) => M.SIZES.find((s) => s.id === id).erode;
  assert.ok(erodeAt("sand") < erodeAt("silt") && erodeAt("sand") < erodeAt("clay") && erodeAt("sand") < erodeAt("gravel"));
  for (const s of M.SIZES) { assert.equal(M.grainState(s.id, s.erode), "eroded"); assert.equal(M.grainState(s.id, s.settle - 0.01), "deposited"); assert.equal(M.grainState(s.id, (s.erode + s.settle) / 2), "carried"); }
  // outer bends are faster than inner bends for every grain
  for (const v of [10, 20, 33, 60, 80]) { const ps = M.placeStates(v); const rank = { deposited: 0, carried: 1, eroded: 2 }; for (const s of M.SIZES) assert.ok(rank[ps.outer[s.id]] >= rank[ps.inner[s.id]]); }
  // an arc migrates outward (away from its centre of curvature): outer bank erosion
  const arc = []; for (let a = 0; a <= Math.PI; a += 0.05) arc.push([50 + 20 * Math.cos(a), 30 + 20 * Math.sin(a)]);
  const moved = M.migrateStep(M.resample(arc), 1, 0);
  const mid = moved[Math.floor(moved.length / 2)]; assert.ok(Math.hypot(mid[0] - 50, mid[1] - 30) > 20 + 1e-3, "apex moves outward");
  // a gently wiggly river becomes more sinuous, cuts off oxbows, stays finite and keeps its ends fixed
  let pts = M.startRiver(1); const s0 = M.sinuosity(pts), a0 = pts[0], z0 = pts[pts.length - 1]; let cuts = 0;
  for (let i = 0; i < 900; i++) { pts = M.migrateStep(pts, M.bankRate(M.velocity(3, 4), "sand")); const c = M.findCutoff(pts); if (c) { const r = M.applyCutoff(pts, c); assert.ok(r.oxbow.length > 5); pts = r.pts; cuts++; } }
  assert.ok(M.sinuosity(pts) > s0 + 0.3, `sinuosity grew ${s0} → ${M.sinuosity(pts)}`); assert.ok(cuts >= 1, "at least one oxbow");
  for (const p of pts) assert.ok(Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[1] <= M.SEA + 1e-9);
  assert.deepEqual(pts[0], a0); assert.deepEqual(pts[pts.length - 1], z0);
  assert.ok(M.deltaSupply(80, "sand") > M.deltaSupply(20, "sand"), "faster rivers build deltas faster");
  assert.equal(JSON.stringify(M.startRiver(3)), JSON.stringify(M.startRiver(3)), "seeded start");
});

/* ------------------------------------------------------------------ hubble */
test("hubble: slope recovered from generated data, redshift, age and unit conversion", () => {
  const M = mods.hubble.model;
  near(M.mpcToKm(1), 3.0857e19, 1e15); near(M.kmToMpc(M.mpcToKm(42)), 42, 1e-9);
  near(M.recession(100), 7000, 1e-9); near(M.distanceFor(7000), 100, 1e-9);
  near(M.redshift(29979.2458), 0.1, 1e-9); near(M.velocityFromZ(0.02), 5995.85, 0.01);
  // age ≈ 1/H0, computed by hand: (3.0857e19 km / 70 km/s) / 3.15576e7 s per year
  const ageByHand = 3.0857e19 / 70 / 3.15576e7;
  near(M.hubbleTimeYears(70), ageByHand, 1e3); near(M.hubbleTimeYears(70) / 1e9, 13.97, 0.05, "≈ 14 billion years");
  assert.ok(M.hubbleTimeYears(50) > M.hubbleTimeYears(80), "slower expansion = older");
  // the lab's two-snapshot measurement recovers H0 exactly for every galaxy
  for (const H0 of [55, 70, 84]) for (const dt of [500, 1000, 2000]) {
    const rng = makeRng(H0 + dt), gals = M.makeGalaxies(rng, 20);
    const pts = gals.map((g) => { const d1 = Math.hypot(g.x, g.y), d2 = M.distanceAt(d1, H0, dt); return [d1, M.measuredSpeed(d1, d2, dt)]; });
    for (const [d, v] of pts) near(v / d, H0, 1e-6);
    near(M.fitSlope(pts), H0, 1e-6);
  }
  // with scatter, a least-squares slope through many points is still close
  const rng = makeRng(11), noisy = []; for (let i = 0; i < 40; i++) { const d = 20 + rng() * 400; noisy.push([d, 70 * d + (rng() - 0.5) * 800]); }
  near(M.fitSlope(noisy), 70, 2);
  near(M.fitSlope([[100, 7000], [200, 14000]]), 70, 1e-9);
  near(M.scaleAt(70, 0), 1, 1e-12);
});

/* ------------------------------------------------------------------ heart */
test("heart: path order, oxygen, valves and cardiac output", () => {
  const M = mods.heart.model;
  assert.deepEqual(M.pathOrder(), ["body", "venacava", "ra", "tricuspid", "rv", "pulmvalve", "pulmartery", "lungs", "pulmveins", "la", "mitral", "lv", "aorticvalve", "aorta"]);
  assert.equal(M.nextPlace("aorta"), "body"); assert.equal(M.nextPlace("rv"), "pulmvalve"); assert.equal(M.nextPlace("lungs"), "pulmveins");
  for (const id of ["venacava", "ra", "rv", "pulmartery"]) assert.equal(M.oxygenated(id), false, id);
  for (const id of ["pulmveins", "la", "lv", "aorta"]) assert.equal(M.oxygenated(id), true, id);
  assert.equal(M.side("rv"), "right"); assert.equal(M.side("lv"), "left"); assert.equal(M.side("lungs"), "outside");
  assert.equal(M.cardiacOutput(70, 70), 4900); near(M.cardiacOutputL(72, 70), 5.04, 1e-12); near(M.cardiacOutputL(180, 110), 19.8, 1e-12);
  near(M.strokeVolumeFor(5, 50), 100, 1e-12); near(M.circulationTime(70, 70), 5 / 4.9 * 60, 1e-9);
  for (let ph = 0; ph < 1; ph += 0.01) {
    assert.ok(!(M.valveOpen("tricuspid", ph) && M.valveOpen("pulmvalve", ph)), "right side never fully open");
    assert.ok(!(M.valveOpen("mitral", ph) && M.valveOpen("aorticvalve", ph)), "left side never fully open");
    assert.equal(M.valveOpen("tricuspid", ph), M.valveOpen("mitral", ph)); assert.equal(M.valveOpen("pulmvalve", ph), M.valveOpen("aorticvalve", ph));
  }
  near(M.beatPhase(60 / 75, 75), 0, 1e-9, "one full beat"); assert.equal(M.phaseName(0.3), "ventricular systole");
});

/* ------------------------------------------------------------------ neuron */
test("neuron: all-or-none, refractory period, summation and reaction time", () => {
  const M = mods.neuron.model;
  assert.equal(M.REST, -70); assert.equal(M.THRESH, -55); assert.ok(M.PEAK >= 30 && M.PEAK <= 40);
  for (let s = 0; s < 15; s++) { assert.equal(M.fires(s), false); assert.equal(M.peakOf(s), -70 + s); }
  for (const s of [15, 20, 30, 40]) { assert.equal(M.fires(s), true); assert.equal(M.peakOf(s), M.PEAK, "spike height independent of stimulus"); }
  // simulated traces: sub-threshold never crosses threshold; any spike peaks at PEAK
  const peak = (stims) => { let m = -999; for (let t = 0; t <= 12; t += 0.01) m = Math.max(m, M.membrane(t, stims)); return m; };
  assert.ok(peak([{ t: 1, mv: 10 }]) < M.THRESH); near(peak([{ t: 1, mv: 16 }]), M.PEAK, 0.01); near(peak([{ t: 1, mv: 40 }]), M.PEAK, 0.01);
  let minV = 0; for (let t = 1; t <= 8; t += 0.01) minV = Math.min(minV, M.membrane(t, [{ t: 1, mv: 20 }])); assert.ok(minV < M.REST - 5, "hyperpolarisation");
  near(M.membrane(11.9, [{ t: 1, mv: 20 }]), M.REST, 0.05, "back to resting");
  assert.equal(M.phaseAt(1.4, [{ t: 1, mv: 20 }]), "depolarisation"); assert.equal(M.phaseAt(2.3, [{ t: 1, mv: 20 }]), "repolarisation"); assert.equal(M.phaseAt(4, [{ t: 1, mv: 20 }]), "hyperpolarisation");
  // refractory: a second strong stimulus is blocked inside the absolute period, works after recovery
  assert.equal(M.thresholdAfter(1), Infinity); assert.equal(M.thresholdAfter(6), M.THRESH); assert.ok(M.thresholdAfter(3) > M.THRESH);
  let r = M.simulate([{ t: 1, mv: 20 }, { t: 2, mv: 40 }]); assert.equal(r.spikes.length, 1); assert.ok(r.stims[1].blocked);
  r = M.simulate([{ t: 1, mv: 20 }, { t: 4, mv: 16 }]); assert.equal(r.spikes.length, 1, "relative refractory needs more");
  r = M.simulate([{ t: 1, mv: 20 }, { t: 4, mv: 40 }]); assert.equal(r.spikes.length, 2, "big push in relative refractory");
  r = M.simulate([{ t: 1, mv: 20 }, { t: 7, mv: 16 }]); assert.equal(r.spikes.length, 2, "recovered");
  // temporal summation: two weak stimuli close together fire; far apart they do not
  r = M.simulate([{ t: 1, mv: 10 }, { t: 1.5, mv: 10 }]); assert.equal(r.spikes.length, 1); assert.ok(r.stims[1].summed);
  r = M.simulate([{ t: 1, mv: 10 }, { t: 8, mv: 10 }]); assert.equal(r.spikes.length, 0);
  // reaction time from d = ½gt², computed by hand
  near(M.reactionTime(15), Math.sqrt(0.3 / 9.81), 1e-12); near(M.reactionTime(15), 0.1749, 0.0005);
  near(M.dropDistance(0.2), 0.5 * 9.81 * 0.04 * 100, 1e-9);
  for (const d of [2, 10, 25, 40]) near(M.dropDistance(M.reactionTime(d)), d, 1e-9, "round trip");
  assert.deepEqual(M.reflexOrder(), ["receptor", "sensory", "relay", "motor", "effector"]);
  near(M.reflexTime(1.6, 80), 0.02 + 0.001, 1e-12);
});

/* ------------------------------------------------------------------ winds */
test("winds: breezes, gradient wind, Coriolis direction and wind bands", () => {
  const M = mods.winds.model;
  assert.equal(M.breezeAt(14), "sea breeze"); assert.equal(M.breezeAt(2), "land breeze"); assert.equal(M.breezeAt(9), "calm");
  assert.equal(M.lowPressureOver(14), "land"); assert.equal(M.lowPressureOver(3), "sea");
  assert.equal(M.breezeFromTemps(30, 20), "sea breeze"); assert.equal(M.breezeFromTemps(10, 16), "land breeze"); assert.equal(M.breezeFromTemps(18, 18.4), "calm");
  let swing = 0; for (let h = 0; h < 24; h += 0.5) swing = Math.max(swing, Math.abs(M.landTemp(h) - 18) - Math.abs(M.seaTemp(h) - 18)); assert.ok(swing > 5, "land swings more than sea");
  assert.ok(M.windSpeed(20, 400) > M.windSpeed(10, 400), "bigger difference = stronger"); assert.ok(M.windSpeed(10, 300) > M.windSpeed(10, 900), "tighter isobars = stronger");
  near(M.windSpeed(20, 400) / M.windSpeed(10, 800), 4, 1e-9); near(M.isobarSpacing(16, 800), 200, 1e-9);
  assert.equal(M.coriolisSide(45), "right"); assert.equal(M.coriolisSide(-30), "left"); assert.equal(M.coriolisSide(0), "none");
  near(M.coriolisParam(90), 2 * 7.2921e-5, 1e-12); near(M.coriolisParam(-30), -7.2921e-5, 1e-12); near(M.coriolisParam(0), 0, 1e-15);
  // a northward wind turns east (right) in the north and west (left) in the south; speed is kept
  const n = M.deflectVector([0, 1], 45), s = M.deflectVector([0, 1], -45), e = M.deflectVector([1, 0], 50);
  assert.ok(n[0] > 0 && s[0] < 0, "north wind deflection by hemisphere"); assert.ok(e[1] < 0, "eastward wind turns south (right) in the north");
  near(Math.hypot(...n), 1, 1e-12); assert.deepEqual(M.deflectVector([0, 1], 0), [0, 1]);
  const bands = [[5, "trade winds"], [-20, "trade winds"], [29.9, "trade winds"], [30, "westerlies"], [-45, "westerlies"], [59, "westerlies"], [60, "polar easterlies"], [-80, "polar easterlies"]];
  for (const [lat, b] of bands) assert.equal(M.windBand(lat), b, "band at " + lat);
  assert.equal(M.cellAt(10), "Hadley"); assert.equal(M.cellAt(-40), "Ferrel"); assert.equal(M.cellAt(75), "Polar");
  assert.equal(M.windFrom(15), "northeast"); assert.equal(M.windFrom(-15), "southeast"); assert.equal(M.windFrom(45), "southwest"); assert.equal(M.windFrom(-45), "northwest"); assert.equal(M.windFrom(70), "northeast");
  // spin turns the north–south flow to the right (north) / left (south): trades from N become from NE, etc.
  assert.equal(M.windFromNoSpin(15), "north"); assert.equal(M.windFromNoSpin(-15), "south"); assert.equal(M.windFromNoSpin(45), "south");
  assert.match(M.pressureBelt(1), /equatorial low/); assert.match(M.pressureBelt(-31), /subtropical high/); assert.match(M.pressureBelt(58), /subpolar low/); assert.equal(M.pressureBelt(45), null);
});

/* ------------------------------------------------------------------ challenges */
test("challenges are not already complete in a typical starting state", () => {
  const start = {
    seismic: { t: 0, recorded: false, readings: [0, 0, 0], readErr: 99, circleCount: 0, guess: null, guessErr: null, revealed: false, mag: 4.5 },
    erosion: (() => { const M = mods.erosion.model, v = M.velocity(3, 4); return { slope: 3, flow: 4, size: "sand", v, capacity: M.capacity(v), sinuosity: 1.08, cutoffs: 0, deltaArea: 0, years: 0, places: M.placeStates(v) }; })(),
    hubble: { phase: "start", measured: 0, chosen: 0, estimate: null, trueH: 70, error: null, age: null, maxZ: 0, scatter: false, homeChanged: false },
    heart: { hr: 70, sv: 70, co: 4.9, exercise: false, place: "body", oxygenated: false, cellSteps: 0, pathBuilt: 0, path: [] },
    neuron: { mode: "reflex", reflexStep: -1, reflexDone: false, apRuns: 0, lastStim: null, fired: false, peak: null, secondBlocked: false, summed: false, attempts: 0, best: null, convD: 15 },
    winds: { mode: "breeze", hour: 9, breeze: "calm", dp: 12, dist: 800, wind: mods.winds.model.windSpeed(12, 800), coriolis: false, hemi: "N", deflect: "none", lat: 45, band: "westerlies" },
  };
  for (const id of IDS) for (const c of mods[id].default.challenges) assert.equal(!!c.check(start[id]), false, `${id}: "${c.text}" already done`);
  // and each can be completed by some reachable state
  const done = {
    seismic: [{ recorded: true }, { recorded: true, readErr: 0.5 }, { circleCount: 3, readErr: 1 }, { guessErr: 9 }, { mag: 6 }],
    erosion: [{ sinuosity: 1.6 }, { cutoffs: 1 }, { places: mods.erosion.model.placeStates(mods.erosion.model.velocity(1, 2)) }, { places: mods.erosion.model.placeStates(mods.erosion.model.velocity(10, 10)) }, { deltaArea: 70 }],
    hubble: [{ measured: 5 }, { measured: 3, error: 0.01 }, { maxZ: 0.03 }, { homeChanged: true, measured: 3 }, { scatter: true, measured: 8, error: 0.05 }],
    heart: [{ cellSteps: 14 }, { place: "lungs", cellSteps: 7 }, { pathBuilt: 14 }, { co: 15.75 }, { hr: 55, co: 55 * 91 / 1000 }],
    neuron: [{ reflexDone: true }, { apRuns: 1, lastStim: 10, fired: false }, { fired: true }, { secondBlocked: true }, { summed: true }, { attempts: 3 }],
    winds: [{ mode: "breeze", breeze: "sea breeze" }, { mode: "breeze", breeze: "land breeze" }, { mode: "pressure", wind: 90 }, { mode: "pressure", coriolis: true, hemi: "S" }, { mode: "global", lat: -45 }, { mode: "global", lat: 12 }],
  };
  for (const id of IDS) mods[id].default.challenges.forEach((c, i) => assert.equal(!!c.check({ ...start[id], ...done[id][i] }), true, `${id} challenge ${i} reachable`));
});
