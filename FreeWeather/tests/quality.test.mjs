// Regression tests for round 5 (quality): time zones / day boundaries / polar
// sun / longitudes (tz.js), unit conversions (units.js), polite retries
// (net.js) and rule evaluation across daylight-saving changes (rules.js).
// Run: node --test FreeWeather/tests/quality.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { offsetAt, offsetFn, localHourAt, localDayNum, localMidnight, atLocal, nextMidnight, localStampAt, dayIndexAt, sunState, sunFor, normLon, lonInto, lonCovers } from "../tz.js";
import * as U from "../units.js";
import { retryDelay, parseRetryAfter, retryable, makeCooldown, ageText } from "../net.js";
import { windowRange, evaluate, due } from "../rules.js";
import { dailyProbability } from "../models.js";

const utc = (y, mo, d, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h, mi) / 1000;
const LONDON = offsetFn({ timezone: "Europe/London", utc_offset_seconds: 0 });

/* ------------------------------------------------------------- offsets */
test("offsetAt: London DST start/end 2026", () => {
  assert.equal(offsetAt(utc(2026, 3, 29, 0, 30), "Europe/London"), 0);
  assert.equal(offsetAt(utc(2026, 3, 29, 1, 30), "Europe/London"), 3600);
  assert.equal(offsetAt(utc(2026, 10, 25, 0, 30), "Europe/London"), 3600);
  assert.equal(offsetAt(utc(2026, 10, 25, 1, 30), "Europe/London"), 0);
});
test("offsetAt: far zones (Chatham 45-minute offsets, Kiritimati +14)", () => {
  assert.equal(offsetAt(utc(2026, 12, 4, 12), "Pacific/Chatham"), 13 * 3600 + 45 * 60); // summer (DST)
  assert.equal(offsetAt(utc(2026, 6, 1, 12), "Pacific/Chatham"), 12 * 3600 + 45 * 60);
  assert.equal(offsetAt(utc(2026, 12, 4, 12), "Pacific/Kiritimati"), 14 * 3600);
});
test("offsetFn: GMT/UTC, missing zone, unknown zone fall back sensibly", () => {
  assert.equal(offsetFn({ timezone: "GMT", utc_offset_seconds: 0 })(utc(2026, 7, 1)), 0);
  assert.equal(offsetFn({ utc_offset_seconds: 3600 })(utc(2026, 7, 1)), 3600);
  assert.equal(offsetFn({ timezone: "Bogus/Nowhere", utc_offset_seconds: 7200 })(utc(2026, 7, 1)), 7200);
  assert.equal(offsetFn(null)(utc(2026, 7, 1)), 0);
});

/* ------------------------------------------------------ day boundaries */
test("local hour and day in a zone far from the device", () => {
  const chat = offsetFn({ timezone: "Pacific/Chatham" });
  const t = utc(2026, 12, 4, 12); // 01:45 on 5 Dec in Chatham
  assert.equal(localHourAt(t, chat), 1);
  assert.equal(localDayNum(t, chat), Math.floor(utc(2026, 12, 5) / 86400));
  assert.equal(localStampAt(t, chat), "2026-12-05 01:45");
  assert.equal(localStampAt(utc(2026, 1, 1, 23, 30), 3600), "2026-01-02 00:30");
  assert.equal(localStampAt(utc(2026, 1, 1, 23, 30), 3600, false), "2026-01-02");
});
test("localMidnight / atLocal / nextMidnight across London DST days (23 h and 25 h)", () => {
  assert.equal(localMidnight(utc(2026, 3, 29, 12), LONDON), utc(2026, 3, 29, 0));
  assert.equal(atLocal(utc(2026, 3, 29, 0), 18, LONDON), utc(2026, 3, 29, 17)); // 18:00 BST
  assert.equal(nextMidnight(utc(2026, 3, 29, 12), LONDON), utc(2026, 3, 29, 23)); // 23-hour day
  assert.equal(localMidnight(utc(2026, 10, 25, 12), LONDON), utc(2026, 10, 24, 23));
  assert.equal(nextMidnight(utc(2026, 10, 25, 12), LONDON), utc(2026, 10, 26, 0)); // 25-hour day
  // Fixed numeric offsets still work.
  assert.equal(localMidnight(utc(2026, 6, 1, 3), -5 * 3600), utc(2026, 5, 31, 5));
});
test("dayIndexAt: inside, before and past the end of a forecast", () => {
  const days = [0, 86400, 172800];
  assert.deepEqual(dayIndexAt(days, 100000), { i: 1, expired: false });
  assert.deepEqual(dayIndexAt(days, -5), { i: 0, expired: false });
  assert.deepEqual(dayIndexAt(days, 300000), { i: 2, expired: true });
  assert.deepEqual(dayIndexAt([], 5), { i: 0, expired: true });
});

/* ------------------------------------------------------------ polar sun */
test("sunState: polar night, midnight sun, normal, unknown", () => {
  assert.equal(sunState(0, 0, 0, 0).kind, "night");
  assert.equal(sunState(0, 86400, 86400, 0).kind, "day");
  const n = sunState(21600, 64800, 43200, 0);
  assert.equal(n.kind, "normal"); assert.equal(n.rise, 21600); assert.equal(n.length, 43200);
  assert.equal(sunState(null, null, null, 0).kind, "unknown");
  assert.equal(sunState(500, 500, null, 500).kind, "night"); // no daylight field, same times
  const dl = { time: [0, 86400], sunrise: [0, 86400 + 3600], sunset: [86400, 86400 + 7200], daylight_duration: [86400, 3600] };
  assert.equal(sunFor(dl, 0).kind, "day");
  assert.equal(sunFor(dl, 1).kind, "normal");
  assert.equal(sunFor(null, 0).kind, "unknown");
});

/* ----------------------------------------------------------- longitude */
test("normLon / lonInto / lonCovers at ±180°", () => {
  assert.equal(normLon(180), -180);
  assert.equal(normLon(-180), -180);
  assert.equal(normLon(190), -170);
  assert.equal(normLon(540), -180);
  assert.equal(normLon(-190), 170);
  assert.ok(Object.is(normLon(-0), 0));
  assert.equal(normLon(179.97), 179.97);
  assert.equal(lonInto(-170, 170, 190), 190);
  assert.equal(lonInto(10, 170, 190), 10); // can't fit: unchanged
  assert.equal(lonInto(-170, -180, 180), -170);
  assert.ok(lonCovers({ lon0: 170, lon1: 190 }, { lon0: -178, lon1: -175 }));
  assert.ok(!lonCovers({ lon0: 170, lon1: 190 }, { lon0: 0, lon1: 5 }));
  assert.ok(lonCovers({ lon0: -180, lon1: 180 }, { lon0: 100, lon1: 300 }));
});

/* --------------------------------------------------------------- units */
const MET = U.resolveUnits("metric"), IMP = U.resolveUnits("imperial");
test("resolveUnits: suite defaults and per-unit overrides", () => {
  assert.deepEqual(IMP, { temp: "f", wind: "mph", precip: "in", pressure: "inhg", dist: "mi" });
  assert.deepEqual(U.resolveUnits("metric", { wind: "kn", temp: "auto" }), { temp: "c", wind: "kn", precip: "mm", pressure: "hpa", dist: "km" });
  assert.equal(U.resolveUnits("imperial", { pressure: "mmhg" }).pressure, "mmhg");
});
test("temperature", () => {
  assert.equal(U.tempVal(100, IMP), 212);
  assert.equal(U.T(-40, IMP), "-40°");
  assert.equal(U.Tu(20, MET), "20°C");
  assert.equal(U.Tu(20, IMP), "68°F");
  assert.equal(U.T(null, MET), "–");
  assert.equal(U.dTemp(10, IMP), 18);
  assert.equal(U.tempUnit(IMP), "°F");
});
test("wind incl. Beaufort and user-entered thresholds", () => {
  assert.equal(U.beaufort(0), 0); assert.equal(U.beaufort(5), 1); assert.equal(U.beaufort(117), 11); assert.equal(U.beaufort(118), 12);
  assert.equal(U.W(36, { wind: "ms" }), "10.0 m/s");
  assert.equal(U.W(100, { wind: "mph" }), "62 mph");
  assert.equal(U.W(100, { wind: "kn" }), "54 kn");
  assert.equal(U.W(50, { wind: "bft" }), "7 Bft");
  assert.equal(U.W(20, MET), "20 km/h");
  assert.ok(Math.abs(U.windFromUser(10, { wind: "mph" }) - 16.09344) < 1e-9);
  assert.equal(U.windFromUser(5, { wind: "bft" }), 34);
  assert.equal(U.windFromUser(20, { wind: "kmh" }), 20);
  assert.equal(U.beaufort(U.windFromUser(6, { wind: "bft" })), 6); // round trip stays in the band
});
test("precipitation and snow", () => {
  assert.equal(U.P(0, IMP), "0 in");
  assert.equal(U.P(25.4, IMP), "1.0 in");
  assert.equal(U.P(1.27, IMP), "0.05 in");
  assert.equal(U.P(4.2, MET), "4.2 mm");
  assert.equal(U.P(12.4, MET), "12 mm");
  assert.equal(U.S(25.4, IMP), "10 in");
  assert.equal(U.S(5, MET), "5.0 cm");
  assert.equal(U.snowUnit(IMP), "in");
});
test("pressure incl. mmHg and changes", () => {
  assert.equal(U.PR(1013.25, MET), "1013 hPa");
  assert.equal(U.PR(1013.25, IMP), "29.92 inHg");
  assert.equal(U.PR(1013.25, { pressure: "mmhg" }), "760 mmHg");
  assert.equal(U.dPress(-1.5, MET), "−1.5 hPa");
  assert.equal(U.dPress(3.386, IMP), "+0.10 inHg");
  assert.equal(U.dPress(0, MET), "0.0 hPa");
  assert.equal(U.pressNum(null, MET), "–");
});
test("distance, height, waves, compass", () => {
  assert.equal(U.D(500, MET), "500 m");
  assert.equal(U.D(1500, MET), "1.5 km");
  assert.equal(U.D(1609.344, IMP), "1.0 mi");
  assert.equal(U.H(100, IMP), "328 ft");
  assert.equal(U.WAVE(2, IMP), "6.6 ft");
  assert.equal(U.dirName(0), "N"); assert.equal(U.dirName(359), "N"); assert.equal(U.dirName(180), "S"); assert.equal(U.dirName(-90), "W"); assert.equal(U.dirName(null), "");
});

/* ----------------------------------------------------------------- net */
test("retryDelay: exponential with equal jitter, cap, Retry-After", () => {
  assert.equal(retryDelay(0, { rand: () => 0 }), 400);
  assert.equal(retryDelay(0, { rand: () => 1 }), 800);
  assert.equal(retryDelay(3, { rand: () => 0 }), 3200);
  const capped = retryDelay(10, { rand: () => 0.5 });
  assert.ok(capped >= 7500 && capped <= 15000);
  assert.equal(retryDelay(0, { retryAfter: 3000 }), 3000);
  assert.equal(retryDelay(0, { retryAfter: 100 }), 250);
  assert.equal(retryDelay(0, { retryAfter: 1e9 }), 60000);
});
test("parseRetryAfter: seconds, HTTP dates, junk", () => {
  assert.equal(parseRetryAfter("5"), 5000);
  assert.equal(parseRetryAfter("1.5"), 1500);
  const now = Date.parse("Wed, 21 Oct 2026 07:28:00 GMT");
  assert.equal(parseRetryAfter("Wed, 21 Oct 2026 07:28:30 GMT", now), 30000);
  assert.equal(parseRetryAfter("Wed, 21 Oct 2026 07:00:00 GMT", now), 0);
  assert.equal(parseRetryAfter("soon"), null);
  assert.equal(parseRetryAfter(""), null);
  assert.equal(parseRetryAfter(null), null);
});
test("retryable statuses", () => {
  for (const s of [429, 408, 500, 503, 599, 0]) assert.ok(retryable(s), String(s));
  for (const s of [400, 401, 404, 200]) assert.ok(!retryable(s), String(s));
});
test("per-host cooldown", () => {
  let t = 1000;
  const c = makeCooldown(() => t);
  assert.equal(c.left("a"), 0);
  c.hit("a", 5000);
  assert.equal(c.left("a"), 5000);
  c.hit("a", 1000); // never shortens
  assert.equal(c.left("a"), 5000);
  t += 4000; assert.equal(c.left("a"), 1000);
  t += 2000; assert.equal(c.left("a"), 0);
  c.hit("b", 100); c.clear(); assert.equal(c.left("b"), 0);
});
test("ageText", () => {
  const now = 1e12;
  assert.equal(ageText(now - 30e3, now), "just now");
  assert.equal(ageText(now - 5 * 60e3, now), "5 min ago");
  assert.equal(ageText(now - 60 * 60e3, now), "1 hour ago");
  assert.equal(ageText(now - 35 * 3600e3, now), "35 hours ago");
  assert.equal(ageText(now - 50 * 3600e3, now), "2 days ago");
  assert.equal(ageText(now + 5000, now), "just now"); // clock skew
});

/* ------------------------------------------------- rules across DST */
test("windowRange: 'tomorrow' is 23 h / 25 h on London DST days", () => {
  assert.deepEqual(windowRange("tomorrow", utc(2026, 3, 28, 12), LONDON), [utc(2026, 3, 29, 0), utc(2026, 3, 29, 23)]);
  assert.deepEqual(windowRange("tomorrow", utc(2026, 10, 24, 12), LONDON), [utc(2026, 10, 24, 23), utc(2026, 10, 26, 0)]);
});
test("windowRange: 'tonight' ends 08:00 local after the clocks change", () => {
  assert.deepEqual(windowRange("tonight", utc(2026, 3, 28, 20), LONDON), [utc(2026, 3, 28, 20), utc(2026, 3, 29, 7)]);
  // 02:30 BST (01:30 UTC): rest of this night, until 08:00 BST
  assert.deepEqual(windowRange("tonight", utc(2026, 3, 29, 1, 30), LONDON), [utc(2026, 3, 29, 1, 30), utc(2026, 3, 29, 7)]);
  // Numeric offsets still accepted (old callers).
  assert.deepEqual(windowRange("tonight", utc(2026, 6, 1, 12), 0), [utc(2026, 6, 1, 18), utc(2026, 6, 2, 8)]);
});
function hourlyFc(start, hours, gustAt) {
  const time = [], g = [];
  for (let i = 0; i < hours; i++) { const t = start + i * 3600; time.push(t); g.push(t === gustAt ? 80 : 10); }
  return { timezone: "Europe/London", utc_offset_seconds: 0, hourly: { time, wind_gusts_10m: g } };
}
test("evaluate: an hour past local midnight on a 23-hour day is not 'tomorrow'", () => {
  const rule = { id: "r", metric: "gust", value: 60, window: "tomorrow" };
  const now = utc(2026, 3, 28, 12);
  // 23:00 UTC on the 29th = 00:00 BST on the 30th: outside "tomorrow".
  assert.equal(evaluate(rule, hourlyFc(utc(2026, 3, 28), 72, utc(2026, 3, 29, 23)), null, now), null);
  // 22:00 UTC = 23:00 BST on the 29th: inside.
  assert.deepEqual(evaluate(rule, hourlyFc(utc(2026, 3, 28), 72, utc(2026, 3, 29, 22)), null, now), { t: utc(2026, 3, 29, 22), v: 80 });
});
test("due: one key per rule + place + LOCAL day in a far zone", () => {
  const fc = { timezone: "Pacific/Chatham", utc_offset_seconds: 49500, hourly: { time: [], wind_gusts_10m: [] } };
  for (let i = 0; i < 72; i++) { fc.hourly.time.push(utc(2026, 12, 4) + i * 3600); fc.hourly.wind_gusts_10m.push(90); }
  const rules = [{ id: "g", metric: "gust", value: 60, window: "h24", on: true }], place = { id: "p1" };
  const k = (t) => due(rules, place, fc, null, {}, t)[0].key;
  assert.equal(k(utc(2026, 12, 4, 12)), k(utc(2026, 12, 4, 20))); // both 5 Dec local
  assert.notEqual(k(utc(2026, 12, 4, 10)), k(utc(2026, 12, 4, 12))); // 23:45 4 Dec vs 01:45 5 Dec
  const fired = { [k(utc(2026, 12, 4, 12))]: 1 };
  assert.equal(due(rules, place, fc, null, fired, utc(2026, 12, 4, 20))[0].fresh, false);
});
test("dailyProbability groups by local day across DST", () => {
  const start = utc(2026, 3, 28, 0), times = [], m = [];
  for (let i = 0; i < 72; i++) { times.push(start + i * 3600); m.push(1); }
  const out = dailyProbability(times, [m], LONDON, "sum", (v) => v > 0);
  const day29 = out.find((d) => d.t === utc(2026, 3, 29, 0));
  assert.ok(day29, "29 March starts at 00:00 GMT");
  assert.equal(day29.values[0], 23); // 23 hours that day
});
