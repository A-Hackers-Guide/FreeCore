// OpenStreetMap opening_hours evaluator (pure, no DOM). Covers the syntax
// that makes up nearly all real-world values:
//   24/7 · Mo-Fr 08:00-12:00,13:00-17:30 · Sa 10:00-14:00; Su off
//   Mo-Su 18:00-02:00 (past midnight) · 22:00-26:00 · 10:00+ (open end)
//   Jan-Mar,Nov-Dec 09:00-17:00 · Dec 24-26 off · Dec 25-Jan 06 closed
//   Apr 01-Sep 30: 08:00-20:00 · week 01-26/2 · 2025-2027 · Mo[1],Mo[-1]
//   sunrise-sunset · (sunset-01:00)-22:00 · PH off · "by appointment"
//   rule modifiers open/closed/off/unknown · additional rules after "," ·
//   fallback rules after "||".
// Public holidays (PH) and school holidays (SH) can't be known offline, so
// selectors that only name them never match (results are flagged `maybe`).
// Spec: https://wiki.openstreetmap.org/wiki/Key:opening_hours/specification

const WD = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const WD_NAME = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MON_RE = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)";
const WD_RE = "(?:Mo|Tu|We|Th|Fr|Sa|Su)";
const DAY_MS = 864e5;

const pad = (n) => String(n).padStart(2, "0");
const ci = (s) => s.replace(/\b(mo|tu|we|th|fr|sa|su)\b/gi, (x) => x[0].toUpperCase() + x[1].toLowerCase()).replace(/\b(ph|sh)\b/gi, (x) => x.toUpperCase())
  .replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/gi, (x) => x[0].toUpperCase() + x.slice(1).toLowerCase());

/* ------------------------------------------------ parsing */

// Splits a value into rules with their separator: ";" normal, "," additional, "||" fallback.
function splitRules(src) {
  const out = [];
  let cur = "", sep = "normal", q = false;
  const push = (next) => { if (cur.trim()) out.push({ text: cur.trim(), sep }); cur = ""; sep = next; };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '"') { q = !q; cur += c; continue; }
    if (q) { cur += c; continue; }
    if (c === ";") { push("normal"); continue; }
    if (c === "|" && src[i + 1] === "|") { push("fallback"); i++; continue; }
    if (c === ",") {
      // A comma starts an additional rule only when a new selector follows
      // ("Mo-Fr 08:00-12:00, Sa 09:00-12:00"), not inside a list ("Mo,We", "08:00-12:00,13:00-17:00").
      const rest = src.slice(i + 1).trimStart();
      const prev = cur.trimEnd();
      const listCtx = new RegExp(`(?:${WD_RE}|PH|SH|${MON_RE}(?: \\d{1,2})?|week \\d{1,2}(?:-\\d{1,2})?(?:/\\d+)?|\\d{4}|\\])$`).test(prev);
      const selAhead = new RegExp(`^(?:${WD_RE}|PH|SH|${MON_RE}|week\\b|\\d{4}\\b|24/7)`).test(rest);
      if (selAhead && !listCtx && /\d|off|closed|open|unknown|"/.test(prev)) { push("additional"); continue; }
    }
    cur += c;
  }
  push("normal");
  return out;
}

function parseTimePoint(s) {
  s = s.trim();
  let m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (m) return { min: +m[1] * 60 + +m[2] };
  m = s.match(/^(sunrise|sunset|dawn|dusk)$/);
  if (m) return { ev: m[1], off: 0 };
  m = s.match(/^\(\s*(sunrise|sunset|dawn|dusk)\s*([+-])\s*(\d{1,2}):(\d{2})\s*\)$/);
  if (m) return { ev: m[1], off: (m[2] === "-" ? -1 : 1) * (+m[3] * 60 + +m[4]) };
  return null;
}
function parseTimes(s) {
  const out = [];
  // split on commas that are not inside parentheses
  const parts = [];
  let depth = 0, cur = "";
  for (const c of s) { if (c === "(") depth++; if (c === ")") depth--; if (c === "," && !depth) { parts.push(cur); cur = ""; } else cur += c; }
  parts.push(cur);
  for (let p of parts) {
    p = p.trim();
    if (!p) continue;
    let openEnd = false;
    if (p.endsWith("+")) { openEnd = true; p = p.slice(0, -1).trim(); }
    p = p.replace(/\/\d{1,2}(:\d{2})?$/, ""); // "10:00-16:00/01:30" repeating points: treat as the range
    // find the range dash that isn't inside parentheses
    let dash = -1; depth = 0;
    for (let i = 0; i < p.length; i++) { const c = p[i]; if (c === "(") depth++; else if (c === ")") depth--; else if (c === "-" && !depth) { dash = i; break; } }
    if (dash < 0) {
      const a = parseTimePoint(p);
      if (!a) throw new Error("time");
      if (openEnd) out.push({ a, b: null, openEnd: true });
      // a single point in time ("Mo 10:00") isn't an opening period: ignored
      continue;
    }
    const a = parseTimePoint(p.slice(0, dash)), b = parseTimePoint(p.slice(dash + 1));
    if (!a || !b) throw new Error("time");
    out.push({ a, b, openEnd });
  }
  return out;
}

// One rule → { years, dates, weeks, wdays, times, state, comment, any }
function parseRule(text) {
  let s = ci(text.trim());
  const r = { years: null, dates: null, weeks: null, wdays: null, holidays: false, times: null, state: "open", comment: "", explicit: false };
  const cm = s.match(/"([^"]*)"\s*$/);
  if (cm) { r.comment = cm[1]; s = s.slice(0, cm.index).trim(); }
  const mm = s.match(/(?:^|\s)(open|closed|off|unknown)$/i);
  if (mm) { r.state = mm[1].toLowerCase() === "open" ? "open" : mm[1].toLowerCase() === "unknown" ? "unknown" : "closed"; r.explicit = true; s = s.slice(0, mm.index).trim(); }
  if (!s && r.comment && !r.explicit) r.state = "unknown"; // comment-only rule
  if (s === "24/7") { r.times = [{ a: { min: 0 }, b: { min: 1440 } }]; return r; }
  s = s.replace(/:\s*$/, "").replace(/^(.*?):\s+(?=\d|sun|dawn|dusk|\()/, "$1 "); // "Apr-Sep: 08:00-20:00" wide-range colon
  // years
  let m = s.match(/^(\d{4})(?:\s*-\s*(\d{4}))?(?:\/(\d+))?(?=\s|$|,)/);
  if (m) { r.years = [{ a: +m[1], b: m[2] ? +m[2] : +m[1], step: m[3] ? +m[3] : 1 }]; s = s.slice(m[0].length).trim(); }
  // month / date ranges
  const dateItem = new RegExp(`^(${MON_RE})(?:\\s+(\\d{1,2})(?![:\\d]))?(?:\\s*-\\s*(?:(${MON_RE})(?:\\s+(\\d{1,2})(?![:\\d]))?|(\\d{1,2})(?![:\\d])))?`);
  if (dateItem.test(s)) {
    r.dates = [];
    while ((m = s.match(dateItem))) {
      const m1 = MONTHS.indexOf(m[1]);
      const d1 = m[2] ? +m[2] : null;
      let m2 = m[3] ? MONTHS.indexOf(m[3]) : m1, d2 = m[4] ? +m[4] : m[5] ? +m[5] : null;
      if (!m[3] && !m[5]) { m2 = m1; d2 = d1; }
      r.dates.push({ m1, d1, m2, d2 });
      s = s.slice(m[0].length).trim();
      if (s.startsWith(",") && dateItem.test(s.slice(1).trim())) s = s.slice(1).trim(); else break;
    }
  }
  // weeks
  m = s.match(/^week\s+([\d,\-/\s]+?)(?=\s+(?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH|\d{1,2}:|sun|dawn|dusk|\(|off|closed|open|unknown)|$)/);
  if (m) {
    r.weeks = m[1].split(",").map((w) => { const q = w.trim().match(/^(\d{1,2})(?:-(\d{1,2}))?(?:\/(\d+))?$/); if (!q) throw new Error("week"); return { a: +q[1], b: q[2] ? +q[2] : +q[1], step: q[3] ? +q[3] : 1 }; });
    s = s.slice(m[0].length).trim();
  }
  // weekdays and holidays
  const wdItem = new RegExp(`^(?:(${WD_RE})(?:\\[([-\\d,\\s]+)\\])?(?:\\s*-\\s*(${WD_RE}))?|(PH|SH))`);
  if (wdItem.test(s)) {
    r.wdays = [];
    while ((m = s.match(wdItem))) {
      if (m[4]) r.holidays = true;
      else {
        const a = WD.indexOf(m[1]), b = m[3] ? WD.indexOf(m[3]) : a;
        const nth = m[2] ? m[2].split(",").flatMap((x) => { const q = x.trim().match(/^(-?\d)(?:-(\d))?$/); if (!q) throw new Error("nth"); if (q[2]) { const o = []; for (let i = +q[1]; i <= +q[2]; i++) o.push(i); return o; } return [+q[1]]; }) : null;
        r.wdays.push({ a, b, nth });
      }
      s = s.slice(m[0].length).trim();
      if (s.startsWith(",")) s = s.slice(1).trim(); else break;
    }
    if (!r.wdays.length && r.holidays) r.wdays = null; // only PH/SH: handled by `holidays`
  }
  if (s) r.times = parseTimes(s);
  else if (r.state !== "closed" && !r.times) r.times = [{ a: { min: 0 }, b: { min: 1440 } }];
  r.any = !r.years && !r.dates && !r.weeks && !r.wdays && !r.holidays;
  return r;
}

// Parses a value; throws on syntax we don't understand.
// OSM limits a tag value to 255 characters. Anything much longer (a restored
// backup, a broken API answer) is refused up front: the rule splitter looks
// ahead at every comma, which on a megabyte of commas took minutes.
export const OH_MAX_CHARS = 1000;
export function parseOH(value) {
  if (typeof value !== "string" && typeof value !== "number") throw new Error("empty");
  const src = String(value).trim();
  if (!src) throw new Error("empty");
  if (src.length > OH_MAX_CHARS) throw new Error("too long");
  if (/\beaster\b|\bschool\b/i.test(src)) throw new Error("unsupported");
  return splitRules(src).map((r) => ({ ...parseRule(r.text), sep: r.sep }));
}

/* ------------------------------------------------ matching */

function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - day + 3);
  const first = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((t - first) / DAY_MS - 3 + ((first.getUTCDay() + 6) % 7)) / 7);
}
const inStep = (v, { a, b, step }) => v >= a && v <= b && (v - a) % step === 0;
function dateMatch(d, { m1, d1, m2, d2 }) {
  const v = d.getMonth() * 100 + d.getDate();
  const lo = m1 * 100 + (d1 || 1), hi = m2 * 100 + (d2 || 31);
  return lo <= hi ? v >= lo && v <= hi : v >= lo || v <= hi; // ranges across new year
}
function wdayMatch(d, { a, b, nth }) {
  const w = (d.getDay() + 6) % 7;
  const inRange = a <= b ? w >= a && w <= b : w >= a || w <= b;
  if (!inRange) return false;
  if (!nth) return true;
  const day = d.getDate();
  const nFromStart = Math.ceil(day / 7);
  const dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const nFromEnd = -Math.ceil((dim - day + 1) / 7);
  return nth.includes(nFromStart) || nth.includes(nFromEnd);
}
// Does a rule's day selector cover this calendar day?
function ruleMatches(r, d) {
  if (r.years && !r.years.some((y) => inStep(d.getFullYear(), y))) return false;
  if (r.dates && !r.dates.some((x) => dateMatch(d, x))) return false;
  if (r.weeks && !r.weeks.some((w) => inStep(isoWeek(d), w))) return false;
  if (r.wdays) return r.wdays.some((w) => wdayMatch(d, w));
  if (r.holidays) return false; // PH / SH only: unknown offline
  return true;
}

const SUN_DEFAULT = { dawn: 330, sunrise: 360, sunset: 1080, dusk: 1110 };
function timeMin(p, sun) { return p.min != null ? p.min : (sun[p.ev] ?? SUN_DEFAULT[p.ev]) + p.off; }
function ruleIntervals(r, sun) {
  if (!r.times) return [];
  return r.times.map(({ a, b, openEnd }) => {
    const s = timeMin(a, sun);
    let e = b ? timeMin(b, sun) : s + 240; // open end: shown as open for a few hours, flagged
    if (b && e <= s) e += 1440;
    return { s, e, openEnd: !!openEnd };
  });
}
function subtract(list, s, e) {
  const out = [];
  for (const iv of list) {
    if (e <= iv.s || s >= iv.e) { out.push(iv); continue; }
    if (s > iv.s) out.push({ ...iv, e: s });
    if (e < iv.e) out.push({ ...iv, s: e });
  }
  return out;
}

// Intervals of one calendar day (minutes from its midnight; may run past 1440).
function dayIntervals(rules, d, sunFor) {
  let ivs = [], matched = false, maybe = false, comment = "";
  const sun = sunFor ? sunFor(d) || SUN_DEFAULT : SUN_DEFAULT;
  for (const r of rules) {
    if (r.holidays && !r.wdays) maybe = true;
    if (r.holidays && r.wdays) maybe = true;
    if (r.sep === "fallback") { if (matched) continue; }
    if (!ruleMatches(r, d)) continue;
    const these = ruleIntervals(r, sun).map((iv) => ({ ...iv, state: r.state, comment: r.comment }));
    if (r.sep === "additional") {
      if (r.state === "closed") for (const iv of these) ivs = subtract(ivs, iv.s, iv.e);
      else ivs = ivs.concat(these);
    } else {
      // A normal rule replaces whatever earlier rules said about this day.
      ivs = r.state === "closed" ? [] : these;
    }
    if (r.comment) comment = r.comment;
    matched = true;
  }
  return { ivs, matched, maybe, comment };
}

const midnight = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

// Absolute open/unknown periods overlapping [from, to): [{ start, end, state, comment, openEnd }]
export function ohIntervals(value, from, to, { sunFor } = {}) {
  const rules = typeof value === "string" ? parseOH(value) : value;
  const out = [];
  for (let d = addDays(midnight(from), -1); d < to; d = addDays(d, 1)) {
    const { ivs } = dayIntervals(rules, d, sunFor);
    for (const iv of ivs) {
      // DST-safe: built from the calendar day instead of adding raw milliseconds
      const st = new Date(d); st.setMinutes(iv.s); const en = new Date(d); en.setMinutes(iv.e);
      if (en > from && st < to) out.push({ start: st, end: en, state: iv.state, comment: iv.comment, openEnd: iv.openEnd });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

// State at a moment: { open: true|false|null, unknown, maybe, comment, next: Date|null, error? }
// open is null when the value can't be evaluated or the rule says "unknown".
export function ohState(value, date = new Date(), opts = {}) {
  let rules;
  try { rules = parseOH(value); } catch (e) { return { open: null, unknown: true, error: e.message, next: null }; }
  const s24 = String(value).trim() === "24/7";
  const ivs = ohIntervals(rules, date, addDays(date, 8), opts);
  const at = ivs.filter((iv) => iv.start <= date && iv.end > date);
  const unknownNow = at.some((iv) => iv.state === "unknown");
  const openNow = at.some((iv) => iv.state === "open");
  const maybe = rules.some((r) => r.holidays);
  const comment = (at.find((iv) => iv.comment) || {}).comment || "";
  // next change: the next boundary where open-ness flips
  let next = null;
  if (!s24) {
    const isOpenAt = (t) => ivs.some((iv) => iv.state === "open" && iv.start <= t && iv.end > t);
    const cur = isOpenAt(date);
    const bounds = [...new Set(ivs.flatMap((iv) => [iv.start.getTime(), iv.end.getTime()]))].filter((t) => t > date.getTime()).sort((a, b) => a - b);
    for (const t of bounds) if (isOpenAt(new Date(t)) !== cur) { next = new Date(t); break; }
  }
  return { open: unknownNow && !openNow ? null : openNow, unknown: unknownNow, maybe, comment, next, always: s24 || (openNow && !next) };
}
export const ohIsOpen = (value, date, opts) => ohState(value, date, opts).open;

/* ------------------------------------------------ text */

const clockText = (d, h12) => {
  if (h12 == null) return d.toLocaleTimeString([], { hour: "numeric", minute: d.getMinutes() ? "2-digit" : undefined });
  if (!h12) return pad(d.getHours()) + ":" + pad(d.getMinutes());
  const hr = d.getHours() % 12 || 12;
  return hr + (d.getMinutes() ? ":" + pad(d.getMinutes()) : "") + (d.getHours() < 12 ? " am" : " pm");
};
// "Open · closes 9 pm", "Closed · opens 8 am tomorrow", "Open 24 hours".
// → { open, soon, text, maybe } or null when not evaluable.
export function ohStatusText(value, date = new Date(), { h12, ...opts } = {}) {
  const st = ohState(value, date, opts);
  if (st.error) return null;
  if (st.open == null) return { open: null, text: st.comment ? st.comment : "Hours unknown", maybe: st.maybe };
  if (st.always) return { open: true, text: "Open 24 hours", maybe: st.maybe };
  if (!st.next) return { open: st.open, text: st.open ? "Open" : "Closed", maybe: st.maybe };
  const days = Math.round((midnight(st.next) - midnight(date)) / DAY_MS);
  const t = clockText(st.next, h12);
  const when = days === 0 ? t : days === 1 ? t + " tomorrow" : WD_NAME[(st.next.getDay() + 6) % 7] + " " + t;
  const soon = st.next - date < 3600e3;
  return { open: st.open, soon, maybe: st.maybe, text: (st.open ? "Open · closes " : "Closed · opens ") + when + (st.comment ? " · " + st.comment : "") };
}

// This week, Monday first: [{ day: "Mon", date, text: "09:00–17:00", today, closed }]
export function ohWeek(value, date = new Date(), { h12, ...opts } = {}) {
  let rules;
  try { rules = parseOH(value); } catch { return null; }
  const mon = addDays(midnight(date), -((date.getDay() + 6) % 7));
  const out = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(mon, i);
    const { ivs, comment } = dayIntervals(rules, d, opts.sunFor);
    const open = ivs.filter((iv) => iv.state !== "closed").sort((a, b) => a.s - b.s);
    const fmtMin = (m) => { const x = new Date(d); x.setMinutes(m); return clockText(x, h12 ?? false); };
    const text = !open.length ? (comment || "Closed") : open.some((iv) => iv.s <= 0 && iv.e >= 1440) ? "Open 24 hours"
      : open.map((iv) => iv.state === "unknown" ? "?" : fmtMin(iv.s) + "–" + (iv.openEnd ? "late" : fmtMin(iv.e))).join(", ") + (comment ? " (" + comment + ")" : "");
    out.push({ day: WD_NAME[i], date: d, text, today: d.getTime() === midnight(date).getTime(), closed: !open.length });
  }
  return out;
}
