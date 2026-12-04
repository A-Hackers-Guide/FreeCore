import test from "node:test";
import assert from "node:assert/strict";
import { newGame, tick, boop, holeForKey, isOver, timeLeft, comboBonus, popAmount, MODES, HOLES } from "../logic/peekaboo.js";
import { mulberry32 } from "../lib/rng.js";

const run = (mode, seed, secs, dt = 1 / 30) => {
  const st = newGame(mode), rng = mulberry32(seed), log = [];
  for (let t = 0; t < secs; t += dt) for (const e of tick(st, dt, rng)) log.push([Math.round(st.t * 1000), e.type, e.hole, e.kind]);
  return { st, log };
};

test("scheduler is deterministic for a seed", () => {
  assert.deepEqual(run("minute", 9, 30).log, run("minute", 9, 30).log);
  assert.notDeepEqual(run("minute", 9, 30).log, run("minute", 10, 30).log);
  assert.ok(run("minute", 9, 30).log.filter((e) => e[1] === "spawn").length > 10);
});

test("never two critters in one burrow, never more than the mode allows", () => {
  for (const mode of Object.keys(MODES)) {
    const st = newGame(mode), rng = mulberry32(3);
    const busy = Array(HOLES).fill(false);
    for (let i = 0; i < 3000; i++) {
      for (const e of tick(st, 1 / 30, rng)) {
        if (e.type === "spawn") { assert.equal(busy[e.hole], false, mode + " double spawn"); busy[e.hole] = true; }
        else busy[e.hole] = false;
      }
      assert.ok(st.holes.filter((c) => c && !c.booped).length <= MODES[mode].maxUp);
      // boop something now and then so booped critters are exercised too
      if (i % 17 === 0) { const h = st.holes.findIndex((c) => c && !c.booped); if (h >= 0) boop(st, h); }
    }
  }
});

test("gentle mode has no bees and no clock", () => {
  const { st, log } = run("gentle", 5, 400);
  assert.equal(log.filter((e) => e[3] === "bee").length, 0);
  assert.equal(isOver(st), false);
  assert.equal(timeLeft(st), Infinity);
  assert.ok(run("busy", 5, 60).log.some((e) => e[3] === "bee"));
});

test("timed modes end after 60 seconds", () => {
  const { st } = run("minute", 1, 61);
  assert.ok(isOver(st));
  const n = st.t;
  tick(st, 1, mulberry32(1));
  assert.equal(st.t, n, "no ticking after the end");
});

test("booping: points, golden bonus, combos, bee penalty never below 0", () => {
  const st = newGame("minute");
  const put = (h, kind) => { st.holes[h] = { kind, type: 0, t0: st.t, up: 5, booped: false, boopedAt: 0 }; };
  put(0, "bee");
  assert.deepEqual(boop(st, 0), { result: "bee", points: 0, combo: 0 });
  assert.equal(st.score, 0);
  for (let i = 0; i < 5; i++) { st.holes[1] = null; put(1, "critter"); boop(st, 1); }
  assert.equal(st.combo, 5);
  assert.equal(st.score, 1 + 1 + 1 + 1 + 2); // 5th boop gets +1 combo bonus
  st.holes[2] = null; put(2, "gold");
  const r = boop(st, 2);
  assert.equal(r.result, "gold"); assert.equal(r.points, 3 + comboBonus(6));
  assert.equal(boop(st, 2).result, "late", "can't boop twice");
  const before = st.score;
  st.holes[3] = null; put(3, "bee");
  boop(st, 3);
  assert.equal(st.score, before - 1); assert.equal(st.combo, 0);
  assert.equal(boop(st, 4).result, "empty");
  assert.equal(st.bestCombo, 6);
  // an empty tap breaks the streak in timed modes but not in gentle mode
  const g = newGame("gentle"); g.combo = 4; boop(g, 0); assert.equal(g.combo, 4);
});

test("popAmount rises, holds and ducks", () => {
  const c = { t0: 0, up: 1, booped: false };
  assert.equal(popAmount(c, 0), 0);
  assert.equal(popAmount(c, 0.5), 1);
  assert.equal(popAmount(c, 1), 0);
  assert.equal(popAmount(null, 0), 0);
});

test("number keys follow the number pad: 7 is top-left, 3 bottom-right", () => {
  assert.equal(holeForKey("7"), 0); assert.equal(holeForKey("9"), 2);
  assert.equal(holeForKey("5"), 4); assert.equal(holeForKey("1"), 6); assert.equal(holeForKey("3"), 8);
  assert.equal(holeForKey("0"), -1);
});
