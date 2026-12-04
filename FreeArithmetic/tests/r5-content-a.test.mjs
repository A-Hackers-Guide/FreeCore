// Regression tests for the round-5 content spot-check fixes (World Languages + Computer science).
// Run: node --test tests/r5-content-a.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { loadArea, makeProblem, allSkills } from "../engine/curriculum.js";
import { plain } from "../engine/render.js";
import { LANGS } from "../subjects/languages/index.js";

await Promise.all(["languages", "cs"].map((a) => loadArea(a)));

const SEEDS = 200;
function* problems(id, levels = [1, 2, 3, 4, 5], n = SEEDS) {
  for (const level of levels) for (let s = 0; s < n; s++) yield [makeProblem(id, level, 4000 + s * 7), level, s];
}
const accepts = (p) => (p.a.kind === "text" ? p.a.accept : []);

test("Chinese measure words: typed 三___鱼 also accepts 只 (the steps say it is also heard)", () => {
  const fish = LANGS.zh.cloze.measure.items.find((it) => it[0] === "三___鱼");
  assert.deepEqual(fish[5], ["只"]);
  let seen = 0;
  for (const [p] of problems("lang-zh-g6-measure", [5])) {
    if (p.data.i !== LANGS.zh.cloze.measure.items.indexOf(fish) || p.a.kind !== "text") continue;
    seen++;
    assert.ok(accepts(p).includes("条") && accepts(p).includes("只"), JSON.stringify(p.a));
  }
  assert.ok(seen > 0, "fish item never generated as a typed question");
});

test("cloze banks that need the English to be unambiguous show it at every level", () => {
  // e.g. 今天冷___？ (吗 or 吧), Ich habe ___ Hund (einen / keinen / den), Anoche ___ una película (vi / vimos / vio)
  const ids = ["lang-zh-g7-questions", "lang-es-g10-pret-imp", "lang-es-g11-subj-use", "lang-es-c-si",
    "lang-de-g8-akkusativ", "lang-de-g9-dativ", "lang-ja-g6-particles"];
  for (const id of ids) {
    const sk = allSkills().find((s) => s.id === id);
    const B = LANGS[sk.params.lang].cloze[sk.params.bank];
    assert.equal(B.showEn, true, id);
    for (const [p, level] of problems(id, [4, 5], 40)) {
      const en = B.items[p.data.i][3];
      assert.ok(p.q.includes(`*${en}*`), `${id} L${level}: ${plain(p.q)}`);
    }
  }
});

test("typed cloze answers accept the other correct form noted in the bank", () => {
  const ja = LANGS.ja.cloze.particles.items.find((it) => it[0] === "がっこう ___ いきます。");
  assert.deepEqual(ja[5], ["へ"]);
  const es = LANGS.es.cloze.siClauses.items.find((it) => it[0] === "Si tengo tiempo, te ___ mañana.");
  assert.deepEqual(es[5], ["llamaré"]);
  let seen = 0;
  for (const [p] of problems("lang-ja-g6-particles", [5])) {
    if (LANGS.ja.cloze.particles.items[p.data.i] !== ja || p.a.kind !== "text") continue;
    seen++;
    assert.ok(accepts(p).includes("に") && accepts(p).includes("へ"));
  }
  assert.ok(seen > 0);
});

test("German conjugation: bare 'sie' is never shown; she / they are labelled and accepted without the label", () => {
  const ids = allSkills().filter((s) => s.gen === "lang.conj" && s.params.lang === "de").map((s) => s.id);
  assert.ok(ids.length > 0);
  let she = 0;
  for (const id of ids) for (const [p, level] of problems(id, [1, 3, 5], 80)) {
    assert.ok(!/\*\*sie\*\*/.test(p.q), `${id} L${level}: ${plain(p.q)}`);
    assert.ok(!/\((she|they)\) /.test(p.steps.join(" ")), `${id}: ${p.steps.join(" / ")}`);
    if (p.data.pron === "sie (she)") {
      she++;
      assert.equal(p.data.p, 2);
      if (p.a.kind === "text") {
        assert.ok(p.a.accept.some((a) => a.startsWith("sie ")), JSON.stringify(p.a.accept));
        assert.ok(!p.a.accept.some((a) => /\(she\)/.test(a)), JSON.stringify(p.a.accept));
      }
    }
  }
  assert.ok(she > 0, "sie (she) never generated");
  // the original report: mögen with "sie" must be unambiguous
  for (const [p] of problems("lang-de-g6-sein-haben", [3, 5])) {
    if (p.data.inf !== "mögen" || p.a.kind !== "text") continue;
    const f = p.a.accept[0];
    if (p.data.p === 2) assert.equal(f, "mag");
    if (p.data.p === 5) assert.equal(f, "mögen");
  }
});

test("Spanish conjugation steps use the same pronoun as the question (ustedes, not ellos)", () => {
  for (const id of allSkills().filter((s) => s.gen === "lang.conj" && s.params.lang === "es").map((s) => s.id)) {
    for (const [p, level] of problems(id, [1, 4], 60)) {
      const last = p.steps[p.steps.length - 2];
      assert.ok(last.startsWith(`${p.data.pron} →`), `${id} L${level}: q pron ${p.data.pron}, step "${last}"`);
    }
  }
});

test("Chinese tones: a syllable with one vowel is not explained as 'the last vowel'", () => {
  for (const [p] of problems("lang-zh-g2-tones")) {
    if (!p.data.tone) continue;
    const vowels = (p.data.base.match(/[aeiouüv]/g) || []).length;
    const s = p.steps.join(" ");
    if (vowels === 1) assert.ok(!/last vowel/.test(s), `${p.data.base}: ${s}`);
  }
});

test("Japanese romaji answers accept macrons for long ii / aa / ee (aisukurīmu)", () => {
  let seen = 0;
  for (const [p] of problems("lang-ja-g3-katakana", [5], 400)) {
    if (p.a.kind !== "text" || !/ii|aa|ee/.test(p.a.display || "")) continue;
    seen++;
    const mac = p.a.display.replace(/ou/g, "ō").replace(/oo/g, "ō").replace(/uu/g, "ū").replace(/aa/g, "ā").replace(/ii/g, "ī").replace(/ee/g, "ē");
    assert.ok(p.a.accept.includes(mac), `${p.a.display}: ${p.a.accept}`);
  }
  assert.ok(seen > 0, "no long-vowel katakana word generated");
});

test("hash-table questions use \\mod (the renderer has no \\bmod, which showed as 'bmod')", () => {
  for (const id of ["cs-g11-hash", "cs-col-hash"]) for (const [p, level] of problems(id, [1, 3, 5], 60)) {
    const all = [p.q, ...p.hints, ...p.steps].join(" ");
    assert.ok(!/\\bmod/.test(all), `${id} L${level}: ${p.q}`);
    assert.ok(!/bmod/.test(plain(p.q)), plain(p.q));
  }
});
