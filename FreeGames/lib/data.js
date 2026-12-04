// FreeGames storage: IndexedDB "freegames" (included in the suite backup).
// Everything is loaded into `mem` at start so the UI reads synchronously;
// writes go straight back to IndexedDB.
//   stores: meta (settings, recent, favs, daily, dailyLog, badges, ach, profiles, xp, weekly), stats/scores/saves/hist (key = game id),
//           ghosts (key = "<game>:<track>", best-run replays; loaded on demand)
import { openDB } from "../../core/core.js";
import { todayKey, streakOf, weekKey, mulberry32, hashStr, addDays } from "./rng.js";
import { snapshot, newUnlocks } from "./progress.js";
import { GAMES } from "../games/index.js";
import { cleanMem, cleanState } from "./safe.js";
import { PALETTE_IDS } from "./palette.js";

const STORES = ["meta", "stats", "scores", "saves", "hist", "ghosts"];
const META_KEYS = ["settings", "recent", "favs", "daily", "dailyLog", "badges", "ach", "profiles", "profile", "xp", "weekly"];
const db = openDB("freegames", STORES, 2);
const DEFAULT_SETTINGS = { sound: true, music: false, volume: 0.7, effects: "auto", touch: "auto", palette: "standard", lefty: false, bigUI: false, lastDiff: {}, lastMode: {}, opts: {} };
const FRESH = () => ({ settings: { ...DEFAULT_SETTINGS }, recent: [], favs: [], daily: {}, dailyLog: {}, badges: {}, ach: {}, stats: {}, scores: {}, saves: {}, hist: {}, profiles: [{ id: "p1", name: "Player 1", color: 0 }], profile: "p1", xp: 0, weekly: null });
export const mem = FRESH();
const subs = new Set();
export const onChange = (f) => { subs.add(f); return () => subs.delete(f); };
const changed = (what) => subs.forEach((f) => { try { f(what); } catch {} });
const put = (store, key, val) => db.put(store, key, val).catch(() => {});

export async function load() {
  try {
    const [meta, stats, scores, saves, hist] = await Promise.all(["meta", "stats", "scores", "saves", "hist"].map((s) => db.entries(s)));
    // Everything here may come from a restored backup: shapes, numbers, names and saved games are
    // checked (lib/safe.js) before any page reads them. Invalid saved games are left out.
    const raw = { stats: {}, scores: {}, saves: {}, hist: {} };
    const keyOk = (k) => typeof k === "string" && k !== "__proto__";
    for (const [k, v] of meta) if (META_KEYS.includes(k)) raw[k] = v;
    for (const [k, v] of stats) if (keyOk(k)) raw.stats[k] = v;
    for (const [k, v] of scores) if (keyOk(k)) raw.scores[k] = v;
    for (const [k, v] of saves) if (keyOk(k)) raw.saves[k] = v;
    for (const [k, v] of hist) if (keyOk(k)) raw.hist[k] = v;
    Object.assign(mem, cleanMem(raw, { defaults: DEFAULT_SETTINGS, games: GAMES, palettes: PALETTE_IDS }));
  } catch { /* private mode etc.: run from memory */ }
}

/* ----------------------------------------------------------- settings */
export const setting = (k) => mem.settings[k];
export function setSetting(k, v) { mem.settings[k] = v; put("meta", "settings", mem.settings); changed("settings"); }
export function rememberChoice(id, mode, diff) {
  mem.settings.lastMode = { ...mem.settings.lastMode, [id]: mode };
  if (diff != null) mem.settings.lastDiff = { ...mem.settings.lastDiff, [id]: diff };
  put("meta", "settings", mem.settings);
}

// Game-specific options (meta.settings: [{ id, label, options: [[value, label]], def }]).
export function gameOpt(meta, k) {
  const v = mem.settings.opts?.[meta.id]?.[k];
  if (v !== undefined) return v;
  const d = (meta.settings || []).find((s) => s.id === k);
  return d ? (d.def !== undefined ? d.def : d.options?.[0]?.[0]) : undefined;
}
export function setGameOpt(id, k, v) {
  mem.settings.opts = { ...mem.settings.opts, [id]: { ...(mem.settings.opts?.[id] || {}), [k]: v } };
  put("meta", "settings", mem.settings); changed("settings");
}

/* --------------------------------------------------------------- profiles */
// Several people can share one device: each has a name and colour; scores remember who set them.
export const currentProfile = () => mem.profiles.find((p) => p.id === mem.profile) || mem.profiles[0];
export const profileName = () => currentProfile().name;
export function setProfile(id) { if (mem.profiles.some((p) => p.id === id)) { mem.profile = id; put("meta", "profile", id); changed("profile"); } }
export function addProfile(name) {
  const id = "p" + Date.now().toString(36);
  mem.profiles = [...mem.profiles, { id, name: String(name).trim().slice(0, 24) || "Player " + (mem.profiles.length + 1), color: mem.profiles.length % 8 }];
  put("meta", "profiles", mem.profiles); changed("profile");
  return id;
}
export function renameProfile(id, name) { mem.profiles = mem.profiles.map((p) => (p.id === id ? { ...p, name: String(name).trim().slice(0, 24) || p.name } : p)); put("meta", "profiles", mem.profiles); changed("profile"); }
export function removeProfile(id) {
  if (mem.profiles.length < 2) return false;
  mem.profiles = mem.profiles.filter((p) => p.id !== id);
  if (mem.profile === id) mem.profile = mem.profiles[0].id;
  put("meta", "profiles", mem.profiles); put("meta", "profile", mem.profile); changed("profile");
  return true;
}

/* ------------------------------------------------------------------ ghosts */
// Best-run replays for time-based games (racing, mazes, platformer levels). Loaded on demand.
// (plain JSON only, size-capped: a ghost can come back from a restored backup too)
const GHOST_LIMITS = { depth: 12, nodes: 300000, array: 200000, string: 20000, chars: 200000 };
export const loadGhost = (id, key) => db.get("ghosts", id + ":" + key).then((v) => { const c = cleanState(v, GHOST_LIMITS); return c.ok ? c.value : null; }, () => null);
export const saveGhost = (id, key, v) => db.put("ghosts", id + ":" + key, v).catch(() => {});

/* -------------------------------------------------------------- XP & level */
// XP for every finished game; level n needs 60·n·(n+1)/2 XP in total.
export const xpForLevel = (n) => 30 * n * (n + 1);
export function levelInfo(xp = mem.xp) {
  xp = typeof xp === "number" && isFinite(xp) ? Math.min(1e9, Math.max(0, Math.floor(xp))) : 0; // a restored 1e300 / Infinity can't spin this loop
  let lv = Math.max(0, Math.floor((Math.sqrt(1 + (4 * xp) / 30) - 1) / 2) - 1);
  while (xp >= xpForLevel(lv + 1)) lv++;
  const from = xpForLevel(lv), to = xpForLevel(lv + 1);
  return { level: lv + 1, xp, into: xp - from, need: to - from, pct: (xp - from) / (to - from) };
}
export function xpFor(r, res) {
  let x = 10 + Math.min(10, Math.floor((r.time || 0) / 60));
  if (r.won === true) x += 15;
  if (r.daily) x += 20;
  if (res.newBest) x += 10;
  x += 25 * (res.badges?.length || 0);
  return x;
}
function addXp(n) { const before = levelInfo().level; mem.xp = (mem.xp || 0) + n; put("meta", "xp", mem.xp); return levelInfo().level > before; }

/* ------------------------------------------------------- weekly challenges */
// Three goals per week, the same for everyone that week (seeded by the ISO week).
const WEEKLY_POOL = [
  { id: "plays", n: [8, 12, 15], label: (n) => `Finish ${n} games`, test: () => true },
  { id: "wins", n: [3, 5, 8], label: (n) => `Win ${n} games`, test: (m, r) => r.won === true },
  { id: "puzzle", n: [3, 5], label: (n) => `Finish ${n} puzzle games`, test: (m) => m.cat === "puzzle" },
  { id: "arcade", n: [3, 5], label: (n) => `Finish ${n} arcade games`, test: (m) => m.cat === "arcade" },
  { id: "board", n: [2, 4], label: (n) => `Finish ${n} board games`, test: (m) => m.cat === "board" },
  { id: "cards", n: [2, 3], label: (n) => `Finish ${n} card games`, test: (m) => m.cat === "cards" },
  { id: "words", n: [2, 4], label: (n) => `Finish ${n} word games`, test: (m) => m.words },
  { id: "daily", n: [2, 4], label: (n) => `Play ${n} daily puzzles`, test: (m, r) => !!r.daily },
  { id: "variety", n: [4, 6], label: (n) => `Play ${n} different games`, test: () => true, distinct: true },
  { id: "best", n: [1, 2], label: (n) => `Set ${n} new personal best${n > 1 ? "s" : ""}`, test: (m, r, res) => res.newBest },
  { id: "versus", n: [1, 2], label: (n) => `Play ${n} two-player game${n > 1 ? "s" : ""}`, test: (m, r) => r.players >= 2 },
  { id: "minutes", n: [30, 60], label: (n) => `Play for ${n} minutes`, test: () => true, minutes: true },
];
export function weeklyGoals(week = weekKey()) {
  const rng = mulberry32(hashStr("weekly:" + week));
  const pool = rng.shuffle(WEEKLY_POOL.slice()).slice(0, 3);
  return pool.map((g) => ({ id: g.id, n: rng.pick(g.n), def: g })).map((g) => ({ id: g.id, n: g.n, label: g.def.label(g.n), def: g.def }));
}
export function weeklyState() {
  const week = weekKey();
  if (!mem.weekly || mem.weekly.week !== week) mem.weekly = { week, progress: {}, seen: {}, done: {} };
  return mem.weekly;
}
function trackWeekly(meta, r, res) {
  const w = weeklyState(), out = [];
  for (const g of weeklyGoals(w.week)) {
    if (w.done[g.id] || !g.def.test(meta, r, res)) continue;
    if (g.def.distinct) { const seen = new Set(w.seen[g.id] || []); seen.add(meta.id); w.seen[g.id] = [...seen]; w.progress[g.id] = seen.size; }
    else if (g.def.minutes) w.progress[g.id] = (w.progress[g.id] || 0) + (r.time || 0) / 60;
    else w.progress[g.id] = (w.progress[g.id] || 0) + 1;
    if (w.progress[g.id] >= g.n) { w.done[g.id] = Date.now(); out.push(g); }
  }
  put("meta", "weekly", w);
  return out;
}

/* ---------------------------------------------------------------- history */
// Every scored result (last 200 per game) for the personal-record graphs.
export const getHist = (id) => mem.hist[id] || [];
function pushHist(id, entry) { const list = [...getHist(id), entry].slice(-200); mem.hist[id] = list; put("hist", id, list); }

/* ---------------------------------------------------- recent / favourites */
export function touchRecent(id) { mem.recent = [id, ...mem.recent.filter((x) => x !== id)].slice(0, 12); put("meta", "recent", mem.recent); }
export const isFav = (id) => mem.favs.includes(id);
export function toggleFav(id) {
  mem.favs = isFav(id) ? mem.favs.filter((x) => x !== id) : [...mem.favs, id];
  put("meta", "favs", mem.favs); changed("favs");
  return isFav(id);
}

/* ------------------------------------------------------------------ saves */
export const getSave = (id) => mem.saves[id] || null;
// Saves are deep-copied so later changes to a game's live state can't leak into the stored copy.
export function setSave(id, save) {
  let copy;
  try { copy = typeof structuredClone === "function" ? structuredClone(save) : JSON.parse(JSON.stringify(save)); }
  catch { copy = JSON.parse(JSON.stringify(save)); } // (functions etc. are dropped, like IndexedDB would refuse them)
  mem.saves[id] = { ...copy, savedAt: Date.now() };
  put("saves", id, mem.saves[id]);
}
export function clearSave(id) { if (!mem.saves[id]) return; delete mem.saves[id]; db.del("saves", id).catch(() => {}); changed("saves"); }

/* ------------------------------------------------------------ stats/scores */
export function getStats(id) {
  return mem.stats[id] || { plays: 0, wins: 0, losses: 0, time: 0, best: null, last: 0, dailies: 0, streak: 0, bestStreak: 0 };
}
const better = (kind, a, b) => (b == null ? true : kind === "high" ? a > b : a < b);

// Record a finished game. Returns { newBest, rank, badges: [unlocked badge defs] }.
export function recordResult(meta, r) {
  const kind = meta.score || "none";
  const s = { ...getStats(meta.id) };
  s.plays++; s.last = Date.now(); s.time += Math.round(r.time || 0);
  if (r.won === true) { s.wins++; s.streak = (s.streak || 0) + 1; s.bestStreak = Math.max(s.bestStreak || 0, s.streak); }
  if (r.won === false) { s.losses++; s.streak = 0; }
  let newBest = false, rank = 0;
  const value = kind === "time" ? Math.round(r.time) : r.score;
  const counts = kind !== "none" && value != null && (kind === "high" || r.won !== false);
  if (counts) {
    if (better(kind, value, s.best)) { newBest = s.best != null; s.best = value; }
    const list = (mem.scores[meta.id] || []).slice();
    const entry = { v: value, d: r.diff ?? null, m: r.mode || null, t: Date.now(), daily: !!r.daily, p: r.party || profileName() };
    list.push(entry);
    list.sort((a, b) => (kind === "high" ? b.v - a.v : a.v - b.v));
    mem.scores[meta.id] = list.slice(0, 30);
    rank = mem.scores[meta.id].indexOf(entry) + 1;
    put("scores", meta.id, mem.scores[meta.id]);
  }
  if (r.daily) {
    s.dailies++;
    const day = todayKey();
    if (!mem.daily[day] || better(kind === "none" ? "high" : kind, value ?? 0, mem.daily[day].v)) mem.daily[day] = { g: meta.id, v: value ?? null, won: r.won !== false };
    put("meta", "daily", mem.daily);
    // per-day, per-game log of daily results (the hub shows the featured puzzle's history); kept ~4 months
    const log = { ...(mem.dailyLog || {}) }, prev = log[day]?.[meta.id];
    const wonNow = r.won !== false; // a finish beats a loss; with the same outcome the better value stays
    if (!prev || (wonNow && !prev.won) || (wonNow === !!prev.won && value != null && better(kind === "none" ? "high" : kind, value, prev.v))) log[day] = { ...(log[day] || {}), [meta.id]: { v: value ?? null, won: r.won !== false, t: Date.now() } };
    const cutoff = addDays(day, -120);
    for (const d of Object.keys(log)) if (d < cutoff) delete log[d];
    mem.dailyLog = log;
    put("meta", "dailyLog", log);
  }
  mem.stats[meta.id] = s;
  put("stats", meta.id, s);
  const pl = r.players > 1 ? r.players : undefined; // players in this game (for "Game night")
  if (value != null && kind !== "none") pushHist(meta.id, { v: value, t: Date.now(), d: r.diff ?? null, w: r.won ?? null, p: r.party || profileName(), pl });
  else pushHist(meta.id, { v: null, t: Date.now(), d: r.diff ?? null, w: r.won ?? null, p: r.party || profileName(), pl });
  const badges = checkAutoBadges(meta, s, r);
  const res = { newBest, rank, badges, value, best: s.best };
  res.weekly = trackWeekly(meta, r, res);
  res.achievements = checkAchievements();
  res.xp = xpFor(r, res) + 40 * res.weekly.length;
  res.levelUp = addXp(res.xp);
  res.level = levelInfo();
  changed("stats");
  return res;
}

/* ---------------------------------------------------------------- badges */
// Suite-level badges; every game also gets "first finish/win" and "10 plays",
// plus the game's own `badges` (unlocked by the game via ctx.badge(id)).
export const SUITE_BADGES = [
  { id: "first", label: "Player one", desc: "Finish your first game" },
  { id: "explorer", label: "Explorer", desc: "Play 5 different games" },
  { id: "collector", label: "Collector", desc: "Play 15 different games" },
  { id: "daily", label: "Daily habit", desc: "Complete a daily challenge" },
  { id: "streak3", label: "On a roll", desc: "3-day daily streak" },
  { id: "streak7", label: "Week warrior", desc: "7-day daily streak" },
  { id: "streak30", label: "Unstoppable", desc: "30-day daily streak" },
  { id: "hour", label: "Marathon", desc: "Play for an hour in total" },
  { id: "versus", label: "Good sport", desc: "Play a 2-player game" },
];
export function gameBadges(meta) {
  return [
    { id: meta.id + ":win", label: meta.score === "high" && !meta.winnable ? "First run" : "First win", desc: meta.score === "high" && !meta.winnable ? `Finish a game of ${meta.name}` : `Win a game of ${meta.name}` },
    { id: meta.id + ":10", label: "Regular", desc: `Play ${meta.name} 10 times` },
    ...(meta.badges || []).map((b) => ({ ...b, id: meta.id + ":" + b.id })),
  ];
}
export const hasBadge = (id) => !!mem.badges[id];
function grant(def, out) {
  if (mem.badges[def.id]) return;
  mem.badges[def.id] = Date.now();
  out.push(def);
}
export function unlockBadge(meta, localId) {
  const def = gameBadges(meta).find((b) => b.id === meta.id + ":" + localId);
  if (!def) return null;
  const out = [];
  grant(def, out);
  if (out.length) { put("meta", "badges", mem.badges); changed("badges"); }
  return out[0] || null;
}
export const dailyStreak = () => streakOf(Object.keys(mem.daily));
function checkAutoBadges(meta, s, r) {
  const out = [];
  const [win, ten] = gameBadges(meta);
  const finishOnly = meta.score === "high" && !meta.winnable;
  if (r.won === true || finishOnly) grant(win, out);
  if (s.plays >= 10) grant(ten, out);
  const S = Object.fromEntries(SUITE_BADGES.map((b) => [b.id, b]));
  grant(S.first, out);
  const played = Object.values(mem.stats).filter((x) => x.plays > 0).length;
  if (played >= 5) grant(S.explorer, out);
  if (played >= 15) grant(S.collector, out);
  if (r.daily) grant(S.daily, out);
  const st = dailyStreak();
  if (st >= 3) grant(S.streak3, out);
  if (st >= 7) grant(S.streak7, out);
  if (st >= 30) grant(S.streak30, out);
  if (Object.values(mem.stats).reduce((a, x) => a + (x.time || 0), 0) >= 3600) grant(S.hour, out);
  if (r.players >= 2) grant(S.versus, out);
  if (out.length) put("meta", "badges", mem.badges);
  return out;
}

/* ------------------------------------------------------------ achievements */
// Cross-game achievements (lib/progress.js). Unlock dates live in meta "ach" on this device only.
// Returns the newly reached tiers; syncAchievements() runs it silently at start-up so earlier
// play counts too.
export function checkAchievements() {
  let fresh = [];
  try { fresh = newUnlocks(snapshot(mem, GAMES), mem.ach || {}); } catch { return []; }
  if (!fresh.length) return [];
  const now = Date.now();
  mem.ach = { ...(mem.ach || {}) };
  for (const u of fresh) mem.ach[u.key] = now;
  put("meta", "ach", mem.ach); changed("ach");
  return fresh;
}
export const syncAchievements = () => checkAchievements();
export const achievementSnapshot = () => snapshot(mem, GAMES);

export async function resetAll() {
  for (const s of STORES) await db.clear(s).catch(() => {});
  Object.assign(mem, FRESH());
  changed("all");
}
