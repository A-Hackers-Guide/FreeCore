// Tests for subjects/science/life.js. Run from the app folder:  node --test "tests/science-life.test.mjs"
// Every answer is recomputed independently from problem.data (facts looked up in the exported banks by key,
// numbers recomputed with separate formulas).
import test from "node:test";
import assert from "node:assert/strict";
import { GENERATORS, SKILLS, VISUALS, BANKS, SPECS, QA, SEQ, CHAINS } from "../subjects/science/life.js";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const SEEDS = 100;
const LEVELS = [1, 2, 3, 4, 5];
const CATEGORIES = new Set(["life", "body", "earth", "space", "environment"]);
const ANSWER_KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const BUILTIN_VISUALS = new Set(["table", "bars"]);

let check = null, answerToInput = null;
try {
  const m = await import("../engine/check.js");
  check = m.check; answerToInput = m.answerToInput;
} catch { /* optional module */ }

/* ----------------------------------------------------- independent helpers */
const arr = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
const holds = (row, prop, v) => arr(row[prop]).includes(v);
const rowOf = (table, key, k) => {
  const rows = BANKS[table].filter((o) => o[key] === k);
  assert.equal(rows.length, 1, `unique row ${table}.${key}=${k}`);
  return rows[0];
};
const seqLab = (x) => (x.e ? `${x.e} ${x.n}` : x.n);
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
// codon table, bases in UCAG order: first base selects a block of 16, second a block of 4, third the item
const AA1 = "FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG";
const THREE = { F: "Phe", L: "Leu", S: "Ser", Y: "Tyr", "*": "Stop", C: "Cys", W: "Trp", P: "Pro", H: "His", Q: "Gln", R: "Arg", I: "Ile", M: "Met", T: "Thr", N: "Asn", K: "Lys", V: "Val", A: "Ala", D: "Asp", E: "Glu", G: "Gly" };
const ORD = "UCAG";
const aa = (c) => THREE[AA1[ORD.indexOf(c[0]) * 16 + ORD.indexOf(c[1]) * 4 + ORD.indexOf(c[2])]];
const ag = (t) => ({ A: /A/.test(t), B: /B/.test(t), Rh: t.endsWith("+") });
const compatible = (donor, rec) => { const d = ag(donor), r = ag(rec); return (!d.A || r.A) && (!d.B || r.B) && (!d.Rh || r.Rh); };
const enumerate = (a, b) => { const o = []; for (const x of a) for (const y of b) o.push(x + y); return o; };
const isDom = (g) => g !== g.toLowerCase();
const MOON_N = SEQ.moon.items.map((x) => x.n);
const MIN_H = Object.fromEntries(BANKS.minerals.map((m) => [m.name, m.h]));
const AU = { Mercury: 0.4, Venus: 0.7, Earth: 1, Mars: 1.5, Jupiter: 5.2, Saturn: 9.5, Uranus: 19.2, Neptune: 30.1 };
const ATP = { glyATP: 2, glyNADH: 2, pyruvate: 2, pyrNADH: 2, pyrCO2: 2, krebsATP: 2, krebsNADH: 6, krebsFADH2: 2, krebsCO2: 4, turns: 2, totalCO2: 6, totalNADH: 10, O2: 6 };
const CRIT = { 1: 3.84, 2: 5.99, 3: 7.81 };

// Expected-answer constructors
const NUM = (v) => ({ kind: "num", v });
const CH = (v) => ({ kind: "choice", v });
const MULTI = (labels) => ({ kind: "multi", v: labels });
const ORDER = (labels) => ({ kind: "order", v: labels });
const TEXT = (v) => ({ kind: "text", v });
const LIST = (v) => ({ kind: "list", v });
const FRAC = (n, d) => ({ kind: "frac", v: [n, d] });

function solveTable(p, d) {
  const S = SPECS[d.spec];
  assert.ok(S, `spec ${d.spec}`);
  assert.equal(S.table, d.table); assert.equal(S.prop, d.prop);
  const vl = S.vl || ((v) => String(v));
  const rl = S.rl || ((o) => String(o[S.key]));
  if (d.form === "which") {
    const row = rowOf(d.table, d.key, d.row);
    assert.ok(holds(row, d.prop, d.val), "row holds value");
    // no other option may also be true for this row
    for (const c of p.choices) if (c !== vl(d.val)) assert.ok(!arr(row[d.prop]).some((v) => vl(v) === c), `ambiguous option ${c}`);
    return CH(vl(d.val));
  }
  if (d.form === "tf") {
    const row = rowOf(d.table, d.key, d.row);
    return CH(holds(row, d.prop, d.val) ? "True" : "False");
  }
  if (d.form === "type") {
    const row = rowOf(d.table, d.key, d.row);
    assert.deepEqual(arr(row[d.prop]), [d.val]);
    return TEXT(String(d.val));
  }
  if (d.form === "pick") {
    const rows = d.rowKeys.map((k) => rowOf(d.table, d.key, k));
    rows.forEach((o, i) => assert.equal(rl(o), p.choices[i]));
    const good = rows.filter((o) => holds(o, d.prop, d.val));
    assert.equal(good.length, 1, "exactly one row has the value");
    return CH(rl(good[0]));
  }
  if (d.form === "multi") {
    const rows = d.rowKeys.map((k) => rowOf(d.table, d.key, k));
    rows.forEach((o, i) => assert.equal(rl(o), p.choices[i]));
    const good = rows.filter((o) => holds(o, d.prop, d.val)).map(rl);
    assert.ok(good.length >= 1);
    return MULTI(good);
  }
  throw new Error("unknown table form " + d.form);
}

const SOLVE = {
  "sl.table": solveTable,
  "sl.qa": (p, d) => CH(QA[d.bank].items[d.idx].a),
  "sl.order": (p, d) => {
    const items = SEQ[d.seq].items, N = items.length;
    if (d.form === "order") return ORDER(d.idxs.slice().sort((a, b) => a - b).map((i) => seqLab(items[i])));
    if (d.form === "missing") return CH(items[d.i].n);
    if (d.form === "next") return CH(items[(d.i + 1) % N].n);
    if (d.form === "before") return CH(items[(d.i - 1 + N) % N].n);
    throw new Error("form " + d.form);
  },
  "sl.foodChain": (p, d) => {
    const c = CHAINS[d.chain], N = c.length;
    if (d.form === "order") return ORDER(c.map((x) => `${x.e} ${x.n}`));
    if (d.role) return CH(["producer", "primary consumer", "secondary consumer", "tertiary consumer", "quaternary consumer"][d.k]);
    const ask = p.q;
    if (d.form === "producer") return CH(c[0].n);
    if (d.form === "top") return CH(c[N - 1].n);
    const named = c.findIndex((x) => ask.includes(`**${x.n}**`));
    assert.ok(named >= 0, "question names a chain member");
    if (d.form === "eats") return CH(c[named - 1].n);
    return CH(c[named + 1].n); // eatenBy, lose
  },
  "sl.magnify": (p, d) => {
    const t = d.oc * d.ob;
    return NUM({ total: t, objective: d.ob, ocular: d.oc, size: d.real * t, real: d.app / t }[d.mode]);
  },
  "sl.pyramid": (p, d) => NUM(d.mode === "down" ? d.E0 / 10 ** (d.k - 1) : d.mode === "up" ? d.E0 : 100 / 10 ** (d.k - 1)),
  "sl.calories": (p, d) => {
    const tot = 4 * d.c + 4 * d.pr + 9 * d.f;
    assert.equal(d.tot, tot);
    return NUM(d.mode === "total" ? tot : d.mode === "pctFat" ? (900 * d.f) / tot : (d.tot - 4 * d.c - 4 * d.pr) / 9);
  },
  "sl.plateMove": (p, d) => NUM(d.mode === "m" ? (d.rate * d.yrs) / 100 : d.mode === "km" ? (d.rate * d.yrs) / 1e5 : (d.km * 1e5) / d.rate),
  "sl.punnett": (p, d) => {
    const boxes = enumerate(d.p1.split(""), d.p2.split(""));
    const U = d.L, l = d.L.toLowerCase();
    const match = (g) => ({ dom: isDom(g), rec: !isDom(g), het: isDom(g) && g.includes(l), homdom: g === U + U, homrec: g === l + l }[d.ask]);
    const pr = boxes.filter(match).length / 4;
    if (d.two) return NUM(pr * pr * 100);
    if (d.mode === "number") return NUM(pr * d.N);
    return NUM(pr * 100);
  },
  "sl.punnettRatio": (p, d) => {
    const boxes = enumerate(d.p1.split(""), d.p2.split("")).map((g) => g.split("").sort().join(""));
    if (d.inc) return LIST([boxes.filter((g) => g === "RR").length, boxes.filter((g) => g === "RW").length, boxes.filter((g) => g === "WW").length]);
    const U = d.L, l = U.toLowerCase();
    const homD = boxes.filter((b) => b === U + U).length, homR = boxes.filter((b) => b === l + l).length, het = 4 - homD - homR;
    return LIST(d.kind === "geno" ? [homD, het, homR] : [homD + het, homR]);
  },
  "sl.dihybrid": (p, d) => {
    const gam = (P) => enumerate([P[0], P[1]], [P[2], P[3]]);
    let hits = 0;
    for (const a of gam(d.P1)) for (const b of gam(d.P2)) {
      const y = [a[0], b[0]].sort().join(""), rr = [a[1], b[1]].sort().join("");
      if (d.genoMode) { if (y + rr === d.geno) hits++; }
      else if (isDom(y) === d.da && isDom(rr) === d.db) hits++;
    }
    const g = gcd(hits, 16);
    return FRAC(hits / g, 16 / g);
  },
  "sl.sexLinked": (p, d) => {
    const kids = [];
    for (const m of d.mom.split("")) { kids.push({ son: true, g: m }); kids.push({ son: false, g: [m, d.dad].sort().join("") }); }
    const sons = kids.filter((k) => k.son), dau = kids.filter((k) => !k.son);
    const frac = { son: sons.filter((k) => k.g === "b").length / sons.length, daughter: dau.filter((k) => k.g === "bb").length / dau.length, carrierDaughter: dau.filter((k) => k.g === "Bb").length / dau.length, anyChild: kids.filter((k) => (k.son ? k.g === "b" : k.g === "bb")).length / kids.length }[d.ask];
    return NUM(frac * 100);
  },
  "sl.hw": (p, d) => {
    const q = d.q != null ? d.q : Math.sqrt(d.q2), P = 1 - q;
    if (d.q != null) assert.ok(Math.abs(q * q - d.q2) < 1e-9);
    return NUM({ p: P, q, pFromQ2: P, het: 200 * P * q, p2: 100 * P * P, count: 2 * P * q * d.N }[d.mode]);
  },
  "sl.dna": (p, d) => {
    if (d.mode === "complement") return TEXT(d.s.split("").map((b) => ({ A: "T", T: "A", G: "C", C: "G" }[b])).join(""));
    if (d.mode === "transcribe") return TEXT(d.s.split("").map((b) => ({ A: "U", T: "A", G: "C", C: "G" }[b])).join(""));
    const out = [];
    for (const c of d.cods) { const x = aa(c); if (x === "Stop") break; out.push(x); }
    const s = out.join("-");
    return p.a.kind === "choice" ? CH(s) : TEXT(s);
  },
  "sl.mutation": (p, d) => {
    const kind = d.mut.length === d.orig.length ? "substitution" : d.mut.length > d.orig.length ? "insertion" : "deletion";
    if (!d.effect) return CH(kind);
    if (kind !== "substitution") return CH("frameshift");
    let i = 0; while (d.orig[i] === d.mut[i]) i++;
    const s0 = Math.floor(i / 3) * 3;
    const o = aa(d.orig.slice(s0, s0 + 3).replace(/T/g, "U")), m = aa(d.mut.slice(s0, s0 + 3).replace(/T/g, "U"));
    return CH(o === m ? "silent" : m === "Stop" ? "nonsense" : "missense");
  },
  "sl.chromo": (p, d) => NUM({ gamete: d.d / 2, mitosis: d.d, zygote: d.d, meiosisCells: 4, rounds: 2 ** d.k, chromatids: 2 * d.d, tetrads: d.d / 2, combos: 2 ** (d.d / 2) }[d.ask]),
  "sl.atp": (p, d) => NUM(ATP[d.key] * d.nG),
  "sl.mm": (p, d) => {
    if (d.mode === "v") return NUM((d.Vmax * d.S) / (d.Km + d.S));
    if (d.mode === "Km") return NUM(d.S * (d.Vmax / d.v - 1));
    return NUM((d.Km * d.f) / (1 - d.f));
  },
  "sl.chi": (p, d) => {
    const N = d.O.reduce((s, x) => s + x, 0), T = d.ratio.reduce((s, x) => s + x, 0);
    let chi = 0;
    d.ratio.forEach((x, i) => { const E = (x * N) / T; chi += (d.O[i] - E) ** 2 / E; });
    if (d.decide) return CH(chi > CRIT[d.ratio.length - 1] ? "Reject the hypothesis: the deviation is too large to be chance" : "Do not reject the hypothesis: the deviation could be due to chance");
    return NUM(chi);
  },
  "sl.recomb": (p, d) => {
    if (d.mode === "rf") return NUM((100 * d.R) / d.N);
    if (d.mode === "middle") {
      const longest = d.pairs.reduce((a, b) => (b[2] > a[2] ? b : a));
      const genes = [...new Set(d.pairs.flatMap((x) => [x[0], x[1]]))];
      return CH(genes.find((g) => g !== longest[0] && g !== longest[1]));
    }
    return NUM((d.N * d.d) / 100);
  },
  "sl.weight": (p, d) => NUM(d.mode === "lb" ? d.E * d.f : d.mode === "newton" ? d.m * d.gm : d.there / d.f),
  "sl.quake": (p, d) => {
    if (d.mode === "amp") return NUM(d.sub === "ratio" ? 10 ** (d.M2 - d.M1) : Math.log10(10 ** (d.M2 - d.M1)) + d.M1);
    return NUM(Math.pow(10, 1.5 * (d.M2 - d.M1)));
  },
  "sl.epicenter": (p, d) => {
    const perKm = 1 / d.vs - 1 / d.vp;
    if (d.mode === "d") return NUM(d.lag / perKm);
    if (d.mode === "lag") return NUM(d.d * perKm);
    return NUM(d.d / d.vp);
  },
  "sl.lapse": (p, d) => {
    if (d.mode === "zero") return NUM(d.Tg / 6.5);
    assert.equal(d.rate, d.mode === "dry" ? 10 : 6.5);
    return NUM(d.T0 - d.rate * d.hkm);
  },
  "sl.halfLife": (p, d) => {
    const f = { pct: 100 / 2 ** d.n, grams: d.g0 / 2 ** d.n, age: d.n * d.th, age2: d.n * d.th }[d.mode];
    return NUM(f !== undefined ? f : d.th * Math.log2(100 / d.left));
  },
  "sl.lightTime": (p, d) => {
    const c = 300000; // the problems state 300,000 km/s
    return NUM({ moon: d.d / c, sun: (d.d * 1e6) / c, planet: (d.dm * 1e6) / c / 60, reverse: (d.tmin * 60 * c) / 1e6, round: (2 * d.dm * 1e6) / c / 60 }[d.mode]);
  },
  "sl.lightYear": (p, d) => NUM({ ago: d.d, km: d.d * 9.46, ly: d.km / 9.46, pc: d.pc * 3.26, travel: d.d / d.f }[d.mode]),
  "sl.scale": (p, d) => NUM(d.mode === "cm" ? AU[d.pl] * d.s : d.mode === "m" ? (AU[d.pl] * d.s) / 100 : d.placed / AU[d.pl]),
  "sl.kepler": (p, d) => NUM(d.mode === "P" || d.mode === "Preal" ? Math.sqrt(d.a ** 3) : Math.cbrt(d.P ** 2)),
  "sl.parallax": (p, d) => NUM({ d: 1 / d.p, ly: 3.26 / d.p, p: 1 / d.d, mas: 3260 / d.mas }[d.mode]),
  "sl.lincoln": (p, d) => {
    if (d.mode === "M") return NUM((d.N * d.R) / d.C);
    const N = (d.M * d.C) / d.R;
    assert.ok(Number.isInteger(N));
    return NUM(d.mode === "density" ? N / d.area : N);
  },
  "sl.popGrowth": (p, d) => NUM({ change: () => d.N + d.B - d.D, rate: () => ((d.B - d.D) / d.N) * 100, double: () => d.N0 * 2 ** d.n, doublings: () => d.n * d.td, rule70: () => 70 / d.rate }[d.mode]()),
  "sl.logistic": (p, d) => NUM({ exp: () => d.rr * d.N, log: () => d.rr * d.N * (1 - d.N / d.K), half: () => d.K / 2, cont: () => d.N0 * Math.exp(d.rr * d.t) }[d.mode]()),
  "sl.cardiac": (p, d) => NUM({ co: (d.HR * d.SV) / 1000, sv: d.SV, hr: d.HR, day: (d.HR * d.SV * 1440) / 1000 }[d.mode]),
  "sl.envData": (p, d) => {
    const v = d.values, n = v.length;
    assert.deepEqual(p.visual.values, v);
    return NUM({ read: () => v[d.i], diff: () => v[d.j] - v[d.i], mean: () => v.reduce((s, x) => s + x, 0) / n, pct: () => ((v[n - 1] - v[0]) / v[0]) * 100, avgChange: () => (v[n - 1] - v[0]) / (n - 1) }[d.mode]());
  },
  "sl.simpson": (p, d) => {
    const c = d.counts, N = c.reduce((s, x) => s + x, 0);
    assert.deepEqual(p.visual.rows.map((r) => Number(r[1])), c);
    return NUM(d.mode === "rich" ? c.length : d.mode === "total" ? N : 1 - c.reduce((s, x) => s + x * (x - 1), 0) / (N * (N - 1)));
  },
  "sl.stefan": (p, d) => NUM(d.mode === "findR" ? Math.sqrt(d.Lv / d.T ** 4) : d.R ** 2 * d.T ** 4),
  "sl.blood": (p, d) => {
    if (d.mode === "yn") return CH(compatible(d.d, d.rc) ? "Yes" : "No");
    return MULTI(d.choices.filter((t) => (d.mode === "donors" ? compatible(t, d.target) : compatible(d.target, t))));
  },
  "sl.mohs": (p, d) => {
    if (d.mode === "harder") return CH(MIN_H[d.a] > MIN_H[d.b] ? d.a : d.b);
    if (d.mode === "scratch") return CH(MIN_H[d.a] > MIN_H[d.b] ? "Yes" : "No");
    if (d.mode === "tool") return CH(d.th > MIN_H[d.m] ? "Yes" : "No");
    assert.ok(MIN_H[d.m] > d.lo && MIN_H[d.m] < d.hi);
    for (const c of p.choices) if (c !== d.m) assert.ok(!(MIN_H[c] > d.lo && MIN_H[c] < d.hi), `ambiguous mineral ${c}`);
    return CH(d.m);
  },
  "sl.moon": (p, d) => {
    if (p.visual) assert.equal(p.visual.phase, d.k);
    if (d.mode === "days") { assert.equal(Math.round(d.d / (29.5 / 8)) % 8, d.k); return CH(MOON_N[d.k]); }
    if (d.mode === "later") return CH(MOON_N[(d.k + 2) % 8]);
    return CH(MOON_N[d.k]);
  },
  "sl.strata": (p, d) => {
    const L = d.letters, n = L.length;
    assert.deepEqual(p.visual.layers, L.slice().reverse());
    if (d.ask) return CH(`layer ${d.ask === "oldest" ? L[0] : L[n - 1]}`);
    if (d.seq) return ORDER([...L.slice(0, d.cut + 1).map((x) => `layer ${x}`), "the intrusion", ...L.slice(d.cut + 1).map((x) => `layer ${x}`)]);
    if (d.i != null) return CH(d.i <= d.cut ? "the intrusion" : `layer ${L[d.i]}`);
    return ORDER(L.map((x) => `layer ${x}`));
  },
  "sl.sav": (p, d) => {
    if (d.mode === "compare") return CH(`the ${Math.min(d.a, d.b)} µm cell`);
    return NUM({ SA: 6 * d.s * d.s, V: d.s ** 3, ratio: 6 / d.s, times: d.b / d.a }[d.mode]);
  },
};

/* ----------------------------------------------------- shape checks */
const BAD = /NaN|undefined|\[object/;
function dollarsBalanced(s) {
  let n = 0;
  for (let i = 0; i < s.length; i++) if (s[i] === "$" && s[i - 1] !== "\\") n++;
  return n % 2 === 0;
}
function checkShape(p, where) {
  assert.ok(p && typeof p === "object", where + " problem object");
  assert.ok(typeof p.q === "string" && p.q.trim(), where + " q");
  assert.ok(Array.isArray(p.hints) && p.hints.length && p.hints.every((h) => typeof h === "string" && h.trim()), where + " hints");
  assert.ok(Array.isArray(p.steps) && p.steps.length && p.steps.every((h) => typeof h === "string" && h.trim()), where + " steps");
  assert.ok(p.data && typeof p.data === "object", where + " data");
  for (const s of [p.q, ...p.hints, ...p.steps, ...(p.choices || []), p.a && p.a.display].filter((x) => x != null)) {
    assert.ok(!BAD.test(String(s)), `${where} bad text: ${s}`);
    assert.ok(dollarsBalanced(String(s)), `${where} unbalanced $: ${s}`);
  }
  assert.ok(p.a && ANSWER_KINDS.has(p.a.kind), where + " answer kind " + (p.a && p.a.kind));
  if (p.choices) {
    assert.ok(p.choices.length >= 2, where + " >=2 choices");
    assert.equal(new Set(p.choices).size, p.choices.length, where + " duplicate choice labels: " + p.choices.join(" | "));
  }
  if (p.a.kind === "choice") assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, where + " choice index");
  if (p.a.kind === "multi") {
    assert.ok(p.a.indices.length >= 1 && p.a.indices.every((i) => Number.isInteger(i) && i >= 0 && i < p.choices.length), where + " multi indices");
    assert.equal(new Set(p.a.indices).size, p.a.indices.length);
  }
  if (p.a.kind === "order") {
    assert.equal(p.a.order.length, p.choices.length, where + " order length");
    assert.deepEqual(p.a.order.slice().sort((a, b) => a - b), p.choices.map((_, i) => i), where + " order is a permutation");
  }
  if (p.a.kind === "num") assert.ok(Number.isFinite(p.a.value), where + " finite num");
  if (p.a.kind === "text") assert.ok(p.a.accept.length && p.a.accept.every((x) => typeof x === "string" && x), where + " text accept");
  if (p.visual) {
    const t = p.visual.type;
    assert.ok(BUILTIN_VISUALS.has(t) || VISUALS[t], where + " visual type " + t);
    if (VISUALS[t]) { const out = VISUALS[t](p.visual); assert.ok(/^<svg/.test(out) && !BAD.test(out), where + " visual svg " + t); }
  }
}

function checkAnswer(p, exp, where) {
  const a = p.a;
  if (exp.kind === "num") {
    assert.equal(a.kind, "num", where);
    const tol = (a.tol || 0) + 1e-6 * Math.max(1, Math.abs(exp.v));
    assert.ok(Math.abs(a.value - exp.v) <= tol, `${where}: got ${a.value}, expected ${exp.v}`);
  } else if (exp.kind === "choice") {
    assert.equal(a.kind, "choice", where);
    assert.equal(p.choices.filter((c) => c === exp.v).length, 1, `${where}: correct option appears once (${exp.v}) in ${p.choices.join(" | ")}`);
    assert.equal(p.choices[a.index], exp.v, where);
  } else if (exp.kind === "multi") {
    assert.equal(a.kind, "multi", where);
    assert.deepEqual(a.indices.map((i) => p.choices[i]).sort(), exp.v.slice().sort(), where);
  } else if (exp.kind === "order") {
    assert.equal(a.kind, "order", where);
    assert.deepEqual(a.order.map((i) => p.choices[i]), exp.v, where);
  } else if (exp.kind === "text") {
    assert.equal(a.kind, "text", where);
    assert.ok(a.accept.includes(exp.v), `${where}: accept ${a.accept.join(",")} lacks ${exp.v}`);
  } else if (exp.kind === "list") {
    assert.equal(a.kind, "list", where);
    assert.deepEqual(a.items.map((x) => x.value), exp.v, where);
  } else if (exp.kind === "frac") {
    assert.equal(a.kind, "frac", where);
    assert.deepEqual([a.n, a.d], exp.v, where);
  }
}

/* ----------------------------------------------------- tests */
test("skill list is well formed", () => {
  const grades = new Set(GRADES.map((g) => g.id));
  const ids = new Set();
  for (const s of SKILLS) {
    assert.ok(/^sl-/.test(s.id), "id prefix " + s.id);
    assert.ok(!ids.has(s.id), "duplicate id " + s.id); ids.add(s.id);
    assert.ok(grades.has(s.grade), "grade " + s.grade);
    assert.ok(CATEGORIES.has(s.category), "category " + s.category);
    assert.ok(s.name && s.topic && s.std, "name/topic/std " + s.id);
    assert.ok(GENERATORS[s.gen], "gen exists " + s.gen);
    if (s.gen === "sl.table") assert.ok(SPECS[s.params.spec], "spec " + s.params.spec);
    if (s.gen === "sl.qa") assert.ok(QA[s.params.bank], "bank " + s.params.bank);
    if (s.gen === "sl.order") assert.ok(SEQ[s.params.seq], "seq " + s.params.seq);
  }
  for (const g of grades) assert.ok(SKILLS.filter((s) => s.grade === g).length >= 5, "at least 5 skills in grade " + g);
  for (const id of Object.keys(GENERATORS)) {
    assert.ok(/^sl\./.test(id), "gen prefix " + id);
    assert.ok(SOLVE[id], "independent solver for " + id);
    const G = GENERATORS[id];
    const lesson = typeof G.lesson === "function" ? G.lesson({}) : G.lesson;
    assert.equal(typeof lesson === "string" || typeof G.lesson === "function", true);
  }
  for (const s of SKILLS) {
    const G = GENERATORS[s.gen];
    const lesson = typeof G.lesson === "function" ? G.lesson(s.params) : G.lesson;
    assert.ok(typeof lesson === "string" && lesson.length > 80, "lesson for " + s.id);
  }
});

test("every skill × level × seed: shape and independently recomputed answer", () => {
  for (const s of SKILLS) {
    const G = GENERATORS[s.gen];
    for (const level of LEVELS) {
      for (let seed = 0; seed < SEEDS; seed++) {
        const where = `${s.id} L${level} seed ${seed}`;
        const p = G.gen(makeRng(`${s.id}:${level}:${seed}`), level, s.params || {});
        checkShape(p, where);
        checkAnswer(p, SOLVE[s.gen](p, p.data), where);
        if (check && answerToInput) assert.ok(check(answerToInput(p.a), p.a).ok, where + " check()");
      }
    }
  }
});

test("visuals: every function returns markup and is used by a skill", () => {
  const used = new Set();
  for (const s of SKILLS) for (const level of LEVELS) for (let seed = 0; seed < 40; seed++) {
    const p = GENERATORS[s.gen].gen(makeRng(`v:${s.id}:${level}:${seed}`), level, s.params || {});
    if (p.visual) used.add(p.visual.type);
  }
  for (const [type, fn] of Object.entries(VISUALS)) {
    assert.ok(/^sci-/.test(type), "visual prefix " + type);
    assert.ok(used.has(type), "visual used by some skill: " + type);
    const out = fn({});
    assert.ok(/^<svg|^<div/.test(out), "visual returns markup " + type);
  }
});

test("determinism and variety", () => {
  for (const s of SKILLS) for (const level of LEVELS) {
    const G = GENERATORS[s.gen];
    const a = G.gen(makeRng(`det:${s.id}:${level}`), level, s.params || {});
    const b = G.gen(makeRng(`det:${s.id}:${level}`), level, s.params || {});
    assert.deepEqual(a, b, `deterministic ${s.id} L${level}`);
    const seen = new Set();
    for (let seed = 0; seed < 60 && seen.size < 3; seed++) {
      const p = G.gen(makeRng(`var:${s.id}:${level}:${seed}`), level, s.params || {});
      seen.add(JSON.stringify([p.q, p.choices, p.visual, p.a]));
    }
    assert.ok(seen.size >= 3, `at least 3 distinct problems for ${s.id} L${level}`);
  }
});

test("fact banks: keys unique, Pluto not a planet", () => {
  for (const [id, S] of Object.entries(SPECS)) {
    const keys = BANKS[S.table].filter((o) => !S.filter || S.filter(o)).map((o) => o[S.key]);
    assert.equal(new Set(keys).size, keys.length, "unique keys in " + id);
  }
  assert.equal(BANKS.planets.length, 8);
  assert.ok(!BANKS.planets.some((p) => /pluto/i.test(p.name)));
});
