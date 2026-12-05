// The pure parts of the hub's "Today's study" card and core/decks.js dueCount().
//   node --test tools/test-study-today.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { studyCardModel, mathStudy, mixCandidates, dayKey, shiftDay } from "../core/study-today.js";
import { dueCount, dueIn } from "../core/decks.js";
import { dueEntries, warmStreak, warmDone } from "../FreeArithmetic/engine/spaced.js";
import { isDue, dueCount as appDueCount } from "../FreeBooks/flash-logic.js";
import { fakeIndexedDB } from "./fake-dom.mjs";

const NOW = 1_800_000_000_000;
const C = (id, due, extra = {}) => ({ id, type: "def", front: "Q " + id, back: "A " + id, extra: "", ease: 2.5, interval: 1, reps: 1, lapses: 0, created: 1, last: 1, due, ...extra });
const deck = (title, cards) => ({ bookId: "x", title, author: "", cards, created: 1, updated: 2 });
const seed = (decks) => { const idb = fakeIndexedDB(); idb._seed("freebooks", 2, { books: [], decks }); return idb; };

test("dueIn: due when the due time has passed, no date counts as due, junk and duplicates are ignored (same rule as FreeBooks)", () => {
  const d = deck("T", [C("1", NOW - 1), C("2", NOW), C("3", NOW + 1), C("4", undefined), C("1", NOW - 5), { id: "bad", front: "", back: "x", due: 0 }, null]);
  assert.equal(dueIn(d, NOW), 3);
  assert.equal(dueIn(null, NOW), 0);
  assert.equal(dueIn({ cards: "nope" }, NOW), 0);
  // parity with the app's own counter
  assert.equal(dueIn(d, NOW), appDueCount(d.cards.filter((c) => c && c.front).map((c) => ({ ...c, due: Number.isFinite(c.due) ? c.due : 0 })).filter((c, i, a) => a.findIndex((x) => x.id === c.id) === i), NOW));
});
test("dueCount: per deck, most due first, nothing for empty or future decks; schedule is not exposed or changed", async () => {
  const idb = seed([["b1", deck("Zoo", [C("1", NOW - 10), C("2", NOW + 1e9)])], ["b2", deck("Astro", [C("1", NOW - 1), C("2", NOW - 2), C("3", NOW - 3)])], ["b3", deck("Later", [C("1", NOW + 1e9)])], ["b4", "junk"]]);
  const before = JSON.stringify(await idb.databases?.());
  const r = await dueCount({ idb, now: NOW });
  assert.deepEqual(r, { total: 4, decks: [{ bookId: "b2", title: "Astro", due: 3 }, { bookId: "b1", title: "Zoo", due: 1 }] });
  assert.ok(!JSON.stringify(r).includes("ease") && !JSON.stringify(r).includes(String(NOW - 10)));
  assert.equal(JSON.stringify(await idb.databases?.()), before);
});
test("dueCount: never creates the database", async () => {
  const idb = fakeIndexedDB();
  assert.deepEqual(await dueCount({ idb, now: NOW }), { total: 0, decks: [] });
  if (idb.databases) assert.deepEqual(await idb.databases(), []);
});

test("mathStudy matches FreeArithmetic's own due and warm-up rules", () => {
  const day = "2026-12-04";
  const p = { name: "Sam", missed: { a: { due: "2026-12-03" }, b: { due: day }, c: { due: "2026-12-05" }, d: null, e: { due: 5 } }, warm: { last: "2026-12-03", streak: 4, best: 6 } };
  const m = mathStudy(p, day);
  assert.deepEqual(m, { due: 2, streak: 4, warmDone: false, name: "Sam" });
  assert.equal(m.due, dueEntries(p.missed, day).filter((e) => typeof e.due === "string").length);
  assert.equal(m.streak, warmStreak(p.warm, day));
  assert.equal(mathStudy({ warm: { last: day, streak: 2 } }, day).warmDone, warmDone({ last: day }, day));
  assert.equal(mathStudy({ warm: { last: "2026-11-20", streak: 9 } }, day).streak, 0);
  assert.deepEqual(mathStudy(null, day), { due: 0, streak: 0, warmDone: false, name: "" });
  assert.deepEqual(mathStudy({ missed: "x", warm: 3 }, day), { due: 0, streak: 0, warmDone: false, name: "" });
  assert.equal(JSON.stringify(p).includes("2026-12-03"), true); // untouched
});
test("dayKey / shiftDay", () => { assert.equal(dayKey(new Date(2026, 11, 4)), "2026-12-04"); assert.equal(shiftDay("2026-12-01", -1), "2026-11-30"); });

test("mixCandidates: newest first, junk skipped", () => {
  const saved = { pos: { a: { ch: 2, seg: 0, at: 5 }, b: { ch: 0, seg: 3, at: 9 }, c: { ch: -1, at: 99 }, d: { ch: "x", at: 99 }, e: null }, prefs: {} };
  assert.deepEqual(mixCandidates(saved), [{ bookId: "b", ch: 0, at: 9 }, { bookId: "a", ch: 2, at: 5 }]);
  assert.deepEqual(mixCandidates(null), []);
  assert.deepEqual(mixCandidates({ pos: [] }), []);
});

test("studyCardModel: hidden when nothing is due (even with a Study Mix position)", () => {
  assert.equal(studyCardModel(), null);
  assert.equal(studyCardModel({ books: { total: 0, decks: [] }, math: { due: 0, streak: 0 }, mix: { bookId: "b", ch: 1 } }), null);
  assert.equal(studyCardModel({ math: { due: 0, streak: 3, warmDone: true } }), null);
});
test("studyCardModel: one deck links to that deck, several to the list", () => {
  const one = studyCardModel({ books: { decks: [{ bookId: "my book/1", title: "Biology", due: 1 }] } });
  assert.deepEqual(one.rows, [{ id: "books", app: "books", title: "1 flashcard due", sub: "Biology", route: "#/study/my%20book%2F1" }]);
  const many = studyCardModel({ books: { decks: [{ bookId: "a", title: "A", due: 12 }, { bookId: "b", title: "B", due: 3 }] } });
  assert.equal(many.total, 15);
  assert.deepEqual(many.rows[0], { id: "books", app: "books", title: "15 flashcards due", sub: "across 2 decks", route: "#/study" });
});
test("studyCardModel: maths reviews with the streak, or a warm-up nudge; Study Mix rides along", () => {
  const a = studyCardModel({ math: { due: 3, streak: 5, warmDone: true }, mix: { bookId: "bk", title: "Chem", ch: 2 } });
  assert.deepEqual(a.rows.map((r) => [r.id, r.route]), [["math", "#/spaced"], ["mix", "#/studymix?book=bk&ch=3"]]);
  assert.equal(a.rows[0].title, "3 maths reviews due");
  assert.equal(a.rows[0].sub, "Warm-up streak: 5 days");
  assert.equal(a.rows[1].sub, "Chem · chapter 3");
  const b = studyCardModel({ math: { due: 0, streak: 1, warmDone: false } });
  assert.deepEqual(b.rows.map((r) => [r.id, r.route]), [["warmup", "#/warmup"]]);
  assert.equal(b.total, 0);
});
