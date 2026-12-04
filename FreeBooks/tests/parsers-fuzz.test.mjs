// node --test FreeBooks/tests/parsers-fuzz.test.mjs
// Security round 2: every import parser that runs without a DOM gets random and
// hand-made hostile input. None may hang (each call has a time budget), and none
// may throw anything but a plain Error with a readable message. The DOM parsers
// (Atom catalog feeds, FB2, HTML) are fuzzed in the browser by
// tests/security-browser.mjs (run by tests/browser-harness.mjs and tests/restore-harness.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeDom } from "../../tools/fake-dom.mjs";

installFakeDom("http://localhost:8420/FreeCore/FreeBooks/");
const F = await import("../formats.js");
const L = await import("../logic.js");
const D = await import("../docx.js");
const Z = await import("../zip.js");
const M = await import("../formats-more.js");
const SAFE = await import("../safe.js");
const O = await import("../opds.js");
const { makeRawZip } = await import("./evilgen.mjs");

// Deterministic random numbers (so a failure can be reproduced).
function rng(seed) { let s = seed >>> 0; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }
const ALPHABET = ["a", "b", " ", "  ", "\n", "\n\n", "\r\n", "\t", "*", "**", "_", "__", "`", "```", "#", "# ", "[", "]", "(", ")", "](", "[^", "!", "|", "-", "---", ">", "<", "&", "&#", "&#x", ";", "=", "========", "\"", "'", "\\", "/", ":", "http://", "1", "12", "IV.", "CHAPTER", "Chapter 1", "~~", "- ", "1. ", "{", "}", "\u0000", "﻿", "é", "‮", "<w:p>", "</w:p>", "<w:t>", "<w:r>", "<w:pStyle w:val=\"Heading1\"/>", "<w:tbl>", "<w:tr>", "<w:tc>", "<w:hyperlink r:id=\"x\">", "- Your Highlight on Location 5-6 | Added on Monday, 1 January 2024", "FBC1.", "url(", "@import"];
function junk(r, n) { let s = ""; while (s.length < n) s += ALPHABET[Math.floor(r() * ALPHABET.length)]; return s; }
// Long runs that make backtracking regular expressions blow up.
const ADVERSARIAL = (n) => [
  " ".repeat(n) + "x", "a" + " ".repeat(n) + "\n" + "b", "# " + " ".repeat(n) + "x", "#".repeat(n), "*".repeat(n), "_".repeat(n), "a_".repeat(n / 2), "*a".repeat(n / 2),
  "[".repeat(n), "[a](".repeat(n / 4), "[a](http:" + "a".repeat(n), "![".repeat(n / 2), "`".repeat(n), "~~".repeat(n / 2), "|".repeat(n), "| a ".repeat(n / 4) + "|\n|-|\n",
  "> ".repeat(n / 2), ">\n".repeat(n / 2), "- ".repeat(n / 2), "  - a\n".repeat(n / 6), "1. ".repeat(n / 3), "\n".repeat(n), "\n \n".repeat(n / 3), "=".repeat(n),
  "[^a]: b\n".repeat(n / 8) + "[^a]".repeat(n / 8), "&#".repeat(n / 2), "&#x".repeat(n / 3) + ";", "<w:p>".repeat(n / 5), "<w:r>".repeat(n / 5) + "<w:t>x",
  ("A\n- " + "x|".repeat(10) + "\n").repeat(n / 30) + "=========\n", "x (" + "(".repeat(n) + ")", "Title (a, b)\n- Your Note on page 1 | Added on x\n\nn\n==========\n".repeat(n / 60),
  "‮".repeat(n), "<w:style>".repeat(n / 9), "<w:body>".repeat(n / 8), "<w:tbl>".repeat(n / 7) + "</w:p>", "<mc:Fallback>".repeat(n / 13), "<w:del>".repeat(n / 7),
  "<w:sectPr>".repeat(n / 10), "<w:p>" + "<w:r>".repeat(n / 5) + "</w:p>", "<w:p><w:r>" + "<w:t>".repeat(n / 5) + "</w:r></w:p>", "<w:p><w:r>" + "<a:blip".repeat(n / 7) + "</w:r></w:p>",
  "<w:p><w:r>" + "<w:rPr>".repeat(n / 7) + "</w:r></w:p>", "<w:p>" + "<w:pPr>".repeat(n / 7) + "</w:p>", "<w:p>" + "<w:hyperlink".repeat(n / 12) + "</w:p>", "<w:tbl>" + "<w:tr>".repeat(n / 6) + "</w:tbl>",
  "<w:tbl><w:tr>" + "<w:tc>".repeat(n / 6) + "</w:tr></w:tbl>", "<w:abstractNum w:abstractNumId=\"1\">".repeat(n / 36), "<w:num w:numId=\"1\">".repeat(n / 21), "<Relationship".repeat(n / 13),
  "<dc:title>".repeat(n / 10), "<w:p><w:pPr><w:pStyle".repeat(n / 22) + "</w:p>", "CHAPTER I\n\n".repeat(n / 11), ("WORD ".repeat(20) + "\n\n").repeat(n / 100), "\t".repeat(n) + "x", "@import ".repeat(n / 8), "p{".repeat(n / 2), "url(".repeat(n / 4),
];

// Runs fn(input); it must finish within `ms` and either return or throw an Error with a message.
async function survive(name, fn, input, ms = 1500) {
  const t0 = performance.now();
  try { await fn(input); }
  catch (e) {
    assert.ok(e instanceof Error, `${name}: threw a non-Error ${String(e).slice(0, 80)}`);
    assert.ok(e.message && !/is not a function|Cannot read prop|undefined|null/i.test(e.message), `${name}: crashed instead of explaining (${e.message})`);
  }
  const dt = performance.now() - t0;
  assert.ok(dt < ms, `${name}: took ${Math.round(dt)} ms on ${JSON.stringify(String(input).slice(0, 60))}… (${String(input).length} chars)`);
}

const TEXT_PARSERS = {
  textToBook: (s) => F.textToBook(s, "t"),
  markdownToHtml: (s) => F.markdownToHtml(s),
  parseClippings: (s) => L.parseClippings(s),
  looksLikeClippings: (s) => L.looksLikeClippings(s),
  decodeClub: (s) => { try { L.decodeClub(s); } catch (e) { if (!/club code/i.test(e.message)) throw e; } },
  decodeClubB64: (s) => { try { L.decodeClub("FBC1." + Buffer.from(s).toString("base64url")); } catch (e) { if (!/club code|newer/i.test(e.message)) throw e; } },
  parseClubPacket: (s) => { try { L.parseClubPacket(s); } catch (e) { if (!/packet|club/i.test(e.message)) throw e; } },
  xmlText: (s) => D.xmlText(s),
  docxToChapters: (s) => D.docxToChapters(s, { styles: s, rels: s, core: s, numbering: s }),
  parseStyles: (s) => D.parseStyles(s), parseRels: (s) => D.parseRels(s), parseCore: (s) => D.parseCore(s), orderedLists: (s) => D.orderedLists(s),
  scopeCss: (s) => L.scopeCss(s),
  cleanStyle: (s) => L.cleanStyle(s),
  packageInfo: (s) => L.packageInfo(s),
  opdsJson: (s) => { let j; try { j = JSON.parse(s); } catch { return; } O.parseJson(j, "https://example.invalid/opds"); },
};

test("fuzz: text parsers survive random input", async () => {
  const r = rng(20261204);
  for (let i = 0; i < 300; i++) {
    const s = junk(r, 1 + Math.floor(r() * 3000));
    for (const [name, fn] of Object.entries(TEXT_PARSERS)) await survive(name, fn, s, 1000);
  }
});

test("fuzz: text parsers stay fast on long adversarial runs (no catastrophic backtracking)", async () => {
  // 200,000 characters: a parser that is quadratic on any of these takes seconds to minutes.
  for (const s of ADVERSARIAL(200000)) for (const [name, fn] of Object.entries(TEXT_PARSERS)) await survive(name, fn, s, 2000);
});

test("fuzz: catalog JSON with wrong types gives entries of plain strings, capped", () => {
  const evil = { metadata: { title: { style: "x" } }, links: "x", facets: [{ links: [{ href: { x: 1 }, title: ["a"] }], metadata: 5 }], navigation: Array.from({ length: 50000 }, () => ({ title: { html: "<img>" }, href: "javascript:alert(1)" })),
    groups: [{ publications: [{ metadata: { title: ["t"], author: [{ name: { x: 1 } }, 7], description: { x: 1 } }, links: [{ rel: ["http://opds-spec.org/acquisition"], href: "a.epub", type: {} }], images: [{ href: "javascript:alert(1)" }] }] }, null], publications: "x" };
  const out = O.parseJson(evil, "https://example.invalid/opds/");
  assert.equal(typeof out.title, "string");
  assert.ok(out.entries.length <= 2000 + 2000);
  for (const e of out.entries) {
    for (const k of ["title", "summary", "author", "cover", "href"]) assert.ok(e[k] == null || typeof e[k] === "string", k + ": " + JSON.stringify(e[k]));
    assert.ok(!e.cover || /^https?:/.test(e.cover), "cover " + e.cover);
  }
  for (const f of out.facets) assert.equal(typeof f.title, "string");
  const pub = out.entries.find((e) => e.kind === "pub");
  assert.equal(pub.acq[0].href, "https://example.invalid/opds/a.epub");
  assert.throws(() => O.parseJson([], "https://example.invalid/"), /OPDS/);
  assert.throws(() => O.parseJson(null, "https://example.invalid/"), /OPDS/);
});

test("fuzz: restored-record checks never throw and always return the right shape", () => {
  const r = rng(7);
  const vals = [null, undefined, 0, -1, 1e308, NaN, Infinity, "", "x", "1e999", true, [], {}, [1, "a"], { a: { b: { c: {} } } }, { __proto__: { x: 1 } }, "javascript:alert(1)", "url(https://x.invalid)"];
  const pick = () => vals[Math.floor(r() * vals.length)];
  const randObj = (keys) => Object.fromEntries(keys.map((k) => [k, r() < 0.3 ? randObj(["a", "b"]) : pick()]));
  const BOOK = ["id", "title", "author", "cover", "coverAlt", "source", "status", "shelves", "readSec", "rating", "series", "tags", "subjects", "year", "added", "size", "format", "lang", "profile"];
  for (let i = 0; i < 3000; i++) {
    const b = SAFE.normBook(r() < 0.9 ? { ...randObj(BOOK), id: r() < 0.8 ? "b" + i : pick() } : pick());
    if (b) { assert.equal(typeof b.title, "string"); assert.ok(Array.isArray(b.shelves)); assert.ok(b.cover === null || typeof b.cover === "string"); }
    SAFE.normHighlight(randObj(["id", "bookId", "ch", "start", "end", "text", "color", "note"]));
    SAFE.normBookmark(randObj(["id", "bookId", "ch", "off", "text"]));
    SAFE.normShelf(randObj(["id", "name", "created"]));
    SAFE.normStats(randObj(["2026-01-01", "x", "__proto__"]));
    SAFE.normProgress(randObj(["ch", "off", "pct"]));
    for (const k of ["reader", "goal", "profiles", "opds", "fonts", "colorLabels", "clubs", "vocab", "challenges", "abmarks", "audiopos", "abLast", "dict", "summaries", "pron", "recentSearches", "streakOpts", "plan:x", "chTime:x", "ttsBook:x", "wpm", "libFilter"])
      SAFE.normSetting(k, r() < 0.5 ? pick() : randObj(["a", "id", "url", "name", "color", "sessions", "v", "0"]), [[], {}, "x", 1, null, false][i % 6]);
  }
});

test("fuzz: zip reader on random and truncated bytes", async () => {
  const r = rng(99);
  const good = makeRawZip([{ name: "a.txt", data: new Uint8Array([75, 4, 0]), usize: 1 }]);
  for (let i = 0; i < 300; i++) {
    const n = Math.floor(r() * 600);
    const u8 = i % 3 === 0 ? good.slice(0, Math.floor(r() * good.length)) : Uint8Array.from({ length: n }, () => Math.floor(r() * 256));
    if (i % 3 === 1 && u8.length > 30) { u8.set([0x50, 0x4b, 0x05, 0x06], u8.length - 22); }
    await survive("openZip", async (b) => { const z = await Z.openZip(b); for (const name of z.names().slice(0, 5)) await z.text(name).catch((e) => { if (!(e instanceof Error)) throw e; }); }, new Blob([u8]), 1500);
  }
});

test("fuzz: PDF info reader on random bytes and hostile dictionaries", async () => {
  const r = rng(5);
  for (let i = 0; i < 100; i++) await survive("pdfInfo", (b) => M.pdfInfo(b), new Blob([junk(r, 2000)]), 1500);
  for (const s of ["%PDF-1.4\n" + "/Count ".repeat(50000), "%PDF-1.4\n/Title (" + "\\(".repeat(50000), "%PDF-1.4\n/Title <" + "f".repeat(200000), "%PDF-1.4\n" + "(".repeat(100000)])
    await survive("pdfInfo hostile", (b) => M.pdfInfo(b), new Blob([s]), 2500);
});

test("text book files over the size cap are refused before they're read", async () => {
  assert.ok(F.TEXT_MAX >= 32e6 && F.TEXT_MAX <= 256e6, "TEXT_MAX " + F.TEXT_MAX);
  const big = { size: F.TEXT_MAX + 1, slice() { throw new Error("read"); }, arrayBuffer() { throw new Error("read"); }, text() { throw new Error("read"); } };
  for (const fmt of ["txt", "md", "html", "fb2"]) await assert.rejects(() => F.openBookFile(big, fmt, "x"), /too big/i, fmt);
});
