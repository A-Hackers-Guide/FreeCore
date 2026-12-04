// Trip recorder + saved tracks + GPX/GeoJSON import and export.
import { h, clear, dialog, confirmDialog, promptDialog, menu, toast, downloadBlob, pickFiles, keepAwake, fmt } from "../core/core.js";
import * as data from "./data.js";
import { Loc } from "./location.js";
import { trackFitBox, exportTCX, activityOf } from "./fitness.js";
import { ACTIVITIES, guessActivity, movingTime } from "./fitstats.js";
import { haversine, trackStats, toGPX, parseGPX, parseGeoJSON, parseKML, toKML, trackToGeoJSON, bboxOf, simplify, MAX_IMPORT_CHARS } from "./geo.js";
import { app, ico, ibtn, header, errorBox, loadingBox, distText, durText, dotMarker, lineChart } from "./ui.js";
import { openSavedRoute } from "./directions.js";

const COLORS = ["#7a4dff", "#f06a00", "#00a3bf", "#e0405e", "#2f6fed", "#b8860b"];
const fileName = (s) => (s || "track").replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "track";
const speedText = (mps) => fmt.speed(mps);

/* ------------------------------------------------ shown tracks layer */
const shown = new Map(); // id → { track, coords, color }
let wpMarkers = new Map();
function showTrack(t, on = true) {
  if (on) {
    const coords = t.points.length > 4000 ? simplify(t.points, 2) : t.points;
    shown.set(t.id, { track: t, coords, color: t.color || COLORS[[...t.id].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length] });
    (wpMarkers.get(t.id) || []).forEach((m) => m.remove());
    wpMarkers.set(t.id, (t.waypoints || []).slice(0, 300).map((w) => app.map.addMarker({ lon: w.lon, lat: w.lat, el: dotMarker("wpt", w.name) })));
  } else {
    shown.delete(t.id);
    (wpMarkers.get(t.id) || []).forEach((m) => m.remove());
    wpMarkers.delete(t.id);
  }
  app.store.set("shownTracks", [...shown.keys()].filter((id) => !String(id).startsWith("tmp")));
  app.map.redraw();
}
const isShown = (id) => shown.has(id);

/* ------------------------------------------------ recorder */
const R = { on: false, paused: false, points: [], started: 0, pausedFor: 0, pauseAt: 0, off: null, pill: null, saveT: 0, listeners: new Set() };
app.recording = () => R.on;

export function initRecorder() {
  app.map.addLayer({
    id: "tracks", z: 15,
    draw(ctx, m) {
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      const line = (coords, color, w) => {
        if (coords.length < 2) return;
        const pts = m.projectLine(coords);
        ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.lineWidth = w + 3; ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.stroke();
        ctx.lineWidth = w; ctx.strokeStyle = color; ctx.stroke();
        const [sx, sy] = pts[0], [ex, ey] = pts[pts.length - 1];
        ctx.fillStyle = "#fff"; ctx.strokeStyle = color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(ex, ey, 5, 0, Math.PI * 2); ctx.fill();
      };
      for (const s of shown.values()) line(s.coords, s.color, 4);
      if (R.on && R.points.length > 1) line(R.points, "#e0405e", 4.5);
    },
  });
  // Re-show tracks that were visible last time.
  const ids = app.store.get("shownTracks", []);
  if (ids.length) data.getTracks().then((all) => all.filter((t) => ids.includes(t.id)).forEach((t) => showTrack(t, true))).catch(() => {});
  // Resume an interrupted recording.
  data.getState("recording").then((st) => {
    if (!st || !st.points) return;
    Object.assign(R, { on: true, paused: true, points: st.points, started: st.started, pausedFor: st.pausedFor || 0, pauseAt: Date.now() });
    attach();
    renderPill();
    toast("Your trip recording was paused when the page closed.", { action: "Resume", onAction: resume, ms: 8000 });
  }).catch(() => {});
}

function attach() {
  if (R.off) return;
  R.off = Loc.on("position", onPos);
  keepAwake(true, "trip");
}
function onPos(p) {
  if (!R.on || R.paused) return;
  if (p.accuracy > 60 && R.points.length) return;
  const last = R.points[R.points.length - 1];
  const d = last ? haversine(last, [p.lon, p.lat]) : Infinity;
  if (!last || d >= Math.max(4, (p.accuracy || 5) * 0.3) || (p.timestamp - last[3] > 20000 && d >= 1)) {
    R.points.push([+p.lon.toFixed(7), +p.lat.toFixed(7), p.altitude != null && isFinite(p.altitude) ? +p.altitude.toFixed(1) : null, p.timestamp]);
    if (Date.now() - R.saveT > 10000) persist();
    app.map.redraw();
  }
  notify();
}
function persist() {
  R.saveT = Date.now();
  data.setState("recording", { points: R.points, started: R.started, pausedFor: R.pausedFor }).catch(() => {});
}
function notify() { renderPill(); R.listeners.forEach((f) => f()); }
function elapsed() { return ((R.paused ? R.pauseAt : Date.now()) - R.started - R.pausedFor) / 1000; }

export async function startRecording() {
  if (R.on) return;
  try { await app.locate(); } catch { return; }
  Object.assign(R, { on: true, paused: false, points: [], started: Date.now(), pausedFor: 0 });
  attach();
  if (Loc.last) onPos(Loc.last);
  persist();
  R.tick = setInterval(notify, 1000);
  notify();
  toast("Recording your trip");
}
function pause() { if (!R.on || R.paused) return; R.paused = true; R.pauseAt = Date.now(); persist(); notify(); }
function resume() {
  if (!R.on || !R.paused) return;
  R.pausedFor += Date.now() - R.pauseAt; R.paused = false;
  app.locate().catch(() => {});
  if (!R.tick) R.tick = setInterval(notify, 1000);
  notify();
}
export async function stopRecording() {
  if (!R.on) return;
  const wasPaused = R.paused;
  pause();
  const st = trackStats(R.points);
  const def = "Trip on " + new Date(R.started).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const nameIn = h("input.input", { value: def, "aria-label": "Track name" });
  const guess = R.points.length > 1 ? guessActivity(st.distance, movingTime(R.points)) : "other";
  const typeSel = h("select.input", { "aria-label": "Activity type" }, Object.entries(ACTIVITIES).map(([k, a]) => h("option", { value: k, selected: k === guess }, a.label)));
  const v = await dialog({ title: "Stop recording?", body: h("div.stack",
    h("p.muted", `${distText(st.distance)} in ${durText(elapsed())}, ${R.points.length} points.`), h("label.field", h("span", "Name"), nameIn), h("label.field", h("span", "Activity"), typeSel)),
  actions: [{ label: "Keep recording", value: "keep" }, { label: "Discard", value: "discard", danger: true }, { label: "Save", value: "save", primary: true }] });
  if (v === "keep" || v == null) { if (!wasPaused) resume(); return; }
  if (v === "discard" && R.points.length > 5 && !(await confirmDialog("Discard this trip?", "The recorded track will be lost.", "Discard", true))) { if (!wasPaused) resume(); return; }
  let saved = null;
  if (v === "save") {
    if (R.points.length < 2) { toast("Not enough points were recorded to save a track"); }
    else saved = await data.saveTrack({ name: nameIn.value.trim() || def, points: R.points, stats: { ...trackStats(R.points), moving: movingTime(R.points) }, source: "recorded", created: R.started, activity: typeSel.value });
  }
  R.on = false; R.paused = false; R.points = [];
  clearInterval(R.tick); R.tick = null;
  R.off && R.off(); R.off = null;
  keepAwake(false, "trip");
  data.delState("recording").catch(() => {});
  notify();
  app.map.redraw();
  if (saved) { showTrack(saved, true); app.go("/track/" + saved.id); toast("Trip saved"); }
}

function renderPill() {
  if (!R.pill) {
    R.pill = h("button.fm-recpill", { type: "button", onclick: () => app.go("/tracks"), "aria-label": "Trip recording. Open the recorder" });
    app.overlay.append(R.pill);
  }
  R.pill.hidden = !R.on;
  if (!R.on) return;
  const st = trackStats(R.points);
  R.pill.classList.toggle("paused", R.paused);
  clear(R.pill).append(h("i.fm-recdot"), h("span", R.paused ? "Paused" : "REC"), h("b", distText(st.distance)), h("span", fmt.time(elapsed())));
}

// Used by navigation's "record trips while navigating".
app.recorder = { on: () => R.on, start: () => startRecording(), stop: () => stopRecording() };
export function recorderMenuItem() {
  return R.on ? { label: "Stop recording…", icon: "stop", onclick: stopRecording } : { label: "Record a trip", icon: "record", onclick: startRecording };
}

/* ------------------------------------------------ import */
export async function importFiles(files) {
  if (!files || !files.length) return;
  let firstId = null, nTracks = 0, nPlaces = 0;
  const placeFiles = []; // points only, Google Takeout and CSV files: the saved-places importer (lists, labels, notes, preview)
  for (const f of files) {
    if (/.csv$/i.test(f.name) && app.importPlacesFlow) { placeFiles.push(f); continue; }
    try {
      // Refused before reading: a huge file would freeze the page while it loads.
      if (f.size > MAX_IMPORT_CHARS) throw new Error("It's larger than 64 MB.");
      const text = await f.text();
      if (app.importPlacesFlow && /^s*{/.test(text.slice(0, 50)) && /google_maps_url|"Google Maps URL"|"Location"s*:/.test(text.slice(0, 20000))) { placeFiles.push(f); continue; }
      const isXml = /\.(gpx|kml)$/i.test(f.name) || text.trimStart().startsWith("<");
      const isKml = /\.kml$/i.test(f.name) || /<kml\b/i.test(text.slice(0, 600));
      const parsed = isKml ? parseKML(text) : isXml ? parseGPX(text) : parseGeoJSON(text);
      const base = (f.name || "Imported").replace(/\.(gpx|kml|geojson|json)$/i, "");
      if (!parsed.tracks.length && parsed.waypoints.length && app.importPlacesFlow) { placeFiles.push(f); continue; }
      if (!parsed.tracks.length && parsed.waypoints.length) {
        // Points only → saved places.
        const gj = { type: "FeatureCollection", features: parsed.waypoints.map((w) => ({ type: "Feature", properties: { ...(w.props || {}), name: w.name, list: (w.props && w.props.list) || base }, geometry: { type: "Point", coordinates: [w.lon, w.lat] } })) };
        nPlaces += await data.importPlacesGeoJSON(gj);
        continue;
      }
      if (!parsed.tracks.length) throw new Error("No tracks or points found");
      if (parsed.thinned) toast("This file has more GPS points than FreeMaps keeps; the tracks were evenly thinned.");
      for (const [i, t] of parsed.tracks.entries()) {
        const pts = t.points.filter((p) => isFinite(p[0]) && isFinite(p[1]));
        if (pts.length < 2) continue;
        const name = t.name || parsed.name || (parsed.tracks.length > 1 ? `${base} (${i + 1})` : base).slice(0, 200);
        const rec = await data.saveTrack({ name, points: pts, stats: trackStats(pts), source: "imported", waypoints: i === 0 ? parsed.waypoints : [] });
        showTrack(rec, true);
        firstId = firstId || rec.id;
        nTracks++;
      }
    } catch (e) {
      dialog({ title: "Couldn't import " + String(f.name).slice(0, 120), body: "This file isn't a GPX, KML or GeoJSON file FreeMaps can read. " + String((e && e.message) || "").slice(0, 300) });
    }
  }
  if (placeFiles.length) app.importPlacesFlow(placeFiles);
  if (nPlaces) toast(`Imported ${nPlaces} place${nPlaces === 1 ? "" : "s"} into Saved`, { action: "View", onAction: () => app.go("/saved") });
  if (nTracks) { toast(`Imported ${nTracks} track${nTracks === 1 ? "" : "s"}`); app.go(nTracks === 1 ? "/track/" + firstId : "/tracks"); }
}

/* ------------------------------------------------ views */
function exportGPX(t) { downloadBlob(new Blob([toGPX(t)], { type: "application/gpx+xml" }), fileName(t.name) + ".gpx"); }
function exportKML(t) { downloadBlob(new Blob([toKML({ name: t.name, tracks: [t] })], { type: "application/vnd.google-earth.kml+xml" }), fileName(t.name) + ".kml"); }
function exportGeoJSON(t) { downloadBlob(new Blob([JSON.stringify({ type: "FeatureCollection", features: [trackToGeoJSON(t)] })], { type: "application/geo+json" }), fileName(t.name) + ".geojson"); }

function recorderCard() {
  const card = h("div.card.fm-reccard");
  const render = () => {
    clear(card);
    if (!R.on) {
      card.append(h("div.row", h("span.fm-qic.rec", ico("record")), h("div.grow", h("b", "Record a trip"), h("div.muted.small", "Track your route with GPS: distance, time, speed and climb. Keep the screen on for the best results."))),
        h("button.btn.primary.block", { type: "button", onclick: startRecording }, ico("record"), "Start recording"));
      return;
    }
    const st = trackStats(R.points);
    const t = elapsed();
    card.append(
      h("div.row", h("i.fm-recdot" + (R.paused ? ".paused" : "")), h("b.grow", R.paused ? "Recording paused" : "Recording"), h("span.muted.small", `${R.points.length} points`)),
      h("div.fm-stats",
        stat("Distance", distText(st.distance)), stat("Time", fmt.time(t)),
        stat("Avg speed", t > 0 ? speedText(st.distance / t) : "–"), stat("Max speed", speedText(st.maxSpeed)),
        st.hasEle ? stat("Climb", `${distText(st.gain)}`) : null,
        Loc.last && Loc.last.speed != null ? stat("Now", speedText(Loc.last.speed)) : null),
      h("div.row",
        R.paused ? h("button.btn.grow", { type: "button", onclick: resume }, ico("play"), "Resume") : h("button.btn.grow", { type: "button", onclick: pause }, ico("pause"), "Pause"),
        h("button.btn.danger.grow", { type: "button", onclick: stopRecording }, ico("stop"), "Stop")));
  };
  render();
  return { card, render };
}
const stat = (k, v) => h("div.fm-stat", h("span", k), h("b", v));

export function tracksView(params, query, isCurrent) {
  app.view("tracks", "half");
  const rc = recorderCard();
  R.listeners.add(rc.render);
  app.onLeave(() => R.listeners.delete(rc.render));
  const list = h("div", loadingBox());
  const node = h("div", header("Trips and tracks", { onClose: app.home }), rc.card,
    h("div.row.wrap.fm-gap", h("button.btn.ghost.sm", { type: "button", onclick: async () => importFiles(await pickFiles({ accept: ".gpx,.kml,.geojson,.json,application/gpx+xml,application/vnd.google-earth.kml+xml,application/geo+json,application/json" })) }, ico("upload"), "Import GPX / KML / GeoJSON"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => app.go("/activities") }, ico("run"), "Activities & records")),
    list);
  const render = async () => {
    const tracks = await data.getTracks();
    if (!isCurrent()) return;
    clear(list);
    if (!tracks.length) { list.append(h("p.muted.small", "Recorded and imported tracks appear here. You can also drop a GPX file onto the map.")); return; }
    list.append(h("div.fm-sec", "Saved tracks"), h("div.list", tracks.map((t) => {
      const eye = ibtn(isShown(t.id) ? "visibility" : "visibilityOff", isShown(t.id) ? "Hide on map" : "Show on map", (e) => {
        e.stopPropagation(); showTrack(t, !isShown(t.id)); render();
      }, isShown(t.id) ? "on sm" : "sm");
      return h("div.item.clickable", { onclick: (e) => { if (!e.target.closest(".icon-btn")) app.go("/track/" + t.id); } },
        h("span.thumb", ico(t.source === "route" ? "offline" : t.activity || t.source !== "imported" ? ACTIVITIES[activityOf(t)].icon : "file")),
        h("span.meta", h("span.title", t.name), h("span.sub", [new Date(t.created).toLocaleDateString(), distText(t.stats ? t.stats.distance : 0), t.stats && t.stats.duration ? durText(t.stats.duration) : null].filter(Boolean).join(" · "))),
        eye);
    })));
  };
  const off = data.onData((w) => { if (w === "tracks") render(); });
  app.onLeave(off);
  render();
  return node;
}

export function trackView(params, query, isCurrent) {
  app.view("tracks", "half");
  const node = h("div", loadingBox());
  let wasShown = false, track = null;
  app.onLeave(() => { if (track && !wasShown && !pinned) showTrack(track, false); });
  let pinned = false;
  const render = async (fit) => {
    const t = await data.getTrack(params.id);
    if (!isCurrent()) return;
    if (!t) { clear(node).append(header("Track", { back: () => app.go("/tracks") }), errorBox("This track no longer exists.")); return; }
    if (!track) { wasShown = isShown(t.id); pinned = wasShown; }
    track = t;
    showTrack(t, true);
    const st = t.stats || trackStats(t.points);
    const trackMenu = (e) => menu(e, [
      { label: "Rename", icon: "edit", onclick: async () => { const n = await promptDialog("Rename track", { value: t.name }); if (n && n.trim()) { await data.saveTrack({ ...t, name: n.trim() }); render(); } } },
      { label: "Export GPX", icon: "download", onclick: () => exportGPX(t) },
      { label: "Export KML", icon: "download", onclick: () => exportKML(t) },
      { label: "Export GeoJSON", icon: "download", onclick: () => exportGeoJSON(t) },
      { label: "Export TCX (Strava, Garmin Connect)", icon: "download", onclick: () => exportTCX(t) },
      { label: "All activities", icon: "run", onclick: () => app.go("/activities") },
      { label: "Delete", icon: "delete", danger: true, onclick: async () => {
        if (await confirmDialog("Delete track?", `“${t.name}” will be deleted from this device.`, "Delete", true)) { showTrack(t, false); track = null; await data.deleteTrack(t.id); app.go("/tracks"); }
      } },
    ]);
    const keep = h("input", { type: "checkbox", checked: pinned, onchange: () => { pinned = keep.checked; } });
    clear(node).append(
      header(t.name, { back: () => app.go("/tracks"), sub: new Date(t.created).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }), actions: [ibtn("more", "Track options", trackMenu)] }),
      h("div.fm-stats",
        stat("Distance", distText(st.distance)),
        st.duration ? stat("Duration", durText(st.duration)) : null,
        st.duration ? stat("Avg speed", speedText(st.avgSpeed)) : null,
        st.maxSpeed ? stat("Max speed", speedText(st.maxSpeed)) : null,
        st.hasEle ? stat("Climb", "↑ " + distText(st.gain)) : null,
        st.hasEle ? stat("Descent", "↓ " + distText(st.loss)) : null,
        stat("Points", String(t.points.length))),
      t.source !== "route" ? trackFitBox(t, () => render()) : null,
      st.hasEle ? elevationProfile(t.points) : null,
      st.duration ? speedGraph(t.points) : null,
      h("div.fm-actions",
        t.source === "route" && t.route ? h("button.btn.primary", { type: "button", onclick: () => openSavedRoute(t) }, ico("directions"), "Open route") : null,
        h("button.btn", { type: "button", onclick: () => exportGPX(t) }, ico("download"), "GPX"),
        h("button.btn", { type: "button", onclick: () => app.fitBounds(bboxOf(t.points)) }, ico("route"), "Show all")),
      h("label.fm-switchrow", h("span.grow", "Keep showing on the map"), h("span.switch", keep, h("i"))));
    if (fit) app.fitBounds(bboxOf(t.points));
  };
  render(true);
  return node;
}

// Speed over time (smoothed over ~30 s windows), for recorded trips.
function speedGraph(points) {
  const out = [];
  let i0 = 0;
  for (let i = 1; i < points.length; i++) {
    if (!points[i][3]) continue;
    while (i0 < i && points[i][3] - points[i0][3] > 30000) i0++;
    if (i0 === i || !points[i0][3]) continue;
    let d = 0;
    for (let k = i0 + 1; k <= i; k++) d += haversine(points[k - 1], points[k]);
    const dt = (points[i][3] - points[i0][3]) / 1000;
    if (dt > 3) out.push([(points[i][3] - points[0][3]) / 1000, Math.min(70, d / dt)]);
  }
  if (out.length < 3) return null;
  return lineChart(out, { label: "Speed", yText: (v) => speedText(v), xText: (v) => durText(v), minSpan: 2, color: "#2f6fed" });
}
function elevationProfile(points) {
  const pts = [];
  let d = 0;
  for (let i = 0; i < points.length; i++) {
    if (i) d += haversine(points[i - 1], points[i]);
    if (points[i][2] != null) pts.push([d, points[i][2]]);
  }
  if (pts.length < 2) return null;
  const W = 320, H = 80;
  const maxD = pts[pts.length - 1][0] || 1;
  // A loop, not Math.min(...list): spreading a long imported track throws RangeError.
  let lo = Infinity, hi = -Infinity;
  for (const p of pts) { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; }
  if (hi - lo < 10) { hi += 5; lo -= 5; }
  const step = Math.max(1, Math.floor(pts.length / 400));
  const path = pts.filter((_, i) => i % step === 0 || i === pts.length - 1)
    .map(([x, y], i) => `${i ? "L" : "M"}${(x / maxD * W).toFixed(1)},${(H - (y - lo) / (hi - lo) * (H - 6) - 3).toFixed(1)}`).join("");
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Elevation profile from ${Math.round(lo)} to ${Math.round(hi)} metres">
    <path d="${path}L${W},${H}L0,${H}Z" fill="var(--accent-soft)"/><path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  return h("div.fm-elev", h("div.fm-elevsvg", { html: svg }), h("div.row.muted.small", h("span.grow", `${fmt.distance(lo)} – ${fmt.distance(hi)} elevation`), h("span", distText(maxD))));
}
