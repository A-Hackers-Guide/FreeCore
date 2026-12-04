// Pure-logic tests for the newer games (garden, rocket, dungeon, pairs). No DOM.
// Run: node --test tests/games-more.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";
import { GAMES, gameById } from "../games/index.js";
import { GARDEN, newGarden, gardenStep, gardenDone } from "../games/garden.js";
import { ROCKET, LAYERS, KARMAN, skyLayer, altitudeFor, altToFrac, reachedOrbit } from "../games/rocket.js";
import { WALL, makeMaze, neighbour, bfsPath, placeDoors, makeLevel, mazeSize, doorCount } from "../games/dungeon.js";
import { pickGlossaryPairs, pairsPerRound, glossaryArea, gradeIdx, scopeFrom, matchScore, FALLBACK, GLOSSARY_AREAS } from "../games/pairs.js";

const NEW = ["garden", "rocket", "dungeon", "pairs"];

test("new games are registered and follow the game API", () => {
  for (const id of NEW) {
    const g = gameById(id);
    assert.ok(g, id + " registered");
    assert.equal(GAMES.filter((x) => x.id === id).length, 1, id + " registered once");
    for (const k of ["name", "icon", "desc", "howTo", "art"]) assert.equal(typeof g[k], "string", id + "." + k);
    assert.ok(g.art.startsWith("<svg"), id + " art is svg");
    assert.ok(["choice", "typed", "both"].includes(g.input));
    assert.ok(Array.isArray(g.players) && g.players.length && g.players.every((p) => p === 1 || p === 2));
    assert.equal(typeof g.mount, "function");
    assert.ok(!/\bixl\b/i.test(g.name + g.desc + g.howTo), "no third-party names");
  }
  assert.ok(gameById("rocket").players.includes(2), "rocket has 2-player mode");
  assert.equal(gameById("pairs").selfContained, true);
});

test("answer garden grows and never punishes", () => {
  let g = newGarden();
  assert.equal(g.plots.length, GARDEN.plots);
  let r = gardenStep(g, true, 1);
  assert.deepEqual(r.garden.plots.slice(0, 2), [1, 0], "first right answer plants bed 1");
  assert.deepEqual(r.grew, [0]);
  assert.equal(g.plots[0], 0, "pure: input unchanged");
  const before = r.garden.plots.slice();
  const w = gardenStep(r.garden, false, 0);
  assert.deepEqual(w.garden.plots, before, "wrong answer loses nothing");
  assert.equal(w.garden.cloud, true);
  assert.equal(gardenStep(w.garden, true, 1).garden.cloud, false, "cloud passes");
  // a growing flower finishes before the next bed is planted
  r = gardenStep(gardenStep(newGarden(), true, 1).garden, true, 2);
  assert.deepEqual(r.garden.plots.slice(0, 2), [2, 0]);
  assert.equal(r.bloom, false);
  // a streak of 3 gives a bonus growth step
  r = gardenStep(r.garden, true, 3);
  assert.equal(r.bloom, true);
  assert.deepEqual(r.garden.plots.slice(0, 3), [3, 1, 0]);
  assert.deepEqual(r.grew, [0, 1]);
  // an all-correct player fills the garden well inside the question limit
  g = newGarden(); let n = 0;
  while (!gardenDone(g) && n < 100) { n++; g = gardenStep(g, true, n).garden; }
  assert.ok(gardenDone(g) && n <= GARDEN.maxQ, "all-correct finishes in " + n);
  assert.ok(g.plots.every((s) => s === GARDEN.maxStage), "never over-grows");
  // a 2-of-3 learner (never gets a streak bonus) still sees several flowers bloom
  g = newGarden(); n = 0; let streak = 0;
  for (; n < GARDEN.maxQ && !gardenDone(g); n++) { const ok = n % 3 !== 2; streak = ok ? streak + 1 : 0; g = gardenStep(g, ok, streak).garden; }
  assert.ok(g.plots.filter((s) => s >= GARDEN.maxStage).length >= 4, "steady learner gets several blooms");
});

test("rocket altitudes and atmosphere layers", () => {
  assert.equal(altitudeFor(0), 0);
  assert.equal(altitudeFor(ROCKET.goal), 400, "orbit at 400 km");
  for (let i = 1; i < ROCKET.alt.length; i++) assert.ok(ROCKET.alt[i] > ROCKET.alt[i - 1], "altitude rises every stage");
  assert.equal(altitudeFor(-3), 0);
  assert.equal(altitudeFor(99), ROCKET.alt[ROCKET.alt.length - 1]);
  assert.ok(reachedOrbit(ROCKET.goal) && !reachedOrbit(ROCKET.goal - 1));
  // layer names in order, contiguous, correct approximate boundaries
  assert.deepEqual(LAYERS.map((l) => l.name), ["Troposphere", "Stratosphere", "Mesosphere", "Thermosphere", "Exosphere"]);
  for (let i = 1; i < LAYERS.length; i++) assert.equal(LAYERS[i].from, LAYERS[i - 1].to);
  assert.equal(skyLayer(0).name, "Troposphere");
  assert.equal(skyLayer(11).name, "Troposphere");
  assert.equal(skyLayer(12).name, "Stratosphere");
  assert.equal(skyLayer(30).name, "Stratosphere");
  assert.equal(skyLayer(60).name, "Mesosphere");
  assert.equal(skyLayer(KARMAN).name, "Thermosphere", "the edge of space is in the thermosphere");
  assert.equal(skyLayer(400).name, "Thermosphere", "orbit altitude");
  assert.equal(skyLayer(700).name, "Exosphere");
  assert.equal(KARMAN, 100);
  // sky-column mapping is monotonic and bounded
  let prev = -1;
  for (let km = 0; km <= 800; km += 5) { const f = altToFrac(km); assert.ok(f >= prev && f >= 0 && f <= 1); prev = f; }
  ROCKET.alt.forEach((a, i) => assert.ok(Math.abs(altToFrac(a) - i / (ROCKET.alt.length - 1)) < 1e-9));
  // you pass the edge of space before orbit
  assert.ok(ROCKET.alt.findIndex((a) => a >= KARMAN) < ROCKET.goal);
});

test("maze generator: perfect, solvable mazes with doors on the route", () => {
  for (let level = 1; level <= 5; level++) for (let seed = 1; seed <= 40; seed++) {
    const rng = makeRng(seed * 97 + level);
    const s = mazeSize(level);
    const m = makeMaze(s, s, rng);
    assert.equal(m.cells.length, s * s);
    // walls are consistent on both sides and the border is closed
    for (let i = 0; i < m.cells.length; i++) {
      const x = i % s, y = Math.floor(i / s);
      if (x === 0) assert.ok(m.cells[i] & WALL.W);
      if (y === 0) assert.ok(m.cells[i] & WALL.N);
      if (x === s - 1) assert.ok(m.cells[i] & WALL.E);
      if (y === s - 1) assert.ok(m.cells[i] & WALL.S);
      if (x < s - 1) assert.equal(!!(m.cells[i] & WALL.E), !!(m.cells[i + 1] & WALL.W));
      if (y < s - 1) assert.equal(!!(m.cells[i] & WALL.S), !!(m.cells[i + s] & WALL.N));
    }
    // every square reachable (BFS), and a perfect maze has exactly n-1 passages
    let passages = 0;
    for (let i = 0; i < m.cells.length; i++) { assert.ok(bfsPath(m, m.start, i), "reachable " + i); if (neighbour(m, i, "E") >= 0) passages++; if (neighbour(m, i, "S") >= 0) passages++; }
    assert.equal(passages, s * s - 1, "perfect maze (a tree)");
    // the level's doors lie on the route, so opening them is what makes it solvable
    const L = makeLevel(level, makeRng(seed * 13 + level));
    assert.equal(L.path[0], L.maze.start);
    assert.equal(L.path[L.path.length - 1], L.maze.goal);
    assert.equal(L.doors.size, Math.min(doorCount(level), L.path.length - 3));
    for (const d of L.doors) {
      assert.ok(L.path.includes(d) && d !== L.maze.start && d !== L.maze.goal && d !== L.path[1]);
      assert.equal(bfsPath(L.maze, L.maze.start, L.maze.goal, new Set([d])), null, "each door blocks the only route");
    }
    assert.ok(bfsPath(L.maze), "solvable once doors are opened");
    // consecutive path squares are real neighbours
    for (let k = 1; k < L.path.length; k++) assert.ok(["N", "E", "S", "W"].some((dir) => neighbour(L.maze, L.path[k - 1], dir) === L.path[k]));
  }
  assert.deepEqual(placeDoors([0, 1, 2], 3), [], "no room for doors on a tiny route");
  assert.equal(placeDoors([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 4).length, 4);
  assert.equal(neighbour(makeMaze(3, 3, makeRng(1)), 0, "N"), -1, "edge blocks");
});

test("word match picks unique, grade-near glossary pairs", async () => {
  const levels = [1, 2, 3, 4, 5].map(pairsPerRound);
  assert.deepEqual(levels, [3, 4, 5, 6, 6]);
  assert.equal(glossaryArea("science"), "science");
  assert.equal(glossaryArea("languages"), "math", "areas without a glossary fall back to maths");
  assert.equal(glossaryArea(undefined), "math");
  assert.equal(gradeIdx("prek"), 0);
  assert.equal(gradeIdx("college"), GRADES.length - 1);
  assert.equal(gradeIdx("nonsense"), gradeIdx("3"));
  assert.deepEqual(scopeFrom({}, "#/game/pairs?area=science&grade=5&cat=life&lvl=2"), { area: "science", grade: "5", cat: "life" });
  assert.deepEqual(scopeFrom({ area: "ela", grade: "k" }, ""), { area: "ela", grade: "k", cat: null });
  assert.ok(matchScore(10, 0) > matchScore(10, 5) && matchScore(5, 100) > 0);

  const check = (picks, n, label) => {
    assert.equal(picks.length, n, label + ": " + picks.length + " of " + n);
    const low = (s) => s.toLowerCase().trim();
    assert.equal(new Set(picks.map((t) => low(t.term))).size, n, label + " unique terms");
    assert.equal(new Set(picks.map((t) => low(t.def))).size, n, label + " unique defs");
    for (const a of picks) for (const b of picks) assert.ok(!low(b.def).includes(low(a.term)), `${label}: "${a.term}" not given away by a meaning`);
  };
  check(pickGlossaryPairs(FALLBACK, "3", 6, makeRng(1)), 6, "fallback");
  // duplicates in the source never produce duplicate cards
  const dup = [...FALLBACK, { ...FALLBACK[0] }, { term: "SUM", def: "another meaning entirely", grade: "1" }, { term: "total", def: FALLBACK[1].def, grade: "1" }];
  for (let seed = 1; seed <= 30; seed++) check(pickGlossaryPairs(dup, "2", 6, makeRng(seed)), 6, "dup " + seed);
  // excluded words are skipped
  const ex = new Set(["sum", "product"]);
  assert.ok(pickGlossaryPairs(FALLBACK, "3", 6, makeRng(2), { exclude: ex }).every((t) => !ex.has(t.term)));
  assert.equal(pickGlossaryPairs([], "3", 4, makeRng(1)).length, 0);

  for (const area of GLOSSARY_AREAS) {
    const { GLOSSARY } = await import(`../subjects/${area}/glossary.js`);
    assert.ok(Array.isArray(GLOSSARY) && GLOSSARY.length >= 6, area + " glossary loads");
    for (const grade of ["prek", "2", "5", "8", "11", "college"]) for (let seed = 1; seed <= 4; seed++) {
      const picks = pickGlossaryPairs(GLOSSARY, grade, 6, makeRng(seed * 7));
      check(picks, 6, `${area} grade ${grade}`);
      // chosen words sit near the requested grade (median within 3 grades)
      const d = picks.map((t) => Math.abs(gradeIdx(t.grade) - gradeIdx(grade))).sort((a, b) => a - b);
      assert.ok(d[Math.floor(d.length / 2)] <= 3, `${area} grade ${grade}: median distance ${d[Math.floor(d.length / 2)]}`);
    }
  }
  // category preference when the category has enough words
  const { GLOSSARY: SCI } = await import("../subjects/science/glossary.js");
  const cat = SCI[0].cat;
  assert.ok(pickGlossaryPairs(SCI, "5", 5, makeRng(3), { cat }).every((t) => t.cat === cat));
});
