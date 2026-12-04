// Turn-by-turn navigation engine. Pure logic (no DOM): feed it positions,
// it snaps them to the route, tracks the current step, decides what to
// announce and when to re-route. Voice and simulation helpers at the bottom.
import { snapToLine, pointAlong, haversine, spokenDistance, wayName, nearestOnSegment, bearing, angleDiff } from "./geo.js";
import { wrongWay } from "./gpsfilter.js";
import { plainText } from "./safe.js";

export const OFF_ROUTE_M = 40;       // further than this from the line counts as off route
export const OFF_ROUTE_MS = 4000;    // ...for at least this long
export const REROUTE_GAP_MS = 12000; // never re-route more often than this
export const REROUTE_MAX_GAP_MS = 60000; // ...and back off to this after failures
export const POOR_FIX_M = 100;       // fixes worse than this can't put us off route
export const BACK_JITTER_M = 30;     // small backward moves along the route are GPS noise
export const WRONG_WAY_FIXES = 3;    // fixes heading against the route before we re-route
// Seconds between deciding to speak and the driver hearing the key words
// (speech start-up + the words before the distance + GPS lag). Prompts are
// timed against where you'll be then, not where the last fix was.
export const VOICE_LAG_S = 1.5;
// Which prompts each verbosity level keeps: "full" everything, "turns" no
// early far-away and "continue for" prompts, "minimal" only the last two.
export const VERBOSITY = { full: ["far", "mid", "near", "now", "continue"], turns: ["mid", "near", "now"], minimal: ["near", "now"] };
// Tunnels / lost signal: with no fix for COAST_AFTER_MS while moving, the
// position keeps moving along the route at the last speed (dead reckoning)
// for up to COAST_MAX_MS, so prompts for exits inside tunnels still come.
// Capped at a minute: stuck in a jam without signal, the guess runs ahead,
// so it mustn't run far enough to give a "turn now" a long way early.
export const COAST_AFTER_MS = 2500;
export const COAST_MAX_MS = 60000;
// Snapping where the route passes the same road twice (a planned U-turn, an
// out-and-back, a loop): segments heading against the direction of travel,
// or far behind our last position, are made to look this much further away.
export const SNAP_HEADING_PENALTY_M = 35;
export const SNAP_BACK_PENALTY_M = 25;
export const rerouteGap = (fails) => Math.min(REROUTE_MAX_GAP_MS, REROUTE_GAP_MS * 2 ** Math.max(0, fails || 0));

// Announcement distances for a speed in m/s ("far" only at road speeds).
// "now" is about 2.5 s ahead (+ VOICE_LAG_S), "near" about 8 s: at motorway
// speed that is ~130 m / ~320 m, so the exit prompt isn't too late to act on
// and the "near" prompt has time to finish before the "now" one.
export function thresholds(speed) {
  const v = Math.max(1, speed || 1);
  return {
    far: v >= 20 ? 2000 : v >= 9 ? 1000 : 0,
    mid: Math.min(600, Math.max(150, v * 25)),
    near: Math.min(320, Math.max(40, v * 8)),
    now: Math.min(90, Math.max(12, v * 2.5)),
  };
}

export class NavEngine {
  // opts: { units: () => "metric"|"imperial", speak(text, priority), reroute(pos, engine) → Promise<route>, destName }
  constructor(route, opts = {}) {
    this.opts = opts;
    this.waypointsPassed = 0;
    this.setRoute(route, true);
    this.offSince = 0;
    this.offCount = 0;
    this.lastReroute = -Infinity;
    this.rerouting = false;
    this.arrived = false;
    this.speedAvg = null;
    this.state = null;
    this.rerouteFails = 0;
    this.wrongCount = 0;
  }
  // Still away from the route? (a re-route that comes back after we found our way again is dropped)
  stillOff() { return !!this.offSince || this.wrongCount >= WRONG_WAY_FIXES; }
  verbosity() { const v = this.opts.verbosity ? this.opts.verbosity() : "full"; return VERBOSITY[v] || VERBOSITY.full; }
  setRoute(route, initial = false) {
    this.route = route;
    this.lastIdx = 0;
    this.lastAlong = 0;
    this.fixAlong = 0;
    this.announced = new Map(); // step index → Set(levels)
    this.stepIdx = 0;
    this.started = !initial ? true : false;
    this.continueSaid = new Set();
    this.segBrg = null; // per-segment bearings, filled on first use
  }
  // Nearest point of the route to p between segments from..to, preferring
  // segments that run the way we're heading and aren't behind us. Returns
  // { index, t, point, dist (real metres off the line), along }.
  snap(p, from, to, heading, speed) {
    const { coords, cum } = this.route;
    const n = coords.length;
    if (n === 1) return { index: 0, t: 0, point: coords[0], dist: haversine(p, coords[0]), along: 0 };
    if (!this.segBrg) { this.segBrg = new Float32Array(n - 1); for (let i = 0; i < n - 1; i++) this.segBrg[i] = bearing(coords[i], coords[i + 1]); }
    from = Math.max(0, from); to = Math.min(n - 1, to);
    const useHeading = heading != null && isFinite(heading) && speed >= 2;
    const behind = this.lastAlong - Math.max(BACK_JITTER_M * 2, 60);
    let best = null, bestCost = Infinity;
    for (let i = from; i < to; i++) {
      if (cum[i + 1] === cum[i]) continue;
      const r = nearestOnSegment(p, coords[i], coords[i + 1]);
      let cost = r.dist;
      if (useHeading && Math.abs(angleDiff(heading, this.segBrg[i])) > 100) cost += SNAP_HEADING_PENALTY_M;
      const along = cum[i] + (cum[i + 1] - cum[i]) * r.t;
      if (this.started && along < behind) cost += SNAP_BACK_PENALTY_M;
      if (cost < bestCost) { bestCost = cost; best = { index: i, t: r.t, point: r.point, dist: r.dist, along }; }
    }
    return best || this.snap(p, 0, n - 1, heading, speed);
  }
  units() { return this.opts.units ? this.opts.units() : "metric"; }
  // meta: { kind: "start"|"turn"|"continue"|"reroute"|"offline"|"arrive", k, level, dist } (for tests and the screen-reader log).
  say(text, prio = 1, meta = {}) { if (this.opts.speak) this.opts.speak(text, prio, meta); }

  // Index of the step we're on for a distance along the route.
  stepAt(along) {
    const { steps, cum } = this.route;
    let i = 0;
    for (let k = 0; k < steps.length; k++) if (cum[steps[k].idx] <= along + 1) i = k; else break;
    return i;
  }
  nextManeuver(i) {
    const { steps } = this.route;
    for (let k = i + 1; k < steps.length; k++) if (!steps[k].minor) return k;
    return -1;
  }

  // Dead reckoning while fixes are missing (call about once a second): moves
  // along the route at the last speed. Returns the state, or null when it
  // doesn't apply (recent fix, stopped, off route, arrived, or too long ago).
  coast(now = Date.now()) {
    const f = this.lastFix, st = this.state;
    if (!f || !st || this.arrived || !st.onRoute || this.rerouting) return null;
    const gap = now - f.timestamp, v = this.speedAvg || 0;
    if (gap < COAST_AFTER_MS || gap > COAST_MAX_MS || v < 3) return null;
    const r = this.route, total = r.cum[r.cum.length - 1];
    // Never coast onto the destination: arrival needs a real fix.
    const d = Math.min(this.fixAlong + v * gap / 1000, total - 40);
    if (d <= this.lastAlong) return null;
    const at = pointAlong(r.coords, r.cum, d, this.lastIdx);
    const s = this.update({ lon: at.point[0], lat: at.point[1], accuracy: 10, speed: v, heading: at.bearing, timestamp: now, coasting: true });
    s.coasting = true;
    return s;
  }

  // Main entry point: returns the navigation state for a position.
  update(pos) {
    const r = this.route, now = pos.timestamp || Date.now();
    const p = [pos.lon, pos.lat];
    // Smoothed speed for thresholds.
    const spd = pos.speed != null && isFinite(pos.speed) ? pos.speed : null;
    if (spd != null) this.speedAvg = this.speedAvg == null ? spd : this.speedAvg * 0.6 + spd * 0.4;
    const speed = this.speedAvg ?? 0;

    // Snap: search a window ahead of the last snap first, then the whole line.
    let end = this.lastIdx;
    const ahead = this.lastAlong + Math.max(400, speed * 40);
    while (end < r.coords.length - 1 && r.cum[end] < ahead) end++;
    const hdg = pos.heading, hspd = spd ?? speed;
    let snap = this.snap(p, Math.max(0, this.lastIdx - 2), Math.max(end, this.lastIdx + 2) + 1, hdg, hspd);
    if (snap.dist > OFF_ROUTE_M) {
      const g = this.snap(p, 0, r.coords.length - 1, hdg, hspd);
      if (g.dist < snap.dist - 10) snap = g;
    }
    const tol = Math.max(OFF_ROUTE_M, Math.min(pos.accuracy || 0, 80));
    const poor = (pos.accuracy || 0) > POOR_FIX_M;
    // Driving against the route direction for a few fixes counts as off route (missed a U-turn).
    const brgHere = pointAlong(r.coords, r.cum, snap.along, snap.index).bearing;
    if (snap.dist <= tol && wrongWay(pos.heading, brgHere, spd ?? speed)) this.wrongCount++; else if (snap.dist <= tol) this.wrongCount = 0;
    const wrong = this.wrongCount >= WRONG_WAY_FIXES;
    // A poor fix can't take us off the route (urban canyons, tunnels): keep the last state.
    const onRoute = poor ? (this.offSince === 0 || snap.dist <= tol) && !wrong : snap.dist <= tol && !wrong;
    if (onRoute) {
      // Small steps backwards along the line are jitter: hold position instead of re-announcing.
      const back = this.lastAlong - snap.along;
      if (back > 0 && back < Math.max(BACK_JITTER_M, Math.min(pos.accuracy || 0, 60)) && !poor) { /* keep lastAlong / lastIdx */ }
      else if (!poor || snap.dist <= tol) { this.lastIdx = snap.index; this.lastAlong = snap.along; }
      this.offSince = 0; this.offCount = 0;
    } else if (!poor || wrong) {
      if (!this.offSince) this.offSince = now;
      this.offCount++;
    }
    if (!pos.coasting) { this.lastFix = pos; this.fixAlong = this.lastAlong; }
    const along = this.lastAlong;
    const total = r.cum[r.cum.length - 1];
    const i = this.stepAt(along);
    const stepChanged = i !== this.stepIdx;
    this.stepIdx = i;
    const steps = r.steps;
    const nk = this.nextManeuver(i);
    const next = nk >= 0 ? steps[nk] : null;
    const distToNext = next ? Math.max(0, r.cum[next.idx] - along) : Math.max(0, total - along);
    const nnk = nk >= 0 ? this.nextManeuver(nk) : -1;
    const nextNext = nnk >= 0 ? steps[nnk] : null;
    const gapToNextNext = nextNext ? r.cum[nextNext.idx] - r.cum[next.idx] : Infinity;

    // Remaining time: rest of this step + all later steps.
    const cur = steps[i];
    const stepStart = r.cum[cur.idx];
    const frac = cur.distance > 0 ? Math.min(1, Math.max(0, (along - stepStart) / cur.distance)) : 1;
    let remainingTime = cur.duration * (1 - frac);
    for (let k = i + 1; k < steps.length; k++) remainingTime += steps[k].duration;
    const remainingDist = Math.max(0, total - along);

    // Which leg / stop we're on.
    const leg = cur.leg;
    if (leg > this.waypointsPassed) this.waypointsPassed = leg;

    // Arrival.
    const distToEnd = haversine(p, r.coords[r.coords.length - 1]);
    const arriveR = Math.max(20, Math.min(pos.accuracy || 0, 35));
    let justArrived = false;
    if (!this.arrived && (remainingDist < arriveR || (distToEnd < arriveR && along > total * 0.5))) {
      this.arrived = true; justArrived = true;
      this.say(`You have arrived${this.opts.destName ? " at " + this.opts.destName : ""}.`, 2, { kind: "arrive" });
    }

    // Voice.
    if (!this.arrived) {
      if (!this.started) {
        this.started = true;
        const first = steps[0];
        let s = first.text;
        if (next && next.type !== "arrive" && distToNext < 400) s += ", then " + lower(next.text);
        this.say(s + ".", 2, { kind: "start" });
        if (nk >= 0) this.markAbove(nk, distToNext, speed);
      } else if (onRoute && next) {
        this.announce(nk, next, Math.max(0, distToNext - speed * VOICE_LAG_S), speed, nextNext, gapToNextNext);
        if (stepChanged && distToNext > thresholdsFor(speed).continueAt && !this.continueSaid.has(i)) {
          this.continueSaid.add(i);
          const way = wayName(cur);
          if (this.verbosity().includes("continue")) this.say(`Continue${way ? " on " + way : ""} for ${spokenDistance(distToNext, this.units())}.`, 1, { kind: "continue", k: i });
        }
      }
    }

    // Re-routing.
    let wantReroute = false, offline = false;
    const offFor = this.offSince ? now - this.offSince : 0;
    if (!onRoute && !this.arrived && this.offSince && offFor >= (wrong ? 0 : OFF_ROUTE_MS) && this.offCount >= 2 &&
        now - this.lastReroute >= rerouteGap(this.rerouteFails) && !this.rerouting && this.opts.reroute) {
      if (this.opts.online && !this.opts.online()) {
        // No network: say it once, then keep guiding back to the old line.
        offline = true;
        if (!this.offlineSaid) { this.offlineSaid = true; this.say("You're off the route, and there's no connection to plan a new one. Head back to the route.", 2, { kind: "offline" }); }
      } else {
        wantReroute = true;
        this.lastReroute = now;
        this.rerouting = true;
        this.say(wrong ? "Make a U-turn when possible. Rerouting." : "Rerouting.", 2, { kind: "reroute" });
        Promise.resolve(this.opts.reroute(pos, this)).then((nr) => {
          if (nr) { this.setRoute(nr); this.offSince = 0; this.offCount = 0; this.wrongCount = 0; this.rerouteFails = 0; this.offlineSaid = false; }
          else if (this.stillOff()) this.rerouteFails++;
        }).catch(() => { this.rerouteFails++; }).finally(() => { this.rerouting = false; });
      }
    }

    const at = pointAlong(r.coords, r.cum, along, this.lastIdx);
    this.state = {
      onRoute, offBy: snap.dist, snapped: onRoute ? at.point : p, routeBearing: at.bearing, along, total,
      stepIndex: i, step: cur, next, nextIndex: nk, nextNext, gapToNextNext, distToNext,
      remainingDist, remainingTime, eta: new Date(now + remainingTime * 1000),
      speed: spd ?? speed, arrived: this.arrived, justArrived, coasting: !!pos.coasting, rerouting: this.rerouting, wantReroute, leg, wrongWay: wrong, offline, poorFix: poor,
    };
    return this.state;
  }

  // Marks levels above the current distance as done so we don't announce stale far levels.
  markAbove(k, dist, speed) {
    const t = thresholds(speed);
    const set = this.announced.get(k) || new Set();
    for (const lvl of ["far", "mid", "near"]) if (t[lvl] && dist < t[lvl] * 0.8) set.add(lvl);
    this.announced.set(k, set);
  }

  announce(k, next, dist, speed, nextNext, gap) {
    if (next.minor) return;
    const t = thresholds(speed);
    const set = this.announced.get(k) || new Set();
    this.announced.set(k, set);
    const units = this.units();
    // The lowest level we've crossed wins; higher ones are skipped.
    let level = null;
    if (dist <= t.now) level = "now";
    else if (dist <= t.near && t.near > t.now * 1.6) level = "near";
    else if (dist <= t.mid) level = "mid";
    else if (t.far && dist <= t.far && dist > t.mid * 1.5) level = "far";
    if (!level || set.has(level)) return;
    // Levels the user turned off still count as said (so a lower one isn't skipped as "repeat").
    if (!this.verbosity().includes(level)) { set.add(level); return; }
    // The final destination: "You have arrived" covers the last moment, and
    // one early "In 500 meters, you will reach..." is enough.
    const final = next.type === "arrive" && next.leg >= this.route.legs.length - 1;
    if (final && (level === "now" || set.has("far") || set.has("mid") || set.has("near"))) { set.add(level); return; }
    // Don't repeat ourselves when two levels fall close together on short steps.
    if (level === "near" && set.lastDist != null && set.lastDist - dist < t.near) { set.add("near"); return; }
    set.lastDist = dist;
    const order = ["far", "mid", "near", "now"];
    for (const l of order.slice(0, order.indexOf(level) + 1)) set.add(l);
    const then = nextNext && !nextNext.minor && gap < Math.max(120, speed * 10) && (level === "near" || level === "now")
      ? ", then " + lower(nextNext.text) : "";
    let text;
    if (next.type === "arrive") {
      text = level === "now" ? next.text.replace(/^Arrive at/, "You have reached") : `In ${spokenDistance(dist, units)}, ${lower(next.text).replace(/^arrive at/, "you will reach")}`;
      if (level === "now" && next.leg < this.route.legs.length - 1) text = `You have reached stop ${next.leg + 1}`;
    } else if (level === "now") text = next.text + then;
    else text = `In ${spokenDistance(dist, units)}, ${lower(next.text)}${then}`;
    this.say(text + ".", level === "now" ? 2 : 1, { kind: "turn", k, level, dist: Math.round(dist) });
    this.lastSpoken = { k, level, text };
  }
}
const thresholdsFor = (speed) => ({ continueAt: speed >= 15 ? 4000 : speed >= 6 ? 2000 : 1200 });
const lower = (s) => s ? s[0].toLowerCase() + s.slice(1) : s;

// Remaining stops after a re-route: the destination plus intermediate stops not yet reached.
export function remainingWaypoints(waypoints, legsDone) { return waypoints.slice(Math.min(waypoints.length - 1, legsDone + 1)); }

/* ------------------------------------------------ simulator */

// Replays a route at OSRM's per-step speeds, one fix per second of
// simulated time. `rate` speeds the clock up (2 = twice as fast).
export class Simulator {
  constructor(route, { rate = 1, interval = 1000 } = {}) {
    this.route = route; this.rate = rate; this.interval = interval;
    this.d = 0; this.t = Date.now(); this.timer = null;
  }
  speedAt(d) {
    const r = this.route;
    let s = r.steps[0];
    for (const st of r.steps) { if (r.cum[st.idx] <= d) s = st; else break; }
    const v = s.duration > 0 ? s.distance / s.duration : 10;
    return Math.max(1.2, Math.min(36, v || 10));
  }
  fix() {
    const r = this.route;
    const at = pointAlong(r.coords, r.cum, this.d);
    return { lon: at.point[0], lat: at.point[1], accuracy: 5, speed: this.d >= r.cum[r.cum.length - 1] ? 0 : this.speedAt(this.d), heading: at.bearing, altitude: null, timestamp: this.t };
  }
  step() {
    const total = this.route.cum[this.route.cum.length - 1];
    const v = this.speedAt(this.d);
    this.d = Math.min(total, this.d + v * (this.interval / 1000));
    this.t += this.interval;
    return this.fix();
  }
  // Switches to a new route (after a re-route), continuing from the closest point.
  retarget(route, from) {
    this.route = route;
    const f = from || this.fix();
    const s = snapToLine([f.lon, f.lat], route.coords, route.cum);
    this.d = s.along;
  }
  start(push) {
    push(this.fix());
    const tick = () => { push(this.step()); this.timer = setTimeout(tick, this.interval / this.rate); };
    this.timer = setTimeout(tick, this.interval / this.rate);
    return () => this.stop();
  }
  stop() { clearTimeout(this.timer); this.timer = null; }
  get done() { return this.d >= this.route.cum[this.route.cum.length - 1]; }
}

/* ------------------------------------------------ voice */

export const Voice = {
  enabled: true,
  voiceName: "",
  get supported() { return typeof speechSynthesis !== "undefined"; },
  voices() { return this.supported ? speechSynthesis.getVoices() : []; },
  pick() {
    const vs = this.voices();
    if (this.voiceName) { const v = vs.find((x) => x.name === this.voiceName); if (v) return v; }
    const lang = (navigator.language || "en").toLowerCase();
    return vs.find((v) => v.lang && v.lang.toLowerCase() === lang && /^en/.test(v.lang.toLowerCase())) ||
      vs.find((v) => v.lang && v.lang.toLowerCase().startsWith("en") && v.default) || vs.find((v) => v.lang && v.lang.toLowerCase().startsWith("en")) || null;
  },
  rate: 1,
  pending: 0,
  speak(text, prio = 1, force = false) {
    // Never speak markup: street and place names come from map data and restored backups.
    text = plainText(text, 600);
    if ((!this.enabled && !force) || !this.supported || !text) return;
    // Urgent prompts cut in; a routine one is dropped when two are already
    // waiting (it would be heard too late to be right).
    if (prio >= 2) { speechSynthesis.cancel(); this.pending = 0; }
    else if (this.pending >= 2) return;
    const u = new SpeechSynthesisUtterance(text);
    const v = this.pick();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-US";
    u.rate = Math.min(1.6, Math.max(0.6, +this.rate || 1)); u.pitch = 1;
    this.pending++;
    const done = () => { this.pending = Math.max(0, this.pending - 1); };
    u.onend = done; u.onerror = done;
    // Some engines stay paused after the tab was in the background.
    try { if (speechSynthesis.paused) speechSynthesis.resume(); } catch {}
    speechSynthesis.speak(u);
  },
  stop() { if (this.supported) speechSynthesis.cancel(); this.pending = 0; },
};
