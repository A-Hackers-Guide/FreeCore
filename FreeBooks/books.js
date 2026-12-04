// FreeBooks library operations: add catalogue books, download them for
// offline reading, import the user's own files (kept on this device only),
// open a stored book.
import { h, toast, dialog, fmt, uid, persistStorage } from "../core/core.js";
import { getBook, saveBook, putFile, getFile, files, patchBook, emit, guard } from "./store.js";
import { downloadItem } from "./sources.js";
import { openBookFile, formatOf } from "./formats.js";
import { canUnzip } from "./zip.js";
import { currentProfileId } from "./profiles.js";

const authorOf = (item) => (item.authors || []).map((a) => a.name).join(", ") || item.author || "";

// Library record for a catalogue item (not downloaded yet).
export function recordFor(item) {
  return {
    id: item.key, title: item.title, author: authorOf(item), lang: (item.langs || [])[0] || "",
    cover: item.cover || null, coverAlt: item.coverAlt || null, subjects: (item.subjects || []).slice(0, 8),
    source: { kind: item.source, id: item.gid || item.slug || item.ia || item.key, url: item.url, gid: item.gid || null, slug: item.slug || null, ia: item.ia || null, epub: item.epub || null, formats: item.formats ? pickFormats(item.formats) : null },
    format: null, size: 0, downloaded: false, added: Date.now(), status: null, shelves: [], readSec: 0,
  };
}
const pickFormats = (f) => Object.fromEntries(Object.entries(f).filter(([k]) => /epub|text\/plain/.test(k)));

export async function addToLibrary(item, status = "want") {
  let b = await getBook(item.key);
  if (!b) { b = recordFor(item); b.profile = currentProfileId(); }
  if (status) b.status = status;
  await saveBook(b);
  return b;
}

// Downloads a catalogue item with a progress dialog. Resolves with the book record.
const inflight = new Map();
export function download(item, opts = {}) {
  if (inflight.has(item.key)) return inflight.get(item.key);
  const p = doDownload(item, opts).finally(() => inflight.delete(item.key));
  inflight.set(item.key, p);
  return p;
}
async function doDownload(item, { images = true, quiet = false } = {}) {
  if (!canUnzip()) toast("This browser can't open EPUB files; FreeBooks will use plain text where possible.");
  const bar = h("div.dl-bar", h("i"));
  const label = h("p.small.muted", "Starting…");
  const sizeLabel = h("span.small.muted", "");
  let close = null;
  if (!quiet) dialog({ title: "Downloading " + (item.title.length > 40 ? item.title.slice(0, 38) + "…" : item.title), body: h("div.stack", label, bar, sizeLabel), actions: [{ label: "Hide" }], onOpen: (_b, c) => { close = c; } });
  try {
    const { blob, format, note } = await downloadItem(item, {
      images,
      onStep: (s) => { label.textContent = s; },
      onProgress: (got, total) => {
        bar.firstChild.style.width = total ? Math.round((got / total) * 100) + "%" : "50%";
        bar.classList.toggle("indet", !total);
        sizeLabel.textContent = fmt.bytes(got) + (total ? " of " + fmt.bytes(total) : "");
      },
    });
    label.textContent = "Preparing the book…";
    let b = (await getBook(item.key)) || Object.assign(recordFor(item), { profile: currentProfileId() });
    b.format = format; b.size = blob.size; b.downloaded = true; b.note = note || ""; b.downloadedAt = Date.now();
    if (!b.status) b.status = "reading";
    await putFile(b.id, blob);
    await enrichFromFile(b, blob);
    await saveBook(b);
    persistStorage();
    close && close();
    if (note) toast(note, { ms: 6000 });
    return b;
  } catch (e) {
    close && close();
    throw e;
  }
}

// Reads title/author/cover out of a stored file to fill in the record.
async function enrichFromFile(b, blob, { overwrite = false } = {}) {
  try {
    const book = await openBookFile(blob, b.format, b.title);
    const m = book.meta;
    if (overwrite || !b.title || b.title === "Untitled") b.title = m.title || b.title;
    if (overwrite || !b.author) b.author = m.author || b.author;
    if (!b.lang) b.lang = m.lang;
    if (m.description && !b.description) b.description = m.description;
    if (m.subjects && m.subjects.length && !(b.subjects || []).length) b.subjects = m.subjects;
    if (m.series && !b.series) b.series = { name: m.series, n: parseFloat(m.number) || null };
    if (m.rtl) b.rtl = true;
    if (book.pages) b.pages = book.pages.length;
    if (book.pageCount) b.pages = book.pageCount;
    b.chapters = book.spine.length;
    b.weightTotal = book.spine.reduce((s, x) => s + x.size, 0);
    const cb = await book.coverBlob().catch(() => null);
    // SVG covers often reference images inside the EPUB that a lone blob can't load; keep the online cover then.
    const svg = cb && /svg/.test(cb.type);
    if (cb && cb.size > 500 && !(svg && b.cover)) { await guard(files.put("files", "cover:" + b.id, cb)); b.hasCover = true; }
    book.close();
  } catch (e) { console.warn("FreeBooks: couldn't read book details", e); }
}

// Import the user's own files (EPUB, PDF, CBZ comics, FB2, TXT, HTML, Markdown). They stay on this device. Returns records.
export async function importFiles(list, extra = {}) {
  const out = [];
  for (const f of list) {
    // An e-reader's "My Clippings.txt": import the highlights instead of a book.
    if (/clipping/i.test(f.name) && /\.txt$/i.test(f.name) && f.size < 50e6) {
      const text = await f.text().catch(() => "");
      const clip = await import("./clippings.js");
      if (clip.looksLikeClippings(text)) { await clip.importClippingsText(text); continue; }
    }
    const format = formatOf(f.name, f.type);
    if (!format) { toast(`"${f.name}" isn't a book file FreeBooks can open (EPUB, PDF, CBZ, FB2, DOCX, TXT, HTML or Markdown).`); continue; }
    const id = "local:" + (await hashFile(f));
    let b = await getBook(id);
    if (b && b.downloaded) { out.push(b); continue; }
    const name = f.name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim();
    b = b || { id, title: name, author: "", lang: "", cover: null, subjects: [], source: { kind: "local", id: f.name, ...(extra.source || {}) }, added: Date.now(), status: "reading", shelves: [], readSec: 0, profile: currentProfileId() };
    b.format = format; b.size = f.size; b.downloaded = true; b.fileName = f.name;
    try { await putFile(id, f); }
    catch (e) { if (e.quota) break; toast(`Couldn't add "${f.name}": ${e.message}`); continue; }
    await enrichFromFile(b, f, { overwrite: true });
    if (!b.title) b.title = name;
    await saveBook(b);
    out.push(b);
  }
  if (out.length) { persistStorage(); toast(out.length === 1 ? `Added "${out[0].title}".` : `Added ${out.length} books.`); }
  return out;
}

async function hashFile(f) {
  const head = await f.slice(0, 65536).arrayBuffer();
  try {
    const d = await crypto.subtle.digest("SHA-1", head);
    return Array.from(new Uint8Array(d).slice(0, 8), (x) => x.toString(16).padStart(2, "0")).join("") + f.size.toString(36);
  } catch { return uid(); }
}

// Opens a stored book for reading.
export async function openStored(id) {
  const b = await getBook(id);
  if (!b) throw new Error("That book isn't in your library any more.");
  if (!b.downloaded) throw Object.assign(new Error("Not downloaded"), { needsDownload: true, record: b });
  const blob = await getFile(id);
  if (!blob) { await patchBook(id, { downloaded: false }); throw Object.assign(new Error("The book file is missing (the browser may have cleared storage). Download it again."), { needsDownload: true, record: b }); }
  const book = await openBookFile(blob, b.format, b.title);
  return { record: b, book };
}

// Re-downloadable catalogue item from a library record.
export function itemFromRecord(b) {
  const s = b.source || {};
  return { key: b.id, source: s.kind, gid: s.gid, slug: s.slug, ia: s.ia, epub: s.epub, formats: s.formats || {}, title: b.title, authors: b.author ? [{ name: b.author }] : [], cover: b.cover, url: s.url };
}

export function bookStatusChanged(id) { emit("books", { id }); }
