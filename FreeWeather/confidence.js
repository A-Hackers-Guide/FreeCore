// "How sure is this forecast?" per day, from an ensemble: one weather model
// run 30–50 times from slightly different starting points. When the runs
// agree the forecast is solid; when they fan out, nobody can be sure. Pure
// functions (tested in tests/round7.test.mjs); api.js fetches the daily
// ensemble, home.js and the day page show the words.

import { quantile } from "./models.js";
import { localStampAt } from "./tz.js";

// Members of a daily variable: "temperature_2m_max" plus "..._member01"...
function memberValues(daily, name, d) {
  const out = [];
  for (const k in daily) if (k === name || (k.startsWith(name + "_member") && /_member\d+$/.test(k))) { const v = daily[k]?.[d]; if (v != null && isFinite(v)) out.push(v); }
  return out.sort((a, b) => a - b);
}
const pct = (v) => (v.length < 3 ? null : { p10: quantile(v, 0.1), p50: quantile(v, 0.5), p90: quantile(v, 0.9) });

// Ensemble API daily JSON → [{ t, n, hi, lo, rain, wetShare }] per day.
export function ensembleDays(j) {
  const d = j?.daily;
  if (!d?.time) return [];
  return d.time.map((t, i) => {
    const hi = memberValues(d, "temperature_2m_max", i), lo = memberValues(d, "temperature_2m_min", i), rain = memberValues(d, "precipitation_sum", i);
    return { t, n: Math.max(hi.length, rain.length), hi: pct(hi), lo: pct(lo), rain: pct(rain), wetShare: rain.length ? rain.filter((x) => x >= 1).length / rain.length : null };
  }).filter((x) => x.n >= 5);
}

// Score 0–100 for one day. The temperature part uses the 10–90% range of the
// highs and lows (°C); the rain part how evenly the runs split between wet
// and dry (all wet or all dry is sure; half and half is a coin toss).
export function sureness(day) {
  if (!day || !day.hi) return null;
  const tr = Math.max(day.hi.p90 - day.hi.p10, day.lo ? day.lo.p90 - day.lo.p10 : 0);
  const ws = day.wetShare ?? 0, split = 1 - Math.abs(2 * ws - 1);
  // Amount spread only matters when it's wet: 2 mm vs 20 mm is a big difference.
  const amt = day.rain && ws >= 0.3 ? Math.min(1, (day.rain.p90 - day.rain.p10) / Math.max(4, day.rain.p50 * 3)) : 0;
  let score = 100 - Math.max(0, tr - 1.5) * 9 - split * 40 - amt * 12;
  score = Math.max(0, Math.min(100, Math.round(score)));
  const level = score >= 75 ? "high" : score >= 50 ? "medium" : score >= 30 ? "low" : "verylow";
  return { score, level, tempRange: tr, wetShare: ws };
}
export const SURE_WORDS = { high: "Very sure", medium: "Fairly sure", low: "Not very sure", verylow: "Very uncertain" };

// "8 in 10 runs" style share in plain words.
export function shareWords(share) {
  if (share == null) return "";
  const n = Math.round(share * 10);
  if (n <= 0) return "none of the runs";
  if (n >= 10) return "all the runs";
  return `${n} in 10 runs`;
}

// One plain sentence: how far apart the runs are and how they split on rain.
// The ensemble model's own values can sit a degree or two off the headline
// forecast (a different, coarser model), so only the spread is quoted.
// dT: temperature-difference formatter (°C in → text), P: precipitation (mm in → text).
export function sureText(day, { dT = (x) => Math.round(x) + "°", P = (x) => x.toFixed(1) + " mm" } = {}) {
  const s = sureness(day);
  if (!s) return "";
  const parts = [], w = s.tempRange, wd = dT(Math.max(1, w));
  parts.push(w <= 2.5 ? `The runs agree closely on the temperature (within about ${wd})` : w <= 5 ? `The runs differ by up to ${wd} on the temperature` : `The runs are far apart on the temperature (up to ${wd})`);
  const ws = day.wetShare ?? 0;
  if (ws >= 0.95) parts.push(day.rain && day.rain.p90 >= 1 ? `all of them bring rain or snow (${P(day.rain.p10)} to ${P(day.rain.p90)})` : "all of them bring rain or snow");
  else if (ws <= 0.05) parts.push("all of them keep it dry");
  else parts.push(`${shareWords(ws)} bring 1 mm or more`);
  return parts.join("; ") + ".";
}

// Days ahead is part of the answer too: label the lead time honestly.
export function leadNote(k) {
  if (k <= 1) return "";
  if (k <= 4) return "";
  if (k <= 7) return "A week out, details can still change.";
  return "More than a week out: treat this as a trend, not a promise.";
}

// Match ensemble days to the forecast's days by local date (unix midnights
// may differ by an hour across DST when the two came from different calls).
// `o`: offset seconds or a DST-aware offset function (tz.js offsetFn).
export const dateKey = (t, o = 0) => localStampAt(t + 43200, o, false);
export function byDate(days, o = 0) {
  const m = new Map();
  for (const d of days) m.set(dateKey(d.t, o), d);
  return m;
}
