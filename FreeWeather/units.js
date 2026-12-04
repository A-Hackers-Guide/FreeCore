// Unit conversion and formatting (pure, unit-tested). Values arrive in base
// units: °C, km/h, mm (rain), cm (snow), hPa, metres. `u` is the unit choice
// { temp: c|f, wind: kmh|mph|ms|kn|bft, precip: mm|in, pressure: hpa|inhg|mmhg, dist: km|mi }.
// wx.js wraps these with the user's current choice as the default.

export const tempVal = (c, u) => (c == null ? null : u.temp === "f" ? (c * 9) / 5 + 32 : c);
export const T = (c, u) => (c == null || isNaN(c) ? "–" : Math.round(tempVal(c, u)) + "°");
export const Tu = (c, u) => (c == null || isNaN(c) ? "–" : Math.round(tempVal(c, u)) + (u.temp === "f" ? "°F" : "°C"));
export const tempUnit = (u) => (u.temp === "f" ? "°F" : "°C");
// A temperature difference (no 32° shift).
export const dTemp = (dc, u) => (u.temp === "f" ? dc * 1.8 : dc);

export function beaufort(kmh) {
  const lim = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];
  let b = 0; while (b < lim.length && kmh >= lim[b]) b++;
  return b;
}
export function windVal(kmh, u) {
  if (kmh == null) return null;
  return { kmh, mph: kmh / 1.609344, ms: kmh / 3.6, kn: kmh / 1.852, bft: beaufort(kmh) }[u.wind] ?? kmh;
}
export const windUnit = (u) => ({ kmh: "km/h", mph: "mph", ms: "m/s", kn: "kn", bft: "Bft" })[u.wind] || "km/h";
export const W = (kmh, u) => (kmh == null || isNaN(kmh) ? "–" : (u.wind === "ms" ? windVal(kmh, u).toFixed(1) : Math.round(windVal(kmh, u))) + " " + windUnit(u));
// User-entered wind (in the user's unit) → km/h. Beaufort: the middle of the force's band.
const BFT_KMH = [0, 3, 9, 16, 24, 34, 44, 56, 68, 82, 96, 110, 120];
export function windFromUser(n, u) {
  n = +n;
  return { kmh: n, mph: n * 1.609344, ms: n * 3.6, kn: n * 1.852, bft: BFT_KMH[Math.max(0, Math.min(12, Math.round(n)))] }[u.wind] ?? n;
}

export const precipVal = (mm, u) => (mm == null ? null : u.precip === "in" ? mm / 25.4 : mm);
export const precipUnit = (u) => (u.precip === "in" ? "in" : "mm");
export const P = (mm, u) => (mm == null || isNaN(mm) ? "–" : mm === 0 ? "0 " + precipUnit(u) : u.precip === "in" ? (mm / 25.4).toFixed(mm > 0 && mm < 2.5 ? 2 : 1) + " in" : (mm < 10 && mm > 0 ? mm.toFixed(1) : Math.round(mm)) + " mm");
// Snow arrives in cm.
export const snowVal = (cm, u) => (cm == null ? null : u.precip === "in" ? cm / 2.54 : cm);
export const snowUnit = (u) => (u.precip === "in" ? "in" : "cm");
export const S = (cm, u) => (cm == null || isNaN(cm) ? "–" : cm === 0 ? "0 " + snowUnit(u) : u.precip === "in" ? (cm / 2.54).toFixed(cm < 25 ? 1 : 0) + " in" : (cm < 10 && cm > 0 ? cm.toFixed(1) : Math.round(cm)) + " cm");

export const pressVal = (hpa, u) => (hpa == null ? null : u.pressure === "inhg" ? hpa * 0.02953 : u.pressure === "mmhg" ? hpa * 0.750062 : hpa);
export const pressUnit = (u) => (u.pressure === "inhg" ? "inHg" : u.pressure === "mmhg" ? "mmHg" : "hPa");
// Pressure number alone (2 decimals for inHg).
export const pressNum = (hpa, u) => (hpa == null || isNaN(hpa) ? "–" : u.pressure === "inhg" ? pressVal(hpa, u).toFixed(2) : String(Math.round(pressVal(hpa, u))));
export const PR = (hpa, u) => (hpa == null || isNaN(hpa) ? "–" : pressNum(hpa, u) + " " + pressUnit(u));
// A pressure change (e.g. "+1.2 hPa", "+0.04 inHg").
export function dPress(dh, u) {
  const v = pressVal(dh, u), s = v > 0 ? "+" : v < 0 ? "−" : "";
  return s + Math.abs(v).toFixed(u.pressure === "inhg" ? 2 : 1) + " " + pressUnit(u);
}

export const D = (m, u) => {
  if (m == null || isNaN(m)) return "–";
  if (u.dist === "mi") { const mi = m / 1609.344; return (mi < 10 ? mi.toFixed(1) : Math.round(mi)) + " mi"; }
  return m < 1000 ? Math.round(m / 10) * 10 + " m" : (m < 10000 ? (m / 1000).toFixed(1) : Math.round(m / 1000)) + " km";
};
export const H = (m, u) => (m == null || isNaN(m) ? "–" : u.dist === "mi" ? Math.round(m * 3.28084).toLocaleString() + " ft" : Math.round(m).toLocaleString() + " m");
export const WAVE = (m, u) => (m == null || isNaN(m) ? "–" : u.dist === "mi" ? (m * 3.28084).toFixed(1) + " ft" : m.toFixed(1) + " m");

const DIRS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const dirName = (deg) => (deg == null || isNaN(deg) ? "" : DIRS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16]);

// Resolve the effective units: per-unit overrides beat the suite's metric / imperial.
export function resolveUnits(suite, over = {}) {
  const imp = suite === "imperial";
  const pick = (k, a, b) => (over[k] && over[k] !== "auto" ? over[k] : imp ? b : a);
  return { temp: pick("temp", "c", "f"), wind: pick("wind", "kmh", "mph"), precip: pick("precip", "mm", "in"), pressure: pick("pressure", "hpa", "inhg"), dist: pick("dist", "km", "mi") };
}
