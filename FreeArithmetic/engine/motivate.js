// Motivation logic: skill review queue (spaced repetition on falling mastery),
// streak shields, the mastery collection (stickers and avatars unlocked by
// mastering skills) and challenge-mode scoring. Pure (no DOM) so node tests can use it.
// Every state lives in the learner's profile on this device only.

export const DAY = 86400000;

/* ------------------------------------------------------------ review queue */
// A skill's review interval in days. It starts from the Mastery score and grows each
// time a review goes well (afterReview). st = profile.skills[id].
export function reviewInterval(st) {
  if (st && st.rv && st.rv.iv > 0) return st.rv.iv;
  const s = (st && st.s) || 0;
  return s >= 100 ? 7 : s >= 80 ? 4 : 2;
}
// How fresh the skill is in memory, 1 just after practice, 0.5 when a review is due,
// falling towards 0 afterwards (half-life = the review interval).
export function freshness(st, now = Date.now()) {
  if (!st || !st.last) return 0;
  const days = Math.max(0, now - st.last) / DAY;
  return Math.pow(0.5, days / reviewInterval(st));
}
// Skills to review, most urgent first. A skill qualifies once it has been practised a
// little (n >= 3 and best score >= minScore) and EITHER its Mastery score has fallen
// 10+ points below its best ("dropped") OR its review interval has passed ("due").
export function reviewQueue(skills, now = Date.now(), { limit = 20, minScore = 40 } = {}) {
  const out = [];
  for (const [id, st] of Object.entries(skills || {})) {
    if (!st || (st.n || 0) < 3) continue;
    const best = Math.max(st.b || 0, st.s || 0);
    if (best < minScore) continue;
    const drop = best - (st.s || 0);
    const iv = reviewInterval(st);
    const dueAt = (st.last || 0) + iv * DAY;
    const overdue = (now - dueAt) / DAY;
    if (drop >= 10) out.push({ id, reason: "dropped", drop, overdue, priority: 100 + drop + Math.max(0, overdue) / iv });
    else if (overdue >= 0) out.push({ id, reason: "due", drop, overdue, priority: 1 + overdue / iv });
  }
  out.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
  return out.slice(0, limit);
}
// New review schedule after a review round on one skill: 80%+ right doubles-ish the
// interval (capped at 120 days), otherwise it goes back to 1 day.
export function afterReview(st, correct, total, now = Date.now()) {
  const prev = (st && st.rv) || {};
  const iv0 = reviewInterval(st);
  const good = total > 0 && correct / total >= 0.8;
  const reps = good ? (prev.reps || 0) + 1 : 0;
  const iv = good ? Math.min(120, Math.max(iv0 + 1, Math.round(iv0 * 2.2))) : 1;
  return { iv, reps, last: now };
}

/* ----------------------------------------------------------------- streaks */
// A day counts towards the streak when the learner met a (small) goal that day, did
// the daily challenge, or a streak shield covered it.
export function activeDays(days, daily, goal, frozen = []) {
  const need = Math.max(1, Math.min(goal || 20, 10));
  const act = new Set(frozen || []);
  for (const [k, v] of Object.entries(days || {})) if ((v && v.q) >= need) act.add(k);
  for (const k of Object.keys(daily || {})) act.add(k);
  return act;
}
export function streakFrom(active, today, addDays) {
  let d = active.has(today) ? today : addDays(today, -1), n = 0;
  while (active.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
// Streak shields: one is earned for every 7 days of streak (hold at most 2). If exactly
// yesterday was missed and the day before was active, a shield covers yesterday so the
// streak survives. Returns the new { shields, frozen, used }.
export function applyShield(active, today, shields, frozen, addDays) {
  const y = addDays(today, -1), yy = addDays(today, -2);
  const fz = (frozen || []).slice();
  if (shields > 0 && !active.has(y) && active.has(yy)) {
    fz.push(y);
    return { shields: shields - 1, frozen: fz.slice(-30), used: y };
  }
  return { shields, frozen: fz, used: null };
}
export const MAX_SHIELDS = 2;
// Shields to add now that the streak is `streak` (lastAward = the streak value at which
// a shield was last given, so the same week is never paid twice).
export function shieldsEarned(streak, lastAward = 0) {
  if (streak < lastAward) lastAward = 0;
  return Math.max(0, Math.floor(streak / 7) - Math.floor(lastAward / 7));
}

/* -------------------------------------------------------- mastery collection */
// Original stickers. Area stickers unlock at 1, 5, 15 and 40 skills mastered in that
// subject; star stickers at 3, 25, 100 and 250 skills mastered overall. Every unlocked
// sticker can also be worn as the learner's avatar.
const AREA_SETS = {
  math: [["🔢", "Number Seed"], ["📐", "Angle Ace"], ["🧮", "Abacus Ace"], ["♾️", "Infinity Loop"]],
  science: [["🧫", "Petri Pal"], ["🔭", "Star Gazer"], ["🧲", "Field Finder"], ["🧬", "Helix Hero"]],
  ela: [["✏️", "Pencil Pro"], ["📖", "Page Turner"], ["🪶", "Quill Keeper"], ["📜", "Story Sage"]],
  social: [["🧭", "Compass Kid"], ["🗺️", "Map Maker"], ["🏛️", "Column Keeper"], ["🌐", "Globe Trotter"]],
  languages: [["💬", "First Words"], ["🗣️", "Chatterbox"], ["🌏", "Bridge Builder"], ["🎎", "Culture Keeper"]],
  cs: [["💾", "Bit Buddy"], ["🖥️", "Screen Sprite"], ["🤖", "Loop Bot"], ["🛰️", "Signal Satellite"]],
  arts: [["🖍️", "Crayon Cub"], ["🎵", "Note Spark"], ["🎨", "Palette Pro"], ["🎻", "Strings Star"]],
  health: [["🥕", "Crunch Cub"], ["🏃", "Move Maker"], ["🧘", "Calm Keeper"], ["🫀", "Heart Hero"]],
  finlit: [["🪙", "Coin Counter"], ["🐷", "Piggy Planner"], ["📈", "Growth Guru"], ["🏦", "Vault Keeper"]],
  study: [["⌨️", "Key Tapper"], ["🗂️", "Folder Fox"], ["⏰", "Time Tamer"], ["🎓", "Cap Collector"]],
};
export const AREA_TIERS = [1, 5, 15, 40];
export const TOTAL_TIERS = [[3, "🌟", "Rising Star"], [25, "🏵️", "Rosette"], [100, "💎", "Gem of Grit"], [250, "🐉", "Wise Dragon"]];
export const COLLECTION = [
  ...Object.entries(AREA_SETS).flatMap(([area, list]) => list.map(([icon, name], i) => ({ id: `${area}-${i + 1}`, icon, name, area, need: AREA_TIERS[i] }))),
  ...TOTAL_TIERS.map(([need, icon, name], i) => ({ id: `all-${i + 1}`, icon, name, area: null, need })),
];
export function masteryCounts(skills) {
  const byArea = {};
  let total = 0;
  for (const st of Object.values(skills || {})) {
    if (!st || (st.s || 0) < 100) continue;
    total++;
    if (st.area) byArea[st.area] = (byArea[st.area] || 0) + 1;
  }
  return { total, byArea };
}
export function collectionStatus(skills) {
  const c = masteryCounts(skills);
  return COLLECTION.map((it) => {
    const have = it.area ? c.byArea[it.area] || 0 : c.total;
    return { ...it, have, unlocked: have >= it.need };
  });
}
// Items unlocked now that are not yet in `owned` ({ id: timestamp }).
export function newUnlocks(owned, skills) {
  return collectionStatus(skills).filter((it) => it.unlocked && !(owned && owned[it.id]));
}

/* ----------------------------------------------------------- challenge mode */
// A 90-second timed round. Every answer moves the round state on:
//   correct: points = 10 x level x combo, where combo = 1 + floor(inRow / 3) (max 4);
//            every 3 in a row raises the level (max 5).
//   wrong:   the run of correct answers resets and the level drops by one (min 1).
export const CHALLENGE_MS = 90000;
export function challengeStart(level = 1) {
  return { level: Math.max(1, Math.min(5, Math.round(level) || 1)), inRow: 0, combo: 1, score: 0, correct: 0, answered: 0, best: 0 };
}
export function challengeStep(s, correct) {
  const n = { ...s, answered: s.answered + 1 };
  if (correct) {
    n.correct++;
    n.score += 10 * n.level * n.combo;
    n.inRow++;
    n.best = Math.max(n.best, n.inRow);
    if (n.inRow % 3 === 0) n.level = Math.min(5, n.level + 1);
    n.combo = Math.min(4, 1 + Math.floor(n.inRow / 3));
  } else {
    n.inRow = 0;
    n.combo = 1;
    n.level = Math.max(1, n.level - 1);
  }
  return n;
}
export const challengeKey = (area, grade, cat) => [area, grade, cat || "all"].join("|");
