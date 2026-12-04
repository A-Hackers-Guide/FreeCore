// FreeNotes data: notes, tasks, events and their history live in IndexedDB
// "freenotes" (included in the suite's one-file backup); big attachments
// (images, sketches, voice memos) in "freenotes-files" (left out of backups to
// keep them small). Small view preferences use localStorage "freenotes.*".
import { openDB, makeStore, uid, toast } from "../core/core.js";
import { extractTags, extractWikiLinks, guessTitle, attachmentIds } from "./md.js";
import { todayYmd, addDays } from "./dates.js";
import { nextOccurrence } from "./recur.js";
import { extractBlocks } from "./outline.js";
import { mergeRecords, mergeMeta } from "./merge.js";
import { decryptWith } from "./crypto.js";
import { lockedWithHistory } from "./securecore.js";
import { nextVersions, writeErrorMessage, assignInPlace, mergeVersionLists, safeAttachmentType } from "./storecore.js";
import { normalizeNote, normalizeTask, normalizeEvent, normalizeMeta } from "./notesafe.js";
import { markFor, hadDeviceKey, deviceKey } from "./trust.js";
export { nextVersions, writeErrorMessage, assignInPlace };

const rawDB = openDB("freenotes", ["notes", "tasks", "events", "versions", "meta"]);
const rawFiles = openDB("freenotes-files", ["files"]);

/* ------------------------------------------------- write errors (quota) */
// A failed write (storage full, private mode, evicted database) used to be an
// unhandled rejection: the change looked saved but was gone after a reload.
// Now every write that fails says so, with what to do about it.
let lastWriteToast = 0;
export function reportWriteError(e) {
  console.error(e);
  emit("write-error", e);
  if (Date.now() - lastWriteToast < 4000) return;
  lastWriteToast = Date.now();
  const quota = /full/.test(writeErrorMessage(e));
  try {
    toast(writeErrorMessage(e), { id: "fn-write-error", ms: 12000, ...(quota ? { action: "See storage", onAction: () => { location.href = "../#/storage"; } } : {}) });
  } catch {}
}
const guard = (dbx) => ({
  ...dbx,
  put: (...a) => dbx.put(...a).catch((e) => { reportWriteError(e); throw e; }),
  putMany: (...a) => dbx.putMany(...a).catch((e) => { reportWriteError(e); throw e; }),
  del: (...a) => dbx.del(...a).catch((e) => { reportWriteError(e); throw e; }),
});
export const db = guard(rawDB);
export const filesDB = guard(rawFiles);
export const prefs = makeStore("freenotes");

export const state = {
  notes: new Map(), tasks: new Map(), events: new Map(),
  folders: [], templates: [], lists: ["Inbox"], categories: [], log: [],
  // newer features (all in the "meta" store, so backups and sync include them)
  collections: [], canvases: [], habits: [], moods: {}, goals: [], pomo: [], smart: [], calsubs: [], boards: {},
  cards: {}, // flashcard review state: cardId → { due, ivl, ef, reps, lapses, updated }
  projects: [], // round 4: projects (task list + dates + milestones), see projcore.js
  loaded: false,
};
// Unlocked note bodies for this session only: id → { key, body }
export const unlocked = new Map();

const subs = {};
export const on = (ev, fn) => { (subs[ev] = subs[ev] || []).push(fn); return () => { subs[ev] = subs[ev].filter((f) => f !== fn); }; };
export const emit = (ev, data) => (subs[ev] || []).forEach((f) => { try { f(data); } catch (e) { console.error(e); } });

export const META_KEYS = ["folders", "templates", "lists", "categories", "log", "collections", "canvases", "habits", "moods", "goals", "pomo", "smart", "calsubs", "boards", "cards", "projects"];
const META_DEFAULTS = () => ({ folders: [], templates: [], lists: ["Inbox"], categories: [], log: [], collections: [], canvases: [], habits: [], moods: {}, goals: [], pomo: [], smart: [], calsubs: [], boards: {}, cards: {}, projects: [] });
// Security round 2: every record is normalised as it is read (notesafe.js), so
// a restored backup or another tab can't hand the lists a title that isn't
// text, a date that isn't a date or a link that isn't a web link. The database
// key wins over a different "id" inside the record.
const NORMALIZE = { notes: normalizeNote, tasks: normalizeTask, events: normalizeEvent };
export const normalizeIn = (store, v, key) => {
  const fn = NORMALIZE[store];
  if (!fn || !v || typeof v !== "object" || Array.isArray(v)) return null;
  return fn(typeof key === "string" && key && v.id !== key ? { ...v, id: key } : v);
};
const readStore = async (dbx, store) => (await dbx.entries(store)).map(([k, v]) => normalizeIn(store, v, k)).filter(Boolean);
function setMeta(k, v) {
  if (!META_KEYS.includes(k) || v == null) return false;
  const x = normalizeMeta(k, v);
  if (x === undefined) return false;
  state[k] = x;
  return true;
}
export async function load() {
  const firstMarks = !hadDeviceKey();
  deviceKey();
  const [notes, tasks, events, meta] = await Promise.all([readStore(db, "notes"), readStore(db, "tasks"), readStore(db, "events"), db.entries("meta")]);
  for (const n of notes) state.notes.set(n.id, n);
  for (const t of tasks) state.tasks.set(t.id, t);
  for (const e of events) state.events.set(e.id, e);
  for (const [k, v] of meta) setMeta(k, v);
  if (!state.lists.includes("Inbox")) state.lists.unshift("Inbox");
  if (firstMarks) await markExisting();
  state.loaded = true;
  await purgeTrash();
  await purgeLockedHistory();
  emit("loaded");
}
// The first time this version runs on a device where FreeNotes was already in
// use (its offline copy from an older version is still there), the notes that
// are here were written here: mark them, so their web images keep loading.
// On a new device (nothing cached yet) restored notes stay unmarked.
const MARKS_SINCE_SW = 8; // sw.js version that introduced the mark
async function markExisting() {
  let older = false;
  try { older = !!globalThis.caches && (await caches.keys()).some((k) => { const m = /^freenotes-v(\d+)$/.exec(k); return m && +m[1] < MARKS_SINCE_SW; }); } catch {}
  if (!older) return 0;
  let k = 0;
  for (const n of state.notes.values()) if (!n.mark) { n.mark = markFor(n.id); await rawDB.put("notes", n.id, n).catch(() => {}); k++; }
  for (const key of ["canvases", "calsubs"]) {
    if (!state[key].some((c) => !c.mark)) continue;
    for (const c of state[key]) if (!c.mark) c.mark = markFor(c.id);
    await rawDB.put("meta", key, state[key]).catch(() => {});
  }
  return k;
}
export const saveMeta = (k) => { emit("meta:" + k, state[k]); return db.put("meta", k, state[k]).then((r) => { announce("meta", k); return r; }); };

/* ------------------------------------------------------- other tabs */
// Two tabs (or the installed app + a browser tab) share one database. Each
// write is announced on a BroadcastChannel; the other tabs re-read just that
// record from IndexedDB and update their copy IN PLACE (open editors keep a
// reference to the same object), then emit the usual events plus "remote".
export const TAB_ID = uid();
const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("freenotes-data") : null;
let muted = 0; // bulk imports announce once ("all") at the end
export function announce(kind, id, extra = {}) {
  if (!bc || (muted && kind !== "all" && kind !== "lock")) return;
  try { bc.postMessage({ from: TAB_ID, kind, id, ...extra }); } catch {}
}
async function refreshLockedCopy(n) {
  const u = unlocked.get(n.id);
  if (!u) return;
  if (!n.locked) { unlocked.delete(n.id); return; }
  try { u.body = await decryptWith(u.key, n.locked); } catch { unlocked.delete(n.id); }
}
export async function applyRemote(msg) {
  if (!msg || msg.from === TAB_ID || !state.loaded) return;
  const { kind, id } = msg;
  if (kind === "note" || kind === "task" || kind === "event") {
    const store = kind + "s", map = state[store];
    const rec = normalizeIn(store, await rawDB.get(store, id).catch(() => undefined), id);
    const cur = map.get(id);
    if (!rec) { if (cur) { map.delete(id); if (kind === "note") unlocked.delete(id); } }
    else if (cur) { assignInPlace(cur, rec); if (kind === "note") await refreshLockedCopy(cur); }
    else map.set(id, rec);
    const obj = map.get(id) || null;
    emit("remote", { kind, id, obj, deleted: !rec });
    emit(store, kind === "note" ? obj : undefined);
  } else if (kind === "meta") {
    if (!META_KEYS.includes(id)) return;
    const v = await rawDB.get("meta", id).catch(() => undefined);
    if (!setMeta(id, v)) state[id] = META_DEFAULTS()[id];
    if (id === "lists" && !state.lists.includes("Inbox")) state.lists.unshift("Inbox");
    emit("meta:" + id, state[id]);
    emit("remote", { kind, id });
    if (id === "lists") emit("tasks"); else if (id === "categories") emit("events"); else if (id === "folders" || id === "smart" || id === "templates") emit("notes");
  } else if (kind === "lock") {
    // "Lock all" (or the app lock) in another tab locks this tab's notes too (round 7)
    if (unlocked.size) (await import("./lock.js")).forgetUnlocked();
  } else if (kind === "all") {
    await reloadAll();
    emit("remote", { kind });
  }
}
// Re-read everything (after an import / merge / erase in another tab).
export async function reloadAll() {
  const [notes, tasks, events, meta] = await Promise.all([readStore(rawDB, "notes"), readStore(rawDB, "tasks"), readStore(rawDB, "events"), rawDB.entries("meta")]);
  const sync = (map, list) => {
    const seen = new Set();
    for (const r of list) { seen.add(r.id); const cur = map.get(r.id); if (cur) assignInPlace(cur, r); else map.set(r.id, r); }
    for (const id of [...map.keys()]) if (!seen.has(id)) map.delete(id);
  };
  sync(state.notes, notes); sync(state.tasks, tasks); sync(state.events, events);
  Object.assign(state, META_DEFAULTS());
  for (const [k, v] of meta) setMeta(k, v);
  if (!state.lists.includes("Inbox")) state.lists.unshift("Inbox");
  for (const n of state.notes.values()) if (unlocked.has(n.id)) await refreshLockedCopy(n);
  emit("notes"); emit("tasks"); emit("events");
  for (const k of META_KEYS) emit("meta:" + k, state[k]);
}
if (bc) bc.onmessage = (e) => { applyRemote(e.data).catch((err) => console.error(err)); };

/* ------------------------------------------------------------------ notes */
// A note made on this device carries its mark (see trust.js); importers pass
// { mark: null } so what came from a file is treated as not written here.
export function newNote(fields = {}) {
  const now = Date.now();
  const n = { id: uid(), title: "", body: "", folder: "", tags: [], color: "", pinned: false, archived: false, trashed: null,
    created: now, updated: now, locked: null, daily: null, ...fields };
  n.mark = fields.mark === null ? null : markFor(n.id);
  return n;
}
// Derived data kept on the note for fast lists/search.
function derive(n) {
  titleIdx = null;
  if (n.locked) return n;
  n.tags = [...new Set([...(n.manualTags || []), ...extractTags(n.body)])];
  n.links = extractWikiLinks(n.body);
  n.atts = attachmentIds(n.body);
  return n;
}
export async function saveNote(n, { touch = true, quiet = false } = {}) {
  if (touch) n.updated = Date.now();
  derive(n);
  state.notes.set(n.id, n);
  await db.put("notes", n.id, n);
  announce("note", n.id);
  if (!quiet) emit("notes", n);
  return n;
}
export const noteTitle = (n) => (n.title && n.title.trim()) || (n.locked ? "Locked note" : guessTitle(n.body)) || "Untitled";
export const liveNotes = () => [...state.notes.values()].filter((n) => !n.trashed);
export async function trashNote(n) { n.trashed = Date.now(); n.pinned = false; await saveNote(n, { touch: false }); }
export async function restoreNote(n) { n.trashed = null; await saveNote(n, { touch: false }); }
export async function deleteNoteForever(n) {
  state.notes.delete(n.id);
  titleIdx = null;
  unlocked.delete(n.id);
  await db.del("notes", n.id);
  await db.del("versions", n.id);
  announce("note", n.id);
  for (const a of n.atts || []) if (!isAttachmentUsed(a)) { await filesDB.del("files", a).catch(() => {}); revokeFileURL(a); }
  emit("notes");
}
const isAttachmentUsed = (id) => [...state.notes.values()].some((n) => (n.atts || []).includes(id));
export async function purgeTrash() {
  const cutoff = Date.now() - 30 * 86400000;
  for (const n of [...state.notes.values()]) if (n.trashed && n.trashed < cutoff) await deleteNoteForever(n);
  for (const t of [...state.tasks.values()]) if (t.trashed && t.trashed < cutoff) { state.tasks.delete(t.id); await db.del("tasks", t.id); announce("task", t.id); }
}
// Title → newest live note, built once and dropped whenever notes change, so a
// note with 1,000 [[links]] no longer scans every note once per link.
let titleIdx = null;
on("notes", () => { titleIdx = null; });
on("remote", () => { titleIdx = null; });
function titleIndex() {
  if (titleIdx && titleIdx.size === state.notes.size) return titleIdx.map;
  const map = new Map();
  for (const n of state.notes.values()) {
    if (n.trashed) continue;
    const k = noteTitle(n).toLowerCase(), cur = map.get(k);
    if (!cur || n.updated > cur.updated) map.set(k, n);
  }
  titleIdx = { map, size: state.notes.size };
  return map;
}
export function findNoteByTitle(title) {
  const t = String(title).trim().toLowerCase();
  const n = titleIndex().get(t) || null;
  // Guard against in-place edits that skipped the usual save path.
  if (n && (n.trashed || noteTitle(n).toLowerCase() !== t || state.notes.get(n.id) !== n)) { titleIdx = null; return titleIndex().get(t) || null; }
  return n;
}
export function backlinks(n) {
  const t = noteTitle(n).toLowerCase();
  return liveNotes().filter((o) => o.id !== n.id && (o.links || []).some((l) => l.toLowerCase() === t));
}
// Block references: id → { id, text, noteId } for every " ^id" block in live notes.
let blockCache = null;
on("notes", () => { blockCache = null; });
export function blockIndex() {
  if (blockCache) return blockCache;
  blockCache = new Map();
  for (const n of state.notes.values()) {
    if (n.trashed || n.locked || !n.body || !n.body.includes("^")) continue;
    for (const b of extractBlocks(n.body)) if (!blockCache.has(b.id)) blockCache.set(b.id, { ...b, noteId: n.id });
  }
  return blockCache;
}
export function allTags() {
  const m = new Map();
  for (const n of liveNotes()) for (const t of n.tags || []) m.set(t, (m.get(t) || 0) + 1);
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}
export function allFolders() {
  const s = new Set(state.folders);
  for (const n of liveNotes()) if (n.folder) s.add(n.folder);
  return [...s].sort((a, b) => a.localeCompare(b));
}

/* --------------------------------------------------------------- versions */
// Snapshots per note: kept when the text changed and the last one is 5+ min
// old (or forced, e.g. Ctrl+S / before restoring). Max 60 per note.
const snapQueue = new Map(); // one snapshot write per note at a time
export function snapshot(n, force = false) {
  if (n.locked) return Promise.resolve();
  const run = async () => {
    if (n.locked) return; // locked while this snapshot waited
    const list = (await db.get("versions", n.id)) || [];
    if (n.locked) return;
    const next = nextVersions(list, n, force);
    if (next.length === list.length && next[next.length - 1] === list[list.length - 1]) return;
    await db.put("versions", n.id, next);
  };
  const p = (snapQueue.get(n.id) || Promise.resolve()).then(run, run);
  snapQueue.set(n.id, p.catch(() => {}));
  return p;
}
// Round 7: notes locked before this round kept their plain-text version
// history; drop it once (and whenever a locked note arrives from a merge).
export async function purgeLockedHistory(ids = null) {
  const list = ids || [...state.notes.values()].filter((n) => n.locked).map((n) => n.id);
  if (!list.length) return 0;
  let k = 0;
  const todo = ids ? list : lockedWithHistory([...state.notes.values()], await db.keys("versions").catch(() => []));
  for (const id of todo) {
    try { await rawDB.del("versions", id); k++; } catch {}
  }
  return k;
}
export const versions = async (id) => ((await db.get("versions", id)) || []).slice().reverse();

/* -------------------------------------------------------------- attachments */
// Round 7: only image and audio types are kept as they are; anything else is
// stored as opaque bytes, so an attachment can never be opened as a web page
// (an .html or .xhtml file would run its scripts as FreeNotes).
export async function putFile(blob, name = "") {
  const id = uid();
  const type = safeAttachmentType(blob.type, name);
  if (type !== blob.type) blob = new Blob([blob], { type });
  await filesDB.put("files", id, { blob, name, type, size: blob.size, t: Date.now() });
  return id;
}
const urlCache = new Map();
export async function fileURL(id) {
  if (urlCache.has(id)) return urlCache.get(id);
  const rec = await filesDB.get("files", id).catch(() => null);
  if (!rec) return null;
  const v = { url: URL.createObjectURL(rec.blob), type: rec.type, name: rec.name, size: rec.size };
  urlCache.set(id, v);
  return v;
}
export const getFile = (id) => filesDB.get("files", id);
export function revokeFileURL(id) { const v = urlCache.get(id); if (v) { try { URL.revokeObjectURL(v.url); } catch {} urlCache.delete(id); } }

/* ------------------------------------------------------------------ tasks */
export function newTask(fields = {}) {
  return { id: uid(), title: "", notes: "", due: null, time: null, priority: 0, tags: [], list: "Inbox", subtasks: [],
    status: "todo", done: false, completedAt: null, recur: null, remind: null, reminded: null, order: Date.now(), created: Date.now(), trashed: null, ...fields };
}
export async function saveTask(t, quiet) {
  t.updated = Date.now();
  if (t.list && !state.lists.includes(t.list)) { state.lists.push(t.list); saveMeta("lists"); }
  state.tasks.set(t.id, t);
  await db.put("tasks", t.id, t);
  announce("task", t.id);
  if (!quiet) emit("tasks", t);
  return t;
}
export async function deleteTask(t) { state.tasks.delete(t.id); await db.del("tasks", t.id); announce("task", t.id); emit("tasks"); }
export const liveTasks = () => [...state.tasks.values()].filter((t) => !t.trashed);
async function logDone(t) {
  state.log.push({ t: Date.now(), id: t.id, title: t.title, d: todayYmd() });
  if (state.log.length > 5000) state.log.splice(0, state.log.length - 5000);
  await saveMeta("log");
}
// Completing a repeating task moves it to its next date instead (and logs it).
export async function completeTask(t, done = true) {
  if (done && t.recur && t.due) {
    const next = nextOccurrence(t.recur, t.recurStart || t.due, t.due);
    await logDone(t);
    if (next) {
      t.recurStart = t.recurStart || t.due;
      t.due = next;
      t.reminded = null;
      t.subtasks = (t.subtasks || []).map((s) => ({ ...s, done: false }));
      t.status = "todo";
      await saveTask(t);
      return { next };
    }
  }
  t.done = done;
  t.status = done ? "done" : (t.status === "done" ? "todo" : t.status);
  t.completedAt = done ? Date.now() : null;
  if (done) await logDone(t);
  else { state.log = state.log.filter((x) => !(x.id === t.id && x.d === todayYmd())); await saveMeta("log"); }
  await saveTask(t);
  return {};
}
export function streak() {
  const days = new Set(state.log.map((x) => x.d));
  let n = 0, d = todayYmd();
  if (!days.has(d)) d = addDays(d, -1);
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

/* ----------------------------------------------------------------- events */
export function newEvent(fields = {}) {
  const today = todayYmd();
  return { id: uid(), title: "", start: today, end: today, allDay: false, startTime: "09:00", endTime: "10:00", color: "", category: "",
    location: "", notes: "", recur: null, exdates: [], remind: null, created: Date.now(), ...fields };
}
export async function saveEvent(e) {
  e.updated = Date.now();
  if (e.category && !state.categories.includes(e.category)) { state.categories.push(e.category); saveMeta("categories"); }
  state.events.set(e.id, e);
  await db.put("events", e.id, e);
  announce("event", e.id);
  emit("events", e);
  return e;
}
export async function deleteEvent(e) { state.events.delete(e.id); await db.del("events", e.id); announce("event", e.id); emit("events"); }

/* ------------------------------------------------------------ everything */
// { versions: true } adds each note's version history (round 6; off by default
// because it can make the file many times bigger).
export async function exportAll({ versions: withVersions = false } = {}) {
  let hist;
  if (withVersions) {
    hist = {};
    for (const [id, list] of await db.entries("versions")) {
      const n = state.notes.get(id);
      if (n && !n.locked && Array.isArray(list) && list.length) hist[id] = list;
    }
  }
  return { app: "FreeNotes", format: 1, exported: new Date().toISOString(), ...(hist ? { versions: hist } : {}),
    notes: [...state.notes.values()], tasks: [...state.tasks.values()], events: [...state.events.values()],
    folders: state.folders, templates: state.templates, lists: state.lists, categories: state.categories,
    ...Object.fromEntries(META_KEYS.filter((k) => !["folders", "templates", "lists", "categories"].includes(k)).map((k) => [k, state[k]])) };
}
export async function importAll(data) {
  muted++;
  try { return await importAllInner(data); } finally { muted--; announce("all"); }
}
// Records from a file go through the same normalising as stored ones.
function cleanImport(data) {
  const out = { ...data };
  for (const s of ["notes", "tasks", "events"]) out[s] = Array.isArray(data[s]) ? data[s].map((x) => normalizeIn(s, x)).filter(Boolean) : [];
  for (const k of META_KEYS) { if (data[k] == null) continue; const v = normalizeMeta(k, data[k]); if (v === undefined) delete out[k]; else out[k] = v; }
  return out;
}
async function importAllInner(data) {
  data = cleanImport(data);
  let n = 0;
  const lockedIn = [];
  for (const x of data.notes || []) { if (!x.id) continue; await saveNote(x, { touch: false, quiet: true }); n++; if (x.locked) lockedIn.push(x.id); }
  await purgeLockedHistory(lockedIn);
  for (const x of data.tasks || []) { if (!x.id) continue; await saveTask(x, true); n++; }
  for (const x of data.events || []) { if (!x.id) continue; state.events.set(x.id, x); await db.put("events", x.id, x); n++; }
  for (const k of ["folders", "templates", "lists", "categories"]) if (Array.isArray(data[k])) {
    const merged = k === "templates" ? [...state[k], ...data[k].filter((t) => !state[k].some((s) => s.id === t.id))] : [...new Set([...state[k], ...data[k]])];
    state[k] = merged; await saveMeta(k);
  }
  for (const k of META_KEYS) if (!["folders", "templates", "lists", "categories"].includes(k) && data[k] != null) { state[k] = mergeMeta(k, state[k], data[k]); await saveMeta(k); }
  await importVersions(data.versions);
  emit("notes"); emit("tasks"); emit("events");
  return n;
}
// Merge data from another device: newer copy of each item wins, nothing is deleted.
export async function mergeAll(data) {
  muted++;
  try { return await mergeAllInner(data); } finally { muted--; announce("all"); }
}
async function mergeAllInner(data) {
  data = cleanImport(data);
  const res = { notes: 0, tasks: 0, events: 0, meta: 0, skipped: 0 };
  const n = mergeRecords(state.notes, data.notes);
  for (const x of n.write) { derive(x); state.notes.set(x.id, x); await db.put("notes", x.id, x); }
  await purgeLockedHistory(n.write.filter((x) => x.locked).map((x) => x.id));
  const t = mergeRecords(state.tasks, data.tasks);
  for (const x of t.write) { state.tasks.set(x.id, x); await db.put("tasks", x.id, x); }
  const e = mergeRecords(state.events, data.events);
  for (const x of e.write) { state.events.set(x.id, x); await db.put("events", x.id, x); }
  res.notes = n.write.length; res.tasks = t.write.length; res.events = e.write.length;
  res.skipped = n.same + n.older + t.same + t.older + e.same + e.older;
  for (const k of META_KEYS) {
    if (data[k] == null) continue;
    const before = JSON.stringify(state[k]);
    state[k] = mergeMeta(k, state[k], data[k]);
    if (JSON.stringify(state[k]) !== before) { res.meta++; await saveMeta(k); }
  }
  if (!state.lists.includes("Inbox")) state.lists.unshift("Inbox");
  res.versions = await importVersions(data.versions);
  emit("notes"); emit("tasks"); emit("events");
  return res;
}
// Version history from an export, merged into this device's (round 6).
async function importVersions(hist) {
  if (!hist || typeof hist !== "object") return 0;
  let k = 0;
  for (const [id, list] of Object.entries(hist)) {
    if (!state.notes.has(id) || state.notes.get(id).locked || !Array.isArray(list)) continue;
    const merged = mergeVersionLists(await db.get("versions", id), list);
    if (merged.length) { await db.put("versions", id, merged); k++; }
  }
  return k;
}
export async function wipeAll() {
  await Promise.all(["notes", "tasks", "events", "versions", "meta"].map((s) => db.clear(s)));
  await filesDB.clear("files");
  state.notes.clear(); state.tasks.clear(); state.events.clear();
  Object.assign(state, META_DEFAULTS());
  unlocked.clear();
  for (const id of [...urlCache.keys()]) revokeFileURL(id);
  emit("notes"); emit("tasks"); emit("events");
  announce("all");
}

// Run a bulk change (zip / Markdown import) without a broadcast per record.
export async function batch(fn) {
  muted++;
  try { return await fn(); } finally { muted--; announce("all"); }
}
