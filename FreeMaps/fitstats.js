// Activity statistics for recorded tracks (pure, no DOM): moving time, pace,
// per-km / per-mile splits, best efforts (fastest 1 km, 5 km...), activity
// type, weekly totals and TCX export. Points are [lon, lat, ele, timeMs].
import { haversine } from "./geo.js";

export const ACTIVITIES = {
  walk: { label: "Walk", icon: "walk", sport: "Other" },
  run: { label: "Run", icon: "run", sport: "Running" },
  hike: { label: "Hike", icon: "hike", sport: "Other" },
  ride: { label: "Ride", icon: "bike", sport: "Biking" },
  drive: { label: "Drive", icon: "car", sport: "Other" },
  other: { label: "Activity", icon: "route", sport: "Other" },
};
export const EFFORTS = [[400, "400 m"], [1000, "1 km"], [1609.344, "1 mile"], [5000, "5 km"], [10000, "10 km"], [21097.5, "Half marathon"], [42195, "Marathon"]];

// Seconds spent moving (segment speed over minSpeed, gaps over maxGap ignored).
export function movingTime(points, { minSpeed = 0.4, maxGap = 120 } = {}) {
  let t = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if (!a[3] || !b[3]) continue;
    const dt = (b[3] - a[3]) / 1000;
    if (dt <= 0 || dt > maxGap) continue;
    if (haversine(a, b) / dt >= minSpeed) t += dt;
  }
  return t;
}

// Cumulative distance and time per point (time relative to the first timed point).
function cumulate(points) {
  const d = new Float64Array(points.length), t = new Float64Array(points.length);
  const t0 = points.find((p) => p[3])?.[3] || 0;
  for (let i = 0; i < points.length; i++) {
    d[i] = i ? d[i - 1] + haversine(points[i - 1], points[i]) : 0;
    t[i] = points[i][3] ? (points[i][3] - t0) / 1000 : (i ? t[i - 1] : 0);
  }
  return { d, t };
}

// Splits every `unit` metres: [{ n, dist, time, pace, gain, partial }] (pace = seconds per unit).
export function splits(points, unit = 1000) {
  if (points.length < 2) return [];
  const { d, t } = cumulate(points);
  const out = [];
  let startT = 0, startI = 0, next = unit, n = 1;
  const gainBetween = (i0, i1) => { let g = 0, last = null; for (let i = i0; i <= i1; i++) { const e = points[i][2]; if (e == null) continue; if (last == null) { last = e; continue; } if (e - last >= 3) { g += e - last; last = e; } else if (last - e >= 3) last = e; } return g; };
  for (let i = 1; i < points.length; i++) {
    while (d[i] >= next) {
      // interpolate the time at exactly `next` metres
      const k = (next - d[i - 1]) / ((d[i] - d[i - 1]) || 1);
      const tAt = t[i - 1] + (t[i] - t[i - 1]) * k;
      out.push({ n, dist: unit, time: tAt - startT, pace: tAt - startT, gain: gainBetween(startI, i), partial: false });
      startT = tAt; startI = i; next += unit; n++;
    }
  }
  const last = points.length - 1, rest = d[last] - (next - unit);
  if (rest > unit * 0.05) {
    const time = t[last] - startT;
    out.push({ n, dist: rest, time, pace: rest > 0 ? (time / rest) * unit : 0, gain: gainBetween(startI, last), partial: true });
  }
  return out;
}

// Fastest time over each distance (two-pointer sliding window): [{ dist, label, time, pace }]
export function bestEfforts(points, list = EFFORTS) {
  if (points.length < 2 || !points[0][3]) return [];
  const { d, t } = cumulate(points);
  const total = d[d.length - 1];
  const out = [];
  for (const [dist, label] of list) {
    if (dist > total) break;
    let best = Infinity, j = 0;
    for (let i = 1; i < points.length; i++) {
      while (j < i && d[i] - d[j + 1] >= dist) j++;
      if (d[i] - d[j] < dist) continue;
      // interpolate the start inside segment j..j+1 so the window is exactly `dist`
      const over = d[i] - d[j] - dist, seg = d[j + 1] - d[j] || 1;
      const tStart = t[j] + (t[j + 1] - t[j]) * (over / seg);
      const dt = t[i] - tStart;
      if (dt > 0 && dt < best) best = dt;
    }
    if (isFinite(best)) out.push({ dist, label, time: best, pace: (best / dist) * 1000 });
  }
  return out;
}

// Rough activity type from moving speed.
export function guessActivity(distance, moving) {
  if (!moving || moving < 30) return "other";
  const v = distance / moving;
  return v < 1.9 ? "walk" : v < 4.6 ? "run" : v < 11 ? "ride" : "drive";
}

// "5:12" (minutes:seconds)
export function paceText(secPerUnit) {
  if (!isFinite(secPerUnit) || secPerUnit <= 0) return "–";
  const s = Math.round(secPerUnit), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0");
}

// Everything at once, for the track screen.
export function activitySummary(points, unit = 1000) {
  const { d } = points.length ? cumulate(points) : { d: [0] };
  const distance = d[d.length - 1] || 0;
  const moving = movingTime(points);
  return { distance, moving, pace: distance > 0 && moving > 0 ? (moving / distance) * unit : 0, speed: moving > 0 ? distance / moving : 0,
    type: guessActivity(distance, moving), splits: splits(points, unit), efforts: bestEfforts(points) };
}

// Totals per ISO week (Monday start) for the last `weeks` weeks: [{ start: Date, distance, time, count }]
export function weeklyTotals(tracks, now = new Date(), weeks = 12) {
  const mon = new Date(now); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  const out = [];
  for (let i = weeks - 1; i >= 0; i--) { const s = new Date(mon); s.setDate(s.getDate() - 7 * i); out.push({ start: s, distance: 0, time: 0, count: 0 }); }
  for (const tr of tracks) {
    const c = tr.created || 0;
    for (let i = out.length - 1; i >= 0; i--) {
      if (c >= out[i].start.getTime()) {
        const end = new Date(out[i].start); end.setDate(end.getDate() + 7);
        if (c < end.getTime()) { out[i].distance += tr.stats?.distance || 0; out[i].time += tr.stats?.moving || tr.stats?.duration || 0; out[i].count++; }
        break;
      }
    }
  }
  return out;
}

const esc = (s) => String(s ?? "").replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]));
// Garmin Training Center XML (Strava, Garmin Connect, Runalyze... import it).
export function toTCX(track, sport = "Other") {
  const pts = track.points.filter((p) => p[3]);
  if (!pts.length) throw new Error("This track has no timestamps, so it can't be exported as an activity (use GPX).");
  const { d } = cumulate(pts);
  const start = new Date(pts[0][3]).toISOString();
  const total = (pts[pts.length - 1][3] - pts[0][3]) / 1000;
  const tps = pts.map((p, i) => `        <Trackpoint><Time>${new Date(p[3]).toISOString()}</Time><Position><LatitudeDegrees>${p[1].toFixed(7)}</LatitudeDegrees><LongitudeDegrees>${p[0].toFixed(7)}</LongitudeDegrees></Position>${p[2] != null ? `<AltitudeMeters>${(+p[2]).toFixed(1)}</AltitudeMeters>` : ""}<DistanceMeters>${d[i].toFixed(1)}</DistanceMeters></Trackpoint>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
  <Activities>
    <Activity Sport="${esc(sport)}">
      <Id>${start}</Id>
      <Lap StartTime="${start}">
        <TotalTimeSeconds>${total.toFixed(0)}</TotalTimeSeconds>
        <DistanceMeters>${d[d.length - 1].toFixed(1)}</DistanceMeters>
        <Intensity>Active</Intensity>
        <TriggerMethod>Manual</TriggerMethod>
        <Track>
${tps}
        </Track>
      </Lap>
      <Notes>${esc(track.name)}</Notes>
      <Creator xsi:type="Device_t" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><Name>FreeMaps</Name></Creator>
    </Activity>
  </Activities>
</TrainingCenterDatabase>
`;
}
