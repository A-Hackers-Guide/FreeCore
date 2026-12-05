// Bike share: live stations from the operators' own GBFS feeds where a
// keyless, CORS-enabled one is known (gbfs.js: 20 cities such as New York,
// Chicago, Oslo and Barcelona), and from the CityBikes API everywhere else (free,
// keyless, CORS; about 800 systems worldwide). Nearest stations with bikes
// and free docks on the map and in a list (#/bikes), and suggestions for
// bike routes.
import { h, clear, fetchJSON, fmt, toast } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
import { haversine } from "./geo.js";
import { app, ico, ibtn, header, errorBox, loadingBox, distText } from "./ui.js";
import { systemsNear, systemStations, dedupeStations, GBFS_SYSTEMS } from "./gbfs.js";

const API = "https://api.citybik.es/v2/networks";
const NET_KEY = "fm-cache-bikenets"; // outside the freemaps.* namespace so backups stay small
const B = { on: false, nets: null, stations: new Map(), loadedNets: [], view: [], loading: null, sel: null };
export const bikesOn = () => B.on;

// CityBikes sometimes double-encodes UTF-8 ("ChÃ¢teau"); repair it.
const fixText = (s) => { if (!s || !/[ÃÂ]/.test(s)) return s || ""; try { return decodeURIComponent(escape(s)); } catch { return s; } };

async function networks() {
  if (B.nets) return B.nets;
  try {
    const c = JSON.parse(localStorage.getItem(NET_KEY) || "null");
    if (c && Date.now() - c.t < 7 * 864e5) return (B.nets = c.v);
  } catch {}
  const j = await fetchJSON(`${API}?fields=id,name,location,company`, { timeout: 20000 });
  B.nets = (j.networks || []).map((n) => ({ id: n.id, name: fixText(n.name), city: fixText(n.location.city), country: n.location.country, lat: n.location.latitude, lon: n.location.longitude,
    company: Array.isArray(n.company) ? n.company.join(", ") : n.company || "" }));
  try { localStorage.setItem(NET_KEY, JSON.stringify({ t: Date.now(), v: B.nets })); } catch {}
  return B.nets;
}
// Networks whose centre is within `km` of a point, nearest first (max 3).
export async function networksNear(lon, lat, km = 40) {
  const nets = await networks();
  return nets.map((n) => ({ ...n, dist: haversine([lon, lat], [n.lon, n.lat]) })).filter((n) => n.dist < km * 1000).sort((a, b) => a.dist - b.dist).slice(0, 3);
}
async function stationsOf(net, force = false) {
  const hit = B.stations.get(net.id);
  if (hit && !force && Date.now() - hit.t < 60e3) return hit.list;
  const j = await fetchJSON(`${API}/${encodeURIComponent(net.id)}?fields=stations`, { timeout: 20000 });
  const list = ((j.network && j.network.stations) || []).filter((s) => isFinite(s.latitude) && isFinite(s.longitude)).map((s) => {
    const x = s.extra || {};
    return { id: s.id, net: net.id, netName: net.name, name: fixText(s.name), lat: s.latitude, lon: s.longitude, bikes: s.free_bikes ?? null, docks: s.empty_slots ?? null,
      ebikes: x.ebikes ?? x.electric_bikes ?? null, slots: x.slots ?? null, renting: x.renting !== 0 && x.status !== "CLOSED" && x.installed !== false, returning: x.returning !== 0,
      address: fixText(x.address || ""), updated: s.timestamp ? Date.parse(s.timestamp.replace(/Z+$/, "Z")) : null, virtual: !!x.virtual };
  });
  B.stations.set(net.id, { t: Date.now(), list });
  return list;
}
// Live stations near a point: operator GBFS feeds first, then the closest
// CityBikes systems (minus the ones a working GBFS feed already covers, and
// minus stations that sit on top of a GBFS station).
export async function stationsNear(lon, lat, { km = 40, force = false } = {}) {
  const gsys = systemsNear(lon, lat, km);
  const gres = await Promise.allSettled(gsys.map((s) => systemStations(s, { force })));
  const okSys = gsys.filter((s, i) => gres[i].status === "fulfilled");
  const covered = new Set(okSys.map((s) => s.cb));
  let nets = [];
  try { nets = (await networksNear(lon, lat, km)).filter((n) => !covered.has(n.id)); }
  catch (e) { if (!okSys.length) throw e; }
  const res = await Promise.allSettled(nets.map((n) => stationsOf(n, force)));
  const glist = gres.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  const clist = dedupeStations(glist, res.flatMap((r) => (r.status === "fulfilled" ? r.value : [])));
  // Copies: the cached station objects are shared, and dist depends on the point asked about.
  const list = glist.concat(clist).map((s) => ({ ...s, dist: haversine([lon, lat], [s.lon, s.lat]) }));
  list.sort((a, b) => a.dist - b.dist);
  const all = okSys.map((s) => ({ id: "gbfs:" + s.id, name: `${s.name} (${s.city})`, source: "gbfs" })).concat(nets);
  B.loadedNets = all;
  B.view = list;
  return { nets: all, list };
}
export const gbfsCities = () => GBFS_SYSTEMS.map((s) => s.city);

/* ------------------------------------------------ map layer */
const colorFor = (s, want = "bikes") => {
  if (!s.renting) return "#8a9099";
  const v = want === "docks" ? s.docks : s.bikes;
  return v == null ? "#2f6fed" : v === 0 ? "#e0405e" : v < 3 ? "#f0a020" : "#1f9d6b";
};
const allStations = () => B.view;
function drawLayer(ctx, m) {
  if (!B.on || m.zoom < 12) return;
  const big = m.zoom >= 14.5;
  ctx.font = "700 11px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (const s of allStations()) {
    const [x, y] = m.project(s.lon, s.lat);
    if (x < -20 || y < -20 || x > m.W + 20 || y > m.H + 20) continue;
    const r = big ? 11 : 6;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = colorFor(s); ctx.fill();
    ctx.lineWidth = B.sel === s.id ? 3 : 1.5; ctx.strokeStyle = B.sel === s.id ? "#111" : "#fff"; ctx.stroke();
    if (big && s.bikes != null) { ctx.fillStyle = "#fff"; ctx.fillText(String(s.bikes), x, y + 0.5); }
  }
}
function hitStation(pt) {
  if (!B.on || app.map.zoom < 12) return null;
  let best = null, bd = app.map.zoom >= 14.5 ? 16 : 10;
  for (const s of allStations()) { const [x, y] = app.map.project(s.lon, s.lat); const d = Math.hypot(x - pt[0], y - pt[1]); if (d < bd) { bd = d; best = s; } }
  return best;
}
let refreshing = false;
async function refreshForView(force = false) {
  if (!B.on || refreshing || app.map.zoom < 11) return;
  refreshing = true;
  try { const [lon, lat] = app.map.getCenter(); await stationsNear(lon, lat, { force }); app.map.redraw(); }
  catch {} finally { refreshing = false; }
}
export async function setBikes(on) {
  B.on = on;
  app.store.set("bikesOn", on);
  app.map.redraw();
  if (on) {
    if (app.map.zoom < 12) toast("Zoom in on a city to see bike share stations", { ms: 3500 });
    refreshForView();
  }
}
export const toggleBikes = () => setBikes(!B.on);
export function initBikes() {
  app.map.addLayer({ id: "bikes", z: 16, draw: drawLayer });
  app.map.on("moveend", () => refreshForView());
  app.mapHitTests.push((e) => {
    const s = hitStation(e.point);
    if (!s) return false;
    app.go(`/bikes?st=${encodeURIComponent(s.net + "|" + s.id)}`);
    return true;
  });
  if (app.store.get("bikesOn", false)) setBikes(true);
  setInterval(() => { if (B.on && document.visibilityState === "visible") refreshForView(true); }, 90e3);
}

/* ------------------------------------------------ list view: #/bikes */
// E-bikes are part of the bike count in both GBFS and CityBikes: "10 bikes (2 electric)".
const avail = (s) => [s.bikes != null ? `${s.bikes} bike${s.bikes === 1 ? "" : "s"}${s.ebikes ? ` (${s.ebikes === s.bikes ? "all" : s.ebikes} electric)` : ""}` : s.ebikes ? `${s.ebikes} e-bike${s.ebikes === 1 ? "" : "s"}` : null,
  s.docks != null ? `${s.docks} free dock${s.docks === 1 ? "" : "s"}` : null, !s.renting ? "closed" : null].filter(Boolean).join(" · ");
const stationThumb = (s) => h("span.thumb", { style: { background: colorFor(s) } }, h("b.fm-white.fm-mag", s.bikes != null ? String(s.bikes) : "?"));

export function bikesView(params, query, isCurrent) {
  app.view("bikes", "half");
  app.setSearchText("");
  if (!B.on) setBikes(true);
  const sub = h("span", "Live availability");
  const body = h("div.fm-results", loadingBox("Finding bike share stations…"));
  const node = h("div.fm-bikes", header("Bike share", { sub, onClose: app.back, actions: [ibtn("history", "Refresh", () => run(true))] }), body);
  const near = () => (Loc() && app.inView(Loc().lon, Loc().lat) ? [Loc().lon, Loc().lat] : app.map.getCenter());
  const showStation = (s) => {
    B.sel = s.id; app.map.redraw();
    if (!app.inView(s.lon, s.lat) || app.map.zoom < 15) app.focus(s.lon, s.lat, Math.max(16, app.map.zoom));
    const d = app.distanceFromMe(s.lon, s.lat);
    clear(body).append(
      h("div.fm-bikecard", stationThumb(s), h("div.grow", h("b", cleanIf(s.name)), h("div.muted.small", cleanIf([s.netName, d != null ? distText(d) + " from you" : null].filter(Boolean).join(" · "))))),
      h("div.fm-stats",
        h("div.fm-stat", h("span", "Bikes"), h("b", s.bikes ?? "–")),
        s.ebikes != null ? h("div.fm-stat", h("span", "E-bikes"), h("b", String(s.ebikes))) : null,
        h("div.fm-stat", h("span", "Free docks"), h("b", s.docks ?? "–")),
        h("div.fm-stat", h("span", "Updated"), h("b", s.updated ? fmt.ago(s.updated) : "–"))),
      !s.renting ? h("p.fm-note-warn.small", ico("warning"), h("span", "This station isn't renting bikes right now.")) : null,
      s.address ? h("p.muted.small.fm-hint", cleanIf(s.address)) : null,
      h("div.fm-actions",
        h("button.btn.primary", { type: "button", onclick: () => app.setDirections({ to: { name: s.name, lat: s.lat, lon: s.lon, id: "bike:" + s.id }, mode: "foot" }) }, ico("walk"), h("span", "Walk here")),
        h("button.btn", { type: "button", onclick: () => app.setDirections({ from: { name: s.name, lat: s.lat, lon: s.lon, id: "bike:" + s.id }, mode: "bike" }) }, ico("bike"), h("span", "Cycle from here")),
        h("button.btn", { type: "button", onclick: () => { B.sel = null; app.setHash("/bikes"); render(); } }, ico("listView"), h("span", "All stations"))),
      h("p.muted.small.fm-credit", ...(s.source === "gbfs" ? ["Live from the operator's open GBFS feed (", cleanIf(s.netName), ")"] : ["Live data from ", h("a", { href: "https://citybik.es", target: "_blank", rel: "noopener" }, "CityBikes")]), ". Availability can change quickly."));
  };
  let data = null;
  const render = () => {
    if (!isCurrent() || !data) return;
    if (query.st && !B.sel) {
      const key = query.st, match = (x) => x.net + "|" + x.id === key || x.net + ":" + x.id === key; // ":" = links from before round 6
      const s = data.list.find(match) || allStations().find(match);
      query.st = null;
      if (s) { showStation(s); return; }
    }
    clear(body);
    if (!data.nets.length) { body.append(h("div.empty", ico("bike"), h("h3", "No bike share here"), h("p", "Neither CityBikes nor the operator feeds FreeMaps knows list a bike share system near this part of the map."))); return; }
    sub.textContent = cleanIf(data.nets.map((n) => n.name).join(", "));
    const withBikes = data.list.filter((s) => s.renting && s.bikes > 0).slice(0, 5);
    const withDocks = data.list.filter((s) => s.returning && s.docks > 0).slice(0, 5);
    body.append(
      h("div.fm-sec", "Nearest with bikes"), h("div.list", withBikes.map((s) => row(s))),
      h("div.fm-sec", "Nearest with free docks"), h("div.list", withDocks.map((s) => row(s, "docks"))),
      h("p.muted.small.fm-credit", `${data.list.length} stations · live data from `, ...sourceCredit(data.nets)));
  };
  const row = (s, want) => h("button.item", { type: "button", onclick: () => { app.setHash(`/bikes?st=${encodeURIComponent(s.net + "|" + s.id)}`); showStation(s); } },
    h("span.thumb", { style: { background: colorFor(s, want) } }, h("b.fm-white.fm-mag", String(want === "docks" ? s.docks : s.bikes))),
    h("span.meta", h("span.title", cleanIf(s.name)), h("span.sub", avail(s))), h("span.muted.small", distText(s.dist)));
  const run = async (force) => {
    clear(body).append(loadingBox("Finding bike share stations…"));
    try {
      const [lon, lat] = near();
      data = await stationsNear(lon, lat, { force });
      if (!isCurrent()) return;
      app.map.redraw();
      if (data.list.length && app.map.zoom < 13 && !query.st) app.focus(data.list[0].lon, data.list[0].lat, 15);
      render();
    } catch (e) { if (isCurrent()) clear(body).append(errorBox("Couldn't load bike share data. " + (navigator.onLine === false ? "You're offline." : "Try again in a moment."), () => run(true))); }
  };
  app.onLeave(() => { B.sel = null; app.map.redraw(); });
  run();
  return node;
}
const Loc = () => app.lastPos && app.lastPos();
// "the operator's GBFS feed (Citi Bike) and CityBikes", as link nodes.
function sourceCredit(nets) {
  const g = nets.filter((n) => n.source === "gbfs"), c = nets.filter((n) => n.source !== "gbfs");
  const out = [];
  if (g.length) out.push(`the operator's open GBFS feed${g.length > 1 ? "s" : ""} (${cleanIf(g.map((n) => n.name).join(", "))})`);
  if (g.length && c.length) out.push(" and ");
  if (c.length || !g.length) out.push(h("a", { href: "https://citybik.es", target: "_blank", rel: "noopener" }, "CityBikes"));
  return out;
}

/* ------------------------------------------------ directions: bike share suggestion */
// For a bike route: the nearest station with bikes to the start and with free
// docks to the destination, and a button to route through them.
export function bikeShareSuggestion(from, to, onUse) {
  const box = h("div.fm-bikesug", { hidden: true });
  (async () => {
    try {
      const a = await stationsNear(from[0], from[1], { km: 30 });
      if (!a.list.length) { box.remove(); return; }
      const pick = a.list.find((s) => s.renting && s.bikes > 0 && s.dist < 1200);
      const b = haversine(from, to) < 30000 ? await stationsNear(to[0], to[1], { km: 30 }) : { list: [] };
      const drop = b.list.find((s) => s.returning && s.docks > 0 && s.dist < 1200);
      if (!pick || !drop || pick.id === drop.id) { box.remove(); return; }
      box.hidden = false;
      clear(box).append(ico("bike"), h("div.grow",
        h("b", "Bike share nearby"),
        h("div.small", `Pick up at ${cleanIf(pick.name)} (${pick.bikes} bike${pick.bikes === 1 ? "" : "s"}, ${distText(pick.dist)} walk)`),
        h("div.small", `Drop off at ${cleanIf(drop.name)} (${drop.docks} free dock${drop.docks === 1 ? "" : "s"}, ${distText(drop.dist)} from the destination)`)),
        h("button.btn.sm", { type: "button", onclick: () => onUse(pick, drop) }, "Route via stations"));
    } catch { box.remove(); }
  })();
  return box;
}
