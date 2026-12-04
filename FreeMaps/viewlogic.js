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
// Hash for a view ("#/@lat,lon,zoomz,bearingb") so it can also be shared as a link.
export const viewHash = (v) => `/@${v.lat.toFixed(5)},${v.lon.toFixed(5)},${v.zoom}z${v.bearing ? "," + v.bearing + "b" : ""}`;
