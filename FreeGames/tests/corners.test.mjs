import test from "node:test";
import assert from "node:assert/strict";
import { N, HOME, TARGET, inCamp, inTarget, newBoard, destinations, moves, apply, winner, bestMove, validBoard, progress, MAX_PLIES } from "../logic/corners.js";
import { mulberry32 } from "../lib/rng.js";

const at = (r, c) => r * N + c;
const empty = () => new Array(N * N).fill(-1);

test("camps: ten squares in opposite corners", () => {
  assert.equal(HOME[0].length, 10);
  assert.equal(HOME[1].length, 10);
  assert.ok(inCamp(0, at(0, 0)) && inCamp(0, at(3, 0)) && !inCamp(0, at(2, 2)));
  assert.ok(inCamp(1, at(7, 7)) && inCamp(1, at(4, 7)));
  assert.deepEqual(TARGET[0], HOME[1]);
  const b = newBoard();
  assert.ok(validBoard(b));
});

test("steps go to any of the eight neighbours", () => {
  const b = empty(); b[at(4, 4)] = 0;
  assert.equal(destinations(b, at(4, 4)).size, 8);
  b[at(0, 0)] = 1;
  assert.equal(destinations(b, at(0, 0)).size, 3, "corner");
});

test("jumps chain over single pieces of either colour, straight and diagonal", () => {
  const b = empty();
  b[at(4, 0)] = 0; b[at(4, 1)] = 1; b[at(3, 3)] = 0; b[at(1, 3)] = 1;
  const d = destinations(b, at(4, 0));
  assert.deepEqual(d.get(at(4, 2)), [at(4, 0), at(4, 2)], "one jump");
  assert.deepEqual(d.get(at(2, 4)), [at(4, 0), at(4, 2), at(2, 4)], "then a diagonal jump");
  assert.equal(d.get(at(0, 2)).length, 4, "three jumps in a row");
  assert.ok(!d.has(at(4, 3)) || d.get(at(4, 3)).length === 3, "no step after a jump");
  b[at(4, 2)] = 1;
  assert.ok(!destinations(b, at(4, 0)).has(at(4, 2)), "can't land on a piece");
});

test("a piece in the far camp can't leave it", () => {
  const b = empty(); const i = TARGET[0][0]; // a square in the bottom-right camp
  b[i] = 0;
  for (const to of destinations(b, i).keys()) assert.ok(inTarget(0, to), "stays inside");
  b[at(7, 7)] = -1;
});

test("winning: far camp full with at least one of your pieces", () => {
  const b = empty();
  for (const i of TARGET[0]) b[i] = 0;
  assert.equal(winner(b), 0);
  const c = empty();
  TARGET[0].forEach((i, k) => (c[i] = k === 0 ? 0 : 1)); // the opponent never left home: still a win
  assert.equal(winner(c), 0);
  assert.equal(winner(newBoard()), -1);
});

test("computer players race across and somebody wins", () => {
  for (const [a, bL] of [[0, 1], [1, 2], [2, 2]]) {
    const rng = mulberry32(a * 10 + bL);
    let b = newBoard(), p = 0, last = [null, null], plies = 0;
    while (winner(b) < 0 && plies < MAX_PLIES) {
      const m = bestMove(b, p, p === 0 ? a : bL, rng, last[p]);
      assert.ok(m, "always a move");
      assert.ok(moves(b, p).some((x) => x.from === m.from && x.to === m.to), "legal");
      b = apply(b, m); last[p] = m; p = 1 - p; plies++;
    }
    assert.ok(winner(b) >= 0, `L${a} v L${bL} finished in ${plies}`);
    assert.ok(validBoard(b));
  }
});

test("harder computers win more often", () => {
  let hard = 0;
  for (let g = 0; g < 8; g++) {
    const rng = mulberry32(500 + g);
    let b = newBoard(), p = g % 2, last = [null, null];
    for (let k = 0; k < MAX_PLIES && winner(b) < 0; k++) { const m = bestMove(b, p, p === 0 ? 2 : 0, rng, last[p]); b = apply(b, m); last[p] = m; p = 1 - p; }
    if (winner(b) === 0) hard++;
  }
  assert.ok(hard >= 6, `hard won ${hard}/8 against easy`);
  assert.ok(progress(newBoard(), 0) > 0);
});
