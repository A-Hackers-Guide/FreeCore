// Astronomy that runs on the device: moon position, moonrise / moonset,
// a meteor shower calendar, aurora odds from geomagnetic latitude and Kp,
// and a night-sky visibility score from the cloud / moon / humidity forecast.
// Moon formulas: low-precision ephemeris (as in the public-domain "SunCalc"
// approach), good to a few minutes for rise and set times.
import { sunAltitude, moon } from "./wx.js";

const RAD = Math.PI / 180, DAY = 86400e3, J1970 = 2440588, J2000 = 2451545, E = RAD * 23.4397;
const toDays = (ms) => ms / DAY - 0.5 + J1970 - J2000;
const ra = (l, b) => Math.atan2(Math.sin(l) * Math.cos(E) - Math.tan(b) * Math.sin(E), Math.cos(l));
const decl = (l, b) => Math.asin(Math.sin(b) * Math.cos(E) + Math.cos(b) * Math.sin(E) * Math.sin(l));
const sidereal = (d, lw) => RAD * (280.16 + 360.9856235 * d) - lw;

function moonCoords(d) {
  const L = RAD * (218.316 + 13.176396 * d), M = RAD * (134.963 + 13.064993 * d), F = RAD * (93.272 + 13.22935 * d);
  const l = L + RAD * 6.289 * Math.sin(M), b = RAD * 5.128 * Math.sin(F), dist = 385001 - 20905 * Math.cos(M);
  return { ra: ra(l, b), dec: decl(l, b), dist };
}
// Moon altitude (degrees, with refraction) and azimuth (degrees from north).
export function moonPosition(ms, lat, lon) {
  const lw = RAD * -lon, phi = RAD * lat, d = toDays(ms), c = moonCoords(d), H = sidereal(d, lw) - c.ra;
  let h = Math.asin(Math.sin(phi) * Math.sin(c.dec) + Math.cos(phi) * Math.cos(c.dec) * Math.cos(H));
  const hr = Math.max(h, 0);
  h += 0.0002967 / Math.tan(hr + 0.00312536 / (hr + 0.08901179)); // refraction
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(c.dec) * Math.cos(phi)) / RAD + 180;
  return { alt: h / RAD, az: (az + 360) % 360, dist: c.dist };
}
// Rise / set in [from, from + 24 h) (unix seconds). Scans in 10-minute steps.
export function moonTimes(from, lat, lon) {
  const HC = 0.133, step = 600;
  let prev = moonPosition(from * 1000, lat, lon).alt - HC, rise = null, set = null, riseAz = null, setAz = null;
  const up0 = prev > 0;
  for (let t = from + step; t <= from + 86400; t += step) {
    const p = moonPosition(t * 1000, lat, lon), cur = p.alt - HC;
    if (prev <= 0 && cur > 0 && rise == null) { rise = t - step + (step * -prev) / (cur - prev); riseAz = p.az; }
    if (prev > 0 && cur <= 0 && set == null) { set = t - step + (step * prev) / (prev - cur); setAz = p.az; }
    prev = cur;
  }
  return { rise, set, riseAz, setAz, alwaysUp: rise == null && set == null && up0, alwaysDown: rise == null && set == null && !up0 };
}

/* ---------------------------------------------------------- meteor showers */
// Peak dates (month, day), zenithal hourly rate, radiant and parent body.
export const SHOWERS = [
  { name: "Quadrantids", m: 1, d: 3, zhr: 110, from: "Bootes", note: "Short, sharp peak of a few hours. Best from the Northern Hemisphere." },
  { name: "Lyrids", m: 4, d: 22, zhr: 18, from: "Lyra", note: "From Comet Thatcher. Occasional bright fireballs." },
  { name: "Eta Aquariids", m: 5, d: 6, zhr: 50, from: "Aquarius", note: "Debris of Halley's Comet. Best before dawn, especially in the Southern Hemisphere." },
  { name: "Southern Delta Aquariids", m: 7, d: 30, zhr: 25, from: "Aquarius", note: "Steady, faint meteors; better south of the equator." },
  { name: "Perseids", m: 8, d: 12, zhr: 100, from: "Perseus", note: "The summer favourite: fast and bright, from Comet Swift–Tuttle." },
  { name: "Draconids", m: 10, d: 8, zhr: 10, from: "Draco", note: "Best in the evening, unlike most showers." },
  { name: "Orionids", m: 10, d: 21, zhr: 20, from: "Orion", note: "Another gift from Halley's Comet; fast meteors after midnight." },
  { name: "Southern Taurids", m: 11, d: 5, zhr: 5, from: "Taurus", note: "Slow, sometimes spectacular fireballs." },
  { name: "Leonids", m: 11, d: 17, zhr: 15, from: "Leo", note: "From Comet Tempel–Tuttle; famous for rare meteor storms." },
  { name: "Geminids", m: 12, d: 14, zhr: 150, from: "Gemini", note: "The year's richest shower. Good all night, peak around 2 a.m." },
  { name: "Ursids", m: 12, d: 22, zhr: 10, from: "Ursa Minor", note: "A modest shower around the solstice." },
];
// Upcoming showers from now (peak night as a unix time at local ~midnight UTC approx).
export function upcomingShowers(n = 4, now = Date.now()) {
  const y = new Date(now).getUTCFullYear();
  const all = [];
  for (const yr of [y, y + 1]) for (const s of SHOWERS) {
    const t = Date.UTC(yr, s.m - 1, s.d) / 1000;
    if (t * 1000 > now - 2 * DAY) all.push({ ...s, t, moon: moon(t) });
  }
  return all.sort((a, b) => a.t - b.t).slice(0, n);
}

/* --------------------------------------------------------------- aurora */
// Geomagnetic latitude from a centred dipole (north pole ~80.8°N 72.7°W, 2025).
export function geomagLat(lat, lon) {
  const pl = 80.8 * RAD, pL = -72.7 * RAD, a = lat * RAD, b = lon * RAD;
  return Math.asin(Math.sin(a) * Math.sin(pl) + Math.cos(a) * Math.cos(pl) * Math.cos(b - pL)) / RAD;
}
// Rough odds from Kp: the auroral oval's equatorward edge sits near 66° − 2.1·Kp
// geomagnetic latitude; it can be seen low on the horizon ~5° further away.
export function auroraOdds(lat, lon, kp) {
  const gm = Math.abs(geomagLat(lat, lon)), edge = 66 - 2.1 * kp;
  if (gm >= edge + 2) return { level: 3, word: "Likely overhead", gm };
  if (gm >= edge - 1) return { level: 2, word: "Possible overhead", gm };
  if (gm >= edge - 5.5) return { level: 1, word: "Maybe low on the horizon", gm };
  return { level: 0, word: "Unlikely", gm };
}
export const kpWord = (kp) => (kp >= 8 ? "Severe storm (G4–G5)" : kp >= 7 ? "Strong storm (G3)" : kp >= 6 ? "Moderate storm (G2)" : kp >= 5 ? "Minor storm (G1)" : kp >= 4 ? "Active" : kp >= 3 ? "Unsettled" : "Quiet");

/* -------------------------------------------------------- night sky score */
// For each of the next nights: the best 2-hour window of real darkness
// (sun below −12°) scored for clouds, moonlight, haze, humidity and rain.
export function nightScores(fc, nights = 7) {
  const h = fc.hourly, dl = fc.daily, lat = fc.latitude, lon = fc.longitude, out = [];
  const nowT = Date.now() / 1000;
  const d0 = Math.max(0, dl.time.findIndex((t) => t > nowT) - 1);
  for (let d = d0; d < Math.min(dl.time.length - 1, d0 + nights); d++) {
    const from = dl.sunset[d], to = dl.sunrise[d + 1];
    const hrs = [];
    for (let i = 0; i < h.time.length; i++) {
      const t = h.time[i];
      if (t < from || t > to || t < nowT - 3600) continue;
      const sun = sunAltitude((t + 1800) * 1000, lat, lon);
      if (sun > -12) continue;
      const mp = moonPosition((t + 1800) * 1000, lat, lon), mi = moon(t).illum;
      const moonPen = mp.alt > 0 ? mi * 45 * Math.min(1, (mp.alt + 5) / 25) : 0;
      let s = 100 - (h.cloud_cover[i] ?? 60) * 0.9 - moonPen - ((h.relative_humidity_2m[i] ?? 70) > 90 ? 10 : 0)
        - ((h.precipitation[i] ?? 0) > 0 ? 50 : 0) - ((h.visibility?.[i] ?? 20000) < 10000 ? 12 : 0) - (sun > -18 ? 12 : 0);
      hrs.push({ t, s: Math.max(0, Math.min(100, Math.round(s))), cloud: h.cloud_cover[i] ?? null });
    }
    if (!hrs.length) { out.push({ d, t: from, score: null, best: null, cloud: null, moon: moon(from + 6 * 3600).illum }); continue; }
    let best = hrs[0], bestAvg = -1;
    for (let k = 0; k < hrs.length; k++) { const a = (hrs[k].s + (hrs[k + 1]?.s ?? hrs[k].s)) / 2; if (a > bestAvg) { bestAvg = a; best = hrs[k]; } }
    out.push({ d, t: from, score: Math.round(bestAvg), best: best.t, cloud: best.cloud == null ? null : Math.round(best.cloud), moon: moon(from + 6 * 3600).illum });
  }
  return out;
}
