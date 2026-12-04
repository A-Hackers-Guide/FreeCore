// GPS jitter handling (pure, no DOM). Location runs every fix through
// filterFix() before anyone sees it: duplicates and out-of-order fixes are
// dropped, impossible jumps are held back until a second fix confirms them,
// a very poor fix doesn't replace a good recent one, and speed / heading
// derived from noise while standing still are zeroed / kept steady.
import { haversine, bearing } from "./geo.js";

export const MAX_SPEED = 90;        // m/s (~325 km/h): anything faster is a glitch
export const POOR_ACCURACY = 150;   // metres: worse than this is ignored when we had a good fix
export const GOOD_ACCURACY = 50;
export const GOOD_FIX_FRESH_MS = 10000;

// prev: last accepted fix (or null). p: new fix { lon, lat, accuracy, speed, heading, timestamp }.
// state: an object kept between calls ({} to start). Returns { ok, reason, fix }.
export function filterFix(prev, p, state = {}) {
  if (!p || !isFinite(p.lat) || !isFinite(p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) return { ok: false, reason: "invalid" };
  if (p.simulated || !prev) { state.held = null; return { ok: true, fix: derive(prev, { ...p }) }; }
  const dt = (p.timestamp - prev.timestamp) / 1000;
  if (!(dt > 0)) return { ok: false, reason: dt === 0 && p.lat === prev.lat && p.lon === prev.lon ? "duplicate" : "old" };
  const acc = p.accuracy || 0, pacc = prev.accuracy || 0;
  // A poor fix right after a good one only adds noise.
  if (acc > POOR_ACCURACY && pacc && pacc <= GOOD_ACCURACY && dt * 1000 < GOOD_FIX_FRESH_MS) return { ok: false, reason: "inaccurate" };
  // Teleport check: the distance beyond both error circles must be reachable.
  const d = haversine([prev.lon, prev.lat], [p.lon, p.lat]);
  const beyond = Math.max(0, d - acc - pacc);
  if (dt < 60 && beyond / dt > MAX_SPEED) {
    // Hold it: if the next fix agrees with this one, the jump was real (tunnel exit, first real fix after network position).
    const h = state.held;
    if (h && haversine([h.lon, h.lat], [p.lon, p.lat]) <= Math.max(60, (h.accuracy || 0) + acc) && p.timestamp > h.timestamp) {
      state.held = null;
      return { ok: true, reason: "confirmed-jump", fix: derive(null, { ...p }) };
    }
    state.held = { ...p };
    return { ok: false, reason: "jump" };
  }
  state.held = null;
  return { ok: true, fix: derive(prev, { ...p }) };
}

// Fills in speed and heading the device didn't report, ignoring movement
// that fits inside the accuracy circle (standing still with a wandering dot).
export function derive(prev, p) {
  if (p.speed != null && isNaN(p.speed)) p.speed = null;
  if (p.heading != null && isNaN(p.heading)) p.heading = null;
  if (!prev || !(p.timestamp > prev.timestamp)) return p;
  const d = haversine([prev.lon, prev.lat], [p.lon, p.lat]), dt = (p.timestamp - prev.timestamp) / 1000;
  const noise = Math.max(3, (p.accuracy || 10) * 0.5);
  if (p.speed == null && dt > 0 && dt < 30) p.speed = d < noise ? 0 : d / dt;
  if (p.heading == null) {
    if (d > Math.max(3, (p.accuracy || 10) * 0.3) && d >= noise * 0.6) p.heading = bearing([prev.lon, prev.lat], [p.lon, p.lat]);
    else if (prev.heading != null) p.heading = prev.heading;
  }
  // A reported heading while standing still is mostly noise: keep the last one.
  if (p.speed != null && p.speed < 0.5 && prev.heading != null) p.heading = prev.heading;
  return p;
}

// Moving the wrong way along the route? (heading vs. route direction, only at real speed)
export function wrongWay(heading, routeBearing, speed, { minSpeed = 4, angle = 140 } = {}) {
  if (heading == null || routeBearing == null || !(speed >= minSpeed)) return false;
  let diff = Math.abs(((heading - routeBearing) % 360 + 540) % 360 - 180);
  return diff >= angle;
}
