import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../lib/rng.js";
import { newArena, step, turn, roundResult, floodSize, botDir, matchWinner, free, startSpots } from "../logic/trails.js";

const blank = (cols, rows, riders) => {
  const s = { cols, rows, grid: new Uint8Array(cols * rows), riders: riders.map((r, i) => ({ alive: true, id: i, len: 1, ...r })), steps: 0 };
  s.riders.forEach((r, i) => { s.grid[r.y * cols + r.x] = i + 1; });
  return s;
};

test("start spots are distinct, inside and free", () => {
  for (const n of [2, 3, 4]) for (const [c, r] of [[30, 48], [56, 32], [20, 20]]) {
    const sp = startSpots(c, r, n);
    assert.equal(sp.length, n);
    assert.equal(new Set(sp.map(([x, y]) => x + "," + y)).size, n);
    for (const [x, y] of sp) assert.ok(x > 0 && y > 0 && x < c - 1 && y < r - 1);
  }
});

test("riders move and leave trails; reversing is ignored", () => {
  const s = newArena(20, 20, 2);
  const r0 = { ...s.riders[0] };
  assert.equal(turn(s, 0, "left"), false, "can't reverse");
  step(s);
  assert.equal(s.riders[0].x, r0.x + 1);
  assert.equal(free(s, r0.x, r0.y), false, "trail left behind");
  assert.equal(turn(s, 0, "up"), true);
  step(s);
  assert.equal(s.riders[0].y, r0.y - 1);
});

test("hitting a wall or a trail eliminates", () => {
  const s = blank(5, 5, [{ x: 4, y: 2, dir: "right" }, { x: 0, y: 0, dir: "down" }]);
  assert.deepEqual(step(s), [0]);
  assert.equal(s.riders[0].alive, false);
  const t = blank(5, 5, [{ x: 1, y: 2, dir: "right" }, { x: 2, y: 0, dir: "down" }]);
  t.grid[2 * 5 + 2] = 2; // rider 1's old trail right in front of rider 0
  assert.deepEqual(step(t), [0]);
});

test("head-on: same cell or swapping cells kills both", () => {
  const s = blank(7, 3, [{ x: 1, y: 1, dir: "right" }, { x: 3, y: 1, dir: "left" }]);
  assert.deepEqual(step(s).sort(), [0, 1]);
  assert.deepEqual(roundResult(s), { over: true, winner: -1 });
  const t = blank(7, 3, [{ x: 2, y: 1, dir: "right" }, { x: 3, y: 1, dir: "left" }]);
  assert.deepEqual(step(t).sort(), [0, 1], "swap");
});

test("round winner is the last rider left", () => {
  const s = blank(6, 6, [{ x: 5, y: 3, dir: "right" }, { x: 1, y: 1, dir: "down" }, { x: 3, y: 1, dir: "down" }]);
  step(s);
  assert.deepEqual(roundResult(s), { over: false, winner: null });
  s.riders[2].alive = false;
  assert.deepEqual(roundResult(s), { over: true, winner: 1 });
});

test("flood fill counts reachable free cells", () => {
  const s = blank(5, 5, [{ x: 0, y: 0, dir: "right" }]);
  for (let y = 0; y < 5; y++) s.grid[y * 5 + 2] = 9; // wall down the middle
  assert.equal(floodSize(s, 0, 1), 9); // left side 2x5 minus the rider cell
  assert.equal(floodSize(s, 3, 0), 10);
  assert.equal(floodSize(s, 2, 2), 0);
});

test("smart bot avoids the dead-end pocket", () => {
  // Rider at (2,3) facing up; going left leads into a 1-cell pocket, going right into open space.
  const s = blank(9, 7, [{ x: 2, y: 3, dir: "up" }]);
  const wall = [[2, 2], [0, 2], [0, 4], [1, 4], [2, 4], [1, 2]];
  for (const [x, y] of wall) s.grid[y * 9 + x] = 9;
  // left: (1,3) then (0,3) only → pocket of 2. right: lots of room.
  for (let lvl = 1; lvl <= 2; lvl++) assert.equal(botDir(s, 0, lvl, mulberry32(lvl)), "right");
});

test("bots never pick an occupied cell when a free one exists, and survive a while", () => {
  const rng = mulberry32(7);
  const total = [0, 0, 0];
  for (let round = 0; round < 6; round++) for (const lvl of [0, 1, 2]) {
    const s = newArena(30, 24, 4);
    let steps = 0;
    while (!roundResult(s).over && steps < 600) {
      s.riders.forEach((r, i) => { if (!r.alive) return; const d = botDir(s, i, lvl, rng); const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[d]; const anyFree = ["up", "down", "left", "right"].some((q) => q !== { up: "down", down: "up", left: "right", right: "left" }[r.dir] && free(s, r.x + { up: 0, down: 0, left: -1, right: 1 }[q], r.y + { up: -1, down: 1, left: 0, right: 0 }[q])); if (anyFree) assert.ok(free(s, r.x + dx, r.y + dy)); turn(s, i, d); });
      step(s); steps++;
    }
    total[lvl] += steps;
  }
  assert.ok(total[1] / 6 > 40 && total[2] / 6 > 40, "smart bots last a while on average: " + total);
});

test("best of 5 match winner", () => {
  assert.equal(matchWinner([2, 2, 1]), null);
  assert.equal(matchWinner([1, 3]), 1);
});
