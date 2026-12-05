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
