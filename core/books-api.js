// FreeCore books API: READ-ONLY access to the FreeBooks library on this device,
// for the other Free apps (e.g. FreeMusic's Study Mix reading a chapter aloud
// over music). All apps share one origin, so this reads FreeBooks' IndexedDB
// directly; it never creates, changes or deletes anything, and never touches
// the network.
//
//   import { listBooks, getChapters, getChapterText } from "../core/books-api.js";
//   const books = await listBooks();                    // [{ id, title, author, scanned, chapters, ... }]
//   const chapters = await getChapters(books[0].id);    // [{ index, title, chars }]
//   const text = await getChapterText(books[0].id, 0);  // plain text of chapter 0
//   location.href = bookUrl(books[0].id);               // open it in FreeBooks
//
// listBooks({ scannedOnly, readable, profile })
//   readable (default true): only books whose file is on this device and has text (not PDF/comics).
//   scannedOnly: only books made with "Scan a textbook".
//   profile: a FreeBooks profile id to filter by (books record which profile added them; "*" = everyone).
// getChapters(id) / getChapterText(id, index) / getBookText(id) -> [{ title, text }]
// Scanned books keep a ready-made plain-text copy ("text:<id>"); other books (EPUB,
// TXT, HTML, Markdown, FB2, DOCX) are parsed with FreeBooks' own reader code on
// first use (needs a page with a DOM; FreeBooks' files must be reachable, i.e.
// online or cached).

const DB = "freebooks", FILES = "freebooks-files";
const TEXT_FORMATS = new Set(["epub", "txt", "html", "md", "fb2", "fb2z", "docx"]);

// Opens an existing database read-only; never creates one (resolves null if missing).
function openExisting(name) {
  return new Promise((resolve) => {
    let created = false, req;
    try { req = indexedDB.open(name); } catch { return resolve(null); }
    req.onupgradeneeded = () => { created = true; try { req.transaction.abort(); } catch {} };
    req.onerror = req.onblocked = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      if (created) { db.close(); return resolve(null); }
      resolve(db);
    };
  });
}
async function read(name, store, key, all = false) {
  const db = await openExisting(name);
  if (!db) return all ? [] : undefined;
  try {
    if (!db.objectStoreNames.contains(store)) return all ? [] : undefined;
    return await new Promise((resolve) => {
      const os = db.transaction(store, "readonly").objectStore(store);
      const r = all ? os.getAll() : os.get(key);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(all ? [] : undefined);
    });
  } catch { return all ? [] : undefined; }
  finally { db.close(); }
}

const str = (v, max = 500) => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const BASE = new URL("../FreeBooks/", import.meta.url);
export const bookUrl = (id) => BASE.href + "#/read/" + encodeURIComponent(id);

function summary(b) {
  return {
    id: str(b.id, 300), title: str(b.title) || "Untitled", author: str(b.author), lang: str(b.lang, 20),
    subjects: Array.isArray(b.subjects) ? b.subjects.filter((s) => typeof s === "string").slice(0, 20) : [],
    format: str(b.format, 10), downloaded: !!b.downloaded, scanned: !!b.scanned, pages: num(b.pages), chapters: num(b.chapters),
    status: str(b.status, 20) || null, added: num(b.added), updated: num(b.updated), lastOpened: num(b.lastOpened),
    profile: str(b.profile, 100) || "main", route: "#/read/" + encodeURIComponent(str(b.id, 300)),
  };
}

export async function listBooks({ scannedOnly = false, readable = true, profile = null } = {}) {
  const all = (await read(DB, "books", undefined, true)) || [];
  return all.filter((b) => b && typeof b.id === "string")
    .filter((b) => !scannedOnly || b.scanned)
    .filter((b) => !readable || (b.downloaded && TEXT_FORMATS.has(b.format)))
    .filter((b) => !profile || !b.profile || b.profile === "*" || b.profile === profile)
    .map(summary)
    .sort((a, b) => (b.lastOpened || b.updated) - (a.lastOpened || a.updated));
}
export async function getBook(id) { const b = await read(DB, "books", String(id)); return b && typeof b.id === "string" ? summary(b) : null; }

// One parsed book kept in memory (the last asked for).
let last = { id: null, chapters: null };
export async function getBookText(id) {
  id = String(id);
  if (last.id === id) return last.chapters;
  const b = await read(DB, "books", id);
  if (!b || !b.downloaded) return [];
  let chapters = null;
  const cached = await read(FILES, "files", "text:" + id);
  if (cached && cached.v === 1 && Array.isArray(cached.chapters)) {
    chapters = cached.chapters.map((c) => ({ title: str(c && c.title, 300), text: typeof (c && c.text) === "string" ? c.text : "" }));
  } else if (TEXT_FORMATS.has(b.format) && typeof document !== "undefined") {
    const blob = await read(FILES, "files", id);
    if (!(blob instanceof Blob)) return [];
    const { openBookFile } = await import("../FreeBooks/formats.js");
    const book = await openBookFile(blob, b.format, str(b.title) || "Untitled");
    chapters = [];
    try {
      for (let i = 0; i < book.spine.length; i++) {
        const el = await book.chapter(i);
        // Paragraph breaks survive as blank lines; footnote markers and images go.
        el.querySelectorAll("img, svg, sup a, script, style").forEach((n) => n.remove());
        el.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li, blockquote, div, br").forEach((n) => n.after("\n\n"));
        const text = el.textContent.replace(/[ \t ]+/g, " ").replace(/\n\s*\n\s*/g, "\n\n").trim();
        const toc = (book.toc || []).find((t) => t.href.split("#")[0] === book.spine[i].href);
        if (text) chapters.push({ title: str((toc && toc.label) || book.spine[i].title || `Part ${chapters.length + 1}`, 300), text });
      }
    } finally { try { book.close(); } catch {} }
  }
  last = { id, chapters: chapters || [] };
  return last.chapters;
}
export async function getChapters(id) { return (await getBookText(id)).map((c, index) => ({ index, title: c.title, chars: c.text.length })); }
export async function getChapterText(id, index) { const c = (await getBookText(id))[index | 0]; return c ? c.text : ""; }
