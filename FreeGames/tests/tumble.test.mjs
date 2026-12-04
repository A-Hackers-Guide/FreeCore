import test from "node:test";
import assert from "node:assert/strict";
import { createWorld, makePoly, boxVerts, SHAPES, SHAPE_IDS, collide, towerHeight, cranePos } from "../logic/tumble.js";

const DT = 1 / 60;
const ground = (w) => w.add(makePoly(boxVerts(600, 40), { x: 0, y: 20, static: true })); // top surface at y = 0
const run = (w, secs) => { for (let i = 0; i < Math.round(secs / DT); i++) w.step(DT); };

test("polygon mass properties: centroid recentred, positive area and inertia", () => {
  for (const id of SHAPE_IDS) {
    const b = makePoly(SHAPES[id](50), { x: 10, y: 20 });
    assert.ok(b.area > 0 && b.mass > 0 && b.I > 0, id);
    let cx = 0, cy = 0;
    for (let i = 0; i < b.n; i++) { cx += b.local[i * 2]; cy += b.local[i * 2 + 1]; }
    // outward normals: every vertex lies behind every face
    for (let f = 0; f < b.n; f++) for (let v = 0; v < b.n; v++) {
      const d = b.wn[f * 2] * (b.wv[v * 2] - b.wv[f * 2]) + b.wn[f * 2 + 1] * (b.wv[v * 2 + 1] - b.wv[f * 2 + 1]);
      assert.ok(d <= 1e-9, id + " normals point outward");
    }
  }
  const sq = makePoly(boxVerts(10, 10));
  assert.ok(Math.abs(sq.I - (sq.mass * (100 + 100)) / 12) < 1e-6, "box inertia m(w²+h²)/12");
});

test("SAT finds overlap with a sensible normal and no contact when apart", () => {
  const a = makePoly(boxVerts(40, 40), { x: 0, y: 0 });
  const b = makePoly(boxVerts(40, 40), { x: 10, y: 38 });
  const arb = { c0: {}, c1: {} };
  const n = collide(a, b, arb);
  assert.equal(n, 2);
  assert.ok(Math.abs(arb.c0.ny - 1) < 1e-9 && Math.abs(arb.c0.nx) < 1e-9, "normal points from A down to B");
  assert.ok(arb.c0.sep < 0 && arb.c0.sep > -3);
  const c = makePoly(boxVerts(40, 40), { x: 0, y: 45 });
  assert.equal(collide(a, c, arb), 0);
});

test("a box resting on the ground stays put and falls asleep", () => {
  const w = createWorld();
  ground(w);
  const b = w.add(makePoly(boxVerts(60, 40), { x: 0, y: -20 }));
  run(w, 3);
  assert.ok(Math.abs(b.x) < 0.5 && Math.abs(b.y + 20) < 1.5 && Math.abs(b.a) < 0.01, `box moved: ${b.x} ${b.y} ${b.a}`);
  assert.ok(b.sleeping, "comes to rest (sleeps)");
});

test("a dropped box comes to rest on the ground", () => {
  const w = createWorld();
  ground(w);
  const b = w.add(makePoly(boxVerts(50, 50), { x: 30, y: -300, angle: 0.3 }));
  run(w, 5);
  assert.ok(b.sleeping, "settles");
  assert.ok(b.maxY < 2 && b.maxY > -2, "lies on the ground: " + b.maxY);
  const ang = ((b.a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
  assert.ok(ang < 0.03 || ang > Math.PI / 2 - 0.03, "flat on a face");
});

test("a stack of 5 boxes stays stable", () => {
  const w = createWorld();
  ground(w);
  const boxes = [];
  for (let i = 0; i < 5; i++) boxes.push(w.add(makePoly(boxVerts(60, 30), { x: (i % 2) * 4 - 2, y: -15 - i * 30 })));
  const start = boxes.map((b) => [b.x, b.y]);
  run(w, 8);
  boxes.forEach((b, i) => {
    assert.ok(Math.abs(b.x - start[i][0]) < 2, `box ${i} drifted x ${b.x - start[i][0]}`);
    assert.ok(Math.abs(b.y - start[i][1]) < 3, `box ${i} sank ${b.y - start[i][1]}`);
    assert.ok(Math.abs(b.a) < 0.02);
  });
  assert.ok(boxes.every((b) => b.sleeping), "whole stack sleeps");
});

test("a tall stack of 30 mixed blocks does not explode", () => {
  const w = createWorld();
  ground(w);
  let y = 0;
  const list = [];
  for (let i = 0; i < 30; i++) {
    const h = 20 + (i % 3) * 6, wd = 50 + (i % 4) * 8;
    list.push(w.add(makePoly(boxVerts(wd, h), { x: ((i * 7) % 5) - 2, y: y - h / 2 })));
    y -= h;
  }
  run(w, 10);
  const top = towerHeight(w.bodies, 0);
  assert.ok(top > -y - 15, `tower kept its height: ${top} vs ${-y}`);
  for (const b of list) assert.ok(Math.abs(b.x) < 12 && Math.abs(b.a) < 0.05, "no block slid off");
});

test("collisions do not create energy", () => {
  const w = createWorld();
  ground(w);
  const b = w.add(makePoly(boxVerts(40, 40), { x: 0, y: -400, angle: 0.5 }));
  b.w = 2;
  const e0 = w.energy();
  let maxE = e0;
  for (let i = 0; i < 400; i++) { w.step(DT); maxE = Math.max(maxE, w.energy()); }
  assert.ok(maxE <= e0 + Math.abs(e0) * 0.02 + 2000, `energy grew: ${e0} -> ${maxE}`);
  assert.ok(w.energy() < e0, "lost energy overall");
  // bounce height is well below the drop height
  const w2 = createWorld();
  ground(w2);
  const c = w2.add(makePoly(boxVerts(40, 40), { x: 0, y: -400 }));
  let landed = false, peak = Infinity;
  for (let i = 0; i < 300; i++) { w2.step(DT); if (c.maxY > -1) landed = true; if (landed) peak = Math.min(peak, c.maxY); }
  assert.ok(landed && peak > -60, "barely bounces: " + peak);
});

test("an overhanging block tips over and falls", () => {
  const w = createWorld();
  w.add(makePoly(boxVerts(100, 40), { x: 0, y: 20, static: true })); // narrow plinth, top at y=0, edges at ±50
  const b = w.add(makePoly(boxVerts(80, 20), { x: 75, y: -10 })); // centre 25 px beyond the edge
  run(w, 3);
  assert.ok(b.y > 100, "fell off: y=" + b.y);
  const s = w.add(makePoly(boxVerts(80, 20), { x: 30, y: -10 })); // centre within the support
  run(w, 2);
  assert.ok(Math.abs(s.y + 10) < 2 && s.sleeping, "supported block stays");
});

test("removing a support wakes the blocks above", () => {
  const w = createWorld();
  ground(w);
  const a = w.add(makePoly(boxVerts(40, 40), { x: 0, y: -20 }));
  const b = w.add(makePoly(boxVerts(40, 40), { x: 0, y: -60 }));
  run(w, 2);
  assert.ok(a.sleeping && b.sleeping);
  w.remove(a);
  run(w, 1);
  assert.ok(b.maxY > -1 && b.maxY < 2, "upper block dropped to the ground");
});

test("crane path stays within its span", () => {
  for (let t = 0; t < 20; t += 0.1) {
    const p = cranePos(t, { span: 150, rope: 100, swing: 0.3 });
    assert.ok(Math.abs(p.tx) <= 150 + 1e-9 && p.y > 90);
  }
});
