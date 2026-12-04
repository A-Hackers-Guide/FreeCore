// FreeBooks pure logic: no DOM, no storage, no network, so it can be unit
// tested in Node (tests/logic.test.mjs) and shared by the UI modules.
//   RSVP speed reading, "My Clippings.txt" parsing, finish-date
//   forecasts, goal pace, reading heatmap, achievements, reading mix,
//   configurable tap zones, note #tags, vocabulary context, Wikisource
//   chapter discovery, night-shift schedule and HTML highlight export.

export const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDaysTo = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/* ================================================================ RSVP */
// Words with their character offset in the source text, plus a flag when a
// paragraph break came before them (for a longer pause).
export function tokenizeRsvp(text = "") {
  const out = [];
  const re = /\S+/g;
  let m, lastEnd = 0;
  while ((m = re.exec(text))) {
    const gap = text.slice(lastEnd, m.index);
    out.push({ w: m[0], i: m.index, para: out.length > 0 && /\n\s*\n|\n/.test(gap) });
    lastEnd = m.index + m[0].length;
  }
  return out;
}
// Optimal recognition point: the letter the eye should land on.
export function orpIndex(word = "") {
  const lead = (word.match(/^[^\p{L}\p{N}]*/u) || [""])[0].length;
  const core = word.slice(lead).replace(/[^\p{L}\p{N}]+$/u, "");
  const L = core.length;
  const k = L <= 1 ? 0 : L <= 5 ? 1 : L <= 9 ? 2 : L <= 13 ? 3 : 4;
  return Math.min(word.length - 1, Math.max(0, lead + k));
}
// Milliseconds to show a word at `wpm`, with natural pauses.
export function rsvpDelay(tok, wpm = 300) {
  const w = typeof tok === "string" ? tok : tok.w;
  const base = 60000 / Math.max(50, Math.min(1500, wpm));
  let f = 1;
  const letters = (w.match(/[\p{L}\p{N}]/gu) || []).length;
  if (letters > 8) f += 0.3;
  if (letters > 12) f += 0.3;
  if (/[.!?…]["”’)\]]*$/.test(w)) f += 1.2;
  else if (/[,;:—–]["”’)\]]*$/.test(w)) f += 0.5;
  if (typeof tok === "object" && tok.para) f += 1;
  return Math.round(base * f);
}

/* ====================================== "My Clippings.txt" (e-reader export) */
const KIND = [
  ["note", /\b(note|notiz|nota|remarque)\b/i],
  ["bookmark", /\b(bookmark|signet|lesezeichen|marcador|segnalibro|marque-page)\b/i],
  ["highlight", /\b(highlight|surlignement|markierung|subrayado|evidenziazione|destaque|clip)\b/i],
];
export function looksLikeClippings(text = "") { return /^﻿?.+\r?\n- .+\|.+\r?\n/m.test(text.slice(0, 2000)) && /={8,}/.test(text.slice(0, 20000)); }
export function parseClippings(text = "") {
  const entries = [];
  for (const raw of text.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split(/\n?={8,}\s*\n?/)) {
    const all = raw.replace(/^﻿/, "").split("\n");
    let skip = 0;
    while (skip < all.length && !all[skip].trim()) skip++; // (shift() in a loop was quadratic on long runs of blank lines)
    const lines = skip ? all.slice(skip) : all;
    if (lines.length < 2) continue;
    const head = lines[0].replace(/^﻿/, "").trim();
    const info = lines[1].trim();
    if (!info.startsWith("-")) continue;
    const body = lines.slice(2).join("\n").trim();
    let title = head, author = "";
    const am = /^(.*)\(([^()]*)\)\s*$/.exec(head);
    if (am && am[1].trim()) { title = am[1].trim(); author = am[2].trim(); }
    // "Lastname, Firstname" -> "Firstname Lastname"
    if (/^[^,;]+,\s*[^,;]+$/.test(author)) { const [l, f] = author.split(/,\s*/); author = `${f} ${l}`; }
    // The file may come from anywhere: keep names to a sane length (they become library entries).
    title = title.slice(0, 300); author = author.slice(0, 200);
    const kind = (KIND.find(([, re]) => re.test(info.split("|")[0])) || ["highlight"])[0];
    const locM = /(?:location|loc\.|position|emplacement|posición|posizione)\s*(\d+)(?:\s*-\s*(\d+))?/i.exec(info);
    const pageM = /(?:page|seite|página|pagina)\s*(\d+)/i.exec(info);
    const anyM = /(\d+)(?:\s*-\s*(\d+))?/.exec(info.split("|")[0]);
    const loc = locM ? +locM[1] : pageM ? null : anyM ? +anyM[1] : null;
    const locEnd = locM && locM[2] ? +locM[2] : loc;
    const dm = /\|\s*[^|]*?(?:added on|ajouté le|hinzugefügt am|añadido el|aggiunto il)\s*(.+)$/i.exec(info);
    let date = dm ? Date.parse(dm[1].replace(/^[A-Za-zéû]+,\s*/, "")) : NaN;
    if (!isFinite(date)) date = null;
    if (kind !== "bookmark" && !body) continue;
    entries.push({ title, author, kind, loc, locEnd, page: pageM ? +pageM[1] : null, text: body, date });
  }
  // Group by book; attach notes to the highlight that ends where the note is.
  const books = new Map();
  for (const e of entries) {
    const key = (e.title + "|" + e.author).toLowerCase();
    if (!books.has(key)) books.set(key, { title: e.title, author: e.author, highlights: [], notes: [], bookmarks: 0 });
    const b = books.get(key);
    if (e.kind === "bookmark") { b.bookmarks++; continue; }
    if (e.kind === "note") {
      const target = [...b.highlights].reverse().find((x) => e.loc != null && x.loc != null && e.loc >= x.loc && e.loc <= (x.locEnd || x.loc) + 1 && !x.note);
      if (target) target.note = e.text; else b.notes.push(e);
      continue;
    }
    // The e-reader keeps both versions when you extend a highlight: keep the longer one.
    const dup = b.highlights.find((x) => x.text.includes(e.text) || e.text.includes(x.text));
    if (dup) { if (e.text.length > dup.text.length) Object.assign(dup, e, { note: dup.note }); continue; }
    b.highlights.push({ ...e, note: "" });
  }
  // Notes that didn't belong to a highlight become highlights of their own.
  for (const b of books.values()) for (const n of b.notes) b.highlights.push({ ...n, kind: "note", text: n.text, note: n.text });
  return [...books.values()].map(({ notes, ...b }) => b).filter((b) => b.highlights.length);
}

/* ============================================================ forecasts */
// Average seconds a day spent on one book over the last `days` days.
export function bookDailySec(stats = {}, id, days = 14, now = new Date()) {
  let sum = 0, first = -1;
  for (let i = days - 1; i >= 0; i--) {
    const v = ((stats[ymd(addDaysTo(now, -i))] || {}).books || {})[id] || 0;
    if (v && first < 0) first = i;
    sum += v;
  }
  if (first < 0) return 0;
  return sum / Math.max(3, first + 1); // at least a 3-day window, so one long session isn't the whole story
}
// When you'll finish at your recent pace. null when there isn't enough data.
export function forecastFinish({ pct = 0, readSec = 0, dailySec = 0, now = new Date() } = {}) {
  if (pct >= 0.995) return { remainingSec: 0, days: 0, date: ymd(now) };
  if (pct < 0.02 || readSec < 300) return null;
  const remainingSec = Math.round((readSec / pct) * (1 - pct));
  if (dailySec < 60) return { remainingSec, days: null, date: null };
  const days = Math.max(1, Math.ceil(remainingSec / dailySec));
  return { remainingSec, days, date: ymd(addDaysTo(now, days)) };
}
// Yearly goal pace: ahead / behind / on track.
export function goalPace({ finished = 0, goal = 12, now = new Date() } = {}) {
  const y = now.getFullYear();
  const start = new Date(y, 0, 1), end = new Date(y + 1, 0, 1);
  const frac = (now - start) / (end - start);
  const expected = goal * frac;
  const diff = finished - expected;
  const left = Math.max(0, goal - finished);
  const weeksLeft = Math.max(1, (end - now) / (7 * 86400000));
  const status = finished >= goal ? "done" : diff >= 1 ? "ahead" : diff <= -1 ? "behind" : "on";
  return { expected: Math.round(expected * 10) / 10, diff: Math.round(diff * 10) / 10, status, left, perWeek: Math.round((left / weeksLeft) * 100) / 100, perMonth: Math.round((left / (weeksLeft / 4.345)) * 10) / 10 };
}

/* ============================================================ heatmap */
// Weeks (Sunday first) ending with the week of `end`; each day has a level 0-4
// relative to the daily goal in minutes.
export function heatmapWeeks(stats = {}, { end = new Date(), weeks = 53, goalMin = 20 } = {}) {
  const last = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  const start = addDaysTo(last, -(last.getDay() + (weeks - 1) * 7));
  const out = [];
  let total = 0, daysRead = 0;
  for (let w = 0; w < weeks; w++) {
    const col = [];
    for (let d = 0; d < 7; d++) {
      const day = addDaysTo(start, w * 7 + d);
      const key = ymd(day);
      const future = day > last;
      const sec = future ? 0 : (stats[key] || {}).sec || 0;
      const min = sec / 60;
      const level = !sec ? 0 : min >= goalMin * 2 ? 4 : min >= goalMin ? 3 : min >= goalMin / 2 ? 2 : 1;
      if (sec >= 60) daysRead++;
      total += sec;
      col.push({ key, sec, level, future, month: day.getDate() <= 7 && d === 0 ? day.getMonth() : null });
    }
    out.push(col);
  }
  return { weeks: out, total, daysRead };
}

// Longest run of consecutive days with at least `min` seconds.
export function bestStreak(stats = {}, min = 60) {
  const days = Object.keys(stats).filter((k) => /^\d{4}-\d\d-\d\d$/.test(k) && (stats[k].sec || 0) >= min).sort();
  let best = 0, run = 0, prev = null;
  for (const k of days) {
    const [y, m, d] = k.split("-").map(Number);
    const t = Date.UTC(y, m - 1, d);
    run = prev != null && t - prev === 86400000 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  return best;
}

/* ======================================================== achievements */
export function achievements({ stats = {}, books = [], highlights = [], vocab = 0, reviewed = 0 } = {}) {
  const days = Object.values(stats);
  const totalSec = days.reduce((s, d) => s + (d.sec || 0), 0);
  const pages = days.reduce((s, d) => s + (d.pages || 0), 0);
  const maxDay = days.reduce((m, d) => Math.max(m, d.sec || 0), 0);
  const finished = books.filter((b) => b.status === "finished");
  const streak = bestStreak(stats);
  const langs = new Set(books.filter((b) => (b.readSec || 0) >= 600 || b.status === "finished").map((b) => (b.lang || "").slice(0, 2).toLowerCase()).filter(Boolean));
  const moods = new Set(books.flatMap((b) => b.moods || []));
  const reviews = books.filter((b) => b.review && b.review.trim()).length;
  const notes = highlights.filter((x) => x.note && x.note.trim()).length;
  const series = {};
  for (const b of finished) if (b.series && b.series.name) series[b.series.name] = (series[b.series.name] || 0) + 1;
  const bestSeries = Math.max(0, ...Object.values(series));
  const own = books.filter((b) => b.source && b.source.kind === "local").length;
  const A = (id, icon, title, desc, value, target) => ({ id, icon, title, desc, value, target, got: value >= target, progress: Math.max(0, Math.min(1, value / target)) });
  return [
    A("first", "check", "First chapter closed", "Finish your first book", finished.length, 1),
    A("ten", "library", "Bookworm", "Finish 10 books", finished.length, 10),
    A("fifty", "star", "Well read", "Finish 50 books", finished.length, 50),
    A("streak7", "history", "Week of words", "Read 7 days in a row", streak, 7),
    A("streak30", "history", "Habit formed", "Read 30 days in a row", streak, 30),
    A("streak100", "history", "Unstoppable", "Read 100 days in a row", streak, 100),
    A("hours10", "timer", "Ten hours", "Read for 10 hours in total", Math.floor(totalSec / 3600), 10),
    A("hours100", "timer", "Century", "Read for 100 hours in total", Math.floor(totalSec / 3600), 100),
    A("marathon", "speed", "Marathon", "Read 2 hours in one day", Math.floor(maxDay / 60), 120),
    A("pages", "book", "Page turner", "Turn 1,000 pages", pages, 1000),
    A("highlighter", "edit", "Highlighter", "Make 25 highlights", highlights.length, 25),
    A("notes", "note", "Marginalia", "Write 10 notes", notes, 10),
    A("critic", "star", "Critic", "Write 5 reviews", reviews, 5),
    A("polyglot", "globe", "Polyglot", "Read books in 3 languages", langs.size, 3),
    A("moods", "heart", "Mood ring", "Tag books with 8 different moods", moods.size, 8),
    A("series", "library", "Binge reader", "Finish 3 books in one series", bestSeries, 3),
    A("vocab", "textsize", "Wordsmith", "Save 50 words to your vocabulary", vocab, 50),
    A("review", "history", "Remember it", "Review 50 highlights", reviewed, 50),
    A("dnf", "close", "Life's too short", "Put down a book that wasn't for you", books.filter((b) => b.status === "dnf").length, 1),
    A("own", "upload", "Personal library", "Import 5 of your own files", own, 5),
  ];
}

/* ========================================================== reading mix */
export function readingMix(books = []) {
  const pool = books.filter((b) => b.status === "finished" || b.status === "reading" || (b.readSec || 0) > 600);
  const count = (arr) => { const m = {}; for (const k of arr) if (k) m[k] = (m[k] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };
  const rated = pool.filter((b) => b.rating);
  return {
    n: pool.length,
    moods: count(pool.flatMap((b) => b.moods || [])),
    pace: count(pool.map((b) => b.pace)),
    formats: count(pool.map((b) => (b.format || "").toUpperCase())),
    langs: count(pool.map((b) => (b.lang || "").slice(0, 2).toLowerCase())),
    authors: count(pool.map((b) => b.author)).slice(0, 8),
    avgRating: rated.length ? Math.round((rated.reduce((s, b) => s + b.rating, 0) / rated.length) * 10) / 10 : 0,
    hours: Math.round(pool.reduce((s, b) => s + (b.readSec || 0), 0) / 360) / 10,
  };
}

/* ============================================================ tap zones */
// The edge layout was stored under an older id before round 7; LEGACY_TAP maps it so saved settings still work.
export const LEGACY_TAP = { kindle: "edge" };
export const tapLayoutId = (id) => LEGACY_TAP[id] || id || "sides";
export const TAP_LAYOUTS = [["sides", "Left back, right forward"], ["edge", "Left edge back, menu at the top"], ["topbottom", "Top back, bottom forward"], ["reverse", "Left forward, right back"], ["custom", "Your own zones (set each one)"]];
// x, y as fractions of the page. Returns "prev" | "next" | "menu".
export function tapAction(x, y, layout = "sides", oneHand = false, grid = "") {
  let a;
  layout = tapLayoutId(layout);
  if (layout === "custom") a = tapGridAction(x, y, grid);
  else if (layout === "edge") a = y < 0.12 ? "menu" : x < 0.22 ? "prev" : "next";
  else if (layout === "topbottom") a = y < 0.33 ? "prev" : y > 0.67 ? "next" : x < 0.2 ? "prev" : x > 0.8 ? "next" : "menu";
  else if (layout === "reverse") a = x < 0.28 ? "next" : x > 0.72 ? "prev" : "menu";
  else a = x < 0.28 ? "prev" : x > 0.72 ? "next" : "menu";
  if (oneHand && a === "prev") a = "next";
  return a;
}

/* ======================================================== tags, context */
export function extractTags(note = "") {
  return [...new Set([...String(note).matchAll(/(?:^|[^\p{L}\p{N}&])#([\p{L}\p{N}_-]{1,40})/gu)].map((m) => m[1].toLowerCase()))];
}
// The sentence around [start, end) in `text`, trimmed to at most `max` characters.
export function contextSentence(text = "", start = 0, end = start, max = 320) {
  const before = text.slice(0, start);
  const m = before.match(/[\s\S]*[.!?…]["”’)\]]*\s+/);
  let a = m ? m[0].length : 0;
  const rest = text.slice(end);
  const n = rest.search(/[.!?…]["”’)\]]*(\s|$)/);
  let b = n < 0 ? text.length : end + n + (rest.slice(n).match(/^[.!?…]["”’)\]]*/) || [""])[0].length;
  if (b - a > max) { a = Math.max(a, start - Math.floor((max - (end - start)) / 2)); b = Math.min(b, a + max); }
  return text.slice(a, b).replace(/\s+/g, " ").trim();
}

/* ============================================================ Wikisource */
// Subpage titles of a work, in reading order, from the links in its main page.
export function wsSubpages(hrefs = [], title = "") {
  const base = title.replace(/ /g, "_");
  const seen = new Set(), out = [];
  for (const raw of hrefs) {
    let h = String(raw).replace(/^\.\//, "").split("#")[0].split("?")[0];
    try { h = decodeURIComponent(h); } catch {}
    h = h.replace(/ /g, "_");
    if (!h.startsWith(base + "/") || h.length <= base.length + 1) continue;
    if (seen.has(h)) continue;
    seen.add(h); out.push(h);
  }
  return out;
}

/* ============================================================ night shift */
// mode: "off" | "on" | "night"; night window from `from` to `to` (hours, 0-23).
export function warmActive(mode = "off", hour = new Date().getHours(), from = 21, to = 7) {
  if (mode === "on") return true;
  if (mode !== "night") return false;
  return from > to ? hour >= from || hour < to : hour >= from && hour < to;
}

/* ============================================================ custom CSS */
// Scope the user's CSS to the book text: "p { … }" -> ".reader .rd-flow p { … }".
// Bare declarations apply to the text block itself. No nesting, no imports, and
// nothing that loads: a declaration with url(), image-set() and friends, or a CSS
// escape ("\75 rl(" is url( too) is dropped, so stored CSS can't fetch from the web.
const CSS_LOADS = /\\|url\s*\(|image(?:-set)?\s*\(|cross-fade\s*\(|element\s*\(|src\s*\(|expression\s*\(|@import|javascript:|behavior\s*:|-moz-binding/i;
const cleanDecls = (body) => body.split(";").map((d) => d.trim()).filter((d) => d && d.includes(":") && !CSS_LOADS.test(d)).join("; ");
export function scopeCss(css = "", scope = ".reader .rd-flow") {
  css = String(css).slice(0, 40000).replace(/<\/?style[^>]*>/gi, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/@import[^;]*;?/gi, "").trim();
  if (!css) return "";
  if (!css.includes("{")) { const d = cleanDecls(css.replace(/[{}]/g, "")); return d ? `${scope} { ${d} }` : ""; }
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const sel = m[1].trim();
    if (!sel || sel.startsWith("@") || CSS_LOADS.test(sel)) continue;
    const scoped = sel.split(",").map((s) => s.trim()).filter(Boolean).map((s) => (/^(html|body|:root)$/i.test(s) ? scope : `${scope} ${s}`)).join(", ");
    const body = cleanDecls(m[2]);
    if (body) out.push(`${scoped} { ${body} }`);
  }
  return out.join("\n");
}

/* ============================================================ exports */
const CSS_COLORS = { yellow: "#ffe58a", green: "#bfe8b0", blue: "#b6d8ff", pink: "#ffc2d6", purple: "#dac6ff" };
export function highlightsHtml(record = {}, hls = [], date = new Date()) {
  const rows = [];
  let last = null;
  for (const x of [...hls].sort((a, b) => a.ch - b.ch || a.start - b.start)) {
    if (x.chTitle !== last) { rows.push(`<h2>${esc(x.chTitle || "Section " + ((x.ch || 0) + 1))}</h2>`); last = x.chTitle; }
    rows.push(`<blockquote style="border-left-color:${CSS_COLORS[x.color] || CSS_COLORS.yellow}">${esc(x.text).replace(/\n/g, "<br>")}</blockquote>`);
    if (x.note) rows.push(`<p class="note">${esc(x.note).replace(/\n/g, "<br>")}</p>`);
  }
  return `<!doctype html><html lang="${esc(record.lang || "en")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(record.title || "Highlights")} - highlights</title>
<style>body{font:17px/1.6 Georgia,"Iowan Old Style",serif;max-width:720px;margin:40px auto;padding:0 20px;color:#222;background:#fffdf8}h1{margin-bottom:0}h2{font:600 15px system-ui,sans-serif;text-transform:uppercase;letter-spacing:.06em;color:#8a6a45;margin-top:2em}
blockquote{margin:1em 0;padding:.2em 0 .2em 1em;border-left:5px solid #ffe58a}.note{margin:-.4em 0 1.2em 1.4em;font:15px/1.5 system-ui,sans-serif;color:#555}.meta{color:#777;font:14px system-ui,sans-serif}@media print{body{margin:0}}</style></head>
<body><h1>${esc(record.title || "Untitled")}</h1>${record.author ? `<p><em>${esc(record.author)}</em></p>` : ""}<p class="meta">${hls.length} highlight${hls.length === 1 ? "" : "s"} · exported from FreeBooks on ${esc(date.toLocaleDateString())}</p>
${rows.join("\n")}
</body></html>`;
}
const csvCell = (v) => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function vocabCsv(list = []) {
  const rows = [["Word", "Definition", "Context", "Book", "Author", "Added", "Mastered"]];
  for (const v of list) rows.push([v.word, v.def || "", v.context || "", v.bookTitle || "", v.author || "", new Date(v.added || 0).toISOString().slice(0, 10), v.mastered ? "yes" : ""]);
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}

/* ===================================================== library tools */
// Normalised title/author keys for spotting the same book twice.
export function normTitle(t = "") {
  return String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s*[:;(\[].*$/, "").replace(/^(the|a|an|le|la|les|der|die|das|el|il)\s+/, "").replace(/[^a-z0-9]+/g, " ").trim();
}
const normAuthor = (a = "") => { const s = String(a).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z, ]/g, " "); const last = s.includes(",") ? s.split(",")[0] : s.trim().split(/\s+/).pop(); return (last || "").trim(); };
// Groups of 2+ records that look like the same book (same normalised title and author surname, or same file).
export function findDuplicates(books = []) {
  const groups = new Map();
  for (const b of books) {
    const k = normTitle(b.title) + "|" + normAuthor(b.author);
    if (!normTitle(b.title)) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(b);
  }
  // Same imported file name + size also counts.
  const files = new Map();
  for (const b of books) if (b.fileName && b.size) { const k = b.fileName.toLowerCase() + "|" + b.size; if (!files.has(k)) files.set(k, []); files.get(k).push(b); }
  const out = [...groups.values(), ...files.values()].filter((g) => g.length > 1);
  const seen = new Set();
  return out.filter((g) => { const k = g.map((b) => b.id).sort().join(","); if (seen.has(k)) return false; seen.add(k); return true; });
}
// Which record of a duplicate group to keep: downloaded, with notes/progress, most recently read.
export function keeperOf(group = [], score = () => 0) {
  return [...group].sort((a, b) => (b.downloaded ? 1 : 0) - (a.downloaded ? 1 : 0) || score(b) - score(a) || (b.lastOpened || 0) - (a.lastOpened || 0) || (a.added || 0) - (b.added || 0))[0];
}
export function normTags(input = "") {
  const list = Array.isArray(input) ? input : String(input).split(/[,#\n]/);
  return [...new Set(list.map((t) => String(t).trim().replace(/\s+/g, " ").toLowerCase()).filter((t) => t && t.length <= 40))];
}
const STATUS_LABEL = { want: "Want to read", reading: "Reading", finished: "Finished", dnf: "Did not finish" };
export function libraryRows(books = [], { progress = {}, shelves = [] } = {}) {
  const shelfName = Object.fromEntries(shelves.map((s) => [s.id, s.name]));
  return books.map((b) => ({
    id: b.id, title: b.title || "", author: b.author || "", series: b.series && b.series.name ? b.series.name : "", seriesNumber: b.series && b.series.n != null ? b.series.n : "",
    status: STATUS_LABEL[b.status] || "", rating: b.rating || "", progress: progress[b.id] ? Math.round((progress[b.id].pct || 0) * 100) : "",
    tags: (b.tags || []).join("; "), shelves: (b.shelves || []).map((s) => shelfName[s]).filter(Boolean).join("; "), language: b.lang || "", year: b.year || "",
    format: b.format || "", source: (b.source && b.source.kind) || "", url: (b.source && b.source.url) || "", added: b.added ? new Date(b.added).toISOString().slice(0, 10) : "",
    finished: b.finishedAt ? new Date(b.finishedAt).toISOString().slice(0, 10) : "", readingMinutes: b.readSec ? Math.round(b.readSec / 60) : "", onDevice: b.downloaded ? "yes" : "",
  }));
}
export function libraryCsv(books = [], opts = {}) {
  const rows = libraryRows(books, opts);
  const head = ["id", "title", "author", "series", "seriesNumber", "status", "rating", "progress", "tags", "shelves", "language", "year", "format", "source", "url", "added", "finished", "readingMinutes", "onDevice"];
  return "\ufeff" + [head, ...rows.map((r) => head.map((k) => r[k]))].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

/* =========================================================== book clubs */
// A club: { v: 1, id, name, book: { title, author, key, url }, start: "YYYY-MM-DD", every: days, sessions: [{ date, from, to, label, q: [] }] }
const DQ = [
  "What surprised you most in this part?",
  "Which character do you understand best so far, and why?",
  "Pick a passage you highlighted. What made it stand out?",
  "What do you think will happen next?",
  "How does the setting shape what happens?",
  "Did anything change your mind about a character?",
  "What questions would you ask the author?",
  "Which theme feels strongest in this section?",
  "How did the ending of this part make you feel?",
  "Looking back, what was the turning point of the book?",
];
export function planClub({ chapters = [], sessions = 4, start = ymd(), every = 7, name = "", book = {}, questions = true } = {}) {
  const n = Math.max(1, Math.min(52, sessions | 0 || 1));
  const total = Math.max(1, chapters.length);
  // Skip front matter (titles without a number or a word like "chapter") when we can tell.
  const real = chapters.findIndex((t) => /\b(chapter|chap\.|book|part|letter|stave|canto|act)\b|^\s*([ivxlc]+|\d+)\b/i.test(t || ""));
  const first = real > 0 && real < total / 3 ? real : 0;
  const span = total - first;
  const out = [];
  const d0 = new Date(start + "T12:00:00");
  for (let i = 0; i < n; i++) {
    const from = first + Math.floor((i * span) / n), to = Math.max(from, first + Math.floor(((i + 1) * span) / n) - 1);
    const d = addDaysTo(d0, i * every);
    const label = from === to ? (chapters[from] || `Section ${from + 1}`) : `${chapters[from] || "Section " + (from + 1)} – ${chapters[to] || "Section " + (to + 1)}`;
    out.push({ date: ymd(d), from, to, label: label.slice(0, 120), q: questions ? [DQ[(i * 3) % DQ.length], DQ[(i * 3 + 1) % DQ.length], i === n - 1 ? DQ[DQ.length - 1] : DQ[(i * 3 + 2) % DQ.length]] : [] });
  }
  return { v: 1, name: name || (book.title ? book.title + " club" : "Book club"), book, start, every, sessions: out };
}
// Index of the session to read for now (the next meeting on/after today), or -1 when the club is over, plus days to it.
export function clubNow(club = {}, now = new Date()) {
  const t = ymd(now);
  const i = (Array.isArray(club && club.sessions) ? club.sessions : []).findIndex((s) => s && typeof s.date === "string" && s.date >= t);
  if (i < 0) return { index: -1, days: 0, today: false };
  const days = Math.round((new Date(club.sessions[i].date + "T12:00:00") - new Date(t + "T12:00:00")) / 864e5);
  return { index: i, days, today: days === 0 };
}
// Are you on track? ch = your current chapter index.
export function clubPace(club = {}, ch = 0, now = new Date()) {
  const { index } = clubNow(club, now);
  if (index < 0) return "done";
  const s = club.sessions[index];
  if (ch > s.to) return "ahead";
  if (ch >= s.from) return "on";
  const prev = club.sessions[index - 1];
  return !prev || ch > prev.to ? "on" : "behind";
}
const b64u = {
  enc(str) { const bytes = new TextEncoder().encode(str); let bin = ""; for (const x of bytes) bin += String.fromCharCode(x); return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); },
  dec(s) { const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); },
};
// Compact, link-safe share code (no server: it travels in the link itself).
export function encodeClub(c) {
  const o = { v: 1, n: c.name, b: [c.book.title || "", c.book.author || "", c.book.key || "", c.book.url || ""], e: c.every, s: c.sessions.map((s) => [s.date, s.from, s.to, s.label, s.q || []]) };
  return "FBC1." + b64u.enc(JSON.stringify(o));
}
export function decodeClub(code = "") {
  const m = /FBC1\.([A-Za-z0-9_-]+)/.exec(String(code));
  if (!m) throw new Error("That isn't a FreeBooks club code.");
  let o;
  try { o = JSON.parse(b64u.dec(m[1])); } catch { throw new Error("That club code is damaged or incomplete."); }
  if (!o || o.v !== 1 || !Array.isArray(o.s) || !Array.isArray(o.b)) throw new Error("That club code is from a newer FreeBooks.");
  const str = (x, n = 300) => String(x ?? "").slice(0, n);
  const sessions = o.s.slice(0, 52).map((s) => ({ date: /^\d{4}-\d\d-\d\d$/.test(s[0]) ? s[0] : ymd(), from: Math.max(0, s[1] | 0), to: Math.max(0, s[2] | 0), label: str(s[3], 160), q: (Array.isArray(s[4]) ? s[4] : []).slice(0, 12).map((q) => str(q, 400)) }));
  const url = str(o.b[3], 400);
  return { v: 1, name: str(o.n, 120) || "Book club", book: { title: str(o.b[0], 200), author: str(o.b[1], 200), key: str(o.b[2], 120), url: /^https:\/\//.test(url) ? url : "" }, every: o.e | 0 || 7, start: sessions[0] ? sessions[0].date : ymd(), sessions };
}

/* ========================================================= kids stickers */
const STICKERS = ["🦊", "🐼", "🦁", "🐸", "🐙", "🦄", "🐢", "🦉", "🐝", "🐬", "🦋", "🐧", "🐨", "🦖", "🐳", "🦜", "🐞", "🐹", "🦔", "🐯", "🌈", "⭐", "🚀", "🌻", "🍀", "🎈", "🏰", "🧁", "🍉", "⚽"];
const hashStr = (s = "") => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; };
// One sticker per finished book and one per day with 10+ minutes of reading (newest first).
export function stickersFor(books = [], stats = {}, { min = 600 } = {}) {
  const out = [];
  for (const b of books) if (b.status === "finished") out.push({ id: "b:" + b.id, emoji: STICKERS[hashStr(b.id) % STICKERS.length], label: `Finished "${b.title}"`, date: b.finishedAt ? ymd(new Date(b.finishedAt)) : "", big: true });
  for (const [d, s] of Object.entries(stats)) if (/^\d{4}-\d\d-\d\d$/.test(d) && s && s.sec >= min) out.push({ id: "d:" + d, emoji: STICKERS[hashStr(d) % STICKERS.length], label: `Read ${Math.round(s.sec / 60)} minutes`, date: d, big: false });
  return out.sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.big ? 1 : 0) - (a.big ? 1 : 0));
}

/* ====================================================== audiobook player */
// Volume factor while a sleep timer runs out: full until the last `fade` ms, then a smooth ramp to 0.
export function fadeGain(remainingMs, fadeMs = 30000) {
  if (remainingMs <= 0) return 0;
  if (remainingMs >= fadeMs) return 1;
  const x = remainingMs / fadeMs;
  return x * x * (3 - 2 * x);
}
// Root-mean-square level of a time-domain buffer (0..1 floats or 0..255 bytes centred on 128).
export function rmsLevel(buf) {
  if (!buf || !buf.length) return 0;
  let s = 0;
  const bytes = buf instanceof Uint8Array;
  for (let i = 0; i < buf.length; i++) { const v = bytes ? (buf[i] - 128) / 128 : buf[i]; s += v * v; }
  return Math.sqrt(s / buf.length);
}
// Skip-silence state machine: returns the playback-rate multiplier to use after this sample.
export function silenceStep(state, level, { threshold = 0.012, holdMs = 350, dtMs = 50, boost = 3 } = {}) {
  state.quietMs = level < threshold ? (state.quietMs || 0) + dtMs : 0;
  const skipping = state.quietMs >= holdMs;
  if (skipping) state.savedMs = (state.savedMs || 0) + dtMs * (1 - 1 / boost);
  return skipping ? boost : 1;
}

/* ========================================================= study guide */
// guide: { record, citation: { style, text }, summaries: { [ch]: { title, text } }, highlights: [], vocab: [], date }
// Round 7: also page notes (bookmarks with a note) and audiobook bookmarks.
export function studyGuideMarkdown({ record = {}, citation = null, summaries = {}, highlights = [], vocab = [], pageNotes = [], audioMarks = [], date = new Date() } = {}) {
  const out = [`# ${record.title || "Untitled"}`, ""];
  if (record.author) out.push(`*${record.author}*`, "");
  if (citation) out.push(`**Citation (${citation.style}):** ${citation.text}`, "");
  const chs = new Set([...Object.keys(summaries).map(Number), ...highlights.map((x) => x.ch || 0)]);
  const order = [...chs].sort((a, b) => a - b);
  if (order.length) out.push("## Chapter by chapter", "");
  for (const ch of order) {
    const s = summaries[ch];
    const hl = highlights.filter((x) => (x.ch || 0) === ch).sort((a, b) => a.start - b.start);
    const title = (s && s.title) || (hl[0] && hl[0].chTitle) || `Section ${ch + 1}`;
    out.push(`### ${title}`, "");
    if (s && s.text.trim()) out.push("**Summary.** " + s.text.trim().replace(/\n{2,}/g, "\n\n"), "");
    for (const x of hl) { out.push("> " + x.text.replace(/\n+/g, " ").trim()); if (x.note) out.push("", "- " + x.note.replace(/\n+/g, " ")); out.push(""); }
  }
  if (vocab.length) {
    out.push("## Vocabulary", "");
    for (const v of vocab) out.push(`- **${v.word}**${v.def ? " — " + v.def.replace(/\n+/g, " ") : ""}${v.context ? ` _(“${v.context.replace(/\n+/g, " ").slice(0, 160)}”)_` : ""}`);
    out.push("");
  }
  const notes = pageNotes.filter((b) => b && b.note && String(b.note).trim());
  if (notes.length) {
    out.push("## Page notes", "");
    for (const b of [...notes].sort((a, c) => a.ch - c.ch || (a.off || 0) - (c.off || 0))) out.push(`- **${b.chTitle || "Section " + (b.ch + 1)}${b.pct ? ` (${Math.floor(b.pct * 100)}%)` : ""}** — ${String(b.note).replace(/\n+/g, " ")}`);
    out.push("");
  }
  if (audioMarks.length) out.push(audioMarksMarkdown(audioMarks));
  out.push(`---`, `Study guide made with FreeBooks on ${date.toISOString().slice(0, 10)}.`);
  return out.join("\n");
}
export function studyGuideHtml(guide = {}) {
  const md = studyGuideMarkdown(guide);
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>").replace(/_\((.+?)\)_/g, "<em>($1)</em>");
  const body = md.split("\n").map((l) => {
    if (/^### /.test(l)) return `<h3>${inline(l.slice(4))}</h3>`;
    if (/^## /.test(l)) return `<h2>${inline(l.slice(3))}</h2>`;
    if (/^# /.test(l)) return `<h1>${inline(l.slice(2))}</h1>`;
    if (/^> /.test(l)) return `<blockquote>${inline(l.slice(2))}</blockquote>`;
    if (/^- /.test(l)) return `<li>${inline(l.slice(2))}</li>`;
    if (l === "---") return "<hr>";
    return l.trim() ? `<p>${inline(l)}</p>` : "";
  }).join("\n").replace(/(<li>[\s\S]*?<\/li>)(?!\n<li>)/g, "$1").replace(/((?:<li>.*<\/li>\n?)+)/g, "<ul>$1</ul>");
  const r = guide.record || {};
  return `<!doctype html><html lang="${esc(r.lang || "en")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(r.title || "Study guide")} - study guide</title>
<style>body{font:17px/1.6 Georgia,"Iowan Old Style",serif;max-width:740px;margin:40px auto;padding:0 20px;color:#222;background:#fff}h2,h3{font-family:system-ui,sans-serif}h2{border-bottom:2px solid #ddd;padding-bottom:4px;margin-top:2em}h3{color:#7a5230}blockquote{margin:.8em 0;padding:.1em 0 .1em 1em;border-left:4px solid #e9c46a;color:#333}li{margin:.3em 0}hr{border:0;border-top:1px solid #ddd;margin:2em 0 .5em}@media print{body{margin:0}}</style></head><body>
${body}
</body></html>`;
}

// Calendar file (iCalendar) with one all-day event per club meeting.
export function clubIcs(club = {}, stamp = new Date()) {
  const icsEsc = (s) => String(s ?? "").replace(/[\;,]/g, (c) => "\\" + c).replace(/\r?\n/g, "\n");
  const fold = (l) => { const out = []; while (l.length > 74) { out.push(l.slice(0, 74)); l = " " + l.slice(74); } out.push(l); return out.join("\r\n"); };
  const dt = (d) => d.replace(/-/g, "");
  const next = (d) => { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() + 1); return ymd(x).replace(/-/g, ""); };
  const st = stamp.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FreeBooks//Book club//EN", "CALSCALE:GREGORIAN"];
  (club.sessions || []).forEach((s, i) => {
    lines.push("BEGIN:VEVENT", `UID:${(club.id || "club")}-${i}@freebooks`, `DTSTAMP:${st}`, `DTSTART;VALUE=DATE:${dt(s.date)}`, `DTEND;VALUE=DATE:${next(s.date)}`,
      fold(`SUMMARY:${icsEsc(`${club.name || "Book club"}: meeting ${i + 1}`)}`),
      fold(`DESCRIPTION:${icsEsc(`${(club.book || {}).title || ""}\nRead: ${s.label}${(s.q || []).length ? "\n\nQuestions:\n- " + s.q.join("\n- ") : ""}`)}`), "END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

/* ===================================================== round 5: quality */
// Publisher inline styles: only a few typographic properties are kept, and
// values that break paginated columns are dropped (nowrap/pre lines that run
// off the page, -9999px "image replacement" indents, huge margins).
const KEEP_STYLE = /^(text-align|font-style|font-weight|font-variant|text-decoration|text-indent|margin-left|padding-left|vertical-align|text-transform|white-space)$/;
// A CSS length in rough "em" (16px = 1em, 12pt = 1em; % of a ~35em column). null when it isn't a plain length.
export function lengthEm(v = "") {
  const m = /^(-?\d*\.?\d+)\s*(px|em|rem|pt|%|ex|ch|vw|cm|mm|in)?$/i.exec(String(v).trim());
  if (!m) return /^(0|auto|inherit|initial|normal)$/i.test(String(v).trim()) ? 0 : null;
  const n = +m[1], u = (m[2] || "px").toLowerCase();
  return u === "px" ? n / 16 : u === "pt" ? n / 12 : u === "%" ? n * 0.35 : u === "ex" || u === "ch" ? n / 2 : u === "vw" ? n * 0.25 : u === "cm" ? n * 2.36 : u === "mm" ? n * 0.236 : u === "in" ? n * 6 : n;
}
export function cleanStyle(style = "") {
  const out = [];
  for (const d of String(style).split(";")) {
    const i = d.indexOf(":");
    if (i < 0) continue;
    const prop = d.slice(0, i).trim().toLowerCase(), val = d.slice(i + 1).trim().replace(/\s*!important$/i, "");
    if (!KEEP_STYLE.test(prop) || !val || /url\(|expression|javascript:/i.test(val)) continue;
    if (prop === "white-space") {
      const v = val.toLowerCase();
      if (v === "pre" || v === "pre-wrap" || v === "break-spaces") out.push("white-space:pre-wrap");
      else if (v === "pre-line") out.push("white-space:pre-line");
      continue; // nowrap / normal: dropped
    }
    if (prop === "text-indent" || prop === "margin-left" || prop === "padding-left") {
      const em = lengthEm(val);
      if (em == null) continue;
      if (prop === "text-indent" ? em < -4 || em > 6 : em < 0 || em > 8) continue;
    }
    out.push(prop + ":" + val);
  }
  return out.join(";");
}

// Right-to-left scripts (Arabic, Hebrew, Persian, Urdu, Yiddish, Pashto, ...).
export const isRtlLang = (lang = "") => /^(ar|he|iw|fa|ur|yi|ji|ps|sd|ckb|dv|syr|ug|arc|nqo)(\b|[-_])/i.test(String(lang).trim());
// What an EPUB package says about its layout and page direction (regex, no DOM needed).
export function packageInfo(opf = "") {
  const fixed = /rendition:layout["']?\s*>\s*pre-paginated/i.test(opf) || /<meta[^>]+name=["']fixed-layout["'][^>]+content=["']true/i.test(opf) || /<meta[^>]+property=["']rendition:layout["'][^>]*content=["']pre-paginated/i.test(opf);
  const ppd = /<spine[^>]*page-progression-direction=["'](rtl|ltr)["']/i.exec(opf);
  return { fixed, rtl: ppd ? ppd[1].toLowerCase() === "rtl" : null };
}

// Highlights are character offsets into a chapter's text plus the quoted
// text. If the chapter text changed (another edition of the file, different
// cleaning), find the quote again nearest to where it was. Returns the range
// to use ({ start, end, moved }), or null when the quote can't be found (the
// caller keeps the old offsets then).
const squash = (s) => String(s || "").replace(/\s+/g, "");
function isSubseq(needle, hay) {
  let j = 0;
  for (let i = 0; i < hay.length && j < needle.length; i++) if (hay[i] === needle[j]) j++;
  return j === needle.length;
}
export function reanchor(chText = "", hl = {}) {
  const want = squash(hl.text).slice(0, 3000);
  const start = hl.start | 0, end = Math.max(start, hl.end | 0);
  if (!want) return { start, end, moved: false };
  const here = squash(chText.slice(start, end));
  // Same text (selection strings drop hidden page numbers: allow extra characters in the book).
  if (here.startsWith(want) || here === want || (here.length <= want.length * 1.3 + 20 && isSubseq(want, here))) return { start, end, moved: false };
  // Map squashed positions back to the real text.
  const pos = [];
  let flat = "";
  for (let i = 0; i < chText.length; i++) if (!/\s/.test(chText[i])) { flat += chText[i]; pos.push(i); }
  let best = -1, bestD = Infinity;
  for (let p = flat.indexOf(want); p >= 0; p = flat.indexOf(want, p + 1)) {
    const d = Math.abs(pos[p] - start);
    if (d < bestD) { best = p; bestD = d; }
  }
  if (best < 0) return null;
  const s = pos[best], e = pos[best + want.length - 1] + 1;
  const full = squash(hl.text).length > want.length ? Math.min(chText.length, s + (end - start)) : e;
  return { start: s, end: Math.max(e, full), moved: true };
}

// Windowed (virtual) grid: which items to render for a scroll position.
// top = where the list starts inside the scroller, rowH = row height incl. gap.
export function gridWindow({ scrollTop = 0, viewH = 800, top = 0, rowH = 300, cols = 1, count = 0, overscan = 3 } = {}) {
  cols = Math.max(1, cols | 0);
  const rows = Math.ceil(count / cols);
  if (!count || rowH <= 0) return { start: 0, end: 0, firstRow: 0, rows };
  const y = scrollTop - top;
  const firstRow = Math.max(0, Math.min(rows - 1, Math.floor(y / rowH) - overscan));
  const lastRow = Math.max(firstRow + 1, Math.min(rows, Math.ceil((y + viewH) / rowH) + overscan));
  return { start: firstRow * cols, end: Math.min(count, lastRow * cols), firstRow, rows };
}

// Library search: one folded haystack per book, built once; every word typed must match.
export const fold = (s = "") => String(s).normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase();
export function bookHaystack(b = {}) {
  return fold([b.title, b.author, (b.tags || []).join(" "), (b.series || {}).name, b.lang, b.publisher, b.translator, (b.subjects || []).join(" ")].filter(Boolean).join(" \u0001 "));
}
export function filterBooks(list = [], query = "", hay = bookHaystack) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((b) => { const s = hay(b); return words.every((w) => s.includes(w)); });
}
// Library chip counts in one pass (statuses, downloaded, own files, tags, shelves).
export function libraryCounts(books = []) {
  const c = { all: books.length, reading: 0, want: 0, finished: 0, dnf: 0, downloaded: 0, mine: 0, tags: new Map(), shelves: new Map() };
  for (const b of books) {
    if (b.status && c[b.status] != null && b.status !== "all") c[b.status]++;
    if (b.downloaded) c.downloaded++;
    if (b.source && b.source.kind === "local") c.mine++;
    for (const t of b.tags || []) c.tags.set(t, (c.tags.get(t) || 0) + 1);
    for (const s of b.shelves || []) c.shelves.set(s, (c.shelves.get(s) || 0) + 1);
  }
  return c;
}

// Storage full? (IndexedDB / Cache quota errors differ between browsers.)
export function isQuotaError(e) {
  if (!e) return false;
  const n = e.name || (e.inner && e.inner.name) || "";
  return n === "QuotaExceededError" || n === "NS_ERROR_DOM_QUOTA_REACHED" || e.code === 22 || e.code === 1014 || /quota|disk is full|storage is full|not enough (storage|space)/i.test(String(e.message || ""));
}
// A short, actionable message for a network failure.
export function netMessage(e, online = true) {
  if (!online) return "You're offline. Books you've downloaded still open from your library.";
  const m = String((e && e.message) || e || "");
  if (/failed to fetch|networkerror|load failed|network request failed|err_internet|timed? ?out|timeout|aborted/i.test(m)) return "Couldn't reach the server. Check your connection and try again.";
  return m || "Something went wrong.";
}

// Reader links carry a one-off position (?ch=&off=, ?q=, ?listen=); once
// used it's removed, so reloading the page resumes where you are now.
export function stripReadQuery(hash = "") {
  const i = hash.indexOf("?");
  if (i < 0) return hash;
  const qs = new URLSearchParams(hash.slice(i + 1));
  for (const k of ["ch", "off", "q", "listen"]) qs.delete(k);
  const rest = qs.toString();
  return hash.slice(0, i) + (rest ? "?" + rest : "");
}
// Reader announcements for screen readers (page turns are terse, chapters say their title).
export function pageAnnouncement({ page = 0, pages = 1, chTitle = "", chapterChanged = false, pct = 0, mode = "paged" } = {}) {
  const where = mode === "paged" ? `Page ${page + 1} of ${pages}` : `${Math.floor(pct * 100)}% through the book`;
  return chapterChanged ? `${chTitle}. ${where}.` : `${where}.`;
}
// Right-to-left books turn the other way: the left side goes forward.
export const flipForRtl = (act, rtl) => (!rtl ? act : act === "next" ? "prev" : act === "prev" ? "next" : act);

// Highlights of one book as Markdown (also used by the library's export).
// opts.byColor: sections per highlight colour (named by opts.labels / opts.colors) instead of per chapter.
export function highlightsMarkdown(record = {}, hls = [], opts = {}) {
  const lines = [`# ${record.title}`, record.author ? `*${record.author}*` : "", "", `Highlights and notes exported from FreeBooks on ${new Date().toLocaleDateString()}.`, ""];
  if (opts.byColor) {
    for (const g of groupByColor(hls, opts.colors || [], opts.labels || {})) {
      lines.push(`## ${g.label}`, "");
      for (const x of g.items) {
        lines.push(...x.text.split("\n").map((l) => "> " + l), "", `*${x.chTitle || "Section " + (x.ch + 1)}*`, "");
        if (x.note) lines.push(x.note, "");
      }
    }
    return lines.join("\n");
  }
  let last = null;
  for (const x of [...hls].sort((a, b) => a.ch - b.ch || a.start - b.start)) {
    if (x.chTitle !== last) { lines.push(`## ${x.chTitle || "Section " + (x.ch + 1)}`, ""); last = x.chTitle; }
    lines.push(...x.text.split("\n").map((l) => "> " + l), "");
    if (x.note) lines.push(x.note, "");
  }
  return lines.join("\n");
}

/* ============================================================ round 6 */
// Per-chapter reading time: chapters we've laid out have exact word counts; the
// rest are estimated from their size with the book's own words-per-byte ratio.
// sizes: [bytes per chapter], known: Map|object chapter -> words. Returns
// [{ words, min, exact }] with minutes at `wpm` words a minute.
export function chapterMinutes(sizes = [], known = new Map(), wpm = 230) {
  const get = (i) => (known instanceof Map ? known.get(i) : known[i]);
  let w = 0, sz = 0;
  sizes.forEach((s, i) => { const n = get(i); if (n != null && s > 0) { w += n; sz += s; } });
  const ratio = sz ? w / sz : 0.16; // ~6 bytes of XHTML per word when nothing is known yet
  const rate = Math.max(30, wpm || 230);
  return sizes.map((s, i) => {
    const n = get(i);
    const words = n != null ? n : Math.round((s || 0) * ratio);
    return { words, min: words / rate, exact: n != null };
  });
}
// "≈ 12 min", "< 1 min", "1 h 05 min".
export function minutesLabel(min = 0) {
  if (!(min > 0)) return "";
  if (min < 1) return "< 1 min";
  const m = Math.round(min);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
}
// Your own pace in one chapter, from the time spent in it: words a minute, or null if too little to tell.
export function chapterPace(words = 0, sec = 0) {
  if (!(sec >= 60) || !(words > 0)) return null;
  const wpm = Math.round(words / (sec / 60));
  return wpm >= 30 && wpm <= 2000 ? wpm : null;
}

// "Finish by" reading planner. Everything is fractions of the book (0..1).
// pctAtDayStart: where you were when today began; pct: where you are now;
// daysLeft: days until the target date, counting today (>= 1).
export function daysUntil(target, today = new Date()) {
  const t = typeof target === "string" ? new Date(target + "T00:00:00") : new Date(target);
  const a = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const b = new Date(t.getFullYear(), t.getMonth(), t.getDate());
  return Math.round((b - a) / 86400000) + 1;
}
export function finishPlan({ pctAtDayStart = 0, pct = 0, daysLeft = 1, totalWords = 0, wpm = 230 } = {}) {
  const left = Math.max(0, 1 - pctAtDayStart);
  if (daysLeft < 1) return { overdue: true, done: pct >= 0.999, dailyPct: left, todayLeftPct: Math.max(0, 1 - pct), dailyMin: 0, todayLeftMin: 0 };
  const dailyPct = left / daysLeft;
  const todayLeftPct = Math.max(0, pctAtDayStart + dailyPct - pct);
  const toMin = (f) => (totalWords > 0 ? (f * totalWords) / Math.max(30, wpm) : 0);
  return { overdue: false, done: pct >= 0.999, dailyPct, todayLeftPct, dailyMin: toMin(dailyPct), todayLeftMin: toMin(todayLeftPct), onTrack: todayLeftPct <= 0.0005 };
}

// Per-book typography: only these settings can be kept for one book; the rest
// (night shift, tap zones, e-ink...) stay the same for every book.
export const BOOK_PREF_KEYS = ["font", "size", "line", "margin", "justify", "hyphens", "paraSpace", "bold", "ls", "ws", "width", "theme", "customBg", "customFg", "spread", "mode"];
export function mergeBookPrefs(global = {}, override = null) {
  if (!override) return { ...global };
  const out = { ...global };
  for (const k of BOOK_PREF_KEYS) if (override[k] !== undefined) out[k] = override[k];
  return out;
}
export function pickBookPrefs(prefs = {}) {
  const o = {};
  for (const k of BOOK_PREF_KEYS) if (prefs[k] !== undefined) o[k] = prefs[k];
  return o;
}

// Your own tap zones: a 3x3 grid read left-to-right, top-to-bottom, each cell
// "p" (back), "n" (forward) or "m" (menu).
export const TAP_GRID_DEFAULT = "pmnpmnpmn";
export function tapGridAction(x, y, grid = TAP_GRID_DEFAULT) {
  const g = /^[pnm]{9}$/.test(grid || "") ? grid : TAP_GRID_DEFAULT;
  const col = Math.min(2, Math.max(0, Math.floor(x * 3))), row = Math.min(2, Math.max(0, Math.floor(y * 3)));
  return { p: "prev", n: "next", m: "menu" }[g[row * 3 + col]];
}
export const cycleTap = (c) => ({ p: "m", m: "n", n: "p" })[c] || "m";

// Library "stack series": every series becomes one tile (the next book to read,
// or the first), keeping the position of its earliest member in the list.
export function stackSeries(list = []) {
  const groups = new Map();
  for (const b of list) if (b.series && b.series.name) { const k = b.series.name.toLowerCase(); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b); }
  const out = [], seen = new Set();
  for (const b of list) {
    const k = b.series && b.series.name ? b.series.name.toLowerCase() : null;
    const g = k ? groups.get(k) : null;
    if (!g || g.length < 2) { out.push(b); continue; }
    if (seen.has(k)) continue;
    seen.add(k);
    const ordered = [...g].sort((a, c) => (a.series.n ?? 999) - (c.series.n ?? 999));
    const lead = ordered.find((x) => x.status !== "finished") || ordered[0];
    out.push({ ...lead, _stack: { name: lead.series.name, count: g.length, done: g.filter((x) => x.status === "finished").length } });
  }
  return out;
}

// Chapter boundaries for the position slider, as fractions (0..1, the start of
// each chapter after the first). Too many to see apart: none.
export function chapterTicks(weights = [], max = 150) {
  const total = weights.reduce((a, b) => a + (b || 0), 0);
  if (!total || weights.length < 2 || weights.length > max) return [];
  const out = [];
  let acc = 0;
  for (let i = 0; i < weights.length - 1; i++) { acc += weights[i] || 0; out.push(acc / total); }
  return out;
}

// Small least-recently-used cache in a plain object (definitions kept for offline look-ups).
export function lruPut(cache = {}, key, value, max = 400) {
  const out = { ...cache };
  delete out[key];
  const t = Math.max(Date.now(), ...Object.values(out).map((x) => (x && x.t ? x.t + 1 : 0)));
  out[key] = { v: value, t };
  const keys = Object.keys(out);
  if (keys.length > max) keys.sort((a, b) => out[a].t - out[b].t).slice(0, keys.length - max).forEach((k) => delete out[k]);
  return out;
}
export const lruGet = (cache = {}, key) => (cache[key] ? cache[key].v : undefined);

// Jump history inside a book (links, contents, search, the slider): back and forward.
export function jumpPush(h = { back: [], fwd: [] }, pos, max = 50) {
  const last = h.back[h.back.length - 1];
  if (last && last.ch === pos.ch && Math.abs(last.off - pos.off) < 3) return h;
  return { back: [...h.back, pos].slice(-max), fwd: [] };
}
export function jumpBack(h = { back: [], fwd: [] }, here) {
  if (!h.back.length) return { h, to: null };
  const to = h.back[h.back.length - 1];
  return { h: { back: h.back.slice(0, -1), fwd: [...h.fwd, here] }, to };
}
export function jumpForward(h = { back: [], fwd: [] }, here) {
  if (!h.fwd.length) return { h, to: null };
  const to = h.fwd[h.fwd.length - 1];
  return { h: { back: [...h.back, here], fwd: h.fwd.slice(0, -1) }, to };
}

/* ============================================================ round 7 */
// Read-aloud settings for one book: its own voice / speed when it has them,
// the app-wide ones otherwise. own: { voice, rate } | null.
export function ttsFor(global = {}, own = null) {
  const rate = (r) => (Number.isFinite(+r) && +r > 0 ? Math.min(3, Math.max(0.5, +r)) : null);
  const g = { voice: global.voice || "", rate: rate(global.rate) || 1 };
  if (!own) return { ...g, own: false };
  return { voice: own.voice != null && own.voice !== "" ? own.voice : g.voice, rate: rate(own.rate) || g.rate, own: true };
}

// Reading streak calendar. stats: { "YYYY-MM-DD": { sec, pages, books } }.
// A day counts when at least `min` seconds were read. `rest` days a week
// (Monday to Sunday) may be skipped without breaking a streak; they show as
// rest days and don't add to its length. Today not read yet never breaks it.
const dayKey = (d) => ymd(d);
const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12); return x; };
const parseDay = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d, 12); };
const mondayOf = (d) => dayKey(addDays(d, -((d.getDay() + 6) % 7)));
export function streakDays(stats = {}, { today = new Date(), min = 60, rest = 0 } = {}) {
  const read = (k) => ((stats[k] && stats[k].sec) || 0) >= min;
  const keys = Object.keys(stats).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && read(k)).sort();
  const t = dayKey(today);
  const out = new Map(); // key -> { read, rest, run } (run = streak length on that day)
  if (!keys.length) return { days: out, current: 0, best: 0 };
  let d = parseDay(keys[0]);
  const end = parseDay(t);
  let run = 0, best = 0, pendingRest = [];
  const used = new Map(); // monday -> rest days used
  while (d <= end) {
    const k = dayKey(d);
    if (read(k)) {
      for (const r of pendingRest) out.set(r, { read: false, rest: true, run });
      pendingRest = [];
      run++; best = Math.max(best, run);
      out.set(k, { read: true, rest: false, run });
    } else if (k === t) {
      // Today isn't over: no break yet.
    } else {
      const wk = mondayOf(d);
      if (run > 0 && (used.get(wk) || 0) < rest) { used.set(wk, (used.get(wk) || 0) + 1); pendingRest.push(k); }
      else { run = 0; pendingRest = []; }
    }
    d = addDays(d, 1);
  }
  // Rest days only count once the streak goes on after them, or when the streak is still alive.
  for (const r of pendingRest) out.set(r, { read: false, rest: true, run });
  return { days: out, current: run, best };
}
// One month as weeks of 7 cells (Monday first). Cells outside the month are
// still filled (inMonth false) so the grid is always whole weeks.
export function streakCalendar(stats = {}, { year, month, today = new Date(), min = 60, rest = 0, weekStart = 1 } = {}) {
  const y = year ?? today.getFullYear(), m = month ?? today.getMonth();
  const s = streakDays(stats, { today, min, rest });
  const first = new Date(y, m, 1, 12);
  const lead = (first.getDay() - weekStart + 7) % 7;
  let d = addDays(first, -lead);
  const t = dayKey(today);
  const weeks = [];
  let monthSec = 0, daysRead = 0, monthPages = 0;
  do {
    const week = [];
    for (let i = 0; i < 7; i++) {
      const k = dayKey(d);
      const st = stats[k] || {};
      const info = s.days.get(k) || { read: false, rest: false, run: 0 };
      const inMonth = d.getMonth() === m;
      if (inMonth) { monthSec += st.sec || 0; monthPages += st.pages || 0; if (info.read) daysRead++; }
      week.push({ key: k, day: d.getDate(), inMonth, sec: st.sec || 0, pages: st.pages || 0, books: Object.keys(st.books || {}).length, read: info.read, rest: info.rest, run: info.run, today: k === t, future: k > t });
      d = addDays(d, 1);
    }
    weeks.push(week);
  } while (d.getMonth() === m && d.getFullYear() === y);
  // Joined runs: a cell links to the next one when both are part of the same streak.
  const flat = weeks.flat();
  flat.forEach((c, i) => { const n = flat[i + 1]; c.joinNext = !!(n && (c.read || c.rest) && (n.read || n.rest)); });
  return { year: y, month: m, weeks, current: s.current, best: s.best, daysRead, monthSec, monthPages };
}

// Book-club packet: one small file with the club plan, chosen highlights and
// questions, passed around by hand (mail, chat, a USB stick). No server.
export const PACKET_KIND = "freebooks-club-packet";
// Packets come from other people: biggest file accepted, known colours only, web links only over https.
export const PACKET_MAX = 3e6;
const HL_COLOR = /^(yellow|green|blue|pink|purple|orange)$/;
const arr = (x) => (Array.isArray(x) ? x : []);
const clip = (s, n) => String(s ?? "").replace(/\u0000/g, "").slice(0, n);
export function makeClubPacket({ club = {}, highlights = [], questions = [], note = "", by = "", date = new Date() } = {}) {
  return {
    kind: PACKET_KIND, version: 1, made: date.toISOString(),
    by: clip(by, 80), note: clip(note, 2000),
    club: { name: clip(club.name, 120), book: { title: clip((club.book || {}).title, 300), author: clip((club.book || {}).author, 200), key: clip((club.book || {}).key, 120), url: /^https:\/\//i.test(String((club.book || {}).url || "")) ? clip(club.book.url, 500) : "" },
      sessions: arr(club.sessions).slice(0, 60).map((s) => ({ date: clip(s.date, 10), label: clip(s.label, 200), from: s.from | 0, to: s.to | 0, q: arr(s.q).slice(0, 12).map((x) => clip(x, 500)) })) },
    questions: questions.map((q) => clip(q, 500).trim()).filter(Boolean).slice(0, 40),
    highlights: highlights.slice(0, 300).map((x) => ({ text: clip(x.text, 4000), note: clip(x.note, 2000), ch: x.ch | 0, chTitle: clip(x.chTitle, 200), start: x.start | 0, end: x.end | 0, color: HL_COLOR.test(x.color) ? x.color : "yellow" })),
  };
}
// Validates a packet read from a file: throws a readable error, returns a clean copy.
export function parseClubPacket(text) {
  let p;
  if (typeof text === "string" && text.length > PACKET_MAX) throw new Error("That file is too big to be a club packet.");
  try { p = typeof text === "string" ? JSON.parse(text) : text; } catch { throw new Error("That file isn't a FreeBooks club packet."); }
  if (!p || p.kind !== PACKET_KIND) throw new Error("That file isn't a FreeBooks club packet.");
  if (+p.version > 1) throw new Error("This packet was made by a newer FreeBooks. Update the app and try again.");
  const c = p.club || {};
  if (!c.book || !c.book.title) throw new Error("This packet has no book in it.");
  const okDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d);
  const clean = makeClubPacket({ club: { ...c, sessions: (Array.isArray(c.sessions) ? c.sessions : []).filter((s) => s && okDate(s.date)) }, highlights: (Array.isArray(p.highlights) ? p.highlights : []).filter((x) => x && typeof x.text === "string" && x.text.trim()),
    questions: Array.isArray(p.questions) ? p.questions.filter((q) => typeof q === "string") : [], note: p.note, by: p.by, date: new Date(Date.parse(p.made) || Date.now()) });
  clean.made = p.made && !isNaN(Date.parse(p.made)) ? new Date(p.made).toISOString() : clean.made;
  return clean;
}
// Packet as Markdown (to print or read without the app).
export function clubPacketMarkdown(p) {
  const out = [`# ${p.club.name || "Book club"}`, "", `**${p.club.book.title}**${p.club.book.author ? " by " + p.club.book.author : ""}`, ""];
  if (p.by) out.push(`From ${p.by}, ${p.made.slice(0, 10)}`, "");
  if (p.note) out.push(p.note, "");
  if (p.club.sessions.length) { out.push("## Schedule", ""); for (const s of p.club.sessions) out.push(`- ${s.date}: ${s.label}`); out.push(""); }
  if (p.questions.length) { out.push("## Discussion questions", ""); p.questions.forEach((q, i) => out.push(`${i + 1}. ${q}`)); out.push(""); }
  if (p.highlights.length) {
    out.push("## Highlights", "");
    let last = null;
    for (const x of [...p.highlights].sort((a, b) => a.ch - b.ch || a.start - b.start)) {
      if (x.chTitle !== last) { out.push(`### ${x.chTitle || "Section " + (x.ch + 1)}`, ""); last = x.chTitle; }
      out.push("> " + x.text.replace(/\n+/g, " ").trim(), "");
      if (x.note) out.push("- " + x.note.replace(/\n+/g, " "), "");
    }
  }
  return out.join("\n");
}

// Readability of a text sample (calibrated for English; other languages get
// the sentence and word measures only). Syllables are estimated from vowel groups.
export function syllables(word) {
  let w = String(word).toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const m = w.match(/[aeiouy]+/g);
  return Math.max(1, m ? m.length : 1);
}
export function readability(text = "", { lang = "en" } = {}) {
  const t = String(text).replace(/\s+/g, " ").trim();
  const words = t.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [];
  const sentences = Math.max(1, (t.match(/[.!?…]+(?=\s|["”’)\]]|$)/g) || []).length);
  const n = words.length;
  if (n < 30) return null;
  const en = /^en/i.test(lang || "en");
  const syl = en ? words.reduce((s, w) => s + syllables(w), 0) : 0;
  const unique = new Set(words.map((w) => w.toLowerCase())).size;
  const long = words.filter((w) => w.length >= 7).length;
  const wps = n / sentences;
  // Text with almost no sentence marks (verse, lists, generated text) can't be scored reliably.
  const out = { words: n, sentences, wordsPerSentence: Math.round(wps * 10) / 10, longWords: Math.round((long / n) * 100), variety: Math.round((unique / Math.sqrt(2 * n)) * 10) / 10, english: en, unreliable: wps > 60 };
  if (en) {
    const spw = syl / n;
    out.ease = Math.round(Math.max(0, Math.min(100, 206.835 - 1.015 * wps - 84.6 * spw)));
    out.grade = Math.round(Math.min(20, Math.max(0, 0.39 * wps + 11.8 * spw - 15.59)) * 10) / 10;
    out.level = out.ease >= 80 ? "Easy" : out.ease >= 65 ? "Fairly easy" : out.ease >= 50 ? "Standard" : out.ease >= 30 ? "Fairly difficult" : "Difficult";
  } else {
    // LIX works across many European languages: words per sentence + % of long words.
    out.lix = Math.round(wps + out.longWords);
    out.level = out.lix < 30 ? "Easy" : out.lix < 40 ? "Fairly easy" : out.lix < 50 ? "Standard" : out.lix < 60 ? "Fairly difficult" : "Difficult";
  }
  return out;
}

// PDF colour modes (a CSS filter on the PDF frame: the built-in viewer can't be styled).
export const PDF_MODES = [["normal", "Normal"], ["night", "Night (inverted)"], ["sepia", "Sepia"], ["dim", "Dimmed"], ["contrast", "High contrast"]];
export function pdfFilter(mode) {
  return { night: "invert(0.92) hue-rotate(180deg) contrast(0.95)", sepia: "sepia(0.55) brightness(0.96) contrast(0.95)", dim: "brightness(0.72)", contrast: "grayscale(1) contrast(1.6)" }[mode] || "none";
}

// Highlight colour meanings ("yellow = important"), set by the reader.
export function colorLabel(key, labels = {}, colors = []) {
  const own = labels && typeof labels[key] === "string" ? labels[key].trim() : "";
  if (own) return own;
  const c = colors.find((x) => x[0] === key);
  return c ? c[1] : key || "";
}
// Highlights grouped by colour (in the order of `colors`), for exports.
export function groupByColor(hls = [], colors = [], labels = {}) {
  const order = colors.map((c) => c[0]);
  const groups = new Map();
  for (const x of hls) { const k = x.color || "yellow"; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
  return [...groups.entries()].sort((a, b) => (order.indexOf(a[0]) + 1 || 99) - (order.indexOf(b[0]) + 1 || 99))
    .map(([color, items]) => ({ color, label: colorLabel(color, labels, colors), items: items.sort((a, b) => a.ch - b.ch || a.start - b.start) }));
}

// Audiobook bookmarks as Markdown lines (for the study guide and export).
export function audioMarksMarkdown(marks = [], title = "") {
  if (!marks.length) return "";
  const t = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); };
  const out = [`## Audiobook bookmarks${title ? " — " + title : ""}`, ""];
  for (const m of [...marks].sort((a, b) => a.track - b.track || a.time - b.time)) out.push(`- **${m.trackTitle || "Track " + (m.track + 1)} · ${t(m.time)}**${m.note ? " — " + String(m.note).replace(/\n+/g, " ") : ""}`);
  out.push("");
  return out.join("\n");
}
