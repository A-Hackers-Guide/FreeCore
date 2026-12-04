// Reviews-lite: your own star rating, "been here" date and private notes for
// any place, kept only on this device (IndexedDB "freemaps", included in the
// suite backup). Shown on place sheets and listed in "My ratings & notes".
import { h, clear, toast, debounce, downloadBlob, fmt, pickFiles, dialog, uid } from "../core/core.js";
import { shrink } from "./parking.js";
import { photoBlob, text, latLon, osmRef } from "./safe.js";
import * as data from "./data.js";
import { haversine } from "./geo.js";
import { app, ico, ibtn, header, loadingBox, distText } from "./ui.js";
import { Loc } from "./location.js";

const PREFIX = "pn:";
// Stable key for a place: its OSM id, else its rounded position.
export const noteKey = (p) => (p.osm ? "osm:" + p.osm : `pt:${(+p.lat).toFixed(5)},${(+p.lon).toFixed(5)}`);
// Notes may come back from a restored backup: plain strings and numbers only
// (an object as a name would become attributes when it's shown).
const cleanNote = (v) => {
  if (!v || typeof v !== "object") return null;
  const ll = latLon(v.lat, v.lon);
  const num = (x, lo, hi) => (typeof x === "number" && isFinite(x) ? Math.max(lo, Math.min(hi, x)) : 0);
  return { ...v, ...(ll || { lat: NaN, lon: NaN }), name: text(v.name, 200), note: text(v.note, 5000), type: text(v.type, 120), osm: osmRef(v.osm),
    rating: Math.round(num(v.rating, 0, 5)), photos: Math.round(num(v.photos, 0, 99)), visited: num(v.visited, 0, 1e14) || null, updated: num(v.updated, 0, 1e14), created: num(v.created, 0, 1e14) };
};
export const getNote = (p) => data.getState(PREFIX + noteKey(p)).then(cleanNote).catch(() => null);
export async function setNote(p, patch) {
  const key = noteKey(p);
  const cur = (await data.getState(PREFIX + key).catch(() => null)) || { key, created: Date.now() };
  const rec = { ...cur, name: p.pin ? (p.title || cur.name || "Dropped pin") : p.name || cur.name, lat: +p.lat, lon: +p.lon, osm: p.osm || null, type: p.type || cur.type || "", ...patch, updated: Date.now() };
  if (!rec.rating && !rec.note && !rec.visited && !rec.photos) { await data.delState(PREFIX + key); return null; }
  await data.setState(PREFIX + key, rec);
  return rec;
}
export async function allNotes() {
  const entries = await data.db.entries("state");
  return entries.filter(([k]) => String(k).startsWith(PREFIX)).map(([, v]) => cleanNote(v)).filter((v) => v && isFinite(v.lat)).sort((a, b) => (b.updated || 0) - (a.updated || 0));
}

// Photos of a place (waypoint photos), shrunk on the device and kept in
// IndexedDB next to the note ("ph:<place key>:<id>" → JPEG Blob). Never uploaded;
// the suite backup leaves Blobs out, so they stay on this device.
const PH = "ph:";
const MAX_PHOTOS = 12;
export async function photoKeys(p) {
  const pre = PH + noteKey(p) + ":";
  try { return (await data.db.keys("state")).filter((k) => String(k).startsWith(pre)).sort(); } catch { return []; }
}
async function addPhotos(p, files) {
  const have = (await photoKeys(p)).length;
  const list = files.filter((f) => /^image\//.test(f.type)).slice(0, Math.max(0, MAX_PHOTOS - have));
  if (!list.length) { if (files.length) toast(have >= MAX_PHOTOS ? `Up to ${MAX_PHOTOS} photos per place` : "That isn't a photo"); return 0; }
  for (const f of list) await data.setState(`${PH}${noteKey(p)}:${Date.now().toString(36)}${uid().slice(0, 4)}`, await shrink(f));
  return list.length;
}

const stars = (n, onPick, size = "") => h("div.fm-stars" + size, { role: onPick ? "radiogroup" : "img", "aria-label": n ? `${n} of 5 stars` : "Not rated" },
  [1, 2, 3, 4, 5].map((i) => onPick
    ? h("button.fm-star" + (i <= n ? ".on" : ""), { type: "button", role: "radio", "aria-checked": String(i === n), "aria-label": `${i} star${i > 1 ? "s" : ""}`, onclick: () => onPick(i === n ? 0 : i), html: STAR })
    : h("span.fm-star" + (i <= n ? ".on" : ""), { html: STAR })));
const STAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17.3l6.2 3.7-1.6-7 5.4-4.7-7.1-.6L12 2 9.1 8.7 2 9.3l5.4 4.7-1.6 7z"/></svg>`;

// Section for the place sheet.
export function notesBox(p) {
  const box = h("div.fm-notes");
  let rec = null;
  const save = async (patch, msg) => { rec = await setNote(p, { ...(rec || {}), ...patch }); render(); if (msg) toast(msg); };
  // Typing saves quietly (no re-render, so the cursor stays put).
  const saveText = debounce(async (v) => { rec = await setNote(p, { ...(rec || {}), note: v.trim() }); }, 600);
  const render = () => {
    clear(box);
    const visited = rec && rec.visited;
    const ta = h("textarea.input.fm-notearea", { rows: 2, placeholder: "Private notes: what you ordered, the best table, opening quirks…", "aria-label": "Your private notes", value: (rec && rec.note) || "",
      oninput: (e) => saveText(e.target.value) });
    box.append(h("div.fm-sec.row", h("span.grow", "Your rating & notes"), h("span.muted.small", "Only on this device")),
      h("div.row.wrap.fm-noterow",
        stars((rec && rec.rating) || 0, (n) => save({ rating: n }, n ? `Rated ${n} star${n > 1 ? "s" : ""}` : "Rating removed")),
        h("button.chip" + (visited ? ".on" : ""), { type: "button", "aria-pressed": String(!!visited), onclick: () => save({ visited: visited ? null : Date.now() }) },
          ico(visited ? "check" : "flag"), visited ? "Been here · " + new Date(visited).toLocaleDateString([], { month: "short", year: "numeric" }) : "Mark as been here")),
      ta, photoRow);
  };
  // Photo strip (object URLs are revoked when the strip redraws or the sheet closes).
  const photoRow = h("div.fm-notephotos");
  let urls = [];
  const freeUrls = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };
  const drawPhotos = async () => {
    const keys = await photoKeys(p);
    const blobs = await Promise.all(keys.map((k) => data.getState(k).catch(() => null)));
    freeUrls();
    const add = async (capture) => {
      const files = await pickFiles({ accept: "image/*", multiple: !capture, capture: capture ? "environment" : "" });
      if (!files.length) return;
      const n = await addPhotos(p, files);
      if (n) { rec = await setNote(p, { ...(rec || {}), photos: (await photoKeys(p)).length }); toast(n === 1 ? "Photo added (only on this device)" : `${n} photos added`); drawPhotos(); }
    };
    photoRow.replaceChildren(
      ...keys.map((k, i) => {
        const b = photoBlob(blobs[i]); // only real Blobs, never a type that could run as a page
        if (!b) return null;
        const u = URL.createObjectURL(b); urls.push(u);
        return h("button.fm-notephoto", { type: "button", "aria-label": `Photo ${i + 1} of ${keys.length}`, onclick: () => viewPhoto(u, k) }, h("img", { src: u, alt: "" }));
      }).filter(Boolean),
      h("button.fm-notephoto.add", { type: "button", onclick: () => add(true), title: "Take a photo", "aria-label": "Take a photo of this place" }, ico("camera")),
      h("button.fm-notephoto.add", { type: "button", onclick: () => add(false), title: "Add photos from the gallery", "aria-label": "Add photos from your gallery" }, ico("image")));
  };
  const viewPhoto = async (u, k) => {
    const v = await dialog({ title: (rec && rec.name) || p.name || "Photo", wide: true, body: h("img.fm-photobig", { src: u, alt: "Your photo of this place" }),
      actions: [{ label: "Delete", value: "del" }, { label: "Close", value: "close", primary: true }] });
    if (v === "del") { await data.delState(k); rec = await setNote(p, { ...(rec || {}), photos: (await photoKeys(p)).length || 0 }); drawPhotos(); toast("Photo deleted"); }
  };
  render();
  drawPhotos();
  getNote(p).then((r) => { rec = r; render(); }).catch(() => {});
  app.onLeave(freeUrls);
  return box;
}

export function notesView(params, query, isCurrent) {
  app.view("notes", "half");
  let filter = query.f || "all";
  const node = h("div", header("My ratings & notes", { onClose: app.home }), loadingBox());
  const render = async () => {
    const all = await allNotes();
    if (!isCurrent()) return;
    const me = Loc.last ? [Loc.last.lon, Loc.last.lat] : null;
    const shown = all.filter((r) => filter === "all" || (filter === "visited" ? r.visited : filter === "top" ? r.rating >= 4 : filter === "notes" ? r.note : true));
    app.clearViewMarkers();
    clear(node).append(
      header("My ratings & notes", { onClose: app.home, sub: `${all.length} place${all.length === 1 ? "" : "s"}`, actions: all.length ? [ibtn("download", "Export as GeoJSON", () => exportNotes(all))] : [] }),
      h("div.chips", [["all", "All"], ["top", "4+ stars"], ["visited", "Been here"], ["notes", "With notes"]].map(([v, l]) =>
        h("button.chip" + (filter === v ? ".on" : ""), { type: "button", onclick: () => { filter = v; render(); } }, l))),
      !all.length ? h("div.empty", ico("star"), h("h3", "No ratings yet"), h("p", "Open any place and give it stars, mark it as visited or jot a private note. It stays on this device.")) :
      h("div.list", shown.map((r) => {
        app.addViewMarker({ lon: r.lon, lat: r.lat, el: h("div.fm-notedot", { title: r.name }, r.rating ? String(r.rating) : "•") });
        return h("button.item", { type: "button", onclick: () => app.openPlace({ id: r.osm ? "osm:" + r.osm : `pt:${(+r.lat).toFixed(6)},${(+r.lon).toFixed(6)}`, name: r.name, lat: r.lat, lon: r.lon, osm: r.osm, type: r.type, icon: "place", tags: {} }) },
          h("span.thumb", ico(r.visited ? "check" : "star")),
          h("span.meta", h("span.title", r.name || "Place"), r.rating ? stars(r.rating, null, ".sm") : null, h("span.sub", [r.note, r.photos ? (r.photos === 1 ? "1 photo" : r.photos + " photos") : null, r.visited ? "been " + fmt.ago(r.visited) : null].filter(Boolean).join(" · "))),
          me ? h("span.muted.small", distText(haversine(me, [r.lon, r.lat]))) : null);
      })));
  };
  render();
  return node;
}

function exportNotes(all) {
  const gj = { type: "FeatureCollection", features: all.map((r) => ({ type: "Feature", properties: { name: r.name, rating: r.rating || undefined, note: r.note || undefined, visited: r.visited ? new Date(r.visited).toISOString() : undefined, osm: r.osm || undefined },
    geometry: { type: "Point", coordinates: [+(+r.lon).toFixed(7), +(+r.lat).toFixed(7)] } })) };
  downloadBlob(new Blob([JSON.stringify(gj, null, 1)], { type: "application/geo+json" }), "freemaps-ratings-and-notes.geojson");
}
export { stars };
