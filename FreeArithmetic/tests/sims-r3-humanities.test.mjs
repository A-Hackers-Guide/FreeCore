// Tests for the round-3 humanities labs in sims/ (geo-quiz, grammar-lab, poetry-meter, listen-speak)
// plus the timeline upgrade (event packs, build-your-own). Run from the app folder:
//   node --test "tests/sims-r3-humanities.test.mjs"
// Part 1: module shape and quizzes. Part 2: each pure model against independently known facts.
// Part 3: challenges are false at the start and reachable through the model's own pure actions.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const IDS = ["geo-quiz", "grammar-lab", "poetry-meter", "listen-speak"];
const AREA = { "geo-quiz": ["social", "geography"], "grammar-lab": ["ela", "grammar"], "poetry-meter": ["ela", "literature"], "listen-speak": ["languages", "spanish"] };
const GRADE_IDS = new Set(GRADES.map((g) => g.id));
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const SEEDS = 60;

assert.equal(typeof globalThis.document, "undefined");
const M = {};
for (const id of [...IDS, "timeline"]) {
  const f = new URL(`../sims/${id}.js`, import.meta.url);
  if (existsSync(f)) M[id] = await import(f);
}
assert.equal(typeof globalThis.document, "undefined", "a sim touched the DOM at import time");

async function categoriesOf(area) {
  try { const m = await import(`../subjects/${area}/index.js`); return new Set(m.SUBJECT.categories.map((c) => c.id)); }
  catch {
    const set = new Set();
    for (const f of readdirSync(new URL(`../subjects/${area}/`, import.meta.url))) {
      if (!f.endsWith(".js")) continue;
      const m = await import(`../subjects/${area}/${f}`);
      for (const s of m.SKILLS || []) if (s.category) set.add(s.category);
    }
    return set;
  }
}
const dollars = (s) => (String(s).replace(/\\\$/g, "").match(/\$/g) || []).length;
const texts = (p) => [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || [])];
const choiceText = (p) => p.choices[p.a.index];

test("all four round-3 humanities sims exist", () => { assert.deepEqual(IDS.filter((id) => !M[id]), []); });

/* ====================================================================================
   Part 1: module shape and quizzes
   ==================================================================================== */
for (const id of IDS) {
  if (!M[id]) continue;
  const sim = M[id].default, model = M[id].model;
  test(`${id}: module shape`, async () => {
    assert.equal(sim.id, id);
    for (const k of ["title", "icon", "desc", "lesson"]) assert.ok(typeof sim[k] === "string" && sim[k].trim(), k);
    assert.ok(sim.lesson.length > 300, "lesson explains the concept");
    assert.equal(dollars(sim.lesson) % 2, 0, "balanced $ in lesson");
    assert.ok(!/ixl/i.test(sim.lesson + sim.desc + sim.title), "no IXL names");
    assert.equal(sim.area, AREA[id][0]); assert.equal(sim.category, AREA[id][1]);
    assert.ok((await categoriesOf(sim.area)).has(sim.category), "category exists in the subject");
    assert.ok(sim.grades.length && sim.grades.every((g) => GRADE_IDS.has(g)) && new Set(sim.grades).size === sim.grades.length, "grades");
    assert.ok(Array.isArray(sim.topics) && sim.topics.length >= 3 && sim.topics.every((t) => t === t.toLowerCase() && t.trim()) && new Set(sim.topics).size === sim.topics.length, "topics");
    assert.equal(typeof sim.mount, "function"); assert.equal(typeof sim.quiz, "function");
    assert.ok(sim.challenges.length >= 3 && sim.challenges.length <= 6, "3-6 challenges");
    for (const c of sim.challenges) { assert.ok(c.text && c.hint && typeof c.check === "function"); assert.equal(dollars(c.text) % 2, 0); assert.equal(dollars(c.hint) % 2, 0); }
    assert.equal(typeof model.initialState, "function"); assert.equal(typeof model.snapshot, "function");
  });
  test(`${id}: quiz(r) gives 3-5 valid, deterministic problems for ${SEEDS} seeds`, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const ps = sim.quiz(makeRng(seed * 7919 + id.length));
      assert.ok(ps.length >= 3 && ps.length <= 5, `${id} seed ${seed}: count`);
      assert.equal(JSON.stringify(sim.quiz(makeRng(seed * 7919 + id.length))), JSON.stringify(ps), "deterministic");
      for (const p of ps) {
        const where = `${id} seed ${seed}: ${String(p.q).slice(0, 70)}`;
        assert.ok(typeof p.q === "string" && p.q.trim(), where);
        assert.ok(p.hints.length >= 1 && p.steps.length >= 1 && [...p.hints, ...p.steps].every((t) => typeof t === "string" && t.trim()), where + " hints/steps");
        assert.ok(p.data && typeof p.data === "object", where + " data");
        assert.ok(p.a && KINDS.has(p.a.kind), where + " kind");
        for (const t of texts(p)) { assert.ok(!/NaN|undefined|Infinity|\[object|null/.test(t), where + " bad text: " + t); assert.equal(dollars(t) % 2, 0, where + " $: " + t); }
        if (p.a.kind === "choice") {
          assert.ok(p.choices.length >= 2 && p.choices.length <= 6, where + " 2-6 choices");
          assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, where + " index");
          assert.equal(new Set(p.choices).size, p.choices.length, where + " duplicate choices " + JSON.stringify(p.choices));
        }
        if (p.a.kind === "num") assert.ok(Number.isFinite(p.a.value), where);
        if (p.a.kind === "text") assert.ok(p.a.accept.length && p.a.accept.every((x) => typeof x === "string" && x.trim()), where);
      }
    }
  });
  test(`${id}: no challenge is met on the initial state`, () => {
    const s = JSON.parse(JSON.stringify(model.snapshot(model.initialState())));
    for (const [i, c] of sim.challenges.entries()) assert.equal(c.check(s), false, `challenge ${i + 1} true at start`);
  });
}

/* ====================================================================================
   Part 2: models
   ==================================================================================== */
if (M["geo-quiz"]) {
  const G = M["geo-quiz"].model, sim = M["geo-quiz"].default;
  test("geo-quiz: simplified map puts well-known places on the right continent or ocean", () => {
    // [name, lat, lon, region] using real rounded coordinates
    const places = [["Cairo", 30, 31, "Africa"], ["Nairobi", -1.3, 36.8, "Africa"], ["Lagos", 6.5, 3.4, "Africa"], ["Cape Town", -33.9, 18.6, "Africa"],
      ["London", 51.5, -0.1, "Europe"], ["Paris", 48.9, 2.35, "Europe"], ["Madrid", 40.4, -3.7, "Europe"], ["Moscow", 55.8, 37.6, "Europe"],
      ["Tokyo", 35.7, 139.7, "Asia"], ["Beijing", 39.9, 116.4, "Asia"], ["Mumbai", 19.1, 72.9, "Asia"], ["Delhi", 28.6, 77.2, "Asia"],
      ["Sydney", -33.9, 151, "Australia"], ["Alice Springs", -23.7, 133.9, "Australia"], ["New York", 40.7, -74, "North America"], ["Chicago", 41.9, -87.6, "North America"],
      ["Mexico City", 19.4, -99.1, "North America"], ["Lima", -12, -77, "South America"], ["Buenos Aires", -34.6, -58.4, "South America"], ["Manaus", -3.1, -60, "South America"],
      ["South Pole", -90, 0, "Antarctica"], ["mid-Atlantic", 0, -30, "Atlantic Ocean"], ["Gulf of Guinea (0°, 0°)", 0, 0, "Atlantic Ocean"], ["mid-Pacific", 10, -150, "Pacific Ocean"],
      ["west Pacific", 30, 150, "Pacific Ocean"], ["Indian Ocean", -30, 80, "Indian Ocean"], ["Arabian Sea", 15, 65, "Indian Ocean"], ["North Pole", 90, 0, "Arctic Ocean"], ["off Antarctica", -62, -100, "Southern Ocean"]];
    for (const [n, lat, lon, want] of places) assert.equal(G.regionAt(lat, lon), want, n);
    for (const p of G.POINTS) assert.equal(G.regionAt(p.lat, p.lon), p.ans, `${p.lat},${p.lon}`);
    assert.equal(G.CONT_NAMES.length, 7); assert.equal(G.OCEAN_NAMES.length, 5);
    // every water point on a 1° grid belongs to one of the five drawn ocean regions (no gaps on the map)
    for (let lat = -89.5; lat <= 89.5; lat += 1) for (let lon = -179.5; lon <= 179.5; lon += 1) {
      const land = G.CONT_NAMES.some((n) => G.CONTINENTS[n].some((p) => G.inPoly(lon, lat, p)));
      if (!land) assert.ok(G.OCEAN_NAMES.some((n) => G.OCEANS[n].some((p) => G.inPoly(lon, lat, p))), `uncovered water at ${lat}, ${lon}`);
    }
  });
  test("geo-quiz: key lines, hemispheres, equirectangular projection", () => {
    // Real world: the Equator crosses Africa, South America and (island) Asia; the Prime Meridian crosses Europe, Africa, Antarctica.
    assert.deepEqual(G.continentsOnLat(0), ["Africa", "Asia", "South America"]);
    assert.deepEqual(G.continentsOnLon(0), ["Africa", "Antarctica", "Europe"]);
    const L = Object.fromEntries(G.LINES.map((l) => [l.id, l.value]));
    assert.equal(L.equator, 0); assert.equal(L.prime, 0);
    assert.ok(Math.abs(L.cancer - 23.44) < 0.05 && Math.abs(L.capricorn + 23.44) < 0.05, "tropics at about 23.44°");
    assert.ok(Math.abs(L.arctic - 66.56) < 0.05 && Math.abs(L.antarctic + 66.56) < 0.05, "polar circles at about 66.56°");
    assert.ok(Math.abs(L.arctic + L.cancer - 90) < 0.01, "polar circle = 90° minus the axial tilt");
    assert.deepEqual(G.hemispheres(-25, 135), ["Southern", "Eastern"]);
    assert.deepEqual(G.hemispheres(40, -100), ["Northern", "Western"]);
    assert.equal(G.fmtLat(-30), "30°S"); assert.equal(G.fmtLon(20), "20°E"); assert.equal(G.fmtLon(-74), "74°W");
    assert.deepEqual(G.project(0, 0), [360, 180]); assert.deepEqual(G.project(90, -180), [0, 0]); assert.deepEqual(G.project(-90, 180), [720, 360]);
    // Australia is entirely in the Southern and Eastern Hemispheres on this map
    for (const poly of G.CONTINENTS.Australia) for (const [lon, lat] of poly) assert.ok(lat < 0 && lon > 0);
  });
  test("geo-quiz: questions and answers are consistent", () => {
    for (let seed = 1; seed <= 150; seed++) {
      const r = makeRng(seed);
      for (const mode of ["find", "name", "lines", "coords"]) {
        const q = G.question(r, mode);
        assert.ok(q.answer && q.prompt);
        if (mode !== "find") { assert.equal(q.choices.filter((c) => c === q.answer).length, 1, JSON.stringify(q)); assert.equal(new Set(q.choices).size, q.choices.length); }
        if (mode === "coords") assert.equal(G.regionAt(q.point.lat, q.point.lon), q.answer);
        if (q.point && mode === "lines") assert.equal(q.answer, G.hemiText(q.point.lat, q.point.lon));
      }
      const [c, line, hemi, ocean] = sim.quiz(makeRng(seed));
      assert.equal(choiceText(c), G.regionAt(c.data.lat, c.data.lon));
      assert.equal(choiceText(line), G.LINES.find((l) => l.id === line.data.line).name);
      assert.equal(choiceText(hemi), `${hemi.data.lat > 0 ? "Northern" : "Southern"} and ${hemi.data.lon > 0 ? "Eastern" : "Western"}`);
      assert.equal(choiceText(ocean), ocean.data.ocean);
    }
  });
}

if (M["grammar-lab"]) {
  const G = M["grammar-lab"].model, sim = M["grammar-lab"].default;
  test("grammar-lab: parser accepts correct sentences and names their type", () => {
    const good = {
      "The dog runs.": "simple", "The dogs run quickly in the park.": "simple", "I am tired.": "simple", "The happy girl is brave.": "simple",
      "They were in the park.": "simple", "Yesterday the teacher ran.": "simple", "We often play with our friends.": "simple",
      "The old friend carried my green book across the river!": "simple", "Maya sees him.": "simple",
      "She kicked the ball, and they laughed.": "compound", "The storm was loud, but the dog slept.": "compound", "Leo sings, yet we laugh.": "compound",
      "When the storm was loud, the birds sang.": "complex", "The birds sang when the storm was loud.": "complex", "Although it was old, the tree was green.": "complex",
      "We ran because the dog barked.": null, // "barked" is not a tile: rejected
    };
    for (const [s, type] of Object.entries(good)) {
      const p = G.parseString(s);
      if (type === null) { assert.equal(p.ok, false, s); continue; }
      assert.ok(p.ok, `${s}: ${p.issues.join(" | ")}`); assert.equal(p.type, type, s);
    }
  });
  test("grammar-lab: parser rejects fragments, splices and agreement errors", () => {
    const bad = ["She kicked the ball and they laughed.", "When the storm was loud the birds sang.", "Because the dog ran.", "The dog ran, the girl laughed.",
      "Dog runs.", "The dogs runs.", "He kick the ball.", "Him kicked the ball.", "The girl sees he.", "The dog sleeps the ball.", "Maya finds.",
      "I is tired.", "They was happy.", "The teacher runs yesterday.", "A dogs run.", "Some dog runs.", "The dog runs?", "The dog runs", "The dog.", "Ran quickly across the park.",
      "The dog ran, but the girls laughed, and we ran."];
    for (const s of bad) assert.equal(G.parseString(s).ok, false, "should reject: " + s);
    assert.match(G.parseString("She kicked the ball and they laughed.").issues.join(" "), /comma/);
    assert.match(G.parseString("The dogs runs.").issues.join(" "), /run/);
  });
  test("grammar-lab: subject/predicate spans, features and goals", () => {
    const t = G.tokenize("The tired dog slept quietly under the tree.".replace("quietly", "slowly"));
    const p = G.parse(t);
    assert.ok(p.ok);
    const c = p.clauses[0];
    assert.deepEqual(t.slice(c.subjStart, c.subjEnd), ["The", "tired", "dog"]);
    assert.deepEqual(t.slice(c.subjEnd, c.end), ["slept", "slowly", "under", "the", "tree"]);
    assert.equal(p.adj, 1); assert.equal(p.adv, 1); assert.equal(p.pp, 1); assert.equal(c.tense, "past");
    const cp = G.parseString("She kicked the ball, and they laughed.");
    assert.deepEqual(cp.clauses.map((x) => x.person), ["3sg", "pl"]);
    assert.ok(G.goalMet("agree-sg", G.tokenize("She runs.")) && !G.goalMet("agree-sg", G.tokenize("She ran.")));
    assert.ok(G.goalMet("agree-pl", G.tokenize("They run.")) && G.goalMet("past", G.tokenize("They ran, and we laughed.")) && !G.goalMet("past", G.tokenize("They ran, and we laugh.")));
    assert.ok(G.goalMet("prep", G.tokenize("I sing in the park.")) && !G.goalMet("prep", G.tokenize("I sing.")));
    // many different sentences meet the same goal (rules, not one fixed answer)
    for (const s of ["The dog ran, and the cat slept.", "I laughed, but you sang.", "Maya kicked the ball, so the boys cheered."].slice(0, 2)) assert.ok(G.goalMet("compound", G.tokenize(s)), s);
  });
  test("grammar-lab: generated sentences parse to their type; fragments never do; quiz answers recomputed", () => {
    for (let seed = 1; seed <= 400; seed++) {
      const r = makeRng(seed);
      for (const type of ["simple", "compound", "complex"]) { const tk = G.generate(r, type); const p = G.parse(tk); assert.ok(p.ok && p.type === type, `${type}: ${G.display(tk)} ${p.issues}`); }
      for (const k of ["np", "sub", "vp", "splice"]) assert.equal(G.parse(G.fragment(r, k)).ok, false, k);
      for (const g of G.GOALS) assert.ok(G.goalMet(g.id, G.exampleFor(r, g.id)), g.id);
      const [which, complete, agree, subj, sc] = sim.quiz(makeRng(seed));
      assert.equal(G.parseString(choiceText(which)).type, which.data.want);
      assert.equal(G.parseString(choiceText(which)).ok, true);
      assert.equal(complete.choices.filter((c) => G.parseString(c).ok).length, 1, JSON.stringify(complete.choices));
      assert.equal(G.parseString(choiceText(complete)).ok, true);
      const filled = agree.q.replace(/^.*?: /, "").replace("[[blank]]", choiceText(agree));
      assert.ok(G.parseString(filled).ok, filled);
      assert.equal(agree.choices.filter((c) => G.parseString(agree.q.replace(/^.*?: /, "").replace("[[blank]]", c)).ok).length, 1, agree.q);
      assert.equal(choiceText(subj), subj.data.subj);
      assert.ok(["because", "when", "although", "while", "if"].includes(choiceText(sc)));
    }
  });
}

if (M["poetry-meter"]) {
  const P = M["poetry-meter"].model, sim = M["poetry-meter"].default;
  test("poetry-meter: every line's syllables match its stress pattern; named meters are right", () => {
    for (const L of P.LINES) {
      assert.equal(P.syllablesOf(L).length, L.stress.length, L.text);
      assert.equal(L.syl.replace(/-/g, ""), L.text, "syllable split spells the line");
    }
    const byText = (t) => P.classify(P.LINES.find((l) => l.text.startsWith(t)).stress);
    assert.equal(byText("Shall I compare").name, "iambic pentameter"); // Sonnet 18, the textbook example
    assert.equal(byText("Tyger").foot, "trochee"); assert.equal(byText("Tyger").feet, 4); assert.ok(byText("Tyger").catalectic);
    assert.equal(byText("In the hush").name, "anapestic trimeter");
    assert.equal(byText("Hurrying").name, "dactylic tetrameter");
    assert.equal(byText("Black ships").name, "spondaic trimeter");
    const feet = new Set(P.LINES.map((l) => P.classify(l.stress).foot));
    for (const f of ["iamb", "trochee", "anapest", "dactyl", "spondee"]) assert.ok(feet.has(f), "a line for every foot: " + f);
  });
  test("poetry-meter: classify feet and line lengths", () => {
    const cases = { "01": ["iamb", 1], "0101010101": ["iamb", 5], "10101010": ["trochee", 4], "001001": ["anapest", 2], "100100100": ["dactyl", 3], "1111": ["spondee", 2], "010101010101": ["iamb", 6] };
    for (const [pat, [foot, n]] of Object.entries(cases)) { const c = P.classify(pat); assert.equal(c.foot, foot, pat); assert.equal(c.feet, n, pat); assert.ok(c.exact); }
    assert.deepEqual(P.LENGTHS.slice(1, 7), ["monometer", "dimeter", "trimeter", "tetrameter", "pentameter", "hexameter"]);
    const near = P.classify("0101011101"); assert.equal(near.exact, false); assert.equal(near.foot, "iamb"); assert.equal(near.feet, 5);
    assert.deepEqual(P.scoreTaps("0101", [0, 1, 0, 1]), { right: 4, total: 4, pct: 100 });
    assert.deepEqual(P.scoreTaps("0101", [1, 1, 0, 0]), { right: 2, total: 4, pct: 50 });
    assert.equal(P.dum("01"), "da DUM");
  });
  test("poetry-meter: syllable heuristic on common words", () => {
    const W = { cat: 1, the: 1, snow: 1, make: 1, hopes: 1, jumped: 1, played: 1, kettle: 2, table: 2, candles: 2, river: 2, wanted: 2, boxes: 2, wishes: 2, yellow: 2, quiet: 2,
      garden: 2, today: 2, morning: 2, beautiful: 3, syllable: 3, hurrying: 3, elephant: 3, understand: 3, computer: 3, happily: 3, glittering: 3 };
    for (const [w, n] of Object.entries(W)) assert.equal(P.countSyllables(w), n, w);
    for (const L of P.LINES) assert.equal(P.lineSyllables(L.text).total, L.stress.length, "counter agrees on " + L.text);
    assert.equal(P.lineSyllables("I like to read beside the window light").total, 10);
  });
  test("poetry-meter: quiz answers recomputed", () => {
    for (let seed = 1; seed <= 150; seed++) {
      const [foot, len, scan, count, word] = sim.quiz(makeRng(seed));
      assert.equal(choiceText(foot), foot.data.foot);
      assert.equal(choiceText(len), P.LENGTHS[len.data.n]);
      const c = P.classify(P.LINES[scan.data.line].stress);
      assert.equal(choiceText(scan), `${P.ADJ[c.foot]} ${P.LENGTHS[c.feet]}`);
      assert.equal(count.a.value, P.FEET[count.data.foot].length * count.data.n);
      assert.ok(P.WORD_FEET[word.data.foot].includes(choiceText(word)));
      assert.equal(word.choices.filter((w) => P.WORD_FEET[word.data.foot].includes(w)).length, 1);
    }
  });
}

if (M["listen-speak"]) {
  const L = M["listen-speak"].model, sim = M["listen-speak"].default;
  test("listen-speak: nine languages with 20+ phrases, ten picture words and correct speech tags", () => {
    assert.deepEqual(Object.fromEntries(L.LANG_CODES.map((c) => [c, L.LANGS[c].tag])),
      { es: "es-ES", fr: "fr-FR", de: "de-DE", it: "it-IT", pt: "pt-BR", ja: "ja-JP", zh: "zh-CN", ko: "ko-KR", en: "en-US" });
    for (const c of L.LANG_CODES) {
      const G = L.LANGS[c];
      assert.ok(G.phrases.length >= 20, c);
      assert.equal(G.words.length, 10, c);
      assert.equal(new Set(G.phrases.map((p) => p[0])).size, G.phrases.length, c + " unique phrases");
      if (G.cjk) for (const p of [...G.phrases, ...G.words]) assert.ok(p[p.length > 3 ? 3 : 2], c + " romanization for " + p[0]);
    }
    // spot-check spelling and accents
    const has = (c, t) => L.LANGS[c].phrases.some((p) => p[0] === t) || L.LANGS[c].words.some((p) => p[0] === t);
    for (const [c, t] of [["es", "¿Dónde está el baño?"], ["es", "árbol"], ["fr", "S'il vous plaît."], ["de", "Wie heißt du?"], ["it", "Dov'è il bagno?"], ["pt", "Não entendo."], ["pt", "maçã"], ["ja", "ありがとう"], ["zh", "谢谢"], ["ko", "감사합니다"]]) assert.ok(has(c, t), t);
  });
  test("listen-speak: accent-insensitive comparison, edit distance and similarity", () => {
    assert.equal(L.lev("kitten", "sitting"), 3); assert.equal(L.lev("", "abc"), 3); assert.equal(L.lev("gracias", "gracias"), 0);
    assert.equal(L.normalize("¿Dónde está el baño?"), "donde esta el bano");
    assert.equal(L.normalize("Straße"), "strasse");
    assert.equal(L.normalize("S'il vous plaît."), "sil vous plait");
    assert.ok(Math.abs(L.similarity("grasias", "gracias") - (1 - 1 / 7)) < 1e-12);
    const item = (c, t) => L.LANGS[c].phrases.find((p) => p[0] === t) || L.LANGS[c].words.find((p) => p[0] === t);
    assert.equal(L.score("es", item("es", "¿Cómo estás?"), "como estas"), 1);
    assert.equal(L.score("ja", item("ja", "ありがとう"), "arigatou"), 1);
    assert.equal(L.score("ja", item("ja", "ありがとう"), "ありがとう"), 1);
    assert.equal(L.score("zh", item("zh", "你好"), "ni hao"), 1);
    assert.equal(L.score("ko", item("ko", "감사합니다"), "gamsahamnida"), 1);
    assert.ok(L.passes("es", item("es", "Gracias."), "grasias", "normal"));
    assert.ok(!L.passes("es", item("es", "Gracias."), "grasias", "strict"));
    assert.ok(!L.passes("es", item("es", "Gracias."), "hola", "relaxed"));
    // Japanese voicing marks are not stripped: が and か differ
    assert.notEqual(L.normalize("が", true), L.normalize("か", true));
    const voices = [{ lang: "en-US", name: "a" }, { lang: "es_MX", name: "b" }, { lang: "es-ES", name: "c" }];
    assert.equal(L.pickVoice(voices, "es-ES").name, "c");
    assert.equal(L.pickVoice([{ lang: "es-MX", name: "b" }], "es-ES").name, "b");
    assert.equal(L.pickVoice(voices, "ko-KR"), null);
  });
  test("listen-speak: rounds, scoring and quiz answers", () => {
    for (let seed = 1; seed <= 150; seed++) {
      const r = makeRng(seed);
      const rd = L.makeRound(r, r.pick(L.LANG_CODES), r.pick(["pics", "phrase"]));
      assert.equal(rd.options.length, 4); assert.equal(new Set(rd.options).size, 4); assert.ok(rd.options.includes(rd.target));
      const [mean, which, tag, spell, edits] = sim.quiz(makeRng(seed));
      assert.equal(choiceText(mean), L.LANGS[mean.data.lang].phrases[mean.data.i][1]);
      assert.equal(choiceText(which), L.label(which.data.lang, L.LANGS[which.data.lang].phrases[which.data.i]));
      assert.equal(choiceText(tag), L.LANGS[tag.data.lang].tag);
      assert.ok(spell.a.accept.includes(L.LANGS[spell.data.lang].words[spell.data.i][0].toLowerCase()));
      assert.equal(edits.a.value, L.lev(edits.data.typo, edits.data.word));
    }
    let S = L.initialState();
    S = L.record(S, "pick", true); S = L.record(S, "pick", false);
    assert.equal(S.score, 1); assert.equal(S.tries, 2); assert.equal(S.streak, 0); assert.equal(S.best, 1);
  });
}

/* ====================================================================================
   Part 3: challenges are reachable through the models' own actions
   ==================================================================================== */
const met = (id, s) => M[id].default.challenges.map((c) => c.check(JSON.parse(JSON.stringify(s))));
test("geo-quiz: challenges reachable by answering", () => {
  const G = M["geo-quiz"].model;
  let S = G.initialState();
  const r = makeRng(1);
  for (let k = 0; k < 200; k++) for (const mode of ["find", "name", "lines", "coords"]) { const q = G.question(r, mode); S = G.answer(S, q, q.answer); }
  S = { ...S, probe: { lat: -25, lon: 135 } };
  assert.deepEqual(met("geo-quiz", G.snapshot(S)), [true, true, true, true, true, true]);
  const wrong = G.answer(G.initialState(), G.question(makeRng(2), "find"), "nowhere");
  assert.equal(wrong.score, 0); assert.equal(wrong.streak, 0);
});
test("grammar-lab: challenges reachable by checking sentences; examples earn nothing", () => {
  const G = M["grammar-lab"].model;
  let S = G.initialState();
  const build = (goal, s) => { S = G.check({ ...S, goal, words: G.tokenize(s), example: false }); };
  build("simple", "The dog runs."); build("compound", "The dog ran, and the cat slept."); build("complex", "When the storm was loud, the birds sang.");
  build("adjective", "The tired dog slept slowly under the tree."); build("past", "They ran, but we laughed."); build("agree-sg", "She runs."); build("agree-pl", "They run.");
  assert.deepEqual(met("grammar-lab", G.snapshot(S)), [true, true, true, true, true, true]);
  const ex = G.check({ ...G.initialState(), goal: "compound", words: G.tokenize("The dog ran, and the cat slept."), example: true });
  assert.deepEqual(ex.met, []);
  const no = G.check({ ...G.initialState(), goal: "compound", words: G.tokenize("The dog ran and the cat slept.") });
  assert.deepEqual(no.met, []);
});
test("poetry-meter: challenges reachable by marking lines", () => {
  const P = M["poetry-meter"].model;
  let S = P.initialState();
  for (const k of [0, 6, 9]) { S = { ...S, line: k, marks: [...P.LINES[k].stress].map(Number) }; S = P.check(S, k === 6); }
  S = { ...S, mode: "own", own: "I like to read beside the window light", ownMarks: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1] };
  assert.deepEqual(met("poetry-meter", P.snapshot(S)), [true, true, true, true, true]);
  const half = P.check({ ...P.initialState(), marks: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1] });
  assert.deepEqual(half.perfect, []);
});
test("listen-speak: challenges reachable by recording results", () => {
  const L = M["listen-speak"].model;
  let S = L.initialState();
  for (const lang of ["es", "fr", "ja"]) { S = { ...S, lang }; for (let k = 0; k < 3; k++) S = L.record(S, "pick", true); }
  S = { ...S, rate: 0.7 }; for (let k = 0; k < 3; k++) S = L.record(S, "dict", true, 0.9);
  for (let k = 0; k < 3; k++) S = L.record(S, "speak", true);
  assert.deepEqual(met("listen-speak", L.snapshot(S)), [true, true, true, true, true, true]);
  assert.equal(L.record({ ...L.initialState(), rate: 1 }, "dict", true).slowDict, 0);
});

/* ====================================================================================
   Timeline upgrade: event packs and build-your-own (the original tests live in sims-other)
   ==================================================================================== */
if (M.timeline) {
  const T = M.timeline.model, sim = M.timeline.default;
  test("timeline: packs have unique ids, real years (no year 0) and no tied years", () => {
    const ids = T.ALL.map((e) => e.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(T.ALL.every((e) => Number.isInteger(e.year) && e.year !== 0 && e.text.trim()));
    for (const [k, p] of Object.entries(T.PACKS)) {
      assert.ok(p.ids.length >= 8, k);
      assert.ok(p.ids.every((id) => T.byId(id)), k + " ids resolve");
      const ys = p.ids.map((id) => T.byId(id).year);
      assert.equal(new Set(ys).size, ys.length, k + " has tied years");
    }
    // spot-check well-known dates
    const Y = (id) => T.byId(id).year;
    assert.equal(Y("marathon"), -490); assert.equal(Y("alexander"), -323); assert.equal(Y("augustus"), -27); assert.equal(Y("charlemagne"), 800);
    assert.equal(Y("fallconst"), 1453); assert.equal(Y("dagama"), 1498); assert.equal(Y("constitution"), 1787); assert.equal(Y("civilwar"), 1861);
    assert.equal(Y("nineteenth"), 1920); assert.equal(Y("newton"), 1687); assert.equal(Y("darwin"), 1859); assert.equal(Y("dnahelix"), 1953);
    assert.equal(Y("hangul"), 1446); assert.equal(Y("ghana"), 1957); assert.equal(Y("berlinwall"), 1989); assert.equal(Y("mandela"), 1994);
    assert.equal(T.yearsBetween(Y("augustus"), Y("hadrian")), 148); // 27 BCE -> 122 CE crosses the missing year 0
  });
  test("timeline: pack decks are never pre-solved; build-your-own measuring", () => {
    for (let seed = 1; seed <= 100; seed++) for (const k of Object.keys(T.PACKS)) {
      const d = T.makeDeck(makeRng(seed), 5 + (seed % 2), k);
      assert.ok(d.every((id) => T.PACKS[k].ids.includes(id)) && new Set(d).size === d.length && !T.isOrdered(d));
    }
    let s = T.initial();
    s = T.addCustom(s, "I was born", 2015); s = T.addCustom(s, "Great-grandma was born", 1938); s = T.addCustom(s, "", 2000); s = T.addCustom(s, "Year zero", 0);
    s = T.addCustom(s, "Started school", 2020);
    assert.equal(s.custom.length, 3, "blank text and year 0 are rejected");
    assert.deepEqual(T.sortedCustom(s).map((e) => e.year), [1938, 2015, 2020]);
    s = { ...s, mode: "build", a: s.custom[0].id, b: s.custom[2].id };
    const d = T.describe(s);
    assert.equal(d.years, 5); assert.equal(d.customCount, 3);
    assert.equal(sim.challenges.length, 6);
    assert.equal(sim.challenges[5].check(d), true);
    assert.equal(sim.challenges[5].check(T.initialState()), false);
    const r = T.removeCustom(s, s.custom[0].id);
    assert.equal(r.custom.length, 2); assert.equal(r.a, null);
  });
  test("timeline: fifth quiz question (pack: which came first) is right", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const ps = sim.quiz(makeRng(seed));
      assert.equal(ps.length, 5);
      const q = ps[4];
      assert.equal(q.choices[q.a.index], T.byId(T.sortIds(q.data.ids)[0]).text);
      assert.equal(new Set(q.choices).size, 3);
    }
  });
}
