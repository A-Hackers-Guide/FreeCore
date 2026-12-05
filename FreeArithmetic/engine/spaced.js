// Spaced practice for missed problem types (pure: no DOM, no storage, takes the day as an argument).
//
// A "problem type" is a skill id. Getting one wrong adds it to the learner's `missed` map:
//   missed[skillId] = { box, due, streak, last, lastRight, misses, level }
// Reviews come back on an expanding schedule, 1, 3, 7 then 14 days:
//   * wrong (any time): streak = 0, due again tomorrow, and the box is kept, so the next right answer
//     still steps the interval up (a type that keeps tripping you climbs to 7 and 14 days between tries)
//   * right on a different day than the last counted answer: streak + 1; at 2 in a row the type
//     leaves the schedule; otherwise box + 1 and due in INTERVALS[box] days
//   * right on the same day as the last counted answer: ignored (needs separate days)
// Days are local "YYYY-MM-DD" keys (engine/rng.js todayKey), so tests fake the clock by passing a day.
import { addDays } from "./rng.js";

export const INTERVALS = [1, 3, 7, 14];
export const GRADUATE_AFTER = 2;
export const MAX_MISSED = 200;
export const WARM_SIZE = 5;

// Records one answer for `skill`. Mutates `missed`; returns { event, entry?, days? }.
//   event: "missed" (added or reset), "scheduled" (next review in `days`), "graduated" (left the schedule), "none".
export function applyResult(missed, skill, correct, day, meta = {}) {
  if (!missed || typeof missed !== "object" || !skill || !day) return { event: "none" };
  const e = Object.prototype.hasOwnProperty.call(missed, skill) ? missed[skill] : null;
  if (!correct) {
    if (!e) {
      missed[skill] = { box: 0, due: addDays(day, 1), streak: 0, last: day, lastRight: null, misses: 1, level: lvl(meta.level) };
      trim(missed);
      return { event: "missed", entry: missed[skill] };
    }
    e.streak = 0; e.misses = (e.misses || 0) + 1; e.last = day; e.due = addDays(day, 1);
    if (meta.level) e.level = lvl(meta.level);
    return { event: "missed", entry: e };
  }
  if (!e) return { event: "none" };
  if (e.last === day) return { event: "none", entry: e }; // needs a separate day
  e.streak = (e.streak || 0) + 1; e.last = day; e.lastRight = day;
  if (e.streak >= GRADUATE_AFTER) { delete missed[skill]; return { event: "graduated" }; }
  e.box = Math.min(INTERVALS.length - 1, (e.box || 0) + 1);
  const days = INTERVALS[e.box];
  e.due = addDays(day, days);
  return { event: "scheduled", entry: e, days };
}
const lvl = (v) => Math.max(1, Math.min(5, Math.round(+v) || 1));
function trim(missed) {
  const ids = Object.keys(missed);
  if (ids.length <= MAX_MISSED) return;
  ids.sort((a, b) => (missed[a].last < missed[b].last ? -1 : 1));
  for (const id of ids.slice(0, ids.length - MAX_MISSED)) delete missed[id];
}

// Entries due on `day` (due date today or earlier): [{ id, ...entry }], earliest due first, then lowest box.
export function dueEntries(missed, day) {
  if (!missed) return [];
  return Object.entries(missed).filter(([, e]) => e && e.due <= day).map(([id, e]) => ({ id, ...e }))
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.box - b.box || (a.id < b.id ? -1 : 1)));
}
export const dueCount = (missed, day) => dueEntries(missed, day).length;
export const waitingCount = (missed, day) => (missed ? Object.values(missed).filter((e) => e && e.due > day).length : 0);
// The next day anything comes due (null when nothing is waiting).
export function nextDue(missed, day) {
  const ds = Object.values(missed || {}).filter((e) => e && e.due > day).map((e) => e.due).sort();
  return ds[0] || null;
}

/* ------------------------------------------------------------ warm-up */
// warm = { last: day|null, streak, best, log: { day: { c, n } } }
export const blankWarm = () => ({ last: null, streak: 0, best: 0, log: {} });
export const warmDone = (warm, day) => !!(warm && warm.last === day);
// The streak to show on `day`: alive when the last warm-up was today or yesterday.
export function warmStreak(warm, day) {
  if (!warm || !warm.last) return 0;
  return warm.last === day || warm.last === addDays(day, -1) ? warm.streak || 0 : 0;
}
// A finished warm-up on `day` → the new warm object (a second one the same day changes nothing but the log).
export function completeWarm(warm, day, { correct = 0, total = 0 } = {}) {
  const w = { ...blankWarm(), ...(warm || {}), log: { ...((warm && warm.log) || {}) } };
  const prev = w.log[day];
  w.log[day] = { c: Math.max(correct, prev ? prev.c : 0), n: Math.max(total, prev ? prev.n : 0) };
  const keys = Object.keys(w.log).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - 60))) delete w.log[k];
  if (w.last === day) return w;
  w.streak = w.last === addDays(day, -1) ? (w.streak || 0) + 1 : 1;
  w.last = day;
  w.best = Math.max(w.best || 0, w.streak);
  return w;
}
// Picks the warm-up questions: up to `maxDue` due reviews first, the rest from the learner's current level.
// due: [{ id }], current: [skill id] → [{ skill, review }]. Never repeats a skill unless there isn't enough variety.
export function buildWarmup({ due = [], current = [], n = WARM_SIZE, maxDue = 3, rng = null } = {}) {
  const out = [], used = new Set();
  const add = (id, review) => { out.push({ skill: id, review }); used.add(id); };
  for (const d of due) { if (out.length >= Math.min(maxDue, n)) break; if (!used.has(d.id)) add(d.id, true); }
  const cur = rng && rng.shuffle ? rng.shuffle(current.slice()) : current.slice();
  for (const id of cur) { if (out.length >= n) break; if (!used.has(id)) add(id, false); }
  for (const d of due) { if (out.length >= n) break; if (!used.has(d.id)) add(d.id, true); }
  // not enough variety: repeat what we have (a different question each time, seeds differ)
  for (let i = 0; out.length && out.length < n; i++) { const s = out[i % out.length]; out.push({ skill: s.skill, review: s.review }); }
  // mix the order a little so the reviews aren't all first
  return rng && rng.shuffle ? rng.shuffle(out) : out;
}
