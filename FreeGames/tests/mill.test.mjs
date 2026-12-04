import { test } from "node:test";
import assert from "node:assert/strict";
import { N, ADJ, MILLS, GRID, newGame, legalMoves, apply, winner, removable, inMill, formsMill, aiMove, isLegal, phaseOf, total, steps, DRAW_AFTER } from "../logic/mill.js";
import { mulberry32 } from "../lib/rng.js";

const withBoard = (stones, { turn = 1, hand = [0, 0, 0], quiet = 0 } = {}) => {
  const s = newGame(); s.turn = turn; s.hand = hand; s.quiet = quiet;
  for (const [p, list] of Object.entries(stones)) for (const i of list) s.board[i] = Number(p);
  return s;
};

test("adjacency graph: 24 points, 32 edges, symmetric, straight neighbours only", () => {
  let deg = 0;
  for (let i = 0; i < N; i++) {
    for (const j of ADJ[i]) {
      assert.ok(ADJ[j].includes(i), `${i}-${j} symmetric`);
      const [x1, y1] = GRID[i], [x2, y2] = GRID[j];
      assert.ok(x1 === x2 || y1 === y2, "neighbours share a row or column");
    }
    deg += ADJ[i].length;
    assert.ok([2, 3, 4].includes(ADJ[i].length));
  }
  assert.equal(deg / 2, 32);
  assert.equal(ADJ[9].length, 4); // middle ring mid-side is a crossroads
  assert.equal(new Set(GRID.map((p) => p.join())).size, 24);
});

test("16 mills, each a straight line of three adjacent points", () => {
  assert.equal(MILLS.length, 16);
  for (const [a, b, c] of MILLS) { assert.ok(ADJ[a].includes(b) && ADJ[b].includes(c)); const xs = [a, b, c].map((i) => GRID[i]); assert.ok(xs.every((p) => p[0] === xs[0][0]) || xs.every((p) => p[1] === xs[0][1])); }
});

test("mill detection and formsMill", () => {
  const s = withBoard({ 1: [0, 1, 2], 2: [9] });
  assert.ok(inMill(s.board, 0)); assert.ok(inMill(s.board, 2)); assert.ok(!inMill(s.board, 9));
  const t = withBoard({ 1: [1, 17] });
  assert.ok(formsMill(t.board, -1, 9, 1));
  assert.ok(!formsMill(t.board, 17, 9, 1)); // the stone leaving can't count
});

test("removal: stones in mills are protected unless all are", () => {
  const s = withBoard({ 2: [0, 1, 2, 12] });
  assert.deepEqual(removable(s.board, 2), [12]);
  const t = withBoard({ 2: [0, 1, 2] });
  assert.deepEqual(removable(t.board, 2), [0, 1, 2]);
  // placing into a mill generates one move per removable enemy stone
  const u = withBoard({ 1: [0, 1], 2: [8, 9, 10, 20] }, { hand: [0, 5, 5] });
  const ms = legalMoves(u).filter((m) => m.to === 2);
  assert.deepEqual(ms.map((m) => m.remove).sort((a, b) => a - b), [20]);
});

test("phase transitions: place → move → fly", () => {
  let s = newGame();
  const rng = mulberry32(5);
  for (let i = 0; i < 18; i++) { assert.equal(phaseOf(s), "place"); const ms = legalMoves(s); s = apply(s, ms[Math.floor(rng() * ms.length)]); if (winner(s)) break; }
  assert.equal(s.hand[1] + s.hand[2], 0);
  if (!winner(s)) { assert.ok(["move", "fly"].includes(phaseOf(s))); assert.ok(legalMoves(s).every((m) => m.from >= 0 && (phaseOf(s) === "fly" || ADJ[m.from].includes(m.to)))); }
  const f = withBoard({ 1: [0, 12, 22], 2: [3, 5, 7, 9] });
  assert.equal(phaseOf(f), "fly");
  assert.equal(steps(f).length, 3 * (24 - 7));
});

test("win / lose / draw", () => {
  // two stones left after placing → lose
  assert.equal(winner(withBoard({ 1: [0, 1, 2], 2: [10, 11] })), 1);
  const b2 = withBoard({ 1: [0, 2, 4], 2: [1, 3, 7, 5, 9] });
  // 0: nbrs 1,7 (enemy); 2: nbrs 1,3; 4: nbrs 3,5 → no moves (and 3 stones = fly!)
  assert.equal(winner(b2), 0, "three stones can fly, so not blocked");
  const b3 = withBoard({ 1: [0, 2, 4, 6], 2: [1, 3, 5, 7, 12] });
  assert.equal(winner(b3), 2);
  // capture down to two stones ends the game
  const c2 = withBoard({ 1: [0, 1, 3], 2: [10, 12, 14] });
  const m2 = legalMoves(c2).find((m) => m.from === 3 && m.to === 2);
  assert.ok(m2 && m2.remove >= 0);
  assert.equal(winner(apply(c2, m2)), 1);
  // quiet moves → draw
  assert.equal(winner(withBoard({ 1: [0, 4, 9, 20], 2: [2, 6, 13, 18] }, { quiet: DRAW_AFTER })), 3);
});

test("AI returns legal moves and takes a free mill", () => {
  const s = withBoard({ 1: [8, 9], 2: [0, 4, 15] }, { turn: 1, hand: [0, 4, 4] });
  for (const lv of [0, 1, 2]) { const m = aiMove(s, lv, mulberry32(lv)); assert.ok(isLegal(s, m)); }
  // a mill that wins the game is always found
  const w = withBoard({ 1: [8, 9, 11, 22], 2: [0, 4, 20] });
  for (const lv of [1, 2]) { const m = aiMove(w, lv, mulberry32(lv)); assert.equal(m.to, 10); assert.ok(m.remove >= 0); assert.equal(winner(apply(w, m)), 1); }
  // block the opponent's open two when no mill of our own
  const t = withBoard({ 2: [16, 17], 1: [0] }, { turn: 1, hand: [0, 7, 7] });
  assert.equal(aiMove(t, 2, mulberry32(1)).to, 18);
});

test("AI vs AI games finish legally", () => {
  for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
    let s = newGame(); const rng = mulberry32(a * 7 + b);
    let n = 0;
    while (!winner(s) && n++ < 400) { const m = aiMove(s, s.turn === 1 ? a : b, rng, { budget: 4000 }); assert.ok(isLegal(s, m)); s = apply(s, m); }
    assert.ok(winner(s), "game ended");
    assert.ok(total(s, 1) >= 2 && total(s, 2) >= 2);
  }
});
