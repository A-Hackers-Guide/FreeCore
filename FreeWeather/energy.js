// Solar panels and home energy: expected output of a rooftop PV system from
// the forecast irradiance on the panel's plane (Open-Meteo
// global_tilted_irradiance), with a cell-temperature loss, the best hours to
// run big appliances, and heating / cooling degree days with an optional
// cost estimate. Pure functions with no browser or suite imports (tested in
// tests/).

import { localDayNum, localMidnight } from "./tz.js";

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Compass direction the panels face (0 N, 90 E, 180 S, 270 W) → Open-Meteo
// azimuth (0 = south, −90 = east, 90 = west, ±180 = north).
export function toOmAzimuth(facing) {
  let a = ((facing % 360) + 360) % 360 - 180;
  if (a === -180) a = 180;
  return a;
}
// Southern-hemisphere sensible default: panels face the equator.
export const defaultFacing = (lat) => (lat < 0 ? 0 : 180);
export const defaultTilt = (lat) => clamp(Math.round(Math.abs(lat) * 0.76 + 3), 10, 50);

// Output (kW) for one hour: plane irradiance (W/m²), air temperature, the
// system's peak power (kWp) and other losses (inverter, wiring, dirt; %).
// Cell temperature by the NOCT model (45 °C at 800 W/m², 20 °C air); crystalline
// silicon loses ~0.4 % per °C above 25 °C.
export function pvPower(gti, tAir, kWp, lossPct = 14, { noct = 45, coef = -0.004 } = {}) {
  if (gti == null || gti <= 0 || !kWp) return 0;
  const tc = (tAir ?? 20) + (gti * (noct - 20)) / 800;
  const derate = clamp(1 + coef * (tc - 25), 0.5, 1.1);
  return Math.max(0, kWp * (gti / 1000) * derate * (1 - clamp(lossPct, 0, 60) / 100));
}
// Per-day energy (kWh) in the place's local days. `offset` = a ts → offset
// function (tz.js offsetFn: daylight-saving aware) or a fixed number of
// seconds (old callers). A fixed offset put the hours after a clock change in
// the wrong day and shifted every day boundary by an hour.
export function pvDaily(times, gti, temps, kWp, lossPct, offset = 0) {
  const days = new Map();
  for (let i = 0; i < times.length; i++) {
    const d = localDayNum(times[i], offset);
    const kw = pvPower(gti[i], temps?.[i], kWp, lossPct);
    const cur = days.get(d) || { day: localMidnight(times[i], offset), kwh: 0, peak: 0, peakT: null };
    cur.kwh += kw; // hourly values: kW × 1 h
    if (kw > cur.peak) { cur.peak = kw; cur.peakT = times[i]; }
    days.set(d, cur);
  }
  return [...days.values()].map((x) => ({ ...x, kwh: Math.round(x.kwh * 10) / 10 }));
}
// Hour windows (≥ `minLen` h) where output stays ≥ `frac` of the day's peak:
// the time to run the dishwasher, washing machine or charge the car.
// Grouped by the place's local day (`offset` as in pvDaily; 0 = UTC days).
export function sunnyWindows(times, power, frac = 0.6, minLen = 2, offset = 0) {
  const out = [];
  const byDay = new Map();
  times.forEach((t, i) => { const d = localDayNum(t, offset); (byDay.get(d) || byDay.set(d, []).get(d)).push(i); });
  for (const idx of byDay.values()) {
    const peak = Math.max(0, ...idx.map((i) => power[i] || 0));
    if (peak <= 0.05) continue;
    let s = -1;
    for (let k = 0; k <= idx.length; k++) {
      const ok = k < idx.length && (power[idx[k]] || 0) >= peak * frac;
      if (ok && s < 0) s = k;
      if (!ok && s >= 0) { if (k - s >= minLen) out.push({ from: times[idx[s]], to: times[idx[k - 1]] + 3600, kw: Math.round(peak * 10) / 10 }); s = -1; }
    }
  }
  return out;
}
// Typical yearly yield for comparing: kWh per kWp (rough, by latitude).
export const typicalYield = (lat) => Math.round(clamp(1750 - Math.abs(lat) * 14, 700, 1800));

// Degree days from daily mean temperatures (°C). Base 15.5 °C for heating
// (UK / EU convention), 18 °C for cooling (common for homes).
export function degreeDays(means, heatBase = 15.5, coolBase = 18) {
  let hdd = 0, cdd = 0;
  const days = means.map((m) => {
    if (m == null) return { hdd: 0, cdd: 0 };
    const hd = Math.max(0, heatBase - m), cd = Math.max(0, m - coolBase);
    hdd += hd; cdd += cd;
    return { hdd: hd, cdd: cd };
  });
  return { hdd: Math.round(hdd * 10) / 10, cdd: Math.round(cdd * 10) / 10, days };
}
// Cost per degree day from a past bill: bill amount ÷ that period's degree days.
export const costPerDegreeDay = (bill, degreeDaysInPeriod) => (bill > 0 && degreeDaysInPeriod > 0 ? bill / degreeDaysInPeriod : null);
export const energyCost = (dd, perDD) => (perDD == null ? null : Math.round(dd * perDD * 100) / 100);
