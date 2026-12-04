import test from "node:test";
import assert from "node:assert/strict";
import { newBoard, legalMoves, applyMove, flips, count, nextTurn, bestMove } from "../logic/reversi.js";

test("opening: 4 legal moves for dark", () => { assert.deepEqual(legalMoves(newBoard(), 1), [19, 26, 37, 44]); });
test("a move flips the sandwiched disc", () => {
  const b = applyMove(newBoard(), 1, 19);
  assert.equal(b[27], 1); assert.deepEqual(count(b), [4, 1]);
  assert.equal(applyMove(newBoard(), 1, 0), null);
});
test("flips in several directions at once", () => {
  const b = Array(64).fill(0);
  b[0] = 1; b[9] = 2; b[2] = 1; b[10] = 2; b[16] = 1; b[17] = 2; // target 18 flips diagonal-free lines
  assert.deepEqual(flips(b, 1, 18).sort((a, c) => a - c), [9, 10, 17]);
});
test("pass and game end", () => {
  const b = Array(64).fill(1); b[63] = 0; b[62] = 2;
  // light has a move at 63? 62 is light, 61 dark... light at 63 needs a dark run ending in light: no.
  const t = nextTurn(b, 2);
  assert.equal(t.over, false); assert.equal(t.turn, 1); // dark can play 63 flanking 62
  const full = Array(64).fill(1); full[0] = 2;
  const end = nextTurn(full, 1);
  assert.equal(end.over, true); assert.equal(end.winner, 1); assert.deepEqual(end.counts, [63, 1]);
});
test("AI grabs a corner", () => {
  const b = Array(64).fill(0);
  b[9] = 2; b[18] = 1; b[27] = 2; b[36] = 1; b[20] = 2;
  assert.equal(bestMove(b, 1, 3), 0);
});
