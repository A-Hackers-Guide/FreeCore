// Sprout Acres — pure farm rules: crops, seasons, growth ticks, market, upgrades,
// events and the capped "while you were away" catch-up. No DOM; node-testable.
import { mulberry32 } from "../lib/rng.js";

export const GOAL = 10000;
export const DAY_TICKS = 96;          // 06:00 → 22:00 in 10-minute ticks
export const TICK_SEC = 0.5;          // real seconds per tick while playing
export const AWAY_TICK_MS = 60000;    // while away the farm runs slowly: one tick per real minute
export const AWAY_CAP_MS = 8 * 3600 * 1000;
export const SEASON_DAYS = 6;
export const SEASONS = ["Spring", "Summer", "Autumn", "Winter"];
export const START_COINS = 60;
export const DUSK_RATE = 0.9;         // the evening cart buys leftovers at 90%

// s: seasons where the crop grows at full speed. regrow: progress left after a harvest.
export const CROPS = [
  { id: "sunroot", name: "Sunroot", short: "Sunroot", cost: 8, price: 20, days: 1, s: [0, 2], color: "#f2b705", leaf: "#6cbf3a" },
  { id: "bluepea", name: "Bluepea", short: "Bluepea", cost: 15, price: 46, days: 2, s: [0, 1], color: "#4d8df7", leaf: "#58b04a" },
  { id: "starberry", name: "Starberry", short: "Starberry", cost: 45, price: 80, days: 3, s: [0], color: "#ff4f7a", leaf: "#3f9e43", regrow: 0.6 },
  { id: "ember", name: "Ember Pepper", short: "Pepper", cost: 25, price: 68, days: 2, s: [1], color: "#ff5a1f", leaf: "#4caa3c", regrow: 0.5 },
  { id: "honeycorn", name: "Honeycorn", short: "Corn", cost: 30, price: 110, days: 3, s: [1, 2], color: "#ffd84a", leaf: "#7ab83a", regrow: 0.4 },
  { id: "moonmelon", name: "Moonmelon", short: "Melon", cost: 60, price: 240, days: 4, s: [1, 2], color: "#b9e4ff", leaf: "#3d9b5a" },
  { id: "squash", name: "Copper Squash", short: "Squash", cost: 40, price: 150, days: 3, s: [2], color: "#d9772b", leaf: "#6a9c33" },
  { id: "frostkale", name: "Frostkale", short: "Kale", cost: 20, price: 70, days: 2, s: [3], color: "#9fd8e8", leaf: "#5aa7a0" },
];

export const UPGRADES = [
  { id: "field", name: "Bigger field", desc: ["5 × 4 plots", "6 × 5 plots"], costs: [400, 1500] },
  { id: "sprk", name: "Sprinklers", desc: ["Water rows 1–2 each dawn", "Water rows 1–4 each dawn", "Water every row each dawn"], costs: [300, 900, 2000] },
  { id: "fert", name: "Rich compost", desc: ["Crops grow 25% faster", "Crops grow 50% faster", "Crops grow 75% faster"], costs: [250, 800, 2000] },
  { id: "help", name: "Farmhands", desc: ["A helper harvests, replants & waters", "Helpers work twice as fast", "Helpers work every moment"], costs: [600, 1800, 4000] },
  { id: "crow", name: "Scarecrow", desc: ["Crows stay away"], costs: [200] },
  { id: "stand", name: "Fancy stand", desc: ["Sell for 15% more", "Sell for 30% more"], costs: [500, 2500] },
];
const FIELDS = [[4, 3], [5, 4], [6, 5]];
export const fieldSize = (lvl) => FIELDS[Math.max(0, Math.min(2, lvl))];
export const seasonOf = (day) => Math.floor((day - 1) / SEASON_DAYS) % 4;
export const inSeason = (c, season) => CROPS[c].s.includes(season);

const emptyTile = () => ({ t: 0, c: 0, g: 0, w: false });

function roll(st) { const r = mulberry32(st.rs); const v = r(); st.rs = r.state(); return v; }

export function newGame(seed = 1) {
  const [cols, rows] = fieldSize(0);
  const st = {
    v: 1, day: 1, tick: 0, coins: START_COINS, basket: {}, sel: 0,
    up: { field: 0, sprk: 0, fert: 0, help: 0, crow: 0, stand: 0 },
    cols, rows, tiles: Array.from({ length: cols * rows }, emptyTile),
    event: null, hot: 0, rs: (seed >>> 0) || 1, helpT: 0, won: false, wonDay: 0,
    stats: { harvested: 0, earned: 0, kinds: {} }, last: 0,
  };
  st.hot = Math.floor(roll(st) * CROPS.length);
  return st;
}

// Growth per tick (fraction of the full crop) for crop c this season.
export function growRate(st, c) {
  const season = seasonOf(st.day);
  const mult = inSeason(c, season) ? 1 : season === 3 ? 0.2 : 0.35;
  const fert = 1 + 0.25 * st.up.fert;
  return (mult * fert) / (CROPS[c].days * DAY_TICKS);
}

export function price(st, c, dusk = false) {
  let p = CROPS[c].price * (1 + 0.15 * st.up.stand);
  if (!dusk && c === st.hot) p *= 1.5;
  if (st.event === "boom") p *= 1.5;
  if (dusk) p *= DUSK_RATE;
  return Math.round(p);
}
export const basketCount = (st) => Object.values(st.basket).reduce((a, b) => a + b, 0);
export const basketValue = (st, dusk = false) => Object.entries(st.basket).reduce((a, [c, n]) => a + price(st, +c, dusk) * n, 0);
export const ripe = (tile) => tile.t === 2 && tile.g >= 1;
export const upCost = (st, id) => { const u = UPGRADES.find((x) => x.id === id); return u && st.up[id] < u.costs.length ? u.costs[st.up[id]] : null; };

function gain(st, n) { st.coins += n; st.stats.earned += n; if (!st.won && st.coins >= GOAL) { st.won = true; st.wonDay = st.day; } }

function harvestTile(st, i) {
  const tile = st.tiles[i], c = tile.c, cr = CROPS[c];
  st.basket[c] = (st.basket[c] || 0) + 1;
  st.stats.harvested++; st.stats.kinds[c] = (st.stats.kinds[c] || 0) + 1;
  if (cr.regrow) { tile.g = cr.regrow; }
  else { tile.t = 1; tile.g = 0; }
  return c;
}

// The one-button farm action on plot i: till grass, plant the selected seed, water, or harvest.
export function act(st, i, seed = st.sel) {
  const tile = st.tiles[i];
  if (!tile) return { k: "none" };
  if (tile.t === 0) { tile.t = 1; return { k: "till" }; }
  if (tile.t === 1) {
    const cost = CROPS[seed].cost;
    if (st.coins < cost) return { k: "poor", cost };
    st.coins -= cost; tile.t = 2; tile.c = seed; tile.g = 0;
    tile.w = tile.w || st.event === "rain";
    return { k: "plant", c: seed, cost };
  }
  if (ripe(tile)) return { k: "harvest", c: harvestTile(st, i) };
  if (!tile.w) { tile.w = true; return { k: "water" }; }
  return { k: "growing", left: 1 - tile.g };
}

export function sell(st) {
  const v = basketValue(st, false);
  st.basket = {};
  if (v > 0) gain(st, v);
  return v;
}

export function buy(st, id) {
  const cost = upCost(st, id);
  if (cost == null || st.coins < cost) return false;
  st.coins -= cost;
  st.up[id]++;
  if (id === "field") resizeField(st);
  return true;
}

export function resizeField(st) {
  const [cols, rows] = fieldSize(st.up.field);
  const tiles = Array.from({ length: cols * rows }, emptyTile);
  for (let y = 0; y < st.rows; y++) for (let x = 0; x < st.cols; x++) if (x < cols && y < rows) tiles[y * cols + x] = st.tiles[y * st.cols + x];
  st.cols = cols; st.rows = rows; st.tiles = tiles;
}

const sprinkRows = (st) => [0, 2, 4, 99][st.up.sprk];

// Start of a new morning: events, sprinklers, crows, hot crop.
function dawn(st, out) {
  st.day++; st.tick = 0;
  for (const t of st.tiles) t.w = false;
  const season = seasonOf(st.day), r = roll(st);
  st.event = r < (season === 3 ? 0.18 : 0.2) ? (season === 3 ? "snow" : "rain") : r < 0.32 ? "crows" : r < 0.4 ? "boom" : null;
  st.hot = Math.floor(roll(st) * CROPS.length);
  const sr = sprinkRows(st);
  st.tiles.forEach((t, i) => { if (st.event === "rain" || Math.floor(i / st.cols) < sr) t.w = true; });
  const eaten = [];
  if (st.event === "crows") {
    if (st.up.crow) st.event = "crowsaway";
    else {
      const growing = st.tiles.map((t, i) => (t.t === 2 && t.g < 1 ? i : -1)).filter((i) => i >= 0);
      for (let k = 0; k < 2 && growing.length; k++) { const j = growing.splice(Math.floor(roll(st) * growing.length), 1)[0]; st.tiles[j].t = 1; st.tiles[j].g = 0; eaten.push(j); }
    }
  }
  // Never get stuck: a neighbour helps out a broke farmer with nothing growing.
  let gift = 0;
  if (st.coins < CROPS[0].cost && !basketCount(st) && !st.tiles.some((t) => t.t === 2)) { gift = 3 * CROPS[0].cost; st.coins += gift; }
  out.push({ k: "dawn", day: st.day, event: st.event, eaten, gift, season, newSeason: (st.day - 1) % SEASON_DAYS === 0 });
}

// Advance one tick. Returns a list of things that happened (for animation / sound).
export function tick(st) {
  const out = [];
  for (let i = 0; i < st.tiles.length; i++) {
    const t = st.tiles[i];
    if (t.t !== 2 || t.g >= 1) continue;
    const rate = growRate(st, t.c) * (st.event === "snow" ? 0.5 : 1);
    if (t.w) { t.g = Math.min(1, t.g + rate); if (t.g >= 1) out.push({ k: "ripe", i }); }
  }
  if (st.up.help) {
    st.helpT++;
    const every = [0, 3, 2, 1][st.up.help];
    if (st.helpT >= every) { st.helpT = 0; const h = helperStep(st); if (h) out.push(h); }
  }
  st.tick++;
  if (st.tick >= DAY_TICKS) {
    const v = basketValue(st, true);
    st.basket = {};
    if (v > 0) gain(st, v);
    out.push({ k: "dusk", sold: v, day: st.day });
    if (!st.won) dawn(st, out);
  }
  return out;
}

// One helper action: harvest (and replant) a ripe plot, else water a dry crop.
export function helperStep(st) {
  let i = st.tiles.findIndex(ripe);
  if (i >= 0) {
    const c = harvestTile(st, i), t = st.tiles[i];
    if (t.t === 1 && st.coins >= CROPS[c].cost) { st.coins -= CROPS[c].cost; t.t = 2; t.c = c; t.g = 0; t.w = t.w || st.event === "rain"; }
    return { k: "help", i, c, what: "harvest" };
  }
  i = st.tiles.findIndex((t) => t.t === 2 && !t.w && t.g < 1);
  if (i >= 0) { st.tiles[i].w = true; return { k: "help", i, what: "water" }; }
  return null;
}

// Catch up after `ms` real milliseconds away (capped at 8 h, slow idle pace).
export function catchUp(st, ms) {
  const capped = ms > AWAY_CAP_MS;
  const use = Math.max(0, Math.min(ms, AWAY_CAP_MS));
  const ticks = Math.floor(use / AWAY_TICK_MS);
  const before = { day: st.day, coins: st.coins, harvested: st.stats.harvested };
  let ripened = 0;
  for (let k = 0; k < ticks && !st.won; k++) for (const e of tick(st)) if (e.k === "ripe") ripened++;
  // Days that pass while you're away don't count against your score (see playDays).
  st.awayDays = (st.awayDays || 0) + (st.day - before.day);
  return { ms: use, capped, ticks, days: st.day - before.day, coins: st.coins - before.coins, harvested: st.stats.harvested - before.harvested, ripened };
}

// The score: days you actually farmed to reach the goal (calendar day minus days spent away).
export const playDays = (st) => Math.max(1, (st.wonDay || st.day) - (st.awayDays || 0));

export function clock(tickN) {
  const mins = 6 * 60 + tickN * 10;
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}
