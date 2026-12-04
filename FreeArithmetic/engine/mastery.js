// Mastery, XP, spaced repetition and placement logic. Pure (no DOM).

/* --------------------------------------------------------- Mastery score */
// A 0-100 score per skill that climbs quickly at first and slowly near the top.
// 90-100 is the "challenge zone": a miss there costs more, and reaching 100
// needs a run of correct answers.
export function nextScore(score, correct, { streak = 0, hinted = false } = {}) {
  score = Math.max(0, Math.min(100, score || 0));
  if (correct) {
    let gain;
    if (score < 50) gain = 10 - Math.floor(score / 10);           // 10..6
    else if (score < 80) gain = 6 - Math.floor((score - 50) / 10); // 6..4
    else if (score < 90) gain = 3;
    else gain = streak >= 2 ? 3 : 2;
    if (hinted) gain = Math.max(1, Math.round(gain / 2));
    return Math.min(100, score + gain);
  }
  let loss;
  if (score < 50) loss = 4;
  else if (score < 80) loss = 6;
  else if (score < 90) loss = 8;
  else loss = 9;
  return Math.max(0, score - loss);
}
// Difficulty level 1..5 that follows the score.
export const levelFor = (score) => Math.max(1, Math.min(5, 1 + Math.floor((score || 0) / 22)));
export const MASTERED = 100;
export const PROFICIENT = 80;
export function band(score, started = true) {
  if (!started) return "new";
  if (score >= 100) return "mastered";
  if (score >= 90) return "challenge";
  if (score >= 80) return "excellent";
  if (score >= 50) return "progress";
  return "started";
}
export const BAND_LABEL = { new: "Not started", started: "Getting started", progress: "Making progress", excellent: "Excellent", challenge: "Challenge zone", mastered: "Mastered" };
// Estimated questions left to master (rough guide shown to learners).
export function questionsToMaster(score) {
  let s = score || 0, n = 0, streak = 0;
  while (s < 100 && n < 200) { s = nextScore(s, true, { streak }); streak++; n++; }
  return n;
}

/* --------------------------------------------------------------- XP */
export function xpFor({ correct, level = 1, streak = 0, timed = false }) {
  if (!correct) return 1; // effort counts a little
  return 8 + level * 2 + Math.min(10, streak) + (timed ? 2 : 0);
}
// Player level: level n needs 50*n*(n+1) total XP.
// Closed form (a loop counting up froze the app on a huge XP from a backup).
export function playerLevel(xp) {
  xp = typeof xp === "number" && isFinite(xp) ? Math.min(Math.max(0, xp), 1e12) : 0;
  let n = Math.max(0, Math.floor(Math.sqrt(xp / 50 + 0.25) - 1.5));
  while (n > 0 && 50 * (n + 1) * n > xp) n--;
  while (50 * (n + 1) * (n + 2) <= xp) n++;
  const base = 50 * n * (n + 1), next = 50 * (n + 1) * (n + 2);
  return { level: n + 1, into: xp - base, need: next - base, pct: (xp - base) / (next - base) };
}

/* ----------------------------------------------------- spaced repetition */
// SM-2 style. quality: 0 (forgot) .. 5 (perfect). card = { ef, iv (days), reps, due (ms) }
export function sm2(card, quality, now = Date.now()) {
  const c = { ef: 2.5, iv: 0, reps: 0, due: now, ...card };
  if (quality < 3) { c.reps = 0; c.iv = 0; c.due = now + 60 * 1000 * 10; } // see again in ~10 minutes
  else {
    c.reps += 1;
    c.iv = c.reps === 1 ? 1 : c.reps === 2 ? 3 : Math.round(c.iv * c.ef);
    c.due = now + c.iv * 86400000;
  }
  c.ef = Math.max(1.3, c.ef + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
  c.last = now;
  return c;
}
export const isDue = (card, now = Date.now()) => !card || (card.due || 0) <= now;

/* ------------------------------------------------------------ placement */
// Adaptive grade finder. state = { lo, hi, cur, asked, right, history }
// Ask 3 questions at a grade: 2+ right -> move up, else move down (binary search on grade index).
export function placementStart(nGrades, startIndex) {
  const cur = Math.max(0, Math.min(nGrades - 1, startIndex));
  return { lo: 0, hi: nGrades - 1, cur, asked: 0, right: 0, history: [], done: false, result: null, best: -1 };
}
export function placementAnswer(st, correct, perGrade = 3) {
  const s = { ...st, history: st.history.concat([{ g: st.cur, ok: !!correct }]) };
  s.asked++; if (correct) s.right++;
  const wrong = s.asked - s.right;
  const decided = s.right >= 2 || wrong >= 2 || s.asked >= perGrade;
  if (!decided) return s;
  const passed = s.right >= 2;
  if (passed) { s.best = Math.max(s.best, s.cur); s.lo = s.cur + 1; } else s.hi = s.cur - 1;
  s.asked = 0; s.right = 0;
  if (s.lo > s.hi || s.history.length >= 30) {
    s.done = true;
    s.result = Math.max(0, s.best);
    s.passedAny = s.best >= 0;
    return s;
  }
  s.cur = passed ? Math.min(s.hi, s.cur + Math.max(1, Math.ceil((s.hi - s.cur) / 2))) : Math.max(s.lo, s.cur - Math.max(1, Math.ceil((s.cur - s.lo) / 2)));
  return s;
}

/* -------------------------------------------------------------- streaks */
export function dayStreak(days, todayKey, addDays) {
  let d = days[todayKey] ? todayKey : addDays(todayKey, -1), n = 0;
  while (days[d]) { n++; d = addDays(d, -1); }
  return n;
}
