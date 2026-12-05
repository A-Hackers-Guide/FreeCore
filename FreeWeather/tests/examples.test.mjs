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
