import { test } from "node:test";
import assert from "node:assert/strict";
import { DIFFS, neighbours, diffCount, changedAt, shortestPath, distance, generate, checkStep, hint, scoreOf, graph } from "../logic/rungs.js";
import { isWord } from "../logic/dict.js";
import { mulberry32 } from "../lib/rng.js";

test("neighbours differ by exactly one letter and are real words", () => {
  for (const w of ["COLD", "CARD", "STONE", "BLAME"]) {
    const nb = neighbours(w);
    assert.ok(nb.length > 0, w);
    for (const v of nb) { assert.equal(diffCount(w, v), 1); assert.ok(isWord(v), v); assert.notEqual(v, w); }
    assert.equal(new Set(nb).size, nb.length);
  }
  assert.ok(neighbours("COLD").includes("CORD"));
  assert.equal(changedAt("COLD", "CORD"), 2);
  assert.equal(changedAt("COLD", "WARM"), -1);
});

test("BFS finds a true shortest path", () => {
  const p = shortestPath("COLD", "WARM");
  assert.ok(p, "path exists");
  assert.equal(p[0], "COLD"); assert.equal(p.at(-1), "WARM");
  for (let i = 1; i < p.length; i++) { assert.equal(diffCount(p[i - 1], p[i]), 1); assert.ok(isWord(p[i])); }
  // no shorter path: a brute-force layered search agrees
  let layer = new Set(["COLD"]), seen = new Set(layer), d = 0;
  while (!layer.has("WARM")) { const nx = new Set(); for (const u of layer) for (const v of neighbours(u)) if (!seen.has(v)) { seen.add(v); nx.add(v); } layer = nx; d++; assert.ok(d < 30); }
  assert.equal(p.length - 1, d);
  assert.deepEqual(shortestPath("COLD", "COLD"), ["COLD"]);
  assert.equal(shortestPath("COLD", "STONE"), null);
  assert.equal(distance("CARD", "CORD"), 1);
});

test("generated puzzles are solvable with par inside the difficulty range", () => {
  for (let diff = 0; diff < 3; diff++) {
    for (let s = 1; s <= 12; s++) {
      const pz = generate(mulberry32(s * 31 + diff), diff);
      const D = DIFFS[diff];
      assert.ok(D.lens.includes(pz.start.length), "length");
      assert.equal(pz.goal.length, pz.start.length);
      assert.ok(pz.par >= D.min && pz.par <= D.max, `par ${pz.par} for ${D.name}`);
      assert.equal(distance(pz.start, pz.goal), pz.par);
      assert.equal(pz.path.length, pz.par + 1);
      assert.ok(!/S$|ED$|ING$/.test(pz.start) && !/S$|ED$|ING$/.test(pz.goal));
    }
  }
});

test("generation is deterministic per seed", () => {
  assert.deepEqual(generate(mulberry32(99), 1), generate(mulberry32(99), 1));
});

test("step validation", () => {
  const chain = ["COLD", "CORD"];
  assert.equal(checkStep(chain, "CARD").ok, true);
  assert.equal(checkStep(chain, "card").ok, true);
  assert.match(checkStep(chain, "CAR").reason, /4 letters/);
  assert.match(checkStep(chain, "CORD").reason, /Change one/);
  assert.match(checkStep(chain, "WARD").reason, /exactly one/);
  assert.match(checkStep(chain, "CORX").reason, /word list/);
  assert.match(checkStep(chain, "COLD").reason, /Already/);
});

test("hints follow a shortest path and scoring counts hints", () => {
  let cur = "COLD", steps = 0;
  const par = distance("COLD", "WARM");
  while (cur !== "WARM") { const h = hint(cur, "WARM"); assert.equal(diffCount(cur, h), 1); assert.equal(distance(h, "WARM"), distance(cur, "WARM") - 1); cur = h; steps++; }
  assert.equal(steps, par);
  assert.equal(hint("WARM", "WARM"), null);
  assert.equal(scoreOf(["A", "B", "C"], 0), 2);
  assert.equal(scoreOf(["A", "B", "C"], 2), 4);
  assert.ok(graph(5).words.length > 1000);
});
