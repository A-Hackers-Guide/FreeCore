// FreeBooks scanning: where scans live, and turning a scan into a library book.
//   IndexedDB "freebooks-scans" (on this device only; big, so not in the suite backup)
//     sessions: { id, title, subject, lang, bookId, pages: [pageId], created, updated }
//     pages:    { id, session, photo (Blob, the photo scaled to <= 2400 px), photoW, photoH,
//                 corners [[x,y] TL TR BR BL] in photo pixels, turns (quarter turns clockwise),
//                 img (Blob, flattened + enhanced page), w, h, thumb (Blob), blur, dark,
//                 status: "pending" | "done" | "error", ocr: { lines, conf, width, height, ms, lang }, edited (text) | null, error }
//   The saved book is an HTML file in "freebooks-files" like any imported book (chapters as <section><h2>),
//   plus "text:<bookId>" = { v: 1, chapters: [{ title, text }] } so other apps can read it quickly (core/books-api.js).
import { openDB, uid } from "../core/core.js";
import { getBook, saveBook, putFile, files, guard, forgetCover, emit } from "./store.js";
import { analyzePages, assemble, esc } from "./scan-text.js";
import { currentProfileId } from "./profiles.js";

export const sdb = openDB("freebooks-scans", ["sessions", "pages"]);

export const getSession = (id) => sdb.get("sessions", id);
export async function allSessions() { return ((await sdb.all("sessions")) || []).filter((s) => s && s.id).sort((a, b) => (b.updated || 0) - (a.updated || 0)); }
export async function saveSession(s) { s.updated = Date.now(); await guard(sdb.put("sessions", s.id, s)); emit("scan", { session: s.id }); return s; }
export async function newSession({ title = "", subject = "", lang = "eng", bookId = null } = {}) {
  return saveSession({ id: uid(), title, subject, lang, bookId, pages: [], created: Date.now() });
}
export async function deleteSession(id) {
  const s = await getSession(id);
  if (s) for (const p of s.pages || []) await sdb.del("pages", p);
  await sdb.del("sessions", id);
  emit("scan", { session: id, removed: true });
}

export const getPage = (id) => sdb.get("pages", id);
export async function savePage(p) { await guard(sdb.put("pages", p.id, p)); emit("scan", { session: p.session, page: p.id }); return p; }
export async function sessionPages(s) { const out = []; for (const id of s.pages || []) { const p = await getPage(id); if (p) out.push(p); } return out; }
export async function addPage(sessionId, page) {
  const s = await getSession(sessionId);
  if (!s) throw new Error("That scan was removed.");
  page.id = page.id || uid();
  page.session = sessionId;
  await savePage(page);
  s.pages = [...(s.pages || []), page.id];
  await saveSession(s);
  return page;
}
export async function removePage(sessionId, pageId) {
  const s = await getSession(sessionId);
  if (s) { s.pages = s.pages.filter((x) => x !== pageId); await saveSession(s); }
  await sdb.del("pages", pageId);
}
export async function movePage(sessionId, pageId, by) {
  const s = await getSession(sessionId);
  if (!s) return;
  const i = s.pages.indexOf(pageId), j = Math.max(0, Math.min(s.pages.length - 1, i + by));
  if (i < 0 || i === j) return;
  s.pages.splice(i, 1); s.pages.splice(j, 0, pageId);
  await saveSession(s);
}

// Page texts for the book: the user's edits win; the rest come from one analysis
// over all pages (running heads and page numbers need every page to be found).
export function pageTexts(pages) {
  const ocr = pages.map((p) => ({ lines: (p.ocr && p.ocr.lines) || [], width: (p.ocr && p.ocr.width) || p.w || 0, height: (p.ocr && p.ocr.height) || p.h || 0 }));
  const auto = analyzePages(ocr);
  return pages.map((p, i) => (typeof p.edited === "string" ? p.edited : auto[i].text));
}

export function bookHtml({ title, subject, lang = "en", chapters }) {
  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><title>${esc(title)}</title>${subject ? `<meta name="description" content="${esc(subject)}">` : ""}</head><body>\n${chapters.map((c) => c.html).join("\n")}\n</body></html>`;
}
const HTML_LANG = { eng: "en", spa: "es", fra: "fr", deu: "de", ita: "it", por: "pt", nld: "nl", lat: "la" };

// Builds (or rebuilds) the library book for a scan. Returns the book record.
export async function saveScanBook(sessionId, { cover } = {}) {
  const s = await getSession(sessionId);
  if (!s) throw new Error("That scan was removed.");
  const pages = await sessionPages(s);
  if (!pages.length) throw new Error("Add at least one page first.");
  const title = (s.title || "").trim() || "Scanned book " + new Date(s.created || Date.now()).toLocaleDateString();
  const chapters = assemble(pageTexts(pages), { title });
  const lang = HTML_LANG[(s.lang || "eng").split("+")[0]] || "en";
  const html = bookHtml({ title, subject: s.subject, lang, chapters });
  const blob = new Blob([html], { type: "text/html" });
  const old = s.bookId ? await getBook(s.bookId) : null;
  const id = old ? old.id : "scan-" + s.id;
  await putFile(id, blob);
  await guard(files.put("files", "text:" + id, { v: 1, title, chapters: chapters.map((c) => ({ title: c.title, text: c.text })) }));
  let hasCover = old ? !!old.hasCover : false;
  if (cover && (!old || !old.customCover)) { await guard(files.put("files", "cover:" + id, cover)); forgetCover(id); hasCover = true; }
  const subjects = [...new Set([s.subject && s.subject.trim(), "Scanned"].filter(Boolean))];
  const b = old || { id, author: "", cover: null, added: Date.now(), status: "reading", shelves: [], readSec: 0, profile: currentProfileId() };
  Object.assign(b, {
    title: old && old.title && old.title !== old.scanTitle ? old.title : title, scanTitle: title,
    lang, subjects: old ? [...new Set([...(old.subjects || []).filter((x) => x !== old.scanSubject), ...subjects])] : subjects, scanSubject: s.subject || "",
    source: { kind: "local", origin: "scan", id: s.id }, format: "html", size: blob.size, downloaded: true, fileName: title + ".html",
    hasCover, scanned: true, scanId: s.id, pages: pages.length, chapters: chapters.length, weightTotal: chapters.reduce((n, c) => n + c.html.length, 0),
  });
  await saveBook(b);
  if (s.bookId !== id) { s.bookId = id; await saveSession(s); }
  return b;
}

// Called when a scanned book is removed from the library.
export async function forgetScanOf(book) {
  await files.del("files", "text:" + book.id).catch(() => {});
  if (book.scanId) await deleteSession(book.scanId).catch(() => {});
}
