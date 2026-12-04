// Tests for subjects/science/more-elem.js, more-high.js and glossary.js.
// Run from the app folder:  node --test tests/science-more.test.mjs
// Every new skill x levels 1..5 x 100+ seeds. Answers are recomputed INDEPENDENTLY from problem.data with
// this file's own formulas and tables (own Morse table, own formula parser, own IUPAC alkane namer, own
// covalent namer, own Punnett enumeration, own cross product, constants typed here).
import test from "node:test";
import assert from "node:assert/strict";
import * as EL from "../subjects/science/more-elem.js";
import * as HI from "../subjects/science/more-high.js";
import { GLOSSARY } from "../subjects/science/glossary.js";
import { SUBJECT, SKILLS as ALL_SCI, GENERATORS as ALL_GEN } from "../subjects/science/index.js";
import { glossaryProblems } from "../engine/vocab.js";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const SEEDS = 110;
const CATS = SUBJECT.categories.map((c) => c.id);
const GEN = { ...EL.GENERATORS, ...HI.GENERATORS };
const SK = [...EL.SKILLS, ...HI.SKILLS];

/* ------------------------------------------------------------------ helpers */
const chosen = (p) => p.choices[p.a.index];
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol + 1e-9 * Math.max(1, Math.abs(b));
// rounded numeric answer: value must be the exact value rounded to data.dp (half a unit, plus float slack)
function rounded(p, exact, msg) {
  assert.equal(p.a.kind, "num", msg);
  const dp = p.data.dp;
  assert.ok(Number.isInteger(dp), msg + " dp");
  const half = 0.5 * 10 ** -dp;
  assert.ok(Math.abs(p.a.value - exact) <= half + 1e-9 * Math.max(1, Math.abs(exact)), `${msg}: got ${p.a.value}, exact ${exact} (dp ${dp})`);
  assert.ok(p.a.tol > 0 && p.a.tol <= 10 ** -dp + 1e-12, msg + " tol");
}
function exactNum(p, v, msg) {
  assert.equal(p.a.kind, "num", msg);
  assert.ok(near(p.a.value, v, 1e-9), `${msg}: got ${p.a.value}, expected ${v}`);
}
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const choose = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1); return r; };
function fracIs(p, n, d, msg) { assert.equal(p.a.kind, "frac", msg); const g = gcd(n, d); assert.equal(p.a.n, n / g, msg); assert.equal(p.a.d, d / g, msg); }

/* ------------------------------------------------------------------ own tables */
const SIZE = ["bee", "mouse", "rabbit", "goat", "horse", "elephant", "whale"];
const MORSE = { A: ".-", C: "-.-.", D: "-..", E: ".", G: "--.", I: "..", M: "--", N: "-.", O: "---", P: ".--.", S: "...", T: "-", U: "..-" };
const DAY = { January: 9, February: 10, March: 12, April: 13, May: 14, June: 15, July: 15, August: 14, September: 12, October: 11, November: 10, December: 9 };
const FACTORS = { "km/h>m/s": 1 / 3.6, "m/s>km/h": 3.6, "g/cm³>kg/m³": 1000, "min>s": 60, "h>s": 3600, "mL>L": 0.001, "cm²>m²": 0.0001, "L>cm³": 1000, "mi>km": 1.609 };
const METRIC_F = { "m>cm": 100, "cm>mm": 10, "km>m": 1000, "kg>g": 1000, "L>mL": 1000 };

function atoms(f) {
  let i = 0;
  const grp = () => {
    const out = {};
    while (i < f.length && f[i] !== ")") {
      let part;
      if (f[i] === "(") { i++; part = grp(); assert.equal(f[i], ")"); i++; } else { const m = /^[A-Z][a-z]?/.exec(f.slice(i)); assert.ok(m, f); part = { [m[0]]: 1 }; i += m[0].length; }
      const n = /^\d+/.exec(f.slice(i)); const k = n ? +n[0] : 1; if (n) i += n[0].length;
      for (const e in part) out[e] = (out[e] || 0) + part[e] * k;
    }
    return out;
  };
  return grp();
}

// own binary covalent namer
const PFX = [null, "mono", "di", "tri", "tetra", "penta", "hexa", "hepta", "octa", "nona", "deca"];
const NM = { C: "carbon", N: "nitrogen", S: "sulfur", P: "phosphorus", Si: "silicon", B: "boron", Cl: "chlorine", I: "iodine", Xe: "xenon", Br: "bromine", Se: "selenium" };
const ANION = { O: "ox", F: "fluor", Cl: "chlor", S: "sulf", Br: "brom" };
function myCovalent(f) {
  const m = /^([A-Z][a-z]?)(\d*)([A-Z][a-z]?)(\d*)$/.exec(f);
  const a = m[1], na = +(m[2] || 1), b = m[3], nb = +(m[4] || 1);
  let second = ANION[b] + "ide";
  let p = PFX[nb];
  if (b === "O" && (p.endsWith("a") || p.endsWith("o"))) p = p.slice(0, -1);
  return `${na > 1 ? PFX[na] : ""}${NM[a]} ${p}${second}`;
}
const KNOWN_COVALENT = { CO: "carbon monoxide", CO2: "carbon dioxide", N2O4: "dinitrogen tetroxide", N2O5: "dinitrogen pentoxide", P4O10: "tetraphosphorus decoxide", SF6: "sulfur hexafluoride", CCl4: "carbon tetrachloride", Cl2O7: "dichlorine heptoxide", N2O: "dinitrogen monoxide", PCl5: "phosphorus pentachloride" };

// own IUPAC alkane namer (independent implementation): builds the full carbon graph, finds the longest chain(s)
// by search, prefers more substituents, then lowest locants, then alphabetical first-cited.
function myAlkane(n, subs) {
  // build graph
  const adj = [];
  const add = () => { adj.push([]); return adj.length - 1; };
  const link = (u, v) => { adj[u].push(v); adj[v].push(u); };
  const main = []; for (let i = 0; i < n; i++) { main.push(add()); if (i) link(main[i - 1], main[i]); }
  for (const s of subs) { let prev = main[s.p - 1]; for (let k = 0; k < s.t; k++) { const c = add(); link(prev, c); prev = c; } }
  const N = adj.length;
  // all simple paths between leaves (tree, so unique path)
  const leaves = [...Array(N).keys()].filter((v) => adj[v].length <= 1);
  const path = (s, t) => { const par = Array(N).fill(-1); const st = [s]; par[s] = s; while (st.length) { const u = st.pop(); for (const w of adj[u]) if (par[w] < 0) { par[w] = u; st.push(w); } } const out = [t]; while (out[out.length - 1] !== s) out.push(par[out[out.length - 1]]); return out.reverse(); };
  let best = null;
  for (const s of leaves) for (const t of leaves) {
    if (s === t && N > 1) continue;
    const ch = N === 1 ? [s] : path(s, t);
    const onChain = new Set(ch);
    // substituents: branch sizes hanging off each chain carbon (must be straight methyl/ethyl to name)
    const items = [];
    let ok = true;
    ch.forEach((c, idx) => {
      for (const w of adj[c]) if (!onChain.has(w)) {
        // size of branch
        let size = 0, cur = w, prev = c, straight = true;
        while (true) { size++; const nx = adj[cur].filter((x) => x !== prev); if (nx.length > 1) straight = false; if (!nx.length) break; prev = cur; cur = nx[0]; if (!straight) break; }
        if (!straight || size > 2) ok = false;
        items.push({ p: idx + 1, t: size });
      }
    });
    if (!ok) continue;
    const locs = items.map((x) => x.p).sort((a, b) => a - b);
    const ethylLocs = items.filter((x) => x.t === 2).map((x) => x.p).sort((a, b) => a - b);
    const cand = { len: ch.length, cnt: items.length, locs, ethylLocs, items };
    const better = (A, B) => {
      if (A.len !== B.len) return A.len > B.len;
      if (A.cnt !== B.cnt) return A.cnt > B.cnt;
      for (let i = 0; i < A.locs.length; i++) if (A.locs[i] !== B.locs[i]) return A.locs[i] < B.locs[i];
      for (let i = 0; i < A.ethylLocs.length; i++) if (A.ethylLocs[i] !== B.ethylLocs[i]) return A.ethylLocs[i] < B.ethylLocs[i];
      return false;
    };
    if (!best || better(cand, best)) best = cand;
  }
  const root = ["", "meth", "eth", "prop", "but", "pent", "hex", "hept", "oct", "non", "dec"][best.len];
  const mult = ["", "", "di", "tri", "tetra"];
  const groups = [];
  for (const [t, nm] of [[2, "ethyl"], [1, "methyl"]]) { const ps = best.items.filter((x) => x.t === t).map((x) => x.p).sort((a, b) => a - b); if (ps.length) groups.push(`${ps.join(",")}-${mult[ps.length]}${nm}`); }
  return groups.join("-") + root + "ane";
}
function myChain(kind, n, k) {
  const root = ["", "meth", "eth", "prop", "but", "pent", "hex", "hept", "oct"][n];
  if (kind === "ene") { const loc = Math.min(k, n - k); return n === 2 ? "ethene" : n === 3 ? "propene" : `${root}-${loc}-ene`; }
  const loc = Math.min(k, n + 1 - k); return n === 1 ? "methanol" : n === 2 ? "ethanol" : `${root}an-${loc}-ol`;
}
// carbons in an alkane name (parent + methyl/ethyl branches)
function carbonsInName(name) {
  const roots = { meth: 1, eth: 2, prop: 3, but: 4, pent: 5, hex: 6, hept: 7, oct: 8 };
  const parent = /(meth|eth|prop|but|pent|hex|hept|oct)ane$/.exec(name);
  let c = roots[parent[1]];
  const head = name.slice(0, parent.index);
  for (const m of head.matchAll(/([\d,]+)-(di|tri|tetra)?(methyl|ethyl)/g)) c += m[1].split(",").length * (m[3] === "ethyl" ? 2 : 1);
  return c;
}
const FG_OWN = { "CH₃CH₂OH": "alcohol", "CH₃CH₂CH₂OH": "alcohol", "CH₃CHO": "aldehyde", "CH₃CH₂CHO": "aldehyde", "CH₃COCH₃": "ketone", "CH₃COCH₂CH₃": "ketone", "CH₃COOH": "carboxylic acid", "CH₃CH₂COOH": "carboxylic acid", "CH₃COOCH₂CH₃": "ester", "HCOOCH₃": "ester", "CH₃CH₂NH₂": "amine", "(CH₃)₂NH": "amine", "CH₃CONH₂": "amide", "CH₃OCH₃": "ether", "CH₃CH₂OCH₂CH₃": "ether", "CH₃CH₂Cl": "haloalkane", "CH₃Br": "haloalkane", "CH₂=CH₂": "alkene", "CH₃CH=CH₂": "alkene", "HC≡CH": "alkyne", "CH₃C≡CH": "alkyne", "CH₃CN": "nitrile", "CH₃SH": "thiol" };
const OX_FIXED = { H: 1, O: -2, F: -1, Cl: -1, Na: 1, K: 1, Ca: 2 };
const AXES = { "+x": [1, 0, 0], "−x": [-1, 0, 0], "+y": [0, 1, 0], "−y": [0, -1, 0], "+z": [0, 0, 1], "−z": [0, 0, -1] };
const crossP = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const ISO = { 1: 1, 2: 1, 3: 1, 4: 2, 5: 3, 6: 5, 7: 9 };
const g = 9.8, kC = 8.99e9;

/* ------------------------------------------------------------------ generic table questions */
function checkTable(p, msg) {
  const { xs, ys, ask } = p.data;
  if (ask === "maxX" || ask === "minX") {
    const t = ask === "maxX" ? Math.max(...ys) : Math.min(...ys);
    assert.equal(ys.filter((y) => y === t).length, 1, msg + " unique extreme");
    assert.equal(chosen(p), String(xs[ys.indexOf(t)]), msg);
  } else if (ask === "read") exactNum(p, ys[p.data.i], msg);
  else if (ask === "range") exactNum(p, Math.max(...ys) - Math.min(...ys), msg);
  else if (ask === "diff") exactNum(p, Math.abs(ys[p.data.i] - ys[p.data.j]), msg);
  else if (ask === "total") exactNum(p, ys.reduce((s, y) => s + y, 0), msg);
  else if (ask === "mean") { const m = ys.reduce((s, y) => s + y, 0) / ys.length; assert.ok(Math.abs(p.a.value - m) <= 0.05 + 1e-9, msg + " mean"); }
  else if (ask === "trend") {
    const inc = ys.every((y, i) => i === 0 || y > ys[i - 1]), dec = ys.every((y, i) => i === 0 || y < ys[i - 1]);
    assert.ok(inc || dec, msg + " monotone data");
    assert.ok(chosen(p).endsWith(inc ? "increases" : "decreases"), msg + " trend");
  } else assert.fail(msg + " unknown ask " + ask);
}

/* ------------------------------------------------------------------ per-generator verifiers */
const V = {
  "sc2.bigSmall": (p) => { const idx = p.data.names.map((n) => SIZE.indexOf(n)); const want = p.data.want === "bigger" ? Math.max(...idx) : Math.min(...idx); assert.equal(chosen(p), SIZE[want]); },
  "sc2.weatherChart": (p) => {
    const { labels, values, ask, i, j } = p.data;
    assert.equal(new Set(values).size, values.length);
    if (ask === "count") exactNum(p, values[i], "count");
    else if (ask === "total") exactNum(p, values.reduce((s, x) => s + x, 0), "total");
    else if (ask === "more") { assert.ok(values[i] > values[j]); exactNum(p, values[i] - values[j], "more"); }
    else { const t = ask === "most" ? Math.max(...values) : Math.min(...values); assert.equal(chosen(p), labels[values.indexOf(t)]); }
  },
  "sc2.daylight": (p) => { p.data.xs.forEach((x, i) => assert.equal(p.data.ys[i], DAY[x], "daylight table " + x)); checkTable(p, "daylight"); },
  "sc2.plantGraph": (p) => checkTable(p, "plant"),
  "sc2.tempData": (p) => checkTable(p, "temp"),
  "sc2.magnetDistance": (p) => { const ys = p.data.ys; for (let i = 1; i < ys.length; i++) assert.ok(ys[i] < ys[i - 1], "weaker with distance"); checkTable(p, "magnet"); },
  "sc2.traitVariation": (p) => checkTable(p, "trait"),
  "sc2.erosionData": (p) => { const ys = p.data.ys; for (let i = 1; i < ys.length; i++) assert.ok(ys[i] > ys[i - 1]); checkTable(p, "erosion"); },
  "sc2.dissolveData": (p) => { const ys = p.data.ys; for (let i = 1; i < ys.length; i++) assert.ok(ys[i] < ys[i - 1]); checkTable(p, "dissolve"); },
  "sc2.shadowData": (p) => {
    if (p.data.mode === "dir") { assert.equal(chosen(p), p.data.morning ? "west" : "east"); return; }
    const ys = p.data.ys; assert.equal(Math.min(...ys), ys[2], "shortest at noon"); checkTable(p, "shadow");
  },
  "sc2.photoData": (p) => {
    if (p.data.ask === "iv" || p.data.ask === "dv" || p.data.ask === "cv") { assert.equal(chosen(p), { iv: "the distance of the lamp", dv: "the number of bubbles per minute", cv: "the water temperature" }[p.data.ask]); return; }
    if (p.data.mode === "mean") { exactNum(p, p.data.tr.reduce((s, x) => s + x, 0) / 3, "mean"); assert.ok(Number.isInteger(p.a.value)); return; }
    checkTable(p, "photo");
  },
  "sc2.biodiversity": (p) => {
    const kA = new Set(p.data.A).size;
    if (p.data.mode === "count") return exactNum(p, kA, "kinds");
    const kB = new Set(p.data.B).size;
    assert.notEqual(kA, kB);
    if (p.data.mode === "diff") return exactNum(p, Math.abs(kA - kB), "diff");
    assert.equal(chosen(p), kA > kB ? "Pond A" : "Pond B");
  },
  "sc2.morse": (p) => {
    const { word, keyLetters } = p.data;
    const msg = p.q.split("**Message:** ")[1].trim();
    const decoded = msg.split("  /  ").map((code) => Object.keys(MORSE).find((c) => MORSE[c] === code.replace(/•/g, ".").replace(/—/g, "-"))).join("");
    assert.equal(decoded, word);
    assert.equal(chosen(p), word);
    for (const c of word) assert.ok(keyLetters.includes(c));
  },
  "sc2.metric": (p) => { const { v, from, to, down } = p.data; const f = down ? METRIC_F[`${from}>${to}`] : METRIC_F[`${to}>${from}`]; assert.ok(f); exactNum(p, down ? v * f : v / f, "metric"); },
  "sc2.waterPercent": (p) => {
    const d = p.data;
    const want = { fresh100: () => 100 - d.salt, scaled: () => (d.total * 3) / 100, freshOf: () => d.total - (d.total * 3) / 100, frozen: () => (d.fresh * 2) / 3, two: () => (d.total * 3) / 100 / 3 }[d.mode]();
    exactNum(p, want, "water " + d.mode); assert.ok(Number.isInteger(p.a.value));
  },
  "sc2.dtTable": (p) => { const { ts, ds, i, j } = p.data; exactNum(p, (ds[j] - ds[i]) / (ts[j] - ts[i]), "speed"); },
  "sc2.predict": (p) => { const { xs, ys, x } = p.data; const slope = (ys[3] - ys[0]) / (xs[3] - xs[0]); for (let i = 1; i < 4; i++) assert.ok(near((ys[i] - ys[i - 1]) / (xs[i] - xs[i - 1]), slope, 1e-9), "linear"); exactNum(p, ys[0] + slope * (x - xs[0]), "predict"); },
  "sc2.countAtoms": (p) => { const c = atoms(p.data.f); const want = p.data.mode === "total" ? Object.values(c).reduce((s, x) => s + x, 0) * p.data.coef : c[p.data.e] * p.data.coef; exactNum(p, want, "atoms " + p.data.f); },
  "sc2.thunder": (p) => { const { mode, t } = p.data; assert.equal(p.data.v, 343); if (mode === "time") exactNum(p, t, "time"); else if (mode === "km") assert.ok(Math.abs(p.a.value - (343 * t) / 1000) <= 0.005 + 1e-9); else exactNum(p, 343 * t, "m"); },
  "sc2.gravityRatio": (p) => { const { F, a, b } = p.data; assert.ok(a !== 1 || b !== 1); exactNum(p, (F * a) / (b * b), "gravity"); },
  "sc2.co2Trend": (p) => {
    const { years, vals, ask, ahead } = p.data; const n = vals.length;
    const rate = (vals[n - 1] - vals[0]) / (years[n - 1] - years[0]);
    if (ask === "rise") exactNum(p, vals[n - 1] - vals[0], "rise");
    else if (ask === "rate") assert.ok(Math.abs(p.a.value - rate) <= 0.005 + 1e-9);
    else assert.ok(Math.abs(p.a.value - (vals[n - 1] + rate * ahead)) <= 0.05 + 1e-9);
  },
  "sc2.keRatio": (p) => { const { KE, a, b } = p.data; exactNum(p, KE * a * b * b, "ke"); },

  /* ---- high school ---- */
  "sc2.displacement": (p) => {
    const { legs, ask, T } = p.data; const dist = legs.reduce((s, x) => s + Math.abs(x), 0), disp = legs.reduce((s, x) => s + x, 0);
    if (ask === "dist") exactNum(p, dist, "dist"); else if (ask === "disp") exactNum(p, disp, "disp"); else rounded(p, (ask === "spd" ? dist : disp) / T, ask);
  },
  "sc2.efficiency": (p) => {
    const d = p.data;
    if (d.ask === "eff") rounded(p, (d.out / d.Ein) * 100, "eff"); else if (d.ask === "wasted") exactNum(p, d.Ein - d.out, "wasted");
    else if (d.ask === "out") rounded(p, (d.Ein * d.effPct) / 100, "out"); else rounded(p, d.out / (d.effPct / 100), "in");
  },
  "sc2.unitConv": (p) => { const f = FACTORS[`${p.data.from}>${p.data.to}`]; assert.ok(f, "own factor"); rounded(p, p.data.v * f, "conv"); },
  "sc2.covalentName": (p) => {
    const nm = myCovalent(p.data.f);
    if (p.data.dir === "name") assert.equal(chosen(p), nm);
    else { assert.ok(p.q.includes(nm)); const sub = chosen(p).replace(/\$|\\text\{|\}|_\{|\}/g, ""); assert.equal(sub.replace(/[{}]/g, ""), p.data.f); }
  },
  "sc2.friction": (p) => {
    const d = p.data, f = d.mu * d.mass * g;
    if (d.ask === "f") rounded(p, f, "f"); else if (d.ask === "mu") rounded(p, d.f / (d.mass * g), "mu");
    else if (d.ask === "net") rounded(p, d.F - f, "net"); else rounded(p, (d.F - f) / d.mass, "acc");
  },
  "sc2.incomplete": (p) => {
    const { p1, p2, want } = p.data; let c = 0;
    for (const x of p1) for (const y of p2) if ([x, y].sort().join("") === [...want].sort().join("")) c++;
    exactNum(p, c * 25, "incomplete");
  },
  "sc2.harmonics": (p) => {
    const d = p.data;
    if (d.ask === "lam") rounded(p, (2 * d.Lm) / d.n, "lam"); else if (d.ask === "v") rounded(p, d.f1 * 2 * d.Lm, "v");
    else if (d.ask === "fn") rounded(p, d.n * d.f1, "fn"); else rounded(p, (d.n * d.v) / (2 * d.Lm), "f");
  },
  "sc2.gasStoich": (p) => {
    const d = p.data;
    const want = { ratio: () => (d.V * d.cj) / d.ci, nToV: () => d.n * 22.4, vToN: () => d.V / 22.4, vToG: () => (d.V / 22.4) * d.M, gToV: () => (d.g / d.M) * 22.4 }[d.ask]();
    rounded(p, want, "gas " + d.ask);
  },
  "sc2.rxnHeat": (p) => { const d = p.data; rounded(p, d.ask === "mol" ? d.n * d.dH : d.ask === "g" ? (d.g / d.M) * d.dH : (d.q / d.dH) * d.M, "heat"); },
  "sc2.surfaceG": (p) => { const d = p.data; const gg = (6.67e-11 * d.M * 1e24) / (d.R * 1e6) ** 2; rounded(p, d.ask === "weight" ? d.mass * gg : gg, "g"); },
  "sc2.oxNum": (p) => {
    const { f, q, c } = p.data; const cnt = atoms(f); let others = 0;
    for (const [e, n] of Object.entries(cnt)) if (e !== c) { assert.ok(e in OX_FIXED, "fixed ox for " + e); others += OX_FIXED[e] * n; }
    const x = (q - others) / cnt[c]; assert.ok(Number.isInteger(x)); exactNum(p, x, "ox " + f);
  },
  "sc2.genProb": (p) => {
    // full enumeration over all gamete combinations (independent of the per-gene shortcut)
    const { p1, p2, target, mode } = p.data; const k = p1.length;
    let hit = 0, tot = 0;
    const rec = (i, gen) => {
      if (i === k) { tot++; const ok = gen.every((pair, j) => { const t = target[j]; if (mode === "geno") return [...pair].sort().join("") === [...t].sort().join(""); return t.endsWith("_") ? pair.includes(t[0]) : !pair.includes(t[0].toUpperCase()); }); if (ok) hit++; return; }
      for (const a of p1[i]) for (const b of p2[i]) rec(i + 1, [...gen, a + b]);
    };
    rec(0, []);
    fracIs(p, hit, tot, "genProb");
    assert.ok(hit > 0);
  },
  "sc2.workFriction": (p) => {
    const d = p.data;
    const want = { stop: () => (d.v0 ** 2) / (2 * d.mu * g), work: () => 0.5 * d.mass * d.v0 ** 2, mu: () => (d.v0 ** 2) / (2 * g * d.d), speed: () => Math.sqrt(d.v0 ** 2 - 2 * d.mu * g * d.d) }[d.ask]();
    rounded(p, want, "wf " + d.ask);
  },
  "sc2.pcr": (p) => {
    const d = p.data;
    if (d.ask === "copies") exactNum(p, d.N0 * Math.pow(2, d.n), "copies");
    else if (d.ask === "time") exactNum(p, d.per * d.nc, "time");
    else { const n = Math.ceil(Math.log2(d.target / d.N0) - 1e-12); exactNum(p, Math.max(0, n), "cycles"); }
  },
  "sc2.funcGroup": (p) => assert.equal(chosen(p), FG_OWN[p.data.f]),
  "sc2.alkaneName": (p) => assert.equal(chosen(p), myAlkane(p.data.n, p.data.subs)),
  "sc2.alkeneAlcohol": (p) => assert.equal(chosen(p), myChain(p.data.kind, p.data.n, p.data.k)),
  "sc2.dou": (p) => { const d = p.data; exactNum(p, (2 * d.c + 2 + d.nN - d.h - d.nX) / 2, "dou"); },
  "sc2.isomers": (p) => {
    if (p.data.mode === "count") return exactNum(p, ISO[p.data.n], "isomers");
    assert.equal(carbonsInName(chosen(p)), p.data.n);
    for (const c of p.choices) if (c !== chosen(p)) assert.notEqual(carbonsInName(c), p.data.n, "distractor " + c);
  },
  "sc2.percentYield": (p) => {
    const d = p.data; const theo = (d.g / d.MR) * (d.b / d.a) * d.MP;
    rounded(p, d.ask === "theo" ? theo : d.ask === "pct" ? (d.actual / theo) * 100 : (theo * d.pct) / 100, "yield");
  },
  "sc2.colligative": (p) => {
    const d = p.data; const m = d.g / d.M / d.kg;
    rounded(p, { m: m, dTf: d.i * 1.86 * m, fp: -d.i * 1.86 * m, bp: 100 + d.i * 0.512 * m }[d.ask], "colligative");
  },
  "sc2.weakAcid": (p) => {
    const d = p.data;
    if (d.ask === "Ka") { const H = 10 ** -d.pH; rounded(p, (H * H) / d.C / 10 ** d.ee, "Ka"); return; }
    const Ka = d.mant * 10 ** d.e; const x = Math.sqrt(Ka * d.C);
    assert.ok(x / d.C <= 0.05, "small-x valid");
    // compare with the exact quadratic solution too: should agree to well within the rounding for pH
    const xq = (-Ka + Math.sqrt(Ka * Ka + 4 * Ka * d.C)) / 2;
    if (d.ask === "pH") { rounded(p, -Math.log10(x), "pH"); assert.ok(Math.abs(-Math.log10(xq) + Math.log10(x)) < 0.02); }
    else rounded(p, (x / d.C) * 100, "pct");
  },
  "sc2.strongPH": (p) => {
    const d = p.data; let C = d.mant * 10 ** d.e; if (d.dil) C = (C * d.dil.V1) / d.dil.V2;
    const ion = d.nIon * C; const pH = d.kind === "acid" ? -Math.log10(ion) : 14 + Math.log10(ion);
    rounded(p, d.ask === "pOH" ? 14 - pH : pH, "strong");
  },
  "sc2.titrationRatio": (p) => { const d = p.data; rounded(p, ((d.Mb * d.Vb) / 1000) * (d.a / d.b) / (d.Va / 1000), "titration"); },
  "sc2.hess": (p) => {
    const { rx, dH, target } = p.data;
    const cands = [-3, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 3];
    const species = [...new Set([...rx.flatMap((r) => Object.keys(r)), ...Object.keys(target)])];
    const sols = [];
    const rec = (i, cs) => {
      if (i === rx.length) { if (species.every((s) => near(rx.reduce((acc, r, k) => acc + (r[s] || 0) * cs[k], 0), target[s] || 0))) sols.push(cs); return; }
      for (const c of cands) rec(i + 1, [...cs, c]);
    };
    rec(0, []);
    assert.ok(sols.length >= 1, "target reachable");
    const vals = new Set(sols.map((cs) => cs.reduce((acc, c, k) => acc + c * dH[k], 0)));
    assert.equal(vals.size, 1, "unique ΔH");
    rounded(p, [...vals][0], "hess");
  },
  "sc2.rateLaw": (p) => {
    const { exps, rates, ask } = p.data;
    const mo = Math.round(Math.log(rates[1] / rates[0]) / Math.log(exps[1][0] / exps[0][0]));
    const no = Math.round(Math.log(rates[2] / rates[0]) / Math.log(exps[2][1] / exps[0][1]));
    const k = rates[0] / (exps[0][0] ** mo * exps[0][1] ** no);
    if (ask === "mA") exactNum(p, mo, "mA"); else if (ask === "nB") exactNum(p, no, "nB"); else if (ask === "overall") exactNum(p, mo + no, "overall");
    else if (ask === "k") rounded(p, k, "k"); else rounded(p, k * p.data.a ** mo * p.data.b ** no, "newRate");
  },
  "sc2.firstOrder": (p) => {
    const d = p.data;
    const want = { kFromHalf: () => Math.log(2) / d.th, halfFromK: () => Math.log(2) / d.k, remain: () => d.A0 * Math.exp(-d.k * d.t), time: () => (Math.log(1 / d.frac) * d.th) / Math.log(2) }[d.ask]();
    rounded(p, want, "first " + d.ask);
  },
  "sc2.gibbsK": (p) => {
    const d = p.data;
    if (d.ask === "sign") return assert.equal(chosen(p), d.K > 1 ? "negative" : d.K < 1 ? "positive" : "zero");
    if (d.ask === "dG") return rounded(p, (-8.314 * d.T * Math.log(d.mant * 10 ** d.e)) / 1000, "dG");
    rounded(p, Math.exp((-d.dG * 1000) / (8.314 * d.T)), "K");
  },
  "sc2.eField": (p) => {
    const { qs, xs, P } = p.data; let E = 0;
    qs.forEach((q, i) => { const dx = P - xs[i]; E += (kC * q * 1e-6 * dx) / Math.abs(dx) ** 3; });
    rounded(p, E / 1000, "E");
  },
  "sc2.potential": (p) => {
    const d = p.data;
    if (d.ask === "V1") rounded(p, (kC * d.q1 * 1e-6) / d.d / 1000, "V1");
    else if (d.ask === "V2") rounded(p, (kC * 1e-6 * (d.q1 + d.q2)) / (d.x2 / 2) / 1000, "V2");
    else rounded(p, (kC * d.q1 * d.q2 * 1e-12) / d.d, "U");
  },
  "sc2.capacitors": (p) => {
    const { c, V, ask } = p.data; const ser = (...a) => 1 / a.reduce((s, x) => s + 1 / x, 0);
    const want = { par: () => c[0] + c[1] + c[2], ser: () => ser(c[0], c[1]), mix: () => ser(c[0], c[1] + c[2]), Q: () => ser(c[0], c[1]) * V, U: () => 0.5 * (c[0] + c[1]) * V * V }[ask]();
    rounded(p, want, "cap " + ask);
  },
  "sc2.rc": (p) => {
    const d = p.data; const tau = d.R * 1e3 * d.C * 1e-6; // seconds
    const tms = (d.t || 0) / 1000;
    const want = { tau: () => tau * 1000, half: () => tau * Math.log(2) * 1000, dis: () => d.V0 * Math.exp(-tms / tau), chg: () => d.V0 * (1 - Math.exp(-tms / tau)) }[d.ask]();
    rounded(p, want, "rc " + d.ask);
  },
  "sc2.circuitCombo": (p) => {
    const { R1, R2, R3, V, ask } = p.data;
    // solve with Kirchhoff: unknown node voltage Vn at the top of the parallel pair (bottom = 0, battery + = V)
    const Vn = (V / R1) / (1 / R1 + 1 / R2 + 1 / R3);
    const I = (V - Vn) / R1;
    const want = { Rt: V / I, I, V1: V - Vn, Vp: Vn, P1: I * I * R1, I2: Vn / R2 }[ask];
    rounded(p, want, "circuit " + ask);
  },
  "sc2.magForce": (p) => {
    const d = p.data;
    if (d.ask === "dir") { const F = crossP(AXES[d.vk], AXES[d.bk]).map((x) => x * d.sign); assert.equal(chosen(p), Object.keys(AXES).find((k) => AXES[k].every((c, i) => c === F[i]))); return; }
    const s = Math.sin((d.th * Math.PI) / 180);
    rounded(p, d.ask === "wire" ? d.B * d.I * d.Lm * s : d.q * 1e-6 * d.v * d.B * s * 1000, "magF");
  },
  "sc2.faraday": (p) => {
    const d = p.data;
    if (d.ask === "rot") return rounded(p, (d.N * d.B * d.A) / d.dt, "rot");
    const E = (d.N * d.A * Math.abs(d.B2 - d.B1)) / d.dt;
    rounded(p, d.ask === "I" ? E / d.R : E, "faraday");
  },
  "sc2.transformer": (p) => {
    const d = p.data;
    if (d.ask === "type") return assert.equal(chosen(p), d.Ns > d.Np ? "step-up" : "step-down");
    if (d.ask === "Vs") return rounded(p, (d.Vp * d.Ns) / d.Np, "Vs");
    if (d.ask === "Ns") { rounded(p, (d.Np * d.Vs) / d.Vp, "Ns"); assert.ok(Number.isInteger(p.a.value)); return; }
    rounded(p, (d.Vp * d.Ip) / ((d.Vp * d.Ns) / d.Np), "Is");
  },
  "sc2.collision": (p) => {
    const { m1, m2, v1, v2, ask } = p.data; const vf = (m1 * v1 + m2 * v2) / (m1 + m2);
    if (ask === "stick") rounded(p, vf, "stick");
    else if (ask === "keLost") rounded(p, 0.5 * m1 * v1 ** 2 + 0.5 * m2 * v2 ** 2 - 0.5 * (m1 + m2) * vf ** 2, "ke");
    else {
      // elastic: solve momentum + energy directly (other root is v1' = v1)
      const v1p = (2 * vf) - v1; rounded(p, v1p, "elastic");
    }
  },
  "sc2.rotKin": (p) => {
    const d = p.data;
    const want = { omega: () => d.w0 + d.a * d.t, theta: () => d.w0 * d.t + 0.5 * d.a * d.t ** 2, rpm: () => (d.rpm / 60) * 2 * Math.PI, v: () => d.rad * d.w, omega2: () => Math.sqrt(d.w0 ** 2 + 2 * d.a * d.th) }[d.ask]();
    rounded(p, want, "rot " + d.ask);
  },
  "sc2.torque": (p) => {
    const d = p.data;
    if (d.ask === "tau" || d.ask === "tauAngle") return rounded(p, d.rr * d.F * Math.sin((d.th * Math.PI) / 180), "tau");
    if (d.ask === "seesaw") return rounded(p, (d.m1 * g * d.d1) / (d.m2 * g), "seesaw");
    rounded(p, Math.abs(d.m1 * d.d1 - d.m3 * d.d3) / d.m2, "three");
  },
  "sc2.shm": (p) => {
    const d = p.data;
    const want = { pend: () => 2 * Math.PI * Math.sqrt(d.Lm / g), len: () => g * (d.T / (2 * Math.PI)) ** 2, spring: () => 2 * Math.PI * Math.sqrt(d.mass / d.k), freq: () => Math.sqrt(d.k / d.mass) / (2 * Math.PI), vmax: () => d.A * Math.sqrt(d.k / d.mass) }[d.ask]();
    rounded(p, want, "shm " + d.ask);
  },
  "sc2.doppler": (p) => { const { f, vs, vo } = p.data; rounded(p, (f * (343 + vo)) / (343 - vs), "doppler"); if (vs > 0 && vo >= 0) assert.ok(p.a.value > f); if (vs < 0 && vo <= 0) assert.ok(p.a.value < f); },
  "sc2.photoelectric": (p) => {
    const d = p.data; const hc = 4.14e-15 * 3e8 * 1e9; // eV·nm ≈ 1242; the question states 1240
    if (d.ask === "energy") { rounded(p, 1240 / d.lam, "E"); assert.ok(Math.abs(hc / d.lam - 1240 / d.lam) < 0.02); return; }
    if (d.ask === "f0") return rounded(p, d.phi / 4.14e-15 / 1e14, "f0");
    if (d.ask === "emit") return assert.equal(chosen(p), 1240 / d.lam > d.phi ? "yes" : "no");
    assert.ok(1240 / d.lam > d.phi); rounded(p, 1240 / d.lam - d.phi, "ke");
  },
  "sc2.hubble": (p) => { const d = p.data; rounded(p, { v: () => d.H0 * d.d, d: () => d.v / d.H0, age: () => 978 / d.H0, z: () => (d.H0 * d.d) / 3e5 }[d.ask](), "hubble"); },
  "sc2.binomGen": (p) => { const { pn, pd, n, k } = p.data; fracIs(p, choose(n, k) * pn ** k * (pd - pn) ** (n - k), pd ** n, "binom"); },
  "sc2.tonicity": (p) => {
    const { M, i, mode } = p.data; const o = i * M;
    const t = Math.abs(o - 0.3) < 1e-9 ? "isotonic" : o > 0.3 ? "hypertonic" : "hypotonic";
    if (mode === "ton") assert.equal(chosen(p), t);
    else assert.equal(chosen(p), { hypertonic: "water moves out and the cell shrinks", hypotonic: "water moves in and the cell swells", isotonic: "no net water movement; the cell keeps its shape" }[t]);
  },
};

/* ------------------------------------------------------------------ tests */
test("own namers reproduce known names", () => {
  assert.equal(myAlkane(3, [{ p: 2, t: 1 }]), "2-methylpropane");
  assert.equal(myAlkane(4, [{ p: 2, t: 1 }, { p: 2, t: 1 }]), "2,2-dimethylbutane");
  assert.equal(myAlkane(5, [{ p: 3, t: 1 }]), "3-methylpentane");
  assert.equal(HI.alkaneName(3, [{ p: 2, t: 1 }]), "2-methylpropane");
  assert.equal(HI.alkaneName(4, [{ p: 2, t: 1 }, { p: 2, t: 1 }]), "2,2-dimethylbutane");
  assert.equal(HI.alkaneName(4, [{ p: 3, t: 1 }, { p: 3, t: 1 }]), "2,2-dimethylbutane");
  assert.equal(HI.alkaneName(5, [{ p: 3, t: 1 }]), "3-methylpentane");
  assert.equal(HI.alkaneName(4, [{ p: 2, t: 1 }, { p: 3, t: 1 }]), "2,3-dimethylbutane");
  assert.equal(HI.alkaneName(5, [{ p: 3, t: 2 }]), "3-ethylpentane");
  assert.equal(HI.alkaneName(6, [{ p: 5, t: 1 }]), "2-methylhexane");
  assert.equal(HI.alkaneName(6, [{ p: 3, t: 2 }, { p: 5, t: 1 }]), "4-ethyl-2-methylhexane");
  assert.equal(HI.alkaneName(5, [{ p: 2, t: 1 }, { p: 2, t: 1 }, { p: 4, t: 1 }]), "2,2,4-trimethylpentane");
  assert.equal(HI.alkaneName(5, [{ p: 2, t: 1 }, { p: 4, t: 1 }, { p: 4, t: 1 }]), "2,2,4-trimethylpentane");
  assert.equal(HI.alkaneCondensed(4, [{ p: 2, t: 1 }, { p: 2, t: 1 }]), "CH₃–C(CH₃)₂–CH₂–CH₃");
  for (const [f, nm] of Object.entries(KNOWN_COVALENT)) { assert.equal(myCovalent(f), nm, f); assert.equal(HI.covName(f), nm, f); }
  for (const f of HI.COVALENT) assert.equal(HI.covName(f), myCovalent(f), f);
  assert.equal(myChain("ene", 4, 3), "but-1-ene");
  assert.equal(HI.chainName("ol", 3, 2), "propan-2-ol");
  assert.equal(HI.chainName("ol", 2, 1), "ethanol");
  assert.equal(HI.chainName("ene", 5, 3), "pent-2-ene");
  assert.equal(carbonsInName("2,2,4-trimethylpentane"), 8);
  assert.deepEqual(HI.ISOMER_COUNTS, ISO);
  assert.equal(myAlkane(4, [{ p: 2, t: 1 }, { p: 3, t: 1 }]), "2,3-dimethylbutane");
});

test("new skills: metadata, ids, categories, grades", () => {
  const ids = new Set(ALL_SCI.map((s) => s.id));
  assert.equal(ids.size, ALL_SCI.length, "science skill ids unique");
  for (const s of SK) {
    assert.match(s.id, /^sc2-/);
    assert.ok(CATS.includes(s.category), s.id + " cat " + s.category);
    assert.ok(GRADES.some((g) => g.id === s.grade), s.id);
    assert.ok(GEN[s.gen] && ALL_GEN[s.gen], s.id + " gen " + s.gen);
    const lesson = typeof GEN[s.gen].lesson === "function" ? GEN[s.gen].lesson(s.params) : GEN[s.gen].lesson;
    assert.ok(typeof lesson === "string" && lesson.length > 120, s.id + " lesson");
    assert.ok(!/undefined|NaN/.test(lesson), s.id + " lesson text");
  }
  for (const gr of GRADES) {
    const n = SK.filter((s) => s.grade === gr.id).length;
    assert.ok(n >= 6, `grade ${gr.id} has ${n} new skills`);
    assert.ok(SK.filter((s) => s.grade === gr.id && s.gen === "sc2.vocab").length <= 1);
  }
  assert.ok(SK.filter((s) => s.grade === "college" && s.gen !== "sc2.vocab").length >= 25);
});

test("banks and classify sets are well formed", () => {
  for (const B of [EL.BANKS, HI.BANKS]) for (const [k, b] of Object.entries(B)) {
    assert.ok(b.items.length >= 10, k + " size");
    const qs = new Set();
    for (const [q, a, w, why] of b.items) {
      assert.ok(!qs.has(q), k + " duplicate q " + q); qs.add(q);
      assert.ok(w.length >= (b.easy ? 2 : 3), k + " wrongs " + q);
      assert.ok(!w.includes(a), k + " correct among wrongs " + q);
      assert.equal(new Set(w).size, w.length, k + " duplicate wrongs " + q);
      assert.ok(why && why.length > 5, k + " why");
    }
  }
  for (const C of [EL.CLASSES, HI.CLASSES]) for (const [k, c] of Object.entries(C)) {
    const all = Object.values(c.cats).flat().map((x) => x[0]);
    assert.equal(new Set(all).size, all.length, k + " item in two groups");
    assert.ok(all.length >= 10, k + " size");
    for (const lab of Object.keys(c.cats)) assert.ok(c.why[lab], k + " why " + lab);
  }
});

test("glossary is valid and big enough", () => {
  assert.deepEqual(glossaryProblems(GLOSSARY, CATS), []);
  assert.ok(GLOSSARY.length >= 200, "glossary size " + GLOSSARY.length);
  for (const gr of GRADES) assert.ok(GLOSSARY.filter((t) => t.grade === gr.id).length >= 8, "glossary grade " + gr.id);
});

for (const s of SK) {
  test(`skill ${s.id}`, () => {
    const gen = GEN[s.gen];
    const verify = V[s.gen];
    const isBank = s.gen.startsWith("sc2.b."), isCls = s.gen.startsWith("sc2.c."), isVocab = s.gen === "sc2.vocab";
    assert.ok(verify || isBank || isCls || isVocab, "no verifier for " + s.gen);
    for (let level = 1; level <= 5; level++) {
      for (let k = 0; k < SEEDS; k++) {
        const p = gen.gen(makeRng(9001 + k * 7919 + level * 31), level, s.params);
        const msg = `${s.id} L${level} seed ${k}`;
        assert.ok(typeof p.q === "string" && p.q.length > 5, msg + " q");
        assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every((h) => typeof h === "string" && h.length), msg + " hints");
        assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.length), msg + " steps");
        assert.ok(p.data && typeof p.data === "object", msg + " data");
        const txt = [p.q, ...(p.choices || []), ...p.hints, ...p.steps].join(" ");
        assert.ok(!/undefined|NaN|Infinity|\[object/.test(txt), msg + " bad text: " + txt.slice(0, 200));
        const dollars = (txt.replace(/\\\$/g, "").match(/\$/g) || []).length;
        assert.equal(dollars % 2, 0, msg + " unbalanced $");
        if (p.a.kind === "choice") {
          assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 6, msg + " choices");
          assert.equal(new Set(p.choices).size, p.choices.length, msg + " duplicate choices " + JSON.stringify(p.choices));
          assert.ok(p.a.index >= 0 && p.a.index < p.choices.length, msg + " index");
        }
        if (p.a.kind === "num") assert.ok(Number.isFinite(p.a.value), msg + " finite");
        if (isBank) {
          const B = EL.BANKS[s.gen.slice(6)] || HI.BANKS[s.gen.slice(6)];
          const item = B.items[p.data.item];
          assert.equal(chosen(p), item[1], msg);
          assert.equal(p.choices.filter((c) => c === item[1]).length, 1);
          for (const c of p.choices) assert.ok(c === item[1] || item[2].includes(c), msg + " foreign choice");
        } else if (isCls) {
          const C = EL.CLASSES[s.gen.slice(6)] || HI.CLASSES[s.gen.slice(6)];
          const labs = Object.keys(C.cats).filter((l) => C.cats[l].some((x) => x[0] === p.data.x));
          assert.deepEqual(labs, [chosen(p)], msg);
        } else if (isVocab) {
          const t = GLOSSARY.find((x) => x.term === p.data.term);
          assert.ok(t && t.grade === s.params.from, msg + " vocab grade");
          assert.equal(p.data.opts[p.a.index], t.term, msg);
        } else verify(p, s, level);
      }
    }
  });
}

test("levels change difficulty (sample)", () => {
  const avg = (id, level, f) => { const s = SK.find((x) => x.id === id); let t = 0; for (let k = 0; k < 60; k++) t += f(GEN[s.gen].gen(makeRng(k + 77), level, s.params)); return t / 60; };
  assert.ok(avg("sc2-4-morse", 5, (p) => p.data.word.length) > avg("sc2-4-morse", 1, (p) => p.data.word.length));
  assert.ok(avg("sc2-c-dou", 5, (p) => p.data.c) > avg("sc2-c-dou", 1, (p) => p.data.c));
  assert.ok(avg("sc2-k-weather-chart", 5, (p) => p.data.labels.length) > avg("sc2-k-weather-chart", 1, (p) => p.data.labels.length));
  assert.ok(avg("sc2-c-alkane-names", 5, (p) => p.data.n) > avg("sc2-c-alkane-names", 1, (p) => p.data.n));
});
