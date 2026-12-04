// Security round 2: one place that turns stored or imported data into the
// shapes the rest of FreeNotes expects. Pure (no DOM, no storage), so it runs in
// Node tests (tests/security2.test.mjs, tests/fuzz.test.mjs).
//
// Everything FreeNotes reads back can come from somewhere else: a restored
// suite backup (written straight into IndexedDB, whatever the records look
// like), an imported .json / .md / .ics / .zip, a merge from another device or
// another tab. Core strips prototype keys but doesn't know FreeNotes' records,
// so a restored note with { "title": {} } made the notes list throw
// (n.title.trim is not a function) and a folder that was a number broke the
// folder list. Every record is now normalised when it is read:
//   - wrong types are coerced (numbers to strings) or dropped (objects where
//     text belongs become ""), unknown fields keep plain JSON values only;
//   - sizes are capped (text, lists, nesting);
//   - dates that aren't finite numbers / real calendar days are rejected;
//   - stored link fields only keep http(s), mailto: and in-app "#/" links.
// A record without a usable id is dropped (it can't be shown or saved).

export const LIMITS = {
  id: 200, title: 2000, body: 20_000_000, short: 500, text: 200_000, url: 8192,
  list: 10_000, tags: 1000, depth: 8, locked: 40_000_000,
};
// Import size caps (bytes / characters); see io.js, vault.js, collections.js.
export const IMPORT_MAX = {
  text: 20 * 1024 * 1024,     // one .md / .txt / .ics / .canvas / .csv file
  json: 100 * 1024 * 1024,    // a FreeNotes .json export (the suite backup cap)
  zip: 512 * 1024 * 1024,     // a Markdown .zip
  zipTotal: 1024 * 1024 * 1024, zipEntries: 20_000,
  csvRows: 50_000, csvCols: 200, icsItems: 50_000, keepNotes: 50_000, canvasEdges: 20_000,
};

const isObj = (v) => v != null && typeof v === "object" && !Array.isArray(v);
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);

// Text from any value: strings are capped, numbers/booleans become text,
// anything else (objects, arrays, functions) becomes "".
export function str(v, max = LIMITS.text) {
  if (typeof v === "string") return v.length > max ? v.slice(0, max) : v;
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  if (typeof v === "boolean") return String(v);
  return "";
}
const optStr = (v, max) => (v == null ? null : str(v, max) || null);
// A finite number within [min, max], else the fallback.
export function num(v, fallback = null, min = -Number.MAX_VALUE, max = Number.MAX_VALUE) {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() && v.length < 40 ? Number(v) : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}
// A time stamp (ms since 1970) between year 0 and 9999, else the fallback.
const MAX_TIME = 253402300799999; // 9999-12-31T23:59:59.999Z
export const time = (v, fallback = null) => num(v, fallback, -62167219200000, MAX_TIME);
// "YYYY-MM-DD" that is a real calendar day, else null.
export function ymd(v) {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const [y, m, d] = v.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1) return null;
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d <= dim ? v : null;
}
// "HH:MM" (24 h), else null.
export const hm = (v) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null);
const bool = (v) => v === true || v === "true" || v === 1;
const strList = (v, maxItems = LIMITS.list, maxLen = LIMITS.short) =>
  Array.isArray(v) ? v.slice(0, maxItems).map((x) => str(x, maxLen)).filter(Boolean) : [];

// Stored links: http(s) (normalised by the URL parser, so "java\nscript:" and
// friends can't slip through), mailto: and in-app "#/" routes. Anything else → "".
export function safeLink(v) {
  if (typeof v !== "string") return "";
  const s = v.replace(/^[\u0000- \u007f-\u009f]+|[\u0000- \u007f-\u009f]+$/g, "");
  if (!s || s.length > LIMITS.url || /[\u0000-\u001f\u007f]/.test(s)) return "";
  if (s.startsWith("#/")) return s;
  try {
    const u = new URL(s);
    if (u.protocol === "http:" || u.protocol === "https:") return u.href;
    if (u.protocol === "mailto:") return s;
  } catch {}
  return "";
}
// Calendar subscriptions also accept webcal(s):// (it is https underneath).
export const calendarLink = (v) => safeLink(typeof v === "string" ? v.trim().replace(/^webcals?:\/\//i, "https://") : v);
// Colours: "#hex", a colour name we use ("red", "blue"…), or a JSON Canvas preset "1"–"6".
export const safeColorName = (v) => (typeof v === "string" && /^(#[0-9a-f]{3,8}|[a-z]{1,20}|[1-6])$/i.test(v) ? v : "");

// Plain JSON: drops functions, prototype keys, non-finite numbers; caps
// strings, list lengths and nesting. Used for fields we don't know.
export function plain(v, depth = 0) {
  if (v == null || typeof v === "boolean") return v ?? null;
  if (typeof v === "string") return str(v);
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "object" || depth >= LIMITS.depth) return undefined;
  if (Array.isArray(v)) return v.slice(0, LIMITS.list).map((x) => plain(x, depth + 1)).filter((x) => x !== undefined);
  const o = {};
  let k = 0;
  for (const key of Object.keys(v)) {
    if (BAD_KEYS.has(key) || ++k > 500) continue;
    const p = plain(v[key], depth + 1);
    if (p !== undefined) o[key] = p;
  }
  return o;
}
// Copy the fields we don't know as plain JSON, then let `known` overwrite.
const rest = (raw, known) => {
  const o = {};
  for (const k of Object.keys(raw)) {
    if (BAD_KEYS.has(k) || k in known) continue;
    const p = plain(raw[k], 1);
    if (p !== undefined) o[k] = p;
  }
  return Object.assign(o, known);
};
const validId = (v) => (typeof v === "string" && v && v.length <= LIMITS.id ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : null);

// Recurrence rule (see recur.js) or null.
const FREQS = new Set(["daily", "weekly", "monthly", "yearly"]);
export function normalizeRecur(r) {
  if (!isObj(r) || !FREQS.has(r.freq)) return null;
  const out = { freq: r.freq, interval: Math.round(num(r.interval, 1, 1, 1000)) };
  if (Array.isArray(r.byday)) { const d = [...new Set(r.byday.map(Number))].filter((x) => Number.isInteger(x) && x >= 0 && x <= 6).sort(); if (d.length) out.byday = d; }
  const nth = num(r.nth, null, -1, 5); if (nth && Number.isInteger(nth)) out.nth = nth;
  const bmd = num(r.bymonthday, null, 1, 31); if (bmd && Number.isInteger(bmd)) out.bymonthday = bmd;
  const until = ymd(r.until); if (until) out.until = until;
  const count = num(r.count, null, 1, 100000); if (count) out.count = Math.round(count);
  return out;
}

// Locked-note box: { ct, iv, salt, iter, … } with string parts, else null.
function normalizeLocked(v) {
  if (!isObj(v) || typeof v.ct !== "string" || typeof v.iv !== "string" || v.ct.length > LIMITS.locked) return null;
  const out = plain(v, 1);
  out.ct = v.ct; out.iv = v.iv;
  if (out.iter != null) out.iter = num(v.iter, null, 1, 10_000_000);
  if (out.iter == null) delete out.iter;
  return out;
}
// Journal metadata: place { lat, lon, name } and weather { t, hi, lo, code, unit, src, at }.
function normalizeJmeta(v) {
  if (!isObj(v)) return undefined;
  const out = plain(v, 1);
  if (out.place !== undefined) {
    const p = v.place, lat = isObj(p) ? num(p.lat, null, -90, 90) : null, lon = isObj(p) ? num(p.lon, null, -180, 180) : null;
    if (lat == null || lon == null) delete out.place; else out.place = { lat, lon, name: str(p.name, LIMITS.short) };
  }
  if (out.weather !== undefined) {
    const w = v.weather;
    if (!isObj(w)) delete out.weather;
    else out.weather = { t: num(w.t), hi: num(w.hi), lo: num(w.lo), code: num(w.code), unit: str(w.unit, 8), src: str(w.src, LIMITS.short), at: time(w.at) };
  }
  return out;
}

// A note as the app expects it, or null.
export function normalizeNote(raw) {
  if (!isObj(raw)) return null;
  const id = validId(raw.id);
  if (!id) return null;
  const created = time(raw.created, 0);
  const known = {
    id, title: str(raw.title, LIMITS.title), body: str(raw.body, LIMITS.body), folder: str(raw.folder, LIMITS.short),
    tags: strList(raw.tags, LIMITS.tags), manualTags: strList(raw.manualTags, LIMITS.tags), color: safeColorName(raw.color),
    pinned: bool(raw.pinned), archived: bool(raw.archived), trashed: raw.trashed === true ? created || 1 : time(raw.trashed, null) || null,
    created, updated: time(raw.updated, created), locked: normalizeLocked(raw.locked), daily: ymd(raw.daily),
  };
  if (raw.links !== undefined) known.links = strList(raw.links, LIMITS.list, LIMITS.short);
  if (raw.atts !== undefined) known.atts = strList(raw.atts, LIMITS.list, LIMITS.id).filter((a) => /^[\w-]+$/.test(a));
  if (raw.source !== undefined) known.source = safeLink(raw.source);
  if (raw.coll !== undefined) known.coll = str(raw.coll, LIMITS.id);
  if (raw.props !== undefined) known.props = isObj(raw.props) ? plain(raw.props, 1) : {};
  if (raw.jmeta !== undefined) { const j = normalizeJmeta(raw.jmeta); if (j) known.jmeta = j; else known.jmeta = undefined; }
  if (raw.kb !== undefined) known.kb = isObj(raw.kb) ? Object.fromEntries(Object.entries(plain(raw.kb, 1)).map(([k, x]) => [k, str(x, LIMITS.short)])) : {};
  if (raw.kbo !== undefined) known.kbo = isObj(raw.kbo) ? Object.fromEntries(Object.entries(plain(raw.kbo, 1)).filter(([, x]) => typeof x === "number")) : {};
  if (raw.order !== undefined) known.order = num(raw.order, null);
  if (raw.mark !== undefined) known.mark = typeof raw.mark === "string" && raw.mark.length <= 64 ? raw.mark : null;
  if (raw.sampleKey !== undefined) known.sampleKey = str(raw.sampleKey, LIMITS.short);
  if (raw.bookId !== undefined) known.bookId = str(raw.bookId, LIMITS.id);
  if (raw.rolledFrom !== undefined) known.rolledFrom = str(raw.rolledFrom, LIMITS.short);
  const out = rest(raw, known);
  if (out.jmeta === undefined) delete out.jmeta;
  if (out.locked) out.body = "";
  return out;
}

// A task, or null.
const STATUSES = new Set(["todo", "doing", "done"]);
export function normalizeTask(raw) {
  if (!isObj(raw)) return null;
  const id = validId(raw.id);
  if (!id) return null;
  const done = bool(raw.done);
  const created = time(raw.created, 0);
  const known = {
    id, title: str(raw.title, LIMITS.title), notes: str(raw.notes), due: ymd(raw.due), time: hm(raw.time),
    priority: Math.round(num(raw.priority, 0, 0, 3)), tags: strList(raw.tags, LIMITS.tags), list: str(raw.list, LIMITS.short) || "Inbox",
    subtasks: Array.isArray(raw.subtasks) ? raw.subtasks.slice(0, 1000).filter(isObj).map((s) => rest(s, { title: str(s.title, LIMITS.title), done: bool(s.done), ...(s.id != null ? { id: str(s.id, LIMITS.id) } : {}) })) : [],
    status: STATUSES.has(raw.status) ? raw.status : done ? "done" : "todo", done, completedAt: time(raw.completedAt, null),
    recur: normalizeRecur(raw.recur), remind: num(raw.remind, null, -527040, 527040), reminded: raw.reminded == null ? null : (typeof raw.reminded === "string" ? str(raw.reminded, 64) : time(raw.reminded, null)),
    order: num(raw.order, created), created, trashed: time(raw.trashed, null) || null,
  };
  if (raw.updated !== undefined) known.updated = time(raw.updated, created);
  if (raw.start !== undefined) known.start = ymd(raw.start);
  if (raw.recurStart !== undefined) known.recurStart = ymd(raw.recurStart);
  if (raw.est !== undefined) known.est = num(raw.est, null, 0, 100000);
  return rest(raw, known);
}

// An event, or null (an event without a real start day can't be shown).
const MAX_SPAN_DAYS = 3660;
const dayNum = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
export function normalizeEvent(raw) {
  if (!isObj(raw)) return null;
  const id = validId(raw.id), start = ymd(raw.start);
  if (!id || !start) return null;
  let end = ymd(raw.end) || start;
  if (end < start || dayNum(end) - dayNum(start) > MAX_SPAN_DAYS) end = start;
  const allDay = bool(raw.allDay);
  const known = {
    id, title: str(raw.title, LIMITS.title), start, end, allDay, startTime: hm(raw.startTime), endTime: hm(raw.endTime),
    color: safeColorName(raw.color), category: str(raw.category, LIMITS.short), location: str(raw.location, LIMITS.short * 4), notes: str(raw.notes),
    recur: normalizeRecur(raw.recur), exdates: Array.isArray(raw.exdates) ? raw.exdates.slice(0, LIMITS.list).map(ymd).filter(Boolean) : [],
    remind: num(raw.remind, null, -527040, 527040), created: time(raw.created, 0),
  };
  if (raw.uid !== undefined) known.uid = optStr(raw.uid, LIMITS.short);
  if (raw.updated !== undefined) known.updated = time(raw.updated, known.created);
  if (raw.reminded !== undefined) known.reminded = raw.reminded == null ? null : typeof raw.reminded === "string" ? str(raw.reminded, 64) : time(raw.reminded, null);
  if (raw.tz !== undefined) known.tz = typeof raw.tz === "string" && /^[A-Za-z0-9_+\-/ .]{1,64}$/.test(raw.tz) ? raw.tz : null;
  if (raw.tzTime !== undefined) known.tzTime = hm(raw.tzTime);
  if (raw.tzDur !== undefined) known.tzDur = num(raw.tzDur, null, 0, MAX_SPAN_DAYS * 1440);
  if (raw.url !== undefined) known.url = safeLink(raw.url);
  return rest(raw, known);
}

// Small records inside the "meta" store (habits, goals, templates, canvases,
// databases…): text fields stay text, link fields keep safe links only,
// colours are colours, positions are numbers. Everything else stays plain JSON.
const TEXT_KEYS = new Set(["id", "name", "title", "label", "text", "body", "icon", "folder", "list", "category", "q", "query", "description", "error", "type", "key", "unit", "status", "noteId"]);
const LINK_KEYS = new Set(["url", "href", "link", "source"]);
const NUM_KEYS = new Set(["x", "y", "w", "h", "z"]);
export function normalizeRecord(raw, depth = 0) {
  if (!isObj(raw)) return null;
  const o = plain(raw, depth) || {};
  for (const k of Object.keys(o)) {
    if (TEXT_KEYS.has(k)) o[k] = str(raw[k], k === "body" || k === "text" ? LIMITS.text : LIMITS.title);
    else if (LINK_KEYS.has(k)) o[k] = safeLink(raw[k]);
    else if (k === "color") o[k] = safeColorName(raw[k]);
    else if (NUM_KEYS.has(k)) o[k] = num(raw[k], 0, -1e9, 1e9);
  }
  return o;
}
const records = (v, fn = normalizeRecord) => (Array.isArray(v) ? v.slice(0, LIMITS.list).map((x) => fn(x)).filter(Boolean) : null);
function normalizeCanvas(c) {
  const o = normalizeRecord(c);
  if (!o || !o.id) return null;
  o.name = str(c.name, LIMITS.short) || "Canvas";
  o.items = records(c.items) || [];
  for (const it of o.items) if (it.type === "link" && it.url && !/^https?:/i.test(it.url)) it.url = "";
  o.edges = (records(c.edges) || []).slice(0, IMPORT_MAX.canvasEdges);
  o.view = isObj(c.view) ? { x: num(c.view.x, 0, -1e9, 1e9), y: num(c.view.y, 0, -1e9, 1e9), z: num(c.view.z, 1, 0.05, 20) } : { x: 0, y: 0, z: 1 };
  return o;
}
function normalizeCollection(c) {
  const o = normalizeRecord(c);
  if (!o || !o.id) return null;
  o.props = records(c.props) || [];
  for (const p of o.props) if (p.options !== undefined) p.options = strList(p.options, 1000);
  o.views = records(c.views) || [];
  return o;
}
function normalizeSub(s) {
  const o = normalizeRecord(s);
  if (!o || !o.id) return null;
  o.url = calendarLink(s.url);
  o.name = str(s.name, LIMITS.short) || "Calendar";
  return o.url ? o : null;
}
// The value of one "meta" key, or undefined when it can't be used at all.
export function normalizeMeta(key, v) {
  switch (key) {
    case "folders": case "categories": return Array.isArray(v) ? [...new Set(strList(v))] : undefined;
    case "lists": { if (!Array.isArray(v)) return undefined; const l = [...new Set(strList(v))]; return l.includes("Inbox") ? l : ["Inbox", ...l]; }
    case "templates": return records(v, (t) => { const o = normalizeRecord(t); return o && o.id ? { ...o, name: str(t.name, LIMITS.short) || "Template", body: str(t.body, LIMITS.text) } : null; }) ?? undefined;
    case "log": return records(v, (x) => (isObj(x) ? { t: time(x.t, 0), id: str(x.id, LIMITS.id), title: str(x.title, LIMITS.title), d: ymd(x.d) || "1970-01-01" } : null)) ?? undefined;
    case "canvases": return records(v, normalizeCanvas) ?? undefined;
    case "collections": return records(v, normalizeCollection) ?? undefined;
    case "calsubs": return records(v, normalizeSub) ?? undefined;
    case "habits": case "goals": case "smart": case "projects": case "pomo": return records(v) ?? undefined;
    case "moods": case "boards": case "cards": return isObj(v) ? plain(v) : undefined;
    default: return undefined;
  }
}

/* ------------------------------------------------ which device wrote it */
// A note written on this device carries `mark` = a hash of a random key that
// never leaves the device (it is kept outside the backed-up settings) and the
// note's id. A restored or imported note has no mark, or one made with another
// device's key, so a backup can't claim "typed here" (see trust.js).
export function cyrb(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}
export const markOf = (key, id) => (key && id ? cyrb(key + "\u0000" + id) + cyrb(id + "\u0000" + key) : null);
export const hasMark = (key, rec) => !!(rec && key && typeof rec.mark === "string" && rec.mark === markOf(key, String(rec.id)));
// Should remote images load for this record? mode: "mine" (default) | "always" | "never".
export function remoteImagesAllowed(mode, key, rec) {
  if (mode === "always") return true;
  if (mode === "never") return false;
  return hasMark(key, rec);
}
// Is this an image that would be fetched from another site?
export const isRemoteImage = (u) => /^\s*(https?:)?\/\//i.test(String(u || ""));
