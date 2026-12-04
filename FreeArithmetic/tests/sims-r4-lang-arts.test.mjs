// Tests for the round-4 language & arts labs in sims/: sentence-diagram, phonics-blender,
// word-builder, note-reader and plate-builder. Run from the app folder:
//   node --test tests/sims-r4-lang-arts.test.mjs
// Part 1: module shape and quizzes. Part 2: each pure model against independently known facts.
// Part 3: challenges are false at the start and reachable through the model's own pure actions.
import test from "node:test";
import assert from "node:assert/strict";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const IDS = ["sentence-diagram", "phonics-blender", "word-builder", "note-reader", "plate-builder"];
const AREA = { "sentence-diagram": ["ela", "grammar"], "phonics-blender": ["ela", "phonics"], "word-builder": ["ela", "vocab"], "note-reader": ["arts", "reading"], "plate-builder": ["health", "nutrition"] };
const GRADE_IDS = new Set(GRADES.map((g) => g.id));
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const SEEDS = 60;

assert.equal(typeof globalThis.document, "undefined");
const M = {};
for (const id of IDS) M[id] = await import(new URL(`../sims/${id}.js`, import.meta.url));
assert.equal(typeof globalThis.document, "undefined", "a sim touched the DOM at import time");

const dollars = (s) => (String(s).replace(/\\\$/g, "").match(/\$/g) || []).length;
const texts = (p) => [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || [])];
const choiceText = (p) => p.choices[p.a.index];
const snap = (id, S) => JSON.parse(JSON.stringify(M[id].model.snapshot(S)));
const checks = (id, S) => M[id].default.challenges.map((c) => c.check(snap(id, S)));

/* ====================================================================================
   Part 1: module shape and quizzes
   ==================================================================================== */
test("sim ids are unique and match file names", () => {
  assert.equal(new Set(IDS.map((id) => M[id].default.id)).size, IDS.length);
  for (const id of IDS) assert.equal(M[id].default.id, id);
});

for (const id of IDS) {
  const sim = M[id].default, model = M[id].model;
  test(`${id}: module shape and catalogue metadata`, async () => {
    for (const k of ["title", "icon", "desc", "lesson"]) assert.ok(typeof sim[k] === "string" && sim[k].trim(), k);
    assert.ok(sim.lesson.length > 400, "lesson explains the concept");
    assert.equal(dollars(sim.lesson) % 2, 0, "balanced $ in lesson");
    assert.ok(!/ixl|khan academy|myplate|food pyramid/i.test(sim.lesson + sim.desc + sim.title), "no product or program names");
    assert.deepEqual([sim.area, sim.category], AREA[id]);
    const subj = await import(`../subjects/${sim.area}/index.js`);
    assert.ok(subj.SUBJECT.categories.some((c) => c.id === sim.category), "category exists in the subject");
    assert.ok(sim.grades.length && sim.grades.every((g) => GRADE_IDS.has(g)) && new Set(sim.grades).size === sim.grades.length, "grades");
    assert.ok(Array.isArray(sim.topics) && sim.topics.length >= 5 && sim.topics.every((t) => t === t.toLowerCase() && t.trim()) && new Set(sim.topics).size === sim.topics.length, "topics");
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
      }
    }
  });
  test(`${id}: no challenge is met on the initial state`, () => {
    for (const [i, ok] of checks(id, model.initialState()).entries()) assert.equal(ok, false, `challenge ${i + 1} true at start`);
  });
}

/* ====================================================================================
   Part 2: models
   ==================================================================================== */
test("sentence-diagram: answer keys are consistent", () => {
  const D = M["sentence-diagram"].model;
  assert.ok(D.SENTENCES.length >= 20, "20+ sentences");
  assert.equal(new Set(D.SENTENCES.map((s) => s.text)).size, D.SENTENCES.length, "no repeated sentences");
  const roleIds = new Set(D.ROLES.map((r) => r.id));
  for (const s of D.SENTENCES) {
    assert.deepEqual(D.validate(s), [], s.text);
    assert.ok(s.words.every((w) => roleIds.has(w.role)), "every word has a role");
    assert.ok(s.words.some((w) => w.role === "S") && s.words.some((w) => w.role === "V" && w.head == null), "subject and verb: " + s.text);
    assert.ok(s.level >= 1 && s.level <= 5);
    const L = D.layout(s);
    assert.ok(L.els.length >= s.words.length && L.box.w > 0 && L.box.h > 0, "layout");
    for (const e of L.els) for (const v of Object.values(e)) if (typeof v === "number") assert.ok(Number.isFinite(v), "finite coords");
    // every word is written somewhere in the diagram exactly once (helping verbs share the verb line)
    const written = L.els.filter((e) => e.t === "text").map((e) => e.s).join(" ").split(" ");
    for (const w of s.words) assert.ok(written.includes(w.w), `${w.w} drawn in ${s.text}`);
  }
  // levels rise through the bank and every feature appears
  const lv = D.SENTENCES.map((s) => s.level);
  assert.deepEqual(lv, lv.slice().sort((a, b) => a - b));
  const feats = D.SENTENCES.map(D.features);
  for (const k of ["prep", "io", "pred", "compound", "helper"]) assert.ok(feats.some((f) => f[k]), k);
  // specific known keys
  const kick = D.SENTENCES.find((s) => s.text === "Leo kicked the ball.");
  assert.deepEqual(kick.words.map((w) => w.role), ["S", "V", "ART", "DO"]);
  const gave = D.SENTENCES.find((s) => s.text.startsWith("Ava gave"));
  assert.equal(gave.words.find((w) => w.role === "IO").w, "brother");
  assert.ok(D.validate({ words: [{ w: "the", role: "ART", head: null }, { w: "dog", role: "S", head: null }] }).length > 0, "invalid key is caught");
  // hidden words are drawn as ? and described in words
  const hidden = D.layout(kick, () => false);
  assert.ok(hidden.els.filter((e) => e.t === "text").every((e) => e.s === "?" || /^\? \?/.test(e.s)));
  assert.match(D.describe(kick, [true, true, false, true]), /ball: direct object belonging to kicked/);
});

test("phonics-blender: word list, decoding, blending and families", () => {
  const P = M["phonics-blender"].model;
  assert.ok(P.WORDS.length >= 300, "300+ words");
  for (const w of P.WORDS) {
    assert.match(w, /^[a-z]+$/);
    const d = P.decompose(w);
    assert.ok(d, "decodable: " + w);
    assert.equal(P.build(d), w);
  }
  for (const w of Object.keys(P.EMOJI)) assert.ok(P.isReal(w), "emoji word in list: " + w);
  assert.ok(Object.keys(P.EMOJI).length >= 60, "many pictures");
  for (const w of P.NONSENSE) assert.equal(P.isReal(w), false, w);
  assert.ok(P.isReal("cat") && P.isReal("ship") && P.isReal("kite") && P.isReal("rain") && !P.isReal("zop"));
  assert.deepEqual(P.decompose("ship"), { onset: "sh", vowel: "i", coda: "p", e: false });
  assert.deepEqual(P.decompose("kite"), { onset: "k", vowel: "i", coda: "t", e: true });
  assert.deepEqual(P.decompose("train"), { onset: "tr", vowel: "ai", coda: "n", e: false });
  assert.deepEqual(P.decompose("hand"), { onset: "h", vowel: "a", coda: "nd", e: false });
  assert.equal(P.kind(P.decompose("cat")), "CVC");
  assert.equal(P.kind(P.decompose("ship")), "CVC", "digraph = one sound");
  assert.equal(P.kind(P.decompose("flag")), "CCVC");
  assert.equal(P.kind(P.decompose("hand")), "CVCC");
  assert.equal(P.kind(P.decompose("kite")), "magic e (CVCe)");
  assert.equal(P.kind(P.decompose("boat")), "vowel team");
  assert.deepEqual(P.segments("str"), ["s", "t", "r"]);
  assert.deepEqual(P.segments("tch"), ["tch"]);
  assert.deepEqual(P.sounds(P.decompose("cat")), ["kuh", "aah", "tuh"]);
  assert.deepEqual(P.sounds(P.decompose("kite")), ["kuh", "eye", "tuh"], "magic e makes the long sound");
  assert.equal(P.blendText(P.decompose("cat")), "kuh... aah... tuh... cat!");
  assert.ok(P.hasDigraph(P.decompose("duck")) && !P.hasDigraph(P.decompose("flag")));
  assert.equal(P.eAllowed({ vowel: "a", coda: "ck" }), false);
  const at = P.FAMILIES.find((f) => f.id === "at");
  const atWords = P.familyWords(at);
  for (const w of ["cat", "hat", "flat", "that"]) assert.ok(atWords.includes(w));
  assert.ok(atWords.every((w) => w.endsWith("at")));
  for (const f of P.FAMILIES) assert.ok(P.familyWords(f).length >= 3, "family -" + f.id);
  // tiles offered at each level are a growing set and every level-1 word can be built at level 1
  assert.ok(P.optionsFor(P.ONSETS, 1).length < P.optionsFor(P.ONSETS, 2).length);
  assert.ok(P.WORDS.filter((w) => P.levelNeeded(P.decompose(w)) === 1).length >= 100);
  // level change resets tiles that are not available
  let S = P.setLevel(P.setPart(P.setLevel(P.initialState(), 3), "vowel", "oa"), 1);
  assert.equal(S.vowel, "a");
  // magic e toggles only when allowed
  S = P.toggleE(P.setLevel(P.initialState(), 2));
  assert.equal(P.build(S), "cate"); assert.equal(P.snapshot(S).real, false);
  S = P.toggleE(P.setPart(P.setPart(P.setLevel(P.initialState(), 2), "onset", "k"), "vowel", "i"));
  assert.equal(P.build(S), "kite"); assert.equal(P.snapshot(S).real, true);
});

test("word-builder: suffix spelling rules on known examples", () => {
  const W = M["word-builder"].model;
  const cases = [["hope", "ing", "hoping", "drop-e"], ["run", "er", "runner", "double"], ["happy", "ness", "happiness", "y-to-i"], ["hope", "ful", "hopeful", "keep-e"],
    ["stop", "ed", "stopped", "double"], ["try", "ed", "tried", "y-to-i"], ["cry", "ing", "crying", "keep-y"], ["play", "ful", "playful", "vowel-y"], ["big", "est", "biggest", "double"],
    ["sad", "ness", "sadness", null], ["see", "ing", "seeing", null], ["create", "ion", "creation", "drop-e"], ["beauty", "ful", "beautiful", "y-to-i"], ["sun", "y", "sunny", "double"],
    ["hop", "ed", "hopped", "double"], ["bake", "er", "baker", "drop-e"], ["agree", "able", "agreeable", null], ["rely", "able", "reliable", "y-to-i"], ["read", "er", "reader", null]];
  for (const [b, s, want, rule] of cases) { const r = W.addSuffix(b, s); assert.equal(r.word, want, `${b}+${s}`); assert.equal(r.rule, rule, `${b}+${s} rule`); }
  assert.equal(W.addSuffix("vis", "ion").word, "vision", "roots do not double");
  assert.equal(W.combine({ prefix: "mis", base: "spell", suffix: "" }).word, "misspell", "prefix never changes the base");
  assert.equal(W.combine({ prefix: "un", base: "happy", suffix: "ness" }).word, "unhappiness");
  assert.equal(W.combine({ prefix: "bio", base: "", suffix: "logy" }).word, "biology");
  // every entry's parts produce its stored spelling, and every base has a meaning
  assert.ok(W.ENTRIES.length >= 200);
  for (const e of W.ENTRIES) { assert.equal(W.combine(e).word, e.word, `${e.prefix}+${e.base}+${e.suffix}`); assert.ok(e.def && e.def.length > 3); }
  for (const b of W.BASES) assert.ok(W.BASE_GLOSS[b], "gloss for " + b);
  assert.equal(new Set(W.ENTRIES.map((e) => e.word)).size, W.ENTRIES.length);
  // lookups: valid words, base words alone, roots alone and nonsense combinations
  const L = W.lookup({ prefix: "inter", base: "rupt", suffix: "ion" });
  assert.ok(L.valid && L.word === "interruption" && L.root);
  assert.ok(W.lookup({ prefix: "", base: "kind", suffix: "" }).valid);
  assert.equal(W.lookup({ prefix: "", base: "rupt", suffix: "" }).valid, false);
  assert.match(W.lookup({ prefix: "", base: "rupt", suffix: "" }).why, /root/);
  const bad = W.lookup({ prefix: "pre", base: "happy", suffix: "est" });
  assert.equal(bad.valid, false); assert.ok(bad.why && !/wrong|bad/i.test(bad.why), "gentle message");
  assert.ok(W.lookup({ prefix: "", base: "hope", suffix: "ing" }).ruleText.includes("Drop the e"));
});

test("note-reader: staff positions name the right notes in both clefs", () => {
  const N = M["note-reader"].model;
  const treble = { 0: "E4", 1: "F4", 2: "G4", 3: "A4", 4: "B4", 5: "C5", 6: "D5", 7: "E5", 8: "F5", "-1": "D4", "-2": "C4", 9: "G5", 10: "A5", 12: "C6", "-4": "A3" };
  const bass = { 0: "G2", 1: "A2", 2: "B2", 3: "C3", 4: "D3", 5: "E3", 6: "F3", 7: "G3", 8: "A3", 9: "B3", 10: "C4", "-2": "E2", "-1": "F2" };
  for (const [p, n] of Object.entries(treble)) { assert.equal(N.noteAt("treble", +p).name, n, "treble " + p); assert.equal(N.posOf("treble", n), +p); }
  for (const [p, n] of Object.entries(bass)) { assert.equal(N.noteAt("bass", +p).name, n, "bass " + p); assert.equal(N.posOf("bass", n), +p); }
  // treble lines E G B D F, spaces F A C E; bass lines G B D F A, spaces A C E G
  assert.equal([0, 2, 4, 6, 8].map((p) => N.noteAt("treble", p).letter).join(""), "EGBDF");
  assert.equal([1, 3, 5, 7].map((p) => N.noteAt("treble", p).letter).join(""), "FACE");
  assert.equal([0, 2, 4, 6, 8].map((p) => N.noteAt("bass", p).letter).join(""), "GBDFA");
  assert.equal([1, 3, 5, 7].map((p) => N.noteAt("bass", p).letter).join(""), "ACEG");
  // middle C: first ledger line below treble = first ledger line above bass
  assert.equal(N.noteAt("treble", -2).name, N.noteAt("bass", 10).name);
  assert.equal(N.ledgers(-2), 1); assert.equal(N.ledgers(12), 2); assert.equal(N.ledgers(4), 0); assert.equal(N.ledgers(-1), 0);
  assert.equal(N.placeName(0), "line 1"); assert.equal(N.placeName(7), "space 4"); assert.equal(N.placeName(-2), "ledger line 1 below the staff");
  assert.equal(N.midiOf("A", 4), 69); assert.equal(N.midiOf("C", 4), 60); assert.equal(N.midiOf("F", 4, 1), 66);
  assert.ok(Math.abs(N.freq(69) - 440) < 1e-9 && Math.abs(N.freq(81) - 880) < 1e-9);
  // random notes stay in the level's range
  const r = makeRng(5);
  for (let i = 0; i < 300; i++) for (const L of N.LEVELS) { const n = N.randomNote(r, L.id, 0); assert.ok(n.pos >= L.lo && n.pos <= L.hi); if (!L.acc) assert.equal(n.acc, 0); }
  // note values and counting in 4/4
  assert.equal(N.beatsOf(["h", "q", "e", "e"]), 4);
  assert.ok(N.fillsMeasure(["w"]) && !N.fillsMeasure(["h", "q"]));
  assert.equal(N.canAdd(["h", "q"], "h"), false); assert.equal(N.canAdd(["h", "q"], "q"), true);
  assert.deepEqual(N.counts(["q", "q", "h"]), ["1", "2", "3-4"]);
  assert.deepEqual(N.counts(["e", "e", "q", "h"]), ["1", "&", "2", "3-4"]);
  assert.deepEqual(N.counts(["w"]), ["1-2-3-4"]);
  // answering
  let S = N.initialState();
  S = N.setMode(S, "drill");
  const right = N.noteAt(S.clef, S.pos).letter;
  S = N.answer(S, right.toLowerCase());
  assert.equal(S.score, 1); assert.equal(S.streak, 1); assert.equal(S.cTreble, 1);
  S = N.answer(S, right === "C" ? "D" : "C");
  assert.equal(S.streak, 0); assert.equal(S.best, 1); assert.equal(S.attempts, 2);
  // timed round ends after 60 ticks and keeps the best score
  S = N.startTimed(S); S = N.answer(S, N.noteAt(S.clef, S.pos).letter);
  for (let i = 0; i < 60; i++) S = N.tick(S);
  assert.equal(S.running, false); assert.equal(S.timedBest, 1);
  assert.equal(N.answer(S, "C"), S, "no answers after time is up");
});

test("plate-builder: food groups, placement and counting", () => {
  const P = M["plate-builder"].model;
  assert.ok(P.FOODS.length >= 40);
  assert.equal(new Set(P.FOODS.map((f) => f.id)).size, P.FOODS.length);
  const gids = new Set(P.GROUPS.map((g) => g.id));
  for (const f of P.FOODS) { assert.ok(f.emoji && f.name); assert.ok(f.groups.every((g) => gids.has(g))); assert.ok(f.fibre >= 0 && f.sugar >= 0 && Number.isFinite(f.fibre + f.sugar)); }
  for (const g of P.GROUPS) assert.ok(P.FOODS.filter((f) => f.groups.length === 1 && f.groups[0] === g.id).length >= 4, "foods in " + g.id);
  // known groups
  assert.deepEqual(P.FOOD.carrot.groups, ["veg"]); assert.deepEqual(P.FOOD.apple.groups, ["fruit"]); assert.deepEqual(P.FOOD.rice.groups, ["grain"]);
  assert.deepEqual(P.FOOD.egg.groups, ["protein"]); assert.deepEqual(P.FOOD.milk.groups, ["dairy"]); assert.deepEqual(P.FOOD.cookie.groups, []);
  assert.equal(P.groupCount(["carrot", "apple", "rice"]), 3);
  assert.equal(P.groupCount(["sandwich"]), 3, "mixed food counts several groups");
  assert.equal(P.groupCount(["carrot", "broccoli"]), 1);
  assert.equal(P.groupCount(["cookie"]), 0);
  // placing
  let S = P.initialState();
  S = P.place(S, "carrot", "fruit");
  assert.equal(S.last.ok, false); assert.equal(P.snapshot(S).items, 0);
  assert.ok(!/bad|junk|unhealthy|fat\b|weight/i.test(S.last.msg), "neutral language");
  S = P.place(S, "carrot", "veg");
  assert.equal(S.last.ok, true);
  S = P.place(S, "pizza", "dairy"); assert.equal(S.last.ok, true, "mixed foods fit any of their groups");
  S = P.place(S, "cookie", "extra"); assert.equal(S.last.ok, true);
  const st = P.snapshot(S);
  assert.equal(st.items, 3); assert.deepEqual(st.groups.slice().sort(), ["dairy", "grain", "veg"]);
  assert.equal(st.fibre, 2 + 2 + 0.5); assert.equal(st.sugar, 0 + 2 + 8);
  S = P.remove(S, "veg", 0); assert.equal(P.snapshot(S).counts.veg, 0);
  // capacity
  let T = P.initialState();
  for (let i = 0; i < 8; i++) T = P.place(T, "peas", "veg");
  assert.equal(P.snapshot(T).counts.veg, P.CAP);
  // feedback language stays neutral and mentions missing groups
  const fb = P.feedback(P.place(P.initialState(), "rice", "grain").placed, 0).join(" ");
  assert.match(fb, /1 of the 5 food groups/); assert.match(fb, /vegetables/);
  for (const t of P.FOODS.map((f) => f.name).concat(fb)) assert.ok(!/\b(bad|junk|unhealthy|diet|calorie|weight)\b/i.test(t), t);
});

/* ====================================================================================
   Part 3: every challenge is reachable through the model's own actions
   ==================================================================================== */
function solveSentence(D, S, si) {
  S = D.setSentence(S, si);
  D.SENTENCES[si].words.forEach((w, i) => { S = D.setRole(S, i, w.role); });
  return D.check(S);
}
test("sentence-diagram: challenges reachable", () => {
  const D = M["sentence-diagram"].model, sim = M["sentence-diagram"].default;
  let S = D.initialState();
  // a wrong answer, or a shown answer, does not count
  S = D.check(D.setRole(S, 0, "V"));
  assert.equal(D.snapshot(S).solvedCount, 0);
  S = D.check(D.reveal(D.setSentence(S, 3)));
  assert.equal(D.snapshot(S).solvedCount, 0);
  S = D.initialState();
  S = solveSentence(D, S, 0);
  assert.deepEqual(checks("sentence-diagram", S), [true, false, false, false, false, false]);
  const idx = (pred) => D.SENTENCES.findIndex((s) => pred(D.features(s)));
  for (const k of ["prep", "io", "pred", "compound"]) S = solveSentence(D, S, idx((f) => f[k]));
  S = solveSentence(D, S, D.SENTENCES.length - 1);
  assert.ok(D.snapshot(S).solvedCount >= 5);
  for (const [i, c] of sim.challenges.entries()) assert.equal(c.check(snap("sentence-diagram", S)), true, `challenge ${i + 1}`);
});

test("phonics-blender: challenges reachable", () => {
  const P = M["phonics-blender"].model, sim = M["phonics-blender"].default;
  let S = P.initialState();
  S = P.blend(S); // cat
  assert.equal(checks("phonics-blender", S)[0], true);
  S = P.setFamily(S, "at");
  for (const o of ["h", "b"]) S = P.blend(P.setPart(S, "onset", o));
  S = P.setFamily(S, null);
  S = P.setLevel(S, 2);
  const make = (w) => { const d = P.decompose(w); return { ...S, onset: d.onset, vowel: d.vowel, coda: d.coda, e: d.e }; };
  S = P.blend(make("ship"));
  S = P.blend(make("hop")); S = P.blend(P.toggleE(S));
  assert.ok(P.snapshot(S).found.includes("hope"));
  S = P.setLevel(S, 3); S = P.blend(make("rain"));
  for (const w of ["dog", "pig", "sun", "bed"]) S = P.blend(make(w));
  for (const [i, c] of sim.challenges.entries()) assert.equal(c.check(snap("phonics-blender", S)), true, `challenge ${i + 1}`);
});

test("word-builder: challenges reachable", () => {
  const W = M["word-builder"].model, sim = M["word-builder"].default;
  let S = W.initialState();
  const make = (prefix, base, suffix) => { S = W.build({ ...S, prefix, base, suffix }); };
  make("pre", "happy", "est"); // not a word: nothing recorded
  assert.equal(W.snapshot(S).foundCount, 0);
  make("un", "kind", "ness"); make("", "hope", "ing"); make("", "run", "er"); make("", "happy", "ness");
  S = W.setLevel(S, 2); make("inter", "rupt", "");
  for (const w of ["teacher", "invisible", "careless"]) { const e = W.entryFor(w); S = W.setTarget(S, w); make(e.prefix, e.base, e.suffix); }
  const st = W.snapshot(S);
  assert.equal(st.targetsHit, 3); assert.ok(st.rules.includes("drop-e") && st.rules.includes("double") && st.rules.includes("y-to-i"));
  for (const [i, c] of sim.challenges.entries()) assert.equal(c.check(snap("word-builder", S)), true, `challenge ${i + 1}`);
});

test("note-reader: challenges reachable", () => {
  const N = M["note-reader"].model, sim = M["note-reader"].default;
  const r = makeRng(11);
  let S = N.newNote(N.setMode(N.initialState(), "drill"), r);
  const ok = () => { S = N.newNote(N.answer(S, N.noteAt(S.clef, S.pos).letter), r); };
  for (let i = 0; i < 5; i++) ok();
  S = N.setClef(S, "bass"); for (let i = 0; i < 5; i++) ok();
  S = N.setLevel(S, 2); S = { ...S, pos: -2 }; ok();
  assert.ok(N.snapshot(S).best >= 8);
  for (const v of ["h", "q", "e", "e"]) S = N.addValue(S, v);
  assert.equal(N.snapshot(S).measureFull, true);
  S = N.addValue(S, "q"); assert.equal(N.snapshot(S).measureBeats, 4, "a full measure takes no more notes");
  S = N.startTimed(S); for (let i = 0; i < 10; i++) ok();
  for (let i = 0; i < 60; i++) S = N.tick(S);
  for (const [i, c] of sim.challenges.entries()) assert.equal(c.check(snap("note-reader", S)), true, `challenge ${i + 1}`);
});

test("plate-builder: challenges reachable", () => {
  const P = M["plate-builder"].model, sim = M["plate-builder"].default;
  let S = P.initialState();
  for (const [f, s] of [["carrot", "veg"], ["broccoli", "veg"], ["peas", "veg"], ["pear", "fruit"], ["oatmeal", "grain"], ["beans", "protein"], ["milk", "dairy"]]) S = P.place(S, f, s);
  S = P.addWater(S);
  const st = P.snapshot(S);
  assert.equal(st.groupsCovered, 5); assert.ok(st.halfFV); assert.ok(st.fibre >= 12 && st.sugar <= 10, JSON.stringify(st));
  for (const [i, c] of sim.challenges.entries()) assert.equal(c.check(snap("plate-builder", S)), true, `challenge ${i + 1}`);
  // too much added sugar fails the label challenge
  for (const f of ["cupcake", "candy"]) S = P.place(S, f, "extra");
  assert.equal(sim.challenges[4].check(snap("plate-builder", S)), false);
});
