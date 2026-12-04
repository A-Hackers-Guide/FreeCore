// Tests for round 6: precipitation-type wording (precip.js), readable hero
// text (contrast.js), one card per hazard (dedupe.js), DST-aware solar days
// (energy.js), photo light (light.js), severe-weather explainers (severe.js),
// plant care (plants.js), the pollen calendar (pollen.js), window advice
// (airing.js) and icy roads / windscreen frost (roads.js).
// Run: node --test FreeWeather/tests/round6.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { hourKind, hourChanceKind, dayKind, kindWord, chanceText, snowWater } from "../precip.js";
import { hex, luminance, contrast, over, backdrops, scrimFor, heroInk, scrimCSS, INK } from "../contrast.js";
import { dedupeAlerts, family, joinDays } from "../dedupe.js";
import { pvDaily, sunnyWindows } from "../energy.js";
import { offsetFn } from "../tz.js";
import { sunAltitude, timeline, photoWindows, photoScore, phaseOf } from "../light.js";
import { EXPLAINERS, explainerFor, relevant, ruleText } from "../severe.js";
import { plantCare, plantSpec, leafTemp, needsAction, PLANT_TYPES } from "../plants.js";
import { seasonCalendar, inSeason, dailyPollen, worstFor } from "../pollen.js";
import { airingHour, airingPlan, airingLine } from "../airing.js";
import { windscreenFrost, blackIce } from "../roads.js";
import * as U from "../units.js";

const utc = (y, mo, d, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h, mi) / 1000;

/* -------------------------------------------------------------- precip */
test("hourKind: snow, rain, freezing, thunder, mix and dry", () => {
  assert.equal(hourKind({ weather_code: 73, snowfall: 0.8, rain: 0 }), "snow");
  assert.equal(hourKind({ weather_code: 63, temperature_2m: 6 }), "rain");
  assert.equal(hourKind({ weather_code: 66 }), "freezing");
  assert.equal(hourKind({ weather_code: 95 }), "thunder");
  assert.equal(hourKind({ weather_code: 71, snowfall: 0.2, rain: 0.4 }), "mix");
  assert.equal(hourKind({ weather_code: 2, precipitation: 0 }), "none");
});
test("hourChanceKind: cold dry hours talk about snow, not rain", () => {
  assert.equal(hourChanceKind({ weather_code: 3, temperature_2m: -4 }), "snow");
  assert.equal(hourChanceKind({ weather_code: 3, temperature_2m: 12 }), "rain");
});
test("dayKind: a snowy day says snow (the round 5 bug: 'chance of rain' for snow)", () => {
  const dl = { weather_code: [73], snowfall_sum: [8], rain_sum: [0], precipitation_sum: [11.4], temperature_2m_max: [-2], temperature_2m_min: [-7] };
  assert.equal(dayKind(dl, 0), "snow");
  assert.equal(chanceText(80, dayKind(dl, 0), { percentWord: true }), "80 percent chance of snow");
});
test("dayKind: rain, mix, freezing, dry cold day, thunder", () => {
  assert.equal(dayKind({ weather_code: [63], snowfall_sum: [0], rain_sum: [6], precipitation_sum: [6], temperature_2m_max: [12] }, 0), "rain");
  assert.equal(dayKind({ weather_code: [71], snowfall_sum: [2.1], rain_sum: [3], precipitation_sum: [6], temperature_2m_max: [2] }, 0), "mix");
  assert.equal(dayKind({ weather_code: [67], precipitation_sum: [4] }, 0), "freezing");
  assert.equal(dayKind({ weather_code: [3], snowfall_sum: [0], rain_sum: [0], precipitation_sum: [0], temperature_2m_max: [-6], temperature_2m_min: [-12] }, 0), "snow");
  assert.equal(dayKind({ weather_code: [95], precipitation_sum: [0] }, 0), "thunder");
  assert.equal(kindWord("mix"), "rain or snow");
  assert.equal(Math.round(snowWater(7)), 10);
});

/* ------------------------------------------------------------ contrast */
test("WCAG luminance and contrast match the spec's reference values", () => {
  assert.equal(Math.round(contrast([255, 255, 255], [0, 0, 0]) * 10) / 10, 21);
  assert.equal(Math.round(contrast(hex("#767676"), [255, 255, 255]) * 100) / 100, 4.54);
  assert.equal(luminance([255, 255, 255]), 1);
  assert.deepEqual(over([0, 0, 0], [255, 255, 255], 0.5), [127.5, 127.5, 127.5]);
});
test("every sky meets AA (4.5:1) with the chosen ink and scrim", () => {
  const kinds = ["clear", "mostly", "partly", "cloudy", "fog", "drizzle", "rain", "showers", "heavyrain", "snow", "sleet", "thunder"];
  for (const k of kinds) for (const day of [true, false]) for (const scene of [true, false]) {
    const r = heroInk(k, day, { scene });
    assert.ok(r.ratio >= 4.5, `${k} ${day ? "day" : "night"} scene=${scene}: ${r.ratio}`);
    assert.ok(r.scrim >= 0 && r.scrim <= 0.6, `${k}: scrim ${r.scrim}`);
  }
});
test("light cloudy / snowy day skies get dark text (the round 5 bug); dark skies keep white", () => {
  assert.equal(heroInk("snow", true).ink, "dark");
  assert.equal(heroInk("fog", true).ink, "dark");
  assert.equal(heroInk("cloudy", true).ink, "dark");
  assert.equal(heroInk("clear", false).ink, "light");
  assert.equal(heroInk("thunder", true).ink, "light");
  // White text without a scrim on a snowy day would fail badly.
  assert.ok(Math.min(...backdrops("snow", true).map((c) => contrast(c, INK.light))) < 2);
});
test("forced light ink (TV) still reaches AA through the scrim", () => {
  for (const k of ["snow", "fog", "partly", "clear"]) {
    const r = heroInk(k, true, { ink: "light" });
    assert.equal(r.ink, "light");
    assert.ok(r.ratio >= 4.5 && r.scrim > 0.3, `${k}: ${JSON.stringify(r)}`);
  }
  assert.equal(scrimCSS({ ink: "light", scrim: 0 }), "transparent");
  assert.equal(scrimCSS({ ink: "dark", scrim: 0.25 }), "rgba(255,255,255,0.25)");
  assert.equal(scrimFor([[0, 0, 0]], "light"), 0);
});

/* -------------------------------------------------------------- dedupe */
test("McMurdo: a three-day cold spell is ONE cold card naming the other days", () => {
  const al = [
    { id: "cold1:0", level: "warning", title: "Extreme cold", text: "Feels like −18° today.", start: 1, day: "today" },
    { id: "cold1:1", level: "warning", title: "Extreme cold", text: "Feels like −19° tomorrow.", start: 2, day: "tomorrow" },
    { id: "cold2:2", level: "severe", title: "Dangerous cold", text: "Wind chill down to −27° Sun.", start: 3, day: "Sun" },
    { id: "gust1:0", level: "warning", title: "Strong winds", text: "Gusts.", start: 1, day: "today" },
  ];
  const out = dedupeAlerts(al);
  const cold = out.filter((a) => family(a) === "cold");
  assert.equal(cold.length, 1);
  assert.equal(cold[0].title, "Dangerous cold");
  assert.equal(cold[0].level, "severe");
  assert.match(cold[0].text, /Extreme cold today and tomorrow\.$/);
  assert.equal(cold[0].start, 1);
  assert.equal(out.length, 2);
  assert.equal(out[0].level, "severe");
});
test("same title on two days → one card with 'Also tomorrow'", () => {
  const out = dedupeAlerts([
    { id: "a", level: "warning", title: "Extreme cold", text: "Feels like −16° today.", start: 1, day: "today" },
    { id: "b", level: "warning", title: "Extreme cold", text: "Feels like −17° tomorrow.", start: 2, day: "tomorrow" },
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, "a"); // stable id: no repeat notification when a day is added
  assert.match(out[0].text, /Also tomorrow\.$/);
});
test("an official alert hides our computed card for the same hazard; duplicates by id go", () => {
  const out = dedupeAlerts([
    { id: "nws:1", official: true, level: "warning", title: "Extreme Cold Warning", text: "…" },
    { id: "cold1:0", level: "warning", title: "Extreme cold", text: "…", day: "today" },
    { id: "cold1:0", level: "warning", title: "Extreme cold", text: "…", day: "today" },
    { id: "storm:9", level: "advisory", title: "Thunderstorms", text: "…" },
  ]);
  assert.deepEqual(out.map((a) => a.id), ["nws:1", "storm:9"]);
  assert.equal(joinDays(["tomorrow", "Sat", "Sun"]), "tomorrow, Sat and Sun");
  assert.equal(family({ title: "Wind Chill Advisory" }), "cold");
  assert.equal(family({ title: "Freezing rain" }), "ice");
  assert.equal(family({ title: "Damaging winds" }), "wind");
});
test("hourly alerts (no day) aren't merged across hazards", () => {
  const out = dedupeAlerts([
    { id: "rain1:0", level: "advisory", title: "Heavy rain", text: "25 mm.", start: 1, day: "today" },
    { id: "burst:5", level: "warning", title: "Downpour", text: "10 mm in an hour.", start: 5 },
  ]);
  assert.equal(out.length, 2);
});

/* ------------------------------------------------------ energy (tz.js) */
test("pvDaily splits days at real local midnights across a DST change (London, Oct 2026)", () => {
  const off = offsetFn({ timezone: "Europe/London", utc_offset_seconds: 3600 });
  const t0 = utc(2026, 10, 24, 0) - 3600; // 00:00 BST on Sat 24 Oct
  const times = Array.from({ length: 72 }, (_, i) => t0 + i * 3600);
  const gti = times.map((t) => { const h = new Date((t + off(t)) * 1000).getUTCHours(); return h >= 9 && h < 15 ? 500 : 0; });
  const days = pvDaily(times, gti, times.map(() => 15), 4, 14, off);
  assert.equal(days.length, 3);
  assert.equal(days[0].day, t0);
  assert.equal(days[1].day, utc(2026, 10, 24, 23)); // Sun 00:00 BST
  assert.equal(days[2].day, utc(2026, 10, 26, 0)); // Mon 00:00 GMT (the Sunday had 25 hours)
  assert.ok(days.every((d) => Math.abs(d.kwh - days[0].kwh) < 0.01), "each day has the same 6 sunny hours");
  // The old fixed offset (+1 h) put Monday's midnight an hour early.
  const fixed = pvDaily(times, gti, times.map(() => 15), 4, 14, 3600);
  assert.notEqual(fixed[2].day, days[2].day);
});
test("sunnyWindows groups by local day with an offset function", () => {
  const off = offsetFn({ timezone: "Pacific/Auckland", utc_offset_seconds: 46800 });
  const t0 = utc(2026, 12, 4, 11); // 00:00 on 5 Dec in Auckland (NZDT, +13)
  const times = Array.from({ length: 48 }, (_, i) => t0 + i * 3600);
  const power = times.map((t) => { const h = new Date((t + off(t)) * 1000).getUTCHours(); return h >= 10 && h < 15 ? 3 : 0.2; });
  const w = sunnyWindows(times, power, 0.6, 2, off);
  assert.equal(w.length, 2);
  assert.equal(new Date((w[0].from + off(w[0].from)) * 1000).getUTCHours(), 10);
  assert.equal(new Date((w[0].to + off(w[0].to)) * 1000).getUTCHours(), 15);
});
test("windFromUser is the one conversion the rule and activity editors use", () => {
  assert.equal(U.windFromUser(10, { wind: "ms" }), 36);
  assert.equal(Math.round(U.windFromUser(20, { wind: "mph" }) * 10) / 10, 32.2);
  assert.equal(U.windFromUser(6, { wind: "bft" }), 44);
  assert.equal(U.windFromUser(6.4, { wind: "bft" }), 44);
});

/* --------------------------------------------------------------- light */
test("photo light: London in December has morning and evening golden + blue hours", () => {
  const t = utc(2026, 12, 4);
  const segs = timeline(t, t + 86400, 51.5, -0.12);
  const wins = photoWindows(segs, 51.5, -0.12);
  assert.deepEqual(wins.map((w) => w.kind + ":" + w.part), ["blue:morning", "golden:morning", "golden:evening", "blue:evening"]);
  const golden = wins.find((w) => w.kind === "golden" && w.part === "evening");
  assert.ok(golden.to - golden.from > 3600 && golden.to - golden.from < 2 * 3600);
  assert.equal(phaseOf(-20), "night"); assert.equal(phaseOf(-5), "blue"); assert.equal(phaseOf(3), "golden"); assert.equal(phaseOf(30), "day");
});
test("photo light: polar night has no golden hour, midnight sun is all day", () => {
  const dec = utc(2026, 12, 21), jun = utc(2026, 6, 21);
  assert.equal(photoWindows(timeline(dec, dec + 86400, 78.2, 15.6), 78.2, 15.6).filter((w) => w.kind === "golden").length, 0);
  assert.ok(timeline(jun, jun + 86400, 78.2, 15.6).every((s) => s.phase === "day"));
  assert.ok(sunAltitude(utc(2026, 6, 21, 12) * 1000, 0, 0) > 60);
});
test("photoScore prefers some cloud and punishes overcast and rain", () => {
  const win = { kind: "golden", from: 0, to: 3600 };
  const at = (cc, p = 0, pp = 0) => photoScore(win, [{ t: 0, cloud_cover: cc, precipitation: p, precipitation_probability: pp, visibility: 30000 }]);
  assert.ok(at(40) > at(0));
  assert.ok(at(40) > at(100));
  assert.ok(at(40, 1, 80) < 40);
  assert.equal(photoScore(win, []), null);
});

/* ----------------------------------------------------------- explainers */
test("every computed alert title finds its explainer; official ones too", () => {
  const titles = ["Extreme heat", "Heat warning", "Hot", "Dangerous cold", "Extreme cold", "Frost", "Damaging winds", "Strong winds", "Heavy snow", "Snow", "Heavy rain", "High UV",
    "Thunderstorms", "Thunderstorms with hail", "Downpour", "Dense fog", "Freezing rain", "Air quality: unhealthy", "Tornado Warning", "Hurricane Watch", "Flood Watch", "Wind Chill Advisory"];
  for (const t of titles) assert.ok(explainerFor({ title: t }), t);
  assert.equal(explainerFor({ title: "Thunderstorms with hail" }).id, "hail");
  assert.equal(explainerFor({ title: "Downpour" }).id, "rain");
  assert.equal(relevant([{ title: "Extreme cold" }, { title: "Dangerous cold" }, { title: "Frost" }]).length, 2);
  for (const e of EXPLAINERS) { assert.ok(e.what && e.how && e.signs.length && e.do.length && e.dont.length, e.id); assert.ok(ruleText(e).length > 10, e.id); }
  assert.match(ruleText(EXPLAINERS.find((e) => e.id === "heat"), { T: (c) => Math.round(c * 1.8 + 32) + "°F" }), /90°F.*95°F.*104°F/);
});

/* --------------------------------------------------------------- plants */
const hours = (n, f) => Array.from({ length: n }, (_, i) => ({ t: 1000 + i * 3600, temperature_2m: 10, cloud_cover: 80, wind_speed_10m: 12, wind_gusts_10m: 20, precipitation: 0, ...f(i) }));
test("plant care: frost tonight → cover the tomatoes, bring the citrus in", () => {
  const rows = hours(48, (i) => (i >= 6 && i <= 12 ? { temperature_2m: 1, cloud_cover: 10, wind_speed_10m: 4 } : {}));
  const care = plantCare(rows, [{ id: "a", type: "tomato" }, { id: "b", type: "citrus" }, { id: "c", type: "hardy" }]);
  const by = Object.fromEntries(care.map((c) => [c.plant.id, c]));
  assert.equal(by.a.actions[0].kind, "cold");
  assert.equal(by.a.actions[0].text, "Cover with fleece before dusk");
  assert.match(by.b.actions[0].text, /Bring it indoors/);
  assert.equal(by.c.worst, 0);
  assert.ok(Math.abs(by.a.low - -1.5) < 1e-9, "clear calm night: 2.5° below the air");
  assert.ok(needsAction(care));
  assert.equal(care[0].worst >= care.at(-1).worst, true);
});
test("plant care: rain coming → skip watering; dry heat → water the pots", () => {
  const wet = plantCare(hours(48, (i) => (i < 6 ? { precipitation: 2 } : {})), [{ id: "a", type: "tender" }]);
  assert.equal(wet[0].actions.find((a) => a.kind === "water").text, "Skip watering: rain will do it");
  const dry = plantCare(hours(48, () => ({ temperature_2m: 30 })), [{ id: "p", type: "pots" }]);
  assert.match(dry[0].actions.find((a) => a.kind === "water").text, /pots dry out fast/);
  const gale = plantCare(hours(48, (i) => (i === 3 ? { wind_gusts_10m: 85 } : {})), [{ id: "x", type: "hardy" }]);
  assert.equal(gale[0].actions[0].kind, "wind");
  assert.equal(plantSpec({ type: "tender", cold: 7 }).cold, 7);
  assert.equal(plantSpec({ type: "nope" }).id, "tender");
  assert.ok(PLANT_TYPES.length >= 10);
  assert.equal(leafTemp({ temperature_2m: 5, cloud_cover: 90, wind_speed_10m: 20 }), 5);
});

/* --------------------------------------------------------------- pollen */
test("pollen calendar: birch peaks in April up north, October down south; tropics flagged", () => {
  const n = seasonCalendar(52), s = seasonCalendar(-37), t = seasonCalendar(5);
  assert.equal(n.rows.find((r) => r.key === "birch_pollen").months[3], 3);
  assert.equal(s.rows.find((r) => r.key === "birch_pollen").months[9], 3);
  assert.ok(t.tropics && !n.tropics);
  assert.ok(!seasonCalendar(60).rows.some((r) => r.key === "olive_pollen"), "no olive pollen in the far north");
  assert.deepEqual(inSeason(n, 5), ["grass_pollen"]);
  assert.deepEqual(inSeason(seasonCalendar(40), 5).sort(), ["grass_pollen", "olive_pollen"]);
});
test("dailyPollen splits at local midnight and keeps the daily max", () => {
  const off = offsetFn({ timezone: "Europe/Berlin", utc_offset_seconds: 3600 });
  const t0 = utc(2026, 4, 9, 22); // 00:00 CEST 10 Apr
  const time = Array.from({ length: 48 }, (_, i) => t0 + i * 3600);
  const hourly = { time, birch_pollen: time.map((_, i) => (i < 24 ? i : 100 - i)), grass_pollen: time.map(() => null) };
  const d = dailyPollen(hourly, off);
  assert.equal(d.length, 2);
  assert.equal(d[0].day, t0);
  assert.equal(d[0].values.birch_pollen, 23);
  assert.equal(d[1].values.birch_pollen, 76);
  assert.equal(d[0].values.grass_pollen, null);
  const lvl = (k, v) => ({ level: v >= 100 ? 4 : v >= 50 ? 3 : v >= 10 ? 2 : v >= 1 ? 1 : 0 });
  assert.equal(worstFor(d[1].values, ["birch_pollen"], lvl).level, 3);
  assert.equal(worstFor(d[1].values, ["grass_pollen"], lvl), null);
});

/* -------------------------------------------------------------- windows */
test("airing: cool evening after a hot day → open; hotter outside / rain / smoke → shut", () => {
  const x = { indoor: 23, hotDay: true };
  assert.equal(airingHour({ temperature_2m: 19, dew_point_2m: 12 }, x).mode, "cool");
  assert.equal(airingHour({ temperature_2m: 29, dew_point_2m: 12 }, x).mode, "shut");
  assert.equal(airingHour({ temperature_2m: 19, precipitation: 1 }, x).why, "rain");
  assert.equal(airingHour({ temperature_2m: 19 }, { ...x, aqi: 160 }).why, "poor air");
  assert.equal(airingHour({ temperature_2m: 19 }, { ...x, pollen: 3 }).why, "high pollen");
  assert.equal(airingHour({ temperature_2m: 15, dew_point_2m: 6 }, { indoor: 21, hotDay: false }).mode, "air");
});
test("airingPlan finds the cooling window and says so", () => {
  const rows = Array.from({ length: 24 }, (_, i) => ({ t: 3600 * i, temperature_2m: i < 6 ? 30 : i < 14 ? 18 : 27, dew_point_2m: 12 }));
  const plan = airingPlan(rows, { indoor: 22 });
  assert.ok(plan.hotDay);
  assert.deepEqual([plan.cool.from, plan.cool.to], [6 * 3600, 14 * 3600]);
  assert.match(airingLine(plan, (t) => `${t / 3600}h`), /^Keep windows shut for now \(hotter outside\)\. Open them to cool the house from about 6h\.$/);
});

/* ---------------------------------------------------------------- roads */
test("windscreen frost: clear calm night at +2 °C → likely; cloudy and breezy → unlikely", () => {
  assert.equal(windscreenFrost([{ t: 1, temperature_2m: 2, dew_point_2m: 0.5, cloud_cover: 10, wind_speed_10m: 4 }]).level, 2);
  assert.equal(windscreenFrost([{ t: 1, temperature_2m: 2, dew_point_2m: 0.5, cloud_cover: 95, wind_speed_10m: 25 }]).level, 0);
  assert.equal(windscreenFrost([{ t: 1, temperature_2m: -3 }]).level, 3);
});
test("black ice: rain then a freeze within hours; freezing rain at once", () => {
  const rows = [
    { t: 0, temperature_2m: 3, precipitation: 1.2, snowfall: 0 }, { t: 1, temperature_2m: 2, precipitation: 0.5, snowfall: 0 },
    { t: 2, temperature_2m: 1, precipitation: 0 }, { t: 3, temperature_2m: -0.5, precipitation: 0 }];
  const b = blackIce(rows);
  assert.equal(b.level, 2); assert.equal(b.t, 3); assert.equal(b.why, "wet roads freezing");
  assert.equal(blackIce([{ t: 0, temperature_2m: -1, weather_code: 66 }]).level, 3);
  assert.equal(blackIce([{ t: 0, temperature_2m: -5, precipitation: 0, dew_point_2m: -12, wind_speed_10m: 20 }]).level, 0);
  // Dry for many hours before the freeze: no black ice.
  const late = [{ t: 0, temperature_2m: 4, precipitation: 2 }, ...Array.from({ length: 6 }, (_, i) => ({ t: i + 1, temperature_2m: 4, precipitation: 0 })), { t: 9, temperature_2m: -1, precipitation: 0 }];
  assert.equal(blackIce(late).level, 0);
});
test("airing the rooms only in waking hours", () => {
  assert.equal(airingHour({ temperature_2m: 14, dew_point_2m: 6 }, { indoor: 21, hour: 3 }).mode, "neutral");
  assert.equal(airingHour({ temperature_2m: 14, dew_point_2m: 6 }, { indoor: 21, hour: 10 }).mode, "air");
});
