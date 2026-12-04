// Tests for gen/geometry.js (Geometry "geo-*", grade 10).
// Every answer is re-derived independently from problem.data (solving the angle
// equations, recomputing areas/volumes, applying transformations, classifying shapes...).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { makeRng } from "../engine/rng.js";
import { GRADES, SUBJECTS } from "../engine/contract.js";
import { GENERATORS, SKILLS } from "../gen/geometry.js";

const SEEDS = 200;
const LEVELS = [1, 2, 3, 4, 5];

/* ------------------------------------------------ tiny expression evaluator */
function ev(src, scope = {}) {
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
      if (s[i] !== ")") err("expected )"); i++;
      const F = { sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs };
      if (!F[name]) err("unknown fn " + name);
      return F[name](...args);
    }
    if (name in scope) return scope[name];
    if (name === "pi") return Math.PI;
    err("unknown name " + name);
  }
  const v = expr();
  if (i !== s.length) err("trailing");
  return v;
}

/* ------------------------------------------------------------- helpers */
const PI = Math.PI;
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
function numOf(a) {
  if (a.kind === "num") return a.value;
  if (a.kind === "frac") return a.n / a.d;
  if (a.kind === "expr" && a.noVars) return ev(a.value);
  throw new Error("not numeric: " + JSON.stringify(a));
}
function assertNum(p, expected, msg = "answer", tol = 1e-6) {
  const got = numOf(p.a);
  assert.ok(near(got, expected, tol), `${msg}: got ${got}, expected ${expected}`);
}
function assertTuple(p, exp, msg = "tuple") {
  assert.equal(p.a.kind, "tuple", msg);
  assert.equal(p.a.items.length, exp.length, msg);
  p.a.items.forEach((it, k) => assert.ok(near(numOf(it), exp[k]), `${msg}: ${JSON.stringify(p.a.items)} vs ${exp}`));
}
const choiceText = (p) => p.choices[p.a.index];
const parseFrac = (s) => { const [n, d] = String(s).split("/").map(Number); return d ? n / d : n; };
const isInt = (v) => Math.abs(v - Math.round(v)) < 1e-9;
// exact-pi answers must be noVars expr that evaluate to the right multiple of pi
function assertPi(p, mult, msg = "pi answer") {
  assert.equal(p.a.kind, "expr", msg + " kind");
  assert.ok(/pi/.test(p.a.value), msg + " contains pi");
  assertNum(p, mult * PI, msg);
}
// solve a1 x + b1 = a2 x + b2
function solveLin(a1, b1, a2, b2) { assert.notEqual(a1, a2, "degenerate equation"); return (b2 - b1) / (a1 - a2); }

/* ----------------------------------------------------------- verifiers */
const V = {};

V["g.angPair"] = (p) => {
  const { kind, a, b, c, d, askAngle } = p.data;
  const x = kind === "vertical" ? solveLin(a, b, c, d) : ((kind === "comp" ? 90 : 180) - b - d) / (a + c);
  assert.ok(isInt(x) && x > 0, "x " + x);
  const t1 = a * x + b, t2 = c * x + d;
  assert.ok(t1 > 0 && t2 > 0, "angles positive");
  if (kind === "vertical") assert.ok(near(t1, t2)); else assert.ok(near(t1 + t2, kind === "comp" ? 90 : 180));
  assertNum(p, askAngle ? t1 : x);
};
V["g.angParallel"] = (p) => {
  const { key, eq, a, b, c, d, askAngle } = p.data;
  assert.equal(eq, key !== "ssInt", "relationship for " + key);
  const x = eq ? solveLin(a, b, c, d) : (180 - b - d) / (a + c);
  const t1 = a * x + b, t2 = c * x + d;
  assert.ok(isInt(x) && t1 > 0 && t2 > 0 && t1 < 180 && t2 < 180, `x ${x} angles ${t1}, ${t2}`);
  assert.ok(eq ? near(t1, t2) : near(t1 + t2, 180));
  assertNum(p, askAngle ? t1 : x);
};
V["g.angPairName"] = (p) => {
  // derive the pair name from the description in the question
  const alt = p.q.includes("opposite sides");
  const name = p.q.includes("one lies between") ? (alt ? null : "Corresponding angles")
    : p.q.includes("both lie between") ? (alt ? "Alternate interior angles" : "Same-side interior angles")
      : (alt ? "Alternate exterior angles" : "Same-side exterior angles");
  assert.ok(name, "description is consistent");
  if (p.a.kind === "num") return assertNum(p, name.startsWith("Same-side") ? 180 - p.data.mP : p.data.mP);
  if (p.data.askRel) assert.equal(choiceText(p), name.startsWith("Same-side") ? "They are supplementary (add to 180°)" : "They are congruent (equal)");
  else assert.equal(choiceText(p), name);
};
V["g.angBisector"] = (p) => {
  const { a, b, c, d, wholeForm, ask } = p.data;
  const x = wholeForm ? solveLin(2 * a, 2 * b, c, d) : solveLin(a, b, c, d);
  const half = a * x + b;
  assert.ok(isInt(x) && x > 0 && half > 0 && half < 90, `x ${x} half ${half}`);
  assertNum(p, ask === "x" ? x : 2 * half);
};
V["g.triSum"] = (p) => {
  const { terms, ask } = p.data;
  if (ask === "third") { const t = 180 - terms[0][1] - terms[1][1]; assert.ok(t > 0); return assertNum(p, t); }
  const A = terms.reduce((s, t) => s + t[0], 0), B = terms.reduce((s, t) => s + t[1], 0);
  const x = (180 - B) / A;
  const angs = terms.map(([a, b]) => a * x + b);
  assert.ok(isInt(x) && x > 0 && angs.every((v) => v > 0), "angles " + angs);
  assertNum(p, ask === "x" ? x : Math.max(...angs));
};
V["g.triExt"] = (p) => {
  const { terms, ask } = p.data;
  const [[a, b], [c, d], [e, f]] = terms;
  const x = solveLin(a + c, b + d, e, f);
  const A = a * x + b, B = c * x + d, ext = e * x + f;
  assert.ok(isInt(x) && A > 0 && B > 0 && A + B < 180 && near(ext, A + B), `x ${x}: ${A}, ${B}, ${ext}`);
  assertNum(p, ask === "ext" ? ext : x);
};
V["g.triIneq"] = (p) => {
  if (p.data.mode === "can") {
    const [u, v, w] = p.data.sides.slice().sort((m, n) => m - n);
    assert.ok(u > 0);
    assert.equal(choiceText(p).startsWith("Yes"), u + v > w);
    return;
  }
  const { a, b } = p.data, ok = (c) => c > Math.abs(a - b) && c < a + b;
  const vals = p.choices.map(Number);
  assert.equal(vals.filter(ok).length, 1, "exactly one valid third side");
  assert.ok(ok(Number(choiceText(p))));
};
V["g.congruence"] = (p) => {
  const { parts, right } = p.data;
  const S = parts.filter((q) => q.t === "S"), A = parts.filter((q) => q.t === "A");
  let crit = "Not enough information";
  if (S.length === 3) crit = "SSS";
  else if (S.length === 2 && A.length === 1) { if (S[0].v.includes(A[0].v[0]) && S[1].v.includes(A[0].v[0])) crit = "SAS"; }
  else if (S.length === 1 && A.length === 2) crit = S[0].v.includes(A[0].v[0]) && S[0].v.includes(A[1].v[0]) ? "ASA" : "AAS";
  else if (S.length === 2 && A.length === 0 && right) {
    const hyp = S.filter((q) => !q.v.includes(right)), leg = S.filter((q) => q.v.includes(right));
    if (hyp.length === 1 && leg.length === 1) crit = "HL";
  }
  assert.equal(choiceText(p), crit);
};
const REASON_FOR = {
  vert: ["vertical angles", "Vertical angles are congruent"], mid: ["midpoint", "Definition of midpoint"], bis: ["bisects", "Definition of angle bisector"],
  refl: ["shared", "Reflexive property of congruence"], trans: [T`\cong \angle 3`, "Transitive property"], altInt: ["alternate interior", "Alternate Interior Angles Theorem"],
  corr: ["corresponding angles", "Corresponding Angles Postulate"], lin: ["linear pair", "Linear Pair Postulate"], cpctc: ["\\cong \\triangle", "Corresponding parts of congruent triangles are congruent (CPCTC)"],
  subst: ["^{\\circ} + m\\angle 2", "Substitution property"], add: [" + ", "Addition property of equality"], segAdd: ["between", "Segment Addition Postulate"],
  angAdd: ["interior of", "Angle Addition Postulate"], perp: ["\\perp", "Definition of perpendicular lines"], triSum: ["180", "Triangle Angle Sum Theorem"],
  sym: ["so $", "Symmetric property"], div: ["x = ", "Division property of equality"],
};
function T(s) { return s.raw[0]; }
V["g.proofReason"] = (p) => {
  const [kw, reason] = REASON_FOR[p.data.id];
  assert.ok(p.q.includes(kw), `statement for ${p.data.id} mentions "${kw}"`);
  assert.equal(choiceText(p), reason);
  const alsoOk = { trans: ["Substitution property"], subst: ["Transitive property"] }[p.data.id] || [];
  for (const c of p.choices) if (c !== reason) assert.ok(!alsoOk.includes(c), "distractor is also a valid reason: " + c);
};
V["g.simScale"] = (p) => {
  const { s, k, ai, toSmall } = p.data, kv = parseFrac(k);
  const [u, v, w] = s.slice().sort((m, n) => m - n);
  assert.ok(u + v > w, "valid triangle");
  assertNum(p, toSmall ? s[ai] : s[ai] * kv);
  if (!toSmall) assert.ok(p.q.includes(`= ${s[0]}$`));
};
V["g.simAA"] = (p) => {
  const set = (t) => [t[0], t[1], 180 - t[0] - t[1]].sort((m, n) => m - n).join();
  const { tri1, tri2 } = p.data;
  assert.ok(180 - tri1[0] - tri1[1] > 0 && 180 - tri2[0] - tri2[1] > 0, "valid triangles");
  assert.equal(choiceText(p), set(tri1) === set(tri2) ? "Yes, by AA similarity" : "No, they are not similar");
};
V["g.simProp"] = (p) => {
  const d = p.data;
  if (d.mode === "split") assertNum(p, (d.DB * parseFrac(d.AE)) / d.AD);
  else assertNum(p, (parseFrac(d.BC) * d.AD) / (d.AD + d.DB));
};
V["g.midpoint"] = (p) => {
  const d = p.data;
  if (d.mode === "mid") assertTuple(p, [(d.x1 + d.x2) / 2, (d.y1 + d.y2) / 2]);
  else { const [bx, by] = p.a.items.map(numOf); assert.equal((bx + d.x1) / 2, d.Mx); assert.equal((by + d.y1) / 2, d.My); }
};
V["g.distance"] = (p) => { const d = p.data; assertNum(p, Math.hypot(d.x2 - d.x1, d.y2 - d.y1)); };
V["g.slopeClassify"] = (p) => {
  const { L1, L2 } = p.data;
  const v1 = [L1[1][0] - L1[0][0], L1[1][1] - L1[0][1]], v2 = [L2[1][0] - L2[0][0], L2[1][1] - L2[0][1]];
  const cross = v1[0] * v2[1] - v1[1] * v2[0], dot = v1[0] * v2[0] + v1[1] * v2[1];
  let want = "Neither";
  if (cross === 0) {
    // must be distinct lines to be parallel
    const w = [L2[0][0] - L1[0][0], L2[0][1] - L1[0][1]];
    assert.notEqual(v1[0] * w[1] - v1[1] * w[0], 0, "parallel lines coincide");
    want = "Parallel";
  } else if (dot === 0) want = "Perpendicular";
  assert.equal(choiceText(p), want);
};
V["g.partition"] = (p) => {
  const { xA, yA, xB, yB, m, n } = p.data;
  assertTuple(p, [xA + (m / (m + n)) * (xB - xA), yA + (m / (m + n)) * (yB - yA)]);
};
V["g.polyAngles"] = (p, params) => {
  const d = p.data, mode = params.mode || "sum";
  if (mode === "sum") {
    const total = (d.n - 2) * 180;
    if (d.known) { const last = total - d.known.reduce((s, v) => s + v, 0); assert.ok(last > 0 && last < 360 && d.known.every((v) => v > 0 && v < 360)); return assertNum(p, last); }
    return assertNum(p, total);
  }
  if (mode === "each") return assertNum(p, d.askExt ? 360 / d.n : 180 - 360 / d.n);
  const ang = Number(/\$(\d+(?:\.\d+)?)\^\{\\circ\}\$/.exec(p.q)[1]);
  const n = 360 / (d.givenInt ? 180 - ang : ang);
  assert.ok(isInt(n) && n >= 3);
  assertNum(p, n);
};
V["g.areaPoly"] = (p) => {
  const d = p.data;
  const A = { triangle: () => (d.b * d.h) / 2, parallelogram: () => d.b * d.h, trapezoid: () => ((d.b + d.b2) * d.h) / 2, rhombus: () => (d.d1 * d.d2) / 2, kite: () => (d.d1 * d.d2) / 2 }[d.shape]();
  assertNum(p, A);
};
V["g.areaComposite"] = (p) => {
  const d = p.data;
  if (d.kind === "L") { assert.ok(d.w < d.W && d.h < d.H); return assertNum(p, d.W * d.H - d.w * d.h); }
  if (d.kind === "house") return assertNum(p, d.W * d.H + (d.W * d.t) / 2);
  assertNum(p, d.W * d.H + (PI * (d.W / 2) ** 2) / 2);
};
V["g.areaCoord"] = (p) => {
  const { pts } = p.data;
  // area by triangulating from the first vertex (pts are in convex/cyclic order)
  let A = 0;
  for (let i = 1; i + 1 < pts.length; i++) {
    const [x0, y0] = pts[0], [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    A += ((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)) / 2;
  }
  assert.ok(Math.abs(A) > 0);
  assertNum(p, Math.abs(A));
};
V["g.circleMeasure"] = (p, params) => {
  const { rad } = p.data;
  assertPi(p, (params.what || "circ") === "circ" ? 2 * rad : rad * rad);
};
V["g.arcSector"] = (p, params) => {
  const { th, rad } = p.data;
  assertPi(p, (params.what || "arc") === "arc" ? (th / 360) * 2 * rad : (th / 360) * rad * rad);
};
V["g.inscribed"] = (p) => {
  const d = p.data;
  if (d.mode === "half") { assert.ok(d.arc > 0 && d.arc < 360); return assertNum(p, d.arc / 2); }
  if (d.mode === "double") { assert.ok(d.ang < 180); return assertNum(p, 2 * d.ang); }
  if (d.mode === "semi") return assertNum(p, 90 - d.a);
  const x = d.mode === "quad" ? (180 - d.b - d.d) / (d.a + d.c) : solveLin(d.a, d.b, d.c, d.d);
  const A = d.a * x + d.b, C = d.c * x + d.d;
  assert.ok(isInt(x) && A > 0 && C > 0 && A < 180 && C < 180, `x ${x}, ${A}, ${C}`);
  assertNum(p, A);
};
V["g.circleAngles"] = (p) => {
  const d = p.data;
  if (d.kind === "tan") return d.back ? assertNum(p, 2 * d.ang) : assertNum(p, d.arc / 2);
  if (d.kind === "inside") {
    const [a1, a2] = d.back ? [d.a1, 2 * d.ang - d.a1] : [d.a1, d.a2];
    assert.ok(a1 > 0 && a2 > 0 && a1 + a2 < 360, "arcs fit in the circle");
    return assertNum(p, d.back ? a2 : (a1 + a2) / 2);
  }
  const [far, near0] = d.back ? [2 * d.ang + d.near, d.near] : [d.far, d.near];
  assert.ok(far > near0 && far + near0 < 360);
  assertNum(p, d.back ? far : (far - near0) / 2);
};
V["g.circleSegments"] = (p) => {
  const d = p.data;
  if (d.kind === "chords") { const x = numOf(p.a); return assert.equal(d.a * d.b, d.c * x); }
  if (d.kind === "secants") { const x = numOf(p.a); assert.ok(x > 0); return assert.equal(d.a * (d.a + d.b), d.c * (d.c + x)); }
  assertNum(p, Math.sqrt(d.a * (d.a + d.b)));
};
V["g.circleEq"] = (p, params) => {
  const d = p.data;
  if ((params.mode || "write") === "write") {
    assert.equal(p.a.kind, "eq");
    const [lhs, rhs] = p.a.value.split("=");
    const r = Math.sqrt(d.r2);
    for (const t of [0, 1, 2.5, 4]) {
      const x = d.h + r * Math.cos(t), y = d.k + r * Math.sin(t);
      assert.ok(near(ev(lhs, { x, y }), ev(rhs, { x, y })), "point on circle satisfies equation");
    }
    assert.ok(!near(ev(lhs, { x: d.h, y: d.k }), ev(rhs, { x: d.h, y: d.k })), "centre is not on circle");
    // the question's data must agree with (h, k, r^2)
    const pts = [...p.q.matchAll(/\((-?\d+), (-?\d+)\)/g)].map((m) => [+m[1], +m[2]]);
    if (pts.length === 2) {
      assert.deepEqual([(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], [d.h, d.k]);
      assert.equal(((pts[0][0] - pts[1][0]) ** 2 + (pts[0][1] - pts[1][1]) ** 2) / 4, d.r2);
    } else {
      assert.deepEqual(pts[0], [d.h, d.k]);
      assert.equal(Number(/radius (\d+)/.exec(p.q)[1]) ** 2, d.r2);
    }
    return;
  }
  const dd = (d.px - d.h) ** 2 + (d.py - d.k) ** 2;
  assert.equal(choiceText(p), dd < d.r2 ? "Inside the circle" : dd === d.r2 ? "On the circle" : "Outside the circle");
};
V["g.pythag"] = (p) => {
  const d = p.data;
  if (d.find === "hyp") return assertNum(p, Math.hypot(d.a, d.b));
  assert.ok(d.c2 > d.b * d.b);
  assertNum(p, Math.sqrt(d.c2 - d.b * d.b));
};
V["g.special"] = (p) => {
  const d = p.data, val = (u) => u[0] * Math.sqrt(u[1]);
  const g = val(d.g);
  let want;
  if (d.kind === "45") want = d.given === "leg" ? g * Math.SQRT2 : g / Math.SQRT2;
  else {
    const unit = { short: 1, long: Math.sqrt(3), hyp: 2 };
    want = (g / unit[d.give]) * unit[d.ask];
  }
  assertNum(p, want);
  // given value must be what the question shows
  assert.ok(p.q.includes(d.g[1] === 1 ? `$${d.g[0]}$` : `\\sqrt{${d.g[1]}}$`), "question shows the given side");
};
V["g.trigRatio"] = (p) => {
  const { a, b, c, fn, at } = p.data;
  assert.equal(a * a + b * b, c * c, "right triangle");
  const opp = at === "A" ? a : b, adj = at === "A" ? b : a;
  assertNum(p, { sin: opp / c, cos: adj / c, tan: opp / adj }[fn]);
  if (p.a.kind === "frac") { let x = p.a.n, y = p.a.d; while (y) [x, y] = [y, x % y]; assert.equal(Math.abs(x), 1, "lowest terms"); }
};
const RAD = PI / 180;
V["g.trigSide"] = (p) => {
  const { th, L, given, want } = p.data;
  const hyp = given === "hyp" ? L : given === "opp" ? L / Math.sin(th * RAD) : L / Math.cos(th * RAD);
  const exact = { hyp, opp: hyp * Math.sin(th * RAD), adj: hyp * Math.cos(th * RAD) }[want];
  assert.ok(Math.abs(numOf(p.a) - exact) <= 0.05 + 1e-9, `got ${numOf(p.a)} exact ${exact}`);
  assert.ok(p.a.tol > 0);
};
V["g.trigAngle"] = (p) => {
  const { fn, p: o, q } = p.data;
  if (fn !== "tan") assert.ok(o < q, "leg shorter than hypotenuse");
  const exact = { sin: Math.asin(o / q), cos: Math.acos(o / q), tan: Math.atan(o / q) }[fn] / RAD;
  assert.ok(Math.abs(numOf(p.a) - exact) <= 0.05 + 1e-9, `got ${numOf(p.a)} exact ${exact}`);
};
V["g.volume"] = (p) => {
  const d = p.data;
  const V0 = {
    prism: () => (d.tri ? (d.b * d.th * d.L) / 2 : d.l * d.w * d.h), pyramid: () => (d.l * d.w * d.h) / 3,
    cylinder: () => PI * d.r ** 2 * d.h, cone: () => (PI * d.r ** 2 * d.h) / 3, sphere: () => ((d.hemi ? 2 : 4) / 3) * PI * d.r ** 3,
  }[d.solid]();
  assertNum(p, V0);
  if (["cylinder", "cone", "sphere"].includes(d.solid)) assert.equal(p.a.kind, "expr");
};
V["g.surface"] = (p) => {
  const d = p.data;
  if (d.solid === "cone") assert.equal(d.r * d.r + d.h * d.h, d.l * d.l, "slant height consistent");
  const SA = {
    prism: () => 2 * (d.l * d.w + d.l * d.h + d.w * d.h), cylinder: () => 2 * PI * d.r * d.r + 2 * PI * d.r * d.h,
    cone: () => PI * d.r * d.r + PI * d.r * d.l, pyramid: () => d.s * d.s + 4 * ((d.s * d.l) / 2), sphere: () => 4 * PI * d.r * d.r,
  }[d.solid]();
  assertNum(p, SA);
};
V["g.similarSolids"] = (p) => {
  const d = p.data, k = parseFrac(d.k);
  if (d.what === "backLen") return assertNum(p, k);
  assertNum(p, d.base * k ** (d.what === "area" ? 2 : 3));
};
function applyOp(P, o) {
  const [x, y] = P;
  switch (o.t) {
    case "T": return [x + o.dx, y + o.dy];
    case "R90": return [-y, x];
    case "R180": return [-x, -y];
    case "R270": return [y, -x];
    case "Fx": return [x, -y];
    case "Fy": return [-x, y];
    case "Fyx": return [y, x];
    case "Fynx": return [-y, -x];
    case "Fv": return [2 * o.h - x, y];
    case "Fh": return [x, 2 * o.k - y];
    case "D": return [o.cx + o.k * (x - o.cx), o.cy + o.k * (y - o.cy)];
    default: throw new Error("unknown op " + o.t);
  }
}
V["g.transform"] = (p, params) => {
  const { shape, ops, vi } = p.data;
  const [a, b, c] = shape;
  assert.notEqual((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), 0, "non-degenerate triangle");
  const kind = params.kind || "translate";
  const want = { translate: ["T"], rotate: ["R90", "R180", "R270"], reflect: ["Fx", "Fy", "Fyx", "Fynx", "Fv", "Fh"], dilate: ["D"] }[kind];
  if (want) assert.ok(ops.length === 1 && want.includes(ops[0].t), "op matches skill");
  else assert.ok(ops.length >= 2, "composition has 2+ steps");
  let P = shape[vi];
  for (const o of ops) P = applyOp(P, o);
  assertTuple(p, P);
};
function classify(pts) {
  const s = [0, 1, 2, 3].map((i) => [pts[(i + 1) % 4][0] - pts[i][0], pts[(i + 1) % 4][1] - pts[i][1]]);
  const L = s.map(([x, y]) => x * x + y * y);
  const par = (u, v) => u[0] * v[1] - u[1] * v[0] === 0;
  const allRight = [0, 1, 2, 3].every((i) => s[i][0] * s[(i + 1) % 4][0] + s[i][1] * s[(i + 1) % 4][1] === 0);
  const pairs = (par(s[0], s[2]) ? 1 : 0) + (par(s[1], s[3]) ? 1 : 0);
  const equal4 = new Set(L).size === 1;
  if (pairs === 2) return allRight ? (equal4 ? "Square" : "Rectangle") : equal4 ? "Rhombus" : "Parallelogram";
  if (pairs === 1) return "Trapezoid";
  if ((L[0] === L[1] && L[2] === L[3]) || (L[1] === L[2] && L[3] === L[0])) return "Kite";
  return "Other";
}
V["g.quadClassify"] = (p) => {
  const { pts } = p.data;
  // simple (non-self-intersecting): all turns have the same sign
  const turns = [0, 1, 2, 3].map((i) => { const a = pts[i], b = pts[(i + 1) % 4], c = pts[(i + 2) % 4]; return Math.sign((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])); });
  assert.ok(turns.every((t) => t === turns[0] && t !== 0), "convex quadrilateral");
  const k = classify(pts);
  assert.notEqual(k, "Other");
  assert.equal(choiceText(p), k);
};
V["g.geoProb"] = (p) => {
  const d = p.data;
  let P;
  if (d.kind === "seg") { assert.ok(d.a >= 0 && d.b <= d.Lt && d.a < d.b); P = (d.b - d.a) / d.Lt; }
  else if (d.kind === "rect") { assert.ok(d.w < d.W && d.h < d.H); P = (d.w * d.h) / (d.W * d.H); }
  else if (d.kind === "tri") { assert.ok(d.w < d.W && d.h < d.H); P = (d.w * d.h) / 2 / (d.W * d.H); }
  else { assert.ok(2 * d.rad <= d.side); P = (PI * d.rad * d.rad) / (d.side * d.side); }
  assert.ok(P > 0 && P <= 1);
  assertNum(p, P);
};

/* ----------------------------------------------------------- shape checks */
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix"]);
const VISUALS = new Set(["objects", "tenframe", "dice", "fingers", "clock", "coins", "base10", "numberline", "fracbar", "fraccircle", "array", "areamodel", "grid", "shape", "shapes", "polygon", "rect", "circle", "solid", "angle", "lines", "righttri", "plane", "bars", "pictograph", "lineplot", "linegraph", "histogram", "boxplot", "scatter", "pie", "table", "tally", "spinner", "venn", "pattern", "ruler", "scale", "thermometer", "cup", "tree", "graph", "unitcircle", "vectors", "transform"]);
function dollarsBalanced(s) { return (s.replace(/\\\$/g, "").match(/\$/g) || []).length % 2 === 0; }
function checkAnswer(a, path = "a") {
  assert.ok(a && KINDS.has(a.kind), `${path}: bad kind ${a && a.kind}`);
  if (a.kind === "tuple") { assert.ok(a.items.length >= 1); a.items.forEach((it, k) => checkAnswer(it, `${path}.items[${k}]`)); }
  if (a.kind === "num") assert.ok(Number.isFinite(a.value), path + " value");
  if (a.kind === "frac") assert.ok(Number.isInteger(a.n) && Number.isInteger(a.d) && a.d > 1, path + " frac");
  if (a.kind === "expr") { assert.equal(typeof a.value, "string"); assert.ok(Array.isArray(a.vars)); if (a.noVars) assert.ok(Number.isFinite(ev(a.value)), path + " evaluates"); }
  if (a.kind === "eq") { assert.ok(a.value.includes("=")); assert.ok(Array.isArray(a.vars)); }
}
function shape(p, skill) {
  const ctx = `${skill.id}`;
  assert.equal(typeof p.q, "string"); assert.ok(p.q.trim().length > 0, ctx + " q");
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every((h) => typeof h === "string" && h.trim()), ctx + " hints");
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.trim()), ctx + " steps");
  assert.ok(p.data && typeof p.data === "object", ctx + " data");
  checkAnswer(p.a);
  const txt = JSON.stringify(p);
  assert.ok(!/NaN|undefined|\[object|Infinity|\$\{/.test(txt), ctx + " bad text: " + (txt.match(/.{0,50}(NaN|undefined|\[object|Infinity|\$\{).{0,20}/) || [""])[0]);
  for (const s of [p.q, ...p.hints, ...p.steps, ...(p.choices || []), p.a.display || ""]) assert.ok(dollarsBalanced(s), `${ctx}: unbalanced $ in ${s}`);
  assert.ok(!/\$\$/.test(p.q), "no display math");
  if (p.choices) {
    assert.equal(p.a.kind, "choice");
    assert.ok(p.choices.length >= 3 && p.choices.length <= 5, ctx + " choice count " + p.choices.length);
    assert.equal(new Set(p.choices).size, p.choices.length, ctx + " duplicate choices");
    assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, ctx + " index");
  } else assert.notEqual(p.a.kind, "choice");
  if (p.visual) assert.ok(VISUALS.has(p.visual.type), ctx + " visual " + p.visual.type);
}
// Pure multiple-choice generators: difficulty is the content tier, not number size.
const PROOF_TIER = { vert: 1, mid: 1, bis: 1, refl: 2, trans: 2, altInt: 2, corr: 2, lin: 3, cpctc: 3, subst: 3, add: 4, segAdd: 4, angAdd: 4, perp: 4, triSum: 5, sym: 5, div: 5 };
const DIFF = {
  "g.proofReason": (p) => PROOF_TIER[p.data.id],
  // harder when the second triangle uses the first triangle's (unstated) third angle
  "g.simAA": (p) => p.data.tri2.filter((v) => !p.data.tri1.includes(v)).length + (p.data.tri2.includes(180 - p.data.tri1[0] - p.data.tri1[1]) ? 2 : 0),
};
function sizeOf(p) {
  let s = 0;
  const walk = (v) => { if (typeof v === "number") s += Math.min(Math.abs(v), 1e5); else if (typeof v === "string") (v.match(/\d+/g) || []).forEach((d) => { s += Math.min(+d, 1e5); }); else if (v && typeof v === "object") Object.values(v).forEach(walk); };
  walk(p.data);
  return s + p.steps.join("").length / 20 + p.q.length / 20;
}

/* ------------------------------------------------------------------ tests */
test("geometry skill list is well formed", () => {
  const ids = new Set();
  const grades = new Set(GRADES.map((g) => g.id)), subjects = new Set(SUBJECTS.map((s) => s.id));
  for (const s of SKILLS) {
    assert.ok(!ids.has(s.id), "duplicate id " + s.id); ids.add(s.id);
    assert.ok(GENERATORS[s.gen], "missing generator " + s.gen);
    assert.ok(s.gen.startsWith("g."), "prefix " + s.gen);
    assert.ok(s.id.startsWith("geo-") && s.grade === "10", s.id + " id/grade");
    assert.ok(grades.has(s.grade) && subjects.has(s.subject), s.id + " grade/subject " + s.subject);
    assert.ok(s.name && s.topic && s.std, s.id + " fields");
  }
  for (const [id, g] of Object.entries(GENERATORS)) {
    assert.ok(typeof g.gen === "function", id);
    const L = typeof g.lesson === "function" ? g.lesson({}) : g.lesson;
    assert.ok(typeof L === "string" && L.length > 80 && dollarsBalanced(L) && !L.includes("$$"), id + " lesson");
    assert.ok(SKILLS.some((s) => s.gen === id), id + " unused");
    assert.ok(V[id], "no verifier for " + id);
  }
  assert.ok(SKILLS.length >= 35, "skill count " + SKILLS.length);
  assert.ok(SKILLS.some((s) => s.subject === "trig"), "trig skills present");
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
        if (seed <= 3) assert.deepEqual(g.gen(makeRng(`${skill.id}:${level}:${seed}`), level, skill.params || {}), p);
        tot += DIFF[skill.gen] ? DIFF[skill.gen](p) : sizeOf(p);
      }
      sizes[level] = tot / SEEDS;
    }
    assert.ok(sizes[5] > sizes[1], `${skill.id}: level 5 not harder than level 1 (${sizes[1].toFixed(1)} vs ${sizes[5].toFixed(1)})`);
  });
}
