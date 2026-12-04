// Loads everything a place needs (forecast, air quality, official alerts),
// works out the alerts, remembers the last result for offline use and tells
// the screens when something changed.
import { forecast, air, nwsAlerts, peek } from "./api.js";
import { computeAlerts, mergeAlerts, notifyNew } from "./alerts.js";
import { setBadge } from "../core/core.js";
import * as places from "./places.js";

const subs = new Set();
export const onData = (f) => { subs.add(f); return () => subs.delete(f); };
const state = new Map(); // place id → { fc, aq, alerts, t, stale }

export const get = (place) => (place ? state.get(place.id) : null);

export async function cachedOnly(place) {
  const r = await peek("fc", place);
  if (!r) return null;
  const a = await peek("air", place);
  const s = { place, fc: r.v, aq: a?.v || null, t: r.t, stale: true, alerts: computeAlerts(r.v, a?.v) };
  if (!state.has(place.id)) state.set(place.id, s);
  return s;
}

export async function load(place, { force = false } = {}) {
  const f = await forecast(place, { force });
  const s = { place, fc: f.v, t: f.t, stale: !!f.stale, error: f.error, aq: null, official: [] };
  s.alerts = computeAlerts(s.fc, null);
  state.set(place.id, s);
  subs.forEach((fn) => fn(place, s));
  // Secondary sources don't block the first paint.
  Promise.allSettled([air(place, { force }), nwsAlerts(place, { force })]).then(([a, n]) => {
    s.aq = a.status === "fulfilled" ? a.value.v : null;
    s.official = n.status === "fulfilled" ? n.value.v || [] : [];
    s.alerts = mergeAlerts(computeAlerts(s.fc, s.aq), s.official);
    subs.forEach((fn) => fn(place, s, "extra"));
    notifyNew(place, s.alerts);
    const cur = places.current();
    if (cur && cur.id === place.id) setBadge(s.alerts.filter((x) => x.level !== "advisory").length);
  });
  return s;
}
