// Offline area packs (pure, no DOM, unit-tested): classify OpenStreetMap
// features, turn an Overpass answer into a compact pack, search its places.
import { haversine } from "./geo.js";

/* ------------------------------------------------ pack building (pure) */

// Feature classes, drawn in this order (areas first, then lines by importance).
export const KINDS = {
  water: { area: true, z: 0 }, wood: { area: true, z: 0 }, park: { area: true, z: 0 }, urban: { area: true, z: 0 },
  river: { z: 1, w: 3 }, stream: { z: 1, w: 1, minZ: 13 }, rail: { z: 5, w: 1.5 },
  path: { z: 2, w: 0.9, minZ: 15 }, track: { z: 2, w: 1, minZ: 14 }, service: { z: 3, w: 1.4, minZ: 15 },
  minor: { z: 4, w: 2.4, minZ: 13 }, tertiary: { z: 6, w: 3.2, minZ: 12 }, secondary: { z: 7, w: 3.8, minZ: 10 },
  primary: { z: 8, w: 4.4, minZ: 8 }, trunk: { z: 9, w: 5, minZ: 6 }, motorway: { z: 10, w: 5.5, minZ: 5 },
};
export function classify(t) {
  const hw = t.highway;
  if (hw) {
    if (/^motorway/.test(hw)) return "motorway";
    if (/^trunk/.test(hw)) return "trunk";
    if (/^primary/.test(hw)) return "primary";
    if (/^secondary/.test(hw)) return "secondary";
    if (/^tertiary/.test(hw)) return "tertiary";
    if (/^(residential|unclassified|living_street|road|busway)$/.test(hw)) return "minor";
    if (hw === "service") return "service";
    if (hw === "track") return "track";
    if (/^(footway|path|cycleway|bridleway|steps|pedestrian)$/.test(hw)) return "path";
    return null;
  }
  if (t.railway) return /^(rail|light_rail|subway|tram|narrow_gauge)$/.test(t.railway) ? "rail" : null;
  if (t.waterway) return t.waterway === "river" || t.waterway === "canal" ? "river" : "stream";
  if (t.natural === "water" || t.landuse === "reservoir" || t.landuse === "basin") return "water";
  if (t.natural === "wood" || t.landuse === "forest") return "wood";
  if (/^(park|garden|pitch|nature_reserve|recreation_ground)$/.test(t.leisure || "") || /^(grass|meadow|cemetery|recreation_ground|village_green|allotments)$/.test(t.landuse || "")) return "park";
  if (/^(residential|commercial|retail|industrial)$/.test(t.landuse || "")) return "urban";
  return null;
}
export const POI_KEYS = ["amenity", "shop", "tourism", "leisure", "historic", "office", "craft", "healthcare", "railway", "public_transport"];
const KEEP_TAGS = ["opening_hours", "phone", "contact:phone", "website", "contact:website", "cuisine", "wheelchair", "addr:street", "addr:housenumber", "addr:city", "brand", "operator"];

// Overpass JSON → compact pack { ways, places, pois, bbox, counts }.
export function buildPack(j, bbox, toPlace) {
  const ways = [], places = [], pois = [];
  for (const el of j.elements || []) {
    const t = el.tags || {};
    if (el.type === "node" && t.place && t.name && /^(city|town|village|suburb|hamlet|neighbourhood|quarter|island|locality)$/.test(t.place)) {
      places.push({ n: t.name, lon: el.lon, lat: el.lat, k: t.place });
      continue;
    }
    if (t.name && POI_KEYS.some((k) => t[k]) && !t.highway && (el.type === "node" || el.center)) {
      const p = toPlace(el);
      if (isFinite(p.lat) && isFinite(p.lon)) {
        const tags = {};
        for (const k of KEEP_TAGS) if (t[k]) tags[k] = t[k];
        for (const k of POI_KEYS) if (t[k]) tags[k] = t[k];
        pois.push({ id: p.id, name: p.name, lat: +p.lat.toFixed(6), lon: +p.lon.toFixed(6), type: p.type, icon: p.icon, osm: p.osm, address: p.address || "", tags });
      }
      if (el.type === "node") continue;
    }
    if (el.type !== "way" || !el.geometry || el.geometry.length < 2) continue;
    const kind = classify(t);
    if (!kind) continue;
    const g = el.geometry;
    const c = new Float32Array(g.length * 2);
    let w = 180, s = 90, e = -180, n = -90;
    for (let i = 0; i < g.length; i++) {
      const lo = g[i].lon, la = g[i].lat;
      c[i * 2] = lo; c[i * 2 + 1] = la;
      if (lo < w) w = lo; if (lo > e) e = lo; if (la < s) s = la; if (la > n) n = la;
    }
    const way = { k: kind, b: [w, s, e, n], c };
    if (t.name && !KINDS[kind].area) way.n = t.name;
    if (t.tunnel === "yes") way.tu = 1;
    if (t.bridge === "yes") way.br = 1;
    ways.push(way);
  }
  ways.sort((a, b) => KINDS[a.k].z - KINDS[b.k].z);
  return { bbox, ways, places, pois, counts: { ways: ways.length, places: places.length, pois: pois.length } };
}

// Places in packs (and saved places) matching a query, nearest first.
export function searchPois(list, q, near, limit = 12) {
  const words = String(q || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const out = [];
  for (const p of list) {
    const hay = norm(p.name) + " " + norm(p.type) + " " + norm(p.address) + " " + norm(p.tags && (p.tags.cuisine || p.tags.amenity || p.tags.shop || p.tags.tourism));
    if (!words.every((w) => hay.includes(w))) continue;
    const starts = norm(p.name).startsWith(words[0]) ? 0 : 1;
    out.push({ p, starts, d: near ? haversine(near, [p.lon, p.lat]) : 0 });
  }
  out.sort((a, b) => a.starts - b.starts || a.d - b.d);
  return out.slice(0, limit).map((x) => x.p);
}

// km² of a [w, s, e, n] box.
export function bboxKm2([w, s, e, n]) {
  const midLat = (s + n) / 2;
  return (haversine([w, midLat], [e, midLat]) / 1000) * (haversine([w, s], [w, n]) / 1000);
}
