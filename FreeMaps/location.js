// Position + heading sources. Real GPS (watchPosition) and the drive
// simulator both come out of the same "position" event, so navigation and
// the trip recorder can't tell them apart.
import { haversine, bearing, normDeg, angleDiff } from "./geo.js";

const listeners = {};
const emit = (t, e) => (listeners[t] || []).slice().forEach((f) => f(e));

export const Loc = {
  last: null,          // { lon, lat, accuracy, speed, heading, altitude, timestamp, simulated }
  watching: false,
  simulating: false,
  error: null,
  compass: null,       // degrees from north, from the device's magnetometer
  compassOn: false,
  on(t, f) { (listeners[t] ||= []).push(f); return () => { const l = listeners[t]; l.splice(l.indexOf(f) >>> 0, 1); }; },

  supported: typeof navigator !== "undefined" && "geolocation" in navigator,

  // Starts watching. Resolves with the first fix, rejects with a friendly Error.
  start() {
    if (!this.supported) return Promise.reject(friendly({ code: 0 }));
    if (this.watching && this.last && Date.now() - this.last.timestamp < 30000) return Promise.resolve(this.last);
    return new Promise((resolve, reject) => {
      let settled = false;
      const ok = (p) => { if (!settled) { settled = true; resolve(p); } };
      const bad = (e) => { if (!settled) { settled = true; reject(e); } };
      this._waiters = (this._waiters || []).concat([{ ok, bad }]);
      if (this.watching) return;
      this.watching = true;
      this.error = null;
      this._id = navigator.geolocation.watchPosition((pos) => this._real(pos), (err) => {
        const e = friendly(err);
        this.error = e;
        if (err.code === 1) { this.stop(); }
        emit("error", e);
        const w = this._waiters || []; this._waiters = [];
        w.forEach((x) => x.bad(e));
      }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 25000 });
    });
  },
  stop() {
    if (this._id != null) navigator.geolocation.clearWatch(this._id);
    this._id = null; this.watching = false;
    emit("state", { watching: false });
  },
  _real(pos) {
    if (this.simulating) return;
    const c = pos.coords;
    const p = { lon: c.longitude, lat: c.latitude, accuracy: c.accuracy, altitude: c.altitude, speed: c.speed, heading: c.heading, timestamp: pos.timestamp || Date.now(), simulated: false };
    this._accept(p);
  },
  _accept(p) {
    const prev = this.last;
    // Derive speed/heading when the device doesn't report them.
    if (prev && p.timestamp > prev.timestamp) {
      const d = haversine([prev.lon, prev.lat], [p.lon, p.lat]), dt = (p.timestamp - prev.timestamp) / 1000;
      if ((p.speed == null || isNaN(p.speed)) && dt > 0 && dt < 30) p.speed = d / dt;
      if ((p.heading == null || isNaN(p.heading)) && d > Math.max(3, (p.accuracy || 10) * 0.3)) p.heading = bearing([prev.lon, prev.lat], [p.lon, p.lat]);
      if ((p.heading == null || isNaN(p.heading)) && prev.heading != null) p.heading = prev.heading;
    }
    if (p.heading != null && isNaN(p.heading)) p.heading = null;
    this.error = null;
    this.last = p;
    emit("position", p);
    const w = this._waiters || []; this._waiters = [];
    w.forEach((x) => x.ok(p));
  },

  /* -------------------------------------------- simulation */
  // feed(push) is called with a push(position) function; returns a stop function.
  simulate(start) {
    this.stopSimulation();
    this.simulating = true;
    this.last = null;
    emit("simulation", { on: true });
    this._simStop = start((p) => { if (this.simulating) this._accept({ ...p, simulated: true }); });
  },
  stopSimulation() {
    if (!this.simulating) return;
    this.simulating = false;
    try { this._simStop && this._simStop(); } catch {}
    this._simStop = null;
    this.last = null;
    emit("simulation", { on: false });
  },

  /* -------------------------------------------- compass */
  // Must be called from a user gesture on iOS (permission prompt).
  async enableCompass() {
    if (this.compassOn) return true;
    const DOE = typeof DeviceOrientationEvent !== "undefined" ? DeviceOrientationEvent : null;
    if (!DOE) return false;
    if (typeof DOE.requestPermission === "function") {
      try { if ((await DOE.requestPermission()) !== "granted") return false; } catch { return false; }
    }
    const absolute = "ondeviceorientationabsolute" in window;
    let smooth = null, lastEmit = 0;
    this._onOrient = (e) => {
      let hd = null;
      if (typeof e.webkitCompassHeading === "number" && !isNaN(e.webkitCompassHeading)) hd = e.webkitCompassHeading;
      else if ((e.absolute || absolute) && e.alpha != null) hd = 360 - e.alpha;
      if (hd == null) return;
      const so = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
      hd = normDeg(hd + so);
      smooth = smooth == null ? hd : normDeg(smooth + angleDiff(smooth, hd) * 0.25);
      this.compass = smooth;
      const now = performance.now();
      if (now - lastEmit > 60) { lastEmit = now; emit("compass", smooth); }
    };
    addEventListener(absolute ? "deviceorientationabsolute" : "deviceorientation", this._onOrient);
    this._orientEvt = absolute ? "deviceorientationabsolute" : "deviceorientation";
    this.compassOn = true;
    // If nothing arrives (desktop), report that.
    return new Promise((res) => setTimeout(() => res(this.compass != null), 1200));
  },
  disableCompass() {
    if (!this.compassOn) return;
    removeEventListener(this._orientEvt, this._onOrient);
    this.compassOn = false; this.compass = null;
  },
  // Best heading: GPS course when moving, otherwise the compass.
  heading() {
    const p = this.last;
    if (p && p.speed > 1.5 && p.heading != null) return p.heading;
    if (this.compass != null) return this.compass;
    return p && p.heading != null ? p.heading : null;
  },
};

export function friendly(err) {
  const e = new Error(
    err.code === 1 ? "Location access is turned off for this site. Allow location in your browser's site settings, then try again." :
    err.code === 2 ? "Your position isn't available right now. Check that location services are on, or move to where you can see the sky." :
    err.code === 3 ? "Finding your position took too long. Try again, ideally outdoors." :
    "This browser can't share your location.");
  e.code = err.code;
  e.denied = err.code === 1;
  return e;
}

export async function permissionState() {
  try { return (await navigator.permissions.query({ name: "geolocation" })).state; } catch { return "prompt"; }
}
