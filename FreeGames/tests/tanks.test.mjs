import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../lib/rng.js";
import { genArena, connected, isWall, castRay, reflect, ricochetPath, stepShell, moveCircle, circleHitsWall, shellHitsTank, lineOfSight, nextStep, findShot, pathHits, TANK_R } from "../logic/tanks.js";

const empty = (cols, rows) => {
  const a = { cols, rows, walls: new Uint8Array(cols * rows) };
  for (let x = 0; x < cols; x++) { a.walls[x] = 1; a.walls[(rows - 1) * cols + x] = 1; }
  for (let y = 0; y < rows; y++) { a.walls[y * cols] = 1; a.walls[y * cols + cols - 1] = 1; }
  return a;
};

test("generated arenas: border, open spawns, every free cell connected", () => {
  for (let seed = 1; seed <= 40; seed++) for (const [c, r] of [[19, 11], [11, 15], [15, 13]]) {
    const a = genArena(mulberry32(seed), c, r, 0.18);
    assert.ok(connected(a), "connected seed " + seed);
    for (let x = 0; x < c; x++) assert.ok(isWall(a, x, 0) && isWall(a, x, r - 1));
    for (const [sx, sy] of a.spawns) assert.ok(!circleHitsWall(a, sx, sy, TANK_R), "spawn clear");
    let blocks = 0; for (let y = 1; y < r - 1; y++) for (let x = 1; x < c - 1; x++) blocks += a.walls[y * c + x];
    assert.ok(blocks > 4, "has some cover");
  }
});

test("connectivity check catches a sealed room", () => {
  const a = empty(7, 7);
  assert.equal(connected(a), true);
  for (let y = 1; y < 6; y++) a.walls[y * 7 + 3] = 1; // full wall splits the room
  assert.equal(connected(a), false);
});

test("ray cast finds the wall and its normal; reflection flips the right axis", () => {
  const a = empty(10, 6);
  const h = castRay(a, 2.5, 3.5, 1, 0);
  assert.ok(Math.abs(h.x - 9) < 1e-9 && h.nx === -1 && h.ny === 0);
  const v = castRay(a, 2.5, 3.5, 0, -1);
  assert.ok(Math.abs(v.y - 1) < 1e-9 && v.ny === 1);
  assert.deepEqual(reflect(1, 1, -1, 0), [-1, 1]);
  assert.deepEqual(reflect(0.6, -0.8, 0, 1), [0.6, 0.8]);
});

test("ricochet path banks once and twice", () => {
  const a = empty(10, 10);
  const p1 = ricochetPath(a, 5, 5, Math.PI / 4, 1);
  assert.equal(p1.length, 3);
  const [bx, by] = p1[1];
  assert.ok(Math.abs(bx - 9) < 1e-6 || Math.abs(by - 9) < 1e-6, "first bounce on a wall");
  assert.equal(ricochetPath(a, 5, 5, 0.3, 2).length, 4);
});

test("shells bounce off walls then die after the allowed ricochets", () => {
  const a = empty(8, 5);
  const s = { x: 6.5, y: 2.5, vx: 5, vy: 0, bounces: 0 };
  let r = "ok", n = 0;
  while (r !== "bounce" && n++ < 100) r = stepShell(a, s, 0.02, 1);
  assert.equal(r, "bounce"); assert.ok(s.vx < 0);
  while (r !== "dead" && n++ < 400) r = stepShell(a, s, 0.02, 1);
  assert.equal(r, "dead"); assert.equal(s.bounces, 2);
  const t = { x: 6.5, y: 2.5, vx: 5, vy: 0, bounces: 0 };
  let deaths = 0, bounces = 0;
  for (let i = 0; i < 400 && !deaths; i++) { const q = stepShell(a, t, 0.02, 2); if (q === "bounce") bounces++; if (q === "dead") deaths++; }
  assert.equal(bounces, 2);
});

test("tank movement slides along walls and never enters them", () => {
  const a = empty(8, 8);
  a.walls[3 * 8 + 4] = 1;
  let [x, y] = [2.5, 3.5];
  for (let i = 0; i < 100; i++) { [x, y] = moveCircle(a, x, y, 0.1, 0); assert.ok(!circleHitsWall(a, x, y, TANK_R)); }
  assert.ok(x < 4, "blocked by the block");
});

test("hit detection and line of sight", () => {
  assert.equal(shellHitsTank({ x: 1, y: 1 }, { x: 1.3, y: 1 }), true);
  assert.equal(shellHitsTank({ x: 1, y: 1 }, { x: 2, y: 1 }), false);
  const a = empty(10, 6);
  assert.equal(lineOfSight(a, 1.5, 2.5, 8.5, 2.5), true);
  a.walls[2 * 10 + 5] = 1;
  assert.equal(lineOfSight(a, 1.5, 2.5, 8.5, 2.5), false);
  assert.equal(lineOfSight(a, 1.5, 4.5, 8.5, 4.5), true);
});

test("AI pathing and shot finding (direct and ricochet)", () => {
  const a = empty(10, 7);
  for (let y = 1; y < 5; y++) a.walls[y * 10 + 5] = 1; // wall with a gap at the bottom row
  const n = nextStep(a, 2, 2, 8, 2);
  assert.ok(n && Math.abs(n[0] - 2) + Math.abs(n[1] - 2) === 1);
  // walking the path reaches the target
  let c = [2, 2];
  for (let i = 0; i < 40 && !(c[0] === 8 && c[1] === 2); i++) c = nextStep(a, c[0], c[1], 8, 2);
  assert.deepEqual(c, [8, 2]);
  const me = { x: 2.5, y: 2.5 }, foe = { x: 8.5, y: 2.5 };
  assert.equal(findShot(a, me, foe, 1, 0), null, "no direct shot");
  const bank = findShot(a, me, foe, 2, 720);
  assert.ok(bank && bank.bank, "finds a ricochet");
  const pts = ricochetPath(a, me.x, me.y, bank.angle, 2, 40);
  assert.ok(pathHits(pts, foe.x, foe.y, TANK_R) >= 1);
  const open = empty(10, 7);
  assert.equal(findShot(open, me, foe, 1, 0).bank, false);
});
