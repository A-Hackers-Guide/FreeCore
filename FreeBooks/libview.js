// FreeBooks library: your books, shelves, reading status, goals, streaks,
// stats and every highlight across books.
import { h, icon, iconBtn, toast, dialog, menu, confirmDialog, promptDialog, pickFiles, fmt, clamp, downloadBlob, sendToMessenger, rangeFill } from "../core/core.js";
import { store, allBooks, allProgress, allShelves, saveShelf, deleteShelf, patchBook, removeBook, allStats, streakOf, today, goal, wpm, allHighlights, getBook, on } from "./store.js";
import { importFiles, download, itemFromRecord } from "./books.js";
import { tile, emptyState, btn, go, bookHref, readHref, STATUS, plural, cover } from "./ui.js";
import { highlightsMarkdown } from "./logic.js";
import { myBooks, multiProfile, currentProfile, profilesDialog } from "./profiles.js";
import { challengesSection, wrapDialog, starsText } from "./journal.js";
import { exportCsv, quoteCardDialog } from "./review.js";
import { saveQuoteToNotes } from "./cards.js";
import { heatmapCard, paceLine, forecastCard, forecastFor, mixCard, achievementsCard } from "./insights.js";
import { extractTags, highlightsHtml, bookHaystack, filterBooks, libraryCounts, stackSeries } from "./logic.js";
import { virtualGrid, VIRTUAL_MIN } from "./virtual.js";
import { debounce } from "../core/core.js";
import { editBookDialog, bulkMenu, libraryToolsMenu, coverDialog } from "./tools.js";
import { cleanIf } from "../core/clean.js";

// Library select mode (bulk actions); kept while you filter and sort.
let selecting = false;
const selected = new Set();
export const startSelect = () => { selecting = true; selected.clear(); dispatchEvent(new HashChangeEvent("hashchange")); };

export const IMPORT_ACCEPT = ".epub,.pdf,.cbz,.fb2,.fbz,.zip,.txt,.text,.md,.markdown,.html,.htm,.xhtml,.docx,application/epub+zip,text/plain,text/markdown,text/html,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export async function importDialog() {
  const fs = await pickFiles({ accept: IMPORT_ACCEPT, multiple: true });
  if (!fs.length) return;
  const added = await importFiles(fs);
  if (added.length === 1) go(readHref(added[0].id));
  else if (added.length) dispatchEvent(new HashChangeEvent("hashchange"));
}

export async function shelfMenu(e, bookId) {
  const [shelves, b] = await Promise.all([allShelves(), getBook(bookId)]);
  const has = new Set((b && b.shelves) || []);
  menu(e, [
    ...shelves.map((s) => ({ label: (has.has(s.id) ? "✓ " : "") + s.name, icon: "library", onclick: async () => {
      await patchBook(bookId, (bk) => ({ shelves: has.has(s.id) ? (bk.shelves || []).filter((x) => x !== s.id) : [...(bk.shelves || []), s.id] }));
      toast(has.has(s.id) ? `Removed from ${s.name}.` : `Added to ${s.name}.`);
    } })),
    shelves.length ? "-" : null,
    { label: "New shelf…", icon: "add", onclick: async () => {
      const name = await promptDialog("New shelf", { placeholder: "e.g. Summer reading", okLabel: "Create" });
      if (!name || !name.trim()) return;
      const s = await saveShelf({ name: name.trim() });
      await patchBook(bookId, (bk) => ({ shelves: [...(bk.shelves || []), s.id] }));
      toast(`Added to ${s.name}.`);
    } },
  ]);
}

export function bookMenu(e, b, refresh) {
  menu(e, [
    b.downloaded ? { label: "Read", icon: "book", onclick: () => go(readHref(b.id)) } : b.source && b.source.kind === "clippings" ? { label: "Find a free copy", icon: "search", onclick: () => go("#/search?q=" + encodeURIComponent(b.title)) } : { label: "Download", icon: "download", onclick: () => download(itemFromRecord(b)).then(refresh, (er) => toast(er.message)) },
    { label: "Details", icon: "info", onclick: () => go(bookHref(b.id)) },
    { label: "Edit details…", icon: "edit", onclick: () => editBookDialog(b.id).then((ok) => ok && refresh()) },
    { label: "Make a cover…", icon: "photo", onclick: () => coverDialog(b.id).then(refresh) },
    b.downloaded ? { label: "Study: flashcards & quiz…", icon: "history", onclick: () => go("#/study/" + encodeURIComponent(b.id)) } : null,
    { label: "Cite / study guide…", icon: "note", onclick: () => import("./study.js").then((m) => m.studyDialog(b.id)) },
    b.scanned && b.scanId ? { label: "Add scanned pages / fix the text…", icon: "photo", onclick: () => go("#/scan/" + encodeURIComponent(b.scanId)) } : null,
    { label: "Add to shelf…", icon: "library", onclick: () => shelfMenu(e, b.id) },
    "-",
    ...Object.entries(STATUS).filter(([k]) => k !== b.status).map(([k, l]) => ({ label: "Mark: " + l, icon: k === "finished" ? "check" : k === "reading" ? "book" : "bookmark", onclick: async () => { await patchBook(b.id, { status: k, finishedAt: k === "finished" ? Date.now() : b.finishedAt }); refresh(); } })),
    b.status ? { label: "Clear status", icon: "close", onclick: async () => { await patchBook(b.id, { status: null }); refresh(); } } : null,
    "-",
    b.downloaded && b.source && b.source.kind !== "local" ? { label: "Remove download (keep notes)", icon: "delete", onclick: async () => { await removeBook(b.id, { keepRecord: true }); toast("Download removed. Notes and progress are kept."); refresh(); } } : null,
    { label: "Remove from library", icon: "delete", danger: true, onclick: async () => {
      if (!(await confirmDialog("Remove book?", `"${b.title}" and its highlights, notes and bookmarks will be removed from this device.`, "Remove", true))) return;
      await removeBook(b.id); toast("Removed."); refresh();
    } },
  ]);
}

/* --------------------------------------------------------------- library */

const SORTS = [["recent", "Recently read"], ["added", "Recently added"], ["title", "Title"], ["author", "Author"], ["progress", "Progress"], ["rating", "Your rating"], ["series", "Series"]];

export async function libraryPage(q = {}) {
  if (q.import) setTimeout(importDialog, 200);
  const page = h("div.page.library");
  const filter = q.f || store.get("libFilter", "all");
  const sort = store.get("libSort", "recent");
  const view = store.get("libView", "grid");
  const stack = !!store.get("libStack", false); // round 6: one tile per series
  const [books, prog, shelves, stats] = await Promise.all([myBooks(), allProgress(), allShelves(), allStats()]);
  const refresh = () => dispatchEvent(new HashChangeEvent("hashchange"));
  const g = goal();
  const year = new Date().getFullYear();
  const finishedThisYear = books.filter((b) => b.status === "finished" && b.finishedAt && new Date(b.finishedAt).getFullYear() === year).length;
  const todayMin = Math.round(((stats[today()] || {}).sec || 0) / 60);
  const streak = streakOf(stats);

  page.append(h("div.page-head", h("h1", "Your library"),
    multiProfile() ? h("button.chip.profile-chip", { type: "button", title: "Switch profile", onclick: () => profilesDialog() }, h("span.pf-dot", { style: { background: currentProfile().color || "var(--accent)" } }), currentProfile().name) : null,
    btn("primary", "upload", "Import", importDialog),
    btn("scan-start-btn", "photo", "Scan", () => go("#/scan"), { title: "Scan a textbook with the camera or photos", "aria-label": "Scan a textbook" }),
    btn("ghost.lib-tools-btn", "build", "Tools", (e) => libraryToolsMenu(e, { select: startSelect })),
    h("button.icon-btn", { type: "button", title: view === "grid" ? "List view" : "Grid view", "aria-label": "Change view", html: icon(view === "grid" ? "queue" : "grid"), onclick: () => { store.set("libView", view === "grid" ? "list" : "grid"); refresh(); } })));

  // Goals card
  page.append(h("a.card.goal-card", { href: "#/stats" },
    ring(todayMin / Math.max(1, g.minutes), `${todayMin}`, "min today"),
    h("div.grow.goal-text",
      h("strong", todayMin >= g.minutes ? "Daily goal reached!" : `${Math.max(0, g.minutes - todayMin)} min to today's goal`),
      h("div.small.muted", `${streak ? `${streak}-day streak · ` : ""}${finishedThisYear} of ${g.books} books finished in ${year}`),
      h("div.bar", h("i", { style: { width: clamp(finishedThisYear / Math.max(1, g.books), 0, 1) * 100 + "%" } }))),
    h("span.small.muted.see", "Stats ›")));

  if (!books.length) {
    page.append(emptyState("book", "Your library is empty", "Find a free classic, or import your own EPUB, PDF, comic (CBZ), FB2, Word, text, HTML or Markdown files. Drag them onto this window too.",
      h("a.btn.primary", { href: "#/" }, "Discover books"), btn("", "upload", "Import files", importDialog), btn("scan-start-btn", "photo", "Scan a textbook", () => go("#/scan"))));
    return page;
  }

  // Continue reading
  const reading = books.filter((b) => b.status === "reading" && b.downloaded).sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0));
  if (reading.length && filter === "all") {
    const b = reading[0], p = prog[b.id];
    page.append(h("a.card.continue-card", { href: readHref(b.id) },
      h("div.cc-cover", cover(b)),
      h("div.grow", h("p.eyebrow", "Continue reading"), h("h2", b.title), h("p.small.muted", b.author || ""),
        h("div.bar", h("i", { style: { width: Math.floor(((p && p.pct) || 0) * 100) + "%" } })),
        h("p.small.muted", p ? `${Math.floor(p.pct * 100)}% · ${p.chTitle || ""}` : "Start reading"),
        p && forecastFor(b, p, stats) ? h("p.small.muted.cc-fc", forecastFor(b, p, stats)) : null),
      h("span.icon-btn.fill.lg", { html: icon("book") })));
  }

  const counts = libraryCounts(books); // one pass, also tags and shelves
  const chip = (id, label) => h("a.chip" + (filter === id ? ".on" : ""), { href: "#/library?f=" + encodeURIComponent(id), onclick: () => store.set("libFilter", id) }, label);
  const search = h("input.input", { type: "search", placeholder: "Filter by title or author", "aria-label": "Filter library", value: q.q || "" });
  const sortSel = h("select.input.sm-select", { "aria-label": "Sort", onchange: () => { store.set("libSort", sortSel.value); refresh(); } }, SORTS.map(([v, l]) => h("option", { value: v, selected: v === sort }, l)));
  page.append(
    h("div.chips.lib-chips", chip("all", `All ${counts.all}`), chip("reading", `Reading ${counts.reading}`), chip("want", `Want to read ${counts.want}`), chip("finished", `Finished ${counts.finished}`), counts.dnf ? chip("dnf", `Did not finish ${counts.dnf}`) : null,
      chip("downloaded", `On this device ${counts.downloaded}`), counts.mine ? chip("mine", `My files ${counts.mine}`) : null,
      ...[...counts.tags.keys()].sort().map((t) => chip("tag:" + t, `#${t} ${counts.tags.get(t)}`)),
      ...shelves.map((s) => chip("shelf:" + s.id, `${s.name} ${counts.shelves.get(s.id) || 0}`)),
      h("button.chip.add-chip", { type: "button", onclick: async () => { const n = await promptDialog("New shelf", { placeholder: "e.g. Summer reading", okLabel: "Create" }); if (n && n.trim()) { const s = await saveShelf({ name: n.trim() }); store.set("libFilter", "shelf:" + s.id); go("#/library?f=shelf:" + s.id); } } }, "+ Shelf")),
    h("div.row.lib-tools", h("div.search.grow", h("span", { html: icon("search"), style: "display:contents" }), search), sortSel,
      books.some((b) => b.series && b.series.name) ? h("button.btn.ghost.sm.stack-btn" + (stack ? ".on" : ""), { type: "button", "aria-pressed": String(stack), title: "Show each series as one stack", onclick: toggleStack }, "Stack series") : null));

  let list = books.filter((b) => {
    if (filter === "all") return true;
    if (filter === "downloaded") return b.downloaded;
    if (filter === "mine") return b.source && b.source.kind === "local";
    if (filter.startsWith("shelf:")) return (b.shelves || []).includes(filter.slice(6));
    if (filter.startsWith("tag:")) return (b.tags || []).includes(filter.slice(4));
    return b.status === filter;
  });
  const by = {
    recent: (a, b) => (b.lastOpened || b.added || 0) - (a.lastOpened || a.added || 0),
    added: (a, b) => (b.added || 0) - (a.added || 0),
    title: (a, b) => a.title.replace(/^(the|a|an)\s+/i, "").localeCompare(b.title.replace(/^(the|a|an)\s+/i, "")),
    author: (a, b) => (a.author || "").split(/\s+/).pop().localeCompare((b.author || "").split(/\s+/).pop()) || a.title.localeCompare(b.title),
    progress: (a, b) => ((prog[b.id] || {}).pct || 0) - ((prog[a.id] || {}).pct || 0),
    rating: (a, b) => (b.rating || 0) - (a.rating || 0) || (b.lastOpened || 0) - (a.lastOpened || 0),
    series: (a, b) => (a.series ? 0 : 1) - (b.series ? 0 : 1) || ((a.series || {}).name || "").localeCompare((b.series || {}).name || "") || ((a.series || {}).n || 0) - ((b.series || {}).n || 0) || a.title.localeCompare(b.title),
  };
  list.sort(by[sort] || by.recent);
  const box = h("div.lib-box");
  // Search index: one folded string per book, built once (accents ignored, every word must match).
  const hay = new Map();
  const hayOf = (b) => { let x = hay.get(b.id); if (x == null) { x = bookHaystack(b); hay.set(b.id, x); } return x; };
  const status = h("p.sr-only", { role: "status", "aria-live": "polite" });
  let vg = null;
  const shelfHead = filter.startsWith("shelf:") ? shelves.find((s) => s.id === filter.slice(6)) : null;
  if (shelfHead) page.append(h("div.row.shelf-head", h("h2.grow", shelfHead.name),
    btn("ghost.sm", "edit", "Rename", async () => { const n = await promptDialog("Rename shelf", { value: shelfHead.name }); if (n && n.trim()) { shelfHead.name = n.trim(); await saveShelf(shelfHead); refresh(); } }),
    btn("ghost.sm", "delete", "Delete shelf", async () => { if (await confirmDialog("Delete shelf?", `The books stay in your library.`, "Delete", true)) { await deleteShelf(shelfHead.id); store.set("libFilter", "all"); go("#/library"); } })));
  const listRow = (b) => {
    if (b._stack) return stackRow(b);
    const p = prog[b.id];
    return h("div.item.lib-row" + (selected.has(b.id) ? ".sel" : ""), { dataset: { bid: b.id } },
      h("a.thumb.cv", { href: b.downloaded ? readHref(b.id) : bookHref(b.id), "aria-label": b.title }, cover(b, { size: "mini" })),
      h("a.meta", { href: b.downloaded ? readHref(b.id) : bookHref(b.id) }, h("span.title", cleanIf(b.title)), h("span.sub", [cleanIf(b.author || ""), b.status ? STATUS[b.status] : null, b.rating ? starsText(b.rating) : null, b.series ? `${b.series.name}${b.series.n ? " #" + b.series.n : ""}` : null, p ? Math.floor(p.pct * 100) + "%" : null, !b.downloaded ? "Not downloaded" : null].filter(Boolean).join(" · "))),
      iconBtn("more", "Options", (e) => bookMenu(e, b, refresh)));
  };
  // A whole series as one tile: the next book to read, linking to the series page.
  const stackTile = (b) => {
    const s = b._stack;
    const t = tile(b, { href: "#/series?name=" + encodeURIComponent(s.name), badge: `${s.count} books`, sub: `${s.name} · ${s.done} of ${s.count} read` });
    t.classList.add("series-stack");
    t.dataset.bid = b.id;
    t.setAttribute("aria-label", `${s.name}: series of ${s.count} books, ${s.done} read. Next: ${b.title}`);
    return t;
  };
  const stackRow = (b) => {
    const s = b._stack;
    const r = h("div.item.lib-row.series-stack", { dataset: { bid: b.id } },
      h("a.thumb.cv", { href: "#/series?name=" + encodeURIComponent(s.name), "aria-label": s.name }, cover(b, { size: "mini" })),
      h("a.meta", { href: "#/series?name=" + encodeURIComponent(s.name) }, h("span.title", s.name), h("span.sub", `Series · ${s.count} books · ${s.done} read · next: ${b.title}`)));
    return r;
  };
  const gridTile = (b) => {
    if (b._stack) return stackTile(b);
    const p = prog[b.id];
    const t = tile(b, { href: b.downloaded ? readHref(b.id) : bookHref(b.id), progress: p ? p.pct : null,
      badge: b.status === "finished" ? (b.rating ? starsText(b.rating) : "Finished") : b.status === "dnf" ? "DNF" : b.format === "pdf" ? "PDF" : b.format === "cbz" ? "Comic" : !b.downloaded ? "Cloud" : b.source && b.source.kind === "local" ? "Mine" : null,
      sub: p && b.status !== "finished" ? `${Math.floor(p.pct * 100)}% · ${b.author || ""}` : b.author || "Unknown author",
      onmenu: (e) => bookMenu(e, b, refresh) });
    t.dataset.bid = b.id;
    if (selecting) { t.classList.toggle("sel", selected.has(b.id)); t.setAttribute("aria-pressed", selected.has(b.id)); }
    t.querySelector(".art").append(h("button.tile-more", { type: "button", "aria-label": "Options for " + b.title, html: icon("more"), onclick: (e) => { e.preventDefault(); e.stopPropagation(); bookMenu(e, b, refresh); } }));
    return t;
  };
  const EMPTY = {
    want: ["bookmark", "Nothing on your want-to-read list", "Tap \"Want to read\" on any book's page to save it for later. Shuffle the list from the palette (Ctrl+K) when you can't decide."],
    reading: ["book", "Nothing in progress", "Open any book and it shows up here, with your place kept on this device."],
    finished: ["check", "No finished books yet", "Reach the last page, or choose \"Mark: Finished\" from a book's menu. Finished books count towards your yearly goal."],
    downloaded: ["download", "No books on this device", "Download a book from its page to read it offline."],
    mine: ["upload", "No files of your own", "Import EPUB, PDF, comics (CBZ), FB2, Word, text or Markdown files. They never leave this device."],
  };
  const render = () => {
    const needle = search.value.trim();
    // Stacked series only while browsing: a search or select mode lists every book.
    const shown = needle ? filterBooks(list, needle, hayOf) : stack && !selecting ? stackSeries(list) : list;
    renderBulk(shown);
    if (vg) { vg.destroy(); vg = null; }
    status.textContent = needle ? (shown.length ? plural(shown.length, "book") + " found" : "No matches") : "";
    if (!shown.length) {
      const [ic, t, x] = needle ? ["search", "No matches", `Nothing in this view matches "${needle}". Try fewer words, or search the free catalogue.`] : EMPTY[filter] || ["library", filter.startsWith("shelf:") ? "This shelf is empty" : "Nothing here yet", filter.startsWith("shelf:") ? "Add books from their menu (⋯ → Add to shelf)." : ""];
      box.replaceChildren(emptyState(ic, t, x, needle ? h("a.btn", { href: "#/search?q=" + encodeURIComponent(needle) }, "Search free books") : filter === "mine" ? btn("primary", "upload", "Import files", importDialog) : null));
      return;
    }
    const inner = view === "list" ? h("div.list.lib-list") : h("div.grid.books");
    const make = view === "list" ? listRow : gridTile;
    // Big libraries are windowed: only the tiles on screen exist.
    if (shown.length >= VIRTUAL_MIN) { vg = virtualGrid(inner, shown, make, { list: view === "list", label: `Library, ${plural(shown.length, "book")}` }); box.replaceChildren(vg); }
    else { inner.append(...shown.map(make)); box.replaceChildren(inner); }
  };
  // Select mode: tapping a book selects it; the bar offers bulk actions.
  const bulk = h("div.bulk-bar", { role: "toolbar", "aria-label": "Selected books" });
  const renderBulk = (shown) => {
    page.classList.toggle("selecting", selecting);
    if (!selecting) { bulk.remove(); return; }
    const done = (removed) => { if (removed) selected.clear(); refresh(); };
    bulk.replaceChildren(h("strong.grow", { "aria-live": "polite" }, selected.size ? plural(selected.size, "book") + " selected" : "Tap books to select them"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => { const all = shown.every((b) => selected.has(b.id)); shown.forEach((b) => (all ? selected.delete(b.id) : selected.add(b.id))); render(); } }, shown.length && shown.every((b) => selected.has(b.id)) ? "Select none" : "Select all"),
      h("button.btn.primary.sm", { type: "button", disabled: !selected.size, onclick: (e) => bulkMenu(e, [...selected], done) }, "Actions"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => { selecting = false; selected.clear(); refresh(); } }, "Done"));
    page.append(bulk);
  };
  box.addEventListener("click", (e) => {
    if (!selecting) return;
    const el = e.target.closest("[data-bid]");
    if (!el || e.target.closest(".tile-more, .icon-btn")) return;
    e.preventDefault(); e.stopPropagation();
    const id = el.dataset.bid;
    if (selected.has(id)) selected.delete(id); else selected.add(id);
    el.classList.toggle("sel", selected.has(id));
    el.setAttribute("aria-pressed", selected.has(id));
    renderBulk(search.value.trim() ? filterBooks(list, search.value, hayOf) : list);
  }, true);
  function toggleStack() { store.set("libStack", !stack); refresh(); }
  search.addEventListener("input", list.length > 300 ? debounce(render, 120) : render);
  render();
  page.append(status, box);
  return page;
}

function ring(frac, big, small) {
  const f = clamp(frac, 0, 1);
  return h("div.ring", { style: { "--p": f * 360 + "deg" } }, h("div.ring-in", h("strong", big), h("span", small)));
}

/* ----------------------------------------------------------------- stats */

export async function statsPage() {
  const page = h("div.page.stats");
  const [stats, books, prog, allHl] = await Promise.all([allStats(), myBooks(), allProgress(), allHighlights()]);
  const mineIds = new Set(books.map((b) => b.id));
  const g = goal();
  const days = Object.keys(stats).sort();
  const sum = (pred, k = "sec") => days.filter(pred).reduce((s, d) => s + (stats[d][k] || 0), 0);
  const now = new Date();
  const ymd = (d) => today(d);
  const weekAgo = new Date(now); weekAgo.setDate(now.getDate() - 6);
  const monthKey = ymd(now).slice(0, 7), yearKey = String(now.getFullYear());
  const todaySec = (stats[today()] || {}).sec || 0;
  const weekSec = sum((d) => d >= ymd(weekAgo));
  const monthSec = sum((d) => d.startsWith(monthKey));
  const yearSec = sum((d) => d.startsWith(yearKey));
  const allSec = sum(() => true);
  const pages = sum(() => true, "pages");
  const streak = streakOf(stats);
  let best = 0, run = 0, prevDay = null;
  for (const d of days) {
    if ((stats[d].sec || 0) < 60) { run = 0; prevDay = d; continue; }
    const p = prevDay ? new Date(prevDay) : null;
    const cur = new Date(d);
    run = p && Math.round((cur - p) / 86400000) === 1 && run ? run + 1 : 1;
    best = Math.max(best, run);
    prevDay = d;
  }
  const finished = books.filter((b) => b.status === "finished");
  const perYear = {};
  for (const b of finished) { const y = b.finishedAt ? new Date(b.finishedAt).getFullYear() : "Earlier"; perYear[y] = (perYear[y] || 0) + 1; }
  const thisYear = perYear[now.getFullYear()] || 0;

  // Last 14 days chart
  const bars = [];
  let max = 1;
  for (let i = 13; i >= 0; i--) { const d = new Date(now); d.setDate(now.getDate() - i); const k = ymd(d); const v = ((stats[k] || {}).sec || 0) / 60; max = Math.max(max, v); bars.push({ d, v }); }
  const tilesEl = (label, value, sub) => h("div.card.stat", h("div.small.muted", label), h("div.stat-v", value), sub ? h("div.small.muted", sub) : null);

  const goalBooks = h("input.input", { type: "number", min: "1", max: "500", value: String(g.books), "aria-label": "Books per year" });
  const goalMin = h("input.input", { type: "number", min: "1", max: "600", value: String(g.minutes), "aria-label": "Minutes per day" });
  page.append(
    h("div.page-head", h("h1", "Reading stats"), btn("primary", "photo", `${now.getFullYear()} in books`, () => wrapDialog(now.getFullYear())), btn("ghost", "fire", "Streak calendar", () => go("#/streak"))),
    h("div.stat-grid",
      tilesEl("Today", fmt.duration(todaySec), `goal ${g.minutes} min`),
      tilesEl("This week", fmt.duration(weekSec)),
      tilesEl("This month", fmt.duration(monthSec)),
      tilesEl(String(now.getFullYear()), fmt.duration(yearSec), `${thisYear} of ${g.books} books`),
      tilesEl("Streak", plural(streak, "day"), `best ${plural(best, "day")}`),
      tilesEl("All time", fmt.duration(allSec), `${pages.toLocaleString()} pages turned`),
      tilesEl("Reading speed", `${wpm()} wpm`, "learned on this device"),
      tilesEl("Finished", plural(finished.length, "book"))),
    paceLine(books, g),
    heatmapCard(stats, g.minutes),
    forecastCard(books, prog, stats),
    h("div.section", h("h2", "Last 14 days")),
    h("div.card.chart", h("div.bars", bars.map((b) => h("div.barcol", { title: `${b.d.toLocaleDateString()}: ${Math.round(b.v)} min` },
      h("div.barv", { style: { height: clamp(b.v / max, 0, 1) * 100 + "%" }, class: b.v >= g.minutes ? "met" : "" }),
      h("span.small.muted", b.d.toLocaleDateString(undefined, { weekday: "narrow" })))))),
    h("div.section", h("h2", "Books finished by year")),
    Object.keys(perYear).length ? h("div.list", Object.entries(perYear).sort((a, b) => String(b[0]).localeCompare(String(a[0]))).map(([y, n]) => h("div.item", h("span.meta", h("span.title", String(y))), h("span.badge", plural(n, "book"))))) : h("p.muted.small", "Finish a book (or mark one as finished) and it shows up here."),
    finished.length ? h("div.shelf.books.pt", finished.sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0)).slice(0, 20).map((b) => tile(b, { sub: b.finishedAt ? new Date(b.finishedAt).toLocaleDateString() : "" }))) : null,
    challengesSection(books, () => dispatchEvent(new HashChangeEvent("hashchange"))),
    mixCard(books),
    achievementsCard(books, stats, allHl.filter((x) => mineIds.has(x.bookId))),
    h("div.section", h("h2", "Goals")),
    h("form.card.row.wrap.goals", { onsubmit: (e) => { e.preventDefault(); store.set("goal", { books: clamp(+goalBooks.value || 12, 1, 500), minutes: clamp(+goalMin.value || 20, 1, 600) }); toast("Goals saved."); } },
      h("label.field.grow", h("span", "Books per year"), goalBooks), h("label.field.grow", h("span", "Minutes per day"), goalMin), h("button.btn.primary", { type: "submit" }, "Save")),
    h("div.row.wrap.pt",
      btn("ghost.sm", "speed", "Reset reading speed", async () => { if (await confirmDialog("Reset reading speed?", "FreeBooks learns how fast you read to estimate time left. Start over at 230 words a minute?", "Reset")) { store.set("wpm", 230); store.set("wpmSamples", 0); dispatchEvent(new HashChangeEvent("hashchange")); } })),
    h("p.small.muted", "Stats are kept only on this device and included in FreeCore's \"Backup & move\" file."));
  return page;
}

/* ------------------------------------------------------- all highlights */

export async function notesPage() {
  const page = h("div.page");
  const [all, books, mine] = await Promise.all([allHighlights(), allBooks(), myBooks()]);
  const vis = new Set(mine.map((b) => b.id)), known = new Set(books.map((b) => b.id));
  const hls = all.filter((x) => vis.has(x.bookId) || !known.has(x.bookId));
  const byBook = new Map();
  for (const x of hls) { if (!byBook.has(x.bookId)) byBook.set(x.bookId, []); byBook.get(x.bookId).push(x); }
  const bk = Object.fromEntries(books.map((b) => [b.id, b]));
  page.append(h("div.page-head", h("h1", "Highlights & notes"), hls.length ? h("a.btn.primary", { href: "#/review" }, "Daily review") : null),
    hls.length ? h("div.row.wrap.nb-actions",
    btn("ghost.sm", "download", "Markdown", () => {
      const md = [...byBook.entries()].map(([id, list]) => highlightsMarkdown(bk[id] || { title: "Unknown book" }, list)).join("\n\n---\n\n");
      downloadBlob(new Blob([md], { type: "text/markdown" }), `freebooks-highlights-${today()}.md`);
    }),
    btn("ghost.sm", "download", "CSV", () => exportCsv(hls.map((x) => ({ ...x, book: bk[x.bookId] })))),
    btn("ghost.sm", "file", "Printable page", () => {
      const html = [...byBook.entries()].map(([id, list]) => highlightsHtml(bk[id] || { title: "Unknown book" }, list).replace(/^[\s\S]*<body>|<\/body>[\s\S]*$/g, "")).join("<hr>");
      const shell = highlightsHtml({ title: "FreeBooks highlights" }, []).replace(/<body>[\s\S]*<\/body>/, () => "<body>" + html + "</body>");
      downloadBlob(new Blob([shell], { type: "text/html" }), `freebooks-highlights-${today()}.html`);
    }, { title: "Printable web page (save as PDF from the print dialog)" }),
    btn("ghost.sm", "upload", "Import My Clippings.txt", () => import("./clippings.js").then((m) => m.importClippingsDialog()), { title: "Import highlights from an e-reader's My Clippings.txt file" })) : null);
  if (!hls.length) { page.append(emptyState("note", "No highlights yet", "While reading, select text and pick a colour. Your highlights and notes from every book collect here. Add #tags to notes to group them.", btn("", "upload", "Import My Clippings.txt", () => import("./clippings.js").then((m) => m.importClippingsDialog())))); return page; }
  const q = h("input.input", { type: "search", placeholder: "Search your highlights", "aria-label": "Search highlights" });
  const box = h("div.stack");
  let color = "", tag = "";
  const tags = [...new Map(hls.flatMap((x) => extractTags(x.note)).map((t) => [t, 0])).keys()].sort();
  const usedColors = [...new Set(hls.map((x) => x.color || "yellow"))];
  const chipsBox = h("div.chips.wrap.nb-filters");
  const renderChips = () => chipsBox.replaceChildren(
    usedColors.length > 1 ? h("button.chip" + (!color ? ".on" : ""), { type: "button", onclick: () => { color = ""; renderChips(); render(); } }, "All colours") : null,
    ...(usedColors.length > 1 ? usedColors.map((c) => h("button.chip.cchip" + (color === c ? ".on" : ""), { type: "button", "aria-label": c + " highlights", onclick: () => { color = color === c ? "" : c; renderChips(); render(); } }, h("span.swatch.c-" + c), c)) : []),
    ...tags.map((t) => h("button.chip" + (tag === t ? ".on" : ""), { type: "button", onclick: () => { tag = tag === t ? "" : t; renderChips(); render(); } }, "#" + t)));
  renderChips();
  const render = () => {
    const n = q.value.trim().toLowerCase();
    box.replaceChildren(...[...byBook.entries()].map(([id, list]) => {
      const b = bk[id] || { id, title: "Removed book" };
      const items = list.filter((x) => (!n || (x.text + " " + (x.note || "")).toLowerCase().includes(n)) && (!color || (x.color || "yellow") === color) && (!tag || extractTags(x.note).includes(tag))).sort((a, c) => a.ch - c.ch || a.start - c.start);
      if (!items.length) return null;
      return h("section.card.nb",
        h("div.row", h("div.nb-cover", cover(b, { size: "mini" })), h("div.grow", h("h3", b.title), h("div.small.muted", `${b.author || ""} · ${plural(items.length, "highlight")}`)),
          iconBtn("chat", "Send to FreeMessenger", () => { const md = highlightsMarkdown(b, items); sendToMessenger({ text: md.length > 3500 ? md.slice(0, 3500) + "\n…" : md }); }),
          iconBtn("download", "Export Markdown", () => downloadBlob(new Blob([highlightsMarkdown(b, items)], { type: "text/markdown" }), `${b.title.replace(/[^\w\- ]+/g, "").slice(0, 60)} - highlights.md`))),
        h("div.nb-list", items.map((x) => h("a.nb-item", { href: b.downloaded ? (x.ch < 0 ? `#/read/${encodeURIComponent(id)}?q=${encodeURIComponent(x.text.replace(/\s+/g, " ").slice(0, 40))}` : `#/read/${encodeURIComponent(id)}?ch=${x.ch}&off=${x.start}`) : bookHref(id) },
          h("span.swatch.c-" + x.color), h("span.grow", h("span.qt", x.text.length > 300 ? x.text.slice(0, 300) + "…" : x.text), x.note ? h("span.nt", x.note) : null, h("span.small.muted", x.chTitle || "")),
          h("button.icon-btn.nb-card", { type: "button", "aria-label": "Quote card", title: "Quote card", html: icon("photo"), onclick: (e) => { e.preventDefault(); e.stopPropagation(); quoteCardDialog(x.text, b, x.note); } }),
          h("button.icon-btn.nb-tonotes", { type: "button", "aria-label": "Save to FreeNotes", title: "Save to FreeNotes", html: icon("note"), onclick: (e) => { e.preventDefault(); e.stopPropagation(); saveQuoteToNotes(x.text, b); } })))));
    }));
  };
  q.addEventListener("input", render);
  render();
  page.append(q, chipsBox, box);
  return page;
}
