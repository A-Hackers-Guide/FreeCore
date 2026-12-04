// Round 7 pure logic: GPS jitter filter, navigation robustness (jitter,
// wrong way, poor fixes, re-route backoff, offline, voice timing and
// verbosity), stop ordering, trip cost, clustering and paging, nearby
// reminders, odometer, saved views, transit lines and printable directions.
// Run:  node --test tests/round7.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { filterFix, derive, wrongWay, MAX_SPEED } from "../gpsfilter.js";
import { NavEngine, rerouteGap, REROUTE_GAP_MS, REROUTE_MAX_GAP_MS, VOICE_LAG_S, VERBOSITY } from "../nav.js";
import { optimizeOrder, tourLength, orderChanged, isRoundTrip, stopEtas } from "../stoporder.js";
import { energyFor, tripCost, costText } from "../tripcalc.js";
import { clusterPoints, clusterBounds, pageSlice } from "../cluster.js";
import { dueReminders, COOLDOWN_MS } from "../remindlogic.js";
import { Odometer } from "../odometer.js";
import { makeView, viewHash } from "../viewlogic.js";
import { stopLinesQuery, linesFromOverpass, textOn } from "../transitlines.js";
import { directionsHTML } from "../printdir.js";
import { cumulative, destination, haversine } from "../geo.js";

/* ---------------- GPS filter */
const fix = (lon, lat, t, extra = {}) => ({ lon, lat, timestamp: t, accuracy: 10, speed: null, heading: null, ...extra });

test("filter drops duplicates, old fixes and invalid ones", () => {
  const a = fix(10, 50, 1000);
  assert.equal(filterFix(null, a).ok, true);
  assert.equal(filterFix(a, fix(10, 50, 1000)).reason, "duplicate");
  assert.equal(filterFix(a, fix(10.001, 50, 900)).reason, "old");
  assert.equal(filterFix(a, fix(NaN, 50, 2000)).reason, "invalid");
  assert.equal(filterFix(a, fix(10, 95, 2000)).reason, "invalid");
});

test("poor fix after a good one is ignored, but not after a poor one", () => {
  const good = fix(10, 50, 0, { accuracy: 8 });
  assert.equal(filterFix(good, fix(10.0005, 50, 2000, { accuracy: 400 })).reason, "inaccurate");
  const poor = fix(10, 50, 0, { accuracy: 300 });
  assert.equal(filterFix(poor, fix(10.0005, 50, 2000, { accuracy: 400 })).ok, true);
  // ...and a poor fix long after the good one is taken (we may really have lost the sky).
  assert.equal(filterFix(good, fix(10.0005, 50, 20000, { accuracy: 400 })).ok, true);
});

test("teleport is held until a second fix confirms it", () => {
  const st = {};
  const a = fix(10, 50, 0);
  const far = fix(10.5, 50, 1000); // ~36 km in 1 s
  assert.equal(filterFix(a, far, st).reason, "jump");
  const back = fix(10.00002, 50, 2000);
  assert.equal(filterFix(a, back, st).ok, true, "a normal fix clears the held jump");
  assert.equal(filterFix(a, far, st).reason, "jump");
  const again = fix(10.50005, 50, 2000);
  const r = filterFix(a, again, st);
  assert.equal(r.ok, true); assert.equal(r.reason, "confirmed-jump");
  // Driving fast is not a jump.
  assert.equal(filterFix(a, fix(10.0004, 50, 1000), {}).ok, true);
  assert.ok(MAX_SPEED > 60);
});

test("derive: jitter inside the accuracy circle is speed 0 and keeps heading", () => {
  const prev = fix(10, 50, 0, { heading: 90 });
  const p = derive(prev, fix(10.00003, 50.00002, 1000, { accuracy: 15 }));
  assert.equal(p.speed, 0);
  assert.equal(p.heading, 90);
  const moving = derive(prev, fix(10.0003, 50, 1000, { accuracy: 5 }));
  assert.ok(moving.speed > 15 && moving.speed < 30);
  assert.ok(Math.abs(moving.heading - 90) < 2);
  // A reported heading while stopped is replaced by the last good one.
  assert.equal(derive(prev, fix(10, 50, 1000, { speed: 0.1, heading: 270 })).heading, 90);
});

test("wrong way needs speed and a big angle", () => {
  assert.equal(wrongWay(180, 0, 10), true);
  assert.equal(wrongWay(350, 10, 10), false);
  assert.equal(wrongWay(180, 0, 2), false);
  assert.equal(wrongWay(null, 0, 10), false);
  assert.equal(wrongWay(200, 30, 10), true);
});

/* ---------------- navigation engine */
// A straight 2 km route due east with a turn step at 1 km and arrival at the end.
function straightRoute() {
  const start = [10, 50];
  const coords = [];
  for (let i = 0; i <= 40; i++) coords.push(destination(start, 90, i * 50));
  const cum = cumulative(coords);
  const steps = [
    { type: "depart", text: "Head east", idx: 0, distance: 1000, duration: 100, leg: 0, name: "Main Street" },
    { type: "turn", modifier: "left", text: "Turn left onto Oak Road", idx: 20, distance: 1000, duration: 100, leg: 0, name: "Oak Road" },
    { type: "arrive", text: "Arrive at your destination", idx: 40, distance: 0, duration: 0, leg: 0 },
  ];
  return { coords, cum, steps, legs: [{ distance: 2000, duration: 200 }], distance: 2000, duration: 200 };
}
const at = (r, d, t, extra = {}) => { const p = destination(r.coords[0], 90, d); return { lon: p[0], lat: p[1], accuracy: 5, speed: 10, heading: 90, timestamp: t, ...extra }; };

test("small backward jitter doesn't move us back along the route", () => {
  const r = straightRoute();
  const e = new NavEngine(r, {});
  e.update(at(r, 0, 0));
  e.update(at(r, 500, 1000));
  const st = e.update(at(r, 485, 2000));
  assert.equal(Math.round(st.along), 500);
  const st2 = e.update(at(r, 600, 3000));
  assert.equal(Math.round(st2.along), 600);
});

test("a poor fix can't take us off the route", () => {
  const r = straightRoute();
  const e = new NavEngine(r, { reroute: () => null });
  e.update(at(r, 0, 0));
  e.update(at(r, 300, 1000));
  const off = destination(r.coords[0], 0, 300); // 300 m north of the line
  for (let t = 2000; t < 12000; t += 1000) {
    const st = e.update({ lon: off[0], lat: off[1], accuracy: 250, speed: 10, heading: 90, timestamp: t });
    assert.equal(st.onRoute, true);
    assert.equal(st.wantReroute, false);
  }
});

test("driving the wrong way on the route triggers a re-route with a U-turn prompt", () => {
  const r = straightRoute();
  const said = [];
  let asked = 0;
  const e = new NavEngine(r, { speak: (t) => said.push(t), reroute: () => { asked++; return null; } });
  e.update(at(r, 0, 0));
  e.update(at(r, 800, 1000));
  let st;
  for (let k = 0; k < 5; k++) st = e.update(at(r, 790 - k * 10, 2000 + k * 1000, { heading: 270 }));
  assert.equal(asked, 1);
  assert.ok(said.some((s) => /U-turn/.test(s)));
  assert.equal(st.onRoute, false);
});

test("re-route backoff grows after failures and resets on success", async () => {
  assert.equal(rerouteGap(0), REROUTE_GAP_MS);
  assert.equal(rerouteGap(1), REROUTE_GAP_MS * 2);
  assert.equal(rerouteGap(10), REROUTE_MAX_GAP_MS);
  const r = straightRoute();
  let calls = 0;
  const e = new NavEngine(r, { reroute: async () => { calls++; throw new Error("down"); } });
  e.update(at(r, 0, 0));
  const off = (d, t) => { const p = destination(destination(r.coords[0], 90, d), 0, 200); return { lon: p[0], lat: p[1], accuracy: 5, speed: 10, heading: 0, timestamp: t }; };
  for (let t = 1000; t <= 8000; t += 1000) e.update(off(100, t));
  assert.equal(calls, 1);
  await new Promise((res) => setTimeout(res, 0));
  assert.equal(e.rerouteFails, 1);
  for (let t = 9000; t <= 25000; t += 1000) e.update(off(100, t));
  assert.equal(calls, 1, "the second try waits for the doubled gap");
  for (let t = 26000; t <= 40000; t += 1000) e.update(off(100, t));
  assert.equal(calls, 2);
});

test("offline: no re-route attempt, one spoken notice", () => {
  const r = straightRoute();
  const said = [];
  let calls = 0;
  const e = new NavEngine(r, { speak: (t) => said.push(t), reroute: () => { calls++; return null; }, online: () => false });
  e.update(at(r, 0, 0));
  let st;
  for (let t = 1000; t <= 30000; t += 1000) { const p = destination(r.coords[0], 0, 300); st = e.update({ lon: p[0], lat: p[1], accuracy: 5, speed: 5, heading: 0, timestamp: t }); }
  assert.equal(calls, 0);
  assert.equal(said.filter((s) => /no connection/.test(s)).length, 1);
  assert.equal(st.offline, true);
});

test("stillOff reflects whether we found our way back", () => {
  const r = straightRoute();
  const e = new NavEngine(r, {});
  e.update(at(r, 0, 0));
  const p = destination(r.coords[0], 0, 300);
  e.update({ lon: p[0], lat: p[1], accuracy: 5, speed: 5, heading: 0, timestamp: 1000 });
  assert.equal(e.stillOff(), true);
  e.update(at(r, 100, 2000));
  assert.equal(e.stillOff(), false);
});

test("turn prompts lead by the voice lag and honour verbosity", () => {
  const r = straightRoute();
  const run = (verbosity) => {
    const said = [];
    const e = new NavEngine(r, { speak: (t) => said.push(t), verbosity: () => verbosity });
    for (let d = 0, t = 0; d <= 1000; d += 10, t += 1000) e.update(at(r, d, t, { speed: 10 }));
    return said;
  };
  const full = run("full");
  assert.ok(full.some((s) => /^In \d+ (metres|meters), turn left/.test(s)), full.join(" | "));
  assert.ok(full.some((s) => /^Turn left onto Oak Road/.test(s)));
  const minimal = run("minimal");
  assert.ok(minimal.length < full.length);
  assert.ok(minimal.some((s) => /^Turn left onto Oak Road/.test(s)));
  // The "now" prompt fires earlier than without the lag: at 10 m/s the threshold is 25 m + 15 m of lead.
  const said = [];
  const e = new NavEngine(r, { speak: (t) => said.push(t) });
  let firedAt = null;
  for (let d = 900, t = 0; d <= 1000 && firedAt == null; d += 2, t += 200) { const n = said.length; e.update(at(r, d, t, { speed: 10 })); if (said.length > n && /^Turn left/.test(said.at(-1))) firedAt = d; }
  assert.ok(firedAt != null && 1000 - firedAt <= 25 + 10 * VOICE_LAG_S + 2 && 1000 - firedAt > 25, "fired " + (1000 - firedAt) + " m before");
  assert.deepEqual(VERBOSITY.minimal, ["near", "now"]);
});

/* ---------------- stops */
test("optimizeOrder keeps the ends and finds the shortest order", () => {
  const pts = [[0, 0], [3, 0], [1, 0], [2, 0], [4, 0]];
  const o = optimizeOrder(pts);
  assert.deepEqual(o, [0, 2, 3, 1, 4]);
  assert.ok(tourLength(o, pts) < tourLength([0, 1, 2, 3, 4], pts));
  assert.equal(orderChanged(o), true);
  assert.deepEqual(optimizeOrder([[0, 0], [1, 1], [2, 2]]), [0, 1, 2]);
  // 9 stops in between: heuristic path still keeps the ends and visits everything once.
  const many = [[0, 0], ...Array.from({ length: 9 }, (_, i) => [((i * 7) % 9) * 0.01, 0]), [0.1, 0]];
  const om = optimizeOrder(many);
  assert.equal(om[0], 0); assert.equal(om.at(-1), many.length - 1);
  assert.deepEqual([...om].sort((a, b) => a - b), many.map((_, i) => i));
  assert.ok(tourLength(om, many) <= tourLength(many.map((_, i) => i), many) + 1e-6);
});

test("round trip detection and per-stop arrival times", () => {
  assert.equal(isRoundTrip([{ lat: 50, lon: 10 }, { lat: 51, lon: 10 }, { lat: 50.0001, lon: 10 }]), true);
  assert.equal(isRoundTrip([{ me: true }, { lat: 51, lon: 10 }, { me: true }]), true);
  assert.equal(isRoundTrip([{ lat: 50, lon: 10 }, { lat: 51, lon: 10 }]), false);
  const e = stopEtas({ legs: [{ distance: 1000, duration: 60 }, { distance: 2000, duration: 120 }] }, 0);
  assert.deepEqual(e.map((x) => [x.stop, x.distance, x.duration, +x.at]), [[1, 1000, 60, 60000], [2, 3000, 180, 180000]]);
});

/* ---------------- trip cost */
test("trip cost in every unit", () => {
  assert.equal(energyFor(100000, { unit: "l100", consumption: 6 }), 6);
  assert.ok(Math.abs(energyFor(160934.4, { unit: "mpg", consumption: 25 }) - 4) < 1e-9);
  assert.ok(Math.abs(energyFor(160934.4, { unit: "kwhmi", consumption: 0.3 }) - 30) < 1e-9);
  assert.equal(energyFor(1000, { unit: "l100", consumption: 0 }), null);
  const c = tripCost(250000, { unit: "kwh100", consumption: 18, price: 0.3, people: 3 });
  assert.equal(c.amount, 45); assert.ok(Math.abs(c.cost - 13.5) < 1e-9); assert.ok(Math.abs(c.each - 4.5) < 1e-9);
  assert.equal(costText(c, "€"), "45 kWh · € 13.50 (€ 4.50 each for 3)");
  assert.equal(costText(tripCost(50000, { unit: "l100", consumption: 7 })), "3.5 L");
});

/* ---------------- clustering and paging */
test("clusters group nearby points and drop those out of view", () => {
  const pts = [];
  for (let i = 0; i < 50; i++) pts.push({ lon: 10 + i * 1e-5, lat: 50, id: i });
  pts.push({ lon: 12, lat: 50, id: "far" });
  pts.push({ lon: 40, lat: 10, id: "out" });
  const c = clusterPoints(pts, { zoom: 10, bounds: [9, 49, 13, 51] });
  assert.equal(c.length, 2);
  assert.equal(c.find((x) => x.count === 50).items.length, 50);
  assert.ok(!c.some((x) => x.items.some((p) => p.id === "out")));
  assert.equal(clusterPoints(pts, { zoom: 18, bounds: [9, 49, 13, 51] }).length, 51);
  assert.deepEqual(clusterBounds([{ lon: 1, lat: 2 }, { lon: 3, lat: -1 }]), [1, -1, 3, 2]);
});

test("pageSlice shows a page and counts the rest", () => {
  const a = Array.from({ length: 450 }, (_, i) => i);
  assert.deepEqual([pageSlice(a, 0).items.length, pageSlice(a, 0).more], [200, 250]);
  assert.deepEqual([pageSlice(a, 400).items.length, pageSlice(a, 400).more], [400, 50]);
  assert.equal(pageSlice(a, 9999).more, 0);
  assert.equal(pageSlice([1, 2], 0).more, 0);
});

/* ---------------- reminders */
test("nearby reminders fire once on entering, respect accuracy and cooldown", () => {
  const r = { id: "a", name: "Post office", lat: 50, lon: 10, radius: 200 };
  const inside = new Set();
  const near = { lat: 50.001, lon: 10, accuracy: 20 };
  assert.equal(dueReminders([r], near, { inside, now: 0 }).length, 1);
  assert.equal(dueReminders([r], near, { inside, now: 1000 }).length, 0, "still inside: no repeat");
  assert.equal(dueReminders([r], { lat: 50.01, lon: 10, accuracy: 20 }, { inside, now: 2000 }).length, 0);
  assert.equal(inside.size, 0, "left the area");
  assert.equal(dueReminders([{ ...r, fired: 0 }], near, { inside, now: 5000 }).length, 0, "cooldown");
  inside.clear();
  assert.equal(dueReminders([{ ...r, fired: 0 }], near, { inside, now: COOLDOWN_MS + 1 }).length, 1);
  inside.clear();
  assert.equal(dueReminders([r], { ...near, accuracy: 900 }, { inside }).length, 0, "too inaccurate");
  assert.equal(dueReminders([{ ...r, off: true }], near, { inside: new Set() }).length, 0, "paused");
});

/* ---------------- odometer */
test("odometer ignores jitter and glitches", () => {
  const o = new Odometer();
  let t = 0;
  o.add({ lon: 10, lat: 50, accuracy: 10, timestamp: t, speed: 0 });
  for (let i = 0; i < 20; i++) o.add({ lon: 10 + (i % 2 ? 2e-5 : -2e-5), lat: 50, accuracy: 10, timestamp: (t += 1000), speed: 0 });
  assert.equal(o.dist, 0);
  let lon = 10;
  for (let i = 0; i < 10; i++) { lon += 0.0007; o.add({ lon, lat: 50, accuracy: 5, timestamp: (t += 5000), speed: 10 }); }
  assert.ok(Math.abs(o.dist - haversine([10, 50], [lon, 50])) < 60, String(o.dist));
  assert.ok(o.moving >= 45);
  assert.equal(o.top, 10);
  const before = o.dist;
  o.add({ lon: lon + 1, lat: 50, accuracy: 5, timestamp: t + 1000, speed: 10 }); // 70 km in a second
  assert.equal(o.dist, before);
});

/* ---------------- saved views */
test("map views are sanitised and become links", () => {
  const v = makeView({ name: "  Old town ", center: [13.4049999, 52.52], zoom: 15.234, bearing: 370, layer: "topo", overlays: ["hiking", 5] }, 1000);
  assert.equal(v.name, "Old town"); assert.equal(v.zoom, 15.23); assert.equal(v.bearing, 10); assert.deepEqual(v.overlays, ["hiking"]);
  assert.equal(viewHash(v), "/@52.52000,13.40500,15.23z,10b");
  assert.equal(makeView({ center: [NaN, 1], zoom: 3 }), null);
  assert.match(makeView({ center: [1, 2], zoom: 3 }).name, /2\.000, 1\.000/);
});

/* ---------------- transit lines */
test("stop lines query and parsing", () => {
  const q = stopLinesQuery({ osm: "N123", lat: 50, lon: 10 });
  assert.match(q, /node\(123\);/); assert.match(q, /rel\(bn\.s\)\[type=route\]/);
  assert.doesNotMatch(stopLinesQuery({ osm: "R5", lat: 50, lon: 10 }), /rel\(5\)/);
  const lines = linesFromOverpass({ elements: [
    { type: "relation", tags: { type: "route", route: "bus", ref: "12", name: "Bus 12: A => B", to: "B", colour: "ff0000" } },
    { type: "relation", tags: { type: "route", route: "bus", ref: "12", name: "Bus 12: B => A", to: "A" } },
    { type: "relation", tags: { type: "route", route: "bus", ref: "3", to: "C" } },
    { type: "relation", tags: { type: "route", route: "tram", ref: "M1" } },
    { type: "relation", tags: { type: "route", route: "hiking", ref: "X" } },
    { type: "relation", tags: { type: "route_master", route_master: "bus", ref: "12" } },
  ] });
  assert.deepEqual(lines.map((l) => l.mode + l.ref), ["tramM1", "bus3", "bus12"]);
  assert.deepEqual(lines[2].dests, ["B", "A"]);
  assert.equal(lines[2].colour, "#ff0000");
  assert.equal(textOn("#ffff00"), "#111"); assert.equal(textOn("#003"), "#fff");
});

/* ---------------- printable directions */
test("printable directions escape text and list stops", () => {
  const html = directionsHTML({ title: "To <Café>", mode: "Drive", stops: ["Home", "Shop & Co", "Work"],
    route: { distance: 5000, duration: 600, steps: [{ text: "Head north", distance: 100, type: "depart" }, { text: "Arrive", distance: 0, type: "arrive" }] },
    etas: [new Date(2026, 0, 1, 9, 5), new Date(2026, 0, 1, 9, 20)], when: new Date(2026, 0, 1, 9, 0) });
  assert.match(html, /To &lt;Café&gt;/);
  assert.match(html, /Shop &amp; Co/);
  assert.match(html, /<b>Stop 1:<\/b>/);
  assert.match(html, /<b>Destination:<\/b> Work/);
  assert.equal((html.match(/<tr>/g) || []).length, 2);
});
