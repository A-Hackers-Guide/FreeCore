// FreeGames progress helpers: the daily challenge pick, personal-best history and the
// cross-game achievements. Pure (no DOM, no storage) so node tests can import it; data.js
// feeds it the saved stats and keeps the unlock dates on this device only.
import { hashStr, dailySeed, todayKey, addDays } from "./rng.js";

/* ------------------------------------------------------------ daily challenge */
// One seeded puzzle per day, the same for everyone: the game is picked from the date alone and
// its level comes from dailySeed(game, day). Nothing is fetched; every device works it out locally.
export const dailyPool = (games) => games.filter((g) => g.daily && g.cat === "puzzle").map((g) => g.id).sort();
// Days run in cycles as long as the pool: each cycle is a seeded shuffle of every puzzle, so each
// one comes up once per cycle and the same game never comes up two days running.
function cycleOrder(pool, cycle) {
  const order = pool.slice();
  let a = hashStr("featured-cycle:" + cycle);
  for (let i = order.length - 1; i > 0; i--) {
    a = (Math.imul(a ^ (a >>> 15), 2246822507) + 0x9e3779b9) >>> 0;
    const j = a % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
const dayIndex = (day) => { const [y, m, d] = day.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
export function featuredDaily(day, games) {
  const pool = dailyPool(games);
  if (!pool.length) return null;
  const n = pool.length, k = dayIndex(day);
  if (n <= 2) return pool[k % n];
  const cycle = Math.floor(k / n), pos = k - cycle * n;
  const order = cycleOrder(pool, cycle);
  // the seam between two cycles: if this cycle would start with yesterday's game, swap its first two
  if (order[0] === cycleOrder(pool, cycle - 1)[n - 1]) [order[0], order[1]] = [order[1], order[0]];
  return order[pos];
}
export const featuredSeed = (day, games) => { const id = featuredDaily(day, games); return id ? dailySeed(id, day) : null; };
// Milliseconds until the next local midnight (when tomorrow's puzzle appears).
export function msToNextDay(now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(0, next - now);
}
// The last `n` days (oldest first) with the featured game and this device's result for it.
export function dailyHistory(log, games, n = 7, today = todayKey()) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const day = addDays(today, -i), id = featuredDaily(day, games);
    out.push({ day, id, result: (log && log[day] && id && log[day][id]) || null });
  }
  return out;
}

/* ---------------------------------------------------------- personal bests */
// Every time a game's best result improved, oldest first: [{ v, t, d, prev }].
// kind: "high" (bigger is better) | "low" / "time" (smaller is better). Lost games never count
// for low/time scores (a quick loss isn't a record). With `diff`, only that difficulty counts.
export function bestHistory(hist, kind, { diff } = {}) {
  if (!Array.isArray(hist) || !kind || kind === "none") return [];
  const out = [];
  let best = null;
  for (const e of hist) {
    if (!e || typeof e.v !== "number" || !isFinite(e.v)) continue;
    if (diff != null && e.d != null && e.d !== diff) continue;
    if (kind !== "high" && e.w === false) continue;
    if (best == null || (kind === "high" ? e.v > best : e.v < best)) { out.push({ v: e.v, t: e.t, d: e.d ?? null, prev: best }); best = e.v; }
  }
  return out;
}
// Records that beat an earlier one (the very first result isn't counted as "breaking" anything).
export const recordsBroken = (hist, kind) => bestHistory(hist, kind).filter((r) => r.prev != null).length;

/* ------------------------------------------------------------- achievements */
// Snapshot of everything the achievements look at, built from the saved data.
//   mem: { stats, hist, daily, badges }, games: the registry (id, cat, score, kids, isNew)
export function snapshot(mem, games) {
  const byId = Object.fromEntries(games.map((g) => [g.id, g]));
  const s = { played: 0, cats: new Set(), winCats: new Set(), wins: 0, winsBy: {}, finishesBy: {}, seconds: 0, dailies: 0, records: 0, badges: 0, multi: 0, kids: 0, fresh: 0, freshTotal: 0, total: games.length, catTotal: new Set(games.map((g) => g.cat)).size };
  for (const [id, st] of Object.entries(mem.stats || {})) {
    const g = byId[id];
    if (!g || !st || !st.plays) continue;
    s.played++; s.cats.add(g.cat);
    s.wins += st.wins || 0;
    s.winsBy[g.cat] = (s.winsBy[g.cat] || 0) + (st.wins || 0);
    s.finishesBy[g.cat] = (s.finishesBy[g.cat] || 0) + st.plays;
    if (st.wins) s.winCats.add(g.cat);
    s.seconds += st.time || 0;
    if (g.kids) s.kids++;
    if (g.isNew) s.fresh++;
  }
  s.freshTotal = games.filter((g) => g.isNew).length;
  for (const [id, h] of Object.entries(mem.hist || {})) {
    const g = byId[id];
    if (!g || !Array.isArray(h)) continue;
    s.records += recordsBroken(h, g.score);
    s.multi += h.filter((e) => e && e.pl >= 2).length;
  }
  s.dailies = Object.keys(mem.daily || {}).length;
  s.badges = Object.keys(mem.badges || {}).filter((k) => k.includes(":")).length; // game badges ("<game>:<id>")
  return s;
}

// Tiered achievements across all games. tiers = goals; value(s) = current progress.
export const ACHIEVEMENTS = [
  { id: "tour", label: "Well travelled", desc: (n) => `Play ${n} different games`, tiers: [10, 25, 50], value: (s) => s.played },
  { id: "allcats", label: "A bit of everything", desc: () => "Play a game from every category", tiers: [(s) => s.catTotal], value: (s) => s.cats.size },
  { id: "allround", label: "All-rounder", desc: (n) => `Win games in ${n} different categories`, tiers: [3, 5], value: (s) => s.winCats.size },
  { id: "wins", label: "Champion", desc: (n) => `Win ${n} games`, tiers: [10, 50, 250], value: (s) => s.wins },
  { id: "puzzles", label: "Puzzle solver", desc: (n) => `Solve ${n} puzzles`, tiers: [10, 50, 200], value: (s) => s.winsBy.puzzle || 0 },
  { id: "board", label: "Board sage", desc: (n) => `Win ${n} board games`, tiers: [5, 25, 100], value: (s) => s.winsBy.board || 0 },
  { id: "cards", label: "Card sharp", desc: (n) => `Win ${n} card games`, tiers: [5, 25, 100], value: (s) => s.winsBy.cards || 0 },
  { id: "arcade", label: "Arcade regular", desc: (n) => `Finish ${n} arcade games`, tiers: [10, 50, 200], value: (s) => s.finishesBy.arcade || 0 },
  { id: "daily", label: "Daily devotee", desc: (n) => `Finish daily challenges on ${n} different days`, tiers: [5, 30, 100], value: (s) => s.dailies },
  { id: "records", label: "Record breaker", desc: (n) => `Beat your own best ${n} times`, tiers: [5, 25, 100], value: (s) => s.records },
  { id: "badges", label: "Badge hunter", desc: (n) => `Unlock ${n} game badges`, tiers: [10, 50, 150], value: (s) => s.badges },
  { id: "hours", label: "Dedicated", desc: (n) => `Play for ${n} hour${n === 1 ? "" : "s"} in total`, tiers: [1, 10, 50], value: (s) => Math.floor(s.seconds / 3600) },
  { id: "together", label: "Game night", desc: (n) => `Play ${n} games with two or more players`, tiers: [5, 25], value: (s) => s.multi },
  { id: "kids", label: "Young at heart", desc: (n) => `Play ${n} of the games for kids`, tiers: [3], value: (s) => s.kids },
  { id: "fresh", label: "Fresh paint", desc: () => "Try every one of the newest games", tiers: [(s) => s.freshTotal], value: (s) => s.fresh },
];
export const TIER_NAMES = ["Bronze", "Silver", "Gold"];
const goalOf = (t, s) => (typeof t === "function" ? t(s) : t);

// Progress of every achievement: [{ id, label, desc, value, tier (levels reached), tiers, next, goal, done, keys }]
export function achievementProgress(s) {
  return ACHIEVEMENTS.map((a) => {
    const goals = a.tiers.map((t) => goalOf(t, s)).filter((n) => n > 0);
    const value = a.value(s);
    let tier = 0;
    while (tier < goals.length && value >= goals[tier]) tier++;
    const goal = goals[Math.min(tier, goals.length - 1)] || 0;
    return { id: a.id, label: a.label, value, tier, tiers: goals.length, goal, desc: a.desc(goal), done: goals.length > 0 && tier >= goals.length, keys: goals.slice(0, tier).map((_, i) => a.id + ":" + (i + 1)) };
  });
}
// Unlock keys ("<id>:<tier>") reached in `s` but not yet in `have` (an object of key → time).
export function newUnlocks(s, have = {}) {
  const out = [];
  for (const p of achievementProgress(s)) for (const k of p.keys) if (!have[k]) {
    const i = Number(k.split(":")[1]) - 1, a = ACHIEVEMENTS.find((x) => x.id === p.id);
    const goals = a.tiers.map((t) => goalOf(t, s)).filter((n) => n > 0);
    out.push({ key: k, id: p.id, label: p.label + (p.tiers > 1 ? " · " + TIER_NAMES[i] : ""), desc: a.desc(goals[i]) });
  }
  return out;
}
