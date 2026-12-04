import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame, play, legalMoves, lineWinner, smallWinner, bestMove, clone } from "../logic/ttt.js";

test("small board win detection", () => {
  const cells = Array(81).fill(0);
  cells[0] = cells[4] = cells[8] = 1; // diagonal in board 0
  assert.equal(smallWinner(cells, 0), 1);
  cells[9 + 2] = cells[9 + 5] = cells[9 + 8] = 2; // column in board 1
  assert.equal(smallWinner(cells, 1), 2);
  assert.equal(lineWinner([1, 2, 1, 1, 2, 2, 2, 1, 1]), 3); // full, no line = draw
  assert.equal(lineWinner([1, 2, 0, 0, 0, 0, 0, 0, 0]), 0);
});

test("send rule: next board matches cell played; first move anywhere", () => {
  const s = newGame();
  assert.equal(legalMoves(s).length, 81);
  assert.ok(play(s, 0 * 9 + 4)); // board 0, cell 4 → opponent must play in board 4
  assert.equal(s.next, 4);
  assert.ok(legalMoves(s).every((m) => Math.floor(m / 9) === 4));
  assert.equal(play(s, 3 * 9 + 0), false); // illegal: wrong board
});

test("free move when target board is finished", () => {
  const s = newGame();
  s.small[4] = 1; // board 4 already won
  s.turn = 2;
  s.cells[0] = 0;
  play(s, 0 * 9 + 5); // send to board 5 (open)
  assert.equal(s.next, 5);
  const t = newGame();
  t.small[4] = 2;
  play(t, 1 * 9 + 4); // target 4 is finished → anywhere
  assert.equal(t.next, -1);
  assert.ok(legalMoves(t).some((m) => Math.floor(m / 9) === 7));
  assert.ok(!legalMoves(t).some((m) => Math.floor(m / 9) === 4));
});

test("big board win and draw", () => {
  const s = newGame();
  s.small = [1, 1, 0, 0, 0, 0, 0, 0, 0];
  // X completes board 2 with a row
  s.cells[18] = 1; s.cells[19] = 1; s.next = 2; s.turn = 1;
  play(s, 20);
  assert.equal(s.small[2], 1);
  assert.equal(s.winner, 1);
  const d = newGame();
  d.small = [1, 2, 1, 1, 2, 2, 2, 1, 3];
  d.cells[8 * 9] = 0; // irrelevant; recompute through a move is not possible, check lineWinner
  assert.equal(lineWinner(d.small), 3);
});

test("AI takes an immediate overall win", () => {
  const s = newGame();
  s.small = [2, 2, 0, 0, 0, 0, 0, 0, 0];
  s.cells[18] = 2; s.cells[19] = 2; s.next = 2; s.turn = 2;
  assert.equal(bestMove(clone(s), { ms: 30 }), 20);
});
