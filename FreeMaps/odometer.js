import { haversine } from "./geo.js";

// Pure trip odometer: adds up distance between fixes, ignoring movement
// that fits in the GPS error (standing at a light) and gaps after a jump.
export class Odometer {
  constructor() { this.reset(); }
  reset() { this.dist = 0; this.moving = 0; this.top = 0; this.last = null; this.started = null; }
  add(p) {
    if (!p || !isFinite(p.lat) || !isFinite(p.lon)) return this;
    const t = p.timestamp ?? Date.now();
    if (this.started == null) this.started = t;
    if (p.speed != null && isFinite(p.speed) && (p.accuracy || 0) <= 50) this.top = Math.max(this.top, p.speed);
    const l = this.last;
    if (!l) { this.last = p; return this; }
    const dt = (t - (l.timestamp ?? t)) / 1000;
    if (dt <= 0) return this;
    const d = haversine([l.lon, l.lat], [p.lon, p.lat]);
    const noise = Math.max(4, ((p.accuracy || 10) + (l.accuracy || 10)) * 0.35);
    if (d < noise) return this; // too small to tell from jitter: keep the anchor
    if (dt < 60 && d / dt < 90) { this.dist += d; if (d / dt > 0.8) this.moving += dt; }
    this.last = p;
    return this;
  }
  get avg() { return this.moving > 0 ? this.dist / this.moving : 0; }
}
