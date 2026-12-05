// FreeBooks: free classic ebooks and your own files, with a reader that's a
// pleasure to use. Entry point: shell, routes, commands, settings, device
// adaptations and OS integrations (file handlers, share target, drag & drop).
import { h, shell, makeRouter, boot, shortcut, extraSettings, toast, fmt, iconBtn, menu, device, gamepadMap, registerCommand, confirmDialog, storageInfo, icon, onboarding, resetOnboarding, publishSummary } from "../core/core.js";
import { homePage, searchPage, shelfPage, browsePage, authorPage, bookPage } from "./views.js";
import { libraryPage, statsPage, notesPage, importDialog } from "./libview.js";
// The reader (the biggest module) and the page viewer load on first use; the
// service worker has them cached, so this works offline too.
let RD = null, PV = null;
const loadReader = async () => (RD = RD || (await import("./reader.js")));
const loadPages = async () => (PV = PV || (await import("./pages.js")));
const textReaderOpen = () => !!RD && RD.readerOpen();
const textReaderAction = (name) => RD && RD.readerAction(name);
const pagesOpen = () => !!PV && PV.pagesOpen();
const pagesAction = (name) => PV && PV.pagesAction(name);
const closeReader = () => RD && RD.closeReader();
const closePages = () => PV && PV.closePages();
import { importFiles } from "./books.js";
import { allBooks, removeBook, store, readerPrefs, setReaderPref, allProgress, getBook, storageFullToast } from "./store.js";
import { isQuotaError } from "./logic.js";
import { FIXED } from "./formats.js";
import { listsPage, kidsPage, randomBook, randomPage, LISTS } from "./discover.js";
import { reviewPage, exportCsv } from "./review.js";
import { seriesPage, tbrShuffle, wrapDialog } from "./journal.js";
import { opdsPage, opdsFeedPage } from "./opds.js";
import { profilesDialog, profiles, currentProfile, switchProfile, applyProfileAttr, myBooks } from "./profiles.js";
import { mountDock, rehost, toggle as audioToggle, current as audioCurrent, stopAudio, speedDialog, sleepMenu, setSleep, addAbMark, abMarksDialog, setSkip, openCar, jumpMark, exportAbMarks } from "./audio.js";
import { clubPage, newClubDialog, joinDialog, clubReminder } from "./club.js";
import { libraryToolsMenu, duplicatesDialog, exportLibrary, makeMissingCovers } from "./tools.js";
import { startSelect } from "./libview.js";
import { importFonts } from "./fonts.js";
import { CURATED } from "./sources.js";
import { emptyState, go, readHref } from "./ui.js";
import { cardCommand, authorCommands } from "./cards.js";
import { vocabPage, flashcards } from "./vocab.js";
import { wikisourcePage, pasteDialog } from "./wikisource.js";
import { importClippingsDialog } from "./clippings.js";
import { streakPage } from "./streak.js";
import { importPacketDialog, exportPacketDialog, clubs } from "./club.js";

// The text reader and the page viewer (PDF, comics) look the same to the rest of the app.
const readerOpen = () => textReaderOpen() || pagesOpen();
const readerAction = (name) => (pagesOpen() ? pagesAction(name) : textReaderAction(name));

const MORE = [
  { href: "#/review", label: "Daily highlights review", icon: "history" },
  { href: "#/notes", label: "Highlights & notes", icon: "note" },
  { href: "#/stats", label: "Reading stats, goals & challenges", icon: "equalizer" },
  { href: "#/streak", label: "Reading streak calendar", icon: "fire" },
  { href: "#/lists", label: "Reading lists", icon: "star" },
  { href: "#/kids", label: "Kids' corner", icon: "heart" },
  { href: "#/series", label: "Series", icon: "library" },
  { href: "#/opds", label: "Catalogs (OPDS)", icon: "cloud" },
  { href: "#/study", label: "Flashcards & quiz (study decks)", icon: "history" },
  { href: "#/vocab", label: "Vocabulary & flashcards", icon: "textsize" },
  { href: "#/wikisource", label: "Wikisource & Wikipedia", icon: "globe" },
  { href: "#/club", label: "Book clubs", icon: "chat" },
  { label: "Library tools…", icon: "build", run: (e) => libraryToolsMenu(e, { select: () => { go("#/library"); setTimeout(startSelect, 150); } }) },
  { href: "#/scan", label: "Scan a textbook (camera or photos)", icon: "photo" },
  { label: "Read it later: paste text…", icon: "file", run: () => pasteDialog() },
  { label: "Import e-reader highlights (My Clippings.txt)…", icon: "upload", run: () => importClippingsDialog() },
  { href: "#/browse", label: "Browse by language & subject", icon: "globe" },
  { label: "Profiles…", icon: "person", run: () => profilesDialog() },
];
const { main, dock } = shell({
  app: "books",
  nav: [
    { href: "#/", label: "Discover", icon: "home", tab: true },
    { href: "#/search", label: "Search", icon: "search", tab: true },
    { href: "#/library", label: "Library", icon: "library", tab: true },
    { href: "#/notes", label: "Highlights & notes", short: "Notes", icon: "note", tab: true },
    { href: "#/stats", label: "Stats & goals", short: "Stats", icon: "equalizer", tab: true },
    { href: "#/review", label: "Daily review", icon: "history" },
    { href: "#/lists", label: "Reading lists", icon: "star" },
    { href: "#/kids", label: "Kids' corner", icon: "heart" },
    { href: "#/series", label: "Series", icon: "library" },
    { href: "#/opds", label: "Catalogs (OPDS)", icon: "cloud" },
    { href: "#/study", label: "Flashcards", icon: "history" },
    { href: "#/vocab", label: "Vocabulary", icon: "textsize" },
    { href: "#/wikisource", label: "Wikisource", icon: "globe" },
    { href: "#/club", label: "Book clubs", icon: "chat" },
    "-",
    { label: "Genres" },
    ...CURATED.slice(0, 9).map((c) => ({ href: "#/shelf/" + c.id, label: c.label, icon: c.icon })),
    { href: "#/browse", label: "Languages & subjects", icon: "globe" },
  ],
  topActions: [iconBtn("upload", "Import books", () => importDialog()), iconBtn("menu", "More", (e) => menu(e, MORE.map((m) => ({ label: m.label, icon: m.icon, onclick: () => (m.run ? m.run(e) : go(m.href)) }))), "top-more")],
});
boot("books");
applyProfileAttr();
mountDock(dock);

const notFound = () => h("div.page", emptyState("info", "Page not found", "That link doesn't lead anywhere in FreeBooks.", h("a.btn.primary", { href: "#/" }, "Discover books")));
const router = makeRouter(main, { notFound });
router
  .add("/", () => homePage())
  .add("/search", (p, q) => searchPage(q))
  .add("/library", (p, q) => libraryPage(q))
  .add("/stats", () => statsPage())
  .add("/notes", () => notesPage())
  .add("/browse", (p, q) => browsePage(q))
  .add("/shelf/:id", (p) => shelfPage(p))
  .add("/author/:name", (p) => authorPage(p))
  .add("/book/:key", (p) => bookPage(p))
  .add("/review", () => reviewPage())
  .add("/lists", (p, q) => listsPage(q))
  .add("/kids", () => kidsPage())
  .add("/series", (p, q) => seriesPage(q))
  .add("/opds", () => opdsPage())
  .add("/opds/feed", (p, q) => opdsFeedPage(q))
  .add("/vocab", (p, q) => vocabPage(q))
  .add("/wikisource", (p, q) => wikisourcePage(q))
  .add("/club", (p, q) => clubPage(q))
  .add("/streak", (p, q) => streakPage(q))
  // Study: flashcards made from a book, spaced-repetition review, quiz, export (loaded on first use).
  .add("/study", async () => (await import("./flash.js")).studyListPage())
  .add("/study/:id", async (p, q) => (await import("./flash.js")).deckPage(p, q))
  // Textbook scanning (camera / photos / scanned PDF → on-device OCR → a book), loaded on first use.
  .add("/scan", async (p, q) => (await import("./scan.js")).scanView({}, q))
  .add("/scan/:id", async (p, q) => (await import("./scan.js")).scanView(p, q))
  .add("/read/:id", async (p, q) => {
    const b = await getBook(p.id);
    if (b && FIXED.has(b.format)) return (await loadPages()).pagesView(p.id, q);
    return (await loadReader()).readerView(p.id, q);
  });
router.onChange((path) => {
  const r = path.split("/")[1] || "home";
  document.documentElement.dataset.route = r;
  if (r !== "read") { closeReader(); closePages(); document.title = "FreeBooks"; setTimeout(rehost, 60); }
  // The first-run tour points at the home screen: leaving it ends the tour, so
  // its keyboard handler (arrows, Escape) can't keep eating the reader's keys.
  if (document.querySelector(".fc-tour-layer")) document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
});
router.render();
setTimeout(() => { try { clubReminder(); } catch (e) { console.warn(e); } }, 2500);
// A scan whose text recognition was cut short (reload, closed tab): offer to finish it.
setTimeout(() => { if (!location.hash.startsWith("#/scan")) import("./scan.js").then((m) => m.resumeHint()).catch(() => {}); }, 5000);
// Warm the reader module while idle so the first book opens without a wait.
(window.requestIdleCallback || ((f) => setTimeout(f, 3000)))(() => loadReader().catch(() => {}));
// Storage full anywhere (a write we didn't catch): an actionable toast, not a silent failure.
addEventListener("unhandledrejection", (e) => { if (isQuotaError(e.reason) || (e.reason && e.reason.quota)) { e.preventDefault(); storageFullToast(); } });

/* ----------------------------------------------------------- first run */
// A short tour of the app on the first visit (replay: palette → "FreeBooks tour").
function appTour(force = false) {
  const tab = (href) => document.querySelector(`.tabbar a[href="${href}"], .nav a[href="${href}"]`);
  return onboarding("books", [
    { title: "Welcome to FreeBooks", text: "70,000+ free classics and your own files, in a reader you can make your own. Nothing leaves this device: no account, no tracking." },
    { target: tab("#/search"), title: "Find a book", text: "Search Project Gutenberg and Standard Ebooks by title, author or subject. Press / anywhere." },
    { target: tab("#/library"), title: "Your library", text: "Books you save, download or import live here, with your place, highlights and reading goals." },
    { target: '[aria-label="Import books"]', title: "Bring your own", text: "Import EPUB, PDF, comics, Word, text or Markdown files, or drop them on the window." },
    { target: ".top-more", title: "Lots more", text: "Daily highlight review, vocabulary, book clubs, audiobooks, Wikisource and more. Ctrl+K finds anything." },
  ], { force });
}
setTimeout(() => { if (!textReaderOpen() && !pagesOpen() && !document.querySelector(".backdrop")) appTour(); }, 1200);

/* ------------------------------------------------------- e-ink everywhere */
const applyEink = () => document.documentElement.toggleAttribute("data-eink", !!readerPrefs().eink);
applyEink();
import("./store.js").then((m) => m.on("readerPrefs", applyEink));

// The hub's Today strip (core/intents.js publishSummary): the book being read
// in this profile, its title and how far in. Text only; no highlights or notes.
async function publishReading() {
  try {
    const { visible } = await import("./profiles.js");
    const prog = await allProgress();
    const open = Object.entries(prog || {}).filter(([, p]) => p && p.updated && (p.pct || 0) < 0.995).sort((a, b) => b[1].updated - a[1].updated);
    const items = [];
    for (const [id, p] of open.slice(0, 8)) {
      const b = await getBook(id);
      if (!b || !visible(b) || typeof b.title !== "string" || !b.title) continue;
      items.push({ title: b.title, sub: [typeof b.author === "string" ? b.author : "", Math.floor((p.pct || 0) * 100) + "% read"].filter(Boolean).join(" · "), route: "#/read/" + encodeURIComponent(id) });
      if (items.length) break;
    }
    publishSummary("books", items);
  } catch {}
}
let readingTimer = 0;
const readingSoon = () => { clearTimeout(readingTimer); readingTimer = setTimeout(publishReading, 3000); };
import("./store.js").then((m) => { m.on("progress", readingSoon); m.on("books", readingSoon); });
addEventListener("hashchange", readingSoon); // also after a profile switch
setTimeout(publishReading, 1500);

/* ------------------------------------------------------- commands & keys */
const cmd = (id, label, ic, run, keywords = []) => registerCommand({ id: "books:" + id, label, icon: ic, run, keywords: ["books", ...keywords] });
cmd("home", "Discover free books", "home", () => go("#/"), ["browse", "catalogue"]);
cmd("search", "Search books", "search", () => go("#/search"), ["find", "author", "title"]);
cmd("library", "Your library", "library", () => go("#/library"), ["my books", "shelves"]);
cmd("want", "Want to read list", "bookmark", () => { store.set("libFilter", "want"); go("#/library?f=want"); }, ["wishlist", "later"]);
cmd("finished", "Finished books", "check", () => { store.set("libFilter", "finished"); go("#/library?f=finished"); });
cmd("notes", "Highlights & notes", "note", () => go("#/notes"), ["annotations", "quotes"]);
cmd("stats", "Reading stats, goals & streak", "equalizer", () => go("#/stats"), ["time", "statistics"]);
cmd("browse", "Browse by language or subject", "globe", () => go("#/browse"), ["french", "german", "spanish", "topic"]);
cmd("import", "Import books: EPUB, PDF, comics (CBZ), FB2, TXT, HTML, Markdown, DOCX", "upload", () => importDialog(), ["open", "file", "add", "pdf", "cbz", "docx", "document", "comic", "fb2"]);
cmd("review", "Daily highlights review", "history", () => go("#/review"), ["spaced repetition", "flashcards", "remember"]);
cmd("lists", "Reading lists", "star", () => go("#/lists"), ["curated", "school", "grade", "short"]);
for (const l of LISTS) cmd("list:" + l.id, "Reading list: " + l.title, l.icon, () => go("#/lists?id=" + l.id), ["list"]);
cmd("kids", "Kids' corner: picture books & children's classics", "heart", () => go("#/kids"), ["children", "picture books", "fairy tales"]);
cmd("series", "Your series", "library", () => go("#/series"), ["sequel", "order"]);
cmd("tbr", "Shuffle your want-to-read list", "shuffle", () => tbrShuffle(), ["tbr", "random", "what next", "pick"]);
cmd("wrap", "Your year in books (shareable image)", "photo", () => wrapDialog(), ["wrapped", "wrap-up", "year", "summary"]);
cmd("csv", "Export all highlights to CSV", "download", () => exportCsv(), ["spreadsheet", "export"]);
cmd("opds", "Catalogs (OPDS)", "cloud", () => go("#/opds"), ["feed", "server", "library server"]);
cmd("randombook", "Surprise me: a random free book", "shuffle", () => randomBook(), ["random", "lucky"]);
cmd("randompage", "Open one of my books at a random page", "book", () => randomPage(), ["random", "serendipity"]);
cmd("profiles", "Profiles (family & kids)", "person", () => profilesDialog(), ["family", "child", "user", "account"]);
cmd("fonts", "Add a reading font from this device", "textsize", () => importFonts(), ["font", "ttf", "otf", "woff"]);
cmd("audio", "Audiobook: play / pause", "podcast", () => audioToggle(), ["librivox", "listen"]);
registerCommand({ id: "books:study", label: "Flashcards: all study decks", icon: "history", keywords: ["books", "study", "review", "spaced repetition", "quiz", "cards", "anki"], run: () => go("#/study") });
registerCommand(cardCommand()); // "Send this book in FreeMessenger" / "…to chat" on a book page
for (const c of authorCommands()) registerCommand(c); // the author in FreeMusic / FreeVideo (core/intents.js)
registerCommand({ id: "books:audiostop", label: "Stop the audiobook", icon: "stop", run: () => stopAudio(), when: () => !!audioCurrent(), keywords: ["books", "librivox"] });
registerCommand({ id: "books:profile-switch", input: true, label: (q) => `Switch to profile "${q}"`, run: (q) => { const p = profiles().find((x) => x.name.toLowerCase().startsWith(q.trim().toLowerCase())); if (p) switchProfile(p.id); else toast("No profile called " + q); }, when: () => profiles().length > 1, keywords: ["books"] });
registerCommand({ id: "books:search-input", input: true, label: (q) => `Search free books for "${q}"`, run: (q) => go("#/search?q=" + encodeURIComponent(q.trim())), keywords: ["books"] });
cmd("vocab", "Vocabulary: words you looked up", "textsize", () => go("#/vocab"), ["words", "dictionary", "vocabulary builder"]);
cmd("flashcards", "Practise vocabulary flashcards", "history", () => flashcards(), ["words", "learn", "quiz"]);
cmd("wikisource", "Wikisource: free source texts in many languages", "globe", () => go("#/wikisource"), ["poems", "speeches", "documents", "library"]);
registerCommand({ id: "books:wikisource-input", input: true, label: (q) => `Search Wikisource for "${q}"`, run: (q) => go("#/wikisource?q=" + encodeURIComponent(q.trim())), keywords: ["books", "wikisource"] });
cmd("wikipedia", "Save a Wikipedia article as a book", "globe", () => go("#/wikisource"), ["article", "offline", "encyclopedia"]);
cmd("scan", "Scan a textbook: photograph pages, read the text on this device", "photo", () => go("#/scan"), ["scan", "camera", "ocr", "photo", "textbook", "pages", "recognise", "recognize", "pdf scan"]);
cmd("scan-camera", "Scan pages with the camera now", "photo", () => { go("#/scan"); setTimeout(() => document.querySelector(".scan-camera-btn") && document.querySelector(".scan-camera-btn").click(), 400); }, ["scan", "camera", "ocr", "photograph"]);
cmd("paste", "Read it later: paste text, Markdown or a link", "file", () => pasteDialog(), ["read later", "clipboard", "article"]);
cmd("clippings", "Import e-reader highlights (My Clippings.txt)", "upload", () => importClippingsDialog(), ["e-reader", "clippings", "import", "highlights"]);
cmd("heatmap", "Reading heatmap, forecasts & achievements", "equalizer", () => go("#/stats"), ["calendar", "badges", "awards", "finish date", "mix"]);
cmd("continue", "Continue reading", "book", continueReading, ["resume", "last book"]);
cmd("tour", "FreeBooks tour: what's where", "info", () => { go("#/"); setTimeout(() => appTour(true), 300); }, ["help", "onboarding", "welcome", "how to", "tips"]);
cmd("reader-tour", "Reader tour (shown next time you open a book)", "info", () => { resetOnboarding("books-reader"); store.set("seenReaderHelp", false); toast("The reader tour will show the next time you open a book."); }, ["help", "reader", "tips"]);
cmd("eink", "E-ink mode on/off", "contrast", () => { setReaderPref("eink", !readerPrefs().eink); toast(readerPrefs().eink ? "E-ink mode on." : "E-ink mode off."); }, ["paper", "black and white"]);
// Round 4: library tools, study, book clubs, audiobook player extras.
cmd("libtools-select", "Select books in your library (bulk tag, shelve, remove)", "check", () => { go("#/library"); setTimeout(startSelect, 150); }, ["bulk", "multi", "batch", "tag"]);
cmd("duplicates", "Find duplicate books", "search", () => duplicatesDialog(), ["duplicate", "double", "clean up"]);
cmd("export-csv", "Export your library as a CSV spreadsheet", "download", () => exportLibrary("csv"), ["csv", "spreadsheet", "backup", "list"]);
cmd("export-json", "Export your library as JSON", "download", () => exportLibrary("json"), ["json", "data", "backup"]);
cmd("covers", "Make covers for books without one", "photo", () => makeMissingCovers(), ["cover", "generator", "artwork"]);
cmd("clubs", "Book clubs: shared reading schedules", "chat", () => go("#/club"), ["club", "group", "schedule", "discussion", "class", "read together"]);
cmd("club-new", "Start a book club", "add", () => newClubDialog(), ["club", "group", "schedule"]);
cmd("club-join", "Join a book club with a link or code", "link", () => joinDialog(), ["club", "invite", "code"]);
// Round 7: streak calendar, club packet files.
cmd("streak", "Reading streak calendar", "fire", () => go("#/streak"), ["streak", "calendar", "month", "days", "rest day", "habit"]);
cmd("club-packet-import", "Open a book-club packet file", "upload", () => importPacketDialog(), ["club", "packet", "highlights", "questions", "group"]);
registerCommand({ id: "books:club-packet-export", label: "Save this club as a packet file (highlights + questions)", icon: "download", keywords: ["books", "club", "packet", "export"],
  when: () => /^#\/club\?id=/.test(location.hash), run: () => { const id = new URLSearchParams(location.hash.split("?")[1]).get("id"); const c = clubs().find((x) => x.id === id); if (c) exportPacketDialog(c); } });
cmd("stickers", "Kids' sticker book", "star", () => go("#/kids"), ["stickers", "rewards", "children"]);
const ab = (id, label, ic, run, keywords = []) => registerCommand({ id: "books:" + id, label, icon: ic, run, when: () => !!audioCurrent(), keywords: ["books", "audiobook", "librivox", ...keywords] });
ab("ab-speed", "Audiobook speed…", "speed", () => speedDialog(), ["faster", "slower", "rate"]);
ab("ab-sleep", "Audiobook sleep timer (15 minutes, fades out)", "sleep", () => setSleep(15), ["sleep", "bedtime", "timer"]);
ab("ab-sleep-menu", "Audiobook sleep timer…", "sleep", () => sleepMenu(document.querySelector(".ab-bar") || document.body), ["sleep", "timer"]);
ab("ab-mark", "Bookmark this moment in the audiobook", "bookmark", () => addAbMark(), ["bookmark", "note", "clip"]);
ab("ab-nextmark", "Audiobook: jump to the next bookmark", "next", () => jumpMark(1), ["bookmark", "marker", "next"]);
ab("ab-prevmark", "Audiobook: jump to the previous bookmark", "prev", () => jumpMark(-1), ["bookmark", "marker", "previous"]);
ab("ab-marks-export", "Export audiobook bookmarks and notes (Markdown)", "download", () => { const c = audioCurrent(); if (c) exportAbMarks(c.bookId, c.bookTitle); }, ["bookmark", "notes", "export"]);
ab("ab-marks", "Audiobook bookmarks", "bookmark", () => abMarksDialog(), ["bookmarks", "notes"]);
ab("ab-skip", "Skip silence on/off", "forward10", () => setSkip(!store.get("abSkip", false)), ["silence", "trim", "pauses", "smart speed"]);
ab("ab-car", "Car mode: big audiobook buttons", "car", () => openCar(), ["car", "driving", "big buttons", "drive"]);
// Round 6
cmd("stack-series", "Library: stack each series into one tile (on/off)", "library", () => {
  store.set("libStack", !store.get("libStack", false));
  toast(store.get("libStack", false) ? "Series are stacked in your library." : "Every book is shown on its own.");
  if (location.hash.startsWith("#/library")) dispatchEvent(new HashChangeEvent("hashchange")); else go("#/library");
}, ["series", "group", "stack", "collapse"]);
for (const c of CURATED) cmd("shelf:" + c.id, "Genre: " + c.label, c.icon, () => go("#/shelf/" + c.id), ["genre", "shelf"]);

async function continueReading() {
  const [books, prog] = await Promise.all([myBooks(), allProgress()]);
  const b = books.filter((x) => x.downloaded && x.lastOpened).sort((a, c) => c.lastOpened - a.lastOpened)[0];
  if (b) go(readHref(b.id)); else { toast("Nothing to continue yet."); go("#/"); }
  return prog;
}

const notReading = () => !readerOpen();
shortcut("/", "Search books", () => go("#/search"), { when: notReading });
shortcut("g", "Go to library", () => go("#/library"), { when: notReading });
shortcut("r", "Continue reading", continueReading, { when: notReading });
shortcut("i", "Import books", () => importDialog(), { when: notReading });

/* ---------------------------------------------------- remotes & gamepads */
// Core handles A (choose), B (back) and the D-pad. While reading, the
// shoulders turn pages, triggers jump chapters, Y reads aloud, X bookmarks.
gamepadMap[4] = () => readerOpen() ? readerAction("prev") : history.back();
gamepadMap[5] = () => readerOpen() && readerAction("next");
gamepadMap[6] = () => readerOpen() && readerAction("prevChapter");
gamepadMap[7] = () => readerOpen() && readerAction("nextChapter");
gamepadMap[3] = () => readerOpen() ? readerAction("listen") : continueReading();
gamepadMap[2] = () => readerOpen() && readerAction("bookmark");
gamepadMap[8] = () => readerOpen() && readerAction("settings");
gamepadMap[9] = () => readerOpen() ? readerAction("toc") : go("#/library");
// Stick clicks: L3 speed reader, R3 night shift.
gamepadMap[10] = () => textReaderOpen() && textReaderAction("rsvp");
gamepadMap[11] = () => textReaderOpen() && textReaderAction("warm");
shortcut("p", "Audiobook play / pause", () => audioToggle(), { when: () => !!audioCurrent() && !textReaderOpen() });

/* --------------------------------------------------------- OS integrations */
async function openFiles(list) {
  if (!list.length) return;
  const added = await importFiles(list);
  if (added.length === 1) go(readHref(added[0].id));
  else if (added.length) go("#/library");
}
// Files opened with the installed app (manifest file_handlers).
if ("launchQueue" in window) {
  window.launchQueue.setConsumer(async (params) => {
    if (!params.files || !params.files.length) return;
    const list = await Promise.all(params.files.map((fh) => fh.getFile()));
    openFiles(list);
  });
}
// Files shared to the app (share_target, stashed by sw.js).
(async () => {
  if (!("caches" in window)) return;
  try {
    if (!(await caches.has("freebooks-share"))) return;
    const c = await caches.open("freebooks-share");
    const reqs = await c.keys();
    const list = [];
    for (const r of reqs) {
      const res = await c.match(r);
      const name = decodeURIComponent(res.headers.get("x-name") || "shared-book");
      list.push(new File([await res.blob()], name, { type: res.headers.get("content-type") || "" }));
    }
    await caches.delete("freebooks-share");
    openFiles(list);
  } catch (e) { console.warn(e); }
})();
// Drag & drop anywhere (except while reading).
let dragDepth = 0;
const dropHint = h("div.drop-hint", h("div", h("span", { html: icon("upload"), style: "display:contents" }), h("p", "Drop EPUB, PDF, CBZ, FB2, DOCX, TXT, HTML or Markdown files to add them")));
addEventListener("dragenter", (e) => { if (readerOpen() || !e.dataTransfer || ![...e.dataTransfer.types].includes("Files")) return; dragDepth++; document.body.append(dropHint); });
addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; dropHint.remove(); } });
addEventListener("dragover", (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) e.preventDefault(); });
addEventListener("drop", (e) => {
  if (!e.dataTransfer || !e.dataTransfer.files.length) return;
  e.preventDefault(); dragDepth = 0; dropHint.remove();
  openFiles(Array.from(e.dataTransfer.files));
});

/* ---------------------------------------------------------------- settings */
extraSettings.books = () => {
  const p = readerPrefs();
  const usage = h("span.small.muted", "…");
  allBooks().then(async (bs) => {
    const dl = bs.filter((b) => b.downloaded);
    const size = dl.reduce((s, b) => s + (b.size || 0), 0);
    const info = await storageInfo().catch(() => null);
    usage.textContent = `${dl.length} books on this device (${fmt.bytes(size)})` + (info && info.quota ? ` · ${fmt.bytes(info.used)} of ${fmt.bytes(info.quota)} used by Free apps` : "");
  });
  const eink = h("input", { type: "checkbox", checked: !!p.eink, onchange: () => setReaderPref("eink", eink.checked) });
  const awake = h("input", { type: "checkbox", checked: p.awake !== false, onchange: () => setReaderPref("awake", awake.checked) });
  const lic = (name, url, text) => h("li", h("a", { href: url, target: "_blank", rel: "noopener" }, name), " — ", text);
  return h("details.device-settings.books-settings",
    h("summary", h("span", { html: icon("book"), style: "display:contents" }), h("span.grow", "FreeBooks"), usage),
    h("div.stack",
      h("label.row", h("span.grow", "E-ink mode", h("span.small.muted.block", "Black on white, no animations, for e-paper screens")), h("span.switch", eink, h("i"))),
      h("label.row", h("span.grow", "Keep the screen on while reading"), h("span.switch", awake, h("i"))),
      h("div.row.wrap",
        h("button.btn.ghost.sm", { type: "button", onclick: () => profilesDialog() }, "Profiles: " + currentProfile().name + (profiles().length > 1 ? ` (${profiles().length})` : "")),
        h("button.btn.ghost.sm", { type: "button", onclick: () => importFonts() }, "Add a reading font"),
        h("button.btn.ghost.sm", { type: "button", onclick: () => go("#/opds") }, "Catalogs (OPDS)")),
      h("p.small.muted", "Fonts, sizes, themes, margins and page layout are in the reader's Aa menu."),
      h("div.row.wrap",
        h("button.btn.ghost.sm", { type: "button", onclick: async () => {
          if (!(await confirmDialog("Remove downloaded books?", "Book files are deleted from this device. Your library, progress, highlights and notes stay, and catalogue books can be downloaded again. Your own imported files will need to be imported again.", "Remove files", true))) return;
          for (const b of await allBooks()) if (b.downloaded) await removeBook(b.id, { keepRecord: true });
          toast("Downloaded files removed.");
        } }, "Free up space")),
      h("div.small.muted.licences",
        h("strong", "Books and data"),
        h("ul",
          lic("Project Gutenberg", "https://www.gutenberg.org/", "free ebooks, public domain in the USA. Project Gutenberg is a registered trademark; FreeBooks isn't affiliated with it."),
          lic("Gutendex", "https://gutendex.com/", "Project Gutenberg catalogue API (MIT licence)."),
          lic("Standard Ebooks", "https://standardebooks.org/", "carefully produced public-domain ebooks, released under CC0."),
          lic("Internet Archive", "https://archive.org/", "mirror of Project Gutenberg texts and search."),
          lic("Open Library", "https://openlibrary.org/", "book details and covers (data CC0)."),
          lic("Wikipedia", "https://www.wikipedia.org/", "author biographies and look-ups (CC BY-SA 4.0)."),
          lic("Wiktionary", "https://www.wiktionary.org/", "dictionary definitions and translations (CC BY-SA 4.0)."),
          lic("LibriVox", "https://librivox.org/", "public-domain audiobooks read by volunteers, streamed from the Internet Archive."),
          lic("Wikipedia On this day", "https://en.wikipedia.org/wiki/Wikipedia:On_this_day", "authors born today (CC BY-SA 4.0)."),
          lic("Open Library OPDS", "https://openlibrary.org/developers", "open-access catalog (data CC0)."),
          lic("Wikisource", "https://wikisource.org/", "free library of source texts (public domain / CC BY-SA 4.0), via the Wikimedia REST API.")),
        h("p", "Read-aloud uses your device's own voices. EPUB and comic unzipping uses the browser's built-in DecompressionStream and PDFs use the browser's own viewer; no third-party code is included. Only public-domain and openly licensed books are listed. Your own files, ratings, reviews and profiles never leave this device."))));
};
