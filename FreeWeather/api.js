// FreeWeather network layer. Every source is free, keyless and CORS-enabled
// (checked with real requests):
//   Open-Meteo forecast / geocoding / air quality / marine / archive / elevation (CC BY 4.0)
//   MET Norway Locationforecast (forecast fallback, CC BY 4.0)
//   NWS api.weather.gov official alerts and the US forecast fallback (public domain)
//   RainViewer radar index + tiles
//   Nominatim reverse geocoding for "my location" names (OSM, ODbL)
// Responses are kept in IndexedDB so the last forecast works offline.
import { openDB } from "../core/core.js";
import { levelKeys } from "./mountain.js";
import { retryDelay, parseRetryAfter, retryable, makeCooldown } from "./net.js";
import { normLon, dayIndexAt } from "./tz.js";
import { providerOrder, runChain, fromMetNo, fromNws, inUS as coordsInUS } from "./providers.js";
import { latLon, cleanNwsAlerts, cleanSearchHit, cleanReverse, cleanRadarIndex, cleanStorm, RADAR_HOST, RADAR_PATH } from "./safe.js";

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
// Bump when the requested variables change: older records are still shown
// offline, but never count as fresh.
const CACHE_V = 5;
const key = (kind, p) => `${kind}:${(+p.lat).toFixed(3)},${normLon(+p.lon).toFixed(3)}`;

/* -------------------------------------------------------------- network */
// fetch + JSON with a timeout, exponential back-off with jitter on 429 / 5xx /
// network errors (honouring Retry-After), and a per-host cool-down after a
// 429 so a rate-limited service isn't hammered: callers fall back to the
// saved copy meanwhile. Counts requests for the perf numbers in Settings.
const cool = makeCooldown();
export const netStats = { requests: 0, retries: 0, rateLimited: 0, failed: 0 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function wxFetch(url, { timeout = 15000, retries = 2, headers, signal, as = "json" } = {}) {
  const hostname = new URL(url).hostname;
  for (let attempt = 0; ; attempt++) {
    const wait = cool.left(hostname);
    if (wait > 0) {
      // Rate-limited recently: don't queue for long, let the cache answer.
      if (wait > 4000 || attempt >= retries) throw Object.assign(new Error("Rate limited; try again in a moment"), { status: 429, cooldown: wait });
      await sleep(wait);
    }
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
    const onAbort = () => ctl.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    let status = 0, ra = null;
    try {
      netStats.requests++;
      const r = await fetch(url, { headers, signal: ctl.signal });
      status = r.status;
      if (r.ok) return as === "blob" ? await r.blob() : await r.json();
      ra = parseRetryAfter(r.headers.get("Retry-After"));
      if (status === 429) { netStats.rateLimited++; cool.hit(hostname, ra ?? 20000); }
      if (!retryable(status) || attempt >= retries) throw Object.assign(new Error("HTTP " + status), { status });
    } catch (e) {
      if (signal?.aborted) throw e;
      if (e.status && (!retryable(e.status) || attempt >= retries)) { netStats.failed++; throw e; }
      if (!e.status && attempt >= retries) { netStats.failed++; throw e; }
      if (!e.status && navigator.onLine === false) { netStats.failed++; throw e; }
    } finally { clearTimeout(t); signal?.removeEventListener("abort", onAbort); }
    netStats.retries++;
    await sleep(retryDelay(attempt, { retryAfter: status === 429 ? Math.min(ra ?? 3000, 8000) : null }));
  }
}

// Cached loader: fresh cache → cache; else network; network failure → stale
// cache (with the error, so screens can say how old it is). Offline or while
// a host is cooling down after a 429, the saved copy answers at once.
async function load(kind, place, ttl, fetcher, { force = false } = {}) {
  const k = key(kind, place);
  let hit = mem.get(k);
  if (!hit) { try { hit = await db.get("cache", k); if (hit) mem.set(k, hit); } catch {} }
  const fresh = hit && hit.ver === CACHE_V && Date.now() - hit.t < ttl;
  if (hit && !force && fresh) return { ...hit, cached: true };
  if (hit && navigator.onLine === false) return { ...hit, stale: true, offline: true, error: new Error("offline") };
  if (inflight.has(k)) return inflight.get(k);
  const p = (async () => {
    try {
      const v = await fetcher();
      const rec = { t: Date.now(), v, ver: CACHE_V };
      mem.set(k, rec);
      db.put("cache", k, rec).catch(() => {});
      return rec;
    } catch (e) {
      if (hit) return { ...hit, stale: true, offline: navigator.onLine === false, error: e };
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
// Forget every saved response (memory too, or it would keep answering).
export async function clearCache() {
  mem.clear(); gridMem.clear(); cool.clear();
  await db.clear("cache");
}

const qs = (o) => Object.entries(o).filter(([, v]) => v != null).map(([k, v]) => k + "=" + encodeURIComponent(Array.isArray(v) ? v.join(",") : v)).join("&");
// Coordinates go on the wire only when they are real numbers in range: a
// place restored from a backup with junk coordinates is refused, not sent.
const ll = (p) => {
  const c = p && latLon(p.lat, p.lon);
  if (!c) throw Object.assign(new Error("Bad coordinates"), { status: 400 });
  return { latitude: c.lat.toFixed(4), longitude: normLon(c.lon).toFixed(4) };
};
const okPlace = (p) => !!(p && latLon(p.lat, p.lon));

/* --------------------------------------------------------------- forecast */
const CURRENT = ["temperature_2m", "relative_humidity_2m", "apparent_temperature", "is_day", "precipitation", "rain", "showers", "snowfall", "weather_code",
  "cloud_cover", "pressure_msl", "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "visibility", "uv_index", "dew_point_2m"];
const HOURLY = ["temperature_2m", "relative_humidity_2m", "dew_point_2m", "apparent_temperature", "precipitation_probability", "precipitation", "rain", "snowfall",
  "snow_depth", "weather_code", "pressure_msl", "cloud_cover", "visibility", "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "uv_index", "is_day",
  "freezing_level_height", "cape"];
const DAILY = ["weather_code", "temperature_2m_max", "temperature_2m_min", "apparent_temperature_max", "apparent_temperature_min", "sunrise", "sunset",
  "daylight_duration", "sunshine_duration", "uv_index_max", "precipitation_sum", "rain_sum", "snowfall_sum", "precipitation_hours",
  "precipitation_probability_max", "wind_speed_10m_max", "wind_gusts_10m_max", "wind_direction_10m_dominant"];

// The forecast comes from the first provider that answers (providers.js):
// Open-Meteo, then MET Norway, then (US only) the National Weather Service, or
// the one picked in Settings first. Every answer is mapped into the Open-Meteo
// shape the screens use, with fc.source saying who it was.
export const providerPref = () => { try { const v = JSON.parse(localStorage.getItem("freeweather.provider")); return typeof v === "string" ? v : "auto"; } catch { return "auto"; } };
const omForecast = (place) => wxFetch("https://api.open-meteo.com/v1/forecast?" + qs({
  ...ll(place), current: CURRENT, hourly: HOURLY, daily: DAILY, minutely_15: ["precipitation", "weather_code"],
  forecast_days: 16, past_days: 1, timezone: "auto", timeformat: "unixtime", forecast_minutely_15: 12, past_minutely_15: 2,
}), { timeout: 12000, retries: 1 });
const metnoForecast = async (place) => {
  const c = ll(place);
  return fromMetNo(await wxFetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${c.latitude}&lon=${c.longitude}`, { timeout: 12000, retries: 1 }), place);
};
const nwsPoints = new Map();
const nwsForecast = async (place) => {
  const c = ll(place), headers = { Accept: "application/geo+json" }, k = c.latitude + "," + c.longitude;
  let pts = nwsPoints.get(k);
  if (!pts) { pts = await wxFetch(`https://api.weather.gov/points/${k}`, { headers, timeout: 10000, retries: 1 }); nwsPoints.set(k, pts); }
  const url = pts?.properties?.forecastHourly;
  // Only follow the link NWS itself sent, to its own host.
  if (typeof url !== "string" || !url.startsWith("https://api.weather.gov/gridpoints/")) throw new Error("NWS has no hourly forecast here");
  return fromNws(pts, await wxFetch(url, { headers, timeout: 12000, retries: 1 }), place);
};
export function forecast(place, opts) {
  return load("fc", place, 10 * 60e3, async () => {
    const order = providerOrder(providerPref(), okPlace(place) && coordsInUS(+place.lat, normLon(+place.lon)));
    const { fc } = await runChain(order, { openmeteo: () => omForecast(place), metno: () => metnoForecast(place), nws: () => nwsForecast(place) }, { timeoutMs: 40000 });
    return fc;
  }, opts);
}
// Light request for many places at once (compare / places list).
const BRIEF_CUR = ["temperature_2m", "weather_code", "is_day", "apparent_temperature", "relative_humidity_2m", "wind_speed_10m", "wind_direction_10m", "uv_index", "precipitation"];
const BRIEF_DAILY = ["weather_code", "temperature_2m_max", "temperature_2m_min", "precipitation_probability_max", "precipitation_sum", "sunrise", "sunset", "uv_index_max", "wind_speed_10m_max"];
const BRIEF_TTL = 15 * 60e3;
const briefQuery = (lat, lon) => "https://api.open-meteo.com/v1/forecast?" + qs({ latitude: lat, longitude: lon, current: BRIEF_CUR, daily: BRIEF_DAILY, forecast_days: 7, timezone: "auto", timeformat: "unixtime" });
// The brief view of a full forecast we already have (no request): today
// onwards, 7 days, the same fields.
export function briefFromFc(fc, now = Date.now() / 1000) {
  if (!fc?.daily?.time || !fc.current) return null;
  const { i: d0 } = dayIndexAt(fc.daily.time, now), daily = {};
  for (const k of ["time", ...BRIEF_DAILY]) daily[k] = (fc.daily[k] || []).slice(d0, d0 + 7);
  const current = {};
  for (const k of ["time", ...BRIEF_CUR]) current[k] = fc.current[k];
  return { latitude: fc.latitude, longitude: fc.longitude, timezone: fc.timezone, utc_offset_seconds: fc.utc_offset_seconds, current, daily };
}
const fresh = (r, ttl) => r && r.ver === CACHE_V && Date.now() - r.t < ttl;
export async function brief(place, opts) {
  const f = await peek("fc", place);
  if (fresh(f, BRIEF_TTL) && !opts?.force) { const v = briefFromFc(f.v); if (v) return { t: f.t, v, ver: CACHE_V, cached: true, derived: true }; }
  return load("brief", place, BRIEF_TTL, () => wxFetch(briefQuery(ll(place).latitude, ll(place).longitude)), opts);
}
// Many places in ONE request (Open-Meteo takes comma-separated coordinates):
// the places list and Compare used to send one request per place. Places
// whose full forecast or brief is still fresh don't go on the wire at all.
// → Map(place.id → { t, v, stale? }) (missing when nothing is known).
export async function briefMany(list, { force = false } = {}) {
  const out = new Map(), need = [];
  await Promise.all(list.filter(okPlace).map(async (p) => {
    const f = await peek("fc", p);
    if (!force && fresh(f, BRIEF_TTL)) { const v = briefFromFc(f.v); if (v) { out.set(p.id, { t: f.t, v }); return; } }
    const b = await peek("brief", p);
    if (!force && fresh(b, BRIEF_TTL)) { out.set(p.id, b); return; }
    need.push({ p, old: b || (f && { t: f.t, v: briefFromFc(f.v) }) });
  }));
  for (let i = 0; i < need.length; i += 50) { // stay well under the URL length limit
    const chunk = need.slice(i, i + 50);
    const key0 = "briefs:" + chunk.map((x) => key("", x.p)).join("|");
    try {
      let j = inflight.get(key0);
      if (!j) {
        j = wxFetch(briefQuery(chunk.map((x) => ll(x.p).latitude).join(","), chunk.map((x) => ll(x.p).longitude).join(",")), { timeout: 20000 });
        inflight.set(key0, j);
        j.finally(() => inflight.delete(key0)).catch(() => {});
      }
      const arr = [].concat(await j);
      chunk.forEach((x, k) => {
        if (!arr[k]) return;
        const rec = { t: Date.now(), v: arr[k], ver: CACHE_V };
        mem.set(key("brief", x.p), rec);
        db.put("cache", key("brief", x.p), rec).catch(() => {});
        out.set(x.p.id, rec);
      });
    } catch (e) {
      for (const x of chunk) if (x.old?.v) out.set(x.p.id, { ...x.old, stale: true, error: e });
    }
  }
  return out;
}

/* ------------------------------------------------------------ air quality */
export function air(place, opts) {
  return load("air", place, 30 * 60e3, () => wxFetch("https://air-quality-api.open-meteo.com/v1/air-quality?" + qs({
    ...ll(place),
    current: ["us_aqi", "european_aqi", "pm2_5", "pm10", "ozone", "nitrogen_dioxide", "sulphur_dioxide", "carbon_monoxide", "uv_index",
      "alder_pollen", "birch_pollen", "grass_pollen", "mugwort_pollen", "olive_pollen", "ragweed_pollen"],
    hourly: ["us_aqi", "european_aqi", "pm2_5", "pm10", "ozone", "nitrogen_dioxide", "alder_pollen", "birch_pollen", "grass_pollen", "mugwort_pollen", "olive_pollen", "ragweed_pollen"],
    forecast_days: 5, timezone: "auto", timeformat: "unixtime",
  })), opts);
}

/* ----------------------------------------------------------------- marine */
export function marine(place, opts) {
  return load("marine", place, 60 * 60e3, () => wxFetch("https://marine-api.open-meteo.com/v1/marine?" + qs({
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
    const j = await wxFetch("https://archive-api.open-meteo.com/v1/archive?" + qs({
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
  return load("elev", place, 365 * 86400e3, async () => (await wxFetch("https://api.open-meteo.com/v1/elevation?" + qs(ll(place)))).elevation[0]);
}

/* ---------------------------------------------------------- official alerts */
const inUS = (q) => { const p = { lat: +q.lat, lon: normLon(+q.lon) }; return (p.lat > 17 && p.lat < 72 && p.lon > -180 && p.lon < -64) || (p.lat > 13 && p.lat < 21 && p.lon > 144 && p.lon < 146); };
export async function nwsAlerts(place, opts) {
  if (!okPlace(place) || !inUS(place)) return { v: [] };
  return load("nws", place, 5 * 60e3, async () => {
    const c = ll(place);
    const j = await wxFetch(`https://api.weather.gov/alerts/active?point=${c.latitude},${c.longitude}`, { headers: { Accept: "application/geo+json" }, timeout: 12000 });
    return cleanNwsAlerts(j);
  }, opts);
}

/* ------------------------------------------------------------ geocoding */
export async function searchPlaces(q, signal) {
  const lang = (navigator.language || "en").split("-")[0];
  const j = await wxFetch("https://geocoding-api.open-meteo.com/v1/search?" + qs({ name: q, count: 12, language: lang, format: "json" }), { signal, timeout: 10000 });
  return (Array.isArray(j?.results) ? j.results.slice(0, 20) : []).map(cleanSearchHit).filter(Boolean);
}
export async function reverse(lat, lon) {
  try {
    const c = ll({ lat, lon });
    const j = await wxFetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&lat=${c.latitude}&lon=${c.longitude}&accept-language=${encodeURIComponent(navigator.language || "en")}`, { timeout: 8000 });
    return cleanReverse(j);
  } catch { return { name: "", admin: "", country: "", cc: "" }; }
}

/* ---------------------------------------------------------------- radar */
// The frame list changes every 10 minutes: one shared copy for 2 minutes
// (the radar screen and the rain nowcast both ask for it).
let radarMemo = null;
export async function radarIndex() {
  if (radarMemo && Date.now() - radarMemo.t < 120e3) return radarMemo.v;
  const p = (async () => {
    const j = await wxFetch("https://api.rainviewer.com/public/weather-maps.json", { timeout: 10000 });
    const v = cleanRadarIndex(j);
    if (!v.frames.length) throw Object.assign(new Error("No radar frames"), { status: 502 });
    return v;
  })();
  radarMemo = { t: Date.now(), v: p };
  p.catch(() => { radarMemo = null; });
  return p;
}
// One radar tile as RGBA pixels (decoded to dBZ in nowcast.js).
// The tile server sends CORS headers, so the pixels can be read.
export async function radarPixels(host, path, z, x, y) {
  // Only the radar tile server, a plain frame path and whole tile numbers.
  const n = 2 ** z;
  if (host !== RADAR_HOST || typeof path !== "string" || !RADAR_PATH.test(path) ||
    !Number.isInteger(z) || z < 0 || z > 12 || !Number.isInteger(x) || x < 0 || x >= n || !Number.isInteger(y) || y < 0 || y >= n) throw Object.assign(new Error("Bad radar tile"), { status: 400 });
  const blob = await wxFetch(`${host}${path}/256/${z}/${x}/${y}/2/0_0.png`, { timeout: 12000, retries: 1, as: "blob" });
  const bmp = await createImageBitmap(blob);
  const c = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(256, 256) : Object.assign(document.createElement("canvas"), { width: 256, height: 256 });
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  bmp.close?.();
  return ctx.getImageData(0, 0, 256, 256).data;
}
// Cached nowcast result for a place (5 min): see nowcast-ui.js.
export function radarNowcast(place, fn, opts) { return load("nowc", place, 5 * 60e3, fn, opts); }

/* ------------------------------------------------------------- gardening */
// Soil temperature / moisture and evapotranspiration (separate light request
// so the main forecast stays cheap on Open-Meteo's fair-use budget).
export function garden(place, opts) {
  return load("garden", place, 60 * 60e3, () => wxFetch("https://api.open-meteo.com/v1/forecast?" + qs({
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
  try { j = await wxFetch(url, { timeout: 25000 }); }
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
    const j = await wxFetch("https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json", { timeout: 15000 });
    // Newer feeds are arrays of objects; older ones a header row + arrays.
    const rows = Array.isArray(j[0]) ? j.slice(1).map((r) => ({ time_tag: r[0], kp: +r[1], observed: r[2] })) : j;
    return rows.map((r) => ({ t: Date.parse(r.time_tag + (/Z$/.test(r.time_tag) ? "" : "Z")) / 1000, kp: +r.kp, kind: r.observed })).filter((r) => isFinite(r.t) && isFinite(r.kp));
  }, opts);
}
// Aurora probability overhead and within sight (poleward band) for a place.
// The OVATION file is ~1 MB, so only the numbers for this place are kept.
export function auroraAt(place, opts) {
  return load("aurora", place, 30 * 60e3, async () => {
    const j = await wxFetch("https://services.swpc.noaa.gov/json/ovation_aurora_latest.json", { timeout: 25000 });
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
    const j = await wxFetch("https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=TC", { timeout: 20000, retries: 1 });
    return (Array.isArray(j?.features) ? j.features.slice(0, 200) : []).map(cleanStorm).filter(Boolean);
  }, opts);
}

/* ---------------------------------------------------- forecast confidence */
// The same forecast from several national models (models.js splits it).
const MODEL_IDS = ["ecmwf_ifs025", "gfs_seamless", "icon_seamless", "gem_seamless", "ukmo_seamless", "meteofrance_seamless", "jma_seamless"];
export function multiModel(place, opts) {
  return load("models", place, 60 * 60e3, () => wxFetch("https://api.open-meteo.com/v1/forecast?" + qs({
    ...ll(place), models: MODEL_IDS, daily: ["temperature_2m_max", "temperature_2m_min", "precipitation_sum", "wind_gusts_10m_max", "weather_code"],
    hourly: ["temperature_2m", "precipitation"], forecast_days: 16, timezone: "auto", timeformat: "unixtime",
  }), { timeout: 25000, retries: 1 }), opts);
}
// One ensemble (30–50 runs of one model). Only temperature and rain are kept.
export function ensemble(place, model = "ecmwf_ifs025", opts) {
  return load("ens:" + model, place, 2 * 3600e3, async () => {
    const j = await wxFetch("https://ensemble-api.open-meteo.com/v1/ensemble?" + qs({
      ...ll(place), models: model, hourly: ["temperature_2m", "precipitation"], forecast_days: 16, timezone: "auto", timeformat: "unixtime",
    }), { timeout: 30000, retries: 1 });
    const hourly = { time: j.hourly.time };
    for (const k in j.hourly) if (k !== "time") hourly[k] = j.hourly[k].map((x) => (x == null ? null : Math.round(x * 10) / 10));
    return { utc_offset_seconds: j.utc_offset_seconds, timezone: j.timezone, hourly };
  }, opts);
}
// The latest run next to the runs from 1–2 days earlier (forecast changes).
export function previousRuns(place, opts) {
  return load("prev", place, 60 * 60e3, () => wxFetch("https://previous-runs-api.open-meteo.com/v1/forecast?" + qs({
    ...ll(place), hourly: ["temperature_2m", "temperature_2m_previous_day1", "temperature_2m_previous_day2", "precipitation_probability", "precipitation_probability_previous_day1",
      "precipitation", "precipitation_previous_day1"], forecast_days: 5, timezone: "auto", timeformat: "unixtime",
  }), { timeout: 20000 }), opts);
}

// Daily ensemble (highs, lows, rain per member) for "how sure is this
// forecast?": ECMWF's 51-member ensemble, ~20 KB, cached 6 hours (it's
// updated twice a day). Falls back to NOAA's when ECMWF has no data.
export function ensembleDaily(place, opts) {
  return load("ensd", place, 6 * 3600e3, async () => {
    const q = (model) => "https://ensemble-api.open-meteo.com/v1/ensemble?" + qs({
      ...ll(place), models: model, daily: ["temperature_2m_max", "temperature_2m_min", "precipitation_sum"], forecast_days: 15, timezone: "auto", timeformat: "unixtime",
    });
    let j = await wxFetch(q("ecmwf_ifs025"), { timeout: 25000, retries: 1 });
    if (!j?.daily?.temperature_2m_max?.some((x) => x != null)) j = await wxFetch(q("gfs025"), { timeout: 25000, retries: 1 });
    const daily = {};
    for (const k in j.daily) daily[k] = k === "time" ? j.daily[k] : j.daily[k].map((x) => (x == null ? null : Math.round(x * 10) / 10));
    return { utc_offset_seconds: j.utc_offset_seconds, timezone: j.timezone, daily };
  }, opts);
}
// Forecast check: the last week hour by hour as forecast 1, 2 and 3 days
// ahead, next to the newest run's own value (~15 KB, cached 3 h)...
export function verifyRuns(place, opts) {
  const v = ["temperature_2m", "precipitation"].flatMap((k) => [k, k + "_previous_day1", k + "_previous_day2", k + "_previous_day3"]);
  return load("verify", place, 3 * 3600e3, () => wxFetch("https://previous-runs-api.open-meteo.com/v1/forecast?" + qs({
    ...ll(place), hourly: v, past_days: 8, forecast_days: 1, timezone: "auto", timeformat: "unixtime",
  }), { timeout: 20000 }), opts);
}
// ...and ERA5 reanalysis for the same days (independent of the forecast
// models; ready ~5 days late, so recent days are null). Cached 12 h.
export function recentArchive(place, opts) {
  return load("arch10", place, 12 * 3600e3, () => {
    const end = new Date(Date.now() - 86400e3), start = new Date(Date.now() - 9 * 86400e3);
    return wxFetch("https://archive-api.open-meteo.com/v1/archive?" + qs({
      ...ll(place), daily: ["temperature_2m_max", "temperature_2m_min", "precipitation_sum"], start_date: iso(start), end_date: iso(end), timezone: "auto", timeformat: "unixtime",
    }), { timeout: 20000, retries: 1 });
  }, opts);
}
// Season ahead: weekly (about 6 weeks) and monthly (about 6 months) anomalies
// from the seasonal API. Tiny response, cached a day.
export function seasonal(place, opts) {
  return load("seas", place, 24 * 3600e3, () => wxFetch("https://seasonal-api.open-meteo.com/v1/seasonal?" + qs({
    ...ll(place), weekly: ["temperature_2m_mean", "temperature_2m_anomaly", "precipitation_mean", "precipitation_anomaly"], monthly: ["temperature_2m_mean", "temperature_2m_anomaly", "precipitation_mean", "precipitation_anomaly"], timezone: "auto",
  }), { timeout: 20000 }), opts);
}

/* ---------------------------------------------------------- river flooding */
// GloFAS river discharge (Copernicus) for the nearest river cell: ten years
// of history (to know what's normal for the season) plus the ~3-month
// ensemble forecast with its 25th–75th percentile spread. ~100 KB.
export function flood(place, opts) {
  return load("flood", place, 6 * 3600e3, async () => {
    const now = Date.now();
    const j = await wxFetch("https://flood-api.open-meteo.com/v1/flood?" + qs({
      ...ll(place), daily: ["river_discharge", "river_discharge_p25", "river_discharge_p75"],
      start_date: iso(new Date(now - 3653 * 86400e3)), end_date: iso(new Date(now + 90 * 86400e3)), timeformat: "unixtime",
    }), { timeout: 30000 });
    return { lat: j.latitude, lon: j.longitude, daily: j.daily };
  }, opts);
}

/* ------------------------------------------------------------- trip planner */
// A 16-day daily forecast for a trip destination (lighter than the main one).
export function tripForecast(place, opts) {
  return load("trip", place, 3 * 3600e3, () => wxFetch("https://api.open-meteo.com/v1/forecast?" + qs({
    ...ll(place), daily: ["weather_code", "temperature_2m_max", "temperature_2m_min", "precipitation_sum", "precipitation_probability_max", "uv_index_max", "wind_gusts_10m_max", "snowfall_sum"],
    forecast_days: 16, timezone: "auto", timeformat: "unixtime",
  }), { timeout: 20000 }), opts);
}

/* ------------------------------------------------- mountain (pressure levels) */
// Temperature, height, humidity and wind on eight pressure levels (1000–300
// hPa) for the mountain forecast. 3 days, cached 2 h: it's a big response.
export function upper(place, opts) {
  return load("upper", place, 2 * 3600e3, () => wxFetch("https://api.open-meteo.com/v1/forecast?" + qs({
    ...ll(place), hourly: ["temperature_2m", "dew_point_2m", "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "freezing_level_height", ...levelKeys()],
    forecast_days: 3, timezone: "auto", timeformat: "unixtime",
  }), { timeout: 25000 }), opts);
}

/* ------------------------------------------------------- stargazing layers */
// Low / mid / high cloud layers and the jet-stream wind (seeing), 4 days.
export function skyLayers(place, opts) {
  return load("sky", place, 60 * 60e3, () => wxFetch("https://api.open-meteo.com/v1/forecast?" + qs({
    ...ll(place), hourly: ["cloud_cover", "cloud_cover_low", "cloud_cover_mid", "cloud_cover_high", "wind_speed_250hPa", "wind_speed_10m", "wind_gusts_10m", "relative_humidity_2m", "visibility", "precipitation"],
    forecast_days: 4, timezone: "auto", timeformat: "unixtime",
  }), { timeout: 20000 }), opts);
}

/* ------------------------------------------------------------ solar panels */
// Irradiance on the panel's plane (tilt from horizontal, Open-Meteo azimuth:
// 0 south, −90 east, 90 west) and air temperature for 16 days.
export function solarPlane(place, tilt, azimuth, opts) {
  const kind = `pv${Math.round(tilt)}_${Math.round(azimuth)}`;
  return load(kind, place, 60 * 60e3, () => wxFetch("https://api.open-meteo.com/v1/forecast?" + qs({
    ...ll(place), hourly: ["global_tilted_irradiance", "temperature_2m", "shortwave_radiation"], tilt: Math.round(tilt), azimuth: Math.round(azimuth),
    forecast_days: 16, timezone: "auto", timeformat: "unixtime",
  }), { timeout: 20000 }), opts);
}
