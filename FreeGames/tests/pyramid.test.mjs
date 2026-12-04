import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../lib/rng.js";
import { cardName } from "../logic/cards.js";
import * as P from "../logic/pyramid.js";

// An easy deal: removing the pyramid bottom row first, left to right, each non-King
// card meets its partner as the next stock card.
function easyDeck() {
  const order = [];
  for (let r = 6; r >= 0; r--) for (let i = 0; i <= r; i++) order.push(P.idxOf(r, i));
  const kingsAt = new Set([order[3], order[10], order[20], order[27]]);
  const pyr = new Array(28), stockDraws = [];
  const used = new Map(); // rank -> suits used
  const take = (r) => { const n = used.get(r) || 0; used.set(r, n + 1); return { s: n, r }; };
  let rank = 1, k = 0;
  for (const pos of order) {
    if (kingsAt.has(pos)) { pyr[pos] = take(13); continue; }
    const r = rank; rank = rank === 12 ? 1 : rank + 1; k++;
    pyr[pos] = take(r);
    stockDraws.push(take(13 - r));
  }
  return [...pyr, ...stockDraws.reverse()]; // stock top (drawn first) is last
}

test("geometry: exposure and cover masks", () => {
  assert.equal(P.idxOf(6, 6), 27);
  assert.deepEqual(P.posOf(P.idxOf(4, 2)), [4, 2]);
  assert.deepEqual(P.KIDS[0], [1, 2]);
  assert.equal(P.KIDS[27].length, 0);
  // the apex covers nothing; a bottom-row card covers its whole "upward" triangle
  assert.equal(P.UP[0], 0);
  assert.ok(P.UP[P.idxOf(6, 3)] & (1 << 0));
  assert.ok(!(P.UP[P.idxOf(6, 0)] & (1 << P.idxOf(5, 5))));
});

test("pair rules: exposed cards only, ranks total 13, Kings alone, waste top counts", () => {
  const deck = easyDeck();
  assert.equal(new Set(deck.map(cardName)).size, 52);
  const s = P.dealFromDeck(deck, 3);
  assert.ok(P.exposed(s, P.idxOf(6, 0)));
  assert.ok(!P.exposed(s, P.idxOf(5, 0)));
  // a covered card can't be removed, even with a valid partner
  const covered = P.idxOf(5, 0);
  assert.equal(P.remove(s, { t: "pyr", k: covered }), null);
  // two bottom cards that don't total 13 can't go
  const a = { t: "pyr", k: P.idxOf(6, 0) }, b = { t: "pyr", k: P.idxOf(6, 1) };
  assert.notEqual(P.cardAt(s, a).r + P.cardAt(s, b).r, 13);
  assert.equal(P.remove(s, a, b), null);
  // draw, then pair the waste with its partner
  assert.equal(P.draw(s), "draw");
  assert.equal(P.cardAt(s, a).r + P.cardAt(s, { t: "waste" }).r, 13);
  const res = P.remove(s, a, { t: "waste" });
  assert.ok(res && res.cards.length === 2);
  assert.equal(s.pyr[P.idxOf(6, 0)], null);
  assert.equal(s.waste.length, 0);
  assert.equal(s.score, P.pyrPoints(P.idxOf(6, 0)) + P.WASTE_POINTS);
  // a King goes alone, a non-King alone doesn't
  const t = P.dealFromDeck(deck, 3);
  const kpos = [...Array(28).keys()].find((k) => t.pyr[k].r === 13 && P.exposed(t, k));
  assert.ok(kpos != null);
  assert.ok(P.remove(t, { t: "pyr", k: kpos }));
  assert.equal(P.remove(t, { t: "pyr", k: P.idxOf(6, 0) }), null);
  assert.equal(P.remove(t, { t: "pyr", k: P.idxOf(6, 0) }, { t: "pyr", k: P.idxOf(6, 0) }), null);
});

test("stock passes are limited by the setting", () => {
  for (const passes of [1, 2, 3]) {
    const s = P.dealFromDeck(easyDeck(), passes);
    let recycles = 0;
    for (let k = 0; k < 200; k++) { const r = P.draw(s); if (!r) break; if (r === "recycle") recycles++; }
    assert.equal(recycles, passes - 1);
    assert.equal(P.canDraw(s), false);
    assert.equal(s.waste.length, 24);
  }
});

test("solver clears a known easy deal and its moves replay legally to a win with the bonus", () => {
  const s = P.dealFromDeck(easyDeck(), 1);
  const r = P.solve(s);
  assert.ok(r.solved);
  const g = P.cloneState(s);
  for (const mv of r.moves) assert.ok(P.applyMove(g, mv), JSON.stringify(mv));
  assert.ok(P.isWon(g));
  assert.ok(g.score >= 500, "board-clear bonus added");
  assert.equal(P.stuck(g), false);
});

test("solver reports unsolvable when a pyramid card's partners are all buried under it", () => {
  // All four 6s sit above a 7 that covers them → the 7 can never pair.
  const seven = P.idxOf(3, 1);
  const above = [P.idxOf(0, 0), P.idxOf(1, 0), P.idxOf(1, 1), P.idxOf(2, 1)];
  // rebuild ranks: put 7 at `seven`, sixes above it, everything else arbitrary non-6
  const pool = []; for (let su = 0; su < 4; su++) for (let r = 1; r <= 13; r++) pool.push({ s: su, r });
  const sixes = pool.filter((c) => c.r === 6), sevenCard = pool.find((c) => c.r === 7);
  const others = pool.filter((c) => c.r !== 6 && c !== sevenCard);
  const pyr = new Array(28);
  pyr[seven] = sevenCard; above.forEach((k, j) => (pyr[k] = sixes[j]));
  let o = 0; for (let k = 0; k < 28; k++) if (!pyr[k]) pyr[k] = others[o++];
  const t = P.dealFromDeck([...pyr, ...others.slice(o)], 3);
  assert.equal(new Set([...t.pyr, ...t.stock].map(cardName)).size, 52);
  const r = P.solve(t);
  assert.equal(r.solved, false);
  assert.equal(r.exhausted, true);
});

test("generator returns solvable deals (deterministic per seed)", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const s = P.newDeal(mulberry32(seed), 3);
    assert.ok(s.solvable, "seed " + seed);
    const r = P.solve(s);
    assert.ok(r.solved);
    const g = P.cloneState(s);
    for (const mv of r.moves) assert.ok(P.applyMove(g, mv));
    assert.ok(P.isWon(g));
    assert.deepEqual(P.newDeal(mulberry32(seed), 3).pyr, s.pyr);
  }
  let ok = 0;
  for (let seed = 1; seed <= 6; seed++) if (P.newDeal(mulberry32(100 + seed), 2).solvable) ok++;
  assert.ok(ok >= 5, `2-pass solvable ${ok}/6`);
});

test("removals() lists only legal options", () => {
  const s = P.newDeal(mulberry32(77), 3);
  for (let step = 0; step < 80 && !P.isWon(s); step++) {
    const list = P.removals(s);
    for (const refs of list) { const t = P.cloneState(s); assert.ok(P.remove(t, refs[0], refs[1] || null)); }
    if (list.length) P.remove(s, list[0][0], list[0][1] || null); else if (!P.draw(s)) break;
  }
});
