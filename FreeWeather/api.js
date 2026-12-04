// FreeWeather network layer. Every source is free, keyless and CORS-enabled
// (checked with real requests):
//   Open-Meteo forecast / geocoding / air quality / marine / archive / elevation (CC BY 4.0)
//   NWS api.weather.gov official alerts (US only, public domain)
//   RainViewer radar index + tiles
//   Nominatim reverse geocoding for "my location" names (OSM, ODbL)
// Responses are kept in IndexedDB so the last forecast works offline.
import { fetchJSON, openDB } from "../core/core.js";
import { levelKeys } from "./mountain.js";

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
    hourly: ["wave_height", "wave_direction", "wave_period", "swell_wave_height", "swell_wave_period", "swell_wave_direction", "wind_wave_height", "sea_surface_temperature", "sea_level_height_msl"],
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

/* ------------------------------------------------------------- gardening */
// Soil temperature / moisture and evapotranspiration (separate light request
// so the main forecast stays cheap on Open-Meteo's fair-use budget).
export function garden(place, opts) {
  return load("garden", place, 60 * 60e3, () => fetchJSON("https://api.open-meteo.com/v1/forecast?" + qs({
    ...ll(place), hourly: ["soil_temperature_6cm", "soil_moisture_3_to_9cm"], daily: ["et0_fao_evapotranspiration", "precipitation_sum"],
    forecast_days: 7, past_days: 7, timezone: "auto", timeformat: "unixtime",
  }), { timeout: 15000 }), opts);
}

/* ------------------------------------------------- gridded map sampling */
// Samples a regular lat/lon grid (≤ 64 points: Open-Meteo counts every point
// as one call, 600/min fair use) for the animated weather map. Cached per
// rounded box so panning back and forth doesn't refetch.
const gridMem = new Map();
export async function grid(box, kind = "wx") {
  const k = `grid:${kind}:${box.lat0.toFixed(1)},${box.lon0.toFixed(1)},${box.lat1.toFixed(1)},${box.lon1.toFixed(1)},${box.nx}x${box.ny}`;
  const hit = gridMem.get(k) || await db.get("cache", k).catch(() => null);
  if (hit && Date.now() - hit.t < 45 * 60e3) { gridMem.set(k, hit); return hit.v; }
  const lats = [], lons = [];
  for (let j = 0; j < box.ny; j++) for (let i = 0; i < box.nx; i++) {
    lats.push((box.lat0 + (box.lat1 - box.lat0) * (j / (box.ny - 1))).toFixed(2));
    const lo = box.lon0 + (box.lon1 - box.lon0) * (i / (box.nx - 1));
    lons.push((((lo + 540) % 360) - 180).toFixed(2)); // the view may run past ±180°
  }
  const base = { latitude: lats.join(","), longitude: lons.join(","), forecast_hours: 48, timeformat: "unixtime", timezone: "GMT" };
  const url = kind === "aq"
    ? "https://air-quality-api.open-meteo.com/v1/air-quality?" + qs({ ...base, hourly: ["us_aqi", "pm2_5"] })
    : "https://api.open-meteo.com/v1/forecast?" + qs({ ...base, hourly: ["temperature_2m", "wind_speed_10m", "wind_direction_10m", "precipitation", "cloud_cover", "uv_index"] });
  let j;
  try { j = await fetchJSON(url, { timeout: 25000 }); }
  catch (e) { if (hit) return hit.v; throw e; }
  const arr = Array.isArray(j) ? j : [j];
  const vars = Object.keys(arr[0].hourly).filter((x) => x !== "time");
  // { time:[...], v: { var: Float32Array(nt * n) } } with point index = j*nx+i.
  const time = arr[0].hourly.time, nt = time.length, n = arr.length, v = {};
  for (const name of vars) {
    const a = new Float32Array(nt * n).fill(NaN);
    arr.forEach((pt, p) => { const src = pt.hourly[name] || []; for (let t = 0; t < nt; t++) if (src[t] != null) a[t * n + p] = src[t]; });
    v[name] = a;
  }
  const out = { box, time, v };
  const rec = { t: Date.now(), v: out };
  gridMem.set(k, rec);
  db.put("cache", k, rec).catch(() => {});
  return out;
}

/* ---------------------------------------------------- space weather (NOAA) */
// NOAA SWPC: planetary Kp (3-day forecast) and the OVATION aurora nowcast.
// Both are public domain, keyless and CORS-enabled.
export function kpForecast(opts) {
  return load("kp", { lat: 0, lon: 0 }, 60 * 60e3, async () => {
    const j = await fetchJSON("https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json", { timeout: 15000 });
    // Newer feeds are arrays of objects; older ones a header row + arrays.
    const rows = Array.isArray(j[0]) ? j.slice(1).map((r) => ({ time_tag: r[0], kp: +r[1], observed: r[2] })) : j;
    return rows.map((r) => ({ t: Date.parse(r.time_tag + (/Z$/.test(r.time_tag) ? "" : "Z")) / 1000, kp: +r.kp, kind: r.observed })).filter((r) => isFinite(r.t) && isFinite(r.kp));
  }, opts);
}
// Aurora probability overhead and within sight (poleward band) for a place.
// The OVATION file is ~1 MB, so only the numbers for this place are kept.
export function auroraAt(place, opts) {
  return load("aurora", place, 30 * 60e3, async () => {
    const j = await fetchJSON("https://services.swpc.noaa.gov/json/ovation_aurora_latest.json", { timeout: 25000 });
    const lat = +place.lat, lon = ((+place.lon % 360) + 360) % 360;
    let here = 0, view = 0;
    const pole = lat >= 0 ? 1 : -1;
    for (const [x, y, p] of j.coordinates || []) {
      let dl = Math.abs(x - lon); if (dl > 180) dl = 360 - dl;
      if (dl > 12) continue;
      const dy = (y - lat) * pole;
      if (Math.abs(y - lat) <= 1.5 && dl <= 2) here = Math.max(here, p);
      if (dy >= -1 && dy <= 9 && dl <= 10) view = Math.max(view, p);
    }
    return { here, view, obs: j["Observation Time"], fc: j["Forecast Time"] };
  }, opts);
}

/* ------------------------------------------------------ tropical cyclones */
// GDACS (EU JRC / UN OCHA) tropical cyclone events; CORS-enabled. (The US NHC
// CurrentStorms.json has no CORS header, so a browser app can't read it.)
export function tropical(opts) {
  return load("tc", { lat: 0, lon: 0 }, 60 * 60e3, async () => {
    const j = await fetchJSON("https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=TC", { timeout: 20000, retries: 1 });
    return (j.features || []).map((f) => {
      const p = f.properties || {}, c = f.geometry?.coordinates || [];
      return { id: p.eventid + ":" + p.episodeid, name: p.eventname || p.name || "Storm", lat: +c[1], lon: +c[0], level: (p.alertlevel || "").toLowerCase(),
        text: p.description || p.htmldescription || "", sev: p.severitydata?.severitytext || "", from: Date.parse(p.fromdate) / 1000, to: Date.parse(p.todate) / 1000,
        current: p.iscurrent === true || p.iscurrent === "true" || Date.parse(p.todate) > Date.now() - 36 * 3600e3, countries: (p.affectedcountries || []).map((x) => x.countryname).filter(Boolean),
        link: p.url?.report || "" };
    }).filter((x) => isFinite(x.lat) && isFinite(x.lon));
  }, opts);
}

/* ---------------------------------------------------- forecast confidence */
// The same forecast from several national models (models.js splits it).
const MODEL_IDS = ["ecmwf_ifs025", "gfs_seamless", "icon_seamless", "gem_seamless", "ukmo_seamless", "meteofrance_seamless", "jma_seamless"];
export function multiModel(place, opts) {
  return load("models", place, 60 * 60e3, () => fetchJSON("https://api.open-meteo.com/v1/forecast?" + qs({
    ...ll(place), models: MODEL_IDS, daily: ["temperature_2m_max", "temperature_2m_min", "precipitation_sum", "wind_gusts_10m_max", "weather_code"],
    hourly: ["temperature_2m", "precipitation"], forecast_days: 16, timezone: "auto", timeformat: "unixtime",
  }), { timeout: 25000, retries: 1 }), opts);
}
// One ensemble (30–50 runs of one model). Only temperature and rain are kept.
export function ensemble(place, model = "ecmwf_ifs025", opts) {
  return load("ens:" + model, place, 2 * 3600e3, async () => {
    const j = await fetchJSON("https://ensemble-api.open-meteo.com/v1/ensemble?" + qs({
      ...ll(place), models: model, hourly: ["temperature_2m", "precipitation"], forecast_days: 16, timezone: "auto", timeformat: "unixtime",
    }), { timeout: 30000, retries: 1 });
    const hourly = { time: j.hourly.time };
    for (const k in j.hourly) if (k !== "time") hourly[k] = j.hourly[k].map((x) => (x == null ? null : Math.round(x * 10) / 10));
    return { utc_offset_seconds: j.utc_offset_seconds, timezone: j.timezone, hourly };
  }, opts);
}
// The latest run next to the runs from 1–2 days earlier (forecast changes).
export function previousRuns(place, opts) {
  return load("prev", place, 60 * 60e3, () => fetchJSON("https://previous-runs-api.open-meteo.com/v1/forecast?" + qs({
    ...ll(place), hourly: ["temperature_2m", "temperature_2m_previous_day1", "temperature_2m_previous_day2", "precipitation_probability", "precipitation_probability_previous_day1",
      "precipitation", "precipitation_previous_day1"], forecast_days: 5, timezone: "auto", timeformat: "unixtime",
  }), { timeout: 20000 }), opts);
}

/* ---------------------------------------------------------- river flooding */
// GloFAS river discharge (Copernicus) for the nearest river cell: ten years
// of history (to know what's normal for the season) plus the ~3-month
// ensemble forecast with its 25th–75th percentile spread. ~100 KB.
export function flood(place, opts) {
  return load("flood", place, 6 * 3600e3, async () => {
    const now = Date.now();
    const j = await fetchJSON("https://flood-api.open-meteo.com/v1/flood?" + qs({
      ...ll(place), daily: ["river_discharge", "river_discharge_p25", "river_discharge_p75"],
      start_date: iso(new Date(now - 3653 * 86400e3)), end_date: iso(new Date(now + 90 * 86400e3)), timeformat: "unixtime",
    }), { timeout: 30000 });
    return { lat: j.latitude, lon: j.longitude, daily: j.daily };
  }, opts);
}

/* ------------------------------------------------------------- trip planner */
// A 16-day daily forecast for a trip destination (lighter than the main one).
export function tripForecast(place, opts) {
  return load("trip", place, 3 * 3600e3, () => fetchJSON("https://api.open-meteo.com/v1/forecast?" + qs({
    ...ll(place), daily: ["weather_code", "temperature_2m_max", "temperature_2m_min", "precipitation_sum", "precipitation_probability_max", "uv_index_max", "wind_gusts_10m_max", "snowfall_sum"],
    forecast_days: 16, timezone: "auto", timeformat: "unixtime",
  }), { timeout: 20000 }), opts);
}

/* ------------------------------------------------- mountain (pressure levels) */
// Temperature, height, humidity and wind on eight pressure levels (1000–300
// hPa) for the mountain forecast. 3 days, cached 2 h: it's a big response.
export function upper(place, opts) {
  return load("upper", place, 2 * 3600e3, () => fetchJSON("https://api.open-meteo.com/v1/forecast?" + qs({
    ...ll(place), hourly: ["temperature_2m", "dew_point_2m", "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "freezing_level_height", ...levelKeys()],
    forecast_days: 3, timezone: "auto", timeformat: "unixtime",
  }), { timeout: 25000 }), opts);
}

/* ------------------------------------------------------- stargazing layers */
// Low / mid / high cloud layers and the jet-stream wind (seeing), 4 days.
export function skyLayers(place, opts) {
  return load("sky", place, 60 * 60e3, () => fetchJSON("https://api.open-meteo.com/v1/forecast?" + qs({
    ...ll(place), hourly: ["cloud_cover", "cloud_cover_low", "cloud_cover_mid", "cloud_cover_high", "wind_speed_250hPa", "wind_speed_10m", "wind_gusts_10m", "relative_humidity_2m", "visibility", "precipitation"],
    forecast_days: 4, timezone: "auto", timeformat: "unixtime",
  }), { timeout: 20000 }), opts);
}

/* ------------------------------------------------------------ solar panels */
// Irradiance on the panel's plane (tilt from horizontal, Open-Meteo azimuth:
// 0 south, −90 east, 90 west) and air temperature for 16 days.
export function solarPlane(place, tilt, azimuth, opts) {
  const kind = `pv${Math.round(tilt)}_${Math.round(azimuth)}`;
  return load(kind, place, 60 * 60e3, () => fetchJSON("https://api.open-meteo.com/v1/forecast?" + qs({
    ...ll(place), hourly: ["global_tilted_irradiance", "temperature_2m", "shortwave_radiation"], tilt: Math.round(tilt), azimuth: Math.round(azimuth),
    forecast_days: 16, timezone: "auto", timeformat: "unixtime",
  }), { timeout: 20000 }), opts);
}
