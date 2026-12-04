// Reads a raw Open-Meteo forecast (unix times) and derives what the screens
// show: the current hour, the next-hours window, a plain-language summary
// ("Rain starting in about 20 min"), pressure trend, daylight change...
import { codeLabel, isWet, isSnowy, T, tTime, tDay, P, W, dur, tempVal, units } from "./wx.js";
import { dayIndexAt } from "./tz.js";
import { dayKind, kindWord } from "./precip.js";

export const nowTs = () => Date.now() / 1000;

export function hourIndex(fc, ts = nowTs()) {
  const t = fc.hourly.time;
  let i = t.findIndex((x) => x > ts) - 1;
  if (i < 0) i = ts < t[0] ? 0 : t.length - 1;
  return i;
}
// Today's index in daily.time (local midnights, DST included). A saved
// forecast that ran out of days gives its last day, not the first.
export function dayIndex(fc, ts = nowTs()) {
  return dayIndexAt(fc.daily.time, ts).i;
}
export const H = (fc, k, i) => fc.hourly[k]?.[i];
export const Dv = (fc, k, i) => fc.daily[k]?.[i];

// Hourly rows from now for n hours.
export function nextHours(fc, n = 24, from = hourIndex(fc)) {
  const out = [], h = fc.hourly;
  for (let i = from; i < Math.min(h.time.length, from + n); i++) {
    const r = { i, t: h.time[i] };
    for (const k in h) if (k !== "time") r[k] = h[k][i];
    out.push(r);
  }
  return out;
}

// "Rain starting in about 25 min, lasting an hour." from 15-minute data.
export function nowcast(fc) {
  const m = fc.minutely_15;
  if (!m || !m.time) return "";
  const now = nowTs();
  const rows = m.time.map((t, i) => ({ t, p: m.precipitation[i] || 0, c: m.weather_code?.[i] })).filter((r) => r.t >= now - 900);
  if (rows.length < 3) return "";
  const wet = (r) => r.p >= 0.1;
  const snow = rows.some((r) => wet(r) && isSnowy(r.c));
  const what = snow ? "Snow" : "Rain";
  const minsTo = (t) => Math.max(5, Math.round((t - now) / 300) * 5);
  const span = (a, b) => { const mins = Math.round((b - a) / 60); return mins >= 90 ? `about ${Math.round(mins / 60)} hours` : mins >= 50 ? "about an hour" : `about ${mins} min`; };
  if (wet(rows[0])) {
    const stop = rows.find((r) => !wet(r));
    if (!stop) return `${what} for the next ${Math.round((rows.at(-1).t - now) / 3600) || 1}+ hours.`;
    return `${what} stopping in ${minsTo(stop.t) >= 60 ? span(now, stop.t) : "about " + minsTo(stop.t) + " min"}.`;
  }
  const start = rows.find(wet);
  if (!start) return "";
  const after = rows.slice(rows.indexOf(start)).find((r) => !wet(r));
  const heavy = rows.some((r) => r.p >= 2);
  return `${heavy ? "Heavy " + what.toLowerCase() : what} starting in ${minsTo(start.t) >= 60 ? span(now, start.t) : "about " + minsTo(start.t) + " min"}${after ? `, lasting ${span(start.t, after.t)}` : ""}.`;
}

// One-paragraph forecast summary in plain language.
export function summary(fc) {
  const u = units();
  const d = dayIndex(fc), i = hourIndex(fc), dl = fc.daily, tz = fc.timezone;
  const parts = [];
  const nc = nowcast(fc);
  if (nc) parts.push(nc);
  const wetNow = isWet(fc.current.weather_code);
  if (!nc && wetNow) parts.push(`${codeLabel(fc.current.weather_code)} at the moment, mostly light.`);
  // Rest of today: next precipitation in the next 12 h.
  const next = nextHours(fc, 12);
  const wetH = next.find((r) => (r.precipitation_probability ?? 0) >= 50 && isWet(r.weather_code));
  if (!nc && wetH && wetH.t - nowTs() > 3600) parts.push(`${isSnowy(wetH.weather_code) ? "Snow" : "Rain"} likely around ${tTime(wetH.t, tz)}.`);
  else if (!nc && !wetNow && !wetH && next.every((r) => (r.precipitation_probability ?? 0) < 25)) parts.push("No rain expected for the next 12 hours.");
  const gust = Math.max(...next.map((r) => r.wind_gusts_10m || 0));
  if (gust >= 50) parts.push(`Gusts up to ${W(gust)}.`);
  // Tomorrow vs today.
  if (dl.temperature_2m_max[d + 1] != null) {
    const diff = tempVal(dl.temperature_2m_max[d + 1]) - tempVal(dl.temperature_2m_max[d]);
    const word = Math.abs(diff) < 1.5 ? "similar to today" : `${Math.abs(Math.round(diff))}° ${diff > 0 ? "warmer" : "cooler"} than today`;
    parts.push(`Tomorrow: ${codeLabel(dl.weather_code[d + 1]).toLowerCase()}, ${word}.`);
  }
  return parts.join(" ");
}

export function pressureTrend(fc) {
  const i = hourIndex(fc), p = fc.hourly.pressure_msl;
  if (i < 3 || p[i] == null || p[i - 3] == null) return { trend: "steady", delta: 0 };
  const delta = p[i] - p[i - 3];
  return { trend: delta > 1 ? "rising" : delta < -1 ? "falling" : "steady", delta };
}

export function daylight(fc) {
  const d = dayIndex(fc), dl = fc.daily;
  const today = dl.daylight_duration[d], yest = dl.daylight_duration[d - 1];
  const change = yest != null ? today - yest : null;
  return { length: today, change, sunrise: dl.sunrise[d], sunset: dl.sunset[d] };
}

export function dayRange(fc, n) {
  const d = dayIndex(fc), dl = fc.daily;
  const hi = dl.temperature_2m_max.slice(d, d + n), lo = dl.temperature_2m_min.slice(d, d + n);
  return { min: Math.min(...lo.filter((x) => x != null)), max: Math.max(...hi.filter((x) => x != null)) };
}

// Text for sharing / messenger.
export function shareText(place, fc) {
  const c = fc.current, d = dayIndex(fc), dl = fc.daily;
  return `${place.name}: ${T(c.temperature_2m)} and ${codeLabel(c.weather_code).toLowerCase()} (feels like ${T(c.apparent_temperature)}). ` +
    `Today ${T(dl.temperature_2m_max[d])} / ${T(dl.temperature_2m_min[d])}, ${dl.precipitation_probability_max[d] ?? 0}% chance of ${kindWord(dayKind(dl, d))}${dl.precipitation_sum[d] ? " (" + P(dl.precipitation_sum[d]) + ")" : ""}. ` +
    `${tDay(dl.time[d + 1], fc.timezone)}: ${T(dl.temperature_2m_max[d + 1])} / ${T(dl.temperature_2m_min[d + 1])}, ${codeLabel(dl.weather_code[d + 1]).toLowerCase()}.`;
}

export { dur };
