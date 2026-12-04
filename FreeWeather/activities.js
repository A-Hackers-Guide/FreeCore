// "Best time to…": every forecast hour gets a 0–100 score per activity from
// temperature, rain, wind, clouds, UV, daylight, sun angle (golden / blue
// hour), darkness and moonlight (stargazing) and air quality.
import { sunAltitude, moon, store, T, Tu, W as Wf } from "./wx.js";
import { offsetFn, localHourAt } from "./tz.js";

const pen = (v, lo, hi, per) => (v < lo ? (lo - v) * per : v > hi ? (v - hi) * per : 0);
const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));

export const ACTIVITIES = [
  { id: "run", name: "Running", icon: "walk", min: 1, desc: "Mild, dry, light wind, clean air. Daylight preferred.",
    score: (r, x) => 100 - pen(r.apparent_temperature, 6, 18, 3.5) - (r.precipitation_probability || 0) * 0.5 - (r.precipitation > 0.2 ? 35 : 0)
      - Math.max(0, r.wind_speed_10m - 22) * 1.5 - (x.aqi > 100 ? 35 : x.aqi > 50 ? 8 : 0) - (r.is_day ? 0 : 15) - Math.max(0, (r.uv_index || 0) - 6) * 4 - (r.relative_humidity_2m > 85 && r.apparent_temperature > 20 ? 10 : 0) },
  { id: "cycle", name: "Cycling", icon: "bike", min: 2, desc: "Low wind matters most, then dry roads and comfortable temperatures.",
    score: (r) => 100 - pen(r.apparent_temperature, 12, 25, 3) - Math.max(0, r.wind_speed_10m - 12) * 2.2 - Math.max(0, r.wind_gusts_10m - 40) * 1
      - (r.precipitation_probability || 0) * 0.6 - (r.precipitation > 0.1 ? 40 : 0) - (r.is_day ? 0 : 25) - (r.visibility < 2000 ? 20 : 0) },
  { id: "bbq", name: "Barbecue & picnic", icon: "home", min: 2, desc: "Warm, dry, calm, late morning to evening.",
    score: (r, x) => 100 - pen(r.apparent_temperature, 19, 30, 4) - (r.precipitation_probability || 0) * 0.8 - (r.precipitation > 0.1 ? 40 : 0)
      - Math.max(0, r.wind_speed_10m - 18) * 1.8 - (x.hour >= 11 && x.hour <= 21 ? 0 : 45) },
  { id: "photo", name: "Photography (golden hour)", icon: "photo", min: 1, desc: "Golden and blue hour, with some clouds to catch the colour and no rain.",
    score: (r, x) => {
      const a = x.sun; let s = a >= -4 && a <= 6 ? 95 : a > -8 && a < -4 ? 72 : a > 6 && a <= 12 ? 45 : 8;
      s -= Math.abs((r.cloud_cover ?? 40) - 40) * 0.5; s -= (r.precipitation > 0.1 ? 45 : 0) + (r.precipitation_probability || 0) * 0.2;
      if (r.visibility != null && r.visibility < 3000) s -= 15;
      return s;
    } },
  { id: "stars", name: "Stargazing", icon: "star", min: 1, desc: "Truly dark sky, no clouds, little moonlight, dry air.",
    score: (r, x) => {
      const a = x.sun; let s = a < -18 ? 100 : a < -12 ? 65 : a < -6 ? 25 : 0;
      if (!s) return 0;
      return s - (r.cloud_cover ?? 50) * 0.95 - x.moon * 35 - (r.relative_humidity_2m > 90 ? 12 : 0) - (r.precipitation > 0 ? 50 : 0) - (r.visibility < 10000 ? 10 : 0);
    } },
  { id: "laundry", name: "Drying laundry outside", icon: "sun", min: 3, desc: "Daylight, sun, a breeze, low humidity and no rain for the next few hours.",
    score: (r, x) => {
      if (!r.is_day) return 0;
      return 100 - Math.max(0, r.relative_humidity_2m - 50) * 1.1 - (r.cloud_cover ?? 50) * 0.3 - x.rainSoon * 0.9 - pen(r.temperature_2m, 12, 40, 3)
        + Math.min(10, Math.max(0, r.wind_speed_10m - 5) * 0.8) - (r.wind_speed_10m > 40 ? 20 : 0);
    } },
  { id: "beach", name: "Beach & swimming", icon: "sun", min: 2, desc: "Hot, sunny, calm, with UV that's manageable.",
    score: (r) => 100 - pen(r.apparent_temperature, 25, 33, 5) - (r.cloud_cover ?? 50) * 0.35 - (r.precipitation_probability || 0) * 0.6 - Math.max(0, r.wind_speed_10m - 20) * 1.5 - (r.is_day ? 0 : 60) - Math.max(0, (r.uv_index || 0) - 9) * 4 },
  { id: "fishing", name: "Fishing", icon: "flag", min: 2, desc: "Dawn and dusk, overcast, light wind, steady or slowly falling pressure.",
    score: (r, x) => {
      const a = x.sun; let s = a >= -6 && a <= 10 ? 90 : r.is_day ? 55 : 35;
      s += (r.cloud_cover ?? 50) > 60 ? 8 : 0;
      s -= Math.max(0, r.wind_speed_10m - 18) * 1.8 + (r.precipitation > 1 ? 30 : 0) + (r.precipitation_probability || 0) * 0.15 + pen(r.apparent_temperature, 4, 28, 2.5);
      s += x.dp != null && x.dp <= -0.5 && x.dp >= -3 ? 8 : x.dp != null && x.dp < -4 ? -15 : 0;
      return s - (x.storm ? 60 : 0);
    } },
  { id: "hike", name: "Hiking", icon: "route", min: 4, desc: "Long dry daylight stretches, comfortable temperatures, no storms, good visibility.",
    score: (r, x) => 100 - pen(r.apparent_temperature, 8, 22, 3) - (r.precipitation_probability || 0) * 0.6 - (r.precipitation > 0.2 ? 35 : 0) - Math.max(0, r.wind_gusts_10m - 45) * 1.2
      - (r.is_day ? 0 : 70) - (x.storm ? 60 : 0) - (r.visibility != null && r.visibility < 5000 ? 15 : 0) - Math.max(0, (r.uv_index || 0) - 8) * 3 },
  { id: "kite", name: "Kite flying", icon: "navigation", min: 1, desc: "A steady 15–35 km/h breeze, not too gusty, dry, daylight.",
    score: (r) => 100 - pen(r.wind_speed_10m, 15, 35, 4) - Math.max(0, (r.wind_gusts_10m - r.wind_speed_10m) - 20) * 2 - (r.precipitation > 0.1 ? 50 : 0) - (r.precipitation_probability || 0) * 0.4 - (r.is_day ? 0 : 80) - pen(r.apparent_temperature, 2, 32, 2) },
  { id: "garden", name: "Gardening & dog walks", icon: "walk", min: 1, desc: "Pleasant, dry daylight hours.",
    score: (r) => 100 - pen(r.apparent_temperature, 10, 24, 3) - (r.precipitation_probability || 0) * 0.5 - (r.precipitation > 0.2 ? 30 : 0) - Math.max(0, r.wind_speed_10m - 25) * 1.2 - (r.is_day ? 0 : 35) },
];

// Hourly scores for an activity across the forecast (from the current hour).
export function scores(fc, act, { from, n = 72, aq } = {}) {
  const h = fc.hourly, lat = fc.latitude, lon = fc.longitude, off = offsetFn(fc);
  const out = [];
  const aqAt = (t) => { if (!aq?.hourly) return null; const i = aq.hourly.time.findIndex((x) => x >= t); return i < 0 ? null : aq.hourly.us_aqi[i]; };
  for (let i = from; i < Math.min(h.time.length, from + n); i++) {
    const r = {}; for (const k in h) r[k] = h[k][i];
    const t = h.time[i];
    const rainSoon = Math.max(...[0, 1, 2, 3].map((k) => h.precipitation_probability[i + k] ?? 0));
    const dp = h.pressure_msl && i >= 3 && h.pressure_msl[i] != null && h.pressure_msl[i - 3] != null ? h.pressure_msl[i] - h.pressure_msl[i - 3] : null;
    const x = { hour: localHourAt(t, off), sun: sunAltitude((t + 1800) * 1000, lat, lon), moon: moon(t).illum, aqi: aqAt(t), rainSoon, dp, storm: (r.weather_code ?? 0) >= 95 };
    out.push({ t, s: clamp(act.score(r, x)) });
  }
  return out;
}

// Best contiguous windows (score ≥ threshold, at least act.min hours).
export function bestWindows(sc, act, { threshold = 60, max = 3 } = {}) {
  const wins = []; let cur = null;
  for (const p of sc) {
    if (p.s >= threshold) { if (!cur) cur = { start: p.t, end: p.t + 3600, sum: 0, n: 0, peak: 0 }; cur.end = p.t + 3600; cur.sum += p.s; cur.n++; cur.peak = Math.max(cur.peak, p.s); }
    else if (cur) { wins.push(cur); cur = null; }
  }
  if (cur) wins.push(cur);
  return wins.filter((w) => w.n >= act.min).map((w) => ({ ...w, score: Math.round(w.sum / w.n) })).sort((a, b) => b.score - a.score || a.start - b.start).slice(0, max);
}

export const scoreColor = (s) => (s >= 80 ? "#1fa463" : s >= 60 ? "#7cc443" : s >= 40 ? "#e6b800" : s >= 20 ? "#f08c2e" : "#c9cfd6");
export const scoreWord = (s) => (s >= 80 ? "Great" : s >= 60 ? "Good" : s >= 40 ? "Fair" : s >= 20 ? "Poor" : "Bad");

/* ------------------------------------------------------ custom activities */
// User-defined activities (localStorage freeweather.customActs) built from
// simple thresholds: feels-like range (°C), max wind (km/h), max rain chance,
// dry only, day / night, max UV, local hours, max AQI and minimum length.
export const customDefs = () => store.get("customActs", []);
export const saveCustomDefs = (a) => store.set("customActs", a);
export function customActivity(def) {
  const p = { tMin: 10, tMax: 25, windMax: 25, rainMax: 30, dry: true, light: "day", uvMax: 11, from: 0, to: 24, aqiMax: 500, min: 1, ...def };
  const inHours = (hr) => (p.from <= p.to ? hr >= p.from && hr < p.to : hr >= p.from || hr < p.to);
  return {
    id: "c:" + p.id, custom: true, def: p, name: p.name || "My activity", icon: p.icon || "star", min: Math.max(1, p.min | 0),
    desc: `Feels like ${T(p.tMin)}–${Tu(p.tMax)}, wind under ${Wf(p.windMax)}, rain chance under ${p.rainMax}%${p.dry ? ", dry" : ""}${p.light === "day" ? ", daylight" : p.light === "night" ? ", after dark" : ""}${p.from !== 0 || p.to !== 24 ? `, ${p.from}:00–${p.to}:00` : ""}.`,
    score: (r, x) => 100 - pen(r.apparent_temperature, p.tMin, p.tMax, 4) - Math.max(0, (r.wind_speed_10m ?? 0) - p.windMax) * 2
      - Math.max(0, (r.precipitation_probability ?? 0) - p.rainMax) * 1.2 - (p.dry && (r.precipitation ?? 0) > 0.1 ? 50 : 0)
      - (p.light === "day" && !r.is_day ? 60 : p.light === "night" && r.is_day ? 60 : 0) - Math.max(0, (r.uv_index ?? 0) - p.uvMax) * 6
      - (inHours(x.hour) ? 0 : 60) - (x.aqi != null && x.aqi > p.aqiMax ? 30 : 0),
  };
}
export const allActivities = () => [...ACTIVITIES, ...customDefs().map(customActivity)];
