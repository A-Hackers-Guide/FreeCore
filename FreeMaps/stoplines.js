// Lines serving a transit stop, from OpenStreetMap route relations
// (Overpass). Works offline from the 10-minute Overpass cache and in regions
// with no live departure feed. One small query per stop you open, on demand.
import { h, clear } from "../core/core.js";
import * as api from "./api.js";
import { app, ico, errorBox, loadingBox } from "./ui.js";
import { MODE_ICON, stopLinesQuery, linesFromOverpass, textOn } from "./transitlines.js";
export { stopLinesQuery, linesFromOverpass, textOn };

export async function stopLines(p, { signal } = {}) {
  return linesFromOverpass(await api.overpass(stopLinesQuery(p), { signal }));
}

// The "Lines at this stop" box on a stop's place sheet.
export function stopLinesBox(p) {
  const box = h("div.fm-stoplines", { "aria-live": "polite" });
  const load = () => {
    clear(box).append(h("div.fm-sec", "Lines at this stop"), loadingBox("Looking up lines…"));
    stopLines(p).then((lines) => {
      clear(box);
      if (!lines.length) return;
      box.append(h("div.fm-sec", "Lines at this stop"), h("div.list.fm-linelist", lines.slice(0, 40).map((l) => h("div.item",
        h("span.fm-line", { style: l.colour ? { background: l.colour, color: textOn(l.colour) } : null }, ico(MODE_ICON[l.mode] || "bus"), l.ref ? h("b", l.ref) : null),
        h("span.meta", h("span.title", l.ref && l.name && !l.name.includes(l.ref) ? l.name : l.name || `${l.mode} ${l.ref}`),
          h("span.sub", [l.dests.length ? "to " + l.dests.slice(0, 3).join(" / ") : null, l.network || l.operator].filter(Boolean).join(" · ")))))),
        h("p.muted.small.fm-credit", "Lines from OpenStreetMap route data; schedules may differ."));
    }).catch((e) => clear(box).append(h("div.fm-sec", "Lines at this stop"), errorBox(e.message, load)));
  };
  load();
  return box;
}
void app;
