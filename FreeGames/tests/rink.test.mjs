import { test } from "node:test";
import assert from "node:assert/strict";
import { RW, RL, PR, MR, GW, TARGET, makePuck, makeMallet, stepPuck, collide, clampMallet, aiTarget, steer, addPoint, inMouth } from "../logic/rink.js";

test("puck reflects off the side walls", () => {
  const p = makePuck(PR + 2, RL / 2, -500, 0);
  const r = stepPuck(p, 0.02, 0);
  assert.equal(r.wall, true);
  assert.ok(p.vx > 0, "x velocity flipped");
  assert.ok(p.x >= PR);
  const q = makePuck(RW - PR - 2, RL / 2, 500, 100);
  stepPuck(q, 0.02, 0);
  assert.ok(q.vx < 0 && q.vy > 0);
});

test("puck bounces off the end wall outside the goal mouth", () => {
  const p = makePuck(PR + 5, PR + 3, 0, -600);
  assert.equal(inMouth(p.x), false);
  const r = stepPuck(p, 0.02, 0);
  assert.equal(r.wall, true); assert.equal(r.goal, null);
  assert.ok(p.vy > 0);
});

test("goal detection: through the mouth scores for the attacker", () => {
  const p = makePuck(RW / 2, PR + 2, 0, -900);
  let goal = null;
  for (let i = 0; i < 20 && goal == null; i++) goal = stepPuck(p, 0.01, 0).goal;
  assert.equal(goal, 0, "bottom player scores in the top goal");
  const q = makePuck(RW / 2 + GW / 4, RL - PR - 2, 0, 900);
  goal = null;
  for (let i = 0; i < 20 && goal == null; i++) goal = stepPuck(q, 0.01, 0).goal;
  assert.equal(goal, 1);
});

test("mallet hit reflects the puck and transfers mallet velocity", () => {
  const m = makeMallet(0); m.x = 200; m.y = 500; m.vx = 0; m.vy = 0;
  const p = makePuck(200, 500 - PR - MR + 4, 0, 300); // moving down into a still mallet
  const s = collide(p, m);
  assert.ok(s > 0);
  assert.ok(p.vy < 0, "bounced back up");
  assert.ok(Math.hypot(p.x - m.x, p.y - m.y) >= PR + MR - 1e-6, "pushed out");
  // a still puck hit by a moving mallet takes on speed
  const m2 = { x: 200, y: 500, vx: 0, vy: -800 };
  const p2 = makePuck(200, 500 - PR - MR + 3, 0, 0);
  collide(p2, m2);
  assert.ok(p2.vy < -800, "faster than the mallet thanks to the bounce");
  // no contact = no change
  const p3 = makePuck(10 + PR, 10 + PR, 5, 5);
  assert.equal(collide(p3, m2), 0); assert.equal(p3.vx, 5);
});

test("mallets stay in their half", () => {
  const m = { x: -50, y: 10, vx: 0, vy: 0 };
  clampMallet(m, 0);
  assert.ok(m.x >= MR && m.y >= RL / 2 + MR);
  const t = { x: 9999, y: 9999 };
  clampMallet(t, 1);
  assert.ok(t.x <= RW - MR && t.y <= RL / 2 - MR);
});

test("AI defends in front of its goal and attacks a slow puck in its half", () => {
  const m = makeMallet(1);
  const far = aiTarget(makePuck(100, 600, 0, -400), m, 1, 2, 0);
  assert.ok(far.y < RL / 4, "stays near own goal");
  const near = aiTarget(makePuck(200, 250, 0, 0), { x: 200, y: 90 }, 1, 2, 0);
  assert.equal(near.strike, true, "behind the puck: strike");
  assert.ok(near.y > 250 - 1, "drives through the puck toward the far goal");
  // steering respects the max speed
  const s = steer({ x: 0, y: 0, vx: 0, vy: 0 }, 100, 0, 500, 0.1);
  assert.equal(s.x, 50); assert.equal(s.vx, 500);
});

test("scoring to 7", () => {
  const score = [0, 0];
  let w = null;
  for (let i = 0; i < TARGET - 1; i++) assert.equal(addPoint(score, 1), null);
  for (let i = 0; i < TARGET - 1; i++) addPoint(score, 0);
  w = addPoint(score, 0);
  assert.equal(w, 0); assert.deepEqual(score, [7, 6]);
});

test("simulated rally never leaves the rink except through a goal", () => {
  const p = makePuck(RW / 2, RL / 2, 1300, 900);
  for (let i = 0; i < 2000; i++) {
    const r = stepPuck(p, 1 / 240, 0);
    if (r.goal != null) { assert.ok(Math.abs(p.x - RW / 2) < GW / 2); return; }
    assert.ok(p.x >= PR - 1e-9 && p.x <= RW - PR + 1e-9);
  }
});
