// Regression tests for the round-4 content spot-check fixes.
// Run: node --test tests/r4-fixes.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { loadArea, makeProblem } from "../engine/curriculum.js";
import { formatAnswer } from "../engine/check.js";
import { plain } from "../engine/render.js";

await Promise.all(["math", "science", "finlit"].map((a) => loadArea(a)));

test("money answers show thousands separators", () => {
  assert.equal(formatAnswer({ kind: "money", value: 6031 }), "\\$6,031.00");
  assert.equal(formatAnswer({ kind: "money", value: 1234567.891 }), "\\$1,234,567.89");
  assert.equal(formatAnswer({ kind: "money", value: 0.5 }), "\\$0.50");
  assert.equal(formatAnswer({ kind: "money", value: -50 }), "−\\$50.00");
});

test("plain text keeps mixed numbers apart (1 1/5, not 11/5)", () => {
  assert.equal(plain("$1\\frac{1}{5}$"), "1 1/5");
  assert.equal(plain("$\\frac{3}{5}$ cup"), "3/5 cup");
  assert.equal(plain("$x^2+\\frac{1}{2}$"), "x^2+1/2");
});

test("trig graph questions never glue \\pi to x (no unknown \\pix command)", () => {
  for (const id of ["pc-graph-phase-midline", "pc-graph-amp-period"]) {
    for (let level = 1; level <= 5; level++) for (let s = 0; s < 150; s++) {
      let p; try { p = makeProblem(id, level, 1000 + s); } catch { continue; }
      const all = [p.q, ...p.hints, ...p.steps].join(" ");
      assert.ok(!/\\pi[a-z]/.test(all), `${id} L${level} seed ${s}: ${p.q}`);
    }
  }
});

test("depreciation prices are realistic for the item", () => {
  const MAX = { car: 40000, laptop: 3000, "delivery van": 45000, tractor: 60000, camera: 2500, "pizza oven": 6000 };
  for (let level = 1; level <= 5; level++) for (let s = 0; s < 300; s++) {
    const p = makeProblem("fl-9-depreciation", level, 5000 + s);
    const item = Object.keys(MAX).find((k) => p.q.includes(`A ${k} costs`));
    assert.ok(item, p.q);
    assert.ok(p.data.C <= MAX[item] && p.data.C >= 400, `${item} at ${p.data.C}`);
  }
});

test("circular motion: cars weigh 800-2,000 kg and curves are 5-100 m", () => {
  for (let level = 1; level <= 5; level++) for (let s = 0; s < 300; s++) {
    const p = makeProblem("sp-12-circular", level, 9000 + s);
    if (p.data.m != null) { assert.ok(p.data.m >= 800 && p.data.m <= 2000, p.q); assert.ok(p.data.r >= 10 && p.data.r <= 100, p.q); }
    if (p.data.kind === "a") assert.ok(p.data.r >= 5 && p.data.r <= 60, p.q);
    assert.ok(!/ball on a string/.test(p.q));
  }
});

test("profit questions use countable things (no 'sells 11 iced tea')", () => {
  for (let level = 1; level <= 5; level++) for (let s = 0; s < 200; s++) {
    const p = makeProblem("fl-3-lemonade-profit", level, 300 + s);
    assert.ok(!/iced tea|sells \d+ lemonade/.test(p.q), p.q);
  }
});
