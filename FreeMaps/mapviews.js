// Saved map views: remember the current centre, zoom, rotation, base map and
// overlays under a name ("Ski area, topo"), then jump back in one tap.
// Stored in localStorage (freemaps.views), on this device only.
import { h, clear, dialog, toast, promptDialog, confirmDialog } from "../core/core.js";
import { app, ico, ibtn } from "./ui.js";
import { MAX_VIEWS, makeView } from "./viewlogic.js";
export { MAX_VIEWS, makeView, viewHash } from "./viewlogic.js";

const views = () => app.store.get("views", []);

export async function saveCurrentView() {
  const l = views();
  if (l.length >= MAX_VIEWS) { toast(`Up to ${MAX_VIEWS} saved views. Delete one first.`); return; }
  const m = app.map;
  const name = await promptDialog("Name this map view", { value: "", placeholder: "e.g. Old town, satellite" });
  if (name == null) return;
  const v = makeView({ name, center: m.getCenter(), zoom: m.zoom, bearing: m.bearing, layer: app.store.get("layer", "osm"), overlays: app.store.get("overlays", []) });
  if (!v) return;
  app.store.set("views", [v, ...l]);
  toast(`Saved view “${v.name}”`, { action: "Views", onAction: viewsDialog });
}

export function openView(v) {
  if (v.layer) app.store.set("layer", v.layer);
  app.store.set("overlays", v.overlays || []);
  if (app.follow && app.follow !== "off" && app.follow !== "nav") { app.follow = "off"; app.updateLocateBtn && app.updateLocateBtn(); }
  app.map.easeTo({ center: [v.lon, v.lat], zoom: v.zoom, bearing: v.bearing || 0, duration: 700 });
}

export function viewsDialog() {
  const body = h("div.stack.fm-views");
  let close = null;
  const render = () => {
    const l = views();
    clear(body);
    body.append(h("button.btn.primary.sm", { type: "button", onclick: () => { close && close(); saveCurrentView(); } }, ico("add"), "Save the current view"));
    if (!l.length) { body.append(h("p.muted.small", "Nothing saved yet. Views keep the place, zoom, rotation, base map and overlays.")); return; }
    body.append(h("div.list", l.map((v) => h("div.item",
      h("button.fm-viewbtn", { type: "button", onclick: () => { close && close(); openView(v); } },
        h("span.thumb", ico("map")), h("span.meta", h("span.title", v.name), h("span.sub", `${v.layer} · zoom ${Math.round(v.zoom)}${v.overlays.length ? " · " + v.overlays.join(", ") : ""}`))),
      ibtn("edit", "Rename view", async () => { const n = await promptDialog("Rename view", { value: v.name }); if (n && n.trim()) { app.store.set("views", views().map((x) => x.id === v.id ? { ...x, name: n.trim().slice(0, 60) } : x)); render(); } }, "sm"),
      ibtn("delete", "Delete view", async () => { if (await confirmDialog("Delete view?", v.name, "Delete", true)) { app.store.set("views", views().filter((x) => x.id !== v.id)); render(); } }, "sm")))));
  };
  render();
  dialog({ title: "Saved map views", body, onOpen: (_, c) => { close = c; } });
}
