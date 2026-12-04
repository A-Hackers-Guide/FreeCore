// FreeMaps geo maths. Pure functions, no DOM: unit-tested in node.
// Coordinates are [lon, lat] arrays (GeoJSON order) unless named otherwise.

export const TILE = 256;
export const EARTH_R = 6371008.8; // mean radius, metres
export const MAX_LAT = 85.0511287798;
import { ohIsOpen, ohState, ohStatusText } from "./oh.js";
import { elements, elementList, firstText, attrNum, xmlText, XML_MAX_CHARS } from "./xmlscan.js";
import { text, validLatLon as llOk, thin, MAX_TRACK_POINTS } from "./safe.js";

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

export const clampLat = (lat) => Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));
export const wrapLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;
export const normDeg = (d) => ((d % 360) + 360) % 360;
// Smallest signed difference b - a in degrees (-180..180].
export const angleDiff = (a, b) => { let d = normDeg(b - a); if (d > 180) d -= 360; return d; };

/* ------------------------------------------------------ Web Mercator */

// lon/lat → normalised world coordinates (0..1, y down).
export function project(lon, lat) {
  const s = Math.sin(clampLat(lat) * D2R);
  return { x: lon / 360 + 0.5, y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) };
}
export function unproject(x, y) {
  return { lon: (x - 0.5) * 360, lat: 90 - (360 * Math.atan(Math.exp((y - 0.5) * 2 * Math.PI))) / Math.PI };
}
// Fractional tile coordinates at integer zoom z.
export function lonLatToTile(lon, lat, z) {
  const p = project(lon, lat), n = 2 ** z;
  return { x: p.x * n, y: p.y * n };
}
export function tileToLonLat(x, y, z) {
  const n = 2 ** z;
  return unproject(x / n, y / n);
}
// World pixel coordinates at (fractional) zoom z.
export function lonLatToPixel(lon, lat, z, tile = TILE) {
  const p = project(lon, lat), s = tile * 2 ** z;
  return { x: p.x * s, y: p.y * s };
}
export function pixelToLonLat(x, y, z, tile = TILE) {
  const s = tile * 2 ** z;
  return unproject(x / s, y / s);
}
// Metres per CSS pixel at a latitude and zoom.
export const metersPerPixel = (lat, z, tile = TILE) => (2 * Math.PI * 6378137 * Math.cos(lat * D2R)) / (tile * 2 ** z);

/* ------------------------------------------------------ distances */

export function haversine(a, b) {
  const dLat = (b[1] - a[1]) * D2R, dLon = (b[0] - a[0]) * D2R;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * D2R) * Math.cos(b[1] * D2R) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(s)));
}
// Initial great-circle bearing a → b, degrees clockwise from north (0..360).
export function bearing(a, b) {
  const f1 = a[1] * D2R, f2 = b[1] * D2R, dl = (b[0] - a[0]) * D2R;
  const y = Math.sin(dl) * Math.cos(f2);
  const x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
  return normDeg(Math.atan2(y, x) * R2D);
}
export function destination(p, brg, dist) {
  const d = dist / EARTH_R, t = brg * D2R, f1 = p[1] * D2R, l1 = p[0] * D2R;
  const f2 = Math.asin(Math.sin(f1) * Math.cos(d) + Math.cos(f1) * Math.sin(d) * Math.cos(t));
  const l2 = l1 + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(f1), Math.cos(d) - Math.sin(f1) * Math.sin(f2));
  return [wrapLon(l2 * R2D), f2 * R2D];
}
export const lerpPt = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function cumulative(coords) {
  const out = new Float64Array(coords.length);
  for (let i = 1; i < coords.length; i++) out[i] = out[i - 1] + haversine(coords[i - 1], coords[i]);
  return out;
}
export function lineLength(coords) {
  let d = 0;
  for (let i = 1; i < coords.length; i++) d += haversine(coords[i - 1], coords[i]);
  return d;
}

// Nearest point to p on segment a-b, in a local equirectangular frame (good
// to centimetres over the short segments of a route).
export function nearestOnSegment(p, a, b) {
  const kx = Math.cos(p[1] * D2R) * EARTH_R * D2R, ky = EARTH_R * D2R;
  const ax = (a[0] - p[0]) * kx, ay = (a[1] - p[1]) * ky;
  const bx = (b[0] - p[0]) * kx, by = (b[1] - p[1]) * ky;
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
  let t = len2 ? -(ax * dx + ay * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const x = ax + dx * t, y = ay + dy * t;
  return { t, dist: Math.hypot(x, y), point: lerpPt(a, b, t) };
}

// Snap p onto a polyline (optionally only segments from..to).
// Returns { index (segment start), t, point, dist (m from line), along (m from start) }.
export function snapToLine(p, coords, cum = cumulative(coords), from = 0, to = coords.length - 1) {
  let best = null;
  from = Math.max(0, from); to = Math.min(coords.length - 1, to);
  if (coords.length === 1) return { index: 0, t: 0, point: coords[0], dist: haversine(p, coords[0]), along: 0 };
  for (let i = from; i < to; i++) {
    const r = nearestOnSegment(p, coords[i], coords[i + 1]);
    if (!best || r.dist < best.dist) best = { index: i, t: r.t, point: r.point, dist: r.dist };
  }
  if (!best) return snapToLine(p, coords, cum);
  best.along = cum[best.index] + (cum[best.index + 1] - cum[best.index]) * best.t;
  return best;
}

// Point at distance d along a polyline (clamped), with the local bearing.
export function pointAlong(coords, cum, d, hint = 0) {
  const n = coords.length;
  if (n === 1 || d <= 0) return { point: coords[0], index: 0, bearing: n > 1 ? bearing(coords[0], coords[1]) : 0 };
  if (d >= cum[n - 1]) return { point: coords[n - 1], index: n - 2, bearing: bearing(coords[n - 2], coords[n - 1]) };
  let i = Math.max(0, Math.min(hint, n - 2));
  if (cum[i] > d) i = 0;
  while (i < n - 2 && cum[i + 1] < d) i++;
  const seg = cum[i + 1] - cum[i];
  const t = seg ? (d - cum[i]) / seg : 0;
  return { point: lerpPt(coords[i], coords[i + 1], t), index: i, bearing: bearing(coords[i], coords[i + 1]) };
}

// Area of a closed ring in m² (spherical excess, same method as turf/d3).
export function polygonArea(coords) {
  const n = coords.length;
  if (n < 3) return 0;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const p1 = coords[i], p2 = coords[(i + 1) % n], p3 = coords[(i + 2) % n];
    total += (p3[0] - p1[0]) * D2R * Math.sin(p2[1] * D2R);
  }
  return Math.abs((total * 6378137 * 6378137) / 2);
}

export function bboxOf(coords) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const c of coords) { if (c[0] < w) w = c[0]; if (c[0] > e) e = c[0]; if (c[1] < s) s = c[1]; if (c[1] > n) n = c[1]; }
  return [w, s, e, n];
}

// Douglas-Peucker in a local metric frame. Keeps the first and last points.
export function simplify(coords, tol = 5) {
  if (coords.length < 3) return coords.slice();
  const keep = new Uint8Array(coords.length);
  keep[0] = keep[coords.length - 1] = 1;
  const stack = [[0, coords.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let maxD = 0, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = nearestOnSegment(coords[i], coords[a], coords[b]).dist;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol && idx > 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return coords.filter((_, i) => keep[i]);
}

/* ------------------------------------------------------ text helpers */

const DIRS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
export const compassName = (deg) => DIRS[Math.round(normDeg(deg) / 45) % 8];
export const compassShort = (deg) => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(normDeg(deg) / 45) % 8];

// "51.5, -0.12", "51.5 -0.12", "51°30'26\"N 0°7'39\"W", "N 51.5 W 0.12", "geo:51.5,-0.12"
export function parseLatLon(str) {
  if (!str) return null;
  let s = String(str).trim().replace(/^geo:/i, "").split(/[?;]/)[0].trim();
  // Decimal pair
  let m = s.match(/^([-+]?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*([-+]?\d{1,3}(?:\.\d+)?)$/);
  if (m) {
    const lat = +m[1], lon = +m[2];
    return valid(lat, lon) ? { lat, lon } : null;
  }
  // Hemisphere / DMS forms: either "N 51 30 W 0 7" (letters first) or "51°30'N 0°7'W" (letters last).
  const num = String.raw`(\d{1,3}(?:\.\d+)?)\s*(?:°|º|d)?\s*(?:(\d{1,2}(?:\.\d+)?)\s*(?:'|′|m)?\s*)?(?:(\d{1,2}(?:\.\d+)?)\s*(?:"|″|''|s)?\s*)?`;
  const pre = new RegExp(String.raw`^([NSEW])\s*` + num + String.raw`[,;\s]*([NSEW])\s*` + num + "$", "i");
  const post = new RegExp("^" + num + String.raw`([NSEW])[,;\s]*` + num + String.raw`([NSEW])$`, "i");
  let a, b;
  const val = (h, d, mi, se) => {
    let v = +d + (+mi || 0) / 60 + (+se || 0) / 3600;
    h = h.toUpperCase();
    if (h === "S" || h === "W") v = -v;
    return { v, h };
  };
  if ((m = s.match(pre))) { a = val(m[1], m[2], m[3], m[4]); b = val(m[5], m[6], m[7], m[8]); }
  else if ((m = s.match(post))) { a = val(m[4], m[1], m[2], m[3]); b = val(m[8], m[5], m[6], m[7]); }
  else return null;
  let lat = a.v, lon = b.v;
  if ((a.h === "E" || a.h === "W") && (b.h === "N" || b.h === "S")) { lat = b.v; lon = a.v; }
  else if ((a.h === "N" || a.h === "S") !== (b.h === "E" || b.h === "W")) return null;
  return valid(lat, lon) ? { lat, lon } : null;
}
const valid = (lat, lon) => isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
export const formatLatLon = (lat, lon, d = 5) => `${(+lat).toFixed(d)}, ${(+lon).toFixed(d)}`;

// Spoken distances for voice guidance ("500 meters", "1.5 miles").
export function spokenDistance(m, units = "metric") {
  if (units === "imperial") {
    const ft = m * 3.28084;
    if (ft < 950) { const r = ft < 300 ? 50 : 100; return Math.max(r, Math.round(ft / r) * r) + " feet"; }
    const mi = m / 1609.344;
    if (mi < 0.375) return "a quarter mile";
    if (mi < 0.625) return "half a mile";
    if (mi < 10) { const v = Math.round(mi * 10) / 10; return (v === 1 ? "1 mile" : v + " miles"); }
    return Math.round(mi) + " miles";
  }
  if (m < 950) { const r = m < 200 ? 10 : m < 500 ? 50 : 100; return Math.max(r, Math.round(m / r) * r) + " meters"; }
  const km = m / 1000;
  if (km < 10) { const v = Math.round(km * 10) / 10; return (v === 1 ? "1 kilometer" : v + " kilometers"); }
  return Math.round(km) + " kilometers";
}

// Scale bar: the largest "nice" distance that fits in maxPx.
export function niceScale(mpp, maxPx = 100, units = "metric") {
  const maxM = mpp * maxPx;
  const nice = (v) => { const p = 10 ** Math.floor(Math.log10(v)); const f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
  if (units === "imperial") {
    const maxFt = maxM * 3.28084;
    if (maxFt < 5280) { const ft = nice(maxFt); return { px: ft / 3.28084 / mpp, label: ft + " ft" }; }
    const mi = nice(maxFt / 5280);
    return { px: (mi * 1609.344) / mpp, label: mi + " mi" };
  }
  const m = nice(maxM);
  return { px: m / mpp, label: m >= 1000 ? m / 1000 + " km" : m + " m" };
}

/* ------------------------------------------------------ maneuvers */

const MOD = {
  left: ["turnLeft", 0], right: ["turnRight", 0],
  "slight left": ["straight", -45], "slight right": ["straight", 45],
  "sharp left": ["straight", -135], "sharp right": ["straight", 135],
  straight: ["straight", 0], uturn: ["uturn", 0],
};
// OSRM maneuver → { icon, rot } (rot = CSS rotation in degrees for slight/sharp variants).
export function maneuverIcon(type, modifier) {
  if (type === "arrive") return { icon: "flag", rot: 0 };
  if (/roundabout|rotary/.test(type || "") && type !== "exit roundabout" && type !== "exit rotary") return { icon: "roundabout", rot: 0 };
  if (type === "depart") return { icon: "navigation", rot: 0 };
  const m = MOD[modifier] || MOD.straight;
  return { icon: m[0], rot: m[1] };
}

const ORD = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
export const ordinal = (n) => ORD[n - 1] || n + "th";
const side = (mod) => /left/.test(mod || "") ? "left" : /right/.test(mod || "") ? "right" : "";

export function wayName(step) {
  const n = step.name || "", r = step.ref || "";
  if (n && r && !n.includes(r)) return `${n} (${r.split(";")[0]})`;
  return n || r.split(";")[0] || "";
}

// English instruction for an OSRM step (also used for speech).
export function instruction(step, opts = {}) {
  const m = step.maneuver || step, type = m.type, mod = m.modifier;
  const way = wayName(step);
  const onto = way ? " onto " + way : "";
  const towards = step.destinations ? " towards " + step.destinations.split(",")[0].split(":").pop().trim() : "";
  const turnWord = mod === "uturn" ? "Make a U-turn" : mod === "straight" ? "Go straight" : "Turn " + (mod || "");
  switch (type) {
    case "depart": {
      const dir = compassName(m.bearing_after || 0);
      return `Head ${dir}${way ? " on " + way : ""}`;
    }
    case "arrive": {
      const s = side(mod);
      const what = opts.stop ? `stop ${opts.stop}` : "your destination";
      return `Arrive at ${what}${s ? ", on the " + s : ""}`;
    }
    case "turn": return turnWord + onto;
    case "new name": return way ? "Continue onto " + way : "Continue";
    case "continue": return (mod && mod !== "straight" && mod !== "uturn" ? "Continue " + mod : mod === "uturn" ? "Make a U-turn" : "Continue straight") + onto;
    case "merge": return `Merge${side(mod) ? " " + side(mod) : ""}${onto}`;
    case "on ramp": return `Take the ramp${side(mod) ? " on the " + side(mod) : ""}${onto || towards}`;
    case "off ramp": return `Take the exit${side(mod) ? " on the " + side(mod) : ""}${onto}${towards}`;
    case "fork": return `Keep ${side(mod) || "straight"} at the fork${onto}${towards}`;
    case "end of road": return `At the end of the road, turn ${side(mod) || mod || "left"}${onto}`;
    case "use lane": return mod === "straight" ? "Continue straight" + onto : `Keep ${side(mod)}${onto}`;
    case "roundabout":
    case "rotary": {
      const what = type === "rotary" && step.rotary_name ? step.rotary_name : "the roundabout";
      return m.exit ? `At ${what}, take the ${ordinal(m.exit)} exit${onto}` : `Enter ${what}${onto ? " and exit" + onto : ""}`;
    }
    case "roundabout turn": return `At the roundabout, turn ${mod || "straight"}${onto}`;
    case "exit roundabout":
    case "exit rotary": return way ? "Exit the roundabout onto " + way : "Exit the roundabout";
    case "notification":
    default:
      return mod && mod !== "straight" ? turnWord + onto : way ? "Continue onto " + way : "Continue";
  }
}

/* ------------------------------------------------------ GPX / GeoJSON */

const xmlEsc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);
// track: { name, points: [[lon, lat, ele?, time?(ms)]], waypoints?: [{ name, lon, lat }] }
export function toGPX(track) {
  const pts = track.points.map((p) => {
    let s = `      <trkpt lat="${p[1].toFixed(7)}" lon="${p[0].toFixed(7)}">`;
    if (p[2] != null && isFinite(p[2])) s += `<ele>${(+p[2]).toFixed(1)}</ele>`;
    if (p[3] != null && isFinite(p[3])) s += `<time>${new Date(p[3]).toISOString()}</time>`;
    return s + "</trkpt>";
  }).join("\n");
  const wpts = (track.waypoints || []).map((w) => `  <wpt lat="${(+w.lat).toFixed(7)}" lon="${(+w.lon).toFixed(7)}">${w.ele != null && isFinite(w.ele) ? `<ele>${(+w.ele).toFixed(1)}</ele>` : ""}<name>${xmlEsc(w.name)}</name>${w.note ? `<desc>${xmlEsc(w.note)}</desc>` : ""}</wpt>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="FreeMaps" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${xmlEsc(track.name)}</name>${track.created ? `<time>${new Date(track.created).toISOString()}</time>` : ""}</metadata>
${wpts ? wpts + "\n" : ""}  <trk>
    <name>${xmlEsc(track.name)}</name>
    <trkseg>
${pts}
    </trkseg>
  </trk>
</gpx>
`;
}

// Imported files are untrusted: parsing is linear-time (xmlscan.js), points
// must be finite and on Earth, names are plain capped strings, and a file can
// hold at most MAX_IMPORT_POINTS points (larger tracks are evenly thinned and
// flagged `thinned`), MAX_IMPORT_TRACKS tracks and MAX_IMPORT_WAYPOINTS points of interest.
export const MAX_IMPORT_POINTS = MAX_TRACK_POINTS;
export const MAX_IMPORT_TRACKS = 500;
export const MAX_IMPORT_WAYPOINTS = 10000;
export const MAX_IMPORT_CHARS = XML_MAX_CHARS;
const tooBig = (text) => { if (typeof text === "string" && text.length > MAX_IMPORT_CHARS) throw new Error("This file is too large to import (over 64 MB)."); };
const okPt = (lon, lat) => llOk(lat, lon);
// Thins every track so the file's total stays under MAX_IMPORT_POINTS.
function capImport(out) {
  out.tracks = out.tracks.filter((t) => t.points.length).slice(0, MAX_IMPORT_TRACKS);
  out.waypoints = out.waypoints.slice(0, MAX_IMPORT_WAYPOINTS);
  const total = out.tracks.reduce((a, t) => a + t.points.length, 0);
  if (total > MAX_IMPORT_POINTS) {
    out.thinned = true;
    for (const t of out.tracks) t.points = thin(t.points, Math.max(2, Math.floor(t.points.length * MAX_IMPORT_POINTS / total)));
  }
  out.name = text(out.name, 200);
  return out;
}

// Parses GPX text (tracks, routes, waypoints) without DOMParser, so it works anywhere.
export function parseGPX(text_) {
  const src = String(text_ ?? "");
  tooBig(src);
  const out = { name: "", tracks: [], waypoints: [] };
  let budget = MAX_IMPORT_POINTS * 4; // raw points read before thinning
  const pts = (body, t) => {
    const list = [];
    for (const el of elements(body, t)) {
      if (budget-- <= 0) break;
      const lat = attrNum(el.attrs, "lat"), lon = attrNum(el.attrs, "lon");
      if (!okPt(lon, lat)) continue;
      const inner = el.body;
      const ele = inner ? parseFloat(firstText(inner, "ele", 40)) : NaN;
      const time = inner ? Date.parse(firstText(inner, "time", 60)) : NaN;
      list.push({ p: [lon, lat, isFinite(ele) && Math.abs(ele) < 1e5 ? ele : null, isFinite(time) ? time : null], name: inner ? firstText(inner, "name", 200) : "", note: inner ? firstText(inner, "desc", 2000) || firstText(inner, "cmt", 2000) : "" });
    }
    return list;
  };
  // A track's or route's own <name> comes before its first point.
  const ownName = (body, first) => { const i = body.search(new RegExp(`<(?:[\\w.-]+:)?${first}(?![\\w.:-])`, "i")); for (const el of elements(body, "name", 0, i < 0 ? body.length : i)) return xmlText(el.body, 200); return ""; };
  for (const meta of elements(src, "metadata")) { out.name = firstText(meta.body, "name", 200); break; }
  const skip = [];
  for (const [blk, pt, first] of [["trk", "trkpt", "trkseg"], ["rte", "rtept", "rtept"]]) {
    for (const el of elements(src, blk)) {
      skip.push([el.start, el.end]);
      if (out.tracks.length >= MAX_IMPORT_TRACKS) continue;
      const points = pts(el.body, pt).map((x) => x.p);
      if (points.length) out.tracks.push({ name: ownName(el.body, first), points });
    }
  }
  // Waypoints outside tracks and routes.
  const inside = (i) => skip.some(([a, b]) => i >= a && i < b);
  for (const el of elements(src, "wpt")) {
    if (out.waypoints.length >= MAX_IMPORT_WAYPOINTS) break;
    if (inside(el.start)) continue;
    const lat = attrNum(el.attrs, "lat"), lon = attrNum(el.attrs, "lon");
    if (!okPt(lon, lat)) continue;
    const w = { name: (el.body && firstText(el.body, "name", 200)) || "Waypoint", lon, lat };
    const note = el.body ? firstText(el.body, "desc", 2000) || firstText(el.body, "cmt", 2000) : "";
    if (note) w.props = { note };
    out.waypoints.push(w);
  }
  if (!out.name) out.name = out.tracks[0]?.name || "";
  return capImport(out);
}

// GeoJSON (object or text) → { tracks: [{ name, points }], waypoints: [{ name, lon, lat, props }] }
// Never throws on odd shapes (missing or non-numeric coordinates are skipped);
// GeometryCollections nest at most 8 deep.
export function parseGeoJSON(input) {
  if (typeof input === "string") tooBig(input);
  const gj = typeof input === "string" ? JSON.parse(input) : input;
  const out = { name: "", tracks: [], waypoints: [] };
  if (!gj || typeof gj !== "object") return out;
  out.name = text(gj.name, 200) || text(gj.properties && gj.properties.name, 200);
  let budget = MAX_IMPORT_POINTS * 4;
  const line = (coords, tm) => {
    const pts = [];
    if (!Array.isArray(coords)) return pts;
    for (let i = 0; i < coords.length && budget > 0; i++, budget--) {
      const c = coords[i];
      if (!Array.isArray(c) || !okPt(c[0], c[1])) continue;
      const ele = typeof c[2] === "number" && isFinite(c[2]) && Math.abs(c[2]) < 1e5 ? c[2] : null;
      const t = tm && typeof tm[i] === "string" ? Date.parse(tm[i]) : NaN;
      pts.push([c[0], c[1], ele, isFinite(t) ? t : null]);
    }
    return pts;
  };
  const cleanProps = (p) => {
    const o = {};
    if (!p || typeof p !== "object") return o;
    for (const k of ["name", "title", "note", "description", "list", "address", "type"]) { const v = text(p[k], k === "note" || k === "description" ? 5000 : 300); if (v) o[k] = v; }
    if (Array.isArray(p.labels)) o.labels = p.labels.slice(0, 40).map((x) => text(x, 40)).filter(Boolean);
    return o;
  };
  const geom = (g, props, depth) => {
    if (!g || typeof g !== "object" || depth > 8) return;
    const name = text(props.name, 200) || text(props.title, 200);
    const times = Array.isArray(props.coordTimes) ? props.coordTimes : props.coordinateProperties && Array.isArray(props.coordinateProperties.times) ? props.coordinateProperties.times : null;
    const add = (coords, tm) => { if (out.tracks.length < MAX_IMPORT_TRACKS) { const points = line(coords, tm); if (points.length) out.tracks.push({ name, points }); } };
    const pt = (c) => { if (out.waypoints.length < MAX_IMPORT_WAYPOINTS && Array.isArray(c) && okPt(c[0], c[1])) out.waypoints.push({ name: name || "Point", lon: c[0], lat: c[1], props: cleanProps(props) }); };
    const C = g.coordinates;
    const each = (a, f) => { if (Array.isArray(a)) for (let i = 0; i < a.length && budget > 0; i++) f(a[i], i); };
    switch (g.type) {
      case "Point": pt(C); break;
      case "MultiPoint": each(C, (c) => { budget--; pt(c); }); break;
      case "LineString": add(C, times); break;
      case "MultiLineString": each(C, (l, i) => add(l, times && Array.isArray(times[i]) ? times[i] : null)); break;
      case "Polygon": if (Array.isArray(C)) add(C[0]); break;
      case "MultiPolygon": each(C, (p) => { if (Array.isArray(p)) add(p[0]); }); break;
      case "GeometryCollection": each(g.geometries, (sub) => geom(sub, props, depth + 1)); break;
    }
  };
  const feats = gj.type === "FeatureCollection" ? gj.features : gj.type === "Feature" ? [gj] : [{ type: "Feature", properties: {}, geometry: gj }];
  if (Array.isArray(feats)) {
    for (let i = 0; i < feats.length && i < 200000 && budget > 0; i++) {
      const f = feats[i];
      if (!f || typeof f !== "object") continue;
      const props = f.properties && typeof f.properties === "object" ? f.properties : {};
      geom(f.geometry, props, 0);
    }
  }
  return capImport(out);
}

export function trackToGeoJSON(track) {
  const hasTime = track.points.some((p) => p[3]);
  return {
    type: "Feature",
    properties: { name: track.name, ...(hasTime ? { coordTimes: track.points.map((p) => p[3] ? new Date(p[3]).toISOString() : null) } : {}) },
    geometry: { type: "LineString", coordinates: track.points.map((p) => p[2] != null ? [p[0], p[1], p[2]] : [p[0], p[1]]) },
  };
}

// Distance, duration, speeds and climb for a list of [lon, lat, ele, time] points.
export function trackStats(points) {
  let dist = 0, maxSpeed = 0, gain = 0, loss = 0, lastEle = null;
  for (let i = 1; i < points.length; i++) {
    const d = haversine(points[i - 1], points[i]);
    dist += d;
    const dt = (points[i][3] - points[i - 1][3]) / 1000;
    if (dt > 0.5 && d / dt > maxSpeed && d / dt < 120) maxSpeed = d / dt;
  }
  for (const p of points) {
    if (p[2] == null || !isFinite(p[2])) continue;
    if (lastEle == null) { lastEle = p[2]; continue; }
    const de = p[2] - lastEle;
    if (Math.abs(de) >= 3) { if (de > 0) gain += de; else loss -= de; lastEle = p[2]; } // 3 m hysteresis against GPS noise
  }
  const t0 = points.find((p) => p[3])?.[3], t1 = [...points].reverse().find((p) => p[3])?.[3];
  const duration = t0 && t1 ? (t1 - t0) / 1000 : 0;
  return { distance: dist, duration, avgSpeed: duration > 0 ? dist / duration : 0, maxSpeed, gain, loss, hasEle: lastEle != null };
}

/* ------------------------------------------------------ opening hours */
// Evaluation lives in oh.js (full opening_hours syntax); these wrappers keep
// the old names working. Returns true/false, or null when unknown.
export function isOpenNow(oh, date = new Date(), opts) {
  if (!oh) return null;
  return ohIsOpen(oh, date, opts);
}
// Sunrise/sunset in minutes after local midnight, for "sunrise-sunset" hours.
export function sunMinutes(lat, lon) {
  return (day) => {
    const noon = new Date(day); noon.setHours(12, 0, 0, 0);
    const t = sunTimes(noon, lat, lon);
    if (!t.sunrise) return null;
    const mins = (d) => (d - day) / 60000;
    return { sunrise: mins(t.sunrise), sunset: mins(t.sunset), dawn: mins(t.sunrise) - 30, dusk: mins(t.sunset) + 30 };
  };
}

const DAY_NAME = { Mo: "Mon", Tu: "Tue", We: "Wed", Th: "Thu", Fr: "Fri", Sa: "Sat", Su: "Sun", PH: "Public holidays", SH: "School holidays" };
export function formatHours(oh) {
  return (typeof oh === "string" ? oh : "").slice(0, 2000).split(";").slice(0, 50).map((r) => r.trim()).filter(Boolean).map((r) =>
    r.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)\b/g, (x) => DAY_NAME[x])
      .replace(/([a-z])-([A-Z])/g, "$1–$2").replace(/(\d)-(\d)/g, "$1–$2")
      .replace(/\boff\b|\bclosed\b/gi, "closed").replace(/^24\/7$/, "Open 24 hours, every day").replace(/,(\S)/g, ", $1"));
}

// Finds coordinates in shared text or map links (geo:, OSM, "@lat,lon" style URLs).
export function coordsFromText(s) {
  if (!s) return null;
  s = String(s).trim();
  const direct = parseLatLon(s);
  if (direct) return direct;
  const pats = [
    /geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i,
    /[?&]mlat=(-?\d+(?:\.\d+)?)&mlon=(-?\d+(?:\.\d+)?)/,
    /#map=\d+(?:\.\d+)?\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/,
    /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
    /[?&](?:q|ll|query|daddr|center)=(-?\d{1,2}\.\d+)(?:,|%2C)\s*(-?\d{1,3}\.\d+)/i,
  ];
  for (const re of pats) {
    const m = s.match(re);
    if (m) { const lat = +m[1], lon = +m[2]; if (valid(lat, lon)) return { lat, lon }; }
  }
  return null;
}

/* ------------------------------------------------------ encoded polylines */

// Google encoded polyline (Transitous uses precision 6) → [[lon, lat]].
export function decodePolyline(str, precision = 6) {
  const f = 10 ** precision, out = [];
  let i = 0, lat = 0, lon = 0;
  while (i < str.length) {
    for (const k of [0, 1]) {
      let shift = 0, res = 0, b;
      do { b = str.charCodeAt(i++) - 63; res |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20 && i < str.length + 1);
      const d = res & 1 ? ~(res >> 1) : res >> 1;
      if (k === 0) lat += d; else lon += d;
    }
    out.push([lon / f, lat / f]);
  }
  return out;
}

// Evenly spaced points (by distance) along a line, at most n of them.
export function sampleLine(coords, n, cum = cumulative(coords)) {
  if (coords.length <= n) return coords.map((c, i) => ({ point: c, along: cum[i] }));
  const total = cum[cum.length - 1], out = [];
  let hint = 0;
  for (let k = 0; k < n; k++) {
    const d = (total * k) / (n - 1);
    const at = pointAlong(coords, cum, d, hint);
    hint = at.index;
    out.push({ point: at.point, along: d });
  }
  return out;
}

// Cuts a line into pieces of about `step` metres and returns each piece's
// bounding box [w, s, e, n] grown by `pad` metres. ranges: [[from, to]] in
// metres along the line, to keep only some parts (null = the whole line).
export function routeChunks(coords, cum = cumulative(coords), { step = 12000, pad = 0, ranges = null } = {}) {
  const keep = (d) => !ranges || ranges.some(([a, b]) => d >= a && d <= b);
  const out = [];
  let box = null, start = 0;
  const flush = () => {
    if (!box) return;
    const dLat = pad / 111320, dLon = pad / (111320 * Math.max(0.05, Math.cos(((box[1] + box[3]) / 2) * D2R)));
    out.push([box[0] - dLon, box[1] - dLat, box[2] + dLon, box[3] + dLat]);
    box = null;
  };
  for (let i = 0; i < coords.length; i++) {
    const [lon, lat] = coords[i];
    if (!keep(cum[i])) { flush(); continue; }
    if (!box) { box = [lon, lat, lon, lat]; start = cum[i]; }
    else { box[0] = Math.min(box[0], lon); box[1] = Math.min(box[1], lat); box[2] = Math.max(box[2], lon); box[3] = Math.max(box[3], lat); }
    if (cum[i] - start >= step && i < coords.length - 1) { flush(); box = [lon, lat, lon, lat]; start = cum[i]; }
  }
  flush();
  return out;
}

/* ------------------------------------------------------ sun (offline) */
// Sun altitude and sunrise/sunset, after Vladimir Agafonkin's suncalc (BSD).
const DAY_MS = 864e5, J1970 = 2440588, J2000 = 2451545, OBL = D2R * 23.4397;
const toDays = (date) => date.valueOf() / DAY_MS - 0.5 + J1970 - J2000;
const fromJulian = (j) => new Date((j + 0.5 - J1970) * DAY_MS);
const meanAnomaly = (d) => D2R * (357.5291 + 0.98560028 * d);
const eclLon = (M) => M + D2R * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + D2R * 102.9372 + Math.PI;
const declination = (l) => Math.asin(Math.sin(OBL) * Math.sin(l));
const rightAsc = (l) => Math.atan2(Math.sin(l) * Math.cos(OBL), Math.cos(l));

// Degrees above the horizon (negative = below).
// Groups points (in order) into small bounding boxes [w, s, e, n] no wider
// or taller than maxSpan degrees, each padded by pad degrees. For cheap
// Overpass bbox queries around many nearby points (turns of a route).
export function pointBoxes(points, { maxSpan = 0.01, pad = 0.0005 } = {}) {
  const out = [];
  let b = null;
  for (const p of points || []) {
    if (!p || !isFinite(p[0]) || !isFinite(p[1])) continue;
    if (b) {
      const nb = [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])];
      if (nb[2] - nb[0] <= maxSpan && nb[3] - nb[1] <= maxSpan) { b = nb; continue; }
      out.push(b);
    }
    b = [p[0], p[1], p[0], p[1]];
  }
  if (b) out.push(b);
  return out.map((x) => [x[0] - pad, x[1] - pad, x[2] + pad, x[3] + pad]);
}

export function sunAltitude(date, lat, lon) {
  const d = toDays(date), L = eclLon(meanAnomaly(d)), dec = declination(L);
  const H = D2R * (280.16 + 360.9856235 * d) - D2R * -lon - rightAsc(L), phi = lat * D2R;
  return Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)) * R2D;
}
// Dark enough for night colours (sun more than 3° below the horizon).
export const isNight = (lat, lon, date = new Date()) => sunAltitude(date, lat, lon) < -3;

export function sunTimes(date, lat, lon) {
  const lw = D2R * -lon, phi = D2R * lat, d = toDays(date);
  const n = Math.round(d - 0.0009 - lw / (2 * Math.PI));
  const ds = 0.0009 + lw / (2 * Math.PI) + n;
  const M = meanAnomaly(ds), L = eclLon(M), dec = declination(L);
  const transit = (a) => J2000 + a + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  const noon = transit(ds);
  const cosw = (Math.sin(-0.833 * D2R) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  if (cosw < -1) return { sunrise: null, sunset: null, polar: "day", noon: fromJulian(noon) };
  if (cosw > 1) return { sunrise: null, sunset: null, polar: "night", noon: fromJulian(noon) };
  const set = transit(0.0009 + (Math.acos(cosw) + lw) / (2 * Math.PI) + n);
  return { sunrise: fromJulian(noon - (set - noon)), sunset: fromJulian(set), noon: fromJulian(noon) };
}

/* ------------------------------------------------------ Plus Codes (Open Location Code) */
// Implemented from the public OLC spec (github.com/google/open-location-code, Apache 2.0).
const OLC = "23456789CFGHJMPQRVWX";
const OLC_RES = [20, 1, 0.05, 0.0025, 0.000125];

export function olcEncode(lat, lon, len = 10) {
  lat = Math.max(-90, Math.min(90, lat));
  lon = ((((lon + 180) % 360) + 360) % 360) - 180;
  const LATP = 8000 * 5 ** 5, LONP = 8000 * 4 ** 5; // final grid precision
  let latV = Math.floor(Math.round((lat + 90) * LATP * 1e6) / 1e6);
  let lonV = Math.floor(Math.round((lon + 180) * LONP * 1e6) / 1e6);
  latV = Math.min(latV, 180 * LATP - 1);
  let code = "";
  if (len > 10) {
    for (let i = 0; i < 5; i++) {
      const c = OLC[(latV % 5) * 4 + (lonV % 4)];
      if (i >= 5 - (len - 10)) code = c + code; // keep only the requested grid digits
      latV = Math.floor(latV / 5); lonV = Math.floor(lonV / 4);
    }
    code = code.slice(0, len - 10);
  } else { latV = Math.floor(latV / 5 ** 5); lonV = Math.floor(lonV / 4 ** 5); }
  let pairs = "";
  for (let i = 0; i < 5; i++) {
    pairs = OLC[latV % 20] + OLC[lonV % 20] + pairs;
    latV = Math.floor(latV / 20); lonV = Math.floor(lonV / 20);
  }
  if (len < 10) pairs = pairs.slice(0, len).padEnd(8, "0");
  return pairs.slice(0, 8) + "+" + pairs.slice(8) + code;
}
// Full code → { lat, lon (centre), latLo, lonLo, latHi, lonHi }
export function olcDecode(code) {
  const c = String(code).toUpperCase().replace("+", "").replace(/0+$/, "");
  let lat = -90, lon = -180, latR = 20, lonR = 20;
  for (let i = 0; i < Math.min(10, c.length); i += 2) {
    latR = lonR = OLC_RES[i / 2];
    lat += OLC.indexOf(c[i]) * latR;
    if (c[i + 1]) lon += OLC.indexOf(c[i + 1]) * lonR;
  }
  for (let i = 10; i < c.length; i++) {
    latR /= 5; lonR /= 4;
    const k = OLC.indexOf(c[i]);
    lat += Math.floor(k / 4) * latR; lon += (k % 4) * lonR;
  }
  return { lat: lat + latR / 2, lon: lon + lonR / 2, latLo: lat, lonLo: lon, latHi: lat + latR, lonHi: lon + lonR };
}
export function olcValid(code) {
  const c = String(code).toUpperCase();
  const m = c.match(/^([23456789CFGHJMPQRVWX0]{2,8})\+([23456789CFGHJMPQRVWX]{0,7})$/);
  if (!m) return false;
  if (m[1].length % 2 || m[2].length === 1) return false;
  return !(m[1].includes("0") && m[2].length) && !/0[^0]/.test(m[1]);
}
// Short code ("9G8F+6X") + a nearby reference point → full code.
export function olcRecover(short, refLat, refLon) {
  const c = String(short).toUpperCase();
  const pad = 8 - c.indexOf("+");
  if (pad <= 0) return c;
  const res = 20 ** (2 - pad / 2), half = res / 2;
  const d = olcDecode(olcEncode(refLat, refLon).slice(0, pad) + c);
  let lat = d.lat, lon = d.lon;
  if (refLat + half < lat && lat - res >= -90) lat -= res; else if (refLat - half > lat && lat + res <= 90) lat += res;
  if (refLon + half < lon) lon -= res; else if (refLon - half > lon) lon += res;
  return olcEncode(lat, lon, c.replace("+", "").length + pad);
}
// Finds a plus code in text ("8FVC9G8F+6X", "9G8F+6X Zurich" with a reference point).
export function parsePlusCode(str, ref) {
  const m = String(str || "").toUpperCase().match(/(?:^|\s)([23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{0,7})(?=\s|,|$)/);
  if (!m || !olcValid(m[1])) return null;
  const code = m[1];
  if (code.indexOf("+") === 8) { const d = olcDecode(code); return { lat: d.lat, lon: d.lon, code }; }
  if (!ref) return null;
  const full = olcRecover(code, ref[1], ref[0]);
  const d = olcDecode(full);
  return { lat: d.lat, lon: d.lon, code: full, rest: str.replace(m[1], "").trim() };
}

/* ------------------------------------------------------ coordinate formats */

export function formatDMS(lat, lon) {
  const one = (v, pos, neg) => {
    const a = Math.abs(v), d = Math.floor(a), mf = (a - d) * 60, m = Math.floor(mf), s = (mf - m) * 60;
    return `${d}°${String(m).padStart(2, "0")}′${s.toFixed(1).padStart(4, "0")}″${v >= 0 ? pos : neg}`;
  };
  return `${one(lat, "N", "S")} ${one(lon, "E", "W")}`;
}
// WGS84 → UTM (Krüger series, accurate to millimetres inside a zone).
export function toUTM(lat, lon) {
  if (lat < -80 || lat > 84) return null;
  let zone = Math.floor((lon + 180) / 6) + 1;
  if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) zone = 32;
  if (lat >= 72) { if (lon >= 0 && lon < 9) zone = 31; else if (lon >= 9 && lon < 21) zone = 33; else if (lon >= 21 && lon < 33) zone = 35; else if (lon >= 33 && lon < 42) zone = 37; }
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996;
  const e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const phi = lat * D2R, lam = lon * D2R, lam0 = ((zone - 1) * 6 - 180 + 3) * D2R;
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2), T = Math.tan(phi) ** 2, C = ep2 * Math.cos(phi) ** 2, A = Math.cos(phi) * (lam - lam0);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * phi)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * phi) - (35 * e2 ** 3 / 3072) * Math.sin(6 * phi));
  const E = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T ** 2 + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  let Nn = k0 * (M + N * Math.tan(phi) * (A ** 2 / 2 + (5 - T + 9 * C + 4 * C ** 2) * A ** 4 / 24 + (61 - 58 * T + T ** 2 + 600 * C - 330 * ep2) * A ** 6 / 720));
  if (lat < 0) Nn += 1e7;
  const band = "CDEFGHJKLMNPQRSTUVWXX"[Math.floor((lat + 80) / 8)];
  return { zone, band, easting: E, northing: Nn, text: `${zone}${band} ${Math.round(E)} ${Math.round(Nn)}` };
}

/* ------------------------------------------------------ opening hours: next change */

// When does the open/closed state next change? { open, at: Date } or null.
export function nextChange(oh, date = new Date(), opts) {
  const st = ohState(oh, date, opts);
  if (st.open == null || st.always) return null;
  return { open: st.open, at: st.next };
}
// "Open · closes 9 pm", "Closed · opens 8 am tomorrow" → { open, soon, text } (open null = unknown)
export function openStatusText(oh, date = new Date(), opts) {
  return ohStatusText(oh, date, opts);
}

/* ------------------------------------------------------ KML */

export function toKML({ name = "FreeMaps", places = [], tracks = [] }) {
  const pm = places.map((p) => `  <Placemark><name>${xmlEsc(p.name)}</name>${p.description ? `<description>${xmlEsc(p.description)}</description>` : ""}<Point><coordinates>${(+p.lon).toFixed(7)},${(+p.lat).toFixed(7)}</coordinates></Point></Placemark>`);
  const tr = tracks.map((t) => `  <Placemark><name>${xmlEsc(t.name)}</name><LineString><tessellate>1</tessellate><coordinates>${t.points.map((p) => `${p[0].toFixed(6)},${p[1].toFixed(6)}${p[2] != null ? "," + (+p[2]).toFixed(1) : ""}`).join(" ")}</coordinates></LineString></Placemark>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${xmlEsc(name)}</name>\n${pm.concat(tr).join("\n")}\n</Document></kml>\n`;
}
// KML placemarks (Point, LineString, Polygon outer ring, gx:Track) → { name, tracks, waypoints }
export function parseKML(text_) {
  const src = String(text_ ?? "");
  tooBig(src);
  const out = { name: "", tracks: [], waypoints: [] };
  let budget = MAX_IMPORT_POINTS * 4;
  const coords = (s) => {
    const list = [];
    for (const c of String(s).trim().split(/\s+/)) {
      if (budget-- <= 0) break;
      const v = c.split(",").map(Number);
      if (okPt(v[0], v[1])) list.push([v[0], v[1], isFinite(v[2]) && Math.abs(v[2]) < 1e5 ? v[2] : null, null]);
    }
    return list;
  };
  const firstPm = src.search(/<(?:[\w.-]+:)?Placemark(?![\w.:-])/i);
  for (const el of elements(src, "name", 0, firstPm < 0 ? src.length : firstPm)) { out.name = xmlText(el.body, 200); break; }
  for (const pm of elements(src, "Placemark")) {
    if (budget <= 0) break;
    const b = pm.body, name = firstText(b, "name", 200), desc = firstText(b, "description", 5000).replace(/<[^<>]{0,500}>/g, " ").replace(/\s+/g, " ").trim();
    for (const p of elements(b, "Point")) {
      for (const c of elements(p.body, "coordinates")) {
        const pt = coords(c.body)[0];
        if (pt && out.waypoints.length < MAX_IMPORT_WAYPOINTS) out.waypoints.push({ name: name || "Placemark", lon: pt[0], lat: pt[1], props: desc ? { note: desc } : {} });
        break;
      }
      break;
    }
    for (const kind of ["LineString", "LinearRing"]) {
      for (const l of elements(b, kind)) {
        if (out.tracks.length >= MAX_IMPORT_TRACKS) break;
        for (const c of elements(l.body, "coordinates")) { const pts = coords(c.body); if (pts.length > 1) out.tracks.push({ name, points: pts }); break; }
      }
    }
    for (const gx of elements(b, "Track")) {
      const when = elementList(gx.body, "when").map((x) => Date.parse(xmlText(x.body, 60)));
      const pts = [];
      let i = 0;
      for (const x of elements(gx.body, "coord")) {
        if (budget-- <= 0) break;
        const c = xmlText(x.body, 100).split(/\s+/).map(Number);
        if (okPt(c[0], c[1])) pts.push([c[0], c[1], isFinite(c[2]) && Math.abs(c[2]) < 1e5 ? c[2] : null, isFinite(when[i]) ? when[i] : null]);
        i++;
      }
      if (pts.length > 1 && out.tracks.length < MAX_IMPORT_TRACKS) out.tracks.push({ name, points: pts });
      break;
    }
  }
  if (!out.name) out.name = out.tracks[0]?.name || "";
  return capImport(out);
}
