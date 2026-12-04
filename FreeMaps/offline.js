// Offline areas. The OpenStreetMap tile servers forbid any "download for
// offline" feature (operations.osmfoundation.org/policies/tiles, section 4),
// so FreeMaps doesn't pre-fetch their tiles. Instead an offline area is:
//   * OpenStreetMap *data* for a small area (roads, paths, rail, water,
//     woods, parks, place names and named places), fetched once from
//     Overpass (ODbL data, allowed offline) and drawn on the device;
//   * AWS Terrain Tiles for the area (open data, bulk use allowed), so
//     relief shading, contour lines, slope angles and heights work offline.
// Searching saved places and the places of offline areas works offline too.
// Everything lives in IndexedDB "freemaps-offline" (rebuildable, left out of
// backups) and can be updated or deleted from the storage manager.
import { h, clear, toast, fmt, confirmDialog, promptDialog, openDB, storageInfo, persistStorage, settings } from "../core/core.js";
import * as api from "./api.js";
import * as data from "./data.js";
import { KINDS, POI_KEYS, buildPack, searchPois, bboxKm2 } from "./offpack.js";
import { app, ico, ibtn, header, errorBox, loadingBox } from "./ui.js";
import { demTilesFor, demUrl, setOfflineDEM, TERRAIN_CREDIT } from "./terrain.js";
import { offlineBudget } from "./netpolicy.js";

export const odb = openDB("freemaps-offline", ["areas", "packs", "tiles"]);
export const MAX_AREA_KM2 = 30;
export { bboxKm2 };
const TERRAIN_ZOOMS = [9, 10, 11, 12, 13, 14];
const MAX_TERRAIN_TILES = 160;

function overpassQuery([w, s, e, n]) {
  const b = `${s.toFixed(5)},${w.toFixed(5)},${n.toFixed(5)},${e.toFixed(5)}`;
  return `[out:json][timeout:150][maxsize:268435456];
(way["highway"]["highway"!~"^(proposed|construction|platform|corridor|elevator|raceway|abandoned)$"](${b});
 way["railway"~"^(rail|light_rail|subway|tram|narrow_gauge)$"](${b});
 way["waterway"~"^(river|stream|canal)$"](${b});
 way["natural"~"^(water|wood)$"](${b});
 way["landuse"~"^(forest|grass|meadow|cemetery|recreation_ground|village_green|allotments|reservoir|basin|residential|commercial|retail|industrial)$"](${b});
 way["leisure"~"^(park|garden|pitch|nature_reserve|recreation_ground)$"](${b});
 node["place"](${b}););
out geom qt;
(${POI_KEYS.map((k) => `node["name"]["${k}"](${b});way["name"]["${k}"]["highway"!~"."](${b});`).join("")});
out center tags qt;`;
}

/* ------------------------------------------------ state */

const O = { areas: [], packs: new Map(), loadedFor: "", lastTileError: 0, busy: null, listeners: new Set() };
const notify = () => O.listeners.forEach((f) => f());
const mode = () => app.store.get("offlineMode", "auto");

export async function loadAreas() {
  try { O.areas = (await odb.all("areas")).sort((a, b) => b.created - a.created); } catch { O.areas = []; }
  setOfflineDEM(O.areas.length ? (key) => odb.get("tiles", key) : null);
  const ids = O.areas.map((a) => a.id).join(",");
  if (ids !== O.loadedFor) {
    O.loadedFor = ids;
    for (const id of [...O.packs.keys()]) if (!O.areas.some((a) => a.id === id)) O.packs.delete(id);
    for (const a of O.areas) if (!O.packs.has(a.id)) { try { const p = await odb.get("packs", a.id); if (p) O.packs.set(a.id, p); } catch {} }
  }
  app.map && app.map.redraw();
  notify();
  return O.areas;
}
export const offlineAreas = () => O.areas;

// Should the vector map be drawn now? (offline, tiles failing, or forced on)
function shouldDraw(m) {
  if (!O.packs.size) return false;
  const md = mode();
  if (md === "never") return false;
  if (md === "always") return true;
  return navigator.onLine === false || Date.now() - O.lastTileError < 45000 || m.layer.id === "offline";
}

/* ------------------------------------------------ drawing */

const STYLE = {
  light: { water: "#aad3df", wood: "#add19e", park: "#c8facc", urban: "#e8e2da", river: "#7fb4d6", stream: "#93c2e0", rail: "#707070",
    motorway: "#e892a2", trunk: "#f9b29c", primary: "#fcd6a4", secondary: "#f7fabf", tertiary: "#ffffff", minor: "#ffffff", service: "#ffffff", track: "#a87b3c", path: "#e2725b",
    casing: "#b9b2a6", label: "#222", halo: "rgba(255,255,255,.9)", place: "#111", poi: "#6b4fa8" },
  dark: { water: "#1f3b52", wood: "#22362a", park: "#24402d", urban: "#2a2b30", river: "#2f5d80", stream: "#2b5373", rail: "#8a8f99",
    motorway: "#b0596a", trunk: "#b07258", primary: "#9a7d4c", secondary: "#7c7d52", tertiary: "#585c66", minor: "#4e535c", service: "#43474f", track: "#7d6440", path: "#a76152",
    casing: "#15171b", label: "#e8e8e8", halo: "rgba(0,0,0,.75)", place: "#fff", poi: "#b9a3ff" },
};

function drawOffline(ctx, m) {
  if (!shouldDraw(m)) return;
  const dark = (m.background || "").startsWith("#1") || (m.layer && m.layer.dark);
  const S = STYLE[dark ? "dark" : "light"];
  const [vw, vs, ve, vn] = m.getBounds();
  const z = m.zoom;
  const visible = O.areas.filter((a) => a.bbox[0] < ve && a.bbox[2] > vw && a.bbox[1] < vn && a.bbox[3] > vs);
  if (!visible.length) return;
  // Only paint over the base map where tiles are missing: whole view when offline.
  const offlineNow = navigator.onLine === false || mode() === "always" || m.layer.id === "offline";
  ctx.save();
  if (offlineNow) {
    ctx.fillStyle = dark ? "#1b1f26" : "#f2efe9";
    for (const a of visible) {
      const p1 = m.project(a.bbox[0], a.bbox[3]), p2 = m.project(a.bbox[2], a.bbox[1]);
      if (!m.bearing) ctx.fillRect(p1[0], p1[1], p2[0] - p1[0], p2[1] - p1[1]);
      else { const ring = m.projectLine([[a.bbox[0], a.bbox[1]], [a.bbox[2], a.bbox[1]], [a.bbox[2], a.bbox[3]], [a.bbox[0], a.bbox[3]]]); ctx.beginPath(); ring.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.fill(); }
    }
  }
  const scale = Math.max(0.35, Math.min(2.6, 2 ** (z - 15)));
  const proj = (c) => { const pts = new Array(c.length / 2); for (let i = 0; i < c.length; i += 2) pts[i / 2] = [c[i], c[i + 1]]; return m.projectLine(pts); };
  const path = (pts) => { ctx.beginPath(); for (let i = 0; i < pts.length; i++) (i ? ctx.lineTo(pts[i][0], pts[i][1]) : ctx.moveTo(pts[i][0], pts[i][1])); };
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  const labels = [];
  for (const a of visible) {
    const pack = O.packs.get(a.id);
    if (!pack) continue;
    // pass 1: areas + casings, pass 2: line fills (so junctions look clean)
    const lines = [];
    for (const w of pack.ways) {
      const K = KINDS[w.k];
      if (K.minZ && z < K.minZ) continue;
      const b = w.b;
      if (b[0] > ve || b[2] < vw || b[1] > vn || b[3] < vs) continue;
      const pts = proj(w.c);
      if (K.area) { path(pts); ctx.closePath(); ctx.fillStyle = S[w.k]; ctx.fill(); continue; }
      lines.push([w, pts]);
    }
    for (const [w, pts] of lines) {
      const K = KINDS[w.k];
      if (w.k === "river" || w.k === "stream" || w.k === "rail" || w.k === "path" || w.k === "track") continue;
      path(pts); ctx.lineWidth = K.w * scale + 2; ctx.strokeStyle = S.casing; ctx.setLineDash(w.tu ? [4, 4] : []); ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const [w, pts] of lines) {
      const K = KINDS[w.k];
      path(pts);
      ctx.lineWidth = Math.max(0.8, K.w * scale * (w.k === "river" ? 1.2 : 1));
      ctx.strokeStyle = S[w.k];
      ctx.setLineDash(w.k === "path" ? [3, 3] : w.k === "track" ? [6, 3] : w.k === "rail" ? [8, 6] : []);
      ctx.stroke();
      if (w.n && z >= 15 && pts.length > 1 && K.w >= 2) labels.push([w.n, pts]);
    }
    ctx.setLineDash([]);
    // named places and points of interest
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const minPlace = z < 11 ? /^(city|town)$/ : z < 13 ? /^(city|town|village|suburb)$/ : /./;
    for (const p of pack.places) {
      if (!minPlace.test(p.k)) continue;
      const [x, y] = m.project(p.lon, p.lat);
      if (x < -50 || y < -20 || x > m.W + 50 || y > m.H + 20) continue;
      ctx.font = `${/^(city|town)$/.test(p.k) ? 700 : 600} ${/^(city)$/.test(p.k) ? 16 : 13}px system-ui, sans-serif`;
      ctx.lineWidth = 3.5; ctx.strokeStyle = S.halo; ctx.strokeText(p.n, x, y); ctx.fillStyle = S.place; ctx.fillText(p.n, x, y);
    }
    if (z >= 16) {
      ctx.font = "500 11px system-ui, sans-serif";
      for (const p of pack.pois) {
        const [x, y] = m.project(p.lon, p.lat);
        if (x < -20 || y < -20 || x > m.W + 20 || y > m.H + 20) continue;
        ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fillStyle = S.poi; ctx.fill();
        if (z >= 17) { ctx.lineWidth = 3; ctx.strokeStyle = S.halo; ctx.strokeText(p.name, x, y - 11); ctx.fillStyle = S.label; ctx.fillText(p.name, x, y - 11); }
      }
    }
  }
  // street names along the middle segment of longer roads (no overlap check beyond a simple grid)
  ctx.font = "500 11px system-ui, sans-serif";
  const used = new Set();
  for (const [name, pts] of labels) {
    const i = Math.floor(pts.length / 2), p = pts[Math.max(0, i - 1)], q = pts[i] || p;
    const cx = (p[0] + q[0]) / 2, cy = (p[1] + q[1]) / 2;
    const cell = Math.round(cx / 120) + ":" + Math.round(cy / 40);
    if (used.has(cell) || cx < 0 || cy < 0 || cx > m.W || cy > m.H) continue;
    used.add(cell);
    let ang = Math.atan2(q[1] - p[1], q[0] - p[0]); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
    ctx.lineWidth = 3; ctx.strokeStyle = S.halo; ctx.strokeText(name, 0, 0); ctx.fillStyle = S.label; ctx.fillText(name, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

// Outline of saved areas (shown in the offline screen).
let showOutlines = false;
function drawOutlines(ctx, m) {
  if (!showOutlines) return;
  for (const a of O.areas) {
    const ring = m.projectLine([[a.bbox[0], a.bbox[1]], [a.bbox[2], a.bbox[1]], [a.bbox[2], a.bbox[3]], [a.bbox[0], a.bbox[3]], [a.bbox[0], a.bbox[1]]]);
    ctx.beginPath(); ring.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.fillStyle = "rgba(31,157,107,.10)"; ctx.fill();
    ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.strokeStyle = app.accent || "#1f9d6b"; ctx.stroke(); ctx.setLineDash([]);
  }
}

export function initOffline() {
  app.map.addLayer({ id: "offline", z: 1, draw: drawOffline });
  app.map.addLayer({ id: "offline-outline", z: 2, draw: drawOutlines });
  app.map.on("tileerror", () => { O.lastTileError = Date.now(); app.map.redraw(); });
  addEventListener("offline", () => app.map.redraw());
  addEventListener("online", () => app.map.redraw());
  loadAreas();
  app.searchOffline = searchOffline;
}

// Saved places + offline-area places matching q (works without a network).
export async function searchOffline(q, near) {
  const saved = (await data.getPlaces()).filter((p) => !p.kind).map((p) => ({ ...p, id: "saved:" + p.id, savedId: p.id, local: "Saved" }));
  const pool = saved.concat(...[...O.packs.values()].map((pk) => pk.pois.map((p) => ({ ...p, local: "Offline area" }))));
  return searchPois(pool, q, near);
}

/* ------------------------------------------------ downloading */

// Shares the two Overpass slots with the rest of the app (api.withOverpassSlot).
const fetchOverpassStream = (query, onBytes, signal) => api.withOverpassSlot(() => fetchOverpassStreamNow(query, onBytes, signal));
async function fetchOverpassStreamNow(query, onBytes, signal) {
  let lastErr;
  for (const wait of [0, 4000, 10000]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    for (const url of api.OVERPASS) {
      try {
        const r = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(query), signal, headers: { "Content-Type": "application/x-www-form-urlencoded" }, referrerPolicy: "strict-origin-when-cross-origin" });
        if (!r.ok) throw new Error("HTTP " + r.status);
        const reader = r.body.getReader(), chunks = [];
        let got = 0;
        for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; onBytes(got); }
        const text = await new Blob(chunks).text();
        if (!text.trim().startsWith("{")) throw new Error("HTTP 503");
        const j = JSON.parse(text);
        if (j.remark && /runtime error|timed out|out of memory/i.test(j.remark)) throw new Error(/memory/.test(j.remark) ? "too big" : "HTTP 503");
        return j;
      } catch (e) {
        if (e.name === "AbortError") throw e;
        lastErr = e;
        if (e.message === "too big") throw new Error("This area has too much map data. Zoom in and save a smaller area.");
      }
    }
  }
  throw new Error(lastErr && /HTTP (429|5)/.test(lastErr.message) ? "OpenStreetMap's data server (Overpass) is busy. Try again in a few minutes." : "Couldn't download the map data. Check your connection and try again.");
}

// Downloads (or refreshes) an area. onProgress({ phase, text, frac })
export async function downloadArea({ id, name, bbox }, onProgress = () => {}, signal) {
  if (bboxKm2(bbox) > MAX_AREA_KM2 * 1.05) throw new Error(`Areas can be up to ${MAX_AREA_KM2} km². Zoom in a little.`);
  if (O.busy) throw new Error("Another area is downloading.");
  // Bulk-download guard: a cap on areas and on downloads a day, per device.
  const others = O.areas.filter((a) => a.id !== id).length;
  const budget = offlineBudget(app.store.get("offlineLog", []), others);
  if (!budget.ok) throw new Error(budget.reason);
  app.store.set("offlineLog", budget.recent.concat(Date.now()));
  O.busy = { name };
  notify();
  try {
    onProgress({ phase: "data", text: "Asking OpenStreetMap for the map data… (this can take a minute)", frac: 0.02 });
    const j = await fetchOverpassStream(overpassQuery(bbox), (b) => onProgress({ phase: "data", text: `Downloading map data: ${fmt.bytes(b)}`, frac: Math.min(0.6, 0.05 + b / 4e7) }), signal);
    onProgress({ phase: "build", text: "Preparing the offline map…", frac: 0.62 });
    const pack = buildPack(j, bbox, api.placeFromOverpass);
    // Terrain tiles: open data, fetched politely one at a time.
    let tiles = [];
    for (const z of TERRAIN_ZOOMS) { const t = demTilesFor(bbox, z); if (tiles.length + t.length > MAX_TERRAIN_TILES) break; tiles = tiles.concat(t); }
    let tileBytes = 0, done = 0;
    const areaId = id || "a" + Date.now().toString(36);
    const keys = [];
    for (const [z, x, y] of tiles) {
      if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
      const key = `terrarium/${z}/${x}/${y}`;
      keys.push(key);
      try {
        const have = await odb.get("tiles", key);
        if (!have) {
          const r = await fetch(demUrl(z, x, y), { signal });
          if (r.ok) { const b = await r.blob(); tileBytes += b.size; await odb.put("tiles", key, b); }
          await new Promise((res) => setTimeout(res, 60));
        } else tileBytes += have.size || 0;
      } catch (e) { if (e.name === "AbortError") throw e; }
      done++;
      onProgress({ phase: "terrain", text: `Saving terrain for heights and contours: ${done} of ${tiles.length}`, frac: 0.65 + 0.33 * (done / tiles.length) });
    }
    const packBytes = pack.ways.reduce((s, w) => s + w.c.byteLength + 40, 0) + JSON.stringify(pack.pois).length + JSON.stringify(pack.places).length;
    const area = { id: areaId, name, bbox, created: Date.now(), counts: pack.counts, bytes: packBytes + tileBytes, packBytes, tileBytes, tiles: keys };
    await odb.put("packs", areaId, pack);
    await odb.put("areas", areaId, area);
    persistStorage();
    onProgress({ phase: "done", text: "Saved", frac: 1 });
    return area;
  } finally {
    O.busy = null;
    await loadAreas();
  }
}

export async function deleteArea(a) {
  await odb.del("packs", a.id);
  await odb.del("areas", a.id);
  // drop terrain tiles no other area uses
  const others = new Set((await odb.all("areas")).flatMap((x) => x.tiles || []));
  for (const k of a.tiles || []) if (!others.has(k)) await odb.del("tiles", k);
  await loadAreas();
}

/* ------------------------------------------------ the screen */

// The part of the map that isn't hidden behind the panel.
function visibleBounds() {
  const m = app.map, p = app.padding();
  const pts = [[p.left, p.top], [m.W - p.right, p.top], [m.W - p.right, m.H - p.bottom], [p.left, m.H - p.bottom]].map(([x, y]) => m.unproject(x, y));
  const lons = pts.map((q) => q[0]), lats = pts.map((q) => q[1]);
  return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
}

export function offlineView(params, query, isCurrent) {
  app.view("offline", "half");
  showOutlines = true;
  app.map.redraw();
  app.onLeave(() => { showOutlines = false; app.map.redraw(); });
  const sizeEl = h("div.fm-offsize.small");
  const dlBtn = h("button.btn.primary", { type: "button", onclick: () => startDownload() }, ico("download"), h("span", "Save the area on screen"));
  const progress = h("div.fm-offprog", { hidden: true });
  const list = h("div", loadingBox());
  const storage = h("div.fm-storage.muted.small");
  const modeSel = h("select.input", { "aria-label": "When to show the offline map", onchange: () => { app.store.set("offlineMode", modeSel.value); app.map.redraw(); } },
    [["auto", "When offline or tiles fail (automatic)"], ["always", "Always, on top of the normal map"], ["never", "Never"]].map(([v, l]) => h("option", { value: v, selected: mode() === v }, l)));
  let ctl = null;

  const updateSize = () => {
    const b = visibleBounds(), km2 = bboxKm2(b);
    const ok = km2 <= MAX_AREA_KM2 && app.map.zoom >= 11;
    dlBtn.disabled = !ok || !!O.busy;
    const imperial = settings.get("units") === "imperial";
    const area = imperial ? `${(km2 / 2.58999).toFixed(km2 < 26 ? 1 : 0)} sq mi` : `${km2.toFixed(km2 < 10 ? 1 : 0)} km²`;
    clear(sizeEl).append(ok ? h("span", `Area on screen: ${area}. Roads, paths, water, parks, place names and named places, plus terrain.`)
      : h("span.warn-text", `Area on screen: ${area}. Zoom in to ${MAX_AREA_KM2} km² (${(MAX_AREA_KM2 / 2.59).toFixed(0)} sq mi) or less to save it.`));
  };
  const offMove = app.map.on("moveend", updateSize);
  app.onLeave(offMove);
  app.onLeave(() => ctl && ctl.abort());

  const startDownload = async (existing) => {
    const bbox = existing ? existing.bbox : visibleBounds();
    let name = existing ? existing.name : "";
    if (!existing) {
      let guess = "Offline area";
      try { const [lon, lat] = app.map.getCenter(); const r = await api.reverse(lat, lon, { zoom: 14 }); if (r) guess = r.name || (r.address || "").split(",")[0] || guess; } catch {}
      name = await promptDialog("Name this offline area", { value: guess, okLabel: "Download" });
      if (name == null) return;
      name = name.trim() || guess;
    }
    ctl = new AbortController();
    progress.hidden = false;
    const bar = h("progress", { max: 1, value: 0 }), txt = h("span.small.muted", "Starting…");
    clear(progress).append(h("div.row", h("b.grow", name), h("button.btn.ghost.sm", { type: "button", onclick: () => ctl.abort() }, "Cancel")), bar, txt);
    dlBtn.disabled = true;
    try {
      const a = await downloadArea({ id: existing && existing.id, name, bbox }, ({ text, frac }) => { bar.value = frac; txt.textContent = text; }, ctl.signal);
      toast(`“${a.name}” is ready for offline use`);
    } catch (e) {
      if (e.name === "AbortError") toast("Download cancelled");
      else clear(progress).append(errorBox(e.message, () => startDownload(existing)));
      if (e.name === "AbortError") progress.hidden = true;
      return;
    } finally { ctl = null; updateSize(); }
    progress.hidden = true;
    render();
  };

  const render = async () => {
    await loadAreas();
    if (!isCurrent()) return;
    clear(list);
    if (!O.areas.length) list.append(h("p.muted.small", "No offline areas yet. Move the map to a town or trail you'll visit, then save it."));
    else list.append(h("div.fm-sec", "Saved areas"), h("div.list", O.areas.map((a) => h("div.item.clickable", { onclick: (e) => { if (!e.target.closest(".icon-btn")) app.fitBounds(a.bbox); } },
      h("span.thumb", ico("offline")),
      h("span.meta", h("span.title", a.name), h("span.sub", `${fmt.bytes(a.bytes || 0)} · ${(a.counts?.ways || 0).toLocaleString()} roads & paths · ${(a.counts?.pois || 0).toLocaleString()} places · saved ${fmt.ago(a.created)}`)),
      ibtn("history", "Update this area", () => startDownload(a), "sm"),
      ibtn("delete", "Delete this area", async () => { if (await confirmDialog(`Delete “${a.name}”?`, "Its offline map data and terrain will be removed from this device.", "Delete", true)) { await deleteArea(a); render(); } }, "sm")))));
    const s = await storageInfo();
    let tileCache = 0;
    try { if ("caches" in window) { const c = await caches.open("freemaps-runtime"); tileCache = (await c.keys()).length; } } catch {}
    if (!isCurrent()) return;
    clear(storage).append(h("div", `Storage used by FreeMaps and the other Free apps on this device: ${fmt.bytes(s.used)}${s.quota ? " of " + fmt.bytes(s.quota) : ""}.`),
      h("div", `${s.persisted ? "The browser has promised to keep this data." : "The browser may clear this data when space runs low."} ${tileCache ? `${tileCache.toLocaleString()} recently viewed map tiles are also cached.` : ""}`),
      s.persisted ? null : h("button.btn.ghost.sm", { type: "button", onclick: async () => { toast((await persistStorage()) ? "Your offline data will be kept" : "The browser didn't allow it (installing the app usually helps)"); render(); } }, "Keep my offline data"));
  };
  const off = () => O.listeners.delete(render);
  O.listeners.add(updateSize);
  app.onLeave(() => { off(); O.listeners.delete(updateSize); });

  const node = h("div.fm-offline", header("Offline maps", { onClose: app.home, sub: "Maps, search and terrain without a connection" }),
    h("div.card.fm-offcard", dlBtn, sizeEl, progress),
    list,
    h("label.field", h("span", "Show the offline map"), modeSel),
    h("details.fm-more", h("summary", ico("info"), h("span", "What works offline, and why it's built this way")),
      h("div.fm-morebody.small",
        h("p", "OpenStreetMap's free tile servers don't allow apps to download map images for offline use, so FreeMaps doesn't. Instead, an offline area keeps OpenStreetMap's map data (roads, paths, water, parks, names) and draws it on your device, together with free terrain data for heights, contour lines and slope shading."),
        h("p", "Offline you can: see the map of saved areas, follow your GPS position, record trips, search saved places and the shops, cafés and sights of saved areas, open saved routes, and use the compass and coordinates tools. Routing and live data need a connection."),
        h("p.muted", "Map data © ", h("a", { href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noopener" }, "OpenStreetMap contributors"), " (ODbL), downloaded from Overpass. ", h("span", { html: TERRAIN_CREDIT }), "."))),
    storage);
  updateSize();
  render();
  return node;
}

export const offlineBusy = () => !!O.busy;
export function offlineSummary() {
  return { count: O.areas.length, bytes: O.areas.reduce((s, a) => s + (a.bytes || 0), 0) };
}
