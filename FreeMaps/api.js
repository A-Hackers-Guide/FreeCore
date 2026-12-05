// FreeMaps network layer: Photon (suggestions), Nominatim (search, reverse,
// details; max 1 request/second, cached, never search-as-you-type),
// Overpass (categories, speed limits; 2 at once, cached),
// Valhalla (routes with options, isochrones, heights; FOSSGIS) with OSRM as
// the fallback router (1 request/second). All free, keyless and CORS-enabled.
// The rate limits and caches live in netpolicy.js.
// Every function returns normalised objects and throws ApiError with a
// human-readable message on failure.
import { fetchJSON } from "../core/core.js";
import { text as str, cleanTags, osmRef } from "./safe.js";
import { makeGate, makeLimiter, makeCache, queryKey } from "./netpolicy.js";
import { haversine, sampleLine } from "./geo.js";
import { unpavedFromEdges } from "./routeflags.js";
import { normalizeRoute } from "./routemodel.js";
import { nameFromTags, kindKey } from "./placename.js";
import { placeFromOpenMeteo, inViewbox, mixPlaces, fallbackChain, routeIsFinal, OPEN_METEO_GEOCODE, OSRM_DEMO, isAreaPlace, areaCityQuery, pickMainCity, pickLandPoint, probeRing, areaHint } from "./geochain.js";
export { isAreaPlace };

export const PHOTON = "https://photon.komoot.io/api/";
const PHOTON_REVERSE = "https://photon.komoot.io/reverse";
export const NOMINATIM = "https://nominatim.openstreetmap.org";
// Public Overpass instances listed on the OSM wiki (keyless, CORS). private.coffee is the
// last resort: its data can lag a few months behind, but it answers when the others are full.
export const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
export const VALHALLA = "https://valhalla1.openstreetmap.de";
export const OSRM = {
  car: "https://routing.openstreetmap.de/routed-car/route/v1/driving/",
  bike: "https://routing.openstreetmap.de/routed-bike/route/v1/driving/",
  foot: "https://routing.openstreetmap.de/routed-foot/route/v1/driving/",
};

export class ApiError extends Error {
  constructor(message, { retryable = true, cause, final = false } = {}) { super(message); this.retryable = retryable; this.cause = cause; this.final = final; }
}
// Sent with every request so each service can tell which site is asking (pages can't set User-Agent).
const REFERRER = { referrerPolicy: "strict-origin-when-cross-origin" };
const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
function explain(e, what) {
  if (e instanceof ApiError) return e;
  if (e && e.name === "AbortError") return e;
  if (offline()) return new ApiError(`You're offline, so ${what} isn't available right now.`, { cause: e });
  const m = String(e && e.message || "");
  if (/429/.test(m)) return new ApiError(`The ${what} service is busy (too many requests). Wait a few seconds and try again.`, { cause: e });
  if (/HTTP 5\d\d/.test(m)) return new ApiError(`The ${what} service is having trouble right now. Try again in a moment.`, { cause: e });
  if (/HTTP 4\d\d/.test(m)) return new ApiError(`The ${what} service rejected the request.`, { cause: e, retryable: false });
  return new ApiError(`Couldn't reach the ${what} service. Check your connection and try again.`, { cause: e });
}

/* ------------------------------------------------ helpers */

const titleCase = (s) => String(s || "").replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const TYPE_NAMES = { yes: "", house: "Address", residential: "Street", primary: "Road", secondary: "Road", tertiary: "Road", unclassified: "Road",
  service: "Road", trunk: "Highway", motorway: "Freeway", fast_food: "Fast food", fuel: "Gas station", charging_station: "EV charging",
  atm: "ATM", cafe: "Café", defibrillator: "Defibrillator (AED)", viewpoint: "Viewpoint", police: "Police", administrative: "Area", bus_stop: "Bus stop", station: "Station", aerodrome: "Airport", supermarket: "Supermarket" };
export const typeName = (key, value) => (value in TYPE_NAMES ? TYPE_NAMES[value] : titleCase(value)) || titleCase(key);

// Picks a map icon for an OSM key/value.
export function placeIcon(key, value) {
  const v = value || "", k = key || "";
  if (/restaurant|fast_food|food_court|bar|pub|biergarten/.test(v)) return "restaurant";
  if (/cafe|ice_cream/.test(v)) return "cafe";
  if (v === "fuel") return "fuel";
  if (v === "charging_station") return "ev";
  if (v === "defibrillator") return "heart";
  if (v === "police") return "shield";
  if (v === "viewpoint") return "visibility";
  if (k === "historic") return "historic";
  if (/parking/.test(v)) return "parking";
  if (/hospital|clinic|doctors|dentist/.test(v)) return "hospital";
  if (v === "pharmacy" || v === "chemist") return "pharmacy";
  if (/supermarket|convenience|mall|department_store/.test(v) || k === "shop") return "cart";
  if (v === "atm" || v === "bank") return "atm";
  if (/hotel|motel|hostel|guest_house/.test(v)) return "hotel";
  if (/house|residential|building|apartments/.test(v)) return "home";
  if (k === "highway") return "route";
  if (k === "place" || k === "boundary") return "map";
  if (/station|bus_stop|aerodrome|tram_stop|halt/.test(v)) return "directions";
  if (k === "natural" || k === "leisure") return "terrain";
  return "place";
}

const joinAddr = (parts) => parts.filter((x, i, a) => x && a.indexOf(x) === i).join(", ");

// Answers from the geocoders and Overpass are data anyone can edit: names and
// addresses become plain strings, tags string → string, osm a checked "N123".
const finish = (o) => ({ ...o, name: str(o.name, 300) || "Unnamed place", address: str(o.address, 500), type: str(o.type, 120), osm: osmRef(o.osm),
  tags: cleanTags(o.tags), display: o.display == null ? undefined : str(o.display, 1000),
  ...(o.osmKey ? { osmKey: str(o.osmKey, 40), osmValue: str(o.osmValue, 40), addrType: str(o.addrType, 40) } : {}) });
// A normalised place: { id, name, lat, lon, address, type, icon, osm: "N123"|null, bbox, tags, source }
export function placeFromPhoton(f) {
  const p = f.properties || {}, [lon, lat] = f.geometry.coordinates;
  const street = [p.housenumber, p.street].filter(Boolean).join(" ");
  const name = p.name || street || p.city || p.county || p.state || p.country || "Unnamed place";
  const locality = p.city || p.town || p.village || p.locality || p.district || p.county;
  const address = joinAddr([p.name ? street : "", p.name !== locality ? locality : "", p.postcode, p.state !== name ? p.state : "", p.country !== name ? p.country : ""]);
  const osm = p.osm_type && p.osm_id ? p.osm_type + p.osm_id : null;
  let bbox = null;
  if (p.extent) bbox = [Math.min(p.extent[0], p.extent[2]), Math.min(p.extent[1], p.extent[3]), Math.max(p.extent[0], p.extent[2]), Math.max(p.extent[1], p.extent[3])];
  return finish({ id: osm ? "osm:" + osm : `pt:${lat.toFixed(6)},${lon.toFixed(6)}`, name, lat, lon, address, type: typeName(p.osm_key, p.osm_value),
    icon: placeIcon(p.osm_key, p.osm_value), osm, bbox, tags: {}, source: "photon", osmKey: p.osm_key, osmValue: p.osm_value, addrType: p.type });
}

const OSM_T = { node: "N", way: "W", relation: "R", N: "N", W: "W", R: "R" };
export function placeFromNominatim(j) {
  const a = j.address || {};
  const lat = +j.lat, lon = +j.lon;
  const road = [a.house_number, a.road || a.pedestrian || a.footway || a.path].filter(Boolean).join(" ");
  const locality = a.city || a.town || a.village || a.hamlet || a.suburb || a.municipality || a.county;
  const first = (j.display_name || "").split(",")[0].trim();
  const name = j.name || (road && j.category !== "place" ? road : "") || first || "Unnamed place";
  const address = j.address
    ? joinAddr([name !== road ? road : "", a.suburb && a.suburb !== locality ? a.suburb : "", locality !== name ? locality : "", a.postcode, a.state, a.country !== name ? a.country : ""])
    : (j.display_name || "").split(",").slice(1).join(",").trim();
  const osm = j.osm_type && j.osm_id ? OSM_T[j.osm_type] + j.osm_id : null;
  const bb = j.boundingbox ? j.boundingbox.map(Number) : null;
  return finish({ id: osm ? "osm:" + osm : `pt:${lat.toFixed(6)},${lon.toFixed(6)}`, name, lat, lon, address,
    type: typeName(j.category || j.class, j.type), icon: placeIcon(j.category || j.class, j.type), osm,
    bbox: bb && bb.length === 4 && bb.every(isFinite) ? [bb[2], bb[0], bb[3], bb[1]] : null, tags: j.extratags || {}, source: "nominatim", display: j.display_name, osmKey: j.category || j.class, osmValue: j.type, addrType: j.addresstype,
    ...(isFinite(+j.importance) && j.importance !== null ? { importance: +j.importance } : {}) });
}

export function placeFromOverpass(el) {
  const t = el.tags || {};
  const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
  const key = kindKey(t);
  const street = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ");
  const address = joinAddr([street, t["addr:city"], t["addr:postcode"]]);
  const osm = OSM_T[el.type] + el.id;
  const named = nameFromTags(t);
  // Unnamed things (viewpoints, toilets, benches...) are labelled by their type; unnamed: true stops the type being shown twice.
  return finish({ id: "osm:" + osm, name: named || typeName(key, t[key]), unnamed: !named, lat, lon, address,
    type: typeName(key, t[key]), icon: placeIcon(key, t[key]), osm, bbox: null, tags: t, source: "overpass" });
}

/* ------------------------------------------------ Photon suggestions */

// Photon's public server is for fair interactive use: callers debounce typing,
// and here at most one request a second goes out (a newer keystroke cancels a
// waiting one through its signal), with answers cached for 15 minutes.
const photonGate = makeGate(1000);
const photonCache = makeCache(120, 15 * 60000);
const photonLang = () => { const l = (typeof navigator !== "undefined" && navigator.language || "en").slice(0, 2); return ["en", "de", "fr", "it"].includes(l) ? l : null; };
async function photonSearch(q, { lat, lon, signal, limit, bbox, osmTag } = {}) {
  const u = new URL(PHOTON);
  u.searchParams.set("q", q);
  u.searchParams.set("limit", limit);
  if (isFinite(lat) && isFinite(lon)) { u.searchParams.set("lat", (+lat).toFixed(4)); u.searchParams.set("lon", (+lon).toFixed(4)); }
  if (bbox) u.searchParams.set("bbox", bbox.join(","));
  if (osmTag) u.searchParams.set("osm_tag", osmTag);
  const lang = photonLang();
  if (lang) u.searchParams.set("lang", lang);
  const j = await photonGate.run(() => fetchJSON(u.href, { signal, timeout: 10000, retries: 0, ...REFERRER }), signal);
  return (j.features || []).map(placeFromPhoton);
}
// Open-Meteo's keyless geocoder: place names only (cities, regions, countries), no street addresses.
async function openMeteoSearch(q, { signal, limit = 8 } = {}) {
  const u = new URL(OPEN_METEO_GEOCODE);
  u.searchParams.set("name", q);
  u.searchParams.set("count", Math.min(20, limit));
  u.searchParams.set("language", (typeof navigator !== "undefined" && navigator.language || "en").slice(0, 2));
  u.searchParams.set("format", "json");
  const j = await fetchJSON(u.href, { signal, timeout: 10000, retries: 0, ...REFERRER });
  return (Array.isArray(j && j.results) ? j.results : []).map(placeFromOpenMeteo).filter(Boolean);
}
// Suggestions while typing: Photon, then Open-Meteo for city names. (Never Nominatim:
// its usage policy forbids search-as-you-type.) Whichever answers last is in places[].source.
export async function suggest(q, { lat, lon, signal, limit = 8 } = {}) {
  q = String(q || "").trim();
  if (q.length < 2) return [];
  const key = queryKey(q, lat, lon) + "|" + limit;
  const hit = photonCache.get(key);
  if (hit) return hit;
  try {
    const { value } = await fallbackChain([
      { id: "photon", run: async () => {
        const near = await photonSearch(q, { lat, lon, signal, limit });
        if (!(isFinite(lat) && isFinite(lon))) return near;
        // The view bias can bury a city under local streets ("Milwaukee" near Chicago): also ask for places anywhere.
        const far = await photonSearch(q, { signal, limit: 4, osmTag: "place" }).catch((e) => { if (e && e.name === "AbortError") throw e; return []; });
        return mixPlaces(near, far, { limit });
      } },
      { id: "openmeteo", run: () => openMeteoSearch(q, { signal, limit }) },
    ]);
    return photonCache.set(key, value);
  } catch (e) { throw explain(e, "search"); }
}

/* ------------------------------------------------ Nominatim (throttled) */

// Serialises Nominatim calls with at least 1.1 s between them (usage policy:
// max 1/s, cache results). Answers are cached for 30 minutes per URL.
export const nominatimGate = makeGate(1100);
const nomiCache = makeCache(200, 30 * 60000);
async function nominatim(path, params, signal) {
  const u = new URL(NOMINATIM + path);
  for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, v);
  const hit = nomiCache.get(u.href);
  if (hit !== undefined) return hit;
  const j = await nominatimGate.run(() => fetchJSON(u.href, { signal, timeout: 15000, retries: 0, ...REFERRER }), signal);
  return nomiCache.set(u.href, j);
}

// bounded: only results inside viewbox ("search this area").
// Nominatim first (street addresses, details); Photon, then Open-Meteo (city names) if it
// is down. Nominatim only ever gets explicit searches, at most one a second.
export async function search(q, { viewbox, bounded = false, signal } = {}) {
  q = String(q || "").trim();
  if (!q) return [];
  const area = bounded && viewbox ? viewbox : null;
  try {
    const { value } = await fallbackChain([
      { id: "nominatim", run: async () => {
        const base = { format: "jsonv2", q, limit: 15, addressdetails: 1, extratags: 1 };
        const near = (await nominatim("/search", { ...base, viewbox: viewbox ? viewbox.join(",") : null, bounded: area ? 1 : null }, signal)).map(placeFromNominatim);
        if (!viewbox || area) return near; // "search this area" stays inside the area
        // The viewbox only biases, but strongly: also ask without it so a city elsewhere ("Milwaukee" from Chicago) is not lost.
        const far = await nominatim("/search", { ...base, limit: 6 }, signal).then((r) => r.map(placeFromNominatim)).catch((e) => { if (e && e.name === "AbortError") throw e; return []; });
        return mixPlaces(near, far, { limit: 15 });
      } },
      { id: "photon", run: async () => {
        const [x1, y1, x2, y2] = area || [];
        return photonSearch(q, { signal, limit: 15, bbox: area ? [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)] : null });
      } },
      { id: "openmeteo", run: async () => inViewbox(await openMeteoSearch(q, { signal, limit: 15 }), area) },
    ]);
    return value;
  } catch (e) { throw explain(e, "search"); }
}

export async function reverse(lat, lon, { signal, zoom = 18 } = {}) {
  try {
    const { value } = await fallbackChain([
      { id: "nominatim", run: async () => {
        const j = await nominatim("/reverse", { format: "jsonv2", lat: (+lat).toFixed(6), lon: (+lon).toFixed(6), zoom, addressdetails: 1, extratags: 1 }, signal);
        return j.error ? null : placeFromNominatim(j);
      } },
      { id: "photon", run: async () => {
        const u = new URL(PHOTON_REVERSE);
        u.searchParams.set("lat", (+lat).toFixed(6)); u.searchParams.set("lon", (+lon).toFixed(6));
        const lang = photonLang(); if (lang) u.searchParams.set("lang", lang);
        const j = await photonGate.run(() => fetchJSON(u.href, { signal, timeout: 10000, retries: 0, ...REFERRER }), signal);
        return j.features && j.features[0] ? placeFromPhoton(j.features[0]) : null;
      } },
    ]);
    return value;
  } catch (e) { throw explain(e, "address lookup"); }
}

// Country (ISO code + name) at a point, e.g. for travel info. Cached per ~0.25°.
const countryCache = new Map();
export async function countryAt(lat, lon, { signal } = {}) {
  const key = `${(Math.round(lat * 4) / 4).toFixed(2)},${(Math.round(lon * 4) / 4).toFixed(2)}`;
  if (countryCache.has(key)) return countryCache.get(key);
  try {
    const j = await nominatim("/reverse", { format: "jsonv2", lat: (+lat).toFixed(5), lon: (+lon).toFixed(5), zoom: 3, addressdetails: 1 }, signal);
    const a = (j && j.address) || {};
    const r = a.country_code ? { code: a.country_code.toUpperCase(), name: a.country || "" } : null;
    countryCache.set(key, r);
    return r;
  } catch (e) { throw explain(e, "country lookup"); }
}

// Full OSM details (opening hours, phone, website...) for "N123"/"W123"/"R123".
const detailCache = new Map();
export async function details(osm, { signal } = {}) {
  if (!osmRef(osm)) return null; // only "N123"/"W1"/"R2" ever reaches the lookup
  if (detailCache.has(osm)) return detailCache.get(osm);
  try {
    const j = await nominatim("/lookup", { format: "jsonv2", osm_ids: osm, addressdetails: 1, extratags: 1 }, signal);
    const p = j && j[0] ? placeFromNominatim(j[0]) : null;
    detailCache.set(osm, p);
    return p;
  } catch (e) { throw explain(e, "place details"); }
}

/* ------------------------------------------------ Overpass categories */

export const CATEGORIES = [
  { id: "restaurant", label: "Restaurants", icon: "restaurant", q: ['nwr["amenity"~"^(restaurant|fast_food)$"]'] },
  { id: "cafe", label: "Cafés", icon: "cafe", q: ['nwr["amenity"="cafe"]'] },
  { id: "fuel", label: "Gas", icon: "fuel", q: ['nwr["amenity"="fuel"]'], along: true },
  { id: "ev", label: "EV charging", icon: "ev", q: ['nwr["amenity"="charging_station"]'], along: true },
  { id: "parking", label: "Parking", icon: "parking", q: ['nwr["amenity"="parking"]["access"!~"^(private|no|customers)$"]'] },
  { id: "transit", label: "Transit stops", icon: "bus", q: ['node["highway"="bus_stop"]', 'nwr["railway"~"^(station|halt|tram_stop)$"]', 'node["public_transport"="station"]'] },
  { id: "supermarket", label: "Supermarkets", icon: "cart", q: ['nwr["shop"="supermarket"]'], along: true },
  { id: "pharmacy", label: "Pharmacies", icon: "pharmacy", q: ['nwr["amenity"="pharmacy"]'] },
  { id: "hospital", label: "Hospitals", icon: "hospital", q: ['nwr["amenity"~"^(hospital|clinic)$"]'] },
  { id: "atm", label: "ATMs", icon: "atm", q: ['nwr["amenity"="atm"]', 'nwr["amenity"="bank"]["atm"="yes"]'] },
  { id: "toilets", label: "Restrooms", icon: "wc", q: ['nwr["amenity"="toilets"]["access"!~"^(private|no|customers)$"]'], along: true },
  { id: "water", label: "Drinking water", icon: "water", q: ['nwr["amenity"="drinking_water"]', 'nwr["drinking_water"="yes"]["amenity"~"^(fountain|water_point)$"]'] },
  { id: "hotel", label: "Hotels", icon: "hotel", q: ['nwr["tourism"~"^(hotel|motel|guest_house|hostel)$"]'], along: true },
  { id: "viewpoint", label: "Viewpoints", icon: "visibility", q: ['nwr["tourism"="viewpoint"]'] },
  { id: "historic", label: "Historic sites", icon: "historic", q: ['nwr["historic"~"^(castle|monument|memorial|ruins|archaeological_site|fort|manor|city_gate|church|monastery|tower|building)$"]["name"]', 'nwr["tourism"="museum"]["name"]'] },
  { id: "police", label: "Police", icon: "shield", q: ['nwr["amenity"="police"]'] },
  { id: "aed", label: "Defibrillators", icon: "heart", q: ['node["emergency"="defibrillator"]'] },
];

export function overpassQuery(cat, bbox, max = 200) {
  const [w, s, e, n] = bbox;
  const b = `${s.toFixed(5)},${w.toFixed(5)},${n.toFixed(5)},${e.toFixed(5)}`;
  return `[out:json][timeout:25];(${cat.q.map((f) => `${f}(${b});`).join("")});out center tags ${max};`;
}

// POIs of a category inside bbox, nearest to `near` first, at most `limit`.
const abortableSleep = (ms, signal) => new Promise((res, rej) => {
  const t = setTimeout(res, ms);
  if (signal) signal.addEventListener("abort", () => { clearTimeout(t); rej(new DOMException("Aborted", "AbortError")); }, { once: true });
});
// Runs an Overpass QL query on the public servers, with mirrors and the
// exponential backoff they ask for. Results are cached for 10 minutes.
const opCache = makeCache(60, 600000);
// The public servers give each address two query slots: never run more at once.
const opSlots = makeLimiter(2);
export const withOverpassSlot = (fn) => opSlots.run(fn);
export async function overpass(query, { signal } = {}) {
  const hit = opCache.get(query);
  if (hit) return hit;
  return opSlots.run(() => overpassNow(query, signal));
}
async function overpassNow(query, signal) {
  const again = opCache.get(query); // asked twice while waiting for a slot
  if (again) return again;
  if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
  const body = "data=" + encodeURIComponent(query);
  let lastErr;
  // The public servers ask for exponential backoff when they're at capacity.
  for (const wait of [0, 2500, 6000]) {
   if (wait) await abortableSleep(wait, signal);
   for (const url of OVERPASS) {
    try {
      // 45 s safety timeout per mirror so a hung server can't stall forever
      const tsig = AbortSignal.timeout ? AbortSignal.timeout(45000) : undefined;
      const sig = signal && tsig && AbortSignal.any ? AbortSignal.any([signal, tsig]) : signal || tsig;
      const r = await fetch(url, { method: "POST", body, signal: sig, headers: { "Content-Type": "application/x-www-form-urlencoded" }, ...REFERRER });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const text = await r.text();
      if (!text.trim().startsWith("{")) throw new Error("HTTP 503"); // mirrors answer errors as HTML with status 200
      const j = JSON.parse(text);
      if (j.remark && /runtime error|timed out/i.test(j.remark) && !(j.elements || []).length) throw new Error("HTTP 503");
      return opCache.set(query, j);
    } catch (e) {
      if (e.name === "AbortError" || (signal && signal.aborted)) throw e;
      lastErr = e.name === "TimeoutError" ? new Error("HTTP 504") : e;
      if (/HTTP 4(0\d|1\d)/.test(e.message)) break;
    }
   }
  }
  if (lastErr && /HTTP (429|5\d\d)/.test(lastErr.message) && !offline())
    throw new ApiError("OpenStreetMap's places server (Overpass) is overloaded right now. Try again in a minute.", { cause: lastErr });
  throw explain(lastErr, "places");
}
export async function category(cat, bbox, near, { signal, limit = 60 } = {}) {
  const j = await overpass(overpassQuery(cat, bbox), { signal });
  const list = (j.elements || []).map(placeFromOverpass).filter((p) => isFinite(p.lat) && isFinite(p.lon));
  for (const p of list) p.dist = haversine([near[0], near[1]], [p.lon, p.lat]);
  list.sort((a, b) => a.dist - b.dist);
  return list.slice(0, limit);
}
// POIs of a category within `radius` metres of a route line (search along route).
// `line` is a list of [lon, lat] (keep it under ~120 points); results are ordered
// by distance along the route.
export async function categoryAlong(cat, line, cum, { radius = 600, signal, limit = 60 } = {}) {
  const ll = line.map((c) => `${c[1].toFixed(5)},${c[0].toFixed(5)}`).join(",");
  const q = `[out:json][timeout:30];(${cat.q.map((f) => `${f}(around:${radius},${ll});`).join("")});out center tags 300;`;
  const j = await overpass(q, { signal });
  const list = (j.elements || []).map(placeFromOverpass).filter((p) => isFinite(p.lat) && isFinite(p.lon));
  for (const p of list) {
    let best = Infinity, at = 0;
    for (let i = 0; i < line.length; i++) { const d = haversine(line[i], [p.lon, p.lat]); if (d < best) { best = d; at = cum[i]; } }
    p.dist = best; p.along = at;
  }
  list.sort((a, b) => a.along - b.along);
  return list.slice(0, limit);
}

// Speed limit of the road at a point: { kmh, text, name } or null.
// Uses OSM maxspeed tags of the nearest ways (Overpass, cached per ~50 m).
export async function speedLimit(lat, lon, { name, signal } = {}) {
  const q = `[out:json][timeout:10];way(around:22,${lat.toFixed(5)},${lon.toFixed(5)})["highway"]["maxspeed"];out tags 6;`;
  const j = await overpass(q, { signal });
  const ways = j.elements || [];
  if (!ways.length) return null;
  const w = (name && ways.find((x) => x.tags.name === name || x.tags.ref === name)) || ways[0];
  return parseMaxspeed(w.tags.maxspeed, w.tags.name);
}
export function parseMaxspeed(v, name) {
  if (!v) return null;
  const s = String(v).split(";")[0].trim();
  if (s === "none") return { kmh: Infinity, text: "∞", name };
  if (s === "walk") return { kmh: 7, text: "🚶", name };
  let m = s.match(/^(\d+(?:\.\d+)?)\s*mph$/i);
  if (m) return { kmh: +m[1] * 1.609344, mph: +m[1], text: m[1], name };
  m = s.match(/^(\d+(?:\.\d+)?)$/);
  if (m) return { kmh: +m[1], text: m[1], name };
  return null; // implicit values like "DE:urban" aren't numbers
}

/* ------------------------------------------------ OSRM routing */

// Travel modes. `valhalla` is the costing model, `osrm` the fallback profile.
// avoid: which "avoid" options make sense; elev: show an elevation profile.
export const MODES = {
  car: { id: "car", label: "Drive", icon: "car", speed: 13, valhalla: "auto", osrm: "car", avoid: ["tolls", "highways", "ferries", "unpaved"] },
  transit: { id: "transit", label: "Transit", icon: "train", speed: 8, transit: true },
  bike: { id: "bike", label: "Cycle", icon: "bike", speed: 5, valhalla: "bicycle", osrm: "bike", avoid: ["ferries", "unpaved"], elev: true },
  foot: { id: "foot", label: "Walk", icon: "walk", speed: 1.4, valhalla: "pedestrian", osrm: "foot", avoid: ["ferries"], elev: true },
  hike: { id: "hike", label: "Hike", icon: "hike", speed: 1.2, valhalla: "pedestrian", osrm: "foot", avoid: ["ferries"], elev: true,
    costing: { max_hiking_difficulty: 6, walking_speed: 4.2, use_tracks: 1, walkway_factor: 1.5 } },
  // Step-free walking: Valhalla's wheelchair pedestrian type avoids steps and steep slopes where OSM knows about them.
  wheelchair: { id: "wheelchair", label: "Wheelchair", icon: "accessible", speed: 1.1, valhalla: "pedestrian", osrm: "foot", avoid: ["ferries"], elev: true, stepFree: true,
    costing: { type: "wheelchair", max_grade: 6, step_penalty: 1800, use_ferry: 0.2 } },
  scooter: { id: "scooter", label: "Scooter", icon: "scooter", speed: 9, valhalla: "motor_scooter", osrm: "car", avoid: ["ferries"] },
  truck: { id: "truck", label: "Truck", icon: "truck", speed: 11, valhalla: "truck", osrm: "car", avoid: ["tolls", "highways", "ferries", "unpaved"] },
};
export const AVOID_LABELS = { tolls: "Tolls", highways: "Highways", ferries: "Ferries", unpaved: "Unpaved roads" };

// normalizeRoute (OSRM / Valhalla-osrm JSON → route model) lives in routemodel.js so Node tests can use it.
export { normalizeRoute };

// points: [[lon, lat], ...] (2..20). Returns an array of routes (first = best).
// Valhalla first (it honours avoid options and has more profiles); OSRM if
// Valhalla is down. Each route gets .source and, after a fallback, .fallback.
// exclude: [[lon, lat], ...] spots to keep away from ("avoid this road here").
// FOSSGIS routing servers (Valhalla + OSRM): at most one request a second,
// and the same request within a minute is answered from memory.
export const routeGate = makeGate(1000);
const routeCache = makeCache(30, 60000);
async function routerJSON(url, init = {}, signal) {
  const { noCache, ...opts } = init;
  const key = opts.body ? url + "#" + opts.body : url;
  const hit = !noCache && routeCache.get(key);
  if (hit) return hit;
  const { status, j } = await routeGate.run(async () => {
    const r = await fetch(url, { ...opts, signal, ...REFERRER });
    if (r.status === 429) throw new Error("HTTP 429");
    const j = await r.json().catch(() => { throw new Error("HTTP " + (r.ok ? 502 : r.status)); });
    return { status: r.status, j };
  }, signal);
  if (status < 400 && !noCache) routeCache.set(key, { status, j });
  return { status, j };
}
export async function route(mode, points, { alternatives = true, bearing = null, avoid = [], exclude = [], signal } = {}) {
  const M = MODES[mode] || MODES.car;
  const steps = [{ id: "valhalla", run: () => valhallaRoute(M, points, { alternatives, bearing, avoid, exclude, signal }) }];
  if (M.osrm) steps.push({ id: "osrm", run: () => osrmRoute(M.osrm, points, { alternatives, bearing, signal }) });
  // The OSRM demo server only drives: a last resort for the car-like modes.
  if (M.osrm === "car") steps.push({ id: "osrm-demo", run: () => osrmRoute("car", points, { alternatives, bearing, signal, base: OSRM_DEMO, source: "osrm-demo" }) });
  // A real "no route" answer isn't hidden behind a fallback (Valhalla's own limits are: OSRM has none).
  const { value: routes, id } = await fallbackChain(steps, { isFinal: routeIsFinal });
  if (id !== "valhalla") routes.forEach((r) => { r.mode = mode; r.fallback = true; r.ignoredAvoid = avoid.length > 0 || exclude.length > 0; });
  return routes;
}
function valhallaCosting(M, avoid) {
  const o = { ...(M.costing || {}) };
  if (avoid.includes("tolls")) o.use_tolls = 0;
  if (avoid.includes("highways")) o.use_highways = 0;
  if (avoid.includes("ferries")) o.use_ferry = 0;
  // Unpaved: cars/trucks skip them entirely; bikes strongly avoid rough surfaces.
  if (avoid.includes("unpaved")) { if (M.valhalla === "bicycle") o.avoid_bad_surfaces = 1; else o.exclude_unpaved = true; }
  if (M.valhalla === "bicycle") o.bicycle_type = "Hybrid";
  return o;
}
// Valhalla's exclude_locations: each spot removes the nearest road edges from the search.
export function excludeLocations(list) {
  return (list || []).filter((p) => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1])).slice(0, 10)
    .map(([lon, lat]) => ({ lat: +(+lat).toFixed(6), lon: +(+lon).toFixed(6) }));
}
async function valhallaRoute(M, points, { alternatives, bearing, avoid, exclude = [], signal }) {
  const locations = points.map(([lon, lat], i) => {
    const l = { lat: +(+lat).toFixed(6), lon: +(+lon).toFixed(6) };
    if (i === 0 && bearing != null && isFinite(bearing)) { l.heading = Math.round(bearing) % 360; l.heading_tolerance = 60; }
    return l;
  });
  const req = { locations, costing: M.valhalla, costing_options: { [M.valhalla]: valhallaCosting(M, avoid) }, format: "osrm", shape_format: "geojson",
    alternates: alternatives && points.length === 2 ? 2 : 0, units: "kilometers", language: "en-US", directions_options: { units: "kilometers" } };
  const ex = excludeLocations(exclude);
  if (ex.length) req.exclude_locations = ex;
  let j, status = 0;
  try {
    ({ status, j } = await routerJSON(VALHALLA + "/route?json=" + encodeURIComponent(JSON.stringify(req)), {}, signal));
  } catch (e) { throw explain(e, "routing"); }
  if (j.code === "Ok" && j.routes && j.routes.length) return j.routes.map((r) => Object.assign(normalizeRoute(r, M.id), { source: "valhalla", avoid }));
  const msg = String(j.error || j.message || "");
  // 442/443 = no path; 171/170/158 = point too far from a road; 154 = over the distance limit
  const code = j.error_code || 0;
  if (j.code === "NoRoute" || code === 442 || code === 443 || /no path|impossible route/i.test(msg))
    throw new ApiError(avoid.length || ex.length ? "No route found with these avoid options. Try allowing tolls, highways or ferries" + (ex.length ? ", or clear the spots you chose to avoid." : ".") : "No route found between these places with this mode of travel.", { retryable: false, final: true });
  if (code === 170 || code === 171 || /no suitable edges/i.test(msg))
    throw new ApiError("One of the points is too far from any road or path. Try a point closer to a road.", { retryable: false, final: true });
  if (code === 154 || /exceeds the max/i.test(msg)) throw new ApiError("This route is too long for this travel mode on the free routing server.", { retryable: false });
  throw new ApiError(msg || `The routing service couldn't plan this route (HTTP ${status}).`, { retryable: status >= 500 || status === 429 });
}

async function osrmRoute(profile, points, { alternatives = true, bearing = null, signal, base: baseUrl = null, source = "osrm" } = {}) {
  const mode = profile;
  const base = baseUrl || OSRM[profile] || OSRM.car;
  const coords = points.map((p) => `${(+p[0]).toFixed(6)},${(+p[1]).toFixed(6)}`).join(";");
  const u = new URL(base + coords);
  u.searchParams.set("overview", "full");
  u.searchParams.set("geometries", "geojson");
  u.searchParams.set("steps", "true");
  u.searchParams.set("alternatives", alternatives && points.length === 2 ? "true" : "false");
  if (bearing != null && isFinite(bearing)) u.searchParams.set("bearings", `${Math.round(bearing) % 360},60` + ";".repeat(points.length - 1));
  let j;
  try {
    ({ j } = await routerJSON(u.href, {}, signal));
  } catch (e) { throw explain(e, "routing"); }
  if (j.code !== "Ok") {
    const msg = {
      NoRoute: "No route found between these places with this mode of travel.",
      NoSegment: "One of the points is too far from any road or path. Try a point closer to a road.",
      TooBig: "Too many stops for one route.",
      InvalidValue: "The routing service didn't accept one of the points.",
    }[j.code] || j.message || "The routing service couldn't plan this route.";
    throw new ApiError(msg, { retryable: !["NoRoute", "NoSegment", "TooBig", "InvalidValue"].includes(j.code) });
  }
  return j.routes.map((r) => Object.assign(normalizeRoute(r, mode), { source }));
}

// Metres of unpaved road along a Valhalla route (trace_attributes with
// edge_walk on the route's own shape). On demand only, cached on the route.
export async function unpavedAlong(route, { signal } = {}) {
  if (route.unpaved != null) return route.unpaved;
  if (route.source !== "valhalla") throw new ApiError("Road surfaces can only be checked on routes from the main router.", { retryable: false });
  const M = MODES[route.mode] || MODES.car;
  const shape = [];
  for (const c of route.coords) { const l = shape[shape.length - 1]; if (!l || l.lon !== c[0] || l.lat !== c[1]) shape.push({ lat: c[1], lon: c[0] }); }
  if (shape.length > 16000) throw new ApiError("This route is too long to check road surfaces.", { retryable: false });
  let j;
  try {
    ({ j } = await routerJSON(VALHALLA + "/trace_attributes", { method: "POST", headers: { "Content-Type": "application/json" }, noCache: true,
      body: JSON.stringify({ shape, costing: M.valhalla || "auto", shape_match: "edge_walk", filters: { attributes: ["edge.unpaved", "edge.surface", "edge.length"], action: "include" } }) }, signal));
  } catch (e) { throw explain(e, "road surface"); }
  if (!Array.isArray(j.edges)) throw new ApiError(j.error || "Couldn't check the road surfaces on this route.", { retryable: false });
  route.unpaved = unpavedFromEdges(j.edges);
  return route.unpaved;
}

/* ------------------------------------------------ area results as route points */

// The router's own snapping (Valhalla /locate), ignoring ferry edges: the nearest road to a point that may be in a lake.
export async function snapToLand(mode, lat, lon, { signal } = {}) {
  const M = MODES[mode] || MODES.car;
  const req = { locations: probeRing(lat, lon), costing: M.valhalla || "auto", verbose: true, minimum_reachability: 50 };
  try {
    const { j } = await routerJSON(VALHALLA + "/locate", { method: "POST", body: JSON.stringify(req), headers: { "content-type": "application/json" } }, signal);
    return pickLandPoint(j, { lat: +lat, lon: +lon });
  } catch (e) { if (e && e.name === "AbortError") throw e; return null; }
}
// A county, state or region picked as a route start/end → { lat, lon, hint } for routing (or null for an ordinary place).
// Prefers the area's main city (looked up by its name); else snaps to the nearest non-ferry road.
export async function areaRoutePoint(p, mode = "car", { signal } = {}) {
  if (!isAreaPlace(p)) return null;
  const q = areaCityQuery(p);
  if (q) {
    try {
      const city = pickMainCity(p, await search(q, { signal }));
      if (city) return { lat: city.lat, lon: city.lon, hint: areaHint(p, city), city: city.name };
    } catch (e) { if (e && e.name === "AbortError") throw e; }
  }
  const snap = await snapToLand(mode, p.lat, p.lon, { signal });
  return { lat: snap ? snap.lat : +p.lat, lon: snap ? snap.lon : +p.lon, hint: areaHint(p, null), snapped: !!snap };
}

/* ------------------------------------------------ isochrones + heights (Valhalla) */

// Areas reachable within each of `minutes` → [{ minutes, rings: [[lon,lat]...] }], biggest first.
export async function isochrone(mode, lon, lat, minutes = [10, 20, 30], { avoid = [], signal } = {}) {
  const M = MODES[mode] || MODES.car;
  const req = { locations: [{ lat: +lat.toFixed(6), lon: +lon.toFixed(6) }], costing: M.valhalla || "auto", costing_options: { [M.valhalla || "auto"]: valhallaCosting(M, avoid) },
    contours: minutes.map((t) => ({ time: t })), polygons: true, denoise: 0.4, generalize: 40 };
  let j;
  try { j = await routeGate.run(() => fetchJSON(VALHALLA + "/isochrone?json=" + encodeURIComponent(JSON.stringify(req)), { signal, timeout: 30000, retries: 1, ...REFERRER }), signal); }
  catch (e) { throw explain(e, "reachability"); }
  if (!j.features) throw new ApiError(j.error || "Couldn't compute the reachable area here.", { retryable: false });
  return j.features.map((f) => {
    const g = f.geometry, polys = g.type === "MultiPolygon" ? g.coordinates : [g.coordinates];
    return { minutes: f.properties.contour, rings: polys.map((p) => p[0]) };
  }).sort((a, b) => b.minutes - a.minutes);
}

// Elevation along a line: [[metresAlong, metresHigh], ...]. Valhalla /height,
// Open-Meteo's elevation API as the fallback.
export async function elevationProfile(coords, { signal } = {}) {
  const pts = sampleLine(coords, 160);
  try {
    const { status, j } = await routerJSON(VALHALLA + "/height", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ range: true, height_precision: 0, shape: pts.map((p) => ({ lat: +p.point[1].toFixed(6), lon: +p.point[0].toFixed(6) })) }) }, signal);
    if (status >= 400) throw new Error("HTTP " + status);
    if (Array.isArray(j.range_height) && j.range_height.length) return j.range_height.filter((x) => x[1] != null && x[1] > -1000);
    throw new Error("no heights");
  } catch (e) {
    if (e.name === "AbortError") throw e;
  }
  const out = [];
  for (let i = 0; i < pts.length; i += 100) {
    const part = pts.slice(i, i + 100);
    const u = `https://api.open-meteo.com/v1/elevation?latitude=${part.map((p) => p.point[1].toFixed(5)).join(",")}&longitude=${part.map((p) => p.point[0].toFixed(5)).join(",")}`;
    try { const j = await fetchJSON(u, { signal, timeout: 15000 }); j.elevation.forEach((h, k) => out.push([part[k].along, h])); }
    catch (e) { throw explain(e, "elevation"); }
  }
  return out;
}
