import { pickKeySentence } from "./studymix-logic.js";
// Study Mix, the planning parts (no DOM, no audio): the session playlist (order / interleave /
// shuffle), the Pomodoro phase clock, "study without knowing" settings, spaced repetition of key
// sentences, and saved sessions. Tested in FreeMusic/tests/studyplay.test.mjs.

/* ------------------------------------------------------------ ordering */
/** Small seeded generator (mulberry32): the same seed always gives the same shuffle. */
export function makeRng(seed = 1) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const ORDER_MODES = [["order", "In order"], ["interleave", "Interleave books"], ["shuffle", "Shuffle"]];
/**
 * Order session items [{ bookId, ch, ... }] for playing.
 *  order      the list as built
 *  interleave one chapter from each book in turn (books in order of first appearance, each book's chapters in listed order)
 *  shuffle    Fisher-Yates with a seeded generator
 * Returns a new array; the input is not changed.
 */
export function orderItems(items, mode = "order", seed = 1) {
  const list = items.slice();
  if (mode === "interleave") {
    const groups = new Map();
    for (const it of list) { if (!groups.has(it.bookId)) groups.set(it.bookId, []); groups.get(it.bookId).push(it); }
    const gs = [...groups.values()], out = [];
    for (let round = 0; out.length < list.length; round++) for (const g of gs) if (round < g.length) out.push(g[round]);
    return out;
  }
  if (mode === "shuffle") {
    const rnd = makeRng(seed);
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  }
  return list;
}
export const itemKey = (it) => it.bookId + "#" + it.ch;
/** Add items that are not already in the list (same book + chapter). Returns the new list. */
export function addItems(list, items) { const have = new Set(list.map(itemKey)); return [...list, ...items.filter((it) => { const k = itemKey(it); if (have.has(k)) return false; have.add(k); return true; })]; }
/** Move the item at `from` to `to` (clamped). */
export function moveItem(list, from, to) {
  const out = list.slice();
  if (from < 0 || from >= out.length) return out;
  to = Math.max(0, Math.min(out.length - 1, to));
  const [x] = out.splice(from, 1); out.splice(to, 0, x);
  return out;
}
export const removeItem = (list, at) => list.filter((_, i) => i !== at);

/* ------------------------------------------------------------ Pomodoro */
export const POMO_DEFAULT = { on: false, readMin: 25, breakMin: 5 };
export const POMO_READ_OPTIONS = [15, 25, 30, 45, 50], POMO_BREAK_OPTIONS = [3, 5, 10, 15];
/** A song that runs over the break by more than this is cut. */
export const POMO_BREAK_SLACK_MS = 90000;
const readMs = (c) => Math.max(1000, (+c.readMin || 25) * 60000), breakMs = (c) => Math.max(1000, (+c.breakMin || 5) * 60000);
export const pomoNew = () => ({ phase: "read", ms: 0, cycles: 0 });
/** `dt` ms of the current phase have passed. Returns the new state plus `due` (reading time is up: a song break should start). */
export function pomoTick(st, dt, cfg) {
  const ms = st.ms + Math.max(0, dt);
  return { ...st, ms, due: st.phase === "read" && ms >= readMs(cfg) };
}
export const pomoToBreak = (st) => ({ phase: "break", ms: 0, cycles: st.cycles });
export const pomoToRead = (st) => ({ phase: "read", ms: 0, cycles: st.cycles + 1 });
/** Milliseconds left in the current phase (0 when over). */
export const pomoLeft = (st, cfg) => Math.max(0, (st.phase === "read" ? readMs(cfg) : breakMs(cfg)) - st.ms);
/** In a break, at the end of a song: have the break minutes passed? (Songs play until they have.) */
export const pomoBreakOver = (st, cfg) => st.phase === "break" && st.ms >= breakMs(cfg);
/** In a break: has a long song run so far past the break that it should be cut? */
export const pomoBreakCut = (st, cfg) => st.phase === "break" && st.ms >= breakMs(cfg) + POMO_BREAK_SLACK_MS;
export const fmtClock = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

/* -------------------------------------------- study without knowing */
export const MODES = [["focus", "Focus"], ["drift", "Study without knowing"]];
export const DRIFT = { ratio: 0.35, gap: 1.5, speedFactor: 0.9, musicVol: 0.8 };
/**
 * The settings in force for a mode, from the saved prefs.
 *  focus  the prefs as they are
 *  drift  the music at normal volume, the voice at 35% of the music level, ducking off, a slightly slower voice with
 *         1.5 s between sentences, key sentences repeated later. Nothing is written to the prefs.
 */
export function effective(mode, p) {
  if (mode === "drift") {
    const musicVol = Number.isFinite(+p.driftVol) && p.driftVol != null ? +p.driftVol : DRIFT.musicVol;
    return { mode, bed: p.driftBed || "drift", musicVol, voiceVol: +(musicVol * DRIFT.ratio).toFixed(4), duck: "off",
      speed: Math.max(0.6, Math.round((p.speed || 1) * DRIFT.speedFactor * 100) / 100), gap: DRIFT.gap, repeat: true };
  }
  return { mode: "focus", bed: p.bed, musicVol: p.musicVol, voiceVol: p.voiceVol, duck: p.duck, speed: p.speed, gap: 0, repeat: false };
}

/* ------------------------------------------- spaced repetition (drift) */
/**
 * Every `every` sentences read, one key sentence from that stretch is queued to come back `delay` sentences later,
 * once. `count` is the number of sentences read in the session so far.
 *   note(segs, index, count)  call for each sentence as it starts; queues a key sentence when `count` is a multiple of `every`
 *   take(count)               the next queued sentence that is due (removed from the queue), or null
 *   flush()                   everything still waiting, in order (the session is ending)
 */
export function makeRepeater({ every = 12, delay = 30 } = {}) {
  const queue = [], seen = new Set();
  return {
    note(segs, index, count) {
      if (count <= 0 || count % every !== 0) return null;
      const pick = pickKeySentence(segs, Math.max(0, index - every + 1), index - 1);
      if (!pick || seen.has(pick.text)) return null;
      seen.add(pick.text);
      const item = { text: pick.text, due: count + delay };
      queue.push(item);
      return item;
    },
    take(count) { const k = queue.findIndex((x) => x.due <= count); return k < 0 ? null : queue.splice(k, 1)[0].text; },
    flush() { return queue.splice(0).map((x) => x.text); },
    get pending() { return queue.map((x) => ({ ...x })); },
  };
}

/* ------------------------------------------------------------ sessions */
// Saved under one key of a store-like { get, set }: [{ id, name, items, order, seed, queue, cursor, seg, opts, updated }]
// items = the list as built; queue = items in playing order (fixed when the session starts, so a resume plays the same order).
const KEY = "studymixSessions", MAX = 40;
export function loadSessions(store) {
  const v = store.get(KEY, []);
  return (Array.isArray(v) ? v : []).filter((s) => s && typeof s.id === "string" && Array.isArray(s.items)).sort((a, b) => (b.updated || 0) - (a.updated || 0));
}
export function saveSession(store, s, now = Date.now()) {
  const all = loadSessions(store).filter((x) => x.id !== s.id);
  const rec = { ...s, updated: now };
  all.unshift(rec);
  store.set(KEY, all.slice(0, MAX));
  return rec;
}
export function deleteSession(store, id) { store.set(KEY, loadSessions(store).filter((x) => x.id !== id)); }
export const newSessionId = (now = Date.now()) => "s" + now.toString(36) + Math.floor(Math.random() * 1296).toString(36);
/** One line for the list: "5 chapters · 2 books · interleave". */
export function describeSession(s) {
  const books = new Set(s.items.map((i) => i.bookId)).size;
  const mode = (ORDER_MODES.find((m) => m[0] === s.order) || [0, "In order"])[1].toLowerCase();
  return `${s.items.length} chapter${s.items.length === 1 ? "" : "s"} · ${books} book${books === 1 ? "" : "s"} · ${mode}`;
}
