// Exact rational + polynomial helpers and a small expression parser for the
// homework helper (engine/solver.js). Pure, no DOM.
//
//   Rationals: Q(n, d), qDec("0.375"), qAdd/qSub/qMul/qDiv/qNeg/qAbs/qPow/qCmp/qEq/qIsInt/qSign
//              Every operation throws on overflow past Number.MAX_SAFE_INTEGER
//              (the solver turns any throw into "not supported" = null).
//   Polynomials (any number of variables, rational coefficients):
//              Map<key, { c: frac, m: { x: 2, y: 1 } }>
//              pConst, pVar, pAdd, pSub, pNeg, pMul, pScale, pPow, pVars, pDeg, pCoeffs,
//              pFromCoeffs, pEval, pEq, pIsZero, pIsConst, pConstVal, pTerms, pTex, pPlain, termsTex
//   Parser:    parse(text) -> AST; evalPoly(ast, opts) -> polynomial; evalQ(ast, env) -> frac
//              astTex(ast, opts) -> TeX of the expression as written (optionally substituting values)
import { frac, gcd, fTex } from "./num.js";

/* ------------------------------------------------------------- rationals */

const SAFE = Number.MAX_SAFE_INTEGER;
function ok(x) { if (!Number.isSafeInteger(x)) throw new Error("overflow"); return x; }
const sm = (a, b) => ok(a * b);
const sa = (a, b) => ok(a + b);

export function Q(n, d = 1) {
  if (typeof n === "object" && n) return n;
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || d === 0) throw new Error("bad rational");
  return frac(n, d);
}
export const ZERO = Object.freeze({ n: 0, d: 1 });
export const ONE = Object.freeze({ n: 1, d: 1 });

// Exact value of a decimal string: "0.375" -> 3/8, "-2.5" -> -5/2, "12" -> 12
export function qDec(s) {
  s = String(s).trim();
  const m = /^([-+]?)(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || (m[2] === "" && !m[3])) throw new Error("bad number " + s);
  const digits = (m[2] || "0") + (m[3] || "");
  if (digits.replace(/^0+/, "").length > 15) throw new Error("too many digits");
  const n = Number(digits) * (m[1] === "-" ? -1 : 1);
  const d = 10 ** (m[3] || "").length;
  return Q(n, d);
}
export function qAdd(a, b) {
  const g = gcd(a.d, b.d) || 1;
  return frac(sa(sm(a.n, b.d / g), sm(b.n, a.d / g)), sm(a.d / g, b.d));
}
export const qNeg = (a) => ({ n: a.n === 0 ? 0 : -a.n, d: a.d });
export const qSub = (a, b) => qAdd(a, qNeg(b));
export function qMul(a, b) {
  if (a.n === 0 || b.n === 0) return ZERO;
  const g1 = gcd(a.n, b.d) || 1, g2 = gcd(b.n, a.d) || 1;
  return frac(sm(a.n / g1, b.n / g2), sm(a.d / g2, b.d / g1));
}
export function qDiv(a, b) {
  if (b.n === 0) throw new Error("division by zero");
  return qMul(a, { n: b.n < 0 ? -b.d : b.d, d: Math.abs(b.n) });
}
export const qAbs = (a) => ({ n: Math.abs(a.n), d: a.d });
export const qSign = (a) => Math.sign(a.n);
export const qCmp = (a, b) => qSign(qSub(a, b));
export const qEq = (a, b) => a.n === b.n && a.d === b.d;
export const qIsInt = (a) => a.d === 1;
export const qInv = (a) => qDiv(ONE, a);
export function qPow(a, k) {
  if (!Number.isInteger(k)) throw new Error("non-integer power");
  if (Math.abs(k) > 200) throw new Error("power too large");
  let r = ONE;
  for (let i = 0; i < Math.abs(k); i++) r = qMul(r, a);
  if (k < 0) return qInv(r);
  return r;
}
export const qVal = (a) => a.n / a.d;

// Integer k-th root if exact, else null.
export function iroot(n, k) {
  if (n < 0) { if (k % 2 === 0) return null; const r = iroot(-n, k); return r === null ? null : -r; }
  if (n < 2) return n;
  let r = Math.round(Math.pow(n, 1 / k));
  for (let c = Math.max(0, r - 2); c <= r + 2; c++) {
    let p = 1;
    for (let i = 0; i < k; i++) p *= c;
    if (p === n) return c;
  }
  return null;
}
export const isSquare = (n) => iroot(n, 2) !== null;

/* ------------------------------------------------------------- polynomials */

function mkey(m) { return Object.keys(m).sort().map((v) => v + "^" + m[v]).join("*"); }
export function pConst(c) { const P = new Map(); c = Q(c); if (c.n !== 0) P.set("", { c, m: {} }); return P; }
export function pVar(v) { const P = new Map(); P.set(v + "^1", { c: ONE, m: { [v]: 1 } }); return P; }
export function pMono(c, m) { const P = new Map(); c = Q(c); const mm = {}; for (const v in m) if (m[v]) mm[v] = m[v]; if (c.n) P.set(mkey(mm), { c, m: mm }); return P; }
function addInto(P, c, m) {
  const k = mkey(m);
  const cur = P.get(k);
  const nc = cur ? qAdd(cur.c, c) : c;
  if (nc.n === 0) P.delete(k); else P.set(k, { c: nc, m });
}
export function pAdd(A, B) { const P = new Map(A); for (const { c, m } of B.values()) addInto(P, c, m); return P; }
export function pNeg(A) { const P = new Map(); for (const [k, { c, m }] of A) P.set(k, { c: qNeg(c), m }); return P; }
export const pSub = (A, B) => pAdd(A, pNeg(B));
export function pScale(A, f) { f = Q(f); const P = new Map(); if (f.n === 0) return P; for (const [k, { c, m }] of A) P.set(k, { c: qMul(c, f), m }); return P; }
export function pMul(A, B) {
  const P = new Map();
  for (const a of A.values()) for (const b of B.values()) {
    const m = { ...a.m };
    for (const v in b.m) m[v] = (m[v] || 0) + b.m[v];
    addInto(P, qMul(a.c, b.c), m);
  }
  return P;
}
export function pPow(A, k) {
  if (!Number.isInteger(k) || k < 0 || k > 30) throw new Error("bad exponent");
  let P = pConst(1);
  for (let i = 0; i < k; i++) P = pMul(P, A);
  return P;
}
export const pIsZero = (A) => A.size === 0;
export const pIsConst = (A) => A.size === 0 || (A.size === 1 && A.has(""));
export const pConstVal = (A) => (A.get("") ? A.get("").c : ZERO);
export function pVars(A) { const s = new Set(); for (const { m } of A.values()) for (const v in m) s.add(v); return [...s].sort(); }
export function pDeg(A, v) {
  let d = A.size ? 0 : -Infinity;
  for (const { m } of A.values()) {
    const e = v ? m[v] || 0 : Object.values(m).reduce((s, x) => s + x, 0);
    if (e > d) d = e;
  }
  return d;
}
// Univariate coefficients low -> high (fractions). Throws if other variables appear.
export function pCoeffs(A, v) {
  const deg = Math.max(0, pDeg(A, v));
  const out = Array.from({ length: deg + 1 }, () => ZERO);
  for (const { c, m } of A.values()) {
    for (const w in m) if (w !== v) throw new Error("extra variable");
    out[m[v] || 0] = c;
  }
  return out;
}
export function pFromCoeffs(arr, v) { // low -> high
  let P = new Map();
  arr.forEach((c, k) => { c = Q(c); if (c.n) P = pAdd(P, pMono(c, k ? { [v]: k } : {})); });
  return P;
}
export function pEval(A, env) {
  let s = ZERO;
  for (const { c, m } of A.values()) {
    let t = c;
    for (const v in m) { if (!(v in env)) throw new Error("unbound " + v); t = qMul(t, qPow(Q(env[v]), m[v])); }
    s = qAdd(s, t);
  }
  return s;
}
export function pEq(A, B) { return pIsZero(pSub(A, B)); }
export function pDiff(A, v) {
  let P = new Map();
  for (const { c, m } of A.values()) {
    const e = m[v] || 0;
    if (!e) continue;
    const mm = { ...m, [v]: e - 1 };
    P = pAdd(P, pMono(qMul(c, Q(e)), mm));
  }
  return P;
}
export function pInteg(A, v) {
  let P = new Map();
  for (const { c, m } of A.values()) {
    const e = m[v] || 0;
    P = pAdd(P, pMono(qDiv(c, Q(e + 1)), { ...m, [v]: e + 1 }));
  }
  return P;
}
// Terms in display order: higher total degree first, then alphabetical variable powers.
export function pTerms(A) {
  const arr = [...A.values()];
  const tot = (m) => Object.values(m).reduce((s, x) => s + x, 0);
  const vs = pVars(A);
  arr.sort((p, q) => {
    const d = tot(q.m) - tot(p.m);
    if (d) return d;
    for (const v of vs) { const e = (q.m[v] || 0) - (p.m[v] || 0); if (e) return e; }
    return 0;
  });
  return arr;
}
export function monoTex(m) {
  return Object.keys(m).sort().map((v) => (m[v] === 1 ? v : `${v}^{${m[v]}}`)).join("");
}
function monoPlain(m) {
  return Object.keys(m).sort().map((v) => (m[v] === 1 ? v : `${v}^${m[v]}`)).join("");
}
// One term's body without sign: "3x^{2}", "x", "\frac{1}{2}y", "5"
export function termBody(c, m, num = fTex) {
  const a = qAbs(c);
  const vars = monoTex(m);
  if (!vars) return num(a);
  if (a.n === 1 && a.d === 1) return vars;
  return num(a) + vars;
}
// Signed list of terms, not collected: [{c,m},...] -> "x^{2} - 3x + 2x - 6"
export function termsTex(list, num = fTex) {
  if (!list.length) return "0";
  return list.map((t, i) => {
    const neg = t.c.n < 0;
    const body = termBody(t.c, t.m, num);
    if (i === 0) return (neg ? "-" : "") + body;
    return (neg ? " - " : " + ") + body;
  }).join("");
}
export const pTex = (A, num = fTex) => termsTex(pTerms(A), num);
export function pPlain(A, num) {
  num = num || ((f) => (f.d === 1 ? String(f.n) : `${f.n}/${f.d}`));
  const ts = pTerms(A);
  if (!ts.length) return "0";
  return ts.map((t, i) => {
    const neg = t.c.n < 0, a = qAbs(t.c), vars = monoPlain(t.m);
    let body;
    if (!vars) body = num(a);
    else if (a.n === 1 && a.d === 1) body = vars;
    else body = (a.d === 1 ? num(a) : `(${num(a)})`) + vars;
    return i === 0 ? (neg ? "-" : "") + body : (neg ? " - " : " + ") + body;
  }).join("");
}

/* ------------------------------------------------------------- parser */

const FNS = ["sqrt", "cbrt", "abs"];
export function tokenize(src) {
  const s = String(src);
  const toks = [];
  let i = 0, bars = 0;
  const push = (t) => { t.i = toks.length; toks.push(t); };
  const valueEnd = () => { const p = toks[toks.length - 1]; return p && (p.k === "num" || p.k === "var" || (p.k === "op" && p.v === ")")); };
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const rest = s.slice(i);
    let m;
    if ((m = /^(\d+(?:\.\d+)?|\.\d+)/.exec(rest))) { push({ k: "num", raw: m[1] }); i += m[1].length; continue; }
    if ((m = /^[a-z]+/.exec(rest))) {
      let w = m[0];
      i += w.length;
      if (FNS.includes(w)) { push({ k: "fn", v: w }); continue; }
      if (w.length > 2) throw new Error("unknown word " + w);
      for (const ch of w) push({ k: "var", v: ch });
      continue;
    }
    if (c === "|") {
      if (bars > 0 && valueEnd()) { push({ k: "op", v: ")", bar: true }); bars--; }
      else { push({ k: "fn", v: "abs" }); push({ k: "op", v: "(", bar: true }); bars++; }
      i++; continue;
    }
    if ("([{".includes(c)) { push({ k: "op", v: "(" }); i++; continue; }
    if (")]}".includes(c)) { push({ k: "op", v: ")" }); i++; continue; }
    if (c === "÷") { push({ k: "op", v: "/", obelus: true }); i++; continue; }
    if ("+-*/^".includes(c)) { push({ k: "op", v: c }); i++; continue; }
    throw new Error("bad character " + c);
  }
  return toks;
}

export function parse(src) {
  const toks = tokenize(src);
  if (!toks.length) throw new Error("empty");
  let p = 0;
  const peek = () => toks[p];
  const isOp = (t, v) => t && t.k === "op" && t.v === v;
  const starts = (t) => t && (t.k === "num" || t.k === "var" || t.k === "fn" || isOp(t, "("));
  function expr() {
    let a = term();
    for (;;) {
      const t = peek();
      if (isOp(t, "+") || isOp(t, "-")) { p++; const b = term(); a = { t: t.v === "+" ? "add" : "sub", a, b, pos: t.i }; }
      else return a;
    }
  }
  function term() {
    let a = factor();
    for (;;) {
      const t = peek();
      if (isOp(t, "*") || isOp(t, "/")) {
        p++;
        const b = factor();
        a = { t: t.v === "*" ? "mul" : "div", a, b, pos: t.i, obelus: !!t.obelus };
      } else if (starts(t)) {
        const prev = toks[p - 1];
        if (t.k === "num" && !(isOp(prev, ")"))) throw new Error("two numbers in a row");
        const b = factor();
        a = { t: "mul", a, b, pos: t.i - 0.5, imp: true };
      } else return a;
    }
  }
  function factor() {
    const t = peek();
    if (isOp(t, "-")) { p++; return { t: "neg", a: factor(), pos: t.i }; }
    if (isOp(t, "+")) { p++; return factor(); }
    return power();
  }
  function power() {
    const b = primary();
    const t = peek();
    if (isOp(t, "^")) { p++; const e = factor(); return { t: "pow", a: b, b: e, pos: t.i }; }
    return b;
  }
  function primary() {
    const t = peek();
    if (!t) throw new Error("unexpected end");
    if (t.k === "num") { p++; return { t: "num", v: qDec(t.raw), dec: t.raw.includes("."), raw: t.raw, pos: t.i }; }
    if (t.k === "var") { p++; return { t: "var", v: t.v, pos: t.i }; }
    if (t.k === "fn") {
      p++;
      const arg = isOp(peek(), "(") ? primary() : power();
      return { t: "fn", f: t.v, a: arg.t === "paren" ? arg.a : arg, pos: t.i };
    }
    if (isOp(t, "(")) {
      p++;
      const e = expr();
      if (!isOp(peek(), ")")) throw new Error("missing )");
      p++;
      return { t: "paren", a: e, pos: t.i };
    }
    throw new Error("unexpected " + (t.v || t.raw));
  }
  const ast = expr();
  if (p !== toks.length) throw new Error("trailing input");
  return ast;
}

export function walk(n, f) {
  if (!n || typeof n !== "object") return;
  f(n);
  if (n.a) walk(n.a, f);
  if (n.b) walk(n.b, f);
}
export function astHas(n, pred) { let hit = false; walk(n, (x) => { if (pred(x)) hit = true; }); return hit; }
export const astVars = (n) => { const s = new Set(); walk(n, (x) => { if (x.t === "var") s.add(x.v); }); return [...s].sort(); };
export const astHasDecimal = (n) => astHas(n, (x) => x.t === "num" && x.dec);
export const strip = (n) => (n && n.t === "paren" ? strip(n.a) : n);
export const clone = (n) => JSON.parse(JSON.stringify(n));

// AST -> polynomial. opts.abs(innerAst) may supply a polynomial for |...|.
export function evalPoly(n, opts = {}) {
  switch (n.t) {
    case "num": return pConst(n.v);
    case "var": return pVar(n.v);
    case "paren": return evalPoly(n.a, opts);
    case "neg": return pNeg(evalPoly(n.a, opts));
    case "add": return pAdd(evalPoly(n.a, opts), evalPoly(n.b, opts));
    case "sub": return pSub(evalPoly(n.a, opts), evalPoly(n.b, opts));
    case "mul": return pMul(evalPoly(n.a, opts), evalPoly(n.b, opts));
    case "div": {
      const d = evalPoly(n.b, opts);
      if (!pIsConst(d) || pIsZero(d)) throw new Error("division by a non-constant");
      return pScale(evalPoly(n.a, opts), qInv(pConstVal(d)));
    }
    case "pow": {
      const e = evalPoly(n.b, opts);
      if (!pIsConst(e)) throw new Error("variable exponent");
      const k = pConstVal(e);
      if (k.d !== 1 || k.n < 0) throw new Error("bad exponent");
      return pPow(evalPoly(n.a, opts), k.n);
    }
    case "fn":
      if (n.f === "abs" && opts.abs) return opts.abs(n.a);
      throw new Error("function not supported here");
  }
  throw new Error("bad node");
}

// AST -> exact rational (variables from env).
export function evalQ(n, env = {}) {
  switch (n.t) {
    case "num": return n.v;
    case "var": if (!(n.v in env)) throw new Error("unbound " + n.v); return Q(env[n.v]);
    case "paren": return evalQ(n.a, env);
    case "neg": return qNeg(evalQ(n.a, env));
    case "add": return qAdd(evalQ(n.a, env), evalQ(n.b, env));
    case "sub": return qSub(evalQ(n.a, env), evalQ(n.b, env));
    case "mul": return qMul(evalQ(n.a, env), evalQ(n.b, env));
    case "div": return qDiv(evalQ(n.a, env), evalQ(n.b, env));
    case "pow": {
      const b = evalQ(n.a, env), e = evalQ(n.b, env);
      if (e.d !== 1) throw new Error("fractional exponent");
      if (b.n === 0 && e.n <= 0) throw new Error("0 to a non-positive power");
      return qPow(b, e.n);
    }
    case "fn": {
      const v = evalQ(n.a, env);
      if (n.f === "abs") return qAbs(v);
      const k = n.f === "sqrt" ? 2 : 3;
      if (k === 2 && v.n < 0) throw new Error("negative square root");
      const rn = iroot(v.n, k), rd = iroot(v.d, k);
      if (rn === null || rd === null) throw new Error("irrational root");
      return Q(rn, rd);
    }
  }
  throw new Error("bad node");
}

// TeX of an AST as written.
//   o.num(frac) -> TeX number formatter (default fTex)
//   o.arith     -> show * as \times and / as \div (else \cdot and \frac)
//   o.sub       -> { x: frac } substitute values for variables
export function astTex(n, o = {}) {
  const num = o.num || fTex;
  const isSub = (x) => x.t === "var" && o.sub && x.v in o.sub;
  const numLike = (x) => x.t === "num" || isSub(x);
  const valOf = (x) => (x.t === "num" ? x.v : o.sub[x.v]);
  const numText = (x) => (x.t === "num" ? (x.tex ? x.tex : x.dec && x.v.n >= 0 ? x.raw : num(x.v)) : num(o.sub[x.v]));
  function tx(x, lead) {
    switch (x.t) {
      case "num": case "var": {
        if (x.t === "var" && !isSub(x)) return x.v;
        const s = numText(x);
        return valOf(x).n < 0 && !lead ? `(${s})` : s;
      }
      case "paren": return "(" + tx(x.a, true) + ")";
      case "neg": return "-" + (isSub(x.a) ? `(${numText(x.a)})` : tx(x.a, false));
      case "add": return tx(x.a, lead) + " + " + tx(x.b, false);
      case "sub": return tx(x.a, lead) + " - " + tx(x.b, false);
      case "mul": {
        let L = tx(x.a, lead);
        if (x.imp && isSub(x.a) && o.sub[x.a.v].n < 0) L = `(${numText(x.a)})`;
        if (x.imp) {
          if (numLike(x.b)) {
            if (o.arith) return L + " \\times " + tx(x.b, false);
            return L + "(" + numText(x.b) + ")";
          }
          if (numLike(x.a) && x.b.t === "var") return L + x.b.v;
          if (x.b.t === "pow" && numLike(strip(x.b.a)) && x.b.a.t !== "paren") return L + (o.arith ? " \\times " : " \\cdot ") + tx(x.b, false);
          return L + tx(x.b, false);
        }
        return L + (o.arith ? " \\times " : " \\cdot ") + tx(x.b, false);
      }
      case "div":
        if (o.arith) return tx(x.a, lead) + " \\div " + tx(x.b, false);
        return `\\frac{${tx(strip(x.a), true)}}{${tx(strip(x.b), true)}}`;
      case "pow": {
        let base = tx(x.a, false);
        if (numLike(x.a)) { const v = valOf(x.a); if (v.n < 0 || v.d !== 1) base = `(${numText(x.a)})`; }
        else if (x.a.t === "var") base = x.a.v;
        return base + "^{" + tx(strip(x.b), true) + "}";
      }
      case "fn":
        if (x.f === "abs") return "|" + tx(x.a, true) + "|";
        if (x.f === "sqrt") return "\\sqrt{" + tx(x.a, true) + "}";
        return "\\sqrt[3]{" + tx(x.a, true) + "}";
    }
    throw new Error("bad node");
  }
  return tx(n, true);
}
