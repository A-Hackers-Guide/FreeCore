// FreeWeather: weather knowledge that runs on the device. WMO codes, original
// SVG weather icons, unit conversion (honours the suite units setting with
// per-unit overrides), sun position, moon phase, AQI / UV / pollen scales and
// time formatting in the place's own time zone.
import { settings, makeStore } from "../core/core.js";

export const store = makeStore("freeweather");

/* ------------------------------------------------------------ WMO codes */
// kind drives the icon and the animated scene.
const CODES = {
  0: ["Clear", "clear"], 1: ["Mostly clear", "mostly"], 2: ["Partly cloudy", "partly"], 3: ["Cloudy", "cloudy"],
  45: ["Fog", "fog"], 48: ["Freezing fog", "fog"],
  51: ["Light drizzle", "drizzle"], 53: ["Drizzle", "drizzle"], 55: ["Heavy drizzle", "drizzle"],
  56: ["Freezing drizzle", "sleet"], 57: ["Heavy freezing drizzle", "sleet"],
  61: ["Light rain", "rain"], 63: ["Rain", "rain"], 65: ["Heavy rain", "heavyrain"],
  66: ["Freezing rain", "sleet"], 67: ["Heavy freezing rain", "sleet"],
  71: ["Light snow", "snow"], 73: ["Snow", "snow"], 75: ["Heavy snow", "snow"], 77: ["Snow grains", "snow"],
  80: ["Light showers", "showers"], 81: ["Showers", "showers"], 82: ["Violent showers", "heavyrain"],
  85: ["Snow showers", "snow"], 86: ["Heavy snow showers", "snow"],
  95: ["Thunderstorm", "thunder"], 96: ["Thunderstorm with hail", "thunder"], 99: ["Severe thunderstorm with hail", "thunder"],
};
export const codeLabel = (c) => (CODES[c] || ["Unknown"])[0];
export const codeKind = (c) => (CODES[c] || [0, "cloudy"])[1];
export const isWet = (c) => c >= 51;
export const isSnowy = (c) => (c >= 71 && c <= 77) || c === 85 || c === 86;
export const isStorm = (c) => c >= 95;

/* --------------------------------------------------------------- icons */
const SUN = (s = 1, x = 0, y = 0) => `<g transform="translate(${x} ${y}) scale(${s})"><g stroke="#f7b500" stroke-width="3.2" stroke-linecap="round">${
  [0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180, c = Math.cos(r), d = Math.sin(r); return `<line x1="${32 + c * 17}" y1="${32 + d * 17}" x2="${32 + c * 23}" y2="${32 + d * 23}"/>`; }).join("")
}</g><circle cx="32" cy="32" r="12" fill="#ffc21a"/></g>`;
const MOON = (s = 1, x = 0, y = 0) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M40 12a20 20 0 1 0 14 34A17 17 0 0 1 40 12z" fill="#f2dc8c" stroke="#d9be5c" stroke-width="1.5"/></g>`;
const CLOUD = (fill = "#eef2f6", stroke = "#9aa8b6", dy = 0) => `<path transform="translate(0 ${dy})" d="M47 50H19a11 11 0 0 1-1.6-21.9A14.5 14.5 0 0 1 45.3 25 12.5 12.5 0 0 1 47 50z" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
const DROPS = (n = 3, color = "#2f86e8") => [20, 30, 40, 26, 36].slice(0, n).map((x, i) => `<line x1="${x + 2}" y1="${49 + (i > 2 ? 6 : 0)}" x2="${x - 2}" y2="${57 + (i > 2 ? 4 : 0)}" stroke="${color}" stroke-width="3" stroke-linecap="round"/>`).join("");
const FLAKES = (n = 3) => [20, 32, 44, 26, 38].slice(0, n).map((x, i) => `<g transform="translate(${x} ${53 + (i > 2 ? 6 : 0)})" stroke="#7fb6ef" stroke-width="2" stroke-linecap="round"><line x1="-3.5" y1="0" x2="3.5" y2="0"/><line x1="-1.8" y1="-3" x2="1.8" y2="3"/><line x1="-1.8" y1="3" x2="1.8" y2="-3"/></g>`).join("");
const BOLT = `<path d="M34 44l-7 11h6l-3 9 10-13h-6l4-7z" fill="#ffc83d" stroke="#e0a100" stroke-width="1"/>`;
const FOG = `<g stroke="#9aa8b6" stroke-width="3.2" stroke-linecap="round"><line x1="12" y1="40" x2="52" y2="40"/><line x1="16" y1="47" x2="48" y2="47"/><line x1="12" y1="54" x2="44" y2="54"/></g>`;

export function iconSVG(code, isDay = true) {
  const k = codeKind(code);
  const orb = (s, x, y) => (isDay ? SUN(s, x, y) : MOON(s, x, y));
  let g;
  switch (k) {
    case "clear": g = isDay ? SUN(1.1, -3.2, -3.2) : MOON(1.1, -4, -2); break;
    case "mostly": g = orb(0.9, -2, -4) + `<g transform="translate(14 18) scale(.62)">${CLOUD()}</g>`; break;
    case "partly": g = orb(0.75, -6, -8) + CLOUD("#f3f6f9", "#9aa8b6", 2); break;
    case "cloudy": g = `<g transform="translate(-8 -8) scale(.75)" opacity=".8">${CLOUD("#cfd8e1", "#8e9cab")}</g>` + CLOUD("#e3e9ef", "#8e9cab", 2); break;
    case "fog": g = `<g transform="translate(0 -12)">${CLOUD("#e3e9ef", "#9aa8b6")}</g>` + FOG; break;
    case "drizzle": g = CLOUD("#dfe6ed", "#8e9cab", -6) + DROPS(3, "#5aa0ee"); break;
    case "rain": case "showers": g = (k === "showers" ? orb(0.6, -4, -8) : "") + CLOUD("#cfd8e1", "#7f8e9e", -6) + DROPS(3); break;
    case "heavyrain": g = CLOUD("#aeb9c5", "#6b7a8a", -6) + DROPS(5, "#1f6fd1"); break;
    case "snow": g = CLOUD("#e7edf3", "#8e9cab", -6) + FLAKES(4); break;
    case "sleet": g = CLOUD("#d7dfe7", "#7f8e9e", -6) + DROPS(2) + `<g transform="translate(14 0)">${FLAKES(1)}</g>`; break;
    case "thunder": g = CLOUD("#9fabb8", "#5e6c7b", -8) + BOLT + DROPS(2, "#1f6fd1").replace(/x1="20/g, 'x1="18'); break;
    default: g = CLOUD();
  }
  return `<svg class="wx-ico" viewBox="0 0 64 64" aria-hidden="true">${g}</svg>`;
}

/* --------------------------------------------------------------- units */
// "auto" follows the suite setting (Settings → Units); each can be overridden here.
export const UNIT_OPTS = {
  temp: [["auto", "Automatic"], ["c", "°C"], ["f", "°F"]],
  wind: [["auto", "Automatic"], ["kmh", "km/h"], ["mph", "mph"], ["ms", "m/s"], ["kn", "knots"], ["bft", "Beaufort"]],
  precip: [["auto", "Automatic"], ["mm", "mm"], ["in", "inches"]],
  pressure: [["auto", "Automatic"], ["hpa", "hPa"], ["inhg", "inHg"], ["mmhg", "mmHg"]],
  dist: [["auto", "Automatic"], ["km", "km"], ["mi", "miles"]],
};
export function units() {
  const imp = settings.get("units") === "imperial";
  const u = store.get("units", {});
  const pick = (k, a, b) => (u[k] && u[k] !== "auto" ? u[k] : imp ? b : a);
  return { temp: pick("temp", "c", "f"), wind: pick("wind", "kmh", "mph"), precip: pick("precip", "mm", "in"), pressure: pick("pressure", "hpa", "inhg"), dist: pick("dist", "km", "mi") };
}
export const tempVal = (c, u = units()) => (c == null ? null : u.temp === "f" ? c * 9 / 5 + 32 : c);
export const T = (c, u) => (c == null || isNaN(c) ? "–" : Math.round(tempVal(c, u)) + "°");
export const Tu = (c, u = units()) => (c == null ? "–" : Math.round(tempVal(c, u)) + (u.temp === "f" ? "°F" : "°C"));
export const tempUnit = (u = units()) => (u.temp === "f" ? "°F" : "°C");
export function beaufort(kmh) {
  const lim = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];
  let b = 0; while (b < lim.length && kmh >= lim[b]) b++;
  return b;
}
export const BFT = ["Calm", "Light air", "Light breeze", "Gentle breeze", "Moderate breeze", "Fresh breeze", "Strong breeze", "Near gale", "Gale", "Strong gale", "Storm", "Violent storm", "Hurricane force"];
export function windVal(kmh, u = units()) {
  if (kmh == null) return null;
  return { kmh, mph: kmh / 1.609344, ms: kmh / 3.6, kn: kmh / 1.852, bft: beaufort(kmh) }[u.wind];
}
export const windUnit = (u = units()) => ({ kmh: "km/h", mph: "mph", ms: "m/s", kn: "kn", bft: "Bft" })[u.wind];
export const W = (kmh, u = units()) => (kmh == null ? "–" : (u.wind === "ms" ? windVal(kmh, u).toFixed(1) : Math.round(windVal(kmh, u))) + " " + windUnit(u));
export const P = (mm, u = units()) => (mm == null ? "–" : mm === 0 ? "0 " + (u.precip === "in" ? "in" : "mm") : u.precip === "in" ? (mm / 25.4).toFixed(mm > 0 && mm < 2.5 ? 2 : 1) + " in" : (mm < 10 && mm > 0 ? mm.toFixed(1) : Math.round(mm)) + " mm");
export const precipVal = (mm, u = units()) => (mm == null ? null : u.precip === "in" ? mm / 25.4 : mm);
export const precipUnit = (u = units()) => (u.precip === "in" ? "in" : "mm");
export const S = (cm, u = units()) => (cm == null ? "–" : cm === 0 ? "0 " + (u.precip === "in" ? "in" : "cm") : u.precip === "in" ? (cm / 2.54).toFixed(cm < 25 ? 1 : 0) + " in" : (cm < 10 && cm > 0 ? cm.toFixed(1) : Math.round(cm)) + " cm");
export const PR = (hpa, u = units()) => (hpa == null ? "–" : u.pressure === "inhg" ? (hpa * 0.02953).toFixed(2) + " inHg" : u.pressure === "mmhg" ? Math.round(hpa * 0.750062) + " mmHg" : Math.round(hpa) + " hPa");
export const D = (m, u = units()) => {
  if (m == null) return "–";
  if (u.dist === "mi") { const mi = m / 1609.344; return (mi < 10 ? mi.toFixed(1) : Math.round(mi)) + " mi"; }
  return m < 1000 ? Math.round(m / 10) * 10 + " m" : (m < 10000 ? (m / 1000).toFixed(1) : Math.round(m / 1000)) + " km";
};
export const H = (m, u = units()) => (m == null ? "–" : u.dist === "mi" ? Math.round(m * 3.28084).toLocaleString() + " ft" : Math.round(m).toLocaleString() + " m");
export const WAVE = (m, u = units()) => (m == null ? "–" : u.dist === "mi" ? (m * 3.28084).toFixed(1) + " ft" : m.toFixed(1) + " m");
const DIRS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const dirName = (deg) => (deg == null ? "" : DIRS[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16]);

/* ------------------------------------------------------- time & dates */
const fmts = new Map();
// 12 / 24-hour clock: "auto" follows the browser's locale (Settings → FreeWeather).
export const clockPref = () => store.get("clock", "auto");
function F(tz, opts) {
  const cp = clockPref();
  if (opts.hour && cp !== "auto") opts = { ...opts, hourCycle: cp === "24" ? "h23" : "h12" };
  const k = tz + JSON.stringify(opts);
  if (!fmts.has(k)) { try { fmts.set(k, new Intl.DateTimeFormat(undefined, { timeZone: tz || undefined, ...opts })); } catch { fmts.set(k, new Intl.DateTimeFormat(undefined, opts)); } }
  return fmts.get(k);
}
// First day of the week (0 Sunday … 6 Saturday): the user's choice, else the locale's.
export function firstDay() {
  const v = store.get("week", "auto");
  if (v !== "auto") return +v;
  try {
    const loc = new Intl.Locale(navigator.language || "en-US");
    const wi = loc.getWeekInfo ? loc.getWeekInfo() : loc.weekInfo;
    if (wi && wi.firstDay) return wi.firstDay % 7;
  } catch {}
  return /^(en-(US|CA|PH)|ja|ko|zh-(TW|HK)|pt-BR|he|ar-SA|hi)/.test(navigator.language || "") ? 0 : 1;
}
export const tTime = (ts, tz) => F(tz, { hour: "numeric", minute: "2-digit" }).format(ts * 1000);
export const tHour = (ts, tz) => F(tz, { hour: "numeric" }).format(ts * 1000);
export const tDay = (ts, tz) => F(tz, { weekday: "short" }).format(ts * 1000);
export const tDayLong = (ts, tz) => F(tz, { weekday: "long", month: "long", day: "numeric" }).format(ts * 1000);
export const tDate = (ts, tz) => F(tz, { month: "short", day: "numeric" }).format(ts * 1000);
export const tClock = (tz) => F(tz, { hour: "numeric", minute: "2-digit" }).format(Date.now());
export const tWeekdayDate = (tz) => F(tz, { weekday: "long", month: "long", day: "numeric" }).format(Date.now());
// Local hour (0–23) at the place for a unix time.
export const localHour = (ts, offset) => new Date((ts + offset) * 1000).getUTCHours();
export const dur = (sec) => { const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return `${h} h ${m} min`; };

/* ------------------------------------------------------- sun & moon */
const RAD = Math.PI / 180;
// Sun altitude in degrees (NOAA-style approximation, good to ~0.5°).
export function sunAltitude(date, lat, lon) {
  const d = date / 86400000 - 10957.5; // days since J2000
  const g = (357.529 + 0.98560028 * d) * RAD;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  const ha = (gmst * 15 + lon) * RAD - ra;
  return Math.asin(Math.sin(lat * RAD) * Math.sin(dec) + Math.cos(lat * RAD) * Math.cos(dec) * Math.cos(ha)) / RAD;
}
// Time ranges (unix s) in [from, to) when the sun altitude is within [lo, hi].
export function sunWindows(from, to, lat, lon, lo, hi, step = 300) {
  const out = []; let start = null;
  for (let t = from; t <= to; t += step) {
    const a = sunAltitude(t * 1000, lat, lon), inside = a >= lo && a <= hi;
    if (inside && start == null) start = t;
    if (!inside && start != null) { out.push([start, t]); start = null; }
  }
  if (start != null) out.push([start, to]);
  return out;
}
const SYNODIC = 29.530588853;
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14) / 1000;
export function moon(ts = Date.now() / 1000) {
  const age = ((((ts - NEW_MOON) / 86400) % SYNODIC) + SYNODIC) % SYNODIC;
  const phase = age / SYNODIC;
  const illum = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  const names = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
  const name = names[Math.round(phase * 8) % 8];
  const toFull = ((0.5 - phase + 1) % 1) * SYNODIC, toNew = ((1 - phase) % 1) * SYNODIC;
  return { age, phase, illum, name, nextFull: ts + toFull * 86400, nextNew: ts + (toNew || SYNODIC) * 86400 };
}
// Moon disc drawn for a phase (0 new → .5 full → 1 new).
export function moonSVG(phase, size = 48) {
  const r = 20, waxing = phase < 0.5, k = Math.cos(2 * Math.PI * phase); // 1 new, -1 full
  const sweepLit = waxing ? 1 : 0;
  const rx = Math.abs(k) * r;
  const inner = k > 0 ? (waxing ? 0 : 1) : (waxing ? 1 : 0);
  const lit = `M24 ${24 - r} A${r} ${r} 0 0 ${sweepLit} 24 ${24 + r} A${rx} ${r} 0 0 ${inner} 24 ${24 - r}z`;
  return `<svg viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true"><circle cx="24" cy="24" r="${r}" fill="#3a4250"/><path d="${lit}" fill="#f3e6b3"/><circle cx="24" cy="24" r="${r}" fill="none" stroke="rgba(255,255,255,.25)"/></svg>`;
}

/* ------------------------------------------------ health & air scales */
export function usAqi(v) {
  if (v == null) return { label: "No data", color: "#8a93a0", level: 0 };
  const S = [[50, "Good", "#2fb344", "Air quality is great. Enjoy the outdoors."], [100, "Moderate", "#e6b800", "Unusually sensitive people should limit long exertion outside."],
    [150, "Unhealthy for sensitive groups", "#ff8a00", "Children, older adults and people with heart or lung disease should take it easy outdoors."],
    [200, "Unhealthy", "#e5383b", "Everyone may feel effects. Limit long or intense activity outside."], [300, "Very unhealthy", "#8f3f97", "Health alert: avoid exertion outdoors."], [9999, "Hazardous", "#7e0023", "Stay indoors with windows closed if you can."]];
  const i = S.findIndex((s) => v <= s[0]);
  return { label: S[i][1], color: S[i][2], advice: S[i][3], level: i + 1 };
}
export function euAqi(v) {
  if (v == null) return { label: "No data", color: "#8a93a0", level: 0 };
  const S = [[20, "Good", "#50f0e6"], [40, "Fair", "#50ccaa"], [60, "Moderate", "#f0e641"], [80, "Poor", "#ff5050"], [100, "Very poor", "#960032"], [9999, "Extremely poor", "#7d2181"]];
  const i = S.findIndex((s) => v <= s[0]);
  return { label: S[i][1], color: S[i][2], level: i + 1 };
}
export function uvInfo(v) {
  if (v == null) return { label: "–", color: "#8a93a0" };
  const S = [[2.5, "Low", "#2fb344", "No protection needed."], [5.5, "Moderate", "#e6b800", "Sunscreen and sunglasses around midday."], [7.5, "High", "#ff8a00", "Cover up, SPF 30+, seek shade at midday."],
    [10.5, "Very high", "#e5383b", "Avoid the midday sun; SPF 50+."], [99, "Extreme", "#8f3f97", "Stay in the shade; unprotected skin burns in minutes."]];
  const i = S.findIndex((s) => v < s[0]);
  return { label: S[i][1], color: S[i][2], advice: S[i][3], level: i };
}
// Pollen grains/m³ thresholds (rough European scales per type).
export const POLLEN = {
  alder_pollen: ["Alder", [10, 50, 100]], birch_pollen: ["Birch", [10, 50, 100]], grass_pollen: ["Grass", [5, 20, 50]],
  mugwort_pollen: ["Mugwort", [5, 15, 50]], olive_pollen: ["Olive", [10, 50, 200]], ragweed_pollen: ["Ragweed", [5, 15, 50]],
};
export function pollenLevel(key, v) {
  if (v == null) return { label: "No data", color: "#8a93a0", level: -1 };
  const [, lim] = POLLEN[key];
  const L = [["None", "#9aa5b1"], ["Low", "#2fb344"], ["Moderate", "#e6b800"], ["High", "#ff8a00"], ["Very high", "#e5383b"]];
  const i = v < 1 ? 0 : v < lim[0] ? 1 : v < lim[1] ? 2 : v < lim[2] ? 3 : 4;
  return { label: L[i][0], color: L[i][1], level: i };
}
// Dew point comfort.
export function dewComfort(c) {
  if (c == null) return "";
  return c < 10 ? "Dry" : c < 13 ? "Comfortable" : c < 16 ? "Pleasant" : c < 18 ? "A bit humid" : c < 21 ? "Humid" : c < 24 ? "Muggy" : "Oppressive";
}
export function visLabel(m) {
  if (m == null) return "";
  return m < 1000 ? "Fog" : m < 4000 ? "Poor" : m < 10000 ? "Moderate" : m < 20000 ? "Good" : "Excellent";
}

// Temperature → colour for range bars and charts (in °C).
export function tempColor(c) {
  const stops = [[-20, [100, 60, 200]], [-5, [60, 120, 230]], [5, [40, 170, 220]], [15, [80, 200, 120]], [22, [240, 200, 40]], [30, [250, 130, 40]], [40, [220, 40, 50]]];
  if (c <= stops[0][0]) return `rgb(${stops[0][1]})`;
  for (let i = 1; i < stops.length; i++) {
    if (c <= stops[i][0]) {
      const [a, ca] = stops[i - 1], [b, cb] = stops[i], f = (c - a) / (b - a);
      return `rgb(${ca.map((v, j) => Math.round(v + (cb[j] - v) * f)).join(",")})`;
    }
  }
  return `rgb(${stops[stops.length - 1][1]})`;
}

export const round1 = (n) => Math.round(n * 10) / 10;
