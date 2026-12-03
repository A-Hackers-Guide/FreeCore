// FreeMaps: free maps + voice turn-by-turn GPS. Part of the FreeCore suite.
import {
  h, clear, toast, dialog, menu, makeRouter, boot, openSettings, openSwitcher, extraSettings, settings, fmt,
  shortcut, shareOrCopy, pickFiles, debounce, shortcutsHelp, closeTopDialog,
} from "../core/core.js";
import { MapView, LAYERS } from "./map.js";
import { mi } from "./icons.js";
import * as api from "./api.js";
import * as data from "./data.js";
import { Loc, permissionState } from "./location.js";
import { Voice } from "./nav.js";
import { parseLatLon, haversine, formatLatLon, angleDiff, normDeg, isOpenNow, formatHours, coordsFromText } from "./geo.js";
import { app, ico, ibtn, btn, header, errorBox, loadingBox, copyText, pinMarker, poiMarker, isMobile, distText } from "./ui.js";
import { directionsView, setDirections, initRouteLayer } from "./directions.js";
import { initNavUI } from "./navui.js";
import { savedView, savedListView, saveDialog, initSavedMarkers, homeWorkRow, openKind } from "./saved.js";
import { tracksView, trackView, importFiles, initRecorder, recorderMenuItem } from "./tracks.js";
import { measureView } from "./measure.js";

const store = data.store;
const enc = encodeURIComponent;
app.store = store;
app.placeCache = new Map();

/* ================================================================ settings */

const DEF = { layer: "osm", darkAuto: true, voice: true, voiceName: "", showSaved: true };
const pref = (k) => store.get(k, DEF[k]);
Voice.enabled = pref("voice");
Voice.voiceName = pref("voiceName");
store.on("voice", (v) => { Voice.enabled = v; });
store.on("voiceName", (v) => { Voice.voiceName = v; });

const darkMQ = matchMedia("(prefers-color-scheme: dark)");
function isDarkTheme() {
  const t = settings.get("theme");
  return t === "dark" || t === "black" || (t === "auto" && darkMQ.matches);
}
function effectiveLayer() {
  const l = pref("layer");
  if (pref("darkAuto") && isDarkTheme() && (l === "osm" || l === "light")) return "dark";
  return LAYERS[l] ? l : "osm";
}

/* ================================================================ layout */

boot("maps");
document.documentElement.dataset.app = "maps";

const root = h("div.fm#app", { dataset: { view: "home" } });
const mapEl = h("div.fm-mapbox");
const input = h("input.fm-input", {
  type: "search", placeholder: "Search places, addresses, coordinates", autocomplete: "off", spellcheck: false, enterkeyhint: "search",
  "aria-label": "Search places", role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": "fm-suggest",
});
const clearBtn = ibtn("close", "Clear search", () => { input.value = ""; input.focus(); renderSuggest(); }, "fm-clear");
clearBtn.hidden = true;
const searchForm = h("form.fm-search", { role: "search", onsubmit: (e) => { e.preventDefault(); submitSearch(); } },
  ibtn("menu", "Menu", (e) => mainMenu(e)),
  input, clearBtn,
  ibtn("directions", "Directions", () => app.go("/directions"), "accent fm-dirbtn"));
const suggestEl = h("div.fm-suggest#fm-suggest", { role: "listbox", hidden: true });
const catsEl = h("div.chips.fm-cats", { role: "toolbar", "aria-label": "Find nearby" },
  api.CATEGORIES.map((c) => h("button.chip", { type: "button", dataset: { cat: c.id }, onclick: () => toggleCategory(c.id) }, ico(c.icon), c.label)));
const top = h("div.fm-top", searchForm, suggestEl, catsEl);
const handle = h("div.fm-handle", { role: "button", tabindex: "0", "aria-label": "Resize panel" }, h("i"));
const body = h("div.fm-body");
const panel = h("section.fm-panel", { "aria-label": "Details" }, handle, body);
const side = h("div.fm-side", top, panel);
const controls = h("div.fm-controls");
const navLayer = h("div.fm-navlayer");
const overlay = h("div.fm-overlay");
root.append(mapEl, side, controls, navLayer, overlay);
document.body.append(root);
app.root = root; app.panel = panel; app.body = body; app.navLayer = navLayer; app.overlay = overlay; app.controls = controls;

/* ================================================================ map */

const lastView = store.get("view", null);
const map = new MapView(mapEl, {
  center: lastView ? [lastView.lon, lastView.lat] : [10, 30],
  zoom: lastView ? lastView.z : 2.3,
  bearing: lastView ? lastView.b || 0 : 0,
  layer: effectiveLayer(),
});
app.map = map;
map.units = () => settings.get("units");
const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function refreshTheme() {
  map.background = isDarkTheme() ? "#1b1f26" : "#e9e7e2";
  app.accent = cssVar("--accent") || "#1f9d6b";
  map.setLayer(effectiveLayer());
}
refreshTheme();
settings.on("theme", () => setTimeout(refreshTheme));
darkMQ.addEventListener("change", refreshTheme);
settings.on("units", () => { map.redraw(); map._updateScale(); });
store.on("layer", refreshTheme);
store.on("darkAuto", refreshTheme);

let saveViewT;
map.on("moveend", () => {
  clearTimeout(saveViewT);
  saveViewT = setTimeout(() => {
    const [lon, lat] = map.getCenter();
    store.set("view", { lon, lat, z: +map.zoom.toFixed(2), b: Math.round(map.bearing) });
    if (root.dataset.view === "home") history.replaceState(history.state, "", "#" + homePath());
  }, 250);
});
let tileErrShown = 0;
map.on("tileerror", () => {
  if (navigator.onLine === false || Date.now() - tileErrShown < 60000) return;
  tileErrShown = Date.now();
  toast("Some map tiles didn't load. The tile server may be busy.", { action: "Retry", onAction: () => map.clearTiles() });
});
function homePath() {
  const [lon, lat] = map.getCenter();
  return `/@${lat.toFixed(5)},${lon.toFixed(5)},${map.zoom.toFixed(1)}z`;
}
app.homePath = homePath;

// Padding of the map area that's covered by the panel/search, for fitting things in view.
app.padding = () => {
  const r = root.getBoundingClientRect();
  if (isMobile()) {
    const tb = top.getBoundingClientRect();
    const sheetH = root.dataset.nav ? 120 : sheet.visibleHeight();
    return { top: Math.max(16, tb.bottom - r.top + 12), right: 24, bottom: sheetH + 24, left: 24 };
  }
  const panelShown = getComputedStyle(panel).display !== "none" && !root.dataset.nav;
  const sb = side.getBoundingClientRect();
  return { top: panelShown ? 40 : top.getBoundingClientRect().bottom - r.top + 20, right: 70, bottom: 40, left: panelShown ? sb.right - r.left + 30 : 30 };
};
app.offset = () => { const p = app.padding(); return [(p.left - p.right) / 2, (p.top - p.bottom) / 2]; };
app.fitBounds = (bbox, maxZoom = 17) => {
  if (!bbox) return;
  const [w, s, e, n] = bbox;
  if (Math.abs(e - w) < 1e-6 && Math.abs(n - s) < 1e-6) { app.focus(w, s, Math.min(maxZoom, 17)); return; }
  map.fitBounds(bbox, { padding: app.padding(), maxZoom });
};
// Centres a point in the visible part of the map.
app.focus = (lon, lat, zoom, opts = {}) => {
  map.easeTo({ center: [lon, lat], zoom: zoom ?? map.zoom, offset: app.offset(), duration: opts.duration ?? 600 });
};
// True when the point is comfortably inside the visible map area.
app.inView = (lon, lat) => {
  const [x, y] = map.project(lon, lat), p = app.padding();
  return x > p.left && x < map.W - p.right && y > p.top && y < map.H - p.bottom;
};

/* ================================================================ bottom sheet / side panel */

const SHEET = { peek: 0.0, half: 0.48, full: 1 };
const sheet = {
  state: "hidden",
  el: panel,
  heightFor(state) {
    const H = root.clientHeight;
    if (state === "hidden") return 0;
    if (state === "peek") return Math.min(H * 0.42, this.peekPx || 168);
    if (state === "full") return H - 8;
    return Math.round(H * SHEET.half);
  },
  set(state, { peek } = {}) {
    if (peek) this.peekPx = peek;
    this.state = state;
    root.dataset.sheet = state;
    this.apply(this.heightFor(state));
  },
  apply(px) {
    this.px = px;
    root.style.setProperty("--sheet-h", px + "px");
    root.style.setProperty("--map-bottom", (isMobile() ? Math.min(px, root.clientHeight * 0.6) : 0) + "px");
    document.documentElement.style.setProperty("--player-h", (isMobile() && !root.dataset.nav ? px : 0) + "px"); // toasts float above the sheet
  },
  visibleHeight() { return isMobile() ? (this.px || 0) : 0; },
};
app.sheet = sheet;
addEventListener("resize", debounce(() => { sheet.apply(sheet.heightFor(sheet.state)); map.resize(); }, 120));

// Drag the sheet by its handle or header (phones).
(() => {
  let drag = null;
  const startDrag = (e) => {
    if (!isMobile() || e.button > 0) return;
    if (e.target.closest("button, a, input, select, textarea") && !e.target.closest(".fm-handle")) return;
    drag = { y: e.clientY, h0: sheet.px, moved: false, id: e.pointerId, t: performance.now() };
    panel.classList.add("dragging");
  };
  panel.addEventListener("pointerdown", (e) => { if (e.target.closest(".fm-handle, .fm-drag")) startDrag(e); });
  addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = drag.y - e.clientY;
    if (Math.abs(dy) > 6) drag.moved = true;
    if (!drag.moved) return;
    sheet.apply(Math.max(72, Math.min(root.clientHeight - 8, drag.h0 + dy)));
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    panel.classList.remove("dragging");
    const d = drag; drag = null;
    if (!d.moved) { if (e.target.closest(".fm-handle")) sheet.set(sheet.state === "full" ? "half" : sheet.state === "half" ? "full" : "half"); return; }
    const v = (d.h0 - sheet.px) / Math.max(1, performance.now() - d.t); // >0 = moving down
    const states = ["peek", "half", "full"].map((s) => [s, sheet.heightFor(s)]);
    let best = states.reduce((a, b) => Math.abs(b[1] - sheet.px) < Math.abs(a[1] - sheet.px) ? b : a);
    if (Math.abs(v) > 0.6) {
      const i = states.findIndex((s) => s[0] === sheet.state);
      best = v > 0 ? states[Math.max(0, i - 1)] : states[Math.min(2, i + 1)];
    }
    sheet.set(best[0]);
  };
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
  handle.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sheet.set(sheet.state === "full" ? "half" : "full"); }
  });
})();

/* ================================================================ routing */

const cleanups = [];
app.onLeave = (f) => cleanups.push(f);
app.onMapClick = null;
let renderCount = 0;
const router = makeRouter(body);
router.onChange(() => {
  renderCount++;
  while (cleanups.length) { try { cleanups.pop()(); } catch (e) { console.error(e); } }
  app.onMapClick = null;
  closeSuggest();
});
// view(name, sheetState) - call at the start of each view.
app.view = (name, state = "half", opts) => {
  root.dataset.view = name;
  sheet.set(state, opts);
  $$cats();
};
app.go = (path) => {
  if ("#" + path === location.hash) { router.render(); return; }
  history.pushState({ fm: ((history.state && history.state.fm) || 0) + 1 }, "", "#" + path);
  router.render();
};
app.replace = (path) => { history.replaceState(history.state, "", "#" + path); router.render(); };
app.setHash = (path) => history.replaceState(history.state, "", "#" + path); // no re-render
app.back = () => { if (history.state && history.state.fm) history.back(); else app.replace(homePath()); };
app.home = () => app.replace(homePath());
addEventListener("popstate", () => {
  const before = renderCount;
  setTimeout(() => { if (renderCount === before) router.render(); }, 30); // same-hash entries don't fire hashchange
});
app.router = router;

/* ================================================================ GPS dot + follow camera */

const gps = { disp: null, from: null, to: null, t0: 0, dur: 900, heading: null };
app.gps = gps;
app.follow = "off"; // off | follow | heading | nav
app.gpsTarget = (lon, lat) => {
  const now = performance.now();
  const cur = gps.disp ? currentDisp(now) : null;
  if (!cur || haversine([cur.lon, cur.lat], [lon, lat]) > 300) { gps.disp = gps.from = gps.to = { lon, lat }; gps.t0 = now - gps.dur; }
  else { gps.from = cur; gps.to = { lon, lat }; gps.t0 = now; }
  map.redraw();
};
function currentDisp(now) {
  if (!gps.to) return null;
  const k = Math.min(1, (now - gps.t0) / gps.dur);
  return { lon: gps.from.lon + (gps.to.lon - gps.from.lon) * k, lat: gps.from.lat + (gps.to.lat - gps.from.lat) * k, k };
}
Loc.on("position", (p) => {
  app.gpsTarget(p.lon, p.lat);
  updateLocateBtn();
});
Loc.on("compass", () => map.redraw());
Loc.on("simulation", () => { gps.disp = gps.to = null; map.redraw(); });

map.addLayer({
  id: "gps", z: 100,
  draw(ctx, m) {
    const now = performance.now();
    const d = currentDisp(now);
    if (!d) return;
    gps.disp = d;
    if (d.k < 1) m.redraw();
    const p = Loc.last;
    const [x, y] = m.project(d.lon, d.lat);
    const accent = app.accent;
    const stale = p && Date.now() - p.timestamp > 30000 && !p.simulated;
    const col = stale ? "#8a9099" : "#2f7cf6";
    const navigating = app.follow === "nav" || root.dataset.nav;
    if (p && p.accuracy && !navigating) {
      const r = p.accuracy / m.metersPerPixel();
      if (r > 10) {
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(47,124,246,.12)"; ctx.fill();
        ctx.lineWidth = 1; ctx.strokeStyle = "rgba(47,124,246,.35)"; ctx.stroke();
      }
    }
    const hd = app.navHeading != null && navigating ? app.navHeading : Loc.heading();
    if (navigating) {
      // navigation chevron
      const a = ((hd ?? m.bearing) - m.bearing) * Math.PI / 180;
      ctx.translate(x, y); ctx.rotate(a);
      ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(13, 13); ctx.lineTo(0, 6); ctx.lineTo(-13, 13); ctx.closePath();
      ctx.fillStyle = "#fff"; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(9, 9); ctx.lineTo(0, 4); ctx.lineTo(-9, 9); ctx.closePath();
      ctx.fillStyle = accent; ctx.fill();
      return;
    }
    if (hd != null) {
      const a = (hd - m.bearing - 90) * Math.PI / 180;
      const g = ctx.createRadialGradient(x, y, 4, x, y, 56);
      g.addColorStop(0, "rgba(47,124,246,.45)"); g.addColorStop(1, "rgba(47,124,246,0)");
      ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, 56, a - 0.45, a + 0.45); ctx.closePath();
      ctx.fillStyle = g; ctx.fill();
    }
    ctx.shadowColor = "rgba(0,0,0,.3)"; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill();
    ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
  },
});

// Camera follow, applied right before every frame.
map.on("prerender", () => {
  if (app.follow === "off" || !gps.to) return;
  const d = currentDisp(performance.now());
  if (!d) return;
  if (app.follow === "nav") {
    const st = app.navCamera || {};
    const target = st.bearing;
    let b = map.bearing;
    if (target != null) b = normDeg(b + angleDiff(b, target) * 0.12);
    let z = map.zoom;
    if (st.zoom) z += (st.zoom - z) * 0.04;
    const p = app.padding();
    const off = [(p.left - p.right) / 2, (p.top - p.bottom) / 2 + (map.H - p.top - p.bottom) * 0.22];
    map.jumpTo({ center: [d.lon, d.lat], bearing: b, zoom: z, offset: off });
    if ((target != null && Math.abs(angleDiff(b, target)) > 0.5) || (st.zoom && Math.abs(st.zoom - z) > 0.01)) map.redraw();
    return;
  }
  const o = { center: [d.lon, d.lat] };
  if (app.follow === "heading") {
    const hd = Loc.heading();
    if (hd != null) {
      o.bearing = normDeg(map.bearing + angleDiff(map.bearing, hd) * 0.2);
      if (Math.abs(angleDiff(o.bearing, hd)) > 0.5) map.redraw();
    }
  }
  if (!map.anim) map.jumpTo(o);
});
map.on("dragstart", () => {
  if (app.follow !== "off") { app.follow = app.follow === "nav" ? "navfree" : "off"; updateLocateBtn(); app.onFollowChange && app.onFollowChange(); }
});

/* ================================================================ controls */

const compassBtn = h("button.icon-btn.fm-ctl.fm-compass", { type: "button", title: "Reset to north (N)", "aria-label": "Reset map to north", onclick: () => {
  if (app.follow === "heading") app.follow = "follow";
  map.resetNorth(); updateLocateBtn();
} }, h("span.needle", { html: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l4 10h-8z" fill="#e0405e"/><path d="M12 22l-4-10h8z" fill="currentColor" opacity=".55"/></svg>` }));
const layersBtn = h("button.icon-btn.fm-ctl", { type: "button", title: "Map layers", "aria-label": "Map layers", onclick: layersDialog, html: mi("layers") });
const zoomIn = h("button.icon-btn.fm-ctl.fm-zoom", { type: "button", title: "Zoom in (+)", "aria-label": "Zoom in", onclick: () => map.zoomIn(), html: mi("add") });
const zoomOut = h("button.icon-btn.fm-ctl.fm-zoom", { type: "button", title: "Zoom out (-)", "aria-label": "Zoom out", onclick: () => map.zoomOut(), html: mi("remove") });
const locateBtn = h("button.icon-btn.fm-ctl.fm-locate", { type: "button", title: "Show my location (L)", "aria-label": "Show my location", onclick: () => locateCycle() });
controls.append(layersBtn, compassBtn, h("div.fm-zoomgrp", zoomIn, zoomOut), locateBtn);
app.locateBtn = locateBtn;
map.on("move", () => {
  compassBtn.querySelector(".needle").style.transform = `rotate(${-map.bearing}deg)`;
  compassBtn.classList.toggle("show", Math.abs(angleDiff(0, map.bearing)) > 0.5 || app.follow === "heading");
});
function updateLocateBtn() {
  const f = app.follow;
  locateBtn.innerHTML = mi(f === "heading" ? "compass" : Loc.error && !Loc.last ? "gpsOff" : "myLocation");
  locateBtn.classList.toggle("on", f === "follow" || f === "heading" || f === "nav");
  locateBtn.setAttribute("aria-label", f === "follow" ? "Following your location. Tap to follow your heading" : f === "heading" ? "Following your heading. Tap to stop" : "Show my location");
  compassBtn.classList.toggle("show", Math.abs(angleDiff(0, map.bearing)) > 0.5 || f === "heading");
}
app.updateLocateBtn = updateLocateBtn;
updateLocateBtn();

// Starts GPS and resolves with a position, showing clear errors with a retry.
app.locate = async ({ quiet = false } = {}) => {
  try { return await Loc.start(); }
  catch (e) {
    updateLocateBtn();
    if (!quiet) {
      const again = await dialog({ title: e.denied ? "Location is blocked" : "Can't find your location", body: e.message,
        actions: [{ label: "Close", value: false }, { label: "Try again", value: true, primary: true }] });
      if (again) return app.locate();
    }
    throw e;
  }
};
async function locateCycle() {
  if (app.follow === "nav" || app.follow === "navfree") { app.follow = "nav"; updateLocateBtn(); app.onFollowChange && app.onFollowChange(); return; }
  if (app.follow === "off") {
    locateBtn.classList.add("busy");
    try {
      const p = await app.locate();
      app.follow = "follow";
      map.easeTo({ center: [p.lon, p.lat], zoom: Math.max(map.zoom, 16), duration: 700 });
      setTimeout(() => updateLocateBtn(), 0);
    } catch {} finally { locateBtn.classList.remove("busy"); updateLocateBtn(); }
    return;
  }
  if (app.follow === "follow") {
    const ok = await Loc.enableCompass();
    if (ok || (Loc.last && Loc.last.speed > 1.5)) app.follow = "heading";
    else { toast("No compass on this device, so the map stays north-up."); }
    updateLocateBtn();
    return;
  }
  app.follow = "follow";
  map.resetNorth();
  updateLocateBtn();
}

/* ================================================================ markers for the current view */

let viewMarkers = [];
app.addViewMarker = (m) => { viewMarkers.push(map.addMarker(m)); return m; };
app.clearViewMarkers = () => { viewMarkers.forEach((m) => m.remove()); viewMarkers = []; };
router.onChange(() => app.clearViewMarkers());

/* ================================================================ search + suggestions */

let sugItems = [], sugActive = -1, sugCtl = null;
const recentRow = (r, onRemove) => h("div.fm-sugrow",
  h("button.item.fm-sug", { type: "button", role: "option", onclick: () => pickSuggestion(r) },
    h("span.thumb", ico(r.kind === "home" ? "home" : r.kind === "work" ? "work" : r.recent ? "history" : r.icon || "place")),
    h("span.meta", h("span.title", r.name), h("span.sub", r.address || r.type || "")),
    r.dist != null ? h("span.muted.small", distText(r.dist)) : null),
  onRemove ? ibtn("close", "Remove from history", onRemove, "sm") : null);

async function renderSuggest(list) {
  const q = input.value.trim();
  clearBtn.hidden = !q;
  clear(suggestEl);
  sugItems = []; sugActive = -1;
  if (document.activeElement !== input && !list) { closeSuggest(); return; }
  if (!q) {
    const home = await data.getKind("home"), work = await data.getKind("work");
    const items = [];
    if (home) items.push({ ...home, kind: "home", name: "Home", address: home.address || home.name });
    if (work) items.push({ ...work, kind: "work", name: "Work", address: work.address || work.name });
    const recent = data.getRecent().slice(0, 8).map((r) => ({ ...r, recent: true }));
    if (!items.length && !recent.length) { closeSuggest(); return; }
    items.forEach((it) => { suggestEl.append(recentRow(it)); sugItems.push(it); });
    if (recent.length) suggestEl.append(h("div.fm-sughead", h("span", "Recent"), h("button.linkbtn", { type: "button", onclick: () => { data.clearRecent(); renderSuggest(); } }, "Clear")));
    recent.forEach((r) => { suggestEl.append(recentRow(r, () => { data.removeRecent(r.id); renderSuggest(); })); sugItems.push(r); });
    openSuggest();
    return;
  }
  const ll = parseLatLon(q);
  if (ll) {
    const it = { id: `pt:${ll.lat.toFixed(6)},${ll.lon.toFixed(6)}`, name: formatLatLon(ll.lat, ll.lon), address: "Go to these coordinates", lat: ll.lat, lon: ll.lon, icon: "place", coord: true };
    suggestEl.append(recentRow(it)); sugItems.push(it);
  }
  if (list && list.error) suggestEl.append(h("div.fm-sugnote", list.error));
  else if (list) {
    const [clon, clat] = Loc.last ? [Loc.last.lon, Loc.last.lat] : map.getCenter();
    for (const p of list) { p.dist = haversine([clon, clat], [p.lon, p.lat]); suggestEl.append(recentRow(p)); sugItems.push(p); }
    if (!list.length && !ll) suggestEl.append(h("div.fm-sugnote", "No suggestions. Press Enter to search everywhere."));
  } else if (!ll) suggestEl.append(h("div.fm-sugnote", h("span.spinner.sm"), "Searching…"));
  const all = { search: true, name: `Search for “${q}”` };
  suggestEl.append(h("button.item.fm-sug.fm-sugall", { type: "button", role: "option", onclick: () => submitSearch() }, h("span.thumb", ico("search")), h("span.meta", h("span.title", all.name), h("span.sub", "Press Enter"))));
  sugItems.push(all);
  openSuggest();
}
function openSuggest() { suggestEl.hidden = false; input.setAttribute("aria-expanded", "true"); root.classList.add("suggesting"); }
function closeSuggest() { suggestEl.hidden = true; input.setAttribute("aria-expanded", "false"); root.classList.remove("suggesting"); sugActive = -1; }
const fetchSuggest = debounce(async () => {
  const q = input.value.trim();
  if (q.length < 2 || parseLatLon(q)) { renderSuggest([]); return; }
  sugCtl && sugCtl.abort();
  const ctl = sugCtl = new AbortController();
  const [lon, lat] = map.getCenter();
  try {
    const list = await api.suggest(q, { lat, lon, signal: ctl.signal });
    if (ctl.signal.aborted || input.value.trim() !== q) return;
    list.forEach((p) => app.placeCache.set(p.id, p));
    renderSuggest(list);
  } catch (e) {
    if (e.name === "AbortError") return;
    const l = []; l.error = e.message + " Press Enter to try the other search."; renderSuggest(l);
  }
}, 300);
input.addEventListener("input", () => { clearBtn.hidden = !input.value; if (input.value.trim().length >= 2) { renderSuggest(); fetchSuggest(); } else renderSuggest([]); });
input.addEventListener("focus", () => { if (!input.value.trim()) renderSuggest(); else fetchSuggest(); });
input.addEventListener("keydown", (e) => {
  const opts = [...suggestEl.querySelectorAll(".fm-sug")];
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    if (suggestEl.hidden || !opts.length) return;
    e.preventDefault();
    sugActive = (sugActive + (e.key === "ArrowDown" ? 1 : -1) + opts.length + 1) % (opts.length + 1) - (0);
    if (sugActive >= opts.length) sugActive = -1;
    opts.forEach((o, i) => { o.classList.toggle("active", i === sugActive); o.setAttribute("aria-selected", i === sugActive); });
    if (sugActive >= 0) opts[sugActive].scrollIntoView({ block: "nearest" });
  } else if (e.key === "Enter" && sugActive >= 0 && opts[sugActive]) {
    e.preventDefault(); opts[sugActive].click();
  } else if (e.key === "Escape") {
    e.stopPropagation();
    if (!suggestEl.hidden) closeSuggest(); else { input.blur(); }
  }
});
document.addEventListener("pointerdown", (e) => { if (!top.contains(e.target)) closeSuggest(); });

function pickSuggestion(it) {
  closeSuggest();
  if (it.search) { submitSearch(); return; }
  input.blur();
  input.value = it.kind ? it.name : it.name;
  if (it.kind) { openKind(it.kind); return; }
  const place = { ...it };
  delete place.recent; delete place.dist;
  if (it.coord) place.name = "Dropped pin";
  app.openPlace(place, { recent: !it.coord });
}

function submitSearch() {
  const q = input.value.trim();
  if (!q) return;
  closeSuggest();
  input.blur();
  const ll = parseLatLon(q);
  if (ll) { app.go(`/place/${enc(`pt:${ll.lat.toFixed(6)},${ll.lon.toFixed(6)}`)}`); return; }
  app.go("/search?q=" + enc(q));
}
app.setSearchText = (t) => { input.value = t || ""; clearBtn.hidden = !input.value; };
app.focusSearch = () => { input.focus(); input.select(); };

/* ================================================================ place helpers */

app.openPlace = (place, { recent = false, replace = false } = {}) => {
  app.placeCache.set(place.id, place);
  if (recent) data.addRecent(place);
  const q = new URLSearchParams({ lat: (+place.lat).toFixed(6), lon: (+place.lon).toFixed(6), name: place.name || "" });
  const path = `/place/${enc(place.id)}?${q}`;
  replace ? app.replace(path) : app.go(path);
};
app.placeUrl = (p) => {
  const base = location.origin + location.pathname;
  const z = Math.max(15, Math.round(map.zoom));
  return `${base}#/@${(+p.lat).toFixed(6)},${(+p.lon).toFixed(6)},${z}z?q=${enc(p.name || "")}${p.osm ? "&osm=" + p.osm : ""}`;
};
app.osmUrl = (p) => {
  if (p.osm) return `https://www.openstreetmap.org/${{ N: "node", W: "way", R: "relation" }[p.osm[0]]}/${p.osm.slice(1)}`;
  return `https://www.openstreetmap.org/?mlat=${(+p.lat).toFixed(6)}&mlon=${(+p.lon).toFixed(6)}#map=18/${(+p.lat).toFixed(6)}/${(+p.lon).toFixed(6)}`;
};
app.geoUrl = (p) => `geo:${(+p.lat).toFixed(6)},${(+p.lon).toFixed(6)}?q=${(+p.lat).toFixed(6)},${(+p.lon).toFixed(6)}(${enc(p.name || "Place")})`;
app.distanceFromMe = (lon, lat) => (Loc.last ? haversine([Loc.last.lon, Loc.last.lat], [lon, lat]) : null);

/* ================================================================ views */

// Home: map only (desktop), quick actions in a small sheet (phones).
function homeView() {
  app.view("home", "peek", { peek: 176 });
  app.setSearchText("");
  const quick = h("div.fm-quick",
    quickBtn("directions", "Directions", () => app.go("/directions")),
    quickBtn("bookmark", "Saved", () => app.go("/saved")),
    quickBtn("route", "Trips", () => app.go("/tracks")),
    quickBtn("straighten", "Measure", () => app.go("/measure")));
  const recent = data.getRecent().slice(0, 6);
  const node = h("div.fm-home",
    h("div.fm-drag.fm-homehead", h("h2", "Explore"), h("span.muted.small", "Long-press the map for what's there")),
    quick,
    h("div.fm-hw"),
    recent.length ? h("div.fm-sec", "Recent") : null,
    recent.length ? h("div.list", recent.map((r) => h("button.item", { type: "button", onclick: () => app.openPlace(r) },
      h("span.thumb", ico("history")), h("span.meta", h("span.title", r.name), h("span.sub", r.address || r.type || ""))))) : null);
  homeWorkRow().then((row) => node.querySelector(".fm-hw").replaceWith(row));
  return node;
}
const quickBtn = (icon, label, onclick) => h("button.fm-qbtn", { type: "button", onclick }, h("span.fm-qic", ico(icon)), h("span", label));

function atView(params, query, isCurrent) {
  const m = /^@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?)z?)?(?:,(-?\d+(?:\.\d+)?)b?)?$/.exec(params.at || "");
  if (!m) return homeView();
  const lat = +m[1], lon = +m[2], z = m[3] ? +m[3] : 15, b = m[4] ? +m[4] : 0;
  if (query.q || query.osm) {
    // Shared place link: open the place sheet.
    const id = query.osm ? "osm:" + query.osm : `pt:${lat.toFixed(6)},${lon.toFixed(6)}`;
    const p = app.placeCache.get(id) || { id, name: query.q || "Shared place", lat, lon, osm: query.osm || null, address: "", type: "", icon: "place", tags: {}, shared: true };
    app.placeCache.set(id, p);
    map.setView([lon, lat], z, 0);
    return placeView({ id }, { lat, lon, name: p.name, z }, isCurrent);
  }
  const [clon, clat] = map.getCenter();
  if (Math.abs(clon - lon) > 1e-4 || Math.abs(clat - lat) > 1e-4 || Math.abs(map.zoom - z) > 0.05) map.setView([lon, lat], z, b);
  return homeView();
}

// --- search results (Nominatim, Enter)
function searchView(params, query, isCurrent) {
  const q = query.q || "";
  app.view("search", "half");
  app.setSearchText(q);
  const list = h("div.fm-results", loadingBox("Searching…"));
  const node = h("div", header(`Results for “${q}”`, { onClose: () => app.home() }), list);
  const ctl = new AbortController();
  app.onLeave(() => ctl.abort());
  const run = async () => {
    clear(list).append(loadingBox("Searching…"));
    try {
      const b = map.getBounds();
      const res = await api.search(q, { viewbox: b, signal: ctl.signal });
      if (!isCurrent()) return;
      clear(list);
      if (!res.length) { list.append(h("div.empty", ico("search"), h("h3", "Nothing found"), h("p", "Check the spelling, or try a nearby town or postcode."))); return; }
      res.forEach((p) => app.placeCache.set(p.id, p));
      if (res.length === 1) { app.openPlace(res[0], { recent: true, replace: true }); return; }
      const me = Loc.last ? [Loc.last.lon, Loc.last.lat] : null;
      list.append(h("div.list", res.map((p, i) => {
        const mk = poiMarker(p.icon, { title: p.name, onclick: () => app.openPlace(p, { recent: true }) });
        app.addViewMarker({ lon: p.lon, lat: p.lat, el: mk });
        const row = h("button.item", { type: "button", onclick: () => app.openPlace(p, { recent: true }), onmouseenter: () => mk.classList.add("hl"), onmouseleave: () => mk.classList.remove("hl") },
          h("span.thumb", ico(p.icon)), h("span.meta", h("span.title", p.name), h("span.sub", [p.type, p.address].filter(Boolean).join(" · "))),
          me ? h("span.muted.small", distText(haversine(me, [p.lon, p.lat]))) : null);
        void i;
        return row;
      })));
      const lons = res.map((p) => p.lon), lats = res.map((p) => p.lat);
      app.fitBounds([Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)], 15);
    } catch (e) {
      if (e.name === "AbortError" || !isCurrent()) return;
      clear(list).append(errorBox(e.message, run));
    }
  };
  run();
  return node;
}

// --- place sheet
function placeView(params, query, isCurrent) {
  const id = params.id;
  let p = app.placeCache.get(id);
  if (!p && id.startsWith("pt:")) {
    const ll = parseLatLon(id.slice(3));
    if (ll) p = { id, name: query.name || "Dropped pin", lat: ll.lat, lon: ll.lon, address: "", type: "", icon: "place", tags: {}, pin: !query.name };
  }
  if (!p && id.startsWith("saved:")) {
    const node = h("div", loadingBox());
    data.getPlaces().then((all) => {
      const s = all.find((x) => "saved:" + x.id === id);
      if (!isCurrent()) return;
      if (!s) { clear(node).append(header("Place"), errorBox("This saved place no longer exists.")); return; }
      app.placeCache.set(id, { ...s, id, savedId: s.id, tags: {} });
      router.render();
    });
    app.view("place", "half");
    return node;
  }
  if (!p && query.lat && query.lon) {
    p = { id, name: query.name || "Place", lat: +query.lat, lon: +query.lon, address: "", type: "", icon: "place", tags: {},
      osm: id.startsWith("osm:") ? id.slice(4) : null };
  }
  if (!p && /^(osm:)?[NWR]\d+$/.test(id)) {
    // bare OSM id: look it up
    const osm = id.replace(/^osm:/, "");
    const node = h("div", header("Place", { onClose: app.back }), loadingBox("Looking up place…"));
    app.view("place", "half");
    api.details(osm).then((d) => {
      if (!isCurrent()) return;
      if (!d) { clear(node).append(header("Place", { onClose: app.back }), errorBox("Couldn't find this place on OpenStreetMap.")); return; }
      app.placeCache.set(id, { ...d, id });
      router.render();
    }).catch((e) => { if (isCurrent()) clear(node).append(header("Place", { onClose: app.back }), errorBox(e.message, () => router.render())); });
    return node;
  }
  if (!p) { app.view("place", "half"); return h("div", header("Place", { onClose: app.back }), errorBox("This link doesn't point to a place.")); }

  app.view("place", "half");
  app.setSearchText(p.pin ? "" : p.name);
  const marker = pinMarker(p.icon || "place", { title: p.name });
  app.addViewMarker({ lon: p.lon, lat: p.lat, el: marker, z: 5 });
  const z = query.z ? +query.z : null;
  if (p.bbox && (p.bbox[2] - p.bbox[0] > 0.002 || p.bbox[3] - p.bbox[1] > 0.002)) app.fitBounds(p.bbox, 17);
  else if (!app.inView(p.lon, p.lat) || map.zoom < 14 || z) app.focus(p.lon, p.lat, z || Math.max(map.zoom, 16));

  const node = h("div.fm-place");
  const ctl = new AbortController();
  app.onLeave(() => ctl.abort());
  const state = { loading: false, error: null, saved: [] };
  const render = () => {
    if (!isCurrent()) return;
    clear(node).append(renderPlace(p, state, render));
  };
  render();
  data.findSaved(p).then((s) => { state.saved = s; render(); });
  const offData = data.onData((w) => { if (w === "places") data.findSaved(p).then((s) => { state.saved = s; render(); }); });
  app.onLeave(offData);
  // Fill in details: OSM tags for known places, an address for dropped pins.
  const fill = async () => {
    state.loading = true; state.error = null; render();
    try {
      if (p.osm && !p.detailed) {
        const d = await api.details(p.osm, { signal: ctl.signal });
        if (d) {
          Object.assign(p, { tags: { ...(p.tags || {}), ...(d.tags || {}) }, address: p.address || d.address, type: p.type || d.type, detailed: true, display: d.display });
          if (!p.name || p.name === "Place" || p.name === "Shared place") p.name = d.name;
          if (p.icon === "place") p.icon = d.icon;
        }
      } else if (!p.osm && !p.detailed && !p.savedId) {
        const d = await api.reverse(p.lat, p.lon, { signal: ctl.signal });
        p.detailed = true;
        if (d) {
          p.near = d;
          if (p.pin || p.shared) { p.address = d.address ? (d.name !== p.name ? d.name + ", " : "") + d.address : d.display || ""; }
          else if (!p.address) p.address = d.display || d.address;
          if (p.pin) p.title = d.name;
        }
      }
    } catch (e) {
      if (e.name === "AbortError") return;
      state.error = e.message;
    }
    state.loading = false;
    render();
  };
  fill();
  state.retry = fill;
  return node;
}

function renderPlace(p, state, rerender) {
  const dist = app.distanceFromMe(p.lon, p.lat);
  const t = p.tags || {};
  const title = p.pin ? (p.title ? p.title : "Dropped pin") : p.name;
  const sub = [p.pin ? "Dropped pin" : p.type, dist != null ? distText(dist) + " away" : null].filter(Boolean).join(" · ");
  const saved = state.saved && state.saved.length;
  const open = t.opening_hours ? isOpenNow(t.opening_hours) : null;
  const rows = [];
  const row = (icon, content, action) => rows.push(h("div.fm-row", ico(icon), h("div.grow", content), action || null));
  if (p.address) row("place", p.address, ibtn("copy", "Copy address", () => copyText(p.address, "Address copied"), "sm"));
  const coords = formatLatLon(p.lat, p.lon);
  row("myLocation", h("span.mono", coords), ibtn("copy", "Copy coordinates", () => copyText(coords, "Coordinates copied"), "sm"));
  if (t.opening_hours) row("timer", h("div",
    open != null ? h("b", { class: open ? "ok-text" : "danger-text" }, open ? "Open now" : "Closed now") : null,
    h("div.fm-hours", formatHours(t.opening_hours).map((l) => h("div", l)))));
  const phone = t.phone || t["contact:phone"];
  if (phone) row("phone", phone.split(";").map((ph, i) => [i ? ", " : "", h("a", { href: "tel:" + ph.replace(/[^\d+]/g, "") }, ph.trim())]));
  const web = t.website || t["contact:website"] || t.url;
  if (web) { const u = /^https?:/i.test(web) ? web : "https://" + web; row("globe", h("a", { href: u, target: "_blank", rel: "noopener" }, u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))); }
  const email = t.email || t["contact:email"];
  if (email) row("link", h("a", { href: "mailto:" + email }, email));
  const facts = [];
  if (t.cuisine) facts.push(["Cuisine", t.cuisine.replace(/_/g, " ").replace(/;/g, ", ")]);
  if (t.wheelchair) facts.push(["Wheelchair", { yes: "Accessible", no: "Not accessible", limited: "Limited access" }[t.wheelchair] || t.wheelchair]);
  if (t.operator) facts.push(["Operator", t.operator]);
  if (t.brand && t.brand !== p.name) facts.push(["Brand", t.brand]);
  if (t.fee) facts.push(["Fee", t.fee === "yes" ? "Yes" : t.fee === "no" ? "Free" : t.fee]);
  if (t.capacity) facts.push(["Capacity", t.capacity]);
  if (t.internet_access) facts.push(["Wi-Fi", t.internet_access === "no" ? "No" : "Yes"]);
  if (t["fuel:diesel"] === "yes") facts.push(["Diesel", "Yes"]);
  const sockets = Object.keys(t).filter((k) => /^socket:[^:]+$/.test(k)).map((k) => k.slice(7).replace(/_/g, " ") + (t[k] !== "yes" ? " ×" + t[k] : ""));
  if (sockets.length) facts.push(["Sockets", sockets.join(", ")]);
  if (t.ele) facts.push(["Elevation", fmt.distance(+t.ele)]);
  if (t.description) facts.push(["About", t.description]);
  if (t.wikipedia) {
    const [lang, ...rest] = t.wikipedia.split(":");
    const titleW = rest.join(":");
    if (titleW) facts.push(["Wikipedia", h("a", { href: `https://${lang}.wikipedia.org/wiki/${enc(titleW.replace(/ /g, "_"))}`, target: "_blank", rel: "noopener" }, titleW)]);
  }
  const more = (e) => menu(e, [
    { label: "Share", icon: "share", onclick: () => sharePlace(p) },
    { label: "Copy coordinates", icon: "copy", onclick: () => copyText(coords, "Coordinates copied") },
    { label: "Directions from here", icon: "directions", onclick: () => setDirections({ from: p }) },
    app.directionsActive && app.directionsActive() ? { label: "Add as a stop", icon: "add", onclick: () => setDirections({ addStop: p }) } : null,
    { label: "Measure distance from here", icon: "straighten", onclick: () => { app.measureStart = [p.lon, p.lat]; app.go("/measure"); } },
    "-",
    { label: "Open in OpenStreetMap", icon: "openInNew", onclick: () => window.open(app.osmUrl(p), "_blank", "noopener") },
    { label: "Open in another app", icon: "openInNew", onclick: () => { location.href = app.geoUrl(p); } },
  ]);
  return h("div",
    header(title, { sub, onClose: app.back }),
    h("div.fm-actions",
      h("button.btn.primary", { type: "button", onclick: () => setDirections({ to: p }) }, ico("directions"), h("span", "Directions")),
      h("button.btn" + (saved ? ".on" : ""), { type: "button", onclick: () => saveDialog(p, state.saved), "aria-pressed": saved ? "true" : "false" }, ico("bookmark"), h("span", saved ? "Saved" : "Save")),
      h("button.btn", { type: "button", onclick: () => sharePlace(p) }, ico("share"), h("span", "Share")),
      ibtn("more", "More actions", more)),
    state.error ? errorBox(state.error, state.retry) : null,
    h("div.fm-rows", rows),
    state.loading ? h("div.fm-loading.small", h("div.spinner.sm"), h("span.muted", p.osm ? "Loading details from OpenStreetMap…" : "Looking up the address…")) : null,
    facts.length ? h("dl.fm-facts", facts.map(([k, v]) => [h("dt", k), h("dd", v)])) : null,
    p.savedId || (saved && state.saved[0].note) ? (() => { const s = state.saved[0] || {}; return s.note ? h("p.fm-note", s.note) : null; })() : null,
    h("p.muted.small.fm-credit", "Data © ", h("a", { href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noopener" }, "OpenStreetMap contributors"),
      " · ", h("a", { href: app.osmUrl(p), target: "_blank", rel: "noopener" }, "View or edit on OSM")));
}
function sharePlace(p) {
  shareOrCopy({ title: p.name, text: [p.pin ? p.title || "Dropped pin" : p.name, p.address].filter(Boolean).join(", "), url: app.placeUrl(p) });
}

// --- categories (Overpass)
const catCache = new Map();
function toggleCategory(id) {
  if (root.dataset.view === "category" && location.hash.includes("/category/" + id)) { app.home(); return; }
  root.dataset.view === "category" ? app.replace("/category/" + id) : app.go("/category/" + id);
}
function $$cats() {
  const cur = root.dataset.view === "category" ? (location.hash.match(/\/category\/([\w-]+)/) || [])[1] : null;
  catsEl.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c.dataset.cat === cur));
}
function categoryView(params, query, isCurrent) {
  const cat = api.CATEGORIES.find((c) => c.id === params.id);
  app.view("category", "half");
  if (!cat) return h("div", header("Nearby", { onClose: app.home }), errorBox("Unknown category."));
  $$cats();
  app.setSearchText("");
  const list = h("div.fm-results");
  const again = h("button.btn.sm.fm-again", { type: "button", hidden: true, onclick: () => run(true) }, ico("search"), "Search this area");
  const subEl = h("span");
  const node = h("div", header(cat.label, { sub: subEl, onClose: app.home }), again, list);
  const ctl = { c: null };
  app.onLeave(() => ctl.c && ctl.c.abort());
  let lastCenter = null;
  const offMove = map.on("moveend", () => {
    if (!lastCenter) return;
    const [lon, lat] = map.getCenter();
    const moved = haversine(lastCenter, [lon, lat]) > map.metersPerPixel() * Math.min(map.W, map.H) * 0.35;
    again.hidden = !moved;
  });
  app.onLeave(offMove);
  const run = async (force) => {
    again.hidden = true;
    ctl.c && ctl.c.abort();
    ctl.c = new AbortController();
    let b = map.getBounds();
    const [clon, clat] = map.getCenter();
    let note = "";
    if (map.zoom < 12) {
      const dLat = 0.06, dLon = 0.06 / Math.cos(clat * Math.PI / 180);
      b = [clon - dLon, clat - dLat, clon + dLon, clat + dLat];
      note = "Near the map centre";
    }
    lastCenter = [clon, clat];
    const key = cat.id + ":" + b.map((x) => x.toFixed(3)).join(",");
    const me = Loc.last && Date.now() - Loc.last.timestamp < 300000 ? [Loc.last.lon, Loc.last.lat] : null;
    const near = me && haversine(me, [clon, clat]) < 20000 ? me : [clon, clat];
    clear(list).append(loadingBox(`Finding ${cat.label.toLowerCase()}…`));
    subEl.textContent = "Searching OpenStreetMap…";
    let res;
    try {
      res = !force && catCache.get(key) || await api.category(cat, b, near, { signal: ctl.c.signal });
      catCache.set(key, res);
    } catch (e) {
      if (e.name === "AbortError" || !isCurrent()) return;
      subEl.textContent = "";
      clear(list).append(errorBox(e.message, () => run(true)));
      return;
    }
    if (!isCurrent()) return;
    app.clearViewMarkers();
    clear(list);
    subEl.textContent = `${res.length}${res.length >= 60 ? "+" : ""} found · ${note || (near === me ? "nearest to you" : "in this area")}`;
    if (!res.length) {
      list.append(h("div.empty", ico(cat.icon), h("h3", `No ${cat.label.toLowerCase()} here`), h("p", "Zoom out or move the map, then search this area.")));
      again.hidden = false;
      return;
    }
    list.append(h("div.list", res.map((p) => {
      app.placeCache.set(p.id, p);
      const open = p.tags.opening_hours ? isOpenNow(p.tags.opening_hours) : null;
      const mk = poiMarker(cat.icon, { title: p.name, onclick: () => app.openPlace(p) });
      app.addViewMarker({ lon: p.lon, lat: p.lat, el: mk });
      return h("button.item", { type: "button", onclick: () => app.openPlace(p), onmouseenter: () => mk.classList.add("hl"), onmouseleave: () => mk.classList.remove("hl") },
        h("span.thumb", ico(cat.icon)),
        h("span.meta", h("span.title", p.name), h("span.sub", [open === true ? "Open" : open === false ? "Closed" : null, p.address || p.type].filter(Boolean).join(" · "))),
        h("span.muted.small", distText(p.dist)));
    })));
    if (force || !app.inView(res[0].lon, res[0].lat)) {
      const lons = res.map((p) => p.lon), lats = res.map((p) => p.lat);
      app.fitBounds([Math.min(...lons, near[0]), Math.min(...lats, near[1]), Math.max(...lons, near[0]), Math.max(...lats, near[1])], 17);
    }
  };
  run(false);
  return node;
}

/* ================================================================ long-press / right-click */

map.on("longpress", (e) => {
  if (root.dataset.nav || app.mode === "measure") return;
  const [lon, lat] = e.lngLat;
  const id = `pt:${lat.toFixed(6)},${lon.toFixed(6)}`;
  const pin = { id, name: "Dropped pin", lat, lon, address: "", type: "", icon: "place", tags: {}, pin: true };
  if (!e.mouse) { app.placeCache.set(id, pin); app.go(`/place/${enc(id)}`); return; }
  menu({ clientX: e.clientX, clientY: e.clientY }, [
    { label: "What's here?", icon: "info", onclick: () => { app.placeCache.set(id, pin); app.go(`/place/${enc(id)}`); } },
    { label: "Directions from here", icon: "directions", onclick: () => setDirections({ from: { ...pin, name: formatLatLon(lat, lon) } }) },
    { label: "Directions to here", icon: "flag", onclick: () => setDirections({ to: { ...pin, name: formatLatLon(lat, lon) } }) },
    app.directionsActive && app.directionsActive() ? { label: "Add as a stop", icon: "add", onclick: () => setDirections({ addStop: { ...pin, name: formatLatLon(lat, lon) } }) } : null,
    { label: "Measure distance from here", icon: "straighten", onclick: () => { app.measureStart = [lon, lat]; app.go("/measure"); } },
    "-",
    { label: "Copy coordinates", icon: "copy", onclick: () => copyText(formatLatLon(lat, lon), "Coordinates copied") },
    { label: "Centre map here", icon: "myLocation", onclick: () => map.easeTo({ center: [lon, lat] }) },
  ]);
});
map.on("click", (e) => {
  if (app.onMapClick && app.onMapClick(e) === true) return;
  closeSuggest();
  if (document.activeElement === input) input.blur();
});

/* ================================================================ menus, layers, settings */

function mainMenu(e) {
  menu(e, [
    { label: "Saved places", icon: "bookmark", onclick: () => app.go("/saved") },
    { label: "Trips and tracks", icon: "route", onclick: () => app.go("/tracks") },
    recorderMenuItem(),
    { label: "Measure distance", icon: "straighten", onclick: () => app.go("/measure") },
    { label: "Share my location", icon: "share", onclick: shareMyLocation },
    { label: "Import GPX or GeoJSON…", icon: "upload", onclick: async () => importFiles(await pickFiles({ accept: ".gpx,.geojson,.json,application/gpx+xml,application/geo+json,application/json" })) },
    "-",
    { label: "Map layers", icon: "layers", onclick: layersDialog },
    { label: "Settings", icon: "settings", onclick: () => openSettings("maps") },
    { label: "Free apps", icon: "apps", onclick: () => openSwitcher("maps") },
    matchMedia("(pointer: fine)").matches ? { label: "Keyboard shortcuts", icon: "keyboard", onclick: shortcutsHelp } : null,
  ]);
}

async function shareMyLocation() {
  try {
    const p = await app.locate();
    const url = app.placeUrl({ lat: p.lat, lon: p.lon, name: "My location" }).replace(/,\d+z\?/, ",17z?");
    shareOrCopy({ title: "My location", text: `I'm here (±${Math.round(p.accuracy || 0)} m)`, url });
  } catch {}
}

function layersDialog() {
  const cur = pref("layer");
  const opt = (id, icon) => {
    const L = LAYERS[id];
    return h("button.fm-layeropt" + (cur === id ? ".on" : ""), { type: "button", "aria-pressed": cur === id ? "true" : "false", onclick: () => { store.set("layer", id); closeTopDialog(); } },
      h("span.fm-layerimg", { dataset: { layer: id }, style: { backgroundImage: `url("${L.url.replace("{s}", "a").replace("{z}", "5").replace("{x}", "16").replace("{y}", "10").replace("{r}", "")}")` } }, ico(icon)), h("span", L.name));
  };
  const sw = (key, label) => {
    const i = h("input", { type: "checkbox", checked: pref(key), onchange: () => store.set(key, i.checked) });
    return h("label.fm-switchrow", h("span.grow", label), h("span.switch", i, h("i")));
  };
  dialog({ title: "Map layers", body: h("div.stack",
    h("div.fm-layergrid", opt("osm", "map"), opt("topo", "terrain"), opt("satellite", "satellite"), opt("dark", "moon"), opt("light", "sun")),
    sw("darkAuto", "Dark map when the theme is dark"),
    sw("showSaved", "Show saved places on the map")) });
}

extraSettings.maps = () => {
  const sel = (key, opts, onchange) => {
    const s = h("select.input", { onchange: () => { store.set(key, s.value); onchange && onchange(s.value); } }, opts.map(([v, l]) => h("option", { value: v, selected: pref(key) === v }, l)));
    return s;
  };
  const sw = (key, label, sub) => {
    const i = h("input", { type: "checkbox", checked: pref(key), onchange: () => store.set(key, i.checked) });
    return h("label.fm-switchrow", h("span.grow", h("span", label), sub ? h("span.muted.small.block", sub) : null), h("span.switch", i, h("i")));
  };
  const voiceSel = h("select.input", { "aria-label": "Voice", onchange: () => store.set("voiceName", voiceSel.value) });
  const fillVoices = () => {
    const vs = Voice.voices();
    const cur = pref("voiceName");
    clear(voiceSel).append(h("option", { value: "" }, "Automatic (English)"),
      ...vs.slice().sort((a, b) => (a.lang.startsWith("en") ? 0 : 1) - (b.lang.startsWith("en") ? 0 : 1) || a.name.localeCompare(b.name))
        .map((v) => h("option", { value: v.name, selected: v.name === cur }, `${v.name} (${v.lang})`)));
  };
  fillVoices();
  if (Voice.supported) speechSynthesis.addEventListener("voiceschanged", fillVoices, { once: true });
  return h("div.stack.fm-settings",
    h("div.fm-sec", "FreeMaps"),
    h("label.field", h("span", "Default map"), sel("layer", Object.values(LAYERS).map((l) => [l.id, l.name]))),
    sw("darkAuto", "Dark map with the dark theme", "Uses the dark map style when FreeCore is dark"),
    sw("showSaved", "Show saved places on the map"),
    sw("voice", "Voice guidance", Voice.supported ? "Spoken turn-by-turn instructions while navigating" : "Not supported by this browser"),
    Voice.supported ? h("div.field", h("span", "Voice"), h("div.row", voiceSel, h("button.btn.sm", { type: "button", onclick: () => Voice.speak("In 300 meters, turn left onto Main Street.", 2, true) }, "Test"))) : null,
    h("p.muted.small", "Routes come from the free OSRM servers run by FOSSGIS. They can't avoid tolls, motorways or ferries, so routes avoid nothing."),
    h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: () => { data.clearRecent(); toast("Search history cleared"); } }, "Clear search history"),
      h("button.btn.ghost.sm", { type: "button", onclick: clearTileCache }, "Clear saved map tiles")));
};
async function clearTileCache() {
  try { if ("caches" in window) await caches.delete("freemaps-runtime"); } catch {}
  map.clearTiles();
  toast("Saved map tiles cleared");
}

/* ================================================================ keyboard */

shortcut("/", "Search", (e) => { e.preventDefault(); app.focusSearch(); });
shortcut("+", "Zoom in", () => map.zoomIn());
shortcut("=", "", () => map.zoomIn());
shortcut("-", "Zoom out", () => map.zoomOut());
shortcut("arrowup", "Pan the map (arrow keys)", () => map.panBy(0, -120));
shortcut("arrowdown", "", () => map.panBy(0, 120));
shortcut("arrowleft", "", () => map.panBy(-120, 0));
shortcut("arrowright", "", () => map.panBy(120, 0));
shortcut("shift+arrowleft", "Rotate the map (Shift + ← / →)", () => map.easeTo({ bearing: map.bearing - 15, duration: 200 }));
shortcut("shift+arrowright", "", () => map.easeTo({ bearing: map.bearing + 15, duration: 200 }));
shortcut("n", "North up", () => { if (app.follow === "heading") app.follow = "follow"; map.resetNorth(); updateLocateBtn(); });
shortcut("l", "Show my location", () => locateCycle());
shortcut("d", "Directions", () => app.go("/directions"));
shortcut("m", "Measure distance", () => app.go("/measure"));
shortcut("s", "Saved places", () => app.go("/saved"));
shortcut("escape", "Close the panel", () => {
  if (document.querySelector(".menu")) return;
  if (root.dataset.nav) return;
  if (root.dataset.view !== "home") app.back();
});

/* ================================================================ files: drag & drop import */

addEventListener("dragover", (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); root.classList.add("dropping"); } });
addEventListener("dragleave", (e) => { if (e.target === document.documentElement || !e.relatedTarget) root.classList.remove("dropping"); });
addEventListener("drop", (e) => {
  root.classList.remove("dropping");
  if (!e.dataTransfer || !e.dataTransfer.files.length) return;
  e.preventDefault();
  importFiles([...e.dataTransfer.files]);
});

/* ================================================================ start */

router
  .add("/", () => homeView())
  .add("/search", searchView)
  .add("/place/:id", placeView)
  .add("/category/:id", categoryView)
  .add("/directions", directionsView)
  .add("/saved", savedView)
  .add("/saved/:list", savedListView)
  .add("/tracks", tracksView)
  .add("/track/:id", trackView)
  .add("/measure", measureView)
  .add("/:at", atView);

initRouteLayer();
initNavUI();
initSavedMarkers();
initRecorder();

// Incoming links: ?geo=geo:lat,lon?q=... (protocol handler / share target), ?q=text
(() => {
  const sp = new URLSearchParams(location.search);
  const geo = sp.get("geo"), q = sp.get("q") || [sp.get("text"), sp.get("url")].filter(Boolean).join(" ") || sp.get("title");
  if (!geo && !q) return;
  history.replaceState(null, "", location.pathname + location.hash);
  if (geo) {
    const raw = decodeURIComponent(geo).replace(/^geo:/i, "");
    const [coord, qs] = raw.split("?");
    const ll = parseLatLon(coord.split(";")[0]);
    const gq = new URLSearchParams(qs || "").get("q") || "";
    const named = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*(?:\((.*)\))?\s*$/.exec(gq);
    if (named) {
      const id = `pt:${(+named[1]).toFixed(6)},${(+named[2]).toFixed(6)}`;
      app.placeCache.set(id, { id, name: named[3] || "Shared place", lat: +named[1], lon: +named[2], address: "", type: "", icon: "place", tags: {}, shared: true });
      history.replaceState(null, "", `#/place/${enc(id)}`);
    } else if (gq) {
      if (ll && (ll.lat || ll.lon)) map.setView([ll.lon, ll.lat], 13);
      history.replaceState(null, "", "#/search?q=" + enc(gq));
    } else if (ll) {
      const id = `pt:${ll.lat.toFixed(6)},${ll.lon.toFixed(6)}`;
      history.replaceState(null, "", `#/place/${enc(id)}`);
    }
    return;
  }
  const ll = coordsFromText(q);
  history.replaceState(null, "", ll ? `#/place/${enc(`pt:${ll.lat.toFixed(6)},${ll.lon.toFixed(6)}`)}` : "#/search?q=" + enc(q));
})();

router.render();

// Show the blue dot straight away if location was allowed before.
permissionState().then((s) => {
  if (s !== "granted") return;
  Loc.start().then((p) => {
    if (!lastView && root.dataset.view === "home") { app.follow = "follow"; map.easeTo({ center: [p.lon, p.lat], zoom: 15, duration: 900 }); }
    updateLocateBtn();
  }).catch(() => updateLocateBtn());
});
