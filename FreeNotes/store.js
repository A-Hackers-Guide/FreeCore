// FreeNotes data: notes, tasks, events and their history live in IndexedDB
// "freenotes" (included in the suite's one-file backup); big attachments
// (images, sketches, voice memos) in "freenotes-files" (left out of backups to
// keep them small). Small view preferences use localStorage "freenotes.*".
import { openDB, makeStore, uid } from "../core/core.js";
import { extractTags, extractWikiLinks, guessTitle, attachmentIds } from "./md.js";
import { todayYmd, addDays } from "./dates.js";
import { nextOccurrence } from "./recur.js";
import { extractBlocks } from "./outline.js";
import { mergeRecords, mergeMeta } from "./merge.js";

export const db = openDB("freenotes", ["notes", "tasks", "events", "versions", "meta"]);
export const filesDB = openDB("freenotes-files", ["files"]);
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
export async function load() {
  const [notes, tasks, events, meta] = await Promise.all([db.all("notes"), db.all("tasks"), db.all("events"), db.entries("meta")]);
  for (const n of notes) state.notes.set(n.id, n);
  for (const t of tasks) state.tasks.set(t.id, t);
  for (const e of events) state.events.set(e.id, e);
  for (const [k, v] of meta) {
    if (!META_KEYS.includes(k) || v == null) continue;
    if (k === "cards" && (typeof v !== "object" || Array.isArray(v))) continue; // newer key: ignore anything malformed
    if (k === "projects" && !Array.isArray(v)) continue;
    state[k] = v;
  }
  if (!state.lists.includes("Inbox")) state.lists.unshift("Inbox");
  state.loaded = true;
  await purgeTrash();
  emit("loaded");
}
export const saveMeta = (k) => { emit("meta:" + k, state[k]); return db.put("meta", k, state[k]); };

/* ------------------------------------------------------------------ notes */
export function newNote(fields = {}) {
  const now = Date.now();
  return { id: uid(), title: "", body: "", folder: "", tags: [], color: "", pinned: false, archived: false, trashed: null,
    created: now, updated: now, locked: null, daily: null, ...fields };
}
// Derived data kept on the note for fast lists/search.
function derive(n) {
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
  if (!quiet) emit("notes", n);
  return n;
}
export const noteTitle = (n) => (n.title && n.title.trim()) || (n.locked ? "Locked note" : guessTitle(n.body)) || "Untitled";
export const liveNotes = () => [...state.notes.values()].filter((n) => !n.trashed);
export async function trashNote(n) { n.trashed = Date.now(); n.pinned = false; await saveNote(n, { touch: false }); }
export async function restoreNote(n) { n.trashed = null; await saveNote(n, { touch: false }); }
export async function deleteNoteForever(n) {
  state.notes.delete(n.id);
  unlocked.delete(n.id);
  await db.del("notes", n.id);
  await db.del("versions", n.id);
  for (const a of n.atts || []) if (!isAttachmentUsed(a)) await filesDB.del("files", a).catch(() => {});
  emit("notes");
}
const isAttachmentUsed = (id) => [...state.notes.values()].some((n) => (n.atts || []).includes(id));
export async function purgeTrash() {
  const cutoff = Date.now() - 30 * 86400000;
  for (const n of [...state.notes.values()]) if (n.trashed && n.trashed < cutoff) await deleteNoteForever(n);
  for (const t of [...state.tasks.values()]) if (t.trashed && t.trashed < cutoff) { state.tasks.delete(t.id); await db.del("tasks", t.id); }
}
export function findNoteByTitle(title) {
  const t = String(title).trim().toLowerCase();
  let best = null;
  for (const n of state.notes.values()) {
    if (n.trashed) continue;
    if (noteTitle(n).toLowerCase() === t) { if (!best || n.updated > best.updated) best = n; }
  }
  return best;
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
export async function snapshot(n, force = false) {
  if (n.locked) return;
  const list = (await db.get("versions", n.id)) || [];
  const last = list[list.length - 1];
  if (last && last.body === n.body && last.title === n.title) return;
  if (!force && last && Date.now() - last.t < 5 * 60000) { last.body = n.body; last.title = n.title; last.t = Date.now(); }
  else list.push({ t: Date.now(), title: n.title, body: n.body });
  while (list.length > 60) list.shift();
  await db.put("versions", n.id, list);
}
export const versions = async (id) => ((await db.get("versions", id)) || []).slice().reverse();

/* -------------------------------------------------------------- attachments */
export async function putFile(blob, name = "") {
  const id = uid();
  await filesDB.put("files", id, { blob, name, type: blob.type, size: blob.size, t: Date.now() });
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
  if (!quiet) emit("tasks", t);
  return t;
}
export async function deleteTask(t) { state.tasks.delete(t.id); await db.del("tasks", t.id); emit("tasks"); }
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
  emit("events", e);
  return e;
}
export async function deleteEvent(e) { state.events.delete(e.id); await db.del("events", e.id); emit("events"); }

/* ------------------------------------------------------------ everything */
export async function exportAll() {
  return { app: "FreeNotes", format: 1, exported: new Date().toISOString(),
    notes: [...state.notes.values()], tasks: [...state.tasks.values()], events: [...state.events.values()],
    folders: state.folders, templates: state.templates, lists: state.lists, categories: state.categories,
    ...Object.fromEntries(META_KEYS.filter((k) => !["folders", "templates", "lists", "categories"].includes(k)).map((k) => [k, state[k]])) };
}
export async function importAll(data) {
  let n = 0;
  for (const x of data.notes || []) { if (!x.id) continue; await saveNote(x, { touch: false, quiet: true }); n++; }
  for (const x of data.tasks || []) { if (!x.id) continue; await saveTask(x, true); n++; }
  for (const x of data.events || []) { if (!x.id) continue; state.events.set(x.id, x); await db.put("events", x.id, x); n++; }
  for (const k of ["folders", "templates", "lists", "categories"]) if (Array.isArray(data[k])) {
    const merged = k === "templates" ? [...state[k], ...data[k].filter((t) => !state[k].some((s) => s.id === t.id))] : [...new Set([...state[k], ...data[k]])];
    state[k] = merged; await saveMeta(k);
  }
  for (const k of META_KEYS) if (!["folders", "templates", "lists", "categories"].includes(k) && data[k] != null) { state[k] = mergeMeta(k, state[k], data[k]); await saveMeta(k); }
  emit("notes"); emit("tasks"); emit("events");
  return n;
}
// Merge data from another device: newer copy of each item wins, nothing is deleted.
export async function mergeAll(data) {
  const res = { notes: 0, tasks: 0, events: 0, meta: 0, skipped: 0 };
  const n = mergeRecords(state.notes, data.notes);
  for (const x of n.write) { derive(x); state.notes.set(x.id, x); await db.put("notes", x.id, x); }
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
  emit("notes"); emit("tasks"); emit("events");
  return res;
}
export async function wipeAll() {
  await Promise.all(["notes", "tasks", "events", "versions", "meta"].map((s) => db.clear(s)));
  await filesDB.clear("files");
  state.notes.clear(); state.tasks.clear(); state.events.clear();
  Object.assign(state, META_DEFAULTS());
  unlocked.clear();
  emit("notes"); emit("tasks"); emit("events");
}
