import test from "node:test";
import assert from "node:assert/strict";
import * as H from "../logic/hamlet.js";

const { N, idx } = H;
const count = (t, k) => t.filter((v) => v === k).length;
// A blank meadow world to test yields precisely.
function blank(pop = 10) {
  const s = H.newGame(1);
  s.t = new Array(N * N).fill("grass");
  s.b = new Array(N * N).fill(null);
  s.pop = pop;
  s.res = { food: 100, wood: 100, stone: 100, coins: 100 };
  return s;
}

test("map generator: size, terrain minimums, buildable centre, deterministic", () => {
  for (let seed = 0; seed < 200; seed++) {
    const t = H.genMap(seed * 7919 + 3);
    assert.equal(t.length, N * N);
    assert.ok(count(t, "water") >= 5, "water " + seed);
    assert.ok(count(t, "forest") >= 8, "forest " + seed);
    assert.ok(count(t, "hill") >= 5, "hill " + seed);
    assert.ok(count(t, "grass") >= 30, "grass " + seed);
    const c = idx(N >> 1, N >> 1);
    assert.equal(t[c], "grass");
    for (const j of H.neighbours(c)) assert.notEqual(t[j], "water");
  }
  assert.deepEqual(H.genMap(42), H.genMap(42));
  assert.notDeepEqual(H.genMap(42), H.genMap(43));
});

test("new game has the town hall in the centre and valid start", () => {
  const s = H.newGame(5);
  assert.equal(s.b[idx(4, 4)], "hall");
  assert.equal(s.b.filter(Boolean).length, 1);
  assert.equal(s.year, 1);
  assert.ok(s.pop > 0);
});

test("neighbours: corners have 3, edges 5, middle 8", () => {
  assert.equal(H.neighbours(0).length, 3);
  assert.equal(H.neighbours(idx(4, 0)).length, 5);
  assert.equal(H.neighbours(idx(4, 4)).length, 8);
});

test("building rules: terrain, occupancy, costs, lake contact, clear refunds", () => {
  const s = blank();
  s.t[idx(0, 0)] = "hill"; s.t[idx(1, 0)] = "forest"; s.t[idx(8, 8)] = "water";
  assert.match(H.whyNot(s, idx(0, 0), "farm"), /meadow/i);
  assert.equal(H.whyNot(s, idx(0, 0), "quarry"), null);
  assert.equal(H.whyNot(s, idx(1, 0), "lumber"), null);
  assert.match(H.whyNot(s, idx(2, 2), "lumber"), /forest/i);
  assert.match(H.whyNot(s, idx(2, 2), "fishery"), /lake/i);
  assert.equal(H.whyNot(s, idx(7, 7), "fishery"), null);
  assert.match(H.whyNot(s, idx(8, 8), "house"), /meadow/i);
  assert.ok(H.build(s, idx(2, 2), "house"));
  assert.equal(s.res.wood, 92);
  assert.match(H.whyNot(s, idx(2, 2), "farm"), /Already/);
  s.res.wood = 3;
  assert.match(H.whyNot(s, idx(3, 3), "house"), /wood/);
  assert.equal(H.build(s, idx(3, 3), "house"), false);
  assert.ok(H.build(s, idx(2, 2), "clear"));
  assert.equal(s.b[idx(2, 2)], null);
  assert.equal(s.res.wood, 7); // half of 8 refunded
  s.b[idx(4, 4)] = "hall";
  assert.match(H.whyNot(s, idx(4, 4), "clear"), /hall/);
  assert.match(H.whyNot(s, idx(5, 5), "clear"), /Nothing/);
});

test("adjacency yields: farm, market, lumber, quarry, house, park", () => {
  const s = blank();
  const f = idx(2, 2);
  s.b[f] = "farm";
  assert.equal(H.tileYield(s, f).food, 3);
  s.t[idx(1, 1)] = "water"; s.t[idx(3, 3)] = "water"; s.t[idx(1, 3)] = "water";
  assert.equal(H.tileYield(s, f).food, 5); // lakes capped at +2
  s.b[idx(2, 1)] = "well";
  assert.equal(H.tileYield(s, f).food, 6);
  s.b[idx(3, 2)] = "farm"; s.b[idx(1, 2)] = "farm"; s.b[idx(2, 3)] = "farm";
  assert.equal(H.tileYield(s, f).food, 8); // fields capped at +2

  const m = blank();
  const c = idx(4, 4);
  m.b[c] = "market";
  assert.equal(H.tileYield(m, c).coins, 2);
  for (const j of H.neighbours(c).slice(0, 5)) m.b[j] = "house";
  assert.equal(H.tileYield(m, c).coins, 10); // 2 + min(8, 10)
  const hs = H.neighbours(c)[0];
  m.b[H.neighbours(c)[7]] = "park";
  // house at hs: is the park adjacent? compute the expected joy honestly
  const parkNear = H.neighbours(hs).some((j) => m.b[j] === "park");
  assert.equal(H.tileYield(m, hs).joy, parkNear ? 1 : 0);
  assert.equal(H.tileYield(m, hs).cap, 5);

  const w = blank();
  w.t = w.t.map(() => "forest");
  w.b[c] = "lumber";
  assert.equal(H.tileYield(w, c).wood, 5); // 2 + 3 cap
  w.t = w.t.map(() => "hill");
  w.b[c] = "quarry";
  assert.equal(H.tileYield(w, c).stone, 4);

  const h = blank();
  h.b[c] = "house"; h.b[c + 1] = "well"; h.b[c - 1] = "workshop";
  const y = H.tileYield(h, c);
  assert.equal(y.cap, 7);
  assert.equal(y.joy, -1);
});

test("workforce: output scales when jobs exceed population", () => {
  const s = blank(2);
  s.b[idx(1, 1)] = "farm"; s.b[idx(6, 6)] = "farm"; // 4 jobs, 2 workers
  const y = H.computeYields(s);
  assert.equal(y.jobs, 4);
  assert.equal(y.eff, 0.5);
  assert.equal(y.prod.food, 2); // floor(3*0.5) * 2
  s.pop = 10;
  assert.equal(H.computeYields(s).prod.food, 6);
});

test("previewDelta matches the real change", () => {
  const s = H.newGame(77);
  const spot = s.t.findIndex((t, i) => t === "grass" && !s.b[i]);
  const before = H.computeYields(s);
  const d = H.previewDelta(s, spot, "farm");
  const t = H.clone(s); t.b[spot] = "farm";
  const after = H.computeYields(t);
  assert.equal(d.food, after.net.food - before.net.food);
  assert.equal(d.joy, after.joy - before.joy);
  assert.deepEqual(s.b, H.newGame(77).b, "preview does not mutate");
});

test("endYear: eating, growth, famine, homelessness, calendar", () => {
  const s = blank(4);
  s.b[idx(4, 4)] = "hall";
  s.res.food = 10;
  const r = H.endYear(s);
  // hall makes 3 food, 4 people eat 2
  assert.equal(s.year, 2);
  assert.ok(r.yields.cap === 4);
  assert.equal(r.growth, 0); // no free homes
  const g = blank(4);
  g.b[idx(4, 4)] = "hall"; g.b[idx(0, 0)] = "house"; g.b[idx(8, 8)] = "house";
  g.res.food = 20; g.year = 1;
  const r2 = H.endYear(g);
  assert.ok(r2.growth > 0, "people move in when there is room and food");
  assert.ok(g.pop <= r2.yields.cap);

  const f = blank(20);
  f.b[idx(4, 4)] = "hall"; for (let k = 0; k < 4; k++) f.b[k] = "house";
  f.res.food = 0;
  const r3 = H.endYear(f);
  assert.ok(r3.growth < 0);
  assert.equal(f.famines, 1);
  assert.equal(f.res.food, 0);

  const o = blank(20);
  o.b[idx(4, 4)] = "hall"; // homes only 4
  const r4 = H.endYear(o);
  assert.equal(o.pop, 4);
  assert.match(r4.msgs[0], /leave/);
});

test("events are deterministic per seed and year and resources never go negative", () => {
  const a = H.newGame(123), b = H.newGame(123);
  for (let k = 0; k < 30; k++) {
    H.greedyTurn(a); H.greedyTurn(b);
    const ra = H.endYear(a), rb = H.endYear(b);
    assert.deepEqual(ra.event, rb.event);
    for (const r of H.RES) assert.ok(a.res[r] >= 0);
    if (H.isOver(a)) break;
  }
  assert.deepEqual(a, b);
});

test("a full 30-year game ends and scores sensibly; serialize round-trips", () => {
  for (const seed of [1, 99, 2024, 31337]) {
    let s = H.newGame(seed);
    let years = 0;
    while (!H.isOver(s)) {
      H.greedyTurn(s);
      s = JSON.parse(JSON.stringify(s)); // what Continue does
      H.endYear(s);
      years++;
      assert.ok(years <= 30);
    }
    assert.equal(years, 30);
    assert.ok(s.pop > 20, "a planned hamlet grows (" + s.pop + ")");
    const p = H.scoreParts(s);
    assert.equal(p.total, p.people + p.prosperity);
    assert.equal(p.people, s.pop * 10);
    assert.ok(p.total > 500);
  }
});

test("idle player still reaches year 30 (game can't stall)", () => {
  const s = H.newGame(8);
  let n = 0;
  while (!H.isOver(s) && n < 40) { H.endYear(s); n++; }
  assert.ok(H.isOver(s));
  assert.ok(H.score(s) >= 0);
});

test("score parts: happiness counts up to 20", () => {
  const s = blank(10);
  s.res = { food: 30, wood: 30, stone: 30, coins: 50 };
  s.joy = 50;
  const p = H.scoreParts(s);
  assert.equal(p.cheer, 300);
  assert.equal(p.wealth, 50 + 30);
  s.joy = -5;
  assert.equal(H.scoreParts(s).cheer, 0);
});
