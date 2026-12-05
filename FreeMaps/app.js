// FreeMaps: free maps + voice turn-by-turn GPS. Part of the FreeCore suite.
import {
  h, clear, toast, dialog, menu, makeRouter, boot, openSettings, openSwitcher, extraSettings, settings, fmt,
  shortcut, shareOrCopy, pickFiles, debounce, shortcutsHelp, closeTopDialog,
  device, haptic, gamepadMap, persistStorage, storageInfo, confirmDialog, registerCommand,
  sendToMessenger, isPicking, returnCard,
} from "../core/core.js";
import { placeCard, meetCard, placeFromLink, placeActions } from "./msgcard.js";
import { initLiveLayer, liveView, shareLiveDialog, shareSession } from "./liveloc.js";
import { MapView, LAYERS, OVERLAYS } from "./map.js";
import { mi } from "./icons.js";
import * as api from "./api.js";
import * as data from "./data.js";
import { Loc, permissionState } from "./location.js";
import { Voice } from "./nav.js";
import { parseLatLon, haversine, formatLatLon, angleDiff, normDeg, isOpenNow, formatHours, coordsFromText, parsePlusCode, olcEncode, openStatusText } from "./geo.js";
import { app, ico, ibtn, btn, header, errorBox, loadingBox, copyText, pinMarker, poiMarker, isMobile, distText } from "./ui.js";
import { directionsView, setDirections, initRouteLayer } from "./directions.js";
import { initNavUI } from "./navui.js";
import { savedView, savedListView, saveDialog, initSavedMarkers, homeWorkRow, openKind } from "./saved.js";
import { tracksView, trackView, importFiles, initRecorder, recorderMenuItem } from "./tracks.js";
import { weatherView } from "./weather.js";
import { placeExtras } from "./placeinfo.js";
import { initRadar, toggleRadar, radarOn } from "./radar.js";
import { initEvents, toggleEvents, eventsOn, eventsView, eventView } from "./events.js";
import { initBikes, toggleBikes, bikesOn, bikesView } from "./bikes.js";
import { initISS, toggleISS, issOn, issView } from "./iss.js";
import { initDraw, drawView, exportPNG } from "./draw.js";
import { sharePlace, shareMyLocation } from "./share.js";
import { guideView } from "./travel.js";
import { speakPlace, describeCentre } from "./access.js";
import { initCommute, commuteStrip, commuteView } from "./commute.js";
import "./terrain.js"; // registers the contour, slope and relief overlays
import { SLOPE_BANDS, elevationAt } from "./terrain.js";
import { initOffline, offlineView, offlineSummary } from "./offline.js";
import { notesBox, notesView } from "./notes.js";
import { initParking, parkingBox, clearParkingExtras } from "./parking.js";
import { activitiesView, initHeatmap, toggleHeatmap } from "./fitness.js";
import { listShareView } from "./saved.js";
import { etaView, camerasWanted } from "./navextra.js";
import { ohWeek } from "./oh.js";
import { sunMinutes } from "./geo.js";
import { parseAnyCoord } from "./coords.js";
import { fitPadding } from "./viewlogic.js";
import { filterPlaces, plugsIn, evSummary, evInfo } from "./filters.js";
import { initTrails, toggleTrails, trailsOn, trailChips, trailFacts } from "./trails.js";
import { initWikiLayer, toggleWiki, wikiOn } from "./wikilayer.js";
import { checkinView, initCheckin, checkinActive, compose as checkinCompose } from "./checkin.js";
import { distinctType, placeSub } from "./placename.js";
import { cleanIf } from "../core/clean.js";
import { hideAdultPlaces } from "./cleanview.js";
import { placesView, importPlacesFlow } from "./saved.js";
import { indoorWorthy } from "./levels.js";
// Round 7: free drive, saved map views, nearby reminders, trip cost.
import { viewsDialog, saveCurrentView } from "./mapviews.js";
import { initReminders, addReminder, remindersDialog } from "./reminders.js";
import { costDialog } from "./tripcost.js";
import { cleanTags, phoneList, webHref, webLabel, mailHref, wikipediaRef, wikidataHref, latLon, parseAtPath, osmRef, text, zoomLevel, parseGeoParam } from "./safe.js";
// Screens opened from the menu load on first use (smaller first load).
// The router awaits the view function, so a lazy view is just an async one.
const lazyView = (load, name) => async (params, query, isCurrent) => (await load())[name](params, query, isCurrent);
const measureView = lazyView(() => import("./measure.js"), "measureView");
const reachView = lazyView(() => import("./reach.js"), "reachView");
const hikeView = lazyView(() => import("./hike.js"), "hikeView");
const skyView = lazyView(() => import("./sky.js"), "skyView");
const quizView = lazyView(() => import("./quiz.js"), "quizView");
const compassView = lazyView(() => import("./compass.js"), "compassView");
const coordsView = lazyView(() => import("./compass.js"), "coordsView");
const waybackView = lazyView(() => import("./wayback.js"), "waybackView");
const sosView = lazyView(() => import("./sos.js"), "sosView");
const freeDriveView = lazyView(() => import("./freedrive.js"), "freeDriveView");
// Floors & entrances: its map layer only draws while that screen is open, so it's set up on first use.
let indoorMod = null;
const loadIndoor = () => (indoorMod ||= import("./indoor.js").then((m) => { m.initIndoor(); return m; }));
const indoorView = lazyView(loadIndoor, "indoorView");
const openIndoor = (p) => loadIndoor().then((m) => m.openIndoor(p));

const store = data.store;
const enc = encodeURIComponent;
app.store = store;
app.placeCache = new Map();

/* ================================================================ settings */

const DEF = { layer: "osm", darkAuto: true, voice: true, voiceName: "", showSaved: true, overlays: [], northLock: false, nightAuto: true, driveMode: "auto", contrastAuto: true, bigLabels: false, speedCams: false, heatmap: false, voiceVerbosity: "full", voiceRate: 1, autoRecord: false };
const pref = (k) => store.get(k, DEF[k]);
Voice.enabled = pref("voice");
Voice.voiceName = pref("voiceName");
store.on("voice", (v) => { Voice.enabled = v; });
store.on("voiceName", (v) => { Voice.voiceName = v; });
Voice.rate = +pref("voiceRate") || 1;
store.on("voiceRate", (v) => { Voice.rate = +v || 1; });

const darkMQ = matchMedia("(prefers-color-scheme: dark)");
function isDarkTheme() {
  const t = settings.get("theme");
  return t === "dark" || t === "black" || (t === "auto" && darkMQ.matches);
}
let nightMap = false; // navigation after sunset
function effectiveLayer() {
  const l = pref("layer");
  // Low vision: the suite's High contrast theme also switches the street map to the high-contrast style.
  if (pref("contrastAuto") && settings.get("theme") === "contrast" && (l === "osm" || l === "light" || l === "dark")) return "contrast";
  if ((nightMap || (pref("darkAuto") && isDarkTheme())) && (l === "osm" || l === "light")) return "dark";
  return LAYERS[l] ? l : "osm";
}
// Overlays the user turned on (hillshade is skipped on low-end devices).
const effectiveOverlays = () => pref("overlays").filter((id) => OVERLAYS[id] && !(device.lowEnd && OVERLAYS[id].heavy));

/* ================================================================ layout */

boot("maps");
document.documentElement.dataset.app = "maps";

const root = h("div.fm#app", { dataset: { view: "home" } });
// data-nav="off": TV / gamepad spatial navigation leaves the arrow keys to the map while it has focus.
const mapEl = h("div.fm-mapbox", { dataset: { nav: "off" } });
const input = h("input.fm-input", {
  type: "search", placeholder: "Search places, addresses, coordinates", autocomplete: "off", spellcheck: false, enterkeyhint: "search",
  "aria-label": "Search places", role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": "fm-suggest",
});
const clearBtn = ibtn("close", "Clear search", () => { input.value = ""; input.focus(); renderSuggest(); }, "fm-clear");
clearBtn.hidden = true;
// Voice search (Web Speech API) where the browser has it.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const micBtn = SR ? ibtn("mic", "Search by voice", () => voiceSearch(), "fm-mic") : null;
const searchForm = h("form.fm-search", { role: "search", onsubmit: (e) => { e.preventDefault(); submitSearch(); } },
  ibtn("menu", "Menu", (e) => mainMenu(e)),
  input, clearBtn, micBtn,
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

// Ignore a saved view that is damaged (or from an older format): a NaN centre would stick.
const lastView = ((v) => v && isFinite(v.lon) && isFinite(v.lat) && Math.abs(v.lat) <= 85.06 && isFinite(v.z) ? v : null)(store.get("view", null));
const map = new MapView(mapEl, {
  center: lastView ? [lastView.lon, lastView.lat] : [10, 30],
  zoom: lastView ? lastView.z : 2.3,
  bearing: lastView ? lastView.b || 0 : 0,
  layer: effectiveLayer(),
});
app.map = map;
map.units = () => settings.get("units");
map.lowEnd = device.lowEnd;
map.rotatable = !pref("northLock");
map.setOverlays(effectiveOverlays());
// Large map labels: the base map is drawn one zoom level lower and scaled up.
map.bigLabels = pref("bigLabels");
store.on("bigLabels", (v) => { map.bigLabels = !!v; map.clearTiles(); map.redraw(); });
addEventListener("fc:device", () => {
  if (map.lowEnd !== device.lowEnd) { map.lowEnd = device.lowEnd; map.setOverlays(effectiveOverlays()); map.resize(); }
  setTimeout(() => map.resize(), 50);
});
store.on("overlays", () => map.setOverlays(effectiveOverlays()));
store.on("northLock", (v) => { map.rotatable = !v; if (v) { map.resetNorth(); if (app.follow === "heading") { app.follow = "follow"; updateLocateBtn(); } } });
app.setNightMap = (on) => { nightMap = on; refreshTheme(); };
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
store.on("contrastAuto", refreshTheme);
app.refreshTheme = refreshTheme;

let saveViewT;
map.on("moveend", () => {
  clearTimeout(saveViewT);
  saveViewT = setTimeout(() => {
    const [lon, lat] = map.getCenter();
    store.set("view", { lon, lat, z: +map.zoom.toFixed(2), b: Math.round(map.bearing) });
    if (root.dataset.view === "home") history.replaceState(history.state, "", "#" + homePath());
  }, 250);
});
map.on("failover", ({ to }) => toast(`The map server isn't answering. Switched to the backup server (${/openstreetmap\.de/.test(to.url) ? "OSM Germany" : "OpenStreetMap"}).`, { id: "tile-failover" }));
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
// Moving the camera to something on purpose (a place, a route, a floor plan)
// ends "follow my location"; otherwise the follow camera drags the map back to
// the blue dot as soon as the animation ends. Navigation keeps its own camera.
const endFollow = () => {
  if (app.follow !== "follow" && app.follow !== "heading") return;
  app.follow = "off"; updateLocateBtn(); app.onFollowChange && app.onFollowChange();
};
app.fitBounds = (bbox, maxZoom = 17) => {
  if (!bbox) return;
  endFollow();
  const [w, s, e, n] = bbox;
  if (Math.abs(e - w) < 1e-6 && Math.abs(n - s) < 1e-6) { app.focus(w, s, Math.min(maxZoom, 17)); return; }
  map.fitBounds(bbox, { padding: fitPadding(app.padding(), { mobile: isMobile() }), maxZoom });
};
// Centres a point in the visible part of the map.
app.focus = (lon, lat, zoom, opts = {}) => {
  endFollow();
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
// Focus management: when a screen replaces the one that had keyboard focus
// (the focused button is gone), move focus to the new screen's heading so
// keyboard and screen-reader users land in the new content, not on <body>.
{
  const render = router.render;
  router.render = async () => {
    const a = document.activeElement;
    const had = a && a !== document.body && body.contains(a);
    await render();
    const now = document.activeElement;
    if (!had || (now && now !== document.body && now.isConnected)) return;
    const head = body.querySelector("h1, h2, [role=heading]");
    if (!head) return;
    if (!head.hasAttribute("tabindex")) head.setAttribute("tabindex", "-1");
    head.focus({ preventScroll: true });
  };
}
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
  // Reduced motion: the dot (and a following camera) jumps to each fix instead of gliding.
  if (!cur || haversine([cur.lon, cur.lat], [lon, lat]) > 300 || document.documentElement.hasAttribute("data-reducemotion")) { gps.disp = gps.from = gps.to = { lon, lat }; gps.t0 = now - gps.dur; }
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
// TV / controller: focus the map so the D-pad pans it (Enter = what's here, Back = leave).
const panBtn = h("button.icon-btn.fm-ctl.fm-panbtn", { type: "button", title: "Move the map with the arrows", "aria-label": "Move the map with the arrow keys", onclick: () => focusMap(), html: mi("pan") });
controls.append(panBtn, layersBtn, compassBtn, h("div.fm-zoomgrp", zoomIn, zoomOut), locateBtn);
// Crosshair + hint shown while the map has keyboard focus.
const crosshair = h("div.fm-crosshair", { "aria-hidden": "true" });
const mapHint = h("div.fm-maphint", { "aria-hidden": "true" }, "Arrows move · + − zoom · Enter: what's here · Back: done");
mapEl.append(crosshair, mapHint);
function focusMap() { mapEl.focus({ preventScroll: true }); root.classList.add("mapfocus"); }
mapEl.addEventListener("focus", () => { if (device.input !== "mouse" && device.input !== "touch") root.classList.add("mapfocus"); });
mapEl.addEventListener("blur", () => root.classList.remove("mapfocus"));
mapEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); const [lon, lat] = map.getCenter(); if (app.onMapEnter && app.onMapEnter(lon, lat)) return; whatsHere(lon, lat); }
  else if (e.key === "Escape" || e.key === "GoBack" || e.key === "BrowserBack" || e.keyCode === 10009 || e.keyCode === 461) {
    if (root.dataset.view === "home" || device.form === "tv" || device.input === "gamepad") { e.preventDefault(); e.stopPropagation(); panBtn.offsetParent ? panBtn.focus() : mapEl.blur(); }
  }
});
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
    if (pref("northLock")) { toast("North is locked up. Turn it off in Map layers to follow your heading."); return; }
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
    h("span.meta", h("span.title", cleanIf(r.name)), h("span.sub", cleanIf(placeSub(r)))),
    r.dist != null ? h("span.muted.small", distText(r.dist)) : null),
  onRemove ? ibtn("close", "Remove from history", onRemove, "sm") : null);

let sugSeq = 0;
async function renderSuggest(list) {
  const seq = ++sugSeq;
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
    const qs = store.get("recentQ", []).slice(0, 4);
    if (!items.length && !recent.length && !qs.length) { closeSuggest(); return; }
    items.forEach((it) => { suggestEl.append(recentRow(it)); sugItems.push(it); });
    if (qs.length) suggestEl.append(h("div.fm-recentq.chips", qs.map((q) => h("button.chip", { type: "button", onclick: () => { input.value = q; submitSearch(); } }, ico("search"), q))));
    if (recent.length) suggestEl.append(h("div.fm-sughead", h("span", "Recent"), h("button.linkbtn", { type: "button", onclick: () => { data.clearRecent(); renderSuggest(); } }, "Clear")));
    recent.forEach((r) => { suggestEl.append(recentRow(r, () => { data.removeRecent(r.id); renderSuggest(); })); sugItems.push(r); });
    openSuggest();
    return;
  }
  const ll = parseLatLon(q) || parsePlusCode(q, map.getCenter()) || anyCoord(q, true);
  if (ll) {
    const it = { id: `pt:${ll.lat.toFixed(6)},${ll.lon.toFixed(6)}`, name: ll.code ? ll.code : ll.format ? q.toUpperCase() : formatLatLon(ll.lat, ll.lon), address: ll.code ? "Plus Code · " + formatLatLon(ll.lat, ll.lon) : ll.format ? ll.format + " · " + formatLatLon(ll.lat, ll.lon) : "Go to these coordinates", lat: ll.lat, lon: ll.lon, icon: "place", coord: true };
    suggestEl.append(recentRow(it)); sugItems.push(it);
  }
  // Saved places and downloaded offline areas match instantly, even with no network.
  const local = q.length >= 2 && app.searchOffline ? await app.searchOffline(q, Loc.last ? [Loc.last.lon, Loc.last.lat] : map.getCenter()).catch(() => []) : [];
  if (seq !== sugSeq || input.value.trim() !== q) return;
  for (const p of local.slice(0, list && !list.error && list.length ? 3 : 8)) { const it = { ...p, address: [p.local, p.address || p.type].filter(Boolean).join(" · ") }; app.placeCache.set(it.id, it); suggestEl.append(recentRow(it)); sugItems.push(it); }
  if (list && list.error) suggestEl.append(h("div.fm-sugnote", list.error));
  else if (list) {
    const [clon, clat] = Loc.last ? [Loc.last.lon, Loc.last.lat] : map.getCenter();
    const vis = hideAdultPlaces(list);
    for (const p of vis) { p.dist = haversine([clon, clat], [p.lon, p.lat]); suggestEl.append(recentRow(p)); sugItems.push(p); }
    if (!vis.length && !ll && !local.length) suggestEl.append(h("div.fm-sugnote", "No suggestions. Press Enter to search everywhere."));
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
  if (q.length < 2 || parseLatLon(q) || parsePlusCode(q, map.getCenter()) || anyCoord(q, false)) { renderSuggest([]); return; }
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
  const ll = parseLatLon(q) || parsePlusCode(q, map.getCenter()) || anyCoord(q, false);
  if (ll) { app.go(`/place/${enc(`pt:${ll.lat.toFixed(6)},${ll.lon.toFixed(6)}`)}`); return; }
  addRecentQuery(q);
  app.go("/search?q=" + enc(q));
}
// MGRS, UTM, DMS, geohash (with a "geohash:" prefix) and Maidenhead in the search box.
// loose=false: only formats that can't be mistaken for a word or postcode (no Maidenhead) jump straight there.
function anyCoord(q, loose) {
  const r = parseAnyCoord(q, map.getCenter());
  if (!r) return null;
  if (r.format === "Geohash" && !q.includes(":")) return null;
  if (!loose && r.format === "Maidenhead") return null;
  return r;
}
// Recent free-text searches (kept next to recently opened places).
function addRecentQuery(q) { store.update("recentQ", [], (l) => [q, ...l.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 8)); }

// Voice search: speak a place or address; the result fills the search box and runs.
let recog = null;
function voiceSearch() {
  if (!SR) return;
  if (recog) { recog.abort(); return; }
  recog = new SR();
  recog.lang = navigator.language || "en-US";
  recog.interimResults = true;
  recog.maxAlternatives = 1;
  micBtn.classList.add("on", "listening");
  input.placeholder = "Listening…";
  haptic("tap");
  recog.onresult = (e) => {
    const r = e.results[e.results.length - 1];
    input.value = r[0].transcript; clearBtn.hidden = !input.value;
    if (r.isFinal) { recog.stop(); submitSearch(); }
  };
  recog.onerror = (e) => { if (e.error === "not-allowed" || e.error === "service-not-allowed") toast("Microphone access is blocked for this site."); else if (e.error !== "aborted" && e.error !== "no-speech") toast("Voice search didn't work: " + e.error); };
  recog.onend = () => { recog = null; micBtn.classList.remove("on", "listening"); input.placeholder = "Search places, addresses, coordinates"; };
  try { recog.start(); } catch { recog = null; micBtn.classList.remove("on", "listening"); }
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
  return `${base}#/@${(+p.lat).toFixed(6)},${(+p.lon).toFixed(6)},${z}z?q=${enc(text(p.name, 200))}${osmRef(p.osm) ? "&osm=" + p.osm : ""}`;
};
app.osmUrl = (p) => {
  if (osmRef(p.osm)) return `https://www.openstreetmap.org/${{ N: "node", W: "way", R: "relation" }[p.osm[0]]}/${p.osm.slice(1)}`;
  return `https://www.openstreetmap.org/?mlat=${(+p.lat).toFixed(6)}&mlon=${(+p.lon).toFixed(6)}#map=18/${(+p.lat).toFixed(6)}/${(+p.lon).toFixed(6)}`;
};
// FreeMessenger cards (msgcard.js). A dropped pin is sent as "Meet here".
// In pick mode (FreeMessenger opened FreeMaps to choose a place) the same
// buttons hand the card back to the chat instead of opening a new one.
const cardZoom = () => Math.max(15, Math.round(map.zoom));
app.placeCard = (p) => (p.pin ? meetCard({ lat: p.lat, lon: p.lon, z: cardZoom(), near: p.address || p.title })
  : placeCard({ name: p.name, address: p.address, lat: p.lat, lon: p.lon, z: cardZoom(), osm: p.osm }));
app.sendLabel = (what = "") => (isPicking() ? `Send ${what}to chat` : `Send ${what}in FreeMessenger`);
app.sendCard = (card) => {
  if (!card) { toast("This place can't be sent: its position isn't valid."); return; }
  if (isPicking()) { if (!returnCard(card)) toast("Couldn't hand this back to FreeMessenger."); return; }
  sendToMessenger({ card });
};
// Live location in a chat (liveloc.js): the place sheet, menus and navigation use this.
app.shareLive = () => shareLiveDialog();
app.shareLiveLabel = () => (shareSession() ? "Sharing live location… (stop)" : isPicking() ? "Share live location: send to chat" : "Share live location in a chat");
app.geoUrl = (p) => `geo:${(+p.lat).toFixed(6)},${(+p.lon).toFixed(6)}?q=${(+p.lat).toFixed(6)},${(+p.lon).toFixed(6)}(${enc(text(p.name, 200) || "Place")})`;
app.distanceFromMe = (lon, lat) => (Loc.last ? haversine([Loc.last.lon, Loc.last.lat], [lon, lat]) : null);
// The last GPS fix if it's recent (10 min), else null.
app.lastPos = () => (Loc.last && (Date.now() - Loc.last.timestamp < 600000 || Loc.last.simulated) ? Loc.last : null);
app.setDirections = (o) => setDirections(o);

/* ================================================================ views */

// Home: map only (desktop), quick actions in a small sheet (phones).
function homeView() {
  app.view("home", "peek", { peek: 176 });
  app.setSearchText("");
  const quick = h("div.fm-quick",
    quickBtn("directions", "Directions", () => app.go("/directions")),
    quickBtn("bookmark", "Saved", () => app.go("/saved")),
    quickBtn("route", "Trips", () => app.go("/tracks")),
    quickBtn("cloud", "Weather", () => openWeatherHere()),
    quickBtn("bus", "Transit", () => app.go("/category/transit")),
    quickBtn("reach", "How far", () => openReachHere()),
    quickBtn("parking", app.parking() ? "My car" : "Park here", () => app.parking() ? openParking() : saveParking()),
    quickBtn("straighten", "Measure", () => app.go("/measure")),
    quickBtn("radar", "Rain radar", (e) => { const b = e.currentTarget; toggleRadar().catch(() => {}).then(() => { b.classList.toggle("on", radarOn()); b.setAttribute("aria-pressed", String(radarOn())); }); }, radarOn()),
    quickBtn("bike", "Bike share", () => app.go("/bikes")),
    quickBtn("hike", "Plan hike", () => app.go("/hike")),
    quickBtn("edit", "Draw", () => app.go("/draw")),
    quickBtn("offline", "Offline maps", () => app.go("/offline")),
    quickBtn("compass", "Compass", () => app.go("/compass")),
    quickBtn("run", "Activities", () => app.go("/activities")),
    quickBtn("checkin", "Check-in", () => app.go("/checkin"), checkinActive() || null),
    quickBtn("sos", "SOS", () => app.go("/sos")));
  const more = h("div.chips.fm-explore", { role: "toolbar", "aria-label": "Explore" },
    h("button.chip", { type: "button", onclick: () => app.go("/events") }, ico("quake"), "Natural events"),
    h("button.chip", { type: "button", onclick: () => openAtCentre("/sky") }, ico("sun"), "Sun & moon"),
    h("button.chip", { type: "button", onclick: () => openAtCentre("/guide") }, ico("guide"), "Travel guide"),
    h("button.chip", { type: "button", onclick: () => app.go("/iss") }, ico("iss"), "Space station"),
    h("button.chip", { type: "button", onclick: () => app.go("/quiz") }, ico("quiz"), "Geo quiz"),
    h("button.chip", { type: "button", onclick: () => app.go("/wayback") }, ico("history"), "Time machine"),
    h("button.chip", { type: "button", onclick: () => toggleOverlay("contours") }, ico("terrain"), "Contours"),
    h("button.chip", { type: "button", onclick: () => app.go("/notes") }, ico("star"), "My ratings"),
    h("button.chip" + (trailsOn() ? ".on" : ""), { type: "button", "aria-pressed": String(trailsOn()), onclick: (e) => { toggleTrails("hike"); e.currentTarget.classList.toggle("on", trailsOn()); e.currentTarget.setAttribute("aria-pressed", String(trailsOn())); } }, ico("hike"), "Trail grades"),
    h("button.chip" + (wikiOn() ? ".on" : ""), { type: "button", "aria-pressed": String(wikiOn()), onclick: (e) => { toggleWiki(); e.currentTarget.classList.toggle("on", wikiOn()); e.currentTarget.setAttribute("aria-pressed", String(wikiOn())); } }, ico("article"), "Wikipedia"));
  const recent = data.getRecent().slice(0, 6);
  const car = app.parking();
  const node = h("div.fm-home",
    h("div.fm-drag.fm-homehead", h("h2", "Explore"), h("span.muted.small", device.form === "tv" ? "Use the arrow buttons to move around" : device.input === "touch" ? "Long-press the map for what's there" : "Right-click the map for more")),
    quick, more,
    car ? h("div.fm-hw", h("div.fm-hwcard.wide", h("button.fm-hwmain", { type: "button", onclick: openParking }, h("span.fm-qic", ico("parking")),
      h("span.meta", h("span.title", "Your parked car"), h("span.sub", `Parked ${fmt.ago(car.t)}${app.distanceFromMe(car.lon, car.lat) != null ? " · " + distText(app.distanceFromMe(car.lon, car.lat)) + " away" : ""}`))),
      ibtn("walk", "Walk to your car", () => setDirections({ to: { name: "Parked car", lat: car.lat, lon: car.lon, id: "parking" }, mode: "foot" }), "accent sm"))) : null,
    h("div.fm-hw.fm-hwslot"),
    commuteStrip(),
    recent.length ? h("div.fm-sec", "Recent") : null,
    recent.length ? h("div.list", recent.map((r) => h("button.item", { type: "button", onclick: () => app.openPlace(r) },
      h("span.thumb", ico("history")), h("span.meta", h("span.title", cleanIf(r.name)), h("span.sub", cleanIf(r.address || r.type || "")))))) : null);
  homeWorkRow().then((row) => node.querySelector(".fm-hwslot")?.replaceWith(row)).catch(() => node.querySelector(".fm-hwslot")?.remove());
  return node;
}
const quickBtn = (icon, label, onclick, on) => h("button.fm-qbtn" + (on ? ".on" : ""), { type: "button", onclick, "aria-pressed": on == null ? null : String(!!on) }, h("span.fm-qic", ico(icon)), h("span", label));
// Opens a point-based view (#/sky, #/guide...) at your location if it's on screen, else the map centre.
function openAtCentre(path, extra = "") {
  const me = app.lastPos();
  const p = me && app.inView(me.lon, me.lat) ? [me.lon, me.lat] : map.getCenter();
  app.go(`${path}?lat=${p[1].toFixed(5)}&lon=${p[0].toFixed(5)}${extra}`);
}
app.openAtCentre = openAtCentre;

function atView(params, query, isCurrent) {
  // Coordinates, zoom and bearing from a link are checked (finite, on Earth); anything else opens the home view.
  // (msgcard.js placeFromLink: the same parsing the FreeMessenger card tests run.)
  const at = placeFromLink(params.at, query);
  if (!at) return homeView();
  const { lat, lon, z, b, osm, q } = at;
  if (q || osm) {
    // Shared place link: open the place sheet.
    const id = osm ? "osm:" + osm : `pt:${lat.toFixed(6)},${lon.toFixed(6)}`;
    const p = app.placeCache.get(id) || { id, name: q || "Shared place", lat, lon, osm, address: "", type: "", icon: "place", tags: {}, shared: true };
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
  const area = query.area === "1";
  app.view("search", "half");
  app.setSearchText(q);
  const list = h("div.fm-results", { "aria-live": "polite" }, loadingBox("Searching…"));
  const areaBtn = h("button.btn.ghost.sm.fm-areabtn", { type: "button", hidden: true, onclick: () => app.replace("/search?q=" + enc(q) + "&area=1") }, ico("search"), "Search this area");
  const node = h("div", header(area ? `“${q}” in this area` : `Results for “${q}”`, { onClose: () => app.home() }), areaBtn, list);
  const ctl = new AbortController();
  app.onLeave(() => ctl.abort());
  // After the map is moved away from the results, offer to search the new area.
  let fittedAt = null;
  const offMove = map.on("moveend", () => { if (fittedAt && isCurrent() && Date.now() - fittedAt > 1200) areaBtn.hidden = false; });
  app.onLeave(offMove);
  const savedSection = (local) => local.length ? h("div.fm-savedhits", h("div.fm-sec", "Your saved places"), h("div.list", local.slice(0, 5).map((p) => {
    app.placeCache.set(p.id, p);
    return h("button.item", { type: "button", onclick: () => app.openPlace(p, { recent: true }) }, h("span.thumb", ico(p.icon || "bookmark")), h("span.meta", h("span.title", cleanIf(p.name)), h("span.sub", cleanIf([p.local, p.address].filter(Boolean).join(" · ")))));
  }))) : null;
  const run = async () => {
    clear(list).append(loadingBox("Searching…"));
    // Saved places and offline areas first: instant, and they work with no network.
    const local = app.searchOffline ? await app.searchOffline(q, Loc.last ? [Loc.last.lon, Loc.last.lat] : map.getCenter()).catch(() => []) : [];
    if (!isCurrent()) return;
    try {
      const b = map.getBounds();
      const res = hideAdultPlaces(await api.search(q, { viewbox: b, bounded: area, signal: ctl.signal }));
      if (!isCurrent()) return;
      clear(list);
      if (!res.length) {
        list.append(savedSection(local), h("div.empty", ico("search"), h("h3", area ? "Nothing found in this area" : "Nothing found"), h("p", area ? "Zoom out or move the map, or search everywhere." : "Check the spelling, or try a nearby town or ZIP code."),
          area ? h("button.btn.sm", { type: "button", onclick: () => app.replace("/search?q=" + enc(q)) }, "Search everywhere") : null));
        return;
      }
      res.forEach((p) => app.placeCache.set(p.id, p));
      if (res.length === 1 && !local.length) { app.openPlace(res[0], { recent: true, replace: true }); return; }
      const me = Loc.last ? [Loc.last.lon, Loc.last.lat] : null;
      list.append(savedSection(local), h("div.fm-sec", `${res.length} result${res.length === 1 ? "" : "s"}`), h("div.list", res.map((p) => {
        const mk = poiMarker(p.icon, { title: cleanIf(p.name), onclick: () => app.openPlace(p, { recent: true }) });
        app.addViewMarker({ lon: p.lon, lat: p.lat, el: mk });
        return h("button.item", { type: "button", onclick: () => app.openPlace(p, { recent: true }), onmouseenter: () => mk.classList.add("hl"), onmouseleave: () => mk.classList.remove("hl"),
          onfocus: () => mk.classList.add("hl"), onblur: () => mk.classList.remove("hl") },
          h("span.thumb", ico(p.icon)), h("span.meta", h("span.title", cleanIf(p.name)), h("span.sub", cleanIf([distinctType(p), p.address].filter(Boolean).join(" · ")))),
          me ? h("span.muted.small", distText(haversine(me, [p.lon, p.lat]))) : null);
      })));
      if (!area) {
        const lons = res.map((p) => p.lon), lats = res.map((p) => p.lat);
        app.fitBounds([Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)], 15);
      }
      fittedAt = Date.now();
    } catch (e) {
      if (e.name === "AbortError" || !isCurrent()) return;
      clear(list).append(savedSection(local), errorBox(e.message + (local.length ? " Your saved places above still work offline." : ""), run));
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
    if (ll) p = { id, name: text(query.name, 200) || "Dropped pin", lat: ll.lat, lon: ll.lon, address: "", type: "", icon: "place", tags: {}, pin: !text(query.name, 200) };
  }
  if (!p && id.startsWith("saved:")) {
    const node = h("div", loadingBox());
    data.getPlaces().then((all) => {
      const s = all.find((x) => "saved:" + x.id === id);
      if (!isCurrent()) return;
      if (!s) { clear(node).append(header("Place"), errorBox("This saved place no longer exists.")); return; }
      app.placeCache.set(id, { ...s, id, savedId: s.id, tags: s.tags || {} });
      router.render();
    }).catch((e) => { if (isCurrent()) clear(node).append(header("Place", { onClose: app.back }), errorBox("Couldn't read your saved places. " + (e.message || ""))); });
    app.view("place", "half");
    return node;
  }
  const qll = !p ? latLon(query.lat, query.lon) : null;
  if (!p && qll) {
    p = { id, name: text(query.name, 200) || "Place", lat: qll.lat, lon: qll.lon, address: "", type: "", icon: "place", tags: {},
      osm: id.startsWith("osm:") ? osmRef(id.slice(4)) : null };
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
  const z = query.z ? zoomLevel(query.z, null) : null;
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
  state.extras = placeExtras(p); // weather, Wikipedia, photos, street-level, departures
  state.notes = p.parking ? null : notesBox(p); // your stars, "been here" and private notes
  state.park = p.parking ? parkingBox() : null;
  // Ground height from the open terrain tiles (no extra request when they are cached).
  if (!(p.tags && p.tags.ele)) elevationAt(+p.lon, +p.lat, 14).then((e) => { if (e != null && isFinite(e)) { state.ground = e; render(); } }).catch(() => {});
  render();
  const loadSaved = () => data.findSaved(p).then((s) => { state.saved = s; render(); }).catch(() => {});
  loadSaved();
  const offData = data.onData((w) => { if (w === "places") loadSaved(); });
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

// 12- or 24-hour clock, following the browser's locale.
const H12 = (() => { try { return !!new Intl.DateTimeFormat([], { hour: "numeric" }).resolvedOptions().hour12; } catch { return false; } })();
function renderPlace(p, state, rerender) {
  const dist = app.distanceFromMe(p.lon, p.lat);
  // Tags come from map data anyone can edit (or a restored backup): strings only, and links are checked below.
  const t = cleanTags(p.tags);
  const title = cleanIf(p.pin ? (p.title ? p.title : "Dropped pin") : p.name);
  const sub = cleanIf([p.pin ? "Dropped pin" : distinctType(p), dist != null ? distText(dist) + " away" : null].filter(Boolean).join(" · "));
  const saved = state.saved && state.saved.length;
  const sunFor = sunMinutes(+p.lat, +p.lon);
  const open = t.opening_hours ? isOpenNow(t.opening_hours, new Date(), { sunFor }) : null;
  const status = t.opening_hours ? openStatusText(t.opening_hours, new Date(), { sunFor, h12: H12 }) : null;
  const week = t.opening_hours ? ohWeek(t.opening_hours, new Date(), { sunFor, h12: H12 }) : null;
  const rows = [];
  const row = (icon, content, action) => rows.push(h("div.fm-row", ico(icon), h("div.grow", content), action || null));
  if (p.address) row("place", cleanIf(p.address), ibtn("copy", "Copy address", () => copyText(p.address, "Address copied"), "sm"));
  const coords = formatLatLon(p.lat, p.lon);
  const plus = olcEncode(p.lat, p.lon);
  row("myLocation", h("div", h("span.mono", coords), h("div.muted.small.mono", plus)), ibtn("copy", "Copy coordinates", (e) => menu(e, [
    { label: "Copy " + coords, icon: "copy", onclick: () => copyText(coords, "Coordinates copied") },
    { label: "Copy Plus Code " + plus, icon: "copy", onclick: () => copyText(plus, "Plus Code copied") },
    { label: "All formats (UTM, MGRS, DMS…)", icon: "coords", onclick: () => app.go(`/coords?lat=${(+p.lat).toFixed(6)}&lon=${(+p.lon).toFixed(6)}`) },
    { label: "Copy link to this place", icon: "link", onclick: () => copyText(app.placeUrl(p), "Link copied") },
  ]), "sm"));
  if (t.opening_hours) row("timer", h("div",
    status ? h("b", { class: status.open == null ? "" : status.open ? (status.soon ? "warn-text" : "ok-text") : "danger-text" }, status.text + (status.maybe ? " (holidays may differ)" : ""))
      : open != null ? h("b", { class: open ? "ok-text" : "danger-text" }, open ? "Open now" : "Closed now") : null,
    week ? h("table.fm-week", { "aria-label": "Opening hours this week" }, h("tbody", week.map((d) => h("tr" + (d.today ? ".today" : "") + (d.closed ? ".closed" : ""), h("th", { scope: "row" }, d.day), h("td", d.text)))))
      : h("div.fm-hours", formatHours(t.opening_hours).map((l) => h("div", l))),
    week ? h("details.fm-ohraw", h("summary.small.muted", "As written on OpenStreetMap"), h("div.fm-hours", formatHours(t.opening_hours).map((l) => h("div", l)))) : null));
  // Phone numbers become tel: links (digits only), websites http(s) only, e-mail one plain address.
  const phones = phoneList(t.phone || t["contact:phone"]);
  if (phones.length) row("phone", phones.map((ph, i) => [i ? ", " : "", h("a", { href: ph.href }, ph.label)]));
  const web = webHref(t.website || t["contact:website"] || t.url);
  if (web) row("globe", h("a", { href: web, target: "_blank", rel: "noopener noreferrer" }, webLabel(web)));
  const email = mailHref(t.email || t["contact:email"]);
  if (email) row("link", h("a", { href: email }, email.slice(7)));
  const facts = [];
  if (t.cuisine) facts.push(["Cuisine", cleanIf(t.cuisine.replace(/_/g, " ").replace(/;/g, ", "))]);
  if (t.wheelchair) row("accessible", h("span", { class: t.wheelchair === "yes" ? "ok-text" : t.wheelchair === "no" ? "danger-text" : "" }, "Wheelchair: " + ({ yes: "accessible", no: "not accessible", limited: "limited access" }[t.wheelchair] || t.wheelchair)));
  if (t["toilets:wheelchair"] === "yes") facts.push(["Restrooms", "Wheelchair accessible"]);
  if (t.operator) facts.push(["Operator", cleanIf(t.operator)]);
  if (t.brand && t.brand !== p.name) facts.push(["Brand", cleanIf(t.brand)]);
  if (t.fee) facts.push(["Fee", t.fee === "yes" ? "Yes" : t.fee === "no" ? "Free" : t.fee]);
  if (t.capacity) facts.push(["Capacity", t.capacity]);
  if (t.internet_access) facts.push(["Wi-Fi", t.internet_access === "no" ? "No" : "Yes"]);
  if (t["fuel:diesel"] === "yes") facts.push(["Diesel", "Yes"]);
  const sockets = Object.keys(t).filter((k) => /^socket:[^:]+$/.test(k)).map((k) => k.slice(7).replace(/_/g, " ") + (t[k] !== "yes" ? " ×" + t[k] : ""));
  if (sockets.length) facts.push(["Sockets", sockets.join(", ")]);
  if (t.amenity === "charging_station") { const ev = evInfo(t); if (ev.maxKw) facts.push(["Charging power", `up to ${Math.round(ev.maxKw)} kW${ev.fast ? " (fast)" : ""}`]); }
  for (const f of trailFacts(t)) facts.push(f);
  if (t.ele) facts.push(["Elevation", fmt.distance(+t.ele)]);
  else if (state.ground != null) facts.push(["Ground height", "about " + fmt.distance(Math.round(state.ground))]);
  const pay = Object.keys(t).filter((k) => /^payment:/.test(k) && t[k] === "yes").map((k) => k.slice(8).replace(/_/g, " "));
  if (pay.length) facts.push(["Payment", pay.join(", ")]);
  if (t["diet:vegan"] === "yes" || t["diet:vegetarian"] === "yes") facts.push(["Diet", [t["diet:vegan"] === "yes" ? "vegan options" : null, t["diet:vegetarian"] === "yes" ? "vegetarian options" : null].filter(Boolean).join(", ")]);
  if (t.outdoor_seating) facts.push(["Outdoor seating", t.outdoor_seating === "yes" ? "Yes" : "No"]);
  if (t.takeaway) facts.push(["Takeaway", t.takeaway === "yes" ? "Yes" : t.takeaway === "only" ? "Takeaway only" : "No"]);
  if (wikidataHref(t.wikidata) && !wikipediaRef(t.wikipedia)) facts.push(["Wikidata", h("a", { href: wikidataHref(t.wikidata), target: "_blank", rel: "noopener" }, t.wikidata)]);
  if (t.description) facts.push(["About", cleanIf(t.description)]);
  // "lang:Title": the language becomes part of the host name, so only real language codes are linked.
  const wp = wikipediaRef(t.wikipedia);
  if (wp) facts.push(["Wikipedia", h("a", { href: wp.href, target: "_blank", rel: "noopener" }, wp.title)]);
  app.currentPlace = p; // the palette's "Send this place" command
  const cross = placeActions(p); // FreeWeather / FreeNotes (core/intents.js)
  const more = (e) => menu(e, [
    { label: "Share", icon: "share", onclick: () => sharePlace(p) },
    { label: p.pin ? app.sendLabel("“Meet here” ") : app.sendLabel(), icon: "chat", onclick: () => app.sendCard(app.placeCard(p)) },
    { label: app.shareLiveLabel(), icon: "myLocation", onclick: app.shareLive },
    { label: "Copy coordinates", icon: "copy", onclick: () => copyText(coords, "Coordinates copied") },
    { label: "Directions from here", icon: "directions", onclick: () => setDirections({ from: p }) },
    app.directionsActive && app.directionsActive() ? { label: "Add as a stop", icon: "add", onclick: () => setDirections({ addStop: p }) } : null,
    { label: "Measure distance from here", icon: "straighten", onclick: () => { app.measureStart = [p.lon, p.lat]; app.go("/measure"); } },
    { label: "Point me there (compass)", icon: "compass", onclick: () => app.go(`/compass?lat=${(+p.lat).toFixed(6)}&lon=${(+p.lon).toFixed(6)}&name=${enc(p.pin ? "" : p.name)}`) },
    { label: "Coordinates in other formats (UTM, MGRS…)", icon: "coords", onclick: () => app.go(`/coords?lat=${(+p.lat).toFixed(6)}&lon=${(+p.lon).toFixed(6)}`) },
    ...cross.map((a) => ({ label: `${a.label} (${a.appName})`, icon: a.icon, onclick: () => a.run() })),
    { label: "Weather on the map", icon: "cloud", onclick: () => app.go(`/weather?lat=${(+p.lat).toFixed(4)}&lon=${(+p.lon).toFixed(4)}&name=${enc(p.pin ? "" : p.name)}`) },
    { label: "How far can I get from here?", icon: "reach", onclick: () => app.go(`/reach?lat=${(+p.lat).toFixed(5)}&lon=${(+p.lon).toFixed(5)}`) },
    { label: "Transit by this place", icon: "bus", onclick: () => { app.focus(p.lon, p.lat, 16); app.go("/category/transit"); } },
    { label: "Travel guide, local time & country", icon: "guide", onclick: () => app.go(`/guide?lat=${(+p.lat).toFixed(5)}&lon=${(+p.lon).toFixed(5)}&name=${enc(p.pin ? "" : p.name)}`) },
    { label: "Sun & moon here", icon: "sun", onclick: () => app.go(`/sky?lat=${(+p.lat).toFixed(5)}&lon=${(+p.lon).toFixed(5)}`) },
    { label: "Rain radar here", icon: "radar", onclick: () => { app.focus(p.lon, p.lat, Math.min(8, map.zoom)); if (!radarOn()) toggleRadar(); } },
    { label: "Bike share nearby", icon: "bike", onclick: () => { app.focus(p.lon, p.lat, 15); app.go("/bikes"); } },
    { label: "Floors, entrances & 3D buildings", icon: "floors", onclick: () => openIndoor(p) },
    { label: "Read aloud", icon: "volume", onclick: () => speakPlace(p) },
    { label: "Remind me when I'm nearby…", icon: "bell", onclick: () => addReminder({ name: p.pin ? "Dropped pin" : p.name, lat: p.lat, lon: p.lon }) },
    "-",
    { label: "Open in OpenStreetMap", icon: "openInNew", onclick: () => window.open(app.osmUrl(p), "_blank", "noopener") },
    { label: "Open in another app", icon: "openInNew", onclick: () => { location.href = app.geoUrl(p); } },
  ]);
  return h("div",
    header(title, { sub, onClose: app.back }),
    p.parking ? h("div.fm-actions",
      h("button.btn.primary", { type: "button", onclick: () => setDirections({ to: p, mode: "foot" }) }, ico("walk"), h("span", "Walk to car")),
      h("button.btn", { type: "button", onclick: () => app.clearParking() }, ico("delete"), h("span", "Forget spot"))) : null,
    state.park || null,
    h("div.fm-actions",
      h("button.btn.primary", { type: "button", onclick: () => setDirections({ to: p }) }, ico("directions"), h("span", "Directions")),
      h("button.btn" + (saved ? ".on" : ""), { type: "button", onclick: () => saveDialog(p, state.saved), "aria-pressed": saved ? "true" : "false" }, ico("bookmark"), h("span", saved ? "Saved" : "Save")),
      h("button.btn", { type: "button", onclick: () => sharePlace(p) }, ico("share"), h("span", "Share")),
      h("button.btn.fm-sendcard", { type: "button", onclick: () => app.sendCard(app.placeCard(p)),
        title: p.pin ? app.sendLabel("“Meet here” ") : app.sendLabel("this place "), "data-card": p.pin ? "meet" : "place" },
        ico("chat"), h("span", isPicking() ? (p.pin ? "Send “Meet here” to chat" : "Send to chat") : p.pin ? "Meet here" : "Send in FreeMessenger")),
      ibtn("volume", "Read this place aloud", () => speakPlace(p)),
      ibtn("more", "More actions", more)),
    cross.length ? h("div.fm-actions.fm-crossrow", cross.map((a) => h("button.btn.sm", { type: "button", title: "Opens " + a.appName, dataset: { action: a.id }, onclick: () => a.run() },
      ico(a.icon), h("span", a.label)))) : null,
    state.error ? errorBox(state.error, state.retry) : null,
    !p.pin && indoorWorthy({ ...t, ...(p.type && /station|mall|airport|terminal/i.test(p.type) ? { indoor: "yes" } : {}) }) ? h("div.fm-actions.fm-indoorrow",
      h("button.btn.sm", { type: "button", onclick: () => openIndoor(p) }, ico("floors"), h("span", "Floors & entrances"))) : null,
    h("div.fm-rows", rows),
    state.loading ? h("div.fm-loading.small", h("div.spinner.sm"), h("span.muted", p.osm ? "Loading details from OpenStreetMap…" : "Looking up the address…")) : null,
    facts.length ? h("dl.fm-facts", facts.map(([k, v]) => [h("dt", k), h("dd", v)])) : null,
    p.savedId || (saved && state.saved[0].note) ? (() => { const s = state.saved[0] || {}; return s.note ? h("p.fm-note", s.note) : null; })() : null,
    state.notes || null,
    state.extras ? (state.extras.update(), state.extras.el) : null,
    h("p.muted.small.fm-credit", "Data © ", h("a", { href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noopener" }, "OpenStreetMap contributors"),
      " · ", h("a", { href: app.osmUrl(p), target: "_blank", rel: "noopener" }, "View or edit on OSM")));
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
      note = "Near the map center";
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
    lastRes = res; lastNote = note; lastNear = near; lastMe = me;
    show(force);
  };
  // Filters: open now, wheelchair, and plug type / fast charging for EV chargers.
  const F = { open: false, wheelchair: false, plug: null, fast: false, ...(store.get("catFilters", {})[cat.id] || {}) };
  const saveF = () => store.update("catFilters", {}, (o) => ({ ...o, [cat.id]: { ...F } }));
  let lastRes = [], lastNote = "", lastNear = null, lastMe = null;
  const chip = (label, icon, on, onclick) => h("button.chip.sm" + (on ? ".on" : ""), { type: "button", "aria-pressed": String(!!on), onclick }, icon ? ico(icon) : null, label);
  const filterRow = () => {
    const toggle = (k, v = true) => () => { F[k] = F[k] === v ? (k === "plug" ? null : false) : v; saveF(); show(false); };
    const chips = [chip("Open now", "timer", F.open, toggle("open")), chip("Wheelchair", "accessible", F.wheelchair, toggle("wheelchair"))];
    if (cat.id === "ev") {
      chips.push(chip("Fast (50 kW+)", "ev", F.fast, toggle("fast")));
      for (const [id, label, n] of plugsIn(lastRes).slice(0, 6)) chips.push(chip(`${label} (${n})`, null, F.plug === id, toggle("plug", id)));
    }
    return h("div.chips.wrap.fm-catfilters", { role: "group", "aria-label": "Filters" }, chips);
  };
  const show = (fit) => {
    const res = hideAdultPlaces(lastRes), near = lastNear;
    app.clearViewMarkers();
    clear(list);
    const shown = filterPlaces(res, F, (oh) => isOpenNow(oh, new Date(), { sunFor: sunMinutes(near[1], near[0]) }));
    const filtered = shown.length !== res.length;
    subEl.textContent = `${filtered ? shown.length + " of " : ""}${res.length}${res.length >= 60 ? "+" : ""} found · ${lastNote || (near === lastMe ? "nearest to you" : "in this area")}`;
    if (!res.length) {
      list.append(h("div.empty", ico(cat.icon), h("h3", `No ${cat.label.toLowerCase()} here`), h("p", "Zoom out or move the map, then search this area.")));
      again.hidden = false;
      return;
    }
    list.append(filterRow());
    if (!shown.length) {
      list.append(h("div.empty", ico("tune"), h("h3", "Nothing matches these filters"), h("p", (F.open ? "Places without opening hours on the map are left out of “Open now”. " : "") + (F.wheelchair ? "Many places don't have wheelchair access mapped yet." : "")),
        h("button.btn.sm", { type: "button", onclick: () => { Object.assign(F, { open: false, wheelchair: false, plug: null, fast: false }); saveF(); show(false); } }, "Clear filters")));
      return;
    }
    list.append(h("div.list", shown.map((p) => {
      app.placeCache.set(p.id, p);
      const open = p.tags.opening_hours ? isOpenNow(p.tags.opening_hours) : null;
      const mk = poiMarker(cat.icon, { title: cleanIf(p.name), onclick: () => app.openPlace(p) });
      app.addViewMarker({ lon: p.lon, lat: p.lat, el: mk });
      const ev = cat.id === "ev" ? evSummary(p.tags) : "";
      return h("button.item", { type: "button", onclick: () => app.openPlace(p), onmouseenter: () => mk.classList.add("hl"), onmouseleave: () => mk.classList.remove("hl") },
        h("span.thumb", ico(cat.icon)),
        h("span.meta", h("span.title", cleanIf(p.name)), h("span.sub", cleanIf([open === true ? "Open" : open === false ? "Closed" : null, p.tags.wheelchair === "yes" ? "Wheelchair access" : null, ev || placeSub(p)].filter(Boolean).join(" · ")))),
        h("span.muted.small", distText(p.dist)));
    })));
    if (shown.length && (fit || !app.inView(shown[0].lon, shown[0].lat))) {
      const lons = shown.map((p) => p.lon), lats = shown.map((p) => p.lat);
      app.fitBounds([Math.min(...lons, near[0]), Math.min(...lats, near[1]), Math.max(...lons, near[0]), Math.max(...lats, near[1])], 17);
    }
  };
  run(false);
  return node;
}

/* ================================================================ long-press / right-click */

function whatsHere(lon, lat) {
  const id = `pt:${lat.toFixed(6)},${lon.toFixed(6)}`;
  app.placeCache.set(id, { id, name: "Dropped pin", lat, lon, address: "", type: "", icon: "place", tags: {}, pin: true });
  app.go(`/place/${enc(id)}`);
}
// Right-click (desktop) menu with everything you can do at a point.
function mapMenu(at, lon, lat) {
  const pin = { id: `pt:${lat.toFixed(6)},${lon.toFixed(6)}`, name: formatLatLon(lat, lon), lat, lon };
  menu(at, [
    { label: "What's here?", icon: "info", onclick: () => whatsHere(lon, lat) },
    { label: "Directions from here", icon: "directions", onclick: () => setDirections({ from: pin }) },
    { label: "Directions to here", icon: "flag", onclick: () => setDirections({ to: pin }) },
    app.directionsActive && app.directionsActive() ? { label: "Add as a stop", icon: "add", onclick: () => setDirections({ addStop: pin }) } : null,
    { label: isPicking() ? "Meet here: send to chat" : "Meet here: send in FreeMessenger", icon: "chat", onclick: () => app.sendCard(meetCard({ lat, lon, z: cardZoom() })) },
    { label: "How far can I get from here?", icon: "reach", onclick: () => app.go(`/reach?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}`) },
    { label: "Weather here", icon: "cloud", onclick: () => app.go(`/weather?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`) },
    { label: "Measure distance from here", icon: "straighten", onclick: () => { app.measureStart = [lon, lat]; app.go("/measure"); } },
    { label: "Sun & moon here", icon: "sun", onclick: () => app.go(`/sky?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}`) },
    { label: "Travel guide for this area", icon: "guide", onclick: () => app.go(`/guide?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}`) },
    { label: "Start a hike here", icon: "hike", onclick: () => { app.hikeStart = [lon, lat]; app.go("/hike"); } },
    { label: "Floors & entrances here", icon: "floors", onclick: () => openIndoor({ lat, lon, name: "", pin: true }) },
    "-",
    { label: "Copy coordinates  " + formatLatLon(lat, lon), icon: "copy", onclick: () => copyText(formatLatLon(lat, lon), "Coordinates copied") },
    { label: "Copy Plus Code  " + olcEncode(lat, lon), icon: "copy", onclick: () => copyText(olcEncode(lat, lon), "Plus Code copied") },
    { label: "Save parking spot here", icon: "parking", onclick: () => saveParking([lon, lat]) },
    { label: "Center map here", icon: "myLocation", onclick: () => map.easeTo({ center: [lon, lat] }) },
  ]);
}
map.on("longpress", (e) => {
  if (root.dataset.nav || app.mode === "measure") return;
  const [lon, lat] = e.lngLat;
  if (!e.mouse) { whatsHere(lon, lat); return; }
  mapMenu({ clientX: e.clientX, clientY: e.clientY }, lon, lat);
});

/* ================================================================ parked car */

app.parking = () => store.get("parking", null);
let carMarker = null;
function renderParking() {
  carMarker && carMarker.remove(); carMarker = null;
  const c = app.parking();
  if (!c) return;
  const el = poiMarker("parking", { title: `Your car, parked ${fmt.ago(c.t)}`, color: "#2f6fed", onclick: openParking });
  carMarker = map.addMarker({ lon: c.lon, lat: c.lat, el, z: 3 });
}
async function saveParking(at) {
  let lon, lat;
  if (at) [lon, lat] = at;
  else { try { const p = await app.locate(); lon = p.lon; lat = p.lat; } catch { return; } }
  await clearParkingExtras(); // a new spot starts without the old photo or meter
  store.set("parking", { lon, lat, t: Date.now() });
  renderParking(); haptic("success");
  toast("Parking spot saved", { action: "Undo", onAction: () => { store.remove ? store.remove("parking") : store.set("parking", null); renderParking(); } });
  if (root.dataset.view === "home") router.render();
}
function openParking() {
  const c = app.parking();
  if (!c) return;
  const id = "pt:" + c.lat.toFixed(6) + "," + c.lon.toFixed(6);
  app.placeCache.set(id, { id, name: "Your parked car", lat: c.lat, lon: c.lon, address: "Parked " + fmt.ago(c.t) + " · " + new Date(c.t).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" }), type: "Parking spot", icon: "parking", tags: {}, parking: true });
  app.go(`/place/${enc(id)}?name=${enc("Your parked car")}`);
}
async function clearParking() {
  if (!(await confirmDialog("Forget your parking spot?", "The saved location of your car will be removed.", "Forget"))) return;
  store.set("parking", null); clearParkingExtras(); renderParking(); toast("Parking spot removed");
  if (root.dataset.view === "home") router.render();
}
app.clearParking = clearParking;
app.walkToCar = () => { const c = app.parking(); if (c) setDirections({ to: { name: "Parked car", lat: c.lat, lon: c.lon, id: "parking" }, mode: "foot" }); };
const openWeatherHere = () => { const p = Loc.last && Date.now() - Loc.last.timestamp < 600000 && app.inView(Loc.last.lon, Loc.last.lat) ? [Loc.last.lon, Loc.last.lat] : map.getCenter(); app.go(`/weather?lat=${p[1].toFixed(4)}&lon=${p[0].toFixed(4)}`); };
const openReachHere = () => { const p = Loc.last && Date.now() - Loc.last.timestamp < 600000 && app.inView(Loc.last.lon, Loc.last.lat) ? [Loc.last.lon, Loc.last.lat] : map.getCenter(); app.go(`/reach?lat=${p[1].toFixed(5)}&lon=${p[0].toFixed(5)}`); };
app.mapHitTests = [];
map.on("click", (e) => {
  if (app.onMapClick && app.onMapClick(e) === true) return;
  for (const f of app.mapHitTests) if (f(e)) return;
  closeSuggest();
  if (document.activeElement === input) input.blur();
});

/* ================================================================ menus, layers, settings */

const IMPORT_ACCEPT = ".gpx,.kml,.geojson,.json,.csv,application/gpx+xml,application/vnd.google-earth.kml+xml,application/geo+json,application/json,text/csv";
function mainMenu(e) {
  const car = app.parking();
  menu(e, [
    { label: "Saved places", icon: "bookmark", onclick: () => app.go("/saved") },
    { label: "Trips and tracks", icon: "route", onclick: () => app.go("/tracks") },
    recorderMenuItem(),
    car ? { label: "Find my parked car", icon: "parking", onclick: openParking } : { label: "Save parking spot", icon: "parking", onclick: () => saveParking() },
    { label: "Weather here", icon: "cloud", onclick: openWeatherHere },
    { label: "How far can I get?", icon: "reach", onclick: openReachHere },
    { label: "Transit stops nearby", icon: "bus", onclick: () => app.go("/category/transit") },
    { label: "Measure distance", icon: "straighten", onclick: () => app.go("/measure") },
    { label: "Free drive (speedometer)", icon: "speed", onclick: () => app.go("/drive") },
    { label: "Saved map views", icon: "star", onclick: viewsDialog },
    { label: "Nearby reminders", icon: "bell", onclick: remindersDialog },
    { label: radarOn() ? "Hide rain radar" : "Rain radar", icon: "radar", onclick: toggleRadar },
    { label: "Natural events", icon: "quake", onclick: () => app.go("/events") },
    { label: "Bike share", icon: "bike", onclick: () => app.go("/bikes") },
    { label: "Plan a hike", icon: "hike", onclick: () => app.go("/hike") },
    { label: "Draw & annotate", icon: "edit", onclick: () => app.go("/draw") },
    { label: "Sun & moon", icon: "sun", onclick: () => openAtCentre("/sky") },
    { label: "Travel guide", icon: "guide", onclick: () => openAtCentre("/guide") },
    { label: "Space station (ISS)", icon: "iss", onclick: () => app.go("/iss") },
    { label: "Geo quiz", icon: "quiz", onclick: () => app.go("/quiz") },
    { label: "Commute & reminders", icon: "work", onclick: () => app.go("/commute") },
    { label: "Offline maps", icon: "offline", onclick: () => app.go("/offline") },
    { label: "Activities & records", icon: "run", onclick: () => app.go("/activities") },
    { label: "My ratings & notes", icon: "star", onclick: () => app.go("/notes") },
    { label: "Compass & altitude", icon: "compass", onclick: () => app.go("/compass") },
    { label: "Coordinate converter", icon: "coords", onclick: () => openAtCentre("/coords") },
    { label: "Imagery time machine", icon: "history", onclick: () => app.go("/wayback") },
    { label: "Share my location", icon: "share", onclick: shareMyLocation },
    { label: app.shareLiveLabel(), icon: "myLocation", onclick: app.shareLive },
    { label: checkinActive() ? "Trip check-in (on)" : "Trip check-in", icon: "checkin", onclick: () => app.go("/checkin") },
    { label: "Emergency (SOS)", icon: "sos", onclick: () => app.go("/sos") },
    { label: "Save map as image…", icon: "image", onclick: () => exportPNG() },
    { label: "Import GPX, KML or GeoJSON…", icon: "upload", onclick: async () => importFiles(await pickFiles({ accept: IMPORT_ACCEPT })) },
    "-",
    { label: "Map layers", icon: "layers", onclick: layersDialog },
    { label: "List what's on the map", icon: "listView", onclick: () => openMapList() },
    { label: "Settings", icon: "settings", onclick: () => openSettings("maps") },
    { label: "Free apps", icon: "apps", onclick: () => openSwitcher("maps") },
    matchMedia("(pointer: fine)").matches ? { label: "Keyboard shortcuts", icon: "keyboard", onclick: shortcutsHelp } : null,
    { label: "Quick tour", icon: "info", onclick: () => openTour(true) },
  ]);
}


function toggleOverlay(id) {
  const l = pref("overlays"), on = !l.includes(id);
  store.set("overlays", on ? l.concat(id) : l.filter((x) => x !== id));
  toast(OVERLAYS[id].name + (on ? " on" : " off"));
}
// Colour key for the slope overlay (avalanche-style bands).
function slopeLegend() {
  return h("div.fm-slopelegend", { "aria-label": "Slope colors" }, h("span.small.muted", "Slope:"),
    SLOPE_BANDS.map(([, c, label]) => h("span.fm-slopeband", h("i", { style: { background: `rgba(${c[0]},${c[1]},${c[2]},${(c[3] / 255).toFixed(2)})` } }), h("span.small", label))));
}
function layersDialog() {
  const cur = pref("layer");
  const ov = pref("overlays");
  const ovBtn = (id, icon) => {
    const O = OVERLAYS[id], on = ov.includes(id);
    return h("button.chip" + (on ? ".on" : ""), { type: "button", "aria-pressed": String(on), title: O.heavy && device.lowEnd ? "Off on this device to save power" : "",
      onclick: (e) => { const l = pref("overlays"); store.set("overlays", l.includes(id) ? l.filter((x) => x !== id) : l.concat(id)); e.currentTarget.classList.toggle("on"); e.currentTarget.setAttribute("aria-pressed", String(!l.includes(id))); } },
      ico(icon), O.name);
  };
  const opt = (id, icon) => {
    const L = LAYERS[id];
    return h("button.fm-layeropt" + (cur === id ? ".on" : ""), { type: "button", "aria-pressed": cur === id ? "true" : "false", onclick: () => { store.set("layer", id); closeTopDialog(); } },
      h("span.fm-layerimg", { dataset: { layer: id }, style: { backgroundImage: `url("${L.url.replace("{s}", "a").replace("{z}", "5").replace("{x}", "16").replace("{y}", "10").replace("{r}", "")}")` } }, ico(icon)), h("span", L.name));
  };
  const sw = (key, label) => {
    const i = h("input", { type: "checkbox", checked: pref(key), onchange: () => store.set(key, i.checked) });
    return h("label.fm-switchrow", h("span.grow", label), h("span.switch", i, h("i")));
  };
  const liveBtn = (label, icon, isOn, toggle) => h("button.chip" + (isOn() ? ".on" : ""), { type: "button", "aria-pressed": String(isOn()),
    onclick: async (e) => { const b = e.currentTarget; await toggle(); b.classList.toggle("on", isOn()); b.setAttribute("aria-pressed", String(isOn())); } }, ico(icon), label);
  dialog({ title: "Map layers", body: h("div.stack",
    h("div.fm-layergrid", opt("osm", "map"), opt("topo", "terrain"), opt("satellite", "satellite"), opt("cycle", "bike"), opt("transit", "bus"), opt("dark", "moon"), opt("light", "sun"), opt("contrast", "contrast"), opt("osmde", "map"), opt("hot", "map")),
    h("div.fm-sec", "On top"),
    h("div.chips.wrap", ovBtn("hillshade", "terrain"), ovBtn("hiking", "hike"), ovBtn("cycling", "bike"), ovBtn("rail", "train")),
    h("div.fm-sec", "Terrain (drawn on this device)"),
    h("div.chips.wrap", ovBtn("contours", "terrain"), ovBtn("slope", "warning"), ovBtn("relief", "terrain")),
    slopeLegend(),
    h("div.fm-sec", "Trail difficulty (OpenStreetMap)"),
    trailChips(),
    h("div.fm-sec", "Your data"),
    h("div.chips.wrap", liveBtn("My heatmap", "fire", () => pref("heatmap"), () => toggleHeatmap()),
      h("button.chip", { type: "button", onclick: () => { closeTopDialog(); app.go("/wayback"); } }, ico("history"), "Time machine"),
      h("button.chip", { type: "button", onclick: () => { closeTopDialog(); app.go("/offline"); } }, ico("offline"), "Offline maps")),
    h("div.fm-sec", "Live"),
    h("div.chips.wrap", liveBtn("Rain radar", "radar", radarOn, toggleRadar), liveBtn("Natural events", "quake", eventsOn, toggleEvents),
      liveBtn("Bike share", "bike", bikesOn, toggleBikes), liveBtn("Space station", "iss", issOn, toggleISS), liveBtn("Wikipedia", "article", wikiOn, toggleWiki)),
    device.lowEnd ? h("p.muted.small", "Hillshade stays off on this device to keep the map fast.") : null,
    sw("darkAuto", "Dark map when the theme is dark"),
    sw("northLock", "Keep north up (no rotating)"),
    sw("showSaved", "Show saved places on the map"),
    h("button.btn.block", { type: "button", onclick: () => { closeTopDialog(); openMapList(); } }, ico("listView"), "List what's on the map")) });
}
// Plain-list alternative to everything drawn on the map (loaded on demand).
const openMapList = () => import("./maplist.js").then((m) => m.mapListDialog());
// First-run tour (core onboarding), loaded only when it will show.
const openTour = (force) => import("./tour.js").then((m) => m.startTour({ force }));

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
    h("label.field", h("span", "Default map"), sel("layer", Object.values(LAYERS).filter((l) => !l.hidden).map((l) => [l.id, l.name]))),
    sw("contrastAuto", "High-contrast map with the High contrast theme", "Bolder roads and labels for low vision"),
    sw("darkAuto", "Dark map with the dark theme", "Uses the dark map style when FreeCore is dark"),
    sw("showSaved", "Show saved places on the map"),
    sw("voice", "Voice guidance", Voice.supported ? "Spoken turn-by-turn instructions while navigating" : "Not supported by this browser"),
    Voice.supported ? h("div.field", h("span", "Voice"), h("div.row", voiceSel, h("button.btn.sm", { type: "button", onclick: () => Voice.speak("In 300 meters, turn left onto Main Street.", 2, true) }, "Test"))) : null,
    Voice.supported ? h("label.field", h("span", "How much to say"), sel("voiceVerbosity", [["full", "Everything (early warnings, “continue for”)"], ["turns", "Turns only"], ["minimal", "Just before each turn"]])) : null,
    Voice.supported ? rateRow() : null,
    sw("autoRecord", "Record trips while navigating", "Starts the trip recorder with live navigation; you choose whether to save it at the end"),
    h("div.row.wrap.fm-gap", h("button.btn.ghost.sm", { type: "button", onclick: () => { closeTopDialog(); costDialog(); } }, ico("fuel"), "Trip cost (fuel or charging)…"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => { closeTopDialog(); remindersDialog(); } }, ico("bell"), "Nearby reminders…")),
    sw("nightAuto", "Night colors after sunset", "Darker map and navigation screen when it's dark outside"),
    h("label.field", h("span", "Driving mode (big display while navigating)"), sel("driveMode", [["auto", "Automatic (phones, landscape tablets)"], ["on", "Always"], ["off", "Never"]])),
    sw("northLock", "Keep north up", "Turns off map rotation"),
    sw("bigLabels", "Large map labels", "Draws the map one zoom level lower, so street names are twice as big"),
    sw("speedCams", "Speed camera alerts while driving", "From OpenStreetMap; not allowed in some countries (e.g. Germany, Switzerland, France)"),
    h("div.row.wrap.fm-gap", h("button.btn.ghost.sm", { type: "button", onclick: () => { closeTopDialog(); app.go("/offline"); } }, ico("offline"), "Offline maps…"), h("span.muted.small", (() => { const s = offlineSummary(); return s.count ? `${s.count} area${s.count === 1 ? "" : "s"} · ${fmt.bytes(s.bytes)}` : "No areas downloaded"; })())),
    h("p.muted.small", "Routes come from the free Valhalla and OSRM servers run by FOSSGIS, public transport from Transitous, weather from Open-Meteo. No account, no tracking, no keys."),
    storageRow(),
    h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: () => { data.clearRecent(); store.set("recentQ", []); toast("Search history cleared"); } }, "Clear search history"),
      h("button.btn.ghost.sm", { type: "button", onclick: clearTileCache }, "Clear saved map tiles")));
};
// Speech speed for voice guidance (0.7× – 1.5×).
function rateRow() {
  const out = h("span.muted.small", "");
  const r = h("input.range", { type: "range", min: "0.7", max: "1.5", step: "0.1", value: String(pref("voiceRate")), "aria-label": "Speech speed",
    oninput: () => { out.textContent = (+r.value).toFixed(1) + "×"; },
    onchange: () => { store.set("voiceRate", +r.value); Voice.speak("Speech speed " + (+r.value).toFixed(1), 2, true); } });
  out.textContent = (+r.value).toFixed(1) + "×";
  return h("label.field", h("span", "Speech speed"), h("div.row", r, out));
}
// Offline storage: how much is used, and whether the browser promised to keep it.
function storageRow() {
  const el = h("div.fm-storage.muted.small", "Checking offline storage…");
  const render = async () => {
    const s = await storageInfo();
    clear(el).append(h("span.grow", `Offline data: ${fmt.bytes(s.used)} used${s.quota ? " of " + fmt.bytes(s.quota) : ""} · ${s.persisted ? "kept by the browser" : "may be cleared when space runs low"}`),
      s.persisted ? null : h("button.btn.ghost.sm", { type: "button", onclick: async () => { const ok = await persistStorage(); toast(ok ? "Your saved places, routes and tracks will be kept" : "The browser didn't allow it (installing the app usually helps)"); render(); } }, "Keep my data"));
  };
  render();
  return el;
}
async function clearTileCache() {
  try { if ("caches" in window) await caches.delete("freemaps-runtime"); } catch {}
  map.clearTiles();
  toast("Saved map tiles cleared");
}

/* ================================================================ keyboard */

// On TVs / with a controller the arrows move focus between buttons, so they
// only pan the map while the map itself has focus ("Move the map" button).
const spatial = () => device.form === "tv" || device.form === "vr" || device.input === "gamepad";
const mapFocused = () => document.activeElement === mapEl;
const arrowsPan = () => !spatial() || mapFocused();
const step = () => (device.form === "tv" ? 180 : 120);
shortcut("/", "Search", (e) => { e.preventDefault(); app.focusSearch(); });
shortcut("+", "", () => map.zoomIn()); // no description: core's help can't print a bare "+"
shortcut("=", "Zoom in (+ or =)", () => map.zoomIn());
shortcut("-", "Zoom out", () => map.zoomOut());
shortcut("arrowup", "Pan the map (arrow keys)", () => map.panBy(0, -step()), { when: arrowsPan });
shortcut("arrowdown", "", () => map.panBy(0, step()), { when: arrowsPan });
shortcut("arrowleft", "", () => map.panBy(-step(), 0), { when: arrowsPan });
shortcut("arrowright", "", () => map.panBy(step(), 0), { when: arrowsPan });
shortcut("shift+arrowleft", "Rotate the map (Shift + ← / →)", () => { if (!pref("northLock")) map.easeTo({ bearing: map.bearing - 15, duration: 200 }); });
shortcut("shift+arrowright", "", () => { if (!pref("northLock")) map.easeTo({ bearing: map.bearing + 15, duration: 200 }); });
shortcut("n", "North up", () => { if (app.follow === "heading") app.follow = "follow"; map.resetNorth(); updateLocateBtn(); });
shortcut("l", "Show my location", () => locateCycle());
shortcut("d", "Directions", () => app.go("/directions"));
shortcut("m", "Measure distance", () => app.go("/measure"));
shortcut("s", "Saved places", () => app.go("/saved"));
shortcut("t", "Trips and tracks", () => app.go("/tracks"));
shortcut("r", "Start or stop recording a trip", () => recorderMenuItem().onclick());
shortcut("w", "Weather here", () => openWeatherHere());
shortcut("h", "How far can I get from here", () => openReachHere());
shortcut("p", "Find my parked car (or save the spot)", () => (app.parking() ? openParking() : saveParking()));
shortcut("i", "What's at the map center", () => { const [lon, lat] = map.getCenter(); whatsHere(lon, lat); });
shortcut("c", "Copy the map center's coordinates", () => { const [lon, lat] = map.getCenter(); copyText(formatLatLon(lat, lon), "Coordinates copied"); });
shortcut("v", "Map layers", () => layersDialog());
shortcut("shift+l", "List what's on the map", () => openMapList());
shortcut("k", "Map menu at the center", () => { const [lon, lat] = map.getCenter(); const r = mapEl.getBoundingClientRect(); mapMenu({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }, lon, lat); });
shortcut("g", "Focus the map (arrows pan, Enter: what's here)", () => focusMap());
if (SR) shortcut("ctrl+m", "Search by voice", () => voiceSearch());
shortcut("shift+r", "Rain radar on/off", () => toggleRadar());
shortcut("e", "Natural events (earthquakes, fires, storms)", () => app.go("/events"));
shortcut("b", "Bike share stations", () => app.go("/bikes"));
shortcut("x", "Draw & annotate", () => app.go("/draw"));
shortcut("u", "Sun & moon at the map center", () => openAtCentre("/sky"));
shortcut("q", "Geo quiz", () => app.go("/quiz"));
shortcut("shift+h", "Plan a hike", () => app.go("/hike"));
shortcut("shift+i", "Space station", () => app.go("/iss"));
shortcut("shift+g", "Travel guide for the map center", () => openAtCentre("/guide"));
shortcut("shift+s", "Share my location", () => shareMyLocation());
shortcut("shift+p", "Save the map as an image", () => exportPNG());
shortcut("shift+a", "Read the map center aloud", () => describeCentre());
shortcut("shift+o", "Offline maps", () => app.go("/offline"));
shortcut("j", "Compass & altitude", () => app.go("/compass"));
shortcut("shift+d", "Free drive (speedometer, no route)", () => app.go("/drive"));
shortcut("shift+c", "Coordinate converter", () => openAtCentre("/coords"));
shortcut("shift+n", "My ratings & notes", () => app.go("/notes"));
shortcut("a", "Activities & records", () => app.go("/activities"));
shortcut("shift+w", "Imagery time machine", () => app.go("/wayback"));
shortcut("shift+t", "Contour lines on/off", () => toggleOverlay("contours"));
shortcut("shift+e", "Emergency (SOS)", () => app.go("/sos"));
shortcut("y", "Trail difficulty on/off", () => toggleTrails("hike"));
shortcut("o", "Route overview while navigating", () => { const b = document.querySelector(".fm-navbottom [aria-label='Route overview']"); b && b.click(); });
shortcut("escape", "Close the panel", () => {
  if (document.querySelector(".menu")) return;
  if (root.dataset.nav) return;
  if (root.dataset.view !== "home") app.back();
});

/* ================================================================ command palette */

// Every screen and main action, searchable with Ctrl/Cmd+K (and from Settings).
function registerCommands() {
  const c = (id, label, icon, run, extra = {}) => registerCommand({ id: "maps:" + id, label, icon, run, ...extra });
  const goHome = async (kind) => { const pl = await data.getKind(kind); if (pl) setDirections({ to: { ...pl, name: kind === "home" ? "Home" : "Work" } }); else openKind(kind); };
  c("search", "Search places", "search", () => app.focusSearch(), { key: "/", keywords: ["find", "address"] });
  c("directions", "Directions", "directions", () => app.go("/directions"), { key: "D", keywords: ["route", "navigate"] });
  c("dirhome", "Directions home", "home", () => goHome("home"), { keywords: ["route", "navigate", "go home"] });
  c("dirwork", "Directions to work", "work", () => goHome("work"), { keywords: ["route", "navigate", "commute"] });
  c("commute", "Commute: travel time & leave-by reminders", "work", () => app.go("/commute"), { keywords: ["eta", "leave", "reminder", "home", "work"] });
  c("locate", "Show my location", "myLocation", () => locateCycle(), { key: "L", keywords: ["gps", "where am i"] });
  c("whatshere", "What's at the map center?", "info", () => { const [lon, lat] = map.getCenter(); whatsHere(lon, lat); }, { key: "I" });
  c("saved", "Saved places", "bookmark", () => app.go("/saved"), { key: "S", keywords: ["favorites", "favourites", "lists"] });
  c("tracks", "Trips and tracks", "route", () => app.go("/tracks"), { key: "T", keywords: ["gpx", "recordings"] });
  c("record", "Start or stop recording a trip", "record", () => recorderMenuItem().onclick(), { key: "R", keywords: ["track", "gps log"] });
  c("measure", "Measure distance and area", "straighten", () => app.go("/measure"), { key: "M", keywords: ["ruler", "area"] });
  c("weather", "Weather here", "cloud", () => openWeatherHere(), { key: "W", keywords: ["forecast", "rain", "temperature"] });
  c("radar", "Rain radar (live, animated)", "radar", () => toggleRadar(), { key: "Shift+R", keywords: ["weather", "precipitation", "rainviewer"] });
  c("reach", "How far can I get? (isochrones)", "reach", () => openReachHere(), { key: "H", keywords: ["isochrone", "travel time area"] });
  c("transit", "Transit stops nearby", "bus", () => app.go("/category/transit"), { keywords: ["bus", "train", "departures"] });
  c("parking", "Find my parked car / save parking spot", "parking", () => (app.parking() ? openParking() : saveParking()), { key: "P", keywords: ["car"] });
  c("share", "Share my location", "share", () => shareMyLocation(), { key: "Shift+S", keywords: ["send", "messenger", "qr"] });
  // FreeMessenger cards (in pick mode they go back to the chat that asked).
  c("send-place", () => app.sendLabel("this place "), "chat", () => app.currentPlace && app.sendCard(app.placeCard(app.currentPlace)),
    { keywords: ["messenger", "message", "chat", "share", "card"], when: () => root.dataset.view === "place" && !!app.currentPlace });
  // Other Free apps for the open place (core/intents.js).
  for (const [id, label, icon] of [["weather:here", "Weather here (FreeWeather)", "cloud"], ["notes:place-event", "Add this place to the calendar (FreeNotes)", "today"]]) {
    c("x-" + id.replace(":", "-"), label, icon, () => { const a = app.currentPlace && placeActions(app.currentPlace).find((x) => x.id === id); if (a) a.run(); },
      { keywords: ["forecast", "calendar", "event", "notes", "weather"], when: () => root.dataset.view === "place" && !!app.currentPlace });
  }
  c("meet-here", () => (isPicking() ? "Meet at the map center: send to chat" : "Meet at the map center: send in FreeMessenger"), "chat",
    () => { const [lon, lat] = map.getCenter(); app.sendCard(meetCard({ lat, lon, z: cardZoom() })); }, { keywords: ["messenger", "meet here", "meeting point", "chat"] });
  c("live-share", () => app.shareLiveLabel(), "myLocation", () => app.shareLive(),
    { keywords: ["live location", "messenger", "chat", "share location", "where are you", "track me"] });
  c("import", "Import GPX, KML or GeoJSON…", "upload", async () => importFiles(await pickFiles({ accept: IMPORT_ACCEPT })), { keywords: ["open file"] });
  c("layers", "Map layers", "layers", () => layersDialog(), { key: "V", keywords: ["style", "satellite", "base map"] });
  c("maplist", "List what's on the map", "listView", () => openMapList(), { key: "Shift+L", keywords: ["accessible", "screen reader", "text", "nearby", "pins"] });
  c("tour", "Show the FreeMaps tour", "info", () => openTour(true), { keywords: ["help", "intro", "welcome", "how to", "onboarding"] });
  for (const [id, icon] of [["osm", "map"], ["topo", "terrain"], ["satellite", "satellite"], ["cycle", "bike"], ["transit", "bus"], ["dark", "moon"], ["light", "sun"], ["contrast", "contrast"], ["osmde", "map"], ["hot", "map"]])
    c("layer-" + id, "Map style: " + LAYERS[id].name, icon, () => { store.set("layer", id); toast(LAYERS[id].name + " map"); }, { keywords: ["layer", "base map"] });
  for (const [id, icon] of [["hillshade", "terrain"], ["hiking", "hike"], ["cycling", "bike"], ["rail", "train"]])
    c("overlay-" + id, "Show/hide " + OVERLAYS[id].name.toLowerCase(), icon, () => { const l = pref("overlays"); const on = !l.includes(id); store.set("overlays", on ? l.concat(id) : l.filter((x) => x !== id)); toast(OVERLAYS[id].name + (on ? " on" : " off")); }, { keywords: ["overlay", "layer"] });
  c("events", "Natural events: earthquakes, wildfires, storms, volcanoes", "quake", () => app.go("/events"), { key: "E", keywords: ["usgs", "eonet", "disaster", "quake", "fire"] });
  c("events-layer", "Show/hide natural events on the map", "quake", () => toggleEvents(), { keywords: ["layer"] });
  c("bikes", "Bike share stations nearby", "bike", () => app.go("/bikes"), { key: "B", keywords: ["citybikes", "gbfs", "citi bike", "docks", "rental"] });
  c("bikes-layer", "Show/hide bike share on the map", "bike", () => toggleBikes(), { keywords: ["layer"] });
  c("hike", "Plan a hike (trails, ascent, GPX)", "hike", () => app.go("/hike"), { key: "Shift+H", keywords: ["trail", "walk", "mountain", "elevation"] });
  c("sky", "Sun & moon: golden hour, moon phase", "sun", () => openAtCentre("/sky"), { key: "U", keywords: ["sunrise", "sunset", "photography", "blue hour"] });
  c("iss", "Where is the space station (ISS)?", "iss", () => app.go("/iss"), { key: "Shift+I", keywords: ["satellite", "orbit", "space"] });
  c("draw", "Draw & annotate: markers, lines, areas, labels", "edit", () => app.go("/draw"), { key: "X", keywords: ["sketch", "polygon", "annotate", "geojson"] });
  c("png", "Save the map view as an image (PNG)", "image", () => exportPNG(), { key: "Shift+P", keywords: ["print", "export", "screenshot"] });
  c("guide", "Travel guide, local time & country info", "guide", () => openAtCentre("/guide"), { key: "Shift+G", keywords: ["wikivoyage", "currency", "time zone", "language"] });
  c("speak", "Read the map center aloud", "volume", () => describeCentre(), { key: "Shift+A", keywords: ["screen reader", "speech", "accessibility"] });
  c("wheelchair", "Step-free directions (wheelchair)", "accessible", () => { setDirections({ mode: "wheelchair" }); }, { keywords: ["accessible", "accessibility", "steps"] });
  c("quiz", "Geo quiz: countries and capitals", "quiz", () => app.go("/quiz"), { key: "Q", keywords: ["game", "learn", "geography"] });
  c("north", "Reset map to north", "compass", () => { if (app.follow === "heading") app.follow = "follow"; map.resetNorth(); updateLocateBtn(); }, { key: "N" });
  c("copycoords", "Copy the map center's coordinates", "copy", () => { const [lon, lat] = map.getCenter(); copyText(formatLatLon(lat, lon), "Coordinates copied"); }, { key: "C" });
  c("mapsettings", "FreeMaps settings", "settings", () => openSettings("maps"));
  // Round 4: offline, terrain, compass, coordinates, notes, fitness, history, navigation extras.
  c("offline", "Offline maps: download an area", "offline", () => app.go("/offline"), { key: "Shift+O", keywords: ["download", "no internet", "save area", "airplane"] });
  c("compass", "Compass, altitude & point me to a place", "compass", () => app.go("/compass"), { key: "J", keywords: ["bearing", "heading", "elevation", "direction"] });
  c("coords", "Coordinate converter (UTM, MGRS, DMS, Plus Code…)", "coords", () => openAtCentre("/coords"), { key: "Shift+C", keywords: ["latitude", "longitude", "grid", "usng", "geohash", "maidenhead", "what3words"] });
  c("notes", "My ratings & notes", "star", () => app.go("/notes"), { key: "Shift+N", keywords: ["reviews", "stars", "visited", "been here"] });
  c("activities", "Activities: weekly totals & personal records", "run", () => app.go("/activities"), { key: "A", keywords: ["fitness", "strava", "running", "pace", "splits"] });
  c("heatmap", "Show/hide my personal heatmap", "fire", () => toggleHeatmap(), { keywords: ["tracks", "everywhere I've been", "layer"] });
  c("wayback", "Imagery time machine (historical satellite)", "history", () => app.go("/wayback"), { key: "Shift+W", keywords: ["history", "old", "satellite", "past", "wayback"] });
  c("biglabels", "Large map labels on/off", "textsize", () => { store.set("bigLabels", !pref("bigLabels")); toast(pref("bigLabels") ? "Large map labels on" : "Large map labels off"); }, { keywords: ["text size", "accessibility", "low vision", "zoom labels"] });
  c("speedcams", "Speed camera alerts on/off", "speedcam", () => { store.set("speedCams", !camerasWanted()); toast(camerasWanted() ? "Speed camera alerts on (check they're legal where you drive)" : "Speed camera alerts off"); }, { keywords: ["driving", "radar", "enforcement"] });
  for (const [id, icon] of [["contours", "terrain"], ["slope", "warning"], ["relief", "terrain"]])
    c("overlay-" + id, "Show/hide " + OVERLAYS[id].name.toLowerCase(), icon, () => toggleOverlay(id), { key: id === "contours" ? "Shift+T" : undefined, keywords: ["overlay", "layer", "terrain", "elevation", "topographic"] });
  // Round 5: safety, trail grades, Wikipedia layer.
  c("sos", "Emergency (SOS): numbers, my location, nearest hospital", "sos", () => app.go("/sos"), { key: "Shift+E", keywords: ["help", "112", "911", "999", "ambulance", "police", "hospital", "emergency", "defibrillator", "aed"] });
  c("checkin", "Trip check-in: remind me to send my location", "checkin", () => app.go("/checkin"), { keywords: ["safety", "share location", "eta", "hiking alone", "messenger", "i'm ok"] });
  c("checkin-now", "Check in now (send my location in FreeMessenger)", "check", () => checkinCompose("ok"), { when: () => checkinActive(), keywords: ["safety", "i'm ok"] });
  c("trails-hike", "Show/hide hiking trail difficulty (SAC scale)", "hike", () => toggleTrails("hike"), { key: "Y", keywords: ["sac", "t1", "t2", "t3", "grade", "difficulty", "layer", "alpine"] });
  c("trails-mtb", "Show/hide mountain-bike trail difficulty", "bike", () => toggleTrails("mtb"), { keywords: ["mtb", "singletrail", "grade", "difficulty", "layer"] });
  c("wiki", "Show/hide Wikipedia articles on the map", "article", () => toggleWiki(), { keywords: ["explore", "history", "landmarks", "nearby", "layer"] });
  // Round 6: saved places power, indoor floors, route comparison, GBFS bike share.
  c("places", "All saved places (search, labels, lists)", "bookmark", () => app.go("/places"), { keywords: ["favorites", "favourites", "labels", "tags", "folders", "filter"] });
  c("import-takeout", "Import Google Maps saved places (Takeout)…", "upload", async () => importPlacesFlow(await pickFiles({ accept: ".json,.csv,.geojson,application/json,text/csv", multiple: true })), { keywords: ["google", "takeout", "saved places", "starred", "csv", "migrate"] });
  c("import-waypoints", "Import waypoints from GPX or KML…", "upload", async () => importPlacesFlow(await pickFiles({ accept: ".gpx,.kml,application/gpx+xml,application/vnd.google-earth.kml+xml", multiple: true })), { keywords: ["gpx", "kml", "waypoints", "my maps", "earth"] });
  c("indoor", "Floors & entrances at the map center (indoor maps)", "floors", () => { const [lon, lat] = map.getCenter(); openIndoor({ lat, lon, name: "", pin: true }); }, { keywords: ["indoor", "level", "mall", "station", "airport", "entrance", "floor plan"] });
  c("buildings3d", "3D buildings on/off (in Floors & entrances)", "building", () => { store.set("buildings3d", !store.get("buildings3d", false)); toast(store.get("buildings3d", false) ? "3D buildings on (shown in Floors & entrances)" : "3D buildings off"); }, { keywords: ["2.5d", "extrude", "height", "skyline"] });
  c("compare", "Compare routes: time, climb, tolls, CO₂", "compare", () => { const d = document.querySelector(".fm-cmpdetails"); if (d) { d.open = true; d.scrollIntoView({ block: "nearest" }); } else app.go("/directions"); }, { keywords: ["alternatives", "co2", "emissions", "carbon", "tolls", "ferry"] });
  // Round 7: route planning, voice, driving and on-device extras.
  const dirAct = (k) => () => { if (app.directionsActions && app.directionsActive()) app.directionsActions[k](); else app.go("/directions"); };
  c("optimize-stops", "Put my stops in the best order", "sort", dirAct("optimizeStops"), { when: () => app.directionsActive(), keywords: ["multi-stop", "optimise", "optimize", "reorder", "shortest", "deliveries", "errands"] });
  c("roundtrip", "Round trip (end the route back at the start)", "repeat", dirAct("roundTrip"), { when: () => app.directionsActive(), keywords: ["loop", "return", "back to start"] });
  c("clear-avoid-spots", "Clear the spots I chose to avoid", "close", dirAct("clearExclude"), { when: () => app.directionsActive(), keywords: ["avoid", "road", "exclude", "closure"] });
  c("print-directions", "Print directions", "file", dirAct("print"), { when: () => app.directionsActive(), keywords: ["paper", "pdf", "steps"] });
  c("trip-cost", "Trip cost settings (fuel or charging)", "fuel", () => costDialog(), { keywords: ["petrol", "gas", "diesel", "electric", "consumption", "mpg", "price", "split"] });
  c("voice-test", "Test the navigation voice", "volume", () => Voice.speak("In 300 meters, turn left onto Main Street.", 2, true), { keywords: ["speech", "tts", "voice guidance"] });
  c("voice-verbosity", "Voice prompts: everything / turns only / just before turns", "volume", () => {
    const order = ["full", "turns", "minimal"], names = { full: "everything", turns: "turns only", minimal: "just before each turn" };
    const next = order[(order.indexOf(pref("voiceVerbosity")) + 1) % order.length];
    store.set("voiceVerbosity", next); toast("Voice prompts: " + names[next]);
  }, { keywords: ["speech", "quiet", "fewer prompts", "chatty"] });
  c("autorecord", "Record trips while navigating on/off", "record", () => { store.set("autoRecord", !pref("autoRecord")); toast(pref("autoRecord") ? "Trips are recorded while navigating" : "Trips aren't recorded while navigating"); }, { keywords: ["gpx", "log", "track", "automatic"] });
  c("freedrive", "Free drive: speedometer and speed limits, no route", "speed", () => app.go("/drive"), { key: "Shift+D", keywords: ["speed", "speedometer", "limit", "odometer", "cruise", "driving"] });
  c("view-save", "Save this map view", "star", () => saveCurrentView(), { keywords: ["bookmark", "zoom", "layer", "remember"] });
  c("views", "Saved map views", "star", () => viewsDialog(), { keywords: ["bookmarks", "jump", "go to"] });
  c("reminders", "Nearby reminders", "bell", () => remindersDialog(), { keywords: ["geofence", "location reminder", "when I'm near", "errand"] });
  c("reminder-here", "Remind me when I'm near the map center", "bell", () => { const [lon, lat] = map.getCenter(); addReminder({ name: "Map center " + formatLatLon(lat, lon, 4), lat, lon }); }, { keywords: ["geofence", "location reminder"] });
  c("stop-lines", "Lines at the nearest transit stop", "bus", () => app.go("/category/transit"), { keywords: ["bus", "tram", "routes", "which lines", "stop"] });
  c("search-area", "Search in this map area…", "search", (q) => app.go("/search?q=" + enc(q) + "&area=1"), { input: true, label: (q) => `Search “${q}” in this map area`, keywords: ["bounded", "here"] });
  for (const cat of api.CATEGORIES) c("cat-" + cat.id, "Find " + cat.label.toLowerCase() + " nearby", cat.icon, () => app.go("/category/" + cat.id), { keywords: ["nearby", "near me", cat.id] });
}

/* ================================================================ controllers */

// Gamepad: left stick / D-pad move focus (core), right stick pans the map,
// triggers zoom, bumpers rotate, X search, Y my location, View layers, Menu menu.
gamepadMap[2] = () => app.focusSearch();
gamepadMap[3] = () => locateCycle();
gamepadMap[4] = () => { if (!pref("northLock")) map.easeTo({ bearing: map.bearing - 20, duration: 200 }); };
gamepadMap[5] = () => { if (!pref("northLock")) map.easeTo({ bearing: map.bearing + 20, duration: 200 }); };
gamepadMap[8] = () => layersDialog();
gamepadMap[9] = () => mainMenu(document.querySelector(".fm-search .icon-btn") || root);
let padRaf = 0;
function padPoll() {
  padRaf = 0;
  const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
  if (!pads.length) return;
  const inPanel = document.activeElement && document.activeElement.closest && document.activeElement.closest(".fm-panel, .dialog, .menu");
  for (const p of pads) {
    const rx = p.axes[2] || 0, ry = p.axes[3] || 0;
    if (!inPanel && (Math.abs(rx) > 0.18 || Math.abs(ry) > 0.18)) {
      const k = 14;
      map.panBy(Math.sign(rx) * Math.max(0, Math.abs(rx) - 0.18) * k, Math.sign(ry) * Math.max(0, Math.abs(ry) - 0.18) * k, false);
      if (app.follow !== "off" && app.follow !== "nav") { app.follow = "off"; updateLocateBtn(); }
    }
    const lt = p.buttons[6] ? p.buttons[6].value : 0, rt = p.buttons[7] ? p.buttons[7].value : 0;
    if (lt > 0.1 || rt > 0.1) map.zoomAround(map.W / 2, map.H / 2, map.zoom + (rt - lt) * 0.04);
  }
  padRaf = requestAnimationFrame(padPoll);
}
addEventListener("gamepadconnected", () => { if (!padRaf) padRaf = requestAnimationFrame(padPoll); });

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
  .add("/weather", weatherView)
  .add("/reach", reachView)
  .add("/events", eventsView)
  .add("/event/:id", eventView)
  .add("/bikes", bikesView)
  .add("/hike", hikeView)
  .add("/sky", skyView)
  .add("/iss", issView)
  .add("/draw", drawView)
  .add("/guide", guideView)
  .add("/quiz", quizView)
  .add("/commute", commuteView)
  .add("/offline", offlineView)
  .add("/compass", compassView)
  .add("/coords", coordsView)
  .add("/notes", notesView)
  .add("/activities", activitiesView)
  .add("/wayback", waybackView)
  .add("/listshare", listShareView)
  .add("/eta", etaView)
  .add("/sos", sosView)
  .add("/checkin", checkinView)
  .add("/places", placesView)
  .add("/indoor", indoorView)
  .add("/drive", freeDriveView)
  .add("/live", liveView)
  .add("/:at", atView);

initRouteLayer();
initLiveLayer();
initNavUI();
initSavedMarkers();
initRecorder();
renderParking();
app.importFiles = importFiles;
initRadar();
initEvents();
initBikes();
initISS();
initDraw();
initCommute();
initOffline();
initParking();
initHeatmap();
initTrails();
initWikiLayer();
initCheckin();
initReminders();
registerCommands();

// Opened with a file (installed app, file_handlers in the manifest).
if ("launchQueue" in window) {
  window.launchQueue.setConsumer(async (params) => {
    if (!params.files || !params.files.length) return;
    const files = await Promise.all(params.files.map((fh) => fh.getFile()));
    importFiles(files);
  });
}

// Incoming links: ?geo=geo:lat,lon?q=... (protocol handler / share target), ?q=text,
// ?action=navhome|record|search|parking|radar (app shortcuts).
(() => {
  const sp = new URLSearchParams(location.search);
  const action = sp.get("action");
  if (action) {
    history.replaceState(null, "", location.pathname + location.hash);
    setTimeout(async () => {
      if (action === "search") app.focusSearch();
      else if (action === "record") recorderMenuItem().onclick();
      else if (action === "parking") app.parking() ? openParking() : saveParking();
      else if (action === "radar") { if (!radarOn()) toggleRadar(); }
      else if (action === "navhome") { const home = await data.getKind("home"); if (home) setDirections({ to: { ...home, name: "Home" } }); else openKind("home"); }
    }, 300);
    return;
  }
  let geo = sp.get("geo");
  const shared = [sp.get("text"), sp.get("url")].filter(Boolean).join(" ");
  // Shared text that is itself a geo: URI (Android "share location").
  if (!geo && /(^|\s)geo:/i.test(shared)) geo = shared.match(/geo:[^\s]+/i)[0];
  const q = text(sp.get("q") || shared || sp.get("title") || "", 500);
  if (!geo && !q) return;
  history.replaceState(null, "", location.pathname + location.hash);
  if (geo) {
    // Checked and never throws (a stray "%" used to stop the app from starting).
    const g = parseGeoParam(geo, parseLatLon);
    if (g && g.place && g.place.name) {
      const id = `pt:${g.place.lat.toFixed(6)},${g.place.lon.toFixed(6)}`;
      app.placeCache.set(id, { id, name: g.place.name, lat: g.place.lat, lon: g.place.lon, address: "", type: "", icon: "place", tags: {}, shared: true });
      history.replaceState(null, "", `#/place/${enc(id)}`);
    } else if (g && g.search) {
      if (g.near) map.setView([g.near.lon, g.near.lat], 13);
      history.replaceState(null, "", "#/search?q=" + enc(g.search));
    } else if (g && g.place) {
      const id = `pt:${g.place.lat.toFixed(6)},${g.place.lon.toFixed(6)}`;
      history.replaceState(null, "", `#/place/${enc(id)}`);
    }
    return;
  }
  const ll = coordsFromText(q);
  history.replaceState(null, "", ll ? `#/place/${enc(`pt:${ll.lat.toFixed(6)},${ll.lon.toFixed(6)}`)}` : "#/search?q=" + enc(q));
})();

router.render();

// First visit: a short tour of the main controls (once; Esc skips it).
setTimeout(() => {
  let seen = true;
  try { seen = !!localStorage.getItem("freecore.tour.maps"); } catch {}
  if (seen || root.dataset.view !== "home" || root.dataset.nav || document.querySelector(".backdrop")) return;
  openTour(false).catch(() => {});
}, 1500);

// Show the blue dot straight away if location was allowed before.
permissionState().catch(() => "prompt").then((s) => {
  if (s !== "granted") return;
  Loc.start().then((p) => {
    if (!lastView && root.dataset.view === "home") { app.follow = "follow"; map.easeTo({ center: [p.lon, p.lat], zoom: 15, duration: 900 }); }
    updateLocateBtn();
  }).catch(() => updateLocateBtn());
});
