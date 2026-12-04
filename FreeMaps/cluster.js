// Marker clustering for big saved-places lists (pure, no DOM). Points inside
// the view (plus a margin) are grouped on a screen-pixel grid at the current
// zoom; groups of one stay single markers. Keeps the map fast with thousands
// of imported places: only what's on screen gets a DOM element.
import { lonLatToPixel, wrapLon } from "./geo.js";

// points: [{ lon, lat, ... }]. bounds: [w, s, e, n] or null (all).
// Returns [{ lon, lat, count, items }] (lon/lat = mean of the group).
export function clusterPoints(points, { zoom = 10, bounds = null, cell = 80, minZoomSingles = 17, margin = 0.15 } = {}) {
  let inView = points;
  if (bounds) {
    const [w, s, e, n] = bounds;
    const mx = (e - w) * margin, my = (n - s) * margin;
    const W = w - mx, E = e + mx, S = s - my, N = n + my;
    const crosses = E - W >= 360;
    inView = points.filter((p) => p.lat >= S && p.lat <= N && (crosses || inLon(p.lon, W, E)));
  }
  // Close in: everything single.
  if (zoom >= minZoomSingles) return inView.map((p) => ({ lon: p.lon, lat: p.lat, count: 1, items: [p] }));
  const z = Math.max(0, Math.round(zoom));
  const cells = new Map();
  for (const p of inView) {
    const { x, y } = lonLatToPixel(p.lon, p.lat, z);
    const key = Math.floor(x / cell) + ":" + Math.floor(y / cell);
    let c = cells.get(key);
    if (!c) cells.set(key, (c = { sx: 0, sy: 0, items: [] }));
    c.sx += p.lon; c.sy += p.lat; c.items.push(p);
  }
  return [...cells.values()].map((c) => ({ lon: c.sx / c.items.length, lat: c.sy / c.items.length, count: c.items.length, items: c.items }));
}

function inLon(lon, w, e) {
  if (w >= -180 && e <= 180) return lon >= w && lon <= e;
  const L = wrapLon(lon), W = wrapLon(w), E = wrapLon(e);
  return W <= E ? L >= W && L <= E : L >= W || L <= E;
}

// Bounding box of a cluster's items ([w, s, e, n]) for "zoom to see them".
export function clusterBounds(items) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const p of items) { if (p.lon < w) w = p.lon; if (p.lon > e) e = p.lon; if (p.lat < s) s = p.lat; if (p.lat > n) n = p.lat; }
  return [w, s, e, n];
}

// Paging for long lists: the first `page` items, then "Show more" adds another page.
export function pageSlice(items, shown, page = 200) {
  const n = Math.min(items.length, Math.max(page, shown || 0));
  return { items: items.slice(0, n), more: items.length - n };
}
