// Date helpers on plain local calendar dates ("YYYY-MM-DD") and times ("HH:MM").
// Pure (no DOM), shared by tasks, calendar, recurrence, the quick-add parser and tests.

export const pad = (n) => String(n).padStart(2, "0");
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const isYmd = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
export function parseYmd(s) {
  const [y, m, d] = String(s).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
export const todayYmd = (now = new Date()) => ymd(now);
// Calendar dates are added in UTC: no local-midnight Date is involved, so a DST
// change at midnight (Brazil, Chile, Lebanon, Iran…) can't skip or repeat a day.
export function addDays(d, n) {
  if (typeof d === "string") {
    const [y, m, dd] = d.split("-").map(Number);
    const x = new Date(Date.UTC(y, (m || 1) - 1, (dd || 1) + n));
    return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
  }
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
export const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate(); // m: 0-11
export function addMonths(d, n, keepDay) {
  const asStr = typeof d === "string";
  const x = asStr ? parseYmd(d) : new Date(d);
  const day = keepDay || x.getDate();
  const t = new Date(x.getFullYear(), x.getMonth() + n, 1);
  t.setDate(Math.min(day, daysInMonth(t.getFullYear(), t.getMonth())));
  if (!asStr) t.setHours(x.getHours(), x.getMinutes(), x.getSeconds(), 0);
  return asStr ? ymd(t) : t;
}
// Whole days from a to b (b - a), DST-safe.
export function daysBetween(a, b) {
  const A = typeof a === "string" ? parseYmd(a) : a, B = typeof b === "string" ? parseYmd(b) : b;
  return Math.round((Date.UTC(B.getFullYear(), B.getMonth(), B.getDate()) - Date.UTC(A.getFullYear(), A.getMonth(), A.getDate())) / 86400000);
}
export const weekday = (s) => parseYmd(s).getDay();
export function startOfWeek(s, weekStart = 0) {
  const wd = weekday(s);
  return addDays(s, -((wd - weekStart + 7) % 7));
}
export const startOfMonth = (s) => s.slice(0, 8) + "01";
export const minutes = (hhmm) => { if (!hhmm) return null; const [h, m] = hhmm.split(":").map(Number); return h * 60 + (m || 0); };
export const hhmm = (mins) => { mins = ((Math.round(mins) % 1440) + 1440) % 1440; return pad(Math.floor(mins / 60)) + ":" + pad(mins % 60); };
export const nowHHMM = (now = new Date()) => pad(now.getHours()) + ":" + pad(now.getMinutes());
// Local Date for a calendar date + optional time.
export function at(dateYmd, time) {
  const d = parseYmd(dateYmd);
  if (time) { const m = minutes(time); d.setHours(Math.floor(m / 60), m % 60, 0, 0); }
  return d;
}

export const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
export const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

const loc = () => (typeof navigator !== "undefined" && navigator.language) || "en-US";
export function fmtTime(t) {
  if (!t) return "";
  const m = minutes(t);
  return new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString(loc(), { hour: "numeric", minute: "2-digit" });
}
export function fmtDate(s, opts = { weekday: "short", month: "short", day: "numeric" }) {
  if (!s) return "";
  const d = parseYmd(s);
  if (opts.year === undefined && d.getFullYear() !== new Date().getFullYear()) opts = { ...opts, year: "numeric" };
  return d.toLocaleDateString(loc(), opts);
}
// "Today", "Tomorrow", "Yesterday", "Friday" (within a week), else "Dec 25".
export function relDay(s, today = todayYmd()) {
  if (!s) return "";
  const n = daysBetween(today, s);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  if (n > 1 && n < 7) return parseYmd(s).toLocaleDateString(loc(), { weekday: "long" });
  return fmtDate(s, { month: "short", day: "numeric" });
}
export const monthTitle = (s) => parseYmd(s).toLocaleDateString(loc(), { month: "long", year: "numeric" });
