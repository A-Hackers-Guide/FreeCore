import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../lib/rng.js";
import { stacks, toFoundation, card, cardName } from "../logic/cards.js";
import * as K from "../logic/klondike.js";
import * as F from "../logic/freecell.js";

test("deals are deterministic per seed and use 52 distinct cards", () => {
  const a = K.deal(mulberry32(42)), b = K.deal(mulberry32(42)), c = K.deal(mulberry32(43));
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  const all = [...a.stock, ...a.tab.flat()].map(cardName);
  assert.equal(new Set(all).size, 52);
  assert.deepEqual(a.tab.map((p) => p.length), [1, 2, 3, 4, 5, 6, 7]);
  assert.ok(a.tab.every((p) => p[p.length - 1].up && p.slice(0, -1).every((x) => !x.up)));
  const f1 = F.deal(mulberry32(7)), f2 = F.deal(mulberry32(7));
  assert.deepEqual(f1, f2);
  assert.deepEqual(f1.tab.map((p) => p.length), [7, 7, 7, 7, 6, 6, 6, 6]);
});

test("klondike move legality", () => {
  assert.ok(stacks(card(0, 9), card(1, 8)));   // 9♠ ← 8♥
  assert.ok(!stacks(card(0, 9), card(3, 8)));  // same colour
  assert.ok(!stacks(card(0, 9), card(1, 7)));
  assert.ok(toFoundation([], card(2, 1)));
  assert.ok(!toFoundation([], card(2, 2)));
  const s = { stock: [], waste: [], found: [[], [], [], []], tab: [[card(0, 9, true)], [card(1, 8, true)], [card(3, 13, true)], [], [], [], []], draw: 1, moves: 0, passes: 0 };
  assert.ok(K.move(s, { t: "tab", i: 1 }, 0, { t: "tab", i: 0 }));
  assert.equal(s.tab[0].length, 2);
  assert.ok(!K.move(s, { t: "tab", i: 0 }, 0, { t: "tab", i: 4 })); // a 9 can't go to an empty pile
  assert.equal(s.tab[4].length, 0);
  assert.ok(K.move(s, { t: "tab", i: 2 }, 0, { t: "tab", i: 4 })); // king to empty
  // flipping: a face-down card under a moved card turns up
  const t = { stock: [], waste: [], found: [[], [], [], []], tab: [[card(0, 5, false), card(1, 4, true)], [card(3, 5, true)], [], [], [], [], []], draw: 1, moves: 0, passes: 0 };
  assert.ok(K.move(t, { t: "tab", i: 0 }, 1, { t: "tab", i: 1 }));
  assert.ok(t.tab[0][0].up);
});

test("klondike stock draws and recycles", () => {
  const s = K.deal(mulberry32(1), 3);
  const n = s.stock.length;
  K.drawStock(s);
  assert.equal(s.waste.length, 3);
  while (s.stock.length) K.drawStock(s);
  K.drawStock(s); // recycle
  assert.equal(s.stock.length, n);
  assert.equal(s.waste.length, 0);
});

test("freecell supermove count", () => {
  const s = F.deal(mulberry32(3));
  assert.equal(F.maxMove(s), 5); // 4 free cells, no empty columns
  s.cells = [card(0, 1, true), card(0, 2, true), null, null];
  assert.equal(F.maxMove(s), 3);
  s.tab[7] = [];
  assert.equal(F.maxMove(s), 6);
  assert.equal(F.maxMove(s, true), 3); // destination is the empty column
  s.tab[6] = [];
  assert.equal(F.maxMove(s), 12);
});

test("freecell rejects runs longer than the supermove limit", () => {
  const s = { cells: [card(0, 1, true), card(0, 2, true), card(0, 3, true), card(0, 4, true)], found: [[], [], [], []], tab: [[card(3, 9, true), card(1, 8, true), card(0, 7, true)], [card(2, 10, true)], [card(0, 5, true)], [card(1, 5, true)], [card(1, 6, true)], [card(1, 7, true)], [card(1, 9, true)], [card(1, 10, true)]], moves: 0 };
  assert.ok(F.canPick(s, { t: "tab", i: 0 }, 0));
  assert.ok(!F.move(s, { t: "tab", i: 0 }, 0, { t: "tab", i: 1 })); // 3 cards, limit 1
  s.cells[0] = null; s.cells[1] = null;
  assert.ok(F.move(s, { t: "tab", i: 0 }, 0, { t: "tab", i: 1 })); // limit 3
  assert.equal(s.tab[1].length, 4);
});
