import test from "node:test";
import assert from "node:assert/strict";
import { config, terrain, groundAt, newLander, step, touching, classify, landScore, padUnder, MAX_TILT, FEET, DIFFS } from "../logic/featherfall.js";

test("terrain: 2–4 flat pads inside the moon, deterministic per seed", () => {
  for (let seed = 1; seed <= 60; seed++) {
    for (const [w, hgt] of [[1000, 600], [600, 1000]]) {
      const t = terrain(seed, 1 + (seed % 7), w, hgt, seed % 3);
      assert.ok(t.pads.length >= 2 && t.pads.length <= 4);
      assert.equal(t.pts[0][0], 0); assert.equal(t.pts[t.pts.length - 1][0], w);
      for (let i = 1; i < t.pts.length; i++) assert.ok(t.pts[i][0] >= t.pts[i - 1][0], "x ascending");
      for (const [, y] of t.pts) assert.ok(y > 0 && y < hgt);
      const widths = {};
      for (const p of t.pads) {
        assert.ok(p.x0 >= 0 && p.x1 <= w && p.x1 > p.x0);
        assert.ok([2, 3, 5].includes(p.mult));
        for (let x = p.x0; x <= p.x1; x += 5) assert.equal(groundAt(t, x), p.y, "pad is flat");
        widths[p.mult] = p.x1 - p.x0;
      }
      if (widths[2] && widths[3]) assert.ok(widths[2] > widths[3]);
      if (widths[3] && widths[5]) assert.ok(widths[3] > widths[5]);
      // pads don't overlap
      const ps = t.pads.slice().sort((a, b) => a.x0 - b.x0);
      for (let i = 1; i < ps.length; i++) assert.ok(ps[i].x0 > ps[i - 1].x1);
    }
  }
  assert.deepEqual(terrain(42, 2, 1000), terrain(42, 2, 1000));
  assert.notDeepEqual(terrain(42, 2, 1000), terrain(43, 2, 1000));
});

test("physics: gravity pulls, upright thrust beats gravity, fuel runs out", () => {
  const cfg = config(1, 1);
  const s = { x: 500, y: 100, vx: 0, vy: 0, angle: 0, fuel: cfg.fuel };
  for (let i = 0; i < 20; i++) step(s, {}, 0.05, cfg);
  assert.ok(s.vy > 0 && s.y > 100);
  const vy0 = s.vy;
  for (let i = 0; i < 20; i++) step(s, { thrust: true }, 0.05, cfg);
  assert.ok(s.vy < vy0, "thrust slows the fall");
  assert.ok(s.fuel < cfg.fuel);
  s.fuel = 1;
  step(s, { thrust: true }, 0.05, cfg);
  assert.equal(s.fuel, 0);
  const v = s.vy; step(s, { thrust: true }, 0.05, cfg);
  assert.ok(s.vy > v, "no fuel = no thrust");
  // tilted thrust pushes sideways
  const t = { x: 500, y: 100, vx: 0, vy: 0, angle: 0.5, fuel: 100 };
  step(t, { thrust: true }, 0.1, cfg);
  assert.ok(t.vx > 0);
  // gravity rises per moon but stays beatable
  assert.ok(config(1, 4).grav > config(1, 1).grav);
  for (let d = 0; d < 3; d++) assert.ok(config(d, 30).grav < DIFFS[d].thrust);
});

test("rotation clamps and down levels the lander", () => {
  const cfg = config(0, 1);
  const s = { x: 0, y: 0, vx: 0, vy: 0, angle: 0, fuel: 0 };
  for (let i = 0; i < 100; i++) step(s, { right: true }, 0.05, cfg);
  assert.equal(s.angle, MAX_TILT);
  for (let i = 0; i < 100; i++) step(s, { level: true }, 0.05, cfg);
  assert.equal(s.angle, 0);
  for (let i = 0; i < 100; i++) step(s, { left: true }, 0.05, cfg);
  assert.equal(s.angle, -MAX_TILT);
});

test("landing: safe vs too fast vs drifting vs tilted vs off the pad", () => {
  const t = terrain(7, 1, 1000);
  const cfg = config(1, 1);
  const p = t.pads[0], cx = (p.x0 + p.x1) / 2;
  const at = (o) => ({ x: cx, y: p.y - FEET, vx: 0, vy: 5, angle: 0, fuel: 100, ...o });
  assert.ok(touching(at({}), t));
  assert.equal(classify(at({}), t, cfg).result, "safe");
  assert.equal(classify(at({}), t, cfg).pad, p);
  assert.equal(classify(at({ vy: cfg.vy + 1 }), t, cfg).result, "fast");
  assert.equal(classify(at({ vx: cfg.vx + 1 }), t, cfg).result, "drift");
  assert.equal(classify(at({ angle: cfg.tilt + 0.05 }), t, cfg).result, "tilt");
  assert.equal(classify(at({ x: p.x1 + 3 }), t, cfg).result, "rock");
  assert.equal(padUnder(t, p.x0 - 20), null);
  assert.ok(!touching({ x: cx, y: 10, vx: 0, vy: 0, angle: 0 }, t));
  // the start position is in the air
  const s = newLander(t, () => 0.5);
  assert.ok(!touching(s, t));
});

test("scoring: multiplier × base × moon plus a fuel bonus", () => {
  assert.equal(landScore(2, 0, 1), 200);
  assert.equal(landScore(5, 0, 1), 500);
  assert.equal(landScore(3, 500, 2), 650);
  assert.ok(landScore(5, 0) > landScore(3, 0));
});
