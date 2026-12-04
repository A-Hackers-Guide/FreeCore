// Time-based grouping (pure, no DOM): events / trips found from gaps in the
// timeline, burst & series detection, and the year / month index used by
// "Jump to date".
import { hamming } from "./analyze.js";

const HOUR = 3600000;
const pad = (n) => String(n).padStart(2, "0");

// Rounded GPS cell (~11 km), same as library.placeKey (kept here so this file stays pure).
const cell = (g) => (g && isFinite(g.lat) && isFinite(g.lon) ? `${(Math.round(g.lat * 10) / 10).toFixed(1)},${(Math.round(g.lon * 10) / 10).toFixed(1)}` : "");

// Splits the timeline wherever nothing was taken for `gapHours`. Groups with at
// least `minItems` become events, newest first: { key, start, end, items, days, place }.
export function detectEvents(items, { gapHours = 8, minItems = 6, getTime = (i) => i.taken } = {}) {
  const list = items.filter((i) => isFinite(getTime(i)) && getTime(i) > 0).sort((a, b) => getTime(a) - getTime(b));
  const out = [];
  let cur = [];
  const flush = () => {
    if (cur.length >= minItems) {
      const start = getTime(cur[0]), end = getTime(cur[cur.length - 1]);
      const places = new Map();
      for (const it of cur) { const k = cell(it.gps); if (k) places.set(k, (places.get(k) || 0) + 1); }
      const place = [...places.entries()].sort((a, b) => b[1] - a[1])[0];
      out.push({ key: `${start}-${end}`, start, end, items: cur, days: daysSpanned(start, end), place: place ? place[0] : "" });
    }
    cur = [];
  };
  for (const it of list) {
    if (cur.length && getTime(it) - getTime(cur[cur.length - 1]) > gapHours * HOUR) flush();
    cur.push(it);
  }
  flush();
  return out.reverse();
}
export function daysSpanned(start, end) {
  const a = new Date(start); a.setHours(0, 0, 0, 0);
  const b = new Date(end); b.setHours(0, 0, 0, 0);
  return Math.round((b - a) / 86400000) + 1;
}
// Items that belong to an event key "start-end" (inclusive).
export function parseEventKey(key) {
  const m = /^(\d+)-(\d+)$/.exec(String(key || ""));
  return m && +m[1] <= +m[2] ? { start: +m[1], end: +m[2] } : null;
}

// "Sat, 4 May 2024" or "4 – 9 May 2024" / "28 Apr – 3 May 2024" / across years.
export function eventTitle(ev, locale = undefined) {
  const a = new Date(ev.start), b = new Date(ev.end);
  const full = { weekday: "short", day: "numeric", month: "short", year: "numeric" };
  if (ev.days <= 1) return a.toLocaleDateString(locale, full);
  if (a.getFullYear() !== b.getFullYear()) return `${a.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })} – ${b.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}`;
  if (a.getMonth() !== b.getMonth()) return `${a.toLocaleDateString(locale, { day: "numeric", month: "short" })} – ${b.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}`;
  return `${a.getDate()} – ${b.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}`;
}

// Bursts and series: photos taken within `seconds` of the previous one that also
// look alike (when both have a perceptual hash). Groups of 2+, biggest first.
export function burstGroups(items, { seconds = 2, maxDist = 14, getTime = (i) => i.taken } = {}) {
  const list = items.filter((i) => i.kind !== "video" && getTime(i) > 0).sort((a, b) => getTime(a) - getTime(b));
  const groups = [];
  let cur = [];
  for (const it of list) {
    const prev = cur[cur.length - 1];
    const near = prev && getTime(it) - getTime(prev) <= seconds * 1000;
    const ha = prev && prev.an && prev.an.h, hb = it.an && it.an.h;
    const alike = !ha || !hb || hamming(ha, hb) <= maxDist;
    if (near && alike) cur.push(it);
    else { if (cur.length > 1) groups.push(cur); cur = [it]; }
  }
  if (cur.length > 1) groups.push(cur);
  return groups.sort((a, b) => b.length - a.length || getTime(b[0]) - getTime(a[0]));
}

// Year → month counts, newest first: [{ year, count, months: [{ month, key, count }] }]
export function timelineIndex(items, getTime = (i) => i.taken) {
  const years = new Map();
  for (const it of items) {
    const t = getTime(it);
    if (!(t > 0)) continue;
    const d = new Date(t), y = d.getFullYear(), m = d.getMonth();
    let Y = years.get(y);
    if (!Y) { Y = { year: y, count: 0, months: new Map() }; years.set(y, Y); }
    Y.count++;
    Y.months.set(m, (Y.months.get(m) || 0) + 1);
  }
  return [...years.values()].sort((a, b) => b.year - a.year).map((Y) => ({
    year: Y.year, count: Y.count,
    months: [...Y.months.entries()].sort((a, b) => b[0] - a[0]).map(([month, count]) => ({ month, count, key: `${Y.year}-${pad(month + 1)}` })),
  }));
}
