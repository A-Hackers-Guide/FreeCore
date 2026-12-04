import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../logic/lantern.js";
import { mulberry32 } from "../lib/rng.js";

const n = 15, at = (r, c) => r * n + c;
const put = (cells, p, b = L.newBoard(n)) => { for (const [r, c] of cells) b[at(r, c)] = p; return b; };

test("five in a row across, down and on both slants", () => {
  for (const line of [
    [[7, 3], [7, 4], [7, 5], [7, 6], [7, 7]],
    [[2, 9], [3, 9], [4, 9], [5, 9], [6, 9]],
    [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4]],
    [[10, 14], [11, 13], [12, 12], [13, 11], [14, 10]],
  ]) {
    const b = put(line, 1);
    const l = L.lineAt(b, n, at(...line[2]));
    assert.equal(l.length, 5);
    assert.equal(L.winner(b, n).player, 1);
  }
  const four = put([[7, 3], [7, 4], [7, 5], [7, 6]], 2);
  assert.equal(L.lineAt(four, n, at(7, 4)), null);
  assert.equal(L.winner(four, n), null);
  // broken by an enemy stone
  const broken = put([[7, 3], [7, 4], [7, 6], [7, 7], [7, 8]], 1); broken[at(7, 5)] = 2;
  assert.equal(L.winner(broken, n), null);
});

test("exactly-five rule: six in a row doesn't win, five does", () => {
  const six = put([[5, 2], [5, 3], [5, 4], [5, 5], [5, 6], [5, 7]], 1);
  assert.ok(L.lineAt(six, n, at(5, 4), false));
  assert.equal(L.lineAt(six, n, at(5, 4), true), null);
  assert.equal(L.winsAt(put([[5, 2], [5, 3], [5, 5], [5, 6], [5, 7]], 1), n, at(5, 4), 1, true), false, "completing an overline");
  assert.equal(L.winsAt(put([[5, 2], [5, 3], [5, 5], [5, 6]], 1), n, at(5, 4), 1, true), true);
});

test("replay alternates players and rejects corrupt saves", () => {
  const r = L.replay(n, [at(7, 7), at(7, 8), at(8, 8)]);
  assert.equal(r.board[at(7, 7)], 1); assert.equal(r.board[at(7, 8)], 2); assert.equal(r.turn, 2);
  assert.throws(() => L.replay(n, [at(7, 7), at(7, 7)]));
  assert.throws(() => L.replay(n, [999]));
  assert.throws(() => L.replay(n, ["x"]));
  const win = L.replay(n, [at(0, 0), at(5, 0), at(0, 1), at(5, 1), at(0, 2), at(5, 2), at(0, 3), at(5, 3), at(0, 4)]);
  assert.equal(win.result.player, 1);
  assert.throws(() => L.replay(n, [at(0, 0), at(5, 0), at(0, 1), at(5, 1), at(0, 2), at(5, 2), at(0, 3), at(5, 3), at(0, 4), at(9, 9)]), "no moves after a win");
});

test("winning cells find both ends of an open four", () => {
  const b = put([[7, 5], [7, 6], [7, 7], [7, 8]], 1);
  assert.deepEqual(L.winningCells(b, n, 1).sort((a, x) => a - x), [at(7, 4), at(7, 9)]);
});

test("AI wins at once when it can, at every level", () => {
  const b = put([[3, 3], [4, 4], [5, 5], [6, 6]], 2);
  put([[0, 9], [1, 9], [2, 9]], 1, b);
  b[at(2, 2)] = 1; // one end blocked
  for (const lv of [0, 1, 2]) assert.equal(L.bestMove(b, n, 2, lv, mulberry32(lv)), at(7, 7));
});

test("AI blocks an immediate loss and an open three", () => {
  const b = put([[7, 3], [7, 4], [7, 5], [7, 6]], 1); b[at(7, 2)] = 2;
  for (const lv of [0, 1, 2]) assert.equal(L.bestMove(b, n, 2, lv, mulberry32(9)), at(7, 7));
  const c = put([[7, 5], [7, 6], [7, 7]], 1); c[at(3, 3)] = 2;
  for (const lv of [1, 2]) { const m = L.bestMove(c, n, 2, lv, mulberry32(4)); assert.ok([at(7, 4), at(7, 8), at(7, 3), at(7, 9)].includes(m), "level " + lv + " picked " + m); }
});

test("first move goes in the middle; Hard beats Easy", () => {
  assert.equal(L.bestMove(L.newBoard(n), n, 1, 2), at(7, 7));
  let hardWins = 0;
  for (let g = 0; g < 6; g++) {
    const rng = mulberry32(100 + g), b = L.newBoard(n);
    let p = 1, res = null;
    for (let k = 0; k < 225 && !res; k++) { const i = L.bestMove(b, n, p, p === 1 ? 0 : 2, rng); b[i] = p; if (L.lineAt(b, n, i)) res = p; p = 3 - p; }
    if (res === 2) hardWins++;
  }
  assert.ok(hardWins >= 5, "hard won " + hardWins + "/6");
});

test("workerApi returns a legal empty cell quickly", () => {
  const b = L.replay(n, [at(7, 7), at(7, 8), at(8, 8), at(6, 6)]).board;
  const t0 = Date.now();
  const m = L.workerApi.bestMove(b, n, 1, 2, 42, { exact: true });
  assert.ok(Date.now() - t0 < 2000);
  assert.ok(Number.isInteger(m) && m >= 0 && m < n * n && !b[m]);
});
