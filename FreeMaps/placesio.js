// Saved places in and out (pure, no DOM): labels, Google Takeout files
// (Saved Places.json, Labeled places.json and the per-list CSV files from
// takeout.google.com that the user downloads and opens here), waypoints from
// GPX and KML (with KML folders as lists), and exports to CSV and to KML with
// one folder per list. Nothing is uploaded anywhere.

/* ------------------------------------------------ labels */
export const MAX_LABELS = 20;
// Trimmed, single-spaced, case-insensitively unique, at most 20 of 40 chars.
export function normLabels(list) {
  const out = [], seen = new Set();
  const arr = Array.isArray(list) ? list : typeof list === "string" ? list.split(/[,;\n]/) : [];
  for (const raw of arr) {
    const l = String(raw == null ? "" : raw).replace(/\s+/g, " ").trim().slice(0, 40);
    if (!l || seen.has(l.toLowerCase())) continue;
    seen.add(l.toLowerCase()); out.push(l);
    if (out.length >= MAX_LABELS) break;
  }
  return out;
}
// [{ label, count }] over all places, most used first, then A→Z.
export function labelCounts(places) {
  const m = new Map();
  for (const p of places || []) for (const l of p.labels || []) {
    const k = l.toLowerCase(), e = m.get(k);
    if (e) e.count++; else m.set(k, { label: l, count: 1 });
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
export const hasLabel = (p, label) => !!label && (p.labels || []).some((l) => l.toLowerCase() === String(label).toLowerCase());

// Filter + sort for the "All saved places" screen.
export function filterSaved(places, { q = "", label = null, list = null, sort = "new", near = null, dist = null } = {}) {
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
  let out = (places || []).filter((p) => {
    if (label && !hasLabel(p, label)) return false;
    if (list && p.list !== list) return false;
    if (!words.length) return true;
    const hay = [p.name, p.address, p.note, p.type, ...(p.labels || [])].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  if (sort === "name") out = out.slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
  else if (sort === "near" && near && dist) out = out.slice().sort((a, b) => dist(near, [a.lon, a.lat]) - dist(near, [b.lon, b.lat]));
  else out = out.slice().sort((a, b) => (b.created || 0) - (a.created || 0));
  return out;
}

/* ------------------------------------------------ Google Maps links */
const okLL = (lat, lon) => isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
// Coordinates inside a Google Maps URL, or null. Handles !3d…!4d…, @lat,lon,
// q= / ll= / query= / destination= and /search/lat,lon forms.
export function coordsFromGoogleUrl(url) {
  if (!url) return null;
  let s = String(url);
  try { s = decodeURIComponent(s); } catch {}
  const pats = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|ll|query|destination|center|daddr)=(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/,
    /\/(?:search|place|dir)\/(-?\d+(?:\.\d+)?)\s*,\s*\+?(-?\d+(?:\.\d+)?)/,
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
  ];
  for (const re of pats) { const m = re.exec(s); if (m && okLL(+m[1], +m[2])) return { lat: +m[1], lon: +m[2] }; }
  return null;
}

/* ------------------------------------------------ Google Takeout JSON */
// Takeout's "Saved Places.json" / "Labeled places.json" are GeoJSON with
// Google-specific properties (Location / location, google_maps_url, Title).
export function isTakeoutJSON(j) {
  const f = j && j.type === "FeatureCollection" && Array.isArray(j.features) ? j.features.slice(0, 5) : [];
  return f.some((x) => x && x.properties && ("google_maps_url" in x.properties || "Google Maps URL" in x.properties || "Location" in x.properties || ("location" in x.properties && typeof x.properties.location === "object")));
}
// → [{ name, lat, lon, address, note, url, created, labels, needsLookup? }]
export function parseTakeoutJSON(j) {
  const out = [];
  for (const f of (j && j.features) || []) {
    const pr = (f && f.properties) || {};
    const L = pr.Location || pr.location || {};
    const geoC = L["Geo Coordinates"] || L.geo_coordinates || {};
    let [lon, lat] = (f.geometry && f.geometry.coordinates) || [NaN, NaN];
    lon = +lon; lat = +lat;
    if (!okLL(lat, lon)) { lat = +(geoC.Latitude ?? geoC.latitude); lon = +(geoC.Longitude ?? geoC.longitude); }
    const url = pr.google_maps_url || pr["Google Maps URL"] || "";
    if (!okLL(lat, lon)) { const c = coordsFromGoogleUrl(url); if (c) ({ lat, lon } = c); }
    const name = String(L["Business Name"] || L.name || pr.Title || pr.title || pr.name || L.Address || L.address || pr.address || "").trim();
    const address = String(L.Address || L.address || pr.address || "").trim();
    const note = String(pr.Comment || pr.comment || pr.note || "").trim();
    const created = Date.parse(pr.date || pr.Published || pr.Updated || "") || null;
    const rec = { name: name || "Saved place", lat, lon, address: address !== name ? address : "", note, url, created, labels: [] };
    if (!okLL(lat, lon)) { if (!name) continue; rec.lat = rec.lon = null; rec.needsLookup = true; }
    out.push(rec);
  }
  return out;
}

/* ------------------------------------------------ CSV */
// RFC 4180: quoted fields, doubled quotes, newlines inside quotes, BOM.
export function parseCSV(text) {
  const s = String(text || "").replace(/^﻿/, "");
  const rows = [];
  let row = [], f = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(f); f = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else f += c;
  }
  if (f !== "" || row.length) { row.push(f); if (row.length > 1 || row[0] !== "") rows.push(row); }
  return rows;
}
const csvCell = (v) => { const s = v == null ? "" : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export const toCSV = (rows) => rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";

// Takeout list CSVs ("Want to go.csv": Title,Note,URL[,Tags],Comment) and
// generic CSVs with name + latitude/longitude columns.
export function parsePlacesCSV(text) {
  const rows = parseCSV(text);
  if (rows.length < 2) return [];
  const head = rows[0].map((x) => x.trim().toLowerCase());
  const col = (...names) => head.findIndex((h) => names.includes(h));
  const iName = col("title", "name", "place", "label"), iNote = col("note", "notes", "description"), iUrl = col("url", "google maps url", "link");
  const iTags = col("tags", "labels"), iComment = col("comment", "comments"), iAddr = col("address", "addr");
  const iLat = col("lat", "latitude", "y"), iLon = col("lon", "lng", "long", "longitude", "x");
  const iList = col("list", "folder", "category");
  if (iName < 0 && iLat < 0 && iUrl < 0) return [];
  const out = [];
  for (const r of rows.slice(1)) {
    const g = (i) => (i >= 0 && r[i] != null ? String(r[i]).trim() : "");
    let lat = +g(iLat), lon = +g(iLon);
    if (!(iLat >= 0 && iLon >= 0 && okLL(lat, lon))) { const c = coordsFromGoogleUrl(g(iUrl)); lat = c ? c.lat : NaN; lon = c ? c.lon : NaN; }
    const name = g(iName);
    if (!name && !okLL(lat, lon)) continue;
    const rec = { name: name || "Saved place", lat, lon, address: g(iAddr), note: [g(iNote), g(iComment)].filter(Boolean).join("\n"), url: g(iUrl), created: null,
      labels: normLabels(g(iTags)), list: g(iList) || null };
    if (!okLL(lat, lon)) { rec.lat = rec.lon = null; rec.needsLookup = true; }
    out.push(rec);
  }
  return out;
}

/* ------------------------------------------------ GPX / KML waypoints */
const xmlUnesc = (s) => String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(x?[0-9a-f]+);/gi, (_, n) => String.fromCodePoint(n[0].toLowerCase() === "x" ? parseInt(n.slice(1), 16) : +n)).replace(/&amp;/g, "&");
const tagOf = (s, t) => { const m = new RegExp(`<(?:\\w+:)?${t}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${t}>`, "i").exec(s); return m ? xmlUnesc(m[1]).trim() : ""; };
const stripHtml = (s) => String(s || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/[ \t]+/g, " ").replace(/\n\s+/g, "\n").trim();

// GPX <wpt> (name, desc / cmt as the note, type as a label) and KML
// Placemark points; a KML <Folder> name becomes the place's list.
export function parseWaypointsXML(text) {
  const s = String(text || "");
  const out = [];
  if (/<kml\b/i.test(s.slice(0, 2000))) {
    const re = /<Folder\b[^>]*>|<\/Folder>|<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi;
    const stack = [];
    let m;
    while ((m = re.exec(s))) {
      const tok = m[0];
      if (/^<Folder/i.test(tok)) {
        const rest = s.slice(re.lastIndex);
        const stop = rest.search(/<(Folder|Placemark|Document)\b/i);
        const nm = /<name\b[^>]*>([\s\S]*?)<\/name>/i.exec(stop >= 0 ? rest.slice(0, stop) : rest);
        stack.push(nm ? xmlUnesc(nm[1]).trim() : "");
        continue;
      }
      if (/^<\/Folder/i.test(tok)) { stack.pop(); continue; }
      const b = m[1] || "";
      const pt = /<Point\b[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>/i.exec(b);
      if (!pt) continue;
      const [lon, lat] = pt[1].trim().split(/[\s,]+/).map(Number);
      if (!okLL(lat, lon)) continue;
      const folder = stack.filter(Boolean).at(-1) || null;
      out.push({ name: tagOf(b, "name") || "Placemark", lat, lon, address: tagOf(b, "address"), note: stripHtml(tagOf(b, "description")), list: folder, labels: [] });
    }
    return out;
  }
  const noTrk = s.replace(/<(?:\w+:)?(trk|rte)\b[\s\S]*?<\/(?:\w+:)?\1>/gi, "");
  const re = /<(?:\w+:)?wpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?wpt>)/gi;
  let m;
  while ((m = re.exec(noTrk))) {
    const attr = (a) => { const x = new RegExp(`\\b${a}\\s*=\\s*["']([^"']+)["']`, "i").exec(m[1]); return x ? +x[1] : NaN; };
    const lat = attr("lat"), lon = attr("lon");
    if (!okLL(lat, lon)) continue;
    const inner = m[2] || "";
    const type = tagOf(inner, "type");
    out.push({ name: tagOf(inner, "name") || "Waypoint", lat, lon, address: "", note: [tagOf(inner, "desc"), tagOf(inner, "cmt")].filter((x, i, a) => x && a.indexOf(x) === i).map(stripHtml).join("\n"),
      created: Date.parse(tagOf(inner, "time")) || null, labels: normLabels(type ? [type] : []) });
  }
  return out;
}

/* ------------------------------------------------ duplicates */
// A place is a duplicate if one with the same name sits within ~11 m, or any
// place sits within ~1 m (same pin imported twice).
export function isDuplicate(a, b) {
  if (!isFinite(a.lat) || !isFinite(b.lat)) return false;
  const dLat = Math.abs(a.lat - b.lat), dLon = Math.abs(a.lon - b.lon);
  if (dLat < 1e-5 && dLon < 1e-5) return true;
  return dLat < 1e-4 && dLon < 1e-4 && String(a.name || "").trim().toLowerCase() === String(b.name || "").trim().toLowerCase();
}
// Splits incoming records into { fresh, dupes, lookup } against existing places (and each other).
export function planImport(records, existing) {
  const fresh = [], dupes = [], lookup = [];
  const seen = (existing || []).slice();
  for (const r of records || []) {
    if (r.needsLookup) { lookup.push(r); continue; }
    if (seen.some((e) => isDuplicate(e, r))) { dupes.push(r); continue; }
    seen.push(r); fresh.push(r);
  }
  return { fresh, dupes, lookup };
}

/* ------------------------------------------------ exports */
export function placesToCSV(places, lists) {
  const ln = Object.fromEntries((lists || []).map((l) => [l.id, l.name]));
  const rows = [["name", "latitude", "longitude", "address", "list", "labels", "note", "kind", "osm", "created"]];
  for (const p of places || []) rows.push([p.name, (+p.lat).toFixed(7), (+p.lon).toFixed(7), p.address || "", p.kind ? "" : ln[p.list] || p.list || "",
    (p.labels || []).join("; "), p.note || "", p.kind || "", p.osm || "", p.created ? new Date(p.created).toISOString() : ""]);
  return toCSV(rows);
}
const xmlEsc = (s) => String(s == null ? "" : s).replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]);
// KML with one <Folder> per list (Google My Maps / Earth show them as layers).
export function placesToKML(places, lists, name = "FreeMaps saved places") {
  const order = (lists || []).map((l) => l.id);
  const ln = Object.fromEntries((lists || []).map((l) => [l.id, l.name]));
  const groups = new Map();
  for (const p of places || []) {
    const k = p.kind ? "__hw" : p.list || "__none";
    (groups.get(k) || groups.set(k, []).get(k)).push(p);
  }
  const keys = [...groups.keys()].sort((a, b) => (order.indexOf(a) + 1 || 999) - (order.indexOf(b) + 1 || 999));
  const pm = (p) => {
    const desc = [p.address, p.note, (p.labels || []).length ? "Labels: " + p.labels.join(", ") : ""].filter(Boolean).join("\n");
    return `    <Placemark><name>${xmlEsc(p.kind === "home" ? "Home" : p.kind === "work" ? "Work" : p.name)}</name>${desc ? `<description>${xmlEsc(desc)}</description>` : ""}${p.address ? `<address>${xmlEsc(p.address)}</address>` : ""}<Point><coordinates>${(+p.lon).toFixed(7)},${(+p.lat).toFixed(7)}</coordinates></Point></Placemark>`;
  };
  const folders = keys.map((k) => `  <Folder><name>${xmlEsc(k === "__hw" ? "Home & work" : k === "__none" ? "Other" : ln[k] || k)}</name>\n${groups.get(k).map(pm).join("\n")}\n  </Folder>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${xmlEsc(name)}</name>\n${folders.join("\n")}\n</Document></kml>\n`;
}
