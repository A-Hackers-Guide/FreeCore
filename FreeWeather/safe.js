// FreeWeather safety helpers (pure, no DOM, so they run in node tests:
// tests/security.test.mjs). Everything that comes from outside the app goes
// through one of these before it becomes text on screen, a request or a
// record we keep:
//   - weather service answers (alerts, storms, geocoding, the radar index),
//   - links that open the app (?lat=&lon=&name=, the share target),
//   - records that come back from a restored backup (places, trips, plants,
//     rules, custom activities, settings), which may have been edited by hand.
// core's h() runs no stored markup, but it reads a plain object as attributes:
// h("span", place.name) with a restored name of { style: "background:url(…)" }
// would make the device fetch that address, and a name of { toString: 1 }
// throws as soon as it's joined into a string. So text is always a string here,
// numbers are always finite and in range, coordinates are always valid.
import { SEASONS } from "./pollen.js";
import { PLANT_TYPES } from "./plants.js";

const CTRL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/g;
const CTRL_ALL = /[\u0000-\u001f\u007f‪-‮⁦-⁩]/g;
const isObj = (v) => v != null && typeof v === "object" && !Array.isArray(v);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// One line of display text: strings and finite numbers only (anything else →
// fallback), control and bidi-override characters removed, capped.
export function text(v, max = 200, fallback = "") {
  if (typeof v === "number") v = isFinite(v) ? String(v) : "";
  if (typeof v !== "string") return fallback;
  const s = v.replace(CTRL_ALL, " ").replace(/\s+/g, " ").trim();
  return s ? s.slice(0, max) : fallback;
}
// Several lines (an official alert's description): newlines kept, capped.
export function longText(v, max = 8000) {
  if (typeof v !== "string") return "";
  return v.slice(0, max * 2).replace(/\r\n?/g, "\n").replace(CTRL, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
}
// A finite number in [min, max], else the fallback.
export function num(v, min, max, fallback = null) {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}
// A value from a fixed list, else the fallback.
export const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);
// A colour for a style: #rgb / #rrggbb (/ #rrggbbaa) only.
export const hexColor = (v, fallback = "") => (typeof v === "string" && /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v) ? v : fallback);

/* ------------------------------------------------------------ coordinates */

export const validLatLon = (lat, lon) => typeof lat === "number" && typeof lon === "number" && isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
const NUMERIC = /^\s*[-+]?(\d{1,3}(\.\d{0,15})?|\.\d{1,15})\s*$/;
const asNum = (v) => (typeof v === "number" ? v : typeof v === "string" && NUMERIC.test(v) ? +v : NaN);
// lat/lon (numbers or short numeric strings) → { lat, lon } or null. Longitudes
// just past ±180 (a map panned over the date line) are folded back; anything
// else out of range is refused rather than clamped onto the poles.
export function latLon(lat, lon) {
  let a = asNum(lat), b = asNum(lon);
  if (Number.isFinite(b) && Math.abs(b) > 180 && Math.abs(b) <= 540) b = ((((b + 180) % 360) + 360) % 360) - 180;
  if (Object.is(b, -0)) b = 0;
  return validLatLon(a, b) ? { lat: a, lon: b } : null;
}

/* ------------------------------------------------------------- places */

const ID = /^[A-Za-z0-9_.:,+-]{1,64}$/;
export const placeId = (v) => (typeof v === "string" && ID.test(v) ? v : null);
const TZ = /^[A-Za-z][A-Za-z0-9_+\-/]{0,63}$/;
export const tzName = (v) => (typeof v === "string" && TZ.test(v) ? v : "");
// A saved place / "my location" / a place from a link or a search answer →
// a clean record, or null when its coordinates aren't usable.
export function cleanPlace(p) {
  if (!isObj(p)) return null;
  const ll = latLon(p.lat, p.lon);
  if (!ll) return null;
  const out = {
    id: placeId(p.id) || "t:" + ll.lat.toFixed(3) + "," + ll.lon.toFixed(3),
    name: text(p.name, 120) || `${ll.lat.toFixed(2)}, ${ll.lon.toFixed(2)}`,
    admin: text(p.admin, 120), country: text(p.country, 80),
    cc: typeof p.cc === "string" && /^[A-Za-z]{2}$/.test(p.cc) ? p.cc.toUpperCase() : "",
    lat: ll.lat, lon: ll.lon, tz: tzName(p.tz),
  };
  if (p.gps === true) out.gps = true;
  if (p.temp === true) out.temp = true;
  const t = num(p.t, 0, 9e15, null); if (t != null) out.t = t;
  const elev = num(p.elev, -500, 9000, null); if (elev != null) out.elev = elev;
  const pop = num(p.pop, 0, 1e9, null); if (pop != null) out.pop = pop;
  return out;
}
export const MAX_PLACES = 100;
export function cleanPlaces(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  for (const raw of list.slice(0, MAX_PLACES * 2)) {
    const p = cleanPlace(raw);
    if (!p || p.id === "gps" || seen.has(p.id)) continue;
    delete p.gps; delete p.temp;
    seen.add(p.id); out.push(p);
    if (out.length >= MAX_PLACES) break;
  }
  return out;
}
export function cleanGps(g) {
  const p = cleanPlace(g);
  return p ? { ...p, id: "gps", gps: true, name: text(g.name, 120) || "My location" } : null;
}

/* -------------------------------------------------------- other records */

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isoDate = (v) => (typeof v === "string" && DATE.test(v) && isFinite(Date.parse(v + "T00:00:00Z")) ? v : null);
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const map = (v, max, fn) => {
  const out = {};
  if (!isObj(v)) return out;
  let n = 0;
  for (const k of Object.keys(v)) {
    if (n >= max) break;
    if (k === "__proto__" || k.length > 120) continue;
    const x = fn(v[k], k);
    if (x !== undefined) { out[k] = x; n++; }
  }
  return out;
};

export function cleanTrips(v) {
  const out = [];
  for (const t of list(v, 60)) {
    if (!isObj(t)) continue;
    const place = cleanPlace({ ...(isObj(t.place) ? t.place : {}), id: "trip" });
    let start = isoDate(t.start), end = isoDate(t.end);
    if (!place || !start || !end) continue;
    if (end < start) [start, end] = [end, start];
    delete place.id; delete place.tz;
    const packed = map(t.packed, 100, (x, k) => (/^[\w-]{1,40}$/.test(k) && typeof x === "boolean" ? x : undefined));
    out.push({ id: placeId(t.id) || "t" + out.length, name: text(t.name, 60), place, start, end, packed });
    if (out.length >= 30) break;
  }
  return out;
}

const PLANT_IDS = PLANT_TYPES.map((t) => t.id);
export function cleanPlants(v) {
  const out = [];
  for (const p of list(v, 100)) {
    if (!isObj(p)) continue;
    const cold = num(p.cold, -40, 25, null);
    out.push({ id: placeId(p.id) || "p" + out.length, type: oneOf(p.type, PLANT_IDS, PLANT_IDS[0]), name: text(p.name, 50), cold, pot: p.pot === true });
    if (out.length >= 50) break;
  }
  return out;
}

const ICON_NAME = /^[A-Za-z][A-Za-z0-9]{0,30}$/;
export function cleanCustomActs(v) {
  const out = [];
  for (const a of list(v, 60)) {
    if (!isObj(a)) continue;
    out.push({
      id: placeId(a.id) || "a" + out.length, name: text(a.name, 40) || "My activity",
      icon: typeof a.icon === "string" && ICON_NAME.test(a.icon) ? a.icon : "star",
      tMin: num(a.tMin, -60, 60, 10), tMax: num(a.tMax, -60, 60, 25), windMax: num(a.windMax, 0, 300, 25),
      rainMax: num(a.rainMax, 0, 100, 30), dry: a.dry !== false, light: oneOf(a.light, ["day", "night", "any"], "day"),
      uvMax: num(a.uvMax, 0, 20, 11), from: Math.round(num(a.from, 0, 24, 0)), to: Math.round(num(a.to, 0, 24, 24)),
      aqiMax: num(a.aqiMax, 0, 500, 500), min: Math.round(num(a.min, 1, 24, 1)),
    });
    if (out.length >= 30) break;
  }
  return out;
}

export function cleanSolar(s) {
  if (!isObj(s)) return null;
  return {
    kWp: num(s.kWp, 0.1, 1000, 4), tilt: num(s.tilt, 0, 90, 30), facing: num(s.facing, -180, 180, 0), loss: num(s.loss, 0, 50, 14),
    price: num(s.price, 0, 1e4, null), perHdd: num(s.perHdd, 0, 1e6, null) || null, perCdd: num(s.perCdd, 0, 1e6, null) || null,
  };
}

export function cleanCommute(c) {
  if (!isObj(c)) return undefined;
  const days = [...new Set(list(c.days, 7).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  return {
    on: c.on === true, out: typeof c.out === "string" && HHMM.test(c.out) ? c.out : "08:00", back: typeof c.back === "string" && HHMM.test(c.back) ? c.back : "17:30",
    days, mode: oneOf(c.mode, ["walk", "bike", "car", "transit"], "walk"), from: placeId(c.from), to: placeId(c.to), dur: Math.round(num(c.dur, 5, 240, 30)),
  };
}

export function cleanSkin(s) {
  if (!isObj(s)) return null;
  const type = Math.round(num(s.type, 1, 6, 0));
  return type ? { type, spf: oneOf(+s.spf, [1, 15, 30, 50], 1) } : null;
}

export const UNIT_CHOICES = {
  temp: ["auto", "c", "f"], wind: ["auto", "kmh", "mph", "ms", "kn", "bft"], precip: ["auto", "mm", "in"],
  pressure: ["auto", "hpa", "inhg", "mmhg"], dist: ["auto", "km", "mi"],
};
export function cleanUnits(u) {
  const out = {};
  if (!isObj(u)) return out;
  for (const k of Object.keys(UNIT_CHOICES)) if (UNIT_CHOICES[k].includes(u[k])) out[k] = u[k];
  return out;
}

const POINT_KEY = /^-?\d{1,2}\.\d{3},-?\d{1,3}\.\d{3}$/;
const strings = (v, max, len = 200) => list(v, max).filter((x) => typeof x === "string" && x.length <= len);

// Normalisers for each stored key (localStorage freeweather.<key>), used by
// wx.js's store.get(): (stored value, default) → clean value. Keys not listed
// are only ever compared with fixed values by the code that reads them.
export const STORED = {
  places: (v) => cleanPlaces(v),
  gps: (v, d) => cleanGps(v) || d,
  current: (v, d) => placeId(v) || d,
  units: (v) => cleanUnits(v),
  trips: (v) => cleanTrips(v),
  plants: (v) => cleanPlants(v),
  customActs: (v) => cleanCustomActs(v),
  rules: (v) => list(v, 40).filter(isObj), // rules.js normalizeRule() cleans each one
  solar: (v, d) => cleanSolar(v) || d,
  commute: (v, d) => cleanCommute(v) || d,
  skin: (v, d) => cleanSkin(v) || d,
  allergies: (v) => [...new Set(strings(v, 20, 30).filter((k) => own(SEASONS, k)))],
  compare: (v) => strings(v, 12, 64).filter((x) => placeId(x)),
  summits: (v) => map(v, 200, (x, k) => (POINT_KEY.test(k) ? num(x, -500, 9000, undefined) : undefined)),
  beaches: (v) => map(v, 200, (x, k) => (POINT_KEY.test(k) ? num(x, 0, 359, undefined) : undefined)),
  notified: (v) => strings(v, 200, 300),
  nudged: (v) => map(v, 200, (x) => num(x, 0, 9e15, undefined)),
  rulesFired: (v) => map(v, 400, (x) => num(x, 0, 9e15, undefined)),
  indoor: (v, d) => num(v, 10, 30, d),
  gddBase: (v, d) => oneOf(+v, [5, 10], d),
  ddBase: (v, d) => oneOf(+v, [15, 18], d),
  rideHeading: (v, d) => oneOf(+v, [0, 45, 90, 135, 180, 225, 270, 315], d),
  radarSpeed: (v, d) => oneOf(+v, [0.5, 1, 2, 4], d),
  chartRange: (v, d) => oneOf(v, ["24h", "48h", "5d", "7d", "16d"], d),
  voice: (v, d) => oneOf(v, ["plain", "friendly", "snarky", "formal"], d),
  clock: (v, d) => oneOf(v, ["auto", "12", "24"], d),
  week: (v, d) => (v === "auto" || ((typeof v === "number" || typeof v === "string") && /^[0-6]$/.test(String(v))) ? v : d),
  morning: (v, d) => (v === null || (typeof v === "string" && HHMM.test(v)) ? v : d),
  morningDone: (v, d) => (typeof v === "string" && v.length <= 20 ? v : d),
  ensModel: (v, d) => (typeof v === "string" && /^[a-z0-9_]{1,40}$/.test(v) ? v : d),
  mapLayer: (v, d) => oneOf(v, ["wind", "temp", "rain", "clouds", "uv", "air", "sat"], d),
};
// On/off switches: true or false only.
for (const k of ["useGps", "nudgeRain", "nudgeHaptic", "tvDim", "tvCycle", "scene", "storyOpen", "notify", "mapStorms"]) STORED[k] = (v, d) => (typeof v === "boolean" ? v : d);
export function cleanStored(key, value, def) {
  const f = own(STORED, key) ? STORED[key] : null;
  if (!f) return value;
  try { return f(value, def); } catch { return def; }
}

/* ------------------------------------------------------ service answers */

// One official US alert (GeoJSON feature properties) → a clean alert, or null.
export function cleanNwsAlert(a) {
  if (!isObj(a)) return null;
  const title = text(a.event, 120);
  if (!title) return null;
  const sev = text(a.severity, 20);
  const start = Date.parse(text(a.onset, 40) || text(a.effective, 40)) / 1000, end = Date.parse(text(a.ends, 40) || text(a.expires, 40)) / 1000;
  return {
    id: "nws:" + (text(a.id, 200) || title), official: true, source: "National Weather Service", title,
    level: /Extreme|Severe/.test(sev) ? "severe" : /Warning/.test(title) ? "warning" : "advisory",
    text: text(a.headline, 400), detail: longText([longText(a.description), longText(a.instruction)].filter(Boolean).join("\n\n"), 12000),
    start: isFinite(start) ? start : NaN, end: isFinite(end) ? end : NaN, area: text(a.areaDesc, 600),
  };
}
export function cleanNwsAlerts(j) {
  const f = isObj(j) && Array.isArray(j.features) ? j.features.slice(0, 50) : [];
  return f.map((x) => cleanNwsAlert(isObj(x) ? x.properties : null)).filter(Boolean);
}

// An http(s) link from a service answer → its href, or "".
export function httpsUrl(v) {
  const s = text(v, 2000);
  if (!/^https?:\/\//i.test(s)) return "";
  try { const u = new URL(s); return (u.protocol === "https:" || u.protocol === "http:") && u.hostname && !u.username && !u.password ? u.href : ""; } catch { return ""; }
}
// One tropical-cyclone feature from the disaster-alert service → a clean storm, or null.
export function cleanStorm(f) {
  if (!isObj(f)) return null;
  const p = isObj(f.properties) ? f.properties : {}, c = isObj(f.geometry) && Array.isArray(f.geometry.coordinates) ? f.geometry.coordinates : [];
  const ll = latLon(c[1], c[0]);
  if (!ll) return null;
  const from = Date.parse(text(p.fromdate, 40)) / 1000, to = Date.parse(text(p.todate, 40)) / 1000;
  return {
    id: text(p.eventid, 20) + ":" + text(p.episodeid, 20), name: text(p.eventname, 80) || text(p.name, 80) || "Storm", lat: ll.lat, lon: ll.lon,
    level: oneOf(text(p.alertlevel, 10).toLowerCase(), ["green", "orange", "red"], "green"),
    text: text(p.description, 400), sev: text(isObj(p.severitydata) ? p.severitydata.severitytext : "", 200), from, to,
    current: p.iscurrent === true || p.iscurrent === "true" || to * 1000 > Date.now() - 36 * 3600e3,
    countries: (Array.isArray(p.affectedcountries) ? p.affectedcountries.slice(0, 20) : []).map((x) => text(isObj(x) ? x.countryname : "", 60)).filter(Boolean),
    link: httpsUrl(isObj(p.url) ? p.url.report : ""),
  };
}

// Geonames feature codes that are places you'd save a forecast for: settlements, administrative areas, countries, islands.
const PLACE_CODE = /^(PPL[A-Z0-9]*|ADM[1-5]H?|PCL[A-Z]*|TERR|RGN|ISL|ISLS)$/;
// A hit that is a feature (a dam, lake, airport, station ...) rather than a place; hits without a feature code count as places.
export const isFeatureHit = (r) => isObj(r) && typeof r.feature_code === "string" && r.feature_code !== "" && !PLACE_CODE.test(r.feature_code);
const FEATURE_WORD = /\s+(dam|reservoir|lake|pond|airport|airfield|station|bridge|park|harbou?r|marina|stadium|university|college|hospital|school|mall|tower|port|pier|lighthouse|beach|hill|hills|mountain|mount|river|creek|falls|canal|lock|plant|museum|zoo|cemetery|church|cathedral|island|bay|point|peak|valley|forest|trail|center|centre)$/i;
const AREA_WORD = /\s+(county|parish|borough|region|district|province|prefecture|municipality|department|canton|township)$/i;
// "Milwaukee Dam" (a feature) → "Milwaukee" (its city or town) when that is a named area around it; else its municipality
// (admin4/admin3) when the geocoder has one; else the feature's own name.
export function featureCityName(r) {
  const own = text(r && r.name, 120);
  if (!isFeatureHit(r)) return own;
  const roots = [r.admin4, r.admin3, r.admin2, r.admin1].map((a) => text(a, 120).replace(AREA_WORD, "").trim().toLowerCase()).filter(Boolean);
  const stripped = own.replace(FEATURE_WORD, "").trim();
  if (stripped && stripped !== own && roots.includes(stripped.toLowerCase())) return stripped;
  const town = text(r.admin4, 120) || text(r.admin3, 120);
  if (town && town.toLowerCase() !== own.toLowerCase() && !AREA_WORD.test(town)) return town;
  return own;
}
// A geocoding search hit → a place (cleanPlace) with its population, or null.
// A feature hit is named for its city or town (see featureCityName).
export function cleanSearchHit(r) {
  if (!isObj(r)) return null;
  const id = Number.isSafeInteger(r.id) && r.id >= 0 ? "g" + r.id : null;
  return cleanPlace({ id, name: featureCityName(r), admin: r.admin1, country: r.country, cc: r.country_code, lat: r.latitude, lon: r.longitude, tz: r.timezone, elev: r.elevation, pop: r.population });
}
// A whole geocoder answer → places: real places first (the service's order kept), features after them; a feature that
// ends up with the same name and region as a place is dropped (it would be the same entry twice).
export function cleanSearchHits(results, max = 20) {
  const rows = (Array.isArray(results) ? results : []).slice(0, max).map((r) => ({ feature: isFeatureHit(r), p: cleanSearchHit(r) })).filter((x) => x.p);
  const key = (p) => (p.name + "|" + p.admin + "|" + p.cc).toLowerCase();
  const places = rows.filter((x) => !x.feature), seen = new Set(places.map((x) => key(x.p)));
  const feats = rows.filter((x) => x.feature).filter((x) => !seen.has(key(x.p)) && seen.add(key(x.p)));
  return [...places, ...feats].map((x) => x.p);
}
// The one place a bare name most likely means (the welcome screen's "Try Tokyo"
// examples open it directly): the most populated hit, ties going to the search
// service's own order. Tokyo, Japan beats Tokyo, Papua New Guinea and Tokyo Hill.
export function topMatch(hits) {
  let best = null;
  for (const p of Array.isArray(hits) ? hits : []) {
    if (!isObj(p) || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
    if (!best || (Number(p.pop) || 0) > (Number(best.pop) || 0)) best = p;
  }
  return best;
}
// A reverse-geocoding answer → { name, admin, country, cc } strings.
export function cleanReverse(j) {
  const a = isObj(j) && isObj(j.address) ? j.address : {};
  const name = text(a.city, 120) || text(a.town, 120) || text(a.village, 120) || text(a.hamlet, 120) || text(a.municipality, 120) || text(a.county, 120) || text(isObj(j) ? j.name : "", 120);
  const cc = text(a.country_code, 2);
  return { name, admin: text(a.state, 120) || text(a.region, 120), country: text(a.country, 80), cc: /^[a-z]{2}$/i.test(cc) ? cc.toUpperCase() : "" };
}

// The radar frame index. Tile addresses are built from its `host` and each
// frame's `path`, so only the radar tile server and plain frame paths are
// accepted: an answer naming another host would otherwise make every radar
// frame (and the next-hour nowcast) load from there.
export const RADAR_HOST = "https://tilecache.rainviewer.com";
export const RADAR_PATH = /^\/v\d{1,2}\/radar\/[A-Za-z0-9_-]{1,64}$/;
export function cleanRadarIndex(j) {
  const host = isObj(j) && j.host === RADAR_HOST ? RADAR_HOST : null;
  const radar = isObj(j) && isObj(j.radar) ? j.radar : {};
  const frame = (f, kind) => {
    if (!isObj(f) || typeof f.path !== "string" || !RADAR_PATH.test(f.path)) return null;
    const time = num(f.time, 0, 1e11, null);
    return time == null ? null : { time, path: f.path, kind };
  };
  const frames = host ? [...list(radar.past, 48).map((f) => frame(f, "past")), ...list(radar.nowcast, 24).map((f) => frame(f, "nowcast"))].filter(Boolean) : [];
  return { host: host || "", frames };
}

/* ---------------------------------------------------------------- links */

// The app's own launch link: ?lat=&lon=&name= (shared forecasts) or the
// share target (?title / ?text / ?url from another app: coordinates or a
// place name) → { place } | { search } | null.
export function parseLaunch(search) {
  let q;
  try { q = new URLSearchParams(typeof search === "string" ? search.slice(0, 4000) : ""); } catch { return null; }
  if (q.get("lat") != null || q.get("lon") != null) {
    const ll = latLon(q.get("lat"), q.get("lon"));
    return ll ? { place: { lat: ll.lat, lon: ll.lon, name: text(q.get("name"), 120) } } : null;
  }
  const txt = [q.get("title"), q.get("text"), q.get("url")].filter(Boolean).join(" ").slice(0, 2000);
  if (!txt) return null;
  const m = txt.match(/(-?\d{1,2}\.\d{1,12})\s{0,3},\s{0,3}(-?\d{1,3}\.\d{1,12})/) || txt.match(/[@=](-?\d{1,2}\.\d{1,12}),(-?\d{1,3}\.\d{1,12})/);
  if (m) { const ll = latLon(m[1], m[2]); if (ll) return { place: { lat: ll.lat, lon: ll.lon, name: "" } }; }
  const name = text((q.get("title") || q.get("text") || "").replace(/https?:\/\/\S+/g, ""), 80);
  return name ? { search: name } : null;
}

// The same forecast link in the address's hash: "#/?lat=..&lon=..&name=.."
// (FreeMessenger cards, msgcard.js, can only carry a hash route). Only the
// Today route and only coordinates (checked like parseLaunch) → { place } | null.
// Other Free apps (core/intents.js) may add "&day=YYYY-MM-DD" (a real calendar
// day → { place, day }, opened on that day's page when it's in the forecast),
// or send a place name instead of coordinates, "#/?q=<name>[&day=..]"
// (FreeNotes "Weather that day") → { search, day? }, looked up like the share
// target's place name.
export function parseHashLaunch(hash) {
  if (typeof hash !== "string" || hash.length > 4000) return null;
  const m = /^#\/?\?(.*)$/.exec(hash);
  if (!m) return null;
  let q;
  try { q = new URLSearchParams(m[1]); } catch { return null; }
  const day = calDay(q.get("day"));
  const withDay = (r) => (day ? { ...r, day } : r);
  if (q.get("lat") == null && q.get("lon") == null) {
    const name = text(q.get("q"), 80);
    return name ? withDay({ search: name }) : null;
  }
  const ll = latLon(q.get("lat"), q.get("lon"));
  return ll ? withDay({ place: { lat: ll.lat, lon: ll.lon, name: text(q.get("name"), 120) } }) : null;
}
// "YYYY-MM-DD" that is a real calendar day, else "".
export function calDay(v) {
  const m = typeof v === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v) : null;
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? v : "";
}
// Which forecast day (0 = today, on this device's calendar) a calendar day is,
// or -1 when it's in the past or beyond the 16-day forecast.
export function launchDayIndex(day, now = new Date()) {
  const d = calDay(day);
  if (!d) return -1;
  const k = Math.round((Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
  return k >= 0 && k < 16 ? k : -1;
}
// What's left of ?… once a launch link has been read: only FreeMessenger's
// pick parameters (?pick=1&return=messenger&pid=…), so clearing the launch
// query never ends pick mode, whichever of the two runs first.
export function keepPickParams(search) {
  let q;
  try { q = new URLSearchParams(typeof search === "string" ? search.slice(0, 4000) : ""); } catch { return ""; }
  const pid = q.get("pid") || "";
  if (q.get("pick") !== "1" || q.get("return") !== "messenger" || !/^[A-Za-z0-9_-]{16,64}$/.test(pid)) return "";
  return "?pick=1&return=messenger&pid=" + pid;
}
// What to look up for a place name, in order: the whole name, then without its
// leading parts ("Cafe Uno, 12 High St, Bath" -> "12 High St, Bath" -> "Bath"),
// since the place search finds towns, not addresses. At most 4 tries.
export function searchTries(name) {
  const t = text(name, 80).trim();
  if (!t) return [];
  const parts = t.split(",").map((s) => s.trim()).filter(Boolean);
  const out = [t];
  for (let i = 1; i < parts.length && out.length < 4; i++) { const q = parts.slice(i).join(", "); if (!out.includes(q)) out.push(q); }
  return out;
}
