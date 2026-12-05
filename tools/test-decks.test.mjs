// core/decks.js: read-only reading of FreeBooks' flashcard decks.
//   node --test tools/test-decks.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { listDecks, getCards, normCard, normCards, deckInfo } from "../core/decks.js";
import { fakeIndexedDB } from "./fake-dom.mjs";

const sched = { ease: 2.1, interval: 6, reps: 3, lapses: 1, due: 1_800_000_000_000, last: 1_700_000_000_000 };
const deck = (title, cards) => ({ bookId: "x", title, author: "A. Writer", cards, created: 1, updated: 2 });
const C = (id, front, back, extra = {}) => ({ id, type: "def", front, back, extra: "", ch: 0, chTitle: "", created: 1, ...sched, ...extra });
const seeded = () => {
  const idb = fakeIndexedDB();
  idb._seed("freebooks", 2, {
    books: [], decks: [
      ["b2", deck("Zoology", [C("1", "What is a cell?", "The unit of life."), C("2", "Osmosis", "Water moving across a membrane")])],
      ["b1", deck("Astronomy", [C("1", "What is a star?", "A ball of burning gas."), { id: "bad", front: "", back: "x" }, null, "junk"])],
      ["empty", deck("Nothing", [])],
      ["junk", "not a deck"],
    ],
  });
  return idb;
};

test("listDecks: decks with playable cards, sorted by title; empty and junk records are left out", async () => {
  const d = await listDecks({ idb: seeded() });
  assert.deepEqual(d, [{ bookId: "b1", title: "Astronomy", author: "A. Writer", count: 1 }, { bookId: "b2", title: "Zoology", author: "A. Writer", count: 2 }]);
});
test("getCards: question, answer and type only; scheduling fields are not returned", async () => {
  const c = await getCards("b2", { idb: seeded() });
  assert.equal(c.length, 2);
  assert.deepEqual(Object.keys(c[0]).sort(), ["back", "extra", "front", "id", "type"]);
  assert.equal(c[0].front, "What is a cell?");
  assert.deepEqual(await getCards("nope", { idb: seeded() }), []);
  assert.deepEqual(await getCards("", { idb: seeded() }), []);
  assert.deepEqual(await getCards(undefined, { idb: seeded() }), []);
});
test("never creates or upgrades: no database -> empty, and nothing appears afterwards", async () => {
  const idb = fakeIndexedDB();
  assert.deepEqual(await listDecks({ idb }), []);
  assert.deepEqual(await getCards("b1", { idb }), []);
  assert.equal(idb._dump("freebooks"), undefined, "the database was not created");
});
test("an older FreeBooks database (version 1, no decks store) is left alone", async () => {
  const idb = fakeIndexedDB();
  idb._seed("freebooks", 1, { books: [["a", { id: "a" }]] });
  assert.deepEqual(await listDecks({ idb }), []);
  assert.deepEqual(await getCards("a", { idb }), []);
  const dump = idb._dump("freebooks");
  assert.equal(dump.version, 1, "not upgraded");
  assert.deepEqual(Object.keys(dump.stores), ["books"], "no decks store was added");
});
test("reading writes nothing: the whole database is byte-for-byte the same afterwards", async () => {
  const idb = seeded();
  const before = JSON.stringify(idb._dump("freebooks"));
  await listDecks({ idb }); await getCards("b1", { idb }); await getCards("b2", { idb });
  assert.equal(JSON.stringify(idb._dump("freebooks")), before);
  assert.equal(idb._dump("freebooks").version, 2);
});
test("no IndexedDB at all (or one that throws) -> empty, never an error", async () => {
  assert.deepEqual(await listDecks({ idb: null }), []);
  assert.deepEqual(await getCards("b1", { idb: { open() { throw new Error("blocked"); } } }), []);
});
test("normCard / normCards / deckInfo: hostile data is cleaned", () => {
  assert.equal(normCard({ front: "q", back: "" }), null);
  assert.equal(normCard(null), null);
  assert.equal(normCard({ front: "q\u0007", back: "a", type: "weird" }).type, "custom");
  assert.equal(normCard({ front: "q\u0007", back: "a" }).front, "q");
  assert.equal(normCard({ front: "x".repeat(5000), back: "a" }).front.length, 1200);
  assert.deepEqual(normCards({ cards: [{ id: "1", front: "a", back: "b" }, { id: "1", front: "c", back: "d" }, { front: "e", back: "f" }] }).map((c) => c.id), ["1", "c1"]);
  assert.deepEqual(normCards({ cards: "nope" }), []);
  assert.equal(deckInfo({ title: "T", cards: [] }, "k"), null);
  assert.equal(deckInfo({ cards: [{ front: "a", back: "b" }] }, "k").title, "Untitled deck");
});
