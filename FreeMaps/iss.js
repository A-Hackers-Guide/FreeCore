// Where is the International Space Station right now? Live position from
// wheretheiss.at (free, keyless, CORS; ~1 request/second allowed), polled every
// 5 s while shown, with its ground track for the past 45 and next 90 minutes.
import { h, clear, fetchJSON, sleep, toast, fmt, settings } from "../core/core.js";
import { formatLatLon, haversine } from "./geo.js";
import { app, ico, header, errorBox, loadingBox, distText } from "./ui.js";
import { iconPath } from "./icons.js";

const API = "https://api.wheretheiss.at/v1/satellites/25544";
const I = { on: false, pos: null, track: [], trackT: 0, pollT: 0, follow: false, busy: false };
export const issOn = () => I.on;

async function fetchPos() {
  const j = await fetchJSON(API + "?units=kilometers", { timeout: 10000, retries: 0 });
  I.pos = { lat: j.latitude, lon: j.longitude, alt: j.altitude, vel: j.velocity, vis: j.visibility, t: j.timestamp * 1000, footprint: j.footprint };
  return I.pos;
}
// Ground track: 28 points, 5 minutes apart, in requests of up to 10 timestamps (spaced politely).
async function fetchTrack() {
  if (I.busy) return;
  I.busy = true;
  try {
    const now = Math.floor(Date.now() / 1000), ts = [];
    for (let k = -9; k <= 18; k++) ts.push(now + k * 300);
    const out = [];
    for (let i = 0; i < ts.length; i += 10) {
      if (i) await sleep(1200);
      const j = await fetchJSON(`${API}/positions?timestamps=${ts.slice(i, i + 10).join(",")}&units=kilometers`, { timeout: 12000, retries: 1 });
      for (const p of j) out.push([p.longitude, p.latitude, p.timestamp * 1000]);
    }
    I.track = out; I.trackT = Date.now();
  } finally { I.busy = false; }
}
// Splits a lon/lat line where it crosses the antimeridian.
function segments(line) {
  const segs = []; let cur = [];
  for (const p of line) {
    if (cur.length && Math.abs(p[0] - cur[cur.length - 1][0]) > 180) { segs.push(cur); cur = []; }
    cur.push(p);
  }
  if (cur.length) segs.push(cur);
  return segs;
}
let glyph = null;
function draw(ctx, m) {
  if (!I.on) return;
  if (I.track.length > 1) {
    const now = Date.now();
    for (const seg of segments(I.track)) {
      // Densify a little so long segments follow the curve better on the Mercator map.
      const past = seg.filter((p) => p[2] <= now), fut = seg.filter((p) => p[2] >= now);
      const stroke = (pts, col, dash) => { if (pts.length < 2) return; const xy = m.projectLine(pts); ctx.beginPath(); xy.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]); };
      stroke(past, "rgba(122,77,255,.55)", []);
      stroke(fut, "rgba(122,77,255,.95)", [7, 6]);
    }
  }
  if (!I.pos) return;
  const [x, y] = m.project(I.pos.lon, I.pos.lat);
  // Visibility footprint (area that can see the station), as a circle in metres.
  if (I.pos.footprint && m.zoom < 7) {
    const r = (I.pos.footprint * 1000 / 2) / m.metersPerPixel() * Math.cos(m.getCenter()[1] * Math.PI / 180) / Math.max(0.2, Math.cos(I.pos.lat * Math.PI / 180));
    ctx.beginPath(); ctx.arc(x, y, Math.min(r, 3000), 0, Math.PI * 2); ctx.fillStyle = "rgba(122,77,255,.08)"; ctx.fill(); ctx.strokeStyle = "rgba(122,77,255,.35)"; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.fillStyle = "#7a4dff"; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = "#fff"; ctx.stroke();
  glyph ||= new Path2D(iconPath("iss"));
  ctx.save(); ctx.translate(x - 10, y - 10); ctx.scale(20 / 24, 20 / 24); ctx.fillStyle = "#fff"; ctx.fill(glyph); ctx.restore();
}
async function poll() {
  clearTimeout(I.pollT);
  if (!I.on) return;
  if (document.visibilityState === "visible") {
    try {
      await fetchPos();
      if (Date.now() - I.trackT > 10 * 60e3) fetchTrack().then(() => app.map.redraw()).catch(() => {});
      if (I.follow) app.map.easeTo({ center: [I.pos.lon, I.pos.lat], duration: 800 });
      app.map.redraw();
      I.onUpdate && I.onUpdate();
    } catch { I.onError && I.onError(); }
  }
  I.pollT = setTimeout(poll, 5000);
}
export function setISS(on) {
  I.on = on;
  app.store.set("issOn", on);
  if (on) poll(); else { clearTimeout(I.pollT); I.follow = false; }
  app.map.redraw();
}
export const toggleISS = () => setISS(!I.on);
export function initISS() {
  app.map.addLayer({ id: "iss", z: 40, draw });
  app.mapHitTests.push((e) => {
    if (!I.on || !I.pos) return false;
    const [x, y] = app.map.project(I.pos.lon, I.pos.lat);
    if (Math.hypot(x - e.point[0], y - e.point[1]) > 20) return false;
    app.go("/iss"); return true;
  });
  if (app.store.get("issOn", false)) setISS(true);
  app.map.on("dragstart", () => { if (I.follow) { I.follow = false; I.onUpdate && I.onUpdate(); } });
}

export function issView(params, query, isCurrent) {
  app.view("iss", "half");
  app.setSearchText("");
  const body = h("div", loadingBox("Finding the space station…"));
  const node = h("div.fm-iss", header("International Space Station", { sub: "Live position · updates every 5 s", onClose: app.back }), body);
  let first = true;
  const kmh = (v) => settings.get("units") === "imperial" ? `${Math.round(v / 1.609344).toLocaleString()} mph` : `${Math.round(v).toLocaleString()} km/h`;
  const km = (v) => settings.get("units") === "imperial" ? `${Math.round(v / 1.609344)} mi` : `${Math.round(v)} km`;
  I.onUpdate = () => {
    if (!isCurrent() || !I.pos) return;
    const p = I.pos;
    if (first) { first = false; I.follow = true; app.map.easeTo({ center: [p.lon, p.lat], zoom: Math.min(app.map.zoom > 2.5 ? app.map.zoom : 3, 4), duration: 900 }); }
    const me = app.lastPos && app.lastPos();
    const dist = me ? haversine([me.lon, me.lat], [p.lon, p.lat]) : null;
    clear(body).append(
      h("div.fm-stats",
        h("div.fm-stat", h("span", "Position"), h("b.mono", formatLatLon(p.lat, p.lon, 2))),
        h("div.fm-stat", h("span", "Altitude"), h("b", km(p.alt))),
        h("div.fm-stat", h("span", "Speed"), h("b", kmh(p.vel))),
        h("div.fm-stat", h("span", "In"), h("b", p.vis === "daylight" ? "Sunlight ☀️" : "Earth's shadow 🌑")),
        dist != null ? h("div.fm-stat", h("span", "From you"), h("b", distText(dist))) : null),
      h("div.fm-actions",
        h("button.btn" + (I.follow ? ".on" : ""), { type: "button", "aria-pressed": String(I.follow), onclick: () => { I.follow = !I.follow; if (I.follow) app.map.easeTo({ center: [p.lon, p.lat], duration: 600 }); I.onUpdate(); } }, ico("myLocation"), h("span", I.follow ? "Following" : "Follow")),
        h("button.btn", { type: "button", onclick: () => app.map.easeTo({ center: [p.lon, p.lat], zoom: 2, duration: 700 }) }, ico("globe"), h("span", "Whole orbit")),
        h("button.btn", { type: "button", onclick: () => { setISS(false); app.back(); } }, ico("visibilityOff"), h("span", "Hide"))),
      h("p.muted.small.fm-hint", "Solid purple: where it has been in the last 45 minutes. Dashed: where it goes in the next 90 minutes (one orbit takes about 92 minutes). The faint circle is the area that can see it."),
      h("p.muted.small.fm-credit", "Position data: ", h("a", { href: "https://wheretheiss.at", target: "_blank", rel: "noopener" }, "wheretheiss.at"), " · updated ", fmt.clock(new Date(p.t))));
  };
  I.onError = () => { if (isCurrent() && !I.pos) clear(body).append(errorBox("Couldn't reach the ISS position service. Retrying…")); };
  app.onLeave(() => { I.onUpdate = null; I.onError = null; I.follow = false; });
  if (!I.on) setISS(true); else { if (I.pos) I.onUpdate(); poll(); }
  void toast;
  return node;
}
