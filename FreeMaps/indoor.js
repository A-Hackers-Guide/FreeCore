// Floors & entrances (#/indoor?lat=&lon=&name=): OpenStreetMap indoor
// mapping (rooms, corridors, shops, stairs, lifts, toilets per "level") for
// malls, stations, airports and other big buildings, with a floor switcher
// on the map and in the panel, entrances (step-free or not), and optional
// 2.5D building extrusion drawn on the device from the same data. One
// Overpass request per opened place, cached for 10 minutes by api.overpass.
import { h, clear, toast } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
import * as api from "./api.js";
import { haversine } from "./geo.js";
import { app, ico, ibtn, header, errorBox, loadingBox, distText } from "./ui.js";
import { indoorFeatures, onLevel, defaultLevel, levelLabel, levelNames, buildingHeight, entranceText, indoorWorthy } from "./levels.js";

export { indoorWorthy };
const I = { data: null, level: null, sel: null, three: false, view: false };
const KIND_STYLE = {
  room: ["#f6eedd", "#b9a27a"], shop: ["#fde7cf", "#d08a3c"], corridor: ["#ffffff", "#c9ced6"], area: ["#e8eef6", "#9fb0c6"], level: ["#f4f4f1", "#a9a9a0"],
  toilets: ["#dcecff", "#4a7fc0"], stairs: ["#e6e1f5", "#7b68b5"], elevator: ["#e6e1f5", "#7b68b5"], platform: ["#e3e7ea", "#7b8794"], wall: [null, "#6b6b6b"],
};
const DARK_STYLE = {
  room: ["#3a352b", "#8c7a58"], shop: ["#4a3a28", "#c98a45"], corridor: ["#2b2f36", "#5b626d"], area: ["#28313c", "#62738a"], level: ["#2a2c2f", "#606060"],
  toilets: ["#233449", "#5d8fd0"], stairs: ["#332e45", "#8f7cc9"], elevator: ["#332e45", "#8f7cc9"], platform: ["#2c3136", "#808b97"], wall: [null, "#9a9a9a"],
};
const isDark = () => (app.map && /^#[0-3]/.test(app.map.background || ""));

function ringPath(ctx, pts) { pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }

function drawIndoor(ctx, m) {
  if (!I.view || !I.data) return;
  const st = isDark() ? DARK_STYLE : KIND_STYLE;
  const z = m.zoom;
  if (I.three && z >= 15.5) draw3D(ctx, m);
  if (z < 16 || I.level == null) { drawEntrances(ctx, m); return; }
  const feats = I.data.feats.filter((f) => f.kind !== "building" && f.kind !== "part" && f.kind !== "entrance" && onLevel(f, I.level));
  // Areas first (big to small, so rooms sit on top of the level outline), then lines, then points.
  const polys = feats.filter((f) => f.geom.type === "poly").sort((a, b) => (a.kind === "level" ? -1 : 0) - (b.kind === "level" ? -1 : 0));
  ctx.lineJoin = "round";
  for (const f of polys) {
    const [fill, stroke] = st[f.kind] || st.room;
    ctx.beginPath();
    for (const r of f.geom.rings) ringPath(ctx, m.projectLine(r));
    if (fill) { ctx.fillStyle = fill; ctx.globalAlpha = 0.92; ctx.fill("evenodd"); ctx.globalAlpha = 1; }
    ctx.lineWidth = f.id === I.sel ? 3 : f.kind === "wall" ? 2 : 1; ctx.strokeStyle = f.id === I.sel ? app.accent : stroke; ctx.stroke();
  }
  for (const f of feats) if (f.geom.type === "line") {
    const [, stroke] = st[f.kind] || st.corridor;
    ctx.beginPath(); m.projectLine(f.geom.coords).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineWidth = f.kind === "wall" ? 2 : 3; ctx.strokeStyle = stroke; ctx.stroke();
  }
  // Labels and point features.
  ctx.font = "600 11px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const placed = [];
  for (const f of feats) {
    if (!f.center) continue;
    const [x, y] = m.project(f.center[0], f.center[1]);
    if (x < -40 || y < -20 || x > m.W + 40 || y > m.H + 20) continue;
    const pt = f.geom.type === "pt";
    if (pt || f.kind === "toilets" || f.kind === "elevator" || f.kind === "stairs") {
      const [, stroke] = st[f.kind] || st.shop;
      ctx.beginPath(); ctx.arc(x, y, f.id === I.sel ? 7 : 5, 0, Math.PI * 2); ctx.fillStyle = stroke; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = isDark() ? "#111" : "#fff"; ctx.stroke();
    }
    if (f.name && z >= 17.5 && !placed.some((p) => Math.abs(p[0] - x) < 70 && Math.abs(p[1] - y) < 14)) {
      placed.push([x, y]);
      ctx.lineWidth = 3; ctx.strokeStyle = isDark() ? "rgba(0,0,0,.85)" : "rgba(255,255,255,.9)"; ctx.strokeText(f.name.slice(0, 28), x, y + (pt ? 12 : 0));
      ctx.fillStyle = isDark() ? "#eee" : "#222"; ctx.fillText(f.name.slice(0, 28), x, y + (pt ? 12 : 0));
    }
  }
  drawEntrances(ctx, m);
}
function drawEntrances(ctx, m) {
  if (m.zoom < 16) return;
  for (const f of I.data.feats) {
    if (f.kind !== "entrance") continue;
    const [x, y] = m.project(f.center[0], f.center[1]);
    if (x < -10 || y < -10 || x > m.W + 10 || y > m.H + 10) continue;
    const s = f.id === I.sel ? 8 : 6;
    ctx.fillStyle = f.tags.wheelchair === "yes" ? "#1f9d6b" : f.tags.entrance === "main" ? "#2f6fed" : "#5b6472";
    ctx.fillRect(x - s, y - s, s * 2, s * 2);
    ctx.lineWidth = 1.5; ctx.strokeStyle = "#fff"; ctx.strokeRect(x - s, y - s, s * 2, s * 2);
    ctx.fillStyle = "#fff"; ctx.fillRect(x - 1.5, y - s + 3, 3, s * 2 - 6);
  }
}
// Oblique 2.5D: walls as quads between the footprint and the roof, roofs on top,
// painted far-to-near (top of the screen first). Capped at 400 buildings.
function draw3D(ctx, m) {
  const mpp = m.metersPerPixel();
  const k = Math.min(1.2, Math.max(0.35, (m.zoom - 15) / 3)) / mpp; // pixels per metre of height, grows as you zoom in
  const list = [];
  for (const f of I.data.feats) {
    if ((f.kind !== "building" && f.kind !== "part") || f.geom.type !== "poly") continue;
    const ring = m.projectLine(f.geom.rings[0]);
    let minY = Infinity, maxX = -Infinity, minX = Infinity;
    for (const p of ring) { if (p[1] < minY) minY = p[1]; if (p[0] > maxX) maxX = p[0]; if (p[0] < minX) minX = p[0]; }
    if (maxX < -50 || minX > m.W + 50 || minY > m.H + 50) continue;
    const ht = buildingHeight(f.tags);
    list.push({ ring, cy: ring.reduce((a, p) => a + p[1], 0) / ring.length, b: ht.base * k, t: Math.min(ht.top * k, m.H * 0.6), part: f.kind === "part" });
    if (list.length >= 400) break;
  }
  list.sort((a, b) => a.cy - b.cy);
  const dark = isDark();
  for (const B of list) {
    const lift = (p, d) => [p[0], p[1] - d];
    // Ring orientation decides which side of each edge is outside.
    let area = 0;
    for (let i = 1; i < B.ring.length; i++) area += B.ring[i - 1][0] * B.ring[i][1] - B.ring[i][0] * B.ring[i - 1][1];
    const sgn = area >= 0 ? 1 : -1;
    for (let i = 1; i < B.ring.length; i++) {
      const a = B.ring[i - 1], c = B.ring[i];
      const nx = sgn * (c[1] - a[1]), ny = -sgn * (c[0] - a[0]); // outward normal (screen, y down)
      if (ny <= 0) continue; // only walls facing the viewer (down the screen) can be seen
      const shade = 0.6 + 0.3 * ((nx / (Math.hypot(nx, ny) || 1) + 1) / 2);
      ctx.beginPath(); ctx.moveTo(...lift(a, B.b)); ctx.lineTo(...lift(c, B.b)); ctx.lineTo(...lift(c, B.t)); ctx.lineTo(...lift(a, B.t)); ctx.closePath();
      const v = Math.round((dark ? 70 : 200) * shade);
      ctx.fillStyle = `rgb(${v},${v - 4},${v - 10})`; ctx.fill();
    }
    ctx.beginPath(); ringPath(ctx, B.ring.map((p) => lift(p, B.t)));
    ctx.fillStyle = dark ? "#5a5a60" : B.part ? "#ece7dc" : "#f2eee6"; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = dark ? "#2a2a2e" : "#b8b0a2"; ctx.stroke();
  }
}

function hitFeature(pt) {
  if (!I.view || !I.data || app.map.zoom < 16) return null;
  let best = null, bd = 14;
  for (const f of I.data.feats) {
    if (!f.center || f.kind === "building" || f.kind === "part") continue;
    if (f.kind !== "entrance" && (I.level == null || !onLevel(f, I.level))) continue;
    if (f.kind !== "entrance" && !f.name && f.geom.type !== "pt") continue;
    const [x, y] = app.map.project(f.center[0], f.center[1]);
    const d = Math.hypot(x - pt[0], y - pt[1]);
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}

export function initIndoor() {
  I.three = !!app.store.get("buildings3d", false);
  app.map.addLayer({ id: "indoor", z: 14, draw: drawIndoor });
}

const query = (b) => {
  const bb = `(${b[1].toFixed(6)},${b[0].toFixed(6)},${b[3].toFixed(6)},${b[2].toFixed(6)})`;
  return `[out:json][timeout:25];(nwr["indoor"]${bb};nwr["level"]${bb};node["entrance"]${bb};way["building"]${bb};way["building:part"]${bb};relation["building"]["type"="multipolygon"]${bb};);out geom qt 3000;`;
};
function bboxAround(lat, lon, m) {
  const dLat = m / 111320, dLon = m / (111320 * Math.cos(lat * Math.PI / 180));
  return [lon - dLon, lat - dLat, lon + dLon, lat + dLat];
}

export function indoorView(params, q, isCurrent) {
  app.view("indoor", "half");
  app.setSearchText("");
  const lat = +q.lat, lon = +q.lon;
  if (!isFinite(lat) || !isFinite(lon)) return h("div", header("Floors & entrances", { onClose: app.back }), errorBox("No place was given."));
  const name = q.name || "";
  const radius = Math.max(60, Math.min(400, +q.r || 160));
  const subEl = h("span", name || "Around this point");
  const body = h("div.fm-indoor", loadingBox("Looking for floor plans on OpenStreetMap…"));
  const node = h("div", header("Floors & entrances", { sub: subEl, onClose: app.back }), body);
  const bar = h("div.fm-levelbar", { role: "radiogroup", "aria-label": "Floor", hidden: true });
  app.root.append(bar);
  I.view = true; I.sel = null; I.data = null; I.level = null;
  const ctl = new AbortController();
  const hit = (e) => {
    const f = hitFeature(e.point);
    if (!f) return false;
    I.sel = f.id; app.map.redraw(); render();
    const row = body.querySelector(`[data-fid="${f.id}"]`);
    if (row) { row.scrollIntoView({ block: "nearest" }); row.focus({ preventScroll: true }); }
    return true;
  };
  app.mapHitTests.unshift(hit);
  app.onLeave(() => {
    ctl.abort(); I.view = false; I.data = null; I.sel = null; bar.remove();
    const i = app.mapHitTests.indexOf(hit); if (i >= 0) app.mapHitTests.splice(i, 1);
    app.map.redraw();
  });
  if (app.map.zoom < 17.5 || !app.inView(lon, lat)) app.focus(lon, lat, Math.max(17.5, Math.min(18.5, app.map.zoom)));

  const setLevel = (l) => { I.level = l; I.sel = null; app.map.redraw(); render(); };
  const levelButtons = (names, cls) => I.data.levels.slice().reverse().map((l) => h("button" + cls + (l === I.level ? ".on" : ""), {
    type: "button", role: "radio", "aria-checked": String(l === I.level), title: "Level " + levelLabel(l), "aria-label": "Level " + levelLabel(l, names),
    onclick: () => setLevel(l),
    onkeydown: (e) => {
      const ls = I.data.levels, i = ls.indexOf(I.level);
      if (e.key === "ArrowUp" || e.key === "ArrowRight") { e.preventDefault(); if (i < ls.length - 1) { setLevel(ls[i + 1]); focusOn(); } }
      else if (e.key === "ArrowDown" || e.key === "ArrowLeft") { e.preventDefault(); if (i > 0) { setLevel(ls[i - 1]); focusOn(); } }
    },
    tabindex: l === I.level ? "0" : "-1",
  }, levelLabel(l, names)));
  const focusOn = () => setTimeout(() => (bar.querySelector(".on") || body.querySelector(".fm-levelchips .on"))?.focus(), 0);

  const render = () => {
    if (!isCurrent() || !I.data) return;
    const { feats, levels } = I.data;
    const names = levelNames(feats);
    const entrances = feats.filter((f) => f.kind === "entrance");
    const me = app.lastPos && app.lastPos();
    clear(bar);
    bar.hidden = levels.length < 2;
    if (levels.length >= 2) bar.append(...levelButtons(names, ".fm-levelbtn"));
    const onThis = I.level == null ? [] : feats.filter((f) => f.kind !== "building" && f.kind !== "part" && f.kind !== "entrance" && onLevel(f, I.level) && (f.name || f.kind === "toilets" || f.kind === "elevator" || f.kind === "stairs"));
    const by = (k) => onThis.filter((f) => f.kind === k);
    const named = onThis.filter((f) => f.name && !["toilets", "elevator", "stairs"].includes(f.kind)).sort((a, b) => a.name.localeCompare(b.name));
    const facilities = [["toilets", "wc", "Restrooms"], ["elevator", "accessible", "Elevators"], ["stairs", "floors", "Stairs"]].map(([k, icon, label]) => [by(k), icon, label]).filter(([l]) => l.length);
    const three = h("input", { type: "checkbox", checked: I.three, onchange: () => { I.three = three.checked; app.store.set("buildings3d", I.three); if (I.three && app.map.zoom < 16.5) app.focus(lon, lat, 17); app.map.redraw(); } });
    const fRow = (f, icon, sub) => h("button.item", { type: "button", dataset: { fid: f.id }, "aria-current": f.id === I.sel ? "true" : null,
      onclick: () => { I.sel = f.id; app.focus(f.center[0], f.center[1], Math.max(18, app.map.zoom)); app.map.redraw(); render(); } },
      h("span.thumb", ico(icon)), h("span.meta", h("span.title", cleanIf(f.name) || sub), f.name ? h("span.sub", sub) : null),
      me ? h("span.muted.small", distText(haversine([me.lon, me.lat], f.center))) : null);
    clear(body).append(
      levels.length ? h("div.fm-sec", `${levels.length} floor${levels.length === 1 ? "" : "s"} mapped`) : null,
      levels.length ? h("div.chips.wrap.fm-levelchips", { role: "radiogroup", "aria-label": "Floor" }, levelButtons(names, ".chip")) : h("div.fm-note-warn.small", ico("info"), h("span", "No floor plans are mapped here on OpenStreetMap yet. Entrances and 3D buildings still work where they're mapped.")),
      I.level != null && levels.length ? h("div.fm-sec", `On level ${levelLabel(I.level, names)}`) : null,
      facilities.length ? h("div.chips.wrap.fm-facil", facilities.map(([l, icon, label]) => h("button.chip.sm", { type: "button", onclick: () => { const f = l[0]; I.sel = f.id; app.focus(f.center[0], f.center[1], 18.5); app.map.redraw(); } }, ico(icon), `${label} (${l.length})`))) : null,
      named.length ? h("div.list", named.slice(0, 80).map((f) => fRow(f, f.kind === "shop" ? "cart" : f.kind === "platform" ? "train" : "place", [f.tags.shop || f.tags.amenity || f.tags.office || f.kind].filter(Boolean)[0].replace(/_/g, " ")))) : I.level != null && levels.length ? h("p.muted.small.fm-hint", "Nothing with a name is mapped on this floor.") : null,
      named.length > 80 ? h("p.muted.small.fm-hint", `And ${named.length - 80} more on the map.`) : null,
      h("div.fm-sec", `Entrances (${entrances.length})`),
      entrances.length ? h("div.list", entrances.slice(0, 40).map((f) => fRow(f, "door", entranceText(f.tags)))) : h("p.muted.small.fm-hint", "No entrances mapped in this area."),
      entrances.some((f) => f.tags.wheelchair) ? h("p.muted.small.fm-hint", "Green squares: step-free entrances. Blue: main entrances.") : null,
      h("label.fm-switchrow", h("span.grow", h("span", "3D buildings"), h("span.muted.small.block", "Heights from OpenStreetMap (or floors × 3.2 m); drawn on this device")), h("span.switch", three, h("i"))),
      h("div.fm-actions",
        h("button.btn", { type: "button", onclick: () => load(radius * 2) }, ico("search"), h("span", "Search a wider area")),
        ibtn("history", "Reload", () => load(radius, true))),
      h("p.muted.small.fm-credit", "Indoor data © ", h("a", { href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noopener" }, "OpenStreetMap contributors"),
        " · ", h("a", { href: "https://wiki.openstreetmap.org/wiki/Simple_Indoor_Tagging", target: "_blank", rel: "noopener" }, "How indoor mapping works")));
  };
  let cur = radius;
  const load = async (r = cur) => {
    cur = Math.min(800, r);
    clear(body).append(loadingBox("Looking for floor plans on OpenStreetMap…"));
    try {
      const j = await api.overpass(query(bboxAround(lat, lon, cur)), { signal: ctl.signal });
      if (!isCurrent()) return;
      I.data = indoorFeatures(j.elements || []);
      if (I.level == null || !I.data.levels.includes(I.level)) I.level = defaultLevel(I.data.levels, q.level != null ? { level: q.level } : null);
      subEl.textContent = [name || null, I.data.levels.length ? `${I.data.levels.length} floors` : null, `${I.data.feats.filter((f) => f.kind === "entrance").length} entrances`].filter(Boolean).join(" · ");
      app.map.redraw();
      render();
    } catch (e) {
      if (e.name === "AbortError" || !isCurrent()) return;
      clear(body).append(errorBox(e.message, () => load(cur)));
    }
  };
  load(radius);
  return node;
}

// Opens the floors view for a place (from its sheet or the command palette).
export function openIndoor(p) {
  const lat = (+p.lat).toFixed(6), lon = (+p.lon).toFixed(6);
  let r = 160;
  if (p.bbox) r = Math.max(80, Math.min(400, haversine([p.bbox[0], p.bbox[1]], [p.bbox[2], p.bbox[3]]) / 2 + 40));
  const lv = p.tags && p.tags.level != null ? `&level=${encodeURIComponent(String(p.tags.level).split(";")[0])}` : "";
  app.go(`/indoor?lat=${lat}&lon=${lon}&r=${Math.round(r)}&name=${encodeURIComponent(p.pin ? "" : p.name || "")}${lv}`);
}
void toast;
