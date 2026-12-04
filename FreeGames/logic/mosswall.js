// Mosswall: pure tower-defence logic (no DOM). Maps, path finding, towers, enemies,
// waves, economy and the simulation step. games/mosswall.js draws and drives it.
//
// Map legend (16 × 10 cells): "." grass · "#" path · "S" burrow (start, on the path)
// "E" garden gate (end, on the path) · "o" stone build pad · "x" rock/shrub · "w" pond · "f" flowers
import { mulberry32 } from "../lib/rng.js";

export const COLS = 16, ROWS = 10;

// <maps> (generated from SP/work-mosswall/buildmaps.mjs, hand-designed waypoints)
export const MAPS = [
  { name: "Fern Hollow", theme: "day", rows: [
    "......x.......f.",
    "..o.....o...o..x",
    "S####....#####..",
    "...o#.o..#.o.#o.",
    "....#o.f.#o..#..",
    "f...#...o#..o#..",
    "...o#.o..#.f.#o.",
    ".x..######...#..",
    ".ww....o.....##E",
    "...f......xo....",
  ] },
  { name: "Twin Ponds", theme: "day", rows: [
    "..o......x.....f",
    "x..#####..f.....",
    ".f.#o.o#....o...",
    "...#...#o..####E",
    "..o#.o.#..o#..o.",
    "S###...#...#.o..",
    "....o.o#o..#...x",
    ".......#..o#o...",
    "f...ww.#####.ww.",
    "....ww...o....w.",
  ] },
  { name: "Old Wall", theme: "dusk", rows: [
    "xxxxx...S..xxxxx",
    ".......o#.ww....",
    ".....o..#o.f..o.",
    "..#######.......",
    "..#o...o..o..##E",
    ".o#..o......o#o.",
    "..#o..f..o...#..",
    "..#.o..o....o#..",
    "..############..",
    "f.........o....f",
  ] },
  { name: "Mushroom Ring", theme: "dusk", rows: [
    "...o...o...o...f",
    "S##############.",
    "...o...o...o..#.",
    ".....o.......o#.",
    ".#########E...#o",
    ".#o..o..o..o.o#.",
    "o#............#.",
    ".#.o...o...o..#.",
    ".##############.",
    "f...x.ww.x..f..f",
  ] },
  { name: "Bramble Maze", theme: "night", rows: [
    "x.....o.....o...",
    "..####..####..#E",
    ".o#..#..#..#..#.",
    "..#oo#..#of#.f#.",
    "x.#..#of#..#o.#.",
    "..#..#..#..#..#o",
    ".o#.o#..#.o#.o#.",
    "..#w.#.o#..#..#.",
    "S##.w####..####.",
    "...o.....o.....x",
  ] },
  { name: "Moonlit Bed", theme: "night", rows: [
    "........o.....xx",
    ".f....#####..x..",
    "....oo#...#o....",
    "..o...#o.o#.f...",
    "S######...#....f",
    "....o..o..#..o..",
    "...o.....o#.o...",
    "..........#####E",
    "ww...f..o..o..o.",
    "www.............",
  ] },
];
// </maps>

export const TOWERS = {
  pebble: { name: "Pebble Thrower", short: "Pebble", cost: 50, up: [45, 90], dmg: [8, 13, 20], rate: [0.8, 0.68, 0.55], range: [2.5, 2.8, 3.1], air: true, shot: 9, desc: "Steady single-target shots. Hits flyers." },
  fern: { name: "Frost Fern", short: "Fern", cost: 70, up: [60, 110], dmg: [2, 4, 7], rate: [1.1, 1.0, 0.9], range: [2.0, 2.3, 2.6], air: true, slow: [0.6, 0.5, 0.38], slowT: 1.6, pulse: true, desc: "Chilly pulse slows everything nearby." },
  thorn: { name: "Thorn Spray", short: "Thorn", cost: 90, up: [80, 140], dmg: [6, 10, 16], rate: [1.0, 0.9, 0.78], range: [1.6, 1.8, 2.0], air: false, pulse: true, pierce: 2, desc: "Sprays thorns at every crawler in reach." },
  beacon: { name: "Glow Beacon", short: "Beacon", cost: 100, up: [90, 150], buff: [0.25, 0.4, 0.6], range: [1.6, 1.9, 2.2], desc: "Boosts the damage of towers around it." },
  sap: { name: "Sap Cannon", short: "Sap", cost: 120, up: [100, 170], dmg: [22, 36, 58], rate: [2.0, 1.8, 1.55], range: [3.0, 3.3, 3.6], splash: [0.9, 1.0, 1.2], air: false, shot: 6, pierce: 4, desc: "Slow, heavy splash. Cracks armour." },
};
export const TOWER_IDS = Object.keys(TOWERS);

export const ENEMIES = {
  slug: { name: "Slug", hp: 30, speed: 0.9, armor: 0, bounty: 5, leak: 1, r: 0.26 },
  aphid: { name: "Aphid swarm", hp: 14, speed: 1.75, armor: 0, bounty: 3, leak: 1, r: 0.18 },
  beetle: { name: "Shield beetle", hp: 50, speed: 0.8, armor: 3, bounty: 8, leak: 1, r: 0.28 },
  moth: { name: "Moth", hp: 24, speed: 1.05, armor: 0, bounty: 6, leak: 1, r: 0.26, fly: true },
  snail: { name: "Iron snail", hp: 110, speed: 0.5, armor: 8, bounty: 14, leak: 2, r: 0.32 },
  stag: { name: "Stag beetle (boss)", hp: 900, speed: 0.45, armor: 6, bounty: 120, leak: 10, r: 0.46, boss: true },
  queen: { name: "Moth queen (boss)", hp: 520, speed: 0.55, armor: 2, bounty: 120, leak: 10, r: 0.44, fly: true, boss: true },
};
export const DIFFS = [{ hp: 0.8, lives: 30, gold: 190 }, { hp: 1, lives: 20, gold: 160 }, { hp: 1.3, lives: 12, gold: 165 }];
export const SELL_RATE = 0.7;

/* ------------------------------------------------------------------ maps */
export function cell(map, x, y) { return x < 0 || y < 0 || x >= COLS || y >= ROWS ? "x" : map.grid[y][x]; }
const isPath = (c) => c === "#" || c === "S" || c === "E";
// Walk the path from S to E. Returns the list of cells or null if broken/branching.
export function tracePath(map) {
  let s = null, e = null;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const c = map.grid[y][x]; if (c === "S") s = { x, y }; if (c === "E") e = { x, y }; }
  if (!s || !e) return null;
  const out = [s], seen = new Set([s.y * COLS + s.x]);
  let cur = s;
  while (!(cur.x === e.x && cur.y === e.y)) {
    const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: cur.x + dx, y: cur.y + dy })).filter((n) => isPath(cell(map, n.x, n.y)) && !seen.has(n.y * COLS + n.x));
    if (next.length !== 1) return null;
    cur = next[0]; seen.add(cur.y * COLS + cur.x); out.push(cur);
  }
  return out;
}
export function prepMap(def) {
  const map = { ...def, grid: def.rows.map((r) => r.split("")) };
  const cells = tracePath(map);
  map.path = cells ? cells.map((c) => ({ x: c.x + 0.5, y: c.y + 0.5 })) : [];
  // extend the first/last point off the board edge so enemies walk in/out
  if (cells) {
    const ext = (p, q) => ({ x: p.x + Math.sign(p.x - q.x) * (p.x < 1 || p.x > COLS - 1 || p.y < 1 || p.y > ROWS - 1 ? 0.9 : 0), y: p.y + Math.sign(p.y - q.y) * (p.x < 1 || p.x > COLS - 1 || p.y < 1 || p.y > ROWS - 1 ? 0.9 : 0) });
    map.path.unshift(ext(map.path[0], map.path[1]));
    const n = map.path.length;
    map.path.push(ext(map.path[n - 1], map.path[n - 2]));
  }
  map.len = polyLen(map.path);
  map.fly = map.path.length ? [map.path[0], map.path[map.path.length - 1]] : [];
  map.flyLen = polyLen(map.fly);
  map.pads = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (map.grid[y][x] === "o") map.pads.push({ x, y });
  return map;
}
function polyLen(pts) { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); return l; }
export function pointAt(pts, d) {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y);
    if (d <= l || i === pts.length - 1) { const t = l ? Math.min(1, Math.max(0, d / l)) : 0; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dx: b.x - a.x, dy: b.y - a.y }; }
    d -= l;
  }
  return { x: pts[0].x, y: pts[0].y, dx: 1, dy: 0 };
}

/* ------------------------------------------------------------------ waves */
export const WAVES = 25;
export function hpScale(n, diff = 1) { return (1 + 0.11 * (n - 1) + 0.0045 * (n - 1) ** 2) * DIFFS[diff].hp; }
// Deterministic wave list for (map, wave n). Groups: { type, count, gap, at }.
export function waveDef(mapIdx, n) {
  const rng = mulberry32(mapIdx * 7919 + n * 104729 + 17);
  const groups = [];
  let at = 0;
  const add = (type, count, gap) => { groups.push({ type, count, gap, at }); at += count * gap + 1.2; };
  if (n === WAVES) { add("slug", 8, 0.5); add("queen", 1, 1); add("beetle", 6, 0.7); add("stag", 1, 1); add("moth", 8, 0.5); return groups; }
  if (n % 10 === 0) { add("aphid", 6 + n / 2, 0.35); add("stag", 1, 1); if (n >= 20) add("snail", 3, 1.4); return groups; }
  const pool = ["slug"];
  if (n >= 3) pool.push("aphid");
  if (n >= 5) pool.push("beetle");
  if (n >= 7) pool.push("moth");
  if (n >= 12) pool.push("snail");
  let budget = n < 3 ? 4 + n * 3 : 6 + n * 4.2;
  const cost = THREAT;
  const nGroups = 1 + Math.min(3, Math.floor(n / 4));
  for (let g = 0; g < nGroups && budget > 0; g++) {
    const type = g === 0 && n < 3 ? "slug" : rng.pick(pool);
    const share = g === nGroups - 1 ? budget : budget * (0.35 + rng() * 0.3);
    const count = Math.min(36, Math.max(1, Math.round(share / cost[type])));
    budget -= count * cost[type];
    add(type, count, type === "aphid" ? 0.45 : type === "snail" ? 1.5 : type === "moth" ? 0.7 : n < 4 ? 1.1 : 0.8);
  }
  return groups;
}
// relative threat of each pest (used to budget waves)
export const THREAT = { slug: 1, aphid: 0.9, beetle: 1.8, moth: 1.6, snail: 3.8, stag: 30, queen: 20 };
export function waveThreat(mapIdx, n) { return waveDef(mapIdx, n).reduce((a, g) => a + g.count * THREAT[g.type], 0) * hpScale(n); }
export function wavePreview(mapIdx, n) {
  const c = {};
  for (const g of waveDef(mapIdx, n)) c[g.type] = (c[g.type] || 0) + g.count;
  return Object.entries(c).map(([type, count]) => ({ type, count, boss: !!ENEMIES[type].boss, fly: !!ENEMIES[type].fly }));
}
export function waveHp(mapIdx, n, diff = 1) { return waveDef(mapIdx, n).reduce((a, g) => a + g.count * ENEMIES[g.type].hp * (ENEMIES[g.type].boss ? (1 + 0.07 * (n - 1)) * DIFFS[diff].hp : hpScale(n, diff)), 0); }

/* ------------------------------------------------------------------ combat math */
export function armourDamage(dmg, armor, pierce = 0) { return Math.max(dmg * 0.25, dmg - Math.max(0, armor - pierce)); }
export function towerStats(game, t) {
  const T = TOWERS[t.type], L = t.lvl;
  let buff = 0;
  if (T.dmg) for (const b of game.towers) if (b.type === "beacon" && b !== t && Math.hypot(b.x - t.x, b.y - t.y) <= TOWERS.beacon.range[b.lvl] + 1e-6) buff = Math.max(buff, TOWERS.beacon.buff[b.lvl]);
  return { dmg: T.dmg ? T.dmg[L] * (1 + buff) : 0, rate: T.rate ? T.rate[L] : 0, range: T.range[L] * (t.type !== "beacon" && buff && L === 2 ? 1.05 : 1), buff, splash: T.splash ? T.splash[L] : 0, slow: T.slow ? T.slow[L] : 0 };
}
export const TARGETS = ["first", "strong", "close"];
export function pickTarget(game, t, range, mode = t.target) {
  const T = TOWERS[t.type];
  const cx = t.x + 0.5, cy = t.y + 0.5;
  let best = null, bv = -Infinity;
  for (const e of game.enemies) {
    if (e.hp <= 0 || (e.fly && !T.air)) continue;
    const d = Math.hypot(e.x - cx, e.y - cy);
    if (d > range + ENEMIES[e.type].r * 0.5) continue;
    const v = mode === "strong" ? e.hp : mode === "close" ? -d : e.prog;
    if (v > bv) { bv = v; best = e; }
  }
  return best;
}
export const upgradeCost = (t) => (t.lvl < 2 ? TOWERS[t.type].up[t.lvl] : null);
export const sellValue = (t) => Math.floor(t.spent * SELL_RATE);

/* ------------------------------------------------------------------ game */
export function createGame(mapIdx, diff = 1, saved = null) {
  const map = prepMap(MAPS[mapIdx]);
  const D = DIFFS[diff];
  const g = { mapIdx, map, diff, gold: D.gold, lives: D.lives, maxLives: D.lives, wave: 1, phase: "build", towers: [], enemies: [], shots: [], queue: [], t: 0, waveT: 0, nextId: 1, events: [], kills: 0, leaked: 0 };
  if (saved) {
    Object.assign(g, { gold: saved.gold, lives: saved.lives, wave: saved.wave, leaked: saved.leaked || 0, kills: saved.kills || 0 });
    for (const t of saved.towers || []) g.towers.push({ id: g.nextId++, type: t.type, x: t.x, y: t.y, lvl: t.lvl, target: t.target || "first", spent: t.spent, cd: 0 });
  }
  return g;
}
export function snapshot(g) {
  return { map: g.mapIdx, diff: g.diff, gold: g.gold, lives: g.lives, wave: g.wave, leaked: g.leaked, kills: g.kills, towers: g.towers.map((t) => ({ type: t.type, x: t.x, y: t.y, lvl: t.lvl, target: t.target, spent: t.spent })) };
}
export const towerAt = (g, x, y) => g.towers.find((t) => t.x === x && t.y === y) || null;
export function canBuild(g, x, y) { return cell(g.map, x, y) === "o" && !towerAt(g, x, y); }
export function build(g, type, x, y) {
  const T = TOWERS[type];
  if (!T || !canBuild(g, x, y) || g.gold < T.cost || g.phase === "won" || g.phase === "lost") return null;
  g.gold -= T.cost;
  const t = { id: g.nextId++, type, x, y, lvl: 0, target: "first", spent: T.cost, cd: 0 };
  g.towers.push(t);
  return t;
}
export function upgrade(g, t) {
  const c = upgradeCost(t);
  if (c == null || g.gold < c) return false;
  g.gold -= c; t.spent += c; t.lvl++;
  return true;
}
export function sell(g, t) {
  const i = g.towers.indexOf(t);
  if (i < 0) return 0;
  const v = sellValue(t);
  g.towers.splice(i, 1); g.gold += v;
  return v;
}
export function cycleTarget(t) { t.target = TARGETS[(TARGETS.indexOf(t.target) + 1) % TARGETS.length]; return t.target; }

export function startWave(g) {
  if (g.phase !== "build") return false;
  g.phase = "wave"; g.waveT = 0;
  g.queue = [];
  for (const gr of waveDef(g.mapIdx, g.wave)) for (let i = 0; i < gr.count; i++) g.queue.push({ type: gr.type, at: gr.at + i * gr.gap });
  g.queue.sort((a, b) => a.at - b.at);
  if (g.queue.some((q) => ENEMIES[q.type].boss)) g.events.push({ type: "boss" });
  return true;
}
function spawn(g, type) {
  const E = ENEMIES[type];
  const hp = Math.round(E.hp * (E.boss ? (1 + 0.07 * (g.wave - 1)) * DIFFS[g.diff].hp : hpScale(g.wave, g.diff)));
  const pts = E.fly ? g.map.fly : g.map.path;
  const p = pointAt(pts, 0);
  g.enemies.push({ id: g.nextId++, type, hp, max: hp, d: 0, prog: 0, x: p.x, y: p.y, dx: p.dx, dy: p.dy, fly: !!E.fly, armor: E.armor + (E.armor ? Math.floor(g.wave / 8) : 0), slowT: 0, slowF: 1, hitT: 0, wob: (g.nextId * 0.37) % 1 });
}
function hurt(g, e, dmg, pierce) {
  if (e.hp <= 0) return;
  e.hp -= armourDamage(dmg, e.armor, pierce);
  e.hitT = 0.12;
  if (e.hp <= 0) {
    const E = ENEMIES[e.type];
    g.gold += E.bounty; g.kills++;
    g.events.push({ type: "kill", x: e.x, y: e.y, enemy: e.type, bounty: E.bounty, boss: !!E.boss });
  }
}
export function step(g, dt) {
  if (g.phase !== "wave") return g.events;
  g.t += dt; g.waveT += dt;
  while (g.queue.length && g.queue[0].at <= g.waveT) spawn(g, g.queue.shift().type);
  // enemies move
  for (const e of g.enemies) {
    if (e.hp <= 0) continue;
    const E = ENEMIES[e.type];
    if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowF = 1; }
    e.hitT -= dt;
    e.d += E.speed * e.slowF * dt;
    const pts = e.fly ? g.map.fly : g.map.path, len = e.fly ? g.map.flyLen : g.map.len;
    e.prog = e.d / len;
    const p = pointAt(pts, e.d);
    e.x = p.x; e.y = p.y; e.dx = p.dx; e.dy = p.dy;
    if (e.d >= len) {
      e.hp = 0; e.leakedOut = true;
      g.lives = Math.max(0, g.lives - E.leak); g.leaked += E.leak;
      g.events.push({ type: "leak", enemy: e.type, n: E.leak });
    }
  }
  // towers
  for (const t of g.towers) {
    const T = TOWERS[t.type];
    if (!T.dmg) continue;
    t.cd -= dt;
    if (t.cd > 0) continue;
    const s = towerStats(g, t);
    if (T.pulse) {
      const hits = g.enemies.filter((e) => e.hp > 0 && (T.air || !e.fly) && Math.hypot(e.x - t.x - 0.5, e.y - t.y - 0.5) <= s.range + ENEMIES[e.type].r * 0.5);
      if (!hits.length) continue;
      t.cd = s.rate;
      for (const e of hits) { if (s.slow) { e.slowF = Math.min(e.slowF, s.slow); e.slowT = T.slowT; } hurt(g, e, s.dmg, T.pierce || 0); }
      g.events.push({ type: "pulse", tower: t.id, tt: t.type, x: t.x + 0.5, y: t.y + 0.5, r: s.range });
    } else {
      const e = pickTarget(g, t, s.range);
      if (!e) continue;
      t.cd = s.rate;
      t.aim = Math.atan2(e.y - t.y - 0.5, e.x - t.x - 0.5);
      g.shots.push({ x: t.x + 0.5, y: t.y + 0.5, target: e.id, tx: e.x, ty: e.y, dmg: s.dmg, splash: s.splash, pierce: T.pierce || 0, speed: T.shot, kind: t.type, air: T.air });
      g.events.push({ type: "shoot", tower: t.id, tt: t.type });
    }
  }
  // shots
  for (const s of g.shots) {
    const e = g.enemies.find((q) => q.id === s.target && q.hp > 0);
    if (e) { s.tx = e.x; s.ty = e.y; }
    const dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy), mv = s.speed * dt;
    if (d <= mv + 0.05) {
      s.done = true;
      if (s.splash) {
        for (const q of g.enemies) if (q.hp > 0 && (!q.fly || s.air) && Math.hypot(q.x - s.tx, q.y - s.ty) <= s.splash) hurt(g, q, q === e ? s.dmg : s.dmg * 0.6, s.pierce);
        g.events.push({ type: "splash", x: s.tx, y: s.ty, r: s.splash });
      } else if (e) { hurt(g, e, s.dmg, s.pierce); g.events.push({ type: "hit", x: s.tx, y: s.ty, kind: s.kind }); }
    } else { s.x += (dx / d) * mv; s.y += (dy / d) * mv; }
  }
  g.shots = g.shots.filter((s) => !s.done);
  g.enemies = g.enemies.filter((e) => e.hp > 0);
  if (g.lives <= 0) { g.phase = "lost"; g.events.push({ type: "lost" }); return g.events; }
  if (!g.queue.length && !g.enemies.length) {
    const bonus = 20 + g.wave * 3;
    g.gold += bonus;
    g.events.push({ type: "waveclear", wave: g.wave, bonus });
    if (g.wave >= WAVES) { g.phase = "won"; g.events.push({ type: "won" }); }
    else { g.wave++; g.phase = "build"; g.shots = []; }
  }
  return g.events;
}
export function wavesCleared(g) { return g.phase === "won" ? WAVES : g.wave - 1; }
// Score: waves × (lives bonus) + gold bonus (+ a win bonus by difficulty).
export function score(g) {
  const w = wavesCleared(g);
  return Math.round(w * 100 + w * g.lives * 5 + g.gold / 2 + (g.phase === "won" ? 1000 * (g.diff + 1) : 0));
}
