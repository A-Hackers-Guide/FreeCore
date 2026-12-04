// Forecast check: what the forecast said 1, 2 and 3 days ahead for each of
// the last week's days, next to what happened. Pure functions (tested in
// tests/round7.test.mjs); verify-ui.js draws.
//
// "What happened" comes from two free sources:
//  - ERA5 reanalysis (Open-Meteo archive): an independent best estimate built
//    from observations, ready about 5 days late;
//  - otherwise the first hours of the newest model run for that hour
//    (Open-Meteo previous-runs "day 0"), the model's own best guess, close to
//    what a nearby station measured but not a measurement.
// Previous-runs "x_previous_dayN" is the run made N days before, for the same
// hour: the forecast as it stood then.

import { offsetFn, localDayNum, localMidnight } from "./tz.js";

const max = (v) => Math.max(...v), min = (v) => Math.min(...v), sum = (v) => v.reduce((a, b) => a + b, 0);
// Daily aggregate for one hourly variable over a day's indexes; null when
// fewer than 20 of the hours have a value (a partial day skews it).
function agg(h, k, idx, f) {
  const v = idx.map((i) => h[k]?.[i]).filter((x) => x != null && isFinite(x));
  return v.length >= Math.min(20, idx.length) && v.length ? f(v) : null;
}

// prev: previous-runs JSON (hourly, past_days ≥ 4); arch: archive JSON (daily,
// unixtime) or null. → newest first: [{ t, day, actual: {hi, lo, rain, src}, lead: {1: {hi, lo, rain}, 2, 3} }]
export function verifyDays(prev, arch = null, { now = Date.now() / 1000, days = 7 } = {}) {
  const h = prev?.hourly;
  if (!h?.time?.length) return [];
  const off = offsetFn(prev), today = localDayNum(now, off);
  const byDay = new Map();
  h.time.forEach((t, i) => { const d = localDayNum(t, off); if (d >= today || d < today - days) return; if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(i); });
  const era = new Map();
  const ad = arch?.daily;
  if (ad?.time) ad.time.forEach((t, i) => {
    const hi = ad.temperature_2m_max?.[i], lo = ad.temperature_2m_min?.[i];
    if (hi != null && lo != null) era.set(localDayNum(t + 43200, offsetFn(arch)), { hi, lo, rain: ad.precipitation_sum?.[i] ?? null });
  });
  const out = [];
  for (const [d, idx] of [...byDay].sort((a, b) => b[0] - a[0])) {
    if (idx.length < 20) continue;
    const model = { hi: agg(h, "temperature_2m", idx, max), lo: agg(h, "temperature_2m", idx, min), rain: agg(h, "precipitation", idx, sum) };
    const e = era.get(d);
    const actual = e ? { ...e, rain: e.rain ?? model.rain, src: "era5" } : { ...model, src: "model" };
    if (actual.hi == null) continue;
    const lead = {};
    for (const n of [1, 2, 3]) {
      const s = "_previous_day" + n;
      const f = { hi: agg(h, "temperature_2m" + s, idx, max), lo: agg(h, "temperature_2m" + s, idx, min), rain: agg(h, "precipitation" + s, idx, sum) };
      if (f.hi != null) lead[n] = f;
    }
    out.push({ t: localMidnight(h.time[idx[0]], off), day: d - today, actual, lead });
  }
  return out;
}

// Wet day = 1 mm or more (the usual climatological threshold).
export const wet = (mm) => mm != null && mm >= 1;

// Average absolute miss per lead time, and how often rain / no rain was right.
export function verifyScore(days) {
  const out = {};
  for (const n of [1, 2, 3]) {
    const rows = days.filter((d) => d.lead[n]);
    if (!rows.length) continue;
    const mae = (k) => { const v = rows.filter((d) => d.lead[n][k] != null && d.actual[k] != null).map((d) => Math.abs(d.lead[n][k] - d.actual[k])); return v.length ? sum(v) / v.length : null; };
    const bias = rows.filter((d) => d.lead[n].hi != null).map((d) => d.lead[n].hi - d.actual.hi);
    const rr = rows.filter((d) => d.lead[n].rain != null && d.actual.rain != null);
    out[n] = { days: rows.length, hi: mae("hi"), lo: mae("lo"), bias: bias.length ? sum(bias) / bias.length : null,
      rainRight: rr.length ? rr.filter((d) => wet(d.lead[n].rain) === wet(d.actual.rain)).length : null, rainDays: rr.length };
  }
  return out;
}

// Plain words for one miss: "1° too warm", "spot on".
export function missWords(fc, act, { deg = (x) => Math.round(x) + "°" } = {}) {
  if (fc == null || act == null) return "";
  const d = fc - act;
  if (Math.abs(d) < 0.75) return "spot on";
  return `${deg(Math.abs(d))} too ${d > 0 ? "warm" : "cold"}`;
}
export function rainWords(fc, act, { P = (x) => x.toFixed(1) + " mm" } = {}) {
  if (fc == null || act == null) return "";
  if (!wet(fc) && !wet(act)) return "dry, as forecast";
  if (wet(fc) && wet(act)) return Math.abs(fc - act) <= Math.max(2, act * 0.5) ? `wet, as forecast (${P(act)})` : `wet as forecast, but ${P(act)} instead of ${P(fc)}`;
  if (wet(fc)) return `forecast ${P(fc)}, stayed mostly dry`;
  return `forecast dry, ${P(act)} fell`;
}

// The headline: yesterday's day-ahead forecast against what happened.
export function yesterdayLine(days, fmt = {}) {
  const y = days.find((d) => d.day === -1);
  if (!y || !y.lead[1]) return "";
  const f = y.lead[1];
  const deg = fmt.T || ((x) => Math.round(x) + "°");
  return `Yesterday's forecast high was ${deg(f.hi)}; it reached ${deg(y.actual.hi)} (${missWords(f.hi, y.actual.hi, { deg: fmt.dT })}). Rain: ${rainWords(f.rain, y.actual.rain, fmt)}.`;
}
