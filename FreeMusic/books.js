// Audiobooks: free public-domain LibriVox recordings, hosted by the Internet
// Archive (collection "librivoxaudio"). Chapters, resume, bookmarks,
// spoken-word speed and offline downloads.
import { h, icon, iconBtn, clear, debounce, menu, toast, fmt, shareOrCopy, promptDialog, uid } from "../core/core.js";
import * as P from "./player.js";
import { store, emit, onWhile, positions, history as hist, plural } from "./store.js";
import { archiveSearch, archiveItem } from "./sources.js";
import { tile, emptyState, errorState, skeletonRows, skeletonTiles, loadInto, section, btn, artBox, friendly, go, trackRow, totalTime } from "./ui.js";
import { download, isDownloaded } from "./offline.js";

/* ============================================================== sources */
// Audio items only (the collection also holds cover art sets and bulk M4B dumps).
const LV = 'collection:(librivoxaudio) AND mediatype:(audio) AND NOT creator:("LibriVox Volunteers")';
const esc = (w) => w.replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, "\\$1");
export const BOOK_GENRES = ["Fiction", "Mystery", "Science fiction", "Adventure", "Children", "Poetry", "Romance", "Fantasy", "Horror", "Humor",
  "History", "Philosophy", "Biography", "Short stories", "Plays", "Religion", "Science", "Myths"];
export const BOOK_SORTS = [["downloads desc", "Most popular"], ["addeddate desc", "Newest"], ["titleSorter asc", "Title A-Z"]];

export function bookQuery(text = "", subject = "") {
  let q = LV;
  const words = String(text).trim().split(/\s+/).filter(Boolean).map(esc).filter((w) => !/^(and|or|not)$/i.test(w));
  if (words.length) { const t = words.join(" AND "); q += ` AND (title:(${t}) OR creator:(${t}))`; }
  if (subject) q += ` AND subject:("${subject.replace(/["\\]/g, "")}")`;
  return q;
}
// LibriVox titles often end in ", by Author" or "(version 2)": keep them short.
export const cleanBookTitle = (s) => String(s || "").replace(/\s*,?\s+by\s+[^,]+$/i, "").replace(/\s*\(version \d+\)\s*$/i, "").trim() || s;

export async function bookItem(id) {
  const a = await archiveItem(id);
  const title = cleanBookTitle(a.title);
  const chapters = a.tracks.map((t, i) => ({ ...t, id: "b:" + id + "/" + t.file, kind: "book", album: title, artist: a.creator || t.artist, track: i + 1 }));
  return { ...a, title, chapters };
}

/* ============================================================= bookmarks */
// store "bookmarks": [{ id, ident, trackId, book, chapter, pos, note, at, art }]
export const bookmarks = {
  all: () => store.get("bookmarks", []),
  forBook: (ident) => bookmarks.all().filter((b) => b.ident === ident),
  add(t, pos, note = "") {
    const b = { id: "bm" + uid(), ident: t.ident || t.podId || "", kind: t.kind, trackId: t.id, track: { ...t }, book: t.album, chapter: t.title, pos: Math.round(pos), note, at: Date.now(), art: t.art || "" };
    store.update("bookmarks", [], (l) => [b, ...l].slice(0, 300));
    emit("bookmarks");
    return b;
  },
  remove(id) { store.update("bookmarks", [], (l) => l.filter((b) => b.id !== id)); emit("bookmarks"); },
};
// Bookmark the current spot (books and podcasts), asking for an optional note.
export async function bookmarkNow() {
  const t = P.player.current;
  if (!t || (t.kind !== "book" && t.kind !== "podcast")) return;
  const pos = P.times().time;
  const note = await promptDialog("Add bookmark", { label: `${t.title} · ${fmt.time(pos)}`, placeholder: "Note (optional)", okLabel: "Save" });
  if (note == null) return;
  bookmarks.add(t, pos, note.trim());
  toast("Bookmark saved.");
}
export async function openBookmark(b) {
  if (b.kind === "book" && b.ident) {
    try {
      const book = await bookItem(b.ident);
      const i = Math.max(0, book.chapters.findIndex((c) => c.id === b.trackId));
      P.setQueue(book.chapters, i, { keepOrder: true, at: b.pos || 0.01 });
      return;
    } catch {}
  }
  if (b.track) P.setQueue([b.track], 0, { keepOrder: true, at: b.pos || 0.01 });
}
function bookmarkRow(b) {
  return h("div.item.bookmark",
    h("span.thumb", { html: icon("bookmark") }),
    h("div.meta", h("button.ep-title", { type: "button", onclick: () => openBookmark(b) }, b.note || b.chapter),
      h("div.sub", [b.note ? b.chapter : "", b.book, fmt.time(b.pos), fmt.ago(b.at)].filter(Boolean).join(" · "))),
    iconBtn("play", "Play from bookmark", () => openBookmark(b)),
    iconBtn("delete", "Delete bookmark", () => bookmarks.remove(b.id)));
}

/* ================================================================= pages */
const shareURL = (hash) => location.origin + location.pathname + hash;
const bookTile = (it) => tile({ href: "#/book/" + encodeURIComponent(it.id), title: cleanBookTitle(it.title), sub: it.creator, art: it.art, onPlay: () => playBook(it.id) });

async function playBook(id) {
  try {
    const b = await bookItem(id);
    if (!b.chapters.length) return toast("This book has no playable audio.");
    P.setQueue(b.chapters, resumeIndex(b), { keepOrder: true });
  } catch (e) { toast("Couldn't open that book: " + friendly(e)); }
}
// Where to continue: the last chapter you played, else the first unfinished one.
function resumeIndex(b) {
  const last = hist.tracks().find((t) => t.kind === "book" && t.ident === b.id);
  if (last) {
    const i = b.chapters.findIndex((c) => c.id === last.id);
    if (i >= 0) return positions.get(last.id) && positions.get(last.id).done && i + 1 < b.chapters.length ? i + 1 : i;
  }
  const j = b.chapters.findIndex((c) => !(positions.get(c.id) || {}).done);
  return j < 0 ? 0 : j;
}

export function booksPage(query) {
  const input = h("input.input", { type: "search", value: query.q || "", placeholder: "Search 20,000+ free audiobooks by title or author", "aria-label": "Search audiobooks", autocomplete: "off", enterkeyhint: "search" });
  const subject = query.genre || "";
  const sort = BOOK_SORTS.some(([k]) => k === query.sort) ? query.sort : BOOK_SORTS[0][0];
  const cont = h("div"), marks = h("div"), grid = h("div");
  const page = h("div.page.books-page",
    h("div.page-head", h("h1", "Audiobooks")),
    h("p.muted", "Free public-domain audiobooks read by LibriVox volunteers, hosted by the Internet Archive."),
    h("form.search", { role: "search", html: icon("search"), onsubmit: (e) => { e.preventDefault(); nav(); } }, input),
    cont, marks,
    h("div.chips.wrap.genre-chips", h("a.chip" + (!subject ? ".on" : ""), { href: "#/books" }, "All"), BOOK_GENRES.map((g) => h("a.chip" + (g === subject ? ".on" : ""), { href: "#/books?genre=" + encodeURIComponent(g) }, g))),
    h("div.chips.tabs", BOOK_SORTS.map(([k, l]) => h("a.chip" + (k === sort ? ".on" : ""), { href: "#/books?" + new URLSearchParams({ ...(query.q ? { q: query.q } : {}), ...(subject ? { genre: subject } : {}), sort: k }) }, l))),
    grid);
  const nav = () => { const q = input.value.trim(); go("#/books?" + new URLSearchParams({ ...(q ? { q } : {}), ...(subject ? { genre: subject } : {}) })); };
  input.addEventListener("input", debounce(nav, 600));

  const drawCont = () => {
    const seen = new Set(), list = [];
    for (const t of hist.tracks()) if (t.kind === "book" && t.ident && !seen.has(t.ident)) { seen.add(t.ident); list.push(t); }
    clear(cont).append(list.length ? section("Continue listening", null, h("div.shelf", list.slice(0, 12).map((t) =>
      tile({ href: "#/book/" + encodeURIComponent(t.ident), title: t.album, sub: t.title, art: t.art, onPlay: () => playBook(t.ident) })))) : "");
    const bm = bookmarks.all().filter((b) => b.kind === "book").slice(0, 6);
    clear(marks).append(bm.length ? section("Bookmarks", null, h("div.list", bm.map(bookmarkRow))) : "");
  };
  drawCont();
  onWhile(page, "bookmarks", drawCont);

  // Results grid with "Load more".
  let pageNo = 1, total = 0;
  const g = h("div.grid");
  const more = h("button.btn.ghost.block", { type: "button", hidden: true }, "Load more");
  const load = async () => {
    more.disabled = true;
    try {
      const r = await archiveSearch(bookQuery(query.q, subject), { rows: 36, page: pageNo, sort });
      total = r.total;
      if (pageNo === 1) clear(grid).append(r.items.length ? h("div", g, more) : emptyState("bookmark", "No audiobooks found", "Try another title, author or genre."));
      g.append(...r.items.map(bookTile));
      pageNo++;
      more.hidden = g.children.length >= total;
    } catch (e) {
      if (pageNo === 1) clear(grid).append(errorState(e, () => { pageNo = 1; clear(grid).append(skeletonTiles(12)); load(); }, "audiobooks"));
      else toast("Couldn't load more: " + friendly(e));
    }
    more.disabled = false;
  };
  more.addEventListener("click", load);
  grid.append(skeletonTiles(12));
  if (navigator.onLine === false) clear(grid).append(errorState(null, null, "audiobooks"));
  else load();
  return page;
}

export function bookPage({ id }) {
  const page = h("div.page.book-page");
  loadInto(page, h("div", h("div.hero", h("div.hero-art.skeleton"), h("div.hero-meta", h("div.skeleton.line", { style: { width: "40%", height: "28px" } }))), skeletonRows(8)), async () => {
    const b = await bookItem(id);
    const ch = b.chapters;
    const listBox = h("div"), marksBox = h("div"), progressEl = h("p.muted.small");
    const drawList = () => {
      const done = ch.filter((c) => (positions.get(c.id) || {}).done).length;
      progressEl.textContent = ch.length ? `${done} of ${plural(ch.length, "chapter")} finished` : "";
      clear(listBox).append(h("div.list.tracks.chapters", ch.map((c, i) => {
        const pos = positions.get(c.id);
        const sub = [pos && pos.done ? "Finished" : pos && pos.p > 10 ? "Stopped at " + fmt.time(pos.p) : "", isDownloaded(c.id) ? "Downloaded" : ""].filter(Boolean).join(" · ");
        const row = trackRow(c, { num: i + 1, art: false, noLike: true, sub, onPlay: () => P.setQueue(ch, i, { keepOrder: true }) });
        if (pos && pos.done) row.classList.add("done");
        return row;
      })));
    };
    const drawMarks = () => {
      const list = bookmarks.forBook(id);
      clear(marksBox).append(list.length ? section("Bookmarks", null, h("div.list", list.map(bookmarkRow))) : "");
    };
    drawList(); drawMarks();
    onWhile(page, "positions", drawList);
    onWhile(page, "downloads", drawList);
    onWhile(page, "bookmarks", drawMarks);
    const ri = resumeIndex(b);
    const started = hist.tracks().some((t) => t.kind === "book" && t.ident === id);
    return h("div",
      h("a.back-link", { href: "#/books" }, h("span", { html: icon("back"), style: "display:contents" }), "Audiobooks"),
      h("div.hero",
        artBox({ title: b.title, art: b.art }, "hero-art"),
        h("div.hero-meta",
          h("p.eyebrow", "Audiobook · LibriVox"),
          h("h1", b.title),
          h("p", b.creator ? h("span", b.creator) : null, h("span.muted", [b.runtime || totalTime(ch), plural(ch.length, "chapter")].filter(Boolean).map((x) => " · " + x).join(""))),
          progressEl,
          ch.length ? h("div.row.wrap.actions",
            btn("play", started ? `Resume chapter ${ri + 1}` : "Start listening", () => P.setQueue(ch, ri, { keepOrder: true }), "primary"),
            btn("download", "Download", () => download(ch), "ghost"),
            iconBtn("bookmark", "Bookmark the current spot", () => { const t = P.player.current; if (!t || t.ident !== id) toast("Play this book first, then bookmark a spot."); else bookmarkNow(); }),
            iconBtn("share", "Share", () => shareOrCopy({ title: b.title, text: `${b.title}${b.creator ? " by " + b.creator : ""} (free audiobook)`, url: shareURL("#/book/" + encodeURIComponent(id)) })),
            iconBtn("more", "More", (e) => menu(e, [
              { label: "Start from the beginning", icon: "history", onclick: () => { ch.forEach((c) => positions.markDone(c.id, false)); P.setQueue(ch, 0, { keepOrder: true, at: 0.01 }); } },
              { label: "Add to queue", icon: "queue", onclick: () => P.addToQueue(ch) },
              { label: "Open on archive.org", icon: "link", onclick: () => window.open("https://archive.org/details/" + encodeURIComponent(id), "_blank", "noopener") },
            ]))) : null)),
      b.description ? h("details.desc", h("summary", "About this book"), h("p.pre", b.description)) : null,
      marksBox,
      ch.length ? listBox : emptyState("bookmark", "No playable audio", "This item doesn't include audio your browser can play."),
      h("p.muted.small.foot", "LibriVox recordings are in the public domain. Hosted by the Internet Archive."));
  }, "this audiobook");
  return page;
}
