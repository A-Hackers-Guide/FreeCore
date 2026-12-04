// Saved places: Home, Work, custom lists, markers on the map, GeoJSON
// export/import.
import { h, clear, dialog, confirmDialog, promptDialog, menu, toast, downloadBlob, pickFiles, debounce, persistStorage } from "../core/core.js";
import * as data from "./data.js";
import * as api from "./api.js";
import { Loc } from "./location.js";
import { haversine, formatLatLon, toGPX, toKML } from "./geo.js";
import { app, ico, ibtn, header, errorBox, loadingBox, poiMarker, distText } from "./ui.js";
import { setDirections } from "./directions.js";
import { shareSheet } from "./share.js";
import { encodeList, decodeList, LINK_MAX } from "./listshare.js";

const placeId = (p) => p.osm ? "osm:" + p.osm : "saved:" + p.id;
function openSaved(p) {
  const id = placeId(p);
  app.placeCache.set(id, { ...p, id, savedId: p.id, tags: (app.placeCache.get(id) || {}).tags || p.tags || {} });
  app.openPlace(app.placeCache.get(id));
}

/* ------------------------------------------------ markers */
let savedMarkers = [];
export function initSavedMarkers() {
  const render = async () => {
    savedMarkers.forEach((m) => m.remove()); savedMarkers = [];
    if (!app.store.get("showSaved", true)) return;
    const [places, lists] = await Promise.all([data.getPlaces(), data.getLists()]);
    const L = Object.fromEntries(lists.map((l) => [l.id, l]));
    for (const p of places) {
      const l = L[p.list];
      const icon = p.kind === "home" ? "home" : p.kind === "work" ? "work" : l ? l.icon : "star";
      const color = p.kind ? "#2f6fed" : l ? l.color : "#e8a317";
      const el = poiMarker(icon, { title: p.kind ? (p.kind === "home" ? "Home" : "Work") + ": " + p.name : p.name, color, small: true, onclick: () => openSaved(p) });
      el.classList.add("fm-saved");
      savedMarkers.push(app.map.addMarker({ lon: p.lon, lat: p.lat, el, z: 1 }));
    }
  };
  data.onData((w) => { if (w === "places" || w === "lists") render(); });
  app.store.on("showSaved", render);
  render();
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
  const body = h("div.stack", h("label.field", h("span", "Name"), name), h("label.field", h("span", "List"), sel), note, kindBtns);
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
  await data.savePlace({ ...strip(place), ...(cur || {}), name: name.value.trim() || place.name, list, note: note.value.trim(), kind: null, id: cur ? cur.id : undefined, tags: place.tags || (cur && cur.tags) });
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
    const sw = h("input", { type: "checkbox", checked: app.store.get("showSaved", true), onchange: () => app.store.set("showSaved", sw.checked) });
    clear(node).append(
      header("Saved places", { onClose: app.home, sub: `${places.length} place${places.length === 1 ? "" : "s"}` }),
      await homeWorkRow(),
      h("div.fm-sec", "Lists"),
      h("div.list", lists.map((l) => h("button.item", { type: "button", onclick: () => app.go("/saved/" + l.id) },
        h("span.thumb", { style: { background: l.color } }, h("span.fm-white", ico(l.icon))),
        h("span.meta", h("span.title", l.name), h("span.sub", `${count(l.id)} place${count(l.id) === 1 ? "" : "s"}`))))),
      h("div.row.wrap.fm-gap",
        h("button.btn.ghost.sm", { type: "button", onclick: newList }, ico("add"), "New list"),
        h("button.btn.ghost.sm", { type: "button", onclick: (e) => exportMenu(e) }, ico("download"), "Export…"),
        h("button.btn.ghost.sm", { type: "button", onclick: importGeo }, ico("upload"), "Import…")),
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

function exportMenu(e, listId) {
  menu(e, [
    { label: "GeoJSON (keeps lists and notes)", icon: "download", onclick: () => exportAll(listId, "geojson") },
    { label: "GPX (GPS devices, OsmAnd…)", icon: "download", onclick: () => exportAll(listId, "gpx") },
    { label: "KML (Google Earth, My Maps)", icon: "download", onclick: () => exportAll(listId, "kml") },
  ]);
}
async function exportAll(listId, format = "geojson") {
  const [places, lists] = await Promise.all([data.getPlaces(), data.getLists()]);
  const chosen = listId ? places.filter((p) => p.list === listId) : places;
  if (!chosen.length) { toast("Nothing to export yet"); return; }
  const name = (listId ? (lists.find((l) => l.id === listId) || {}).name || "places" : "freemaps-saved-places").replace(/[^\w\- ]+/g, "").trim();
  if (format === "gpx") {
    const gpx = toGPX({ name, points: [], waypoints: chosen.map((p) => ({ name: p.name, lat: p.lat, lon: p.lon })) }).replace(/\s*<trk>[\s\S]*<\/trk>/, "");
    downloadBlob(new Blob([gpx], { type: "application/gpx+xml" }), name + ".gpx");
  } else if (format === "kml") {
    downloadBlob(new Blob([toKML({ name, places: chosen.map((p) => ({ name: p.name, lat: p.lat, lon: p.lon, description: [p.address, p.note].filter(Boolean).join("\n") })) })], { type: "application/vnd.google-earth.kml+xml" }), name + ".kml");
  } else downloadBlob(new Blob([JSON.stringify(data.placesToGeoJSON(chosen, lists), null, 1)], { type: "application/geo+json" }), name + ".geojson");
}
// GeoJSON / GPX / KML: points become saved places, lines become tracks.
async function importGeo() {
  const files = await pickFiles({ accept: ".geojson,.json,.gpx,.kml,application/geo+json,application/json,application/gpx+xml,application/vnd.google-earth.kml+xml", multiple: true });
  if (files.length && app.importFiles) app.importFiles(files);
}

export function savedListView(params, query, isCurrent) {
  app.view("saved", "half");
  const node = h("div", loadingBox());
  let fitted = false;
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
      items.length ? h("div.list", items.map((p) => h("div.item.clickable", { onclick: (e) => { if (!e.target.closest(".icon-btn")) openSaved(p); } },
        h("span.thumb", { style: { background: l.color } }, h("span.fm-white", ico(l.icon))),
        h("span.meta", h("span.title", p.name), h("span.sub", [p.address || formatLatLon(p.lat, p.lon), me ? distText(haversine(me, [p.lon, p.lat])) : null].filter(Boolean).join(" · "))),
        ibtn("more", "Place options", (e) => placeMenu(e, p, lists))))) :
        h("div.empty", ico(l.icon), h("h3", "No places yet"), h("p", "Open a place and tap Save to add it to this list.")));
    if (items.length && !fitted) {
      fitted = true;
      const lons = items.map((p) => p.lon), lats = items.map((p) => p.lat);
      app.fitBounds([Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)], 16);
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
