import test from "node:test";
import assert from "node:assert/strict";
import { parse, solve, replay, tryMove, walkPath, solved, isDeadlocked, starsFor } from "../logic/dockhand.js";
import { LEVELS, DOCKS } from "../logic/dockhand-levels.js";

test("exactly 60 well-formed, distinct levels in 4 docks of 15", () => {
  assert.equal(LEVELS.length, 60);
  assert.equal(DOCKS.length, 4);
  const maps = new Set();
  for (const [i, l] of LEVELS.entries()) {
    assert.ok(l.map.every((r) => r.length === l.map[0].length), `level ${i + 1} rows differ in width`);
    assert.ok(/^[#_ .$*@+]+$/.test(l.map.join("")), `level ${i + 1} has bad characters`);
    const lv = parse(l.map);
    assert.ok(lv.player >= 0, `level ${i + 1} has no worker`);
    assert.equal(lv.boxes.length, lv.goals.length, `level ${i + 1} crates ≠ goals`);
    assert.ok(lv.boxes.length >= 1 && lv.boxes.length <= 5);
    assert.ok(!solved(lv, lv.boxes), `level ${i + 1} starts solved`);
    assert.ok(lv.w <= 12 && lv.h <= 11, `level ${i + 1} too big for the phone`);
    maps.add(l.map.join("|"));
  }
  assert.equal(maps.size, 60);
});

test("difficulty grows: optimal pushes never decrease from level to level", () => {
  for (let i = 1; i < 60; i++) assert.ok(LEVELS[i].pushes >= LEVELS[i - 1].pushes, `level ${i + 1}`);
  assert.ok(LEVELS[59].pushes > LEVELS[0].pushes * 5);
});

test("BFS solver solves ALL 60 levels with the recorded optimal push count (par)", () => {
  for (const [i, l] of LEVELS.entries()) {
    const lv = parse(l.map);
    const s = solve(lv);
    assert.ok(s, `level ${i + 1} unsolvable`);
    assert.equal(s.pushes, l.pushes, `level ${i + 1} pushes`);
    assert.equal(s.moves.length, l.moves, `level ${i + 1} reference moves`);
    const r = replay(lv, s.moves);
    assert.ok(r.ok && solved(lv, r.boxes), `level ${i + 1} solution doesn't replay`);
    assert.equal(r.pushes, l.pushes);
  }
});

test("move rules: walls, single crate pushes, no double pushes", () => {
  const lv = parse(["#######", "#@$$ .#", "# $  .#", "#    .#", "#######"]);
  assert.equal(tryMove(lv, lv.player, lv.boxes, "left"), null, "wall");
  assert.equal(tryMove(lv, lv.player, lv.boxes, "right"), null, "two crates in a row");
  const down = tryMove(lv, lv.player, lv.boxes, "down");
  assert.equal(down.pushed, false);
  const push = tryMove(lv, down.player, down.boxes, "right");
  assert.equal(push.pushed, true);
  assert.ok(push.boxes.includes(2 * 7 + 3));
  assert.deepEqual(walkPath(lv, new Set(lv.boxes), lv.player, 3 * 7 + 4), ["down", "down", "right", "right", "right"]);
  assert.equal(walkPath(lv, new Set(lv.boxes), lv.player, 1 * 7 + 2), null, "cannot walk into a crate");
  const closed = parse(["#######", "#@$ ..#", "##$####", "#######"]);
  assert.equal(walkPath(closed, new Set(closed.boxes), closed.player, 1 * 7 + 3), null, "crate blocks the corridor");
});

test("deadlocks: corner crates and 2×2 blocks are detected; solver gives up on them", () => {
  const lv = parse(["######", "#$  .#", "# @  #", "######"]);
  assert.ok(isDeadlocked(lv, lv.boxes));
  assert.equal(solve(lv), null);
  const lv2 = parse(["#######", "#  .. #", "# $$  #", "# $$@ #", "#  .. #", "#######"]);
  assert.ok(isDeadlocked(lv2, lv2.boxes), "2x2 crate block");
  const ok = parse(["#####", "#@$.#", "#####"]);
  assert.deepEqual(solve(ok), { pushes: 1, moves: "R" });
});

test("stars from moves vs par", () => {
  assert.equal(starsFor(10, 10), 3);
  assert.equal(starsFor(15, 10), 2);
  assert.equal(starsFor(16, 10), 1);
});
