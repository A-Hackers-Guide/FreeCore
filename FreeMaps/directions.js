// Directions: from / stops / to (drag or buttons to reorder), travel modes
// (drive, transit, cycle, walk, hike, scooter, truck), avoid options,
// alternatives, elevation profile, weather and search along the route,
// saving a route offline, the route line on the map, and the hand-off to
// navigation.
import { h, clear, menu, debounce, downloadBlob, toast, dialog, fmt, persistStorage } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
import * as api from "./api.js";
import * as svc from "./services.js";
import * as data from "./data.js";
import { Loc } from "./location.js";
import { formatLatLon, haversine, toGPX, toKML, parseLatLon, sampleLine, cumulative } from "./geo.js";
import { app, ico, ibtn, header, errorBox, loadingBox, maneuverIcon, pinMarker, dotMarker, poiMarker, etaText, distText, durText, eleText, lineChart, climb, lineBadge } from "./ui.js";
import { startNavigation, navigating, stopNavigation } from "./navui.js";
import { weatherAlongDialog } from "./weather.js";
import { rainNote } from "./radar.js";
import { bikeShareSuggestion } from "./bikes.js";
import { stepFreeNote } from "./access.js";
import { shareRoute } from "./share.js";
import { routeExtras, landmarkDialog, routeMarks } from "./navextra.js";
import { compareBox } from "./compare.js";
import { routeFlags } from "./routeflags.js";
import { profileLocal } from "./terrain.js";
import { optimizeOrder, orderChanged, tourLength, isRoundTrip, stopEtas } from "./stoporder.js";
import { costLine } from "./tripcost.js";
import { printDirections } from "./printdir.js";
import { pointAlong, snapToLine } from "./geo.js";
import { knownBox } from "./viewlogic.js";

const MAX_STOPS = 8;
const me = () => ({ me: true, label: "Your location" });
const empty = () => ({ label: "" });
const fromPlace = (p) => ({ label: p.name || formatLatLon(p.lat, p.lon), lon: +p.lon, lat: +p.lat, id: p.id, ...(p.hint ? { hint: p.hint } : {}) });
// A county/state/region result: swap its (maybe in-a-lake) centroid for its main city or a snapped road point, with a hint.
const areaPoint = async (p, signal) => {
  const pt = fromPlace(p);
  try {
    const r = await api.areaRoutePoint(p, D.mode || "car", { signal });
    if (r) { pt.lat = r.lat; pt.lon = r.lon; pt.hint = r.hint; }
  } catch (e) { if (e && e.name === "AbortError") throw e; }
  return pt;
};
const isSet = (pt) => pt && (pt.me || (isFinite(pt.lat) && isFinite(pt.lon)));
const isMobile = () => matchMedia("(max-width: 760px)").matches;

export const D = {
  mode: null, points: [me(), empty()], routes: [], its: [], sel: 0, error: null, locError: null, retryable: true, loading: false, key: null, ctl: null, active: false,
  avoid: null, when: { kind: "now", time: null }, along: null, elev: new WeakMap(), fixed: null, // elevation profiles per route object (weak: old routes can be freed)
  exclude: [], // [[lon, lat]] spots the route must keep away from ("avoid the road here")
};
const MAX_EXCLUDE = 10;
const avoidList = () => (D.avoid ||= app.store.get("avoid", []));
const modeAvoid = () => avoidList().filter((a) => (api.MODES[D.mode].avoid || []).includes(a));

/* ------------------------------------------------ URL <-> state */
const ptParam = (pt) => pt.me ? "me" : isSet(pt) ? `${(+pt.lat).toFixed(6)},${(+pt.lon).toFixed(6)}` : "";
function toQuery() {
  const q = new URLSearchParams();
  const [from, ...rest] = D.points, to = rest.pop(), via = rest;
  if (ptParam(from)) q.set("from", ptParam(from));
  if (!from.me && from.label) q.set("fn", from.label);
  if (ptParam(to)) q.set("to", ptParam(to));
  if (to.label && !to.me) q.set("tn", to.label);
  if (via.length) { q.set("via", via.map(ptParam).join("|")); q.set("vn", via.map((v) => v.me ? "" : v.label || "").join("|")); }
  q.set("mode", D.mode || "car");
  const av = D.mode && api.MODES[D.mode] && !api.MODES[D.mode].transit ? modeAvoid() : [];
  if (av.length) q.set("avoid", av.join(","));
  if (D.exclude.length && !(api.MODES[D.mode] || {}).transit) q.set("ex", D.exclude.map(([lon, lat]) => `${lat.toFixed(5)},${lon.toFixed(5)}`).join("|"));
  return q.toString();
}
function parsePt(s, name) {
  if (!s) return empty();
  if (s === "me") return me();
  const ll = parseLatLon(s);
  return ll ? { lat: ll.lat, lon: ll.lon, label: name || formatLatLon(ll.lat, ll.lon) } : empty();
}
function fromQuery(q) {
  if (!q.from && !q.to && !q.via) return false;
  const via = q.via ? q.via.split("|") : [], vn = q.vn ? q.vn.split("|") : [];
  D.points = [parsePt(q.from || "me", q.fn), ...via.map((v, i) => parsePt(v, vn[i])), parsePt(q.to, q.tn)];
  if (api.MODES[q.mode]) D.mode = q.mode;
  if (q.avoid != null) { D.avoid = q.avoid.split(",").filter((a) => a in api.AVOID_LABELS); }
  D.exclude = q.ex ? q.ex.split("|").map((x) => parseLatLon(x)).filter(Boolean).slice(0, MAX_EXCLUDE).map((ll) => [ll.lon, ll.lat]) : [];
  return true;
}

// Entry point used by place sheets and the map menu.
export function setDirections({ to, from, addStop, mode } = {}) {
  // Area results (county, state, region) are swapped for a routable point first.
  const areas = [to, from, addStop].filter((p) => p && !p.areaDone && api.isAreaPlace(p));
  if (areas.length) {
    const fix = async (p) => (p && !p.areaDone && api.isAreaPlace(p) ? { ...p, areaDone: true, ...(await api.areaRoutePoint(p, mode || D.mode || "car").catch(() => null) || {}) } : p);
    Promise.all([fix(to), fix(from), fix(addStop)]).then(([t, f, a]) => setDirections({ to: t, from: f, addStop: a, mode }));
    return;
  }
  if (!D.mode) D.mode = app.store.get("mode", "car");
  if (mode && api.MODES[mode]) D.mode = mode;
  if (to) { D.points = [D.points[0] && isSet(D.points[0]) && D.active ? D.points[0] : me(), fromPlace(to)]; D.exclude = []; }
  if (from) D.points = [fromPlace(from), D.points.length && isSet(D.points[D.points.length - 1]) && !D.points[D.points.length - 1].me ? D.points[D.points.length - 1] : empty()];
  if (addStop) {
    if (D.points.length - 2 >= MAX_STOPS) { toast(`Up to ${MAX_STOPS} stops`); return; }
    D.points.splice(D.points.length - 1, 0, fromPlace(addStop));
  }
  D.key = null; D.fixed = null;
  const path = "/directions?" + toQuery();
  D.active ? app.replace(path) : app.go(path);
}
app.directionsActive = () => D.active;
app.currentRoute = () => (D.active && !api.MODES[D.mode]?.transit ? D.routes[D.sel] : null);

// Re-opens a route saved offline (no network needed).
export function openSavedRoute(t) {
  const q = Object.fromEntries(new URLSearchParams(t.query || ""));
  fromQuery(q);
  D.routes = [t.route]; D.its = []; D.sel = 0; D.error = null; D.loading = false;
  D.fixed = t.query;
  D.key = null;
  app.go("/directions?" + t.query);
}

/* ------------------------------------------------ route layer */
export function initRouteLayer() {
  app.map.addLayer({
    id: "routes", z: 20,
    draw(ctx, m) {
      const nav = app.navRoute;
      const line = (pts, w, col, dash) => {
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.lineWidth = w; ctx.strokeStyle = col; ctx.setLineDash(dash || []); ctx.stroke(); ctx.setLineDash([]);
      };
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      const W = m.zoom > 15 ? 8 : m.zoom > 12 ? 6.5 : 5;
      // Transit: each leg in its line colour, walking dotted.
      if (!nav && D.active && api.MODES[D.mode]?.transit) {
        D.its.forEach((it, i) => {
          if (i === D.sel) return;
          const pts = m.projectLine(it.coords);
          line(pts, W + 2, "rgba(255,255,255,.85)"); line(pts, W - 1, "#9aa4b1");
        });
        const it = D.its[D.sel];
        if (!it) return;
        for (const l of it.legs) {
          const pts = m.projectLine(l.coords);
          if (l.walk) { line(pts, W - 1, "rgba(255,255,255,.9)"); line(pts, W - 3, "#5b6472", [1, W + 1]); continue; }
          line(pts, W + 3, "#fff"); line(pts, W, l.color || app.accent);
        }
        return;
      }
      const routes = nav ? [nav.route] : D.active ? D.routes : [];
      if (!routes.length) return;
      const sel = nav ? 0 : D.sel;
      routes.forEach((r, i) => {
        if (i === sel) return;
        const pts = m.projectLine(r.coords);
        line(pts, W + 3, "rgba(255,255,255,.9)");
        line(pts, W, "#9aa4b1");
      });
      const r = routes[sel];
      if (!r) return;
      const pts = m.projectLine(r.coords);
      line(pts, W + 4, "rgba(0,0,0,.25)");
      line(pts, W + 2.5, "#fff");
      line(pts, W, app.accent);
      // Ferry segments dashed on top.
      for (const s of r.steps) if (s.ferry) {
        const end = r.coords.findIndex((_, k) => k > s.idx && r.cum[k] >= r.cum[s.idx] + s.distance);
        line(pts.slice(s.idx, (end < 0 ? pts.length : end) + 1), W - 2, "#2f6fed", [6, 8]);
      }
      // Navigation: grey out the part already driven.
      if (nav && nav.along > 0) {
        const done = [];
        for (let i = 0; i < r.coords.length && r.cum[i] <= nav.along; i++) done.push(pts[i]);
        if (nav.snapped) done.push(m.project(nav.snapped[0], nav.snapped[1]));
        if (done.length > 1) line(done, W, "#8d96a3");
      }
      // Arrow heads at maneuvers while navigating.
      if (nav && nav.next && m.zoom > 14) {
        const s = nav.next;
        const p = pts[s.idx], q = pts[Math.min(pts.length - 1, s.idx + 2)] || p;
        if (p && q) {
          const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
          ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(a);
          ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-4, -7); ctx.lineTo(-4, 7); ctx.closePath();
          ctx.fillStyle = "#fff"; ctx.fill(); ctx.restore();
        }
      }
    },
  });
}

// Which leg of a route a point is closest to (0 = start to first stop).
function legAt(r, lon, lat) {
  const sn = snapToLine([lon, lat], r.coords, r.cum);
  let leg = 0;
  for (const st of r.steps) { if (st.idx <= sn.index) leg = st.leg; else break; }
  return Math.min(leg, D.points.length - 2);
}
// Picks the alternative route closest to a tap (within 16 px).
function hitRoute(pt) {
  let best = -1, bestD = 16;
  const lines = api.MODES[D.mode]?.transit ? D.its.map((it) => it.coords) : D.routes.map((r) => r.coords);
  lines.forEach((coords, i) => {
    const pts = app.map.projectLine(coords);
    for (let k = 1; k < pts.length; k++) {
      const [ax, ay] = pts[k - 1], [bx, by] = pts[k];
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, ((pt[0] - ax) * dx + (pt[1] - ay) * dy) / l2)) : 0;
      const d = Math.hypot(ax + dx * t - pt[0], ay + dy * t - pt[1]);
      if (d < bestD) { bestD = d; best = i; }
    }
  });
  return best;
}

/* ------------------------------------------------ the view */
export function directionsView(params, query, isCurrent) {
  if (!D.mode) D.mode = app.store.get("mode", "car");
  fromQuery(query);
  if (D.points.length < 2) D.points = [me(), empty()];
  D.active = true;
  app.view("directions", "half");
  app.setSearchText("");
  const modes = h("div.fm-modes", { role: "tablist", "aria-label": "Travel mode" });
  const opts = h("div.fm-ropts");
  const wps = h("div.fm-wps");
  const results = h("div.fm-routes", { "aria-live": "polite" });
  const node = h("div.fm-dir", header("Directions", { onClose: () => app.home() }), modes, wps, opts, results);
  let markers = [], alongMarkers = [], extraMarkers = [];
  let pickIndex = -1;
  const M = () => api.MODES[D.mode] || api.MODES.car;

  const renderModes = () => {
    clear(modes).append(...Object.values(api.MODES).map((m) => h("button.chip" + (m.id === D.mode ? ".on" : ""), {
      type: "button", role: "tab", "aria-selected": m.id === D.mode ? "true" : "false", title: m.label,
      onclick: () => { if (D.mode === m.id) return; D.mode = m.id; app.store.set("mode", m.id); D.key = null; D.fixed = null; clearAlong(); renderModes(); renderOpts(); sync(); },
    }, ico(m.icon), m.label)));
    modes.querySelector(".chip.on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  // Avoid options (driving modes) or departure time (transit).
  const renderOpts = () => {
    clear(opts);
    const m = M();
    if (m.transit) {
      const sel = h("select.input.sm", { "aria-label": "When", onchange: () => { D.when.kind = sel.value; tm.hidden = sel.value === "now"; if (sel.value !== "now" && !D.when.time) { D.when.time = new Date(Date.now() + 15 * 60e3); tm.value = localInput(D.when.time); } D.key = null; sync(); } },
        h("option", { value: "now", selected: D.when.kind === "now" }, "Leave now"), h("option", { value: "depart", selected: D.when.kind === "depart" }, "Depart at"), h("option", { value: "arrive", selected: D.when.kind === "arrive" }, "Arrive by"));
      const tm = h("input.input.sm", { type: "datetime-local", "aria-label": "Time", hidden: D.when.kind === "now", value: D.when.time ? localInput(D.when.time) : "",
        onchange: () => { const t = new Date(tm.value); if (!isNaN(t)) { D.when.time = t; D.key = null; sync(); } } });
      opts.append(h("div.fm-optrow", ico("timer"), sel, tm));
      return;
    }
    if (D.exclude.length) opts.append(h("div.fm-optrow.fm-exrow", ico("warning"), h("span.small", `Avoiding ${D.exclude.length} spot${D.exclude.length === 1 ? "" : "s"} you chose`),
      h("button.chip.sm", { type: "button", onclick: () => { D.exclude.pop(); D.key = null; D.fixed = null; renderOpts(); sync(); } }, ico("undo"), "Undo last"),
      h("button.chip.sm", { type: "button", onclick: () => clearExclude() }, ico("close"), "Clear")));
    if (!m.avoid || !m.avoid.length) return;
    const cur = avoidList();
    opts.append(h("div.fm-optrow", h("span.muted.small", "Avoid"), ...m.avoid.map((a) => h("button.chip.sm" + (cur.includes(a) ? ".on" : ""), {
      type: "button", "aria-pressed": cur.includes(a) ? "true" : "false",
      onclick: () => {
        const l = avoidList();
        D.avoid = l.includes(a) ? l.filter((x) => x !== a) : l.concat(a);
        app.store.set("avoid", D.avoid); D.key = null; D.fixed = null; renderOpts(); sync();
      },
    }, AVOID_ICON[a] ? ico(AVOID_ICON[a]) : null, api.AVOID_LABELS[a]))));
  };

  const renderMarkers = () => {
    markers.forEach((mk) => mk.remove()); markers = [];
    D.points.forEach((pt, i) => {
      if (!isSet(pt) || pt.me) return;
      const last = i === D.points.length - 1;
      const el = i === 0 ? dotMarker("start", pt.label) : last ? pinMarker("flag", { title: pt.label, color: "#e0405e" }) : pinMarker("", { label: String(i), title: pt.label, color: "#2f6fed" });
      markers.push(app.map.addMarker({ lon: pt.lon, lat: pt.lat, el, z: last ? 4 : 3 }));
    });
    if (!M().transit) D.exclude.forEach(([lon, lat], k) => markers.push(app.map.addMarker({ lon, lat, z: 3,
      el: poiMarker("close", { title: "Avoided spot (tap to allow it again)", small: true, color: "#c62828", onclick: () => { D.exclude.splice(k, 1); D.key = null; D.fixed = null; renderOpts(); sync(); } }) })));
  };
  const clearExclude = () => { D.exclude = []; D.key = null; D.fixed = null; renderOpts(); sync(); };
  const addExclude = (lon, lat) => {
    if (D.exclude.length >= MAX_EXCLUDE) { toast(`Up to ${MAX_EXCLUDE} avoided spots`); return; }
    D.exclude.push([lon, lat]); D.key = null; D.fixed = null; renderOpts(); sync();
    toast("Finding a route around that spot", { action: "Undo", onAction: () => { D.exclude.pop(); D.key = null; D.fixed = null; renderOpts(); sync(); } });
  };
  // Coordinates for every point ("Your location" from the last fix), or null.
  const coordsOf = () => {
    const out = D.points.map((p) => p.me ? (Loc.last ? [Loc.last.lon, Loc.last.lat] : null) : isSet(p) ? [+p.lon, +p.lat] : null);
    return out.every(Boolean) ? out : null;
  };
  const optimizeStops = () => {
    const pts = coordsOf();
    if (!pts) { toast("Fill in every stop first"); return; }
    if (D.points.length < 4) { toast("Add at least two stops to reorder"); return; }
    const order = optimizeOrder(pts);
    if (!orderChanged(order)) { toast("Your stops are already in the shortest order"); return; }
    const before = D.points.slice();
    const saved = Math.round(tourLength(D.points.map((_, i) => i), pts) - tourLength(order, pts));
    D.points = order.map((k) => D.points[k]); D.key = null; D.fixed = null; renderWps(); sync();
    toast(`Stops reordered (about ${distText(saved)} shorter as the crow flies)`, { action: "Undo", ms: 8000, onAction: () => { D.points = before; D.key = null; D.fixed = null; renderWps(); sync(); } });
  };
  const roundTrip = () => {
    if (isRoundTrip(D.points)) { D.points.pop(); if (D.points.length < 2) D.points.push(empty()); D.key = null; D.fixed = null; renderWps(); sync(); toast("Round trip off"); return; }
    if (D.points.length - 1 > MAX_STOPS) { toast(`Up to ${MAX_STOPS} stops`); return; }
    const start = D.points[0];
    const back = start.me ? me() : { ...start };
    if (!isSet(D.points.at(-1))) D.points[D.points.length - 1] = back; else D.points.push(back);
    D.key = null; D.fixed = null; renderWps(); sync();
    toast("Round trip: the route ends back at the start");
  };
  app.directionsActions = { optimizeStops, roundTrip, clearExclude, print: () => printRoute() };

  const renderWps = () => {
    clear(wps);
    const n = D.points.length;
    wps.classList.toggle("two", n === 2);
    D.points.forEach((pt, i) => {
      const role = i === 0 ? "start" : i === n - 1 ? "dest" : "stop";
      const inp = h("input.input", {
        value: pt.label || "", placeholder: role === "start" ? "Choose starting point" : role === "dest" ? "Choose destination" : "Add a stop",
        "aria-label": role === "start" ? "Start" : role === "dest" ? "Destination" : "Stop " + i, autocomplete: "off", spellcheck: false, enterkeyhint: "go",
      });
      const drop = h("div.fm-wpdrop", { role: "listbox", hidden: true });
      const grip = n > 2 ? h("span.fm-grip", { title: "Drag to reorder", "aria-hidden": "true", html: "<svg viewBox='0 0 24 24'><path d='M9 4h2v2H9zm4 0h2v2h-2zM9 9h2v2H9zm4 0h2v2h-2zm-4 5h2v2H9zm4 0h2v2h-2zm-4 5h2v2H9zm4 0h2v2h-2z'/></svg>" }) : null;
      const row = h("div.fm-wp", { dataset: { role, i: String(i) } },
        grip,
        h("span.fm-wpdot", { dataset: { role } }, role === "stop" ? String(i) : ""),
        h("div.fm-wpin", inp, drop, pt.hint ? h("div.fm-wphint.small.muted", { role: "note" }, pt.hint) : null),
        n > 2 ? h("div.fm-wpbtns",
          ibtn("arrowUp", "Move up", () => move(i, -1), "sm"),
          ibtn("arrowDown", "Move down", () => move(i, 1), "sm"),
          ibtn("close", "Remove", () => { D.points.splice(i, 1); D.key = null; D.fixed = null; renderWps(); sync(); }, "sm")) : null);
      if (grip) grip.addEventListener("pointerdown", (e) => dragRow(e, row, grip));
      if (i === 0 && n === 2) row.append(ibtn("swap", "Swap start and destination", () => { D.points.reverse(); D.key = null; D.fixed = null; renderWps(); sync(); }, "fm-swap"));
      wireInput(inp, drop, i);
      wps.append(row);
    });
    if (!M().transit) wps.append(h("div.row.wrap.fm-wptools",
      n - 2 < MAX_STOPS ? h("button.btn.ghost.sm.fm-addstop", { type: "button", onclick: () => {
        D.points.splice(n - 1, 0, empty()); renderWps(); wps.querySelectorAll("input")[n - 1].focus();
      } }, ico("add"), "Add stop") : null,
      n >= 4 ? h("button.btn.ghost.sm", { type: "button", onclick: optimizeStops, title: "Visit the stops in the shortest order (start and destination stay put)" }, ico("sort"), "Best order") : null,
      h("button.btn.ghost.sm" + (isRoundTrip(D.points) ? ".on" : ""), { type: "button", "aria-pressed": String(isRoundTrip(D.points)), onclick: roundTrip, title: "End the route back at the start" }, ico("repeat"), "Round trip")));
  };
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= D.points.length) return;
    [D.points[i], D.points[j]] = [D.points[j], D.points[i]];
    D.key = null; D.fixed = null; renderWps(); sync();
    wps.querySelectorAll(".fm-wp")[j]?.querySelector(d < 0 ? "[aria-label='Move up']" : "[aria-label='Move down']")?.focus();
  };
  // Drag a stop by its grip to reorder (mouse, pen or touch).
  const dragRow = (e, row, grip) => {
    e.preventDefault();
    try { grip.setPointerCapture(e.pointerId); } catch {}
    row.classList.add("dragging");
    const mid = (el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
    const onMove = (ev) => {
      const rows = [...wps.querySelectorAll(".fm-wp")].filter((r) => r !== row);
      const idx = rows.findIndex((o) => ev.clientY < mid(o));
      if (idx < 0) rows[rows.length - 1].after(row); else wps.insertBefore(row, rows[idx]);
    };
    const end = () => {
      grip.removeEventListener("pointermove", onMove); grip.removeEventListener("pointerup", end); grip.removeEventListener("pointercancel", end);
      row.classList.remove("dragging");
      const order = [...wps.querySelectorAll(".fm-wp")].map((r) => +r.dataset.i);
      if (order.some((v, k) => v !== k)) { D.points = order.map((k) => D.points[k]); D.key = null; D.fixed = null; }
      renderWps(); sync();
    };
    grip.addEventListener("pointermove", onMove);
    grip.addEventListener("pointerup", end);
    grip.addEventListener("pointercancel", end);
  };

  const choose = (i, pt) => { D.points[i] = pt; D.key = null; D.fixed = null; renderWps(); sync(); };
  const wireInput = (inp, drop, i) => {
    let ctl = null, items = [], active = -1;
    const option = (iconName, title, sub, pick) => {
      const b = h("button.item.fm-sug", { type: "button", role: "option", onmousedown: (e) => e.preventDefault(), onclick: () => { drop.hidden = true; pick(); } },
        h("span.thumb", ico(iconName)), h("span.meta", h("span.title", title), sub ? h("span.sub", sub) : null));
      items.push(b);
      return b;
    };
    const base = async () => {
      items = []; active = -1;
      clear(drop);
      drop.append(option("myLocation", "Your location", null, () => choose(i, me())));
      drop.append(option("place", "Choose on map", "Tap a point on the map", () => startPick(i)));
      const home = await data.getKind("home"), work = await data.getKind("work"), car = app.parking && app.parking();
      if (home) drop.append(option("home", "Home", home.address || home.name, () => choose(i, { ...fromPlace(home), label: "Home" })));
      if (work) drop.append(option("work", "Work", work.address || work.name, () => choose(i, { ...fromPlace(work), label: "Work" })));
      if (car) drop.append(option("parking", "Your parked car", fmt.ago(car.t), () => choose(i, { lat: car.lat, lon: car.lon, label: "Parked car" })));
      data.getRecent().slice(0, 5).forEach((r) => drop.append(option("history", r.name, r.address, async () => choose(i, await areaPoint(r)))));
      drop.hidden = false;
    };
    const search = debounce(async () => {
      const q = inp.value.trim();
      if (q.length < 2) { base(); return; }
      const ll = parseLatLon(q);
      ctl && ctl.abort(); ctl = new AbortController();
      items = []; active = -1;
      if (ll) { clear(drop).append(option("place", formatLatLon(ll.lat, ll.lon), "Coordinates", () => choose(i, { lat: ll.lat, lon: ll.lon, label: formatLatLon(ll.lat, ll.lon) }))); drop.hidden = false; return; }
      clear(drop).append(h("div.fm-sugnote", h("span.spinner.sm"), "Searching…")); drop.hidden = false;
      try {
        const [lon, lat] = app.map.getCenter();
        const res = await api.suggest(q, { lat, lon, signal: ctl.signal });
        if (inp.value.trim() !== q) return;
        clear(drop);
        if (!res.length) drop.append(h("div.fm-sugnote", "No matches"));
        res.forEach((p) => drop.append(option(p.icon, p.name, p.address, async () => { data.addRecent(p); choose(i, await areaPoint(p)); })));
      } catch (e) { if (e.name !== "AbortError") clear(drop).append(h("div.fm-sugnote", e.message)); }
    }, 300);
    inp.addEventListener("focus", () => { inp.select(); inp.value.trim() && !D.points[i].label ? search() : base(); });
    inp.addEventListener("input", search);
    inp.addEventListener("blur", () => setTimeout(() => { drop.hidden = true; if (D.points[i]) inp.value = D.points[i].label || ""; }, 150));
    inp.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (drop.hidden || !items.length) return;
        e.preventDefault();
        active = (active + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length;
        items.forEach((b, k) => b.classList.toggle("active", k === active));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (active >= 0) items[active].click();
        else if (items.length && inp.value.trim().length >= 2) items[0].click();
      } else if (e.key === "Escape") { e.stopPropagation(); drop.hidden = true; inp.blur(); }
    });
  };

  const startPick = (i) => {
    pickIndex = i;
    app.root.classList.add("picking");
    toast("Tap the map to choose the point", { ms: 8000, action: "Cancel", onAction: () => { pickIndex = -1; app.root.classList.remove("picking"); } });
    if (isMobile()) app.sheet.set("peek", { peek: 120 });
  };
  app.onMapClick = (e) => {
    if (pickIndex >= 0) {
      const [lon, lat] = e.lngLat, i = pickIndex;
      pickIndex = -1; app.root.classList.remove("picking");
      const pt = { lat, lon, label: formatLatLon(lat, lon) };
      choose(i, pt);
      app.sheet.set("half");
      api.reverse(lat, lon).then((p) => { if (p && D.points[i] === pt) { pt.label = p.name; renderWps(); app.setHash("/directions?" + toQuery()); } }).catch(() => {});
      return true;
    }
    const hit = hitRoute(e.point);
    if (hit >= 0 && hit !== D.sel) { selectAlt(hit); return true; }
    if (hit === D.sel && !M().transit && D.routes[D.sel]) {
      const [lon, lat] = e.lngLat;
      const oe = e.originalEvent || {}, rc = app.map.el.getBoundingClientRect();
      menu({ clientX: oe.clientX ?? rc.left + e.point[0], clientY: oe.clientY ?? rc.top + e.point[1] }, [
        { label: "Avoid the road here", icon: "close", onclick: () => addExclude(lon, lat) },
        { label: "Add a stop here", icon: "add", onclick: () => { if (D.points.length - 2 >= MAX_STOPS) return toast(`Up to ${MAX_STOPS} stops`); const pt = { lat, lon, label: formatLatLon(lat, lon) }; D.points.splice(legAt(D.routes[D.sel], lon, lat) + 1, 0, pt); D.key = null; D.fixed = null; renderWps(); sync(); } },
      ]);
      return true;
    }
    return false;
  };

  // Speed cameras / break suggestions of the selected alternative only (they
  // used to stay on the map after switching to another route).
  const clearRouteMarks = () => { extraMarkers.forEach((m) => m.remove()); extraMarkers = []; };
  const showRouteMarks = () => {
    clearRouteMarks();
    const r = !M().transit && D.active && !D.loading && !D.error ? D.routes[D.sel] : null;
    if (r) for (const m of routeMarks(r)) extraMarkers.push(app.map.addMarker({ ...m, z: 2 }));
  };
  const onMarks = (r) => { if (isCurrent() && D.routes[D.sel] === r) showRouteMarks(); };
  const selectAlt = (i) => {
    if (i === D.sel) return;
    D.sel = i; clearAlong(); renderResults(); app.map.redraw();
    if (M().transit && D.its[i]) app.fitBounds(D.its[i].bbox);
  };

  // Side-by-side comparison (kept open across re-renders while you look).
  const compareSection = () => {
    const transit = M().transit;
    const n = transit ? D.its.length : D.routes.length;
    if (!n) return null;
    const d = h("details.fm-more.fm-cmpdetails", h("summary", ico(n > 1 ? "compare" : "leaf"), h("span", n > 1 ? `Compare ${n} ${transit ? "connections" : "routes"} · CO₂` : "CO₂ and other ways to go")));
    // Filled once the box is on the page (it's built before results are attached).
    const fill = (tries = 0) => {
      if (d.querySelector(".fm-compare")) return;
      if (!d.isConnected) { if (tries < 40 && isCurrent()) setTimeout(() => fill(tries + 1), 25); return; }
      d.append(compareBox({ routes: transit ? [] : D.routes, its: transit ? D.its : null, mode: D.mode, sel: D.sel, elev: D.elev, onSelect: selectAlt, isCurrent: () => isCurrent() && d.isConnected }));
    };
    if (D.cmpOpen) { d.open = true; fill(); }
    d.addEventListener("toggle", () => { D.cmpOpen = d.open; if (d.open) fill(); });
    return d;
  };

  /* ---- search along the route */
  const clearAlong = () => { alongMarkers.forEach((m) => m.remove()); alongMarkers = []; D.along = null; };
  const searchAlong = async (cat) => {
    const r = D.routes[D.sel];
    if (!r) return;
    clearAlong();
    D.along = { cat, loading: true };
    renderResults();
    try {
      const pts = sampleLine(r.coords, 110, r.cum);
      const line = pts.map((p) => p.point), cum = pts.map((p) => p.along);
      const list = await api.categoryAlong(cat, line, cum, { radius: D.mode === "car" || D.mode === "truck" ? 700 : 400 });
      if (!isCurrent() || !D.along || D.along.cat !== cat) return;
      D.along = { cat, list };
      list.forEach((p) => { app.placeCache.set(p.id, p); alongMarkers.push(app.map.addMarker({ lon: p.lon, lat: p.lat, el: poiMarker(cat.icon, { title: p.name, onclick: () => alongMenu(p) }), z: 2 })); });
    } catch (e) { if (D.along) D.along = { cat, error: e.message }; }
    if (isCurrent()) renderResults();
  };
  const alongMenu = (p) => {
    const el = [...results.querySelectorAll(".fm-along .item")].find((b) => b.dataset.id === p.id);
    el ? el.scrollIntoView({ block: "nearest" }) : null;
    menu(el || results, [
      { label: "Add as a stop", icon: "add", onclick: () => { if (D.points.length - 2 >= MAX_STOPS) return toast(`Up to ${MAX_STOPS} stops`); D.points.splice(D.points.length - 1, 0, fromPlace(p)); D.key = null; D.fixed = null; renderWps(); sync(); } },
      { label: "Show details", icon: "info", onclick: () => app.openPlace(p) },
    ]);
  };
  const alongDialog = () => {
    const cats = api.CATEGORIES.filter((c) => c.along);
    dialog({ title: "Search along the route", body: h("div.chips.fm-alongcats", cats.map((c) => h("button.chip", { type: "button", onclick: (e) => { e.currentTarget.closest(".backdrop").querySelector(".actions .btn")?.click(); searchAlong(c); } }, ico(c.icon), c.label))) });
  };

  /* ---- save offline */
  const saveOffline = async (r) => {
    const pts = D.points.map((p) => p.me && Loc.last ? { lat: Loc.last.lat, lon: Loc.last.lon, label: "Start" } : p);
    const saved = D.points; D.points = pts; const query = toQuery(); D.points = saved;
    const name = `${api.MODES[D.mode].label}: ${pts[0].label || "Start"} → ${pts.at(-1).label}`;
    await data.saveTrack({ name, points: r.coords.map((c) => [c[0], c[1], null, null]), stats: { distance: r.distance, duration: r.duration, avgSpeed: 0, maxSpeed: 0, gain: 0, loss: 0, hasEle: false },
      source: "route", route: r, query, mode: D.mode });
    const ok = await persistStorage();
    toast(ok ? "Route saved for offline use" : "Route saved on this device", { action: "View", onAction: () => app.go("/tracks") });
  };

  /* ---- results */
  const renderResults = () => {
    clear(results);
    showRouteMarks();
    if (D.loading) { results.append(loadingBox(D.loading === "locating" ? "Finding your location…" : M().transit ? "Finding connections…" : "Planning your route…")); return; }
    if (D.locError) { results.append(locNotice(D.locError, () => { D.key = null; sync(); }, focusStart)); return; }
    if (D.error) { results.append(errorBox(D.error, D.retryable ? () => { D.key = null; sync(); } : null)); return; }
    if (!D.points.every(isSet)) { results.append(h("p.muted.fm-hint", D.points.filter((p) => !isSet(p)).length === D.points.length ? "Choose where you're going." : "Choose a start and a destination.")); return; }
    if (M().transit) return renderTransit();
    if (!D.routes.length) return;
    const r = D.routes[D.sel];
    if (r.fallback) results.append(h("p.fm-note-warn.small", ico("info"), h("span", r.ignoredAvoid ? "The main router is unavailable, so this backup route can't avoid tolls, highways or ferries." : r.source === "osrm-demo" ? "Using the backup router (OSRM demo server)." : "Using the backup router (OSRM).")));
    results.append(h("div.fm-alts", D.routes.map((rt, i) => h("button.fm-alt" + (i === D.sel ? ".on" : ""), {
      type: "button", "aria-pressed": i === D.sel ? "true" : "false",
      onclick: () => selectAlt(i),
    },
      h("span.fm-alt-time", durText(rt.duration)),
      h("span.fm-alt-sub", distText(rt.distance), " · arrive ", etaText(rt.duration)),
      rt.summary ? h("span.fm-alt-via", "via " + rt.summary) : (i === 0 && D.routes.length > 1 ? h("span.fm-alt-via", "Fastest") : null),
      altFlags(rt)))));
    results.append(compareSection());
    const startLabel = D.points[0].me ? "Start" : "Start from here";
    results.append(h("div.fm-actions",
      h("button.btn.primary", { type: "button", onclick: () => go(false) }, ico("navigation"), h("span", startLabel)),
      h("button.btn", { type: "button", onclick: () => go(true), title: "Replays the route with a simulated position, for testing without GPS" }, ico("play"), h("span", "Simulate")),
      ibtn("cloud", "Weather along the route", () => weatherAlongDialog(r)),
      ibtn("search", "Search along the route", alongDialog),
      ibtn("more", "More route options", (e) => menu(e, [
        { label: "Share directions…", icon: "share", onclick: () => shareRoute(D.points.at(-1).label, location.origin + location.pathname + "#/directions?" + toQuery()) },
        { label: "Save route offline", icon: "offline", onclick: () => saveOffline(r) },
        { label: "Weather along the route", icon: "cloud", onclick: () => weatherAlongDialog(r) },
        { label: "Search along the route…", icon: "search", onclick: alongDialog },
        { label: "Steps with landmarks (screen reader)", icon: "accessible", onclick: () => landmarkDialog(r) },
        { label: "How far can I get from the start?", icon: "reach", onclick: () => { const p = D.points[0]; const ll = p.me ? Loc.last : p; if (ll) app.go(`/reach?lat=${(+ll.lat).toFixed(5)}&lon=${(+ll.lon).toFixed(5)}&mode=${D.mode}`); } },
        "-",
        { label: "Download route as GPX", icon: "download", onclick: () => {
          const name = `Route to ${D.points.at(-1).label}`;
          downloadBlob(new Blob([toGPX({ name, points: r.coords.map((c) => [c[0], c[1], null, null]) })], { type: "application/gpx+xml" }), name.replace(/[^\w\- ]+/g, "").trim() + ".gpx");
        } },
        { label: "Download route as KML", icon: "download", onclick: () => {
          const name = `Route to ${D.points.at(-1).label}`;
          downloadBlob(new Blob([toKML({ name, tracks: [{ name, points: r.coords }], places: D.points.filter((p) => !p.me && isSet(p)).map((p) => ({ name: p.label, lat: p.lat, lon: p.lon })) })], { type: "application/vnd.google-earth.kml+xml" }), name.replace(/[^\w\- ]+/g, "").trim() + ".kml");
        } },
        { label: "Print directions", icon: "file", onclick: () => printRoute() },
        { label: "Trip cost settings…", icon: "fuel", onclick: () => import("./tripcost.js").then((m) => m.costDialog()) },
        { label: "Show whole route", icon: "route", onclick: () => app.fitBounds(r.bbox) },
      ]))));
    results.append(costLine(r, D.mode));
    if (r.legs && r.legs.length > 1) results.append(stopsBox(r));
    results.append(routeNotes(r));
    results.append(extrasFor(r));
    // Elevation profile for bike / walk / hike.
    if (M().elev) results.append(elevBox(r));
    if (D.along) results.append(alongBox());
    results.append(h("div.fm-sec", `${r.steps.length} steps`));
    results.append(h("ol.fm-steps", r.steps.map((s) => h("li", h("button.fm-step", { type: "button", onclick: () => { app.focus(s.location[0], s.location[1], 17); if (isMobile()) app.sheet.set("peek", { peek: 220 }); } },
      maneuverIcon(s), h("span.grow", cleanIf(s.text), s.lanes ? lanesEl(s.lanes, true) : null), s.type !== "arrive" && s.distance > 0 ? h("span.muted.small", distText(s.distance)) : null)))));
  };

  // Arrival time at each stop of a multi-stop route.
  const stopsBox = (r) => {
    const etas = stopEtas(r);
    return h("div.fm-stopetas", h("div.fm-sec", "Stops"), h("ol.fm-stoplist", etas.map((e, i) => {
      const p = D.points[i + 1] || {};
      const last = i === etas.length - 1;
      return h("li", h("span.fm-wpdot", { dataset: { role: last ? "dest" : "stop" } }, last ? "" : String(i + 1)),
        h("span.grow", p.me ? "Your location" : cleanIf(p.label) || (last ? "Destination" : "Stop " + (i + 1))),
        h("span.muted.small", `${distText(e.distance)} · ${durText(e.duration)} · `, h("b", fmt.clock(e.at))));
    })));
  };

  // Rain at arrival, bike-share stations (bike mode) and steps on walking routes.
  // Kept per route so re-renders (selecting an alternative, etc.) don't refetch.
  const notesFor = new WeakMap();
  const routeNotes = (r) => {
    const k = D.mode + "|" + toQuery();
    const hit = notesFor.get(r);
    if (hit && hit.k === k) return hit.el;
    const dest = D.points.at(-1), start = D.points[0].me ? (app.lastPos && app.lastPos()) : D.points[0];
    const el = h("div.fm-routenotes");
    if (dest && !dest.me) el.append(rainNote(+dest.lat, +dest.lon, { arriveIn: r.duration }));
    if (D.mode === "bike" && start && dest && !dest.me && D.points.length === 2) {
      el.append(bikeShareSuggestion([+start.lon, +start.lat], [+dest.lon, +dest.lat], (pick, drop) => {
        D.points = [D.points[0], fromPlace({ name: pick.name, lat: pick.lat, lon: pick.lon }), fromPlace({ name: drop.name, lat: drop.lat, lon: drop.lon }), D.points[1]];
        D.key = null; D.fixed = null; renderWps(); sync();
        toast("Cycling between the bike-share stations. Walk the first and last bits.");
      }));
    }
    if (["foot", "wheelchair", "hike"].includes(D.mode) && r.distance < 25000) el.append(stepFreeNote(r, D.mode));
    notesFor.set(r, { k, el });
    return el;
  };

  // Leave-by planner, speed cameras and break suggestions (driving modes).
  const extrasMemo = new WeakMap();
  const extrasFor = (r) => {
    const k = D.mode + "|" + toQuery();
    const hit = extrasMemo.get(r);
    if (hit && hit.k === k) return hit.el;
    const el = routeExtras(r, D.mode, { onMarks });
    extrasMemo.set(r, { k, el });
    return el;
  };

  const elevBox = (r) => {
    const box = h("div.fm-elevbox");
    const show = (prof) => {
      clear(box);
      if (!prof || prof.length < 2) { box.append(h("p.muted.small.fm-hint", "No elevation data for this route.")); return; }
      const c = climb(prof.map((p) => p[1]));
      box.append(h("div.fm-sec", "Elevation"), h("div.fm-stats", h("div.fm-stat", h("span", "Climb"), h("b", "↑ " + eleText(c.gain))), h("div.fm-stat", h("span", "Descent"), h("b", "↓ " + eleText(c.loss))),
        h("div.fm-stat", h("span", "Highest"), h("b", eleText(Math.max(...prof.map((p) => p[1])))))),
      lineChart(prof, { label: "Elevation", yText: (v) => eleText(v), xText: (v) => distText(v) }));
      scrubChart(box.querySelector(".fm-elev"), prof, r);
    };
    const cached = D.elev.get(r);
    if (cached) show(cached);
    else {
      box.append(h("div.fm-loading.small", h("div.spinner.sm"), h("span.muted", "Loading elevation…")));
      // Online services first; terrain tiles (AWS open data) as the fallback.
      api.elevationProfile(r.coords).catch((e) => profileLocal(r.coords).then((p) => { if (!p) throw e; return p; }))
        .then((prof) => { D.elev.set(r, prof); if (box.isConnected) show(prof); })
        .catch((e) => { clear(box).append(h("p.muted.small.fm-hint", e.message)); });
    }
    return box;
  };

  // Point at the elevation chart (or move along it with ←/→) to see that spot on the map.
  const scrubChart = (el, prof, r) => {
    if (!el) return;
    const svg = el.querySelector(".fm-elevsvg");
    const tip = h("div.fm-elevtip", { hidden: true, "aria-live": "polite" });
    const cursor = h("i.fm-elevcur", { hidden: true });
    svg.append(cursor); el.append(tip);
    svg.tabIndex = 0;
    svg.setAttribute("aria-label", "Elevation chart. Use the left and right arrow keys to move along the route.");
    svg.dataset.nav = "off";
    let mk = null, frac = 0;
    const x0 = prof[0][0], x1 = prof.at(-1)[0];
    const show = (f) => {
      frac = Math.max(0, Math.min(1, f));
      const x = x0 + (x1 - x0) * frac;
      let k = 0;
      while (k < prof.length - 1 && prof[k + 1][0] <= x) k++;
      const ele = prof[k][1];
      const at = pointAlong(r.coords, r.cum, frac * r.cum.at(-1));
      if (!mk) mk = app.map.addMarker({ lon: at.point[0], lat: at.point[1], z: 5, el: dotMarker("scrub", "Elevation chart position") });
      else mk.setLngLat(at.point[0], at.point[1]);
      cursor.hidden = false; cursor.style.left = (frac * 100).toFixed(2) + "%";
      tip.hidden = false; tip.textContent = `${distText(x - x0)} · ${eleText(ele)}`;
    };
    const hide = () => { if (mk) { mk.remove(); mk = null; } cursor.hidden = true; tip.hidden = true; };
    const fromEvent = (e) => { const rc = svg.getBoundingClientRect(); show((e.clientX - rc.left) / (rc.width || 1)); };
    svg.addEventListener("pointermove", fromEvent);
    svg.addEventListener("pointerdown", fromEvent);
    svg.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hide(); });
    svg.addEventListener("blur", hide);
    svg.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); show(frac + (e.key === "ArrowRight" ? 0.02 : -0.02)); }
      else if (e.key === "Escape") hide();
    });
    app.onLeave(hide);
  };

  const alongBox = () => {
    const a = D.along;
    const box = h("div.fm-along", h("div.fm-sec.row", h("span.grow", `${a.cat.label} along the route`), h("button.linkbtn", { type: "button", onclick: () => { clearAlong(); renderResults(); } }, "Clear")));
    if (a.loading) box.append(loadingBox("Searching along the route…"));
    else if (a.error) box.append(errorBox(a.error, () => searchAlong(a.cat)));
    else if (!a.list.length) box.append(h("p.muted.small.fm-hint", "Nothing found near the route."));
    else box.append(h("div.list", a.list.slice(0, 30).map((p) => h("button.item", { type: "button", dataset: { id: p.id }, onclick: (e) => alongMenu({ ...p, _el: e.currentTarget }) },
      h("span.thumb", ico(a.cat.icon)), h("span.meta", h("span.title", cleanIf(p.name)), h("span.sub", `${distText(p.along)} along · ${distText(p.dist)} off route`))))));
    return box;
  };

  /* ---- transit results */
  const renderTransit = () => {
    if (!D.its.length) { results.append(h("p.muted.fm-hint", "No public transport connections found. Transitous covers many, but not all, regions.")); return; }
    results.append(h("div.fm-alts", D.its.map((it, i) => h("button.fm-alt.fm-tralt" + (i === D.sel ? ".on" : ""), {
      type: "button", "aria-pressed": i === D.sel ? "true" : "false", onclick: () => selectAlt(i),
    },
      h("span.fm-alt-time", durText(it.duration)),
      h("span.fm-alt-sub", `${fmt.clock(it.start)} – ${fmt.clock(it.end)} · ${it.transfers ? it.transfers + (it.transfers === 1 ? " change" : " changes") : "direct"}`),
      h("span.fm-legs", it.legs.filter((l) => !l.walk || l.duration > 120).map((l) => l.walk ? h("span.fm-walkleg", ico("walk"), Math.round(l.duration / 60) + "") : lineBadge(l)))))));
    results.append(compareSection());
    const it = D.its[D.sel];
    results.append(h("div.fm-sec", "Journey"), h("ol.fm-tlegs", it.legs.map((l) => h("li" + (l.walk ? ".walk" : ""), { style: !l.walk && l.color ? { "--leg": l.color } : null },
      h("div.fm-tltime", fmt.clock(l.start), l.realTime && l.schedStart && Math.abs(l.start - l.schedStart) > 59e3 ? h("s.muted.small", fmt.clock(l.schedStart)) : null),
      h("div.fm-tlbody",
        h("b", cleanIf(l.from + (l.fromTrack ? ` · platform ${l.fromTrack}` : ""))),
        l.walk ? h("div.muted.small", `Walk ${durText(l.duration)}${l.distance ? " · " + distText(l.distance) : ""}`)
          : h("div.row.small", lineBadge(l), h("span", cleanIf(`${l.label}${l.headsign ? " towards " + l.headsign : ""}`))),
        !l.walk ? h("div.muted.small", `${l.stops ? l.stops + " stops · " : ""}${durText(l.duration)}${l.agency ? " · " + cleanIf(l.agency) : ""}${l.realTime ? " · live" : ""}${l.cancelled ? " · CANCELED" : ""}`) : null)))),
    h("div.fm-tldest", h("span.fm-tltime", fmt.clock(it.end)), h("b", cleanIf(D.points.at(-1).label) || "Destination")),
    h("p.muted.small.fm-credit", "Timetables from ", h("a", { href: "https://transitous.org", target: "_blank", rel: "noopener" }, "Transitous"), " (community-run, open data). Check with the operator before you travel."));
  };

  const printRoute = () => {
    const transit = M().transit, r = D.routes[D.sel];
    if (transit || !r) { toast(transit ? "Printing works for road routes" : "Plan a route first"); return; }
    printDirections({ title: `Directions to ${D.points.at(-1).label || "destination"}`, mode: M().label, stops: D.points.map((p) => p.me ? "Your location" : p.label),
      route: r, etas: stopEtas(r).map((e) => e.at), dist: distText, dur: durText });
  };
  app.refreshDirections = () => { if (isCurrent() && D.active) renderResults(); };

  const go = (simulate) => {
    const r = D.routes[D.sel];
    if (!r) return;
    const waypoints = D.points.map((p) => p.me ? null : [p.lon, p.lat]);
    startNavigation({ route: r, waypoints, mode: D.mode, destName: D.points.at(-1).me ? "" : D.points.at(-1).label, simulate, avoid: modeAvoid(), exclude: D.exclude.slice() });
  };

  // Puts the "Your location" field (or the first one) in focus so the user
  // can type a starting point instead.
  const focusStart = () => {
    const i = Math.max(0, D.points.findIndex((p) => p.me));
    const inp = wps.querySelectorAll("input")[i];
    if (!inp) return;
    inp.focus();
  };
  // Shows the points we already know (destination, typed stops) while there's
  // no route yet: without location permission the map used to stay on the
  // whole world. Leaves the camera alone when the only point is already in
  // comfortable view at street level (e.g. coming from its place sheet).
  const showKnown = () => {
    const box = knownBox(D.points, Loc.last);
    if (!box) return;
    const single = box[0] === box[2] && box[1] === box[3];
    if (single && app.map.zoom >= 14 && app.inView(box[0], box[1])) return;
    app.fitBounds(box, 16);
  };

  /* ---- routing */
  const sync = async () => {
    app.setHash("/directions?" + toQuery());
    renderMarkers();
    D.locError = null;
    if (!D.points.every(isSet)) { D.routes = []; D.its = []; D.error = null; D.loading = false; renderResults(); app.map.redraw(); showKnown(); return; }
    // A route opened from "saved offline": keep it as long as nothing changed.
    if (D.fixed && D.fixed === toQuery() && D.routes.length) { D.loading = false; D.error = null; renderResults(); app.map.redraw(); app.fitBounds(D.routes[0].bbox, 17); return; }
    if (D.points.some((p) => p.me)) {
      const fresh = Loc.last && Date.now() - Loc.last.timestamp < 60000;
      if (!fresh) {
        D.loading = "locating"; D.error = null; renderResults();
        showKnown();
        try { await app.locate({ quiet: true }); }
        catch (e) {
          if (!isCurrent()) return;
          D.loading = false; D.error = null; D.locError = e; D.routes = []; D.its = []; renderResults(); app.map.redraw();
          showKnown();
          return;
        }
        if (!isCurrent()) return;
      }
    }
    const pts = D.points.map((p) => p.me ? [Loc.last.lon, Loc.last.lat] : [p.lon, p.lat]);
    const transit = M().transit;
    const key = D.mode + "|" + modeAvoid().join(",") + "|" + (transit ? "" : D.exclude.map((p) => p.map((x) => x.toFixed(5)).join(",")).join(";")) + "|" + (transit ? D.when.kind + (D.when.time ? +D.when.time : "") : "") + "|" + pts.map((p) => p.map((x) => x.toFixed(5)).join(",")).join(";");
    if (key === D.key && (D.routes.length || D.its.length)) { renderResults(); app.map.redraw(); return; }
    D.ctl && D.ctl.abort();
    const ctl = D.ctl = new AbortController();
    D.loading = true; D.error = null; renderResults();
    try {
      if (transit) {
        const res = await svc.transitPlan(pts[0], pts[pts.length - 1], { time: D.when.kind === "now" ? null : D.when.time, arriveBy: D.when.kind === "arrive", signal: ctl.signal });
        if (ctl.signal.aborted || !isCurrent()) return;
        D.its = res.itineraries; D.routes = []; D.sel = 0; D.key = key; D.loading = false;
        renderResults();
        if (D.its[0]) app.fitBounds(D.its[0].bbox, 17);
      } else {
        const routes = await api.route(D.mode, pts, { signal: ctl.signal, avoid: modeAvoid(), exclude: D.exclude });
        if (ctl.signal.aborted || !isCurrent()) return;
        D.routes = routes; D.its = []; D.sel = 0; D.key = key; D.loading = false;
        renderResults();
        app.fitBounds(routes[0].bbox, 17);
      }
      app.map.redraw();
    } catch (e) {
      if (e.name === "AbortError" || !isCurrent()) return;
      D.loading = false; D.routes = []; D.its = []; D.error = e.message; D.retryable = e.retryable !== false;
      renderResults(); app.map.redraw();
    }
  };

  app.onLeave(() => {
    D.active = false;
    D.ctl && D.ctl.abort();
    markers.forEach((mk) => mk.remove());
    clearAlong();
    clearRouteMarks();
    app.root.classList.remove("picking");
    if (navigating()) stopNavigation({ toDirections: false });
    app.map.redraw();
  });

  renderModes();
  renderOpts();
  renderWps();
  if ((D.routes.length || D.its.length) && D.key) { renderResults(); renderMarkers(); }
  sync();
  // Focus the first empty field on desktop.
  setTimeout(() => {
    if (!isCurrent()) return;
    const i = D.points.findIndex((p) => !isSet(p));
    if (i >= 0 && !matchMedia("(pointer: coarse)").matches) wps.querySelectorAll("input")[i]?.focus();
  }, 50);
  return node;
}

// Compact notice when "Your location" can't be found: what happened, plus
// "Type a starting point" (focuses the start field) and "Try again".
export function locNotice(err, onRetry, onType) {
  const msg = err && err.denied ? "Location is off for this site, so directions can't start from where you are." : (err && err.message) || "Can't find your location.";
  return h("div.fm-locnote", { role: "status" },
    ico("myLocation"),
    h("div.grow", h("p.small", msg),
      h("div.row.wrap.fm-locnote-btns",
        h("button.btn.sm.primary", { type: "button", onclick: onType }, ico("search"), "Type a starting point"),
        onRetry ? h("button.btn.sm.ghost", { type: "button", onclick: onRetry }, "Try again") : null)));
}

const AVOID_ICON = { tolls: "atm", highways: "car", ferries: "directions", unpaved: "terrain" };
// Short "Tolls · Ferry · Unpaved" line on each alternative's card.
function altFlags(rt) {
  const f = routeFlags(rt);
  const tags = [f.toll > 0 ? "Tolls" : null, f.ferry > 0 ? "Ferry" : null, f.unpaved > 0 ? "Unpaved roads" : null].filter(Boolean);
  return tags.length ? h("span.fm-alt-via.fm-altflags", tags.join(" · ")) : null;
}
const localInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

// Lane guidance: arrows for each lane, the ones to use highlighted.
const LANE_ROT = { left: -90, "slight left": -45, "sharp left": -135, straight: 0, right: 90, "slight right": 45, "sharp right": 135, uturn: 180, none: 0 };
export function lanesEl(lanes, small = false) {
  return h("span.fm-lanes" + (small ? ".sm" : ""), { "aria-label": `${lanes.filter((l) => l.valid).length} of ${lanes.length} lanes` },
    lanes.map((l) => {
      const dir = l.ind.find((x) => l.valid && x) || l.ind[0] || "straight";
      return h("i.fm-lane" + (l.valid ? ".ok" : ""), { html: `<svg viewBox="0 0 24 24" style="transform:rotate(${LANE_ROT[dir] ?? 0}deg)"><path d="M12 3l6 7h-4v11h-4V10H6z"/></svg>` });
    }));
}

export const directionsQuery = toQuery;
export const directionsState = D;
void haversine; void cumulative;
