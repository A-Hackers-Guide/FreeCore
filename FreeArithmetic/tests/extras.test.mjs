// Tests for engine/vocab.js, engine/extras.js, the sim catalogue and the service-worker shell.
//   node --test tests/extras.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";
import { vocabGen, glossaryProblems, termsFor, blankOut } from "../engine/vocab.js";
import { glossaryAreas, loadGlossary, termsInText, filterGlossary, simsForSkill, realWorldFor, REAL_WORLD, dailyQuests, questProgress, QUEST_POOL, SEASONS, seasonFor, monthDays, buildPath } from "../engine/extras.js";
import { SIMS } from "../sims/index.js";
import { loadAll, allSkills, lessonFor } from "../engine/curriculum.js";

const root = new URL("../", import.meta.url);
const GIDS = GRADES.map((g) => g.id);

test("every glossary is valid and vocabGen makes unambiguous questions", async () => {
  for (const area of glossaryAreas()) {
    const G = await loadGlossary(area);
    assert.ok(G.length >= 80, `${area} glossary has ${G.length} terms`);
    assert.deepEqual(glossaryProblems(G), [], area);
    const gen = vocabGen(G);
    const bands = [["prek", "2"], ["3", "5"], ["6", "8"], ["9", "12"], ["prek", "college"]];
    for (const [from, to] of bands) {
      if (termsFor(G, { from, to }).length < 5) continue;
      for (let level = 1; level <= 5; level++) for (let s = 0; s < 40; s++) {
        const p = gen.gen(makeRng(s * 31 + level), level, { from, to });
        assert.equal(new Set(p.choices.map((c) => c.toLowerCase())).size, p.choices.length, `${area} duplicate choices`);
        const t = G.find((e) => e.term === p.data.term);
        assert.ok(t, "term exists");
        const right = p.data.mode === "meaning" ? t.def.charAt(0).toUpperCase() + t.def.slice(1) : t.term;
        assert.equal(p.choices[p.a.index], right, `${area}: correct option`);
        assert.equal(p.choices.filter((c) => c === right).length, 1);
        assert.ok(p.hints.length && p.steps.length && p.q);
        if (p.data.mode === "blank") assert.ok(!new RegExp("\\b" + t.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i").test(p.q.replace(/^Which[^\n]*\n/, "")), "blank hides the term");
        assert.ok(!/NaN|undefined/.test(p.q + p.choices.join("") + p.steps.join("")));
      }
    }
  }
});

test("blankOut and termsInText", () => {
  assert.equal(blankOut("A cell is tiny.", "cell"), "A \\_\\_\\_ is tiny.");
  assert.equal(blankOut("Cellular phones", "cell"), null);
  const G = [{ term: "atom", def: "the smallest unit of an element", grade: "5" }, { term: "food web", def: "linked food chains", grade: "4" }];
  assert.deepEqual(termsInText(G, "Each **atom** sits in a food web.", "5").map((t) => t.term).sort(), ["atom", "food web"]);
  assert.equal(termsInText(G, "anatomy", "5").length, 0);
  assert.equal(filterGlossary(G, { to: "4" }).length, 1);
  assert.equal(filterGlossary(G, { q: "smallest" }).length, 1);
});

test("sim catalogue matches the sim files and every sim is in the service worker", () => {
  const files = readdirSync(new URL("sims/", root)).filter((f) => f.endsWith(".js") && f !== "index.js").map((f) => f.slice(0, -3)).sort();
  assert.deepEqual(SIMS.map((s) => s.id).sort(), files);
  assert.ok(SIMS.length >= 98, "at least 98 sims, got " + SIMS.length);
  const sw = readFileSync(new URL("sw.js", root), "utf8");
  for (const f of files) assert.ok(sw.includes(`"sims/${f}.js"`), "sw.js lacks sims/" + f);
  for (const s of SIMS) for (const g of s.grades) assert.ok(GIDS.includes(g), s.id + " grade " + g);
});

test("every app file is precached by the service worker", () => {
  const sw = readFileSync(new URL("sw.js", root), "utf8");
  const walk = (dir) => readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? (["tests/", "screenshots/"].includes(dir + d.name + "/") ? [] : walk(dir + d.name + "/")) : /\.(js|css)$/.test(d.name) && d.name !== "sw.js" ? [dir + d.name] : []));
  const missing = walk("").filter((f) => !sw.includes(`"${f}"`));
  assert.deepEqual(missing, []);
});

test("lab links: related, grade-appropriate, deterministic", async () => {
  await loadAll();
  const SK = allSkills();
  let linked = 0;
  for (const sk of SK) {
    const les = lessonFor(sk);
    const a = simsForSkill(SIMS, sk, les, 3);
    assert.deepEqual(a, simsForSkill(SIMS, sk, les, 3));
    assert.ok(a.length <= 3);
    if (a.length) linked++;
  }
  assert.ok(linked > 400, "skills with a lab link: " + linked);
  const circ = SK.find((s) => /circuit/i.test(s.name) && s.area === "science");
  if (circ) assert.ok(simsForSkill(SIMS, circ, lessonFor(circ)).some((s) => s.id === "circuits"), "circuit skill links the circuit lab");
});

test("real-world notes exist for every area", async () => {
  for (const a of Object.keys(REAL_WORLD)) assert.ok(Object.values(REAL_WORLD[a]).flat().length >= 1);
  const out = realWorldFor({ id: "x", area: "math", category: "fractions" }, 2);
  assert.equal(out.length, 2);
  assert.ok(out.every((t) => (t.replace(/\\\$/g, "").match(/\$/g) || []).length % 2 === 0), "escaped dollars");
  for (const a of Object.values(REAL_WORLD)) for (const l of Object.values(a)) for (const t of l) assert.equal((t.replace(/\\\$/g, "").match(/\$/g) || []).length, 0, t);
});

test("quests: three different kinds per day, progress, seasons", () => {
  for (let d = 1; d <= 28; d++) {
    const day = `2026-02-${String(d).padStart(2, "0")}`;
    const q = dailyQuests(day);
    assert.equal(q.length, 3);
    assert.equal(new Set(q.map((x) => x.key)).size, 3);
    assert.deepEqual(q, dailyQuests(day));
  }
  assert.equal(new Set(QUEST_POOL.map((q) => q.id)).size, QUEST_POOL.length);
  const q = QUEST_POOL.find((x) => x.key === "areas" && x.need === 2);
  assert.deepEqual(questProgress(q, { areas: ["math"] }), { have: 1, need: 2, done: false });
  assert.equal(questProgress(q, { areas: ["math", "ela", "cs"] }).done, true);
  assert.equal(SEASONS.length, 12);
  assert.equal(seasonFor(new Date(2026, 11, 4)).m, 11);
  assert.equal(monthDays("2026-12-04").length, 4);
  assert.equal(monthDays("2026-03-31").length, 31);
});

test("adventure path: one stop per skill plus one review per unit", () => {
  const cats = [{ id: "a", name: "A", letter: "A", skills: [{ id: "s1" }, { id: "s2" }] }, { id: "b", name: "B", letter: "B", skills: [{ id: "s3" }] }];
  const sc = { s1: 100, s2: 85, s3: 10 };
  const { stops, here } = buildPath(cats, (id) => sc[id] || 0);
  assert.equal(stops.length, 5);
  assert.deepEqual(stops.map((s) => s.kind), ["skill", "skill", "review", "skill", "review"]);
  assert.deepEqual(stops.filter((s) => s.kind === "skill").map((s) => s.stars), [3, 2, 1]);
  assert.equal(here, 3);
  assert.ok(stops.every((s) => s.x >= 10 && s.x <= 90));
});
