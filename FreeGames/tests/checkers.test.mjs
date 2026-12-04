import test from "node:test";
import assert from "node:assert/strict";
import { newBoard, newGame, legalMoves, applyMove, play, status, bestMove, DRAW_PLIES } from "../logic/checkers.js";
const at = (r, c) => r * 8 + c;
const empty = () => Array(64).fill(0);

test("opening position: 12 pieces each, 7 moves", () => {
  const b = newBoard();
  assert.equal(b.filter((v) => v === 1).length, 12); assert.equal(b.filter((v) => v === 2).length, 12);
  assert.equal(legalMoves(b, 1).length, 7); assert.equal(legalMoves(b, 2).length, 7);
});
test("captures are compulsory", () => {
  const b = empty(); b[at(5, 2)] = 1; b[at(4, 3)] = 2; b[at(5, 6)] = 1;
  const m = legalMoves(b, 1);
  assert.equal(m.length, 1); assert.deepEqual(m[0].path, [at(5, 2), at(3, 4)]); assert.deepEqual(m[0].caps, [at(4, 3)]);
});
test("multi-jump continues and removes both pieces", () => {
  const b = empty(); b[at(6, 1)] = 1; b[at(5, 2)] = 2; b[at(3, 4)] = 2;
  const m = legalMoves(b, 1);
  assert.equal(m.length, 1); assert.deepEqual(m[0].path, [at(6, 1), at(4, 3), at(2, 5)]);
  const nb = applyMove(b, m[0]);
  assert.equal(nb[at(5, 2)], 0); assert.equal(nb[at(3, 4)], 0); assert.equal(nb[at(2, 5)], 1);
});
test("crowning ends the jump; kings move backwards", () => {
  const b = empty(); b[at(2, 1)] = 1; b[at(1, 2)] = 2; b[at(1, 4)] = 2;
  const m = legalMoves(b, 1);
  assert.deepEqual(m[0].path, [at(2, 1), at(0, 3)]); // could continue as a king, but crowning stops it
  const nb = applyMove(b, m[0]);
  assert.equal(nb[at(0, 3)], 3);
  const k = empty(); k[at(3, 3)] = 3;
  assert.equal(legalMoves(k, 1).length, 4);
});
test("no pieces / no moves loses; quiet moves draw", () => {
  const b = empty(); b[at(3, 3)] = 1;
  assert.deepEqual([status({ board: b, turn: 2, quiet: 0 }).over, status({ board: b, turn: 2, quiet: 0 }).winner], [true, 1]);
  const k = empty(); k[at(3, 3)] = 3; k[at(7, 0)] = 4;
  assert.equal(status({ board: k, turn: 1, quiet: DRAW_PLIES }).winner, 0);
  const g = play({ board: k, turn: 1, quiet: 5 }, legalMoves(k, 1)[0]);
  assert.equal(g.quiet, 6); assert.equal(g.turn, 2);
});
test("AI takes a double jump", () => {
  const b = empty(); b[at(6, 1)] = 1; b[at(5, 2)] = 2; b[at(3, 4)] = 2; b[at(0, 7)] = 2; b[at(7, 6)] = 1;
  const m = bestMove(b, 1, 4);
  assert.equal(m.caps.length, 2);
  assert.ok(newGame().board);
});
