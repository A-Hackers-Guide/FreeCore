// Areas (county, state, region) used as a route start or end: recognised, swapped for the main city
// or a non-ferry road point. Fixtures only, no network. Run: node --test FreeMaps/tests/areapoint.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { isAreaPlace, areaRootName, areaCityQuery, pickMainCity, pickLandPoint, probeRing, areaHint, bboxSpan } from "../geochain.js";
import { readFileSync } from "node:fs";

// api.js needs the browser (core.js), so these mirror what placeFromNominatim / placeFromPhoton produce and the source is checked for the fields.
const placeFromNominatim = (j) => ({ name: j.name, lat: +j.lat, lon: +j.lon, type: j.type, osmKey: j.category, osmValue: j.type, addrType: j.addresstype, address: "Wisconsin, United States",
  bbox: [+j.boundingbox[2], +j.boundingbox[0], +j.boundingbox[3], +j.boundingbox[1]] });
const placeFromPhoton = (f) => ({ name: f.properties.name, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], type: "Administrative", osmKey: f.properties.osm_key, osmValue: f.properties.osm_value, addrType: f.properties.type,
  bbox: [f.properties.extent[0], f.properties.extent[3], f.properties.extent[2], f.properties.extent[1]] });
test("api.js keeps the OSM kind and the geocoder's address type on places", () => {
  const src = readFileSync(new URL("../api.js", import.meta.url), "utf8");
  assert.match(src, /osmKey: p.osm_key, osmValue: p.osm_value, addrType: p.type/);
  assert.match(src, /osmKey: j.category || j.class, osmValue: j.type, addrType: j.addresstype/);
  assert.match(src, /export async function areaRoutePoint/);
});

const nomCounty = { lat: "43.0180325", lon: "-87.5807546", category: "boundary", type: "administrative", addresstype: "county", name: "Milwaukee County", osm_type: "relation", osm_id: 270623,
  display_name: "Milwaukee County, Wisconsin, United States", address: { county: "Milwaukee County", state: "Wisconsin", country: "United States" }, boundingbox: ["42.84", "43.19", "-88.07", "-87.07"] };
const nomChicago = { lat: "41.8755616", lon: "-87.6244212", category: "boundary", type: "administrative", addresstype: "city", name: "Chicago", osm_type: "relation", osm_id: 122604,
  display_name: "Chicago, Cook County, Illinois, United States", address: { city: "Chicago", county: "Cook County", state: "Illinois", country: "United States" }, boundingbox: ["41.64", "42.02", "-87.94", "-87.52"] };
const phCounty = { geometry: { coordinates: [-87.5807546, 43.0180325] }, properties: { osm_type: "R", osm_id: 270623, osm_key: "boundary", osm_value: "administrative", type: "county", name: "Milwaukee County", state: "Wisconsin", country: "United States", extent: [-88.07, 43.19, -87.07, 42.84] } };
const phCity = { geometry: { coordinates: [-87.9065, 43.0389] }, properties: { osm_type: "R", osm_id: 3, osm_key: "boundary", osm_value: "administrative", type: "city", name: "Milwaukee", state: "Wisconsin", country: "United States", extent: [-88.07, 43.19, -87.84, 42.92] } };

test("county, state, region and country results are areas; cities, towns and addresses are not", () => {
  assert.equal(isAreaPlace(placeFromNominatim(nomCounty)), true);
  assert.equal(isAreaPlace(placeFromPhoton(phCounty)), true);
  assert.equal(isAreaPlace(placeFromNominatim(nomChicago)), false, "Chicago is a boundary relation too, but a city");
  assert.equal(isAreaPlace(placeFromPhoton(phCity)), false);
  assert.equal(isAreaPlace({ name: "Wisconsin", type: "Region", lat: 44, lon: -90 }), true, "Open-Meteo ADM1");
  assert.equal(isAreaPlace({ name: "Cook", type: "County", lat: 41.8, lon: -87.6 }), true);
  assert.equal(isAreaPlace({ name: "Berlin", type: "Capital", lat: 52.5, lon: 13.4 }), false);
  assert.equal(isAreaPlace({ name: "Some Pub", type: "Pub", osmKey: "amenity", osmValue: "pub", addrType: "amenity", lat: 1, lon: 1, bbox: [0, 0, 0.001, 0.001] }), false);
  assert.equal(isAreaPlace({ name: "Big Park", type: "Park", osmKey: "leisure", osmValue: "park", lat: 40, lon: -100, bbox: [-100.5, 39.4, -99.4, 40.5] }), true, "large bbox");
  assert.equal(isAreaPlace(null), false);
});

test("bbox span is in degrees of the longer side (longitude shrinks with latitude)", () => {
  assert.ok(Math.abs(bboxSpan([0, 0, 1, 0.5], 0) - 1) < 1e-9);
  assert.ok(bboxSpan([0, 60, 1, 60.2], 60) < 0.51);
  assert.equal(bboxSpan(null), 0);
});

test("county name → its usual seat's name and a search for it", () => {
  const p = placeFromNominatim(nomCounty);
  assert.equal(areaRootName(p), "Milwaukee");
  assert.equal(areaCityQuery(p), "Milwaukee, Wisconsin, United States");
  assert.equal(areaRootName({ name: "Wisconsin" }), null);
  assert.equal(areaRootName({ name: "County of Cork" }), "Cork");
});

test("the main city is a city-like result with the same name inside the county", () => {
  const p = placeFromNominatim(nomCounty);
  const inside = { name: "Milwaukee", lat: 43.0389, lon: -87.9065, type: "City", addrType: "city" };
  const outside = { name: "Milwaukee", lat: 45.5, lon: -122.6, type: "City", addrType: "city" };
  const shop = { name: "Milwaukee", lat: 43.05, lon: -87.9, type: "Shop", osmKey: "shop", osmValue: "tools" };
  assert.equal(pickMainCity(p, [shop, outside, inside]), inside);
  assert.equal(pickMainCity(p, [shop, outside]), null);
  assert.equal(pickMainCity({ name: "Wisconsin" }, [inside]), null);
});

test("snapping skips ferry edges (by edge use or by name) and takes the closest road point", () => {
  const ferry = { correlated_lat: 43.0166, correlated_lon: -87.8042, edge_info: { names: ["Milwaukee - Muskegon Ferry"] }, edge: { classification: { use: "ferry" } } };
  const namedFerry = { correlated_lat: 43.01, correlated_lon: -87.8, edge_info: { names: ["Lake Express Ferry"] }, edge: {} };
  const far = { correlated_lat: 43.2, correlated_lon: -87.9, edge_info: { names: ["Far Road"] }, edge: { classification: { use: "road" } } };
  const near = { correlated_lat: 43.0, correlated_lon: -87.9, edge_info: { names: ["Lincoln Memorial Drive"] }, edge: { classification: { use: "road" } } };
  const from = { lat: 43.018, lon: -87.58 };
  assert.deepEqual(pickLandPoint([{ edges: [ferry, namedFerry] }, { edges: [far] }, { edges: [near] }], from), { lat: 43.0, lon: -87.9 });
  assert.equal(pickLandPoint([{ edges: [ferry] }], from), null);
  assert.equal(pickLandPoint({}, from), null);
  assert.equal(pickLandPoint(null, from), null);
});

test("probe ring: the centre plus 16 points around it", () => {
  const r = probeRing(43, -87.8);
  assert.equal(r.length, 17);
  assert.deepEqual(r[0], { lat: 43, lon: -87.8 });
  assert.ok(r.every((p) => isFinite(p.lat) && isFinite(p.lon)));
  assert.ok(Math.abs(r[1].lat - (43 + 5 / 111.32)) < 1e-4, "north of the centre at 5 km");
});

test("hint wording", () => {
  const p = { name: "Milwaukee County" };
  assert.equal(areaHint(p, null), "Using the center of Milwaukee County. Pick a street address for a better route.");
  assert.equal(areaHint(p, { name: "Milwaukee" }), "Using Milwaukee, the main city of Milwaukee County. Pick a street address for a better route.");
});
