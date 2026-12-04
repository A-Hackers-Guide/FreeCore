// Tests for the round-2 life-science simulations in sims/. Run from the app folder:
//   node --test "tests/sims-r2-life.test.mjs"
// Each sim's pure `model` is checked against independent calculations, and every module's contract
// fields, challenges and quiz(r) problems are validated (no DOM is touched at import time).
import test from "node:test";
import assert from "node:assert/strict";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const IDS = ["cell-division", "dna", "pedigree", "osmosis", "predator-prey", "epidemic"];
const MODS = {};
for (const id of IDS) MODS[id] = await import(`../sims/${id}.js`);
const GRADE_IDS = new Set(GRADES.map((g) => g.id));
const CATS = new Set(["method", "physical", "life", "body", "earth", "space", "environment", "chemistry", "physics"]);
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const close = (a, b, tol = 1e-9, msg = "") => assert.ok(Math.abs(a - b) <= tol, `${msg} expected ${b}, got ${a}`);

/* ------------------------------------------------------------ contract */
test("no DOM globals exist in node (imports did not need them)", () => {
  assert.equal(typeof globalThis.document, "undefined");
});

for (const id of IDS) {
  test(`${id}: module fields`, () => {
    const s = MODS[id].default;
    assert.ok(s, "default export");
    assert.equal(s.id, id);
    assert.ok(typeof s.title === "string" && s.title.length > 2);
    assert.equal(s.area, "science");
    assert.ok(CATS.has(s.category), `category ${s.category}`);
    assert.ok(Array.isArray(s.grades) && s.grades.length > 0);
    for (const g of s.grades) assert.ok(GRADE_IDS.has(g), `grade ${g}`);
    assert.ok(typeof s.icon === "string" && s.icon.length > 0);
    assert.ok(typeof s.desc === "string" && s.desc.length > 10);
    assert.ok(typeof s.lesson === "string" && s.lesson.length > 300, "lesson > 300 chars");
    assert.equal(balancedDollars(s.lesson), true, "lesson $ balanced");
    assert.ok(Array.isArray(s.topics) && s.topics.length >= 3, "topics");
    for (const t of s.topics) assert.ok(typeof t === "string" && t.length > 1 && t === t.toLowerCase(), `topic ${t}`);
    assert.equal(new Set(s.topics).size, s.topics.length, "unique topics");
    assert.equal(typeof s.mount, "function");
    assert.equal(typeof s.quiz, "function");
    assert.ok(Array.isArray(s.challenges) && s.challenges.length >= 3 && s.challenges.length <= 6, "3-6 challenges");
    for (const c of s.challenges) {
      assert.ok(typeof c.text === "string" && c.text.length > 3);
      assert.equal(typeof c.check, "function");
      assert.ok(typeof c.hint === "string" && c.hint.length > 3);
    }
    assert.ok(MODS[id].model && typeof MODS[id].model === "object", "exports model");
    assert.ok(!/\bIXL\b|PhET|Khan Academy/i.test(JSON.stringify({ l: s.lesson, d: s.desc, c: s.challenges.map((c) => c.text + c.hint) })), "no third-party names");
  });

  test(`${id}: quiz(r) gives 3-5 valid problems for 60 seeds`, () => {
    const s = MODS[id].default;
    for (let seed = 1; seed <= 60; seed++) {
      const ps = s.quiz(makeRng(seed * 7919 + id.length));
      assert.ok(Array.isArray(ps) && ps.length >= 3 && ps.length <= 5, `seed ${seed}: ${ps && ps.length} problems`);
      for (const p of ps) validProblem(p, `${id} seed ${seed}`);
    }
  });
}

function balancedDollars(str) {
  const n = (String(str).replace(/\\\$/g, "").match(/\$/g) || []).length;
  return n % 2 === 0;
}
function validProblem(p, where) {
  assert.ok(p && typeof p === "object", where);
  const txt = (x) => typeof x === "string" && x.trim().length > 0;
  assert.ok(txt(p.q), `${where}: q`);
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every(txt), `${where}: hints`);
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every(txt), `${where}: steps`);
  assert.ok(p.data && typeof p.data === "object", `${where}: data`);
  assert.ok(p.a && KINDS.has(p.a.kind), `${where}: answer kind ${p.a && p.a.kind}`);
  const all = JSON.stringify(p);
  assert.ok(!/NaN|undefined|Infinity|\[object /.test(all), `${where}: bad text in ${all.slice(0, 300)}`);
  for (const t of [p.q, ...p.hints, ...p.steps, ...(p.choices || [])]) assert.ok(balancedDollars(t), `${where}: unbalanced $ in ${t}`);
  const a = p.a;
  if (a.kind === "num") assert.ok(Number.isFinite(a.value), `${where}: num value`);
  if (a.kind === "frac") assert.ok(Number.isInteger(a.n) && Number.isInteger(a.d) && a.d > 0 && gcd(a.n, a.d) === 1, `${where}: frac`);
  if (a.kind === "text") assert.ok(Array.isArray(a.accept) && a.accept.length && a.accept.every(txt), `${where}: text accept`);
  if (["choice", "multi", "order"].includes(a.kind)) {
    assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 6, `${where}: choices count`);
    assert.ok(p.choices.every(txt), `${where}: choice text`);
    assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate choices ${p.choices}`);
  }
  if (a.kind === "choice") {
    assert.ok(Number.isInteger(a.index) && a.index >= 0 && a.index < p.choices.length, `${where}: choice index`);
    assert.ok(p.data.correct !== undefined, `${where}: data.correct`);
    assert.equal(p.choices.filter((c) => c === p.data.correct).length, 1, `${where}: correct exactly once`);
    assert.equal(p.choices[a.index], p.data.correct, `${where}: index points at correct`);
  }
}

/* ------------------------------------------------------- cell division */
test("cell-division: chromosome & chromatid counts follow the biology", () => {
  const m = MODS["cell-division"].model;
  for (const n2 of [4, 6, 8, 46]) {
    const n = n2 / 2;
    const at = (mode, key) => m.countsAt(mode, n2, key);
    // mitosis: replicate, then split sisters into two identical diploid cells
    assert.deepEqual([at("mitosis", "g1").chromosomes, at("mitosis", "g1").chromatids], [n2, n2]);
    assert.deepEqual([at("mitosis", "metaphase").chromosomes, at("mitosis", "metaphase").chromatids], [n2, 2 * n2]);
    assert.equal(at("mitosis", "anaphase").chromosomes, 2 * n2, "sisters counted separately in anaphase");
    assert.deepEqual([at("mitosis", "telophase").cells, at("mitosis", "telophase").chromosomes, at("mitosis", "telophase").chromatids], [2, n2, n2]);
    // meiosis I: homologues separate; cells haploid with sister chromatids
    assert.deepEqual([at("meiosis", "telophase1").cells, at("meiosis", "telophase1").chromosomes, at("meiosis", "telophase1").chromatids], [2, n, n2]);
    assert.equal(at("meiosis", "anaphase1").chromosomes, n2, "no centromeres split in anaphase I");
    assert.equal(at("meiosis", "anaphase2").chromosomes, n2, "sisters separate in anaphase II (per cell: 2 × n)");
    // meiosis II: four haploid cells with single chromosomes
    assert.deepEqual([at("meiosis", "telophase2").cells, at("meiosis", "telophase2").chromosomes, at("meiosis", "telophase2").chromatids], [4, n, n]);
    // DNA bookkeeping: after S phase the total number of DNA molecules over all cells is constant (2 × 2n)
    for (const mode of ["mitosis", "meiosis"]) {
      const st = m.stages(mode, n2);
      assert.equal(st.length, mode === "mitosis" ? 6 : 10);
      for (const s of st.slice(1)) assert.equal(s.cells * s.chromatids, 2 * n2, `${mode} ${s.key} total DNA`);
      for (const s of st) { const ratio = s.chromatids / s.chromosomes; assert.ok(ratio === 1 || ratio === 2, `${mode} ${s.key} ratio`); }
    }
  }
  assert.equal(m.gameteCombos(23), 8388608);
  assert.equal(m.tetrads(46), 23);
  assert.equal(m.countsAt("mitosis", 4, "nope"), null);
});

test("cell-division: challenges are not met by the starting state", () => {
  const s = MODS["cell-division"].default;
  const init = { mode: "mitosis", n2: 4, stage: "g1", index: 0, cross: false, cells: 1, chromosomes: 4, chromatids: 4, seen: ["mitosis:g1:4"], crossEnd: false, predictions: 0 };
  for (const c of s.challenges) assert.equal(c.check(init), false, c.text);
  assert.ok(s.challenges[0].check({ ...init, stage: "telophase" }));
  assert.ok(s.challenges[1].check({ ...init, mode: "meiosis", n2: 6, stage: "telophase1" }));
  assert.ok(s.challenges[3].check({ ...init, stage: "anaphase" }));
});

/* ----------------------------------------------------------------- dna */
test("dna: the standard genetic code (hand-checked codons + degeneracy)", () => {
  const m = MODS.dna.model;
  const spot = { UUU: "Phe", UUC: "Phe", UUA: "Leu", UUG: "Leu", CUU: "Leu", CUG: "Leu", AUU: "Ile", AUC: "Ile", AUA: "Ile", AUG: "Met", GUU: "Val", GUG: "Val",
    UCU: "Ser", UCG: "Ser", AGU: "Ser", AGC: "Ser", CCC: "Pro", ACG: "Thr", GCA: "Ala", UAU: "Tyr", UAC: "Tyr", UAA: "Stop", UAG: "Stop", UGA: "Stop",
    CAU: "His", CAA: "Gln", CAG: "Gln", AAU: "Asn", AAA: "Lys", AAG: "Lys", GAU: "Asp", GAC: "Asp", GAA: "Glu", GAG: "Glu", UGU: "Cys", UGC: "Cys", UGG: "Trp",
    CGU: "Arg", CGA: "Arg", AGA: "Arg", AGG: "Arg", GGG: "Gly", GGA: "Gly" };
  for (const [c, aa] of Object.entries(spot)) assert.equal(m.codonToAA(c), aa, c);
  assert.equal(m.codonToAA("ATG"), "Met", "DNA letters accepted");
  const all = [];
  for (const a of "UCAG") for (const b of "UCAG") for (const c of "UCAG") all.push(a + b + c);
  assert.equal(Object.keys(m.CODON_TABLE).length, 64);
  const tally = {};
  for (const c of all) { const aa = m.codonToAA(c); assert.ok(aa, c); tally[aa] = (tally[aa] || 0) + 1; }
  assert.equal(Object.keys(tally).length, 21, "20 amino acids + stop");
  assert.deepEqual(tally, { Ala: 4, Arg: 6, Asn: 2, Asp: 2, Cys: 2, Gln: 2, Glu: 2, Gly: 4, His: 2, Ile: 3, Leu: 6, Lys: 2, Met: 1, Phe: 2, Pro: 4, Ser: 6, Thr: 4, Trp: 1, Tyr: 2, Val: 4, Stop: 3 });
  for (const aa of Object.keys(tally)) assert.ok(m.AA_NAME[aa], `name for ${aa}`);
});

test("dna: complement, transcription and translation", () => {
  const m = MODS.dna.model, r = makeRng(42);
  const pair = { A: "T", T: "A", C: "G", G: "C" };
  for (let i = 0; i < 200; i++) {
    const s = Array.from({ length: r.int(1, 40) }, () => r.pick(["A", "C", "G", "T"])).join("");
    const c = m.complement(s);
    assert.equal(c, [...s].map((b) => pair[b]).join(""));
    assert.equal(m.complement(c), s, "double complement");
    const mr = m.transcribe(s);
    assert.equal(mr, c.replace(/T/g, "U"), "mRNA = coding strand with U");
    assert.ok(!/T/.test(mr));
    assert.equal(m.templateFromMRNA(mr), s, "round trip");
  }
  assert.equal(m.complement("at-gc x"), "TACG", "cleans input");
  const t = m.translate("CCAUGUUUGGCUAAGG");
  assert.equal(t.start, 2);
  assert.deepEqual(t.aas, ["Met", "Phe", "Gly"]);
  assert.ok(t.stopped);
  assert.deepEqual(m.translate("CCCGGG").aas, []);
  assert.equal(m.translate("CCCGGG").start, -1);
  const open = m.translate("AUGAAAGG");
  assert.deepEqual(open.aas, ["Met", "Lys"]); assert.equal(open.stopped, false);
  // random genes: start codon, n sense codons, one stop
  for (let seed = 1; seed <= 100; seed++) {
    const rr = makeRng(seed), n = rr.int(3, 9), g = m.randomGene(rr, n), tr = m.translate(m.transcribe(g));
    assert.ok(tr.start >= 0 && tr.start <= 3 && tr.stopped, `gene ${g}`);
    assert.equal(tr.aas.length, n + 1);
    assert.equal(tr.aas[0], "Met");
  }
});

test("dna: mutation classification", () => {
  const m = MODS.dna.model;
  const tpl = m.templateFromMRNA("CC" + "AUG" + "GAA" + "UUU" + "UAA" + "GG"); // Met-Glu-Phe-stop after a 2-base lead
  const mrnaBase = (b) => m.templateFromMRNA(b); // template base for a wanted mRNA base
  const sub = (pos, mrnaB) => m.classifyMutation(tpl, { type: "sub", pos, base: mrnaBase(mrnaB) });
  assert.equal(sub(7, "G").kind, "silent", "GAA→GAG Glu"); // codon 2 third base at index 2+3+2
  assert.equal(sub(5, "U").kind, "nonsense", "GAA→UAA stop");
  assert.equal(sub(6, "C").kind, "missense", "GAA→GCA Ala");
  assert.deepEqual(sub(6, "C").after, ["Met", "Ala", "Phe"]);
  assert.equal(sub(0, "A").kind, "noncoding", "lead region");
  assert.equal(sub(15, "A").kind, "noncoding", "after the stop");
  assert.equal(sub(12, "C").kind, "missense", "stop lost (UAA→CAA)");
  assert.equal(m.classifyMutation(tpl, { type: "del", pos: 6 }).kind, "frameshift");
  assert.equal(m.classifyMutation(tpl, { type: "ins", pos: 9, base: "A" }).kind, "frameshift");
  assert.equal(m.classifyMutation(tpl, { type: "ins", pos: 2, base: "A" }).kind, "noncoding", "before the start codon");
  assert.equal(m.classifyMutation(tpl, { type: "del", pos: 0 }).kind, "noncoding");
  assert.equal(m.classifyMutation("GGGCCC", { type: "sub", pos: 1, base: "A" }).kind, "noncoding", "no start codon");
  assert.equal(m.applyMutation("AAAA", { type: "ins", pos: 4, base: "G" }), "AAAAG");
  // independent check over many random substitutions: compare amino acids codon by codon
  const r = makeRng(7);
  for (let i = 0; i < 300; i++) {
    const g = m.randomGene(r, 5), tr = m.translate(m.transcribe(g));
    const pos = r.int(tr.start, tr.end - 1), base = r.pick(["A", "C", "G", "T"].filter((b) => b !== g[pos]));
    const res = m.classifyMutation(g, { type: "sub", pos, base });
    const off = tr.start + 3 * Math.floor((pos - tr.start) / 3);
    const a = m.codonToAA(m.transcribe(g.slice(off, off + 3))), b = m.codonToAA(m.transcribe(res.template.slice(off, off + 3)));
    const want = a === b ? "silent" : b === "Stop" ? "nonsense" : "missense";
    assert.equal(res.kind, want, `${g} pos ${pos} → ${base}`);
  }
});

test("dna: challenges are not met by the starting state", () => {
  const s = MODS.dna.default;
  const init = { template: "TACGGT", mrna: "AUGCCA", protein: ["Met", "Pro"], stopped: false, built: 0, builtByHand: false, transcribed: false, translated: false, kinds: [], last: null, mistakes: 0 };
  for (const c of s.challenges) assert.equal(c.check(init), false, c.text);
  assert.ok(s.challenges[2].check({ ...init, kinds: ["silent"] }));
});

/* ------------------------------------------------------------ pedigree */
// Independent checker: enumerate EVERY combination of phenotype-compatible genotypes (no backtracking),
// then test Mendelian transmission for each child.
function bruteConsistent(ped, mode) {
  const genos = (sex) => (mode === "XR" && sex === "M" ? [0, 1] : [0, 1, 2]);
  const shows = (sex, k) => (mode === "AD" ? k > 0 : mode === "AR" ? k === 2 : sex === "M" ? k === 1 : k === 2);
  const opts = ped.map((p) => genos(p.sex).filter((k) => shows(p.sex, k) === !!p.affected));
  if (opts.some((o) => !o.length)) return false;
  const pass = (k) => (k === 0 ? [0] : k === 2 ? [1] : [0, 1]);
  const ok = (ks) => ped.every((p, i) => {
    if (p.father == null) return true;
    const f = ks[p.father], mo = ks[p.mother], c = ks[i];
    if (mode === "XR") return p.sex === "M" ? pass(mo).includes(c) : pass(mo).some((b) => b + f === c);
    return pass(f).some((a) => pass(mo).some((b) => a + b === c));
  });
  const idx = ped.map(() => 0);
  for (;;) {
    if (ok(idx.map((j, i) => opts[i][j]))) return true;
    let i = 0;
    while (i < idx.length && idx[i] === opts[i].length - 1) { idx[i] = 0; i++; }
    if (i === idx.length) return false;
    idx[i]++;
  }
}

test("pedigree: generated families are consistent with their mode (independent brute force)", () => {
  const m = MODS.pedigree.model;
  for (const mode of m.MODES) {
    for (let seed = 1; seed <= 30; seed++) {
      const ped = m.generate(mode, makeRng(seed * 101 + mode.length));
      assert.ok(ped.length >= 9 && ped.length <= 20, `size ${ped.length}`);
      ped.forEach((p, i) => { if (p.father != null) { assert.ok(p.father < i && p.mother < i, "parents first"); assert.equal(ped[p.father].sex, "M"); assert.equal(ped[p.mother].sex, "F"); } });
      assert.ok(ped.filter((p) => p.affected).length >= 1);
      assert.ok(bruteConsistent(ped, mode), `${mode} seed ${seed} inconsistent with its own mode`);
      assert.ok(m.checkAssignment(ped, mode, ped.map((p) => p.k)), "true genotypes pass");
      const brute = m.MODES.filter((mm) => bruteConsistent(ped, mm));
      assert.deepEqual(m.consistentModes(ped), brute, `${mode} seed ${seed} consistent set`);
      // possibleGenotypes: the true genotype is always among the possibilities
      const poss = m.possibleGenotypes(ped, mode);
      ped.forEach((p, i) => assert.ok(poss[i].includes(p.k), `possible genotypes for ${i}`));
    }
  }
});

test("pedigree: classic tell-tale families", () => {
  const m = MODS.pedigree.model;
  const fam = (fa, mo, kids) => [{ sex: "M", father: null, mother: null, affected: fa }, { sex: "F", father: null, mother: null, affected: mo }, ...kids.map(([sex, aff]) => ({ sex, father: 0, mother: 1, affected: aff }))];
  // unaffected parents, affected son: recessive possible, dominant not
  let p = fam(false, false, [["M", true], ["F", false]]);
  assert.deepEqual(m.consistentModes(p), ["AR", "XR"]);
  // unaffected parents, affected daughter: X-linked recessive impossible too
  p = fam(false, false, [["F", true]]);
  assert.deepEqual(m.consistentModes(p), ["AR"]);
  assert.match(m.ruleOutReason(p, "XR"), /daughter/);
  // two affected parents with an unaffected child: not recessive
  p = fam(true, true, [["F", false]]);
  assert.deepEqual(m.consistentModes(p), ["AD"]);
  // affected mother, unaffected son: not X-linked recessive
  p = fam(false, true, [["M", false], ["F", false]]);
  assert.ok(!m.consistentModes(p).includes("XR"));
  for (const q of [fam(false, false, [["F", true]]), fam(true, true, [["F", false]]), fam(false, true, [["M", false]])]) for (const mode of m.MODES) assert.equal(m.isConsistent(q, mode), bruteConsistent(q, mode));
});

test("pedigree: probability of an affected child", () => {
  const m = MODS.pedigree.model;
  close(m.probAffected("AR", 1, 1), 0.25); close(m.probAffected("AR", 2, 1), 0.5); close(m.probAffected("AR", 2, 2), 1); close(m.probAffected("AR", 0, 2), 0);
  close(m.probAffected("AD", 1, 0), 0.5); close(m.probAffected("AD", 1, 1), 0.75); close(m.probAffected("AD", 2, 0), 1); close(m.probAffected("AD", 0, 0), 0);
  close(m.probAffected("XR", 0, 1, "M"), 0.5); close(m.probAffected("XR", 0, 1, "F"), 0); close(m.probAffected("XR", 0, 1), 0.25);
  close(m.probAffected("XR", 1, 1, "F"), 0.5); close(m.probAffected("XR", 1, 0, "F"), 0); close(m.probAffected("XR", 1, 2, "M"), 1);
  // independent Punnett enumeration for autosomal modes
  for (const mode of ["AD", "AR"]) for (const fk of [0, 1, 2]) for (const mk of [0, 1, 2]) {
    const fa = [fk >= 1 ? 1 : 0, fk === 2 ? 1 : 0], mo = [mk >= 1 ? 1 : 0, mk === 2 ? 1 : 0];
    let aff = 0;
    for (const a of fa) for (const b of mo) aff += mode === "AD" ? (a + b > 0) : (a + b === 2);
    close(m.probAffected(mode, fk, mk), aff / 4, 1e-12, `${mode} ${fk}x${mk}`);
  }
  assert.equal(m.genoLabel("XR", "M", 1), "XᵃY");
  assert.equal(m.genoLabel("AR", "F", 2), "aa");
  assert.equal(m.genoLabel("AD", "F", 1), "Aa");
});

test("pedigree: challenges are not met by the starting state", () => {
  const s = MODS.pedigree.default;
  const init = { mode: "AR", mystery: false, generated: ["AR"], mysterySolved: 0, genoSolved: false, genoMode: "AR", people: 12, consistent: ["AR"], riskFound: false };
  for (const c of s.challenges) assert.equal(c.check(init), false, c.text);
  assert.ok(s.challenges[0].check({ ...init, generated: ["AR", "XR", "AD"] }));
});

/* ------------------------------------------------------------- osmosis */
test("osmosis: water flow direction and equilibria", () => {
  const m = MODS.osmosis.model;
  assert.equal(m.netWaterFlow(0.1, 0.5), 1);
  assert.equal(m.netWaterFlow(0.5, 0.1), -1);
  assert.equal(m.netWaterFlow(0.3, 0.3), 0);
  const r = makeRng(11);
  for (let i = 0; i < 300; i++) {
    const cL = r.float(0.01, 1), cR = r.float(0.01, 1), VL = r.float(0.2, 3), VR = r.float(0.2, 3);
    const e = m.equilibriumWater(cL, VL, cR, VR);
    close(e.VL + e.VR, VL + VR, 1e-9, "total volume");
    close(e.c * e.VL, cL * VL, 1e-9, "left solute kept");
    close(e.c * e.VR, cR * VR, 1e-9, "right solute kept");
    close((cL * VL) / e.VL, (cR * VR) / e.VR, 1e-9, "equal concentrations");
    if (cL < cR) assert.ok(e.VR > VR - 1e-12, "water moved right"); // water joins the concentrated side
    const s = m.equilibriumSolute(cL, VL, cR, VR);
    assert.equal(s.VL, VL); assert.equal(s.VR, VR);
    close(s.c * (VL + VR), cL * VL + cR * VR, 1e-9);
  }
  const e = m.equilibriumWater(0.2, 1, 0.6, 1);
  close(e.VL, 0.5); close(e.VR, 1.5); close(e.c, 0.4);
});

test("osmosis: tonicity and cell outcomes", () => {
  const m = MODS.osmosis.model;
  assert.equal(m.tonicity(0.3, 0.1), "hypotonic");
  assert.equal(m.tonicity(0.3, 0.3), "isotonic");
  assert.equal(m.tonicity(0.3, 0.6), "hypertonic");
  assert.deepEqual(m.cellOutcome("rbc", 0.3, 0.3), { tonicity: "isotonic", water: "none", result: "normal" });
  assert.equal(m.cellOutcome("rbc", 0.3, 0.6).result, "shrivelled");
  assert.equal(m.cellOutcome("rbc", 0.3, 0.25).result, "swollen");
  assert.equal(m.cellOutcome("rbc", 0.3, 0.05).result, "burst");
  assert.equal(m.cellOutcome("rbc", 0.3, 0.05).water, "in");
  assert.equal(m.cellOutcome("plant", 0.3, 0.05).result, "turgid");
  assert.equal(m.cellOutcome("plant", 0.3, 0.3).result, "flaccid");
  assert.equal(m.cellOutcome("plant", 0.3, 0.5).result, "plasmolysed");
  assert.equal(m.cellOutcome("plant", 0.3, 0.5).water, "out");
  close(m.volumeFactor(0.3, 0.15), 2);
});

test("osmosis: challenges are not met by the starting state", () => {
  const s = MODS.osmosis.default;
  const init = { tab: "tank", membrane: "water", VL: 1, VR: 1, maxVL: 1, nL: 10, nR: 10, cL: 10, cR: 10, equalized: false, t: 0, cell: "rbc", outside: 0.45, tonicity: "hypertonic", result: "shrivelled", seenCells: [] };
  for (const c of s.challenges) assert.equal(c.check(init), false, c.text);
  assert.ok(s.challenges[4].check({ ...init, cell: "plant", result: "plasmolysed" }));
});

/* ------------------------------------------------------- predator-prey */
test("predator-prey: Lotka–Volterra equilibrium is stationary and orbits conserve the invariant", () => {
  const m = MODS["predator-prey"].model;
  const r = makeRng(5);
  for (let i = 0; i < 20; i++) {
    const p = { a: r.float(0.3, 2), b: r.float(0.005, 0.05), c: r.float(0.1, 1.5), d: r.float(0.002, 0.03) };
    const e = m.equilibrium(p);
    close(e.x, p.c / p.d, 1e-12); close(e.y, p.a / p.b, 1e-12);
    const [dx, dy] = m.lvDeriv([e.x, e.y], p);
    close(dx, 0, 1e-9 * e.x); close(dy, 0, 1e-9 * e.y);
    let y = [e.x, e.y];
    for (let k = 0; k < 2000; k++) y = m.lvStep(y, p, 0.01);
    close(y[0], e.x, 1e-6 * e.x, "x stays"); close(y[1], e.y, 1e-6 * e.y, "y stays");
    // off equilibrium: populations move, but V = d·x − c·ln x + b·y − a·ln y is conserved
    const y0 = [e.x * 0.6, e.y * 1.3], V0 = m.lvInvariant(y0, p);
    const run = m.simulateLV(p, y0, 30, 0.01);
    const last = run[run.length - 1];
    close(last[0], 30, 1e-9);
    assert.ok(Math.abs(m.lvInvariant([last[1], last[2]], p) - V0) < 1e-6 * Math.abs(V0) + 1e-7, "invariant drift");
    assert.ok(run.some((q) => Math.abs(q[1] - y0[0]) > 0.05 * y0[0]), "it actually moves");
  }
  // rk4 is 4th-order on y' = y
  const one = m.rk4((y) => [y[0]], [1], 0.1)[0];
  close(one, 1 + 0.1 + 0.01 / 2 + 0.001 / 6 + 0.0001 / 24, 1e-12);
});

test("predator-prey: logistic solution", () => {
  const m = MODS["predator-prey"].model;
  for (const [N0, r, K] of [[10, 0.5, 300], [2, 1.2, 50], [100, 0.1, 500], [400, 0.3, 200]]) {
    close(m.logistic(0, N0, r, K), N0, 1e-9);
    close(m.logistic(500, N0, r, K), K, 1e-6);
    // numerical integration of dN/dt = rN(1 − N/K) agrees with the formula
    let N = N0;
    for (let i = 0; i < 1000; i++) N = m.rk4(([v]) => [m.logisticDeriv(v, r, K)], [N], 0.01)[0];
    close(N, m.logistic(10, N0, r, K), 1e-6 * K);
    if (N0 < K) { const target = (N0 + K) / 2; close(m.logistic(m.logisticTimeTo(target, N0, r, K), N0, r, K), target, 1e-9 * K); }
  }
  // fastest growth at K/2
  const K = 300, r = 0.7, rates = [...Array(301).keys()].map((N) => m.logisticDeriv(N, r, K));
  assert.equal(rates.indexOf(Math.max(...rates)), 150);
});

test("predator-prey: challenges are not met by the starting state", () => {
  const s = MODS["predator-prey"].default;
  const init = { mode: "lv", t: 0, a: 1, b: 0.02, c: 0.6, eff: 0.5, d: 0.01, x0: 40, y0: 20, x: 40, y: 20, eqX: 60, eqY: 50, r: 0.5, K: 300, N0: 10, N: null, reachedK: false };
  for (const c of s.challenges) assert.equal(c.check(init), false, c.text);
  assert.ok(s.challenges[1].check({ ...init, x0: 60, y0: 50, t: 10 }));
  assert.ok(s.challenges[2].check({ ...init, eqX: 151 }));
});

/* ------------------------------------------------------------ epidemic */
test("epidemic: SIR conserves S+I+R, final size and peak match the formulas", () => {
  const m = MODS.epidemic.model;
  for (const [beta, D, v] of [[0.4, 7, 0], [0.3, 5, 0.2], [0.6, 10, 0.5], [0.25, 6, 0], [0.5, 7, 0.1]]) {
    const p = { beta, gamma: 1 / D }, N = 1000, I0 = 1, Rv = v * N;
    let y = [N - I0 - Rv, I0, Rv], ye = y.slice(), peak = I0;
    for (let k = 0; k < 4000; k++) {
      y = m.sirStep(y, p, 0.1, N); ye = m.sirEuler(ye, p, 0.1, N); peak = Math.max(peak, y[1]);
      close(y[0] + y[1] + y[2], N, 1e-8, "RK4 total"); close(ye[0] + ye[1] + ye[2], N, 1e-8, "Euler total");
      assert.ok(y[0] >= -1e-9 && y[1] >= -1e-9 && y[2] >= -1e-9);
    }
    const R0 = m.R0of(beta, 1 / D), s0 = (N - I0 - Rv) / N;
    close(R0, beta * D, 1e-12);
    const sInf = m.finalSize(R0, s0, Rv / N);
    close(Math.log(s0 / sInf), R0 * (1 - sInf - Rv / N), 1e-9, "final-size relation");
    close(y[0] / N, sInf, 2e-4, `simulated s∞ for R0=${R0}`);
    close(peak / N, m.peakInfected(R0, s0, I0 / N), 2e-3, "peak");
  }
  // R0 below 1: the infected count only falls
  let y = [990, 10, 0];
  for (let k = 0; k < 100; k++) { const n = m.sirStep(y, { beta: 0.1, gamma: 0.2 }, 0.1); assert.ok(n[1] < y[1]); y = n; }
  assert.equal(m.finalSize(0.8, 1, 0), 1, "no outbreak without infected when R0 < 1");
});

test("epidemic: herd immunity threshold and transmission rate", () => {
  const m = MODS.epidemic.model;
  close(m.herdThreshold(2), 0.5); close(m.herdThreshold(4), 0.75); close(m.herdThreshold(1.25), 0.2);
  assert.equal(m.herdThreshold(0.9), 0); assert.equal(m.herdThreshold(1), 0);
  close(m.betaOf(8, 0.05), 0.4); close(m.betaOf(10, 0.05, 0.4), 0.3);
  // vaccinating exactly the threshold makes the effective number R0·s equal 1
  for (const R0 of [1.5, 2.8, 5, 12]) close(R0 * (1 - m.herdThreshold(R0)), 1, 1e-12);
  // above the threshold an introduced case cannot grow
  const R0 = 3, v = m.herdThreshold(R0) + 0.05, N = 1000;
  const run = m.simulateSIR({ beta: 0.3, gamma: 0.1 }, [N * (1 - v) - 5, 5, N * v], 60);
  for (let i = 1; i < run.length; i++) assert.ok(run[i][2] <= run[i - 1][2] + 1e-9, "infected never grows");
});

test("epidemic: challenges are not met by the starting state", () => {
  const s = MODS.epidemic.default;
  const init = { day: 0, ended: false, R0: 2.8, beta: 0.4, gamma: 1 / 7, herd: 1 - 1 / 2.8, v: 0, prot: 0, contacts: 8, days: 7, odePeak: 0.28, finalAttack: 3 / 240, agentPeak: 3 / 240 };
  for (const c of s.challenges) assert.equal(c.check(init), false, c.text);
  assert.ok(s.challenges[3].check({ ...init, v: 0.7, ended: true, day: 12 }));
  assert.ok(s.challenges[4].check({ ...init, ended: true, day: 90, finalAttack: 0.88 }));
});
