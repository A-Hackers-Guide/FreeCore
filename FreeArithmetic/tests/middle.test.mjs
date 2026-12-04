// Tests for gen/middle.js (grades 6-8). Run: node --test "tests/*.test.mjs"
// Every skill x levels 1..5 x SEEDS seeds: shape checks + an independent
// recomputation of the answer from problem.data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { GENERATORS, SKILLS } from "../gen/middle.js";
import { makeRng } from "../engine/rng.js";
import { GRADES, SUBJECTS } from "../engine/contract.js";

const SEEDS = 200;
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix"]);
const VISUALS = new Set(["objects", "tenframe", "dice", "fingers", "clock", "coins", "base10", "numberline", "fracbar", "fraccircle", "array", "areamodel", "grid", "shape", "shapes", "polygon", "rect", "circle", "solid", "angle", "lines", "righttri", "plane", "bars", "pictograph", "lineplot", "linegraph", "histogram", "boxplot", "scatter", "pie", "table", "tally", "spinner", "venn", "pattern", "ruler", "scale", "thermometer", "cup", "tree", "graph", "unitcircle", "vectors", "transform"]);

/* ------------------------------------------------------------ independent helpers */

// Pratt-style evaluator (written separately from the generator's own helper).
function ev(src, scope = {}) {
  const toks = [];
  const re = /\s*(\d+\.?\d*(?:e[+-]?\d+)?|[a-z]+|[-+*/^(),])/gy;
  let m;
  while ((m = re.exec(src)) && m[0].length) toks.push(m[1]);
  if (toks.join("") !== src.replace(/\s+/g, "")) throw new Error("tokenize " + src);
  let i = 0;
  const BP = { "+": 10, "-": 10, "*": 20, "/": 20, "^": 40 };
  const fns = { abs: Math.abs, sqrt: Math.sqrt, cbrt: Math.cbrt };
  function nud(t) {
    if (/^\d/.test(t)) return parseFloat(t);
    if (t === "(") { const v = expr(0); if (toks[i++] !== ")") throw new Error(") expected in " + src); return v; }
    if (t === "-") return -expr(30);
    if (t === "+") return expr(30);
    if (t === "pi") return Math.PI;
    if (fns[t]) { if (toks[i++] !== "(") throw new Error("( expected"); const v = expr(0); i++; return fns[t](v); }
    if (/^[a-z]$/.test(t)) { if (!(t in scope)) throw new Error("unbound " + t + " in " + src); return scope[t]; }
    throw new Error("bad token " + t + " in " + src);
  }
  function expr(rbp) {
    let left = nud(toks[i++]);
    while (i < toks.length && BP[toks[i]] > rbp) {
      const op = toks[i++];
      const right = expr(op === "^" ? BP[op] - 1 : BP[op]);
      left = op === "+" ? left + right : op === "-" ? left - right : op === "*" ? left * right : op === "/" ? left / right : left ** right;
    }
    return left;
  }
  const v = expr(0);
  if (i !== toks.length) throw new Error("trailing tokens in " + src);
  return v;
}
const g = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
const lc = (a, b) => a / g(a, b) * b;
const rnear = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps * Math.max(Math.abs(a), Math.abs(b));
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));
const fv = (f) => (typeof f === "number" ? f : f.n / f.d);
function av(a) {
  if (a.kind === "num" || a.kind === "money") return a.value;
  if (a.kind === "frac") return a.n / a.d;
  throw new Error("not numeric: " + a.kind);
}
function eqNum(p, x, msg) {
  const v = av(p.a);
  assert.ok(near(v, x, 1e-9), `${msg || ""} expected ${x} got ${v} :: ${p.q}`);
}
const rounded = (x, dp) => Math.round(x * 10 ** dp + 1e-9 * Math.sign(x)) / 10 ** dp;
function eqRounded(p, x, dp, msg) {
  if (p.a.tol) eqNum(p, rounded(x, dp), msg); else eqNum(p, x, msg);
}
const chosen = (p) => p.choices[p.a.index];
const mean = (v) => v.reduce((s, x) => s + x, 0) / v.length;
function med(v) { const s = [...v].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; }
function quart(v) { const s = [...v].sort((a, b) => a - b); const n = s.length; const lo = s.slice(0, Math.floor(n / 2)), hi = s.slice(Math.ceil(n / 2)); return [med(lo), med(s), med(hi)]; }
const PTS = [[1.3, 0.7, 2.2], [-0.6, 1.9, 1.1], [2.7, -1.4, 0.45]];
function sameExpr(e1, e2, vars) {
  for (const pt of PTS) {
    const sc = {}; vars.forEach((v, k) => (sc[v] = pt[k % 3]));
    const a = ev(e1, sc), b = ev(e2, sc);
    if (!near(a, b, 1e-7)) return false;
  }
  return true;
}
const isSquare = (n) => n >= 0 && Math.round(Math.sqrt(n)) ** 2 === n;
const rhsOf = (eqv) => eqv.split("=")[1];

// substitution check for equation data {lhs, rhs, v}
function checkEq(p, x) {
  const { lhs, rhs, v } = p.data;
  const L = (t) => ev(lhs, { [v]: t }) - ev(rhs, { [v]: t });
  assert.ok(Math.abs(L(x)) < 1e-7, `not a solution x=${x}: ${p.q}`);
  assert.ok(Math.abs(L(x + 1)) > 1e-9, `solution not unique: ${p.q}`);
}
const OPS = { "<": (a, b) => a < b - 1e-9, ">": (a, b) => a > b + 1e-9, "<=": (a, b) => a <= b + 1e-9, ">=": (a, b) => a >= b - 1e-9 };
// inequality: answer set must coincide with the data inequality at test points
function checkIneq(p, a) {
  const { lhs, rhs, v, op } = p.data;
  const s = fv(a.value);
  for (const d of [-3, -1, -0.5, -0.01, 0, 0.01, 0.5, 1, 3]) {
    const t = s + d;
    const orig = OPS[op](ev(lhs, { [v]: t }), ev(rhs, { [v]: t }));
    const ans = OPS[a.op](t, s);
    assert.equal(orig, ans, `inequality mismatch at ${t}: ${p.q} -> ${a.v} ${a.op} ${s}`);
  }
  assert.equal(a.v, v);
}
function decimalDigits(n, d, k) { // n/d >= 0 -> "int.dddd" with k decimals (truncated)
  let s = String(Math.floor(n / d)) + "."; let rem = n % d;
  for (let i = 0; i < k; i++) { rem *= 10; s += Math.floor(rem / d); rem %= d; }
  return s;
}
const shoe = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const [a, b] = P[i], [c, d] = P[(i + 1) % P.length]; s += a * d - b * c; } return Math.abs(s) / 2; };
function pearson(P) {
  const xs = P.map((q) => q[0]), ys = P.map((q) => q[1]), mx = mean(xs), my = mean(ys);
  let a = 0, b = 0, c = 0;
  P.forEach(([x, y]) => { a += (x - mx) * (y - my); b += (x - mx) ** 2; c += (y - my) ** 2; });
  return a / Math.sqrt(b * c);
}
function transformPt(t, [x, y]) {
  if (t.kind === "translate") return [x + t.dx, y + t.dy];
  if (t.kind === "reflect") {
    if (t.line === "x-axis") return [x, -y];
    if (t.line === "y-axis") return [-x, y];
    if (t.line === "y=x") return [y, x];
    if (t.line === "y=-x") return [-y, -x];
    const k = Number(t.line.slice(2));
    return t.line[0] === "x" ? [k + (k - x), y] : [x, k + (k - y)];
  }
  if (t.kind === "rotate") { // rotate by deg counterclockwise using trig, then round
    const a = t.deg * Math.PI / 180;
    return [Math.round(x * Math.cos(a) - y * Math.sin(a)), Math.round(x * Math.sin(a) + y * Math.cos(a))];
  }
  const k = fv(t.k), cx = t.cx || 0, cy = t.cy || 0;
  return [cx + k * (x - cx), cy + k * (y - cy)];
}

/* ------------------------------------------------------------ per-generator verifiers */

const WRITE_REF = {
  sum: (v, a, b) => v + b, less: (v, a, b) => v - b, product: (v, a) => a * v, quot: (v, a) => v / a,
  timesPlus: (v, a, b) => a * v + b, lessTimes: (v, a, b) => a * v - b, decBy: (v, a, b) => b - v,
  timesSum: (v, a, b) => a * (v + b), sumOver: (v, a, b) => (v + b) / a, halfMinus: (v, a, b) => v / 2 - b,
  timesDiff: (v, a, b) => a * (v - b), tickets: (v, a, b) => a * v + b, older: (v, a, b) => a * v + b,
  sqPlus: (v, a) => v * v + a * v, prodSq: (v, a, b) => a * v * v - b, perim: (v, a, b) => 2 * v + 2 * b,
};
const FUNC_EQ = { "y = x^{2}": true, "x = y^{2}": false, "y = |x|": true, "x = |y|": false, "y = 3x - 1": true, "x = 4": false, "y = -2": true, "x^{2} + y^{2} = 25": false };
const PHRASE_OP = { "at least": ">=", "at most": "<=", "more than": ">", "fewer than": "<", "no more than": "<=", "a minimum of": ">=", "less than": "<", "greater than": ">" };
function isRationalItem(it) {
  switch (it.k) {
    case "int": case "frac": case "termdec": case "repdec": return true;
    case "sqrtPerfect": case "negSqrtPerfect": case "sqrtNon": return isSquare(it.rad);
    case "sqrtFrac": { const q = g(it.n, it.d); return isSquare(it.n / q) && isSquare(it.d / q); }
    case "sqrtProd": return isSquare(it.a * it.b);
    case "pi": case "nonrep": return false;
    default: throw new Error("unknown item " + it.k);
  }
}
function parseSci(s) { const m = /\$(-?[\d.]+) \\times 10\^\{(-?\d+)\}\$/.exec(s); assert.ok(m, "sci choice " + s); return [Number(m[1]), Number(m[2])]; }

const V = {
  "m.ratio"(p) {
    const d = p.data;
    if (d.mode === "simplify") { const k = g(d.a, d.b); assert.ok(p.a.accept.includes(`${d.a / k}:${d.b / k}`)); assert.ok(k > 1); }
    else if (d.mode === "equiv") { const v = d.vals.slice(); v[d.hide] = av(p.a); assert.equal(v[0] * v[3], v[1] * v[2]); }
    else { const tot = d.parts.reduce((s, x) => s + x, 0); eqNum(p, d.parts[d.ask] / tot); }
  },
  "m.ratioTable"(p) {
    const d = p.data;
    if (d.mode === "table") {
      eqNum(p, (d.hideRow ? d.b : d.a) * d.mults[d.hideCol]);
      p.visual.rows.forEach((row, i) => { if (row[0] !== "?") assert.ok(near(Number(row[0]), d.a * d.mults[i])); if (row[1] !== "?") assert.ok(near(Number(row[1]), d.b * d.mults[i])); });
    } else {
      const unit = d.gv / (d.given === "total" ? d.a + d.b : Math.abs(d.a - d.b));
      assert.ok(Number.isInteger(unit));
      eqNum(p, d.ask === "A" ? d.a * unit : d.ask === "B" ? d.b * unit : (d.a + d.b) * unit);
    }
  },
  "m.unitRate"(p) {
    const d = p.data;
    if (d.mode === "rate") eqNum(p, d.total / d.qty);
    else if (d.mode === "price") { assert.equal(p.a.kind, "money"); eqNum(p, Math.round((d.m ? d.totC / d.n * d.m : d.totC / d.n)) / 100); assert.equal(d.totC % d.n, 0); }
    else if (d.mode === "best") {
      const ups = d.offers.map((o) => o.costC / o.n);
      assert.equal(new Set(ups).size, ups.length, "unit prices must differ");
      const best = d.offers[ups.indexOf(Math.min(...ups))];
      assert.equal(chosen(p), best.label);
    } else eqNum(p, fv(d.x) / fv(d.y));
  },
  "m.percent"(p) {
    const d = p.data;
    if (d.mode === "bench" || d.mode === "of") eqNum(p, d.p * d.n / 100);
    else if (d.mode === "what") eqNum(p, d.part / d.whole * 100);
    else eqNum(p, d.part * 100 / d.p);
  },
  "m.percentChange"(p) {
    const d = p.data;
    if (d.mode === "change") eqNum(p, Math.abs(d.nw - d.old) / d.old * 100);
    else if (d.mode === "incdec") eqNum(p, d.changes.reduce((x, [pc, dir]) => x * (100 + dir * pc) / 100, d.orig));
    else { const pe = Math.abs(d.est - d.act) / d.act * 100; if (d.round) eqNum(p, rounded(pe, 1)); else eqNum(p, pe); }
  },
  "m.percentMoney"(p) {
    const d = p.data;
    if (d.mode === "interest") { const I = d.P * d.rate / 100 * d.t; eqNum(p, d.ask === "total" ? d.P + I : I); return; }
    const amt = d.C * d.p / 100;
    assert.ok(Number.isInteger(Math.round(amt * 1e6) / 1e6), "cents exact");
    if (d.ask === "percent") { eqNum(p, d.p); return; }
    const fin = d.mode === "discount" ? d.C - amt : d.C + amt;
    eqNum(p, (d.ask === "amount" ? amt : fin) / 100);
  },
  "m.fracDiv"(p) { eqNum(p, fv(p.data.x) / fv(p.data.y)); },
  "m.decimal"(p) {
    const { op, a, b } = p.data;
    eqNum(p, op === "add" ? a + b : op === "sub" ? a - b : op === "mul" ? a * b : a / b);
    if (op === "sub") assert.ok(a - b > 0);
  },
  "m.gcfLcm"(p) {
    const d = p.data, type = d.mode === "word" ? d.type : d.mode;
    eqNum(p, type === "gcf" ? d.nums.reduce(g) : d.nums.reduce(lc));
  },
  "m.intLine"(p) {
    const d = p.data;
    if (d.mode === "opposite") eqNum(p, (d.k % 2 ? -1 : 1) * fv(d.x));
    else if (d.mode === "abs") {
      const a = fv(d.a), b = fv(d.b);
      eqNum(p, { abs: Math.abs(a), negabs: -Math.abs(a), sum: Math.abs(a) + Math.abs(b), diff: Math.abs(a) - Math.abs(b), inside: Math.abs(a - b) }[d.t]);
    } else if (d.mode === "compare") { const x = fv(d.x), y = fv(d.y); assert.equal(p.a.value, Math.abs(x - y) < 1e-12 ? "=" : x < y ? "<" : ">"); }
    else if (d.mode === "order") {
      const s = d.vals.map(fv).sort((a, b) => (d.desc ? b - a : a - b));
      assert.equal(p.a.kind, "list"); assert.equal(p.a.items.length, s.length);
      p.a.items.forEach((it, k) => assert.ok(near(av(it), s[k])));
      assert.equal(new Set(s).size, s.length);
    } else { eqNum(p, fv(d.x)); assert.ok(near(p.visual.points[0].x, fv(d.x))); }
  },
  "m.coordPlane"(p) {
    const d = p.data;
    if (d.mode === "quadrant") {
      let x = fv(d.x), y = fv(d.y);
      if (d.refl === "x" || d.refl === "both") y = -y;
      if (d.refl === "y" || d.refl === "both") x = -x;
      const q = x === 0 || y === 0 ? "On an axis" : x > 0 ? (y > 0 ? "Quadrant I" : "Quadrant IV") : y > 0 ? "Quadrant II" : "Quadrant III";
      assert.equal(chosen(p), q);
    } else if (d.ask === "perim") {
      const xs = d.pts.map((q) => q[0]), ys = d.pts.map((q) => q[1]);
      eqNum(p, 2 * (Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys)));
    } else {
      const [a, b] = [d.p1.map(fv), d.p2.map(fv)];
      assert.ok(a[0] === b[0] || a[1] === b[1], "points share a coordinate");
      eqNum(p, Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]));
    }
  },
  "m.intOps"(p) { eqNum(p, ev(p.data.expr)); assert.ok(Number.isInteger(av(p.a))); },
  "m.ratOps"(p) {
    const d = p.data;
    if (d.mode === "word") { eqNum(p, ev(d.expr)); return; }
    const x = fv(d.x), y = fv(d.y);
    eqNum(p, d.op === "+" ? x + y : d.op === "-" ? x - y : d.op === "*" ? x * y : x / y);
  },
  "m.decExp"(p) {
    const d = p.data;
    if (d.mode === "toDec") { eqNum(p, d.n / d.d); assert.equal(p.a.frac, false); }
    else if (d.mode === "terminate") {
      let den = d.d / g(d.n, d.d); while (den % 2 === 0) den /= 2; while (den % 5 === 0) den /= 5;
      assert.equal(chosen(p), den === 1 ? "Terminating" : "Repeating");
    } else {
      const n = p.a.kind === "frac" ? p.a.n : p.a.value, dd = p.a.kind === "frac" ? p.a.d : 1;
      const want = `${d.ip}.${d.nonrep}${d.rep.repeat(8)}`;
      const got = decimalDigits(n, dd, want.split(".")[1].length);
      assert.equal(got, want, p.q);
    }
  },
  "m.exponents"(p) { eqNum(p, ev(p.data.expr)); },
  "m.expRules"(p) {
    const d = p.data;
    if (d.rule === "zeroneg") eqNum(p, ev(d.expr));
    else if (d.numeric) assert.ok(near(ev(d.expr), d.b ** av(p.a), 1e-9), p.q);
    else { assert.equal(p.a.kind, "expr"); assert.ok(sameExpr(p.a.value, d.expr, d.vars), `${p.a.value} vs ${d.expr}`); }
  },
  "m.roots"(p) {
    const d = p.data;
    if (d.mode === "square") { const x = av(p.a); assert.ok(x >= 0); assert.ok(near(x * x, fv(d.rad))); }
    else if (d.mode === "cube") { const x = av(p.a); assert.ok(near(x ** 3, fv(d.rad))); }
    else {
      const items = d.pw === 2 ? p.a.items : [p.a];
      if (d.pw === 2) { assert.equal(p.a.kind, "set"); assert.equal(items.length, 2); assert.ok(!near(av(items[0]), av(items[1]))); }
      for (const it of items) assert.ok(near(d.a * av(it) ** d.pw + d.c, fv(d.rhs)), p.q);
    }
  },
  "m.irrational"(p) {
    const d = p.data;
    if (d.mode === "classify") {
      assert.equal(d.items.length, p.choices.length);
      const want = d.ask === "rational";
      const hits = d.items.map((it) => isRationalItem(it) === want);
      assert.equal(hits.filter(Boolean).length, 1, p.q + JSON.stringify(d.items));
      assert.ok(hits[p.a.index]);
      d.items.forEach((it, k) => assert.equal(p.choices[k], `$${it.tex}$`));
    } else if (d.mode === "estimate") { assert.ok(!isSquare(d.n)); eqNum(p, rounded(Math.sqrt(d.n), d.dp)); }
    else {
      const root = d.cube ? Math.cbrt(d.n) : Math.sqrt(d.n);
      assert.ok(!near(root, Math.round(root)));
      const val = d.neg ? -root : root, lo = Math.floor(val);
      assert.equal(chosen(p), `$${lo}$ and $${lo + 1}$`);
    }
  },
  "m.sciNot"(p) {
    const d = p.data;
    if (d.mode === "toSci") {
      const std = Number(d.std.replace(/,/g, ""));
      assert.ok(d.c >= 1 && d.c < 10);
      if (p.a.kind === "num") assert.ok(rnear(d.c * 10 ** av(p.a), std, 1e-12));
      else { const [c, k] = parseSci(chosen(p)); assert.ok(c >= 1 && c < 10); assert.ok(rnear(c * 10 ** k, std, 1e-12)); p.choices.forEach((ch, i) => { if (i !== p.a.index) { const [c2, k2] = parseSci(ch); assert.ok(!rnear(c2 * 10 ** k2, std, 1e-12)); } }); }
    } else if (d.mode === "toStd") eqNum(p, d.c * 10 ** d.k);
    else if (d.mode === "compare") { const a = d.c1 * 10 ** d.k1, b = d.c2 * 10 ** d.k2; assert.equal(p.a.value, rnear(a, b, 1e-12) ? "=" : a < b ? "<" : ">"); }
    else {
      const val = d.op === "mul" ? d.c1 * d.c2 * 10 ** (d.k1 + d.k2) : d.c1 / d.c2 * 10 ** (d.k1 - d.k2);
      const [c, k] = parseSci(chosen(p)); assert.ok(c >= 1 && c < 10, chosen(p)); assert.ok(rnear(c * 10 ** k, val, 1e-9), `${chosen(p)} vs ${val}`);
      p.choices.forEach((ch, i) => { if (i !== p.a.index) { const [c2, k2] = parseSci(ch); assert.ok(!rnear(c2 * 10 ** k2, val, 1e-9)); } });
    }
  },
  "m.writeExpr"(p) {
    const { tpl, v, a, b } = p.data;
    for (const t of [1.7, -2.3, 4.1]) assert.ok(near(ev(p.a.value, { [v]: t }), WRITE_REF[tpl](t, a, b)), tpl);
    assert.deepEqual(p.a.vars, [v]);
  },
  "m.evalExpr"(p) { eqNum(p, ev(p.data.expr, p.data.scope)); },
  "m.likeTerms"(p) {
    const vars = p.data.vars;
    assert.ok(sameExpr(p.a.value, p.data.expr, vars));
    for (const v of vars) assert.ok((p.a.value.match(new RegExp(v, "g")) || []).length <= 1, "not combined: " + p.a.value);
    assert.ok(!p.a.value.includes("("));
  },
  "m.distribute"(p) {
    const d = p.data;
    if (d.mode === "equiv") {
      const ok = d.choiceExprs.map((e) => sameExpr(e, d.expr, ["x"]));
      assert.equal(ok.filter(Boolean).length, 1, JSON.stringify(d.choiceExprs));
      assert.ok(ok[p.a.index]);
      return;
    }
    assert.ok(sameExpr(p.a.value, d.expr, d.vars), `${p.a.value} vs ${d.expr}`);
    if (d.mode === "factor") {
      assert.equal(p.a.form, "factored"); assert.ok(p.a.value.startsWith(`${d.G0}*(`));
      const inner = (x, y) => ev(p.a.value, { x, y }) / d.G0;
      const c0 = inner(0, 0), cx = inner(1, 0) - c0, cy = inner(0, 1) - c0;
      assert.equal([cx, cy, c0].map((z) => Math.round(z)).reduce(g), 1, "GCF fully factored");
      assert.equal(Math.abs(d.G0), d.g);
    } else { assert.equal(p.a.form, "expanded"); assert.ok(!p.a.value.includes("(")); }
  },
  "m.eqOneStep"(p) { checkEq(p, av(p.a)); },
  "m.eqTwoStep"(p) { checkEq(p, av(p.a)); },
  "m.eqMulti"(p) { checkEq(p, av(p.a)); },
  "m.eqNumSol"(p) {
    const { lhs, rhs } = p.data, f = (x) => ev(lhs, { x }) - ev(rhs, { x });
    const s = f(1) - f(0); assert.ok(near(f(2) - f(1), s), "linear");
    const want = Math.abs(s) > 1e-9 ? "Exactly one solution" : Math.abs(f(0)) < 1e-9 ? "Infinitely many solutions" : "No solution";
    assert.equal(chosen(p), want);
  },
  "m.ineq"(p) {
    const d = p.data;
    if (d.mode === "write") {
      if (d.phrase) { assert.equal(p.a.op, PHRASE_OP[d.phrase]); assert.equal(fv(p.a.value), d.val); return; }
      const ray = p.visual.ray, s = fv(p.a.value);
      assert.ok(near(ray.from, s)); assert.equal(ray.open, p.a.op.length === 1); assert.equal(ray.dir, p.a.op[0] === ">" ? 1 : -1);
      return;
    }
    if (d.mode === "graph") {
      const { lhs, rhs, v, op } = d, f = (t) => ev(lhs, { [v]: t }) - ev(rhs, { [v]: t });
      const s = -f(0) / (f(1) - f(0));
      const open = !OPS[op](ev(lhs, { [v]: s }), ev(rhs, { [v]: s }));
      const dir = OPS[op](ev(lhs, { [v]: s + 1 }), ev(rhs, { [v]: s + 1 })) ? 1 : -1;
      const spec = d.specs[p.a.index];
      assert.ok(near(spec.at, s)); assert.equal(spec.open, open); assert.equal(spec.dir, dir);
      assert.equal(new Set(d.specs.map((q) => `${q.open}${q.dir}`)).size, d.specs.length);
      return;
    }
    assert.equal(p.a.kind, "ineq");
    checkIneq(p, p.a);
  },
  "m.proportional"(p) {
    const d = p.data;
    if (d.mode === "kTable") { d.rows.forEach(([x, y]) => eqNum(p, y / x)); }
    else if (d.mode === "kEq") { d.rows.forEach(([x, y]) => assert.ok(near(ev(rhsOf(p.a.value), { x }), y))); assert.ok(near(ev(rhsOf(p.a.value), { x: 0 }), 0)); }
    else if (d.mode === "kGraph") { d.pts.forEach(([x, y]) => eqNum(p, y / x)); }
    else if (d.mode === "isTable") {
      const prop = d.sets.map((s) => s.every(([x, y]) => near(y / x, s[0][1] / s[0][0])));
      assert.equal(prop.filter(Boolean).length, 1); assert.ok(prop[p.a.index]);
    } else eqNum(p, d.b / d.a * d.c);
  },
  "m.scale"(p) {
    const d = p.data;
    if (d.ask === "area") eqNum(p, d.w * d.s * d.h * d.s);
    else if (d.ask === "drawing") eqNum(p, d.actual * d.u / d.s);
    else eqNum(p, d.d / d.u * d.s);
  },
  "m.slope"(p) {
    const d = p.data;
    if (d.mode === "table") { const r = d.rows; const m = (r[1][1] - r[0][1]) / (r[1][0] - r[0][0]); for (let i = 1; i < r.length; i++) assert.ok(near((r[i][1] - r[i - 1][1]) / (r[i][0] - r[i - 1][0]), m)); eqNum(p, m); }
    else { const [[x1, y1], [x2, y2]] = d.pts; eqNum(p, (y2 - y1) / (x2 - x1)); }
  },
  "m.lineEq"(p) {
    const d = p.data;
    if (d.mode === "intercept") { const [[x1, y1], [x2, y2]] = d.pts; const m = (y2 - y1) / (x2 - x1); eqNum(p, y1 - m * x1); return; }
    assert.equal(p.a.kind, "eq"); assert.ok(p.a.value.startsWith("y="));
    const f = (x) => ev(rhsOf(p.a.value), { x });
    if (d.mode === "si") { assert.ok(near(f(d.pt[0]), d.pt[1])); assert.ok(near(f(1) - f(0), fv(d.m))); }
    else if (d.mode === "table") d.rows.forEach(([x, y]) => assert.ok(near(f(x), y)));
    else d.pts.forEach(([x, y]) => assert.ok(near(f(x), y), p.a.value));
  },
  "m.functions"(p) {
    const d = p.data;
    if (d.mode === "table") { if (d.ask === "x") assert.ok(near(ev(d.expr, { x: av(p.a) }), d.y)); else eqNum(p, ev(d.expr, { x: d.x })); }
    else if (d.mode === "isFunc") {
      let isF;
      if (d.eq) isF = FUNC_EQ[d.eq];
      else { const mp = new Map(); isF = true; for (const [x, y] of d.pairs) { if (mp.has(x) && mp.get(x) !== y) isF = false; mp.set(x, y); } }
      assert.equal(typeof isF, "boolean");
      assert.ok(chosen(p).startsWith(isF ? "Yes" : "No: an input"));
    } else if (d.mode === "compare") {
      const r = d.rows; const mA = (r[1][1] - r[0][1]) / (r[1][0] - r[0][0]); const bA = r[0][1] - mA * r[0][0];
      const [a, b] = d.ask === "rate" ? [mA, fv(d.mB)] : [bA, fv(d.bB)];
      assert.equal(chosen(p), near(a, b) ? "They are equal" : a > b ? "Function A" : "Function B");
    } else {
      const ys = [1, 2, 3, 4].map((x) => ev(d.expr, { x }));
      const lin = near(ys[2] - 2 * ys[1] + ys[0], 0) && near(ys[3] - 2 * ys[2] + ys[1], 0);
      assert.equal(chosen(p), lin ? "Linear" : "Nonlinear");
      if (d.rows) d.rows.forEach(([x, y]) => assert.ok(near(ev(d.expr, { x }), y)));
    }
  },
  "m.systems"(p) {
    const d = p.data, [[a1, b1, c1], [a2, b2, c2]] = d.eqs;
    const det = a1 * b2 - a2 * b1;
    if (d.method === "count") {
      let want;
      if (Math.abs(det) > 1e-9) want = "Exactly one solution";
      else { const consistent = Math.abs(a1 * c2 - a2 * c1) < 1e-9 && Math.abs(b1 * c2 - b2 * c1) < 1e-9; want = consistent ? "Infinitely many solutions" : "No solution"; }
      assert.equal(chosen(p), want);
      return;
    }
    assert.equal(p.a.kind, "tuple");
    const [x, y] = p.a.items.map(av);
    assert.ok(Math.abs(det) > 1e-9, "unique solution");
    assert.ok(near(a1 * x + b1 * y, c1) && near(a2 * x + b2 * y, c2), `(${x},${y}) not a solution: ${p.q}`);
  },
  "m.pythag"(p) {
    const d = p.data;
    let val;
    if (d.mode === "converse") {
      const right = d.sets.map((s) => { const [a, b, c] = [...s].sort((u, w) => u - w); return a * a + b * b === c * c; });
      assert.equal(right.filter(Boolean).length, 1); assert.ok(right[p.a.index]); return;
    }
    if (d.mode === "dist") val = Math.sqrt((d.p2[0] - d.p1[0]) ** 2 + (d.p2[1] - d.p1[1]) ** 2);
    else if (d.ask === "c") val = Math.sqrt(d.a ** 2 + d.b ** 2);
    else { assert.ok(d.c > d.a); val = Math.sqrt(d.c ** 2 - d.a ** 2); }
    if (d.round) { assert.ok(p.q.includes("nearest tenth")); eqNum(p, rounded(val, 1)); }
    else { assert.ok(near(val, Math.round(val))); eqNum(p, val); }
  },
  "m.transform"(p) {
    const img = transformPt(p.data.t, p.data.pt);
    assert.equal(p.a.kind, "tuple");
    p.a.items.forEach((it, k) => assert.ok(near(av(it), img[k]), `${JSON.stringify(p.data)} -> ${img}`));
  },
  "m.angles"(p) {
    const d = p.data;
    switch (d.kind) {
      case "comp": eqNum(p, 90 - d.a); break;
      case "supp": eqNum(p, 180 - d.a); break;
      case "adjacent": eqNum(p, d.tot - d.a); break;
      case "vert": case "algebra":
        if (d.rel === "vert") eqNum(p, d.a);
        else if (d.rel === "supp" && d.a != null) eqNum(p, 180 - d.a);
        else {
          const A1 = d.p1 * d.x + d.q1, A2 = d.p2 * d.x + d.q2;
          if (d.rel === "vertx") assert.equal(A1, A2); else assert.equal(A1 + A2, d.rel === "comp" ? 90 : 180);
          assert.ok(A1 > 0 && A2 > 0);
          eqNum(p, d.ask === "angle" ? A1 : d.x);
        }
        break;
      case "tri": if (d.ask === "x") { assert.equal((d.co[0] + d.co[1]) * av(p.a) + d.cs[0] + d.cs[1] + d.third, 180); } else eqNum(p, 180 - d.a - d.b); break;
      case "ext": assert.ok(near(d.e, d.a + d.b)); eqNum(p, d.ask === "int" ? d.e - d.a : d.a + d.b); break;
      case "parallel":
        if (d.ask === "x") { const A1 = d.p1 * d.x + d.q1, A2 = d.p2 * d.x + d.q2; assert.equal(d.rel === "eq" ? A1 - A2 : A1 + A2 - 180, 0); eqNum(p, d.x); }
        else eqNum(p, d.rel === "eq" ? d.a : 180 - d.a);
        break;
      default: throw new Error(d.kind);
    }
    if (p.a.kind === "num" && p.unit === "°") assert.ok(av(p.a) > 0 && av(p.a) < 360);
  },
  "m.area"(p) {
    const d = p.data;
    const f = { tri: (b, h) => b * h / 2, para: (b, h) => b * h, trap: (b, h) => (b + d.b2) / 2 * h };
    if (f[d.shape]) {
      if (d.ask === "area") eqNum(p, f[d.shape](d.b, d.h));
      else { assert.ok(near(f[d.shape](d.b, d.h), d.A)); eqNum(p, d.ask === "base" ? d.b : d.h); }
    } else if (d.shape === "composite") {
      eqNum(p, d.kind === "house" ? d.w * d.h + d.w * d.t / 2 : d.kind === "L" ? d.W * d.H - d.a * d.b : d.W * d.H - d.tb * d.th / 2);
    } else eqNum(p, shoe(d.pts));
  },
  "m.circle"(p) {
    const d = p.data;
    if (d.mode === "circ") eqNum(p, d.semi ? 3.14 * d.r + 2 * d.r : 2 * 3.14 * d.r);
    else if (d.mode === "area") eqNum(p, 3.14 * d.r * d.r / (d.semi ? 2 : 1));
    else if (d.mode === "exact") { assert.ok(p.a.exact); assert.ok(near(ev(p.a.value) / Math.PI, d.ask === "C" ? 2 * d.r : d.r * d.r)); }
    else if (d.ask === "r" && d.C) eqNum(p, d.C / (2 * d.pi));
    else { const r = d.t === "C" ? d.k / 2 : Math.sqrt(d.k); eqNum(p, d.ask === "d" ? 2 * r : r); }
  },
  "m.volume"(p) {
    const d = p.data;
    if (d.solid === "cubeFrac") eqNum(p, d.dims.map(fv).reduce((a, b) => a * b, 1));
    else if (d.solid === "prism") eqNum(p, d.ask === "h" ? d.V / (d.l * d.w) : d.l * d.w * d.h);
    else if (d.solid === "triPrism") eqNum(p, d.b * d.h / 2 * d.L);
    else {
      const c = d.solid === "cyl" ? d.r ** 2 * d.h : d.solid === "cone" ? d.r ** 2 * d.h / 3 : 4 / 3 * d.r ** 3;
      if (d.exact) { assert.equal(p.a.kind, "expr"); assert.ok(near(ev(p.a.value), c * Math.PI)); }
      else eqNum(p, rounded(c * 3.14, 1));
    }
  },
  "m.surfaceArea"(p) {
    const d = p.data;
    if (d.solid === "cyl") { const c = 2 * d.r * d.r + 2 * d.r * d.h; if (d.exact) assert.ok(near(ev(p.a.value), c * Math.PI)); else eqNum(p, rounded(c * 3.14, 1)); }
    else if (d.solid === "cube") eqNum(p, 6 * d.s ** 2);
    else if (d.solid === "prism") eqNum(p, 2 * (d.l * d.w + d.l * d.h + d.w * d.h));
    else if (d.solid === "open") eqNum(p, d.l * d.w + 2 * d.h * (d.l + d.w));
    else { assert.equal(d.a ** 2 + d.b ** 2, d.c ** 2); eqNum(p, d.a * d.b + (d.a + d.b + d.c) * d.L); }
  },
  "m.stats"(p) {
    const d = p.data;
    switch (d.stat) {
      case "mean": eqNum(p, mean(d.vals)); break;
      case "missing": eqNum(p, d.target * d.n - d.known.reduce((s, x) => s + x, 0)); break;
      case "median": eqNum(p, med(d.vals)); break;
      case "modeRange": {
        if (d.ask === "range") eqNum(p, Math.max(...d.vals) - Math.min(...d.vals));
        else { const c = {}; d.vals.forEach((v) => (c[v] = (c[v] || 0) + 1)); const mx = Math.max(...Object.values(c)); const modes = Object.keys(c).filter((k) => c[k] === mx); assert.equal(modes.length, 1, "unique mode"); eqNum(p, Number(modes[0])); }
        break;
      }
      case "mad": { const m = mean(d.vals); eqNum(p, mean(d.vals.map((v) => Math.abs(v - m)))); break; }
      case "iqr": { const [q1, , q3] = quart(d.vals); eqNum(p, q3 - q1); break; }
      default: throw new Error(d.stat);
    }
  },
  "m.boxplot"(p) {
    const d = p.data;
    if (d.mode === "read") {
      const [a, b, c, e, f] = d.five; assert.ok(a < b && b < c && c < e && e < f);
      eqNum(p, { median: c, min: a, max: f, q1: b, q3: e, range: f - a, iqr: e - b, "above-q3": 25, "below-median": 50, between: 50, "above-q1": 75 }[d.ask]);
    } else if (d.mode === "summary") { const [q1, m, q3] = quart(d.vals); eqNum(p, { q1, median: m, q3 }[d.ask]); }
    else {
      const [q1, , q3] = quart(d.vals), i = q3 - q1;
      const outs = d.vals.filter((v) => v < q1 - 1.5 * i || v > q3 + 1.5 * i);
      assert.equal(outs.length, 1); assert.equal(Number(chosen(p)), outs[0]);
    }
  },
  "m.dataDisplay"(p) {
    const d = p.data;
    if (d.kind === "lineplot") {
      const v = d.vals;
      const c = {}; v.forEach((x) => (c[x] = (c[x] || 0) + 1));
      const mx = Math.max(...Object.values(c)), modes = Object.keys(c).filter((k) => c[k] === mx);
      if (d.ask === "mode") assert.equal(modes.length, 1);
      eqNum(p, { count: c[d.v] || 0, greater: v.filter((x) => x > d.v).length, mode: Number(modes[0]), median: med(v), mean: mean(v) }[d.ask]);
      assert.deepEqual([...p.visual.values].sort(), [...v].sort());
    } else {
      const c = d.counts, tot = c.reduce((s, x) => s + x, 0);
      eqNum(p, { bin: c[d.i], total: tot, atleast: c.slice(d.i).reduce((s, x) => s + x, 0), fewer: c.slice(0, d.i).reduce((s, x) => s + x, 0), percent: c[d.i] / tot * 100 }[d.ask]);
    }
  },
  "m.sampling"(p) { const d = p.data; if (d.mode === "predict") { eqNum(p, d.c * d.P / d.s); assert.ok(Number.isInteger(av(p.a))); } else eqNum(p, (d.mB - d.mA) / d.mad); },
  "m.prob"(p) {
    const d = p.data;
    switch (d.mode) {
      case "simple": case "complement": {
        if (d.p != null) { eqNum(p, d.pct ? 100 - d.p : 1 - d.p); break; }
        const fav = d.outcomes.filter((o) => d.fav.includes(o)).length, tot = d.outcomes.length;
        assert.ok(fav > 0 && fav < tot);
        eqNum(p, (d.not ? tot - fav : fav) / tot);
        break;
      }
      case "compound": eqNum(p, d.events.reduce((s, e) => s * e.fav / e.total, 1)); break;
      case "space": eqNum(p, d.sizes.reduce((a, b) => a * b, 1)); break;
      case "experimental": { assert.equal(d.counts.reduce((s, x) => s + x, 0), d.trials); const e = d.counts[d.i] / d.trials; eqNum(p, d.diff ? Math.abs(e - 1 / d.k) : e); break; }
      case "expected": eqNum(p, d.fav / d.total * d.trials); assert.ok(Number.isInteger(av(p.a))); break;
      default: throw new Error(d.mode);
    }
    if (p.a.kind === "frac") assert.ok(av(p.a) > 0 && av(p.a) < 1);
  },
  "m.scatter"(p) {
    const d = p.data;
    if (d.mode === "assoc") {
      const r = pearson(d.points), c = chosen(p);
      if (c.startsWith("Positive")) assert.ok(r > 0.7, `r=${r}`); else if (c.startsWith("Negative")) assert.ok(r < -0.7, `r=${r}`); else assert.ok(Math.abs(r) < 0.25, `r=${r}`);
    } else if (d.mode === "predict") eqNum(p, d.m * d.x + d.b);
    else { const [[x1, y1], [x2, y2]] = d.pts; eqNum(p, (y2 - y1) / (x2 - x1)); }
  },
  "m.bivariate"(p) {
    const d = p.data, c = d.cells;
    const R = [c[0][0] + c[0][1], c[1][0] + c[1][1]], C = [c[0][0] + c[1][0], c[0][1] + c[1][1]], T = R[0] + R[1];
    const full = [[c[0][0], c[0][1], R[0]], [c[1][0], c[1][1], R[1]], [C[0], C[1], T]];
    if (d.mode === "missing") { eqNum(p, full[d.hide[0]][d.hide[1]]); return; }
    const { type, i, j } = d.ask;
    if (type === "totalpct") eqNum(p, c[i][j] / T * 100);
    else if (type === "rowpct" || type === "colpct") { assert.ok(p.a.tol && /nearest tenth/.test(p.q)); eqNum(p, rounded(c[i][j] / (type === "rowpct" ? R[i] : C[j]) * 100, 1)); }
    else eqNum(p, c[i][j] / (type === "total" ? T : type === "row" ? R[i] : C[j]));
  },
};

/* ------------------------------------------------------------ shape checks */

const BAD = /NaN|undefined|\[object|Infinity|null/;
const CTRL = /[\x00-\x08\x0b\x0c\x0e-\x1f\t\r]/;
function checkText(s, where) {
  assert.equal(typeof s, "string", where);
  assert.ok(s.trim().length > 0, "empty " + where);
  assert.ok(!BAD.test(s), `bad token in ${where}: ${s}`);
  assert.ok(!CTRL.test(s), `control char (bad escape?) in ${where}: ${JSON.stringify(s)}`);
  const dollars = (s.match(/(?<!\\)\$/g) || []).length;
  assert.equal(dollars % 2, 0, `unbalanced $ in ${where}: ${s}`);
}
function checkAnswer(a, where) {
  assert.ok(a && KINDS.has(a.kind), `bad answer kind ${a && a.kind} ${where}`);
  if (a.display) checkText(a.display, where + " display");
  switch (a.kind) {
    case "num": case "money": assert.ok(Number.isFinite(a.value), where); break;
    case "frac": assert.ok(Number.isInteger(a.n) && Number.isInteger(a.d) && a.d > 1 && g(a.n, a.d) === 1, `frac not simplest ${JSON.stringify(a)}`); break;
    case "set": case "list": case "tuple": assert.ok(a.items.length >= 1); a.items.forEach((it) => checkAnswer(it, where)); break;
    case "expr": {
      const sc = {}; (a.vars || []).forEach((v, i) => (sc[v] = 1.37 + i * 0.61));
      assert.ok(Number.isFinite(ev(a.value, sc)), "expr eval " + a.value);
      break;
    }
    case "eq": assert.ok(/^y=/.test(a.value)); assert.ok(Number.isFinite(ev(rhsOf(a.value), { x: 1.3 }))); break;
    case "ineq": assert.ok(["<", ">", "<=", ">="].includes(a.op)); assert.ok(Number.isFinite(fv(a.value))); break;
    case "compare": assert.ok(["<", ">", "="].includes(a.value)); break;
    case "text": assert.ok(a.accept.length > 0); break;
    default: break;
  }
}
function checkProblem(p, skill, level) {
  const where = `${skill.id} L${level}`;
  checkText(p.q, where + " q");
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 1, where + " hints");
  p.hints.forEach((h) => checkText(h, where + " hint"));
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1, where + " steps");
  p.steps.forEach((s) => checkText(s, where + " step"));
  assert.ok(p.data && typeof p.data === "object", where + " data");
  if (p.unit !== undefined) checkText(p.unit, where + " unit");
  if (p.prompt !== undefined) checkText(p.prompt, where + " prompt");
  checkAnswer(p.a, where);
  if (p.a.kind === "choice") {
    assert.ok(Array.isArray(p.choices) && p.choices.length >= 3 && p.choices.length <= 5, `${where} needs 3-5 choices, got ${p.choices && p.choices.length}`);
    assert.equal(new Set(p.choices).size, p.choices.length, where + " duplicate choices");
    assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length);
    p.choices.forEach((c) => checkText(c, where + " choice"));
  } else assert.equal(p.choices, undefined, where + " choices without choice answer");
  if (p.visual !== undefined) {
    assert.ok(VISUALS.has(p.visual.type), where + " visual " + p.visual.type);
    assert.ok(!BAD.test(JSON.stringify(p.visual)), where + " visual has bad values");
  }
}

// rough difficulty measure from the problem data and question
function complexity(p) {
  let s = 0;
  (function walk(o) {
    if (typeof o === "number") { s += Math.log10(1 + Math.abs(o)) + (o < 0 ? 0.7 : 0) + (Number.isInteger(o) ? 0 : 0.7); return; }
    if (typeof o === "string") { s += 0.02 * o.length; return; }
    if (Array.isArray(o)) { s += 0.2 * o.length; o.forEach(walk); return; }
    if (o && typeof o === "object") Object.values(o).forEach(walk);
  })(p.data);
  s += 1.5 * (p.q.match(/frac/g) || []).length + (p.a.tol ? 2 : 0);
  return s + p.q.length / 60;
}
// generator-specific measures where the data alone hides the difficulty
const DIFF = {
  // whole-expression simplification (L3+) is harder than reading off one exponent; more variables and negatives add work
  "m.expRules": (p) => (p.data.numeric ? 0 : 3) + 2 * (p.data.vars ? p.data.vars.length : 0) + (p.data.expr.match(/-/g) || []).length + p.q.length / 60,
  // deciding whether an equation defines a function is the hardest variant
  "m.functions": (p) => complexity(p) + (p.data.eq ? 12 : 0) + (/\^/.test(p.data.expr || "") ? 1.5 : 0),
};

/* ------------------------------------------------------------ tests */

let check = null, answerToInput = null;
if (existsSync(new URL("../engine/check.js", import.meta.url))) {
  try { ({ check, answerToInput } = await import("../engine/check.js")); } catch { check = null; }
}

test("skills are well formed", () => {
  const ids = new Set();
  const grades = new Set(GRADES.map((x) => x.id)), subjects = new Set(SUBJECTS.map((x) => x.id));
  for (const s of SKILLS) {
    assert.ok(!ids.has(s.id), "duplicate id " + s.id); ids.add(s.id);
    assert.ok(/^g[678]-/.test(s.id), s.id);
    assert.ok(["6", "7", "8"].includes(s.grade) && grades.has(s.grade), s.id);
    assert.equal(s.id[1], s.grade, "id prefix matches grade " + s.id);
    assert.ok(subjects.has(s.subject), "subject " + s.subject);
    assert.ok(GENERATORS[s.gen], "missing generator " + s.gen);
    assert.ok(s.gen.startsWith("m."));
    assert.ok(s.name && s.topic && s.std, s.id);
    const L = GENERATORS[s.gen].lesson;
    const txt = typeof L === "function" ? L(s.params) : L;
    checkText(txt, s.id + " lesson");
    assert.ok(txt.length > 80, s.id + " lesson too short");
  }
  for (const id of Object.keys(GENERATORS)) {
    assert.ok(id.startsWith("m."));
    assert.ok(V[id], "no verifier for " + id);
    assert.ok(SKILLS.some((s) => s.gen === id), "unused generator " + id);
  }
});

for (const skill of SKILLS) {
  test(`${skill.id}: shape, answers, difficulty`, () => {
    const gen = GENERATORS[skill.gen];
    const comp = [];
    for (let level = 1; level <= 5; level++) {
      let c = 0;
      for (let seed = 0; seed < SEEDS; seed++) {
        const r = makeRng(`${skill.id}:${level}:${seed}`);
        const p = gen.gen(r, level, skill.params);
        try {
          checkProblem(p, skill, level);
          V[skill.gen](p, skill, level);
          if (skill.fact) assert.ok(p.a.kind === "num" && String(p.a.value).length <= 7, "fact answers are short numbers");
          if (check && answerToInput) { const res = check(answerToInput(p.a), p.a); assert.ok(res && res.ok, `check(answerToInput(a)) failed: ${answerToInput(p.a)} ${JSON.stringify(p.a)} ${res && res.msg}`); }
        } catch (e) {
          e.message = `[${skill.id} L${level} seed ${seed}] ${e.message}\n  q: ${p.q}\n  a: ${JSON.stringify(p.a)}\n  data: ${JSON.stringify(p.data)}`;
          throw e;
        }
        c += (DIFF[skill.gen] || complexity)(p);
      }
      comp.push(c / SEEDS);
    }
    assert.ok(comp[4] > comp[0], `${skill.id}: level 5 should be harder than level 1 (${comp.map((x) => x.toFixed(2)).join(", ")})`);
  });
}

test("generators are deterministic", () => {
  for (const s of SKILLS) {
    const a = JSON.stringify(GENERATORS[s.gen].gen(makeRng(42), 3, s.params));
    const b = JSON.stringify(GENERATORS[s.gen].gen(makeRng(42), 3, s.params));
    assert.equal(a, b, s.id);
  }
});
