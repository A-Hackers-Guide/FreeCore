// FreeGames storage: IndexedDB "freegames" (included in the suite backup).
// Everything is loaded into `mem` at start so the UI reads synchronously;
// writes go straight back to IndexedDB.
//   stores: meta (settings, recent, favs, daily, badges), stats/scores/saves (key = game id)
import { openDB } from "../../core/core.js";
import { todayKey, streakOf } from "./rng.js";

const db = openDB("freegames", ["meta", "stats", "scores", "saves"]);
const DEFAULT_SETTINGS = { sound: true, music: false, volume: 0.7, effects: "auto", touch: "auto", lastDiff: {}, lastMode: {} };
export const mem = { settings: { ...DEFAULT_SETTINGS }, recent: [], favs: [], daily: {}, badges: {}, stats: {}, scores: {}, saves: {} };
const subs = new Set();
export const onChange = (f) => { subs.add(f); return () => subs.delete(f); };
const changed = (what) => subs.forEach((f) => { try { f(what); } catch {} });
const put = (store, key, val) => db.put(store, key, val).catch(() => {});

export async function load() {
  try {
    const [meta, stats, scores, saves] = await Promise.all(["meta", "stats", "scores", "saves"].map((s) => db.entries(s)));
    for (const [k, v] of meta) if (k in mem) mem[k] = k === "settings" ? { ...DEFAULT_SETTINGS, ...v } : v;
    for (const [k, v] of stats) mem.stats[k] = v;
    for (const [k, v] of scores) mem.scores[k] = v;
    for (const [k, v] of saves) mem.saves[k] = v;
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
export function setSave(id, save) { mem.saves[id] = { ...save, savedAt: Date.now() }; put("saves", id, mem.saves[id]); }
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
    const entry = { v: value, d: r.diff ?? null, m: r.mode || null, t: Date.now(), daily: !!r.daily };
    list.push(entry);
    list.sort((a, b) => (kind === "high" ? b.v - a.v : a.v - b.v));
    mem.scores[meta.id] = list.slice(0, 10);
    rank = mem.scores[meta.id].indexOf(entry) + 1;
    put("scores", meta.id, mem.scores[meta.id]);
  }
  if (r.daily) {
    s.dailies++;
    const day = todayKey();
    if (!mem.daily[day] || better(kind === "none" ? "high" : kind, value ?? 0, mem.daily[day].v)) mem.daily[day] = { g: meta.id, v: value ?? null, won: r.won !== false };
    put("meta", "daily", mem.daily);
  }
  mem.stats[meta.id] = s;
  put("stats", meta.id, s);
  const badges = checkAutoBadges(meta, s, r);
  changed("stats");
  return { newBest, rank, badges, value, best: s.best };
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

export async function resetAll() {
  for (const s of ["meta", "stats", "scores", "saves"]) await db.clear(s).catch(() => {});
  Object.assign(mem, { settings: { ...DEFAULT_SETTINGS }, recent: [], favs: [], daily: {}, badges: {}, stats: {}, scores: {}, saves: {} });
  changed("all");
}
