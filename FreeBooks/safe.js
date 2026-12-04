// FreeBooks: records that come back from storage are checked before the app
// uses them. Pure (no DOM), so tests/restore.test.mjs runs it in node.
//
// Everything the app stores can come back from a restored backup file, which
// may have been edited by hand. core's h() runs no stored markup, but it reads
// a plain object as attributes: h("span", book.title) with a restored title of
// { style: "background:url(https://…)" } would make the device fetch that URL,
// and a reader colour of "url(https://…)" would do the same through a CSS
// custom property. So, when records are read:
//   - text fields are strings (numbers become strings), capped;
//   - numbers are finite and clamped (anything else falls back);
//   - colours are #hex or one of the highlight colour names;
//   - web links are http(s) only;
//   - cover pictures load (without a tap) only from the catalogues' own image
//     hosts, and download links only point at the catalogue they came from;
//   - lists and maps are capped.
// Fields this file doesn't know about are kept when they're plain values (and
// bounded when they aren't), so a newer version's data isn't thrown away.

const CTRL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/g;
const isObj = (v) => v != null && typeof v === "object" && !Array.isArray(v);

/* ------------------------------------------------------------ primitives */

// A string: strings and finite numbers only (else fallback), control and
// bidi-override characters removed, capped.
export function text(v, max = 500, fallback = "") {
  if (typeof v === "number") v = Number.isFinite(v) ? String(v) : "";
  if (typeof v !== "string") return fallback;
  const s = v.length > max * 2 + 64 ? v.slice(0, max * 2 + 64) : v;
  const out = s.replace(CTRL, "").slice(0, max);
  return out || fallback;
}
// Multi-line text (notes, reviews): keeps newlines and tabs.
export function longText(v, max = 20000, fallback = "") {
  if (typeof v === "number") v = Number.isFinite(v) ? String(v) : "";
  if (typeof v !== "string") return fallback;
  return v.slice(0, max).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "") || fallback;
}
// A finite number in [min, max] (numeric strings accepted); fallback otherwise.
export function num(v, min = -Infinity, max = Infinity, fallback = 0) {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/.test(v) ? +v : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
export const int = (v, min = 0, max = 1e9, fallback = 0) => { const n = num(v, min, max, NaN); return Number.isFinite(n) ? Math.round(n) : fallback; };
// A time stamp (ms since 1970) or fallback.
export const stamp = (v, fallback = undefined) => { const n = num(v, 0, 4102444800000, NaN); return Number.isFinite(n) ? n : fallback; };
export const bool = (v, fallback = false) => (typeof v === "boolean" ? v : fallback);
export const oneOf = (v, list, fallback = null) => (list.includes(v) ? v : fallback);

// "#rgb" / "#rrggbb" (/ with alpha) or fallback. Never a CSS function: url() in a
// colour would make the page fetch it.
export const hex = (v, fallback = "") => (typeof v === "string" && /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v.trim()) ? v.trim() : fallback);

// Highlight colours: the names the stylesheet knows.
export const HL_COLORS = ["yellow", "green", "blue", "pink", "purple", "orange"];
export const hlColor = (v) => oneOf(v, HL_COLORS, "yellow");

// An http(s) web address, or "". Never javascript:, data:, blob:, file: ...
// (Results are remembered: a big library checks the same few thousand addresses on every read.)
const seen = new Map();
const remember = (k, v) => { if (seen.size > 20000) seen.clear(); seen.set(k, v); return v; };
export function webUrl(v, max = 2000) {
  if (typeof v !== "string" || v.length > max) return "";
  const hit = seen.get(v);
  if (hit) return hit.href;
  const s = v.trim();
  if (!/^https?:\/\//i.test(s)) return "";
  try {
    const u = new URL(s);
    const ok = (u.protocol === "http:" || u.protocol === "https:") && u.hostname && !u.username && !u.password;
    return ok ? remember(v, { href: u.href, host: u.hostname.toLowerCase() }).href : "";
  } catch { return ""; }
}
const hostOf = (u) => { const w = webUrl(u); return w ? seen.get(u)?.host ?? new URL(w).hostname.toLowerCase() : ""; };
const onHost = (u, hosts) => { const h = hostOf(u); return !!h && hosts.some((x) => h === x || h.endsWith("." + x)); };

// Where library covers may load from without a tap: the catalogues FreeBooks
// itself uses. A restored record can't make the library fetch from anywhere else.
export const COVER_HOSTS = ["gutenberg.org", "archive.org", "openlibrary.org", "standardebooks.org", "wikimedia.org"];
export const coverSrc = (v) => { const u = webUrl(v); return u && u.startsWith("https://") && onHost(u, COVER_HOSTS) ? u : null; };

// Bounded copy of an unknown value: plain values pass (strings capped, numbers
// finite), arrays/objects are cut down in depth, length and key count.
export function bounded(v, depth = 3) {
  if (v == null || typeof v === "boolean") return v;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") return v.length > 20000 ? v.slice(0, 20000) : v;
  if (depth <= 0 || typeof v !== "object") return null;
  if (Array.isArray(v)) return v.slice(0, 500).map((x) => bounded(x, depth - 1));
  const out = {};
  let n = 0;
  for (const k of Object.keys(v)) {
    if (k === "__proto__" || ++n > 200) continue;
    out[k] = bounded(v[k], depth - 1);
  }
  return out;
}
// Copies the fields `shape` doesn't mention (bounded), then the checked ones.
function withRest(src, checked) {
  for (const k of Object.keys(src)) {
    if (k in checked || k === "__proto__") continue;
    const v = src[k];
    checked[k] = v === null || (typeof v !== "object" && typeof v !== "number" && (typeof v !== "string" || v.length <= 20000)) ? v : bounded(v, 2);
  }
  for (const k of Object.keys(checked)) if (checked[k] === undefined) delete checked[k];
  return checked;
}
const strList = (v, maxItems, maxLen) => (Array.isArray(v) ? v.slice(0, maxItems * 2).map((x) => text(x, maxLen)).filter(Boolean).slice(0, maxItems) : []);
const nullable = (v, f) => (v == null ? null : f(v));
const ID = 300;
const id = (v) => text(v, ID);

/* ------------------------------------------------------------ books */

export const FORMATS = ["epub", "txt", "html", "md", "fb2", "fb2z", "pdf", "cbz", "docx"];
export const STATUSES = ["want", "reading", "finished", "dnf"];

// Catalogue source of a library record. Download links are pinned to the
// catalogue they belong to, so "Download" can't fetch from an arbitrary host.
function normSource(s) {
  if (!isObj(s)) return { kind: "local" };
  const gid = int(s.gid, 1, 1e8, null);
  const slug = typeof s.slug === "string" && /^[a-z0-9][\w./-]{0,199}$/i.test(s.slug) && !s.slug.includes("..") ? s.slug : null;
  const ia = typeof s.ia === "string" && /^[\w.-]{1,120}$/.test(s.ia) ? s.ia : null;
  const epub = nullable(s.epub, (u) => { const w = webUrl(u); return w.startsWith("https://") && onHost(w, ["standardebooks.org"]) ? w : null; });
  let formats = null;
  if (isObj(s.formats)) {
    formats = {};
    for (const [k, u] of Object.entries(s.formats).slice(0, 20)) {
      const w = webUrl(u);
      if (/^[\w.+/;= -]{1,80}$/.test(k) && w && onHost(w, ["gutenberg.org"])) formats[k] = w;
    }
  }
  return withRest(s, {
    kind: text(s.kind, 40, "local"),
    id: typeof s.id === "number" ? int(s.id, 0, 1e12, 0) : text(s.id, ID),
    url: s.url == null ? undefined : webUrl(s.url) || null,
    page: s.page == null ? undefined : webUrl(s.page) || null,
    origin: s.origin == null ? undefined : text(s.origin, 40),
    gid: s.gid === undefined ? undefined : gid, slug: s.slug === undefined ? undefined : slug, ia: s.ia === undefined ? undefined : ia,
    epub: s.epub === undefined ? undefined : epub, formats: s.formats === undefined ? undefined : formats,
  });
}

// A library record, or null when it isn't one (no id).
export function normBook(b) {
  if (!isObj(b)) return null;
  const bid = id(b.id);
  if (!bid) return null;
  const series = isObj(b.series) && text(b.series.name, 300) ? { name: text(b.series.name, 300), n: nullable(b.series.n, (x) => num(x, -1e6, 1e6, null)) } : null;
  const year = typeof b.year === "number" ? (Number.isFinite(b.year) ? b.year : "") : text(b.year, 40);
  return withRest(b, {
    id: bid,
    title: text(b.title, 500, "Untitled"),
    author: text(b.author, 500),
    lang: typeof b.lang === "string" && /^[A-Za-z]{1,8}(?:[-_][A-Za-z0-9]{1,8}){0,4}$/.test(b.lang) ? b.lang : "",
    cover: coverSrc(b.cover),
    coverAlt: b.coverAlt === undefined ? undefined : coverSrc(b.coverAlt),
    hasCover: bool(b.hasCover), customCover: b.customCover === undefined ? undefined : bool(b.customCover),
    subjects: strList(b.subjects, 30, 200),
    source: normSource(b.source),
    format: oneOf(b.format, FORMATS, null),
    size: num(b.size, 0, 1e12, 0),
    downloaded: bool(b.downloaded),
    added: stamp(b.added, 0), updated: stamp(b.updated), lastOpened: stamp(b.lastOpened), finishedAt: stamp(b.finishedAt),
    reviewedAt: stamp(b.reviewedAt), downloadedAt: stamp(b.downloadedAt), edited: stamp(b.edited),
    status: oneOf(b.status, STATUSES, null),
    shelves: strList(b.shelves, 200, ID),
    readSec: num(b.readSec, 0, 1e9, 0),
    note: b.note === undefined ? undefined : longText(b.note, 2000),
    rating: b.rating == null ? undefined : num(b.rating, 0, 5, null),
    review: b.review === undefined ? undefined : longText(b.review, 20000),
    moods: b.moods === undefined ? undefined : strList(b.moods, 20, 40),
    pace: b.pace === undefined ? undefined : oneOf(b.pace, ["slow", "medium", "fast"], null),
    series: b.series === undefined ? undefined : series,
    profile: b.profile === undefined ? undefined : text(b.profile, 100, "main"),
    pages: b.pages === undefined ? undefined : int(b.pages, 0, 1e6, 0),
    chapters: b.chapters === undefined ? undefined : int(b.chapters, 0, 1e6, 0),
    weightTotal: b.weightTotal === undefined ? undefined : num(b.weightTotal, 0, 1e12, 0),
    rtl: b.rtl === undefined ? undefined : bool(b.rtl),
    tags: b.tags === undefined ? undefined : strList(b.tags, 100, 60),
    year: b.year === undefined ? undefined : year,
    publisher: b.publisher === undefined ? undefined : text(b.publisher, 300),
    translator: b.translator === undefined ? undefined : text(b.translator, 300),
    edition: b.edition === undefined ? undefined : text(b.edition, 300),
    apaTitle: b.apaTitle === undefined ? undefined : text(b.apaTitle, 500),
    citeUrl: b.citeUrl === undefined ? undefined : text(b.citeUrl, 2000),
    description: b.description === undefined ? undefined : longText(b.description, 20000),
    fileName: b.fileName === undefined ? undefined : text(b.fileName, 300),
  });
}

/* --------------------------------------------- highlights / notes / marks */

export function normHighlight(x) {
  if (!isObj(x)) return null;
  const hid = id(x.id), bookId = id(x.bookId);
  if (!hid || !bookId) return null;
  const start = int(x.start, 0, 1e9, 0);
  return withRest(x, {
    id: hid, bookId,
    ch: int(x.ch, -1, 1e6, 0), start, end: Math.max(start, int(x.end, 0, 1e9, start)),
    text: longText(x.text, 10000), color: hlColor(x.color), note: longText(x.note, 20000),
    created: stamp(x.created, 0), chTitle: text(x.chTitle, 300),
    imported: x.imported === undefined ? undefined : text(x.imported, 40),
    loc: x.loc == null ? undefined : num(x.loc, 0, 1e9, null), locEnd: x.locEnd == null ? undefined : num(x.locEnd, 0, 1e9, null),
  });
}
export function normBookmark(x) {
  if (!isObj(x)) return null;
  const mid = id(x.id), bookId = id(x.bookId);
  if (!mid || !bookId) return null;
  return withRest(x, {
    id: mid, bookId, ch: int(x.ch, -1, 1e6, 0), off: int(x.off, 0, 1e9, 0), pct: num(x.pct, 0, 1, 0),
    text: text(x.text, 1000), chTitle: text(x.chTitle, 300), note: x.note === undefined ? undefined : longText(x.note, 20000), created: stamp(x.created, 0),
  });
}
export function normShelf(s) {
  if (!isObj(s)) return null;
  const sid = id(s.id);
  if (!sid) return null;
  return withRest(s, { id: sid, name: text(s.name, 200, "Shelf"), created: stamp(s.created, 0) });
}

/* --------------------------------------------------- progress and stats */

export function normProgress(p) {
  if (!isObj(p)) return null;
  return withRest(p, {
    ch: int(p.ch, 0, 1e6, 0), off: int(p.off, 0, 1e9, 0), pct: num(p.pct, 0, 1, 0),
    chPct: p.chPct === undefined ? undefined : num(p.chPct, 0, 1, 0),
    chapters: p.chapters === undefined ? undefined : int(p.chapters, 0, 1e6, 0),
    updated: stamp(p.updated, 0), chTitle: p.chTitle === undefined ? undefined : text(p.chTitle, 300),
  });
}
export const DAY_KEY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
// One day of reading stats ({ sec, pages, words, books: { bookId: sec } }) or null.
export function normStatsDay(v) {
  if (!isObj(v)) return null;
  const books = {};
  if (isObj(v.books)) for (const [k, s] of Object.entries(v.books).slice(0, 500)) { const n = num(s, 0, 86400, NaN); if (k && k.length <= ID && k !== "__proto__" && Number.isFinite(n)) books[k] = n; }
  return { sec: num(v.sec, 0, 86400 * 2, 0), pages: int(v.pages, 0, 1e6, 0), words: int(v.words, 0, 1e8, 0), books };
}
// Map of day -> stats, only real day keys.
export function normStats(all) {
  const out = {};
  if (!isObj(all)) return out;
  for (const [k, v] of Object.entries(all)) if (DAY_KEY.test(k)) { const d = normStatsDay(v); if (d) out[k] = d; }
  return out;
}
export function normProgressMap(all) {
  const out = {};
  if (!isObj(all)) return out;
  for (const [k, v] of Object.entries(all)) if (k && k.length <= ID && k !== "__proto__") { const p = normProgress(v); if (p) out[k] = p; }
  return out;
}

/* ------------------------------------------------------------ settings */

export const THEMES = ["auto", "light", "sepia", "green", "dark", "black", "custom"];
// Reader settings: each known key keeps the default's type and a sane range.
const RANGES = {
  size: [50, 300], line: [1, 3], margin: [0, 5], brightness: [0.1, 1], rulerLines: [1, 10], einkRefresh: [0, 100],
  warmLevel: [0, 1], warmFrom: [0, 23], warmTo: [0, 23], ls: [0, 0.5], ws: [0, 1], width: [0, 200],
};
const ENUMS = {
  theme: THEMES, mode: ["paged", "scroll"], spread: ["auto", "single", "double", "one", "two"], anim: ["slide", "fade", "curl", "none", "flip"],
  warm: ["off", "on", "night"], rotation: ["auto", "portrait", "landscape"],
};
export function normReaderPrefs(o, defaults = {}) {
  if (!isObj(o)) return {};
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    if (k === "__proto__") continue;
    const d = defaults[k];
    if (k === "customBg" || k === "customFg") { const c = hex(v); if (c) out[k] = c; continue; }
    if (k === "font") { if (typeof v === "string" && /^(?:[a-z][\w-]{0,30}|custom:FB [\w ]{1,80})$/.test(v)) out[k] = v; continue; }
    if (k === "css") { out[k] = longText(v, 20000); continue; }
    if (k === "tapGrid") { if (typeof v === "string" && /^[pnm]{9}$/.test(v)) out[k] = v; continue; }
    if (ENUMS[k] && typeof v === "string") { if (ENUMS[k].includes(v) || (typeof d === "string" && v === d)) out[k] = v; else if (typeof d === "string") out[k] = d; continue; }
    if (RANGES[k]) { const n = num(v, RANGES[k][0], RANGES[k][1], NaN); if (Number.isFinite(n)) out[k] = n; continue; }
    if (d === undefined) { const b = bounded(v, 1); if (b === null || typeof b !== "object") out[k] = typeof b === "string" ? text(b, 200) : b; continue; }
    if (typeof d === "boolean") { if (typeof v === "boolean") out[k] = v; continue; }
    if (typeof d === "number") { const n = num(v, -1e6, 1e6, NaN); if (Number.isFinite(n)) out[k] = n; continue; }
    if (typeof d === "string") { if (typeof v === "string") out[k] = text(v, 200); continue; }
  }
  return out;
}

// Library profiles: names are text, colours #hex.
export function normProfiles(list) {
  if (!Array.isArray(list)) return null;
  const out = [];
  const seen = new Set();
  for (const p of list.slice(0, 50)) {
    if (!isObj(p)) continue;
    const pid = text(p.id, 100);
    if (!pid || seen.has(pid)) continue;
    seen.add(pid);
    out.push(withRest(p, { id: pid, name: text(p.name, 60, "Reader"), kid: bool(p.kid), age: int(p.age, 0, 120, 0), color: hex(p.color, "#a4652a") }));
  }
  return out;
}
// Saved OPDS catalogues: only web addresses (nothing is fetched until you open one).
export function normCatalogs(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const c of list.slice(0, 100)) {
    if (!isObj(c)) continue;
    const url = webUrl(c.url);
    if (!url) continue;
    out.push({ id: text(c.id, 100) || url, title: text(c.title, 200) || hostOf(url), url, ...(c.desc != null ? { desc: text(c.desc, 300) } : {}) });
  }
  return out;
}
// Your own fonts: the family name goes into CSS, so it's letters, digits and spaces only.
export function normFonts(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 50).filter(isObj).map((f) => ({ name: text(f.name, 80), family: text(f.family, 90), key: text(f.key, 120), size: num(f.size, 0, 1e9, 0) }))
    .filter((f) => /^FB [\w ]{1,80}$/.test(f.family) && f.key === "font:" + f.family && f.name);
}
export function normColorLabels(o) {
  const out = {};
  if (!isObj(o)) return out;
  for (const c of HL_COLORS) { const t = text(o[c], 60); if (t) out[c] = t; }
  return out;
}
export function normGoal(o) {
  if (!isObj(o)) return {};
  const out = {};
  if (o.books != null) { const n = int(o.books, 1, 1000, NaN); if (Number.isFinite(n)) out.books = n; }
  if (o.minutes != null) { const n = int(o.minutes, 1, 1440, NaN); if (Number.isFinite(n)) out.minutes = n; }
  for (const [k, v] of Object.entries(o)) if (!(k in out) && k !== "books" && k !== "minutes" && k !== "__proto__" && (typeof v !== "object" || v === null)) out[k] = typeof v === "string" ? text(v, 200) : typeof v === "number" && !Number.isFinite(v) ? null : v;
  return out;
}
// Book clubs kept on this device (the same checks as a club code from a link).
export function normClubs(list) {
  if (!Array.isArray(list)) return [];
  const date = (d) => (typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d) ? d : "");
  const out = [];
  for (const c of list.slice(0, 200)) {
    if (!isObj(c) || !text(c.id, 100)) continue;
    const book = isObj(c.book) ? c.book : {};
    const sessions = (Array.isArray(c.sessions) ? c.sessions : []).slice(0, 60).filter((s) => isObj(s) && date(s.date)).map((s) => {
      const from = int(s.from, 0, 1e6, 0);
      return { date: s.date, from, to: Math.max(from, int(s.to, 0, 1e6, from)), label: text(s.label, 200), q: strList(s.q, 12, 500) };
    });
    const flags = (o, max, f) => { const r = {}; if (isObj(o)) for (const [k, v] of Object.entries(o).slice(0, max)) if (/^\d{1,3}$/.test(k)) r[k] = f(v); return r; };
    const packets = (Array.isArray(c.packets) ? c.packets : []).slice(-6).filter(isObj).map((p) => withRest(p, {
      club: undefined, by: text(p.by, 80), note: longText(p.note, 2000), made: typeof p.made === "string" && !isNaN(Date.parse(p.made)) ? p.made.slice(0, 40) : "", got: stamp(p.got, 0),
      questions: strList(p.questions, 40, 500),
      highlights: (Array.isArray(p.highlights) ? p.highlights : []).slice(0, 300).filter(isObj).map((x) => ({ text: longText(x.text, 4000), note: longText(x.note, 2000), ch: int(x.ch, 0, 1e6, 0), chTitle: text(x.chTitle, 200), start: int(x.start, 0, 1e9, 0), end: int(x.end, 0, 1e9, 0), color: hlColor(x.color) })).filter((x) => x.text),
    }));
    out.push(withRest(c, {
      v: 1, id: text(c.id, 100), code: c.code === undefined ? undefined : text(c.code, 4000), name: text(c.name, 120, "Book club"), bookId: text(c.bookId, ID),
      book: { title: text(book.title, 300), author: text(book.author, 200), key: text(book.key, 120), url: /^https:\/\//i.test(webUrl(book.url)) ? webUrl(book.url) : "" },
      start: date(c.start) || (sessions[0] ? sessions[0].date : ""), every: int(c.every, 1, 366, 7), sessions,
      created: stamp(c.created, 0), owner: bool(c.owner), done: flags(c.done, 60, (v) => v === true), notes: flags(c.notes, 60, (v) => longText(v, 20000)), packets,
    }));
  }
  return out;
}
export function normVocab(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 20000).filter((v) => isObj(v) && text(v.word, 60)).map((v) => withRest(v, {
    id: text(v.id, 100) || text(v.word, 60), word: text(v.word, 60), lang: text(v.lang, 10, "en"), def: longText(v.def, 2000), context: longText(v.context, 1000),
    bookId: text(v.bookId, ID), bookTitle: text(v.bookTitle, 500), author: text(v.author, 500), ch: int(v.ch, -1, 1e6, 0), off: int(v.off, 0, 1e9, 0),
    added: stamp(v.added, 0), lookups: int(v.lookups, 0, 1e6, 1), mastered: bool(v.mastered), streak: int(v.streak, 0, 1e4, 0),
    due: v.due === undefined ? undefined : text(v.due, 40),
  }));
}
export function normChallenges(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 200).filter((c) => isObj(c) && text(c.id, 100)).map((c) => withRest(c, {
    id: text(c.id, 100), kind: text(c.kind, 40, "custom"), n: int(c.n, 0, 1e5, 1), value: c.value == null ? c.value : text(c.value, 200), label: text(c.label, 200, "Challenge"),
    year: int(c.year, 1900, 3000, new Date().getFullYear()), count: int(c.count, 0, 1e6, 0),
  }));
}
// { bookId: [{ id, abId, track, trackTitle, time, note, created }] }
export function normAbMarks(o) {
  const out = {};
  if (!isObj(o)) return out;
  for (const [k, list] of Object.entries(o).slice(0, 2000)) {
    if (!k || k.length > ID || k === "__proto__" || !Array.isArray(list)) continue;
    out[k] = list.slice(0, 1000).filter(isObj).map((m) => ({ id: text(m.id, 100), abId: text(m.abId, 120), track: int(m.track, 0, 1e5, 0), trackTitle: text(m.trackTitle, 300), time: num(m.time, 0, 1e7, 0), note: longText(m.note, 2000), created: stamp(m.created, 0) }));
  }
  return out;
}
const abId = (v) => (typeof v === "string" && /^[\w.-]{1,120}$/.test(v) ? v : "");
// { bookId: { abId, abTitle, track, time, updated } }
export function normAudioPos(o) {
  const out = {};
  if (!isObj(o)) return out;
  for (const [k, p] of Object.entries(o).slice(0, 2000)) {
    if (!k || k.length > ID || k === "__proto__" || !isObj(p) || !abId(p.abId)) continue;
    out[k] = { abId: abId(p.abId), abTitle: text(p.abTitle, 300), track: int(p.track, 0, 1e5, 0), time: num(p.time, 0, 1e7, 0), updated: stamp(p.updated, 0) };
  }
  return out;
}
export function normAbLast(o) {
  if (!isObj(o) || !abId(o.abId) || !text(o.bookId, ID)) return null;
  return { bookId: text(o.bookId, ID), bookTitle: text(o.bookTitle, 500), abId: abId(o.abId) };
}
// Dictionary look-ups kept for offline use: { word: { v: [{ lang, pos, defs: [{ text, example }] }], t } }
export function normDict(o) {
  const out = {};
  if (!isObj(o)) return out;
  for (const [k, e] of Object.entries(o).slice(0, 1000)) {
    if (!k || k.length > 120 || k === "__proto__" || !isObj(e) || !Array.isArray(e.v)) continue;
    const v = e.v.slice(0, 5).filter(isObj).map((d) => ({ lang: text(d.lang, 40), pos: text(d.pos, 60), defs: (Array.isArray(d.defs) ? d.defs : []).slice(0, 5).filter(isObj).map((x) => ({ text: text(x.text, 600), example: text(x.example, 300) })).filter((x) => x.text) })).filter((d) => d.defs.length);
    if (v.length) out[k] = { v, t: stamp(e.t, 0) };
  }
  return out;
}
// { bookId: { ch: { title, text, updated } } }
export function normSummaries(o) {
  const out = {};
  if (!isObj(o)) return out;
  for (const [b, chs] of Object.entries(o).slice(0, 2000)) {
    if (!b || b.length > ID || b === "__proto__" || !isObj(chs)) continue;
    const m = {};
    for (const [c, s] of Object.entries(chs).slice(0, 2000)) if (/^-?\d{1,6}$/.test(c) && isObj(s)) m[c] = { title: text(s.title, 300), text: longText(s.text, 20000), updated: stamp(s.updated, 0) };
    out[b] = m;
  }
  return out;
}
export function normPron(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 500).filter(isObj).map((p) => ({ from: text(p.from, 100), to: text(p.to, 200) })).filter((p) => p.from && p.to);
}

/* ---------------------------------------------- localStorage dispatcher */

const SIMPLE = (def) => (v) => {
  if (def === undefined || def === null) return v;
  if (typeof def === "boolean") return typeof v === "boolean" ? v : def;
  if (typeof def === "number") return typeof v === "number" && Number.isFinite(v) ? v : def;
  if (typeof def === "string") return typeof v === "string" ? text(v, 2000, def) : def;
  if (Array.isArray(def)) return Array.isArray(v) ? v : def;
  if (isObj(def)) return isObj(v) ? v : def;
  return v;
};
const clampNum = (min, max) => (v, def) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def);
// Per-key checks for "freebooks.<key>" values; prefixes end in ":".
const KEYS = {
  reader: (v, def, ctx) => normReaderPrefs(v, ctx.readerDefaults || {}),
  "bookPrefs:": (v, def, ctx) => (isObj(v) ? normReaderPrefs(v, ctx.readerDefaults || {}) : def),
  goal: (v) => normGoal(v),
  profiles: (v, def) => normProfiles(v) || def,
  profile: (v, def) => text(v, 100, def ?? "main"),
  opds: (v) => normCatalogs(v),
  fonts: (v) => normFonts(v),
  colorLabels: (v) => normColorLabels(v),
  clubs: (v) => normClubs(v),
  vocab: (v) => normVocab(v),
  challenges: (v) => normChallenges(v),
  abmarks: (v) => normAbMarks(v),
  audiopos: (v) => normAudioPos(v),
  abLast: (v) => normAbLast(v),
  dict: (v) => normDict(v),
  summaries: (v) => normSummaries(v),
  pron: (v) => normPron(v),
  recentSearches: (v) => strList(v, 8, 200),
  badges: (v) => strList(v, 200, 60),
  wpm: clampNum(60, 1500), wpmSamples: clampNum(0, 1e6), rsvpWpm: clampNum(60, 2000), rsvpChunk: clampNum(1, 5), abRate: clampNum(0.5, 3), ttsRate: clampNum(0.3, 4), autoSpeed: clampNum(0.3, 3),
  reviewCount: clampNum(0, 1e6),
  streakOpts: (v) => (isObj(v) ? { rest: int(v.rest, 0, 6, 0), min: int(v.min, 0, 86400, 60) } : {}),
  "plan:": (v, def) => (isObj(v) && /^\d{4}-\d\d-\d\d$/.test(v.by) ? { by: v.by, day: text(v.day, 10), dayPct: num(v.dayPct, 0, 1, 0) } : def),
  "chTime:": (v, def) => { if (!isObj(v)) return def; const o = {}; for (const [k, s] of Object.entries(v).slice(0, 5000)) if (/^\d{1,6}$/.test(k)) o[k] = num(s, 0, 1e7, 0); return o; },
  "ttsBook:": (v, def) => (isObj(v) ? { ...(v.voice != null ? { voice: text(v.voice, 200) } : {}), ...(v.rate != null ? { rate: num(v.rate, 0.3, 4, 1) } : {}) } : def),
  "pdfMode:": (v, def) => (typeof v === "string" && /^[a-z]{1,20}$/.test(v) ? v : def),
  pdfMode: (v, def) => (typeof v === "string" && /^[a-z]{1,20}$/.test(v) ? v : def),
};
// The checked value for a stored setting: the key's own rules when it has
// them, else at least the same type as the default the caller expects.
export function normSetting(key, value, def, ctx = {}) {
  if (value === def) return value;
  let f = KEYS[key];
  if (!f) { const i = key.indexOf(":"); if (i > 0) f = KEYS[key.slice(0, i + 1)]; }
  try {
    if (f) { const v = f(value, def, ctx); return v === undefined || v === null ? def : SIMPLE(def)(v); }
    return SIMPLE(def)(value);
  } catch { return def; }
}
