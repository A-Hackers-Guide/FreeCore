// Round 9: watch insights, worked out on the device from the stats the app
// already keeps (state.js stats: seconds per day / source, plus — from this
// round — per hour of the day and day of the week). Nothing is sent anywhere.
// Pure (no DOM), unit-tested in tests/v9.test.mjs.

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const PARTS = [[5, 12, "in the morning"], [12, 17, "in the afternoon"], [17, 21, "in the evening"], [21, 24, "late at night"], [0, 5, "after midnight"]];

// Adds `sec` at time `t` to raw stats' hour / weekday counters (in place).
export function addHourly(raw, sec, t = Date.now()) {
  if (!raw || !(sec > 0)) return raw;
  const d = new Date(t);
  if (!Array.isArray(raw.hours) || raw.hours.length !== 24) raw.hours = new Array(24).fill(0);
  if (!Array.isArray(raw.wdays) || raw.wdays.length !== 7) raw.wdays = new Array(7).fill(0);
  raw.hours[d.getHours()] = Math.round(((+raw.hours[d.getHours()] || 0) + sec) * 10) / 10;
  raw.wdays[d.getDay()] = Math.round(((+raw.wdays[d.getDay()] || 0) + sec) * 10) / 10;
  return raw;
}

const nums = (a, n) => (Array.isArray(a) && a.length === n ? a.map((x) => (Number.isFinite(+x) && +x > 0 ? +x : 0)) : new Array(n).fill(0));
const hourLabel = (h) => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: "numeric" });

// The busiest `span`-hour window of the day (wrapping past midnight). Ties
// go to the window centred on the busier hour.
export function peakWindow(hours = [], span = 3) {
  const h = nums(hours, 24);
  let best = -1, bestMid = -1, at = 0;
  for (let i = 0; i < 24; i++) {
    let s = 0;
    for (let k = 0; k < span; k++) s += h[(i + k) % 24];
    const mid = h[(i + Math.floor(span / 2)) % 24];
    if (s > best || (s === best && mid > bestMid)) { best = s; bestMid = mid; at = i; }
  }
  return best > 0 ? { from: at, to: (at + span) % 24, sec: best } : null;
}

export const partOfDay = (hour) => (PARTS.find(([a, b]) => hour >= a && hour < b) || PARTS[0])[2];

// Longest run of consecutive days with any watching.
export function longestStreak(days = {}) {
  const ks = Object.keys(days || {}).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && days[k] > 0).sort();
  let best = 0, run = 0, prev = null;
  for (const k of ks) {
    const t = Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10));
    run = prev != null && t - prev === 86400000 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  return best;
}

// raw: state stats.raw(); plays: S.plays.all() values; -> insight object.
export function insights(raw = {}, { plays = [], finished = 0 } = {}) {
  const days = raw && raw.days && typeof raw.days === "object" ? raw.days : {};
  const dayVals = Object.values(days).map((x) => +x || 0).filter((x) => x > 0);
  const total = dayVals.reduce((a, b) => a + b, 0);
  const hours = nums(raw && raw.hours, 24), wdays = nums(raw && raw.wdays, 7);
  const hasHours = hours.some((x) => x > 0);
  const peak = peakWindow(hours);
  const wMax = Math.max(...wdays);
  const busiest = wMax > 0 ? wdays.indexOf(wMax) : -1;
  const sessions = +(raw && raw.sessions) || 0;
  const done = +(raw && raw.finished) || finished || 0;
  const avgDay = dayVals.length ? total / dayVals.length : 0;
  const avgSession = sessions ? total / sessions : 0;
  const weekend = wdays[0] + wdays[6], weekday = wdays.slice(1, 6).reduce((a, b) => a + b, 0);
  const ps = (plays || []).filter((p) => p && p.sec > 0);
  const rewatch = ps.filter((p) => (p.n || 0) >= 2).sort((a, b) => (b.n || 0) - (a.n || 0))[0] || null;
  const sources = Object.entries((raw && raw.sources) || {}).filter(([, v]) => +v > 0).sort((a, b) => b[1] - a[1]);
  const lines = [];
  if (peak) lines.push(`You mostly watch ${partOfDay((peak.from + 1) % 24)}, between ${hourLabel(peak.from)} and ${hourLabel(peak.to)}.`);
  if (busiest >= 0) lines.push(`${WEEKDAYS[busiest]} is your biggest viewing day.`);
  if (weekend + weekday > 0) {
    const perWeekendDay = weekend / 2, perWeekday = weekday / 5;
    if (perWeekendDay > perWeekday * 1.5) lines.push("You watch much more at weekends.");
    else if (perWeekday > perWeekendDay * 1.5) lines.push("You watch more on weekdays than at weekends.");
  }
  if (avgSession >= 60) lines.push(`A typical sitting lasts about ${Math.max(1, Math.round(avgSession / 60))} minutes.`);
  if (sessions >= 3) lines.push(`You finish ${Math.min(100, Math.round((done / sessions) * 100))}% of what you start.`);
  if (rewatch) lines.push(`Most rewatched: “${String(rewatch.title || "a video").slice(0, 80)}” (${rewatch.n} times).`);
  return {
    total, activeDays: dayVals.length, avgDay, avgSession, sessions, finished: done,
    completion: sessions ? Math.min(1, done / sessions) : 0,
    hours, wdays, hasHours, peak, busiest, longest: longestStreak(days), sources, lines,
  };
}
