// Tests for gen/algebra.js (Algebra 1 "a1-*", Algebra 2 "a2-*").
// Every answer is re-derived independently from problem.data (back-substitution,
// numeric evaluation of expressions, brute-force sums, matrix products...).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { makeRng } from "../engine/rng.js";
import { GRADES, SUBJECTS } from "../engine/contract.js";
import { fTex, frac } from "../engine/num.js";
import { GENERATORS, SKILLS } from "../gen/algebra.js";

const SEEDS = 200;
const LEVELS = [1, 2, 3, 4, 5];

/* ------------------------------------------------ tiny expression evaluator */
// Supports + - * / ^ ( ) unary minus, numbers, single/multi-letter names,
// functions sqrt cbrt abs ln log(x) log(b,x) exp sin cos tan, constants pi e.
export function ev(src, scope = {}) {
  const s = String(src).replace(/\s+/g, "");
  let i = 0;
  const err = (m) => { throw new Error(`${m} at ${i} in "${s}"`); };
  function expr() { let v = term(); while (s[i] === "+" || s[i] === "-") { const o = s[i++]; const t = term(); v = o === "+" ? v + t : v - t; } return v; }
  function term() { let v = unary(); while (s[i] === "*" || s[i] === "/") { const o = s[i++]; const t = unary(); v = o === "*" ? v * t : v / t; } return v; }
  function unary() { if (s[i] === "-") { i++; return -unary(); } if (s[i] === "+") { i++; return unary(); } return power(); }
  function power() { const b = atom(); if (s[i] === "^") { i++; const e = unary(); return Math.pow(b, e); } return b; }
  function atom() {
    if (s[i] === "(") { i++; const v = expr(); if (s[i] !== ")") err("expected )"); i++; return v; }
    const num = /^\d+(\.\d+)?/.exec(s.slice(i));
    if (num) { i += num[0].length; return parseFloat(num[0]); }
    const id = /^[A-Za-z]+/.exec(s.slice(i));
    if (!id) err("unexpected");
    const name = id[0]; i += name.length;
    if (s[i] === "(") {
      i++; const args = [expr()];
      while (s[i] === ",") { i++; args.push(expr()); }
      if (s[i] !== ")") err("expected ) after args"); i++;
      const F = { sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, ln: Math.log, exp: Math.exp, sin: Math.sin, cos: Math.cos, tan: Math.tan,
        log: (a, b) => (b === undefined ? Math.log10(a) : Math.log(b) / Math.log(a)) };
      if (!F[name]) err("unknown fn " + name);
      return F[name](...args);
    }
    if (name in scope) return scope[name];
    if (name === "pi") return Math.PI;
    if (name === "e") return Math.E;
    err("unknown name " + name);
  }
  const v = expr();
  if (i !== s.length) err("trailing");
  return v;
}

/* ------------------------------------------------------------- helpers */
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
function numOf(a) {
  if (a.kind === "num") return a.value;
  if (a.kind === "frac") return a.n / a.d;
  if (a.kind === "expr" && a.noVars) return ev(a.value);
  throw new Error("not numeric: " + JSON.stringify(a));
}
const sortN = (arr) => arr.slice().sort((x, y) => x - y);
function assertSet(p, expected, msg) {
  assert.equal(p.a.kind, "set", msg);
  const got = sortN(p.a.items.map(numOf)), exp = sortN(expected);
  assert.equal(got.length, exp.length, `${msg}: count ${JSON.stringify(got)} vs ${JSON.stringify(exp)}`);
  got.forEach((g, k) => assert.ok(near(g, exp[k]), `${msg}: ${JSON.stringify(got)} vs ${JSON.stringify(exp)}`));
}
function assertNum(p, expected, msg, tol = 1e-6) {
  const got = numOf(p.a);
  assert.ok(near(got, expected, tol), `${msg}: got ${got}, expected ${expected}`);
}
function assertTuple(p, exp, msg) {
  assert.equal(p.a.kind, "tuple", msg);
  assert.equal(p.a.items.length, exp.length, msg);
  p.a.items.forEach((it, k) => assert.ok(near(numOf(it), exp[k]), `${msg}: ${JSON.stringify(p.a.items)} vs ${exp}`));
}
const PTS = [-2.7, -1.3, -0.45, 0.35, 0.8, 1.55, 2.3, 3.7];
function assertExpr(p, ref, msg, vars = ["x"], pts = PTS) {
  assert.equal(p.a.kind, "expr", msg);
  let checked = 0;
  for (let k = 0; k < pts.length; k++) {
    const sc = {}; vars.forEach((v, j) => { sc[v] = pts[(k + 3 * j) % pts.length] + 0.11 * j; });
    const want = ref(sc);
    if (!Number.isFinite(want) || Math.abs(want) > 1e9) continue;
    const got = ev(p.a.value, sc);
    assert.ok(near(got, want, 1e-7), `${msg}: ${p.a.value} at ${JSON.stringify(sc)} = ${got}, want ${want}`);
    checked++;
  }
  assert.ok(checked >= 3, msg + ": too few sample points");
}
function eqFn(str) { const [L, R] = str.split("="); return (sc) => ev(L, sc) - ev(R, sc); }
// equation answer proportional to a reference implicit function
function assertEqProp(p, ref, msg) {
  assert.equal(p.a.kind, "eq", msg);
  const G = eqFn(p.a.value);
  let ratio = null;
  for (const [x, y] of [[0.3, 1.7], [-2.1, 0.4], [1.9, -3.3], [4.2, 2.6], [-0.8, -1.9]]) {
    const rv = ref({ x, y }), gv = G({ x, y });
    if (Math.abs(rv) < 1e-9) continue;
    const q = gv / rv;
    if (ratio === null) { ratio = q; assert.ok(Math.abs(q) > 1e-9, msg + ": degenerate"); } else assert.ok(near(q, ratio, 1e-7), `${msg}: ${p.a.value} not proportional`);
  }
}
const pEval = (a, x) => a.reduce((s, c) => s * x + c, 0);
const pMul = (a, b) => { const o = Array(a.length + b.length - 1).fill(0); a.forEach((x, i) => b.forEach((y, j) => { o[i + j] += x * y; })); return o; };
const C = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return Math.round(r); };
const cmul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const parseFrac = (s) => { const [n, d] = String(s).split("/").map(Number); return d ? n / d : n; };
const choiceText = (p) => p.choices[p.a.index];
function linCoefs(lhs, rhs) {
  const g = (x, y) => ev(lhs, { x, y }) - ev(rhs, { x, y });
  const c0 = g(0, 0); return [g(1, 0) - c0, g(0, 1) - c0, -c0];
}
const cmp = (op, a, b) => (op === "<" ? a < b : op === ">" ? a > b : op === "<=" ? a <= b + 1e-12 : a >= b - 1e-12);
function bisect(f, lo, hi) { let flo = f(lo); for (let k = 0; k < 200; k++) { const mid = (lo + hi) / 2, fm = f(mid); if ((fm < 0) === (flo < 0)) { lo = mid; flo = fm; } else hi = mid; } return (lo + hi) / 2; }
const realPow = (x, m, n) => (x < 0 && n % 2 === 1 ? -Math.pow(-x, m / n) * (m % 2 === 0 ? -1 : 1) : Math.pow(x, m / n));
function det(A) { if (A.length === 1) return A[0][0]; let s = 0; for (let j = 0; j < A.length; j++) s += (j % 2 ? -1 : 1) * A[0][j] * det(A.slice(1).map((r) => r.filter((_, k) => k !== j))); return s; }
const matMul = (A, B) => A.map((row) => B[0].map((_, j) => row.reduce((s, v, k) => s + v * B[k][j], 0)));
function pearson(pts) {
  const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  let a = 0, b = 0, c = 0; for (const [x, y] of pts) { a += (x - mx) * (y - my); b += (x - mx) ** 2; c += (y - my) ** 2; }
  return b && c ? a / Math.sqrt(b * c) : 0;
}

/* ------------------------------------------------- choice parsers (compound) */
function parseInterval(t) {
  const L = "(<|\\\\le)", G = "(>|\\\\ge)";
  let m = new RegExp(`^\\$(-?\\d+) ${L} x ${L} (-?\\d+)\\$$`).exec(t);
  if (m) { const lo = +m[1], s1 = m[2] === "<", s2 = m[3] === "<", hi = +m[4]; return (x) => (s1 ? x > lo : x >= lo) && (s2 ? x < hi : x <= hi); }
  m = new RegExp(`^\\$x ${L} (-?\\d+) \\\\text\\{ or \\} x ${G} (-?\\d+)\\$$`).exec(t);
  if (m) { const s1 = m[1] === "<", lo = +m[2], s2 = m[3] === ">", hi = +m[4]; return (x) => (s1 ? x < lo : x <= lo) || (s2 ? x > hi : x >= hi); }
  throw new Error("cannot parse interval " + t);
}

/* ------------------------------------------------------------ verifiers */
const LIT = {
  rect: (s) => s.A - s.l * s.w, drt: (s) => s.d - s.r * s.t, perim: (s) => s.P - 2 * s.l - 2 * s.w,
  slope: (s) => s.y - (s.m * s.x + s.b), kin: (s) => s.v - (s.u + s.a * s.t), tri: (s) => s.A - (s.b * s.h) / 2,
  std: (s) => s.a * s.x + s.b * s.y - s.c, interest: (s) => s.S - s.P * s.r * s.t, cyl: (s) => s.V - Math.PI * s.r ** 2 * s.h,
  temp: (s) => s.C - (5 / 9) * (s.F - 32), ptslope: (s) => s.y - s.k - s.m * (s.x - s.h), temp2: (s) => s.F - ((9 / 5) * s.C + 32),
  trap: (s) => s.A - (s.h * (s.a + s.b)) / 2, cylsa: (s) => s.S - (2 * Math.PI * s.r ** 2 + 2 * Math.PI * s.r * s.h),
  avg: (s) => s.m - (s.a + s.b + s.c) / 3, lens: (s) => s.P - s.k / s.V,
};
const DEG = ["constant", "linear", "quadratic", "cubic", "quartic", "quintic"];
const TERMS = ["", "monomial", "binomial", "trinomial", "polynomial with four terms"];

const V = {
  "a.linEq": (p) => {
    const x = numOf(p.a), [L, R] = p.data.eq;
    assert.ok(near(ev(L, { x }), ev(R, { x })), "does not satisfy equation");
    assert.ok(!near(ev(L, { x: x + 1 }), ev(R, { x: x + 1 })), "degenerate equation");
  },
  "a.literal": (p) => {
    const f = LIT[p.data.id]; assert.ok(f, "unknown formula " + p.data.id);
    for (let t = 0; t < 4; t++) {
      const sc = {}; for (const v of p.a.vars) sc[v] = 1.3 + 0.7 * t + v.charCodeAt(0) % 5;
      sc[p.data.v] = ev(p.a.value, sc);
      assert.ok(Math.abs(f(sc)) < 1e-7 * Math.max(1, Math.abs(sc[p.data.v])), `formula ${p.data.id} residual`);
    }
  },
  "a.ineq": (p) => {
    const { lhs, rhs, op } = p.data, a = p.a;
    const v = typeof a.value === "object" ? a.value.n / a.value.d : a.value;
    assert.equal(a.kind, "ineq");
    for (const x of [v - 3, v - 0.5, v - 0.01, v + 0.01, v + 0.5, v + 3]) assert.equal(cmp(op, ev(lhs, { x }), ev(rhs, { x })), cmp(a.op, x, v), `truth differs at ${x}`);
    assert.ok(near(ev(lhs, { x: v }), ev(rhs, { x: v })), "boundary not equality");
  },
  "a.compound": (p) => {
    const d = p.data;
    let truth;
    if (d.kind === "and") truth = (x) => { const u = d.a * x + d.b; return (d.strict1 ? d.c1 < u : d.c1 <= u) && (d.strict2 ? u < d.c2 : u <= d.c2); };
    else if (d.kind === "or") truth = (x) => d.parts.some((q) => cmp(q.op, q.a * x + q.b, q.c));
    else truth = (x) => cmp(d.op, Math.abs(d.a * x + d.b), d.c);
    const fns = p.choices.map(parseInterval);
    const matches = fns.map((f) => { for (let x = -80; x <= 80; x += 0.25) if (f(x) !== truth(x)) return false; return true; });
    assert.equal(matches.filter(Boolean).length, 1, "exactly one matching choice " + JSON.stringify(p.choices));
    assert.ok(matches[p.a.index], "marked choice is not the matching one");
  },
  "a.absEq": (p) => {
    assert.ok(p.data.c > 0);
    const xs = p.a.items.map(numOf);
    assert.equal(new Set(xs.map((x) => x.toFixed(9))).size, 2);
    for (const x of xs) assert.ok(near(ev(p.data.lhs, { x }), ev(p.data.rhs, { x })), "root fails");
  },
  "a.slope2": (p) => { const d = p.data; assertNum(p, (d.y2 - d.y1) / (d.x2 - d.x1), "slope"); },
  "a.lineStd": (p) => {
    const { A, B, C: c, what } = p.data;
    if (what === "slope") assertNum(p, -A / B, "slope");
    else if (what === "xint") assertTuple(p, [c / A, 0], "x-int");
    else assertTuple(p, [0, c / B], "y-int");
  },
  "a.line2pts": (p) => {
    const d = p.data, G = eqFn(p.a.value);
    assert.ok(Math.abs(G({ x: d.x1, y: d.y1 })) < 1e-9 && Math.abs(G({ x: d.x2, y: d.y2 })) < 1e-9, "points not on line");
    assert.ok(Math.abs(G({ x: d.x1, y: d.y1 + 1 })) > 1e-9, "degenerate");
    if (p.visual) { const L = p.visual.lines[0]; assert.ok(Math.abs(L.m * d.x1 + L.b - d.y1) < 1e-9, "graph line mismatch"); }
  },
  "a.linePS": (p) => {
    const d = p.data, G = eqFn(p.a.value);
    assert.ok(Math.abs(G({ x: d.x1, y: d.y1 })) < 1e-9 && Math.abs(G({ x: d.x1 + 1, y: d.y1 + d.m })) < 1e-9);
    assert.ok(Math.abs(G({ x: d.x1, y: d.y1 + 1 })) > 1e-9);
  },
  "a.lineParPerp": (p) => {
    const d = p.data, m0 = d.m !== undefined ? d.m : -d.A / d.B, mt = d.rel === "parallel" ? m0 : -1 / m0;
    const G = eqFn(p.a.value);
    assert.ok(Math.abs(G({ x: d.x1, y: d.y1 })) < 1e-9 && Math.abs(G({ x: d.x1 + 1, y: d.y1 + mt })) < 1e-9, "wrong line");
    assert.ok(Math.abs(G({ x: d.x1, y: d.y1 + 1 })) > 1e-9);
  },
  "a.fnEval": (p) => assertNum(p, pEval(p.data.co, p.data.k), "f(k)"),
  "a.isFn": (p) => {
    const xs = p.data.pairs.map((q) => q[0]);
    const isF = new Set(xs).size === xs.length;
    assert.equal(isF, p.data.isF);
    assert.ok(choiceText(p).startsWith(isF ? "Yes" : "No — an input"));
  },
  "a.domRange": (p) => {
    const vals = [...new Set(p.data.pairs.map((q) => (p.data.what === "domain" ? q[0] : q[1])))];
    assertSet(p, vals, p.data.what);
  },
  "a.sysSub": (p) => V.sys(p), "a.sysElim": (p) => V.sys(p), "a.matSystem": null,
  sys: (p) => {
    assert.equal(p.a.kind, "tuple");
    const [x, y] = p.a.items.map(numOf);
    for (const [L, R] of p.data.eqs) assert.ok(near(ev(L, { x, y }), ev(R, { x, y })), "eq not satisfied");
    const [a1, b1] = linCoefs(...p.data.eqs[0]), [a2, b2] = linCoefs(...p.data.eqs[1]);
    assert.ok(Math.abs(a1 * b2 - a2 * b1) > 1e-9, "not unique");
  },
  "a.sysWord": (p) => {
    const [[a, b], [c, d]] = p.data.coef, [e, f] = p.data.rhs, D = a * d - b * c;
    const x = (e * d - b * f) / D, y = (a * f - e * c) / D;
    assert.ok(x > 0 && y > 0 && Number.isInteger(x) && Number.isInteger(y), "non-integer counts");
    assertNum(p, p.data.ask === 0 ? x : y, "word answer");
  },
  "a.sysCount": (p) => {
    const { a1, b1, c1, a2, b2, c2 } = p.data;
    const D = a1 * b2 - a2 * b1;
    const kind = D !== 0 ? "Exactly one solution" : (a1 * c2 - a2 * c1 === 0 && b1 * c2 - b2 * c1 === 0 ? "Infinitely many solutions" : "No solution");
    assert.equal(choiceText(p), kind);
  },
  "a.sysIneqPt": (p) => {
    const d = p.data;
    const ok = ([x, y]) => cmp(d.o1, y, d.m1 * x + d.b1) && cmp(d.o2, y, d.m2 * x + d.b2);
    const pts = p.choices.map((c) => c.replace(/[$()]/g, "").split(",").map(Number));
    assert.equal(pts.filter(ok).length, 1, "exactly one solution point " + JSON.stringify(p.choices));
    assert.ok(ok(pts[p.a.index]));
  },
  "a.expRules": (p) => {
    assertExpr(p, (sc) => ev(p.data.orig, sc), "exp rules", p.data.vars, [0.7, 1.3, 2.1, 0.45, 1.85, 2.6]);
    assert.ok(!/\^\{-/.test(p.a.display), "negative exponent in display");
  },
  "a.ratExp": (p) => assertNum(p, Math.pow(parseFrac(p.data.base), p.data.m / p.data.n), "rational exponent", 1e-9),
  "a.zeroNeg": (p) => assertNum(p, p.data.factors.reduce((s, [b, e]) => s * Math.pow(parseFrac(b), e), 1), "product", 1e-9),
  "a.polyClassify": (p) => {
    const terms = p.data.terms.filter((t) => t[1] !== 0);
    const deg = Math.max(...terms.map((t) => t[0])), n = terms.length;
    const name = DEG[deg][0].toUpperCase() + DEG[deg].slice(1) + " " + TERMS[n];
    assert.equal(choiceText(p), name);
  },
  "a.polyAddSub": (p) => assertExpr(p, ({ x }) => pEval(p.data.p, x) + (p.data.sub ? -1 : 1) * pEval(p.data.q, x), "add/sub"),
  "a.polyMul": (p) => assertExpr(p, ({ x }) => pEval(p.data.A, x) * pEval(p.data.B, x), "mul"),
  "a.polySpecial": (p) => {
    const { a, b, kind, two } = p.data;
    const vars = two ? ["x", "y"] : ["x"];
    assertExpr(p, ({ x, y = 1 }) => { const B = two ? b * y : b; return kind === "diff" ? (a * x + B) * (a * x - B) : kind === "sq+" ? (a * x + B) ** 2 : (a * x - B) ** 2; }, "special", vars);
  },
  "a.polyDivMono": (p) => assertExpr(p, ({ x }) => pEval(p.data.P, x) / (p.data.k * x ** p.data.m), "div mono"),
  "a.factGCF": (p) => {
    assertExpr(p, ({ x }) => pEval(p.data.P, x), "gcf");
    const inner = p.data.inner;
    assert.equal(inner.reduce((g, c) => { let a = Math.abs(g), b = Math.abs(c); while (b) [a, b] = [b, a % b]; return a; }, 0), 1, "inner not primitive");
    assert.notEqual(inner[inner.length - 1], 0, "x still common");
  },
  "a.factTri1": (p) => V.fact(p), "a.factTriA": (p) => V.fact(p), "a.factDOS": (p) => V.fact(p), "a.factPST": (p) => V.fact(p), "a.factGroup": (p) => V.fact(p),
  fact: (p) => {
    if (p.data.a !== undefined && p.data.b !== undefined) { let a = Math.abs(p.data.a), b = Math.abs(p.data.b); while (b) [a, b] = [b, a % b]; assert.equal(a, 1, "linear factor not primitive (not factored completely)"); }
    for (const [u, w] of [["A", "B"], ["C", "D"]]) if (p.data[u] !== undefined) { let a = Math.abs(p.data[u]), b = Math.abs(p.data[w]); while (b) [a, b] = [b, a % b]; assert.equal(a, 1, "grouping factor not primitive"); }
    if (p.data.c !== undefined && p.data.d !== undefined) { let a = Math.abs(p.data.c), b = Math.abs(p.data.d); while (b) [a, b] = [b, a % b]; assert.equal(a, 1, "second factor not primitive"); } assertExpr(p, ({ x }) => pEval(p.data.P, x), "factor"); assert.equal(p.a.form, "factored"); assert.ok(/\)\*|\)\^2|\*\(/.test(p.a.value), "not a product"); },
  "a.quadFactor": (p) => V.quadRoots(p, (x) => ev(p.data.lhs, { x }) - ev(p.data.rhs, { x })),
  "a.quadSqrt": (p) => V.quadRoots(p, (x) => ev(p.data.lhs, { x }) - ev(p.data.rhs, { x })),
  "a.quadComplete": (p) => V.quadRoots(p, (x) => pEval(p.data.co, x)),
  "a.quadFormula": (p) => V.quadRoots(p, (x) => pEval([p.data.a, p.data.b, p.data.c], x)),
  "a.quadZeros": (p) => V.quadRoots(p, (x) => pEval(p.data.co, x)),
  quadRoots: (p, f) => {
    const xs = p.a.items.map(numOf);
    assert.equal(xs.length, 2, "two roots");
    assert.ok(!near(xs[0], xs[1]), "distinct");
    for (const x of xs) assert.ok(Math.abs(f(x)) < 1e-7 * Math.max(1, Math.abs(f(x + 1))), `root ${x} fails`);
    // the function must be a genuine quadratic (second difference non-zero)
    assert.ok(Math.abs(f(1) - 2 * f(0) + f(-1)) > 1e-9, "not quadratic");
  },
  "a.quadDisc": (p) => {
    const { a, b, c } = p.data, D = b * b - 4 * a * c;
    assert.equal(choiceText(p), D > 0 ? "Two real solutions" : D === 0 ? "One real solution" : "No real solutions");
  },
  "a.quadVertex": (p) => {
    const [a, b] = p.data.co, h = -b / (2 * a), k = pEval(p.data.co, h);
    if (p.a.kind === "tuple") assertTuple(p, [h, k], "vertex"); else assertNum(p, h, "axis");
  },
  "a.radSimplify": (p) => {
    const { n, c, idx } = p.data;
    assertNum(p, c * Math.pow(n, 1 / idx), "radical", 1e-9);
    const m = /\*(sqrt|cbrt)\((\d+)\)$/.exec(p.a.value); assert.ok(m, "form k*sqrt(m)");
    const rad = +m[2]; for (let f = 2; f ** idx <= rad; f++) assert.ok(rad % f ** idx !== 0, "radicand not reduced");
  },
  "a.radOps": (p) => assertNum(p, ev(p.data.orig), "radical ops", 1e-9),
  "a.radRational": (p) => {
    assertNum(p, ev(p.data.orig), "rationalise", 1e-9);
    const parts = p.a.value.split("/"); assert.ok(parts.length === 1 || !/sqrt/.test(parts[parts.length - 1]), "radical left in denominator");
  },
  "a.expoModel": (p) => {
    const { P, factor, t, exact } = p.data, v = P * factor ** t;
    if (exact) assertNum(p, v, "exact model", 1e-9); else assert.equal(p.a.value, Math.round(v));
  },
  "a.expoIdentify": (p) => {
    const { b } = p.data, grow = b > 1, pct = Math.round(Math.abs(b - 1) * 1e6) / 1e4;
    assert.equal(choiceText(p), `${grow ? "Growth" : "Decay"} of ${pct}% per step`);
  },
  "a.seqArith": (p) => assertNum(p, p.data.a1 + (p.data.n - 1) * parseFrac(p.data.d), "arith"),
  "a.seqGeom": (p) => assertNum(p, p.data.a1 * parseFrac(p.data.r) ** (p.data.n - 1), "geom", 1e-9),
  "a.seqFormula": (p) => {
    const d = p.data;
    for (let n = 1; n <= 6; n++) assert.ok(near(ev(p.a.value, { n }), d.geo ? d.a1 * d.r ** (n - 1) : d.a1 + (n - 1) * d.d), "term " + n);
  },
  "a.seqRecursive": (p) => { let v = p.data.a1; for (let k = 2; k <= p.data.n; k++) v = p.data.m * v + p.data.c; assertNum(p, v, "recursive"); },
  "a.correlation": (p) => {
    const r = pearson(p.data.pts);
    const want = r > 0.75 ? "Positive correlation" : r < -0.75 ? "Negative correlation" : Math.abs(r) < 0.15 ? "No correlation" : null;
    assert.ok(want, "ambiguous correlation r=" + r);
    assert.equal(choiceText(p), want);
  },
  "a.lineFit": (p) => { const { m, b, x } = p.data; assert.ok(Math.abs(p.a.value - (m * x + b)) <= (p.a.tol || 0) + 1e-9); },

  /* ---------------- Algebra 2 */
  "a.cxArith": (p) => {
    const { z1, z2, op } = p.data;
    let want;
    if (op === "addsub") { const k = p.data.k * (p.data.sub ? -1 : 1); want = [z1[0] + k * z2[0], z1[1] + k * z2[1]]; }
    else if (op === "mult") want = cmul(z1, z2);
    else { const den = z2[0] ** 2 + z2[1] ** 2, n = cmul(z1, [z2[0], -z2[1]]); want = [n[0] / den, n[1] / den]; assert.ok(Number.isInteger(want[0]) && Number.isInteger(want[1])); }
    assert.equal(p.a.kind, "complex"); assert.ok(near(p.a.re, want[0]) && near(p.a.im, want[1]), `${JSON.stringify(p.a)} vs ${want}`);
  },
  "a.cxPow": (p) => {
    let z = [1, 0]; for (let k = 0; k < p.data.n; k++) z = cmul(z, [0, p.data.c]);
    assert.ok(near(p.a.re, z[0]) && near(p.a.im, z[1]));
  },
  "a.cxQuad": (p) => {
    const co = p.data.co;
    assert.ok(co[1] ** 2 - 4 * co[0] * co[2] < 0, "discriminant not negative");
    const roots = p.a.items.map((it) => [it.re, it.im]);
    assert.equal(roots.length, 2); assert.ok(roots[0][1] === -roots[1][1] && roots[0][1] !== 0);
    for (const z of roots) { let v = [0, 0]; for (const c of co) { v = cmul(v, z); v[0] += c; } assert.ok(Math.abs(v[0]) < 1e-9 && Math.abs(v[1]) < 1e-9, "complex root fails"); }
  },
  "a.polyDiv": (p) => assertExpr(p, ({ x }) => pEval(p.data.P, x) / pEval(p.data.Dv, x), "division"),
  "a.remThm": (p) => assertNum(p, pEval(p.data.co, p.data.c), "remainder"),
  "a.factorThm": (p) => { const { lead3, a, c, d } = p.data, k = p.a.value; assert.equal(lead3 * c ** 3 + a * c * c + k * c + d, 0); },
  "a.polyZeros": (p) => {
    const xs = p.a.items.map(numOf);
    assert.equal(xs.length, 3); assert.equal(new Set(xs.map((x) => x.toFixed(8))).size, 3, "distinct zeros");
    for (const x of xs) assert.ok(Math.abs(pEval(p.data.P, x)) < 1e-7, "zero fails " + x);
  },
  "a.endBehavior": (p) => {
    const { a, n } = p.data;
    const right = a > 0 ? "" : "-", left = n % 2 === 0 ? right : (a > 0 ? "-" : "");
    assert.equal(choiceText(p), `As $x \\to -\\infty$, $f(x) \\to ${left}\\infty$; as $x \\to \\infty$, $f(x) \\to ${right}\\infty$`);
  },
  "a.multiplicity": (p) => {
    const { zs, mults } = p.data, ev2 = zs.filter((_, i) => mults[i] % 2 === 0);
    assert.equal(ev2.length, 1); assertNum(p, ev2[0], "touching zero");
  },
  "a.fromZeros": (p) => assertExpr(p, ({ x }) => p.data.factors.reduce((s, f) => s * pEval(f, x), 1), "from zeros"),
  "a.ratSimplify": (p) => assertExpr(p, ({ x }) => pEval(p.data.num, x) / pEval(p.data.den, x), "rational simplify"),
  "a.ratExcluded": (p) => {
    const den = p.data.den, xs = p.a.items.map(numOf);
    for (const x of xs) assert.ok(Math.abs(pEval(den, x)) < 1e-9, "not a zero of denominator");
    const D = den.length === 2 ? 1 : den[1] ** 2 - 4 * den[0] * den[2];
    assert.equal(xs.length, den.length === 2 ? 1 : D > 0 ? 2 : D === 0 ? 1 : 0, "count");
  },
  "a.ratMulDiv": (p) => {
    const { An, Ad, Bn, Bd, div } = p.data;
    assertExpr(p, ({ x }) => (pEval(An, x) / pEval(Ad, x)) * (div ? 1 / (pEval(Bd, x) / pEval(Bn, x)) : pEval(Bn, x) / pEval(Bd, x)), "mul/div");
  },
  "a.ratAddSub": (p) => assertExpr(p, (sc) => ev(p.data.orig, sc), "add/sub rational"),
  "a.ratSolve": (p) => {
    const d = p.data;
    let want;
    if (d.form === "A") { const x = (d.k * d.p + d.a) / (d.k - 1); want = x === d.p ? [] : [x]; }
    else if (d.form === "B") { const B = d.a + d.d, Cc = d.a * d.d - d.b * d.c, D = B * B - 4 * Cc; want = [(-B + Math.sqrt(D)) / 2, (-B - Math.sqrt(D)) / 2].filter((x) => x !== -d.d); }
    else { const B = d.m, Cc = -d.m * d.p - d.p * d.p, D = B * B - 4 * Cc; want = [(-B + Math.sqrt(D)) / 2, (-B - Math.sqrt(D)) / 2].filter((x) => !near(x, 0) && !near(x, d.p)); }
    want = [...new Set(want)];
    assertSet(p, want, "rational eq");
    for (const x of want) assert.ok(near(ev(d.lhs, { x }), ev(d.rhs, { x })), "back-sub");
  },
  "a.radEq": (p) => {
    const d = p.data;
    const xs = p.a.items.map(numOf);
    for (const x of xs) assert.ok(near(ev(d.lhs, { x }), ev(d.rhs, { x })), "back-sub " + x);
    if (d.form === "C") {
      const B = 2 * d.b - 1, Cc = d.b * d.b - d.a, D = B * B - 4 * Cc;
      const cands = [...new Set([(-B + Math.sqrt(D)) / 2, (-B - Math.sqrt(D)) / 2])].filter((x) => x + d.b >= 0 && x + d.a >= 0);
      assertSet(p, cands, "radical C");
    } else assert.equal(xs.length, 1);
  },
  "a.ratExpEq": (p) => { const { m, n, A, B, rhs } = p.data, x = p.a.value; assert.ok(near(A * realPow(x, m, n) + B, rhs, 1e-9), "rational exponent back-sub"); },
  "a.fnCompose": (p) => {
    const { f, g, order, k } = p.data;
    const comp = (x) => (order === "fg" ? pEval(f, pEval(g, x)) : pEval(g, pEval(f, x)));
    if (p.a.kind === "num") assertNum(p, comp(k), "compose value"); else assertExpr(p, ({ x }) => comp(x), "compose");
  },
  "a.fnInverse": (p) => {
    const d = p.data;
    const f = d.type === "lin" ? (x) => d.a * x + d.b : d.type === "linc" ? (x) => (d.a * x + d.b) / d.c : d.type === "cube" ? (x) => d.a * x ** 3 + d.b : (x) => (d.a * x + d.b) / (d.c * x + d.d);
    for (const x of PTS) { if (d.type === "frac" && Math.abs(d.c * x - d.a) < 1e-3) continue; assert.ok(near(f(ev(p.a.value, { x })), x, 1e-7), "f(finv(x)) != x"); }
  },
  "a.fnTransform": (p) => {
    const { pk, a, h, k } = p.data, par = pk === "sq" ? (x) => x * x : pk === "abs" ? Math.abs : (x) => x ** 3;
    assertExpr(p, ({ x }) => a * par(x - h) + k, "transform");
  },
  "a.fnEvenOdd": (p) => {
    const f = (x) => p.data.terms.reduce((s, [c, e]) => s + c * x ** e, 0);
    const xs = [0.7, 1.3, 2.2];
    const even = xs.every((x) => near(f(-x), f(x))), odd = xs.every((x) => near(f(-x), -f(x)));
    assert.equal(choiceText(p), even ? "Even" : odd ? "Odd" : "Neither even nor odd");
  },
  "a.logConvert": (p) => {
    const { b, e, toLog } = p.data, vT = fTex(frac(b ** e >= 1 ? b ** e : 1, b ** e >= 1 ? 1 : b ** -e));
    const want = toLog ? `$${b === 10 ? "\\log " : `\\log_{${b}} `}${vT} = ${e}$` : `$${b}^{${e}} = ${vT}$`;
    assert.equal(choiceText(p), want);
  },
  "a.logEval": (p) => assertNum(p, Math.log(parseFrac(p.data.x)) / Math.log(p.data.b), "log eval", 1e-9),
  "a.logProps": (p) => {
    const strs = p.data.optStr, sc = [{ x: 1.7, y: 2.3, z: 1.4 }, { x: 3.1, y: 0.6, z: 2.2 }];
    const ok = strs.map((s) => sc.every((v) => near(ev(s, v), ev(p.data.orig, v), 1e-9)));
    assert.equal(ok.filter(Boolean).length, 1, "exactly one equivalent option"); assert.ok(ok[p.a.index]);
    if (p.data.mode === "condense") { const single = strs[p.a.index]; assert.ok(/^log\(\d+,[^l]*\)$/.test(single), "not a single log"); }
  },
  "a.expSolve": (p) => {
    const f = (x) => ev(p.data.lhs, { x }) - ev(p.data.rhs, { x });
    const root = bisect(f, -40, 40);
    assert.ok(Math.abs(numOf(p.a) - root) <= (p.a.tol || 1e-7) * 0.6 + 1e-7, `exp root ${root} vs ${numOf(p.a)}`);
  },
  "a.logSolve": (p) => {
    const d = p.data, xs = p.a.items.map(numOf);
    for (const x of xs) assert.ok(near(ev(d.lhs, { x }), ev(d.rhs, { x })), "log back-sub");
    if (d.form === "B") { const D = d.m * d.m + 4 * d.n; const roots = [(-d.m + Math.sqrt(D)) / 2, (-d.m - Math.sqrt(D)) / 2].filter((x) => x > 0); assertSet(p, roots, "log B"); }
    else assert.equal(xs.length, 1);
  },
  "a.interest": (p) => {
    const { P, rate, t, n, cont } = p.data, A = cont ? P * Math.exp((rate / 100) * t) : P * (1 + rate / 100 / n) ** (n * t);
    assert.ok(Math.abs(p.a.value - A) <= 0.005 + 1e-9, `interest ${p.a.value} vs ${A}`);
  },
  "a.seriesArith": (p) => { let s = 0; for (let k = 0; k < p.data.n; k++) s += p.data.a1 + k * p.data.d; assertNum(p, s, "arith series"); },
  "a.seriesGeom": (p) => { let s = 0; for (let k = 0; k < p.data.n; k++) s += p.data.a1 * p.data.r ** k; assertNum(p, s, "geom series"); },
  "a.sigma": (p) => { const d = p.data; let s = 0; for (let k = d.lo; k <= d.hi; k++) s += d.type === "lin" ? d.a * k + d.b : d.c * d.r ** k; assertNum(p, s, "sigma"); },
  "a.seriesInf": (p) => { const r = parseFrac(p.data.r); assert.ok(Math.abs(r) < 1); assertNum(p, p.data.a1 / (1 - r), "infinite", 1e-9); },
  "a.matArith": (p) => { const { A, B, ka, kb } = p.data; assert.deepEqual(p.a.rows, A.map((row, i) => row.map((v, j) => ka * v + kb * B[i][j]))); },
  "a.matMul": (p) => assert.deepEqual(p.a.rows, matMul(p.data.A, p.data.B)),
  "a.matDet": (p) => assertNum(p, det(p.data.A), "det"),
  "a.matInv": (p) => {
    const I = matMul(p.data.A, p.a.rows), J = matMul(p.a.rows, p.data.A);
    assert.deepEqual(I.map((r) => r.map((v) => v + 0)), [[1, 0], [0, 1]]); assert.deepEqual(J.map((r) => r.map((v) => v + 0)), [[1, 0], [0, 1]]);
    assert.ok(p.a.rows.flat().every(Number.isInteger));
  },
  "a.circleEq": (p) => {
    const d = p.data;
    if (d.mode === "write") assertEqProp(p, ({ x, y }) => (x - d.h) ** 2 + (y - d.k) ** 2 - d.r2, "circle");
    else if (d.mode === "center") assertTuple(p, [-d.D / 2, -d.E / 2], "centre");
    else assertNum(p, Math.sqrt(d.D ** 2 / 4 + d.E ** 2 / 4 - d.F), "radius");
  },
  "a.piecewise": (p) => {
    const { pieces, k } = p.data;
    const hits = pieces.filter((q) => (q.lo === null || k >= q.lo) && (q.hi === null || k < q.hi));
    assert.equal(hits.length, 1); assertNum(p, pEval(hits[0].co, k), "piecewise");
  },
  "a.absFn": (p) => assertTuple(p, [parseFrac(p.data.c) / p.data.b, p.data.k], "abs vertex"),
  "a.binomCoef": (p) => {
    const { n, a, b, p: e } = p.data; let P = [1]; for (let k = 0; k < n; k++) P = pMul(P, [a, b]);
    assertNum(p, P[n - e], "binomial");
  },
  "a.probComb": (p) => { const { n, m, k, j } = p.data; assertNum(p, (C(m, j) * C(n - m, k - j)) / C(n, k), "prob", 1e-12); },
};
V["a.matSystem"] = (p) => {
  const { A, B } = p.data, [x, y] = p.a.items.map(numOf);
  assert.equal(A[0][0] * x + A[0][1] * y, B[0]); assert.equal(A[1][0] * x + A[1][1] * y, B[1]);
  assert.notEqual(A[0][0] * A[1][1] - A[0][1] * A[1][0], 0);
};

/* ----------------------------------------------------------- shape checks */
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix"]);
const VISUALS = new Set(["objects", "tenframe", "dice", "fingers", "clock", "coins", "base10", "numberline", "fracbar", "fraccircle", "array", "areamodel", "grid", "shape", "shapes", "polygon", "rect", "circle", "solid", "angle", "lines", "righttri", "plane", "bars", "pictograph", "lineplot", "linegraph", "histogram", "boxplot", "scatter", "pie", "table", "tally", "spinner", "venn", "pattern", "ruler", "scale", "thermometer", "cup", "tree", "graph", "unitcircle", "vectors", "transform"]);
function dollarsBalanced(s) { return (s.replace(/\\\$/g, "").match(/\$/g) || []).length % 2 === 0; }
function checkAnswer(a, path = "a") {
  assert.ok(a && KINDS.has(a.kind), `${path}: bad kind ${a && a.kind}`);
  if (a.kind === "set" || a.kind === "list" || a.kind === "tuple") { assert.ok(a.items.length >= 1); a.items.forEach((it, k) => checkAnswer(it, `${path}.items[${k}]`)); }
  if (a.kind === "num") assert.ok(Number.isFinite(a.value), path + " value");
  if (a.kind === "frac") assert.ok(Number.isInteger(a.n) && Number.isInteger(a.d) && a.d > 1, path + " frac");
  if (a.kind === "expr") { assert.equal(typeof a.value, "string"); assert.ok(Array.isArray(a.vars)); }
}
function shape(p, skill) {
  const ctx = `${skill.id}`;
  assert.equal(typeof p.q, "string"); assert.ok(p.q.trim().length > 0, ctx + " q");
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every((h) => typeof h === "string" && h.trim()), ctx + " hints");
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.trim()), ctx + " steps");
  assert.ok(p.data && typeof p.data === "object", ctx + " data");
  checkAnswer(p.a);
  const txt = JSON.stringify(p);
  assert.ok(!/NaN|undefined|\[object|Infinity/.test(txt), ctx + " bad text: " + (txt.match(/.{0,50}(NaN|undefined|\[object|Infinity).{0,20}/) || [""])[0]);
  for (const s of [p.q, ...p.hints, ...p.steps, ...(p.choices || []), p.a.display || ""]) assert.ok(dollarsBalanced(s), `${ctx}: unbalanced $ in ${s}`);
  if (p.choices) {
    assert.equal(p.a.kind, "choice");
    assert.ok(p.choices.length >= 3 && p.choices.length <= 5, ctx + " choice count " + p.choices.length);
    assert.equal(new Set(p.choices).size, p.choices.length, ctx + " duplicate choices");
    assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, ctx + " index");
  } else assert.notEqual(p.a.kind, "choice");
  if (p.visual) assert.ok(VISUALS.has(p.visual.type), ctx + " visual " + p.visual.type);
}
function sizeOf(p) {
  let s = 0;
  const walk = (v) => { if (typeof v === "number") s += Math.min(Math.abs(v), 1e5); else if (typeof v === "string") (v.match(/\d+/g) || []).forEach((d) => { s += Math.min(+d, 1e5); }); else if (v && typeof v === "object") Object.values(v).forEach(walk); };
  walk(p.data);
  return s + p.steps.join("").length / 20 + p.q.length / 20;
}

/* ------------------------------------------------------------------ tests */
test("skill list is well formed", () => {
  const ids = new Set();
  const grades = new Set(GRADES.map((g) => g.id)), subjects = new Set(SUBJECTS.map((s) => s.id));
  for (const s of SKILLS) {
    assert.ok(!ids.has(s.id), "duplicate id " + s.id); ids.add(s.id);
    assert.ok(GENERATORS[s.gen], "missing generator " + s.gen);
    assert.ok(s.gen.startsWith("a."), "prefix " + s.gen);
    assert.ok(grades.has(s.grade) && subjects.has(s.subject), s.id + " grade/subject");
    assert.ok((s.id.startsWith("a1-") && s.grade === "9") || (s.id.startsWith("a2-") && s.grade === "11"), s.id + " course prefix");
    assert.ok(s.name && s.topic && s.std, s.id + " fields");
  }
  for (const [id, g] of Object.entries(GENERATORS)) {
    assert.ok(typeof g.gen === "function", id);
    const L = typeof g.lesson === "function" ? g.lesson({}) : g.lesson;
    assert.ok(typeof L === "string" && L.length > 80 && dollarsBalanced(L), id + " lesson");
    assert.ok(SKILLS.some((s) => s.gen === id), id + " unused");
    assert.ok(V[id], "no verifier for " + id);
  }
  const a1 = SKILLS.filter((s) => s.grade === "9").length, a2 = SKILLS.filter((s) => s.grade === "11").length;
  assert.ok(a1 >= 40 && a2 >= 40, `skill counts ${a1}/${a2}`);
});

let checkMod = null;
if (existsSync(new URL("../engine/check.js", import.meta.url))) {
  try { checkMod = await import("../engine/check.js"); } catch { checkMod = null; }
}

for (const skill of SKILLS) {
  test(`${skill.id}: shape, correctness, difficulty`, () => {
    const g = GENERATORS[skill.gen];
    const sizes = {};
    for (const level of LEVELS) {
      let tot = 0;
      for (let seed = 1; seed <= SEEDS; seed++) {
        const r = makeRng(`${skill.id}:${level}:${seed}`);
        const p = g.gen(r, level, skill.params || {});
        try {
          shape(p, skill);
          V[skill.gen](p, skill.params || {}, level);
          if (checkMod && checkMod.check && checkMod.answerToInput && seed <= 20) {
            const res = checkMod.check(checkMod.answerToInput(p.a), p.a);
            assert.ok(res && res.ok, `check(answerToInput(a)) failed: ${checkMod.answerToInput(p.a)} ${res && res.msg}`);
          }
        } catch (e) {
          throw new Error(`[${skill.id} L${level} seed ${seed}] ${e.message}\nq: ${p.q}\na: ${JSON.stringify(p.a)}\nchoices: ${JSON.stringify(p.choices)}\ndata: ${JSON.stringify(p.data)}`);
        }
        // determinism
        if (seed <= 3) assert.deepEqual(g.gen(makeRng(`${skill.id}:${level}:${seed}`), level, skill.params || {}), p);
        tot += sizeOf(p);
      }
      sizes[level] = tot / SEEDS;
    }
    assert.ok(sizes[5] > sizes[1], `${skill.id}: level 5 not harder than level 1 (${sizes[1].toFixed(1)} vs ${sizes[5].toFixed(1)})`);
  });
}
