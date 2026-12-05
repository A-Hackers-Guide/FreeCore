// "Wikipedia on the map": articles about places around the map centre as
// small W pins (Wikipedia geosearch, keyless, CORS via origin=*). Loaded
// after the map stops moving, at most once per second, cached for an hour
// (services.wikiNearby). Tap a pin for the place sheet with its summary.
import { toast, debounce } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
import * as svc from "./services.js";
import { haversine } from "./geo.js";
import { app } from "./ui.js";

const W = { on: false, items: new Map(), last: null, busy: false };
export const wikiOn = () => W.on;
const MIN_ZOOM = 12;

function draw(ctx, m) {
  if (!W.on || m.zoom < MIN_ZOOM) return;
  const labels = m.zoom >= 15.5;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  let n = 0;
  for (const a of W.items.values()) {
    const [x, y] = m.project(a.lon, a.lat);
    if (x < -20 || y < -20 || x > m.W + 20 || y > m.H + 20) continue;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = "#fff"; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = "#202122"; ctx.stroke();
    ctx.fillStyle = "#202122"; ctx.font = "700 11px Georgia, 'Times New Roman', serif";
    ctx.fillText("W", x, y + 0.5);
    if (labels && n++ < 40) {
      const t = cleanIf(a.title.length > 28 ? a.title.slice(0, 27) + "…" : a.title);
      ctx.font = "600 12px system-ui, sans-serif";
      ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.strokeText(t, x, y + 19);
      ctx.fillStyle = "#202122"; ctx.fillText(t, x, y + 19);
    }
  }
}

function hit(pt) {
  if (!W.on || app.map.zoom < MIN_ZOOM) return null;
  let best = null, bd = 14;
  for (const a of W.items.values()) { const [x, y] = app.map.project(a.lon, a.lat); const d = Math.hypot(x - pt[0], y - pt[1]); if (d < bd) { bd = d; best = a; } }
  return best;
}

async function load() {
  if (!W.on || W.busy || app.map.zoom < MIN_ZOOM || !navigator.onLine) return;
  const m = app.map;
  const [lon, lat] = m.getCenter();
  const [w, s, e, n] = m.getBounds();
  const radius = Math.max(500, Math.min(10000, Math.round(haversine([w, s], [e, n]) / 2)));
  if (W.last && haversine(W.last.c, [lon, lat]) < W.last.r * 0.4 && radius <= W.last.r * 1.2) return;
  W.busy = true;
  try {
    const list = await svc.wikiNearby(lat, lon, { radius, limit: 50 });
    for (const a of list) if (isFinite(a.lat) && isFinite(a.lon)) W.items.set(a.lang + ":" + a.title, a);
    // Keep memory small: drop the farthest pins beyond 400.
    if (W.items.size > 400) {
      const keep = [...W.items].sort((x, y) => haversine([lon, lat], [x[1].lon, x[1].lat]) - haversine([lon, lat], [y[1].lon, y[1].lat])).slice(0, 400);
      W.items = new Map(keep);
    }
    W.last = { c: [lon, lat], r: radius };
    m.redraw();
  } catch (err) {
    toast(err.message || "Couldn't load Wikipedia articles", { id: "wiki" });
  } finally { W.busy = false; }
}
const loadSoon = debounce(load, 1000);

export function setWiki(on) {
  W.on = !!on;
  app.store.set("wikiLayer", W.on);
  if (!W.on) { W.items.clear(); W.last = null; }
  app.map.redraw();
  if (W.on) {
    if (app.map.zoom < MIN_ZOOM) toast("Zoom in to see Wikipedia articles", { ms: 3000, id: "wiki" });
    load();
  }
}
export const toggleWiki = () => setWiki(!W.on);
// List alternative to the W pins: articles inside bounds [w, s, e, n], nearest to `near` first.
export function wikiList([w, s, e, n], near) {
  if (!W.on) return [];
  return [...W.items.values()].filter((a) => a.lon >= w && a.lon <= e && a.lat >= s && a.lat <= n)
    .map((a) => ({ ...a, dist: haversine(near, [a.lon, a.lat]) })).sort((x, y) => x.dist - y.dist);
}
export function openWiki(a) {
  app.openPlace({ id: `pt:${a.lat.toFixed(6)},${a.lon.toFixed(6)}`, name: a.title, lat: a.lat, lon: a.lon, address: a.desc, type: "Wikipedia article", icon: "article", tags: { wikipedia: `${a.lang}:${a.title}` } });
}

export function initWikiLayer() {
  app.map.addLayer({ id: "wiki", z: 15, draw });
  app.map.on("moveend", () => { if (W.on) loadSoon(); });
  app.mapHitTests.push((e) => {
    const a = hit(e.point);
    if (!a) return false;
    openWiki(a);
    return true;
  });
  if (app.store.get("wikiLayer", false)) setWiki(true);
}
