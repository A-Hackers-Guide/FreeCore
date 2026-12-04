// FreeWeather network layer. Every source is free, keyless and CORS-enabled
// (checked with real requests):
//   Open-Meteo forecast / geocoding / air quality / marine / archive / elevation (CC BY 4.0)
//   NWS api.weather.gov official alerts (US only, public domain)
//   RainViewer radar index + tiles
//   Nominatim reverse geocoding for "my location" names (OSM, ODbL)
// Responses are kept in IndexedDB so the last forecast works offline.
import { fetchJSON, openDB } from "../core/core.js";

// Forecast + 30-year history caches are rebuildable, so they live in
// "freeweather-offline", which suite backups skip. Saved places and settings
// are small and live in localStorage (freeweather.*), which backups include.
// IndexedDB "freeweather" is kept for small user data only; currently it
// holds none.
export const db = openDB("freeweather-offline", ["cache"]);
// Migration: builds before this one kept the cache in "freeweather". Drop it
// once (it only ever held cached API responses, rebuilt on demand).
try {
  if (localStorage.getItem("freeweather.idbv") !== "2") {
    const req = indexedDB.deleteDatabase("freeweather");
    req.onsuccess = req.onerror = req.onblocked = () => { try { localStorage.setItem("freeweather.idbv", "2"); } catch {} };
  }
} catch {}
const mem = new Map();
const inflight = new Map();
const key = (kind, p) => `${kind}:${(+p.lat).toFixed(3)},${(+p.lon).toFixed(3)}`;

// Cached loader: fresh cache → cache; else network; network failure → stale cache.
async function load(kind, place, ttl, fetcher, { force = false } = {}) {
  const k = key(kind, place);
  let hit = mem.get(k);
  if (!hit) { try { hit = await db.get("cache", k); if (hit) mem.set(k, hit); } catch {} }
  if (hit && !force && Date.now() - hit.t < ttl) return { ...hit, cached: true };
  if (inflight.has(k)) return inflight.get(k);
  const p = (async () => {
    try {
      const v = await fetcher();
      const rec = { t: Date.now(), v };
      mem.set(k, rec);
      db.put("cache", k, rec).catch(() => {});
      return rec;
    } catch (e) {
      if (hit) return { ...hit, stale: true, error: e };
      throw e;
    } finally { inflight.delete(k); }
  })();
  inflight.set(k, p);
  return p;
}
export async function peek(kind, place) {
  const k = key(kind, place);
  if (mem.has(k)) return mem.get(k);
  try { const r = await db.get("cache", k); if (r) mem.set(k, r); return r || null; } catch { return null; }
}

const qs = (o) => Object.entries(o).filter(([, v]) => v != null).map(([k, v]) => k + "=" + encodeURIComponent(Array.isArray(v) ? v.join(",") : v)).join("&");
const ll = (p) => ({ latitude: (+p.lat).toFixed(4), longitude: (+p.lon).toFixed(4) });

/* --------------------------------------------------------------- forecast */
const CURRENT = ["temperature_2m", "relative_humidity_2m", "apparent_temperature", "is_day", "precipitation", "rain", "showers", "snowfall", "weather_code",
  "cloud_cover", "pressure_msl", "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "visibility", "uv_index", "dew_point_2m"];
const HOURLY = ["temperature_2m", "relative_humidity_2m", "dew_point_2m", "apparent_temperature", "precipitation_probability", "precipitation", "rain", "snowfall",
  "snow_depth", "weather_code", "pressure_msl", "cloud_cover", "visibility", "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "uv_index", "is_day",
  "freezing_level_height", "cape"];
const DAILY = ["weather_code", "temperature_2m_max", "temperature_2m_min", "apparent_temperature_max", "apparent_temperature_min", "sunrise", "sunset",
  "daylight_duration", "sunshine_duration", "uv_index_max", "precipitation_sum", "rain_sum", "snowfall_sum", "precipitation_hours",
  "precipitation_probability_max", "wind_speed_10m_max", "wind_gusts_10m_max", "wind_direction_10m_dominant"];

export function forecast(place, opts) {
  return load("fc", place, 10 * 60e3, () => fetchJSON("https://api.open-meteo.com/v1/forecast?" + qs({
    ...ll(place), current: CURRENT, hourly: HOURLY, daily: DAILY, minutely_15: ["precipitation", "weather_code"],
    forecast_days: 16, past_days: 1, timezone: "auto", timeformat: "unixtime", forecast_minutely_15: 12, past_minutely_15: 2,
  }), { timeout: 20000, retries: 2 }), opts);
}
// Light request for many places at once (compare / places list).
export function brief(place, opts) {
  return load("brief", place, 15 * 60e3, () => fetchJSON("https://api.open-meteo.com/v1/forecast?" + qs({
    ...ll(place), current: ["temperature_2m", "weather_code", "is_day", "apparent_temperature", "relative_humidity_2m", "wind_speed_10m", "wind_direction_10m", "uv_index", "precipitation"],
    daily: ["weather_code", "temperature_2m_max", "temperature_2m_min", "precipitation_probability_max", "precipitation_sum", "sunrise", "sunset", "uv_index_max", "wind_speed_10m_max"],
    forecast_days: 7, timezone: "auto", timeformat: "unixtime",
  })), opts);
}

/* ------------------------------------------------------------ air quality */
export function air(place, opts) {
  return load("air", place, 30 * 60e3, () => fetchJSON("https://air-quality-api.open-meteo.com/v1/air-quality?" + qs({
    ...ll(place),
    current: ["us_aqi", "european_aqi", "pm2_5", "pm10", "ozone", "nitrogen_dioxide", "sulphur_dioxide", "carbon_monoxide", "uv_index",
      "alder_pollen", "birch_pollen", "grass_pollen", "mugwort_pollen", "olive_pollen", "ragweed_pollen"],
    hourly: ["us_aqi", "european_aqi", "pm2_5", "pm10", "ozone", "nitrogen_dioxide", "alder_pollen", "birch_pollen", "grass_pollen", "mugwort_pollen", "olive_pollen", "ragweed_pollen"],
    forecast_days: 5, timezone: "auto", timeformat: "unixtime",
  })), opts);
}

/* ----------------------------------------------------------------- marine */
export function marine(place, opts) {
  return load("marine", place, 60 * 60e3, () => fetchJSON("https://marine-api.open-meteo.com/v1/marine?" + qs({
    ...ll(place),
    current: ["wave_height", "wave_direction", "wave_period", "swell_wave_height", "swell_wave_direction", "swell_wave_period", "sea_surface_temperature", "ocean_current_velocity", "ocean_current_direction"],
    hourly: ["wave_height", "wave_direction", "wave_period", "swell_wave_height", "swell_wave_period", "wind_wave_height", "sea_surface_temperature", "sea_level_height_msl"],
    daily: ["wave_height_max", "wave_direction_dominant", "wave_period_max", "swell_wave_height_max"],
    forecast_days: 7, timezone: "auto", timeformat: "unixtime", cell_selection: "sea",
  })), opts);
}

/* ---------------------------------------------- history & climate normals */
const iso = (d) => d.toISOString().slice(0, 10);
// "This day last year" plus 30 years of daily highs/lows for normals and records.
export function climate(place, opts) {
  return load("climate", place, 20 * 86400e3, async () => {
    const y = new Date().getUTCFullYear();
    const j = await fetchJSON("https://archive-api.open-meteo.com/v1/archive?" + qs({
      ...ll(place), start_date: `${y - 30}-01-01`, end_date: iso(new Date(Date.now() - 6 * 86400e3)),
      daily: ["temperature_2m_max", "temperature_2m_min", "precipitation_sum", "weather_code"], timezone: "auto",
    }), { timeout: 45000, retries: 1 });
    // Compact: [mmdd, year, max, min, precip, code] rows (keeps IndexedDB small).
    const d = j.daily, rows = [];
    for (let i = 0; i < d.time.length; i++) if (d.temperature_2m_max[i] != null) rows.push([+d.time[i].slice(5, 7) * 100 + +d.time[i].slice(8, 10), +d.time[i].slice(0, 4), d.temperature_2m_max[i], d.temperature_2m_min[i], d.precipitation_sum[i], d.weather_code[i]]);
    return { rows, elevation: j.elevation };
  }, opts);
}
// Normals for a month/day (±3 day window over 30 years), record high/low and last year.
export function normalsFor(clim, month, day) {
  const md = month * 100 + day, near = new Set();
  const base = new Date(Date.UTC(2001, month - 1, day));
  for (let k = -3; k <= 3; k++) { const x = new Date(base.getTime() + k * 86400e3); near.add((x.getUTCMonth() + 1) * 100 + x.getUTCDate()); }
  const win = clim.rows.filter((r) => near.has(r[0]));
  const exact = clim.rows.filter((r) => r[0] === md);
  if (!win.length) return null;
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const rh = exact.reduce((b, r) => (!b || r[2] > b[2] ? r : b), null), rl = exact.reduce((b, r) => (!b || r[3] < b[3] ? r : b), null);
  const y = new Date().getUTCFullYear();
  return {
    hi: avg(win.map((r) => r[2])), lo: avg(win.map((r) => r[3])), wetDays: win.filter((r) => r[4] >= 1).length / win.length,
    precip: avg(win.map((r) => r[4] || 0)),
    recHi: rh && { v: rh[2], y: rh[1] }, recLo: rl && { v: rl[3], y: rl[1] },
    lastYear: exact.find((r) => r[1] === y - 1) || null, years: new Set(win.map((r) => r[1])).size,
  };
}

/* -------------------------------------------------------------- elevation */
export function elevation(place) {
  return load("elev", place, 365 * 86400e3, async () => (await fetchJSON("https://api.open-meteo.com/v1/elevation?" + qs(ll(place)))).elevation[0]);
}

/* ---------------------------------------------------------- official alerts */
const inUS = (p) => (p.lat > 17 && p.lat < 72 && p.lon > -180 && p.lon < -64) || (p.lat > 13 && p.lat < 21 && p.lon > 144 && p.lon < 146);
export async function nwsAlerts(place, opts) {
  if (!inUS(place)) return { v: [] };
  return load("nws", place, 5 * 60e3, async () => {
    const j = await fetchJSON(`https://api.weather.gov/alerts/active?point=${(+place.lat).toFixed(4)},${(+place.lon).toFixed(4)}`, { headers: { Accept: "application/geo+json" }, timeout: 12000 });
    return (j.features || []).map((f) => f.properties).map((a) => ({
      id: "nws:" + a.id, official: true, source: "National Weather Service", title: a.event, level: /Extreme|Severe/.test(a.severity) ? "severe" : /Warning/.test(a.event) ? "warning" : "advisory",
      text: a.headline || "", detail: [a.description, a.instruction].filter(Boolean).join("\n\n"), start: Date.parse(a.onset || a.effective) / 1000, end: Date.parse(a.ends || a.expires) / 1000, area: a.areaDesc,
    }));
  }, opts);
}

/* ------------------------------------------------------------ geocoding */
export async function searchPlaces(q, signal) {
  const lang = (navigator.language || "en").split("-")[0];
  const j = await fetchJSON("https://geocoding-api.open-meteo.com/v1/search?" + qs({ name: q, count: 12, language: lang, format: "json" }), { signal, timeout: 10000 });
  return (j.results || []).map((r) => ({ id: "g" + r.id, name: r.name, admin: r.admin1 || "", country: r.country || "", cc: r.country_code || "", lat: r.latitude, lon: r.longitude, tz: r.timezone, elev: r.elevation, pop: r.population }));
}
export async function reverse(lat, lon) {
  try {
    const j = await fetchJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&accept-language=${encodeURIComponent(navigator.language || "en")}`, { timeout: 8000 });
    const a = j.address || {};
    return { name: a.city || a.town || a.village || a.hamlet || a.municipality || a.county || j.name || "", admin: a.state || a.region || "", country: a.country || "", cc: (a.country_code || "").toUpperCase() };
  } catch { return { name: "", admin: "", country: "" }; }
}

/* ---------------------------------------------------------------- radar */
export async function radarIndex() {
  const j = await fetchJSON("https://api.rainviewer.com/public/weather-maps.json", { timeout: 10000 });
  const frames = [...(j.radar?.past || []).map((f) => ({ ...f, kind: "past" })), ...(j.radar?.nowcast || []).map((f) => ({ ...f, kind: "nowcast" }))];
  return { host: j.host, frames };
}
