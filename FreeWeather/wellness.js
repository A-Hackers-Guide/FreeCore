// Health & body indices from the forecast: heat index, an estimated WBGT
// (wet-bulb globe temperature) for exercise safety, wind chill and frostbite
// time, a pressure-change ("migraine") index, a joint-pain ("arthritis") index
// and a breathing ("asthma") index from air quality, pollen, cold dry air and
// thunderstorms. Pure functions with no browser or suite imports (tested in
// tests/). These are rough population-level guides, not medical advice; the
// screen says so.

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const c2f = (c) => c * 9 / 5 + 32, f2c = (f) => (f - 32) * 5 / 9;

// Saturation vapour pressure (hPa), Magnus formula.
export const satVap = (tC) => 6.1094 * Math.exp((17.625 * tC) / (tC + 243.04));
export const vapPressure = (tC, rh) => satVap(tC) * clamp(rh, 0, 100) / 100;

// NWS heat index (Rothfusz regression with the official adjustments), °C in, °C out.
export function heatIndex(tC, rh) {
  if (tC == null || rh == null) return null;
  const T = c2f(tC), R = clamp(rh, 0, 100);
  let hi = 0.5 * (T + 61 + (T - 68) * 1.2 + R * 0.094);
  if ((hi + T) / 2 >= 80) {
    hi = -42.379 + 2.04901523 * T + 10.14333127 * R - 0.22475541 * T * R - 0.00683783 * T * T - 0.05481717 * R * R
      + 0.00122874 * T * T * R + 0.00085282 * T * R * R - 0.00000199 * T * T * R * R;
    if (R < 13 && T >= 80 && T <= 112) hi -= ((13 - R) / 4) * Math.sqrt((17 - Math.abs(T - 95)) / 17);
    else if (R > 85 && T >= 80 && T <= 87) hi += ((R - 85) / 10) * ((87 - T) / 5);
  }
  // Below 80 °F the index is meant to track the air temperature; never report it colder.
  return T < 80 ? Math.max(tC, f2c(hi)) : f2c(hi);
}
export function heatWord(hiC) {
  if (hiC == null) return { level: 0, word: "–" };
  if (hiC >= 54) return { level: 4, word: "Extreme danger", advice: "Heat stroke is likely. Stay in a cool place." };
  if (hiC >= 41) return { level: 3, word: "Danger", advice: "Heat exhaustion likely with activity; heat stroke possible." };
  if (hiC >= 32) return { level: 2, word: "Extreme caution", advice: "Heat cramps and exhaustion possible with long exposure." };
  if (hiC >= 27) return { level: 1, word: "Caution", advice: "Fatigue is possible with long exposure and activity." };
  return { level: 0, word: "No heat stress", advice: "" };
}

// NWS / Environment Canada wind chill, °C and km/h. Only defined at ≤ 10 °C with
// wind over 4.8 km/h; otherwise the air temperature is returned.
export function windChill(tC, kmh) {
  if (tC == null) return null;
  if (tC > 10 || kmh == null || kmh <= 4.8) return tC;
  const v = kmh ** 0.16;
  return 13.12 + 0.6215 * tC - 11.37 * v + 0.3965 * tC * v;
}
// Time to frostbite on exposed skin, from Environment Canada's wind chill
// chart: [min, max] minutes, or null when the risk is low.
export function frostbiteMinutes(wcC) {
  if (wcC == null || wcC > -28) return null;
  if (wcC > -40) return [10, 30];
  if (wcC > -48) return [5, 10];
  if (wcC > -55) return [2, 5];
  return [0, 2];
}
export function coldWord(wcC) {
  if (wcC == null) return { level: 0, word: "–" };
  if (wcC <= -48) return { level: 4, word: "Extreme risk", advice: "Exposed skin can freeze in under 5 minutes. Stay indoors or cover all skin." };
  if (wcC <= -40) return { level: 3, word: "Very high risk", advice: "Frostbite in 5–10 minutes. Cover all exposed skin." };
  if (wcC <= -28) return { level: 2, word: "High risk", advice: "Frostbite in 10–30 minutes. Cover up: face, ears, fingers." };
  if (wcC <= -10) return { level: 1, word: "Cold", advice: "Uncomfortable; dress in layers with a hat and gloves." };
  return { level: 0, word: "Low risk", advice: "" };
}

// Rough global horizontal irradiance (W/m²) from the sun's altitude and total
// cloud cover (Kasten & Czeplak 1980): used where the forecast has no radiation.
export function solarEstimate(sunAltDeg, cloudPct = 0) {
  if (sunAltDeg == null || sunAltDeg <= 0) return 0;
  const clear = Math.max(0, 910 * Math.sin(sunAltDeg * Math.PI / 180) - 30);
  return clear * (1 - 0.75 * (clamp(cloudPct, 0, 100) / 100) ** 3.4);
}

// Estimated WBGT (°C). Shade value from the Australian Bureau of Meteorology
// approximation (0.567·T + 0.393·e + 3.94, e = vapour pressure in hPa), plus a
// sunshine term that grows with radiation and shrinks with wind. Within ~1–2 °C
// of a measured WBGT in typical conditions; good enough to pick a category.
export function wbgt({ tC, rh, kmh = 0, solar = 0 }) {
  if (tC == null || rh == null) return null;
  // WBGT in the shade can't exceed the air temperature (it mixes wet-bulb and globe readings).
  const shade = Math.min(tC, 0.567 * tC + 0.393 * vapPressure(tC, rh) + 3.94);
  const ms = Math.max(0, kmh) / 3.6;
  const sun = 3.2 * clamp(solar, 0, 1100) / 1000 / (1 + 0.12 * ms);
  return shade + sun - Math.min(1.2, ms * 0.12); // wind helps a little in the shade too
}
// American College of Sports Medicine flag categories for training and races.
export function wbgtRisk(w) {
  if (w == null) return { level: 0, flag: "–", word: "–", advice: "" };
  if (w >= 32) return { level: 4, flag: "black", word: "Extreme", advice: "Cancel or postpone hard exercise; only light activity with frequent breaks in the shade." };
  if (w >= 28) return { level: 3, flag: "red", word: "High", advice: "High risk for unacclimatised people. Shorten and slow down; drink often; rest in shade." };
  if (w >= 23) return { level: 2, flag: "yellow", word: "Moderate", advice: "Watch for heat illness. Extra water and breaks; train early or late." };
  if (w >= 18) return { level: 1, flag: "green", word: "Low", advice: "Fine for most exercise; stay hydrated." };
  return { level: 0, flag: "white", word: "Minimal", advice: "No heat stress expected. (Cold may matter more.)" };
}

// Largest pressure swing within any `win`-hour window (hPa) over the hours
// [from, from + span). Returns { swing, drop: bool, at: index } or null.
export function pressureSwing(pressures, from = 0, span = 48, win = 24) {
  let best = null;
  const end = Math.min(pressures.length, from + span);
  for (let i = Math.max(0, from); i < end; i++) {
    const a = pressures[i];
    if (a == null) continue;
    for (let j = i + 1; j <= Math.min(end - 1, i + win); j++) {
      const b = pressures[j];
      if (b == null) continue;
      const d = Math.abs(b - a);
      if (!best || d > best.swing) best = { swing: d, drop: b < a, at: j, from: i };
    }
  }
  return best;
}
// "Migraine" (pressure-change) index 0–100. Many people with migraine or
// sinus headaches report triggers when pressure moves ~5+ hPa in a day;
// falling pressure is reported more often than rising.
export function pressureIndex(pressures, from = 0) {
  const s = pressureSwing(pressures, from, 48, 24);
  if (!s) return null;
  const score = clamp(Math.round((s.swing / 12) * 100 * (s.drop ? 1 : 0.8)), 0, 100);
  return { score, swing: s.swing, drop: s.drop, at: s.at, word: indexWord(score) };
}
// Joint pain ("arthritis") index 0–100: cold, damp air and falling pressure
// are what people with arthritis report most. Weighted sum, capped.
export function jointIndex({ tC, rh, pressureDrop = 0, precipProb = 0 }) {
  if (tC == null) return null;
  const cold = clamp((15 - tC) / 20, 0, 1) * 40;
  const damp = clamp(((rh ?? 60) - 60) / 35, 0, 1) * 25;
  const drop = clamp(pressureDrop / 10, 0, 1) * 25;
  const rain = clamp((precipProb ?? 0) / 100, 0, 1) * 10;
  const score = Math.round(clamp(cold + damp + drop + rain, 0, 100));
  return { score, word: indexWord(score), parts: { cold: Math.round(cold), damp: Math.round(damp), drop: Math.round(drop), rain: Math.round(rain) } };
}
// Breathing ("asthma") index 0–100 from the worst of: air quality (US AQI),
// pollen (level 0–4), cold dry air (a common bronchospasm trigger), very humid
// heat, and thunderstorms during pollen season ("thunderstorm asthma").
export function breathingIndex({ aqi = null, pollen = null, tC = null, rh = null, thunder = false }) {
  const parts = [];
  if (aqi != null) parts.push(["air quality", clamp((aqi - 25) / 175, 0, 1) * 100]);
  if (pollen != null && pollen >= 0) parts.push(["pollen", [0, 20, 50, 75, 95][clamp(Math.round(pollen), 0, 4)]]);
  if (tC != null) parts.push(["cold air", clamp((0 - tC) / 15, 0, 1) * 70 + (rh != null && rh < 40 && tC < 5 ? 10 : 0)]);
  if (tC != null && rh != null && tC > 26) parts.push(["humid heat", clamp((heatIndex(tC, rh) - 30) / 12, 0, 1) * 60]);
  if (thunder && pollen != null && pollen >= 2) parts.push(["thunderstorms with pollen", 85]);
  if (!parts.length) return null;
  parts.sort((a, b) => b[1] - a[1]);
  // The worst factor dominates; the others nudge it up a little.
  const score = Math.round(clamp(parts[0][1] + parts.slice(1).reduce((s, p) => s + p[1] * 0.15, 0), 0, 100));
  return { score, word: indexWord(score), main: parts[0][1] >= 20 ? parts[0][0] : null };
}
export function indexWord(score) {
  return score >= 80 ? "Very high" : score >= 60 ? "High" : score >= 35 ? "Moderate" : score >= 15 ? "Low" : "Very low";
}

// Hourly series for the screen: heat index, WBGT, wind chill per forecast hour.
// `sunAlt(t)` gives the sun altitude for a unix time (passed in to keep this pure).
export function hourlyBody(hourly, from, n, sunAlt) {
  const out = [];
  for (let i = from; i < Math.min(hourly.time.length, from + n); i++) {
    const t = hourly.temperature_2m[i], rh = hourly.relative_humidity_2m[i], w = hourly.wind_speed_10m[i];
    const solar = hourly.shortwave_radiation?.[i] ?? solarEstimate(sunAlt ? sunAlt(hourly.time[i] + 1800) : 0, hourly.cloud_cover?.[i] ?? 0);
    out.push({ t: hourly.time[i], heat: heatIndex(t, rh), wbgt: wbgt({ tC: t, rh, kmh: w, solar }), chill: windChill(t, w), temp: t });
  }
  return out;
}
