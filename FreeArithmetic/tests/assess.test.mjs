// Tests for engine/assess.js: adaptive placement (staircase + strand report), unit certificates
// and the parents' skill plan. Also checks the placement test against simulated learners on the
// real curriculum. Run from the app folder:  node --test tests/assess.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { placementInit, placementPickCategory, placementAnswer, placementResult, unitStatus, certificateCode, skillPlan } from "../engine/assess.js";
import { loadArea, gradesWith, categoriesFor, allSkills } from "../engine/curriculum.js";
import { makeRng } from "../engine/rng.js";
import { AREAS } from "../engine/contract.js";

// A simulated learner who answers correctly below their true grade, 50/50 at it, rarely above.
function simulate(n, trueIdx, startIdx, seed, cats = ["a", "b", "c"]) {
  const r = makeRng(seed);
  let st = placementInit(n, startIdx);
  let guard = 0;
  while (!st.done && guard++ < 100) {
    const cat = placementPickCategory(st, cats);
    const p = st.cur < trueIdx ? 0.95 : st.cur === trueIdx ? 0.7 : 0.08;
    st = placementAnswer(st, r() < p, cat);
  }
  return { st, res: placementResult(st) };
}

test("placement: starts in range, ends within maxQ, deterministic", () => {
  const st = placementInit(15, 40);
  assert.equal(st.cur, 14);
  assert.equal(placementInit(15, -3).cur, 0);
  for (let s = 1; s <= 50; s++) {
    const a = simulate(15, s % 15, 5, s), b = simulate(15, s % 15, 5, s);
    assert.ok(a.st.done && a.st.items.length <= a.st.maxQ && a.st.items.length >= Math.min(a.st.minQ, a.st.maxQ));
    assert.deepEqual(a.res, b.res);
  }
});

test("placement: finds the true grade within one grade for most simulated learners", () => {
  let near = 0, total = 0;
  for (let t = 0; t < 15; t++) for (let s = 1; s <= 30; s++) {
    const { res } = simulate(15, t, 6, s * 31 + t);
    total++;
    if (Math.abs(res.gradeIdx - t) <= 1) near++;
  }
  assert.ok(near / total >= 0.8, `only ${near}/${total} within one grade`);
});

test("placement: all right -> top grade, all wrong -> bottom grade and passedAny false", () => {
  let st = placementInit(10, 4);
  while (!st.done) st = placementAnswer(st, true, "x");
  assert.equal(placementResult(st).gradeIdx, 9);
  st = placementInit(10, 4);
  while (!st.done) st = placementAnswer(st, false, "x");
  const r = placementResult(st);
  assert.equal(r.gradeIdx, 0); assert.equal(r.passedAny, false);
  assert.equal(r.strands[0].status, "work");
});

test("placement: strands rotate and are reported", () => {
  let st = placementInit(8, 3);
  const cats = ["num", "geo", "data"];
  const seen = [];
  for (let i = 0; i < 6; i++) { const c = placementPickCategory(st, cats); seen.push(c); st = placementAnswer(st, c !== "geo", c); }
  assert.deepEqual(seen.slice(0, 3).sort(), [...cats].sort(), "each strand asked before any repeats");
  const r = placementResult(st);
  assert.equal(r.strands.length, 3);
  assert.equal(r.strands.find((s) => s.cat === "geo").status, "work");
  assert.equal(r.strands[0].cat, "geo", "needs-work strands listed first");
  assert.equal(placementPickCategory(st, []), null);
});

test("certificates: mastery / proficiency / none, code is stable", () => {
  const cats = [{ id: "u1", name: "U1", skills: [{ id: "a" }, { id: "b" }] }, { id: "u2", name: "U2", skills: [{ id: "c" }, { id: "d" }] }, { id: "u3", name: "U3", skills: [{ id: "e" }] }];
  const S = { a: { s: 100, last: 5 }, b: { s: 100, last: 9 }, c: { s: 100, last: 1 }, d: { s: 85, last: 2 }, e: { s: 79, last: 3 } };
  const u = unitStatus(cats, (id) => S[id]);
  assert.equal(u[0].level, "mastery"); assert.equal(u[0].at, 9);
  assert.equal(u[1].level, "proficiency");
  assert.equal(u[2].level, null); assert.equal(u[2].pct, 79);
  assert.equal(certificateCode("p1", "math", "3", "u1"), certificateCode("p1", "math", "3", "u1"));
  assert.notEqual(certificateCode("p1", "math", "3", "u1"), certificateCode("p2", "math", "3", "u1"));
  assert.match(certificateCode("p1", "math", "3", "u1"), /^FA-[0-9A-Z]{7}$/);
});

test("skill plan: fix, next, review, stretch and a mixed week", () => {
  const DAY = 86400000, now = 100 * DAY;
  const mk = (id) => ({ id, name: id, area: "math", grade: "3" });
  const g3 = [{ id: "c1", name: "C1", skills: ["s1", "s2", "s3"].map(mk) }, { id: "c2", name: "C2", skills: ["t1", "t2"].map(mk) }];
  const g4 = [{ id: "c1", name: "C1", skills: ["n1"].map(mk) }, { id: "c2", name: "C2", skills: ["n2"].map(mk) }];
  const S = { s1: { s: 90, n: 10, c: 9, last: now - 30 * DAY }, s2: { s: 20, n: 10, c: 3, last: now }, t1: { s: 85, n: 6, c: 6, last: now } };
  const all = [...g3, ...g4].flatMap((c) => c.skills);
  const plan = skillPlan({ areas: [{ id: "math", grade: "3", cats: g3, nextCats: g4 }], st: (id) => S[id], allSkills: all, now, perDay: 2, days: 3 });
  assert.deepEqual(plan.fix.map((x) => x.skill.id), ["s2"]);
  assert.deepEqual(plan.next.map((x) => x.skill.id), ["t2"], "s2 already in fix; first not-proficient skill of c2 is t2");
  assert.deepEqual(plan.review.map((x) => x.skill.id), ["s1"]);
  assert.deepEqual(plan.stretch, [], "only 2 of 5 proficient: no stretch yet");
  const ids = plan.week.flat().map((x) => x.skill.id);
  assert.equal(new Set(ids).size, ids.length, "no skill twice in a week");
  assert.ok(plan.week.every((d) => d.length <= 2));
  assert.deepEqual(plan.week[0].map((x) => x.skill.id), ["s2", "t2"], "day one mixes fix and next");
  // Everything proficient -> stretch to the next grade.
  const S2 = Object.fromEntries(g3.flatMap((c) => c.skills).map((s) => [s.id, { s: 95, n: 5, c: 5, last: now }]));
  const p2 = skillPlan({ areas: [{ id: "math", grade: "3", cats: g3, nextCats: g4 }], st: (id) => S2[id], allSkills: all, now });
  assert.deepEqual(p2.stretch.map((x) => x.skill.id), ["n1", "n2"]);
});

test("placement on the real curriculum: every subject has strands at every tested grade", async () => {
  await Promise.all(AREAS.map((a) => loadArea(a.id)));
  for (const a of AREAS) {
    const gs = gradesWith(a.id);
    assert.ok(gs.length >= 15, `${a.id} covers every grade (${gs.length})`);
    for (const g of gs) assert.ok(categoriesFor(a.id, g.id).length >= 1, `${a.id} ${g.id} has strands`);
  }
  assert.ok(allSkills().length >= 3379);
});
