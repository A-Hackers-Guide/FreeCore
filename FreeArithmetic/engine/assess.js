// Assessment logic: adaptive placement test (grade + strand results), unit certificates and
// parents' skill plans. Pure ES module (no DOM) so node tests can import it.

/* ------------------------------------------------------------ placement */
// A staircase over grade indices 0..n-1. Each correct answer moves up by `step` grades, each wrong
// answer moves down; the step halves (min 1) every time the direction reverses. Questions rotate
// through the strands (categories) available at the current grade so the report can say which
// strands are strong. The test stops after maxQ questions, or earlier once it has settled
// (4 reversals at step 1), and never before minQ questions.
export function placementInit(nGrades, startIdx, { maxQ = 16, minQ = 8 } = {}) {
  const n = Math.max(1, nGrades | 0);
  const cur = Math.max(0, Math.min(n - 1, startIdx | 0));
  return { n, cur, step: Math.max(1, Math.round(n / 4)), dir: 0, reversals: [], items: [], maxQ, minQ, done: false };
}

// Pick the strand for the next question: the category asked least often so far (ties: list order).
export function placementPickCategory(st, catIds) {
  if (!catIds || !catIds.length) return null;
  const count = (c) => st.items.filter((x) => x.cat === c).length;
  let best = catIds[0], bc = Infinity;
  for (const c of catIds) { const k = count(c); if (k < bc) { bc = k; best = c; } }
  return best;
}

export function placementAnswer(st, ok, cat = null) {
  if (st.done) return st;
  const s = { ...st, items: st.items.concat([{ g: st.cur, ok: !!ok, cat }]), reversals: st.reversals.slice() };
  const dir = ok ? 1 : -1;
  if (s.dir && dir !== s.dir) { s.reversals.push(st.cur); s.step = Math.max(1, Math.floor(s.step / 2)); }
  s.dir = dir;
  // At the top (or bottom) grade a correct (wrong) answer cannot move further: count it as a reversal
  // so the test can settle instead of running to maxQ.
  const next = st.cur + dir * s.step;
  if (next > s.n - 1 || next < 0) s.reversals.push(st.cur);
  s.cur = Math.max(0, Math.min(s.n - 1, next));
  const settled = s.reversals.length >= 4 && s.step === 1;
  if (s.items.length >= s.maxQ || (settled && s.items.length >= s.minQ)) s.done = true;
  return s;
}

// Final estimate: the highest grade g where the learner answered at least 60% of questions at or
// below g correctly AND got at least one question at g (or above) right. Falls back to the lowest grade.
export function placementResult(st) {
  const items = st.items;
  let grade = -1;
  for (let g = 0; g < st.n; g++) {
    const atOrBelow = items.filter((x) => x.g <= g);
    const hitAbove = items.some((x) => x.g >= g && x.ok);
    if (!atOrBelow.length || !hitAbove) continue;
    const acc = atOrBelow.filter((x) => x.ok).length / atOrBelow.length;
    if (acc >= 0.6) grade = g;
  }
  const passedAny = items.some((x) => x.ok);
  const gradeIdx = Math.max(0, grade);
  // Strands: highest grade answered correctly; "needs work" if any miss at or below the overall grade.
  const cats = [...new Set(items.map((x) => x.cat).filter(Boolean))];
  const strands = cats.map((cat) => {
    const xs = items.filter((x) => x.cat === cat);
    const right = xs.filter((x) => x.ok);
    const top = right.length ? Math.max(...right.map((x) => x.g)) : -1;
    const missLow = xs.some((x) => !x.ok && x.g <= gradeIdx);
    const status = top > gradeIdx ? "strong" : missLow || top < 0 ? "work" : "ok";
    return { cat, asked: xs.length, correct: right.length, top, status };
  });
  const order = { work: 0, ok: 1, strong: 2 };
  strands.sort((a, b) => order[a.status] - order[b.status] || a.top - b.top);
  return { gradeIdx, passedAny, correct: items.filter((x) => x.ok).length, total: items.length, strands };
}

/* ---------------------------------------------------------- certificates */
// cats: categoriesFor(area, grade) -> [{ id, name, letter, skills: [...] }]
// st(id) -> { s, last } | null. A unit earns a "mastery" certificate when every skill has a Mastery
// score of 100, a "proficiency" certificate when every skill is at 80 or more.
export function unitStatus(cats, st) {
  return cats.map((c) => {
    const sc = c.skills.map((s) => (st(s.id) || {}).s || 0);
    const lasts = c.skills.map((s) => (st(s.id) || {}).last || 0);
    const total = c.skills.length;
    const mastered = sc.filter((x) => x >= 100).length, proficient = sc.filter((x) => x >= 80).length;
    const level = total && mastered === total ? "mastery" : total && proficient === total ? "proficiency" : null;
    return { cat: c, total, mastered, proficient, level, at: level ? Math.max(0, ...lasts) : 0, pct: total ? Math.round((sc.reduce((a, x) => a + Math.min(100, x), 0) / total)) : 0 };
  });
}
// Stable, short certificate number from learner id + unit, for the printed sheet.
export function certificateCode(profileId, area, grade, cat) {
  let h = 2166136261 >>> 0;
  for (const ch of `${profileId}|${area}|${grade}|${cat}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return "FA-" + h.toString(36).toUpperCase().padStart(7, "0").slice(-7);
}

/* ------------------------------------------------------------ skill plan */
// areas: [{ id, grade, nextGrade, cats, nextCats }] — cats for the learner's working grade in that
// subject (placement result, else profile grade) and for the grade after it.
// st(id) -> { s, n, c, last } | null. Returns lists of skills plus a day-by-day week plan.
const DAY = 86400000;
export function skillPlan({ areas, st, allSkills = [], now = Date.now(), perDay = 3, days = 5 }) {
  const fix = [], review = [], next = [], stretch = [];
  const seen = new Set();
  const add = (list, sk, why, max) => { if (list.length >= max || seen.has(sk.id)) return; seen.add(sk.id); list.push({ skill: sk, why }); };
  // 1. Fix first: practised a few times, under 70% right, not yet proficient.
  const tried = allSkills.map((sk) => ({ sk, x: st(sk.id) })).filter((o) => o.x && o.x.n >= 3 && (o.x.s || 0) < 80 && o.x.c / o.x.n < 0.7);
  tried.sort((a, b) => a.x.c / a.x.n - b.x.c / b.x.n);
  for (const o of tried) add(fix, o.sk, `${Math.round((o.x.c / o.x.n) * 100)}% right over ${o.x.n} questions`, 6);
  // 2. Next up: first not-yet-proficient skill of each unit at the working grade (skills are in teaching order).
  for (const a of areas) {
    let k = 0;
    for (const c of a.cats) {
      const sk = c.skills.find((s) => ((st(s.id) || {}).s || 0) < 80);
      if (sk && k < 3) { add(next, sk, `next in ${c.name}`, 12); k++; }
    }
  }
  // 3. Review: proficient skills not practised for 3+ weeks (spaced review keeps them fresh).
  const stale = allSkills.map((sk) => ({ sk, x: st(sk.id) })).filter((o) => o.x && (o.x.s || 0) >= 80 && o.x.last && now - o.x.last > 21 * DAY);
  stale.sort((a, b) => a.x.last - b.x.last);
  for (const o of stale) add(review, o.sk, `last practised ${Math.round((now - o.x.last) / DAY)} days ago`, 6);
  // 4. Stretch: when 80% of the working grade's skills are proficient, preview the next grade.
  for (const a of areas) {
    const all = a.cats.flatMap((c) => c.skills);
    if (!all.length || !a.nextCats || !a.nextCats.length) continue;
    const prof = all.filter((s) => ((st(s.id) || {}).s || 0) >= 80).length / all.length;
    if (prof < 0.8) continue;
    for (const c of a.nextCats.slice(0, 2)) if (c.skills[0]) add(stretch, c.skills[0], `ready for the next grade (${Math.round(prof * 100)}% of this grade proficient)`, 4);
  }
  // Week plan: interleave the lists so each day mixes fixing, new learning and review.
  const queues = [fix.slice(), next.slice(), review.slice(), stretch.slice()];
  const week = Array.from({ length: days }, () => []);
  let qi = 0, guard = 0;
  for (let d = 0; d < days; d++) {
    while (week[d].length < perDay && queues.some((q) => q.length) && guard++ < 500) {
      const q = queues[qi % queues.length]; qi++;
      if (q.length) week[d].push(q.shift());
    }
  }
  return { fix, next, review, stretch, week };
}
