// College maths (gen/college.js, prefix co.) and the maths glossary.
// Every generator is run for SEEDS seeds x levels 1..5, and each answer is recomputed
// INDEPENDENTLY from problem.data with this file's own tools: a small expression
// evaluator, numeric differentiation/integration, exact fractions, matrix arithmetic,
// brute-force counting and simulation. Nothing here reuses the generator's helpers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { GENERATORS, SKILLS } from "../gen/college.js";
import { GLOSSARY } from "../subjects/math/glossary.js";
import { glossaryProblems } from "../engine/vocab.js";
import { SUBJECTS, GRADES } from "../engine/contract.js";
import { makeRng } from "../engine/rng.js";
import { check, answerToInput, formatAnswer } from "../engine/check.js";
import { SKILLS as ALL_MATH_SKILLS, GENERATORS as ALL_MATH_GENS } from "../subjects/math/index.js";

const SEEDS = Number(process.env.COLLEGE_SEEDS || 200);

/* ---------------------------------------------------------------- expression evaluator */
// Grammar: sum := prod (('+'|'-') prod)* ; prod := unary (('*'|'/') unary)* ;
// unary := '-' unary | '+' unary | pow ; pow := atom ('^' unary)? ; atom := num | name | name '(' sum (',' sum)* ')' | '(' sum ')'
const FN = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x), cot: (x) => 1 / Math.tan(x),
  exp: Math.exp, ln: Math.log, log: Math.log, sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, atan: Math.atan, arctan: Math.atan,
  asin: Math.asin, arcsin: Math.asin, floor: Math.floor, ceil: Math.ceil,
};
function compile(src) {
  const s = String(src).replace(/\s+/g, "");
  let i = 0;
  const peek = () => s[i];
  const fail = (m) => { throw new Error(`parse error (${m}) at ${i} in "${s}"`); };
  function sum() { let a = prod(); while (peek() === "+" || peek() === "-") { const op = s[i++]; const b = prod(); const l = a; a = op === "+" ? (e) => l(e) + b(e) : (e) => l(e) - b(e); } return a; }
  function prod() { let a = unary(); while (peek() === "*" || peek() === "/") { const op = s[i++]; const b = unary(); const l = a; a = op === "*" ? (e) => l(e) * b(e) : (e) => l(e) / b(e); } return a; }
  function unary() { if (peek() === "-") { i++; const a = unary(); return (e) => -a(e); } if (peek() === "+") { i++; return unary(); } return pow(); }
  function pow() { const a = atom(); if (peek() === "^") { i++; const b = unary(); return (e) => Math.pow(a(e), b(e)); } return a; }
  function atom() {
    const c = peek();
    if (c === "(") { i++; const a = sum(); if (s[i++] !== ")") fail(")"); return a; }
    const num = /^\d+(\.\d+)?([eE][-+]?\d+)?/.exec(s.slice(i));
    if (num && /\d/.test(c)) { i += num[0].length; const v = Number(num[0]); return () => v; }
    const nm = /^[a-zA-Z_]+/.exec(s.slice(i));
    if (!nm) fail("atom");
    i += nm[0].length;
    const name = nm[0];
    if (peek() === "(") {
      i++; const args = [sum()]; while (peek() === ",") { i++; args.push(sum()); } if (s[i++] !== ")") fail("fn )");
      const f = FN[name]; if (!f) fail("unknown function " + name);
      return (e) => f(...args.map((g) => g(e)));
    }
    if (name === "pi") return () => Math.PI;
    if (name === "e") return () => Math.E;
    return (e) => { if (!(name in e)) throw new Error(`unbound variable ${name} in "${s}"`); return e[name]; };
  }
  const f = sum();
  if (i !== s.length) fail("trailing");
  return f;
}
const ev = (src, env = {}) => compile(src)(env);
const fn1 = (src, v = "x") => { const c = compile(src); return (x) => c({ [v]: x }); };

/* ---------------------------------------------------------------- numeric tools */
const close = (a, b, tol = 1e-6) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
const d1 = (f, x, h = 1e-4) => (f(x - 2 * h) - 8 * f(x - h) + 8 * f(x + h) - f(x + 2 * h)) / (12 * h);
const d2 = (f, x, h = 1e-3) => (-f(x + 2 * h) + 16 * f(x + h) - 30 * f(x) + 16 * f(x - h) - f(x - 2 * h)) / (12 * h * h);
function simpson(f, a, b, n = 2000) { if (n % 2) n++; const h = (b - a) / n; let s = f(a) + f(b); for (let k = 1; k < n; k++) s += (k % 2 ? 4 : 2) * f(a + k * h); return (s * h) / 3; }
// integral over [a, inf) via x = a + t/(1-t)
const toInf = (f, a, n = 20000) => simpson((t) => (t >= 1 ? 0 : f(a + t / (1 - t)) / ((1 - t) * (1 - t))), 0, 1 - 1e-9, n);
// integral over (0, b] for a singular integrand at 0 via x = b*u^m (smooths x^{-p})
const fromZero = (f, b, m = 6) => simpson((u) => (u === 0 ? 0 : f(b * u ** m) * b * m * u ** (m - 1)), 0, 1, 20000);
const phiPdf = (z) => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
const Phi = (z) => (z < -12 ? 0 : z > 12 ? 1 : z >= 0 ? 0.5 + simpson(phiPdf, 0, z, 4000) : 0.5 - simpson(phiPdf, z, 0, 4000));
function bisect(f, lo, hi, it = 200) { let flo = f(lo); for (let k = 0; k < it; k++) { const m = (lo + hi) / 2, fm = f(m); if ((fm > 0) === (flo > 0)) { lo = m; flo = fm; } else hi = m; } return (lo + hi) / 2; }
const PhiInv = (p) => bisect((z) => Phi(z) - p, -10, 10, 80);
function lnGamma(x) { // Stirling series, shifted for accuracy
  let s = 0; while (x < 10) { s -= Math.log(x); x += 1; }
  return s + (x - 0.5) * Math.log(x) - x + 0.5 * Math.log(2 * Math.PI) + 1 / (12 * x) - 1 / (360 * x ** 3) + 1 / (1260 * x ** 5);
}
const tPdf = (t, df) => Math.exp(lnGamma((df + 1) / 2) - lnGamma(df / 2) - 0.5 * Math.log(df * Math.PI) - ((df + 1) / 2) * Math.log(1 + t * t / df));
const tCdfOwn = (t, df) => 0.5 + simpson((u) => tPdf(u, df), 0, t, 4000);
const TSTAR = new Map();
const tStar = (conf, df) => { const k = conf + "|" + df; if (!TSTAR.has(k)) TSTAR.set(k, bisect((t) => tCdfOwn(t, df) - (1 - (1 - conf) / 2), 0, 80, 70)); return TSTAR.get(k); };
const chi2Pdf = (x, k) => (x <= 0 ? 0 : Math.exp((k / 2 - 1) * Math.log(x) - x / 2 - (k / 2) * Math.LN2 - lnGamma(k / 2)));
const chi2Upper = (x, k) => 1 - simpson((u) => chi2Pdf(u, k), 1e-12, x, 6000);

/* ---------------------------------------------------------------- exact fractions (BigInt) */
const bgcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
const Q = (n, d = 1n) => { n = BigInt(n); d = BigInt(d); if (d < 0n) { n = -n; d = -d; } const g = bgcd(n, d) || 1n; return { n: n / g, d: d / g }; };
const qFromNum = (x) => { if (Number.isInteger(x)) return Q(x); let d = 1; while (!Number.isInteger(Math.round(x * d * 1e9) / 1e9) && d < 1e7) d *= 10; return Q(Math.round(x * d), d); };
const qa = (a, b) => Q(a.n * b.d + b.n * a.d, a.d * b.d), qs = (a, b) => Q(a.n * b.d - b.n * a.d, a.d * b.d), qm = (a, b) => Q(a.n * b.n, a.d * b.d), qd = (a, b) => Q(a.n * b.d, a.d * b.n);
const qz = (a) => a.n === 0n, qeq = (a, b) => a.n === b.n && a.d === b.d, qv = (a) => Number(a.n) / Number(a.d);
function rrefQ(M) {
  const A = M.map((r) => r.map((x) => (typeof x === "object" ? x : Q(x)))); const m = A.length, n = A[0].length; let row = 0; const piv = [];
  for (let c = 0; c < n && row < m; c++) {
    let p = -1; for (let r = row; r < m; r++) if (!qz(A[r][c])) { p = r; break; }
    if (p < 0) continue; [A[row], A[p]] = [A[p], A[row]];
    const inv = A[row][c]; A[row] = A[row].map((x) => qd(x, inv));
    for (let r = 0; r < m; r++) if (r !== row && !qz(A[r][c])) { const f = A[r][c]; A[r] = A[r].map((x, j) => qs(x, qm(f, A[row][j]))); }
    piv.push(c); row++;
  }
  return { R: A, rank: row, piv };
}
const rankQ = (M) => rrefQ(M).rank;
function detQ(M) { const n = M.length; let A = M.map((r) => r.map((x) => (typeof x === "object" ? x : Q(x)))); let det = Q(1);
  for (let c = 0; c < n; c++) { let p = -1; for (let r = c; r < n; r++) if (!qz(A[r][c])) { p = r; break; } if (p < 0) return Q(0); if (p !== c) { [A[c], A[p]] = [A[p], A[c]]; det = qm(det, Q(-1)); }
    det = qm(det, A[c][c]); for (let r = c + 1; r < n; r++) { const f = qd(A[r][c], A[c][c]); A[r] = A[r].map((x, j) => qs(x, qm(f, A[c][j]))); } }
  return det; }
const matMul = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((s, x, k) => s + x * B[k][j], 0)));
const matVec = (A, v) => A.map((r) => r.reduce((s, x, k) => s + x * v[k], 0));
const eye = (n) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
const dotv = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const crossv = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const igcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
const powmod = (b, e, m) => { let r = 1n, B = ((BigInt(b) % BigInt(m)) + BigInt(m)) % BigInt(m), E = BigInt(e); const M = BigInt(m); while (E > 0n) { if (E & 1n) r = (r * B) % M; B = (B * B) % M; E >>= 1n; } return Number(r); };

/* ---------------------------------------------------------------- answer readers */
const isNumLike = (a) => a && ["num", "frac", "expr"].includes(a.kind);
function nv(a) { // numeric value of a num/frac/constant-expr answer
  if (a.kind === "num") return a.value;
  if (a.kind === "frac") return a.n / a.d;
  if (a.kind === "expr") return ev(a.value, {});
  throw new Error("not numeric: " + JSON.stringify(a));
}
const tolOf = (a, extra = 0) => (a.kind === "num" && a.tol ? a.tol + extra : 1e-9 + extra);
function expectNum(a, want, what, rel = 1e-6) {
  const got = nv(a);
  if (a.kind === "num" && a.tol) { if (!(Math.abs(got - want) <= a.tol + 1e-9)) return `${what}: answer ${got} (tol ${a.tol}) vs recomputed ${want}`; return null; }
  if (!close(got, want, rel)) return `${what}: answer ${got} vs recomputed ${want}`;
  return null;
}
const tupNums = (a) => a.items.map(nv);
const choiceText = (p) => p.choices[p.a.index];
// derivative-based check that expr answer F satisfies F' = f on sample points
function antiOK(F, f, xs) { for (const x of xs) { const g = d1(F, x), w = f(x); if (!Number.isFinite(g) || !Number.isFinite(w)) continue; if (!close(g, w, 1e-5)) return `F'(${x}) = ${g} but f = ${w}`; } return null; }
const pts = (lo, hi, n = 7) => Array.from({ length: n }, (_, k) => lo + ((hi - lo) * (k + 0.37)) / n);

/* ---------------------------------------------------------------- per-generator verifiers */
const V = {};
const ok = null;

// ---- Calculus II
V["co.trigInt"] = (p) => antiOK(fn1(p.a.value), fn1(p.data.f), pts(-0.7, 0.7));
V["co.partialFrac"] = (p) => {
  const { roots, coef, num, mode } = p.data;
  const N0 = (x) => num.reduce((s, c, k) => s + ev(c) * x ** k, 0), D0 = (x) => roots.reduce((s, r) => s * (x - r), 1);
  const f = (x) => N0(x) / D0(x);
  if (mode === "decomp") {
    const c = tupNums(p.a);
    for (const x of [0.37, 1.91, -2.73, 7.13]) { const s = c.reduce((t, ci, i) => t + ci / (x - roots[i]), 0); if (!close(s, f(x), 1e-9)) return `decomposition mismatch at ${x}`; }
    if (c.some((ci, i) => ci !== coef[i])) return "coef mismatch";
    return ok;
  }
  if (mode === "int") return antiOK(fn1(p.a.value), f, [0.37, 1.91, -2.73, 7.13, 10.4].filter((x) => roots.every((r) => Math.abs(x - r) > 0.2)));
  const want = simpson(f, p.data.p, p.data.q, 4000);
  if (roots.some((r) => r >= p.data.p && r <= p.data.q)) return "pole inside interval";
  return expectNum(p.a, want, "definite integral", 1e-8);
};
V["co.improper"] = (p) => {
  const d = p.data; let want;
  if (d.kind === "pow") want = simpson((u) => (u === 0 ? 0 : d.c * (d.lo * u ** -12) ** -ev(d.p) * d.lo * 12 * u ** -13), 0, 1, 20000); // x = lo*u^-12
  else if (d.kind === "pow0") want = fromZero((x) => d.c * x ** -ev(d.p), d.hi);
  else if (d.kind === "exp") want = toInf((x) => d.c * Math.exp(-d.k * x), 0);
  else if (d.kind === "xexp") want = toInf((x) => d.c * x * Math.exp(-d.k * x), 0);
  else if (d.kind === "atan") want = toInf((x) => d.c / (x * x + d.a * d.a), 0);
  return expectNum(p.a, want, "improper " + d.kind, 2e-4);
};
V["co.volume"] = (p) => {
  const d = p.data, top = fn1(d.top), bot = fn1(d.bot);
  const want = d.axis === "x" ? Math.PI * simpson((x) => top(x) ** 2 - bot(x) ** 2, d.a, d.b) : 2 * Math.PI * simpson((x) => x * (top(x) - bot(x)), d.a, d.b);
  for (const x of pts(d.a, d.b)) if (top(x) < bot(x) - 1e-12) return "top below bottom";
  return expectNum(p.a, want, "volume", 1e-7);
};
V["co.arcLength"] = (p) => {
  const f = fn1(p.data.f), a = p.data.a;
  const der = (x) => { const h = Math.min(1e-5, (x - a) / 3); return h > 0 ? d1(f, x, h) : NaN; };
  // substitute x = a + (b - a)s^2 so the endpoint a (where some curves have an infinite second derivative) is harmless
  const L = simpson((s) => (s === 0 ? Math.sqrt(1 + der(a + 1e-9) ** 2) : Math.sqrt(1 + der(a + (p.data.b - a) * s * s) ** 2)) * 2 * (p.data.b - a) * s, 0, 1, 4000);
  return expectNum(p.a, L, "arc length", 1e-6);
};
V["co.seqLimit"] = (p) => {
  const f = fn1(p.data.f, "n"); const a = f(1e6), b = f(2e6);
  // Richardson: error ~ C/n, so 2b - a removes the leading term
  const est = 2 * b - a;
  return expectNum(p.a, est, "sequence limit", 1e-4);
};
const ALTB = { p1: (n) => 1 / n, p2: (n) => 1 / (n * n), p3: (n) => 1 / n ** 3, g2: (n) => 2 ** -n, g3: (n) => 3 ** -n, fact: (n) => { let f = 1; for (let k = 2; k <= n; k++) f *= k; return 1 / f; } };
const ALTCLS = { "\\frac{1}{\\sqrt{n}}": "cond", "\\frac{1}{n}": "cond", "\\frac{1}{n^{2}}": "abs", "\\frac{1}{n^{3/2}}": "abs", "\\frac{n}{n + 1}": "div", "\\frac{1}{2^{n}}": "abs", "\\frac{1}{n!}": "abs", "\\frac{n}{n^{2} + 1}": "cond", "\\frac{n^{2}}{n^{2} + 1}": "div", "\\frac{1}{\\ln(n + 1)}": "cond", "\\frac{2^{n}}{n^{2}}": "div", "\\frac{1}{n\\sqrt{n} + 1}": "abs" };
V["co.altSeries"] = (p) => {
  const d = p.data;
  if (d.mode === "classify") {
    const want = ALTCLS[d.t]; if (!want) return "unknown series " + d.t;
    const txt = { abs: "Converges absolutely", cond: "Converges conditionally", div: "Diverges" }[want];
    return choiceText(p) === txt ? ok : `choice ${choiceText(p)} vs ${txt}`;
  }
  const b = ALTB[d.key];
  if (d.mode === "bound") return expectNum(p.a, b(d.N + 1), "error bound", 1e-12);
  if (d.mode === "partial") { let s = 0; for (let n = 1; n <= d.N; n++) s += (n % 2 ? 1 : -1) * b(n); return expectNum(p.a, s, "partial sum", 1e-12); }
  let n = 1; while (b(n + 1) >= 1 / d.M) n++;
  return expectNum(p.a, n, "terms needed");
};
V["co.radius"] = (p) => {
  const d = p.data; const n = 2e5;
  const lnc = { geo: (n) => -n * Math.log(d.k), poly: (n) => d.p * Math.log(n) - n * Math.log(d.k), scaled: (n) => n * Math.log(d.k) - Math.log(n + 1), nfact: (n) => lnGamma(n + 1) - n * Math.log(n) }[d.kind];
  let R;
  if (d.kind === "even") R = Math.sqrt(d.k); // coefficient of x^{2n} is k^{-n}
  else R = Math.exp(-(lnc(n + 1) - lnc(n))); // ratio test numerically: |c_n / c_{n+1}|
  if (d.ask === "ends") { const [lo, hi] = tupNums(p.a); return close(lo, d.h - R, 1e-3) && close(hi, d.h + R, 1e-3) ? ok : `ends ${lo},${hi} vs centre ${d.h} radius ${R}`; }
  return expectNum(p.a, R, "radius", 1e-3);
};
V["co.taylorPoly"] = (p) => {
  const { f: fs, a, n } = p.data; const f = fn1(fs), P = fn1(p.a.value);
  if (!close(f(a), P(a), 1e-9)) return "T(a) != f(a)";
  // the remainder must be O(h^{n+1}): compare scaled errors at two step sizes on both sides
  for (const sg of [1, -1]) {
    const e = [0.02, 0.01].map((h) => (f(a + sg * h) - P(a + sg * h)) / h ** (n + 1));
    if (!(Math.abs(e[0] - e[1]) < 0.1 * Math.max(1, Math.abs(e[1])) + 0.5)) return `remainder not O(h^${n + 1}): ${e}`;
  }
  return ok;
};
V["co.paramDeriv"] = (p) => {
  const { x, y, t0, order } = p.data; const X = fn1(x, "t"), Y = fn1(y, "t");
  const dydx = (t) => d1(Y, t) / d1(X, t);
  const want = order === 1 ? dydx(t0) : d1(dydx, t0, 1e-3) / d1(X, t0);
  return expectNum(p.a, want, "parametric derivative", 1e-5);
};
V["co.polarArea"] = (p) => { const r = fn1(p.data.r, "t"); return expectNum(p.a, 0.5 * simpson((t) => r(t) ** 2, p.data.lo, p.data.hi, 4000), "polar area", 1e-8); };
V["co.telescope"] = (p) => {
  const { c, a, k, N: Nn } = p.data; const term = (n) => c / ((n + a) * (n + a + k));
  if (Nn) { let s = 0; for (let n = 1; n <= Nn; n++) s += term(n); return expectNum(p.a, s, "partial sum", 1e-10); }
  const M = 200000; let s = 0; for (let n = M; n >= 1; n--) s += term(n);
  s += c / (M + a + (k + 1) / 2); // tail of c/n^2-like terms
  return expectNum(p.a, s, "telescoping sum", 1e-8);
};
V["co.trigSub"] = (p) => {
  const d = p.data;
  if (d.mode === "choose") {
    const fn = { minus: "sin", plus: "tan", sec: "sec" }[d.form]; const g = igcd(d.a, d.b);
    const want = `${fn}|${d.b / g === 1 ? d.a / g : `${d.a / g}/${d.b / g}`}`;
    return d.opts[p.a.index] === want ? ok : `chose ${d.opts[p.a.index]} want ${want}`;
  }
  const f = fn1(d.f);
  const want = d.f.includes("sqrt") ? simpson((t) => f(d.lo + (d.hi - d.lo) * (1 - Math.cos(t)) / 2) * (d.hi - d.lo) * Math.sin(t) / 2, 0, Math.PI, 4000) : simpson(f, d.lo, d.hi, 4000);
  return expectNum(p.a, want, "trig-sub integral", 1e-6);
};

// ---- Calculus III
const env2 = (pt, vars = ["x", "y", "z"]) => Object.fromEntries(pt.map((v, i) => [vars[i], v]));
const partial = (f, pt, i, h = 1e-4) => { const g = (t) => { const q = pt.slice(); q[i] = t; return f(q); }; return d1(g, pt[i], h); };
const mvf = (src, vars = ["x", "y", "z"]) => { const c = compile(src); return (q) => c(env2(q, vars)); };
V["co.partialDeriv"] = (p) => {
  const f = mvf(p.data.f), A = mvf(p.a.value);
  const ask = p.data.ask;
  for (const q of [[0.7, 1.3], [1.9, -0.6], [2.4, 0.8]]) {
    const want = ask === "x" ? partial(f, q, 0) : ask === "y" ? partial(f, q, 1) : ask === "xx" ? d2((t) => f([t, q[1]]), q[0]) : ask === "yy" ? d2((t) => f([q[0], t]), q[1]) : partial((r) => partial(f, r, 0, 1e-4), q, 1, 1e-3);
    if (!close(A(q), want, 1e-4)) return `partial ${ask} at ${q}: ${A(q)} vs ${want}`;
  }
  return ok;
};
V["co.gradient"] = (p) => { const f = mvf(p.data.f); const g = tupNums(p.a); for (let i = 0; i < g.length; i++) if (!close(g[i], partial(f, p.data.p.map(Number), i), 1e-6)) return `component ${i}`; return g.length === p.data.vars.length ? ok : "length"; };
V["co.dirDeriv"] = (p) => {
  const d = p.data, f = mvf(d.f), P = d.p, grad = P.map((_, i) => partial(f, P, i));
  if (d.mode === "max") return expectNum(p.a, Math.hypot(...grad), "max rate", 1e-6);
  const u = d.u.map((s) => ev(s)); if (!close(Math.hypot(...u), 1, 1e-12)) return "u not unit";
  const g = (t) => f(P.map((x, i) => x + t * u[i]));
  return expectNum(p.a, d1(g, 0), "directional derivative", 1e-6);
};
const eqSides = (s) => { const [l, r] = s.split("="); const L = compile(l), R = compile(r); return (q) => L(env2(q)) - R(env2(q)); };
V["co.tangentPlane"] = (p) => {
  const d = p.data, f = mvf(d.f), P = d.p, fx = partial(f, P, 0), fy = partial(f, P, 1), z0 = f(P);
  const plane = (x, y) => z0 + fx * (x - P[0]) + fy * (y - P[1]);
  if (d.mode === "approx") return expectNum(p.a, plane(d.q[0], d.q[1]), "linear approximation", 1e-6);
  const g = eqSides(p.a.value);
  for (const [x, y] of [[0.3, 1.7], [-1.2, 0.4], [2.5, -2.1]]) if (Math.abs(g([x, y, plane(x, y)])) > 1e-6) return "point of the tangent plane fails the equation";
  return Math.abs(g([0.3, 1.7, plane(0.3, 1.7) + 1])) > 1e-6 ? ok : "equation is degenerate";
};
V["co.critPoints"] = (p) => {
  const d = p.data, f = mvf(d.f), P = d.p;
  if (Math.abs(partial(f, P, 0)) > 1e-6 || Math.abs(partial(f, P, 1)) > 1e-6) return "not a critical point";
  const fxx = d2((t) => f([t, P[1]]), P[0]), fyy = d2((t) => f([P[0], t]), P[1]), fxy = partial((r) => partial(f, r, 0), P, 1, 1e-3);
  const D = fxx * fyy - fxy * fxy; const cls = D < 0 ? "saddle" : fxx > 0 ? "min" : "max";
  if (Math.abs(D) < 1e-6) return "degenerate test";
  if (d.mode === "point") { const g = tupNums(p.a); return g[0] === P[0] && g[1] === P[1] ? ok : "point mismatch"; }
  if (d.mode === "value") return expectNum(p.a, f(P), "critical value", 1e-8);
  const txt = { min: "Local minimum", max: "Local maximum", saddle: "Saddle point" }[cls];
  return choiceText(p) === txt ? ok : `classified ${choiceText(p)} vs ${txt}`;
};
V["co.doubleRect"] = (p) => { const f = mvf(p.data.f), [a, b] = p.data.x, [c, e] = p.data.y; return expectNum(p.a, simpson((x) => simpson((y) => f([x, y]), c, e, 40), a, b, 200), "double integral", 1e-8); };
V["co.doubleRegion"] = (p) => { const d = p.data, f = mvf(d.f), g1 = fn1(d.g1), g2 = fn1(d.g2); for (const x of pts(d.a, d.b)) if (g1(x) > g2(x) + 1e-12) return "region order"; return expectNum(p.a, simpson((x) => simpson((y) => f([x, y]), g1(x), g2(x), 40), d.a, d.b, 400), "region integral", 1e-7); };
V["co.tripleBox"] = (p) => {
  const d = p.data;
  if (d.mode === "tet") { // volume under x/a + y/b + z/c = 1 in the first octant, by Monte-Carlo-free nested Simpson
    const v = simpson((x) => simpson((y) => Math.max(0, d.c * (1 - x / d.a - y / d.b)), 0, d.b * (1 - x / d.a), 200), 0, d.a, 200);
    return expectNum(p.a, v, "tetrahedron volume", 1e-6);
  }
  const f = mvf(d.f);
  const v = simpson((x) => simpson((y) => simpson((z) => f([x, y, z]), d.Z[0], d.Z[1], 16), d.Y[0], d.Y[1], 16), d.X[0], d.X[1], 16);
  return expectNum(p.a, v, "triple integral", 1e-7);
};
V["co.lagrange"] = (p) => {
  const d = p.data; let best = -Infinity, sgn = 1, want;
  const scan = (g, lo, hi, N0 = 20000) => { let m = -Infinity, bx = lo; for (let k = 0; k <= N0; k++) { const x = lo + ((hi - lo) * k) / N0, v = g(x); if (v > m) { m = v; bx = x; } } // refine
    let a = Math.max(lo, bx - (hi - lo) / N0), b = Math.min(hi, bx + (hi - lo) / N0); for (let it = 0; it < 100; it++) { const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3; if (g(m1) < g(m2)) a = m1; else b = m2; } return g((a + b) / 2); };
  if (d.kind === "xy") want = scan((x) => x * (d.c - d.p * x) / d.q, 0, d.c / d.p);
  else if (d.kind === "xy2") want = scan((x) => x * (d.s - x) ** 2, 0, d.s);
  else if (d.kind === "xyz") want = scan((x) => scan((y) => x * y * (d.s - x - y), 0, d.s - x, 200), 0, d.s, 200);
  else if (d.kind === "circle") want = scan((t) => d.a * d.R * Math.cos(t) + d.b * d.R * Math.sin(t), 0, 2 * Math.PI);
  else if (d.kind === "dist") { // minimise x^2 + y^2 on ax + by = c: parametrise the line
    const P0 = [d.a * d.c / (d.a * d.a + d.b * d.b), d.b * d.c / (d.a * d.a + d.b * d.b)], dir = [-d.b, d.a];
    want = -scan((t) => -((P0[0] + t * dir[0]) ** 2 + (P0[1] + t * dir[1]) ** 2), -50, 50); sgn = -1;
    if (Math.abs(d.a * P0[0] + d.b * P0[1] - d.c) > 1e-9) return "line param";
  }
  void best; void sgn;
  return expectNum(p.a, want, "constrained optimum " + d.kind, 1e-6);
};
V["co.divCurl"] = (p) => {
  const d = p.data, F = d.F.map((s) => mvf(s, d.vars)), n = d.vars.length;
  const div = (q) => F.reduce((s, f, i) => s + partial(f, q, i), 0);
  const curl = (q) => (n === 2 ? [partial(F[1], q, 0) - partial(F[0], q, 1)] : [partial(F[2], q, 1) - partial(F[1], q, 2), partial(F[0], q, 2) - partial(F[2], q, 0), partial(F[1], q, 0) - partial(F[0], q, 1)]);
  if (d.mode === "divAt") return expectNum(p.a, div(d.p), "div at point", 1e-6);
  if (d.mode === "curlAt") { const c = curl(d.p), g = tupNums(p.a); return c.every((x, i) => close(x, g[i], 1e-6)) ? ok : `curl ${g} vs ${c}`; }
  const qs2 = [[0.6, 1.3, -0.8], [1.7, -0.4, 0.9]].map((q) => q.slice(0, n));
  if (d.mode === "div") { const A = mvf(p.a.value, d.vars); for (const q of qs2) if (!close(A(q), div(q), 1e-5)) return "div expr"; return ok; }
  const A = p.a.items.map((it) => mvf(it.value, d.vars));
  for (const q of qs2) { const c = curl(q); if (!A.every((g, i) => close(g(q), c[i], 1e-5))) return "curl expr"; }
  return ok;
};
V["co.vecProj"] = (p) => {
  const { u, v, mode } = p.data; const s = dotv(u, v) / dotv(v, v), proj = v.map((x) => s * x);
  if (mode === "comp") return expectNum(p.a, dotv(u, v) / Math.sqrt(dotv(v, v)), "scalar component", 1e-10);
  const want = mode === "proj" ? proj : u.map((x, i) => x - proj[i]);
  const g = tupNums(p.a); return want.every((x, i) => close(x, g[i], 1e-10)) ? ok : `vector ${g} vs ${want}`;
};
V["co.tripleProduct"] = (p) => {
  const d = p.data;
  if (d.mode === "coplanar") { const w = d.w.slice(); w[d.ci] = nv(p.a); return Math.abs(dotv(crossv(d.u, d.v), w)) < 1e-9 ? ok : "not coplanar"; }
  if (d.mode === "tet") { const u = d.A.map((x, i) => x - d.P[i]), v = d.B.map((x, i) => x - d.P[i]), w = d.C.map((x, i) => x - d.P[i]); return expectNum(p.a, Math.abs(dotv(u, crossv(v, w))) / 6, "tetra volume", 1e-10); }
  // determinant by cofactor expansion of the 3x3 matrix with rows u, v, w
  const M = [d.u, d.v, d.w], det = M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
  return expectNum(p.a, d.mode === "vol" ? Math.abs(det) : det, "triple product", 1e-10);
};
V["co.linePlane"] = (p) => {
  const d = p.data, nn = Math.hypot(...d.n);
  if (d.mode === "dist") return expectNum(p.a, Math.abs(dotv(d.n, d.Q) - d.k) / nn, "point-plane distance", 1e-10);
  if (d.mode === "planes") return expectNum(p.a, Math.abs(d.k - d.k2) / nn, "plane-plane distance", 1e-10);
  const X = tupNums(p.a);
  if (Math.abs(dotv(d.n, X) - d.k) > 1e-9) return "point not on plane";
  const diff = X.map((x, i) => x - d.P[i]); return Math.hypot(...crossv(diff, d.d)) < 1e-9 ? ok : "point not on line";
};
V["co.planeEq"] = (p) => {
  const d = p.data, g = eqSides(p.a.value);
  for (const q of d.pts) if (Math.abs(g(q)) > 1e-9) return "point not on plane";
  const gr = [0, 1, 2].map((i) => partial(g, [0.3, -0.7, 1.1], i));
  const want = d.pts.length === 3 ? crossv(d.pts[1].map((x, i) => x - d.pts[0][i]), d.pts[2].map((x, i) => x - d.pts[0][i])) : d.n;
  return Math.hypot(...crossv(gr, want)) < 1e-6 && Math.hypot(...gr) > 1e-6 ? ok : "normal mismatch";
};

// ---- Linear algebra
const matAns = (a) => a.rows.map((r) => r.map(Number));
const sameMat = (A, B) => A.length === B.length && A.every((r, i) => r.length === B[i].length && r.every((x, j) => Math.abs(x - B[i][j]) < 1e-9));
V["co.rref"] = (p) => { const R = rrefQ(p.data.A).R.map((r) => r.map(qv)); return sameMat(R, matAns(p.a)) ? ok : "rref mismatch"; };
V["co.systemType"] = (p) => {
  const A = p.data.A, coef = A.map((r) => r.slice(0, -1)), rc = rankQ(coef), ra = rankQ(A), n = coef[0].length;
  const kind = ra > rc ? "none" : rc === n ? "one" : "many";
  const txt = { one: "Exactly one solution", none: "No solution", many: "Infinitely many solutions" }[kind];
  return choiceText(p) === txt ? ok : `${choiceText(p)} vs ${txt}`;
};
function randDetMatrix(r, n, d) { // integer matrix with determinant d: diag(d,1,..) times random unimodular
  const M = eye(n); M[0][0] = d;
  for (let k = 0; k < 6; k++) { const i = r.int(0, n - 1); let j = r.int(0, n - 1); if (i === j) j = (j + 1) % n; const c = r.int(-2, 2); for (let t = 0; t < n; t++) M[i][t] += c * M[j][t]; }
  return M;
}
const inv = (A) => { const n = A.length; const R = rrefQ(A.map((r, i) => [...r, ...eye(n)[i]])).R; return R.map((r) => r.slice(n)); };
V["co.detProps"] = (p) => {
  const { n, d, e, k, op } = p.data, r = makeRng(JSON.stringify(p.data));
  const A = randDetMatrix(r, n, d), B = randDetMatrix(r, n, e);
  if (!qeq(detQ(A), Q(d))) return "construction";
  const AQ = A.map((row) => row.map((x) => Q(x))), BQ = B.map((row) => row.map((x) => Q(x)));
  const mulQ = (X, Y) => X.map((row) => Y[0].map((_, j) => row.reduce((s, x, t) => qa(s, qm(x, Y[t][j])), Q(0))));
  const sc = (X, c) => X.map((row) => row.map((x) => qm(x, Q(c))));
  const T = (X) => X[0].map((_, j) => X.map((row) => row[j]));
  const swap = (X) => [X[1], X[0], ...X.slice(2)];
  const M = {
    T: () => T(AQ), inv: () => inv(AQ), swap: () => swap(AQ), rowk: () => [AQ[0].map((x) => qm(x, Q(k))), ...AQ.slice(1)], kA: () => sc(AQ, k), AB: () => mulQ(AQ, BQ),
    sq: () => mulQ(AQ, AQ), add: () => [AQ[0], AQ[1].map((x, j) => qa(x, qm(Q(k), AQ[0][j]))), ...AQ.slice(2)], kinvA: () => sc(inv(AQ), k), ABt: () => mulQ(AQ, T(BQ)),
    A3: () => mulQ(mulQ(AQ, AQ), AQ), kAinvB: () => sc(mulQ(AQ, inv(BQ)), k), kABT: () => sc(T(mulQ(AQ, BQ)), k), swapkA: () => swap(sc(AQ, k)), inv2B: () => mulQ(inv(mulQ(AQ, AQ)), BQ),
  }[op];
  if (!M) return "unknown op " + op;
  return expectNum(p.a, qv(detQ(M())), "det " + op, 1e-12);
};
V["co.inverse3"] = (p) => {
  const d = p.data, A = d.A;
  if (d.mode === "inv") return sameMat(matMul(A, matAns(p.a)), eye(3)) ? ok : "A * answer != I";
  if (d.mode === "entry") return expectNum(p.a, qv(inv(A)[d.i][d.j]), "inverse entry", 1e-12);
  const x = tupNums(p.a); return matVec(A, x).every((v, i) => Math.abs(v - d.b[i]) < 1e-9) ? ok : "Ax != b";
};
V["co.eigvec"] = (p) => {
  const d = p.data, A = d.A;
  if (d.mode === "lam") { const lam = nv(p.a), Av = matVec(A, d.v); return Av.every((x, i) => Math.abs(x - lam * d.v[i]) < 1e-9) ? ok : "Av != lam v"; }
  const v = d.mode === "k" ? [1, nv(p.a)] : [1, ...tupNums(p.a)];
  if (!matVec(A, v).every((x, i) => Math.abs(x - d.lam * v[i]) < 1e-9)) return "not an eigenvector";
  const n = A.length, B = A.map((r, i) => r.map((x, j) => x - (i === j ? d.lam : 0)));
  return n - rankQ(B) === 1 ? ok : "eigenspace not 1-dimensional (answer not unique)";
};
function charCubic(A) { // det(lambda I - A) = l^3 - c2 l^2 + c1 l - c0
  const tr = A[0][0] + A[1][1] + A[2][2];
  const m2 = A[0][0] * A[1][1] - A[0][1] * A[1][0] + A[0][0] * A[2][2] - A[0][2] * A[2][0] + A[1][1] * A[2][2] - A[1][2] * A[2][1];
  const det = qv(detQ(A));
  return (l) => l ** 3 - tr * l * l + m2 * l - det;
}
const intEigs = (A) => { const n = A.length; const out = []; for (let l = -60; l <= 60; l++) { const B = A.map((r, i) => r.map((x, j) => x - (i === j ? l : 0))); const nul = n - rankQ(B); if (nul > 0) out.push({ l, geo: nul }); } return out; };
V["co.eig3"] = (p) => {
  const A = p.data.A, ch = charCubic(A), got = tupNums(p.a).sort((a, b) => a - b);
  const want = intEigs(A).map((e) => e.l);
  // all roots integer? then the cubic factors completely over them
  const prodCheck = [0.5, 2.5, -3.5].every((x) => close(ch(x), [...want].reduce((s, l) => s * (x - l), 1) * 1, 1e-9) || want.length < 3);
  if (!prodCheck && want.length === 3) return "char poly mismatch";
  return JSON.stringify(got) === JSON.stringify(want) ? ok : `eigenvalues ${got} vs ${want}`;
};
V["co.diagonalizable"] = (p) => {
  const A = p.data.A, n = A.length, es = intEigs(A);
  // algebraic multiplicity: multiplicity of the root of det(lI - A)
  const detF = (M) => (M.length === 2 ? M[0][0] * M[1][1] - M[0][1] * M[1][0] : M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]));
  const chi = (l) => detF(A.map((r, i) => r.map((x, j) => (i === j ? l : 0) - x)));
  const alg = (l) => { let m = 0; const f = (x) => chi(x); const h = 1e-3; const vals = [f(l), d1(f, l, h), d2(f, l, h)]; for (const v of vals) { if (Math.abs(v) < 1e-6) m++; else break; } return m; };
  if (es.reduce((s, e) => s + alg(e.l), 0) !== n) return "eigenvalues not all integers";
  const repeated = es.some((e) => alg(e.l) > 1), defective = es.some((e) => e.geo < alg(e.l));
  const kind = defective ? "defective" : repeated ? "full" : "distinct";
  return choiceText(p).startsWith({ distinct: "Diagonalisable: its eigenvalues are distinct", full: "Diagonalisable: an eigenvalue repeats", defective: "Not diagonalisable" }[kind]) ? ok : `${choiceText(p)} vs ${kind}`;
};
V["co.matPower"] = (p) => { let M = eye(p.data.A.length); for (let k = 0; k < p.data.k; k++) M = matMul(M, p.data.A); return sameMat(M, matAns(p.a)) ? ok : "power mismatch"; };
V["co.rankNullity"] = (p) => { const rk = rankQ(p.data.A); return expectNum(p.a, p.data.ask === "rank" ? rk : p.data.A[0].length - rk, p.data.ask); };
V["co.coords"] = (p) => { const c = tupNums(p.a), B = p.data.B; const w = B.map((row) => row.reduce((s, x, j) => s + x * c[j], 0)); return w.every((x, i) => Math.abs(x - p.data.w[i]) < 1e-9) && rankQ(B) === B.length ? ok : "B c != w"; };
V["co.orthProj"] = (p) => {
  const { u, y, ask } = p.data;
  if (u.length === 2 && dotv(u[0], u[1]) !== 0) return "basis not orthogonal";
  const pr = u.reduce((acc, ui) => { const s = dotv(y, ui) / dotv(ui, ui); return acc.map((x, i) => x + s * ui[i]); }, [0, 0, 0]);
  const err = y.map((x, i) => x - pr[i]);
  for (const ui of u) if (Math.abs(dotv(err, ui)) > 1e-9) return "error not orthogonal";
  if (ask === "dist") return expectNum(p.a, Math.hypot(...err), "distance", 1e-10);
  const want = ask === "proj" ? pr : err, g = tupNums(p.a); return want.every((x, i) => close(x, g[i], 1e-10)) ? ok : "projection mismatch";
};
V["co.gramSchmidt"] = (p) => {
  const { v, ask } = p.data; const us = [];
  for (const vi of v) { let w = vi.slice(); for (const u of us) { const s = dotv(vi, u) / dotv(u, u); w = w.map((x, i) => x - s * u[i]); } us.push(w); }
  const want = ask === "u2" ? us[1] : ask === "u3" ? us[2] : us[0].map((x) => x / Math.hypot(...us[0]));
  const g = tupNums(p.a); return want.every((x, i) => close(x, g[i], 1e-10)) ? ok : `GS ${g} vs ${want}`;
};
V["co.linTransform"] = (p) => {
  const d = p.data, M = d.M;
  if (d.parts) { const C = matMul(d.parts[1], d.parts[0]); if (!sameMat(C, M)) return "composition order"; }
  if (d.u) { for (let i = 0; i < d.u.length; i++) if (!matVec(M, d.u[i]).every((x, j) => x === d.w[i][j])) return "M u != w"; if (rankQ(d.u) !== 2) return "u not a basis"; }
  if (d.v) { const g = tupNums(p.a); return matVec(M, d.v).every((x, i) => x === g[i]) ? ok : "M v mismatch"; }
  return sameMat(M, matAns(p.a)) ? ok : "matrix mismatch";
};

// ---- Differential equations
const resid = (src) => { const c = compile(src); return (y, x) => c({ u: y(x), v: d1(y, x, 1e-4), w: d2(y, x, 1e-3), x }); };
const solves = (src, y, xs) => { const R = resid(src); return xs.every((x) => { const v = R(y, x); return Number.isFinite(v) && Math.abs(v) < 1e-4 * Math.max(1, Math.abs(y(x))); }); };
V["co.odeVerify"] = (p) => {
  const xs = [0.4, 0.9, 1.3, 1.7];
  const good = p.data.opts.map((o) => solves(p.data.ode, fn1(o), xs));
  if (good.filter(Boolean).length !== 1) return `solutions among options: ${good}`;
  return good[p.a.index] ? ok : "marked option is not a solution";
};
V["co.separable"] = (p) => {
  const { rhs, x0, y0 } = p.data, Y = fn1(p.a.value), f = compile(rhs);
  if (!close(Y(x0), y0, 1e-9)) return `y(x0) = ${Y(x0)} not ${y0}`;
  for (const x of [x0 - 0.15, x0 - 0.05, x0 + 0.07, x0 + 0.18]) { const y = Y(x); if (!Number.isFinite(y)) continue; if (!close(d1(Y, x, 1e-5), f({ x, y }), 1e-5)) return `y' != rhs at ${x}`; }
  return ok;
};
V["co.linearODE"] = (p) => { const Y = fn1(p.a.value); if (!close(Y(p.data.x0), p.data.y0, 1e-9)) return "initial value"; return solves(p.data.ode, Y, [p.data.x0 + 0.1, p.data.x0 + 0.5, p.data.x0 + 0.9]) ? ok : "does not satisfy ODE"; };
function rk4(f, t0, y0, t1, steps = 4000) { const h = (t1 - t0) / steps; let t = t0, y = y0; for (let k = 0; k < steps; k++) { const k1 = f(t, y), k2 = f(t + h / 2, y + (h * k1) / 2), k3 = f(t + h / 2, y + (h * k2) / 2), k4 = f(t + h, y + h * k3); y += (h * (k1 + 2 * k2 + 2 * k3 + k4)) / 6; t += h; } return y; }
V["co.cooling"] = (p) => {
  const d = p.data, sim = (k, t) => rk4((_, T) => -k * (T - d.Ts), 0, d.T0, t, 2000);
  const tAt = (k, target) => bisect((t) => sim(k, t) - target, 0, 2000, 60);
  const kFrom = () => bisect((k) => sim(k, d.t1) - d.T1, 1e-6, 2, 60);
  let want;
  if (d.ask === "T") want = sim(d.k, d.t); else if (d.ask === "t") want = tAt(d.k, d.target); else if (d.ask === "k") want = kFrom(); else if (d.ask === "T2") want = sim(kFrom(), d.t2); else want = tAt(kFrom(), d.target);
  return expectNum(p.a, want, "cooling " + d.ask);
};
V["co.secondOrder"] = (p) => {
  const { b, c, y0, v0 } = p.data, Y = fn1(p.a.value);
  if (!close(Y(0), y0, 1e-9) || !close(d1(Y, 0, 1e-5), v0, 1e-6)) return "initial conditions";
  return solves(`w+(${b})*v+(${c})*u`, Y, [0.3, 0.8, -0.5]) ? ok : "does not satisfy ODE";
};
V["co.charForm"] = (p) => {
  const { b, c, opts } = p.data, ode = `w+(${b})*v+(${c})*u`, xs = [0.3, 0.8, -0.5];
  const good = opts.map(([f1, f2]) => { const y1 = fn1(f1), y2 = fn1(f2); const W = y1(0.4) * d1(y2, 0.4) - y2(0.4) * d1(y1, 0.4); return solves(ode, y1, xs) && solves(ode, y2, xs) && Math.abs(W) > 1e-6; });
  if (good.filter(Boolean).length !== 1) return `valid bases: ${good}`;
  return good[p.a.index] ? ok : "marked basis invalid";
};
V["co.euler"] = (p) => { const { f, x0, y0, h, n } = p.data; const F0 = compile(f); let x = x0, y = y0; for (let k = 0; k < n; k++) { y += h * F0({ x, y }); x += h; } return expectNum(p.a, y, "Euler", 1e-9); };
V["co.equilibrium"] = (p) => {
  const d = p.data, f = fn1(d.f, "y");
  if (d.mode === "eq") {
    const got = tupNums(p.a); if (!got.every((y) => Math.abs(f(y)) < 1e-9)) return "not an equilibrium";
    // no other zeros: scan for sign changes and near-zeros
    const lo = Math.min(...got) - 20, hi = Math.max(...got) + 20; let prev = f(lo), cnt = 0;
    for (let k = 1; k <= 40000; k++) { const y = lo + ((hi - lo) * k) / 40000, v = f(y); if ((v > 0) !== (prev > 0) || v === 0) cnt++; prev = v; }
    return cnt <= got.length * 2 ? ok : "missing equilibria";
  }
  if (d.mode === "classify") {
    const below = f(d.a - 1e-3), above = f(d.a + 1e-3);
    const cls = below > 0 && above < 0 ? "stable" : below < 0 && above > 0 ? "unstable" : "semi";
    return choiceText(p) === { stable: "Stable", unstable: "Unstable", semi: "Semi-stable" }[cls] ? ok : `${choiceText(p)} vs ${cls}`;
  }
  return expectNum(p.a, rk4((_, y) => f(y), 0, d.y0, 60, 6000), "long-run limit", 1e-6);
};

// ---- Statistics
V["co.normalProb"] = (p) => {
  const d = p.data, z = (x) => (x - d.mu) / d.sd;
  let pr = (d.hi == null ? 1 : Phi(z(d.hi))) - (d.lo == null ? 0 : Phi(z(d.lo)));
  if (d.outside) pr = 1 - pr;
  return expectNum(p.a, pr, "normal probability");
};
V["co.invNormal"] = (p) => {
  const d = p.data;
  if (d.C) { const z = PhiInv(1 - (1 - d.C / 100) / 2); const [lo, hi] = tupNums(p.a); return Math.abs(lo - (d.mu - z * d.sd)) <= p.a.items[0].tol + 0.051 && Math.abs(hi - (d.mu + z * d.sd)) <= p.a.items[1].tol + 0.051 ? ok : "middle interval"; }
  const z = PhiInv(d.upper ? 1 - d.p : d.p);
  return expectNum(p.a, d.mu + z * d.sd, "inverse normal");
};
V["co.samplingMean"] = (p) => {
  const d = p.data;
  if (d.mode === "se") return expectNum(p.a, d.sd / Math.sqrt(d.n), "standard error", 1e-12);
  if (d.mode === "prop") { const se = Math.sqrt(d.p * (1 - d.p) / d.n); return expectNum(p.a, 1 - Phi((d.c - d.p) / se), "sample proportion"); }
  if (d.mode === "total") return expectNum(p.a, 1 - Phi((d.T - d.n * d.mu) / (d.sd * Math.sqrt(d.n))), "total");
  const se = d.sd / Math.sqrt(d.n);
  if (d.mode === "gt") return expectNum(p.a, 1 - Phi((d.c - d.mu) / se), "mean above");
  return expectNum(p.a, Phi((d.hi - d.mu) / se) - Phi((d.lo - d.mu) / se), "mean between");
};
V["co.tInterval"] = (p) => {
  const d = p.data, r3 = (x) => Math.round(x * 1000) / 1000;
  if (d.mode === "E") return expectNum(p.a, d.tc * d.s / Math.sqrt(d.n), "margin");
  if (d.mode === "tstar") return expectNum(p.a, tStar(d.conf / 100, d.n - 1), "t*");
  let n = d.n, m = d.xbar, s = d.s;
  if (d.xs) { n = d.xs.length; m = d.xs.reduce((a, b) => a + b, 0) / n; s = Math.sqrt(d.xs.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1)); }
  const E = r3(tStar(d.conf / 100, n - 1)) * s / Math.sqrt(n);
  if (d.mode === "claim") { const inside = d.mu0 > m - E && d.mu0 < m + E; if (Math.abs(Math.abs(d.mu0 - m) - E) < 0.02 * E) return "claim too close to an endpoint"; return choiceText(p).startsWith(inside ? "Yes" : "No") ? ok : "claim decision"; }
  const [lo, hi] = tupNums(p.a); return Math.abs(lo - (m - E)) <= 0.011 && Math.abs(hi - (m + E)) <= 0.011 ? ok : `interval ${lo},${hi} vs ${m - E},${m + E}`;
};
V["co.propTest"] = (p) => {
  const d = p.data, se = Math.sqrt(d.p0 * (1 - d.p0) / d.n), z = (d.x / d.n - d.p0) / se, z2 = Math.round(z * 100) / 100;
  if (d.mode === "se") return expectNum(p.a, se, "SE");
  if (d.mode === "z") return expectNum(p.a, z, "z");
  if (d.mode === "p1") return expectNum(p.a, d.side === ">" ? 1 - Phi(z2) : Phi(z2), "one-sided p");
  const p2 = 2 * (1 - Phi(Math.abs(z2)));
  if (d.mode === "p2") return expectNum(p.a, p2, "two-sided p");
  if (Math.abs(p2 - d.alpha) < 0.002) return "p-value too close to alpha";
  return choiceText(p).startsWith(p2 < d.alpha ? "Reject" : "Fail to reject") ? ok : "decision";
};
const CRIT = new Map();
V["co.chiSquare"] = (p) => {
  const d = p.data, E = d.props.map((q) => d.n * q);
  if (Math.abs(d.O.reduce((a, b) => a + b, 0) - d.n) > 0 || d.O.some((o) => o < 0)) return "observed counts do not total n";
  if (E.some((e) => Math.abs(e - Math.round(e)) > 1e-9)) return "non-integer expected count";
  const chi = d.O.reduce((s, o, i) => s + (o - E[i]) ** 2 / E[i], 0);
  if (d.mode === "E") return expectNum(p.a, E[d.i], "expected");
  if (d.mode === "part") return expectNum(p.a, (d.O[d.i] - E[d.i]) ** 2 / E[d.i], "contribution");
  if (d.mode === "chi") return expectNum(p.a, chi, "chi-square");
  const k = d.O.length; if (!CRIT.has(k)) CRIT.set(k, bisect((x) => chi2Upper(x, k - 1) - 0.05, 0.01, 40, 50)); const crit = CRIT.get(k);
  if (Math.abs(chi - crit) < 0.01) return "statistic at the critical value";
  return choiceText(p).startsWith(chi > crit ? "Reject" : "Do not reject") ? ok : "decision";
};
const stats2 = (P) => { const n = P.length, mx = P.reduce((s, q) => s + q[0], 0) / n, my = P.reduce((s, q) => s + q[1], 0) / n; let sxy = 0, sxx = 0, syy = 0; for (const [x, y] of P) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; } return { mx, my, sxy, sxx, syy }; };
V["co.correlation"] = (p) => { const s = stats2(p.data.pts), r = s.sxy / Math.sqrt(s.sxx * s.syy); return expectNum(p.a, p.data.ask === "r" ? r : r * r, "correlation"); };
V["co.residuals"] = (p) => {
  const d = p.data;
  if (d.mode === "one") return expectNum(p.a, d.y - (d.a + d.b * d.x), "residual", 1e-9);
  if (d.mode === "sum0") return expectNum(p.a, -d.resid.reduce((a, b) => a + b, 0), "last residual", 1e-9);
  if (d.mode === "sse") return expectNum(p.a, d.pts.reduce((s, [x, y]) => s + (y - (d.a + d.b * x)) ** 2, 0), "SSE", 1e-9);
  // least squares by minimising SSE directly (normal equations solved numerically)
  const P = d.pts, n = P.length, Sx = P.reduce((s, q) => s + q[0], 0), Sy = P.reduce((s, q) => s + q[1], 0), Sxx = P.reduce((s, q) => s + q[0] ** 2, 0), Sxy = P.reduce((s, q) => s + q[0] * q[1], 0);
  const b = (n * Sxy - Sx * Sy) / (n * Sxx - Sx * Sx), a = (Sy - b * Sx) / n;
  return expectNum(p.a, P[d.i][1] - (a + b * P[d.i][0]), "LSRL residual");
};
const pois = (lam, k) => { let t = Math.exp(-lam); for (let j = 1; j <= k; j++) t *= lam / j; return t; };
V["co.poisson"] = (p) => {
  const { lam, k, mode } = p.data; let v = 0;
  if (mode === "eq") v = pois(lam, k); else if (mode === "le") for (let j = 0; j <= k; j++) v += pois(lam, j); else { v = 1; for (let j = 0; j < k; j++) v -= pois(lam, j); }
  return expectNum(p.a, v, "poisson");
};
V["co.rvVariance"] = (p) => {
  const d = p.data;
  if (d.mode === "binom") { // brute force over the binomial pmf
    let m = 0, m2 = 0; for (let x = 0; x <= d.n; x++) { let lc = 0; for (let j = 1; j <= x; j++) lc += Math.log(d.n - x + j) - Math.log(j); const w = Math.exp(lc + x * Math.log(d.p) + (d.n - x) * Math.log(1 - d.p)); m += x * w; m2 += x * x * w; }
    return expectNum(p.a, d.askVar ? m2 - m * m : m, "binomial", 1e-7);
  }
  if (Math.abs(d.ps.reduce((a, b) => a + b, 0) - 1) > 1e-9) return "probabilities do not sum to 1";
  const m = d.xs.reduce((s, x, i) => s + x * d.ps[i], 0), v = d.xs.reduce((s, x, i) => s + (x - m) ** 2 * d.ps[i], 0);
  if (d.mode === "E") return expectNum(p.a, m, "E", 1e-10);
  if (d.mode === "V") return expectNum(p.a, v, "Var", 1e-10);
  if (d.mode === "SD") return expectNum(p.a, Math.sqrt(v), "SD");
  const ys = d.xs.map((x) => d.a * x + d.b), my = ys.reduce((s, y, i) => s + y * d.ps[i], 0);
  return expectNum(p.a, ys.reduce((s, y, i) => s + (y - my) ** 2 * d.ps[i], 0), "Var(aX+b)", 1e-10);
};

// ---- Discrete maths
function* perms(arr) { if (arr.length <= 1) { yield arr.slice(); return; } for (let i = 0; i < arr.length; i++) { const rest = [...arr.slice(0, i), ...arr.slice(i + 1)]; for (const p of perms(rest)) yield [arr[i], ...p]; } }
const adjacent = (p, a, b, circ) => { const i = p.indexOf(a), j = p.indexOf(b), n = p.length; return Math.abs(i - j) === 1 || (circ && Math.abs(i - j) === n - 1); };
function combos(n, k) { const out = []; const rec = (s, c) => { if (c.length === k) { out.push(c.slice()); return; } for (let i = s; i < n; i++) { c.push(i); rec(i + 1, c); c.pop(); } }; rec(0, []); return out; }
V["co.countRestrict"] = (p) => {
  const d = p.data; let cnt = 0;
  if (d.kind === "together" || d.kind === "apart") { for (const q of perms([...Array(d.n).keys()])) if (adjacent(q, 0, 1, false) === (d.kind === "together")) cnt++; }
  else if (d.kind === "atleast") { for (const c of combos(d.m + d.w, d.k)) if (c.some((i) => i >= d.m)) cnt++; }
  else if (d.kind === "circle" || d.kind === "circlePair") { // canonical form: rotate so person 0 is first
    const seen = new Set(); for (const q of perms([...Array(d.n).keys()])) { const i = q.indexOf(0); const rot = [...q.slice(i), ...q.slice(0, i)].join(","); if (d.kind === "circlePair" && !adjacent(q, 0, 1, true)) continue; seen.add(rot); } cnt = seen.size;
  } else { const seen = new Set(); for (const q of perms(d.word.split(""))) seen.add(q.join("")); cnt = seen.size; }
  return expectNum(p.a, cnt, "count " + d.kind);
};
V["co.inclExcl"] = (p) => { const { N: N0, divs, none } = p.data; let c = 0; for (let x = 1; x <= N0; x++) { const any = divs.some((d) => x % d === 0); if (any !== none) c++; } return expectNum(p.a, c, "divisibility count"); };
V["co.starsBars"] = (p) => {
  const { k, n, lo, hi } = p.data; let c = 0;
  const rec = (i, left) => { if (i === k - 1) { if (left >= lo[i] && (!hi || hi[i] == null || left <= hi[i])) c++; return; } for (let x = lo[i]; x <= left; x++) { if (hi && hi[i] != null && x > hi[i]) break; rec(i + 1, left - x); } };
  rec(0, n); return expectNum(p.a, c, "solutions");
};
V["co.recurrence2"] = (p) => {
  const d = p.data; const seq = [d.a0];
  if (d.kind === "first") for (let i = 1; i <= 9; i++) seq.push(d.c * seq[i - 1] + d.d);
  else { seq.push(d.a1); for (let i = 2; i <= 9; i++) seq.push(d.p * seq[i - 1] + d.q * seq[i - 2]); }
  if (d.kind === "term") return expectNum(p.a, seq[d.k], "term");
  const A = fn1(p.a.value, "n"); for (let i = 0; i <= 9; i++) if (!close(A(i), seq[i], 1e-9)) return `closed form fails at n=${i}`;
  return ok;
};
V["co.setOps"] = (p) => {
  const { n, A, B, C, key } = p.data, inA = (x) => A.includes(x), inB = (x) => B.includes(x), inC = (x) => C.includes(x);
  const pred = { union: (x) => inA(x) || inB(x), inter: (x) => inA(x) && inB(x), diff: (x) => inA(x) && !inB(x), comp: (x) => !inA(x), sym: (x) => inA(x) !== inB(x), cu: (x) => !(inA(x) || inB(x)), cdiff: (x) => !inA(x) && inB(x), abc: (x) => (inA(x) || inB(x)) && !inC(x), abc2: (x) => (inA(x) !== inB(x)) && inC(x), abc3: (x) => inA(x) && !(inB(x) || inC(x)) }[key];
  const want = []; for (let x = 1; x <= n; x++) if (pred(x)) want.push(x);
  const got = tupNums(p.a).sort((a, b) => a - b); return JSON.stringify(got) === JSON.stringify(want) ? ok : `${got} vs ${want}`;
};
V["co.relations"] = (p) => {
  const d = p.data;
  if (d.kind === "class") { const want = []; for (let x = 1; x <= d.N; x++) if ((x - d.a) % d.m === 0) want.push(x); return JSON.stringify(tupNums(p.a).sort((a, b) => a - b)) === JSON.stringify(want) ? ok : "class"; }
  if (d.kind === "count") { const pw = d.f === "sq" ? 2 : 3; const vals = new Set(); for (let x = 0; x < d.m; x++) vals.add(powmod(x, pw, d.m)); return expectNum(p.a, vals.size, "classes"); }
  const S = d.S, R = new Set(d.R.map(([a, b]) => a + "," + b)), has = (a, b) => R.has(a + "," + b);
  const props = { refl: S.every((a) => has(a, a)), sym: S.every((a) => S.every((b) => !has(a, b) || has(b, a))), anti: S.every((a) => S.every((b) => a === b || !(has(a, b) && has(b, a)))), trans: S.every((a) => S.every((b) => S.every((c) => !(has(a, b) && has(b, c)) || has(a, c)))) };
  const tr = Object.keys(props).filter((k) => props[k]);
  if (tr.length !== 1) return `true properties: ${tr}`;
  return d.keys[p.a.index] === tr[0] ? ok : `marked ${d.keys[p.a.index]} vs ${tr[0]}`;
};
V["co.functionsProps"] = (p) => {
  const d = p.data; let kind;
  if (d.f && typeof d.f === "string") { // Z -> Z formula: test on a window
    const f = fn1(d.f, "n"), seen = new Map(); let inj = true; for (let n = -300; n <= 300; n++) { const v = f(n); if (seen.has(v)) inj = false; seen.set(v, n); }
    let sur = true; for (let m = -40; m <= 40; m++) if (!seen.has(m)) sur = false;
    kind = inj && sur ? "bij" : inj ? "inj" : sur ? "sur" : "none";
  } else { const img = new Set(d.f); const inj = img.size === d.A.length, sur = img.size === d.B.length; kind = inj && sur ? "bij" : inj ? "inj" : sur ? "sur" : "none"; }
  return d.keys[p.a.index] === kind ? ok : `marked ${d.keys[p.a.index]} vs ${kind}`;
};
function spanningTrees(n, edges) { let c = 0; for (const sub of combos(edges.length, n - 1)) { const par = [...Array(n).keys()]; const find = (x) => (par[x] === x ? x : (par[x] = find(par[x]))); let okT = true; for (const i of sub) { const [a, b] = edges[i]; const ra = find(a), rb = find(b); if (ra === rb) { okT = false; break; } par[ra] = rb; } if (okT) c++; } return c; }
V["co.graphTrees"] = (p) => {
  const d = p.data;
  const Kn = (n) => { const e = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) e.push([i, j]); return e; };
  if (d.kind === "tree") return expectNum(p.a, d.n - 1, "tree edges");
  if (d.kind === "forest") return expectNum(p.a, d.n - d.c, "forest edges");
  if (d.kind === "Kn") return expectNum(p.a, Kn(d.n).length, "Kn edges");
  if (d.kind === "Kmn") { let c = 0; for (let i = 0; i < d.m; i++) for (let j = 0; j < d.n; j++) c++; return expectNum(p.a, c, "Kmn edges"); }
  if (d.kind === "leaves") { // build a tree with these degrees plus L leaves via a Prufer sequence, and check it is a tree
    const L = nv(p.a), deg = [...d.degs, ...Array(L).fill(1)], n = deg.length; const pr = []; deg.forEach((g, v) => { for (let t = 0; t < g - 1; t++) pr.push(v); });
    if (pr.length !== n - 2) return "degree sequence is not a tree";
    const dg = deg.slice(); const edges = []; for (const v of pr) { const leaf = dg.findIndex((x) => x === 1); edges.push([leaf, v]); dg[leaf]--; dg[v]--; } const rest = dg.map((x, i) => (x === 1 ? i : -1)).filter((i) => i >= 0); edges.push(rest);
    return edges.length === n - 1 && spanningTrees(n, edges) === 1 ? ok : "not a tree";
  }
  if (d.kind === "cayley") return expectNum(p.a, spanningTrees(d.n, Kn(d.n)), "spanning trees of Kn");
  if (d.kind === "cycle") return expectNum(p.a, spanningTrees(d.n, [...Array(d.n).keys()].map((i) => [i, (i + 1) % d.n])), "spanning trees of Cn");
  return expectNum(p.a, spanningTrees(d.n, d.edges), "spanning trees");
};
V["co.chromatic"] = (p) => {
  const { n, edges } = p.data;
  for (let k = 1; k <= n; k++) { const col = Array(n).fill(0); let found = false; const total = k ** n;
    for (let code = 0; code < total && !found; code++) { let c = code; for (let i = 0; i < n; i++) { col[i] = c % k; c = Math.floor(c / k); } if (edges.every(([a, b]) => col[a] !== col[b])) found = true; }
    if (found) return expectNum(p.a, k, "chromatic number"); }
  return "no colouring";
};
const LG = { 1: () => 0, logn: (n) => Math.log(Math.log(n)), sqrtn: (n) => 0.5 * Math.log(n), n: (n) => Math.log(n), nlogn: (n) => Math.log(n) + Math.log(Math.log(n)), n2: (n) => 2 * Math.log(n), n3: (n) => 3 * Math.log(n), "2n": (n) => n * Math.LN2, nfact: (n) => lnGamma(n + 1) };
V["co.bigO"] = (p) => {
  // order by log-growth; the ratio of neighbouring classes must keep growing with n (so constants cannot matter)
  const d = p.data, list = d.terms || d.fns, sorted = [...list].sort((a, b) => LG[a](1e6) - LG[b](1e6));
  for (let i = 1; i < sorted.length; i++) { const gap = (n) => LG[sorted[i]](n) - LG[sorted[i - 1]](n); if (!(gap(1e8) > gap(1e5) && gap(1e5) > 0)) return "growth classes not separated"; }
  const want = d.fastest === false ? sorted[0] : sorted[sorted.length - 1];
  return d.keys[p.a.index] === want ? ok : `marked ${d.keys[p.a.index]} vs ${want}`;
};
function evalF(f, M, env) {
  if (f.q) { const vals = M.D.map((x) => evalF(f.b, M, { ...env, [f.v]: x })); return f.q === "A" ? vals.every(Boolean) : vals.some(Boolean); }
  if (f.p) return M[f.p](...f.args.map((a) => env[a]));
  if (f.op === "not") return !evalF(f.a, M, env);
  const a = evalF(f.a, M, env), b = evalF(f.b, M, env);
  return f.op === "and" ? a && b : f.op === "or" ? a || b : !a || b;
}
V["co.quantNeg"] = (p) => {
  const d = p.data, r = makeRng("models:" + d.idx); const differs = d.bad.map(() => false);
  for (let t = 0; t < 400; t++) {
    const n = r.int(1, 3), D = [...Array(n).keys()]; const Pt = D.map(() => r.chance()), Qt = D.map(() => r.chance()), Rt = D.map(() => D.map(() => r.chance()));
    const M = { D, P: (x) => Pt[x], Q: (x) => Qt[x], R: (x, y) => Rt[x][y] };
    const neg = !evalF(d.s, M, {});
    if (evalF(d.ok, M, {}) !== neg) return "correct option is not equivalent to the negation";
    d.bad.forEach((b, i) => { if (evalF(b, M, {}) !== neg) differs[i] = true; });
  }
  if (!differs.every(Boolean)) return "a distractor is also equivalent";
  return d.keys[p.a.index] === "ok" ? ok : "marked option";
};

// ---- Number theory
V["co.extEuclid"] = (p) => { const { a, b } = p.data, g = igcd(a, b), [x, y] = tupNums(p.a); return a * x + b * y === g && x >= 0 && x < b / g ? ok : `${a}*${x} + ${b}*${y} != ${g} or x out of range`; };
V["co.rsa"] = (p) => {
  const d = p.data;
  if (d.mode === "phi") { let c = 0; const n = d.p * d.q; for (let k = 1; k <= n; k++) if (igcd(k, n) === 1) c++; return expectNum(p.a, c, "phi"); }
  const phi = (d.p - 1) * (d.q - 1);
  if (d.mode === "d") { const dd = nv(p.a); return (d.e * dd) % phi === 1 && dd > 0 && dd < phi ? ok : "e*d != 1 mod phi"; }
  if (d.mode === "enc") return expectNum(p.a, powmod(d.m, d.e, d.n), "ciphertext");
  if (d.mode === "dec") { const m = nv(p.a); return powmod(d.c, d.d, d.n) === m ? ok : "decryption"; }
  // full: find the message by brute force over all m with m^e = c (mod n)
  const n = d.p * d.q, sols = []; for (let m = 0; m < n; m++) if (powmod(m, d.e, n) === d.c) sols.push(m);
  return sols.length === 1 && sols[0] === nv(p.a) ? ok : `messages ${sols}`;
};
V["co.crt"] = (p) => { const { ms, as } = p.data; let x = 1; while (!ms.every((m, i) => x % m === as[i])) x++; return expectNum(p.a, x, "CRT"); };
V["co.fermatPow"] = (p) => expectNum(p.a, powmod(p.data.a, p.data.k, p.data.m), "power mod");

/* ---------------------------------------------------------------- tests */
const BAD = /NaN|undefined|Infinity|\[object|\$\{/;
const genSkills = SKILLS.filter((s) => s.gen !== "co.vocab");

test("college module shape: >= 45 college skills, all generators verified and used", () => {
  const college = SKILLS.filter((s) => s.grade === "college" && s.gen !== "co.vocab");
  assert.ok(college.length >= 45, `only ${college.length} college skills`);
  const ids = new Set(); for (const s of SKILLS) { assert.ok(!ids.has(s.id), "duplicate id " + s.id); ids.add(s.id); assert.ok(GENERATORS[s.gen], "missing generator " + s.gen); assert.ok(SUBJECTS.some((x) => x.id === s.subject), "bad subject " + s.subject); assert.ok(GRADES.some((g) => g.id === s.grade), "bad grade " + s.grade); assert.ok(s.gen.startsWith("co."), "prefix " + s.gen); }
  for (const g of Object.keys(GENERATORS)) if (g !== "co.vocab") assert.ok(V[g], "no independent verifier for " + g);
  for (const g of Object.keys(GENERATORS)) assert.ok(SKILLS.some((s) => s.gen === g), "unused generator " + g);
  // registered in the maths subject
  for (const s of SKILLS) assert.ok(ALL_MATH_SKILLS.some((x) => x.id === s.id), "not registered: " + s.id);
  assert.ok(ALL_MATH_GENS["co.vocab"], "co.vocab not registered");
});

for (const s of genSkills) {
  test(`${s.gen} [${s.id}]: answers recomputed from data, ${SEEDS} seeds x 5 levels`, () => {
    const g = GENERATORS[s.gen]; const errs = []; const lens = [0, 0, 0, 0, 0, 0]; const sigs = [null, new Set(), new Set(), new Set(), new Set(), new Set()];
    const lesson = typeof g.lesson === "function" ? g.lesson(s.params || {}) : g.lesson;
    assert.ok(typeof lesson === "string" && lesson.split("\n\n").length >= 2 && lesson.length > 200, "lesson too short");
    assert.ok(!BAD.test(lesson), "bad text in lesson");
    for (let lv = 1; lv <= 5; lv++) for (let seed = 1; seed <= SEEDS && errs.length < 6; seed++) {
      const p = g.gen(makeRng(`${s.id}|${lv}|${seed}`), lv, s.params || {});
      const where = `L${lv} seed ${seed}`;
      const txt = [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || [])].join(" \n ");
      if (BAD.test(txt)) { errs.push(`${where}: bad text "${txt.match(BAD)[0]}" in ${txt.slice(0, 160)}`); continue; }
      if (!p.data || !p.hints?.length || !p.steps?.length) { errs.push(`${where}: missing data/hints/steps`); continue; }
      if (p.choices) {
        if (p.a.kind !== "choice" || !(p.a.index >= 0 && p.a.index < p.choices.length)) { errs.push(`${where}: bad choice index`); continue; }
        if (new Set(p.choices).size !== p.choices.length) { errs.push(`${where}: duplicate choices ${p.choices.join(" | ")}`); continue; }
        if (p.choices.length < 2) { errs.push(`${where}: too few choices`); continue; }
      }
      const inp = answerToInput(p.a), res = check(inp, p.a, p);
      if (!res.ok) { errs.push(`${where}: own answer rejected (${JSON.stringify(inp)}) ${res.msg || ""}`); continue; }
      const shown = formatAnswer(p.a); if (BAD.test(shown)) { errs.push(`${where}: formatted answer ${shown}`); continue; }
      let e; try { e = V[s.gen](p, lv); } catch (err) { e = "verifier threw: " + err.message; }
      if (e) { errs.push(`${where}: ${e} :: data ${JSON.stringify(p.data).slice(0, 220)}`); continue; }
      lens[lv] += p.q.length + p.steps.join(" ").length;
      sigs[lv].add(JSON.stringify(p.data).replace(/-?\d+(\.\d+)?/g, "#").slice(0, 60));
    }
    assert.deepEqual(errs, [], errs.join("\n"));
    // difficulty grows: the later levels carry more working (longer statement + solution) or a new kind of problem
    const early = (lens[1] + lens[2]) / 2, late = (lens[4] + lens[5]) / 2;
    const newKinds = [...sigs[5]].some((x) => !sigs[1].has(x)) || [...sigs[4]].some((x) => !sigs[1].has(x));
    assert.ok(late > early * 1.02 || newKinds, `difficulty does not grow (early ${early}, late ${late})`);
  });
}

test("vocab skills: one per grade band, built on the maths glossary", () => {
  const voc = SKILLS.filter((s) => s.gen === "co.vocab");
  assert.equal(voc.length, 8);
  const bands = voc.map((s) => `${s.params.from}-${s.params.to}`);
  assert.deepEqual(bands, ["prek-k", "1-2", "3-4", "5-6", "7-8", "9-10", "11-12", "college-college"]);
  for (const s of voc) for (let lv = 1; lv <= 5; lv++) for (let seed = 1; seed <= 40; seed++) {
    const p = GENERATORS["co.vocab"].gen(makeRng(`${s.id}|${lv}|${seed}`), lv, s.params);
    assert.equal(new Set(p.choices).size, p.choices.length, "duplicate vocab choices");
    assert.ok(check(answerToInput(p.a), p.a, p).ok);
    const t = GLOSSARY.find((g) => g.term === p.data.term); assert.ok(t, "term from glossary");
  }
});

test("maths glossary: >= 200 original terms, valid strands, no problems", () => {
  assert.ok(GLOSSARY.length >= 200, `only ${GLOSSARY.length} terms`);
  assert.deepEqual(glossaryProblems(GLOSSARY, SUBJECTS.map((s) => s.id)), []);
  for (const t of GLOSSARY) assert.ok(t.cat && SUBJECTS.some((s) => s.id === t.cat), "cat for " + t.term);
  const grades = new Set(GLOSSARY.map((t) => t.grade));
  for (const g of ["prek", "k", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "college"]) assert.ok(grades.has(g), "no terms for grade " + g);
});

test("own evaluator sanity", () => {
  assert.equal(ev("-2^2"), -4);
  assert.equal(ev("2*x^3+-1", { x: 2 }), 15);
  assert.ok(close(ev("exp(-1)*(1+1*(x-(-1))^1)", { x: 0 }), 2 / Math.E));
  assert.ok(close(Phi(1.96), 0.975, 1e-4));
  assert.ok(close(tStar(0.95, 10), 2.228, 1e-3));
  assert.ok(close(bisect((x) => chi2Upper(x, 2) - 0.05, 0.01, 40, 50), 5.991, 1e-3));
});
