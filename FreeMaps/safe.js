// FreeMaps security helpers (pure, no DOM, so they run in node tests:
// tests/security.test.mjs). Everything that comes from outside the app goes
// through one of these before it becomes a link, a colour, a request, a
// spoken sentence or a record we keep:
//   - map data tags and search/routing/transit answers (anyone can edit map data),
//   - imported GPX / KML / GeoJSON files and shared list links,
//   - deep links (#/@lat,lon, #/place/..., ?geo=, #/eta?...),
//   - records that come back from a restored backup (places, lists, tracks,
//     drawings, settings), which may have been edited by hand.
// core's h() already refuses script URLs and runs no stored markup, but it
// reads a plain object as attributes: h("span", name) with a restored name of
// { style: "background:url(https://…)" } would make the device fetch that
// URL. So text fields are always strings here, and colours are always #hex.

const CTRL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/g;

// A string for display: strings and finite numbers only (anything else → fallback), control
// and bidi-override characters removed, capped.
export function text(v, max = 500, fallback = "") {
  if (typeof v === "number") v = isFinite(v) ? String(v) : "";
  if (typeof v !== "string") return fallback;
  const s = v.replace(CTRL, "").trim();
  return s ? s.slice(0, max) : fallback;
}

// Text for speech and notifications: markup tags removed, entities for the
// common characters decoded, whitespace collapsed. A route's street name of
// "<b>Main</b> St" is spoken as "Main St", never as "less than b greater than".
export function plainText(v, max = 600) {
  const s = typeof v === "number" ? String(v) : typeof v === "string" ? v : "";
  return s.slice(0, max * 4)
    .replace(/<\s*(script|style)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, " ")
    .replace(/<\/?[a-z!][^<>]{0,500}>/gi, " ")
    .replace(/[<>]/g, " ")
    .replace(/&(nbsp|amp|lt|gt|quot|apos|#39);/gi, (_, e) => ({ nbsp: " ", amp: "&", lt: " ", gt: " ", quot: '"', apos: "'", "#39": "'" })[e.toLowerCase()])
    .replace(CTRL, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/* ------------------------------------------------------------ coordinates */

const num = (v) => (typeof v === "number" ? v : typeof v === "string" && /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/.test(v) ? +v : NaN);
export const validLatLon = (lat, lon) => typeof lat === "number" && typeof lon === "number" && isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
// lat/lon from numbers or numeric strings → { lat, lon } or null (finite, in range).
export function latLon(lat, lon) {
  const a = num(lat), b = num(lon);
  return validLatLon(a, b) ? { lat: a, lon: b } : null;
}
// "lat,lon" (a deep link's ?to= / ?at=) → { lat, lon } or null.
export function latLonPair(s) {
  if (typeof s !== "string" || s.length > 60) return null;
  const p = s.split(",");
  return p.length === 2 ? latLon(p[0], p[1]) : null;
}
// A zoom level from a link, clamped; fallback when it isn't a number.
export function zoomLevel(z, fallback = 15) {
  const v = num(z);
  return isFinite(v) ? Math.max(1, Math.min(20, v)) : fallback;
}

// "#/@51.5,-0.12,15z,30b" path part → { lat, lon, z, b } or null.
export function parseAtPath(at) {
  if (typeof at !== "string" || at.length > 100) return null;
  const m = /^@(-?\d{1,3}(?:\.\d{1,12})?),(-?\d{1,3}(?:\.\d{1,12})?)(?:,(\d{1,2}(?:\.\d{1,6})?)z?)?(?:,(-?\d{1,3}(?:\.\d{1,6})?)b?)?$/.exec(at);
  if (!m) return null;
  const ll = latLon(m[1], m[2]);
  if (!ll) return null;
  return { ...ll, z: m[3] ? zoomLevel(m[3]) : 15, b: m[4] ? ((+m[4] % 360) + 360) % 360 : 0 };
}

// An OSM object reference "N123" / "W45" / "R6" (links, saved places, API answers) or null.
export const osmRef = (v) => (typeof v === "string" && /^[NWR][1-9]\d{0,15}$/.test(v) ? v : null);

// The ?geo= parameter of an incoming link (protocol handler / share target):
// "geo:51.5,-0.1?q=51.5,-0.1(Name)" or "geo:0,0?q=coffee" →
// { place: { lat, lon, name } } | { search: "text", near: { lat, lon } | null } | null.
// Never throws (a bad %-escape used to stop the app from starting).
export function parseGeoParam(geo, parseLatLon) {
  if (typeof geo !== "string" || !geo || geo.length > 2000) return null;
  let raw = geo;
  try { raw = decodeURIComponent(geo); } catch { /* already decoded, or a stray % */ }
  raw = raw.replace(/^geo:/i, "");
  const qi = raw.indexOf("?");
  const coord = qi < 0 ? raw : raw.slice(0, qi), qs = qi < 0 ? "" : raw.slice(qi + 1);
  let ll = null;
  try { ll = parseLatLon ? parseLatLon(coord.split(";")[0]) : null; } catch { ll = null; }
  if (ll && !validLatLon(ll.lat, ll.lon)) ll = null;
  let gq = "";
  try { gq = new URLSearchParams(qs).get("q") || ""; } catch { gq = ""; }
  const named = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*(?:\((.*)\))?\s*$/.exec(gq);
  if (named) {
    const p = latLon(named[1], named[2]);
    return p ? { place: { ...p, name: text(named[3] || "", 200) || "Shared place" } } : null;
  }
  if (gq) return { search: text(gq, 300), near: ll && (ll.lat || ll.lon) ? ll : null };
  return ll ? { place: { ...ll, name: "" } } : null;
}

/* ------------------------------------------------------------ links */

// A website tag ("https://x.org", "www.x.org/menu", "x.org; y.org") → an http(s) URL or "".
// Other schemes ("javascript:", "data:", "ftp:") and things that aren't host names are refused.
export function webHref(v) {
  let s = text(v, 2000);
  if (!s) return "";
  s = s.split(/\s*;\s*/)[0];
  if (!/^https?:\/\//i.test(s)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[^:/]+:\d+(\/|$)/.test(s)) return ""; // some other scheme
    if (!/^[a-z0-9.-]+\.[a-z]{2,}(?::\d+)?(?:[/?#]|$)/i.test(s.replace(/^\/\//, ""))) return "";
    s = "https://" + s.replace(/^\/\//, "");
  }
  try {
    const u = new URL(s);
    if ((u.protocol !== "http:" && u.protocol !== "https:") || !u.hostname || u.username || u.password) return "";
    return u.href;
  } catch { return ""; }
}
// Any URL from an API answer or a file → http(s) only, or "".
export function httpUrl(v) {
  const s = text(v, 4000);
  if (!/^https?:\/\//i.test(s)) return "";
  try { const u = new URL(s); return (u.protocol === "http:" || u.protocol === "https:") && u.hostname ? u.href : ""; } catch { return ""; }
}
// The visible part of a website link: host + path, no scheme, no "www.".
export const webLabel = (href) => href.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "").slice(0, 80);

// One phone number → "tel:+4930123456" (digits and a leading + only) or "".
export function telHref(v) {
  const s = text(v, 60);
  const d = s.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
  return /^\+?\d{3,20}$/.test(d) ? "tel:" + d : "";
}
// Several numbers in one tag ("+49 30 1; +49 30 2") → [{ label, href }].
export const phoneList = (v) => text(v, 300).split(/\s*[;,]\s*/).slice(0, 5).map((p) => ({ label: p, href: telHref(p) })).filter((p) => p.href);

// An e-mail tag → "mailto:a@b.org" (one plain address, no ?subject/&cc tricks) or "".
export function mailHref(v) {
  const s = text(v, 254).split(/\s*;\s*/)[0];
  return /^[^\s@<>()[\]\\,;:"?&=/]{1,64}@[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?)+$/i.test(s) ? "mailto:" + s : "";
}

// A Wikipedia language code ("en", "zh-yue", "be-tarask", "simple") or "".
// It becomes part of a host name, so dots, slashes, "@" and ":" are refused:
// "evil.example/x?:Title" used to link (and fetch!) https://evil.example/…
export const wikiLang = (v) => (typeof v === "string" && /^[a-z]{2,3}(?:-[a-z0-9]{2,10}){0,2}$|^simple$/i.test(v) ? v.toLowerCase() : "");
// OSM "wikipedia" tag "lang:Title" → { lang, title, href } or null.
export function wikipediaRef(tag) {
  const s = text(tag, 300);
  const i = s.indexOf(":");
  if (i < 1) return null;
  const lang = wikiLang(s.slice(0, i).trim()), title = s.slice(i + 1).trim();
  if (!lang || !title) return null;
  return { lang, title, href: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}` };
}
// "Q42" → the Wikidata page, or "".
export const wikidataHref = (v) => (typeof v === "string" && /^Q[1-9]\d{0,12}$/.test(v.trim()) ? "https://www.wikidata.org/wiki/" + v.trim() : "");

/* ------------------------------------------------------------ colours */

// A CSS colour we put in a style: "#rgb", "#rgba", "#rrggbb" or "#rrggbbaa" only.
// "url(https://…)" or "#fff url(…)" in a background would load that address.
export const hexColor = (c, fallback = "") => (typeof c === "string" && /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c.trim()) ? c.trim() : fallback);
// GTFS route_color ("FF0000", no "#") → "#FF0000" or null.
export const gtfsColor = (c) => (typeof c === "string" && /^[0-9a-f]{6}$/i.test(c) ? "#" + c : null);

// A key of a lookup table (layers, modes), never an inherited one ("__proto__", "constructor").
export const ownKey = (table, k) => (typeof k === "string" && Object.prototype.hasOwnProperty.call(table, k) ? k : null);

/* ------------------------------------------------------------ map data tags */

const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);
export const TAGS_MAX = 400;
// OSM tags (API answers, saved places, restored backups) → a fresh object of
// string values only (numbers become strings), at most TAGS_MAX keys.
export function cleanTags(t) {
  const out = {};
  if (!t || typeof t !== "object" || Array.isArray(t)) return out;
  let n = 0;
  for (const k of Object.keys(t)) {
    if (n >= TAGS_MAX) break;
    if (BAD_KEYS.has(k) || k.length > 120) continue;
    const v = text(t[k], 2000);
    if (v) { out[k] = v; n++; }
  }
  return out;
}

/* ------------------------------------------------------------ stored records */

const ICON_OK = /^[a-zA-Z0-9]{1,24}$/;
const icon = (v, fallback) => (typeof v === "string" && ICON_OK.test(v) ? v : fallback);
const ID_OK = /^[\w.:,@+-]{1,120}$/;
const id = (v, fallback = "") => (typeof v === "string" && ID_OK.test(v) ? v : typeof v === "number" && isFinite(v) ? String(v) : fallback);
const time = (v) => (typeof v === "number" && isFinite(v) && v > 0 && v < 1e14 ? v : null);
const labelsOf = (l) => (Array.isArray(l) ? l.slice(0, 40).map((x) => text(x, 40)).filter(Boolean) : []);
const bbox = (b) => (Array.isArray(b) && b.length === 4 && b.every((x) => typeof x === "number" && isFinite(x)) ? b.slice() : null);

// A saved place / recent search / cached API place → a clean copy, or null when it has no usable position.
export function cleanPlace(p) {
  if (!p || typeof p !== "object") return null;
  const ll = latLon(p.lat, p.lon);
  if (!ll) return null;
  const out = { ...ll, id: id(p.id, ""), name: text(p.name, 300, "Saved place"), address: text(p.address, 500), type: text(p.type, 120),
    icon: icon(p.icon, "place"), osm: osmRef(p.osm), note: text(p.note, 5000), labels: labelsOf(p.labels) };
  if ("list" in p) out.list = id(p.list, "") || null;
  if ("kind" in p) out.kind = p.kind === "home" || p.kind === "work" ? p.kind : null;
  if ("created" in p) out.created = time(p.created) || 0;
  if ("t" in p) out.t = time(p.t) || 0;
  if ("tags" in p) out.tags = p.tags ? cleanTags(p.tags) : null;
  if ("bbox" in p) out.bbox = bbox(p.bbox);
  return out;
}
export function cleanList(l) {
  if (!l || typeof l !== "object") return null;
  const lid = id(l.id, "");
  if (!lid) return null;
  return { id: lid, name: text(l.name, 80, "List"), icon: icon(l.icon, "bookmark"), color: hexColor(l.color, "#2f6fed"), created: time(l.created) || 0, builtin: l.builtin === true || undefined };
}

// Imported and restored tracks are capped so drawing, charts and stats stay
// fast (a day of 1-second GPS fixes is 86,400 points).
export const MAX_TRACK_POINTS = 300000;
// [[lon, lat, ele?, time?]] → only finite, in-range points; evenly thinned to `max`.
export function cleanPoints(points, max = MAX_TRACK_POINTS) {
  if (!Array.isArray(points)) return [];
  const out = [];
  for (const p of points) {
    if (!Array.isArray(p) || !validLatLon(p[1], p[0])) continue;
    const ele = typeof p[2] === "number" && isFinite(p[2]) && Math.abs(p[2]) < 1e5 ? p[2] : null;
    const t = time(p[3]);
    out.push([p[0], p[1], ele, t]);
  }
  return thin(out, max);
}
// Keeps every k-th point (and the last) so at most `max` remain.
export function thin(list, max) {
  if (list.length <= max) return list;
  const step = list.length / max, out = [];
  for (let i = 0; i < max - 1; i++) out.push(list[Math.floor(i * step)]);
  out.push(list[list.length - 1]);
  return out;
}
export function cleanTrack(t) {
  if (!t || typeof t !== "object") return null;
  const tid = id(t.id, "");
  if (!tid) return null;
  const points = cleanPoints(t.points);
  const wps = Array.isArray(t.waypoints) ? t.waypoints.slice(0, 5000).map((w) => {
    const ll = w && typeof w === "object" ? latLon(w.lat, w.lon) : null;
    return ll ? { ...ll, name: text(w.name, 200, "Waypoint"), note: text(w.note, 2000) || undefined, ele: typeof w.ele === "number" && isFinite(w.ele) ? w.ele : undefined } : null;
  }).filter(Boolean) : [];
  const st = t.stats && typeof t.stats === "object" ? t.stats : {};
  const stats = { distance: 0, duration: 0, avgSpeed: 0, maxSpeed: 0, gain: 0, loss: 0 };
  for (const k of Object.keys(st)) if (!BAD_KEYS.has(k) && typeof st[k] === "number" && isFinite(st[k])) stats[k] = st[k];
  stats.hasEle = st.hasEle === true;
  return { ...t, id: tid, name: text(t.name, 200, "Track"), created: time(t.created) || 0, points, waypoints: wps, stats,
    color: hexColor(t.color) || undefined, source: t.source === "recorded" ? "recorded" : "imported", activity: typeof t.activity === "string" ? text(t.activity, 30) : t.activity };
}

// Drawings ({ layers, features, active }) from storage or an imported file.
const DRAW_TYPES = new Set(["marker", "line", "polygon", "text"]);
export function cleanDrawFeature(f, layerIds, fallbackLayer, maxPts = 20000) {
  if (!f || typeof f !== "object" || !DRAW_TYPES.has(f.type)) return null;
  const pt = (c) => (Array.isArray(c) && validLatLon(c[1], c[0]) ? [c[0], c[1]] : null);
  let coords;
  if (f.type === "marker" || f.type === "text") { coords = pt(f.coords); if (!coords) return null; }
  else { coords = Array.isArray(f.coords) ? thin(f.coords.map(pt).filter(Boolean), maxPts) : []; if (coords.length < 2) return null; }
  const p = f.props && typeof f.props === "object" ? f.props : {};
  const size = typeof p.size === "number" && isFinite(p.size) ? Math.max(8, Math.min(64, p.size)) : 16;
  return { id: id(f.id, "") || "f" + Math.random().toString(36).slice(2, 9), layer: layerIds.has(f.layer) ? f.layer : fallbackLayer, type: f.type, coords,
    props: { name: text(p.name, 200), note: text(p.note, 2000), color: hexColor(p.color, "#e0405e"), icon: icon(p.icon, "place"), text: text(p.text, 300), size } };
}
export function cleanDrawDoc(doc) {
  const def = { layers: [{ id: "l1", name: "My drawings", visible: true }], features: [], active: "l1" };
  if (!doc || typeof doc !== "object" || !Array.isArray(doc.layers)) return def;
  const layers = doc.layers.slice(0, 100).map((l) => (l && id(l.id, "") ? { id: id(l.id), name: text(l.name, 60, "Layer"), visible: l.visible !== false } : null)).filter(Boolean);
  if (!layers.length) return def;
  const ids = new Set(layers.map((l) => l.id));
  const features = (Array.isArray(doc.features) ? doc.features.slice(0, 20000) : []).map((f) => cleanDrawFeature(f, ids, layers[0].id)).filter(Boolean);
  return { layers, features, active: ids.has(doc.active) ? doc.active : layers[0].id };
}

// Settings and small lists kept in localStorage come back from restored
// backups too. Known keys get a schema; any other value must have the type of
// its default (a string setting can't turn into an object).
const STORED = {
  recent: (v) => (Array.isArray(v) ? v.slice(0, 25).map(cleanPlace).filter(Boolean) : []),
  recentQ: (v) => (Array.isArray(v) ? v.slice(0, 8).map((q) => text(q, 300)).filter(Boolean) : []),
  reminders: (v) => (Array.isArray(v) ? v.slice(0, 50).map((r) => {
    const ll = r && typeof r === "object" ? latLon(r.lat, r.lon) : null;
    return ll && id(r.id, "") ? { ...r, ...ll, id: id(r.id), name: text(r.name, 200, "Place"), note: text(r.note, 140), radius: Math.max(50, Math.min(5000, +r.radius || 200)) } : null;
  }).filter(Boolean) : []),
  views: (v) => (Array.isArray(v) ? v.slice(0, 50).map((x) => {
    const ll = x && typeof x === "object" ? latLon(x.lat, x.lon) : null;
    return ll && id(x.id, "") ? { ...x, ...ll, id: id(x.id), name: text(x.name, 60, "View"), zoom: zoomLevel(x.zoom), bearing: typeof x.bearing === "number" && isFinite(x.bearing) ? x.bearing : 0,
      layer: typeof x.layer === "string" ? text(x.layer, 30) : "", overlays: Array.isArray(x.overlays) ? x.overlays.filter((o) => typeof o === "string").slice(0, 10) : [] } : null;
  }).filter(Boolean) : []),
  parking: (v) => {
    const ll = v && typeof v === "object" ? latLon(v.lat, v.lon) : null;
    return ll ? { ...v, ...ll, note: text(v.note, 300), name: text(v.name, 200) || undefined, meterUntil: time(v.meterUntil), t: time(v.t) || undefined } : null;
  },
  checkin: (v) => (v && typeof v === "object" ? { ...v, contact: text(v.contact, 120), note: text(v.note, 500) } : null),
  commute: (v) => (v && typeof v === "object" ? { ...v, mode: ["car", "transit", "bike", "foot"].includes(v.mode) ? v.mode : "car", remind: v.remind === true, auto: v.auto === true, weather: v.weather !== false, work: /^\d{2}:\d{2}$/.test(v.work) ? v.work : "09:00", home: /^\d{2}:\d{2}$/.test(v.home) ? v.home : "",
    days: Array.isArray(v.days) ? v.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [1, 2, 3, 4, 5], buffer: Math.max(0, Math.min(120, +v.buffer || 0)), before: Math.max(0, Math.min(120, +v.before || 10)) } : {}),
  drawColor: (v) => hexColor(v) || null,
  // The emergency screen's offline copy: it must never fail to open.
  sosCache: (v) => {
    const ll = v && typeof v === "object" ? latLon(v.lat, v.lon) : null;
    if (!ll) return null;
    const c = v.country && typeof v.country === "object" && typeof v.country.code === "string" && /^[A-Za-z]{2}$/.test(v.country.code) ? { code: v.country.code.toUpperCase(), name: text(v.country.name, 80) } : null;
    const n = v.near && typeof v.near === "object" ? latLon(v.near.lat, v.near.lon) : null;
    const kinds = {};
    if (n && v.near.kinds && typeof v.near.kinds === "object") {
      for (const k of Object.keys(v.near.kinds).slice(0, 20)) {
        if (BAD_KEYS.has(k) || !Array.isArray(v.near.kinds[k])) continue;
        kinds[k] = v.near.kinds[k].slice(0, 50).map((x) => {
          const pl = x && typeof x === "object" ? latLon(x.lat, x.lon) : null;
          return pl ? { ...pl, name: text(x.name, 200), dist: typeof x.dist === "number" && isFinite(x.dist) ? x.dist : null, er: x.er === true, phone: text(x.phone, 60), osm: osmRef(x.osm), tags: cleanTags(x.tags) } : null;
        }).filter(Boolean);
      }
    }
    return { ...ll, accuracy: typeof v.accuracy === "number" && isFinite(v.accuracy) ? v.accuracy : null, t: time(v.t) || 0, country: c, address: text(v.address, 300),
      near: n ? { ...n, t: time(v.near.t) || 0, kinds } : null };
  },
  overlays: (v) => (Array.isArray(v) ? v.filter((o) => typeof o === "string" && o.length < 40).slice(0, 20) : []),
  avoid: (v) => (Array.isArray(v) ? v.filter((o) => typeof o === "string" && o.length < 40).slice(0, 20) : []),
};
export function cleanStored(key, value, def) {
  if (value === def) return value;
  if (Object.prototype.hasOwnProperty.call(STORED, key)) {
    if (value == null) return def;
    const out = STORED[key](value);
    return out == null ? def : out;
  }
  if (def === undefined || def === null) return value;
  if (Array.isArray(def)) return Array.isArray(value) ? value : def;
  return typeof value === typeof def ? value : def;
}

/* ------------------------------------------------------------ photos */

// A stored photo (IndexedDB) → a Blob safe to show through an object URL, or null.
// Restored or odd values (strings, objects) are refused instead of throwing,
// and only plain picture types keep their type: an HTML or SVG file kept as
// "the photo" gets a download type, so its blob: URL can never run as a page.
const PHOTO_TYPES = /^image\/(jpeg|png|webp|gif|avif|bmp)$/;
export function photoBlob(b, BlobClass = globalThis.Blob) {
  if (!BlobClass || !(b instanceof BlobClass)) return null;
  const t = String(b.type || "").toLowerCase();
  return PHOTO_TYPES.test(t) ? b : b.slice(0, b.size, "application/octet-stream");
}
