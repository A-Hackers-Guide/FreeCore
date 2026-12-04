// "Books" notes from FreeBooks highlights. Read-only and defensive: FreeBooks'
// database is only peeked at (never created or changed); if it isn't there or
// looks different, we simply say there's nothing to import.
import { h, toast, dialog, peekDB } from "../core/core.js";
import { liveNotes, newNote, saveNote, noteTitle } from "./store.js";
import { todayYmd } from "./dates.js";
import { go, plural } from "./ui.js";
import { booksWithHighlights, bookNoteBody, appendHighlights, newHighlights } from "./bookscore.js";

async function readFreeBooks() {
  const hs = await peekDB("freebooks", "highlights").catch(() => undefined);
  if (!Array.isArray(hs)) return null;
  const groups = booksWithHighlights(hs);
  const books = [];
  for (const g of groups.slice(0, 500)) {
    const b = await peekDB("freebooks", "books", g.bookId).catch(() => undefined);
    const p = await peekDB("freebooks", "progress", g.bookId).catch(() => undefined);
    const book = b && typeof b === "object" ? b : { id: g.bookId, title: "Untitled book" };
    books.push({ ...g, book, pct: p && typeof p.pct === "number" ? p.pct : null, hs: hs.filter((x) => x && x.bookId === g.bookId) });
  }
  return books;
}
const noteFor = (bookId) => liveNotes().find((n) => n.bookId === bookId);

async function importBook(x) {
  const title = String(x.book.title || "Untitled book").slice(0, 200);
  let n = noteFor(x.book.id);
  if (n) {
    if (n.locked) return { added: 0, locked: true };
    const r = appendHighlights(n.body, x.hs);
    if (!r.added) return { added: 0 };
    n.body = r.body;
    await saveNote(n);
    return { added: r.added, note: n };
  }
  n = newNote({ title, body: bookNoteBody(x.book, x.hs, { pct: x.pct, date: todayYmd() }), folder: "Books", bookId: x.book.id, manualTags: ["book"], mark: null }); // text from another app's data
  await saveNote(n);
  return { added: newHighlights("", x.hs).length, note: n, created: true };
}

export async function importBookHighlights() {
  const books = await readFreeBooks();
  if (!books || !books.length) {
    await dialog({ title: "Highlights from FreeBooks", body: h("p", "No FreeBooks highlights found on this device. Highlight passages while reading in FreeBooks, then come back here to turn them into notes."),
      actions: [{ label: "Close", value: null }, { label: "Open FreeBooks", primary: true, value: () => { location.href = "../FreeBooks/"; return null; } }] });
    return;
  }
  const picks = new Map(books.map((x) => [x.bookId, true]));
  const rows = books.map((x) => {
    const n = noteFor(x.book.id);
    const fresh = n ? newHighlights(n.body, x.hs).length : x.count;
    return h("label.row.book-pick", h("input", { type: "checkbox", checked: fresh > 0, onchange: (e) => picks.set(x.bookId, e.target.checked) }),
      h("div.grow", h("b", x.book.title || "Untitled book"), h("div.small.muted", [x.book.author, plural(x.count, "highlight"), n ? (fresh ? `${fresh} new since last import` : "up to date") : "no note yet"].filter(Boolean).join(" · "))));
  });
  books.forEach((x) => { const n = noteFor(x.book.id); if (n && !newHighlights(n.body, x.hs).length) picks.set(x.bookId, false); });
  const v = await dialog({ title: "Highlights from FreeBooks", wide: true, body: h("div.stack", h("p.small.muted", "Each book gets a note in the Books folder. Importing again only adds new highlights; your own writing is never changed. FreeBooks' data is only read."), h("div.book-picks", rows)),
    actions: [{ label: "Cancel", value: null }, { label: "Import", primary: true, value: "go" }] });
  if (v !== "go") return;
  let added = 0, made = 0, last = null;
  for (const x of books) {
    if (!picks.get(x.bookId)) continue;
    const r = await importBook(x);
    added += r.added; if (r.created) made++; if (r.note) last = r.note;
  }
  if (!added && !made) { toast("Nothing new to import."); return; }
  toast(`${plural(added, "highlight")} imported${made ? ` · ${plural(made, "new book note")}` : ""}.`, last ? { action: "Open", onAction: () => go("#/note/" + last.id) } : {});
}
// Book notes for the notes list / palette.
export const bookNotes = () => liveNotes().filter((n) => n.bookId).sort((a, b) => noteTitle(a).localeCompare(noteTitle(b)));
