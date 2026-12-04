// Library insights and calendar maths (pure, no DOM, tested in node):
// counts by year / month / weekday / hour, cameras, lenses, focal lengths,
// apertures, ISO, places, storage; month grids for the calendar; date shifts.

const inc = (m, k, n = 1) => { if (k == null || k === "") return; m.set(k, (m.get(k) || 0) + n); };
const top = (m, n = 8) => [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, n);
const pad = (n) => String(n).padStart(2, "0");
export const dayKeyOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

// Focal length buckets (35 mm equivalent when known), the way photographers think about lenses.
export const FOCAL_BUCKETS = [[0, 20, "Ultra-wide (<20 mm)"], [20, 30, "Wide (20–29 mm)"], [30, 45, "Normal (30–44 mm)"], [45, 70, "Short tele (45–69 mm)"], [70, 135, "Portrait (70–134 mm)"], [135, 1e9, "Telephoto (135 mm+)"]];
export function focalBucket(mm) {
  if (!(mm > 0)) return null;
  const b = FOCAL_BUCKETS.find(([a, z]) => mm >= a && mm < z);
  return b ? b[2] : null;
}
export function isoBucket(iso) {
  if (!(iso > 0)) return null;
  return iso <= 100 ? "≤100" : iso <= 400 ? "200–400" : iso <= 1600 ? "800–1600" : iso <= 6400 ? "3200–6400" : "12800+";
}

// items: library records ({ kind, taken, size, camera, exif, gps, fav, edited, ... }).
export function libraryInsights(items, { placeOf = null } = {}) {
  const byYear = new Map(), cameras = new Map(), lenses = new Map(), focal = new Map(), aperture = new Map(), iso = new Map(), places = new Map(), days = new Map();
  const byMonth = new Array(12).fill(0), byWeekday = new Array(7).fill(0), byHour = new Array(24).fill(0);
  let photos = 0, videos = 0, bytes = 0, withGps = 0, favs = 0, edited = 0, screenshots = 0, first = 0, last = 0, videoSecs = 0;
  for (const it of items) {
    if (it.kind === "video") { videos++; videoSecs += +it.duration || 0; } else photos++;
    bytes += +it.size || 0;
    if (it.fav) favs++;
    if (it.edited) edited++;
    if (it.screenshot) screenshots++;
    if (it.gps && isFinite(it.gps.lat)) { withGps++; if (placeOf) inc(places, placeOf(it)); }
    const t = +it.taken;
    if (t > 0) {
      const d = new Date(t);
      inc(byYear, d.getFullYear());
      byMonth[d.getMonth()]++; byWeekday[d.getDay()]++;
      if (it.takenSrc !== "file" && it.takenSrc !== "name") byHour[d.getHours()]++;
      inc(days, dayKeyOf(t));
      if (!first || t < first) first = t;
      if (t > last) last = t;
    }
    const e = it.exif || {};
    if (it.camera) inc(cameras, it.camera);
    if (e.lens) inc(lenses, e.lens);
    inc(focal, focalBucket(+e.focal35 || +e.focal));
    if (+e.fNumber > 0) inc(aperture, "ƒ/" + (Math.round(+e.fNumber * 10) / 10));
    inc(iso, isoBucket(+e.iso));
  }
  const busiest = top(days, 1)[0] || null;
  return {
    total: items.length, photos, videos, bytes, withGps, favs, edited, screenshots, videoSecs, first, last,
    years: [...byYear.entries()].sort((a, b) => a[0] - b[0]),
    byMonth, byWeekday, byHour,
    cameras: top(cameras), lenses: top(lenses), focal: FOCAL_BUCKETS.map(([, , l]) => [l, focal.get(l) || 0]).filter(([, n]) => n),
    aperture: top(aperture, 10), iso: ["≤100", "200–400", "800–1600", "3200–6400", "12800+"].map((k) => [k, iso.get(k) || 0]).filter(([, n]) => n),
    places: top(places), busiestDay: busiest ? { day: busiest[0], count: busiest[1] } : null,
    activeDays: days.size,
  };
}

// Calendar month grid: weeks (arrays of 7) of { y, m, d, key, inMonth }. weekStart 1 = Monday.
export function monthGrid(year, month, weekStart = 1) {
  const firstDow = new Date(year, month, 1).getDay();
  const lead = (firstDow - weekStart + 7) % 7;
  const start = new Date(year, month, 1 - lead);
  const daysIn = new Date(year, month + 1, 0).getDate();
  const weeks = Math.ceil((lead + daysIn) / 7);
  const out = [];
  for (let w = 0; w < weeks; w++) {
    const row = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + i);
      row.push({ y: d.getFullYear(), m: d.getMonth(), d: d.getDate(), key: dayKeyOf(d.getTime()), inMonth: d.getMonth() === month });
    }
    out.push(row);
  }
  return out;
}
export function countsByDay(items) {
  const m = new Map();
  for (const it of items) if (+it.taken > 0) { const k = dayKeyOf(it.taken); const e = m.get(k); if (e) e.push(it); else m.set(k, [it]); }
  return m;
}
// 0..4 intensity for a heat map, relative to the busiest day (log scale so one huge day doesn't wash the rest out).
export const heatLevel = (n, max) => (!n ? 0 : max <= 1 ? 4 : Math.max(1, Math.min(4, Math.ceil((Math.log(n + 1) / Math.log(max + 1)) * 4))));

// Date shift for "my camera clock was wrong": { days, hours, minutes } or set the first photo to a new time.
export function shiftMs(ms, { days = 0, hours = 0, minutes = 0 } = {}) {
  return ms + ((+days || 0) * 24 * 60 + (+hours || 0) * 60 + (+minutes || 0)) * 60000;
}
export function shiftPlan(items, delta) {
  return items.filter((it) => +it.taken > 0).map((it) => ({ id: it.id, from: it.taken, to: shiftMs(it.taken, delta) }));
}

// "48.8584, 2.2945" → { lat, lon } (or null).
export function parseLatLon(s) {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(String(s || ""));
  if (!m) return null;
  const lat = +m[1], lon = +m[2];
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}
