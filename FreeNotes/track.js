// Trackers, pure: habit streaks + heatmaps, mood stats, goal progress,
// focus-timer (Pomodoro) reports and free-time slots for availability.
import { addDays, startOfWeek, daysBetween, parseYmd, minutes, hhmm } from "./dates.js";

/* ----------------------------------------------------------------- habits */
// habit: { id, name, days: { "YYYY-MM-DD": true }, target: per-week goal (1-7, 7 = daily) }
// Current streak in days (daily habits) — today counts if done, otherwise the run up to yesterday.
export function habitStreak(days, today) {
  const has = (d) => !!(days && days[d]);
  let d = has(today) ? today : addDays(today, -1), n = 0;
  while (has(d)) { n++; d = addDays(d, -1); }
  return n;
}
export function bestStreak(days) {
  const list = Object.keys(days || {}).filter((d) => days[d]).sort();
  let best = 0, run = 0, prev = null;
  for (const d of list) { run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return best;
}
// For weekly targets (e.g. 3×/week): consecutive weeks that met the target (this week counts once met).
export function weekStreak(days, today, target, weekStart = 1) {
  const count = (ws) => { let c = 0; for (let i = 0; i < 7; i++) if (days[addDays(ws, i)]) c++; return c; };
  let ws = startOfWeek(today, weekStart), n = 0;
  if (count(ws) >= target) n++;
  ws = addDays(ws, -7);
  while (count(ws) >= target) { n++; ws = addDays(ws, -7); }
  return n;
}
export function completionRate(days, today, span = 30) {
  let c = 0;
  for (let i = 0; i < span; i++) if (days[addDays(today, -i)]) c++;
  return c / span;
}
// Heatmap grid: `weeks` columns × 7 rows ending with the week containing `today`.
// → [[ymd, ymd, ...7], ...] (column-major, oldest first).
export function heatmapWeeks(today, weeks = 26, weekStart = 1) {
  const last = startOfWeek(today, weekStart);
  const first = addDays(last, -7 * (weeks - 1));
  return [...Array(weeks)].map((_, w) => [...Array(7)].map((_, d) => addDays(first, w * 7 + d)));
}

/* ------------------------------------------------------------------- mood */
// moods: { ymd: { m: 1..5, note } }
export function moodStats(moods, today, span = 30) {
  const vals = [];
  const byWd = [[], [], [], [], [], [], []];
  for (let i = 0; i < span; i++) {
    const d = addDays(today, -i), e = moods[d];
    if (!e || !e.m) continue;
    vals.push(e.m);
    byWd[parseYmd(d).getDay()].push(e.m);
  }
  const avg = (a) => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : null);
  const counts = [0, 0, 0, 0, 0];
  vals.forEach((v) => counts[v - 1]++);
  return { avg: avg(vals), logged: vals.length, byWeekday: byWd.map(avg), counts };
}

/* ------------------------------------------------------------------ goals */
// goal: { milestones: [{ done }], progress?: 0-100 (manual when no milestones) }
export function goalProgress(g) {
  const ms = g.milestones || [];
  if (ms.length) return Math.round((ms.filter((m) => m.done).length / ms.length) * 100);
  return Math.max(0, Math.min(100, Math.round(g.progress || 0)));
}

/* ------------------------------------------------------------ focus timer */
// log: [{ t (start ms), d (ymd), mins, taskId, title, list }]
export function focusReport(log, from, to) {
  const days = new Map(), tasks = new Map(), lists = new Map();
  let total = 0, sessions = 0;
  for (const x of log) {
    if (x.d < from || x.d > to) continue;
    total += x.mins; sessions++;
    days.set(x.d, (days.get(x.d) || 0) + x.mins);
    const key = x.taskId || "";
    const cur = tasks.get(key) || { taskId: x.taskId || null, title: x.title || "No task", mins: 0, sessions: 0 };
    cur.mins += x.mins; cur.sessions++;
    tasks.set(key, cur);
    if (x.list) lists.set(x.list, (lists.get(x.list) || 0) + x.mins);
  }
  const span = daysBetween(from, to) + 1;
  const perDay = [...Array(Math.max(0, span))].map((_, i) => { const d = addDays(from, i); return [d, days.get(d) || 0]; });
  return { total, sessions, perDay, byTask: [...tasks.values()].sort((a, b) => b.mins - a.mins), byList: [...lists.entries()].sort((a, b) => b[1] - a[1]) };
}
export const fmtMins = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, "0")} min` : `${Math.round(m)} min`);

/* ------------------------------------------------------------ free slots */
// busy: [{ s, e }] minutes from midnight for one day → free [{ s, e }] inside [dayStart, dayEnd] of at least minLen.
export function freeSlots(busy, dayStart = "09:00", dayEnd = "17:00", minLen = 30) {
  const S = minutes(dayStart), E = minutes(dayEnd);
  const b = busy.map((x) => ({ s: Math.max(S, x.s), e: Math.min(E, x.e) })).filter((x) => x.e > x.s).sort((x, y) => x.s - y.s);
  const out = [];
  let cur = S;
  for (const x of b) { if (x.s - cur >= minLen) out.push({ s: cur, e: x.s }); cur = Math.max(cur, x.e); }
  if (E - cur >= minLen) out.push({ s: cur, e: E });
  return out;
}
export const slotText = (x) => hhmm(x.s) + "–" + hhmm(x.e);
