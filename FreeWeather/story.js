// The weather as a story: the next 24 hours told period by period ("This
// afternoon: showers likely, 12–15°, breezy"), when rain starts or stops,
// why it feels warmer or colder than the thermometer says, and a week-ahead
// paragraph (best day, wettest day, trend). Pure functions with no browser
// or suite imports (unit-tested in tests/); screens pass formatters in `f`
// so the text follows the user's units and clock.

import { offsetFn, localDayNum, localHourAt } from "./tz.js";

const DEF = {
  T: (c) => Math.round(c) + "°",
  dT: (c) => Math.round(Math.abs(c)) + "°",
  P: (mm) => (mm < 10 ? mm.toFixed(1) : Math.round(mm)) + " mm",
  W: (k) => Math.round(k) + " km/h",
  time: (t) => new Date(t * 1000).toISOString().slice(11, 16),
  day: (t) => new Date(t * 1000).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }),
};
const fm = (f) => ({ ...DEF, ...(f || {}) });
// DST-aware: the offset is looked up for each moment in the place's zone.
const off = (fc) => offsetFn(fc);
const localDay = localDayNum;
const localHr = localHourAt;
export function hourAt(fc, ts) {
  const t = fc.hourly.time;
  let i = t.findIndex((x) => x > ts) - 1;
  if (i < 0) i = ts < t[0] ? 0 : t.length - 1;
  return i;
}
export function dayAt(fc, ts) {
  const t = fc.daily.time;
  const i = t.findIndex((x) => x > ts) - 1;
  return i < 0 ? 0 : i;
}

/* ------------------------------------------------------------ conditions */
const wetCode = (c) => c >= 51;
const kindOf = (c) => (c >= 95 ? "storm" : (c >= 71 && c <= 77) || c === 85 || c === 86 ? "snow" : [56, 57, 66, 67].includes(c) ? "ice" : c >= 61 ? "rain" : c >= 51 ? "drizzle" : c === 45 || c === 48 ? "fog" : "dry");
const isWetHour = (r) => (r.precipitation ?? 0) >= 0.1 || ((r.precipitation_probability ?? 0) >= 50 && wetCode(r.weather_code));
const PRECIP_WORD = { storm: "thunderstorms", snow: "snow", ice: "freezing rain", rain: "rain", drizzle: "drizzle" };

function sky(rows) {
  const cc = rows.reduce((a, r) => a + (r.cloud_cover ?? 50), 0) / rows.length;
  const day = rows.filter((r) => r.is_day).length >= rows.length / 2;
  if (cc < 20) return day ? "sunny" : "clear";
  if (cc < 45) return day ? "mostly sunny" : "mostly clear";
  if (cc < 75) return "partly cloudy";
  return cc < 90 ? "mostly cloudy" : "cloudy";
}

// One period (a few hours) → its facts.
export function describePeriod(rows) {
  const temps = rows.map((r) => r.temperature_2m).filter((x) => x != null);
  const wet = rows.filter(isWetHour);
  const pop = Math.max(0, ...rows.map((r) => r.precipitation_probability ?? 0));
  const total = rows.reduce((a, r) => a + (r.precipitation ?? 0), 0);
  const gust = Math.max(0, ...rows.map((r) => r.wind_gusts_10m ?? 0));
  const wind = Math.max(0, ...rows.map((r) => r.wind_speed_10m ?? 0));
  const kinds = rows.map((r) => kindOf(r.weather_code));
  const fog = kinds.filter((k) => k === "fog").length >= Math.min(2, rows.length);
  let precip = null;
  if (kinds.includes("storm") && pop >= 30) precip = "storm";
  else if (wet.length) {
    const count = {};
    for (const r of wet) { const k = kindOf(r.weather_code); if (k !== "dry" && k !== "fog") count[k] = (count[k] || 0) + 1; }
    precip = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] || "rain";
  }
  return { lo: Math.min(...temps), hi: Math.max(...temps), pop, total, gust, wind, sky: sky(rows), precip, fog, wetHours: wet.length, hours: rows.length,
    showery: !!precip && wet.length < rows.length / 2 };
}

function periodName(t0, now, o) {
  const dd = localDay(t0, o) - localDay(now, o), hr = localHr(t0, o);
  const part = hr < 6 ? "night" : hr < 12 ? "morning" : hr < 18 ? "afternoon" : "evening";
  if (part === "night") return dd <= 0 ? "Overnight" : dd === 1 ? (localHr(now, o) >= 18 ? "Overnight" : "Tonight") : "Tomorrow night";
  if (dd <= 0) return part === "evening" ? "This evening" : "This " + part;
  if (dd === 1) return part === "evening" ? "Tomorrow evening" : "Tomorrow " + part;
  return "Later";
}

export function periodSentence(d, f) {
  f = fm(f);
  const bits = [];
  if (d.precip) {
    const w = PRECIP_WORD[d.precip];
    const how = d.precip === "storm" ? (d.pop >= 60 ? "likely" : "possible") : d.showery ? (d.precip === "rain" ? "showers" : `some ${w}`) : w;
    const lead = d.precip === "storm" ? `thunderstorms ${how}` : d.showery ? `${d.sky === "sunny" || d.sky === "mostly sunny" ? "sunny spells and " : ""}${how}` : `${d.total >= 10 && d.precip === "rain" ? "heavy rain" : w}`;
    bits.push(lead + (d.pop ? ` (${d.pop}%)` : "") + (d.total >= 1 ? `, ${f.P(d.total)}` : ""));
  } else if (d.fog) bits.push("foggy" + (d.sky.includes("sun") ? ", then brighter" : ""));
  else bits.push(d.sky + (d.pop >= 25 ? `, ${d.pop}% chance of a shower` : ""));
  bits.push(Math.round(d.hi - d.lo) <= 1 ? "around " + f.T(d.hi) : `${f.T(d.lo)} to ${f.T(d.hi)}`);
  if (d.gust >= 70) bits.push(`stormy gusts to ${f.W(d.gust)}`);
  else if (d.gust >= 50) bits.push(`windy, gusts to ${f.W(d.gust)}`);
  else if (d.wind >= 25 || d.gust >= 38) bits.push("breezy");
  const s = bits.join(", ");
  return s[0].toUpperCase() + s.slice(1) + ".";
}

// The next `hours` split into morning / afternoon / evening / night periods.
export function weatherStory(fc, f, { hours = 24, now = Date.now() / 1000 } = {}) {
  f = fm(f);
  const o = off(fc), h = fc.hourly, i0 = hourAt(fc, now);
  const rows = [];
  for (let i = i0; i < Math.min(h.time.length, i0 + hours); i++) { const r = { t: h.time[i] }; for (const k in h) if (k !== "time") r[k] = h[k][i]; rows.push(r); }
  if (!rows.length) return { periods: [], changes: [], headline: "" };
  const bucket = (t) => { const hr = localHr(t, o); return localDay(t - 6 * 3600, o) * 4 + (hr < 6 ? 3 : hr < 12 ? 0 : hr < 18 ? 1 : 2); };
  const groups = [];
  for (const r of rows) { const b = bucket(r.t); if (!groups.length || groups.at(-1).b !== b) groups.push({ b, rows: [] }); groups.at(-1).rows.push(r); }
  // A sliver of a period (under 2 h) joins the next one.
  if (groups.length > 1 && groups[0].rows.length < 2) { groups[1].rows.unshift(...groups[0].rows); groups.shift(); }
  const periods = groups.map((g) => { const d = describePeriod(g.rows); return { name: periodName(g.rows.at(-1).t, now, o), from: g.rows[0].t, to: g.rows.at(-1).t + 3600, ...d, text: periodSentence(d, f) }; });
  // Turning points: rain starting or stopping, a big temperature drop.
  const changes = [];
  let wetNow = isWetHour(rows[0]);
  for (let k = 1; k < rows.length; k++) {
    const w = isWetHour(rows[k]);
    if (w !== wetNow) {
      const kind = kindOf(rows[w ? k : k - 1].weather_code);
      const what = kind === "snow" ? "Snow" : kind === "storm" ? "Storms" : kind === "drizzle" ? "Drizzle" : "Rain";
      changes.push({ t: rows[k].t, kind: w ? "start" : "stop", text: `${what} ${w ? "likely from" : "clearing by"} about ${f.time(rows[k].t)}.` });
      wetNow = w;
      if (changes.length >= 3) break;
    }
  }
  for (let k = 3; k < rows.length; k++) {
    const drop = (rows[k - 3].temperature_2m ?? 0) - (rows[k].temperature_2m ?? 0);
    if (drop >= 6) { changes.push({ t: rows[k].t, kind: "drop", text: `Temperature falls quickly around ${f.time(rows[k].t)} (${f.dT(drop)} in 3 hours).` }); break; }
  }
  changes.sort((a, b) => a.t - b.t);
  const headline = periods.length ? `${periods[0].name}: ${periods[0].text.charAt(0).toLowerCase() + periods[0].text.slice(1)}` : "";
  return { periods, changes, headline };
}

/* ----------------------------------------------------------- feels like */
// Why does it feel warmer or colder than it is? r: one hourly / current row.
export function feelsWhy(r, f) {
  f = fm(f);
  const t = r.temperature_2m, a = r.apparent_temperature;
  if (t == null || a == null) return { delta: 0, headline: "", reasons: [] };
  const d = a - t, reasons = [];
  const wind = r.wind_speed_10m ?? 0, rh = r.relative_humidity_2m ?? 50, dew = r.dew_point_2m, sunny = r.is_day && (r.cloud_cover ?? 100) < 40 && (r.uv_index ?? 0) >= 3;
  if (d < -1 && wind >= 8 && t <= 15) reasons.push(`Wind chill: the ${f.W(wind)} wind carries heat away from your skin faster.`);
  if (d > 1 && t >= 18 && (rh >= 55 || (dew ?? 0) >= 16)) reasons.push(`Humidity: with the dew point at ${dew != null ? f.T(dew) : rh + "%"}, sweat evaporates slowly, so your body cools less.`);
  if (sunny && t >= 5) reasons.push("Sunshine: in direct sun it feels several degrees warmer still; in the shade, closer to the air temperature.");
  if (rh < 30 && t >= 24) reasons.push("Very dry air: sweat evaporates quickly, which cools you, but you lose water faster than you notice.");
  if (d < -1 && wind < 8 && rh >= 80 && t <= 10) reasons.push("Damp, raw air feels colder than dry air at the same temperature.");
  if (!reasons.length && d < -1) reasons.push("A breeze and the moisture in the air make it feel cooler.");
  if (!reasons.length && d > 1) reasons.push("Moisture in the air makes it feel warmer.");
  const headline = Math.abs(d) < 1.5 ? "Feels about the same as the thermometer." : `Feels ${f.dT(d)} ${d < 0 ? "colder" : "warmer"} than it is.`;
  return { delta: d, headline, reasons };
}

/* ------------------------------------------------------------ week ahead */
// Comfort score for a whole day (0–100): mild, dry, calm, some sun.
export function dayScore(dl, d) {
  const hi = dl.temperature_2m_max[d] ?? 15, pop = dl.precipitation_probability_max?.[d] ?? 0, rain = dl.precipitation_sum[d] ?? 0, gust = dl.wind_gusts_10m_max?.[d] ?? 0;
  const sun = dl.sunshine_duration?.[d] != null && dl.daylight_duration?.[d] ? dl.sunshine_duration[d] / dl.daylight_duration[d] : 0.5;
  let s = 100 - (hi < 16 ? (16 - hi) * 2.5 : hi > 27 ? (hi - 27) * 4 : 0) - pop * 0.35 - Math.min(40, rain * 4) - Math.max(0, gust - 35) * 0.8 + sun * 15;
  if ((dl.weather_code[d] ?? 0) >= 95) s -= 20;
  return Math.max(0, Math.min(100, Math.round(s)));
}
export function weekAhead(fc, f, { now = Date.now() / 1000, days = 7 } = {}) {
  f = fm(f);
  const dl = fc.daily, d0 = dayAt(fc, now), idx = [];
  for (let d = d0; d < Math.min(dl.time.length, d0 + days); d++) idx.push(d);
  if (idx.length < 3) return { text: "", best: null, wettest: null };
  const name = (d) => (d === d0 ? "today" : d === d0 + 1 ? "tomorrow" : f.day(dl.time[d]));
  const scored = idx.map((d) => ({ d, s: dayScore(dl, d) }));
  const best = scored.slice().sort((a, b) => b.s - a.s || a.d - b.d)[0];
  const wet = idx.map((d) => ({ d, mm: dl.precipitation_sum[d] ?? 0 })).sort((a, b) => b.mm - a.mm)[0];
  const parts = [];
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  parts.push(`${cap(name(best.d))} looks ${best.s >= 75 ? "best" : best.s >= 50 ? "like the pick of the week" : "least bad"} (${f.T(dl.temperature_2m_max[best.d])}${(dl.precipitation_sum[best.d] ?? 0) < 0.5 ? ", dry" : ""}).`);
  if (wet.mm >= 2) parts.push(`Wettest: ${name(wet.d)} with about ${f.P(wet.mm)}.`);
  else parts.push("Hardly any rain all week.");
  const dryDays = idx.filter((d) => (dl.precipitation_sum[d] ?? 0) < 0.5).length;
  if (wet.mm >= 2 && dryDays >= 2) parts.push(`${dryDays} of ${idx.length} days stay dry.`);
  const half = Math.floor(idx.length / 2), avg = (a) => a.reduce((s, d) => s + (dl.temperature_2m_max[d] ?? 0), 0) / a.length;
  const trend = avg(idx.slice(half)) - avg(idx.slice(0, half));
  if (trend >= 3) parts.push("Turning warmer later.");
  else if (trend <= -3) parts.push("Turning colder later.");
  const windy = idx.filter((d) => (dl.wind_gusts_10m_max?.[d] ?? 0) >= 60);
  if (windy.length) parts.push(`Windy on ${windy.slice(0, 2).map(name).join(" and ")}.`);
  const frost = idx.filter((d) => (dl.temperature_2m_min[d] ?? 5) <= 0).length;
  if (frost) parts.push(frost === 1 ? "One frosty night." : `${frost} frosty nights.`);
  return { text: parts.join(" "), best: best.d, wettest: wet.mm >= 2 ? wet.d : null, scores: scored };
}
