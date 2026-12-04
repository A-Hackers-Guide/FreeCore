import { test } from "node:test";
import assert from "node:assert/strict";
import { newBoard, sow, legal, winner, bestMove } from "../logic/mancala.js";

test("opening: pit 2 ends in store → extra turn", () => {
  const r = sow(newBoard(), 0, 2); // 4 seeds: 3,4,5,store
  assert.deepEqual(r.path, [3, 4, 5, 6]);
  assert.equal(r.next, 0);
  assert.equal(r.board[6], 1);
});

test("sowing skips the opponent's store", () => {
  const b = Array(14).fill(0); b[5] = 9; b[8] = 1;
  const r = sow(b, 0, 5);
  assert.ok(!r.path.includes(13));
  assert.equal(r.board[13], 0);
});

test("capture: last seed in own empty pit takes the opposite pit", () => {
  const b = Array(14).fill(0); b[0] = 1; b[1] = 0; b[11] = 5; b[9] = 2;
  const r = sow(b, 0, 0);
  assert.ok(r.capture);
  assert.equal(r.board[6], 6);
  assert.equal(r.board[1], 0);
  assert.equal(r.board[11], 0);
  assert.equal(r.next, 1);
});

test("end sweep: empty side ends the game and remaining seeds go home", () => {
  const b = Array(14).fill(0); b[5] = 1; b[6] = 20; b[7] = 3; b[12] = 2; b[13] = 10;
  const r = sow(b, 0, 5); // last seed into store, player 0 side now empty
  assert.ok(r.over);
  assert.equal(r.board[13], 15);
  assert.equal(r.board[6], 21);
  assert.equal(winner(r.board), 0);
  assert.equal(legal(r.board, 1).length, 0);
});

test("AI prefers a capture", () => {
  const b = Array(14).fill(0); b[0] = 1; b[11] = 8; b[4] = 1; b[9] = 1; b[10] = 1;
  assert.equal(bestMove(b, 0, 2, () => 0), 0);
});
