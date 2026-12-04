// Regression tests for the round-5 content spot check (Health & PE, Money & life skills, high-school science).
// Run: node --test tests/r5-content-b.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { loadArea, skillsFor, makeProblem, lessonFor } from "../engine/curriculum.js";
import { formatAnswer } from "../engine/check.js";
import { plain } from "../engine/render.js";
import { SETS as H_SETS } from "../subjects/health/banks.js";
import { MSETS as H_MSETS } from "../subjects/health/more_sets.js";
import { SETS as F_SETS } from "../subjects/finlit/banks.js";
import { MORE_SETS as F_MSETS } from "../subjects/finlit/more-banks.js";
import { GLOSSARY as H_GLOSSARY } from "../subjects/health/glossary.js";

await Promise.all(["health", "finlit", "science"].map((a) => loadArea(a)));

const each = (id, n, fn, levels = [1, 2, 3, 4, 5]) => {
  for (const level of levels) for (let s = 0; s < n; s++) fn(makeProblem(id, level, 4000 + s * 17), level, s);
};
const text = (p) => [p.q, ...p.hints, ...p.steps, ...(p.choices || [])].map((x) => plain(String(x))).join(" | ");

test("'Select ALL' questions read as English for every category", () => {
  for (const sets of [H_SETS, H_MSETS, F_SETS, F_MSETS]) for (const [id, set] of Object.entries(sets)) {
    if (!set.qm) continue;
    for (const c of Object.values(set.cats)) {
      const q = set.qm.replace("{c}", c);
      assert.ok(!/Liabilitys|that \*\*(Comes|Spreads|Stops)|with \*\*(Usually|No added)|plant \*\*[A-Z]|are a \*\*[AEIOU]/.test(q), `${id}: ${q}`);
    }
  }
});

test("sprint-test speeds are realistic for students (<= 7 m/s, <= 210 m)", () => {
  each("hl-6-pace", 80, (p) => {
    if (p.data.kind !== "speed" || !/sprint/.test(p.q)) return;
    assert.ok(p.data.d / p.data.t <= 7 && p.data.d <= 210, p.q);
  }, [4]);
});

test("soccer: singular 'goal' for 1, and 'beat' always has a winner", () => {
  each("hl-1-soccer-goals", 80, (p, level) => {
    assert.ok(!/\b1\$? goals\b/.test(text(p)), p.q);
    if (level === 2) assert.notEqual(p.data.goals[0], p.data.goals[1], p.q);
  });
});

test("exercise reps never say 'did 1 skips'", () => {
  each("hl-1-reps", 80, (p) => assert.ok(!/did 1 [a-z]+s,/.test(p.q), p.q), [1, 2]);
});

test("incidence example cannot be completed by 'prevalence'", () => {
  const e = H_GLOSSARY.find((g) => g.term === "incidence");
  assert.ok(!/peaks in winter/.test(e.ex) && /new/.test(e.ex), e.ex);
});

test("answer keys keep the decimals the question asks for", () => {
  const dpOf = (q) => { const m = /\b(one|two|three|[1-3]) decimal places?\b/i.exec(plain(q)); return m && !/if needed/.test(q) ? ({ one: 1, two: 2, three: 3 }[m[1].toLowerCase()] ?? Number(m[1])) : null; };
  for (const id of ["hl-9-bmi", "hl-10-bmi-us", "fl-12-stock-return", "sc2-c-faraday", "sc2-11-gas-stoich", "sp-9-power", "sl-12-hw", "hl-c-incidence"]) {
    each(id, 15, (p) => {
      const dp = dpOf(p.q);
      if (dp == null || p.a.kind !== "num") return;
      const shown = plain(formatAnswer(p.a, p)).replace(/,/g, "");
      const dec = (shown.match(/-?\d+(?:\.(\d+))?/) || [])[1] || "";
      assert.equal(dec.length, dp, `${id}: ${plain(p.q)} => ${shown}`);
    });
  }
  // the unit stays in the answer key
  assert.match(plain(formatAnswer(makeProblem("hl-9-bmi", 1, 5).a, makeProblem("hl-9-bmi", 1, 5))), /kg\/m²$/);
});

test("car cost comparison uses the same gas price and yearly miles for both cars", () => {
  each("fl-10-ownership", 60, (p) => {
    assert.equal(p.data.A.gas, p.data.B.gas, p.q);
    assert.equal(p.data.A.miles, p.data.B.miles, p.q);
    assert.equal(p.data.A.miles % p.data.B.mpg, 0, p.q);
  }, [5]);
});

test("better-buy items have realistic unit prices; markup items are singular nouns", () => {
  each("fl-6-unit-conversion-buy", 60, (p) => assert.ok(!/ribbon/.test(p.q), p.q));
  each("fl-7-markup", 60, (p) => assert.ok(!/pair of headphones/.test(p.q), p.q));
});

test("radiometric ages never exceed the age of the Earth; carbon-14 never dates a rock", () => {
  for (const id of ["sl-11-half-life", "sl-c-half-life-log"]) each(id, 120, (p) => {
    if (/How old .* in billion years/.test(p.q)) assert.ok(p.a.value < 4.6, `${id}: ${p.q} => ${p.a.value}`);
    assert.ok(!/rock formed with \*\*\d+ mg\*\* of (carbon-14|isotope)/.test(p.q), p.q);
    assert.ok(!/\b1 half-lives\b/.test(text(p)), text(p));
  });
});

test("molarity questions stay below 3 M", () => {
  each("sp-11-molarity", 120, (p) => {
    if (p.data.n != null) assert.ok((p.data.n * 1000) / p.data.V <= 3 + 1e-9, p.q);
    const m = /([\d.]+) M\b/.exec(p.q);
    if (m) assert.ok(Number(m[1]) <= 3, p.q);
  });
});

test("science text uses only TeX the renderer knows (no \\odot, \\rightleftharpoons, \\mathcal, \\dbinom)", () => {
  const BAD = /\\(odot|rightleftharpoons|mathcal|dbinom)\b/;
  for (const sk of skillsFor("science")) {
    const lesson = lessonFor(sk);
    assert.ok(!BAD.test(typeof lesson === "string" ? lesson : JSON.stringify(lesson || "")), `${sk.id} lesson`);
  }
  for (const id of ["sl-c-stefan", "sp-c-equilibrium", "sc2-c-faraday"]) each(id, 10, (p) => {
    const all = [p.q, ...p.hints, ...p.steps].join(" ");
    assert.ok(!BAD.test(all), `${id}: ${all}`);
  });
});

test("articles: 'an alkali metal', 'an iodine-131 sample', 'an insertion', 'An 800 Hz', no 'the glycolysis'", () => {
  each("sp-9-ptable", 80, (p) => assert.ok(!/\ba [aeiou]/i.test(p.steps.join(" ")), p.steps.join(" ")));
  each("sp-10-half-life", 60, (p) => assert.ok(!/\ba iodine/.test(p.q), p.q));
  each("sl-10-mutation", 60, (p) => assert.ok(!/\ba \*\*[aeiou]/.test(p.steps.join(" ")), p.steps.join(" ")));
  each("sl-10-stages", 60, (p) => assert.ok(!/the \**glycolysis/i.test(text(p)), text(p)));
  each("sc2-c-doppler", 60, (p) => assert.ok(!/\bA 800 Hz/.test(p.q), p.q));
});

test("formula problems don't 'rearrange' p = mv into p = mv", () => {
  each("sp-9-momentum", 20, (p) => {
    assert.ok(!/Rearranged: \$p = mv\$/.test(p.hints.join(" ")), p.hints.join(" "));
    assert.ok(!/p = mv\$, so \$p = mv/.test(p.steps.join(" ")), p.steps.join(" "));
  });
});

test("counts of exactly one use the singular noun in all three areas", () => {
  const RE = /(^|[^\d.,/\-−])1\$? (weeks|months|years|days|hours|cups|coins|points|goals|half-lives)\b/;
  for (const area of ["health", "finlit", "science"]) for (const sk of skillsFor(area)) for (let level = 1; level <= 5; level++) for (let s = 0; s < 6; s++) {
    let p; try { p = makeProblem(sk, level, 900 + s * 13); } catch { continue; }
    const all = [p.q, ...p.hints, ...p.steps].join(" | ");
    assert.ok(!RE.test(all), `${sk.id} L${level}: ${all.match(/.{0,40}\b1\$? \w+.{0,10}/)?.[0]}`);
  }
});
