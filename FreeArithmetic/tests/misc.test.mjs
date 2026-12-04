// Tests for gen/misc.js. Every skill x levels 1..5 x 200 seeds: shape checks and an
// INDEPENDENT recomputation of the answer from problem.data (different formulas,
// brute force, simulation, back-substitution).
//   node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { GENERATORS, SKILLS, COND_BANK } from "../gen/misc.js";
import { makeRng } from "../engine/rng.js";
import { GRADES, SUBJECTS } from "../engine/contract.js";

const SEEDS = 200;
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix"]);
const VISUALS = new Set(["objects", "tenframe", "dice", "fingers", "clock", "coins", "base10", "numberline", "fracbar", "fraccircle", "array", "areamodel", "grid", "shape", "shapes", "polygon", "rect", "circle", "solid", "angle", "lines", "righttri", "plane", "bars", "pictograph", "lineplot", "linegraph", "histogram", "boxplot", "scatter", "pie", "table", "tally", "spinner", "venn", "pattern", "ruler", "scale", "thermometer", "cup", "tree", "graph", "unitcircle", "vectors", "transform"]);

/* ------------------------------------------------------------ helpers */
const near = (a, b, tol = 1e-9, msg = "") => assert.ok(Math.abs(a - b) <= tol + 1e-9, `${msg} expected ${b}, got ${a} (tol ${tol})`);
const numOf = (a) => (a.kind === "frac" ? a.n / a.d : a.value);
const g = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
const fracIs = (a, num, den) => {
  if (a.kind === "num") { assert.equal(den !== 0 && (num / den), a.value); return; }
  assert.equal(a.kind, "frac");
  assert.equal(a.n * den, num * a.d, `fraction ${a.n}/${a.d} != ${num}/${den}`);
  assert.equal(g(a.n, a.d), 1, "fraction not simplest");
};
const choiceText = (p) => p.choices[p.a.index];
const sumA = (x) => x.reduce((s, v) => s + v, 0);
const fact = (n) => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
const PASCAL = [[1]]; for (let i = 1; i <= 40; i++) { PASCAL[i] = [1]; for (let j = 1; j < i; j++) PASCAL[i][j] = PASCAL[i - 1][j - 1] + PASCAL[i - 1][j]; PASCAL[i][i] = 1; }
const C = (n, k) => (k < 0 || k > n ? 0 : PASCAL[n][k]);
const popcount = (m) => { let c = 0; while (m) { c += m & 1; m >>= 1; } return c; };
// Standard normal CDF by Simpson integration (independent of the generator's erf).
function Phi(z) {
  const lo = -12, n = 4000, h = (z - lo) / n, f = (x) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
  let s = f(lo) + f(z);
  for (let i = 1; i < n; i++) s += f(lo + i * h) * (i % 2 ? 4 : 2);
  return (s * h) / 3;
}
const expT = (x) => { let s = 1, t = 1; for (let k = 1; k < 200; k++) { t *= x / k; s += t; } return s; };
const isPrimeBF = (n) => { if (n < 2) return false; for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };
const divs = (n) => { const o = []; for (let d = 1; d <= n; d++) if (n % d === 0) o.push(d); return o; };
const modB = (a, n) => ((a % n) + n) % n;
const sortN = (a) => a.slice().sort((x, y) => x - y);
const itemsOf = (a) => a.items.map((x) => x.value);
const matEq = (A, B, tol = 1e-9) => { assert.equal(A.length, B.length); A.forEach((row, i) => { assert.equal(row.length, B[i].length); row.forEach((x, j) => near(x, B[i][j], tol, `entry ${i},${j}`)); }); };
function detLeibniz(M) {
  const n = M.length, idx = [...Array(n).keys()];
  let total = 0;
  const perm = (arr, k) => {
    if (k === n) { let inv = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (arr[i] > arr[j]) inv++; let p = inv % 2 ? -1 : 1; for (let i = 0; i < n; i++) p *= M[i][arr[i]]; total += p; return; }
    for (let i = k; i < n; i++) { [arr[k], arr[i]] = [arr[i], arr[k]]; perm(arr, k + 1); [arr[k], arr[i]] = [arr[i], arr[k]]; }
  };
  perm(idx, 0);
  return total;
}
function rankFloat(M) {
  const A = M.map((r) => r.slice()); const m = A.length, n = A[0].length; let rk = 0;
  for (let c = 0; c < n && rk < m; c++) {
    let p = rk; for (let i = rk; i < m; i++) if (Math.abs(A[i][c]) > Math.abs(A[p][c])) p = i;
    if (Math.abs(A[p][c]) < 1e-9) continue;
    [A[p], A[rk]] = [A[rk], A[p]];
    for (let i = 0; i < m; i++) if (i !== rk) { const f = A[i][c] / A[rk][c]; for (let j = 0; j < n; j++) A[i][j] -= f * A[rk][j]; }
    rk++;
  }
  return rk;
}
function lev(e, env) {
  const [op, a, b] = e;
  if (op === "var") return env[a];
  if (op === "not") return !lev(a, env);
  const x = lev(a, env), y = lev(b, env);
  return { and: x && y, or: x || y, imp: !x || y, iff: x === y }[op];
}
const ENVS3 = []; for (let m = 0; m < 8; m++) ENVS3.push({ p: !!(m & 4), q: !!(m & 2), r: !!(m & 1) });
const degOf = (gr) => { const d = {}; gr.nodes.forEach((v) => (d[v] = 0)); gr.edges.forEach(([u, v]) => { d[u]++; d[v]++; }); return d; };
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/* ------------------------------------------------- independent verifiers */
const V = {
  "x.variance"(p) {
    const xs = p.data.values, n = xs.length, m = sumA(xs) / n, s2 = sumA(xs.map((x) => x * x));
    const v = p.data.sample ? (s2 - n * m * m) / (n - 1) : s2 / n - m * m;
    near(p.a.value, p.data.what === "var" ? v : Math.sqrt(v), 0.0051);
  },
  "x.zScore"(p) {
    const d = p.data;
    if (d.mode === "compare") { const z1 = (d.x1 - d.m1) / d.s1, z2 = (d.x2 - d.m2) / d.s2; assert.ok(Math.abs(z1 - z2) >= 0.5); assert.equal(choiceText(p), `${z1 > z2 ? d.names[0] : d.names[1]} did relatively better`); }
    else if (d.mode === "x") near(p.a.value, d.mu + d.z * d.sigma);
    else near(p.a.value, (d.x - d.mu) / d.sigma, p.a.tol ? 0.0051 : 1e-9);
  },
  "x.empiricalRule"(p) {
    const cum = { "-4": 0, "-3": 0.15, "-2": 2.5, "-1": 16, 0: 50, 1: 84, 2: 97.5, 3: 99.85, 4: 100 };
    const pc = cum[p.data.b] - cum[p.data.a];
    if (p.data.total) { near(p.a.value, p.data.total * pc / 100, 1e-6); assert.ok(Number.isInteger(Math.round(p.a.value * 1e6) / 1e6)); }
    else near(p.a.value, pc, 1e-6);
  },
  "x.normalPercentile"(p) {
    const d = p.data, z = (x) => (x - d.mu) / d.sigma;
    let v;
    if (d.z1 !== undefined) v = Phi(d.z1);
    else if (d.mode === "below") v = Phi(z(d.x1));
    else if (d.mode === "above") v = 1 - Phi(z(d.x1));
    else { assert.ok(d.x2 > d.x1); v = Phi(z(d.x2)) - Phi(z(d.x1)); }
    near(p.a.value, v * 100, 0.051);
  },
  "x.twoWay"(p) {
    const { cells, i, j, mode } = p.data;
    const rt = cells.map(sumA), ct = [0, 1].map((c) => sumA(cells.map((r) => r[c]))), T = sumA(rt);
    const [num, den] = { row: [rt[i], T], and: [cells[i][j], T], colGivenRow: [cells[i][j], rt[i]], rowGivenCol: [cells[i][j], ct[j]], or: [rt[i] + ct[j] - cells[i][j], T] }[mode];
    fracIs(p.a, num, den);
  },
  "x.independence"(p) {
    const d = p.data;
    let ind;
    if (d.mode === "probs") ind = Math.abs(d.pab - d.pa * d.pb) < 1e-9;
    else { const c = d.cells, T = sumA(c.flat()); ind = c[0][0] * T === (c[0][0] + c[0][1]) * (c[0][0] + c[1][0]); }
    const t = choiceText(p);
    if (ind) assert.ok(t.startsWith("Independent") && t.includes("= P(A)"), t);
    else assert.ok(t.startsWith("Not independent") && t.includes("\\ne P(A)"), t);
  },
  "x.additionRule"(p) {
    const d = p.data;
    if (d.mode === "spinner") { let c = 0; for (let x = 1; x <= d.n; x++) if (x < d.k1 || x > d.k2) c++; fracIs(p.a, c, d.n); }
    else if (d.mode === "cards") {
      const P = { heart: (s) => s === "H", red: (s) => s === "H" || s === "D", spade: (s) => s === "S", black: (s) => s === "S" || s === "C", face: (s, k) => k >= 11, king: (s, k) => k === 13, ace: (s, k) => k === 1, even: (s, k) => k <= 10 && k % 2 === 0, low: (s, k) => k >= 2 && k <= 4 };
      let c = 0; for (const s of "HDCS") for (let k = 1; k <= 13; k++) if (P[d.e1](s, k) || P[d.e2](s, k)) c++;
      fracIs(p.a, c, 52);
    } else if (d.mode === "multiples") { let c = 0; for (let x = 1; x <= d.n; x++) if (x % d.m1 === 0 || x % d.m2 === 0) c++; fracIs(p.a, c, d.n); }
    else if (d.mode === "or") near(p.a.value, d.pa + d.pb - d.pab);
    else { near(p.a.value, d.pa + d.pb - d.pu); assert.ok(p.a.value > 0); }
  },
  "x.multRule"(p) {
    const d = p.data;
    if (d.mode === "coinDie") return fracIs(p.a, 1, 2 * d.n);
    const bag = []; d.counts.forEach((c, i) => { for (let k = 0; k < c; k++) bag.push(i); });
    let good = 0, tot = 0;
    for (let x = 0; x < bag.length; x++) for (let y = 0; y < bag.length; y++) {
      if (d.mode !== "with" && x === y) continue;
      tot++;
      if (d.mode === "same" ? bag[x] === bag[y] : bag[x] === d.i1 && bag[y] === d.i2) good++;
    }
    fracIs(p.a, good, tot);
  },
  "x.permComb"(p) {
    const d = p.data;
    let v;
    if (d.mode === "perm") v = fact(d.n) / fact(d.n - d.k);
    else if (d.mode === "comb") v = C(d.n, d.k);
    else if (d.kind === "pair") { let c = 0; for (let a = 0; a < d.n; a++) for (let b = 0; b < d.n; b++) if (a !== b && (d.order || a < b)) c++; v = c; }
    else if (d.kind === "letters") { const cnt = {}; for (const ch of d.word) cnt[ch] = (cnt[ch] || 0) + 1; let rem = d.word.length; v = 1; for (const c of Object.values(cnt)) { v *= C(rem, c); rem -= c; } }
    else if (d.kind === "twoGroups") v = C(d.g, d.kg) * C(d.b, d.kb);
    else if (d.kind === "atLeast") { const N = d.a + d.b; v = 0; for (let m = 0; m < 1 << N; m++) if (popcount(m) === d.k && (m & ((1 << d.a) - 1))) v++; }
    else v = d.n * C(d.n - 1, d.k);
    assert.equal(p.a.value, v);
  },
  "x.binomial"(p) {
    const { n, p: pr, k, mode } = p.data;
    let dist = [1];
    for (let t = 0; t < n; t++) { const nd = Array(dist.length + 1).fill(0); dist.forEach((q, i) => { nd[i] += q * (1 - pr); nd[i + 1] += q * pr; }); dist = nd; }
    const v = mode === "eq" ? dist[k] : mode === "le" ? sumA(dist.slice(0, k + 1)) : sumA(dist.slice(k));
    near(p.a.value, v, 0.000051);
  },
  "x.expectedValue"(p) {
    const d = p.data;
    if (d.mode === "spinner") near(numOf(p.a), sumA(d.vals) / d.vals.length, 1e-9);
    else if (d.mode === "table") { near(sumA(d.ps), 1, 1e-9); assert.ok(d.ps.every((x) => x > 0)); near(p.a.value, sumA(d.xs.map((x, i) => x * d.ps[i]))); }
    else if (d.mode === "game") near(p.a.value, d.p * d.prize - d.cost);
    else near(p.a.value, sumA(d.prizes.map((x, i) => x * d.counts[i])) / d.tickets - d.price);
  },
  "x.geomProb"(p) {
    const d = p.data;
    if (d.mode === "segment") fracIs(p.a, d.b - d.a, d.L);
    else if (d.mode === "squares") fracIs(p.a, d.t * d.t, d.s * d.s);
    else if (d.mode === "ring") fracIs(p.a, d.R * d.R - d.q * d.q, d.R * d.R);
    else { assert.ok(2 * d.rad <= Math.min(d.w, d.h)); near(p.a.value, Math.PI * d.rad ** 2 / (d.w * d.h), 0.00051); }
  },
  "x.regression"(p) {
    const pts = p.data.pts, n = pts.length;
    const Sx = sumA(pts.map((q) => q[0])), Sy = sumA(pts.map((q) => q[1])), Sxx = sumA(pts.map((q) => q[0] ** 2)), Sxy = sumA(pts.map((q) => q[0] * q[1]));
    const det = n * Sxx - Sx * Sx, b0 = (Sy * Sxx - Sx * Sxy) / det, b1 = (n * Sxy - Sx * Sy) / det;
    const v = p.data.ask === "slope" ? b1 : p.data.ask === "intercept" ? b0 : b0 + b1 * p.data.x0;
    near(p.a.value, v, 0.0051);
  },
  "x.correlation"(p) {
    const d = p.data;
    if (d.mode === "interpret") {
      const t = choiceText(p), s = Math.abs(d.r) >= 0.85 ? "strong" : Math.abs(d.r) >= 0.35 ? "weak" : "none";
      assert.ok(!/causes/.test(t));
      if (s === "none") assert.ok(t.includes("little or no"), t);
      else assert.ok(t.includes(`${s} ${d.r > 0 ? "positive" : "negative"}`), t);
      return;
    }
    const n = d.pts.length, x = d.pts.map((q) => q[0]), y = d.pts.map((q) => q[1]);
    const r = (n * sumA(x.map((v, i) => v * y[i])) - sumA(x) * sumA(y)) / Math.sqrt((n * sumA(x.map((v) => v * v)) - sumA(x) ** 2) * (n * sumA(y.map((v) => v * v)) - sumA(y) ** 2));
    const band = { "strong positive": [0.85, 1.0001], "weak positive": [0.35, 0.65], no: [-0.15, 0.15], "weak negative": [-0.65, -0.35], "strong negative": [-1.0001, -0.85] }[d.cat];
    assert.ok(r >= band[0] - 1e-9 && r <= band[1] + 1e-9, `r=${r} not in ${d.cat}`);
    if (d.mode === "describe") assert.equal(choiceText(p).toLowerCase(), d.cat === "no" ? "no correlation" : d.cat + " correlation");
    else {
      const shown = p.choices.map((c) => Number(c.match(/r = (-?[\d.]+)/)[1]));
      const best = shown.reduce((b, v) => (Math.abs(v - r) < Math.abs(b - r) ? v : b));
      assert.equal(shown[p.a.index], best);
    }
  },
  "x.confInterval"(p) {
    const d = p.data, zs = { 90: 1.645, 95: 1.96, 99: 2.576 }[d.conf];
    if (d.mode === "prop") { const ph = d.x / d.n; near(p.a.value, zs * Math.sqrt(ph * (1 - ph) / d.n), 0.00051); }
    else if (d.mode === "size") { const nn = p.a.value; assert.ok(zs * d.sigma / Math.sqrt(nn) <= d.E + 1e-9 && zs * d.sigma / Math.sqrt(nn - 1) > d.E); }
    else if (d.mode === "interval") { const E = zs * d.sigma / Math.sqrt(d.n); near(p.a.items[0].value, d.xbar - E, 0.0051); near(p.a.items[1].value, d.xbar + E, 0.0051); }
    else near(p.a.value, zs * d.sigma / Math.sqrt(d.n), 0.0051);
  },
  "x.hypothesisTest"(p) {
    const d = p.data, t = p.choices ? choiceText(p) : "";
    if (d.mode === "hyp") { assert.ok(t.includes("H_0: \\mu =")); assert.ok(t.includes(`H_a: \\mu ${d.dir === "ne" ? "\\ne" : d.dir}`)); return; }
    const z = d.mode === "decide" ? d.z : (d.xbar - d.mu0) / (d.sigma / Math.sqrt(d.n));
    if (d.mode === "decide" || d.mode === "zdecide") assert.ok(t.startsWith(Math.abs(z) > 1.96 ? "Reject" : "Fail to reject"), t);
    else if (d.mode === "z") near(p.a.value, z, 0.0051);
    else near(p.a.value, 2 * (1 - Phi(Math.abs(z))), 0.0006);
  },
  "x.bayes"(p) {
    const d = p.data;
    if (d.mode === "counts") fracIs(p.a, d.bGivenA, d.bGivenA + d.bGivenNot);
    else if (d.mode === "test") { const tp = d.sens * d.prev, fp = d.fp * (1 - d.prev); near(p.a.value, tp / (tp + fp), 0.00051); }
    else { near(sumA(d.shares), 100); const parts = d.shares.map((s, i) => s * d.rates[i]); near(p.a.value, parts[d.k] / sumA(parts), 0.00051); }
  },

  /* discrete */
  "x.setOps"(p) {
    const { U, A, B, C: Cs, op } = p.data, inA = (x) => A.includes(x), inB = (x) => B.includes(x), inC = (x) => Cs.includes(x);
    const rule = { union: (x) => inA(x) || inB(x), inter: (x) => inA(x) && inB(x), diff: (x) => inA(x) && !inB(x), diffBA: (x) => inB(x) && !inA(x), compA: (x) => !inA(x), compB: (x) => !inB(x), compUnion: (x) => !(inA(x) || inB(x)), compInter: (x) => !(inA(x) && inB(x)), compAinterB: (x) => !inA(x) && inB(x), interUnionC: (x) => (inA(x) && inB(x)) || inC(x), aInterBuC: (x) => inA(x) && (inB(x) || inC(x)), diffInterC: (x) => inA(x) && !inB(x) && inC(x), compAinterBuC: (x) => !inA(x) && (inB(x) || inC(x)) }[op];
    assert.deepEqual(sortN(itemsOf(p.a)), U.filter(rule));
    assert.ok(p.a.items.length > 0);
  },
  "x.vennCount"(p) {
    const { reg, ask, sets } = p.data;
    const vals = Object.entries(reg).filter(([k]) => k !== "out");
    const inSet = (s) => sumA(vals.filter(([k]) => k.includes(s)).map(([, v]) => v));
    const uni = sumA(vals.map(([, v]) => v));
    const exp = { A: inSet("a"), union: uni, neither: reg.out, onlyOne: sets === 2 ? reg.a + reg.b : null, both: reg.ab, exactlyTwo: sumA(vals.filter(([k]) => k.length === 2).map(([, v]) => v)), AandB: sumA(vals.filter(([k]) => k.includes("a") && k.includes("b")).map(([, v]) => v)), triple: reg.abc }[ask];
    assert.equal(p.a.value, exp);
  },
  "x.powerSet"(p) {
    const { S, ask, k, el } = p.data, n = S.length, ei = S.indexOf(el);
    let c = 0;
    for (let m = 0; m < 1 << n; m++) {
      const sz = popcount(m), hasEl = !!(m & (1 << ei));
      if ({ all: true, proper: m !== (1 << n) - 1, nonempty: m !== 0, k: sz === k, contains: hasEl, excludes: !hasEl, atLeast2: sz >= 2 }[ask]) c++;
    }
    assert.equal(p.a.value, c);
  },
  "x.truthValue"(p) { assert.equal(p.a.accept[0], lev(p.data.expr, p.data.env) ? "true" : "false"); },
  "x.truthTable"(p) {
    const vs = p.data.vars; let c = 0;
    for (let m = 0; m < 1 << vs.length; m++) { const env = {}; vs.forEach((v, i) => (env[v] = !!(m & (1 << i)))); if (lev(p.data.expr, env)) c++; }
    assert.equal(p.a.value, c);
  },
  "x.conditionalForms"(p) {
    const [P, nP, Q, nQ] = COND_BANK[p.data.bank];
    if (p.data.ask === "name") { assert.equal(choiceText(p), "The " + p.data.form); assert.ok(p.q.includes(`If ${P}, then ${Q}.`)); return; }
    const exp = { converse: `If ${Q}, then ${P}.`, inverse: `If ${nP}, then ${nQ}.`, contrapositive: `If ${nQ}, then ${nP}.` }[p.data.form];
    if (p.data.ask === "equivalent") assert.equal(p.data.form, "contrapositive");
    assert.equal(choiceText(p), exp);
  },
  "x.logicEquiv"(p) {
    const eq = p.data.options.map((o) => ENVS3.every((env) => lev(o, env) === lev(p.data.target, env)));
    assert.equal(eq.filter(Boolean).length, 1);
    assert.equal(eq.indexOf(true), p.a.index);
  },
  "x.countingPrinciple"(p) {
    const d = p.data;
    if (d.kind === "menu") return assert.equal(p.a.value, d.sizes.reduce((a, b) => a * b, 1));
    // brute force for small patterns, formula-by-loop otherwise
    const alph = { L: 26, D: 10 }, used = { L: new Set(), D: new Set() };
    let total = 1, dUsed = 0, lUsed = 0;
    [...d.pattern].forEach((ch, i) => {
      let opts = alph[ch];
      if (d.noRep) opts -= ch === "L" ? lUsed : dUsed;
      if (i === 0 && d.noLeadZero && ch === "D") opts -= 1;
      total *= opts; if (ch === "L") lUsed++; else dUsed++;
    });
    if (d.pattern === "DDD" || d.pattern === "DDDD") {
      let c = 0; const len = d.pattern.length;
      for (let x = 0; x < 10 ** len; x++) { const s = String(x).padStart(len, "0"); if (d.noLeadZero && s[0] === "0") continue; if (d.noRep && new Set(s).size !== len) continue; c++; }
      total = c;
    }
    assert.equal(p.a.value, total);
    void used;
  },
  "x.pigeonhole"(p) {
    const d = p.data;
    if (d.kind === "boxes") return assert.equal(p.a.value, d.boxes + 1);
    // largest "bad" draw found by brute force over all draw vectors
    const cs = d.counts; let worst = -1;
    const rec = (i, vec) => {
      if (i === cs.length) {
        const bad = d.specific ? vec[d.tgt] < 2 : vec.every((x) => x < d.k);
        if (bad) worst = Math.max(worst, sumA(vec)); return;
      }
      for (let x = 0; x <= cs[i]; x++) { vec.push(x); rec(i + 1, vec); vec.pop(); }
    };
    if (cs.reduce((a, b) => a * (b + 1), 1) <= 200000) rec(0, []);
    else worst = d.specific ? sumA(cs) - cs[d.tgt] + 1 : sumA(cs.map((c) => Math.min(c, d.k - 1)));
    assert.equal(p.a.value, worst + 1);
    assert.ok(p.a.value <= sumA(cs), "goal must be reachable");
  },
  "x.degreeSum"(p) {
    const d = p.data;
    if (d.kind === "sum") assert.equal(p.a.value, sumA(Object.values(degOf(d.g))));
    else if (d.kind === "deg") assert.equal(p.a.value, d.g.edges.filter((e) => e[0] === d.x || e[1] === d.x).length);
    else if (d.kind === "edges") assert.equal(p.a.value * 2, sumA(d.ds));
    else if (d.kind === "regular") assert.equal(p.a.value * 2, d.V * d.d);
    else { assert.equal(p.a.value + sumA(d.known), 2 * d.E); assert.ok(p.a.value >= 1); }
  },
  "x.eulerPath"(p) {
    const gr = p.data.g, deg = degOf(gr), odd = gr.nodes.filter((v) => deg[v] % 2).length;
    const seen = new Set([gr.nodes[0]]), st = [gr.nodes[0]];
    while (st.length) { const u = st.pop(); for (const [a, b] of gr.edges) { const o = a === u ? b : b === u ? a : null; if (o && !seen.has(o)) { seen.add(o); st.push(o); } } }
    assert.equal(seen.size, gr.nodes.length, "graph must be connected");
    assert.ok(choiceText(p).startsWith(odd === 0 ? "An Euler circuit (" : odd === 2 ? "An Euler path but" : "Neither"));
  },
  "x.shortestPath"(p) {
    const gr = p.data.g, idx = Object.fromEntries(gr.nodes.map((v, i) => [v, i])), n = gr.nodes.length;
    const D = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)));
    for (const [a, b, w] of gr.edges) { D[idx[a]][idx[b]] = Math.min(D[idx[a]][idx[b]], w); D[idx[b]][idx[a]] = D[idx[a]][idx[b]]; }
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (D[i][k] + D[k][j] < D[i][j]) D[i][j] = D[i][k] + D[k][j];
    assert.equal(p.a.value, D[0][idx[p.data.target]]);
  },
  "x.recurrence"(p) {
    const d = p.data;
    if (d.kind === "linear") { const t = [d.a1]; for (let i = 0; i < 3; i++) t.push(d.c * t[i] + d.d); assert.deepEqual(itemsOf(p.a), t.slice(1)); }
    else if (d.kind === "second") { const t = [0, d.a1, d.a2]; for (let i = 3; i <= d.k; i++) t[i] = d.c1 * t[i - 1] + d.c2 * t[i - 2]; assert.equal(p.a.value, t[d.k]); }
    else { const t = [d.a0, d.a1]; for (let i = 2; i <= d.k; i++) t[i] = d.c1 * t[i - 1] + d.c2 * t[i - 2]; assert.equal(p.a.value, t[d.k]); }
  },
  "x.baseConvert"(p) {
    const d = p.data;
    if (d.dir === "to10") { assert.equal(p.a.value, d.n); const digits = "0123456789ABCDEF"; let s = "", m = d.n; while (m) { s = digits[m % d.base] + s; m = Math.floor(m / d.base); } assert.ok(p.q.includes(s + "_{" + d.base + "}")); }
    else { const base = d.dir === "direct" ? d.other : d.base; let v = 0; for (const ch of p.a.accept[0]) { const dig = parseInt(ch, 16); assert.ok(dig < base); v = v * base + dig; } assert.equal(v, d.n); }
  },
  "x.sumFormula"(p) {
    const d = p.data; let s = 0;
    if (d.kind === "nat") for (let k = 1; k <= d.n; k++) s += k;
    else if (d.kind === "odd") for (let k = 1; k <= d.n; k++) s += 2 * k - 1;
    else if (d.kind === "arith") for (let k = 0; k < d.n; k++) s += d.a + k * d.d;
    else if (d.kind === "squares") for (let k = 1; k <= d.n; k++) s += k * k;
    else for (let k = 0; k < d.n; k++) s += d.a * d.r ** k;
    assert.equal(p.a.value, s);
  },

  /* linear algebra */
  "x.vectorOps"(p) { const { u, v, w, a, b, c } = p.data; assert.deepEqual(itemsOf(p.a), u.map((x, i) => a * x + b * v[i] + c * w[i])); },
  "x.dotProduct"(p) {
    const d = p.data;
    if (d.mode === "orth") return near(d.u[0] * p.a.value + d.u[1] * d.c, 0);
    const dt = sumA(d.u.map((x, i) => x * d.v[i]));
    if (d.mode === "dot") return assert.equal(p.a.value, dt);
    const u3 = [...d.u, 0, 0].slice(0, 3), v3 = [...d.v, 0, 0].slice(0, 3);
    const cr = [u3[1] * v3[2] - u3[2] * v3[1], u3[2] * v3[0] - u3[0] * v3[2], u3[0] * v3[1] - u3[1] * v3[0]];
    near(p.a.value, Math.atan2(Math.hypot(...cr), dt) * 180 / Math.PI, 0.051);
  },
  "x.crossProduct"(p) {
    const { u, v, mode } = p.data, dot = (a, b) => sumA(a.map((x, i) => x * b[i]));
    const lagr = dot(u, u) * dot(v, v) - dot(u, v) ** 2; // |u x v|^2
    if (mode === "area") return near(p.a.value, Math.sqrt(lagr), 0.0051);
    const c = itemsOf(p.a);
    assert.equal(dot(c, u), 0); assert.equal(dot(c, v), 0); assert.equal(dot(c, c), lagr);
    // orientation: det[u; v; c] = |c|^2 > 0 for the right-hand rule
    assert.equal(detLeibniz([u, v, c]), lagr);
  },
  "x.vectorNorm"(p) {
    const v = p.data.v, n = Math.hypot(...v);
    if (p.data.mode === "unit") itemsOf(p.a).forEach((x, i) => near(x, v[i] / n, 0.00051));
    else near(p.a.value, n, p.a.tol ? 0.0051 : 1e-9);
  },
  "x.matrixBasic"(p) {
    const d = p.data, A = d.A;
    let M;
    if (d.mode === "add") M = A.map((r, i) => r.map((x, j) => x + d.s * d.B[i][j]));
    else if (d.mode === "scalar") M = A.map((r) => r.map((x) => d.k * x));
    else if (d.mode === "transpose") M = A[0].map((_, j) => A.map((r) => r[j]));
    else M = A.map((r, i) => r.map((x, j) => d.a * x - d.b * d.B[j][i]));
    matEq(p.a.rows, M);
  },
  "x.matrixMult"(p) {
    const mul = (A, B) => { const m = A.length, n = B[0].length, R = Array.from({ length: m }, () => Array(n).fill(0)); for (let k = 0; k < B.length; k++) for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) R[i][j] += A[i][k] * B[k][j]; return R; };
    const { A, B, C: Cm } = p.data;
    matEq(p.a.rows, Cm ? mul(A, mul(B, Cm)) : mul(A, B));
  },
  "x.determinant"(p) { near(p.a.value, detLeibniz(p.data.M)); },
  "x.inverse2"(p) {
    const A = p.data.M, X = p.a.rows;
    const P = [[A[0][0] * X[0][0] + A[0][1] * X[1][0], A[0][0] * X[0][1] + A[0][1] * X[1][1]], [A[1][0] * X[0][0] + A[1][1] * X[1][0], A[1][0] * X[0][1] + A[1][1] * X[1][1]]];
    matEq(P, [[1, 0], [0, 1]]);
    X.flat().forEach((x) => assert.ok(Number.isInteger(x * 2), "entries are multiples of 0.5"));
  },
  "x.linSystem"(p) {
    const { A, b } = p.data, x = itemsOf(p.a);
    assert.notEqual(detLeibniz(A), 0);
    A.forEach((row, i) => assert.equal(sumA(row.map((c, j) => c * x[j])), b[i]));
  },
  "x.eigen2"(p) {
    const M = p.data.M, ls = itemsOf(p.a);
    assert.equal(ls.length, 2); assert.notEqual(ls[0], ls[1]);
    for (const l of ls) near((M[0][0] - l) * (M[1][1] - l) - M[0][1] * M[1][0], 0);
  },
  "x.rank"(p) { assert.equal(p.a.value, rankFloat(p.data.M)); },
  "x.linIndependence"(p) { assert.ok(choiceText(p).startsWith(detLeibniz(p.data.vs) !== 0 ? "Linearly independent" : "Linearly dependent")); },

  /* number theory */
  "x.primeFact"(p) {
    const f = itemsOf(p.a);
    assert.equal(f.reduce((a, b) => a * b, 1), p.data.n);
    f.forEach((x, i) => { assert.ok(isPrimeBF(x)); if (i) assert.ok(f[i - 1] <= x); });
    assert.ok(f.length >= 2);
  },
  "x.gcdEuclid"(p) { const ns = p.data.nums; let best = 1; for (let d = 1; d <= Math.min(...ns); d++) if (ns.every((x) => x % d === 0)) best = d; assert.equal(p.a.value, best); },
  "x.lcm"(p) { const ns = p.data.nums; let m = Math.max(...ns); while (!ns.every((x) => m % x === 0)) m++; assert.equal(p.a.value, m); },
  "x.divisibility"(p) { const ok = p.data.options.map((x) => x % p.data.k === 0); assert.equal(ok.filter(Boolean).length, 1); assert.equal(ok.indexOf(true), p.a.index); },
  "x.divisorFn"(p) { const ds = divs(p.data.n); assert.equal(p.a.value, p.data.what === "sum" ? sumA(ds) : ds.length); },
  "x.modBasic"(p) {
    const d = p.data;
    if (d.mode === "day") { let i = d.d0; for (let k = 0; k < d.k; k++) i = (i + 1) % 7; assert.equal(p.a.accept[0], DAYS[i]); }
    else if (d.mode === "clock") { let h = d.h0; for (let k = 0; k < d.k; k++) h = (h + 1) % 24; assert.equal(p.a.value, h); }
    else { let x = d.a; while (x < 0) x += d.n; while (x >= d.n) x -= d.n; assert.equal(p.a.value, x); }
  },
  "x.modOps"(p) {
    const d = p.data, n = BigInt(d.n);
    const v = d.mode === "add" ? (BigInt(d.a) + BigInt(d.b)) % n : d.mode === "mul" ? (BigInt(d.a) * BigInt(d.b)) % n : BigInt(d.a) ** BigInt(d.k) % n;
    assert.equal(p.a.value, Number(v));
  },
  "x.modInverse"(p) { const x = p.a.value; assert.ok(x >= 1 && x < p.data.n); assert.equal((p.data.a * x) % p.data.n, 1); },
  "x.linCongruence"(p) {
    const { a, b, n } = p.data, sols = [];
    for (let x = 0; x < n; x++) if ((a * x - b) % n === 0) sols.push(x);
    assert.ok(sols.length >= 1);
    if (p.a.kind === "num") { assert.equal(sols.length, 1); assert.equal(p.a.value, sols[0]); }
    else { assert.ok(sols.length >= 2); assert.deepEqual(sortN(itemsOf(p.a)), sols); }
  },
  "x.totient"(p) { let c = 0; for (let k = 1; k <= p.data.n; k++) if (g(k, p.data.n) === 1) c++; assert.equal(p.a.value, c); },
  "x.lastDigit"(p) { const { a, k, mod } = p.data; let r = 1n; const A = BigInt(a % mod), M = BigInt(mod); for (let i = 0; i < Math.min(k, 3000); i++) r = (r * A) % M; if (k <= 3000) assert.equal(p.a.value, Number(r)); else assert.equal(p.a.value, Number(BigInt(a) ** BigInt(k % 400 + 400) % M)); },
  "x.specialNumbers"(p) {
    const d = p.data;
    if (d.kind === "class") { const s = sumA(divs(d.n)) - d.n; assert.equal(choiceText(p), s === d.n ? "Perfect" : s < d.n ? "Deficient" : "Abundant"); return; }
    const test = d.kind === 1 ? (x) => { for (let k = 0; k * k <= x; k++) if (k * k === x) return true; return false; } : d.kind === 2 ? (x) => { for (let k = 0; k ** 3 <= x; k++) if (k ** 3 === x) return true; return false; } : isPrimeBF;
    const ok = d.options.map(test); assert.equal(ok.filter(Boolean).length, 1); assert.equal(ok.indexOf(true), p.a.index);
  },

  /* finance */
  "x.simpleInterest"(p) {
    const d = p.data;
    if (d.mode === "months") near(p.a.value, d.P * d.rate / 100 * d.m / 12, 0.0051);
    else if (d.mode === "interest") near(p.a.value, d.P * d.rate * d.t / 100, 0.001);
    else if (d.mode === "total") near(p.a.value, d.P + d.P * d.rate * d.t / 100, 0.001);
    else if (d.mode === "rate") near(d.P * (p.a.value / 100) * d.t, d.I, 0.001);
    else near(d.P * d.rate / 100 * p.a.value, d.I, 0.001);
  },
  "x.compound"(p) {
    const d = p.data, r = d.rate / 100;
    if (d.mode === "double") { const t = p.a.value; assert.ok(expT(r * (t - 0.06)) < 2 && expT(r * (t + 0.06)) > 2); return; }
    if (d.mode === "compare") { let b = d.P; for (let m = 0; m < 12 * d.t; m++) b *= 1 + r / 12; near(p.a.value, d.P * expT(r * d.t) - b, 0.0051); return; }
    let A;
    if (d.n === "c") A = d.P * expT(r * d.t);
    else { A = d.P; for (let k = 0; k < d.n * d.t; k++) A += A * (r / d.n); }
    near(p.a.value, d.mode === "interest" ? A - d.P : A, 0.0051);
  },
  "x.annuity"(p) {
    const d = p.data, r = d.rate / 100;
    if (d.mode === "deposit") { let f = 0; for (let m = 0; m < 12 * d.t; m++) f = f * (1 + r / 12) + 1; near(p.a.value * f, d.goal, 0.0051 * f); return; }
    let b = 0; const N = d.per * d.t; for (let k = 0; k < N; k++) b = b * (1 + r / d.per) + d.d;
    near(p.a.value, d.mode === "interest" ? b - d.d * N : b, 0.0051);
  },
  "x.loan"(p) {
    const d = p.data, i = d.rate / 1200, N = 12 * d.t;
    const bal = (M) => { let b = d.P; for (let k = 0; k < N; k++) b = b * (1 + i) - M; return b; };
    let lo = 0, hi = d.P; for (let it = 0; it < 200; it++) { const mid = (lo + hi) / 2; if (bal(mid) > 0) lo = mid; else hi = mid; }
    const M = (lo + hi) / 2;
    if (d.what === "interest") near(p.a.value, Math.round(M * 100) / 100 * N - d.P, 0.011);
    else near(p.a.value, M, 0.0051);
  },
  "x.budget"(p) {
    const d = p.data;
    if (d.mode === "amount") near(p.a.value, d.inc * d.p / 100);
    else if (d.mode === "percent") near(p.a.value / 100 * d.inc, d.v, 1e-6);
    else if (d.mode === "left") near(p.a.value, d.inc - sumA(d.used.map((x) => x * d.inc / 100)), 1e-6);
    else { near(sumA(d.ps), 100); near(p.a.value, Math.abs(d.ps[d.i1] - d.ps[d.i2]) * d.inc / 100, 1e-6); }
  },
  "x.taxDiscount"(p) {
    const d = p.data;
    const v = { disc: () => d.price * (100 - d.disc) / 100, tax: () => d.price * (100 + d.tax) / 100, discTax: () => d.price * (100 - d.disc) / 100 * (100 + d.tax) / 100, tip: () => d.price + d.price * d.tax / 100 + d.price * d.tip / 100, twoDisc: () => d.price * (100 - d.disc) * (100 - d.d2) / 10000 * (100 + d.tax) / 100 }[d.mode]();
    near(p.a.value, v, 0.0051);
  },
  "x.unitPrice"(p) {
    const d = p.data;
    if (d.mode === "unit") return near(p.a.value, d.price / d.q, p.a.tol ? 0.0051 : 1e-9);
    const per = d.opts.map((o) => o.price / (o.q * (o.unit === "lb" ? 16 : 1)));
    const best = per.indexOf(Math.min(...per));
    assert.ok(choiceText(p).startsWith(`${d.opts[best].q} ${d.opts[best].unit || ""}`.trim()));
    assert.ok(choiceText(p).includes(d.opts[best].price.toFixed(2)));
  },
  "x.paycheck"(p) {
    const d = p.data;
    const v = { gross: () => d.rate * d.h, overtime: () => d.rate * Math.min(d.h, 40) + d.rate * 1.5 * Math.max(0, d.h - 40), net: () => d.rate * d.h - d.rate * d.h * d.tx / 100, deductions: () => d.g - d.g * d.fed / 100 - d.g * d.st / 100 - d.g * d.fica / 100 - d.ins, salary: () => (d.sal - d.sal * d.tx / 100) / d.per }[d.mode]();
    near(p.a.value, v, 0.0051);
  },
  "x.creditCard"(p) {
    const d = p.data, int = (b) => Math.round(b * d.apr / 1200 * 100 + 1e-9) / 100;
    if (d.mode === "interest") near(p.a.value, d.B * d.apr / 1200, 0.0051);
    else if (d.mode === "min") near(p.a.value, Math.max(d.floor, d.B * d.pc / 100), 0.0051);
    else if (d.mode === "balance") { let b = d.B; for (let m = 0; m < d.months; m++) b = Math.round((b + int(b) - d.pay) * 100) / 100; assert.ok(b > 0); near(p.a.value, b, 0.011); }
    else { assert.ok(d.B - d.p2 - d.extra > 0); near(p.a.value, int(d.B - d.p2) - int(d.B - d.p2 - d.extra), 0.011); }
  },
  "x.depreciation"(p) {
    const d = p.data;
    if (d.mode === "slYear") near(p.a.value, (d.C - d.salv) / d.life, 0.0051);
    else if (d.mode === "slValue") { let v = d.C; for (let k = 0; k < d.k; k++) v -= (d.C - d.salv) / d.life; near(p.a.value, v, 0.0051); }
    else if (d.mode === "years") { let v = d.C, y = 0; while (v >= d.target) { v -= v * d.p / 100; y++; } assert.equal(p.a.value, y); }
    else { let v = d.C; for (let k = 0; k < d.k; k++) v -= v * d.p / 100; near(p.a.value, d.mode === "pctValue" ? v : d.C - v, 0.0051); }
  },
  "x.inflation"(p) {
    const d = p.data, grow = (x, t) => { for (let k = 0; k < t; k++) x += x * d.i / 100; return x; };
    if (d.mode === "next") near(p.a.value, grow(d.P, 1), 0.0051);
    else if (d.mode === "future") near(p.a.value, grow(d.P, d.t), 0.0051);
    else if (d.mode === "past") near(grow(p.a.value, d.t), d.P, 0.006 * grow(1, d.t) + 1e-6);
    else if (d.mode === "rate") near(p.a.value, (d.P2 / d.P - 1) * 100, 0.051);
    else near(grow(p.a.value, d.t), d.sal, 0.006 * grow(1, d.t) + 1e-6);
  },
  "x.breakEven"(p) {
    const d = p.data;
    if (d.mode === "unit") near(p.a.value, d.p - d.v, 1e-6);
    else if (d.mode === "profit") near(p.a.value, d.q * d.p - (d.F + d.q * d.v), 1e-6);
    else if (d.mode === "be") near(p.a.value * d.p, d.F + p.a.value * d.v, 1e-6);
    else if (d.mode === "beUp") { const q = p.a.value, prof = (x) => x * (d.p - d.v) - d.F; assert.ok(prof(q) >= -1e-9 && prof(q - 1) < -1e-9); }
    else near(d.q * (p.a.value - d.v) - d.F, d.target, d.q * 0.0051);
  },

  /* mental */
  "x.doubleHalf"(p) { near(p.a.value * (p.data.half ? 2 : 0.5), p.data.n); },
  "x.powersOfTen"(p) { near(p.data.div ? p.a.value * p.data.p : p.a.value / p.data.p, p.data.n, 1e-9); },
  "x.addNearTens"(p) { assert.equal(p.a.value - p.data.b, p.data.a); },
  "x.subtractCompensation"(p) { assert.equal(p.a.value + p.data.b, p.data.a); assert.ok(p.a.value > 0); },
  "x.multTricks"(p) { let s = 0; for (let k = 0; k < p.data.by; k++) s += p.data.n; assert.equal(p.a.value, s); },
  "x.squareFive"(p) { assert.equal(p.data.x % 10, 5); assert.equal(p.a.value, p.data.x * p.data.x); },
  "x.percentBenchmarks"(p) { near(p.a.value * 100, p.data.p * p.data.n, 1e-6); },
  "x.complements"(p) { near(p.a.value + p.data.n, p.data.to); assert.ok(p.a.value > 0); },

  /* measurement */
  "x.metricConvert"(p) {
    const f = { mm: [1, "L"], cm: [10, "L"], m: [1000, "L"], km: [1e6, "L"], mg: [1, "M"], g: [1000, "M"], kg: [1e6, "M"], mL: [1, "V"], L: [1000, "V"], kL: [1e6, "V"] }, { from, to, val } = p.data;
    assert.equal(f[from][1], f[to][1]);
    near(p.a.value, val * f[from][0] / f[to][0], 1e-9 * Math.max(1, p.a.value));
  },
  "x.customaryConvert"(p) {
    const inBase = { in: 1, ft: 12, yd: 36, mi: 5280 * 12, oz: 1, lb: 16, ton: 32000, floz: 1, cup: 8, pt: 16, qt: 32, gal: 128 }, d = p.data;
    if (d.big !== undefined) { near(p.a.value, d.big * inBase[d.from] / inBase[d.to] + d.small, 1e-9); assert.ok(d.small < inBase[d.from] / inBase[d.to]); }
    else near(p.a.value, d.val * inBase[d.from] / inBase[d.to], 1e-9);
  },
  "x.metricCustomary"(p) { const d = p.data; near(p.a.value, d.rev ? d.val / d.k : d.val * d.k, 0.051); },
  "x.temperature"(p) { const d = p.data; if (d.toF) near((p.a.value - 32) * 5 / 9, d.val, 0.03); else near(p.a.value * 9 / 5 + 32, d.val, 0.091); },
  "x.areaVolumeUnits"(p) {
    const tbl = { "m^2>cm^2": 100 ** 2, "ft^2>in^2": 12 ** 2, "yd^2>ft^2": 3 ** 2, "cm^2>mm^2": 10 ** 2, "km^2>m^2": 1000 ** 2, "yd^3>ft^3": 3 ** 3, "m^3>cm^3": 100 ** 3, "L>cm^3": 1000, "m^3>L": 1000 }, d = p.data, k = tbl[d.a + ">" + d.b];
    near(p.a.value, d.down ? d.val * k : d.val / k, 1e-9 * Math.max(1, p.a.value));
  },
  "x.rateConvert"(p) {
    const len = { km: 1000, m: 1, mi: 1609.344, ft: 0.3048, L: 1, mL: 0.001 }, tm = { h: 3600, s: 1, min: 60 };
    const f = (u) => { const [a, b] = u.split("/"); return len[a] / tm[b]; };
    const d = p.data, exact = d.val * f(d.a) / f(d.b);
    near(p.a.value, exact, p.a.tol ? 0.051 : 1e-9);
  },
  "x.dimAnalysis"(p) {
    const d = p.data;
    const v = { heart: () => d.b * 1440, mph: () => d.s * 1609.344 / 3600, fuel: () => d.d * d.use / 100, trip: () => d.mi / d.mpg * d.p, drip: () => d.d * 43200 / 1000, paint: () => d.area / 10.764 / d.c }[d.kind]();
    near(p.a.value, v, p.a.tol ? p.a.tol / 2 + 1e-6 : 1e-9);
  },
};

/* --------------------------------------------------------- shape checks */
function allText(p) {
  const out = [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || [])];
  if (p.a && p.a.display) out.push(p.a.display);
  if (p.prompt) out.push(p.prompt);
  if (p.unit) out.push(p.unit);
  if (p.visual) out.push(JSON.stringify(p.visual));
  return out;
}
function shapeCheck(p, skill, level) {
  const where = `${skill.id} L${level}`;
  assert.equal(typeof p.q, "string", where); assert.ok(p.q.trim().length > 0, where);
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every((h) => typeof h === "string" && h.trim()), where + " hints");
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.trim()), where + " steps");
  assert.ok(p.data && typeof p.data === "object", where + " data");
  assert.ok(p.a && KINDS.has(p.a.kind), where + " kind " + (p.a && p.a.kind));
  for (const t of allText(p)) {
    assert.ok(!/NaN|undefined|\[object|Infinity/.test(t), `${where}: bad text: ${t.slice(0, 200)}`);
    assert.ok(!/[\u0000-\u0009\u000b-\u001f]/.test(t), `${where}: control character (a bad escape like a tab from "\\t") in: ${t.slice(0, 200)}`);
    if (typeof t === "string" && !t.startsWith("{")) {
      const dollars = (t.replace(/\\\$/g, "").match(/\$/g) || []).length;
      assert.equal(dollars % 2, 0, `${where}: unbalanced $ in: ${t}`);
      // a newline inside maths means "\n..." (e.g. \neg, \ne) was eaten as an escape
      t.replace(/\\\$/g, "").split("$").forEach((seg, i) => { if (i % 2) assert.ok(!seg.includes("\n"), `${where}: newline inside maths: ${seg}`); });
    }
  }
  const nums = [];
  const walk = (a) => { if (!a) return; if (a.kind === "num" || a.kind === "money") nums.push(a.value); if (a.kind === "frac") { nums.push(a.n, a.d); assert.ok(a.d > 0); } (a.items || []).forEach(walk); if (a.rows) a.rows.flat().forEach((x) => nums.push(x)); };
  walk(p.a);
  nums.forEach((x) => assert.ok(typeof x === "number" && Number.isFinite(x), `${where}: non-finite answer`));
  if (p.a.kind === "money") assert.ok(p.a.value >= 0 && Math.abs(p.a.value * 100 - Math.round(p.a.value * 100)) < 1e-6, `${where}: money not in cents ${p.a.value}`);
  if (p.a.kind === "text") assert.ok(p.a.accept.length >= 1 && p.a.accept.every((s) => typeof s === "string" && s.length));
  if (p.a.kind === "choice") {
    assert.ok(Array.isArray(p.choices) && p.choices.length >= 3 && p.choices.length <= 5, `${where}: ${p.choices && p.choices.length} choices`);
    assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate choices`);
    assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, where);
  } else assert.equal(p.choices, undefined, where + " choices without choice answer");
  if (p.visual) assert.ok(VISUALS.has(p.visual.type), `${where}: visual ${p.visual.type}`);
  if (skill.fact) assert.equal(p.a.kind, "num", `${where}: fact answers must be numbers`);
}

// Rough difficulty metric: digits shown in the question + length of the worked solution.
const metric = (p) => (p.q.match(/\d/g) || []).length + p.steps.join(" ").length / 40 + (p.choices ? 2 : 0);

/* ----------------------------------------------------------------- tests */
test("skill list is well formed", () => {
  const grades = new Set(GRADES.map((x) => x.id)), subjects = new Set(SUBJECTS.map((x) => x.id));
  const ids = new Set();
  for (const s of SKILLS) {
    assert.ok(/^(st|dm|la|nt|fin|mm|un)-[a-z0-9-]+$/.test(s.id), s.id);
    assert.ok(!ids.has(s.id), "duplicate id " + s.id); ids.add(s.id);
    assert.ok(grades.has(s.grade), s.id + " grade"); assert.ok(subjects.has(s.subject), s.id + " subject");
    assert.ok(s.name && s.topic, s.id); assert.ok(GENERATORS[s.gen], s.id + " gen " + s.gen);
    assert.ok(s.gen.startsWith("x."));
    const prefixSubject = { st: "data", dm: "discrete", la: "linalg", nt: "numtheory", fin: "finance", mm: "mental", un: "measurement" }[s.id.split("-")[0]];
    assert.equal(s.subject, prefixSubject, s.id);
    if (s.subject === "mental") assert.equal(s.fact, true, s.id);
    const lesson = typeof GENERATORS[s.gen].lesson === "function" ? GENERATORS[s.gen].lesson(s.params || {}) : GENERATORS[s.gen].lesson;
    assert.ok(!/[\u0000-\u0009\u000b-\u001f]/.test(lesson), s.id + " lesson has a control character");
    assert.ok(typeof lesson === "string" && lesson.split("\n\n").length >= 2 && !/undefined|NaN/.test(lesson), s.id + " lesson");
    assert.equal(((lesson.replace(/\\\$/g, "").match(/\$/g) || []).length) % 2, 0, s.id + " lesson $ balance");
  }
  for (const id of Object.keys(GENERATORS)) { assert.ok(SKILLS.some((s) => s.gen === id), "unused generator " + id); assert.ok(V[id], "no verifier for " + id); }
  assert.ok(SKILLS.length >= 75, `only ${SKILLS.length} skills`);
});

let checkMod = null;
try { checkMod = await import("../engine/check.js"); } catch { checkMod = null; }

for (const skill of SKILLS) {
  test(`${skill.id}: answers verified independently, shape, difficulty`, () => {
    const gen = GENERATORS[skill.gen], verify = V[skill.gen];
    const avg = [], sigs = [];
    for (let level = 1; level <= 5; level++) {
      let tot = 0; const qs = new Set(), sigList = [];
      for (let seed = 0; seed < SEEDS; seed++) {
        const p = gen.gen(makeRng(`misc:${skill.id}:${level}:${seed}`), level, skill.params || {});
        shapeCheck(p, skill, level);
        try { verify(p, skill.params || {}, level); }
        catch (e) { e.message = `${skill.id} L${level} seed ${seed}: ${e.message}\nq: ${p.q}\na: ${JSON.stringify(p.a)}\ndata: ${JSON.stringify(p.data)}`; throw e; }
        if (checkMod && checkMod.check && checkMod.answerToInput && p.a.kind !== "choice") {
          const res = checkMod.check(checkMod.answerToInput(p.a), p.a);
          assert.ok(res && res.ok, `${skill.id} L${level}: check(answerToInput(a)) failed for ${JSON.stringify(p.a)}: ${res && res.msg}`);
        }
        tot += metric(p); qs.add(p.q + JSON.stringify(p.data)); sigList.push(String(p.data.mode ?? p.data.kind ?? p.data.ask ?? p.data.dir ?? "") + (p.a.kind));
        // determinism
        if (seed < 3) assert.deepEqual(gen.gen(makeRng(`misc:${skill.id}:${level}:${seed}`), level, skill.params || {}), p);
      }
      assert.ok(qs.size >= 3, `${skill.id} L${level}: only ${qs.size} distinct questions`);
      avg.push(tot / SEEDS); sigs.push(new Set(sigList));
    }
    // Harder = bigger/longer problems on average, or a different (later) kind of problem altogether.
    const newKinds = [...sigs[4]].some((k) => !sigs[0].has(k));
    assert.ok(avg[4] > avg[0] || newKinds, `${skill.id}: level 5 not harder than level 1 (${avg.map((x) => x.toFixed(1)).join(", ")})`);
  });
}
