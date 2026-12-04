import test from "node:test";
import assert from "node:assert/strict";
import { ALGOS, SIZES, generate, isPerfect, passageCount, distances, solve, makeLevel, openNeighbors, dirBetween, canMove, step } from "../logic/maze.js";
import { mulberry32 } from "../lib/rng.js";

test("every generator makes perfect mazes (all reachable, cells-1 passages, no loops)", () => {
  for (const algo of ALGOS) for (const [w, h] of [[2, 2], [5, 9], [13, 13], [27, 27], [40, 7]]) for (let s = 0; s < 4; s++) {
    const m = generate(algo, mulberry32(s * 31 + w), w, h);
    assert.equal(passageCount(m), w * h - 1, `${algo} ${w}x${h}`);
    assert.ok(distances(m, 0).every((d) => d >= 0), "all cells reachable");
    assert.ok(isPerfect(m));
  }
});

test("isPerfect rejects loops and disconnected mazes", () => {
  const m = generate("backtracker", mulberry32(5), 6, 6);
  // add a loop: open a closed internal wall
  const extra = { ...m, cells: m.cells.slice() };
  outer: for (let i = 0; i < 36; i++) if (i % 6 < 5 && !(extra.cells[i] & 2)) { extra.cells[i] |= 2; extra.cells[i + 1] |= 8; break outer; }
  assert.equal(passageCount(extra), 36);
  assert.ok(!isPerfect(extra));
  assert.ok(!isPerfect({ w: 3, h: 3, cells: new Uint8Array(9) }));
});

test("solver path is valid and shortest", () => {
  for (let d = 0; d < 3; d++) for (let s = 0; s < 5; s++) {
    const L = makeLevel(1000 + s, d);
    const path = solve(L.maze, L.start, L.exit);
    assert.equal(path[0], L.start);
    assert.equal(path[path.length - 1], L.exit);
    for (let i = 1; i < path.length; i++) {
      assert.ok(openNeighbors(L.maze, path[i - 1]).includes(path[i]), "consecutive cells are joined by a passage");
      const dir = dirBetween(L.maze, path[i - 1], path[i]);
      assert.ok(dir && canMove(L.maze, path[i - 1], dir) && step(L.maze, path[i - 1], dir) === path[i]);
    }
    assert.equal(new Set(path).size, path.length, "no revisits");
    assert.equal(path.length - 1, L.par);
    assert.equal(distances(L.maze, L.start)[L.exit], L.par);
  }
});

test("levels are deterministic per seed and differ between seeds", () => {
  for (let d = 0; d < 3; d++) {
    const a = makeLevel(777, d), b = makeLevel(777, d);
    assert.deepEqual([...a.maze.cells], [...b.maze.cells]);
    assert.deepEqual(a.flies, b.flies);
    assert.equal(a.exit, b.exit);
    assert.equal(a.size, SIZES[d]);
    assert.notDeepEqual([...makeLevel(778, d).maze.cells], [...a.maze.cells]);
  }
  const algos = new Set(Array.from({ length: 30 }, (_, s) => makeLevel(s, 1).algo));
  assert.equal(algos.size, 3, "all three generators get used");
});

test("fireflies sit on distinct reachable cells away from start and exit", () => {
  for (let d = 0; d < 3; d++) for (let s = 0; s < 6; s++) {
    const L = makeLevel(s * 97, d);
    assert.ok(L.flies.length >= 4);
    assert.equal(new Set(L.flies).size, L.flies.length);
    for (const f of L.flies) { assert.ok(f !== L.start && f !== L.exit); assert.ok(f >= 0 && f < L.size * L.size); }
    assert.ok(L.par >= L.size, "exit is far away");
  }
});
