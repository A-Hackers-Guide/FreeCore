// FreeMessenger cards for FreeNotes (core/messenger.js, README "Messenger
// integration"). Pure: no DOM, no storage, so tests/share-cards.test.mjs runs it.
//
//   eventCard   an invite: { kind: "event", title, subtitle: when · where,
//               route: "#/calendar?add=<base64url>", data: { start, end, allDay, where, tz } }
//               start / end are local date-times ("2026-12-05T14:00", or
//               "2026-12-05" all day) in the sender's zone `tz`. The route
//               carries the same fields plus the title (an .ics-like subset).
//   readInvite  the #/calendar?add= value → checked fields, or null. Every field
//               goes through notesafe.js (real calendar days, HH:MM times, text
//               only, capped), so a crafted link can only ever describe an event.
//   inviteToEvent  checked fields → the record FreeNotes saves (times moved
//               into this device's zone), only after the user says "Add".
//   noteCard    notes stay on this device: a card with the title and first
//               line of text only, opening FreeNotes' own notes list.
import { makeCard, cleanText, CARD_LIMITS } from "../core/messenger.js";
import { ymd, hm, str } from "./notesafe.js";
import { zonedToLocal } from "./ics.js";

const MAX_SPAN_DAYS = 3660; // as notesafe.js normalizeEvent
const TZ_RE = /^[A-Za-z][A-Za-z0-9_+\-/]{0,63}$/;
const INVITE_MAX = 1200; // characters of base64url accepted from a link
const LIMIT = { title: CARD_LIMITS.title, where: 200 }; // the title as the card shows it
const ROUTE_HEAD = "#/calendar?add=";
const line = (v, max) => cleanText(str(v, max * 8), max);
const dayNum = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;

// "YYYY-MM-DD" or "YYYY-MM-DDTHH:MM" → { date, time } (time null for a day), or null.
export function splitWhen(v) {
  if (typeof v !== "string" || v.length > 16) return null;
  const [d, t, extra] = v.split("T");
  if (extra !== undefined || !ymd(d)) return null;
  if (t === undefined) return { date: d, time: null };
  return hm(t) ? { date: d, time: t } : null;
}
const when = (date, time, allDay) => (allDay || !time ? date : date + "T" + time);
const validTz = (z) => {
  if (typeof z !== "string" || !TZ_RE.test(z)) return null;
  try { new Intl.DateTimeFormat("en-US", { timeZone: z }); return z; } catch { return null; }
};
export const deviceTz = () => { try { return validTz(Intl.DateTimeFormat().resolvedOptions().timeZone) || "UTC"; } catch { return "UTC"; } };

// Anything → clean invite fields { title, start, end, allDay, where, tz } or null.
export function cleanInvite(o) {
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  const own = (k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
  const s = splitWhen(own("start"));
  if (!s) return null;
  const allDay = own("allDay") === true || !s.time;
  let e = splitWhen(own("end")) || { date: s.date, time: s.time };
  if (e.date < s.date || dayNum(e.date) - dayNum(s.date) > MAX_SPAN_DAYS) e = { date: s.date, time: s.time };
  if (!allDay && (!e.time || (e.date === s.date && e.time <= s.time))) e = { date: s.date, time: s.time };
  return {
    title: line(own("title"), LIMIT.title) || "(No title)",
    start: when(s.date, s.time, allDay), end: when(e.date, e.time, allDay), allDay,
    where: line(own("where"), LIMIT.where),
    tz: validTz(own("tz")) || "UTC",
  };
}

// base64url(UTF-8 JSON) both ways.
const b64url = (s) => {
  let bin = "";
  for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
export function readInvite(code) {
  if (typeof code !== "string" || !code || code.length > INVITE_MAX || !/^[A-Za-z0-9_-]+$/.test(code)) return null;
  try {
    const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
    const json = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    return cleanInvite(JSON.parse(json));
  } catch { return null; }
}
// The route for an invite; a long title or place is shortened until it fits.
export function inviteRoute(inv) {
  const c = cleanInvite(inv);
  if (!c) return null;
  let { title, where } = c;
  for (let i = 0; i < 40; i++) {
    const r = ROUTE_HEAD + b64url(JSON.stringify({ title, start: c.start, end: c.end, allDay: c.allDay, where, tz: c.tz }));
    if (r.length <= CARD_LIMITS.route) return r;
    const cut = (s) => { const a = Array.from(s); return a.slice(0, Math.max(0, a.length - Math.max(4, Math.ceil(a.length / 5)))).join("").trimEnd(); };
    if (where) where = cut(where); else title = cut(title) || "(No title)";
  }
  return null;
}

// "Fri, Dec 5 · 14:00–15:00 · Café" (dates in the sender's words; the receiver sees its own on the confirm screen).
export function whenText(inv, locale) {
  const s = splitWhen(inv.start), e = splitWhen(inv.end);
  const day = (d) => { try { return new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)).toLocaleDateString(locale, { weekday: "short", month: "short", day: "numeric" }); } catch { return d; } };
  let t = day(s.date);
  if (e.date !== s.date) t += " – " + day(e.date);
  if (!inv.allDay && s.time) t += " · " + s.time + (e.time && (e.time !== s.time || e.date !== s.date) ? "–" + e.time : "");
  else t += " · all day";
  return t;
}

// An event record (FreeNotes' own shape) → an invite card, or null.
// `occurrence` (a repeating event's day) moves the copy to that day.
export function eventCard(e, { occurrence, tz = deviceTz(), locale } = {}) {
  if (!e || typeof e !== "object") return null;
  const start = ymd(occurrence) || ymd(e.start);
  if (!start) return null;
  const span = ymd(e.end) && ymd(e.start) && e.end >= e.start ? Math.min(MAX_SPAN_DAYS, dayNum(e.end) - dayNum(e.start)) : 0;
  const endDay = new Date((dayNum(start) + span) * 864e5).toISOString().slice(0, 10);
  const allDay = !!e.allDay || !hm(e.startTime);
  const inv = cleanInvite({ title: e.title, start: when(start, hm(e.startTime), allDay), end: when(endDay, hm(e.endTime) || hm(e.startTime), allDay), allDay, where: e.location, tz });
  const route = inv && inviteRoute(inv);
  if (!route) return null;
  const sent = readInvite(route.slice(ROUTE_HEAD.length)); // what actually travels (maybe shortened)
  try {
    return makeCard({ app: "notes", kind: "event", title: sent.title, subtitle: [whenText(sent, locale), sent.where].filter(Boolean).join(" · "), route,
      data: { start: sent.start, end: sent.end, allDay: sent.allDay, where: sent.where, tz: sent.tz } });
  } catch { return null; }
}

// Checked invite fields → a new event's fields for this device (newEvent(...)).
// Timed events are moved from the sender's zone into this device's zone.
export function inviteToEvent(inv, { tz = deviceTz() } = {}) {
  const c = cleanInvite(inv);
  if (!c) return null;
  const s = splitWhen(c.start), e = splitWhen(c.end);
  const out = { title: c.title, start: s.date, end: e.date, allDay: c.allDay, startTime: null, endTime: null, location: c.where, notes: "" };
  if (c.allDay) return out;
  let ls = { date: s.date, time: s.time }, le = { date: e.date, time: e.time };
  if (c.tz !== tz) {
    const conv = (x) => zonedToLocal(+x.date.slice(0, 4), +x.date.slice(5, 7), +x.date.slice(8, 10), +x.time.slice(0, 2), +x.time.slice(3, 5), c.tz);
    const a = conv(s), b = conv(e);
    if (a && b) { ls = a; le = b; out.notes = `Invite times were ${s.time}–${e.time} (${c.tz}).`; }
  }
  return { ...out, start: ls.date, end: le.date < ls.date ? ls.date : le.date, startTime: ls.time, endTime: le.time };
}

// A note: title and the first line of text only (the note stays on this device).
export function noteCard(note) {
  if (!note || typeof note !== "object" || note.locked) return null;
  const body = str(note.body, 20000);
  const lines = body.split(/\r?\n/).map((l) => l.replace(/^\s*(#{1,6}\s+|[-*+]\s+(\[[ xX]\]\s+)?|>\s*|\d+[.)]\s+)/, "").replace(/[*_`~]+/g, "").trim()).filter(Boolean);
  const title = line(note.title, CARD_LIMITS.title) || line(lines[0], CARD_LIMITS.title) || "Note";
  const first = lines.find((l) => cleanText(l, CARD_LIMITS.subtitle) && cleanText(l, CARD_LIMITS.title) !== title) || "";
  try { return makeCard({ app: "notes", kind: "note", title, subtitle: line(first, CARD_LIMITS.subtitle), route: "#/notes" }); } catch { return null; }
}

/* ------------------------------------------- cross-app (core/intents.js) */

// An event (FreeNotes' own shape, or the editor's current form) → a card for
// core's actionsFor(): "Directions" (FreeMaps) and "Weather that day"
// (FreeWeather). Only the title, day, time and place; never the notes.
export function eventActionCard(e) {
  if (!e || typeof e !== "object") return null;
  const day = ymd(e.start);
  if (!day) return null;
  const t = !e.allDay && hm(e.startTime) ? "T" + e.startTime : "";
  const where = line(e.location, LIMIT.where);
  try {
    return makeCard({ app: "notes", kind: "event", title: line(e.title, LIMIT.title) || "Event", route: "#/calendar/agenda?d=" + day,
      data: { start: day + t, allDay: !t, ...(where ? { where } : {}) } });
  } catch { return null; }
}

// The hub's Today strip (core/intents.js publishSummary): the next event that
// hasn't ended, as "title" + "Today · 15:00" and a link to that day. `list` is
// calendar.js instances() output ([{ ev, date, end }], sorted). Text only.
export function nextEventSummary(list, { now = new Date(), locale } = {}) {
  const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const today = dayKey(now), tomorrow = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const nowHm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const at = (d, t) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), t ? +t.slice(0, 2) : 0, t ? +t.slice(3, 5) : 0).getTime();
  for (const x of Array.isArray(list) ? list : []) {
    const e = x && x.ev, date = x && ymd(x.date);
    if (!e || !date || e.trashed) continue;
    const end = ymd(x.end) || date;
    const timed = !e.allDay && hm(e.startTime);
    if (end < today) continue;
    if (timed && date === today && end === today && (hm(e.endTime) || e.startTime) <= nowHm) continue;
    const title = line(e.title, 80) || "Event";
    let day;
    if (date <= today) day = "Today";
    else if (date === tomorrow) day = "Tomorrow";
    else { try { day = new Date(at(date)).toLocaleDateString(locale, { weekday: "short", month: "short", day: "numeric" }); } catch { day = date; } }
    const sub = [day, timed ? e.startTime : "All day"].join(" · ");
    const until = timed && end === date ? at(date, hm(e.endTime) || e.startTime) + (hm(e.endTime) ? 0 : 3600e3) : at(end) + 864e5;
    return [{ title, sub, route: "#/calendar/agenda?d=" + date, until }];
  }
  return [];
}
