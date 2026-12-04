import test from "node:test";
import assert from "node:assert/strict";
import { LEVELS, WORLDS, TS, PHYS, TILE_CHARS, parseLevel, createWorld, stepWorld, validateRows, reachable, goalReachable, encodeLevel, decodeLevel, blankRows, resizeRows } from "../logic/peaks.js";

const idle = { left: false, right: false, jump: false, jumpPressed: false, down: false };
const run = (w, inp, secs, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) stepWorld(w, inp, dt); w.events.length = 0; return w; };
const lvFrom = (rows) => parseLevel({ rows });

test("12+ levels across 3 worlds, unique ids, rectangular, valid tiles", () => {
  assert.ok(LEVELS.length >= 12);
  assert.equal(new Set(LEVELS.map((l) => l.id)).size, LEVELS.length);
  for (const theme of WORLDS.map((w) => w.theme)) assert.ok(LEVELS.filter((l) => l.theme === theme).length >= 4, theme);
  for (const l of LEVELS) {
    const w = l.rows[0].length;
    for (const r of l.rows) assert.equal(r.length, w, `${l.id} not rectangular`);
    assert.deepEqual(validateRows(l.rows), [], l.id);
    for (const r of l.rows) for (const c of r) assert.ok(TILE_CHARS.includes(c));
  }
});

test("every level has a start and a goal standing on something, goal + berries reachable", () => {
  for (const d of LEVELS) {
    const lv = parseLevel(d);
    assert.ok(lv.start && lv.goal, d.id);
    assert.ok(lv.berries.length >= 3, `${d.id} has berries`);
    const below = lv.grid[lv.goal.y + 1]?.[lv.goal.x];
    assert.ok(["#", "I", "="].includes(below), `${d.id} flag needs ground below, got ${below}`);
    assert.ok(goalReachable(lv), `${d.id} goal unreachable`);
    const { stands, touched } = reachable(lv);
    for (const b of lv.berries) { const k = b.y * lv.w + b.x; assert.ok(stands.has(k) || touched.has(k), `${d.id} berry ${b.x},${b.y} unreachable`); }
  }
});

test("reachability detects an impossible gap and a too-high wall", () => {
  const gap = ["..........", "..........", "..........", "..........", "..........", "..........", "..........", "..........", ".P......F.", "##......##", "##......##"].map((r) => r.padEnd(10, "."));
  assert.equal(goalReachable(lvFrom(gap)), false);
  const w2 = ["............", "............", "............", "............", "..........F.", ".......#####", ".......#####", ".......#####", ".P.....#####", "############"];
  assert.equal(goalReachable(lvFrom(w2)), false);
  // a 3-high wall is climbable
  assert.equal(goalReachable(lvFrom(["............", "............", "............", "............", "............", "..........F.", ".......#####", ".......#####", ".P.....#####", "############"])), true);
  const ok = gap.map((r, i) => (i === 9 || i === 10 ? "##########" : r));
  assert.equal(goalReachable(lvFrom(ok)), true);
});

test("player stands on ground and cannot tunnel through a 1-tile wall at max speed", () => {
  const rows = ["....................", "....................", "....................", ".P..........#.....F.", "####################"];
  const w = createWorld(lvFrom(rows));
  run(w, idle, 0.5);
  assert.ok(w.p.onGround);
  assert.equal(w.p.y, 3 * TS + TS - PHYS.PH);
  w.p.vx = 5000; // way beyond max speed
  run(w, { ...idle, right: true }, 2);
  assert.ok(w.p.x + w.p.w <= 12 * TS + 0.001, `tunnelled: x=${w.p.x}`);
  assert.equal(w.done, false);
});

test("falling at terminal speed (and from a spring) never passes a 1-tile floor or ceiling", () => {
  const rows = [];
  for (let i = 0; i < 30; i++) rows.push(".........");
  rows[0] = "..P......"; rows[27] = "...=.....".replace("=", "="); rows[28] = "#########"; rows[29] = "....F....";
  const lv = lvFrom(rows);
  const w = createWorld(lv);
  w.p.x = 3 * TS + 6;
  w.p.vy = 4000;
  run(w, idle, 2);
  assert.ok(w.p.onGround, "landed");
  assert.equal(w.p.y + w.p.h, 27 * TS); // stopped on the one-way ledge
  // ceiling: spring straight into a 1-tile roof
  const r2 = [".....", "#####", ".....", ".....", ".....", ".....", ".P...", "..S..", "#####", "....F"];
  const w2 = createWorld(lvFrom(r2));
  w2.p.x = 2 * TS + 6;
  for (let t = 0; t < 1.5; t += 1 / 60) { stepWorld(w2, idle, 1 / 60); assert.ok(w2.p.y >= 2 * TS - 0.001, "went through the roof"); }
});

test("jump: buffering, coyote time and variable height", () => {
  const rows = ["......................", "......................", "......................", "......................", "......................", "......................", ".P....................", "######........####..F.", "######........########"];
  const lv = lvFrom(rows);
  // full jump vs tapped jump
  const peak = (hold) => { const w = createWorld(lv); run(w, idle, 0.3); const y0 = w.p.y; stepWorld(w, { ...idle, jump: true, jumpPressed: true }, 1 / 60); let min = w.p.y; for (let t = 0; t < 1; t += 1 / 60) { stepWorld(w, { ...idle, jump: t < hold }, 1 / 60); min = Math.min(min, w.p.y); } return y0 - min; };
  const high = peak(1), low = peak(0.03);
  assert.ok(high > 3 * TS, `full jump ${high}`);
  assert.ok(low < high * 0.6, `tap ${low} vs ${high}`);
  // buffer: press jump just before landing → jumps on landing
  const w = createWorld(lv); w.p.y -= 40; w.p.vy = 300;
  let jumped = false;
  for (let i = 0; i < 40; i++) { stepWorld(w, { ...idle, jump: true, jumpPressed: i === 0 }, 1 / 120); if (w.events.includes("jump")) jumped = true; w.events.length = 0; }
  assert.ok(jumped, "buffered jump fired");
  // coyote: run off the ledge, jump shortly after leaving it
  const w3 = createWorld(lv); run(w3, idle, 0.2);
  let t = 0; while (w3.p.onGround && t < 3) { stepWorld(w3, { ...idle, right: true }, 1 / 120); t += 1 / 120; }
  stepWorld(w3, { ...idle, right: true }, 1 / 120); stepWorld(w3, { ...idle, right: true }, 1 / 120);
  w3.events.length = 0;
  stepWorld(w3, { ...idle, right: true, jump: true, jumpPressed: true }, 1 / 120);
  assert.ok(w3.events.includes("jump"), "coyote jump fired");
});

test("acceleration and friction: speed ramps up, caps, then stops", () => {
  const rows = ["....................................", ".P..................................", "####################################", "...F................................"];
  const w = createWorld(lvFrom(rows)); run(w, idle, 0.2);
  stepWorld(w, { ...idle, right: true }, 1 / 60);
  assert.ok(w.p.vx > 0 && w.p.vx < PHYS.RUN);
  run(w, { ...idle, right: true }, 0.5);
  assert.ok(Math.abs(w.p.vx - PHYS.RUN) < 1);
  run(w, idle, 0.5);
  assert.equal(w.p.vx, 0);
});

test("beetles: stomp from above kills them, touching from the side kills Pip", () => {
  const rows = ["............", "............", "............", "............", ".P...b....F.", "############"];
  const lv = lvFrom(rows);
  const w = createWorld(lv); w.beetles[0].vx = 0;
  w.p.x = w.beetles[0].x; w.p.y = w.beetles[0].y - 60; w.p.vy = 200;
  run(w, idle, 0.5);
  assert.equal(w.beetles[0].alive, false);
  assert.equal(w.dead, false);
  const w2 = createWorld(lv); w2.beetles[0].vx = 0;
  run(w2, { ...idle, right: true }, 2);
  assert.equal(w2.dead, true);
});

test("springs launch, crumble blocks break, berries count, flag wins", () => {
  const rows = ["......", "......", "......", "......", "......", "......", "......", "......", ".P....", ".S..oF", "##CC##", "######"];
  const w = createWorld(lvFrom(rows));
  w.p.x = 1 * TS + 6;
  let launched = false;
  for (let t = 0; t < 0.6; t += 1 / 60) { stepWorld(w, idle, 1 / 60); if (w.events.includes("spring")) launched = true; w.events.length = 0; }
  assert.ok(launched);
  // crumble
  const r2 = [".......", ".......", "..P....", "..C....", ".......", ".......", "....F..", "#######"];
  const w2 = createWorld(lvFrom(r2));
  run(w2, idle, 0.3);
  assert.ok(w2.p.onGround);
  run(w2, idle, 1);
  assert.ok(w2.p.y > 4 * TS, "fell after crumble");
  // berry + flag
  const r3 = ["......", ".P.oF.", "######"];
  const w3 = createWorld(lvFrom(r3));
  run(w3, { ...idle, right: true }, 2);
  assert.equal(w3.got, 1);
  assert.equal(w3.done, true);
});

test("moving platforms carry Pip and stay within their track", () => {
  const rows = ["..............", "..............", ".P............", "##:M......:###", "..............", "..............", "............F.", "##############"];
  const lv = lvFrom(rows);
  assert.equal(lv.movers.length, 1);
  assert.equal(lv.movers[0].min, 3);
  assert.equal(lv.movers[0].max, 8);
  const w = createWorld(lv);
  w.p.x = 3 * TS + 20; w.p.y = 3 * TS - PHYS.PH - 2;
  run(w, idle, 0.2);
  assert.ok(w.p.ride, "riding");
  const x0 = w.p.x;
  run(w, idle, 1);
  assert.ok(w.p.x > x0 + 30, "carried along");
  run(w, idle, 10);
  for (const m of w.movers) assert.ok(m.x >= 3 * TS - 0.01 && m.x <= 8 * TS + 0.01);
});

test("level codes round-trip, reject damage and work for every built-in level", () => {
  for (const d of LEVELS) {
    const code = encodeLevel(d);
    const back = decodeLevel(code);
    assert.deepEqual(back.rows, d.rows);
    assert.equal(back.theme, d.theme);
    assert.ok(code.length < d.rows.join("").length, "compressed");
  }
  const blank = blankRows(48, 15);
  assert.deepEqual(decodeLevel(encodeLevel({ rows: blank, theme: "caves" })), { rows: blank, theme: "caves" });
  const code = encodeLevel({ rows: blank });
  assert.throws(() => decodeLevel(code.slice(0, -5) + "X" + code.slice(-4)));
  assert.throws(() => decodeLevel("hello"));
  assert.deepEqual(validateRows(blank), []);
});

test("resize keeps the bottom anchored and ground continuous", () => {
  const b = blankRows(24, 12);
  const r = resizeRows(b, 32, 16);
  assert.equal(r.length, 16); assert.equal(r[0].length, 32);
  assert.equal(r[15], "#".repeat(32));
  assert.equal(r[3], ".".repeat(32));
  const s = resizeRows(b, 24, 12);
  assert.deepEqual(s, b);
});

test("air control never exceeds run speed", () => {
  const rows = ["........................................", "........................................", "........................................", "........................................", ".P......................................", "########################################", "......................................F."];
  const w = createWorld(lvFrom(rows)); run(w, idle, 0.2);
  for (let i = 0; i < 6; i++) { stepWorld(w, { ...idle, right: true, jump: true, jumpPressed: true }, 1 / 60); for (let t = 0; t < 0.8; t += 1 / 60) { stepWorld(w, { ...idle, right: true, jump: true }, 1 / 60); assert.ok(Math.abs(w.p.vx) <= PHYS.RUN + 0.001); } }
});

// A best-first search bot that plays with the real physics (macro moves: run / jump with
// different hold times) — proves levels are beatable, not just "reachable" on the grid.
function botSolve(def, maxNodes = 30000) {
  const DT = 1 / 60;
  const clone = (w) => { const lv = w.lv; w.lv = null; const c = structuredClone(w); w.lv = lv; c.lv = lv; return c; };
  const act = (w, dir, hold, dur) => {
    const inp = { left: dir < 0, right: dir > 0, jump: false, jumpPressed: false, down: false };
    let t = 0, air = false;
    while (t < 3) {
      inp.jump = hold > 0 && t < hold; inp.jumpPressed = hold > 0 && t === 0;
      stepWorld(w, inp, DT); w.events.length = 0; t += DT;
      if (w.dead || w.done) return;
      if (!w.p.onGround) air = true;
      if (hold === 0 && t >= dur) return;
      if (air && w.p.onGround && t > 0.05) return;
      if (hold > 0 && t > 0.1 && w.p.onGround && !air) return;
    }
  };
  const lv = parseLevel(def), start = createWorld(lv);
  stepWorld(start, idle, 0.2);
  const seen = new Set(), open = [{ w: start, h: 0 }];
  const actions = [];
  for (const dir of [1, -1, 0]) for (const hold of [0.5, 0.15, 0]) for (const dur of hold ? [0] : [0.12, 0.35]) actions.push([dir, hold, dur]);
  let nodes = 0;
  while (open.length && nodes < maxNodes) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (open[i].h < open[bi].h) bi = i;
    const cur = open.splice(bi, 1)[0];
    for (const a of actions) {
      const w = clone(cur.w); act(w, ...a); nodes++;
      if (w.done) return true;
      if (w.dead) continue;
      const key = `${Math.round(w.p.x / 10)},${Math.round(w.p.y / 10)},${w.movers.length ? Math.round(w.t) % 8 : 0},${w.broken.size}`;
      if (seen.has(key)) continue;
      seen.add(key);
      open.push({ w, h: Math.abs(w.p.x - lv.goal.x * TS) + Math.abs(w.p.y - lv.goal.y * TS) * 1.5 + w.t * 20 });
    }
  }
  return false;
}
test("a physics bot can finish the quick levels (full sweep of all 12 is done during development)", () => {
  for (const id of ["1-1", "1-3", "2-1", "3-2"]) assert.ok(botSolve(LEVELS.find((l) => l.id === id)), `bot failed ${id}`);
});
