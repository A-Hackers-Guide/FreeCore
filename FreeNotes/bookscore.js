// FreeBooks highlights → FreeNotes "book notes", pure (no DOM).
// FreeBooks keeps highlights in its own IndexedDB ("freebooks" → "highlights":
// { id, bookId, ch, start, text, note, color, chTitle, created }) and books in
// "books" ({ id, title, author, ... }). FreeNotes only ever reads them.
// Each highlight becomes one list item ending in a block id (^hl-…), so a
// re-import adds only new highlights and never touches what you wrote.

export const hlBlockId = (id) => "hl-" + String(id || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 28);
const oneLine = (s) => String(s || "").replace(/\s+/g, " ").trim();
export function hlLine(hl) {
  const text = oneLine(hl.text).slice(0, 1200).replace(/\^/g, "ˆ");
  const ch = oneLine(hl.chTitle);
  let line = `- ${text}${ch ? ` — *${ch.replace(/[*_]/g, "")}*` : ""} ^${hlBlockId(hl.id)}`;
  const note = oneLine(hl.note);
  if (note) line += `\n  - 💬 ${note}`;
  return line;
}
export const sortHighlights = (hs) => (hs || []).filter((x) => x && x.id && oneLine(x.text)).slice().sort((a, b) => (a.ch ?? 0) - (b.ch ?? 0) || (a.start ?? 0) - (b.start ?? 0) || (a.created || 0) - (b.created || 0));
// Highlights not yet in a note body.
export function newHighlights(body, hs) {
  const have = new Set([...String(body || "").matchAll(/\^(hl-[a-z0-9-]+)/g)].map((m) => m[1]));
  return sortHighlights(hs).filter((x) => !have.has(hlBlockId(x.id)));
}
export function bookNoteBody(book, hs, { pct = null, date = "" } = {}) {
  const meta = [book.author ? `by ${oneLine(book.author)}` : "", pct != null ? `${Math.round(pct * 100)}% read` : "", book.status ? { want: "Want to read", reading: "Reading", finished: "Finished", dnf: "Didn't finish" }[book.status] || "" : ""].filter(Boolean).join(" · ");
  const list = sortHighlights(hs);
  return `*${meta || "From FreeBooks"}*\n\n## Highlights\n${list.length ? list.map(hlLine).join("\n") : "- (none yet)"}\n\n## My notes\n- \n\n<small>Imported from FreeBooks${date ? " on " + date : ""}. Re-import adds new highlights only.</small>\n\n#book\n`;
}
// Append new highlights under "## Highlights" (or at the end if that heading was removed).
export function appendHighlights(body, hs) {
  const add = newHighlights(body, hs);
  if (!add.length) return { body, added: 0 };
  const lines = add.map(hlLine).join("\n");
  const src = String(body || "");
  const m = /^##\s+Highlights\s*$/m.exec(src);
  if (!m) return { body: src.replace(/\s*$/, "") + "\n\n## Highlights\n" + lines + "\n", added: add.length };
  // end of the Highlights section = next heading of level ≤ 2, or end of text
  const after = src.slice(m.index + m[0].length);
  const next = /^#{1,2}\s/m.exec(after);
  const cut = m.index + m[0].length + (next ? next.index : after.length);
  const head = src.slice(0, cut).replace(/\n- \(none yet\)\s*$/, "").replace(/\s*$/, "");
  return { body: head + "\n" + lines + "\n" + (next ? "\n" + src.slice(cut) : ""), added: add.length };
}
// Group highlights by book: → [{ bookId, count, last }]
export function booksWithHighlights(hs) {
  const m = new Map();
  for (const x of hs || []) {
    if (!x || !x.bookId || !oneLine(x.text)) continue;
    const e = m.get(x.bookId) || { bookId: x.bookId, count: 0, last: 0 };
    e.count++; e.last = Math.max(e.last, x.created || 0);
    m.set(x.bookId, e);
  }
  return [...m.values()].sort((a, b) => b.last - a.last);
}
