import test from "node:test";
import assert from "node:assert/strict";
import * as D from "../logic/delve.js";
import { mulberry32 } from "../lib/rng.js";

const { MW, MH, idx } = D;

test("every floor is fully connected and the stairs are reachable from the start", () => {
  for (let s = 0; s < 40; s++) for (let depth = 1; depth <= D.LAST; depth++) {
    const f = D.generateFloor("seed" + s, depth);
    assert.ok(f.rooms.length >= 4, "enough rooms");
    const d = D.distMap(f.tiles, f.start[0], f.start[1]);
    for (let i = 0; i < f.tiles.length; i++) if (D.walkable(f.tiles[i])) assert.ok(d[i] >= 0, `floor tile ${i} unreachable (seed ${s} depth ${depth})`);
    const stairs = [...f.tiles].filter((t) => t === D.STAIRS).length;
    if (depth < D.LAST) { assert.equal(stairs, 1); assert.equal(f.tiles[idx(f.stairs[0], f.stairs[1])], D.STAIRS); assert.ok(d[idx(f.stairs[0], f.stairs[1])] > 0); }
    else { assert.equal(stairs, 0); assert.ok(f.monsters.some((m) => m.type === "warden")); }
    // border is solid, entities stand on floor, nothing stacked
    for (let x = 0; x < MW; x++) { assert.equal(f.tiles[idx(x, 0)], D.WALL); assert.equal(f.tiles[idx(x, MH - 1)], D.WALL); }
    const spots = new Set();
    for (const e of [...f.monsters, ...f.items]) { assert.ok(D.walkable(f.tiles[idx(e.x, e.y)])); const k = idx(e.x, e.y); assert.ok(!spots.has(k)); spots.add(k); }
    assert.ok(!f.monsters.some((m) => m.x === f.start[0] && m.y === f.start[1]));
  }
});

test("generation is deterministic per seed and depth", () => {
  const a = D.generateFloor("abc", 3), b = D.generateFloor("abc", 3), c = D.generateFloor("abd", 3);
  assert.deepEqual([...a.tiles], [...b.tiles]);
  assert.notDeepEqual([...a.tiles], [...c.tiles]);
});

test("field of view: walls block sight, open room is visible, radius limits", () => {
  const tiles = new Uint8Array(MW * MH);
  for (let y = 1; y < 20; y++) for (let x = 1; x < 30; x++) tiles[idx(x, y)] = D.FLOOR;
  for (let y = 1; y < 20; y++) tiles[idx(10, y)] = D.WALL; // a wall column
  const v = D.computeFov(tiles, 5, 10, 7);
  assert.equal(v[idx(5, 10)], 1);
  assert.equal(v[idx(8, 10)], 1);
  assert.equal(v[idx(10, 10)], 1, "the wall itself is lit");
  assert.equal(v[idx(11, 10)], 0, "behind the wall is dark");
  assert.equal(v[idx(5, 2)], 0, "beyond radius");
  assert.ok(D.clearLine(tiles, 5, 10, 9, 10));
  assert.ok(!D.clearLine(tiles, 5, 10, 12, 10));
});

test("combat math: hits deal at least 1, misses happen, crits double", () => {
  const rng = mulberry32(7);
  let hits = 0, miss = 0, crit = 0;
  for (let i = 0; i < 2000; i++) {
    const r = D.attackRoll(5, 2, rng, 0.1);
    if (r.hit) { hits++; assert.ok(r.dmg >= 1); if (r.crit) { crit++; assert.ok(r.dmg >= 2); } else assert.ok(r.dmg >= 3 && r.dmg <= 5); } else miss++;
  }
  assert.ok(miss > 100 && hits > 1400 && crit > 80);
  // huge defence still takes 1 damage on a hit
  const r2 = mulberry32(1); let any = false;
  for (let i = 0; i < 200; i++) { const r = D.attackRoll(1, 30, r2); if (r.hit) { any = true; assert.equal(r.dmg, 1); } }
  assert.ok(any);
});

function arena(type) {
  const s = D.newGame("arena");
  s.tiles = new Uint8Array(MW * MH);
  for (let y = 1; y < 15; y++) for (let x = 1; x < 25; x++) s.tiles[idx(x, y)] = D.FLOOR;
  s.seen = new Uint8Array(MW * MH); s.items = [];
  s.player.x = 5; s.player.y = 5;
  s.monsters = type ? [D.makeMonster(type, 9, 5, 4)] : [];
  D.refreshFov(s);
  return s;
}

test("monster AI: chasers close in and attack, still ones stay put, slow ones skip turns", () => {
  const s = arena("skulker");
  D.act(s, { type: "wait" });
  assert.equal(s.monsters[0].x, 8, "chaser steps toward the player");
  D.act(s, { type: "wait" }); D.act(s, { type: "wait" });
  assert.equal(Math.abs(s.monsters[0].x - 5) + Math.abs(s.monsters[0].y - 5), 1, "adjacent");
  const hp = s.player.hp;
  for (let i = 0; i < 6; i++) D.act(s, { type: "wait" });
  assert.ok(s.player.hp < hp, "it attacked");

  const t = arena("sporecap");
  for (let i = 0; i < 5; i++) D.act(t, { type: "wait" });
  assert.deepEqual([t.monsters[0].x, t.monsters[0].y], [9, 5]);

  const o = arena("ooze");
  D.act(o, { type: "wait" }); D.act(o, { type: "wait" }); D.act(o, { type: "wait" }); D.act(o, { type: "wait" });
  assert.equal(o.monsters[0].x, 7, "ooze moved only on every other turn");
});

test("ranged monsters shoot along a clear line; wisps drift through walls; thieves steal and flee", () => {
  const s = arena("archer");
  let shots = 0;
  for (let i = 0; i < 8; i++) shots += D.act(s, { type: "wait" }).filter((e) => e.e === "shoot").length;
  assert.ok(shots > 0);

  const w = arena("wisp");
  for (let y = 1; y < 15; y++) w.tiles[idx(7, y)] = D.WALL;
  w.monsters[0].awake = true;
  D.act(w, { type: "wait" }); D.act(w, { type: "wait" });
  assert.ok(w.monsters[0].x <= 7, "the wisp crossed into or past the wall");

  const t = arena("pilferer");
  t.player.gold = 100; t.monsters[0].x = 6;
  let stolen = false;
  for (let i = 0; i < 30 && !stolen; i++) { t.player.hp = 99; stolen = D.act(t, { type: "wait" }).some((e) => e.e === "steal"); }
  assert.ok(stolen);
  assert.ok(t.player.gold < 100);
});

test("killing grants xp, kills and levels; thunder hits all visible foes", () => {
  const s = arena("gnawler");
  s.monsters[0].x = 6; s.monsters[0].hp = 1; s.monsters[0].def = 0;
  s.player.xp = D.xpNext(1) - 1;
  for (let i = 0; i < 20 && s.monsters.length; i++) D.act(s, { type: "move", dx: 1, dy: 0 });
  assert.equal(s.player.kills, 1);
  assert.equal(s.player.lvl, 2);
  assert.equal(s.player.maxHp, 30);

  const t = arena(null);
  t.monsters = [D.makeMonster("gnawler", 8, 5, 1), D.makeMonster("gnawler", 5, 9, 1)];
  D.refreshFov(t);
  t.player.bag = ["thunder"];
  D.act(t, { type: "use", i: 0 });
  assert.equal(t.monsters.length, 0);
  assert.equal(t.player.kills, 2);
});

test("items: healing caps at max and cures poison, gear equips and swaps, gold auto-picks", () => {
  const s = arena(null);
  s.player.hp = 3; s.player.poison = 5; s.player.bag = ["heal", "axe", "plate"];
  D.act(s, { type: "use", i: 0 });
  assert.equal(s.player.poison, 0);
  assert.equal(s.player.hp, Math.min(s.player.maxHp, 3 + Math.ceil(24 * 0.5) + 5));
  D.act(s, { type: "use", i: 0 }); // axe
  assert.equal(s.player.weapon, "axe");
  assert.ok(s.player.bag.includes("knife"));
  assert.equal(D.playerAtk(s.player), 3 + 5);
  s.items.push({ x: 6, y: 5, k: "gold", n: 42 });
  D.act(s, { type: "move", dx: 1, dy: 0 });
  assert.equal(s.player.gold, 42);
  assert.equal(D.firstPotion({ player: { bag: ["map", "fury"] } }), 1);
});

test("stairs descend to a new floor; context action picks the right thing", () => {
  const s = D.newGame("stairs");
  assert.equal(s.depth, 1);
  s.player.x = s.stairs[0]; s.player.y = s.stairs[1];
  s.monsters = [];
  assert.deepEqual(D.contextAction(s), { type: "descend" });
  D.act(s, D.contextAction(s));
  assert.equal(s.depth, 2);
  assert.equal(s.tiles[idx(s.player.x, s.player.y)], D.FLOOR);
});

test("save round trip continues identically", () => {
  const a = D.newGame("rt");
  for (let i = 0; i < 5; i++) D.act(a, { type: "wait" });
  const b = D.deserialize(JSON.parse(JSON.stringify(D.serialize(a))));
  for (const g of [a, b]) for (let i = 0; i < 10; i++) D.act(g, { type: "move", dx: 1, dy: 0 });
  assert.deepEqual(JSON.parse(JSON.stringify(D.serialize(a))), JSON.parse(JSON.stringify(D.serialize(b))));
});

test("tap path walks over seen floor and reaches the target", () => {
  const s = arena(null);
  for (let i = 0; i < s.seen.length; i++) s.seen[i] = 1;
  const p = D.pathTo(s, 12, 9);
  assert.equal(p.length, 7 + 4);
  assert.deepEqual(p[p.length - 1], [12, 9]);
  assert.equal(D.pathTo(s, 0, 0), null);
});

test("a determined bot can clear all ten floors and beat the Deepwarden", () => {
  let wins = 0;
  for (let k = 0; k < 6; k++) {
    const s = D.newGame("bot" + k);
    s.player.maxHp = 400; s.player.hp = 400; s.player.atk = 20; // god-mode bot: tests the whole route, not balance
    for (let step = 0; step < 6000 && !s.won && !s.dead; step++) {
      s.player.hp = s.player.maxHp;
      const p = s.player;
      const adj = s.monsters.find((m) => Math.abs(m.x - p.x) + Math.abs(m.y - p.y) === 1);
      if (adj) { D.act(s, { type: "move", dx: adj.x - p.x, dy: adj.y - p.y }); continue; }
      if (D.contextAction(s).type === "descend") { D.act(s, { type: "descend" }); continue; }
      const target = s.depth < D.LAST ? s.stairs : (() => { const w = s.monsters.find((m) => m.type === "warden"); return w ? [w.x, w.y] : null; })();
      const d = D.distMap(s.tiles, target[0], target[1], (t, j) => D.walkable(t) || j === idx(target[0], target[1]));
      let mv = null;
      for (const [dx, dy] of D.DIRS4) { const j = idx(p.x + dx, p.y + dy); if (d[j] >= 0 && d[j] < d[idx(p.x, p.y)]) { mv = [dx, dy]; break; } }
      D.act(s, mv ? { type: "move", dx: mv[0], dy: mv[1] } : { type: "wait" });
    }
    if (s.won) { wins++; assert.equal(s.depth, D.LAST); assert.ok(D.scoreOf(s) >= 2500); }
  }
  assert.equal(wins, 6);
});
