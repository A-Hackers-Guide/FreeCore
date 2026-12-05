// FreeMaps storage: saved places + lists + tracks in IndexedDB, small
// preferences and recent searches in localStorage (core makeStore).
import { openDB, makeStore, uid } from "../core/core.js";
import { normLabels, planImport } from "./placesio.js";
import { cleanPlace, cleanList, cleanTrack, cleanStored, cleanPoints, latLon, osmRef, text } from "./safe.js";

// Everything read back from storage may come from a restored backup (or a
// file edited by hand), so records are cleaned on the way out: text fields are
// strings, colours are #hex, positions are on Earth (safe.js). Settings keep
// the type of their default.
const rawStore = makeStore("freemaps");
export const store = {
  ...rawStore,
  get: (k, def) => cleanStored(k, rawStore.get(k, def), def),
  update(k, def, fn) { const v = fn(store.get(k, def)); rawStore.set(k, v); return v; },
};
export const db = openDB("freemaps", ["places", "lists", "tracks", "state"]);

export const DEFAULT_LISTS = [
  { id: "favourites", name: "Favorites", icon: "star", color: "#e8a317", builtin: true },
  { id: "want", name: "Want to go", icon: "flag", color: "#1f9d6b", builtin: true },
];
export const LIST_ICONS = ["star", "flag", "bookmark", "heart", "restaurant", "cafe", "hotel", "home", "work", "cart", "place", "route"];
export const LIST_COLORS = ["#e8a317", "#1f9d6b", "#2f6fed", "#e0405e", "#7a4dff", "#00a3bf", "#f06a00", "#6b7280"];

/* ------------------------------------------------ change events */
const subs = new Set();
export const onData = (f) => { subs.add(f); return () => subs.delete(f); };
const changed = (what) => subs.forEach((f) => f(what));

/* ------------------------------------------------ lists */
export async function getLists() {
  const stored = (await db.all("lists")).map(cleanList).filter(Boolean);
  const map = new Map(DEFAULT_LISTS.map((l) => [l.id, { ...l }]));
  for (const l of stored) map.set(l.id, { ...(map.get(l.id) || {}), ...l, builtin: (map.get(l.id) || {}).builtin });
  // The built-in list used to be called "Favourites" (UK spelling); a stored
  // copy (after changing its icon or color) shows the US name unless renamed.
  const fav = map.get("favourites");
  if (fav && fav.name === "Favourites") fav.name = "Favorites";
  return [...map.values()].sort((a, b) => (b.builtin ? 1 : 0) - (a.builtin ? 1 : 0) || (a.created || 0) - (b.created || 0));
}
export async function saveList(list) {
  const l = cleanList({ id: list.id || uid(), name: list.name || "List", icon: list.icon || "bookmark", color: list.color || LIST_COLORS[2], created: list.created || Date.now(), builtin: list.builtin });
  await db.put("lists", l.id, l);
  changed("lists");
  return l;
}
export async function deleteList(id) {
  const places = (await db.all("places")).filter((p) => p.list === id);
  await db.putMany("places", places.map((p) => [p.id, { ...p, list: "favourites" }]));
  await db.del("lists", id);
  changed("lists"); changed("places");
}

/* ------------------------------------------------ places */
// place: { id, name, lat, lon, address, type, icon, osm, list, kind: "home"|"work"|undefined, note, labels: [], created }
// labels (round 6) are free-text tags across lists; records saved before
// round 6 simply have none (read as []), so no migration step is needed.
const allPlaces = async () => (await db.all("places")).map(cleanPlace).filter((p) => p && p.id);
export async function getPlaces() { return (await allPlaces()).sort((a, b) => (b.created || 0) - (a.created || 0)); }
export async function savePlace(p) {
  const rec = cleanPlace({ id: p.id || uid(), name: p.name || "Saved place", lat: +p.lat, lon: +p.lon, address: p.address || "", type: p.type || "",
    icon: p.icon || "place", osm: p.osm || null, list: p.list || (p.kind ? null : "favourites"), kind: p.kind || null, note: p.note || "", created: p.created || Date.now(),
    tags: p.tags && typeof p.tags === "object" && Object.keys(p.tags).length ? p.tags : null, // OSM details kept for offline viewing
    labels: normLabels(p.labels) });
  if (!rec || !rec.id) throw new Error("This place has no valid position.");
  if (rec.kind) {
    // only one home and one work
    for (const o of await db.all("places")) if (o && o.kind === rec.kind && o.id !== rec.id) await db.del("places", o.id);
  }
  await db.put("places", rec.id, rec);
  changed("places");
  return rec;
}
export async function deletePlace(id) { await db.del("places", id); changed("places"); }
export async function findSaved(place) {
  const all = await allPlaces();
  return all.filter((s) => !s.kind && ((place.osm && s.osm === place.osm) || (Math.abs(s.lat - place.lat) < 1e-5 && Math.abs(s.lon - place.lon) < 1e-5)));
}
export async function getKind(kind) { return (await allPlaces()).find((p) => p.kind === kind) || null; }

export function placesToGeoJSON(places, lists) {
  const ln = Object.fromEntries(lists.map((l) => [l.id, l.name]));
  return {
    type: "FeatureCollection",
    features: places.map((p) => ({
      type: "Feature",
      properties: { name: p.name, address: p.address || undefined, type: p.type || undefined, list: p.kind ? undefined : ln[p.list] || p.list, kind: p.kind || undefined,
        note: p.note || undefined, labels: p.labels && p.labels.length ? p.labels : undefined, osm: p.osm || undefined, created: new Date(p.created || Date.now()).toISOString() },
      geometry: { type: "Point", coordinates: [+p.lon.toFixed(7), +p.lat.toFixed(7)] },
    })),
  };
}
// Imports Point features; lists named in properties.list are created when missing.
export async function importPlacesGeoJSON(gj) {
  const feats = gj.type === "FeatureCollection" ? gj.features : gj.type === "Feature" ? [gj] : [];
  const lists = await getLists();
  const byName = new Map(lists.map((l) => [l.name.toLowerCase(), l]));
  const existing = await allPlaces();
  let n = 0;
  for (const f of feats) {
    if (!f || !f.geometry || f.geometry.type !== "Point") continue;
    const ll = Array.isArray(f.geometry.coordinates) ? latLon(f.geometry.coordinates[1], f.geometry.coordinates[0]) : null;
    if (!ll) continue;
    const { lat, lon } = ll;
    const pr = f.properties && typeof f.properties === "object" ? f.properties : {};
    let listId = "favourites";
    if (pr.list) {
      let l = byName.get(String(pr.list).toLowerCase());
      if (!l) { l = await saveList({ name: String(pr.list).slice(0, 60) }); byName.set(l.name.toLowerCase(), l); }
      listId = l.id;
    }
    const dup = existing.find((e) => Math.abs(e.lat - lat) < 1e-6 && Math.abs(e.lon - lon) < 1e-6 && e.name === (pr.name || pr.title));
    if (dup) continue;
    await savePlace({ name: text(pr.name, 300) || text(pr.title, 300) || "Imported place", lat, lon, address: text(pr.address, 500) || text(pr.description, 500), type: text(pr.type, 120), osm: osmRef(pr.osm),
      list: pr.kind ? null : listId, kind: pr.kind === "home" || pr.kind === "work" ? pr.kind : null, note: text(pr.note, 5000), labels: Array.isArray(pr.labels) ? pr.labels : [], created: Date.parse(pr.created) || Date.now() });
    n++;
  }
  return n;
}

// Bulk import of parsed records ({ name, lat, lon, address, note, labels,
// list?: name, created }): one write and one change event. Records without
// a list name go to listId; extraLabels are added to every record.
// Returns { added, dupes, lookup } (lookup = records that still need coordinates).
export async function importPlaces(records, { listId = "favourites", extraLabels = [], icon = "place" } = {}) {
  const existing = await allPlaces();
  const plan = planImport(records, existing);
  const lists = await getLists();
  const byName = new Map(lists.map((l) => [l.name.toLowerCase(), l]));
  const listFor = async (name) => {
    if (!name) return listId;
    let l = byName.get(String(name).toLowerCase());
    if (!l) { l = await saveList({ name: String(name).slice(0, 60) }); byName.set(l.name.toLowerCase(), l); }
    return l.id;
  };
  const recs = [];
  for (const r of plan.fresh) {
    const rec = cleanPlace({ id: uid(), name: text(r.name, 200) || "Imported place", lat: +r.lat, lon: +r.lon, address: r.address, type: r.type, icon,
      osm: r.osm, list: await listFor(text(r.list, 60)), kind: null, note: r.note, created: r.created || Date.now(), tags: null,
      labels: normLabels([...(Array.isArray(r.labels) ? r.labels : []), ...extraLabels].map((x) => text(x, 40)).filter(Boolean)) });
    if (rec) recs.push([rec.id, rec]);
  }
  if (recs.length) { await db.putMany("places", recs); changed("places"); }
  return { added: recs.length, dupes: plan.dupes.length, lookup: plan.lookup };
}
// Replaces a place's labels.
export async function setLabels(id, labels) {
  const p = cleanPlace(await db.get("places", id));
  if (!p || !p.id) return null;
  const rec = { ...p, labels: normLabels(labels) };
  await db.put("places", id, rec);
  changed("places");
  return rec;
}

/* ------------------------------------------------ recent searches */
export function getRecent() { return store.get("recent", []); }
export function addRecent(place) {
  if (!place || !isFinite(place.lat)) return;
  const item = { id: place.id, name: place.name, address: place.address || "", lat: place.lat, lon: place.lon, icon: place.icon || "place", osm: place.osm || null, type: place.type || "", t: Date.now() };
  store.update("recent", [], (list) => [item, ...list.filter((r) => r.id !== item.id && !(r.name === item.name && Math.abs(r.lat - item.lat) < 1e-5))].slice(0, 25));
  changed("recent");
}
export function removeRecent(id) { store.update("recent", [], (l) => l.filter((r) => r.id !== id)); changed("recent"); }
export function clearRecent() { store.set("recent", []); changed("recent"); }

/* ------------------------------------------------ tracks */
// track: { id, name, created, points: [[lon, lat, ele, time]], stats, source: "recorded"|"imported", waypoints, color }
export async function getTracks() { return (await db.all("tracks")).map(cleanTrack).filter(Boolean).sort((a, b) => (b.created || 0) - (a.created || 0)); }
export async function getTrack(id) { return cleanTrack(await db.get("tracks", id)); }
export async function saveTrack(t) {
  const rec = cleanTrack({ ...t, id: t.id || uid(), created: t.created || Date.now() });
  if (!rec) throw new Error("This track can't be saved.");
  await db.put("tracks", rec.id, rec); changed("tracks"); return rec;
}
export { cleanPoints };
export async function deleteTrack(id) { await db.del("tracks", id); changed("tracks"); }

/* ------------------------------------------------ misc state (recording in progress) */
export const getState = (k) => db.get("state", k);
export const setState = (k, v) => db.put("state", k, v);
export const delState = (k) => db.del("state", k);
