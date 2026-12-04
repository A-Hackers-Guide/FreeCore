// Tests for the chemistry & biology simulations in sims/. Run from the app folder:
//   node --test "tests/sims-chem-bio.test.mjs"
// Each sim's pure `model` is checked against independent calculations, and every module's contract
// fields, challenges and quiz(r) problems are validated (no DOM is touched at import time).
import test from "node:test";
import assert from "node:assert/strict";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";
import { ELEMENTS } from "../subjects/science/physical.js";

const IDS = ["atom", "ptable", "reactions", "molecules", "ph", "solutions", "cell", "punnett", "foodweb", "body", "natural-selection", "photosynthesis"];
const MODS = {};
for (const id of IDS) MODS[id] = await import(`../sims/${id}.js`);
const GRADE_IDS = new Set(GRADES.map((g) => g.id));
const CATS = new Set(["chemistry", "life", "body", "environment"]);
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const close = (a, b, tol = 1e-9, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} expected ${b}, got ${a}`);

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
    assert.ok(typeof s.lesson === "string" && s.lesson.length > 100);
    assert.equal(typeof s.mount, "function");
    assert.equal(typeof s.quiz, "function");
    assert.ok(Array.isArray(s.challenges) && s.challenges.length >= 3 && s.challenges.length <= 6, "3-6 challenges");
    for (const c of s.challenges) {
      assert.ok(typeof c.text === "string" && c.text.length > 3);
      assert.equal(typeof c.check, "function");
      assert.ok(typeof c.hint === "string" && c.hint.length > 3);
    }
    assert.ok(MODS[id].model && typeof MODS[id].model === "object", "exports model");
  });

  test(`${id}: quiz(r) gives 3-5 valid problems for 50 seeds`, () => {
    const s = MODS[id].default;
    for (let seed = 1; seed <= 50; seed++) {
      const ps = s.quiz(makeRng(seed * 7919 + id.length));
      assert.ok(Array.isArray(ps) && ps.length >= 3 && ps.length <= 5, `seed ${seed}: ${ps && ps.length} problems`);
      for (const p of ps) validProblem(p, `${id} seed ${seed}`);
    }
  });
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
  const a = p.a;
  if (a.kind === "num") assert.ok(Number.isFinite(a.value), `${where}: num value`);
  if (a.kind === "frac") assert.ok(Number.isInteger(a.n) && Number.isInteger(a.d) && a.d > 0 && gcd(a.n, a.d) === 1, `${where}: frac`);
  if (["choice", "multi", "order"].includes(a.kind)) {
    assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 6, `${where}: choices count`);
    assert.ok(p.choices.every(txt), `${where}: choice text`);
    assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate choices ${p.choices}`);
  }
  if (a.kind === "choice") {
    assert.ok(Number.isInteger(a.index) && a.index >= 0 && a.index < p.choices.length, `${where}: choice index`);
    if (p.data.correct !== undefined) assert.equal(p.choices.filter((c) => c === p.data.correct).length, 1, `${where}: correct exactly once`);
    if (p.data.correct !== undefined) assert.equal(p.choices[a.index], p.data.correct, `${where}: index points at correct`);
  }
  if (a.kind === "multi") {
    assert.ok(a.indices.length >= 1 && a.indices.every((i) => Number.isInteger(i) && i >= 0 && i < p.choices.length), `${where}: multi`);
    assert.equal(new Set(a.indices).size, a.indices.length);
  }
  if (a.kind === "order") assert.deepEqual([...a.order].sort((x, y) => x - y), p.choices.map((_, i) => i), `${where}: order permutation`);
}

/* --------------------------------------------------------------- atom */
test("atom: element, charge, mass number, notation, shells, stability", () => {
  const m = MODS.atom.model;
  assert.equal(m.element(6).sym, "C");
  assert.equal(m.element(0), null);
  assert.equal(m.massNumber(6, 7), 13);
  assert.equal(m.charge(8, 10), -2);
  assert.equal(m.charge(11, 10), 1);
  assert.equal(m.ionSymbol(8, 10), "O2-");
  assert.equal(m.ionSymbol(11, 10), "Na+");
  assert.equal(m.ionSymbol(13, 10), "Al3+");
  assert.equal(m.ionSymbol(17, 18), "Cl-");
  assert.equal(m.ionSymbol(6, 6), "C");
  assert.equal(m.isotopeName(6, 7), "Carbon-13");
  assert.deepEqual(m.notation(6, 8, 6), { A: 14, Z: 6, sym: "C", charge: "" });
  assert.deepEqual(m.notation(26, 30, 24), { A: 56, Z: 26, sym: "Fe", charge: "2+" });
  assert.deepEqual(m.shells(11), [2, 8, 1]);
  assert.deepEqual(m.shells(20), [2, 8, 8, 2]);
  assert.deepEqual(m.shells(0), []);
  assert.equal(m.stability(6, 6).kind, "stable");
  assert.equal(m.stability(6, 8).kind, "radioactive");
  assert.equal(m.stability(1, 5).kind, "unstable");
  assert.equal(m.stability(0, 2).kind, "none");
  assert.equal(m.ionKind(8, 10), "negative ion (anion)");
  // stable isotope lists are sensible: A >= Z and the standard atomic mass lies within the stable range (±1)
  for (const [z, list] of Object.entries(m.STABLE)) {
    const el = ELEMENTS[z - 1];
    for (const A of list) assert.ok(A >= Number(z), `${el.sym}-${A}`);
    assert.ok(el.mass >= Math.min(...list) - 1 && el.mass <= Math.max(...list) + 1, `${el.sym} mass ${el.mass} vs ${list}`);
  }
  const ch = MODS.atom.default.challenges;
  assert.ok(ch[1].check({ p: 6, n: 7, e: 6, stable: true }));
  assert.ok(!ch[1].check({ p: 6, n: 6, e: 6, stable: true }));
  assert.ok(ch[2].check({ p: 11, n: 12, e: 10, stable: true }));
});

/* ------------------------------------------------------------- ptable */
test("ptable: data sizes, configurations and trends", () => {
  const m = MODS.ptable.model;
  for (const el of ELEMENTS) {
    const cm = m.configMap(el.z);
    assert.equal(Object.values(cm).reduce((a, b) => a + b, 0), el.z, `electrons for ${el.sym}`);
    for (const [sub, n] of Object.entries(cm)) assert.ok(n >= 0 && n <= { s: 2, p: 6, d: 10, f: 14 }[sub[1]], `${el.sym} ${sub}${n}`);
  }
  assert.equal(m.config(26), "[Ar] 3d6 4s2");
  assert.equal(m.config(24), "[Ar] 3d5 4s1");
  assert.equal(m.config(29), "[Ar] 3d10 4s1");
  assert.equal(m.config(8), "[He] 2s2 2p4");
  assert.equal(m.config(1), "1s1");
  // fluorine is the most electronegative; caesium/francium the least
  const ens = ELEMENTS.map((e) => [e.sym, m.en(e.z)]).filter((x) => x[1] != null);
  assert.equal(ens.reduce((a, b) => (b[1] > a[1] ? b : a))[0], "F");
  assert.ok(m.en(55) < 0.8 && m.en(9) === 3.98);
  // radius grows down group 1, shrinks across period 3 (Na..Cl)
  const g1 = [3, 11, 19, 37, 55].map(m.radius);
  for (let i = 1; i < g1.length; i++) assert.ok(g1[i] > g1[i - 1]);
  const p3 = [11, 12, 13, 14, 15, 16, 17].map(m.radius);
  for (let i = 1; i < p3.length; i++) assert.ok(p3[i] < p3[i - 1]);
  // electronegativity rises across period 2 (Li..F)
  const p2 = [3, 4, 5, 6, 7, 8, 9].map(m.en);
  for (let i = 1; i < p2.length; i++) assert.ok(p2[i] > p2[i - 1]);
  assert.equal(m.stateOf(m.get("Hg")), "liquid");
  assert.equal(m.stateOf(m.get("Br")), "liquid");
  assert.equal(m.stateOf(m.get("Ne")), "gas");
  assert.equal(m.stateOf(m.get("Fe")), "solid");
  assert.equal(m.valence(m.get("O")), 6);
  assert.equal(m.valence(m.get("He")), 2);
});

/* ---------------------------------------------------------- reactions */
test("reactions: formula parsing and atom counting", () => {
  const m = MODS.reactions.model;
  assert.deepEqual(m.parseFormula("H2O"), { H: 2, O: 1 });
  assert.deepEqual(m.parseFormula("Ca3(PO4)2"), { Ca: 3, P: 2, O: 8 });
  assert.deepEqual(m.parseFormula("Al2(SO4)3"), { Al: 2, S: 3, O: 12 });
  assert.deepEqual(m.parseFormula("Cu(NO3)2"), { Cu: 1, N: 2, O: 6 });
  assert.deepEqual(m.parseFormula("C6H12O6"), { C: 6, H: 12, O: 6 });
  assert.deepEqual(m.sideCounts(["CH4", "O2"], [1, 2]), { C: 1, H: 4, O: 4 });
  const eq = m.EQUATIONS.find((e) => e.id === "CH4+O2=CO2+H2O");
  assert.ok(m.check(eq, [1, 2, 1, 2]).balanced);
  assert.ok(!m.check(eq, [1, 1, 1, 2]).balanced);
  const r = m.check(eq, [2, 4, 2, 4]);
  assert.ok(r.balanced && !r.simplest);
});

test("reactions: every bundled equation's coefficients balance and are the unique smallest solution", () => {
  const m = MODS.reactions.model;
  assert.ok(m.EQUATIONS.length >= 30);
  assert.equal(new Set(m.EQUATIONS.map((e) => e.id)).size, m.EQUATIONS.length);
  for (const lv of [1, 2, 3]) assert.ok(m.EQUATIONS.filter((e) => e.level === lv).length >= 8, `level ${lv}`);
  for (const e of m.EQUATIONS) {
    // independent atom count
    const count = (fs, co) => { const out = {}; fs.forEach((f, i) => { for (const mt of f.matchAll(/\(([^)]+)\)(\d*)|([A-Z][a-z]?)(\d*)/g)) {
      if (mt[1]) { const k = mt[2] ? +mt[2] : 1; for (const [, el, n] of mt[1].matchAll(/([A-Z][a-z]?)(\d*)/g)) out[el] = (out[el] || 0) + (n ? +n : 1) * k * co[i]; }
      else out[mt[3]] = (out[mt[3]] || 0) + (mt[4] ? +mt[4] : 1) * co[i];
    } }); return out; };
    const nr = e.re.length;
    assert.deepEqual(count(e.re, e.co.slice(0, nr)), count(e.pr, e.co.slice(nr)), e.id);
    assert.equal(e.co.reduce(gcd, 0), 1, `${e.id} lowest terms`);
    const res = m.check(e, e.co);
    assert.ok(res.balanced && res.simplest, e.id);
    // brute force: no other primitive solution with coefficients up to max(co) (fast integer matrix check)
    const lim = Math.max(...e.co), n = e.co.length;
    const sp = [...e.re, ...e.pr].map((f, j) => ({ cnt: m.parseFormula(f), sign: j < nr ? 1 : -1 }));
    const els = [...new Set(sp.flatMap((x) => Object.keys(x.cnt)))];
    const M = els.map((el) => sp.map((x) => (x.cnt[el] || 0) * x.sign));
    const c = new Array(n).fill(1);
    let found = 0;
    for (;;) {
      if (M.every((row) => row.reduce((t, v, j) => t + v * c[j], 0) === 0) && c.reduce(gcd, 0) === 1) found++;
      let i = 0;
      while (i < n && c[i] === lim) { c[i] = 1; i++; }
      if (i === n) break;
      c[i]++;
    }
    assert.equal(found, 1, `${e.id}: ${found} primitive solutions`);
  }
});

/* ---------------------------------------------------------- molecules */
test("molecules: valence and charge rules", () => {
  const m = MODS.molecules.model, ok = (f) => m.canBond(m.countsOf(f)).ok;
  for (const f of ["H2O", "CO2", "CH4", "NH3", "O2", "N2", "H2", "HCl", "C2H6", "C2H4", "C2H2", "HCN", "CCl4", "H2O2"]) assert.ok(ok(f), f);
  for (const f of ["H3O", "CH5", "CH3", "OH", "CO", "NH4", "H", "O", "C2", "NaCl2", "MgCl", "Na2Cl"]) assert.ok(!ok(f), f);
  for (const f of ["NaCl", "MgO", "MgCl2", "Na2O", "Na2S"]) { assert.ok(ok(f), f); assert.equal(m.canBond(m.countsOf(f)).type, "ionic"); }
  assert.equal(m.canBond(m.countsOf("NaH")).ok, false); // our kit pairs metals only with Cl, O, S
  assert.equal(m.canBond({}).ok, false);
  for (const x of m.LIB) {
    assert.ok(ok(x.f), `library ${x.f}`);
    // bonds in each drawing use exactly each atom's valence
    if (!x.ionic) {
      const deg = x.atoms.map(() => 0);
      for (const [i, j, o] of x.bonds) { deg[i] += o; deg[j] += o; }
      x.atoms.forEach(([el], i) => assert.equal(deg[i], m.VALENCE[el], `${x.f} atom ${i} ${el}`));
    } else {
      assert.equal(x.atoms.reduce((s, [el]) => s + m.ION[el], 0), 0, `${x.f} neutral`);
    }
    assert.equal(m.lookup(m.countsOf(x.f)), x);
  }
  assert.equal(m.hill({ C: 2, H: 6, O: 1 }), "C2H6O");
  assert.equal(m.hill({ H: 2, O: 1 }), "H2O");
  assert.equal(m.maxBond(m.lookup(m.countsOf("N2"))), 3);
});

/* ----------------------------------------------------------------- ph */
test("ph: pH = -log10[H+], dilution and mixing", () => {
  const m = MODS.ph.model;
  close(m.pHfromH(1e-3), 3, 1e-12);
  close(m.pHfromH(2.5e-5), -Math.log10(2.5e-5), 1e-12);
  close(m.hFromPH(4), 1e-4, 1e-18);
  close(m.pOH(3.2), 10.8, 1e-12);
  for (const p of [1, 3.3, 7, 9.5, 13]) close(m.hFromPH(p) * m.ohFromPH(p), 1e-14, 1e-26);
  close(m.pHfromExcess(m.excess(2)), 2, 1e-6);
  close(m.pHfromExcess(m.excess(12)), 12, 1e-6);
  close(m.pHfromExcess(0), 7, 1e-9);
  close(m.dilute(2, 1, 10), 3, 1e-3);   // strong acid diluted 10x: +1
  close(m.dilute(2, 1, 100), 4, 1e-3);
  close(m.dilute(12, 1, 10), 11, 1e-3); // strong base: -1
  const far = m.dilute(5, 1, 1e4);
  assert.ok(far > 5 && far < 7, "dilution never crosses 7");
  close(m.mix([{ v: 0.1, pH: 2 }, { v: 0.1, pH: 12 }]), 7, 1e-6);
  close(m.mix([{ v: 0.1, pH: 3 }, { v: 0.9, pH: 7 }]), m.dilute(3, 0.1, 1), 1e-9);
  close(m.mix([{ v: 0.2, pH: 4.5 }]), 4.5, 1e-9);
  assert.equal(m.classify(3), "acidic"); assert.equal(m.classify(7), "neutral"); assert.equal(m.classify(9), "basic");
  for (const L of m.LIQUIDS) assert.ok(L.pH >= 0 && L.pH <= 14);
  for (let p = 0; p <= 14; p += 0.5) assert.match(m.indicator(p), /^rgb\(\d+,\d+,\d+\)$/);
});

/* ----------------------------------------------------------- solutions */
test("solutions: molarity, saturation and dilution", () => {
  const m = MODS.solutions.model;
  close(m.molarity(0.5, 0.25), 2, 1e-12);
  close(m.moles(0.2, 0.5), 0.1, 1e-12);
  close(m.grams(0.1, 58.44), 5.844, 1e-9);
  close(m.molesFromGrams(31.92, 159.6), 0.2, 1e-9);
  close(m.dilute(2, 50, 200), 0.5, 1e-12);
  const a = m.dissolve(0.3, 0.5, 1.38);
  assert.ok(!a.saturated); close(a.conc, 0.6, 1e-12); assert.equal(a.solid, 0);
  const b = m.dissolve(1, 0.5, 1.38);
  assert.ok(b.saturated); close(b.conc, 1.38, 1e-12); close(b.solid, 1 - 0.69, 1e-12); close(b.dissolved + b.solid, 1, 1e-12);
  // evaporating a just-unsaturated solution makes crystals; adding water redissolves them
  const c = m.dissolve(0.2, 0.45, 0.48);
  assert.equal(c.solid, 0);
  assert.ok(m.dissolve(0.2, 0.4, 0.48).solid > 0);
  assert.equal(m.dissolve(0.2, 0.6, 0.48).solid, 0);
  for (const s of m.SOLUTES) assert.ok(s.M > 0 && s.csat > 0 && s.rgb.length === 3);
});

/* -------------------------------------------------------------- punnett */
test("punnett: squares match brute-force enumeration (mono- and dihybrid)", () => {
  const m = MODS.punnett.model;
  const T1 = [m.TRAITS[0]], T2 = [m.TRAITS[0], m.TRAITS[1]];
  const mono = ["RR", "Rr", "rr"], monoY = ["YY", "Yy", "yy"];
  const di = mono.flatMap((a) => monoY.map((b) => a + b));
  const isDom = (x) => x !== x.toLowerCase();
  function brute(g1, g2, traits) {
    // enumerate each gene independently: every allele pairing equally likely
    const genes = g1.length / 2;
    let combos = [{ ph: [], w: 1 }];
    for (let k = 0; k < genes; k++) {
      const a = g1.slice(2 * k, 2 * k + 2), b = g2.slice(2 * k, 2 * k + 2);
      const next = [];
      for (const c of combos) for (const x of a) for (const y of b) next.push({ ph: [...c.ph, isDom(x) || isDom(y) ? traits[k].dom : traits[k].rec], w: c.w });
      combos = next;
    }
    const out = {};
    for (const c of combos) out[c.ph.join(", ")] = (out[c.ph.join(", ")] || 0) + c.w;
    return out;
  }
  for (const [list, tr, n] of [[mono, T1, 4], [di, T2, 16]]) {
    for (const g1 of list) for (const g2 of list) {
      const X = m.cross(g1, g2);
      assert.equal(X.cells.flat().length, n);
      const pc = Object.fromEntries(m.phenotypeCounts(g1, g2, tr));
      assert.deepEqual(pc, brute(g1, g2, tr), `${g1} x ${g2}`);
      // genotype counts: each box's genotype has one allele from each parent's gamete
      X.rows.forEach((r, i) => X.cols.forEach((c, j) => { const g = X.cells[i][j]; for (let k = 0; k < r.length; k++) assert.deepEqual([...g.slice(2 * k, 2 * k + 2)].sort(), [r[k], c[k]].sort()); }));
    }
  }
  assert.equal(m.ratio(m.phenotypeCounts("Rr", "Rr", T1)), "3:1");
  assert.equal(m.ratio(m.phenotypeCounts("Rr", "rr", T1)), "1:1");
  assert.equal(m.ratio(m.phenotypeCounts("RR", "rr", T1)), "1");
  assert.equal(m.ratio(m.phenotypeCounts("RrYy", "RrYy", T2)), "9:3:3:1");
  assert.equal(m.ratio(m.phenotypeCounts("RrYy", "rryy", T2)), "1:1:1:1");
  assert.deepEqual(m.genotypeCounts("Rr", "Rr"), { RR: 1, Rr: 2, rr: 1 });
  assert.deepEqual(m.gametes("RrYy").sort(), ["RY", "Ry", "rY", "ry"].sort());
  // simulation converges on the prediction
  const sim = m.simulate("Rr", "Rr", 20000, makeRng(42), T1);
  close(sim.wrinkled / 20000, 0.25, 0.015, "recessive share");
});

/* ------------------------------------------------------------- foodweb */
test("foodweb: populations stay finite and non-negative; full web coexists; pyramid narrows", () => {
  const m = MODS.foodweb.model;
  const ids = m.SPECIES.map((s) => s.id);
  for (let seed = 1; seed <= 40; seed++) {
    const r = makeRng(seed);
    const removed = ids.filter(() => r.chance(0.25));
    const present = new Set(ids.filter((x) => !removed.includes(x)));
    let p = m.initial([...present]);
    const kScale = r.chance(0.3) ? 0.35 : 1;
    for (let t = 0; t < 3000; t++) {
      p = m.step(p, 0.1, { present, kScale });
      if (t % 100 === 0) for (const id of ids) {
        assert.ok(Number.isFinite(p[id]) && p[id] >= 0 && p[id] <= 1e4, `seed ${seed} ${id} ${p[id]}`);
        if (!present.has(id)) assert.equal(p[id], 0);
      }
    }
  }
  const full = m.run(m.initial(), 300);
  for (const id of ids) assert.ok(full[id] > 0.05, `${id} survives in the full web (${full[id]})`);
  const lv = m.pyramid(full);
  for (let i = 1; i < 4; i++) assert.ok(lv[i] < lv[i - 1], `pyramid level ${i + 1} smaller`);
  // no producers -> everything collapses
  const none = m.run(m.initial(ids.filter((x) => x !== "grass" && x !== "shrub")), 400, { present: new Set(ids.filter((x) => x !== "grass" && x !== "shrub")) });
  for (const id of ids) assert.equal(none[id], 0, id);
  // removing foxes and hawks lets rabbits increase
  const noPred = new Set(ids.filter((x) => x !== "fox" && x !== "hawk"));
  assert.ok(m.run(m.initial([...noPred]), 300, { present: noPred }).rabbit > full.rabbit);
  close(m.energyAt(10000, 4), 10, 1e-9);
  assert.deepEqual(m.predatorsOf("snake"), ["hawk"]);
});

/* -------------------------------------------------- natural selection */
test("natural-selection: allele frequencies stay in [0,1] and selection pushes the right way", () => {
  const m = MODS["natural-selection"].model;
  assert.equal(m.alleleFreq(["DD", "Dd", "dd", "dd"]), 3 / 8);
  assert.equal(m.alleleFreq([]), 0);
  for (let seed = 1; seed <= 30; seed++) {
    const r = makeRng(seed);
    let pop = m.makePop(40, r.int(0, 20), r.int(0, 10));
    for (let g = 0; g < 60 && pop.length; g++) {
      const res = m.nextGeneration(pop, { env: r.pick(["sand", "lava"]), owls: r.chance(0.7), N: 40, mu: r.chance(0.3) ? 0.01 : 0 }, r);
      pop = res.next;
      const p = m.alleleFreq(pop);
      assert.ok(p >= 0 && p <= 1, `p=${p}`);
      assert.ok(pop.length === 0 || pop.length === 40);
      for (const gt of pop) assert.ok(["DD", "Dd", "dd"].includes(gt), gt);
    }
  }
  // averaged over runs, dark rises on lava and falls on sand
  let up = 0, down = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const r = makeRng(1000 + seed);
    let a = m.makePop(60, 30), b = m.makePop(60, 30);
    for (let g = 0; g < 8; g++) {
      if (a.length) a = m.nextGeneration(a, { env: "lava", owls: true, N: 60 }, r).next;
      if (b.length) b = m.nextGeneration(b, { env: "sand", owls: true, N: 60 }, r).next;
    }
    up += m.alleleFreq(a); down += m.alleleFreq(b);
  }
  assert.ok(up / 40 > 0.4 && down / 40 < 0.22, `lava ${up / 40}, sand ${down / 40}`);
  for (const p of [0, 0.1, 0.5, 0.9, 1]) {
    const q = m.expectedNext(p, 0.85, 0.4);
    assert.ok(q >= 0 && q <= 1 && q >= p - 1e-12);
    assert.ok(m.expectedNext(p, 0.4, 0.85) <= p + 1e-12);
  }
  close(m.hwq(0.16), 0.4, 1e-12);
  assert.equal(m.survival("dd", "sand", true), m.SURV.hidden);
  assert.equal(m.survival("Dd", "sand", true), m.SURV.seen);
});

/* ------------------------------------------------------- photosynthesis */
test("photosynthesis: limiting factors, bounds and temperature optimum", () => {
  const m = MODS.photosynthesis.model;
  for (let L = 0; L <= 100; L += 5) for (let C = 0; C <= 1600; C += 100) for (let T = 0; T <= 50; T += 5) {
    const r = m.rate(L, C, T);
    assert.ok(r >= 0 && r <= m.PMAX + 1e-9);
    assert.ok(m.rate(L + 5, C, T) >= r - 1e-12, "more light never hurts");
    assert.ok(m.rate(L, C + 100, T) >= r - 1e-12, "more CO2 never hurts");
  }
  close(m.tempFactor(m.T_OPT), 1, 1e-12);
  assert.ok(m.tempFactor(45) < 0.05 && m.tempFactor(20) > 0.5 && m.tempFactor(40) < 0.5);
  close(m.rate(100, 1600, m.T_OPT), m.PMAX, 1e-9);
  assert.equal(m.limitingFactor(10, 1500, 27), "light");
  assert.equal(m.limitingFactor(100, 200, 27), "co2");
  assert.equal(m.limitingFactor(100, 1500, 44), "temperature");
  assert.equal(m.rate(0, 800, 25), 0);
  assert.ok(m.limitingFactor(80, m.AIR_CO2, 25) === "co2", "normal air limits a brightly lit plant");
});

/* ------------------------------------------------------- cell & body */
test("cell: organelle data is consistent", () => {
  const m = MODS.cell.model;
  const ids = new Set();
  for (const o of m.ORGANELLES) {
    assert.ok(!ids.has(o.id)); ids.add(o.id);
    assert.ok(o.name && o.fn && o.col);
    for (const t of ["animal", "plant", "bacteria"]) assert.ok([true, false, "some"].includes(o.in[t]), `${o.id} ${t}`);
  }
  assert.equal(m.has("bacteria", "nucleus"), false);
  assert.equal(m.has("animal", "chloro"), false);
  assert.equal(m.has("plant", "chloro"), true);
  assert.equal(m.has("animal", "wall"), false);
  assert.equal(m.has("bacteria", "mito"), false);
  for (const id of ["membrane", "cytoplasm", "ribosome"]) for (const t of ["animal", "plant", "bacteria"]) assert.equal(m.has(t, id), true);
  for (const t of ["animal", "plant", "bacteria"]) assert.ok(m.inCell(t).length >= 6);
});

test("body: organs, systems and journeys are consistent", () => {
  const m = MODS.body.model;
  const sys = new Set(m.SYSTEMS.map((s) => s.id));
  for (const o of m.ORGANS) assert.ok(sys.has(o.sys) && o.fn.length > 10, o.id);
  assert.equal(new Set(m.ORGANS.map((o) => o.id)).size, m.ORGANS.length);
  for (const [k, p] of Object.entries(m.PATHS)) {
    assert.ok(p.steps.length >= 5, k);
    for (const st of p.steps) { assert.ok(st.text.length > 10); for (const id of st.organs) assert.ok(m.byId[id], `${k}: ${id}`); }
  }
  const blood = m.PATHS.blood.steps.flatMap((s) => s.organs);
  const order = ["venacava", "ra", "rv", "pulmart", "lungs", "pulmvein", "la", "lv", "aorta"].map((id) => blood.indexOf(id));
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1], "blood follows the double circulation");
});
