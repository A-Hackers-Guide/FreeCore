// FreeBooks: free classic ebooks and your own files, with a reader that's a
// pleasure to use. Entry point: shell, routes, commands, settings, device
// adaptations and OS integrations (file handlers, share target, drag & drop).
import { h, shell, makeRouter, boot, shortcut, extraSettings, toast, fmt, iconBtn, menu, device, gamepadMap, registerCommand, confirmDialog, storageInfo, icon } from "../core/core.js";
import { homePage, searchPage, shelfPage, browsePage, authorPage, bookPage } from "./views.js";
import { libraryPage, statsPage, notesPage, importDialog } from "./libview.js";
import { readerView, closeReader, readerOpen, readerAction } from "./reader.js";
import { importFiles } from "./books.js";
import { allBooks, removeBook, store, readerPrefs, setReaderPref, allProgress } from "./store.js";
import { CURATED } from "./sources.js";
import { emptyState, go, readHref } from "./ui.js";

const MORE = [
  { href: "#/notes", label: "Highlights & notes", icon: "note" },
  { href: "#/stats", label: "Reading stats & goals", icon: "equalizer" },
  { href: "#/browse", label: "Browse by language & subject", icon: "globe" },
];
const { main } = shell({
  app: "books",
  nav: [
    { href: "#/", label: "Discover", icon: "home", tab: true },
    { href: "#/search", label: "Search", icon: "search", tab: true },
    { href: "#/library", label: "Library", icon: "library", tab: true },
    { href: "#/notes", label: "Highlights & notes", short: "Notes", icon: "note", tab: true },
    { href: "#/stats", label: "Stats & goals", short: "Stats", icon: "equalizer", tab: true },
    "-",
    { label: "Genres" },
    ...CURATED.slice(0, 9).map((c) => ({ href: "#/shelf/" + c.id, label: c.label, icon: c.icon })),
    { href: "#/browse", label: "Languages & subjects", icon: "globe" },
  ],
  topActions: [iconBtn("upload", "Import books", () => importDialog()), iconBtn("menu", "More", (e) => menu(e, MORE.map((m) => ({ label: m.label, icon: m.icon, onclick: () => go(m.href) }))), "top-more")],
});
boot("books");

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
  .add("/read/:id", (p, q) => readerView(p.id, q));
router.onChange((path) => {
  const r = path.split("/")[1] || "home";
  document.documentElement.dataset.route = r;
  if (r !== "read") { closeReader(); document.title = "FreeBooks"; }
});
router.render();

/* ------------------------------------------------------- e-ink everywhere */
const applyEink = () => document.documentElement.toggleAttribute("data-eink", !!readerPrefs().eink);
applyEink();
import("./store.js").then((m) => m.on("readerPrefs", applyEink));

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
cmd("import", "Import EPUB / TXT / HTML / Markdown files", "upload", () => importDialog(), ["open", "file", "add"]);
cmd("continue", "Continue reading", "book", continueReading, ["resume", "last book"]);
cmd("eink", "E-ink mode on/off", "contrast", () => { setReaderPref("eink", !readerPrefs().eink); toast(readerPrefs().eink ? "E-ink mode on." : "E-ink mode off."); }, ["kindle", "paper", "black and white"]);
for (const c of CURATED) cmd("shelf:" + c.id, "Genre: " + c.label, c.icon, () => go("#/shelf/" + c.id), ["genre", "shelf"]);

async function continueReading() {
  const [books, prog] = await Promise.all([allBooks(), allProgress()]);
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
const dropHint = h("div.drop-hint", h("div", h("span", { html: icon("upload"), style: "display:contents" }), h("p", "Drop EPUB, TXT, HTML or Markdown files to add them")));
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
          lic("Wiktionary", "https://www.wiktionary.org/", "dictionary definitions (CC BY-SA 4.0).")),
        h("p", "Read-aloud uses your device's own voices. EPUB unzipping uses the browser's built-in DecompressionStream; no third-party code is included. Only public-domain and openly licensed books are listed. Your own files never leave this device."))));
};
