// Tests for offpack.js (offline area packs) and terrain.js maths. Run:  node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { classify, buildPack, searchPois, bboxKm2, KINDS } from "../offpack.js";
import { contourSegments, slopeGrid, contourInterval, demTilesFor } from "../terrain.js";

const toPlace = (el) => ({ id: "osm:" + el.type[0].toUpperCase() + el.id, name: el.tags.name, lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon,
  type: el.tags.amenity || el.tags.shop || "Place", icon: "place", osm: el.type[0].toUpperCase() + el.id, address: "" });

test("classify OSM tags", () => {
  assert.equal(classify({ highway: "motorway_link" }), "motorway");
  assert.equal(classify({ highway: "residential" }), "minor");
  assert.equal(classify({ highway: "footway" }), "path");
  assert.equal(classify({ highway: "bus_guideway" }), null);
  assert.equal(classify({ railway: "tram" }), "rail");
  assert.equal(classify({ railway: "abandoned" }), null);
  assert.equal(classify({ waterway: "stream" }), "stream");
  assert.equal(classify({ natural: "water" }), "water");
  assert.equal(classify({ landuse: "forest" }), "wood");
  assert.equal(classify({ leisure: "park" }), "park");
  assert.equal(classify({ building: "yes" }), null);
  for (const k of Object.keys(KINDS)) assert.ok(typeof KINDS[k].z === "number");
});

test("buildPack makes compact ways, places and POIs", () => {
  const j = { elements: [
    { type: "way", id: 1, tags: { highway: "primary", name: "Main Street" }, geometry: [{ lat: 1, lon: 2 }, { lat: 1.001, lon: 2.002 }] },
    { type: "way", id: 2, tags: { natural: "water" }, geometry: [{ lat: 1, lon: 2 }, { lat: 1.001, lon: 2 }, { lat: 1.001, lon: 2.001 }, { lat: 1, lon: 2 }] },
    { type: "way", id: 3, tags: { building: "yes" }, geometry: [{ lat: 1, lon: 2 }, { lat: 1.001, lon: 2 }] },
    { type: "node", id: 4, lat: 1.0005, lon: 2.0005, tags: { place: "village", name: "Smallville" } },
    { type: "node", id: 5, lat: 1.0002, lon: 2.0003, tags: { amenity: "cafe", name: "Café Crème", opening_hours: "Mo-Su 08:00-18:00", fixme: "x" } },
    { type: "way", id: 6, center: { lat: 1.0007, lon: 2.0001 }, tags: { shop: "bakery", name: "Bread & Co" } },
  ] };
  const p = buildPack(j, [2, 1, 2.01, 1.01], toPlace);
  assert.equal(p.ways.length, 2);
  assert.equal(p.ways[0].k, "water"); // areas sorted first
  const road = p.ways.find((w) => w.k === "primary");
  assert.equal(road.n, "Main Street");
  assert.ok(road.c instanceof Float32Array);
  assert.equal(road.c.length, 4);
  assert.deepEqual(road.b.map((v) => +v.toFixed(3)), [2, 1, 2.002, 1.001]);
  assert.equal(p.places.length, 1);
  assert.equal(p.pois.length, 2);
  const cafe = p.pois.find((x) => x.name === "Café Crème");
  assert.equal(cafe.tags.opening_hours, "Mo-Su 08:00-18:00");
  assert.equal(cafe.tags.fixme, undefined);
  assert.deepEqual(p.counts, { ways: 2, places: 1, pois: 2 });
});

test("searchPois: accents, all words, nearest first", () => {
  const list = [
    { name: "Café Crème", type: "Café", lat: 1, lon: 2, tags: { amenity: "cafe" } },
    { name: "Cafe Noir", type: "Café", lat: 1.5, lon: 2, tags: { amenity: "cafe" } },
    { name: "Le Coin", type: "Restaurant", lat: 1, lon: 2, tags: { amenity: "restaurant", cuisine: "french" } },
  ];
  const r = searchPois(list, "cafe", [2, 1.4]);
  assert.deepEqual(r.map((p) => p.name), ["Cafe Noir", "Café Crème"]);
  assert.deepEqual(searchPois(list, "french").map((p) => p.name), ["Le Coin"]);
  assert.deepEqual(searchPois(list, "creme cafe").map((p) => p.name), ["Café Crème"]);
  assert.deepEqual(searchPois(list, ""), []);
});

test("bbox area", () => {
  const a = bboxKm2([2.3, 48.85, 2.35, 48.88]);
  assert.ok(a > 10 && a < 13, String(a));
});

test("contour segments with marching squares", () => {
  // a ramp from 0 to 90 m left to right, 10×10
  const w = 10, h = 10, dem = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) dem[y * w + x] = x * 10;
  const segs = contourSegments(dem, w, h, 20);
  const levels = [...new Set(segs.map((s) => s[4]))].sort((a, b) => a - b);
  assert.deepEqual(levels, [20, 40, 60, 80]);
  // the 20 m line is vertical at x = 2
  for (const s of segs.filter((q) => q[4] === 20)) { assert.ok(Math.abs(s[0] - 2) < 1e-6 && Math.abs(s[2] - 2) < 1e-6); }
  assert.equal(contourSegments(new Float32Array(16).fill(5), 4, 4, 10).length, 0);
});

test("slope angle", () => {
  // 45° plane: rises 30 m per 30 m pixel
  const w = 8, h = 8, dem = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) dem[y * w + x] = x * 30;
  const s = slopeGrid(dem, w, h, 30);
  assert.ok(Math.abs(s[3 * w + 3] - 45) < 0.01, String(s[3 * w + 3]));
  const flat = slopeGrid(new Float32Array(16), 4, 4, 30);
  assert.equal(flat[5], 0);
});

test("contour intervals and tile lists", () => {
  assert.equal(contourInterval(15), 10);
  assert.equal(contourInterval(12), 50);
  assert.equal(contourInterval(9), 200);
  const t = demTilesFor([2.3, 48.85, 2.35, 48.88], 12);
  assert.ok(t.length >= 1 && t.length <= 4);
  assert.ok(t.every(([z]) => z === 12));
});
