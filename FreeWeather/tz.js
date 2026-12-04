// Time zones, day boundaries, polar sun and longitudes for places anywhere.
// Pure functions (no browser or suite imports, unit-tested in tests/).
//
// Open-Meteo answers in unix seconds plus ONE utc_offset_seconds: the offset
// at request time. Forecasts run 16 days, so they often cross a daylight-
// saving change (and a cached forecast may be read after one). Everything
// that turns a unix time into a local hour or local day goes through
// offsetFn(fc), which asks Intl for the real offset at each moment in the
// place's IANA zone and falls back to the fixed offset when Intl can't.

const dtf = new Map();
function fmt(tz) {
  let f = dtf.get(tz);
  if (f === undefined) {
    try { f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }); }
    catch { f = null; }
    dtf.set(tz, f);
  }
  return f;
}
const memo = new Map();
// UTC offset (seconds) in zone `tz` at unix time `ts`; `fallback` if unknown.
export function offsetAt(ts, tz, fallback = 0) {
  if (!tz || !isFinite(ts)) return fallback;
  const f = fmt(tz);
  if (!f) return fallback;
  // Offsets only change on (at least) quarter hours: memoise per 15 minutes.
  const k = tz + "|" + Math.floor(ts / 900);
  let v = memo.get(k);
  if (v !== undefined) return v;
  try {
    const p = f.formatToParts(Math.floor(ts) * 1000), g = (t) => +p.find((x) => x.type === t).value;
    const asUTC = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute"), g("second")) / 1000;
    v = Math.round((asUTC - Math.floor(ts)) / 60) * 60;
  } catch { v = fallback; }
  if (memo.size > 4000) memo.clear();
  memo.set(k, v);
  return v;
}
// ts → offset function for a forecast-like object ({ timezone, utc_offset_seconds }).
export function offsetFn(fc) {
  const tz = fc?.timezone, fb = fc?.utc_offset_seconds || 0;
  if (!tz || tz === "GMT" || tz === "UTC") return () => (tz ? 0 : fb);
  return (ts) => offsetAt(ts, tz, fb);
}
const ov = (o, t) => (typeof o === "function" ? o(t) : o || 0);
// Local wall-clock hour (0–23) and local day number (days since 1970 in local time).
export const localHourAt = (ts, o) => new Date((ts + ov(o, ts)) * 1000).getUTCHours();
export const localDayNum = (ts, o) => Math.floor((ts + ov(o, ts)) / 86400);
// Unix time of the local midnight that starts the day containing ts.
export function localMidnight(ts, o) {
  const m = localDayNum(ts, o) * 86400; // midnight as "local seconds"
  // The offset at midnight can differ from the offset at ts (DST changed during the day).
  let t = m - ov(o, ts);
  t = m - ov(o, t);
  return t;
}
// Unix time of local wall-clock `hours` after the midnight `dayStart` (hours may
// exceed 24: 32 = 08:00 the next day). Honours a DST change in between.
export function atLocal(dayStart, hours, o) {
  const guess = dayStart + hours * 3600;
  return guess + (ov(o, dayStart) - ov(o, guess));
}
// Start of the local day after the one containing ts.
export const nextMidnight = (ts, o) => localMidnight(localMidnight(ts, o) + 30 * 3600, o);
// "YYYY-MM-DD HH:MM" in the place's local time.
export function localStampAt(ts, o, withTime = true) {
  return new Date((ts + ov(o, ts)) * 1000).toISOString().slice(0, withTime ? 16 : 10).replace("T", " ");
}

// Index of the forecast day containing ts. daily.time holds the real local
// midnights. Past the end of the forecast → the last day, flagged `expired`.
export function dayIndexAt(times, ts) {
  if (!times?.length) return { i: 0, expired: true };
  if (ts < times[0]) return { i: 0, expired: false };
  let i = times.length - 1;
  while (i > 0 && times[i] > ts) i--;
  const end = i + 1 < times.length ? times[i + 1] : times[i] + 86400;
  return { i, expired: ts >= end };
}

/* ------------------------------------------------------------ polar sun */
// Open-Meteo's daily sunrise/sunset in polar night are both local midnight
// (daylight 0); in midnight sun sunrise is midnight and sunset the next
// midnight (daylight 86400). Returns what to show instead of "00:00 – 00:00".
export function sunState(rise, set, daylight, dayStart) {
  const len = daylight != null ? daylight : rise != null && set != null ? set - rise : null;
  if (len != null && len <= 60) return { kind: "night", rise: null, set: null, length: 0, label: "Polar night: the sun doesn't rise today" };
  if (len != null && len >= 86400 - 60) return { kind: "day", rise: null, set: null, length: 86400, label: "Midnight sun: the sun doesn't set today" };
  if (rise == null || set == null || (dayStart != null && rise === dayStart && set === dayStart)) return { kind: "unknown", rise: null, set: null, length: len || 0, label: "" };
  return { kind: "normal", rise, set, length: len, label: "" };
}
// From a forecast's daily block.
export const sunFor = (dl, d) => sunState(dl?.sunrise?.[d], dl?.sunset?.[d], dl?.daylight_duration?.[d], dl?.time?.[d]);

/* ------------------------------------------------------------ longitude */
// Any longitude → [-180, 180).
export function normLon(lon) {
  lon = +lon;
  if (lon >= -180 && lon < 180) return Object.is(lon, -0) ? 0 : lon; // in range: untouched (no float drift in cache keys)
  const x = ((((+lon + 180) % 360) + 360) % 360) - 180;
  return Object.is(x, -0) ? 0 : x;
}
// Shift lon by whole turns so it falls inside [lo, hi] when possible (a map
// view can run past ±180°: lo 170, hi 190).
export function lonInto(lon, lo, hi) {
  if (hi - lo >= 360 - 1e-9) return lon;
  let x = lon;
  while (x < lo - 1e-9) x += 360;
  while (x > hi + 1e-9) x -= 360;
  return x >= lo - 1e-9 ? x : lon;
}
// Does box B (lon0..lon1, maybe unwrapped) cover the view's longitudes?
export function lonCovers(B, v) {
  if (B.lon1 - B.lon0 >= 360 - 1e-9) return true;
  const a = lonInto(v.lon0, B.lon0, B.lon1);
  return a >= B.lon0 - 0.01 && a + (v.lon1 - v.lon0) <= B.lon1 + 0.01;
}
