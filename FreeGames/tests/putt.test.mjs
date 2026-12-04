import test from "node:test";
import assert from "node:assert/strict";
import { HOLES, G, buildHole, stepBall, shoot, simulate, hitSegment, pointInPoly, onCourse, inWater, courseHoles, parTotal, totalStrokes, scoreName, distanceField, bestShot, CUP_R, CAPTURE_SPEED, BALL_R, MAX_STROKES } from "../logic/putt.js";

const flat = () => buildHole({ name: "t", par: 2, walls: [[0, 0, 20, 0, 20, 20, 0, 20]], tee: [10, 18], cup: [10, 2] });
const ball = (x, y, vx = 0, vy = 0) => ({ x, y, vx, vy, still: false, tunnelCd: 0 });
const runUntilStill = (h, b, maxT = 30) => { let t = 0, ev; while (t < maxT) { ev = stepBall(h, b, t, 1 / 60); t += 1 / 60; if (b.still || ev.holed || ev.water) break; } return { t, ev }; };

test("18 holes with names, pars 2-4, tee and cup on the course and dry", () => {
  assert.equal(HOLES.length, 18);
  assert.equal(new Set(HOLES.map((h) => h.name)).size, 18);
  for (const d of HOLES) {
    const h = buildHole(d);
    assert.ok(d.par >= 2 && d.par <= 4, d.name);
    for (const [x, y] of [h.tee, h.cup]) {
      assert.ok(onCourse(h, x, y), d.name + " point on course");
      assert.ok(!inWater(h, x, y), d.name + " point dry");
    }
    // the ball fits at the tee (not touching a wall)
    const b = ball(h.tee[0], h.tee[1]);
    const S = h.segs;
    for (let i = 0; i < S.length; i += 4) assert.equal(hitSegment({ ...b }, S[i], S[i + 1], S[i + 2], S[i + 3], 0, 0, 0, 0.7), 0);
  }
});

test("par totals per course", () => {
  const f = courseHoles("front"), b = courseHoles("back"), a = courseHoles("all");
  assert.deepEqual(f, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(b.length, 9); assert.equal(b[0], 9);
  assert.equal(a.length, 18);
  assert.equal(parTotal(a), parTotal(f) + parTotal(b));
  assert.equal(parTotal(a), HOLES.reduce((s, h) => s + h.par, 0));
  assert.ok(parTotal(f) >= 22 && parTotal(f) <= 30);
  assert.equal(totalStrokes([2, 3, null, 4]), 9);
  assert.equal(scoreName(1, 3), "Hole in one!");
  assert.equal(scoreName(2, 3), "Birdie!");
  assert.equal(scoreName(5, 3), "Double bogey");
  assert.ok(MAX_STROKES >= 8);
});

test("a rolling ball slows down and stops", () => {
  const h = flat();
  const b = ball(300, 500);
  shoot(b, -Math.PI / 2, 0.5);
  const v0 = Math.hypot(b.vx, b.vy);
  let t = 0, prevV = v0, mono = true;
  while (!b.still && t < 20) { stepBall(h, b, t, 1 / 60); t += 1 / 60; const v = Math.hypot(b.vx, b.vy); if (v > prevV + 1e-9) mono = false; prevV = v; }
  assert.ok(b.still, "stops");
  assert.ok(mono, "speed never increases on flat ground");
  assert.ok(t > 1 && t < 8, "rolls a sensible time: " + t);
  assert.ok(b.y < 500 - 60, "travelled forward");
  // more power → further
  const b2 = ball(300, 590); shoot(b2, -Math.PI / 2, 0.3); runUntilStill(h, b2);
  const b3 = ball(300, 590); shoot(b3, -Math.PI / 2, 0.6); runUntilStill(h, b3);
  assert.ok(590 - b3.y > (590 - b2.y) * 1.5);
});

test("wall reflection: angle in equals angle out, normal speed scaled by restitution", () => {
  const b = { x: 100 - BALL_R + 1, y: 50, vx: 100, vy: 100 };
  const imp = hitSegment(b, 100, 0, 100, 200, 0, 0, 0, 1);
  assert.ok(imp > 0);
  assert.ok(Math.abs(b.vx + 100) < 1e-9 && Math.abs(b.vy - 100) < 1e-9, "45° in, 45° out");
  const c = { x: 100 - BALL_R + 1, y: 50, vx: 100, vy: 60 };
  hitSegment(c, 100, 0, 100, 200, 0, 0, 0, 0.7);
  assert.ok(Math.abs(c.vx + 70) < 1e-9 && Math.abs(c.vy - 60) < 1e-9);
  assert.ok(c.x <= 100 - BALL_R + 1e-9, "pushed out of the wall");
  // full simulation off a side wall keeps going up the green
  const h = flat();
  const d = ball(450, 500);
  shoot(d, -Math.PI / 4, 1); // up and to the right, hits the right wall (x = 600)
  let hit = false;
  for (let t = 0; t < 3 && !hit; t += 1 / 60) { const ev = stepBall(h, d, t, 1 / 60); if (ev.wall > 0) hit = true; }
  assert.ok(hit && d.vx < 0 && d.vy < 0, "bounced back left, still heading up");
});

test("cup captures slow balls and lets fast ones roll over", () => {
  const h = flat();
  const slow = ball(h.cup[0], h.cup[1] + 30); shoot(slow, -Math.PI / 2, 0); slow.vy = -(CAPTURE_SPEED * 0.6);
  assert.ok(runUntilStill(h, slow).ev.holed, "slow ball drops");
  const fast = ball(h.cup[0], h.cup[1] + 30); fast.vy = -600;
  const r = runUntilStill(h, fast);
  assert.ok(!r.ev.holed || r.t > 0.5, "a fast ball does not drop straight away");
  // a ball rolling past at the edge of the cup misses
  const wide = ball(h.cup[0] + CUP_R + BALL_R, h.cup[1] + 40); wide.vy = -120;
  assert.ok(!runUntilStill(h, wide).ev.holed);
});

test("water costs a reset; slopes push; tunnels teleport", () => {
  const brook = buildHole(HOLES[5]);
  const b = ball(3 * G, 10 * G); shoot(b, -Math.PI / 2, 0.6);
  assert.ok(runUntilStill(brook, b).ev.water, "rolled into the brook");
  const lane = buildHole(HOLES[3]);
  const s = ball(5 * G, 7 * G); s.vx = s.vy = 0;
  let t = 0; for (; t < 2; t += 1 / 60) stepBall(lane, s, t, 1 / 60);
  assert.ok(s.y > 7 * G + 20, "a still ball on the steep lane rolls back downhill");
  const burrow = buildHole(HOLES[8]);
  const r = simulate(burrow, 5 * G, 13.6 * G, -Math.PI / 2, 0.45);
  assert.ok(r.y < 8 * G, "went through the tunnel to the top half: " + r.y);
});

test("point in polygon", () => {
  const sq = [0, 0, 10, 0, 10, 10, 0, 10];
  assert.ok(pointInPoly(sq, 5, 5));
  assert.ok(!pointInPoly(sq, 15, 5));
});

test("every hole can be holed within par + 2 by a simple greedy shooter", () => {
  for (const d of HOLES) {
    const h = buildHole(d);
    const field = distanceField(h);
    assert.ok(field.at(h.tee[0], h.tee[1]) < Infinity, d.name + ": cup reachable from tee");
    let x = h.tee[0], y = h.tee[1], strokes = 0, t = 0, holed = false;
    while (strokes < d.par + 2 && !holed) {
      const s = bestShot(h, x, y, t, field, { angles: 32, powers: [0.15, 0.3, 0.45, 0.6, 0.8, 1] });
      strokes++;
      if (s.r.holed) { holed = true; break; }
      if (!s.r.water) { x = s.r.x; y = s.r.y; }
      t += s.r.time;
    }
    assert.ok(holed, `${d.name} (par ${d.par}) not holed in ${strokes}`);
  }
});
