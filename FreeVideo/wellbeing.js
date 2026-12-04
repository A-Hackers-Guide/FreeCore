// Kids & wellbeing rules, per profile: a daily watch-time limit with a
// wind-down warning, a bedtime lock, "Are you still watching?" after N
// episodes in a row, and break reminders. Pure functions (unit-tested); the
// watch page enforces them. A parent can grant extra minutes with the PIN.

export const WB_DEFAULTS = {
  limitMin: 0,    // daily limit in minutes (0 = no limit)
  warnMin: 5,     // wind-down warning this many minutes before the limit / bedtime
  bedFrom: "",    // "20:30" (empty = no bedtime)
  bedTo: "",      // "07:00"
  stillN: 0,      // ask "Are you still watching?" after this many episodes in a row (0 = never)
  breakMin: 0,    // remind to take a break after this many minutes of continuous watching (0 = never)
};
export const wbConfig = (p = {}) => ({ ...WB_DEFAULTS, ...(p.wb || {}) });
export const wbActive = (cfg) => !!(cfg.limitMin > 0 || (cfg.bedFrom && cfg.bedTo) || cfg.stillN > 0 || cfg.breakMin > 0);

// "20:30" -> 1230 (minutes after midnight), NaN if bad.
export function parseHM(s) {
  const m = String(s || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m || +m[1] > 23 || +m[2] > 59) return NaN;
  return +m[1] * 60 + +m[2];
}
const minutesOf = (d) => d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;

// Is `date` inside the bedtime window? Handles windows over midnight (20:30–07:00).
export function inBedtime(date, from, to) {
  const f = parseHM(from), t = parseHM(to);
  if (!isFinite(f) || !isFinite(t) || f === t) return false;
  const m = minutesOf(date);
  return f < t ? m >= f && m < t : m >= f || m < t;
}
// Minutes until bedtime starts (Infinity if none / already in it).
export function minutesToBedtime(date, from, to) {
  const f = parseHM(from);
  if (!isFinite(f) || !isFinite(parseHM(to)) || inBedtime(date, from, to)) return Infinity;
  let d = f - minutesOf(date);
  if (d < 0) d += 1440;
  return d;
}

// Watch-time limit: { state: "off" | "ok" | "warn" | "over", leftSec }
export function limitState({ usedSec = 0, limitMin = 0, warnMin = 5, extraMin = 0 } = {}) {
  if (!(limitMin > 0)) return { state: "off", leftSec: Infinity };
  const left = (limitMin + (extraMin || 0)) * 60 - usedSec;
  if (left <= 0) return { state: "over", leftSec: 0 };
  return { state: left <= warnMin * 60 ? "warn" : "ok", leftSec: Math.round(left) };
}

// One check while (or before) playing.
//   usedSec: watched today; continuousSec: watched since the last break / pause;
//   inARow: episodes played back to back without the viewer touching anything;
//   bedOkUntil: a parent allowed watching past bedtime until this time (ms).
// -> { block: null | "limit" | "bedtime", warn: null | { kind, leftSec }, still: bool, breakDue: bool }
export function wellbeingCheck({ now = new Date(), usedSec = 0, cfg = WB_DEFAULTS, continuousSec = 0, inARow = 0, extraMin = 0, bedOkUntil = 0 } = {}) {
  const c = { ...WB_DEFAULTS, ...cfg };
  const out = { block: null, warn: null, still: false, breakDue: false };
  const lim = limitState({ usedSec, limitMin: c.limitMin, warnMin: c.warnMin, extraMin });
  const bedOK = bedOkUntil > now.getTime();
  if (c.bedFrom && c.bedTo && !bedOK && inBedtime(now, c.bedFrom, c.bedTo)) out.block = "bedtime";
  else if (lim.state === "over") out.block = "limit";
  if (!out.block) {
    const bedLeft = c.bedFrom && c.bedTo && !bedOK ? minutesToBedtime(now, c.bedFrom, c.bedTo) * 60 : bedOK ? (bedOkUntil - now.getTime()) / 1000 : Infinity;
    const leftSec = Math.min(lim.leftSec, bedLeft);
    if (leftSec <= c.warnMin * 60 && isFinite(leftSec)) out.warn = { kind: bedLeft < lim.leftSec ? "bedtime" : "limit", leftSec: Math.round(leftSec) };
  }
  if (c.stillN > 0 && inARow >= c.stillN) out.still = true;
  if (c.breakMin > 0 && continuousSec >= c.breakMin * 60) out.breakDue = true;
  return out;
}

// Extra minutes granted today: { "2026-12-03": 15 } -> number for `day`.
export const extraFor = (map = {}, day) => +(map && map[day]) || 0;
export const dayKey = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

export function wbSummary(cfg) {
  const c = { ...WB_DEFAULTS, ...cfg };
  const parts = [];
  if (c.limitMin > 0) parts.push(c.limitMin >= 60 ? `${Math.floor(c.limitMin / 60)} h${c.limitMin % 60 ? " " + (c.limitMin % 60) + " min" : ""} a day` : `${c.limitMin} min a day`);
  if (c.bedFrom && c.bedTo) parts.push(`bedtime ${c.bedFrom}–${c.bedTo}`);
  if (c.stillN > 0) parts.push(`check-in after ${c.stillN} episode${c.stillN === 1 ? "" : "s"}`);
  if (c.breakMin > 0) parts.push(`break every ${c.breakMin} min`);
  return parts.join(" · ") || "Off";
}
