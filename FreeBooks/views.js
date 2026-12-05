// FreeBooks discovery: home, search, curated shelves, browse by language and
// subject, author pages and book details.
import { h, icon, toast, dialog, menu, shareOrCopy, shuffleArray, clamp, fmt, device } from "../core/core.js";
import { searchStandard, searchGutenberg, searchAll, itemByKey, openLibraryInfo, wikiSummary, CURATED, LANGS, SE_TAGS, gutendexDown, personName } from "./sources.js";
import { store, allBooks, getBook, allProgress, patchBook, allShelves, removeBook, highlightsFor } from "./store.js";
import { addToLibrary, download, itemFromRecord } from "./books.js";
import { tile, shelfRow, skeletons, emptyState, backLink, btn, errorBox, go, bookHref, readHref, authorHref, cover, STATUS, plural, openWeb, webUrl, studyMixLink } from "./ui.js";
import { shelfMenu } from "./libview.js";
import { myBooks, isKid, kidFriendly } from "./profiles.js";
import { highlightOfTheDay, dueToday, quoteCardDialog } from "./review.js";
import { bornTodaySection, similarSection, LISTS } from "./discover.js";
import { reviewBlock, starsText } from "./journal.js";
import { chooseAudiobook, playAudiobook, audioPos } from "./audio.js";
import { bookCard, sendCard, sendLabel, picking, offerCard, offerAuthor, authorActions } from "./cards.js";

const searchBox = (value = "", autofocus = false) => {
  const input = h("input.input", { type: "search", name: "q", value, placeholder: "Search 70,000+ free books, authors, subjects", "aria-label": "Search books", enterkeyhint: "search", autocomplete: "off" });
  if (autofocus) setTimeout(() => input.focus(), 50);
  return h("form.search.big-search", { role: "search", onsubmit: (e) => { e.preventDefault(); const q = input.value.trim(); if (q) { rememberSearch(q); go("#/search?q=" + encodeURIComponent(q)); } } },
    h("span", { html: icon("search"), style: "display:contents" }), input);
};
function rememberSearch(q) { store.update("recentSearches", [], (a) => [q, ...a.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 8)); }

// Fills a shelf element as results arrive.
function fill(el, promise, { empty = "Nothing here right now.", limit = 24, filter } = {}) {
  el.replaceChildren(...skeletons(8));
  return promise.then((items) => {
    items = (filter ? items.filter(filter) : items).slice(0, limit);
    el.replaceChildren(...(items.length ? items.map((it) => tile(it)) : [h("p.muted.small.pad", empty)]));
    return items;
  }).catch((e) => { el.replaceChildren(errorBox(e, () => location.reload())); });
}

/* ------------------------------------------------------------------ home */

export async function homePage() {
  const page = h("div.page.home");
  if (isKid()) { go("#/kids"); return h("div.page"); }
  const [books, prog] = await Promise.all([myBooks(), allProgress()]);
  const reading = books.filter((b) => b.status === "reading" && b.downloaded).sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0)).slice(0, 12);
  const mine = new Set(books.map((b) => b.id));
  const hour = new Date().getHours();
  page.append(
    h("div.hero",
      h("div.grow", h("p.eyebrow", hour < 5 ? "Late-night reading" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"),
        h("h1", "Free books, forever."),
        h("p.muted", "Classic literature from Project Gutenberg and Standard Ebooks, plus your own files. No account, no ads, nothing tracked.")),
      searchBox()),
  );
  // Offline: say once what still works, instead of a row of errors.
  if (navigator.onLine === false) page.append(h("div.note.offline-note", { role: "status" }, h("span", { html: icon("wifiOff"), style: "display:contents" }),
    h("div.grow", h("strong", "You're offline"), h("div.small", "The catalogue needs a connection. Books you've downloaded or imported open from your library as usual, with your highlights and notes.")),
    h("a.btn.sm.primary", { href: "#/library" }, "Your library")));
  // A brand-new library: three ways to start, instead of an empty shelf.
  if (!books.length) page.append(h("section.card.start-card",
    h("h2", "Start your library"),
    h("ol.start-steps",
      h("li", h("strong", "Find a free classic. "), "Search above or browse a genre below: 70,000+ public-domain books."),
      h("li", h("strong", "Or bring your own. "), "Import EPUB, PDF, comics, Word, text or Markdown files; they stay on this device."),
      h("li", h("strong", "Read your way. "), "Highlights, notes, read-aloud, night shift and free audiobooks are built in.")),
    h("div.row.wrap", h("a.btn.primary", { href: "#/shelf/" + CURATED[0].id }, "Browse " + CURATED[0].label.toLowerCase()), h("a.btn", { href: "#/library?import=1" }, "Import files"))));
  // Flashcards due today (decks made in Study), right above "Continue reading".
  const dueBox = await import("./flash.js").then((m) => m.dueSection()).catch(() => null);
  if (dueBox) page.append(dueBox);
  if (reading.length) {
    page.append(h("section",
      h("div.section", h("h2", "Continue reading"), h("a.small", { href: "#/library" }, "Library")),
      h("div.shelf.books.continue", reading.map((b) => {
        const p = prog[b.id];
        return tile(b, { href: readHref(b.id), progress: p ? p.pct : 0, sub: p ? `${Math.floor((p.pct || 0) * 100)}% · ${p.chTitle || ""}` : "Not started" });
      }))));
  }
  // Highlight of the day + daily review.
  const hod = await highlightOfTheDay().catch(() => null);
  if (hod) {
    const due = await dueToday().catch(() => []);
    page.append(h("section.card.hod",
      h("div.row", h("p.eyebrow.grow", "Highlight of the day"), h("button.icon-btn", { type: "button", "aria-label": "Make a quote card", title: "Quote card", html: icon("photo"), onclick: () => quoteCardDialog(hod.text, hod.book || {}, hod.note) })),
      h("blockquote.hod-q", hod.text.length > 420 ? hod.text.slice(0, 420) + "…" : hod.text),
      h("div.row.wrap", h("span.small.muted.grow", hod.book ? `${hod.book.title}${hod.book.author ? " · " + hod.book.author : ""}` : ""),
        h("a.btn.sm" + (due.length ? ".primary" : ".ghost"), { href: "#/review" }, due.length ? `Review ${plural(due.length, "highlight")}` : "Daily review"))));
  }
  const notMine = (it) => !mine.has(it.key);
  // Curated genre chips
  page.append(h("div.section", h("h2", "Browse by genre")), h("div.genres", CURATED.map((c) => h("a.genre", { href: "#/shelf/" + c.id }, h("span", { html: icon(c.icon), style: "display:contents" }), c.label))));

  // Curated reading lists.
  page.append(h("div.section", h("h2", "Reading lists"), h("a.small", { href: "#/lists" }, "All lists")),
    h("div.genres", LISTS.map((l) => h("a.genre", { href: "#/lists?id=" + l.id }, h("span", { html: icon(l.icon), style: "display:contents" }), l.title)),
      h("a.genre", { href: "#/lists" }, h("span", { html: icon("library"), style: "display:contents" }), "School reading by grade"),
      h("a.genre", { href: "#/kids" }, h("span", { html: icon("heart"), style: "display:contents" }), "Kids' corner")));
  const born = navigator.onLine !== false ? bornTodaySection() : null;
  if (born) page.append(born);
  const sePop = h("div.shelf.books");
  const pgPop = h("div.shelf.books");
  const fresh = h("div.shelf.books");
  const seNew = h("div.shelf.books");
  page.append(
    h("div.section", h("h2", "New to you"), h("button.btn.sm.ghost", { type: "button", onclick: () => fill(fresh, randomPicks(mine)) }, h("span", { html: icon("shuffle"), style: "display:contents" }), "Shuffle")),
    h("p.small.muted.shelf-sub", "Random well-loved classics you haven't added yet."),
    fresh,
    h("div.section", h("h2", "Most loved at Standard Ebooks"), h("a.small", { href: "#/shelf/classics" }, "See all")),
    h("p.small.muted.shelf-sub", "Carefully typeset, proofread editions with beautiful covers."),
    sePop,
    h("div.section", h("h2", "Most downloaded at Project Gutenberg"), h("a.small", { href: "#/browse" }, "Browse all")),
    pgPop,
    h("div.section", h("h2", "Just released at Standard Ebooks")),
    seNew,
    h("div.section", h("h2", "Read in another language")),
    h("div.chips.wrap", LANGS.slice(2).map(([code, name]) => h("a.chip", { href: "#/browse?lang=" + code }, name))),
    h("div.section", h("h2", "Your own books")),
    h("div.card.import-card", h("div.grow", h("h3", "Read your own EPUB, PDF, comics (CBZ), FB2, Word, TXT, HTML and Markdown files"), h("p.small.muted", "They stay on this device. Drag files onto this window, or open them with FreeBooks once it's installed.")),
      h("a.btn.primary", { href: "#/library?import=1" }, h("span", { html: icon("upload"), style: "display:contents" }), "Import files")),
  );
  fill(fresh, randomPicks(mine), { limit: 18 });
  fill(sePop, searchStandard({ sort: "popularity", per: 24 }).then((r) => r.items), { filter: notMine });
  fill(pgPop, searchGutenberg({}).then((r) => r.items));
  fill(seNew, searchStandard({ sort: "newest", per: 24 }).then((r) => r.items));
  return page;
}

async function randomPicks(mine) {
  const tasks = [
    searchStandard({ sort: "popularity", per: 24, page: 1 + Math.floor(Math.random() * 20) }).then((r) => r.items).catch(() => []),
    searchGutenberg({ page: 1 + Math.floor(Math.random() * (gutendexDown() ? 30 : 60)) }).then((r) => r.items).catch(() => []),
  ];
  const all = (await Promise.all(tasks)).flat().filter((it) => !mine.has(it.key));
  if (!all.length) throw new Error("Couldn't reach the catalogues. Check your connection.");
  return shuffleArray(all).slice(0, 18);
}

/* ---------------------------------------------------------------- search */

export async function searchPage(q = {}) {
  const query = (q.q || "").trim();
  const lang = q.lang || "";
  const page = h("div.page");
  page.append(searchBox(query, !query));
  if (!query) {
    const recent = store.get("recentSearches", []);
    page.append(
      recent.length ? h("div", h("div.section", h("h2", "Recent searches"), h("button.btn.sm.ghost", { type: "button", onclick: () => { store.set("recentSearches", []); go("#/search?r=" + Date.now()); } }, "Clear")),
        h("div.chips.wrap", recent.map((r) => h("a.chip", { href: "#/search?q=" + encodeURIComponent(r) }, r)))) : null,
      h("div.section", h("h2", "Try")),
      h("div.chips.wrap", ["Jane Austen", "Sherlock Holmes", "Frankenstein", "Dostoyevsky", "Moby Dick", "Shakespeare", "H. G. Wells", "Little Women", "Plato", "Edgar Allan Poe", "Alice in Wonderland", "Dracula"].map((r) => h("a.chip", { href: "#/search?q=" + encodeURIComponent(r) }, r))),
      h("div.section", h("h2", "Genres")),
      h("div.genres", CURATED.map((c) => h("a.genre", { href: "#/shelf/" + c.id }, h("span", { html: icon(c.icon), style: "display:contents" }), c.label))));
    return page;
  }
  const langSel = h("select.input.sm-select", { "aria-label": "Language", onchange: () => go(`#/search?q=${encodeURIComponent(query)}&lang=${langSel.value}`) }, LANGS.map(([v, l]) => h("option", { value: v, selected: v === lang }, l)));
  const body = h("div", h("div.loading", h("div.spinner")));
  page.append(h("div.page-head.pt", h("h1", `Results for "${query}"`), langSel), body);
  // Show the page (with its spinner) right away; results fill in when the catalogues answer.
  (async () => { try {
    const r = await searchAll(query, { lang });
    if (r.failed) throw new Error("Couldn't reach the book catalogues. Check your connection and try again.");
    if (isKid()) { r.se = r.se.filter(kidFriendly); r.pg = r.pg.filter(kidFriendly); r.ol = r.ol.filter(kidFriendly); r.pgNext = false; }
    const parts = [];
    if (r.se.length) parts.push(h("div.section", h("h2", "Standard Ebooks"), h("span.small.muted", "beautiful editions")), h("div.grid.books", r.se.map((it) => tile(it))));
    let pgPage = 1;
    const pgGrid = h("div.grid.books", r.pg.map((it) => tile(it)));
    const more = r.pgNext ? btn("ghost.block", "", "Load more", async () => {
      more.disabled = true;
      const nx = await searchGutenberg({ q: query, lang, page: ++pgPage }).catch(() => ({ items: [], next: false }));
      pgGrid.append(...nx.items.map((it) => tile(it)));
      more.disabled = false;
      if (!nx.next) more.remove();
    }) : null;
    if (r.pg.length) parts.push(h("div.section", h("h2", "Project Gutenberg"), r.via === "archive" ? h("span.small.muted", "via the Internet Archive mirror") : null), pgGrid, more);
    if (r.ol.length) parts.push(h("div.section", h("h2", "Open Library"), h("span.small.muted", "free to read online, scans from the Internet Archive")), h("div.grid.books", r.ol.map((it) => tile(it))));
    if (!parts.length && isKid()) parts.push(emptyState("heart", "No children's books found", "Kids' profiles only show books for young readers. Try the Kids' corner."), h("a.btn.primary", { href: "#/kids" }, "Kids' corner"));
    if (!parts.length) parts.push(emptyState("search", "No books found", "Try a different spelling, an author's last name, or a subject like \"pirates\"."));
    body.replaceChildren(...parts);
  } catch (e) { body.replaceChildren(errorBox(e, () => go("#/search?q=" + encodeURIComponent(query) + "&t=" + Date.now()))); } })();
  return page;
}

/* ---------------------------------------------------------------- shelves */

export async function shelfPage({ id }) {
  const c = CURATED.find((x) => x.id === id);
  if (!c) return h("div.page", emptyState("info", "Shelf not found", ""));
  const page = h("div.page");
  const seGrid = h("div.grid.books");
  const pgGrid = h("div.grid.books");
  page.append(backLink("Back"), h("div.page-head", h("h1", c.label)),
    h("div.section", h("h2", "Standard Ebooks")), seGrid,
    h("div.section", h("h2", "Project Gutenberg")), pgGrid);
  const pager = (grid, fetcher) => {
    let n = 1;
    const more = btn("ghost.block.more", "", "Load more", async () => {
      more.disabled = true;
      try { const r = await fetcher(++n); grid.append(...r.items.map((it) => tile(it))); if (!r.next) more.remove(); } catch (e) { toast(e.message); }
      more.disabled = false;
    });
    grid.after(more);
    grid.replaceChildren(...skeletons(12));
    fetcher(1).then((r) => { grid.replaceChildren(...(r.items.length ? r.items.map((it) => tile(it)) : [h("p.muted.small", "Nothing here right now.")])); if (!r.next) more.remove(); })
      .catch((e) => { grid.replaceChildren(errorBox(e)); more.remove(); });
  };
  pager(seGrid, (p) => searchStandard({ tag: c.se.tag, q: c.se.q || "", sort: c.se.sort || "popularity", page: p, per: 24 }));
  pager(pgGrid, (p) => searchGutenberg({ topic: c.pg.topic, page: p }));
  return page;
}

export async function browsePage(q = {}) {
  const lang = q.lang || "", topic = q.topic || "";
  const page = h("div.page");
  const langSel = h("select.input", { "aria-label": "Language", onchange: () => go(`#/browse?lang=${langSel.value}&topic=${encodeURIComponent(topicIn.value.trim())}`) }, LANGS.map(([v, l]) => h("option", { value: v, selected: v === lang }, l)));
  const topicIn = h("input.input", { type: "search", value: topic, placeholder: "Subject, e.g. pirates, ghosts, cooking", "aria-label": "Subject" });
  const grid = h("div.grid.books", skeletons(12));
  const title = topic ? `Books about ${topic}` : lang ? `Books in ${(LANGS.find((l) => l[0] === lang) || [, lang])[1]}` : "Project Gutenberg";
  page.append(backLink(), h("div.page-head", h("h1", title)),
    h("form.row.wrap.filters", { onsubmit: (e) => { e.preventDefault(); go(`#/browse?lang=${langSel.value}&topic=${encodeURIComponent(topicIn.value.trim())}`); } },
      h("label.field.grow", h("span", "Language"), langSel), h("label.field.grow2", h("span", "Subject"), topicIn), h("button.btn.primary", { type: "submit" }, "Show")),
    h("div.chips.wrap.subj", ["Adventure", "Ghost stories", "Science fiction", "Detective", "Pirates", "Fairy tales", "Romance", "War", "Humor", "Cooking", "Travel", "Poetry", "Philosophy", "History", "Mythology", "Westerns"].map((t) => h("a.chip" + (t.toLowerCase() === topic.toLowerCase() ? ".on" : ""), { href: `#/browse?lang=${lang}&topic=${encodeURIComponent(t.toLowerCase())}` }, t))),
    grid);
  let n = 1;
  const more = btn("ghost.block.more", "", "Load more", async () => {
    more.disabled = true;
    try { const r = await searchGutenberg({ lang, topic, page: ++n }); grid.append(...r.items.map((it) => tile(it))); if (!r.next) more.remove(); } catch (e) { toast(e.message); }
    more.disabled = false;
  });
  grid.after(more);
  searchGutenberg({ lang, topic, page: 1 }).then((r) => {
    grid.replaceChildren(...(r.items.length ? r.items.map((it) => tile(it)) : [emptyState("search", "Nothing found", "Try another subject or language.")]));
    if (!r.next) more.remove();
    if (r.via === "archive") grid.before(h("p.small.muted", "Project Gutenberg's catalogue service isn't answering, so this list comes from the Internet Archive's Gutenberg mirror."));
  }).catch((e) => { grid.replaceChildren(errorBox(e)); more.remove(); });
  return page;
}

/* ---------------------------------------------------------------- author */

export async function authorPage({ name }) {
  const page = h("div.page");
  const bio = h("div.author-bio", h("div.skeleton.line"), h("div.skeleton.line"), h("div.skeleton.line.thin"));
  const seGrid = h("div.grid.books", skeletons(6));
  const pgGrid = h("div.grid.books", skeletons(12));
  page.append(backLink(), h("div.page-head", h("h1", name)), bio,
    h("div.section", h("h2", "Standard Ebooks")), seGrid,
    h("div.section", h("h2", "Project Gutenberg")), pgGrid);
  wikiSummary(name).then((w) => {
    bio.replaceChildren(...(w ? [h("div.row.top", w.thumb ? h("img.author-photo", { src: w.thumb, alt: "", referrerpolicy: "no-referrer" }) : null,
      h("div.grow", h("p", w.extract), h("p.small.muted", h("a", { href: webUrl(w.url) || null, target: "_blank", rel: "noopener noreferrer" }, "More on Wikipedia"), " (CC BY-SA)")))] : [h("p.muted.small", "No biography found.")]));
  }).catch(() => bio.replaceChildren());
  const last = name.split(/\s+/).pop().toLowerCase();
  const byAuthor = (it) => (it.authors || []).some((a) => a.name.toLowerCase().includes(last));
  searchStandard({ q: name, sort: "relevance", per: 48 }).then((r) => {
    const items = r.items.filter(byAuthor);
    seGrid.replaceChildren(...(items.length ? items.map((it) => tile(it)) : [h("p.muted.small", "No Standard Ebooks editions.")]));
  }).catch(() => seGrid.replaceChildren(h("p.muted.small", "Couldn't reach Standard Ebooks.")));
  searchGutenberg({ author: name }).then((r) => {
    const items = r.items.filter(byAuthor);
    pgGrid.replaceChildren(...(items.length ? items.map((it) => tile(it)) : [h("p.muted.small", "No Project Gutenberg books found.")]));
  }).catch((e) => pgGrid.replaceChildren(errorBox(e)));
  return page;
}

/* ----------------------------------------------------------------- book */

export async function bookPage({ key }) {
  const page = h("div.page.book-page");
  const rec = await getBook(key);
  let item = null, err = null;
  if (!key.startsWith("local:")) {
    try { item = await itemByKey(key); } catch (e) { err = e; }
  }
  if (!item && !rec) return h("div.page", backLink(), errorBox(err || new Error("Book not found"), () => dispatchEvent(new HashChangeEvent("hashchange"))));
  const it = item || itemFromRecord(rec);
  const title = it.title || (rec && rec.title);
  const authors = (it.authors && it.authors.length ? it.authors : rec && rec.author ? [{ name: rec.author }] : []);
  const summary = it.summary || (rec && rec.description) || "";
  const actions = h("div.row.wrap.book-actions");
  const statusRow = h("div.row.wrap");
  const meta = h("div.book-meta.small.muted");
  const olBox = h("div");
  const progLine = h("p.small");

  // A "book" card (cards.js): catalogue books, or an import that kept its catalogue id.
  const cardOf = () => bookCard({ id: key, title, author: authors[0] ? authors[0].name : "", source: rec && rec.source });
  offerCard(cardOf);
  offerAuthor(authors[0] ? authors[0].name : "");
  const renderActions = async () => {
    const r = await getBook(key);
    actions.replaceChildren(
      r && r.downloaded ? h("a.btn.primary.lg-btn", { href: readHref(key) }, h("span", { html: icon("book"), style: "display:contents" }), r.status === "finished" ? "Read again" : "Read")
        : r && r.source && r.source.kind === "clippings" ? btn("primary.lg-btn", "search", "Find a free copy", () => go("#/search?q=" + encodeURIComponent(title.replace(/[:;(].*$/, "").trim())))
        : btn("primary.lg-btn", "download", "Read now", () => getIt(true)),
      !(r && r.downloaded) && it.source === "gutenberg" ? btn("ghost", "", "Text only (smaller)", () => getIt(false)) : null,
      btn("ghost", r && r.status === "want" ? "check" : "bookmark", r && r.status === "want" ? "On your list" : "Want to read", async () => {
        const cur = await getBook(key);
        if (cur && cur.status === "want") { await patchBook(key, { status: null }); toast("Removed from Want to read."); }
        else { await addToLibrary(it, "want"); toast("Added to Want to read."); }
        renderActions();
      }),
      btn("ghost", "podcast", audioPos(key) ? "Keep listening" : "Listen free", () => listen()),
      r && r.downloaded && ["epub", "txt", "html", "md", "fb2", "fb2z", "docx"].includes(r.format) ? studyMixLink(key) : null,
      r && r.downloaded && ["epub", "txt", "html", "md", "fb2", "fb2z", "docx"].includes(r.format) ? h("a.btn.ghost.study-link", { href: "#/study/" + encodeURIComponent(key) }, h("span", { html: icon("history"), style: "display:contents" }), "Study") : null,
      // While FreeMessenger is choosing, "Send to chat" is right here (otherwise it's in More).
      picking() && cardOf() ? btn("primary", "chat", "Send to chat", () => sendCard(cardOf()), { dataset: { card: "book" } }) : null,
      h("button.icon-btn", { type: "button", title: "More", "aria-label": "More options", html: icon("more"), onclick: (e) => moreMenu(e) }));
    statusRow.replaceChildren(...(r ? [h("span.badge", r.status ? STATUS[r.status] : "In your library"), r.rating ? h("span.badge.stars-badge", { "aria-label": r.rating + " stars" }, starsText(r.rating)) : null, r.downloaded ? h("span.badge.ok", "Downloaded · " + fmt.bytes(r.size || 0)) : null, r.series && r.series.name ? h("a.badge", { href: "#/series?name=" + encodeURIComponent(r.series.name) }, r.series.name + (r.series.n ? " #" + r.series.n : "")) : null, r.note ? h("span.small.muted", r.note) : null] : []));
  };
  // LibriVox audiobook of this book (via the Internet Archive).
  const listen = async () => {
    const pos = audioPos(key);
    const abId = pos && pos.abId ? pos.abId : await chooseAudiobook(title.replace(/[:;].*$/, ""), authors[0] ? authors[0].name : "");
    if (!abId) return;
    if (!(await getBook(key))) await addToLibrary(it, null);
    playAudiobook(key, title, abId, pos && pos.abId === abId ? { track: pos.track, time: pos.time } : {});
  };
  const getIt = async (images) => {
    try {
      await download(it, { images });
      go(readHref(key));
    } catch (e) {
      const site = webUrl(it.url);
      dialog({ title: "Couldn't download", body: h("div.stack", h("p", e.message), site ? h("p.small.muted", "You can still read it on the publisher's site:") : null, site ? h("a.btn.ghost", { href: site, target: "_blank", rel: "noopener" }, "Open " + (it.source === "se" ? "Standard Ebooks" : "Project Gutenberg")) : null) });
    }
  };
  const moreMenu = async (e) => {
    const r = await getBook(key);
    menu(e, [
      { label: "Add to a shelf…", icon: "library", onclick: async () => { if (!r) await addToLibrary(it, null); shelfMenu(e, key); } },
      ...Object.entries(STATUS).map(([k, l]) => ({ label: "Mark: " + l, icon: k === "finished" ? "check" : k === "reading" ? "book" : "bookmark", onclick: async () => { if (!r) await addToLibrary(it, k); else await patchBook(key, { status: k, finishedAt: k === "finished" ? Date.now() : r.finishedAt }); renderActions(); } })),
      "-",
      { label: "Edit details…", icon: "edit", onclick: async () => { if (!r) await addToLibrary(it, null); const m = await import("./tools.js"); if (await m.editBookDialog(key)) dispatchEvent(new HashChangeEvent("hashchange")); } },
      { label: "Cite, summaries & study guide…", icon: "note", onclick: async () => { if (!r) await addToLibrary(it, null); (await import("./study.js")).studyDialog(key); } },
      { label: "Start a book club…", icon: "chat", onclick: async () => { if (!r) await addToLibrary(it, null); (await import("./club.js")).newClubDialog(key); } },
      { label: "Share", icon: "share", onclick: () => shareOrCopy({ title, text: `${title}${authors[0] ? " by " + authors[0].name : ""} — free in FreeBooks`, url: location.href }) },
      cardOf() ? { label: sendLabel(), icon: "chat", onclick: () => sendCard(cardOf()) } : null,
      // Other Free apps (core/intents.js): the author's audiobooks and films; only the name is passed on.
      ...(authors[0] ? authorActions(authors[0].name).map((a) => ({ label: `${a.id === "music:audiobooks" ? "Audiobooks by" : "Films & readings:"} ${authors[0].name} (${a.appName})`, icon: a.icon, onclick: () => a.run() })) : []),
      webUrl(it.url) ? { label: it.source === "se" ? "Open on Standard Ebooks" : it.source === "gutenberg" ? "Open on Project Gutenberg" : "Open source page", icon: "link", onclick: () => openWeb(it.url) } : null,
      r && r.downloaded ? { label: "Remove download (keep notes)", icon: "delete", onclick: async () => { await removeBook(key, { keepRecord: true }); toast("Download removed."); renderActions(); } } : null,
      r ? { label: "Remove from library", icon: "delete", danger: true, onclick: async () => { await removeBook(key); toast("Removed from your library."); renderActions(); } } : null,
    ]);
  };

  const subjects = [...new Set([...(it.subjects || []), ...((rec && rec.subjects) || [])])].slice(0, 12);
  const journalBox = h("div.journal-box");
  if (rec) import("./insights.js").then((m) => m.bookJournalSection(key)).then((n) => { if (n) journalBox.replaceChildren(n); }).catch(() => {});
  page.append(backLink(),
    h("div.book-hero",
      h("div.book-cover", cover(rec && rec.hasCover ? rec : it, { size: "big" })),
      h("div.book-info",
        h("h1", title),
        authors.length ? h("p.book-authors", authors.map((a, i) => [i ? ", " : "", h("a", { href: authorHref(a.name) }, a.name)])) : null,
        it.translators && it.translators.length ? h("p.small.muted", "Translated by " + it.translators.join(", ")) : null,
        statusRow, progLine, actions, meta)),
    summary ? h("section.book-summary", h("h2", "About this book"), ...summary.split(/\n{2,}/).slice(0, 8).map((p) => h("p", p.replace(/\s*\(This is an automatically generated summary\.\)\s*/i, "")))) : null,
    olBox,
    reviewBlock(key, it),
    journalBox,
    subjects.length ? h("section", h("h2.sm-h", "Subjects"), h("div.chips.wrap", subjects.map((s) => h("a.chip", { href: "#/browse?topic=" + encodeURIComponent(s.replace(/\s*--.*$/, "").toLowerCase()) }, s.replace(/\s*--.*$/, ""))))) : null,
  );
  const bits = [];
  if (it.source === "se") bits.push("Standard Ebooks edition");
  if (it.source === "gutenberg") bits.push("Project Gutenberg" + (it.gid ? ` #${it.gid}` : ""));
  if (it.source === "local") bits.push("Your file" + (rec && rec.fileName ? ": " + rec.fileName : ""));
  if (it.words) bits.push(`${it.words.toLocaleString()} words (about ${fmt.duration((it.words / 230) * 60)})`);
  if (it.ease) bits.push(it.ease);
  if (it.downloads) bits.push(`${it.downloads.toLocaleString()} downloads last month`);
  if ((it.langs || []).length) bits.push("Language: " + it.langs.map((l) => (LANGS.find((x) => x[0] === l) || [, l])[1]).join(", "));
  bits.push("Public domain in the USA" + (it.source === "local" ? "" : "; check your local copyright laws"));
  meta.replaceChildren(...bits.map((b) => h("div", b)));
  if (it.source === "local") meta.lastChild.remove();
  renderActions();
  if (rec) {
    const p = await allProgress().then((all) => all[key]);
    const hls = await highlightsFor(key);
    if (p || hls.length || rec.readSec) progLine.textContent = [p ? `${Math.floor((p.pct || 0) * 100)}% read` : "", hls.length ? plural(hls.length, "highlight") : "", rec.readSec ? fmt.duration(rec.readSec) + " reading" : ""].filter(Boolean).join(" · ");
  }
  // Open Library extras (first published, rating) and more by this author.
  if (authors[0] && navigator.onLine !== false && it.source !== "local") {
    openLibraryInfo(title.replace(/[:;].*$/, ""), authors[0].name).then((ol) => {
      if (!ol) return;
      const extra = [ol.year ? `First published ${ol.year}` : "", ol.pages ? `about ${ol.pages} pages in print` : ""].filter(Boolean).join(" · ");
      olBox.replaceChildren(h("section",
        extra ? h("p.small.muted", extra, " · ", h("a", { href: webUrl(ol.url) || null, target: "_blank", rel: "noopener noreferrer" }, "Open Library")) : null,
        !summary && ol.description ? h("div.book-summary", h("h2", "About this book"), h("p", ol.description.slice(0, 1200))) : null));
    }).catch(() => {});
    const sim = similarSection({ ...it, subjects });
    if (sim) page.append(sim);
    const moreGrid = h("div.shelf.books", skeletons(6));
    page.append(h("div.section", h("h2", "More by " + authors[0].name), h("a.small", { href: authorHref(authors[0].name) }, "Author page")), moreGrid);
    const last = authors[0].name.split(/\s+/).pop().toLowerCase();
    Promise.allSettled([searchStandard({ q: authors[0].name, sort: "relevance", per: 24 }), searchGutenberg({ author: authors[0].name })]).then(([a, b]) => {
      const items = [...(a.value ? a.value.items : []), ...(b.value ? b.value.items : [])].filter((x) => x.key !== key && (x.authors || []).some((y) => y.name.toLowerCase().includes(last)));
      const seen = new Set();
      const uniq = items.filter((x) => { const t = x.title.toLowerCase().replace(/[^a-z]/g, "").slice(0, 30); if (seen.has(t)) return false; seen.add(t); return true; });
      moreGrid.replaceChildren(...(uniq.length ? uniq.slice(0, 18).map((x) => tile(x)) : [h("p.muted.small", "No other books found.")]));
    });
  }
  return page;
}
