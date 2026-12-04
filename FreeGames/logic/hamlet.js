// Hamlet — city-builder lite. Pure rules: map generation, building rules, yields with
// adjacency, year resolution, events and scoring. No DOM (node-testable).
import { mulberry32 } from "../lib/rng.js";

export const N = 9;
export const YEARS = 30;
export const RES = ["food", "wood", "stone", "coins"];
export const TERRAIN = {
  grass: { name: "Meadow" },
  forest: { name: "Forest" },
  water: { name: "Lake" },
  hill: { name: "Hills" },
};

// cost: resources spent; on: terrains allowed; jobs: workers needed for full output.
export const BUILD = {
  hall: { name: "Town hall", cost: {}, on: ["grass"], jobs: 0, desc: "The heart of the hamlet: +3 food, +2 wood, +1 stone, +2 coins, homes 4." },
  house: { name: "House", cost: { wood: 8 }, on: ["grass"], jobs: 0, desc: "Homes 5 people. +2 room beside a well; +1 happiness beside each park or chapel; -1 beside a quarry or workshop." },
  farm: { name: "Farm", cost: { wood: 5 }, on: ["grass"], jobs: 2, desc: "+3 food. +1 per lake around it (max 2), +1 beside a well, +1 per neighbouring farm (max 2)." },
  fishery: { name: "Fishery", cost: { wood: 6 }, on: ["grass"], needsWater: true, jobs: 2, desc: "Must touch a lake. +2 food per lake tile around it (max 6)." },
  lumber: { name: "Lumber camp", cost: { coins: 4 }, on: ["forest"], jobs: 2, desc: "Built in a forest. +2 wood, +1 per forest around it (max 3)." },
  quarry: { name: "Quarry", cost: { wood: 6 }, on: ["hill"], jobs: 2, desc: "Built on hills. +2 stone, +1 per hill around it (max 2)." },
  well: { name: "Well", cost: { stone: 4 }, on: ["grass"], jobs: 0, desc: "+1 happiness. Houses and farms around it do better, and it guards against sickness." },
  market: { name: "Market", cost: { wood: 8, stone: 4 }, on: ["grass"], jobs: 2, desc: "+2 coins, +2 per house around it (max 8), +1 happiness." },
  workshop: { name: "Workshop", cost: { wood: 10, stone: 6 }, on: ["grass"], jobs: 3, desc: "+3 coins, +2 per lumber camp or quarry around it (max 6). -1 happiness." },
  park: { name: "Park", cost: { coins: 8 }, on: ["grass", "forest"], jobs: 0, desc: "+2 happiness, +1 per house around it (max 2). Upkeep 1 coin a year." },
  chapel: { name: "Chapel", cost: { stone: 12, coins: 10 }, on: ["grass", "hill"], jobs: 1, desc: "+3 happiness, +1 per house around it (max 3). Upkeep 2 coins a year." },
};
export const TOOLS = ["house", "farm", "fishery", "lumber", "quarry", "well", "market", "workshop", "park", "chapel", "clear"];

export const idx = (x, y) => y * N + x;
export function neighbours(i) {
  const x = i % N, y = (i / N) | 0, out = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < N && ny < N) out.push(idx(nx, ny));
  }
  return out;
}

/* ------------------------------------------------------------- map */
function noiseGrid(rng, k) {
  const g = Array.from({ length: (k + 1) * (k + 1) }, () => rng());
  return (x, y) => { // x,y in [0,k]
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const v = (a, b) => g[Math.min(k, b) * (k + 1) + Math.min(k, a)];
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const top = v(x0, y0) * (1 - sx) + v(x0 + 1, y0) * sx, bot = v(x0, y0 + 1) * (1 - sx) + v(x0 + 1, y0 + 1) * sx;
    return top * (1 - sy) + bot * sy;
  };
}
const MIN = { water: 5, forest: 8, hill: 5 };
export function genMap(seed) {
  const rng = mulberry32(seed >>> 0);
  const elev = noiseGrid(rng, 3), moist = noiseGrid(rng, 3);
  const t = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const e = elev(x / (N - 1) * 3, y / (N - 1) * 3) * 0.8 + rng() * 0.2, m = moist(x / (N - 1) * 3, y / (N - 1) * 3) * 0.85 + rng() * 0.15;
    t.push(e < 0.3 ? "water" : e > 0.7 ? "hill" : m > 0.58 ? "forest" : "grass");
  }
  const c = idx(N >> 1, N >> 1);
  const nearC = new Set([c, ...neighbours(c)]);
  for (const i of nearC) if (t[i] !== "grass" && (i === c || t[i] === "water")) t[i] = "grass";
  // Guarantee enough of each terrain: grow clusters from existing tiles (or seed a new one).
  for (const kind of ["water", "forest", "hill"]) {
    let guard = 0;
    while (t.filter((v) => v === kind).length < MIN[kind] && guard++ < 500) {
      const have = t.map((v, i) => (v === kind ? i : -1)).filter((i) => i >= 0);
      let cand;
      if (have.length) cand = neighbours(rng.pick(have)).filter((i) => t[i] === "grass" && !nearC.has(i));
      const spare = (i) => !nearC.has(i) && t[i] !== kind && (t[i] === "grass" || t.filter((v) => v === t[i]).length > MIN[t[i]]);
      if (!cand || !cand.length) cand = t.map((v, i) => i).filter((i) => t[i] === "grass" && !nearC.has(i));
      if (!cand.length) cand = t.map((v, i) => i).filter(spare);
      if (!cand.length) break;
      t[rng.pick(cand)] = kind;
    }
  }
  // Never too little meadow to build on.
  let guard = 0;
  while (t.filter((v) => v === "grass").length < 34 && guard++ < 500) {
    const cand = t.map((v, i) => i).filter((i) => t[i] !== "grass" && t.filter((v) => v === t[i]).length > MIN[t[i]]);
    if (!cand.length) break;
    t[rng.pick(cand)] = "grass";
  }
  return t;
}

/* ----------------------------------------------------------- state */
export function newGame(seed) {
  seed = seed >>> 0;
  const terrain = genMap(seed);
  const b = new Array(N * N).fill(null);
  b[idx(N >> 1, N >> 1)] = "hall";
  return { seed, t: terrain, b, year: 1, res: { food: 15, wood: 30, stone: 6, coins: 10 }, pop: 4, joy: 1, famines: 0, peakPop: 4, peakJoy: 1, built: 0 };
}
export const clone = (s) => JSON.parse(JSON.stringify(s));

export function affordable(s, type) {
  const c = BUILD[type].cost;
  return Object.keys(c).every((r) => s.res[r] >= c[r]);
}
// Returns null if legal, else a short reason.
export function whyNot(s, i, type) {
  if (type === "clear") {
    if (!s.b[i]) return "Nothing to clear";
    if (s.b[i] === "hall") return "The town hall stays";
    return null;
  }
  const d = BUILD[type];
  if (!d || type === "hall") return "Unknown building";
  if (s.b[i]) return "Already built here";
  if (!d.on.includes(s.t[i])) return "Needs " + d.on.map((k) => TERRAIN[k].name.toLowerCase()).join(" or ");
  if (d.needsWater && !neighbours(i).some((j) => s.t[j] === "water")) return "Must touch a lake";
  const c = d.cost;
  for (const r of Object.keys(c)) if (s.res[r] < c[r]) return "Not enough " + r;
  return null;
}
export const canBuild = (s, i, type) => whyNot(s, i, type) === null;
export function build(s, i, type) {
  if (!canBuild(s, i, type)) return false;
  if (type === "clear") {
    const c = BUILD[s.b[i]].cost;
    for (const r of Object.keys(c)) s.res[r] += Math.floor(c[r] / 2);
    s.b[i] = null;
    return true;
  }
  const c = BUILD[type].cost;
  for (const r of Object.keys(c)) s.res[r] -= c[r];
  s.b[i] = type;
  s.built = (s.built || 0) + 1;
  return true;
}
export const refundOf = (s, i) => { const c = s.b[i] ? BUILD[s.b[i]].cost : {}; const o = {}; for (const r of Object.keys(c)) o[r] = Math.floor(c[r] / 2); return o; };

/* ---------------------------------------------------------- yields */
// Raw (full-staffed) output of one tile, with readable notes.
export function tileYield(s, i) {
  const y = { food: 0, wood: 0, stone: 0, coins: 0, joy: 0, cap: 0, notes: [] };
  const type = s.b[i];
  if (!type) return y;
  const nb = neighbours(i);
  const cnt = (f) => nb.filter(f).length;
  const nT = (k) => cnt((j) => s.t[j] === k), nB = (...k) => cnt((j) => k.includes(s.b[j]));
  const add = (r, v, note) => { if (v) { y[r] += v; if (note) y.notes.push((v > 0 ? "+" : "") + v + " " + note); } };
  switch (type) {
    case "hall": y.food = 3; y.wood = 2; y.stone = 1; y.coins = 2; y.cap = 4; y.joy = 1; break;
    case "house":
      y.cap = 5;
      add("cap", nB("well") ? 2 : 0, "room (well)");
      add("joy", nB("park", "chapel"), "happiness (park/chapel)");
      add("joy", -nB("quarry", "workshop"), "happiness (noise)");
      break;
    case "farm":
      y.food = 3;
      add("food", Math.min(2, nT("water")), "lake");
      add("food", nB("well") ? 1 : 0, "well");
      add("food", Math.min(2, nB("farm")), "fields");
      break;
    case "fishery": y.food = Math.min(6, 2 * nT("water")); break;
    case "lumber": y.wood = 2; add("wood", Math.min(3, nT("forest")), "forest"); break;
    case "quarry": y.stone = 2; add("stone", Math.min(2, nT("hill")), "hills"); break;
    case "well": y.joy = 1; break;
    case "market": y.coins = 2; y.joy = 1; add("coins", Math.min(8, 2 * nB("house")), "houses"); break;
    case "workshop": y.coins = 3; y.joy = -1; add("coins", Math.min(6, 2 * nB("lumber", "quarry")), "suppliers"); break;
    case "park": y.joy = 2; y.coins = -1; add("joy", Math.min(2, nB("house")), "houses"); break;
    case "chapel": y.joy = 3; y.coins = -2; add("joy", Math.min(3, nB("house")), "houses"); break;
  }
  return y;
}

// Whole-hamlet yields for the coming year. Production buildings share the workforce:
// output is scaled by min(1, population / jobs).
export function computeYields(s) {
  const tiles = new Array(N * N).fill(null);
  let jobs = 0;
  for (let i = 0; i < N * N; i++) if (s.b[i]) jobs += BUILD[s.b[i]].jobs;
  const eff = jobs ? Math.min(1, s.pop / jobs) : 1;
  const prod = { food: 0, wood: 0, stone: 0, coins: 0 };
  let joy = 0, cap = 0;
  for (let i = 0; i < N * N; i++) {
    if (!s.b[i]) continue;
    const raw = tileYield(s, i), scaled = BUILD[s.b[i]].jobs ? eff : 1;
    const ty = { food: 0, wood: 0, stone: 0, coins: 0, joy: raw.joy, cap: raw.cap, notes: raw.notes };
    for (const r of RES) { ty[r] = raw[r] < 0 ? raw[r] : Math.floor(raw[r] * scaled); prod[r] += ty[r]; }
    joy += raw.joy; cap += raw.cap;
    tiles[i] = ty;
  }
  const tax = Math.floor(s.pop / 4), eat = Math.ceil(s.pop / 2), crowd = Math.floor(s.pop / 6);
  const net = { food: prod.food - eat, wood: prod.wood, stone: prod.stone, coins: prod.coins + tax };
  return { tiles, prod, net, tax, eat, crowd, joy: joy - crowd, cap, jobs, eff };
}

// Effect of placing `type` at i (or clearing it) on the year's totals.
export function previewDelta(s, i, type) {
  const before = computeYields(s);
  const t = clone(s);
  if (type === "clear") t.b[i] = null; else t.b[i] = type;
  const after = computeYields(t);
  const d = { joy: after.joy - before.joy, cap: after.cap - before.cap, jobs: after.jobs - before.jobs, effAfter: after.eff };
  for (const r of RES) d[r] = after.net[r] - before.net[r];
  return d;
}

/* ---------------------------------------------------------- events */
export const EVENTS = [
  { id: "harvest", text: "Bumper harvest! +10 food", good: true, apply: (s) => { s.res.food += 10; } },
  { id: "storm", text: "A storm scatters the woodpiles: -6 wood", apply: (s) => { s.res.wood -= Math.min(s.res.wood, 6); } },
  { id: "caravan", text: "A merchant caravan pays well: +12 coins", good: true, apply: (s) => { s.res.coins += 12; } },
  { id: "settlers", text: "Settlers arrive looking for homes", good: true, apply: (s, y) => { const n = Math.max(0, Math.min(3, y.cap - s.pop)); s.pop += n; return n ? `${n} settler${n > 1 ? "s" : ""} move in` : "Settlers pass by: no free homes"; } },
  { id: "drought", text: "Drought dries the fields", apply: (s) => { const f = s.b.filter((b) => b === "farm").length; const lost = Math.min(s.res.food, f * 2); s.res.food -= lost; return lost ? `Drought: -${lost} food` : "A dry spell, but no fields to lose"; } },
  { id: "rockfall", text: "A rockfall leaves good stone: +8 stone", good: true, apply: (s) => { s.res.stone += 8; } },
  { id: "sickness", text: "Sickness", apply: (s) => { if (s.b.includes("well")) return "A fever passes; clean wells keep everyone safe"; const n = Math.min(2, Math.max(0, s.pop - 1)); s.pop -= n; return `Sickness: ${n} villager${n === 1 ? "" : "s"} lost (wells prevent this)`; } },
  { id: "fair", text: "A spring fair lifts spirits", good: true, apply: (s) => { s.res.coins += 5; s.joy += 2; return "Spring fair: +5 coins, +2 happiness this year"; } },
  { id: "wolves", text: "Wolves raid the stores", apply: (s) => { const lost = Math.min(s.res.food, s.b.includes("lumber") ? 2 : 6); s.res.food -= lost; return `Wolves raid the stores: -${lost} food` + (s.b.includes("lumber") ? " (woodcutters chased them off early)" : ""); } },
];

// Resolve the year: produce, eat, grow or shrink, maybe an event, advance the calendar.
export function endYear(s) {
  const y = computeYields(s);
  for (const r of RES) s.res[r] += y.net[r];
  s.joy = y.joy;
  const msgs = [];
  let growth = 0;
  if (s.pop > y.cap) { growth = y.cap - s.pop; msgs.push(`${-growth} people leave: not enough homes`); }
  else if (s.res.food < 0) {
    growth = -Math.min(s.pop, Math.ceil(-s.res.food / 3) + 1);
    s.res.food = 0; s.famines++;
    msgs.push(`Famine! ${-growth} villagers leave`);
  } else if (s.joy <= -3) { growth = -1; msgs.push("Unhappy villagers move away"); }
  else if (s.joy >= 0 && s.res.food > 0 && y.cap > s.pop) {
    const free = y.cap - s.pop;
    growth = Math.min(free, Math.max(1, Math.ceil(free * 0.3)) + (s.joy >= 6 ? 1 : 0));
  } else if (s.joy < 0 && y.cap > s.pop) msgs.push("Nobody wants to move to an unhappy hamlet");
  s.pop = Math.max(0, s.pop + growth);
  let event = null;
  const rng = mulberry32((s.seed ^ Math.imul(s.year + 1, 2654435761)) >>> 0);
  if (s.year > 1 && rng() < 0.4) {
    const e = EVENTS[rng.int(EVENTS.length)];
    const txt = e.apply(s, y);
    event = { id: e.id, text: txt || e.text, good: !!e.good };
  }
  for (const r of RES) s.res[r] = Math.max(0, s.res[r]);
  s.peakPop = Math.max(s.peakPop || 0, s.pop);
  s.peakJoy = Math.max(s.peakJoy ?? s.joy, s.joy);
  s.year++;
  return { yields: y, growth, msgs, event, over: isOver(s) };
}
export const isOver = (s) => s.year > YEARS || s.pop <= 0;

/* ---------------------------------------------------------- scoring */
export function scoreParts(s) {
  const buildings = s.b.filter((b) => b && b !== "hall").length;
  const people = s.pop * 10;
  const wealth = s.res.coins + Math.floor((s.res.food + s.res.wood + s.res.stone) / 3);
  const town = buildings * 5;
  const cheer = Math.min(20, Math.max(0, s.joy)) * 15;
  return { people, wealth, town, cheer, prosperity: wealth + town + cheer, total: people + wealth + town + cheer };
}
export const score = (s) => scoreParts(s).total;

/* --------------------------------------------- simple planner (tests/demo) */
// Greedy: try every legal build, keep the one that improves a heuristic most. Used by tests.
export function greedyTurn(s) {
  for (let guard = 0; guard < 12; guard++) {
    const base = computeYields(s);
    let best = null, bestV = 0.5;
    for (let i = 0; i < N * N; i++) for (const type of TOOLS) {
      if (type === "clear" || !canBuild(s, i, type)) continue;
      const d = previewDelta(s, i, type);
      const foodNeed = base.net.food < 2 ? 3 : 1;
      const homeNeed = base.cap - s.pop < 3 ? 3 : 0.6;
      const v = d.food * foodNeed + d.wood * 0.8 + d.stone * 0.8 + d.coins * 0.7 + d.joy * (s.joy < 2 ? 3 : 1.2) + d.cap * homeNeed - (d.effAfter < 1 ? 4 : 0);
      if (v > bestV) { bestV = v; best = [i, type]; }
    }
    if (!best) break;
    build(s, best[0], best[1]);
  }
}
