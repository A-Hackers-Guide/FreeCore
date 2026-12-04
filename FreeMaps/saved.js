// Saved places: Home, Work, custom lists (folders), labels across lists,
// markers on the map, the "All saved places" screen with search and label
// filters, import (GeoJSON, GPX/KML waypoints, Google Takeout JSON/CSV) and
// export (GeoJSON, CSV, GPX, KML with a folder per list).
import { h, clear, dialog, confirmDialog, promptDialog, menu, toast, downloadBlob, pickFiles, debounce, persistStorage, throttle } from "../core/core.js";
import * as data from "./data.js";
import * as api from "./api.js";
import { Loc } from "./location.js";
import { haversine, formatLatLon, toGPX, toKML } from "./geo.js";
import { app, ico, ibtn, header, errorBox, loadingBox, poiMarker, distText } from "./ui.js";
import { setDirections } from "./directions.js";
import { shareSheet } from "./share.js";
import { encodeList, decodeList, LINK_MAX } from "./listshare.js";
import { clusterPoints, clusterBounds, pageSlice } from "./cluster.js";
import { addReminder } from "./reminders.js";
import { text as str, latLon, osmRef, hexColor } from "./safe.js";
import { normLabels, labelCounts, filterSaved, isTakeoutJSON, parseTakeoutJSON, parsePlacesCSV, parseWaypointsXML, placesToCSV, placesToKML } from "./placesio.js";

const placeId = (p) => p.osm ? "osm:" + p.osm : "saved:" + p.id;
function openSaved(p) {
  const id = placeId(p);
  app.placeCache.set(id, { ...p, id, savedId: p.id, tags: (app.placeCache.get(id) || {}).tags || p.tags || {} });
  app.openPlace(app.placeCache.get(id));
}

/* ------------------------------------------------ markers */
let savedMarkers = [];
// Up to CLUSTER_AT places every marker is on the map; above that (big
// imports) only places in view get markers, grouped into numbered clusters.
export const CLUSTER_AT = 150;
export function initSavedMarkers() {
  let places = [], L = {}, single = [];
  const clearAll = () => { savedMarkers.forEach((m) => m.remove()); savedMarkers = []; };
  const placeMark = (p) => {
    const l = L[p.list];
    const icon = p.kind === "home" ? "home" : p.kind === "work" ? "work" : l ? l.icon : "star";
    const color = p.kind ? "#2f6fed" : l ? l.color : "#e8a317";
    const el = poiMarker(icon, { title: p.kind ? (p.kind === "home" ? "Home" : "Work") + ": " + p.name : p.name, color, small: true, onclick: () => openSaved(p) });
    el.classList.add("fm-saved");
    return app.map.addMarker({ lon: p.lon, lat: p.lat, el, z: 1 });
  };
  const clusterMark = (c) => {
    const el = h("button.fm-cluster", { type: "button", dataset: { interactive: "1" }, title: `${c.count} saved places`, "aria-label": `${c.count} saved places here. Zoom in`,
      style: { "--size": Math.round(30 + Math.min(18, Math.log2(c.count) * 3)) + "px" },
      onclick: () => {
        const b = clusterBounds(c.items);
        if (b[2] - b[0] < 1e-5 && b[3] - b[1] < 1e-5) menu(el, c.items.slice(0, 20).map((p) => ({ label: p.name, icon: "place", onclick: () => openSaved(p) })));
        else app.fitBounds(b, Math.min(19, app.map.zoom + 3));
      } }, h("b", c.count > 999 ? Math.round(c.count / 100) / 10 + "k" : String(c.count)));
    return app.map.addMarker({ lon: c.lon, lat: c.lat, el, z: 1 });
  };
  const draw = () => {
    clearAll();
    if (!app.store.get("showSaved", true)) return;
    if (single.length <= CLUSTER_AT) { for (const p of places) savedMarkers.push(placeMark(p)); return; }
    for (const p of places) if (p.kind) savedMarkers.push(placeMark(p));
    for (const c of clusterPoints(single, { zoom: app.map.zoom, bounds: app.map.getBounds() })) savedMarkers.push(c.count === 1 ? placeMark(c.items[0]) : clusterMark(c));
  };
  const render = async () => {
    const [ps, lists] = await Promise.all([data.getPlaces(), data.getLists()]);
    places = ps; L = Object.fromEntries(lists.map((l) => [l.id, l])); single = ps.filter((p) => !p.kind);
    draw();
  };
  const onMove = throttle(() => { if (single.length > CLUSTER_AT) draw(); }, 250);
  app.map.on("moveend", onMove);
  data.onData((w) => { if (w === "places" || w === "lists") render(); });
  app.store.on("showSaved", render);
  render();
}

// A long list rendered a page at a time (200 rows, then "Show more"), so
// thousands of imported places don't freeze the phone.
function pagedList(items, row, { shown = 0, onMore, page = 200 } = {}) {
  const list = h("div.list");
  const more = h("button.btn.ghost.block.fm-showmore", { type: "button" });
  let n = 0;
  const add = (upto) => {
    const { items: part, more: left } = pageSlice(items, upto, page);
    for (let i = n; i < part.length; i++) {
      const el = row(part[i]);
      // Clickable rows open with Enter / Space too (keyboard, remote, gamepad A).
      if (el.classList.contains("clickable") && !el.hasAttribute("tabindex")) {
        el.tabIndex = 0;
        el.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === el) { e.preventDefault(); el.click(); } });
      }
      list.append(el);
    }
    n = part.length;
    more.hidden = left <= 0;
    more.textContent = `Show ${Math.min(page, left)} more (${left} left)`;
  };
  more.onclick = () => {
    const first = n;
    add(n + page);
    onMore && onMore(n);
    const f = list.children[first];
    if (f) f.focus();
  };
  add(shown);
  return h("div.fm-paged", list, more);
}

/* ------------------------------------------------ pick a place (for Home / Work) */
export function pickPlaceDialog(title) {
  return new Promise((resolve) => {
    let ctl = null, picked = null;
    const results = h("div.list.fm-pickres");
    const inp = h("input.input", { type: "search", placeholder: "Search for an address", "aria-label": "Search for an address", autocomplete: "off" });
    const choose = (p) => { picked = p; document.querySelector(".fm-pickdlg")?.closest(".backdrop")?.querySelector(".btn.primary")?.click(); };
    const row = (iconName, title, sub, p) => h("button.item", { type: "button", onclick: () => choose(p) }, h("span.thumb", ico(iconName)), h("span.meta", h("span.title", title), sub ? h("span.sub", sub) : null));
    const base = () => clear(results).append(row("myLocation", "Use my current location", "Uses GPS", "me"));
    base();
    const search = debounce(async () => {
      const q = inp.value.trim();
      if (q.length < 2) { base(); return; }
      ctl && ctl.abort(); ctl = new AbortController();
      clear(results).append(h("div.fm-sugnote", h("span.spinner.sm"), "Searching…"));
      try {
        const [lon, lat] = app.map.getCenter();
        const res = await api.suggest(q, { lat, lon, signal: ctl.signal });
        clear(results);
        if (!res.length) results.append(h("div.fm-sugnote", "No matches"));
        res.forEach((p) => results.append(row(p.icon, p.name, p.address, p)));
      } catch (e) { if (e.name !== "AbortError") clear(results).append(h("div.fm-sugnote", e.message)); }
    }, 300);
    inp.addEventListener("input", search);
    dialog({ title, body: h("div.stack.fm-pickdlg", inp, results), actions: [{ label: "Cancel", value: null }, { label: "OK", value: () => picked, primary: true }] })
      .then(async (v) => {
        if (v === "me") {
          try { const p = await app.locate(); let r = null; try { r = await api.reverse(p.lat, p.lon); } catch {}
            resolve({ name: r ? r.name : "My location", address: r ? r.address : "", lat: p.lat, lon: p.lon, icon: "home" }); }
          catch { resolve(null); }
          return;
        }
        resolve(v || null);
      });
  });
}

async function setKind(kind) {
  const p = await pickPlaceDialog(kind === "home" ? "Set your home" : "Set your work");
  if (!p) return null;
  const rec = await data.savePlace({ ...p, id: undefined, kind, list: null, name: p.name, icon: kind });
  toast(kind === "home" ? "Home saved" : "Work saved");
  return rec;
}
export async function openKind(kind) {
  const p = await data.getKind(kind) || await setKind(kind);
  if (p) openSaved(p);
}

export async function homeWorkRow() {
  const [home, work] = await Promise.all([data.getKind("home"), data.getKind("work")]);
  const card = (kind, p) => h("div.fm-hwcard",
    h("button.fm-hwmain", { type: "button", onclick: () => p ? openSaved(p) : setKind(kind) },
      h("span.fm-qic", ico(kind)),
      h("span.meta", h("span.title", kind === "home" ? "Home" : "Work"), h("span.sub", p ? p.address || p.name : "Set location"))),
    p ? ibtn("directions", `Directions to ${kind}`, () => setDirections({ to: { ...p, name: kind === "home" ? "Home" : "Work" } }), "accent sm") : null);
  return h("div.fm-hw", card("home", home), card("work", work));
}

/* ------------------------------------------------ save dialog */
export async function saveDialog(place, existing = []) {
  const lists = await data.getLists();
  const cur = existing[0];
  const name = h("input.input", { value: cur ? cur.name : place.pin ? (place.title || "Dropped pin") : place.name, "aria-label": "Name" });
  const sel = h("select.input", { "aria-label": "List" },
    lists.map((l) => h("option", { value: l.id, selected: (cur ? cur.list : "favourites") === l.id }, l.name)),
    h("option", { value: "__new" }, "New list…"));
  const note = h("textarea.input", { rows: 2, placeholder: "Note (optional)", "aria-label": "Note" }, cur ? cur.note || "" : "");
  const kindBtns = h("div.row.wrap",
    h("button.btn.ghost.sm", { type: "button", onclick: () => setAsKind("home") }, ico("home"), "Set as Home"),
    h("button.btn.ghost.sm", { type: "button", onclick: () => setAsKind("work") }, ico("work"), "Set as Work"));
  let closeFn = null;
  const setAsKind = async (kind) => {
    await data.savePlace({ ...strip(place), id: undefined, kind, list: null, name: place.pin ? (place.title || place.address || "Dropped pin") : place.name, icon: kind });
    toast(kind === "home" ? "Saved as Home" : "Saved as Work");
    closeFn && closeFn();
  };
  const allPlaces = await data.getPlaces();
  const labels = labelsEditor(cur ? cur.labels || [] : [], labelCounts(allPlaces).map((x) => x.label));
  const body = h("div.stack", h("label.field", h("span", "Name"), name), h("label.field", h("span", "List"), sel), h("div.field", h("span", "Labels"), labels.el), note, kindBtns);
  const actions = [{ label: "Cancel", value: null }];
  if (cur) actions.push({ label: "Remove", value: "remove", danger: true });
  actions.push({ label: cur ? "Update" : "Save", value: "save", primary: true });
  const v = await dialog({ title: cur ? "Edit saved place" : "Save place", body, actions, onOpen: (_, close) => { closeFn = close; } });
  if (v === "remove") { for (const e of existing) await data.deletePlace(e.id); toast("Removed from saved places"); return; }
  if (v !== "save") return;
  let list = sel.value;
  if (list === "__new") {
    const n = await promptDialog("New list", { label: "List name", placeholder: "e.g. Holiday 2027", okLabel: "Create" });
    if (!n) return;
    list = (await data.saveList({ name: n.trim().slice(0, 60) })).id;
  }
  await data.savePlace({ ...strip(place), ...(cur || {}), name: name.value.trim() || place.name, list, note: note.value.trim(), labels: labels.get(), kind: null, id: cur ? cur.id : undefined, tags: place.tags || (cur && cur.tags) });
  persistStorage(); // ask the browser to keep saved data
  toast(cur ? "Saved place updated" : "Saved to " + ((await data.getLists()).find((l) => l.id === list) || {}).name, { action: "View", onAction: () => app.go("/saved/" + list) });
}
const strip = (p) => ({ name: p.name, lat: p.lat, lon: p.lon, address: p.address, type: p.type, icon: p.icon, osm: p.osm });

/* ------------------------------------------------ views */
export function savedView(params, query, isCurrent) {
  app.view("saved", "half");
  const node = h("div.fm-saved", header("Saved places", { onClose: app.home }), loadingBox());
  const render = async () => {
    const [places, lists] = await Promise.all([data.getPlaces(), data.getLists()]);
    if (!isCurrent()) return;
    const count = (id) => places.filter((p) => p.list === id && !p.kind).length;
    const labs = labelCounts(places);
    const sw = h("input", { type: "checkbox", checked: app.store.get("showSaved", true), onchange: () => app.store.set("showSaved", sw.checked) });
    clear(node).append(
      header("Saved places", { onClose: app.home, sub: `${places.length} place${places.length === 1 ? "" : "s"}` }),
      await homeWorkRow(),
      h("div.fm-sec", "Lists"),
      h("div.list", lists.map((l) => h("button.item", { type: "button", onclick: () => app.go("/saved/" + l.id) },
        h("span.thumb", { style: { background: l.color } }, h("span.fm-white", ico(l.icon))),
        h("span.meta", h("span.title", l.name), h("span.sub", `${count(l.id)} place${count(l.id) === 1 ? "" : "s"}`)))),
        places.length ? h("button.item", { type: "button", onclick: () => app.go("/places") },
          h("span.thumb", ico("search")), h("span.meta", h("span.title", "All saved places"), h("span.sub", "Search, filter by label or list, sort by distance"))) : null),
      labs.length ? h("div.fm-sec", "Labels") : null,
      labs.length ? h("div.chips.wrap.fm-labelchips", { role: "list", "aria-label": "Labels" }, labs.map((x) => h("button.chip", { type: "button", role: "listitem", onclick: () => app.go("/places?label=" + encodeURIComponent(x.label)) }, ico("label"), x.label, h("span.badge", String(x.count))))) : null,
      h("div.row.wrap.fm-gap",
        h("button.btn.ghost.sm", { type: "button", onclick: newList }, ico("add"), "New list"),
        h("button.btn.ghost.sm", { type: "button", onclick: (e) => exportMenu(e) }, ico("download"), "Export…"),
        h("button.btn.ghost.sm", { type: "button", onclick: (e) => importMenu(e) }, ico("upload"), "Import…")),
      h("label.fm-switchrow", h("span.grow", "Show saved places on the map"), h("span.switch", sw, h("i"))),
      !places.length ? h("p.muted.small", "Open any place and tap Save to keep it here. Everything stays on this device.") : null);
  };
  const off = data.onData(() => render());
  app.onLeave(off);
  render();
  return node;
}

async function newList() {
  const n = await promptDialog("New list", { label: "List name", placeholder: "e.g. Coffee spots", okLabel: "Create" });
  if (n && n.trim()) { const l = await data.saveList({ name: n.trim().slice(0, 60), icon: "bookmark" }); app.go("/saved/" + l.id); }
}

function exportMenu(e, listId, only = null) {
  menu(e, [
    { label: "GeoJSON (keeps lists, labels and notes)", icon: "download", onclick: () => exportAll(listId, "geojson", only) },
    { label: "CSV (spreadsheets)", icon: "download", onclick: () => exportAll(listId, "csv", only) },
    { label: "GPX (GPS devices, OsmAnd…)", icon: "download", onclick: () => exportAll(listId, "gpx", only) },
    { label: "KML (Google Earth, My Maps; a folder per list)", icon: "download", onclick: () => exportAll(listId, "kml", only) },
  ]);
}
async function exportAll(listId, format = "geojson", only = null) {
  const [places, lists] = await Promise.all([data.getPlaces(), data.getLists()]);
  const chosen = only || (listId ? places.filter((p) => p.list === listId) : places);
  if (!chosen.length) { toast("Nothing to export yet"); return; }
  const name = (listId ? (lists.find((l) => l.id === listId) || {}).name || "places" : "freemaps-saved-places").replace(/[^\w\- ]+/g, "").trim();
  if (format === "gpx") {
    const gpx = toGPX({ name, points: [], waypoints: chosen.map((p) => ({ name: p.name, lat: p.lat, lon: p.lon })) }).replace(/\s*<trk>[\s\S]*<\/trk>/, "");
    downloadBlob(new Blob([gpx], { type: "application/gpx+xml" }), name + ".gpx");
  } else if (format === "kml") {
    downloadBlob(new Blob([placesToKML(chosen, lists, name)], { type: "application/vnd.google-earth.kml+xml" }), name + ".kml");
  } else if (format === "csv") {
    downloadBlob(new Blob([placesToCSV(chosen, lists)], { type: "text/csv" }), name + ".csv");
  } else downloadBlob(new Blob([JSON.stringify(data.placesToGeoJSON(chosen, lists), null, 1)], { type: "application/geo+json" }), name + ".geojson");
}
// GeoJSON / GPX / KML: points become saved places, lines become tracks.
// Google Takeout files and CSVs go straight to the places importer.
const GEO_ACCEPT = ".geojson,.json,.gpx,.kml,.csv,application/geo+json,application/json,application/gpx+xml,application/vnd.google-earth.kml+xml,text/csv";
function importMenu(e) {
  menu(e, [
    { label: "Google Takeout saved places…", icon: "upload", onclick: takeoutHelp },
    { label: "GPX or KML waypoints…", icon: "upload", onclick: async () => importPlacesFlow(await pickFiles({ accept: ".gpx,.kml,application/gpx+xml,application/vnd.google-earth.kml+xml", multiple: true })) },
    { label: "GeoJSON or CSV…", icon: "upload", onclick: async () => importPlacesFlow(await pickFiles({ accept: ".geojson,.json,.csv,application/geo+json,application/json,text/csv", multiple: true })) },
    { label: "Any file (tracks too)…", icon: "upload", onclick: importGeo },
  ]);
}
async function importGeo() {
  const files = await pickFiles({ accept: GEO_ACCEPT, multiple: true });
  if (files.length && app.importFiles) app.importFiles(files);
}
async function takeoutHelp() {
  const v = await dialog({ title: "Import from Google Takeout", body: h("div.stack",
    h("p", "Your Google Maps saved places can come with you. Nothing is uploaded: the files are read on this device."),
    h("ol.fm-steps-plain",
      h("li", "Go to takeout.google.com and choose only “Saved” and “Maps (your places)”."),
      h("li", "Download the export and unzip it."),
      h("li", "Pick “Saved Places.json”, “Labeled places.json” and any list CSV files (for example “Want to go.csv”).")),
    h("p.muted.small", "Places in list CSVs usually come without coordinates; FreeMaps can look them up by name on OpenStreetMap (one per second), or skip them.")),
    actions: [{ label: "Cancel", value: false }, { label: "Choose files", value: true, primary: true }] });
  if (v) importPlacesFlow(await pickFiles({ accept: ".json,.csv,.geojson,application/json,text/csv", multiple: true }));
}

export function savedListView(params, query, isCurrent) {
  app.view("saved", "half");
  const node = h("div", loadingBox());
  let fitted = false, shownN = 0;
  const render = async () => {
    const [places, lists] = await Promise.all([data.getPlaces(), data.getLists()]);
    if (!isCurrent()) return;
    const l = lists.find((x) => x.id === params.list);
    if (!l) { clear(node).append(header("List", { back: () => app.go("/saved") }), errorBox("This list doesn't exist any more.")); return; }
    const items = places.filter((p) => p.list === l.id && !p.kind);
    const me = Loc.last ? [Loc.last.lon, Loc.last.lat] : null;
    const listMenu = (e) => menu(e, [
      { label: "Rename list", icon: "edit", onclick: async () => { const n = await promptDialog("Rename list", { value: l.name }); if (n && n.trim()) data.saveList({ ...l, name: n.trim().slice(0, 60) }); } },
      { label: "Change icon and colour", icon: "star", onclick: () => styleList(l) },
      { label: "Share list as a link", icon: "share", onclick: () => shareListLink(l, items) },
      { label: "Share list as a file (GeoJSON)", icon: "file", onclick: () => shareListFile(l, items, lists) },
      { label: "Export this list…", icon: "download", onclick: (ev) => exportMenu(ev || e, l.id) },
      l.builtin ? null : { label: "Delete list", icon: "delete", danger: true, onclick: async () => {
        if (await confirmDialog("Delete list?", `“${l.name}” will be deleted. Its places move to Favourites.`, "Delete", true)) { await data.deleteList(l.id); app.go("/saved"); }
      } },
    ]);
    clear(node).append(
      header(l.name, { back: () => app.go("/saved"), sub: `${items.length} place${items.length === 1 ? "" : "s"}`, actions: [ibtn("more", "List options", listMenu)] }),
      items.length ? pagedList(items, (p) => h("div.item.clickable", { onclick: (e) => { if (!e.target.closest(".icon-btn")) openSaved(p); } },
        h("span.thumb", { style: { background: l.color } }, h("span.fm-white", ico(l.icon))),
        h("span.meta", h("span.title", p.name), h("span.sub", [p.address || formatLatLon(p.lat, p.lon), me ? distText(haversine(me, [p.lon, p.lat])) : null].filter(Boolean).join(" · ")),
          (p.labels || []).length ? h("span.fm-labelline.small", ico("label"), p.labels.join(", ")) : null),
        ibtn("more", "Place options", (e) => placeMenu(e, p, lists))), { shown: shownN, onMore: (n) => { shownN = n; } }) :
        h("div.empty", ico(l.icon), h("h3", "No places yet"), h("p", "Open a place and tap Save to add it to this list.")));
    if (items.length && !fitted) {
      fitted = true;
      app.fitBounds(clusterBounds(items), 16);
    }
  };
  const off = data.onData(() => render());
  app.onLeave(off);
  render();
  return node;
}

/* ------------------------------------------------ share a list (link / file) */
// The list rides in the link's #fragment, so no server ever sees it.
async function shareListLink(l, items) {
  if (!items.length) { toast("This list is empty"); return; }
  const code = await encodeList(l, items);
  const url = location.origin + location.pathname + "#/listshare?d=" + code;
  if (url.length > LINK_MAX) {
    if (await confirmDialog("List too long for a link", `“${l.name}” has ${items.length} places, which makes a link too long for most chat apps. Share it as a file instead?`, "Share file")) shareListFile(l, items, await data.getLists());
    return;
  }
  shareSheet({ title: `Share “${l.name}”`, text: `${l.name}: ${items.length} place${items.length === 1 ? "" : "s"} on FreeMaps`, url, kind: "list" });
}
async function shareListFile(l, items, lists) {
  if (!items.length) { toast("This list is empty"); return; }
  const name = (l.name || "places").replace(/[^\w\- ]+/g, "").trim() || "places";
  const blob = new Blob([JSON.stringify(data.placesToGeoJSON(items, lists), null, 1)], { type: "application/geo+json" });
  const file = new File([blob], name + ".geojson", { type: "application/geo+json" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: l.name }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  downloadBlob(blob, name + ".geojson");
  toast("Saved as a file. Send it to anyone; FreeMaps, OsmAnd, Organic Maps and QGIS can open it.");
}

// #/listshare?d=… : preview a shared list, then add it as a new list.
export function listShareView(params, query, isCurrent) {
  app.view("listshare", "half");
  const node = h("div", header("Shared list", { onClose: app.home }), loadingBox("Opening the list…"));
  decodeList(query.d).then(({ list, places }) => {
    if (!isCurrent()) return;
    for (const p of places) app.addViewMarker({ lon: p.lon, lat: p.lat, el: poiMarker(list.icon, { title: p.name, small: true, color: list.color || undefined }) });
    if (places.length) {
      const lons = places.map((p) => p.lon), lats = places.map((p) => p.lat);
      app.fitBounds([Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)], 16);
    }
    const add = async () => {
      const nl = await data.saveList({ name: list.name, icon: list.icon, color: list.color || undefined });
      for (const p of places) await data.savePlace({ ...p, icon: list.icon, list: nl.id });
      persistStorage();
      toast(`Added “${nl.name}” with ${places.length} place${places.length === 1 ? "" : "s"}`);
      app.go("/saved/" + nl.id);
    };
    clear(node).append(header(list.name, { onClose: app.home, sub: `Shared list · ${places.length} place${places.length === 1 ? "" : "s"}` }),
      h("p.muted.small", "Someone shared this list with you. Nothing is saved until you add it."),
      h("div.fm-actions", h("button.btn.primary", { type: "button", onclick: add, disabled: !places.length }, ico("add"), h("span", "Add to my lists"))),
      h("div.list", places.map((p) => h("button.item", { type: "button", onclick: () => app.openPlace({ id: p.osm ? "osm:" + p.osm : `pt:${p.lat.toFixed(6)},${p.lon.toFixed(6)}`, name: p.name, lat: p.lat, lon: p.lon, osm: p.osm, address: p.address, icon: list.icon, tags: {} }) },
        h("span.thumb", { style: list.color ? { background: list.color } : {} }, h("span.fm-white", ico(list.icon))),
        h("span.meta", h("span.title", p.name), h("span.sub", [p.address, p.note].filter(Boolean).join(" · ") || formatLatLon(p.lat, p.lon)))))));
  }).catch((e) => { if (isCurrent()) clear(node).append(header("Shared list", { onClose: app.home }), errorBox(e.message)); });
  return node;
}

function placeMenu(e, p, lists) {
  menu(e, [
    { label: "Directions", icon: "directions", onclick: () => setDirections({ to: p }) },
    { label: "Rename", icon: "edit", onclick: async () => { const n = await promptDialog("Rename place", { value: p.name }); if (n && n.trim()) data.savePlace({ ...p, name: n.trim() }); } },
    { label: "Edit note", icon: "edit", onclick: async () => { const n = await promptDialog("Note", { value: p.note || "" }); if (n != null) data.savePlace({ ...p, note: n.trim() }); } },
    { label: (p.labels || []).length ? "Labels: " + p.labels.join(", ") : "Add labels…", icon: "label", onclick: () => labelsDialog(p) },
    { label: "Remind me when I'm nearby…", icon: "bell", onclick: () => addReminder(p) },
    ...lists.filter((l) => l.id !== p.list).map((l) => ({ label: "Move to " + l.name, icon: l.icon, onclick: () => data.savePlace({ ...p, list: l.id }) })),
    { label: "Delete", icon: "delete", danger: true, onclick: async () => { await data.deletePlace(p.id); toast("Deleted", { action: "Undo", onAction: () => data.savePlace(p) }); } },
  ]);
}

async function styleList(l) {
  let icon = l.icon, color = l.color;
  const icons = h("div.fm-swatches", data.LIST_ICONS.map((ic) => h("button.icon-btn" + (ic === icon ? ".on" : ""), { type: "button", "aria-label": ic, onclick: (e) => {
    icon = ic; icons.querySelectorAll(".icon-btn").forEach((b) => b.classList.toggle("on", b === e.currentTarget)); } }, ico(ic))));
  const colors = h("div.fm-swatches", data.LIST_COLORS.map((c) => h("button.fm-swatch" + (c === color ? ".on" : ""), { type: "button", "aria-label": "Colour " + c, style: { background: c }, onclick: (e) => {
    color = c; colors.querySelectorAll(".fm-swatch").forEach((b) => b.classList.toggle("on", b === e.currentTarget)); } })));
  const v = await dialog({ title: "Icon and colour", body: h("div.stack", icons, colors), actions: [{ label: "Cancel", value: false }, { label: "Save", value: true, primary: true }] });
  if (v) data.saveList({ ...l, icon, color });
}

/* ------------------------------------------------ labels */
// Chips for the current labels (× removes), a text box (Enter or comma adds)
// and the labels already in use as one-tap suggestions.
export function labelsEditor(initial = [], known = []) {
  let cur = normLabels(initial);
  const chips = h("div.chips.wrap.fm-labeled", { role: "list", "aria-label": "Labels on this place" });
  const sugg = h("div.chips.wrap.fm-labelsugg", { "aria-label": "Labels you've used" });
  const inp = h("input.input.sm", { type: "text", placeholder: "Add a label, e.g. Brunch, Kid-friendly", "aria-label": "Add a label", maxlength: 40, enterkeyhint: "done" });
  const add = (v) => { const next = normLabels([...cur, ...String(v).split(",")]); if (next.length !== cur.length) { cur = next; render(); } inp.value = ""; };
  const render = () => {
    clear(chips).append(...cur.map((l) => h("span.chip.on", { role: "listitem" }, ico("label"), l,
      h("button.fm-chipx", { type: "button", "aria-label": "Remove label " + l, onclick: () => { cur = cur.filter((x) => x !== l); render(); } }, "×"))));
    if (!cur.length) chips.append(h("span.muted.small", "No labels yet"));
    const lower = new Set(cur.map((x) => x.toLowerCase()));
    clear(sugg).append(...known.filter((k) => !lower.has(k.toLowerCase())).slice(0, 12).map((k) => h("button.chip.sm", { type: "button", onclick: () => add(k) }, "+ " + k)));
  };
  inp.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === ",") && inp.value.trim()) { e.preventDefault(); add(inp.value); } });
  inp.addEventListener("change", () => { if (inp.value.trim()) add(inp.value); });
  render();
  return { el: h("div.stack.fm-labeleditor", chips, inp, sugg), get: () => normLabels([...cur, ...(inp.value.trim() ? [inp.value] : [])]) };
}
async function labelsDialog(p) {
  const all = await data.getPlaces();
  const ed = labelsEditor(p.labels || [], labelCounts(all).map((x) => x.label));
  const v = await dialog({ title: "Labels for " + p.name, body: h("div.stack", h("p.muted.small", "Labels work across lists: a place can be in one list and have many labels."), ed.el),
    actions: [{ label: "Cancel", value: false }, { label: "Save", value: true, primary: true }] });
  if (v) { await data.setLabels(p.id, ed.get()); toast("Labels saved"); }
}

/* ------------------------------------------------ #/places: all saved places */
export function placesView(params, query, isCurrent) {
  app.view("saved", "half");
  const F = { q: query.q || "", label: query.label || null, list: query.list || null, sort: app.store.get("placesSort", "new") };
  const search = h("input.input", { type: "search", placeholder: "Search names, addresses, notes, labels", "aria-label": "Search saved places", value: F.q, autocomplete: "off" });
  const filters = h("div.fm-placefilters");
  const listEl = h("div.fm-results", loadingBox());
  const subEl = h("span");
  const node = h("div.fm-allplaces", header("All saved places", { back: () => app.go("/saved"), sub: subEl, actions: [ibtn("download", "Export these places", (e) => exportMenu(e, null, lastShown))] }),
    h("div.fm-pad", search), filters, listEl);
  let all = [], lists = [], lastShown = [], marks = [];
  const clearMarks = () => { marks.forEach((m) => m.remove()); marks = []; };
  app.onLeave(clearMarks);
  const sync = () => { const q = new URLSearchParams(); if (F.q) q.set("q", F.q); if (F.label) q.set("label", F.label); if (F.list) q.set("list", F.list); app.setHash("/places" + (q.toString() ? "?" + q : "")); };
  const render = () => {
    if (!isCurrent()) return;
    const me = app.lastPos && app.lastPos();
    const near = me ? [me.lon, me.lat] : app.map.getCenter();
    const shown = filterSaved(all.filter((p) => !p.kind), { ...F, near, dist: haversine });
    lastShown = shown;
    const labs = labelCounts(all);
    const L = Object.fromEntries(lists.map((l) => [l.id, l]));
    subEl.textContent = `${shown.length} of ${all.filter((p) => !p.kind).length} place${all.length === 1 ? "" : "s"}`;
    const sortSel = h("select.input.sm", { "aria-label": "Sort", onchange: () => { F.sort = sortSel.value; app.store.set("placesSort", F.sort); render(); } },
      [["new", "Newest first"], ["name", "A to Z"], ["near", me ? "Nearest to me" : "Nearest to map centre"]].map(([v, t]) => h("option", { value: v, selected: F.sort === v }, t)));
    const listSel = h("select.input.sm", { "aria-label": "List", onchange: () => { F.list = listSel.value || null; sync(); render(); } },
      h("option", { value: "" }, "All lists"), lists.map((l) => h("option", { value: l.id, selected: F.list === l.id }, l.name)));
    clear(filters).append(
      h("div.row.wrap.fm-gap", listSel, sortSel),
      labs.length ? h("div.chips.wrap.fm-labelchips", { role: "group", "aria-label": "Filter by label" },
        labs.map((x) => h("button.chip.sm" + (F.label && F.label.toLowerCase() === x.label.toLowerCase() ? ".on" : ""), { type: "button", "aria-pressed": String(!!F.label && F.label.toLowerCase() === x.label.toLowerCase()),
          onclick: () => { F.label = F.label && F.label.toLowerCase() === x.label.toLowerCase() ? null : x.label; sync(); render(); } }, ico("label"), `${x.label} (${x.count})`))) : null);
    clearMarks();
    clear(listEl);
    if (!shown.length) { listEl.append(h("div.empty", ico("search"), h("h3", all.length ? "Nothing matches" : "No saved places yet"), h("p", all.length ? "Try another word, label or list." : "Open a place and tap Save, or import your places from Google Takeout, GPX or KML."))); return; }
    for (const p of shown.slice(0, 150)) {
      const l = L[p.list];
      marks.push(app.map.addMarker({ lon: p.lon, lat: p.lat, z: 2, el: poiMarker(l ? l.icon : "star", { title: p.name, small: true, color: l ? l.color : undefined, onclick: () => openSaved(p) }) }));
    }
    listEl.append(pagedList(shown, (p) => {
      const l = L[p.list];
      return h("div.item.clickable", { onclick: (e) => { if (!e.target.closest(".icon-btn")) openSaved(p); } },
        h("span.thumb", { style: { background: l ? l.color : "#6b7280" } }, h("span.fm-white", ico(l ? l.icon : "place"))),
        h("span.meta", h("span.title", p.name),
          h("span.sub", [l ? l.name : null, p.address || null, F.sort === "near" ? distText(haversine(near, [p.lon, p.lat])) : null].filter(Boolean).join(" · ")),
          (p.labels || []).length ? h("span.fm-labelline.small", ico("label"), p.labels.join(", ")) : null),
        ibtn("more", "Place options", (e) => placeMenu(e, p, lists)));
    }, { shown: F.shownN, onMore: (n) => { F.shownN = n; } }), shown.length > 150 ? h("p.muted.small.fm-hint", `The map shows the first 150 of ${shown.length}. Search or filter to narrow it down.`) : null);
  };
  search.addEventListener("input", debounce(() => { F.q = search.value.trim(); F.shownN = 0; sync(); render(); }, 150));
  const load = async () => {
    try { [all, lists] = await Promise.all([data.getPlaces(), data.getLists()]); render(); }
    catch (e) { if (isCurrent()) clear(listEl).append(errorBox("Couldn't read your saved places. " + (e.message || ""))); }
  };
  const off = data.onData((w) => { if (w === "places" || w === "lists") load(); });
  app.onLeave(off);
  load();
  return node;
}

/* ------------------------------------------------ import places (Takeout, CSV, GPX/KML waypoints, GeoJSON) */
const baseName = (f) => (f.name || "Imported").replace(/\.(gpx|kml|geojson|json|csv)$/i, "").trim() || "Imported";
// One file → { records, kind } (kind: takeout | csv | waypoints | geojson), or throws.
export async function parsePlaceFile(f) {
  if (f.size > 64 * 1024 * 1024) throw new Error("This file is larger than 64 MB.");
  const text = await f.text();
  const head = text.trimStart().slice(0, 600);
  if (/\.csv$/i.test(f.name) || (!/^[{[<]/.test(head) && /,/.test(head.split(/\r?\n/)[0] || ""))) {
    const records = parsePlacesCSV(text);
    if (!records.length) throw new Error("No places found in this CSV (it needs a Title/Name column, a Google Maps URL, or latitude and longitude).");
    return { records, kind: "csv" };
  }
  if (head.startsWith("<")) return { records: parseWaypointsXML(text), kind: "waypoints" };
  const j = JSON.parse(text);
  if (isTakeoutJSON(j)) return { records: parseTakeoutJSON(j).slice(0, 50000), kind: "takeout" };
  const feats = !j || typeof j !== "object" ? [] : j.type === "FeatureCollection" && Array.isArray(j.features) ? j.features.slice(0, 50000) : j.type === "Feature" ? [j] : [];
  const records = [];
  // Every field is checked: text fields must be strings (a { style: … } object
  // as a name would become attributes), positions finite and on Earth.
  for (const ft of feats) {
    const g = ft && ft.geometry, pr = (ft && ft.properties && typeof ft.properties === "object" && ft.properties) || {};
    if (!g || g.type !== "Point" || !Array.isArray(g.coordinates)) continue;
    const ll = latLon(g.coordinates[1], g.coordinates[0]);
    if (!ll) continue;
    const labels = Array.isArray(pr.labels) ? pr.labels : Array.isArray(pr.tags) ? pr.tags : [];
    records.push({ name: str(pr.name, 300) || str(pr.title, 300) || "Imported place", lat: ll.lat, lon: ll.lon, address: str(pr.address, 500), note: str(pr.note, 5000) || str(pr.description, 5000), list: str(pr.list, 60) || null,
      labels: normLabels(labels.map((x) => str(x, 40)).filter(Boolean)), created: Date.parse(pr.created) || null, osm: osmRef(pr.osm), type: str(pr.type, 120) });
  }
  return { records, kind: "geojson" };
}

export async function importPlacesFlow(files) {
  if (!files || !files.length) return;
  const parsed = [];
  for (const f of files) {
    try { const r = await parsePlaceFile(f); if (r.records.length) parsed.push({ f, ...r }); else toast(`No places found in ${f.name}`); }
    catch (e) { dialog({ title: "Couldn't import " + f.name, body: (e && e.message) || "This file isn't one FreeMaps can read." }); }
  }
  if (!parsed.length) return;
  const lists = await data.getLists();
  const existing = await data.getPlaces();
  const total = parsed.reduce((a, p) => a + p.records.length, 0);
  const needLookup = parsed.reduce((a, p) => a + p.records.filter((r) => r.needsLookup).length, 0);
  const takeout = parsed.some((p) => p.kind === "takeout" || p.kind === "csv");
  // A Takeout list CSV is one list: name it after the file ("Want to go").
  const oneFile = parsed.length === 1 ? baseName(parsed[0].f) : "Imported places";
  const target = h("select.input", { "aria-label": "Put the places in" },
    h("option", { value: "__file" }, parsed.length > 1 ? "A new list per file" : `New list “${oneFile}”`),
    lists.map((l) => h("option", { value: l.id }, l.name)));
  const labelIn = h("input.input", { type: "text", value: takeout ? "Google" : "", placeholder: "Optional label for all of them", "aria-label": "Label for all imported places", maxlength: 40 });
  const lookupCb = h("input", { type: "checkbox", checked: needLookup > 0 && needLookup <= 60 });
  const dupes = parsed.flatMap((p) => p.records).filter((r) => !r.needsLookup && existing.some((e) => Math.abs(e.lat - r.lat) < 1e-5 && Math.abs(e.lon - r.lon) < 1e-5)).length;
  const v = await dialog({ title: `Import ${total} place${total === 1 ? "" : "s"}`, body: h("div.stack",
    h("p.small", parsed.map((p) => `${p.f.name}: ${p.records.length}`).join(" · ")),
    dupes ? h("p.muted.small", `${dupes} look like places you've already saved and will be skipped.`) : null,
    h("label.field", h("span", "Put them in"), target),
    h("p.muted.small", "Folders inside KML files and list names in CSV/GeoJSON files are kept as lists."),
    h("label.field", h("span", "Label"), labelIn),
    needLookup ? h("label.fm-switchrow", h("span.grow", h("span", `Look up ${needLookup} place${needLookup === 1 ? "" : "s"} without coordinates by name`), h("span.muted.small.block", `Uses OpenStreetMap's Nominatim, about one per second${needLookup > 60 ? "; only the first 60" : ""}. The names are sent to Nominatim.`)), h("span.switch", lookupCb, h("i"))) : null),
    actions: [{ label: "Cancel", value: false }, { label: "Import", value: true, primary: true }] });
  if (!v) return;
  const extra = normLabels(labelIn.value ? [labelIn.value] : []);
  let added = 0, skipped = 0, lookups = [];
  for (const p of parsed) {
    let listId = target.value;
    if (listId === "__file") listId = (await data.saveList({ name: (parsed.length > 1 ? baseName(p.f) : oneFile).slice(0, 60), icon: p.kind === "takeout" ? "star" : "bookmark" })).id;
    const res = await data.importPlaces(p.records, { listId, extraLabels: extra });
    added += res.added; skipped += res.dupes;
    lookups = lookups.concat(res.lookup.map((r) => ({ ...r, _list: listId })));
  }
  persistStorage();
  toast(`Imported ${added} place${added === 1 ? "" : "s"}${skipped ? ` · ${skipped} already saved` : ""}`, { action: "View", onAction: () => app.go("/places") });
  if (lookups.length && lookupCb.checked) lookupNames(lookups.slice(0, 60), extra);
  else if (lookups.length) toast(`${lookups.length} place${lookups.length === 1 ? "" : "s"} without coordinates were skipped.`);
}
// Finds coordinates for imported names, one Nominatim request at a time (the queue in api.js waits 1.1 s between them).
async function lookupNames(list, extra) {
  let found = 0, done = 0;
  for (const r of list) {
    done++;
    toast(`Looking up places… ${done} of ${list.length}`, { id: "lookup", ms: 4000 });
    try {
      const res = await api.search([r.name, r.address].filter(Boolean).join(", "));
      const hit = res && res[0];
      if (hit) { const out = await data.importPlaces([{ ...r, needsLookup: false, lat: hit.lat, lon: hit.lon, address: r.address || hit.address, osm: hit.osm }], { listId: r._list, extraLabels: extra }); found += out.added; }
    } catch { /* keep going: one failed lookup shouldn't stop the rest */ }
  }
  toast(`Found ${found} of ${list.length} place${list.length === 1 ? "" : "s"} by name`, { id: "lookup", action: "View", onAction: () => app.go("/places") });
}
app.importPlacesFlow = importPlacesFlow;
app.parsePlaceFile = parsePlaceFile;
