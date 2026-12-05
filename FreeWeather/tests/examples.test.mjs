// The welcome screen's "Try Reykjavík, Tokyo, Chamonix" links used to only type
// the name into the search box, leaving a long list to pick from. They now open
// the most populated match's forecast directly (Today then offers "Save place").
//   node --test FreeWeather/tests/examples.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { topMatch, cleanSearchHit } from "../safe.js";

// Shaped like the geocoder's answer for "Tokyo" (trimmed).
const TOKYO = [
  { id: 1850147, name: "Tokyo", latitude: 35.69, longitude: 139.69, country_code: "JP", country: "Japan", admin1: "Tokyo", population: 9733276, timezone: "Asia/Tokyo" },
  { id: 2087894, name: "Tokyo", latitude: -8.1, longitude: 146.6, country_code: "PG", country: "Papua New Guinea", timezone: "Pacific/Port_Moresby" },
  { id: 9, name: "Tokyo Hill", latitude: 40.1, longitude: -75.1, country_code: "US", country: "United States", timezone: "America/New_York" },
].map(cleanSearchHit);

test("picks the most populated hit", () => {
  assert.equal(topMatch(TOKYO).cc, "JP");
  assert.equal(topMatch([...TOKYO].reverse()).cc, "JP", "regardless of order");
});

test("ties (no population data) keep the search service's order", () => {
  const hits = TOKYO.slice(1);
  assert.equal(topMatch(hits).cc, "PG");
});

test("nothing usable -> null", () => {
  assert.equal(topMatch([]), null);
  assert.equal(topMatch(null), null);
  assert.equal(topMatch([{ name: "x" }, null, "Tokyo"]), null);
});

test("the welcome examples open the place instead of filling the search box", () => {
  const src = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const welcome = src.slice(src.indexOf("function welcome()"), src.indexOf("function openExample"));
  assert.match(welcome, /onclick: \(e\) => openExample\(n, e\.currentTarget\)/);
  assert.ok(!/inp\.value = n/.test(welcome), "no longer just types the name");
  const fn = src.slice(src.indexOf("async function openExample"), src.indexOf("/* ---------------------------------------------------------- first run */"));
  assert.match(fn, /topMatch\(await searchPlaces\(name, ctl\.signal\)\)/);
  assert.match(fn, /places\.setTemp\(p\);\s*go\("#\/"\)/, "opened as a temporary place, so Today shows Save place");
  const home = readFileSync(new URL("../home.js", import.meta.url), "utf8");
  assert.match(home, /if \(place\.temp\)[^\n]*Save place/);
});

/* ---- QA round: a feature hit ("Milwaukee Dam") is saved under its city or town name ---- */
import { featureCityName, isFeatureHit, cleanSearchHits } from "../safe.js";

const MKE = { id: 5263045, name: "Milwaukee", latitude: 43.0389, longitude: -87.9065, feature_code: "PPLA2", country_code: "US", country: "United States", admin1: "Wisconsin", admin2: "Milwaukee County", population: 594833, timezone: "America/Chicago" };
const MKE_DAM = { id: 5263046, name: "Milwaukee Dam", latitude: 43.0504, longitude: -87.9, feature_code: "DAM", country_code: "US", country: "United States", admin1: "Wisconsin", admin2: "Milwaukee County", timezone: "America/Chicago" };

test("feature hits take their city name; real places are untouched", () => {
  assert.equal(isFeatureHit(MKE_DAM), true); assert.equal(isFeatureHit(MKE), false); assert.equal(isFeatureHit({ name: "x" }), false);
  assert.equal(featureCityName(MKE_DAM), "Milwaukee");
  assert.equal(cleanSearchHit(MKE_DAM).name, "Milwaukee");
  assert.equal(cleanSearchHit(MKE).name, "Milwaukee");
  // stripped name that is not a named area stays as the feature's own name
  assert.equal(featureCityName({ name: "Hoover Dam", feature_code: "DAM", admin1: "Nevada", admin2: "Clark County" }), "Hoover Dam");
  // a municipality in the answer wins when the name can't be reduced
  assert.equal(featureCityName({ name: "Old Mill", feature_code: "MLL", admin1: "Ohio", admin2: "Lake County", admin3: "Painesville" }), "Painesville");
  assert.equal(featureCityName({ name: "Lake Michigan", feature_code: "LK", admin1: "Illinois" }), "Lake Michigan");
});

test("search answers list places first and drop a feature that would duplicate a place", () => {
  const r = cleanSearchHits([MKE_DAM, { ...MKE_DAM, id: 7, name: "Milwaukee Airport", feature_code: "AIRP" }, MKE, { id: 8, name: "Milwaukie", latitude: 45.4, longitude: -122.6, feature_code: "PPL", country_code: "US", admin1: "Oregon" }]);
  assert.deepEqual(r.map((p) => p.name + "|" + p.admin), ["Milwaukee|Wisconsin", "Milwaukie|Oregon"], "both features reduce to the existing Milwaukee, so only the place remains");
  assert.deepEqual(cleanSearchHits(null), []);
  const only = cleanSearchHits([MKE_DAM]);
  assert.equal(only.length, 1); assert.equal(only[0].name, "Milwaukee", "a lone feature is still offered, under the city name");
  assert.equal(topMatch(cleanSearchHits([MKE_DAM, MKE])).id, "g5263045");
});
