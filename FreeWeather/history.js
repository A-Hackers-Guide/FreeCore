// "This year so far" from the 30-year daily history FreeWeather already keeps
// (rows of [mmdd, year, max, min, precip, code]): rainfall to date against
// normal, heating / cooling degree days, month-by-month anomalies, the
// year's extremes and dry spells, and climate normals for any date (used by
// the trip planner beyond the 16-day forecast). Pure functions (tested in
// tests/), no browser or suite imports.

const MD = (m, d) => m * 100 + d;
const DOY0 = Date.UTC(2001, 0, 1);
export const mmddOf = (iso) => +iso.slice(5, 7) * 100 + +iso.slice(8, 10);
export const doyOf = (mmdd) => Math.round((Date.UTC(2001, Math.floor(mmdd / 100) - 1, mmdd % 100) - DOY0) / 86400e3); // Feb 29 → Mar 1
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

// Normals for a date from a ±3-day window across all years in the rows.
export function normalsWindow(rows, month, day, { exclude } = {}) {
  const near = new Set(), base = Date.UTC(2001, month - 1, day);
  for (let k = -3; k <= 3; k++) { const x = new Date(base + k * 86400e3); near.add(MD(x.getUTCMonth() + 1, x.getUTCDate())); }
  const win = rows.filter((r) => near.has(r[0]) && r[1] !== exclude && r[2] != null);
  if (!win.length) return null;
  return {
    hi: mean(win.map((r) => r[2])), lo: mean(win.map((r) => r[3])), precip: mean(win.map((r) => r[4] || 0)),
    wet: win.filter((r) => (r[4] || 0) >= 1).length / win.length, years: new Set(win.map((r) => r[1])).size,
    hot: win.filter((r) => r[2] >= 30).length / win.length, frost: win.filter((r) => r[3] <= 0).length / win.length,
  };
}

export const hdd = (hi, lo, base = 18) => Math.max(0, base - (hi + lo) / 2);
export const cdd = (hi, lo, base = 18) => Math.max(0, (hi + lo) / 2 - base);

// Everything about `year` up to the last day with data, against the same
// period (Jan 1 → that day) in every other year of the record.
export function yearToDate(rows, year, { base = 18 } = {}) {
  const cur = rows.filter((r) => r[1] === year && r[2] != null).sort((a, b) => a[0] - b[0]);
  if (!cur.length) return null;
  const last = cur.at(-1)[0];
  const others = new Map();
  for (const r of rows) {
    if (r[1] === year || r[0] > last || r[2] == null) continue;
    if (!others.has(r[1])) others.set(r[1], []);
    others.get(r[1]).push(r);
  }
  const yrs = [...others.entries()].filter(([, a]) => a.length >= cur.length * 0.9);
  const tot = (a, f) => a.reduce((s, r) => s + f(r), 0);
  const rain = tot(cur, (r) => r[4] || 0);
  const pastRain = yrs.map(([, a]) => tot(a, (r) => r[4] || 0));
  const H = tot(cur, (r) => hdd(r[2], r[3], base)), C = tot(cur, (r) => cdd(r[2], r[3], base));
  const pastH = yrs.map(([, a]) => tot(a, (r) => hdd(r[2], r[3], base))), pastC = yrs.map(([, a]) => tot(a, (r) => cdd(r[2], r[3], base)));
  const avgT = mean(cur.map((r) => (r[2] + r[3]) / 2)), pastT = yrs.map(([, a]) => mean(a.map((r) => (r[2] + r[3]) / 2)));
  const rank = (v, arr, hiGood = true) => arr.filter((x) => (hiGood ? x < v : x > v)).length; // years beaten

  // Cumulative rain: this year vs the normal (average of daily means by day of year).
  const dailyNorm = new Map();
  for (const [, a] of yrs) for (const r of a) { const k = r[0]; if (!dailyNorm.has(k)) dailyNorm.set(k, []); dailyNorm.get(k).push(r[4] || 0); }
  const keys = [...dailyNorm.keys()].sort((a, b) => a - b);
  let acc = 0; const normCum = new Map();
  for (const k of keys) { acc += mean(dailyNorm.get(k)); normCum.set(k, acc); }
  let accY = 0; const cum = cur.map((r) => { accY += r[4] || 0; return { mmdd: r[0], v: accY, normal: normCum.get(r[0]) ?? null }; });

  // Month by month.
  const months = [];
  for (let m = 1; m <= 12; m++) {
    const mc = cur.filter((r) => Math.floor(r[0] / 100) === m);
    if (!mc.length) continue;
    const days = new Set(mc.map((r) => r[0]));
    const past = rows.filter((r) => r[1] !== year && days.has(r[0]) && r[2] != null);
    const nYears = new Set(past.map((r) => r[1])).size || 1;
    months.push({ m, days: mc.length, hi: mean(mc.map((r) => r[2])), lo: mean(mc.map((r) => r[3])), rain: tot(mc, (r) => r[4] || 0),
      normHi: mean(past.map((r) => r[2])), normLo: mean(past.map((r) => r[3])), normRain: tot(past, (r) => r[4] || 0) / nYears });
  }
  for (const x of months) { x.anom = x.normHi != null ? (x.hi + x.lo) / 2 - (x.normHi + x.normLo) / 2 : null; }

  // Extremes and spells.
  const by = (f) => cur.reduce((b, r) => (!b || f(r) > f(b) ? r : b), null);
  const warmest = by((r) => r[2]), coldest = by((r) => -r[3]), wettest = by((r) => r[4] || 0);
  let run = 0, best = { n: 0, end: null };
  for (const r of cur) { if ((r[4] || 0) < 1) { run++; if (run > best.n) best = { n: run, end: r[0] }; } else run = 0; }
  return {
    year, last, days: cur.length, years: yrs.length,
    rain, normalRain: mean(pastRain), rainRank: rank(rain, pastRain), rainPct: mean(pastRain) ? rain / mean(pastRain) : null,
    hdd: H, normalHdd: mean(pastH), cdd: C, normalCdd: mean(pastC), base,
    avgT, normalT: mean(pastT), warmRank: rank(avgT, pastT),
    warmest: warmest && { mmdd: warmest[0], v: warmest[2] }, coldest: coldest && { mmdd: coldest[0], v: coldest[3] }, wettest: wettest && { mmdd: wettest[0], v: wettest[4] || 0 },
    drySpell: best, currentDry: run,
    hotDays: cur.filter((r) => r[2] >= 30).length, frostNights: cur.filter((r) => r[3] <= 0).length, wetDays: cur.filter((r) => (r[4] || 0) >= 1).length,
    normalHotDays: mean(yrs.map(([, a]) => a.filter((r) => r[2] >= 30).length)), normalFrost: mean(yrs.map(([, a]) => a.filter((r) => r[3] <= 0).length)),
    normalWetDays: mean(yrs.map(([, a]) => a.filter((r) => (r[4] || 0) >= 1).length)),
    cum, months,
  };
}

// Same period in every year: [{ year, rain, avgT }] for a "ranking" chart.
export function yearsCompared(rows, last) {
  const m = new Map();
  for (const r of rows) {
    if (r[0] > last || r[2] == null) continue;
    if (!m.has(r[1])) m.set(r[1], { year: r[1], rain: 0, t: 0, n: 0 });
    const x = m.get(r[1]); x.rain += r[4] || 0; x.t += (r[2] + r[3]) / 2; x.n++;
  }
  const all = [...m.values()];
  const full = Math.max(...all.map((x) => x.n));
  return all.filter((x) => x.n >= full * 0.9).map((x) => ({ year: x.year, rain: x.rain, avgT: x.t / x.n })).sort((a, b) => a.year - b.year);
}

// River discharge (GloFAS daily: time, river_discharge, p25, p75): today's
// flow against what's normal for the season in earlier years, a rough
// "high water" mark (median of yearly peaks, roughly a 1-in-2-year flow) and
// the forecast peak. → null when the place has no river cell (all zero/null).
export function riverOutlook(daily, now = Date.now() / 1000) {
  const t = daily?.time, q = daily?.river_discharge;
  if (!t || !q) return null;
  const pts = t.map((x, i) => ({ t: x, q: q[i], lo: daily.river_discharge_p25?.[i], hi: daily.river_discharge_p75?.[i] })).filter((p) => p.q != null);
  if (pts.length < 400 || Math.max(...pts.map((p) => p.q)) < 0.5) return null;
  const today = pts.reduce((b, p) => (Math.abs(p.t - now) < Math.abs(b.t - now) ? p : b), pts[0]);
  const doy = (x) => { const d = new Date(x * 1000); return Math.round((Date.UTC(2001, d.getUTCMonth(), d.getUTCDate()) - DOY0) / 86400e3); };
  const near = (a, b) => { const d = Math.abs(a - b); return Math.min(d, 365 - d) <= 15; };
  const past = pts.filter((p) => p.t < now - 300 * 86400);
  const dToday = doy(today.t);
  const season = past.filter((p) => near(doy(p.t), dToday)).map((p) => p.q).sort((a, b) => a - b);
  const pick = (a, f) => (a.length ? a[Math.min(a.length - 1, Math.floor((a.length - 1) * f))] : null);
  const years = new Map();
  for (const p of past) { const y = new Date(p.t * 1000).getUTCFullYear(); years.set(y, Math.max(years.get(y) ?? 0, p.q)); }
  const peaks = [...years.values()].sort((a, b) => a - b);
  const high = pick(peaks, 0.5);
  const fut = pts.filter((p) => p.t > now);
  const peak = fut.reduce((b, p) => (!b || p.q > b.q ? p : b), null);
  const typical = pick(season, 0.5);
  const level = (v) => (high && v >= high ? "flood" : high && v >= high * 0.7 ? "high" : typical && v >= typical * 1.8 ? "above" : typical && v <= typical * 0.5 ? "low" : "normal");
  return {
    now: today.q, typical, p10: pick(season, 0.1), p90: pick(season, 0.9), high, peak, level: level(today.q), peakLevel: peak ? level(peak.q) : null,
    series: pts.filter((p) => p.t >= now - 92 * 86400),
  };
}
