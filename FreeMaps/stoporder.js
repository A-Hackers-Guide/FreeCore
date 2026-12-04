// Multi-stop helpers (pure, no DOM): best order for the stops between a fixed
// start and destination, round trips, and the arrival time at each stop.
// Ordering uses straight-line distance, which is close enough to pick an
// order; the router then plans the real roads for that order.
import { haversine } from "./geo.js";

// Length of visiting pts in this order. pts: [[lon, lat], ...]
export function tourLength(order, pts, dist = haversine) {
  let d = 0;
  for (let i = 1; i < order.length; i++) d += dist(pts[order[i - 1]], pts[order[i]]);
  return d;
}

function permute(arr, f) {
  const a = arr.slice(), c = new Array(a.length).fill(0);
  f(a);
  let i = 0;
  while (i < a.length) {
    if (c[i] < i) { const j = i % 2 ? c[i] : 0; [a[j], a[i]] = [a[i], a[j]]; f(a); c[i]++; i = 0; }
    else { c[i] = 0; i++; }
  }
}

// Returns a new order of indices into pts. Index 0 always stays first; the
// last index stays last (the destination). With up to 7 stops in between
// every order is tried; above that, nearest neighbour + 2-opt.
export function optimizeOrder(pts, { dist = haversine } = {}) {
  const n = pts.length;
  if (n <= 3) return pts.map((_, i) => i);
  const mid = [];
  for (let i = 1; i < n - 1; i++) mid.push(i);
  const total = (m) => tourLength([0, ...m, n - 1], pts, dist);
  let best = mid.slice(), bestD = total(mid);
  if (mid.length <= 7) {
    permute(mid, (m) => { const d = total(m); if (d < bestD - 1e-6) { bestD = d; best = m.slice(); } });
  } else {
    // Nearest neighbour from the start...
    const left = new Set(mid), nn = [];
    let cur = 0;
    while (left.size) {
      let b = -1, bd = Infinity;
      for (const k of left) { const d = dist(pts[cur], pts[k]); if (d < bd) { bd = d; b = k; } }
      nn.push(b); left.delete(b); cur = b;
    }
    best = nn; bestD = total(nn);
    // ...then 2-opt until nothing improves.
    let improved = true;
    while (improved) {
      improved = false;
      for (let i = 0; i < best.length - 1; i++) for (let j = i + 1; j < best.length; j++) {
        const cand = best.slice(0, i).concat(best.slice(i, j + 1).reverse(), best.slice(j + 1));
        const d = total(cand);
        if (d < bestD - 1e-6) { best = cand; bestD = d; improved = true; }
      }
    }
  }
  return [0, ...best, n - 1];
}

// True when the order changed anything.
export const orderChanged = (order) => order.some((v, i) => v !== i);

// Is this a round trip already (destination = start, within 30 m)?
export function isRoundTrip(points) {
  if (!points || points.length < 3) return false;
  const a = points[0], b = points[points.length - 1];
  if (a.me && b.me) return true;
  if (!isFinite(a.lat) || !isFinite(b.lat)) return false;
  return haversine([+a.lon, +a.lat], [+b.lon, +b.lat]) < 30;
}

// Arrival time at each stop from a route's legs: [{ stop, distance, duration, at }] (cumulative).
export function stopEtas(route, start = Date.now()) {
  const legs = (route && route.legs) || [];
  let d = 0, t = 0;
  return legs.map((l, i) => { d += l.distance || 0; t += l.duration || 0; return { stop: i + 1, distance: d, duration: t, at: new Date(start + t * 1000) }; });
}
