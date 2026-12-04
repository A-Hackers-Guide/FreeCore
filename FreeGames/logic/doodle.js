// Doodle Pass rules: drawer rotation, word picking, scoring. Pure (no DOM).
import { TIERS, TIER_NAMES } from "./doodle-words.js";

export const DRAW_TIME = 60;          // seconds per drawing
export const LAPS = 2;                // everyone draws twice
export const GUESSER_PTS = 2, DRAWER_PTS = 1, QUICK_BONUS = 1, QUICK_LEFT = 40;

// Drawer order: 0..n-1, repeated LAPS times.
export function turnOrder(players, laps = LAPS) {
  const out = [];
  for (let l = 0; l < laps; l++) for (let p = 0; p < players; p++) out.push(p);
  return out;
}

// Tier for a turn: first lap easy/medium, second lap medium/hard (alternating by player).
export function tierFor(turn, players) {
  const lap = Math.floor(turn / players);
  const alt = turn % 2;
  return lap === 0 ? (alt ? "medium" : "easy") : (alt ? "hard" : "medium");
}

// Pick an unused word from a tier (falls back to any tier when one runs dry).
export function pickWord(rng, tier, used = []) {
  const u = new Set(used);
  let pool = (TIERS[tier] || TIERS.easy).filter((w) => !u.has(w));
  if (!pool.length) pool = TIER_NAMES.flatMap((t) => TIERS[t]).filter((w) => !u.has(w));
  if (!pool.length) pool = TIERS[tier] || TIERS.easy;
  return pool[Math.floor(rng() * pool.length)];
}

// Score one turn. guesser = player index or null (nobody). Returns { scores, gained: [{p, pts}] }.
export function scoreTurn(scores, drawer, guesser, timeLeft = 0) {
  const s = scores.slice();
  const gained = [];
  if (guesser == null || guesser === drawer) return { scores: s, gained };
  s[guesser] += GUESSER_PTS;
  const d = DRAWER_PTS + (timeLeft >= QUICK_LEFT ? QUICK_BONUS : 0);
  s[drawer] += d;
  gained.push({ p: guesser, pts: GUESSER_PTS }, { p: drawer, pts: d });
  return { scores: s, gained };
}

// Indices of the top scorers.
export function leaders(scores) {
  const max = Math.max(...scores);
  return scores.map((v, i) => (v === max ? i : -1)).filter((i) => i >= 0);
}

// "Ana wins!" / "Tie: Ana & Ben" plus a detail line, best first.
export function resultText(scores, names) {
  const top = leaders(scores);
  const title = top.length === 1 ? `${names[top[0]]} wins!` : top.length === 2 ? `Tie: ${names[top[0]]} & ${names[top[1]]}` : `${top.length}-way tie!`;
  const detail = scores.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(([v, i]) => `${names[i]} ${v}`).join(" · ");
  return { title, detail, winner: top.length === 1 ? top[0] : null };
}
