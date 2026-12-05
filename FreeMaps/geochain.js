// Fallback plumbing for FreeMaps' free, keyless services (pure: no DOM, no
// network, so it runs in node tests: tests/providers.test.mjs).
//   Geocoding  suggestions while typing: Photon, then Open-Meteo (city names).
//              explicit search: Nominatim, then Photon, then Open-Meteo.
//              (Nominatim is never used for as-you-type suggestions: its
//              usage policy forbids autocomplete.)
//   Reverse    Nominatim, then Photon.
//   Routing    Valhalla (FOSSGIS), then OSRM (FOSSGIS profiles), then the OSRM
//              demo server (driving only).
//   Tiles      a second raster server for the standard map: tile failover below.
import { text as str } from "./safe.js";

export const OPEN_METEO_GEOCODE = "https://geocoding-api.open-meteo.com/v1/search";
// project-osrm.org's demo server: driving only, light use.
export const OSRM_DEMO = "https://router.project-osrm.org/route/v1/driving/";

const GEO_TYPES = { PPLC: "Capital", PPLG: "Capital", PPLA: "City", PPLA2: "City", PPLA3: "Town", PPLA4: "Town", PPL: "Town", PPLX: "Neighborhood", PPLL: "Village", PPLF: "Village",
  PCLI: "Country", PCLD: "Territory", ADM1: "Region", ADM2: "County", ADM3: "District", AIRP: "Airport", ISL: "Island", MT: "Mountain", LK: "Lake", RSTN: "Station" };
const uniq = (a) => a.filter((x, i) => x && a.indexOf(x) === i);

// One Open-Meteo geocoding result → a FreeMaps place (or null when it has no valid position).
export function placeFromOpenMeteo(r) {
  if (!r || typeof r !== "object") return null;
  const lat = +r.latitude, lon = +r.longitude;
  if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const name = str(r.name, 300);
  if (!name) return null;
  const address = uniq([str(r.admin2, 120), str(r.admin1, 120), str(r.country, 120)].filter((x) => x !== name)).join(", ");
  return { id: `pt:${lat.toFixed(6)},${lon.toFixed(6)}`, name, lat, lon, address: str(address, 500), type: GEO_TYPES[r.feature_code] || "Place", icon: "map",
    osm: null, bbox: null, tags: {}, source: "openmeteo" };
}

// Keeps places inside a viewbox (any two opposite corners: [x1, y1, x2, y2]); no viewbox keeps all.
export function inViewbox(list, vb) {
  if (!Array.isArray(vb) || vb.length !== 4 || vb.some((v) => !isFinite(+v))) return list;
  const [x1, y1, x2, y2] = vb.map(Number), w = Math.min(x1, x2), e = Math.max(x1, x2), s = Math.min(y1, y2), n = Math.max(y1, y2);
  return list.filter((p) => p.lon >= w && p.lon <= e && p.lat >= s && p.lat <= n);
}

// Tries steps [{ id, run }] in order. Aborts (the user typed again) and answers
// that mean "no, really" (isFinal(error, stepId)) stop the chain at once; any
// other failure moves on. → { value, id, failed: [{ id, error }] }. When every
// step fails, the last error is thrown with `failed` attached.
export async function fallbackChain(steps, { isFinal = () => false } = {}) {
  const failed = [];
  let last = null;
  for (const s of steps) {
    try {
      const value = await s.run();
      return { value, id: s.id, failed };
    } catch (e) {
      if (e && e.name === "AbortError") throw e;
      last = e; failed.push({ id: s.id, error: String((e && e.message) || e) });
      if (isFinal(e, s.id)) break;
    }
  }
  const err = last || new Error("No service available");
  try { err.failed = failed; } catch {}
  throw err;
}

// Tile failover: counts loads and errors of the base map's tiles; when the
// server clearly isn't answering (many errors and no tile loading in between),
// say so once, so the map can switch to the layer's backup server.
export function makeTileWatch({ errors = 8, windowMs = 8000, now = () => Date.now() } = {}) {
  let errs = [], lastOk = -Infinity;
  return {
    ok() { lastOk = now(); errs = []; },
    error() {
      const t = now();
      errs = errs.filter((x) => t - x < windowMs); errs.push(t);
      return errs.length >= errors && lastOk < errs[0]; // enough errors, and not one tile loaded since the first of them
    },
    reset() { errs = []; lastOk = -Infinity; },
  };
}

// Routing order for a travel mode `M` (MODES entry: M.osrm = FOSSGIS profile or none).
export const routeStepIds = (M) => ["valhalla", ...(M && M.osrm ? ["osrm"] : []), ...(M && M.osrm === "car" ? ["osrm-demo"] : [])];
// A real "no route" answer isn't hidden behind a fallback. Valhalla's own limits are (OSRM has none).
export const routeIsFinal = (e, stepId) => !!(e && e.final) || (stepId !== "valhalla" && !!e && e.retryable === false);
// Geocoding order: what suggestions (typing) and explicit searches may use. Nominatim never autocompletes.
export const GEOCODE_ORDER = { suggest: ["photon", "openmeteo"], search: ["nominatim", "photon", "openmeteo"], reverse: ["nominatim", "photon"] };

/* ------------------------------------------------ mixing biased and unbiased results
   Searching with the map centred on Chicago biases results to the view, so "Milwaukee" finds Milwaukee
   Avenue and not Milwaukee, WI. api.js therefore also asks without any bias (Nominatim without a viewbox,
   Photon osm_tag=place) and mixes the two with these pure helpers (tests/providers.test.mjs). */
const CITY_VALUE = /^(city|town|village|municipality|borough|capital)$/i;
// 0 = a local feature (street, shop, building ...); higher = a bigger, better-known place.
export function placeRank(p) {
  if (!p || typeof p !== "object") return 0;
  const imp = isFinite(+p.importance) ? +p.importance : 0, pop = isFinite(+p.population) ? +p.population : 0;
  const key = String(p.osmKey || ""), val = String(p.osmValue || ""), addr = String(p.addrType || ""), type = String(p.type || "");
  let r = 0;
  const settlement = (key === "place" && CITY_VALUE.test(val)) || CITY_VALUE.test(addr) || /^(capital|city|town)$/i.test(type);
  if (settlement) r = /^(city|capital)$/i.test(val || addr || type) ? 3 : 2;
  else if ((key === "place" || key === "boundary") && /^(state|country|region|province|county|administrative)$/i.test(val || addr || type)) r = imp >= 0.5 ? 2 : 0.5;
  if (pop >= 1000000) r += 2; else if (pop >= 100000) r += 1.5; else if (pop >= 20000) r += 0.75;
  return r + imp * 2;
}
// A city/town-class result, or any result that is clearly well known: allowed to outrank local streets.
export const isMajorPlace = (p) => placeRank(p) >= 2 || (isFinite(+(p && p.importance)) && +p.importance >= 0.55) || (isFinite(+(p && p.population)) && +p.population >= 100000);
const sameSpot = (a, b) => (a.osm && a.osm === b.osm) || (a.id && a.id === b.id)
  || (String(a.name).toLowerCase() === String(b.name).toLowerCase() && Math.abs(a.lat - b.lat) < 0.05 && Math.abs(a.lon - b.lon) < 0.05);
/**
 * `biased` = results ranked near the map view, `unbiased` = results from the whole world. Returns at most `limit` places:
 * cities, towns and other well-known places first (best known first; ties keep the view-biased order), then the nearby
 * results in their own order. Unbiased results that are only local features are dropped (a street on another continent
 * is noise); duplicates of the same place are merged.
 */
export function mixPlaces(biased, unbiased, { limit = 15 } = {}) {
  const out = [];
  const add = (p) => { if (p && !out.some((q) => sameSpot(p, q))) out.push(p); };
  (biased || []).forEach(add);
  (unbiased || []).filter(isMajorPlace).forEach(add);
  const order = new Map(out.map((p, i) => [p, i]));
  const major = out.filter(isMajorPlace).sort((a, b) => placeRank(b) - placeRank(a) || order.get(a) - order.get(b));
  const rest = out.filter((p) => !isMajorPlace(p));
  return [...major, ...rest].slice(0, limit);
}

/* ------------------------------------------------ area results used as route points
   A county, state or region is geocoded to a centroid that can sit in a lake, and
   the router then drives onto a ferry. Pure helpers (tests/areapoint.test.mjs); the
   network parts (city lookup, Valhalla /locate) live in api.js. */
const SETTLEMENT_RE = /^(city|town|village|hamlet|suburb|neighbou?rhood|quarter|borough|locality|isolated_dwelling|house|building|road|street)$/i;
const AREA_ADDR_RE = /^(county|state|region|province|state_district|district|country|territory|municipality|prefecture|department|canton|island)$/i;
const AREA_TYPE_RE = /^(county|region|country|territory|district|state|province|administrative|boundary)$/i;
const AREA_SUFFIX = /\s+(county|parish|borough|region|district|province|prefecture|municipality|department|canton)$/i;

export const bboxSpan = (bbox, lat = 0) => {
  if (!Array.isArray(bbox) || bbox.length !== 4 || bbox.some((v) => !isFinite(+v))) return 0;
  const [w, s, e, n] = bbox.map(Number);
  return Math.max(Math.abs(n - s), Math.abs(e - w) * Math.cos((lat * Math.PI) / 180));
};
// An area (not a point you can stand on): administrative / boundary types, or a big bbox on something that isn't a city or address.
export function isAreaPlace(p) {
  if (!p || typeof p !== "object") return false;
  const addr = String(p.addrType || ""), key = String(p.osmKey || ""), val = String(p.osmValue || ""), type = String(p.type || "");
  if (SETTLEMENT_RE.test(addr)) return false;
  if (AREA_ADDR_RE.test(addr)) return true;
  if (key === "boundary" || (key === "place" && AREA_ADDR_RE.test(val))) return true;
  if (AREA_TYPE_RE.test(type)) return true;
  if (key === "place" || SETTLEMENT_RE.test(val) || SETTLEMENT_RE.test(type) || /^(capital|city|town|village|neighborhood)$/i.test(type)) return false;
  return bboxSpan(p.bbox, +p.lat) >= 0.5;
}
// "Milwaukee County" → "Milwaukee" (the usual county seat); null when the name has no such root.
export function areaRootName(p) {
  const name = String((p && p.name) || "").trim();
  const root = name.replace(/^(county|region|district) of\s+/i, "").replace(AREA_SUFFIX, "").trim();
  return root && root !== name ? root : null;
}
export function areaCityQuery(p) {
  const root = areaRootName(p);
  return root ? [root, p.address].filter(Boolean).join(", ") : null;
}
const inBox = (b, lat, lon, m = 0.02) => !b || (lon >= b[0] - m && lon <= b[2] + m && lat >= b[1] - m && lat <= b[3] + m);
// The area's main city/town among geocoder results: a settlement named like the area, inside its bbox.
export function pickMainCity(p, list) {
  const root = areaRootName(p);
  if (!root || !Array.isArray(list)) return null;
  const want = root.toLowerCase();
  return list.find((c) => c && isFinite(c.lat) && isFinite(c.lon) && String(c.name || "").toLowerCase() === want
    && (/^(city|town|village)$/i.test(c.addrType || "") || (c.osmKey === "place" && /^(city|town|village)$/i.test(c.osmValue || "")) || /^(city|town|capital|village)$/i.test(c.type || ""))
    && inBox(p.bbox, c.lat, c.lon)) || null;
}
// Probe points for snapping: the centre plus a ring of points around it (a point in a lake only has ferry edges
// nearby, so the nearest real road is found from the probes that landed on shore). [{ lat, lon }, ...] (17 points).
export function probeRing(lat, lon, radiiKm = [5, 15], bearings = 8) {
  const out = [{ lat: +lat, lon: +lon }];
  for (const r of radiiKm) for (let k = 0; k < bearings; k++) {
    const a = (k / bearings) * 2 * Math.PI;
    out.push({ lat: +(+lat + (r / 111.32) * Math.cos(a)).toFixed(6), lon: +(+lon + (r / (111.32 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)))) * Math.sin(a)).toFixed(6) });
  }
  return out;
}
const km = (a, b) => { const dy = (a.lat - b.lat) * 111.32, dx = (a.lon - b.lon) * 111.32 * Math.cos(((a.lat + b.lat) / 2) * Math.PI / 180); return Math.hypot(dx, dy); };
// The road point (from a Valhalla /locate answer for the probes, verbose) closest to `from` that is not a ferry → { lat, lon } or null.
export function pickLandPoint(j, from) {
  let best = null, bd = Infinity;
  for (const loc of Array.isArray(j) ? j : []) for (const e of (loc && loc.edges) || []) {
    const use = e && e.edge && e.edge.classification && e.edge.classification.use;
    if (use === "ferry" || /ferry/i.test(String((e && e.edge_info && e.edge_info.names) || ""))) continue;
    if (!e || !isFinite(e.correlated_lat) || !isFinite(e.correlated_lon)) continue;
    const pt = { lat: +e.correlated_lat, lon: +e.correlated_lon }, d = km(pt, from);
    if (d < bd) { bd = d; best = pt; }
  }
  return best;
}
export const areaHint = (p, city) => city
  ? `Using ${city.name}, the main city of ${p.name}. Pick a street address for a better route.`
  : `Using the center of ${p.name}. Pick a street address for a better route.`;
