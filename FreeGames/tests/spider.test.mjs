import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../lib/rng.js";
import * as S from "../logic/spider.js";

const c = (s, r, up = true, id = s * 100 + r) => ({ s, r, up, id });
const empty = () => ({ tab: Array.from({ length: 10 }, () => []), stock: [], done: [], suits: 4, moves: 0, deals: 0 });

test("deals are deterministic, 104 cards, 6/5 columns, 50 in stock", () => {
  for (const suits of [1, 2, 4]) {
    const a = S.deal(mulberry32(5), suits), b = S.deal(mulberry32(5), suits);
    assert.deepEqual(a, b);
    assert.deepEqual(a.tab.map((p) => p.length), [6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
    assert.equal(a.stock.length, 50);
    const all = [...a.stock, ...a.tab.flat()];
    assert.equal(new Set(all.map((x) => x.id)).size, 104);
    assert.equal(new Set(all.map((x) => x.s)).size, suits);
    for (let r = 1; r <= 13; r++) assert.equal(all.filter((x) => x.r === r).length, 8);
    assert.ok(a.tab.every((p) => p[p.length - 1].up && p.slice(0, -1).every((x) => !x.up)));
  }
  assert.notDeepEqual(S.deal(mulberry32(5), 4), S.deal(mulberry32(6), 4));
});

test("build down regardless of suit; only same-suit runs move together", () => {
  const s = empty();
  s.tab[0] = [c(0, 9)];
  s.tab[1] = [c(1, 8)];
  s.tab[2] = [c(2, 5, false), c(0, 7), c(0, 6)];
  s.tab[3] = [c(1, 7), c(0, 6, true, 999)];
  assert.ok(S.canDrop(s, s.tab[1][0], 0));                  // 8♥ on 9♠: different suit is fine
  assert.ok(!S.canDrop(s, s.tab[3][0], 0));                 // 7 on 9: no
  assert.ok(S.canPick(s, 2, 1));                            // 7♠6♠ same suit run
  assert.ok(!S.canPick(s, 3, 0));                           // 7♥6♠ mixed: can't lift both
  assert.ok(S.canPick(s, 3, 1));
  assert.ok(!S.canPick(s, 2, 0));                           // face-down card
  assert.ok(S.move(s, 1, 0, 0));                            // 8♥ → 9♠
  assert.ok(S.move(s, 2, 1, 0));                            // 7♠6♠ → 8♥
  assert.equal(s.tab[0].length, 4);
  assert.ok(s.tab[2][0].up, "uncovered card turns face up");
  assert.equal(S.move(s, 3, 0, 4), null, "mixed run can't move");
  assert.ok(S.move(s, 3, 1, 4), "any card may go to an empty column");
  assert.equal(S.move(s, 0, 0, 0), null);
  assert.equal(s.moves, 3);
});

test("a complete K→A run of one suit is removed and the card beneath flips", () => {
  const s = empty();
  s.tab[0] = [c(3, 4, false)];
  for (let r = 13; r >= 2; r--) s.tab[0].push(c(1, r));
  s.tab[1] = [c(1, 1)];
  const res = S.move(s, 1, 0, 0);
  assert.equal(res.collected, 1);
  assert.deepEqual(s.done, [1]);
  assert.equal(s.tab[0].length, 1);
  assert.ok(s.tab[0][0].up);
  // a mixed-suit K→A sequence is NOT removed
  const t = empty();
  for (let r = 13; r >= 2; r--) t.tab[0].push(c(r === 7 ? 2 : 1, r));
  t.tab[1] = [c(1, 1)];
  assert.equal(S.move(t, 1, 0, 0).collected, -1);
  assert.equal(t.tab[0].length, 13);
  assert.equal(t.done.length, 0);
});

test("dealing a row needs no empty column and puts one card on each", () => {
  const s = S.deal(mulberry32(9), 2);
  assert.ok(S.canDeal(s));
  assert.equal(S.dealsLeft(s), 5);
  const before = s.tab.map((p) => p.length);
  assert.ok(S.dealRow(s));
  assert.deepEqual(s.tab.map((p) => p.length), before.map((n) => n + 1));
  assert.ok(s.tab.every((p) => p[p.length - 1].up));
  assert.equal(s.stock.length, 40);
  s.tab[3] = [];
  assert.ok(!S.canDeal(s));
  assert.equal(S.dealRow(s), null);
  assert.equal(s.stock.length, 40);
  const h = S.hint(s);
  assert.ok(h && h.kind === "move", "hint suggests filling the empty column");
});

test("hints and auto-targets only propose legal moves; a greedy player makes progress", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const s = S.deal(mulberry32(seed), 1);
    let steps = 0, last = null;
    const seen = new Set([S.stateKey(s)]);
    while (steps++ < 600 && !S.isWon(s)) {
      const h = S.hint(s, { last, seen });
      if (!h) break;
      if (h.kind === "deal") { assert.ok(S.dealRow(s)); seen.add(S.stateKey(s)); last = null; continue; }
      assert.ok(S.canPick(s, h.from, h.idx) && S.canDrop(s, s.tab[h.from][h.idx], h.to), "hint move is legal");
      assert.ok(S.move(s, h.from, h.idx, h.to));
      last = h; seen.add(S.stateKey(s));
      const t = S.autoTarget(s, h.to, S.runStart(s, h.to) < 0 ? 0 : S.runStart(s, h.to));
      if (t >= 0) assert.ok(S.canDrop(s, s.tab[h.to][S.runStart(s, h.to)], t));
    }
    const n = s.tab.flat().length + s.stock.length + s.done.length * 13;
    assert.equal(n, 104, "no cards lost");
  }
});

test("one-suit deals are often won by the hint-follower (sanity)", () => {
  let won = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = S.deal(mulberry32(seed * 3), 1);
    let last = null;
    const seen = new Set();
    for (let k = 0; k < 800 && !S.isWon(s); k++) { const h = S.hint(s, { last, seen }); if (!h) break; if (h.kind === "deal") { S.dealRow(s); last = null; } else { S.move(s, h.from, h.idx, h.to); last = h; } seen.add(S.stateKey(s)); }
    if (S.isWon(s)) won++;
  }
  assert.ok(won >= 1, `won ${won}/20`);
});
