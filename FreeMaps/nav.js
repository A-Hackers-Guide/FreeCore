// Turn-by-turn navigation engine. Pure logic (no DOM): feed it positions,
// it snaps them to the route, tracks the current step, decides what to
// announce and when to re-route. Voice and simulation helpers at the bottom.
import { snapToLine, pointAlong, haversine, spokenDistance, wayName } from "./geo.js";

export const OFF_ROUTE_M = 40;       // further than this from the line counts as off route
export const OFF_ROUTE_MS = 4000;    // ...for at least this long
export const REROUTE_GAP_MS = 12000; // never re-route more often than this

// Announcement distances for a speed in m/s ("far" only at road speeds).
export function thresholds(speed) {
  const v = Math.max(1, speed || 1);
  return {
    far: v >= 20 ? 2000 : v >= 9 ? 1000 : 0,
    mid: Math.min(500, Math.max(150, v * 25)),
    near: Math.min(150, Math.max(40, v * 7)),
    now: Math.min(45, Math.max(12, v * 2.5)),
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
  }
  setRoute(route, initial = false) {
    this.route = route;
    this.lastIdx = 0;
    this.lastAlong = 0;
    this.announced = new Map(); // step index → Set(levels)
    this.stepIdx = 0;
    this.started = !initial ? true : false;
    this.continueSaid = new Set();
  }
  units() { return this.opts.units ? this.opts.units() : "metric"; }
  say(text, prio = 1) { if (this.opts.speak) this.opts.speak(text, prio); }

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
    let snap = snapToLine(p, r.coords, r.cum, Math.max(0, this.lastIdx - 2), Math.max(end, this.lastIdx + 2) + 1);
    if (snap.dist > OFF_ROUTE_M) {
      const g = snapToLine(p, r.coords, r.cum);
      if (g.dist < snap.dist - 10) snap = g;
    }
    const tol = Math.max(OFF_ROUTE_M, Math.min(pos.accuracy || 0, 80));
    const onRoute = snap.dist <= tol;
    if (onRoute) {
      this.lastIdx = snap.index; this.lastAlong = snap.along;
      this.offSince = 0; this.offCount = 0;
    } else {
      if (!this.offSince) this.offSince = now;
      this.offCount++;
    }
    const along = onRoute ? snap.along : this.lastAlong;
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
      this.say(`You have arrived${this.opts.destName ? " at " + this.opts.destName : ""}.`, 2);
    }

    // Voice.
    if (!this.arrived) {
      if (!this.started) {
        this.started = true;
        const first = steps[0];
        let s = first.text;
        if (next && next.type !== "arrive" && distToNext < 400) s += ", then " + lower(next.text);
        this.say(s + ".", 2);
        if (nk >= 0) this.markAbove(nk, distToNext, speed);
      } else if (onRoute && next) {
        this.announce(nk, next, distToNext, speed, nextNext, gapToNextNext);
        if (stepChanged && distToNext > thresholdsFor(speed).continueAt && !this.continueSaid.has(i)) {
          this.continueSaid.add(i);
          const way = wayName(cur);
          this.say(`Continue${way ? " on " + way : ""} for ${spokenDistance(distToNext, this.units())}.`, 1);
        }
      }
    }

    // Re-routing.
    let wantReroute = false;
    if (!onRoute && !this.arrived && this.offSince && now - this.offSince >= OFF_ROUTE_MS && this.offCount >= 2 &&
        now - this.lastReroute >= REROUTE_GAP_MS && !this.rerouting && this.opts.reroute) {
      wantReroute = true;
      this.lastReroute = now;
      this.rerouting = true;
      this.say("Rerouting.", 2);
      Promise.resolve(this.opts.reroute(pos, this)).then((nr) => {
        if (nr) { this.setRoute(nr); this.offSince = 0; this.offCount = 0; }
      }).catch(() => {}).finally(() => { this.rerouting = false; });
    }

    const at = pointAlong(r.coords, r.cum, along, this.lastIdx);
    this.state = {
      onRoute, offBy: snap.dist, snapped: onRoute ? snap.point : p, routeBearing: at.bearing, along, total,
      stepIndex: i, step: cur, next, nextIndex: nk, nextNext, gapToNextNext, distToNext,
      remainingDist, remainingTime, eta: new Date(now + remainingTime * 1000),
      speed: spd ?? speed, arrived: this.arrived, justArrived, rerouting: this.rerouting, wantReroute, leg,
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
    this.say(text + ".", level === "now" ? 2 : 1);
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
  speak(text, prio = 1, force = false) {
    if ((!this.enabled && !force) || !this.supported || !text) return;
    if (prio >= 2) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = this.pick();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-US";
    u.rate = 1; u.pitch = 1;
    speechSynthesis.speak(u);
  },
  stop() { if (this.supported) speechSynthesis.cancel(); },
};
