// Trip planner logic: the weather for each day of a trip (the forecast while
// it reaches, climate normals after that) and a packing list from it. Pure
// functions (tested in tests/); trips-ui.js does the screens and storage
// (localStorage freeweather.trips).
import { normalsWindow } from "./history.js";
import { offsetFn } from "./tz.js";

export const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
export function daysBetween(start, end, max = 60) {
  const out = [];
  let t = Date.parse(start + "T00:00:00Z");
  const e = Date.parse(end + "T00:00:00Z");
  if (!isFinite(t) || !isFinite(e) || e < t) return out;
  while (t <= e && out.length < max) { out.push(isoDay(t)); t += 86400e3; }
  return out;
}

// fc: Open-Meteo daily forecast (unix times, timezone auto); rows: 30-year
// history rows (may be null). → [{ date, source, hi, lo, precip, pop, code, uv, wind, snow, wet }]
export function tripDays(dates, fc, rows) {
  const byDate = new Map();
  if (fc?.daily?.time) {
    const off = offsetFn(fc); // DST-aware: a local midnight + the offset of that day
    fc.daily.time.forEach((t, k) => byDate.set(isoDay((t + off(t)) * 1000), k));
  }
  return dates.map((date) => {
    const k = byDate.get(date);
    if (k != null && fc.daily.temperature_2m_max[k] != null) {
      const d = fc.daily;
      return { date, source: "forecast", hi: d.temperature_2m_max[k], lo: d.temperature_2m_min[k], precip: d.precipitation_sum?.[k] ?? 0,
        pop: d.precipitation_probability_max?.[k] ?? null, code: d.weather_code?.[k], uv: d.uv_index_max?.[k] ?? null, wind: d.wind_gusts_10m_max?.[k] ?? d.wind_speed_10m_max?.[k] ?? null,
        snow: d.snowfall_sum?.[k] ?? 0, wet: (d.precipitation_sum?.[k] ?? 0) >= 1 ? 1 : 0 };
    }
    const n = rows ? normalsWindow(rows, +date.slice(5, 7), +date.slice(8, 10)) : null;
    if (!n) return { date, source: "none" };
    return { date, source: "normal", hi: n.hi, lo: n.lo, precip: n.precip, pop: Math.round(n.wet * 100), wet: n.wet, uv: null, wind: null, snow: n.lo <= 0 && n.wet > 0.3 ? 1 : 0, years: n.years };
  });
}

export function summarize(days) {
  const d = days.filter((x) => x.source !== "none");
  if (!d.length) return null;
  return {
    n: days.length, known: d.length, forecastDays: d.filter((x) => x.source === "forecast").length,
    hiMax: Math.max(...d.map((x) => x.hi)), hiMin: Math.min(...d.map((x) => x.hi)), loMin: Math.min(...d.map((x) => x.lo)),
    wetDays: d.reduce((a, x) => a + (x.wet ?? 0), 0), rainTotal: d.reduce((a, x) => a + (x.precip || 0), 0),
    snow: d.reduce((a, x) => a + (x.snow || 0), 0), uvMax: Math.max(0, ...d.map((x) => x.uv ?? 0)), windMax: Math.max(0, ...d.map((x) => x.wind ?? 0)),
    swing: Math.max(...d.map((x) => x.hi - x.lo)),
  };
}

// Packing list from a summary. Each item: { id, label, why }.
export function packingList(s, f = {}) {
  if (!s) return [];
  const T = f.T || ((c) => Math.round(c) + "°"), P = f.P || ((mm) => Math.round(mm) + " mm");
  const out = [], add = (id, label, why) => out.push({ id, label, why });
  const wetShare = s.wetDays / Math.max(1, s.known);
  if (s.wetDays >= 0.5 || s.rainTotal >= 2) add("umbrella", "Umbrella or packable rain jacket", `About ${Math.max(1, Math.round(s.wetDays))} wet day${Math.round(s.wetDays) === 1 ? "" : "s"} expected`);
  if (wetShare >= 0.45 || s.rainTotal >= 25) add("waterproof", "Waterproof shoes", `Around ${P(s.rainTotal)} of rain in total`);
  if (s.loMin < 0) add("winter", "Hat, gloves and scarf", `Nights down to ${T(s.loMin)}`);
  if (s.loMin < 5) add("coat", "Warm coat", `Lows around ${T(s.loMin)}`);
  else if (s.loMin < 13) add("fleece", "Sweater or fleece", `Cool evenings, ${T(s.loMin)}`);
  if (s.hiMax < 2) add("thermals", "Thermal layers", `Highs only ${T(s.hiMax)}`);
  if (s.swing >= 12) add("layers", "Layers you can take off", `Up to ${T(s.swing).replace("°", "")}° between night and day`);
  if (s.hiMax >= 24) add("light", "Shorts and t-shirts", `Highs up to ${T(s.hiMax)}`);
  if (s.hiMax >= 27) add("sandals", "Sandals", "Warm days");
  if (s.hiMax >= 25) add("swim", "Swimwear", "Warm enough for a swim");
  if (s.hiMax >= 30) add("water", "Water bottle", `Hot: up to ${T(s.hiMax)}`);
  if (s.uvMax >= 3 || s.hiMax >= 22) add("sunscreen", "Sunscreen", s.uvMax ? `UV up to ${Math.round(s.uvMax)}` : "Sunny season");
  if (s.uvMax >= 6 || s.hiMax >= 26) add("sunhat", "Sunglasses and a sun hat", s.uvMax >= 6 ? "High UV" : "Bright, warm days");
  if (s.windMax >= 45) add("wind", "Windproof layer", "Gusty days");
  if (s.snow >= 1) add("snowboots", "Snow boots", "Snow is likely");
  if (!out.length) add("normal", "Your usual clothes", "Mild and mostly dry");
  return out;
}
