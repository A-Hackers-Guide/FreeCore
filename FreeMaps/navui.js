// Navigation mode UI: maneuver banner with lane guidance, next-next
// preview, remaining time/distance/ETA, speedometer + OSM speed limit sign,
// voice, haptics, overview, re-routing and arrival. "Driving mode" (phones,
// landscape tablets, or forced on) makes everything huge and glanceable;
// night colours switch on automatically after sunset.
// Real GPS and "Simulate" use the same path: both arrive as Loc "position".
import { h, clear, toast, dialog, menu, keepAwake, fmt, settings, device, haptic } from "../core/core.js";
import * as api from "./api.js";
import { Loc } from "./location.js";
import { NavEngine, Simulator, Voice, remainingWaypoints } from "./nav.js";
import { bboxOf, haversine, isNight } from "./geo.js";
import { app, ico, ibtn, maneuverIcon, distText, durText } from "./ui.js";
import { mi } from "./icons.js";
import { plainText } from "./safe.js";
import { lanesEl } from "./directions.js";
import * as extra from "./navextra.js";

let S = null;
export const navigating = () => !!S;
export function initNavUI() {
  app.onFollowChange = () => { if (S) S.dom.recenter.hidden = app.follow === "nav"; };
  app.stopNavigation = stopNavigation;
  addEventListener("fc:device", () => { if (S) applyDriveMode(); });
}

// Driving mode: big glanceable UI on phones and landscape tablets (or when forced on).
function driveWanted() {
  const pref = app.store.get("driveMode", "auto");
  if (pref !== "auto") return pref === "on";
  return device.form === "phone" || device.form === "watch" || (device.orient === "landscape" && device.form === "tablet");
}
function applyDriveMode() {
  if (!S) return;
  if (driveWanted()) app.root.dataset.drive = ""; else delete app.root.dataset.drive;
  S.dom.driveBtn.classList.toggle("on", driveWanted());
}
// Night colours after sunset (checked once a minute).
function checkNight(lon, lat) {
  const now = Date.now();
  if (S.nightAt && now - S.nightAt < 60000) return;
  S.nightAt = now;
  const night = app.store.get("nightAuto", true) && isNight(lat, lon);
  if (night === S.night) return;
  S.night = night;
  if (night) app.root.dataset.night = ""; else delete app.root.dataset.night;
  app.setNightMap && app.setNightMap(night);
}
// Speed limit from OSM maxspeed (Overpass), at most every 20 s / 150 m.
function checkLimit(st) {
  const [lon, lat] = st.snapped;
  const now = Date.now();
  if (S.limitBusy || (S.limitAt && now - S.limitAt < 20000) || (S.limitPos && haversine(S.limitPos, [lon, lat]) < 150 && st.step === S.limitStep)) return;
  S.limitBusy = true; S.limitAt = now; S.limitPos = [lon, lat]; S.limitStep = st.step;
  api.speedLimit(lat, lon, { name: st.step && st.step.name }).then((lim) => { if (S) { S.limit = lim; renderLimit(); } })
    .catch(() => {}).finally(() => { if (S) S.limitBusy = false; });
}
function renderLimit() {
  const el = S.dom.limit, lim = S.limit;
  el.hidden = !lim || !isFinite(lim.kmh);
  if (el.hidden) return;
  const imperial = settings.get("units") === "imperial";
  const v = lim.mph ? lim.mph : imperial ? Math.round(lim.kmh / 1.609344 / 5) * 5 : Math.round(lim.kmh);
  el.classList.toggle("us", imperial);
  clear(el).append(imperial ? h("span", "SPEED LIMIT") : null, h("b", String(v)));
  el.setAttribute("aria-label", `Speed limit ${v} ${imperial ? "mph" : "km/h"}`);
}

function toggleDriveMode() {
  const next = driveWanted() ? "off" : "on";
  app.store.set("driveMode", next);
  applyDriveMode();
  toast(next === "on" ? "Driving mode on" : "Driving mode off", { action: "Auto", onAction: () => { app.store.set("driveMode", "auto"); applyDriveMode(); } });
}
function buildDom(simulate) {
  const man = h("div.fm-bman");
  const dist = h("div.fm-bdist");
  const instr = h("div.fm-binstr");
  const thenEl = h("div.fm-bthen", { hidden: true });
  const lanesSlot = h("div.fm-blanes", { hidden: true });
  // The banner changes every second (distance), so it isn't a live region;
  // screen readers get each spoken prompt once through `log` instead.
  const banner = h("div.fm-banner", { role: "group", "aria-label": "Next maneuver" }, man, h("div.fm-btext", dist, instr), lanesSlot, thenEl);
  const log = h("div.sr-only", { role: "log", "aria-live": "polite", "aria-relevant": "additions" });
  const time = h("b.fm-ntime");
  const sub = h("span.fm-nsub");
  const voiceBtn = ibtn(Voice.enabled ? "volume" : "volumeOff", "Voice guidance", () => {
    app.store.set("voice", !Voice.enabled);
    Voice.enabled = app.store.get("voice");
    voiceBtn.innerHTML = mi(Voice.enabled ? "volume" : "volumeOff");
    voiceBtn.classList.toggle("on", Voice.enabled);
    if (!Voice.enabled) Voice.stop(); else Voice.speak("Voice guidance on.", 2);
    toast(Voice.enabled ? "Voice guidance on" : "Voice guidance muted");
  }, Voice.enabled ? "on" : "");
  const overviewBtn = ibtn("route", "Route overview", () => overview());
  const driveBtn = ibtn("car2", "Driving mode (big display)", () => toggleDriveMode(), "fm-drivebtn");
  const stepsBtn = ibtn("listView", "Steps", () => stepsDialog());
  const moreBtn = ibtn("more", "More navigation options", () => moreMenu(moreBtn));
  // On narrow phones the label is hidden (the bar is full); the button keeps its name.
  const exitBtn = h("button.btn.danger.sm.fm-exit", { type: "button", "aria-label": "Exit navigation", onclick: () => stopNavigation() }, ico("close"), h("span.fm-exitlbl", "Exit"));
  const arriveAt = h("b.fm-narr");
  const bottom = h("div.fm-navbottom", h("div.fm-nstats", time, sub), h("div.fm-narrbox", h("span", "Arrive"), arriveAt), voiceBtn, driveBtn, overviewBtn, stepsBtn, moreBtn, exitBtn);
  const speed = h("div.fm-speed", { "aria-label": "Current speed" }, h("b", "–"), h("span", settings.get("units") === "imperial" ? "mph" : "km/h"));
  const limit = h("div.fm-limit", { hidden: true, role: "img" });
  const recenter = h("button.btn.fm-recenter", { type: "button", hidden: true, onclick: () => { app.follow = "nav"; app.updateLocateBtn(); recenter.hidden = true; app.map.redraw(); } }, ico("navigation"), "Re-center");
  const status = h("div.fm-navstatus", { hidden: true, role: "alert" });
  let simbar = null;
  if (simulate) {
    simbar = h("div.fm-simbar", ico("play"), h("span", "Simulated drive"),
      ...[1, 2, 4, 8].map((r) => h("button.chip" + (r === 1 ? ".on" : ""), { type: "button", "aria-label": `Speed ×${r}`, onclick: (e) => {
        if (!S || !S.sim) return;
        S.sim.rate = r; app.gps.dur = Math.min(900, 950 / r);
        simbar.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === e.currentTarget));
      } }, r + "×")));
  }
  const arrive = h("div.fm-arrive", { hidden: true });
  const root = h("div.fm-nav", { role: "region", "aria-label": "Navigation" }, h("div.fm-navtop", banner, status, simbar), h("div.fm-speedbox", limit, speed), recenter, bottom, arrive, log);
  return { root, log, banner, man, dist, instr, thenEl, time, sub, speed, limit, lanes: lanesSlot, arriveAt, recenter, status, arrive, voiceBtn, driveBtn };
}

export async function startNavigation({ route, waypoints, mode, destName, simulate = false, avoid = [], exclude = [] }) {
  if (S) stopNavigation({ quiet: true });
  if (!simulate && !Loc.supported) { dialog({ title: "No GPS", body: "This browser can't share your location, so live navigation isn't possible. Try Simulate to preview the drive." }); return; }
  const dom = buildDom(simulate);
  S = { route, waypoints: waypoints.slice(), mode, destName, simulate, dom, off: [], sim: null, state: null, avoid, exclude, limit: null, night: false };
  app.root.dataset.nav = simulate ? "sim" : "live";
  applyDriveMode();
  app.navLayer.append(dom.root);
  // Keyboard / screen-reader focus moves into navigation, and back where it was afterwards.
  S.prevFocus = document.activeElement;
  dom.banner.tabIndex = -1;
  setTimeout(() => { if (S && S.dom === dom) dom.banner.focus({ preventScroll: true }); }, 50);
  app.navRoute = { route, along: 0, snapped: null, next: null };
  app.follow = "nav";
  app.updateLocateBtn();
  keepAwake(true, "nav");
  dom.dist.textContent = "Starting…";
  dom.instr.textContent = destName ? "to " + destName : "";
  dom.man.append(ico("navigation"));
  dom.time.textContent = durText(route.duration);
  dom.sub.textContent = `${distText(route.distance)} · ${fmt.clock(new Date(Date.now() + route.duration * 1000))}`;
  dom.arriveAt.textContent = fmt.clock(new Date(Date.now() + route.duration * 1000));
  S.engine = new NavEngine(route, {
    units: () => settings.get("units"),
    // Turn alerts also buzz on phones: a short tap ahead of time, a stronger one at the turn.
    speak: (t, p) => { Voice.speak(t, p); extra.turnHaptic(S && S.state && S.state.next, p); announce(t); },
    reroute: (pos, eng) => reroute(pos, eng),
    verbosity: () => app.store.get("voiceVerbosity", "full"),
    online: () => S && S.simulate ? true : navigator.onLine !== false,
    destName,
  });
  autoRecordStart(simulate);
  S.off.push(Loc.on("position", onPos));
  // Lost signal (tunnels): keep the arrow moving along the route at the last speed.
  if (!simulate) { const tm = setInterval(coastTick, 1000); S.off.push(() => clearInterval(tm)); }
  extra.navStart(S);
  app.map.easeTo({ zoom: 17, duration: 600 });
  if (simulate) {
    const sim = S.sim = new Simulator(route, { rate: 1 });
    app.gps.dur = 900;
    Loc.simulate((push) => sim.start(push));
    return;
  }
  dom.status.hidden = false;
  dom.status.textContent = "Waiting for GPS…";
  try {
    const p = await app.locate();
    if (!S) return;
    dom.status.hidden = true;
    if (Loc.last && S.state == null) onPos(p);
  } catch {
    stopNavigation({ quiet: true });
  }
}

function zoomFor(st, mode) {
  const v = st.speed || 0;
  let z = v > 25 ? 15.4 : v > 15 ? 16.1 : v > 7 ? 16.8 : v > 2.5 ? 17.3 : 17.8;
  if (mode === "foot") z = 18;
  if (st.distToNext < 250 && v > 7) z = Math.max(z, 17);
  return z;
}

// Each prompt goes to the screen-reader log once (kept short: last 5).
function announce(text) {
  text = plainText(text, 600);
  if (!S || !text) return;
  const log = S.dom.log;
  log.append(h("p", text));
  while (log.childElementCount > 5) log.firstElementChild.remove();
}
function coastTick() {
  if (!S || S.simulate) return;
  const st = S.engine.coast(Date.now());
  if (st) render(st, { lon: st.snapped[0], lat: st.snapped[1], heading: st.routeBearing, speed: st.speed, timestamp: Date.now(), coasting: true });
}
function setText(el, t) { if (el.textContent !== t) el.textContent = t; }

function onPos(p) {
  if (!S) return;
  render(S.engine.update(p), p);
}
function render(st, p) {
  const eng = S.engine;
  S.state = st;
  const dom = S.dom;
  app.navRoute = { route: eng.route, along: st.along, snapped: st.onRoute ? st.snapped : null, next: st.next };
  app.gpsTarget(st.snapped[0], st.snapped[1]);
  const moving = (st.speed || 0) > 0.7;
  const heading = st.onRoute ? st.routeBearing : p.heading;
  if (heading != null && (moving || app.navHeading == null)) app.navHeading = heading;
  app.navCamera = { bearing: moving || !Loc.compass ? app.navHeading : Loc.compass, zoom: zoomFor(st, S.mode) };
  dom.status.hidden = !(st.rerouting || !st.onRoute || st.coasting) || st.arrived;
  // Only touch the alert when its message changes (re-setting it re-announces it).
  if (!dom.status.hidden) setText(dom.status, st.rerouting ? "Rerouting…" : st.wrongWay ? "Wrong direction: turn around when it's safe" : st.offline ? "Off the route · no connection to re-route" : st.coasting ? "No GPS signal: estimating your position" : "You're off the route");
  dom.banner.classList.toggle("off", !st.onRoute && !st.arrived);

  // Banner
  clear(dom.man);
  const next = st.next;
  if (next) {
    dom.man.append(maneuverIcon(next, "big"));
    dom.dist.textContent = distText(st.distToNext);
    dom.instr.textContent = next.text;
  } else {
    dom.man.append(ico("flag"));
    dom.dist.textContent = distText(st.remainingDist);
    dom.instr.textContent = S.destName ? "to " + S.destName : "to your destination";
  }
  clear(dom.thenEl);
  const nn = st.nextNext;
  if (nn && st.gapToNextNext < 1000) { dom.thenEl.hidden = false; dom.thenEl.append(h("span", "Then"), maneuverIcon(nn)); }
  else dom.thenEl.hidden = true;

  // Bottom bar
  dom.time.textContent = durText(st.remainingTime);
  dom.sub.textContent = `${distText(st.remainingDist)} · ${fmt.clock(st.eta)}`;
  dom.arriveAt.textContent = fmt.clock(st.eta);
  const units = settings.get("units");
  const sp = st.speed != null ? (units === "imperial" ? st.speed * 2.23694 : st.speed * 3.6) : null;
  dom.speed.firstChild.textContent = sp != null ? Math.round(sp) : "–";
  dom.speed.lastChild.textContent = units === "imperial" ? "mph" : "km/h";
  // Lane guidance for the coming maneuver.
  clear(dom.lanes);
  const showLanes = next && next.lanes && st.distToNext < 1500;
  dom.lanes.hidden = !showLanes;
  if (showLanes) dom.lanes.append(lanesEl(next.lanes));
  // Speed limit (driving modes) and speeding warning.
  if (/^(car|truck|scooter)$/.test(S.mode)) checkLimit(st);
  dom.speed.classList.toggle("over", !!(S.limit && isFinite(S.limit.kmh) && st.speed * 3.6 > S.limit.kmh * 1.05 + 2));
  checkNight(st.snapped[0], st.snapped[1]);
  extra.navUpdate(S, st, p);
  app.map.redraw();
  if (st.justArrived) { haptic("success"); showArrival(); }
}

async function reroute(pos, eng) {
  if (!S) return null;
  const rest = remainingWaypoints(S.waypoints, eng.waypointsPassed).filter(Boolean);
  if (!rest.length) return null;
  try {
    const routes = await api.route(S.mode, [[pos.lon, pos.lat], ...rest], { alternatives: false, bearing: pos.speed > 2 ? pos.heading : null, avoid: S.avoid || [], exclude: S.exclude || [] });
    if (!S) return null;
    // Found the way back while we were asking: keep the original route.
    if (!eng.stillOff()) return null;
    const nr = routes[0];
    S.waypoints = [null, ...rest];
    eng.waypointsPassed = 0;
    S.route = nr;
    extra.navRerouted(S, nr);
    if (S.sim) S.sim.retarget(nr, pos);
    toast("Route updated");
    return nr;
  } catch (e) {
    if (S) toast("Couldn't re-route: " + e.message);
    return null;
  }
}

function overview() {
  if (!S) return;
  app.follow = "navfree";
  app.updateLocateBtn();
  S.dom.recenter.hidden = false;
  const st = S.state, r = S.engine.route;
  const rest = st ? r.coords.slice(Math.max(0, S.engine.lastIdx)) : r.coords;
  const pts = Loc.last ? rest.concat([[Loc.last.lon, Loc.last.lat]]) : rest;
  app.map.fitBounds(bboxOf(pts), { padding: { ...app.padding(), top: 140, bottom: 120 }, maxZoom: 17 });
}

function stepsDialog() {
  if (!S) return;
  const r = S.engine.route, st = S.state;
  const from = st ? st.stepIndex + 1 : 0;
  const steps = r.steps.slice(from);
  dialog({ title: "Remaining steps", body: h("ol.fm-steps", steps.map((s) => h("li", h("div.fm-step", maneuverIcon(s), h("span.grow", s.text), s.type !== "arrive" && s.distance > 0 ? h("span.muted.small", distText(s.distance)) : null)))) });
}

function moreMenu(anchor) {
  if (!S) return;
  const S0 = S;
  menu(anchor, [
    { label: "Share arrival time", icon: "share", onclick: () => extra.shareEta(S0) },
    app.shareLive ? { label: app.shareLiveLabel(), icon: "myLocation", onclick: () => app.shareLive() } : null,
    { label: driveWanted() ? "Driving mode (big display): on" : "Driving mode (big display): off", icon: "car2", onclick: () => toggleDriveMode() },
    { label: "HUD mode (windscreen)", icon: "mirror", onclick: () => extra.toggleHud() },
    { label: "Steps with landmarks", icon: "accessible", onclick: () => extra.landmarkDialog(S0.engine.route) },
    { label: extra.camerasWanted() ? "Speed camera alerts: on" : "Speed camera alerts: off", icon: "speedcam", onclick: () => {
      const on = !extra.camerasWanted(); app.store.set("speedCams", on);
      extra.navRerouted(S0, S0.engine.route);
      toast(on ? "Speed camera alerts on (check they're legal where you drive)" : "Speed camera alerts off");
    } },
  ]);
}
export const navState = () => S;

// "Record trips while navigating" (Settings): starts the trip recorder with
// live navigation and offers to save it at the end. Simulated drives aren't recorded.
function autoRecordStart(simulate) {
  if (simulate || !app.store.get("autoRecord", false) || !app.recorder || app.recorder.on()) return;
  S.autoRec = true;
  app.recorder.start().catch(() => {});
}
function autoRecordStop(s) {
  if (s.autoRec && app.recorder && app.recorder.on()) app.recorder.stop();
}

function showArrival() {
  const a = S.dom.arrive;
  clear(a).append(h("div.fm-arrivecard", ico("flag"),
    h("div.grow", h("h2", "You've arrived"), S.destName ? h("div.muted", S.destName) : null),
    h("button.btn.primary", { type: "button", onclick: () => stopNavigation() }, "Done")));
  a.hidden = false;
  // Only take focus if it was inside navigation (don't pull it from elsewhere).
  if (S.dom.root.contains(document.activeElement)) a.querySelector(".btn.primary").focus({ preventScroll: true });
  if (S.sim) S.sim.stop();
}

export function stopNavigation({ quiet = false } = {}) {
  if (!S) return;
  const s = S;
  S = null;
  extra.navStop(s);
  s.off.forEach((f) => f());
  if (s.sim) { s.sim.stop(); Loc.stopSimulation(); }
  autoRecordStop(s);
  Voice.stop();
  keepAwake(false, "nav");
  const hadFocus = s.dom.root.contains(document.activeElement);
  s.dom.root.remove();
  if (hadFocus && s.prevFocus && s.prevFocus.isConnected && s.prevFocus.focus) s.prevFocus.focus({ preventScroll: true });
  delete app.root.dataset.nav;
  delete app.root.dataset.drive;
  if (s.night) { delete app.root.dataset.night; app.setNightMap && app.setNightMap(false); }
  app.navRoute = null; app.navHeading = null; app.navCamera = null;
  app.gps.dur = 900;
  app.follow = s.simulate ? "off" : "follow";
  app.updateLocateBtn();
  app.map.easeTo({ bearing: 0, duration: 500 });
  if (app.root.dataset.view === "directions") {
    app.sheet.set("half");
    if (s.route && s.route.bbox) setTimeout(() => app.fitBounds(s.route.bbox), 50);
  }
  app.map.redraw();
  if (!quiet && !s.state?.arrived) toast("Navigation ended");
}
