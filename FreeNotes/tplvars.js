// Template variables, pure (no DOM). Used by templates, daily notes and
// "New from template". Placeholders:
//   {{date}} {{time}} {{weekday}} {{title}} {{cursor}}           (as before)
//   {{date:YYYY-MM-DD}} {{date:dddd D MMMM}} {{time:HH:mm}}         custom formats
//   {{today}} {{yesterday}} {{tomorrow}}  → links to those days' journal entries
//   {{week}} (ISO week number) {{year}} {{month}} {{day}}
//   {{date+1d:…}} {{date-1w}} {{date+2m}}                          offsets (d / w / m / y)
//   {{prompt:Who is it for?}}                                       asked when the note is made
//   {{clipboard}}                                                   pasted text (if allowed)
const pad = (n, w = 2) => String(n).padStart(w, "0");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - y0) / 86400000 + 1) / 7);
}
// Moment-style tokens: YYYY YY MMMM MMM MM M DD D dddd ddd HH H hh h mm ss A a W; [literal]
export function formatDate(d, f) {
  const H = d.getHours(), h12 = H % 12 || 12;
  const map = {
    YYYY: d.getFullYear(), YY: pad(d.getFullYear() % 100), MMMM: MONTHS[d.getMonth()], MMM: MONTHS[d.getMonth()].slice(0, 3), MM: pad(d.getMonth() + 1), M: d.getMonth() + 1,
    DD: pad(d.getDate()), D: d.getDate(), dddd: DAYS[d.getDay()], ddd: DAYS[d.getDay()].slice(0, 3), HH: pad(H), H, hh: pad(h12), h: h12, mm: pad(d.getMinutes()), ss: pad(d.getSeconds()),
    A: H < 12 ? "AM" : "PM", a: H < 12 ? "am" : "pm", W: isoWeek(d),
  };
  return String(f).replace(/\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|HH|H|hh|h|mm|ss|A|a|W/g, (m, lit) => (lit != null ? lit : String(map[m])));
}
export function shiftDate(d, n, unit) {
  const x = new Date(d);
  if (unit === "d") x.setDate(x.getDate() + n);
  else if (unit === "w") x.setDate(x.getDate() + 7 * n);
  else if (unit === "m") { const day = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() + n); x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); }
  else if (unit === "y") x.setFullYear(x.getFullYear() + n);
  return x;
}
const ymd = (d) => formatDate(d, "YYYY-MM-DD");
// A link to that day's journal entry (opens or creates it).
const dayLink = (d) => `[${ymd(d)}](#/journal/${ymd(d)})`;
// The questions a template will ask ({{prompt:…}}), in order, without repeats.
export function promptsIn(...texts) {
  const out = [];
  for (const t of texts) for (const m of String(t || "").matchAll(/\{\{prompt:([^}]+)\}\}/g)) { const q = m[1].trim(); if (!out.includes(q)) out.push(q); }
  return out;
}
// Fill every variable except {{cursor}}. `locale` formats the classic {{date}}/{{time}}.
export function fillVars(text, { date = new Date(), title = "", answers = {}, clipboard = "", locale } = {}) {
  return String(text || "").replace(/\{\{\s*([a-z]+)([+-]\d+[dwmy])?(?::([^}]*))?\s*\}\}/gi, (all, key, off, arg) => {
    const k = key.toLowerCase();
    let d = date;
    if (off) d = shiftDate(date, parseInt(off, 10), off.slice(-1).toLowerCase());
    switch (k) {
      case "cursor": return all;
      case "title": return title;
      case "prompt": return answers[(arg || "").trim()] ?? "";
      case "clipboard": return clipboard;
      case "date": return arg ? formatDate(d, arg) : off ? ymd(d) : d.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
      case "time": return arg ? formatDate(d, arg) : d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
      case "weekday": return arg ? formatDate(d, arg) : d.toLocaleDateString(locale, { weekday: "long" });
      case "today": return dayLink(d);
      case "yesterday": return dayLink(shiftDate(d, -1, "d"));
      case "tomorrow": return dayLink(shiftDate(d, 1, "d"));
      case "week": return String(isoWeek(d));
      case "year": return String(d.getFullYear());
      case "month": return MONTHS[d.getMonth()];
      case "day": return String(d.getDate());
      default: return all;
    }
  });
}
