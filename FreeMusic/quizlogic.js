// Music quiz rules (pure; tests in tests/round6.test.mjs).
import { normText } from "./libindex.js";

export const CLIP_SEC = 5;
export const CHOICES = 4;

// Songs that can be a question: a title, and (when the length is known) long
// enough for a clip from the middle. Same title + artist counts once.
export function quizPool(tracks) {
  const seen = new Set(), out = [];
  for (const t of tracks) {
    if (!t || !t.title || t.kind === "radio" || t.kind === "podcast" || t.kind === "book" || t.transient) continue;
    if (t.duration && t.duration < 15) continue;
    const k = normText(t.title) + "\u0001" + normText(t.artist);
    if (seen.has(k)) continue;
    seen.add(k); out.push(t);
  }
  return out;
}
// One question: the answer plus wrong options with different titles.
// Prefers wrong options by other artists so it isn't a coin toss between
// two songs with the same name. Avoids answers used in `recent` (ids).
export function makeRound(pool, rng = Math.random, recent = [], n = CHOICES) {
  if (pool.length < 2) return null;
  const avoid = new Set(recent);
  const fresh = pool.filter((t) => !avoid.has(t.id));
  const from = fresh.length ? fresh : pool;
  const answer = from[Math.floor(rng() * from.length)];
  const used = new Set([normText(answer.title)]);
  const others = pool.filter((t) => t !== answer);
  const pick = (list) => {
    const l = list.slice();
    const out = [];
    while (l.length && out.length < n - 1) {
      const t = l.splice(Math.floor(rng() * l.length), 1)[0];
      const k = normText(t.title);
      if (used.has(k)) continue;
      used.add(k); out.push(t);
    }
    return out;
  };
  let wrong = pick(others.filter((t) => normText(t.artist) !== normText(answer.artist)));
  if (wrong.length < n - 1) wrong = wrong.concat(pick(others.filter((t) => !wrong.includes(t))));
  if (!wrong.length) return null;
  const options = [answer, ...wrong.slice(0, n - 1)];
  for (let i = options.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [options[i], options[j]] = [options[j], options[i]]; }
  return { answer, options, correct: options.indexOf(answer) };
}
// Where the clip starts: somewhere between 25 % and 65 % of the song (past
// the intro, before the fade), or 30 s in when the length is unknown.
export function clipStart(duration, rng = Math.random, clip = CLIP_SEC) {
  if (!duration || !isFinite(duration)) return 30;
  if (duration <= clip + 2) return 0;
  const lo = duration * 0.25, hi = Math.max(lo, duration * 0.65 - clip);
  return Math.max(0, Math.min(duration - clip - 1, lo + rng() * (hi - lo)));
}
// Points: 100 for a right answer, up to 50 more for answering quickly
// (within 10 s of the clip starting), and a streak bonus.
export function points(right, ms, streak = 0) {
  if (!right) return 0;
  const speed = Math.round(50 * Math.max(0, 1 - Math.max(0, ms) / 10000));
  return 100 + speed + Math.min(5, streak) * 10;
}
