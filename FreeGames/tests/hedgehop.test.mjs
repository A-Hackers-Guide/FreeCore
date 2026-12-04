import test from "node:test";
import assert from "node:assert/strict";
import { COLS, ROWS, START_ROW, WATER_ROWS, ROAD_ROWS, VERGE_ROWS, BURROWS, makeLevel, advance, laneAt, status, carry, hop, burrowAt, homeScore, levelBonus, validLanes, gaps, wrap, PERIOD } from "../logic/hedgehop.js";
import { mulberry32 } from "../lib/rng.js";

test("levels: one lane per road and brook row, crossable gaps, deterministic", () => {
  for (const diff of [0, 1, 2]) for (const level of [1, 3, 6, 12]) {
    const lanes = makeLevel(level, diff, mulberry32(level * 10 + diff));
    assert.ok(validLanes(lanes));
    for (const l of lanes) {
      const g = gaps(l);
      if (l.kind === "road") assert.ok(Math.min(...g) >= 2 - 1e-9, `road row ${l.row} leaves room to cross`);
      else assert.ok(Math.max(...g) < PERIOD / 2, `brook row ${l.row} has logs to ride`);
    }
  }
  assert.deepEqual(makeLevel(2, 1, mulberry32(5)), makeLevel(2, 1, mulberry32(5)));
  const a = makeLevel(1, 1, mulberry32(1)), b = makeLevel(8, 1, mulberry32(1));
  assert.ok(b[0].speed > a[0].speed, "later levels are faster");
});

test("lanes move and wrap around", () => {
  const lanes = [{ row: 3, kind: "road", dir: 1, speed: 2, items: [{ x: COLS + 2.5, len: 1 }] }];
  advance(lanes, 0.5);
  assert.ok(lanes[0].items[0].x < 0, "came back in on the left");
  assert.equal(wrap(wrap(3.25)), 3.25);
});

test("a hedgehog on the very end of a log stays on it", () => {
  const brook = { row: 2, kind: "water", dir: 1, speed: 2, items: [{ x: 3, len: 2 }] };
  const hog = { row: 2, x: 3.01 }; // right on the trailing end
  for (let k = 0; k < 30; k++) { carry([brook], hog, 1 / 30); advance([brook], 1 / 30); assert.equal(status([brook], hog), "log", "frame " + k); }
});

test("status: carts hit, logs carry, water and the edges don't forgive", () => {
  const road = { row: 4, kind: "road", dir: 1, speed: 1, items: [{ x: 4, len: 2 }] };
  const brook = { row: 2, kind: "water", dir: -1, speed: 1, items: [{ x: 2, len: 3 }] };
  const lanes = [road, brook];
  assert.equal(status(lanes, { row: 4, x: 5 }), "hit");
  assert.equal(status(lanes, { row: 4, x: 7.5 }), "safe");
  assert.equal(status(lanes, { row: 2, x: 3.5 }), "log");
  assert.equal(status(lanes, { row: 2, x: 7.5 }), "water");
  assert.equal(status(lanes, { row: 3, x: 0.05 }), "swept");
  const hog = { row: 2, x: 3.5 };
  carry(lanes, hog, 0.5);
  assert.equal(hog.x, 3);
});

test("hops: snap to the grid off the brook, keep their place on it, never leave the field", () => {
  assert.deepEqual(hop({ row: START_ROW, x: 5.5 }, "up"), { row: 11, x: 5.5 });
  assert.deepEqual(hop({ row: 2, x: 3.2 }, "up"), { row: 1, x: 3.2 }, "on the brook");
  assert.deepEqual(hop({ row: 3, x: 3.5 }, "up"), { row: 2, x: 3.5 }, "onto the brook");
  assert.deepEqual(hop({ row: 10, x: 3.2 }, "up"), { row: 9, x: 3.5 }, "snapped onto the lane");
  for (const w of WATER_ROWS) assert.ok([w - 1, w + 1].some((r) => r === 0 || r === START_ROW || VERGE_ROWS.includes(r) || WATER_ROWS.includes(r)), `brook row ${w} borders a safe row or more brook`);
  assert.equal(hop({ row: START_ROW, x: 5.5 }, "down"), null);
  assert.equal(hop({ row: 9, x: 0.5 }, "left"), null);
  assert.equal(ROWS, START_ROW + 1);
  assert.equal(WATER_ROWS.length + ROAD_ROWS.length, 9);
  assert.ok(WATER_ROWS.every((r) => !ROAD_ROWS.includes(r)), "a row is lane or brook, not both");
});

test("burrows: free burrows take the hedgehog, taken ones and the hedge don't", () => {
  const filled = BURROWS.map(() => false);
  assert.equal(burrowAt(BURROWS[2] + 0.5, filled), 2);
  assert.equal(burrowAt(BURROWS[2] + 0.9, filled), 2, "a little off-centre still counts");
  assert.equal(burrowAt(BURROWS[2] + 1.5, filled), -1, "hedge");
  filled[2] = true;
  assert.equal(burrowAt(BURROWS[2] + 0.5, filled), -1);
  assert.equal(homeScore(10.7), 70);
  assert.ok(levelBonus(3) > levelBonus(1));
});

test("an autopilot can get hedgehogs home on level 1", () => {
  // picks the move that keeps it alive longest, preferring forward: shows the layout is fair
  const dt = 1 / 30;
  for (const seed of [3, 4, 5]) {
    const lanes = makeLevel(1, 1, mulberry32(seed)), filled = BURROWS.map(() => false);
    let hog = { row: START_ROW, x: 5.5 }, t = 0, homes = 0, cool = 0;
    while (t < 120 && homes < 2) {
      carry(lanes, hog, dt); advance(lanes, dt); t += dt; cool -= dt;
      const st = status(lanes, hog);
      assert.ok(st === "safe" || st === "log", `seed ${seed}: alive at ${t.toFixed(2)}s (${st})`);
      if (cool > 0) continue;
      const up = hop(hog, "up");
      if (up && up.row === 0) {
        const b = burrowAt(up.x, filled);
        if (b >= 0) { filled[b] = true; homes++; hog = { row: START_ROW, x: 5.5 }; continue; }
        const want = BURROWS.find((c, i) => !filled[i]) + 0.5, side = hop(hog, want < hog.x ? "left" : "right");
        if (side && survive(lanes, side) >= survive(lanes, hog)) { hog = side; cool = 0.12; }
        continue;
      }
      const opts = [up, hog, hop(hog, "left"), hop(hog, "right"), hop(hog, "down")].filter(Boolean);
      let best = hog, bestS = -1;
      for (const o of opts) { const sv = survive(lanes, o); if (sv > bestS + (o === up ? -3 : 0)) { best = o; bestS = sv; } }
      if (up && survive(lanes, up) >= 40) best = up;
      if (best !== hog) { hog = best; cool = 0.12; }
    }
    assert.equal(homes, 2, "seed " + seed + " got two hedgehogs home");
  }
  function survive(ls, h) {
    const copy = ls.map((l) => ({ ...l, items: l.items.map((it) => ({ ...it })) })), hh = { ...h };
    for (let k = 0; k < 40; k++) { const s = status(copy, hh); if (s !== "safe" && s !== "log") return k; carry(copy, hh, dt); advance(copy, dt); }
    return 40;
  }
});
