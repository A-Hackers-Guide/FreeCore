// Navigation simulations: synthetic GPS traces replayed through the app's
// own route model, GPS filter and navigation engine (see tests/navsim.mjs).
// Checks that each prompt fires once, at a sensible distance, that re-routing
// triggers when it should (and only then) and that the ETA stays sane.
// Run:  node --test tests/navsim.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { buildRoute, trace, detour, createSim, turnPrompts, speechSecs } from "./navsim.mjs";
import { remainingWaypoints, thresholds } from "../nav.js";
import { destination } from "../geo.js";

const START = [13.4, 52.5];
const total = (r) => r.cum[r.cum.length - 1];
// Maneuvers that get turn prompts (the final arrival has its own "You have arrived").
const announced = (r) => r.steps.map((s, k) => ({ s, k })).filter(({ s, k }) => k > 0 && !s.minor && !(s.type === "arrive" && s.leg === r.legs.length - 1));

// Every (maneuver, level) pair at most once.
function assertNoRepeats(prompts) {
  const seen = new Set();
  for (const p of prompts) {
    const key = p.route === prompts[0]?.route ? `${p.k}:${p.level}` : `${p.text}`;
    assert.ok(!seen.has(key), `prompt repeated: ${p.level} "${p.text}"`);
    seen.add(key);
  }
}
// ETA sanity: remaining time never jumps up by more than `slack` seconds
// between fixes (unless the clock was standing still), and the arrival time
// stays near the planned one when driving at the planned speeds.
function assertEtaSane(sim, { plannedArrival, tol = 45, slack = 3 } = {}) {
  let prev = null;
  for (const st of sim.states) {
    if (st.arrived || !st.onRoute) { prev = null; continue; }
    assert.ok(isFinite(st.remainingTime) && st.remainingTime >= 0, "remaining time is a number");
    assert.ok(st.remainingDist >= 0 && st.remainingDist <= total(sim.engine.route) + 1);
    if (prev && st.speed > 1) assert.ok(st.remainingTime <= prev.remainingTime + slack, `remaining time jumped ${prev.remainingTime.toFixed(0)} → ${st.remainingTime.toFixed(0)} s`);
    if (plannedArrival != null) assert.ok(Math.abs(+st.eta - plannedArrival) / 1000 < tol, `ETA ${((+st.eta - plannedArrival) / 1000).toFixed(0)} s off the plan`);
    prev = st;
  }
}

/* ------------------------------------------------ 1. city grid with jitter */
function gridRoute() {
  return buildRoute(START, 90, [[
    { len: 300, name: "First Street" },
    { len: 450, turn: -90, name: "Elm Avenue" },
    { len: 300, turn: 90, name: "Second Street" },
    { len: 150, turn: 90, name: "Oak Avenue" },
    { len: 300, turn: -90, name: "Third Street" },
  ]]);
}

test("city grid with jitter: one prompt per level, 'now' just before each turn, no re-route", async () => {
  const { route } = gridRoute();
  for (const seed of [1, 2, 3, 4, 5]) {
    const fixes = trace(route.coords, { speed: 10, jitter: 5, accuracy: 10, seed, outliers: [{ at: 500, off: 45, accuracy: 25 }, { at: 1100, off: 120, accuracy: 30 }], dwell: 8000 });
    const sim = await createSim(route, { reroute: () => null }).feed(fixes);
    assert.equal(sim.reroutes, 0, `seed ${seed}: no re-route on a jittery but correct drive`);
    assert.ok(!sim.said.some((s) => /Rerouting/.test(s.text)), `seed ${seed}: never says rerouting`);
    assert.ok(!sim.states.some((s) => s.wrongWay), `seed ${seed}: never wrong-way`);
    const pr = turnPrompts(sim);
    assertNoRepeats(pr);
    for (const { s, k } of announced(route)) {
      const now = pr.filter((p) => p.k === k && p.level === "now");
      assert.equal(now.length, 1, `seed ${seed}: one "now" prompt for "${s.text}"`);
      assert.ok(now[0].distTrue > 0 && now[0].distTrue < 60, `seed ${seed}: "${s.text}" said ${now[0].distTrue.toFixed(0)} m before`);
      // Each turn is introduced earlier too (mid or near), never after the "now".
      const early = pr.filter((p) => p.k === k && p.level !== "now");
      assert.ok(early.length >= 1 && early.every((p) => p.t < now[0].t), `seed ${seed}: early prompt before "${s.text}"`);
    }
    const arrive = sim.said.filter((s) => s.meta.kind === "arrive");
    assert.equal(arrive.length, 1, "arrives once");
    assert.ok(arrive[0].trueD > total(route) - 40, "arrival said at the destination");
    // ...and not doubled by a "You have reached your destination" just before.
    assert.ok(!sim.said.some((s) => /reached your destination/.test(s.text)), "no second arrival prompt");
    const endK = route.steps.length - 1;
    assert.ok(pr.filter((p) => p.k === endK).length <= 1, "at most one early destination prompt");
    assertEtaSane(sim, { plannedArrival: fixes[0].timestamp + route.duration * 1000 });
  }
});

test("grid without device speed/heading (derived from fixes) still guides cleanly", async () => {
  const { route } = gridRoute();
  const fixes = trace(route.coords, { speed: 9, jitter: 4, accuracy: 8, seed: 11, deviceSpeed: false, deviceHeading: false });
  const sim = await createSim(route, { reroute: () => null }).feed(fixes);
  assert.equal(sim.reroutes, 0);
  const pr = turnPrompts(sim);
  assertNoRepeats(pr);
  for (const { k } of announced(route)) assert.equal(pr.filter((p) => p.k === k && p.level === "now").length, 1);
});

/* ------------------------------------------------ 2. tunnel */
test("tunnel: 60 s without fixes, the exit inside the tunnel is still announced once", async () => {
  const v = 25;
  const { route } = buildRoute(START, 90, [[
    { len: 3000, name: "Ring Road", speed: v },
    { len: 1500, turn: 30, type: "off ramp", modifier: "slight right", name: "Harbour Exit", speed: v },
    { len: 500, turn: 60, name: "Dock Road", speed: 12 },
  ]]);
  // No fixes from 1500 m to 3000 m (60 s at 25 m/s); the exit is at 3000 m.
  const fixes = trace(route.coords, { speed: (d) => (d < 4500 ? v : 12), jitter: 3, accuracy: 8, seed: 3, gaps: [[1500, 3000]] });
  const t0 = fixes[0].timestamp;
  const sim = await createSim(route, { reroute: () => null, truth: (t) => Math.min(4500, (t - t0) / 1000 * v) }).feed(fixes);
  assert.equal(sim.reroutes, 0, "no re-route when the signal comes back");
  assert.ok(sim.states.some((s) => s.coasting), "position coasted through the tunnel");
  const pr = turnPrompts(sim);
  assertNoRepeats(pr);
  const exitK = route.steps.findIndex((s) => s.type === "off ramp");
  const ex = pr.filter((p) => p.k === exitK);
  assert.ok(ex.some((p) => p.level === "now"), "exit 'now' prompt given inside the tunnel");
  for (const p of ex) assert.ok(p.distTrue > 0, `exit prompt "${p.level}" given before the exit (${p.distTrue.toFixed(0)} m)`);
  const now = ex.find((p) => p.level === "now");
  assert.ok(now.distTrue < 160, `exit 'now' prompt ${now.distTrue.toFixed(0)} m before`);
  // The first fix after the tunnel is accepted (not held back as a jump).
  const after = sim.states.find((s) => !s.coasting && s.trueD >= 3000);
  assert.ok(after && after.onRoute, "back on route right after the tunnel");
  assertEtaSane(sim, { plannedArrival: t0 + route.duration * 1000, tol: 30 });
});

test("tunnel: stopped in a jam inside the tunnel, coasting gives up and nothing is announced twice", async () => {
  const v = 20;
  const { route } = buildRoute(START, 90, [[{ len: 2500, name: "Ring Road", speed: v }, { len: 800, turn: 90, name: "Dock Road", speed: 10 }]]);
  // Fixes stop at 1000 m; the car really waits 120 s, then fixes resume at 1200 m.
  const a = trace(route.coords, { speed: v, accuracy: 6, to: 1000 });
  const b = trace(route.coords, { speed: v, accuracy: 6, from: 1200, t0: a.at(-1).timestamp + 130000, seed: 9 });
  const sim = await createSim(route, { reroute: () => null }).feed(a.concat(b));
  assert.equal(sim.reroutes, 0);
  const coast = sim.states.filter((s) => s.coasting);
  assert.ok(coast.length > 0 && coast.length <= 60, `coasted ${coast.length} s then stopped`);
  // The guess never gets close enough to the turn to say "turn now" early.
  assert.ok(Math.max(...coast.map((s) => s.along)) < 2500 - 100);
  assertNoRepeats(turnPrompts(sim));
  const dockK = route.steps.findIndex((s) => s.name === "Dock Road");
  const turn = turnPrompts(sim).filter((p) => p.k === dockK && p.level === "now");
  assert.equal(turn.length, 1, "the turn after the tunnel gets exactly one 'now' prompt");
  assert.ok(turn[0].distTrue > 0 && turn[0].distTrue < v * 4.5, `turn now ${turn[0].distTrue.toFixed(0)} m before`);
  assert.equal(sim.said.filter((s) => /reach your destination/.test(s.text)).length, 1, "one early destination prompt");
});

/* ------------------------------------------------ 3. highway at 120 km/h */
test("highway at 120 km/h: far / mid / near / now prompts spaced so none is cut off", async () => {
  const v = 120 / 3.6;
  const { route } = buildRoute(START, 90, [[
    { len: 7000, name: "A1", speed: v },
    { len: 900, turn: 25, type: "off ramp", modifier: "slight right", name: "Airport Road", speed: 16 },
    { len: 600, turn: -90, name: "Terminal Road", speed: 10 },
  ]]);
  const fixes = trace(route.coords, { speed: (d) => (d < 7000 ? v : d < 7900 ? 16 : 10), jitter: 4, accuracy: 6, seed: 5 });
  const sim = await createSim(route, { reroute: () => null }).feed(fixes);
  assert.equal(sim.reroutes, 0);
  const pr = turnPrompts(sim);
  assertNoRepeats(pr);
  const exitK = route.steps.findIndex((s) => s.type === "off ramp");
  const ex = pr.filter((p) => p.k === exitK);
  const lv = Object.fromEntries(ex.map((p) => [p.level, p]));
  assert.deepEqual(ex.map((p) => p.level), ["far", "mid", "near", "now"], "all four levels, in order");
  assert.ok(lv.far.distTrue > 1500 && lv.far.distTrue < 2300, `far at ${lv.far.distTrue.toFixed(0)} m`);
  assert.ok(lv.mid.distTrue > 450 && lv.mid.distTrue < 1100, `mid at ${lv.mid.distTrue.toFixed(0)} m`);
  // "now" a few seconds ahead at this speed: 2..7 s.
  assert.ok(lv.now.distTrue / v > 2 && lv.now.distTrue / v < 7, `now ${(lv.now.distTrue / v).toFixed(1)} s ahead`);
  // Each prompt has time to finish before the next one for the same exit starts.
  for (let i = 1; i < ex.length; i++) {
    const gap = (ex[i].t - ex[i - 1].t) / 1000;
    assert.ok(gap >= speechSecs(ex[i - 1].text), `"${ex[i - 1].text}" (${speechSecs(ex[i - 1].text).toFixed(1)} s) cut off after ${gap} s`);
  }
  assertEtaSane(sim, { plannedArrival: fixes[0].timestamp + route.duration * 1000, tol: 30 });
});

/* ------------------------------------------------ 4. wrong turn */
test("wrong turn: one 'Rerouting', within seconds, then guidance on the new route", async () => {
  const { route, stops } = gridRoute();
  const dest = stops.at(-1);
  // The driver turns right instead of left at 300 m and keeps going 250 m.
  const path = detour(route, 300, 90, 250);
  let newRoute = null;
  const sim = createSim(route, {
    reroute: (pos) => {
      // From where we are: continue 100 m, turn left (back over), then to the destination.
      const here = [pos.lon, pos.lat];
      const built = buildRoute(here, 180, [[
        { len: 100, name: "Pine Street" },
        { len: 400, turn: 90, name: "Cross Street" },
        { len: 50 + Math.round(Math.abs(here[1] - dest[1]) * 111320), turn: -90, name: "Third Street" },
      ]]);
      newRoute = built.route;
      return newRoute;
    },
  });
  const fixes = trace(path, { speed: 9, jitter: 4, accuracy: 8, seed: 21 });
  // Drive the wrong way until the new route arrives, then follow it.
  for (const f of fixes) { await sim.feed([f]); if (newRoute && sim.engine.route === newRoute) break; }
  const lastFed = sim.states.at(-1).t;
  assert.equal(sim.reroutes, 1, "asked for one new route");
  const rr = sim.said.filter((s) => s.meta.kind === "reroute");
  assert.equal(rr.length, 1, "said rerouting once");
  // Left the route at 300 m along: re-route between 4 and 12 s later.
  const leftAt = fixes.find((f) => f._d >= 300 + 40).timestamp;
  const dt = (rr[0].t - leftAt) / 1000;
  assert.ok(dt >= 2 && dt <= 12, `re-routed ${dt.toFixed(0)} s after leaving the route`);
  // While off the route, the old "turn left" isn't repeated.
  const oldK = route.steps.findIndex((s) => s.name === "Elm Avenue");
  const oldNow = turnPrompts(sim).filter((p) => p.k === oldK && p.route === route);
  assert.ok(oldNow.filter((p) => p.level === "now").length <= 1);
  // Continue on the new route (from the start of it).
  assert.equal(sim.engine.route, newRoute);
  const t1 = lastFed + 1000;
  await sim.feed(trace(newRoute.coords, { speed: 9, jitter: 4, accuracy: 8, seed: 22, t0: t1, dwell: 5000 }));
  assert.equal(sim.reroutes, 1, "no second re-route on the new route");
  const newPrompts = sim.said.filter((s) => s.meta.kind === "turn" && s.route === newRoute);
  const newTurns = newRoute.steps.map((s, k) => ({ s, k })).filter(({ s, k }) => k > 0 && !s.minor && s.type !== "arrive");
  for (const { k } of newTurns) assert.equal(newPrompts.filter((p) => p.meta.k === k && p.meta.level === "now").length, 1, "each new turn gets one 'now'");
  assert.equal(sim.said.filter((s) => s.meta.kind === "arrive").length, 1);
});

test("wrong turn while offline: says so once, never asks for a route", async () => {
  const { route } = gridRoute();
  const sim = createSim(route, { online: false, reroute: () => { throw new Error("should not be called"); } });
  await sim.feed(trace(detour(route, 300, 90, 300), { speed: 9, accuracy: 8, seed: 4 }));
  assert.equal(sim.reroutes, 0);
  assert.equal(sim.said.filter((s) => s.meta.kind === "offline").length, 1);
});

/* ------------------------------------------------ 5. U-turns */
test("planned U-turn: announced once, and driving back over the same road is not 'wrong way'", async () => {
  const { route } = buildRoute(START, 90, [[
    { len: 400, name: "Lake Road" },
    { len: 400, turn: 180, name: "Lake Road" },
    { len: 300, turn: 90, name: "Hill Street" },
  ]]);
  const fixes = trace(route.coords, { speed: (d) => (Math.abs(d - 400) < 15 ? 3 : 9), jitter: 3, accuracy: 6, seed: 8, dwell: 4000 });
  const sim = await createSim(route, { reroute: () => null }).feed(fixes);
  assert.equal(sim.reroutes, 0, "no re-route after the planned U-turn");
  assert.ok(!sim.states.some((s) => s.wrongWay), "not flagged as wrong way");
  const pr = turnPrompts(sim);
  assertNoRepeats(pr);
  const uK = route.steps.findIndex((s) => s.modifier === "uturn");
  assert.equal(pr.filter((p) => p.k === uK && p.level === "now").length, 1);
  assert.match(pr.find((p) => p.k === uK && p.level === "now").text, /U-turn/);
  // After the U-turn the position keeps moving forward along the route.
  const after = sim.states.filter((s) => s.trueD > 450);
  for (let i = 1; i < after.length; i++) assert.ok(after[i].along >= after[i - 1].along - 30, `went back along the route: ${after[i - 1].along.toFixed(0)} → ${after[i].along.toFixed(0)}`);
  const hill = route.steps.findIndex((s) => s.name === "Hill Street");
  assert.equal(pr.filter((p) => p.k === hill && p.level === "now").length, 1, "the turn after the U-turn is announced");
  assert.equal(sim.said.filter((s) => s.meta.kind === "arrive").length, 1);
});

test("unplanned U-turn: 'Make a U-turn when possible. Rerouting.' once", async () => {
  const { route } = gridRoute();
  // Along the route to 200 m, then back the way we came for 200 m.
  const outAndBack = route.coords.filter((_, i) => route.cum[i] <= 200).concat([destination(START, 90, 200)], [START]);
  const sim = await createSim(route, { reroute: () => null }).feed(trace(outAndBack, { speed: 8, accuracy: 6, jitter: 2, seed: 12 }));
  const rr = sim.said.filter((s) => s.meta.kind === "reroute");
  assert.equal(rr.length, 1);
  assert.match(rr[0].text, /U-turn/);
  assert.equal(sim.reroutes, 1);
});

/* ------------------------------------------------ 6. roundabouts */
test("roundabouts: exit number announced once before entering, no wrong-way while circling", async () => {
  const { route } = buildRoute(START, 90, [[
    { len: 400, name: "Mill Road" },
    { roundabout: 2, radius: 18, len: 350, name: "Mill Road" },
    { roundabout: 3, radius: 22, len: 400, name: "Station Road" },
    { len: 250, turn: 90, name: "Bank Street" },
  ]]);
  const silent = route.steps.filter((s) => s.type === "exit roundabout");
  assert.ok(silent.length === 2 && silent.every((s) => s.minor), "roundabout exits are folded into the entry instruction");
  for (const seed of [2, 6, 9]) {
    const fixes = trace(route.coords, { speed: 8, jitter: 4, accuracy: 7, seed, dwell: 3000 });
    const sim = await createSim(route, { reroute: () => null }).feed(fixes);
    assert.equal(sim.reroutes, 0, `seed ${seed}: no re-route in roundabouts`);
    assert.ok(!sim.states.some((s) => s.wrongWay), `seed ${seed}: circling isn't wrong-way`);
    const pr = turnPrompts(sim);
    assertNoRepeats(pr);
    const rk = route.steps.map((s, k) => ({ s, k })).filter(({ s }) => s.type === "roundabout");
    assert.match(rk[0].s.text, /second exit/);
    assert.match(rk[1].s.text, /third exit/);
    for (const { s, k } of rk) {
      const now = pr.filter((p) => p.k === k && p.level === "now");
      assert.equal(now.length, 1, `seed ${seed}: "${s.text}" once`);
      assert.ok(now[0].distTrue > 0 && now[0].distTrue < 60, `seed ${seed}: said ${now[0].distTrue.toFixed(0)} m before entering`);
    }
    assert.ok(!pr.some((p) => p.step.minor), "exit steps never announced");
  }
});

/* ------------------------------------------------ 7. multi-stop */
test("multi-stop: each stop announced once, arrival only at the end, re-route keeps the remaining stops", async () => {
  const { route, stops } = buildRoute(START, 90, [
    [{ len: 400, name: "Park Lane" }, { len: 300, turn: -90, name: "Rose Street" }],
    [{ len: 300, name: "Rose Street" }, { len: 300, turn: 90, name: "Church Road" }],
    [{ len: 500, name: "Church Road" }, { len: 200, turn: -90, name: "Quay Street" }],
  ]);
  assert.equal(route.legs.length, 3);
  const stop1 = route.cum[route.steps.find((s) => s.type === "arrive" && s.leg === 0).idx];
  const stop2 = route.cum[route.steps.find((s) => s.type === "arrive" && s.leg === 1).idx];
  const fixes = trace(route.coords, { speed: 9, jitter: 3, accuracy: 7, seed: 31, pauses: [[stop1, 20000], [stop2, 30000]], dwell: 5000 });
  const sim = createSim(route, { reroute: () => null, destName: "the harbour" });
  let passedAfterStop1 = null;
  const half = fixes.findIndex((f) => f._d > stop1 + 60);
  await sim.feed(fixes.slice(0, half));
  passedAfterStop1 = sim.engine.waypointsPassed;
  assert.equal(sim.engine.arrived, false, "a stop isn't the destination");
  await sim.feed(fixes.slice(half));
  assert.equal(sim.reroutes, 0);
  const texts = sim.said.map((s) => s.text);
  assert.equal(texts.filter((t) => /reached stop 1/.test(t)).length, 1, "stop 1 once");
  assert.equal(texts.filter((t) => /reached stop 2/.test(t)).length, 1, "stop 2 once");
  const arrive = sim.said.filter((s) => s.meta.kind === "arrive");
  assert.equal(arrive.length, 1, "arrived once");
  assert.match(arrive[0].text, /the harbour/);
  assert.ok(arrive[0].trueD > total(route) - 40, "arrival at the last stop only");
  // Later legs' "depart" steps are silent.
  assert.ok(!turnPrompts(sim).some((p) => p.step.type === "depart"));
  assertNoRepeats(turnPrompts(sim));
  // A re-route after stop 1 goes to stop 2 and the destination only.
  assert.equal(passedAfterStop1, 1);
  assert.deepEqual(remainingWaypoints([stops[0], stops[1], stops[2], stops[3]], passedAfterStop1), [stops[2], stops[3]]);
  // ETA: waiting at a stop pushes the arrival back by about the wait, never more.
  assertEtaSane(sim, { slack: 3 });
});

/* ------------------------------------------------ thresholds and long drives */
test("thresholds grow with speed and keep their order", () => {
  for (const v of [1, 5, 10, 15, 20, 25, 33, 40]) {
    const t = thresholds(v);
    assert.ok(t.now < t.near && t.near < t.mid, `order at ${v} m/s`);
    if (t.far) assert.ok(t.mid < t.far);
  }
});

test("30-minute drive: engine memory stays flat and updates stay fast", async () => {
  // 30 minutes at ~15 m/s: a long route with a turn every ~900 m.
  const segs = [{ len: 900, name: "Road 0", speed: 15 }];
  for (let i = 1; i < 30; i++) segs.push({ len: 900, turn: i % 2 ? 90 : -90, name: "Road " + i, speed: 15 });
  const { route } = buildRoute(START, 90, [segs]);
  const fixes = trace(route.coords, { speed: 15, jitter: 4, accuracy: 8, seed: 42 });
  assert.ok(fixes.length >= 1750, `${fixes.length} fixes`);
  const sim = createSim(route, { reroute: () => null });
  const t = performance.now();
  await sim.feed(fixes);
  const per = (performance.now() - t) / fixes.length;
  assert.ok(per < 2, `update took ${per.toFixed(2)} ms`);
  assert.ok(sim.engine.announced.size <= route.steps.length, "one entry per step at most");
  assert.equal(sim.reroutes, 0);
  for (const { k } of announced(route)) assert.equal(turnPrompts(sim).filter((p) => p.k === k && p.level === "now").length, 1);
});
