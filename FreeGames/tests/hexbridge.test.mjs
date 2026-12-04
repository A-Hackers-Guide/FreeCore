import { test } from "node:test";
import assert from "node:assert/strict";
import { newBoard, winner, bestMove, replay, SWAP, canSwap, bridgeReply, neighbors, wantSwap } from "../logic/hexbridge.js";
import { mulberry32 } from "../lib/rng.js";

test("neighbours: corners have 2 or 3, inner cells 6", () => {
  const nb = neighbors(5);
  assert.equal(nb[0].length, 2);
  assert.equal(nb[4].length, 3);
  assert.equal(nb[12].length, 6);
});

test("top-bottom chain wins for player 1, left-right for player 2", () => {
  const n = 5;
  let b = newBoard(n);
  for (let r = 0; r < n; r++) b[r * n + 2] = 1;
  let w = winner(b, n);
  assert.equal(w.player, 1);
  assert.equal(w.chain.length, 5);
  b = newBoard(n);
  // zig-zag along a row and the next one using the (r+1, c-1) link
  for (let c = 0; c < n; c++) b[2 * n + c] = 2;
  assert.equal(winner(b, n).player, 2);
  b = newBoard(n);
  b[0 * n + 4] = 1; b[1 * n + 3] = 1; b[2 * n + 2] = 1; b[3 * n + 1] = 1; // diagonal (r+1,c-1) links, one short
  assert.equal(winner(b, n), null);
  b[4 * n + 0] = 1;
  assert.equal(winner(b, n).player, 1);
  // (r+1, c+1) is NOT adjacent
  b = newBoard(n);
  for (let r = 0; r < n; r++) b[r * n + r] = 1;
  assert.equal(winner(b, n), null);
});

test("every full random board has exactly one winner", () => {
  const rng = mulberry32(7);
  for (const n of [3, 5, 7, 9, 11]) for (let k = 0; k < 60; k++) {
    const b = newBoard(n);
    for (let i = 0; i < n * n; i++) b[i] = rng() < 0.5 ? 1 : 2;
    const w = winner(b, n);
    assert.ok(w, "someone wins");
    // the other player must not also connect
    const other = 3 - w.player, b2 = b.map((v) => (v === w.player ? 0 : v));
    assert.equal(winner(b2, n)?.player === other, false);
  }
});

test("swap mirrors the opening stone and hands the turn back to player 1", () => {
  const n = 7;
  const { board, turn } = replay(n, [1 * n + 4, SWAP]);
  assert.equal(board[4 * n + 1], 2);
  assert.equal(board[1 * n + 4], 0);
  assert.equal(turn, 1);
  assert.equal(canSwap([3], true), true);
  assert.equal(canSwap([3], false), false);
  assert.equal(canSwap([3, 4], true), false);
  const c = newBoard(n); c[3 * n + 3] = 1;
  assert.equal(wantSwap(c, n), true);
  const e = newBoard(n); e[0] = 1;
  assert.equal(wantSwap(e, n), false);
});

test("bridge intrusion gets answered in the other link", () => {
  const n = 7, b = newBoard(n);
  // stones at (2,2) and (3,3)? not a bridge; use (2,3) and (4,2): common neighbours (3,2) and (3,3)
  b[2 * n + 3] = 2; b[4 * n + 2] = 2;
  b[3 * n + 2] = 1; // intrusion
  assert.equal(bridgeReply(b, n, 2, 3 * n + 2), 3 * n + 3);
});

test("AI always returns a legal empty cell, takes wins and blocks losses", () => {
  const rng = mulberry32(3);
  for (const level of [0, 1, 2]) {
    const n = 7, b = newBoard(n);
    let p = 1;
    for (let k = 0; k < 20; k++) {
      const m = bestMove(b, n, p, level, rng, { ms: 15 });
      assert.ok(m >= 0 && m < n * n && b[m] === 0);
      b[m] = p; p = 3 - p;
      if (winner(b, n)) break;
    }
  }
  const n = 5, b = newBoard(n);
  for (let r = 0; r < 4; r++) b[r * n + 1] = 1; // player 1 needs (4,1) or (4,0)
  const m = bestMove(b, n, 2, 1, rng, { ms: 20 });
  assert.ok(m === 4 * n + 1 || m === 4 * n + 0);
  const w = bestMove(b, n, 1, 2, rng, { ms: 20 });
  b[w] = 1;
  assert.equal(winner(b, n)?.player, 1);
});

test("AI vs AI games always finish with one winner", () => {
  const rng = mulberry32(11);
  for (let g = 0; g < 4; g++) {
    const n = 7, b = newBoard(n);
    let p = 1, w = null;
    while (!(w = winner(b, n))) { const m = bestMove(b, n, p, g % 3, rng, { ms: 5 }); b[m] = p; p = 3 - p; }
    assert.ok(w.player === 1 || w.player === 2);
  }
});
