// Loads everything a place needs (forecast, air quality, official alerts),
// works out the alerts, remembers the last result for offline use and tells
// the screens when something changed.
//
// State per place: { place, fc, aq, aqStatus, alerts, official, t, stale,
// pending, offline, error }. `stale` = the saved copy is shown because the
// update failed (offline, rate-limited, service down); `pending` = a saved
// copy is shown while the update runs.
import { forecast, air, nwsAlerts, peek } from "./api.js";
import { computeAlerts, mergeAlerts, notifyNew } from "./alerts.js";
import { setBadge } from "../core/core.js";
import * as places from "./places.js";
import { dayIndexAt } from "./tz.js";

const subs = new Set();
export const onData = (f) => { subs.add(f); return () => subs.delete(f); };
const state = new Map(); // place id → state
const loading = new Map(); // place id → Promise (one update per place at a time)

export const get = (place) => (place ? state.get(place.id) : null);

// A saved forecast's "current" block is from when it was fetched. Hours
// later (offline, or after a failed update) show the forecast for this hour
// instead of conditions from the morning.
export function withNow(fc, now = Date.now() / 1000) {
  if (!fc?.hourly?.time?.length || !fc.current) return fc;
  const age = now - (fc.current.time || 0);
  if (age < 75 * 60) return fc;
  const t = fc.hourly.time;
  let i = t.findIndex((x) => x > now) - 1;
  if (i < 0) i = now < t[0] ? 0 : t.length - 1;
  const cur = { ...fc.current, time: t[i] };
  for (const k of Object.keys(fc.current)) if (k !== "time" && k !== "interval" && fc.hourly[k] && fc.hourly[k][i] != null) cur[k] = fc.hourly[k][i];
  const expired = dayIndexAt(fc.daily?.time, now).expired;
  return { ...fc, current: cur, currentFromHourly: true, expired };
}

export async function cachedOnly(place) {
  const r = await peek("fc", place);
  if (!r) return null;
  const a = await peek("air", place);
  const fc = withNow(r.v);
  const s = { place, fc, aq: a?.v || null, aqStatus: a ? "ok" : "none", t: r.t, aqT: a?.t, stale: false, pending: true, offline: navigator.onLine === false, alerts: computeAlerts(fc, a?.v), official: [] };
  if (!state.has(place.id)) state.set(place.id, s);
  return state.get(place.id);
}

export function load(place, { force = false } = {}) {
  const busy = loading.get(place.id);
  if (busy && !force) return busy;
  const p = run(place, force).finally(() => { if (loading.get(place.id) === p) loading.delete(place.id); });
  loading.set(place.id, p);
  return p;
}
export const isLoading = (place) => !!place && loading.has(place.id);

async function run(place, force) {
  let f;
  try { f = await forecast(place, { force }); }
  catch (e) {
    const prev = state.get(place.id);
    if (prev) { prev.pending = false; prev.stale = true; prev.error = e; prev.offline = navigator.onLine === false; subs.forEach((fn) => fn(place, prev, "status")); }
    throw e;
  }
  const prev = state.get(place.id);
  const fc = withNow(f.v);
  const s = { place, fc, t: f.t, stale: !!f.stale, offline: !!f.offline, error: f.error, pending: false,
    aq: prev?.aq || null, aqT: prev?.aqT, aqStatus: prev?.aq ? "ok" : "loading", official: prev?.official || [] };
  s.alerts = mergeAlerts(computeAlerts(s.fc, s.aq), s.official);
  state.set(place.id, s);
  subs.forEach((fn) => fn(place, s));
  // Secondary sources don't block the first paint.
  Promise.allSettled([air(place, { force }), nwsAlerts(place, { force })]).then(([a, n]) => {
    if (state.get(place.id) !== s) return; // a newer update replaced this one
    if (a.status === "fulfilled") { s.aq = a.value.v; s.aqT = a.value.t; s.aqStatus = a.value.stale ? "stale" : "ok"; }
    else s.aqStatus = s.aq ? "stale" : "failed";
    s.official = n.status === "fulfilled" ? n.value.v || [] : s.official;
    s.alerts = mergeAlerts(computeAlerts(s.fc, s.aq), s.official);
    subs.forEach((fn) => fn(place, s, "extra"));
    notifyNew(place, s.alerts);
    const cur = places.current();
    if (cur && cur.id === place.id) setBadge(s.alerts.filter((x) => x.level !== "advisory").length);
  });
  return s;
}
