import { test } from "node:test";
import assert from "node:assert/strict";
import { newBoard, drop, winner, bestMove, COLS, ROWS } from "../logic/connect4.js";

test("horizontal, vertical and diagonal wins", () => {
  let b = newBoard();
  for (const c of [0, 1, 2, 3]) drop(b, c, 1);
  assert.equal(winner(b).player, 1);
  b = newBoard();
  for (let i = 0; i < 4; i++) drop(b, 5, 2);
  assert.equal(winner(b).player, 2);
  b = newBoard(); // rising diagonal for 1
  drop(b, 0, 1); drop(b, 1, 2); drop(b, 1, 1); drop(b, 2, 2); drop(b, 2, 2); drop(b, 2, 1);
  drop(b, 3, 2); drop(b, 3, 2); drop(b, 3, 2); drop(b, 3, 1);
  assert.equal(winner(b).player, 1);
  assert.equal(winner(b).cells.length, 4);
});

test("no winner on an empty board; full board without lines is a draw", () => {
  assert.equal(winner(newBoard()), null);
  const b = newBoard();
  // vertical pairs, alternating by column: no four in any direction
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) b[c][r] = ((Math.floor(r / 2) + c) % 2) + 1;
  assert.deepEqual(winner(b), { draw: true });
});

test("AI blocks an immediate threat and takes an immediate win", () => {
  const b = newBoard();
  drop(b, 0, 1); drop(b, 1, 1); drop(b, 2, 1); // 1 threatens column 3
  drop(b, 6, 2); drop(b, 6, 2);
  assert.equal(bestMove(b, 2, 4), 3);
  const w = newBoard();
  drop(w, 4, 2); drop(w, 4, 2); drop(w, 4, 2);
  drop(w, 0, 1); drop(w, 1, 1);
  assert.equal(bestMove(w, 2, 4), 4);
});
