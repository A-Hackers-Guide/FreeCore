// Time machine: historical satellite imagery from Esri World Imagery Wayback
// (every World Imagery release since February 2014). Keyless, CORS-enabled,
// the same terms and credit as the app's existing Satellite layer (Esri,
// Maxar, Earthstar Geographics). Many releases look the same in a given
// place, because each one only updates the areas that got new imagery.
import { h, clear, toast } from "../core/core.js";
import { app, ico, header, loadingBox, errorBox } from "./ui.js";

const CONFIG = "https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json";
const TILE = "https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/";
const CREDIT = 'Historical imagery: <a href="https://livingatlas.arcgis.com/wayback/" target="_blank" rel="noopener">Esri World Imagery Wayback</a> (Esri, Maxar, Earthstar Geographics)';
let releases = null;

export async function loadReleases() {
  if (releases) return releases;
  const r = await fetch(CONFIG);
  if (!r.ok) throw new Error("The imagery archive didn't answer (HTTP " + r.status + ").");
  const j = await r.json();
  releases = Object.entries(j).map(([id, v]) => {
    const m = /(\d{4}-\d{2}-\d{2})/.exec(v.itemTitle || "");
    return m ? { id: +id, date: m[1] } : null;
  }).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
  return releases;
}

const layerFor = (rel, opacity) => ({ id: "wayback:" + rel.id, url: TILE + rel.id + "/{z}/{y}/{x}", maxZoom: 19, opacity, overlay: true, under: true, credit: CREDIT });
const setWayback = (layer) => app.map.setExtraTiles([...(layer ? [layer] : []), ...app.map.extraTiles.filter((t) => !t.under)]);
const fmtDate = (d) => new Date(d + "T12:00:00").toLocaleDateString([], { year: "numeric", month: "long", day: "numeric" });

export function waybackView(params, query, isCurrent) {
  app.view("wayback", "peek");
  const node = h("div", header("Imagery time machine", { onClose: app.home }), loadingBox("Loading the imagery archive…"));
  app.onLeave(() => setWayback(null));
  loadReleases().then((list) => {
    if (!isCurrent()) return;
    let idx = query.r ? Math.max(0, list.findIndex((x) => x.id === +query.r)) : 0;
    let opacity = 1;
    const dateEl = h("b.fm-wbdate");
    const slider = h("input.fm-wbslider", { type: "range", min: 0, max: list.length - 1, step: 1, value: idx, "aria-label": "Imagery date",
      oninput: (e) => { idx = +e.target.value; apply(); } });
    const op = h("input", { type: "range", min: 0, max: 100, value: 100, "aria-label": "Imagery opacity (0 shows today's map)",
      oninput: (e) => { opacity = +e.target.value / 100; apply(); } });
    const apply = () => {
      const rel = list[idx];
      dateEl.textContent = fmtDate(rel.date);
      slider.setAttribute("aria-valuetext", fmtDate(rel.date));
      setWayback(layerFor(rel, opacity));
    };
    const step = (d) => { idx = Math.max(0, Math.min(list.length - 1, idx + d)); slider.value = idx; apply(); };
    clear(node).append(
      header("Imagery time machine", { onClose: app.home, sub: `${list.length} releases, ${list[0].date.slice(0, 4)} to ${list.at(-1).date.slice(0, 4)}` }),
      h("div.row.fm-gap", h("button.icon-btn", { type: "button", "aria-label": "Older", onclick: () => step(-1) }, ico("prev")), h("div.grow.fm-wbmid", dateEl, slider), h("button.icon-btn", { type: "button", "aria-label": "Newer", onclick: () => step(1) }, ico("next"))),
      h("label.row.fm-gap.small", h("span", "Today's map"), op, h("span", "Then")),
      h("div.chips", [["Oldest", 0], ["5 years ago", null], ["Latest", list.length - 1]].map(([l, i]) => h("button.chip", { type: "button", onclick: () => {
        if (i == null) { const t = new Date(); t.setFullYear(t.getFullYear() - 5); const iso = t.toISOString().slice(0, 10); i = Math.max(0, list.findIndex((x) => x.date >= iso)); }
        idx = i; slider.value = idx; apply();
      } }, l))),
      h("p.muted.small", "Each release only updates places that got new imagery, so neighbouring dates often look the same. Zoom in on a place that changed (new buildings, roads or a coastline) and slide back."));
    apply();
    if (app.map.zoom < 12) toast("Zoom in on a place to see how it changed");
  }).catch((e) => { if (isCurrent()) clear(node).append(header("Imagery time machine", { onClose: app.home }), errorBox(e.message)); });
  return node;
}
