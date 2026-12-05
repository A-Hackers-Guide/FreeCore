// Flashcard games (Match, Quick fire, Falling words): the pure parts, no DOM and no storage.
// Cards come from FreeBooks' decks (core/decks.js, read-only) or from the built-in sample deck.
// Games never write anything back to a deck, so FreeBooks' review schedule is untouched.
// Tested in tests/flashgames.test.mjs.
//
// Item: { id, term, def }. `term` is the short side of a card (the thing to name), `def` the longer
// side (what describes it). Match pairs them, Quick fire and Falling words show `def` and ask for `term`.

export const SAMPLE_ID = "sample-science";
const card = (id, term, back) => ({ id, type: "def", front: `What is ${term}?`, back });
// Written for FreeCore and consistent with FreeMusic/studymix-sample.js (water cycle and photosynthesis).
export const SAMPLE_DECK = {
  bookId: SAMPLE_ID, title: "Sample: Science basics", author: "FreeCore", count: 14, sample: true,
  cards: [
    card("s1", "evaporation", "The process in which liquid water turns into water vapor."),
    card("s2", "condensation", "The process in which water vapor cools and turns back into tiny liquid droplets."),
    card("s3", "precipitation", "Any water that falls from clouds to the ground, such as rain, snow, sleet or hail."),
    card("s4", "collection", "The final stage of the water cycle, when water flows into streams and rivers or soaks into the soil."),
    card("s5", "transpiration", "The release of water vapor from tiny pores in the leaves of plants."),
    card("s6", "groundwater", "Water stored underground, which can stay there for thousands of years."),
    card("s7", "runoff", "Water that reaches the ground and flows over the surface into streams and rivers."),
    card("s8", "photosynthesis", "The process plants use to turn light energy into chemical energy stored in sugar."),
    card("s9", "chloroplasts", "Small structures inside leaves where photosynthesis happens."),
    card("s10", "chlorophyll", "The green pigment that absorbs red and blue light and reflects green light."),
    card("s11", "stomata", "Tiny pores in a leaf that let carbon dioxide in."),
    card("s12", "xylem", "Tubes that carry water up from the roots of a plant."),
    card("s13", "glucose", "The sugar a plant builds from carbon dioxide and water during photosynthesis."),
    card("s14", "the Calvin cycle", "The second stage of photosynthesis, which uses captured energy to build glucose from carbon dioxide."),
  ],
};

/* ------------------------------------------------------------------ items */
const clip = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; };
const cap = (s) => s.replace(/\p{L}/u, (c) => c.toUpperCase());
const WHAT = /^what\s+(?:is|are)\s+(.+?)\s*\??$/i;
const ARTICLE = /^(?:an?|the)\s+/i;
export const MAX_TERM = 70;

/** Playable items from deck cards (shortest side = term). Duplicates and unusable cards are dropped. */
export function toItems(cards) {
  const out = [], seen = new Set();
  for (const c of Array.isArray(cards) ? cards : []) {
    if (!c) continue;
    const front = String(c.front || "").trim(), back = String(c.back || "").trim();
    if (!front || !back) continue;
    let term, def;
    const w = c.type === "def" ? WHAT.exec(front) : null;
    if (w) { term = cap(w[1].replace(ARTICLE, "").trim()); def = back; }
    else if (front.length <= back.length) { term = front; def = back; }
    else { term = back; def = front; }
    term = clip(term, 200);
    if (!term || term.length > MAX_TERM) continue;
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id: String(c.id || "i" + out.length), term, def: clip(def, 220) });
  }
  return out;
}

/** Fisher-Yates on a copy; `rnd` is () => [0, 1). */
export function shuffled(arr, rnd = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const MIN_ITEMS = 4;
export const canPlay = (items) => Array.isArray(items) && items.length >= MIN_ITEMS;

/** Compares typed answers loosely: case, accents, punctuation, spacing and a leading "the / a / an" don't matter. */
export function norm(s) {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim().replace(ARTICLE, "");
}
export const sameAnswer = (typed, term) => { const a = norm(typed); return a !== "" && a === norm(term); };

/* ----------------------------------------------------------------- Match */
export const MATCH_PENALTY_MS = 2000;
export const matchPairs = (items) => Math.min(8, items.length);

/** Tiles for a Match board: 6 to 8 pairs (fewer only for a deck smaller than that), term and definition tiles mixed. */
export function matchDeal(items, rnd = Math.random, pairs = matchPairs(items)) {
  const n = Math.max(2, Math.min(pairs, items.length, 8));
  const pick = shuffled(items, rnd).slice(0, n);
  const tiles = pick.flatMap((it) => [
    { key: it.id + ":t", pair: it.id, side: "term", text: it.term },
    { key: it.id + ":d", pair: it.id, side: "def", text: it.def },
  ]);
  return { tiles: shuffled(tiles, rnd), pairs: n, sel: null, done: [], misses: 0 };
}
/**
 * Tap a tile. Returns "select" | "unselect" | "match" | "miss" | "ignore" and updates the state.
 * Two tiles of the same kind just move the selection; a term with its own definition is a match;
 * a wrong pair is a miss (counts towards the time penalty) and clears the selection.
 */
export function matchTap(s, key) {
  const t = s.tiles.find((x) => x.key === key);
  if (!t || s.done.includes(t.pair)) return "ignore";
  if (s.sel === key) { s.sel = null; return "unselect"; }
  const cur = s.sel ? s.tiles.find((x) => x.key === s.sel) : null;
  if (!cur || cur.side === t.side) { s.sel = key; return "select"; }
  s.sel = null;
  if (cur.pair === t.pair) { s.done.push(t.pair); return "match"; }
  s.misses++;
  return "miss";
}
export const matchOver = (s) => s.done.length >= s.pairs;
/** Final time in ms: the clock plus a 2 s penalty for every wrong pair. */
export const matchTime = (elapsedMs, misses) => Math.max(0, Math.round(elapsedMs)) + Math.max(0, misses | 0) * MATCH_PENALTY_MS;

/* ------------------------------------------------------------- questions */
/** { prompt, answer, options[], correct } for item `i`: the definition, and up to 4 terms (the right one among distractors). */
export function makeQuestion(items, i, rnd = Math.random, n = 4) {
  const it = items[i];
  const others = shuffled(items.filter((x, j) => j !== i && x.term.toLowerCase() !== it.term.toLowerCase()), rnd).slice(0, Math.max(1, n - 1));
  const options = shuffled([it, ...others], rnd).map((x) => x.term);
  return { id: it.id, prompt: it.def, answer: it.term, options, correct: options.indexOf(it.term) };
}
/** Endless order over the items: each round visits every item once, in a fresh shuffle. */
export function makeDeck(items, rnd = Math.random) {
  let order = [];
  return { next() { if (!order.length) order = shuffled(items.map((_, i) => i), rnd); return order.pop(); } };
}

/* ------------------------------------------------------------- Quick fire */
export const QUICK_SECONDS = 60;
/** x1 for the first three right answers in a row, then x2 at 3 in a row, x3 at 6 ... capped at x5. */
export const multiplier = (streak) => Math.min(5, 1 + Math.floor(Math.max(0, streak) / 3));
export const newQuick = () => ({ score: 0, streak: 0, bestStreak: 0, right: 0, wrong: 0 });
/** Answer one question. Right: 10 points times the multiplier for the current streak, then the streak grows. Wrong: streak resets, no penalty. Returns the points won. */
export function quickAnswer(s, ok) {
  if (!ok) { s.wrong++; s.streak = 0; return 0; }
  const pts = 10 * multiplier(s.streak);
  s.score += pts; s.right++; s.streak++;
  s.bestStreak = Math.max(s.bestStreak, s.streak);
  return pts;
}
export const accuracy = (s) => (s.right + s.wrong ? Math.round((100 * s.right) / (s.right + s.wrong)) : 0);

/* ----------------------------------------------------------- Falling words */
export const FALL_LIVES = 3, FALL_PER_LEVEL = 5, FALL_WRONG_TAP_MS = 1000;
/** How long a definition takes to fall, in ms: 9 s at level 1, 0.9 s quicker per level, never under 3.5 s. */
export const fallMs = (level) => Math.max(3500, 9000 - (Math.max(1, level) - 1) * 900);
export const newFall = () => ({ score: 0, lives: FALL_LIVES, level: 1, right: 0, missed: 0, streak: 0, bestStreak: 0, elapsed: 0, over: false });
export const fallProgress = (s) => Math.min(1, s.elapsed / fallMs(s.level));
/** Advance the clock by dt ms. Returns "falling", or "missed" when the definition reached the bottom (a life is lost). */
export function fallTick(s, dt) {
  if (s.over) return "over";
  s.elapsed += Math.max(0, dt);
  if (s.elapsed < fallMs(s.level)) return "falling";
  s.lives--; s.missed++; s.streak = 0; s.elapsed = 0;
  if (s.lives <= 0) s.over = true;
  return "missed";
}
/** A right answer: 10 points plus up to 10 more for answering early. Levels up every 5 right answers. Returns the points. */
export function fallRight(s) {
  const pts = 10 + Math.round((1 - fallProgress(s)) * 10);
  s.score += pts; s.right++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak); s.elapsed = 0;
  s.level = 1 + Math.floor(s.right / FALL_PER_LEVEL);
  return pts;
}
/** A wrong tap makes the definition drop a second further (no life lost). */
export function fallWrongTap(s) { s.elapsed += FALL_WRONG_TAP_MS; s.streak = 0; }

/* ---------------------------------------------------------- best per deck */
/** Best results per deck and game, kept by the caller as { "match:<deck>": ms, "quick:<deck>": points, "fall:<deck>": points }. */
export function cleanBests(v) {
  const out = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const k of Object.keys(v)) if (/^(match|quick|fall):.{1,300}$/.test(k) && typeof v[k] === "number" && isFinite(v[k]) && v[k] >= 0 && v[k] < 1e9) out[k] = v[k];
  return out;
}
/** Records `value` when it beats the stored best (lower for match times, higher for scores). Returns { bests, newBest, best }. */
export function recordBest(bests, game, deckId, value) {
  const key = `${game}:${deckId}`, prev = bests[key];
  const better = prev == null || (game === "match" ? value < prev : value > prev);
  return { bests: better ? { ...bests, [key]: value } : bests, newBest: better && prev != null, best: better ? value : prev };
}
