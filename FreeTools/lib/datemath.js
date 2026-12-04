// Calendar maths on plain dates (no time zones involved: dates are Y-M-D).
// Dates are handled as UTC midnight internally so DST never shifts a day.

export const DAY = 86400000;
// Date.UTC maps years 0-99 to 1900-1999; this one doesn't.
export function utc(y, m, d) { const t = new Date(Date.UTC(2000, 0, 1)); t.setUTCFullYear(y, m, d); return t.getTime(); }
export function parseDate(s) {
  if (s instanceof Date) { if (isNaN(s)) throw new Error("Invalid date"); return utc(s.getFullYear(), s.getMonth(), s.getDate()); }
  const m = /^(-?\d{1,6})-(\d{1,2})-(\d{1,2})/.exec(String(s ?? "").trim());
  if (!m) throw new Error("Use a date like 2026-12-31");
  if (Math.abs(+m[1]) > 275000) throw new Error("Year out of range");
  const t = utc(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(t);
  if (d.getUTCMonth() !== +m[2] - 1) throw new Error("No such date");
  return t;
}
export function toISO(t) {
  const d = new Date(t);
  return `${String(d.getUTCFullYear()).padStart(4, "0")}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}
export const today = () => parseDate(new Date());
export const daysInMonth = (y, m) => new Date(utc(y, m + 1, 0)).getUTCDate(); // m 0-based

export function daysBetween(a, b) { return Math.round((parseDate(b) - parseDate(a)) / DAY); }

// Calendar difference a→b as { years, months, days } (b may be before a: values go negative).
export function diffYMD(a, b) {
  let A = parseDate(a), B = parseDate(b), sign = 1;
  if (B < A) { [A, B] = [B, A]; sign = -1; }
  const da = new Date(A), db = new Date(B);
  let months = (db.getUTCFullYear() - da.getUTCFullYear()) * 12 + db.getUTCMonth() - da.getUTCMonth();
  if (db.getUTCDate() < da.getUTCDate()) months--;
  // Whole months first (clamped like addToDate), then the leftover days.
  let anchor = parseDate(addToDate(toISO(A), { months }));
  if (anchor > B) { months--; anchor = parseDate(addToDate(toISO(A), { months })); }
  // A clamped month end counts as a whole month (Jan 31 → Feb 28, Feb 29 → Feb 28 next year).
  else { const nx = parseDate(addToDate(toISO(A), { months: months + 1 })); if (nx <= B) { months++; anchor = nx; } }
  const days = Math.round((B - anchor) / DAY);
  return { years: sign * Math.floor(months / 12) || 0, months: sign * (months % 12) || 0, days: sign * days || 0 };
}

// Add years/months/days. Month arithmetic clamps to the month's last day (Jan 31 + 1 month = Feb 28/29).
export function addToDate(date, { years = 0, months = 0, weeks = 0, days = 0 } = {}) {
  const d = new Date(parseDate(date));
  const totalM = d.getUTCMonth() + months + years * 12;
  const y = d.getUTCFullYear() + Math.floor(totalM / 12), mo = ((totalM % 12) + 12) % 12;
  const day = Math.min(d.getUTCDate(), daysInMonth(y, mo));
  return toISO(utc(y, mo, day) + (days + weeks * 7) * DAY);
}

const isWeekend = (t, weekend) => weekend.includes(new Date(t).getUTCDay());
// Business days from a to b, counting a but not b (like most spreadsheets' NETWORKDAYS minus one end).
// `holidays`: array of ISO dates; `weekend`: day numbers (0 = Sunday).
export function businessDays(a, b, { holidays = [], weekend = [0, 6], inclusive = false } = {}) {
  let A = parseDate(a), B = parseDate(b), sign = 1;
  if (B < A) { [A, B] = [B, A]; sign = -1; }
  const hol = new Set(holidays.map((h) => parseDate(h)));
  if (inclusive) B += DAY;
  // Whole weeks in O(1) (so year-long or millennium-long ranges don't freeze), then the remainder.
  const total = Math.round((B - A) / DAY), weeks = Math.floor(total / 7);
  const perWeek = 7 - new Set(weekend).size;
  let n = weeks * perWeek;
  for (let t = A + weeks * 7 * DAY; t < B; t += DAY) if (!isWeekend(t, weekend)) n++;
  for (const t of hol) if (t >= A && t < B && !isWeekend(t, weekend)) n--;
  return sign * n;
}
export function addBusinessDays(date, n, { holidays = [], weekend = [0, 6] } = {}) {
  let t = parseDate(date);
  const hol = new Set(holidays.map((h) => parseDate(h)));
  const step = n < 0 ? -1 : 1;
  let left = Math.abs(Math.trunc(n)) || 0;
  if (left > 1e6) throw new Error("That's too many working days");
  if (new Set(weekend).size >= 7) throw new Error("Every day is a weekend day");
  while (left > 0) { t += step * DAY; if (!isWeekend(t, weekend) && !hol.has(t)) left--; }
  return toISO(t);
}

export function weekday(date, locale) { return new Date(parseDate(date)).toLocaleDateString(locale, { weekday: "long", timeZone: "UTC" }); }
// ISO 8601 week number.
export function isoWeek(date) {
  const d = new Date(parseDate(date));
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThu = new Date(utc(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d - firstThu) / DAY - 3 + ((firstThu.getUTCDay() + 6) % 7)) / 7);
}
export function dayOfYear(date) { const t = parseDate(date), d = new Date(t); return Math.round((t - utc(d.getUTCFullYear(), 0, 1)) / DAY) + 1; }
export const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

// Age on a date, plus the next birthday.
export function age(birth, on = toISO(today())) {
  const ymd = diffYMD(birth, on);
  const b = new Date(parseDate(birth)), o = new Date(parseDate(on));
  let next = utc(o.getUTCFullYear(), b.getUTCMonth(), Math.min(b.getUTCDate(), daysInMonth(o.getUTCFullYear(), b.getUTCMonth())));
  if (next < parseDate(on)) { const y = o.getUTCFullYear() + 1; next = utc(y, b.getUTCMonth(), Math.min(b.getUTCDate(), daysInMonth(y, b.getUTCMonth()))); }
  const totalDays = daysBetween(birth, on);
  return { ...ymd, totalDays, totalWeeks: Math.floor(totalDays / 7), totalMonths: ymd.years * 12 + ymd.months,
    nextBirthday: toISO(next), daysToBirthday: Math.round((next - parseDate(on)) / DAY), turning: new Date(next).getUTCFullYear() - b.getUTCFullYear() };
}

// Split milliseconds into d/h/m/s for countdowns.
export function splitDuration(ms) {
  const neg = ms < 0; ms = Math.abs(ms);
  const s = Math.floor(ms / 1000);
  return { neg, days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60, ms: ms % 1000 };
}
// "1:02:03.45" style clock for stopwatches/timers.
export function clock(ms, { tenths = false, hundredths = false } = {}) {
  const d = splitDuration(ms);
  const h = d.days * 24 + d.hours;
  let out = (h ? h + ":" + String(d.minutes).padStart(2, "0") : String(d.minutes).padStart(2, "0")) + ":" + String(d.seconds).padStart(2, "0");
  if (hundredths) out += "." + String(Math.floor(d.ms / 10)).padStart(2, "0");
  else if (tenths) out += "." + Math.floor(d.ms / 100);
  return (d.neg ? "-" : "") + out;
}
// Parse "1h 30m", "90", "1:30", "2:00:00", "45s" into milliseconds. Bare numbers are minutes.
export function parseDuration(s) {
  s = String(s).trim().toLowerCase();
  if (!s) return NaN;
  if (/^\d+(:\d{1,2}){1,2}$/.test(s)) {
    const p = s.split(":").map(Number);
    return (p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]) * 1000;
  }
  if (/^\d+(\.\d+)?$/.test(s)) return parseFloat(s) * 60000;
  let total = 0, any = false;
  const re = /(\d+(?:\.\d+)?)\s*(h|hr|hrs|hours?|m|min|mins|minutes?|s|sec|secs|seconds?)/g;
  let m;
  while ((m = re.exec(s))) { any = true; const v = parseFloat(m[1]), u = m[2][0]; total += v * (u === "h" ? 3600000 : u === "m" ? 60000 : 1000); }
  return any ? total : NaN;
}
