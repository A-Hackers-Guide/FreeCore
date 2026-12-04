import test from "node:test";
import assert from "node:assert/strict";
import { MAPS, COLS, ROWS, TOWERS, TOWER_IDS, ENEMIES, WAVES, DIFFS, SELL_RATE, prepMap, tracePath, waveDef, waveThreat, wavePreview, waveHp, hpScale, armourDamage, pickTarget, createGame, snapshot, canBuild, build, upgrade, sell, cycleTarget, startWave, step, towerStats, upgradeCost, sellValue, score, pointAt } from "../logic/mosswall.js";

const runWave = (g, max = 400) => { let t = 0; while (g.phase === "wave" && t < max) { step(g, 1 / 30); g.events.length = 0; t += 1 / 30; } return g; };

test("6+ maps, 16×10, valid tiles, start→end path connected without branches", () => {
  assert.ok(MAPS.length >= 6);
  assert.equal(new Set(MAPS.map((m) => m.name)).size, MAPS.length);
  for (const m of MAPS) {
    assert.equal(m.rows.length, ROWS, m.name);
    for (const r of m.rows) { assert.equal(r.length, COLS, m.name); assert.match(r, /^[.#SEoxwf]+$/); }
    const map = prepMap(m);
    const cells = tracePath(map);
    assert.ok(cells, `${m.name}: path broken`);
    const pathCells = m.rows.join("").replace(/[^#SE]/g, "").length;
    assert.equal(cells.length, pathCells, `${m.name}: stray path tiles`);
    assert.ok(map.len > 20, `${m.name}: path too short`);
    assert.ok(map.pads.length >= 12, `${m.name}: needs build pads`);
    // pads are off the path and next to it
    for (const p of map.pads) assert.ok(map.path.some((q) => Math.hypot(q.x - p.x - 0.5, q.y - p.y - 0.5) <= 3), `${m.name}: useless pad ${p.x},${p.y}`);
  }
});

test("tracePath rejects broken and branching paths", () => {
  const base = MAPS[0].rows.slice();
  const broken = base.map((r, y) => (y === 2 ? r.slice(0, 2) + "." + r.slice(3) : r));
  assert.equal(tracePath({ grid: broken.map((r) => r.split("")) }), null);
  const branch = base.map((r, y) => (y === 3 ? "#" + r.slice(1) : r));
  assert.equal(tracePath({ grid: branch.map((r) => r.split("")) }), null);
});

test("pointAt walks the path polyline", () => {
  const pts = [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 3 }];
  assert.deepEqual([pointAt(pts, 1).x, pointAt(pts, 1).y], [1, 0]);
  assert.deepEqual([pointAt(pts, 4).x, pointAt(pts, 4).y], [2, 2]);
  assert.deepEqual([pointAt(pts, 99).x, pointAt(pts, 99).y], [2, 3]);
});

test("waves: 25 per map, deterministic, bosses on 10/20/25, total toughness scales up", () => {
  assert.ok(WAVES >= 20 && WAVES <= 30);
  for (let m = 0; m < MAPS.length; m++) {
    assert.deepEqual(waveDef(m, 7), waveDef(m, 7));
    let prev = 0;
    for (let n = 1; n <= WAVES; n++) {
      const d = waveDef(m, n);
      assert.ok(d.length >= 1);
      for (const gr of d) { assert.ok(ENEMIES[gr.type], gr.type); assert.ok(gr.count >= 1 && gr.gap > 0); }
      const boss = d.some((gr) => ENEMIES[gr.type].boss);
      assert.equal(boss, n % 10 === 0 || n === WAVES, `map ${m} wave ${n} boss`);
      const th = waveThreat(m, n);
      if (!boss && n > 1) assert.ok(th > prev * 0.95, `map ${m} wave ${n} threat ${th} vs ${prev}`);
      if (!boss) prev = th;
    }
    assert.ok(waveHp(m, 24) > waveHp(m, 2) * 8);
    assert.ok(wavePreview(m, 1).every((p) => p.type === "slug"), "wave 1 is a gentle slug wave");
    assert.ok(wavePreview(m, 25).some((p) => p.fly) && wavePreview(m, 25).some((p) => p.boss));
  }
  assert.ok(hpScale(10) > hpScale(5) && hpScale(5) > hpScale(1));
  assert.ok(hpScale(5, 2) > hpScale(5, 1) && hpScale(5, 1) > hpScale(5, 0));
});

test("armour math: flat reduction, 25% floor, pierce", () => {
  assert.equal(armourDamage(10, 0), 10);
  assert.equal(armourDamage(10, 3), 7);
  assert.equal(armourDamage(10, 9), 2.5);
  assert.equal(armourDamage(10, 3, 2), 9);
  assert.equal(armourDamage(10, 3, 5), 10);
  // shield beetles take less from pebbles than from a sap cannon of equal damage
  const g = createGame(0, 1);
  const t = build(g, "pebble", g.map.pads[0].x, g.map.pads[0].y);
  assert.ok(armourDamage(20, ENEMIES.snail.armor, TOWERS.sap.pierce) > armourDamage(20, ENEMIES.snail.armor, 0));
  assert.ok(t);
});

test("targeting: first / strong / close, ground-only towers ignore flyers", () => {
  const g = createGame(0, 1);
  const pad = g.map.pads.find((p) => p.x === 5 && p.y === 4) || g.map.pads[2];
  const t = build(g, "pebble", pad.x, pad.y);
  const cx = t.x + 0.5, cy = t.y + 0.5;
  g.enemies = [
    { id: 1, type: "slug", hp: 10, max: 10, x: cx + 1, y: cy, prog: 0.5, fly: false },
    { id: 2, type: "slug", hp: 40, max: 40, x: cx - 2, y: cy, prog: 0.3, fly: false },
    { id: 3, type: "slug", hp: 20, max: 20, x: cx + 0.3, y: cy, prog: 0.2, fly: false },
    { id: 4, type: "moth", hp: 99, max: 99, x: cx, y: cy + 0.5, prog: 0.9, fly: true },
    { id: 5, type: "slug", hp: 500, max: 500, x: cx + 9, y: cy, prog: 0.95, fly: false },
  ];
  const r = towerStats(g, t).range;
  assert.equal(pickTarget(g, t, r, "first").id, 4);
  assert.equal(pickTarget(g, t, r, "strong").id, 4);
  assert.equal(pickTarget(g, t, r, "close").id, 3);
  t.type = "sap"; // ground only
  assert.equal(pickTarget(g, t, r, "first").id, 1);
  assert.equal(pickTarget(g, t, r, "strong").id, 2);
  assert.equal(pickTarget(g, t, r, "close").id, 3);
  assert.equal(cycleTarget(t), "strong"); assert.equal(cycleTarget(t), "close"); assert.equal(cycleTarget(t), "first");
});

test("economy: costs, upgrades, sell refunds 70% of everything spent, pads only", () => {
  const g = createGame(1, 1);
  const g0 = g.gold;
  assert.equal(g0, DIFFS[1].gold);
  const [p1, p2] = g.map.pads;
  assert.equal(canBuild(g, g.map.path[3].x | 0, g.map.path[3].y | 0), false);
  assert.equal(build(g, "pebble", g.map.path[3].x | 0, g.map.path[3].y | 0), null);
  const t = build(g, "pebble", p1.x, p1.y);
  assert.equal(g.gold, g0 - TOWERS.pebble.cost);
  assert.equal(build(g, "pebble", p1.x, p1.y), null, "pad occupied");
  assert.equal(build(g, "sap", p2.x, p2.y), null, "can't afford a sap cannon yet");
  g.gold = 1000;
  assert.ok(upgrade(g, t)); assert.ok(upgrade(g, t)); assert.equal(upgrade(g, t), false);
  assert.equal(upgradeCost(t), null);
  const spent = TOWERS.pebble.cost + TOWERS.pebble.up[0] + TOWERS.pebble.up[1];
  assert.equal(t.spent, spent);
  assert.equal(sellValue(t), Math.floor(spent * SELL_RATE));
  const before = g.gold;
  assert.equal(sell(g, t), Math.floor(spent * SELL_RATE));
  assert.equal(g.gold, before + Math.floor(spent * SELL_RATE));
  assert.equal(g.towers.length, 0);
  assert.ok(canBuild(g, p1.x, p1.y));
  for (const id of TOWER_IDS) { const T = TOWERS[id]; assert.equal(T.up.length, 2); assert.equal(T.range.length, 3); assert.ok(T.cost > 0); }
});

test("beacon boosts nearby towers' damage", () => {
  const g = createGame(0, 1); g.gold = 9999;
  const pads = g.map.pads;
  let a = null, b = null;
  for (const p of pads) for (const q of pads) if (p !== q && Math.hypot(p.x - q.x, p.y - q.y) <= TOWERS.beacon.range[0] && !a) { a = p; b = q; }
  const t = build(g, "pebble", a.x, a.y);
  const d0 = towerStats(g, t).dmg;
  build(g, "beacon", b.x, b.y);
  assert.ok(Math.abs(towerStats(g, t).dmg - d0 * (1 + TOWERS.beacon.buff[0])) < 1e-9);
});

test("headless: wave 1 is won with a basic pebble layout (2 on Easy/Normal, 3 on Hard), snapshot/restore works", () => {
  for (let m = 0; m < MAPS.length; m++) for (let diff = 0; diff < 3; diff++) {
    const g = createGame(m, diff);
    // two pebbles on the pads that cover the most path
    const cover = (p) => g.map.path.filter((q) => Math.hypot(q.x - p.x - 0.5, q.y - p.y - 0.5) <= TOWERS.pebble.range[0]).length;
    const best = g.map.pads.slice().sort((a, b) => cover(b) - cover(a)).slice(0, diff === 2 ? 3 : 2);
    for (const p of best) assert.ok(build(g, "pebble", p.x, p.y));
    assert.ok(startWave(g));
    assert.equal(startWave(g), false, "can't start twice");
    runWave(g);
    assert.equal(g.phase, "build", `${MAPS[m].name} diff ${diff}: wave 1 not cleared (${g.phase})`);
    assert.equal(g.wave, 2);
    assert.equal(g.lives, DIFFS[diff].lives, `${MAPS[m].name} diff ${diff}: leaked`);
    assert.ok(g.kills > 0);
    const snap = JSON.parse(JSON.stringify(snapshot(g)));
    const h = createGame(snap.map, snap.diff, snap);
    assert.deepEqual(snapshot(h), snap);
  }
});

test("doing nothing loses the garden; score rewards waves, lives and gold", () => {
  const g = createGame(5, 1);
  let guard = 0;
  while (g.phase !== "lost" && guard++ < 40) { if (g.phase === "build") startWave(g); runWave(g, 600); }
  assert.equal(g.phase, "lost");
  assert.equal(g.lives, 0);
  const a = createGame(0, 1); a.wave = 6; a.lives = 20; a.gold = 100;
  const b = createGame(0, 1); b.wave = 6; b.lives = 10; b.gold = 100;
  const c = createGame(0, 1); c.wave = 9; c.lives = 10; c.gold = 100;
  assert.ok(score(a) > score(b));
  assert.ok(score(c) > score(b));
});

test("a full map can be won by a simple automatic defender on Easy", () => {
  const g = createGame(0, 0);
  const order = ["pebble", "pebble", "fern", "sap", "thorn", "pebble", "beacon", "sap", "thorn", "sap", "pebble", "beacon", "sap", "fern", "thorn", "sap"];
  const cover = (p, r) => g.map.path.filter((q) => Math.hypot(q.x - p.x - 0.5, q.y - p.y - 0.5) <= r).length;
  while (g.phase === "build") {
    for (let guard = 0; guard < 40; guard++) {
      const want = order[g.towers.length] || "sap";
      const free = g.map.pads.filter((p) => canBuild(g, p.x, p.y));
      const ups = g.towers.filter((t) => upgradeCost(t) != null && t.type !== "beacon").sort((a, b) => upgradeCost(a) - upgradeCost(b));
      if (free.length && g.gold >= TOWERS[want].cost && (g.towers.length < 6 || !ups.length || upgradeCost(ups[0]) > TOWERS[want].cost * 0.9)) {
        const p = free.sort((a, b) => cover(b, TOWERS[want].range[0]) - cover(a, TOWERS[want].range[0]))[0];
        build(g, want, p.x, p.y); continue;
      }
      if (ups.length && g.gold >= upgradeCost(ups[0])) { upgrade(g, ups[0]); continue; }
      break;
    }
    startWave(g); runWave(g, 900);
  }
  assert.equal(g.phase, "won", `reached wave ${g.wave}`);
  assert.ok(score(g) > 0);
});
