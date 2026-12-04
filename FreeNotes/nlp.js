// Natural-language quick add for tasks (and events). Pure.
//   parseQuickAdd("call mom tomorrow 5pm !high #family", now)
//   → { title: "call mom", due: "2026-12-04", time: "17:00", priority: 3, tags: ["family"], list: null, recur: null }
//
// Understands: today, tonight, tomorrow (tmr/tmrw), weekday names (mon / monday,
// "next friday"), "this weekend", "next week" / "next month", "in 3 days / 2 weeks /
// 1 month / 2 hours / 30 min", month dates ("dec 25", "25 december 2027", "25th of dec"),
// numeric dates ("12/25", "12/25/2027", "2026-12-25"; dmy option for 25/12), "the 5th";
// times ("5pm", "5:30 pm", "17:00", "at 5", noon, midnight, morning, afternoon, evening);
// priorities (!high !med !low, !1 !2 !3, !!!, p1 p2 p3); #tags; @list;
// repeats ("every day", "daily", "every weekday", "every mon and thu", "every 2 weeks",
// "every other month", "weekly", "monthly", "yearly"); reminders ("remind 15m", "remind 1h").
// Round 6: "remind me to …" / "remind me tomorrow to …", "remind me 30 minutes / an hour /
// the day before", "half past 5", "quarter to 6", "in half an hour", "at 7 in the evening",
// "end of the week / month / day", eow / eom, "every first monday", "every last friday".
import { ymd, addDays, addMonths, MONTHS, daysInMonth, pad, nowHHMM } from "./dates.js";

const DAY_RE = /^(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(day|nesday|sday|rsday|urday)?$/;
const dayIndex = (w) => {
  const m = DAY_RE.exec(w);
  if (!m) return -1;
  return ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(m[1].slice(0, 3));
};
const monthIndex = (w) => {
  if (!w || w.length < 3) return -1;
  const i = MONTHS.findIndex((m) => m.startsWith(w.replace(/\.$/, "")) && (w.length >= 3));
  return i;
};
const ordinal = (w) => { const m = /^(\d{1,2})(st|nd|rd|th)?,?$/.exec(w); return m ? +m[1] : null; };
const NUMWORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const num = (w) => (/^\d+$/.test(w) ? +w : NUMWORDS[w] ?? null);
const unitOf = (w) => {
  if (/^(d|day|days)$/.test(w)) return "day";
  if (/^(w|wk|wks|week|weeks)$/.test(w)) return "week";
  if (/^(mo|month|months)$/.test(w)) return "month";
  if (/^(y|yr|yrs|year|years)$/.test(w)) return "year";
  if (/^(h|hr|hrs|hour|hours)$/.test(w)) return "hour";
  if (/^(m|min|mins|minute|minutes)$/.test(w)) return "minute";
  return null;
};

const NAMED = { noon: "12:00", midday: "12:00", midnight: "23:59", morning: "09:00", afternoon: "15:00", evening: "18:00", night: "20:00", eod: "17:00" };
// "5pm" "5:30pm" "17:00" "5" (with ampm hint) → "HH:MM" or null
function parseTime(w, next, allowBare) {
  let m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p|a\.m\.|p\.m\.)$/.exec(w);
  let used = 1;
  if (!m && next && /^(am|pm|a\.m\.|p\.m\.)$/.test(next)) { m = /^(\d{1,2})(?::(\d{2}))?()$/.exec(w); if (m) { m[3] = next; used = 2; } }
  if (m) {
    let h = +m[1];
    const min = +(m[2] || 0);
    if (h > 12 || min > 59) return null;
    const pm = m[3][0] === "p";
    if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12;
    return { time: pad(h) + ":" + pad(min), used };
  }
  m = /^(\d{1,2}):(\d{2})$/.exec(w);
  if (m && +m[1] < 24 && +m[2] < 60) return { time: pad(+m[1]) + ":" + m[2], used: 1 };
  if (allowBare) {
    m = /^(\d{1,2})$/.exec(w);
    if (m && +m[1] >= 1 && +m[1] <= 12) { let h = +m[1]; if (h < 7) h += 12; return { time: pad(h) + ":00", used: 1 }; }
  }
  const named = NAMED[w];
  if (named && (allowBare || w === "noon" || w === "midnight" || w === "midday" || w === "eod")) return { time: named, used: 1 };
  return null;
}

// The nth (1-4, or -1 = last) weekday `wd` of month `mo` (0-11) → YYYY-MM-DD or null.
export function nthDow(y, mo, wd, nth) {
  const len = daysInMonth(y, mo);
  if (nth > 0) {
    const first = new Date(y, mo, 1).getDay();
    const day = 1 + ((wd - first + 7) % 7) + (nth - 1) * 7;
    return day <= len ? ymd(new Date(y, mo, day)) : null;
  }
  const ld = new Date(y, mo, len).getDay();
  return ymd(new Date(y, mo, len - ((ld - wd + 7) % 7)));
}

export function parseQuickAdd(input, now = new Date(), { dmy = false, weekStart = 1 } = {}) {
  const out = { title: "", due: null, time: null, priority: 0, tags: [], list: null, recur: null, remind: null };
  const today = ymd(now);
  const raw = String(input || "").trim().split(/\s+/).filter(Boolean);
  const words = raw.map((w) => w.toLowerCase().replace(/[,;]$/, ""));
  const keep = [];
  const setDate = (d) => { if (!out.due) out.due = d; };
  const nextDow = (wd, strictlyAfter) => {
    const cur = now.getDay();
    let diff = (wd - cur + 7) % 7;
    if (diff === 0 && strictlyAfter) diff = 7;
    return addDays(today, diff);
  };
  // date from "month day [year]" pieces
  const monthDay = (mi, day, year) => {
    if (!(day >= 1 && day <= 31)) return null;
    let y = year || now.getFullYear();
    if (day > daysInMonth(y, mi)) return null;
    let d = ymd(new Date(y, mi, day));
    if (!year && d < today) d = ymd(new Date(y + 1, mi, Math.min(day, daysInMonth(y + 1, mi))));
    return d;
  };
  const yearAt = (w) => (/^\d{4}$/.test(w || "") && +w > 1900 && +w < 2200 ? +w : null);

  for (let i = 0; i < words.length; i++) {
    const w = words[i], r = raw[i], n1 = words[i + 1], n2 = words[i + 2], n3 = words[i + 3];
    let m;
    // ---- tags, list, priority
    if ((m = /^#([\p{L}\p{N}_][\p{L}\p{N}_\-/]*)$/u.exec(r))) { out.tags.push(m[1].toLowerCase()); continue; }
    if ((m = /^@([\p{L}\p{N}_][\p{L}\p{N}_\-/]*)$/u.exec(r))) { out.list = m[1]; continue; }
    if ((m = /^!(high|hi|h|medium|med|m|low|lo|l|[0-3])$/.exec(w))) {
      const v = m[1];
      out.priority = /^(high|hi|h|3)$/.test(v) ? 3 : /^(medium|med|m|2)$/.test(v) ? 2 : /^(low|lo|l|1)$/.test(v) ? 1 : 0;
      continue;
    }
    if (/^!{1,3}$/.test(w)) { out.priority = w.length; continue; }
    if ((m = /^p([1-4])$/.exec(w))) { out.priority = Math.max(0, 4 - +m[1]); continue; }
    // ---- time estimate: "~30m", "~1h", "~1.5h", "~2" (hours up to 8)
    if ((m = /^~(\d+(?:\.\d+)?)\s*(m|min|mins|h|hr|hrs)?$/.exec(w))) {
      const v = +m[1];
      const mins = Math.round(v * (m[2] ? (m[2][0] === "h" ? 60 : 1) : v <= 8 ? 60 : 1));
      if (mins > 0 && mins <= 24 * 60) { out.est = mins; continue; }
    }
    // ---- reminder: "remind 15m", "remind me 1h before"
    if (w === "remind" || w === "reminder") {
      let j = i + 1;
      if (words[j] === "me") j++;
      const rm = /^(\d+)\s*(m|min|mins|h|hr|hrs|d)$/.exec(words[j] || "");
      if (rm) {
        out.remind = +rm[1] * (rm[2][0] === "h" ? 60 : rm[2] === "d" ? 1440 : 1);
        j++;
        if (words[j] === "before") j++;
        i = j - 1;
        continue;
      }
      if (words[j] === "at" || words[j] === "on") { out.remind = 0; i = j - 1; continue; }
      // Round 6: "remind me 30 minutes before", "remind me an hour before", "remind me the day before"
      const k = num(words[j] || ""), u = unitOf(words[j + 1] || "");
      if (k && (u === "minute" || u === "hour" || u === "day")) {
        out.remind = k * (u === "hour" ? 60 : u === "day" ? 1440 : 1);
        j += 2;
        if (words[j] === "before" || words[j] === "early" || words[j] === "earlier") j++;
        i = j - 1;
        continue;
      }
      if (words[j] === "the" && words[j + 1] === "day" && words[j + 2] === "before") { out.remind = 1440; i = j + 2; continue; }
      if (words[j] === "the" && words[j + 1] === "night" && words[j + 2] === "before") { out.remind = 720; i = j + 2; continue; }
      // "remind me to call mom at 5", "remind me tomorrow to …": a reminder at the time itself
      if (words[i + 1] === "me") {
        out.remind = out.remind ?? 0;
        i = words[j] === "to" ? j : j - 1;
        continue;
      }
    }
    // Round 6: "half past 5", "quarter past 3", "quarter to 6"
    if ((w === "half" || w === "quarter") && (n1 === "past" || n1 === "to") && n2 && /^\d{1,2}$/.test(n2) && +n2 >= 1 && +n2 <= 12) {
      let hr = +n2, mi = w === "half" ? 30 : 15;
      if (n1 === "to") { if (w === "half") { keep.push(raw[i]); continue; } hr = hr - 1 || 12; mi = 45; }
      let ampm = null;
      if (/^(am|pm|a\.m\.|p\.m\.)$/.test(n3 || "")) ampm = n3[0];
      if (ampm === "p" && hr < 12) hr += 12; else if (ampm === "a" && hr === 12) hr = 0; else if (!ampm && hr < 7) hr += 12;
      out.time = pad(hr) + ":" + pad(mi);
      i += ampm ? 3 : 2;
      continue;
    }
    // Round 6: "end of the week" (Friday), "end of the month", "eow", "eom"
    if (w === "end" && n1 === "of") {
      const j = n2 === "the" || n2 === "this" ? i + 3 : i + 2;
      const what = words[j];
      if (what === "week") { setDate(nextDow(5, false)); i = j; continue; }
      if (what === "month") { setDate(ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0))); i = j; continue; }
      if (what === "day") { setDate(today); if (!out.time) out.time = "17:00"; i = j; continue; }
      if (what === "year") { setDate(`${now.getFullYear()}-12-31`); i = j; continue; }
    }
    if (w === "eow") { setDate(nextDow(5, false)); continue; }
    if (w === "eom") { setDate(ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0))); continue; }
    // Round 6: "in half an hour"
    if (w === "in" && n1 === "half" && (n2 === "an" || n2 === "a") && unitOf(n3 || "") === "hour") {
      const t = new Date(now.getTime() + 30 * 60000);
      setDate(ymd(t)); out.time = pad(t.getHours()) + ":" + pad(t.getMinutes());
      i += 3; continue;
    }
    // Round 6: "at 7 in the evening", "8 in the morning": pick am / pm for the time just read
    if (out.time && w === "in" && n1 === "the" && (n2 === "morning" || n2 === "afternoon" || n2 === "evening" || n2 === "night")) {
      let [hh, mm] = out.time.split(":").map(Number);
      if (n2 === "morning" && hh >= 12 && hh < 19) hh -= 12;
      if (n2 !== "morning" && hh < 12) hh += 12;
      out.time = pad(hh) + ":" + pad(mm);
      i += 2; continue;
    }
    if (out.time && w === "at" && n1 === "night") {
      let [hh, mm] = out.time.split(":").map(Number);
      if (hh < 12 && hh >= 6) hh += 12;
      out.time = pad(hh) + ":" + pad(mm);
      i += 1; continue;
    }
    // ---- repeats
    if (w === "daily") { out.recur = { freq: "daily", interval: 1 }; continue; }
    if (w === "weekly") { out.recur = { freq: "weekly", interval: 1 }; continue; }
    if (w === "monthly") { out.recur = { freq: "monthly", interval: 1 }; continue; }
    if (w === "yearly" || w === "annually") { out.recur = { freq: "yearly", interval: 1 }; continue; }
    if (w === "weekdays" && (i === 0 || words[i - 1] !== "every")) { out.recur = { freq: "weekly", interval: 1, byday: [1, 2, 3, 4, 5] }; continue; }
    if ((w === "every" || w === "each") && n1) {
      let j = i + 1, interval = 1;
      if (words[j] === "other") { interval = 2; j++; }
      else if (num(words[j]) && unitOf(words[j + 1] || "")) { interval = num(words[j]); j++; }
      const u = words[j];
      const unit = unitOf(u || "");
      if (unit && unit !== "hour" && unit !== "minute") {
        out.recur = { freq: { day: "daily", week: "weekly", month: "monthly", year: "yearly" }[unit], interval };
        i = j;
        continue;
      }
      if (u === "weekday" || u === "weekdays") { out.recur = { freq: "weekly", interval: 1, byday: [1, 2, 3, 4, 5] }; i = j; continue; }
      if (u === "weekend" || u === "weekends") { out.recur = { freq: "weekly", interval: 1, byday: [0, 6] }; i = j; continue; }
      // Round 6: "every first monday", "every last friday", "every 2nd tuesday" (of the month)
      const NTH = { first: 1, "1st": 1, second: 2, "2nd": 2, third: 3, "3rd": 3, fourth: 4, "4th": 4, last: -1 };
      if (NTH[u] && dayIndex(words[j + 1] || "") >= 0) {
        out.recur = { freq: "monthly", interval: 1, nth: NTH[u], byday: [dayIndex(words[j + 1])] };
        j += 2;
        if (words[j] === "of" && words[j + 1] === "the" && words[j + 2] === "month") j += 3;
        else if (words[j] === "of" && words[j + 1] === "every" && words[j + 2] === "month") j += 3;
        i = j - 1;
        continue;
      }
      if (u === "morning" || u === "evening" || u === "night" || u === "afternoon") {
        out.recur = { freq: "daily", interval: 1 };
        out.time = out.time || NAMED[u];
        i = j; continue;
      }
      if (dayIndex(u || "") >= 0) {
        const days = [];
        while (j < words.length) {
          const d = dayIndex(words[j]);
          if (d >= 0) { days.push(d); j++; continue; }
          if ((words[j] === "and" || words[j] === "&" || words[j] === ",") && dayIndex(words[j + 1] || "") >= 0) { j++; continue; }
          break;
        }
        out.recur = { freq: "weekly", interval, byday: [...new Set(days)].sort() };
        i = j - 1;
        continue;
      }
      const od = ordinal(u || "");
      if (od && /(st|nd|rd|th)$/.test(u)) { out.recur = { freq: "monthly", interval: 1, bymonthday: od }; i = j; continue; }
      if (monthIndex(u || "") >= 0 && ordinal(words[j + 1] || "")) {
        out.recur = { freq: "yearly", interval: 1 };
        setDate(monthDay(monthIndex(u), ordinal(words[j + 1])));
        i = j + 1; continue;
      }
    }
    // ---- "on" / "by" / "due" before a date: drop the filler word if a date follows
    if ((w === "on" || w === "by" || w === "due") && n1 && (dayIndex(n1) >= 0 || monthIndex(n1) >= 0 || /^\d/.test(n1) || ["today", "tomorrow", "tmr", "tmrw", "the", "next", "this"].includes(n1))) {
      // Peek: only drop it if the next words really parse as a date.
      const probe = parseQuickAdd(raw.slice(i + 1, i + 5).join(" "), now, { dmy, weekStart });
      if (probe.due && !out.due) continue;
    }
    // ---- relative days
    if (w === "today" || w === "tod") { setDate(today); continue; }
    if (w === "tonight") { setDate(today); if (!out.time) out.time = "20:00"; continue; }
    if (/^(tomorrow|tmr|tmrw|tomorow|tommorow)$/.test(w)) { setDate(addDays(today, 1)); continue; }
    if (w === "day" && n1 === "after" && n2 === "tomorrow") { setDate(addDays(today, 2)); i += 2; continue; }
    if ((w === "this" || w === "next") && (n1 === "weekend")) { let d = nextDow(6, w === "next"); if (w === "next" && now.getDay() !== 6) d = addDays(d, 7); setDate(d); i++; continue; }
    if (w === "weekend" && words[i - 1] !== "every") { setDate(nextDow(6, false)); continue; }
    if (w === "next" && n1 === "week") { const d = nextDow(weekStart, true); setDate(d); i++; continue; }
    if (w === "next" && n1 === "month") { const d = addMonths(today, 1); setDate(d.slice(0, 8) + "01"); i++; continue; }
    if (w === "next" && n1 === "year") { setDate(`${now.getFullYear() + 1}-01-01`); i++; continue; }
    if ((w === "this" || w === "next") && dayIndex(n1 || "") >= 0) {
      const wd = dayIndex(n1);
      // "this friday" = the coming one; "next friday" = the friday of next week.
      const d = w === "this" ? nextDow(wd, false) : addDays(nextDow(weekStart, true), (wd - weekStart + 7) % 7);
      setDate(d); i++; continue;
    }
    if (dayIndex(w) >= 0 && words[i - 1] !== "every") { setDate(nextDow(dayIndex(w), false)); continue; }
    // in 3 days / in 2 hours / in an hour
    if (w === "in" && n1 && num(n1) && unitOf(n2 || "")) {
      const k = num(n1), u = unitOf(n2);
      if (u === "day") setDate(addDays(today, k));
      else if (u === "week") setDate(addDays(today, 7 * k));
      else if (u === "month") setDate(addMonths(today, k));
      else if (u === "year") setDate(addMonths(today, 12 * k));
      else {
        const t = new Date(now.getTime() + k * (u === "hour" ? 3600000 : 60000));
        setDate(ymd(t)); out.time = pad(t.getHours()) + ":" + pad(t.getMinutes());
      }
      i += 2; continue;
    }
    if (w === "in" && n1 && /^\d+(d|w|h|m)$/.test(n1)) {
      const k = parseInt(n1, 10), u = n1.slice(-1);
      if (u === "d") setDate(addDays(today, k));
      else if (u === "w") setDate(addDays(today, 7 * k));
      else { const t = new Date(now.getTime() + k * (u === "h" ? 3600000 : 60000)); setDate(ymd(t)); out.time = pad(t.getHours()) + ":" + pad(t.getMinutes()); }
      i += 1; continue;
    }
    // month day [year]: "dec 25", "december 25th, 2027"
    if (monthIndex(w) >= 0 && n1 && ordinal(n1)) {
      const y = yearAt(n2);
      const d = monthDay(monthIndex(w), ordinal(n1), y);
      if (d) { setDate(d); i += y ? 2 : 1; continue; }
    }
    // day month [year]: "25 dec", "25th of december"
    if (ordinal(w) && /^\d/.test(w)) {
      let j = i + 1;
      if (words[j] === "of") j++;
      if (monthIndex(words[j] || "") >= 0 && (words[j].length >= 3)) {
        const y = yearAt(words[j + 1]);
        const d = monthDay(monthIndex(words[j]), ordinal(w), y);
        if (d) { setDate(d); i = j + (y ? 1 : 0); continue; }
      }
    }
    // "the 5th"
    if (w === "the" && n1 && /^\d{1,2}(st|nd|rd|th)$/.test(n1)) {
      const day = ordinal(n1);
      let y = now.getFullYear(), mo = now.getMonth();
      if (day < now.getDate()) { mo++; if (mo > 11) { mo = 0; y++; } }
      if (day <= daysInMonth(y, mo)) { setDate(ymd(new Date(y, mo, day))); i++; continue; }
    }
    // ISO date
    if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(w))) { setDate(`${m[1]}-${m[2]}-${m[3]}`); continue; }
    // 12/25 or 12/25/2027 (25/12 with dmy)
    if ((m = /^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?$/.exec(w))) {
      let mo = +m[1], day = +m[2];
      if (dmy || mo > 12) [mo, day] = [day, mo];
      let y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : null;
      if (mo >= 1 && mo <= 12) {
        const d = monthDay(mo - 1, day, y);
        if (d) { setDate(d); continue; }
      }
    }
    // times: "at 5", "at 5:30pm", "5pm", "17:00", "noon"
    if (w === "at" && n1) {
      const t = parseTime(n1, n2, true);
      if (t) { out.time = t.time; i += t.used; continue; }
    }
    // "this morning", "in the evening", "tomorrow afternoon", "friday night"
    if (w === "this" && NAMED[n1]) { out.time = NAMED[n1]; i++; continue; }
    if (w === "in" && n1 === "the" && NAMED[n2]) { out.time = NAMED[n2]; i += 2; continue; }
    if (NAMED[w] && i > 0 && (["today", "tomorrow", "tmr", "tmrw", "tonight"].includes(words[i - 1]) || dayIndex(words[i - 1]) >= 0)) { out.time = NAMED[w]; continue; }
    {
      const t = parseTime(w, n1, false);
      if (t) { out.time = t.time; i += t.used - 1; continue; }
    }
    keep.push(raw[i]);
  }
  const passed = out.time && out.time <= nowHHMM(now);
  // A repeat without a date: start at the first matching day (today only if the time is still ahead).
  if (out.recur && !out.due) {
    if (out.recur.nth && out.recur.byday) {
      // first "nth weekday of the month" from today on
      for (let k = 0; k < 13 && !out.due; k++) {
        const y = now.getFullYear() + Math.floor((now.getMonth() + k) / 12), mo = (now.getMonth() + k) % 12;
        const d = nthDow(y, mo, out.recur.byday[0], out.recur.nth);
        if (d && (d > today || (d === today && !passed))) out.due = d;
      }
    } else if (out.recur.byday) {
      const cur = now.getDay();
      const diffs = out.recur.byday.map((d) => { const x = (d - cur + 7) % 7; return x === 0 && passed ? 7 : x; });
      out.due = addDays(today, Math.min(...diffs));
    } else if (out.recur.bymonthday) {
      const day = out.recur.bymonthday;
      let y = now.getFullYear(), mo = now.getMonth();
      if (day < now.getDate()) { mo++; if (mo > 11) { mo = 0; y++; } }
      out.due = ymd(new Date(y, mo, Math.min(day, daysInMonth(y, mo))));
    } else out.due = passed ? addDays(today, 1) : today;
  }
  // A time without a date: today if still ahead, otherwise tomorrow.
  if (out.time && !out.due) out.due = passed ? addDays(today, 1) : today;
  if (out.recur && out.recur.freq === "weekly" && !out.recur.byday && out.due) out.recur.byday = [new Date(out.due + "T00:00").getDay()];
  out.title = keep.join(" ").replace(/\s+([,.;:!?])/g, "$1").replace(/^(to|and)\s+/i, "").trim();
  out.tags = [...new Set(out.tags)];
  return out;
}

// Short human summary of what was understood, e.g. "Tomorrow 5:00 PM · High · #family · Every week".
export function describeParse(p, fmt) {
  const bits = [];
  if (p.due) bits.push(fmt.day(p.due) + (p.time ? " " + fmt.time(p.time) : ""));
  if (p.priority) bits.push(["", "Low", "Medium", "High"][p.priority] + " priority");
  if (p.recur) bits.push(fmt.recur(p.recur));
  if (p.list) bits.push("@" + p.list);
  if (p.est) bits.push("~" + (p.est >= 60 ? +(p.est / 60).toFixed(2) + " h" : p.est + " min"));
  for (const t of p.tags) bits.push("#" + t);
  if (p.remind != null) bits.push(p.remind ? `Remind ${p.remind} min before` : "Remind at time");
  return bits;
}
