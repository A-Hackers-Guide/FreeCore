// Tests for gen/advanced.js (precalculus/trig "pc." and calculus "c.").
// Every answer is recomputed independently from problem.data using numerics:
// central differences, Simpson's rule, numeric limits, root scans, coordinate
// geometry, complex Cauchy integrals for Taylor coefficients, etc.
import test from "node:test";
import assert from "node:assert/strict";
import { GENERATORS, SKILLS } from "../gen/advanced.js";
import { makeRng } from "../engine/rng.js";
import { GRADES, SUBJECTS } from "../engine/contract.js";

const SEEDS = 200;
const LEVELS = [1, 2, 3, 4, 5];

/* ------------------------------------------------ tiny expression evaluator */
const FUNCS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x), cot: (x) => Math.cos(x) / Math.sin(x),
  asin: Math.asin, acos: Math.acos, atan: Math.atan, arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan,
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, ln: Math.log, exp: Math.exp,
  log: (a, b) => (b === undefined ? Math.log10(a) : Math.log(b) / Math.log(a)), root: (n, x) => Math.pow(x, 1 / n),
};
function tokenize(s) {
  const out = [];
  const re = /\s*(\d+\.?\d*|\.\d+|[A-Za-z]+|[-+*/^(),])/y;
  let m;
  while (re.lastIndex < s.length) {
    const at = re.lastIndex;
    m = re.exec(s);
    if (!m) { if (/^\s*$/.test(s.slice(at))) break; throw new Error(`bad token in "${s}" at ${at}`); }
    const t = m[1];
    out.push(/^[\d.]/.test(t) ? { k: "num", v: parseFloat(t) } : /^[A-Za-z]/.test(t) ? { k: "id", v: t } : { k: "op", v: t });
  }
  return out;
}
const CACHE = new Map();
function compile(src) {
  if (CACHE.has(src)) return CACHE.get(src);
  const T = tokenize(src);
  let i = 0;
  const peek = () => T[i];
  const isOp = (v) => T[i] && T[i].k === "op" && T[i].v === v;
  const startsPrimary = () => T[i] && (T[i].k === "num" || T[i].k === "id" || (T[i].k === "op" && T[i].v === "("));
  function expr() {
    let a = term();
    while (isOp("+") || isOp("-")) { const op = T[i++].v, A = a, B = term(); a = op === "+" ? (s) => A(s) + B(s) : (s) => A(s) - B(s); }
    return a;
  }
  function term() {
    let a = unary();
    for (;;) {
      if (isOp("*") || isOp("/")) { const op = T[i++].v, A = a, B = unary(); a = op === "*" ? (s) => A(s) * B(s) : (s) => A(s) / B(s); }
      else if (startsPrimary()) { const A = a, B = power(); a = (s) => A(s) * B(s); }
      else return a;
    }
  }
  function unary() {
    if (isOp("-")) { i++; const A = unary(); return (s) => -A(s); }
    if (isOp("+")) { i++; return unary(); }
    return power();
  }
  function power() {
    const b = primary();
    if (isOp("^")) { i++; const E = unary(); return (s) => Math.pow(b(s), E(s)); }
    return b;
  }
  function primary() {
    const t = T[i++];
    if (!t) throw new Error(`unexpected end in "${src}"`);
    if (t.k === "num") { const v = t.v; return () => v; }
    if (t.k === "op" && t.v === "(") { const a = expr(); if (!isOp(")")) throw new Error(`missing ) in "${src}"`); i++; return a; }
    if (t.k === "id") {
      if (isOp("(") && FUNCS[t.v]) {
        i++;
        const args = [expr()];
        while (isOp(",")) { i++; args.push(expr()); }
        if (!isOp(")")) throw new Error(`missing ) after args in "${src}"`);
        i++;
        const fn = FUNCS[t.v];
        if (args.length === 1) { const A = args[0]; return (s) => fn(A(s)); }
        const [A, B] = args; return (s) => fn(A(s), B(s));
      }
      if (t.v === "pi") return () => Math.PI;
      if (t.v === "e") return () => Math.E;
      const name = t.v;
      return (s) => { if (!(name in s)) throw new Error(`unknown variable ${name} in "${src}"`); return s[name]; };
    }
    throw new Error(`unexpected ${t.v} in "${src}"`);
  }
  const f = expr();
  if (i !== T.length) throw new Error(`trailing tokens in "${src}"`);
  CACHE.set(src, f);
  return f;
}
const ev = (src, scope = {}) => compile(String(src))(scope);
const fx = (src, v = "x") => { const c = compile(String(src)); return (x) => c({ [v]: x }); };
// equation "lhs=rhs" -> G(scope) = lhs - rhs
const eqG = (src) => { const [l, r] = String(src).split("="); const L = compile(l), R = compile(r); return (s) => L(s) - R(s); };

/* --------------------------------------------------------------- numerics */
const D1 = (f, x) => { const h = 1e-5 * Math.max(1, Math.abs(x)); return (f(x + h) - f(x - h)) / (2 * h); };
const D2 = (f, x) => { const h = 1e-3 * Math.max(1, Math.abs(x)); return (f(x + h) - 2 * f(x) + f(x - h)) / (h * h); };
const D3 = (f, x) => { const h = 1e-2; return (f(x + 2 * h) - 2 * f(x + h) + 2 * f(x - h) - f(x - 2 * h)) / (2 * h ** 3); };
// Simpson after the substitution x = a + (b - a)(3t^2 - 2t^3): the Jacobian vanishes at both ends, which
// tames endpoint behaviour such as sqrt(x) at 0 (the end samples have weight 0 and are skipped).
function simpson(f, a, b, n = 2000) { const h = 1 / n; let s = 0; for (let i = 1; i < n; i++) { const t = i * h, x = a + (b - a) * (3 * t * t - 2 * t ** 3); s += f(x) * (b - a) * 6 * t * (1 - t) * (i % 2 ? 4 : 2); } return (s * h) / 3; }
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * (1 + Math.abs(b));
function ansVal(a) {
  if (a.kind === "num") return a.value;
  if (a.kind === "frac") return a.n / a.d;
  if (a.kind === "expr") { assert.ok(a.noVars, "expected a constant expr"); return ev(a.value); }
  if (a.kind === "ineq") return typeof a.value === "object" ? a.value.n / a.value.d : a.value;
  throw new Error("no numeric value for kind " + a.kind);
}
const tolOf = (a) => (a.tol || 0) + 1e-9;
function assertRounded(a, exact, msg) { assert.equal(a.kind, "num", msg); assert.ok(Math.abs(a.value - exact) <= tolOf(a) + 1e-9, `${msg}: ${a.value} vs exact ${exact}`); }
function assertVal(a, exact, msg, tol = 1e-7) { const v = ansVal(a); assert.ok(near(v, exact, tol), `${msg}: answer ${v} expected ${exact}`); }
const rad = (d) => (d * Math.PI) / 180, deg = (x) => (x * 180) / Math.PI;
const mod = (x, m) => ((x % m) + m) % m;
// numeric two-sided limit
function lim2(f, a, h = 1e-6) { return [f(a - h), f(a + h)]; }
function scanRoots(f, lo, hi, N) { // roots of f via local minima of |f|
  const xs = [], vs = [];
  for (let i = 0; i <= N; i++) { const x = lo + ((hi - lo) * i) / N; xs.push(x); vs.push(Math.abs(f(x))); }
  const roots = [];
  for (let i = 1; i < N; i++) {
    if (!(vs[i] <= vs[i - 1] && vs[i] <= vs[i + 1]) || !(vs[i] < 0.05)) continue;
    let a = xs[i - 1], b = xs[i + 1];
    for (let k = 0; k < 80; k++) { const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3; if (Math.abs(f(m1)) < Math.abs(f(m2))) b = m2; else a = m1; }
    const x = (a + b) / 2;
    if (Math.abs(f(x)) < 1e-7 && !roots.some((r) => Math.abs(r - x) < 1e-6)) roots.push(x);
  }
  return roots;
}
function signChanges(g, lo, hi, N) { // x where g changes sign (refined by bisection), skipping non-finite
  const out = [];
  let px = lo, pv = g(lo);
  for (let i = 1; i <= N; i++) {
    const x = lo + ((hi - lo) * i) / N, v = g(x);
    if (Number.isFinite(v) && Number.isFinite(pv) && Math.abs(v) > 1e-9 && Math.abs(pv) > 1e-9 && Math.sign(v) !== Math.sign(pv)) {
      let a = px, b = x;
      for (let k = 0; k < 60; k++) { const m = (a + b) / 2; if (Math.sign(g(m)) === Math.sign(g(a))) a = m; else b = m; }
      out.push({ x: (a + b) / 2, from: Math.sign(pv), to: Math.sign(v) });
    }
    if (Number.isFinite(v) && Math.abs(v) > 1e-9) { px = x; pv = v; }
  }
  return out;
}
const sortNum = (arr) => arr.slice().sort((a, b) => a - b);
function assertSetMatches(items, expected, msg, tol = 1e-5) {
  const got = sortNum(items.map(ansVal)), exp = sortNum(expected);
  assert.equal(got.length, exp.length, `${msg}: got ${JSON.stringify(got)} expected ${JSON.stringify(exp)}`);
  got.forEach((g, i) => assert.ok(Math.abs(g - exp[i]) < tol * (1 + Math.abs(exp[i])), `${msg}: ${JSON.stringify(got)} vs ${JSON.stringify(exp)}`));
}
const XS = [0.37, 0.61, 0.83, 1.07, 1.29];
function assertDerivExpr(ansExpr, fSrc, msg, order = 1, xs = XS) {
  const f = fx(fSrc), g = fx(ansExpr);
  const Dn = order === 1 ? D1 : order === 2 ? D2 : D3;
  for (const x of xs) {
    const want = Dn(f, x), got = g(x);
    if (!Number.isFinite(want) || Math.abs(want) > 1e6) continue;
    assert.ok(Math.abs(got - want) <= 2e-4 * (1 + Math.abs(want)), `${msg}: at x=${x} answer ${got}, numeric derivative ${want} (f=${fSrc}, ans=${ansExpr})`);
  }
}
// conic analysis from G(x, y) = A x^2 + C y^2 + D x + E y + F
function conic(eqSrc) {
  const G = compile(eqSrc), g = (x, y) => G({ x, y });
  const F0 = g(0, 0), A = (g(1, 0) + g(-1, 0)) / 2 - F0, D = (g(1, 0) - g(-1, 0)) / 2, C = (g(0, 1) + g(0, -1)) / 2 - F0, E = (g(0, 1) - g(0, -1)) / 2;
  const B = g(1, 1) - A - C - D - E - F0;
  assert.ok(Math.abs(B) < 1e-9, "no xy term");
  return { A, C, D, E, F: F0, g };
}

/* ------------------------------------------------------------ verifiers */
const V = {};
V["pc.degRad"] = (p, d) => { if (d.dir === "d2r") assertVal(p.a, rad(d.deg), "deg->rad"); else assert.equal(p.a.value, d.deg); };
V["pc.coterminal"] = (p, d) => {
  const v = d.unit === "rad" ? deg(ansVal(p.a)) : p.a.value;
  assert.ok(v >= -1e-9 && v < 360 - 1e-9, "in range");
  assert.ok(Math.abs(mod(v - d.deg + 1e-7, 360) - 1e-7) < 1e-6, `coterminal ${v} ${d.deg}`);
};
V["pc.refAngle"] = (p, d) => { const want = deg(Math.acos(Math.abs(Math.cos(rad(d.deg))))); const v = d.unit === "rad" ? deg(ansVal(p.a)) : p.a.value; assert.ok(Math.abs(v - want) < 1e-6, `ref ${v} vs ${want}`); };
V["pc.unitCircle"] = (p, d) => assertVal(p.a, FUNCS[d.fn](rad(d.deg)), `${d.fn}(${d.deg})`, 1e-9);
V["pc.quadrantSigns"] = (p, d) => {
  if (d.form === "quad") {
    const ok = [1, 2, 3, 4].filter((q) => d.conds.every((c) => Math.sign(FUNCS[c.fn](rad(45 + 90 * (q - 1)))) === c.sign));
    assert.equal(ok.length, 1); assert.equal(d.options[p.a.index], ok[0]);
  } else {
    const ang = d.angle != null ? d.angle : 45 + 90 * (d.quad - 1);
    if (d.angle != null) assert.equal(Math.floor(mod(ang, 360) / 90) + 1, d.quad);
    const pos = d.options.filter((fn) => FUNCS[fn](rad(ang)) > 0);
    assert.equal(pos.length, 1, "exactly one positive option"); assert.equal(d.options[p.a.index], pos[0]);
  }
};
V["pc.trigGraph"] = (p, d) => {
  const f = fx(d.f);
  const P = d.Bpi ? 2 / d.B : (2 * Math.PI) / d.B;
  let mx = -Infinity, mn = Infinity;
  for (let i = 0; i <= 4000; i++) { const v = f((P * i) / 4000); mx = Math.max(mx, v); mn = Math.min(mn, v); }
  const amp = (mx - mn) / 2, mid = (mx + mn) / 2;
  if (d.ask === "amp") assert.ok(Math.abs(p.a.value - amp) < 1e-4);
  else if (d.ask === "period") {
    const Q = ansVal(p.a);
    for (const x of [0.1, 0.7, 1.3, 2.9]) assert.ok(Math.abs(f(x + Q) - f(x)) < 1e-7, "periodic");
    assert.ok([0.1, 0.7, 1.3, 2.9].some((x) => Math.abs(f(x + Q / 2) - f(x)) > 1e-3), "not half the period");
  } else if (d.ask === "phase") {
    const c = ansVal(p.a);
    if (d.fn === "sin") { assert.ok(Math.abs(f(c) - mid) < 1e-7, "sin passes midline at C"); assert.equal(Math.sign(D1(f, c)), Math.sign(d.A), "rising/falling as A"); }
    else assert.ok(Math.abs(f(c) - (mid + d.A)) < 1e-7, "cos at C is D + A");
  } else { assert.equal(p.a.kind, "eq"); assert.ok(Math.abs(eqG(p.a.value)({ x: 0, y: mid })) < 1e-4, "midline"); }
};
V["pc.inverseTrig"] = (p, d) => { const fn = { asin: Math.asin, acos: Math.acos, atan: Math.atan }[d.inv]; const x = d.theta != null ? Math[d.inv.slice(1)](rad(d.theta)) : d.x; assertVal(p.a, fn(x), "inverse trig", 1e-9); };
V["pc.rightTri"] = (p, d) => {
  if (d.kind === "angle") {
    const s = { ...d.sides };
    if (s.hyp != null && s.opp == null) s.opp = Math.sqrt(s.hyp ** 2 - s.adj ** 2);
    if (s.hyp != null && s.adj == null) s.adj = Math.sqrt(s.hyp ** 2 - s.opp ** 2);
    assertRounded(p.a, deg(Math.atan2(s.opp, s.adj)), "angle");
  } else {
    const t = rad(d.theta); // place the angle at the origin: hypotenuse direction (cos t, sin t)
    let h; if (d.known === "hyp") h = d.kv; else if (d.known === "opp") h = d.kv / Math.sin(t); else h = d.kv / Math.cos(t);
    const pt = [h * Math.cos(t), h * Math.sin(t)];
    const sides = { hyp: Math.hypot(pt[0], pt[1]), adj: pt[0], opp: pt[1] };
    assert.ok(Math.abs(sides[d.known] - d.kv) < 1e-9);
    assertRounded(p.a, sides[d.find], "side");
  }
};
V["pc.lawSines"] = (p, d) => {
  if (d.kind === "ssa") {
    const Cx = d.b * Math.cos(rad(d.A)), Cy = d.b * Math.sin(rad(d.A));
    const Bx = Cx + Math.sqrt(d.a ** 2 - Cy ** 2);
    const angB = deg(Math.atan2(Cy, Bx - Cx) - Math.PI) ; // angle at B between BA (towards origin) and BC
    const v1 = [-Bx, 0], v2 = [Cx - Bx, Cy];
    const ang = deg(Math.acos((v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2))));
    void angB;
    assertRounded(p.a, ang, "SSA angle B");
  } else {
    // B at origin, C at (a, 0); A on rays from B (angle B) and from C (angle 180 - C)
    const tB = Math.tan(rad(d.B)), tC = Math.tan(rad(180 - d.C));
    const x = (-tC * d.a) / (tB - tC), y = tB * x;
    const b = Math.hypot(x - d.a, y), c = Math.hypot(x, y);
    assertRounded(p.a, d.find === "b" ? b : c, "law of sines side");
  }
};
function heronAngle(a, b, c) { // angle opposite a
  const s = (a + b + c) / 2, K = Math.sqrt(s * (s - a) * (s - b) * (s - c));
  const t = deg(Math.asin(Math.min(1, (2 * K) / (b * c))));
  return a * a > b * b + c * c ? 180 - t : t;
}
V["pc.lawCosines"] = (p, d) => {
  if (d.kind === "sss") { const S = { a: d.a, b: d.b, c: d.c }; const o = ["a", "b", "c"].filter((k) => k !== d.side); assertRounded(p.a, heronAngle(S[d.side], S[o[0]], S[o[1]]), "SSS angle"); }
  else { const A = [d.b * Math.cos(rad(d.C)), d.b * Math.sin(rad(d.C))]; assertRounded(p.a, Math.hypot(A[0] - d.a, A[1]), "SAS side"); }
};
const shoelace = (pts) => Math.abs(pts.reduce((s, [x, y], i) => { const [X, Y] = pts[(i + 1) % pts.length]; return s + x * Y - X * y; }, 0)) / 2;
V["pc.triArea"] = (p, d) => {
  if (d.kind === "sss") { const x = (d.b ** 2 + d.c ** 2 - d.a ** 2) / (2 * d.c); assertRounded(p.a, shoelace([[0, 0], [d.c, 0], [x, Math.sqrt(d.b ** 2 - x * x)]]), "SSS area"); }
  else if (d.kind === "findSide") { assertRounded(p.a, (2 * d.K) / (d.a * Math.sin(rad(d.C))), "missing side"); }
  else { const k = d.kind === "para" ? 2 : 1; assertRounded(p.a, k * shoelace([[0, 0], [d.a, 0], [d.b * Math.cos(rad(d.C)), d.b * Math.sin(rad(d.C))]]), "SAS area"); }
};
V["pc.identity"] = (p, d) => {
  const xs = [0.29, 0.73, 1.19, 2.41, 4.07];
  const s = fx(d.start);
  const match = d.options.map((o) => xs.every((x) => Math.abs(fx(o)(x) - s(x)) < 1e-8));
  assert.equal(match.filter(Boolean).length, 1, "exactly one equivalent option");
  assert.ok(match[p.a.index], "answer is the equivalent one");
};
V["pc.trigEq"] = (p, d) => {
  const f = fx(d.f);
  const roots = scanRoots(f, -0.01, 2 * Math.PI, 9000).filter((x) => x > -1e-9 && x < 2 * Math.PI - 1e-9);
  assert.equal(p.a.kind, "set");
  assertSetMatches(p.a.items, roots, `roots of ${d.f}`);
};
V["pc.sumDiff"] = (p, d) => assertVal(p.a, FUNCS[d.fn](rad(d.deg)), "sum/diff", 1e-9);
V["pc.doubleAngle"] = (p, d) => {
  const sx = d.quad === 1 || d.quad === 4 ? 1 : -1, sy = d.quad <= 2 ? 1 : -1;
  let s, c;
  if (d.given === "sin") { s = d.gv; c = sx * Math.sqrt(1 - s * s); }
  else if (d.given === "cos") { c = d.gv; s = sy * Math.sqrt(1 - c * c); }
  else { c = sx / Math.sqrt(1 + d.gv ** 2); s = d.gv * c; }
  assert.equal(Math.sign(s), sy); assert.equal(Math.sign(c), sx);
  const t = Math.atan2(s, c);
  assertVal(p.a, FUNCS[d.ask](2 * t), "double angle", 1e-9);
};
const mag = (v) => Math.hypot(...v);
V["pc.vecMag"] = (p, d) => assertVal(p.a, mag(d.v), "magnitude", 1e-9);
V["pc.vecDir"] = (p, d) => {
  if (d.kind === "comps") { assertRounded(p.a.items[0], d.m * Math.cos(rad(d.th)), "x comp"); assertRounded(p.a.items[1], d.m * Math.sin(rad(d.th)), "y comp"); }
  else assertRounded(p.a, mod(deg(Math.atan2(d.v[1], d.v[0])), 360), "direction");
};
V["pc.vecOps"] = (p, d) => { assert.equal(p.a.kind, "tuple"); p.a.items.forEach((it, i) => assert.equal(it.value, d.k * d.u[i] + d.m * d.v[i])); };
V["pc.dot"] = (p, d) => {
  if (d.kind === "comp") assert.equal(p.a.value, d.u.reduce((s, x, i) => s + x * d.v[i], 0));
  else if (d.kind === "angle") assertVal(p.a, d.mu * d.mv * Math.cos(rad(d.th)), "|u||v|cos", 1e-9);
  else { const k = ansVal(p.a); assert.ok(Math.abs(d.u[0] * k + d.u[1] * d.b) < 1e-9, "perpendicular"); }
};
V["pc.vecAngle"] = (p, d) => { const dt = d.u.reduce((s, x, i) => s + x * d.v[i], 0); assertRounded(p.a, deg(Math.acos(dt / (mag(d.u) * mag(d.v)))), "angle between"); };
V["pc.unitVec"] = (p, d) => { const m = mag(d.v); assert.equal(p.a.items.length, d.v.length); p.a.items.forEach((it, i) => assertVal(it, d.v[i] / m, "unit comp", 1e-9)); };
V["pc.polar"] = (p, d) => {
  if (d.r != null) { assertVal(p.a.items[0], d.r * Math.cos(rad(d.deg)), "x", 1e-9); assertVal(p.a.items[1], d.r * Math.sin(rad(d.deg)), "y", 1e-9); }
  else {
    const rr = ansVal(p.a.items[0]), th = ansVal(p.a.items[1]);
    assert.ok(rr > 0 && th >= -1e-9 && th < 2 * Math.PI);
    const tol = p.a.items[1].tol ? 0.02 * (1 + rr) : 1e-9;
    assert.ok(Math.abs(rr * Math.cos(th) - d.x) < tol && Math.abs(rr * Math.sin(th) - d.y) < tol, "polar point matches");
  }
};
V["pc.deMoivre"] = (p, d) => {
  let re = 1, im = 0;
  for (let i = 0; i < d.n; i++) [re, im] = [re * d.re0 - im * d.im0, re * d.im0 + im * d.re0];
  assert.equal(p.a.kind, "complex"); assert.ok(Math.abs(p.a.re - re) < 1e-6 && Math.abs(p.a.im - im) < 1e-6, `(${d.re0}+${d.im0}i)^${d.n} = ${re}+${im}i`);
};
function classify(K) {
  const z = (v) => Math.abs(v) < 1e-9;
  if (z(K.A) || z(K.C)) return "parabola";
  if (Math.abs(K.A - K.C) < 1e-9) return "circle";
  return K.A * K.C > 0 ? "ellipse" : "hyperbola";
}
V["pc.conicType"] = (p, d) => assert.equal(d.options[p.a.index], classify(conic(d.eq)));
V["pc.circle"] = (p, d) => {
  const K = conic(d.eq); assert.equal(classify(K), "circle");
  const h = -K.D / (2 * K.A), k = -K.E / (2 * K.C), r2 = h * h + k * k - K.F / K.A;
  if (d.ask === "centre") { assertVal(p.a.items[0], h, "h"); assertVal(p.a.items[1], k, "k"); }
  else assertVal(p.a, Math.sqrt(r2), "radius");
  // a point on the circle satisfies the equation
  assert.ok(Math.abs(K.g(h + Math.sqrt(r2), k)) < 1e-7);
};
V["pc.parabola"] = (p, d) => {
  const K = conic(d.eq); assert.equal(classify(K), "parabola");
  let vx, vy, fx0, fy0, dirG; // dirG(x, y) = 0 is the directrix
  if (Math.abs(K.C) < 1e-12) { // x-squared: A x^2 + D x + E y + F = 0 -> y = -(A x^2 + D x + F)/E
    const yOf = (x) => -(K.A * x * x + K.D * x + K.F) / K.E;
    vx = -K.D / (2 * K.A); vy = yOf(vx);
    const a2 = -K.A / K.E; const pp = 1 / (4 * a2);
    fx0 = vx; fy0 = vy + pp; dirG = { v: "y", c: vy - pp };
    // geometric check: points equidistant from focus and directrix
    for (const x of [vx - 2, vx + 1, vx + 3]) { const y = yOf(x); assert.ok(Math.abs(Math.hypot(x - fx0, y - fy0) - Math.abs(y - dirG.c)) < 1e-7, "focus-directrix property"); }
  } else {
    const xOf = (y) => -(K.C * y * y + K.E * y + K.F) / K.D;
    vy = -K.E / (2 * K.C); vx = xOf(vy);
    const a2 = -K.C / K.D; const pp = 1 / (4 * a2);
    fx0 = vx + pp; fy0 = vy; dirG = { v: "x", c: vx - pp };
    for (const y of [vy - 2, vy + 1, vy + 3]) { const x = xOf(y); assert.ok(Math.abs(Math.hypot(x - fx0, y - fy0) - Math.abs(x - dirG.c)) < 1e-7, "focus-directrix property"); }
  }
  if (d.ask === "vertex") { assertVal(p.a.items[0], vx, "vx"); assertVal(p.a.items[1], vy, "vy"); }
  else if (d.ask === "focus") { assertVal(p.a.items[0], fx0, "fx"); assertVal(p.a.items[1], fy0, "fy"); }
  else { const G = eqG(p.a.value); const pt = dirG.v === "y" ? { x: 3.7, y: dirG.c } : { x: dirG.c, y: 3.7 }; assert.ok(Math.abs(G(pt)) < 1e-9, "on directrix"); const off = dirG.v === "y" ? { x: 3.7, y: dirG.c + 1 } : { x: dirG.c + 1, y: 3.7 }; assert.ok(Math.abs(G(off)) > 1e-6, "directrix not degenerate"); }
};
V["pc.ellipseHyp"] = (p, d) => {
  const K = conic(d.eq); assert.equal(classify(K), d.type);
  const h = -K.D / (2 * K.A), k = -K.E / (2 * K.C), R = K.A * h * h + K.C * k * k - K.F;
  const X = R / K.A, Y = R / K.C; // denominators under (x-h)^2 and (y-k)^2
  let a, b, c, horiz;
  if (d.type === "ellipse") { horiz = X > Y; a = Math.sqrt(Math.max(X, Y)); b = Math.sqrt(Math.min(X, Y)); c = Math.sqrt(a * a - b * b); }
  else { horiz = X > 0; a = Math.sqrt(horiz ? X : Y); b = Math.sqrt(horiz ? -Y : -X); c = Math.sqrt(a * a + b * b); }
  if (d.ask === "centre") { assertVal(p.a.items[0], h, "h"); assertVal(p.a.items[1], k, "k"); }
  else if (d.ask === "a") assertVal(p.a, a, "a");
  else if (d.ask === "b") assertVal(p.a, b, "b");
  else if (d.ask === "c") assertVal(p.a, c, "c");
  else {
    const F1 = [ansVal(p.a.items[0]), ansVal(p.a.items[1])], F2 = [2 * h - F1[0], 2 * k - F1[1]];
    assert.ok(horiz ? F1[0] > h : F1[1] > k, "larger coordinate focus");
    for (const t of [0.3, 1.1, 2.5]) {
      let P;
      if (d.type === "ellipse") P = [h + Math.sqrt(X) * Math.cos(t), k + Math.sqrt(Y) * Math.sin(t)];
      else P = horiz ? [h + a * Math.cosh(t), k + b * Math.sinh(t)] : [h + b * Math.sinh(t), k + a * Math.cosh(t)];
      assert.ok(Math.abs(K.g(P[0], P[1])) < 1e-6 * (1 + Math.abs(R)), "point on conic");
      const d1 = Math.hypot(P[0] - F1[0], P[1] - F1[1]), d2 = Math.hypot(P[0] - F2[0], P[1] - F2[1]);
      if (d.type === "ellipse") assert.ok(Math.abs(d1 + d2 - 2 * a) < 1e-7, "sum of focal distances");
      else assert.ok(Math.abs(Math.abs(d1 - d2) - 2 * a) < 1e-6, "difference of focal distances");
    }
  }
};
V["pc.parametric"] = (p, d) => {
  const G = eqG(p.a.value), X = fx(d.xt, "t"), Y = fx(d.yt, "t");
  for (const t of [0.2, 0.9, 1.4, 2.2, -0.7]) { const x = X(t), y = Y(t); if (!Number.isFinite(x) || !Number.isFinite(y)) continue; assert.ok(Math.abs(G({ x, y })) < 1e-7 * (1 + x * x + y * y), `point on curve at t=${t}`); }
  assert.ok(Math.abs(G({ x: X(0.3) + 0.5, y: Y(0.3) - 0.4 })) > 1e-6, "equation not trivial");
};
function assertLimit(p, fSrc, a, msg) {
  const L = ansVal(p.a), [l, r] = lim2(fx(fSrc), a);
  assert.ok(Math.abs(l - L) < 1e-4 * (1 + Math.abs(L)) && Math.abs(r - L) < 1e-4 * (1 + Math.abs(L)), `${msg}: limit ${L}, numeric ${l} / ${r} for ${fSrc} at ${a}`);
}
V["pc.limitIntro"] = (p, d) => assertLimit(p, d.f, d.a, "limit");
V["pc.domain"] = (p, d) => {
  const f = fx(d.f), ok = (x) => Number.isFinite(f(x));
  if (d.kind === "ineq") {
    const v = ansVal(p.a), up = p.a.op[0] === ">", inc = p.a.op.includes("=");
    assert.ok(ok(up ? v + 1e-6 : v - 1e-6) && ok(up ? v + 3 : v - 3), "defined inside");
    assert.ok(!ok(up ? v - 1e-6 : v + 1e-6) && !ok(up ? v - 3 : v + 3), "undefined outside");
    assert.equal(ok(v), inc, "boundary inclusion");
  } else {
    const ex = p.a.items.map(ansVal);
    ex.forEach((x) => assert.ok(!ok(x), "excluded value breaks f"));
    for (let x = -25; x <= 25; x++) if (!ex.includes(x)) assert.ok(ok(x), `x=${x} should be in the domain`);
  }
};
V["pc.asymptotes"] = (p, d) => {
  const f = fx(d.f);
  if (p.a.kind === "eq") { const G = eqG(p.a.value); for (const x of [1e7, -1e7]) assert.ok(Math.abs(G({ x: 0, y: f(x) })) < 1e-4, "horizontal asymptote"); return; }
  const poles = p.a.items.map(ansVal);
  poles.forEach((x) => assert.ok(Math.abs(f(x + 1e-7)) > 1e4 && Math.abs(f(x - 1e-7)) > 1e4, `pole at ${x}`));
  for (let x = -25; x <= 25; x++) {
    if (Number.isFinite(f(x))) continue;
    if (poles.includes(x)) continue;
    assert.equal(x, d.hole, `unexpected break at ${x}`);
    const [l, r] = lim2(f, x, 1e-6); assert.ok(Math.abs(l - r) < 1e-3 && Number.isFinite(l), "hole has a finite limit");
  }
};
V["pc.endBehavior"] = (p, d) => { const f = fx(d.f); const key = (f(-1e3) > 0 ? "u" : "d") + (f(1e3) > 0 ? "u" : "d"); assert.equal(d.options[p.a.index], key); };
V["pc.series"] = (p, d) => {
  const t = fx(d.term, "k"); let s = 0;
  const to = d.to === "inf" ? d.from + 4000 : d.to;
  for (let k = d.from; k <= to; k++) s += t(k);
  assertVal(p.a, s, "series sum", 1e-9);
};
V["pc.logs"] = (p, d) => {
  if (d.kind === "eval") assertVal(p.a, ev(d.eq, { x: d.x }), "log value", 1e-9);
  else { const x = ansVal(p.a); const v = ev(d.eq, { x }); assert.ok(Number.isFinite(v) && Math.abs(v) < 1e-9, `log equation satisfied: ${d.eq} at ${x} -> ${v}`); }
};

// ---- calculus
V["c.limSub"] = (p, d) => assertLimit(p, d.f, d.a, "substitution");
V["c.limFactor"] = (p, d) => assertLimit(p, d.f, d.a, "factor");
V["c.limRational"] = (p, d) => assertLimit(p, d.f, d.a, "conjugate");
V["c.limTrig"] = (p, d) => assertLimit(p, d.f, 0, "trig limit");
V["c.limInfinity"] = (p, d) => { const L = ansVal(p.a), v = fx(d.f)(d.dir * 1e7); assert.ok(Math.abs(v - L) < 1e-4 * (1 + Math.abs(L)), `limit at inf ${L} vs ${v}`); };
V["c.limOneSided"] = (p, d) => {
  const L = ansVal(p.a);
  if (d.ask === "value") { assert.ok(Math.abs(L - d.at) < 1e-9); return; }
  const v = d.side === "-" ? fx(d.left)(d.a - 1e-7) : fx(d.right)(d.a + 1e-7);
  assert.ok(Math.abs(v - L) < 1e-5, `one-sided ${L} vs ${v}`);
};
V["c.continuity"] = (p, d) => {
  const k = ansVal(p.a);
  const Lf = (x) => ev(d.left, { x, k }), Rf = (x) => ev(d.right, { x, k });
  if (d.at === "k") { const [l, r] = lim2(Lf, d.a); assert.ok(Math.abs(l - k) < 1e-3 && Math.abs(r - k) < 1e-3, "limit equals k"); }
  else assert.ok(Math.abs(Lf(d.a) - Rf(d.a)) < 1e-9, `pieces agree at ${d.a}: ${Lf(d.a)} vs ${Rf(d.a)}`);
};
V["c.discType"] = (p, d) => {
  const L = fx(d.left)(d.a - 1e-7), R = fx(d.right)(d.a + 1e-7);
  let key;
  if (!Number.isFinite(L) || !Number.isFinite(R) || Math.abs(L) > 1e5 || Math.abs(R) > 1e5) key = "inf";
  else if (Math.abs(L - R) > 1e-3) key = "jump";
  else if (d.at == null || Math.abs(d.at - L) > 1e-3) key = "rem";
  else key = "cont";
  assert.equal(d.options[p.a.index], key);
};
V["c.defDerivative"] = (p, d) => assertVal(p.a, D1(fx(d.f), d.a), "f'(a)", 1e-6);
const derivCheck = (p, d) => {
  if (p.a.kind === "expr") assertDerivExpr(p.a.value, d.f, "derivative");
  else assertVal(p.a, D1(fx(d.f), d.x0), "f'(x0)", 1e-6);
};
["c.powerRule", "c.polyDeriv", "c.productRule", "c.quotientRule", "c.chainRule", "c.trigDeriv", "c.expLogDeriv"].forEach((g) => { V[g] = derivCheck; });
V["c.implicit"] = (p, d) => {
  const G = compile(d.F), g = (x, y) => G({ x, y });
  assert.ok(Math.abs(g(d.x0, d.y0) - d.K) < 1e-9, "point on curve");
  const Fx = D1((x) => g(x, d.y0), d.x0), Fy = D1((y) => g(d.x0, y), d.y0);
  assertVal(p.a, -Fx / Fy, "dy/dx", 1e-6);
};
V["c.higherOrder"] = (p, d) => {
  if (p.a.kind === "expr") assertDerivExpr(p.a.value, d.f, "higher derivative", d.order);
  else assertVal(p.a, D2(fx(d.f), d.x0), "f''(x0)", 1e-5);
};
V["c.tangentLine"] = (p, d) => {
  const f = fx(d.f), G = eqG(p.a.value);
  const yAt = (x) => { const g0 = G({ x, y: 0 }), g1 = G({ x, y: 1 }); return -g0 / (g1 - g0); };
  const m = D1(f, d.a), slope = d.normal ? -1 / m : m;
  assert.ok(Math.abs(yAt(d.a) - f(d.a)) < 1e-7, "passes through the point");
  assert.ok(Math.abs(yAt(d.a + 1) - yAt(d.a) - slope) < 1e-5 * (1 + Math.abs(slope)), `slope ${yAt(d.a + 1) - yAt(d.a)} vs ${slope}`);
};
V["c.rateOfChange"] = (p, d) => {
  const f = fx(d.f, d.v);
  if (d.kind === "rest") {
    const zs = signChanges((t) => D1(f, t), 0.01, 20, 4000).map((z) => z.x);
    assertSetMatches(p.a.items, zs, "rest times", 1e-4);
  } else assertVal(p.a, d.order === 2 ? D2(f, d.t0) : D1(f, d.t0), "rate", 1e-5);
};
V["c.relatedRates"] = (p, d) => {
  const PI = Math.PI;
  let g; // quantity as a function of time; answer is g'(0) (or its size)
  switch (d.kind) {
    case "square": g = (t) => (d.s + d.u * t) ** 2; break;
    case "cube": g = (t) => (d.s + d.u * t) ** 3; break;
    case "circleA": g = (t) => PI * (d.R + d.u * t) ** 2; break;
    case "circleR": g = (t) => Math.sqrt((PI * d.R * d.R + d.q * PI * t) / PI); break;
    case "sphereR": g = (t) => Math.cbrt((3 * ((4 / 3) * PI * d.R ** 3 + d.q * t)) / (4 * PI)); break;
    case "sphereV": g = (t) => (4 / 3) * PI * (d.R + d.u * t) ** 3; break;
    case "ladder": g = (t) => -Math.sqrt(d.L ** 2 - (d.x + d.u * t) ** 2); break; // minus height: speed of the top moving down
    case "cone": { const k = d.R / d.H; g = (t) => Math.cbrt((3 * ((PI / 3) * k * k * d.h ** 3 + d.q * t)) / (PI * k * k)); break; }
    default: throw new Error("unknown related-rates kind " + d.kind);
  }
  assertVal(p.a, D1(g, 0), `related rate ${d.kind}`, 1e-6);
};
function argOpt(fn, lo, hi, max = true) { // golden-section on a unimodal function
  let a = lo, b = hi; const s = max ? 1 : -1;
  for (let i = 0; i < 200; i++) { const m1 = a + (b - a) * 0.382, m2 = a + (b - a) * 0.618; if (s * fn(m1) < s * fn(m2)) a = m1; else b = m2; }
  return (a + b) / 2;
}
V["c.optimization"] = (p, d) => {
  let fn, lo, hi, max = true, want = "val";
  if (d.kind === "sumProduct") { fn = (x) => x * (d.S - x); lo = 0; hi = d.S; }
  else if (d.kind === "rectangle") { fn = (x) => x * (d.P / 2 - x); lo = 0; hi = d.P / 2; }
  else if (d.kind === "river") { fn = (x) => x * (d.P - 2 * x); lo = 0; hi = d.P / 2; }
  else if (d.kind === "box") { fn = (x) => x * (d.L - 2 * x) ** 2; lo = 0; hi = d.L / 2; if (d.ask === "cut") want = "arg"; }
  else { fn = (x) => 2 * x + d.A / x; lo = 0.01; hi = d.A; max = false; }
  const x = argOpt(fn, lo, hi, max);
  assertVal(p.a, want === "arg" ? x : fn(x), `optimum ${d.kind}`, 1e-6);
};
V["c.criticalPoints"] = (p, d) => {
  const f = fx(d.f), df = (x) => D1(f, x);
  p.a.items.forEach((it) => assert.ok(Math.abs(df(ansVal(it))) < 1e-5 * (1 + Math.abs(f(ansVal(it)))), "f' = 0"));
  const zs = signChanges(df, -30.013, 30.007, 3000).map((z) => z.x);
  assertSetMatches(p.a.items, zs, "critical points", 1e-4);
};
V["c.monotonic"] = (p, d) => {
  const f = fx(d.f), want = d.ask === "increasing" ? 1 : -1;
  const samples = (ivs) => ivs.flatMap(([lo, hi]) => { const L = lo == null ? (hi == null ? -20 : hi - 25) : lo, H = hi == null ? (lo == null ? 20 : lo + 25) : hi; return Array.from({ length: 60 }, (_, i) => L + ((H - L) * (i + 0.5)) / 60); });
  const good = (ivs) => samples(ivs).every((x) => Math.sign(D1(f, x)) === want);
  // maximal: everywhere outside the option the sign is wrong (so it lists *all* the intervals)
  const maximal = (ivs) => { for (let x = -19.95; x < 20; x += 0.1) { const inside = ivs.some(([lo, hi]) => (lo == null || x > lo) && (hi == null || x < hi)); if (!inside && Math.abs(D1(f, x)) > 1e-6 && Math.sign(D1(f, x)) === want) return false; } return true; };
  const results = d.options.map((ivs) => good(ivs) && maximal(ivs));
  assert.ok(good(d.options[p.a.index]), "correct option has the right sign everywhere");
  assert.ok(maximal(d.options[p.a.index]), "correct option includes every such interval");
  assert.equal(results.filter(Boolean).length, 1, "only one option is valid");
};
V["c.extrema"] = (p, d) => {
  const f = fx(d.f);
  const ext = signChanges((x) => D1(f, x), -30.013, 30.007, 3000).filter((z) => (d.kind === "max" ? z.from > 0 && z.to < 0 : z.from < 0 && z.to > 0));
  assert.equal(ext.length, 1, "unique local extremum of that kind");
  assertVal(p.a, d.ask === "x" ? ext[0].x : f(ext[0].x), "extremum", 1e-6);
};
V["c.concavity"] = (p, d) => {
  const f = fx(d.f);
  const zs = signChanges((x) => D2(f, x), -20.013, 20.007, 2000).map((z) => z.x);
  if (d.kind === "point") { assert.equal(zs.length, 1); assertVal(p.a.items[0], zs[0], "inflection x", 1e-4); assertVal(p.a.items[1], f(zs[0]), "inflection y", 1e-4); }
  else assertSetMatches(p.a.items, zs, "inflection points", 1e-4);
};
V["c.mvt"] = (p, d) => { const f = fx(d.f), c = ansVal(p.a); assert.ok(c > d.a && c < d.b, "c inside (a, b)"); assert.ok(near(D1(f, c), (f(d.b) - f(d.a)) / (d.b - d.a), 1e-6), "f'(c) = average slope"); };
V["c.lhopital"] = (p, d) => {
  if (!d.inf) return assertLimit(p, d.f, d.a, "L'Hopital");
  const f = fx(d.f); let last = NaN;
  for (const x of [30, 60, 120, 1e3, 1e5]) { const v = f(x); if (Number.isFinite(v)) last = v; }
  const L = ansVal(p.a); assert.ok(Math.abs(last - L) < 1e-3 * (1 + Math.abs(L)), `limit at infinity ${L} vs ${last}`);
};
const antiCheck = (p, d) => {
  assert.equal(p.a.kind, "expr"); assert.equal(p.a.upToConstant, true);
  const xs = d.dom ? [-0.71, -0.23, 0.18, 0.52, 0.87] : XS;
  const F = fx(p.a.value), f = fx(d.f);
  for (const x of xs) { const want = f(x), got = D1(F, x); if (!Number.isFinite(want) || Math.abs(want) > 1e6) continue; assert.ok(Math.abs(got - want) <= 2e-4 * (1 + Math.abs(want)), `antiderivative at ${x}: F'=${got}, f=${want} (${p.a.value} vs ${d.f})`); }
};
["c.antiderivPower", "c.antiderivTrigExp", "c.uSub", "c.byParts"].forEach((g) => { V[g] = antiCheck; });
V["c.definite"] = (p, d) => assertVal(p.a, simpson(fx(d.f), d.a, d.b), "definite integral", 1e-7);
V["c.areaBetween"] = (p, d) => {
  const f = fx(d.f), g = fx(d.g), h = (x) => f(x) - g(x);
  // split [a, b] where the curves cross so each piece integrates a smooth function
  const cuts = [d.a, ...signChanges(h, d.a, d.b, 400).map((z) => z.x), d.b];
  let area = 0;
  for (let i = 0; i + 1 < cuts.length; i++) area += Math.abs(simpson(h, cuts[i], cuts[i + 1], 400));
  assertVal(p.a, area, "area", 1e-7);
};
V["c.averageValue"] = (p, d) => assertVal(p.a, simpson(fx(d.f), d.a, d.b) / (d.b - d.a), "average value", 1e-7);
V["c.riemann"] = (p, d) => {
  const f = fx(d.f), dx = (d.b - d.a) / d.n; let s = 0;
  for (let i = 0; i < d.n; i++) s += f(d.a + dx * (i + (d.method === "left" ? 0 : d.method === "right" ? 1 : 0.5)));
  assertVal(p.a, s * dx, "Riemann sum", 1e-9);
};
V["c.geomSeries"] = (p, d) => {
  if (d.kind === "decimal") { const rep = d.digits === 1 ? String(d.rep) : String(d.rep).padStart(2, "0"); assertVal(p.a, Number("0." + rep.repeat(16 / rep.length)), "repeating decimal", 1e-12); return; }
  let s = 0; for (let n = d.st; n < d.st + 3000; n++) s += d.c * d.r ** n;
  assertVal(p.a, s, "geometric sum", 1e-9);
};
V["c.seriesTests"] = (p, d) => {
  let key;
  switch (d.type) {
    case "geom": key = Math.abs(d.r) < 1 ? "abs" : "div"; break;
    case "nth": key = "div"; break; // a n/(n+b) -> a != 0
    case "p": key = d.p > 1 ? "abs" : "div"; break;
    case "alt": key = d.p > 1 ? "abs" : d.p > 0 ? "cond" : "div"; break;
    case "ratio": { const ratio = (n) => (d.o === 0 ? ((n + 1) / n) ** d.k / d.c : d.o === 1 ? d.c / (n + 1) : (n + 1) / d.c); const L = ratio(1e6); key = L < 1 ? "abs" : "div"; break; }
    default: key = d.o === 0 ? "abs" : d.o === 1 ? "div" : d.o === 2 ? "div" : "cond";
  }
  assert.equal(d.options[p.a.index], key);
};
// complex helpers for the Cauchy-integral check of Maclaurin coefficients
const cx = (re, im = 0) => ({ re, im });
const cmul = (a, b) => cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const cdiv = (a, b) => { const d = b.re * b.re + b.im * b.im; return cx((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
const cexp = (z) => cx(Math.exp(z.re) * Math.cos(z.im), Math.exp(z.re) * Math.sin(z.im));
const csin = (z) => cx(Math.sin(z.re) * Math.cosh(z.im), Math.cos(z.re) * Math.sinh(z.im));
const ccos = (z) => cx(Math.cos(z.re) * Math.cosh(z.im), -Math.sin(z.re) * Math.sinh(z.im));
const clog = (z) => cx(Math.log(Math.hypot(z.re, z.im)), Math.atan2(z.im, z.re));
V["c.taylor"] = (p, d) => {
  const A = cx(d.a);
  const fz = {
    exp: (z) => cexp(cmul(A, z)), geo: (z) => cdiv(cx(1), cx(1 - d.a * z.re, -d.a * z.im)), sin: (z) => csin(cmul(A, z)), cos: (z) => ccos(cmul(A, z)),
    ln: (z) => clog(cx(1 + d.a * z.re, d.a * z.im)), xexp: (z) => cmul(z, cexp(cmul(A, z))), x2cos: (z) => cmul(cmul(z, z), ccos(cmul(A, z))),
    xsin: (z) => cmul(z, csin(cmul(A, z))), expsq: (z) => cexp(cmul(cx(-1), cmul(z, z))),
  }[d.type];
  const rho = 0.25, N = 128;
  let s = 0;
  for (let j = 0; j < N; j++) { const th = (2 * Math.PI * j) / N; const w = fz(cx(rho * Math.cos(th), rho * Math.sin(th))); s += w.re * Math.cos(d.n * th) + w.im * Math.sin(d.n * th); }
  const coef = s / N / rho ** d.n;
  assertVal(p.a, coef, `Maclaurin coefficient of ${d.type}`, 1e-8);
};
V["c.diffEq"] = (p, d) => {
  if (d.kind === "half") return assertVal(p.a, d.A0 * 0.5 ** (d.t / d.T), "half-life");
  if (d.kind === "k") { const k = ansVal(p.a); assert.ok(Math.abs(Math.exp(k * d.T) - d.mult) < 1e-9, "growth factor"); return; }
  const v = d.v, y = fx(p.a.value, v), x0 = d.kind === "exp" ? 0 : d.x0;
  assert.ok(Math.abs(y(x0) - d.y0) < 1e-9, "initial condition");
  for (const t of [0.13, 0.4, 0.77, 1.1]) { const yy = y(t), rhs = ev(d.rhs, { [v]: t, x: t, t, y: yy }); assert.ok(Math.abs(D1(y, t) - rhs) < 1e-5 * (1 + Math.abs(rhs)), `ODE satisfied at ${t}`); }
};
V["c.inverseDeriv"] = (p, d) => {
  const f = fx(d.f);
  assert.ok(Math.abs(f(d.a) - d.b) < 1e-9, "f(a) = b");
  const inv = (y) => { let lo = -40, hi = 40; if (/ln/.test(d.f)) lo = 1e-9; for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (f(m) < y) lo = m; else hi = m; } return (lo + hi) / 2; };
  assert.ok(Math.abs(inv(d.b) - d.a) < 1e-7, "inverse at b is a");
  const h = 1e-4;
  assertVal(p.a, (inv(d.b + h) - inv(d.b - h)) / (2 * h), "g'(b)", 1e-5);
};

/* ----------------------------------------------------------- shape checks */
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix"]);
const VISUALS = new Set(["objects", "tenframe", "dice", "fingers", "clock", "coins", "base10", "numberline", "fracbar", "fraccircle", "array", "areamodel", "grid", "shape", "shapes", "polygon", "rect", "circle", "solid", "angle", "lines", "righttri", "plane", "bars", "pictograph", "lineplot", "linegraph", "histogram", "boxplot", "scatter", "pie", "table", "tally", "spinner", "venn", "pattern", "ruler", "scale", "thermometer", "cup", "tree", "graph", "unitcircle", "vectors", "transform"]);
const BAD = /NaN|undefined|\[object|Infinity/;
function checkAnswer(a, where) {
  assert.ok(a && KINDS.has(a.kind), `${where}: bad answer kind ${a && a.kind}`);
  if (a.kind === "num") assert.ok(Number.isFinite(a.value), `${where}: num value`);
  if (a.kind === "frac") { assert.ok(Number.isInteger(a.n) && Number.isInteger(a.d) && a.d > 1, `${where}: frac ${a.n}/${a.d}`); }
  if (a.kind === "expr") { assert.ok(typeof a.value === "string" && a.value.length, `${where}: expr`); assert.ok(Array.isArray(a.vars), `${where}: vars`); const scope = Object.fromEntries(a.vars.map((v) => [v, 0.7])); assert.ok(Number.isFinite(ev(a.value, scope)), `${where}: expr evaluates (${a.value})`); }
  if (a.kind === "eq") { assert.ok(/=/.test(a.value), `${where}: eq has =`); eqG(a.value); }
  if (a.kind === "set" || a.kind === "list" || a.kind === "tuple") { assert.ok(a.items.length >= 1, `${where}: items`); a.items.forEach((it, i) => checkAnswer(it, `${where}[${i}]`)); }
  if (a.kind === "complex") assert.ok(Number.isFinite(a.re) && Number.isFinite(a.im));
  if (a.kind === "ineq") assert.ok([">", "<", ">=", "<="].includes(a.op));
}
function checkShape(p, where) {
  assert.ok(typeof p.q === "string" && p.q.trim().length > 5, `${where}: q`);
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every((h) => typeof h === "string" && h.trim()), `${where}: hints`);
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.trim()), `${where}: steps`);
  assert.ok(p.data && typeof p.data === "object", `${where}: data`);
  checkAnswer(p.a, where);
  const text = [p.q, ...p.hints, ...p.steps, ...(p.choices || []), p.a.display || "", p.prompt || "", p.unit || ""].join("\n");
  assert.ok(!BAD.test(text), `${where}: bad text ${(text.match(/.{0,50}(NaN|undefined|\[object|Infinity).{0,30}/) || [""])[0]}`);
  // balanced $ for maths (ignoring escaped \$)
  for (const s of [p.q, ...p.hints, ...p.steps]) assert.equal((s.replace(/\\\$/g, "").match(/\$/g) || []).length % 2, 0, `${where}: unbalanced $ in ${s}`);
  if (p.a.kind === "choice") {
    assert.ok(Array.isArray(p.choices) && p.choices.length >= 3 && p.choices.length <= 6, `${where}: 3-6 choices`);
    assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate choices`);
    assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, `${where}: choice index`);
  } else assert.ok(!p.choices, `${where}: choices without choice answer`);
  if (p.visual) assert.ok(VISUALS.has(p.visual.type), `${where}: visual type ${p.visual.type}`);
}

/* --------------------------------------------------------------- the tests */
// complexity measures used for the "difficulty grows with level" check
const CONCEPT = /\\(?:sin|cos|tan|sec|csc|cot|ln|log|sqrt|frac|pi|arcsin|arccos|arctan|sum|infty)|e\^|\d+\.\d+/g;
const METRICS = {
  text: (p) => p.q.length + p.steps.join("").length, // amount of working
  numbers: (p) => (JSON.stringify([p.data, p.a]).match(/-?\d+(\.\d+)?/g) || []).reduce((s, n) => s + Math.log10(1 + Math.abs(+n)) + (n.includes(".") ? 1 : 0), 0),
  concepts: (p) => new Set(p.q.match(CONCEPT) || []).size + new Set(p.steps.join(" ").match(CONCEPT) || []).size, // distinct function families used
};
const gen = (s, level, seed) => GENERATORS[s.gen].gen(makeRng(`${s.id}:${level}:${seed}`), level, s.params || {});

test("skills are well formed", () => {
  const ids = new Set();
  const gradeIds = new Set(GRADES.map((g) => g.id)), subj = new Set(SUBJECTS.map((s) => s.id));
  for (const s of SKILLS) {
    assert.ok(!ids.has(s.id), `duplicate id ${s.id}`); ids.add(s.id);
    assert.ok(gradeIds.has(s.grade) && subj.has(s.subject), `${s.id}: grade/subject`);
    if (s.id.startsWith("pc-")) assert.ok(s.grade === "12" && s.subject === "trig" && s.gen.startsWith("pc."), s.id);
    else { assert.ok(s.id.startsWith("calc-"), s.id); assert.ok(s.grade === "college" && s.subject === "calculus" && s.gen.startsWith("c."), s.id); }
    assert.ok(GENERATORS[s.gen], `${s.id}: generator ${s.gen} exists`);
    assert.ok(s.name && s.topic && s.std, `${s.id}: name/topic/std`);
    const lesson = typeof GENERATORS[s.gen].lesson === "function" ? GENERATORS[s.gen].lesson(s.params || {}) : GENERATORS[s.gen].lesson;
    assert.ok(typeof lesson === "string" && lesson.length > 80 && !BAD.test(lesson), `${s.id}: lesson`);
    assert.equal((lesson.replace(/\\\$/g, "").match(/\$/g) || []).length % 2, 0, `${s.id}: lesson $ balance`);
  }
  for (const g of Object.keys(GENERATORS)) assert.ok(SKILLS.some((s) => s.gen === g), `generator ${g} used by a skill`);
  assert.ok(SKILLS.filter((s) => s.grade === "12").length >= 35);
  assert.ok(SKILLS.filter((s) => s.grade === "college").length >= 35);
  for (const g of Object.keys(GENERATORS)) assert.ok(V[g], `verifier for ${g}`);
});

for (const s of SKILLS) {
  test(`${s.id}: shape, correctness and difficulty`, () => {
    const size = {}, qs = {};
    for (const level of LEVELS) {
      const total = Object.fromEntries(Object.keys(METRICS).map((k) => [k, 0]));
      qs[level] = new Set();
      for (let seed = 0; seed < SEEDS; seed++) {
        const where = `${s.id} L${level} seed ${seed}`;
        const p = gen(s, level, seed);
        checkShape(p, where);
        try { V[s.gen](p, p.data, level, s.params || {}); }
        catch (e) { throw new Error(`${where}: ${e.message}\nq: ${p.q}\na: ${JSON.stringify(p.a)}\ndata: ${JSON.stringify(p.data)}`); }
        for (const k in METRICS) total[k] += METRICS[k](p);
        qs[level].add(p.q + "|" + (p.choices || []).join("|"));
        // determinism
        if (seed < 3) assert.deepEqual(gen(s, level, seed), p, `${where}: deterministic`);
      }
      size[level] = Object.fromEntries(Object.entries(total).map(([k, v]) => [k, v / SEEDS]));
    }
    // variety: each level yields many different questions
    for (const level of LEVELS) assert.ok(qs[level].size >= 4, `${s.id} L${level}: only ${qs[level].size} distinct questions`);
    // level 5 is not a copy of level 1
    assert.ok([...qs[5]].filter((q) => qs[1].has(q)).length < qs[5].size / 4, `${s.id}: level 5 repeats level 1`);
    // difficulty: level 5 beats level 1 on at least one complexity measure
    const wins = Object.keys(METRICS).filter((k) => size[5][k] > size[1][k] * 1.0001);
    assert.ok(wins.length >= 1, `${s.id}: level 5 should be harder than level 1 ${JSON.stringify([size[1], size[5]])}`);
  });
}
