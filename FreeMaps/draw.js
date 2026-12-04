// Draw & annotate: your own markers (icon, colour, note), lines, polygons
// (with area and perimeter) and text labels, in layers you can show or hide.
// Kept on this device (IndexedDB), exported/imported as GeoJSON, and the
// current view can be saved as a PNG with a title, scale bar and credits.
import { h, clear, toast, dialog, confirmDialog, promptDialog, downloadBlob, pickFiles, fmt, settings, uid, menu } from "../core/core.js";
import * as data from "./data.js";
import { haversine, polygonArea, niceScale, formatLatLon, bboxOf } from "./geo.js";
import { cleanDrawDoc, cleanDrawFeature, text } from "./safe.js";
import { app, ico, ibtn, header, isMobile, lineChart, climb, eleText, distText } from "./ui.js";
import * as api from "./api.js";
import { profileLocal } from "./terrain.js";
import { iconPath, mi } from "./icons.js";

const COLORS = ["#e0405e", "#f06a00", "#e8a317", "#1f9d6b", "#00a3bf", "#2f6fed", "#7a4dff", "#111111"];
const ICONS = ["place", "star", "flag", "home", "camera", "restaurant", "cafe", "parking", "hike", "terrain", "water", "warning", "info", "heart", "car", "bike"];
const TYPES = { marker: { label: "Marker", icon: "place" }, line: { label: "Line", icon: "route" }, polygon: { label: "Area", icon: "polygon" }, text: { label: "Text", icon: "text" } };
// { layers: [{ id, name, visible }], features: [{ id, layer, type, coords, props: { name, note, color, icon, text, size } }] }
const DR = { doc: null, loaded: false, tool: null, draft: null, sel: null, handles: [] };
const defaultDoc = () => ({ layers: [{ id: "l1", name: "My drawings", visible: true }], features: [], active: "l1" });

async function load() {
  if (DR.loaded) return DR.doc;
  // Stored drawings may come from a restored backup: colours must be #hex
  // (they go into style attributes), positions on Earth, text plain strings.
  try { DR.doc = cleanDrawDoc(await data.getState("drawings")); } catch { DR.doc = defaultDoc(); }
  DR.loaded = true;
  app.map.redraw();
  return DR.doc;
}
let saveT = 0;
function save() { clearTimeout(saveT); saveT = setTimeout(() => data.setState("drawings", DR.doc).catch(() => toast("Couldn't save your drawing")), 250); app.map.redraw(); }
const layerOf = (f) => DR.doc.layers.find((l) => l.id === f.layer);
const isVisible = (f) => { const l = layerOf(f); return !l || l.visible; };

/* ------------------------------------------------ measurements */
const lineLen = (c) => { let d = 0; for (let i = 1; i < c.length; i++) d += haversine(c[i - 1], c[i]); return d; };
export function areaText(m2) {
  if (settings.get("units") === "imperial") {
    const acres = m2 / 4046.856;
    return acres >= 640 ? (m2 / 2589988).toFixed(2) + " sq mi" : acres >= 1 ? acres.toFixed(acres < 10 ? 2 : 1) + " acres" : Math.round(m2 * 10.7639).toLocaleString() + " sq ft";
  }
  return m2 >= 1e6 ? (m2 / 1e6).toFixed(m2 < 1e7 ? 2 : 1) + " km²" : m2 >= 1e4 ? (m2 / 1e4).toFixed(2) + " ha" : Math.round(m2).toLocaleString() + " m²";
}
const featInfo = (f) => f.type === "line" ? fmt.distance(lineLen(f.coords)) : f.type === "polygon" ? `${areaText(polygonArea(f.coords))} · perimeter ${fmt.distance(lineLen([...f.coords, f.coords[0]]))}`
  : f.type === "text" ? "Text label" : formatLatLon(f.coords[1], f.coords[0], 5);

/* ------------------------------------------------ rendering (canvas, so PNG export includes it) */
const pathCache = new Map();
const glyph = (name) => { if (!pathCache.has(name)) { try { pathCache.set(name, new Path2D(iconPath(name))); } catch { pathCache.set(name, null); } } return pathCache.get(name); };
const PIN = typeof Path2D !== "undefined" ? new Path2D("M12 1.5C7.3 1.5 3.5 5.3 3.5 10c0 6.1 7.4 12 7.7 12.3.5.4 1.1.4 1.6 0 .3-.3 7.7-6.2 7.7-12.3 0-4.7-3.8-8.5-8.5-8.5z") : null;
function drawMarker(ctx, x, y, color, iconName, selected) {
  ctx.save(); ctx.translate(x - 16, y - 39); ctx.scale(32 / 24, 39 / 24);
  ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
  ctx.fillStyle = color; ctx.fill(PIN); ctx.shadowColor = "transparent";
  ctx.lineWidth = selected ? 2 : 1.1; ctx.strokeStyle = selected ? "#111" : "#fff"; ctx.stroke(PIN);
  ctx.restore();
  const g = glyph(iconName || "place");
  if (g) { ctx.save(); ctx.translate(x - 8, y - 33); ctx.scale(16 / 24, 16 / 24); ctx.fillStyle = "#fff"; ctx.fill(g); ctx.restore(); }
}
function haloText(ctx, txt, x, y, size, color) {
  ctx.font = `700 ${size}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.lineJoin = "round"; ctx.lineWidth = Math.max(3, size / 4); ctx.strokeStyle = "rgba(255,255,255,.92)"; ctx.strokeText(txt, x, y);
  ctx.fillStyle = color; ctx.fillText(txt, x, y);
}
function drawFeature(ctx, m, f, selected) {
  const col = f.props.color || COLORS[0];
  if (f.type === "marker") { const [x, y] = m.project(f.coords[0], f.coords[1]); drawMarker(ctx, x, y, col, f.props.icon, selected); if (f.props.name && m.zoom >= 13) haloText(ctx, f.props.name, x, y + 12, 12, "#111"); return; }
  if (f.type === "text") { const [x, y] = m.project(f.coords[0], f.coords[1]); haloText(ctx, f.props.text || f.props.name || "Text", x, y, f.props.size || 16, col); if (selected) { ctx.strokeStyle = "#111"; ctx.setLineDash([3, 3]); ctx.lineWidth = 1; const w = ctx.measureText(f.props.text || "Text").width; ctx.strokeRect(x - w / 2 - 4, y - (f.props.size || 16) / 2 - 4, w + 8, (f.props.size || 16) + 8); ctx.setLineDash([]); } return; }
  const pts = m.projectLine(f.coords);
  if (pts.length < 2) return;
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (f.type === "polygon") { ctx.closePath(); ctx.fillStyle = col + "38"; ctx.fill(); }
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  ctx.lineWidth = selected ? 6 : 4.5; ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.stroke();
  ctx.lineWidth = selected ? 4 : 3; ctx.strokeStyle = col; ctx.stroke();
  if (f.props.name && m.zoom >= 12) {
    const c = f.type === "polygon" ? pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]) : pts[Math.floor(pts.length / 2)];
    haloText(ctx, f.props.name, c[0], c[1] - (f.type === "line" ? 12 : 0), 12, "#111");
  }
}
function drawAll(ctx, m) {
  if (!DR.doc) return;
  for (const f of DR.doc.features) if (isVisible(f)) drawFeature(ctx, m, f, DR.sel === f.id);
  const d = DR.draft;
  if (d && d.coords.length) {
    const pts = m.projectLine(d.coords);
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (d.type === "polygon" && pts.length > 2) { ctx.closePath(); ctx.fillStyle = d.color + "30"; ctx.fill(); }
    ctx.lineWidth = 3; ctx.strokeStyle = d.color; ctx.setLineDash([8, 6]); ctx.stroke(); ctx.setLineDash([]);
    for (const [x, y] of pts) { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = d.color; ctx.stroke(); }
  }
}
// Feature under a screen point (markers and text first, then lines, then areas).
function hit(pt) {
  if (!DR.doc) return null;
  const m = app.map, feats = DR.doc.features.filter(isVisible).slice().reverse();
  for (const f of feats) {
    if (f.type !== "marker" && f.type !== "text") continue;
    const [x, y] = m.project(f.coords[0], f.coords[1]);
    if (f.type === "marker" ? Math.hypot(x - pt[0], y - 22 - pt[1]) < 20 : Math.abs(x - pt[0]) < 50 && Math.abs(y - pt[1]) < 14) return f;
  }
  for (const f of feats) {
    if (f.type !== "line" && f.type !== "polygon") continue;
    const pts = m.projectLine(f.type === "polygon" ? [...f.coords, f.coords[0]] : f.coords);
    for (let k = 1; k < pts.length; k++) {
      const [ax, ay] = pts[k - 1], [bx, by] = pts[k], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, ((pt[0] - ax) * dx + (pt[1] - ay) * dy) / l2)) : 0;
      if (Math.hypot(ax + dx * t - pt[0], ay + dy * t - pt[1]) < 9) return f;
    }
  }
  for (const f of feats) {
    if (f.type !== "polygon") continue;
    const pts = m.projectLine(f.coords);
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) return f;
  }
  return null;
}

export async function initDraw() {
  app.map.addLayer({ id: "drawings", z: 25, draw: drawAll });
  // Outside the draw screen, tapping a drawn item shows what it is.
  app.mapHitTests.push((e) => {
    if (app.root.dataset.view === "draw" || !DR.doc) return false;
    const f = hit(e.point);
    if (!f) return false;
    app.go("/draw?f=" + encodeURIComponent(f.id));
    return true;
  });
  await load();
}

/* ------------------------------------------------ GeoJSON */
export function toGeoJSON(doc = DR.doc) {
  const ln = Object.fromEntries(doc.layers.map((l) => [l.id, l.name]));
  return { type: "FeatureCollection", name: "FreeMaps drawings", features: doc.features.map((f) => ({
    type: "Feature",
    properties: { name: f.props.name || undefined, description: f.props.note || undefined, layer: ln[f.layer], "marker-color": f.type === "marker" ? f.props.color : undefined,
      stroke: f.type !== "marker" ? f.props.color : undefined, fill: f.type === "polygon" ? f.props.color : undefined, icon: f.props.icon || undefined,
      text: f.type === "text" ? f.props.text : undefined, size: f.type === "text" ? f.props.size : undefined, freemaps: f.type },
    geometry: f.type === "polygon" ? { type: "Polygon", coordinates: [[...f.coords, f.coords[0]]] } : f.type === "line" ? { type: "LineString", coordinates: f.coords } : { type: "Point", coordinates: f.coords },
  })) };
}
export async function importDrawings(gj) {
  await load();
  if (!gj || typeof gj !== "object") return 0;
  const feats = gj.type === "FeatureCollection" && Array.isArray(gj.features) ? gj.features.slice(0, 20000) : gj.type === "Feature" ? [gj] : [];
  const byName = new Map(DR.doc.layers.map((l) => [l.name.toLowerCase(), l]));
  let n = 0;
  // Everything from the file is checked by cleanDrawFeature (colours #hex only, finite coordinates, plain text).
  const add = (type, coords, p) => {
    let layer = DR.doc.active;
    const ln = text(p.layer, 60);
    if (ln) { let l = byName.get(ln.toLowerCase()); if (!l && DR.doc.layers.length < 100) { l = { id: uid(), name: ln, visible: true }; DR.doc.layers.push(l); byName.set(l.name.toLowerCase(), l); } if (l) layer = l.id; }
    const f = cleanDrawFeature({ id: uid(), layer, type, coords, props: { name: p.name || p.title || "", note: p.description || p.note || "", color: p["marker-color"] || p.stroke || p.fill || COLORS[5],
      icon: typeof p.icon === "string" && ICONS.includes(p.icon) ? p.icon : "place", text: p.text || "", size: +p.size || 16 } }, new Set(DR.doc.layers.map((l) => l.id)), DR.doc.active);
    if (f) { DR.doc.features.push(f); n++; }
  };
  const ring = (r) => { if (!Array.isArray(r)) return []; r = r.filter(Array.isArray).map((c) => c.slice(0, 2)); if (r.length > 1 && r[0][0] === r.at(-1)[0] && r[0][1] === r.at(-1)[1]) r.pop(); return r; };
  const line = (l) => (Array.isArray(l) ? l.filter(Array.isArray).map((c) => c.slice(0, 2)) : []);
  for (const f of feats) {
    if (n >= 20000) break;
    const g = f && f.geometry, p = (f && f.properties && typeof f.properties === "object" && f.properties) || {};
    if (!g || typeof g !== "object" || !Array.isArray(g.coordinates)) continue;
    if (g.type === "Point") add(p.freemaps === "text" || p.text ? "text" : "marker", g.coordinates.slice(0, 2), p);
    else if (g.type === "LineString") add("line", line(g.coordinates), p);
    else if (g.type === "Polygon") add("polygon", ring(g.coordinates[0]), p);
    else if (g.type === "MultiPolygon") g.coordinates.slice(0, 1000).forEach((poly) => add("polygon", ring(Array.isArray(poly) ? poly[0] : null), p));
    else if (g.type === "MultiLineString") g.coordinates.slice(0, 1000).forEach((l) => add("line", line(l), p));
  }
  save();
  return n;
}

/* ------------------------------------------------ PNG export of the current view */
export async function exportPNG(defaultTitle = "") {
  const title = await promptDialog("Save the map as an image", { label: "Title (optional)", value: defaultTitle, placeholder: "e.g. Our walk on Sunday", okLabel: "Save PNG" });
  if (title == null) return;
  const m = app.map;
  m.redraw(true);
  const dpr = m.dpr, W = m.canvas.width, H = m.canvas.height;
  const top = title.trim() ? Math.round(44 * dpr) : 0, bottom = Math.round(30 * dpr);
  const c = document.createElement("canvas");
  c.width = W; c.height = H + top + bottom;
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(m.canvas, 0, top);
  g.scale(dpr, dpr);
  const cw = W / dpr, ch = H / dpr, t = top / dpr;
  if (top) { g.fillStyle = "#111"; g.font = "700 20px system-ui, sans-serif"; g.textBaseline = "middle"; g.textAlign = "left"; g.fillText(title.trim(), 14, t / 2, cw - 28); }
  // Scale bar, bottom-left over the map.
  const sc = niceScale(m.metersPerPixel(), 120, settings.get("units"));
  const sx = 14, sy = t + ch - 14;
  g.fillStyle = "rgba(255,255,255,.85)"; g.fillRect(sx - 6, sy - 22, sc.px + 12, 28);
  g.strokeStyle = "#111"; g.lineWidth = 2; g.beginPath(); g.moveTo(sx, sy - 6); g.lineTo(sx, sy); g.lineTo(sx + sc.px, sy); g.lineTo(sx + sc.px, sy - 6); g.stroke();
  g.fillStyle = "#111"; g.font = "600 11px system-ui, sans-serif"; g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillText(sc.label, sx + 2, sy - 9);
  // North arrow when rotated.
  if (Math.abs(m.bearing) > 0.5) { g.save(); g.translate(cw - 24, t + 24); g.rotate(-m.bearing * Math.PI / 180); g.fillStyle = "#e0405e"; g.beginPath(); g.moveTo(0, -12); g.lineTo(6, 4); g.lineTo(-6, 4); g.closePath(); g.fill(); g.restore(); }
  // Credits.
  const credit = m.attribEl.textContent.replace(/\s+/g, " ").trim();
  g.fillStyle = "#333"; g.font = "11px system-ui, sans-serif"; g.textBaseline = "middle"; g.textAlign = "left";
  g.fillText(credit + " · FreeMaps", 10, t + ch + bottom / dpr / 2, cw - 20);
  try {
    const blob = await new Promise((res, rej) => { try { c.toBlob((b) => (b ? res(b) : rej(new Error("empty"))), "image/png"); } catch (e) { rej(e); } });
    downloadBlob(blob, (title.trim() || "FreeMaps map").replace(/[^\w\- ]+/g, "").trim().slice(0, 60) + ".png");
    toast("Map image saved");
  } catch {
    toast("This map style can't be saved as an image (its tiles don't allow it). Switch to Standard, Topographic or Satellite and try again.", { ms: 7000 });
  }
}

/* ------------------------------------------------ the draw view: #/draw */
export function drawView(params, query, isCurrent) {
  app.view("draw", "half");
  app.setSearchText("");
  const map = app.map;
  map.doubleClickZoom = false;
  app.root.classList.add("drawing");
  const toolbar = h("div.fm-drawtools", { role: "toolbar", "aria-label": "Drawing tools" });
  const status = h("div.fm-drawstatus", { "aria-live": "polite" });
  const listEl = h("div.fm-drawlist");
  const node = h("div.fm-draw", header("Draw & annotate", { sub: "Saved on this device", onClose: app.back, actions: [ibtn("more", "More", (e) => moreMenu(e))] }), toolbar, status, listEl);
  let color = app.store.get("drawColor", COLORS[0]);

  const setTool = (t) => {
    finishDraft(false);
    DR.tool = DR.tool === t ? null : t;
    DR.sel = null; clearHandles();
    if (DR.tool === "line" || DR.tool === "polygon") DR.draft = { type: DR.tool, coords: [], color };
    app.root.classList.toggle("picking", !!DR.tool);
    render();
    map.redraw();
  };
  const finishDraft = (keep = true) => {
    const d = DR.draft;
    DR.draft = null;
    if (!keep || !d) return;
    const min = d.type === "polygon" ? 3 : 2;
    if (d.coords.length < min) { if (d.coords.length) toast(d.type === "polygon" ? "An area needs at least 3 points" : "A line needs at least 2 points"); return; }
    const f = { id: uid(), layer: DR.doc.active, type: d.type, coords: d.coords, props: { name: "", note: "", color: d.color } };
    DR.doc.features.push(f); save();
    DR.tool = null; app.root.classList.remove("picking");
    select(f.id);
  };
  const select = (id) => {
    DR.sel = id; clearHandles();
    const f = DR.doc.features.find((x) => x.id === id);
    if (f && (f.type === "line" || f.type === "polygon")) placeHandles(f);
    render(); map.redraw();
  };
  const clearHandles = () => { DR.handles.forEach((hd) => hd.remove()); DR.handles = []; };
  // Drag a vertex to move it; tap it to remove (keeps at least 2 / 3 points).
  const placeHandles = (f) => {
    clearHandles();
    DR.handles = f.coords.map((p, i) => {
      const el = h("div.fm-vertex", { dataset: { interactive: "1" }, title: "Drag to move, tap to remove" });
      let drag = null;
      el.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); el.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, moved: false }; });
      el.addEventListener("pointermove", (e) => {
        if (!drag) return;
        if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
        drag.moved = true;
        const r = map.el.getBoundingClientRect(), ll = map.unproject(e.clientX - r.left, e.clientY - r.top);
        f.coords[i] = ll; mk.setLngLat(ll[0], ll[1]); map.redraw();
      });
      el.addEventListener("pointerup", () => {
        if (!drag) return;
        const d = drag; drag = null;
        if (!d.moved && f.coords.length > (f.type === "polygon" ? 3 : 2)) f.coords.splice(i, 1);
        save(); placeHandles(f); render();
      });
      const mk = map.addMarker({ lon: p[0], lat: p[1], el, z: 6 });
      return mk;
    });
  };
  app.onMapClick = (e) => {
    const [lon, lat] = e.lngLat;
    if (DR.tool === "marker" || DR.tool === "text") {
      const f = { id: uid(), layer: DR.doc.active, type: DR.tool, coords: [lon, lat], props: { name: "", note: "", color, icon: "place", text: "", size: 16 } };
      DR.doc.features.push(f); save();
      DR.tool = null; app.root.classList.remove("picking");
      select(f.id);
      editFeature(f, true);
      return true;
    }
    if (DR.draft) { DR.draft.coords.push([lon, lat]); render(); map.redraw(); return true; }
    const f = hit(e.point);
    select(f ? f.id : null);
    return true;
  };
  // TV / keyboard: Enter on the focused map adds a point at the crosshair.
  app.onMapEnter = (lon, lat) => { if (!DR.tool) return false; app.onMapClick({ lngLat: [lon, lat], point: map.project(lon, lat) }); return true; };

  const editFeature = async (f, fresh = false) => {
    const name = h("input.input", { value: f.type === "text" ? f.props.text || "" : f.props.name || "", placeholder: f.type === "text" ? "Label text" : "Name", "aria-label": f.type === "text" ? "Text" : "Name" });
    const note = h("textarea.input", { rows: 3, placeholder: "Note (optional)", "aria-label": "Note" }, f.props.note || "");
    let col = f.props.color || color, icn = f.props.icon || "place", size = f.props.size || 16;
    const swatches = h("div.fm-swatches", { role: "radiogroup", "aria-label": "Colour" });
    const drawSw = () => clear(swatches).append(...COLORS.map((c) => h("button.fm-swatch" + (c === col ? ".on" : ""), { type: "button", role: "radio", "aria-checked": String(c === col), "aria-label": "Colour " + c, style: { background: c }, onclick: () => { col = c; drawSw(); } })));
    drawSw();
    const icons = h("div.fm-iconpick", { role: "radiogroup", "aria-label": "Icon" });
    const drawIc = () => clear(icons).append(...ICONS.map((n) => h("button.icon-btn.sm" + (n === icn ? ".on" : ""), { type: "button", role: "radio", "aria-checked": String(n === icn), "aria-label": n, html: mi(n), onclick: () => { icn = n; drawIc(); } })));
    drawIc();
    const sizeSel = h("select.input", { "aria-label": "Text size", onchange: () => { size = +sizeSel.value; } }, [12, 16, 22, 30].map((s) => h("option", { value: s, selected: s === size }, { 12: "Small", 16: "Normal", 22: "Large", 30: "Huge" }[s])));
    const layerSel = h("select.input", { "aria-label": "Layer" }, DR.doc.layers.map((l) => h("option", { value: l.id, selected: l.id === f.layer }, l.name)));
    const body = h("div.stack", name, f.type !== "text" ? note : null, h("div.fm-sec", "Colour"), swatches,
      f.type === "marker" ? [h("div.fm-sec", "Icon"), icons] : null, f.type === "text" ? h("label.field", h("span", "Size"), sizeSel) : null,
      DR.doc.layers.length > 1 ? h("label.field", h("span", "Layer"), layerSel) : null,
      h("p.muted.small", featInfo(f)));
    const v = await dialog({ title: fresh ? `New ${TYPES[f.type].label.toLowerCase()}` : `Edit ${TYPES[f.type].label.toLowerCase()}`, body,
      actions: [{ label: "Delete", value: "del", danger: true }, { label: "Done", value: "ok", primary: true }], onOpen: () => setTimeout(() => name.focus(), 50) });
    if (v === "del") { removeFeature(f); return; }
    if (f.type === "text") f.props.text = name.value.trim() || "Text"; else f.props.name = name.value.trim();
    f.props.note = note.value.trim(); f.props.color = col; f.props.icon = icn; f.props.size = size; f.layer = layerSel.value || f.layer;
    color = col; app.store.set("drawColor", col);
    save(); render();
  };
  const removeFeature = (f) => {
    const i = DR.doc.features.indexOf(f);
    if (i < 0) return;
    DR.doc.features.splice(i, 1); if (DR.sel === f.id) { DR.sel = null; clearHandles(); }
    save(); render();
    toast("Deleted", { action: "Undo", onAction: () => { DR.doc.features.splice(i, 0, f); save(); render(); } });
  };
  const addLayer = async () => {
    const n = await promptDialog("New layer", { label: "Layer name", placeholder: "e.g. Camping trip", okLabel: "Create" });
    if (!n) return;
    const l = { id: uid(), name: n.trim().slice(0, 60), visible: true };
    DR.doc.layers.push(l); DR.doc.active = l.id; save(); render();
  };
  const layerMenu = (e, l) => menu(e, [
    { label: "Draw into this layer", icon: "edit", onclick: () => { DR.doc.active = l.id; save(); render(); } },
    { label: "Rename", icon: "edit", onclick: async () => { const n = await promptDialog("Rename layer", { value: l.name }); if (n) { l.name = n.trim().slice(0, 60); save(); render(); } } },
    { label: "Zoom to layer", icon: "myLocation", onclick: () => fitFeatures(DR.doc.features.filter((f) => f.layer === l.id)) },
    DR.doc.layers.length > 1 ? { label: "Delete layer and its drawings", icon: "delete", onclick: async () => {
      if (!(await confirmDialog(`Delete “${l.name}”?`, "Its drawings are deleted too.", "Delete", true))) return;
      DR.doc.features = DR.doc.features.filter((f) => f.layer !== l.id); DR.doc.layers = DR.doc.layers.filter((x) => x !== l);
      if (DR.doc.active === l.id) DR.doc.active = DR.doc.layers[0].id; save(); render();
    } } : null,
  ]);
  const fitFeatures = (fs) => {
    const pts = fs.flatMap((f) => (f.type === "marker" || f.type === "text" ? [f.coords] : f.coords));
    if (!pts.length) return;
    app.fitBounds(bboxOf(pts), 17);
  };
  const moreMenu = (e) => menu(e, [
    { label: "Save view as PNG image…", icon: "image", onclick: () => exportPNG() },
    { label: "Export drawings as GeoJSON", icon: "download", onclick: () => { if (!DR.doc.features.length) return toast("Nothing drawn yet"); downloadBlob(new Blob([JSON.stringify(toGeoJSON(), null, 1)], { type: "application/geo+json" }), "FreeMaps drawings.geojson"); } },
    { label: "Import GeoJSON…", icon: "upload", onclick: async () => {
      const files = await pickFiles({ accept: ".geojson,.json,application/geo+json,application/json" });
      let n = 0;
      for (const f of files || []) {
        if (f.size > 64 * 1024 * 1024) { toast(`${f.name} is too large to import`); continue; }
        try { n += await importDrawings(JSON.parse(await f.text())); } catch { toast(`Couldn't read ${f.name}`); }
      }
      if (n) { toast(`Imported ${n} item${n === 1 ? "" : "s"}`); render(); fitFeatures(DR.doc.features.slice(-n)); }
    } },
    { label: "New layer…", icon: "layers", onclick: addLayer },
    DR.doc.features.length ? { label: "Delete everything…", icon: "delete", onclick: async () => {
      if (!(await confirmDialog("Delete all drawings?", "Every marker, line, area and label in every layer is removed from this device.", "Delete all", true))) return;
      DR.doc = defaultDoc(); DR.sel = null; clearHandles(); save(); render();
    } } : null,
  ]);

  const render = () => {
    if (!isCurrent() || !DR.doc) return;
    clear(toolbar).append(...Object.entries(TYPES).map(([t, T]) => h("button.fm-drawtool" + (DR.tool === t ? ".on" : ""), { type: "button", "aria-pressed": String(DR.tool === t), onclick: () => setTool(t) }, ico(T.icon), h("span", T.label))),
      h("button.fm-drawtool", { type: "button", onclick: () => exportPNG(), title: "Save the current view as an image" }, ico("image"), h("span", "PNG")));
    const d = DR.draft;
    clear(status);
    if (DR.tool === "marker" || DR.tool === "text") status.append(h("p.fm-hint", ico("info"), h("span", `Tap the map to place the ${DR.tool === "text" ? "label" : "marker"}.`)));
    else if (d) {
      const info = d.coords.length < 2 ? "Tap the map to add points." : d.type === "polygon" && d.coords.length > 2 ? `${areaText(polygonArea(d.coords))} · perimeter ${fmt.distance(lineLen([...d.coords, d.coords[0]]))}` : fmt.distance(lineLen(d.coords));
      status.append(h("div.fm-drawdraft", h("span.grow", h("b", d.type === "polygon" ? "Drawing an area" : "Drawing a line"), h("span.muted.small.block", `${d.coords.length} point${d.coords.length === 1 ? "" : "s"} · ${info}`)),
        h("button.btn.sm", { type: "button", disabled: !d.coords.length, onclick: () => { d.coords.pop(); render(); map.redraw(); } }, ico("undo"), "Undo"),
        h("button.btn.sm", { type: "button", onclick: () => { setTool(DR.tool); } }, "Cancel"),
        h("button.btn.sm.primary", { type: "button", onclick: () => { finishDraft(true); } }, ico("check"), "Finish")));
    }
    const sel = DR.doc.features.find((f) => f.id === DR.sel);
    if (sel && !d) status.append(h("div.fm-drawsel", h("span.thumb", { style: { background: sel.props.color } }, h("span.fm-white", ico(sel.type === "marker" ? sel.props.icon || "place" : TYPES[sel.type].icon))),
      h("span.grow", h("b", sel.type === "text" ? sel.props.text || "Text" : sel.props.name || TYPES[sel.type].label), h("span.muted.small.block", featInfo(sel))),
      sel.type === "line" && sel.coords.length > 1 ? ibtn("terrain", "Elevation profile", () => elevationDialog(sel.coords, sel.props.name || "Elevation profile"), "sm") : null,
      ibtn("edit", "Edit", () => editFeature(sel), "sm"), ibtn("delete", "Delete", () => removeFeature(sel), "sm"), ibtn("close", "Deselect", () => select(null), "sm")));
    if (sel && sel.props.note && !d) status.append(h("p.fm-note", sel.props.note));
    clear(listEl);
    for (const l of DR.doc.layers) {
      const feats = DR.doc.features.filter((f) => f.layer === l.id);
      const vis = h("input", { type: "checkbox", checked: l.visible, "aria-label": `Show ${l.name}`, onchange: () => { l.visible = vis.checked; save(); } });
      listEl.append(h("div.fm-drawlayer" + (DR.doc.active === l.id ? ".active" : ""),
        h("label.switch.sm", vis, h("i")), h("button.grow.fm-drawlname", { type: "button", onclick: () => { DR.doc.active = l.id; save(); render(); } }, h("b", l.name), h("span.muted.small", ` ${feats.length} · ${DR.doc.active === l.id ? "drawing here" : "tap to draw here"}`)),
        ibtn("more", "Layer options", (e) => layerMenu(e, l), "sm")));
      if (feats.length) listEl.append(h("div.list", feats.map((f) => h("button.item" + (f.id === DR.sel ? ".on" : ""), { type: "button", onclick: () => { select(f.id); fitFeatures([f]); } },
        h("span.thumb", { style: { background: f.props.color } }, h("span.fm-white", ico(f.type === "marker" ? f.props.icon || "place" : TYPES[f.type].icon))),
        h("span.meta", h("span.title", f.type === "text" ? f.props.text || "Text" : f.props.name || TYPES[f.type].label), h("span.sub", featInfo(f)))))));
    }
    listEl.append(h("div.row.wrap.fm-gap", h("button.btn.ghost.sm", { type: "button", onclick: addLayer }, ico("add"), "New layer"),
      h("button.btn.ghost.sm", { type: "button", onclick: (e) => moreMenu(e) }, ico("download"), "Export / import")));
    if (!DR.doc.features.length) listEl.append(h("p.muted.small.fm-hint", "Pick a tool above, then tap the map. Everything you draw stays on this device and can be exported as GeoJSON."));
  };
  app.onLeave(() => { finishDraft(false); DR.tool = null; DR.sel = null; clearHandles(); app.onMapEnter = null; map.doubleClickZoom = true; app.root.classList.remove("drawing", "picking"); map.redraw(); });
  load().then(() => {
    if (!isCurrent()) return;
    render();
    if (query.f) { const f = DR.doc.features.find((x) => x.id === query.f); if (f) { select(f.id); if (isMobile()) app.sheet.set("half"); } }
  }).catch((e) => { if (isCurrent()) toast("Couldn't open your drawings: " + (e.message || e)); });
  return node;
}
// Elevation profile for any drawn or measured line: online elevation services
// first, then the open AWS terrain tiles (also used offline once cached).
export async function elevationDialog(coords, title = "Elevation profile") {
  const body = h("div.stack", h("div.fm-loading", h("span.spinner"), h("span.muted", "Loading elevation…")));
  dialog({ title, body, wide: true });
  let prof = null, err = null;
  try { prof = await api.elevationProfile(coords); } catch (e) { err = e; }
  if (!prof || prof.length < 2) { try { prof = await profileLocal(coords); } catch {} }
  clear(body);
  if (!prof || prof.length < 2) { body.append(h("p.muted", err ? err.message : "No elevation data for this line.")); return; }
  const c = climb(prof.map((p) => p[1]));
  const hi = Math.max(...prof.map((p) => p[1])), lo = Math.min(...prof.map((p) => p[1]));
  let steep = 0;
  for (let i = 1; i < prof.length; i++) { const dx = prof[i][0] - prof[i - 1][0]; if (dx > 20) steep = Math.max(steep, Math.abs(prof[i][1] - prof[i - 1][1]) / dx); }
  body.append(h("div.fm-stats",
    h("div.fm-stat", h("span", "Length"), h("b", distText(prof.at(-1)[0]))),
    h("div.fm-stat", h("span", "Climb"), h("b", "↑ " + eleText(c.gain))), h("div.fm-stat", h("span", "Descent"), h("b", "↓ " + eleText(c.loss))),
    h("div.fm-stat", h("span", "Highest"), h("b", eleText(hi))), h("div.fm-stat", h("span", "Lowest"), h("b", eleText(lo))),
    h("div.fm-stat", h("span", "Steepest"), h("b", Math.round(steep * 100) + "%"))),
  lineChart(prof, { label: "Elevation", yText: (v) => eleText(v), xText: (v) => distText(v) }),
  h("p.muted.small", "Heights are sampled along the straight segments of the line."));
}

export const drawingsCount = () => (DR.doc ? DR.doc.features.length : 0);
