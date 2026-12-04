// FreeArithmetic: college maths ("co."): Calculus II & III, linear algebra, differential
// equations, statistics, discrete maths & number theory, plus maths vocabulary skills.
// Pure procedural generators (no DOM). See engine/contract.js for the module format.
// Problems are built backwards (choose roots / eigenvalues / answers first) so they stay clean.
import { gcd, lcm, frac, fAdd, fSub, fMul, fDiv, fNeg, fAbs, fEq, fVal, fStr, fTex, fmt, roundTo, factorial, nCr, nPr, isPrime } from "../engine/num.js";
import { vocabGen } from "../engine/vocab.js";
import { GLOSSARY } from "../subjects/math/glossary.js";

/* =============================================================== helpers */

const T = String.raw;
const L = (...p) => p.join("\n\n");
const F = (n, d = 1) => frac(n, d);
const prob = (q, a, hints, steps, data, extra = {}) => ({ q, a, hints, steps, data, ...extra });
const N = (v, tol) => (tol == null ? { kind: "num", value: v } : { kind: "num", value: v, tol });
function fracAns(q, extra = {}) {
  q = frac(q);
  return q.d === 1 ? { kind: "num", value: q.n, ...extra } : { kind: "frac", n: q.n, d: q.d, ...extra };
}
// rounded decimal answer: value rounded to dp places, accepts +-1 in the last place
const rnd = (v, dp, k = 1) => ({ kind: "num", value: roundTo(v, dp), tol: k * 10 ** -dp + 1e-9 });
const exAns = (e, t) => ({ kind: "expr", value: e, vars: [], exact: true, noVars: true, display: `$${t}$` });
const fx = (e, vars = ["x"], t, extra = {}) => ({ kind: "expr", value: e, vars, ...(t ? { display: `$${t}$` } : {}), ...extra });
const anti = (e, t) => fx(e, ["x"], t, { upToConstant: true });
const tup = (items) => ({ kind: "tuple", items });
const fracTup = (arr) => tup(arr.map((q) => fracAns(q)));
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const sum = (arr) => arr.reduce((s, x) => s + x, 0);
const fSum = (arr) => arr.reduce((s, x) => fAdd(s, frac(x)), F(0));

// Multiple choice from [{key, t}] (unique keys/texts); `key` is the correct one.
function mc(r, items, key) {
  const seen = new Set();
  const list = items.filter((it) => (seen.has(it.key) || seen.has(it.t) ? false : (seen.add(it.key), seen.add(it.t), true)));
  r.shuffle(list);
  return { choices: list.map((it) => it.t), a: { kind: "choice", index: list.findIndex((it) => it.key === key) }, keys: list.map((it) => it.key) };
}
const choiceOf = (r, right, wrongs) => mc(r, [{ key: "R", t: right }, ...wrongs.map((t, i) => ({ key: "W" + i, t }))], "R");

// coefficient in front of a body: 1 -> "", -1 -> "-", 2/3 -> \frac{2}{3}
const cT = (c) => { c = frac(c); return c.n === c.d ? "" : c.n === -c.d ? "-" : fTex(c); };
const cE = (c) => { c = frac(c); return c.d === 1 ? String(c.n) : `(${c.n}/${c.d})`; };
// Sum of terms [{c, t}] (t = "" for a constant) as TeX with clean signs.
function sumTex(terms) {
  const out = [];
  for (const { c: c0, t } of terms) {
    const c = frac(c0);
    if (c.n === 0) continue;
    const mag = fAbs(c);
    const body = t ? (mag.n === mag.d ? t : fTex(mag) + t) : fTex(mag);
    out.push({ neg: c.n < 0, body });
  }
  if (!out.length) return "0";
  return out.map((o, i) => (i === 0 ? (o.neg ? "-" : "") + o.body : (o.neg ? " - " : " + ") + o.body)).join("");
}
// Same as an expression string ([{c, e}], e = "" for constants).
function sumExpr(terms) {
  const out = terms.filter((x) => frac(x.c).n !== 0).map(({ c, e }) => (e ? `${cE(c)}*${e}` : cE(c)));
  return out.length ? out.join("+") : "0";
}
// (x - a) style factors
const xMinus = (a, v = "x") => (a === 0 ? v : a > 0 ? `${v} - ${a}` : `${v} + ${-a}`);
const xMinusP = (a, v = "x") => (a === 0 ? v : `(${xMinus(a, v)})`);
const xMinusE = (a, v = "x") => (a === 0 ? v : `(${v}-(${a}))`);
const par = (n) => (frac(n).n < 0 ? `(${fTex(n)})` : fTex(n));
const vecTex = (v) => `(${v.map((x) => fTex(frac(x))).join(", ")})`;
const kPiTex = (k) => { k = frac(k); if (k.n === 0) return "0"; const s = k.n < 0 ? "-" : "", n = Math.abs(k.n); const top = (n === 1 ? "" : n) + "\\pi"; return s + (k.d === 1 ? top : `\\frac{${top}}{${k.d}}`); };
const piAns = (k) => exAns(`(${fStr(frac(k))})*pi`, kPiTex(k));

/* -------------------------------------------- univariate polynomials (frac arrays, low -> high) */
const pN = (arr) => arr.map((c) => frac(c));
function pTrim(p) { p = p.slice(); while (p.length > 1 && p[p.length - 1].n === 0) p.pop(); return p; }
function pAdd(a, b) { const n = Math.max(a.length, b.length), o = []; for (let i = 0; i < n; i++) o.push(fAdd(a[i] || F(0), b[i] || F(0))); return pTrim(o); }
const pScale = (a, k) => pTrim(a.map((c) => fMul(c, frac(k))));
const pSub = (a, b) => pAdd(a, pScale(b, -1));
function pMul(a, b) { const o = Array.from({ length: a.length + b.length - 1 }, () => F(0)); a.forEach((x, i) => b.forEach((y, j) => { o[i + j] = fAdd(o[i + j], fMul(x, y)); })); return pTrim(o); }
const pPow = (a, k) => { let o = [F(1)]; for (let i = 0; i < k; i++) o = pMul(o, a); return o; };
const pDer = (a) => (a.length <= 1 ? [F(0)] : pTrim(a.slice(1).map((c, i) => fMul(c, F(i + 1)))));
const pInt = (a) => pTrim([F(0), ...a.map((c, i) => fDiv(c, F(i + 1)))]);
function pEval(a, x) { x = frac(x); let s = F(0); for (let i = a.length - 1; i >= 0; i--) s = fAdd(fMul(s, x), a[i]); return s; }
const pDefInt = (a, lo, hi) => { const I = pInt(a); return fSub(pEval(I, hi), pEval(I, lo)); };
const pRoots = (roots, k = 1) => roots.reduce((p, rt) => pMul(p, [fNeg(frac(rt)), F(1)]), [frac(k)]);
function pTex(a, v = "x") { const t = []; for (let i = a.length - 1; i >= 0; i--) t.push({ c: a[i], t: i === 0 ? "" : i === 1 ? v : `${v}^{${i}}` }); return sumTex(t); }
function pExpr(a, v = "x") { const t = []; for (let i = a.length - 1; i >= 0; i--) t.push({ c: a[i], e: i === 0 ? "" : i === 1 ? v : `${v}^${i}` }); return sumExpr(t); }

/* -------------------------------------------- matrices (arrays of numbers or fracs) */
const mF = (M) => M.map((row) => row.map((x) => frac(x)));
const mNum = (M) => M.map((row) => row.map((x) => fVal(frac(x))));
function mMul(A, B) { A = mF(A); B = mF(B); return A.map((row) => B[0].map((_, j) => row.reduce((s, x, k) => fAdd(s, fMul(x, B[k][j])), F(0)))); }
const mVec = (A, v) => mMul(A, v.map((x) => [x])).map((r) => r[0]);
const mId = (n) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => F(i === j ? 1 : 0)));
const mT = (A) => A[0].map((_, j) => A.map((row) => row[j]));
function mDet(A) {
  A = mF(A); const n = A.length; let det = F(1);
  for (let c = 0; c < n; c++) {
    let p = -1; for (let r = c; r < n; r++) if (A[r][c].n !== 0) { p = r; break; }
    if (p < 0) return F(0);
    if (p !== c) { [A[p], A[c]] = [A[c], A[p]]; det = fNeg(det); }
    det = fMul(det, A[c][c]);
    for (let r = c + 1; r < n; r++) { const f = fDiv(A[r][c], A[c][c]); if (f.n) A[r] = A[r].map((x, j) => fSub(x, fMul(f, A[c][j]))); }
  }
  return det;
}
function mRref(A) {
  A = mF(A); const rows = A.length, cols = A[0].length; let r = 0; const piv = [];
  for (let c = 0; c < cols && r < rows; c++) {
    let p = -1; for (let i = r; i < rows; i++) if (A[i][c].n !== 0) { p = i; break; }
    if (p < 0) continue;
    [A[p], A[r]] = [A[r], A[p]];
    const lead = A[r][c]; A[r] = A[r].map((x) => fDiv(x, lead));
    for (let i = 0; i < rows; i++) if (i !== r && A[i][c].n !== 0) { const f = A[i][c]; A[i] = A[i].map((x, j) => fSub(x, fMul(f, A[r][j]))); }
    piv.push(c); r++;
  }
  return { R: A, rank: r, piv };
}
const mRank = (A) => mRref(A).rank;
function mInv(A) {
  const n = A.length; const aug = mF(A).map((row, i) => [...row, ...mId(n)[i]]);
  const { R, rank } = mRref(aug);
  if (rank < n || R.some((row, i) => !fEq(row[i], F(1)))) return null;
  return R.map((row) => row.slice(n));
}
const matTex = (M) => `\\mat{${M.map((row) => row.map((x) => fTex(frac(x))).join(",")).join(";")}}`;
const matAns = (M) => ({ kind: "matrix", rows: M.map((row) => row.map((x) => fVal(frac(x)))) });
const isIntMat = (M) => M.every((row) => row.every((x) => frac(x).d === 1));
const maxAbs = (M) => Math.max(...M.flat().map((x) => Math.abs(fVal(frac(x)))));
// Random integer matrix with determinant +-1 (product of elementary row operations).
function unimodular(r, n, ops = 4, m = 2) {
  for (let t = 0; t < 60; t++) {
    let M = mId(n);
    for (let k = 0; k < ops; k++) {
      const i = r.int(0, n - 1); let j = r.int(0, n - 2); if (j >= i) j++;
      const f = r.nz(-m, m);
      M = M.map((row, ri) => (ri === i ? row.map((x, c) => fAdd(x, fMul(F(f), M[j][c]))) : row));
    }
    if (r.chance(0.3)) { const i = r.int(0, n - 1); let j = r.int(0, n - 2); if (j >= i) j++; [M[i], M[j]] = [M[j], M[i]]; }
    if (maxAbs(M) <= 6 && M.flat().filter((x) => x.n !== 0).length > n) return M;
  }
  return mId(n);
}
const dot = (u, v) => fSum(u.map((x, i) => fMul(frac(x), frac(v[i]))));
const cross = (u, v) => { [u, v] = [u.map((x) => frac(x)), v.map((x) => frac(x))]; return [fSub(fMul(u[1], v[2]), fMul(u[2], v[1])), fSub(fMul(u[2], v[0]), fMul(u[0], v[2])), fSub(fMul(u[0], v[1]), fMul(u[1], v[0]))]; };
const vSub = (u, v) => u.map((x, i) => fSub(frac(x), frac(v[i])));
const vAdd = (u, v) => u.map((x, i) => fAdd(frac(x), frac(v[i])));
const vScale = (u, k) => u.map((x) => fMul(frac(x), frac(k)));
const isZeroV = (u) => u.every((x) => frac(x).n === 0);
const vInts = (r, n, R, nz = false) => { for (let t = 0; t < 50; t++) { const v = Array.from({ length: n }, () => r.int(-R, R)); if (!v.every((x) => x === 0) && (!nz || v.every((x) => x !== 0))) return v; } return Array.from({ length: n }, (_, i) => i + 1); };
// vectors with integer length
const PYTH2 = [[3, 4], [4, 3], [5, 12], [12, 5], [6, 8], [8, 6], [8, 15], [15, 8], [7, 24]];
const PYTH3 = [[1, 2, 2], [2, 1, 2], [2, 2, 1], [2, 3, 6], [3, 6, 2], [6, 2, 3], [1, 4, 8], [4, 8, 1], [8, 4, 1], [2, 6, 9], [6, 9, 2], [4, 4, 7], [4, 7, 4]];
const signs = (r, v) => v.map((x) => x * r.sign());
const len2 = (v) => fVal(dot(v, v));

/* -------------------------------------------- probability helpers */
// Standard normal CDF (Marsaglia's series; |error| < 1e-14 for |z| < 8).
export function normCdf(z) {
  if (z < -8) return 0;
  if (z > 8) return 1;
  let s = z, t = 0, b = z, i = 1;
  const q = z * z;
  while (s !== t) { t = s; i += 2; b *= q / i; s = t + b; }
  return 0.5 + s * Math.exp(-0.5 * q - 0.91893853320467274178);
}
export function normInv(p) { let lo = -9, hi = 9; for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (normCdf(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; }
function lgamma(x) {
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1; let a = c[0]; const t = x + g + 0.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
function betacf(a, b, x) {
  const EPS = 1e-15, FPMIN = 1e-300; let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d; let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d;
    const del = d * c; h *= del; if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}
function ibeta(a, b, x) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
}
export function tCdf(t, df) { const x = df / (df + t * t); const tail = 0.5 * ibeta(df / 2, 0.5, x); return t >= 0 ? 1 - tail : tail; }
// two-sided critical value t* with central area `conf` (e.g. 0.95)
export function tCrit(conf, df) { const p = 1 - (1 - conf) / 2; let lo = 0, hi = 700; for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (tCdf(m, df) < p) lo = m; else hi = m; } return (lo + hi) / 2; }
const CHI05 = { 1: 3.841, 2: 5.991, 3: 7.815, 4: 9.488, 5: 11.070, 6: 12.592 };
const ZSTAR = { 90: 1.645, 95: 1.96, 99: 2.576 };
const p4 = (x) => fmt(roundTo(x, 4));

/* ======================================================= CALCULUS II */

const G = {};

// trig power helper: \sin^{p}(ax)
function trigP(fn, p, a) {
  const arg = a === 1 ? "x" : `${a}x`, argE = a === 1 ? "x" : `${a}*x`;
  const t = p === 1 ? (a === 1 ? `\\${fn} x` : `\\${fn}(${arg})`) : (a === 1 ? `\\${fn}^{${p}} x` : `\\${fn}^{${p}}(${arg})`);
  return { t, e: p === 1 ? `${fn}(${argE})` : `(${fn}(${argE}))^${p}` };
}
G["co.trigInt"] = {
  lesson: L(
    T`**Trigonometric integrals** use identities to turn powers of sines and cosines into something a substitution can handle.`,
    T`**An odd power is a gift.** In $\int \sin^m x\cos x\,dx$ put $u = \sin x$, $du = \cos x\,dx$, and it becomes $\int u^m\,du$. For $\int\sin^3 x\,dx$, peel off one $\sin x$ and rewrite $\sin^2 x = 1 - \cos^2 x$, then let $u = \cos x$.`,
    T`**Even powers only?** Use the half-angle identities $\sin^2 x = \frac{1 - \cos 2x}{2}$ and $\cos^2 x = \frac{1 + \cos 2x}{2}$, which lower the power.`,
    T`Similar tricks work for tangent and secant: $\frac{d}{dx}\tan x = \sec^2 x$ and $\frac{d}{dx}\sec x = \sec x\tan x$. Engineers meet these integrals when they find the average power of an alternating current, which involves $\int \sin^2(\omega t)\,dt$. Always check an answer by differentiating it.`,
  ),
  gen(r, level) {
    let fT, fE, aT, aE, steps, kind;
    const k = level >= 2 ? r.int(1, 6) : 1;
    if (level <= 2) {
      const n = r.int(1, level === 1 ? 4 : 5), a = level === 1 ? 1 : r.int(2, 5), s = r.pick(["sin", "cos"]);
      const other = s === "sin" ? "cos" : "sin";
      const P = trigP(s, n, a), Q = trigP(other, 1, a), A = trigP(s, n + 1, a);
      const c = fMul(F(s === "sin" ? k : -k), F(1, a * (n + 1)));
      fT = `${k === 1 ? "" : k}${P.t}\\,${Q.t}`; fE = `${k}*${P.e}*${Q.e}`;
      aT = `${cT(c)}${A.t}`; aE = `${cE(c)}*${A.e}`; kind = "odd1";
      steps = [T`Let $u = ${trigP(s, 1, a).t}$, so $du = ${s === "sin" ? "" : "-"}${a === 1 ? "" : a}${Q.t}\,dx$.`, T`The integral becomes $${cT(fMul(F(s === "sin" ? k : -k), F(1, a)))}\int u^{${n}}\,du = ${cT(c)}u^{${n + 1}}$.`, T`Substitute back: $${aT}$.`];
    } else if (level === 3) {
      const a = r.int(1, 4), s = r.pick(["sin", "cos"]);
      const P = trigP(s, 3, a);
      fT = `${k === 1 ? "" : k}${P.t}`; fE = `${k}*${P.e}`; kind = "cube";
      if (s === "sin") {
        const c1 = F(-k, a), c3 = F(k, 3 * a);
        aT = sumTex([{ c: c1, t: trigP("cos", 1, a).t }, { c: c3, t: trigP("cos", 3, a).t }]); aE = `${cE(c1)}*${trigP("cos", 1, a).e}+${cE(c3)}*${trigP("cos", 3, a).e}`;
        steps = [T`Write $\sin^3 = \sin\cdot(1 - \cos^2)$ and let $u = ${trigP("cos", 1, a).t}$, $du = -${a === 1 ? "" : a}${trigP("sin", 1, a).t}\,dx$.`, T`The integral is $-\frac{${k}}{${a}}\int (1 - u^2)\,du = -\frac{${k}}{${a}}\left(u - \frac{u^3}{3}\right)$.`, T`So the answer is $${aT}$.`];
      } else {
        const c1 = F(k, a), c3 = F(-k, 3 * a);
        aT = sumTex([{ c: c1, t: trigP("sin", 1, a).t }, { c: c3, t: trigP("sin", 3, a).t }]); aE = `${cE(c1)}*${trigP("sin", 1, a).e}+${cE(c3)}*${trigP("sin", 3, a).e}`;
        steps = [T`Write $\cos^3 = \cos\cdot(1 - \sin^2)$ and let $u = ${trigP("sin", 1, a).t}$, $du = ${a === 1 ? "" : a}${trigP("cos", 1, a).t}\,dx$.`, T`The integral is $\frac{${k}}{${a}}\int (1 - u^2)\,du = \frac{${k}}{${a}}\left(u - \frac{u^3}{3}\right)$.`, T`So the answer is $${aT}$.`];
      }
    } else if (level === 4) {
      const a = r.int(1, 4), s = r.pick(["sin", "cos"]);
      const P = trigP(s, 2, a), S2 = trigP("sin", 1, 2 * a);
      fT = `${k === 1 ? "" : k}${P.t}`; fE = `${k}*${P.e}`; kind = "even";
      const c1 = F(k, 2), c2 = F(s === "sin" ? -k : k, 4 * a);
      aT = sumTex([{ c: c1, t: "x" }, { c: c2, t: S2.t }]); aE = `${cE(c1)}*x+${cE(c2)}*${S2.e}`;
      steps = [T`Half-angle identity: $${trigP(s, 2, a).t} = \frac{1 ${s === "sin" ? "-" : "+"} \cos(${2 * a}x)}{2}$.`, T`Integrate: $${k === 1 ? "" : k}\left(\frac{x}{2} ${s === "sin" ? "-" : "+"} \frac{\sin(${2 * a}x)}{${4 * a}}\right)$.`, T`So the answer is $${aT}$.`];
    } else {
      const o = r.int(0, 3); kind = "mixed" + o;
      if (o === 0) {
        fT = `${k === 1 ? "" : k}\\sin^{2} x\\cos^{3} x`; fE = `${k}*sin(x)^2*cos(x)^3`;
        aT = sumTex([{ c: F(k, 3), t: "\\sin^{3} x" }, { c: F(-k, 5), t: "\\sin^{5} x" }]); aE = `${cE(F(k, 3))}*sin(x)^3-${cE(F(k, 5))}*sin(x)^5`;
        steps = [T`Save one $\cos x$: $\sin^2 x\cos^2 x\cdot\cos x = \sin^2 x(1 - \sin^2 x)\cos x$.`, T`With $u = \sin x$: $${k === 1 ? "" : k}\int (u^2 - u^4)\,du = ${k === 1 ? "" : k}\left(\frac{u^3}{3} - \frac{u^5}{5}\right)$.`, T`So the answer is $${aT}$.`];
      } else if (o === 1) {
        fT = `${k === 1 ? "" : k}\\sin^{3} x\\cos^{2} x`; fE = `${k}*sin(x)^3*cos(x)^2`;
        aT = sumTex([{ c: F(-k, 3), t: "\\cos^{3} x" }, { c: F(k, 5), t: "\\cos^{5} x" }]); aE = `${cE(F(-k, 3))}*cos(x)^3+${cE(F(k, 5))}*cos(x)^5`;
        steps = [T`Save one $\sin x$: $(1 - \cos^2 x)\cos^2 x\cdot\sin x$.`, T`With $u = \cos x$, $du = -\sin x\,dx$: $-${k === 1 ? "" : k}\int (u^2 - u^4)\,du = -${k === 1 ? "" : k}\left(\frac{u^3}{3} - \frac{u^5}{5}\right)$.`, T`So the answer is $${aT}$.`];
      } else if (o === 2) {
        const n = r.int(1, 4);
        fT = `${k === 1 ? "" : k}\\tan^{${n}} x\\sec^{2} x`.replace("^{1}", ""); fE = `${k}*tan(x)^${n}*sec(x)^2`;
        const c = F(k, n + 1);
        aT = `${cT(c)}\\tan^{${n + 1}} x`; aE = `${cE(c)}*tan(x)^${n + 1}`;
        steps = [T`Let $u = \tan x$, so $du = \sec^2 x\,dx$.`, T`$${k === 1 ? "" : k}\int u^{${n}}\,du = ${cT(c)}u^{${n + 1}}$.`, T`So the answer is $${aT}$.`];
      } else {
        const n = r.int(1, 4);
        fT = `${k === 1 ? "" : k}\\sec^{${n}} x\\tan x`.replace("^{1}", ""); fE = `${k}*sec(x)^${n}*tan(x)`;
        const c = F(k, n);
        aT = `${cT(c)}\\sec^{${n}} x`.replace("^{1}", ""); aE = `${cE(c)}*sec(x)^${n}`;
        steps = [T`Write it as $${k === 1 ? "" : k}\sec^{${n - 1}} x\cdot(\sec x\tan x)$ and let $u = \sec x$, $du = \sec x\tan x\,dx$.`, T`$${k === 1 ? "" : k}\int u^{${n - 1}}\,du = ${cT(c)}u^{${n}}$.`, T`So the answer is $${aT}$.`];
      }
    }
    return prob(T`Find $\displaystyle\int ${fT}\,dx$. Omit $+ C$.`, anti(aE, aT),
      [level <= 2 ? "One factor is (a multiple of) the derivative of the other function's inside: try a substitution." : level === 4 ? "Only even powers: lower the power with a half-angle identity." : "Split off one factor and use a Pythagorean identity on the rest.", "Check your answer by differentiating it."],
      [...steps, T`$\displaystyle\int ${fT}\,dx = ${aT} + C$.`], { f: fE, kind });
  },
};

const facT = (a) => (a === 0 ? "x" : `(${xMinus(a)})`);
G["co.partialFrac"] = {
  lesson: L(
    T`**Partial fractions** split a rational function into simpler pieces you can integrate. When the denominator factors into distinct linear factors, $\dfrac{P(x)}{(x - a)(x - b)} = \dfrac{A}{x - a} + \dfrac{B}{x - b}$ (as long as $P$ has lower degree).`,
    T`**Cover-up method:** multiply both sides by $(x - a)(x - b)$ to get $P(x) = A(x - b) + B(x - a)$. Setting $x = a$ kills the $B$ term and gives $A = \frac{P(a)}{a - b}$; setting $x = b$ gives $B$.`,
    T`Each piece integrates to a logarithm: $\int\frac{A}{x - a}dx = A\ln|x - a|$. Partial fractions appear in control engineering (inverse Laplace transforms) and in logistic population models.`,
  ),
  gen(r, level) {
    const R = [4, 5, 6, 6, 6][level - 1];
    const nf = level === 3 ? 3 : 2;
    let roots, coef;
    for (let t = 0; t < 100; t++) {
      roots = r.sample(range(-R, R), nf).sort((x, y) => x - y);
      coef = roots.map(() => (level === 1 ? r.int(1, 5) : r.nz(-6, 6)));
      if (level !== 1 || roots.every((x) => x !== 0) || true) break;
    }
    let num = [F(0)];
    roots.forEach((a, i) => { num = pAdd(num, pScale(pRoots(roots.filter((_, j) => j !== i)), coef[i])); });
    const den = pRoots(roots);
    const fracT = `\\dfrac{${pTex(num)}}{${pTex(den)}}`;
    const names = ["A", "B", "C"];
    const formT = roots.map((a, i) => `\\dfrac{${names[i]}}{${xMinus(a)}}`).join(" + ");
    const factT = roots.map(facT).join("");
    const cover = roots.map((a, i) => { const others = roots.filter((_, j) => j !== i); const pv = pEval(num, a); const dv = others.reduce((s, b) => s * (a - b), 1); return T`$x = ${a}$: $${names[i]} = \frac{${fTex(pv)}}{${others.map((b) => `(${a} - ${par(b)})`).join("")}} = \frac{${fTex(pv)}}{${dv}} = ${coef[i]}$.`; });
    const data = { roots, coef, num: num.map(fStr), mode: "decomp" };
    if (level <= 3) {
      return prob(T`Write $${fracT}$ in the form $${formT}$. Give ${nf === 2 ? "$(A, B)$" : "$(A, B, C)$"}.`, tup(coef.map((c) => N(c))),
        [T`Factor the denominator: $${factT}$.`, T`Multiply through: $${pTex(num)} = ${roots.map((a, i) => `${names[i]}${roots.filter((_, j) => j !== i).map(facT).join("")}`).join(" + ")}$, then substitute each root.`],
        [T`The denominator factors as $${factT}$.`, ...cover, T`So $${fracT} = ${roots.map((a, i) => `\frac{${coef[i]}}{${xMinus(a)}}`).join(" + ")}$.`.replace(/\+ \\frac\{-/g, "- \\frac{")], data);
    }
    const lnT = roots.map((a, i) => ({ c: coef[i], t: `\\ln|${xMinus(a)}|` }));
    if (level === 4) {
      const aT = sumTex(lnT), aE = roots.map((a, i) => `${coef[i]}*ln(abs(x-(${a})))`).join("+");
      return prob(T`Find $\displaystyle\int ${fracT}\,dx$. Omit $+ C$.`, anti(aE, aT),
        [T`Factor the denominator as $${factT}$ and split into partial fractions.`, T`$\int\frac{A}{x - a}\,dx = A\ln|x - a|$.`],
        [T`The denominator factors as $${factT}$.`, ...cover, T`Integrate each piece: $${aT} + C$.`], { ...data, mode: "int" });
    }
    const p = Math.max(...roots) + r.int(1, 3), q = p + r.int(1, 4);
    const pieces = roots.map((a, i) => ({ c: coef[i], ratio: F(q - a, p - a) }));
    const aT = sumTex(pieces.map((x) => ({ c: x.c, t: `\\ln ${fTex(x.ratio).startsWith("\\frac") ? `\\left(${fTex(x.ratio)}\\right)` : fTex(x.ratio)}` })));
    const aE = pieces.map((x) => `${x.c}*ln(${fStr(x.ratio)})`).join("+");
    return prob(T`Evaluate $\displaystyle\int_{${p}}^{${q}} ${fracT}\,dx$. Give an exact answer using logarithms.`, exAns(aE, aT),
      [T`Split into partial fractions first: the denominator is $${factT}$.`, T`Use $\ln b - \ln a = \ln\frac{b}{a}$ for each piece.`],
      [...cover, T`An antiderivative is $${sumTex(lnT)}$.`, T`Evaluate from $${p}$ to $${q}$: $${aT}$.`], { ...data, mode: "def", p, q });
  },
};

G["co.improper"] = {
  lesson: L(
    T`An **improper integral** has an infinite limit or an integrand that blows up. Define it as a limit: $\displaystyle\int_1^{\infty} f(x)\,dx = \lim_{b\to\infty}\int_1^{b} f(x)\,dx$. If the limit is a finite number the integral **converges**; otherwise it diverges.`,
    T`**p-integrals:** $\displaystyle\int_1^{\infty}\frac{dx}{x^p}$ converges exactly when $p > 1$, with value $\frac{1}{p - 1}$. Near zero it flips: $\displaystyle\int_0^{1}\frac{dx}{x^p}$ converges exactly when $p < 1$, with value $\frac{1}{1 - p}$.`,
    T`Exponential decay always wins: $\displaystyle\int_0^{\infty} e^{-kx}\,dx = \frac{1}{k}$ for $k > 0$. Improper integrals measure total amounts over all time, such as the total drug absorbed from a dose whose concentration decays exponentially, or escape velocity from a planet's gravity.`,
  ),
  gen(r, level) {
    const c = r.int(1, 9);
    const cs = c === 1 ? "" : c;
    let q, val, steps, data;
    if (level === 1 || level === 2) {
      const p = level === 1 ? F(r.int(2, 4)) : r.pick([F(3, 2), F(4, 3), F(5, 4), F(5, 3), F(7, 4), F(5, 2)]);
      val = fDiv(F(c), fSub(p, F(1)));
      q = T`Evaluate $\displaystyle\int_{1}^{\infty} \frac{${c}}{x^{${fTex(p)}}}\,dx$.`;
      steps = [T`Antiderivative: $${c}\cdot\frac{x^{${fTex(fSub(F(1), p))}}}{${fTex(fSub(F(1), p))}} = -\frac{${c}}{${fTex(fSub(p, F(1)))}}x^{-${fTex(fSub(p, F(1)))}}$.`, T`As $b \to \infty$ the term with $b$ goes to $0$, so the value is $0 - \left(-\frac{${c}}{${fTex(fSub(p, F(1)))}}\right) = ${fTex(val)}$.`];
      data = { kind: "pow", c, p: fStr(p), lo: 1 };
    } else if (level === 3) {
      const p = r.int(2, 3), a = r.int(2, 5);
      val = F(c, (p - 1) * a ** (p - 1));
      q = T`Evaluate $\displaystyle\int_{${a}}^{\infty} \frac{${c}}{x^{${p}}}\,dx$.`;
      steps = [T`Antiderivative: $-\frac{${c}}{${p - 1}x^{${p - 1}}}$.`, T`$\lim_{b\to\infty}\left(-\frac{${c}}{${p - 1}b^{${p - 1}}}\right) + \frac{${c}}{${p - 1}\cdot ${a}^{${p - 1}}} = ${fTex(val)}$.`];
      data = { kind: "pow", c, p: String(p), lo: a };
    } else if (level === 4) {
      const k = r.int(1, 6), xe = r.chance();
      val = xe ? F(c, k * k) : F(c, k);
      const ex = k === 1 ? "e^{-x}" : `e^{-${k}x}`;
      q = T`Evaluate $\displaystyle\int_{0}^{\infty} ${cs}${xe ? "x" : ""}${ex}\,dx$.`;
      steps = xe ? [T`By parts with $u = x$: $\int xe^{-${k}x}dx = -\frac{x}{${k}}e^{-${k}x} - \frac{1}{${k * k}}e^{-${k}x}$.`, T`At $\infty$ both terms vanish; at $0$ the value is $-\frac{1}{${k * k}}$. So the integral is $${c}\cdot\frac{1}{${k * k}} = ${fTex(val)}$.`]
        : [T`Antiderivative: $-\frac{${c}}{${k}}${ex}$.`, T`At $\infty$ it is $0$; at $0$ it is $-\frac{${c}}{${k}}$. So the value is $${fTex(val)}$.`];
      data = { kind: xe ? "xexp" : "exp", c, k };
    } else {
      if (r.chance(0.5)) {
        const [p, bs] = r.pick([[F(1, 2), [1, 4, 9, 16]], [F(1, 3), [1, 8, 27]], [F(2, 3), [1, 8, 27, 64]]]);
        const b = r.pick(bs);
        const e = fSub(F(1), p); // 1 - p
        const bpow = Math.round(Math.pow(b, fVal(e)));
        val = fDiv(F(c * bpow), e);
        q = T`Evaluate $\displaystyle\int_{0}^{${b}} \frac{${c}}{x^{${fTex(p)}}}\,dx$ (the integrand is unbounded at $0$).`;
        steps = [T`Antiderivative: $\frac{${c}}{${fTex(e)}}x^{${fTex(e)}}$, which tends to $0$ as $x \to 0^+$ because the power is positive.`, T`Value: $\frac{${c}}{${fTex(e)}}\cdot ${b}^{${fTex(e)}} = \frac{${c}\cdot ${bpow}}{${fTex(e)}} = ${fTex(val)}$.`];
        data = { kind: "pow0", c, p: fStr(p), hi: b };
      } else {
        const a = r.int(1, 6);
        const k = F(c, 2 * a);
        q = T`Evaluate $\displaystyle\int_{0}^{\infty} \frac{${c}}{x^{2} + ${a * a}}\,dx$. Give an exact answer.`;
        return prob(q, piAns(k), ["Use $\\int\\frac{dx}{x^2 + a^2} = \\frac{1}{a}\\arctan\\frac{x}{a}$.", "$\\arctan$ tends to $\\frac{\\pi}{2}$ as its input goes to infinity."],
          [T`Antiderivative: $\frac{${c}}{${a}}\arctan\frac{x}{${a}}$.`, T`$\frac{${c}}{${a}}\left(\frac{\pi}{2} - 0\right) = ${kPiTex(k)}$.`], { kind: "atan", c, a });
      }
    }
    return prob(q, fracAns(val), ["Replace the troublesome limit by a variable and take a limit at the end.", level === 4 ? "Exponential terms like $e^{-kb}$ go to 0 as $b \\to \\infty$." : "Use the power rule; a negative power of $b$ goes to 0 as $b \\to \\infty$."], [...steps, T`The integral converges to $${fTex(val)}$.`], data);
  },
};

function volFn(kind, r) {
  // returns { top: {e,t,sq,p}, bot, a, b, axis }
  const P = (arr) => ({ p: pN(arr), sq: pMul(pN(arr), pN(arr)), e: pExpr(pN(arr)), t: pTex(pN(arr)) });
  if (kind === "cone") { const k = r.int(1, 3), h = r.int(1, 6); return { top: P([0, k]), bot: P([0]), a: 0, b: h, axis: "x" }; }
  if (kind === "sqrt") { const k = r.int(1, 4), b = r.int(1, 6); return { top: { p: null, sq: pN([0, k]), e: `sqrt(${k}*x)`, t: `\\sqrt{${k === 1 ? "" : k}x}` }, bot: P([0]), a: 0, b, axis: "x" }; }
  if (kind === "poly") { const c = r.int(0, 4), m = r.pick([1, 2]), b = r.int(1, 3); return { top: P(m === 2 ? [c, 0, 1] : [c, r.int(1, 3)]), bot: P([0]), a: 0, b, axis: "x" }; }
  if (kind === "washer") {
    if (r.chance()) { const s = r.int(1, 3); return { top: P([0, s]), bot: P([0, 0, 1]), a: 0, b: s, axis: "x" }; }
    const s = r.int(1, 3); return { top: P([s * s]), bot: P([0, 0, 1]), a: 0, b: s, axis: "x" };
  }
  if (r.chance()) { const s = r.int(1, 4); return { top: P([0, s, -1]), bot: P([0]), a: 0, b: s, axis: "y" }; }
  const k = r.int(1, 3), b = r.int(1, 3); return { top: P([0, 0, k]), bot: P([0]), a: 0, b, axis: "y" };
}
G["co.volume"] = {
  lesson: L(
    T`Spin a flat region around an axis and it sweeps out a **solid of revolution**. Slice it into thin pieces and add them up with an integral.`,
    T`**Disc method** (spinning about the $x$-axis): each slice is a disc of radius $f(x)$, so $V = \displaystyle\int_a^b \pi f(x)^2\,dx$. If the region has a hole (between an outer curve $R(x)$ and an inner curve $r(x)$), each slice is a **washer**: $V = \displaystyle\int_a^b \pi\left(R^2 - r^2\right)dx$.`,
    T`**Shell method** (spinning about the $y$-axis): a thin vertical strip at $x$ becomes a cylindrical shell of radius $x$ and height $f(x)$, so $V = \displaystyle\int_a^b 2\pi x f(x)\,dx$.`,
    T`Designers use these formulas to find the volume of vases, bottles, lenses and rocket nose cones. Keep $\pi$ in the answer for an exact result.`,
  ),
  gen(r, level) {
    const kind = ["cone", "sqrt", "poly", "washer", "shell"][level - 1];
    const v = volFn(kind, r);
    const { top, bot, a, b, axis } = v;
    let k, steps;
    const region = bot.e === "0" ? T`the region under $y = ${top.t}$ above the $x$-axis for $${a} \le x \le ${b}$` : T`the region between $y = ${top.t}$ (above) and $y = ${bot.t}$ (below) for $${a} \le x \le ${b}$`;
    if (axis === "x") {
      const integrand = bot.e === "0" ? top.sq : pSub(top.sq, bot.sq);
      k = pDefInt(integrand, a, b);
      steps = [bot.e === "0" ? T`Discs of radius $${top.t}$: $V = \pi\int_{${a}}^{${b}} \left(${top.t}\right)^2dx = \pi\int_{${a}}^{${b}} \left(${pTex(top.sq)}\right)dx$.` : T`Washers with outer radius $${top.t}$ and inner radius $${bot.t}$: $V = \pi\int_{${a}}^{${b}} \left(${pTex(integrand)}\right)dx$.`,
        T`Antiderivative: $${pTex(pInt(integrand))}$; from $${a}$ to $${b}$ this is $${fTex(k)}$.`];
    } else {
      const integrand = pMul(pN([0, 1]), top.p);
      k = fMul(F(2), pDefInt(integrand, a, b));
      steps = [T`Shells of radius $x$ and height $${top.t}$: $V = 2\pi\int_{${a}}^{${b}} x\left(${top.t}\right)dx = 2\pi\int_{${a}}^{${b}} \left(${pTex(integrand)}\right)dx$.`, T`$\int_{${a}}^{${b}} \left(${pTex(integrand)}\right)dx = ${fTex(pDefInt(integrand, a, b))}$, so $V = 2\pi\cdot ${fTex(pDefInt(integrand, a, b))}$.`];
    }
    return prob(T`Find the exact volume of the solid formed by rotating ${region} about the ${axis === "x" ? "$x$" : "$y$"}-axis.`, piAns(k),
      [axis === "x" ? (bot.e === "0" ? "Use discs: $V = \\pi\\int f(x)^2\\,dx$." : "Use washers: $V = \\pi\\int (R^2 - r^2)\\,dx$.") : "Use shells: $V = 2\\pi\\int x f(x)\\,dx$.", "Expand the integrand into a polynomial before integrating."],
      [...steps, T`$V = ${kPiTex(k)}$.`], { kind, axis, top: top.e, bot: bot.e, a, b },
      { visual: { type: "plane", xmin: -1, xmax: b + 1, ymin: -1, ymax: Math.max(2, Math.ceil(fVal(axis === "x" ? pEval(top.sq, b) : F(0)) ** 0.5) + 2, b * b + 2 > 12 ? 12 : b * b + 2), grid: true, fns: [top.e, ...(bot.e === "0" ? [] : [bot.e])] } });
  },
};

G["co.arcLength"] = {
  lesson: L(
    T`The **arc length** of $y = f(x)$ from $x = a$ to $x = b$ is $L = \displaystyle\int_a^b \sqrt{1 + f'(x)^2}\,dx$. It comes from adding up tiny hypotenuses $\sqrt{dx^2 + dy^2}$.`,
    T`Most curves give integrals with no neat antiderivative, so textbooks (and this skill) use curves designed to work: for them $1 + f'(x)^2$ turns out to be a perfect square, and the square root disappears.`,
    T`Example: for $y = \frac{2}{3}x^{3/2}$, $f'(x) = x^{1/2}$ and $1 + f'^2 = 1 + x$, so $L = \int\sqrt{1 + x}\,dx = \frac{2}{3}(1 + x)^{3/2}$. Road and railway designers compute arc lengths to know how much track or cable a curved route needs.`,
  ),
  gen(r, level) {
    let fT, fE, a, b, L0, steps;
    if (level === 1) {
      const [p, q] = r.pick([[3, 4], [4, 3], [5, 12], [12, 5], [8, 15]]);
      const m = F(p * r.sign(), q), c = r.int(-5, 5); a = r.int(-3, 2); b = a + q * r.int(1, 2) / (r.chance() ? 1 : 1);
      b = a + r.int(1, 6);
      const hyp = Math.round(Math.hypot(p, q));
      L0 = F((b - a) * hyp, q);
      fT = sumTex([{ c: m, t: "x" }, { c, t: "" }]); fE = `${cE(m)}*x+${c}`;
      steps = [T`$f'(x) = ${fTex(m)}$, so $\sqrt{1 + f'^2} = \sqrt{1 + ${fTex(fMul(m, m))}} = \sqrt{\frac{${hyp * hyp}}{${q * q}}} = \frac{${hyp}}{${q}}$.`, T`$L = \frac{${hyp}}{${q}}(${b} - ${par(a)}) = ${fTex(L0)}$.`];
    } else if (level <= 3) {
      const opts = [0, 3, 8, 15, 24, 35];
      if (level === 2) { a = 0; b = r.pick([3, 8, 15, 24]); } else { const s = r.sample(opts.slice(1), 2).sort((x, y) => x - y); [a, b] = s; }
      const up = (x) => Math.round(Math.pow(1 + x, 1.5));
      L0 = fMul(F(2, 3), F(up(b) - up(a)));
      fT = T`\frac{2}{3}x^{3/2}`; fE = "(2/3)*x^(3/2)";
      steps = [T`$f'(x) = x^{1/2}$, so $1 + f'(x)^2 = 1 + x$.`, T`$L = \int_{${a}}^{${b}}\sqrt{1 + x}\,dx = \left[\frac{2}{3}(1 + x)^{3/2}\right]_{${a}}^{${b}} = \frac{2}{3}\left(${up(b)} - ${up(a)}\right) = ${fTex(L0)}$.`];
    } else if (level === 4) {
      a = r.pick([1, 1, 2]); b = a + r.int(1, 2);
      const Fx = (x) => fSub(F(x ** 3, 6), F(1, 2 * x));
      L0 = fSub(Fx(b), Fx(a));
      fT = T`\frac{x^{3}}{6} + \frac{1}{2x}`; fE = "x^3/6+1/(2*x)";
      steps = [T`$f'(x) = \frac{x^2}{2} - \frac{1}{2x^2}$, so $1 + f'^2 = \frac{x^4}{4} + \frac{1}{2} + \frac{1}{4x^4} = \left(\frac{x^2}{2} + \frac{1}{2x^2}\right)^2$.`, T`$L = \int_{${a}}^{${b}}\left(\frac{x^2}{2} + \frac{1}{2x^2}\right)dx = \left[\frac{x^3}{6} - \frac{1}{2x}\right]_{${a}}^{${b}} = ${fTex(L0)}$.`];
    } else {
      a = r.pick([1, 1, 2]); b = a + r.int(1, 2);
      const Fx = (x) => fSub(F(x ** 4, 8), F(1, 4 * x * x));
      L0 = fSub(Fx(b), Fx(a));
      fT = T`\frac{x^{4}}{8} + \frac{1}{4x^{2}}`; fE = "x^4/8+1/(4*x^2)";
      steps = [T`$f'(x) = \frac{x^3}{2} - \frac{1}{2x^3}$, so $1 + f'^2 = \left(\frac{x^3}{2} + \frac{1}{2x^3}\right)^2$.`, T`$L = \int_{${a}}^{${b}}\left(\frac{x^3}{2} + \frac{1}{2x^3}\right)dx = \left[\frac{x^4}{8} - \frac{1}{4x^2}\right]_{${a}}^{${b}} = ${fTex(L0)}$.`];
    }
    return prob(T`Find the exact arc length of $y = ${fT}$ from $x = ${a}$ to $x = ${b}$.`, fracAns(L0),
      ["Use $L = \\int_a^b\\sqrt{1 + f'(x)^2}\\,dx$.", "Simplify $1 + f'(x)^2$: it should be a perfect square."], [...steps, T`Arc length $= ${fTex(L0)}$.`], { f: fE, a, b });
  },
};

G["co.seqLimit"] = {
  lesson: L(
    T`A **sequence** $a_1, a_2, a_3, \ldots$ **converges** to $L$ if its terms get and stay as close to $L$ as you like once $n$ is large enough.`,
    T`**Ratios of polynomials:** divide top and bottom by the highest power of $n$ in the denominator. Equal degrees give the ratio of leading coefficients; a smaller top degree gives $0$.`,
    T`**Famous limits:** $\left(1 + \frac{a}{n}\right)^n \to e^a$ (this is continuous compounding), $n\sin\frac{a}{n} \to a$, and $n\ln\left(1 + \frac{a}{n}\right) \to a$. For $\sqrt{n^2 + an} - n$, multiply by the conjugate: it becomes $\frac{an}{\sqrt{n^2 + an} + n} \to \frac{a}{2}$.`,
    T`Banks use the first limit to explain why interest compounded more and more often approaches a definite cap rather than growing without bound.`,
  ),
  gen(r, level) {
    let fT, fE, ans, steps;
    if (level <= 2) {
      const dTop = level === 1 ? 1 : r.int(1, 3), dBot = level === 1 ? 1 : r.int(dTop, 3);
      const top = pN([...Array.from({ length: dTop }, () => r.int(-9, 9)), r.nz(-9, 9)]);
      const bot = pN([...Array.from({ length: dBot }, () => r.int(1, 9)), r.int(1, 9)]);
      const lim = dTop < dBot ? F(0) : fDiv(top[dTop], bot[dBot]);
      fT = `\\dfrac{${pTex(top, "n")}}{${pTex(bot, "n")}}`; fE = `(${pExpr(top, "n")})/(${pExpr(bot, "n")})`;
      ans = fracAns(lim);
      steps = [T`Divide top and bottom by $n^{${dBot}}$.`, dTop < dBot ? T`Every term on top then has a negative power of $n$ and goes to $0$, while the bottom tends to $${fTex(bot[dBot])}$.` : T`Only the leading terms survive: $\frac{${fTex(top[dTop])}}{${fTex(bot[dBot])}}$.`, T`The limit is $${fTex(lim)}$.`];
    } else if (level === 3) {
      const a = r.nz(-5, 5), b = r.int(1, 3);
      fT = T`\left(1 ${a < 0 ? "-" : "+"} \frac{${Math.abs(a)}}{n}\right)^{${b === 1 ? "" : b}n}`; fE = `(1+${a}/n)^(${b}*n)`;
      ans = exAns(`exp(${a * b})`, `e^{${a * b}}`);
      steps = [T`Use $\left(1 + \frac{a}{n}\right)^n \to e^{a}$ with $a = ${a}$.`, T`Raising to the power ${b} gives $\left(e^{${a}}\right)^{${b}} = e^{${a * b}}$.`];
    } else if (level === 4) {
      const a = r.nz(-9, 9), c = r.int(-5, 9), two = r.chance();
      if (two) {
        const b2 = r.nz(-9, 9);
        if (b2 === a) return G["co.seqLimit"].gen(r, level);
        fT = T`\sqrt{n^2 ${a < 0 ? "-" : "+"} ${Math.abs(a)}n ${c < 0 ? "-" : "+"} ${Math.abs(c)}} - \sqrt{n^2 ${b2 < 0 ? "-" : "+"} ${Math.abs(b2)}n}`; fE = `sqrt(n^2+${a}*n+${c})-sqrt(n^2+${b2}*n)`;
        const lim = F(a - b2, 2); ans = fracAns(lim);
        steps = [T`Multiply by the conjugate: the numerator becomes $(${a} - ${par(b2)})n + ${c}$.`, T`The denominator behaves like $2n$, so the limit is $\frac{${a - b2}}{2} = ${fTex(lim)}$.`];
      } else {
        fT = T`\sqrt{n^2 ${a < 0 ? "-" : "+"} ${Math.abs(a)}n} - n`; fE = `sqrt(n^2+${a}*n)-n`;
        const lim = F(a, 2); ans = fracAns(lim);
        steps = [T`Multiply and divide by the conjugate $\sqrt{n^2 + ${a}n} + n$: the expression becomes $\frac{${a}n}{\sqrt{n^2 + ${a}n} + n}$.`, T`Divide by $n$: $\frac{${a}}{\sqrt{1 + ${a}/n} + 1} \to \frac{${a}}{2} = ${fTex(lim)}$.`];
      }
    } else {
      const o = r.int(0, 2), a = r.int(2, 9), c = r.int(1, 9), d = r.int(1, 9);
      if (o === 0) { fT = T`n\sin\left(\frac{${a}}{n}\right)`; fE = `n*sin(${a}/n)`; ans = fracAns(F(a)); steps = [T`Write it as $${a}\cdot\frac{\sin(${a}/n)}{${a}/n}$.`, T`As $n \to \infty$, $\frac{${a}}{n} \to 0$ and $\frac{\sin u}{u} \to 1$, so the limit is $${a}$.`]; }
      else if (o === 1) { fT = T`n\ln\left(1 + \frac{${a}}{n}\right)`; fE = `n*ln(1+${a}/n)`; ans = fracAns(F(a)); steps = [T`$n\ln\left(1 + \frac{${a}}{n}\right) = \ln\left(1 + \frac{${a}}{n}\right)^{n}$.`, T`The inside tends to $e^{${a}}$, and $\ln e^{${a}} = ${a}$.`]; }
      else { fT = T`\dfrac{${c}n + \sin n}{${d}n}`; fE = `(${c}*n+sin(n))/(${d}*n)`; const lim = F(c, d); ans = fracAns(lim); steps = [T`Split: $\frac{${c}}{${d}} + \frac{\sin n}{${d}n}$.`, T`$|\sin n| \le 1$, so the second part is squeezed to $0$. The limit is $${fTex(lim)}$.`]; }
    }
    return prob(T`Find $\displaystyle\lim_{n \to \infty} ${fT}$.`, ans, ["Ask which part of the expression dominates when $n$ is huge.", level === 3 ? "Recall the limit that defines $e$." : level === 4 ? "Multiply by the conjugate." : "Divide everything by the highest power of $n$, or use a known limit."], steps, { f: fE, level });
  },
};

const ALT = { // term b_n (positive part) for sum_{n>=1} (-1)^{n+1} b_n
  p1: { t: T`\frac{1}{n}`, b: (n) => F(1, n) }, p2: { t: T`\frac{1}{n^{2}}`, b: (n) => F(1, n * n) }, p3: { t: T`\frac{1}{n^{3}}`, b: (n) => F(1, n ** 3) },
  g2: { t: T`\frac{1}{2^{n}}`, b: (n) => F(1, 2 ** n) }, g3: { t: T`\frac{1}{3^{n}}`, b: (n) => F(1, 3 ** n) }, fact: { t: T`\frac{1}{n!}`, b: (n) => F(1, factorial(n)) },
};
const ALTCLASS = [
  ["\\frac{1}{\\sqrt{n}}", "cond", "the p-series with $p = \\frac{1}{2}$ diverges, but the terms decrease to 0"],
  ["\\frac{1}{n}", "cond", "the harmonic series diverges, but the terms decrease to 0"],
  ["\\frac{1}{n^{2}}", "abs", "$\\sum\\frac{1}{n^2}$ is a convergent p-series ($p = 2 > 1$)"],
  ["\\frac{1}{n^{3/2}}", "abs", "$\\sum\\frac{1}{n^{3/2}}$ is a convergent p-series"],
  ["\\frac{n}{n + 1}", "div", "the terms tend to 1, not 0, so the divergence test applies"],
  ["\\frac{1}{2^{n}}", "abs", "$\\sum\\frac{1}{2^n}$ is a convergent geometric series"],
  ["\\frac{1}{n!}", "abs", "$\\sum\\frac{1}{n!}$ converges by the ratio test"],
  ["\\frac{n}{n^{2} + 1}", "cond", "$\\frac{n}{n^2 + 1}$ behaves like $\\frac{1}{n}$, whose series diverges, but the terms decrease to 0"],
  ["\\frac{n^{2}}{n^{2} + 1}", "div", "the terms tend to 1, so they do not go to 0"],
  ["\\frac{1}{\\ln(n + 1)}", "cond", "$\\frac{1}{\\ln(n+1)} > \\frac{1}{n + 1}$, so the absolute series diverges, but the terms decrease to 0"],
  ["\\frac{2^{n}}{n^{2}}", "div", "the terms grow without bound"],
  ["\\frac{1}{n\\sqrt{n} + 1}", "abs", "it is smaller than $\\frac{1}{n^{3/2}}$, a convergent p-series"],
];
G["co.altSeries"] = {
  lesson: L(
    T`An **alternating series** has terms whose signs flip: $\sum (-1)^{n+1}b_n = b_1 - b_2 + b_3 - \cdots$ with $b_n > 0$.`,
    T`**Alternating series test:** if $b_n$ decreases and $b_n \to 0$, the series converges. Better still, the **error** after stopping at $N$ terms is at most the first omitted term: $|S - S_N| \le b_{N+1}$.`,
    T`A convergent series converges **absolutely** if $\sum |a_n|$ also converges, and **conditionally** if it converges only thanks to the cancelling signs. $\sum\frac{(-1)^{n+1}}{n}$ is the classic conditional example.`,
    T`Calculators use this error bound to decide how many terms of a series they need for a guaranteed number of correct digits.`,
  ),
  gen(r, level) {
    const mode = level === 1 ? "bound" : level === 2 ? "partial" : level === 3 ? "terms" : level === 4 ? "classify" : r.pick(["terms", "classify", "terms"]);
    const seriesT = (t) => T`\displaystyle\sum_{n=1}^{\infty} (-1)^{n+1}${t}`;
    if (mode === "classify") {
      const pool = level === 4 ? ALTCLASS.slice(0, 7) : ALTCLASS;
      const [t, cls, why] = r.pick(pool);
      const names = { abs: "Converges absolutely", cond: "Converges conditionally", div: "Diverges" };
      const m = mc(r, Object.keys(names).map((key) => ({ key, t: names[key] })), cls);
      return prob(T`Classify $${seriesT(t)}$.`, m.a, ["First check that the terms go to 0; if not, the series diverges.", "Then test the series of absolute values."],
        [T`Look at $b_n = ${t}$: ${why}.`, T`So the series ${names[cls].toLowerCase()}.`], { mode, t, cls }, { choices: m.choices });
    }
    const key = mode === "terms" ? r.pick(level === 3 ? ["p1", "p2", "fact"] : ["p2", "p3", "fact", "g2"]) : r.pick(["p1", "p2", "g2", "g3", "fact"]);
    const S = ALT[key];
    if (mode === "bound") {
      const Nn = r.int(3, 9), b = S.b(Nn + 1);
      return prob(T`The series $${seriesT(S.t)}$ is approximated by its first ${Nn} terms, $S_{${Nn}}$. What upper bound does the alternating series estimation theorem give for the error $|S - S_{${Nn}}|$?`, fracAns(b),
        ["The error is at most the first term you left out.", T`That is $b_{${Nn + 1}}$.`], [T`The first omitted term is $b_{${Nn + 1}} = ${fTex(b)}$.`, T`So $|S - S_{${Nn}}| \le ${fTex(b)}$.`], { mode, key, N: Nn });
    }
    if (mode === "partial") {
      const k = key === "fact" || key === "p1" ? key : r.pick(["p1", "p2", "g2"]);
      const Nn = r.int(3, 5);
      const terms = range(1, Nn).map((n) => fMul(F(n % 2 ? 1 : -1), ALT[k].b(n)));
      const s = fSum(terms);
      return prob(T`Find the partial sum $S_{${Nn}}$ of $${seriesT(ALT[k].t)}$ as a fraction.`, fracAns(s), ["Write out the first terms with alternating signs, starting with $+$.", "Use a common denominator."],
        [T`$S_{${Nn}} = ${terms.map((x, i) => (i === 0 ? fTex(x) : (x.n < 0 ? " - " : " + ") + fTex(fAbs(x)))).join("")}$.`, T`$S_{${Nn}} = ${fTex(s)}$.`], { mode, key: k, N: Nn });
    }
    const M = key === "fact" ? r.pick([1000, 10000, 100000]) : key === "p1" ? r.pick([50, 100, 200]) : key === "p3" ? r.pick([1000, 10000]) : key === "g2" ? r.pick([100, 1000, 5000]) : r.pick([100, 1000, 2500]);
    let n = 1; while (!(fVal(S.b(n)) < 1 / M)) n++;
    const Nn = n - 1;
    return prob(T`What is the smallest number of terms $N$ for which the alternating series estimation theorem guarantees that $S_N$ approximates $${seriesT(S.t)}$ with error less than $\frac{1}{${M}}$?`, N(Nn),
      [T`You need the first omitted term $b_{N+1} < \frac{1}{${M}}$.`, "Find the first $n$ with $b_n < \\frac{1}{" + M + "}$; then $N = n - 1$."],
      [T`$b_{${n - 1}} = ${fTex(S.b(n - 1))} \ge \frac{1}{${M}}$ but $b_{${n}} = ${fTex(S.b(n))} < \frac{1}{${M}}$.`, T`So the first omitted term must be $b_{${n}}$, which means $N = ${Nn}$.`], { mode, key, M });
  },
};

const RAD = {
  geo: (k, h) => ({ t: T`\frac{${xMinusP(h)}^{n}}{${k}^{n}}`, R: F(k), why: T`$\left|\frac{a_{n+1}}{a_n}\right| = \frac{|${xMinus(h)}|}{${k}}$` }),
  poly: (k, h, p) => ({ t: p > 0 ? T`\frac{n${p === 1 ? "" : "^{" + p + "}"}${xMinusP(h)}^{n}}{${k}^{n}}` : T`\frac{${xMinusP(h)}^{n}}{n${p === -1 ? "" : "^{" + -p + "}"}\,${k}^{n}}`, R: F(k), why: T`$\left|\frac{a_{n+1}}{a_n}\right| = \left(\frac{n + 1}{n}\right)^{${p}}\frac{|${xMinus(h)}|}{${k}} \to \frac{|${xMinus(h)}|}{${k}}$` }),
  scaled: (m, h) => ({ t: T`\frac{${m}^{n}${xMinusP(h)}^{n}}{n + 1}`, R: F(1, m), why: T`$\left|\frac{a_{n+1}}{a_n}\right| = ${m}\cdot\frac{n + 1}{n + 2}|${xMinus(h)}| \to ${m}|${xMinus(h)}|$` }),
  even: (k) => ({ t: T`\frac{x^{2n}}{${k}^{n}}`, R: null, why: T`$\left|\frac{a_{n+1}}{a_n}\right| = \frac{x^2}{${k}}$, which is less than 1 when $|x| < \sqrt{${k}}$` }),
};
G["co.radius"] = {
  lesson: L(
    T`A **power series** $\sum c_n(x - a)^n$ is like a polynomial that never ends. It converges on an interval centred at $a$, and the half-width $R$ of that interval is the **radius of convergence**.`,
    T`**Ratio test recipe:** compute $\displaystyle\lim_{n\to\infty}\left|\frac{a_{n+1}}{a_n}\right|$ where $a_n$ is the whole term (including the $x$ part). The series converges when this limit is less than $1$; solve that inequality for $|x - a|$.`,
    T`Factors like $n$, $n^2$ or $\frac{1}{n}$ do not change the radius, because $\frac{n + 1}{n} \to 1$. The endpoints $x = a \pm R$ must be tested separately.`,
    T`Physicists and engineers replace hard functions by power series inside the radius of convergence; outside it, the series is useless.`,
  ),
  gen(r, level) {
    let info, kind, k, h = 0, p = 0;
    if (level === 1) { kind = "geo"; k = r.int(2, 9); info = RAD.geo(k, 0); }
    else if (level === 2) { kind = "poly"; k = r.int(2, 9); p = r.pick([1, 2, -1, -2]); info = RAD.poly(k, 0, p); }
    else if (level === 3) { h = r.nz(-5, 5); k = r.int(2, 9); if (r.chance()) { kind = "geo"; info = RAD.geo(k, h); } else { kind = "poly"; p = r.pick([1, 2, -1, -2]); info = RAD.poly(k, h, p); } }
    else if (level === 4) {
      if (r.chance()) { kind = "scaled"; k = r.int(2, 9); h = r.int(-4, 4); info = RAD.scaled(k, h); }
      else { kind = "even"; k = r.pick([4, 9, 16, 25, 36, 49]); info = RAD.even(k); info.R = F(Math.round(Math.sqrt(k))); }
    } else {
      if (r.chance(0.35)) {
        kind = "nfact";
        return prob(T`Find the radius of convergence of $\displaystyle\sum_{n=1}^{\infty} \frac{n!\,x^{n}}{n^{n}}$. Give an exact answer.`, exAns("e", "e"),
          ["Use the ratio test and simplify $\\frac{(n+1)!}{n!}$ and $\\frac{n^n}{(n+1)^{n+1}}$.", "You should meet $\\left(\\frac{n}{n+1}\\right)^n \\to \\frac{1}{e}$."],
          [T`$\left|\frac{a_{n+1}}{a_n}\right| = (n + 1)\cdot\frac{n^{n}}{(n + 1)^{n+1}}|x| = \left(\frac{n}{n + 1}\right)^{n}|x|$.`, T`$\left(\frac{n}{n+1}\right)^n = \frac{1}{(1 + 1/n)^n} \to \frac{1}{e}$, so we need $\frac{|x|}{e} < 1$: $R = e$.`], { kind });
      }
      kind = r.pick(["geo", "poly"]); k = r.int(2, 9); h = r.nz(-6, 6); p = r.pick([1, -1, 2]);
      info = kind === "geo" ? RAD.geo(k, h) : RAD.poly(k, h, p);
      const lo = h - k, hi = h + k;
      return prob(T`The power series $\displaystyle\sum_{n=1}^{\infty} ${info.t}$ converges for $a < x < b$ (and possibly at the endpoints). Find the endpoints $(a, b)$.`, tup([N(lo), N(hi)]),
        ["Use the ratio test to find the radius and centre.", "The interval runs from centre minus radius to centre plus radius."],
        [T`${info.why}, so we need $|${xMinus(h)}| < ${k}$.`, T`Centre $${h}$, radius $${k}$: $${lo} < x < ${hi}$.`], { kind, k, h, p, ask: "ends" });
    }
    return prob(T`Find the radius of convergence of $\displaystyle\sum_{n=1}^{\infty} ${info.t}$.`, fracAns(info.R),
      ["Apply the ratio test to the whole term, $x$-part included.", "Find the values of $|x - a|$ that make the limit less than 1."],
      [T`${info.why}.`, T`The series converges when $|${kind === "even" ? "x" : xMinus(h)}| < ${fTex(info.R)}$, so $R = ${fTex(info.R)}$.`], { kind, k, h, p, ask: "R" });
  },
};

// Taylor polynomial terms: list of {c (frac or expr-string pair), k}
function taylorTerms(coefs, a, v = "x") { // coefs: array of {c: frac} for (x-a)^k
  const base = a === 0 ? v : `(${xMinus(a, v)})`;
  return coefs.map((c, k) => ({ c, t: k === 0 ? "" : k === 1 ? base : `${base}^{${k}}`, e: k === 0 ? "" : k === 1 ? xMinusE(a, v) : `${xMinusE(a, v)}^${k}` }));
}
G["co.taylorPoly"] = {
  lesson: L(
    T`The **Taylor polynomial** of degree $n$ for $f$ centred at $x = a$ is $T_n(x) = f(a) + f'(a)(x - a) + \frac{f''(a)}{2!}(x - a)^2 + \cdots + \frac{f^{(n)}(a)}{n!}(x - a)^n$.`,
    T`It is the polynomial that matches $f$'s value and first $n$ derivatives at $a$, so near $a$ it is an excellent stand-in for $f$. Choosing $a$ near the inputs you care about makes the approximation better.`,
    T`Recipe: make a table of $f, f', f'', \ldots$, evaluate each at $a$, divide the $k$-th one by $k!$, and attach $(x - a)^k$. Keep the $(x - a)$ brackets; there is no need to expand.`,
    T`Example: near $a = 4$, $\sqrt{x} \approx 2 + \frac{x - 4}{4} - \frac{(x - 4)^2}{64}$. GPS receivers and physics engines use low-degree Taylor polynomials to make fast, accurate predictions.`,
  ),
  gen(r, level) {
    let fT, fE, a, n, coefs, aE = null, aT = null, steps;
    if (level === 1) {
      const P = pN([r.int(-6, 6), r.int(-5, 5), r.int(-4, 4), r.nz(-3, 3)]);
      a = r.nz(-3, 3); n = 2;
      const d1 = pDer(P), d2 = pDer(d1);
      coefs = [pEval(P, a), pEval(d1, a), fDiv(pEval(d2, a), F(2))];
      fT = pTex(P); fE = pExpr(P);
      steps = [T`$f(${a}) = ${fTex(coefs[0])}$, $f'(x) = ${pTex(d1)}$ so $f'(${a}) = ${fTex(coefs[1])}$, $f''(x) = ${pTex(d2)}$ so $f''(${a}) = ${fTex(pEval(d2, a))}$.`];
    } else if (level === 2 || (level === 5 && r.chance(0.3))) {
      a = r.pick([1, 2, 3, -1, -2, 4]); n = level === 5 ? 3 : 2;
      coefs = range(0, n).map((k) => F((k % 2 ? -1 : 1), a ** (k + 1)));
      fT = T`\frac{1}{x}`; fE = "1/x";
      steps = [T`$f^{(k)}(x) = \frac{(-1)^k k!}{x^{k+1}}$, so $\frac{f^{(k)}(${a})}{k!} = \frac{(-1)^k}{${par(a)}^{k+1}}$.`];
    } else if (level === 3) {
      const s = r.int(1, 5); a = s * s; n = 2;
      coefs = [F(s), F(1, 2 * s), F(-1, 8 * s ** 3)];
      fT = T`\sqrt{x}`; fE = "sqrt(x)";
      steps = [T`$f(${a}) = ${s}$, $f'(x) = \frac{1}{2\sqrt{x}}$ gives $f'(${a}) = \frac{1}{${2 * s}}$, $f''(x) = -\frac{1}{4x^{3/2}}$ gives $f''(${a}) = -\frac{1}{${4 * s ** 3}}$.`, T`Divide $f''(${a})$ by $2!$: $-\frac{1}{${8 * s ** 3}}$.`];
    } else if (level === 4) {
      if (r.chance()) {
        a = 1; n = r.int(3, 4);
        coefs = range(0, n).map((k) => (k === 0 ? F(0) : F(k % 2 ? 1 : -1, k)));
        fT = T`\ln x`; fE = "ln(x)";
        steps = [T`$f^{(k)}(x) = \frac{(-1)^{k+1}(k - 1)!}{x^k}$ for $k \ge 1$, so the coefficient of $(x - 1)^k$ is $\frac{(-1)^{k+1}}{k}$, and $f(1) = 0$.`];
      } else {
        a = r.nz(-2, 2); n = 3;
        const terms = range(0, n).map((k) => ({ c: F(1, factorial(k)), t: k === 0 ? "" : k === 1 ? `(${xMinus(a)})` : `(${xMinus(a)})^{${k}}`, e: k === 0 ? "" : `${xMinusE(a)}^${k}` }));
        aE = `exp(${a})*(${sumExpr(terms)})`; aT = `e^{${a}}\\left(${sumTex(terms)}\\right)`;
        fT = T`e^{x}`; fE = "exp(x)";
        steps = [T`Every derivative of $e^x$ is $e^x$, so $f^{(k)}(${a}) = e^{${a}}$ and the coefficients are $\frac{e^{${a}}}{k!}$.`];
      }
    } else {
      const o = r.int(0, 2);
      if (o === 0) {
        a = r.int(2, 5); n = 2;
        const terms = [{ c: F(1, a), t: `(${xMinus(a)})`, e: xMinusE(a) }, { c: F(-1, 2 * a * a), t: `(${xMinus(a)})^{2}`, e: `${xMinusE(a)}^2` }];
        aE = `ln(${a})+${sumExpr(terms)}`; aT = `\\ln ${a} + ${sumTex(terms)}`.replace("+ -", "- ");
        fT = T`\ln x`; fE = "ln(x)";
        steps = [T`$f(${a}) = \ln ${a}$, $f'(${a}) = \frac{1}{${a}}$, $f''(${a}) = -\frac{1}{${a * a}}$.`];
      } else {
        const cosC = o === 1;
        n = 2; a = 0;
        aE = cosC ? "-1+(x-pi)^2/2" : "1-(x-pi/2)^2/2";
        aT = cosC ? T`-1 + \frac{(x - \pi)^{2}}{2}` : T`1 - \frac{\left(x - \frac{\pi}{2}\right)^{2}}{2}`;
        fT = cosC ? T`\cos x` : T`\sin x`; fE = cosC ? "cos(x)" : "sin(x)";
        const at = cosC ? "\\pi" : "\\frac{\\pi}{2}";
        steps = [cosC ? T`$f(\pi) = -1$, $f'(\pi) = -\sin\pi = 0$, $f''(\pi) = -\cos\pi = 1$.` : T`$f\left(\frac{\pi}{2}\right) = 1$, $f'\left(\frac{\pi}{2}\right) = \cos\frac{\pi}{2} = 0$, $f''\left(\frac{\pi}{2}\right) = -1$.`];
        return prob(T`Find the degree-${n} Taylor polynomial of $f(x) = ${fT}$ centred at $x = ${at}$.`, fx(aE, ["x"], aT),
          ["Compute $f$, $f'$ and $f''$ at the centre.", "Divide the second derivative value by $2!$."], [...steps, T`$T_2(x) = ${aT}$.`], { f: fE, a: cosC ? Math.PI : Math.PI / 2, n });
      }
    }
    if (!aE) {
      const terms = taylorTerms(coefs, a);
      aE = sumExpr(terms); aT = sumTex(terms);
    }
    return prob(T`Find the degree-${n} Taylor polynomial of $f(x) = ${fT}$ centred at $x = ${a}$.`, fx(aE, ["x"], aT),
      ["List $f(a), f'(a), f''(a), \\ldots$ up to the degree you need.", "The coefficient of $(x - a)^k$ is $\\frac{f^{(k)}(a)}{k!}$."], [...steps, T`$T_{${n}}(x) = ${aT}$.`], { f: fE, a, n });
  },
};

G["co.paramDeriv"] = {
  lesson: L(
    T`A **parametric curve** gives both coordinates in terms of a parameter: $x = x(t)$, $y = y(t)$. Think of $t$ as time and $(x, y)$ as the position of a moving object.`,
    T`The slope of the curve is $\dfrac{dy}{dx} = \dfrac{dy/dt}{dx/dt}$, as long as $\frac{dx}{dt} \ne 0$.`,
    T`For the second derivative, differentiate the slope with respect to $t$ and divide by $\frac{dx}{dt}$ again: $\dfrac{d^2y}{dx^2} = \dfrac{\frac{d}{dt}\left(\frac{dy}{dx}\right)}{dx/dt}$. Animators and robot-arm programmers describe motion parametrically and need these slopes to keep paths smooth.`,
  ),
  gen(r, level) {
    if (level === 4) {
      const A = r.int(1, 6), B = r.int(1, 6), deg = r.pick([30, 45, 60, 120, 135, 150]);
      const tT = { 30: "\\frac{\\pi}{6}", 45: "\\frac{\\pi}{4}", 60: "\\frac{\\pi}{3}", 120: "\\frac{2\\pi}{3}", 135: "\\frac{3\\pi}{4}", 150: "\\frac{5\\pi}{6}" }[deg];
      // dy/dx = -(B/A) cot t ; cot: 30->sqrt3, 45->1, 60->sqrt3/3, 120->-sqrt3/3, 135->-1, 150->-sqrt3
      const cot = { 30: ["sqrt(3)", 1, 3], 45: ["1", 1, 1], 60: ["sqrt(3)/3", 1, 3], 120: ["-sqrt(3)/3", -1, 3], 135: ["-1", -1, 1], 150: ["-sqrt(3)", -1, 3] }[deg];
      const c = F(-B * cot[1], A);
      const surdK = { 30: F(1), 60: F(1, 3), 120: F(1, 3), 150: F(1), 45: F(1), 135: F(1) }[deg];
      const coef = fMul(c, surdK);
      const hasR = cot[2] === 3;
      const aE = hasR ? `(${fStr(coef)})*sqrt(3)` : fStr(coef);
      const aT = hasR ? (coef.d === 1 ? `${cT(coef)}\\sqrt{3}` : `${coef.n < 0 ? "-" : ""}\\frac{${Math.abs(coef.n) === 1 ? "" : Math.abs(coef.n)}\\sqrt{3}}{${coef.d}}`) : fTex(coef);
      return prob(T`A curve is given by $x = ${A === 1 ? "" : A}\cos t$, $y = ${B === 1 ? "" : B}\sin t$. Find $\frac{dy}{dx}$ at $t = ${tT}$. Give an exact answer.`, hasR ? exAns(aE, aT) : fracAns(coef),
        ["$\\frac{dy}{dx} = \\frac{dy/dt}{dx/dt}$.", "Use exact values of sine and cosine at the given angle."],
        [T`$\frac{dx}{dt} = -${A === 1 ? "" : A}\sin t$ and $\frac{dy}{dt} = ${B === 1 ? "" : B}\cos t$, so $\frac{dy}{dx} = -\frac{${B}}{${A}}\cot t$.`, T`At $t = ${tT}$: $\frac{dy}{dx} = ${aT}$.`], { x: `${A}*cos(t)`, y: `${B}*sin(t)`, t0: (deg * Math.PI) / 180, order: 1 });
    }
    const dx = level === 1 ? 1 : level === 2 ? 2 : 3, dy = level === 1 ? 2 : 3;
    let X, Y, t0, x1, y1;
    for (let tries = 0; tries < 100; tries++) {
      X = pN([r.int(-5, 5), ...Array.from({ length: dx - 1 }, () => r.int(-4, 4)), r.nz(-3, 3)]);
      Y = pN([r.int(-5, 5), ...Array.from({ length: dy - 1 }, () => r.int(-4, 4)), r.nz(-3, 3)]);
      t0 = r.int(-3, 3);
      x1 = pEval(pDer(X), t0); y1 = pEval(pDer(Y), t0);
      if (x1.n !== 0 && y1.n !== 0) break;
    }
    if (level === 5) {
      const x2 = pEval(pDer(pDer(X)), t0), y2 = pEval(pDer(pDer(Y)), t0);
      const val = fDiv(fSub(fMul(y2, x1), fMul(y1, x2)), fMul(fMul(x1, x1), x1));
      return prob(T`For $x = ${pTex(X, "t")}$, $y = ${pTex(Y, "t")}$, find $\frac{d^2y}{dx^2}$ at $t = ${t0}$.`, fracAns(val),
        ["First find $\\frac{dy}{dx}$ as a function of $t$.", "$\\frac{d^2y}{dx^2} = \\frac{\\frac{d}{dt}(dy/dx)}{dx/dt} = \\frac{y''x' - y'x''}{(x')^3}$."],
        [T`At $t = ${t0}$: $x' = ${fTex(x1)}$, $x'' = ${fTex(x2)}$, $y' = ${fTex(y1)}$, $y'' = ${fTex(y2)}$.`, T`$\frac{d^2y}{dx^2} = \frac{(${fTex(y2)})(${fTex(x1)}) - (${fTex(y1)})(${fTex(x2)})}{(${fTex(x1)})^3} = ${fTex(val)}$.`], { x: pExpr(X, "t"), y: pExpr(Y, "t"), t0, order: 2 });
    }
    const val = fDiv(y1, x1);
    return prob(T`For the curve $x = ${pTex(X, "t")}$, $y = ${pTex(Y, "t")}$, find $\frac{dy}{dx}$ at $t = ${t0}$.`, fracAns(val),
      ["$\\frac{dy}{dx} = \\frac{dy/dt}{dx/dt}$.", "Differentiate each coordinate with respect to $t$, then substitute $t$."],
      [T`$\frac{dx}{dt} = ${pTex(pDer(X), "t")}$, which is $${fTex(x1)}$ at $t = ${t0}$.`, T`$\frac{dy}{dt} = ${pTex(pDer(Y), "t")}$, which is $${fTex(y1)}$ at $t = ${t0}$.`, T`$\frac{dy}{dx} = \frac{${fTex(y1)}}{${fTex(x1)}} = ${fTex(val)}$.`], { x: pExpr(X, "t"), y: pExpr(Y, "t"), t0, order: 1 });
  },
};

const ANG = { 0: "0", 30: "\\frac{\\pi}{6}", 45: "\\frac{\\pi}{4}", 60: "\\frac{\\pi}{3}", 90: "\\frac{\\pi}{2}", 120: "\\frac{2\\pi}{3}", 135: "\\frac{3\\pi}{4}", 150: "\\frac{5\\pi}{6}", 180: "\\pi", 270: "\\frac{3\\pi}{2}", 360: "2\\pi" };
G["co.polarArea"] = {
  lesson: L(
    T`In **polar coordinates** a point is given by its distance $r$ from the origin and its angle $\theta$. A polar curve $r = f(\theta)$ sweeps out area like a fan.`,
    T`A thin slice is almost a circular sector with area $\frac{1}{2}r^2\,d\theta$, so the area swept out from $\theta = \alpha$ to $\theta = \beta$ is $A = \displaystyle\frac{1}{2}\int_{\alpha}^{\beta} r^2\,d\theta$.`,
    T`Useful facts: $\int_0^{2\pi}\cos^2(k\theta)\,d\theta = \pi$ for any whole number $k \ge 1$, and $\int_0^{2\pi}\cos(k\theta)\,d\theta = 0$. Be careful to trace each region only once: the circle $r = 2a\cos\theta$ is traced once as $\theta$ goes from $0$ to $\pi$, and the rose $r = a\cos(n\theta)$ with odd $n$ is also traced once on $[0, \pi]$.`,
    T`Radar screens, antenna radiation patterns and the paths of sprinklers are naturally described in polar form.`,
  ),
  gen(r, level) {
    let q, k, steps, data;
    if (level === 1) {
      const c = r.int(1, 6);
      const [t1, t2] = r.pick([[0, 30], [0, 45], [0, 60], [0, 90], [30, 90], [45, 135], [60, 180], [0, 180], [90, 270], [30, 150]]);
      k = fMul(F(c * c, 2), F(t2 - t1, 180));
      q = T`Find the area of the region swept out by the polar curve $r = ${c}$ for $${ANG[t1]} \le \theta \le ${ANG[t2]}$.`;
      steps = [T`$A = \frac{1}{2}\int r^2\,d\theta = \frac{1}{2}\cdot ${c * c}\cdot\left(${ANG[t2]} - ${ANG[t1]}\right)$.`];
      data = { r: String(c), lo: (t1 * Math.PI) / 180, hi: (t2 * Math.PI) / 180 };
    } else if (level === 2) {
      const a = r.int(1, 6), fn = r.pick(["cos", "sin"]);
      k = F(a * a);
      q = T`Find the area enclosed by the circle $r = ${2 * a}${"\\" + fn}\theta$.`;
      steps = [T`The circle is traced once for $0 \le \theta \le \pi$: $A = \frac{1}{2}\int_0^{\pi} ${4 * a * a}${"\\" + fn}^2\theta\,d\theta$.`, T`$\int_0^{\pi}${"\\" + fn}^2\theta\,d\theta = \frac{\pi}{2}$, so $A = ${2 * a * a}\cdot\frac{\pi}{2}$ (a circle of radius ${a}).`];
      data = { r: `${2 * a}*${fn}(t)`, lo: 0, hi: Math.PI };
    } else if (level === 3) {
      const a = r.int(1, 5), fn = r.pick(["cos", "sin"]), sg = r.pick(["+", "-"]);
      k = F(3 * a * a, 2);
      q = T`Find the area enclosed by the cardioid $r = ${a === 1 ? "" : a}(1 ${sg} ${"\\" + fn}\theta)$.`.replace("r = (", "r = 1 ").replace(/r = 1 1 /, "r = 1 ");
      if (a === 1) q = T`Find the area enclosed by the cardioid $r = 1 ${sg} ${"\\" + fn}\theta$.`;
      steps = [T`$A = \frac{1}{2}\int_0^{2\pi} ${a * a}(1 ${sg} ${"\\" + fn}\theta)^2\,d\theta = \frac{${a * a}}{2}\int_0^{2\pi}(1 ${sg} 2${"\\" + fn}\theta + ${"\\" + fn}^2\theta)\,d\theta$.`, T`The middle term integrates to $0$ and $\int_0^{2\pi}${"\\" + fn}^2\theta\,d\theta = \pi$, so $A = \frac{${a * a}}{2}(2\pi + \pi)$.`];
      data = { r: `${a}*(1${sg}${fn}(t))`, lo: 0, hi: 2 * Math.PI };
    } else if (level === 4) {
      const a = r.int(1, 6), n = r.int(2, 5);
      const odd = n % 2 === 1;
      k = odd ? F(a * a, 4) : F(a * a, 2);
      q = T`Find the total area enclosed by all the petals of the rose $r = ${a === 1 ? "" : a}\cos(${n}\theta)$.`;
      steps = [odd ? T`With $n = ${n}$ odd there are ${n} petals, traced once for $0 \le \theta \le \pi$.` : T`With $n = ${n}$ even there are ${2 * n} petals, traced once for $0 \le \theta \le 2\pi$.`, T`$A = \frac{1}{2}\int ${a * a}\cos^2(${n}\theta)\,d\theta = \frac{${a * a}}{2}\cdot ${odd ? "\\frac{\\pi}{2}" : "\\pi"}$.`];
      data = { r: `${a}*cos(${n}*t)`, lo: 0, hi: odd ? Math.PI : 2 * Math.PI };
    } else {
      if (r.chance()) {
        const a = r.int(1, 6), n = r.int(2, 5);
        k = F(a * a, 4 * n);
        q = T`Find the area of one petal of the rose $r = ${a === 1 ? "" : a}\cos(${n}\theta)$.`;
        steps = [T`One petal runs from $\theta = -\frac{\pi}{${2 * n}}$ to $\frac{\pi}{${2 * n}}$ (where $r = 0$).`, T`$A = \frac{1}{2}\int_{-\pi/${2 * n}}^{\pi/${2 * n}} ${a * a}\cos^2(${n}\theta)\,d\theta = \frac{${a * a}}{2}\cdot\frac{\pi}{${2 * n}}$.`];
        data = { r: `${a}*cos(${n}*t)`, lo: -Math.PI / (2 * n), hi: Math.PI / (2 * n) };
      } else {
        const b = r.int(1, 4), a = b + r.int(1, 4);
        k = fAdd(F(a * a), F(b * b, 2));
        q = T`Find the area enclosed by the limaçon $r = ${a} + ${b === 1 ? "" : b}\cos\theta$.`;
        steps = [T`$A = \frac{1}{2}\int_0^{2\pi}(${a} + ${b}\cos\theta)^2\,d\theta = \frac{1}{2}\int_0^{2\pi}(${a * a} + ${2 * a * b}\cos\theta + ${b * b}\cos^2\theta)\,d\theta$.`, T`$= \frac{1}{2}(${2 * a * a}\pi + 0 + ${b * b}\pi)$.`];
        data = { r: `${a}+${b}*cos(t)`, lo: 0, hi: 2 * Math.PI };
      }
    }
    return prob(q, piAns(k), ["Use $A = \\frac{1}{2}\\int r^2\\,d\\theta$ over one full trace of the region.", "Use $\\cos^2 u = \\frac{1 + \\cos 2u}{2}$ (or the same for $\\sin^2$)."], [...steps, T`$A = ${kPiTex(k)}$.`], data);
  },
};

G["co.telescope"] = {
  lesson: L(
    T`A **telescoping series** collapses like a folding telescope: after splitting each term with partial fractions, almost everything cancels.`,
    T`Example: $\frac{1}{n(n + 1)} = \frac{1}{n} - \frac{1}{n + 1}$, so $\sum_{n=1}^{N}\frac{1}{n(n + 1)} = 1 - \frac{1}{N + 1}$, which tends to $1$.`,
    T`When the gap is $k$, as in $\frac{1}{(n + a)(n + a + k)} = \frac{1}{k}\left(\frac{1}{n + a} - \frac{1}{n + a + k}\right)$, the first $k$ positive pieces survive: the sum is $\frac{1}{k}\left(\frac{1}{a + 1} + \cdots + \frac{1}{a + k}\right)$.`,
    T`Telescoping is how computer scientists find exact totals for many algorithm running times, and how you can prove some series converge without any test at all.`,
  ),
  gen(r, level) {
    const c = r.int(1, 9);
    const a = level === 1 ? 0 : level === 2 ? r.int(1, 5) : r.int(0, 4);
    const k = level <= 2 || level === 5 ? 1 : level === 3 ? 2 : r.int(2, 4);
    const nT = (s) => (s === 0 ? "n" : `(n + ${s})`);
    const denT = level === 4 ? pTex(pN([a * (a + k), 2 * a + k, 1]), "n") : `${nT(a)}${nT(a + k)}`;
    const termT = T`\frac{${c}}{${denT}}`;
    const split = T`\frac{${c}}{${denT}} = \frac{${c}}{${k}}\left(\frac{1}{${a === 0 ? "n" : "n + " + a}} - \frac{1}{n + ${a + k}}\right)`;
    if (level === 5) {
      const Nn = r.int(5, 30);
      const s = fMul(F(c), fSub(F(1, a + 1), F(1, Nn + a + 1)));
      return prob(T`Find the partial sum $\displaystyle\sum_{n=1}^{${Nn}} ${termT}$ as a fraction.`, fracAns(s), ["Split the term with partial fractions.", "Write out the first few and last few terms: the middle cancels."],
        [T`$${split}$.`, T`The sum collapses to $${c}\left(\frac{1}{${a + 1}} - \frac{1}{${Nn + a + 1}}\right) = ${fTex(s)}$.`], { c, a, k, N: Nn });
    }
    const pieces = range(1, k).map((j) => F(1, a + j));
    const s = fMul(F(c, k), fSum(pieces));
    return prob(T`Find the sum $\displaystyle\sum_{n=1}^{\infty} ${termT}$.`, fracAns(s), ["Split the term with partial fractions.", `After cancelling, only the first ${k === 1 ? "positive piece survives" : k + " positive pieces survive"}.`],
      [T`$${split}$.`, T`The surviving terms are $\frac{${c}}{${k}}\left(${pieces.map(fTex).join(" + ")}\right) = ${fTex(s)}$.`], { c, a, k, N: null });
  },
};

G["co.trigSub"] = {
  lesson: L(
    T`**Trigonometric substitution** removes a square root by turning it into a trig function, using a Pythagorean identity.`,
    T`$\sqrt{a^2 - x^2}$: put $x = a\sin\theta$, so $a^2 - x^2 = a^2\cos^2\theta$.\n$\sqrt{a^2 + x^2}$: put $x = a\tan\theta$, so $a^2 + x^2 = a^2\sec^2\theta$.\n$\sqrt{x^2 - a^2}$: put $x = a\sec\theta$, so $x^2 - a^2 = a^2\tan^2\theta$.`,
    T`If there is a coefficient, as in $\sqrt{9 - 4x^2}$, make the *whole* term match: $2x = 3\sin\theta$, so $x = \frac{3}{2}\sin\theta$.`,
    T`Two results worth knowing: $\int\frac{dx}{\sqrt{a^2 - x^2}} = \arcsin\frac{x}{a}$ and $\int\frac{dx}{a^2 + x^2} = \frac{1}{a}\arctan\frac{x}{a}$. And $\int_0^a\sqrt{a^2 - x^2}\,dx = \frac{\pi a^2}{4}$ is just a quarter of a circle's area, which is how these integrals show up in engineering problems about round tanks and pipes.`,
  ),
  gen(r, level) {
    if (level <= 2) {
      const a = r.int(2, 7), b = level === 1 ? 1 : r.pick([2, 3, 4, 5].filter((x) => x !== a));
      const form = r.pick(["minus", "plus", "sec"]);
      const bx2 = b === 1 ? "x^{2}" : `${b * b}x^{2}`;
      const rad = form === "minus" ? `${a * a} - ${bx2}` : form === "plus" ? `${a * a} + ${bx2}` : `${bx2} - ${a * a}`;
      const k = F(a, b), kT = cT(k), wrongK = F(b, a);
      const sub = (fn, kk) => T`$x = ${cT(kk)}${"\\" + fn}\theta$`;
      const right = { minus: "sin", plus: "tan", sec: "sec" }[form];
      const items = [{ key: right + "|" + fStr(k), t: sub(right, k) }];
      for (const fn of ["sin", "tan", "sec"]) if (fn !== right) items.push({ key: fn + "|" + fStr(k), t: sub(fn, k) });
      items.push({ key: right + "|" + fStr(level === 1 ? F(a * a) : wrongK), t: sub(right, level === 1 ? F(a * a) : wrongK) });
      const m = mc(r, items, right + "|" + fStr(k));
      const ident = { sin: "1 - \\sin^2\\theta = \\cos^2\\theta", tan: "1 + \\tan^2\\theta = \\sec^2\\theta", sec: "\\sec^2\\theta - 1 = \\tan^2\\theta" }[right];
      return prob(T`Which substitution turns $\sqrt{${rad}}$ into a single trigonometric term?`, m.a,
        ["Match the pattern: minus with the variable second, plus, or minus with the constant second.", b === 1 ? "The constant under the root is $a^2$; the substitution uses $a$." : "Make the whole term $" + bx2 + "$ equal $a^2$ times a trig function squared."],
        [T`The pattern uses the identity $${ident}$.`, T`So ${b === 1 ? "" : `$${b}x = ${a}\\${right}\\theta$, i.e. `}${sub(right, k)} makes the radicand $${a * a}$ times a perfect square.`], { mode: "choose", form, a, b, opts: m.keys }, { choices: m.choices });
    }
    const c = r.int(1, 6);
    const cs = c === 1 ? "" : c;
    let q, k, steps, data;
    if (level === 3) {
      const a = r.int(1, 6), full = r.chance();
      k = full ? F(c * a * a, 2) : F(c * a * a, 4);
      q = T`Evaluate $\displaystyle\int_{${full ? -a : 0}}^{${a}} ${cs}\sqrt{${a * a} - x^{2}}\,dx$.`;
      steps = [T`With $x = ${a}\sin\theta$, $\sqrt{${a * a} - x^2} = ${a}\cos\theta$ and $dx = ${a}\cos\theta\,d\theta$.`, T`The integral is $${cs === "" ? "" : c + "\\cdot"}${a * a}\int\cos^2\theta\,d\theta$ over $${full ? "-\\frac{\\pi}{2}" : "0"} \le \theta \le \frac{\pi}{2}$, which equals $${cs === "" ? "" : c + "\\cdot"}${a * a}\cdot${full ? "\\frac{\\pi}{2}" : "\\frac{\\pi}{4}"}$ (a ${full ? "half" : "quarter"} circle).`];
      data = { f: `${c}*sqrt(${a * a}-x^2)`, lo: full ? -a : 0, hi: a };
    } else if (level === 4) {
      if (r.chance()) {
        const a = 2 * r.int(1, 5);
        k = F(c, 6);
        q = T`Evaluate $\displaystyle\int_{0}^{${a / 2}} \frac{${c}}{\sqrt{${a * a} - x^{2}}}\,dx$.`;
        steps = [T`$\int\frac{dx}{\sqrt{${a * a} - x^2}} = \arcsin\frac{x}{${a}}$.`, T`$${cs}\left(\arcsin\frac{1}{2} - \arcsin 0\right) = ${cs}\cdot\frac{\pi}{6}$.`];
        data = { f: `${c}/sqrt(${a * a}-x^2)`, lo: 0, hi: a / 2 };
      } else {
        const a = r.int(1, 6);
        k = F(c, 4 * a);
        q = T`Evaluate $\displaystyle\int_{0}^{${a}} \frac{${c}}{x^{2} + ${a * a}}\,dx$.`;
        steps = [T`$\int\frac{dx}{x^2 + ${a * a}} = \frac{1}{${a}}\arctan\frac{x}{${a}}$.`, T`$\frac{${c}}{${a}}\left(\arctan 1 - \arctan 0\right) = \frac{${c}}{${a}}\cdot\frac{\pi}{4}$.`];
        data = { f: `${c}/(x^2+${a * a})`, lo: 0, hi: a };
      }
    } else {
      if (r.chance()) {
        const a = 2 * r.int(1, 5);
        k = F(c, 3);
        q = T`Evaluate $\displaystyle\int_{0}^{${a / 2}\sqrt{3}} \frac{${c}}{\sqrt{${a * a} - x^{2}}}\,dx$.`.replace("{1\\sqrt{3}}", "{\\sqrt{3}}");
        steps = [T`$\int\frac{dx}{\sqrt{${a * a} - x^2}} = \arcsin\frac{x}{${a}}$.`, T`$${cs}\left(\arcsin\frac{\sqrt{3}}{2} - 0\right) = ${cs}\cdot\frac{\pi}{3}$.`];
        data = { f: `${c}/sqrt(${a * a}-x^2)`, lo: 0, hi: (a / 2) * Math.sqrt(3) };
      } else {
        const a = r.int(1, 6);
        k = F(c, 12 * a);
        q = T`Evaluate $\displaystyle\int_{${a}}^{${a === 1 ? "" : a}\sqrt{3}} \frac{${c}}{x^{2} + ${a * a}}\,dx$.`;
        steps = [T`$\int\frac{dx}{x^2 + ${a * a}} = \frac{1}{${a}}\arctan\frac{x}{${a}}$.`, T`$\frac{${c}}{${a}}\left(\arctan\sqrt{3} - \arctan 1\right) = \frac{${c}}{${a}}\left(\frac{\pi}{3} - \frac{\pi}{4}\right) = \frac{${c}}{${a}}\cdot\frac{\pi}{12}$.`];
        data = { f: `${c}/(x^2+${a * a})`, lo: a, hi: a * Math.sqrt(3) };
      }
    }
    return prob(q + " Give an exact answer.", piAns(k), ["Spot the pattern and use the matching trig substitution (or a standard arcsin/arctan result).", "Change the limits to angles, or substitute back before evaluating."], [...steps, T`Result: $${kPiTex(k)}$.`], { mode: "eval", ...data });
  },
};

/* ======================================================= CALCULUS III */

// Univariate factor specs: {t:"pow", m} | {t:"exp", a} | {t:"sin", a} | {t:"cos", a} | {t:"ln"}
const sPow = (m) => ({ t: "pow", m });
function specDer(s) { // -> { k, s }
  if (s.t === "pow") return s.m === 0 ? { k: 0, s: sPow(0) } : { k: s.m, s: sPow(s.m - 1) };
  if (s.t === "exp") return { k: s.a, s };
  if (s.t === "sin") return { k: s.a, s: { t: "cos", a: s.a } };
  if (s.t === "cos") return { k: -s.a, s: { t: "sin", a: s.a } };
  return { k: 1, s: sPow(-1) }; // ln
}
const argS = (a, v, tex) => (a === 1 ? v : tex ? `${a}${v}` : `${a}*${v}`);
function specE(s, v) {
  if (s.t === "pow") return s.m === 0 ? "" : s.m === 1 ? v : s.m < 0 ? `${v}^(${s.m})` : `${v}^${s.m}`;
  if (s.t === "exp") return `exp(${argS(s.a, v)})`;
  if (s.t === "ln") return `ln(${v})`;
  return `${s.t}(${argS(s.a, v)})`;
}
function specT(s, v) {
  if (s.t === "pow") return s.m === 0 ? "" : s.m === 1 ? v : `${v}^{${s.m}}`;
  if (s.t === "exp") return `e^{${argS(s.a, v, true)}}`;
  if (s.t === "ln") return `\\ln ${v}`;
  return s.a === 1 ? `\\${s.t} ${v}` : `\\${s.t}(${s.a}${v})`;
}
// exact value of a spec at an integer point (or null)
function specVal(s, x) {
  if (s.t === "pow") { if (s.m < 0 && x === 0) return null; return s.m >= 0 ? F(x ** s.m) : F(1, x ** -s.m); }
  if (s.t === "exp") return x === 0 ? F(1) : null;
  if (s.t === "sin") return x === 0 ? F(0) : null;
  if (s.t === "cos") return x === 0 ? F(1) : null;
  return x === 1 ? F(0) : null;
}
const VARS3 = ["x", "y", "z"];
const keyOf = (term) => JSON.stringify(term.s);
// multivariate function = list of terms {c: frac, s: [spec per var]}
function mvClean(terms) {
  const m = new Map();
  for (const t of terms) { if (frac(t.c).n === 0) continue; const k = keyOf(t); m.set(k, m.has(k) ? { c: fAdd(m.get(k).c, frac(t.c)), s: t.s } : { c: frac(t.c), s: t.s }); }
  return [...m.values()].filter((t) => t.c.n !== 0);
}
function mvD(terms, vi) { return mvClean(terms.map((t) => { const d = specDer(t.s[vi]); return { c: fMul(frac(t.c), F(d.k)), s: t.s.map((s, i) => (i === vi ? d.s : s)) }; })); }
const mvNeg = (terms) => terms.map((x) => ({ ...x, c: fNeg(frac(x.c)) }));
function mvTex(terms, vars) {
  // powers first, then function factors (so "y^2\ln x", never the ambiguous "\ln x y")
  const one = (t) => {
    const pows = t.s.map((s, i) => (s.t === "pow" ? specT(s, vars[i]) : "")).filter(Boolean);
    const fns = t.s.map((s, i) => (s.t === "pow" ? "" : specT(s, vars[i]))).filter(Boolean);
    const fnT = fns.length > 1 ? fns.map((f) => f.replace(/^\\(ln|sin|cos) ([a-z])$/, "\\$1($2)")).join("\\,") : fns.join("");
    return pows.join("") + (pows.length && fns.length ? "\\," : "") + fnT;
  };
  return sumTex(terms.map((t) => ({ c: t.c, t: one(t) })));
}
function mvExpr(terms, vars) {
  if (!terms.length) return "0";
  return terms.map((t) => { const parts = t.s.map((s, i) => specE(s, vars[i])).filter(Boolean); return parts.length ? `${cE(t.c)}*${parts.join("*")}` : cE(t.c); }).join("+");
}
function mvVal(terms, pt) {
  let s = F(0);
  for (const t of terms) { let v = frac(t.c); for (let i = 0; i < pt.length; i++) { const x = specVal(t.s[i], pt[i]); if (x == null) return null; v = fMul(v, x); } s = fAdd(s, v); }
  return s;
}
// random polynomial in nv variables with nt terms, max total degree deg
function mvPoly(r, nv, nt, deg, mixed = false, R = 6) {
  for (let tries = 0; tries < 100; tries++) {
    const terms = [];
    for (let i = 0; i < nt; i++) {
      const ex = Array.from({ length: nv }, () => 0);
      let left = r.int(1, deg);
      for (const j of r.shuffle(range(0, nv - 1))) { const e = r.int(0, left); ex[j] = e; left -= e; }
      terms.push({ c: F(r.nz(-R, R)), s: ex.map(sPow) });
    }
    if (mixed && !terms.some((t) => t.s.filter((s) => s.m > 0).length >= 2)) {
      const i = r.int(0, nt - 1); terms[i].s = terms[i].s.map((s, j) => sPow(j < 2 ? r.int(1, 2) : s.m));
    }
    const cl = mvClean(terms);
    if (cl.length >= Math.min(nt, 2) && cl.some((t) => t.s.some((s) => s.m > 0))) return cl;
  }
  return [{ c: F(1), s: [sPow(2), sPow(1), ...Array.from({ length: nv - 2 }, () => sPow(0))] }];
}
const pt2T = (p) => `(${p.join(", ")})`;

G["co.partialDeriv"] = {
  lesson: L(
    T`A function of two variables, $f(x, y)$, has a **partial derivative** for each variable. To find $f_x = \frac{\partial f}{\partial x}$, treat $y$ as a constant and differentiate with respect to $x$ as usual; for $f_y$, hold $x$ fixed.`,
    T`Example: if $f = x^3y^2 + 5y$, then $f_x = 3x^2y^2$ (the $5y$ is a constant, so it disappears) and $f_y = 2x^3y + 5$.`,
    T`**Second partials:** $f_{xx}$ differentiates $f_x$ again by $x$; the mixed partial $f_{xy}$ differentiates $f_x$ by $y$. For smooth functions $f_{xy} = f_{yx}$ (Clairaut's theorem), a handy check.`,
    T`Partial derivatives measure sensitivity: an economist asks how output changes with labour while capital stays fixed; a meteorologist asks how temperature changes as you move east while staying at the same latitude.`,
  ),
  gen(r, level) {
    const V = ["x", "y"];
    for (let t = 0; t < 80; t++) {
      let f;
      if (level <= 3) f = mvPoly(r, 2, level === 1 ? r.int(2, 3) : r.int(3, 4), level === 1 ? 3 : 4, level >= 2);
      else {
        const lib = [() => ({ t: "exp", a: r.int(1, 3) }), () => ({ t: "sin", a: r.int(1, 3) }), () => ({ t: "cos", a: r.int(1, 3) }), () => ({ t: "ln" })];
        const sx = r.pick(lib)(), sy = sPow(r.int(1, 3));
        const special = r.chance() ? { c: F(r.nz(-5, 5)), s: [sx, sy] } : { c: F(r.nz(-5, 5)), s: [sPow(r.int(1, 3)), sx.t === "ln" ? { t: "exp", a: r.int(1, 2) } : sx] };
        f = mvClean([special, ...mvPoly(r, 2, r.int(1, 2), 3, true)]);
      }
      const ask = level <= 2 || level === 4 ? r.pick(["x", "y"]) : r.pick(level === 3 ? ["xx", "yy", "xy"] : ["xy", "xy", "xx", "yy"]);
      let d = f;
      for (const ch of ask) d = mvD(d, V.indexOf(ch));
      if (!d.length) continue;
      const dT = mvTex(d, V);
      const name = ask.length === 1 ? T`\frac{\partial f}{\partial ${ask}}` : ask === "xy" ? T`f_{xy} = \frac{\partial^2 f}{\partial y\,\partial x}` : T`f_{${ask}} = \frac{\partial^2 f}{\partial ${ask[0]}^2}`;
      const steps = ask.length === 1 ? [T`Treat $${ask === "x" ? "y" : "x"}$ as a constant and differentiate term by term with respect to $${ask}$.`, T`$f_{${ask}} = ${dT}$.`]
        : [T`First $f_{${ask[0]}} = ${mvTex(mvD(f, V.indexOf(ask[0])), V)}$.`, T`Differentiate again with respect to $${ask[1]}$: $f_{${ask}} = ${dT}$.`];
      return prob(T`Let $f(x, y) = ${mvTex(f, V)}$. Find $${name}$.`, fx(mvExpr(d, V), V, dT),
        ["Hold the other variable fixed: it behaves like a number.", ask.length === 2 ? `Differentiate with respect to ${ask[0]} first, then ${ask[1]}.` : `Terms with no ${ask} in them have partial derivative 0.`], steps, { f: mvExpr(f, V), ask });
    }
    throw new Error("partialDeriv retries");
  },
};

function mvPick(r, nv, level, ptR) {
  for (let t = 0; t < 100; t++) {
    const f = mvPoly(r, nv, r.int(2, 4), level >= 3 ? 3 : 2, true, level >= 4 ? 5 : 4);
    const p = Array.from({ length: nv }, () => r.int(-ptR, ptR));
    const g = range(0, nv - 1).map((i) => mvVal(mvD(f, i), p));
    if (g.some((x) => x.n !== 0)) return { f, p, g };
  }
  throw new Error("mvPick");
}
G["co.gradient"] = {
  lesson: L(
    T`The **gradient** of $f(x, y)$ is the vector of its partial derivatives: $\nabla f = \left(f_x, f_y\right)$ (and $\left(f_x, f_y, f_z\right)$ in three variables).`,
    T`At each point the gradient points in the direction in which $f$ increases fastest, and its length is that fastest rate of increase. It is perpendicular to the level curve (or level surface) through the point.`,
    T`To evaluate $\nabla f$ at a point, find each partial derivative as a formula, then substitute the coordinates. A hiker reading a contour map is reading the gradient of height: the steepest path uphill crosses contour lines at right angles.`,
  ),
  gen(r, level) {
    const nv = level >= 4 ? 3 : 2, V = VARS3.slice(0, nv);
    const { f, p, g } = mvPick(r, nv, level, level === 1 ? 2 : 3);
    const parts = range(0, nv - 1).map((i) => mvD(f, i));
    return prob(T`Let $f(${V.join(", ")}) = ${mvTex(f, V)}$. Find $\nabla f${pt2T(p)}$.`, fracTup(g),
      ["Find each partial derivative, holding the other variables fixed.", "Substitute the point into each one."],
      [...parts.map((d, i) => T`$f_{${V[i]}} = ${mvTex(d, V)}$, so $f_{${V[i]}}${pt2T(p)} = ${fTex(g[i])}$.`), T`$\nabla f${pt2T(p)} = ${vecTex(g)}$.`], { f: mvExpr(f, V), p, vars: V });
  },
};

function surdOf(n) { let k = 1, m = n; for (let d = 2; d * d <= m; d++) while (m % (d * d) === 0) { m /= d * d; k *= d; } return { k, m }; }
const sqrtAns = (n) => { const { k, m } = surdOf(n); return m === 1 ? N(k) : exAns(`${k}*sqrt(${m})`, `${k === 1 ? "" : k}\\sqrt{${m}}`); };
G["co.dirDeriv"] = {
  lesson: L(
    T`The **directional derivative** $D_{\mathbf{u}}f$ is the rate of change of $f$ as you move in the direction of a **unit** vector $\mathbf{u}$: $D_{\mathbf{u}}f = \nabla f\cdot\mathbf{u}$.`,
    T`If the direction is given by a vector $\mathbf{v}$ that is not a unit vector, divide by its length first: $\mathbf{u} = \frac{\mathbf{v}}{|\mathbf{v}|}$. Forgetting this is the most common mistake.`,
    T`Because $\nabla f\cdot\mathbf{u} = |\nabla f|\cos\theta$, the **largest** directional derivative is $|\nabla f|$, in the direction of the gradient, and it is $0$ along a level curve. A drone surveying a pollution plume uses exactly this to decide which way the concentration rises fastest.`,
  ),
  gen(r, level) {
    const nv = level === 5 ? 3 : 2, V = VARS3.slice(0, nv);
    const { f, p, g } = mvPick(r, nv, level, 2);
    const fT = mvTex(f, V);
    if (level === 4) {
      const s2 = fVal(dot(g, g));
      return prob(T`Let $f(x, y) = ${fT}$. What is the maximum rate of change of $f$ at $${pt2T(p)}$? Give an exact answer.`, sqrtAns(s2),
        ["The maximum directional derivative is the length of the gradient.", "Find $\\nabla f$ at the point, then its magnitude."],
        [T`$\nabla f${pt2T(p)} = ${vecTex(g)}$.`, T`$|\nabla f| = \sqrt{${g.map((x) => `${par(x)}^2`).join(" + ")}} = \sqrt{${s2}}$.`], { f: mvExpr(f, V), p, mode: "max" });
    }
    const v = signs(r, nv === 3 ? r.pick(PYTH3) : r.pick(PYTH2)), len = Math.round(Math.sqrt(sum(v.map((x) => x * x))));
    const u = v.map((x) => F(x, len));
    const val = dot(g, u);
    const given = level === 1 ? T`the unit vector $\mathbf{u} = ${vecTex(u)}$` : T`the vector $\mathbf{v} = ${vecTex(v)}$`;
    return prob(T`Let $f(${V.join(", ")}) = ${fT}$. Find the directional derivative of $f$ at $${pt2T(p)}$ in the direction of ${given}.`, fracAns(val),
      ["Compute $\\nabla f$ at the point.", level === 1 ? "Dot the gradient with the unit vector." : T`Turn $\mathbf{v}$ into a unit vector: divide by $|\mathbf{v}| = ${len}$.`],
      [T`$\nabla f${pt2T(p)} = ${vecTex(g)}$.`, ...(level === 1 ? [] : [T`$|\mathbf{v}| = ${len}$, so $\mathbf{u} = ${vecTex(u)}$.`]), T`$D_{\mathbf{u}}f = ${g.map((x, i) => `${par(x)}\\cdot ${par(u[i])}`).join(" + ")} = ${fTex(val)}$.`], { f: mvExpr(f, V), p, u: u.map(fStr), mode: "dir" });
  },
};

function eqStr(coefs, rhs, vars) {
  const lhs = coefs.map((c, i) => ({ c, e: vars[i] })).filter((t) => frac(t.c).n !== 0);
  return `${sumExpr(lhs)}=${fStr(frac(rhs))}`;
}
function eqTex(coefs, rhs, vars) { return `${sumTex(coefs.map((c, i) => ({ c, t: vars[i] })))} = ${fTex(frac(rhs))}`; }
G["co.tangentPlane"] = {
  lesson: L(
    T`The graph of $z = f(x, y)$ is a surface. Near a point $(a, b)$ it looks almost flat, and the flat **tangent plane** there is $z = f(a, b) + f_x(a, b)(x - a) + f_y(a, b)(y - b)$.`,
    T`This is the two-variable version of the tangent line $y = f(a) + f'(a)(x - a)$. The partial derivatives are the slopes in the $x$ and $y$ directions.`,
    T`The same formula gives the **linear approximation** $f(x, y) \approx f(a, b) + f_x\,\Delta x + f_y\,\Delta y$ for points close to $(a, b)$. Engineers use it to estimate how small measurement errors in two quantities affect a computed result.`,
  ),
  gen(r, level) {
    const V = ["x", "y"];
    let f, p, z0, gx, gy;
    for (let t = 0; t < 200; t++) {
      if (level === 1) f = mvClean([{ c: F(r.nz(-3, 3)), s: [sPow(2), sPow(0)] }, { c: F(r.nz(-3, 3)), s: [sPow(0), sPow(2)] }, { c: F(r.int(-5, 5)), s: [sPow(0), sPow(0)] }]);
      else if (level <= 3 || level === 5) f = mvPoly(r, 2, r.int(2, 4), level === 2 ? 2 : 3, level >= 3, 4);
      else f = mvClean([{ c: F(r.nz(-4, 4)), s: [r.chance() ? { t: "exp", a: r.int(1, 2) } : { t: "sin", a: r.int(1, 3) }, sPow(r.int(1, 2))] }, ...mvPoly(r, 2, 2, 2, false, 4)]);
      p = level === 4 ? [0, r.nz(-2, 2)] : [r.int(-2, 2), r.int(-2, 2)];
      z0 = mvVal(f, p); gx = mvVal(mvD(f, 0), p); gy = mvVal(mvD(f, 1), p);
      if (z0 && gx && gy && (gx.n || gy.n)) break;
    }
    const fT = mvTex(f, V);
    if (level === 5) {
      const dx = F(r.nz(-3, 3), 10), dy = F(r.nz(-3, 3), 10);
      const est = fAdd(z0, fAdd(fMul(gx, dx), fMul(gy, dy)));
      const x1 = fAdd(F(p[0]), dx), y1 = fAdd(F(p[1]), dy);
      return prob(T`Let $f(x, y) = ${fT}$. Use the linear approximation at $${pt2T(p)}$ to estimate $f(${fmt(fVal(x1))}, ${fmt(fVal(y1))})$.`, fracAns(est),
        ["Find $f$, $f_x$ and $f_y$ at the base point.", "$f(a + \\Delta x, b + \\Delta y) \\approx f(a, b) + f_x\\Delta x + f_y\\Delta y$."],
        [T`$f${pt2T(p)} = ${fTex(z0)}$, $f_x = ${fTex(gx)}$, $f_y = ${fTex(gy)}$.`, T`$\Delta x = ${fmt(fVal(dx))}$, $\Delta y = ${fmt(fVal(dy))}$.`, T`Estimate: $${fTex(z0)} + (${fTex(gx)})(${fmt(fVal(dx))}) + (${fTex(gy)})(${fmt(fVal(dy))}) = ${fmt(fVal(est))}$.`], { f: mvExpr(f, V), p, q: [fVal(x1), fVal(y1)], mode: "approx" });
    }
    const c0 = fSub(z0, fAdd(fMul(gx, F(p[0])), fMul(gy, F(p[1]))));
    const zT = sumTex([{ c: gx, t: "x" }, { c: gy, t: "y" }, { c: c0, t: "" }]);
    const value = `z=${sumExpr([{ c: gx, e: "x" }, { c: gy, e: "y" }, { c: c0, e: "" }])}`;
    return prob(T`Find an equation of the tangent plane to $z = ${fT}$ at the point where $(x, y) = ${pt2T(p)}$.`, { kind: "eq", value, vars: VARS3, display: `$z = ${zT}$` },
      ["You need $f(a, b)$, $f_x(a, b)$ and $f_y(a, b)$.", "Use $z = f(a, b) + f_x(a, b)(x - a) + f_y(a, b)(y - b)$."],
      [T`$f${pt2T(p)} = ${fTex(z0)}$.`, T`$f_x = ${mvTex(mvD(f, 0), V)}$, so $f_x${pt2T(p)} = ${fTex(gx)}$; $f_y = ${mvTex(mvD(f, 1), V)}$, so $f_y${pt2T(p)} = ${fTex(gy)}$.`, T`$z = ${fTex(z0)} + ${par(gx)}${xMinusP(p[0])} + ${par(gy)}${xMinusP(p[1], "y")}$, i.e. $z = ${zT}$.`], { f: mvExpr(f, V), p, mode: "plane" });
  },
};

G["co.critPoints"] = {
  lesson: L(
    T`A **critical point** of $f(x, y)$ is where both partial derivatives are zero: $f_x = 0$ and $f_y = 0$. Local maxima and minima can only happen there (for smooth $f$).`,
    T`**Second-derivative test:** compute $D = f_{xx}f_{yy} - \left(f_{xy}\right)^2$ at the critical point. If $D > 0$ and $f_{xx} > 0$: local **minimum**. If $D > 0$ and $f_{xx} < 0$: local **maximum**. If $D < 0$: **saddle point** (up in one direction, down in another). If $D = 0$ the test says nothing.`,
    T`Businesses use this to find the prices of two products that maximise profit; chemists use it to find stable molecular shapes (minima of energy).`,
  ),
  gen(r, level) {
    const V = ["x", "y"];
    const names = { min: "Local minimum", max: "Local maximum", saddle: "Saddle point" };
    if (level === 4) {
      const k = r.int(1, 3), C = r.nz(-3, 3), sx = r.pick([k, -k]);
      const f = mvClean([{ c: F(1), s: [sPow(3), sPow(0)] }, { c: F(-3 * k * k), s: [sPow(1), sPow(0)] }, { c: F(C), s: [sPow(0), sPow(2)] }]);
      const fxx = 6 * sx, D = fxx * 2 * C;
      const cls = D < 0 ? "saddle" : fxx > 0 ? "min" : "max";
      const m = mc(r, Object.keys(names).map((key) => ({ key, t: names[key] })), cls);
      return prob(T`Let $f(x, y) = ${mvTex(f, V)}$. Classify the critical point $(${sx}, 0)$.`, m.a, ["Check $f_x = 0$ and $f_y = 0$ there, then compute $D = f_{xx}f_{yy} - f_{xy}^2$.", "$D < 0$ means a saddle; if $D > 0$ the sign of $f_{xx}$ decides."],
        [T`$f_x = 3x^2 - ${3 * k * k}$ and $f_y = ${2 * C}y$ both vanish at $(${sx}, 0)$.`, T`$f_{xx} = 6x = ${fxx}$, $f_{yy} = ${2 * C}$, $f_{xy} = 0$, so $D = ${D}$.`, T`So it is a ${names[cls].toLowerCase()}.`], { f: mvExpr(f, V), p: [sx, 0], cls, mode: "classify" }, { choices: m.choices });
    }
    let A, B, C, px, py, Dd;
    for (let t = 0; t < 200; t++) {
      A = r.nz(-4, 4); C = r.nz(-4, 4); B = level === 2 ? 0 : r.int(-4, 4);
      Dd = 4 * A * C - B * B;
      px = r.int(-3, 3); py = r.int(-3, 3);
      if (Dd !== 0 && (level !== 5 || Dd > 0)) break;
    }
    const Dx = -(2 * A * px + B * py), Ey = -(B * px + 2 * C * py), K = r.int(-5, 5);
    const f = mvClean([{ c: F(A), s: [sPow(2), sPow(0)] }, { c: F(B), s: [sPow(1), sPow(1)] }, { c: F(C), s: [sPow(0), sPow(2)] }, { c: F(Dx), s: [sPow(1), sPow(0)] }, { c: F(Ey), s: [sPow(0), sPow(1)] }, { c: F(K), s: [sPow(0), sPow(0)] }]);
    const fT = mvTex(f, V);
    const partS = T`$f_x = ${mvTex(mvD(f, 0), V)} = 0$ and $f_y = ${mvTex(mvD(f, 1), V)} = 0$.`;
    const data = { f: mvExpr(f, V), p: [px, py] };
    if (level === 1) {
      return prob(T`Find the critical point of $f(x, y) = ${fT}$.`, tup([N(px), N(py)]), ["Set both partial derivatives equal to zero.", "Solve the two linear equations together."],
        [partS, T`Solving gives $(x, y) = (${px}, ${py})$.`], { ...data, mode: "point" });
    }
    if (level === 5) {
      const val = mvVal(f, [px, py]);
      return prob(T`The function $f(x, y) = ${fT}$ has exactly one critical point, and it is a local extremum. Find the value of $f$ there.`, fracAns(val),
        ["Find the critical point first.", "Then substitute it into $f$."], [partS, T`The critical point is $(${px}, ${py})$; $D = ${Dd} > 0$ and $f_{xx} = ${2 * A}$, so it is a local ${2 * A > 0 ? "minimum" : "maximum"}.`, T`$f(${px}, ${py}) = ${fTex(val)}$.`], { ...data, mode: "value" });
    }
    const cls = Dd < 0 ? "saddle" : 2 * A > 0 ? "min" : "max";
    const m = mc(r, Object.keys(names).map((key) => ({ key, t: names[key] })), cls);
    return prob(T`The function $f(x, y) = ${fT}$ has a critical point at $(${px}, ${py})$. Classify it.`, m.a, ["Compute $f_{xx}$, $f_{yy}$ and $f_{xy}$.", "$D = f_{xx}f_{yy} - f_{xy}^2$; a negative $D$ means a saddle."],
      [T`$f_{xx} = ${2 * A}$, $f_{yy} = ${2 * C}$, $f_{xy} = ${B}$.`, T`$D = (${2 * A})(${2 * C}) - ${par(B)}^2 = ${Dd}$.`, Dd < 0 ? "$D < 0$: saddle point." : T`$D > 0$ and $f_{xx} ${2 * A > 0 ? ">" : "<"} 0$: local ${cls === "min" ? "minimum" : "maximum"}.`], { ...data, mode: "classify", cls }, { choices: m.choices });
  },
};

// polynomials in x,y(,z) as monomials {c, e:[...]}
const monoT = (e, vars) => e.map((k, i) => (k === 0 ? "" : k === 1 ? vars[i] : `${vars[i]}^{${k}}`)).join("");
const monoE = (e, vars) => e.map((k, i) => (k === 0 ? "" : k === 1 ? vars[i] : `${vars[i]}^${k}`)).filter(Boolean).join("*");
const polyT = (ms, vars) => sumTex(ms.map((m) => ({ c: m.c, t: monoT(m.e, vars) })));
const polyE = (ms, vars) => sumExpr(ms.map((m) => ({ c: m.c, e: monoE(m.e, vars) })));
function randMonos(r, nv, n, maxE, R = 5) {
  const out = new Map();
  for (let t = 0; t < 60 && out.size < n; t++) { const e = Array.from({ length: nv }, () => r.int(0, maxE)); out.set(e.join(","), { c: F(r.nz(-R, R)), e }); }
  return [...out.values()];
}
const intPow = (k, lo, hi) => fSub(F(hi ** (k + 1), k + 1), F(lo ** (k + 1), k + 1));
G["co.doubleRect"] = {
  lesson: L(
    T`A **double integral** $\displaystyle\iint_R f(x, y)\,dA$ adds up $f$ over a region $R$. When $f \ge 0$ it is the volume under the surface $z = f(x, y)$.`,
    T`Over a rectangle $R = [a, b]\times[c, d]$, evaluate it as an **iterated integral**: $\displaystyle\int_a^b\left(\int_c^d f(x, y)\,dy\right)dx$. Do the inside integral first, treating $x$ as a constant. Fubini's theorem says the order does not matter for a rectangle.`,
    T`Shortcut: if $f(x, y) = g(x)h(y)$, the double integral is $\left(\int_a^b g\right)\left(\int_c^d h\right)$. Double integrals give the mass of a thin plate with varying density, or the total rainfall over a field from a rainfall-rate map.`,
  ),
  gen(r, level) {
    const V = ["x", "y"];
    let ms;
    if (level === 1) ms = [{ c: F(r.int(1, 9)), e: [0, 0] }, ...(r.chance() ? [{ c: F(r.int(1, 4)), e: r.pick([[1, 0], [0, 1], [1, 1]]) }] : [])];
    else ms = randMonos(r, 2, level === 2 ? 2 : 3, level <= 3 ? level - 1 + 0 : 3, level <= 3 ? 4 : 5);
    if (!ms.some((m) => m.e.some((k) => k > 0)) && level > 1) ms.push({ c: F(r.nz(-3, 3)), e: [1, 1] });
    const a = r.int(level >= 4 ? -2 : 0, 1), b = a + r.int(1, level >= 4 ? 3 : 2), c = r.int(level >= 4 ? -2 : 0, 1), d = c + r.int(1, level >= 4 ? 3 : 2);
    const val = fSum(ms.map((m) => fMul(m.c, fMul(intPow(m.e[0], a, b), intPow(m.e[1], c, d)))));
    const inner = mvClean(ms.map((m) => ({ c: fMul(m.c, intPow(m.e[1], c, d)), s: [sPow(m.e[0])] })));
    return prob(T`Evaluate $\displaystyle\iint_R \left(${polyT(ms, V)}\right)dA$ where $R = [${a}, ${b}]\times[${c}, ${d}]$ (that is, $${a} \le x \le ${b}$, $${c} \le y \le ${d}$).`, fracAns(val),
      ["Write it as an iterated integral and integrate with respect to $y$ first.", "Treat $x$ as a constant in the inner integral."],
      [T`Inner integral: $\int_{${c}}^{${d}}\left(${polyT(ms, V)}\right)dy = ${mvTex(inner, ["x"])}$.`, T`Outer integral from $x = ${a}$ to $${b}$ gives $${fTex(val)}$.`], { f: polyE(ms, V), x: [a, b], y: [c, d] });
  },
};

G["co.doubleRegion"] = {
  lesson: L(
    T`When the region is not a rectangle, describe it with variable limits. A **type I** region lies between two curves: $a \le x \le b$ and $g_1(x) \le y \le g_2(x)$. Then $\displaystyle\iint_R f\,dA = \int_a^b\int_{g_1(x)}^{g_2(x)} f(x, y)\,dy\,dx$.`,
    T`Sketch the region first. The inner limits are *functions of $x$* (bottom curve to top curve); the outer limits are numbers. After the inner integration, substitute the curves for $y$ and simplify to a polynomial in $x$.`,
    T`With $f = 1$ the double integral is just the area of the region, a good check. Architects compute the centre of mass of oddly shaped floor plates this way.`,
  ),
  gen(r, level) {
    const V = ["x", "y"];
    let ms, g1, g2, a = 0, b, desc;
    if (level === 1) { b = r.int(1, 4); g1 = pN([0]); g2 = pN([0, r.int(1, 3)]); ms = [{ c: F(r.int(1, 6)), e: [0, 0] }]; desc = "tri"; }
    else if (level === 2) { b = r.int(1, 4); g1 = pN([0]); g2 = pN([0, r.int(1, 2)]); ms = [{ c: F(r.int(1, 4)), e: r.pick([[1, 0], [0, 1]]) }]; desc = "tri"; }
    else if (level === 3) { b = r.int(1, 3); g1 = pN([0, 0, 1]); g2 = pN([0, b]); ms = [{ c: F(r.int(1, 5)), e: r.pick([[0, 0], [1, 0], [0, 1]]) }]; desc = "parab"; }
    else if (level === 4) { b = r.int(1, 3); g1 = pN([0, 0, 1]); g2 = pN([0, b]); ms = [{ c: F(r.int(1, 4)), e: [1, 1] }, ...(r.chance() ? [{ c: F(r.nz(-3, 3)), e: [0, 0] }] : [])]; desc = "parab"; }
    else { const q = r.int(1, 4); b = r.int(1, 4); g1 = pN([0]); g2 = pN([0, F(q, b)]); ms = randMonos(r, 2, 2, 1, 4); desc = "vertices"; }
    let inner = [F(0)];
    for (const m of ms) {
      const xi = pN([...Array(m.e[0]).fill(0), 1]);
      inner = pAdd(inner, pMul(xi, pScale(pSub(pPow(g2, m.e[1] + 1), pPow(g1, m.e[1] + 1)), fDiv(m.c, F(m.e[1] + 1)))));
    }
    const val = pDefInt(inner, a, b);
    const fT = polyT(ms, V);
    const reg = desc === "vertices" ? T`the triangle with vertices $(0, 0)$, $(${b}, 0)$ and $(${b}, ${fTex(pEval(g2, b))})$` : T`the region $${a} \le x \le ${b}$, $${pTex(g1)} \le y \le ${pTex(g2)}$`;
    return prob(T`Evaluate $\displaystyle\iint_R ${/[+-]/.test(fT.slice(1)) ? `\\left(${fT}\\right)` : fT}\,dA$, where $R$ is ${reg}.`, fracAns(val),
      [desc === "vertices" ? T`The region lies between $y = 0$ and the line $y = ${pTex(g2)}$ for $0 \le x \le ${b}$.` : "Integrate with respect to $y$ first, from the lower curve to the upper curve.", "After the inner integral you have a polynomial in $x$ alone."],
      [T`Set up: $\int_{${a}}^{${b}}\int_{${pTex(g1)}}^{${pTex(g2)}} \left(${fT}\right)dy\,dx$.`, T`Inner integral: $${pTex(inner)}$.`, T`Integrate from $${a}$ to $${b}$: $${fTex(val)}$.`], { f: polyE(ms, V), a, b, g1: pExpr(g1), g2: pExpr(g2) },
      { visual: { type: "plane", xmin: -1, xmax: b + 1, ymin: -1, ymax: Math.max(2, Math.ceil(fVal(pEval(g2, b))) + 1), grid: true, fns: [pExpr(g1), pExpr(g2)] } });
  },
};

G["co.tripleBox"] = {
  lesson: L(
    T`A **triple integral** $\displaystyle\int\!\!\int\!\!\int_E f(x, y, z)\,dV$ adds $f$ over a solid region. With $f = 1$ it gives the volume of $E$; with $f$ a density it gives the mass.`,
    T`Over a box $[a, b]\times[c, d]\times[p, q]$, integrate one variable at a time, from the inside out. Each inner integral treats the remaining variables as constants.`,
    T`For a solid under a slanted plane, such as the tetrahedron cut from the first octant by $\frac{x}{a} + \frac{y}{b} + \frac{z}{c} = 1$, the limits become variable, and the volume works out to $\frac{abc}{6}$. Triple integrals compute the mass of a 3-D printed part from its density or the total heat stored in a block.`,
  ),
  gen(r, level) {
    const V = ["x", "y", "z"];
    if (level === 5 && r.chance(0.4)) {
      const a = r.int(1, 6), b = r.int(1, 6), c = r.int(1, 6);
      const val = F(a * b * c, 6);
      return prob(T`Find the volume of the solid in the first octant ($x, y, z \ge 0$) below the plane $\frac{x}{${a}} + \frac{y}{${b}} + \frac{z}{${c}} = 1$, using $\displaystyle\int\!\!\int\!\!\int_E 1\,dV$.`, fracAns(val),
        ["Let $z$ run from $0$ up to the plane, then describe the triangle in the $xy$-plane.", "The answer is one sixth of the box whose sides are the intercepts."],
        [T`The intercepts are $${a}$, $${b}$ and $${c}$: the solid is a tetrahedron.`, T`$V = \int_0^{${a}}\int_0^{${b}(1 - x/${a})}${c}\left(1 - \frac{x}{${a}} - \frac{y}{${b}}\right)dy\,dx = \frac{${a}\cdot${b}\cdot${c}}{6} = ${fTex(val)}$.`], { mode: "tet", a, b, c });
    }
    let ms;
    if (level === 1) ms = [{ c: F(r.int(1, 9)), e: [0, 0, 0] }];
    else if (level === 2) ms = [{ c: F(r.int(1, 4)), e: r.pick([[1, 0, 0], [0, 1, 0], [0, 0, 1]]) }, { c: F(r.int(1, 4)), e: [0, 0, 0] }];
    else { ms = randMonos(r, 3, level === 3 ? 2 : 3, level === 3 ? 1 : 2, 4); if (!ms.some((m) => m.e.some((k) => k > 0))) ms.push({ c: F(2), e: [1, 1, 1] }); }
    const lim = () => { const lo = r.int(0, level >= 4 ? 1 : 0); return [lo, lo + r.int(1, level >= 4 ? 3 : 2)]; };
    const X = lim(), Y = lim(), Z = lim();
    const val = fSum(ms.map((m) => fMul(m.c, fMul(intPow(m.e[0], X[0], X[1]), fMul(intPow(m.e[1], Y[0], Y[1]), intPow(m.e[2], Z[0], Z[1]))))));
    return prob(T`Evaluate $\displaystyle\int\!\!\int\!\!\int_E \left(${polyT(ms, V)}\right)dV$ where $E$ is the box $${X[0]} \le x \le ${X[1]}$, $${Y[0]} \le y \le ${Y[1]}$, $${Z[0]} \le z \le ${Z[1]}$.`, fracAns(val),
      ["Integrate one variable at a time; the order does not matter for a box.", "For a product $x^iy^jz^k$ the integral splits into three one-variable integrals."],
      [...ms.map((m) => T`$\int\!\!\int\!\!\int ${cT(m.c)}${monoT(m.e, V) || "1"}\,dV = ${fTex(m.c)}\cdot ${fTex(intPow(m.e[0], X[0], X[1]))}\cdot ${fTex(intPow(m.e[1], Y[0], Y[1]))}\cdot ${fTex(intPow(m.e[2], Z[0], Z[1]))}$.`), T`Total: $${fTex(val)}$.`], { mode: "box", f: polyE(ms, V), X, Y, Z });
  },
};

G["co.lagrange"] = {
  lesson: L(
    T`To optimise $f(x, y)$ subject to a constraint $g(x, y) = k$, use **Lagrange multipliers**: at the best point the gradients are parallel, $\nabla f = \lambda\nabla g$.`,
    T`Solve the system $f_x = \lambda g_x$, $f_y = \lambda g_y$, $g(x, y) = k$. Usually you eliminate $\lambda$ by dividing the first two equations, which gives a relation between $x$ and $y$; then substitute into the constraint.`,
    T`Geometric picture: you walk along the constraint curve, and the extreme values of $f$ occur where the curve just touches a level curve of $f$. Farmers maximising a fenced area with a fixed length of fence, and companies maximising output on a fixed budget, are solving exactly these problems.`,
  ),
  gen(r, level) {
    let q, val, steps, data;
    if (level <= 2) {
      const p = level === 1 ? 1 : r.int(1, 5), qq = level === 1 ? 1 : r.int(1, 5), c = 2 * r.int(2, 12);
      val = F(c * c, 4 * p * qq);
      q = T`Find the maximum value of $f(x, y) = xy$ subject to $${p === 1 ? "" : p}x + ${qq === 1 ? "" : qq}y = ${c}$ with $x, y > 0$.`;
      steps = [T`$\nabla f = (y, x)$ and $\nabla g = (${p}, ${qq})$: $y = ${p}\lambda$, $x = ${qq}\lambda$, so $${p === 1 ? "" : p}x = ${qq === 1 ? "" : qq}y$.`, T`Each of $${p === 1 ? "" : p}x$ and $${qq === 1 ? "" : qq}y$ is half of $${c}$: $x = ${fTex(F(c, 2 * p))}$, $y = ${fTex(F(c, 2 * qq))}$.`, T`$f = ${fTex(F(c, 2 * p))}\cdot ${fTex(F(c, 2 * qq))} = ${fTex(val)}$.`];
      data = { kind: "xy", p, q: qq, c };
    } else if (level === 3) {
      const a = r.nz(-5, 5), b = r.nz(-5, 5), c = r.nz(-12, 12);
      val = F(c * c, a * a + b * b);
      q = T`Find the minimum value of $f(x, y) = x^{2} + y^{2}$ subject to $${sumTex([{ c: a, t: "x" }, { c: b, t: "y" }])} = ${c}$.`;
      steps = [T`$\nabla f = (2x, 2y) = \lambda(${a}, ${b})$, so $(x, y)$ is a multiple of $(${a}, ${b})$: $x = ${a}t$, $y = ${b}t$.`, T`The constraint gives $${a * a + b * b}t = ${c}$, so $t = ${fTex(F(c, a * a + b * b))}$.`, T`$f = ${a * a + b * b}t^2 = ${fTex(val)}$.`];
      data = { kind: "dist", a, b, c };
    } else if (level === 4) {
      const [a, b] = signs(r, r.pick(PYTH2)), R = r.int(1, 6), hyp = Math.round(Math.hypot(a, b));
      val = F(R * hyp);
      q = T`Find the maximum value of $f(x, y) = ${sumTex([{ c: a, t: "x" }, { c: b, t: "y" }])}$ on the circle $x^{2} + y^{2} = ${R * R}$.`;
      steps = [T`$(${a}, ${b}) = \lambda(2x, 2y)$, so the best point is a positive multiple of $(${a}, ${b})$ on the circle.`, T`That point is $\frac{${R}}{${hyp}}(${a}, ${b})$, and $f = \frac{${R}}{${hyp}}(${a * a} + ${b * b}) = ${R}\cdot ${hyp} = ${R * hyp}$.`];
      data = { kind: "circle", a, b, R };
    } else if (r.chance()) {
      const s = 3 * r.int(1, 5);
      val = F((s / 3) ** 3);
      q = T`Find the maximum value of $f(x, y, z) = xyz$ subject to $x + y + z = ${s}$ with $x, y, z > 0$.`;
      steps = [T`$\nabla f = (yz, xz, xy) = \lambda(1, 1, 1)$, so $yz = xz = xy$ and therefore $x = y = z$.`, T`Then $x = y = z = ${s / 3}$ and $f = ${s / 3}^3 = ${fTex(val)}$.`];
      data = { kind: "xyz", s };
    } else {
      const s = 3 * r.int(1, 5);
      val = F(4 * s ** 3, 27);
      q = T`Find the maximum value of $f(x, y) = xy^{2}$ subject to $x + y = ${s}$ with $x, y > 0$.`;
      steps = [T`$(y^2, 2xy) = \lambda(1, 1)$, so $y^2 = 2xy$, giving $y = 2x$.`, T`Then $3x = ${s}$: $x = ${s / 3}$, $y = ${(2 * s) / 3}$, and $f = ${s / 3}\cdot ${(2 * s) / 3}^2 = ${fTex(val)}$.`];
      data = { kind: "xy2", s };
    }
    return prob(q, fracAns(val), ["Set $\\nabla f = \\lambda\\nabla g$ and write out the component equations.", "Eliminate $\\lambda$ to relate the variables, then use the constraint."], steps, data);
  },
};

G["co.divCurl"] = {
  lesson: L(
    T`For a vector field $\mathbf{F} = (P, Q, R)$, the **divergence** is the number $\nabla\cdot\mathbf{F} = \frac{\partial P}{\partial x} + \frac{\partial Q}{\partial y} + \frac{\partial R}{\partial z}$. It measures how much the field spreads out from a point (positive: a source; negative: a sink).`,
    T`The **curl** is the vector $\nabla\times\mathbf{F} = \left(R_y - Q_z,\; P_z - R_x,\; Q_x - P_y\right)$. It measures rotation: a tiny paddle wheel placed in the flow spins about the direction of the curl.`,
    T`A field with zero curl everywhere (on a simple region) is **conservative**: it is the gradient of some potential function. Fluid dynamicists use divergence to detect compression and curl to detect vortices; Maxwell's equations of electromagnetism are written entirely in divergence and curl.`,
  ),
  gen(r, level) {
    const nv = level === 1 ? 2 : 3, V = VARS3.slice(0, nv);
    let Fv, out;
    for (let t = 0; t < 100; t++) {
      Fv = range(0, nv - 1).map(() => mvPoly(r, nv, r.int(1, 3), level <= 2 ? 2 : 3, true, 4));
      if (level <= 3) out = mvClean(Fv.flatMap((P, i) => mvD(P, i)));
      else out = [mvClean([...mvD(Fv[2], 1), ...mvNeg(mvD(Fv[1], 2))]), mvClean([...mvD(Fv[0], 2), ...mvNeg(mvD(Fv[2], 0))]), mvClean([...mvD(Fv[1], 0), ...mvNeg(mvD(Fv[0], 1))])];
      if (level <= 3 ? out.length > 0 : out.filter((o) => o.length).length >= 2) break;
    }
    const FT = `\\mathbf{F}(${V.join(", ")}) = \\left(${Fv.map((P) => mvTex(P, V)).join(",\\; ")}\\right)`;
    const data = { F: Fv.map((P) => mvExpr(P, V)), vars: V };
    if (level <= 2) {
      return prob(T`Find the divergence of $${FT}$.`, fx(mvExpr(out, V), V, mvTex(out, V)), [nv === 3 ? "Differentiate each component by its own variable: $P$ by $x$, $Q$ by $y$, $R$ by $z$." : "Differentiate $P$ by $x$ and $Q$ by $y$.", "Add the results."],
        [...Fv.map((P, i) => T`$\frac{\partial}{\partial ${V[i]}}\left(${mvTex(P, V)}\right) = ${mvTex(mvD(P, i), V)}$.`), T`$\nabla\cdot\mathbf{F} = ${mvTex(out, V)}$.`], { ...data, mode: "div" });
    }
    const p = [r.int(-2, 2), r.int(-2, 2), r.int(-2, 2)];
    if (level === 3) {
      const val = mvVal(out, p);
      return prob(T`Find the divergence of $${FT}$ at the point $${pt2T(p)}$.`, fracAns(val), ["$\\nabla\\cdot\\mathbf{F} = P_x + Q_y + R_z$.", "Find the formula, then substitute the point."],
        [T`$\nabla\cdot\mathbf{F} = ${mvTex(out, V)}$.`, T`At $${pt2T(p)}$: $${fTex(val)}$.`], { ...data, mode: "divAt", p });
    }
    const curlT = out.map((o) => mvTex(o, V));
    if (level === 4) {
      const vals = out.map((o) => mvVal(o, p));
      return prob(T`Find the curl of $${FT}$ at the point $${pt2T(p)}$.`, fracTup(vals), ["$\\nabla\\times\\mathbf{F} = (R_y - Q_z,\\; P_z - R_x,\\; Q_x - P_y)$.", "Compute each component as a formula first."],
        [T`$\nabla\times\mathbf{F} = \left(${curlT.join(",\\; ")}\right)$.`, T`At $${pt2T(p)}$: $${vecTex(vals)}$.`], { ...data, mode: "curlAt", p });
    }
    return prob(T`Find the curl of $${FT}$, as (first, second, third) components.`, tup(out.map((o) => fx(mvExpr(o, V), V, mvTex(o, V)))), ["$\\nabla\\times\\mathbf{F} = (R_y - Q_z,\\; P_z - R_x,\\; Q_x - P_y)$.", "A component can be 0."],
      [T`$R_y - Q_z = ${curlT[0]}$.`, T`$P_z - R_x = ${curlT[1]}$.`, T`$Q_x - P_y = ${curlT[2]}$.`, T`$\nabla\times\mathbf{F} = \left(${curlT.join(",\\; ")}\right)$.`], { ...data, mode: "curl" });
  },
};

G["co.vecProj"] = {
  lesson: L(
    T`The **projection** of $\mathbf{u}$ onto $\mathbf{v}$ is the shadow $\mathbf{u}$ casts on the line through $\mathbf{v}$: $\text{proj}_{\mathbf{v}}\mathbf{u} = \dfrac{\mathbf{u}\cdot\mathbf{v}}{\mathbf{v}\cdot\mathbf{v}}\,\mathbf{v}$.`,
    T`Its signed length is the **scalar projection** (component) $\text{comp}_{\mathbf{v}}\mathbf{u} = \dfrac{\mathbf{u}\cdot\mathbf{v}}{|\mathbf{v}|}$.`,
    T`The leftover piece $\mathbf{u} - \text{proj}_{\mathbf{v}}\mathbf{u}$ is perpendicular to $\mathbf{v}$, so every vector splits into a part along $\mathbf{v}$ and a part across it. Physicists use this to find the work done by a force along a ramp, and game engines use it to slide characters along walls.`,
  ),
  gen(r, level) {
    let u, v, mode;
    for (let t = 0; t < 50; t++) {
      if (level === 1) { v = signs(r, r.pick(PYTH2)); u = vInts(r, 2, 6); mode = "comp"; }
      else if (level === 2) { v = vInts(r, 2, 5); u = vInts(r, 2, 6); mode = "proj"; }
      else if (level === 3) { v = vInts(r, 3, 4); u = vInts(r, 3, 6); mode = "proj"; }
      else if (level === 4) { v = vInts(r, 3, 4); u = vInts(r, 3, 6); mode = "perp"; }
      else { v = signs(r, r.pick(PYTH3)); u = vInts(r, 3, 9); mode = "comp"; }
      if (dot(u, v).n !== 0 && (mode !== "perp" || !isZeroV(cross(u, v)))) break;
    }
    const uv = dot(u, v), vv = dot(v, v), k = fDiv(uv, vv);
    const proj = vScale(v, k);
    const intro = T`Let $\mathbf{u} = ${vecTex(u)}$ and $\mathbf{v} = ${vecTex(v)}$.`;
    const s1 = T`$\mathbf{u}\cdot\mathbf{v} = ${fTex(uv)}$ and $\mathbf{v}\cdot\mathbf{v} = ${fTex(vv)}$.`;
    if (mode === "comp") {
      const len = Math.round(Math.sqrt(fVal(vv)));
      const val = F(uv.n, len);
      return prob(T`${intro} Find the scalar projection $\text{comp}_{\mathbf{v}}\mathbf{u}$.`, fracAns(val), ["$\\text{comp}_{\\mathbf{v}}\\mathbf{u} = \\frac{\\mathbf{u}\\cdot\\mathbf{v}}{|\\mathbf{v}|}$.", "$|\\mathbf{v}|$ is a whole number here."],
        [s1, T`$|\mathbf{v}| = \sqrt{${fTex(vv)}} = ${len}$.`, T`$\text{comp}_{\mathbf{v}}\mathbf{u} = \frac{${fTex(uv)}}{${len}} = ${fTex(val)}$.`], { u, v, mode });
    }
    if (mode === "proj") {
      return prob(T`${intro} Find $\text{proj}_{\mathbf{v}}\mathbf{u}$.`, fracTup(proj), ["$\\text{proj}_{\\mathbf{v}}\\mathbf{u} = \\frac{\\mathbf{u}\\cdot\\mathbf{v}}{\\mathbf{v}\\cdot\\mathbf{v}}\\mathbf{v}$.", "Find the scalar in front first, then multiply each component of $\\mathbf{v}$."],
        [s1, T`The scalar is $\frac{${fTex(uv)}}{${fTex(vv)}} = ${fTex(k)}$.`, T`$\text{proj}_{\mathbf{v}}\mathbf{u} = ${fTex(k)}${vecTex(v)} = ${vecTex(proj)}$.`], { u, v, mode });
    }
    const perp = vSub(u, proj);
    return prob(T`${intro} Write $\mathbf{u} = \mathbf{u}_{\parallel} + \mathbf{u}_{\perp}$ with $\mathbf{u}_{\parallel}$ parallel to $\mathbf{v}$ and $\mathbf{u}_{\perp}$ perpendicular to it. Find $\mathbf{u}_{\perp}$.`, fracTup(perp), ["Find $\\mathbf{u}_{\\parallel} = \\text{proj}_{\\mathbf{v}}\\mathbf{u}$ first.", "Then $\\mathbf{u}_{\\perp} = \\mathbf{u} - \\mathbf{u}_{\\parallel}$."],
      [s1, T`$\mathbf{u}_{\parallel} = ${fTex(k)}${vecTex(v)} = ${vecTex(proj)}$.`, T`$\mathbf{u}_{\perp} = ${vecTex(u)} - ${vecTex(proj)} = ${vecTex(perp)}$.`], { u, v, mode });
  },
};

const det3T = (rows) => `\\vmat{${rows.map((rw) => rw.map((x) => fTex(frac(x))).join(",")).join(";")}}`;
G["co.tripleProduct"] = {
  lesson: L(
    T`The **scalar triple product** $\mathbf{u}\cdot(\mathbf{v}\times\mathbf{w})$ equals the $3\times 3$ determinant whose rows are $\mathbf{u}$, $\mathbf{v}$, $\mathbf{w}$.`,
    T`Its absolute value is the **volume of the parallelepiped** (a slanted box) with edges $\mathbf{u}$, $\mathbf{v}$, $\mathbf{w}$. A tetrahedron with the same three edges from one corner has one sixth of that volume.`,
    T`If the triple product is $0$, the box is flat: the three vectors are **coplanar**. Crystallographers use this to compute the volume of a unit cell from its edge vectors.`,
  ),
  gen(r, level) {
    const R = level <= 2 ? 3 : 5;
    let u, v, w, tp;
    if (level === 5) {
      for (let t = 0; t < 200; t++) {
        u = vInts(r, 3, 4); v = vInts(r, 3, 4);
        const n = cross(u, v); const ci = r.int(0, 2);
        if (n[ci].n === 0) continue;
        w = vInts(r, 3, 4);
        const rest = fSum(n.map((x, i) => (i === ci ? F(0) : fMul(x, F(w[i])))));
        const k = fDiv(fNeg(rest), n[ci]);
        const wT = w.map((x, i) => (i === ci ? "k" : String(x)));
        const eqT = sumTex([{ c: n[ci], t: "k" }, { c: rest, t: "" }]);
        return prob(T`For which value of $k$ are the vectors $\mathbf{u} = ${vecTex(u)}$, $\mathbf{v} = ${vecTex(v)}$ and $\mathbf{w} = (${wT.join(", ")})$ coplanar?`, fracAns(k),
          ["Coplanar means the scalar triple product is 0.", "Compute $\\mathbf{u}\\times\\mathbf{v}$, then dot it with $\\mathbf{w}$ and solve for $k$."],
          [T`$\mathbf{u}\times\mathbf{v} = ${vecTex(n)}$.`, T`$(\mathbf{u}\times\mathbf{v})\cdot\mathbf{w} = ${eqT} = 0$.`, T`So $k = ${fTex(k)}$.`], { u, v, w: w.map((x, i) => (i === ci ? null : x)), ci, mode: "coplanar" });
      }
    }
    for (let t = 0; t < 100; t++) { u = vInts(r, 3, R); v = vInts(r, 3, R); w = vInts(r, 3, R); tp = dot(u, cross(v, w)); if (tp.n !== 0) break; }
    const s = [T`$\mathbf{v}\times\mathbf{w} = ${vecTex(cross(v, w))}$.`, T`$\mathbf{u}\cdot(\mathbf{v}\times\mathbf{w}) = ${fTex(tp)}$ (the same as the determinant $${det3T([u, v, w])}$).`];
    const vecs = T`$\mathbf{u} = ${vecTex(u)}$, $\mathbf{v} = ${vecTex(v)}$, $\mathbf{w} = ${vecTex(w)}$`;
    if (level <= 2) return prob(T`Find $\mathbf{u}\cdot(\mathbf{v}\times\mathbf{w})$ for ${vecs}.`, fracAns(tp), ["Compute the cross product first, or the $3\\times 3$ determinant with rows u, v, w.", "Then take the dot product."], s, { u, v, w, mode: "tp" });
    if (level === 3) return prob(T`Find the volume of the parallelepiped with edges ${vecs}.`, fracAns(fAbs(tp)), ["Volume $= |\\mathbf{u}\\cdot(\\mathbf{v}\\times\\mathbf{w})|$.", "Take the absolute value at the end."], [...s, T`Volume $= |${fTex(tp)}| = ${fTex(fAbs(tp))}$.`], { u, v, w, mode: "vol" });
    const P = vInts(r, 3, 3);
    const A = vAdd(P, u), B = vAdd(P, v), C = vAdd(P, w);
    const vol = fDiv(fAbs(tp), F(6));
    return prob(T`Find the volume of the tetrahedron with vertices $P${vecTex(P)}$, $A${vecTex(A)}$, $B${vecTex(B)}$ and $C${vecTex(C)}$.`, fracAns(vol), ["Form the edge vectors $\\overrightarrow{PA}$, $\\overrightarrow{PB}$, $\\overrightarrow{PC}$.", "Volume $= \\frac{1}{6}|$scalar triple product$|$."],
      [T`$\overrightarrow{PA} = ${vecTex(u)}$, $\overrightarrow{PB} = ${vecTex(v)}$, $\overrightarrow{PC} = ${vecTex(w)}$.`, ...s, T`Volume $= \frac{|${fTex(tp)}|}{6} = ${fTex(vol)}$.`], { u, v, w, P, A: A.map(fVal), B: B.map(fVal), C: C.map(fVal), mode: "tet" });
  },
};

const lineT = (P, d) => T`$\mathbf{r}(t) = ${vecTex(P)} + t${vecTex(d)}$`;
G["co.linePlane"] = {
  lesson: L(
    T`A **line** in space can be written $\mathbf{r}(t) = P + t\mathbf{d}$: start at the point $P$ and move along the direction vector $\mathbf{d}$. A **plane** can be written $ax + by + cz = k$, where $\mathbf{n} = (a, b, c)$ is a normal (perpendicular) vector.`,
    T`**Where does a line hit a plane?** Substitute $x(t), y(t), z(t)$ into the plane's equation, solve the single linear equation for $t$, and plug $t$ back into the line.`,
    T`**Distance from a point $Q$ to a plane:** $\dfrac{|ax_0 + by_0 + cz_0 - k|}{\sqrt{a^2 + b^2 + c^2}}$. Ray tracing in computer graphics is built on these calculations: every pixel's ray is intersected with planes and surfaces.`,
  ),
  gen(r, level) {
    if (level >= 4) {
      const n = signs(r, r.pick(PYTH3)), Q = vInts(r, 3, 5), len = Math.round(Math.sqrt(len2(n)));
      const k = r.int(-15, 15);
      if (level === 5) {
        const k2 = k + r.nz(-12, 12);
        const dv = F(Math.abs(k2 - k), len);
        return prob(T`Find the distance between the parallel planes $${eqTex(n, k, VARS3)}$ and $${eqTex(n, k2, VARS3)}$.`, fracAns(dv), ["Parallel planes share a normal vector; pick any point on one plane and measure to the other.", "Or use $\\frac{|k_1 - k_2|}{|\\mathbf{n}|}$."],
          [T`Both planes have normal $\mathbf{n} = ${vecTex(n)}$ with $|\mathbf{n}| = ${len}$.`, T`Distance $= \frac{|${k} - ${par(k2)}|}{${len}} = ${fTex(dv)}$.`], { n, k, k2, mode: "planes" });
      }
      const val = fDiv(fAbs(fSub(dot(n, Q), F(k))), F(len));
      return prob(T`Find the distance from the point $Q${vecTex(Q)}$ to the plane $${eqTex(n, k, VARS3)}$.`, fracAns(val), ["Use $\\frac{|ax_0 + by_0 + cz_0 - k|}{\\sqrt{a^2 + b^2 + c^2}}$.", "The normal vector here has a whole-number length."],
        [T`$${n.map((c, i) => `${par(c)}(${Q[i]})`).join(" + ")} - ${par(k)} = ${fTex(fSub(dot(n, Q), F(k)))}$.`, T`$|\mathbf{n}| = \sqrt{${n.map((c) => c * c).join(" + ")}} = ${len}$, so the distance is $${fTex(val)}$.`], { n, k, Q, mode: "dist" });
    }
    let P, d, n, t0;
    for (let t = 0; t < 200; t++) {
      P = vInts(r, 3, 5); d = vInts(r, 3, level === 1 ? 2 : 3); t0 = r.nz(-3, 3);
      n = level === 1 ? (() => { const v = [0, 0, 0]; v[r.int(0, 2)] = 1; return v; })() : vInts(r, 3, 3);
      if (dot(n, d).n !== 0) break;
    }
    const X = vAdd(P, vScale(d, t0));
    const k = dot(n, X);
    const lineGiven = level === 3 ? T`the line through $A${vecTex(P)}$ and $B${vecTex(vAdd(P, d))}$` : T`the line ${lineT(P, d)}`;
    const subT = sumTex(n.map((c, i) => ({ c, t: `(${sumTex([{ c: P[i], t: "" }, { c: d[i], t: "t" }])})` })));
    return prob(T`Find the point where ${lineGiven} meets the plane $${eqTex(n, k, VARS3)}$.`, fracTup(X),
      [level === 3 ? "Use $\\overrightarrow{AB}$ as the direction: $\\mathbf{r}(t) = A + t\\,\\overrightarrow{AB}$." : "Write $x$, $y$ and $z$ in terms of $t$.", "Substitute into the plane equation and solve for $t$."],
      [...(level === 3 ? [T`Direction $\overrightarrow{AB} = ${vecTex(d)}$, so ${lineT(P, d)}.`] : []), T`Substituting: $${subT} = ${fTex(k)}$ gives $t = ${t0}$.`, T`The point is $${vecTex(X)}$.`], { P, d, n, k: fVal(k), mode: "meet" });
  },
};

G["co.planeEq"] = {
  lesson: L(
    T`A plane is fixed by one point $P_0 = (x_0, y_0, z_0)$ on it and a **normal vector** $\mathbf{n} = (a, b, c)$ perpendicular to it. Its equation is $a(x - x_0) + b(y - y_0) + c(z - z_0) = 0$.`,
    T`**Through three points** $P$, $Q$, $R$: the vectors $\overrightarrow{PQ}$ and $\overrightarrow{PR}$ lie in the plane, so $\mathbf{n} = \overrightarrow{PQ}\times\overrightarrow{PR}$ is normal to it.`,
    T`Parallel planes share a normal vector. CAD software and 3-D printers slice models into planes using exactly these equations.`,
  ),
  gen(r, level) {
    let n, P, pts, steps, q;
    for (let t = 0; t < 200; t++) {
      if (level === 1) { n = vInts(r, 3, 5); P = vInts(r, 3, 5); q = T`Find an equation of the plane through $${vecTex(P)}$ with normal vector $\mathbf{n} = ${vecTex(n)}$.`; pts = [P]; steps = [T`$${par(n[0])}(x - ${par(P[0])}) + ${par(n[1])}(y - ${par(P[1])}) + ${par(n[2])}(z - ${par(P[2])}) = 0$.`]; }
      else if (level === 2) { n = vInts(r, 3, 5); P = vInts(r, 3, 5); const k0 = r.int(-9, 9); q = T`Find an equation of the plane through $${vecTex(P)}$ parallel to the plane $${eqTex(n, k0, VARS3)}$.`; pts = [P]; steps = [T`A parallel plane has the same normal $${vecTex(n)}$.`]; }
      else if (level === 3 || level === 5) { P = vInts(r, 3, level === 5 ? 6 : 4); const Q = vAdd(P, vInts(r, 3, 3)), R = vAdd(P, vInts(r, 3, 3)); n = cross(vSub(Q, P), vSub(R, P)).map(fVal); pts = [P, Q.map(fVal), R.map(fVal)]; q = T`Find an equation of the plane through the points $${vecTex(P)}$, $${vecTex(Q)}$ and $${vecTex(R)}$.`; steps = [T`$\overrightarrow{PQ} = ${vecTex(vSub(Q, P))}$, $\overrightarrow{PR} = ${vecTex(vSub(R, P))}$.`, T`Normal: $\overrightarrow{PQ}\times\overrightarrow{PR} = ${vecTex(n)}$.`]; }
      else { const A = vInts(r, 3, 4), d = vInts(r, 3, 3), Q = vAdd(A, vInts(r, 3, 3)); P = A; n = cross(d, vSub(Q, A)).map(fVal); pts = [A, vAdd(A, d).map(fVal), Q.map(fVal)]; q = T`Find an equation of the plane that contains the line ${lineT(A, d)} and the point $${vecTex(Q)}$.`; steps = [T`The plane contains the direction $${vecTex(d)}$ and the vector from $${vecTex(A)}$ to $${vecTex(Q)}$, which is $${vecTex(vSub(Q, A))}$.`, T`Normal: $${vecTex(d)}\times${vecTex(vSub(Q, A))} = ${vecTex(n)}$.`]; }
      if (!n.every((x) => x === 0)) break;
    }
    const g = n.reduce((a, b) => gcd(a, Math.abs(b)), 0);
    let nn = n.map((x) => x / g);
    if (nn.find((x) => x !== 0) < 0) nn = nn.map((x) => -x);
    const k = fVal(dot(nn, P));
    return prob(q, { kind: "eq", value: eqStr(nn, k, VARS3), vars: VARS3, display: `$${eqTex(nn, k, VARS3)}$` },
      ["Find a normal vector to the plane.", "Use $a(x - x_0) + b(y - y_0) + c(z - z_0) = 0$ with any point on the plane."],
      [...steps, T`Using the point $${vecTex(P)}$ and normal $${vecTex(nn)}$ (simplified): $${eqTex(nn, k, VARS3)}$.`], { pts, n: nn, k });
  },
};

/* ======================================================= LINEAR ALGEBRA */

// matrix from a chosen RREF-like pattern scrambled by an invertible integer matrix
function scramble(r, R0, opsN = 4) {
  for (let t = 0; t < 40; t++) {
    const E = unimodular(r, R0.length, opsN, 2);
    const A = mMul(E, R0);
    if (maxAbs(A) <= 12 && A.every((row) => row.some((x) => x.n !== 0))) return A;
  }
  return mMul(unimodular(r, R0.length, 2, 1), R0);
}
const sysTex = (A, vars = ["x", "y", "z", "w"]) => {
  const n = A[0].length - 1;
  return A.map((row) => `${sumTex(row.slice(0, n).map((c, j) => ({ c, t: vars[j] })))} = ${fTex(row[n])}`).join(T`\\ `);
};
const sysBlock = (A, vars) => A.map((row) => {
  const n = A[0].length - 1;
  return `$${sumTex(row.slice(0, n).map((c, j) => ({ c, t: vars[j] })))} = ${fTex(row[n])}$`;
}).join("\n");

G["co.rref"] = {
  lesson: L(
    T`**Gauss–Jordan elimination** uses three row operations (swap two rows, multiply a row by a non-zero number, add a multiple of one row to another) to reach **reduced row echelon form** (RREF).`,
    T`In RREF: every non-zero row starts with a leading $1$ (a **pivot**), each pivot is to the right of the one above it, every other entry in a pivot's column is $0$, and any zero rows sit at the bottom.`,
    T`The RREF of a matrix is unique, so it is a reliable way to read off solutions: a row $[0\;0\;\cdots\;0\;|\;1]$ means no solution, a column without a pivot means a free variable. Computer algebra systems, circuit simulators and economic input–output models all run elimination under the hood.`,
  ),
  gen(r, level) {
    let R0;
    const ri = (lo = -5, hi = 5) => r.int(lo, hi);
    if (level === 1) R0 = [[1, 0, ri()], [0, 1, ri()]];
    else if (level === 2) R0 = [[1, 0, 0, ri()], [0, 1, 0, ri()], [0, 0, 1, ri()]];
    else if (level === 3) R0 = [[1, 0, ri(-3, 3), ri()], [0, 1, ri(-3, 3), ri()], [0, 0, 0, 0]];
    else if (level === 4) R0 = r.chance() ? [[1, 0, ri(-3, 3), 0], [0, 1, ri(-3, 3), 0], [0, 0, 0, 1]] : [[1, ri(-3, 3), 0, ri()], [0, 0, 1, ri()], [0, 0, 0, 0]];
    else R0 = [[1, ri(-3, 3), 0, 0, ri()], [0, 0, 1, 0, ri()], [0, 0, 0, 1, ri()]];
    R0 = mF(R0);
    const A = scramble(r, R0, level <= 2 ? 3 : 4);
    const { R } = mRref(A);
    return prob(T`Find the reduced row echelon form of $${matTex(A)}$.`, matAns(R),
      ["Get a leading 1 in the first column, then clear every other entry in that column.", "Move to the next column that can hold a pivot and repeat; finish with zeros above every pivot."],
      [T`Row reduce, column by column, using row swaps, scaling and row replacement.`, T`The pivots end up in columns ${mRref(A).piv.map((c) => c + 1).join(", ")}.`, T`RREF: $${matTex(R)}$.`], { A: mNum(A) }, { keypad: "text" });
  },
};

G["co.systemType"] = {
  lesson: L(
    T`A linear system has either **exactly one solution**, **no solution**, or **infinitely many solutions**; never exactly two.`,
    T`Row reduce the augmented matrix $[A\,|\,\mathbf{b}]$. A row of the form $[0\;0\;\cdots\;0\;|\;c]$ with $c \ne 0$ says $0 = c$: **no solution** (inconsistent). Otherwise, if every variable column has a pivot there is **one** solution; if some variable has no pivot it is **free**, giving **infinitely many**.`,
    T`In terms of rank: consistent exactly when $\text{rank}(A) = \text{rank}([A\,|\,\mathbf{b}])$, and then the number of free variables is (number of unknowns) $-$ rank. Engineers checking whether a structure is properly supported are asking exactly this question.`,
  ),
  gen(r, level) {
    const n = level <= 2 ? 2 : 3;
    const kind = r.pick(["one", "none", "many"]);
    let R0;
    const ri = () => r.int(-4, 4);
    if (n === 2) R0 = kind === "one" ? [[1, 0, ri()], [0, 1, ri()]] : kind === "none" ? [[1, r.nz(-3, 3), 0], [0, 0, 1]] : [[1, r.nz(-3, 3), ri()], [0, 0, 0]];
    else R0 = kind === "one" ? [[1, 0, 0, ri()], [0, 1, 0, ri()], [0, 0, 1, ri()]] : kind === "none" ? [[1, 0, r.int(-3, 3), 0], [0, 1, r.int(-3, 3), 0], [0, 0, 0, 1]] : [[1, 0, r.int(-3, 3), ri()], [0, 1, r.int(-3, 3), ri()], [0, 0, 0, 0]];
    const A = scramble(r, mF(R0), level <= 3 ? 3 : 5);
    const names = { one: "Exactly one solution", none: "No solution", many: "Infinitely many solutions" };
    const m = mc(r, Object.keys(names).map((key) => ({ key, t: names[key] })), kind);
    const vars = n === 2 ? ["x", "y"] : ["x", "y", "z"];
    const { R, rank } = mRref(A);
    const rankA = mRank(A.map((row) => row.slice(0, n)));
    return prob(T`How many solutions does this system have?\n${sysBlock(A, vars)}`, m.a,
      ["Row reduce the augmented matrix.", "Look for a row saying $0 = c$ with $c \\ne 0$, and for variables without a pivot."],
      [T`Augmented matrix $${matTex(A)}$ reduces to $${matTex(R)}$.`, T`$\text{rank}(A) = ${rankA}$ and $\text{rank}([A|\mathbf{b}]) = ${rank}$${kind === "none" ? ": the ranks differ, so the system is inconsistent" : kind === "many" ? `, fewer than the ${n} unknowns, so there is a free variable` : `, equal to the number of unknowns`}.`, names[kind] + "."], { A: mNum(A), kind, n }, { choices: m.choices });
  },
};

G["co.detProps"] = {
  lesson: L(
    T`Determinants follow simple rules, so you rarely need to compute them from scratch. For $n\times n$ matrices $A$ and $B$:`,
    T`$\det(AB) = \det A\cdot\det B$, $\;\det(A^{T}) = \det A$, $\;\det(A^{-1}) = \frac{1}{\det A}$, $\;\det(kA) = k^{n}\det A$ (every one of the $n$ rows is scaled by $k$).`,
    T`Row operations: swapping two rows flips the sign; multiplying one row by $k$ multiplies the determinant by $k$; adding a multiple of one row to another changes nothing.`,
    T`Geometrically $|\det A|$ is the factor by which $A$ scales area (2-D) or volume (3-D), which is why $\det(AB)$ multiplies: doing two transformations multiplies the scale factors. Graphics programmers use this to check whether a transformation flips an image (negative determinant).`,
  ),
  gen(r, level) {
    const n = r.int(2, 4), d = r.nz(-6, 6), e = r.nz(-5, 5), k = r.pick([2, 3, -1, -2, 4]);
    const ops = level === 1 ? ["T", "inv", "swap", "rowk"] : level === 2 ? ["kA", "AB", "sq", "add"] : level === 3 ? ["kA", "kinvA", "ABt", "A3"] : ["kAinvB", "kABT", "swapkA", "inv2B"];
    const op = r.pick(ops);
    let q, val, step;
    const dk = (m) => fMul(F(k ** n), m);
    switch (op) {
      case "T": val = F(d); q = T`\det(A^{T})`; step = T`$\det(A^T) = \det A$.`; break;
      case "inv": val = F(1, d); q = T`\det(A^{-1})`; step = T`$\det(A^{-1}) = \frac{1}{\det A}$.`; break;
      case "swap": val = F(-d); q = T`\det(A')\text{, where } A' \text{ is } A \text{ with two rows swapped}`; step = "A row swap changes the sign."; break;
      case "rowk": val = F(k * d); q = T`\det(A')\text{, where } A' \text{ is } A \text{ with one row multiplied by } ${k}`; step = `Scaling one row by $${k}$ scales the determinant by $${k}$.`; break;
      case "kA": val = dk(F(d)); q = T`\det(${k}A)`; step = T`$\det(${k}A) = ${par(k)}^{${n}}\det A$.`; break;
      case "AB": val = F(d * e); q = T`\det(AB)`; step = T`$\det(AB) = \det A\det B$.`; break;
      case "sq": val = F(d * d); q = T`\det(A^{2})`; step = T`$\det(A^2) = (\det A)^2$.`; break;
      case "add": val = F(d); q = T`\det(A')\text{, where } A' \text{ is } A \text{ after adding } ${k} \text{ times row 1 to row 2}`; step = "Adding a multiple of one row to another does not change the determinant."; break;
      case "kinvA": val = fDiv(F(k ** n), F(d)); q = T`\det(${k}A^{-1})`; step = T`$\det(${k}A^{-1}) = ${par(k)}^{${n}}\cdot\frac{1}{\det A}$.`; break;
      case "ABt": val = F(d * e); q = T`\det(AB^{T})`; step = T`$\det(AB^T) = \det A\det B^T = \det A\det B$.`; break;
      case "A3": val = F(d ** 3); q = T`\det(A^{3})`; step = T`$\det(A^3) = (\det A)^3$.`; break;
      case "kAinvB": val = fDiv(dk(F(d)), F(e)); q = T`\det(${k}AB^{-1})`; step = T`$\det(${k}AB^{-1}) = ${par(k)}^{${n}}\det A\cdot\frac{1}{\det B}$.`; break;
      case "kABT": val = dk(F(d * e)); q = T`\det\left(${k}(AB)^{T}\right)`; step = T`$\det(${k}(AB)^T) = ${par(k)}^{${n}}\det A\det B$.`; break;
      case "swapkA": val = fNeg(dk(F(d))); q = T`\det(C)\text{, where } C \text{ is } ${k}A \text{ with its first two rows swapped}`; step = T`$\det(${k}A) = ${par(k)}^{${n}}\det A$, and the swap changes the sign.`; break;
      default: val = fDiv(F(e), F(d * d)); q = T`\det(A^{-2}B)`; step = T`$\det(A^{-2}B) = \frac{\det B}{(\det A)^2}$.`;
    }
    const usesB = /B/.test(q);
    return prob(T`$A$${usesB ? " and $B$ are" : " is a"} $${n}\times ${n}$ matri${usesB ? "ces" : "x"} with $\det A = ${d}$${usesB ? `, $\\det B = ${e}$` : ""}. Find $${q}$.`, fracAns(val),
      ["Use the determinant rules instead of computing any matrix.", `Remember that $\\det(kA) = k^{n}\\det A$ with $n = ${n}$ here.`], [step, T`Result: $${fTex(val)}$.`], { n, d, e, k, op });
  },
};

G["co.inverse3"] = {
  lesson: L(
    T`The **inverse** of a square matrix $A$ is the matrix $A^{-1}$ with $AA^{-1} = A^{-1}A = I$. It exists exactly when $\det A \ne 0$.`,
    T`**Method:** write $[A\,|\,I]$ and row reduce. When the left half becomes $I$, the right half is $A^{-1}$. If the left half develops a zero row, $A$ has no inverse.`,
    T`A single entry can also be found from cofactors: $(A^{-1})_{ij} = \frac{C_{ji}}{\det A}$ (note the swapped indices). With $A^{-1}$ you can solve $A\mathbf{x} = \mathbf{b}$ as $\mathbf{x} = A^{-1}\mathbf{b}$. Cryptography (the Hill cipher) and 3-D graphics ("undo this transformation") both rely on matrix inverses.`,
  ),
  gen(r, level) {
    let A;
    if (level === 1) { A = mId(3); const i = r.int(0, 1); A[i][i + 1] = F(r.nz(-4, 4)); if (r.chance()) A[0][2] = F(r.nz(-3, 3)); }
    else if (level === 2) { A = mId(3); A[0][1] = F(r.int(-4, 4)); A[0][2] = F(r.int(-4, 4)); A[1][2] = F(r.nz(-4, 4)); if (r.chance()) A = mT(A); }
    else A = unimodular(r, 3, level === 3 ? 3 : 5, 2);
    if (level === 4) {
      let B, d;
      for (let t = 0; t < 100; t++) { B = mF(Array.from({ length: 3 }, () => vInts(r, 3, 4))); d = mDet(B); if (d.n !== 0 && Math.abs(d.n) > 1) break; }
      const Bi = mInv(B); const i = r.int(0, 2), j = r.int(0, 2);
      return prob(T`Let $A = ${matTex(B)}$. Find the entry in row ${i + 1}, column ${j + 1} of $A^{-1}$.`, fracAns(Bi[i][j]),
        [T`$(A^{-1})_{${i + 1}${j + 1}} = \frac{C_{${j + 1}${i + 1}}}{\det A}$: note the swapped indices.`, "The cofactor is $(-1)^{i+j}$ times the 2×2 minor left after deleting that row and column."],
        [T`$\det A = ${fTex(d)}$.`, T`Using the cofactor $C_{${j + 1}${i + 1}}$: the entry is $${fTex(Bi[i][j])}$.`], { A: mNum(B), i, j, mode: "entry" });
    }
    const Ai = mInv(A);
    if (level === 5) {
      const x = vInts(r, 3, 5); const b = mVec(A, x);
      return prob(T`Given $A = ${matTex(A)}$ and $A^{-1} = ${matTex(Ai)}$, solve $A\mathbf{x} = ${vecTex(b)}$.`, fracTup(x),
        ["Multiply both sides by $A^{-1}$: $\\mathbf{x} = A^{-1}\\mathbf{b}$.", "Each entry of the answer is a row of $A^{-1}$ dotted with $\\mathbf{b}$."],
        [T`$\mathbf{x} = A^{-1}\mathbf{b} = ${matTex(Ai)}${vecTex(b)}$.`, T`$\mathbf{x} = ${vecTex(x)}$.`], { A: mNum(A), b: b.map(fVal), mode: "solve" });
    }
    return prob(T`Find the inverse of $A = ${matTex(A)}$.`, matAns(Ai), ["Row reduce $[A\\,|\\,I]$ until the left half is $I$.", "Check: $AA^{-1}$ should be the identity."],
      [T`$\det A = ${fTex(mDet(A))}$, so the inverse exists.`, T`Row reducing $[A\,|\,I]$ gives $A^{-1} = ${matTex(Ai)}$.`], { A: mNum(A), mode: "inv" }, { keypad: "text" });
  },
};

// A = P D P^{-1} with integer P (det +-1)
function eigBuild(r, n, lam, ops = 3) {
  for (let t = 0; t < 80; t++) {
    const P = unimodular(r, n, ops, 2);
    const D = mF(lam.map((l, i) => lam.map((_, j) => (i === j ? l : 0))));
    const A = mMul(mMul(P, D), mInv(P));
    if (isIntMat(A) && maxAbs(A) <= 20) return { A, P };
  }
  return null;
}
G["co.eigvec"] = {
  lesson: L(
    T`An **eigenvector** of $A$ for the eigenvalue $\lambda$ is a non-zero vector $\mathbf{v}$ with $A\mathbf{v} = \lambda\mathbf{v}$: the matrix only stretches it.`,
    T`To find one, solve $(A - \lambda I)\mathbf{v} = \mathbf{0}$. Because $\lambda$ is an eigenvalue, this system has free variables; any non-zero solution works, and every multiple of it is also an eigenvector. Fixing the first entry at $1$ picks out one representative.`,
    T`To test a given vector, just multiply: if $A\mathbf{v}$ is a multiple of $\mathbf{v}$, the multiplier is the eigenvalue. Google's original PageRank was an eigenvector of a giant web-link matrix, and vibration modes of bridges are eigenvectors too.`,
  ),
  gen(r, level) {
    if (level <= 2) {
      for (let t = 0; t < 200; t++) {
        const p = r.int(-4, 4), q = p + r.pick([1, -1]);
        const P = mF([[1, 1], [p, q]]);
        const l1 = r.int(-6, 6), l2 = r.int(-6, 6);
        if (l1 === l2) continue;
        const A = mMul(mMul(P, mF([[l1, 0], [0, l2]])), mInv(P));
        if (maxAbs(A) > 30) continue;
        if (level === 2 || r.chance()) {
          return prob(T`The matrix $A = ${matTex(A)}$ has eigenvalue $\lambda = ${l1}$. Find the eigenvector of the form $(1, k)$. Give $k$.`, N(p),
            [T`Solve $(A - ${par(l1)}I)\mathbf{v} = \mathbf{0}$ with $\mathbf{v} = (1, k)$.`, "Either row of $A - \\lambda I$ gives one equation in $k$."],
            [T`$A - ${par(l1)}I = ${matTex(mSub2(A, l1))}$.`, T`The first row gives $${fTex(fSub(A[0][0], F(l1)))} + ${par(A[0][1])}k = 0$, so $k = ${p}$.`, T`Check: $A${vecTex([1, p])} = ${vecTex(mVec(A, [1, p]))} = ${l1}${vecTex([1, p])}$.`], { A: mNum(A), lam: l1, mode: "k" });
        }
      }
    }
    if (level === 4) {
      const lam = r.sample(range(-5, 5), 3);
      const built = eigBuild(r, 3, lam, 3);
      if (built) {
        const i = r.int(0, 2); const v = built.P.map((row) => row[i]);
        return prob(T`Let $A = ${matTex(built.A)}$ and $\mathbf{v} = ${vecTex(v)}$. The vector $\mathbf{v}$ is an eigenvector of $A$. Find its eigenvalue.`, N(lam[i]),
          ["Compute $A\\mathbf{v}$.", "Compare it with $\\mathbf{v}$: what number multiplies $\\mathbf{v}$?"], [T`$A\mathbf{v} = ${vecTex(mVec(built.A, v))}$.`, T`That is $${lam[i]}\mathbf{v}$, so $\lambda = ${lam[i]}$.`], { A: mNum(built.A), v: v.map(fVal), mode: "lam" });
      }
    }
    for (let t = 0; t < 400; t++) {
      const a = [r.int(-3, 3), r.int(-3, 3), r.int(-3, 3)], b = [r.int(-3, 3), r.int(-3, 3), r.int(-3, 3)];
      const P = mF([[1, 1, 1], a, b]);
      const dP = mDet(P);
      if (Math.abs(fVal(dP)) !== 1) continue;
      const lam = r.sample(range(level === 5 ? -6 : -4, level === 5 ? 6 : 4), 3);
      const A = mMul(mMul(P, mF(lam.map((l, i) => lam.map((_, j) => (i === j ? l : 0))))), mInv(P));
      if (!isIntMat(A) || maxAbs(A) > (level === 5 ? 40 : 25)) continue;
      const i = r.int(0, 2);
      return prob(T`The matrix $A = ${matTex(A)}$ has eigenvalue $\lambda = ${lam[i]}$. Find the eigenvector of the form $(1, a, b)$. Give $(a, b)$.`, tup([N(a[i]), N(b[i])]),
        [T`Solve $(A - ${par(lam[i])}I)\mathbf{v} = \mathbf{0}$ with $\mathbf{v} = (1, a, b)$.`, "Two independent rows give two equations in a and b."],
        [T`$A - ${par(lam[i])}I = ${matTex(mSub2(A, lam[i]))}$.`, T`Solving with first entry $1$ gives $\mathbf{v} = (1, ${a[i]}, ${b[i]})$.`, T`Check: $A\mathbf{v} = ${vecTex(mVec(A, [1, a[i], b[i]]))} = ${lam[i]}\mathbf{v}$.`], { A: mNum(A), lam: lam[i], mode: "ab" });
    }
    throw new Error("eigvec");
  },
};
function mSub2(A, l) { return A.map((row, i) => row.map((x, j) => (i === j ? fSub(frac(x), F(l)) : frac(x)))); }

G["co.eig3"] = {
  lesson: L(
    T`The eigenvalues of a $3\times 3$ matrix are the roots of its **characteristic polynomial** $\det(A - \lambda I) = 0$, a cubic in $\lambda$.`,
    T`Shortcuts: for a **triangular** matrix the eigenvalues are the diagonal entries. For a **block** matrix, find the eigenvalues of each block. In every case the eigenvalues add up to the **trace** (sum of the diagonal) and multiply to the **determinant**, which is a quick check or a way to find the last one.`,
    T`When the cubic has integer roots, try the divisors of its constant term. Quantum mechanics is built on eigenvalues: the possible measured energies of a system are the eigenvalues of its energy matrix.`,
  ),
  gen(r, level) {
    let A, lam;
    if (level === 1) { lam = r.sample(range(-6, 6), 3); A = mF([[lam[0], r.int(-5, 5), r.int(-5, 5)], [0, lam[1], r.int(-5, 5)], [0, 0, lam[2]]]); if (r.chance()) A = mT(A); }
    else if (level === 2) {
      for (let t = 0; t < 200; t++) {
        const l1 = r.int(-5, 5), l2 = r.int(-5, 5), l3 = r.int(-6, 6);
        if (new Set([l1, l2, l3]).size < 3) continue;
        const p = r.int(-3, 3), q = p + r.pick([1, -1]); const P = mF([[1, 1], [p, q]]);
        const B = mMul(mMul(P, mF([[l1, 0], [0, l2]])), mInv(P));
        if (maxAbs(B) > 20) continue;
        A = mF([[B[0][0], B[0][1], 0], [B[1][0], B[1][1], 0], [r.int(-4, 4), r.int(-4, 4), l3]]); lam = [l1, l2, l3]; break;
      }
    } else {
      for (let t = 0; t < 50 && !A; t++) { lam = r.sample(range(level === 5 ? -7 : -5, level === 5 ? 7 : 5), 3); const b = eigBuild(r, 3, lam, level === 3 ? 2 : 4); if (b) A = b.A; }
    }
    const tr = fSum([A[0][0], A[1][1], A[2][2]]);
    const m2 = fSum([[0, 1], [0, 2], [1, 2]].map(([i, j]) => fSub(fMul(A[i][i], A[j][j]), fMul(A[i][j], A[j][i]))));
    return prob(T`Find all eigenvalues of $A = ${matTex(A)}$.`, { kind: "set", items: lam.map((l) => N(l)) },
      [level === 1 ? "The matrix is triangular." : level === 2 ? "Notice the block structure: a 2×2 block and a single diagonal entry." : "Expand $\\det(A - \\lambda I)$ and look for integer roots among the divisors of the constant term.", "Check: the eigenvalues add up to the trace."],
      [level === 1 ? "For a triangular matrix the eigenvalues are the diagonal entries." : T`Solve $\det(A - \lambda I) = 0$. Expanding, $\det(\lambda I - A) = ${sumTex([{ c: 1, t: "\\lambda^{3}" }, { c: fNeg(tr), t: "\\lambda^{2}" }, { c: m2, t: "\\lambda" }, { c: fNeg(mDet(A)), t: "" }])} = ${lam.map((l) => (l === 0 ? "\\lambda" : `(\\lambda ${l < 0 ? "+" : "-"} ${Math.abs(l)})`)).join("")}$.`, T`The eigenvalues are $${lam.join(", ")}$.`, T`Check: $${lam.map(par).join(" + ")} = ${fTex(tr)}$, the trace; and their product $${lam.reduce((a, b) => a * b, 1)} = \det A$.`], { A: mNum(A) });
  },
};

G["co.diagonalizable"] = {
  lesson: L(
    T`A square matrix is **diagonalisable** if $A = PDP^{-1}$ with $D$ diagonal: that happens exactly when $A$ has enough independent eigenvectors ($n$ of them for an $n\times n$ matrix).`,
    T`**Distinct eigenvalues** always give enough eigenvectors, so the matrix is diagonalisable. With a **repeated** eigenvalue, compare its *algebraic multiplicity* (how many times it is a root) with its *geometric multiplicity*, the number of free variables in $(A - \lambda I)\mathbf{v} = \mathbf{0}$, which equals $n - \text{rank}(A - \lambda I)$. If they match for every eigenvalue, the matrix is diagonalisable; if any falls short it is not.`,
    T`Example: $\mat{2,1;0,2}$ has $\lambda = 2$ twice but $A - 2I$ has rank 1, giving only one eigenvector, so it is **not** diagonalisable. Diagonalising lets you compute huge powers $A^k = PD^kP^{-1}$ instantly, which is how population and Markov-chain models are run far into the future.`,
  ),
  gen(r, level) {
    const n = level <= 2 ? 2 : 3;
    const kind = r.pick(level === 1 ? ["distinct", "defective"] : ["distinct", "full", "defective"]);
    let A;
    for (let t = 0; t < 100 && !A; t++) {
      const l = r.int(-4, 4), m = l + r.nz(-3, 3), k = r.nz(-3, 3);
      let core;
      if (n === 2) core = kind === "distinct" ? [[l, k], [0, m]] : kind === "full" ? [[l, 0], [0, l]] : [[l, k], [0, l]];
      else core = kind === "distinct" ? [[l, k, r.int(-2, 2)], [0, m, r.int(-2, 2)], [0, 0, m + 2 === l ? m + 3 : m + 2]] : kind === "full" ? [[l, 0, 0], [0, l, 0], [0, 0, m]] : [[l, k, 0], [0, l, 0], [0, 0, m]];
      if (n === 3 && kind === "distinct" && new Set([core[0][0], core[1][1], core[2][2]]).size < 3) continue;
      const P = level <= 2 ? (level === 1 ? mId(n) : unimodular(r, n, 1, 1)) : unimodular(r, n, level === 3 ? 2 : 3, 2);
      const B = mMul(mMul(P, mF(core)), mInv(P));
      if (maxAbs(B) <= 20 && (kind !== "full" || n === 3 || level === 1 || true)) A = B;
    }
    const names = { distinct: "Diagonalisable: its eigenvalues are distinct", full: "Diagonalisable: an eigenvalue repeats, but it has enough independent eigenvectors", defective: "Not diagonalisable: a repeated eigenvalue has too few independent eigenvectors" };
    const m = mc(r, Object.keys(names).map((key) => ({ key, t: names[key] })), kind);
    const why = kind === "distinct" ? "The characteristic polynomial has distinct roots, so each eigenvalue contributes its own eigenvector." : kind === "full" ? "For the repeated eigenvalue $\\lambda$, $A - \\lambda I$ has rank " + (n - 2) + ", leaving 2 free variables: as many eigenvectors as its multiplicity." : "For the repeated eigenvalue $\\lambda$, $A - \\lambda I$ has rank " + (n - 1) + ", leaving only 1 free variable: fewer eigenvectors than its multiplicity.";
    return prob(T`Is $A = ${matTex(A)}$ diagonalisable?`, m.a, ["Find the eigenvalues first.", "For a repeated eigenvalue, count free variables in $(A - \\lambda I)\\mathbf{v} = \\mathbf{0}$."],
      [why, names[kind] + "."], { A: mNum(A), kind }, { choices: m.choices });
  },
};

G["co.matPower"] = {
  lesson: L(
    T`Multiplying a matrix by itself $k$ times is slow, but if $A = PDP^{-1}$ with $D$ diagonal, then $A^k = PD^kP^{-1}$, because the inner $P^{-1}P$ pairs cancel.`,
    T`$D^k$ is easy: just raise each diagonal entry to the $k$-th power. So the work is two matrix multiplications, no matter how big $k$ is.`,
    T`This is how a Markov chain (for example, the chance a customer switches brands each month) is run many steps ahead, and how the Fibonacci numbers get a closed formula.`,
  ),
  gen(r, level) {
    if (level === 1) {
      const d = [r.pick([-2, -1, 2, 3]), r.pick([-3, -1, 1, 2])], k = r.int(2, 5);
      const D = mF([[d[0], 0], [0, d[1]]]);
      const Ak = mF([[d[0] ** k, 0], [0, d[1] ** k]]);
      return prob(T`Find $A^{${k}}$ for $A = ${matTex(D)}$.`, matAns(Ak), ["A diagonal matrix is raised to a power entry by entry.", "Only the diagonal entries change."], [T`$A^{${k}} = ${matTex(Ak)}$.`], { A: mNum(D), k }, { keypad: "text" });
    }
    if (level === 2) {
      const A = mF([[r.int(-3, 3), r.int(-3, 3)], [r.int(-3, 3), r.int(-3, 3)]]);
      const A2 = mMul(A, A);
      return prob(T`Find $A^{2}$ for $A = ${matTex(A)}$.`, matAns(A2), ["$A^2 = A\\cdot A$: row of the first times column of the second.", "Do not square the entries individually."], [T`$A^2 = ${matTex(A)}${matTex(A)} = ${matTex(A2)}$.`], { A: mNum(A), k: 2 }, { keypad: "text" });
    }
    for (let t = 0; t < 400; t++) {
      const p = r.int(-3, 3), q = p + r.pick([1, -1]); const P = mF(r.chance() ? [[1, 1], [p, q]] : [[p, q], [1, 1]]);
      const d = level === 5 ? [r.pick([-2, -1, 1, 2]), r.pick([-2, -1, 1, 2, 3])] : [r.pick([-1, 1, 2]), r.pick([-1, 1, 2, 3])];
      if (d[0] === d[1]) continue;
      const k = level === 3 ? 3 : level === 4 ? r.int(4, 6) : r.int(6, 8);
      const Pi = mInv(P); const A = mMul(mMul(P, mF([[d[0], 0], [0, d[1]]])), Pi);
      const Ak = mMul(mMul(P, mF([[d[0] ** k, 0], [0, d[1] ** k]])), Pi);
      if (maxAbs(A) > 12 || maxAbs(Ak) > 50000) continue;
      return prob(T`$A = PDP^{-1}$ with $P = ${matTex(P)}$, $D = ${matTex(mF([[d[0], 0], [0, d[1]]]))}$ and $P^{-1} = ${matTex(Pi)}$. Find $A^{${k}}$.`, matAns(Ak),
        [T`$A^{${k}} = PD^{${k}}P^{-1}$.`, T`$D^{${k}}$ has diagonal entries $${par(d[0])}^{${k}} = ${d[0] ** k}$ and $${par(d[1])}^{${k}} = ${d[1] ** k}$.`],
        [T`$D^{${k}} = ${matTex(mF([[d[0] ** k, 0], [0, d[1] ** k]]))}$.`, T`$PD^{${k}}P^{-1} = ${matTex(Ak)}$.`, T`(Indeed $A = ${matTex(A)}$.)`], { A: mNum(A), k }, { keypad: "text" });
    }
    throw new Error("matPower");
  },
};

G["co.rankNullity"] = {
  lesson: L(
    T`The **null space** of an $m\times n$ matrix $A$ is the set of all solutions of $A\mathbf{x} = \mathbf{0}$; its dimension is the **nullity**. The **column space** is the span of the columns; its dimension is the **rank**.`,
    T`**Rank–nullity theorem:** $\text{rank}(A) + \text{nullity}(A) = n$, the number of **columns**. Row reduce: the rank is the number of pivots, and the nullity is the number of free variables (columns without pivots).`,
    T`Data scientists use rank to detect redundant measurements: if 10 sensors only give a rank-4 matrix, the readings depend on just 4 underlying quantities.`,
  ),
  gen(r, level) {
    const shapes = [[2, 3], [3, 3], [3, 4], [3, 5], [4, 5]];
    const [m, n] = shapes[level - 1];
    const rk = r.int(1, Math.min(m, n) - (level === 2 ? 1 : 0));
    let R0 = Array.from({ length: m }, () => Array(n).fill(0));
    const piv = r.sample(range(0, n - 1), rk).sort((a, b) => a - b);
    piv.forEach((c, i) => { R0[i][c] = 1; for (let j = c + 1; j < n; j++) if (!piv.includes(j)) R0[i][j] = r.int(-3, 3); });
    const A = scramble(r, mF(R0), 4);
    const ask = level <= 2 ? "nullity" : r.pick(["nullity", "rank", "nullity"]);
    const rank = mRank(A);
    const ans = ask === "rank" ? rank : n - rank;
    return prob(T`Let $A = ${matTex(A)}$. ${ask === "rank" ? "What is the dimension of the column space of $A$ (its rank)?" : "What is the dimension of the null space of $A$ (its nullity)?"}`, N(ans),
      ["Row reduce and count the pivots: that is the rank.", `By rank–nullity, rank + nullity = number of columns = ${n}.`],
      [T`Row reducing gives $${matTex(mRref(A).R)}$, with ${rank} pivot${rank === 1 ? "" : "s"}.`, ask === "rank" ? T`Rank $= ${rank}$.` : T`Nullity $= ${n} - ${rank} = ${n - rank}$.`], { A: mNum(A), ask });
  },
};

G["co.coords"] = {
  lesson: L(
    T`A **basis** of $\mathbb{R}^n$ is a set of $n$ independent vectors; every vector can be written in exactly one way as a combination of them. The weights are the vector's **coordinates** relative to that basis.`,
    T`To find the coordinates of $\mathbf{w}$ relative to $\{\mathbf{b}_1, \mathbf{b}_2, \ldots\}$, solve $c_1\mathbf{b}_1 + c_2\mathbf{b}_2 + \cdots = \mathbf{w}$, which is the linear system $B\mathbf{c} = \mathbf{w}$ with the basis vectors as the columns of $B$.`,
    T`Changing basis is everyday work in graphics (switching between world and camera coordinates) and in signal processing (writing a sound as a combination of pure tones).`,
  ),
  gen(r, level) {
    const n = level <= 2 ? 2 : 3;
    let B;
    for (let t = 0; t < 60; t++) { B = level === 1 ? mF([[1, r.int(-3, 3)], [0, 1]]) : unimodular(r, n, level <= 3 ? 2 : 4, 2); if (!B.every((row, i) => row.every((x, j) => fVal(x) === (i === j ? 1 : 0)))) break; }
    if (level === 1 && r.chance()) B = mT(B);
    const c = vInts(r, n, level >= 4 ? 5 : 4);
    const w = mVec(B, c);
    const cols = range(0, n - 1).map((j) => B.map((row) => row[j]));
    return prob(T`Find the coordinates of $\mathbf{w} = ${vecTex(w)}$ relative to the basis ${cols.map((v, j) => `$\\mathbf{b}_{${j + 1}} = ${vecTex(v)}$`).join(", ")}. Give $(${range(1, n).map((j) => `c_${j}`).join(", ")})$.`, fracTup(c),
      ["Solve $c_1\\mathbf{b}_1 + c_2\\mathbf{b}_2" + (n === 3 ? " + c_3\\mathbf{b}_3" : "") + " = \\mathbf{w}$.", "Put the basis vectors in the columns of a matrix and row reduce with $\\mathbf{w}$ as the right-hand side."],
      [T`Solve $${matTex(B)}\mathbf{c} = ${vecTex(w)}$.`, T`$\mathbf{c} = ${vecTex(c)}$.`, T`Check: $${c.map((ci, j) => `${par(ci)}${vecTex(cols[j])}`).join(" + ")} = ${vecTex(w)}$.`], { B: mNum(B), w: w.map(fVal) });
  },
};

G["co.orthProj"] = {
  lesson: L(
    T`To project $\mathbf{y}$ onto a subspace $W$ with an **orthogonal** basis $\{\mathbf{u}_1, \mathbf{u}_2\}$, add the projections onto each basis vector: $\text{proj}_W\mathbf{y} = \frac{\mathbf{y}\cdot\mathbf{u}_1}{\mathbf{u}_1\cdot\mathbf{u}_1}\mathbf{u}_1 + \frac{\mathbf{y}\cdot\mathbf{u}_2}{\mathbf{u}_2\cdot\mathbf{u}_2}\mathbf{u}_2$.`,
    T`The result is the point of $W$ **closest** to $\mathbf{y}$, and the error $\mathbf{y} - \text{proj}_W\mathbf{y}$ is perpendicular to every vector in $W$. The distance from $\mathbf{y}$ to $W$ is the length of that error.`,
    T`This formula only works when the basis vectors are orthogonal; otherwise make them orthogonal first (Gram–Schmidt). Least-squares fitting, the method behind regression lines, is exactly an orthogonal projection.`,
  ),
  gen(r, level) {
    let u1, u2, y;
    for (let t = 0; t < 600; t++) {
      u1 = vInts(r, 3, level <= 2 ? 2 : 3); y = vInts(r, 3, 6);
      if (level <= 2) { if (dot(y, u1).n !== 0 && !isZeroV(cross(y, u1))) break; continue; }
      const w = vInts(r, 3, 2); u2 = cross(u1, w).map(fVal);
      const g = u2.reduce((a, b) => gcd(a, Math.abs(b)), 0); if (!g) continue; u2 = u2.map((x) => x / g);
      if (maxAbs([u2]) > 6) continue;
      const pr = vAdd(vScale(u1, fDiv(dot(y, u1), dot(u1, u1))), vScale(u2, fDiv(dot(y, u2), dot(u2, u2))));
      if (!isZeroV(vSub(y, pr)) && !isZeroV(pr) && pr.every((x) => x.d <= 24)) break;
    }
    if (level <= 2) {
      const pr = vScale(u1, fDiv(dot(y, u1), dot(u1, u1)));
      const ask = level === 1 ? "proj" : "err";
      const out = ask === "proj" ? pr : vSub(y, pr);
      return prob(T`Let $W$ be the line in $\mathbb{R}^3$ spanned by $\mathbf{u} = ${vecTex(u1)}$, and $\mathbf{y} = ${vecTex(y)}$. ${ask === "proj" ? "Find the orthogonal projection of $\\mathbf{y}$ onto $W$." : "Find the component of $\\mathbf{y}$ orthogonal to $W$, that is $\\mathbf{y} - \\text{proj}_W\\mathbf{y}$."}`, fracTup(out),
        ["$\\text{proj}_W\\mathbf{y} = \\frac{\\mathbf{y}\\cdot\\mathbf{u}}{\\mathbf{u}\\cdot\\mathbf{u}}\\mathbf{u}$.", ask === "err" ? "Subtract the projection from y." : "Multiply u by the scalar."],
        [T`$\frac{\mathbf{y}\cdot\mathbf{u}}{\mathbf{u}\cdot\mathbf{u}} = \frac{${fTex(dot(y, u1))}}{${fTex(dot(u1, u1))}}$, so $\text{proj}_W\mathbf{y} = ${vecTex(pr)}$.`, ...(ask === "err" ? [T`$\mathbf{y} - \text{proj}_W\mathbf{y} = ${vecTex(out)}$.`] : [])], { u: [u1], y, ask });
    }
    const c1 = fDiv(dot(y, u1), dot(u1, u1)), c2 = fDiv(dot(y, u2), dot(u2, u2));
    const pr = vAdd(vScale(u1, c1), vScale(u2, c2));
    const base = T`Let $W = \text{span}\{\mathbf{u}_1, \mathbf{u}_2\}$ with the orthogonal vectors $\mathbf{u}_1 = ${vecTex(u1)}$ and $\mathbf{u}_2 = ${vecTex(u2)}$, and let $\mathbf{y} = ${vecTex(y)}$.`;
    const st = [T`$\mathbf{u}_1\cdot\mathbf{u}_2 = 0$, so the formula applies.`, T`Coefficients: $\frac{${fTex(dot(y, u1))}}{${fTex(dot(u1, u1))}} = ${fTex(c1)}$ and $\frac{${fTex(dot(y, u2))}}{${fTex(dot(u2, u2))}} = ${fTex(c2)}$.`, T`$\text{proj}_W\mathbf{y} = ${vecTex(pr)}$.`];
    if (level === 5) {
      const e = vSub(y, pr);
      const d2 = dot(e, e);
      // distance = sqrt(d2) with d2 rational p/q -> sqrt(p q)/q
      const pq = d2.n * d2.d; const { k, m } = surdOf(pq);
      const coef = F(k, d2.d);
      const ans = m === 1 ? fracAns(coef) : exAns(`(${fStr(coef)})*sqrt(${m})`, `${coef.d === 1 ? cT(coef) : ""}${coef.d === 1 ? `\\sqrt{${m}}` : `\\frac{${coef.n === 1 ? "" : coef.n}\\sqrt{${m}}}{${coef.d}}`}`);
      return prob(T`${base} Find the distance from $\mathbf{y}$ to $W$. Give an exact answer.`, ans, ["Find $\\text{proj}_W\\mathbf{y}$, then the error vector $\\mathbf{y} - \\text{proj}_W\\mathbf{y}$.", "The distance is the length of the error vector."],
        [...st, T`Error: $${vecTex(e)}$, with squared length $${fTex(d2)}$.`, T`Distance $= \sqrt{${fTex(d2)}}$.`], { u: [u1, u2], y, ask: "dist" });
    }
    return prob(T`${base} Find $\text{proj}_W\mathbf{y}$.`, fracTup(pr), ["Project onto each basis vector separately and add.", "Check: the error $\\mathbf{y} - \\text{proj}_W\\mathbf{y}$ should be orthogonal to both basis vectors."], st, { u: [u1, u2], y, ask: "proj" });
  },
};

G["co.gramSchmidt"] = {
  lesson: L(
    T`The **Gram–Schmidt process** turns a basis $\{\mathbf{v}_1, \mathbf{v}_2, \ldots\}$ into an orthogonal one $\{\mathbf{u}_1, \mathbf{u}_2, \ldots\}$ spanning the same space.`,
    T`Keep the first vector: $\mathbf{u}_1 = \mathbf{v}_1$. From each later vector subtract its projections onto the $\mathbf{u}$'s already built: $\mathbf{u}_2 = \mathbf{v}_2 - \frac{\mathbf{v}_2\cdot\mathbf{u}_1}{\mathbf{u}_1\cdot\mathbf{u}_1}\mathbf{u}_1$, and $\mathbf{u}_3 = \mathbf{v}_3 - \frac{\mathbf{v}_3\cdot\mathbf{u}_1}{\mathbf{u}_1\cdot\mathbf{u}_1}\mathbf{u}_1 - \frac{\mathbf{v}_3\cdot\mathbf{u}_2}{\mathbf{u}_2\cdot\mathbf{u}_2}\mathbf{u}_2$.`,
    T`Dividing each $\mathbf{u}$ by its length gives an **orthonormal** basis. This is the engine of the QR factorisation that numerical software uses to solve least-squares problems stably.`,
  ),
  gen(r, level) {
    const n = level <= 2 ? 2 : 3;
    let v1, v2, v3;
    for (let t = 0; t < 200; t++) {
      v1 = level === 1 ? (r.chance() ? [r.nz(-4, 4), 0] : [0, r.nz(-4, 4)]) : level === 5 ? signs(r, r.pick(PYTH3)) : vInts(r, n, 3);
      v2 = vInts(r, n, 5);
      if (n === 2 ? (v1[0] * v2[1] - v1[1] * v2[0]) !== 0 && dot(v1, v2).n !== 0 : !isZeroV(cross(v1, v2)) && dot(v1, v2).n !== 0) {
        if (level === 4) { v3 = vInts(r, 3, 4); if (dot(v3, cross(v1, v2)).n === 0) continue; }
        break;
      }
    }
    const u2 = vSub(v2, vScale(v1, fDiv(dot(v2, v1), dot(v1, v1))));
    if (level === 5) {
      const len = Math.round(Math.sqrt(len2(v1)));
      const e1 = v1.map((x) => F(x, len));
      return prob(T`Apply Gram–Schmidt to $\mathbf{v}_1 = ${vecTex(v1)}$, $\mathbf{v}_2 = ${vecTex(v2)}$ and normalise. What is the first orthonormal vector $\mathbf{e}_1$?`, fracTup(e1),
        ["$\\mathbf{u}_1 = \\mathbf{v}_1$; then divide by its length.", "$|\\mathbf{v}_1|$ is a whole number here."], [T`$|\mathbf{v}_1| = \sqrt{${v1.map((x) => x * x).join(" + ")}} = ${len}$.`, T`$\mathbf{e}_1 = \frac{1}{${len}}${vecTex(v1)} = ${vecTex(e1)}$.`], { v: [v1, v2], ask: "e1" });
    }
    if (level === 4) {
      const u3 = vSub(vSub(v3, vScale(v1, fDiv(dot(v3, v1), dot(v1, v1)))), vScale(u2, fDiv(dot(v3, u2), dot(u2, u2))));
      return prob(T`Apply the Gram–Schmidt process (without normalising) to $\mathbf{v}_1 = ${vecTex(v1)}$, $\mathbf{v}_2 = ${vecTex(v2)}$, $\mathbf{v}_3 = ${vecTex(v3)}$. Find $\mathbf{u}_3$.`, fracTup(u3),
        ["First find $\\mathbf{u}_2 = \\mathbf{v}_2 - \\text{proj}_{\\mathbf{u}_1}\\mathbf{v}_2$.", "Then subtract from $\\mathbf{v}_3$ its projections onto $\\mathbf{u}_1$ and $\\mathbf{u}_2$."],
        [T`$\mathbf{u}_1 = ${vecTex(v1)}$, $\mathbf{u}_2 = ${vecTex(u2)}$.`, T`$\mathbf{u}_3 = \mathbf{v}_3 - ${par(fDiv(dot(v3, v1), dot(v1, v1)))}\mathbf{u}_1 - ${par(fDiv(dot(v3, u2), dot(u2, u2)))}\mathbf{u}_2 = ${vecTex(u3)}$.`], { v: [v1, v2, v3], ask: "u3" });
    }
    return prob(T`Apply the Gram–Schmidt process (without normalising) to $\mathbf{v}_1 = ${vecTex(v1)}$ and $\mathbf{v}_2 = ${vecTex(v2)}$. Find $\mathbf{u}_2$.`, fracTup(u2),
      ["$\\mathbf{u}_1 = \\mathbf{v}_1$.", "$\\mathbf{u}_2 = \\mathbf{v}_2 - \\frac{\\mathbf{v}_2\\cdot\\mathbf{u}_1}{\\mathbf{u}_1\\cdot\\mathbf{u}_1}\\mathbf{u}_1$."],
      [T`$\frac{\mathbf{v}_2\cdot\mathbf{u}_1}{\mathbf{u}_1\cdot\mathbf{u}_1} = \frac{${fTex(dot(v2, v1))}}{${fTex(dot(v1, v1))}}$.`, T`$\mathbf{u}_2 = ${vecTex(v2)} - ${par(fDiv(dot(v2, v1), dot(v1, v1)))}${vecTex(v1)} = ${vecTex(u2)}$.`, T`Check: $\mathbf{u}_2\cdot\mathbf{u}_1 = 0$.`], { v: [v1, v2], ask: "u2" });
  },
};

const TRANS = {
  rot90: { t: T`rotation by $90^{\circ}$ counterclockwise`, M: [[0, -1], [1, 0]] },
  rot180: { t: T`rotation by $180^{\circ}$`, M: [[-1, 0], [0, -1]] },
  rot270: { t: T`rotation by $90^{\circ}$ clockwise`, M: [[0, 1], [-1, 0]] },
  refx: { t: T`reflection in the $x$-axis`, M: [[1, 0], [0, -1]] },
  refy: { t: T`reflection in the $y$-axis`, M: [[-1, 0], [0, 1]] },
  refyx: { t: T`reflection in the line $y = x$`, M: [[0, 1], [1, 0]] },
  refnyx: { t: T`reflection in the line $y = -x$`, M: [[0, -1], [-1, 0]] },
  projx: { t: T`projection onto the $x$-axis`, M: [[1, 0], [0, 0]] },
  projy: { t: T`projection onto the $y$-axis`, M: [[0, 0], [0, 1]] },
};
const shearT = (k) => ({ t: T`horizontal shear $(x, y) \mapsto (x ${k < 0 ? "-" : "+"} ${Math.abs(k) === 1 ? "" : Math.abs(k)}y, y)$`, M: [[1, k], [0, 1]] });
const scaleT = (a, b) => ({ t: T`scaling $(x, y) \mapsto (${a === 1 ? "" : a}x, ${b === 1 ? "" : b}y)$`, M: [[a, 0], [0, b]] });
G["co.linTransform"] = {
  lesson: L(
    T`Every linear transformation $T$ of the plane is multiplication by a $2\times 2$ **standard matrix**. Its columns are the images of the basis vectors: first column $T(1, 0)$, second column $T(0, 1)$.`,
    T`Examples: rotation by $90^{\circ}$ counterclockwise sends $(1, 0) \to (0, 1)$ and $(0, 1) \to (-1, 0)$, so its matrix is $\mat{0,-1;1,0}$. Reflection in $y = x$ swaps the coordinates: $\mat{0,1;1,0}$.`,
    T`**Composition:** doing $S$ first and then $T$ is the matrix product $T\cdot S$ (the first transformation sits on the right). Every 2-D game, drawing app and graphics card applies these matrices millions of times per second.`,
  ),
  gen(r, level) {
    const keys = Object.keys(TRANS);
    const pick = () => (r.chance(0.2) ? shearT(r.nz(-3, 3)) : r.chance(0.15) ? scaleT(r.int(2, 4), r.pick([1, 2, 3])) : TRANS[r.pick(keys)]);
    if (level === 1) {
      const t = pick();
      return prob(T`Find the standard matrix of the ${t.t}.`, matAns(t.M), ["The first column is $T(1, 0)$, the second is $T(0, 1)$.", "Picture where each basis vector lands."], [T`$T(1, 0) = (${t.M[0][0]}, ${t.M[1][0]})$ and $T(0, 1) = (${t.M[0][1]}, ${t.M[1][1]})$.`, T`Matrix: $${matTex(t.M)}$.`], { M: t.M }, { keypad: "text" });
    }
    if (level === 2) {
      const t = pick(), v = vInts(r, 2, 6), img = mVec(t.M, v);
      return prob(T`Find the image of the point $${vecTex(v)}$ under the ${t.t}.`, fracTup(img), ["Write the transformation's matrix.", "Multiply the matrix by the column vector."], [T`$${matTex(t.M)}${vecTex(v)} = ${vecTex(img)}$.`], { M: t.M, v }, {});
    }
    if (level === 3 || level === 4) {
      let s, t;
      for (let k = 0; k < 20; k++) { s = pick(); t = pick(); if (s.t !== t.t) break; }
      const M = mMul(t.M, s.M);
      if (level === 3) return prob(T`Find the standard matrix of the transformation that first applies the ${s.t} and then the ${t.t}.`, matAns(M),
        ["The transformation done first goes on the right.", "Multiply (second) × (first)."], [T`First: $${matTex(s.M)}$; second: $${matTex(t.M)}$.`, T`Composite: $${matTex(t.M)}${matTex(s.M)} = ${matTex(M)}$.`], { M: mNum(M), parts: [s.M, t.M] }, { keypad: "text" });
      const v = vInts(r, 2, 6), img = mVec(M, v);
      return prob(T`The point $${vecTex(v)}$ is transformed by the ${s.t}, and then the result by the ${t.t}. Where does it end up?`, fracTup(img),
        ["Apply the first transformation, then the second (or multiply the matrices in the right order).", "Keep track of signs carefully."], [T`After the first: $${vecTex(mVec(s.M, v))}$.`, T`After the second: $${vecTex(img)}$.`], { M: mNum(M), v, parts: [s.M, t.M] });
    }
    for (let k = 0; k < 100; k++) {
      const U = unimodular(r, 2, 2, 2), A = mF([[r.int(-3, 3), r.int(-3, 3)], [r.int(-3, 3), r.int(-3, 3)]]);
      if (mDet(A).n === 0) continue;
      const u1 = U.map((row) => row[0]), u2 = U.map((row) => row[1]);
      const w1 = mVec(A, u1), w2 = mVec(A, u2);
      return prob(T`A linear transformation $T$ satisfies $T${vecTex(u1)} = ${vecTex(w1)}$ and $T${vecTex(u2)} = ${vecTex(w2)}$. Find the standard matrix of $T$.`, matAns(A),
        ["If $U$ has columns $\\mathbf{u}_1, \\mathbf{u}_2$ and $W$ has columns $T(\\mathbf{u}_1), T(\\mathbf{u}_2)$, then $AU = W$.", "So $A = WU^{-1}$."],
        [T`$U = ${matTex(U)}$, $W = ${matTex(mF([[w1[0], w2[0]], [w1[1], w2[1]]]))}$, $U^{-1} = ${matTex(mInv(U))}$.`, T`$A = WU^{-1} = ${matTex(A)}$.`], { M: mNum(A), u: [u1, u2].map((v) => v.map(fVal)), w: [w1, w2].map((v) => v.map(fVal)) }, { keypad: "text" });
    }
    throw new Error("linTransform");
  },
};

/* ======================================================= DIFFERENTIAL EQUATIONS */

// numeric helpers for checking candidate solutions inside generators
const nd1 = (f, x, h = 1e-4) => (f(x + h) - f(x - h)) / (2 * h);
const nd2 = (f, x, h = 1e-3) => (f(x + h) - 2 * f(x) + f(x - h)) / (h * h);
function residualOK(fun, ode, xs = [0.3, 0.7, 1.1, 1.6]) { // ode(x, y, y', y'')
  return xs.every((x) => { const y = fun(x), yp = nd1(fun, x), ypp = nd2(fun, x); const res = ode(x, y, yp, ypp); return Math.abs(res) < 1e-4 * Math.max(1, Math.abs(y), Math.abs(yp), Math.abs(ypp)); });
}
const expT = (k, v = "x") => (k === 0 ? "" : k === 1 ? `e^{${v}}` : k === -1 ? `e^{-${v}}` : `e^{${k}${v}}`);
const expE = (k, v = "x") => (k === 0 ? "1" : `exp(${k}*${v})`);
const odeTex = (b, c, a = 1) => sumTex([{ c: a, t: "y''" }, { c: b, t: "y'" }, { c: c, t: "y" }]) + " = 0";

G["co.odeVerify"] = {
  lesson: L(
    T`A **solution** of a differential equation is a function that makes the equation true for every $x$ in its domain. To check a candidate, differentiate it as many times as the equation needs and substitute.`,
    T`Example: is $y = e^{3x}$ a solution of $y'' - 5y' + 6y = 0$? $y' = 3e^{3x}$ and $y'' = 9e^{3x}$, so $9e^{3x} - 15e^{3x} + 6e^{3x} = 0$. Yes.`,
    T`A candidate that works at one point but not everywhere is **not** a solution: the equation must reduce to $0 = 0$ identically. Checking solutions is how engineers confirm that a formula from a reference book really fits their model.`,
  ),
  gen(r, level) {
    let odeT, ode, odeD, right, wrongs;
    const C = r.nz(-5, 5);
    if (level === 1) {
      const k = r.nz(-4, 4);
      odeT = T`y' = ${k === 1 ? "" : k === -1 ? "-" : k}y`; ode = (x, y, yp) => yp - k * y; odeD = `v-(${k})*u`;
      right = { t: `y = ${C === 1 ? "" : C === -1 ? "-" : C}${expT(k)}`, e: `${C}*exp(${k}*x)`, f: (x) => C * Math.exp(k * x) };
      wrongs = [{ t: `y = ${C === 1 ? "" : C === -1 ? "-" : C}${expT(-k)}`, e: `${C}*exp(${-k}*x)`, f: (x) => C * Math.exp(-k * x) }, { t: `y = ${expT(k)} + ${Math.abs(C) + 1}`, e: `exp(${k}*x)+${Math.abs(C) + 1}`, f: (x) => Math.exp(k * x) + Math.abs(C) + 1 },
        { t: `y = ${k}x`, e: `${k}*x`, f: (x) => k * x }, { t: `y = ${expT(k + 1)}`, e: `exp(${k + 1}*x)`, f: (x) => Math.exp((k + 1) * x) }];
    } else if (level === 2) {
      const n = r.int(2, 5);
      odeT = T`xy' = ${n}y \quad (x > 0)`; ode = (x, y, yp) => x * yp - n * y; odeD = `x*v-${n}*u`;
      right = { t: `y = ${C === 1 ? "" : C === -1 ? "-" : C}x^{${n}}`, e: `${C}*x^${n}`, f: (x) => C * x ** n };
      wrongs = [{ t: `y = x^{${n + 1}}`, e: `x^${n + 1}`, f: (x) => x ** (n + 1) }, { t: `y = x^{-${n}}`, e: `x^(-${n})`, f: (x) => x ** -n }, { t: `y = ${n}x`, e: `${n}*x`, f: (x) => n * x }, { t: `y = ${expT(n)}`, e: `exp(${n}*x)`, f: (x) => Math.exp(n * x) }];
    } else if (level === 3) {
      const w = r.int(2, 5), fn = r.pick(["sin", "cos"]);
      odeT = T`y'' + ${w * w}y = 0`; ode = (x, y, yp, ypp) => ypp + w * w * y; odeD = `w+${w * w}*u`;
      const F1 = fn === "sin" ? Math.sin : Math.cos;
      right = { t: `y = ${C === 1 ? "" : C === -1 ? "-" : C}\\${fn}(${w}x)`, e: `${C}*${fn}(${w}*x)`, f: (x) => C * F1(w * x) };
      wrongs = [{ t: `y = \\${fn}(${w * w}x)`, e: `${fn}(${w * w}*x)`, f: (x) => F1(w * w * x) }, { t: `y = ${expT(w)}`, e: `exp(${w}*x)`, f: (x) => Math.exp(w * x) }, { t: `y = \\${fn}(${w + 1}x)`, e: `${fn}(${w + 1}*x)`, f: (x) => F1((w + 1) * x) }, { t: `y = ${w}\\${fn} x`, e: `${w}*${fn}(x)`, f: (x) => w * F1(x) }];
    } else if (level === 4) {
      const [r1, r2] = r.sample([-4, -3, -2, -1, 1, 2, 3, 4], 2);
      const b = -(r1 + r2), c = r1 * r2;
      odeT = odeTex(b, c); ode = (x, y, yp, ypp) => ypp + b * yp + c * y; odeD = `w+(${b})*v+(${c})*u`;
      const rt = r.pick([r1, r2]);
      right = { t: `y = ${C === 1 ? "" : C === -1 ? "-" : C}${expT(rt)}`, e: `${C}*exp(${rt}*x)`, f: (x) => C * Math.exp(rt * x) };
      wrongs = [-r1, -r2, r1 + r2, r1 * r2, r1 - r2].filter((s) => s !== r1 && s !== r2 && s !== 0).map((s) => ({ t: `y = ${expT(s)}`, e: `exp(${s}*x)`, f: (x) => Math.exp(s * x) }));
      wrongs.push({ t: `y = x${expT(rt)}`, e: `x*exp(${rt}*x)`, f: (x) => x * Math.exp(rt * x) });
    } else {
      const rr = r.nz(-3, 3), rep = r.chance();
      if (rep) {
        const b = -2 * rr, c = rr * rr, C2 = r.nz(-4, 4);
        odeT = odeTex(b, c); ode = (x, y, yp, ypp) => ypp + b * yp + c * y; odeD = `w+(${b})*u*0+(${b})*v+(${c})*u`;
        right = { t: `y = (${sumTex([{ c: C, t: "" }, { c: C2, t: "x" }])})${expT(rr)}`, e: `(${C}+${C2}*x)*exp(${rr}*x)`, f: (x) => (C + C2 * x) * Math.exp(rr * x) };
        wrongs = [{ t: `y = x^{2}${expT(rr)}`, e: `x^2*exp(${rr}*x)`, f: (x) => x * x * Math.exp(rr * x) }, { t: `y = (${C} + x)${expT(-rr)}`, e: `(${C}+x)*exp(${-rr}*x)`, f: (x) => (C + x) * Math.exp(-rr * x) }, { t: `y = ${expT(rr)} + x`, e: `exp(${rr}*x)+x`, f: (x) => Math.exp(rr * x) + x }, { t: `y = x${expT(2 * rr)}`, e: `x*exp(${2 * rr}*x)`, f: (x) => x * Math.exp(2 * rr * x) }];
        odeD = `w+(${b})*v+(${c})*u`;
      } else {
        const a = r.int(-2, 2), bb = r.int(1, 4), b = -2 * a, c = a * a + bb * bb;
        odeT = odeTex(b, c); ode = (x, y, yp, ypp) => ypp + b * yp + c * y; odeD = `w+(${b})*v+(${c})*u`;
        right = { t: `y = ${expT(a)}\\sin(${bb === 1 ? "" : bb}x)`, e: `exp(${a}*x)*sin(${bb}*x)`, f: (x) => Math.exp(a * x) * Math.sin(bb * x) };
        wrongs = [{ t: `y = ${expT(bb)}\\sin(${a === 0 ? "" : a}x)`.replace("\\sin(x)", "\\sin x"), e: `exp(${bb}*x)*sin(${a}*x)`, f: (x) => Math.exp(bb * x) * Math.sin(a * x) }, { t: `y = ${expT(-a)}\\cos(${bb * 2}x)`, e: `exp(${-a}*x)*cos(${2 * bb}*x)`, f: (x) => Math.exp(-a * x) * Math.cos(2 * bb * x) }, { t: `y = ${expT(a + bb)}`, e: `exp(${a + bb}*x)`, f: (x) => Math.exp((a + bb) * x) }, { t: `y = ${expT(a)}\\sin(${bb + 1}x)`, e: `exp(${a}*x)*sin(${bb + 1}*x)`, f: (x) => Math.exp(a * x) * Math.sin((bb + 1) * x) }];
      }
    }
    const good = wrongs.filter((w) => w.t !== right.t && w.t !== "y = " && !residualOK(w.f, ode) && Number.isFinite(w.f(0.7)));
    const seen = new Set([right.t]); const ws = [];
    for (const w of r.shuffle(good)) if (!seen.has(w.t) && ws.length < 3) { seen.add(w.t); ws.push(w); }
    const all = [{ key: "R", ...right }, ...ws.map((w, i) => ({ key: "W" + i, ...w }))];
    const m = mc(r, all.map((x) => ({ key: x.key, t: `$${x.t}$` })), "R");
    const byKey = Object.fromEntries(all.map((x) => [x.key, x.e]));
    return prob(T`Which function is a solution of $${odeT}$?`, m.a, ["Differentiate each candidate and substitute into the equation.", "The correct one makes the equation reduce to $0 = 0$ for every $x$."],
      [T`Check $${right.t}$: substituting it and its derivatives into $${odeT}$ gives an identity.`, "Each of the other candidates leaves a non-zero remainder."], { ode: odeD, opts: m.keys.map((k) => byKey[k]) }, { choices: m.choices });
  },
};

G["co.separable"] = {
  lesson: L(
    T`A first-order equation is **separable** if it can be written $\frac{dy}{dx} = g(x)h(y)$. Move every $y$ to one side and every $x$ to the other: $\frac{dy}{h(y)} = g(x)\,dx$. Then integrate both sides.`,
    T`Add one constant of integration, then use the **initial condition** $y(x_0) = y_0$ to find it. Finally solve for $y$ if you can.`,
    T`Example: $\frac{dy}{dx} = 2y^2$ with $y(0) = 1$. Separate: $y^{-2}dy = 2\,dx$, integrate: $-\frac{1}{y} = 2x + C$, and $y(0) = 1$ gives $C = -1$, so $y = \frac{1}{1 - 2x}$. Models of drug elimination, chemical reactions and population growth are very often separable.`,
  ),
  gen(r, level) {
    let q, aE, aT, rhs, x0 = 0, y0, steps;
    if (level === 1) {
      const k = r.nz(-6, 6), n = r.int(1, 3); y0 = r.int(-5, 5);
      const c = F(k, n + 1);
      q = T`\frac{dy}{dx} = ${k === 1 ? "" : k === -1 ? "-" : k}x${n === 1 ? "" : `^{${n}}`}, \quad y(0) = ${y0}`;
      aE = `${cE(c)}*x^${n + 1}+${y0}`; aT = sumTex([{ c, t: `x^{${n + 1}}` }, { c: y0, t: "" }]); rhs = `${k}*x^${n}`;
      steps = [T`Integrate directly: $y = ${cT(c)}x^{${n + 1}} + C$.`, T`$y(0) = C = ${y0}$.`];
    } else if (level === 2) {
      const k = r.nz(-3, 3); y0 = r.nz(-4, 4);
      const inv = F(1, y0);
      q = T`\frac{dy}{dx} = ${k === 1 ? "" : k === -1 ? "-" : k}y^{2}, \quad y(0) = ${y0}`;
      aE = `1/(${fStr(inv)}-(${k})*x)`; aT = T`\frac{1}{${sumTex([{ c: inv, t: "" }, { c: -k, t: "x" }])}}`; rhs = `${k}*y^2`;
      steps = [T`Separate: $y^{-2}\,dy = ${k}\,dx$. Integrate: $-\frac{1}{y} = ${k}x + C$.`, T`$y(0) = ${y0}$ gives $C = ${fTex(fNeg(inv))}$, so $\frac{1}{y} = ${sumTex([{ c: inv, t: "" }, { c: -k, t: "x" }])}$.`];
    } else if (level === 3) {
      const a = r.nz(-3, 3), b = r.int(-4, 4); y0 = r.nz(-3, 3);
      q = T`\frac{dy}{dx} = \frac{${sumTex([{ c: 2 * a, t: "x" }, { c: b, t: "" }])}}{3y^{2}}, \quad y(0) = ${y0}`;
      const inside = sumTex([{ c: a, t: "x^{2}" }, { c: b, t: "x" }, { c: y0 ** 3, t: "" }]);
      aE = `cbrt(${a}*x^2+${b}*x+${y0 ** 3})`; aT = T`\sqrt[3]{${inside}}`; rhs = `(${2 * a}*x+${b})/(3*y^2)`;
      steps = [T`Separate: $3y^2\,dy = (${sumTex([{ c: 2 * a, t: "x" }, { c: b, t: "" }])})\,dx$. Integrate: $y^3 = ${sumTex([{ c: a, t: "x^{2}" }, { c: b, t: "x" }])} + C$.`, T`$y(0) = ${y0}$ gives $C = ${y0 ** 3}$.`];
    } else if (level === 4) {
      const k = r.nz(-3, 4); y0 = r.nz(-6, 6); x0 = 1;
      q = T`\frac{dy}{dx} = \frac{${k === 1 ? "" : k === -1 ? "-" : k}y}{x} \;(x > 0), \quad y(1) = ${y0}`;
      aE = `${y0}*x^(${k})`; aT = `${y0 === 1 ? "" : y0 === -1 ? "-" : y0}x^{${k}}`; rhs = `${k}*y/x`;
      steps = [T`Separate: $\frac{dy}{y} = ${k}\frac{dx}{x}$. Integrate: $\ln|y| = ${k}\ln x + c$, so $y = Cx^{${k}}$.`, T`$y(1) = C = ${y0}$.`];
    } else if (r.chance()) {
      const k = r.nz(-3, 3); y0 = r.nz(-4, 4);
      const inv = F(1, y0), h = F(k, 2);
      q = T`\frac{dy}{dx} = ${k === 1 ? "" : k === -1 ? "-" : k}xy^{2}, \quad y(0) = ${y0}`;
      aE = `1/(${fStr(inv)}-(${fStr(h)})*x^2)`; aT = T`\frac{1}{${sumTex([{ c: inv, t: "" }, { c: fNeg(h), t: "x^{2}" }])}}`; rhs = `${k}*x*y^2`;
      steps = [T`Separate: $y^{-2}\,dy = ${k}x\,dx$. Integrate: $-\frac{1}{y} = ${fTex(h)}x^2 + C$.`, T`$y(0) = ${y0}$ gives $C = ${fTex(fNeg(inv))}$.`];
    } else {
      const c = r.int(2, 6); y0 = Math.log(c);
      q = T`\frac{dy}{dx} = e^{x - y}, \quad y(0) = \ln ${c}`;
      aE = `ln(exp(x)+${c - 1})`; aT = T`\ln\left(e^{x} + ${c - 1}\right)`; rhs = "exp(x-y)";
      steps = [T`Separate: $e^{y}\,dy = e^{x}\,dx$. Integrate: $e^{y} = e^{x} + C$.`, T`$y(0) = \ln ${c}$ gives $${c} = 1 + C$, so $C = ${c - 1}$.`];
    }
    return prob(T`Solve the initial value problem $${q}$. Give $y$ as a function of $x$.`, fx(aE, ["x"], `y = ${aT}`),
      ["Separate the variables: all $y$ terms with $dy$, all $x$ terms with $dx$.", "Integrate both sides, then use the initial condition to find the constant."], [...steps, T`$y = ${aT}$.`], { rhs, x0, y0 }, { prompt: "y =" });
  },
};

G["co.linearODE"] = {
  lesson: L(
    T`A **first-order linear** equation has the form $y' + p(x)y = q(x)$. Multiply through by the **integrating factor** $\mu(x) = e^{\int p(x)\,dx}$; the left side becomes the derivative of a product: $(\mu y)' = \mu q$.`,
    T`Then integrate: $\mu y = \int\mu q\,dx + C$, divide by $\mu$, and use the initial condition.`,
    T`Example: $y' + 2y = 6$, $y(0) = 1$. $\mu = e^{2x}$, so $(e^{2x}y)' = 6e^{2x}$, giving $e^{2x}y = 3e^{2x} + C$ and $y = 3 + Ce^{-2x}$; $y(0) = 1$ makes $C = -2$. The solution settles at the **equilibrium** $3$. Mixing-tank problems, RC electric circuits and drug infusion are all modelled this way.`,
  ),
  gen(r, level) {
    let q, aE, aT, ode, x0 = 0, y0 = r.int(-6, 9), steps;
    if (level <= 2) {
      const a = level === 1 ? r.nz(-4, 5) : r.pick([2, 3, 4, 5, -2, -3]);
      let bi = r.nz(-12, 12);
      if (level === 2 && bi % a === 0) bi += 1;
      const yp = level === 1 ? F(r.int(-5, 5)) : F(bi, a);
      const b = fMul(yp, F(a));
      const C = fSub(F(y0), yp);
      q = T`y' ${a < 0 ? "-" : "+"} ${Math.abs(a) === 1 ? "" : Math.abs(a)}y = ${fTex(b)}, \quad y(0) = ${y0}`;
      aE = `${cE(yp)}+${cE(C)}*exp(${-a}*x)`; aT = sumTex([{ c: yp, t: "" }, { c: C, t: expT(-a) }]);
      ode = `v+(${a})*u-(${fStr(b)})`;
      steps = [T`Integrating factor $\mu = ${expT(a)}$: $\left(${expT(a)}y\right)' = ${fTex(b)}${expT(a)}$.`, T`Integrate: $${expT(a)}y = ${fTex(fDiv(b, F(a)))}${expT(a)} + C$, so $y = ${fTex(yp)} + C${expT(-a)}$.`, T`$y(0) = ${y0}$ gives $C = ${fTex(C)}$.`];
    } else if (level === 3) {
      const a = r.nz(-3, 3); let k = r.nz(-3, 3); if (k === -a) k = -a + 1 === 0 ? 2 : -a + 1;
      const c = (k + a) * r.nz(-3, 3);
      const A = F(c, k + a), C = fSub(F(y0), A);
      q = T`y' ${a < 0 ? "-" : "+"} ${Math.abs(a) === 1 ? "" : Math.abs(a)}y = ${c === 1 ? "" : c === -1 ? "-" : c}${expT(k)}, \quad y(0) = ${y0}`;
      aE = `${cE(A)}*exp(${k}*x)+${cE(C)}*exp(${-a}*x)`; aT = sumTex([{ c: A, t: expT(k) }, { c: C, t: expT(-a) }]);
      ode = `v+(${a})*u-(${c})*exp(${k}*x)`;
      steps = [T`$\mu = ${expT(a)}$: $\left(${expT(a)}y\right)' = ${c}e^{${k + a}x}$.`, T`Integrate: $${expT(a)}y = \frac{${c}}{${k + a}}e^{${k + a}x} + C$, so $y = ${fTex(A)}${expT(k)} + C${expT(-a)}$.`, T`$y(0) = ${y0}$ gives $C = ${fTex(C)}$.`];
    } else if (level === 4) {
      const k = r.int(1, 3), m = r.int(0, 3); x0 = 1;
      const A = F(1, m + k), C = fSub(F(y0), A);
      q = T`xy' + ${k === 1 ? "" : k}y = ${m === 0 ? "1" : m === 1 ? "x" : `x^{${m}}`} \;(x > 0), \quad y(1) = ${y0}`;
      aE = `${cE(A)}*x^${m}+${cE(C)}*x^(${-k})`; aT = sumTex([{ c: A, t: m === 0 ? "" : m === 1 ? "x" : `x^{${m}}` }, { c: C, t: `x^{-${k}}` }]);
      ode = `x*v+${k}*u-x^${m}`;
      steps = [T`Divide by $x$: $y' + \frac{${k}}{x}y = x^{${m - 1}}$. The integrating factor is $e^{${k}\ln x} = x^{${k}}$.`, T`$(x^{${k}}y)' = x^{${m + k - 1}}$, so $x^{${k}}y = \frac{x^{${m + k}}}{${m + k}} + C$ and $y = ${fTex(A)}x^{${m}} + Cx^{-${k}}$.`, T`$y(1) = ${y0}$ gives $C = ${fTex(C)}$.`];
    } else {
      const a = r.int(1, 3), c = r.int(-5, 5);
      const C = y0 - c;
      q = T`y' + ${2 * a}xy = ${2 * a * c}x, \quad y(0) = ${y0}`;
      aE = `${c}+(${C})*exp(${-a}*x^2)`; aT = sumTex([{ c, t: "" }, { c: C, t: `e^{-${a === 1 ? "" : a}x^{2}}` }]);
      ode = `v+${2 * a}*x*u-${2 * a * c}*x`;
      steps = [T`$\mu = e^{\int ${2 * a}x\,dx} = e^{${a === 1 ? "" : a}x^2}$: $\left(e^{${a === 1 ? "" : a}x^2}y\right)' = ${2 * a * c}xe^{${a === 1 ? "" : a}x^2}$.`, T`Integrate: $e^{${a === 1 ? "" : a}x^2}y = ${c}e^{${a === 1 ? "" : a}x^2} + C$, so $y = ${c} + Ce^{-${a === 1 ? "" : a}x^2}$.`, T`$y(0) = ${y0}$ gives $C = ${C}$.`];
    }
    return prob(T`Solve $${q}$.`, fx(aE, ["x"], `y = ${aT}`), ["Write it as $y' + p(x)y = q(x)$ and find $\\mu = e^{\\int p\\,dx}$.", "Multiply through by $\\mu$, integrate, then use the initial condition."], [...steps, T`$y = ${aT}$.`], { ode, x0, y0 }, { prompt: "y =" });
  },
};

const COOL = [
  ["A cup of tea at", "is left in a room at", "°C"], ["A metal bolt at", "is dropped into a water bath at", "°C"],
  ["A pot of soup at", "is placed in a fridge at", "°C"], ["A loaf of bread at", "cools on a counter in a kitchen at", "°C"],
];
G["co.cooling"] = {
  lesson: L(
    T`**Newton's law of cooling:** an object's temperature $T$ changes at a rate proportional to the difference from its surroundings $T_s$: $\frac{dT}{dt} = -k(T - T_s)$ with $k > 0$.`,
    T`It is separable, with solution $T(t) = T_s + (T_0 - T_s)e^{-kt}$, where $T_0$ is the starting temperature. The difference $T - T_s$ decays exponentially, so the object approaches room temperature but never quite reaches it.`,
    T`To find $k$ from one measurement, solve $T(t_1) = T_s + (T_0 - T_s)e^{-kt_1}$: $k = -\frac{1}{t_1}\ln\frac{T(t_1) - T_s}{T_0 - T_s}$. To find a time, take logarithms the same way. Forensic scientists use this law to estimate time of death, and food-safety rules use it to set cooling times.`,
  ),
  gen(r, level) {
    const ctx = r.pick(COOL);
    const Ts = r.int(2, 25), T0 = Ts + r.int(30, 80);
    const k = r.pick([0.02, 0.03, 0.04, 0.05, 0.06, 0.08, 0.1, 0.12]);
    const Tt = (t) => Ts + (T0 - Ts) * Math.exp(-k * t);
    const intro = `${ctx[0]} ${T0}°C ${ctx[1]} ${Ts}°C.`;
    const model = T`$T(t) = ${Ts} + ${T0 - Ts}e^{-kt}$`;
    if (level === 1) {
      const t = r.int(5, 40); const v = Tt(t);
      return prob(`${intro} It obeys Newton's law of cooling with $k = ${k}$ per minute. What is its temperature after ${t} minutes? Round to one decimal place.`, rnd(v, 1),
        [T`Use $T(t) = T_s + (T_0 - T_s)e^{-kt}$.`, `Substitute $t = ${t}$ and $k = ${k}$.`], [model + ` with $k = ${k}$.`, T`$T(${t}) = ${Ts} + ${T0 - Ts}e^{-${fmt(k * t)}} \approx ${fmt(v, 3)}$.`, `About $${fmt(roundTo(v, 1))}$°C.`], { Ts, T0, k, t, ask: "T" }, { unit: "°C" });
    }
    const target = Ts + Math.round((T0 - Ts) * r.pick([0.3, 0.4, 0.5, 0.6, 0.7]));
    if (level === 2) {
      const t = -Math.log((target - Ts) / (T0 - Ts)) / k;
      return prob(`${intro} It obeys Newton's law of cooling with $k = ${k}$ per minute. After how many minutes does it reach ${target}°C? Round to one decimal place.`, rnd(t, 1),
        ["Set $T(t)$ equal to the target and isolate the exponential.", "Take natural logarithms of both sides."], [T`$${target} = ${Ts} + ${T0 - Ts}e^{-${k}t}$, so $e^{-${k}t} = \frac{${target - Ts}}{${T0 - Ts}}$.`, T`$t = -\frac{1}{${k}}\ln\frac{${target - Ts}}{${T0 - Ts}} \approx ${fmt(t, 3)}$ minutes.`], { Ts, T0, k, target, ask: "t" }, { unit: "min" });
    }
    const t1 = r.int(4, 15), T1 = Math.round(Tt(t1));
    const kk = -Math.log((T1 - Ts) / (T0 - Ts)) / t1;
    const reading = `After ${t1} minutes it is at ${T1}°C.`;
    const kStep = T`$${T1} = ${Ts} + ${T0 - Ts}e^{-${t1}k}$ gives $k = -\frac{1}{${t1}}\ln\frac{${T1 - Ts}}{${T0 - Ts}} \approx ${fmt(kk, 5)}$.`;
    if (level === 3) {
      return prob(`${intro} ${reading} Assuming Newton's law of cooling, find the constant $k$ (per minute). Round to four decimal places.`, rnd(kk, 4),
        [T`Substitute the reading into $T(t) = T_s + (T_0 - T_s)e^{-kt}$.`, "Isolate the exponential and take a natural logarithm."], [kStep], { Ts, T0, t1, T1, ask: "k" });
    }
    if (level === 4) {
      const t2 = t1 + r.int(5, 30); const v = Ts + (T0 - Ts) * Math.exp(-kk * t2);
      return prob(`${intro} ${reading} Assuming Newton's law of cooling, what will its temperature be after ${t2} minutes? Round to one decimal place.`, rnd(v, 1),
        ["Find $k$ from the reading first (keep full precision).", "Then evaluate $T$ at the new time."], [kStep, T`$T(${t2}) = ${Ts} + ${T0 - Ts}e^{-${t2}k} \approx ${fmt(v, 3)}$°C.`], { Ts, T0, t1, T1, t2, ask: "T2" }, { unit: "°C" });
    }
    let tg = Ts + Math.round((T1 - Ts) * r.pick([0.3, 0.5, 0.7]));
    if (tg >= T1 || tg <= Ts) tg = Ts + 1 + Math.floor((T1 - Ts) / 2);
    const t = -Math.log((tg - Ts) / (T0 - Ts)) / kk;
    return prob(`${intro} ${reading} Assuming Newton's law of cooling, how many minutes after the start does it reach ${tg}°C? Round to one decimal place.`, rnd(t, 1),
      ["Find $k$ from the reading first.", "Then solve $T(t) = $ target for $t$ with logarithms."], [kStep, T`$e^{-kt} = \frac{${tg - Ts}}{${T0 - Ts}}$, so $t = -\frac{1}{k}\ln\frac{${tg - Ts}}{${T0 - Ts}} \approx ${fmt(t, 3)}$ minutes.`], { Ts, T0, t1, T1, target: tg, ask: "t2" }, { unit: "min" });
  },
};

// y = particular solution of y'' + b y' + c y = 0
function charSol(kind, p) {
  if (kind === "dist") return { e: `${p.C1}*exp(${p.r1}*x)+${p.C2}*exp(${p.r2}*x)`, t: sumTex([{ c: p.C1, t: expT(p.r1) || "" }, { c: p.C2, t: expT(p.r2) || "" }]) };
  if (kind === "rep") return { e: `(${p.C1}+${p.C2}*x)*exp(${p.r}*x)`, t: p.r === 0 ? sumTex([{ c: p.C1, t: "" }, { c: p.C2, t: "x" }]) : `\\left(${sumTex([{ c: p.C1, t: "" }, { c: p.C2, t: "x" }])}\\right)${expT(p.r)}` };
  const bx = p.b === 1 ? "x" : `${p.b}x`;
  const inner = sumTex([{ c: p.C1, t: `\\cos ${p.b === 1 ? "x" : `(${bx})`}` }, { c: p.C2, t: `\\sin ${p.b === 1 ? "x" : `(${bx})`}` }]);
  return { e: `exp(${p.a}*x)*(${p.C1}*cos(${p.b}*x)+${p.C2}*sin(${p.b}*x))`, t: p.a === 0 ? inner : `${expT(p.a)}\\left(${inner}\\right)` };
}
G["co.secondOrder"] = {
  lesson: L(
    T`For $y'' + by' + cy = 0$, try $y = e^{rx}$: it works exactly when $r^2 + br + c = 0$, the **characteristic equation**.`,
    T`**Two real roots** $r_1 \ne r_2$: $y = C_1e^{r_1x} + C_2e^{r_2x}$. **A repeated root** $r$: $y = (C_1 + C_2x)e^{rx}$. **Complex roots** $\alpha \pm \beta i$: $y = e^{\alpha x}(C_1\cos\beta x + C_2\sin\beta x)$.`,
    T`With initial conditions $y(0)$ and $y'(0)$, substitute $x = 0$ into $y$ and $y'$ to get two equations for $C_1$ and $C_2$. Springs, pendulums, car suspensions and electrical RLC circuits all follow this equation: complex roots mean oscillation, and a negative $\alpha$ means it dies away.`,
  ),
  gen(r, level) {
    let kind, p, b, c;
    const C1 = r.int(-4, 4); let C2 = r.int(-4, 4); if (C1 === 0 && C2 === 0) C2 = 1;
    if (level <= 2) {
      kind = "dist";
      const pool = level === 1 ? [-3, -2, -1, 1, 2, 3] : [-4, -3, -2, -1, 0, 1, 2, 3, 4, 5];
      const [r1, r2] = r.sample(pool, 2).sort((x, y) => y - x);
      p = { r1, r2, C1, C2 }; b = -(r1 + r2); c = r1 * r2;
    } else if (level === 3) { kind = "rep"; const rr = r.nz(-3, 3); p = { r: rr, C1, C2 }; b = -2 * rr; c = rr * rr; }
    else { kind = "cplx"; const a = level === 4 ? 0 : r.nz(-2, 2), bb = r.int(1, 4); p = { a, b: bb, C1, C2 }; b = -2 * a; c = a * a + bb * bb; }
    const y0 = kind === "dist" ? C1 + C2 : C1;
    const v0 = kind === "dist" ? p.r1 * C1 + p.r2 * C2 : kind === "rep" ? p.r * C1 + C2 : p.a * C1 + p.b * C2;
    const sol = charSol(kind, p);
    const roots = kind === "dist" ? T`r = ${p.r1}, ${p.r2}` : kind === "rep" ? T`r = ${p.r}\text{ (repeated)}` : T`r = ${p.a === 0 ? "" : p.a + " "}\pm ${p.b === 1 ? "" : p.b}i`;
    const gen0 = kind === "dist" ? T`y = C_1${expT(p.r1) || ""} + C_2${expT(p.r2) || ""}` : kind === "rep" ? T`y = (C_1 + C_2x)${expT(p.r)}` : (expT(p.a) ? T`y = ${expT(p.a)}(C_1\cos ${p.b === 1 ? "x" : p.b + "x"} + C_2\sin ${p.b === 1 ? "x" : p.b + "x"})` : T`y = C_1\cos ${p.b === 1 ? "x" : p.b + "x"} + C_2\sin ${p.b === 1 ? "x" : p.b + "x"}`);
    return prob(T`Solve $${odeTex(b, c)}$ with $y(0) = ${y0}$ and $y'(0) = ${v0}$.`, fx(sol.e, ["x"], `y = ${sol.t}`),
      ["Solve the characteristic equation $r^2 + br + c = 0$.", "Write the general solution, then use $y(0)$ and $y'(0)$ to find $C_1$ and $C_2$."],
      [T`Characteristic equation: $${sumTex([{ c: 1, t: "r^{2}" }, { c: b, t: "r" }, { c, t: "" }])} = 0$, so $${roots}$.`, T`General solution: $${gen0}$.`, T`The initial conditions give $C_1 = ${C1}$ and $C_2 = ${C2}$.`, T`$y = ${sol.t}$.`], { b, c, y0, v0, kind }, { prompt: "y =" });
  },
};

G["co.charForm"] = {
  lesson: L(
    T`The **general solution** of $ay'' + by' + cy = 0$ is built from the roots of $ar^2 + br + c = 0$. Its form depends on the discriminant $b^2 - 4ac$.`,
    T`Positive discriminant (two real roots $r_1, r_2$): $C_1e^{r_1x} + C_2e^{r_2x}$. Zero (one repeated root $r$): $(C_1 + C_2x)e^{rx}$; the extra $x$ is essential. Negative (roots $\alpha \pm \beta i$): $e^{\alpha x}(C_1\cos\beta x + C_2\sin\beta x)$.`,
    T`A general solution must contain two genuinely different solutions: $C_1e^{2x} + C_2e^{2x}$ is really just one constant times $e^{2x}$. Recognising the form at a glance tells an engineer whether a system will oscillate, overshoot, or settle smoothly.`,
  ),
  gen(r, level) {
    const scale = level === 5 ? r.int(2, 3) : 1;
    const kind = level === 1 ? "dist" : level === 2 ? r.pick(["dist", "rep"]) : r.pick(["dist", "rep", "cplx"]);
    let b, c, right, opts = [];
    const D = (r1, r2) => ({ t: T`y = C_1${expT(r1) || ""} + C_2${expT(r2) || ""}`, f: [expE(r1), expE(r2)] });
    const Rp = (rr) => ({ t: rr === 0 ? T`y = C_1 + C_2x` : T`y = (C_1 + C_2x)${expT(rr)}`, f: [expE(rr), `x*${expE(rr)}`] });
    const Rx = (rr) => ({ t: rr === 0 ? T`y = C_1 + C_2` : T`y = C_1${expT(rr)} + C_2${expT(rr)}`, f: [expE(rr), expE(rr)] });
    const Cp = (a, bb) => { const bx = bb === 1 ? "x" : `${bb}x`; return { t: a === 0 ? T`y = C_1\cos ${bx} + C_2\sin ${bx}` : T`y = ${expT(a)}(C_1\cos ${bx} + C_2\sin ${bx})`, f: [`exp(${a}*x)*cos(${bb}*x)`, `exp(${a}*x)*sin(${bb}*x)`] }; };
    if (kind === "dist") {
      let [r1, r2] = r.sample([-5, -4, -3, -2, -1, 1, 2, 3, 4, 5], 2);
      if (r1 + r2 === 0) r2 = r1 + (r1 > 0 ? 1 : -1);
      b = -(r1 + r2); c = r1 * r2; right = D(r1, r2);
      opts = [D(-r1, -r2), Rp(r1), D(r1, -r2), D(-r1, r2), Cp(r1, Math.abs(r2))];
    } else if (kind === "rep") {
      const rr = r.nz(-4, 4); b = -2 * rr; c = rr * rr; right = Rp(rr);
      opts = [Rx(rr), Rp(-rr), D(rr, -rr), Cp(rr, 1), Cp(0, Math.abs(rr))];
    } else {
      const a = r.int(-3, 3), bb = r.int(1, 4); b = -2 * a; c = a * a + bb * bb; right = Cp(a, bb);
      opts = [Cp(-a, bb), Cp(bb, Math.abs(a) || 1), D(a + bb, a - bb), Cp(a, bb * bb), Rp(a)];
    }
    const seen = new Set([right.t]); const ws = [];
    for (const o of r.shuffle(opts)) if (!seen.has(o.t) && ws.length < 3) { seen.add(o.t); ws.push(o); }
    const all = [{ key: "R", ...right }, ...ws.map((o, i) => ({ key: "W" + i, ...o }))];
    const m = mc(r, all.map((o) => ({ key: o.key, t: `$${o.t}$` })), "R");
    const byKey = Object.fromEntries(all.map((o) => [o.key, o.f]));
    const disc = b * b - 4 * c;
    return prob(T`Which is the general solution of $${odeTex(scale * b, scale * c, scale)}$?`, m.a, ["Write the characteristic equation and find its discriminant.", "Positive: two exponentials; zero: repeated root with an extra $x$; negative: sines and cosines."],
      [T`Characteristic equation: $${sumTex([{ c: scale, t: "r^{2}" }, { c: scale * b, t: "r" }, { c: scale * c, t: "" }])} = 0$${scale > 1 ? `, i.e. $${sumTex([{ c: 1, t: "r^{2}" }, { c: b, t: "r" }, { c, t: "" }])} = 0$` : ""}, with discriminant $${disc}$.`, T`So the general solution is $${right.t}$.`], { b, c, opts: m.keys.map((k) => byKey[k]) }, { choices: m.choices });
  },
};

const EULERF = [
  { t: "x + y", e: "x+y", f: (x, y) => fAdd(x, y) }, { t: "x - y", e: "x-y", f: (x, y) => fSub(x, y) }, { t: "2x - y", e: "2*x-y", f: (x, y) => fSub(fMul(F(2), x), y) },
  { t: "y - x", e: "y-x", f: (x, y) => fSub(y, x) }, { t: "x + 2y", e: "x+2*y", f: (x, y) => fAdd(x, fMul(F(2), y)) }, { t: "xy", e: "x*y", f: (x, y) => fMul(x, y) },
  { t: "y - x^{2}", e: "y-x^2", f: (x, y) => fSub(y, fMul(x, x)) }, { t: "x^{2} + y", e: "x^2+y", f: (x, y) => fAdd(fMul(x, x), y) }, { t: "1 + xy", e: "1+x*y", f: (x, y) => fAdd(F(1), fMul(x, y)) },
];
G["co.euler"] = {
  lesson: L(
    T`**Euler's method** approximates the solution of $y' = f(x, y)$, $y(x_0) = y_0$, by walking along tangent lines in small steps of size $h$.`,
    T`Each step: $x_{n+1} = x_n + h$ and $y_{n+1} = y_n + h\,f(x_n, y_n)$. Use the slope at the *start* of the step.`,
    T`Smaller steps give better accuracy but need more work; halving $h$ roughly halves the error. Weather models, spacecraft trajectory software and video-game physics all advance time in small steps like this (usually with more refined versions of the same idea).`,
  ),
  gen(r, level) {
    const pool = level <= 2 ? EULERF.slice(0, 5) : EULERF;
    const fn = r.pick(pool);
    const h = level === 1 ? F(1, 2) : r.pick(level <= 3 ? [F(1, 2), F(1, 4), F(1, 10)] : [F(1, 4), F(1, 5), F(1, 10), F(1, 2)]);
    const n = [1, 2, 3, 3, 4][level - 1];
    let x = F(r.int(level >= 4 ? -1 : 0, 1)), y = F(r.int(-3, 4));
    const x0 = x, y0 = y;
    const rows = [], steps = [];
    for (let i = 0; i < n; i++) {
      const s = fn.f(x, y); const ny = fAdd(y, fMul(h, s));
      steps.push(T`Step ${i + 1}: slope $f(${fmt(fVal(x))}, ${fmt(fVal(y))}) = ${fmt(fVal(s))}$, so $y_{${i + 1}} = ${fmt(fVal(y))} + ${fmt(fVal(h))}(${fmt(fVal(s))}) = ${fmt(fVal(ny))}$.`);
      rows.push([`$${fmt(fVal(x))}$`, `$${fmt(fVal(y))}$`, `$${fmt(fVal(s))}$`]);
      y = ny; x = fAdd(x, h);
    }
    return prob(T`Use Euler's method with step size $h = ${fmt(fVal(h))}$ to approximate $y(${fmt(fVal(x))})$ for $y' = ${fn.t}$, $y(${fmt(fVal(x0))}) = ${fmt(fVal(y0))}$.`, fracAns(y),
      ["$y_{n+1} = y_n + h\\,f(x_n, y_n)$, with the slope taken at the start of each step.", `You need ${n} step${n === 1 ? "" : "s"}.`], [...steps, T`So $y(${fmt(fVal(x))}) \approx ${fmt(fVal(y))}$.`], { f: fn.e, x0: fVal(x0), y0: fVal(y0), h: fVal(h), n });
  },
};

G["co.equilibrium"] = {
  lesson: L(
    T`An **autonomous** equation $\frac{dy}{dt} = f(y)$ has a rate that depends only on $y$. Its **equilibrium solutions** are the constants $y = c$ with $f(c) = 0$: if you start there, you stay there.`,
    T`**Stability:** draw a phase line. Where $f(y) > 0$, $y$ increases; where $f(y) < 0$ it decreases. An equilibrium is **stable** if solutions on both sides move toward it, **unstable** if they move away on both sides, and **semi-stable** if they approach from one side only (this happens at a squared factor). Equivalently, $f'(c) < 0$ means stable and $f'(c) > 0$ unstable.`,
    T`The **logistic** model $\frac{dP}{dt} = rP\left(1 - \frac{P}{K}\right)$ has equilibria $0$ (unstable) and $K$ (stable, the carrying capacity). Starting between two equilibria, a solution heads to the stable one. Ecologists, epidemiologists and economists read long-term behaviour straight off phase lines.`,
  ),
  gen(r, level) {
    const names = { stable: "Stable", unstable: "Unstable", semi: "Semi-stable" };
    if (level === 2) {
      const K = r.pick([50, 100, 200, 400, 500, 1000, 1200]), rr = r.pick([0.1, 0.2, 0.3, 0.5, 0.8, 1.2]);
      return prob(T`Find all equilibrium solutions of the logistic equation $\frac{dP}{dt} = ${rr}P\left(1 - \frac{P}{${K}}\right)$.`, { kind: "set", items: [N(0), N(K)] },
        ["Set the right-hand side equal to 0.", "A product is zero when one of its factors is zero."], [T`$${rr}P\left(1 - \frac{P}{${K}}\right) = 0$ when $P = 0$ or $P = ${K}$.`], { f: `${rr}*y*(1-y/${K})`, roots: [0, K], mode: "eq" });
    }
    const k = r.pick([1, -1, 2, -2]);
    let roots, mults, fT, fE;
    if (level === 1 || level === 3) { roots = r.sample(range(-5, 6), 2).sort((a, b) => a - b); mults = [1, 1]; }
    else if (level === 4) { roots = r.sample(range(-4, 5), 2).sort((a, b) => a - b); mults = r.shuffle([2, 1]); if (r.chance()) { roots = r.sample(range(-4, 5), 3).sort((a, b) => a - b); mults = [1, 1, 1]; } }
    else { roots = r.sample(range(-4, 6), 3).sort((a, b) => a - b); mults = [1, 1, 1]; }
    fT = `${k === 1 ? "" : k === -1 ? "-" : k}${roots.map((a, i) => `(${xMinus(a, "y")})${mults[i] > 1 ? "^{" + mults[i] + "}" : ""}`).join("")}`;
    fE = `${k}*${roots.map((a, i) => `(y-(${a}))^${mults[i]}`).join("*")}`;
    const f = (y) => k * roots.reduce((s, a, i) => s * (y - a) ** mults[i], 1);
    const cls = (a) => { const lo = f(a - 1e-3), hi = f(a + 1e-3); return lo > 0 && hi < 0 ? "stable" : lo < 0 && hi > 0 ? "unstable" : "semi"; };
    const dEq = T`\frac{dy}{dt} = ${fT}`;
    if (level === 1) {
      return prob(T`Find all equilibrium solutions of $${dEq}$.`, { kind: "set", items: roots.map((a) => N(a)) }, ["Equilibria are where $\\frac{dy}{dt} = 0$.", "Set each factor equal to zero."], [T`$${fT} = 0$ when $y = ${roots.join("$ or $y = ")}$.`], { f: fE, roots, mode: "eq" });
    }
    if (level === 5) {
      const i = r.int(0, roots.length - 2);
      const y0 = roots[i] + (roots[i + 1] - roots[i]) * r.pick([0.25, 0.5, 0.75]);
      const lim = f(y0) > 0 ? roots[i + 1] : roots[i];
      return prob(T`For $${dEq}$ with $y(0) = ${fmt(y0)}$, what value does $y(t)$ approach as $t \to \infty$?`, N(lim),
        ["Find the equilibria and the sign of $\\frac{dy}{dt}$ between them.", "A solution never crosses an equilibrium; it moves monotonically toward one."],
        [T`Equilibria: $y = ${roots.join(", ")}$.`, T`At $y = ${fmt(y0)}$, $\frac{dy}{dt} ${f(y0) > 0 ? ">" : "<"} 0$, so $y$ ${f(y0) > 0 ? "increases" : "decreases"} toward $${lim}$.`], { f: fE, y0, mode: "limit" });
    }
    const a = r.pick(roots);
    const c = cls(a);
    const m = mc(r, Object.keys(names).map((key) => ({ key, t: names[key] })), c);
    return prob(T`Classify the equilibrium $y = ${a}$ of $${dEq}$.`, m.a, ["Check the sign of $\\frac{dy}{dt}$ just below and just above the equilibrium.", "Arrows pointing toward it on both sides mean stable."],
      [T`Just below $y = ${a}$, $\frac{dy}{dt}$ is ${f(a - 1e-3) > 0 ? "positive" : "negative"}; just above, it is ${f(a + 1e-3) > 0 ? "positive" : "negative"}.`, `So the equilibrium is ${names[c].toLowerCase()}.`], { f: fE, a, cls: c, mode: "classify" }, { choices: m.choices });
  },
};

/* ======================================================= STATISTICS */

const probIn = (mu, sd, lo, hi) => (hi == null ? 1 : normCdf((hi - mu) / sd)) - (lo == null ? 0 : normCdf((lo - mu) / sd));
const NORMCTX = [
  ["the heights of adult sunflowers", "cm", 150, 220, [8, 10, 12, 15, 20]], ["the masses of apples from an orchard", "g", 140, 200, [10, 12, 15, 20, 25]],
  ["the times to finish a 5 km fun run", "minutes", 28, 40, [2, 3, 4, 5]], ["the lifetimes of a brand of LED bulbs", "hours", 20000, 30000, [1000, 1500, 2000, 2500]],
  ["the daily water use of households", "litres", 300, 420, [20, 25, 30, 40]], ["exam scores", "points", 60, 75, [5, 8, 10, 12]],
];
G["co.normalProb"] = {
  lesson: L(
    T`A **normal distribution** $N(\mu, \sigma)$ is the bell-shaped curve centred at the mean $\mu$ with standard deviation $\sigma$. Probabilities are areas under the curve.`,
    T`Standardise with the **z-score** $z = \frac{x - \mu}{\sigma}$, the number of standard deviations from the mean. Then use the standard normal cumulative probability $\Phi(z) = P(Z < z)$ from a table, calculator or app.`,
    T`$P(X > x) = 1 - \Phi(z)$, and $P(a < X < b) = \Phi(z_b) - \Phi(z_a)$. By symmetry $\Phi(-z) = 1 - \Phi(z)$. In this skill, give probabilities to **four decimal places**; answers within $0.0001$ of the exact value are accepted.`,
    T`Manufacturers use these areas to predict what fraction of products will fall outside tolerance, and doctors use them to decide whether a test result is unusual.`,
  ),
  gen(r, level) {
    const zq = () => r.int(-300, 300) / 100;
    let q, val, steps, data;
    if (level <= 2) {
      const mode = level === 1 ? "lt" : r.pick(["gt", "between"]);
      if (mode === "between") {
        let a = zq(), b = zq(); if (a > b) [a, b] = [b, a]; if (b - a < 0.2) b = roundTo(a + 0.5, 2);
        val = normCdf(b) - normCdf(a);
        q = T`For the standard normal variable $Z$, find $P(${fmt(a)} < Z < ${fmt(b)})$.`;
        steps = [T`$P = \Phi(${fmt(b)}) - \Phi(${fmt(a)}) = ${p4(normCdf(b))} - ${p4(normCdf(a))}$.`];
        data = { mu: 0, sd: 1, lo: a, hi: b };
      } else {
        const z = zq();
        val = mode === "lt" ? normCdf(z) : 1 - normCdf(z);
        q = T`For the standard normal variable $Z$, find $P(Z ${mode === "lt" ? "<" : ">"} ${fmt(z)})$.`;
        steps = [mode === "lt" ? T`Read $\Phi(${fmt(z)})$ directly.` : T`$P(Z > ${fmt(z)}) = 1 - \Phi(${fmt(z)}) = 1 - ${p4(normCdf(z))}$.`];
        data = { mu: 0, sd: 1, lo: mode === "lt" ? null : z, hi: mode === "lt" ? z : null };
      }
    } else {
      const [what, unit, mlo, mhi, sds] = r.pick(NORMCTX);
      const sd = r.pick(sds), mu = Math.round(r.int(mlo, mhi) / sd) * sd || sd * 10;
      const xAt = () => roundTo(mu + sd * (r.int(-50, 50) / 20), 2);
      const mode = level === 3 ? r.pick(["lt", "gt"]) : level === 4 ? "between" : r.pick(["outside", "gt", "between"]);
      if (mode === "between") {
        let a = xAt(), b = xAt(); if (a > b) [a, b] = [b, a]; if (b - a < sd / 4) b = roundTo(a + sd, 2);
        val = probIn(mu, sd, a, b);
        q = `Suppose ${what} are normally distributed with mean $${fmt(mu)}$ ${unit} and standard deviation $${fmt(sd)}$ ${unit}. What is the probability that a randomly chosen value is between $${fmt(a)}$ and $${fmt(b)}$ ${unit}?`;
        steps = [T`$z_1 = \frac{${fmt(a)} - ${fmt(mu)}}{${fmt(sd)}} = ${fmt((a - mu) / sd, 4)}$, $z_2 = \frac{${fmt(b)} - ${fmt(mu)}}{${fmt(sd)}} = ${fmt((b - mu) / sd, 4)}$.`, T`$P = \Phi(z_2) - \Phi(z_1) \approx ${p4(normCdf((b - mu) / sd))} - ${p4(normCdf((a - mu) / sd))}$.`];
        data = { mu, sd, lo: a, hi: b };
      } else if (mode === "outside") {
        const d = roundTo(sd * r.int(5, 50) / 20, 2);
        val = 1 - probIn(mu, sd, mu - d, mu + d);
        q = `Suppose ${what} are normally distributed with mean $${fmt(mu)}$ ${unit} and standard deviation $${fmt(sd)}$ ${unit}. What is the probability that a randomly chosen value differs from the mean by more than $${fmt(d)}$ ${unit}?`;
        steps = [T`$z = \frac{${fmt(d)}}{${fmt(sd)}} = ${fmt(d / sd, 4)}$; we need $P(|Z| > ${fmt(d / sd, 4)})$.`, T`By symmetry this is $2(1 - \Phi(${fmt(d / sd, 4)}))$.`];
        data = { mu, sd, lo: mu - d, hi: mu + d, outside: true };
      } else {
        const x = xAt();
        val = mode === "lt" ? probIn(mu, sd, null, x) : probIn(mu, sd, x, null);
        q = `Suppose ${what} are normally distributed with mean $${fmt(mu)}$ ${unit} and standard deviation $${fmt(sd)}$ ${unit}. What is the probability that a randomly chosen value is ${mode === "lt" ? "less" : "more"} than $${fmt(x)}$ ${unit}?`;
        steps = [T`$z = \frac{${fmt(x)} - ${fmt(mu)}}{${fmt(sd)}} = ${fmt((x - mu) / sd, 4)}$.`, mode === "lt" ? T`$P = \Phi(z)$.` : T`$P = 1 - \Phi(z)$.`];
        data = { mu, sd, lo: mode === "lt" ? null : x, hi: mode === "lt" ? x : null };
      }
    }
    return prob(q + " Give your answer to four decimal places.", rnd(val, 4), ["Convert to a z-score: $z = \\frac{x - \\mu}{\\sigma}$.", "Use $\\Phi(z)$ for the area to the left; subtract from 1 for the area to the right."], [...steps, `$P \\approx ${p4(val)}$.`], data);
  },
};

G["co.invNormal"] = {
  lesson: L(
    T`Sometimes you know the probability and need the cut-off value. That is an **inverse normal** problem: find $z$ with $\Phi(z) = p$, then convert back with $x = \mu + z\sigma$.`,
    T`Useful values: $\Phi(1.2816) \approx 0.90$, $\Phi(1.6449) \approx 0.95$, $\Phi(1.96) \approx 0.975$, $\Phi(2.3263) \approx 0.99$. For an upper-tail area $p$, look up $1 - p$. For the middle $C\%$, each tail holds $\frac{100 - C}{2}\%$.`,
    T`Answers in this skill are accepted if they are within a small rounding margin of the exact value. Universities use inverse normal calculations to set scholarship cut-offs ("top 5%"), and clothing makers use them to choose size ranges.`,
  ),
  gen(r, level) {
    const P = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 0.975, 0.99];
    if (level <= 2) {
      const p = r.pick(P), upper = level === 2;
      const z = normInv(upper ? 1 - p : p);
      return prob(T`Find $z$ such that $P(Z ${upper ? ">" : "<"} z) = ${p}$ for the standard normal $Z$. Round to two decimal places.`, N(roundTo(z, 2), 0.011),
        [upper ? T`An upper-tail area of $${p}$ means $\Phi(z) = ${fmt(1 - p)}$.` : T`You need $\Phi(z) = ${p}$.`, "Search the body of the z-table for the closest probability."], [T`$\Phi(z) = ${fmt(upper ? 1 - p : p)}$ gives $z \approx ${fmt(z, 4)}$.`, `Rounded: $${fmt(roundTo(z, 2))}$.`], { p, upper, mu: 0, sd: 1 });
    }
    const [what, unit, mlo, mhi, sds] = r.pick(NORMCTX);
    const sd = r.pick(sds), mu = Math.round(r.int(mlo, mhi) / sd) * sd || sd * 10;
    const tol = Math.max(0.1, 0.006 * sd);
    const intro = `Suppose ${what} are normally distributed with mean $${fmt(mu)}$ ${unit} and standard deviation $${fmt(sd)}$ ${unit}.`;
    if (level === 5) {
      const C = r.pick([50, 60, 80, 90, 95, 99]);
      const z = normInv(1 - (1 - C / 100) / 2), lo = mu - z * sd, hi = mu + z * sd;
      return prob(`${intro} Find the interval, symmetric about the mean, that contains the middle ${C}% of values. Give (lower, upper), each to one decimal place.`, tup([N(roundTo(lo, 1), tol), N(roundTo(hi, 1), tol)]),
        [`Each tail holds ${fmt((100 - C) / 2)}%.`, T`Find $z$ with $\Phi(z) = ${fmt(1 - (1 - C / 100) / 2)}$, then use $\mu \pm z\sigma$.`], [T`$z \approx ${fmt(z, 4)}$.`, T`$${fmt(mu)} \pm ${fmt(z, 4)}\times ${fmt(sd)}$ gives $(${fmt(roundTo(lo, 1))}, ${fmt(roundTo(hi, 1))})$.`], { mu, sd, C });
    }
    const p = r.pick(P), upper = level === 4;
    const z = normInv(upper ? 1 - p : p), x = mu + z * sd;
    const pct = fmt(p * 100);
    return prob(`${intro} ${upper ? `Find the value that only the top ${pct}% exceed.` : `Find the ${ordinalSuffix(Math.round(p * 1000) / 10)} percentile.`} Round to one decimal place.`, N(roundTo(x, 1), tol),
      [upper ? T`The top $${pct}\%$ means $\Phi(z) = ${fmt(1 - p)}$.` : T`The ${ordinalSuffix(Math.round(p * 1000) / 10)} percentile has $\Phi(z) = ${p}$.`, T`Then $x = \mu + z\sigma$.`], [T`$z \approx ${fmt(z, 4)}$.`, T`$x = ${fmt(mu)} + (${fmt(z, 4)})(${fmt(sd)}) \approx ${fmt(x, 3)}$.`], { mu, sd, p, upper });
  },
};
function ordinalSuffix(n) { const s = fmt(n); if (!Number.isInteger(n)) return s + "th"; const m = n % 100; if (m >= 11 && m <= 13) return s + "th"; return s + (["th", "st", "nd", "rd"][n % 10] || "th"); }

G["co.samplingMean"] = {
  lesson: L(
    T`If you take many random samples of size $n$ and compute each sample mean $\bar{x}$, those means have their own distribution, the **sampling distribution of the mean**. Its centre is $\mu$ and its spread is the **standard error** $\frac{\sigma}{\sqrt{n}}$.`,
    T`**Central limit theorem:** for large enough $n$ (often $n \ge 30$, or any $n$ if the population is normal), $\bar{x}$ is approximately normal. So $P(\bar{x} > c)$ uses $z = \frac{c - \mu}{\sigma/\sqrt{n}}$.`,
    T`For a **total** of $n$ independent values, the mean is $n\mu$ and the standard deviation is $\sigma\sqrt{n}$. For a **sample proportion**, the centre is $p$ and the standard error is $\sqrt{\frac{p(1 - p)}{n}}$. Give probabilities to four decimal places. Airlines use these ideas to judge the chance that the total luggage weight on a flight exceeds a safe limit.`,
  ),
  gen(r, level) {
    const [what, unit, mlo, mhi, sds] = r.pick(NORMCTX.slice(0, 3).concat([NORMCTX[4]]));
    const sd = r.pick(sds), mu = Math.round(r.int(mlo, mhi) / sd) * sd || sd * 10;
    if (level === 1) {
      const n = r.pick([4, 9, 16, 25, 36, 49, 64, 100]);
      const se = F(sd, Math.round(Math.sqrt(n)));
      return prob(`The population of ${what} has standard deviation $${sd}$ ${unit}. What is the standard error of the mean for random samples of size ${n}?`, fracAns(se),
        [T`Standard error $= \frac{\sigma}{\sqrt{n}}$.`, `$\\sqrt{${n}} = ${Math.round(Math.sqrt(n))}$.`], [T`$\frac{${sd}}{\sqrt{${n}}} = \frac{${sd}}{${Math.round(Math.sqrt(n))}} = ${fTex(se)}$ ${unit}.`], { sd, n, mode: "se" });
    }
    if (level === 5) {
      const p = r.pick([0.2, 0.3, 0.4, 0.5, 0.6, 0.7]), n = r.pick([100, 150, 200, 400, 500]);
      const se = Math.sqrt(p * (1 - p) / n), c = roundTo(p + se * r.pick([-1.5, -1, -0.5, 0.5, 1, 1.5, 2]) + 0.0, 2);
      const val = 1 - normCdf((c - p) / se);
      return prob(`In a large town, ${fmt(p * 100)}% of adults cycle to work. In a random sample of ${n} adults, what is the probability that more than ${fmt(c * 100)}% cycle to work? Use the normal approximation and give your answer to four decimal places.`, rnd(val, 4),
        [T`$\hat{p}$ is approximately normal with mean $${p}$ and standard error $\sqrt{\frac{${p}(${fmt(1 - p)})}{${n}}}$.`, T`Find $z$ for $\hat{p} = ${fmt(c)}$, then the upper-tail area.`], [T`$SE = ${fmt(se, 5)}$, $z = \frac{${fmt(c)} - ${p}}{${fmt(se, 5)}} = ${fmt((c - p) / se, 4)}$.`, T`$P = 1 - \Phi(z) \approx ${p4(val)}$.`], { mode: "prop", p, n, c });
    }
    const n = r.pick([16, 25, 30, 36, 40, 49, 50, 64, 100]);
    const se = sd / Math.sqrt(n);
    if (level === 4) {
      const m = n * mu, s = sd * Math.sqrt(n), T0 = Math.round(m + s * r.int(-15, 20) / 10);
      const val = 1 - normCdf((T0 - m) / s);
      return prob(`Individual ${what.replace("the ", "")} have mean $${fmt(mu)}$ ${unit} and standard deviation $${fmt(sd)}$ ${unit}. For ${n} independent values, what is the probability that their total exceeds $${fmt(T0)}$ ${unit}? Give your answer to four decimal places.`, rnd(val, 4),
        [T`The total has mean $n\mu = ${fmt(m)}$ and standard deviation $\sigma\sqrt{n} = ${fmt(s, 4)}$.`, "Standardise and take the upper-tail area."], [T`$z = \frac{${fmt(T0)} - ${fmt(m)}}{${fmt(s, 4)}} = ${fmt((T0 - m) / s, 4)}$.`, T`$P = 1 - \Phi(z) \approx ${p4(val)}$.`], { mode: "total", mu, sd, n, T: T0 });
    }
    const c = roundTo(mu + se * r.int(-25, 25) / 10, 1);
    if (level === 2) {
      const val = 1 - normCdf((c - mu) / se);
      return prob(`${what.charAt(0).toUpperCase() + what.slice(1)} have mean $${fmt(mu)}$ ${unit} and standard deviation $${fmt(sd)}$ ${unit}. For a random sample of ${n}, what is the probability that the sample mean is greater than $${fmt(c)}$ ${unit}? Give your answer to four decimal places.`, rnd(val, 4),
        [T`$\bar{x}$ has mean $${fmt(mu)}$ and standard error $\frac{${fmt(sd)}}{\sqrt{${n}}}$.`, "Standardise with the standard error, not with σ."], [T`$SE = ${fmt(se, 5)}$, $z = \frac{${fmt(c)} - ${fmt(mu)}}{${fmt(se, 5)}} = ${fmt((c - mu) / se, 4)}$.`, T`$P = 1 - \Phi(z) \approx ${p4(val)}$.`], { mode: "gt", mu, sd, n, c });
    }
    let c2 = roundTo(mu + se * r.int(-25, 25) / 10, 1); let lo = Math.min(c, c2), hi = Math.max(c, c2); if (hi - lo < se / 3) hi = roundTo(lo + se, 1);
    const val = normCdf((hi - mu) / se) - normCdf((lo - mu) / se);
    return prob(`${what.charAt(0).toUpperCase() + what.slice(1)} have mean $${fmt(mu)}$ ${unit} and standard deviation $${fmt(sd)}$ ${unit}. For a random sample of ${n}, what is the probability that the sample mean is between $${fmt(lo)}$ and $${fmt(hi)}$ ${unit}? Give your answer to four decimal places.`, rnd(val, 4),
      [T`Use the standard error $\frac{\sigma}{\sqrt{n}}$.`, "Find both z-scores and subtract the cumulative probabilities."], [T`$SE = ${fmt(se, 5)}$; $z_1 = ${fmt((lo - mu) / se, 4)}$, $z_2 = ${fmt((hi - mu) / se, 4)}$.`, T`$P = \Phi(z_2) - \Phi(z_1) \approx ${p4(val)}$.`], { mode: "between", mu, sd, n, lo, hi });
  },
};

const tTable = (df) => {
  const rows = [df - 1, df, df + 1].filter((d) => d >= 1);
  return { type: "table", head: ["df", "90%", "95%", "99%"], rows: rows.map((d) => [String(d), ...[0.9, 0.95, 0.99].map((c) => fmt(roundTo(tCrit(c, d), 3)))]) };
};
function sampleStats(xs) { const n = xs.length, m = sum(xs) / n; const s = Math.sqrt(sum(xs.map((x) => (x - m) ** 2)) / (n - 1)); return { n, m, s }; }
G["co.tInterval"] = {
  lesson: L(
    T`When the population standard deviation is unknown, replace $\sigma$ by the sample standard deviation $s$ and $z^*$ by a **t critical value** $t^*$ with $n - 1$ **degrees of freedom**: $\bar{x} \pm t^*\frac{s}{\sqrt{n}}$.`,
    T`The t-distribution looks like the normal curve but with heavier tails, because $s$ itself varies from sample to sample. With more degrees of freedom it approaches the normal curve, so $t^*$ shrinks toward $1.96$ (for 95%).`,
    T`Read $t^*$ from a table using the row for $df = n - 1$ and the column for the confidence level. If a claimed value of $\mu$ lies outside the interval, the data give evidence against it. Biologists use t-intervals for small samples, such as the mean wingspan of 12 captured bats.`,
  ),
  gen(r, level) {
    const conf = r.pick([90, 95, 99]);
    const ctx = r.pick([["the mean reaction time of drivers", "ms", 200, 320, 15, 40], ["the mean mass of eggs from a farm", "g", 50, 70, 2, 6], ["the mean length of a species of beetle", "mm", 10, 25, 1, 4], ["the mean sleep of students per night", "hours", 6, 9, 0.5, 1.5]]);
    if (level === 4 || level === 5) {
      const n = r.int(5, 8), mu = r.int(ctx[2], ctx[3]), spread = ctx[5];
      const xs = Array.from({ length: n }, () => roundTo(mu + spread * (r() * 2 - 1) * 1.5, ctx[5] < 2 ? 1 : 0));
      const { m, s } = sampleStats(xs);
      const tc = roundTo(tCrit(conf / 100, n - 1), 3), E = tc * s / Math.sqrt(n);
      const lo = m - E, hi = m + E;
      const tbl = tTable(n - 1);
      if (level === 5) {
        let mu0; for (let t = 0; t < 50; t++) { mu0 = roundTo(m + E * r.pick([-2.2, -1.6, -0.6, 0, 0.5, 1.7, 2.4]), ctx[5] < 2 ? 1 : 0); if (Math.abs(Math.abs(mu0 - m) - E) > 0.1 * E) break; }
        const inside = mu0 > lo && mu0 < hi;
        const ch = choiceOf(r, inside ? T`Yes: $${fmt(mu0)}$ lies inside the interval` : T`No: $${fmt(mu0)}$ lies outside the interval`, [inside ? T`No: $${fmt(mu0)}$ lies outside the interval` : T`Yes: $${fmt(mu0)}$ lies inside the interval`, "Cannot tell without the population standard deviation"]);
        return prob(`A random sample gives these values for ${ctx[0].replace("the mean ", "")} (${ctx[1]}): ${xs.map(fmt).join(", ")}. Build a ${conf}% t-interval for ${ctx[0]}. Is a claimed mean of $${fmt(mu0)}$ ${ctx[1]} plausible?`, ch.a,
          ["Find the sample mean and the sample standard deviation $s$ (divide by $n - 1$).", `Use $t^*$ from the table with $df = ${n - 1}$.`],
          [T`$\bar{x} = ${fmt(m, 4)}$, $s = ${fmt(s, 4)}$, $t^* = ${fmt(tc)}$.`, T`Interval: $${fmt(m, 4)} \pm ${fmt(tc)}\cdot\frac{${fmt(s, 4)}}{\sqrt{${n}}}$, i.e. $(${fmt(lo, 3)}, ${fmt(hi, 3)})$.`, inside ? "The claimed value is inside, so it is plausible." : "The claimed value is outside, so it is not plausible at this confidence level."], { xs, conf, mu0, mode: "claim" }, { choices: ch.choices, visual: tbl });
      }
      return prob(`A random sample gives these values for ${ctx[0].replace("the mean ", "")} (${ctx[1]}): ${xs.map(fmt).join(", ")}. Find a ${conf}% confidence interval for ${ctx[0]} using the t-table. Give (lower, upper), each to two decimal places.`, tup([N(roundTo(lo, 2), 0.011), N(roundTo(hi, 2), 0.011)]),
        ["Find the sample mean and the sample standard deviation $s$ (divide by $n - 1$).", `Use $t^*$ from the table with $df = ${n - 1}$.`],
        [T`$\bar{x} = ${fmt(m, 4)}$, $s = ${fmt(s, 4)}$, $t^* = ${fmt(tc)}$.`, T`$E = ${fmt(tc)}\cdot\frac{${fmt(s, 4)}}{\sqrt{${n}}} \approx ${fmt(E, 4)}$.`, T`Interval: $(${fmt(roundTo(lo, 2))}, ${fmt(roundTo(hi, 2))})$.`], { xs, conf, mode: "data" }, { visual: tbl });
    }
    const n = r.int(6, 30), xbar = roundTo(r.int(ctx[2] * 10, ctx[3] * 10) / 10, 1), s = roundTo(r.float(ctx[4], ctx[5]), ctx[5] < 2 ? 2 : 1);
    const tc = roundTo(tCrit(conf / 100, n - 1), 3);
    const E = tc * s / Math.sqrt(n);
    const intro = `A random sample of ${n} gives a sample mean of $${fmt(xbar)}$ ${ctx[1]} and a sample standard deviation of $${fmt(s)}$ ${ctx[1]} for ${ctx[0]}.`;
    if (level === 1) {
      return prob(`${intro} For a ${conf}% interval, $t^* = ${fmt(tc)}$. Find the margin of error. Round to two decimal places.`, N(roundTo(E, 2), 0.011),
        [T`$E = t^*\frac{s}{\sqrt{n}}$.`, `Here $n = ${n}$.`], [T`$E = ${fmt(tc)}\times\frac{${fmt(s)}}{\sqrt{${n}}} \approx ${fmt(E, 4)}$.`], { n, s, tc, mode: "E" });
    }
    if (level === 2) {
      return prob(`${intro} Use the table to find the critical value $t^*$ for a ${conf}% confidence interval.`, N(tc, 0.0005),
        [`Degrees of freedom: $n - 1 = ${n - 1}$.`, `Read the row $df = ${n - 1}$ and the ${conf}% column.`], [T`$df = ${n - 1}$, so $t^* = ${fmt(tc)}$.`], { n, conf, mode: "tstar" }, { visual: tTable(n - 1) });
    }
    const lo = xbar - E, hi = xbar + E;
    return prob(`${intro} Using the table, find the ${conf}% confidence interval for the population mean. Give (lower, upper), each to two decimal places.`, tup([N(roundTo(lo, 2), 0.011), N(roundTo(hi, 2), 0.011)]),
      [`$df = ${n - 1}$; read $t^*$ from the table.`, T`Interval: $\bar{x} \pm t^*\frac{s}{\sqrt{n}}$.`], [T`$t^* = ${fmt(tc)}$, $E = ${fmt(tc)}\times\frac{${fmt(s)}}{\sqrt{${n}}} \approx ${fmt(E, 4)}$.`, T`$(${fmt(roundTo(lo, 2))}, ${fmt(roundTo(hi, 2))})$.`], { n, xbar, s, conf, mode: "ci" }, { visual: tTable(n - 1) });
  },
};

G["co.propTest"] = {
  lesson: L(
    T`To test a claim about a population proportion, $H_0: p = p_0$, compare the sample proportion $\hat{p} = \frac{x}{n}$ with $p_0$ using the **one-proportion z statistic** $z = \dfrac{\hat{p} - p_0}{\sqrt{p_0(1 - p_0)/n}}$.`,
    T`Notice the standard error uses $p_0$ (the claimed value), not $\hat{p}$, because the test asks what would happen if $H_0$ were true.`,
    T`The **p-value** is the tail area beyond $z$: $1 - \Phi(z)$ for $H_a: p > p_0$, $\Phi(z)$ for $H_a: p < p_0$, and $2(1 - \Phi(|z|))$ for $H_a: p \ne p_0$. Reject $H_0$ when the p-value is below the significance level $\alpha$. In this skill, round $z$ to two decimal places before finding p-values. Quality-control engineers and election pollsters run this test constantly.`,
  ),
  gen(r, level) {
    const ctx = r.pick([["of customers prefer the new recipe", "customers"], ["of seeds germinate", "seeds"], ["of emails are spam", "emails"], ["of voters support the proposal", "voters"], ["of parts are defective", "parts"]]);
    const p0 = r.pick([0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.75]), n = r.pick([100, 200, 250, 400, 500, 800]);
    const se = Math.sqrt(p0 * (1 - p0) / n);
    let x; for (let t = 0; t < 50; t++) { x = Math.round(n * (p0 + se * r.int(-28, 28) / 10)); if (x !== Math.round(n * p0) && x > 0 && x < n) break; }
    const ph = x / n, z = (ph - p0) / se, z2 = roundTo(z, 2);
    const claim = `A company claims that ${fmt(p0 * 100)}% ${ctx[0]}. In a random sample of ${n} ${ctx[1]}, ${x} fit that description.`;
    const zSteps = [T`$\hat{p} = \frac{${x}}{${n}} = ${fmt(ph)}$.`, T`$SE = \sqrt{\frac{${p0}(${fmt(1 - p0)})}{${n}}} \approx ${fmt(se, 5)}$.`, T`$z = \frac{${fmt(ph)} - ${p0}}{${fmt(se, 5)}} \approx ${fmt(z, 4)}$, which rounds to $${fmt(z2)}$.`];
    if (level === 1) return prob(`${claim} Under $H_0: p = ${p0}$, what is the standard error of $\\hat{p}$? Give four decimal places.`, rnd(se, 4), ["Use $\\sqrt{p_0(1 - p_0)/n}$ with the claimed value.", "Do not use the sample proportion here."], zSteps.slice(1, 2), { p0, n, x, mode: "se" });
    if (level === 2) return prob(`${claim} Test $H_0: p = ${p0}$. Find the z statistic, rounded to two decimal places.`, N(z2, 0.011), ["Compute $\\hat{p}$ and the standard error under $H_0$.", "$z = \\frac{\\hat{p} - p_0}{SE}$."], zSteps, { p0, n, x, mode: "z" });
    const side = ph > p0 ? ">" : "<";
    const p1 = side === ">" ? 1 - normCdf(z2) : normCdf(z2), p2 = 2 * (1 - normCdf(Math.abs(z2)));
    if (level === 3) return prob(`${claim} Test $H_0: p = ${p0}$ against $H_a: p ${side} ${p0}$. Find the p-value (use $z$ rounded to two decimal places). Give four decimal places.`, rnd(p1, 4),
      ["Find z first.", side === ">" ? "The p-value is the area to the right of z." : "The p-value is the area to the left of z."], [...zSteps, T`p-value $= ${side === ">" ? `1 - \\Phi(${fmt(z2)})` : `\\Phi(${fmt(z2)})`} \approx ${p4(p1)}$.`], { p0, n, x, side, mode: "p1" });
    if (level === 4) return prob(`${claim} Test $H_0: p = ${p0}$ against $H_a: p \\ne ${p0}$. Find the p-value (use $z$ rounded to two decimal places). Give four decimal places.`, rnd(p2, 4),
      ["Find z first.", "Two-sided: double the tail area beyond |z|."], [...zSteps, T`p-value $= 2(1 - \Phi(${fmt(Math.abs(z2))})) \approx ${p4(p2)}$.`], { p0, n, x, mode: "p2" });
    let alpha = r.pick([0.01, 0.05, 0.1]);
    for (const a of [alpha, 0.05, 0.1, 0.01]) if (Math.abs(p2 - a) > 0.005) { alpha = a; break; }
    const rej = p2 < alpha;
    const ch = choiceOf(r, rej ? T`Reject $H_0$: the p-value is less than $\alpha$` : T`Fail to reject $H_0$: the p-value is not less than $\alpha$`, [rej ? T`Fail to reject $H_0$: the p-value is not less than $\alpha$` : T`Reject $H_0$: the p-value is less than $\alpha$`, T`Accept $H_0$: it has been proven true`, T`Reject $H_a$: it has been proven false`]);
    return prob(`${claim} Test $H_0: p = ${p0}$ against $H_a: p \\ne ${p0}$ at significance level $\\alpha = ${alpha}$. What is the decision?`, ch.a,
      ["Compute z and the two-sided p-value.", "Compare the p-value with α."], [...zSteps, T`p-value $\approx ${p4(p2)}$, which is ${rej ? "less" : "not less"} than $${alpha}$.`], { p0, n, x, alpha, rej, mode: "decide" }, { choices: ch.choices });
  },
};

const PROPS = [[0.5, 0.3, 0.2], [0.25, 0.25, 0.5], [0.4, 0.35, 0.25], [0.1, 0.2, 0.3, 0.4], [0.6, 0.3, 0.1], [0.45, 0.35, 0.2], [0.3, 0.3, 0.2, 0.2], [0.4, 0.3, 0.2, 0.1], [0.2, 0.2, 0.2, 0.2, 0.2]];
const CHICTX = [["A die maker", "faces", ["1", "2", "3", "4", "5", "6"]], ["A bakery", "flavours", ["plain", "seeded", "rye", "spelt", "oat"]], ["A survey of commuters", "transport modes", ["car", "bus", "bike", "walk", "train"]], ["A seed supplier", "flower colours", ["red", "white", "yellow", "pink", "blue"]]];
G["co.chiSquare"] = {
  lesson: L(
    T`A **chi-square goodness-of-fit test** checks whether observed counts match the proportions a model predicts. First compute the **expected count** for each category: $E = n \times p$.`,
    T`The test statistic adds up the scaled squared gaps: $\chi^2 = \displaystyle\sum\frac{(O - E)^2}{E}$. A big value means the data fit the model badly.`,
    T`With $k$ categories there are $k - 1$ **degrees of freedom**. Reject the model at $\alpha = 0.05$ when $\chi^2$ exceeds the critical value: $3.841$ (1 df), $5.991$ (2), $7.815$ (3), $9.488$ (4), $11.070$ (5). Geneticists use this test to check whether offspring follow predicted ratios like 9:3:3:1.`,
  ),
  gen(r, level) {
    const [who, what, labels0] = r.pick(CHICTX);
    let props = level === 3 ? null : r.pick(PROPS);
    let k = props ? props.length : r.int(3, 5);
    if (!props) props = Array(k).fill(1 / k);
    if (labels0.length < k) { props = [0.25, 0.25, 0.5]; k = 3; }
    const labels = labels0.slice(0, k);
    const unitN = props.every((p) => Math.abs(p * 20 - Math.round(p * 20)) < 1e-9) ? 20 : k === 3 && level === 3 ? 3 : k;
    const n = (props.every((p) => Math.abs(p * 20 - Math.round(p * 20)) < 1e-9) ? 20 : k) * r.int(5, 15);
    const E = props.map((p) => Math.round(p * n));
    const O = E.map((e) => Math.max(0, e + r.int(-Math.ceil(e / 3), Math.ceil(e / 3))));
    // fix the total by nudging categories one count at a time (keeps every count close to its expected value)
    for (let diff = n - sum(O), i = 0; diff !== 0; i = (i + 1) % k) { if (diff > 0) { O[i]++; diff--; } else if (O[i] > 0) { O[i]--; diff++; } }
    const chi = sum(O.map((o, i) => (o - E[i]) ** 2 / E[i]));
    const tbl = { type: "table", head: ["", ...labels], rows: [["Observed", ...O.map(String)], ["Model proportion", ...props.map((p) => fmt(p))]] };
    const intro = `${who} records ${n} observations of ${what}. The model says the proportions should be as shown.`;
    void unitN;
    if (level === 1) {
      const i = r.int(0, k - 1);
      return prob(`${intro} What is the expected count for "${labels[i]}"?`, N(E[i]), ["Expected count $= n \\times p$.", `Use $n = ${n}$.`], [T`$E = ${n}\times ${fmt(props[i])} = ${E[i]}$.`], { n, props, O, mode: "E", i }, { visual: tbl });
    }
    if (level === 2) {
      const i = r.int(0, k - 1); const c = (O[i] - E[i]) ** 2 / E[i];
      return prob(`${intro} Find the contribution $\\frac{(O - E)^2}{E}$ of the category "${labels[i]}" to the chi-square statistic. Round to two decimal places.`, N(roundTo(c, 2), 0.011),
        ["Find the expected count first.", "Square the difference and divide by the expected count."], [T`$E = ${n}\times ${fmt(props[i])} = ${E[i]}$.`, T`$\frac{(${O[i]} - ${E[i]})^2}{${E[i]}} = ${fmt(c, 4)}$.`], { n, props, O, mode: "part", i }, { visual: tbl });
    }
    const st = [T`Expected counts: ${E.join(", ")}.`, T`$\chi^2 = ${O.map((o, i) => `\\frac{(${o} - ${E[i]})^2}{${E[i]}}`).join(" + ")} \approx ${fmt(chi, 4)}$.`];
    if (level <= 4) {
      return prob(`${intro} Compute the chi-square statistic $\\chi^2 = \\sum\\frac{(O - E)^2}{E}$. Round to two decimal places.`, N(roundTo(chi, 2), 0.011), ["Expected count for each category: $n \\times p$.", "Add the contributions of every category."], st, { n, props, O, mode: "chi" }, { visual: tbl });
    }
    const crit = CHI05[k - 1];
    const rej = chi > crit;
    const ch = choiceOf(r, rej ? T`Reject the model: $\chi^2 > ${fmt(crit)}$` : T`Do not reject the model: $\chi^2 \le ${fmt(crit)}$`, [rej ? T`Do not reject the model: $\chi^2 \le ${fmt(crit)}$` : T`Reject the model: $\chi^2 > ${fmt(crit)}$`, T`The model is proven correct`, T`The test needs equal proportions`]);
    return prob(`${intro} At $\\alpha = 0.05$ (critical value $${fmt(crit)}$ for ${k - 1} degrees of freedom), what is the conclusion of the goodness-of-fit test?`, ch.a, ["Compute $\\chi^2$.", "Compare it with the critical value."], [...st, rej ? "The statistic exceeds the critical value: reject the model." : "The statistic does not exceed the critical value: no evidence against the model."], { n, props, O, mode: "decide", rej }, { choices: ch.choices, visual: tbl });
  },
};

function corr(pts) {
  const n = pts.length, mx = sum(pts.map((p) => p[0])) / n, my = sum(pts.map((p) => p[1])) / n;
  const sxy = sum(pts.map((p) => (p[0] - mx) * (p[1] - my))), sxx = sum(pts.map((p) => (p[0] - mx) ** 2)), syy = sum(pts.map((p) => (p[1] - my) ** 2));
  return { r: sxy / Math.sqrt(sxx * syy), b: sxy / sxx, a: my - (sxy / sxx) * mx, mx, my, sxy, sxx, syy };
}
function makePts(r, n, noise) {
  for (let t = 0; t < 100; t++) {
    const xs = r.sample(range(1, 12), n).sort((a, b) => a - b), m = r.nz(-3, 3), b = r.int(0, 20);
    const pts = xs.map((x) => [x, m * x + b + r.int(-noise, noise)]);
    const c = corr(pts);
    if (Number.isFinite(c.r) && Math.abs(c.r) < 0.9995 && Math.abs(c.r) > 0.05) return pts;
  }
  return [[1, 2], [2, 3], [3, 5], [4, 4], [5, 7]];
}
G["co.correlation"] = {
  lesson: L(
    T`The **correlation coefficient** $r$ measures the strength and direction of a *linear* relationship, on a scale from $-1$ to $1$. Values near $\pm 1$ mean the points hug a line; values near $0$ mean no linear pattern.`,
    T`$r = \dfrac{\sum(x - \bar{x})(y - \bar{y})}{\sqrt{\sum(x - \bar{x})^2\sum(y - \bar{y})^2}}$. A table with columns for the deviations, their products and their squares keeps the work organised.`,
    T`$r^2$, the **coefficient of determination**, is the fraction of the variation in $y$ explained by the regression line. Remember that correlation is not causation: ice-cream sales and sunburn are correlated because both rise in summer. Give $r$ and $r^2$ to three decimal places.`,
  ),
  gen(r, level) {
    const n = [5, 5, 6, 7, 6][level - 1], noise = [2, 3, 4, 5, 4][level - 1];
    const pts = makePts(r, n, noise);
    const c = corr(pts);
    const ask = level === 5 ? "r2" : "r";
    const val = ask === "r" ? c.r : c.r * c.r;
    return prob(`Find ${ask === "r" ? "the correlation coefficient $r$" : "the coefficient of determination $r^2$"} for the data below. Round to three decimal places.`, N(roundTo(val, 3), 0.0011),
      ["Find $\\bar{x}$ and $\\bar{y}$, then the deviations from them.", T`$r = \frac{S_{xy}}{\sqrt{S_{xx}S_{yy}}}$${ask === "r2" ? ", then square it." : "."}`],
      [T`$\bar{x} = ${fmt(c.mx, 4)}$, $\bar{y} = ${fmt(c.my, 4)}$.`, T`$S_{xy} = ${fmt(c.sxy, 4)}$, $S_{xx} = ${fmt(c.sxx, 4)}$, $S_{yy} = ${fmt(c.syy, 4)}$.`, T`$r = \frac{${fmt(c.sxy, 4)}}{\sqrt{${fmt(c.sxx, 4)}\times ${fmt(c.syy, 4)}}} \approx ${fmt(c.r, 4)}$${ask === "r2" ? `, so $r^2 \\approx ${fmt(val, 4)}$` : ""}.`], { pts, ask },
      { visual: level <= 2 ? { type: "scatter", points: pts } : { type: "table", head: ["$x$", ...pts.map((p) => String(p[0]))], rows: [["$y$", ...pts.map((p) => String(p[1]))]] } });
  },
};

const dec1 = (r, lo, hi) => F(r.int(lo * 10, hi * 10), 10);
G["co.residuals"] = {
  lesson: L(
    T`A **residual** is the vertical gap between a data point and a fitted line: residual $= y - \hat{y}$ (observed minus predicted). Positive residuals lie above the line; negative ones below.`,
    T`For the least-squares line, the residuals always **add up to zero**, and the line passes through $(\bar{x}, \bar{y})$. The least-squares line is exactly the line that makes the **sum of squared residuals** (SSE) as small as possible.`,
    T`Plotting residuals against $x$ reveals whether a straight line is the right model: a random scatter is good; a curved pattern means a curve would fit better. Estate agents use residuals to spot houses priced well above or below what their size predicts.`,
  ),
  gen(r, level) {
    if (level <= 2) {
      const a = dec1(r, -5, 20), b = dec1(r, -3, 3), x = r.int(1, 15);
      const yhat = fAdd(a, fMul(b, F(x))), y = fAdd(yhat, dec1(r, -6, 6));
      const res = fSub(y, yhat);
      const lineT = T`\hat{y} = ${fmt(fVal(a))} ${fVal(b) < 0 ? "-" : "+"} ${fmt(Math.abs(fVal(b)))}x`;
      const ctx = level === 2 ? `A study of study hours ($x$) and quiz scores ($y$) fitted $${lineT}$. A student who studied ${x} hours scored ${fmt(fVal(y))}.` : `The line $${lineT}$ is fitted to some data. One data point is $(${x}, ${fmt(fVal(y))})$.`;
      return prob(`${ctx} What is the residual for this point?`, fracAns(res), ["Residual = observed minus predicted.", `Predict first: substitute $x = ${x}$.`], [T`$\hat{y} = ${fmt(fVal(a))} + (${fmt(fVal(b))})(${x}) = ${fmt(fVal(yhat))}$.`, T`Residual $= ${fmt(fVal(y))} - ${fmt(fVal(yhat))} = ${fmt(fVal(res))}$.`], { a: fVal(a), b: fVal(b), x, y: fVal(y), mode: "one" });
    }
    const pts = makePts(r, level === 3 ? 5 : 6, 4);
    const c = corr(pts);
    const tbl = { type: "table", head: ["$x$", ...pts.map((p) => String(p[0]))], rows: [["$y$", ...pts.map((p) => String(p[1]))]] };
    if (level === 3) {
      const i = r.int(0, pts.length - 1); const res = pts[i][1] - (c.a + c.b * pts[i][0]);
      return prob(`Find the least-squares regression line for the data, then the residual of the point $(${pts[i][0]}, ${pts[i][1]})$. Round to two decimal places.`, N(roundTo(res, 2), 0.011),
        [T`Slope $b = \frac{S_{xy}}{S_{xx}}$, intercept $a = \bar{y} - b\bar{x}$.`, "Residual = observed y minus predicted y."], [T`$b = ${fmt(c.b, 4)}$, $a = ${fmt(c.a, 4)}$.`, T`$\hat{y}(${pts[i][0]}) = ${fmt(c.a + c.b * pts[i][0], 4)}$, so the residual is $${pts[i][1]} - ${fmt(c.a + c.b * pts[i][0], 4)} \approx ${fmt(res, 3)}$.`], { pts, i, mode: "lsrl" }, { visual: tbl });
    }
    if (level === 4) {
      const n = r.int(5, 7); const resid = Array.from({ length: n - 1 }, () => dec1(r, -4, 4));
      const last = fNeg(fSum(resid));
      return prob(`A least-squares line was fitted to ${n} points. The residuals of the first ${n - 1} points are ${resid.map((x) => fmt(fVal(x))).join(", ")}. What is the residual of the last point?`, fracAns(last),
        ["Residuals from a least-squares line always add up to zero.", "So the last residual is minus the sum of the others."], [T`Sum of the given residuals: $${fmt(fVal(fSum(resid)))}$.`, T`Last residual $= ${fmt(fVal(last))}$.`], { resid: resid.map(fVal), mode: "sum0" });
    }
    const a = F(Math.round(c.a * 10) + r.int(-5, 5), 10), b = F(Math.round(c.b * 10) + r.int(-2, 2), 10);
    const sse = fSum(pts.map(([x, y]) => { const e = fSub(F(y), fAdd(a, fMul(b, F(x)))); return fMul(e, e); }));
    const lineT = T`\hat{y} = ${fmt(fVal(a))} ${fVal(b) < 0 ? "-" : "+"} ${fmt(Math.abs(fVal(b)))}x`;
    return prob(`For the data below and the line $${lineT}$, compute the sum of squared residuals (SSE).`, fracAns(sse), ["Find each residual $y - \\hat{y}$.", "Square each residual and add."],
      [T`Residuals: ${pts.map(([x, y]) => fmt(fVal(fSub(F(y), fAdd(a, fMul(b, F(x))))))).join(", ")}.`, T`SSE $= ${fmt(fVal(sse))}$.`], { pts, a: fVal(a), b: fVal(b), mode: "sse" }, { visual: tbl });
  },
};

const poisP = (lam, k) => Math.exp(-lam + k * Math.log(lam) - lgamma(k + 1));
G["co.poisson"] = {
  lesson: L(
    T`The **Poisson distribution** counts how many times a rare, independent event happens in a fixed interval of time or space, when the average rate is $\lambda$: $P(X = k) = \dfrac{e^{-\lambda}\lambda^{k}}{k!}$ for $k = 0, 1, 2, \ldots$`,
    T`Its mean and variance are both $\lambda$. For "at most" add up terms; for "at least $k$" use the complement: $P(X \ge k) = 1 - P(X \le k - 1)$.`,
    T`If the rate is given per hour and you need a different interval, scale it: 3 per hour means $\lambda = 6$ for two hours. Call centres, hospitals and website servers use Poisson models to plan staffing for random arrivals. Give probabilities to four decimal places.`,
  ),
  gen(r, level) {
    const C = r.pick([
      { ev: "Calls arrive at a help desk", one: "call", many: "calls", unit: "minute", units: "minutes" }, { ev: "Meteors are seen in a clear sky", one: "meteor", many: "meteors", unit: "hour", units: "hours" },
      { ev: "Typos appear in a long report", one: "typo", many: "typos", unit: "page", units: "pages" }, { ev: "Customers arrive at a cafe", one: "customer", many: "customers", unit: "five-minute period", units: "five-minute periods" },
      { ev: "Goals are scored in a league", one: "goal", many: "goals", unit: "match", units: "matches" },
    ]);
    const base = r.pick([0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5]);
    const m = level === 5 ? r.pick([2, 3, 4]) : 1;
    const lam = roundTo(base * m, 2);
    const k = level === 1 ? 0 : r.int(1, Math.min(6, Math.ceil(lam * 2)));
    const cum = (kk) => sum(range(0, kk).map((j) => poisP(lam, j)));
    let val, ask;
    if (level <= 2 || level === 5) { val = poisP(lam, k); ask = `exactly ${k}`; }
    else if (level === 3) { val = cum(k); ask = `at most ${k}`; }
    else { val = 1 - cum(k - 1); ask = `at least ${k}`; }
    const noun = (x) => (x === 1 ? C.one : C.many);
    const q = `${C.ev} at random, at an average rate of ${fmt(base)} per ${C.unit}. What is the probability of ${ask} ${noun(k)} in ${m === 1 ? `one ${C.unit}` : `${m} ${C.units}`}? Give four decimal places.`;
    const per = String(m);
    const terms = level === 3 ? range(0, k) : level === 4 ? range(0, k - 1) : [k];
    return prob(q, rnd(val, 4), [level === 5 ? "Scale the rate to the new interval first." : "Use $P(X = k) = \\frac{e^{-\\lambda}\\lambda^k}{k!}$.", level === 4 ? "Use the complement: $1 - P(X \\le k - 1)$." : level === 3 ? "Add the terms for $k = 0$ up to the limit." : `Here $\\lambda = ${lam}$.`],
      [...(level === 5 ? [T`$\lambda = ${base}\times ${per.split(" ")[0]} = ${lam}$.`] : []), T`${terms.map((j) => `$P(X = ${j}) = \\frac{e^{-${lam}}${lam}^{${j}}}{${j}!} \\approx ${fmt(poisP(lam, j), 5)}$`).join("; ")}.`, T`${level === 4 ? `$1 - ${fmt(cum(k - 1), 5)}$` : "Total"} $\approx ${p4(val)}$.`], { lam, k, mode: level === 3 ? "le" : level === 4 ? "ge" : "eq" });
  },
};

G["co.rvVariance"] = {
  lesson: L(
    T`For a discrete random variable with values $x_i$ and probabilities $p_i$: the **expected value** is $E(X) = \mu = \sum x_ip_i$, and the **variance** is $\text{Var}(X) = \sum (x_i - \mu)^2p_i = E(X^2) - \mu^2$. The **standard deviation** is $\sqrt{\text{Var}(X)}$.`,
    T`Linear changes: $E(aX + b) = aE(X) + b$ and $\text{Var}(aX + b) = a^2\,\text{Var}(X)$; adding a constant shifts the distribution but does not spread it.`,
    T`For a **binomial** variable ($n$ trials, success probability $p$): $E(X) = np$ and $\text{Var}(X) = np(1 - p)$. Insurers price policies from expected payouts and use the variance to measure their risk.`,
  ),
  gen(r, level) {
    if (level === 4) {
      const n = r.int(10, 200), p = r.pick([F(1, 2), F(1, 4), F(1, 5), F(3, 10), F(2, 5), F(1, 10), F(3, 4)]);
      const askVar = r.chance(0.7);
      const val = askVar ? fMul(fMul(F(n), p), fSub(F(1), p)) : fMul(F(n), p);
      return prob(`A basketball player makes each free throw with probability $${fmt(fVal(p))}$, independently. In ${n} attempts, let $X$ be the number made. Find ${askVar ? "$\\text{Var}(X)$" : "$E(X)$"}.`, fracAns(val),
        ["X is binomial.", askVar ? "$\\text{Var}(X) = np(1 - p)$." : "$E(X) = np$."], [askVar ? T`$\text{Var}(X) = ${n}(${fmt(fVal(p))})(${fmt(1 - fVal(p))}) = ${fmt(fVal(val))}$.` : T`$E(X) = ${n}\times ${fmt(fVal(p))} = ${fmt(fVal(val))}$.`], { n, p: fVal(p), askVar, mode: "binom" });
    }
    const k = r.int(3, level >= 3 ? 5 : 4);
    const xs = r.sample(range(level >= 3 ? -3 : 0, 10), k).sort((a, b) => a - b);
    let ps; for (let t = 0; t < 100; t++) { const cuts = r.sample(range(1, 9), k - 1).sort((a, b) => a - b); ps = [...cuts, 10].map((c, i, arr) => c - (i ? arr[i - 1] : 0)); if (ps.every((p) => p > 0)) break; }
    const P = ps.map((p) => F(p, 10));
    const mu = fSum(xs.map((x, i) => fMul(F(x), P[i])));
    const ex2 = fSum(xs.map((x, i) => fMul(F(x * x), P[i])));
    const vr = fSub(ex2, fMul(mu, mu));
    const tbl = { type: "table", head: ["$x$", ...xs.map(String)], rows: [["$P(X = x)$", ...P.map((p) => fmt(fVal(p)))]] };
    const st = [T`$E(X) = ${xs.map((x, i) => `${par(x)}(${fmt(fVal(P[i]))})`).join(" + ")} = ${fmt(fVal(mu))}$.`];
    const st2 = [...st, T`$E(X^2) = ${fmt(fVal(ex2))}$, so $\text{Var}(X) = ${fmt(fVal(ex2))} - ${par(F(Math.round(fVal(mu) * 1e6), 1e6))}^2 = ${fmt(fVal(vr))}$.`];
    if (level === 1) return prob("The random variable $X$ has the distribution shown. Find $E(X)$.", fracAns(mu), ["Multiply each value by its probability.", "Add the products."], st, { xs, ps: P.map(fVal), mode: "E" }, { visual: tbl });
    if (level === 2) return prob("The random variable $X$ has the distribution shown. Find $\\text{Var}(X)$.", fracAns(vr), ["Find $E(X)$ first.", "$\\text{Var}(X) = E(X^2) - [E(X)]^2$."], st2, { xs, ps: P.map(fVal), mode: "V" }, { visual: tbl });
    if (level === 3) return prob("The random variable $X$ has the distribution shown. Find its standard deviation. Round to two decimal places.", N(roundTo(Math.sqrt(fVal(vr)), 2), 0.011), ["Find the variance first.", "Take the square root."], [...st2, T`$\sigma = \sqrt{${fmt(fVal(vr))}} \approx ${fmt(Math.sqrt(fVal(vr)), 4)}$.`], { xs, ps: P.map(fVal), mode: "SD" }, { visual: tbl });
    const a = r.pick([-3, -2, 2, 3, 4, 5]), b = r.int(-10, 10);
    const val = fMul(F(a * a), vr);
    return prob(`The random variable $X$ has the distribution shown, and $Y = ${a}X ${b < 0 ? "-" : "+"} ${Math.abs(b)}$. Find $\\text{Var}(Y)$.`, fracAns(val), ["Find $\\text{Var}(X)$ first.", "$\\text{Var}(aX + b) = a^2\\,\\text{Var}(X)$: the constant b has no effect."], [...st2, T`$\text{Var}(Y) = ${par(a)}^2\times ${fmt(fVal(vr))} = ${fmt(fVal(val))}$.`], { xs, ps: P.map(fVal), a, b, mode: "lin" }, { visual: tbl });
  },
};

/* ======================================================= DISCRETE MATHS */

const NAMES = ["Ava", "Ben", "Cai", "Dee", "Eli", "Fay", "Gus", "Hal", "Ivy"];
function multisetPerms(word) { const c = {}; for (const ch of word) c[ch] = (c[ch] || 0) + 1; let v = factorial(word.length); for (const k in c) v /= factorial(c[k]); return { v, c }; }
const WORDS = ["LEVEL", "ARRAY", "BANANA", "PEPPER", "LETTER", "COOKIE", "ALPACA", "SUCCESS", "BALLOON", "COFFEE", "TATTOO", "PIZZAZZ"];
G["co.countRestrict"] = {
  lesson: L(
    T`Counting with restrictions usually starts from a basic count and then adjusts. To keep two items **together**, glue them into one block: arrange the blocks, then multiply by the ways to order inside the block, e.g. $2\cdot(n - 1)!$ for two people among $n$.`,
    T`To keep two items **apart**, count everything and subtract the arrangements where they are together: $n! - 2(n - 1)!$. "At least one" is usually easiest by the complement too: all choices minus the choices with none.`,
    T`Around a **circle**, rotations count as the same seating, so fix one person and arrange the rest: $(n - 1)!$. For a word with repeated letters, divide by the factorial of each repeat count: $\frac{n!}{a!\,b!\cdots}$, because swapping identical letters makes no new word.`,
    T`Event planners, timetable makers and password-policy designers do exactly these counts.`,
  ),
  gen(r, level) {
    if (level === 1 || level === 2) {
      const n = r.int(level === 1 ? 4 : 5, level === 1 ? 6 : 7), [a, b] = r.sample(NAMES.slice(0, n), 2);
      const tog = 2 * factorial(n - 1);
      if (level === 1) return prob(`${n} friends (${NAMES.slice(0, n).join(", ")}) line up for a photo. In how many orders can they stand if ${a} and ${b} must stand next to each other?`, N(tog),
        [`Glue ${a} and ${b} into one block.`, "Arrange the blocks, then order the two people inside the block."], [T`There are $${n - 1}$ blocks: $${n - 1}! = ${factorial(n - 1)}$ orders.`, T`Inside the block: $2$ orders. Total $2\times ${factorial(n - 1)} = ${tog}$.`], { kind: "together", n });
      const v = factorial(n) - tog;
      return prob(`${n} friends (${NAMES.slice(0, n).join(", ")}) line up for a photo. In how many orders can they stand if ${a} and ${b} must NOT stand next to each other?`, N(v),
        ["Count all orders, then subtract those where the two are together.", T`Together: $2\cdot(n - 1)!$.`], [T`All orders: $${n}! = ${factorial(n)}$.`, T`Together: $2\times ${n - 1}! = ${tog}$.`, T`Apart: $${factorial(n)} - ${tog} = ${v}$.`], { kind: "apart", n });
    }
    if (level === 3) {
      const m = r.int(3, 7), w = r.int(2, 6), k = r.int(2, Math.min(5, m + w - 1));
      const v = nCr(m + w, k) - nCr(m, k);
      return prob(`A club has ${m} seniors and ${w} juniors. How many ${k}-person committees include at least one junior?`, N(v),
        ["Use the complement: all committees minus committees with no juniors.", "Committees with no juniors use seniors only."], [T`All: $\binom{${m + w}}{${k}} = ${nCr(m + w, k)}$.`, T`No juniors: $\binom{${m}}{${k}} = ${nCr(m, k)}$.`, T`At least one junior: $${nCr(m + w, k)} - ${nCr(m, k)} = ${v}$.`], { kind: "atleast", m, w, k });
    }
    if (level === 4) {
      const n = r.int(5, 8);
      if (r.chance(0.5)) {
        const v = factorial(n - 1);
        return prob(`In how many different ways can ${n} people sit around a round table, if two seatings that differ only by a rotation count as the same?`, N(v), ["Fix one person's seat to remove rotations.", "Arrange the others in order around the table."], [T`Fix one person; the remaining $${n - 1}$ can be arranged in $${n - 1}! = ${v}$ ways.`], { kind: "circle", n });
      }
      const v = 2 * factorial(n - 2);
      return prob(`${n} people sit around a round table (rotations count as the same seating). In how many seatings do two particular people sit side by side?`, N(v),
        ["Glue the pair into one block, giving $n - 1$ units around the table.", "Circular arrangements of $u$ units: $(u - 1)!$; then order inside the block."], [T`$${n - 1}$ units around a circle: $${n - 2}! = ${factorial(n - 2)}$.`, T`Times $2$ for the order inside the pair: $${v}$.`], { kind: "circlePair", n });
    }
    const word = r.pick(WORDS); const { v, c } = multisetPerms(word);
    const reps = Object.entries(c).filter(([, k]) => k > 1);
    return prob(`How many distinct arrangements of the letters of the word ${word} are there?`, N(v),
      ["Count the letters and how often each repeats.", T`Use $\frac{n!}{a!\,b!\cdots}$ for the repeated letters.`], [T`${word.length} letters; repeats: ${reps.map(([ch, k]) => `${ch} appears ${k} times`).join(", ")}.`, T`$\frac{${word.length}!}{${reps.map(([, k]) => `${k}!`).join("\\,")}} = ${v}$.`], { kind: "word", word });
  },
};

G["co.inclExcl"] = {
  lesson: L(
    T`The **inclusion-exclusion principle** counts a union without double-counting: $|A \cup B| = |A| + |B| - |A \cap B|$. For three sets, add the singles, subtract the pairs, and add back the triple: $|A \cup B \cup C| = \sum|A| - \sum|A \cap B| + |A \cap B \cap C|$.`,
    T`A classic use is divisibility. Among $1, 2, \ldots, N$ there are $\lfloor N/d \rfloor$ multiples of $d$, and the numbers divisible by both $a$ and $b$ are the multiples of $\operatorname{lcm}(a, b)$.`,
    T`To count numbers divisible by **none** of the divisors, subtract the union from $N$. Database engineers use the same logic to estimate the size of combined search results.`,
  ),
  gen(r, level) {
    const pool = level <= 2 ? [2, 3, 4, 5, 6, 7] : [2, 3, 4, 5, 6, 7, 9, 10, 11];
    const k = level <= 2 ? 2 : 3;
    let divs; for (let t = 0; t < 50; t++) { divs = r.sample(pool, k).sort((a, b) => a - b); if (divs.every((d, i) => divs.every((e, j) => i === j || e % d !== 0))) break; }
    const N0 = level === 1 ? r.int(30, 100) : level === 2 ? r.int(100, 500) : r.int(100, 2000);
    const none = level === 2 || level === 5;
    const subsets = [];
    for (let m = 1; m < 1 << k; m++) { const s = divs.filter((_, i) => m & (1 << i)); subsets.push(s); }
    const cnt = (s) => Math.floor(N0 / s.reduce((a, b) => lcm(a, b), 1));
    const union = sum(subsets.map((s) => (s.length % 2 ? 1 : -1) * cnt(s)));
    const v = none ? N0 - union : union;
    const dl = divs.slice(0, -1).join(", ") + (k > 2 ? "," : "") + " or " + divs[k - 1];
    const q = none ? `How many integers from 1 to ${N0} are divisible by none of ${divs.join(", ")}?` : `How many integers from 1 to ${N0} are divisible by ${dl}?`;
    const tTerms = subsets.map((s) => `${s.length % 2 ? "+" : "-"} \\lfloor ${N0}/${s.reduce((a, b) => lcm(a, b), 1)} \\rfloor`).join(" ").replace(/^\+ /, "");
    return prob(q, N(v), [T`Multiples of $d$ up to $N$: $\lfloor N/d \rfloor$; for several divisors use the lcm.`, k === 2 ? T`$|A \cup B| = |A| + |B| - |A \cap B|$.` : "Add singles, subtract pairs, add the triple.", ...(none ? ["Then subtract the union from the total."] : [])],
      [T`$|{\cup}| = ${tTerms} = ${union}$.`, ...(none ? [T`None: $${N0} - ${union} = ${v}$.`] : [])], { N: N0, divs, none });
  },
};

G["co.starsBars"] = {
  lesson: L(
    T`How many ways can $n$ identical items be shared among $k$ distinct people? Line up the $n$ items (stars) and insert $k - 1$ dividers (bars). Each arrangement of stars and bars is one sharing, so the count is $\binom{n + k - 1}{k - 1}$.`,
    T`This counts **non-negative** integer solutions of $x_1 + x_2 + \cdots + x_k = n$. If every $x_i \ge 1$, first hand one item to everyone: $\binom{n - 1}{k - 1}$. For general lower bounds $x_i \ge b_i$, subtract the bounds from $n$ first.`,
    T`An **upper** bound like $x_1 \le u$ is handled by the complement: subtract the solutions with $x_1 \ge u + 1$. Shops use this count for "choose any 12 doughnuts from 5 flavours" boxes.`,
  ),
  gen(r, level) {
    const k = level <= 2 ? r.int(3, 4) : r.int(3, 5), n = r.int(level <= 2 ? 5 : 7, level <= 2 ? 10 : 14);
    const C = (nn, kk) => (nn < kk || nn < 0 ? 0 : nCr(nn, kk));
    if (level === 1) {
      const v = C(n + k - 1, k - 1);
      return prob(`In how many ways can ${n} identical marbles be shared among ${k} children (a child may get none)?`, N(v), ["Stars and bars: $n$ stars, $k - 1$ bars.", T`Count $\binom{n + k - 1}{k - 1}$.`], [T`$\binom{${n} + ${k} - 1}{${k} - 1} = \binom{${n + k - 1}}{${k - 1}} = ${v}$.`], { k, n, lo: Array(k).fill(0), hi: null });
    }
    if (level === 2) {
      const v = C(n - 1, k - 1);
      return prob(`How many solutions does $${range(1, k).map((i) => `x_{${i}}`).join(" + ")} = ${n}$ have in positive integers?`, N(v), ["Give each variable 1 first.", T`Then share the remaining $n - k$ freely: $\binom{n - 1}{k - 1}$.`], [T`After giving each variable $1$, share $${n - k}$ among $${k}$: $\binom{${n - 1}}{${k - 1}} = ${v}$.`], { k, n, lo: Array(k).fill(1), hi: null });
    }
    if (level === 3) {
      const lo = Array.from({ length: k }, () => r.int(0, 3)); if (sum(lo) > n - 1) lo.fill(1);
      const m = n - sum(lo), v = C(m + k - 1, k - 1);
      return prob(`How many integer solutions does $${range(1, k).map((i) => `x_{${i}}`).join(" + ")} = ${n}$ have with ${lo.map((b, i) => `$x_{${i + 1}} \\ge ${b}$`).join(", ")}?`, N(v), ["Substitute $y_i = x_i - b_i \\ge 0$.", "Then use stars and bars on the reduced total."], [T`The lower bounds use $${sum(lo)}$, leaving $${m}$.`, T`$\binom{${m} + ${k - 1}}{${k - 1}} = ${v}$.`], { k, n, lo, hi: null });
    }
    const u = r.int(1, Math.max(1, Math.floor(n / 2) - 1));
    const all = C(n + k - 1, k - 1), bad = C(n - (u + 1) + k - 1, k - 1), v = all - bad;
    if (level === 4) {
      return prob(`A bakery box holds ${n} doughnuts chosen from ${k} flavours (any mix, flavours may be missing). The box may contain at most ${u} jam doughnuts (jam is one of the flavours). How many different boxes are possible?`, N(v),
        ["Count all boxes with stars and bars.", `Subtract the boxes with at least ${u + 1} jam doughnuts.`], [T`All: $\binom{${n + k - 1}}{${k - 1}} = ${all}$.`, T`At least $${u + 1}$ jam: put those in first, share the remaining $${n - u - 1}$: $\binom{${n - u - 1 + k - 1}}{${k - 1}} = ${bad}$.`, T`$${all} - ${bad} = ${v}$.`], { k, n, lo: Array(k).fill(0), hi: [u, ...Array(k - 1).fill(null)] });
    }
    const u2 = r.int(1, Math.max(1, Math.floor(n / 2) - 1));
    const both = C(n - (u + 1) - (u2 + 1) + k - 1, k - 1), bad2 = C(n - (u2 + 1) + k - 1, k - 1), v5 = all - bad - bad2 + both;
    return prob(`How many non-negative integer solutions does $${range(1, k).map((i) => `x_{${i}}`).join(" + ")} = ${n}$ have with $x_1 \\le ${u}$ and $x_2 \\le ${u2}$?`, N(v5),
      ["Count all solutions, then use inclusion-exclusion on the two violated bounds.", T`$x_1 \ge ${u + 1}$ and $x_2 \ge ${u2 + 1}$ are the bad cases.`], [T`All: $${all}$. $x_1 \ge ${u + 1}$: $${bad}$. $x_2 \ge ${u2 + 1}$: $${bad2}$. Both: $${both}$.`, T`$${all} - ${bad} - ${bad2} + ${both} = ${v5}$.`], { k, n, lo: Array(k).fill(0), hi: [u, u2, ...Array(k - 2).fill(null)] });
  },
};

G["co.recurrence2"] = {
  lesson: L(
    T`A **linear homogeneous recurrence** $a_n = p\,a_{n-1} + q\,a_{n-2}$ has the **characteristic equation** $x^2 = px + q$. If its roots $r_1 \ne r_2$ are distinct, every solution is $a_n = A\,r_1^{\,n} + B\,r_2^{\,n}$; use $a_0$ and $a_1$ to find $A$ and $B$.`,
    T`If the root is repeated ($r_1 = r_2 = r$), the general solution becomes $a_n = (A + Bn)\,r^{n}$.`,
    T`A first-order recurrence with a constant term, $a_n = c\,a_{n-1} + d$ with $c \ne 1$, has the fixed point $L = \frac{d}{1 - c}$, and $a_n = L + (a_0 - L)c^{n}$. Recurrences model loan balances, population growth and the running time of divide-and-conquer algorithms. Type answers in terms of $n$, such as 3*2^n + 4^n.`,
  ),
  gen(r, level) {
    if (level === 5) {
      const c = r.pick([2, 3, 4, 5]), L0 = r.nz(-6, 6), A = r.nz(-4, 4);
      const d = L0 * (1 - c), a0 = L0 + A;
      const e = `${L0} + (${A})*${c}^n`;
      const t = T`a_n = ${A === 1 ? "" : A === -1 ? "-" : A + "\\cdot "}${c}^{n} ${L0 < 0 ? "-" : "+"} ${Math.abs(L0)}`;
      return prob(T`Find a closed form for $a_n$ if $a_0 = ${a0}$ and $a_n = ${c}a_{n-1} ${d < 0 ? "-" : "+"} ${Math.abs(d)}$ for $n \ge 1$.`, fx(e, ["n"], t),
        [T`Find the fixed point $L = \frac{d}{1 - c}$.`, T`Then $a_n = L + (a_0 - L)c^{n}$.`], [T`$L = \frac{${d}}{1 - ${c}} = ${L0}$.`, T`$a_0 - L = ${A}$, so $${t}$.`], { kind: "first", c, d, a0 });
    }
    let r1, r2, A, B;
    if (level === 4) { r1 = r2 = r.int(2, 3); A = r.nz(-3, 3); B = r.nz(-3, 3); }
    else { const pool = level === 1 ? [1, 2, 3] : level === 2 ? [1, 2, 3, 4] : [2, 3, 4, 5]; [r1, r2] = r.sample(pool, 2).sort((a, b) => a - b); A = r.nz(-3, 3); B = r.nz(-3, 3); }
    const p = r1 + r2, q = -r1 * r2;
    const a0 = level === 4 ? A : A + B, a1 = level === 4 ? (A + B) * r1 : A * r1 + B * r2;
    const rule = T`a_n = ${p}a_{n-1} ${q < 0 ? "-" : "+"} ${Math.abs(q)}a_{n-2}`;
    const qT = T`Let $a_0 = ${a0}$, $a_1 = ${a1}$ and $${rule}$ for $n \ge 2$.`;
    if (level === 1) {
      const seq = [a0, a1]; for (let i = 2; i <= 6; i++) seq.push(p * seq[i - 1] + q * seq[i - 2]);
      return prob(`${qT} Find $a_6$.`, N(seq[6]), ["Apply the rule step by step.", T`$a_2 = ${p}a_1 ${q < 0 ? "-" : "+"} ${Math.abs(q)}a_0$.`], [T`$a_2, \ldots, a_6 = ${seq.slice(2).join(", ")}$.`], { kind: "term", p, q, a0, a1, k: 6 });
    }
    const term = (c, b) => (b === 1 ? `${c}` : `${c === 1 ? "" : c === -1 ? "-" : c + "\\cdot "}${b}^{n}`);
    let e, t;
    if (level === 4) { e = `(${A} + (${B})*n)*${r1}^n`; t = T`a_n = (${A} ${B < 0 ? "-" : "+"} ${Math.abs(B) === 1 ? "" : Math.abs(B)}n)\cdot ${r1}^{n}`; }
    else { e = `(${A})*${r1}^n + (${B})*${r2}^n`; t = `a_n = ${term(A, r1)} ${B < 0 ? "-" : "+"} ${term(Math.abs(B), r2)}`; }
    return prob(`${qT} Find a closed form for $a_n$.`, fx(e, ["n"], t),
      [T`Characteristic equation: $x^2 = ${p}x ${q < 0 ? "-" : "+"} ${Math.abs(q)}$.`, level === 4 ? T`A repeated root $r$ gives $a_n = (A + Bn)r^{n}$.` : T`Distinct roots give $a_n = A r_1^{\,n} + B r_2^{\,n}$; solve for $A, B$ with $a_0, a_1$.`],
      [level === 4 ? T`$x^2 - ${p}x + ${-q} = (x - ${r1})^2$, a repeated root $${r1}$.` : T`$x^2 - ${p}x + ${-q} = (x - ${r1})(x - ${r2})$, roots $${r1}$ and $${r2}$.`,
        level === 4 ? T`$a_0 = A = ${A}$ and $a_1 = (A + B)\cdot ${r1} = ${a1}$ give $B = ${B}$.` : T`$A + B = ${a0}$ and $${r1}A + ${r2}B = ${a1}$ give $A = ${A}$, $B = ${B}$.`, `$${t}$.`], { kind: "closed", p, q, a0, a1 });
  },
};

const setTex = (s) => (s.length ? T`\{${s.join(", ")}\}` : T`\varnothing`);
G["co.setOps"] = {
  lesson: L(
    T`For sets inside a universal set $U$: the **union** $A \cup B$ holds elements in either set, the **intersection** $A \cap B$ holds elements in both, the **difference** $A \setminus B$ holds elements of $A$ that are not in $B$, and the **complement** $A^{c}$ holds the elements of $U$ not in $A$.`,
    T`The **symmetric difference** $A \triangle B = (A \setminus B) \cup (B \setminus A)$ holds elements in exactly one of the sets. De Morgan's laws link the operations: $(A \cup B)^{c} = A^{c} \cap B^{c}$ and $(A \cap B)^{c} = A^{c} \cup B^{c}$.`,
    T`Work from the innermost brackets outward and write each intermediate set down. Search engines combine result sets with exactly these operations (AND, OR, NOT). Type the elements separated by commas, in any order.`,
  ),
  gen(r, level) {
    const n = level <= 2 ? 10 : 12, U = range(1, n);
    const rs = () => r.sample(U, r.int(3, 6)).sort((a, b) => a - b);
    const ops = {
      union: [T`A \cup B`, (A, B) => U.filter((x) => A.includes(x) || B.includes(x))],
      inter: [T`A \cap B`, (A, B) => U.filter((x) => A.includes(x) && B.includes(x))],
      diff: [T`A \setminus B`, (A, B) => U.filter((x) => A.includes(x) && !B.includes(x))],
      comp: [T`A^{c}`, (A) => U.filter((x) => !A.includes(x))],
      sym: [T`A \triangle B`, (A, B) => U.filter((x) => A.includes(x) !== B.includes(x))],
      cu: [T`(A \cup B)^{c}`, (A, B) => U.filter((x) => !A.includes(x) && !B.includes(x))],
      cdiff: [T`A^{c} \cap B`, (A, B) => U.filter((x) => !A.includes(x) && B.includes(x))],
      abc: [T`(A \cup B) \cap C^{c}`, (A, B, C) => U.filter((x) => (A.includes(x) || B.includes(x)) && !C.includes(x))],
      abc2: [T`(A \triangle B) \cap C`, (A, B, C) => U.filter((x) => (A.includes(x) !== B.includes(x)) && C.includes(x))],
      abc3: [T`A \cap (B \cup C)^{c}`, (A, B, C) => U.filter((x) => A.includes(x) && !B.includes(x) && !C.includes(x))],
    };
    const keys = [["union", "inter"], ["diff", "comp"], ["sym", "cu", "cdiff"], ["abc", "abc3"], ["abc2", "abc", "abc3"]][level - 1];
    let A, B, C, key, res;
    for (let t = 0; t < 200; t++) { A = rs(); B = rs(); C = rs(); key = r.pick(keys); res = ops[key][1](A, B, C); if (res.length >= 1 && res.length <= 8) break; }
    const three = key.startsWith("abc");
    return prob(T`Let $U = \{1, 2, \ldots, ${n}\}$, $A = ${setTex(A)}$, $B = ${setTex(B)}$${three ? `, $C = ${setTex(C)}$` : ""}. List the elements of $${ops[key][0]}$.`, { kind: "set", items: res.map((v) => N(v)) },
      ["Work from the innermost operation outward.", "Check each element of U one at a time."], [T`$${ops[key][0]} = ${setTex(res)}$.`], { n, A, B, C, key });
  },
};

const pairsTex = (R) => T`\{${R.map(([a, b]) => `(${a}, ${b})`).join(", ")}\}`;
function relProps(S, R) {
  const has = (a, b) => R.some(([x, y]) => x === a && y === b);
  const refl = S.every((a) => has(a, a));
  const sym = R.every(([a, b]) => has(b, a));
  const anti = R.every(([a, b]) => a === b || !has(b, a));
  const trans = R.every(([a, b]) => R.every(([c, d]) => c !== b || has(a, d)));
  return { refl, sym, anti, trans };
}
const PROPNAMES = { refl: "reflexive", sym: "symmetric", anti: "antisymmetric", trans: "transitive" };
G["co.relations"] = {
  lesson: L(
    T`A **relation** $R$ on a set $S$ is a set of ordered pairs from $S$. It is **reflexive** if $(a, a) \in R$ for every $a \in S$; **symmetric** if $(a, b) \in R$ always comes with $(b, a)$; **antisymmetric** if $(a, b)$ and $(b, a)$ together force $a = b$; and **transitive** if $(a, b)$ and $(b, c)$ always come with $(a, c)$.`,
    T`A relation that is reflexive, symmetric and transitive is an **equivalence relation**. It splits $S$ into disjoint **equivalence classes**: $[a]$ is the set of everything related to $a$. Congruence mod $m$ is the standard example, with classes $[0], [1], \ldots, [m - 1]$.`,
    T`To test transitivity, check every chain $(a, b), (b, c)$; one missing $(a, c)$ is enough to fail. Databases use equivalence classes to merge duplicate records that refer to the same person.`,
  ),
  gen(r, level) {
    if (level <= 3) {
      const S = range(1, level === 1 ? 3 : 4);
      const all = []; for (const a of S) for (const b of S) all.push([a, b]);
      let R, pr, tk;
      const target = r.pick(Object.keys(PROPNAMES));
      for (let t = 0; t < 4000; t++) {
        R = r.sample(all, r.int(2, Math.min(all.length - 1, 3 + 2 * level))).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
        pr = relProps(S, R); tk = Object.keys(pr).filter((k) => pr[k]);
        if (tk.length === 1 && (tk[0] === target || t > 3000)) break;
      }
      const right = tk[0];
      const m = mc(r, Object.keys(PROPNAMES).map((k) => ({ key: k, t: `$R$ is ${PROPNAMES[k]}` })), right);
      return prob(T`Let $S = ${setTex(S)}$ and $R = ${pairsTex(R)}$. Exactly one of these statements is true. Which one?`, m.a,
        ["Test each property against its definition.", "One counterexample is enough to rule a property out."],
        Object.keys(PROPNAMES).map((k) => `${PROPNAMES[k][0].toUpperCase() + PROPNAMES[k].slice(1)}: ${pr[k] ? "yes" : "no"}.`), { S, R, ans: right, keys: m.keys }, { choices: m.choices });
    }
    if (level === 4) {
      const m = r.int(3, 5), Nn = r.int(10, 20), a = r.int(1, Nn);
      const cls = range(1, Nn).filter((x) => (x - a) % m === 0);
      return prob(T`On $S = \{1, 2, \ldots, ${Nn}\}$, define $x \sim y$ when $x - y$ is divisible by $${m}$. List the equivalence class $[${a}]$.`, { kind: "set", items: cls.map((v) => N(v)) },
        [T`$[${a}]$ holds every $x$ in $S$ with $x \equiv ${a} \pmod{${m}}$.`, "Step up and down from a in steps of m, staying inside S."], [T`$[${a}] = ${setTex(cls)}$.`], { m, N: Nn, a, kind: "class" });
    }
    const m = r.pick([5, 7, 8, 9, 10, 11, 12, 13, 15, 16]), f = r.pick(["sq", "cube"]);
    const img = (x) => (f === "sq" ? (x * x) % m : (x * x * x) % m);
    const classes = new Set(range(0, m - 1).map(img)).size;
    return prob(T`On $\mathbb{Z}_{${m}} = \{0, 1, \ldots, ${m - 1}\}$, define $x \sim y$ when $x^{${f === "sq" ? 2 : 3}} \equiv y^{${f === "sq" ? 2 : 3}} \pmod{${m}}$. This is an equivalence relation. How many equivalence classes does it have?`, N(classes),
      [T`Elements are equivalent exactly when they have the same value of $x^{${f === "sq" ? 2 : 3}} \text{ mod } ${m}$.`, "So count the distinct values."], [T`Values of $x^{${f === "sq" ? 2 : 3}} \text{ mod } ${m}$ for $x = 0, \ldots, ${m - 1}$: $${range(0, m - 1).map(img).join(", ")}$.`, `There are ${classes} distinct values, so ${classes} classes.`], { m, f, kind: "count" });
  },
};

const FUNCS_Z = [
  { t: T`f(n) = n + 5`, k: "bij", f: "n+5", e: (n) => n + 5 }, { t: T`f(n) = 7 - n`, k: "bij", f: "7-n", e: (n) => 7 - n }, { t: T`f(n) = -n`, k: "bij", f: "-n", e: (n) => -n },
  { t: T`f(n) = 2n + 1`, k: "inj", f: "2*n+1", e: (n) => 2 * n + 1 }, { t: T`f(n) = 3n`, k: "inj", f: "3*n", e: (n) => 3 * n }, { t: T`f(n) = n^3`, k: "inj", f: "n^3", e: (n) => n ** 3 }, { t: T`f(n) = 4 - 2n`, k: "inj", f: "4-2*n", e: (n) => 4 - 2 * n },
  { t: T`f(n) = \left\lfloor \frac{n}{2} \right\rfloor`, k: "sur", f: "floor(n/2)", e: (n) => Math.floor(n / 2) }, { t: T`f(n) = \left\lceil \frac{n}{3} \right\rceil`, k: "sur", f: "ceil(n/3)", e: (n) => Math.ceil(n / 3) },
  { t: T`f(n) = n^2`, k: "none", f: "n^2", e: (n) => n * n }, { t: T`f(n) = |n|`, k: "none", f: "abs(n)", e: (n) => Math.abs(n) }, { t: T`f(n) = n^2 + n`, k: "none", f: "n^2+n", e: (n) => n * n + n }, { t: T`f(n) = 2\left\lfloor \frac{n}{2} \right\rfloor`, k: "none", f: "2*floor(n/2)", e: (n) => 2 * Math.floor(n / 2) },
];
const FKIND = { bij: "Bijective (one-to-one and onto)", inj: "One-to-one but not onto", sur: "Onto but not one-to-one", none: "Neither one-to-one nor onto" };
G["co.functionsProps"] = {
  lesson: L(
    T`A function $f: A \to B$ is **one-to-one** (injective) if different inputs always give different outputs: $f(a_1) = f(a_2)$ forces $a_1 = a_2$. It is **onto** (surjective) if every element of $B$ is an output of something in $A$.`,
    T`A function that is both is a **bijection**; bijections are exactly the functions with inverses. For finite sets, a bijection needs $|A| = |B|$; if $|A| > |B|$ the function cannot be one-to-one, and if $|A| < |B|$ it cannot be onto.`,
    T`To disprove one-to-one, find two inputs with the same output. To disprove onto, find a target nothing reaches. Hash functions in computing are deliberately not one-to-one, which is why collisions must be handled.`,
  ),
  gen(r, level) {
    if (level <= 3) {
      const nA = r.int(3, 5), nB = level === 1 ? nA : r.int(3, 5);
      const A = range(1, nA), B = "pqrstuvw".slice(0, nB).split("");
      const want = r.pick(Object.keys(FKIND).filter((k) => (k === "bij" ? nA === nB : k === "inj" ? nA < nB : k === "sur" ? nA > nB : true)));
      let f, kind;
      for (let t = 0; t < 500; t++) {
        f = A.map(() => r.pick(B));
        const inj = new Set(f).size === nA, sur = new Set(f).size === nB;
        kind = inj && sur ? "bij" : inj ? "inj" : sur ? "sur" : "none";
        if (kind === want) break;
      }
      const m = mc(r, Object.keys(FKIND).map((k) => ({ key: k, t: FKIND[k] })), kind);
      return prob(T`The function $f: \{${A.join(", ")}\} \to \{${B.join(", ")}\}$ is given by ${A.map((a, i) => `$f(${a}) = ${f[i]}$`).join(", ")}. Which describes $f$?`, m.a,
        ["One-to-one: no output is used twice.", "Onto: every element of the codomain is used."], [`Outputs used: ${[...new Set(f)].sort().join(", ")}.`, `${new Set(f).size === nA ? "No output repeats" : "Some output repeats"}; ${new Set(f).size === nB ? "every target is reached" : "some target is missed"}.`], { A, B, f, kind, keys: m.keys }, { choices: m.choices });
    }
    const i = r.int(0, FUNCS_Z.length - 1), F0 = FUNCS_Z[i];
    const m = mc(r, Object.keys(FKIND).map((k) => ({ key: k, t: FKIND[k] })), F0.k);
    const why = { bij: "Every integer m is hit by exactly one n (solve for n).", inj: "Different n give different values, but some integers are never reached.", sur: "Every integer is reached, but two different n share an output.", none: "Two different n share an output, and some integers are never reached." }[F0.k];
    return prob(T`Consider $${F0.t}$ as a function $\mathbb{Z} \to \mathbb{Z}$. Which describes $f$?`, m.a, ["Try to find two inputs with the same output.", "Try to find an integer that is never an output."], [why], { idx: i, kind: F0.k, f: F0.f, keys: m.keys }, { choices: m.choices });
  },
};

function laplacianTrees(n, edges) {
  const Lm = Array.from({ length: n }, () => Array(n).fill(F(0)));
  for (const [a, b] of edges) { Lm[a][a] = fAdd(Lm[a][a], F(1)); Lm[b][b] = fAdd(Lm[b][b], F(1)); Lm[a][b] = fSub(Lm[a][b], F(1)); Lm[b][a] = fSub(Lm[b][a], F(1)); }
  return Math.round(fVal(mDet(Lm.slice(1).map((row) => row.slice(1)))));
}
G["co.graphTrees"] = {
  lesson: L(
    T`A **tree** is a connected graph with no cycles. Every tree with $n$ vertices has exactly $n - 1$ edges, and a **forest** (a graph whose pieces are trees) with $n$ vertices and $c$ components has $n - c$ edges.`,
    T`The **handshake lemma** says the degrees add up to twice the number of edges. In a tree that sum is $2(n - 1)$, which lets you count leaves (degree-1 vertices) from the other degrees.`,
    T`The complete graph $K_n$ has $\binom{n}{2}$ edges and the complete bipartite graph $K_{m,n}$ has $mn$. A **spanning tree** uses all vertices and some edges; $K_n$ has $n^{n-2}$ spanning trees (Cayley's formula) and a cycle $C_n$ has $n$. Network engineers choose spanning trees to connect sites without wasteful loops.`,
  ),
  gen(r, level) {
    if (level === 1) {
      if (r.chance(0.5)) { const n = r.int(5, 60); return prob(`A tree has ${n} vertices. How many edges does it have?`, N(n - 1), ["A tree with n vertices has n - 1 edges."], [`$${n} - 1 = ${n - 1}$.`], { kind: "tree", n }); }
      const n = r.int(8, 60), c = r.int(2, 6);
      return prob(`A forest has ${n} vertices and ${c} connected components (each a tree). How many edges does it have?`, N(n - c), ["Each tree with $k$ vertices has $k - 1$ edges.", "Add over the components."], [`$${n} - ${c} = ${n - c}$.`], { kind: "forest", n, c });
    }
    if (level === 2) {
      if (r.chance(0.5)) { const n = r.int(4, 20); return prob(`How many edges does the complete graph $K_{${n}}$ have?`, N(n * (n - 1) / 2), [T`Every pair of vertices is joined: $\binom{n}{2}$.`], [T`$\binom{${n}}{2} = ${n * (n - 1) / 2}$.`], { kind: "Kn", n }); }
      const m = r.int(2, 9), n = r.int(2, 9);
      return prob(`How many edges does the complete bipartite graph $K_{${m},${n}}$ have?`, N(m * n), ["Every vertex on one side joins every vertex on the other side."], [`$${m}\\times ${n} = ${m * n}$.`], { kind: "Kmn", m, n });
    }
    if (level === 3) {
      let degs; for (let t = 0; t < 100; t++) { const k = r.int(2, 4); degs = Array.from({ length: k }, () => r.int(2, 5)); if (sum(degs) - 2 * k + 2 >= 2) break; }
      const leaves = sum(degs.map((d) => d - 2)) + 2;
      const cnt = {}; degs.forEach((d) => (cnt[d] = (cnt[d] || 0) + 1));
      const desc = Object.entries(cnt).map(([d, c]) => `${c} vertex${c > 1 ? "es" : ""} of degree ${d}`).join(", ");
      return prob(`A tree has ${desc}, and every other vertex is a leaf (degree 1). How many leaves does it have?`, N(leaves),
        [T`If there are $L$ leaves, the tree has $n = ${degs.length} + L$ vertices and $n - 1$ edges.`, "Handshake lemma: the sum of degrees is twice the number of edges."], [T`Sum of degrees: $${sum(degs)} + L = 2(${degs.length} + L - 1)$.`, T`So $L = ${sum(degs)} - ${2 * degs.length - 2} = ${leaves}$.`], { kind: "leaves", degs });
    }
    if (level === 4) {
      if (r.chance(0.5)) { const n = r.int(3, 7); return prob(`How many different spanning trees does the complete graph $K_{${n}}$ (with labelled vertices) have?`, N(n ** (n - 2)), ["Use Cayley's formula.", "$n^{n-2}$"], [`$${n}^{${n - 2}} = ${n ** (n - 2)}$.`], { kind: "cayley", n }); }
      const n = r.int(4, 12); return prob(`How many different spanning trees does the cycle graph $C_{${n}}$ have?`, N(n), ["A spanning tree of a cycle removes exactly one edge.", "Count the edges you could remove."], [`Removing any one of the ${n} edges leaves a path, so there are ${n}.`], { kind: "cycle", n });
    }
    const n = 5, labels = ["A", "B", "C", "D", "E"];
    let edges; for (let t = 0; t < 200; t++) { const all = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) all.push([i, j]); edges = r.sample(all, r.int(5, 7)); if (laplacianTrees(n, edges) > 0) break; }
    const cnt = laplacianTrees(n, edges);
    return prob("How many different spanning trees does the graph shown have?", N(cnt),
      ["A spanning tree keeps all 5 vertices and exactly 4 edges, with no cycle.", "List the 4-edge subsets that connect everything, or use the matrix-tree theorem."], [T`The graph has $${edges.length}$ edges; checking the $\binom{${edges.length}}{4}$ choices of 4 edges, ${cnt} of them connect all vertices without a cycle.`],
      { kind: "graph", n, edges }, { visual: { type: "graph", nodes: labels, edges: edges.map(([a, b]) => [labels[a], labels[b]]) } });
  },
};

function chromaticNum(n, edges) {
  for (let k = 1; k <= n; k++) {
    const col = Array(n).fill(-1);
    const go = (i) => { if (i === n) return true; for (let c = 0; c < k; c++) { if (edges.every(([a, b]) => !((a === i && col[b] === c) || (b === i && col[a] === c)))) { col[i] = c; if (go(i + 1)) return true; col[i] = -1; } } return false; };
    if (go(0)) return k;
  }
  return n;
}
G["co.chromatic"] = {
  lesson: L(
    T`A **proper colouring** gives each vertex of a graph a colour so that joined vertices never share a colour. The **chromatic number** $\chi(G)$ is the fewest colours that work.`,
    T`Lower bounds come from structure: any edge needs 2 colours, a triangle needs 3, and in general a set of $k$ mutually joined vertices (a clique) needs $k$. An odd cycle needs 3. A graph with no odd cycle (a bipartite graph) needs only 2.`,
    T`For an upper bound, colour greedily: take the vertices one by one and give each the smallest colour not used by its coloured neighbours. When a lower bound meets an upper bound, you have $\chi(G)$. Exam timetables are colourings: courses are vertices, a shared student is an edge, and colours are time slots.`,
  ),
  gen(r, level) {
    const n = [4, 5, 5, 6, 6][level - 1], dens = [0.4, 0.45, 0.55, 0.6, 0.7][level - 1];
    const labels = "ABCDEFG".slice(0, n).split("");
    let edges;
    for (let t = 0; t < 100; t++) { edges = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (r() < dens) edges.push([i, j]); if (edges.length >= n - 1) break; }
    if (!edges.length) edges = [[0, 1]];
    const chi = chromaticNum(n, edges);
    const vis = { type: "graph", nodes: labels, edges: edges.map(([a, b]) => [labels[a], labels[b]]) };
    if (level >= 4) {
      return prob(`Each vertex is a course and each edge joins two courses that share a student, so they need different exam slots. What is the minimum number of exam slots needed?`, N(chi),
        ["This is the chromatic number of the graph.", "Find a large clique for a lower bound; colour greedily for an upper bound."], [`A proper colouring with ${chi} colour${chi > 1 ? "s" : ""} exists, and ${chi > 1 ? `no colouring with ${chi - 1} works` : "no edges force more"}.`, `So ${chi} slots.`], { n, edges }, { visual: vis });
    }
    return prob("What is the chromatic number of the graph shown?", N(chi), ["Look for triangles or larger cliques: they force extra colours.", "Try colouring greedily vertex by vertex."], [`A proper colouring with ${chi} colour${chi > 1 ? "s" : ""} exists, and ${chi > 1 ? `no colouring with ${chi - 1} works` : "one colour is enough because there are no edges"}.`], { n, edges }, { visual: vis });
  },
};

const GROWTH = [
  { k: "1", t: "1", lg: () => 0 }, { k: "logn", t: T`\log n`, lg: (n) => Math.log(Math.log(n)) }, { k: "sqrtn", t: T`\sqrt{n}`, lg: (n) => 0.5 * Math.log(n) },
  { k: "n", t: "n", lg: (n) => Math.log(n) }, { k: "nlogn", t: T`n\log n`, lg: (n) => Math.log(n) + Math.log(Math.log(n)) }, { k: "n2", t: "n^2", lg: (n) => 2 * Math.log(n) },
  { k: "n3", t: "n^3", lg: (n) => 3 * Math.log(n) }, { k: "2n", t: "2^n", lg: (n) => n * Math.LN2 }, { k: "nfact", t: "n!", lg: (n) => lgamma(n + 1) },
];
const coefGrowth = (c, g) => (GROWTH[g].k === "1" ? `${c}` : /^[n\\]/.test(GROWTH[g].t) && GROWTH[g].k !== "nfact" ? `${c}${GROWTH[g].t}` : `${c}\\cdot ${GROWTH[g].t}`);
G["co.bigO"] = {
  lesson: L(
    T`**Big-O notation** describes how fast a function grows for large $n$, ignoring constant factors and smaller terms. $f(n) = O(g(n))$ means $f(n) \le C\,g(n)$ for some constant $C$ once $n$ is large enough.`,
    T`The usual ladder, from slowest to fastest, is $1 < \log n < \sqrt{n} < n < n\log n < n^2 < n^3 < 2^n < n!$. For a sum, only the fastest-growing term matters, and constant multipliers never change the class.`,
    T`The **tightest** bound is the smallest class on the ladder that still bounds the function. Programmers use big-O to predict whether an algorithm that is fine for 1,000 items will still be usable for 1,000,000.`,
  ),
  gen(r, level) {
    if (level <= 3) {
      const nt = level + 1, idx = r.sample(range(0, level === 1 ? 6 : level === 2 ? 7 : 8), nt).sort((a, b) => a - b);
      const top = idx[idx.length - 1];
      const coefs = idx.map(() => r.int(2, 50));
      const order = r.shuffle(idx.map((g, i) => [g, coefs[i]]));
      const ft = order.map(([g, c]) => coefGrowth(c, g)).join(" + ");
      const others = r.sample(range(0, 8).filter((g) => g !== top), 3);
      const m = mc(r, [top, ...others].map((g) => ({ key: GROWTH[g].k, t: `$O(${GROWTH[g].t})$` })), GROWTH[top].k);
      return prob(T`What is the tightest big-O bound for $f(n) = ${ft}$?`, m.a, ["Keep only the fastest-growing term.", "Drop its constant factor."], [T`The dominant term is $${GROWTH[top].t}$, so $f(n) = O(${GROWTH[top].t})$.`], { terms: idx.map((g) => GROWTH[g].k), ans: GROWTH[top].k, keys: m.keys }, { choices: m.choices });
    }
    const idx = r.sample(range(level === 4 ? 1 : 2, 8), 4);
    const fastest = level === 4;
    const pick = fastest ? Math.max(...idx) : Math.min(...idx);
    const m = mc(r, idx.map((g) => ({ key: GROWTH[g].k, t: `$${coefGrowth(r.int(2, 99), g)}$` })), GROWTH[pick].k);
    return prob(`Which function grows ${fastest ? "fastest" : "slowest"} as $n \\to \\infty$?`, m.a, ["Constant factors do not matter.", T`Place each on the ladder $\log n < \sqrt{n} < n < n\log n < n^2 < n^3 < 2^n < n!$.`], [T`On the ladder, $${GROWTH[pick].t}$ is the ${fastest ? "highest" : "lowest"} of the four.`], { fns: idx.map((g) => GROWTH[g].k), ans: GROWTH[pick].k, fastest, keys: m.keys }, { choices: m.choices });
  },
};

/* quantified statements as small ASTs: {q:"A"|"E", v, b} | {op:"not"|"and"|"or"|"imp", a, b} | {p, args} */
const QA = (v, b) => ({ q: "A", v, b }), QE = (v, b) => ({ q: "E", v, b }), Pn = (p, ...args) => ({ p, args }), NOT = (a) => ({ op: "not", a }), AND = (a, b) => ({ op: "and", a, b }), OR = (a, b) => ({ op: "or", a, b }), IMP = (a, b) => ({ op: "imp", a, b });
function qTex(f, top = true) {
  if (f.q) return `${f.q === "A" ? "\\forall" : "\\exists"} ${f.v}\\,${qTex(f.b, false)}`;
  if (f.p) return `${f.p}(${f.args.join(", ")})`;
  if (f.op === "not") return `\\neg ${qTex(f.a, false)}`;
  const s = `${qTex(f.a, false)} ${{ and: "\\land", or: "\\lor", imp: "\\rightarrow" }[f.op]} ${qTex(f.b, false)}`;
  return top ? s : `(${s})`;
}
const QTEMPL = [
  { s: QA("x", Pn("P", "x")), ok: QE("x", NOT(Pn("P", "x"))), bad: [QA("x", NOT(Pn("P", "x"))), QE("x", Pn("P", "x")), NOT(QE("x", NOT(Pn("P", "x"))))] },
  { s: QE("x", Pn("P", "x")), ok: QA("x", NOT(Pn("P", "x"))), bad: [QE("x", NOT(Pn("P", "x"))), QA("x", Pn("P", "x")), NOT(QA("x", NOT(Pn("P", "x"))))] },
  { s: QA("x", IMP(Pn("P", "x"), Pn("Q", "x"))), ok: QE("x", AND(Pn("P", "x"), NOT(Pn("Q", "x")))), bad: [QA("x", AND(Pn("P", "x"), NOT(Pn("Q", "x")))), QE("x", IMP(Pn("P", "x"), NOT(Pn("Q", "x")))), QE("x", AND(NOT(Pn("P", "x")), Pn("Q", "x")))] },
  { s: QE("x", AND(Pn("P", "x"), Pn("Q", "x"))), ok: QA("x", OR(NOT(Pn("P", "x")), NOT(Pn("Q", "x")))), bad: [QA("x", AND(NOT(Pn("P", "x")), NOT(Pn("Q", "x")))), QE("x", OR(NOT(Pn("P", "x")), NOT(Pn("Q", "x")))), QA("x", OR(Pn("P", "x"), Pn("Q", "x")))] },
  { s: QA("x", OR(Pn("P", "x"), Pn("Q", "x"))), ok: QE("x", AND(NOT(Pn("P", "x")), NOT(Pn("Q", "x")))), bad: [QA("x", AND(NOT(Pn("P", "x")), NOT(Pn("Q", "x")))), QE("x", OR(NOT(Pn("P", "x")), NOT(Pn("Q", "x")))), QE("x", AND(Pn("P", "x"), NOT(Pn("Q", "x"))))] },
  { s: QA("x", QE("y", Pn("R", "x", "y"))), ok: QE("x", QA("y", NOT(Pn("R", "x", "y")))), bad: [QA("x", QE("y", NOT(Pn("R", "x", "y")))), QE("x", QE("y", NOT(Pn("R", "x", "y")))), QA("x", QA("y", NOT(Pn("R", "x", "y"))))] },
  { s: QE("x", QA("y", Pn("R", "x", "y"))), ok: QA("x", QE("y", NOT(Pn("R", "x", "y")))), bad: [QE("x", QA("y", NOT(Pn("R", "x", "y")))), QA("x", QA("y", NOT(Pn("R", "x", "y")))), QE("y", QA("x", NOT(Pn("R", "x", "y"))))] },
  { s: QA("x", QE("y", AND(Pn("R", "x", "y"), Pn("P", "y")))), ok: QE("x", QA("y", IMP(Pn("R", "x", "y"), NOT(Pn("P", "y"))))), bad: [QE("x", QA("y", AND(NOT(Pn("R", "x", "y")), NOT(Pn("P", "y"))))), QA("x", QE("y", IMP(Pn("R", "x", "y"), NOT(Pn("P", "y"))))), QE("x", QE("y", AND(Pn("R", "x", "y"), NOT(Pn("P", "y")))))] },
  { s: QE("x", QA("y", IMP(Pn("P", "y"), Pn("R", "x", "y")))), ok: QA("x", QE("y", AND(Pn("P", "y"), NOT(Pn("R", "x", "y"))))), bad: [QA("x", QE("y", IMP(Pn("P", "y"), NOT(Pn("R", "x", "y"))))), QE("x", QE("y", AND(Pn("P", "y"), NOT(Pn("R", "x", "y"))))), QA("x", QA("y", AND(NOT(Pn("P", "y")), Pn("R", "x", "y"))))] },
];
G["co.quantNeg"] = {
  lesson: L(
    T`To negate a quantified statement, flip each quantifier and push the $\neg$ inward: $\neg\forall x\,P(x) \equiv \exists x\,\neg P(x)$ and $\neg\exists x\,P(x) \equiv \forall x\,\neg P(x)$.`,
    T`Then negate the inside with the usual rules: $\neg(A \land B) \equiv \neg A \lor \neg B$, $\neg(A \lor B) \equiv \neg A \land \neg B$, and $\neg(A \rightarrow B) \equiv A \land \neg B$. For nested quantifiers, flip every one in order: $\neg\forall x\,\exists y\,R(x, y) \equiv \exists x\,\forall y\,\neg R(x, y)$.`,
    T`Negations matter in proofs and in testing: to refute "every input is handled correctly" you need just one input that is not. A useful check is to read the negation in words and confirm it says exactly the opposite.`,
  ),
  gen(r, level) {
    const pool = level === 1 ? [0, 1] : level === 2 ? [2, 3, 4] : level === 3 ? [2, 3, 4, 5, 6] : level === 4 ? [5, 6, 7] : [7, 8];
    const i = r.pick(pool), tp = QTEMPL[i];
    const items = [{ key: "ok", t: `$${qTex(tp.ok)}$` }, ...tp.bad.map((f, j) => ({ key: "b" + j, t: `$${qTex(f)}$` }))];
    const m = mc(r, items, "ok");
    return prob(T`Which statement is logically equivalent to $\neg\big(${qTex(tp.s)}\big)$?`, m.a, ["Flip each quantifier: ∀ becomes ∃ and ∃ becomes ∀.", T`Then negate the inner formula; remember $\neg(A \rightarrow B) \equiv A \land \neg B$.`], [T`$\neg\big(${qTex(tp.s)}\big) \equiv ${qTex(tp.ok)}$.`], { idx: i, s: tp.s, ok: tp.ok, bad: tp.bad, keys: m.keys }, { choices: m.choices });
  },
};

/* ======================================================= NUMBER THEORY */

const modPow = (b, e, m) => { let res = 1n, B = BigInt(b) % BigInt(m), E = BigInt(e); const M = BigInt(m); if (B < 0n) B += M; while (E > 0n) { if (E & 1n) res = (res * B) % M; B = (B * B) % M; E >>= 1n; } return Number(res); };
function egcd(a, b) { if (b === 0) return [a, 1, 0]; const [g, x, y] = egcd(b, a % b); return [g, y, x - Math.floor(a / b) * y]; }
const modInv = (a, m) => { const [g, x] = egcd(((a % m) + m) % m, m); return g === 1 ? ((x % m) + m) % m : null; };
G["co.extEuclid"] = {
  lesson: L(
    T`**Bezout's identity:** for any integers $a, b$ (not both zero) there are integers $x, y$ with $ax + by = \gcd(a, b)$. The **extended Euclidean algorithm** finds them.`,
    T`Run the ordinary Euclidean algorithm, writing each step as $\text{dividend} = q \cdot \text{divisor} + \text{remainder}$. Then work backwards, substituting each remainder, until the gcd is written as a combination of $a$ and $b$.`,
    T`Solutions are not unique: if $(x, y)$ works then so does $\big(x + \frac{b}{g}t,\ y - \frac{a}{g}t\big)$. In this skill, give the solution with $0 \le x < \frac{b}{g}$. This algorithm is how computers find modular inverses for cryptography.`,
  ),
  gen(r, level) {
    const lim = [30, 60, 120, 300, 1000][level - 1];
    let a, b, g;
    for (let t = 0; t < 200; t++) { a = r.int(10, lim); b = r.int(10, lim); g = gcd(a, b); if (a !== b && b / g > 1 && a / g > 1 && (level >= 3 || g === 1 || level === 2)) break; }
    let [, x] = egcd(a, b); const bg = b / g; x = ((x % bg) + bg) % bg; const y = (g - a * x) / b;
    return prob(T`Find integers $x$ and $y$ with $${a}x + ${b}y = \gcd(${a}, ${b})$ and $0 \le x < ${bg}$. Give your answer as $(x, y)$.`, tup([N(x), N(y)]),
      ["Run the Euclidean algorithm, then back-substitute.", T`Shift a solution by $(${bg}, -${a / g})$ to get $x$ into range.`], [T`$\gcd(${a}, ${b}) = ${g}$.`, T`$${a}(${x}) + ${b}(${y}) = ${a * x} ${b * y < 0 ? "-" : "+"} ${Math.abs(b * y)} = ${g}$.`], { a, b });
  },
};

const SMALLP = [5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47];
G["co.rsa"] = {
  lesson: L(
    T`In **RSA**, a user picks two primes $p, q$ and publishes $n = pq$ with an exponent $e$ that shares no factor with $\varphi(n) = (p - 1)(q - 1)$. The private key is $d = e^{-1} \text{ mod } \varphi(n)$, i.e. $ed \equiv 1 \pmod{\varphi(n)}$.`,
    T`To encrypt a message number $m$ (with $0 \le m < n$), compute $c = m^{e} \text{ mod } n$. To decrypt, compute $m = c^{d} \text{ mod } n$. Fast exponentiation by repeated squaring keeps every step small.`,
    T`RSA is secure because recovering $d$ needs $\varphi(n)$, which needs the factors of $n$, and factoring a 600-digit number is far beyond today's computers. The tiny primes here are for practice only.`,
  ),
  gen(r, level) {
    let p, q, e, phi;
    for (let t = 0; t < 100; t++) { [p, q] = r.sample(SMALLP.slice(0, level <= 2 ? 8 : 13), 2); phi = (p - 1) * (q - 1); e = r.pick([3, 5, 7, 11, 13, 17]); if (gcd(e, phi) === 1 && e < phi) break; }
    const n = p * q, d = modInv(e, phi);
    if (level === 1) return prob(T`An RSA key uses $p = ${p}$ and $q = ${q}$. Find $\varphi(n)$.`, N(phi), [T`$\varphi(pq) = (p - 1)(q - 1)$ for distinct primes.`], [T`$\varphi(n) = ${p - 1}\times ${q - 1} = ${phi}$.`], { p, q, e, mode: "phi" });
    if (level === 2) return prob(T`An RSA key uses $p = ${p}$, $q = ${q}$ and $e = ${e}$. Find the private exponent $d$ with $0 < d < \varphi(n)$.`, N(d), [T`Find $\varphi(n) = (p - 1)(q - 1)$.`, T`Solve $${e}d \equiv 1 \pmod{\varphi(n)}$ with the extended Euclidean algorithm.`], [T`$\varphi(n) = ${phi}$.`, T`$${e}\times ${d} = ${e * d} = ${Math.floor(e * d / phi)}\times ${phi} + 1$, so $d = ${d}$.`], { p, q, e, mode: "d" });
    const m = r.int(2, n - 1), c = modPow(m, e, n);
    if (level === 3) return prob(T`Using the public key $(n, e) = (${n}, ${e})$, encrypt the message $m = ${m}$.`, N(c), [T`$c = m^{e} \text{ mod } n$.`, "Reduce mod n after every multiplication."], [T`$${m}^{${e}} \text{ mod } ${n} = ${c}$.`], { n, e, m, mode: "enc" });
    if (level === 4) return prob(T`The private key is $(n, d) = (${n}, ${d})$. Decrypt the ciphertext $c = ${c}$.`, N(m), [T`$m = c^{d} \text{ mod } n$.`, "Use repeated squaring to keep numbers small."], [T`$${c}^{${d}} \text{ mod } ${n} = ${m}$.`], { n, d, c, mode: "dec" });
    return prob(T`Bob's RSA key uses $p = ${p}$, $q = ${q}$ and $e = ${e}$. He receives the ciphertext $c = ${c}$. What was the message?`, N(m), [T`Find $\varphi(n)$, then $d = e^{-1} \text{ mod } \varphi(n)$.`, T`Then $m = c^{d} \text{ mod } n$ with $n = ${n}$.`], [T`$\varphi(n) = ${phi}$, $d = ${d}$.`, T`$m = ${c}^{${d}} \text{ mod } ${n} = ${m}$.`], { p, q, e, c, mode: "full" });
  },
};

G["co.crt"] = {
  lesson: L(
    T`The **Chinese remainder theorem**: if the moduli $m_1, m_2, \ldots$ are pairwise coprime, the system $x \equiv a_1 \pmod{m_1}$, $x \equiv a_2 \pmod{m_2}, \ldots$ has exactly one solution modulo $M = m_1 m_2\cdots$.`,
    T`One method is **substitution**: write $x = a_1 + m_1k$, put it into the next congruence, and solve for $k$ using a modular inverse. Repeat for each extra congruence. Another method builds $x = \sum a_i M_i y_i$ with $M_i = M/m_i$ and $y_i = M_i^{-1} \text{ mod } m_i$.`,
    T`Check your answer in every congruence. Computers use the theorem to split arithmetic on huge numbers into several smaller, faster calculations. Give the smallest positive solution.`,
  ),
  gen(r, level) {
    const k = level >= 4 ? 3 : 2;
    const pools = [[3, 4, 5, 7], [5, 7, 8, 9, 11], [7, 9, 11, 13, 16, 17], [3, 4, 5, 7, 11], [5, 7, 8, 9, 11, 13]][level - 1];
    let ms; for (let t = 0; t < 200; t++) { ms = r.sample(pools, k); if (ms.every((a, i) => ms.every((b, j) => i === j || gcd(a, b) === 1))) break; }
    const M = ms.reduce((a, b) => a * b, 1), x = r.int(level === 3 ? Math.max(...ms) + 1 : 1, M);
    const as = ms.map((m) => x % m);
    const sol = ((x - 1) % M) + 1;
    const word = level === 3 ? `A box of sweets can be shared equally among ${ms[0]} children with ${as[0]} left over, and among ${ms[1]} children with ${as[1]} left over. What is the smallest possible (positive) number of sweets?` : null;
    const q = word || T`Find the smallest positive integer $x$ with ${ms.map((m, i) => `$x \\equiv ${as[i]} \\pmod{${m}}$`).join(level >= 4 ? ", " : " and ")}.`;
    return prob(q, N(sol), [T`Write $x = ${as[0]} + ${ms[0]}k$ and substitute into the next congruence.`, `The moduli are coprime, so the answer is unique modulo ${M}.`],
      [T`The solution is unique mod $${M}$: $x = ${sol}$.`, T`Check: ${ms.map((m, i) => `$${sol} \\text{ mod } ${m} = ${as[i]}$`).join(", ")}.`], { ms, as });
  },
};

const phiOf = (n) => { let res = n, m = n; for (let p = 2; p * p <= m; p++) if (m % p === 0) { while (m % p === 0) m /= p; res -= res / p; } if (m > 1) res -= res / m; return res; };
G["co.fermatPow"] = {
  lesson: L(
    T`**Fermat's little theorem:** if $p$ is prime and $p \text{ does not divide } a$, then $a^{p-1} \equiv 1 \pmod p$. So to find $a^{k} \text{ mod } p$, reduce the exponent modulo $p - 1$ first.`,
    T`**Euler's theorem** generalises this: if $\gcd(a, n) = 1$ then $a^{\varphi(n)} \equiv 1 \pmod n$, where $\varphi(n)$ counts the numbers from $1$ to $n$ that are coprime to $n$. Reduce $k$ modulo $\varphi(n)$.`,
    T`For example, $3^{100} \text{ mod } 7$: since $3^{6} \equiv 1$ and $100 = 6\times 16 + 4$, the answer is $3^{4} = 81 \equiv 4$. These shortcuts make the huge powers in public-key cryptography practical. Give the remainder between $0$ and the modulus minus one.`,
  ),
  gen(r, level) {
    if (level === 1) {
      const m = r.int(5, 13), a = r.int(2, 9), k = r.int(4, 10), v = modPow(a, k, m);
      return prob(T`Find $${a}^{${k}} \text{ mod } ${m}$.`, N(v), ["Multiply step by step, reducing mod the modulus each time.", "Squaring helps: compute a², a⁴, …"], [T`Powers of $${a}$ mod $${m}$: $${range(1, k).map((j) => modPow(a, j, m)).join(", ")}$.`, `So the remainder is $${v}$.`], { a, k, m });
    }
    if (level <= 3) {
      const p = r.pick(level === 2 ? [5, 7, 11, 13] : [13, 17, 19, 23, 29, 31]);
      let a = r.int(2, level === 2 ? 12 : 60); if (a % p === 0) a++;
      const k = r.int(level === 2 ? 20 : 100, level === 2 ? 200 : 100000), red = k % (p - 1), v = modPow(a, k, p);
      return prob(T`Find $${a}^{${k}} \text{ mod } ${p}$.`, N(v), [T`$${p}$ is prime, so by Fermat $${a}^{${p - 1}} \equiv 1 \pmod{${p}}$.`, T`Reduce the exponent mod $${p - 1}$.`], [T`$${k} = ${p - 1}\times ${Math.floor(k / (p - 1))} + ${red}$.`, T`$${a}^{${k}} \equiv ${a}^{${red}} \equiv ${v} \pmod{${p}}$.`], { a, k, m: p });
    }
    const n = level === 4 ? r.pick([9, 10, 14, 15, 16, 20, 21, 25, 26]) : 100;
    let a; for (let t = 0; t < 100; t++) { a = r.int(2, level === 4 ? 30 : 99); if (gcd(a, n) === 1 && a % n !== 1) break; }
    const ph = phiOf(n), k = r.int(200, 10 ** 6), red = k % ph, v = modPow(a, k, n);
    const q = level === 5 ? T`What are the last two digits of $${a}^{${k}}$? (Give $${a}^{${k}} \text{ mod } 100$.)` : T`Find $${a}^{${k}} \text{ mod } ${n}$.`;
    return prob(q, N(v), [T`$\gcd(${a}, ${n}) = 1$, so Euler's theorem applies with $\varphi(${n}) = ${ph}$.`, T`Reduce the exponent mod $${ph}$.`], [T`$\varphi(${n}) = ${ph}$ and $${k} \equiv ${red} \pmod{${ph}}$.`, T`$${a}^{${k}} \equiv ${a}^{${red}} \equiv ${v} \pmod{${n}}$.`], { a, k, m: n });
  },
};

/* ======================================================= SKILLS */

const sk = (subject, std) => (id, name, topic, gen, keywords = [], params = null) => ({ id, name, grade: "college", subject, topic, std, gen, ...(params ? { params } : {}), keywords });
const c2 = sk("calculus", "COL.CALC2"), c3 = sk("calculus", "COL.CALC3"), de = sk("calculus", "COL.DE"), la = sk("linalg", "COL.LINALG"), st = sk("data", "COL.STAT"), dm = sk("discrete", "COL.DISCRETE"), nt = sk("numtheory", "COL.NUMTHEORY");

export const SKILLS = [
  c2("co-calc2-trig-integrals", "Integrals of trigonometric powers", "Integration techniques", "co.trigInt", ["sine power", "cosine power", "half-angle"]),
  c2("co-calc2-trig-substitution", "Trigonometric substitution", "Integration techniques", "co.trigSub", ["trig substitution", "square root integrals"]),
  c2("co-calc2-partial-fractions", "Partial fractions", "Integration techniques", "co.partialFrac", ["partial fraction decomposition", "rational functions"]),
  c2("co-calc2-improper-integrals", "Improper integrals", "Integration techniques", "co.improper", ["infinite limits", "convergence of integrals"]),
  c2("co-calc2-volumes-revolution", "Volumes of revolution", "Applications of integration", "co.volume", ["disc method", "washer method", "shell method"]),
  c2("co-calc2-arc-length", "Arc length", "Applications of integration", "co.arcLength", ["length of a curve"]),
  c2("co-calc2-sequence-limits", "Limits of sequences", "Sequences and series", "co.seqLimit", ["convergent sequence"]),
  c2("co-calc2-telescoping-series", "Telescoping series", "Sequences and series", "co.telescope", ["partial sums", "cancelling terms"]),
  c2("co-calc2-alternating-series", "Alternating series", "Sequences and series", "co.altSeries", ["alternating series test", "error bound", "conditional convergence"]),
  c2("co-calc2-radius-of-convergence", "Radius and interval of convergence", "Sequences and series", "co.radius", ["power series", "ratio test"]),
  c2("co-calc2-taylor-polynomials", "Taylor polynomials", "Sequences and series", "co.taylorPoly", ["Taylor series", "approximation"]),
  c2("co-calc2-parametric-derivatives", "Derivatives of parametric curves", "Parametric and polar", "co.paramDeriv", ["parametric equations", "dy/dx"]),
  c2("co-calc2-polar-area", "Area in polar coordinates", "Parametric and polar", "co.polarArea", ["polar curves", "cardioid", "rose curve"]),

  c3("co-calc3-partial-derivatives", "Partial derivatives", "Multivariable derivatives", "co.partialDeriv", ["partial derivative", "mixed partials"]),
  c3("co-calc3-gradient", "The gradient", "Multivariable derivatives", "co.gradient", ["gradient vector", "nabla"]),
  c3("co-calc3-directional-derivative", "Directional derivatives", "Multivariable derivatives", "co.dirDeriv", ["directional derivative", "steepest ascent"]),
  c3("co-calc3-tangent-planes", "Tangent planes and linear approximation", "Multivariable derivatives", "co.tangentPlane", ["tangent plane", "linearisation"]),
  c3("co-calc3-critical-points", "Critical points and the second derivative test", "Optimisation", "co.critPoints", ["saddle point", "local extrema", "Hessian"]),
  c3("co-calc3-lagrange", "Lagrange multipliers", "Optimisation", "co.lagrange", ["constrained optimisation", "multiplier"]),
  c3("co-calc3-double-rect", "Double integrals over rectangles", "Multiple integrals", "co.doubleRect", ["iterated integral", "Fubini"]),
  c3("co-calc3-double-region", "Double integrals over general regions", "Multiple integrals", "co.doubleRegion", ["type I region", "variable limits"]),
  c3("co-calc3-triple-integrals", "Triple integrals", "Multiple integrals", "co.tripleBox", ["triple integral", "volume"]),
  c3("co-calc3-div-curl", "Divergence and curl", "Vector calculus", "co.divCurl", ["divergence", "curl", "vector field"]),
  c3("co-calc3-lines-planes", "Lines and planes in space", "Vector geometry", "co.linePlane", ["intersection", "distance to a plane"]),
  c3("co-calc3-plane-equation", "Equation of a plane", "Vector geometry", "co.planeEq", ["normal vector", "three points"]),

  la("co-linalg-projections", "Vector projections", "Vectors", "co.vecProj", ["scalar component", "projection"]),
  la("co-linalg-triple-product", "Scalar triple product", "Vectors", "co.tripleProduct", ["parallelepiped", "coplanar"]),
  la("co-linalg-rref", "Reduced row echelon form", "Matrices", "co.rref", ["Gauss-Jordan", "row reduction", "pivot"]),
  la("co-linalg-system-type", "Number of solutions of a system", "Matrices", "co.systemType", ["consistent", "inconsistent", "free variable"]),
  la("co-linalg-determinant-properties", "Properties of determinants", "Determinants", "co.detProps", ["row operations", "det of a product"]),
  la("co-linalg-inverse-3x3", "Inverse of a 3x3 matrix", "Determinants", "co.inverse3", ["matrix inverse", "cofactor"]),
  la("co-linalg-eigenvectors", "Eigenvectors", "Eigenvalues", "co.eigvec", ["eigenvector", "null space"]),
  la("co-linalg-eigenvalues-3x3", "Eigenvalues of 3x3 matrices", "Eigenvalues", "co.eig3", ["characteristic polynomial", "eigenvalue"]),
  la("co-linalg-diagonalizable", "Diagonalisability", "Eigenvalues", "co.diagonalizable", ["diagonalisable", "multiplicity"]),
  la("co-linalg-matrix-powers", "Powers of matrices", "Eigenvalues", "co.matPower", ["diagonalisation", "matrix power"]),
  la("co-linalg-rank-nullity", "Rank and nullity", "Vector spaces", "co.rankNullity", ["column space", "null space", "dimension"]),
  la("co-linalg-coordinates", "Coordinates in a basis", "Vector spaces", "co.coords", ["basis", "change of basis"]),
  la("co-linalg-orthogonal-projection", "Projection onto a subspace", "Orthogonality", "co.orthProj", ["orthogonal projection", "least distance"]),
  la("co-linalg-gram-schmidt", "Gram-Schmidt process", "Orthogonality", "co.gramSchmidt", ["orthonormal basis", "orthogonalisation"]),
  la("co-linalg-linear-transformations", "Matrices of linear transformations", "Linear transformations", "co.linTransform", ["rotation", "reflection", "shear"]),

  de("co-de-verify-solution", "Checking solutions of differential equations", "First-order equations", "co.odeVerify", ["verify", "substitute"]),
  de("co-de-separable", "Separable equations with initial values", "First-order equations", "co.separable", ["separation of variables", "initial value problem"]),
  de("co-de-linear-first-order", "Linear first-order equations", "First-order equations", "co.linearODE", ["integrating factor"]),
  de("co-de-cooling", "Newton's law of cooling", "First-order equations", "co.cooling", ["cooling", "exponential model"]),
  de("co-de-euler-method", "Euler's method", "First-order equations", "co.euler", ["numerical method", "step size"]),
  de("co-de-equilibria", "Equilibrium solutions and stability", "First-order equations", "co.equilibrium", ["autonomous", "phase line", "logistic"]),
  de("co-de-characteristic-form", "General solutions of second-order equations", "Second-order equations", "co.charForm", ["characteristic equation", "repeated root", "complex roots"]),
  de("co-de-second-order-ivp", "Second-order initial value problems", "Second-order equations", "co.secondOrder", ["constant coefficients", "initial conditions"]),

  st("co-stat-normal-probabilities", "Normal distribution probabilities", "Distributions", "co.normalProb", ["z-score", "bell curve"]),
  st("co-stat-inverse-normal", "Inverse normal problems", "Distributions", "co.invNormal", ["percentile", "cut-off"]),
  st("co-stat-sampling-distributions", "Sampling distributions and the CLT", "Distributions", "co.samplingMean", ["central limit theorem", "standard error"]),
  st("co-stat-poisson", "Poisson distribution", "Distributions", "co.poisson", ["rate", "rare events"]),
  st("co-stat-rv-variance", "Variance of random variables", "Distributions", "co.rvVariance", ["expected value", "standard deviation"]),
  st("co-stat-t-intervals", "Confidence intervals with t", "Inference", "co.tInterval", ["t-distribution", "degrees of freedom"]),
  st("co-stat-proportion-test", "One-proportion z test", "Inference", "co.propTest", ["p-value", "hypothesis test"]),
  st("co-stat-chi-square", "Chi-square goodness of fit", "Inference", "co.chiSquare", ["expected counts", "goodness of fit"]),
  st("co-stat-correlation", "Correlation coefficient", "Regression", "co.correlation", ["Pearson r", "coefficient of determination"]),
  st("co-stat-residuals", "Residuals and least squares", "Regression", "co.residuals", ["residual", "sum of squares"]),

  dm("co-dm-restricted-counting", "Counting with restrictions", "Combinatorics", "co.countRestrict", ["permutations", "circular arrangements"]),
  dm("co-dm-inclusion-exclusion", "Inclusion-exclusion", "Combinatorics", "co.inclExcl", ["union", "divisibility"]),
  dm("co-dm-stars-bars", "Stars and bars", "Combinatorics", "co.starsBars", ["distributions", "integer solutions"]),
  dm("co-dm-recurrence-closed-form", "Solving linear recurrences", "Sequences", "co.recurrence2", ["characteristic equation", "closed form"]),
  dm("co-dm-set-operations", "Set operations", "Sets and logic", "co.setOps", ["union", "intersection", "complement"]),
  dm("co-dm-quantifier-negation", "Negating quantified statements", "Sets and logic", "co.quantNeg", ["for all", "there exists", "negation"]),
  dm("co-dm-relations", "Properties of relations", "Relations and functions", "co.relations", ["reflexive", "transitive", "equivalence class"]),
  dm("co-dm-functions", "One-to-one and onto functions", "Relations and functions", "co.functionsProps", ["injective", "surjective", "bijective"]),
  dm("co-dm-trees", "Trees and spanning trees", "Graph theory", "co.graphTrees", ["tree", "forest", "spanning tree"]),
  dm("co-dm-graph-colouring", "Graph colouring", "Graph theory", "co.chromatic", ["chromatic number", "scheduling"]),
  dm("co-dm-big-o", "Big-O growth rates", "Algorithms", "co.bigO", ["complexity", "asymptotic"]),

  nt("co-nt-extended-euclid", "Extended Euclidean algorithm", "Number theory", "co.extEuclid", ["Bezout", "linear combination"]),
  nt("co-nt-chinese-remainder", "Chinese remainder theorem", "Number theory", "co.crt", ["simultaneous congruences"]),
  nt("co-nt-fermat-euler", "Fermat and Euler theorems", "Number theory", "co.fermatPow", ["modular exponent", "totient"]),
  nt("co-nt-rsa", "RSA encryption", "Cryptography", "co.rsa", ["public key", "private key"]),

  { id: "co-vocab-prek-k", name: "Maths words: pre-K and kindergarten", grade: "k", subject: "counting", topic: "Maths vocabulary", std: "VOCAB.MATH", gen: "co.vocab", params: { from: "prek", to: "k" }, keywords: ["vocabulary", "glossary"] },
  { id: "co-vocab-1-2", name: "Maths words: grades 1 and 2", grade: "2", subject: "number", topic: "Maths vocabulary", std: "VOCAB.MATH", gen: "co.vocab", params: { from: "1", to: "2" }, keywords: ["vocabulary", "glossary"] },
  { id: "co-vocab-3-4", name: "Maths words: grades 3 and 4", grade: "4", subject: "number", topic: "Maths vocabulary", std: "VOCAB.MATH", gen: "co.vocab", params: { from: "3", to: "4" }, keywords: ["vocabulary", "glossary"] },
  { id: "co-vocab-5-6", name: "Maths words: grades 5 and 6", grade: "6", subject: "number", topic: "Maths vocabulary", std: "VOCAB.MATH", gen: "co.vocab", params: { from: "5", to: "6" }, keywords: ["vocabulary", "glossary"] },
  { id: "co-vocab-7-8", name: "Maths words: grades 7 and 8", grade: "8", subject: "algebra", topic: "Maths vocabulary", std: "VOCAB.MATH", gen: "co.vocab", params: { from: "7", to: "8" }, keywords: ["vocabulary", "glossary"] },
  { id: "co-vocab-9-10", name: "Maths words: grades 9 and 10", grade: "10", subject: "algebra", topic: "Maths vocabulary", std: "VOCAB.MATH", gen: "co.vocab", params: { from: "9", to: "10" }, keywords: ["vocabulary", "glossary"] },
  { id: "co-vocab-11-12", name: "Maths words: grades 11 and 12", grade: "12", subject: "trig", topic: "Maths vocabulary", std: "VOCAB.MATH", gen: "co.vocab", params: { from: "11", to: "12" }, keywords: ["vocabulary", "glossary"] },
  { id: "co-vocab-college", name: "Maths words: college", grade: "college", subject: "calculus", topic: "Maths vocabulary", std: "VOCAB.MATH", gen: "co.vocab", params: { from: "college", to: "college" }, keywords: ["vocabulary", "glossary"] },
];

export const GENERATORS = { ...G, "co.vocab": vocabGen(GLOSSARY) };
