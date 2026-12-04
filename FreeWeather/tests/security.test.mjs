// Security tests for FreeWeather (audit 2026-12): restored backups, service
// answers, launch links, CSV export and the tile cache. Run:
//   node --test tests/security.test.mjs
// Every test failed before its fix (a hang, a throw, markup or a remote
// address getting through, junk coordinates on the wire). Each one imports
// what it needs on its own, so one missing fix fails only its own test.
// No real network: fetch is replaced by a stub that records every address.
import test from "node:test";
import assert from "node:assert/strict";
import { Worker, isMainThread, workerData, parentPort } from "node:worker_threads";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { installFakeDom, fakeIndexedDB, fakeStorage } from "../../tools/fake-dom.mjs";

const HERE = new URL("../", import.meta.url);
const EVIL = "https://evil.example/x.png";

/* --------------------------------------------------- worker side (hangs) */
// The radar map test runs in a worker so a hang fails the test (it used to
// loop forever on a restored place with an absurd longitude).
if (!isMainThread) {
  installFakeDom({ url: "https://example.test/FreeCore/FreeWeather/" });
  globalThis.indexedDB = fakeIndexedDB();
  const { TileMap } = await import(new URL("radar.js", HERE));
  const el = document.createElement("div");
  globalThis.cancelAnimationFrame ||= clearTimeout;
  el.insertBefore ||= function (n) { this.append(n); return n; };
  Object.assign(el, { clientWidth: 1280, clientHeight: 800, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) });
  const { lat, lon } = workerData;
  const map = new TileMap(el, { lat, lon, zoom: 7 });
  map.addLayer({ id: "base", url: (z, x, y) => `t/${z}/${x}/${y}` });
  map._render(true);
  map.setView(lat, lon, 7);
  map._render(true);
  parentPort.postMessage({ tiles: map.layers[0].tiles.size, x: map.x, y: map.y });
} else {
  installFakeDom({ url: "https://example.test/FreeCore/FreeWeather/" });
  globalThis.indexedDB = fakeIndexedDB();
}

const inWorker = (data, ms = 4000) => new Promise((resolve, reject) => {
  const w = new Worker(new URL(import.meta.url), { workerData: data });
  const t = setTimeout(() => { w.terminate(); reject(new Error(`still running after ${ms} ms (hang)`)); }, ms);
  w.once("message", (m) => { clearTimeout(t); w.terminate(); resolve(m); });
  w.once("error", (e) => { clearTimeout(t); reject(e); });
});

// Every fetch is recorded and answered from `answers` (url test → JSON).
const calls = [];
let answers = [];
globalThis.fetch = async (url) => {
  calls.push(String(url));
  const a = answers.find(([re]) => re.test(String(url)));
  if (!a) return new Response("{}", { status: 404 });
  return new Response(JSON.stringify(a[1]), { status: 200, headers: { "content-type": "application/json" } });
};

// A value that throws when turned into a string, like {toString: 1} in a backup.
const BOOM = { toString: 1 };
const restore = (rec) => {
  const s = fakeStorage();
  for (const [k, v] of Object.entries(rec)) s.setItem("freeweather." + k, JSON.stringify(v));
  globalThis.localStorage = s;
};
const isPlain = (s) => typeof s === "string" && !/[<>]/.test(s) && !s.includes("url(");
const validPlace = (p) => typeof p.name === "string" && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && /^[\w.:,+-]{1,64}$/.test(p.id);

/* ------------------------------------------------------- restored places */

test("restored places: names are text, coordinates real, junk dropped", async () => {
  restore({
    places: [
      { id: "a", name: { style: `background:url(${EVIL})` }, lat: 10, lon: 20 },
      { id: "b", name: { html: `<img src=${EVIL}>` }, lat: 11, lon: 21 },
      { id: "c", name: BOOM, admin: BOOM, country: ["x"], lat: 12, lon: 22 },
      { id: "d", name: "Far", lat: 45, lon: 1e300 },
      { id: "e", name: "Text lat", lat: "1e999", lon: 5 },
      { id: "<img src=x>", name: "Bad id", lat: 1, lon: 1 },
      "string", null, 42,
      { id: "ok", name: "Good place", lat: 51.5, lon: -0.12, tz: "Europe/London" },
    ],
    gps: { name: { style: "x" }, lat: 1e300, lon: 0 },
    current: { id: "ok" },
  });
  const { store } = await import(new URL("wx.js", HERE));
  const list = store.get("places", []);
  assert.ok(list.length >= 1 && list.length <= 5, "kept " + list.length);
  for (const p of list) {
    assert.ok(validPlace(p), JSON.stringify(p));
    assert.ok(isPlain(p.name) && isPlain(p.admin) && isPlain(p.country));
    assert.doesNotThrow(() => "Weather in " + p.name + p.admin + p.country);
  }
  assert.ok(list.some((p) => p.name === "Good place" && p.tz === "Europe/London"));
  assert.ok(!list.some((p) => p.lon === 1e300 || p.name === "Far"), "a place with an absurd longitude is dropped, not wrapped");
  assert.equal(store.get("gps", null), null);
  assert.equal(store.get("current", null), null);
  // The places module reads through the same cleaned store.
  const places = await import(new URL("places.js", HERE));
  for (const p of places.all()) assert.ok(validPlace(p) && typeof p.name === "string");
});

test("restored settings and records keep only known shapes", async () => {
  restore({
    units: { temp: { x: 1 }, wind: "<b>", rain: "in", __proto__: { polluted: 1 } },
    trips: [{ id: "t", name: BOOM, place: { id: "p", name: "P", lat: 1, lon: 1 }, from: "2026-01-01", to: "x" }, "junk"],
    plants: [{ id: "p", name: { html: "<style>*{}</style>" }, type: "<x>", cold: 1e300 }],
    customActs: [{ id: "c", name: BOOM, light: "<script>", tmin: "1e999" }],
    rules: Array.from({ length: 500 }, () => ({ name: BOOM })),
    commute: { out: "25:99", back: { x: 1 }, mode: "<x>" },
    skin: { type: 99, spf: "<x>" },
    allergies: ["__proto__", "constructor", { x: 1 }],
    summits: { "__proto__": 1, "<img>": 5, "10.000,20.000": 1e300 },
    chartRange: "<img>", mapLayer: "javascript:x", voice: BOOM, morning: "<x>", week: { x: 1 },
    scene: "yes", useGps: { x: 1 }, indoor: 1e300, radarSpeed: 1e9,
  });
  const { store } = await import(new URL("wx.js", HERE));
  const u = store.get("units", {});
  for (const v of Object.values(u)) assert.ok(typeof v === "string" && /^[\w/-]{1,10}$/.test(v), JSON.stringify(u));
  assert.equal({}.polluted, undefined);
  for (const k of ["trips", "plants", "customActs"]) {
    const v = store.get(k, []);
    assert.ok(Array.isArray(v));
    assert.doesNotThrow(() => JSON.stringify(v) + v.map((x) => "" + x.name).join(""), k);
    for (const x of v) if ("name" in x) assert.ok(isPlain(x.name), k + ": " + JSON.stringify(x.name));
  }
  assert.ok(store.get("rules", []).length <= 40);
  const { normalizeRule } = await import(new URL("rules.js", HERE));
  const r = normalizeRule({ id: "<img>", name: BOOM, value: BOOM }, "r0");
  assert.equal(r.id, "r0");
  assert.equal(typeof r.name, "string");
  assert.ok(Number.isFinite(r.value));
  const c = store.get("commute", null);
  assert.ok(c == null || (/^\d\d:\d\d$/.test(c.out) && ["walk", "bike", "car", "transit"].includes(c.mode)), JSON.stringify(c));
  const s = store.get("skin", null);
  assert.ok(s == null || (s.type >= 1 && s.type <= 6), JSON.stringify(s));
  assert.deepEqual(store.get("allergies", []), []);
  const sm = store.get("summits", {});
  assert.deepEqual(Object.keys(sm), ["10.000,20.000"]);
  assert.ok(sm["10.000,20.000"] <= 9000);
  assert.equal(store.get("chartRange", "48h"), "48h");
  assert.equal(store.get("mapLayer", "wind"), "wind");
  assert.equal(store.get("voice", "plain"), "plain");
  assert.equal(store.get("morning", null), null);
  assert.equal(store.get("week", "auto"), "auto");
  assert.equal(store.get("scene", true), true);
  assert.equal(store.get("useGps", true), true);
  const indoor = store.get("indoor", 20);
  assert.ok(indoor >= 10 && indoor <= 30, String(indoor));
  assert.equal(store.get("radarSpeed", 1), 1);
});

test("radar map: a restored place with an absurd longitude doesn't hang", async () => {
  for (const [lat, lon] of [[45, 1e300], [45, -1e300], [1e300, 5]]) {
    const r = await inWorker({ lat, lon });
    assert.ok(r.tiles > 0 && r.tiles < 200, JSON.stringify(r));
    assert.ok(r.x >= 0 && r.x <= 1 && r.y >= 0 && r.y <= 1, JSON.stringify(r));
  }
});

/* ---------------------------------------------------------- service answers */

test("junk coordinates never go on the wire", async () => {
  const api = await import(new URL("api.js", HERE));
  calls.length = 0;
  for (const p of [{ id: "x1", lat: NaN, lon: 0 }, { id: "x2", lat: 10, lon: 1e300 }, { id: "x3", lat: "1e999", lon: 0 }, { id: "x4", lat: BOOM, lon: 0 }]) {
    await assert.rejects(api.forecast(p));
    await assert.rejects(api.air(p));
    const n = await api.nwsAlerts(p).catch(() => ({ v: [] }));
    assert.deepEqual(n.v, []);
  }
  const many = await api.briefMany([{ id: "bad", lat: NaN, lon: NaN }]);
  assert.equal(many.size, 0);
  const rev = await api.reverse(NaN, 1e300);
  assert.equal(rev.name, "");
  assert.deepEqual(calls, [], "no request was sent: " + calls.join(" "));
});

test("official alerts: service text stays plain and capped", async () => {
  const api = await import(new URL("api.js", HERE));
  answers = [[/api\.weather\.gov/, { features: [
    { properties: { id: "1", event: { html: "<img src=x>" }, severity: "Severe", headline: "H", description: "x".repeat(200000), areaDesc: ["a"] } },
    { properties: { id: { x: 1 }, event: "Flood Warning", severity: BOOM, headline: BOOM, description: BOOM, instruction: "Go up", areaDesc: "Area\u202Eevil", onset: BOOM } },
    ...Array.from({ length: 300 }, (_, i) => ({ properties: { id: "n" + i, event: "Wind Advisory" } })),
    null, "x",
  ] }]];
  const r = await api.nwsAlerts({ id: "us1", lat: 40, lon: -100 }, { force: true });
  assert.ok(r.v.length >= 1 && r.v.length <= 50, "alerts kept: " + r.v.length);
  for (const a of r.v) {
    for (const k of ["id", "title", "text", "detail", "area", "level"]) assert.equal(typeof a[k], "string", k);
    assert.ok(a.detail.length <= 12000 && a.text.length <= 400 && a.area.length <= 600);
    assert.ok(!a.area.includes("\u202E"));
    assert.ok(["severe", "warning", "advisory"].includes(a.level));
  }
});

test("place search and reverse lookup answers are cleaned", async () => {
  const api = await import(new URL("api.js", HERE));
  answers = [
    [/geocoding-api/, { results: [
      { id: 1, name: { style: `background:url(${EVIL})` }, latitude: 10, longitude: 20, country_code: "<x>" },
      { id: 2, name: "Nowhere", latitude: 500, longitude: 0 },
      { id: 3, name: "Fine", admin1: BOOM, latitude: 48.85, longitude: 2.35, timezone: "Europe/Paris", country_code: "fr" },
      ...Array.from({ length: 100 }, (_, i) => ({ id: 10 + i, name: "N" + i, latitude: 1, longitude: 1 })),
    ] }],
    [/reverse/, { address: { city: { html: "<img>" }, town: "Town", country_code: "<script>", state: BOOM }, name: BOOM }],
  ];
  const hits = await api.searchPlaces("x");
  assert.ok(hits.length <= 20);
  for (const p of hits) assert.ok(validPlace(p) && isPlain(p.name) && isPlain(p.admin), JSON.stringify(p));
  assert.ok(!hits.some((p) => p.name === "Nowhere"));
  assert.ok(hits.some((p) => p.name === "Fine" && p.cc === "FR"));
  const rv = await api.reverse(48.85, 2.35);
  assert.deepEqual(rv, { name: "Town", admin: "", country: "", cc: "" });
});

test("radar: frames only from the radar tile server", async () => {
  const api = await import(new URL("api.js", HERE));
  answers = [[/weather-maps\.json/, { host: "https://evil.example", radar: { past: [{ time: 1, path: "/v2/radar/abc" }] } }]];
  await assert.rejects(api.radarIndex(), "an index naming another host is refused");
  calls.length = 0;
  await assert.rejects(api.radarPixels("https://evil.example", "/v2/radar/abc", 6, 1, 1));
  await assert.rejects(api.radarPixels("https://tilecache.rainviewer.com", "/../../x?", 6, 1, 1));
  await assert.rejects(api.radarPixels("https://tilecache.rainviewer.com", "/v2/radar/abc", 6, 1e9, 1));
  assert.deepEqual(calls, [], calls.join(" "));
});

test("storms: level, text and link are safe to show", async () => {
  const api = await import(new URL("api.js", HERE));
  answers = [[/gdacs/, { features: [
    { geometry: { coordinates: [20, 10] }, properties: { eventid: 1, episodeid: 2, eventname: { html: "<img>" }, alertlevel: "Red\"><img src=x>", description: "x".repeat(50000),
      url: { report: "javascript:alert(1)" }, affectedcountries: [{ countryname: BOOM }, { countryname: "Here" }] } },
    { geometry: { coordinates: [1e300, 10] }, properties: { eventid: 3 } },
    { geometry: { coordinates: [30, 15] }, properties: { eventid: 4, eventname: "Ok", alertlevel: "Orange", url: { report: "https://example.org/r" } } },
  ] }]];
  const r = await api.tropical({ force: true });
  assert.equal(r.v.length, 2);
  for (const s of r.v) {
    assert.ok(["green", "orange", "red"].includes(s.level), s.level);
    assert.ok(isPlain(s.name) && s.text.length <= 400);
    assert.ok(s.link === "" || /^https?:\/\//.test(s.link), s.link);
    for (const c of s.countries) assert.equal(typeof c, "string");
  }
  assert.equal(r.v[1].link, "https://example.org/r");
});

/* -------------------------------------------------------------- links */

test("launch links: coordinates refused when out of range, names cleaned, text capped", async () => {
  const { parseLaunch } = await import(new URL("safe.js", HERE));
  assert.equal(parseLaunch("?lat=95&lon=10"), null);
  assert.equal(parseLaunch("?lat=10&lon=1e300"), null);
  assert.equal(parseLaunch("?lat=NaN&lon=1"), null);
  assert.equal(parseLaunch("?lat=0x10&lon=1"), null);
  const p = parseLaunch("?lat=10.5&lon=20.25&name=%3Cimg%20src%3Dx%3E%E2%80%AEevil" + "a".repeat(500));
  assert.equal(p.place.lat, 10.5);
  assert.ok(p.place.name.length <= 120 && !p.place.name.includes("\u202E"));
  const t0 = performance.now();
  const s = parseLaunch("?text=" + "9".repeat(200000) + ".1,");
  assert.ok(performance.now() - t0 < 200);
  assert.ok(s == null || (s.search || "").length <= 80);
  // app.js uses parseLaunch instead of reading the query itself.
  const app = readFileSync(new URL("app.js", HERE), "utf8");
  assert.match(app, /parseLaunch\(location\.search\)/);
});

/* ---------------------------------------------------------------- CSV */

test("CSV: names that look like formulas stay text", async () => {
  const { cell } = await import(new URL("csv.js", HERE));
  for (const s of ["=HYPERLINK(\"https://evil.example\",\"x\")", "+1+1", "-2+3", "@SUM(A1)", "\t=1", "\r=1"]) {
    const c = cell(s);
    assert.ok(/^"?'/.test(c), s + " → " + c);
  }
  assert.equal(cell(-3), "-3");
  assert.equal(cell("Paris"), "Paris");
});

/* ------------------------------------------------------- service worker */

test("tiles use CORS; the worker drops old opaque tiles and lists safe.js", async () => {
  for (const f of ["radar.js", "maps.js"]) {
    const src = readFileSync(new URL(f, HERE), "utf8");
    const layers = src.match(/map\.addLayer\(\{[^\n]*\}\)/g) || [];
    assert.ok(layers.length >= 2, f);
    for (const l of layers) assert.match(l, /cors: true/, f + ": " + l.slice(0, 60));
  }
  const sw = readFileSync(new URL("sw.js", HERE), "utf8");
  assert.match(sw, /"safe\.js"/);
  assert.doesNotMatch(sw, /opaque:\s*\d/, "no opaque opt-in needed");
  // Run sw.js with a fake cache: the activate step removes opaque entries.
  const entries = new Map([["https://tile.openstreetmap.org/1/0/0.png", { type: "opaque" }], ["https://tile.openstreetmap.org/1/1/0.png", { type: "cors" }]]);
  const listeners = {};
  const cache = { keys: async () => [...entries.keys()], match: async (k) => entries.get(k), delete: async (k) => entries.delete(k), addAll: async () => {}, put: async () => {} };
  const ctx = {
    self: null, location: { href: "https://example.test/FreeCore/FreeWeather/sw.js" }, URL,
    caches: { open: async () => cache, keys: async () => [], delete: async () => true, match: async () => undefined },
    addEventListener: (t, f) => (listeners[t] ||= []).push(f), clients: { claim: async () => {} }, skipWaiting: () => {},
  };
  ctx.self = ctx;
  ctx.importScripts = (p) => vm.runInContext(readFileSync(new URL(p, new URL("sw.js", HERE)), "utf8"), ctx);
  vm.createContext(ctx);
  vm.runInContext(sw, ctx);
  const waits = [];
  for (const f of listeners.activate || []) f({ waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  assert.deepEqual([...entries.keys()], ["https://tile.openstreetmap.org/1/1/0.png"]);
});
