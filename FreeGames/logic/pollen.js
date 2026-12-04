// Pollen — seven-letter word hive. Pure (no DOM).
// A hive = a centre letter + six outer letters, all distinct, taken from one
// "full bloom" word (7 distinct letters). Answers: dictionary words of 4+ letters
// built only from the hive letters (repeats allowed) that contain the centre.
import { WORDS } from "./dict.js";

export const MIN_ANSWERS = 15, MAX_ANSWERS = 60, MIN_LEN = 4;
// S is never a hive letter, so plurals can't pad a puzzle.
const BANNED = /S/;

export const distinct = (w) => [...new Set(w)];
// Every dictionary word with exactly seven distinct letters (and no S).
let bloomCache = null;
export function bloomWords() {
  if (!bloomCache) bloomCache = WORDS.filter((w) => !BANNED.test(w) && new Set(w).size === 7);
  return bloomCache;
}

export function answersFor(centre, letters) {
  const set = new Set(letters);
  return WORDS.filter((w) => w.length >= MIN_LEN && w.includes(centre) && [...w].every((c) => set.has(c)));
}
export const isBloom = (w, letters) => letters.every((c) => w.includes(c));

export function scoreWord(w, letters) {
  const base = w.length === 4 ? 1 : w.length;
  return base + (letters && isBloom(w, letters) ? 7 : 0);
}

// Build a hive from a centre letter and the six others.
export function hiveFrom(centre, outer) {
  const letters = [centre, ...outer];
  const answers = answersFor(centre, letters);
  const max = answers.reduce((a, w) => a + scoreWord(w, letters), 0);
  return { centre, outer: outer.slice(), letters, answers, blooms: answers.filter((w) => isBloom(w, letters)), max };
}

// Generate a hive with ctx.rng. Deterministic for a given rng seed.
export function makeHive(rng, { min = MIN_ANSWERS, max = MAX_ANSWERS } = {}) {
  const pool = bloomWords().slice();
  for (let tries = 0; tries < 400; tries++) {
    const word = pool[rng.int(pool.length)];
    const letters = distinct(word);
    const centres = rng.shuffle(letters.slice());
    for (const c of centres) {
      const ans = answersFor(c, letters);
      if (ans.length >= min && ans.length <= max) {
        const outer = rng.shuffle(letters.filter((x) => x !== c));
        return hiveFrom(c, outer);
      }
    }
  }
  // Fallback (never expected): best available hive.
  const word = pool[0], letters = distinct(word);
  return hiveFrom(letters[0], letters.slice(1));
}

// Check a typed word. Returns { ok, reason?, points?, bloom? }.
export function check(word, hive, found = []) {
  word = String(word || "").toUpperCase();
  if (word.length < MIN_LEN) return { ok: false, reason: "short" };
  const set = new Set(hive.letters);
  if (![...word].every((c) => set.has(c))) return { ok: false, reason: "letters" };
  if (!word.includes(hive.centre)) return { ok: false, reason: "centre" };
  if (found.includes(word)) return { ok: false, reason: "found" };
  if (!hive.answers.includes(word)) return { ok: false, reason: "unknown" };
  return { ok: true, points: scoreWord(word, hive.letters), bloom: isBloom(word, hive.letters) };
}
export const REASONS = { short: "Too short: 4 letters or more", letters: "Only hive letters, please", centre: "Use the centre letter", found: "Already found", unknown: "Not in the word list" };

export const totalScore = (found, letters) => found.reduce((a, w) => a + scoreWord(w, letters), 0);

// Rank ladder by share of the hive's maximum score.
export const RANKS = [
  { name: "Seed", pct: 0 },
  { name: "Sprout", pct: 2 },
  { name: "Leaflet", pct: 5 },
  { name: "Bud", pct: 10 },
  { name: "Blossom", pct: 18 },
  { name: "Bloom", pct: 28 },
  { name: "Meadow", pct: 40 },
  { name: "Busy Bee", pct: 55 },
  { name: "Honeycomb", pct: 72 },
  { name: "Golden Hive", pct: 100 },
];
export const rankPoints = (max) => RANKS.map((r) => Math.ceil((r.pct / 100) * max));
export function rankOf(score, max) {
  const pts = rankPoints(max);
  let i = 0;
  while (i + 1 < RANKS.length && score >= pts[i + 1]) i++;
  return i;
}
