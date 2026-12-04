// iCalendar (RFC 5545) import/export, written from scratch. Pure.
//
// parseICS(text) → { events: [...], todos: [...] }
//   event: { uid, title, start, end, allDay, startTime, endTime, location, notes, category, recur, exdates }
//   todo:  { uid, title, due, time, priority, done, notes, tags, recur }
// generateICS({ events, todos }) → text (CRLF, folded at 75 octets)
//
// Times: UTC values ("…Z") are converted to local time; TZID values are kept as
// the wall-clock time they state (floating), which is right whenever the
// calendar's zone is your own.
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
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}`, allDay: false };
}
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

