// Round 5: leftovers (lab sound follows the app mute, map labels never overlap, compact
// phone tiles) and the parent/teacher progress report engine.
// Run: node --test tests/r5-fixes.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { model as hmap } from "../sims/history-map.js";
import { buildReport, timeSummary, masteredSkills, recommendations } from "../engine/report.js";
import { addDays } from "../engine/rng.js";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

test("every lab that makes its own sound checks the app-wide mute", () => {
  const files = readdirSync(new URL("sims/", root)).filter((f) => f.endsWith(".js"));
  const noisy = files.filter((f) => /AudioContext/.test(read("sims/" + f)));
  assert.ok(noisy.includes("note-reader.js") && noisy.includes("music-keyboard.js"));
  for (const f of noisy) assert.match(read("sims/" + f), /ctx\.soundOn\s*&&\s*!ctx\.soundOn\(\)/, f + " ignores the app mute");
  const play = read("ui/play.js");
  assert.match(play, /soundOn: \(\) => !!store\.setting\("sound"\)/, "labs get soundOn()");
  assert.match(play, /inst\.silence/, "muting stops a running lab tone");
});

test("Map through time: labels never overlap each other or a dot in any era", () => {
  let s = hmap.initialState();
  const seen = new Set();
  for (let i = 0; i < 100; i++) {
    s = hmap.setStop(s, i);
    if (seen.has(s.stop)) break;
    seen.add(s.stop);
    const d = hmap.snapshot(s);
    const L = hmap.placeLabels(d.active);
    assert.equal(L.length, d.active.length);
    for (const l of L) {
      assert.ok(l.clear, `${d.year}: ${l.id} label collides`);
      assert.ok(l.box.x0 >= 0 && l.box.x1 <= 720 && l.box.y0 >= 0 && l.box.y1 <= 268, `${d.year}: ${l.id} off the map`);
    }
  }
  const first = hmap.placeLabels(hmap.snapshot(hmap.setStop(hmap.initialState(), 0)).active);
  assert.deepEqual(first.map((l) => l.id).sort(), ["egypt", "mesopotamia"]);
  const [a, b] = first.map((l) => l.box);
  assert.ok(!(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1), "Egypt and Mesopotamia labels are apart");
});

test("phone home: quick tiles use a compact 2-column grid after the round-2 rule", () => {
  const css = read("style.css");
  const r2 = css.indexOf(".quick-tiles { grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); }");
  const r5 = css.indexOf(".quick-tiles { grid-template-columns: repeat(2, minmax(0, 1fr));");
  assert.ok(r2 > 0 && r5 > r2, "the 2-column phone rule comes after (and so overrides) the auto-fill rule");
  assert.match(css.slice(css.lastIndexOf("@media", r5), r5), /max-width: 560px/);
});

/* ------------------------------------------------------------ progress report */
const today = "2026-12-04";
const now = Date.parse("2026-12-04T12:00:00Z");
const DAY = 86400000;
const SK = {
  "m1": { id: "m1", name: "Add within 10", area: "math", grade: "1", code: "A.1", category: "ops" },
  "m2": { id: "m2", name: "Subtract within 10", area: "math", grade: "1", code: "A.2", category: "ops" },
  "m3": { id: "m3", name: "Add within 20", area: "math", grade: "1", code: "A.3", category: "ops" },
  "s1": { id: "s1", name: "Living things", area: "science", grade: "1", code: "A.1", category: "life" },
  "s2": { id: "s2", name: "Plants", area: "science", grade: "1", code: "A.2", category: "life" },
};
const getSkill = (id) => SK[id] || null;
const categoriesFor = (area, grade) => grade !== "1" ? [] : area === "math"
  ? [{ id: "ops", name: "Operations", skills: [SK.m1, SK.m2, SK.m3] }] : area === "science" ? [{ id: "life", name: "Life science", skills: [SK.s1, SK.s2] }] : [];
const profile = () => ({
  id: "p1", name: "Sam", grade: "1", placement: {}, lastArea: "math",
  days: { [today]: { q: 10, c: 8, ms: 600000 }, [addDays(today, -3)]: { q: 5, c: 5, ms: 300000 }, [addDays(today, -20)]: { q: 4, c: 2, ms: 240000 }, [addDays(today, -60)]: { q: 0, c: 0, ms: 0 } },
  skills: {
    m1: { s: 100, b: 100, n: 12, c: 12, t: 400000, area: "math", m: now - 2 * DAY, last: now - 2 * DAY },
    m2: { s: 70, b: 90, n: 10, c: 7, t: 300000, area: "math", last: now - DAY },        // dropped 20
    s1: { s: 30, b: 30, n: 8, c: 3, t: 200000, area: "science", last: now - DAY },      // struggling
    s2: { s: 100, b: 100, n: 9, c: 9, t: 100000, area: "science", m: now - 5 * DAY, last: now - 40 * DAY }, // due
  },
});

test("report: time spent totals, windows and by subject", () => {
  const t = timeSummary(profile(), today);
  assert.equal(t.total, 1140000);
  assert.equal(t.week, 900000);
  assert.equal(t.month, 1140000);
  assert.equal(t.activeDays, 3);
  assert.equal(t.perActiveDay, 380000);
  assert.deepEqual(t.byArea, { math: 700000, science: 300000 });
});

test("report: mastered skills grouped by subject, newest first", () => {
  const m = masteredSkills(profile(), getSkill);
  assert.equal(m.count, 2);
  assert.deepEqual(m.list.map((x) => x.id), ["m1", "s2"]);
  assert.deepEqual(Object.keys(m.byArea).sort(), ["math", "science"]);
});

test("report: review queue and recommendations are specific and deduplicated", () => {
  const R = buildReport(profile(), { getSkill, categoriesFor, now, today });
  assert.deepEqual(R.review.map((r) => r.id).sort(), ["m2", "s2"]);
  const m2 = R.review.find((r) => r.id === "m2");
  assert.equal(m2.reason, "dropped"); assert.equal(m2.drop, 20); assert.equal(m2.name, "Subtract within 10"); assert.equal(m2.daysAgo, 1);
  const recs = R.recommendations;
  assert.ok(recs.length >= 4 && recs.length <= 8);
  assert.equal(recs[0].kind, "support"); assert.equal(recs[0].skill, "s1");
  assert.ok(recs.some((r) => r.kind === "review" && r.skill === "m2"));
  assert.ok(recs.some((r) => r.kind === "next" && r.skill === "m3"), "next new skill in a started unit");
  const ids = recs.filter((r) => r.skill).map((r) => r.skill);
  assert.equal(new Set(ids).size, ids.length, "no skill recommended twice");
  for (const r of recs) assert.ok(!/undefined|NaN/.test(r.text), r.text);
  assert.ok(recs.some((r) => /placement test/.test(r.text)), "suggests a placement test when none was taken");
});

test("report: a brand-new learner gets a gentle starting suggestion", () => {
  const p = { id: "n", name: "New", grade: "2", days: {}, skills: {}, placement: {} };
  const R = buildReport(p, { getSkill, categoriesFor, now, today });
  assert.equal(R.time.total, 0);
  assert.equal(R.mastered.count, 0);
  assert.equal(R.review.length, 0);
  assert.equal(recommendations(p, { now, today }).length, 1);
});

test("round-5 commands are registered and the new files are precached", () => {
  const app = read("app.js");
  for (const id of ["fa:report:print", "fa:report:all", "fa:learner:switch"]) assert.ok(app.includes(`id: "${id}"`), id);
  const sw = read("sw.js");
  for (const f of ["engine/report.js", "lessons/languages.js", "lessons/cs.js", "lessons/arts.js", "lessons/health.js", "lessons/finlit.js", "lessons/study.js"]) assert.ok(sw.includes(`"${f}"`), f);
  assert.ok(+sw.match(/version: (\d+)\b/)[1] >= 6); // bumped since (7: security round)
});
