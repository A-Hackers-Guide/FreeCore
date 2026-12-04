// Deepdelve — pure rules: floor generator, field of view, combat, monster AI, items.
// No DOM; node tests import this. All randomness goes through seeded mulberry32 streams,
// so a saved run (state.rngState) continues exactly and daily dungeons match for everyone.
import { mulberry32, hashStr } from "../lib/rng.js";

export const MW = 40, MH = 28, LAST = 10, FOV_R = 7, BAG = 10;
export const WALL = 0, FLOOR = 1, STAIRS = 2;
export const DIRS4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/* ---------------------------------------------------------------- content */
// ai: chase | erratic (random half the time, two moves) | slow (acts every other turn) | still (never moves)
//     thief (steals gold then flees) | ranged (shoots in a clear line) | phase (drifts through walls) | boss
export const MONSTERS = {
  gnawler: { name: "Gnawler", hp: 5, atk: 2, def: 0, xp: 2, min: 1, ai: "chase", color: "#a0785a", w: 10 },
  flitter: { name: "Flitterwing", hp: 4, atk: 2, def: 0, xp: 3, min: 1, ai: "erratic", color: "#8e6bd8", w: 8 },
  ooze: { name: "Murk Ooze", hp: 13, atk: 3, def: 1, xp: 5, min: 2, ai: "slow", color: "#4fbf6a", w: 7 },
  sporecap: { name: "Sporecap", hp: 8, atk: 3, def: 0, xp: 4, min: 2, ai: "still", poison: 4, color: "#d4924a", w: 6 },
  skulker: { name: "Skulker", hp: 11, atk: 4, def: 1, xp: 6, min: 3, ai: "chase", color: "#6f9a3a", w: 9 },
  pilferer: { name: "Pilferer", hp: 9, atk: 2, def: 1, xp: 6, min: 3, ai: "thief", color: "#c9b037", w: 5 },
  archer: { name: "Bone Archer", hp: 9, atk: 4, def: 1, xp: 8, min: 4, ai: "ranged", range: 5, color: "#e8e2cf", w: 7 },
  wisp: { name: "Gloom Wisp", hp: 7, atk: 5, def: 2, xp: 9, min: 5, ai: "phase", color: "#7fd6ff", w: 6 },
  brute: { name: "Cragbrute", hp: 26, atk: 7, def: 3, xp: 16, min: 6, ai: "chase", color: "#9a8f86", w: 6 },
  imp: { name: "Ember Imp", hp: 12, atk: 6, def: 2, xp: 12, min: 7, ai: "ranged", range: 4, color: "#ff6a3d", w: 6 },
  warden: { name: "The Deepwarden", hp: 110, atk: 10, def: 5, xp: 100, min: 99, ai: "boss", range: 6, color: "#b43cff", w: 0 },
};
// kind: heal | fury | stone | blink | map | thunder | weapon | armour
export const ITEMS = {
  heal: { name: "Healing Draught", kind: "heal", color: "#ff5d73", w: 10 },
  fury: { name: "Fury Tonic", kind: "fury", color: "#ffa23a", w: 4 },
  stone: { name: "Stoneskin Elixir", kind: "stone", color: "#8fa3b8", w: 4 },
  blink: { name: "Scroll of Blinking", kind: "blink", color: "#9be7ff", w: 4 },
  map: { name: "Scroll of Seeing", kind: "map", color: "#ffe28a", w: 4 },
  thunder: { name: "Scroll of Thunder", kind: "thunder", color: "#c7a6ff", w: 4 },
  knife: { name: "Rusty Knife", kind: "weapon", bonus: 1, tier: 0 },
  blade: { name: "Hunter's Blade", kind: "weapon", bonus: 3, tier: 1 },
  axe: { name: "Runed Axe", kind: "weapon", bonus: 5, tier: 2 },
  glaive: { name: "Starforged Glaive", kind: "weapon", bonus: 8, tier: 3 },
  vest: { name: "Padded Vest", kind: "armour", bonus: 1, tier: 0 },
  ring: { name: "Ringmail", kind: "armour", bonus: 2, tier: 1 },
  scale: { name: "Scale Coat", kind: "armour", bonus: 4, tier: 2 },
  plate: { name: "Warden Plate", kind: "armour", bonus: 6, tier: 3 },
};
export const isPotion = (k) => ["heal", "fury", "stone"].includes(ITEMS[k]?.kind);
export const xpNext = (lvl) => lvl * 12;
export const scoreOf = (s) => s.depth * (s.player.gold + 5 * s.player.kills) + (s.won ? 2500 : 0);

/* ---------------------------------------------------------------- helpers */
export const idx = (x, y) => y * MW + x;
export const inMap = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH;
export const walkable = (t) => t === FLOOR || t === STAIRS;
const weighted = (rng, list) => { let tot = 0; for (const [, w] of list) tot += w; let r = rng() * tot; for (const [k, w] of list) { r -= w; if (r < 0) return k; } return list[list.length - 1][0]; };
export const floorRng = (seed, depth) => mulberry32(hashStr(seed + ":floor:" + depth));

// BFS distance map from (sx, sy) over walkable tiles (4-way). -1 = unreachable.
export function distMap(tiles, sx, sy, pass = walkable) {
  const d = new Int16Array(MW * MH).fill(-1);
  const q = [idx(sx, sy)]; d[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % MW, y = (i / MW) | 0;
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx, ny = y + dy;
      if (!inMap(nx, ny)) continue;
      const j = idx(nx, ny);
      if (d[j] < 0 && pass(tiles[j], j)) { d[j] = d[i] + 1; q.push(j); }
    }
  }
  return d;
}

/* -------------------------------------------------------------- generator */
export function makeMonster(type, x, y, depth) {
  const M = MONSTERS[type], over = Math.max(0, depth - M.min);
  const hp = Math.round(M.hp * (1 + 0.12 * over));
  return { type, x, y, hp, maxHp: hp, atk: M.atk + Math.floor(over / 2), def: M.def + Math.floor(over / 4), awake: false, t: 0, loot: 0, flee: false };
}
function pickItem(rng, depth) {
  if (rng() < 0.22) { // gear, tier rises with depth
    const tier = Math.min(3, Math.max(0, Math.floor((depth + rng.int(4) - 1) / 3)));
    const kind = rng() < 0.5 ? "weapon" : "armour";
    return Object.keys(ITEMS).find((k) => ITEMS[k].kind === kind && ITEMS[k].tier === tier);
  }
  return weighted(rng, Object.entries(ITEMS).filter(([, v]) => v.w).map(([k, v]) => [k, v.w]));
}

export function generateFloor(seed, depth) {
  const rng = floorRng(seed, depth);
  const tiles = new Uint8Array(MW * MH);
  const rooms = [];
  for (let tries = 0; tries < 400 && rooms.length < 9; tries++) {
    const w = 4 + rng.int(6), h = 4 + rng.int(4);
    const x = 1 + rng.int(MW - w - 2), y = 1 + rng.int(MH - h - 2);
    if (rooms.some((r) => x <= r.x + r.w + 1 && x + w + 1 >= r.x && y <= r.y + r.h + 1 && y + h + 1 >= r.y)) continue;
    rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
  }
  rooms.sort((a, b) => a.cx - b.cx || a.cy - b.cy);
  for (const r of rooms) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) tiles[idx(x, y)] = FLOOR;
  const carve = (a, b) => { // L-shaped corridor between room centres
    let x = a.cx, y = a.cy;
    const horizFirst = rng() < 0.5;
    const stepX = () => { while (x !== b.cx) { x += Math.sign(b.cx - x); tiles[idx(x, y)] = FLOOR; } };
    const stepY = () => { while (y !== b.cy) { y += Math.sign(b.cy - y); tiles[idx(x, y)] = FLOOR; } };
    if (horizFirst) { stepX(); stepY(); } else { stepY(); stepX(); }
  };
  for (let i = 1; i < rooms.length; i++) carve(rooms[i - 1], rooms[i]);
  for (let k = 0; k < 2; k++) { const a = rng.int(rooms.length), b = rng.int(rooms.length); if (a !== b) carve(rooms[a], rooms[b]); }
  const start = rooms[0];
  const px = start.cx, py = start.cy;
  const d = distMap(tiles, px, py);
  // farthest room centre holds the stairs (or the guardian on the last floor)
  let far = rooms[rooms.length - 1], best = -1;
  for (const r of rooms) if (d[idx(r.cx, r.cy)] > best) { best = d[idx(r.cx, r.cy)]; far = r; }
  const sx = far.cx, sy = far.cy;
  if (depth < LAST) tiles[idx(sx, sy)] = STAIRS;
  const used = new Set([idx(px, py), idx(sx, sy)]);
  const freeSpot = (avoidStart) => {
    for (let t = 0; t < 200; t++) {
      const r = rooms[rng.int(rooms.length)];
      const x = r.x + rng.int(r.w), y = r.y + rng.int(r.h), i = idx(x, y);
      if (used.has(i) || (avoidStart && Math.abs(x - px) + Math.abs(y - py) < 6)) continue;
      used.add(i); return [x, y];
    }
    return null;
  };
  const monsters = [];
  const pool = Object.entries(MONSTERS).filter(([, m]) => m.min <= depth).map(([k, m]) => [k, m.w + Math.max(0, 3 - Math.abs(depth - m.min - 1))]);
  const nMon = 4 + depth + rng.int(3);
  for (let i = 0; i < nMon; i++) { const p = freeSpot(true); if (p) monsters.push(makeMonster(weighted(rng, pool), p[0], p[1], depth)); }
  if (depth === LAST) {
    const boss = makeMonster("warden", sx, sy, depth);
    monsters.push(boss);
  }
  const items = [];
  const nItems = 3 + rng.int(3) + (depth === 1 ? 1 : 0);
  for (let i = 0; i < nItems; i++) { const p = freeSpot(false); if (p) items.push({ x: p[0], y: p[1], k: pickItem(rng, depth) }); }
  const nGold = 3 + rng.int(3);
  for (let i = 0; i < nGold; i++) { const p = freeSpot(false); if (p) items.push({ x: p[0], y: p[1], k: "gold", n: (4 + rng.int(9)) * depth + rng.int(5) }); }
  return { tiles, rooms, start: [px, py], stairs: [sx, sy], monsters, items };
}

/* ------------------------------------------------------------------- FOV */
export function lineCells(x0, y0, x1, y1) {
  const out = [];
  let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
  for (;;) {
    out.push([x0, y0]);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
  return out;
}
// Visible set (Uint8Array) by casting rays to every cell on the radius square; walls are lit but block.
export function computeFov(tiles, px, py, r = FOV_R) {
  const vis = new Uint8Array(MW * MH);
  vis[idx(px, py)] = 1;
  const cast = (tx, ty) => {
    for (const [x, y] of lineCells(px, py, tx, ty)) {
      if (!inMap(x, y)) break;
      if ((x - px) ** 2 + (y - py) ** 2 > r * r + r) break;
      vis[idx(x, y)] = 1;
      if (!walkable(tiles[idx(x, y)])) break;
    }
  };
  for (let k = -r; k <= r; k++) { cast(px + k, py - r); cast(px + k, py + r); cast(px - r, py + k); cast(px + r, py + k); }
  return vis;
}
export function clearLine(tiles, x0, y0, x1, y1) {
  const cells = lineCells(x0, y0, x1, y1);
  for (let i = 1; i < cells.length - 1; i++) if (!walkable(tiles[idx(cells[i][0], cells[i][1])])) return false;
  return true;
}

/* ---------------------------------------------------------------- combat */
// Hit chance rises with attack over defence; damage = attack - def/2 ± 1, crits double.
export function attackRoll(atk, def, rng, critChance = 0) {
  const chance = Math.min(0.95, Math.max(0.45, 0.78 + (atk - def) * 0.025));
  if (rng() >= chance) return { hit: false, dmg: 0, crit: false };
  let dmg = Math.max(1, atk - Math.floor(def / 2) + rng.int(3) - 1);
  const crit = rng() < critChance;
  if (crit) dmg *= 2;
  return { hit: true, dmg, crit };
}
export const playerAtk = (p) => p.atk + (p.weapon ? ITEMS[p.weapon].bonus : 0) + (p.fury > 0 ? 4 : 0);
export const playerDef = (p) => p.def + (p.armour ? ITEMS[p.armour].bonus : 0) + (p.stone > 0 ? 4 : 0);

/* ----------------------------------------------------------------- state */
export function newGame(seed) {
  const s = {
    seed: String(seed), depth: 0, turn: 0, rngState: hashStr(seed + ":play") >>> 0, won: false, dead: false, cause: "",
    player: { x: 0, y: 0, hp: 24, maxHp: 24, atk: 3, def: 0, lvl: 1, xp: 0, gold: 0, kills: 0, weapon: "knife", armour: null, fury: 0, stone: 0, poison: 0, bag: ["heal"] },
    tiles: null, seen: null, monsters: [], items: [], log: [],
  };
  enterFloor(s, 1);
  return s;
}
export function enterFloor(s, depth) {
  const f = generateFloor(s.seed, depth);
  s.depth = depth; s.tiles = f.tiles; s.seen = new Uint8Array(MW * MH);
  s.monsters = f.monsters; s.items = f.items; s.stairs = f.stairs;
  s.player.x = f.start[0]; s.player.y = f.start[1];
  refreshFov(s);
  log(s, depth === LAST ? "Floor 10. The Deepwarden stirs somewhere below the dark." : `You reach floor ${depth}.`, "info");
}
export function refreshFov(s) {
  s.vis = computeFov(s.tiles, s.player.x, s.player.y);
  for (let i = 0; i < s.vis.length; i++) if (s.vis[i]) s.seen[i] = 1;
}
function log(s, text, kind = "") { s.log.push({ text, kind, turn: s.turn }); if (s.log.length > 40) s.log.shift(); }
export const monsterAt = (s, x, y) => s.monsters.find((m) => m.x === x && m.y === y && m.hp > 0);
const occupied = (s, x, y) => (s.player.x === x && s.player.y === y) || !!monsterAt(s, x, y);

export function serialize(s) {
  const { vis, ...rest } = s;
  return { ...rest, tiles: Array.from(s.tiles).join(""), seen: Array.from(s.seen).join("") };
}
export function deserialize(o) {
  const s = { ...o, tiles: Uint8Array.from(o.tiles, Number), seen: Uint8Array.from(o.seen, Number) };
  s.player = { ...o.player, bag: [...o.player.bag] };
  s.monsters = o.monsters.map((m) => ({ ...m })); s.items = o.items.map((i) => ({ ...i })); s.log = o.log.slice();
  refreshFov(s);
  return s;
}

/* --------------------------------------------------------------- actions */
// act(s, action) → events[]. action: {type:"move",dx,dy} | {type:"wait"} | {type:"use",i} | {type:"drop",i} | {type:"descend"} | {type:"pickup"}
// Events drive the UI: {e:"hit"|"miss"|"die"|"shoot"|"heal"|"pickup"|"levelup"|"descend"|"steal"|"summon"|"thunder"|"blink", ...}
export function act(s, a) {
  if (s.dead || s.won) return [];
  const rng = mulberry32(s.rngState);
  const ev = [];
  const p = s.player;
  let took = true;
  if (a.type === "move") {
    const nx = p.x + a.dx, ny = p.y + a.dy;
    const m = monsterAt(s, nx, ny);
    if (m) playerAttack(s, m, rng, ev);
    else if (inMap(nx, ny) && walkable(s.tiles[idx(nx, ny)])) { p.x = nx; p.y = ny; ev.push({ e: "move" }); pickup(s, ev, true); }
    else took = false;
  } else if (a.type === "descend") {
    if (s.tiles[idx(p.x, p.y)] !== STAIRS) took = false;
    else { enterFloor(s, s.depth + 1); ev.push({ e: "descend", depth: s.depth }); s.rngState = rng.state(); s.turn++; return ev; }
  } else if (a.type === "pickup") {
    took = pickup(s, ev, false);
  } else if (a.type === "use") {
    took = useItem(s, a.i, rng, ev);
  } else if (a.type === "drop") {
    const k = p.bag[a.i];
    if (!k || s.items.some((it) => it.x === p.x && it.y === p.y)) { took = false; if (k) log(s, "Something already lies here."); }
    else { p.bag.splice(a.i, 1); s.items.push({ x: p.x, y: p.y, k }); log(s, `You drop the ${ITEMS[k].name}.`); }
  }
  if (!took) { s.rngState = rng.state(); return ev; }
  s.turn++;
  refreshFov(s);
  monstersAct(s, rng, ev);
  tickStatus(s, ev);
  refreshFov(s);
  s.rngState = rng.state();
  return ev;
}
// The context action for A: descend on stairs, pick up an item here, else wait a turn.
export function contextAction(s) {
  const p = s.player;
  if (s.tiles[idx(p.x, p.y)] === STAIRS) return { type: "descend" };
  if (s.items.some((it) => it.x === p.x && it.y === p.y)) return { type: "pickup" };
  return { type: "wait" };
}

function pickup(s, ev, auto) {
  const p = s.player;
  const i = s.items.findIndex((it) => it.x === p.x && it.y === p.y);
  if (i < 0) { if (!auto) log(s, "Nothing here."); return false; }
  const it = s.items[i];
  if (it.k === "gold") { p.gold += it.n; s.items.splice(i, 1); log(s, `You pick up ${it.n} gold.`, "gold"); ev.push({ e: "gold", n: it.n }); return true; }
  if (p.bag.length >= BAG) { log(s, `Your bag is full (${BAG}). Drop or use something.`, "warn"); return false; }
  p.bag.push(it.k); s.items.splice(i, 1);
  log(s, `You pick up the ${ITEMS[it.k].name}.`, "item"); ev.push({ e: "pickup", k: it.k });
  return true;
}

function gainXp(s, n, ev) {
  const p = s.player;
  p.xp += n;
  while (p.xp >= xpNext(p.lvl)) {
    p.xp -= xpNext(p.lvl); p.lvl++;
    p.maxHp += 6; p.hp = Math.min(p.maxHp, p.hp + 10); p.atk += 1; if (p.lvl % 3 === 0) p.def += 1;
    log(s, `You reach level ${p.lvl}! You feel stronger.`, "good"); ev.push({ e: "levelup", lvl: p.lvl });
  }
}
function killMonster(s, m, ev) {
  m.hp = 0;
  const M = MONSTERS[m.type];
  s.player.kills++;
  log(s, `The ${M.name} is slain.`, "good");
  ev.push({ e: "die", x: m.x, y: m.y, type: m.type });
  if (m.loot > 0 && !s.items.some((it) => it.x === m.x && it.y === m.y)) s.items.push({ x: m.x, y: m.y, k: "gold", n: m.loot });
  s.monsters = s.monsters.filter((o) => o.hp > 0);
  gainXp(s, M.xp, ev);
  if (m.type === "warden") { s.won = true; log(s, "The Deepwarden crumbles. The deep is yours!", "good"); ev.push({ e: "win" }); }
}
function playerAttack(s, m, rng, ev) {
  const p = s.player, M = MONSTERS[m.type];
  m.awake = true;
  const r = attackRoll(playerAtk(p), m.def, rng, 0.1);
  ev.push({ e: r.hit ? "hit" : "miss", x: m.x, y: m.y, dmg: r.dmg, crit: r.crit, by: "player" });
  if (!r.hit) { log(s, `You miss the ${M.name}.`); return; }
  m.hp -= r.dmg;
  log(s, `You ${r.crit ? "crit" : "hit"} the ${M.name} for ${r.dmg}.`);
  if (m.hp <= 0) killMonster(s, m, ev);
}
function hurtPlayer(s, dmg, cause, ev) {
  const p = s.player;
  p.hp -= dmg;
  if (p.hp <= 0 && !s.dead) { p.hp = 0; s.dead = true; s.cause = cause; log(s, `You fall to the ${cause}.`, "bad"); ev.push({ e: "dead" }); }
}
function monsterHits(s, m, rng, ev, ranged) {
  const p = s.player, M = MONSTERS[m.type];
  const r = attackRoll(m.atk, playerDef(p), rng);
  if (ranged) ev.push({ e: "shoot", x: m.x, y: m.y, tx: p.x, ty: p.y, type: m.type });
  ev.push({ e: r.hit ? "hit" : "miss", x: p.x, y: p.y, dmg: r.dmg, by: m.type, from: [m.x, m.y], ranged });
  if (!r.hit) { log(s, `The ${M.name} ${ranged ? "shoots and " : ""}misses.`); return; }
  log(s, `The ${M.name} ${ranged ? (m.type === "archer" ? "shoots" : "scorches") : "hits"} you for ${r.dmg}.`, "bad");
  hurtPlayer(s, r.dmg, M.name, ev);
  if (M.poison && !s.dead) { p.poison = Math.max(p.poison, M.poison); log(s, "You are poisoned!", "bad"); }
  if (m.type === "pilferer" && p.gold > 0 && !m.flee) {
    const n = Math.min(p.gold, 10 + s.depth * 5);
    p.gold -= n; m.loot += n; m.flee = true;
    log(s, `The Pilferer snatches ${n} gold and runs!`, "warn"); ev.push({ e: "steal", n, x: m.x, y: m.y });
  }
}
const adjacent = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;

// One monster turn for every monster: wake when seen, then act by behaviour.
export function monstersAct(s, rng, ev) {
  const p = s.player;
  const dist = distMap(s.tiles, p.x, p.y);
  const tryStep = (m, nx, ny, phase = false) => {
    if (!inMap(nx, ny) || occupied(s, nx, ny)) return false;
    if (!phase && !walkable(s.tiles[idx(nx, ny)])) return false;
    if (phase && (nx === 0 || ny === 0 || nx === MW - 1 || ny === MH - 1)) return false;
    m.x = nx; m.y = ny; return true;
  };
  const chaseStep = (m) => { // step to the neighbour closest to the player along the BFS map
    let best = null, bd = dist[idx(m.x, m.y)];
    if (bd < 0) bd = 9999;
    for (const [dx, dy] of rng.shuffle(DIRS4.slice())) {
      const nx = m.x + dx, ny = m.y + dy;
      if (!inMap(nx, ny)) continue;
      const d = dist[idx(nx, ny)];
      if (d >= 0 && d < bd && !occupied(s, nx, ny)) { bd = d; best = [nx, ny]; }
    }
    if (best) { m.x = best[0]; m.y = best[1]; return true; }
    return false;
  };
  const randomStep = (m) => { for (const [dx, dy] of rng.shuffle(DIRS4.slice())) if (tryStep(m, m.x + dx, m.y + dy)) return true; return false; };
  for (const m of s.monsters.slice()) {
    if (m.hp <= 0 || s.dead) continue;
    const M = MONSTERS[m.type];
    m.t++;
    const seen = s.vis[idx(m.x, m.y)] === 1;
    if (seen && !m.awake) { m.awake = true; if (m.type === "warden") log(s, "The Deepwarden turns its hollow gaze on you.", "warn"); }
    if (!m.awake) { if (M.ai !== "still" && rng() < 0.2) randomStep(m); continue; }
    switch (M.ai) {
      case "still": if (adjacent(m, p)) monsterHits(s, m, rng, ev, false); break;
      case "slow": if (m.t % 2) break; // falls through to chase on even turns
      // eslint-disable-next-line no-fallthrough
      case "chase": if (adjacent(m, p)) monsterHits(s, m, rng, ev, false); else chaseStep(m); break;
      case "erratic":
        for (let k = 0; k < 2 && !s.dead; k++) {
          if (adjacent(m, p) && rng() < 0.6) { monsterHits(s, m, rng, ev, false); break; }
          if (rng() < 0.5) randomStep(m); else chaseStep(m);
        }
        break;
      case "thief":
        if (m.flee) { // run to the farthest neighbour; vanish once well away and unseen
          let best = null, bd = dist[idx(m.x, m.y)];
          for (const [dx, dy] of DIRS4) { const nx = m.x + dx, ny = m.y + dy; if (!inMap(nx, ny)) continue; const d = dist[idx(nx, ny)]; if (d > bd && !occupied(s, nx, ny)) { bd = d; best = [nx, ny]; } }
          if (best) { m.x = best[0]; m.y = best[1]; }
        } else if (adjacent(m, p)) monsterHits(s, m, rng, ev, false); else chaseStep(m);
        break;
      case "ranged": {
        const md = Math.abs(m.x - p.x) + Math.abs(m.y - p.y);
        if (adjacent(m, p)) monsterHits(s, m, rng, ev, false);
        else if (md <= M.range && seen && clearLine(s.tiles, m.x, m.y, p.x, p.y) && rng() < 0.75) monsterHits(s, m, rng, ev, true);
        else chaseStep(m);
        break;
      }
      case "phase": {
        if (adjacent(m, p)) { monsterHits(s, m, rng, ev, false); break; }
        const dx = Math.sign(p.x - m.x), dy = Math.sign(p.y - m.y);
        const opts = Math.abs(p.x - m.x) > Math.abs(p.y - m.y) ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
        for (const [ox, oy] of opts) if ((ox || oy) && tryStep(m, m.x + ox, m.y + oy, true)) break;
        break;
      }
      case "boss": {
        if (m.t % 7 === 0) { // summon two flitters next to itself
          let n = 0;
          for (const [dx, dy] of DIRS4) {
            if (n >= 2) break;
            const nx = m.x + dx, ny = m.y + dy;
            if (inMap(nx, ny) && walkable(s.tiles[idx(nx, ny)]) && !occupied(s, nx, ny)) { const f = makeMonster("flitter", nx, ny, s.depth); f.awake = true; s.monsters.push(f); n++; }
          }
          if (n) { log(s, "The Deepwarden calls its swarm!", "warn"); ev.push({ e: "summon", x: m.x, y: m.y }); }
          break;
        }
        const md = Math.abs(m.x - p.x) + Math.abs(m.y - p.y);
        if (adjacent(m, p)) monsterHits(s, m, rng, ev, false);
        else if (md <= M.range && m.t % 3 === 0 && clearLine(s.tiles, m.x, m.y, p.x, p.y)) monsterHits(s, m, rng, ev, true);
        else chaseStep(m);
        break;
      }
    }
    // a fleeing thief that escapes sight for a while is gone (with your gold)
    if (M.ai === "thief" && m.flee && s.vis[idx(m.x, m.y)] !== 1 && rng() < 0.25) { m.hp = 0; log(s, "You hear the Pilferer's footsteps fade away.", "warn"); }
  }
  s.monsters = s.monsters.filter((m) => m.hp > 0);
}

function tickStatus(s, ev) {
  const p = s.player;
  if (p.fury > 0 && --p.fury === 0) log(s, "Your fury fades.");
  if (p.stone > 0 && --p.stone === 0) log(s, "Your skin softens again.");
  if (p.poison > 0 && !s.dead) { p.poison--; ev.push({ e: "hit", x: p.x, y: p.y, dmg: 1, by: "poison" }); hurtPlayer(s, 1, "poison", ev); }
  else if (s.turn % 8 === 0 && p.hp < p.maxHp) p.hp++;
}

export function useItem(s, i, rng, ev) {
  const p = s.player, k = p.bag[i];
  if (!k) return false;
  const I = ITEMS[k];
  const consume = () => p.bag.splice(i, 1);
  switch (I.kind) {
    case "heal": { if (p.hp >= p.maxHp && !p.poison) { log(s, "You are already at full health."); return false; } const n = Math.min(p.maxHp - p.hp, Math.ceil(p.maxHp * 0.5) + 5); p.hp += n; p.poison = 0; consume(); log(s, `You drink the ${I.name} and recover ${n} HP.`, "good"); ev.push({ e: "heal", n }); return true; }
    case "fury": p.fury = 15; consume(); log(s, "Fury burns in your veins! (+4 attack)", "good"); ev.push({ e: "buff" }); return true;
    case "stone": p.stone = 15; consume(); log(s, "Your skin hardens like rock! (+4 defence)", "good"); ev.push({ e: "buff" }); return true;
    case "map": for (let j = 0; j < s.seen.length; j++) if (s.tiles[j] !== WALL || hasFloorNeighbour(s.tiles, j)) s.seen[j] = 1; consume(); log(s, "The whole floor unfolds in your mind.", "good"); ev.push({ e: "map" }); return true;
    case "blink": {
      const spots = [];
      for (let j = 0; j < s.tiles.length; j++) if (s.tiles[j] === FLOOR && !occupied(s, j % MW, (j / MW) | 0)) spots.push(j);
      const j = spots[rng.int(spots.length)];
      ev.push({ e: "blink", fx: p.x, fy: p.y });
      p.x = j % MW; p.y = (j / MW) | 0; consume(); log(s, "The world folds. You are elsewhere.", "info");
      refreshFov(s); return true;
    }
    case "thunder": {
      const hit = s.monsters.filter((m) => s.vis[idx(m.x, m.y)]);
      consume();
      log(s, hit.length ? "Thunder cracks through every foe in sight!" : "Thunder rolls harmlessly around you.", "good");
      ev.push({ e: "thunder" });
      for (const m of hit) { const d = 8 + s.depth * 2; m.hp -= d; m.awake = true; ev.push({ e: "hit", x: m.x, y: m.y, dmg: d, by: "player" }); if (m.hp <= 0) killMonster(s, m, ev); }
      return true;
    }
    case "weapon": case "armour": {
      const slot = I.kind === "weapon" ? "weapon" : "armour";
      const old = p[slot];
      p[slot] = k; consume();
      if (old) p.bag.push(old);
      log(s, `You equip the ${I.name} (+${I.bonus} ${slot === "weapon" ? "attack" : "defence"}).`, "item"); ev.push({ e: "equip" });
      return true;
    }
  }
  return false;
}
function hasFloorNeighbour(tiles, j) {
  const x = j % MW, y = (j / MW) | 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (inMap(nx, ny) && walkable(tiles[idx(nx, ny)])) return true; }
  return false;
}
export const firstPotion = (s) => { const b = s.player.bag; const h = b.indexOf("heal"); return h >= 0 ? h : b.findIndex(isPotion); };

// Shortest 4-way path over tiles the player has seen (for tap-to-walk). Returns [[x,y],...] excluding start.
export function pathTo(s, tx, ty) {
  if (!inMap(tx, ty) || !s.seen[idx(tx, ty)]) return null;
  const d = distMap(s.tiles, tx, ty, (t, j) => walkable(t) && s.seen[j]);
  const p = s.player;
  if (d[idx(p.x, p.y)] < 0) {
    return null;
  }
  const out = [];
  let x = p.x, y = p.y;
  while (x !== tx || y !== ty) {
    let nx = -1, ny = -1;
    for (const [dx, dy] of DIRS4) { const ax = x + dx, ay = y + dy; if (inMap(ax, ay) && d[idx(ax, ay)] === d[idx(x, y)] - 1) { nx = ax; ny = ay; break; } }
    if (nx < 0) break;
    out.push([nx, ny]); x = nx; y = ny;
  }
  return out;
}
