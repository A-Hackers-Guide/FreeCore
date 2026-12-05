// node --test tools/test-books-api.test.mjs
// core/books-api.js: the read-only window other apps (FreeMusic's Study Mix) get
// onto the FreeBooks library. It lists books, gives chapter titles and plain text,
// and never creates, changes or deletes anything.
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeDom, fakeIndexedDB } from "./fake-dom.mjs";

installFakeDom("http://localhost:8420/FreeCore/FreeMusic/");
globalThis.indexedDB = fakeIndexedDB();
const api = await import("../core/books-api.js");

// Writes FreeBooks-shaped data the way FreeBooks' openDB does (version 1, out-of-line keys).
function seed(name, stores, rows) {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => { for (const s of stores) r.result.createObjectStore(s); };
    r.onsuccess = () => {
      const db = r.result;
      const t = db.transaction(stores, "readwrite");
      for (const [store, key, value] of rows) t.objectStore(store).put(value, key);
      t.oncomplete = () => { db.close(); resolve(); };
      t.onerror = () => reject(t.error);
    };
    r.onerror = () => reject(r.error);
  });
}
const names = async () => (await indexedDB.databases()).map((d) => d.name).sort();

test("no FreeBooks data yet: empty answers, and no database is created", async () => {
  assert.deepEqual(await api.listBooks(), []);
  assert.deepEqual(await api.getChapters("nope"), []);
  assert.equal(await api.getChapterText("nope", 0), "");
  assert.equal(await api.getBook("nope"), null);
  assert.deepEqual(await names(), []);
});

test("lists readable books, scanned ones on request, with routes back into FreeBooks", async () => {
  await seed("freebooks", ["books", "progress", "highlights", "bookmarks", "shelves", "stats"], [
    ["books", "scan-1", { id: "scan-1", title: "Biology Year 10", author: "", format: "html", downloaded: true, scanned: true, scanId: "s1", pages: 12, chapters: 2, subjects: ["Biology", "Scanned"], updated: 20, profile: "main" }],
    ["books", "gut-84", { id: "gut-84", title: "Frankenstein", author: "Mary Shelley", format: "epub", downloaded: true, updated: 10 }],
    ["books", "gut-1", { id: "gut-1", title: "Not downloaded", format: null, downloaded: false, updated: 30 }],
    ["books", "local:pdf", { id: "local:pdf", title: "A PDF", format: "pdf", downloaded: true, updated: 40 }],
    ["books", "kid", { id: "kid", title: "Kid's book", format: "txt", downloaded: true, profile: "kid1", updated: 5 }],
    ["books", "bad", { title: "no id" }],
  ]);
  await seed("freebooks-files", ["files"], [
    ["files", "text:scan-1", { v: 1, title: "Biology Year 10", chapters: [{ title: "Chapter 3 The Cell", text: "Chapter 3 The Cell\n\nAll living things are made of cells." }, { title: "Chapter 4 Tissues", text: "Chapter 4 Tissues\n\nCells form tissues." }] }],
  ]);
  const all = await api.listBooks();
  assert.deepEqual(all.map((b) => b.id), ["scan-1", "gut-84", "kid"], "readable only (downloaded, text formats), newest first");
  const b = all[0];
  assert.equal(b.scanned, true);
  assert.equal(b.route, "#/read/scan-1");
  assert.ok(api.bookUrl("scan-1").endsWith("/FreeCore/FreeBooks/#/read/scan-1"), api.bookUrl("scan-1"));
  assert.deepEqual((await api.listBooks({ scannedOnly: true })).map((x) => x.id), ["scan-1"]);
  assert.deepEqual((await api.listBooks({ profile: "main" })).map((x) => x.id), ["scan-1", "gut-84"]);
  assert.equal((await api.listBooks({ readable: false })).length, 5);
});

test("chapters and chapter text of a scanned book", async () => {
  assert.deepEqual(await api.getChapters("scan-1"), [{ index: 0, title: "Chapter 3 The Cell", chars: 56 }, { index: 1, title: "Chapter 4 Tissues", chars: 38 }]);
  assert.match(await api.getChapterText("scan-1", 1), /Cells form tissues\./);
  assert.equal(await api.getChapterText("scan-1", 9), "");
  assert.deepEqual(await api.getChapters("gut-1"), [], "not downloaded");
});

test("read-only: nothing in FreeBooks' databases changes", async () => {
  const snap = async () => {
    const out = {};
    for (const [db, store] of [["freebooks", "books"], ["freebooks-files", "files"]]) {
      out[db] = await new Promise((res) => { const r = indexedDB.open(db); r.onsuccess = () => { const q = r.result.transaction(store).objectStore(store).getAll(); q.onsuccess = () => { r.result.close(); res(JSON.stringify(q.result)); }; }; });
    }
    return out;
  };
  const before = await snap();
  await api.listBooks(); await api.getChapters("scan-1"); await api.getChapterText("scan-1", 0); await api.getBook("scan-1");
  assert.deepEqual(await snap(), before);
  assert.deepEqual(await names(), ["freebooks", "freebooks-files"]);
  const src = (await import("node:fs")).readFileSync(new URL("../core/books-api.js", import.meta.url), "utf8");
  assert.ok(!/readwrite|\.put\(|\.delete\(|\.clear\(|fetch\(/.test(src), "no write calls or network in books-api.js");
});
