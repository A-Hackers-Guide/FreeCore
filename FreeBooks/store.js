// FreeBooks storage. Everything stays on this device.
//   localStorage  "freebooks.*"      reader settings, goals, reading speed, recent searches
//   IndexedDB     "freebooks"        books (metadata), progress, highlights, bookmarks, shelves, stats, decks (flashcards)
//   IndexedDB     "freebooks-files"  downloaded books, imported files + extracted covers (big; on this device only; not in suite backup)
import { makeStore, openDB, uid, toast } from "../core/core.js";
import { isQuotaError, mergeBookPrefs, pickBookPrefs, BOOK_PREF_KEYS } from "./logic.js";
import { normSetting, normBook, normHighlight, normBookmark, normShelf, normProgress, normProgressMap, normStats, normStatsDay } from "./safe.js";

// Every value read back is checked (safe.js): a restored backup may hold
// anything, and the app must never render or fetch what a hand-edited file says.
const rawStore = makeStore("freebooks");
const checked = (k, v, def) => normSetting(k, v, def, { readerDefaults: READER_DEFAULTS });
export const store = {
  ...rawStore,
  get: (k, def) => checked(k, rawStore.get(k, def), def),
  update(k, def, fn) { const v = fn(store.get(k, def)); rawStore.set(k, v); return v; },
  on: (k, f) => rawStore.on(k, (v) => f(checked(k, v, undefined))),
};
// Version 2 added "decks" (flashcards, one record per book id). Older databases get the store on upgrade; nothing else opens this one with a version.
export const db = openDB("freebooks", ["books", "progress", "highlights", "bookmarks", "shelves", "stats", "decks"], 2);
export const files = openDB("freebooks-files", ["files"]);

/* ------------------------------------------------------------ events */
const subs = new Map();
export function on(evt, fn) { if (!subs.has(evt)) subs.set(evt, new Set()); subs.get(evt).add(fn); return () => subs.get(evt).delete(fn); }
export function emit(evt, data) { (subs.get(evt) || []).forEach((f) => { try { f(data); } catch (e) { console.error(e); } }); }

/* ------------------------------------------------------------- books */
// Book record:
// { id, title, author, lang, cover (url) | hasCover (blob in files), source: { kind, id, url, page },
//   format: epub|txt|html|md|fb2|fb2z|pdf|cbz, size, downloaded, added, updated, lastOpened, status: want|reading|finished|dnf|null,
//   shelves: [shelfId], subjects: [], readSec, finishedAt, note,
//   rating (0.5-5), review, moods: [], pace: slow|medium|fast, series: { name, n }, profile: id|"*", pages, rtl,
//   tags: [lower-case strings], year, publisher, translator, edition, citeUrl (round 4: metadata editor; all optional) }
export async function allBooks() { return ((await db.all("books")) || []).map(normBook).filter(Boolean); }
export const getBook = async (id) => normBook(await db.get("books", id));
export async function saveBook(book) {
  book.updated = Date.now();
  await guard(db.put("books", book.id, book));
  emit("books", book);
  return book;
}
export async function patchBook(id, patch) {
  const b = await getBook(id);
  if (!b) return null;
  Object.assign(b, typeof patch === "function" ? patch(b) || {} : patch);
  return saveBook(b);
}
export async function removeBook(id, { keepRecord = false } = {}) {
  await files.del("files", id).catch(() => {});
  await files.del("files", "cover:" + id).catch(() => {});
  forgetCover(id); // release the cover's blob: URL too
  if (keepRecord) { await patchBook(id, { downloaded: false, size: 0 }); return; }
  const rec = await getBook(id);
  if (rec && rec.scanned) await import("./scan-store.js").then((m) => m.forgetScanOf(rec)).catch(() => {});
  await db.del("books", id);
  await db.del("progress", id);
  for (const [k, h] of await db.entries("highlights")) if (h && h.bookId === id) await db.del("highlights", k);
  for (const [k, b] of await db.entries("bookmarks")) if (b && b.bookId === id) await db.del("bookmarks", k);
  emit("books", { id, removed: true });
}

export async function putFile(id, blob) { await guard(files.put("files", id, blob)); }

/* ------------------------------------------------------- storage full */
// IndexedDB quota errors are cryptic ("QuotaExceededError"): say what to do instead.
export const STORAGE_FULL = "Not enough storage space on this device for that. Remove downloads of books you've finished (they stay in your library and can be downloaded again), then try again.";
let lastQuotaToast = 0;
export function storageFullToast() {
  if (Date.now() - lastQuotaToast < 4000) return;
  lastQuotaToast = Date.now();
  toast(STORAGE_FULL, { ms: 12000, id: "fb-quota", action: "Show downloads", onAction: () => { store.set("libFilter", "downloaded"); location.hash = "#/library?f=downloaded"; } });
}
export async function guard(p) {
  try { return await p; }
  catch (e) {
    if (!isQuotaError(e)) throw e;
    storageFullToast();
    throw Object.assign(new Error(STORAGE_FULL), { quota: true, cause: e });
  }
}
export const getFile = (id) => files.get("files", id);

// Object URLs for covers stored as blobs (imported files, extracted EPUB covers).
const coverUrls = new Map();
export async function coverUrl(book) {
  if (!book) return null;
  if (book.hasCover) {
    if (coverUrls.has(book.id)) return coverUrls.get(book.id);
    const b = await files.get("files", "cover:" + book.id).catch(() => null);
    // Stored covers carry whatever type the book claimed: hand out a picture-typed blob URL
    // (or a data: URL for SVG), never a document that would run as this app if opened on its own.
    if (b) { const u = await (await import("./formats.js")).safePictureUrl(b).catch(() => null); if (u) coverUrls.set(book.id, u); return u; }
  }
  return book.cover || null;
}

/* ---------------------------------------------------------- progress */
// { ch, off, pct, chPct, updated, chapters }
// Drop a cached cover object URL (after the cover was replaced or removed).
export function forgetCover(id) { const u = coverUrls.get(id); if (u) { URL.revokeObjectURL(u); coverUrls.delete(id); } }

export const getProgress = async (id) => normProgress(await db.get("progress", id));
export async function saveProgress(id, p) { p.updated = Date.now(); await guard(db.put("progress", id, p)).catch((e) => { if (!e.quota) throw e; }); emit("progress", { id, ...p }); }
export async function allProgress() { return normProgressMap(Object.fromEntries(await db.entries("progress"))); }

/* ------------------------------------------------- highlights / notes */
// { id, bookId, ch, start, end, text, color, note, created, chTitle }
const allOf = async (name, norm) => ((await db.all(name)) || []).map(norm).filter(Boolean);
export async function highlightsFor(bookId) { return (await allOf("highlights", normHighlight)).filter((h) => h.bookId === bookId).sort((a, b) => a.ch - b.ch || a.start - b.start); }
export async function allHighlights() { return (await allOf("highlights", normHighlight)).sort((a, b) => b.created - a.created); }
export async function saveHighlight(h) { if (!h.id) h.id = uid(); if (!h.created) h.created = Date.now(); await guard(db.put("highlights", h.id, h)); emit("highlights", h); return h; }
export async function deleteHighlight(id) { await db.del("highlights", id); emit("highlights", { id, removed: true }); }

/* ---------------------------------------------------------- bookmarks */
export async function bookmarksFor(bookId) { return (await allOf("bookmarks", normBookmark)).filter((b) => b.bookId === bookId).sort((a, b) => a.ch - b.ch || a.off - b.off); }
export async function saveBookmark(b) { if (!b.id) b.id = uid(); if (!b.created) b.created = Date.now(); await db.put("bookmarks", b.id, b); emit("bookmarks", b); return b; }
export async function deleteBookmark(id) { await db.del("bookmarks", id); emit("bookmarks", { id, removed: true }); }

/* ------------------------------------------------------------ shelves */
export async function allShelves() { return (await allOf("shelves", normShelf)).sort((a, b) => a.created - b.created); }
export async function saveShelf(s) { if (!s.id) s.id = uid(); if (!s.created) s.created = Date.now(); await db.put("shelves", s.id, s); emit("shelves", s); return s; }
export async function deleteShelf(id) {
  await db.del("shelves", id);
  for (const b of await allBooks()) if ((b.shelves || []).includes(id)) await patchBook(b.id, { shelves: b.shelves.filter((x) => x !== id) });
  emit("shelves", { id, removed: true });
}

/* -------------------------------------------------------------- stats */
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
let pendingStats = {};
let statsTimer = 0;
// Adds reading time/pages to today's tally (batched writes).
export function addStats({ sec = 0, pages = 0, words = 0, bookId = null }) {
  const k = today();
  const p = pendingStats[k] || (pendingStats[k] = { sec: 0, pages: 0, words: 0, books: {} });
  p.sec += sec; p.pages += pages; p.words += words;
  if (bookId) p.books[bookId] = (p.books[bookId] || 0) + sec;
  clearTimeout(statsTimer);
  statsTimer = setTimeout(flushStats, 4000);
}
export async function flushStats() {
  const batch = pendingStats;
  pendingStats = {};
  for (const [k, p] of Object.entries(batch)) {
    const cur = normStatsDay(await db.get("stats", k)) || { sec: 0, pages: 0, words: 0, books: {} };
    cur.sec += p.sec; cur.pages += p.pages; cur.words += p.words;
    for (const [b, s] of Object.entries(p.books)) cur.books[b] = (cur.books[b] || 0) + s;
    await db.put("stats", k, cur);
    for (const [b, s] of Object.entries(p.books)) await patchBook(b, (bk) => ({ readSec: (bk.readSec || 0) + s }));
  }
  if (Object.keys(batch).length) emit("stats");
}
addEventListener("pagehide", () => { flushStats(); });
export async function allStats() { return normStats(Object.fromEntries(await db.entries("stats"))); }

// Streak: consecutive days (ending today or yesterday) with at least `min` seconds read.
export function streakOf(stats, min = 60) {
  let n = 0;
  const d = new Date();
  if (!(stats[today(d)] && stats[today(d)].sec >= min)) d.setDate(d.getDate() - 1);
  while (stats[today(d)] && stats[today(d)].sec >= min) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* ------------------------------------------------------ reading speed */
export const wpm = () => store.get("wpm", 230);
export function learnSpeed(words, sec) {
  if (sec < 4 || sec > 300 || words < 20) return;
  const sample = Math.max(60, Math.min(900, words / (sec / 60)));
  const n = store.get("wpmSamples", 0);
  const w = n < 10 ? 0.25 : 0.08;
  store.set("wpm", Math.round(wpm() * (1 - w) + sample * w));
  store.set("wpmSamples", n + 1);
}

/* --------------------------------------------------- reader settings */
export const READER_DEFAULTS = {
  theme: "auto", font: "serif", size: 100, line: 1.6, margin: 2, justify: true, hyphens: true,
  mode: "paged", spread: "auto", anim: "slide", eink: false, brightness: 1, tapZones: true, awake: true,
  align: "auto", publisherFonts: false, rotation: "auto", paraSpace: false, bold: false,
  // Added later: reading ruler, bold word starts, e-ink full refresh every N pages,
  // notes sidebar, footnote pop-ups, read-aloud word highlighting and footnote skipping.
  ruler: false, rulerLines: 3, bionic: false, einkRefresh: 6, sidebar: false, footPop: true, ttsWords: true, ttsSkipNotes: true,
  // Round 3: night shift, letter/word spacing, line length, your own colours,
  // clock, tap-zone layouts, left-edge brightness and custom CSS.
  warm: "off", warmLevel: 0.35, warmFrom: 21, warmTo: 7, ls: 0, ws: 0, width: 0, customBg: "#f6f1e7", customFg: "#2b2b2b",
  clock: false, tapLayout: "sides", edgeBright: true, css: "",
};
// Round 6: a book can keep its own typography ("bookPrefs:<id>", on this device).
// While that book is open (setBookScope), those keys read from and write to the
// book's own settings; everything else stays shared by all books.
let bookScope = null;
export const bookPrefs = (id) => (id ? store.get("bookPrefs:" + id, null) : null);
export function setBookScope(id) { bookScope = id || null; }
export function readerPrefs() { return mergeBookPrefs({ ...READER_DEFAULTS, ...store.get("reader", {}) }, bookPrefs(bookScope)); }
export function setReaderPref(k, v) {
  const own = bookPrefs(bookScope);
  if (own && BOOK_PREF_KEYS.includes(k)) store.set("bookPrefs:" + bookScope, { ...own, [k]: v });
  else store.update("reader", {}, (o) => ({ ...o, [k]: v }));
  emit("readerPrefs", readerPrefs());
}
// Turn "these settings for this book only" on (starting from what's on screen now) or off.
export function setBookPrefsOn(id, on) {
  if (!id) return;
  if (on) store.set("bookPrefs:" + id, pickBookPrefs(readerPrefs()));
  else store.remove("bookPrefs:" + id);
  emit("readerPrefs", readerPrefs());
}

export const goal = () => ({ books: 12, minutes: 20, ...store.get("goal", {}) });
