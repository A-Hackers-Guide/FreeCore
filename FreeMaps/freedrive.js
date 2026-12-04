// Free drive: a speedometer screen without a route. Big current speed, the
// OSM speed limit of the road you're on, street name, heading, and a trip
// odometer (distance, moving time, average and top speed). Uses the same GPS
// as navigation; Overpass / Nominatim are asked rarely (policy-friendly).
import { h, clear, settings, keepAwake, toast, haptic } from "../core/core.js";
import * as api from "./api.js";
import { Loc } from "./location.js";
import { haversine, compassName } from "./geo.js";
import { app, ico, header, distText, durText } from "./ui.js";
import { Odometer } from "./odometer.js";
export { Odometer };

const speedIn = (ms, imperial) => (ms == null || !isFinite(ms) ? null : ms * (imperial ? 2.23694 : 3.6));

export function freeDriveView(params, query, isCurrent) {
  app.view("drive", "full");
  const imperial = () => settings.get("units") === "imperial";
  const odo = new Odometer();
  const speedEl = h("b.fm-fdspeed", "–"), unitEl = h("span.fm-fdunit");
  const limitEl = h("div.fm-limit.fm-fdlimit", { hidden: true, role: "img" });
  const roadEl = h("div.fm-fdroad", { "aria-live": "polite" }, "Waiting for GPS…");
  const headEl = h("div.fm-fdhead.muted");
  const stats = h("div.fm-stats.fm-fdstats");
  const node = h("div.fm-freedrive",
    header("Free drive", { onClose: () => app.home(), sub: "Speed and limits, no route" }),
    h("div.fm-fdmain", h("div.fm-fdgauge", { role: "status", "aria-label": "Current speed" }, speedEl, unitEl), limitEl),
    roadEl, headEl, stats,
    h("div.fm-actions",
      h("button.btn", { type: "button", onclick: () => { odo.reset(); render(); toast("Trip reset"); } }, ico("replay10"), h("span", "Reset trip")),
      h("button.btn", { type: "button", onclick: () => app.go("/directions") }, ico("directions"), h("span", "Pick a destination"))),
    h("p.muted.small.fm-hint", "Speed limits come from OpenStreetMap and can be missing or out of date. Road signs always win."));
  let lim = null, limAt = 0, limPos = null, limBusy = false, road = "", roadAt = 0, roadPos = null, roadBusy = false, overSaid = 0;
  const renderLimit = () => {
    limitEl.hidden = !lim || !isFinite(lim.kmh);
    if (limitEl.hidden) return;
    const imp = imperial();
    const v = lim.mph ? lim.mph : imp ? Math.round(lim.kmh / 1.609344 / 5) * 5 : Math.round(lim.kmh);
    limitEl.classList.toggle("us", imp);
    clear(limitEl).append(imp ? h("span", "SPEED LIMIT") : null, h("b", String(v)));
    limitEl.setAttribute("aria-label", `Speed limit ${v} ${imp ? "mph" : "km/h"}`);
  };
  const render = () => {
    if (!isCurrent()) return;
    const p = Loc.last, imp = imperial();
    unitEl.textContent = imp ? "mph" : "km/h";
    const sp = p ? speedIn(p.speed, imp) : null;
    speedEl.textContent = sp != null ? String(Math.round(sp)) : "–";
    const over = !!(p && lim && isFinite(lim.kmh) && p.speed * 3.6 > lim.kmh * 1.05 + 2);
    speedEl.parentElement.classList.toggle("over", over);
    if (over && Date.now() - overSaid > 60000) { overSaid = Date.now(); haptic("warn"); }
    headEl.textContent = p && p.heading != null && p.speed > 1 ? `Heading ${compassName(p.heading)} (${Math.round(p.heading)}°)` + (p.altitude != null ? ` · altitude ${Math.round(imp ? p.altitude * 3.28084 : p.altitude)} ${imp ? "ft" : "m"}` : "") : "";
    roadEl.textContent = !p ? "Waiting for GPS…" : road || (lim && lim.name) || "";
    const st = (label, v) => h("div.fm-stat", h("span", label), h("b", v));
    clear(stats).append(st("Trip", distText(odo.dist)), st("Moving", durText(odo.moving)),
      st("Average", odo.avg ? Math.round(speedIn(odo.avg, imp)) + (imp ? " mph" : " km/h") : "–"), st("Top", odo.top ? Math.round(speedIn(odo.top, imp)) + (imp ? " mph" : " km/h") : "–"));
  };
  const lookups = (p) => {
    const now = Date.now(), here = [p.lon, p.lat];
    // Speed limit: at most every 20 s, and only after moving 150 m.
    if (!limBusy && now - limAt > 20000 && (!limPos || haversine(limPos, here) > 150)) {
      limBusy = true; limAt = now; limPos = here;
      api.speedLimit(p.lat, p.lon).then((l) => { lim = l; renderLimit(); render(); }).catch(() => {}).finally(() => { limBusy = false; });
    }
    // Street name: Nominatim at most once a minute, after 300 m (usage policy: well under 1/s).
    if (!roadBusy && now - roadAt > 60000 && (!roadPos || haversine(roadPos, here) > 300)) {
      roadBusy = true; roadAt = now; roadPos = here;
      api.reverse(p.lat, p.lon, { zoom: 17 }).then((r) => { road = r ? (r.tags && r.tags.name) || r.name || "" : ""; render(); }).catch(() => {}).finally(() => { roadBusy = false; });
    }
  };
  const off = Loc.on("position", (p) => { if (!isCurrent()) return; odo.add(p); lookups(p); render(); });
  keepAwake(true, "drive");
  app.locate().then((p) => {
    if (!isCurrent()) return;
    odo.add(p); lookups(p); render();
    if (app.follow === "off") { app.follow = "follow"; app.updateLocateBtn && app.updateLocateBtn(); }
    app.map.easeTo({ center: [p.lon, p.lat], zoom: 16, duration: 600 });
  }).catch(() => { if (isCurrent()) roadEl.textContent = "Location is off: free drive needs GPS."; });
  app.onLeave(() => { off(); keepAwake(false, "drive"); });
  render();
  return node;
}
