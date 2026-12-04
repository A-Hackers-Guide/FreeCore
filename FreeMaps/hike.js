// Hiking planner (#/hike): tap the map to add waypoints, the route snaps to
// trails and paths (Valhalla pedestrian costing tuned for hiking), with
// distance, total ascent/descent, walking time (DIN 33466) and a difficulty
// grade, notes per waypoint, GPX export and "save as trip". Peaks,
// viewpoints, huts and water from OpenStreetMap (Overpass) on demand.
import { h, clear, toast, downloadBlob, fmt, promptDialog, persistStorage, menu, confirmDialog } from "../core/core.js";
import * as api from "./api.js";
import * as data from "./data.js";
import { toGPX, formatLatLon, pointAlong } from "./geo.js";
import { app, ico, ibtn, header, errorBox, loadingBox, distText, durText, eleText, lineChart, climb, poiMarker, isMobile } from "./ui.js";

const MAX_PTS = 20;
const POI_KINDS = {
  peak: { label: "Peaks", icon: "terrain", color: "#7a4d2b", q: 'node["natural"~"^(peak|volcano)$"]' },
  view: { label: "Viewpoints", icon: "visibility", color: "#7a4dff", q: 'node["tourism"="viewpoint"]' },
  hut: { label: "Huts & shelters", icon: "home", color: "#b3261e", q: 'nwr["tourism"~"^(alpine_hut|wilderness_hut)$"];nwr["amenity"="shelter"]' },
  water: { label: "Water", icon: "water", color: "#2f6fed", q: 'node["amenity"="drinking_water"];node["natural"="spring"]' },
};
const P = { pts: [], route: null, prof: null, ctl: null, poiMarkers: [] };

// DIN 33466 hiking time: 4 km/h flat, 300 m/h up, 500 m/h down; the smaller part counts half.
export function hikingTime(distM, up, down) {
  const hz = distM / 4000, vt = up / 300 + down / 500;
  return (Math.max(hz, vt) + Math.min(hz, vt) / 2) * 3600;
}
// Effort kilometres (distance + 1 km per 100 m of climb) → grade.
export function difficulty(distM, up, maxGrade = 0) {
  const ek = distM / 1000 + up / 100;
  let g = ek < 8 ? 0 : ek < 16 ? 1 : ek < 26 ? 2 : 3;
  if (maxGrade > 25 && g < 3) g++;
  return { grade: g, label: ["Easy", "Moderate", "Hard", "Very hard"][g], color: ["#1f9d6b", "#e8a317", "#f06a00", "#e0405e"][g], effortKm: ek };
}
function maxGradeOf(prof) {
  let mx = 0;
  for (let i = 1; i < prof.length; i++) {
    let j = i; while (j < prof.length - 1 && prof[j][0] - prof[i - 1][0] < 100) j++;
    const dx = prof[j][0] - prof[i - 1][0];
    if (dx > 40) mx = Math.max(mx, Math.abs(prof[j][1] - prof[i - 1][1]) / dx * 100);
  }
  return mx;
}
const persist = () => app.store.set("hikePlan", { pts: P.pts });

export function hikeView(params, query, isCurrent) {
  app.view("hike", "half");
  app.setSearchText("");
  const map = app.map;
  map.doubleClickZoom = false;
  if (!P.pts.length) { const s = app.store.get("hikePlan", null); if (s && Array.isArray(s.pts)) P.pts = s.pts.filter((p) => isFinite(p.lat) && isFinite(p.lon)); }
  if (app.hikeStart) {
    const old = P.pts; const [lon, lat] = app.hikeStart; app.hikeStart = null;
    P.pts = [{ lon, lat, name: "", note: "" }]; P.route = null; P.prof = null;
    if (old.length) toast("Started a new hike here", { action: "Undo", onAction: () => { P.pts = old; recalc(); } });
  }
  let markers = [], poisOn = app.store.get("hikePois", []), adding = true;
  const ptsEl = h("div.fm-hikepts");
  const result = h("div.fm-hikeres", { "aria-live": "polite" });
  const poiRow = h("div.chips.wrap.fm-hikepois", { role: "group", "aria-label": "Show on the map" });
  const addBtn = h("button.btn.sm", { type: "button", onclick: () => { adding = !adding; sync(false); } });
  const node = h("div.fm-hike", header("Plan a hike", { sub: "Tap the map to add waypoints", onClose: app.back, actions: [ibtn("more", "More", (e) => moreMenu(e))] }),
    h("div.fm-actions", addBtn,
      h("button.btn.sm", { type: "button", disabled: !P.pts.length, onclick: () => { P.pts.pop(); recalc(); } }, ico("undo"), "Undo"),
      h("button.btn.sm", { type: "button", onclick: () => { if (P.pts.length > 1) { P.pts.reverse(); recalc(); } } }, ico("swap"), "Reverse"),
      h("button.btn.sm", { type: "button", onclick: () => { if (P.pts.length > 1) { const f = P.pts[0]; P.pts.push({ lat: f.lat, lon: f.lon, name: "Back to start", note: "" }); recalc(); } } }, ico("history"), "Loop back")),
    poiRow, ptsEl, result);

  map.addLayer({
    id: "hike", z: 21,
    draw(ctx, m) {
      if (!P.route) {
        if (P.pts.length > 1) { const xy = m.projectLine(P.pts.map((p) => [p.lon, p.lat])); ctx.beginPath(); xy.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.strokeStyle = "rgba(122,77,43,.6)"; ctx.lineWidth = 2; ctx.setLineDash([5, 6]); ctx.stroke(); ctx.setLineDash([]); }
        return;
      }
      const xy = m.projectLine(P.route.coords);
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.beginPath(); xy.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.lineWidth = 8; ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.stroke();
      ctx.lineWidth = 4.5; ctx.strokeStyle = "#b3261e"; ctx.setLineDash([10, 5]); ctx.stroke(); ctx.setLineDash([]);
      if (P.hover != null) { const at = pointAlong(P.route.coords, P.route.cum, P.hover); const [x, y] = m.project(at.point[0], at.point[1]); ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = "#b3261e"; ctx.stroke(); }
    },
  });

  const renderMarkers = () => {
    markers.forEach((mk) => mk.remove());
    markers = P.pts.map((p, i) => {
      const el = h("div.fm-hikewp" + (i === 0 ? ".start" : i === P.pts.length - 1 ? ".end" : ""), { dataset: { interactive: "1" }, title: p.name || `Waypoint ${i + 1}`, role: "button", tabindex: "-1" }, String(i + 1));
      let drag = null;
      el.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); el.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, moved: false }; });
      el.addEventListener("pointermove", (e) => {
        if (!drag) return;
        if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
        drag.moved = true;
        const r = map.el.getBoundingClientRect(), [lon, lat] = map.unproject(e.clientX - r.left, e.clientY - r.top);
        p.lon = lon; p.lat = lat; mk.setLngLat(lon, lat);
      });
      el.addEventListener("pointerup", () => { if (!drag) return; const d = drag; drag = null; if (d.moved) recalc(); else ptsEl.querySelectorAll(".fm-hikept input")[i]?.focus(); });
      const mk = map.addMarker({ lon: p.lon, lat: p.lat, el, z: 6 });
      return mk;
    });
  };
  const renderPts = () => {
    clear(ptsEl);
    if (!P.pts.length) { ptsEl.append(h("p.muted.small.fm-hint", ico("info"), h("span", "Tap the start of your hike on the map, then each place you want to pass. The route follows paths and trails. Turn on Hiking trails in Map layers to see marked routes."))); return; }
    P.pts.forEach((p, i) => {
      const note = h("input.input.sm", { value: p.note || "", placeholder: i === 0 ? "Start — add a note" : i === P.pts.length - 1 ? "Finish — add a note" : "Add a note (water, view, lunch…)", "aria-label": `Note for waypoint ${i + 1}`,
        onchange: () => { p.note = note.value.trim(); persist(); } });
      ptsEl.append(h("div.fm-hikept", h("span.fm-hikeno", String(i + 1)), h("div.grow", h("div.small.ellipsis", p.name || formatLatLon(p.lat, p.lon, 4)), note),
        ibtn("arrowUp", "Move up", () => { if (i) { [P.pts[i - 1], P.pts[i]] = [P.pts[i], P.pts[i - 1]]; recalc(); } }, "sm"),
        ibtn("close", "Remove waypoint", () => { P.pts.splice(i, 1); recalc(); }, "sm")));
    });
  };
  const renderPoiRow = () => clear(poiRow).append(h("span.muted.small", "Show"), ...Object.entries(POI_KINDS).map(([k, K]) => h("button.chip.sm" + (poisOn.includes(k) ? ".on" : ""), {
    type: "button", "aria-pressed": String(poisOn.includes(k)), onclick: () => { poisOn = poisOn.includes(k) ? poisOn.filter((x) => x !== k) : poisOn.concat(k); app.store.set("hikePois", poisOn); renderPoiRow(); loadPois(); } }, ico(K.icon), K.label)));

  // Peaks / viewpoints / huts / water in the current view (Overpass, only when zoomed in).
  let poiCtl = null, poiKey = "";
  const loadPois = async () => {
    P.poiMarkers.forEach((m) => m.remove()); P.poiMarkers = [];
    if (!poisOn.length) return;
    if (map.zoom < 11) { toast("Zoom in a little to show peaks, huts and water", { ms: 2500 }); return; }
    const [w, s, e, n] = map.getBounds(), b = `${s.toFixed(4)},${w.toFixed(4)},${n.toFixed(4)},${e.toFixed(4)}`;
    const key = poisOn.join(",") + "|" + b;
    if (key === poiKey) return;
    poiKey = key;
    poiCtl && poiCtl.abort(); poiCtl = new AbortController();
    const q = `[out:json][timeout:25];(${poisOn.map((k) => POI_KINDS[k].q.split(";").map((x) => `${x}(${b});`).join("")).join("")});out center tags 250;`;
    try {
      const j = await api.overpass(q, { signal: poiCtl.signal });
      if (!isCurrent()) return;
      for (const el of j.elements || []) {
        const t = el.tags || {}, lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
        if (!isFinite(lat)) continue;
        const k = /peak|volcano/.test(t.natural || "") ? "peak" : t.tourism === "viewpoint" ? "view" : t.amenity === "drinking_water" || t.natural === "spring" ? "water" : "hut";
        const K = POI_KINDS[k];
        const name = t.name || (k === "peak" ? "Peak" : k === "view" ? "Viewpoint" : k === "water" ? (t.natural === "spring" ? "Spring" : "Drinking water") : "Hut");
        const title = name + (t.ele ? ` (${Math.round(+t.ele)} m)` : "");
        const osm = { node: "N", way: "W", relation: "R" }[el.type] + el.id;
        P.poiMarkers.push(map.addMarker({ lon, lat, el: poiMarker(K.icon, { title, color: K.color, small: true, onclick: () => poiMenu({ name: title, lat, lon, osm, t }) }), z: 2 }));
      }
    } catch (e2) { if (e2.name !== "AbortError" && isCurrent()) { poiKey = ""; toast(e2.message); } }
  };
  const poiMenu = (x) => {
    menu(document.activeElement && document.activeElement.closest(".fm-poi") || app.root, [
      { label: "Add as waypoint: " + x.name, icon: "add", onclick: () => addPoint(x.lon, x.lat, x.name) },
      { label: "Details", icon: "info", onclick: () => app.openPlace({ id: "osm:" + x.osm, name: x.name, lat: x.lat, lon: x.lon, osm: x.osm, tags: x.t, icon: "terrain", type: "", address: "" }) },
    ]);
  };
  const offMove = map.on("moveend", () => { if (poisOn.length && isCurrent()) loadPois(); });

  const addPoint = (lon, lat, name = "") => {
    if (P.pts.length >= MAX_PTS) { toast(`Up to ${MAX_PTS} waypoints`); return; }
    P.pts.push({ lon, lat, name, note: "" });
    recalc();
  };
  app.onMapClick = (e) => { if (!adding) return false; addPoint(e.lngLat[0], e.lngLat[1]); return true; };
  app.onMapEnter = (lon, lat) => { if (!adding) return false; addPoint(lon, lat); return true; };

  const recalc = () => { P.route = null; P.prof = null; persist(); sync(true); };
  const sync = async (route) => {
    addBtn.innerHTML = ""; addBtn.append(ico(adding ? "check" : "add"), h("span", adding ? "Adding points" : "Add points"));
    addBtn.classList.toggle("on", adding); app.root.classList.toggle("picking", adding);
    node.querySelectorAll(".fm-actions .btn")[1].disabled = !P.pts.length;
    renderMarkers(); renderPts(); map.redraw();
    if (!route) return;
    if (P.pts.length < 2) { clear(result); return; }
    P.ctl && P.ctl.abort(); const ctl = P.ctl = new AbortController();
    clear(result).append(loadingBox("Following the trails…"));
    try {
      const [r] = await api.route("hike", P.pts.map((p) => [p.lon, p.lat]), { alternatives: false, signal: ctl.signal });
      if (ctl.signal.aborted || !isCurrent()) return;
      P.route = r; map.redraw();
      renderResult();
      const prof = await api.elevationProfile(r.coords, { signal: ctl.signal }).catch(() => null);
      if (ctl.signal.aborted || !isCurrent()) return;
      P.prof = prof; renderResult();
    } catch (e) {
      if (e.name === "AbortError" || !isCurrent()) return;
      clear(result).append(errorBox(e.message, () => sync(true)));
    }
  };
  const renderResult = () => {
    const r = P.route;
    if (!r) return;
    const prof = P.prof && P.prof.length > 1 ? P.prof : null;
    const c = prof ? climb(prof.map((p) => p[1])) : { gain: 0, loss: 0 };
    const mg = prof ? maxGradeOf(prof) : 0;
    const t = prof ? hikingTime(r.distance, c.gain, c.loss) : r.duration;
    const d = difficulty(r.distance, c.gain, mg);
    const hi = prof ? Math.max(...prof.map((p) => p[1])) : null, lo = prof ? Math.min(...prof.map((p) => p[1])) : null;
    const chart = prof ? lineChart(prof, { label: "Elevation", yText: (v) => eleText(v), xText: (v) => distText(v) }) : null;
    if (chart) {
      const svgBox = chart.querySelector(".fm-elevsvg");
      const move = (ev) => { const rc = svgBox.getBoundingClientRect(); P.hover = Math.max(0, Math.min(1, (ev.clientX - rc.left) / rc.width)) * r.distance; map.redraw(); };
      svgBox.addEventListener("pointermove", move); svgBox.addEventListener("pointerdown", move);
      svgBox.addEventListener("pointerleave", () => { P.hover = null; map.redraw(); });
    }
    clear(result).append(
      r.fallback ? h("p.fm-note-warn.small", ico("info"), h("span", "The trail router is busy, so this backup route may follow roads more.")) : null,
      h("div.fm-stats",
        h("div.fm-stat", h("span", "Distance"), h("b", distText(r.distance))),
        h("div.fm-stat", h("span", "Ascent"), h("b", prof ? "↑ " + eleText(c.gain) : "…")),
        h("div.fm-stat", h("span", "Descent"), h("b", prof ? "↓ " + eleText(c.loss) : "…")),
        h("div.fm-stat", h("span", "Walking time"), h("b", durText(t))),
        h("div.fm-stat.fm-grade", { style: { "--grade": d.color } }, h("span", "Difficulty"), h("b", prof ? d.label : "…"))),
      prof ? h("p.muted.small.fm-hint", `${hi != null ? `Highest point ${eleText(hi)}, lowest ${eleText(lo)}. ` : ""}${mg > 1 ? `Steepest stretch about ${Math.round(mg)}%. ` : ""}Time without breaks (DIN 33466); difficulty from distance and climb.`) : loadingBox("Loading elevation…"),
      chart,
      h("div.fm-actions",
        h("button.btn.primary", { type: "button", onclick: saveTrip }, ico("bookmark"), h("span", "Save as trip")),
        h("button.btn", { type: "button", onclick: gpx }, ico("download"), h("span", "GPX")),
        h("button.btn", { type: "button", onclick: () => app.fitBounds(r.bbox, 16) }, ico("route"), h("span", "Show all")),
        h("button.btn", { type: "button", onclick: () => { const p = P.pts[0]; app.go(`/sky?lat=${p.lat.toFixed(5)}&lon=${p.lon.toFixed(5)}`); } }, ico("sun"), h("span", "Sun & daylight"))),
      h("p.muted.small.fm-credit", "Trail routing: Valhalla (FOSSGIS) on OpenStreetMap data. Check conditions locally; mountain paths can be dangerous."));
  };
  const trackObj = (name) => ({
    name, points: P.route.coords.map((c, i) => { const pr = P.prof; let ele = null; if (pr) { const d = P.route.cum[i]; const k = pr.findIndex((x) => x[0] >= d * (pr[pr.length - 1][0] / (P.route.distance || 1))); ele = pr[Math.max(0, k)][1]; } return [c[0], c[1], ele, null]; }),
    waypoints: P.pts.map((p, i) => ({ name: p.name || (i === 0 ? "Start" : i === P.pts.length - 1 ? "Finish" : `Waypoint ${i + 1}`), note: p.note || "", lat: p.lat, lon: p.lon })),
  });
  const gpx = () => { if (!P.route) return; const t = trackObj("FreeMaps hike"); downloadBlob(new Blob([toGPX(t)], { type: "application/gpx+xml" }), "FreeMaps hike.gpx"); };
  const saveTrip = async () => {
    if (!P.route) return;
    const name = await promptDialog("Save hike", { label: "Name", value: `Hike ${new Date().toLocaleDateString()}`, okLabel: "Save" });
    if (!name) return;
    const t = trackObj(name.trim());
    const c = P.prof ? climb(P.prof.map((p) => p[1])) : { gain: 0, loss: 0 };
    await data.saveTrack({ ...t, source: "planned", color: "#b3261e",
      stats: { distance: P.route.distance, duration: hikingTime(P.route.distance, c.gain, c.loss), avgSpeed: 0, maxSpeed: 0, gain: c.gain, loss: c.loss, hasEle: !!P.prof } });
    persistStorage();
    toast("Hike saved to Trips", { action: "View", onAction: () => app.go("/tracks") });
  };
  const moreMenu = (e) => menu(e, [
    { label: "Download GPX (with waypoint notes)", icon: "download", onclick: gpx },
    { label: "Save as trip", icon: "bookmark", onclick: saveTrip },
    { label: "Turn on hiking trails layer", icon: "hike", onclick: () => { const l = app.store.get("overlays", []); if (!l.includes("hiking")) app.store.set("overlays", l.concat("hiking")); toast("Hiking trails shown"); } },
    { label: "Start over", icon: "delete", onclick: async () => { if (!P.pts.length || await confirmDialog("Clear this hike?", "All waypoints and notes are removed.", "Clear", true)) { P.pts = []; recalc(); } } },
  ]);

  app.onLeave(() => {
    P.ctl && P.ctl.abort(); poiCtl && poiCtl.abort(); offMove();
    markers.forEach((m) => m.remove()); P.poiMarkers.forEach((m) => m.remove()); P.poiMarkers = [];
    map.removeLayer("hike"); map.doubleClickZoom = true; app.onMapEnter = null; P.hover = null;
    app.root.classList.remove("picking");
  });
  renderPoiRow();
  if (P.pts.length > 1 && P.route) { sync(false); renderResult(); } else sync(true);
  if (P.pts.length && !P.route) {
    const lons = P.pts.map((p) => p.lon), lats = P.pts.map((p) => p.lat);
    app.fitBounds([Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)], 15);
  } else if (!P.pts.length && map.zoom < 12) toast("Zoom in to where you want to hike, then tap your start point", { ms: 4000 });
  if (poisOn.length) loadPois();
  if (isMobile()) app.sheet.set("half");
  return node;
}
