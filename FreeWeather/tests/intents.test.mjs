// Cross-app actions in FreeWeather: launch routes from other apps
// (#/?lat=&lon=&day=, #/?q=), and the "Plan outdoor event" / "Open on map"
// cards.   node --test FreeWeather/tests/intents.test.mjs
process.env.TZ = "Europe/London";
import test from "node:test";
import assert from "node:assert/strict";
import { parseHashLaunch, calDay, launchDayIndex, searchTries } from "../safe.js";
import { bestOutdoorHour, outdoorPlanCard, localParts, weatherCard } from "../msgcard.js";
import { actionsFor, actionFor, routes } from "../../core/intents.js";
import { readInvite } from "../../FreeNotes/msgcard.js";
import { placeFromLink } from "../../FreeMaps/msgcard.js";

test("launch routes: place + day, search + day; anything odd is ignored", () => {
  assert.deepEqual(parseHashLaunch("#/?lat=48.8566&lon=2.3522&name=Paris&day=2026-12-07"), { place: { lat: 48.8566, lon: 2.3522, name: "Paris" }, day: "2026-12-07" });
  assert.deepEqual(parseHashLaunch("#/?q=Hyde%20Park&day=2026-12-07"), { search: "Hyde Park", day: "2026-12-07" });
  assert.deepEqual(parseHashLaunch("#/?q=Rome&day=2026-02-30"), { search: "Rome" });
  for (const h of ["#/?q=", "#/?q=%20", "#/?name=London", "#/?lat=91&lon=0", "#/radar", "", null]) assert.equal(parseHashLaunch(h), null, String(h));
  assert.equal(calDay("2026-12-07"), "2026-12-07");
  for (const d of ["2026-12-7", "2026-00-01", "x", 5, null]) assert.equal(calDay(d), "");
  const now = new Date(2026, 11, 4, 23, 30);
  assert.equal(launchDayIndex("2026-12-04", now), 0);
  assert.equal(launchDayIndex("2026-12-19", now), 15);
  assert.equal(launchDayIndex("2026-12-20", now), -1);
  assert.equal(launchDayIndex("2026-12-03", now), -1);
});

// A two-day forecast in UTC: day 0 rains in the morning, dry at 15:00.
const T0 = Date.UTC(2099, 0, 1) / 1000;
const hours = Array.from({ length: 48 }, (_, i) => T0 + i * 3600);
const fc = { timezone: "UTC", daily: { time: [T0, T0 + 86400] }, hourly: { time: hours,
  precipitation_probability: hours.map((_, i) => (i % 24 === 15 ? 0 : 80)), weather_code: hours.map((_, i) => (i % 24 === 15 ? 1 : 61)), temperature_2m: hours.map(() => 18) } };
const place = { name: "Test Town", lat: 10.5, lon: 20.25 };

test("bestOutdoorHour / outdoorPlanCard -> a FreeNotes draft at that hour", () => {
  assert.deepEqual(localParts(T0 + 3600 * 15, "UTC"), { day: "2099-01-01", hour: 15 });
  assert.deepEqual(bestOutdoorHour(fc, 0), { day: "2099-01-01", hour: 15 });
  assert.deepEqual(bestOutdoorHour(fc, 1), { day: "2099-01-02", hour: 15 });
  for (const d of [-1, 2, NaN, "0x"]) assert.equal(bestOutdoorHour(fc, d), null);
  assert.equal(bestOutdoorHour({}, 0), null);
  const c = outdoorPlanCard(place, fc, 0);
  assert.deepEqual(c.data, { day: "2099-01-01", hour: 15 });
  const plan = actionFor(c, "notes:plan");
  const inv = readInvite(plan.route.split("?new=")[1]);
  assert.equal(inv.start, "2099-01-01T15:00");
  assert.equal(inv.end, "2099-01-01T16:00");
  assert.equal(inv.where, "Test Town");
  assert.ok(plan.url.startsWith("/FreeCore/FreeNotes/#/calendar?new="));
  assert.equal(outdoorPlanCard({ name: "x", lat: 999, lon: 0 }, fc, 0), null);
});

test("Open on map: coordinates and the place name land on that spot in FreeMaps", () => {
  const a = actionsFor(weatherCard(place)).find((x) => x.id === "maps:show");
  assert.ok(a.url.startsWith("/FreeCore/FreeMaps/#/@"));
  const r = a.route.slice(2), p = placeFromLink(r.split("?")[0], Object.fromEntries(new URLSearchParams(r.split("?")[1] || "")));
  assert.equal(p.lat, 10.5); assert.equal(p.lon, 20.25); assert.equal(p.q, "Test Town");
  assert.equal(routes.weatherAt({ lat: 10.5, lon: 20.25, name: "Test Town" }), "#/?lat=10.5000&lon=20.2500&name=Test%20Town");
});

test("a looked-up name falls back from an address to its town (event 'where')", () => {
  assert.deepEqual(searchTries("Hyde Park, London"), ["Hyde Park, London", "London"]);
  assert.deepEqual(searchTries("Cafe Uno, 12 High St, Bath, UK"), ["Cafe Uno, 12 High St, Bath, UK", "12 High St, Bath, UK", "Bath, UK", "UK"]);
  assert.deepEqual(searchTries("Paris"), ["Paris"]);
  assert.deepEqual(searchTries(""), []);
  assert.deepEqual(searchTries(null), []);
  assert.ok(searchTries("a,".repeat(60)).length <= 4);
});
