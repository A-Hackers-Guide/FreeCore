// Flashcard games: items from cards, Match, Quick fire scoring, Falling words, best per deck.
//   node --test tests/flashgames.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as L from "../logic/flashgames.js";
import { mulberry32 } from "../lib/rng.js";
import { GAMES, byId, CATS } from "../games/index.js";

const items = L.toItems(L.SAMPLE_DECK.cards);
const rnd = () => mulberry32(7);

test("sample deck: 14 playable science items, consistent with the Study Mix sample text", () => {
  assert.equal(items.length, 14);
  assert.equal(new Set(items.map((i) => i.term.toLowerCase())).size, 14);
  const terms = items.map((i) => i.term.toLowerCase());
  for (const t of ["evaporation", "condensation", "precipitation", "photosynthesis", "chlorophyll", "stomata", "xylem"]) assert.ok(terms.includes(t), t);
  assert.equal(items.find((i) => i.id === "s14").term, "Calvin cycle");
});
test("toItems: definition cards use the subject; other cards use the shorter side as the term", () => {
  const r = L.toItems([
    { id: "a", type: "def", front: "What is the water cycle?", back: "The continuous movement of water." },
    { id: "b", type: "cloze", front: "The oceans hold about _____ of all the water on Earth.", back: "97%" },
    { id: "c", type: "custom", front: "Mitochondria", back: "The powerhouse of the cell" },
    { id: "d", type: "custom", front: "Where does photosynthesis happen in a plant leaf, mostly?", back: "Chloroplasts" },
    { id: "e", type: "custom", front: "mitochondria", back: "Another card about the very same organelle" },
    { id: "f", type: "custom", front: "", back: "no front" },
    { id: "g", type: "custom", front: "x".repeat(200), back: "y".repeat(210) },
    null,
  ]);
  assert.deepEqual(r.map((x) => [x.id, x.term]), [["a", "Water cycle"], ["b", "97%"], ["c", "Mitochondria"], ["d", "Chloroplasts"]]);
  assert.match(r[1].def, /oceans hold/);
  assert.deepEqual(L.toItems(null), []);
});
test("canPlay needs at least 4 items", () => { assert.equal(L.canPlay(items.slice(0, 3)), false); assert.equal(L.canPlay(items.slice(0, 4)), true); assert.equal(L.canPlay(null), false); });
test("norm / sameAnswer ignore case, accents, punctuation, spacing and a leading article", () => {
  assert.ok(L.sameAnswer("  the CALVIN   cycle! ", "Calvin cycle"));
  assert.ok(L.sameAnswer("Évaporation", "evaporation"));
  assert.ok(!L.sameAnswer("", ""));
  assert.ok(!L.sameAnswer("evaporate", "evaporation"));
});

test("Match: 6 to 8 pairs, one term tile and one definition tile each", () => {
  for (const n of [6, 7, 8, 14]) {
    const m = L.matchDeal(items.slice(0, n), rnd());
    assert.equal(m.pairs, Math.min(8, n));
    assert.equal(m.tiles.length, m.pairs * 2);
    for (const id of new Set(m.tiles.map((t) => t.pair))) assert.deepEqual(m.tiles.filter((t) => t.pair === id).map((t) => t.side).sort(), ["def", "term"]);
  }
  assert.equal(L.matchPairs(items), 8);
  assert.equal(L.matchDeal(items, rnd(), 99).pairs, 8, "never more than 8");
  assert.equal(L.matchDeal(items.slice(0, 4), rnd()).pairs, 4, "a small deck gets fewer pairs");
});
test("Match: select, switch, unselect, match, miss", () => {
  const m = L.matchDeal(items.slice(0, 6), rnd());
  const [a, b] = items.slice(0, 2);
  const T = (it) => it.id + ":t", D = (it) => it.id + ":d";
  const A = m.tiles.find((t) => t.pair === m.tiles[0].pair), other = m.tiles.find((t) => t.pair !== A.pair);
  void other;
  const pair = (id) => ({ t: id + ":t", d: id + ":d" });
  const ids = [...new Set(m.tiles.map((t) => t.pair))];
  const p0 = pair(ids[0]), p1 = pair(ids[1]);
  assert.equal(L.matchTap(m, p0.t), "select");
  assert.equal(L.matchTap(m, p1.t), "select", "a second term just moves the selection");
  assert.equal(m.sel, p1.t);
  assert.equal(L.matchTap(m, p1.t), "unselect");
  assert.equal(m.sel, null);
  L.matchTap(m, p0.t);
  assert.equal(L.matchTap(m, p1.d), "miss");
  assert.equal(m.misses, 1); assert.equal(m.sel, null);
  L.matchTap(m, p0.t);
  assert.equal(L.matchTap(m, p0.d), "match");
  assert.deepEqual(m.done, [ids[0]]);
  assert.equal(L.matchTap(m, p0.t), "ignore", "matched tiles are out of play");
  assert.equal(L.matchTap(m, "zzz"), "ignore");
  void a; void b; void T; void D;
  assert.equal(L.matchOver(m), false);
  for (const id of ids.slice(1)) { L.matchTap(m, id + ":d"); L.matchTap(m, id + ":t"); }
  assert.equal(L.matchOver(m), true);
  assert.equal(m.misses, 1);
});
test("Match: final time is the clock plus 2 s per miss", () => {
  assert.equal(L.matchTime(41_234, 0), 41_234);
  assert.equal(L.matchTime(41_234.4, 3), 47_234);
  assert.equal(L.matchTime(-5, -2), 0);
});

test("questions: the right term is among 4 distinct options at the reported index", () => {
  const r = rnd();
  for (let i = 0; i < items.length; i++) {
    const q = L.makeQuestion(items, i, r);
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options.map((o) => o.toLowerCase())).size, 4);
    assert.equal(q.options[q.correct], items[i].term);
    assert.equal(q.prompt, items[i].def);
  }
  assert.equal(L.makeQuestion(items.slice(0, 3), 0, r).options.length, 3, "a tiny deck gets fewer options");
});
test("makeDeck visits every item once per round", () => {
  const d = L.makeDeck(items, rnd());
  const round = Array.from({ length: items.length }, () => d.next());
  assert.deepEqual([...round].sort((a, b) => a - b), items.map((_, i) => i));
  assert.equal(typeof d.next(), "number");
});

test("Quick fire: multiplier steps every 3 in a row, capped at x5", () => {
  assert.deepEqual([0, 1, 2, 3, 5, 6, 9, 12, 100].map(L.multiplier), [1, 1, 1, 2, 2, 3, 4, 5, 5]);
});
test("Quick fire: points are 10 x multiplier, a wrong answer resets the streak and costs nothing", () => {
  const s = L.newQuick();
  const got = [1, 1, 1, 1, 1, 1].map(() => L.quickAnswer(s, true));
  assert.deepEqual(got, [10, 10, 10, 20, 20, 20]);
  assert.equal(s.score, 90); assert.equal(s.streak, 6); assert.equal(s.bestStreak, 6);
  assert.equal(L.quickAnswer(s, false), 0);
  assert.equal(s.score, 90); assert.equal(s.streak, 0); assert.equal(s.wrong, 1); assert.equal(s.bestStreak, 6);
  assert.equal(L.quickAnswer(s, true), 10);
  assert.equal(L.accuracy(s), 88); // 7 right of 8 answered
  assert.equal(L.accuracy(L.newQuick()), 0);
  const long = L.newQuick(); for (let i = 0; i < 15; i++) L.quickAnswer(long, true);
  assert.equal(L.quickAnswer(long, true), 50, "x5 at the cap");
});

test("Falling words: it speeds up with the level but never below 3.5 s", () => {
  assert.equal(L.fallMs(1), 9000); assert.equal(L.fallMs(2), 8100); assert.equal(L.fallMs(7), 3600); assert.equal(L.fallMs(8), 3500); assert.equal(L.fallMs(50), 3500);
});
test("Falling words: progress, a miss costs a life, three misses end the game", () => {
  const s = L.newFall();
  assert.equal(L.fallTick(s, 4500), "falling");
  assert.equal(L.fallProgress(s), 0.5);
  assert.equal(L.fallTick(s, 4500), "missed");
  assert.equal(s.lives, 2); assert.equal(s.elapsed, 0); assert.equal(s.over, false);
  L.fallTick(s, 9000); L.fallTick(s, 9000);
  assert.equal(s.lives, 0); assert.equal(s.over, true); assert.equal(s.missed, 3);
  assert.equal(L.fallTick(s, 1000), "over");
});
test("Falling words: early answers score more (10 to 20), level up every 5 right", () => {
  const s = L.newFall();
  assert.equal(L.fallRight(s), 20);
  L.fallTick(s, 4500);
  assert.equal(L.fallRight(s), 15);
  L.fallTick(s, 8999);
  assert.equal(L.fallRight(s), 10);
  assert.equal(s.score, 45); assert.equal(s.right, 3); assert.equal(s.level, 1); assert.equal(s.streak, 3);
  L.fallRight(s); L.fallRight(s);
  assert.equal(s.level, 2);
  L.fallTick(s, 1e9);
  assert.equal(s.streak, 0);
  const w = L.newFall(); L.fallWrongTap(w);
  assert.equal(w.elapsed, 1000); assert.equal(w.lives, 3);
});
test("Falling words: a huge or negative step is safe", () => {
  const s = L.newFall();
  L.fallTick(s, -500); assert.equal(s.elapsed, 0);
});

test("best per deck: a lower time / higher score wins; the first result is never 'new best'", () => {
  let r = L.recordBest({}, "match", "d1", 30000);
  assert.deepEqual([r.newBest, r.best], [false, 30000]);
  let b = r.bests;
  r = L.recordBest(b, "match", "d1", 35000); assert.deepEqual([r.newBest, r.best], [false, 30000]); assert.equal(r.bests, b);
  r = L.recordBest(b, "match", "d1", 28000); assert.deepEqual([r.newBest, r.best], [true, 28000]);
  r = L.recordBest(b, "match", "d2", 99000); assert.equal(r.bests["match:d2"], 99000); assert.equal(r.bests["match:d1"], 30000, "decks are separate");
  r = L.recordBest({ "quick:d1": 120 }, "quick", "d1", 150); assert.deepEqual([r.newBest, r.best], [true, 150]);
  r = L.recordBest({ "quick:d1": 120 }, "quick", "d1", 100); assert.equal(r.best, 120);
});
test("cleanBests drops hostile entries", () => {
  assert.deepEqual(L.cleanBests({ "match:a": 5, "quick:b": "9", "evil:c": 1, "fall:d": -3, "fall:e": Infinity, "__proto__": 1 }), { "match:a": 5 });
  assert.deepEqual(L.cleanBests(null), {}); assert.deepEqual(L.cleanBests([1]), {});
});

test("registry: three flashcard games, in the Flashcard games category, no canvas, offline-listed", () => {
  const ids = ["flash-match", "flash-quickfire", "flash-falling"];
  assert.ok(CATS.some((c) => c.id === "study"));
  for (const id of ids) {
    const g = byId[id];
    assert.ok(g && GAMES.includes(g), id);
    assert.equal(g.cat, "study"); assert.equal(g.dom, true);
    for (const k of ["name", "genre", "desc", "color", "art"]) assert.ok(g[k], id + "." + k);
    assert.ok(g.help.length >= 3);
  }
  assert.equal(byId["flash-match"].score, "time");
  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  for (const f of ["games/flashcards.js", "games/reg-flash.js", "lib/flashui.js", "logic/flashgames.js"]) assert.ok(sw.includes(`"${f}"`), f);
  const lib = readFileSync(new URL("../../core/sw-lib.js", import.meta.url), "utf8");
  assert.ok(lib.includes('"../core/decks.js"'));
});
test("the games only read decks: no writes anywhere in the flashcard code", () => {
  for (const f of ["../lib/flashui.js", "../logic/flashgames.js", "../../core/decks.js"]) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
    assert.ok(!/\.(put|createObjectStore)\(|readwrite|objectStore\([^)]*\)\.(delete|clear)/.test(src), f + " never writes to IndexedDB");
    assert.ok(!/openDB\(|indexedDB\.open\([^)]*,/.test(src), f + " never opens a database with a version / the writing helper");
  }
});
