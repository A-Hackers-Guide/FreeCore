// Navigation simulation harness (Node, no DOM). Builds synthetic routes in
// the OSRM step format, runs them through the app's own route model
// (routemodel.js), generates GPS traces along any line (speed, jitter,
// outliers, gaps such as tunnels, device speed/heading or none), and replays
// them through the same pipeline the app uses: filterFix (location.js) →
// NavEngine.update (navui.js), plus NavEngine.coast while fixes are missing.
// Used by tests/navsim.test.mjs.
import { destination, haversine, cumulative, snapToLine, pointAlong, bearing } from "../geo.js";
import { normalizeRoute } from "../routemodel.js";
import { NavEngine, COAST_AFTER_MS } from "../nav.js";
import { filterFix } from "../gpsfilter.js";

/* ------------------------------------------------ deterministic noise */
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  const next = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  next.gauss = () => { const u = Math.max(1e-9, next()), v = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  return next;
}

/* ------------------------------------------------ routes */
// A leg is a list of segments driven one after another:
//   { len, turn (degrees, + = right), name, speed (m/s), type, modifier }
//   { roundabout: exitNumber, radius, name, len, speed }   (right-hand traffic, anticlockwise)
// The first segment of the first leg is the "depart". Each leg ends with an
// "arrive" step; later legs start where the previous one ended (a stop).
// Returns { route (normalised), raw (OSRM JSON), stops: [[lon, lat]...] }.
export function buildRoute(start, startBearing, legs, { mode = "car" } = {}) {
  let pos = start, hdg = startBearing;
  const rawLegs = [], stops = [start];
  legs.forEach((segs, li) => {
    const steps = [];
    segs.forEach((sg, si) => {
      const v = sg.speed || 10;
      if (sg.roundabout) {
        const R = sg.radius || 20, A = 90 * sg.roundabout;
        // Approach radially: the centre is R ahead of the entry point.
        const C = destination(pos, hdg, R);
        const arc = [pos];
        for (let a = 10; a <= A; a += 10) arc.push(destination(C, hdg + 180 - a, R));
        const exitPt = arc[arc.length - 1], out = hdg + 180 - A;
        const arcLen = cumulative(arc).at(-1);
        steps.push(step("roundabout", modFor(A - 180), arc, sg.name, arcLen, v * 0.6, hdg, hdg - 90, sg.roundabout));
        const outLine = [exitPt, destination(exitPt, out, sg.len)];
        steps.push(step("exit roundabout", modFor(A - 180), outLine, sg.name, sg.len, v, out, out));
        pos = outLine[1]; hdg = norm(out);
        return;
      }
      const before = hdg;
      if (si > 0 || li > 0) hdg = norm(hdg + (sg.turn || 0));
      const line = [pos];
      const n = Math.max(1, Math.ceil(sg.len / 50));
      for (let k = 1; k <= n; k++) line.push(destination(pos, hdg, (sg.len * k) / n));
      const type = si === 0 ? "depart" : sg.type || (sg.turn ? "turn" : "new name");
      steps.push(step(type, sg.modifier || (si === 0 ? undefined : modFor(sg.turn || 0)), line, sg.name, sg.len, v, before, hdg));
      pos = line[line.length - 1];
    });
    steps.push(step("arrive", undefined, [pos, pos], "", 0, 1, hdg, 0));
    stops.push(pos);
    const distance = steps.reduce((s, x) => s + x.distance, 0), duration = steps.reduce((s, x) => s + x.duration, 0);
    rawLegs.push({ steps, distance, duration, summary: "" });
  });
  const raw = { legs: rawLegs, distance: rawLegs.reduce((s, l) => s + l.distance, 0), duration: rawLegs.reduce((s, l) => s + l.duration, 0) };
  return { route: normalizeRoute(raw, mode), raw, stops };
}
const norm = (d) => ((d % 360) + 360) % 360;
function modFor(turn) {
  const t = ((turn % 360) + 540) % 360 - 180;
  const a = Math.abs(t);
  if (a < 20) return "straight";
  if (a > 160) return "uturn";
  const side = t > 0 ? "right" : "left";
  return a < 60 ? "slight " + side : a > 120 ? "sharp " + side : side;
}
function step(type, modifier, coords, name, distance, speed, before, after, exit) {
  return {
    geometry: { coordinates: coords }, distance, duration: distance / Math.max(0.5, speed), name: name || "", mode: "driving", intersections: [],
    maneuver: { type, modifier, location: coords[0], bearing_before: Math.round(norm(before)), bearing_after: Math.round(norm(after)), exit },
  };
}

/* ------------------------------------------------ traces */
// Fixes along a polyline at `speed` m/s (number, or fn(along) → m/s), one per
// `interval` ms. Options: jitter (σ metres), accuracy, seed, gaps [[fromM, toM]]
// (no fixes while inside, e.g. a tunnel), deviceSpeed/deviceHeading (false =
// the device doesn't report them), outliers [{ at: metres, off: metres, accuracy }],
// pauses [[metres, ms]] (stand still there, e.g. at a stop), dwell: ms standing at the end.
// Every fix carries _d: the true distance along the line (for checks).
export function trace(coords, { speed = 10, interval = 1000, jitter = 0, accuracy = 6, seed = 7, t0 = 1_000_000, gaps = [], deviceSpeed = true, deviceHeading = true, outliers = [], from = 0, to = Infinity, dwell = 0, pauses = [] } = {}) {
  const cum = cumulative(coords), total = Math.min(to, cum[cum.length - 1]);
  const r = rng(seed), out = [];
  const v = typeof speed === "function" ? speed : () => speed;
  let d = from, t = t0, dwelt = 0;
  const outl = outliers.slice(), pz = pauses.slice().sort((a, b) => a[0] - b[0]);
  let paused = 0;
  for (;;) {
    const at = pointAlong(coords, cum, d);
    const inGap = gaps.some(([a, b]) => d >= a && d < b);
    if (!inGap) {
      let p = at.point;
      if (jitter) p = destination(destination(p, 0, r.gauss() * jitter), 90, r.gauss() * jitter);
      let acc = accuracy * (0.8 + r() * 0.4);
      if (outl.length && d >= outl[0].at) { const o = outl.shift(); p = destination(p, at.bearing + 90, o.off); acc = o.accuracy ?? acc; }
      const moving = d < total && !paused;
      out.push({ lon: p[0], lat: p[1], accuracy: acc, timestamp: t, altitude: null,
        speed: deviceSpeed ? (moving ? Math.max(0, v(d) + r.gauss() * 0.3) : 0) : null,
        heading: deviceHeading && moving ? norm(at.bearing + r.gauss() * 3) : null, _d: d });
    }
    if (d >= total) { if (dwelt >= dwell) break; dwelt += interval; }
    if (pz.length && d >= pz[0][0] && paused < pz[0][1]) { paused += interval; t += interval; continue; }
    if (pz.length && paused >= pz[0][1]) { pz.shift(); paused = 0; }
    d = Math.min(total, d + v(d) * (interval / 1000));
    t += interval;
  }
  return out;
}
// A path that follows `route` up to `atM`, then leaves it: turns `turn`
// degrees and drives `len` metres (a wrong turn), optionally coming back.
export function detour(route, atM, turn, len) {
  const { coords, cum } = route;
  const pts = [];
  for (let i = 0; i < coords.length && cum[i] < atM; i++) pts.push(coords[i]);
  const here = pointAlong(coords, cum, atM);
  pts.push(here.point);
  const h = norm(here.bearing + turn);
  const n = Math.max(1, Math.ceil(len / 25));
  for (let k = 1; k <= n; k++) pts.push(destination(here.point, h, (len * k) / n));
  return pts;
}

/* ------------------------------------------------ replay */
// A simulation: feed(fixes) replays fixes through filterFix + NavEngine like
// the app does; while fixes are missing it calls engine.coast() once a second
// (navui's coast timer). Can be fed again (e.g. along the new route after a
// re-route). opts: { reroute(pos, eng) → route|null, destName, verbosity,
// units, online, truth(t) → true metres along the first route (for coasting) }.
export function createSim(route, opts = {}) {
  const said = [], states = [];
  let cur = null;
  const sim = { route, said, states, reroutes: 0, engine: null };
  const eng = sim.engine = new NavEngine(route, {
    units: () => opts.units || "metric",
    verbosity: () => opts.verbosity || "full",
    online: () => opts.online !== false,
    destName: opts.destName,
    speak: (text, prio, meta) => said.push({ text, prio, meta: meta || {}, t: cur ? cur.timestamp : 0, trueD: cur ? cur._d : null, route: eng.route }),
    reroute: opts.reroute ? async (pos, e) => { sim.reroutes++; return opts.reroute(pos, e); } : undefined,
  });
  let prev = null, fstate = {}, rejected = 0, lastT = null;
  sim.feed = async (fixes) => {
    for (const raw of fixes) {
      if (lastT != null) for (let t = lastT + 1000; t < raw.timestamp; t += 1000) {
        if (t - lastT < COAST_AFTER_MS) continue;
        cur = { timestamp: t, _d: opts.truth ? opts.truth(t) : null, coast: true };
        const st = eng.coast(t);
        if (st) states.push({ ...st, t, coast: true, trueD: cur._d });
      }
      const r = filterFix(prev, raw, fstate);
      rejected = r.ok ? 0 : rejected + 1;
      let p = r.fix;
      if (!r.ok) {
        if (r.reason === "invalid" || rejected < 4 || !prev) continue;
        p = { ...raw }; fstate = {};
      }
      prev = p; cur = p; lastT = p.timestamp;
      const st = eng.update(p);
      states.push({ ...st, t: p.timestamp, trueD: p._d });
      // Let a pending re-route settle before the next fix (fixes come a second apart).
      await new Promise((res) => setImmediate(res));
    }
    return sim;
  };
  return sim;
}
export const replay = (route, fixes, opts) => createSim(route, opts).feed(fixes);

/* ------------------------------------------------ checks */
// Turn prompts: { k, level, text, t, dist (engine's), distTrue (true metres
// to the maneuver on the first route, when known), step }.
export function turnPrompts(sim) {
  return sim.said.filter((s) => s.meta.kind === "turn").map((s) => {
    const r = s.route, st = r.steps[s.meta.k];
    const distTrue = r === sim.route && s.trueD != null ? r.cum[st.idx] - s.trueD : null;
    return { k: s.meta.k, level: s.meta.level, text: s.text, t: s.t, dist: s.meta.dist, distTrue, step: st, route: r };
  });
}
// Rough speaking time of a prompt (seconds) at ~2.6 words a second.
export const speechSecs = (text) => text.split(/s+/).length / 2.6;
export { haversine, snapToLine, bearing };
