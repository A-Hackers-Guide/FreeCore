// "Why is it so warm / cold?": today's forecast against the 30-year normal
// for the date, and the likely reasons in plain words, read from the
// forecast itself (wind direction, cloud, sunshine, snow cover, rain, dry
// downslope wind) plus the long-term trend for the date. Also "on this day"
// highlights from 30 years of history. Pure functions (tested in
// tests/round7.test.mjs); the climate page and home show them.


const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const DIR8 = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
const dirWord = (deg) => DIR8[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

// Hourly values of one local day (by the daily time bounds).
function dayHours(fc, d) {
  const start = fc.daily.time[d], end = fc.daily.time[d + 1] || start + 86400, h = fc.hourly, idx = [];
  for (let i = 0; i < h.time.length; i++) if (h.time[i] >= start && h.time[i] < end) idx.push(i);
  return { idx, v: (k) => idx.map((i) => h[k]?.[i]).filter((x) => x != null) };
}

// The reasons, most important first. diff = forecast high − normal high (°C).
// lat decides which wind directions come from warmer (equatorward) air.
export function whyReasons(fc, d, diff, { lat = 45 } = {}) {
  const dl = fc.daily, out = [];
  if (!dl?.time?.[d] || diff == null) return out;
  const { v } = dayHours(fc, d);
  const warm = diff > 0;
  const wd = dl.wind_direction_10m_dominant?.[d], ws = dl.wind_speed_10m_max?.[d] ?? 0;
  if (wd != null && ws >= 10 && Math.abs(lat) > 15) {
    // Northern hemisphere: southerly (90–270, centred on 180) = from the warm side.
    const fromSouth = Math.cos(((wd - 180) * Math.PI) / 180), fromWarm = lat >= 0 ? fromSouth : -fromSouth;
    if (warm && fromWarm > 0.5) out.push({ k: "wind", text: `Winds from the ${dirWord(wd)} are bringing in air from warmer latitudes.` });
    else if (!warm && fromWarm < -0.5) out.push({ k: "wind", text: `Winds from the ${dirWord(wd)} are bringing in colder air from nearer the pole.` });
  }
  const cloud = mean(v("cloud_cover")), sun = dl.sunshine_duration?.[d], dayLen = dl.daylight_duration?.[d];
  const sunShare = sun != null && dayLen ? sun / dayLen : null;
  if (warm && sunShare != null && sunShare > 0.7) out.push({ k: "sun", text: "Long, strong sunshine is heating the ground and the air above it." });
  if (!warm && cloud != null && cloud > 85 && sunShare != null && sunShare < 0.15) out.push({ k: "cloud", text: "Thick cloud is blocking the sun, so the day can't warm up." });
  const snow = mean(v("snow_depth"));
  if (!warm && snow != null && snow >= 0.03) out.push({ k: "snow", text: "Snow on the ground reflects sunlight and chills the air just above it." });
  const rainH = dl.precipitation_hours?.[d] ?? 0;
  if (!warm && rainH >= 8) out.push({ k: "rain", text: "Hours of rain are cooling the air: falling rain takes heat with it as it evaporates." });
  const rh = mean(v("relative_humidity_2m"));
  if (warm && rh != null && rh < 35 && ws >= 25) out.push({ k: "foehn", text: "A dry, gusty wind can warm up as it sinks down off high ground (a foehn-type wind)." });
  const dew = mean(v("dew_point_2m"));
  if (warm && dew != null && dew >= 20) out.push({ k: "humid", text: "Very humid air: nights stay warm and the heat feels stronger." });
  return out;
}

// Linear trend of the date's highs over the years (°C per decade), from
// climate rows [mmdd, year, max, min, precip, code] in a ±3 day window.
export function dateTrend(clim, month, day) {
  const base = Date.UTC(2001, month - 1, day), near = new Set();
  for (let k = -3; k <= 3; k++) { const x = new Date(base + k * 86400e3); near.add((x.getUTCMonth() + 1) * 100 + x.getUTCDate()); }
  const by = new Map();
  for (const r of clim?.rows || []) if (near.has(r[0]) && r[2] != null) { if (!by.has(r[1])) by.set(r[1], []); by.get(r[1]).push(r[2]); }
  const pts = [...by].map(([y, a]) => [y, mean(a)]);
  if (pts.length < 15) return null;
  const mx = mean(pts.map((p) => p[0])), my = mean(pts.map((p) => p[1]));
  const num = pts.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0), den = pts.reduce((s, [x]) => s + (x - mx) ** 2, 0);
  return den ? { perDecade: (num / den) * 10, years: pts.length } : null;
}

// Headline + reasons for a day. T formats °C, dT formats a °C difference.
// n: normalsFor(clim, month, day) from api.js (passed in to keep this file pure).
export function whyToday(fc, clim, d, { n = null, month, day, lat = 45, T = (x) => Math.round(x) + "°", dT = (x) => Math.round(x) + "°" } = {}) {
  const hi = fc?.daily?.temperature_2m_max?.[d];
  if (!n || hi == null) return null;
  const diff = hi - n.hi, big = Math.abs(diff) >= 3;
  const reasons = big ? whyReasons(fc, d, diff, { lat }) : [];
  const tr = dateTrend(clim, month, day);
  if (big && tr && Math.abs(tr.perDecade) >= 0.2 && Math.sign(tr.perDecade) === Math.sign(diff)) {
    reasons.push({ k: "trend", text: `Part of it is the long-term trend: highs around this date have ${tr.perDecade > 0 ? "risen" : "fallen"} by about ${dT(Math.abs(tr.perDecade))} per decade over ${tr.years} years.` });
  }
  const title = Math.abs(diff) < 1.5 ? "About normal for the date" : `${dT(Math.abs(diff))} ${diff > 0 ? "warmer" : "colder"} than normal`;
  return { diff, big, normal: n.hi, title, text: `Forecast high ${T(hi)}; the 30-year normal for the date is ${T(n.hi)}.`, reasons, trend: tr,
    record: n.recHi && hi >= n.recHi.v ? "hi" : n.recLo && fc.daily.temperature_2m_min?.[d] <= n.recLo.v ? "lo" : null };
}

// "On this day" highlights from the exact date over the years.
export function onThisDay(clim, month, day, { thisYear = new Date().getUTCFullYear() } = {}) {
  const md = month * 100 + day, rows = (clim?.rows || []).filter((r) => r[0] === md && r[1] < thisYear);
  if (rows.length < 5) return null;
  const wettest = rows.reduce((b, r) => ((r[4] ?? 0) > (b?.[4] ?? -1) ? r : b), null);
  const snowy = rows.filter((r) => [71, 73, 75, 77, 85, 86].includes(r[5]));
  const wetYears = rows.filter((r) => (r[4] ?? 0) >= 1).length;
  const warmest = rows.reduce((b, r) => (r[2] > (b?.[2] ?? -1e9) ? r : b), null), coldest = rows.reduce((b, r) => (r[3] < (b?.[3] ?? 1e9) ? r : b), null);
  const tenAgo = rows.find((r) => r[1] === thisYear - 10) || null;
  return { years: rows.length, first: Math.min(...rows.map((r) => r[1])), wettest: wettest && wettest[4] >= 1 ? { y: wettest[1], mm: wettest[4] } : null,
    snowYears: snowy.map((r) => r[1]), wetYears, warmest: { y: warmest[1], v: warmest[2] }, coldest: { y: coldest[1], v: coldest[3] }, tenAgo };
}
