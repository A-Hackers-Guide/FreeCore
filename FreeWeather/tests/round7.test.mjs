// Tests for round 7: forecast confidence from the ensemble (confidence.js),
// the forecast check (verify.js), the radar nowcast and storm proximity
// (nowcast.js), "why so warm / cold" and on-this-day (why.js), the season
// ahead (outlook.js), plus round 6 fixes: the TV place cycle (tvcycle.js),
// a commute across two time zones (roads.js commuteTrips) and hero contrast
// with animated rain / snow (contrast.js).
// Run: node --test FreeWeather/tests/round7.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { ensembleDays, sureness, sureText, shareWords, byDate, dateKey, leadNote } from "../confidence.js";
import { verifyDays, verifyScore, missWords, rainWords, yesterdayLine } from "../verify.js";
import { worldPx, tilesFor, decode, pixelDbz, rate, intensity, motion, velocity, extrapolate, nowcastWords, stormCells, stormWords, kmPerPx, compassWord, NO_ECHO } from "../nowcast.js";
import { whyReasons, dateTrend, whyToday, onThisDay } from "../why.js";
import { tempWords, rainShare, rainWords as outlookRain, outlookRows, outlookSummary } from "../outlook.js";
import { makeCycler } from "../tvcycle.js";
import { commuteTrips } from "../roads.js";
import { heroInk, backdrops, particleColors, contrast, over, INK } from "../contrast.js";
import { offsetFn } from "../tz.js";

const utc = (y, mo, d, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h, mi) / 1000;

/* ---------------------------------------------------------- confidence */
function ens(days) {
  // days: [{ hi: [...members], lo: [...], rain: [...] }]
  const daily = { time: days.map((_, i) => utc(2026, 12, 4 + i)) };
  const n = days[0].hi.length;
  for (let m = 0; m < n; m++) {
    const suf = m ? "_member" + String(m).padStart(2, "0") : "";
    daily["temperature_2m_max" + suf] = days.map((d) => d.hi[m]);
    daily["temperature_2m_min" + suf] = days.map((d) => d.lo[m]);
    daily["precipitation_sum" + suf] = days.map((d) => d.rain[m]);
  }
  return { timezone: "GMT", utc_offset_seconds: 0, daily };
}
const fill = (n, f) => Array.from({ length: n }, (_, i) => f(i));

test("confidence: runs that agree are 'very sure'; a wet/dry coin toss with a wide spread is not", () => {
  const j = ens([
    { hi: fill(51, (i) => 8 + (i % 3) * 0.3), lo: fill(51, () => 2), rain: fill(51, () => 0) },
    { hi: fill(51, (i) => 4 + (i % 10)), lo: fill(51, (i) => -2 + (i % 6)), rain: fill(51, (i) => (i % 2 ? 6 : 0)) },
  ]);
  const days = ensembleDays(j);
  assert.equal(days.length, 2);
  assert.equal(days[0].n, 51);
  const a = sureness(days[0]), b = sureness(days[1]);
  assert.equal(a.level, "high");
  assert.ok(b.score < 45 && (b.level === "low" || b.level === "verylow"), JSON.stringify(b));
  assert.match(sureText(days[0]), /agree closely on the temperature \(within about 1°\)/);
  assert.match(sureText(days[1]), /far apart on the temperature/);
  assert.match(sureText(days[0]), /keep it dry/);
  assert.match(sureText(days[1]), /5 in 10 runs bring 1 mm or more/);
});
test("confidence: plain words for shares and long lead times; dates match across DST", () => {
  assert.equal(shareWords(0), "none of the runs");
  assert.equal(shareWords(0.81), "8 in 10 runs");
  assert.equal(shareWords(1), "all the runs");
  assert.equal(leadNote(2), "");
  assert.match(leadNote(10), /trend, not a promise/);
  // London, the night the clocks go back (25 Oct 2026): local midnight 24 Oct is 23:00 UTC on the 23rd.
  const off = offsetFn({ timezone: "Europe/London", utc_offset_seconds: 3600 });
  assert.equal(dateKey(utc(2026, 10, 23, 23), off), "2026-10-24");
  assert.equal(dateKey(utc(2026, 10, 26, 0), off), "2026-10-26");
  const m = byDate([{ t: utc(2026, 10, 24, 23) }], off);
  assert.ok(m.has("2026-10-25"));
});

/* ---------------------------------------------------------- forecast check */
// London across the clocks going back (25 Oct 2026 has 25 hours).
function prevRuns() {
  const t0 = utc(2026, 10, 18, 23), t1 = utc(2026, 10, 29, 0), hourly = { time: [] };
  const keys = ["temperature_2m", "temperature_2m_previous_day1", "temperature_2m_previous_day2", "temperature_2m_previous_day3", "precipitation", "precipitation_previous_day1", "precipitation_previous_day2", "precipitation_previous_day3"];
  for (const k of keys) hourly[k] = [];
  for (let t = t0; t < t1; t += 3600) {
    const hr = new Date(t * 1000).getUTCHours();
    const temp = 10 + 5 * Math.sin(((hr - 9) / 24) * 2 * Math.PI);
    const wetDay = new Date(t * 1000).getUTCDate() % 2 === 0;
    hourly.time.push(t);
    hourly.temperature_2m.push(temp);
    hourly.temperature_2m_previous_day1.push(temp + 1);
    hourly.temperature_2m_previous_day2.push(temp - 2);
    hourly.temperature_2m_previous_day3.push(temp + 3);
    hourly.precipitation.push(wetDay ? 0.2 : 0);
    hourly.precipitation_previous_day1.push(wetDay ? 0.2 : 0);
    hourly.precipitation_previous_day2.push(0);
    hourly.precipitation_previous_day3.push(0.5);
  }
  return { timezone: "Europe/London", utc_offset_seconds: 0, hourly };
}
test("forecast check: whole local days across a DST change, misses per lead time", () => {
  const now = utc(2026, 10, 28, 12);
  const days = verifyDays(prevRuns(), null, { now, days: 7 });
  assert.equal(days.length, 7);
  assert.equal(days[0].day, -1);
  assert.equal(days[0].actual.src, "model");
  const dst = days.find((d) => d.t === utc(2026, 10, 24, 23)); // local midnight of the 25th (BST)
  assert.ok(dst, "the 25-hour day is there");
  const s = verifyScore(days);
  assert.ok(Math.abs(s[1].hi - 1) < 0.01, "day-ahead highs 1° off");
  assert.ok(Math.abs(s[2].hi - 2) < 0.01);
  assert.ok(s[1].bias > 0.9, "runs warm");
  assert.equal(s[1].rainRight, s[1].rainDays, "day-ahead rain was right every day");
  assert.ok(s[3].rainRight < s[3].rainDays, "3-day-ahead rain was wrong on dry days");
  const line = yesterdayLine(days);
  assert.match(line, /Yesterday's forecast high was 16°; it reached 15° \(1° too warm\)/);
});
test("forecast check: ERA5 replaces the model where it's ready", () => {
  const now = utc(2026, 10, 28, 12);
  const arch = { timezone: "Europe/London", utc_offset_seconds: 0, daily: { time: [utc(2026, 10, 21, 23)], temperature_2m_max: [12.5], temperature_2m_min: [4], precipitation_sum: [3] } };
  const days = verifyDays(prevRuns(), arch, { now });
  const d = days.find((x) => x.t === utc(2026, 10, 21, 23));
  assert.equal(d.actual.src, "era5");
  assert.equal(d.actual.hi, 12.5);
});
test("forecast check: miss and rain words", () => {
  assert.equal(missWords(10.2, 10), "spot on");
  assert.equal(missWords(8, 10), "2° too cold");
  assert.equal(rainWords(0, 0.2), "dry, as forecast");
  assert.match(rainWords(0, 6), /forecast dry, 6.0 mm fell/);
  assert.match(rainWords(5, 0), /stayed mostly dry/);
  assert.equal(verifyDays(null).length, 0);
});

/* ---------------------------------------------------------- radar nowcast */
function blobField(w, h, cx, cy, peak = 40, r = 8) {
  const f = new Float32Array(w * h).fill(NO_ECHO);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.hypot(x - cx, y - cy); if (d <= r) f[y * w + x] = peak - d; }
  return f;
}
test("nowcast: decoding the tile colours back to dBZ, and the rain rate", () => {
  // Real colours from a tile: transparent, 10 dBZ (light brown, translucent), 16 dBZ, 40 dBZ orange, 55 dBZ pink.
  const px = new Uint8ClampedArray([0, 0, 0, 0, 206, 192, 135, 150, 108, 209, 235, 255, 255, 170, 0, 255, 255, 170, 255, 255]);
  const d = decode(px, 5, 1);
  assert.deepEqual([...d], [NO_ECHO, 10, 16, 40, 55]);
  assert.equal(pixelDbz(1, 2, 3, 10), NO_ECHO, "faint pixels aren't echoes");
  assert.equal(rate(5), 0);
  assert.ok(Math.abs(rate(40) - 11.5) < 0.6, String(rate(40)));
  assert.equal(intensity(1), "light");
  assert.equal(intensity(20), "heavy");
});
test("nowcast: finds the motion of a moving shower and when it arrives", () => {
  const w = 256, h = 256, py = 128;
  const frames = [0, 1, 2].map((k) => ({ t: 1000 + k * 600, f: blobField(w, h, 100 + k * 8, py) }));
  const v = velocity(frames, w, h, { cx: 160, cy: py, win: 70 });
  assert.ok(v.ok);
  assert.ok(Math.abs(v.vx - 0.8) < 0.15 && Math.abs(v.vy) < 0.15, JSON.stringify(v));
  const series = extrapolate(frames[2].f, w, h, 160, py, v, 60);
  assert.equal(series[0].mmh, 0);
  const first = series.find((r) => r.mmh >= 0.2);
  // Shower edge at x = 116 + 8, sampling disc of 2 px: (160 − 124 − 2) / 0.8 ≈ 43 min.
  assert.ok(first && first.m >= 38 && first.m <= 50, "arrival minute " + (first && first.m));
  const words = nowcastWords(extrapolate(frames[2].f, w, h, 130, py, v, 60));
  assert.match(words, /starting in about \d+ min/);
  assert.match(nowcastWords(series.map((r) => ({ ...r, mmh: 0 }))), /No rain expected/);
  assert.match(nowcastWords(fill(61, (m) => ({ m, mmh: m < 20 ? 3 : 0 }))), /easing off in about 20 min/);
});
test("nowcast: too little rain → no motion, no false movement", () => {
  const w = 128, h = 128, f = new Float32Array(w * h).fill(NO_ECHO);
  const m = motion(f, f, w, h);
  assert.equal(m.ok, false);
});
test("nowcast: tiles wrap across ±180° and the poles are clamped", () => {
  const t = tilesFor(-16.85, 179.98);
  const xs = new Set(t.tiles.map((x) => x.x));
  assert.ok(xs.has(63) && xs.has(0), [...xs].join());
  assert.ok(t.px > 0 && t.px < t.w && t.py > 0 && t.py < t.h);
  const p = tilesFor(89.9, 15);
  assert.ok(p.tiles.every((x) => x.y >= 0 && x.y < 64));
  assert.ok(worldPx(90, 0).y >= 0);
  assert.ok(kmPerPx(0) > 2.4 && kmPerPx(0) < 2.5);
  assert.equal(compassWord(-90), "west");
});
test("nowcast: a strong cell to the west moving east is 'heading this way'", () => {
  const w = 256, h = 256, f = blobField(w, h, 100, 128, 55, 4);
  const s = stormCells(f, w, h, 140, 128, { km: 2, v: { vx: 0.8, vy: 0 } });
  assert.ok(s);
  assert.equal(s.dir, "west");
  assert.ok(s.approaching && s.etaMin > 30 && s.etaMin < 80, JSON.stringify(s));
  assert.match(stormWords(s), /to the west, moving this way/);
  const away = stormCells(f, w, h, 140, 128, { km: 2, v: { vx: -0.8, vy: 0 } });
  assert.equal(away.approaching, false);
  assert.equal(stormCells(blobField(w, h, 100, 128, 30), w, h, 140, 128), null, "30 dBZ isn't a storm");
});

/* ---------------------------------------------------------- why & on this day */
function fcDay({ wd = 200, ws = 20, sun = 30000, dayLen = 36000, cloud = 20, rh = 60, dew = 8, snow = 0, rainH = 0 } = {}) {
  const t0 = utc(2026, 12, 4), hourly = { time: [], cloud_cover: [], relative_humidity_2m: [], dew_point_2m: [], snow_depth: [] };
  for (let i = 0; i < 24; i++) { hourly.time.push(t0 + i * 3600); hourly.cloud_cover.push(cloud); hourly.relative_humidity_2m.push(rh); hourly.dew_point_2m.push(dew); hourly.snow_depth.push(snow); }
  return { hourly, daily: { time: [t0], temperature_2m_max: [16], temperature_2m_min: [9], wind_direction_10m_dominant: [wd], wind_speed_10m_max: [ws], sunshine_duration: [sun], daylight_duration: [dayLen], precipitation_hours: [rainH] } };
}
test("why: southerly wind and sunshine explain a warm day up north; the south is the cold side down south", () => {
  const r = whyReasons(fcDay(), 0, 6, { lat: 51 }).map((x) => x.k);
  assert.deepEqual(r, ["wind", "sun"]);
  const sh = whyReasons(fcDay(), 0, 6, { lat: -34 }).map((x) => x.k);
  assert.ok(!sh.includes("wind"), "a southerly in the southern hemisphere doesn't bring warm air");
  const cold = whyReasons(fcDay({ wd: 190, cloud: 95, sun: 1000, snow: 0.1, rainH: 0 }), 0, -6, { lat: -34 }).map((x) => x.k);
  assert.deepEqual(cold, ["wind", "cloud", "snow"]);
  assert.equal(whyReasons(fcDay(), 0, null).length, 0);
});
test("why: the long-term trend for the date, the headline and records", () => {
  const rows = [];
  for (let y = 1996; y < 2026; y++) for (const md of [1201, 1202, 1203, 1204, 1205, 1206, 1207]) rows.push([md, y, 8 + (y - 1996) * 0.05, 2, 1, 3]);
  const clim = { rows };
  const tr = dateTrend(clim, 12, 4);
  assert.ok(Math.abs(tr.perDecade - 0.5) < 0.01, JSON.stringify(tr));
  const n = { hi: 9.4, recHi: { v: 15, y: 2020 }, recLo: { v: -8, y: 2010 } };
  const w = whyToday(fcDay(), clim, 0, { n, month: 12, day: 4, lat: 51 });
  assert.ok(w.big);
  assert.match(w.title, /7° warmer than normal/);
  assert.equal(w.record, "hi");
  assert.ok(w.reasons.some((r) => r.k === "trend"));
  assert.equal(whyToday(fcDay(), clim, 0, { n: null, month: 12, day: 4 }), null);
});
test("on this day: wettest, snowy years, ten years ago", () => {
  const rows = [];
  for (let y = 1996; y < 2026; y++) rows.push([1204, y, 8 + (y % 5), y % 7 - 2, y === 2010 ? 31 : y % 3 ? 0 : 2, y === 2005 || y === 2010 ? 73 : 3]);
  const o = onThisDay({ rows }, 12, 4, { thisYear: 2026 });
  assert.equal(o.years, 30);
  assert.deepEqual(o.wettest, { y: 2010, mm: 31 });
  assert.deepEqual(o.snowYears, [2005, 2010]);
  assert.equal(o.tenAgo[1], 2016);
  assert.equal(onThisDay({ rows: rows.slice(0, 3) }, 12, 4), null);
});

/* ---------------------------------------------------------- season ahead */
test("outlook: anomaly words stay modest; summary of three months", () => {
  assert.equal(tempWords(0.3), "near normal");
  assert.equal(tempWords(0.9), "a little warmer than usual");
  assert.equal(tempWords(-2), "colder than usual");
  assert.equal(tempWords(3.5), "much warmer than usual");
  assert.ok(Math.abs(rainShare(10, 60) - 0.2) < 1e-9);
  assert.equal(rainShare(1, 1), null, "no usual rain → no percentage");
  assert.equal(outlookRain(0.05), "normal rain and snow");
  assert.equal(outlookRain(-0.4), "drier than usual");
  const rows = outlookRows({ time: ["2026-12-01", "2027-01-01", "2027-02-01", "2027-03-01"], temperature_2m_anomaly: [0.7, 1.2, 1.0, null], precipitation_mean: [62, 64, 60, 60], precipitation_anomaly: [4.6, 5.2, 9.9, 1] });
  assert.equal(rows.length, 3, "rows without data are skipped");
  const s = outlookSummary(rows, { monthName: (x) => x.slice(0, 7) });
  assert.match(s, /^2026-12 to 2027-02: a little warmer than usual \(\+1\.0° on average\), a little wetter than usual\./);
});

/* ---------------------------------------------------------- TV place cycle */
function fakeClock() {
  let now = 0, id = 0;
  const timers = new Map();
  return {
    now: () => now,
    setT: (f, ms) => { timers.set(++id, { f, at: now + ms }); return id; },
    clearT: (t) => timers.delete(t),
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...timers].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        timers.delete(next[0]); now = next[1].at; next[1].f();
      }
      now = end;
    },
  };
}
test("TV cycle: steps once after 60 s even when the TV redraws in between", () => {
  const c = fakeClock(); let steps = 0;
  const cy = makeCycler({ now: c.now, setT: c.setT, clearT: c.clearT, step: () => steps++ });
  cy.sync(true, "a");
  c.advance(30e3); cy.sync(true, "a"); // a forecast update redraws the TV
  c.advance(20e3); cy.sync(true, "a");
  assert.equal(steps, 0);
  c.advance(10e3);
  assert.equal(steps, 1, "60 s after the place appeared, not 60 s after the last redraw");
  cy.sync(true, "b"); // the next place is drawn
  c.advance(59e3); assert.equal(steps, 1);
  c.advance(1e3); assert.equal(steps, 2);
});
test("TV cycle: hidden at the deadline → steps when visible again; off cancels", () => {
  const c = fakeClock(); let steps = 0, vis = false, onVis = null;
  const cy = makeCycler({ now: c.now, setT: c.setT, clearT: c.clearT, visible: () => vis, onVisible: (f) => { onVis = f; }, step: () => steps++ });
  cy.sync(true, "a");
  c.advance(61e3);
  assert.equal(steps, 0); assert.equal(cy.waiting, true);
  cy.sync(true, "a"); // a redraw while hidden must not lose the pending step
  vis = true; onVis();
  assert.equal(steps, 1);
  cy.sync(true, "b"); cy.sync(false, "b");
  c.advance(120e3);
  assert.equal(steps, 1);
});

/* ---------------------------------------------------------- commute, two zones */
test("commute across a time-zone line: out on the home clock, back on the work clock", () => {
  const chicago = offsetFn({ timezone: "America/Chicago" }), detroit = offsetFn({ timezone: "America/Detroit" });
  const c = { out: "08:00", back: "17:00", days: [1, 2, 3, 4, 5] };
  const now = utc(2026, 12, 2, 12); // Wed 06:00 in Chicago
  const t = commuteTrips(c, chicago, detroit, now);
  assert.deepEqual(t.map((x) => x.kind), ["out", "back"]);
  assert.equal(t[0].t, utc(2026, 12, 2, 14), "08:00 CST");
  assert.equal(t[1].t, utc(2026, 12, 2, 22), "17:00 EST, not 17:00 CST (23:00 UTC)");
  const same = commuteTrips(c, chicago, null, now);
  assert.equal(same[1].t, utc(2026, 12, 2, 23));
  // Friday 17:30 Detroit time is already the weekend-bound trip home; the next out is Monday.
  const fri = commuteTrips(c, chicago, detroit, utc(2026, 12, 4, 22, 30));
  assert.equal(fri[0].kind, "out");
  assert.equal(fri[0].t, utc(2026, 12, 7, 14));
});

/* ---------------------------------------------------------- contrast with particles */
const KINDS = ["clear", "mostly", "partly", "cloudy", "fog", "drizzle", "rain", "showers", "heavyrain", "snow", "sleet", "thunder"];
test("hero text stays at AA (4.5:1) with rain streaks and snowflakes behind it, day and night, TV too", () => {
  for (const k of KINDS) for (const day of [true, false]) for (const ink of [null, "light"]) {
    const r = heroInk(k, day, ink ? { ink } : {});
    const top = r.ink === "light" ? [0, 0, 0] : [255, 255, 255];
    const worst = Math.min(...backdrops(k, day).map((c) => contrast(over(c, top, r.scrim), INK[r.ink])));
    assert.ok(worst >= 4.5, `${k} ${day ? "day" : "night"} ${ink || "auto"}: ${worst.toFixed(2)}`);
  }
});
test("particles are counted for wet kinds only; night skies keep white text", () => {
  assert.equal(particleColors("clear", true).length, 0);
  assert.equal(particleColors("sleet", false).length, 2);
  assert.ok(backdrops("rain", false).length > backdrops("rain", false, { particles: false }).length);
  for (const k of KINDS) assert.equal(heroInk(k, false).ink, "light", k + " at night");
});
test("commute across the spring DST change (US, 14 Mar 2027) keeps wall-clock times at both ends", () => {
  const chicago = offsetFn({ timezone: "America/Chicago" }), detroit = offsetFn({ timezone: "America/Detroit" });
  const t = commuteTrips({ out: "08:00", back: "17:00", days: [1, 2, 3, 4, 5] }, chicago, detroit, utc(2027, 3, 13, 18));
  assert.equal(t[0].t, utc(2027, 3, 15, 13), "08:00 CDT Monday");
  assert.equal(t[1].t, utc(2027, 3, 15, 21), "17:00 EDT Monday");
});
