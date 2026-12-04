// Recurrence rules for tasks and events. Pure; works on "YYYY-MM-DD" dates.
//
// rule = { freq: "daily" | "weekly" | "monthly" | "yearly",
//          interval?: n (default 1),
//          byday?: [0..6]        weekly: which weekdays (0 = Sunday); monthly with nth: the weekday
//          nth?: 1..5 | -1       monthly: "2nd Tuesday" (nth 2, byday [2]); -1 = last
//          bymonthday?: 1..31    monthly: day of month (clamped to the month's length)
//          until?: "YYYY-MM-DD"  last allowed date (inclusive)
//          count?: n             number of occurrences, counted from the series start }
import { parseYmd, ymd, addDays, daysInMonth, startOfWeek, weekday, daysBetween } from "./dates.js";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const ORD = (n) => { if (n === -1) return "last"; const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

export function normalizeRule(r) {
  if (!r || !r.freq) return null;
  const out = { freq: r.freq, interval: Math.max(1, parseInt(r.interval, 10) || 1) };
  if (Array.isArray(r.byday) && r.byday.length) out.byday = [...new Set(r.byday.map(Number))].filter((d) => d >= 0 && d <= 6).sort();
  if (r.nth) out.nth = Number(r.nth);
  if (r.bymonthday) out.bymonthday = Number(r.bymonthday);
  if (r.until) out.until = r.until;
  if (r.count) out.count = Number(r.count);
  return out;
}

// nth weekday of a month (nth -1 = last); null if it doesn't exist (5th Monday).
function nthWeekday(y, m, wd, nth) {
  if (nth > 0) {
    const first = new Date(y, m, 1).getDay();
    const day = 1 + ((wd - first + 7) % 7) + (nth - 1) * 7;
    return day <= daysInMonth(y, m) ? day : null;
  }
  const last = daysInMonth(y, m), lastWd = new Date(y, m, last).getDay();
  return last - ((lastWd - wd + 7) % 7);
}

// Yields every occurrence date in order, starting at `start` (which counts as
// the first occurrence when it matches the rule).
export function* iterate(rule, start) {
  rule = normalizeRule(rule);
  if (!rule) { yield start; return; }
  const { freq, interval, until, count } = rule;
  let n = 0;
  const emit = (d) => (until && d > until) || (count && n >= count) ? false : (n++, true);
  const s = parseYmd(start);
  let guard = 0;
  if (freq === "daily") {
    for (let k = 0; guard++ < 200000; k++) {
      const d = addDays(start, k * interval);
      if (!emit(d)) return;
      yield d;
    }
  } else if (freq === "weekly") {
    const days = rule.byday || [weekday(start)];
    const ws = startOfWeek(start, 0);
    for (let w = 0; guard++ < 50000; w++) {
      const base = addDays(ws, w * 7 * interval);
      for (const wd of days) {
        const d = addDays(base, wd);
        if (d < start) continue;
        if (!emit(d)) return;
        yield d;
      }
    }
  } else if (freq === "monthly") {
    for (let k = 0; guard++ < 20000; k++) {
      const t = new Date(s.getFullYear(), s.getMonth() + k * interval, 1);
      const y = t.getFullYear(), m = t.getMonth();
      let day;
      if (rule.nth && rule.byday) { day = nthWeekday(y, m, rule.byday[0], rule.nth); if (day == null) continue; }
      else day = Math.min(rule.bymonthday || s.getDate(), daysInMonth(y, m));
      const d = ymd(new Date(y, m, day));
      if (d < start) continue;
      if (!emit(d)) return;
      yield d;
    }
  } else if (freq === "yearly") {
    for (let k = 0; guard++ < 2000; k++) {
      const y = s.getFullYear() + k * interval, m = s.getMonth();
      const d = ymd(new Date(y, m, Math.min(s.getDate(), daysInMonth(y, m))));
      if (!emit(d)) return;
      yield d;
    }
  }
}

// First occurrence strictly after `after` (or on/after when inclusive).
export function nextOccurrence(rule, start, after, inclusive = false) {
  for (const d of iterate(rule, start)) if (inclusive ? d >= after : d > after) return d;
  return null;
}

// Occurrences within [from, to] (inclusive), skipping exdates.
export function occurrences(rule, start, from, to, { exdates = [], max = 1000 } = {}) {
  const out = [];
  if (!rule) return start >= from && start <= to && !exdates.includes(start) ? [start] : [];
  const r = normalizeRule(rule);
  // Daily rules far in the past: jump close to `from` instead of walking (when count isn't involved).
  let s = start;
  if (r.freq === "daily" && !r.count && from > start) {
    const k = Math.floor(daysBetween(start, from) / r.interval);
    s = addDays(start, k * r.interval);
  }
  for (const d of iterate(r, s)) {
    if (d > to) break;
    if (d >= from && !exdates.includes(d)) out.push(d);
    if (out.length >= max) break;
  }
  return out;
}

export function describeRule(rule) {
  rule = normalizeRule(rule);
  if (!rule) return "";
  const { freq, interval } = rule;
  const unit = { daily: "day", weekly: "week", monthly: "month", yearly: "year" }[freq];
  let s = interval === 1 ? { daily: "Daily", weekly: "Weekly", monthly: "Monthly", yearly: "Yearly" }[freq] : `Every ${interval} ${unit}s`;
  if (freq === "daily" && interval === 1) s = "Every day";
  if (freq === "weekly" && rule.byday) {
    const b = rule.byday.join(",");
    if (b === "1,2,3,4,5" && interval === 1) s = "Every weekday";
    else if (b === "0,6" && interval === 1) s = "Every weekend";
    else s = (interval === 1 ? "Every " : `Every ${interval} weeks on `) + rule.byday.map((d) => DAY_NAMES[d]).join(", ");
  }
  if (freq === "monthly" && rule.nth && rule.byday) s += ` on the ${ORD(rule.nth)} ${DAY_NAMES[rule.byday[0]]}`;
  else if (freq === "monthly" && rule.bymonthday) s += ` on the ${ORD(rule.bymonthday)}`;
  if (rule.count) s += `, ${rule.count} times`;
  if (rule.until) s += `, until ${rule.until}`;
  return s;
}

export const PRESETS = [
  ["", "Does not repeat"],
  ["daily", "Every day"],
  ["weekdays", "Every weekday (Mon–Fri)"],
  ["weekly", "Every week"],
  ["biweekly", "Every 2 weeks"],
  ["monthly", "Every month"],
  ["yearly", "Every year"],
  ["custom", "Custom…"],
];
export function presetRule(key, startYmd) {
  switch (key) {
    case "daily": return { freq: "daily", interval: 1 };
    case "weekdays": return { freq: "weekly", interval: 1, byday: [1, 2, 3, 4, 5] };
    case "weekly": return { freq: "weekly", interval: 1, byday: [weekday(startYmd)] };
    case "biweekly": return { freq: "weekly", interval: 2, byday: [weekday(startYmd)] };
    case "monthly": return { freq: "monthly", interval: 1 };
    case "yearly": return { freq: "yearly", interval: 1 };
    default: return null;
  }
}
export function rulePreset(rule) {
  rule = normalizeRule(rule);
  if (!rule) return "";
  if (rule.count || rule.until || rule.nth || rule.bymonthday) return "custom";
  const b = (rule.byday || []).join(",");
  if (rule.freq === "daily" && rule.interval === 1) return "daily";
  if (rule.freq === "weekly" && rule.interval === 1 && b === "1,2,3,4,5") return "weekdays";
  if (rule.freq === "weekly" && rule.interval === 1 && (rule.byday || []).length <= 1) return "weekly";
  if (rule.freq === "weekly" && rule.interval === 2 && (rule.byday || []).length <= 1) return "biweekly";
  if (rule.freq === "monthly" && rule.interval === 1) return "monthly";
  if (rule.freq === "yearly" && rule.interval === 1) return "yearly";
  return "custom";
}
