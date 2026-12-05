// "List what's on the map": a plain list of the things drawn on the map in
// the current view (Wikipedia pins, graded trails, saved places, live
// events), for screen-reader, keyboard and switch users and anyone who
// finds the map hard to read. Loaded on demand.
import { h, dialog, closeTopDialog } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
import * as data from "./data.js";
import { haversine } from "./geo.js";
import { app, ico, distText } from "./ui.js";
import { wikiList, openWiki, wikiOn } from "./wikilayer.js";
import { trailList, showTrail, trailsOn } from "./trails.js";
import { eventsOn, eventsNear, KINDS } from "./events.js";

const MAX = 40;

export async function mapListDialog() {
  const b = app.map.getBounds(), c = app.map.getCenter();
  const inView = (lon, lat) => lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3];
  const row = (iconName, title, sub, onclick) => h("button.item", { type: "button", onclick: () => { closeTopDialog(); onclick(); } },
    h("span.thumb", ico(iconName)), h("span.meta", h("span.title", cleanIf(title)), sub ? h("span.sub", cleanIf(sub)) : null));
  const section = (title, rows, empty) => h("section.fm-maplist",
    h("h3.fm-sec", title, rows.length ? h("span.muted.small", ` (${rows.length > MAX ? MAX + " of " + rows.length : rows.length})`) : null),
    rows.length ? h("div.list", { role: "list" }, rows.slice(0, MAX).map((r) => h("div", { role: "listitem" }, r))) : h("p.muted.small", empty));
  const parts = [];

  const saved = (await data.getPlaces().catch(() => [])).filter((p) => isFinite(p.lat) && inView(p.lon, p.lat))
    .map((p) => ({ p, d: haversine(c, [p.lon, p.lat]) })).sort((x, y) => x.d - y.d);
  parts.push(section("Saved places", saved.map(({ p, d }) => row(p.icon || "star", p.name, [p.address, distText(d) + " from the center"].filter(Boolean).join(" · "),
    () => app.openPlace({ id: p.osm ? "osm:" + p.osm : `pt:${(+p.lat).toFixed(6)},${(+p.lon).toFixed(6)}`, name: p.name, lat: p.lat, lon: p.lon, osm: p.osm, address: p.address, icon: p.icon || "place", tags: {} }))), "No saved places in this view."));

  if (wikiOn()) parts.push(section("Wikipedia articles", wikiList(b, c).map((a) => row("article", a.title, [a.desc, distText(a.dist) + " from the center"].filter(Boolean).join(" · "), () => openWiki(a))),
    app.map.zoom < 12 ? "Zoom in to load articles." : "No articles here yet."));
  if (trailsOn()) parts.push(section("Graded trails", trailList(b).map((t) => row("hike", t.name, `${t.grade.code} ${t.grade.label} · ${distText(t.length)}`, () => showTrail(t.way))),
    app.map.zoom < 13 ? "Zoom in to load trail grades." : "No graded trails in this view."));
  if (eventsOn()) {
    const r = haversine([b[0], b[1]], [b[2], b[3]]) / 2;
    const ev = eventsNear(c[0], c[1], r).filter((e) => inView(e.lon, e.lat)).sort((x, y) => y.time - x.time);
    parts.push(section("Live events", ev.map((e) => row(KINDS[e.kind] ? KINDS[e.kind].icon : "warning", e.kind === "quake" ? (e.place || e.title) : e.title,
      KINDS[e.kind] ? KINDS[e.kind].label : "", () => app.go("/event/" + encodeURIComponent(e.id)))), "No live events in this view."));
  }
  parts.push(h("p.muted.small", "Other lists: Directions → Steps, search results, Places, Tracks, Bike share, Events and the Space station screen."));
  return dialog({ title: "On the map here", body: h("div.stack", parts), actions: [{ label: "Close", value: null }] });
}
