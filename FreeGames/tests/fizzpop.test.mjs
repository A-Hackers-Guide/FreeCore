import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../lib/rng.js";
import { COLS, ROWS, DEATH, makeGrid, neighbors, cellXY, snapCell, matchGroup, floating, resolve, traceShot, fillField, colorsLeft, isLost, popScore, dropScore, rowLen, count } from "../logic/fizzpop.js";

const R = 20;

test("hex neighbours are mutual and at touching distance", () => {
  for (let r = 0; r < 6; r++) for (let c = 0; c < rowLen(r); c++) {
    const nb = neighbors(r, c);
    assert.ok(nb.length >= 2 && nb.length <= 6);
    const [x, y] = cellXY(r, c, R);
    for (const [a, b] of nb) {
      assert.ok(neighbors(a, b).some(([p, q]) => p === r && q === c), "mutual");
      const [x2, y2] = cellXY(a, b, R);
      assert.ok(Math.abs(Math.hypot(x2 - x, y2 - y) - 2 * R) < 1e-6, "touching");
    }
  }
  assert.equal(neighbors(2, 5).length, 6);
});

test("snap picks the nearest attached empty cell", () => {
  const g = makeGrid();
  g[0][3] = 1;
  const [x, y] = cellXY(1, 3, R);
  assert.deepEqual(snapCell(g, x + 2, y + 1, R), [1, 3]);
  // floating spot far from everything isn't allowed
  const [fx, fy] = cellXY(5, 5, R);
  assert.equal(snapCell(g, fx, fy, R), null);
  // ceiling row always allowed
  const [cx, cy] = cellXY(0, 8, R);
  assert.deepEqual(snapCell(g, cx, cy, R), [0, 8]);
  // respects ceiling drop
  const [dx, dy] = cellXY(0, 8, R, 2);
  assert.deepEqual(snapCell(g, dx, dy, R, 2), [0, 8]);
});

test("match flood fill and popping 3+", () => {
  const g = makeGrid();
  g[0][0] = 2; g[0][1] = 2; g[1][0] = 2; g[0][2] = 1;
  assert.equal(matchGroup(g, 0, 0).length, 3);
  const r = resolve(g, 1, 1, 1); // only two 1s → no pop
  assert.equal(r.popped.length, 0);
  assert.equal(g[1][1], 1);
  const g2 = makeGrid();
  g2[0][0] = 2; g2[0][1] = 2;
  const r2 = resolve(g2, 1, 0, 2);
  assert.equal(r2.popped.length, 3);
  assert.equal(count(g2), 0);
  assert.equal(r2.score, popScore(3));
});

test("floating clusters drop after a pop", () => {
  const g = makeGrid();
  g[0][4] = 0; g[0][5] = 0;          // pair of 0s at the ceiling
  g[1][4] = 3; g[2][4] = 3; g[2][5] = 3; // 3s hang below via (1,4)
  assert.deepEqual(floating(g), []);
  const r = resolve(g, 1, 3, 0); // (1,3) touches (0,4)? odd row: (1,3) neighbours (0,3),(0,4)
  assert.equal(r.popped.length, 3);
  assert.equal(r.dropped.length, 3, "the 3s fall");
  assert.equal(r.score, popScore(3) + dropScore(3));
  assert.equal(count(g), 0);
});

test("shot traces straight up into the ceiling, and banks off walls", () => {
  const g = makeGrid();
  const FW = COLS * 2 * R;
  const s = traceShot(g, FW / 2, 600, 0, R);
  assert.equal(s.points.length, 2);
  assert.equal(s.cell[0], 0);
  const b = traceShot(g, FW / 2, 600, -0.6, R);
  assert.ok(b.points.length >= 3, "banked off the left wall");
  assert.ok(Math.abs(b.points[1][0] - R) < 1e-6);
  // a shot into a bubble snaps next to it
  g[0][5] = 1;
  const [bx] = cellXY(0, 5, R);
  const h = traceShot(g, bx, 600, 0, R);
  assert.equal(h.cell[0], 1);
  assert.ok(neighbors(h.cell[0], h.cell[1]).some(([p, q]) => p === 0 && q === 5));
});

test("field generation, colours left and losing line", () => {
  const g = fillField(mulberry32(3), 6, 5);
  assert.equal(count(g), 6 * 11 - 3);
  assert.ok(colorsLeft(g).every((c) => c >= 0 && c < 5));
  assert.equal(isLost(g, 0), false);
  assert.equal(isLost(g, DEATH - 5), true, "lowest row 5 + drop reaches the line");
  assert.ok(ROWS > DEATH);
});

test("scoring grows with bigger drops", () => {
  assert.equal(popScore(2), 0);
  assert.ok(popScore(5) > popScore(3));
  assert.ok(dropScore(10) > 10 * dropScore(1));
});
