import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../lib/rng.js";
import { FULL, newRound, legalPlays, play, draw, pass, mustDraw, mustPass, ends, isBlocked, chooseMove, gameWinner, handPips, layoutChain, fitChain, isLegal } from "../logic/boneyard.js";

const mk = (hands, chain, extra = {}) => ({ n: hands.length, rules: "block", hands, stock: [], chain, left: 0, turn: 0, passes: 0, opening: null, lacks: hands.map(() => Array(7).fill(false)), over: null, ...extra });

test("double-six set has 28 unique tiles and deals correctly", () => {
  const f = FULL();
  assert.equal(f.length, 28);
  assert.equal(new Set(f.map((t) => t.join())).size, 28);
  assert.equal(f.filter((t) => t[0] === t[1]).length, 7);
  for (const [n, rules, k] of [[2, "draw", 7], [3, "draw", 5], [4, "draw", 5], [4, "block", 7]]) {
    const s = newRound(n, mulberry32(n), { rules });
    assert.ok(s.hands.every((h) => h.length === k));
    assert.equal(s.hands.flat().length + s.stock.length, 28);
  }
});

test("first round: the highest double must lead", () => {
  const s = newRound(2, mulberry32(7));
  const holder = s.turn, lp = legalPlays(s);
  assert.ok(lp.length === 1);
  const t = s.hands[holder][lp[0].i];
  const dbls = s.hands.flat().filter((x) => x[0] === x[1]).map((x) => x[0]);
  if (dbls.length) assert.deepEqual(t, [Math.max(...dbls), Math.max(...dbls)]);
  const free = newRound(2, mulberry32(7), { starter: 1 });
  assert.equal(free.turn, 1);
  assert.equal(legalPlays(free).length, 7);
});

test("legal plays on both ends, orientation on placement", () => {
  const s = mk([[[2, 5], [5, 6], [1, 1], [3, 4]], [[0, 0]]], [{ l: 2, r: 3 }, { l: 3, r: 5 }]);
  assert.deepEqual(ends(s), [2, 5]);
  const lp = legalPlays(s);
  assert.deepEqual(lp, [{ i: 0, side: "L" }, { i: 0, side: "R" }, { i: 1, side: "R" }]);
  assert.ok(!isLegal(s, 0, { i: 2, side: "L" }));
  assert.throws(() => play(s, { i: 2, side: "L" }));
  play(s, { i: 0, side: "L" });
  assert.deepEqual(s.chain[0], { l: 5, r: 2 });
  assert.equal(s.left, 1);
  assert.deepEqual(ends(s), [5, 5]);
  assert.equal(s.turn, 1);
});

test("doubles match one value and keep the end", () => {
  const s = mk([[[4, 4], [0, 1]], [[6, 6]]], [{ l: 4, r: 1 }]);
  const lp = legalPlays(s);
  assert.deepEqual(lp.map((m) => m.i + m.side), ["0L", "1R"]);
  play(s, { i: 0, side: "L" });
  assert.deepEqual(s.chain[0], { l: 4, r: 4 });
  assert.deepEqual(ends(s), [4, 1]);
});

test("draw game: draw while stuck, pass only when the boneyard is empty", () => {
  const s = mk([[[6, 6]], [[0, 1]]], [{ l: 2, r: 3 }], { rules: "draw", stock: [[2, 2], [5, 5]] });
  assert.ok(mustDraw(s));
  assert.throws(() => pass(s));
  draw(s); // draws [5,5]
  assert.ok(mustDraw(s));
  draw(s); // draws [2,2] — playable
  assert.ok(!mustDraw(s));
  assert.equal(legalPlays(s).length, 1);
  const b = mk([[[6, 6]], [[0, 1]]], [{ l: 2, r: 3 }]);
  assert.ok(!mustDraw(b) && mustPass(b));
});

test("blocked game detection and lowest pips wins", () => {
  const s = mk([[[6, 6], [5, 6]], [[0, 0], [1, 4]], [[4, 5]]], [{ l: 2, r: 3 }]);
  assert.ok(isBlocked(s));
  pass(s); pass(s);
  assert.equal(s.over, null);
  pass(s);
  assert.equal(s.over.reason, "blocked");
  assert.equal(s.over.winner, 1);
  assert.equal(s.over.points, 23 + 9);
  // tie for lowest: no one scores
  const t = mk([[[0, 1]], [[1, 0]]], [{ l: 3, r: 3 }]);
  pass(t); pass(t);
  assert.equal(t.over.winner, null);
  assert.equal(t.over.points, 0);
  assert.ok(!isBlocked(mk([[[3, 4]], [[0, 0]]], [{ l: 3, r: 3 }])));
});

test("domino scoring: opponents' pips go to the player who goes out", () => {
  const s = mk([[[3, 5]], [[6, 6], [1, 2]], [[0, 4]]], [{ l: 1, r: 3 }]);
  play(s, { i: 0, side: "R" });
  assert.deepEqual(s.over, { winner: 0, reason: "domino", points: 12 + 3 + 4, pips: [0, 15, 4] });
  assert.equal(handPips([[6, 6], [1, 2]]), 15);
  assert.equal(gameWinner([90, 101, 40], 100), 1);
  assert.equal(gameWinner([90, 99], 100), -1);
});

test("AI only returns legal plays, null when stuck; hard avoids opening a suit it lacks", () => {
  for (let seed = 1; seed < 40; seed++) {
    const s = newRound(3, mulberry32(seed), { starter: seed % 3 });
    play(s, legalPlays(s)[0]);
    for (const d of [0, 1, 2]) {
      const m = chooseMove(s, s.turn, d, mulberry32(seed));
      if (legalPlays(s).length) assert.ok(isLegal(s, s.turn, m)); else assert.equal(m, null);
    }
  }
  // heavy-tile preference
  const s = mk([[[6, 5], [5, 0]], [[1, 1]]], [{ l: 5, r: 5 }]);
  const m = chooseMove(s, 0, 1, () => 0.5);
  assert.equal(s.hands[0][m.i].join(), "6,5");
});

test("full simulated games terminate with a valid winner (all modes)", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const rng = mulberry32(seed);
    const n = 2 + (seed % 3), rules = seed % 2 ? "draw" : "block", target = 100;
    const scores = Array(n).fill(0);
    let starter = null, rounds = 0;
    while (gameWinner(scores, target) < 0) {
      const s = newRound(n, rng, { rules, starter });
      let steps = 0;
      while (!s.over) {
        assert.ok(++steps < 500, "round runs away");
        if (mustDraw(s)) draw(s);
        else if (mustPass(s)) pass(s);
        else play(s, chooseMove(s, s.turn, seed % 3, rng));
        assert.equal(s.hands.flat().length + s.stock.length + s.chain.length, 28);
      }
      if (s.over.winner != null) scores[s.over.winner] += s.over.points;
      starter = s.over.winner ?? (s.turn + 1) % n;
      assert.ok(++rounds < 200);
    }
    assert.ok(Math.max(...scores) >= target);
  }
});

test("chain layout: tiles never overlap and stay inside the box", () => {
  const rng = mulberry32(3);
  const s = newRound(2, rng, { rules: "draw", starter: 0 });
  const rect = { x: 0, y: 0, w: 700, h: 600 };
  while (!s.over) {
    if (mustDraw(s)) draw(s); else if (mustPass(s)) pass(s); else play(s, chooseMove(s, s.turn, 1, rng));
    const { L } = fitChain(s.chain, s.left, rect, 40);
    const ts = L.tiles;
    assert.equal(ts.length, s.chain.length);
    for (const t of ts) assert.ok(t.x - t.w / 2 >= -0.5 && t.x + t.w / 2 <= 700.5 && t.y - t.h / 2 >= -0.5 && t.y + t.h / 2 <= 600.5);
    for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
      const a = ts[i], b = ts[j];
      const ov = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2) > 0.5 && Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2) > 0.5;
      assert.ok(!ov, `tiles ${i} and ${j} overlap`);
    }
  }
  assert.ok(layoutChain([], 0, rect, 30).ghost.R);
});
