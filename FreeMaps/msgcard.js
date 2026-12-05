// FreeMessenger share cards for FreeMaps (core/messenger.js, README "Messenger
// integration"). Pure: no DOM, so tests/share-cards.test.mjs runs it in node.
//   placeCard  a place sheet: { kind: "place", title: name, subtitle: address,
//              route: "#/@lat,lon,zz?q=<name>[&osm=<ref>]", data: { lat, lon } }
//   meetCard   the same card for a point on the map, titled "Meet here"
//   placeFromLink / readPlaceRoute  what atView reads back from such a link
//              (app.js atView uses placeFromLink, so the test's round trip is
//              the app's own parsing).
// Coordinates must be finite and on Earth (safe.js latLon), names are plain
// text (core cleanText), and the name in the route is shortened or simplified
// until the route passes core's strict route check.
import { makeCard, cleanRoute, cleanText, CARD_LIMITS } from "../core/messenger.js";
import { actionsFor } from "../core/intents.js";
import { text, latLon, osmRef, parseAtPath, zoomLevel } from "./safe.js";

const enc = encodeURIComponent;
const at6 = (v) => (+v).toFixed(6);
const cardZoom = (z) => Math.round(zoomLevel(z, 17));

// "#/@lat,lon,zz?q=<name>[&osm=<ref>]" or null for unusable coordinates.
// A name that can't travel in a route as it is ("Data: Center" reads like a
// data: address to the route check, a very long name doesn't fit) is
// simplified (":" and "\" become spaces) and then shortened; the card's title
// keeps the full name either way.
export function placeRoute({ lat, lon, z, name, osm } = {}) {
  const ll = latLon(lat, lon);
  if (!ll) return null;
  const ref = osmRef(osm);
  const head = `#/@${at6(ll.lat)},${at6(ll.lon)},${cardZoom(z)}z?q=`;
  const tail = ref ? "&osm=" + ref : "";
  const fits = (q) => { const r = head + enc(q) + tail; return q && cleanRoute(r) ? r : null; };
  const full = cleanText(name, CARD_LIMITS.title);
  const simple = full.replace(/[:\\]+/g, " ").replace(/\s+/g, " ").trim();
  for (const q of [full, simple]) {
    let cps = Array.from(q);
    let r = fits(cps.join(""));
    // Too long: drop characters from the end until it fits (by code point, no broken emoji).
    while (!r && cps.length > 1 && (head + enc(cps.join("")) + tail).length > CARD_LIMITS.route) {
      cps = cps.slice(0, Math.max(1, cps.length - Math.max(1, Math.ceil(cps.length / 8))));
      r = fits(cps.join("").trim());
    }
    if (r) return r;
  }
  return fits("Place");
}

// A place sheet's card, or null (no usable coordinates).
export function placeCard({ name, address, lat, lon, z, osm } = {}) {
  const ll = latLon(lat, lon);
  if (!ll) return null;
  const title = cleanText(text(name, 400), CARD_LIMITS.title) || "Place";
  const route = placeRoute({ lat: ll.lat, lon: ll.lon, z, name: title, osm });
  if (!route) return null;
  try {
    return makeCard({ app: "maps", kind: "place", title, subtitle: text(address, 400), route, data: { lat: +at6(ll.lat), lon: +at6(ll.lon) } });
  } catch { return null; }
}

// "Meet here" for a point (long-press / right-click on the map, a dropped pin).
// `near` is an optional description of the spot (an address or coordinates).
export function meetCard({ lat, lon, z, near } = {}) {
  const ll = latLon(lat, lon);
  if (!ll) return null;
  const route = placeRoute({ lat: ll.lat, lon: ll.lon, z, name: "Meet here" });
  try {
    return makeCard({ app: "maps", kind: "place", title: "Meet here", subtitle: text(near, 400) || `${ll.lat.toFixed(5)}, ${ll.lon.toFixed(5)}`, route,
      data: { lat: +at6(ll.lat), lon: +at6(ll.lon) } });
  } catch { return null; }
}

// What a "#/@lat,lon,z?q=&osm=" link means to FreeMaps: { lat, lon, z, b, q, osm } or null.
// `at` is the path part ("@51.5,-0.12,17z"), `query` the parsed query object.
export function placeFromLink(at, query = {}) {
  const p = parseAtPath(at);
  if (!p) return null;
  const q = query && typeof query === "object" ? query : {};
  return { ...p, q: text(q.q, 200), osm: osmRef(q.osm) };
}

// A whole route, read the way core's router + atView read location.hash.
export function readPlaceRoute(route) {
  if (typeof route !== "string" || !route.startsWith("#/")) return null;
  const [path, qs] = route.slice(1).split("?");
  const m = /^\/([^/]+)\/?$/.exec(path);
  if (!m) return null;
  let at;
  try { at = decodeURIComponent(m[1]); } catch { at = m[1]; }
  return placeFromLink(at, Object.fromEntries(new URLSearchParams(qs || "")));
}

/* ------------------------------------------- cross-app (core/intents.js) */

// What other Free apps offer for a place sheet: "Weather here" (FreeWeather's
// forecast for the spot) and "Add to calendar as location" (a FreeNotes event
// draft with the place as its location; FreeNotes saves it only on Save).
// Only the name, address and coordinates leave FreeMaps, in the link.
export const PLACE_ACTIONS = ["weather:here", "notes:place-event"];
export function placeActions(p) {
  if (!p || typeof p !== "object") return [];
  const ll = latLon(p.lat, p.lon);
  if (!ll) return [];
  const name = p.pin ? text(p.title, 120) || text(p.address, 120) : text(p.name, 120);
  let card;
  try {
    card = makeCard({ app: "maps", kind: "place", title: cleanText(name, CARD_LIMITS.title) || `${ll.lat.toFixed(5)}, ${ll.lon.toFixed(5)}`,
      subtitle: p.pin ? "" : text(p.address, 400), route: "#/", data: { lat: +at6(ll.lat), lon: +at6(ll.lon) } });
  } catch { return []; }
  const acts = actionsFor(card);
  return PLACE_ACTIONS.map((id) => acts.find((a) => a.id === id)).filter(Boolean);
}

/* ------------------------------------- live location in a chat (liveloc.js) */

// The card for a live location share. It carries no position at all: only the
// session id and the end time. The route asks before showing anything.
//   { kind: "location", title: "Live location", route: "#/live?sync=<sid>&until=<ms>",
//     data: { sync, live: true, until } }
const LIVE_SID = /^[A-Za-z0-9_-]{16,32}$/;
export function durationLabel(ms) {
  const m = Math.round((+ms || 0) / 60e3);
  if (m < 60) return `${m} min`;
  const hrs = Math.floor(m / 60), rest = m % 60;
  return rest ? `${hrs} h ${rest} min` : `${hrs} ${hrs === 1 ? "hour" : "hours"}`;
}
export function liveLocCard({ sid, until, durationMs } = {}) {
  if (typeof sid !== "string" || !LIVE_SID.test(sid) || !Number.isSafeInteger(until) || until < 1e12 || until > 1e14) return null;
  try {
    return makeCard({ app: "maps", kind: "location", title: "Live location",
      subtitle: `Shared for ${durationLabel(durationMs)} · open to see it on the map`,
      route: `#/live?sync=${sid}&until=${until}`, data: { sync: sid, live: true, until } });
  } catch { return null; }
}
// What "#/live?sync=&until=" asks for: { sid, until } or null (query = the router's object).
export function readLiveRoute(query) {
  const q = query && typeof query === "object" ? query : {};
  const sid = typeof q.sync === "string" && LIVE_SID.test(q.sync) ? q.sync : "";
  const until = typeof q.until === "string" && /^[1-9]\d{12,13}$/.test(q.until) ? Number(q.until) : NaN;
  return sid && Number.isSafeInteger(until) ? { sid, until } : null;
}

// What the receiver's panel says about a friend's position.
//   loc { lat, lon, acc, got }  the last position (got = when it arrived here, ms)
//   me  { lat, lon } or null     this device's own position, if known
// -> { ago (s), dist (m) | null, mode: "foot" | "car" | null, etaMin | null }
// Distance is a straight line; the time is a rough guess from it (walking
// under 3 km, else driving), never a route (no server sees either position).
export function liveSummary(loc, me, now = Date.now(), dist = straight) {
  if (!loc || !Number.isFinite(loc.lat) || !Number.isFinite(loc.lon)) return null;
  const out = { ago: Math.max(0, Math.round((now - (loc.got || now)) / 1000)), dist: null, mode: null, etaMin: null };
  if (me && Number.isFinite(me.lat) && Number.isFinite(me.lon)) {
    const d = dist(me, loc);
    if (Number.isFinite(d)) {
      out.dist = d;
      if (d >= 30) {
        out.mode = d < 3000 ? "foot" : "car";
        // Streets aren't straight: 1.3 x the line; walking 4.7 km/h, driving 40 km/h.
        out.etaMin = Math.max(1, Math.round((d * 1.3) / (out.mode === "foot" ? 1.3 : 11.1) / 60));
      }
    }
  }
  return out;
}
function straight(a, b) {
  const R = 6371008.8, rad = Math.PI / 180;
  const s = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}
