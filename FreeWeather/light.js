// Light for photographers: where the sun is, and the day split into night,
// astronomical / nautical twilight, blue hour, golden hour and day. Pure
// functions (no browser or suite imports, unit-tested in tests/).
//
// Phases by the sun's altitude (degrees): golden hour −4° to +6°, blue hour
// −6° to −4° (the deep-blue end of civil twilight), nautical −12° to −6°,
// astronomical −18° to −12°, night below −18°.

const RAD = Math.PI / 180;
// Sun altitude in degrees (NOAA-style approximation, good to ~0.5°). `date` in ms.
export function sunAltitude(date, lat, lon) {
  const d = date / 86400000 - 10957.5; // days since J2000
  const g = (357.529 + 0.98560028 * d) * RAD;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  const ha = (gmst * 15 + lon) * RAD - ra;
  return Math.asin(Math.sin(lat * RAD) * Math.sin(dec) + Math.cos(lat * RAD) * Math.cos(dec) * Math.cos(ha)) / RAD;
}
// Time ranges (unix s) in [from, to) when the sun altitude is within [lo, hi].
export function sunWindows(from, to, lat, lon, lo, hi, step = 300) {
  const out = []; let start = null;
  for (let t = from; t <= to; t += step) {
    const a = sunAltitude(t * 1000, lat, lon), inside = a >= lo && a <= hi;
    if (inside && start == null) start = t;
    if (!inside && start != null) { out.push([start, t]); start = null; }
  }
  if (start != null) out.push([start, to]);
  return out;
}

export const PHASES = [
  { id: "night", label: "Night", lo: -90, hi: -18, color: "#0b1026" },
  { id: "astro", label: "Astronomical twilight", lo: -18, hi: -12, color: "#1a2350" },
  { id: "nautical", label: "Nautical twilight", lo: -12, hi: -6, color: "#2b3d80" },
  { id: "blue", label: "Blue hour", lo: -6, hi: -4, color: "#3f6fd8" },
  { id: "golden", label: "Golden hour", lo: -4, hi: 6, color: "#f2a93b" },
  { id: "day", label: "Daylight", lo: 6, hi: 91, color: "#9fd3f5" },
];
export const phaseOf = (alt) => (PHASES.find((p) => alt >= p.lo && alt < p.hi) || PHASES[PHASES.length - 1]).id;

// [from, to) split into phase segments: [{ from, to, phase }].
export function timeline(from, to, lat, lon, step = 300) {
  const out = [];
  for (let t = from; t < to; t += step) {
    const ph = phaseOf(sunAltitude((t + step / 2) * 1000, lat, lon)), last = out[out.length - 1];
    if (last && last.phase === ph) last.to = Math.min(to, t + step);
    else out.push({ from: t, to: Math.min(to, t + step), phase: ph });
  }
  return out;
}
// Golden and blue hours from a timeline, labelled morning / evening by
// whether the sun is climbing. Polar days can have none, or one long one.
export function photoWindows(segs, lat, lon) {
  return segs.filter((s) => s.phase === "golden" || s.phase === "blue").map((s) => {
    const mid = (s.from + s.to) / 2, rising = sunAltitude((mid + 600) * 1000, lat, lon) > sunAltitude((mid - 600) * 1000, lat, lon);
    return { kind: s.phase, from: s.from, to: s.to, part: rising ? "morning" : "evening" };
  });
}
// 0–100 for a golden / blue window from the hours it covers: some cloud
// (20–60%) catches colour, a fully overcast sky kills it, rain and fog too.
// rows: [{ t, cloud_cover, precipitation, precipitation_probability, visibility }].
export function photoScore(win, rows) {
  const hrs = rows.filter((r) => r.t + 3600 > win.from && r.t < win.to);
  if (!hrs.length) return null;
  const avg = (k, d) => hrs.reduce((a, r) => a + (r[k] ?? d), 0) / hrs.length;
  const cc = avg("cloud_cover", 40), pp = avg("precipitation_probability", 0), wet = Math.max(...hrs.map((r) => r.precipitation ?? 0));
  const vis = Math.min(...hrs.map((r) => r.visibility ?? 20000));
  let s = 100 - Math.abs(cc - 40) * (cc > 40 ? 1.1 : 0.6) - pp * 0.35 - (wet > 0.1 ? 35 : 0) - (vis < 2000 ? 25 : vis < 5000 ? 10 : 0);
  if (win.kind === "blue") s -= Math.max(0, cc - 50) * 0.4; // blue hour wants clearer skies
  return Math.max(0, Math.min(100, Math.round(s)));
}
export const photoWord = (s) => (s == null ? "–" : s >= 75 ? "Excellent" : s >= 55 ? "Good" : s >= 35 ? "Fair" : "Poor");
