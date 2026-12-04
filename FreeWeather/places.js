// Saved places, the selected place, "my location" (GPS) and temporary places
// opened from links or the radar. Stored in localStorage (freeweather.*), so
// the suite backup carries them to a new device.
import { store } from "./wx.js";
import { reverse } from "./api.js";

const listeners = new Set();
export const onPlaces = (f) => { listeners.add(f); return () => listeners.delete(f); };
const emit = () => listeners.forEach((f) => f());

export const list = () => store.get("places", []);
const save = (a) => { store.set("places", a); emit(); };
export const gpsPlace = () => store.get("gps", null);
let temp = null; // place opened from a link / the map, not saved

export function all() {
  const g = gpsPlace();
  return [...(g && store.get("useGps", true) ? [g] : []), ...list()];
}
export function byId(id) {
  if (id === "gps") return gpsPlace();
  if (temp && temp.id === id) return temp;
  return list().find((p) => p.id === id) || null;
}
export function current() {
  const id = store.get("current", null);
  return (id && byId(id)) || (temp) || all()[0] || null;
}
export function select(id) { store.set("current", id); emit(); }
export function setTemp(p) { temp = { ...p, id: p.id || "t:" + (+p.lat).toFixed(3) + "," + (+p.lon).toFixed(3), temp: true }; store.set("current", temp.id); emit(); return temp; }
export const isSaved = (p) => p && (p.id === "gps" || list().some((x) => x.id === p.id || (Math.abs(x.lat - p.lat) < 0.01 && Math.abs(x.lon - p.lon) < 0.01)));

export function add(p) {
  const a = list();
  const dup = a.find((x) => x.id === p.id || (Math.abs(x.lat - p.lat) < 0.01 && Math.abs(x.lon - p.lon) < 0.01));
  if (dup) { select(dup.id); return dup; }
  const id = p.temp || !p.id || p.id.startsWith("t:") ? "p" + Date.now().toString(36) : p.id;
  const rec = { id, name: p.name, admin: p.admin || "", country: p.country || "", cc: p.cc || "", lat: +p.lat, lon: +p.lon, tz: p.tz || "" };
  a.push(rec);
  if (temp && temp.id === p.id) temp = null;
  save(a);
  select(id);
  return rec;
}
export function remove(id) {
  if (id === "gps") { store.set("useGps", false); store.remove("gps"); }
  else save(list().filter((p) => p.id !== id));
  if (store.get("current") === id) store.remove("current");
  emit();
}
export function rename(id, name) { save(list().map((p) => (p.id === id ? { ...p, name } : p))); }
export function move(id, delta) {
  const a = list(), i = a.findIndex((p) => p.id === id), j = i + delta;
  if (i < 0 || j < 0 || j >= a.length) return;
  [a[i], a[j]] = [a[j], a[i]];
  save(a);
}
export function reorder(ids) { const a = list(); save(ids.map((id) => a.find((p) => p.id === id)).filter(Boolean)); }
// Previous / next place (keyboard [ ], controller shoulder buttons, swipes).
export function step(d) {
  const a = all(); if (!a.length) return null;
  const c = current(), i = Math.max(0, a.findIndex((p) => c && p.id === c.id));
  const n = a[(i + d + a.length) % a.length];
  select(n.id);
  return n;
}

export const label = (p) => (p ? [p.admin && p.admin !== p.name ? p.admin : "", p.country].filter(Boolean).join(", ") : "");

// Ask the browser where we are; names it with Nominatim (fails soft).
export function locate({ quiet = false } = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error("This browser can't share your location.")); return; }
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude: lat, longitude: lon } = pos.coords;
      const prev = gpsPlace();
      const moved = !prev || Math.abs(prev.lat - lat) > 0.02 || Math.abs(prev.lon - lon) > 0.02;
      const r = moved ? await reverse(lat, lon) : prev;
      const g = { id: "gps", gps: true, name: r.name || "My location", admin: r.admin || "", country: r.country || "", cc: r.cc || "", lat, lon, t: Date.now() };
      store.set("gps", g); store.set("useGps", true);
      if (!quiet) select("gps"); else emit();
      resolve(g);
    }, (e) => reject(new Error(e.code === 1 ? "Location access was blocked. Allow it in your browser's site settings." : "Couldn't find your location.")),
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60e3 });
  });
}
