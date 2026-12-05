// Forecast providers: mappers (fixture JSON, no network) and the fallback chain.
// Run: node --test FreeWeather/tests/providers.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sunElevation, uvEstimate, fromMetNo, fromNws, metSymbolToWmo, nwsTextToWmo, providerOrder, runChain, sunTimes, sourceLabel, dewPoint, inUS } from "../providers.js";

const fx = (n) => JSON.parse(readFileSync(new URL("./fixtures/" + n, import.meta.url), "utf8"));
const met = fx("metno-compact.json"), pts = fx("nws-points.json"), nwsH = fx("nws-hourly.json");
const metNow = Date.parse(met.properties.timeseries[0].time) / 1000 + 3600;
const nwsNow = Date.parse(nwsH.properties.periods[0].startTime) / 1000 + 100;
const HK = ["temperature_2m", "relative_humidity_2m", "dew_point_2m", "apparent_temperature", "precipitation_probability", "precipitation", "rain", "snowfall", "weather_code",
  "pressure_msl", "cloud_cover", "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "uv_index", "is_day"];
const DK = ["weather_code", "temperature_2m_max", "temperature_2m_min", "sunrise", "sunset", "daylight_duration", "precipitation_sum", "precipitation_probability_max", "wind_speed_10m_max",
  "wind_gusts_10m_max", "wind_direction_10m_dominant", "uv_index_max"];

function shapeOk(fc) {
  const n = fc.hourly.time.length;
  assert.ok(n > 24);
  for (const k of HK) assert.equal(fc.hourly[k].length, n, "hourly." + k);
  for (let i = 1; i < n; i++) assert.equal(fc.hourly.time[i] - fc.hourly.time[i - 1], 3600, "hourly steps are exactly 1 h");
  const d = fc.daily.time.length;
  assert.ok(d >= 2);
  for (const k of DK) assert.equal(fc.daily[k].length, d, "daily." + k);
  for (let i = 1; i < d; i++) { const g = fc.daily.time[i] - fc.daily.time[i - 1]; assert.ok(g >= 82800 && g <= 90000, "days are a day apart"); }
  assert.ok(fc.current.time >= fc.hourly.time[0] && typeof fc.current.temperature_2m === "number");
  assert.ok(typeof fc.latitude === "number" && typeof fc.longitude === "number" && "utc_offset_seconds" in fc && "timezone" in fc);
  for (const t of fc.daily.temperature_2m_max) assert.ok(typeof t === "number");
}

test("MET Norway compact maps into the internal shape", () => {
  const fc = fromMetNo(met, { lat: 51.5, lon: -0.12, tz: "Europe/London" }, { now: metNow });
  shapeOk(fc);
  assert.equal(fc.source, "metno");
  assert.equal(fc.timezone, "Europe/London");
  const first = met.properties.timeseries[0].data.instant.details;
  assert.equal(fc.hourly.temperature_2m[0], Math.round(first.air_temperature * 10) / 10);
  assert.equal(fc.hourly.wind_speed_10m[0], Math.round(first.wind_speed * 3.6 * 10) / 10, "m/s become km/h");
  assert.equal(fc.hourly.pressure_msl[0], first.air_pressure_at_sea_level);
  assert.equal(fc.latitude, 51.5);
  assert.ok(fc.estimated.includes("precipitation_probability"));
  assert.match(sourceLabel(fc), /^Source: MET Norway \(some values estimated\)$/);
  // Hourly series reaches the end of the 6-hourly part of the feed.
  const lastT = Date.parse(met.properties.timeseries.at(-1).time) / 1000;
  assert.equal(fc.hourly.time.at(-1), lastT);
  // Rain amounts: the 6-hourly steps are spread, so the total is preserved.
  const ts = met.properties.timeseries, i6 = ts.findIndex((e, i) => i && Date.parse(e.time) - Date.parse(ts[i - 1].time) === 6 * 3600e3);
  const a6 = ts[i6].data.next_6_hours?.details?.precipitation_amount;
  if (a6 != null) {
    const t0 = Date.parse(ts[i6].time) / 1000, k = fc.hourly.time.indexOf(t0);
    const spread = fc.hourly.precipitation.slice(k, k + 6).reduce((s, x) => s + x, 0);
    assert.ok(Math.abs(spread - a6) < 0.35, `6 h amount ${a6} vs spread ${spread}`);
  }
});
test("MET Norway: bad answers are refused", () => {
  assert.throws(() => fromMetNo({}, {}), /no forecast/);
  assert.throws(() => fromMetNo({ properties: { timeseries: [] } }, {}), /no forecast/);
  assert.throws(() => fromMetNo(null, {}), /no forecast/);
});
test("MET Norway symbol codes → WMO", () => {
  const T = { clearsky_day: 0, fair_night: 1, partlycloudy_polartwilight: 2, cloudy: 3, fog: 45, lightrain: 61, rain: 63, heavyrain: 65, lightrainshowers_day: 80, rainshowers: 81,
    heavyrainshowers_night: 82, lightsleet: 66, sleet: 67, heavysleet: 67, lightsnow: 71, snow: 73, heavysnow: 75, snowshowers_day: 85, heavysnowshowers: 86,
    rainandthunder: 95, lightrainshowersandthunder_day: 95, heavyrainandthunder: 96, snowandthunder: 95 };
  for (const [s, c] of Object.entries(T)) assert.equal(metSymbolToWmo(s), c, s);
  assert.equal(metSymbolToWmo("lightssnowshowersandthunder_day"), 95);
  assert.equal(metSymbolToWmo("somethingnew"), null);
  assert.equal(metSymbolToWmo(null), null);
});

test("NWS hourly maps into the internal shape", () => {
  const fc = fromNws(pts, nwsH, { lat: 39.7456, lon: -97.0892 }, { now: nwsNow });
  shapeOk(fc);
  assert.equal(fc.source, "nws");
  assert.equal(fc.timezone, "America/Chicago");
  const p0 = nwsH.properties.periods[0];
  assert.equal(fc.hourly.temperature_2m[0], Math.round(((p0.temperature - 32) * 5) / 9 * 10) / 10, "°F become °C");
  assert.equal(fc.hourly.relative_humidity_2m[0], p0.relativeHumidity.value);
  assert.equal(fc.hourly.dew_point_2m[0], Math.round(p0.dewpoint.value * 10) / 10);
  assert.equal(fc.hourly.is_day[0], p0.isDaytime ? 1 : 0);
  assert.equal(fc.hourly.precipitation_probability[0], p0.probabilityOfPrecipitation.value);
  // The two edited periods: showers and a thunderstorm; "5 to 10 mph" takes the top of the range.
  assert.equal(fc.hourly.weather_code[5], 81);
  assert.equal(fc.hourly.weather_code[6], 95);
  assert.equal(fc.hourly.wind_speed_10m[6], Math.round(10 * 1.609344 * 10) / 10);
  assert.equal(fc.hourly.wind_direction_10m[6], 315);
  assert.ok(fc.hourly.precipitation[5] > 0 && fc.hourly.precipitation[0] === 0);
  assert.ok(fc.estimated.includes("precipitation"));
  assert.match(sourceLabel(fc), /^Source: US National Weather Service \(some values estimated\)$/);
  assert.ok(Math.abs(fc.elevation - 441.96) < 0.01);
});
test("NWS: bad answers are refused; texts map to codes", () => {
  assert.throws(() => fromNws(pts, {}, {}), /no forecast/);
  assert.throws(() => fromNws(pts, { properties: { periods: [] } }, {}), /no forecast/);
  const T = { Sunny: 0, "Mostly Sunny": 1, "Partly Cloudy": 2, "Mostly Cloudy": 3, Cloudy: 3, "Patchy Fog": 45, "Slight Chance Light Rain": 61, "Rain Likely": 63, "Heavy Rain": 65,
    "Chance Rain Showers": 81, "Light Snow": 71, Snow: 73, "Snow Showers": 85, Blizzard: 75, "Freezing Rain": 66, "Wintry Mix": 67, "Showers And Thunderstorms": 95, "Drizzle": 51 };
  for (const [s, c] of Object.entries(T)) assert.equal(nwsTextToWmo(s), c, s);
  assert.equal(nwsTextToWmo(""), null);
});

test("sun times and helpers", () => {
  // London on 2026-12-05: sunrise ~07:44 UTC, sunset ~15:52 UTC.
  const day = Date.UTC(2026, 11, 5) / 1000, s = sunTimes(51.5, -0.12, day);
  assert.ok(Math.abs(s.rise - (day + 7 * 3600 + 44 * 60)) < 600 && Math.abs(s.set - (day + 15 * 3600 + 52 * 60)) < 600, JSON.stringify(s));
  assert.equal(sunTimes(78.2, 15.6, day).rise, null); assert.equal(sunTimes(78.2, 15.6, day).daylight, 0); // polar night
  assert.equal(sunTimes(78.2, 15.6, Date.UTC(2026, 5, 21) / 1000).daylight, 86400); // midnight sun
  assert.ok(Math.abs(dewPoint(20, 50) - 9.3) < 0.2);
  assert.equal(dewPoint(null, 50), null);
  assert.ok(inUS(39.7, -97) && !inUS(51.5, -0.1) && inUS(64.8, -147.7) && !inUS(35.7, 139.7));
});

test("provider order: Auto default, preferred first, NWS only in the US", () => {
  assert.deepEqual(providerOrder("auto", false), ["openmeteo", "metno"]);
  assert.deepEqual(providerOrder("auto", true), ["openmeteo", "metno", "nws"]);
  assert.deepEqual(providerOrder(undefined, true), ["openmeteo", "metno", "nws"]);
  assert.deepEqual(providerOrder("metno", true), ["metno", "openmeteo", "nws"]);
  assert.deepEqual(providerOrder("nws", true), ["nws", "openmeteo", "metno"]);
  assert.deepEqual(providerOrder("nws", false), ["openmeteo", "metno"], "NWS asked for outside the US is ignored");
  assert.deepEqual(providerOrder("bogus", true), ["openmeteo", "metno", "nws"]);
});

test("fallback chain tries in order and records the failures", async () => {
  const calls = [];
  const f = (id, fail) => () => { calls.push(id); if (fail) throw Object.assign(new Error(id + " down"), { status: 503 }); return { hourly: {}, v: id }; };
  let r = await runChain(["openmeteo", "metno", "nws"], { openmeteo: f("openmeteo", 1), metno: f("metno"), nws: f("nws") });
  assert.deepEqual(calls, ["openmeteo", "metno"]);
  assert.equal(r.source, "metno"); assert.equal(r.fc.source, "metno");
  assert.deepEqual(r.fc.fellBackFrom, ["openmeteo"]);
  assert.deepEqual(r.tried, [{ id: "openmeteo", error: "openmeteo down" }]);
  calls.length = 0;
  r = await runChain(["openmeteo", "metno"], { openmeteo: f("openmeteo"), metno: f("metno") });
  assert.deepEqual(calls, ["openmeteo"]); assert.equal(r.fc.fellBackFrom, undefined);
  calls.length = 0;
  r = await runChain(["openmeteo", "metno", "nws"], { openmeteo: f("openmeteo", 1), metno: f("metno", 1), nws: f("nws") });
  assert.deepEqual(calls, ["openmeteo", "metno", "nws"]); assert.equal(r.source, "nws");
});
test("fallback chain: timeout counts as a failure; all failing throws the last error", async () => {
  const hang = () => new Promise(() => {});
  const r = await runChain(["openmeteo", "metno"], { openmeteo: hang, metno: () => ({ ok: 1 }) }, { timeoutMs: 30 });
  assert.equal(r.source, "metno"); assert.match(r.tried[0].error, /timed out/);
  await assert.rejects(runChain(["openmeteo", "metno"], { openmeteo: () => { throw new Error("a"); }, metno: () => { throw Object.assign(new Error("b"), { status: 429 }); } }),
    (e) => e.message === "b" && e.status === 429 && e.tried.length === 2);
  await assert.rejects(runChain(["openmeteo"], { openmeteo: () => null }), /nothing usable/);
});
test("source label: old saved forecasts count as Open-Meteo", () => {
  assert.equal(sourceLabel({}), "Source: Open-Meteo");
  assert.equal(sourceLabel({ source: "openmeteo" }), "Source: Open-Meteo");
  assert.equal(sourceLabel(null), "Source: Open-Meteo");
});

test("UV is estimated from the sun's height and cloud, 0 at night", () => {
  const noonLondonJune = Date.UTC(2026, 5, 21, 12, 0) / 1000;
  assert.ok(Math.abs(sunElevation(51.5, -0.12, noonLondonJune) - 61.9) < 1.5, String(sunElevation(51.5, -0.12, noonLondonJune)));
  assert.ok(sunElevation(51.5, -0.12, Date.UTC(2026, 5, 21, 0, 0) / 1000) < 0);
  const clear = uvEstimate(51.5, -0.12, noonLondonJune, 0), cloudy = uvEstimate(51.5, -0.12, noonLondonJune, 100);
  assert.ok(clear > 6 && clear < 9.5, "clear June noon in London: " + clear);
  assert.ok(cloudy < clear * 0.5 && cloudy > 0);
  assert.equal(uvEstimate(51.5, -0.12, Date.UTC(2026, 5, 21, 0, 0) / 1000, 0), 0);
  assert.ok(uvEstimate(0, 0, Date.UTC(2026, 2, 20, 12, 0) / 1000, 0) > 11, "equinox noon on the equator");
  const fc = fromMetNo(met, { lat: 51.5, lon: -0.12 }, { now: metNow });
  assert.ok(fc.estimated.includes("uv_index"));
  assert.ok(fc.hourly.uv_index.every((v) => v >= 0 && v < 13));
  assert.equal(fc.daily.uv_index_max.length, fc.daily.time.length);
});
