import { localMidnight, atLocal } from "./tz.js";
// Frost on the windscreen and icy roads. Pure (unit-tested).
//
// Car glass facing a clear sky radiates heat away and can frost over with
// the air at +2–3 °C when the wind is light and the air is moist (close to
// its dew point). Black ice forms when wet roads freeze: rain, drizzle,
// melting snow or heavy dew in the hours before the temperature drops to
// about 0 °C, or freezing rain at once.

const FREEZING = new Set([56, 57, 66, 67]);

// rows: hours ({ t, temperature_2m, dew_point_2m, cloud_cover, wind_speed_10m }).
// → { level 0–3, t (the frostiest hour), word }
export function windscreenFrost(rows) {
  let best = { level: 0, t: null, temp: null };
  for (const r of rows) {
    const t = r.temperature_2m, dp = r.dew_point_2m ?? (t - 5), cc = r.cloud_cover ?? 60, w = r.wind_speed_10m ?? 10;
    if (t == null) continue;
    let level = 0;
    if (t <= -1) level = 3;
    else if (t <= 0.5) level = cc < 70 || w < 8 ? 3 : 2;
    else if (t <= 3 && cc < 35 && w < 10 && t - dp <= 3) level = 2;
    else if (t <= 4 && cc < 50 && w < 12 && t - dp <= 4) level = 1;
    if (level > best.level) best = { level, t: r.t, temp: t };
  }
  return { ...best, word: ["Unlikely", "Possible", "Likely", "Ice on the glass"][best.level] };
}

// rows as above plus { precipitation, snowfall, weather_code }.
// → { level 0–3, t, why }
export function blackIce(rows) {
  let wetUntil = -Infinity, best = { level: 0, t: null, why: "" };
  rows.forEach((r, i) => {
    const t = r.temperature_2m;
    if (t == null) return;
    if (FREEZING.has(r.weather_code)) { if (best.level < 3) best = { level: 3, t: r.t, why: "freezing rain" }; return; }
    const wet = (r.precipitation ?? 0) >= 0.2 && (r.snowfall ?? 0) < (r.precipitation ?? 0) * 0.5;
    const melt = (r.snowfall ?? 0) > 0 && t > 1;
    if (wet || melt) wetUntil = i;
    // Roads stay wet for a few hours after rain.
    const recent = i - wetUntil <= 4;
    if (t <= 0.5 && recent) {
      const level = t <= -1 ? 3 : 2;
      if (level > best.level) best = { level, t: r.t, why: melt ? "melting snow refreezing" : "wet roads freezing" };
    } else if (t <= 1 && (t - (r.dew_point_2m ?? t - 5)) <= 1 && (r.wind_speed_10m ?? 10) < 8 && best.level < 1) {
      best = { level: 1, t: r.t, why: "dew or mist freezing on the surface" };
    }
  });
  return { ...best, word: ["Low", "Possible", "Likely", "High"][best.level] };
}

/* ------------------------------------------------------------- commute */
const hm = (s) => { const [a, b] = String(s || "0:0").split(":").map(Number); return (a || 0) * 3600 + (b || 0) * 60; };
// The next trip out (c.out on the HOME clock) and the next trip back (c.back
// on the WORK clock, which may be in another time zone) on the chosen
// weekdays (c.days, 0 = Sunday, judged on each clock). offH / offW: offset
// seconds or DST-aware offset functions (tz.js offsetFn); offW null = same zone.
// → [{ kind: "out"|"back", t }] in time order.
export function commuteTrips(c, offH, offW = null, now = Date.now() / 1000) {
  const trips = [];
  for (const [kind, s, off] of [["out", c.out, offH], ["back", c.back, offW ?? offH]]) {
    const localMid = localMidnight(now, off);
    for (let k = 0; k < 4; k++) {
      const mid = k ? localMidnight(localMid + k * 86400 + 7200, off) : localMid;
      const dow = new Date((mid + (typeof off === "function" ? off(mid) : off || 0) + 43200) * 1000).getUTCDay();
      if (!(c.days || []).includes(dow)) continue;
      const t = atLocal(mid, hm(s) / 3600, off);
      if (t > now - 600) { trips.push({ kind, t }); break; }
    }
  }
  return trips.sort((a, b) => a.t - b.t);
}
