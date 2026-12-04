// Your own alert rules ("frost tonight", "rain in the next hour", "gusts
// over 60 km/h tomorrow") checked against the forecast on the device.
// Pure functions (tested in tests/); rules-ui.js edits them (stored in
// localStorage freeweather.rules) and app.js checks them whenever new data
// arrives and every few minutes while FreeWeather is open.
// Values are kept in base units: °C, mm, cm, km/h, %, UV index, US AQI.

import { offsetFn, localMidnight, localHourAt, localDayNum, atLocal, nextMidnight } from "./tz.js";
import { text } from "./safe.js";

export const METRICS = [
  { id: "temp_below", label: "Temperature below", key: "temperature_2m", op: "<", kind: "temp", def: 0 },
  { id: "temp_above", label: "Temperature above", key: "temperature_2m", op: ">", kind: "temp", def: 30 },
  { id: "feels_below", label: "Feels like below", key: "apparent_temperature", op: "<", kind: "temp", def: -10 },
  { id: "feels_above", label: "Feels like above", key: "apparent_temperature", op: ">", kind: "temp", def: 32 },
  { id: "rain_chance", label: "Rain chance at least", key: "precipitation_probability", op: ">=", kind: "pct", def: 60 },
  { id: "rain_amount", label: "Rain in an hour at least", key: "precipitation", op: ">=", kind: "mm", def: 1 },
  { id: "snow", label: "Snowfall in an hour at least", key: "snowfall", op: ">=", kind: "cm", def: 1 },
  { id: "gust", label: "Wind gusts over", key: "wind_gusts_10m", op: ">", kind: "wind", def: 60 },
  { id: "uv", label: "UV index at least", key: "uv_index", op: ">=", kind: "uv", def: 7 },
  { id: "aqi", label: "Air quality (US AQI) over", key: "us_aqi", op: ">", kind: "aqi", def: 100, air: true },
  { id: "storm", label: "Thunderstorms", key: "weather_code", op: ">=", kind: "none", def: 95 },
  { id: "fog", label: "Visibility below", key: "visibility", op: "<", kind: "dist", def: 1000 },
];
export const metricById = (id) => METRICS.find((m) => m.id === id) || METRICS[0];

export const WINDOWS = [
  ["h1", "in the next hour"], ["h3", "in the next 3 hours"], ["h6", "in the next 6 hours"], ["h12", "in the next 12 hours"],
  ["h24", "in the next 24 hours"], ["tonight", "tonight"], ["tomorrow", "tomorrow"], ["h48", "in the next 2 days"],
];
export const windowLabel = (w) => (WINDOWS.find((x) => x[0] === w) || WINDOWS[3])[1];

export const PRESETS = [
  { name: "Frost tonight", metric: "temp_below", value: 0, window: "tonight" },
  { name: "Rain in the next hour", metric: "rain_chance", value: 60, window: "h1" },
  { name: "Snow in the next day", metric: "snow", value: 0.5, window: "h24" },
  { name: "Strong gusts tomorrow", metric: "gust", value: 60, window: "tomorrow" },
  { name: "Hot day tomorrow", metric: "temp_above", value: 30, window: "tomorrow" },
  { name: "Thunderstorms today", metric: "storm", value: 95, window: "h12" },
  { name: "High UV", metric: "uv", value: 7, window: "h12" },
  { name: "Unhealthy air", metric: "aqi", value: 100, window: "h12" },
];

const test = (op, v, x) => (op === "<" ? v < x : op === "<=" ? v <= x : op === ">" ? v > x : v >= x);

// Hour range [from, to) (unix s) a window covers. `offset`: the place's UTC
// offset in seconds, or a ts → offset function (tz.js offsetFn) so "tonight"
// and "tomorrow" stay right across a daylight-saving change (23 / 25 h days).
export function windowRange(w, now, offset) {
  if (w === "tonight") {
    const d0 = localMidnight(now, offset), hr = localHourAt(now, offset);
    // After midnight (before 6:00) "tonight" is the rest of this night.
    if (hr < 6) return [now, atLocal(d0, 8, offset)];
    return [Math.max(now, atLocal(d0, 18, offset)), atLocal(d0, 32, offset)];
  }
  if (w === "tomorrow") { const d1 = nextMidnight(now, offset); return [d1, nextMidnight(d1, offset)]; }
  const n = +w.slice(1) || 12;
  return [now - 1800, now + n * 3600];
}

// First hour that triggers the rule: { t, v } or null.
export function evaluate(rule, fc, aq, now = Date.now() / 1000) {
  const m = metricById(rule.metric);
  const src = m.air ? aq?.hourly : fc?.hourly;
  if (!src?.time || !src[m.key]) return null;
  const off = offsetFn(fc?.hourly ? fc : aq || fc);
  const [a, b] = windowRange(rule.window, now, off);
  const value = m.kind === "none" ? m.def : +rule.value;
  for (let i = 0; i < src.time.length; i++) {
    const t = src.time[i];
    if (t + 3600 <= a || t >= b) continue;
    const v = src[m.key][i];
    if (v == null) continue;
    if (test(m.op, v, value)) return { t, v };
  }
  return null;
}

// "Temperature below 0° tonight" (fmt: { temp, mm, cm, wind, dist } formatters).
export function describe(rule, f = {}) {
  const m = metricById(rule.metric);
  const F = { temp: (c) => Math.round(c) + "°", mm: (x) => x + " mm", cm: (x) => x + " cm", wind: (x) => Math.round(x) + " km/h", pct: (x) => x + "%", uv: (x) => String(x), aqi: (x) => String(x), dist: (x) => x + " m", ...f };
  const what = m.kind === "none" ? m.label : `${m.label} ${F[m.kind] ? F[m.kind](+rule.value) : rule.value}`;
  return `${what} ${windowLabel(rule.window)}`;
}

// Which rules fire now, de-duplicated per rule + place + local day.
export function due(rules, place, fc, aq, fired = {}, now = Date.now() / 1000) {
  const day = localDayNum(now, offsetFn(fc || {}));
  const out = [];
  for (const r of rules) {
    if (r.on === false) continue;
    const hit = evaluate(r, fc, aq, now);
    if (!hit) continue;
    const key = `${r.id}|${place.id}|${day}`;
    out.push({ rule: r, hit, key, fresh: !fired[key] });
  }
  return out;
}
// Keep the fired map small (drop entries older than ~3 days).
export function pruneFired(fired, now = Date.now()) {
  const out = {};
  for (const [k, t] of Object.entries(fired || {})) if (now - t < 3 * 86400e3) out[k] = t;
  return out;
}
export function normalizeRule(r, id) {
  const m = metricById(r?.metric);
  const win = WINDOWS.some((w) => w[0] === r?.window) ? r.window : "h12";
  const v = typeof r?.value === "number" || typeof r?.value === "string" ? Number(r.value) : NaN;
  return { id: typeof r?.id === "string" && /^[\w-]{1,40}$/.test(r.id) ? r.id : id, name: text(r?.name, 60), metric: m.id, value: isFinite(v) ? v : m.def, window: win, on: r?.on !== false };
}
