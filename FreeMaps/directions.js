// Directions: from / stops / to, travel modes, alternatives, step list,
// the route line on the map, and the hand-off to navigation.
import { h, clear, menu, debounce, shareOrCopy, downloadBlob, toast } from "../core/core.js";
import * as api from "./api.js";
import * as data from "./data.js";
import { Loc } from "./location.js";
import { formatLatLon, haversine, toGPX, parseLatLon } from "./geo.js";
import { app, ico, ibtn, header, errorBox, loadingBox, maneuverIcon, pinMarker, dotMarker, etaText, distText, durText } from "./ui.js";
import { startNavigation, navigating, stopNavigation } from "./navui.js";

const MAX_STOPS = 8;
const me = () => ({ me: true, label: "Your location" });
const empty = () => ({ label: "" });
const fromPlace = (p) => ({ label: p.name || formatLatLon(p.lat, p.lon), lon: +p.lon, lat: +p.lat, id: p.id });
const isSet = (pt) => pt && (pt.me || (isFinite(pt.lat) && isFinite(pt.lon)));

export const D = { mode: null, points: [me(), empty()], routes: [], sel: 0, error: null, retryable: true, loading: false, key: null, ctl: null, active: false };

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
  return true;
}

// Entry point used by place sheets and the map menu.
export function setDirections({ to, from, addStop } = {}) {
  if (!D.mode) D.mode = app.store.get("mode", "car");
  if (to) D.points = [D.points[0] && isSet(D.points[0]) && D.active ? D.points[0] : me(), fromPlace(to)];
  if (from) D.points = [fromPlace(from), D.points.length && isSet(D.points[D.points.length - 1]) && !D.points[D.points.length - 1].me ? D.points[D.points.length - 1] : empty()];
  if (addStop) {
    if (D.points.length - 2 >= MAX_STOPS) { toast(`Up to ${MAX_STOPS} stops`); return; }
    D.points.splice(D.points.length - 1, 0, fromPlace(addStop));
  }
  D.key = null;
  const path = "/directions?" + toQuery();
  D.active ? app.replace(path) : app.go(path);
}
app.directionsActive = () => D.active;

/* ------------------------------------------------ route layer */
export function initRouteLayer() {
  app.map.addLayer({
    id: "routes", z: 20,
    draw(ctx, m) {
      const nav = app.navRoute;
      const routes = nav ? [nav.route] : D.active ? D.routes : [];
      if (!routes.length) return;
      const sel = nav ? 0 : D.sel;
      const line = (pts, w, col) => {
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke();
      };
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      const W = m.zoom > 15 ? 8 : m.zoom > 12 ? 6.5 : 5;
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

// Picks the alternative route closest to a tap (within 16 px).
function hitRoute(pt) {
  let best = -1, bestD = 16;
  D.routes.forEach((r, i) => {
    const pts = app.map.projectLine(r.coords);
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
  const wps = h("div.fm-wps");
  const results = h("div.fm-routes", { "aria-live": "polite" });
  const node = h("div.fm-dir", header("Directions", { onClose: () => app.home() }), modes, wps, results);
  let markers = [];
  let pickIndex = -1;

  const renderModes = () => {
    clear(modes).append(...Object.values(api.MODES).map((m) => h("button.chip" + (m.id === D.mode ? ".on" : ""), {
      type: "button", role: "tab", "aria-selected": m.id === D.mode ? "true" : "false",
      onclick: () => { if (D.mode === m.id) return; D.mode = m.id; app.store.set("mode", m.id); D.key = null; renderModes(); sync(); },
    }, ico(m.icon), m.label)));
  };

  const renderMarkers = () => {
    markers.forEach((mk) => mk.remove()); markers = [];
    D.points.forEach((pt, i) => {
      if (!isSet(pt) || pt.me) return;
      const last = i === D.points.length - 1;
      const el = i === 0 ? dotMarker("start", pt.label) : last ? pinMarker("flag", { title: pt.label, color: "#e0405e" }) : pinMarker("", { label: String(i), title: pt.label, color: "#2f6fed" });
      markers.push(app.map.addMarker({ lon: pt.lon, lat: pt.lat, el, z: last ? 4 : 3 }));
    });
  };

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
      const row = h("div.fm-wp", { dataset: { role } },
        h("span.fm-wpdot", { dataset: { role } }, role === "stop" ? String(i) : ""),
        h("div.fm-wpin", inp, drop),
        n > 2 ? h("div.fm-wpbtns",
          ibtn("arrowUp", "Move up", () => move(i, -1), "sm"),
          ibtn("arrowDown", "Move down", () => move(i, 1), "sm"),
          ibtn("close", "Remove", () => { D.points.splice(i, 1); D.key = null; renderWps(); sync(); }, "sm")) : null);
      if (i === 0 && n === 2) row.append(ibtn("swap", "Swap start and destination", () => { D.points.reverse(); D.key = null; renderWps(); sync(); }, "fm-swap"));
      wireInput(inp, drop, i);
      wps.append(row);
    });
    if (n - 2 < MAX_STOPS) wps.append(h("button.btn.ghost.sm.fm-addstop", { type: "button", onclick: () => {
      D.points.splice(n - 1, 0, empty()); renderWps(); wps.querySelectorAll("input")[n - 1].focus();
    } }, ico("add"), "Add stop"));
  };
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= D.points.length) return;
    [D.points[i], D.points[j]] = [D.points[j], D.points[i]];
    D.key = null; renderWps(); sync();
  };

  const choose = (i, pt) => { D.points[i] = pt; D.key = null; renderWps(); sync(); };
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
      const home = await data.getKind("home"), work = await data.getKind("work");
      if (home) drop.append(option("home", "Home", home.address || home.name, () => choose(i, { ...fromPlace(home), label: "Home" })));
      if (work) drop.append(option("work", "Work", work.address || work.name, () => choose(i, { ...fromPlace(work), label: "Work" })));
      data.getRecent().slice(0, 5).forEach((r) => drop.append(option("history", r.name, r.address, () => choose(i, fromPlace(r)))));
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
        res.forEach((p) => drop.append(option(p.icon, p.name, p.address, () => { data.addRecent(p); choose(i, fromPlace(p)); })));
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
    const t = toast("Tap the map to choose the point", { ms: 8000, action: "Cancel", onAction: () => { pickIndex = -1; app.root.classList.remove("picking"); } });
    if (window.matchMedia("(max-width: 760px)").matches) app.sheet.set("peek", { peek: 120 });
    void t;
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
    if (hit >= 0 && hit !== D.sel) { D.sel = hit; renderResults(); app.map.redraw(); return true; }
    return false;
  };

  /* ---- results */
  const renderResults = () => {
    clear(results);
    if (D.loading) { results.append(loadingBox(D.loading === "locating" ? "Finding your location…" : "Planning your route…")); return; }
    if (D.error) { results.append(errorBox(D.error, D.retryable ? () => { D.key = null; sync(); } : null)); return; }
    if (!D.points.every(isSet)) { results.append(h("p.muted.fm-hint", D.points.filter((p) => !isSet(p)).length === D.points.length ? "Choose where you're going." : "Choose a start and a destination.")); return; }
    if (!D.routes.length) return;
    const r = D.routes[D.sel];
    results.append(h("div.fm-alts", D.routes.map((rt, i) => h("button.fm-alt" + (i === D.sel ? ".on" : ""), {
      type: "button", "aria-pressed": i === D.sel ? "true" : "false",
      onclick: () => { D.sel = i; renderResults(); app.map.redraw(); },
    },
      h("span.fm-alt-time", durText(rt.duration)),
      h("span.fm-alt-sub", distText(rt.distance), " · arrive ", etaText(rt.duration)),
      rt.summary ? h("span.fm-alt-via", "via " + rt.summary) : (i === 0 && D.routes.length > 1 ? h("span.fm-alt-via", "Fastest") : null)))));
    const startLabel = D.points[0].me ? "Start" : "Start from here";
    results.append(h("div.fm-actions",
      h("button.btn.primary", { type: "button", onclick: () => go(false) }, ico("navigation"), h("span", startLabel)),
      h("button.btn", { type: "button", onclick: () => go(true), title: "Replays the route with a simulated position, for testing without GPS" }, ico("play"), h("span", "Simulate")),
      ibtn("more", "More route options", (e) => menu(e, [
        { label: "Share directions", icon: "share", onclick: () => shareOrCopy({ title: "Directions", text: `Directions to ${D.points.at(-1).label}`, url: location.origin + location.pathname + "#/directions?" + toQuery() }) },
        { label: "Download route as GPX", icon: "download", onclick: () => {
          const name = `Route to ${D.points.at(-1).label}`;
          downloadBlob(new Blob([toGPX({ name, points: r.coords.map((c) => [c[0], c[1], null, null]) })], { type: "application/gpx+xml" }), name.replace(/[^\w\- ]+/g, "").trim() + ".gpx");
        } },
        { label: "Show whole route", icon: "route", onclick: () => app.fitBounds(r.bbox) },
      ]))));
    results.append(h("div.fm-sec", `${r.steps.length} steps`));
    results.append(h("ol.fm-steps", r.steps.map((s) => h("li", h("button.fm-step", { type: "button", onclick: () => { app.focus(s.location[0], s.location[1], 17); if (window.matchMedia("(max-width: 760px)").matches) app.sheet.set("peek", { peek: 220 }); } },
      maneuverIcon(s), h("span.grow", s.text), s.type !== "arrive" && s.distance > 0 ? h("span.muted.small", distText(s.distance)) : null)))));
  };

  const go = (simulate) => {
    const r = D.routes[D.sel];
    if (!r) return;
    const waypoints = D.points.map((p) => p.me ? null : [p.lon, p.lat]);
    startNavigation({ route: r, waypoints, mode: D.mode, destName: D.points.at(-1).me ? "" : D.points.at(-1).label, simulate });
  };

  /* ---- routing */
  const sync = async () => {
    app.setHash("/directions?" + toQuery());
    renderMarkers();
    if (!D.points.every(isSet)) { D.routes = []; D.error = null; D.loading = false; renderResults(); app.map.redraw(); return; }
    let pts;
    if (D.points.some((p) => p.me)) {
      const fresh = Loc.last && Date.now() - Loc.last.timestamp < 60000;
      if (!fresh) {
        D.loading = "locating"; D.error = null; renderResults();
        try { await app.locate({ quiet: true }); }
        catch (e) {
          if (!isCurrent()) return;
          D.loading = false; D.error = e.message + " You can also type a starting point."; D.retryable = true; D.routes = []; renderResults(); app.map.redraw();
          return;
        }
        if (!isCurrent()) return;
      }
    }
    pts = D.points.map((p) => p.me ? [Loc.last.lon, Loc.last.lat] : [p.lon, p.lat]);
    const key = D.mode + "|" + pts.map((p) => p.map((x) => x.toFixed(5)).join(",")).join(";");
    if (key === D.key && D.routes.length) { renderResults(); app.map.redraw(); return; }
    D.ctl && D.ctl.abort();
    const ctl = D.ctl = new AbortController();
    D.loading = true; D.error = null; renderResults();
    try {
      const routes = await api.route(D.mode, pts, { signal: ctl.signal });
      if (ctl.signal.aborted || !isCurrent()) return;
      D.routes = routes; D.sel = 0; D.key = key; D.loading = false;
      renderResults();
      app.fitBounds(routes[0].bbox, 17);
      app.map.redraw();
    } catch (e) {
      if (e.name === "AbortError" || !isCurrent()) return;
      D.loading = false; D.routes = []; D.error = e.message; D.retryable = e.retryable !== false;
      renderResults(); app.map.redraw();
    }
  };

  app.onLeave(() => {
    D.active = false;
    D.ctl && D.ctl.abort();
    markers.forEach((mk) => mk.remove());
    app.root.classList.remove("picking");
    if (navigating()) stopNavigation({ toDirections: false });
    app.map.redraw();
  });

  renderModes();
  renderWps();
  if (D.routes.length && D.key) { renderResults(); renderMarkers(); }
  sync();
  // Focus the first empty field on desktop.
  setTimeout(() => {
    if (!isCurrent()) return;
    const i = D.points.findIndex((p) => !isSet(p));
    if (i >= 0 && !window.matchMedia("(pointer: coarse)").matches) wps.querySelectorAll("input")[i]?.focus();
  }, 50);
  return node;
}

export const directionsQuery = toQuery;
export const directionsState = D;
void haversine;
