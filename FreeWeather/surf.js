// Surf and wind for riding and sailing. Surf: a 0–100 quality score per hour
// from swell size, period, how directly the swell hits the beach and whether
// the wind is offshore (clean), cross or onshore (choppy), Surfline-style.
// Wind: headwind / crosswind on a bike route and gust warnings for small
// boats. Pure functions with no browser or suite imports (tested in tests/).

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// Smallest angle between two compass bearings, 0–180.
export function angleDiff(a, b) {
  const d = Math.abs((((a - b) % 360) + 540) % 360 - 180);
  return d;
}

// Wind relative to a beach that faces `facing` (the direction you look out
// to sea). Offshore wind blows from the land: it comes FROM facing + 180.
export function windKind(windFrom, kmh, facing) {
  if (kmh == null || windFrom == null || facing == null) return "unknown";
  if (kmh < 8) return "glassy";
  const d = angleDiff(windFrom, (facing + 180) % 360);
  return d <= 45 ? "offshore" : d <= 112 ? "cross-shore" : "onshore";
}
export const WIND_LABEL = { glassy: "Glassy (light wind)", offshore: "Offshore (clean)", "cross-shore": "Cross-shore", onshore: "Onshore (choppy)", unknown: "" };

// Score parts, each 0–1, multiplied so a flat sea or blown-out onshore gale
// can't score well whatever the rest says.
export function surfScore({ height, period, swellDir = null, windFrom = null, windKmh = null, facing = null }) {
  if (height == null) return null;
  // Size: knee-high 0.3 m starts to count, 1–2.5 m ideal for most, very big is for experts.
  const size = height < 0.3 ? height / 0.3 * 0.2 : height < 1 ? 0.2 + (height - 0.3) / 0.7 * 0.7 : height <= 2.5 ? 1 : clamp(1 - (height - 2.5) / 4, 0.35, 1);
  // Period: 6 s wind slop → 0.3, 10 s decent, 14 s+ groundswell.
  const per = period == null ? 0.6 : clamp(0.15 + (period - 5) / 9 * 0.85, 0.1, 1);
  // Exposure: swell from straight out to sea = 1; from the side wraps in weaker; from behind = blocked.
  const exp = facing == null || swellDir == null ? 0.85 : (() => { const d = angleDiff(swellDir, facing); return d <= 30 ? 1 : d <= 90 ? 1 - (d - 30) / 60 * 0.7 : 0.05; })();
  // Wind.
  const k = windKind(windFrom, windKmh, facing);
  const w = windKmh ?? 10;
  const wind = k === "glassy" ? 1 : k === "offshore" ? (w < 30 ? 1 : 0.75) : k === "cross-shore" ? clamp(1 - (w - 8) / 40, 0.4, 0.85) : k === "onshore" ? clamp(1 - (w - 8) / 25, 0.15, 0.7) : clamp(1 - (w - 12) / 40, 0.4, 0.9);
  const score = Math.round(100 * size * per * exp * wind);
  return { score, size, per, exp, wind, windKind: k, word: surfWord(score) };
}
export const surfWord = (s) => (s == null ? "–" : s >= 75 ? "Epic" : s >= 55 ? "Good" : s >= 35 ? "Fair" : s >= 15 ? "Poor" : "Flat / poor");

// Best surf sessions: daylight hours scoring ≥ min in runs of ≥ 2 hours.
export function bestSessions(hours, min = 45) {
  const out = [];
  let s = -1;
  for (let k = 0; k <= hours.length; k++) {
    const ok = k < hours.length && hours[k].day && hours[k].score != null && hours[k].score >= min;
    if (ok && s < 0) s = k;
    if (!ok && s >= 0) { if (k - s >= 2) out.push({ from: hours[s].t, to: hours[k - 1].t + 3600, best: Math.max(...hours.slice(s, k).map((x) => x.score)) }); s = -1; }
  }
  return out.sort((a, b) => b.best - a.best);
}

/* ---------------------------------------------------------- bike & boat */
// Components of the wind along a route heading (where you're going, 0–360):
// head > 0 is a headwind, < 0 a tailwind; cross is always ≥ 0.
export function routeWind(windFrom, kmh, heading) {
  if (windFrom == null || kmh == null) return null;
  const r = Math.PI / 180, d = (windFrom - heading) * r;
  return { head: kmh * Math.cos(d), cross: Math.abs(kmh * Math.sin(d)) };
}
export function rideWord(head, cross) {
  if (head == null) return "–";
  if (head >= 25) return "Hard headwind";
  if (head >= 12) return "Headwind";
  if (head <= -12) return "Tailwind";
  if (cross >= 30) return "Strong crosswind";
  return "Little effect";
}
// Out-and-back ride: start into the wind so it helps on the tired way home.
export function outAndBack(windFrom, kmh, heading) {
  const out = routeWind(windFrom, kmh, heading), back = routeWind(windFrom, kmh, (heading + 180) % 360);
  if (!out) return null;
  return { out, back, reverse: out.head < -3 && kmh >= 10 };
}
// Marine wind categories (sustained wind and gusts, km/h). Small craft
// advisory ≈ 22–33 kt sustained (US NWS); gale 34+ kt; storm 48+ kt.
export function boatWarning(kmh, gust) {
  const kt = (kmh ?? 0) / 1.852, gk = (gust ?? kmh ?? 0) / 1.852;
  if (kt >= 48 || gk >= 56) return { level: 4, word: "Storm", advice: "Stay in port." };
  if (kt >= 34 || gk >= 41) return { level: 3, word: "Gale", advice: "Dangerous for all small boats." };
  if (kt >= 22 || gk >= 30) return { level: 2, word: "Small craft advisory", advice: "Hazardous for small boats, dinghies and paddlers." };
  if (kt >= 15 || gk >= 22 || (gust != null && kmh > 0 && gust / kmh >= 1.7 && gk >= 15)) return { level: 1, word: "Fresh / gusty", advice: "Experienced sailors; reef early. Hard work for paddleboards and kayaks." };
  return { level: 0, word: "Light to moderate", advice: "" };
}
