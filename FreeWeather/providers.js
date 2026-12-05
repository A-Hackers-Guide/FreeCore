// Forecast providers beyond Open-Meteo, mapped into the app's one internal
// forecast shape (the Open-Meteo response with timeformat=unixtime, metric,
// wind in km/h), plus the fallback chain that tries them in order.
// Pure module: no DOM, no network (fetchers are passed in), so it runs in node
// tests (tests/providers.test.mjs).
//
//   openmeteo  api.open-meteo.com            worldwide, CC BY 4.0
//   metno      api.met.no Locationforecast   worldwide, CC BY 4.0 (CORS: yes)
//   nws        api.weather.gov               US only, public domain
//
// MET Norway has no rain chance and NWS has no rain amounts / pressure /
// cloud cover; those are estimated and listed in `fc.estimated` so the label
// can say so. Anything a source doesn't give stays null (the screens already
// cope with that, as Open-Meteo itself sometimes sends null).
import { offsetFn, localDayNum, localMidnight } from "./tz.js";

export const PROVIDERS = {
  openmeteo: { id: "openmeteo", label: "Open-Meteo", pick: "Open-Meteo" },
  metno: { id: "metno", label: "MET Norway", pick: "MET Norway" },
  nws: { id: "nws", label: "US National Weather Service", short: "NWS", pick: "US National Weather Service (US only)" },
};
export const ORDER = ["openmeteo", "metno", "nws"];
export const providerName = (id) => (PROVIDERS[id] || PROVIDERS.openmeteo).short || (PROVIDERS[id] || PROVIDERS.openmeteo).label;
// "Source: MET Norway" (+ what was estimated). Older saved forecasts have no source: Open-Meteo.
export function sourceLabel(fc) {
  const p = PROVIDERS[fc?.source] || PROVIDERS.openmeteo;
  return "Source: " + p.label + (fc?.estimated?.length ? " (some values estimated)" : "");
}

// Rough "is this a US place" box (the same one the NWS alerts use).
export const inUS = (lat, lon) => (lat > 17 && lat < 72 && lon > -180 && lon < -64) || (lat > 13 && lat < 21 && lon > 144 && lon < 146);

// Which providers to try, in order. `pref`: "auto" or a provider id; the
// preferred one goes first and the rest follow as fallbacks. NWS only for US places.
export function providerOrder(pref, us) {
  const base = ORDER.filter((id) => id !== "nws" || us);
  if (pref && pref !== "auto" && base.includes(pref)) return [pref, ...base.filter((id) => id !== pref)];
  return base;
}
const withTimeout = (p, ms, id) => new Promise((res, rej) => {
  const t = setTimeout(() => rej(Object.assign(new Error(`${id} timed out`), { status: 408 })), ms);
  p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); });
});
// Runs fetchers[id]() for each id until one answers. Each attempt has its own
// timeout. → { fc, source, tried: [{ id, error }] } (tried = the ones that failed first).
export async function runChain(order, fetchers, { timeoutMs = 25000 } = {}) {
  const tried = [];
  let last = null;
  for (const id of order) {
    try {
      const fc = await withTimeout(Promise.resolve().then(() => fetchers[id]()), timeoutMs, id);
      if (!fc || typeof fc !== "object") throw new Error(id + " sent nothing usable");
      fc.source = id;
      if (tried.length) fc.fellBackFrom = tried.map((t) => t.id);
      return { fc, source: id, tried };
    } catch (e) { last = e; tried.push({ id, error: e?.message || String(e) }); }
  }
  throw Object.assign(last || new Error("No weather source available"), { tried });
}

/* ------------------------------------------------------------ shared maths */
const r1 = (v) => (v == null || !isFinite(v) ? null : Math.round(v * 10) / 10);
const D2R = Math.PI / 180;
export function dewPoint(t, rh) {
  if (t == null || rh == null || rh <= 0) return null;
  const a = 17.62, b = 243.12, g = Math.log(rh / 100) + (a * t) / (b + t);
  return (b * g) / (a - g);
}
// Steadman apparent temperature (the formula Open-Meteo documents), wind in km/h.
export function apparent(t, rh, wsKmh) {
  if (t == null) return null;
  const ws = (wsKmh ?? 0) / 3.6, e = ((rh ?? 50) / 100) * 6.105 * Math.exp((17.27 * t) / (237.7 + t));
  return t + 0.33 * e - 0.7 * ws - 4;
}
// Sunrise / sunset (unix) for the local day starting at `dayStart`, from the NOAA
// approximation (good to a few minutes). { rise, set, daylight } with rise/set
// null in polar day (daylight 86400) or night (0).
export function sunTimes(lat, lon, dayStart, off = 0) {
  const noon = dayStart + 12 * 3600;
  const n = Math.round(noon / 86400 + 2440587.5 - 2451545.0);
  const js = n - lon / 360;
  const M = (357.5291 + 0.98560028 * js) % 360;
  const C = 1.9148 * Math.sin(M * D2R) + 0.02 * Math.sin(2 * M * D2R) + 0.0003 * Math.sin(3 * M * D2R);
  const lam = (M + C + 180 + 102.9372) % 360;
  const jt = 2451545.0 + js + 0.0053 * Math.sin(M * D2R) - 0.0069 * Math.sin(2 * lam * D2R);
  const sd = Math.sin(lam * D2R) * Math.sin(23.4397 * D2R), cd = Math.cos(Math.asin(sd));
  const co = (Math.sin(-0.833 * D2R) - Math.sin(lat * D2R) * sd) / (Math.cos(lat * D2R) * cd);
  if (co > 1) return { rise: null, set: null, daylight: 0 };
  if (co < -1) return { rise: null, set: null, daylight: 86400 };
  const w = Math.acos(co) / D2R;
  let rise = (jt - w / 360 - 2440587.5) * 86400, set = (jt + w / 360 - 2440587.5) * 86400;
  while (rise < dayStart) { rise += 86400; set += 86400; }
  while (rise >= dayStart + 86400) { rise -= 86400; set -= 86400; }
  return { rise: Math.round(rise), set: Math.round(set), daylight: Math.round(set - rise) };
}

// Sun height above the horizon (degrees) at unix time t; low-precision (about 0.1 degree), plenty for a UV estimate.
export function sunElevation(lat, lon, t) {
  const n = t / 86400 + 2440587.5 - 2451545.0, wrap = (x, m) => ((x % m) + m) % m;
  const L = wrap(280.46 + 0.9856474 * n, 360), g = wrap(357.528 + 0.9856003 * n, 360) * D2R;
  const lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D2R, eps = (23.439 - 4e-7 * n) * D2R;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lam)), ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) / D2R;
  const ha = (wrap(18.697374558 + 24.06570982441908 * n, 24) * 15 + lon - ra) * D2R, la = lat * D2R;
  return Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha)) / D2R;
}
// UV index from the sun's height and the cloud cover, for sources that give none:
// the clear-sky rule of thumb 12.5 * sin(h)^2.4, reduced by cloud (1 - 0.75 * cover^3.4).
export function uvEstimate(lat, lon, t, cloudPct) {
  const h = sunElevation(lat, lon, t);
  if (!(h > 0)) return 0;
  const c = Math.min(1, Math.max(0, (cloudPct ?? 50) / 100));
  return Math.round(12.5 * Math.sin(h * D2R) ** 2.4 * (1 - 0.75 * c ** 3.4) * 10) / 10;
}

// WMO weather codes that mean precipitation, and a typical water amount per hour (mm)
// used only where a source gives no amounts (NWS hourly).
const WET = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]);
const SNOWY = new Set([71, 73, 75, 77, 85, 86]);
const AMOUNT = { 51: 0.2, 53: 0.4, 55: 0.8, 56: 0.3, 57: 0.6, 61: 0.5, 63: 1.5, 65: 4, 66: 0.5, 67: 1.2, 71: 0.4, 73: 0.8, 75: 1.5, 77: 0.3, 80: 1, 81: 2.5, 82: 6, 85: 0.6, 86: 1.2, 95: 3, 96: 5, 99: 6 };
const CLOUD = { 0: 5, 1: 20, 2: 50, 3: 90, 45: 100, 48: 100 };
const SEVERITY = (c) => (c >= 95 ? 5 : c >= 71 && c <= 86 ? 4 : c >= 61 ? 3 : c >= 51 ? 2 : c >= 45 ? 1 : 0);

// Most telling code of a day: thunder, else the commonest wet code (at least 2 hours), else the commonest dry one.
function dayCode(codes) {
  const c = codes.filter((x) => x != null);
  if (!c.length) return null;
  const count = (a) => a.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map());
  if (c.some((x) => x >= 95)) return Math.max(...c.filter((x) => x >= 95));
  const wet = c.filter((x) => WET.has(x));
  if (wet.length >= 2) return [...count(wet)].sort((a, b) => b[1] - a[1] || SEVERITY(b[0]) - SEVERITY(a[0]))[0][0];
  return [...count(c.filter((x) => !WET.has(x)))].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? c[0];
}

/* ------------------------------------------------------------ the builder */
// rows: hourly rows { t, temp, rh, dew, press, cloud, ws, wd, gust, precip, pop, code, uv, isDay? }
// (ws and gust in km/h, precip in mm). → the internal forecast.
function build({ rows, place, lat, lon, elevation, tz, source, estimated, now }) {
  const lonF = Number.isFinite(+lon) ? +lon : 0;
  const fb = Math.round(lonF / 15) * 3600; // no zone known: the sun's own time
  const o = offsetFn({ timezone: tz || "", utc_offset_seconds: fb });
  const off0 = o(rows[0].t);
  // Days.
  const days = [];
  const byDay = new Map();
  for (const r of rows) {
    const d = localDayNum(r.t, o);
    if (!byDay.has(d)) { const start = localMidnight(r.t, o); byDay.set(d, { start, rows: [], ...sunTimes(lat, lonF, start, o(start)) }); days.push(d); }
    byDay.get(d).rows.push(r);
  }
  let uvGuessed = false;
  const H = { time: [] };
  const hk = ["temperature_2m", "relative_humidity_2m", "dew_point_2m", "apparent_temperature", "precipitation_probability", "precipitation", "rain", "snowfall", "snow_depth",
    "weather_code", "pressure_msl", "cloud_cover", "visibility", "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "uv_index", "is_day", "freezing_level_height", "cape"];
  hk.forEach((k) => (H[k] = []));
  for (const r of rows) {
    const day = byDay.get(localDayNum(r.t, o));
    const isDay = r.isDay != null ? (r.isDay ? 1 : 0)
      : day.rise == null ? (day.daylight ? 1 : 0) : r.t >= day.rise && r.t < day.set ? 1 : 0;
    const snow = SNOWY.has(r.code) ? r.precip ?? 0 : 0;
    H.time.push(r.t);
    H.temperature_2m.push(r1(r.temp)); H.relative_humidity_2m.push(r.rh == null ? null : Math.round(r.rh));
    H.dew_point_2m.push(r1(r.dew ?? dewPoint(r.temp, r.rh))); H.apparent_temperature.push(r1(apparent(r.temp, r.rh, r.ws)));
    H.precipitation_probability.push(r.pop == null ? null : Math.round(r.pop));
    H.precipitation.push(r1(r.precip)); H.rain.push(r1((r.precip ?? 0) - snow)); H.snowfall.push(r1(snow));
    H.snow_depth.push(null); H.weather_code.push(r.code ?? null); H.pressure_msl.push(r1(r.press));
    H.cloud_cover.push(r.cloud == null ? null : Math.round(r.cloud)); H.visibility.push(null);
    H.wind_speed_10m.push(r1(r.ws)); H.wind_direction_10m.push(r.wd == null ? null : Math.round(r.wd)); H.wind_gusts_10m.push(r1(r.gust));
    if (r.uv == null) { r.uv = uvEstimate(lat, lonF, r.t, r.cloud); uvGuessed = true; }
    H.uv_index.push(r1(r.uv)); H.is_day.push(isDay); H.freezing_level_height.push(null); H.cape.push(null);
  }
  const dk = ["weather_code", "temperature_2m_max", "temperature_2m_min", "apparent_temperature_max", "apparent_temperature_min", "sunrise", "sunset", "daylight_duration",
    "sunshine_duration", "uv_index_max", "precipitation_sum", "rain_sum", "snowfall_sum", "precipitation_hours", "precipitation_probability_max", "wind_speed_10m_max",
    "wind_gusts_10m_max", "wind_direction_10m_dominant"];
  const D = { time: [] };
  dk.forEach((k) => (D[k] = []));
  const nums = (a) => a.filter((x) => x != null && isFinite(x));
  const max = (a) => { const n = nums(a); return n.length ? Math.max(...n) : null; };
  const min = (a) => { const n = nums(a); return n.length ? Math.min(...n) : null; };
  const sum = (a) => { const n = nums(a); return n.length ? n.reduce((s, x) => s + x, 0) : null; };
  for (const d of days) {
    const g = byDay.get(d), R = g.rows;
    const day = R.filter((r) => { const h = ((r.t - g.start) / 3600) | 0; return h >= 6 && h <= 21; });
    const pr = R.map((r) => r.precip);
    D.time.push(g.start);
    D.weather_code.push(dayCode((day.length ? day : R).map((r) => r.code)));
    D.temperature_2m_max.push(r1(max(R.map((r) => r.temp)))); D.temperature_2m_min.push(r1(min(R.map((r) => r.temp))));
    const ap = R.map((r) => apparent(r.temp, r.rh, r.ws));
    D.apparent_temperature_max.push(r1(max(ap))); D.apparent_temperature_min.push(r1(min(ap)));
    D.sunrise.push(g.rise); D.sunset.push(g.set); D.daylight_duration.push(g.daylight); D.sunshine_duration.push(null);
    D.uv_index_max.push(r1(max(R.map((r) => r.uv))));
    const ps = sum(pr), sn = sum(R.map((r) => (SNOWY.has(r.code) ? r.precip ?? 0 : 0)));
    D.precipitation_sum.push(r1(ps)); D.rain_sum.push(r1(ps == null ? null : ps - sn)); D.snowfall_sum.push(r1(sn));
    D.precipitation_hours.push(nums(pr).length ? nums(pr).filter((x) => x >= 0.1).length : null);
    D.precipitation_probability_max.push(max(R.map((r) => r.pop)));
    D.wind_speed_10m_max.push(r1(max(R.map((r) => r.ws)))); D.wind_gusts_10m_max.push(r1(max(R.map((r) => r.gust))));
    // Dominant direction: the vector mean of the day's winds.
    const w = R.filter((r) => r.wd != null && r.ws != null);
    const sx = w.reduce((s, r) => s + r.ws * Math.sin(r.wd * D2R), 0), sy = w.reduce((s, r) => s + r.ws * Math.cos(r.wd * D2R), 0);
    D.wind_direction_10m_dominant.push(w.length ? Math.round((Math.atan2(sx, sy) / D2R + 360) % 360) : null);
  }
  // Now: the last hour that has started (or the first if the data begins later).
  let i = H.time.findIndex((t) => t > now) - 1;
  if (i < 0) i = now < H.time[0] ? 0 : H.time.length - 1;
  const cur = { time: H.time[i], interval: 3600 };
  for (const k of ["temperature_2m", "relative_humidity_2m", "apparent_temperature", "is_day", "precipitation", "rain", "snowfall", "weather_code", "cloud_cover", "pressure_msl",
    "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "visibility", "uv_index", "dew_point_2m"]) cur[k] = H[k][i];
  cur.showers = 0;
  return {
    latitude: lat, longitude: lonF, elevation: elevation ?? null, generationtime_ms: 0, utc_offset_seconds: off0, timezone: tz || "", timezone_abbreviation: "",
    current: cur, hourly: H, daily: D, source, estimated: [...(estimated || []), ...(uvGuessed ? ["uv_index"] : [])],
  };
}
const num = (v) => (typeof v === "number" && isFinite(v) ? v : null);
const lerp = (a, b, f) => (a == null || b == null ? a ?? b ?? null : a + (b - a) * f);

/* --------------------------------------------------------------- MET Norway */
// symbol_code ("lightrainshowersandthunder_day") → WMO weather code.
export function metSymbolToWmo(sym) {
  if (typeof sym !== "string") return null;
  const s = sym.replace(/_(day|night|polartwilight)$/, "").replace(/^lightssnow/, "lightsnow"); // MET spells it "lightssnowshowers"
  const thunder = /andthunder$/.test(s), b = s.replace(/andthunder$/, "");
  const heavy = /^heavy/.test(b), light = /^light/.test(b);
  const core = b.replace(/^(heavy|light)/, "");
  let c;
  if (core === "clearsky") c = 0; else if (core === "fair") c = 1; else if (core === "partlycloudy") c = 2; else if (core === "cloudy") c = 3; else if (core === "fog") c = 45;
  else if (core === "rain") c = heavy ? 65 : light ? 61 : 63;
  else if (core === "rainshowers") c = heavy ? 82 : light ? 80 : 81;
  else if (core === "sleet") c = heavy ? 67 : light ? 66 : 67;
  else if (core === "sleetshowers") c = heavy ? 67 : light ? 66 : 67;
  else if (core === "snow") c = heavy ? 75 : light ? 71 : 73;
  else if (core === "snowshowers") c = heavy ? 86 : 85;
  else return null;
  if (thunder) return heavy ? 96 : 95;
  return c;
}
// MET Norway Locationforecast 2.0 "compact" → internal forecast. Steps are 1 h for
// ~2.5 days, then 3 h, then 6 h: resampled to hourly (values interpolated, rain
// spread over the step).
export function fromMetNo(j, place = {}, { now = Date.now() / 1000 } = {}) {
  const ts = j?.properties?.timeseries;
  if (!Array.isArray(ts) || ts.length < 2) throw new Error("MET Norway sent no forecast");
  const E = ts.map((e) => {
    const d = e?.data || {}, i = d.instant?.details || {};
    const sym = (x) => d[x]?.summary?.symbol_code, amt = (x) => num(d[x]?.details?.precipitation_amount);
    return { t: Date.parse(e?.time) / 1000, i, n1: sym("next_1_hours"), a1: amt("next_1_hours"), n6: sym("next_6_hours"), a6: amt("next_6_hours"), n12: sym("next_12_hours") };
  }).filter((e) => isFinite(e.t)).sort((a, b) => a.t - b.t);
  if (E.length < 2) throw new Error("MET Norway sent no forecast");
  const rows = [];
  const mk = (e, nx, f) => {
    const L = (k) => lerp(num(e.i[k]), nx ? num(nx.i[k]) : null, f);
    const ws = L("wind_speed");
    return { temp: L("air_temperature"), rh: L("relative_humidity"), press: L("air_pressure_at_sea_level"), cloud: L("cloud_area_fraction"),
      ws: ws == null ? null : ws * 3.6, wd: num(e.i.wind_from_direction), gust: null, uv: null };
  };
  for (let k = 0; k < E.length; k++) {
    const e = E[k], nx = E[k + 1];
    const g = nx ? Math.round((nx.t - e.t) / 3600) : 1;
    if (g < 1) continue;
    for (let s = 0; s < g; s++) {
      const r = mk(e, nx, s / g);
      r.t = e.t + s * 3600;
      r.precip = g === 1 && e.a1 != null ? e.a1 : e.a6 != null ? e.a6 / 6 : e.a1;
      r.code = metSymbolToWmo(g === 1 ? e.n1 || e.n6 || e.n12 : e.n6 || e.n12 || e.n1);
      rows.push(r);
    }
  }
  // MET has no rain probability: a rough one from the forecast amount.
  const estimated = ["precipitation_probability", "wind_gusts_10m"];
  for (let k = 0; k < rows.length; k++) {
    const p = rows[k].precip;
    rows[k].pop = p == null ? null : p >= 1 ? 90 : p >= 0.3 ? 75 : p >= 0.1 ? 55 : (rows[k].code != null && WET.has(rows[k].code)) ? 40 : 5;
    rows[k].gust = rows[k].ws == null ? null : rows[k].ws * 1.5; // a typical gust factor
  }
  const [lon, lat, elev] = j.geometry?.coordinates || [];
  return build({ rows, place, lat: num(lat) ?? +place.lat, lon: num(lon) ?? +place.lon, elevation: num(elev), tz: place.tz || "", source: "metno", estimated, now });
}

/* ------------------------------------------------------------------ NWS */
const COMPASS = { N: 0, NNE: 22.5, NE: 45, ENE: 67.5, E: 90, ESE: 112.5, SE: 135, SSE: 157.5, S: 180, SSW: 202.5, SW: 225, WSW: 247.5, W: 270, WNW: 292.5, NW: 315, NNW: 337.5 };
// "Showers And Thunderstorms Likely" → WMO weather code.
export function nwsTextToWmo(t) {
  const s = String(t || "").toLowerCase();
  if (!s) return null;
  if (/thunder/.test(s)) return /severe|heavy/.test(s) ? 96 : 95;
  if (/freezing (rain|drizzle)/.test(s)) return 66;
  if (/sleet|wintry mix|rain and snow|snow and rain|ice pellets/.test(s)) return 67;
  if (/blizzard|heavy snow/.test(s)) return 75;
  if (/snow showers/.test(s)) return 85;
  if (/snow|flurries/.test(s)) return /light|flurries|slight/.test(s) ? 71 : 73;
  if (/heavy rain/.test(s)) return 65;
  if (/showers/.test(s)) return /light|slight/.test(s) ? 80 : 81;
  if (/drizzle/.test(s)) return 51;
  if (/rain/.test(s)) return /light|slight/.test(s) ? 61 : 63;
  if (/fog|mist|haze|smoke/.test(s)) return 45;
  if (/mostly clear|mostly sunny|few clouds/.test(s)) return 1;
  if (/partly (sunny|cloudy)/.test(s)) return 2;
  if (/mostly cloudy|cloudy|overcast/.test(s)) return 3;
  if (/clear|sunny|fair/.test(s)) return 0;
  return null;
}
const parseMph = (s) => { const m = String(s || "").match(/\d+(\.\d+)?/g); return m ? Math.max(...m.map(Number)) * 1.609344 : null; };
// NWS gridpoint hourly forecast (+ the /points answer, for the time zone and
// elevation) → internal forecast. NWS hourly gives temperature, dew point,
// humidity, rain chance, wind and a text; amounts and cloud cover are estimated.
export function fromNws(points, hourly, place = {}, { now = Date.now() / 1000 } = {}) {
  const P = hourly?.properties?.periods;
  if (!Array.isArray(P) || !P.length) throw new Error("NWS sent no forecast");
  const rows = P.map((p) => {
    const t = Date.parse(p?.startTime) / 1000;
    if (!isFinite(t)) return null;
    const tc = num(p.temperature) == null ? null : p.temperatureUnit === "C" ? p.temperature : ((p.temperature - 32) * 5) / 9;
    const code = nwsTextToWmo(p.shortForecast), pop = num(p.probabilityOfPrecipitation?.value);
    const wet = code != null && WET.has(code);
    return { t, temp: tc, rh: num(p.relativeHumidity?.value), dew: num(p.dewpoint?.value), press: null, cloud: code == null ? null : (CLOUD[code] ?? 100),
      ws: parseMph(p.windSpeed), wd: p.windDirection in COMPASS ? COMPASS[p.windDirection] : null, gust: null, pop,
      precip: wet ? Math.round((AMOUNT[code] ?? 0.5) * Math.min(1, (pop ?? 50) / 60) * 10) / 10 : 0, code, uv: null, isDay: typeof p.isDaytime === "boolean" ? p.isDaytime : null };
  }).filter(Boolean).sort((a, b) => a.t - b.t);
  if (!rows.length) throw new Error("NWS sent no forecast");
  for (const r of rows) r.gust = r.ws == null ? null : r.ws * 1.5;
  const tz = typeof points?.properties?.timeZone === "string" ? points.properties.timeZone : place.tz || "";
  const c = points?.geometry?.coordinates || [];
  return build({ rows, place, lat: num(c[1]) ?? +place.lat, lon: num(c[0]) ?? +place.lon, elevation: num(hourly.properties.elevation?.value), tz, source: "nws",
    estimated: ["precipitation", "cloud_cover", "wind_gusts_10m"], now });
}
