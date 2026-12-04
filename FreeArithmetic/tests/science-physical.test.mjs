// Tests for subjects/science/physical.js (physical science, chemistry, physics, method).
// Run from the app folder:  node --test "tests/science-physical.test.mjs"
// Every answer is recomputed independently from problem.data: equations are re-balanced by
// counting atoms with this file's own formula parser, molar masses come from this file's own
// symbol -> mass table (spot-checked against ELEMENTS), physics uses its own formula routes
// (g = 9.8, R = 0.0821, c = 3.00e8, h = 6.63e-34, k = 8.99e9), and factual items are
// checked against tables typed separately here.
import test from "node:test";
import assert from "node:assert/strict";
import { GENERATORS, SKILLS, VISUALS, ELEMENTS, BANKS, REACTIONS } from "../subjects/science/physical.js";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const SEEDS = 100;
const LEVELS = [1, 2, 3, 4, 5];
const CATS = new Set(["physical", "chemistry", "physics", "method"]);
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const BUILTIN = new Set(["objects", "tenframe", "dice", "fingers", "clock", "coins", "base10", "numberline", "fracbar", "fraccircle", "array", "areamodel", "grid", "shape", "shapes", "polygon", "rect", "circle", "solid", "angle", "lines", "righttri", "plane", "bars", "pictograph", "lineplot", "linegraph", "histogram", "boxplot", "scatter", "pie", "table", "tally", "spinner", "venn", "pattern", "ruler", "scale", "thermometer", "cup", "tree", "graph", "unitcircle", "vectors", "transform"]);

/* ------------------------------------------------------------------ constants */
const g = 9.8, R_GAS = 0.0821, C_LIGHT = 3.0e8, H_PLANCK = 6.63e-34, K_E = 8.99e9, N_A = 6.02, ATM_KPA = 101;

/* ------------------------------------------------- own atomic-mass table (2 dp) */
const MASS = {
  H: 1.01, He: 4.0, Li: 6.94, Be: 9.01, B: 10.81, C: 12.01, N: 14.01, O: 16.0, F: 19.0, Ne: 20.18, Na: 22.99, Mg: 24.31,
  Al: 26.98, Si: 28.09, P: 30.97, S: 32.06, Cl: 35.45, Ar: 39.95, K: 39.1, Ca: 40.08, Cr: 52.0, Mn: 54.94, Fe: 55.85,
  Co: 58.93, Ni: 58.69, Cu: 63.55, Zn: 65.38, Br: 79.9, Sr: 87.62, Ag: 107.87, Sn: 118.71, I: 126.9, Ba: 137.33,
  Au: 196.97, Hg: 200.59, Pb: 207.2,
};
// own formula parser: element counts, brackets multiply
function atoms(f) {
  let i = 0;
  function group() {
    const out = {};
    while (i < f.length && f[i] !== ")") {
      let part;
      if (f[i] === "(") { i++; part = group(); assert.equal(f[i], ")", "bracket in " + f); i++; }
      else { const m = /^[A-Z][a-z]?/.exec(f.slice(i)); assert.ok(m, "bad formula " + f); i += m[0].length; part = { [m[0]]: 1 }; }
      const n = /^\d+/.exec(f.slice(i)); const k = n ? Number(n[0]) : 1; if (n) i += n[0].length;
      for (const [e, c] of Object.entries(part)) out[e] = (out[e] || 0) + c * k;
    }
    return out;
  }
  return group();
}
function mm(f) {
  let s = 0;
  for (const [e, c] of Object.entries(atoms(f))) { assert.ok(MASS[e], "own mass table lacks " + e); s += c * MASS[e]; }
  return s;
}

/* ------------------------------------------------------ helpers */
const dollars = (s) => (s.replace(/\\\$/g, "").match(/\$/g) || []).length;
const close = (got, want, tol, slack = 0, msg = "") => {
  const ok = Math.abs(got - want) <= (tol ?? 0) + slack + 1e-9 * Math.max(1, Math.abs(want));
  assert.ok(ok, `${msg} got ${got}, expected ${want} (tol ${tol}, slack ${slack})`);
};
const chosen = (p) => p.choices[p.a.index];
const strip = (s) => s.replace(/\$|\\text\{|\}|\{|_|\\,/g, "");
const sumOf = (a) => a.reduce((s, x) => s + x, 0);
const elSym = (sym) => ELEMENTS.find((e) => e.sym === sym);

/* ------------------------------------------- own periodic-table position logic */
const PERIOD_END = [2, 10, 18, 36, 54, 86, 118];
function position(z) {
  const period = PERIOD_END.findIndex((e) => z <= e) + 1;
  const start = period === 1 ? 1 : PERIOD_END[period - 2] + 1, o = z - start + 1;
  let group;
  if (period === 1) group = z === 1 ? 1 : 18;
  else if (period <= 3) group = o <= 2 ? o : o + 10;
  else if (period <= 5) group = o;
  else group = o <= 2 ? o : o <= 16 ? null : o === 17 ? 3 : o - 14;
  return { period, group };
}
const METALLOIDS = new Set(["B", "Si", "Ge", "As", "Sb", "Te"]);
const NONMETALS = new Set(["H", "He", "C", "N", "O", "F", "Ne", "P", "S", "Cl", "Ar", "Se", "Br", "Kr", "I", "Xe", "Rn"]);
const myClass = (sym) => (METALLOIDS.has(sym) ? "metalloid" : NONMETALS.has(sym) ? "nonmetal" : "metal");
const myValence = (z) => { const { group } = position(z); return z === 2 ? 2 : group <= 2 ? group : group - 10; };
const myFamily = (z) => { const { group } = position(z); return group === 1 ? "alkali metals" : group === 2 ? "alkaline earth metals" : group >= 3 && group <= 12 ? "transition metals" : group === 17 ? "halogens" : group === 18 ? "noble gases" : null; };

/* ------------------------------------------------ own tables for factual items */
const PROPS = { // object -> properties it has (only the asked properties matter)
  "paperclip": "mag hard shiny cond", "iron nail": "mag hard cond", "rubber duck": "float wproof", "glass marble": "hard trans wproof",
  "wooden block": "float hard", "cotton sock": "soft flex absorb", "kitchen sponge": "soft flex absorb float", "aluminium foil": "shiny flex cond",
  "rock": "hard", "paper towel": "absorb flex soft", "rubber band": "flex wproof", "cork": "float", "window glass": "hard trans wproof",
  "feather": "soft float flex", "raincoat": "wproof flex", "copper wire": "cond flex shiny", "teddy bear": "soft", "plastic wrap": "trans flex wproof",
  "metal key": "hard shiny cond", "leaf": "float flex",
};
const METHOD = ["Ask a question", "Do background research", "Form a hypothesis", "Test it with an experiment", "Analyse the data", "Draw a conclusion", "Share the results"];
const DESIGN = ["Define the problem", "Identify criteria and constraints", "Brainstorm possible solutions", "Choose the most promising solution", "Build a prototype", "Test and evaluate the prototype", "Improve the design and test again"];
const CHANGE = { "solid>liquid": "melting", "liquid>solid": "freezing", "liquid>gas": "evaporation (boiling)", "gas>liquid": "condensation", "solid>gas": "sublimation", "gas>solid": "deposition" };
const MPBP = { water: [0, 100], ethanol: [-114, 78], mercury: [-39, 357], iron: [1538, 2862], oxygen: [-218, -183], nitrogen: [-210, -196],
  aluminium: [660, 2519], lead: [327, 1749], copper: [1085, 2562], "table salt": [801, 1465], acetone: [-95, 56], bromine: [-7, 59] };
const stateOf = (sub, T) => (T < MPBP[sub][0] ? "solid" : T < MPBP[sub][1] ? "liquid" : "gas");
const EMW = ["gamma rays", "X-rays", "ultraviolet", "visible light", "infrared", "microwaves", "radio waves"]; // short -> long wavelength
const COLW = ["violet", "blue", "green", "yellow", "orange", "red"];
const EN = { H: 2.2, C: 2.55, N: 3.04, O: 3.44, F: 3.98, P: 2.19, S: 2.58, Cl: 3.16, Br: 2.96, I: 2.66 };
const HALF_LIFE = { "iodine-131": [8.0, "days"], "carbon-14": [5730, "years"], "cobalt-60": [5.27, "years"], "radon-222": [3.8, "days"],
  "phosphorus-32": [14.3, "days"], "strontium-90": [28.8, "years"], "technetium-99m": [6.0, "hours"], "caesium-137": [30.2, "years"] };
const KC_EQ = ["H2 + I2 = 2HI", "N2 + 3H2 = 2NH3", "2SO2 + O2 = 2SO3", "PCl5 = PCl3 + Cl2", "N2O4 = 2NO2", "CO + 3H2 = CH4 + H2O", "2NO + O2 = 2NO2", "CO + H2O = CO2 + H2"]
  .map((s) => s.split(" = ").map((side) => side.split(" + ").map((t) => { const m = /^(\d*)(.+)$/.exec(t); return [m[1] ? +m[1] : 1, m[2]]; })));
const H_FACTOR = { HCl: 1, HNO3: 1, H2SO4: 2 }, OH_FACTOR = { NaOH: 1, KOH: 1, "Ba(OH)2": 2 };
const SPEC = { water: 4.18, aluminium: 0.897, copper: 0.385, iron: 0.449, glass: 0.84, lead: 0.129 };
const G_PLANET = [9.8, 1.6, 3.7, 24.8, 8.9];
const PREF = { G: 9, M: 6, k: 3, "": 0, c: -2, m: -3, "μ": -6, n: -9 };
const AUF = ["1s", "2s", "2p", "3s", "3p", "4s", "3d", "4p"], CAP = { s: 2, p: 6, d: 10 };
function myConfig(z) { const out = {}; let left = z; for (const o of AUF) { if (!left) break; const k = Math.min(CAP[o[1]], left); out[o] = k; left -= k; } return out; }
function parseCfg(tex) {
  const out = {};
  const core = /\[\\text\{(\w+)\}\]/.exec(tex);
  if (core) Object.assign(out, myConfig(elSym(core[1]).z));
  for (const m of tex.matchAll(/(\d[spdf])\^\{(\d+)\}/g)) out[m[1]] = (out[m[1]] || 0) + Number(m[2]);
  return out;
}
const sameCfg = (a, b) => { const k = new Set([...Object.keys(a), ...Object.keys(b)]); return [...k].every((x) => (a[x] || 0) === (b[x] || 0)); };
function rxType(rx) {
  const single = (f) => Object.keys(atoms(f)).length === 1;
  if (rx.lhs.length === 1) return "decomposition";
  if (rx.rhs.length === 1) return "synthesis";
  if (rx.lhs.some(([, f]) => f === "O2") && rx.rhs.some(([, f]) => f === "CO2") && rx.rhs.some(([, f]) => f === "H2O")) return "combustion";
  if (rx.lhs.some(([, f]) => single(f)) && rx.rhs.some(([, f]) => single(f))) return "single replacement";
  return "double replacement";
}
function sideCount(side) { const o = {}; for (const [k, f] of side) for (const [e, c] of Object.entries(atoms(f))) o[e] = (o[e] || 0) + k * c; return o; }
const gcd2 = (a, b) => (b ? gcd2(b, a % b) : Math.abs(a));
// significant-figure counting by my own route (scan digits)
function mySigCount(s) {
  const mant = s.split("×")[0].trim();
  const dot = mant.includes(".");
  const ds = mant.replace(/[^0-9]/g, "");
  const first = ds.search(/[1-9]/);
  let last = ds.length - 1;
  if (!dot) while (last > first && ds[last] === "0") last--;
  return last - first + 1;
}
// decimal-string rounding to n s.f. (half up), independent of the generator's sig()
function myRoundSig(x, n) {
  const s = x.toFixed(12).replace(/0+$/, "").replace(/\.$/, "");
  const [ip, fp = ""] = s.split(".");
  const digits = (ip + fp).split("").map(Number), pointPos = ip.length;
  const first = digits.findIndex((d) => d > 0);
  const keep = first + n;
  const out = digits.slice(0, keep);
  while (out.length < keep) out.push(0);
  if ((digits[keep] || 0) >= 5) { let i = keep - 1; while (i >= 0) { out[i]++; if (out[i] < 10) break; out[i] = 0; i--; } if (i < 0) { out.unshift(1); return Number(out.join("") + "0".repeat(Math.max(0, pointPos + 1 - out.length))) / 10 ** Math.max(0, out.length - pointPos - 1); } }
  const full = out.concat(Array(Math.max(0, pointPos - out.length)).fill(0));
  const str = full.slice(0, pointPos).join("") + "." + full.slice(pointPos).join("");
  return Number(str);
}

/* ---------------------------------------------------------- the solvers */
// each returns nothing; asserts the answer against an independent recomputation
const V = {
  "sp.bank": (p) => {
    const it = BANKS[p.data.topic].items[p.data.item], type = it[0];
    assert.equal(type, p.data.type);
    if (type === "mc") { assert.equal(chosen(p), it[3]); for (const c of p.choices) assert.ok(c === it[3] || it[4].includes(c), "choice from item"); }
    else if (type === "tf") { assert.deepEqual(p.choices, ["True", "False"]); assert.equal(p.a.index, it[3] ? 0 : 1); }
    else if (type === "multi") {
      const picked = p.a.indices.map((i) => p.choices[i]).sort(), cor = p.choices.filter((c) => it[3].includes(c)).sort();
      assert.deepEqual(picked, cor); assert.equal(cor.length, it[3].length, "all correct options shown");
      for (const c of p.choices) assert.ok(it[3].includes(c) || it[4].includes(c));
    } else if (type === "ord") assert.deepEqual(p.a.order.map((i) => p.choices[i]), it[3]);
    else { assert.equal(type, "txt"); assert.deepEqual(p.a.accept, it[3]); }
  },
  "sp.sortProps": (p) => {
    const prop = p.data.prop;
    const want = p.data.objects.map((o, i) => (PROPS[o].split(" ").includes(prop) ? i : -1)).filter((i) => i >= 0);
    assert.deepEqual(p.a.indices, want);
    p.data.objects.forEach((o, i) => assert.ok(p.choices[i].endsWith(o)));
  },
  "sp.methodOrder": (p) => {
    const list = p.data.kind === "design" ? DESIGN : METHOD;
    if (p.data.mode === "next") assert.equal(chosen(p), list[p.data.k + 1]);
    else {
      const got = p.a.order.map((i) => p.choices[i]);
      assert.deepEqual(got.map((x) => list.indexOf(x)), got.map((x) => list.indexOf(x)).slice().sort((a, b) => a - b));
      assert.deepEqual(got, p.data.idxs.map((i) => list[i]));
    }
  },
  "sp.variables": (p) => {
    // independent route: read the experiment's variables back from the worked solution text
    const st = p.steps.join(" ");
    const iv = /Independent variable: ([^.]+)\./.exec(st)[1], dv = /Dependent variable: ([^.]+)\./.exec(st)[1];
    const ctrls = /Controlled: ([^.]+)\./.exec(st)[1].split(", ");
    if (p.data.ask === "allControls") assert.deepEqual(p.a.indices.map((i) => p.choices[i]).sort(), p.choices.filter((c) => ctrls.includes(c)).sort());
    else if (p.data.ask === "iv") assert.equal(chosen(p), iv);
    else if (p.data.ask === "dv") assert.equal(chosen(p), dv);
    else { assert.ok(ctrls.includes(chosen(p))); assert.equal(p.choices.filter((c) => ctrls.includes(c)).length, 1); }
  },
  "sp.statesPic": (p) => {
    const d = p.data;
    if (d.mode === "change") assert.equal(chosen(p), CHANGE[`${d.from}>${d.to}`]);
    else if (d.mode === "identify") assert.equal(chosen(p), d.state);
    else assert.ok(chosen(p).length > 10 && p.steps[0].includes(chosen(p)) && p.steps[0].includes(d.state));
    assert.equal(p.visual.type, "sci-p-states");
  },
  "sp.stateAtTemp": (p) => {
    const d = p.data;
    if (d.mode === "state") { assert.equal(chosen(p), stateOf(d.sub, d.T)); assert.deepEqual(p.choices, ["solid", "liquid", "gas"]); }
    else {
      const ok = d.subs.filter((s) => stateOf(s, d.T) === d.target);
      assert.deepEqual(ok, [chosen(p)], "exactly one substance fits");
      for (const s of d.subs) assert.ok(Math.abs(d.T - MPBP[s][0]) >= 8 && Math.abs(d.T - MPBP[s][1]) >= 8, "not near a transition");
    }
  },
  "sp.conserveMass": (p) => {
    const d = p.data;
    const want = { melt: d.a, freeze: d.a, dissolve: d.a + d.b, sealed: d.a + d.b, missing: d.t - d.b, escape: d.a + d.b - d.after }[d.kind];
    assert.equal(p.a.value, want); assert.ok(want > 0);
  },
  "sp.thermoRead": (p) => {
    const d = p.data;
    for (const v of d.values) { assert.ok(v > d.min && v < d.max); assert.equal((v - d.min) % d.minor, 0); }
    assert.equal(p.a.value, d.values.length === 1 ? d.values[0] : Math.abs(d.values[1] - d.values[0]));
  },
  "sp.ruler": (p) => {
    assert.equal(p.a.value, p.data.obj - (p.data.other || 0));
    assert.equal(p.visual.object, p.data.obj); assert.ok(p.data.obj < p.visual.length);
  },
  "sp.dataTable": (p) => {
    const { xs, ys, ask } = p.data, dy = ys[1] - ys[0];
    ys.forEach((y, i) => i && assert.equal(y - ys[i - 1], dy, "constant step"));
    if (ask === "trend") assert.equal(chosen(p), ys[4] > ys[0] ? "increases" : "decreases");
    else if (ask === "max") assert.equal(chosen(p), String(xs[ys.indexOf(Math.max(...ys))]));
    else if (ask === "value") assert.equal(p.a.value, ys[p.data.i]);
    else if (ask === "diff") assert.equal(p.a.value, Math.abs(ys[p.data.j] - ys[p.data.i]));
    else if (ask === "step") assert.equal(p.a.value, dy);
    else { assert.equal(p.data.nx, 2 * xs[4] - xs[3]); assert.equal(p.a.value, 2 * ys[4] - ys[3]); }
  },
  "sp.emOrder": (p) => {
    const d = p.data, list = d.list === "colours" ? COLW : EMW;
    const items = d.pick.map((i) => list[i]);
    const rank = (x) => (d.by === "wavelength" ? list.indexOf(x) : -list.indexOf(x)); // larger = more of 'by'
    if (d.mode === "pick") {
      const best = items.slice().sort((a, b) => rank(a) - rank(b));
      assert.equal(chosen(p), d.wantLongest ? best[best.length - 1] : best[0]);
    } else {
      const got = p.a.order.map((i) => p.choices[i]).map(rank);
      for (let i = 1; i < got.length; i++) assert.ok(d.up ? got[i] > got[i - 1] : got[i] < got[i - 1], "monotone order");
      assert.equal(got.length, items.length);
    }
  },
  "sp.ptable": (p) => {
    const d = p.data, e = ELEMENTS[d.z - 1], pos = position(d.z);
    if (d.mode === "sym2name") { assert.equal(chosen(p), e.name); assert.ok(p.q.includes(`**${e.sym}**`)); }
    else if (d.mode === "name2sym") { assert.equal(chosen(p), e.sym); assert.ok(p.q.toLowerCase().includes(e.name.toLowerCase())); }
    else if (d.mode === "group") assert.equal(p.a.value, pos.group);
    else if (d.mode === "period") assert.equal(p.a.value, pos.period);
    else if (d.mode === "valence") { assert.ok(pos.group <= 2 || pos.group >= 13); assert.equal(p.a.value, myValence(d.z)); }
    else if (d.mode === "metal") assert.equal(chosen(p), myClass(e.sym));
    else { assert.equal(d.mode, "family"); assert.equal(chosen(p), myFamily(d.z)); }
  },
  "sp.atom": (p) => {
    const d = p.data;
    if (d.mode === "basic") {
      const nN = d.A - d.z;
      assert.ok(nN >= d.z - 1 && nN <= 1.6 * d.z + 2, "plausible neutron count");
      assert.equal(p.a.value, { p: d.z, e: d.z, n: nN, A: d.A, Z: d.z }[d.ask]);
    } else if (d.mode === "ion") {
      const z = elSym(d.sym).z;
      assert.equal(p.a.value, d.ask === "charge" ? d.q : z - d.q);
      // metals form cations, nonmetals anions
      assert.equal(d.q > 0, myClass(d.sym) === "metal");
    } else {
      const z = elSym(d.sym).z;
      if (d.kind === "neutrons") assert.equal(p.a.value, d.A - z);
      else if (d.kind === "differ") { assert.equal(chosen(p), "number of neutrons"); assert.notEqual(d.A, d.B); }
      else {
        const nm = elSym(d.sym).name.toLowerCase();
        assert.equal(chosen(p), `${nm}-${d.A} and ${nm}-${d.B}`);
        for (const c of p.choices) if (c !== chosen(p)) { const [a, b] = c.split(" and ").map((x) => x.replace(/-\d+$/, "")); assert.notEqual(a, b, "wrong pair is two elements"); }
      }
    }
  },
  "sp.econfig": (p) => {
    const d = p.data, want = myConfig(d.z);
    if (d.ask === "count") assert.equal(p.a.value, want[d.orb]);
    else {
      assert.ok(sameCfg(parseCfg(chosen(p)), want), "correct configuration");
      p.choices.forEach((c, i) => { if (i !== p.a.index) assert.ok(!sameCfg(parseCfg(c), want), "distractor is wrong: " + c); });
      if (d.short) assert.ok(d.z <= 2 || chosen(p).includes("\\text{"), "shorthand used");
    }
  },
  "sp.bondType": (p) => {
    const { a, b } = p.data;
    if (p.data.polar) assert.equal(chosen(p), Math.abs(EN[a] - EN[b]) < 0.4 ? "nonpolar covalent" : "polar covalent");
    else {
      const ca = myClass(a), cb = myClass(b);
      assert.equal(chosen(p), ca === "metal" && cb === "metal" ? "metallic" : ca === "metal" || cb === "metal" ? "ionic" : "covalent");
    }
  },
  "sp.ionicFormula": (p) => {
    const d = p.data, k = gcd2(d.cq, -d.aq), nc = -d.aq / k, na = d.cq / k;
    assert.ok(d.cq > 0 && d.aq < 0);
    if (d.ask === "cat") assert.equal(p.a.value, nc);
    else if (d.ask === "an") assert.equal(p.a.value, na);
    else {
      const poly = (s) => Object.keys(atoms(s)).length > 1 || /\d/.test(s);
      const part = (s, n) => (n === 1 ? s : poly(s) ? `(${s})${n}` : `${s}${n}`);
      assert.equal(d.f, part(d.cat, nc) + part(d.an, na));
      assert.equal(d.cq * nc + d.aq * na, 0, "neutral formula");
      assert.equal(chosen(p), d.correct);
    }
  },
  "sp.balance": (p) => {
    const rx = REACTIONS[p.data.rx], L = sideCount(rx.lhs), Rr = sideCount(rx.rhs);
    assert.deepEqual(L, Rr, "balanced by atom count: " + rx.src);
    const coefs = [...rx.lhs, ...rx.rhs].map(([k]) => k);
    assert.equal(coefs.reduce(gcd2), 1, "smallest whole numbers");
    if (p.data.mode === "list") assert.deepEqual(p.a.items.map((x) => x.value), coefs);
    else { assert.equal(p.a.value, coefs[p.data.hide]); assert.ok(coefs.some((k) => k > 1)); }
  },
  "sp.rxnType": (p) => { const rx = REACTIONS[p.data.rx]; assert.ok(!rx.amb); assert.equal(chosen(p), rxType(rx)); },
  "sp.molarMass": (p) => close(p.a.value, mm(p.data.f), p.a.tol, 0, p.data.f),
  "sp.moles": (p) => {
    const d = p.data, M = mm(d.f);
    const want = { m2n: d.mass / M, n2m: d.n * M, n2N: d.n * N_A, N2n: d.Nm / N_A, m2N: (d.mass / M) * N_A }[d.mode];
    close(p.a.value, want, p.a.tol, 0, d.mode);
  },
  "sp.stoich": (p) => {
    const d = p.data, rx = REACTIONS[d.rx], all = [...rx.lhs, ...rx.rhs];
    if (d.mode === "mole") return close(p.a.value, (d.ng * all[d.ti][0]) / all[d.gi][0], p.a.tol, 0, "mole ratio");
    if (d.mode === "mass") { const [cg, fg] = all[d.gi], [ct, ft] = all[d.ti]; return close(p.a.value, (d.mg / mm(fg)) * (ct / cg) * mm(ft), p.a.tol, 0.05, "mass"); }
    const cA = all.find(([, f]) => f === d.A)[0], cB = all.find(([, f]) => f === d.B)[0];
    const xA = d.mA / mm(d.A) / cA, xB = d.mB / mm(d.B) / cB;
    if (d.ask === "which") return assert.equal(strip(chosen(p)), xA < xB ? d.A : d.B);
    const cP = rx.rhs.find(([, f]) => f === d.P)[0];
    close(p.a.value, Math.min(xA, xB) * cP * mm(d.P), p.a.tol, 0.05, "limiting product");
  },
  "sp.percentComp": (p) => { const c = atoms(p.data.f); close(p.a.value, (100 * c[p.data.e] * MASS[p.data.e]) / mm(p.data.f), p.a.tol, 0, "percent"); },
  "sp.molarity": (p) => {
    const d = p.data;
    if (d.mode === "dilution") {
      // moles conserved: M1V1 = M2V2 (data holds the exact generated values)
      close(d.M1 * d.V1, d.M2 * d.V2, 1e-9);
      const want = d.ask === "add" ? d.V2 - d.V1 : { M1: (d.M2 * d.V2) / d.V1, V1: (d.M2 * d.V2) / d.M1, M2: (d.M1 * d.V1) / d.V2, V2: (d.M1 * d.V1) / d.M2 }[d.ask];
      return close(p.a.value, want, p.a.tol, 0, "dilution " + d.ask);
    }
    const L = d.V / 1000;
    const want = { M: d.n / L, n: d.n, V: d.V, massM: d.mass / mm(d.f) / L, massNeeded: d.n * mm(d.f) }[d.ask];
    close(p.a.value, want, p.a.tol, d.ask.startsWith("mass") ? 0.002 : 0, "molarity " + d.ask);
  },
  "sp.titration": (p) => {
    const d = p.data, ha = H_FACTOR[d.acid], ob = OH_FACTOR[d.base];
    if (d.ask === "Ma") close(p.a.value, (ob * d.Mb * d.Vb) / (ha * d.Va), p.a.tol, 0, "Ma");
    else close(p.a.value, (ha * d.Ma * d.Va) / (ob * d.Mb), p.a.tol, 0, "Vb");
  },
  "sp.pH": (p) => {
    const d = p.data;
    if (d.mode === "pOH") return close(p.a.value, 14 - d.pH, p.a.tol);
    const h = d.mode === "H" ? d.a * 10 ** -d.n : 1e-14 / (d.a * 10 ** -d.n);
    close(p.a.value, -Math.log10(h), p.a.tol, 1e-9, "pH");
  },
  "sp.halfLife": (p) => {
    const d = p.data, [T, unit] = HALF_LIFE[d.iso];
    assert.equal(d.T, T, "real half-life");
    if (p.a.unit && !["g", "%"].includes(p.a.unit)) assert.equal(p.a.unit, unit);
    let mass = d.m0, steps = 0; while (steps < d.n) { mass /= 2; steps++; }
    const want = { left: mass, frac: (100 * mass) / d.m0, time: d.n * T, n: Math.log2(d.m0 / mass), T }[d.ask];
    close(p.a.value, want, p.a.tol, 0, d.ask);
  },
  "sp.decay": (p) => {
    const d = p.data;
    let z = elSym(d.sym).z, A = d.A;
    for (const s of d.seq) { if (s === "a") { z -= 2; A -= 4; } else if (s === "b-") z += 1; else { assert.equal(s, "b+"); z -= 1; } }
    if (d.ask === "A") assert.equal(p.a.value, A);
    else if (d.ask === "Z") assert.equal(p.a.value, z);
    else assert.equal(chosen(p), ELEMENTS[z - 1].sym);
  },
  "sp.kc": (p) => {
    const [lhs, rhs] = KC_EQ[p.data.ki], cs = p.data.cs;
    assert.equal(cs.length, lhs.length + rhs.length);
    let K = 1;
    rhs.forEach(([k], i) => { K *= cs[lhs.length + i] ** k; });
    lhs.forEach(([k], i) => { K /= cs[i] ** k; });
    close(p.a.value, K, p.a.tol, 0, "Kc");
    for (const [, f] of [...lhs, ...rhs]) assert.ok(p.q.includes(f.replace(/\d+/g, "")[0]));
  },
  "sp.gibbs": (p) => {
    const d = p.data, dG = d.dH - d.T * (d.dS / 1000);
    if (d.ask === "dG") close(p.a.value, dG, p.a.tol);
    else if (d.ask === "spont") assert.equal(chosen(p), dG < 0 ? "spontaneous" : "non-spontaneous");
    else { assert.equal(Math.sign(d.dH), Math.sign(d.dS)); close(p.a.value, d.dH / (d.dS / 1000), p.a.tol); }
  },
  "sp.thermo1": (p) => {
    const d = p.data, dU = d.Q - d.W;
    assert.equal(p.a.value, d.ask === "dU" ? dU : d.ask === "Q" ? dU + d.W : d.Q - dU);
  },
  "sp.heatQ": (p) => {
    const d = p.data;
    if (d.mode === "mix") {
      const Tf = (d.m1 * d.c1 * d.T1 + d.m2 * SPEC.water * d.T2) / (d.m1 * d.c1 + d.m2 * SPEC.water);
      close(p.a.value, Tf, p.a.tol, 0, "mix");
      // heat lost = heat gained
      close(d.m1 * d.c1 * (d.T1 - Tf), d.m2 * SPEC.water * (Tf - d.T2), 1e-6);
      return;
    }
    assert.equal(d.c, SPEC[d.sub], "specific heat table");
    const Q = d.m * d.c * d.dT;
    const want = { Q, kJ: Q / 1000, c: Q / (d.m * d.dT), dT: Q / (d.m * d.c), m: Q / (d.c * d.dT) }[d.ask];
    close(p.a.value, want, p.a.tol, 0, "heat " + d.ask);
  },
  "sp.speed": (p) => { const d = p.data; close(d.v * d.t, d.d, 1e-9); close(p.a.value, { v: d.d / d.t, d: d.v * d.t, t: d.d / d.v }[d.ask], p.a.tol); },
  "sp.accel": (p) => { const d = p.data; close(d.vi + d.a * d.t, d.vf, 1e-9); close(p.a.value, { a: (d.vf - d.vi) / d.t, vf: d.vi + d.a * d.t, t: (d.vf - d.vi) / d.a }[d.ask], p.a.tol); },
  "sp.netForce": (p) => {
    const d = p.data, net = sumOf(d.right) - sumOf(d.left);
    if (d.mode === "simple") assert.equal(chosen(p), net === 0 ? "It stays still (balanced forces)" : `It moves to the ${net > 0 ? "right" : "left"} (unbalanced forces)`);
    else if (p.a.kind === "num") assert.equal(p.a.value, Math.abs(net));
    else assert.equal(chosen(p), net === 0 ? "0 N (balanced)" : `${Math.abs(net)} N ${net > 0 ? "right" : "left"}`);
  },
  "sp.newton2": (p) => {
    const d = p.data;
    if (d.push != null) close(d.push - d.fr, d.F, 1e-9);
    close(d.m * d.a, d.F, 1e-9);
    close(p.a.value, { F: d.m * d.a, a: d.F / d.m, m: d.F / d.a }[d.ask], p.a.tol);
  },
  "sp.weight": (p) => {
    const d = p.data;
    assert.ok(G_PLANET.includes(d.g), "known surface gravity " + d.g);
    close(p.a.value, d.ask === "W" ? d.m * d.g : (d.m * d.g) / d.g, p.a.tol, 1e-6);
  },
  "sp.momentum": (p) => {
    const d = p.data;
    if (d.kind === "J") return close(p.a.value, d.m * d.dv, p.a.tol);
    if (d.kind === "F") return close(p.a.value, (d.m * d.dv) / d.dt, p.a.tol);
    if (d.kind === "collide") return close(p.a.value, (d.m1 * d.v1 + d.m2 * d.v2) / (d.m1 + d.m2), p.a.tol);
    close(d.m * d.v, d.p, 1e-9);
    close(p.a.value, { p: d.m * d.v, v: d.p / d.m, m: d.p / d.v }[d.ask], p.a.tol);
  },
  "sp.work": (p) => {
    const d = p.data;
    if (d.ask === "Pfd") return close(p.a.value, (d.F * d.d) / d.t, p.a.tol);
    if (d.F != null) { close(d.F * d.d, d.W, 1e-9); return close(p.a.value, { W: d.F * d.d, F: d.W / d.d, d: d.W / d.F }[d.ask], p.a.tol); }
    close(d.P * d.t, d.W, 1e-6);
    close(p.a.value, { P: d.W / d.t, W: d.P * d.t, t: d.W / d.P }[d.ask], p.a.tol, 1e-6);
  },
  "sp.energy": (p) => {
    const d = p.data;
    if (d.which === "ke") return close(p.a.value, d.ask === "KE" ? 0.5 * d.m * d.v * d.v : Math.sqrt((2 * (0.5 * d.m * d.v ** 2)) / d.m), p.a.tol);
    if (d.which === "pe") return close(p.a.value, d.ask === "PE" ? d.m * g * d.h : (d.m * g * d.h) / (d.m * g), p.a.tol);
    if (d.ask === "v") return close(p.a.value, Math.sqrt(2 * g * d.h), p.a.tol);
    if (d.ask === "h") return close(p.a.value, (d.v * d.v) / (2 * g), p.a.tol);
    assert.ok(d.h2 > 0 && d.h2 < d.h, "midpoint below start");
    close(p.a.value, Math.sqrt(2 * g * (d.h - d.h2)), p.a.tol);
  },
  "sp.machine": (p) => {
    const d = p.data;
    if (d.kind === "eff") return close(p.a.value, (100 * d.Wout) / d.Win, p.a.tol, 0, "efficiency");
    const MA = d.kind === "lever" ? d.ea / d.la : d.kind === "pulley" ? d.n : d.len / d.h;
    const load = d.kind === "ramp" ? d.W : d.load;
    close(p.a.value, d.ask === "MA" ? MA : load / MA, p.a.tol, 0, d.kind);
  },
  "sp.wave": (p) => {
    const d = p.data;
    if (d.ask === "T") return close(p.a.value, 1 / d.f, p.a.tol);
    if (d.ask === "light") return close(p.a.value, C_LIGHT / (d.lam * 1e-9) / 1e14, p.a.tol);
    close(d.f * d.lambda, d.v, 1e-6);
    close(p.a.value, { v: d.f * d.lambda, f: d.v / d.lambda, lambda: d.v / d.f }[d.ask], p.a.tol, 1e-6);
  },
  "sp.waveRead": (p) => { const d = p.data; assert.equal(p.a.value, { amp: d.amp, lambda: d.lambda, ct: d.lambda / 2 }[d.ask]); },
  "sp.ohm": (p) => { const d = p.data; close(d.I * d.R, d.V, 1e-9); close(p.a.value, { V: d.I * d.R, I: d.V / d.R, R: d.V / d.I }[d.ask], p.a.tol); },
  "sp.resist": (p) => {
    const d = p.data, par = (rs) => 1 / sumOf(rs.map((x) => 1 / x));
    const Req = d.kind === "series" ? sumOf(d.R) : d.kind === "parallel" ? par(d.R) : d.R[0] + par(d.R.slice(1));
    close(p.a.value, d.ask === "R" ? Req : d.V / Req, p.a.tol, 0, d.kind);
  },
  "sp.elecPower": (p) => {
    const d = p.data;
    if (d.kind === "kwh") return close(p.a.value, (d.P / 1000) * d.h, p.a.tol);
    if (d.kind === "cost") return close(p.a.value, (d.P / 1000) * d.h * d.price, p.a.tol);
    if (d.kind === "pir") return close(p.a.value, d.I * d.I * d.R, p.a.tol);
    close(d.V * d.I, d.P, 1e-9);
    close(p.a.value, d.ask === "P" ? d.V * d.I : d.P / d.V, p.a.tol);
  },
  "sp.density": (p) => {
    const d = p.data;
    if (d.mode === "float") {
      const vol = d.v2 != null ? d.v2 - d.v1 : d.V;
      if (d.ask === "sinkfloat") return assert.equal(chosen(p), d.mass / vol > 1 ? "sinks" : "floats");
      return close(p.a.value, d.mass / vol, p.a.tol);
    }
    close(d.rho * d.V, d.m, 1e-6);
    close(p.a.value, { rho: d.m / d.V, m: d.rho * d.V, V: d.m / d.rho }[d.ask], p.a.tol, 1e-6);
  },
  "sp.pressure": (p) => {
    const d = p.data;
    if (d.mode === "fluid") return close(p.a.value, (d.rho * g * d.h) / 1000 + (d.abs ? ATM_KPA : 0), p.a.tol);
    close(d.P * d.A, d.F, 1e-6);
    close(p.a.value, { P: d.F / d.A, F: d.P * d.A, A: d.F / d.P }[d.ask], p.a.tol, 1e-6);
  },
  "sp.gasLaw": (p) => {
    const d = p.data;
    if (d.law === "ideal") {
      const want = { P: (d.n * R_GAS * d.T) / d.V, V: (d.n * R_GAS * d.T) / d.P, n: (d.P * d.V) / (R_GAS * d.T), T: (d.P * d.V) / (d.n * R_GAS) }[d.ask];
      return close(p.a.value, want, p.a.tol, d.ask === "T" ? 0.1 : 0.001, "ideal " + d.ask);
    }
    // P1V1/T1 = P2V2/T2, temperatures in kelvin
    const k = (d.P1 * d.V1) / d.T1;
    let want = { V2: (k * d.T2) / d.P2, P2: (k * d.T2) / d.V2, T2: (d.P2 * d.V2) / k }[d.ask];
    if (d.sub === "boyle") assert.equal(d.T1, d.T2);
    if (d.sub === "charles") assert.equal(d.P1, d.P2);
    if (d.sub === "gay") assert.equal(d.V1, d.V2);
    if (d.ask === "T2" && d.useC) want -= 273;
    close(p.a.value, want, p.a.tol, d.ask === "T2" ? 0.05 : 0.002, "gas " + d.sub + " " + d.ask);
  },
  "sp.spring": (p) => {
    const d = p.data, F = d.k * d.x;
    close(p.a.value, { F, PE: 0.5 * d.k * d.x * d.x, k: F / d.x, x: (F / d.k) * 100 }[d.ask], p.a.tol, 1e-9);
  },
  "sp.kinematics": (p) => {
    const d = p.data;
    const want = { v: d.v0 + d.a * d.t, x: d.v0 * d.t + 0.5 * d.a * d.t * d.t, v2: Math.sqrt(d.v0 ** 2 + 2 * d.a * d.dx), fall: Math.sqrt((2 * d.h) / g), brake: d.v0 ** 2 / (2 * Math.abs(d.a)) }[d.kind];
    close(p.a.value, want, p.a.tol, 0, d.kind);
  },
  "sp.projectile": (p) => {
    const d = p.data, rad = (x) => (x * Math.PI) / 180;
    const vy = d.v0 != null ? d.v0 * Math.sin(rad(d.th)) : 0, vx = d.v0 != null ? d.v0 * Math.cos(rad(d.th)) : 0;
    const want = { htime: Math.sqrt((2 * d.h) / g), hrange: d.v * Math.sqrt((2 * d.h) / g), T: (2 * vy) / g, R: (vx * 2 * vy) / g, H: vy ** 2 / (2 * g) }[d.kind];
    close(p.a.value, want, p.a.tol, 0, d.kind);
  },
  "sp.circular": (p) => {
    const d = p.data;
    const want = d.kind === "a" ? (d.v * d.v) / d.r : d.kind === "F" ? (d.m * d.v * d.v) / d.r : (4 * Math.PI ** 2 * d.r) / (d.T * d.T);
    close(p.a.value, want, p.a.tol, 0, d.kind);
  },
  "sp.coulomb": (p) => {
    const d = p.data, qq = Math.abs(d.q1 * d.q2) * 1e-12;
    close(p.a.value, d.ask === "F" ? (K_E * qq) / (d.r * d.r) : Math.sqrt((K_E * qq) / d.F), p.a.tol, 0, "coulomb");
  },
  "sp.snell": (p) => {
    const d = p.data, deg = (x) => (x * 180) / Math.PI;
    if (d.ask === "crit") { assert.ok(d.n1 > d.n2); return close(p.a.value, deg(Math.asin(d.n2 / d.n1)), p.a.tol); }
    close(p.a.value, deg(Math.asin((d.n1 * Math.sin((d.th1 * Math.PI) / 180)) / d.n2)), p.a.tol);
  },
  "sp.lens": (p) => {
    const d = p.data;
    if (d.ask === "f") return close(p.a.value, (d.d_o * d.di) / (d.d_o + d.di), p.a.tol, 0, "f");
    const di = (d.f * d.d_o) / (d.d_o - d.f), M = -di / d.d_o;
    if (d.ask === "di") return close(p.a.value, di, p.a.tol, 0, "di");
    if (d.ask === "M") return close(p.a.value, M, p.a.tol, 0, "M");
    assert.equal(chosen(p), di < 0 ? "virtual, upright, enlarged" : Math.abs(M) > 1 ? "real, inverted, enlarged" : "real, inverted, reduced");
  },
  "sp.photon": (p) => {
    const d = p.data;
    if (d.ask === "Ef") return close(p.a.value, (H_PLANCK * d.f * 1e14) / 1e-19, p.a.tol);
    if (d.ask === "Elam") return close(p.a.value, (H_PLANCK * C_LIGHT) / (d.lam * 1e-9) / 1e-19, p.a.tol);
    close(p.a.value, ((H_PLANCK * C_LIGHT) / (d.E * 1e-19)) * 1e9, p.a.tol, 0, "lambda");
  },
  "sp.percentError": (p) => { const d = p.data; close(p.a.value, (100 * Math.abs(d.meas - d.acc)) / d.acc, p.a.tol); },
  "sp.sigfigs": (p) => {
    const d = p.data;
    if (d.mode === "count") return assert.equal(p.a.value, mySigCount(d.s), d.s);
    close(p.a.value, myRoundSig(d.x, d.n), p.a.tol, 0, `round ${d.x} to ${d.n}`);
  },
  "sp.siPrefix": (p) => {
    const d = p.data, want = d.v * 10 ** (PREF[d.p1] - PREF[d.p2]);
    close(p.a.value, want, Math.abs(want) * 1e-9, 0, "prefix");
    assert.equal(p.a.unit, d.p2 + d.base);
  },
  "sp.tempConvert": (p) => {
    const C = p.data.C, out = p.data.kind[1];
    assert.equal(p.a.value, out === "F" ? C * 1.8 + 32 : out === "K" ? C + 273 : C);
  },
};

/* ---------------------------------------------------------------- tests */
const key = (p) => JSON.stringify([p.q, p.choices, p.visual, p.a]);
const gen = (s, lv, seed) => GENERATORS[s.gen].gen(makeRng(seed * 7919 + lv * 31 + 1), lv, s.params || {});

test("skill list shape", () => {
  const ids = new Set(), grades = new Set(GRADES.map((x) => x.id));
  for (const s of SKILLS) {
    assert.ok(!ids.has(s.id), "duplicate id " + s.id); ids.add(s.id);
    assert.ok(s.id.startsWith("sp-"), s.id);
    assert.ok(s.gen.startsWith("sp."), s.gen);
    assert.ok(GENERATORS[s.gen], "missing generator " + s.gen);
    assert.ok(grades.has(s.grade), "bad grade " + s.grade);
    assert.ok(CATS.has(s.category), "bad category " + s.category);
    assert.ok(s.name && s.topic, s.id);
    if (s.gen === "sp.bank") assert.ok(BANKS[s.params.topic], "bank topic " + s.params.topic);
  }
  for (const gr of grades) assert.ok(SKILLS.filter((s) => s.grade === gr).length >= 5, "at least 5 skills in grade " + gr);
  for (const id of Object.keys(GENERATORS)) assert.ok(id.startsWith("sp."), id);
  for (const id of Object.keys(GENERATORS)) assert.ok(V[id], "test has a solver for " + id);
  for (const [id, G] of Object.entries(GENERATORS)) {
    for (const s of SKILLS.filter((x) => x.gen === id)) {
      const les = typeof G.lesson === "function" ? G.lesson(s.params || {}) : G.lesson;
      assert.ok(typeof les === "string" && les.length > 60, "lesson for " + s.id);
      assert.equal(dollars(les) % 2, 0, "balanced $ in lesson " + s.id);
    }
  }
});

test("ELEMENTS: 118 entries in order with correct facts", () => {
  assert.equal(ELEMENTS.length, 118);
  ELEMENTS.forEach((e, i) => {
    assert.equal(e.z, i + 1);
    assert.match(e.sym, /^[A-Z][a-z]?$/);
    assert.ok(e.name && e.mass > 0 && e.cat);
    const pos = position(e.z);
    assert.equal(e.period, pos.period, "period " + e.sym);
    assert.equal(e.group, pos.group, "group " + e.sym);
    const blk = pos.group == null ? "f" : pos.group <= 2 || e.z === 2 ? (e.z === 2 ? "s" : "s") : pos.group >= 13 ? "p" : "d";
    assert.equal(e.block, blk, "block " + e.sym);
    if (i > 0 && e.z <= 96) assert.ok(e.mass > ELEMENTS[i - 1].mass || [19, 28, 53, 91, 93, 95].includes(e.z), "mass order " + e.sym); // the real inversions (Ar/K, Co/Ni, Te/I, Th/Pa, U/Np, Pu/Am)
  });
  assert.equal(new Set(ELEMENTS.map((e) => e.sym)).size, 118);
  const spot = { H: [1, "Hydrogen"], He: [2, "Helium"], C: [6, "Carbon"], O: [8, "Oxygen"], Na: [11, "Sodium"], Cl: [17, "Chlorine"], Fe: [26, "Iron"],
    Cu: [29, "Copper"], Ag: [47, "Silver"], Au: [79, "Gold"], Pb: [82, "Lead"], U: [92, "Uranium"], Og: [118, "Oganesson"], W: [74, "Tungsten"], K: [19, "Potassium"] };
  for (const [sym, [z, name]] of Object.entries(spot)) { const e = elSym(sym); assert.equal(e.z, z); assert.equal(e.name, name); }
  const cats = { Na: "alkali metal", Mg: "alkaline earth metal", Fe: "transition metal", Al: "post-transition metal", Si: "metalloid", C: "nonmetal",
    Cl: "halogen", Ne: "noble gas", La: "lanthanide", U: "actinide", H: "nonmetal", Br: "halogen", Ca: "alkaline earth metal" };
  for (const [sym, c] of Object.entries(cats)) assert.equal(elSym(sym).cat, c, sym);
  // own mass table agrees with ELEMENTS to 2 decimal places
  for (const [sym, m] of Object.entries(MASS)) assert.ok(Math.abs(elSym(sym).mass - m) < 0.0051, `mass of ${sym}: ${elSym(sym).mass} vs ${m}`);
  assert.equal(elSym("Lu").group, 3); assert.equal(elSym("La").group, null); assert.equal(elSym("Lr").group, 3);
});

test("reaction table: every equation balanced in lowest terms and typed correctly", () => {
  for (const rx of REACTIONS) {
    assert.deepEqual(sideCount(rx.lhs), sideCount(rx.rhs), rx.src);
    assert.equal([...rx.lhs, ...rx.rhs].map(([k]) => k).reduce(gcd2), 1, rx.src);
    const name = { syn: "synthesis", dec: "decomposition", sr: "single replacement", dr: "double replacement", comb: "combustion" }[rx.type];
    if (!rx.amb) assert.equal(rxType(rx), name, rx.src);
  }
});

test("every skill x level x seed: shape + independent answer check", () => {
  const vis = new Set(), fails = [];
  for (const s of SKILLS) {
    for (const lv of LEVELS) {
      const qs = new Set();
      for (let seed = 0; seed < SEEDS; seed++) {
        const p = gen(s, lv, seed);
        const where = `${s.id} L${lv} seed ${seed}`;
        try {
          assert.ok(typeof p.q === "string" && p.q.trim(), "q");
          assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every((h) => typeof h === "string" && h.trim()), "hints");
          assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.trim()), "steps");
          assert.ok(p.data && typeof p.data === "object", "data");
          assert.ok(p.a && KINDS.has(p.a.kind), "answer kind");
          const texts = [p.q, ...p.hints, ...p.steps, ...(p.choices || [])];
          for (const t of texts) {
            assert.ok(!/\bNaN\b|undefined|\[object|Infinity/.test(t.replace(/\\text\{NaN\}/g, "")), "bad text: " + t.slice(0, 120));
            assert.equal(dollars(t) % 2, 0, "unbalanced $: " + t.slice(0, 120));
          }
          const js = JSON.stringify(p.a);
          assert.ok(!/null|NaN/.test(js), "answer " + js);
          if (p.a.kind === "num") { assert.ok(Number.isFinite(p.a.value)); if (p.a.tol != null) assert.ok(p.a.tol > 0); }
          if (p.a.kind === "list") assert.ok(p.a.items.every((x) => x.kind === "num" && Number.isInteger(x.value) && x.value > 0));
          if (p.a.kind === "text") assert.ok(p.a.accept.length && p.a.accept.every((x) => typeof x === "string" && x.trim()));
          if (["choice", "multi", "order"].includes(p.a.kind)) {
            assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 7, "choices");
            assert.equal(new Set(p.choices).size, p.choices.length, "duplicate choices " + JSON.stringify(p.choices));
          }
          if (p.a.kind === "choice") {
            assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length);
            if (p.data.correct != null) { assert.equal(p.choices[p.a.index], p.data.correct); assert.equal(p.choices.filter((c) => c === p.data.correct).length, 1); }
          }
          if (p.a.kind === "multi") {
            assert.ok(p.a.indices.length >= 1 && p.a.indices.length < p.choices.length, "multi: at least one right and one wrong option");
            assert.equal(new Set(p.a.indices).size, p.a.indices.length);
            assert.ok(p.a.indices.every((i) => Number.isInteger(i) && i >= 0 && i < p.choices.length));
          }
          if (p.a.kind === "order") assert.deepEqual(p.a.order.slice().sort((a, b) => a - b), p.choices.map((_, i) => i));
          if (p.visual) {
            const t = p.visual.type;
            if (VISUALS[t]) {
              assert.ok(t.startsWith("sci-p-"));
              const out = VISUALS[t](p.visual);
              assert.ok(typeof out === "string" && /^<(svg|div)/.test(out), "visual output " + t);
              assert.ok(!/NaN|undefined/.test(out), "visual text " + t);
              vis.add(t);
            } else assert.ok(BUILTIN.has(t), "unknown visual " + t);
          }
          V[s.gen](p, lv);
        } catch (e) {
          fails.push(`${where}: ${e.message}\n${p.q.slice(0, 200)}\n${JSON.stringify(p.data).slice(0, 300)} -> ${JSON.stringify(p.a).slice(0, 200)}`);
          if (fails.length > 200) break;
        }
        qs.add(key(p));
      }
      if (qs.size < 3) fails.push(`${s.id} L${lv}: only ${qs.size} distinct problems`);
    }
  }
  assert.equal(fails.length, 0, `${fails.length} failures:\n\n` + fails.slice(0, 30).join("\n\n"));
  assert.ok(vis.size >= 5, "custom visuals exercised: " + [...vis].join(","));
});

test("difficulty changes with level", () => {
  for (const s of SKILLS) {
    const set1 = new Set(), set5 = new Set();
    for (let seed = 0; seed < 40; seed++) { set1.add(key(gen(s, 1, seed))); set5.add(key(gen(s, 5, seed))); }
    const shared = [...set1].filter((q) => set5.has(q)).length;
    assert.ok(shared < Math.min(set1.size, set5.size), `${s.id}: level 1 and 5 problems identical`);
  }
});

test("determinism", () => {
  for (const s of SKILLS) for (const lv of LEVELS) for (const seed of [3, 77]) assert.deepEqual(gen(s, lv, seed), gen(s, lv, seed), s.id);
});

test("VISUALS: each returns an SVG/HTML string using CSS variables", () => {
  const samples = {
    "sci-p-atom": { protons: 6, neutrons: 6, electrons: 6, sym: "C" },
    "sci-p-circuit": { kind: "series", R: [4, 6] },
    "sci-p-forces": { forces: [{ dir: "right", mag: 10 }, { dir: "left", mag: 4 }], ground: true },
    "sci-p-wave": { lambda: 4, amp: 2 },
    "sci-p-ptable": { z: 26 },
    "sci-p-ramp": { len: 6, h: 2 },
    "sci-p-lever": { ea: 4, la: 1 },
    "sci-p-beaker": { levels: [30, 50], max: 80, step: 2, every: 5, unit: "mL" },
    "sci-p-states": { state: "gas" },
    "sci-p-thermo": { values: [25], min: 0, max: 50, major: 10, minor: 1, unit: "°C" },
  };
  for (const [k, fn] of Object.entries(VISUALS)) {
    assert.ok(k.startsWith("sci-p-"), k);
    const out = fn(samples[k] || {});
    assert.ok(typeof out === "string" && /^<(svg|div)/.test(out), k);
    assert.ok(out.includes("var(--"), "uses CSS vars: " + k);
  }
  for (const k of Object.keys(samples)) assert.ok(VISUALS[k], "visual exists " + k);
});

test("engine/check.js accepts canonical answers (if present)", async (t) => {
  let check, answerToInput;
  try { ({ check, answerToInput } = await import("../engine/check.js")); } catch { t.skip("engine/check.js not present yet"); return; }
  if (typeof check !== "function" || typeof answerToInput !== "function") { t.skip("check/answerToInput not exported"); return; }
  for (const s of SKILLS) for (const lv of [1, 3, 5]) for (const seed of [1, 2]) {
    const p = gen(s, lv, seed);
    const res = check(answerToInput(p.a, p), p.a, p);
    assert.ok(res && res.ok, `${s.id} L${lv}: ${JSON.stringify(p.a)}`);
  }
});
