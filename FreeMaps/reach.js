// "How far can I get?" Isochrones from Valhalla (FOSSGIS, free): rings of
// the area reachable in N minutes by car, bike or on foot. #/reach?lat&lon&mode&t
import { h, clear, settings } from "../core/core.js";
import * as api from "./api.js";
import { formatLatLon, polygonArea } from "./geo.js";
import { app, ico, header, errorBox, loadingBox } from "./ui.js";
import { latLon, ownKey } from "./safe.js";

const SETS = { 15: [5, 10, 15], 30: [10, 20, 30], 60: [15, 30, 60] };
const COLORS = ["#e0405e", "#f0a020", "#1f9d6b"]; // far → near (drawn biggest first)
const MODES = ["car", "bike", "foot"];

export function reachView(params, query, isCurrent) {
  app.view("reach", "half");
  app.setSearchText("");
  const ll = latLon(query.lat, query.lon); // a link's coordinates: finite and on Earth
  let lat = ll ? ll.lat : NaN, lon = ll ? ll.lon : NaN;
  if (!ll) { [lon, lat] = app.map.getCenter(); }
  let mode = MODES.includes(query.mode) ? query.mode : query.mode === "hike" ? "foot" : "car";
  let set = ownKey(SETS, query.t) ? +query.t : 30;
  let rings = [], ctl = null, picking = false;
  const body = h("div");
  const modeRow = h("div.fm-modes", { role: "tablist", "aria-label": "Travel mode" });
  const timeRow = h("div.fm-modes", { role: "tablist", "aria-label": "Time" });
  const sub = h("span", formatLatLon(lat, lon, 4));
  const node = h("div.fm-reach", header("How far can I get?", { sub, onClose: app.back }), modeRow, timeRow,
    h("div.fm-actions", h("button.btn.sm", { type: "button", onclick: () => { picking = true; app.root.classList.add("picking"); if (matchMedia("(max-width: 760px)").matches) app.sheet.set("peek", { peek: 150 }); } }, ico("place"), "Choose another start")), body);
  const marker = app.addViewMarker({ lon, lat, el: h("div.fm-dot.start", { title: "Start" }) });

  app.map.addLayer({
    id: "reach", z: 12,
    draw(ctx, m) {
      rings.forEach((r, i) => {
        const col = COLORS[i] || COLORS[COLORS.length - 1];
        ctx.beginPath();
        for (const ring of r.rings) { const pts = m.projectLine(ring); pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
        ctx.fillStyle = col + "2e"; ctx.fill("evenodd");
        ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke();
      });
    },
  });
  app.onLeave(() => { app.map.removeLayer("reach"); ctl && ctl.abort(); app.root.classList.remove("picking"); });
  app.onMapClick = (e) => {
    if (!picking) return false;
    picking = false; app.root.classList.remove("picking"); app.sheet.set("half");
    [lon, lat] = e.lngLat; marker.setLngLat(lon, lat);
    run();
    return true;
  };

  const chips = () => {
    clear(modeRow).append(...MODES.map((id) => { const M = api.MODES[id]; return h("button.chip" + (id === mode ? ".on" : ""), { type: "button", role: "tab", "aria-selected": String(id === mode), onclick: () => { mode = id; chips(); run(); } }, ico(M.icon), M.label); }));
    clear(timeRow).append(...Object.keys(SETS).map((t) => h("button.chip" + (+t === set ? ".on" : ""), { type: "button", role: "tab", "aria-selected": String(+t === set), onclick: () => { set = +t; chips(); run(); } }, ico("timer"), `Up to ${t} min`)));
  };
  const run = async () => {
    app.setHash(`/reach?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&mode=${mode}&t=${set}`);
    sub.textContent = formatLatLon(lat, lon, 4);
    ctl && ctl.abort(); ctl = new AbortController();
    clear(body).append(loadingBox("Working out where you can get to…"));
    try {
      rings = await api.isochrone(mode, lon, lat, SETS[set], { signal: ctl.signal });
      if (!isCurrent()) return;
      app.map.redraw();
      const all = rings.flatMap((r) => r.rings.flat());
      if (all.length) {
        const lons = all.map((p) => p[0]), lats = all.map((p) => p[1]);
        app.fitBounds([Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)], 15);
      }
      clear(body).append(h("div.list", rings.slice().reverse().map((r, i) => h("div.item",
        h("span.thumb", { style: { background: COLORS[rings.length - 1 - i] } }, h("span.fm-white", ico("timer"))),
        h("span.meta", h("span.title", `Within ${r.minutes} minutes`), h("span.sub", `About ${areaText(r.rings.reduce((a, ring) => a + polygonArea(ring), 0))} reachable by ${api.MODES[mode].label.toLowerCase()}`))))),
      h("p.muted.small.fm-hint", "Typical travel times without traffic. Areas from Valhalla (FOSSGIS)."));
    } catch (e) {
      if (e.name === "AbortError" || !isCurrent()) return;
      rings = []; app.map.redraw();
      clear(body).append(errorBox(e.message, run));
    }
  };
  chips();
  run();
  return node;
}
const areaText = (m2) => settings.get("units") === "imperial" ? (m2 / 2589988).toFixed(m2 < 2.6e7 ? 1 : 0) + " sq mi"
  : m2 >= 1e6 ? (m2 / 1e6).toFixed(m2 < 1e7 ? 1 : 0) + " km²" : Math.round(m2 / 1e4) + " ha";
