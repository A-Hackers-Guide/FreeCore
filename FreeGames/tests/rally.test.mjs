import test from "node:test";
import assert from "node:assert/strict";
import { TRACKS, buildTrack, nearest, pointAt, wrapDelta, createProgress, updateProgress, raceOrder, newCar, stepCar, surfaceAt, aiInput, wallCheck, collideCars, ghostPose, fmtLap } from "../logic/rally.js";

const built = TRACKS.map((t) => buildTrack(t));

test("at least 6 tracks with unique ids and names", () => {
  assert.ok(TRACKS.length >= 6);
  assert.equal(new Set(TRACKS.map((t) => t.id)).size, TRACKS.length);
  assert.equal(new Set(TRACKS.map((t) => t.name)).size, TRACKS.length);
});

test("tracks are closed loops with even sampling", () => {
  for (const tr of built) {
    const n = tr.n;
    assert.ok(tr.len > 2500, tr.name + " long enough");
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, d = Math.hypot(tr.x[j] - tr.x[i], tr.y[j] - tr.y[i]);
      assert.ok(Math.abs(d - tr.ds) < tr.ds * 0.25, `${tr.name}: segment ${i} is ${d}`);
      sum += d;
    }
    assert.ok(Math.abs(sum - tr.len) < tr.len * 0.01, "closing segment joins the start");
    // tangents are unit length, normals perpendicular
    for (let i = 0; i < n; i += 7) {
      assert.ok(Math.abs(Math.hypot(tr.tx[i], tr.ty[i]) - 1) < 1e-9);
      assert.ok(Math.abs(tr.tx[i] * tr.nx[i] + tr.ty[i] * tr.ny[i]) < 1e-9);
    }
  }
});

test("roads never overlap themselves (asphalt + kerbs stay apart)", () => {
  for (const tr of built) {
    const n = tr.n, minGap = tr.width + 30;
    for (let i = 0; i < n; i += 2) for (let j = i + 2; j < n; j += 2) {
      const along = Math.min(Math.abs(i - j), n - Math.abs(i - j)) * tr.ds;
      if (along < tr.width * 3) continue;
      const d = Math.hypot(tr.x[i] - tr.x[j], tr.y[i] - tr.y[j]);
      assert.ok(d > minGap, `${tr.name}: samples ${i} and ${j} only ${d.toFixed(0)} apart`);
    }
    // corners are not too tight for the road width
    for (let i = 0; i < n; i++) assert.ok(Math.abs(tr.curv[i]) * (tr.width / 2) < 1.0, `${tr.name}: hairpin too tight at ${i}`);
  }
});

test("nearest point and progress math", () => {
  const tr = built[0];
  for (const s of [0, 123.4, tr.len / 3, tr.len - 5]) {
    const p = pointAt(tr, s, 20);
    const r = nearest(tr, p.x, p.y);
    assert.ok(Math.abs(wrapDelta(r.s - s, tr.len)) < 2, `s ${s} -> ${r.s}`);
    assert.ok(Math.abs(r.lat - 20) < 1.5, "lateral offset " + r.lat);
    const h = nearest(tr, p.x, p.y, r.i + 5, 20, {});
    assert.ok(Math.abs(wrapDelta(h.s - s, tr.len)) < 2, "windowed search agrees");
  }
  assert.equal(surfaceAt(tr, 0), "road");
  assert.equal(surfaceAt(tr, tr.width / 2 + 4), "kerb");
  assert.equal(surfaceAt(tr, -tr.width), "grass");
  assert.equal(wrapDelta(10, 100), 10);
  assert.equal(wrapDelta(95, 100), -5);
  assert.equal(wrapDelta(-95, 100), 5);
});

test("laps count only after every checkpoint, crossing the line both ways", () => {
  const tr = built[1], L = tr.len;
  const pr = createProgress(tr, L - 30); // on the grid, just behind the line
  assert.ok(Math.abs(pr.prog + 30) < 1e-9);
  let laps = 0;
  for (let s = L - 30; s < L - 30 + L * 3 + 50; s += 12) if (updateProgress(pr, tr, s % L)) laps++;
  assert.equal(laps, 3);
  assert.equal(pr.lap, 3);
  // wiggling back and forth over the start line doesn't count laps
  const p2 = createProgress(tr, L - 30);
  let l2 = 0;
  for (let k = 0; k < 20; k++) { if (updateProgress(p2, tr, 5)) l2++; if (updateProgress(p2, tr, L - 20)) l2++; }
  assert.equal(l2, 0);
  // cutting across: a jump of half a lap is clamped, so no shortcut
  const p3 = createProgress(tr, 0);
  updateProgress(p3, tr, 30);
  updateProgress(p3, tr, L / 2);
  assert.ok(p3.prog < 120, "shortcut ignored: " + p3.prog);
  // race order
  const cars = [{ pr: { prog: 100 } }, { pr: { prog: 300 } }, { pr: { prog: 50 }, finish: 80 }];
  assert.deepEqual(raceOrder(cars).map((c) => c.pr.prog), [50, 300, 100]);
});

test("car physics: accelerates to a top speed, brakes, grass is slow", () => {
  const c = newCar(0, 0, 0);
  for (let i = 0; i < 600; i++) stepCar(c, { steer: 0, throttle: 1, brake: 0 }, "road", 1 / 60);
  assert.ok(c.speed > 300 && c.speed < 360, "top speed " + c.speed);
  assert.ok(Math.abs(c.y) < 1e-6, "drives straight");
  const g = newCar(0, 0, 0);
  for (let i = 0; i < 600; i++) stepCar(g, { steer: 0, throttle: 1, brake: 0 }, "grass", 1 / 60);
  assert.ok(g.speed < c.speed * 0.55, "grass top speed " + g.speed);
  let t = 0;
  while (c.speed > 1 && t < 5) { stepCar(c, { steer: 0, throttle: 0, brake: 1 }, "road", 1 / 60); t += 1 / 60; }
  assert.ok(t < 1.2, "brakes in " + t);
  // steering turns the car; boost raises top speed
  const s = newCar(0, 0, 0);
  for (let i = 0; i < 60; i++) stepCar(s, { steer: 0, throttle: 1, brake: 0 }, "road", 1 / 60);
  for (let i = 0; i < 30; i++) stepCar(s, { steer: 1, throttle: 1, brake: 0 }, "road", 1 / 60);
  assert.ok(s.a > 0.5, "turned right (positive angle): " + s.a);
  const b = newCar(0, 0, 0); b.boost = 3;
  for (let i = 0; i < 170; i++) stepCar(b, { steer: 0, throttle: 1, brake: 0 }, "road", 1 / 60);
  assert.ok(b.speed > 360, "boost speed " + b.speed);
});

test("walls and car contacts push apart", () => {
  const tr = built[0];
  const p = pointAt(tr, 200, tr.width / 2 + 120);
  const c = newCar(p.x, p.y, 0);
  const near = nearest(tr, c.x, c.y);
  wallCheck(c, tr, near);
  const after = nearest(tr, c.x, c.y);
  assert.ok(Math.abs(after.lat) <= tr.width / 2 + 71);
  const a = newCar(0, 0, 0), b2 = newCar(10, 0, 0);
  a.vx = 100;
  collideCars(a, b2);
  assert.ok(Math.hypot(b2.x - a.x, b2.y - a.y) >= 23.99);
  assert.ok(b2.vx > 0 && a.vx < 100);
});

test("the AI drives a full lap of every track without leaving the road for long", () => {
  for (const tr of built) {
    const st = pointAt(tr, tr.len - 40);
    const c = newCar(st.x, st.y, st.a);
    const pr = createProgress(tr, tr.len - 40);
    let near = nearest(tr, c.x, c.y), t = 0, off = 0, lapT = null;
    while (t < 120) {
      aiInput(c, tr, near, 1, 0, c.ctl || (c.ctl = {}));
      stepCar(c, c.ctl, surfaceAt(tr, near.lat), 1 / 60);
      near = nearest(tr, c.x, c.y, near.i, 40);
      wallCheck(c, tr, near);
      if (surfaceAt(tr, near.lat) === "grass") off += 1 / 60;
      if (updateProgress(pr, tr, near.s)) { lapT = t; break; }
      t += 1 / 60;
    }
    assert.ok(lapT != null, tr.name + ": AI finished a lap");
    assert.ok(lapT < tr.len / 150, `${tr.name}: lap ${lapT.toFixed(1)}s is quick enough`);
    assert.ok(off < 3, `${tr.name}: AI was off the road for ${off.toFixed(1)}s`);
  }
});

test("ghost replay interpolates samples", () => {
  const g = { lap: 2000, pts: [0, 0, 0, 10, 0, 0, 20, 10, 157] };
  const p = ghostPose(g, 0.05);
  assert.ok(Math.abs(p.x - 5) < 1e-9 && p.y === 0);
  const q = ghostPose(g, 99);
  assert.equal(q.x, 20);
  assert.equal(fmtLap(83456), "1:23.46");
});
