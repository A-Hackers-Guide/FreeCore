// Navigation extras (Waze / Google Maps / Apple Maps style, all free):
//  * speed camera warnings from OpenStreetMap highway=speed_camera (opt-in,
//    because such alerts are illegal in some countries);
//  * rest-stop suggestions on long drives (rest areas and services near
//    every 2-hour mark);
//  * "leave by / arrive at" planning for driving modes (no live traffic);
//  * ETA sharing as a static link (no server: the link carries a snapshot);
//  * HUD mode: a mirrored, minimal screen for reflecting in the windscreen;
//  * directional haptics (different buzz patterns for left and right turns);
//  * an accessible step list with landmarks (named places at each turn),
//    for screen readers and anyone who navigates by what they can see.
import { h, clear, toast, dialog, fmt, settings, device, devicePrefs } from "../core/core.js";
import * as api from "./api.js";
import { Voice } from "./nav.js";
import { Loc } from "./location.js";
import { haversine, formatLatLon, compassName, bearing, cumulative, routeChunks, snapToLine, pointBoxes } from "./geo.js";
import { app, ico, ibtn, header, distText, durText, maneuverIcon, poiMarker, pinMarker, dotMarker } from "./ui.js";
import { latLonPair, text, ownKey } from "./safe.js";
import { shareSheet } from "./share.js";

const DRIVE = /^(car|truck|scooter)$/;
export const camerasWanted = () => app.store.get("speedCams", false);

/* ------------------------------------------------ along-route Overpass helpers */

// Points of interest within `radius` m of a route, with distance along it.
// Overpass "around a long line" queries are slow on the public servers, so
// the route is cut into small boxes (cheap tag-filtered bbox queries) and the
// distance to the line is worked out on the device. `ranges` limits the
// search to parts of the route ([[fromMetres, toMetres]]).
async function alongRoute(route, filters, radius, { signal, max = 300, ranges = null } = {}) {
  const cum = route.cum || cumulative(route.coords);
  const boxes = routeChunks(route.coords, cum, { step: 12000, pad: radius, ranges }).slice(0, 60);
  if (!boxes.length) return [];
  const bb = (b) => `(${b[1].toFixed(4)},${b[0].toFixed(4)},${b[3].toFixed(4)},${b[2].toFixed(4)})`;
  const q = `[out:json][timeout:40];(${boxes.map((b) => filters.map((f) => f + bb(b) + ";").join("")).join("")});out center tags ${max};`;
  const j = await api.overpass(q, { signal });
  const seen = new Set();
  return (j.elements || []).map((el) => {
    const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
    if (!isFinite(lat) || seen.has(el.type + el.id)) return null;
    seen.add(el.type + el.id);
    const n = snapToLine([lon, lat], route.coords, cum);
    return n.dist <= radius ? { lat, lon, along: n.along, off: n.dist, tags: el.tags || {}, id: el.type + el.id } : null;
  }).filter(Boolean).sort((a, b) => a.along - b.along);
}

export async function speedCameras(route, { signal } = {}) {
  const list = await alongRoute(route, ['node["highway"="speed_camera"]'], 40, { signal, max: 600 });
  const seen = new Set();
  return list.filter((c) => { const k = c.lat.toFixed(4) + c.lon.toFixed(4); if (seen.has(k)) return false; seen.add(k); return true; })
    .map((c) => ({ ...c, maxspeed: api.parseMaxspeed(c.tags.maxspeed) }));
}

// Rest areas and services near each 2-hour mark (±40 km along the route).
export async function restStops(route, { signal } = {}) {
  const speed = route.distance / route.duration, ranges = [];
  for (let t = 7200; t < route.duration - 1800; t += 7200) ranges.push([t * speed - 40000, t * speed + 40000]);
  if (!ranges.length) return [];
  const list = await alongRoute(route, ['nwr["highway"="rest_area"]', 'nwr["highway"="services"]'], 400, { signal, max: 300, ranges });
  return list.map((s) => ({ ...s, name: s.tags.name || (s.tags.highway === "services" ? "Services" : "Rest area"), services: s.tags.highway === "services" }));
}

/* ------------------------------------------------ directions panel extras */

// Extra block under the route summary (driving modes).
// Map markers (speed cameras, suggested breaks) are not added to the map
// here: they're kept on route.marks and onMarks(route) is called, so the
// directions panel shows only the selected alternative's markers and
// removes them when you switch routes or leave.
const setMarks = (route, kind, list, onMarks) => {
  route.marks = { ...(route.marks || {}), [kind]: list };
  onMarks && onMarks(route);
};
export const routeMarks = (route) => Object.values((route && route.marks) || {}).flat();
export function routeExtras(route, mode, { onMarks } = {}) {
  const box = h("div.fm-routeextras");
  if (!DRIVE.test(mode)) return box;
  // Leave by / arrive at
  const tIn = h("input.input.sm", { type: "time", "aria-label": "Time" });
  const sel = h("select.input.sm", { "aria-label": "Plan by" }, h("option", { value: "arrive" }, "Arrive by"), h("option", { value: "leave" }, "Leave at"));
  const outEl = h("span.small");
  const calc = () => {
    if (!tIn.value) { outEl.textContent = ""; return; }
    const [hh, mm] = tIn.value.split(":").map(Number);
    const t = new Date(); t.setHours(hh, mm, 0, 0);
    if (sel.value === "arrive") { if (t < Date.now()) t.setDate(t.getDate() + 1); const leave = new Date(t - route.duration * 1000 - 5 * 60e3); outEl.textContent = `Leave by ${fmt.clock(leave)}${leave < Date.now() ? " (that's already passed)" : ""}`; }
    else { if (t < Date.now() - 60e3) t.setDate(t.getDate() + 1); outEl.textContent = `Arrive about ${fmt.clock(new Date(+t + route.duration * 1000))}`; }
  };
  tIn.addEventListener("input", calc); sel.addEventListener("change", calc);
  box.append(h("div.fm-optrow", ico("timer"), sel, tIn, outEl), h("p.muted.small.fm-hint", "Times use typical speeds; live traffic isn't included. 5 minutes are added to arrive-by plans."));
  // Speed cameras
  const camBox = h("div.fm-cambox");
  const showCams = async () => {
    clear(camBox).append(h("div.fm-loading.small", h("span.spinner.sm"), h("span.muted", "Looking for speed cameras on OpenStreetMap…")));
    try {
      const cams = route.cameras || await speedCameras(route);
      route.cameras = cams;
      clear(camBox).append(h("div.row.small", ico("speedcam"), h("span.grow", cams.length ? `${cams.length} speed camera${cams.length === 1 ? "" : "s"} mapped on this route` : "No speed cameras mapped on this route"),
        cams.length ? h("button.linkbtn", { type: "button", onclick: () => camerasDialog(cams) }, "Show") : null));
      setMarks(route, "cams", cams.map((c) => ({ lon: c.lon, lat: c.lat, el: poiMarker("speedcam", { title: "Speed camera" + (c.maxspeed ? " · " + c.maxspeed.text : ""), small: true, color: "#e0405e" }) })), onMarks);
    } catch (e) { clear(camBox).append(h("p.muted.small", e.message)); }
  };
  if (camerasWanted()) showCams();
  else camBox.append(h("button.btn.ghost.sm", { type: "button", onclick: showCams }, ico("speedcam"), "Check for speed cameras"));
  box.append(camBox);
  // Long drives: breaks
  if (route.duration > 7200) {
    const rb = h("div.fm-restbox", h("div.fm-loading.small", h("span.spinner.sm"), h("span.muted", "Finding rest stops for breaks…")));
    box.append(rb);
    restStops(route).then((stops) => {
      clear(rb);
      const marks = [];
      for (let t = 7200; t < route.duration - 1800; t += 7200) marks.push(t);
      const speed = route.distance / route.duration;
      const picks = marks.map((t) => { const at = t * speed; return stops.filter((s) => Math.abs(s.along - at) < 40000).sort((a, b) => (b.services - a.services) || Math.abs(a.along - at) - Math.abs(b.along - at))[0]; }).filter(Boolean);
      rb.append(h("div.fm-note-warn.small", ico("cafe"), h("div.grow", h("b", `Long drive (${durText(route.duration)}). Plan a break every 2 hours.`),
        picks.length ? h("div.list.fm-restlist", picks.map((s) => h("button.item", { type: "button", onclick: () => app.focus(s.lon, s.lat, 15) },
          h("span.thumb", ico(s.services ? "fuel" : "cafe")), h("span.meta", h("span.title", s.name), h("span.sub", `after ${distText(s.along)} · ~${durText(s.along / speed)}`)))))
          : h("div.muted", stops.length ? `${stops.length} rest areas are mapped along the way.` : "No rest areas are mapped along this route."))));
      setMarks(route, "rest", picks.map((s) => ({ lon: s.lon, lat: s.lat, el: poiMarker(s.services ? "fuel" : "cafe", { title: s.name, small: true, onclick: () => app.focus(s.lon, s.lat, 15) }) })), onMarks);
    }).catch(() => rb.remove());
  }
  return box;
}

function camerasDialog(cams) {
  dialog({ title: "Speed cameras on this route", body: h("div.stack",
    h("p.muted.small", "From OpenStreetMap (highway=speed_camera); it may be incomplete or out of date. Speed camera alerts are not allowed in some countries (for example Germany, Switzerland and France): check the local rules."),
    h("div.list", cams.map((c) => h("button.item", { type: "button", onclick: () => app.focus(c.lon, c.lat, 16) },
      h("span.thumb", ico("speedcam")), h("span.meta", h("span.title", c.maxspeed ? `Limit ${c.maxspeed.text}${c.maxspeed.mph ? " mph" : " km/h"}` : "Speed camera"), h("span.sub", `${distText(c.along)} along the route`)))))) });
}

/* ------------------------------------------------ during navigation */

const X = { S: null, cams: [], camWarned: new Set(), hud: null, camEl: null, lastStep: null };

export function navStart(S) {
  X.S = S; X.cams = S.route.cameras || []; X.camWarned = new Set(); X.lastStep = null;
  if (DRIVE.test(S.mode) && camerasWanted() && !S.route.cameras) speedCameras(S.route).then((c) => { if (X.S === S) X.cams = c; }).catch(() => {});
  // Not a live region (its distance changes every second); the warning is announced once below.
  X.camEl = h("div.fm-camalert", { hidden: true }, ico("speedcam"), h("b"));
  S.dom.root.append(X.camEl);
}
export function navUpdate(S, st, p) {
  if (X.S !== S) return;
  // speed cameras ahead (along the current route)
  let cam = null;
  if (X.cams.length && st.onRoute) {
    for (const c of X.cams) { const ahead = c.along - st.along; if (ahead > -30 && ahead < 700) { cam = { c, ahead }; break; } }
  }
  X.camEl.hidden = !cam;
  if (cam) {
    X.camEl.querySelector("b").textContent = cam.ahead > 20 ? `Speed camera in ${distText(cam.ahead)}${cam.c.maxspeed ? " · " + cam.c.maxspeed.text : ""}` : "Speed camera";
    if (!X.camWarned.has(cam.c.id) && cam.ahead < 500) {
      X.camWarned.add(cam.c.id);
      const said = `Speed camera ahead${cam.c.maxspeed && isFinite(cam.c.maxspeed.kmh) ? ", limit " + cam.c.maxspeed.text : ""}.`;
      Voice.speak(said, 2);
      if (S.dom && S.dom.log) S.dom.log.append(h("p", said));
      buzz([200, 100, 200]);
    }
  }
  if (X.hud) renderHud(st, p);
}
export function navStop(S) {
  if (X.S !== S) return;
  exitHud();
  X.camEl && X.camEl.remove();
  X.S = null;
}

// Re-plans after a re-route keep the cameras for the new line.
export function navRerouted(S, route) {
  if (X.S !== S) return;
  X.camWarned = new Set();
  if (DRIVE.test(S.mode) && camerasWanted()) speedCameras(route).then((c) => { if (X.S === S) X.cams = c; }).catch(() => { X.cams = []; });
  else X.cams = [];
}

/* ------------------------------------------------ haptics */

function buzz(pattern) {
  if (!device.touch || !navigator.vibrate || devicePrefs().haptics === false) return;
  try { navigator.vibrate(pattern); } catch {}
}
// Distinct patterns so you can feel which way to turn (wrist / pocket).
export function turnHaptic(step, prio) {
  // Browsers refuse (and log) vibration before the first tap on the page.
  if (typeof navigator !== "undefined" && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  const mod = (step && step.modifier) || "";
  if (/left/.test(mod)) buzz(prio >= 2 ? [140, 90, 140, 90, 140] : [140, 90, 140]);
  else if (/right/.test(mod)) buzz(prio >= 2 ? [60, 50, 60, 50, 60, 50, 60] : [60, 50, 60, 50, 60]);
  else if (/uturn/.test(mod)) buzz([300, 120, 300]);
  else buzz(prio >= 2 ? [220] : [40]);
}

/* ------------------------------------------------ HUD (windscreen) */

export function toggleHud() { if (X.hud) exitHud(); else enterHud(); }
function enterHud() {
  if (!X.S) return;
  X.hud = h("div.fm-hud", { role: "dialog", "aria-label": "Head-up display. Tap to close.", onclick: () => exitHud() },
    h("div.fm-hudin", h("div.fm-hudman"), h("div.fm-huddist"), h("div.fm-hudinstr"), h("div.fm-hudrow", h("span.fm-hudspeed"), h("span.fm-hudeta"))),
    h("div.fm-hudhint", "Mirrored for the windscreen · tap to close · turn the brightness up"));
  document.body.append(X.hud);
  try { document.documentElement.requestFullscreen && !document.fullscreenElement && document.documentElement.requestFullscreen().catch(() => {}); } catch {}
  if (X.S.state) renderHud(X.S.state, Loc.last);
  toast("HUD mode: put the phone under the windscreen. Tap the screen to leave.");
}
function exitHud() {
  if (!X.hud) return;
  X.hud.remove(); X.hud = null;
  try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch {}
}
function renderHud(st, p) {
  const H = X.hud;
  const man = H.querySelector(".fm-hudman"); clear(man);
  if (st.next) man.append(maneuverIcon(st.next, "big"));
  H.querySelector(".fm-huddist").textContent = st.next ? distText(st.distToNext) : distText(st.remainingDist);
  H.querySelector(".fm-hudinstr").textContent = st.next ? st.next.text : "to your destination";
  const units = settings.get("units");
  const sp = p && p.speed != null ? Math.round(units === "imperial" ? p.speed * 2.23694 : p.speed * 3.6) : null;
  H.querySelector(".fm-hudspeed").textContent = sp != null ? `${sp} ${units === "imperial" ? "mph" : "km/h"}` : "";
  H.querySelector(".fm-hudeta").textContent = `Arrive ${fmt.clock(st.eta)}`;
}

/* ------------------------------------------------ ETA sharing (static link) */

export function shareEta(S) {
  const st = S.state, p = Loc.last;
  const dest = S.route.coords[S.route.coords.length - 1];
  const eta = st ? st.eta : new Date(Date.now() + S.route.duration * 1000);
  const q = new URLSearchParams({ n: S.destName || "", to: `${dest[1].toFixed(5)},${dest[0].toFixed(5)}`, eta: String(Math.round(+eta / 60000)), t: String(Math.round(Date.now() / 60000)), m: S.mode });
  if (p) q.set("at", `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`);
  if (st) q.set("left", String(Math.round(st.remainingDist)));
  const url = location.origin + location.pathname + "#/eta?" + q;
  shareSheet({ title: "Share your arrival time", text: `I'm on my way${S.destName ? " to " + S.destName : ""}. Expected around ${fmt.clock(eta)}.`, url, kind: "route" });
}

export function etaView(params, query) {
  app.view("eta", "half");
  // Everything here comes from a link anyone could craft: positions must be
  // on Earth, the name is plain text, and nothing is fetched until you tap.
  const eta = new Date(+query.eta * 60000), sent = new Date(+query.t * 60000);
  const toLL = latLonPair(query.to), atLL = latLonPair(query.at);
  const to = toLL ? [toLL.lat, toLL.lon] : null, at = atLL ? [atLL.lat, atLL.lon] : null;
  query = { ...query, n: text(query.n, 120), m: ownKey(api.MODES, query.m) || "", left: isFinite(+query.left) && +query.left >= 0 ? query.left : "" };
  if (to) app.addViewMarker({ lon: to[1], lat: to[0], el: pinMarker("flag", { title: query.n || "Destination", color: "#e0405e" }), z: 4 });
  if (at) app.addViewMarker({ lon: at[1], lat: at[0], el: dotMarker("start", "Position when shared"), z: 3 });
  if (to && at) app.fitBounds([Math.min(to[1], at[1]), Math.min(to[0], at[0]), Math.max(to[1], at[1]), Math.max(to[0], at[0])], 15);
  else if (to) app.focus(to[1], to[0], 14);
  const late = Date.now() > +eta;
  const mode = api.MODES[query.m] ? api.MODES[query.m].label.toLowerCase() : "travel";
  return h("div.fm-eta", header("Arrival time", { onClose: app.home, sub: "Shared from FreeMaps" }),
    h("div.fm-etabig", h("span.muted", late ? "Expected at" : "Expected around"), h("b", isNaN(eta) ? "–" : fmt.clock(eta))),
    h("p", `On the way${query.n ? " to " + query.n : ""} (${mode})${query.left ? `, ${distText(+query.left)} to go` : ""}.`),
    h("p.muted.small", `Shared ${fmt.ago(+sent)} at ${fmt.clock(sent)}. This is a snapshot, not live tracking: the time doesn't update after it was sent.${at ? " The dot shows where they were then." : ""}`),
    to ? h("div.fm-actions", h("button.btn", { type: "button", onclick: () => app.setDirections({ to: { name: query.n || "Destination", lat: to[0], lon: to[1], id: "eta" } }) }, ico("directions"), h("span", "Directions there"))) : null);
}

/* ------------------------------------------------ accessible steps with landmarks */

// Named shops and amenities near each turn. One Overpass query with a few
// small bounding boxes around groups of turns (cheap for the public servers;
// the old per-turn "around" filters were slow and often timed out), and
// "out body" so the nodes come with coordinates (with "out tags" they
// didn't, so no landmark could ever be matched).
export async function landmarkSteps(route, { signal } = {}) {
  const steps = route.steps.filter((s) => !s.silent && s.location).slice(0, 45);
  if (!steps.length) return [];
  const boxes = pointBoxes(steps.map((s) => s.location), { maxSpan: 0.012, pad: 0.0005 }).slice(0, 30);
  const bb = (b) => `(${b[1].toFixed(5)},${b[0].toFixed(5)},${b[3].toFixed(5)},${b[2].toFixed(5)})`;
  const AM = '["name"]["amenity"~"^(cafe|restaurant|pharmacy|bank|fuel|post_office|school|place_of_worship|fast_food|pub|bar|library|townhall|police|hospital|cinema|theatre)$"]';
  const qs = boxes.map((b) => `node${AM}${bb(b)};node["name"]["shop"]${bb(b)};`).join("");
  const j = await api.overpass(`[out:json][timeout:30];(${qs});out body 800;`, { signal });
  const nodes = (j.elements || []).filter((n) => n.tags && n.tags.name && isFinite(n.lat) && isFinite(n.lon));
  return steps.map((s) => {
    let best = null, bd = 36;
    for (const n of nodes) { const d = haversine(s.location, [n.lon, n.lat]); if (d < bd) { bd = d; best = n; } }
    let side = "";
    const heading = s.bearing_before != null && (s.type !== "depart") ? s.bearing_before : s.bearing_after;
    if (best && heading != null && isFinite(heading)) {
      const rel = ((bearing(s.location, [best.lon, best.lat]) - heading + 540) % 360) - 180;
      side = Math.abs(rel) < 25 ? "ahead" : rel > 0 ? "on your right" : "on your left";
    }
    return { step: s, landmark: best ? { name: best.tags.name, kind: (best.tags.amenity || best.tags.shop || "").replace(/_/g, " "), side, dist: bd } : null };
  });
}
export async function landmarkDialog(route) {
  const body = h("div.stack", h("div.fm-loading", h("span.spinner"), h("span.muted", "Finding landmarks at each turn…")));
  dialog({ title: "Step-by-step with landmarks", body, wide: true });
  let list, failed = null;
  try { list = await landmarkSteps(route); } catch (e) { list = route.steps.filter((s) => !s.silent).map((s) => ({ step: s, landmark: null })); failed = e.message; }
  clear(body).append(
    failed ? h("p.fm-note-warn.small", "Landmarks couldn't be loaded right now (" + failed + "). The steps are below without them.") : null,
    h("p.muted.small", `${list.length} steps, ${distText(route.distance)}, about ${durText(route.duration)}. Landmarks are named places from OpenStreetMap within about 35 m of each turn.`),
    h("ol.fm-lmsteps", { "aria-label": "Route steps with landmarks" }, list.map(({ step, landmark }, i) => h("li", h("div.fm-step", maneuverIcon(step),
      h("div.grow",
        h("div", step.text),
        landmark ? h("div.small.muted", `Landmark: ${landmark.name}${landmark.kind ? " (" + landmark.kind + ")" : ""}${landmark.side ? ", " + landmark.side : ""}`) : null,
        i < list.length - 1 && step.distance > 0 ? h("div.small.muted", `Then continue ${distText(step.distance)}${step.bearing_after != null ? " heading " + compassName(step.bearing_after).toLowerCase() : ""}.`) : null))))),
    h("button.btn.sm", { type: "button", onclick: () => {
      const text = list.map(({ step, landmark }, i) => `${i + 1}. ${step.text}${landmark ? `. Landmark: ${landmark.name}${landmark.side ? ", " + landmark.side : ""}` : ""}.`).join(" ");
      Voice.speak(text, 2, true);
    } }, ico("volume"), "Read all aloud"));
}
void formatLatLon; void ibtn;
