// node --test FreeBooks/tests/round5.test.mjs  (round 5: reader quality, EPUB edge cases, library performance helpers)
import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../logic.js";
import { citation, citeFields } from "../cite.js";
import { openZip } from "../zip.js";
import { makeEpub, makeZip, bigBookChapters, edgeCaseEpub } from "./epubgen.mjs";

test("publisher inline styles that break pages are dropped", () => {
  assert.equal(L.cleanStyle("white-space: nowrap; text-align: center"), "text-align:center");
  assert.equal(L.cleanStyle("white-space: pre"), "white-space:pre-wrap");
  assert.equal(L.cleanStyle("text-indent: -9999px; font-style: italic"), "font-style:italic");
  assert.equal(L.cleanStyle("text-indent: -1.5em"), "text-indent:-1.5em"); // hanging indents stay
  assert.equal(L.cleanStyle("margin-left: 40em; padding-left: 2em"), "padding-left:2em");
  assert.equal(L.cleanStyle("margin-left: -3em"), "");
  assert.equal(L.cleanStyle("margin-left: 10%"), "margin-left:10%");
  assert.equal(L.cleanStyle("position: absolute; left: 0; color: red; background: url(x.png)"), "");
  assert.equal(L.cleanStyle("font-weight: bold !important"), "font-weight:bold");
  assert.equal(L.cleanStyle("text-indent: calc(1em + 2px)"), ""); // not a plain length
  assert.equal(L.lengthEm("32px"), 2);
  assert.equal(L.lengthEm("24pt"), 2);
  assert.equal(L.lengthEm("auto"), 0);
});

test("right-to-left languages and EPUB package info", () => {
  for (const l of ["ar", "he", "fa-IR", "ur", "yi", "iw"]) assert.ok(L.isRtlLang(l), l);
  for (const l of ["en", "arn", "hu", "", "fr-CA"]) assert.ok(!L.isRtlLang(l), l);
  assert.deepEqual(L.packageInfo(`<spine page-progression-direction="rtl"><itemref idref="a"/></spine>`), { fixed: false, rtl: true });
  assert.deepEqual(L.packageInfo(`<metadata><meta property="rendition:layout">pre-paginated</meta></metadata><spine>`), { fixed: true, rtl: null });
  assert.equal(L.packageInfo(`<meta name="fixed-layout" content="true"/>`).fixed, true);
  assert.equal(L.packageInfo(`<spine page-progression-direction="ltr">`).rtl, false);
  assert.equal(L.flipForRtl("next", true), "prev");
  assert.equal(L.flipForRtl("menu", true), "menu");
  assert.equal(L.flipForRtl("prev", false), "prev");
});

test("highlights re-anchor when the chapter text moved", () => {
  const ch = "It was the best of times, it was the worst of times, it was the age of wisdom.";
  const s = ch.indexOf("worst of times");
  const hl = { start: s, end: s + 14, text: "worst of times" };
  assert.deepEqual(L.reanchor(ch, hl), { start: s, end: s + 14, moved: false });
  // Whitespace differences (selection strings vs text content) are fine.
  assert.equal(L.reanchor("worst\n of  times", { start: 0, end: 16, text: "worst of times" }).moved, false);
  // Hidden page numbers inside the book text don't count as a change.
  assert.equal(L.reanchor("worst of [12] times", { start: 0, end: 19, text: "worst of times" }).moved, false);
  // 40 characters were added before it: found again.
  const ch2 = "A new preface added by another edition. " + ch;
  const r = L.reanchor(ch2, hl);
  assert.equal(r.moved, true);
  assert.equal(ch2.slice(r.start, r.end), "worst of times");
  // The nearest copy wins when the quote appears twice.
  const twice = "it was " + "x".repeat(200) + " it was";
  const r2 = L.reanchor(twice, { start: 205, end: 211, text: "it was" });
  assert.equal(r2.start, 208);
  // Gone: null, so the old offsets are kept.
  assert.equal(L.reanchor("Nothing like it here.", hl), null);
  assert.deepEqual(L.reanchor(ch, { start: 3, end: 5, text: "" }), { start: 3, end: 5, moved: false });
});

test("virtual grid window", () => {
  const w = L.gridWindow({ scrollTop: 0, viewH: 900, top: 300, rowH: 300, cols: 2, count: 3000, overscan: 2 });
  assert.equal(w.start, 0);
  assert.equal(w.rows, 1500);
  assert.equal(w.end, 2 * (Math.ceil(600 / 300) + 2));
  const mid = L.gridWindow({ scrollTop: 300 + 300 * 100, viewH: 900, top: 300, rowH: 300, cols: 3, count: 3000, overscan: 2 });
  assert.equal(mid.firstRow, 98);
  assert.equal(mid.start, 294);
  assert.equal(mid.end, (100 + 3 + 2) * 3);
  const end = L.gridWindow({ scrollTop: 1e9, viewH: 900, top: 0, rowH: 300, cols: 3, count: 10 });
  assert.ok(end.start <= end.end && end.end === 10);
  assert.deepEqual(L.gridWindow({ count: 0 }), { start: 0, end: 0, firstRow: 0, rows: 0 });
});

test("library search index and counts", () => {
  const books = [
    { id: "1", title: "Les Misérables", author: "Victor Hugo", tags: ["french"], status: "reading", downloaded: true, shelves: ["s"] },
    { id: "2", title: "Pride and Prejudice", author: "Jane Austen", series: { name: "Austen" }, status: "finished", source: { kind: "local" } },
    { id: "3", title: "Emma", author: "Jane Austen", status: "want", tags: ["french", "x"] },
  ];
  assert.deepEqual(L.filterBooks(books, "miserables").map((b) => b.id), ["1"]);
  assert.deepEqual(L.filterBooks(books, "austen emma").map((b) => b.id), ["3"]);
  assert.deepEqual(L.filterBooks(books, "FRENCH").map((b) => b.id), ["1", "3"]);
  assert.equal(L.filterBooks(books, "  ").length, 3);
  const c = L.libraryCounts(books);
  assert.equal(c.reading, 1); assert.equal(c.finished, 1); assert.equal(c.want, 1);
  assert.equal(c.downloaded, 1); assert.equal(c.mine, 1);
  assert.equal(c.tags.get("french"), 2); assert.equal(c.shelves.get("s"), 1);
});

test("storage-full and network errors read clearly", () => {
  assert.ok(L.isQuotaError({ name: "QuotaExceededError" }));
  assert.ok(L.isQuotaError({ code: 22 }));
  assert.ok(L.isQuotaError(new Error("The quota has been exceeded.")));
  assert.ok(!L.isQuotaError(new Error("Not found")));
  assert.ok(!L.isQuotaError(null));
  assert.match(L.netMessage(new Error("Failed to fetch"), false), /offline/);
  assert.match(L.netMessage(new TypeError("Failed to fetch")), /Couldn't reach/);
  assert.equal(L.netMessage(new Error("No such book")), "No such book");
});

test("one-off reader links are cleaned after use", () => {
  assert.equal(L.stripReadQuery("#/read/g1342?ch=3&off=120"), "#/read/g1342");
  assert.equal(L.stripReadQuery("#/read/local%3Aab?q=whale&x=1"), "#/read/local%3Aab?x=1");
  assert.equal(L.stripReadQuery("#/read/g1"), "#/read/g1");
  assert.equal(L.stripReadQuery("#/read/g1?listen=1"), "#/read/g1");
  assert.equal(L.pageAnnouncement({ page: 2, pages: 9 }), "Page 3 of 9.");
  assert.equal(L.pageAnnouncement({ page: 0, pages: 4, chTitle: "Chapter 2", chapterChanged: true }), "Chapter 2. Page 1 of 4.");
  assert.equal(L.pageAnnouncement({ mode: "scroll", pct: 0.425 }), "42% through the book.");
});

test("APA title can be set by hand (sentence case can't know proper nouns)", () => {
  const b = { title: "A Christmas Carol", author: "Charles Dickens", year: "1843" };
  assert.match(citation(b, "apa").text, /A Christmas Carol\./); // the guess keeps capitals it can't judge
  assert.match(citation({ ...b, apaTitle: "A Christmas carol" }, "apa").text, /\(1843\)\. A Christmas carol\./);
  assert.match(citation({ ...b, apaTitle: "  " }, "apa").text, /A Christmas Carol\./);
  assert.equal(citation({ ...b, apaTitle: "A Christmas carol" }, "mla").text.includes("A Christmas Carol"), true); // only APA uses it
  assert.equal(citeFields({ title: "X", apaTitle: "x y" }).apaTitle, "x y");
});

test("generated EPUBs are valid zips the reader's unzipper can open", async () => {
  const bytes = edgeCaseEpub();
  const zip = await openZip(new Blob([bytes]));
  assert.ok(zip.has("META-INF/container.xml"));
  assert.ok(zip.has("OEBPS/content.opf"));
  assert.ok(zip.has("OEBPS/images/pic.png"));
  assert.match(await zip.text("OEBPS/nav.xhtml"), /epub:type="toc"/);
  assert.match(await zip.text("OEBPS/text/ch2.xhtml"), /epub:type="noteref"/);
  const rtl = await openZip(new Blob([makeEpub({ title: "R", lang: "ar", rtl: true, toc: "none", chapters: [{ title: "a", html: "<p>مرحبا</p>" }] })]));
  const opf = await rtl.text("OEBPS/content.opf");
  assert.equal(L.packageInfo(opf).rtl, true);
  assert.ok(!rtl.has("OEBPS/nav.xhtml"));
  const fx = await openZip(new Blob([makeEpub({ fixed: true, toc: "ncx", chapters: [{ title: "p1", html: "<img src='x.png'/>" }] })]));
  assert.equal(L.packageInfo(await fx.text("OEBPS/content.opf")).fixed, true);
  assert.match(await fx.text("OEBPS/toc.ncx"), /navPoint/);
  const z = await openZip(new Blob([makeZip([["a.txt", "hello"], ["dir/ü.txt", "x"]])]));
  assert.equal(await z.text("a.txt"), "hello");
  assert.ok(z.has("dir/ü.txt"));
});

test("War-and-Peace-sized generator is deterministic", () => {
  const a = bigBookChapters({ words: 5000, chapters: 5 });
  const b = bigBookChapters({ words: 5000, chapters: 5 });
  assert.equal(a.length, 5);
  assert.equal(a[2].html, b[2].html);
  const words = a.reduce((s, c) => s + c.html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length, 0);
  assert.ok(words >= 5000 && words < 5200, String(words));
});
