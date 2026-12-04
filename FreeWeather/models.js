// Forecast confidence: the same forecast from several national weather models
// side by side (how far apart they are = how sure anyone can be), ensemble
// "plumes" (one model run 30–50 times with slightly different starts) as
// percentile bands and probabilities, and how the forecast changed since
// yesterday's run. Pure functions, no browser or suite imports (tested in
// tests/); api.js fetches, models-ui.js draws.

import { offsetFn, localDayNum, localMidnight } from "./tz.js";

// [Open-Meteo id, name, who runs it]
export const MODELS = [
  ["ecmwf_ifs025", "ECMWF", "European Centre"],
  ["gfs_seamless", "GFS", "NOAA, USA"],
  ["icon_seamless", "ICON", "DWD, Germany"],
  ["gem_seamless", "GEM", "Environment Canada"],
  ["ukmo_seamless", "UKMO", "Met Office, UK"],
  ["meteofrance_seamless", "ARPEGE / AROME", "Météo-France"],
  ["jma_seamless", "JMA", "Japan Met Agency"],
];
// [id, name, members, days]
export const ENSEMBLES = [
  ["ecmwf_ifs025", "ECMWF ENS", 51, 15],
  ["gfs_seamless", "GFS GEFS", 31, 16],
  ["icon_seamless", "ICON EPS", 40, 7],
  ["gem_global", "GEM GEPS", 21, 16],
];

// Open-Meteo returns "temperature_2m_max_gfs_seamless" etc.: split per model.
export function splitModels(j, ids = MODELS.map((m) => m[0])) {
  const out = {};
  for (const id of ids) {
    const m = { daily: {}, hourly: {} };
    let any = false;
    for (const part of ["daily", "hourly"]) {
      const src = j[part];
      if (!src) continue;
      for (const k in src) {
        if (k === "time" || !k.endsWith("_" + id)) continue;
        const v = src[k];
        m[part][k.slice(0, -id.length - 1)] = v;
        if (v.some((x) => x != null)) any = true;
      }
    }
    if (any) out[id] = m;
  }
  return out;
}

export function stats(values) {
  const v = values.filter((x) => x != null && isFinite(x));
  if (!v.length) return null;
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const min = Math.min(...v), max = Math.max(...v);
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length);
  return { mean, min, max, spread: max - min, sd, n: v.length };
}

// Confidence (0–100) for one day from the models' highs, lows and rain.
export function confidence({ hi = [], lo = [], rain = [] }) {
  const sh = stats(hi), sl = stats(lo);
  const r = rain.filter((x) => x != null);
  const wetShare = r.length ? r.filter((x) => x >= 1).length / r.length : 0;
  const split = r.length ? 1 - Math.abs(2 * wetShare - 1) : 0; // 0 all agree … 1 half and half
  const tSd = Math.max(sh?.sd ?? 0, sl?.sd ?? 0);
  const n = Math.max(sh?.n ?? 0, r.length);
  let score = 100 - Math.max(0, tSd - 0.6) * 22 - split * 38 - (n < 3 ? 15 : 0);
  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, level: score >= 70 ? "high" : score >= 45 ? "medium" : "low", wetShare, tSd, n };
}

// Per day: each model's value and the spread.
export function dailyTable(models, times, key) {
  return times.map((t, d) => {
    const vals = {};
    for (const id in models) vals[id] = models[id].daily[key]?.[d] ?? null;
    return { t, vals, stats: stats(Object.values(vals)) };
  });
}

export function dayConfidence(models, d) {
  const pick = (k) => Object.values(models).map((m) => m.daily[k]?.[d]).filter((x) => x != null);
  return confidence({ hi: pick("temperature_2m_max"), lo: pick("temperature_2m_min"), rain: pick("precipitation_sum") });
}

/* --------------------------------------------------------------- ensembles */
// Members of one variable: "temperature_2m" (control) + "temperature_2m_member01"...
export function members(hourly, name) {
  const out = [];
  for (const k in hourly) if (k === name || (k.startsWith(name + "_member") && /_member\d+$/.test(k))) out.push(hourly[k]);
  return out;
}
export function quantile(sorted, p) {
  if (!sorted.length) return null;
  const x = (sorted.length - 1) * p, a = Math.floor(x), b = Math.ceil(x);
  return sorted[a] + (sorted[b] - sorted[a]) * (x - a);
}
// Percentile bands per time step.
export function bands(mem, ps = [0.1, 0.25, 0.5, 0.75, 0.9]) {
  const n = mem[0]?.length || 0, out = Object.fromEntries(ps.map((p) => [p, new Array(n).fill(null)]));
  for (let i = 0; i < n; i++) {
    const v = mem.map((m) => m[i]).filter((x) => x != null).sort((a, b) => a - b);
    if (v.length < 3) continue;
    for (const p of ps) out[p][i] = quantile(v, p);
  }
  return out;
}
// Share of members above (or below) a threshold per time step.
export function probability(mem, test) {
  const n = mem[0]?.length || 0, out = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    const v = mem.map((m) => m[i]).filter((x) => x != null);
    if (v.length) out[i] = v.filter(test).length / v.length;
  }
  return out;
}
// Per local day: share of members with a daily total (sum) / max / min passing the test.
// `offset`: seconds, or a ts → offset function (DST-aware, tz.js offsetFn).
export function dailyProbability(times, mem, offset, agg, test) {
  const days = new Map();
  times.forEach((t, i) => { const d = localDayNum(t, offset); if (!days.has(d)) days.set(d, []); days.get(d).push(i); });
  const out = [];
  for (const [d, idx] of days) {
    if (idx.length < 20) continue; // partial days skew the totals
    const per = mem.map((m) => {
      const v = idx.map((i) => m[i]).filter((x) => x != null);
      if (!v.length) return null;
      return agg === "sum" ? v.reduce((a, b) => a + b, 0) : agg === "max" ? Math.max(...v) : Math.min(...v);
    }).filter((x) => x != null);
    if (per.length) out.push({ t: localMidnight(times[idx[0]], offset), p: per.filter(test).length / per.length, values: per });
  }
  return out;
}

/* ----------------------------------------------------- forecast changes */
// Open-Meteo's previous-runs API: "x" is the latest run, "x_previous_day1" the
// run from a day earlier for the same hours. Returns per local day what moved.
export function forecastChanges(prev, { now = Date.now() / 1000, days = 4 } = {}) {
  const h = prev?.hourly;
  if (!h?.time) return [];
  const off = offsetFn(prev), today = localDayNum(now, off);
  const byDay = new Map();
  h.time.forEach((t, i) => { const d = localDayNum(t, off); if (d < today || d >= today + days) return; if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(i); });
  const agg = (idx, k, f) => { const v = idx.map((i) => h[k]?.[i]).filter((x) => x != null); return v.length >= idx.length * 0.8 && v.length ? f(v) : null; };
  const max = (v) => Math.max(...v), sum = (v) => v.reduce((a, b) => a + b, 0);
  const out = [];
  for (const [d, idx] of byDay) {
    if (idx.length < 18) continue;
    const day = { t: localMidnight(h.time[idx[0]], off), offset: d - today, items: [] };
    const hi = agg(idx, "temperature_2m", max), hiP = agg(idx, "temperature_2m_previous_day1", max);
    if (hi != null && hiP != null && Math.abs(hi - hiP) >= 2) day.items.push({ kind: "hi", from: hiP, to: hi, delta: hi - hiP });
    const pp = agg(idx, "precipitation_probability", max), ppP = agg(idx, "precipitation_probability_previous_day1", max);
    if (pp != null && ppP != null && Math.abs(pp - ppP) >= 25) day.items.push({ kind: "pop", from: ppP, to: pp, delta: pp - ppP });
    const r = agg(idx, "precipitation", sum), rP = agg(idx, "precipitation_previous_day1", sum);
    if (r != null && rP != null && Math.abs(r - rP) >= 3 && (Math.max(r, rP) >= 2 * Math.max(0.5, Math.min(r, rP)))) day.items.push({ kind: "rain", from: rP, to: r, delta: r - rP });
    const lo = agg(idx, "temperature_2m", (v) => Math.min(...v)), loP = agg(idx, "temperature_2m_previous_day1", (v) => Math.min(...v));
    if (lo != null && loP != null && Math.abs(lo - loP) >= 3) day.items.push({ kind: "lo", from: loP, to: lo, delta: lo - loP });
    day.steady = !day.items.length;
    out.push(day);
  }
  return out;
}
