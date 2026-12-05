// Natural events layer: earthquakes from the USGS GeoJSON feeds and open
// events from NASA EONET (wildfires, severe storms, volcanoes, floods, ice,
// dust...). Both are free, keyless and CORS-enabled. Drawn on the map canvas,
// with filters, a list (#/events) and detail sheets (#/event/:id).
import { h, clear, fetchJSON, fmt, toast } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
import { haversine, formatLatLon } from "./geo.js";
import { text as str, httpUrl } from "./safe.js";
import { app, ico, ibtn, header, errorBox, loadingBox, distText } from "./ui.js";
import { iconPath } from "./icons.js";

export const KINDS = {
  quake: { label: "Earthquakes", icon: "quake", color: "#e0405e" },
  wildfires: { label: "Wildfires", icon: "fire", color: "#f06a00" },
  severeStorms: { label: "Storms", icon: "storm", color: "#7a4dff" },
  volcanoes: { label: "Volcanoes", icon: "volcano", color: "#b3261e" },
  floods: { label: "Floods", icon: "water", color: "#2f6fed" },
  seaLakeIce: { label: "Ice", icon: "ice", color: "#00a3bf" },
  other: { label: "Other", icon: "warning", color: "#6b7280" },
};
const PERIODS = { day: "Past day", week: "Past week", month: "Past month" };
const MAGS = [2.5, 4.5, 6];
const EV = { on: false, list: [], loadedKey: "", loading: null, error: null };
const prefs = () => ({ kinds: Object.keys(KINDS), period: "week", mag: 2.5, ...app.store.get("eventsPrefs", {}) });
const setPrefs = (p) => app.store.set("eventsPrefs", { ...prefs(), ...p });
export const eventsOn = () => EV.on;

/* ------------------------------------------------ data */
async function loadQuakes(period, mag) {
  const m = mag >= 4.5 ? "4.5" : "2.5";
  const feed = mag >= 6 ? (period === "day" ? "4.5_day" : "significant_" + (period === "month" ? "month" : "week")) : `${m}_${period}`;
  const j = await fetchJSON(`https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${feed}.geojson`, { timeout: 20000 });
  return (j.features || []).filter((f) => f.geometry && (f.properties.mag ?? 0) >= mag).map((f) => {
    const p = f.properties, [lon, lat, depth] = f.geometry.coordinates;
    return { id: "q:" + f.id, kind: "quake", title: str(p.title, 300) || `M${p.mag} earthquake`, place: str(p.place, 300), mag: +p.mag || 0, depth, lon, lat, time: new Date(p.time),
      updated: new Date(p.updated), tsunami: !!p.tsunami, felt: p.felt, alert: p.alert, url: p.url, sig: p.sig, magType: p.magType, source: "USGS" };
  });
}
async function loadEonet(period) {
  const days = { day: 2, week: 8, month: 31 }[period] || 8;
  const j = await fetchJSON(`https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=${days}`, { timeout: 25000 });
  const out = [];
  for (const e of j.events || []) {
    const cat = (e.categories && e.categories[0] && e.categories[0].id) || "other";
    if (cat === "earthquakes") continue; // USGS covers these better
    const kind = Object.prototype.hasOwnProperty.call(KINDS, cat) ? cat : "other";
    const geos = (e.geometry || []).filter((g) => g.type === "Point" && Array.isArray(g.coordinates));
    const polys = (e.geometry || []).filter((g) => g.type === "Polygon");
    let last = geos[geos.length - 1], lon, lat;
    if (last) [lon, lat] = last.coordinates;
    else if (polys.length) { const ring = polys[polys.length - 1].coordinates[0]; lon = ring.reduce((a, c) => a + c[0], 0) / ring.length; lat = ring.reduce((a, c) => a + c[1], 0) / ring.length; last = polys[polys.length - 1]; }
    else continue;
    out.push({ id: "e:" + e.id, kind, title: str(e.title, 300), place: str(e.description, 2000), lon, lat, time: new Date(last.date), track: geos.length > 1 ? geos.map((g) => g.coordinates) : null,
      trackTimes: geos.length > 1 ? geos.map((g) => new Date(g.date)) : null, magnitude: last.magnitudeValue != null ? `${last.magnitudeValue} ${last.magnitudeUnit || ""}`.trim() : "",
      sources: (e.sources || []).map((s) => ({ id: s.id, url: s.url })), url: e.link, catTitle: e.categories && e.categories[0] && e.categories[0].title, source: "NASA EONET" });
  }
  return out;
}
export async function loadEvents(force = false) {
  const p = prefs();
  const key = `${p.period}|${p.mag}`;
  if (!force && EV.loadedKey === key && Date.now() - EV.t < 5 * 60e3) return EV.list;
  if (EV.loading && !force) return EV.loading;
  EV.loading = (async () => {
    const [q, e] = await Promise.allSettled([loadQuakes(p.period, p.mag), loadEonet(p.period)]);
    if (q.status === "rejected" && e.status === "rejected") throw new Error("Couldn't load natural events. Check your connection and try again.");
    EV.list = [...(q.value || []), ...(e.value || [])].sort((a, b) => b.time - a.time);
    EV.partial = q.status === "rejected" ? "Earthquake data (USGS) didn't load." : e.status === "rejected" ? "Wildfire and storm data (NASA EONET) didn't load." : "";
    EV.loadedKey = key; EV.t = Date.now();
    return EV.list;
  })();
  try { return await EV.loading; } finally { EV.loading = null; }
}
const visible = () => { const k = prefs().kinds; return EV.list.filter((e) => k.includes(e.kind)); };

/* ------------------------------------------------ map layer */
const ageAlpha = (t) => { const hrs = (Date.now() - t) / 36e5; return hrs < 24 ? 1 : hrs < 24 * 7 ? 0.75 : 0.5; };
const quakeR = (m) => Math.max(4, Math.min(26, 2.2 * Math.pow(1.55, m || 0)));
const glyphs = {};
const glyph = (name) => (glyphs[name] ||= (() => { try { return new Path2D(iconPath(name)); } catch { return null; } })());
let selectedId = null;
function drawLayer(ctx, m) {
  if (!EV.on) return;
  const list = visible();
  const z = m.zoom;
  for (const e of list) {
    if (e.track && z > 3) {
      const pts = m.projectLine(e.track);
      ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.strokeStyle = KINDS[e.kind].color + "99"; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  for (const e of list) {
    const [x, y] = m.project(e.lon, e.lat);
    if (x < -30 || y < -30 || x > m.W + 30 || y > m.H + 30) continue;
    const K = KINDS[e.kind];
    ctx.globalAlpha = ageAlpha(e.time);
    if (e.kind === "quake") {
      const r = quakeR(e.mag) * (z < 3 ? 0.8 : 1);
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = e.mag >= 6 ? "rgba(179,38,30,.55)" : e.mag >= 4.5 ? "rgba(224,64,94,.45)" : "rgba(240,160,32,.45)"; ctx.fill();
      ctx.lineWidth = e.id === selectedId ? 3 : 1.4; ctx.strokeStyle = e.id === selectedId ? "#fff" : e.mag >= 4.5 ? "#b3261e" : "#c77700"; ctx.stroke();
      if (r >= 11 && z >= 3) { ctx.fillStyle = "#fff"; ctx.font = "700 10px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(e.mag.toFixed(1), x, y + 0.5); }
    } else {
      const r = 11;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = K.color; ctx.fill();
      ctx.lineWidth = e.id === selectedId ? 3 : 1.5; ctx.strokeStyle = "#fff"; ctx.stroke();
      const g = glyph(K.icon);
      if (g) { ctx.save(); ctx.translate(x - 7, y - 7); ctx.scale(14 / 24, 14 / 24); ctx.fillStyle = "#fff"; ctx.fill(g); ctx.restore(); }
    }
    ctx.globalAlpha = 1;
  }
}
// Nearest event under a tap (for the global map click handler).
export function hitEvent(pt) {
  if (!EV.on) return null;
  let best = null, bd = 18;
  for (const e of visible()) {
    const [x, y] = app.map.project(e.lon, e.lat);
    const r = e.kind === "quake" ? Math.max(12, quakeR(e.mag)) : 14;
    const d = Math.hypot(x - pt[0], y - pt[1]);
    if (d < Math.max(bd, r) && (!best || d < best.d)) { best = { e, d }; bd = d; }
  }
  return best && best.e;
}

export async function setEvents(on, { quiet = false } = {}) {
  EV.on = on;
  app.store.set("eventsOn", on);
  if (!on) { app.map.redraw(); return; }
  try { await loadEvents(); }
  catch (e) { if (!quiet) toast(e.message); }
  app.map.redraw();
}
export const toggleEvents = () => setEvents(!EV.on);
export function initEvents() {
  app.map.addLayer({ id: "events", z: 14, draw: drawLayer });
  app.mapHitTests.push((e) => { const ev = hitEvent(e.point); if (ev) { app.go("/event/" + encodeURIComponent(ev.id)); return true; } return false; });
  if (app.store.get("eventsOn", false)) setEvents(true, { quiet: true });
  // Refresh every 10 minutes while shown.
  setInterval(() => { if (EV.on && document.visibilityState === "visible") loadEvents(true).then(() => app.map.redraw()).catch(() => {}); }, 10 * 60e3);
}

/* ------------------------------------------------ views */
const ago = (t) => fmt.ago(t.getTime ? t.getTime() : t);
function eventSub(e) {
  const d = app.distanceFromMe(e.lon, e.lat);
  return cleanIf([e.kind === "quake" ? `M${e.mag?.toFixed(1)} · ${Math.round(e.depth)} km deep` : e.catTitle || KINDS[e.kind].label, ago(e.time), d != null ? distText(d) + " away" : null].filter(Boolean).join(" · "));
}
const thumb = (e) => h("span.thumb", { style: { background: KINDS[e.kind].color } }, e.kind === "quake" ? h("b.fm-white.fm-mag", e.mag.toFixed(1)) : h("span.fm-white", ico(KINDS[e.kind].icon)));

export function eventsView(params, query, isCurrent) {
  app.view("events", "half");
  app.setSearchText("");
  if (!EV.on) setEvents(true);
  const filters = h("div.fm-evfilters");
  const listEl = h("div.fm-results", loadingBox("Loading natural events…"));
  const sub = h("span", "USGS earthquakes · NASA EONET");
  let inView = app.store.get("eventsInView", false);
  const node = h("div.fm-events", header("Natural events", { sub, onClose: app.back, actions: [ibtn("history", "Refresh", () => run(true))] }), filters, listEl);
  const renderFilters = () => {
    const p = prefs();
    const kindChip = (k) => h("button.chip.sm" + (p.kinds.includes(k) ? ".on" : ""), { type: "button", "aria-pressed": String(p.kinds.includes(k)),
      onclick: () => { const cur = prefs().kinds; setPrefs({ kinds: cur.includes(k) ? cur.filter((x) => x !== k) : cur.concat(k) }); renderFilters(); renderList(); app.map.redraw(); } },
      ico(KINDS[k].icon), KINDS[k].label);
    const per = h("select.input.sm", { "aria-label": "Time range", onchange: () => { setPrefs({ period: per.value }); run(); } }, Object.entries(PERIODS).map(([v, l]) => h("option", { value: v, selected: p.period === v }, l)));
    const mag = h("select.input.sm", { "aria-label": "Smallest earthquake", onchange: () => { setPrefs({ mag: +mag.value }); run(); } }, MAGS.map((v) => h("option", { value: v, selected: p.mag === v }, `Quakes M${v}+`)));
    const iv = h("input", { type: "checkbox", checked: inView, onchange: () => { inView = iv.checked; app.store.set("eventsInView", inView); renderList(); } });
    clear(filters).append(h("div.chips.wrap.fm-evkinds", Object.keys(KINDS).map(kindChip)),
      h("div.fm-optrow", per, mag, h("label.fm-inline", iv, h("span", "Only in view"))));
  };
  const renderList = () => {
    if (!isCurrent()) return;
    let list = visible();
    if (inView) { const [w, s, e, n] = app.map.getBounds(); list = list.filter((x) => x.lon >= w && x.lon <= e && x.lat >= s && x.lat <= n); }
    sub.textContent = `${list.length} event${list.length === 1 ? "" : "s"} · ${PERIODS[prefs().period].toLowerCase()}`;
    clear(listEl);
    if (EV.partial) listEl.append(h("p.fm-note-warn.small", ico("info"), h("span", EV.partial)));
    if (!list.length) { listEl.append(h("div.empty", ico("quake"), h("h3", "Nothing to show"), h("p", inView ? "No events in this part of the map. Zoom out or turn off “Only in view”." : "Try another time range or turn on more types."))); return; }
    listEl.append(h("div.list", list.slice(0, 200).map((e) => h("button.item", { type: "button", onclick: () => app.go("/event/" + encodeURIComponent(e.id)) },
      thumb(e), h("span.meta", h("span.title", cleanIf(e.kind === "quake" ? e.place || e.title : e.title)), h("span.sub", eventSub(e)))))),
    list.length > 200 ? h("p.muted.small.fm-hint", `Showing the 200 newest of ${list.length}.`) : null);
  };
  const offMove = app.map.on("moveend", () => { if (inView) renderList(); });
  app.onLeave(offMove);
  const run = async (force) => {
    clear(listEl).append(loadingBox("Loading natural events…"));
    try { await loadEvents(force); if (!isCurrent()) return; renderList(); app.map.redraw(); }
    catch (e) { if (isCurrent()) clear(listEl).append(errorBox(e.message, () => run(true))); }
  };
  renderFilters();
  run();
  return node;
}

export function eventView(params, query, isCurrent) {
  app.view("event", "half");
  app.setSearchText("");
  const id = params.id;
  const node = h("div", header("Event", { onClose: app.back }), loadingBox());
  const show = () => {
    const e = EV.list.find((x) => x.id === id);
    if (!isCurrent()) return;
    if (!e) { clear(node).append(header("Event", { onClose: app.back }), errorBox("This event is no longer in the live feeds.")); return; }
    selectedId = e.id; app.map.redraw();
    app.onLeave(() => { selectedId = null; app.map.redraw(); });
    if (!app.inView(e.lon, e.lat) || app.map.zoom < 5) app.focus(e.lon, e.lat, Math.max(app.map.zoom, e.kind === "quake" ? 7 : 8));
    const K = KINDS[e.kind];
    const facts = [];
    if (e.kind === "quake") {
      facts.push(["Magnitude", `${e.mag.toFixed(1)} ${e.magType || ""}`.trim()], ["Depth", `${e.depth.toFixed(1)} km`], ["Time", e.time.toLocaleString()]);
      if (e.felt) facts.push(["Felt reports", String(e.felt)]);
      if (e.alert) facts.push(["PAGER alert", e.alert]);
      if (e.tsunami) facts.push(["Tsunami", "A tsunami message was issued for this region — check official sources"]);
    } else {
      facts.push(["Type", cleanIf(e.catTitle || K.label)], ["Last update", e.time.toLocaleString()]);
      if (e.magnitude) facts.push(["Size", cleanIf(e.magnitude)]);
      if (e.track) facts.push(["Track", `${e.track.length} positions since ${e.trackTimes[0].toLocaleDateString()}`]);
    }
    facts.push(["Location", formatLatLon(e.lat, e.lon, 3)]);
    const d = app.distanceFromMe(e.lon, e.lat);
    if (d != null) facts.push(["From you", distText(d)]);
    const links = e.kind === "quake" ? [["USGS event page", e.url]] : [["NASA EONET", e.url], ...e.sources.map((s) => [s.id, s.url])];
    clear(node).append(
      header(cleanIf(e.kind === "quake" ? (e.place || e.title) : e.title), { sub: `${K.label} · ${ago(e.time)}`, onClose: app.back }),
      h("div.fm-actions",
        h("button.btn", { type: "button", onclick: () => app.focus(e.lon, e.lat, e.kind === "quake" ? 8 : 9) }, ico("myLocation"), h("span", "Zoom to")),
        h("button.btn", { type: "button", onclick: () => app.go(`/weather?lat=${e.lat.toFixed(4)}&lon=${e.lon.toFixed(4)}`) }, ico("cloud"), h("span", "Weather there")),
        e.track ? h("button.btn", { type: "button", onclick: () => { const lons = e.track.map((c) => c[0]), lats = e.track.map((c) => c[1]); app.fitBounds([Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)], 9); } }, ico("route"), h("span", "Whole track")) : null),
      h("dl.fm-facts", facts.map(([k, v]) => [h("dt", k), h("dd", v)])),
      e.place && e.kind !== "quake" ? h("p.fm-note", cleanIf(e.place)) : null,
      h("div.fm-sec", "Sources"),
      h("div.list", links.map(([label, url]) => [str(label, 80), httpUrl(url)]).filter((l) => l[1]).map(([label, url]) => h("a.item", { href: url, target: "_blank", rel: "noopener" }, h("span.thumb", ico("openInNew")), h("span.meta", h("span.title", cleanIf(label)), h("span.sub", url.replace(/^https?:\/\//, "").slice(0, 60)))))),
      h("p.muted.small.fm-credit", e.kind === "quake" ? "Earthquake data: U.S. Geological Survey (public domain)." : "Event data: NASA Earth Observatory Natural Event Tracker (EONET). Not for emergency use."));
  };
  if (!EV.on) setEvents(true);
  loadEvents().then(show).catch((err) => { if (isCurrent()) clear(node).append(header("Event", { onClose: app.back }), errorBox(err.message, () => app.router.render())); });
  return node;
}
// Events within `radius` metres (for "near me" notes).
export function eventsNear(lon, lat, radius = 300000) { return EV.list.filter((e) => haversine([lon, lat], [e.lon, e.lat]) < radius); }
