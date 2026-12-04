// Know-It-Owl rules: round picking, option shuffling, scoring and the
// pass-and-play "feather" game. Pure module (no DOM).
import { QUESTIONS, CATEGORIES } from "./owl-questions.js";
export { QUESTIONS, CATEGORIES };

export const SOLO_COUNT = 10;
export const TIME_LIMIT = 15;     // seconds per question
export const MAX_STREAK = 3;      // right answers in a row before the turn passes anyway
export const MAX_ROUNDS = 12;     // feather game ends after this many full rounds

export const byCat = (cat) => QUESTIONS.map((q, i) => (q.cat === cat ? i : -1)).filter((i) => i >= 0);

// n distinct question indices; mixes categories so a round feels varied.
export function pickRound(rng, n = SOLO_COUNT) {
  const cats = rng.shuffle(CATEGORIES.slice());
  const pools = Object.fromEntries(cats.map((c) => [c, rng.shuffle(byCat(c))]));
  const out = [];
  for (let i = 0; out.length < n && i < n * CATEGORIES.length; i++) {
    const p = pools[cats[i % cats.length]];
    if (p.length) out.push(p.pop());
  }
  return out;
}

// Pick an unused question index from a category; `used` is an array of indices (mutated).
export function pickFromCat(rng, cat, used) {
  let pool = byCat(cat).filter((i) => !used.includes(i));
  if (!pool.length) { for (const i of byCat(cat)) { const k = used.indexOf(i); if (k >= 0) used.splice(k, 1); } pool = byCat(cat); }
  const i = rng.pick(pool);
  used.push(i);
  return i;
}

// Display order of the 4 options: order[k] = original option index shown in slot k.
export const shuffleOrder = (rng) => rng.shuffle([0, 1, 2, 3]);
export const correctSlot = (qi, order) => order.indexOf(QUESTIONS[qi].c);

// 100 for a right answer plus up to 100 for speed. Wrong / timed out = 0.
export function scoreAnswer(correct, timeLeft, limit = TIME_LIMIT) {
  if (!correct) return 0;
  const k = Math.max(0, Math.min(1, timeLeft / limit));
  return 100 + Math.round(100 * k);
}

export function soloRating(correct, n = SOLO_COUNT) {
  const k = correct / n;
  return k >= 1 ? "Wise as an owl!" : k >= 0.8 ? "Hoot hoot, brilliant!" : k >= 0.6 ? "Sharp-eyed!" : k >= 0.4 ? "Not bad, fledgling" : "Keep flapping!";
}

/* ---------------------------------------------------------- feather game */
export function newFeatherGame(players) {
  return { players: Array.from({ length: players }, () => ({ feathers: [], points: 0 })), turn: 0, round: 1, streak: 0, winner: null, over: false };
}
export const missingCats = (fg, p = fg.turn) => CATEGORIES.filter((c) => !fg.players[p].feathers.includes(c));

// The wheel only stops on a category the current player still needs.
export function spinTarget(rng, fg) {
  const miss = missingCats(fg);
  return miss.length ? rng.pick(miss) : rng.pick(CATEGORIES);
}

// Apply an answer for the current player. Returns { again, passed, over, winner }.
export function applyAnswer(fg, cat, correct, points = 0) {
  if (fg.over) return { over: true, winner: fg.winner };
  const me = fg.players[fg.turn];
  me.points += points;
  if (correct) {
    if (!me.feathers.includes(cat)) me.feathers.push(cat);
    fg.streak++;
    if (me.feathers.length >= CATEGORIES.length) { fg.over = true; fg.winner = fg.turn; return { over: true, winner: fg.turn }; }
    if (fg.streak < MAX_STREAK) return { again: true };
  }
  return passTurn(fg);
}
function passTurn(fg) {
  fg.streak = 0;
  fg.turn = (fg.turn + 1) % fg.players.length;
  if (fg.turn === 0) {
    fg.round++;
    if (fg.round > MAX_ROUNDS) { fg.over = true; fg.winner = leader(fg); return { passed: true, over: true, winner: fg.winner }; }
  }
  return { passed: true };
}
// Most feathers, then most points, then earliest seat.
export function leader(fg) {
  let best = 0;
  fg.players.forEach((p, i) => {
    const b = fg.players[best];
    if (p.feathers.length > b.feathers.length || (p.feathers.length === b.feathers.length && p.points > b.points)) best = i;
  });
  return best;
}
export function standings(fg) {
  return fg.players.map((p, i) => ({ i, f: p.feathers.length, pts: p.points })).sort((a, b) => b.f - a.f || b.pts - a.pts || a.i - b.i);
}
