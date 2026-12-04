import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../lib/rng.js";
import { BAR, OFF, newPosition, sequences, nextMoves, singleMove, applyMove, pips, winnerOf, resultKind, chooseSequence, selfPlay, posKey, uniqueSequences, winChance } from "../logic/riverrun.js";

const empty = () => ({ pts: Array(24).fill(0), bar: [0, 0], off: [0, 0] });
const total = (s, p) => s.off[p] + s.bar[p] + s.pts.reduce((a, v) => a + (p === 0 ? Math.max(0, v) : Math.max(0, -v)), 0);

test("opening position: 15 checkers each, 167 pips", () => {
  const s = newPosition();
  assert.equal(total(s, 0), 15); assert.equal(total(s, 1), 15);
  assert.equal(pips(s, 0), 167); assert.equal(pips(s, 1), 167);
});

test("opening 3-1 has the classic point-making play and every sequence uses both dice", () => {
  const s = newPosition();
  const seqs = sequences(s, 0, [3, 1]);
  assert.ok(seqs.length > 5);
  assert.ok(seqs.every((q) => q.moves.length === 2));
  // 8/5 6/5 makes the five point (index 4)
  assert.ok(seqs.some((q) => q.state.pts[4] === 2));
});

test("doubles give four moves", () => {
  const seqs = sequences(newPosition(), 0, [6, 6]);
  assert.ok(seqs.every((q) => q.moves.length === 4));
  assert.ok(seqs.every((q) => q.moves.every((m) => m.die === 6)));
});

test("checkers on the bar must enter first; blocked entry points", () => {
  const s = empty();
  s.bar[0] = 1; s.pts[10] = 3; // a checker on the bar plus some others
  s.pts[20] = -2; s.pts[22] = -2; // blocks entry with 4 (→ idx 20) and 2 (→ idx 22)
  s.pts[0] = -11;
  assert.equal(singleMove(s, 0, 10, 3), null, "may not move other checkers while on the bar");
  assert.equal(singleMove(s, 0, BAR, 4), null, "blocked point");
  const m = singleMove(s, 0, BAR, 3);
  assert.deepEqual([m.to, m.hit], [21, false]);
  // roll 4-2: both entry points blocked → no legal move at all
  const none = sequences(s, 0, [4, 2]);
  assert.equal(none.length, 1); assert.equal(none[0].moves.length, 0);
  // roll 4-3: enter with the 3, then the 4 may be played by any checker
  const seq = sequences(s, 0, [4, 3]);
  assert.ok(seq.every((q) => q.moves[0].from === BAR && q.moves[0].die === 3 && q.moves.length === 2));
  // two on the bar, only one can enter: the rest of the roll is forfeited
  const t = { ...s, bar: [2, 0], pts: s.pts.slice() };
  const two = sequences(t, 0, [4, 3]);
  assert.ok(two.every((q) => q.moves.length === 1 && q.moves[0].from === BAR));
});

test("hitting a blot sends it to the bar", () => {
  const s = empty();
  s.pts[10] = 1; s.pts[7] = -1; s.pts[0] = -14; s.pts[23] = 14;
  const m = singleMove(s, 0, 10, 3);
  assert.ok(m.hit);
  const n = applyMove(s, 0, m);
  assert.equal(n.bar[1], 1); assert.equal(n.pts[7], 1);
  assert.equal(singleMove(n, 1, 15, 1), null, "player 1 must enter from the bar first");
  assert.ok(singleMove(n, 1, BAR, 1)); // enters on index 0 (its own 24-point)
});

test("bearing off: exact, higher die only from the highest point, not while outside", () => {
  const s = empty();
  s.pts[4] = 2; s.pts[1] = 3; s.off[0] = 10; s.pts[23] = -15; // p0 all home: 5-point ×2, 2-point ×3
  assert.equal(singleMove(s, 0, 4, 5).to, OFF, "exact bear-off");
  assert.equal(singleMove(s, 0, 4, 6).to, OFF, "higher die from the highest point");
  assert.equal(singleMove(s, 0, 1, 6), null, "higher die not allowed while checkers sit above");
  assert.equal(singleMove(s, 0, 1, 2).to, OFF);
  const out = { ...s, pts: s.pts.slice() };
  out.pts[7] = 1; out.pts[1] = 2; // one checker outside home
  assert.equal(singleMove(out, 0, 1, 2), null, "cannot bear off with a checker outside");
  assert.equal(singleMove(out, 0, 1, 1).to, 0);
});

test("must use both dice when possible", () => {
  // p0 checker on idx 10; 6 then 1 reaches idx 3, but 1-first lands on idx 9 which then
  // can't play the 6 (idx 3 fine). Make the 6-first path the only way to use both dice.
  const s = empty();
  s.pts[10] = 1; s.pts[23] = 14;
  s.pts[9] = -2;  // blocks the 1 from idx 10
  s.pts[0] = -13;
  // 23 has 14 checkers: 23-6=17 free, 23-1=22 free → both dice usable in many ways
  const seqs = sequences(s, 0, [6, 1]);
  assert.ok(seqs.every((q) => q.moves.length === 2));
  assert.ok(!seqs.some((q) => q.moves.some((m) => m.from === 10 && m.die === 1)));
});

test("if only one die can be played it must be the larger one", () => {
  const s = empty();
  // single p0 checker on idx 7; 7-5=2 open, 7-2=5 open; but afterwards nothing else fits
  s.pts[7] = 1; s.off[0] = 14;
  s.pts[5] = -2; // blocks 2 from 7
  s.pts[0] = -2; s.pts[3] = -2; // 2→0 blocked... after 5: at idx 2, then 2 → idx 0 blocked
  s.pts[23] = -9;
  // with dice [5, 2]: 5 lands on 2, then the 2 would go to 0 (blocked). 2 from 7 → 5 blocked.
  const seqs = sequences(s, 0, [2, 5]);
  assert.equal(seqs.length, 1);
  assert.deepEqual([seqs[0].moves.length, seqs[0].moves[0].die], [1, 5]);
  // larger-die rule: either die alone is playable, neither combination works → larger
  const t = empty();
  t.pts[8] = 1; t.off[0] = 14; t.pts[23] = -9;
  t.pts[2] = -2; // 8-6=2 blocked? make 6 open instead: block the follow-ups
  t.pts[2] = 0; t.pts[0] = -2; t.pts[1] = -2; t.pts[5] = -2; // 8-3=5 blocked
  // dice 6-1: 6 → idx 2, then 1 → idx 1 blocked; 1 → idx 7, then 6 → idx 1 blocked
  const u = sequences(t, 0, [1, 6]);
  assert.ok(u.length >= 1 && u.every((q) => q.moves.length === 1 && q.moves[0].die === 6));
});

test("nextMoves follows the played prefix, so any order works", () => {
  const s = newPosition();
  const seqs = sequences(s, 0, [6, 1]);
  const first = nextMoves(seqs, []);
  assert.ok(first.some((m) => m.from === 12 && m.to === 6)); // 13/7
  assert.ok(first.some((m) => m.from === 23 && m.to === 22)); // 24/23
  assert.ok(!first.some((m) => m.from === 12 && m.to === 11), "13/12 is blocked by the opponent");
  const m = first.find((x) => x.from === 23 && x.to === 22);
  const second = nextMoves(seqs, [m]);
  assert.ok(second.every((x) => x.die === 6));
});

test("win, gammon and backgammon detection", () => {
  const s = empty();
  s.off[0] = 15; s.off[1] = 3; s.pts[20] = -12;
  assert.equal(winnerOf(s), 0); assert.equal(resultKind(s, 0), 1);
  s.off[1] = 0; s.pts[20] = -15;
  assert.equal(resultKind(s, 0), 2, "gammon");
  s.pts[20] = -14; s.pts[2] = -1; // a loser checker in the winner's home board
  assert.equal(resultKind(s, 0), 3, "backgammon");
  s.pts[2] = 0; s.pts[20] = -14; s.bar[1] = 1;
  assert.equal(resultKind(s, 0), 3, "backgammon (on the bar)");
  assert.equal(winnerOf(newPosition()), -1);
});

test("AI always returns one of the legal sequences", () => {
  const rng = mulberry32(7);
  let s = newPosition(), p = 0;
  for (let turn = 0; turn < 120 && winnerOf(s) < 0; turn++) {
    const dice = [1 + rng.int(6), 1 + rng.int(6)];
    const legal = new Set(sequences(s, p, dice).map((q) => posKey(q.state)));
    for (const lvl of [0, 1, 2]) {
      const q = chooseSequence(s, p, dice, lvl, rng, 40);
      assert.ok(legal.has(posKey(q.state)), `level ${lvl} illegal`);
    }
    s = chooseSequence(s, p, dice, 1, rng, 40).state; p = 1 - p;
    assert.equal(total(s, 0), 15); assert.equal(total(s, 1), 15);
  }
});

test("full self-play games finish with a valid winner; stronger AI wins more", () => {
  const rng = mulberry32(2024);
  let hardWins = 0, games = 0, kinds = new Set();
  for (let i = 0; i < 16; i++) {
    const r = selfPlay(rng, i % 2 ? [2, 0] : [0, 2]);
    assert.ok(r.winner === 0 || r.winner === 1, "game finished");
    kinds.add(r.kind);
    games++;
    if (r.winner === (i % 2 ? 0 : 1)) hardWins++;
  }
  assert.ok(hardWins / games > 0.55, `hard won ${hardWins}/${games}`);
  assert.ok(kinds.has(1));
});

test("unique sequences and win chance are sane", () => {
  const s = newPosition();
  const u = uniqueSequences(sequences(s, 0, [4, 2]));
  assert.equal(new Set(u.map((q) => posKey(q.state))).size, u.length);
  const c = winChance(s, 0);
  assert.ok(c > 0.35 && c < 0.65);
});
