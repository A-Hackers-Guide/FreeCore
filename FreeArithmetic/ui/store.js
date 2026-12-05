// FreeArithmetic storage: everything stays in this browser.
// IndexedDB "freearithmetic" (included in the suite backup):
//   meta:     "profiles" (list of profile ids), "active", "app" (device-wide settings)
//   profiles: id -> full profile (progress, xp, badges, cards, tests...)
// Everything is loaded into memory at start; writes are debounced back.
import { openDB, uid } from "../../core/core.js";
import { todayKey, addDays } from "../engine/rng.js";
import { nextScore, levelFor, xpFor, playerLevel, sm2, band } from "../engine/mastery.js";
import { activeDays, streakFrom, applyShield, shieldsEarned, MAX_SHIELDS, newUnlocks, reviewQueue, afterReview } from "../engine/motivate.js";
import { cleanProfile, cleanApp, cleanIds, cleanAssigned, MAX_IMPORT_BYTES } from "../engine/sanitize.js";
import { GRADES } from "../engine/contract.js";
import { applyResult, dueEntries, completeWarm, warmStreak, warmDone, blankWarm, waitingCount, nextDue } from "../engine/spaced.js";

const db = openDB("freearithmetic", ["meta", "profiles"]);
const subs = new Set();
export const onChange = (f) => { subs.add(f); return () => subs.delete(f); };
const changed = (what) => subs.forEach((f) => { try { f(what); } catch {} });

export const AVATARS = ["🦊", "🐼", "🐯", "🦁", "🐸", "🐙", "🦉", "🐢", "🦄", "🐳", "🐝", "🦖", "🐧", "🐨", "🐰", "🦋", "🚀", "⭐", "🌈", "⚽", "🎸", "🧠", "🤖", "👾"];
export const COLORS = ["#65a30d", "#0284c7", "#e11d48", "#7c3aed", "#ea580c", "#0891b2", "#db2777", "#ca8a04"];
const DEFAULT_SETTINGS = { readAloud: false, sound: true, bigText: false, dyslexia: false, timer: true, keypad: "auto", calcInTests: false, goal: 20, celebrate: true, autoNext: true };

export const mem = { profiles: [], active: null, app: { classroom: false } };
const store = new Map(); // id -> profile

function blank(name = "Learner", extra = {}) {
  return {
    id: uid(), name, avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)], color: COLORS[Math.floor(Math.random() * COLORS.length)],
    grade: "3", created: Date.now(), xp: 0, skills: {}, mistakes: [], missed: {}, warm: blankWarm(), cards: {}, days: {}, daily: {}, badges: {}, tests: [],
    placement: {}, assigned: [], sims: {}, games: {}, qlog: {}, quests: {},
    collection: {}, shields: 0, frozen: [], shieldAward: 0, bestStreak: 0, challenge: {}, settings: { ...DEFAULT_SETTINGS }, lastArea: "math", ...extra,
  };
}

// Profiles from a backup restore or a progress file are rebuilt field by
// field (engine/sanitize.js) before anything reads them.
const clean = (raw) => cleanProfile(raw, { defaults: DEFAULT_SETTINGS, colors: COLORS, avatars: AVATARS, grades: GRADES.map((g) => g.id), newId: uid, blank });

let saveTimer = null;
const dirty = new Set();
function save(p) {
  dirty.add(p.id);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 400);
}
export async function flush() {
  clearTimeout(saveTimer);
  const ids = [...dirty]; dirty.clear();
  for (const id of ids) { const p = store.get(id); if (p) await db.put("profiles", id, p).catch(() => {}); }
}
addEventListener("pagehide", () => { flush(); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });

export async function load() {
  try {
    const [ids, active, app] = await Promise.all([db.get("meta", "profiles"), db.get("meta", "active"), db.get("meta", "app")]);
    mem.profiles = cleanIds(ids);
    for (const id of mem.profiles) {
      const p = clean(await db.get("profiles", id));
      if (p) store.set(id, { ...p, id });
    }
    mem.profiles = mem.profiles.filter((id) => store.has(id));
    mem.active = store.has(active) ? active : mem.profiles[0] || null;
    if (store.get(mem.active)) maintainStreak(store.get(mem.active));
    if (app) mem.app = cleanApp(app);
  } catch { /* private mode: memory only */ }
}
export const hasProfiles = () => mem.profiles.length > 0;
export const profiles = () => mem.profiles.map((id) => store.get(id)).filter(Boolean);
export const me = () => store.get(mem.active) || null;
export const getProfile = (id) => store.get(id) || null;

export async function createProfile(name, extra = {}) {
  const p = blank(name, extra);
  store.set(p.id, p);
  mem.profiles.push(p.id);
  await db.put("profiles", p.id, p).catch(() => {});
  await db.put("meta", "profiles", mem.profiles).catch(() => {});
  if (!mem.active) await switchProfile(p.id);
  changed("profiles");
  return p;
}
export async function switchProfile(id) {
  if (!store.has(id)) return;
  await flush();
  mem.active = id;
  await db.put("meta", "active", id).catch(() => {});
  changed("active");
}
export function updateProfile(patch, p = me()) {
  if (!p) return;
  Object.assign(p, patch);
  save(p); changed("profile");
}
export async function deleteProfile(id) {
  store.delete(id);
  mem.profiles = mem.profiles.filter((x) => x !== id);
  await db.del("profiles", id).catch(() => {});
  await db.put("meta", "profiles", mem.profiles).catch(() => {});
  if (mem.active === id) { mem.active = mem.profiles[0] || null; await db.put("meta", "active", mem.active).catch(() => {}); }
  changed("profiles");
}
export function setting(k) { const p = me(); return p ? p.settings[k] : DEFAULT_SETTINGS[k]; }
export function setSetting(k, v) { const p = me(); if (!p) return; p.settings[k] = v; save(p); changed("settings"); }
export function setApp(k, v) { mem.app[k] = v; db.put("meta", "app", mem.app).catch(() => {}); changed("app"); }

/* ------------------------------------------------------------- progress */

export const skillState = (id, p = me()) => (p && p.skills[id]) || null;
export const scoreOf = (id, p = me()) => (skillState(id, p) || {}).s || 0;
export const bandOf = (id, p = me()) => { const st = skillState(id, p); return band(st ? st.s : 0, !!(st && st.n)); };
export const levelOf = (id, p = me()) => { const st = skillState(id, p); return st && st.lvl ? st.lvl : levelFor(st ? st.s : 0); };

function today(p) {
  const k = todayKey();
  if (!p.days[k]) p.days[k] = { ms: 0, q: 0, c: 0, xp: 0, skills: [] };
  return p.days[k];
}
// Record one answered question. Returns { score, prev, xp, newBadges, mastered, levelUp }.
export function recordAnswer({ skill, area, correct, level = 1, ms = 0, hinted = false, mode = "practice", seed, given, streak = 0, adaptive = true }) {
  const p = me();
  if (!p) return {};
  const st = p.skills[skill] || { s: 0, b: 0, n: 0, c: 0, t: 0, streak: 0, area };
  const prev = st.s;
  st.n++; if (correct) st.c++;
  st.t += ms; st.last = Date.now(); st.area = area || st.area;
  st.streak = correct ? (st.streak || 0) + 1 : 0;
  if (adaptive) {
    st.s = nextScore(st.s, correct, { streak: st.streak, hinted });
    st.lvl = levelFor(st.s);
  }
  st.b = Math.max(st.b || 0, st.s);
  if (streak) bumpLog(p, "streak", streak, true);
  const mastered = st.s >= 100 && prev < 100;
  if (mastered) st.m = Date.now();
  p.skills[skill] = st;
  const d = today(p);
  d.q++; if (correct) d.c++; d.ms += ms;
  const goalReached = d.q === (p.settings.goal || 20);
  if (!d.skills.includes(skill)) d.skills.push(skill);
  const before = playerLevel(p.xp).level;
  const xp = xpFor({ correct, level, streak, timed: mode !== "practice" });
  p.xp += xp; d.xp += xp;
  if (!correct && seed != null) {
    p.mistakes.unshift({ skill, seed, level, at: Date.now(), given: String(given ?? "").slice(0, 80), mode });
    if (p.mistakes.length > 300) p.mistakes.length = 300;
  }
  p.missed ||= {};
  applyResult(p.missed, skill, correct, todayKey(), { level });
  const newBadges = evaluateBadges(p, { correct, streak, mode, mastered });
  const newItems = mastered ? unlockItems(p) : [];
  const streakInfo = maintainStreak(p);
  save(p); changed("progress");
  return { score: st.s, prev, xp, mastered, newBadges, newItems, goalReached, newShields: streakInfo.earned, levelUp: playerLevel(p.xp).level > before };
}
export function addTime(ms) { const p = me(); if (!p || ms <= 0) return; today(p).ms += Math.min(ms, 120000); save(p); }
export function resolveMistake(skill, seed) {
  const p = me(); if (!p) return;
  p.mistakes = p.mistakes.filter((m) => !(m.skill === skill && m.seed === seed));
  save(p); changed("progress");
}
export function addXP(n, why) { const p = me(); if (!p) return; p.xp += n; today(p).xp += n; save(p); changed("progress"); return evaluateBadges(p, { why }); }
export function recordTest(result) {
  const p = me(); if (!p) return [];
  p.tests.unshift({ ...result, at: Date.now() });
  bumpLog(p, "tests", 1);
  if (p.tests.length > 60) p.tests.length = 60;
  save(p); changed("progress");
  return evaluateBadges(p, { test: result });
}
export function recordDaily(day, result) {
  const p = me(); if (!p) return [];
  const old = p.daily[day];
  if (!old || result.score > old.score) p.daily[day] = result;
  save(p); changed("progress");
  return evaluateBadges(p, { daily: true });
}
export function recordPlacement(area, info) { const p = me(); if (!p) return; p.placement[area] = { ...info, at: Date.now() }; save(p); changed("progress"); }
export function recordSim(id, done) { const p = me(); if (!p) return []; const s = p.sims[id] || { done: [], visits: 0 }; s.visits++; for (const d of done) if (!s.done.includes(d)) { s.done.push(d); bumpLog(p, "sims", 1); } p.sims[id] = s; save(p); changed("progress"); return evaluateBadges(p, { sim: id }); }
export function recordGame(id, r) { const p = me(); if (!p) return []; const g = p.games[id] || { plays: 0, best: 0 }; g.plays++; bumpLog(p, "games", 1); g.best = Math.max(g.best, r.score || 0); p.games[id] = g; save(p); changed("progress"); return evaluateBadges(p, { game: id }); }
export function addAssigned(a) { const p = me(); a = cleanAssigned(a); if (!p || !a) return; p.assigned = [a, ...p.assigned.filter((x) => x.link !== a.link)].slice(0, 30); save(p); changed("progress"); }
export function markAssignedDone(link, score) { const p = me(); if (!p) return; const a = p.assigned.find((x) => x.link === link); if (a) { a.done = Date.now(); a.score = score; save(p); changed("progress"); } }

/* --------------------------------------------------------------- quests */
// Per-day counters for quests (sims, games, lessons, tests, words, best streak).
function bumpLog(p, key, n = 1, max = false) {
  const k = todayKey();
  p.qlog ||= {};
  const d = (p.qlog[k] ||= {});
  d[key] = max ? Math.max(d[key] || 0, n) : (d[key] || 0) + n;
  const keys = Object.keys(p.qlog);
  if (keys.length > 60) for (const old of keys.sort().slice(0, keys.length - 60)) delete p.qlog[old];
}
export function logEvent(key, n = 1) { const p = me(); if (!p) return; bumpLog(p, key, n); save(p); changed("quests"); }
// Everything quests need for one day: questions, correct, subjects, plus the counters above.
export function dayLog(day = todayKey(), p = me()) {
  if (!p) return {};
  const d = p.days[day] || { q: 0, c: 0, skills: [] };
  const areas = [...new Set((d.skills || []).map((id) => (p.skills[id] || {}).area).filter(Boolean))];
  return { ...(p.qlog?.[day] || {}), q: d.q || 0, c: d.c || 0, areas };
}
export const questClaimed = (key, id, p = me()) => !!(p && p.quests?.[key]?.includes(id));
export function claimQuest(key, id, xp) {
  const p = me(); if (!p || questClaimed(key, id, p)) return [];
  p.quests ||= {};
  (p.quests[key] ||= []).push(id);
  const keys = Object.keys(p.quests);
  if (keys.length > 90) for (const old of keys.sort().slice(0, keys.length - 90)) delete p.quests[old];
  p.xp += xp; today(p).xp += xp;
  save(p); changed("progress");
  return evaluateBadges(p, { quest: id });
}

/* ------------------------------------------------- spaced review + warm-up */
// Missed problem types come back after 1, 3, 7, 14 days (engine/spaced.js). The day is today's local date.
export const spacedDue = (p = me()) => (p ? dueEntries(p.missed, todayKey()) : []);
export const spacedInfo = (p = me()) => { const day = todayKey(); return p ? { due: dueEntries(p.missed, day).length, waiting: waitingCount(p.missed, day), next: nextDue(p.missed, day) } : { due: 0, waiting: 0, next: null }; };
export const warmInfo = (p = me()) => { const day = todayKey(); return { done: !!p && warmDone(p.warm, day), streak: p ? warmStreak(p.warm, day) : 0, best: (p && p.warm && p.warm.best) || 0 }; };
export function recordWarmup(result, p = me()) {
  if (!p) return null;
  p.warm = completeWarm(p.warm, todayKey(), result);
  save(p); changed("progress");
  return { streak: p.warm.streak, best: p.warm.best };
}

/* ----------------------------------------------------------- flashcards */
export const card = (key) => (me() || { cards: {} }).cards[key] || null;
export function reviewCard(key, quality, meta) {
  const p = me(); if (!p) return;
  p.cards[key] = { ...sm2(p.cards[key], quality), ...(meta || {}) };
  save(p);
}

/* -------------------------------------------------------------- stats */
const active = (p) => activeDays(p.days, p.daily, p.settings.goal, p.frozen);
export function streak(p = me()) {
  if (!p) return 0;
  return streakFrom(active(p), todayKey(), addDays);
}
// Streak shields: use one to cover a single missed day, earn one per 7-day streak
// (max 2), remember the best streak. Called on load, on the home page and per answer.
export function maintainStreak(p = me()) {
  if (!p) return { earned: 0, used: null };
  p.frozen ||= []; p.shields ||= 0;
  const r = applyShield(active(p), todayKey(), p.shields, p.frozen, addDays);
  let dirty = !!r.used;
  p.shields = r.shields; p.frozen = r.frozen;
  const n = streak(p);
  const earned = Math.min(shieldsEarned(n, p.shieldAward || 0), MAX_SHIELDS - p.shields);
  if (n < (p.shieldAward || 0)) { p.shieldAward = 0; dirty = true; }
  if (Math.floor(n / 7) > Math.floor((p.shieldAward || 0) / 7)) { p.shieldAward = n; dirty = true; }
  if (earned > 0) p.shields += earned;
  if (n > (p.bestStreak || 0)) { p.bestStreak = n; dirty = true; }
  if (dirty || earned) save(p);
  return { earned: Math.max(0, earned), used: r.used };
}

/* ----------------------------------------------- collection, reviews, challenge */
function unlockItems(p) {
  p.collection ||= {};
  const items = newUnlocks(p.collection, p.skills);
  for (const it of items) p.collection[it.id] = Date.now();
  return items;
}
export function syncCollection(p = me()) { if (!p) return []; const items = unlockItems(p); if (items.length) { save(p); changed("progress"); } return items; }
export const dueReviews = (limit = 20, p = me()) => (p ? reviewQueue(p.skills, Date.now(), { limit }) : []);
export function recordReview(skillId, correct, total, p = me()) {
  const st = p && p.skills[skillId];
  if (!st) return;
  st.rv = afterReview(st, correct, total);
  save(p); changed("progress");
}
// Best challenge-mode score per scope key. Returns { best, isBest }.
export function recordChallenge(key, score, p = me()) {
  if (!p) return { best: score, isBest: false };
  p.challenge ||= {};
  const old = p.challenge[key] || { best: 0, plays: 0 };
  const isBest = score > old.best;
  p.challenge[key] = { best: Math.max(old.best, score), plays: old.plays + 1, at: Date.now() };
  save(p); changed("progress");
  return { best: p.challenge[key].best, isBest };
}
export function totals(p = me()) {
  if (!p) return { q: 0, c: 0, ms: 0, mastered: 0, started: 0 };
  let q = 0, c = 0, ms = 0;
  for (const d of Object.values(p.days)) { q += d.q; c += d.c; ms += d.ms; }
  const sk = Object.values(p.skills);
  return { q, c, ms, mastered: sk.filter((s) => s.s >= 100).length, excellent: sk.filter((s) => s.s >= 80).length, started: sk.filter((s) => s.n).length };
}
export const todayStats = (p = me()) => (p && p.days[todayKey()]) || { ms: 0, q: 0, c: 0, xp: 0, skills: [] };

/* ---------------------------------------------------- export / import */
export function exportProfile(p = me()) { return { app: "FreeArithmetic", format: 1, exported: new Date().toISOString(), profile: p }; }
export async function importProfile(data, { asNew = true } = {}) {
  const src = data && typeof data === "object" ? data.profile : null;
  const p = src && typeof src === "object" && src.skills && typeof src.skills === "object" ? clean(src) : null;
  if (!p) throw new Error("This file isn't a FreeArithmetic progress file.");
  if (asNew || store.has(p.id)) p.id = uid();
  store.set(p.id, p);
  mem.profiles.push(p.id);
  await db.put("profiles", p.id, p);
  await db.put("meta", "profiles", mem.profiles);
  changed("profiles");
  return p;
}

// Reads a picked progress file: refuses anything over the size cap before
// reading it, then parses it.
export async function readProgressFile(file) {
  if (!file || typeof file.size !== "number" || file.size > MAX_IMPORT_BYTES) throw new Error("That file is too big to be a progress file.");
  const s = await file.text();
  if (s.length > MAX_IMPORT_BYTES) throw new Error("That file is too big to be a progress file.");
  try { return JSON.parse(s); } catch { throw new Error("That file couldn't be read."); }
}

/* -------------------------------------------------------------- badges */
// Original badges and collectible characters. check(p, ev) -> bool
export const BADGES = [
  { id: "first", icon: "🌱", name: "First Sprout", desc: "Answer your first question.", check: (p) => tq(p) >= 1 },
  { id: "q100", icon: "💯", name: "Century Club", desc: "Answer 100 questions.", check: (p) => tq(p) >= 100 },
  { id: "q1000", icon: "🏔️", name: "Summit Seeker", desc: "Answer 1,000 questions.", check: (p) => tq(p) >= 1000 },
  { id: "q5000", icon: "🌌", name: "Galaxy Brain", desc: "Answer 5,000 questions.", check: (p) => tq(p) >= 5000 },
  { id: "streak5", icon: "🔥", name: "On Fire", desc: "Get 5 right in a row.", check: (p, ev) => (ev.streak || 0) >= 5 },
  { id: "streak20", icon: "☄️", name: "Comet Run", desc: "Get 20 right in a row.", check: (p, ev) => (ev.streak || 0) >= 20 },
  { id: "master1", icon: "🥇", name: "First Gold", desc: "Master a skill (Mastery score 100).", check: (p) => mastered(p) >= 1 },
  { id: "master10", icon: "🏅", name: "Gold Rush", desc: "Master 10 skills.", check: (p) => mastered(p) >= 10 },
  { id: "master50", icon: "👑", name: "Crown of Skills", desc: "Master 50 skills.", check: (p) => mastered(p) >= 50 },
  { id: "master200", icon: "🏰", name: "Castle of Knowledge", desc: "Master 200 skills.", check: (p) => mastered(p) >= 200 },
  { id: "day3", icon: "📅", name: "Three in a Row", desc: "Learn 3 days in a row.", check: (p) => streak(p) >= 3 },
  { id: "day7", icon: "🗓️", name: "Week Warrior", desc: "Learn 7 days in a row.", check: (p) => streak(p) >= 7 },
  { id: "day30", icon: "🌙", name: "Moon Cycle", desc: "Learn 30 days in a row.", check: (p) => streak(p) >= 30 },
  { id: "daily1", icon: "☀️", name: "Daily Dabbler", desc: "Finish a daily challenge.", check: (p) => Object.keys(p.daily).length >= 1 },
  { id: "daily10", icon: "🌞", name: "Sunny Ten", desc: "Finish 10 daily challenges.", check: (p) => Object.keys(p.daily).length >= 10 },
  { id: "perfectDaily", icon: "🌟", name: "Perfect Day", desc: "Score 100% on a daily challenge.", check: (p) => Object.values(p.daily).some((d) => d.score === d.total && d.total) },
  { id: "explorer", icon: "🧭", name: "Explorer", desc: "Try a skill in 5 different subjects.", check: (p) => areasTried(p) >= 5 },
  { id: "allsubjects", icon: "🗺️", name: "World Traveller", desc: "Try a skill in every subject.", check: (p) => areasTried(p) >= 10 },
  { id: "scientist", icon: "🔬", name: "Lab Scientist", desc: "Complete 5 simulation challenges.", check: (p) => simDone(p) >= 5 },
  { id: "labmaster", icon: "⚗️", name: "Lab Master", desc: "Complete 30 simulation challenges.", check: (p) => simDone(p) >= 30 },
  { id: "gamer", icon: "🎮", name: "Game On", desc: "Play 5 learning games.", check: (p) => Object.values(p.games).reduce((s, g) => s + g.plays, 0) >= 5 },
  { id: "tester", icon: "📝", name: "Test Taker", desc: "Finish a quiz or test.", check: (p) => p.tests.length >= 1 },
  { id: "ace", icon: "🎯", name: "Bullseye", desc: "Score 100% on a test of 10+ questions.", check: (p) => p.tests.some((t) => t.total >= 10 && t.correct === t.total) },
  { id: "placement", icon: "📍", name: "Know Your Level", desc: "Finish a diagnostic.", check: (p) => Object.keys(p.placement).length >= 1 },
  { id: "flash", icon: "🃏", name: "Card Shark", desc: "Review 50 flashcards.", check: (p) => Object.keys(p.cards).length >= 50 },
  { id: "hour", icon: "⏳", name: "Hour of Power", desc: "Spend an hour learning.", check: (p) => tms(p) >= 3600000 },
  { id: "quest1", icon: "📜", name: "Quest Starter", desc: "Complete a daily quest.", check: (p) => questCount(p) >= 1 },
  { id: "quest25", icon: "🗝️", name: "Quest Keeper", desc: "Complete 25 daily quests.", check: (p) => questCount(p) >= 25 },
  { id: "season1", icon: "🎊", name: "Season Champion", desc: "Finish a monthly seasonal quest.", check: (p) => Object.values(p.quests || {}).some((l) => l.includes("season")) },
  { id: "lvl5", icon: "🚀", name: "Lift-off", desc: "Reach level 5.", check: (p) => playerLevel(p.xp).level >= 5 },
  { id: "lvl10", icon: "🛸", name: "Star Pilot", desc: "Reach level 10.", check: (p) => playerLevel(p.xp).level >= 10 },
  { id: "lvl25", icon: "🪐", name: "Planet Hopper", desc: "Reach level 25.", check: (p) => playerLevel(p.xp).level >= 25 },
];
// Collectible characters (original): unlocked by player level.
export const CRITTERS = [
  ["🐣", "Dot the Chick", 1], ["🐢", "Tally the Turtle", 2], ["🦊", "Fennel the Fox", 3], ["🐙", "Octo the Counter", 4], ["🦉", "Hoot the Thinker", 5],
  ["🐸", "Leap the Frog", 6], ["🐝", "Buzz the Builder", 7], ["🦔", "Prickle the Planner", 8], ["🐬", "Ripple the Dolphin", 9], ["🦁", "Roar the Reader", 10],
  ["🐼", "Bamboo the Calm", 12], ["🦜", "Polly the Polyglot", 14], ["🐉", "Ember the Dragon", 16], ["🦄", "Prism the Unicorn", 18], ["🐳", "Deep the Whale", 20],
  ["🦖", "Rex the Researcher", 23], ["🐧", "Pip the Penguin", 26], ["🦋", "Flutter the Artist", 30], ["🤖", "Byte the Robot", 35], ["🌟", "Nova the Star", 40],
];
const questCount = (p) => Object.values(p.quests || {}).reduce((s, l) => s + l.filter((x) => x !== "season").length, 0);
const tq = (p) => Object.values(p.days).reduce((s, d) => s + d.q, 0);
const tms = (p) => Object.values(p.days).reduce((s, d) => s + d.ms, 0);
const mastered = (p) => Object.values(p.skills).filter((s) => s.s >= 100).length;
const areasTried = (p) => new Set(Object.values(p.skills).map((s) => s.area).filter(Boolean)).size;
const simDone = (p) => Object.values(p.sims).reduce((s, x) => s + x.done.length, 0);
function evaluateBadges(p, ev = {}) {
  const out = [];
  for (const b of BADGES) {
    if (p.badges[b.id]) continue;
    let got = false;
    try { got = b.check(p, ev); } catch {}
    if (got) { p.badges[b.id] = Date.now(); out.push(b); }
  }
  return out;
}
