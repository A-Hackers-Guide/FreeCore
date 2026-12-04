// FreeBooks: highlights -> "Save to FreeNotes" (a confirmed import), and an
// author -> FreeMusic audiobooks / FreeVideo search.   node --test FreeBooks/tests/intents.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { saveQuoteRoute, authorActions } from "../cards.js";
import { readNoteImport, noteImportBody } from "../../core/intents.js";

test("saveQuoteRoute: the highlighted text and the book's title and author only", () => {
  const r = saveQuoteRoute("It is a truth universally acknowledged", { title: "Pride and Prejudice", author: "Jane Austen", note: "private", path: "C:/books/x.epub" });
  assert.ok(r.startsWith("#/import?d="));
  const imp = readNoteImport(r.split("?d=")[1]);
  assert.equal(imp.kind, "quote");
  assert.equal(imp.from, "books");
  assert.match(imp.source, /Pride and Prejudice/);
  assert.match(imp.source, /Jane Austen/);
  assert.ok(!JSON.stringify(imp).includes("private") && !JSON.stringify(imp).includes("epub"));
  assert.match(noteImportBody(imp), /^> It is a truth/);
  for (const t of ["", "   ", null, 5]) assert.equal(saveQuoteRoute(t, {}), null);
  assert.ok(saveQuoteRoute("x", null));
});

test("authorActions: audiobooks and films, only the name travels", () => {
  const acts = authorActions("Mark Twain");
  assert.deepEqual(acts.map((a) => a.id), ["music:audiobooks", "video:search"]);
  assert.equal(acts[0].url, "/FreeCore/FreeMusic/#/books?q=Mark%20Twain");
  assert.equal(acts[1].url, "/FreeCore/FreeVideo/#/search?q=Mark%20Twain");
  for (const n of ["", "  ", null, {}, 7]) assert.deepEqual(authorActions(n), []);
  for (const a of authorActions("javascript:alert(1)")) assert.ok(a.url.startsWith("/FreeCore/Free") && !/javascript:/i.test(decodeURIComponent(a.url)));
});
