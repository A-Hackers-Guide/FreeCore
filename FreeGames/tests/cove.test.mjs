import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../lib/rng.js";
import { FISH, TIMES, RARITY, timeOfDay, candidates, pickBite, newFight, tensionStep, scoreFish, logCatch, waitTime, byId } from "../logic/cove.js";

test("fish table: 20+ unique species with sane data", () => {
  assert.ok(FISH.length >= 20);
  assert.equal(new Set(FISH.map((f) => f.id)).size, FISH.length);
  assert.equal(new Set(FISH.map((f) => f.name)).size, FISH.length);
  for (const f of FISH) {
    assert.ok(f.min > 0 && f.max > f.min, f.id);
    assert.ok(RARITY[f.rarity], f.id);
    assert.ok(f.times.length && f.times.every((t) => TIMES.includes(t)), f.id);
    assert.ok(f.depth[0] >= 0 && f.depth[1] <= 1 && f.depth[0] < f.depth[1], f.id);
    assert.ok(f.pull > 0 && f.pull <= 1);
  }
  for (const r of Object.keys(RARITY)) assert.ok(FISH.some((f) => f.rarity === r), "has " + r);
});

test("every species can bite somewhere at some time", () => {
  for (const f of FISH) {
    let ok = false;
    for (const t of TIMES) for (let d = 0; d <= 1.0001; d += 0.05) if (candidates(t, d).some((c) => c.fish === f)) ok = true;
    assert.ok(ok, f.id);
  }
});

test("time of day cycles dawn → day → dusk → night", () => {
  assert.equal(timeOfDay(0).name, "dawn");
  assert.equal(timeOfDay(50).name, "day");
  assert.equal(timeOfDay(100).name, "dusk");
  assert.equal(timeOfDay(170).name, "night");
  assert.equal(timeOfDay(185).name, "dawn");
});

test("bite selection respects time and depth and is seed-deterministic", () => {
  const a = mulberry32(5), b = mulberry32(5);
  for (let i = 0; i < 50; i++) assert.deepEqual(pickBite(a, "night", 0.9), pickBite(b, "night", 0.9));
  const rng = mulberry32(11);
  const counts = {};
  for (let i = 0; i < 4000; i++) {
    const { fish, size } = pickBite(rng, "day", 0.3);
    assert.ok(fish.times.includes("day"), fish.id);
    assert.ok(size >= fish.min && size <= fish.max);
    counts[fish.rarity] = (counts[fish.rarity] || 0) + 1;
  }
  assert.ok((counts.common || 0) > (counts.uncommon || 0) && (counts.uncommon || 0) > (counts.rare || 0));
  // the legendary night fish only shows up deep at night
  const r2 = mulberry32(3);
  let moon = 0;
  for (let i = 0; i < 3000; i++) if (pickBite(r2, "night", 1).fish.id === "moonwhisker") moon++;
  assert.ok(moon > 0);
  for (let i = 0; i < 500; i++) assert.notEqual(pickBite(r2, "day", 1).fish.id, "moonwhisker");
  assert.ok(waitTime(mulberry32(1), 0.5) > 1);
});

test("tension: always reeling snaps a strong fish, never reeling loses it, careful reeling lands every species", () => {
  const dt = 1 / 30;
  const run = (fish, policy, seed) => {
    const rng = mulberry32(seed), st = newFight(fish, 0.8, rng);
    for (let i = 0; i < 30 * 120; i++) { const r = tensionStep(st, policy(st), dt, rng); if (r !== "fight") return r; }
    return "timeout";
  };
  assert.equal(run(byId.cobblejaw, () => true, 1), "snap");
  assert.equal(run(byId.pebble, () => false, 1), "escaped");
  for (const f of FISH) for (const seed of [1, 2, 3]) {
    let reel = true;
    const careful = (st) => { if (st.tension > 0.72) reel = false; else if (st.tension < 0.35) reel = true; return reel; };
    assert.equal(run(f, careful, seed), "caught", f.id + " seed " + seed);
  }
});

test("scoring and the collection log", () => {
  const f = byId.thistle;
  assert.ok(scoreFish(f, f.max) > scoreFish(f, f.min));
  assert.ok(scoreFish(byId.moonwhisker, 90) > scoreFish(byId.pebble, 18));
  const log = {};
  assert.equal(logCatch(log, f, 50), true);
  assert.equal(logCatch(log, f, 70), false);
  assert.equal(logCatch(log, f, 45), false);
  assert.deepEqual(log.thistle, { n: 3, best: 70 });
});
