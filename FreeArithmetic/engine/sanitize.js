// Cleaning for learner profiles that come from outside this session: the
// suite backup restore (IndexedDB is written as-is) and "I have a progress
// file" imports. Pure (no DOM) so node tests can import it.
//
// A profile is rebuilt field by field: text stays text (an object in a name
// would otherwise become element attributes, and one that can't be turned
// into a string would stop the app from starting), numbers are finite and
// capped (a huge XP used to freeze the level calculation), colours are #hex,
// ids are plain, and lists and maps have size limits. Unknown fields are
// dropped.

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const CTRL = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]+/g;

export const text = (v, max = 200) => (typeof v === "string" ? v.replace(CTRL, " ").replace(/\s+/g, " ").trim().slice(0, max) : typeof v === "number" && isFinite(v) ? String(v).slice(0, max) : "");
export const num = (v, min, max, fallback = 0) => (typeof v === "number" && isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
export const int = (v, min, max, fallback = 0) => Math.round(num(v, min, max, fallback));
export const hexColor = (v, fallback) => (typeof v === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? v : fallback);
export const id = (v, max = 120) => (typeof v === "string" && v.length <= max && /^[\w.:\/+-]+$/.test(v) && !BAD_KEYS.has(v) ? v : null);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const dayKey = (v) => (typeof v === "string" && DAY.test(v) ? v : null);
const TS_MAX = 4102444800000; // year 2100
const ts = (v) => (typeof v === "number" && isFinite(v) ? Math.min(TS_MAX, Math.max(0, v)) : undefined);
const bool = (v, d) => (typeof v === "boolean" ? v : d);
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const ids = (v, max, len = 120) => [...new Set(list(v, max).map((x) => id(x, len)).filter(Boolean))];
// { key: value } with plain keys only, at most `max` entries; fn returns undefined to drop.
function map(v, max, fn, keyOk = (k) => id(k)) {
  const out = {};
  if (!isObj(v)) return out;
  let n = 0;
  for (const k of Object.keys(v)) {
    if (n >= max) break;
    if (!keyOk(k)) continue;
    const x = fn(v[k], k);
    if (x !== undefined) { out[k] = x; n++; }
  }
  return out;
}
// Keep only the given fields when present: spec = { field: cleaner }.
function pick(v, spec) {
  const out = {};
  if (!isObj(v)) return out;
  for (const [k, f] of Object.entries(spec)) if (Object.prototype.hasOwnProperty.call(v, k)) { const x = f(v[k]); if (x !== undefined) out[k] = x; }
  return out;
}
const tsF = (v) => ts(v);
const intF = (max) => (v) => (typeof v === "number" && isFinite(v) ? int(v, 0, max) : undefined);
const numF = (min, max) => (v) => (typeof v === "number" && isFinite(v) ? num(v, min, max) : undefined);
const textF = (max) => (v) => (typeof v === "string" || typeof v === "number" ? text(v, max) : undefined);
const idF = (v) => id(v) || undefined;

export const LIMITS = { name: 40, skills: 6000, cards: 6000, days: 4000, mistakes: 300, tests: 60, assigned: 30, xp: 1e9 };

function cleanSkill(s) {
  if (!isObj(s)) return undefined;
  const n = int(s.n, 0, 1e7), out = { s: num(s.s, 0, 100), b: num(s.b, 0, 100), n, c: int(s.c, 0, n), t: num(s.t, 0, 1e12), streak: int(s.streak, 0, 1e6) };
  const area = id(s.area, 40); if (area) out.area = area;
  const last = ts(s.last); if (last !== undefined) out.last = last;
  const m = ts(s.m); if (m !== undefined) out.m = m;
  if (typeof s.lvl === "number" && isFinite(s.lvl)) out.lvl = int(s.lvl, 1, 10);
  if (isObj(s.rv)) out.rv = { iv: int(s.rv.iv, 0, 365, 1), reps: int(s.rv.reps, 0, 1e4), last: num(s.rv.last, 0, TS_MAX) };
  return out;
}
const cleanCard = (c) => (isObj(c) ? {
  ef: num(c.ef, 1.3, 5, 2.5), iv: num(c.iv, 0, 36500), reps: int(c.reps, 0, 1e5), due: num(c.due, 0, TS_MAX), ...pick(c, { last: tsF, skill: idF, seed: intF(2 ** 32), level: intF(10), area: (v) => id(v, 40) || undefined }),
} : undefined);
const cleanDay = (d) => (isObj(d) ? { ms: num(d.ms, 0, 864e5), q: int(d.q, 0, 1e5), c: int(d.c, 0, int(d.q, 0, 1e5)), xp: int(d.xp, 0, 1e7), skills: ids(d.skills, 300) } : undefined);
const cleanMistake = (m) => {
  const skill = isObj(m) && id(m.skill);
  if (!skill || typeof m.seed !== "number" || !isFinite(m.seed)) return null;
  return { skill, seed: int(m.seed, 0, 2 ** 32), level: int(m.level, 1, 10, 1), at: num(m.at, 0, TS_MAX), given: text(m.given, 80), mode: text(m.mode, 20) };
};
const cleanTest = (t) => {
  if (!isObj(t)) return null;
  const total = int(t.total, 0, 1e4);
  return { mode: text(t.mode, 40), title: text(t.title, 120), correct: int(t.correct, 0, total), total, ms: num(t.ms, 0, 864e5), at: num(t.at, 0, TS_MAX) };
};
// Assignment links are the address of the app's own #/assign page (kept only
// to match a finished assignment; never shown as a link).
export const assignLink = (v) => (typeof v === "string" && v.length <= 2000 && /^https?:\/\/[^\s<>"'`]+#\/assign\?[^\s<>"'`]*$/.test(v) ? v : null);
export const cleanAssigned = (a) => {
  const link = isObj(a) && assignLink(a.link);
  if (!link) return null;
  const out = { link, title: text(a.title, 80) || "Assignment", skills: ids(a.skills, 40, 40), n: int(a.n, 1, 100, 10), at: num(a.at, 0, TS_MAX) };
  const done = ts(a.done); if (done !== undefined) out.done = done;
  if (typeof a.score === "number" && isFinite(a.score)) out.score = int(a.score, 0, 1000);
  return out;
};
const cleanPlacement = (v) => (isObj(v) ? {
  grade: id(v.grade, 10) || "3", correct: int(v.correct, 0, 1e4), total: int(v.total, 0, 1e4), at: num(v.at, 0, TS_MAX),
  strands: list(v.strands, 60).filter(isObj).map((s) => ({ cat: id(s.cat, 80) || "", status: text(s.status, 20), topGrade: id(s.topGrade, 10) || "", asked: int(s.asked, 0, 1e4), correct: int(s.correct, 0, 1e4) })),
} : undefined);

function cleanSettings(s, defaults) {
  const out = { ...defaults };
  if (!isObj(s)) return out;
  for (const [k, d] of Object.entries(defaults)) {
    if (!Object.prototype.hasOwnProperty.call(s, k)) continue;
    const v = s[k];
    if (typeof d === "boolean") out[k] = bool(v, d);
    else if (k === "goal") out[k] = int(v, 1, 500, d);
    else if (typeof d === "number") out[k] = num(v, 0, 1e6, d);
    else if (typeof d === "string") out[k] = typeof v === "string" && /^[\w-]{1,20}$/.test(v) ? v : d;
  }
  return out;
}

function cleanWarm(w) {
  const out = { last: null, streak: 0, best: 0, log: {} };
  if (!isObj(w)) return out;
  out.last = dayKey(w.last); out.streak = int(w.streak, 0, 1e5); out.best = int(w.best, 0, 1e5);
  out.log = map(w.log, 60, (d) => (isObj(d) ? { c: int(d.c, 0, 100), n: int(d.n, 0, 100) } : undefined), dayKey);
  return out;
}

// raw → a clean profile. opts: { defaults (settings), colors, avatars, grades, newId () → id, blank () → profile }
export function cleanProfile(raw, { defaults = {}, colors = ["#0284c7"], avatars = [], grades = [], newId = () => "p" + Date.now().toString(36), blank = () => ({}) } = {}) {
  if (!isObj(raw)) return null;
  const base = blank();
  const av = typeof raw.avatar === "string" && (avatars.includes(raw.avatar) || /^[^\w\s<>&"'`=\/\\]{1,8}$/u.test(raw.avatar)) ? raw.avatar : base.avatar || avatars[0] || "";
  const grade = typeof raw.grade === "string" && (!grades.length || grades.includes(raw.grade)) ? raw.grade : base.grade || "3";
  const p = {
    ...base,
    id: id(raw.id, 40) || newId(),
    name: text(raw.name, LIMITS.name) || "Learner",
    avatar: av,
    color: hexColor(raw.color, base.color || colors[0]),
    grade,
    created: num(raw.created, 0, TS_MAX, Date.now()),
    xp: int(raw.xp, 0, LIMITS.xp),
    skills: map(raw.skills, LIMITS.skills, cleanSkill),
    mistakes: list(raw.mistakes, LIMITS.mistakes).map(cleanMistake).filter(Boolean),
    cards: map(raw.cards, LIMITS.cards, cleanCard, (k) => id(k, 160)),
    days: map(raw.days, LIMITS.days, cleanDay, dayKey),
    daily: map(raw.daily, 2000, (d) => (isObj(d) ? { score: int(d.score, 0, 1e4), total: int(d.total, 0, 1e4), ms: num(d.ms, 0, 864e5) } : undefined), dayKey),
    badges: map(raw.badges, 200, (v) => ts(v)),
    tests: list(raw.tests, LIMITS.tests).map(cleanTest).filter(Boolean),
    placement: map(raw.placement, 40, cleanPlacement, (k) => id(k, 40)),
    assigned: list(raw.assigned, LIMITS.assigned).map(cleanAssigned).filter(Boolean),
    sims: map(raw.sims, 500, (s) => (isObj(s) ? { done: list(s.done, 100).filter((x) => typeof x === "number" && Number.isInteger(x) && x >= 0 && x < 1000), visits: int(s.visits, 0, 1e7) } : undefined)),
    games: map(raw.games, 200, (g) => (isObj(g) ? { plays: int(g.plays, 0, 1e7), best: num(g.best, 0, 1e9) } : undefined)),
    qlog: map(raw.qlog, 60, (d) => map(d, 30, (v) => (typeof v === "number" && isFinite(v) ? num(v, 0, 1e7) : undefined), (k) => /^[a-z]{1,20}$/i.test(k) && !BAD_KEYS.has(k)), dayKey),
    quests: map(raw.quests, 90, (l) => ids(l, 40, 40), (k) => id(k, 20)),
    collection: map(raw.collection, 500, (v) => ts(v)),
    shields: int(raw.shields, 0, 2),
    frozen: [...new Set(list(raw.frozen, 400).filter((d) => dayKey(d)))],
    shieldAward: int(raw.shieldAward, 0, 1e5),
    bestStreak: int(raw.bestStreak, 0, 1e5),
    challenge: map(raw.challenge, 500, (c) => (isObj(c) ? { best: num(c.best, 0, 1e9), plays: int(c.plays, 0, 1e7), at: num(c.at, 0, TS_MAX) } : undefined), (k) => id(k, 160)),
    missed: map(raw.missed, 200, (e) => (isObj(e) && dayKey(e.due) && dayKey(e.last)
      ? { box: int(e.box, 0, 3), due: e.due, streak: int(e.streak, 0, 1), last: e.last, lastRight: dayKey(e.lastRight), misses: int(e.misses, 1, 1e5, 1), level: int(e.level, 1, 5, 1) } : undefined), (k) => id(k, 160)),
    warm: cleanWarm(raw.warm),
    settings: cleanSettings(raw.settings, defaults),
    lastArea: id(raw.lastArea, 40) || base.lastArea || "math",
  };
  if (typeof raw.viewGrade === "string" && (!grades.length || grades.includes(raw.viewGrade))) p.viewGrade = raw.viewGrade;
  return p;
}
// Device-wide settings.
export const cleanApp = (a) => ({ classroom: isObj(a) ? bool(a.classroom, false) : false });
// Profile id list from meta.
export const cleanIds = (v) => ids(v, 50, 40);

// A progress file is read only up to this size (a real one is well under 1 MB).
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
