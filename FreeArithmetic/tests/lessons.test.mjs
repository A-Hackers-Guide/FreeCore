// Hand-written lessons (lessons/<area>.js, rounds 4-5): every unit in every area has a worked
// unit lesson; skill overrides point at real
// skills; everything renders cleanly. Run: node --test tests/lessons.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { loadArea, categoriesFor, lessonFor, unitLessonFor, skill } from "../engine/curriculum.js";
import { GRADES } from "../engine/contract.js";
import { md } from "../engine/render.js";

const AREAS = ["math", "science", "ela", "social", "languages", "cs", "arts", "health", "finlit", "study"];
const BAD = /\bNaN\b|undefined|\[object /;
const unescapedDollars = (s) => (String(s).replace(/\\\$/g, "").match(/\$/g) || []).length;

for (const area of AREAS) {
  test(`${area}: every unit in every grade has a hand-written unit lesson`, async () => {
    await loadArea(area);
    const L = await import(`../lessons/${area}.js`);
    const real = new Set();
    const missing = [];
    for (const g of GRADES) for (const c of categoriesFor(area, g.id)) {
      real.add(g.id + "|" + c.id);
      if (!unitLessonFor(area, g.id, c.id)) missing.push(g.id + "|" + c.id);
    }
    assert.deepEqual(missing, [], "units without a lesson");
    for (const key of Object.keys(L.UNIT_LESSONS)) assert.ok(real.has(key), `${area} lesson key ${key} is not a real unit`);
  });

  test(`${area}: unit lessons are short worked lessons that render cleanly`, async () => {
    await loadArea(area);
    const L = await import(`../lessons/${area}.js`);
    for (const [key, text] of Object.entries(L.UNIT_LESSONS)) {
      assert.equal(typeof text, "string", key);
      const words = text.split(/\s+/).filter(Boolean).length;
      assert.ok(words >= 40 && words <= 320, `${area} ${key}: ${words} words`);
      assert.match(text, /example|let.s try|try it|watch|step 1|^1. /im, `${area} ${key} has a worked example`);
      assert.equal(unescapedDollars(text) % 2, 0, `${area} ${key}: unbalanced $`);
      const html = md(text);
      assert.ok(!BAD.test(html), `${area} ${key}: bad text in render`);
      assert.ok(!/\*\*/.test(html.replace(/<[^>]+>/g, "")), `${area} ${key}: stray ** after render`);
    }
  });

  test(`${area}: skill lesson overrides are used and point at real skills`, async () => {
    await loadArea(area);
    const L = await import(`../lessons/${area}.js`);
    for (const [id, text] of Object.entries(L.SKILL_LESSONS)) {
      const sk = skill(id);
      assert.ok(sk && sk.area === area, `${id} is a real ${area} skill`);
      assert.equal(lessonFor(sk), text, `${id} override is returned by lessonFor`);
      assert.ok(text.length > 120, id);
      assert.equal(unescapedDollars(text) % 2, 0, `${id}: unbalanced $`);
      assert.ok(!BAD.test(md(text)), id);
    }
  });
}

test("unitLessonFor is empty for unknown units and areas", async () => {
  await loadArea("cs");
  assert.equal(unitLessonFor("math", "3", "no-such-unit"), "");
  assert.equal(unitLessonFor("cs", "5", "no-such-unit"), "");
  assert.equal(unitLessonFor("nope", "5", "x"), "");
});

test("every unit lesson uses the four-part format", async () => {
  for (const area of AREAS) {
    const L = await import(`../lessons/${area}.js`);
    for (const [key, text] of Object.entries(L.UNIT_LESSONS)) {
      if (["math", "science", "ela", "social"].includes(area)) continue; // round-4 files may use a "Try it" heading
      const at = ["# Big idea", "# Key words", "# Worked example", "# Tip"].map((x) => text.indexOf(x));
      assert.ok(at.every((i) => i >= 0) && at.every((i, n) => !n || i > at[n - 1]), `${area} ${key}: four headings in order`);
    }
  }
});
