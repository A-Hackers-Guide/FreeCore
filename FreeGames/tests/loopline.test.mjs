import test from "node:test";
import assert from "node:assert/strict";
import { topo, hEdge, vEdge, growRegion, regionEdges, cluesFor, checkLoop, solve, generate, SIZES } from "../logic/loopline.js";
import { mulberry32 } from "../lib/rng.js";

test("topology counts and cell edges", () => {
  const t = topo(3);
  assert.equal(t.E, 24); assert.equal(t.V, 16);
  assert.deepEqual(t.cellEdges[0], [hEdge(3, 0, 0), vEdge(3, 0, 1), hEdge(3, 1, 0), vEdge(3, 0, 0)]);
  for (let v = 0; v < t.V; v++) assert.ok(t.vertEdges[v].length >= 2 && t.vertEdges[v].length <= 4);
});

test("region boundary is always one valid loop matching its clues", () => {
  for (const n of SIZES) for (let s = 0; s < 15; s++) {
    const reg = growRegion(mulberry32(s * 7 + n), n, Math.round(n * n * 0.5));
    const lines = regionEdges(n, reg);
    assert.ok(checkLoop(n, cluesFor(n, lines), lines).ok, `n=${n} s=${s}`);
  }
});

test("checkLoop rejects open paths, two loops, branches and wrong clues; accepts any valid loop", () => {
  const n = 3, t = topo(n);
  const sq = (r, c) => [hEdge(n, r, c), hEdge(n, r + 1, c), vEdge(n, r, c), vEdge(n, r, c + 1)];
  const L = (es) => { const a = new Uint8Array(t.E); for (const e of es) a[e] = 1; return a; };
  const none = new Int8Array(9).fill(-1);
  assert.ok(checkLoop(n, none, L(sq(0, 0))).ok);
  assert.equal(checkLoop(n, none, L(sq(0, 0).slice(0, 3))).ok, false);           // open
  assert.equal(checkLoop(n, none, L([...sq(0, 0), ...sq(2, 2)])).reason, "several"); // two loops
  assert.equal(checkLoop(n, none, L([...sq(0, 0), ...sq(0, 1)])).reason, "branch");  // shared edge → degree 3
  assert.equal(checkLoop(n, none, new Uint8Array(t.E)).ok, false);                 // empty
  const clues = new Int8Array(9).fill(-1); clues[4] = 1;
  assert.equal(checkLoop(n, clues, L(sq(0, 0))).reason, "clue");
  clues[4] = 0;
  assert.ok(checkLoop(n, clues, L(sq(0, 0))).ok);
});

test("generated puzzles have exactly one solution, equal to the stored one", () => {
  for (const n of SIZES) for (let s = 1; s <= 4; s++) {
    const g = generate(mulberry32(1000 * n + s), n);
    const clues = Int8Array.from(g.clues);
    assert.ok(checkLoop(n, clues, g.sol).ok);
    const r = solve(n, clues, { limit: 2, maxNodes: 500000 });
    assert.equal(r.aborted, false);
    assert.equal(r.count, 1, `n=${n} s=${s}`);
    assert.deepEqual(Array.from(r.solution), g.sol);
    assert.ok(g.clues.some((x) => x < 0), "some clues were removed");
  }
});

test("generation is deterministic per seed and fast enough", () => {
  const a = generate(mulberry32(42), 7), b = generate(mulberry32(42), 7);
  assert.deepEqual(a, b);
  const t0 = Date.now();
  generate(mulberry32(7), 10);
  assert.ok(Date.now() - t0 < 3000);
});
