// Planning, pure (no DOM): the Eisenhower matrix and day planning
// (time-blocking tasks into the free time between events).
import { addDays, minutes, hhmm } from "./dates.js";

/* ---------------------------------------------------------- Eisenhower */
// Important = priority Medium/High or tagged #important.
// Urgent = overdue or due within `urgentDays` days (default 2), or tagged #urgent.
export const QUADRANTS = [
  { id: "do", title: "Do first", sub: "Urgent · important" },
  { id: "plan", title: "Schedule", sub: "Not urgent · important" },
  { id: "delegate", title: "Delegate", sub: "Urgent · not important" },
  { id: "drop", title: "Don't do", sub: "Not urgent · not important" },
];
export const isImportant = (t) => (t.priority || 0) >= 2 || (t.tags || []).includes("important");
export const isUrgent = (t, today, urgentDays = 2) => (t.tags || []).includes("urgent") || (!!t.due && t.due <= addDays(today, urgentDays));
export function quadrantOf(t, today, urgentDays = 2) {
  const i = isImportant(t), u = isUrgent(t, today, urgentDays);
  return i && u ? "do" : i ? "plan" : u ? "delegate" : "drop";
}
// The smallest change to a task that moves it into quadrant `q` → fields to assign.
export function moveToQuadrant(t, q, today, urgentDays = 2) {
  const wantI = q === "do" || q === "plan", wantU = q === "do" || q === "delegate";
  const ch = {};
  const tags = (t.tags || []).filter((x) => x !== "important" && x !== "urgent");
  if (wantI && !isImportant({ ...t, tags })) ch.priority = 2;
  if (!wantI && (t.priority || 0) >= 2) ch.priority = 1;
  const u = isUrgent({ ...t, tags }, today, urgentDays);
  if (wantU && !u) ch.due = today;
  if (!wantU && u) ch.due = q === "plan" ? addDays(today, urgentDays + 5) : null;
  if (!wantU && u && ch.due === null) ch.time = null;
  if (tags.length !== (t.tags || []).length) ch.tags = tags;
  return ch;
}

/* -------------------------------------------------------- day planning */
// busy: [{ s, e }] in minutes → free intervals inside [dayStart, dayEnd].
export function freeIntervals(busy, dayStart = 8 * 60, dayEnd = 20 * 60) {
  const b = busy.map((x) => ({ s: Math.max(dayStart, x.s), e: Math.min(dayEnd, x.e) })).filter((x) => x.e > x.s).sort((a, c) => a.s - c.s);
  const out = [];
  let cur = dayStart;
  for (const x of b) { if (x.s > cur) out.push({ s: cur, e: x.s }); cur = Math.max(cur, x.e); }
  if (cur < dayEnd) out.push({ s: cur, e: dayEnd });
  return out;
}
export const estOf = (t) => Math.max(5, +t.est || 30);
// Order for auto-planning: overdue/earlier due first, then priority, then manual order.
export const planOrder = (a, b) => (a.due || "9999").localeCompare(b.due || "9999") || (b.priority || 0) - (a.priority || 0) || (a.order || 0) - (b.order || 0);
// Give each task a start time in the free time (snapped to `snap` minutes,
// `gap` minutes between blocks). Tasks that don't fit are left out.
// → [{ id, time: "HH:MM", s, e }]
export function autoSchedule(tasks, busy, { dayStart = 8 * 60, dayEnd = 20 * 60, earliest = 0, snap = 15, gap = 5 } = {}) {
  const taken = busy.map((x) => ({ ...x }));
  const out = [];
  for (const t of tasks.slice().sort(planOrder)) {
    const len = estOf(t);
    const free = freeIntervals(taken, Math.max(dayStart, earliest), dayEnd);
    let placed = null;
    for (const f of free) {
      const s = Math.ceil(f.s / snap) * snap;
      if (s + len <= f.e) { placed = { s, e: s + len }; break; }
    }
    if (!placed) continue;
    out.push({ id: t.id, time: hhmm(placed.s), s: placed.s, e: placed.e });
    taken.push({ s: placed.s, e: placed.e + gap });
  }
  return out;
}
// Minutes from a y offset on a timeline that starts at `startMin` with `pxPerMin`.
export const minuteAt = (y, startMin, pxPerMin, snap = 15) => Math.max(0, Math.min(1439, startMin + Math.round(y / pxPerMin / snap) * snap));
export const blockOf = (t) => { const s = minutes(t.time); return { s, e: s + estOf(t) }; };
export const fmtEst = (m) => (m >= 60 ? (m / 60).toFixed(m % 60 ? 1 : 0).replace(/\.0$/, "") + " h" : m + " min");
