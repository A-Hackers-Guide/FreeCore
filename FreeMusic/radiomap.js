// World radio map: stations with a location in the Radio Browser directory,
// on OpenStreetMap tiles (read-only, standard tile URL with attribution, loaded
// only as you pan). Drag / pinch / wheel / keyboard to move; tap a dot to see
// and play the stations there. Stations in view are listed under the map.
import { h, icon, iconBtn, clear, toast, debounce, clamp } from "../core/core.js";
import * as P from "./player.js";
import { store, stationTrack, compactStation } from "./store.js";
import { stationsNear } from "./sources.js";
import { stationList, stationRow, emptyState, friendly } from "./ui.js";

const TILE = 256, MINZ = 2, MAXZ = 13;
const TILE_URL = (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
const proj = (lat, lon, z) => {
  const s = TILE * Math.pow(2, z), la = clamp(lat, -85.05, 85.05) * Math.PI / 180;
  return { x: ((lon + 180) / 360) * s, y: (0.5 - Math.log(Math.tan(Math.PI / 4 + la / 2)) / (2 * Math.PI)) * s };
};
const unproj = (x, y, z) => {
  const s = TILE * Math.pow(2, z);
  const lon = (x / s) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / s))) * 180) / Math.PI;
  return { lat, lon };
};
const kmBetween = (a, b) => {
  const R = 6371, dLat = ((b.lat - a.lat) * Math.PI) / 180, dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

export function radioMapPage() {
  const saved = store.get("radioMap", { lat: 30, lon: 10, z: 2 });
  let lat = saved.lat, lon = saved.lon, z = clamp(saved.z | 0, MINZ, MAXZ);
  let stations = [];
  const tiles = h("div.rmap-tiles");
  const marks = h("div.rmap-marks");
  const pop = h("div.rmap-pop", { hidden: true });
  const status = h("div.rmap-status", { "aria-live": "polite" });
  const map = h("div.rmap", { tabindex: "0", role: "application", "aria-label": "Radio map. Arrow keys move, plus and minus zoom.", "data-nav": "off" }, tiles, marks, pop,
    h("div.rmap-ctrl",
      iconBtn("add", "Zoom in", () => zoomAt(1)),
      iconBtn("remove", "Zoom out", () => zoomAt(-1)),
      iconBtn("myLocation", "Stations near me", () => nearMe())),
    status,
    h("div.rmap-attr", "© ", h("a", { href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noopener noreferrer" }, "OpenStreetMap"), " contributors · stations: Radio Browser"));
  const listBox = h("div");
  const page = h("div.page.radiomap-page",
    h("a.back-link", { href: "#/radio" }, h("span", { html: icon("back"), style: "display:contents" }), "Radio"),
    h("div.page-head", h("h1", "Radio map")),
    map, listBox);

  const tileEls = new Map();
  const size = () => ({ w: map.clientWidth || 600, h: map.clientHeight || 400 });
  function render() {
    const { w, h: hh } = size();
    const c = proj(lat, lon, z);
    const x0 = c.x - w / 2, y0 = c.y - hh / 2;
    const n = Math.pow(2, z);
    const want = new Set();
    for (let tx = Math.floor(x0 / TILE); tx <= Math.floor((x0 + w) / TILE); tx++) {
      for (let ty = Math.floor(y0 / TILE); ty <= Math.floor((y0 + hh) / TILE); ty++) {
        if (ty < 0 || ty >= n) continue;
        const wx = ((tx % n) + n) % n;
        const key = `${z}/${tx}/${ty}`;
        want.add(key);
        let img = tileEls.get(key);
        if (!img) {
          img = h("img", { src: TILE_URL(z, wx, ty), alt: "", draggable: "false", loading: "lazy" });
          img.onerror = () => img.classList.add("err");
          tileEls.set(key, img);
          tiles.append(img);
        }
        img.style.transform = `translate(${Math.round(tx * TILE - x0)}px, ${Math.round(ty * TILE - y0)}px)`;
      }
    }
    for (const [k, img] of tileEls) if (!want.has(k)) { img.remove(); tileEls.delete(k); }
    drawMarks();
  }
  // Stations close together on screen become one dot with a count.
  function drawMarks() {
    const { w, h: hh } = size();
    const c = proj(lat, lon, z);
    const x0 = c.x - w / 2, y0 = c.y - hh / 2;
    const cell = 30, groups = new Map();
    for (const s of stations) {
      const p = proj(+s.geo_lat, +s.geo_long, z);
      const x = p.x - x0, y = p.y - y0;
      if (x < -20 || y < -20 || x > w + 20 || y > hh + 20) continue;
      const k = Math.floor(x / cell) + ":" + Math.floor(y / cell);
      if (!groups.has(k)) groups.set(k, { x, y, list: [] });
      groups.get(k).list.push(s);
    }
    clear(marks).append(...[...groups.values()].map((g) => h("button.rmap-dot" + (g.list.length > 1 ? ".many" : ""), {
      type: "button", style: { transform: `translate(${Math.round(g.x)}px, ${Math.round(g.y)}px)` },
      "aria-label": g.list.length > 1 ? `${g.list.length} stations` : g.list[0].name, title: g.list.length > 1 ? `${g.list.length} stations` : g.list[0].name,
      onclick: (e) => { e.stopPropagation(); showPop(g); },
    }, g.list.length > 1 ? String(g.list.length) : "")));
  }
  function showPop(g) {
    pop.hidden = false;
    clear(pop).append(h("div.row", h("strong.grow", g.list.length > 1 ? `${g.list.length} stations here` : "Station"), iconBtn("close", "Close", () => { pop.hidden = true; })),
      h("div.list.rmap-poplist", g.list.slice(0, 30).map((s) => stationRow(s))));
  }
  const load = debounce(async () => {
    store.set("radioMap", { lat: Math.round(lat * 1000) / 1000, lon: Math.round(lon * 1000) / 1000, z });
    const { w, h: hh } = size();
    const c = proj(lat, lon, z);
    const corner = unproj(c.x - w / 2, c.y - hh / 2, z);
    const km = clamp(kmBetween({ lat, lon }, corner), 30, 20000);
    status.textContent = "Loading stations…";
    try {
      const r = await stationsNear(lat, lon, { km, limit: z <= 3 ? 250 : 150 });
      stations = r.items.filter((s) => s.geo_lat != null && s.geo_long != null && isFinite(+s.geo_lat) && isFinite(+s.geo_long));
      status.textContent = stations.length ? `${stations.length} stations` : "No stations with a location here";
      drawMarks();
      drawList();
    } catch (e) { status.textContent = friendly(e); }
  }, 450);
  function drawList() {
    const { w, h: hh } = size();
    const c = proj(lat, lon, z);
    const inView = stations.filter((s) => { const p = proj(+s.geo_lat, +s.geo_long, z); return Math.abs(p.x - c.x) <= w / 2 && Math.abs(p.y - c.y) <= hh / 2; });
    clear(listBox).append(inView.length ? h("section.block", h("div.section", h("h2", "Stations in view"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => P.setQueue(inView.map(stationTrack), 0, { keepOrder: true }) }, h("span", { html: icon("play"), style: "display:contents" }), "Play all")),
      stationList(inView.map(compactStation))) : emptyState("radio", "No stations in view", "Zoom out or move the map."));
  }
  const move = (dx, dy) => {
    const c = proj(lat, lon, z);
    const n = TILE * Math.pow(2, z);
    const p = unproj(((c.x + dx) % n + n) % n, clamp(c.y + dy, 0, n), z);
    lat = p.lat; lon = p.lon;
    render();
  };
  function zoomAt(d, ox, oy) {
    const nz = clamp(z + d, MINZ, MAXZ);
    if (nz === z) return;
    const { w, h: hh } = size();
    // Keep the point under the cursor in place.
    const fx = ox == null ? 0 : ox - w / 2, fy = oy == null ? 0 : oy - hh / 2;
    const c = proj(lat, lon, z);
    const target = unproj(c.x + fx, c.y + fy, z);
    z = nz;
    const t2 = proj(target.lat, target.lon, z);
    const p = unproj(t2.x - fx, t2.y - fy, z);
    lat = p.lat; lon = p.lon;
    clear(tiles); tileEls.clear();
    render(); load();
  }
  function nearMe() {
    if (!navigator.geolocation) return toast("This device can't share its location.");
    navigator.geolocation.getCurrentPosition((pos) => { lat = pos.coords.latitude; lon = pos.coords.longitude; z = Math.max(z, 7); clear(tiles); tileEls.clear(); render(); load(); },
      () => toast("Location isn't available. Move the map instead."), { timeout: 10000, maximumAge: 600000 });
  }
  // Pointer drag + pinch.
  const pts = new Map();
  let pinch0 = 0, moved = false;
  map.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button, a, .rmap-pop")) return;
    map.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = false;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  map.addEventListener("pointermove", (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    if (pts.size === 1) { const dx = e.clientX - p.x, dy = e.clientY - p.y; if (Math.abs(dx) + Math.abs(dy) > 2) moved = true; move(-dx, -dy); }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && pinch0) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d / pinch0 > 1.6) { pinch0 = d; zoomAt(1); } else if (d / pinch0 < 0.62) { pinch0 = d; zoomAt(-1); }
    }
  });
  const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch0 = 0; if (!pts.size && moved) load(); if (!moved && !e.target.closest("button, a, .rmap-pop")) pop.hidden = true; };
  map.addEventListener("pointerup", up);
  map.addEventListener("pointercancel", up);
  let wheelT = 0;
  map.addEventListener("wheel", (e) => {
    e.preventDefault();
    const now = Date.now();
    if (now - wheelT < 250) return;
    wheelT = now;
    const r = map.getBoundingClientRect();
    zoomAt(e.deltaY < 0 ? 1 : -1, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  map.addEventListener("dblclick", (e) => { const r = map.getBoundingClientRect(); zoomAt(1, e.clientX - r.left, e.clientY - r.top); });
  map.addEventListener("keydown", (e) => {
    const step = 80;
    const k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (k) { e.preventDefault(); move(...k); load(); }
    else if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomAt(1); }
    else if (e.key === "-") { e.preventDefault(); zoomAt(-1); }
  });
  if ("ResizeObserver" in window) new ResizeObserver(() => { if (map.isConnected) render(); }).observe(map);
  requestAnimationFrame(() => { render(); load(); });
  return page;
}
