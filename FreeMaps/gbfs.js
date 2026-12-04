// Bike share straight from the operators' public GBFS feeds (General
// Bikeshare Feed Specification, versions 1.x, 2.x and 3.x). Only feeds that
// were checked to be keyless and to send CORS headers are listed; everything
// else still comes through CityBikes (bikes.js). The feeds' own ttl is
// respected and nothing is fetched until the bike layer or #/bikes needs it.
// Pure parsing helpers are exported for the tests; no DOM here.
import { haversine } from "./geo.js";

// Verified 2026-12-04 with real requests from a browser origin (all answer
// Access-Control-Allow-Origin: * or echo the origin). `cb` = the CityBikes
// network id for the same system, which is skipped when the operator feed works.
// Rejected (checked the same day): Vélib' Paris and Donkey Republic (no CORS
// header), PubliBike Zürich and Bordeaux V3 (need a key), Edinburgh (feed
// gone), Helsinki, Stockholm, Vancouver and Buenos Aires (unreachable),
// Lyft Columbus (empty station list).
export const GBFS_SYSTEMS = [
  { id: "citibike-nyc", name: "Citi Bike", city: "New York", lat: 40.73, lon: -73.98, km: 35, url: "https://gbfs.citibikenyc.com/gbfs/2.3/gbfs.json", cb: "citi-bike-nyc" },
  { id: "divvy", name: "Divvy", city: "Chicago", lat: 41.88, lon: -87.65, km: 40, url: "https://gbfs.divvybikes.com/gbfs/2.3/gbfs.json", cb: "divvy" },
  { id: "baywheels", name: "Bay Wheels", city: "San Francisco Bay Area", lat: 37.6, lon: -122.2, km: 70, url: "https://gbfs.baywheels.com/gbfs/2.3/gbfs.json", cb: "bay-wheels" },
  { id: "capital-bikeshare", name: "Capital Bikeshare", city: "Washington, DC", lat: 38.9, lon: -77.03, km: 40, url: "https://gbfs.capitalbikeshare.com/gbfs/2.3/gbfs.json", cb: "capital-bikeshare" },
  { id: "bluebikes", name: "Bluebikes", city: "Boston", lat: 42.36, lon: -71.07, km: 30, url: "https://gbfs.bluebikes.com/gbfs/gbfs.json", cb: "blue-bikes" },
  { id: "biketown", name: "BIKETOWN", city: "Portland", lat: 45.52, lon: -122.67, km: 25, url: "https://gbfs.biketownpdx.com/gbfs/gbfs.json", cb: "biketown" },
  { id: "indego", name: "Indego", city: "Philadelphia", lat: 39.95, lon: -75.17, km: 25, url: "https://gbfs.bcycle.com/bcycle_indego/gbfs.json", cb: "indego" },
  { id: "bikeshare-toronto", name: "Bike Share Toronto", city: "Toronto", lat: 43.66, lon: -79.39, km: 35, url: "https://tor.publicbikesystem.net/ube/gbfs/v1/", cb: "bixi-toronto" },
  { id: "bixi", name: "BIXI", city: "Montréal", lat: 45.51, lon: -73.58, km: 30, url: "https://gbfs.velobixi.com/gbfs/gbfs.json", cb: "bixi-montreal" },
  { id: "ecobici", name: "Ecobici", city: "Mexico City", lat: 19.42, lon: -99.17, km: 25, url: "https://gbfs.mex.lyftbikes.com/gbfs/gbfs.json", cb: "ecobici" },
  { id: "bikerio", name: "Bike Rio", city: "Rio de Janeiro", lat: -22.95, lon: -43.2, km: 35, url: "https://riodejaneiro-br.publicbikesystem.net/customer/gbfs/v2/gbfs.json", cb: "bikerio" },
  { id: "bikesampa", name: "Bike Sampa", city: "São Paulo", lat: -23.56, lon: -46.66, km: 30, url: "https://saopaulo.publicbikesystem.net/customer/gbfs/v2/gbfs.json", cb: "bikesampa" },
  { id: "oslo-bysykkel", name: "Oslo Bysykkel", city: "Oslo", lat: 59.92, lon: 10.75, km: 20, url: "https://gbfs.urbansharing.com/oslobysykkel.no/gbfs.json", cb: "oslo-bysykkel" },
  { id: "bergen-bysykkel", name: "Bergen Bysykkel", city: "Bergen", lat: 60.39, lon: 5.33, km: 20, url: "https://gbfs.urbansharing.com/bergenbysykkel.no/gbfs.json", cb: "bergen-bysykkel" },
  { id: "trondheim-bysykkel", name: "Trondheim Bysykkel", city: "Trondheim", lat: 63.43, lon: 10.4, km: 20, url: "https://gbfs.urbansharing.com/trondheimbysykkel.no/gbfs.json", cb: "trondheim-bysykkel" },
  { id: "nextbike-berlin", name: "nextbike", city: "Berlin", lat: 52.51, lon: 13.39, km: 30, url: "https://gbfs.nextbike.net/maps/gbfs/v2/nextbike_bn/gbfs.json", cb: "nextbike-berlin" },
  { id: "nextbike-leipzig", name: "nextbike", city: "Leipzig", lat: 51.34, lon: 12.37, km: 20, url: "https://gbfs.nextbike.net/maps/gbfs/v2/nextbike_le/gbfs.json", cb: "nextbike-leipzig" },
  { id: "bicing", name: "Bicing", city: "Barcelona", lat: 41.39, lon: 2.17, km: 15, url: "https://barcelona-sp.publicbikesystem.net/customer/gbfs/v2/gbfs.json", cb: "bicing" },
  { id: "bicimad", name: "BiciMAD", city: "Madrid", lat: 40.42, lon: -3.7, km: 20, url: "https://madrid.publicbikesystem.net/customer/gbfs/v2/gbfs.json", cb: "bicimad" },
  { id: "velov", name: "Vélo'v", city: "Lyon", lat: 45.76, lon: 4.85, km: 20, url: "https://download.data.grandlyon.com/files/rdata/jcd_jcdecaux.jcdvelov/gbfs.json", cb: "velov" },
];

/* ------------------------------------------------ pure parsing */

// GBFS strings are plain in 1.x/2.x and [{ text, language }] in 3.x.
export function gbfsText(v, lang = "en") {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) { const hit = v.find((x) => x && x.language && x.language.toLowerCase().startsWith(lang)) || v[0]; return hit ? String(hit.text || "") : ""; }
  return String(v);
}
// Root gbfs.json → { name: url } for the feeds (v1/v2 nest them per language).
export function gbfsFeeds(root, lang = "en") {
  const d = (root && root.data) || {};
  let feeds = Array.isArray(d.feeds) ? d.feeds : null;
  if (!feeds) {
    const langs = Object.keys(d);
    const k = langs.find((x) => x.toLowerCase().startsWith(lang)) || langs[0];
    feeds = (k && d[k] && d[k].feeds) || [];
  }
  const out = {};
  for (const f of feeds) if (f && f.name && f.url) out[f.name] = f.url;
  return out;
}
// Seconds the operator wants a feed cached for (clamped to 15 s … 10 min).
export const gbfsTtl = (j, fallback = 60) => { const t = +(j && j.ttl); return Math.max(15, Math.min(600, isFinite(t) && t > 0 ? t : fallback)); };
// last_reported: POSIX seconds (1.x/2.x) or an ISO date (3.x) → ms.
// Placeholder values (Citi Bike reports 86400 for stations out of service) give null.
export function gbfsTime(v) {
  if (v == null || v === "") return null;
  const t = typeof v === "number" ? (v > 1e12 ? v : v * 1000) : Date.parse(v);
  return isFinite(t) && t > 946684800000 ? t : null;
}
// Vehicle types (2.1+) → Set of type ids that have a motor.
export function motorTypes(vt) {
  const s = new Set();
  for (const t of (vt && vt.data && vt.data.vehicle_types) || []) if (t.propulsion_type && t.propulsion_type !== "human") s.add(t.vehicle_type_id);
  return s;
}
// station_information + station_status → the station model bikes.js uses.
export function mergeStations(info, status, sys, { motors = null } = {}) {
  const st = new Map();
  for (const s of (status && status.data && status.data.stations) || []) st.set(String(s.station_id), s);
  const out = [];
  for (const i of (info && info.data && info.data.stations) || []) {
    const lat = +i.lat, lon = +i.lon;
    if (!isFinite(lat) || !isFinite(lon) || (lat === 0 && lon === 0)) continue;
    const s = st.get(String(i.station_id)) || {};
    const bikes = s.num_bikes_available ?? s.num_vehicles_available ?? null;
    let ebikes = s.num_ebikes_available ?? null;
    if (ebikes == null && Array.isArray(s.vehicle_types_available) && motors && motors.size)
      ebikes = s.vehicle_types_available.reduce((a, v) => a + (motors.has(v.vehicle_type_id) ? +v.count || 0 : 0), 0);
    const flag = (v) => v === true || v === 1 || v === "1" || v === "true";
    const known = Object.keys(s).length > 0;
    out.push({
      id: String(i.station_id), net: "gbfs:" + sys.id, netName: sys.city ? `${sys.name} (${sys.city})` : sys.name, source: "gbfs",
      name: gbfsText(i.name) || "Station", lat, lon,
      bikes: bikes == null ? null : +bikes, docks: s.num_docks_available == null ? null : +s.num_docks_available, ebikes: ebikes == null ? null : +ebikes,
      slots: i.capacity == null ? null : +i.capacity,
      renting: known ? flag(s.is_renting ?? true) && flag(s.is_installed ?? true) : false,
      returning: known ? flag(s.is_returning ?? true) : false,
      address: gbfsText(i.address) || "", updated: gbfsTime(s.last_reported), virtual: flag(i.is_virtual_station),
    });
  }
  return out;
}
// Systems whose service area could cover a point, nearest first.
export function systemsNear(lon, lat, km = 40, list = GBFS_SYSTEMS) {
  return list.map((s) => ({ s, d: haversine([lon, lat], [s.lon, s.lat]) }))
    .filter((x) => x.d < Math.max(km, x.s.km || 0) * 1000).sort((a, b) => a.d - b.d).map((x) => x.s).slice(0, 2);
}
// CityBikes stations that aren't the same physical station as a GBFS one
// (within `m` metres): a coarse grid keeps this fast for thousands of stations.
export function dedupeStations(primary, extra, m = 35) {
  if (!primary.length || !extra.length) return extra;
  const cell = 0.001; // ~111 m of latitude
  const grid = new Map();
  const key = (la, lo) => Math.floor(la / cell) + ":" + Math.floor(lo / cell);
  for (const p of primary) { const k = key(p.lat, p.lon); (grid.get(k) || grid.set(k, []).get(k)).push(p); }
  return extra.filter((e) => {
    const r = Math.floor(e.lat / cell), c = Math.floor(e.lon / cell);
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      for (const p of grid.get((r + dr) + ":" + (c + dc)) || []) if (haversine([p.lon, p.lat], [e.lon, e.lat]) < m) return false;
    }
    return true;
  });
}

/* ------------------------------------------------ network (cached per ttl) */

const C = new Map(); // url → { t, ttl, j } (memory only: station lists are big and change all the time)
// Oslo, Bergen and Trondheim (Urban Sharing) ask every client to identify itself.
const headersFor = (url) => (/urbansharing\.com/.test(url) ? { "Client-Identifier": "freecore-freemaps" } : {});
async function getJSON(url, { force = false, minTtl = 15, signal } = {}) {
  const hit = C.get(url);
  if (hit && Date.now() - hit.t < (force ? minTtl : hit.ttl) * 1000) return hit.j;
  const r = await fetch(url, { headers: headersFor(url), signal, cache: "no-store" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const j = await r.json();
  C.set(url, { t: Date.now(), ttl: gbfsTtl(j), j });
  if (C.size > 80) C.delete(C.keys().next().value);
  return j;
}
const roots = new Map(); // system id → feeds (kept for the session)
export async function systemStations(sys, { force = false, signal } = {}) {
  let feeds = roots.get(sys.id);
  if (!feeds) {
    feeds = gbfsFeeds(await getJSON(sys.url, { signal }));
    if (!feeds.station_information || !feeds.station_status) throw new Error("This feed has no docked stations");
    roots.set(sys.id, feeds);
  }
  const [info, status] = await Promise.all([
    getJSON(feeds.station_information, { signal }).then((j) => { const e = C.get(feeds.station_information); if (e) e.ttl = Math.max(e.ttl, 3600); return j; }), // locations rarely change
    getJSON(feeds.station_status, { force, signal }),
  ]);
  let motors = null;
  if (feeds.vehicle_types) { try { const vt = await getJSON(feeds.vehicle_types, { signal }); const e = C.get(feeds.vehicle_types); if (e) e.ttl = Math.max(e.ttl, 3600); motors = motorTypes(vt); } catch {} }
  return mergeStations(info, status, sys, { motors });
}
