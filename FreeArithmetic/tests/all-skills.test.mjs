// Every skill in every subject: generate problems at all levels, check the canonical
// answer passes the checker, render all markup, and check curriculum metadata.
import test from "node:test";
import assert from "node:assert/strict";
import { loadAll, allSkills, makeProblem, lessonFor, categoriesFor, skill } from "../engine/curriculum.js";
import { check, answerToInput, formatAnswer } from "../engine/check.js";
import { md, inline, speak, plain } from "../engine/render.js";
import { renderVisual } from "../engine/visual.js";
import { AREAS, GRADES } from "../engine/contract.js";

const SEEDS = Number(process.env.SEEDS || 12);
await loadAll();
const SK = allSkills();

test("curriculum loads every area with skills in every grade", () => {
  for (const a of AREAS) {
    const list = SK.filter((s) => s.area === a.id);
    assert.ok(list.length > 40, `${a.id} has ${list.length} skills`);
    for (const g of GRADES) assert.ok(list.some((s) => s.grade === g.id), `${a.id} has no skills in grade ${g.id}`);
  }
  assert.ok(SK.length > 2000, "total skills " + SK.length);
});

test("skill ids are unique and every skill has a code and category", () => {
  const ids = new Set();
  for (const s of SK) {
    assert.ok(!ids.has(s.id), "duplicate " + s.id);
    ids.add(s.id);
    assert.match(s.code || "", /^[A-Z]\d*\.\d+$/, s.id);
    assert.ok(s.catName, s.id);
  }
  assert.ok(categoriesFor("math", "3").length > 3);
});

const BAD = /(?<!m-text">)\bNaN\b|undefined|\[object /; // \text{NaN} is sodium nitride
const TEXT_SPAN = /<span class="m-text[^"]*">[^<]*<\/span>/g;
for (const a of AREAS) {
  test(`all ${a.id} skills: answers check, markup renders`, () => {
    const fails = [];
    for (const s of SK.filter((x) => x.area === a.id)) {
      const lesson = lessonFor(s);
      assert.ok(typeof lesson === "string" && lesson.length > 20, "lesson " + s.id);
      md(lesson);
      for (let level = 1; level <= 5; level++) {
        for (let k = 0; k < SEEDS; k++) {
          const p = makeProblem(s, level, 1000 + k * 37 + level);
          const html = md(p.q) + (p.choices || []).map((c) => inline(c)).join("") + p.hints.map((h) => md(h)).join("") + p.steps.map((h) => md(h)).join("");
          const hh = html.replace(TEXT_SPAN, "").replace(/aria-label="[^"]*"/g, "");
          const ix = hh.search(BAD);
          if (ix >= 0) fails.push(`${s.id} L${level}: bad text ...${hh.slice(Math.max(0, ix - 60), ix + 20)}`);
          speak(p.q); plain(p.q);
          const fa = formatAnswer(p.a, p);
          if (!fa || BAD.test(inline(fa))) fails.push(`${s.id} L${level}: formatAnswer "${fa}"`);
          const inp = answerToInput(p.a);
          const r = check(inp, p.a, p);
          if (!r.ok) fails.push(`${s.id} L${level} seed ${p.seed}: ${p.a.kind} input ${JSON.stringify(inp)} rejected (${r.msg || ""}) a=${JSON.stringify(p.a).slice(0, 160)}`);
          if (p.visual) { const v = renderVisual(p.visual, { math: inline }); if (BAD.test(v)) fails.push(`${s.id}: visual ${p.visual.type}`); }
          if (fails.length > 40) break;
        }
      }
    }
    assert.deepEqual(fails.slice(0, 40), []);
  });
}

test("skill lookup works", () => {
  assert.ok(skill(SK[0].id));
});
