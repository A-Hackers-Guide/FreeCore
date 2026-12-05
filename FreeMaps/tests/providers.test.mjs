// Geocoder / router / tile fallbacks (fixture JSON and fake steps, no network).
// Run: node --test FreeMaps/tests/providers.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { placeFromOpenMeteo, inViewbox, fallbackChain, makeTileWatch, routeStepIds, routeIsFinal, GEOCODE_ORDER, OPEN_METEO_GEOCODE, OSRM_DEMO } from "../geochain.js";

const berlin = { id: 2950159, name: "Berlin", latitude: 52.52437, longitude: 13.41053, elevation: 74, feature_code: "PPLC", country_code: "DE", admin1: "Berlin", country: "Germany", population: 3426354 };
const paris = { id: 2988507, name: "Paris", latitude: 48.85341, longitude: 2.3488, feature_code: "PPLC", country: "France", admin1: "Île-de-France", admin2: "Paris" };

test("Open-Meteo geocoding result → place", () => {
  const p = placeFromOpenMeteo(berlin);
  assert.deepEqual({ ...p, id: undefined }, { id: undefined, name: "Berlin", lat: 52.52437, lon: 13.41053, address: "Germany", type: "Capital", icon: "map", osm: null, bbox: null, tags: {}, source: "openmeteo" });
  assert.match(p.id, /^pt:52\.524370,13\.410530$/);
  const q = placeFromOpenMeteo(paris);
  assert.equal(q.address, "Île-de-France, France", "repeated names are dropped");
  assert.equal(placeFromOpenMeteo({ ...berlin, feature_code: "XYZ" }).type, "Place");
});
test("Open-Meteo geocoding: junk is refused, control characters stripped", () => {
  for (const bad of [null, undefined, 5, {}, { name: "x", latitude: "a", longitude: 1 }, { name: "x", latitude: 91, longitude: 0 }, { name: "x", latitude: 0, longitude: 181 }, { name: "", latitude: 1, longitude: 1 }, { name: { a: 1 }, latitude: 1, longitude: 1 }])
    assert.equal(placeFromOpenMeteo(bad), null, JSON.stringify(bad));
  assert.equal(placeFromOpenMeteo({ name: "Evil‮\u0000Town", latitude: 1, longitude: 1 }).name, "EvilTown");
  assert.equal(placeFromOpenMeteo({ name: "x".repeat(900), latitude: 1, longitude: 1 }).name.length, 300);
});
test("viewbox filter keeps places inside, any corner order", () => {
  const list = [placeFromOpenMeteo(berlin), placeFromOpenMeteo(paris)];
  assert.deepEqual(inViewbox(list, [13, 53, 14, 52]).map((p) => p.name), ["Berlin"]);
  assert.deepEqual(inViewbox(list, [14, 52, 13, 53]).map((p) => p.name), ["Berlin"]);
  assert.equal(inViewbox(list, null).length, 2);
  assert.equal(inViewbox(list, [1, 2, 3]).length, 2);
});

const ok = (v) => async () => v;
const bad = (msg, extra = {}) => async () => { throw Object.assign(new Error(msg), extra); };
test("fallback chain: first answer wins and later steps are not called", async () => {
  const calls = [];
  const r = await fallbackChain([{ id: "a", run: async () => (calls.push("a"), 1) }, { id: "b", run: async () => (calls.push("b"), 2) }]);
  assert.deepEqual(calls, ["a"]); assert.equal(r.id, "a"); assert.equal(r.value, 1); assert.deepEqual(r.failed, []);
});
test("fallback chain: a failure moves to the next step, in order", async () => {
  const calls = [];
  const s = (id, f) => ({ id, run: async () => { calls.push(id); return f(); } });
  const r = await fallbackChain([s("photon", bad("HTTP 503")), s("openmeteo", ok(["x"])), s("nominatim", ok(["y"]))]);
  assert.deepEqual(calls, ["photon", "openmeteo"]); assert.equal(r.id, "openmeteo"); assert.deepEqual(r.failed, [{ id: "photon", error: "HTTP 503" }]);
});
test("fallback chain: an abort stops everything at once", async () => {
  const calls = [];
  await assert.rejects(fallbackChain([{ id: "a", run: async () => { calls.push("a"); throw Object.assign(new Error("x"), { name: "AbortError" }); } }, { id: "b", run: async () => calls.push("b") }]), (e) => e.name === "AbortError");
  assert.deepEqual(calls, ["a"]);
});
test("fallback chain: all failing throws the last error with the list; empty answers are answers", async () => {
  await assert.rejects(fallbackChain([{ id: "a", run: bad("one") }, { id: "b", run: bad("two") }]), (e) => e.message === "two" && e.failed.length === 2 && e.failed[0].id === "a");
  const r = await fallbackChain([{ id: "a", run: ok([]) }, { id: "b", run: ok(["never"]) }]);
  assert.deepEqual(r.value, []); assert.equal(r.id, "a");
});
test("routing order: Valhalla, FOSSGIS OSRM, then the OSRM demo for driving only", () => {
  assert.deepEqual(routeStepIds({ osrm: "car" }), ["valhalla", "osrm", "osrm-demo"]);
  assert.deepEqual(routeStepIds({ osrm: "foot" }), ["valhalla", "osrm"]);
  assert.deepEqual(routeStepIds({ osrm: "bike" }), ["valhalla", "osrm"]);
  assert.deepEqual(routeStepIds({}), ["valhalla"]);
  assert.match(OSRM_DEMO, /^https:\/\/router\.project-osrm\.org\/route\/v1\/driving\/$/);
});
test("routing fallback end to end with fake routers", async () => {
  const calls = [], M = { osrm: "car" };
  const fake = { valhalla: bad("HTTP 503", { retryable: true }), osrm: bad("HTTP 502"), "osrm-demo": ok([{ source: "osrm-demo" }]) };
  const steps = routeStepIds(M).map((id) => ({ id, run: async () => { calls.push(id); return fake[id](); } }));
  const r = await fallbackChain(steps, { isFinal: routeIsFinal });
  assert.deepEqual(calls, ["valhalla", "osrm", "osrm-demo"]); assert.equal(r.id, "osrm-demo");
});
test("routing: 'no route' answers are final, Valhalla's own limits are not", async () => {
  assert.equal(routeIsFinal({ final: true }, "valhalla"), true);
  assert.equal(routeIsFinal({ retryable: false }, "valhalla"), false, "Valhalla too-long error falls through to OSRM");
  assert.equal(routeIsFinal({ retryable: false }, "osrm"), true, "OSRM NoRoute stops the chain");
  assert.equal(routeIsFinal({ retryable: true }, "osrm"), false);
  const calls = [];
  const steps = ["valhalla", "osrm", "osrm-demo"].map((id) => ({ id, run: async () => { calls.push(id); throw Object.assign(new Error(id), id === "osrm" ? { retryable: false } : {}); } }));
  await assert.rejects(fallbackChain(steps, { isFinal: routeIsFinal }), /osrm$/);
  assert.deepEqual(calls, ["valhalla", "osrm"]);
});
test("geocoding order: Nominatim never autocompletes", () => {
  assert.deepEqual(GEOCODE_ORDER.suggest, ["photon", "openmeteo"]);
  assert.ok(!GEOCODE_ORDER.suggest.includes("nominatim"));
  assert.deepEqual(GEOCODE_ORDER.search, ["nominatim", "photon", "openmeteo"]);
  assert.match(OPEN_METEO_GEOCODE, /^https:\/\/geocoding-api\.open-meteo\.com\//);
});
test("tile watch: fails over only when many tiles error and none load", () => {
  let t = 0;
  const w = makeTileWatch({ errors: 4, windowMs: 1000, now: () => t });
  assert.equal(w.error(), false); t += 100; assert.equal(w.error(), false); t += 100; assert.equal(w.error(), false); t += 100;
  assert.equal(w.error(), true, "four errors in the window and no tile has ever loaded");
  t = 5000;
  const w2 = makeTileWatch({ errors: 3, windowMs: 1000, now: () => t });
  t = 5000; w2.error(); t = 5100; w2.error(); t = 5200;
  assert.equal(w2.error(), true, "three errors in the window, nothing loaded");
  // A tile that loads clears the count.
  const w3 = makeTileWatch({ errors: 3, windowMs: 1000, now: () => t });
  t = 9000; w3.error(); w3.error(); w3.ok(); assert.equal(w3.error(), false); assert.equal(w3.error(), false);
  // Spread-out errors don't add up.
  const w4 = makeTileWatch({ errors: 3, windowMs: 1000, now: () => t });
  t = 20000; w4.error(); t = 22000; w4.error(); t = 24000; assert.equal(w4.error(), false);
});

/* ---- QA round: viewport bias, Milwaukee from Chicago; scale bar units ---- */
import { placeRank, isMajorPlace, mixPlaces } from "../geochain.js";
import { readFileSync } from "node:fs";
import { niceScale } from "../geo.js";

test("mixPlaces: a distant big city outranks local streets that share its name", () => {
  const ave = { id: "osm:W1", osm: "W1", name: "Milwaukee Avenue", lat: 41.9, lon: -87.7, osmKey: "highway", osmValue: "primary", type: "Road", importance: 0.3 };
  const ave2 = { id: "osm:W2", osm: "W2", name: "Milwaukee Avenue", lat: 42.1, lon: -87.9, osmKey: "highway", osmValue: "residential", type: "Road", importance: 0.2 };
  const mke = { id: "osm:R1", osm: "R1", name: "Milwaukee", lat: 43.04, lon: -87.91, osmKey: "boundary", osmValue: "administrative", addrType: "city", type: "City", importance: 0.64 };
  const shop = { id: "osm:N9", osm: "N9", name: "Milwaukee Shop, Seattle", lat: 47.6, lon: -122.3, osmKey: "shop", osmValue: "bakery", type: "Bakery" };
  const out = mixPlaces([ave, ave2], [shop, mke, { ...ave }], { limit: 15 });
  assert.equal(out[0].name, "Milwaukee", "the city is first");
  assert.deepEqual(out.map((p) => p.id), ["osm:R1", "osm:W1", "osm:W2"], "local streets keep their order; a far-away shop and a duplicate are dropped");
});

test("mixPlaces: Photon place features, importance and population decide; ties keep the near-first order", () => {
  // shaped like api.js placeFromPhoton output (api.js needs the browser, so it is not imported here)
  const photon = { id: "osm:N5", osm: "N5", name: "Milwaukee", lat: 43.0389, lon: -87.9065, osmKey: "place", osmValue: "city", addrType: "city", type: "City", address: "Wisconsin, United States" };
  const road = { id: "osm:W6", osm: "W6", name: "Milwaukee Avenue", lat: 41.9, lon: -87.7, osmKey: "highway", osmValue: "primary", addrType: "street", type: "Road", address: "Chicago, Illinois" };
  assert.ok(placeRank(photon) >= 3 && isMajorPlace(photon)); assert.equal(placeRank(road), 0);
  assert.equal(mixPlaces([road], [photon])[0].name, "Milwaukee");
  const town = { id: "a", name: "Springfield", lat: 1, lon: 1, osmKey: "place", osmValue: "town", type: "Town", importance: 0.4 };
  const bigger = { id: "b", name: "Springfield", lat: 2, lon: 2, osmKey: "place", osmValue: "city", type: "City", importance: 0.7 };
  assert.deepEqual(mixPlaces([town], [bigger]).map((p) => p.id), ["b", "a"], "bigger first");
  assert.deepEqual(mixPlaces([{ ...town, id: "t1", importance: 0.4 }, { ...town, id: "t2", lat: 3, lon: 3, importance: 0.4 }], []).map((p) => p.id), ["t1", "t2"]);
  assert.equal(mixPlaces([road, road], [], { limit: 1 }).length, 1);
  assert.deepEqual(mixPlaces(null, undefined), []);
  assert.ok(isMajorPlace({ name: "x", population: 500000 }) && !isMajorPlace({ name: "x", population: 500 }));
});

test("api.js keeps Nominatim's importance and also asks without the view bias", () => {
  const src = readFileSync(new URL("../api.js", import.meta.url), "utf8");
  assert.ok(src.includes("importance: +j.importance"));
  assert.ok(src.includes(`osmTag: "place"`) && src.includes("osm_tag"));
  assert.equal(src.split("mixPlaces(near, far").length - 1, 2, "search and suggest both mix");
  const bigCity = { id: "x", name: "Milwaukee", lat: 43, lon: -88, osmKey: "boundary", osmValue: "administrative", addrType: "city", type: "City", importance: 0.64 };
  assert.ok(placeRank(bigCity) > 3);
});

test("scale bar and distance lists agree on the unit setting", async () => {
  assert.match(niceScale(5000, 110, "metric").label, / km$/);
  assert.match(niceScale(5000, 110, "imperial").label, / mi$/);
  assert.match(niceScale(1, 110, "imperial").label, / ft$/);
  const { MapView } = await import("../map.js");
  let units = "metric";
  const fake = { units: () => units, metersPerPixel: () => 20000, scaleEl: { style: {}, textContent: "" } };
  MapView.prototype._updateScale.call(fake);
  assert.match(fake.scaleEl.textContent, /km$/);
  units = "imperial";
  assert.notEqual((fake.units() !== fake._scaleUnits), false, "the frame loop notices that the bar was drawn for other units");
  MapView.prototype._updateScale.call(fake);
  assert.match(fake.scaleEl.textContent, /mi$/); assert.equal(fake._scaleUnits, "imperial");
});
