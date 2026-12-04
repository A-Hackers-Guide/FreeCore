// "Clear Outside"-style stargazing hours: low / mid / high cloud layers,
// a seeing estimate (steadiness of the air, from the jet stream and surface
// wind), transparency (haze and humidity), darkness (twilight stage) and the
// moon, hour by hour. Pure functions with no browser or suite imports
// (tested in tests/); sun / moon positions are passed in.

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Twilight stage from the sun's altitude.
export function darkness(sunAlt) {
  if (sunAlt == null) return "day";
  if (sunAlt > -0.833) return "day";
  if (sunAlt > -6) return "civil";
  if (sunAlt > -12) return "nautical";
  if (sunAlt > -18) return "astro";
  return "dark";
}
export const DARK_LABEL = { day: "Day", civil: "Civil twilight", nautical: "Nautical twilight", astro: "Astronomical twilight", dark: "Dark" };

// Seeing 1 (bad) – 5 (excellent). Strong jet stream winds aloft (250 hPa) are
// the main cause of twinkling and blurry planets; a gusty surface adds to it.
export function seeing(jetKmh, windKmh = 0, gustKmh = null) {
  if (jetKmh == null) return null;
  const jet = clamp((jetKmh - 60) / 140, 0, 1) * 3;             // 60 km/h → 0, 200 km/h → 3
  const sfc = clamp((windKmh - 10) / 30, 0, 1) * 1;            // breezy ground layer
  const gust = gustKmh != null ? clamp((gustKmh - windKmh - 15) / 30, 0, 1) * 0.5 : 0;
  return clamp(Math.round(5 - jet - sfc - gust), 1, 5);
}
// Transparency 1 (milky) – 5 (crisp) from humidity and visibility.
export function transparency(rh, visM = null) {
  if (rh == null) return null;
  let s = 5 - clamp((rh - 55) / 40, 0, 1) * 3;
  if (visM != null) s -= clamp((20000 - visM) / 15000, 0, 1) * 2;
  return clamp(Math.round(s), 1, 5);
}
// 0–100 for one hour: clouds (low ones block most), darkness, moon, seeing.
export function hourScore({ low = 0, mid = 0, high = 0, dark = "dark", moonAlt = -10, moonIllum = 0, see = 3, transp = 3, precip = 0 }) {
  if (dark === "day" || dark === "civil") return 0;
  const cloud = clamp(Math.max(low, mid * 0.9, high * 0.55) + Math.min(low, mid) * 0.1, 0, 100);
  let s = 100 - cloud * 0.95;
  if (dark === "nautical") s -= 35; else if (dark === "astro") s -= 12;
  if (moonAlt > 0) s -= moonIllum * 40 * Math.min(1, (moonAlt + 5) / 25);
  s -= (5 - (see ?? 3)) * 3 + (5 - (transp ?? 3)) * 4;
  if (precip > 0) s -= 60;
  return clamp(Math.round(s), 0, 100);
}
export const scoreBand = (s) => (s >= 70 ? "good" : s >= 40 ? "fair" : "poor");

// Rows for the screen: one per hour from `from` for `n` hours.
// `sunAlt(t)`, `moonAt(t)` → { alt, illum } are given by the caller.
export function skyHours(hourly, from, n, sunAlt, moonAt) {
  const out = [];
  for (let i = from; i < Math.min(hourly.time.length, from + n); i++) {
    const t = hourly.time[i];
    const dark = darkness(sunAlt(t));
    const m = moonAt ? moonAt(t) : { alt: -10, illum: 0 };
    const low = hourly.cloud_cover_low?.[i] ?? null, mid = hourly.cloud_cover_mid?.[i] ?? null, high = hourly.cloud_cover_high?.[i] ?? null;
    const see = seeing(hourly.wind_speed_250hPa?.[i], hourly.wind_speed_10m?.[i] ?? 0, hourly.wind_gusts_10m?.[i] ?? null);
    const transp = transparency(hourly.relative_humidity_2m?.[i], hourly.visibility?.[i] ?? null);
    const precip = hourly.precipitation?.[i] ?? 0;
    out.push({ t, low, mid, high, total: hourly.cloud_cover?.[i] ?? null, dark, moonAlt: m.alt, moonIllum: m.illum, see, transp, precip,
      score: hourScore({ low: low ?? 50, mid: mid ?? 50, high: high ?? 50, dark, moonAlt: m.alt, moonIllum: m.illum, see, transp, precip }) });
  }
  return out;
}
// The best run of ≥ 2 consecutive hours scoring ≥ min, or null.
export function bestRun(rows, min = 60) {
  let best = null, start = -1;
  for (let k = 0; k <= rows.length; k++) {
    const ok = k < rows.length && rows[k].score >= min;
    if (ok && start < 0) start = k;
    if (!ok && start >= 0) {
      const len = k - start, avg = rows.slice(start, k).reduce((s, r) => s + r.score, 0) / len;
      if (len >= 2 && (!best || avg * Math.sqrt(len) > best.avg * Math.sqrt(best.len))) best = { from: rows[start].t, to: rows[k - 1].t + 3600, len, avg: Math.round(avg) };
      start = -1;
    }
  }
  return best;
}
