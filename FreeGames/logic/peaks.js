// Pip's Peaks: pure platformer logic (no DOM). Levels, parsing, physics,
// reachability check and level codes. games/peaks.js draws and drives it.
//
// Tile legend (one char per 32 px cell):
//   .  empty          #  ground           I  ice (slippery ground)   =  ledge (jump up through it)
//   ^  thorns         C  crumble block    S  spring pad              o  berry
//   P  Pip's start    F  flag (goal)      b  beetle                  M  sliding platform (2 wide, left/right)
//   V  lift platform (2 wide, up/down)    :  stop marker for platforms (invisible)

export const TS = 32;
export const THEMES = ["meadow", "caves", "summit"];
export const WORLDS = [
  { name: "Clover Meadow", theme: "meadow" },
  { name: "Glowroot Caves", theme: "caves" },
  { name: "Frostcap Summit", theme: "summit" },
];
export const TILE_CHARS = ".#I=^CSoPFbMV:";
const SOLID = new Set(["#", "I", "C", "S"]);

// Physics constants (px, s)
export const PHYS = {
  RUN: 210, ACC_G: 2000, ACC_A: 1300, FRIC_G: 2400, FRIC_A: 520, ICE_ACC: 650, ICE_FRIC: 260,
  GRAV: 1900, JUMP: 640, CUT: 260, SPRING: 990, FALL: 760, COYOTE: 0.1, BUFFER: 0.13, STOMP: 430, SUB: 1 / 240,
  PW: 20, PH: 24,
};

// <levels> (generated from SP/work-peaks/buildlevels.mjs, hand-designed)
export const LEVELS = [
  { id: "1-1", name: "Hello Hills", theme: "meadow", rows: [
    "........................................................",
    "........................................................",
    "........................................................",
    "........................................................",
    "........................................................",
    "........................................................",
    "........................................................",
    "..................................o.....................",
    ".................................===....................",
    ".................oo..........................ooo........",
    "...........o....####..........##........................",
    "..P.......###...####..........##.....b...............F..",
    "######################...###############...#############",
    "######################...###############...#############",
    "######################...###############...#############",
  ] },
  { id: "1-2", name: "Spring Fields", theme: "meadow", rows: [
    "................................................................",
    "................................................................",
    "................................................................",
    "................................................................",
    ".........................o.o.o..................................",
    ".......................########.................................",
    ".......................########.................................",
    "...............................................o................",
    "................................................................",
    "......................................##......===...............",
    "........o.............................##..........==............",
    "..P.................S.............b...##...b.................F..",
    "##############...#############################.......###########",
    "##############...#############################.......###########",
    "##############...#############################.......###########",
  ] },
  { id: "1-3", name: "Beetle Bridge", theme: "meadow", rows: [
    "................................................................",
    "................................................................",
    "................................................................",
    "................................................................",
    "................................................................",
    "..............................................o.................",
    "................................................................",
    "....................o...........................................",
    "..............................................C...........o.....",
    "..P.................b...b........b.........C.....C.......b...F..",
    "###############============##############............###########",
    "###############............##############............###########",
    "###############............##############............###########",
    "###############............##############............###########",
    "###############............##############............###########",
  ] },
  { id: "1-4", name: "Windy Ridge", theme: "meadow", rows: [
    "........................................................................",
    "........................................................................",
    ".................................................oo.....................",
    "................................................====....................",
    "........................................................................",
    "...........................o...o........................................",
    "........................................................................",
    "........................................b....S..........................",
    "...............#####.M.....##M......##########..........................",
    "............o..#####.......##.......##########.............o............",
    "..........##########.......##.......##########..........................",
    "..P.......##########.......##.......##########............^^^....b...F..",
    "####################.......##.......##########......####################",
    "####################.......##.......##########......####################",
    "####################.......##.......##########......####################",
  ] },
  { id: "2-1", name: "Glowroot Hollow", theme: "caves", rows: [
    "############################################################",
    "############################################################",
    "############################################################",
    ".................................................###########",
    "............................................................",
    "............................................................",
    "....................................o.o.....................",
    "............................................................",
    "............................o.....CCCCCC....................",
    "...........o.......o....###.................................",
    "........................###....##...........................",
    "..P.......^^......^^^...###^^^.##^^^^^^^^.....b.....b....F..",
    "############################################################",
    "############################################################",
    "############################################################",
  ] },
  { id: "2-2", name: "Crystal Lift", theme: "caves", rows: [
    "################################################",
    "................................................",
    "...............o................................",
    "..............:.........oo......................",
    "...........................b....:...............",
    "...................############.................",
    "...................############.V...............",
    "...................############.................",
    "...................############..o..............",
    "...................############.............o...",
    ".......o...........############.................",
    "..P...........V....############........^^....F..",
    "#############.:....############.:...############",
    "#############......############.....############",
    "#############......############.....############",
  ] },
  { id: "2-3", name: "Crumble Chasm", theme: "caves", rows: [
    "################################################################",
    "................................................................",
    ".................................o........o.....................",
    "................................................................",
    "...............................=====...CC.......................",
    "............................................CC..................",
    "....................................................o...........",
    "..............o....o...................................b.....F..",
    ".................................................###############",
    "..............CC...CC............................###############",
    ".........CC.............CC..S....................###############",
    "..P........................###...................###############",
    "#######....................###...................###############",
    "#######....................###...................###############",
    "#######....................###...................###############",
  ] },
  { id: "2-4", name: "Lantern Depths", theme: "caves", rows: [
    "########################################################################",
    "########################################################################",
    "....................................:...................................",
    "............................................o...........................",
    ".....................................o..................................",
    "...........................................^^...........................",
    ".................o.....................##########....o..................",
    "....................................V..##########.......................",
    ".......................................##########..CC............o......",
    ".........:M......##M.....:....b........##########.......................",
    ".................##......##########....##########......CC...............",
    "..P......^^^^^^^^##^^^^^^##########....##########..............b...b..F.",
    "###################################.:..##########..........#############",
    "###################################....##########..........#############",
    "###################################....##########..........#############",
  ] },
  { id: "3-1", name: "Frost Steps", theme: "summit", rows: [
    "................................................................",
    "................................................................",
    "................................................................",
    "..................................................o.............",
    "................................................====............",
    "................................................................",
    "................................................................",
    "............................o...................................",
    "................................................................",
    "............................^.............o.....................",
    "..............o........IIIIIIIIIIII.............................",
    "..P....................IIIIIIIIIIII.....b.....S..............F..",
    "########IIIIIIIIIIIII..IIIIIIIIIIII#############################",
    "########IIIIIIIIIIIII..IIIIIIIIIIII#############################",
    "########IIIIIIIIIIIII..IIIIIIIIIIII#############################",
  ] },
  { id: "3-2", name: "Icicle Run", theme: "summit", rows: [
    "........................................................................",
    "........................................................................",
    "........................................................................",
    "................................................o.......................",
    "........................................................................",
    ".............................................................o..........",
    "..............................o..........:M.....IM.....:................",
    "................................................I...........^^^......F..",
    "................o.................b.............I......#################",
    "............................IIIIIIIIIIIII.......I......#################",
    "............^......^^.......IIIIIIIIIIIII.......I......#################",
    "..P...IIIIIIIIIIIIIIIIIIII..IIIIIIIIIIIII.......I......#################",
    "######IIIIIIIIIIIIIIIIIIII..IIIIIIIIIIIII^^^^^^^I^^^^^^#################",
    "######IIIIIIIIIIIIIIIIIIII..IIIIIIIIIIIII#######I#######################",
    "######IIIIIIIIIIIIIIIIIIII..IIIIIIIIIIIII#######I#######################",
  ] },
  { id: "3-3", name: "Cloudbreak Climb", theme: "summit", rows: [
    "#..........................#",
    "#.F........................#",
    "#####......................#",
    "#..........................#",
    "#......CC...o..............#",
    "#..........................#",
    "#.........CC...........:...#",
    "#..............IIIIII......#",
    "#..........................#",
    "#..........................#",
    "#.......................o..#",
    "#..........................#",
    "#..........................#",
    "#..........................#",
    "#..........................#",
    "#...................b..V...#",
    "#.................#####:...#",
    "#..........................#",
    "#...............o..........#",
    "#..........................#",
    "#..........................#",
    "#..........................#",
    "#..........................#",
    "#...............S..........#",
    "#.........====.###.........#",
    "#.....o....................#",
    "#..........................#",
    "#....====..................#",
    "#..........................#",
    "#..P.......................#",
    "############################",
    "############################",
  ] },
  { id: "3-4", name: "Pip's Peak", theme: "summit", rows: [
    "................................................................................",
    "......................................o.........................................",
    ".................................................o..............................",
    "............................................................o...................",
    ".....................................====:M......#M.....:.......................",
    "................................................................................",
    ".........................................................########...o...........",
    ".........................................................########...............",
    "..............................o..........................########..^............",
    "....................o....................................########IIIIII.........",
    "............o............................................########IIIIII.........",
    ".......................C.....b..b.S......................########IIIIII.........",
    "...................CC.....#########......................########IIIIII.........",
    ".........IIIIIIII.........#########......................########IIIIII...b..F..",
    "..P......IIIIIIII.........#########......................########IIIIII#########",
    "#########IIIIIIII^^^^^^^^^#########......................########IIIIII#########",
    "#########IIIIIIII##################......................########IIIIII#########",
    "#########IIIIIIII##################......................########IIIIII#########",
  ] },
];
// </levels>

/* ------------------------------------------------------------- parsing */
export function parseLevel(def) {
  const rows = def.rows;
  const h = rows.length, w = rows[0].length;
  const grid = [];
  let start = null, goal = null;
  const berries = [], beetles = [], movers = [];
  for (let y = 0; y < h; y++) {
    const r = rows[y].split("");
    for (let x = 0; x < w; x++) {
      const c = r[x];
      if (c === "P") { start = { x, y }; r[x] = "."; }
      else if (c === "F") { goal = { x, y }; r[x] = "."; }
      else if (c === "o") { berries.push({ x, y }); r[x] = "."; }
      else if (c === "b") { beetles.push({ x, y }); r[x] = "."; }
      else if (c === "M" || c === "V") { movers.push({ x, y, axis: c === "M" ? "h" : "v" }); r[x] = "."; }
    }
    grid.push(r);
  }
  const lv = { id: def.id || "custom", name: def.name || "Custom level", theme: def.theme || "meadow", w, h, grid, start, goal, berries, beetles, movers: [] };
  for (const m of movers) lv.movers.push(moverTrack(lv, m));
  return lv;
}
const blocksMover = (lv, x, y) => x < 0 || x >= lv.w || y < 0 || y >= lv.h || SOLID.has(lv.grid[y][x]) || lv.grid[y][x] === ":";
// A platform slides along its row/column through free cells until a solid tile, a ':' marker or the level edge.
function moverTrack(lv, m) {
  if (m.axis === "h") {
    let a = m.x, b = m.x + 1;
    while (!blocksMover(lv, a - 1, m.y)) a--;
    while (!blocksMover(lv, b + 1, m.y)) b++;
    if (b < m.x + 1) b = m.x + 1;
    return { axis: "h", cx: m.x, cy: m.y, min: a, max: Math.max(a, b - 1) };
  }
  let a = m.y, b = m.y;
  const free = (y) => !blocksMover(lv, m.x, y) && !blocksMover(lv, m.x + 1, y);
  while (free(a - 1)) a--;
  while (free(b + 1)) b++;
  return { axis: "v", cx: m.x, cy: m.y, min: a, max: b };
}

export function validateRows(rows) {
  const errs = [];
  if (!Array.isArray(rows) || !rows.length) return ["empty"];
  const w = rows[0].length;
  rows.forEach((r, i) => { if (r.length !== w) errs.push(`row ${i} has length ${r.length}, expected ${w}`); for (const c of r) if (!TILE_CHARS.includes(c)) errs.push(`bad tile '${c}' in row ${i}`); });
  const all = rows.join("");
  const count = (c) => all.split(c).length - 1;
  if (count("P") !== 1) errs.push("needs exactly one start (P)");
  if (count("F") !== 1) errs.push("needs exactly one flag (F)");
  return errs;
}

/* ------------------------------------------------------------- world sim */
export function tileAt(w, x, y) {
  const lv = w.lv;
  if (x < 0 || x >= lv.w) return "#";
  if (y < 0 || y >= lv.h) return ".";
  const c = lv.grid[y][x];
  if (c === "C" && w.broken.has(y * lv.w + x)) return ".";
  return c;
}
export const isSolid = (w, x, y) => SOLID.has(tileAt(w, x, y));

export function createWorld(lv) {
  const { PW, PH } = PHYS;
  const w = {
    lv, t: 0, done: false, dead: false, events: [], broken: new Set(), crumbles: new Map(), springT: new Map(),
    p: { x: lv.start.x * TS + (TS - PW) / 2, y: lv.start.y * TS + TS - PH, w: PW, h: PH, vx: 0, vy: 0, onGround: false, coyote: 0, buffer: 0, jumping: false, face: 1, ride: null, drop: 0, ground: "#", land: 0 },
    berries: lv.berries.map((b) => ({ x: b.x, y: b.y, got: false })),
    beetles: lv.beetles.map((b) => ({ x: b.x * TS + 4, y: b.y * TS + TS - 18, w: 24, h: 18, vx: -42, vy: 0, alive: true, squash: 0 })),
    movers: lv.movers.map((m) => ({ ...m, x: m.cx * TS, y: m.cy * TS, w: TS * 2, h: 14, dir: 1, dx: 0, dy: 0, px: m.cx * TS, py: m.cy * TS })),
    got: 0,
  };
  return w;
}

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// inp: { left, right, jump (held), jumpPressed (edge this frame), down }
export function stepWorld(w, inp, dt) {
  if (w.done || w.dead) return w.events;
  if (inp.jumpPressed) w.p.buffer = PHYS.BUFFER;
  if (inp.down && w.p.onGround && (w.p.ground === "=" || w.p.ride)) { w.p.drop = 0.22; w.p.ride = null; }
  let left = dt;
  while (left > 1e-9 && !w.done && !w.dead) {
    const s = Math.min(PHYS.SUB, left);
    left -= s;
    subStep(w, inp, s);
  }
  if (!w.done && !w.dead) w.t += dt;
  // crumble timers (per frame)
  for (const [k, c] of w.crumbles) {
    c.t -= dt;
    if (c.t > 0) continue;
    if (c.phase === "shake") { c.phase = "gone"; c.t = 3; w.broken.add(k); w.events.push("crumble"); }
    else {
      const x = k % w.lv.w, y = Math.floor(k / w.lv.w);
      if (!overlap(w.p, { x: x * TS, y: y * TS, w: TS, h: TS })) { w.broken.delete(k); w.crumbles.delete(k); }
    }
  }
  for (const [k, t] of w.springT) { if (t - dt <= 0) w.springT.delete(k); else w.springT.set(k, t - dt); }
  return w.events;
}

function subStep(w, inp, dt) {
  const P = PHYS, p = w.p, lv = w.lv;
  // platforms
  for (const m of w.movers) {
    m.px = m.x; m.py = m.y;
    const sp = m.axis === "h" ? 80 : 70;
    if (m.axis === "h") {
      m.x += m.dir * sp * dt;
      if (m.x > m.max * TS) { m.x = m.max * TS; m.dir = -1; } else if (m.x < m.min * TS) { m.x = m.min * TS; m.dir = 1; }
    } else {
      m.y += m.dir * sp * dt;
      if (m.y > m.max * TS) { m.y = m.max * TS; m.dir = -1; } else if (m.y < m.min * TS) { m.y = m.min * TS; m.dir = 1; }
    }
    m.dx = m.x - m.px; m.dy = m.y - m.py;
  }
  if (p.ride) {
    const m = p.ride;
    if (p.x + p.w > m.x && p.x < m.x + m.w) { p.y += m.dy; moveX(w, m.dx); } else p.ride = null;
  }
  // horizontal control
  const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  const ice = p.onGround && p.ground === "I";
  const acc = ice ? P.ICE_ACC : p.onGround ? P.ACC_G : P.ACC_A;
  const fric = ice ? P.ICE_FRIC : p.onGround ? P.FRIC_G : P.FRIC_A;
  if (dir) {
    p.face = dir;
    const turning = p.vx * dir < 0;
    if (p.vx * dir < P.RUN) { p.vx += dir * (acc + (turning ? fric : 0)) * dt; if (p.vx * dir > P.RUN) p.vx = dir * P.RUN; }
    else p.vx = dir * Math.max(P.RUN, Math.abs(p.vx) - fric * dt);
  } else {
    const d = fric * dt;
    p.vx = Math.abs(p.vx) <= d ? 0 : p.vx - Math.sign(p.vx) * d;
  }
  // jump
  p.coyote = p.onGround ? P.COYOTE : p.coyote - dt;
  p.buffer -= dt; p.drop -= dt; p.land -= dt;
  if (p.buffer > 0 && p.coyote > 0) {
    p.vy = -P.JUMP; p.buffer = 0; p.coyote = 0; p.jumping = true; p.onGround = false; p.ride = null;
    w.events.push("jump");
  }
  if (p.jumping && !inp.jump && p.vy < -P.CUT) { p.vy = -P.CUT; p.jumping = false; }
  if (p.vy >= 0) p.jumping = false;
  p.vy = Math.min(P.FALL, p.vy + P.GRAV * dt);
  // move
  moveX(w, p.vx * dt);
  const wasGround = p.onGround;
  p.onGround = false;
  moveY(w, p.vy * dt);
  if (p.onGround && !wasGround && p.land <= 0) { w.events.push("land"); p.land = 0.15; }
  // hazards
  const x0 = Math.floor(p.x / TS), x1 = Math.floor((p.x + p.w - 0.01) / TS), y0 = Math.floor(p.y / TS), y1 = Math.floor((p.y + p.h - 0.01) / TS);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (tileAt(w, x, y) === "^" && overlap(p, { x: x * TS + 5, y: y * TS + 15, w: TS - 10, h: TS - 15 })) return die(w);
  }
  if (p.y > lv.h * TS + 40) return die(w);
  // beetles
  for (const b of w.beetles) {
    if (!b.alive) { b.squash += dt; continue; }
    beetleStep(w, b, dt);
    const hb = { x: b.x + 2, y: b.y + 2, w: b.w - 4, h: b.h - 2 };
    if (overlap(p, hb)) {
      if (p.vy > 40 && p.y + p.h - p.vy * dt <= b.y + 10) {
        b.alive = false; b.squash = 0;
        p.vy = inp.jump ? -P.JUMP * 0.9 : -P.STOMP; p.jumping = !!inp.jump;
        w.events.push("stomp");
      } else return die(w);
    }
  }
  // berries
  for (const be of w.berries) {
    if (be.got) continue;
    const cx = be.x * TS + TS / 2, cy = be.y * TS + TS / 2;
    if (cx > p.x - 9 && cx < p.x + p.w + 9 && cy > p.y - 9 && cy < p.y + p.h + 9) { be.got = true; w.got++; w.events.push("berry"); }
  }
  // goal
  const g = lv.goal;
  if (overlap(p, { x: g.x * TS + 6, y: g.y * TS - TS, w: TS - 12, h: TS * 2 })) { w.done = true; w.events.push("win"); }
}

function die(w) { w.dead = true; w.events.push("die"); }

export function moveX(w, dx) {
  const p = w.p;
  p.x += dx;
  const y0 = Math.floor(p.y / TS), y1 = Math.floor((p.y + p.h - 0.01) / TS);
  if (dx > 0) {
    const cx = Math.floor((p.x + p.w - 0.01) / TS);
    for (let y = y0; y <= y1; y++) if (isSolid(w, cx, y)) { p.x = cx * TS - p.w; p.vx = 0; return true; }
  } else if (dx < 0) {
    const cx = Math.floor(p.x / TS);
    for (let y = y0; y <= y1; y++) if (isSolid(w, cx, y)) { p.x = (cx + 1) * TS; p.vx = 0; return true; }
  }
  return false;
}

export function moveY(w, dy) {
  const p = w.p;
  const prevBottom = p.y + p.h;
  p.y += dy;
  const x0 = Math.floor(p.x / TS), x1 = Math.floor((p.x + p.w - 0.01) / TS);
  if (dy > 0) {
    const cy = Math.floor((p.y + p.h - 0.01) / TS);
    let landed = null;
    for (let x = x0; x <= x1; x++) {
      const t = tileAt(w, x, cy);
      if (SOLID.has(t) || (t === "=" && p.drop <= 0 && prevBottom <= cy * TS + 0.5)) { if (!landed || t === "S") landed = { t, x }; }
    }
    if (landed) {
      p.y = cy * TS - p.h; p.vy = 0; p.onGround = true; p.ground = landed.t; p.ride = null;
      if (landed.t === "S") {
        p.vy = -PHYS.SPRING; p.onGround = false; p.jumping = false; p.coyote = 0;
        w.springT.set(cy * w.lv.w + landed.x, 0.25);
        w.events.push("spring");
      }
      for (let x = x0; x <= x1; x++) if (tileAt(w, x, cy) === "C") {
        const k = cy * w.lv.w + x;
        if (!w.crumbles.has(k)) { w.crumbles.set(k, { phase: "shake", t: 0.5 }); w.events.push("shake"); }
      }
      return true;
    }
    if (p.drop <= 0) for (const m of w.movers) {
      if (p.x + p.w > m.x + 1 && p.x < m.x + m.w - 1 && prevBottom <= Math.max(m.y, m.py) + 1 && p.y + p.h >= m.y) {
        p.y = m.y - p.h; p.vy = 0; p.onGround = true; p.ground = "="; p.ride = m;
        return true;
      }
    }
  } else if (dy < 0) {
    const cy = Math.floor(p.y / TS);
    for (let x = x0; x <= x1; x++) if (isSolid(w, x, cy)) { p.y = (cy + 1) * TS; p.vy = 0; p.jumping = false; return true; }
  }
  return false;
}

function beetleStep(w, b, dt) {
  b.vy = Math.min(PHYS.FALL, b.vy + PHYS.GRAV * dt);
  b.x += b.vx * dt;
  const ahead = b.vx > 0 ? Math.floor((b.x + b.w) / TS) : Math.floor(b.x / TS);
  const row = Math.floor((b.y + b.h / 2) / TS), below = Math.floor((b.y + b.h + 2) / TS);
  const groundAhead = isSolid(w, ahead, below) || tileAt(w, ahead, below) === "=";
  if (isSolid(w, ahead, row) || (b.vy === 0 && !groundAhead)) { b.vx = -b.vx; b.x += b.vx * dt * 2; }
  const prevBottom = b.y + b.h;
  b.y += b.vy * dt;
  const x0 = Math.floor(b.x / TS), x1 = Math.floor((b.x + b.w - 0.01) / TS), cy = Math.floor((b.y + b.h - 0.01) / TS);
  for (let x = x0; x <= x1; x++) {
    const t = tileAt(w, x, cy);
    if (SOLID.has(t) || (t === "=" && prevBottom <= cy * TS + 0.5)) { b.y = cy * TS - b.h; b.vy = 0; break; }
  }
  if (b.y > w.lv.h * TS + 64) b.alive = false;
}

/* ------------------------------------------------------- reachability */
// Approximate jump model on the tile grid: from a standing cell Pip can walk, or jump
// (rise up to 3 cells, then drift sideways 4/3/2 cells, then fall). Springs rise 7 cells
// with 3 cells of drift. Returns standing cells reached + every cell passed through.
export function reachable(lv) {
  const key = (x, y) => y * lv.w + x;
  const supportCells = new Set();
  for (const m of lv.movers) {
    if (m.axis === "h") for (let x = m.min; x <= m.max + 1; x++) supportCells.add(key(x, m.cy));
    else for (let y = m.min; y <= m.max; y++) { supportCells.add(key(m.cx, y)); supportCells.add(key(m.cx + 1, y)); }
  }
  const t = (x, y) => (x < 0 || x >= lv.w ? "#" : y < 0 ? "." : y >= lv.h ? "." : lv.grid[y][x]);
  const free = (x, y) => x >= 0 && x < lv.w && y < lv.h && !SOLID.has(t(x, y)) && t(x, y) !== "^";
  const support = (x, y) => y < lv.h && y >= 0 && (SOLID.has(t(x, y)) || t(x, y) === "=" || supportCells.has(key(x, y)));
  const stand = (x, y) => free(x, y) && support(x, y + 1);
  const stands = new Set(), touched = new Set(), queue = [];
  const add = (x, y) => { const k = key(x, y); if (y >= 0 && !stands.has(k)) { stands.add(k); queue.push([x, y]); } };
  const touch = (x, y) => { if (y >= 0) touched.add(key(x, y)); };
  const fall = (x, y) => { // from free cell (x, y) fall to a standing cell
    while (y < lv.h) { if (!free(x, y)) return; touch(x, y); if (stand(x, y)) { add(x, y); return; } y++; }
  };
  if (!lv.start) return { stands, touched };
  add(lv.start.x, lv.start.y);
  if (!stand(lv.start.x, lv.start.y)) fall(lv.start.x, lv.start.y);
  while (queue.length) {
    const [x, y] = queue.shift();
    touch(x, y);
    for (const s of [-1, 1]) if (free(x + s, y)) fall(x + s, y);
    const spring = t(x, y + 1) === "S";
    const maxUp = spring ? 7 : 3;
    for (let up = spring ? 1 : 0; up <= maxUp; up++) {
      let ok = true;
      for (let k = 1; k <= up; k++) if (!free(x, y - k)) { ok = false; break; }
      if (!ok) break;
      const T = y - up;
      touch(x, T);
      if (up > 0) fall(x, T);
      const maxDx = spring ? 3 : [4, 4, 3, 2][up];
      for (const s of [-1, 1]) for (let d = 1; d <= maxDx; d++) {
        const nx = x + s * d;
        if (!free(nx, T)) break;
        touch(nx, T); fall(nx, T);
      }
    }
  }
  return { stands, touched };
}
export function goalReachable(lv) {
  if (!lv.start || !lv.goal) return false;
  const { stands, touched } = reachable(lv);
  const k = lv.goal.y * lv.w + lv.goal.x;
  return stands.has(k) || touched.has(k);
}

/* ------------------------------------------------------------ level codes */
// "PIP1.<theme>.<w>.<h>.<rle><check>" — counts in decimal before a tile char.
export function encodeLevel({ rows, theme = "meadow" }) {
  const s = rows.join("");
  let out = "";
  for (let i = 0; i < s.length;) {
    let j = i;
    while (j < s.length && s[j] === s[i]) j++;
    const n = j - i;
    out += (n > 1 ? n : "") + s[i];
    i = j;
  }
  const head = `PIP1.${Math.max(0, THEMES.indexOf(theme))}.${rows[0].length}.${rows.length}.`;
  return head + out + checksum(head + out);
}
function checksum(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1679616; return h.toString(36).padStart(4, "0"); }
export function decodeLevel(code) {
  code = String(code || "").replace(/\s+/g, "");
  const m = /^PIP1\.(\d)\.(\d+)\.(\d+)\.(.+)$/.exec(code);
  if (!m) throw new Error("Not a level code");
  const body = m[4].slice(0, -4), sum = m[4].slice(-4);
  const head = `PIP1.${m[1]}.${m[2]}.${m[3]}.`;
  if (checksum(head + body) !== sum) throw new Error("Code is damaged (checksum)");
  const w = +m[2], h = +m[3];
  if (w < 8 || w > 200 || h < 8 || h > 60) throw new Error("Bad size");
  let s = "";
  for (let i = 0; i < body.length;) {
    let n = "";
    while (/\d/.test(body[i])) n += body[i++];
    const c = body[i++];
    if (!c || !TILE_CHARS.includes(c)) throw new Error("Bad tile");
    // a pasted code can say "999999999#": check the run length before building the string
    if (n.length > 6 || s.length + (n ? +n : 1) > w * h) throw new Error("Too long");
    s += c.repeat(n ? +n : 1);
    if (s.length > w * h) throw new Error("Too long");
  }
  if (s.length !== w * h) throw new Error("Wrong length");
  const rows = [];
  for (let y = 0; y < h; y++) rows.push(s.slice(y * w, y * w + w));
  return { rows, theme: THEMES[+m[1]] || "meadow" };
}

export function blankRows(w = 48, h = 15) {
  const rows = [];
  for (let y = 0; y < h; y++) rows.push((y >= h - 2 ? "#" : ".").repeat(w));
  const set = (x, y, c) => { rows[y] = rows[y].slice(0, x) + c + rows[y].slice(x + 1); };
  set(2, h - 3, "P"); set(w - 3, h - 3, "F");
  return rows;
}
// Resize keeping the bottom-left anchored (ground stays at the bottom; ground rows extend right).
export function resizeRows(rows, w, h) {
  const oh = rows.length, ow = rows[0].length, out = [];
  for (let y = 0; y < h; y++) {
    const sy = y - (h - oh);
    let r = "";
    for (let x = 0; x < w; x++) {
      if (sy < 0) r += ".";
      else if (x < ow) r += rows[sy][x];
      else { const c = rows[sy][ow - 1]; r += c === "#" || c === "I" ? c : "."; }
    }
    out.push(r);
  }
  return out;
}

export function fmtTime(t) {
  if (t == null) return "--";
  const m = Math.floor(t / 60), s = t - m * 60;
  return (m ? m + ":" + (s < 10 ? "0" : "") : "") + s.toFixed(m ? 1 : 2);
}
