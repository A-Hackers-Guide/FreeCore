// Trail difficulty overlay: paths coloured by their OpenStreetMap grade, the
// SAC hiking scale (sac_scale, T1–T6) or the mountain-bike scale (mtb:scale,
// 0–6), dashed where the trail is hard to see (trail_visibility). Loaded from
// Overpass for the area on screen (zoom 13+), cached, never in bulk.
// Tap a trail for what the grade means. Grade logic lives in grades.js.
import { h, toast, dialog, debounce } from "../core/core.js";
import * as api from "./api.js";
import { lineLength } from "./geo.js";
import { app, ico, distText } from "./ui.js";

import { SAC, MTB, GRADE_COLORS, trailStyle, trailFacts } from "./grades.js";
export { sacInfo, mtbInfo, visibilityInfo, trailStyle, trailFacts } from "./grades.js";

/* ------------------------------------------------ overlay */

const T = { on: false, scale: "hike", ways: [], box: null, loading: false, ctl: null, sel: null };
export const trailsOn = () => T.on;
export const trailScale = () => T.scale;
export const trailStats = () => ({ ways: T.ways.length, loading: T.loading, box: T.box });
const MIN_ZOOM = 13;

function draw(ctx, m) {
  if (!T.on || m.zoom < MIN_ZOOM - 0.5) return;
  const W = m.W, H = m.H;
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const pass of [0, 1]) {
    for (const w of T.ways) {
      const st = trailStyle(w.tags, T.scale);
      if (!st) continue;
      const xy = m.projectLine(w.coords);
      let inside = false;
      for (const [x, y] of xy) if (x > -50 && y > -50 && x < W + 50 && y < H + 50) { inside = true; break; }
      if (!inside) continue;
      ctx.beginPath();
      xy.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      const sel = T.sel === w.id;
      if (pass === 0) { ctx.setLineDash([]); ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = st.width + (sel ? 5 : 3); ctx.stroke(); }
      else { ctx.setLineDash(st.dash || []); ctx.strokeStyle = st.color; ctx.lineWidth = st.width + (sel ? 1.5 : 0); ctx.stroke(); }
    }
  }
  ctx.setLineDash([]);
}

function distToSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l = dx * dx + dy * dy;
  let t = l ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function hitWay(pt) {
  if (!T.on || app.map.zoom < MIN_ZOOM - 0.5) return null;
  let best = null, bd = 12;
  for (const w of T.ways) {
    if (!trailStyle(w.tags, T.scale)) continue;
    const xy = app.map.projectLine(w.coords);
    for (let i = 1; i < xy.length; i++) { const d = distToSeg(pt, xy[i - 1], xy[i]); if (d < bd) { bd = d; best = w; } }
  }
  return best;
}

export function trailLegend(scale = T.scale) {
  const rows = scale === "mtb"
    ? MTB.slice(0, 6).map((_, g) => [GRADE_COLORS[g], "S" + g])
    : SAC.map((r, i) => [GRADE_COLORS[i], r[1]]);
  return h("div.fm-slopelegend.fm-traillegend", { "aria-label": scale === "mtb" ? "Mountain bike grades" : "Hiking grades" },
    h("span.small.muted", scale === "mtb" ? "MTB:" : "SAC:"),
    rows.map(([c, l]) => h("span.fm-slopeband", h("i", { style: { background: c } }), h("span.small", l))),
    h("span.fm-slopeband", h("i.fm-dashkey"), h("span.small", "faint path")));
}

function showInfo(w) {
  T.sel = w.id; app.map.redraw();
  const t = w.tags;
  const name = t.name || t.ref || (t.highway === "track" ? "Track" : "Path");
  const facts = trailFacts(t);
  const len = lineLength(w.coords);
  dialog({
    title: name,
    body: h("div.stack",
      h("dl.fm-facts", facts.map(([k, v]) => [h("dt", k), h("dd", v)]), h("dt", "This section"), h("dd", "about " + distText(len))),
      trailLegend(),
      h("p.muted.small", "Grades are added by OpenStreetMap mappers and can be missing or out of date. Weather, snow and your own experience matter more.")),
    actions: [
      { label: "Close", value: "close" },
      { label: "Start a hike here", value: "hike", primary: true },
    ],
  }).then((v) => {
    T.sel = null; app.map.redraw();
    if (v === "hike") { const mid = w.coords[Math.floor(w.coords.length / 2)]; app.hikeStart = mid; app.go("/hike"); }
  });
}

async function load(force = false) {
  if (!T.on) return;
  const m = app.map;
  if (m.zoom < MIN_ZOOM) return;
  const [w, s, e, n] = m.getBounds();
  if (!force && T.box && w >= T.box[0] && s >= T.box[1] && e <= T.box[2] && n <= T.box[3]) return;
  const pw = (e - w) * 0.3, ph = (n - s) * 0.3;
  const box = [w - pw, s - ph, e + pw, n + ph];
  if (box[2] - box[0] > 0.6 || box[3] - box[1] > 0.4) return; // never ask for huge areas
  T.ctl && T.ctl.abort();
  T.ctl = new AbortController();
  const b = `${box[1].toFixed(4)},${box[0].toFixed(4)},${box[3].toFixed(4)},${box[2].toFixed(4)}`;
  const q = `[out:json][timeout:25];(way["highway"]["sac_scale"](${b});way["highway"]["mtb:scale"](${b}););out tags geom 2500;`;
  T.loading = true;
  try {
    const j = await api.overpass(q, { signal: T.ctl.signal });
    T.ways = (j.elements || []).filter((el) => el.type === "way" && Array.isArray(el.geometry) && el.geometry.length > 1)
      .map((el) => ({ id: el.id, tags: el.tags || {}, coords: el.geometry.map((g) => [g.lon, g.lat]) }));
    T.box = box;
    m.redraw();
    const graded = T.ways.filter((x) => trailStyle(x.tags, T.scale)).length;
    if (!graded && force) toast(T.scale === "mtb" ? "No mountain-bike grades mapped here" : "No hiking grades mapped here", { ms: 3000, id: "trails" });
  } catch (err) {
    if (err.name !== "AbortError") toast("Couldn't load trail grades: " + err.message, { id: "trails" });
  } finally { T.loading = false; }
}
const loadSoon = debounce(() => load(false), 900);

export function setTrails(on, scale) {
  T.on = !!on;
  if (scale) T.scale = scale === "mtb" ? "mtb" : "hike";
  app.store.set("trails", T.on);
  app.store.set("trailScale", T.scale);
  app.map.redraw();
  if (T.on) {
    if (app.map.zoom < MIN_ZOOM) toast("Zoom in to see trail difficulty", { ms: 3500, id: "trails" });
    load(true);
  } else if (T.ctl) T.ctl.abort();
}
// List alternative to the coloured lines: graded trails crossing bounds [w, s, e, n].
export function trailList([w, s, e, n]) {
  if (!T.on) return [];
  return T.ways.filter((x) => trailStyle(x.tags, T.scale) && x.coords.some(([lon, lat]) => lon >= w && lon <= e && lat >= s && lat <= n))
    .map((x) => ({ way: x, name: x.tags.name || x.tags.ref || (x.tags.highway === "track" ? "Track" : "Path"), grade: trailStyle(x.tags, T.scale).info, length: lineLength(x.coords) }))
    .sort((a, b) => String(a.grade.code).localeCompare(String(b.grade.code)) || b.length - a.length);
}
export const showTrail = (way) => showInfo(way);
export const toggleTrails = (scale) => setTrails(scale && scale !== T.scale ? true : !T.on, scale);

export function initTrails() {
  T.scale = app.store.get("trailScale", "hike") === "mtb" ? "mtb" : "hike";
  app.map.addLayer({ id: "trails", z: 4, draw });
  app.map.on("moveend", () => { if (T.on) loadSoon(); });
  app.mapHitTests.push((e) => {
    const w = hitWay(e.point);
    if (!w) return false;
    showInfo(w);
    return true;
  });
  if (app.store.get("trails", false)) setTrails(true);
}

// Chip row for the layers dialog: off / hiking / MTB.
export function trailChips() {
  const row = h("div.chips.wrap", { role: "group", "aria-label": "Trail difficulty" });
  const legend = h("div");
  const render = () => {
    const opt = (id, icon, label) => {
      const on = T.on && T.scale === id;
      return h("button.chip" + (on ? ".on" : ""), { type: "button", "aria-pressed": String(on), onclick: () => { setTrails(!on, id); render(); } }, ico(icon), label);
    };
    row.replaceChildren(opt("hike", "hike", "Hiking grades (SAC)"), opt("mtb", "bike", "MTB grades"));
    legend.replaceChildren(T.on ? trailLegend() : "");
  };
  render();
  return h("div.stack", row, legend);
}
