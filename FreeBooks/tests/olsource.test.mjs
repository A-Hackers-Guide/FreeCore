// Open Library search mapping for FreeBooks. Fixture JSON only, no network.
// Run: node --test FreeBooks/tests/olsource.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { olSearchUrl, parseOlSearch, freeScansUrl, freeScanSet, olItems, dedupeBooks, bookKey } from "../olsource.js";

const doc = (o = {}) => ({ key: "/works/OL85892W", title: "Dracula", author_name: ["Bram Stoker"], first_publish_year: 1897, cover_i: 12216503, ebook_access: "public",
  language: ["eng", "fre", "xxx"], subject: ["Vampires", "Horror"], ia: ["dracula00stok_8", "dracu00stok", "bad id!"], ...o });

test("search URL asks for freely readable books and maps the language", () => {
  const u = new URL(olSearchUrl({ q: "dracula", lang: "fr", page: 2, limit: 10 }));
  assert.equal(u.origin + u.pathname, "https://openlibrary.org/search.json");
  const q = u.searchParams.get("q");
  assert.match(q, /^dracula /);
  assert.match(q, /ebook_access:public/);
  assert.match(q, /language:fre/);
  assert.equal(u.searchParams.get("page"), "2");
  assert.equal(u.searchParams.get("limit"), "10");
  assert.ok(u.searchParams.get("fields").includes("ia"));
  assert.doesNotMatch(new URL(olSearchUrl({ q: "x", lang: "zz" })).searchParams.get("q"), /language:/);
});
test("parse: only public works with usable Archive ids; fields are mapped", () => {
  const rows = parseOlSearch({ docs: [doc(), doc({ key: "/works/OL1W", ebook_access: "borrowable" }), doc({ key: "/works/OL2W", ia: [] }), doc({ key: "bad" }), doc({ key: "/works/OL3W", title: "" }), null,
    doc({ key: "/works/OL4W", ia: undefined })] });
  assert.equal(rows.length, 1);
  const r = rows[0];
  assert.equal(r.olKey, "/works/OL85892W");
  assert.deepEqual(r.ia, ["dracula00stok_8", "dracu00stok"]);
  assert.deepEqual(r.langs, ["en", "fr"]);
  assert.equal(r.cover, "https://covers.openlibrary.org/b/id/12216503-M.jpg");
  assert.equal(r.year, 1897);
  assert.deepEqual(parseOlSearch(null), []);
  assert.deepEqual(parseOlSearch({ docs: "x" }), []);
});
test("parse: adult subjects are hidden and titles masked in Clean mode", () => {
  const rows = parseOlSearch({ docs: [doc({ key: "/works/OL5W", subject: ["Erotica"] }), doc({ key: "/works/OL6W", title: "What the fuck", subject: [] })] });
  assert.deepEqual(rows.map((r) => r.olKey), ["/works/OL6W"]);
  assert.equal(rows[0].title, "What the f***");
});
test("the Archive is asked which scans are unrestricted, and its answer picks the copy", () => {
  const rows = parseOlSearch({ docs: [doc()] });
  const u = new URL(freeScansUrl(rows));
  assert.equal(u.origin, "https://archive.org");
  assert.match(u.searchParams.get("q"), /"dracula00stok_8" OR "dracu00stok"/);
  assert.match(u.searchParams.get("q"), /-access-restricted-item:true/);
  const free = freeScanSet({ response: { docs: [{ identifier: "dracu00stok" }] } });
  assert.equal(olItems(rows, free)[0].ia, "dracu00stok");
  assert.equal(olItems(rows, new Set())[0], undefined);
  assert.equal(olItems(rows, null)[0].ia, "dracula00stok_8"); // Archive unreachable: trust Open Library
  assert.equal(freeScanSet(null).size, 0);
});
test("items open as Archive books and say where they came from", () => {
  const it = olItems(parseOlSearch({ docs: [doc()] }), null)[0];
  assert.equal(it.key, "ia:dracula00stok_8");
  assert.equal(it.source, "ia");
  assert.equal(it.via, "Open Library");
  assert.equal(it.url, "https://openlibrary.org/works/OL85892W");
  assert.equal(it.readUrl, "https://archive.org/details/dracula00stok_8");
  assert.deepEqual(it.authors, [{ name: "Bram Stoker" }]);
  assert.equal(olItems(parseOlSearch({ docs: [doc({ cover_i: 0 })] }), null)[0].cover, "https://archive.org/services/img/dracula00stok_8");
});
test("de-duplicating against Gutenberg and Standard Ebooks", () => {
  const ol = olItems(parseOlSearch({ docs: [doc(), doc({ key: "/works/OL9W", title: "The Dracula", ia: ["x1x"] }), doc({ key: "/works/OL7W", title: "Carmilla", author_name: ["Sheridan Le Fanu"], ia: ["carm1"] })] }), null);
  const pg = [{ title: "Dracula", authors: [{ name: "Bram Stoker" }] }];
  const se = [{ title: "Carmilla!", authors: [{ name: "J. Sheridan Le Fanu" }] }];
  assert.deepEqual(dedupeBooks(ol, pg, se), []);
  assert.deepEqual(dedupeBooks(ol, pg).map((x) => x.title), ["Carmilla"]);
  assert.equal(bookKey({ title: "The Dracula", authors: [{ name: "Bram Stoker" }] }), bookKey({ title: "Dracula", authors: [{ name: "B. Stoker" }] }));
});
