// Unit tests for FreeWeather's pure modules. Run: node --test FreeWeather/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { weatherStory, feelsWhy, weekAhead, describePeriod, dayScore } from "../story.js";
import { splitModels, stats, confidence, members, bands, probability, dailyProbability, forecastChanges, quantile } from "../models.js";
import { yearToDate, normalsWindow, hdd, cdd, yearsCompared } from "../history.js";
import { burnMinutes, burnFrom, burnText, vitaminDMinutes, lowRiskWindows, effectiveSpf } from "../health.js";
import { evaluate, describe, due, windowRange, normalizeRule, pruneFired } from "../rules.js";
import { daysBetween, tripDays, summarize, packingList } from "../trips.js";
import { cell, toCSV, table, localStamp, safeName } from "../csv.js";

/* -------------------------------------------------------------- fixtures */
const T0 = Date.UTC(2026, 5, 1, 0) / 1000; // 2026-06-01 00:00 UTC, offset 0
function makeFc(hours = 72, f = () => ({})) {
  const hourly = { time: [] }, keys = ["temperature_2m", "apparent_temperature", "precipitation_probability", "precipitation", "weather_code", "cloud_cover", "wind_speed_10m", "wind_gusts_10m", "is_day", "relative_humidity_2m", "snowfall", "uv_index", "visibility"];
  for (const k of keys) hourly[k] = [];
  for (let i = 0; i < hours; i++) {
    const t = T0 + i * 3600, hr = i % 24;
    const r = { temperature_2m: 12 + 6 * Math.sin(((hr - 9) / 24) * 2 * Math.PI), apparent_temperature: 11, precipitation_probability: 5, precipitation: 0, weather_code: 1, cloud_cover: 10, wind_speed_10m: 8, wind_gusts_10m: 15, is_day: hr >= 6 && hr < 21 ? 1 : 0, relative_humidity_2m: 60, snowfall: 0, uv_index: hr >= 9 && hr <= 17 ? 6 : 0, visibility: 20000, ...f(i, hr) };
    hourly.time.push(t);
    for (const k of keys) hourly[k].push(r[k]);
  }
  const daily = { time: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_sum: [], precipitation_probability_max: [], weather_code: [], wind_gusts_10m_max: [], sunshine_duration: [], daylight_duration: [] };
  for (let d = 0; d < 7; d++) {
    daily.time.push(T0 + d * 86400); daily.temperature_2m_max.push(18 + d); daily.temperature_2m_min.push(8); daily.precipitation_sum.push(d === 3 ? 12 : 0);
    daily.precipitation_probability_max.push(d === 3 ? 90 : 10); daily.weather_code.push(d === 3 ? 63 : 1); daily.wind_gusts_10m_max.push(20); daily.sunshine_duration.push(30000); daily.daylight_duration.push(50000);
  }
  return { utc_offset_seconds: 0, timezone: "GMT", hourly, daily, latitude: 50, longitude: 0 };
}

/* ----------------------------------------------------------------- story */
test("weatherStory splits the next day into named periods", () => {
  const fc = makeFc();
  const st = weatherStory(fc, null, { now: T0 + 8 * 3600 + 60 }); // 08:01
  assert.ok(st.periods.length >= 4);
  assert.equal(st.periods[0].name, "This morning");
  assert.equal(st.periods[1].name, "This afternoon");
  assert.equal(st.periods[2].name, "This evening");
  assert.equal(st.periods[3].name, "Tonight");
  assert.match(st.periods[1].text, /sunny/i);
  assert.ok(st.headline.startsWith("This morning:"));
});
test("weatherStory finds rain starting and stopping", () => {
  const fc = makeFc(72, (i) => (i >= 14 && i < 18 ? { precipitation: 2, precipitation_probability: 90, weather_code: 63, cloud_cover: 100 } : {}));
  const st = weatherStory(fc, { time: (t) => new Date(t * 1000).getUTCHours() + ":00" }, { now: T0 + 10 * 3600 });
  assert.deepEqual(st.changes.map((c) => c.kind), ["start", "stop"]);
  assert.match(st.changes[0].text, /Rain likely from about 14:00/);
  const aft = st.periods.find((p) => p.name === "This afternoon");
  assert.equal(aft.precip, "rain");
  assert.match(aft.text, /mm/);
});
test("describePeriod flags thunderstorms and gusts", () => {
  const d = describePeriod([{ temperature_2m: 25, weather_code: 95, precipitation_probability: 70, precipitation: 3, wind_gusts_10m: 72, cloud_cover: 90, is_day: 1 }, { temperature_2m: 22, weather_code: 3, precipitation_probability: 20, precipitation: 0, wind_gusts_10m: 30, cloud_cover: 90, is_day: 1 }]);
  assert.equal(d.precip, "storm");
  assert.equal(d.gust, 72);
});
test("feelsWhy explains wind chill and humidity", () => {
  const cold = feelsWhy({ temperature_2m: 2, apparent_temperature: -4, wind_speed_10m: 30, relative_humidity_2m: 70 });
  assert.match(cold.headline, /6° colder/);
  assert.match(cold.reasons[0], /Wind chill/);
  const muggy = feelsWhy({ temperature_2m: 30, apparent_temperature: 36, wind_speed_10m: 5, relative_humidity_2m: 70, dew_point_2m: 23 });
  assert.match(muggy.headline, /warmer/);
  assert.match(muggy.reasons[0], /Humidity/);
  assert.match(feelsWhy({ temperature_2m: 15, apparent_temperature: 15.4 }).headline, /same/);
});
test("weekAhead names the best and the wettest day", () => {
  const fc = makeFc();
  const w = weekAhead(fc, { day: (t) => "D" + Math.round((t - T0) / 86400) }, { now: T0 + 3600 });
  assert.equal(w.wettest, 3);
  assert.notEqual(w.best, 3);
  assert.match(w.text, /Wettest: D3/);
  assert.ok(dayScore(fc.daily, 3) < dayScore(fc.daily, 2));
});

/* ---------------------------------------------------------------- models */
test("splitModels separates per-model keys and drops empty models", () => {
  const j = { daily: { time: [1, 2], temperature_2m_max_gfs_seamless: [10, 11], temperature_2m_max_icon_seamless: [null, null], temperature_2m_max_ecmwf_ifs025: [9, 12] } };
  const m = splitModels(j, ["gfs_seamless", "icon_seamless", "ecmwf_ifs025"]);
  assert.deepEqual(Object.keys(m), ["gfs_seamless", "ecmwf_ifs025"]);
  assert.deepEqual(m.ecmwf_ifs025.daily.temperature_2m_max, [9, 12]);
});
test("confidence is high when models agree and low when they split", () => {
  const agree = confidence({ hi: [20, 20.5, 19.8, 20.2], lo: [10, 10, 10.5, 9.8], rain: [0, 0, 0, 0.2] });
  const split = confidence({ hi: [14, 22, 18, 25], lo: [5, 12, 8, 15], rain: [0, 12, 0, 8] });
  assert.equal(agree.level, "high");
  assert.equal(split.level, "low");
  assert.equal(stats([1, null, 3]).mean, 2);
});
test("ensemble members, bands and probabilities", () => {
  const hourly = { time: [0, 1], temperature_2m: [1, 2], temperature_2m_member01: [3, 4], temperature_2m_member02: [5, 6], temperature_2m_member03: [7, 8], precipitation: [0, 0] };
  const mem = members(hourly, "temperature_2m");
  assert.equal(mem.length, 4);
  const b = bands(mem, [0.5]);
  assert.equal(b[0.5][0], 4);
  assert.deepEqual(probability(mem, (x) => x > 4), [0.5, 0.5]);
  assert.equal(quantile([0, 10], 0.25), 2.5);
});
test("dailyProbability totals each member per local day", () => {
  const times = Array.from({ length: 48 }, (_, i) => i * 3600);
  const mem = [times.map(() => 0.1), times.map(() => 0), times.map((t) => (t < 86400 ? 0.5 : 0))];
  const p = dailyProbability(times, mem, 0, "sum", (x) => x >= 1);
  assert.equal(p.length, 2);
  assert.ok(Math.abs(p[0].p - 2 / 3) < 1e-9);
  assert.ok(Math.abs(p[1].p - 1 / 3) < 1e-9);
});
test("forecastChanges reports moved highs and rain chances", () => {
  const time = Array.from({ length: 72 }, (_, i) => T0 + i * 3600);
  const hourly = { time, temperature_2m: time.map((t, i) => (i < 24 ? 15 : 20)), temperature_2m_previous_day1: time.map(() => 15),
    precipitation_probability: time.map((t, i) => (i >= 48 ? 80 : 10)), precipitation_probability_previous_day1: time.map(() => 10),
    precipitation: time.map(() => 0), precipitation_previous_day1: time.map(() => 0) };
  const ch = forecastChanges({ utc_offset_seconds: 0, hourly }, { now: T0 + 3600 });
  assert.equal(ch.length, 3);
  assert.ok(ch[0].steady);
  assert.deepEqual(ch[1].items.map((x) => x.kind), ["hi", "lo"]);
  assert.equal(ch[1].items[0].delta, 5);
  assert.ok(ch[2].items.some((x) => x.kind === "pop" && x.to === 80));
});

/* --------------------------------------------------------------- history */
function climRows() {
  const rows = [];
  for (let y = 2000; y <= 2026; y++) for (let doy = 0; doy < 365; doy++) {
    if (y === 2026 && doy > 150) break;
    const d = new Date(Date.UTC(2001, 0, 1 + doy)), md = (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
    const warm = y === 2026 ? 2 : 0;
    rows.push([md, y, 15 + warm + 10 * Math.sin(((doy - 100) / 365) * 2 * Math.PI), 5 + warm, doy % 5 === 0 ? (y === 2026 ? 2 : 4) : 0, 1]);
  }
  return rows;
}
test("yearToDate compares this year's rain and warmth with normal", () => {
  const y = yearToDate(climRows(), 2026);
  assert.equal(y.days, 151);
  assert.equal(y.years, 26);
  assert.ok(Math.abs(y.rainPct - 0.5) < 0.01);
  assert.equal(y.rainRank, 0); // drier than every other year
  assert.equal(y.warmRank, 26); // warmer than every other year
  assert.ok(y.avgT - y.normalT > 1.9);
  assert.ok(y.hdd < y.normalHdd);
  assert.equal(y.drySpell.n, 4);
  assert.ok(y.months.length === 5 || y.months.length === 6);
  assert.ok(y.months[0].anom > 1.9);
  assert.ok(y.cum.at(-1).v < y.cum.at(-1).normal);
});
test("normalsWindow, degree days and years compared", () => {
  const rows = climRows();
  const n = normalsWindow(rows, 7, 1);
  assert.ok(n.hi > 20 && n.years >= 26);
  assert.equal(hdd(10, 6), 10);
  assert.equal(cdd(30, 20), 7);
  const yc = yearsCompared(rows, 531);
  assert.equal(yc.at(-1).year, 2026);
  assert.ok(yc.at(-1).avgT > yc[0].avgT);
});

/* ---------------------------------------------------------------- health */
test("burn time by skin type and sunscreen", () => {
  assert.ok(Math.abs(burnMinutes(8, 2) - 250 / 12) < 1e-9);
  assert.ok(burnMinutes(8, 6) > burnMinutes(8, 1) * 4);
  assert.equal(burnMinutes(0, 2), Infinity);
  assert.ok(burnMinutes(8, 2, 30) > burnMinutes(8, 2) * 9);
  assert.equal(effectiveSpf(1), 1);
  assert.equal(burnText(Infinity), "Unlikely");
  assert.equal(burnText(22), "20 min");
  assert.equal(vitaminDMinutes(2, 2), null);
  assert.ok(Math.abs(burnFrom([8, 8, 8], 0, 2) - burnMinutes(8, 2)) <= 1);
  assert.ok(burnFrom([8, 2, 0, 0], 0, 2, 1, 0.8) === Infinity); // late in the hour, UV fading: no burn
  assert.equal(burnFrom([1, 0, 0], 0, 2), Infinity);
  assert.equal(burnFrom([1, 0, 9, 9], 0, 2), Infinity); // stops at sunset
});
test("low-risk windows skip the strong-sun hours", () => {
  const rows = [0, 2, 5, 8, 8, 5, 2, 0].map((uv, i) => ({ t: i * 3600, uv }));
  const w = lowRiskWindows(rows, 2, 60);
  assert.equal(w.length, 2);
  assert.deepEqual(w[0], { from: 0, to: 2 * 3600 });
});

/* ----------------------------------------------------------------- rules */
test("rules: frost tonight and rain in the next hour", () => {
  const fc = makeFc(72, (i, hr) => ({ temperature_2m: hr === 4 ? -1 : 5, precipitation_probability: i === 15 ? 80 : 0 }));
  const frost = { id: "a", metric: "temp_below", value: 0, window: "tonight" };
  assert.equal(evaluate(frost, fc, null, T0 + 12 * 3600).t, T0 + 28 * 3600); // 04:00 next night
  assert.equal(evaluate(frost, fc, null, T0 + 2 * 3600).t, T0 + 4 * 3600); // after midnight: this night
  const rain = { id: "b", metric: "rain_chance", value: 60, window: "h1" };
  assert.equal(evaluate(rain, fc, null, T0 + 14.5 * 3600).t, T0 + 15 * 3600);
  assert.equal(evaluate(rain, fc, null, T0 + 10 * 3600), null);
  assert.equal(describe(frost), "Temperature below 0° tonight");
  const d = due([frost, { ...rain, on: false }], { id: "p" }, fc, null, {}, T0 + 12 * 3600);
  assert.equal(d.length, 1);
  assert.ok(d[0].fresh);
  assert.equal(due([frost], { id: "p" }, fc, null, { [d[0].key]: 1 }, T0 + 12 * 3600)[0].fresh, false);
});
test("rules: windows, air quality and normalising bad input", () => {
  assert.deepEqual(windowRange("tomorrow", T0 + 3600, 0), [T0 + 86400, T0 + 2 * 86400]);
  const aq = { hourly: { time: [T0, T0 + 3600], us_aqi: [40, 160] } };
  assert.equal(evaluate({ metric: "aqi", value: 100, window: "h3" }, makeFc(), aq, T0).v, 160);
  const r = normalizeRule({ metric: "nope", value: "x", window: "never" }, "id1");
  assert.deepEqual(r, { id: "id1", name: "", metric: "temp_below", value: 0, window: "h12", on: true });
  assert.deepEqual(Object.keys(pruneFired({ a: Date.now(), b: 0 })), ["a"]);
});

/* ----------------------------------------------------------------- trips */
test("trip days use the forecast first, then normals", () => {
  const fc = { utc_offset_seconds: 0, daily: { time: [T0, T0 + 86400], temperature_2m_max: [28, 30], temperature_2m_min: [18, 19], precipitation_sum: [0, 5], precipitation_probability_max: [5, 70], weather_code: [1, 61], uv_index_max: [8, 7], wind_gusts_10m_max: [20, 30], snowfall_sum: [0, 0] } };
  const dates = daysBetween("2026-06-01", "2026-06-04");
  assert.equal(dates.length, 4);
  const days = tripDays(dates, fc, climRows());
  assert.deepEqual(days.map((d) => d.source), ["forecast", "forecast", "normal", "normal"]);
  const s = summarize(days);
  assert.equal(s.hiMax, 30);
  const ids = packingList(s).map((x) => x.id);
  for (const id of ["umbrella", "light", "sandals", "swim", "sunscreen", "sunhat", "water"]) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes("winter"));
  const cold = packingList({ known: 3, wetDays: 0, rainTotal: 0, loMin: -8, hiMax: 1, hiMin: -2, swing: 6, uvMax: 1, windMax: 10, snow: 3 }).map((x) => x.id);
  for (const id of ["winter", "coat", "thermals", "snowboots"]) assert.ok(cold.includes(id), id);
  assert.deepEqual(daysBetween("2026-06-04", "2026-06-01"), []);
});

/* ------------------------------------------------------------------- csv */
test("CSV escaping and tables", () => {
  assert.equal(cell('He said "hi", ok'), '"He said ""hi"", ok"');
  assert.equal(cell("=SUM(A1)"), '"=SUM(A1)"');
  assert.equal(cell(-3.456), "-3.46");
  assert.equal(cell(null), "");
  assert.equal(toCSV(["a", "b"], [[1, "x"]]), "a,b\r\n1,x\r\n");
  assert.equal(table([{ h: "n", get: (i) => i * 2 }], 3), "n\r\n0\r\n2\r\n4\r\n");
  assert.equal(localStamp(T0 + 3600, 7200), "2026-06-01 03:00");
  assert.equal(safeName("São Paulo, BR"), "Sao-Paulo-BR");
});

test("riverOutlook finds the seasonal normal, high-water mark and peak", async () => {
  const { riverOutlook } = await import("../history.js");
  const now = Date.UTC(2026, 5, 1) / 1000;
  const time = [], q = [];
  for (let t = now - 3650 * 86400; t <= now + 90 * 86400; t += 86400) {
    const doy = Math.floor(((t / 86400) % 365.25));
    time.push(t);
    q.push(t > now + 30 * 86400 && t < now + 33 * 86400 ? 500 : 100 + 50 * Math.sin((doy / 365.25) * 2 * Math.PI));
  }
  const r = riverOutlook({ time, river_discharge: q }, now);
  assert.ok(r.typical > 50 && r.typical < 160);
  assert.ok(r.high >= 145 && r.high <= 151);
  assert.equal(r.peak.q, 500);
  assert.equal(r.peakLevel, "flood");
  assert.equal(riverOutlook({ time, river_discharge: q.map(() => 0) }, now), null);
});
