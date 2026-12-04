// A hostile FreeBooks backup file (core backup format) for the restore tests:
//   node --test FreeBooks/tests/restore.test.mjs   (store accessors + rendering, fake DOM)
//   node FreeBooks/tests/restore-harness.mjs       (real app in a headless browser, every route)
// Every record has wrong types, script payloads, CSS url() colours, huge or
// non-finite numbers and links to LEAK_HOST. Nothing in it may run, break a
// list, or make the app contact LEAK_HOST without a tap.
import { LEAK_HOST, PWN } from "./evilgen.mjs";

export { LEAK_HOST };
const L = (p) => `https://${LEAK_HOST}/${p}`;
const STYLE = (p) => ({ style: `background:url(${L(p)})`, html: `<img src=x onerror="${PWN("attr-" + p)}">`, onclick: PWN("onclick-" + p) });
const IMG = (id) => `<img src=x onerror="${PWN(id)}">`;

// The legitimate book everything points at; `readId` is an imported book the
// harness can open in the reader (its highlights and per-book settings are hostile).
export function hostileBackup({ readId = "local:harness-read" } = {}) {
  const books = [
    ["g1342", {
      id: "g1342", title: STYLE("title"), author: ["array", "author"], lang: "en\"><img>",
      cover: L("cover.jpg"), coverAlt: "javascript:alert(1)",
      source: { kind: "gutenberg", url: "javascript:" + PWN("source-url"), page: "data:text/html,<script>1</script>", gid: 1342, formats: { "application/epub+zip": L("book.epub"), "text/plain; charset=utf-8": "https://www.gutenberg.org/cache/epub/1342/pg1342.txt" } },
      status: "pwned", shelves: "s1", readSec: "1e999", rating: 1e308, subjects: { length: 1e9 }, series: { name: STYLE("series"), n: "x" },
      size: -5, tags: [{}, "ok", STYLE("tag")], added: "yesterday", downloaded: false, description: { html: IMG("desc") }, review: STYLE("review"),
      moods: "x", pace: STYLE("pace"), year: STYLE("year"), publisher: ["p"], profile: { id: "main" },
    }],
    ["se:evil", {
      id: "se:evil", title: "Spoofed edition", author: "A", cover: "https://covers.openlibrary.org.leak.invalid/x.jpg", coverAlt: L("alt.jpg"),
      source: { kind: "se", slug: "../../evil", epub: L("se.epub"), url: "https://standardebooks.org/ebooks/x", formats: "nope" },
      status: "want", shelves: ["s1", { x: 1 }], readSec: 12, downloaded: false, added: Date.now(),
    }],
    ["nullbook", null],
    ["numbook", 42],
    ["noid", { id: { x: 1 }, title: "No id" }],
    ["ok:1", { id: "ok:1", title: "Legit book", author: "Real Author", cover: "https://covers.openlibrary.org/b/id/1-L.jpg", status: "reading", shelves: ["s3"], downloaded: false, added: Date.now(), readSec: 600, source: { kind: "ol", url: "https://openlibrary.org/works/OL1W" } }],
    ["local:bad", { id: "local:bad", title: "x".repeat(200000), format: "exe", downloaded: true, added: Date.now(), status: "finished", finishedAt: "never", rating: "5" }],
  ];
  const hl = (id, o) => [id, { id, bookId: readId, ch: 0, start: 0, end: 5, created: Date.now(), ...o }];
  const highlights = [
    hl("h1", { ch: "1e999", start: -5, end: "x", text: STYLE("hl-text"), color: `yellow url(${L("color")})`, note: [IMG("note-array")], created: "NaN", chTitle: STYLE("chtitle") }),
    ["h2", null],
    hl("h3", { text: IMG("hl-markup"), color: "#x.evil", note: `<script>${PWN("note-script")}</script>` }),
    hl("h4", { bookId: "ok:1", text: "A fine highlight", color: "green", note: "fine" }),
    ["h5", { id: "h5", text: "no book" }],
  ];
  const bookmarks = [
    ["m1", { id: "m1", bookId: readId, ch: {}, off: "1e999", text: { html: IMG("bm") }, chTitle: STYLE("bm"), pct: "x" }],
    ["m2", "junk"],
  ];
  const shelves = [
    ["s1", { id: "s1", name: STYLE("shelf"), created: "x" }],
    ["s2", "string shelf"],
    ["s3", { id: "s3", name: IMG("shelf-name"), created: 1 }],
  ];
  const stats = [
    ["2026-12-01", { sec: "1e999", pages: -1, words: {}, books: { "ok:1": "1e400", [readId]: 1e308, junk: STYLE("stat") } }],
    ["not-a-day", { sec: 5 }],
    ["2026-12-02", null],
    ["2026-12-03", { sec: 1e308, pages: 1e308, words: 1e308, books: [] }],
  ];
  const progress = [
    ["ok:1", { ch: "1e999", pct: 5, off: -1, chapters: {}, chTitle: STYLE("prog") }],
    ["g1342", "str"],
    [readId, { ch: 0, off: 0, pct: 1e308, updated: "x" }],
  ];
  const ls = {
    reader: { theme: "custom", customBg: `url(${L("bg")})`, customFg: `red;background:url(${L("fg")})`, size: "1e999", line: 1e308, brightness: -5, mode: {}, spread: [1], anim: STYLE("anim"),
      css: `p { background: url(${L("css")}) } body{background-image:url('${L("css2")}')} @import url(${L("imp.css")}); p{color:red; background: \\75 rl(${L("esc")})} p{border-image: image-set("${L("set")}" 1x)} letter-spacing:1px`,
      font: `custom:x"; } * { background: url(${L("font")}) }`, warmLevel: "x", tapGrid: "<script>" },
    ["bookPrefs:" + readId]: { customBg: `url(${L("bp")})`, theme: "custom", size: {} },
    goal: { books: "1e999", minutes: {} },
    profiles: [{ id: "main", name: STYLE("profile"), color: `url(${L("pc")})` }, { id: "k", name: "Kid", kid: "yes", color: "red" }, "junk", { id: { x: 1 } }],
    profile: { id: "k" },
    opds: [{ id: "o1", title: STYLE("opds"), url: "javascript:" + PWN("opds") }, { id: "o2", title: "Spoofed library", url: L("opds"), desc: { x: 1 } }, null],
    fonts: [{ name: "x", family: `x"; background:url(${L("font2")})`, key: "font:x" }],
    colorLabels: { yellow: STYLE("label"), green: "Quotes" },
    clubs: [{ id: "c1", name: STYLE("club"), sessions: "x", book: { url: "javascript:" + PWN("club-url"), title: STYLE("club-book") } },
      { id: "c2", name: "Fine club", bookId: readId, book: { title: "Legit book" }, sessions: [{ date: new Date().toISOString().slice(0, 10), from: "x", to: 3, label: STYLE("session"), q: [STYLE("q")] }, null], done: "x", notes: { 0: STYLE("clubnote") },
        packets: [{ by: STYLE("by"), highlights: [{ text: STYLE("pk") }, { text: "packet line", color: `url(${L("pk")})` }], questions: "x" }] }, 7],
    vocab: [{ id: "v1", word: STYLE("vocab") }, { id: "v2", word: "fine", def: STYLE("def"), context: IMG("ctx") }, null],
    challenges: [{ id: "x", label: STYLE("challenge"), n: "1e999", kind: "custom", year: new Date().getFullYear() }, 5],
    audiopos: { "ok:1": { abId: "../x?y", time: "1e999" }, [readId]: { abId: "fine_id", abTitle: STYLE("ab"), time: 1e308, track: "x" } },
    abLast: { bookId: readId, abId: L("ab"), bookTitle: STYLE("ablast") },
    abmarks: { [readId]: [{ time: "x", note: STYLE("abmark") }], junk: "x" },
    dict: { word: { v: [{ pos: STYLE("pos"), defs: [{ text: STYLE("defn") }] }], t: "x" }, thumb: { v: "x" } },
    summaries: { [readId]: { 0: { text: STYLE("summary"), title: ["t"] } } },
    recentSearches: [STYLE("search"), "fine"],
    wpm: "fast", wpmSamples: 1e308, libFilter: { x: 1 }, libSort: 5, libView: [], libStack: "yes", streakOpts: { rest: "x", min: 1e308 },
    pron: [{ from: {}, to: "x" }, { from: "a", to: STYLE("pron") }], srs: "x", reviewDone: { date: 5, ids: "x" }, comic: [], badges: { x: 1 },
    ["plan:" + readId]: { by: "javascript:", day: {}, dayPct: "x" }, ["chTime:" + readId]: { 0: "1e999", x: STYLE("chtime") },
    ["ttsBook:" + readId]: { voice: STYLE("voice"), rate: "1e999" }, citeStyle: STYLE("cite"), transLang: { x: 1 }, abRate: 1e308, cardTheme: [],
  };
  const localStorage = {};
  for (const [k, v] of Object.entries(ls)) localStorage["freebooks." + k] = JSON.stringify(v);
  return {
    app: "FreeCore", format: 1, created: new Date().toISOString(), from: "https://example.invalid",
    localStorage,
    indexedDB: { freebooks: { version: 1, stores: { books, highlights, bookmarks, shelves, stats, progress } } },
  };
}
