// iCalendar (RFC 5545) import/export, written from scratch. Pure.
//
// parseICS(text) → { events: [...], todos: [...] }
//   event: { uid, title, start, end, allDay, startTime, endTime, location, notes, category, recur, exdates }
//   todo:  { uid, title, due, time, priority, done, notes, tags, recur }
// generateICS({ events, todos }) → text (CRLF, folded at 75 octets)
//
// Times: UTC values ("…Z") are converted to local time; TZID values are
// converted from their zone (round 5), and repeating TZID events keep the zone
// so every occurrence uses its own offset (round 6, see tzOccurrence).
import { pad, ymd, addDays, minutes, hhmm } from "./dates.js";

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

export function unfold(text) {
  return String(text || "").replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "");
}
export function unescapeText(v) {
  return String(v || "").replace(/\\([\\;,nN])/g, (_, c) => (c === "n" || c === "N" ? "\n" : c));
}
export function escapeText(v) {
  return String(v ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}
// "DTSTART;TZID=Europe/Paris;VALUE=DATE-TIME:20261225T150000" → { name, params, value }
export function parseLine(line) {
  let i = 0, inQ = false;
  for (; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQ = !inQ;
    else if (c === ":" && !inQ) break;
  }
  const head = line.slice(0, i), value = line.slice(i + 1);
  const parts = [];
  let cur = "";
  inQ = false;
  for (const c of head) {
    if (c === '"') { inQ = !inQ; continue; }
    if (c === ";" && !inQ) { parts.push(cur); cur = ""; continue; }
    cur += c;
  }
  parts.push(cur);
  const params = {};
  for (const p of parts.slice(1)) { const k = p.indexOf("="); if (k > 0) params[p.slice(0, k).toUpperCase()] = p.slice(k + 1); }
  return { name: parts[0].toUpperCase(), params, value };
}

// → { date: "YYYY-MM-DD", time: "HH:MM" | null, allDay }
export function parseDateValue(value, params = {}) {
  const v = String(value).trim();
  let m = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
  if (m || params.VALUE === "DATE") {
    m = m || /^(\d{4})(\d{2})(\d{2})/.exec(v);
    return { date: `${m[1]}-${m[2]}-${m[3]}`, time: null, allDay: true };
  }
  m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(v);
  if (!m) return null;
  if (m[7]) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)));
    return { date: ymd(d), time: pad(d.getHours()) + ":" + pad(d.getMinutes()), allDay: false };
  }
  if (params.TZID) {
    const local = zonedToLocal(+m[1], +m[2], +m[3], +m[4], +m[5], params.TZID);
    if (local) return { ...local, allDay: false, tz: params.TZID };
  }
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}`, allDay: false };
}

// TZID → local wall-clock time (round 5). Before, a 09:00 Europe/Paris meeting
// showed at 09:00 in New York. IANA names go through Intl; common Windows /
// Outlook names are mapped; anything unknown stays floating (as before).
const WIN_TZ = {
  "pacific standard time": "America/Los_Angeles", "mountain standard time": "America/Denver", "central standard time": "America/Chicago",
  "eastern standard time": "America/New_York", "atlantic standard time": "America/Halifax", "alaskan standard time": "America/Anchorage",
  "hawaiian standard time": "Pacific/Honolulu", "us mountain standard time": "America/Phoenix", "gmt standard time": "Europe/London",
  "greenwich standard time": "Atlantic/Reykjavik", "w. europe standard time": "Europe/Berlin", "romance standard time": "Europe/Paris",
  "central europe standard time": "Europe/Budapest", "central european standard time": "Europe/Warsaw", "e. europe standard time": "Europe/Chisinau",
  "fle standard time": "Europe/Kiev", "gtb standard time": "Europe/Bucharest", "russian standard time": "Europe/Moscow", "turkey standard time": "Europe/Istanbul",
  "israel standard time": "Asia/Jerusalem", "arabian standard time": "Asia/Dubai", "india standard time": "Asia/Kolkata", "china standard time": "Asia/Shanghai",
  "tokyo standard time": "Asia/Tokyo", "korea standard time": "Asia/Seoul", "singapore standard time": "Asia/Singapore", "aus eastern standard time": "Australia/Sydney",
  "e. australia standard time": "Australia/Brisbane", "cen. australia standard time": "Australia/Adelaide", "w. australia standard time": "Australia/Perth",
  "new zealand standard time": "Pacific/Auckland", "sa pacific standard time": "America/Bogota", "e. south america standard time": "America/Sao_Paulo",
  "argentina standard time": "America/Argentina/Buenos_Aires", "south africa standard time": "Africa/Johannesburg", "utc": "UTC", "coordinated universal time": "UTC",
};
export function ianaZone(tzid) {
  const raw = String(tzid || "").replace(/^"|"$/g, "").trim();
  if (!raw) return null;
  // "/mozilla.org/20050126_1/Europe/Berlin" style prefixes
  const cand = [raw, raw.replace(/^\/?(?:[^/]+\/){0,2}(?=[A-Z][a-z]+\/)/, ""), WIN_TZ[raw.toLowerCase()]].filter(Boolean);
  for (const z of cand) { try { new Intl.DateTimeFormat("en-US", { timeZone: z }); return z; } catch {} }
  return null;
}
const fmtCache = new Map();
function partsIn(ms, zone) {
  let f = fmtCache.get(zone);
  if (!f) { f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }); fmtCache.set(zone, f); }
  const o = {};
  for (const p of f.formatToParts(new Date(ms))) o[p.type] = p.value;
  return Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour % 24, +o.minute, +o.second);
}
// The UTC instant at which the wall clock in `zone` reads y-mo-d h:mi.
export function zonedInstant(y, mo, d, h, mi, zone) {
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  let t = wall - (partsIn(wall, zone) - wall);
  const off2 = partsIn(t, zone) - t;           // re-check across a DST change
  t = wall - off2;
  return t;
}
export function zonedToLocal(y, mo, d, h, mi, tzid) {
  const zone = ianaZone(tzid);
  if (!zone) return null;
  try {
    const x = new Date(zonedInstant(y, mo, d, h, mi, zone));
    return { date: ymd(x), time: pad(x.getHours()) + ":" + pad(x.getMinutes()) };
  } catch { return null; }
}
// One occurrence of a repeating event imported with a TZID (round 6): the local
// date/time for the occurrence the rule puts on local day `d`, using that day's
// offset in the event's zone. → { date, startTime, end, endTime } or null.
export function tzOccurrence(ev, d) {
  if (!ev || !ev.tz || !ev.tzTime || ev.allDay) return null;
  const src = addDays(d, -(ev.tzShift || 0));
  const [y, mo, dd] = src.split("-").map(Number);
  const [hh, mi] = ev.tzTime.split(":").map(Number);
  const loc = zonedToLocal(y, mo, dd, hh, mi, ev.tz);
  if (!loc) return null;
  const total = minutes(loc.time) + (ev.tzDur ?? 60);
  return { date: loc.date, startTime: loc.time, end: addDays(loc.date, Math.floor(total / 1440)), endTime: hhmm(total) };
}
// Round 7: "move only this occurrence" of a repeating event. `rdate` is the
// day the rule produced (what EXDATE must name); with a time zone the
// occurrence can show on another local day and at another local time than the
// first one (a DST week), so the stand-alone copy starts from where that
// occurrence really is, and `toDate` (the day it was dropped on) is measured
// from the day it was shown on. Before, the series kept the occurrence (the
// shown day was excluded instead of the rule's day) or the copy landed a day
// off / at the first occurrence's time.
// → { exdate, single } (single has no id, rule or time-zone fields)
export function detachOccurrence(e, rdate, toDate = null, toTime = null) {
  const span = daysBetweenYmd(e.start, e.end || e.start);
  const z = e.tz && e.recur ? tzOccurrence(e, rdate) : null;
  const occ = z ? { start: z.date, end: z.end, startTime: z.startTime, endTime: z.endTime }
    : { start: rdate, end: addDays(rdate, span), startTime: e.startTime || null, endTime: e.endTime || null };
  const delta = toDate ? daysBetweenYmd(occ.start, toDate) : 0;
  const single = { ...e, uid: null, recur: null, exdates: [], ...occ, start: addDays(occ.start, delta), end: addDays(occ.end, delta) };
  delete single.id; delete single.tz; delete single.tzTime; delete single.tzShift; delete single.tzDur; delete single._src;
  if (toTime && !single.allDay) {
    const dur = occ.startTime && occ.endTime ? minutes(occ.endTime) - minutes(occ.startTime) + daysBetweenYmd(occ.start, occ.end) * 1440 : 60;
    const endM = minutes(toTime) + dur;
    single.startTime = toTime;
    single.end = addDays(single.start, Math.floor(endM / 1440));
    single.endTime = hhmm(endM);
  }
  return { exdate: rdate, single };
}
const utcDay = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const daysBetweenYmd = (a, b) => Math.round((utcDay(b) - utcDay(a)) / 864e5);
// ISO 8601 duration → minutes ("P1D", "PT1H30M", "-PT15M")
export function parseDuration(v) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(v || "").trim());
  if (!m) return null;
  const mins = (+(m[2] || 0)) * 10080 + (+(m[3] || 0)) * 1440 + (+(m[4] || 0)) * 60 + (+(m[5] || 0)) + Math.round((+(m[6] || 0)) / 60);
  return m[1] === "-" ? -mins : mins;
}

export function parseRRule(v) {
  const p = {};
  for (const part of String(v || "").split(";")) { const [k, val] = part.split("="); if (k && val != null) p[k.toUpperCase()] = val; }
  const freq = { DAILY: "daily", WEEKLY: "weekly", MONTHLY: "monthly", YEARLY: "yearly" }[p.FREQ];
  if (!freq) return null;
  const rule = { freq, interval: Math.max(1, parseInt(p.INTERVAL, 10) || 1) };
  if (p.BYDAY) {
    const days = [];
    let nth = null;
    for (const d of p.BYDAY.split(",")) {
      const m = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/.exec(d.trim());
      if (!m) continue;
      days.push(DAYS.indexOf(m[2]));
      if (m[1]) nth = parseInt(m[1], 10);
    }
    if (days.length) rule.byday = days.sort();
    if (nth && freq === "monthly") { rule.nth = nth; rule.byday = [rule.byday[0]]; }
    if (freq === "monthly" && !nth && p.BYSETPOS && days.length === 1) { rule.nth = parseInt(p.BYSETPOS, 10); }
  }
  if (p.BYMONTHDAY && freq === "monthly") rule.bymonthday = parseInt(p.BYMONTHDAY, 10);
  if (p.COUNT) rule.count = parseInt(p.COUNT, 10);
  if (p.UNTIL) { const d = parseDateValue(p.UNTIL); if (d) rule.until = d.date; }
  return rule;
}
export function formatRRule(rule) {
  if (!rule || !rule.freq) return "";
  const parts = ["FREQ=" + rule.freq.toUpperCase()];
  if (rule.interval > 1) parts.push("INTERVAL=" + rule.interval);
  if (rule.byday && rule.byday.length) {
    if (rule.freq === "monthly" && rule.nth) parts.push("BYDAY=" + rule.nth + DAYS[rule.byday[0]]);
    else parts.push("BYDAY=" + rule.byday.map((d) => DAYS[d]).join(","));
  }
  if (rule.bymonthday) parts.push("BYMONTHDAY=" + rule.bymonthday);
  if (rule.count) parts.push("COUNT=" + rule.count);
  if (rule.until) parts.push("UNTIL=" + rule.until.replace(/-/g, ""));
  return parts.join(";");
}

export function parseICS(text) {
  const lines = unfold(text).split("\n");
  const events = [], todos = [];
  const stack = [];
  let cur = null;
  for (const raw of lines) {
    if (!raw.trim()) continue;
    const { name, params, value } = parseLine(raw);
    if (name === "BEGIN") {
      stack.push(value.toUpperCase());
      if (value.toUpperCase() === "VEVENT" || value.toUpperCase() === "VTODO") cur = { kind: value.toUpperCase(), props: [] };
      continue;
    }
    if (name === "END") {
      const what = stack.pop();
      if (cur && what === cur.kind) {
        if (cur.kind === "VEVENT") { const e = toEvent(cur.props); if (e) events.push(e); }
        else { const t = toTodo(cur.props); if (t) todos.push(t); }
        cur = null;
      }
      continue;
    }
    // Only take properties of the component itself (not of a nested VALARM).
    if (cur && stack[stack.length - 1] === cur.kind) cur.props.push({ name, params, value });
  }
  return { events, todos };
}
const prop = (props, n) => props.find((p) => p.name === n);
const text = (props, n) => { const p = prop(props, n); return p ? unescapeText(p.value) : ""; };

function toEvent(props) {
  const ds = prop(props, "DTSTART");
  if (!ds) return null;
  const s = parseDateValue(ds.value, ds.params);
  if (!s) return null;
  const ev = { uid: text(props, "UID") || null, title: text(props, "SUMMARY") || "(No title)", start: s.date, end: s.date, allDay: s.allDay,
    startTime: s.time, endTime: null, location: text(props, "LOCATION"), notes: text(props, "DESCRIPTION"),
    category: (text(props, "CATEGORIES").split(",")[0] || "").trim(), recur: null, exdates: [] };
  const de = prop(props, "DTEND"), du = prop(props, "DURATION");
  if (de) {
    const e = parseDateValue(de.value, de.params);
    if (e) {
      if (s.allDay) ev.end = e.date > s.date ? addDays(e.date, -1) : s.date; // DTEND is exclusive for dates
      else { ev.end = e.date; ev.endTime = e.time; }
    }
  } else if (du) {
    const mins = parseDuration(du.value) || 0;
    if (s.allDay) ev.end = addDays(s.date, Math.max(0, Math.ceil(mins / 1440) - 1));
    else {
      const total = minutes(s.time) + mins;
      ev.end = addDays(s.date, Math.floor(total / 1440));
      ev.endTime = hhmm(total);
    }
  } else if (!s.allDay) {
    const total = minutes(s.time) + 60;
    ev.end = addDays(s.date, Math.floor(total / 1440));
    ev.endTime = hhmm(total);
  }
  const rr = prop(props, "RRULE");
  if (rr) ev.recur = parseRRule(rr.value);
  // A zone conversion that moved the start to another day moves the weekday rules with it.
  if (ev.recur && s.tz) {
    const m0 = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/.exec(ds.value.trim());
    const shift = m0 ? Math.round((Date.UTC(...s.date.split("-").map((v, i) => +v - (i === 1 ? 1 : 0))) - Date.UTC(+m0[1], +m0[2] - 1, +m0[3])) / 864e5) : 0;
    // Round 6: remember the zone and its wall-clock time, so each occurrence gets
    // its own offset (a 09:00 New York meeting moves in your calendar when only
    // one of the two places changes its clocks), not the first occurrence's offset.
    const zone = ianaZone(ds.params.TZID);
    if (zone && m0 && m0[4] && !s.allDay) {
      ev.tz = zone; ev.tzTime = m0[4] + ":" + m0[5]; ev.tzShift = shift;
      ev.tzDur = ev.endTime ? Math.max(0, daysBetweenYmd(ev.start, ev.end) * 1440 + minutes(ev.endTime) - minutes(ev.startTime)) : 60;
    }
    if (shift) {
      if (ev.recur.byday) ev.recur.byday = ev.recur.byday.map((d) => (((d + shift) % 7) + 7) % 7).sort();
      if (ev.recur.bymonthday) ev.recur.bymonthday = Math.min(31, Math.max(1, ev.recur.bymonthday + shift));
    }
  }
  for (const p of props.filter((x) => x.name === "EXDATE")) {
    for (const v of p.value.split(",")) { const d = parseDateValue(v, p.params); if (d) ev.exdates.push(d.date); }
  }
  const color = prop(props, "COLOR");
  if (color) ev.color = color.value;
  return ev;
}
function toTodo(props) {
  const title = text(props, "SUMMARY");
  if (!title) return null;
  const t = { uid: text(props, "UID") || null, title, due: null, time: null, priority: 0, done: false, notes: text(props, "DESCRIPTION"),
    tags: text(props, "CATEGORIES").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean), recur: null };
  const due = prop(props, "DUE") || prop(props, "DTSTART");
  if (due) { const d = parseDateValue(due.value, due.params); if (d) { t.due = d.date; t.time = d.time; } }
  const pr = parseInt(text(props, "PRIORITY"), 10);
  if (pr >= 1 && pr <= 4) t.priority = 3; else if (pr === 5) t.priority = 2; else if (pr >= 6 && pr <= 9) t.priority = 1;
  const st = text(props, "STATUS").toUpperCase();
  t.done = st === "COMPLETED" || !!prop(props, "COMPLETED");
  const rr = prop(props, "RRULE");
  if (rr) t.recur = parseRRule(rr.value);
  return t;
}

// ------------------------------------------------------------------ output
const enc = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;
const octets = (s) => (enc ? enc.encode(s).length : unescape(encodeURIComponent(s)).length);
// Fold a content line at 75 octets without splitting a UTF-8 character.
export function foldLine(line) {
  if (octets(line) <= 75) return line;
  const out = [];
  let cur = "", n = 0, limit = 75;
  for (const ch of line) {
    const b = octets(ch);
    if (n + b > limit) { out.push(cur); cur = ""; n = 0; limit = 74; }
    cur += ch; n += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}
const dateVal = (d) => d.replace(/-/g, "");
const dateTimeVal = (d, t) => dateVal(d) + "T" + t.replace(":", "") + "00";
const stamp = (ms = Date.now()) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function generateICS({ events = [], todos = [] } = {}, { name = "FreeNotes", now = Date.now() } = {}) {
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FreeCore//FreeNotes//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:" + escapeText(name)];
  for (const e of events) {
    L.push("BEGIN:VEVENT");
    L.push("UID:" + (e.uid || e.id + "@freenotes"));
    L.push("DTSTAMP:" + stamp(now));
    if (e.allDay || !e.startTime) {
      L.push("DTSTART;VALUE=DATE:" + dateVal(e.start));
      L.push("DTEND;VALUE=DATE:" + dateVal(addDays(e.end && e.end >= e.start ? e.end : e.start, 1)));
    } else {
      L.push("DTSTART:" + dateTimeVal(e.start, e.startTime));
      const endT = e.endTime || hhmm(minutes(e.startTime) + 60);
      let endD = e.end && e.end >= e.start ? e.end : e.start;
      if (!e.endTime && minutes(e.startTime) + 60 >= 1440) endD = addDays(e.start, 1);
      L.push("DTEND:" + dateTimeVal(endD, endT));
    }
    L.push("SUMMARY:" + escapeText(e.title || ""));
    if (e.notes) L.push("DESCRIPTION:" + escapeText(e.notes));
    if (e.location) L.push("LOCATION:" + escapeText(e.location));
    if (e.category) L.push("CATEGORIES:" + escapeText(e.category));
    if (e.recur) L.push("RRULE:" + formatRRule(e.recur));
    if (e.exdates && e.exdates.length) {
      if (e.allDay || !e.startTime) L.push("EXDATE;VALUE=DATE:" + e.exdates.map(dateVal).join(","));
      else L.push("EXDATE:" + e.exdates.map((d) => dateTimeVal(d, e.startTime)).join(","));
    }
    if (e.remind != null && e.remind !== "") {
      L.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + escapeText(e.title || "Reminder"), "TRIGGER:-PT" + Number(e.remind) + "M", "END:VALARM");
    }
    L.push("END:VEVENT");
  }
  for (const t of todos) {
    L.push("BEGIN:VTODO");
    L.push("UID:" + (t.uid || t.id + "@freenotes"));
    L.push("DTSTAMP:" + stamp(now));
    L.push("SUMMARY:" + escapeText(t.title || ""));
    if (t.due) L.push(t.time ? "DUE:" + dateTimeVal(t.due, t.time) : "DUE;VALUE=DATE:" + dateVal(t.due));
    if (t.priority) L.push("PRIORITY:" + ({ 3: 1, 2: 5, 1: 9 })[t.priority]);
    if (t.notes) L.push("DESCRIPTION:" + escapeText(t.notes));
    if (t.tags && t.tags.length) L.push("CATEGORIES:" + t.tags.map(escapeText).join(","));
    if (t.recur) L.push("RRULE:" + formatRRule(t.recur));
    L.push("STATUS:" + (t.done ? "COMPLETED" : "NEEDS-ACTION"));
    if (t.done && t.completedAt) L.push("COMPLETED:" + stamp(t.completedAt));
    L.push("END:VTODO");
  }
  L.push("END:VCALENDAR");
  return L.map(foldLine).join("\r\n") + "\r\n";
}

