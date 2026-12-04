// FreeMessenger cards for FreeBooks (cards.js): book and quote cards pass
// core's validateCard, routes round-trip to the same catalogue key, imported
// books only make cards when they kept a public catalogue id, and hostile
// titles, quotes and keys never produce an unsafe card.
// Run: node --test tests/share-cards.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCard, cleanRoute, CARD_LIMITS } from "../../core/messenger.js";
import { bookCard, quoteCard, publicKey, excerpt, QUOTE_MAX } from "../cards.js";

const keyOf = (route) => { const m = /^#\/book\/([^/?#]+)$/.exec(route); return m ? decodeURIComponent(m[1]) : null; };
const books = [
  { id: "g1342", title: "Pride and Prejudice", author: "Jane Austen" },
  { id: "se:jane-austen/emma", title: "Emma", author: "Jane Austen" },
  { id: "ia:alicesadventur00carr", title: "Alice's Adventures in Wonderland", authors: [{ name: "Lewis Carroll" }] },
  { id: "g84", title: "Frankenstein; Or, The Modern Prometheus" },
  { id: "se:fyodor-dostoevsky/crime-and-punishment/constance-garnett", title: "Crime and Punishment", author: "Fyodor Dostoevsky" },
];

test("book cards validate and route back to the same key", () => {
  for (const b of books) {
    const c = bookCard(b);
    assert.ok(c, b.id);
    assert.deepEqual(validateCard(c), c);
    assert.equal(c.app, "books");
    assert.equal(c.kind, "book");
    assert.equal(cleanRoute(c.route), c.route);
    assert.equal(keyOf(c.route), b.id);
    assert.equal(c.data.key, b.id);
    assert.equal(c.title, b.title);
  }
  assert.equal(bookCard(books[2]).subtitle, "Lewis Carroll");
  assert.equal(bookCard(books[3]).subtitle, undefined);
});

test("quote cards: excerpt as title, book as subtitle, route to the book", () => {
  const long = "It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife. ".repeat(4);
  const c = quoteCard(long, books[0]);
  assert.deepEqual(validateCard(c), c);
  assert.equal(c.kind, "quote");
  assert.equal(keyOf(c.route), "g1342");
  assert.equal(c.subtitle, "Pride and Prejudice · Jane Austen");
  assert.ok(c.title.startsWith("“It is a truth") && c.title.endsWith("…”"), c.title);
  assert.ok(Array.from(c.title).length <= CARD_LIMITS.title);
  assert.ok(Array.from(c.data.quote).length <= QUOTE_MAX);
  assert.ok(c.data.quote.startsWith("It is a truth"));
  const short = quoteCard("  Short\n\nquote.  ", books[1]);
  assert.equal(short.title, "“Short quote.”");
  assert.equal(quoteCard("", books[0]), null);
  assert.equal(quoteCard("   \n ", books[0]), null);
  assert.equal(Array.from(excerpt("😀".repeat(500))).length, QUOTE_MAX, "cut by code point");
});

test("imported books: a card only with a public catalogue key", () => {
  assert.equal(bookCard({ id: "local:abc123", title: "My scan", source: { kind: "local" } }), null);
  assert.equal(quoteCard("Hello", { id: "local:abc123", title: "My scan" }), null);
  assert.equal(bookCard({ id: "local:clip-xyz", title: "Kindle clippings", source: { kind: "clippings", id: "clippings" } }), null);
  assert.equal(publicKey({ id: "local:1", source: { kind: "gutenberg", gid: 1342 } }), "g1342");
  assert.equal(publicKey({ id: "local:1", source: { kind: "se", slug: "jane-austen/emma" } }), "se:jane-austen/emma");
  assert.equal(publicKey({ id: "local:1", source: { kind: "ia", ia: "alice00" } }), "ia:alice00");
  const c = bookCard({ id: "local:1", title: "Pride and Prejudice", source: { gid: 1342 } });
  assert.equal(keyOf(c.route), "g1342");
});

test("hostile keys are refused", () => {
  const bad = ["", "g", "g0", "g01", "g1234567890", "gx", "se:", "se:../../x", "se:a/../b", "se:/abs", "se:a b", "se:a\nb", "ia:", "ia:a/b", "ia:a b", "ia:javascript:alert(1)",
    "javascript:alert(1)", "local:abc", "opds:x", "#/x", "g1#x", "g1?x=1", "se:a?x", "__proto__", "constructor", null, 42, {}, ["g1"]];
  for (const k of bad) {
    assert.equal(publicKey(k), "", JSON.stringify(k));
    assert.equal(bookCard({ id: k, title: "x" }), null, JSON.stringify(k));
  }
  for (const s of [{ gid: "1342" }, { gid: 1.5 }, { gid: -3 }, { slug: "../x" }, { slug: "a b" }, { ia: "a/b" }, { ia: 5 }, "g1", null])
    assert.equal(publicKey({ id: "local:x", source: s }), "", JSON.stringify(s));
});

test("hostile titles and quotes stay plain text", () => {
  const evil = "<img src=x onerror=alert(1)>‮\u0000\n" + "x".repeat(5000);
  for (const c of [bookCard({ id: "g1", title: evil, author: evil }), quoteCard(evil, { id: "g1", title: evil, author: evil })]) {
    assert.deepEqual(validateCard(c), c);
    assert.ok(!/[\u0000-\u001f‮]/.test(c.title + (c.subtitle || "") + (c.data.quote || "")));
    assert.ok(Array.from(c.title).length <= CARD_LIMITS.title);
    assert.ok(JSON.stringify(c).length <= CARD_LIMITS.json);
    assert.equal(c.route, "#/book/g1");
  }
  assert.equal(bookCard({ id: "g1" }).title, "A free book");
  assert.equal(bookCard({ id: "g1", title: { toString: () => "x" } }).title, "A free book");
});
