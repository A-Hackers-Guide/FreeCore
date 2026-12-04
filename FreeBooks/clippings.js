// FreeBooks: import highlights from an e-reader's "My Clippings.txt" file.
// Highlights are matched to books already in your library (and placed at the
// exact spot when the book is downloaded); other books get a "highlights
// only" library entry. Everything stays on this device.
import { h, toast, dialog, pickFiles } from "../core/core.js";
import { allBooks, saveBook, saveHighlight, allHighlights } from "./store.js";
import { parseClippings, looksLikeClippings } from "./logic.js";
import { currentProfileId } from "./profiles.js";
import { plural, go } from "./ui.js";

const norm = (s) => String(s || "").toLowerCase().replace(/\(.*?\)|\[.*?\]/g, "").replace(/[:;].*$/, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const squash = (s) => String(s || "").replace(/\s+/g, " ").trim().toLowerCase();
const strHash = (s) => { let x = 5381; for (const c of s) x = ((x * 33) ^ c.charCodeAt(0)) >>> 0; return x.toString(36); };

export { looksLikeClippings };

export async function importClippingsDialog() {
  const fs = await pickFiles({ accept: ".txt,text/plain", multiple: false });
  if (!fs.length) return;
  if (fs[0].size > 50e6) { toast("That file is too big to be a \"My Clippings.txt\" file."); return; }
  const text = await fs[0].text();
  if (!looksLikeClippings(text)) { toast("That doesn't look like a \"My Clippings.txt\" file."); return; }
  return importClippingsText(text);
}

export async function importClippingsText(text) {
  const parsed = parseClippings(text);
  if (!parsed.length) { toast("No highlights found in that file."); return; }
  const body = h("div.stack", h("div.loading", h("div.spinner")), h("p.small.muted", `Reading ${plural(parsed.length, "book")}…`));
  let close = () => {};
  dialog({ title: "Highlights from My Clippings.txt", body, actions: [{ label: "Close" }], onOpen: (_b, c) => { close = c; } });
  const [books, existing] = await Promise.all([allBooks(), allHighlights()]);
  const seen = new Set(existing.map((x) => x.bookId + "|" + squash(x.text)));
  let added = 0, matched = 0, placed = 0, created = 0;
  const rows = [];
  for (const pb of parsed) {
    const t = norm(pb.title), last = (pb.author.split(/\s+/).pop() || "").toLowerCase();
    let rec = books.find((b) => norm(b.title) === t && (!last || !b.author || b.author.toLowerCase().includes(last)))
      || books.find((b) => t.length > 6 && (norm(b.title).startsWith(t) || t.startsWith(norm(b.title))) && (!last || (b.author || "").toLowerCase().includes(last)));
    let book = null;
    if (rec) {
      matched++;
      if (rec.downloaded && !/^(pdf|cbz)$/.test(rec.format || "")) {
        try { const { openStored } = await import("./books.js"); book = (await openStored(rec.id)).book; } catch { book = null; }
      }
    } else {
      rec = { id: "local:clip-" + strHash(t + "|" + last), title: pb.title, author: pb.author, lang: "", cover: null, subjects: [], source: { kind: "clippings", id: "clippings" },
        added: Date.now(), status: null, shelves: [], readSec: 0, downloaded: false, format: null, profile: currentProfileId(), note: "Highlights imported from My Clippings.txt" };
      if (!books.some((b) => b.id === rec.id)) { await saveBook(rec); books.push(rec); created++; }
    }
    // Find each highlight's position in the book's text (first 80 characters).
    let texts = null;
    if (book) {
      texts = [];
      for (let i = 0; i < book.spine.length; i++) { try { texts.push((await book.chapter(i)).textContent); } catch { texts.push(""); } }
    }
    let n = 0;
    for (const x of pb.highlights) {
      if (seen.has(rec.id + "|" + squash(x.text))) continue;
      let ch = -1, start = 0, end = 0, chTitle = x.loc ? `Location ${x.loc}` : x.page ? `Page ${x.page}` : "Clippings";
      if (texts) {
        const needle = x.text.replace(/\s+/g, " ").trim().slice(0, 80);
        for (let i = 0; i < texts.length && ch < 0; i++) {
          const flat = texts[i];
          const p = indexLoose(flat, needle);
          if (p >= 0) { ch = i; start = p; end = Math.min(flat.length, p + x.text.length); chTitle = (book.spine[i] && book.spine[i].title) || (book.toc.find((tt) => tt.href.split("#")[0] === book.spine[i].href) || {}).label || chTitle; }
        }
        if (ch >= 0) placed++;
      }
      await saveHighlight({ bookId: rec.id, ch, start, end, text: x.text.slice(0, 4000), color: x.kind === "note" ? "blue" : "yellow", note: x.note || "", created: x.date || Date.now(), chTitle, imported: "clippings", loc: x.loc || null });
      seen.add(rec.id + "|" + squash(x.text));
      n++; added++;
    }
    if (book) book.close();
    rows.push(h("div.item", h("span.meta", h("span.title", pb.title), h("span.sub", [pb.author, n ? plural(n, "new highlight") : "already imported"].filter(Boolean).join(" · ")))));
  }
  body.replaceChildren(
    h("p", added ? `Imported ${plural(added, "highlight")} from ${plural(parsed.length, "book")}.` : "Everything in this file was already imported."),
    h("p.small.muted", [matched ? `${plural(matched, "book")} matched your library` : "", placed ? `${placed} placed at the exact spot in the text` : "", created ? `${plural(created, "new highlights-only entry", "new highlights-only entries")} in your library` : ""].filter(Boolean).join(" · ")),
    h("div.list.clip-list", rows),
    h("div.row.wrap", h("a.btn.primary", { href: "#/notes", onclick: () => close() }, "See highlights"), h("a.btn", { href: "#/review", onclick: () => close() }, "Daily review")));
  if (added) toast(`Imported ${plural(added, "highlight")} from My Clippings.txt.`, { action: "Open", onAction: () => go("#/notes") });
}

// indexOf that ignores differences in whitespace and curly vs straight quotes.
function indexLoose(hay, needle) {
  const n = (s) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
  const H = n(hay), N = n(needle);
  let p = H.indexOf(N);
  if (p >= 0) return p;
  // Whitespace-tolerant: build a regex from the needle's words.
  const words = N.split(/\s+/).filter(Boolean).slice(0, 12).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (words.length < 3) return -1;
  const m = new RegExp(words.join("\\s+")).exec(H);
  return m ? m.index : -1;
}
