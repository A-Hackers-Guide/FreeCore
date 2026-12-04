// Progress report for one learner (parents & teachers, printable). Pure: no DOM, no
// storage, so node tests can check it. Everything comes from the learner's profile,
// which never leaves the device.
//   buildReport(profile, { getSkill, categoriesFor, today, now }) -> {
//     time, mastered, review, recommendations, areas }
import { reviewQueue } from "./motivate.js";
import { addDays, todayKey } from "./rng.js";

const DAY = 86400000;

// Time spent: all time, last 7 and 30 days, active days and by subject (from skill time).
export function timeSummary(p, today = todayKey()) {
  const days = p.days || {};
  const sumSince = (n) => { let ms = 0, q = 0; for (let i = 0; i < n; i++) { const d = days[addDays(today, -i)]; if (d) { ms += d.ms || 0; q += d.q || 0; } } return { ms, q }; };
  let total = 0, active = 0;
  for (const d of Object.values(days)) { total += d.ms || 0; if ((d.q || 0) > 0 || (d.ms || 0) > 0) active++; }
  const byArea = {};
  for (const st of Object.values(p.skills || {})) { const a = st.area || "math"; byArea[a] = (byArea[a] || 0) + (st.t || 0); }
  const week = sumSince(7), month = sumSince(30);
  return { total, week: week.ms, weekQ: week.q, month: month.ms, monthQ: month.q, activeDays: active, perActiveDay: active ? Math.round(total / active) : 0, byArea };
}

// Mastered skills (Mastery score 100), newest first, grouped by subject.
export function masteredSkills(p, getSkill = () => null) {
  const list = Object.entries(p.skills || {}).filter(([, st]) => (st.s || 0) >= 100)
    .map(([id, st]) => { const sk = getSkill(id); return { id, name: sk ? sk.name : id, area: (sk && sk.area) || st.area || "math", grade: sk ? sk.grade : "", code: sk ? sk.code : "", at: st.m || st.last || 0 }; })
    .sort((a, b) => b.at - a.at || a.name.localeCompare(b.name));
  const byArea = {};
  for (const m of list) (byArea[m.area] ||= []).push(m);
  return { list, byArea, count: list.length };
}

// Short, plain-language suggestions a parent or teacher can act on.
export function recommendations(p, { getSkill = () => null, categoriesFor = () => [], now = Date.now(), today = todayKey(), limit = 8 } = {}) {
  const out = [];
  const name = (id) => (getSkill(id) || {}).name || id;
  const seen = new Set();
  const add = (kind, text, skill) => { if (skill && seen.has(skill)) return; if (skill) seen.add(skill); out.push({ kind, text, skill: skill || null }); };
  const entries = Object.entries(p.skills || {});
  // 1. Struggling: low accuracy after a fair number of tries.
  entries.filter(([, s]) => (s.n || 0) >= 5 && s.c / s.n < 0.6 && (s.s || 0) < 80)
    .sort((a, b) => a[1].c / a[1].n - b[1].c / b[1].n).slice(0, 3)
    .forEach(([id, s]) => add("support", `Work through the lesson for **${name(id)}** together, then practise a few questions (${Math.round((s.c / s.n) * 100)}% right so far).`, id));
  // 2. Review queue: falling or due skills.
  reviewQueue(p.skills, now, { limit: 3 }).forEach((r) => add("review", r.reason === "dropped"
    ? `Refresh **${name(r.id)}**: its Mastery score has dropped ${r.drop} points from its best.`
    : `Review **${name(r.id)}**: it is due for a refresher to keep it strong.`, r.id));
  // 3. Close to mastery.
  entries.filter(([, s]) => (s.s || 0) >= 80 && (s.s || 0) < 100).sort((a, b) => b[1].s - a[1].s).slice(0, 2)
    .forEach(([id, s]) => add("finish", `Finish **${name(id)}**: Mastery score ${s.s}, only ${100 - s.s} to go.`, id));
  // 4. Next new skill in the units the learner already works in.
  const grade = p.viewGrade || p.grade || "3";
  const areas = [...new Set(entries.map(([, s]) => s.area).filter(Boolean))];
  if (!areas.length) areas.push(p.lastArea || "math");
  for (const a of areas.slice(0, 3)) {
    for (const c of categoriesFor(a, grade)) {
      const started = c.skills.some((s) => p.skills[s.id]);
      const next = c.skills.find((s) => !p.skills[s.id]);
      if (started && next) { add("next", `Try the next skill in ${c.name}: **${next.name}**.`, next.id); break; }
    }
  }
  // 5. Habits: regular short practice.
  const t = timeSummary(p, today);
  if (!t.activeDays) add("habit", "Start with a placement test in one subject to find the right level, then aim for 10 to 15 minutes a day.");
  else if (t.week < 30 * 60000) add("habit", "Short, regular practice works best: try 10 to 15 minutes on most days this week.");
  if (!Object.keys(p.placement || {}).length && t.activeDays) add("habit", "Take a placement test to check the working level in each subject.");
  return out.slice(0, limit);
}

// The whole report. getSkill / categoriesFor come from engine/curriculum.js.
export function buildReport(p, { getSkill = () => null, categoriesFor = () => [], now = Date.now(), today = todayKey() } = {}) {
  const review = reviewQueue(p.skills || {}, now, { limit: 20 }).map((r) => {
    const sk = getSkill(r.id), st = p.skills[r.id] || {};
    return { ...r, name: sk ? sk.name : r.id, area: (sk && sk.area) || st.area || "math", score: st.s || 0, best: Math.max(st.b || 0, st.s || 0), last: st.last || 0, daysAgo: st.last ? Math.floor((now - st.last) / DAY) : null };
  });
  return {
    time: timeSummary(p, today),
    mastered: masteredSkills(p, getSkill),
    review,
    recommendations: recommendations(p, { getSkill, categoriesFor, now, today }),
  };
}
