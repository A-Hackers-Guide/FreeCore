// Tests for the earth & space simulations (sims/*.js): module shape, quiz validity, and the pure
// science models each sim exports. Run from the app folder:
//   node --test "tests/sims-earth-space.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const IDS = ["solar-system", "moon-phases", "seasons", "tectonics", "rock-cycle", "water-cycle", "weather", "greenhouse", "stars", "layers", "fossils"];
const mods = {};
for (const id of IDS) mods[id] = await import(`../sims/${id}.js`);

const GRADE_IDS = new Set(GRADES.map((g) => g.id));
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""} expected ${b} ± ${tol}, got ${a}`);
const nonEmpty = (s) => typeof s === "string" && s.trim().length > 0;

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
    assert.ok(["earth", "space", "environment"].includes(s.category), id + " category");
    assert.ok(Array.isArray(s.grades) && s.grades.length > 0, id + " grades");
    for (const g of s.grades) assert.ok(GRADE_IDS.has(g), `${id} grade ${g}`);
    assert.ok(nonEmpty(s.icon) && nonEmpty(s.desc) && nonEmpty(s.lesson), id + " icon/desc/lesson");
    assert.equal(typeof s.mount, "function"); assert.equal(typeof s.quiz, "function");
    assert.ok(Array.isArray(s.challenges) && s.challenges.length >= 3 && s.challenges.length <= 6, id + " challenges 3-6");
    for (const c of s.challenges) { assert.ok(nonEmpty(c.text) && nonEmpty(c.hint), id + " challenge text/hint"); assert.equal(typeof c.check, "function"); }
  }
});

function checkProblem(id, p, seed) {
  const where = `${id} seed ${seed}`;
  assert.ok(nonEmpty(p.q), where + " q");
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every(nonEmpty), where + " hints");
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every(nonEmpty), where + " steps");
  assert.ok(p.a && KINDS.has(p.a.kind), where + " answer kind " + (p.a && p.a.kind));
  assert.ok(p.data && typeof p.data === "object", where + " data");
  const text = [p.q, ...p.hints, ...p.steps, ...(p.choices || [])].join(" ");
  assert.ok(!/NaN|undefined|Infinity|\[object/.test(text), where + " bad text: " + text.slice(0, 200));
  if (p.a.kind === "choice" || p.a.kind === "multi" || p.a.kind === "order") {
    assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 8, where + " choices count");
    assert.equal(new Set(p.choices).size, p.choices.length, where + " duplicate choices: " + p.choices.join(" | "));
    assert.ok(p.choices.every(nonEmpty), where + " empty choice");
  }
  if (p.a.kind === "choice") {
    assert.ok(p.choices.length <= 6);
    assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, where + " index");
    // the correct choice appears exactly once
    assert.equal(p.choices.filter((c) => c === p.choices[p.a.index]).length, 1, where);
  }
  if (p.a.kind === "order") assert.deepEqual([...p.a.order].sort((a, b) => a - b), p.choices.map((_, i) => i), where + " order permutation");
  if (p.a.kind === "num") { assert.ok(Number.isFinite(p.a.value), where + " num value"); if (p.a.tol != null) assert.ok(p.a.tol >= 0); }
}

test("quiz(r) returns 3-5 valid problems for 50 seeds", () => {
  for (const id of IDS) for (let seed = 1; seed <= 50; seed++) {
    const ps = mods[id].default.quiz(makeRng(seed * 7 + 3));
    assert.ok(Array.isArray(ps) && ps.length >= 3 && ps.length <= 5, `${id} count ${ps && ps.length}`);
    for (const p of ps) checkProblem(id, p, seed);
  }
});

test("quiz is deterministic for a seed", () => {
  for (const id of IDS) assert.equal(JSON.stringify(mods[id].default.quiz(makeRng(99))), JSON.stringify(mods[id].default.quiz(makeRng(99))), id);
});

/* ------------------------------------------------------------------ solar system */
test("solar system: Kepler's third law", () => {
  const M = mods["solar-system"].model;
  near(M.keplerPeriod(1), 1, 1e-12); near(M.keplerPeriod(4), 8, 1e-12); near(M.keplerPeriod(9), 27, 1e-12);
  near(M.distanceForPeriod(8), 4, 1e-9);
  near(M.periodRatio(1, 4), 8, 1e-12); near(M.periodRatio(2, 8), 8, 1e-12);
  for (const p of M.PLANETS) near(p.period / M.keplerPeriod(p.a), 1, 0.01, p.name);          // real data obeys P² = a³
  near(M.orbitalSpeed(1), 29.8, 0.3, "Earth orbital speed");
  const order = M.PLANETS.map((p) => p.a); assert.deepEqual(order, [...order].sort((a, b) => a - b));
  // one Earth year returns Earth to its starting angle
  const e = M.byName("Earth"); near((M.angleAt(e, 365.25) - M.angleAt(e, 0)) / (2 * Math.PI), 1, 1e-9);
});

/* ------------------------------------------------------------------ moon phases */
test("moon phases: names at the right angles and illuminated fraction", () => {
  const M = mods["moon-phases"].model;
  const want = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
  want.forEach((n, i) => { assert.equal(M.phaseName(i * 45), n); assert.equal(M.phaseName(i * 45 + 20), n); assert.equal(M.phaseName(i * 45 - 20 + 360), n); });
  assert.equal(M.phaseName(-10), "New moon"); assert.equal(M.phaseName(725), "New moon");
  near(M.illuminated(0), 0, 1e-12); near(M.illuminated(90), 0.5, 1e-12); near(M.illuminated(180), 1, 1e-12); near(M.illuminated(270), 0.5, 1e-12);
  near(M.illuminated(60), 0.25, 1e-12);
  for (let d = 0; d < 360; d += 7) near(M.illuminated(d), M.illuminated(360 - d), 1e-12, "symmetric");
  assert.ok(M.waxing(45) && !M.waxing(225));
  near(M.dayForAngle(180), M.SYNODIC / 2, 1e-9); near(M.angleForDay(M.SYNODIC), 0, 1e-9);
  assert.equal(M.tideType(0), "spring"); assert.equal(M.tideType(180), "spring"); assert.equal(M.tideType(90), "neap"); assert.equal(M.tideType(270), "neap");
  assert.equal(M.eclipse(0, true), "solar"); assert.equal(M.eclipse(180, true), "lunar"); assert.equal(M.eclipse(0, false), "none"); assert.equal(M.eclipse(90, true), "none");
  near(M.riseHour(180), 18, 1e-9); near(M.riseHour(0), 6, 1e-9);
});

/* ------------------------------------------------------------------ seasons */
test("seasons: daylight hours and noon Sun", () => {
  const M = mods.seasons.model;
  for (let N = 1; N <= 365; N += 5) near(M.daylightOn(0, N), 12, 1e-9, "equator day " + N);
  assert.ok(M.daylightOn(66.6, 172) >= 23.9, "Arctic Circle at June solstice ≈ 24 h");
  assert.ok(M.daylightOn(66.6, 355) <= 0.1, "Arctic Circle at December solstice ≈ 0 h");
  near(M.daylightOn(-66.6, 355), 24, 0.1, "Antarctic Circle in December");
  for (const lat of [10, 23.4, 45, 60, 66, 80]) for (let N = 1; N <= 365; N += 9) {
    near(M.daylightOn(lat, N) + M.daylightOn(-lat, N), 24, 1e-9, `hemispheres ${lat} day ${N}`);
  }
  for (const N of [80, 266]) near(M.daylightOn(45, N), 12, 0.1, "equinox at 45°");
  // most daylight at 45°N on the June solstice
  let best = 1; for (let N = 1; N <= 365; N++) if (M.daylightOn(45, N) > M.daylightOn(45, best)) best = N;
  assert.ok(Math.abs(best - 172) <= 2, "longest day " + best);
  near(M.daylightOn(45, 172), 15.4, 0.2);
  near(M.noonAltitude(40, 0), 50, 1e-12); near(M.noonAltitude(23.44, 23.44), 90, 1e-12); near(M.noonAltitude(50, 23.44), 63.44, 1e-9);
  for (let N = 1; N <= 365; N += 3) assert.ok(Math.abs(M.declination(N)) <= 23.44 + 1e-9);
  for (let N = 1; N <= 365; N += 3) near(M.daylightOn(50, N, 0), 12, 1e-9, "no tilt, no seasons");
  assert.equal(M.season(45, 200), "summer"); assert.equal(M.season(-45, 200), "winter");
  assert.equal(M.dateLabel(1), "Jan 1"); assert.equal(M.dateLabel(172), "Jun 21"); assert.equal(M.dateLabel(365), "Dec 31");
});

/* ------------------------------------------------------------------ tectonics */
test("tectonics: magnitude ratios and boundary results", () => {
  const M = mods.tectonics.model;
  near(M.amplitudeRatio(5, 6), 10, 1e-9); near(M.amplitudeRatio(4, 7), 1000, 1e-6);
  near(M.energyRatio(5, 6), 31.62, 0.01); near(M.energyRatio(5, 7), 1000, 1e-6); near(M.energyRatio(3, 7), 1e6, 1e-3);
  near(M.energyRatioApprox32(5, 6) / M.energyRatio(5, 6), 1, 0.02); near(M.energyRatioApprox32(5, 7) / M.energyRatio(5, 7), 1, 0.03);
  near(M.energyRatio(7, 5), 1 / 1000, 1e-9);
  let r = M.result("convergent", "oceanic", "continental"); assert.ok(r.trench && r.volcanoes && r.mountains); assert.equal(r.subducts, "A");
  r = M.result("convergent", "continental", "oceanic"); assert.equal(r.subducts, "B");
  r = M.result("convergent", "oceanic", "oceanic"); assert.ok(r.trench && r.islandArc && r.volcanoes);
  r = M.result("convergent", "continental", "continental"); assert.ok(r.mountains && !r.volcanoes && !r.trench && r.subducts === null);
  r = M.result("divergent", "continental", "continental"); assert.ok(r.rift && r.newCrust && !r.trench);
  r = M.result("divergent", "oceanic", "oceanic"); assert.ok(r.ridge && r.newCrust);
  for (const a of M.TYPES) for (const b of M.TYPES) { r = M.result("transform", a, b); assert.ok(!r.volcanoes && !r.newCrust && !r.crustDestroyed && !r.trench); }
  for (const bd of M.BOUNDARIES) for (const a of M.TYPES) for (const b of M.TYPES) { r = M.result(bd, a, b); assert.ok(r.name && r.text && r.example); }
});

/* ------------------------------------------------------------------ rock cycle */
test("rock cycle: transition graph is consistent", () => {
  const M = mods["rock-cycle"].model;
  for (const [from, outs] of Object.entries(M.TRANSITIONS)) {
    assert.ok(M.TYPES.includes(from));
    for (const [proc, to] of Object.entries(outs)) { assert.ok(M.PROCESSES[proc], proc); assert.ok(M.TYPES.includes(to), to); }
  }
  for (const a of M.TYPES) { const reach = M.reachable(a); for (const b of M.TYPES) assert.ok(reach.has(b), `${b} reachable from ${a}`); }
  // apply() follows the graph and always names a real rock
  const starts = [{ type: "magma", name: "Magma", mafic: false }, { type: "sediment", name: "Sediment", grain: "mud" }, ...Object.entries(M.ROCKS).map(([name, v]) => ({ type: v.type, name }))];
  for (const rock of starts) for (const proc of Object.keys(M.PROCESSES)) {
    const res = M.apply(rock, proc), allowed = M.TRANSITIONS[rock.type][proc];
    assert.equal(res.ok, !!allowed, `${rock.name} + ${proc}`);
    if (res.ok) { assert.equal(res.rock.type, allowed); if (res.rock.type !== "magma" && res.rock.type !== "sediment") assert.equal(M.typeOf(res.rock.name), res.rock.type, res.rock.name); }
    else assert.ok(res.why.length > 10);
  }
  assert.equal(M.apply({ type: "sedimentary", name: "Limestone" }, "heat").rock.name, "Marble");
  assert.equal(M.apply({ type: "sedimentary", name: "Shale" }, "heat").rock.name, "Slate");
  assert.equal(M.apply({ type: "sedimentary", name: "Sandstone" }, "heat").rock.name, "Quartzite");
  assert.equal(M.apply({ type: "magma", name: "Magma", mafic: true }, "coolFast").rock.name, "Basalt");
  assert.equal(M.apply({ type: "magma", name: "Magma", mafic: false }, "coolSlow").rock.name, "Granite");
  assert.equal(M.apply({ type: "sediment", name: "Sediment", grain: "shells" }, "compact").rock.name, "Limestone");
});

/* ------------------------------------------------------------------ water cycle */
test("water cycle: box model conserves water and responds to temperature", () => {
  const M = mods["water-cycle"].model;
  for (const p of [{ temp: 20, sun: 60, plants: 50, perm: 60 }, { temp: -8, sun: 80, plants: 0, perm: 0 }, { temp: 40, sun: 100, plants: 100, perm: 100 }, { temp: 10, sun: 0, plants: 50, perm: 50 }]) {
    let s = { ...M.START }; const t0 = M.total(s);
    for (let i = 0; i < 600; i++) { s = M.step(s, p, 1); for (const v of Object.values(s)) assert.ok(Number.isFinite(v) && v >= -1e-9); }
    near(M.total(s), t0, 1e-6, "total water");
  }
  const base = { sun: 60, plants: 50, perm: 60 };
  let prev = -1; for (const temp of [-10, 0, 10, 20, 30, 40]) { const e = M.rates(M.START, { ...base, temp }).evap; assert.ok(e > prev, "evaporation grows with T"); prev = e; }
  assert.ok(M.rates(M.START, { ...base, temp: 0 }).snowing && !M.rates(M.START, { ...base, temp: 10 }).snowing);
  const lowPerm = M.rates(M.START, { ...base, temp: 20, perm: 5 }), hiPerm = M.rates(M.START, { ...base, temp: 20, perm: 95 });
  assert.ok(lowPerm.runoff > lowPerm.infil && hiPerm.infil > hiPerm.runoff);
  near(M.es(20), 2.338, 0.01, "saturation vapour pressure at 20 °C");
  const rnd = makeRng(1); let place = "ocean"; const seen = new Set([place]);
  for (let i = 0; i < 60; i++) { const n = M.dropNext(place, M.START, { temp: 20, sun: 60, plants: 50, perm: 60 }, rnd); if (n) { assert.ok(M.PLACES[n.to]); place = n.to; seen.add(place); } }
  assert.ok(seen.size >= 4, "a drop visits several places");
});

/* ------------------------------------------------------------------ weather */
test("weather: humidity, pressure codes and wind barbs", () => {
  const M = mods.weather.model;
  near(M.rh(20, 20), 100, 1e-9); near(M.rh(25, 25), 100, 1e-9);
  near(M.rh(20, 10), 52.5, 1.5); near(M.rh(30, 20), 55, 2);
  let prev = 101; for (const td of [20, 15, 10, 5, 0, -10]) { const v = M.rh(20, td); assert.ok(v < prev); prev = v; }
  assert.equal(M.pressureCode(1013.2), "132"); assert.equal(M.pressureCode(998.7), "987"); assert.equal(M.pressureCode(1000.4), "004");
  for (const p of [985.3, 999.9, 1000.0, 1013.2, 1024.5, 1039.9]) near(M.decodePressure(M.pressureCode(p)), p, 1e-9, "round trip " + p);
  assert.deepEqual(M.barbs(25), { pennants: 0, full: 2, half: 1, speed: 25 }); assert.deepEqual(M.barbs(65), { pennants: 1, full: 1, half: 1, speed: 65 });
  const c1 = M.townWeather("cold", 200), c2 = M.townWeather("cold", -300); assert.ok(c2.temp < c1.temp && c2.pressure > c1.pressure);
  const w1 = M.townWeather("warm", 500), w2 = M.townWeather("warm", -200); assert.ok(w2.temp > w1.temp);
});

/* ------------------------------------------------------------------ greenhouse */
test("greenhouse: energy-balance equilibrium", () => {
  const M = mods.greenhouse.model;
  near(M.equilibrium({ co2: 280 }), 288, 0.01, "calibrated pre-industrial");
  let prev = 0; for (const co2 of [150, 200, 280, 400, 560, 800, 1200]) { const T = M.equilibrium({ co2 }); assert.ok(T > prev, "rises with CO2"); assert.ok(Number.isFinite(T)); prev = T; }
  const dT = M.equilibrium({ co2: 560 }) - M.equilibrium({ co2: 280 }); assert.ok(dT > 2 && dT < 4.5, "doubling ≈ 3 K, got " + dT);
  const dT0 = M.equilibrium({ co2: 560, feedback: false }) - M.equilibrium({ co2: 280, feedback: false }); assert.ok(dT0 > 0.8 && dT0 < dT, "no-feedback warming smaller");
  prev = Infinity; for (const a of [0, 0.1, 0.3, 0.5, 0.7, 0.9]) { const T = M.tempFor(a, 0.6); assert.ok(T < prev, "falls with albedo"); prev = T; }
  prev = Infinity; for (const ice of [0, 0.2, 0.4, 0.6]) { const T = M.equilibrium({ ice }); assert.ok(T < prev, "falls with ice"); prev = T; }
  for (const co2 of [1, 150, 5000, 1e6]) for (const clouds of [0, 1]) for (const ice of [0, 1]) { const T = M.equilibrium({ co2, clouds, ice }); assert.ok(Number.isFinite(T) && T > 100 && T < 500, `finite ${co2} ${clouds} ${ice}: ${T}`); }
  near(M.toC(M.tempFor(0.3, 1)), -18.5, 1, "no greenhouse effect ≈ −18 °C");
  near(M.forcing(560), 3.71, 0.02);
  // time stepping approaches equilibrium from either side and balances energy
  const p = { co2: 560, clouds: 0.67, ice: 0.1, feedback: true }, Teq = M.equilibrium(p);
  for (const T0 of [250, 288, 320]) { const T = M.step(T0, p, 200); near(T, Teq, 0.05); }
  const alb = M.albedo(p.clouds, p.ice), eps = M.emissivity(p.co2, p.clouds, p.feedback); near(M.energyIn(alb), M.energyOut(Teq, eps), 1e-6);
});

/* ------------------------------------------------------------------ stars */
test("stars: lifetimes, fates and HR regions", () => {
  const M = mods.stars.model;
  near(M.lifetime(1), 10, 1e-9); near(M.temp(1), 5772, 1); near(M.lum(1), 1, 1e-12);
  let prev = Infinity; for (let lm = -1; lm <= 1.6; lm += 0.1) { const t = M.lifetime(10 ** lm); assert.ok(t < prev, "lifetime falls with mass"); prev = t; }
  prev = 0; for (let lm = -1; lm <= 1.6; lm += 0.1) { const T = M.temp(10 ** lm); assert.ok(T > prev, "hotter with mass"); prev = T; }
  assert.equal(M.fate(1), "white dwarf"); assert.equal(M.fate(12), "neutron star"); assert.equal(M.fate(40), "black hole"); assert.match(M.fate(0.2), /white dwarf/);
  assert.equal(M.spectral(5772), "G"); assert.equal(M.spectral(35000), "O"); assert.equal(M.spectral(3000), "M");
  const want = { "The Sun": "main sequence", "Sirius A": "main sequence", "Proxima Centauri": "main sequence", Arcturus: "giant", Aldebaran: "giant", Betelgeuse: "supergiant", Rigel: "supergiant", "Sirius B": "white dwarf", "Procyon B": "white dwarf" };
  for (const s of M.STARS) if (want[s.name]) assert.equal(M.region(s.T, s.L), want[s.name], s.name);
  for (let lm = -0.9; lm <= 1.5; lm += 0.1) { const m = 10 ** lm; assert.equal(M.region(M.temp(m), M.lum(m)), "main sequence", "model MS star " + m.toFixed(2)); }
  for (const m of [0.3, 1, 5, 15, 30]) { const st = M.stages(m); assert.ok(st.length >= 3); for (const x of st) assert.ok(x.name && x.desc); }
  near(M.massFromSlider(M.sliderFromMass(3)), 3, 1e-9);
});

/* ------------------------------------------------------------------ layers */
test("layers: interior and atmosphere profiles", () => {
  const M = mods.layers.model;
  const at = (d) => M.interiorLayer(d).name;
  assert.equal(at(10), "Crust"); assert.equal(at(300), "Upper mantle"); assert.equal(at(1500), "Lower mantle"); assert.equal(at(4000), "Outer core"); assert.equal(at(6000), "Inner core"); assert.equal(at(6371), "Inner core");
  let pt = -1, pp = -1; for (let d = 0; d <= 6371; d += 50) { const T = M.interiorTemp(d), p = M.interiorPressure(d); assert.ok(T >= pt && p >= pp, "T and P rise with depth"); pt = T; pp = p; }
  assert.ok(M.interiorPressure(6371) > 300 && M.interiorTemp(6371) > 5000);
  const al = (a) => M.atmosLayer(a).name;
  assert.equal(al(5), "Troposphere"); assert.equal(al(25), "Stratosphere"); assert.equal(al(70), "Mesosphere"); assert.equal(al(400), "Thermosphere");
  near(M.atmosTemp(0), 15, 1e-9); near(M.atmosTemp(11), -56.5, 1e-9);
  for (let a = 0; a < 11; a += 0.5) assert.ok(M.atmosTemp(a + 0.5) < M.atmosTemp(a), "troposphere cools upward");
  for (let a = 21; a < 47; a += 1) assert.ok(M.atmosTemp(a + 1) > M.atmosTemp(a), "stratosphere warms upward");
  let prev = Infinity; for (let a = 0; a <= 600; a += 5) { const p = M.atmosPressure(a); assert.ok(p < prev && p > 0); prev = p; }
  near(M.atmosPressure(5.5), 50.5, 2, "half the air below ~5.5 km");
  near(M.altFromSlider(M.sliderFromAlt(410)), 410, 1e-6);
});

/* ------------------------------------------------------------------ fossils / relative dating */
test("relative dating: solver matches known answers and random scenarios are consistent", () => {
  const M = mods.fossils.model;
  for (const ex of M.EXAMPLES) { const s = M.solve(ex.scenario); assert.deepEqual(s.order, ex.answer); assert.ok(s.unique && s.valid); }
  for (let seed = 0; seed < 500; seed++) {
    const scn = M.makeScenario(makeRng(seed)), s = M.solve(scn);
    assert.ok(s.valid && s.unique, "unique order, seed " + seed);
    assert.equal(s.order.length, M.itemIds(scn).length);
    const pos = Object.fromEntries(s.order.map((id, i) => [id, i]));
    for (const [a, b] of M.constraints(scn)) assert.ok(pos[a] < pos[b], `${a} before ${b}`);
    for (let i = 0; i + 1 < scn.layers.length; i++) assert.ok(pos[scn.layers[i].id] < pos[scn.layers[i + 1].id], "superposition");
    // fossils are in age order from bottom to top (faunal succession)
    const ages = scn.layers.filter((l) => l.fossil).map((l) => M.FOSSILS.indexOf(l.fossil)); assert.deepEqual(ages, [...ages].sort((a, b) => a - b));
    assert.equal(new Set(M.itemIds(scn)).size, M.itemIds(scn).length, "ids unique");
    assert.ok(!/undefined/.test(M.describe(scn)));
  }
});
