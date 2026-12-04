// FreeTools round 4 (sci4): pure science helpers: Boolean logic (parser, truth
// tables, Quine-McCluskey simplification), RC/RL/LC circuits, radioactive decay,
// gas laws, chemical equation balancing, pH and dilution, projectile motion,
// thin lenses & mirrors, decibels, planets, Punnett squares and electronics
// helpers (dividers, LED resistors, SMD / capacitor codes).
// No DOM: tested in tests/sci4.test.mjs.
import { bySymbol } from "./science.js";

/* ============================================================== Boolean */
const KW = { and: "and", or: "or", not: "not", xor: "xor", nand: "nand", nor: "nor", xnor: "xnor" };
export function tokenizeBool(src, { singleLetter = true } = {}) {
  const s = String(src), out = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const kw = /^(xnor|nand|nor|xor|and|or|not)(?![A-Za-z0-9_])/i.exec(s.slice(i));
    if (kw) { out.push({ k: "op", v: KW[kw[1].toLowerCase()] }); i += kw[1].length; continue; }
    const two = s.slice(i, i + 2);
    if (two === "&&") { out.push({ k: "op", v: "and" }); i += 2; continue; }
    if (two === "||") { out.push({ k: "op", v: "or" }); i += 2; continue; }
    if ("&*·∧.".includes(c)) { out.push({ k: "op", v: "and" }); i++; continue; }
    if ("|+∨".includes(c)) { out.push({ k: "op", v: "or" }); i++; continue; }
    if ("^⊕".includes(c)) { out.push({ k: "op", v: "xor" }); i++; continue; }
    if ("!~¬".includes(c)) { out.push({ k: "op", v: "not" }); i++; continue; }
    if (c === "'" || c === "’") { out.push({ k: "post" }); i++; continue; }
    if (c === "(" || c === ")") { out.push({ k: c }); i++; continue; }
    if (c === "0" || c === "1") { out.push({ k: "const", v: c === "1" }); i++; continue; }
    if (/[A-Za-z_]/.test(c)) {
      if (singleLetter) { out.push({ k: "var", v: c }); i++; continue; }
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i));
      out.push({ k: "var", v: m[0] }); i += m[0].length; continue;
    }
    throw new Error(`Unexpected "${c}" at position ${i + 1}.`);
  }
  return out;
}
// Precedence: OR/NOR < XOR/XNOR < AND/NAND < NOT. Adjacent operands = AND.
export function parseBool(src, opts) {
  const T = tokenizeBool(src, opts);
  let p = 0;
  const peek = () => T[p];
  const isOp = (...v) => peek() && peek().k === "op" && v.includes(peek().v);
  const startsOperand = () => { const t = peek(); return t && (t.k === "var" || t.k === "const" || t.k === "(" || (t.k === "op" && t.v === "not")); };
  function orE() { let a = xorE(); while (isOp("or", "nor")) { const v = T[p++].v; a = { t: v, a, b: xorE() }; } return a; }
  function xorE() { let a = andE(); while (isOp("xor", "xnor")) { const v = T[p++].v; a = { t: v, a, b: andE() }; } return a; }
  function andE() {
    let a = notE();
    for (;;) {
      if (isOp("and", "nand")) { const v = T[p++].v; a = { t: v, a, b: notE() }; }
      else if (startsOperand()) a = { t: "and", a, b: notE() };
      else return a;
    }
  }
  function notE() { if (isOp("not")) { p++; return { t: "not", a: notE() }; } return postE(); }
  function postE() { let a = atom(); while (peek() && peek().k === "post") { p++; a = { t: "not", a }; } return a; }
  function atom() {
    const t = T[p++];
    if (!t) throw new Error("The expression ends too early.");
    if (t.k === "var") return { t: "var", n: t.v };
    if (t.k === "const") return { t: "const", v: t.v };
    if (t.k === "(") { const e = orE(); if (!peek() || peek().k !== ")") throw new Error("A bracket isn't closed."); p++; return e; }
    throw new Error("Something is missing before " + (t.k === "op" ? t.v.toUpperCase() : `"${t.k}"`) + ".");
  }
  if (!T.length) throw new Error("Type an expression like A & (B | !C).");
  const ast = orE();
  if (p < T.length) throw new Error("Unexpected " + (T[p].k === ")" ? "closing bracket" : "symbol") + ".");
  return ast;
}
export function boolVars(ast, set = new Set()) {
  if (ast.t === "var") set.add(ast.n);
  else if (ast.a) { boolVars(ast.a, set); if (ast.b) boolVars(ast.b, set); }
  return [...set].sort();
}
export function evalBool(ast, env) {
  switch (ast.t) {
    case "var": return !!env[ast.n];
    case "const": return ast.v;
    case "not": return !evalBool(ast.a, env);
    case "and": return evalBool(ast.a, env) && evalBool(ast.b, env);
    case "or": return evalBool(ast.a, env) || evalBool(ast.b, env);
    case "xor": return evalBool(ast.a, env) !== evalBool(ast.b, env);
    case "xnor": return evalBool(ast.a, env) === evalBool(ast.b, env);
    case "nand": return !(evalBool(ast.a, env) && evalBool(ast.b, env));
    case "nor": return !(evalBool(ast.a, env) || evalBool(ast.b, env));
  }
  throw new Error("Unknown node");
}
// Rows in binary counting order; first variable is the most significant bit.
export function truthTable(ast, vars = boolVars(ast)) {
  if (vars.length > 12) throw new Error("Up to 12 variables, please.");
  const rows = [], minterms = [];
  for (let i = 0; i < 1 << vars.length; i++) {
    const env = {};
    vars.forEach((v, k) => { env[v] = (i >> (vars.length - 1 - k)) & 1; });
    const out = evalBool(ast, env);
    rows.push({ i, bits: vars.map((v) => env[v]), out });
    if (out) minterms.push(i);
  }
  return { vars, rows, minterms };
}
// Quine-McCluskey. Returns implicants as strings over {0,1,-}, MSB first.
export function simplify(minterms, n, dontCares = []) {
  const all = [...new Set([...minterms, ...dontCares])].sort((a, b) => a - b);
  if (!minterms.length) return [];
  if (minterms.length + dontCares.length >= 1 << n && minterms.length) {
    const full = new Set(all); if (full.size === 1 << n) return ["-".repeat(n)];
  }
  const toBits = (m) => m.toString(2).padStart(n, "0");
  let groups = all.map((m) => ({ b: toBits(m), ms: [m] }));
  const primes = [];
  while (groups.length) {
    const used = new Set(), next = new Map();
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i].b, b = groups[j].b;
      let diff = -1, count = 0;
      for (let k = 0; k < n; k++) if (a[k] !== b[k]) { count++; diff = k; if (count > 1) break; }
      if (count === 1 && a[diff] !== "-" && b[diff] !== "-") {
        const nb = a.slice(0, diff) + "-" + a.slice(diff + 1);
        used.add(i); used.add(j);
        if (!next.has(nb)) next.set(nb, { b: nb, ms: [...new Set([...groups[i].ms, ...groups[j].ms])] });
      }
    }
    groups.forEach((g, i) => { if (!used.has(i) && !primes.some((p) => p.b === g.b)) primes.push(g); });
    groups = [...next.values()];
  }
  // Cover the real minterms: essentials first, then the smallest exact cover.
  const need = new Set(minterms), chosen = [];
  for (const m of minterms) {
    const cov = primes.filter((p) => p.ms.includes(m));
    if (cov.length === 1 && !chosen.includes(cov[0])) chosen.push(cov[0]);
  }
  for (const c of chosen) c.ms.forEach((m) => need.delete(m));
  const rest = primes.filter((p) => !chosen.includes(p) && p.ms.some((m) => need.has(m)));
  const lits = (p) => [...p.b].filter((c) => c !== "-").length;
  if (need.size) {
    let best = null;
    if (rest.length <= 18) {
      for (let k = 1; k <= rest.length && !best; k++) {
        const idx = [...Array(k).keys()];
        for (;;) {
          const pick = idx.map((i) => rest[i]);
          if ([...need].every((m) => pick.some((p) => p.ms.includes(m)))) {
            const cost = pick.reduce((s, p) => s + lits(p), 0);
            if (!best || cost < best.cost) best = { pick, cost };
          }
          let i = k - 1;
          while (i >= 0 && idx[i] === rest.length - k + i) i--;
          if (i < 0) break;
          idx[i]++;
          for (let j = i + 1; j < k; j++) idx[j] = idx[j - 1] + 1;
        }
      }
    }
    if (best) chosen.push(...best.pick);
    else { // greedy fallback for huge charts
      while (need.size) {
        rest.sort((a, b) => b.ms.filter((m) => need.has(m)).length - a.ms.filter((m) => need.has(m)).length || lits(a) - lits(b));
        const p = rest.shift(); chosen.push(p); p.ms.forEach((m) => need.delete(m));
      }
    }
  }
  return chosen.map((p) => p.b).sort().reverse();
}
export function formatSOP(terms, vars, style = "prime") {
  if (!terms.length) return "0";
  if (terms.length === 1 && /^-+$/.test(terms[0])) return "1";
  const S = { prime: { not: (v) => v + "'", and: "", or: " + " }, math: { not: (v) => "¬" + v, and: "∧", or: " ∨ " }, code: { not: (v) => "!" + v, and: " & ", or: " | " } }[style];
  const multi = vars.some((v) => v.length > 1);
  const and = style === "prime" && multi ? "·" : S.and;
  return terms.map((t) => { const parts = [...t].map((c, i) => (c === "-" ? null : c === "1" ? vars[i] : S.not(vars[i]))).filter(Boolean); return parts.length > 1 && style !== "prime" && terms.length > 1 ? "(" + parts.join(and) + ")" : parts.join(and); }).join(S.or);
}

/* ======================================================== RC / RL / LC */
const TAU = 2 * Math.PI;
export const rc = (R, C) => ({ tau: R * C, fc: 1 / (TAU * R * C) });
export const rl = (R, L) => ({ tau: L / R, fc: R / (TAU * L) });
export const lc = (L, C, R = 0) => ({ f0: 1 / (TAU * Math.sqrt(L * C)), Z0: Math.sqrt(L / C), Q: R > 0 ? Math.sqrt(L / C) / R : Infinity });
export const reactanceC = (f, C) => 1 / (TAU * f * C);
export const reactanceL = (f, L) => TAU * f * L;
// Capacitor charging (or discharging) voltage after t seconds.
export const chargeV = (V, tau, t, discharge = false) => (discharge ? V * Math.exp(-t / tau) : V * (1 - Math.exp(-t / tau)));

/* ================================================== radioactive decay */
export const ISOTOPES = [
  ["Carbon-14", 5730 * 365.25 * 86400, "radiocarbon dating"], ["Tritium (H-3)", 12.32 * 365.25 * 86400, "watch dials, fusion"],
  ["Iodine-131", 8.0252 * 86400, "thyroid treatment"], ["Technetium-99m", 6.0067 * 3600, "medical imaging"],
  ["Radon-222", 3.8235 * 86400, "indoor radon gas"], ["Cobalt-60", 5.2714 * 365.25 * 86400, "radiotherapy"],
  ["Strontium-90", 28.79 * 365.25 * 86400, "fallout"], ["Caesium-137", 30.08 * 365.25 * 86400, "fallout"],
  ["Radium-226", 1600 * 365.25 * 86400, "old luminous paint"], ["Plutonium-239", 24110 * 365.25 * 86400, "reactors"],
  ["Uranium-235", 7.04e8 * 365.25 * 86400, "nuclear fuel"], ["Uranium-238", 4.468e9 * 365.25 * 86400, "dating rocks"],
  ["Potassium-40", 1.248e9 * 365.25 * 86400, "bananas, dating rocks"], ["Polonium-210", 138.376 * 86400, "alpha source"],
  ["Fluorine-18", 109.77 * 60, "PET scans"], ["Americium-241", 432.2 * 365.25 * 86400, "smoke detectors"],
];
// N = N0 · (1/2)^(t/T). Pass any three of N0, N, t, T (others null); returns all four.
export function decay({ N0 = null, N = null, t = null, T = null }) {
  const known = [N0, N, t, T].filter((x) => x != null).length;
  if (known < 3) throw new Error("Fill in any three of the four.");
  if (N0 == null) N0 = N / Math.pow(0.5, t / T);
  else if (N == null) N = N0 * Math.pow(0.5, t / T);
  else if (t == null) { if (!(N > 0 && N0 > 0)) throw new Error("Amounts must be positive."); t = T * Math.log2(N0 / N); }
  else if (T == null) { if (N >= N0) throw new Error("The amount left must be less than the start for decay."); T = t / Math.log2(N0 / N); }
  const lambda = Math.LN2 / T;
  return { N0, N, t, T, lambda, mean: 1 / lambda, fraction: N / N0 };
}

/* ============================================================ gas laws */
export const R_GAS = 8.314462618; // J/(mol·K)
// PV = nRT in SI (Pa, m³, mol, K). Leave exactly one null.
export function idealGas({ P = null, V = null, n = null, T = null }) {
  const miss = [P, V, n, T].filter((x) => x == null).length;
  if (miss !== 1) throw new Error("Leave exactly one box empty.");
  if (P == null) P = (n * R_GAS * T) / V;
  else if (V == null) V = (n * R_GAS * T) / P;
  else if (n == null) n = (P * V) / (R_GAS * T);
  else T = (P * V) / (n * R_GAS);
  return { P, V, n, T };
}
// P1V1/T1 = P2V2/T2 (any consistent units, T absolute). One null.
export function combinedGas(v) {
  const keys = ["P1", "V1", "T1", "P2", "V2", "T2"], miss = keys.filter((k) => v[k] == null);
  if (miss.length !== 1) throw new Error("Leave exactly one box empty.");
  const k = miss[0], o = { ...v };
  const L = (a) => (a.P * a.V) / a.T;
  if (k.endsWith("1")) { const r = L({ P: v.P2, V: v.V2, T: v.T2 }); o[k] = k === "P1" ? (r * v.T1) / v.V1 : k === "V1" ? (r * v.T1) / v.P1 : (v.P1 * v.V1) / r; }
  else { const r = L({ P: v.P1, V: v.V1, T: v.T1 }); o[k] = k === "P2" ? (r * v.T2) / v.V2 : k === "V2" ? (r * v.T2) / v.P2 : (v.P2 * v.V2) / r; }
  return o;
}

/* =================================================== chemical balancing */
// Element counts of a formula: "Ca(OH)2" → { Ca: 1, O: 2, H: 2 }. Hydrates with
// · or *, brackets () [] {}, charges written ^2+ / ^- (stored as "+").
export function parseFormula(f) {
  let s = String(f).trim(), charge = 0;
  const cm = /\^(\d*)([+-])$/.exec(s);
  if (cm) { charge = (cm[2] === "+" ? 1 : -1) * (cm[1] ? +cm[1] : 1); s = s.slice(0, cm.index); }
  if (s === "e" || s === "e-") return { counts: {}, charge: charge || -1 };
  const counts = {};
  const parts = s.split(/[·*•.]/);
  for (const part of parts) {
    const m = /^(\d*)(.*)$/.exec(part.trim());
    const mult = m[1] ? +m[1] : 1;
    const c = parseGroup(m[2]);
    for (const [k, v] of Object.entries(c)) counts[k] = (counts[k] || 0) + v * mult;
  }
  return { counts, charge };
}
function parseGroup(s) {
  let i = 0;
  const stack = [{}];
  const num = () => { const m = /^\d+/.exec(s.slice(i)); if (m) { i += m[0].length; return +m[0]; } return 1; };
  while (i < s.length) {
    const c = s[i];
    if ("([{".includes(c)) { stack.push({}); i++; }
    else if (")]}".includes(c)) {
      i++; const n = num(), top = stack.pop();
      if (!stack.length) throw new Error("A bracket doesn't match.");
      for (const [k, v] of Object.entries(top)) stack[stack.length - 1][k] = (stack[stack.length - 1][k] || 0) + v * n;
    } else if (/[A-Z]/.test(c)) {
      const m = /^[A-Z][a-z]?/.exec(s.slice(i));
      let sym = m[0];
      if (!bySymbol[sym] && sym.length === 2 && bySymbol[sym[0]]) sym = sym[0];
      if (!bySymbol[sym]) throw new Error(`"${sym}" isn't an element symbol.`);
      i += sym.length;
      const n = num(), top = stack[stack.length - 1];
      top[sym] = (top[sym] || 0) + n;
    } else if (/\s/.test(c)) i++;
    else throw new Error(`Unexpected "${c}" in ${s}.`);
  }
  if (stack.length !== 1) throw new Error("A bracket isn't closed.");
  return stack[0];
}
const bgcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
const fr = (n, d = 1n) => { if (d < 0n) { n = -n; d = -d; } const g = bgcd(n, d) || 1n; return [n / g, d / g]; };
const fsub = (a, b) => fr(a[0] * b[1] - b[0] * a[1], a[1] * b[1]);
const fmul = (a, b) => fr(a[0] * b[0], a[1] * b[1]);
const fdiv = (a, b) => fr(a[0] * b[1], a[1] * b[0]);
export function splitEquation(eq) {
  const m = String(eq).split(/\s*(?:<=>|<->|⇌|→|->|=>|=|⟶)\s*/);
  if (m.length !== 2 || !m[0].trim() || !m[1].trim()) throw new Error("Write it like: H2 + O2 -> H2O");
  const side = (s) => s.replace(/\^(\d*)\+/g, "^$1PLUS").split(/\s*\+\s*/).map((x) => x.replace(/PLUS/g, "+").trim()).filter(Boolean).map((x) => x.replace(/^\d+\s*(?=[A-Z(\[e])/, ""));
  return { left: side(m[0]), right: side(m[1]) };
}
export function balance(eq) {
  const { left, right } = splitEquation(eq);
  const species = [...left, ...right];
  const parsed = species.map(parseFormula);
  const els = [...new Set(parsed.flatMap((p) => Object.keys(p.counts)))];
  const rows = els.map((e) => parsed.map((p, j) => BigInt((p.counts[e] || 0) * (j < left.length ? 1 : -1))));
  if (parsed.some((p) => p.charge)) rows.push(parsed.map((p, j) => BigInt(p.charge * (j < left.length ? 1 : -1))));
  const M = rows.map((r) => r.map((x) => fr(x)));
  const nc = species.length, pivots = [];
  let r = 0;
  for (let c = 0; c < nc && r < M.length; c++) {
    let pr = -1;
    for (let i = r; i < M.length; i++) if (M[i][c][0] !== 0n) { pr = i; break; }
    if (pr < 0) continue;
    [M[r], M[pr]] = [M[pr], M[r]];
    const pv = M[r][c];
    M[r] = M[r].map((x) => fdiv(x, pv));
    for (let i = 0; i < M.length; i++) if (i !== r && M[i][c][0] !== 0n) { const f = M[i][c]; M[i] = M[i].map((x, k) => fsub(x, fmul(f, M[r][k]))); }
    pivots.push(c); r++;
  }
  const free = [...Array(nc).keys()].filter((c) => !pivots.includes(c));
  if (free.length === 0) throw new Error("This can't be balanced: check the formulas.");
  if (free.length > 1) throw new Error("This has more than one independent balance (it may be two reactions in one). Split it up.");
  const f = free[0], x = Array(nc).fill(null);
  x[f] = fr(1n);
  pivots.forEach((c, i) => { x[c] = fr(-M[i][f][0], M[i][f][1]); });
  let L = 1n;
  for (const v of x) L = (L * v[1]) / bgcd(L, v[1]);
  let ints = x.map((v) => (v[0] * L) / v[1]);
  if (ints.every((v) => v <= 0n)) ints = ints.map((v) => -v);
  if (ints.some((v) => v <= 0n)) throw new Error("No balance with every substance taking part: check which side each one is on.");
  const g = ints.reduce((a, b) => bgcd(a, b));
  ints = ints.map((v) => Number(v / g));
  return { left, right, coef: ints, elements: els, text: left.map((s, i) => (ints[i] > 1 ? ints[i] : "") + s).join(" + ") + " → " + right.map((s, i) => (ints[left.length + i] > 1 ? ints[left.length + i] : "") + s).join(" + ") };
}

/* ======================================================== pH & solutions */
export const KW_25 = 1e-14;
export function phFrom({ pH = null, pOH = null, H = null, OH = null }) {
  if (pH == null) pH = pOH != null ? 14 - pOH : H != null ? -Math.log10(H) : OH != null ? 14 + Math.log10(OH) : null;
  if (pH == null || !Number.isFinite(pH)) throw new Error("Enter one value.");
  return { pH, pOH: 14 - pH, H: Math.pow(10, -pH), OH: Math.pow(10, pH - 14), kind: pH < 6.995 ? "acidic" : pH > 7.005 ? "basic (alkaline)" : "neutral" };
}
// Weak acid HA with Ka at concentration C: exact quadratic for [H+].
export function weakAcidPH(C, Ka) { const x = (-Ka + Math.sqrt(Ka * Ka + 4 * Ka * C)) / 2; return { H: x, pH: -Math.log10(x), ionised: x / C }; }
export function weakBasePH(C, Kb) { const x = (-Kb + Math.sqrt(Kb * Kb + 4 * Kb * C)) / 2; return { OH: x, pH: 14 + Math.log10(x), ionised: x / C }; }
// C1V1 = C2V2: one null.
export function dilution({ C1 = null, V1 = null, C2 = null, V2 = null }) {
  if ([C1, V1, C2, V2].filter((x) => x == null).length !== 1) throw new Error("Leave exactly one box empty.");
  if (C1 == null) C1 = (C2 * V2) / V1; else if (V1 == null) V1 = (C2 * V2) / C1; else if (C2 == null) C2 = (C1 * V1) / V2; else V2 = (C1 * V1) / C2;
  return { C1, V1, C2, V2, add: V2 - V1 };
}
export const ACIDS = [["Acetic acid (vinegar)", 1.8e-5, "a"], ["Formic acid", 1.8e-4, "a"], ["Citric acid (1st)", 7.4e-4, "a"], ["Carbonic acid (1st)", 4.3e-7, "a"],
  ["Hydrofluoric acid", 6.8e-4, "a"], ["Benzoic acid", 6.3e-5, "a"], ["Lactic acid", 1.4e-4, "a"], ["Ammonia", 1.8e-5, "b"], ["Methylamine", 4.4e-4, "b"], ["Pyridine", 1.7e-9, "b"]];

/* ============================================================ projectile */
// Launch at speed v (m/s), angle (degrees), height h0 (m), gravity g.
export function projectile(v, angleDeg, h0 = 0, g = 9.80665) {
  const a = (angleDeg * Math.PI) / 180, vx = v * Math.cos(a), vy = v * Math.sin(a);
  const tFlight = (vy + Math.sqrt(vy * vy + 2 * g * h0)) / g;
  const tPeak = Math.max(0, vy / g);
  return { vx, vy, tFlight, range: vx * tFlight, tPeak, maxHeight: h0 + (vy > 0 ? (vy * vy) / (2 * g) : 0), impactSpeed: Math.hypot(vx, vy - g * tFlight), impactAngle: (Math.atan2(g * tFlight - vy, vx) * 180) / Math.PI };
}
export function trajectory(v, angleDeg, h0 = 0, g = 9.80665, n = 60) {
  const r = projectile(v, angleDeg, h0, g), pts = [];
  for (let i = 0; i <= n; i++) { const t = (r.tFlight * i) / n; pts.push([r.vx * t, Math.max(0, h0 + r.vy * t - 0.5 * g * t * t)]); }
  return pts;
}

/* ============================================================ optics */
// 1/f = 1/do + 1/di (real distances positive). Give two of f, dO, dI.
export function thinLens({ f = null, dO = null, dI = null }) {
  if ([f, dO, dI].filter((x) => x == null).length !== 1) throw new Error("Fill in two of the three.");
  if (dI == null) dI = dO === f ? Infinity : 1 / (1 / f - 1 / dO);
  else if (dO == null) dO = 1 / (1 / f - 1 / dI);
  else f = 1 / (1 / dO + 1 / dI);
  const m = Number.isFinite(dI) ? -dI / dO : Infinity;
  return { f, dO, dI, m, real: dI > 0, upright: m > 0, size: Math.abs(m) > 1.0005 ? "enlarged" : Math.abs(m) < 0.9995 ? "smaller" : "same size", power: 1 / f };
}

/* ============================================================ decibels */
export const powerDb = (ratio) => 10 * Math.log10(ratio);
export const ampDb = (ratio) => 20 * Math.log10(ratio);
export const dbToPower = (db) => Math.pow(10, db / 10);
export const dbToAmp = (db) => Math.pow(10, db / 20);
export const addLevels = (levels) => 10 * Math.log10(levels.reduce((s, L) => s + Math.pow(10, L / 10), 0));
export const levelAtDistance = (L1, r1, r2) => L1 - 20 * Math.log10(r2 / r1);
export const SOUND_LEVELS = [[0, "Threshold of hearing"], [20, "Rustling leaves"], [30, "Whisper"], [40, "Quiet library"], [60, "Conversation"], [70, "Vacuum cleaner"], [85, "Heavy traffic (hearing risk with long exposure)"], [100, "Motorbike, club"], [110, "Rock concert"], [120, "Thunderclap (pain threshold)"], [140, "Jet engine at 30 m"]];

/* ============================================================ planets */
// [name, surface gravity m/s², orbital period (Earth days), day length (h), radius km, escape km/s]
export const PLANETS = [
  ["Mercury", 3.7, 87.969, 4222.6, 2439.7, 4.25], ["Venus", 8.87, 224.701, 2802, 6051.8, 10.36], ["Earth", 9.80665, 365.256, 24, 6371, 11.19],
  ["Moon", 1.62, 27.322, 708.7, 1737.4, 2.38], ["Mars", 3.71, 686.98, 24.66, 3389.5, 5.03], ["Jupiter", 24.79, 4332.59, 9.93, 69911, 59.5],
  ["Saturn", 10.44, 10759.22, 10.66, 58232, 35.5], ["Uranus", 8.69, 30688.5, 17.24, 25362, 21.3], ["Neptune", 11.15, 60182, 16.11, 24622, 23.5],
  ["Pluto", 0.62, 90560, 153.3, 1188.3, 1.21], ["Sun", 274, null, 609.1, 696340, 617.7],
];
export const weightOn = (kgOnEarth, g) => (kgOnEarth * g) / 9.80665;
export const ageOn = (earthDays, periodDays) => earthDays / periodDays;

/* ============================================================ genetics */
// Gametes of a genotype like "AaBb" (pairs of letters, one gene each).
export function gametes(g) {
  const s = String(g).replace(/\s/g, "");
  if (!s || s.length % 2) throw new Error("Use pairs of letters, like Aa or AaBb.");
  const pairs = [];
  for (let i = 0; i < s.length; i += 2) {
    if (s[i].toLowerCase() !== s[i + 1].toLowerCase()) throw new Error(`"${s[i]}${s[i + 1]}" should be two versions of one letter.`);
    pairs.push([s[i], s[i + 1]]);
  }
  let out = [""];
  for (const [a, b] of pairs) out = out.flatMap((x) => (a === b ? [x + a] : [x + a, x + b]));
  return { gametes: [...new Set(out)], all: out, genes: pairs.length };
}
const normPair = (a, b) => (a <= b ? a + b : b + a); // uppercase sorts first
export function punnett(p1, p2) {
  const g1 = gametes(p1), g2 = gametes(p2);
  if (g1.genes !== g2.genes) throw new Error("Both parents need the same genes.");
  const A = g1.all, B = g2.all;
  const grid = A.map((x) => B.map((y) => [...x].map((c, i) => normPair(c, y[i])).join("")));
  const geno = new Map(), pheno = new Map();
  for (const row of grid) for (const g of row) {
    geno.set(g, (geno.get(g) || 0) + 1);
    const ph = [];
    for (let i = 0; i < g.length; i += 2) ph.push(g[i] === g[i].toUpperCase() ? g[i].toUpperCase() + "_" : g[i] + g[i]);
    const k = ph.join("");
    pheno.set(k, (pheno.get(k) || 0) + 1);
  }
  const total = A.length * B.length;
  const sortG = (m) => [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  return { rows: A, cols: B, grid, genotypes: sortG(geno), phenotypes: sortG(pheno), total };
}

/* ============================================================ electronics */
export const divider = (Vin, R1, R2) => ({ Vout: (Vin * R2) / (R1 + R2), I: Vin / (R1 + R2) });
// Pick R2 for a target ratio from E-series values (closest).
export function ledResistor(Vs, Vf, I, n = 1) {
  if (![Vs, Vf, I, n].every(Number.isFinite)) throw new Error("Enter the supply voltage, LED voltage and current as numbers.");
  if (!(I > 0)) throw new Error("The current must be above 0 (e.g. 20m for 20 mA).");
  const drop = Vs - Vf * n;
  if (drop <= 0) throw new Error("The supply must be higher than the LED voltage(s).");
  const R = drop / I;
  return { R, P: drop * I, Pled: Vf * I };
}
export const E96 = Array.from({ length: 96 }, (_, i) => Math.round(100 * Math.pow(10, i / 96)));
const EIA_MULT = { Z: 0.001, Y: 0.01, R: 0.01, X: 0.1, S: 0.1, A: 1, B: 10, H: 10, C: 100, D: 1000, E: 10000, F: 100000 };
// SMD resistor codes: "472" → 4700, "1002" → 10000, "4R7" → 4.7, "R10" → 0.1, "01C" (EIA-96) → 10000.
export function smdResistor(code) {
  const c = String(code).trim().toUpperCase();
  let m;
  if ((m = /^(\d{2})([ZYRXSABHCDEF])$/.exec(c))) { const i = +m[1]; if (i < 1 || i > 96) throw new Error("EIA-96 codes run 01 to 96."); return E96[i - 1] * EIA_MULT[m[2]]; }
  if (/^\d*R\d*$/.test(c) && c !== "R") return Number(c.replace("R", "."));
  if ((m = /^(\d{2,3})(\d)$/.exec(c))) return Number(m[1]) * Math.pow(10, +m[2]);
  throw new Error("Try codes like 103, 4R7, 1002 or 01C.");
}
// Ceramic capacitor codes in farads: "104" → 100 nF, "22" → 22 pF, "1R5" → 1.5 pF; tolerance letter optional.
export function capCode(code) {
  const c = String(code).trim().toUpperCase().replace(/\s/g, "");
  const tolM = /([BCDFGJKMZ])$/.exec(c);
  const TOL = { B: "±0.1 pF", C: "±0.25 pF", D: "±0.5 pF", F: "±1%", G: "±2%", J: "±5%", K: "±10%", M: "±20%", Z: "+80/−20%" };
  const body = tolM && !/R$/.test(c) ? c.slice(0, -1) : c;
  let pf;
  if (/^\d*R\d+$/.test(body)) pf = Number(body.replace("R", "."));
  else if (/^\d{3}$/.test(body)) pf = Number(body.slice(0, 2)) * Math.pow(10, +body[2]);
  else if (/^\d{1,2}$/.test(body)) pf = Number(body);
  else throw new Error("Try codes like 104, 472J, 22 or 1R5.");
  return { farads: pf * 1e-12, pf, tolerance: tolM ? TOL[tolM[1]] : null };
}
