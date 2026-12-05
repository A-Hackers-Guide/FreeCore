// Saved map view records (pure, no DOM).
import { formatLatLon } from "./geo.js";

export const MAX_VIEWS = 40;

// Pure: a view record from map state; sanitises what comes back from storage.
export function makeView({ name, center, zoom, bearing = 0, layer = "osm", overlays = [] }, now = Date.now()) {
  const [lon, lat] = center || [];
  if (!isFinite(lon) || !isFinite(lat) || !isFinite(zoom)) return null;
  return {
    id: now.toString(36) + Math.random().toString(36).slice(2, 5),
    name: String(name || formatLatLon(lat, lon, 3)).trim().slice(0, 60) || formatLatLon(lat, lon, 3),
    lon: +(+lon).toFixed(6), lat: +(+lat).toFixed(6), zoom: Math.max(1, Math.min(20, +(+zoom).toFixed(2))),
    bearing: +((+bearing || 0) % 360).toFixed(1), layer: String(layer || "osm"), overlays: Array.isArray(overlays) ? overlays.filter((x) => typeof x === "string").slice(0, 12) : [],
    created: now,
  };
}
// Pure: padding for fitting a route/area into the visible part of the map.
// `p` is the area covered by the panel, sheet and top bar (app.padding()).
// On top of that it leaves room for the markers drawn at the ends (pins
// stand ~40 px above their point, the start dot is ~12 px wide), and on
// phones for the column of map buttons on the right, so the whole route plus
// its markers sits in the visible area with a margin instead of touching the
// top edge.
export function fitPadding(p, { mobile = false } = {}) {
  const n = (v) => (isFinite(v) ? Math.max(0, +v) : 0);
  return { top: n(p.top) + 48, right: n(p.right) + (mobile ? 44 : 16), bottom: n(p.bottom) + 16, left: n(p.left) + 16 };
}
// Pure: bounding box [w, s, e, n] of the directions points that have
// coordinates ("Your location" counts only when there's a fix in `last`), or
// null when none do. Directions shows this area while there's no route yet
// (e.g. location permission denied), instead of leaving the whole world on screen.
export function knownBox(points, last) {
  const ll = (points || []).map((p) => !p ? null : p.me ? (last && isFinite(last.lon) && isFinite(last.lat) ? [+last.lon, +last.lat] : null)
    : p.lat != null && p.lon != null && p.lat !== "" && p.lon !== "" && isFinite(p.lat) && isFinite(p.lon) ? [+p.lon, +p.lat] : null).filter(Boolean);
  if (!ll.length) return null;
  const lons = ll.map((c) => c[0]), lats = ll.map((c) => c[1]);
  return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
}
// Hash for a view ("#/@lat,lon,zoomz,bearingb") so it can also be shared as a link.
export const viewHash = (v) => `/@${v.lat.toFixed(5)},${v.lon.toFixed(5)},${v.zoom}z${v.bearing ? "," + v.bearing + "b" : ""}`;
