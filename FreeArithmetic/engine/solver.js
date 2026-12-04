// On-device "homework helper": step-by-step solutions for problems a learner types.
// Pure module (no DOM).
//
//   solve(text)  -> null | { family, title, steps: [markup], answer: markup, answerPlain, check?: markup }
//   detect(text) -> family id | null
//   FAMILIES     -> [{ id, name, examples: [...] }]   (tappable examples in the UI)
//
// Markup = plain text with TeX-subset maths between $...$ (engine/contract.js section 4).
// Everything is exact (rational arithmetic, exact radicals). Anything that is not
// confidently supported returns null instead of a guess.
import { gcd, lcm, isPrime, divisors, fTex, fStr, fMixedTex, fMixedStr, texFrac, polyTex, fmt } from "./num.js";
import {
  Q, ZERO, ONE, qDec, qAdd, qSub, qMul, qDiv, qNeg, qAbs, qPow, qCmp, qEq, qInv, qVal, iroot, isSquare,
  pConst, pVar, pMono, pAdd, pSub, pNeg, pMul, pScale, pIsZero, pIsConst, pConstVal, pVars, pDeg,
  pCoeffs, pFromCoeffs, pEval, pEq, pDiff, pInteg, pTerms, pTex, pPlain, termsTex, termBody, monoTex,
  parse, evalPoly, evalQ, astTex, astHas, astVars, astHasDecimal, strip, clone,
} from "./poly.js";

/* =============================================================== families */

export const FAMILIES = [
  { id: "arithmetic", name: "Order of operations", examples: ["12 * (3 + 4) - 6 / 2", "2 + 3 * 4^2", "(5 - 8) * 2 + 1/2"] },
  { id: "fractions", name: "Fraction & mixed-number arithmetic", examples: ["1/2 + 3/4", "1 3/4 + 2 1/2", "2/3 ÷ 4/9", "5/6 - 1/4"] },
  { id: "simplify-fraction", name: "Simplify a fraction", examples: ["simplify 6/8", "reduce 42/56"] },
  { id: "decimal-fraction", name: "Decimals ↔ fractions", examples: ["convert 0.375 to a fraction", "3/8 to decimal", "2/3 as a decimal"] },
  { id: "percent", name: "Percentages", examples: ["15% of 80", "what percent is 12 of 48", "12 is 25% of what", "percent change from 40 to 50"] },
  { id: "gcd-lcm", name: "GCD & LCM", examples: ["gcd 84 36", "lcm of 4 and 6", "gcf of 12, 18 and 30"] },
  { id: "prime-factors", name: "Prime factorisation", examples: ["prime factorization of 360", "prime factors of 1001"] },
  { id: "radicals", name: "Simplify square roots", examples: ["sqrt(72)", "simplify √200", "cube root of 54"] },
  { id: "powers", name: "Powers", examples: ["2^10", "(-3)^4", "2^-3", "(2/3)^3"] },
  { id: "linear", name: "Linear equations", examples: ["2x + 3 = 11", "solve 3(x-2) = 2x + 5", "x/2 + 1/3 = 5/6"] },
  { id: "inequality", name: "Linear inequalities", examples: ["3x - 7 > 5", "-2x + 1 <= 9"] },
  { id: "absolute", name: "Absolute-value equations", examples: ["solve |2x-1| = 5", "3|x + 2| - 4 = 8"] },
  { id: "quadratic", name: "Quadratic equations", examples: ["x^2 - 5x + 6 = 0", "2x^2 + 3x - 2 = 0", "x^2 + 4x + 1 = 0", "x^2 + 2x + 5 = 0"] },
  { id: "polynomial-equation", name: "Polynomial equations", examples: ["x^3 - 6x^2 + 11x - 6 = 0", "x^3 = 4x"] },
  { id: "system", name: "Systems of two linear equations", examples: ["2x + 3y = 12 and x - y = 1", "y = 2x + 1, y = -x + 7"] },
  { id: "expand", name: "Expand brackets", examples: ["expand (x+2)(x-3)", "expand (2x - 1)^2", "expand 3x(x^2 - 4)"] },
  { id: "factor", name: "Factor polynomials", examples: ["factor x^2+7x+12", "factor 6x^2 + 11x - 10", "factor x^2 - 9", "factor 2x^3 - 8x"] },
  { id: "simplify", name: "Simplify expressions", examples: ["simplify 3x + 2 - x + 5", "simplify 2(x + 3) - 4(x - 1)"] },
  { id: "derivative", name: "Derivatives of polynomials", examples: ["derivative of 3x^4 - 2x + 1", "d/dx x^3", "derivative of (x^2+1)(x-3)"] },
  { id: "integral", name: "Integrals of polynomials", examples: ["integrate 3x^2+2", "integrate x^2 from 0 to 3"] },
  { id: "points", name: "Slope, distance & midpoint", examples: ["slope of (1,2) and (4,8)", "distance between (1,2) and (4,6)", "midpoint of (-2,3) and (4,7)", "equation of the line through (1,2) and (3,6)"] },
  { id: "stats", name: "Mean, median, mode & range", examples: ["mean of 3, 5, 7, 10", "median 4 8 1 9", "mode of 2, 3, 3, 5", "range of 12, 4, 9"] },
  { id: "logarithm", name: "Logarithms", examples: ["log base 2 of 32", "log(1000)", "log_4 8"] },
  { id: "exponential", name: "Exponential equations (same base)", examples: ["2^(x) = 32", "3^(2x - 1) = 27", "4^x = 8"] },
];
const TITLES = {
  arithmetic: "Evaluate using the order of operations",
  fractions: "Fraction arithmetic",
  "simplify-fraction": "Simplify a fraction",
  "decimal-fraction": "Convert between decimals and fractions",
  percent: "Percentage problem",
  "gcd-lcm": "Greatest common divisor / least common multiple",
  "prime-factors": "Prime factorisation",
  radicals: "Simplify a root",
  powers: "Evaluate a power",
  linear: "Solve a linear equation",
  inequality: "Solve a linear inequality",
  absolute: "Solve an absolute-value equation",
  quadratic: "Solve a quadratic equation",
  "polynomial-equation": "Solve a polynomial equation",
  system: "Solve a system of linear equations",
  expand: "Expand and simplify",
  factor: "Factor the polynomial",
  simplify: "Simplify the expression",
  derivative: "Differentiate",
  integral: "Integrate",
  points: "Coordinate geometry",
  stats: "Statistics",
  logarithm: "Evaluate a logarithm",
  exponential: "Solve an exponential equation",
};

/* =============================================================== display */

let DEC = false; // show terminating results as decimals (when the problem itself used decimals)

function decStr(f) {
  f = Q(f);
  let d = f.d, e2 = 0, e5 = 0;
  while (d % 2 === 0) { d /= 2; e2++; }
  while (d % 5 === 0) { d /= 5; e5++; }
  if (d !== 1) return null;
  const k = Math.max(e2, e5);
  if (k > 15) return null;
  const N = Math.abs(f.n) * 2 ** (k - e2) * 5 ** (k - e5);
  if (!Number.isSafeInteger(N)) return null;
  let s = String(N);
  if (k > 0) { s = s.padStart(k + 1, "0"); s = s.slice(0, -k) + "." + s.slice(-k); }
  return (f.n < 0 ? "-" : "") + s;
}
const T = (f) => { f = Q(f); if (DEC) { const s = decStr(f); if (s !== null) return s; } return fTex(f); };
const PL = (f) => { f = Q(f); if (DEC) { const s = decStr(f); if (s !== null) return s; } return fStr(f); };
const pn = (f) => (Q(f).n < 0 ? `(${T(f)})` : T(f)); // number, bracketed if negative
const approx = (x) => fmt(typeof x === "number" ? x : qVal(x), 4);
const $ = (s) => "$" + s + "$";
const OPT = { "=": "=", "<": "<", ">": ">", "<=": "\\le", ">=": "\\ge" };
const FLIP = { "=": "=", "<": ">", ">": "<", "<=": ">=", ">=": "<=" };
const PT = (P) => pTex(P, T);
const eqT = (L, op, R) => `${PT(L)} ${OPT[op]} ${PT(R)}`;
const plainPoly = (P) => pPlain(P, PL);
// Fraction answer with mixed-number form when improper.
function fracAns(f) {
  f = Q(f);
  if (DEC) { const s = decStr(f); if (s !== null) return { tex: s, plain: s }; }
  if (f.d !== 1 && Math.abs(f.n) > f.d) return { tex: `${fTex(f)} = ${fMixedTex(f)}`, plain: `${fStr(f)} = ${fMixedStr(f)}` };
  return { tex: fTex(f), plain: fStr(f) };
}
function cmpOp(a, op, b) {
  const c = qCmp(a, b);
  return op === "=" ? c === 0 : op === "<" ? c < 0 : op === ">" ? c > 0 : op === "<=" ? c <= 0 : c >= 0;
}
function result(family, steps, answer, answerPlain, check) {
  const r = { family, title: TITLES[family], steps, answer, answerPlain };
  if (check) r.check = check;
  return r;
}
// Value of a polynomial with a number substituted, as TeX: 3x^2 - x at x=2 -> "3(2)^{2} - (2)"
function polySubTex(P, env) {
  const ts = pTerms(P);
  if (!ts.length) return "0";
  return ts.map((t, i) => {
    const neg = t.c.n < 0, a = qAbs(t.c);
    const vars = Object.keys(t.m).sort();
    let body;
    if (!vars.length) body = T(a);
    else {
      body = (a.n === 1 && a.d === 1 ? "" : T(a)) + vars.map((v) => `(${T(env[v])})` + (t.m[v] > 1 ? `^{${t.m[v]}}` : "")).join("");
    }
    return i === 0 ? (neg ? "-" : "") + body : (neg ? " - " : " + ") + body;
  }).join("");
}
// A side of an equation shown with values substituted, then its value.
function subLine(ast, env) {
  const v = evalQ(ast, env);
  const s = astTex(ast, { sub: env, num: T });
  return s === T(v) ? s : `${s} = ${T(v)}`;
}
const isSum = (n) => n && (n.t === "add" || n.t === "sub");
function needsExpand(ast) {
  return astHas(ast, (x) =>
    (x.t === "mul" && (isSum(strip(x.a)) || isSum(strip(x.b)))) ||
    (x.t === "pow" && isSum(strip(x.a))) ||
    (x.t === "div" && isSum(strip(x.a))) ||
    (x.t === "neg" && isSum(strip(x.a))));
}

/* =============================================================== normalise */

const SUPS = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-", "⁺": "+" };
const SUBS = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9" };
const VULGAR = { "½": "1/2", "⅓": "1/3", "⅔": "2/3", "¼": "1/4", "¾": "3/4", "⅕": "1/5", "⅖": "2/5", "⅗": "3/5", "⅘": "4/5", "⅙": "1/6", "⅚": "5/6", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8" };
const FILLER = /^(?:please|pls|can you|could you|would you|help me(?: to)?|i need to|how do i|how do you|how to|what is|what's|whats|what are|calculate|compute|evaluate|work out|find|determine|show me|tell me|give me|the value of|the answer to|the)\b\s*[:,]?\s*/;

export function normalize(text) {
  let s = String(text == null ? "" : text);
  if (s.length > 400) return "";
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (m) => "^" + [...m].map((c) => SUPS[c]).join(""));
  s = s.replace(/[₀₁₂₃₄₅₆₇₈₉]+/g, (m) => "_" + [...m].map((c) => SUBS[c]).join(""));
  s = s.replace(/(\d)\s*([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/g, (_, d, v) => `${d} ${VULGAR[v]}`);
  s = s.replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/g, (v) => VULGAR[v]);
  s = s.replace(/[⁄∕]/g, "/").replace(/[−–—‒]/g, "-").replace(/[×✕✖·∙⋅]/g, "*").replace(/[’′‘`]/g, "'");
  s = s.replace(/√/g, " sqrt ").replace(/∛/g, " cbrt ").replace(/≤|=<|⩽/g, "<=").replace(/≥|=>|⩾/g, ">=").replace(/∫/g, " integral of ");
  s = s.replace(/[“”"]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  s = s.replace(/[?!]+$/, "").replace(/\.+$/, "").trim();
  for (let i = 0; i < 6; i++) { const t = s.replace(FILLER, ""); if (t === s) break; s = t; }
  return s.trim();
}

/* =============================================================== number helpers */

function factorExp(n) {
  const out = [];
  for (let p = 2; p * p <= n; p++) {
    if (n % p === 0) { let e = 0; while (n % p === 0) { n /= p; e++; } out.push([p, e]); }
  }
  if (n > 1) out.push([n, 1]);
  return out;
}
const fexpTex = (fe) => (fe.length ? fe.map(([p, e]) => (e > 1 ? `${p}^{${e}}` : `${p}`)).join(" \\times ") : "1");
const fexpPlain = (fe) => (fe.length ? fe.map(([p, e]) => (e > 1 ? `${p}^${e}` : `${p}`)).join(" × ") : "1");
const NUM = "-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)";
const QN = "-?\\d+(?:\\.\\d+)?(?:\\s*\\/\\s*\\d+)?";
function qOf(str) {
  str = str.replace(/\s+/g, "");
  if (str.includes("/")) { const [a, b] = str.split("/"); return qDiv(qDec(a), qDec(b)); }
  return qDec(str);
}
// q > 0 written as r^k with r > 1 as small as possible (r may be a fraction). q = 1 -> { r: null, k: 0 }
function toPow(q) {
  if (q.n <= 0) return null;
  if (q.n === 1 && q.d === 1) return { r: null, k: 0 };
  let sign = 1;
  if (q.n < q.d) { q = qInv(q); sign = -1; }
  for (let k = 50; k >= 1; k--) {
    const a = iroot(q.n, k), b = iroot(q.d, k);
    if (a !== null && b !== null && (a > 1 || b > 1)) return { r: Q(a, b), k: sign * k };
  }
  return null;
}

/* =============================================================== 1. arithmetic */

function opStepTex(t, a, b) {
  const L = T(a), R = pn(b);
  const r = t === "add" ? qAdd(a, b) : t === "sub" ? qSub(a, b) : t === "mul" ? qMul(a, b) : t === "div" ? qDiv(a, b) : null;
  if (t === "pow") {
    const v = evalQ({ t: "pow", a: { t: "num", v: a }, b: { t: "num", v: b } });
    const base = a.n < 0 || a.d !== 1 ? `(${T(a)})` : T(a);
    let mid = "";
    if (b.d === 1 && b.n >= 2 && b.n <= 5) mid = " = " + Array(b.n).fill(base).join(" \\times ");
    if (b.n < 0) mid = ` = \\frac{1}{${base}^{${-b.n}}}`;
    return `${base}^{${T(b)}}${mid} = ${T(v)}`;
  }
  const sym = { add: "+", sub: "-", mul: "\\times", div: "\\div" }[t];
  let mid = "";
  if (!DEC && (t === "add" || t === "sub") && (a.d !== 1 || b.d !== 1) && a.d !== b.d) {
    const L2 = lcm(a.d, b.d);
    const na = a.n * (L2 / a.d), nb = b.n * (L2 / b.d), nr = t === "add" ? na + nb : na - nb;
    mid = ` = ${texFrac(na, L2)} ${sym} ${nb < 0 ? `(${texFrac(nb, L2)})` : texFrac(nb, L2)} = ${texFrac(nr, L2)}`;
  } else if (!DEC && (t === "add" || t === "sub") && a.d !== 1 && a.d === b.d) {
    const nr = t === "add" ? a.n + b.n : a.n - b.n;
    mid = ` = ${texFrac(nr, a.d)}`;
  } else if (!DEC && t === "mul" && (a.d !== 1 || b.d !== 1)) {
    mid = ` = \\frac{${pn(Q(a.n))} \\times ${pn(Q(b.n))}}{${a.d} \\times ${b.d}}`;
  } else if (!DEC && t === "div" && b.n !== 0 && (a.d !== 1 || b.d !== 1)) {
    mid = ` = ${T(a)} \\times ${pn(qInv(b))}`;
  }
  const rt = T(r);
  if (mid.endsWith(" = " + rt)) mid = mid.slice(0, -(" = " + rt).length);
  return `${L} ${sym} ${R}${mid} = ${rt}`;
}

function tidy(n) {
  if (!n || typeof n !== "object") return n;
  if (n.a) n.a = tidy(n.a);
  if (n.b) n.b = tidy(n.b);
  if (n.t === "paren" && n.a.t === "num") return n.a;
  if (n.t === "neg" && n.a.t === "num") return { t: "num", v: qNeg(n.a.v), pos: n.pos };
  return n;
}

function hArith(s) {
  if (/=|<|>/.test(s)) return null;
  s = s.replace(/(\d|\))\s*x\s*(?=[\d(])/g, "$1*").replace(/\btimes\b/g, "*").replace(/\bplus\b/g, "+").replace(/\bminus\b/g, "-").replace(/\bdivided by\b/g, "÷");
  if (/[a-z]/.test(s.replace(/sqrt|cbrt|abs/g, ""))) return null;
  let ast = parse(s);
  DEC = astHasDecimal(ast);
  // a/b of two whole numbers that is not a whole number is read as a fraction
  (function lit(n) {
    if (!n || typeof n !== "object") return;
    for (const k of ["a", "b"]) {
      const c = n[k];
      if (c && c.t === "div" && !c.obelus && c.a.t === "num" && c.b.t === "num" && !c.a.dec && !c.b.dec && c.b.v.n !== 0 && c.a.v.n % c.b.v.n !== 0) {
        n[k] = { t: "num", v: qDiv(c.a.v, c.b.v), tex: texFrac(c.a.v.n, c.b.v.n), pos: c.pos };
      } else lit(c);
    }
  })({ a: ast });
  ast = tidy(ast);
  if (ast.t === "num") return null;
  const steps = [];
  const show = (n) => astTex(n, { arith: true, num: T });
  steps.push(`Follow the order of operations: brackets first, then exponents (powers and roots), then multiplication and division from left to right, then addition and subtraction from left to right. Start with $${show(ast)}$.`);
  const PREC = { fn: 4, pow: 3, mul: 2, div: 2, add: 1, sub: 1 };
  for (let guard = 0; ast.t !== "num"; guard++) {
    if (guard > 40) return null;
    let best = null;
    (function visit(n, depth) {
      if (n.t === "num") return;
      const inner = depth + (n.t === "paren" || n.t === "fn" ? 1 : 0);
      if (n.t === "pow") { visit(n.a, depth); visit(n.b, depth + 1); }
      else { if (n.a) visit(n.a, inner); if (n.b) visit(n.b, inner); }
      const ready = n.t === "fn" ? n.a.t === "num" : PREC[n.t] && n.a.t === "num" && n.b.t === "num";
      if (!ready) return;
      const key = [depth, PREC[n.t], -n.pos];
      if (!best || key[0] > best.key[0] || (key[0] === best.key[0] && (key[1] > best.key[1] || (key[1] === best.key[1] && key[2] > best.key[2])))) best = { n, key, depth };
    })(ast, 0);
    if (!best) return null;
    const n = best.n;
    let op, v;
    if (n.t === "fn") {
      v = evalQ({ t: "fn", f: n.f, a: n.a });
      op = n.f === "abs" ? `|${T(n.a.v)}| = ${T(v)}` : n.f === "sqrt" ? `\\sqrt{${T(n.a.v)}} = ${T(v)}` : `\\sqrt[3]{${T(n.a.v)}} = ${T(v)}`;
    } else {
      v = evalQ({ t: n.t, a: { t: "num", v: n.a.v }, b: { t: "num", v: n.b.v } });
      op = opStepTex(n.t, n.a.v, n.b.v);
    }
    const label = best.depth > 0 ? "Inside the brackets" : n.t === "fn" ? "Roots" : n.t === "pow" ? "Exponents" : PREC[n.t] === 2 ? (n.t === "mul" ? "Multiply" : "Divide") : n.t === "add" ? "Add" : "Subtract";
    const pos = n.pos;
    for (const k of Object.keys(n)) delete n[k];
    Object.assign(n, { t: "num", v, pos });
    ast = tidy(ast);
    steps.push(ast.t === "num" ? `${label}: $${op}$.` : `${label}: $${op}$. Now we have $${show(ast)}$.`);
  }
  const fa = fracAns(ast.v);
  const d = !DEC && ast.v.d !== 1 ? decStr(ast.v) : null;
  const showD = d && !fa.tex.includes("=");
  return result("arithmetic", steps, $(fa.tex + (showD ? ` = ${d}` : "")), fa.plain + (showD ? ` = ${d}` : ""));
}

/* =============================================================== 2. fractions */

function parseMixed(str) {
  str = str.trim();
  let m;
  if ((m = /^(-?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(str))) {
    const w = +m[2], n = +m[3], d = +m[4];
    if (d === 0) throw new Error("zero denominator");
    const v = qAdd(Q(w), Q(n, d));
    return { v: m[1] ? qNeg(v) : v, mixed: { neg: !!m[1], w, n, d }, tex: `${m[1]}${w}\\frac{${n}}{${d}}`, isFrac: true };
  }
  if ((m = /^(-?\d+)\s*\/\s*(\d+)$/.exec(str))) {
    if (+m[2] === 0) throw new Error("zero denominator");
    return { v: Q(+m[1], +m[2]), tex: texFrac(+m[1], +m[2]), isFrac: true, raw: [+m[1], +m[2]] };
  }
  if ((m = /^(-?\d+)$/.exec(str))) return { v: Q(+m[1]), tex: m[1], isFrac: false };
  return null;
}

function hFractions(s) {
  const F = "(-?\\d+\\s+\\d+\\/\\d+|-?\\d+\\/\\d+|-?\\d+)";
  const m = new RegExp(`^${F}\\s*(\\+|-|\\*|÷|\\/|x|times|plus|minus|divided by|of)\\s*${F}$`).exec(s);
  if (!m) return null;
  const A = parseMixed(m[1]), B = parseMixed(m[3]);
  if (!A || !B || (!A.isFrac && !B.isFrac)) return null;
  const op = { "+": "add", plus: "add", "-": "sub", minus: "sub", "*": "mul", x: "mul", times: "mul", of: "mul", "÷": "div", "/": "div", "divided by": "div" }[m[2]];
  DEC = false;
  const steps = [];
  const sym = { add: "+", sub: "-", mul: "\\times", div: "\\div" }[op];
  const bT = (X) => (X.v.n < 0 ? `\\left(${X.tex}\\right)` : X.tex);
  steps.push(`The problem is $${A.tex} ${sym} ${bT(B)}$.`);
  // improper fractions
  const imp = (X) => {
    if (!X.mixed) return;
    const { w, n, d, neg } = X.mixed;
    steps.push(`Write $${X.tex}$ as an improper fraction: $${neg ? "-" : ""}${w}\\frac{${n}}{${d}} = ${neg ? "-" : ""}\\frac{${w} \\times ${d} + ${n}}{${d}} = ${neg ? "-" : ""}\\frac{${w * d + n}}{${d}}$.`);
  };
  imp(A); imp(B);
  const fa = (X) => (X.raw ? { n: X.raw[0], d: X.raw[1] } : X.mixed ? { n: (X.mixed.neg ? -1 : 1) * (X.mixed.w * X.mixed.d + X.mixed.n), d: X.mixed.d } : { n: X.v.n, d: 1 });
  let a = fa(A), b = fa(B);
  const ft = (x) => texFrac(x.n, x.d);
  const ftb = (x) => (x.n < 0 ? `\\left(${ft(x)}\\right)` : ft(x));
  let res;
  if (op === "add" || op === "sub") {
    if (a.d !== b.d) {
      const L = lcm(a.d, b.d);
      steps.push(`The denominators are different. The least common denominator of $${a.d}$ and $${b.d}$ is $${L}$.`);
      const conv = (x) => {
        const k = L / x.d;
        if (k === 1) return x;
        steps.push(`$${ft(x)} = \\frac{${x.n} \\times ${k}}{${x.d} \\times ${k}} = ${texFrac(x.n * k, L)}$`);
        return { n: x.n * k, d: L };
      };
      a = conv(a); b = conv(b);
    } else steps.push(`The denominators are already the same ($${a.d}$).`);
    const nr = op === "add" ? a.n + b.n : a.n - b.n;
    steps.push(`${op === "add" ? "Add" : "Subtract"} the numerators and keep the denominator: $${ft(a)} ${sym} ${ftb(b)} = \\frac{${a.n} ${op === "add" ? "+" : "-"} ${b.n < 0 ? `(${b.n})` : b.n}}{${a.d}} = ${texFrac(nr, a.d)}$.`);
    res = { n: nr, d: a.d };
  } else {
    if (op === "div") {
      if (b.n === 0) return null;
      const rb = b.n < 0 ? { n: -b.d, d: -b.n } : { n: b.d, d: b.n };
      steps.push(`To divide by a fraction, multiply by its reciprocal (flip the second fraction): $${ft(a)} \\div ${ftb(b)} = ${ft(a)} \\times ${ftb(rb)}$.`);
      b = rb;
    }
    const nr = a.n * b.n, dr = a.d * b.d;
    if (!Number.isSafeInteger(nr) || !Number.isSafeInteger(dr)) return null;
    steps.push(`Multiply the numerators and multiply the denominators: $${ft(a)} \\times ${ftb(b)} = \\frac{${a.n} \\times ${b.n < 0 ? `(${b.n})` : b.n}}{${a.d} \\times ${b.d}} = ${texFrac(nr, dr)}$.`);
    res = { n: nr, d: dr };
  }
  const v = Q(res.n, res.d);
  const g = Math.abs(gcd(res.n, res.d));
  if (g > 1 && res.n !== 0) steps.push(`Simplify: divide the numerator and denominator by their greatest common factor $${g}$: $${texFrac(res.n, res.d)} = ${fTex(v)}$.`);
  if (v.d !== 1 && Math.abs(v.n) > v.d) steps.push(`As a mixed number: $${fTex(v)} = ${fMixedTex(v)}$ (because $${Math.abs(v.n)} \\div ${v.d} = ${Math.floor(Math.abs(v.n) / v.d)}$ remainder $${Math.abs(v.n) % v.d}$).`);
  const ans = fracAns(v);
  return result("fractions", steps, $(ans.tex), ans.plain);
}

/* =============================================================== 3. simplify fraction */

function hSimplifyFraction(s) {
  const m = /^(?:simplify|reduce|write in simplest form|simplest form of|lowest terms of|put in lowest terms)?\s*(?:the fraction\s*)?(-?\d+)\s*\/\s*(-?\d+)(?:\s*(?:in|to|into)\s*(?:its\s+)?(?:simplest|lowest)\s*(?:form|terms))?$/.exec(s);
  if (!m) return null;
  let n = +m[1], d = +m[2];
  if (d === 0 || !Number.isSafeInteger(n) || !Number.isSafeInteger(d)) return null;
  DEC = false;
  const steps = [];
  if (d < 0) { steps.push(`Move the negative sign to the numerator: $\\frac{${n}}{${d}} = ${texFrac(-n, -d)}$.`); n = -n; d = -d; }
  const g = gcd(n, d);
  const v = Q(n, d);
  if (n === 0) steps.push(`Zero divided by any non-zero number is $0$.`);
  else if (g === 1) steps.push(`The only common factor of $${Math.abs(n)}$ and $${d}$ is $1$, so $${texFrac(n, d)}$ is already in simplest form.`);
  else {
    const fn = factorExp(Math.abs(n)), fd = factorExp(d);
    steps.push(`Find the greatest common factor of $${Math.abs(n)}$ and $${d}$. Prime factors: $${Math.abs(n)} = ${fexpTex(fn)}$ and $${d} = ${fexpTex(fd)}$, so the GCF is $${g}$.`);
    steps.push(`Divide the numerator and the denominator by $${g}$: $\\frac{${n} \\div ${g}}{${d} \\div ${g}} = ${fTex(v)}$.`);
  }
  if (v.d !== 1 && Math.abs(v.n) > v.d) steps.push(`As a mixed number: $${fTex(v)} = ${fMixedTex(v)}$.`);
  const ans = fracAns(v);
  return result("simplify-fraction", steps, $(ans.tex), ans.plain);
}

/* =============================================================== 4. decimal <-> fraction */

function longDivision(n, d) {
  // n >= 0, d > 0 integers. Returns { intPart, digits, repeatAt, lines }
  const intPart = Math.floor(n / d);
  let r = n % d;
  const digits = [], seen = new Map(), lines = [];
  lines.push(`$${n} \\div ${d} = ${intPart}$ remainder $${r}$`);
  while (r !== 0 && digits.length < 120) {
    if (seen.has(r)) return { intPart, digits, repeatAt: seen.get(r), lines };
    seen.set(r, digits.length);
    const r10 = r * 10, dig = Math.floor(r10 / d);
    lines.push(`bring down a $0$: $${r10} \\div ${d} = ${dig}$ remainder $${r10 % d}$`);
    digits.push(dig);
    r = r10 % d;
  }
  if (r !== 0) return null;
  return { intPart, digits, repeatAt: -1, lines };
}

function hDecimalFraction(s) {
  let m = new RegExp(`^(?:convert|change|write|express|turn)?\\s*(${NUM})\\s*(?:to|as|into|in)\\s*(?:a |an )?(?:fraction|frac)(?:\\s*in\\s*(?:its\\s+)?(?:simplest|lowest)\\s*(?:form|terms))?$`).exec(s);
  if (m) {
    const str = m[1];
    if (!str.includes(".")) return null;
    const neg = str.startsWith("-");
    const body = str.replace("-", "");
    const [ip, fp] = body.split(".");
    if (!fp) return null;
    const k = fp.length;
    const den = 10 ** k, num = Number((ip || "0") + fp);
    if (!Number.isSafeInteger(num) || k > 12) return null;
    DEC = false;
    const steps = [];
    const sg = neg ? "-" : "";
    steps.push(`$${str}$ has $${k}$ digit${k > 1 ? "s" : ""} after the decimal point, so write it over $${den}$: $${str} = ${sg}\\frac{${num}}{${den}}$.`);
    const v = Q(neg ? -num : num, den);
    const g = gcd(num, den);
    if (num === 0) return null;
    if (g > 1) steps.push(`Simplify: the greatest common factor of $${num}$ and $${den}$ is $${g}$, so $${sg}\\frac{${num}}{${den}} = ${sg}\\frac{${num} \\div ${g}}{${den} \\div ${g}} = ${fTex(v)}$.`);
    else steps.push(`$${num}$ and $${den}$ have no common factor other than $1$, so the fraction is already in simplest form.`);
    if (Math.abs(v.n) > v.d && v.d !== 1) steps.push(`As a mixed number: $${fTex(v)} = ${fMixedTex(v)}$.`);
    const ans = fracAns(v);
    return result("decimal-fraction", steps, $(ans.tex), ans.plain, `Check: $${fTex(v)}$ means $${Math.abs(v.n)} \\div ${v.d} = ${decStr(qAbs(v))}$${neg ? " (negative)" : ""}.`);
  }
  m = /^(?:convert|change|write|express|turn)?\s*(-?\d+(?:\s+\d+)?\s*\/\s*\d+)\s*(?:to|as|into|in)\s*(?:a\s+)?decimal(?:\s*form)?$/.exec(s);
  if (m) {
    const X = parseMixed(m[1]);
    if (!X) return null;
    DEC = false;
    const v = X.v, neg = v.n < 0;
    const n = Math.abs(v.n), d = v.d;
    const steps = [];
    if (X.mixed) steps.push(`Write the mixed number as an improper fraction: $${X.tex} = ${fTex(v)}$.`);
    else if (X.raw && (X.raw[0] !== v.n || X.raw[1] !== v.d)) steps.push(`Simplify first: $${X.tex} = ${fTex(v)}$.`);
    const ld = longDivision(n, d);
    if (!ld) return null;
    steps.push(`A fraction means division, so divide $${n} \\div ${d}$ by long division.`);
    const lines = ld.lines.length > 14 ? ld.lines.slice(0, 13).concat(["…"]) : ld.lines;
    steps.push(lines.join("\n"));
    const sg = neg ? "-" : "";
    let tex, plain;
    if (ld.repeatAt < 0) {
      plain = sg + ld.intPart + (ld.digits.length ? "." + ld.digits.join("") : "");
      tex = plain;
      steps.push(`The remainder is $0$, so the decimal stops: $${fTex(v)} = ${tex}$.`);
    } else {
      const pre = ld.digits.slice(0, ld.repeatAt).join(""), rep = ld.digits.slice(ld.repeatAt).join("");
      tex = `${sg}${ld.intPart}.${pre}\\overline{${rep}}`;
      plain = `${sg}${ld.intPart}.${pre}${rep.repeat(rep.length < 3 ? 3 : 2)}… (${rep} repeats)`;
      steps.push(`A remainder repeats, so the digits $${rep}$ repeat forever: $${fTex(v)} = ${tex}$ (the bar marks the repeating digits).`);
    }
    return result("decimal-fraction", steps, $(tex), plain);
  }
  return null;
}

/* =============================================================== 5. percent */

function hPercent(s) {
  if (!/%|percent/.test(s)) return null;
  DEC = true;
  const N = `(${NUM})`;
  const pc = "(?:\\s*%|\\s*percent(?:age)?)";
  let m;
  const res = (steps, v, unit = "") => {
    const d = decStr(v);
    const tex = d !== null ? d : `${fTex(v)} \\approx ${approx(v)}`;
    const plain = d !== null ? d : `${fStr(v)} ≈ ${approx(v)}`;
    return result("percent", steps, $(tex + (unit ? "\\%" : "")), plain + unit);
  };
  if ((m = new RegExp(`^${N}${pc}\\s*of\\s*${N}$`).exec(s))) {
    const p = qDec(m[1]), n = qDec(m[2]);
    const pf = qDiv(p, Q(100)), v = qMul(pf, n);
    const steps = [
      `"Percent" means "out of 100", so $${m[1]}\\% = \\frac{${m[1]}}{100} = ${T(pf)}$.`,
      `"Of" means multiply: $${T(pf)} \\times ${pn(n)} = ${T(v)}$.`,
    ];
    return res(steps, v);
  }
  let part = null, whole = null;
  if ((m = new RegExp(`^what\\s*${pc}\\s*(?:of\\s*${N}\\s*is\\s*${N}|is\\s*${N}\\s*(?:of|out of)\\s*${N})$`).exec(s))) {
    if (m[1] !== undefined) { whole = m[1]; part = m[2]; } else { part = m[3]; whole = m[4]; }
  } else if ((m = new RegExp(`^${N}\\s*is\\s*what\\s*${pc}\\s*of\\s*${N}$`).exec(s))) { part = m[1]; whole = m[2]; }
  else if ((m = new RegExp(`^${N}\\s*(?:out of|of|\\/)\\s*${N}\\s*(?:as|to|in)\\s*(?:a\\s+)?percent(?:age)?$`).exec(s))) { part = m[1]; whole = m[2]; }
  if (part !== null) {
    const p = qDec(part), w = qDec(whole);
    if (w.n === 0) return null;
    const fr = qDiv(p, w), v = qMul(fr, Q(100));
    const steps = [
      `Write the part over the whole: $\\frac{${part}}{${whole}} = ${T(fr)}$.`,
      `Multiply by $100$ to turn it into a percent: $${T(fr)} \\times 100 = ${T(v)}$, so the answer is $${T(v)}\\%$.`,
    ];
    if (decStr(fr) === null) steps[0] = `Write the part over the whole: $\\frac{${part}}{${whole}} = ${fTex(fr)}$.`, steps[1] = `Multiply by $100$: $${fTex(fr)} \\times 100 = ${fTex(v)} \\approx ${approx(v)}$.`;
    return res(steps, v, "%");
  }
  let pp = null, pt = null;
  if ((m = new RegExp(`^${N}\\s*is\\s*${N}${pc}\\s*of\\s*what(?:\\s*number)?$`).exec(s))) { pt = m[1]; pp = m[2]; }
  else if ((m = new RegExp(`^${N}${pc}\\s*of\\s*what(?:\\s*number)?\\s*is\\s*${N}$`).exec(s))) { pp = m[1]; pt = m[2]; }
  if (pp !== null) {
    const p = qDec(pp), part2 = qDec(pt);
    if (p.n === 0) return null;
    const pf = qDiv(p, Q(100)), w = qDiv(part2, pf);
    const steps = [
      `Let the whole be $n$. Then $${pp}\\%$ of $n$ is $${pt}$: $${T(pf)} \\times n = ${T(part2)}$.`,
      `Divide both sides by $${T(pf)}$: $n = ${T(part2)} \\div ${T(pf)} = ${T(w)}$.`,
    ];
    return res(steps, w);
  }
  if ((m = new RegExp(`^percent(?:age)?\\s*(change|increase|decrease)\\s*(?:from\\s*)?${N}\\s*to\\s*${N}$`).exec(s))) {
    const a = qDec(m[2]), b = qDec(m[3]);
    if (a.n === 0) return null;
    const ch = qSub(b, a), fr = qDiv(ch, a), v = qMul(fr, Q(100));
    const kind = ch.n > 0 ? "an increase" : ch.n < 0 ? "a decrease" : "no change";
    const steps = [
      `Find the change: new $-$ original $= ${T(b)} - ${pn(a)} = ${T(ch)}$.`,
      `Divide by the original value: $\\frac{${T(ch)}}{${T(a)}} = ${decStr(fr) !== null ? decStr(fr) : fTex(fr)}$.`,
      `Multiply by $100$: ${decStr(v) !== null ? `$${decStr(v)}\\%$` : `$${fTex(v)}\\% \\approx ${approx(v)}\\%$`}, which is ${kind}.`,
    ];
    if (ch.n === 0) return result("percent", steps, "$0\\%$ (no change)", "0% (no change)");
    const av = qAbs(v), d = decStr(av);
    const word = ch.n > 0 ? "increase" : "decrease";
    return result("percent", steps, `$${d !== null ? d : `${fTex(av)} \\approx ${approx(av)}`}\\%$ ${word}`, `${d !== null ? d : `${fStr(av)} ≈ ${approx(av)}`}% ${word}`);
  }
  if ((m = new RegExp(`^(increase|decrease)\\s*${N}\\s*by\\s*${N}${pc}$`).exec(s))) {
    const base = qDec(m[2]), p = qDec(m[3]), pf = qDiv(p, Q(100)), ch = qMul(pf, base);
    const up = m[1] === "increase";
    const v = up ? qAdd(base, ch) : qSub(base, ch);
    const steps = [
      `Find $${m[3]}\\%$ of $${m[2]}$: $${T(pf)} \\times ${pn(base)} = ${T(ch)}$.`,
      `${up ? "Add it to" : "Subtract it from"} the original: $${T(base)} ${up ? "+" : "-"} ${pn(ch)} = ${T(v)}$.`,
      `(Shortcut: multiply by $${T(up ? qAdd(ONE, pf) : qSub(ONE, pf))}$.)`,
    ];
    return res(steps, v);
  }
  if ((m = new RegExp(`^${N}${pc}\\s*(?:to|as|in)\\s*(?:a\\s+)?(decimal|fraction)$`).exec(s))) {
    const p = qDec(m[1]), v = qDiv(p, Q(100));
    if (m[2] === "decimal") {
      return result("percent", [`Percent means "out of 100", so divide by $100$ (move the decimal point two places left): $${m[1]}\\% = ${m[1]} \\div 100 = ${T(v)}$.`], $(T(v)), PL(v));
    }
    DEC = false;
    const steps = [`Percent means "out of 100": $${m[1]}\\% = \\frac{${m[1]}}{100}$.`];
    if (m[1].includes(".")) steps.push(`Remove the decimal and simplify: $${fTex(v)}$.`);
    else steps.push(`Simplify by the greatest common factor $${gcd(Number(m[1]), 100)}$: $\\frac{${m[1]}}{100} = ${fTex(v)}$.`);
    return result("percent", steps, $(fTex(v)), fStr(v));
  }
  return null;
}
function hToPercent(s) {
  let m;
  if ((m = new RegExp(`^(?:convert\\s+)?(${NUM}|\\d+\\s*\\/\\s*\\d+)\\s*(?:to|as|into|in)\\s*(?:a\\s+)?percent(?:age)?$`).exec(s))) {
    DEC = true;
    const v = qOf(m[1]), p = qMul(v, Q(100));
    const d = decStr(p);
    const tex = d !== null ? `${d}\\%` : `${fTex(p)}\\% \\approx ${approx(p)}\\%`;
    const steps = [`To write a number as a percent, multiply by $100$: $${m[1].includes("/") ? texFrac(...m[1].split("/").map((x) => +x)) : m[1]} \\times 100 = ${d !== null ? d : fTex(p)}$.`, `So it is $${tex}$.`];
    return result("percent", steps, $(tex), (d !== null ? d : `${fStr(p)} ≈ ${approx(p)}`) + "%");
  }
  return null;
}

/* =============================================================== 6. GCD / LCM */

function hGcdLcm(s) {
  const m = /^(?:the\s+)?(gcd|gcf|hcf|greatest common (?:factor|divisor)|highest common factor|lcm|least common multiple|lowest common multiple)\b\s*(.*)$/.exec(s);
  if (!m) return null;
  const rest = m[2];
  if (rest.replace(/\bof\b|\band\b|\d+|[\s,()&;]/g, "") !== "") return null;
  const nums = (rest.match(/\d+/g) || []).map(Number);
  if (nums.length < 2 || nums.length > 6 || nums.some((n) => n < 1 || n > 1e9)) return null;
  DEC = false;
  const isG = /^(gcd|gcf|hcf|greatest|highest)/.test(m[1]);
  const steps = [];
  const fes = nums.map(factorExp);
  if (isG) {
    let g = nums[0];
    for (let i = 1; i < nums.length; i++) {
      let a = Math.max(g, nums[i]), b = Math.min(g, nums[i]);
      const lines = [];
      while (b) { const q = Math.floor(a / b), r = a % b; lines.push(`$${a} = ${q} \\times ${b} + ${r}$`); a = b; b = r; }
      steps.push(`Use the Euclidean algorithm on $${Math.max(g, nums[i])}$ and $${Math.min(g, nums[i])}$ (divide, then repeat with the divisor and the remainder until the remainder is $0$):\n${lines.join("\n")}\nThe last non-zero remainder is $${a}$, so $\\gcd(${Math.max(g, nums[i])}, ${Math.min(g, nums[i])}) = ${a}$.`);
      g = a;
    }
    const shared = [];
    for (const [p] of fes[0]) {
      const e = Math.min(...fes.map((fe) => (fe.find((x) => x[0] === p) || [p, 0])[1]));
      if (e > 0) shared.push([p, e]);
    }
    steps.push(`Check with prime factors: ${nums.map((n, i) => `$${n} = ${fexpTex(fes[i])}$`).join(", ")}. The common prime factors (lowest powers) give $${fexpTex(shared)} = ${g}$.`);
    return result("gcd-lcm", steps, $(`\\gcd = ${g}`), `GCD = ${g}`);
  }
  steps.push(`Write each number as a product of primes: ${nums.map((n, i) => `$${n} = ${fexpTex(fes[i])}$`).join(", ")}.`);
  const primes = [...new Set(fes.flat().map((x) => x[0]))].sort((a, b) => a - b);
  const take = primes.map((p) => [p, Math.max(...fes.map((fe) => (fe.find((x) => x[0] === p) || [p, 0])[1]))]);
  let L = 1;
  for (const [p, e] of take) { L = L * p ** e; if (!Number.isSafeInteger(L)) return null; }
  steps.push(`Take every prime that appears, with its highest power: $${fexpTex(take)} = ${L}$.`);
  if (nums.length === 2) {
    const g = gcd(nums[0], nums[1]);
    steps.push(`Check: $\\text{lcm}(a, b) = \\frac{a \\times b}{\\gcd(a, b)} = \\frac{${nums[0]} \\times ${nums[1]}}{${g}} = ${L}$.`);
  }
  return result("gcd-lcm", steps, $(`\\text{lcm} = ${L}`), `LCM = ${L}`);
}

/* =============================================================== 7. prime factorisation */

function hPrimeFactors(s) {
  const m = /^(?:the\s+)?(?:prime factori[sz]ation|prime factori[sz]e|prime factors|prime factor|prime decomposition|factor tree|factori[sz]e|factor)\s*(?:of|for)?\s*(\d+)$/.exec(s);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isSafeInteger(n) || n < 2 || n > 1e12) return null;
  DEC = false;
  if (isPrime(n)) {
    return result("prime-factors", [`Try dividing $${n}$ by each prime up to $\\sqrt{${n}} \\approx ${approx(Math.sqrt(n))}$. None of them divides it evenly, so $${n}$ is prime.`], `$${n}$ is prime`, `${n} is prime`);
  }
  const lines = [];
  let x = n;
  for (let p = 2; p * p <= x; p++) {
    while (x % p === 0) { lines.push(`$${x} \\div ${p} = ${x / p}$`); x /= p; }
  }
  if (x > 1 && lines.length) lines.push(`$${x}$ is prime, so stop.`);
  const fe = factorExp(n);
  const steps = [
    `Divide by the smallest prime that goes in evenly, and repeat with the result (a factor tree):\n${lines.join("\n")}`,
    `Collect the prime divisors: $${n} = ${fe.flatMap(([p, e]) => Array(e).fill(p)).join(" \\times ")}$.`,
  ];
  if (fe.some(([, e]) => e > 1)) steps.push(`Write repeated primes as powers: $${n} = ${fexpTex(fe)}$.`);
  return result("prime-factors", steps, $(`${n} = ${fexpTex(fe)}`), `${n} = ${fexpPlain(fe)}`, `Check: multiplying the primes back together gives $${n}$.`);
}

/* =============================================================== 8. radicals */

function hRadicals(s) {
  const m = /^(?:simplify\s*)?(?:the\s+)?(?:(\d+)\s*\*?\s*)?(sqrt|cbrt|square root(?: of)?|cube root(?: of)?)\s*\(?\s*(-?\d+)\s*\)?$/.exec(s);
  if (!m) return null;
  const k = m[1] ? Number(m[1]) : 1;
  const idx = /cbrt|cube/.test(m[2]) ? 3 : 2;
  let n = Number(m[3]);
  if (!Number.isSafeInteger(n) || Math.abs(n) > 1e12 || k > 1e6) return null;
  DEC = false;
  const steps = [];
  const rt = (x) => (idx === 2 ? `\\sqrt{${x}}` : `\\sqrt[3]{${x}}`);
  const kT = k === 1 ? "" : String(k);
  let neg = false, imag = false;
  if (n < 0) {
    if (idx === 2) { imag = true; steps.push(`The square root of a negative number is imaginary: $\\sqrt{${n}} = \\sqrt{${-n}} \\cdot \\sqrt{-1} = \\sqrt{${-n}}\\,i$.`); }
    else { neg = true; steps.push(`The cube root of a negative number is negative: $\\sqrt[3]{${n}} = -\\sqrt[3]{${-n}}$.`); }
    n = -n;
  }
  if (n === 0) return result("radicals", [`$${rt(0)} = 0$.`], "$0$", "0");
  const fe = factorExp(n);
  let outside = 1, inside = 1;
  for (const [p, e] of fe) { outside *= p ** Math.floor(e / idx); inside *= p ** (e % idx); }
  const perfect = outside ** idx;
  if (n > 1) steps.push(`Prime factorisation: $${n} = ${fexpTex(fe)}$.`);
  const word = idx === 2 ? "square" : "cube";
  if (outside === 1) steps.push(`No prime appears ${idx === 2 ? "twice" : "three times"}, so $${n}$ has no perfect ${word} factor other than $1$ and $${rt(n)}$ cannot be simplified.`);
  else if (inside === 1) steps.push(`$${n} = ${outside}^{${idx}}$ is a perfect ${word}, so $${rt(n)} = ${outside}$.`);
  else steps.push(`Group the primes in ${idx === 2 ? "pairs" : "triples"}: the largest perfect ${word} factor is $${perfect} = ${outside}^{${idx}}$, so $${n} = ${perfect} \\times ${inside}$ and $${rt(n)} = ${rt(perfect)} \\cdot ${rt(inside)} = ${outside}${rt(inside)}$.`);
  const coef = k * outside;
  if (k !== 1 && outside !== 1) steps.push(`Multiply by the ${"coefficient"} in front: $${k} \\cdot ${outside} = ${coef}$.`);
  const sg = neg ? "-" : "";
  const iT = imag ? "i" : "";
  let tex, plain;
  if (inside === 1) { tex = `${sg}${coef === 1 && imag ? "" : coef}${iT}`; plain = tex; }
  else { tex = `${sg}${coef === 1 ? "" : coef}${iT}${rt(inside)}`; plain = `${sg}${coef === 1 ? "" : coef}${iT}${idx === 2 ? "√" : "∛"}${inside}`; }
  return result("radicals", steps, $(`${kT}${rt((neg ? "-" : imag ? "-" : "") + n)} = ${tex}`), plain);
}

/* =============================================================== 9. powers */

function hPowers(s) {
  let m = /^(-)?\s*(\()?\s*(-?\d+(?:\.\d+)?(?:\s*\/\s*\d+)?)\s*(\))?\s*\^\s*\(?\s*(-?\d+)\s*\)?$/.exec(s);
  let outerNeg, baseStr, e;
  if (m) {
    if (!!m[2] !== !!m[4]) return null;
    if (!m[2] && m[3].includes("/")) return null; // 1/2^3 is ambiguous: let arithmetic handle it
    outerNeg = !!m[1]; baseStr = m[3].replace(/\s+/g, ""); e = Number(m[5]);
    if (!m[2] && baseStr.startsWith("-")) return null;
  } else if ((m = /^(\d+(?:\.\d+)?)\s*(?:to the power of|to the|raised to(?: the power of)?|\*\*)\s*(-?\d+)(?:st|nd|rd|th)?(?:\s*power)?$/.exec(s))) {
    outerNeg = false; baseStr = m[1]; e = Number(m[2]);
  } else if ((m = /^(\d+(?:\.\d+)?)\s*(squared|cubed)$/.exec(s))) {
    outerNeg = false; baseStr = m[1]; e = m[2] === "squared" ? 2 : 3;
  } else return null;
  if (Math.abs(e) > 200) return null;
  const base = qOf(baseStr);
  DEC = baseStr.includes(".");
  if (base.n === 0 && e <= 0) return null;
  const steps = [];
  const bT = base.n < 0 || base.d !== 1 ? `(${T(base)})` : T(base);
  const isInt = base.d === 1;
  // exact value as BigInt numerator/denominator
  const ae = Math.abs(e);
  let num = BigInt(base.n) ** BigInt(ae), den = BigInt(base.d) ** BigInt(ae);
  if (e < 0) { [num, den] = [den, num]; if (den < 0n) { num = -num; den = -den; } }
  if (outerNeg) num = -num;
  if (String(num).length > 80 || String(den).length > 80) return null;
  const bigTex = (n, d) => (d === 1n ? String(n) : DEC && Number.isSafeInteger(Number(n)) && Number.isSafeInteger(Number(d)) && decStr(Q(Number(n), Number(d))) !== null ? decStr(Q(Number(n), Number(d))) : `${n < 0n ? "-" : ""}\\frac{${n < 0n ? -n : n}}{${d}}`);
  const bigPlain = (n, d) => (d === 1n ? String(n) : DEC && Number.isSafeInteger(Number(n)) && Number.isSafeInteger(Number(d)) && decStr(Q(Number(n), Number(d))) !== null ? decStr(Q(Number(n), Number(d))) : `${n}/${d}`);
  if (outerNeg) steps.push(`Careful: in $-${bT}^{${e}}$ the exponent applies only to $${bT}$, not to the minus sign. Work out $${bT}^{${e}}$ first, then make it negative.`);
  if (e === 0) steps.push(`Any non-zero number raised to the power $0$ equals $1$: $${bT}^{0} = 1$.`);
  else {
    if (e < 0) steps.push(`A negative exponent means "one over" the positive power: $${bT}^{${e}} = \\frac{1}{${bT}^{${ae}}}$.`);
    if (ae === 1) steps.push(`A number to the power $1$ is itself: $${bT}^{1} = ${T(base)}$.`);
    else if (ae <= 12) {
      const factors = Array(ae).fill(bT).join(" \\times ");
      let run = [], cur = isInt ? BigInt(base.n) : null;
      if (isInt) {
        for (let i = 2; i <= ae; i++) { const nx = cur * BigInt(base.n); run.push(`$${cur} \\times ${base.n < 0 ? `(${base.n})` : base.n} = ${nx}$`); cur = nx; }
      }
      steps.push(`$${bT}^{${ae}}$ means ${ae} factors of $${bT}$ multiplied together: $${factors}$.`);
      if (isInt) steps.push(`Multiply step by step:\n${run.join("\n")}`);
      else {
        const n2 = BigInt(base.n) ** BigInt(ae), d2 = BigInt(base.d) ** BigInt(ae);
        steps.push(`Raise the numerator and the denominator to the power: $\\frac{${base.n < 0 ? `(${base.n})` : base.n}^{${ae}}}{${base.d}^{${ae}}} = ${bigTex(n2, d2)}$.`);
      }
    } else {
      // repeated squaring
      const lines = [];
      let p = 1, val = BigInt(base.n);
      const pows = [[1, val]];
      while (p * 2 <= ae) { val = val * val; p *= 2; pows.push([p, val]); lines.push(`$${bT}^{${p}} = (${bT}^{${p / 2}})^{2} = ${val}$`); }
      let rem = ae, used = [];
      for (let i = pows.length - 1; i >= 0; i--) if (pows[i][0] <= rem) { used.push(pows[i]); rem -= pows[i][0]; }
      if (!isInt) return null;
      steps.push(`Use repeated squaring (each line squares the one before):\n${lines.join("\n")}`);
      if (used.length > 1) steps.push(`Since $${ae} = ${used.map((u) => u[0]).join(" + ")}$, multiply: $${bT}^{${ae}} = ${used.map((u) => `${bT}^{${u[0]}}`).join(" \\times ")} = ${used.reduce((a, u) => a * u[1], 1n)}$.`);
    }
    if (base.n < 0 && isInt && ae > 1) steps.push(`A negative number to an ${ae % 2 ? "odd" : "even"} power is ${ae % 2 ? "negative" : "positive"}.`);
    if (e < 0) {
      const pn2 = BigInt(base.n) ** BigInt(ae), pd2 = BigInt(base.d) ** BigInt(ae);
      const recip = bigTex(outerNeg ? -num : num, den), inner = bigTex(pn2, pd2);
      const viaFrac = `\\frac{1}{${inner}}`;
      steps.push(`Take the reciprocal: $${bT}^{${e}} = ${viaFrac === recip ? recip : `${viaFrac} = ${recip}`}$.`);
    }
  }
  const valTex = bigTex(num, den);
  if (outerNeg) steps.push(`Apply the minus sign: the answer is $${valTex}$.`);
  return result("powers", steps, $(`${outerNeg ? "-" : ""}${bT}^{${e}} = ${valTex}`), bigPlain(num, den));
}

/* =============================================================== linear solving core */

function linParts(P, v) {
  const a = (P.get(v + "^1") || { c: ZERO }).c;
  return [a, pConstVal(P)];
}
// L op R with L, R linear in v (no other variables). Pushes steps.
// Returns { kind: "one", val, op } | { kind: "all" } | { kind: "none" }
function linSolve(L, R, v, op, steps) {
  const X = pVar(v);
  const dens = [...L.values(), ...R.values()].map((t) => t.c.d);
  const D = dens.reduce((acc, d) => lcm(acc, d), 1);
  if (D > 1 && !DEC) {
    L = pScale(L, D); R = pScale(R, D);
    steps.push(`Multiply every term on both sides by $${D}$ (the least common denominator) to clear the fractions: $${eqT(L, op, R)}$.`);
  }
  let [a1, b1] = linParts(L, v), [a2, b2] = linParts(R, v);
  if (a1.n === 0 && a2.n !== 0) {
    [L, R] = [R, L]; [a1, b1, a2, b2] = [a2, b2, a1, b1];
    op = FLIP[op];
    steps.push(`Swap the two sides so the variable is on the left${op !== "=" ? " (the inequality sign turns around with them)" : ""}: $${eqT(L, op, R)}$.`);
  }
  if (a2.n !== 0) {
    const t = pScale(X, a2);
    L = pSub(L, t); R = pSub(R, t);
    steps.push(`${a2.n > 0 ? "Subtract" : "Add"} $${PT(pScale(X, qAbs(a2)))}$ ${a2.n > 0 ? "from" : "to"} both sides to collect the $${v}$ terms on the left: $${eqT(L, op, R)}$.`);
    [a1, b1] = linParts(L, v); [a2, b2] = linParts(R, v);
  }
  if (a1.n === 0) {
    const ok = cmpOp(b1, op, b2);
    steps.push(`The $${v}$ terms cancel, leaving $${T(b1)} ${OPT[op]} ${T(b2)}$, which is ${ok ? "always true" : "never true"}.`);
    return { kind: ok ? "all" : "none" };
  }
  if (b1.n !== 0) {
    L = pSub(L, pConst(b1)); R = pSub(R, pConst(b1));
    steps.push(`${b1.n > 0 ? "Subtract" : "Add"} $${T(qAbs(b1))}$ ${b1.n > 0 ? "from" : "to"} both sides: $${eqT(L, op, R)}$.`);
    [, b2] = linParts(R, v);
  }
  const val = qDiv(b2, a1);
  if (!(a1.n === 1 && a1.d === 1)) {
    const neg = a1.n < 0;
    const newOp = neg ? FLIP[op] : op;
    let txt;
    if (a1.n === -1 && a1.d === 1) txt = `Multiply both sides by $-1$`;
    else if (a1.d !== 1) txt = `Multiply both sides by $${pn(qInv(a1))}$ (the reciprocal of $${T(a1)}$)`;
    else txt = `Divide both sides by $${T(a1)}$`;
    if (neg && op !== "=") txt += `. Multiplying or dividing by a negative number reverses the inequality sign`;
    steps.push(`${txt}: $${v} ${OPT[newOp]} ${T(val)}$.`);
    op = newOp;
  }
  return { kind: "one", val, op };
}

function splitRel(s) {
  const rels = s.match(/<=|>=|=|<|>/g);
  if (!rels || rels.length !== 1) return null;
  const op = rels[0];
  const i = s.indexOf(op);
  const Ls = s.slice(0, i).trim(), Rs = s.slice(i + op.length).trim();
  if (!Ls || !Rs) return null;
  return { op, Ls, Rs };
}
function sidesStep(La, Ra, L, R, op, steps) {
  const orig = `${astTex(La, { num: T })} ${OPT[op]} ${astTex(Ra, { num: T })}`;
  const now = eqT(L, op, R);
  steps.push(`Start with $${orig}$.`);
  if (orig !== now) {
    const br = needsExpand(La) || needsExpand(Ra);
    steps.push(`${br ? "Expand the brackets and simplify" : "Simplify"} each side: $${now}$.`);
  }
}

/* =============================================================== 10. linear equations & inequalities */

function hLinear(La, Ra, op, L, R, v) {
  DEC = astHasDecimal(La) || astHasDecimal(Ra);
  const steps = [];
  sidesStep(La, Ra, L, R, op, steps);
  const r = linSolve(L, R, v, op, steps);
  const fam = op === "=" ? "linear" : "inequality";
  if (r.kind === "all") {
    return result(fam, steps, op === "=" ? `Every real number is a solution (infinitely many solutions)` : `All real numbers`, op === "=" ? "infinitely many solutions" : "all real numbers");
  }
  if (r.kind === "none") return result(fam, steps, `No solution`, "no solution");
  if (op === "=") {
    const env = { [v]: r.val };
    const lv = evalQ(La, env), rv = evalQ(Ra, env);
    if (!qEq(lv, rv)) return null;
    const check = `Check: substitute $${v} = ${T(r.val)}$ into the original equation. Left side: $${subLine(La, env)}$. Right side: $${subLine(Ra, env)}$. Both sides equal $${T(lv)}$ ✓`;
    return result("linear", steps, $(`${v} = ${T(r.val)}`), `${v} = ${PL(r.val)}`, check);
  }
  const fo = r.op;
  const c = r.val;
  const intv = fo === ">" ? `(${T(c)}, \\infty)` : fo === ">=" ? `[${T(c)}, \\infty)` : fo === "<" ? `(-\\infty, ${T(c)})` : `(-\\infty, ${T(c)}]`;
  // verify with a test point inside and the boundary behaviour
  const inside = fo.startsWith(">") ? qAdd(c, ONE) : qSub(c, ONE);
  const outside = fo.startsWith(">") ? qSub(c, ONE) : qAdd(c, ONE);
  const holds = (x) => cmpOp(evalQ(La, { [v]: x }), op, evalQ(Ra, { [v]: x }));
  if (!holds(inside) || holds(outside) || holds(c) !== fo.includes("=")) return null;
  const env = { [v]: inside };
  const check = `Check with a test value inside the solution, $${v} = ${T(inside)}$: $${subLine(La, env)}$ and $${subLine(Ra, env)}$, and $${T(evalQ(La, env))} ${OPT[op]} ${T(evalQ(Ra, env))}$ is true ✓`;
  steps.push(`In interval notation: $${intv}$.`);
  return result("inequality", steps, $(`${v} ${OPT[fo]} ${T(c)}`), `${v} ${fo} ${PL(c)}`, check);
}

/* =============================================================== factoring machinery */

// printer: int array (high -> low) -> TeX
function printer(v, hom) {
  if (!hom) return (arr) => polyTex(arr, v);
  return (arr) => {
    const n = arr.length - 1;
    let P = new Map();
    arr.forEach((c, i) => { if (c) P = pAdd(P, pMono(Q(c), { [v]: n - i, [hom]: i })); });
    return pTex(P);
  };
}
const arrMul = (A, B) => {
  const out = Array(A.length + B.length - 1).fill(0);
  A.forEach((a, i) => B.forEach((b, j) => { out[i + j] += a * b; if (!Number.isSafeInteger(out[i + j])) throw new Error("overflow"); }));
  return out;
};
const arrEvalQ = (A, x) => A.reduce((acc, c) => qAdd(qMul(acc, x), Q(c)), ZERO);
function divLin(c, q, p) { // divide c (high->low) by (q x - p), exactly
  const rem = c.slice(), out = [];
  for (let i = 0; i < c.length - 1; i++) {
    const k = rem[i] / q;
    if (!Number.isInteger(k)) throw new Error("not exact");
    out.push(k);
    rem[i] -= k * q;
    rem[i + 1] += k * p;
  }
  if (rem[c.length - 1] !== 0) throw new Error("not a factor");
  return out;
}
const linArr = (q, p) => [q, -p]; // q x - p

// Factor a primitive integer polynomial (high -> low, leading > 0, non-zero constant term).
// Returns an array of integer factor arrays; pushes explanation steps.
function fac(c, pr, steps, opts = {}) {
  const deg = c.length - 1;
  const P = (a) => pr(a);
  const B = (a) => `(${pr(a)})`;
  if (deg <= 1) return [c];
  const nz = c.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
  const xpow = (k) => { const a = Array(k + 1).fill(0); a[0] = 1; return a; };
  if (nz.length === 2) {
    const a = c[0], k = c[deg];
    if (k < 0 && deg % 2 === 0 && isSquare(a) && isSquare(-k)) {
      const p = iroot(a, 2), q = iroot(-k, 2), h = deg / 2;
      const A = xpow(h).map((x, i) => (i === 0 ? p : 0));
      const f1 = A.slice(); f1[h] = -q;
      const f2 = A.slice(); f2[h] = q;
      steps.push(`$${P(c)}$ is a difference of two squares, $A^{2} - B^{2} = (A - B)(A + B)$, with $A = ${P(A)}$ and $B = ${q}$: $${P(c)} = ${B(f1)}${B(f2)}$.`);
      return [...fac(f1, pr, steps, opts), ...fac(f2, pr, steps, opts)];
    }
    if (deg === 3 && iroot(a, 3) !== null && iroot(k, 3) !== null) {
      const p = iroot(a, 3), q = iroot(k, 3);
      const f1 = [p, q], f2 = [p * p, -p * q, q * q];
      const sum = k > 0;
      steps.push(`$${P(c)}$ is a ${sum ? "sum" : "difference"} of two cubes, $A^{3} ${sum ? "+" : "-"} B^{3} = (A ${sum ? "+" : "-"} B)(A^{2} ${sum ? "-" : "+"} AB + B^{2})$, with $A = ${P([p, 0])}$ and $B = ${Math.abs(q)}$: $${P(c)} = ${B(f1)}${B(f2)}$.`);
      steps.push(`The quadratic factor $${P(f2)}$ cannot be factored further using integers (its discriminant is negative).`);
      return [f1, f2];
    }
  }
  if (deg === 2) return fac2(c, pr, steps);
  if (deg === 4 && c[1] === 0 && c[3] === 0) {
    const [a, , b, , k] = c;
    const D = b * b - 4 * a * k;
    const r = D >= 0 ? iroot(D, 2) : null;
    if (r !== null) {
      const u1 = Q(-b - r, 2 * a), u2 = Q(-b + r, 2 * a);
      const f1 = [u1.d, 0, -u1.n], f2 = [u2.d, 0, -u2.n];
      if (f1[0] * f2[0] === a && f1[2] * f2[2] === k) {
        steps.push(`Treat $${P(c)}$ as a quadratic in $${P([1, 0, 0])}$: two numbers that multiply to $${a * k}$ and add to $${b}$ are $${-u1.n * u2.d}$ and $${-u2.n * u1.d}$, which gives $${P(c)} = ${B(f1)}${B(f2)}$.`);
        return [...fac(f1, pr, steps, opts), ...fac(f2, pr, steps, opts)];
      }
    }
  }
  if (deg === 3 && nz.length === 4) {
    const [a, b, cc, d] = c;
    const g1 = gcd(a, b);
    const pa = a / g1, pb = b / g1;
    if (cc % pa === 0 && (cc / pa) * pb === d) {
      const kq = cc / pa;
      const lin = [pa, pb], quad = [g1, 0, kq];
      const first = [a, b, 0, 0], second = [cc, d];
      steps.push(`Group the terms in pairs: $(${P(first)}) + (${P(second)})$. Take out a common factor from each pair: $${P([g1, 0, 0])}(${P(lin)}) ${kq < 0 ? "-" : "+"} ${Math.abs(kq) === 1 ? "" : Math.abs(kq)}(${P(lin)})$. The common bracket gives $${B(lin)}${B(quad)}$.`);
      return [...fac(lin, pr, steps, opts), ...fac(quad, pr, steps, opts)];
    }
  }
  if (opts.hom) throw new Error("unsupported");
  // rational root theorem
  const a0 = Math.abs(c[deg]), an = c[0];
  const ps = divisors(a0), qs = divisors(an);
  if (ps.length * qs.length > 3000) throw new Error("too many candidates");
  const cands = [];
  for (const p of ps) for (const q of qs) if (gcd(p, q) === 1) cands.push(Q(p, q), Q(-p, q));
  cands.sort((x, y) => Math.abs(qVal(x)) - Math.abs(qVal(y)) || (x.d - y.d) || (y.n - x.n));
  for (const r of cands) {
    if (arrEvalQ(c, r).n === 0) {
      const quot = divLin(c, r.d, r.n);
      const v = opts.v || "x";
      steps.push(`Look for a rational root $\\frac{p}{q}$ ($p$ divides $${c[deg]}$, $q$ divides $${an}$). Substituting $${v} = ${T(r)}$ gives $0$, so $${B(linArr(r.d, r.n))}$ is a factor. Dividing: $${P(c)} = ${B(linArr(r.d, r.n))}${B(quot)}$.`);
      return [linArr(r.d, r.n), ...fac(quot, pr, steps, opts)];
    }
  }
  if (deg === 3) {
    steps.push(`$${P(c)}$ has no rational roots, so (being a cubic) it cannot be factored using integers.`);
    return [c];
  }
  throw new Error("unsupported");
}
// Quadratic a x^2 + b x + k (primitive, a > 0).
function fac2(c, pr, steps) {
  const [a, b, k] = c;
  const P = (x) => pr(x);
  const B = (x) => `(${pr(x)})`;
  const D = b * b - 4 * a * k;
  const r = D >= 0 ? iroot(D, 2) : null;
  if (r === null) {
    steps.push(`$${P(c)}$ cannot be factored using integers: its discriminant $b^{2} - 4ac = ${b < 0 ? `(${b})` : b}^{2} - 4(${a})(${k}) = ${D}$ is ${D < 0 ? "negative" : "not a perfect square"}.`);
    return [c];
  }
  let r1 = Q(-b - r, 2 * a), r2 = Q(-b + r, 2 * a);
  if (Math.abs(qVal(r2)) < Math.abs(qVal(r1)) || (Math.abs(qVal(r2)) === Math.abs(qVal(r1)) && qVal(r2) > qVal(r1))) [r1, r2] = [r2, r1];
  const f1 = linArr(r1.d, r1.n), f2 = linArr(r2.d, r2.n);
  if (f1[0] * f2[0] !== a) throw new Error("not primitive");
  if (D === 0 && isSquare(a) && isSquare(k)) {
    const p = iroot(a, 2), q = Math.sign(b) * iroot(k, 2);
    steps.push(`$${P(c)}$ is a perfect square trinomial, $A^{2} ${q < 0 ? "-" : "+"} 2AB + B^{2} = (A ${q < 0 ? "-" : "+"} B)^{2}$, with $A = ${P([p, 0])}$ and $B = ${Math.abs(q)}$: $${P(c)} = ${B([p, q])}^{2}$.`);
    return [[p, q], [p, q]];
  }
  const m = -f1[0] * f2[1], n = -f2[0] * f1[1];
  // m = q1*p2? derived so that m*n = a*k and m + n = b with grouping (a x^2 + m x) + (n x + k)
  const mm = f1[0] * f2[1], nn = f2[0] * f1[1]; // (q1 x - p1)(q2 x - p2): cross terms q1*(-p2) and q2*(-p1)
  if (a === 1) {
    const s1 = f1[1], s2 = f2[1];
    steps.push(`Find two numbers that multiply to $${k}$ and add to $${b}$: $${s1}$ and $${s2}$ (since $${pn(Q(s1))} \\times ${pn(Q(s2))} = ${k}$ and $${s1} + ${pn(Q(s2))} = ${b}$). So $${P(c)} = ${B(f1)}${B(f2)}$.`);
  } else {
    const m1 = mm, n1 = nn;
    steps.push(`Use the ac-method: $a \\times c = ${a} \\times ${pn(Q(k))} = ${a * k}$. Find two numbers that multiply to $${a * k}$ and add to $${b}$: $${m1}$ and $${n1}$.`);
    const split = `${P([a, 0, 0])} ${m1 < 0 ? "-" : "+"} ${P([Math.abs(m1), 0])} ${n1 < 0 ? "-" : "+"} ${P([Math.abs(n1), 0])} ${k < 0 ? "-" : "+"} ${P([Math.abs(k)])}`;
    // grouping: f1[0] x (f2) + f1[1] (f2)
    const g2 = f1[1];
    const grp = `${P([f1[0], 0])}${B(f2)} ${g2 < 0 ? "-" : "+"} ${Math.abs(g2) === 1 ? "" : Math.abs(g2)}${B(f2)}`;
    steps.push(`Split the middle term and group: $${split} = ${grp} = ${B(f1)}${B(f2)}$.`);
    void m; void n;
  }
  return [f1, f2];
}

function contentOf(P) {
  const ts = pTerms(P);
  const g = ts.reduce((acc, t) => gcd(acc, t.c.n), 0);
  const L = ts.reduce((acc, t) => lcm(acc, t.c.d), 1);
  let c = Q(g, L);
  if (ts[0].c.n < 0) c = qNeg(c);
  const vars = pVars(P);
  const m = {};
  for (const v of vars) { const e = Math.min(...ts.map((t) => t.m[v] || 0)); if (e) m[v] = e; }
  return { c, m };
}
const monoPoly = (g) => pMono(g.c, g.m);
function gcfTex(g) {
  const isOne = g.c.n === 1 && g.c.d === 1, isM1 = g.c.n === -1 && g.c.d === 1;
  const vars = monoTex(g.m);
  if (!vars) return isOne ? "" : isM1 ? "-" : T(g.c);
  return (g.c.n < 0 ? "-" : "") + termBody(g.c, g.m, T);
}
// Full factorisation of a polynomial. Returns { steps, tex, gcf, factors, uni, v } or throws.
function factorPoly(P, opts = {}) {
  const steps = [];
  if (pIsZero(P) || pIsConst(P)) throw new Error("constant");
  const g = contentOf(P);
  const R = pScale(new Map([...P].map(([k, t]) => { const m = { ...t.m }; for (const v in g.m) m[v] -= g.m[v]; for (const v in m) if (!m[v]) delete m[v]; return [k, { c: t.c, m }]; })), qInv(g.c));
  // rebuild R with correct keys
  let R2 = new Map();
  for (const t of R.values()) R2 = pAdd(R2, pMono(t.c, t.m));
  const gT = gcfTex(g);
  const trivial = g.c.n === 1 && g.c.d === 1 && !Object.keys(g.m).length;
  if (!trivial && R2.size > 1) steps.push(`Take out the greatest common factor $${gT === "-" ? "-1" : gT}$: $${PT(P)} = ${gT}(${PT(R2)})$.`);
  const vars = pVars(R2);
  let factors = [], pr, v, hom = null;
  if (R2.size <= 1) factors = [];
  else if (vars.length === 1) {
    v = vars[0];
    pr = printer(v);
    const arr = pCoeffs(R2, v).map((x) => x.n).reverse();
    factors = fac(arr, pr, steps, { v });
  } else if (vars.length === 2) {
    const [x, y] = vars;
    const n = pDeg(R2);
    const homog = [...R2.values()].every((t) => (t.m[x] || 0) + (t.m[y] || 0) === n);
    if (!homog) { if (n <= 1) factors = [null]; else throw new Error("unsupported"); }
    else {
      v = x; hom = y;
      pr = printer(x, y);
      const arr = Array(n + 1).fill(0);
      for (const t of R2.values()) arr[n - (t.m[x] || 0)] = t.c.n;
      factors = fac(arr, pr, steps, { hom: true, v: x });
    }
  } else {
    if (pDeg(R2) <= 1) factors = [null];
    else throw new Error("unsupported");
  }
  // verify
  let prod = monoPoly(g);
  const fpoly = (f) => {
    if (f === null) return R2;
    const n = f.length - 1;
    let F = new Map();
    f.forEach((c, i) => { if (c) F = pAdd(F, pMono(Q(c), hom ? { [v]: n - i, [hom]: i } : { [v]: n - i })); });
    return F;
  };
  for (const f of factors) prod = pMul(prod, fpoly(f));
  if (!pEq(prod, P)) throw new Error("factor check failed");
  // group equal factors
  const groups = [];
  for (const f of factors) {
    const key = f === null ? "R" : f.join(",");
    const gr = groups.find((x) => x.key === key);
    if (gr) gr.mult++; else groups.push({ key, f, mult: 1 });
  }
  const ftex = (f) => (f === null ? PT(R2) : pr(f));
  let tex;
  if (!groups.length) tex = PT(P);
  else if (groups.length === 1 && groups[0].mult === 1 && trivial) tex = ftex(groups[0].f);
  else tex = gT + groups.map((x) => `(${ftex(x.f)})` + (x.mult > 1 ? `^{${x.mult}}` : "")).join("");
  const plainF = (f) => (f === null ? plainPoly(R2) : plainPoly(fpoly(f)));
  let plain;
  if (!groups.length) plain = plainPoly(P);
  else if (groups.length === 1 && groups[0].mult === 1 && trivial) plain = plainF(groups[0].f);
  else plain = (gT ? (trivial ? "" : gcfPlain(g)) : "") + groups.map((x) => `(${plainF(x.f)})` + (x.mult > 1 ? `^${x.mult}` : "")).join("");
  return { steps, tex, plain, gcf: g, factors, groups, v, hom, R: R2, fpoly };
}
function gcfPlain(g) {
  const isOne = g.c.n === 1 && g.c.d === 1, isM1 = g.c.n === -1 && g.c.d === 1;
  const vars = Object.keys(g.m).sort().map((v) => (g.m[v] === 1 ? v : `${v}^${g.m[v]}`)).join("");
  const cs = isOne ? "" : isM1 ? "-" : g.c.d === 1 ? String(g.c.n) : `(${fStr(g.c)})`;
  return cs + vars;
}

/* =============================================================== 11. factor */

function hFactor(s) {
  const m = /^(?:factori[sz]e|factor|fully factor|completely factor)\s*(?:fully|completely)?\s*(?:the\s+)?(?:expression|polynomial|trinomial|binomial)?\s*:?\s*(.+)$/.exec(s);
  if (!m) return null;
  const ex = m[1].replace(/\s*(?:fully|completely)$/, "");
  return factorExpr(ex, true);
}
function factorExpr(ex, explicit) {
  const ast = parse(ex);
  const vars = astVars(ast);
  if (!vars.length) return null;
  DEC = astHasDecimal(ast);
  if (DEC) return null;
  const P = evalPoly(ast);
  if (pIsConst(P)) return null;
  const F = factorPoly(P);
  const steps = [`Start with $${PT(P)}$${needsExpand(ast) ? ` (expanded from $${astTex(ast)}$)` : ""}.`, ...F.steps];
  if (F.tex === PT(P)) {
    if (!explicit) return null;
    if (!steps.some((x) => /cannot be factored/.test(x))) steps.push(`There is no common factor and no pattern applies, so $${PT(P)}$ does not factor further using integers.`);
    return result("factor", steps, $(F.tex), F.plain);
  }
  if (!steps[steps.length - 1].includes(`= ${F.tex}$`)) steps.push(`So $${PT(P)} = ${F.tex}$.`);
  return result("factor", steps, $(F.tex), F.plain, `Check: multiplying the factors back out gives $${PT(P)}$ ✓`);
}

/* =============================================================== 12. expand / simplify */

function topTerms(n, sign = 1, out = []) {
  if (n.t === "add") { topTerms(n.a, sign, out); topTerms(n.b, sign, out); }
  else if (n.t === "sub") { topTerms(n.a, sign, out); topTerms(n.b, -sign, out); }
  else if (n.t === "paren" && isSum(n.a) && sign === 1) topTerms(n.a, sign, out);
  else out.push({ sign, n });
  return out;
}
// flatten a product into factors: [{ P, tex, sum, k (power) }]
function productFactors(n, out = []) {
  if (n.t === "mul") { productFactors(n.a, out); productFactors(n.b, out); return out; }
  if (n.t === "neg") { out.push({ P: pConst(-1), tex: "-1", mono: true }); return productFactors(n.a, out); }
  if (n.t === "div") {
    const d = evalPoly(n.b);
    if (!pIsConst(d)) throw new Error("division by a variable");
    productFactors(n.a, out);
    out.push({ P: pConst(qInv(pConstVal(d))), mono: true });
    return out;
  }
  if (n.t === "pow" && isSum(strip(n.a))) {
    const e = evalQ(n.b);
    if (e.d !== 1 || e.n < 0 || e.n > 8) throw new Error("bad power");
    const P = evalPoly(strip(n.a));
    for (let i = 0; i < e.n; i++) out.push({ P, sum: true, powOf: { P, k: e.n } });
    return out;
  }
  const P = evalPoly(n);
  out.push({ P, sum: P.size > 1, mono: P.size <= 1 });
  return out;
}
const tT = (t) => termsTex([t], T);
function mulStep(A, B, steps, firstLabel) {
  const ta = pTerms(A), tb = pTerms(B);
  const prods = [];
  const pairs = [];
  for (const x of ta) for (const y of tb) {
    const m = { ...x.m };
    for (const v in y.m) m[v] = (m[v] || 0) + y.m[v];
    prods.push({ c: qMul(x.c, y.c), m });
    pairs.push(`(${tT(x)})(${tT(y)})`);
  }
  const R = pMul(A, B);
  const raw = termsTex(prods, T);
  const lines = [];
  if (ta.length === 1) lines.push(`${firstLabel || "Distribute"} $${tT(ta[0])}$ to each term in the bracket:`);
  else if (tb.length === 1) lines.push(`Distribute $${tT(tb[0])}$ to each term in the bracket:`);
  else lines.push(`Multiply each term of $(${PT(A)})$ by each term of $(${PT(B)})$:`);
  if (pairs.length <= 16) lines.push(`$${pairs.join(" + ")}$`);
  lines.push(`$= ${raw}$`);
  if (raw !== PT(R)) lines.push(`$= ${PT(R)}$ (combine like terms)`);
  steps.push(lines.join("\n"));
  return R;
}
function groupLikeTex(list) {
  const groups = new Map();
  for (const t of list) {
    const k = Object.keys(t.m).sort().map((v) => v + t.m[v]).join("");
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  // order by the collected polynomial's term order
  let P = new Map();
  for (const t of list) P = pAdd(P, pMono(t.c, t.m));
  const order = [...groups.entries()];
  const tot = (m) => Object.values(m).reduce((s, x) => s + x, 0);
  order.sort((a, b) => tot(b[1][0].m) - tot(a[1][0].m) || monoTex(b[1][0].m).localeCompare(monoTex(a[1][0].m)) * -1);
  return order.map(([, ts]) => (ts.length > 1 ? `(${termsTex(ts, T)})` : termsTex(ts, T))).join(" + ").replace(/\+ -/g, "- ");
}
function hExpandSimplify(s, kind) {
  const ast = parse(s);
  if (!astVars(ast).length) return null;
  DEC = astHasDecimal(ast);
  const P = evalPoly(ast);
  const steps = [`Start with $${astTex(ast, { num: T })}$.`];
  const terms = topTerms(ast);
  const pieces = [];
  let expandedAny = false;
  for (const { sign, n } of terms) {
    if (!needsExpand(n)) {
      const Pn = pScale(evalPoly(n), Q(sign));
      pieces.push(...pTerms(Pn).length > 1 && n.t !== "paren" ? pTerms(Pn) : pTerms(Pn));
      continue;
    }
    expandedAny = true;
    const fs = productFactors(n);
    const powed = fs.find((f) => f.powOf);
    if (powed) {
      const { P: base, k } = powed.powOf;
      steps.push(`Write the power as repeated multiplication: $(${PT(base)})^{${k}} = ${Array(k).fill(`(${PT(base)})`).join("")}$.`);
    }
    let mono = pConst(sign);
    const sums = [];
    for (const f of fs) { if (f.sum) sums.push(f.P); else mono = pMul(mono, f.P); }
    let cur;
    if (!sums.length) cur = mono;
    else {
      cur = sums[0];
      for (let i = 1; i < sums.length; i++) cur = mulStep(cur, sums[i], steps);
      if (!(mono.size === 1 && qEq(pConstVal(mono), ONE))) {
        const mt = pTerms(mono)[0];
        cur = mulStep(mono, cur, steps, sign < 0 && pTerms(mono).length === 1 && qEq(qAbs(mt.c), ONE) && !Object.keys(mt.m).length ? "Distribute the minus sign: multiply" : "Distribute");
      }
    }
    pieces.push(...pTerms(cur));
  }
  const raw = termsTex(pieces, T);
  const fin = PT(P);
  if (raw !== fin) {
    steps.push(`Group like terms: $${groupLikeTex(pieces)}$.`);
    steps.push(`Combine them: $${fin}$.`);
  } else if (!expandedAny) {
    const already = astTex(ast, { num: T }) === fin;
    steps.push(already ? `There are no brackets to expand and no like terms to combine, so $${fin}$ is already in simplest form.` : `Write it in standard form: $${fin}$.`);
  } else if (terms.length > 1) steps.push(`There are no like terms left to combine: $${fin}$.`);
  return result(kind, steps, $(fin), plainPoly(P));
}

/* =============================================================== 13. quadratic & polynomial equations */

function radSimplify(n) { // n > 0 -> [k, m] with sqrt(n) = k sqrt(m)
  let k = 1, m = 1;
  for (const [p, e] of factorExp(n)) { k *= p ** Math.floor(e / 2); m *= p ** (e % 2); }
  return [k, m];
}
// a x^2 + b x + c = 0, integers, primitive, a > 0. Pushes steps; returns roots {tex, plain, val?: frac, num: number|null}
function quadCore(a, b, c, v, steps, brief) {
  const pr = printer(v);
  const roots = [];
  const ratRoot = (q) => ({ tex: T(q), plain: PL(q), val: q, num: qVal(q) });
  if (c === 0 && b === 0) {
    steps.push(`Divide both sides by $${a}$: $${v}^{2} = 0$. Only $0$ squared is $0$, so $${v} = 0$ (a double root).`);
    return [ratRoot(ZERO)];
  }
  if (c === 0) {
    const r = Q(-b, a);
    steps.push(`Factor out $${v}$: $${v}(${pr([a, b])}) = 0$. A product is zero only when a factor is zero, so $${v} = 0$ or $${pr([a, b])} = 0$, giving $${v} = ${T(r)}$.`);
    return [ratRoot(ZERO), ratRoot(r)].sort((x, y) => x.num - y.num);
  }
  if (b === 0) {
    const q = Q(-c, a);
    steps.push(`There is no $${v}$ term, so isolate $${v}^{2}$: $${v}^{2} = ${T(q)}$.`);
    if (q.n > 0) {
      const rn = iroot(q.n, 2), rd = iroot(q.d, 2);
      if (rn !== null && rd !== null) {
        const r = Q(rn, rd);
        steps.push(`Take the square root of both sides (remember both signs): $${v} = \\pm ${T(r)}$.`);
        return [ratRoot(qNeg(r)), ratRoot(r)];
      }
      const [k, m] = radSimplify(q.n * q.d);
      const co = Q(k, q.d);
      const body = `${co.n === 1 ? "" : co.n}\\sqrt{${m}}`;
      const tex = co.d === 1 ? body : `\\frac{${body}}{${co.d}}`;
      const plainBody = `${co.n === 1 ? "" : co.n}√${m}`;
      const plain = co.d === 1 ? plainBody : `${plainBody}/${co.d}`;
      steps.push(`Take the square root of both sides (remember both signs): $${v} = \\pm\\sqrt{${T(q)}}${q.d !== 1 || k !== 1 ? ` = \\pm ${tex}` : ""}$.`);
      const val = (co.n / co.d) * Math.sqrt(m);
      return [{ tex: "-" + tex, plain: "-" + plain, num: -val }, { tex, plain, num: val }];
    }
    const qa = qAbs(q);
    const rn = iroot(qa.n, 2), rd = iroot(qa.d, 2);
    let tex, plain;
    if (rn !== null && rd !== null) {
      const r = Q(rn, rd);
      tex = r.d === 1 ? `${r.n === 1 ? "" : r.n}i` : `\\frac{${r.n === 1 ? "" : r.n}i}{${r.d}}`;
      plain = r.d === 1 ? `${r.n === 1 ? "" : r.n}i` : `${r.n === 1 ? "" : r.n}i/${r.d}`;
    } else {
      const [k, m] = radSimplify(qa.n * qa.d);
      const co = Q(k, qa.d);
      const body = `${co.n === 1 ? "" : co.n}i\\sqrt{${m}}`;
      tex = co.d === 1 ? body : `\\frac{${body}}{${co.d}}`;
      plain = co.d === 1 ? `${co.n === 1 ? "" : co.n}i√${m}` : `${co.n === 1 ? "" : co.n}i√${m}/${co.d}`;
    }
    steps.push(`A real number squared is never negative, so there are no real solutions. Using $i = \\sqrt{-1}$: $${v} = \\pm\\sqrt{${T(q)}} = \\pm ${tex}$.`);
    return [{ tex, plain, num: null, complex: true }, { tex: "-" + tex, plain: "-" + plain, num: null, complex: true }];
  }
  const D = b * b - 4 * a * c;
  if (!Number.isSafeInteger(D)) throw new Error("overflow");
  steps.push(`Here $a = ${a}$, $b = ${b}$, $c = ${c}$. The discriminant is $b^{2} - 4ac = ${pn(Q(b))}^{2} - 4(${a})(${c}) = ${D}$${D > 0 ? " (positive: two real solutions)" : D === 0 ? " (zero: one repeated solution)" : " (negative: no real solutions, two complex ones)"}.`);
  const r = D >= 0 ? iroot(D, 2) : null;
  if (r !== null && !brief) {
    steps.push(`Because the discriminant is a perfect square, the quadratic factors.`);
    const fs = fac2([a, b, c], pr, steps);
    const lin = fs.map((f) => Q(f[1] * -1, f[0]));
    if (D === 0) {
      steps.push(`Set the repeated factor to zero: $${pr(fs[0])} = 0$, so $${v} = ${T(lin[0])}$ (a double root).`);
      return [ratRoot(lin[0])];
    }
    steps.push(`A product is zero only when one of its factors is zero: $${pr(fs[0])} = 0$ or $${pr(fs[1])} = 0$, so $${v} = ${T(lin[0])}$ or $${v} = ${T(lin[1])}$.`);
    return lin.map(ratRoot).sort((x, y) => x.num - y.num);
  }
  if (r !== null) {
    const r1 = Q(-b - r, 2 * a), r2 = Q(-b + r, 2 * a);
    steps.push(`Quadratic formula: $${v} = \\frac{-b \\pm \\sqrt{b^{2} - 4ac}}{2a} = \\frac{${-b} \\pm ${r}}{${2 * a}}$, so $${v} = ${T(r1)}$ or $${v} = ${T(r2)}$.`);
    return (qEq(r1, r2) ? [ratRoot(r1)] : [ratRoot(r1), ratRoot(r2)]).sort((x, y) => x.num - y.num);
  }
  steps.push(`The discriminant is not a perfect square, so use the quadratic formula: $${v} = \\frac{-b \\pm \\sqrt{b^{2} - 4ac}}{2a} = \\frac{${-b} \\pm \\sqrt{${D}}}{${2 * a}}$.`);
  const [k, m] = radSimplify(Math.abs(D));
  const im = D < 0;
  const radT = (kk) => (im ? `${kk === 1 ? "" : kk}i${m === 1 ? "" : `\\sqrt{${m}}`}` : `${kk === 1 ? "" : kk}\\sqrt{${m}}`);
  const radP = (kk) => (im ? `${kk === 1 ? "" : kk}i${m === 1 ? "" : `√${m}`}` : `${kk === 1 ? "" : kk}√${m}`);
  if (k !== 1 || im) steps.push(`Simplify the root: $\\sqrt{${D}} = ${im ? `\\sqrt{${-D}}\\,i = ` : ""}${radT(k)}$, so $${v} = \\frac{${-b} \\pm ${radT(k)}}{${2 * a}}$.`);
  const g = gcd(gcd(Math.abs(b), k), 2 * a);
  const Bn = -b / g, K = k / g, A2 = (2 * a) / g;
  if (g > 1) steps.push(`Divide every term on the top and the bottom by $${g}$: $${v} = ${A2 === 1 ? "" : "\\frac{"}${Bn === 0 ? "" : Bn + " "}\\pm ${radT(K)}${A2 === 1 ? "" : `}{${A2}}`}$.`);
  const one = (sg) => {
    const numT = Bn === 0 ? `${sg < 0 ? "-" : ""}${radT(K)}` : `${Bn} ${sg < 0 ? "-" : "+"} ${radT(K)}`;
    const numP = Bn === 0 ? `${sg < 0 ? "-" : ""}${radP(K)}` : `${Bn} ${sg < 0 ? "-" : "+"} ${radP(K)}`;
    const tex = A2 === 1 ? numT : `\\frac{${numT}}{${A2}}`;
    const plain = A2 === 1 ? numP : `(${numP})/${A2}`;
    const num = im ? null : (Bn + sg * K * Math.sqrt(m)) / A2;
    return { tex, plain, num, complex: im };
  };
  const out = [one(1), one(-1)];
  if (!im) out.sort((x, y) => x.num - y.num);
  return out;
}

function standardForm(P, v, steps, L, R) {
  // returns integer primitive coefficient array low->high with leading positive
  const co = pCoeffs(P, v);
  const D = co.reduce((acc, f) => lcm(acc, f.d), 1);
  let ints = co.map((f) => qMul(f, Q(D)).n);
  const zeroR = pIsZero(R);
  if (!zeroR || !pEq(L, P)) steps.push(`Move every term to one side so the equation equals zero: $${PT(P)} = 0$.`);
  if (D > 1) steps.push(`Multiply both sides by $${D}$ to clear the fractions: $${PT(pFromCoeffs(ints, v))} = 0$.`);
  let g = ints.reduce((acc, x) => gcd(acc, x), 0);
  if (ints[ints.length - 1] < 0) g = -g;
  if (g !== 1) {
    ints = ints.map((x) => x / g);
    steps.push(`Divide both sides by $${g}$: $${PT(pFromCoeffs(ints, v))} = 0$.`);
  }
  return ints;
}
function hQuadratic(La, Ra, L, R, v) {
  DEC = false;
  const steps = [];
  sidesStep(La, Ra, L, R, "=", steps);
  const P = pSub(L, R);
  const ints = standardForm(P, v, steps, L, R);
  const [c, b, a] = ints;
  const roots = quadCore(a, b, c, v, steps, false);
  const answer = roots.length === 1 ? `$${v} = ${roots[0].tex}$ (a double root)` : roots.map((r) => `$${v} = ${r.tex}$`).join(" or ");
  const plain = roots.length === 1 ? `${v} = ${roots[0].plain}` : roots.map((r) => `${v} = ${r.plain}`).join(" or ");
  let check;
  const rat = roots.filter((r) => r.val);
  if (rat.length === roots.length) {
    const parts = rat.map((r) => {
      const env = { [v]: r.val };
      if (!qEq(evalQ(La, env), evalQ(Ra, env))) throw new Error("check failed");
      return `$${v} = ${r.tex}$: left $${subLine(La, env)}$, right $${subLine(Ra, env)}$ ✓`;
    });
    check = `Check by substituting into the original equation. ${parts.join("; ")}.`;
  } else {
    // numeric verification
    for (const r of roots) {
      if (r.num === null) continue;
      const val = qVal(pEval(pFromCoeffs(ints.map((x) => Q(x)), v), { [v]: Q(1) })) * 0;
      const f = ints.reduce((acc, co, i) => acc + co * r.num ** i, 0);
      if (Math.abs(f) > 1e-6 * Math.max(1, ...ints.map(Math.abs))) throw new Error("numeric check failed");
      void val;
    }
    const reals = roots.filter((r) => r.num !== null);
    if (reals.length) check = `As decimals: ${reals.map((r) => `$${v} \\approx ${approx(r.num)}$`).join(" and ")}.`;
  }
  return result("quadratic", steps, answer, plain, check);
}
function hPolyEquation(La, Ra, L, R, v) {
  DEC = false;
  const steps = [];
  sidesStep(La, Ra, L, R, "=", steps);
  const P = pSub(L, R);
  const ints = standardForm(P, v, steps, L, R);
  const Pstd = pFromCoeffs(ints, v);
  const F = factorPoly(Pstd);
  steps.push(...F.steps);
  steps.push(`The factored equation is $${F.tex} = 0$.`);
  const roots = [];
  const sub = [];
  if (F.gcf.m[v]) { roots.push({ tex: "0", plain: "0", num: 0, val: ZERO }); sub.push(`$${v}${F.gcf.m[v] > 1 ? `^{${F.gcf.m[v]}}` : ""} = 0$ gives $${v} = 0$`); }
  for (const gr of F.groups) {
    const f = gr.f;
    if (f === null) return null;
    if (f.length === 2) {
      const r = Q(-f[1], f[0]);
      roots.push({ tex: T(r), plain: PL(r), num: qVal(r), val: r });
      sub.push(`$${printer(v)(f)} = 0$ gives $${v} = ${T(r)}$`);
    } else if (f.length === 3) {
      const qs = [];
      const rs = quadCore(f[0], f[1], f[2], v, qs, true);
      steps.push(`Solve $${printer(v)(f)} = 0$: ` + qs.join(" "));
      for (const r of rs) roots.push(r);
      sub.push(`$${printer(v)(f)} = 0$ gives ${rs.map((r) => `$${v} = ${r.tex}$`).join(" or ")}`);
    } else return null;
  }
  steps.push(`Set each factor equal to zero: ${sub.join("; ")}.`);
  const seen = new Set();
  const uniq = roots.filter((r) => (seen.has(r.tex) ? false : seen.add(r.tex)));
  uniq.sort((x, y) => (x.num === null ? 1 : y.num === null ? -1 : x.num - y.num));
  for (const r of uniq) {
    if (r.val) { if (pEval(Pstd, { [v]: r.val }).n !== 0) throw new Error("check failed"); }
    else if (r.num !== null) { const f = ints.reduce((acc, co, i) => acc + co * r.num ** i, 0); if (Math.abs(f) > 1e-6 * Math.max(1, ...ints.map(Math.abs))) throw new Error("check failed"); }
  }
  const answer = uniq.map((r) => `$${v} = ${r.tex}$`).join(uniq.length > 2 ? ", " : " or ");
  const plain = uniq.map((r) => `${v} = ${r.plain}`).join(uniq.length > 2 ? ", " : " or ");
  const ratRoots = uniq.filter((r) => r.val);
  const check = ratRoots.length ? `Check: substituting ${ratRoots.map((r) => `$${v} = ${r.tex}$`).join(", ")} into $${PT(Pstd)}$ gives $0$${ratRoots.length > 1 ? " each time" : ""} ✓` : undefined;
  return result("polynomial-equation", steps, answer, plain, check);
}

/* =============================================================== 14. absolute value */

function hAbsolute(La, Ra, op) {
  if (op !== "=") return null;
  let absNodes = 0, inner = null;
  for (const side of [La, Ra]) astHas(side, (x) => { if (x.t === "fn" && x.f === "abs") { absNodes++; inner = x.a; } return false; });
  if (absNodes !== 1) return null;
  if (astHas(inner, (x) => x.t === "fn")) return null;
  const U = "@";
  const opts = { abs: () => pVar(U) };
  const L = evalPoly(La, opts), R = evalPoly(Ra, opts);
  const E = pSub(L, R);
  const vars = pVars(E).filter((x) => x !== U);
  const I = evalPoly(inner);
  const iv = pVars(I);
  if (iv.length !== 1 || pDeg(I, iv[0]) !== 1) return null;
  const v = iv[0];
  if (vars.some((x) => x !== v)) return null;
  // E = k*U + (a v + b) with constant k
  let k = ZERO, rest = new Map();
  for (const t of E.values()) {
    if (t.m[U]) { if (t.m[U] !== 1 || Object.keys(t.m).length !== 1) return null; k = t.c; }
    else rest = pAdd(rest, pMono(t.c, t.m));
  }
  if (k.n === 0 || pDeg(rest, v) > 1) return null;
  DEC = astHasDecimal(La) || astHasDecimal(Ra);
  const Rhs = pScale(rest, qNeg(qInv(k))); // |I| = Rhs
  const steps = [];
  const absT = `|${PT(I)}|`;
  steps.push(`Start with $${astTex(La, { num: T })} = ${astTex(Ra, { num: T })}$.`);
  const isolated = (La.t === "fn" && La.f === "abs" && !astVars(Ra).includes(U)) && pEq(evalPoly(Ra), Rhs);
  if (!isolated) steps.push(`Isolate the absolute value: $${absT} = ${PT(Rhs)}$.`);
  const env = (x) => ({ [v]: x });
  const sols = [];
  if (pIsConst(Rhs)) {
    const c = pConstVal(Rhs);
    if (c.n < 0) {
      steps.push(`An absolute value is a distance, so it can never be negative. $${absT} = ${T(c)}$ has no solution.`);
      return result("absolute", steps, "No solution", "no solution");
    }
    if (c.n === 0) {
      steps.push(`Only $0$ has absolute value $0$, so $${PT(I)} = 0$.`);
      const r = linSolve(I, pConst(0), v, "=", steps);
      if (r.kind !== "one") return null;
      sols.push(r.val);
    } else {
      steps.push(`The expression inside is either $${T(c)}$ or $${T(qNeg(c))}$ (both are a distance $${T(c)}$ from zero). Solve both cases.`);
      for (const sg of [1, -1]) {
        const sub = [];
        const r = linSolve(I, pConst(qMul(c, Q(sg))), v, "=", sub);
        if (r.kind !== "one") return null;
        steps.push(`Case ${sg > 0 ? 1 : 2}: $${PT(I)} = ${T(qMul(c, Q(sg)))}$. ` + sub.join(" "));
        sols.push(r.val);
      }
    }
  } else {
    steps.push(`The right side contains $${v}$, so it must not be negative. Solve $${PT(I)} = ${PT(Rhs)}$ and $${PT(I)} = -(${PT(Rhs)})$, then check each answer.`);
    for (const sg of [1, -1]) {
      const sub = [];
      const r = linSolve(I, pScale(Rhs, Q(sg)), v, "=", sub);
      if (r.kind === "all") return null;
      steps.push(`Case ${sg > 0 ? 1 : 2}: $${PT(I)} = ${sg > 0 ? PT(Rhs) : PT(pNeg(Rhs))}$. ` + (sub.join(" ") || "") + (r.kind === "none" ? " No solution in this case." : ""));
      if (r.kind === "one") {
        const rv = pEval(Rhs, env(r.val));
        if (rv.n < 0) steps.push(`Reject $${v} = ${T(r.val)}$: it makes the right side $${T(rv)}$, which is negative.`);
        else sols.push(r.val);
      }
    }
  }
  const uniq = [];
  for (const s of sols) if (!uniq.some((u) => qEq(u, s))) uniq.push(s);
  uniq.sort((a, b) => qCmp(a, b));
  for (const s of uniq) if (!qEq(evalQ(La, env(s)), evalQ(Ra, env(s)))) return null;
  if (!uniq.length) return result("absolute", steps, "No solution", "no solution");
  const check = `Check in the original equation: ` + uniq.map((s) => `$${v} = ${T(s)}$: $${subLine(La, env(s))}$ and $${subLine(Ra, env(s))}$ ✓`).join("; ");
  return result("absolute", steps, uniq.map((s) => $(`${v} = ${T(s)}`)).join(" or "), uniq.map((s) => `${v} = ${PL(s)}`).join(" or "), check);
}

/* =============================================================== 15. exponential */

function hExponential(La, Ra) {
  const side = (n) => {
    n = strip(n);
    if (n.t === "pow") {
      if (astVars(n.a).length) return null;
      const base = evalQ(n.a);
      const E = evalPoly(n.b);
      return { base, E, ast: n };
    }
    if (astVars(n).length) return null;
    return { num: evalQ(n), ast: n };
  };
  const A = side(La), B = side(Ra);
  if (!A || !B) return null;
  const varSides = [A, B].filter((x) => x.E && pVars(x.E).length);
  if (!varSides.length) return null;
  const vars = [...new Set(varSides.flatMap((x) => pVars(x.E)))];
  if (vars.length !== 1) return null;
  const v = vars[0];
  for (const x of [A, B]) if (x.E && pDeg(x.E, v) > 1) return null;
  DEC = false;
  // express each side as r^(k * E)
  const info = [A, B].map((x) => {
    const q = x.E ? x.base : x.num;
    if (q.n <= 0) return null;
    const tp = toPow(q);
    if (!tp) return null;
    return { ...x, tp, q };
  });
  if (info.some((x) => !x)) return null;
  const rs = info.filter((x) => x.tp.r).map((x) => x.tp.r);
  if (!rs.length) return null;
  const r = rs[0];
  for (const x of info) if (x.tp.r && !qEq(x.tp.r, r)) return null;
  if (info.some((x) => x.E && x.tp.k === 0)) return null; // base 1
  const expo = (x) => (x.E ? pScale(x.E, Q(x.tp.k)) : pConst(x.tp.k));
  const EL = expo(info[0]), ER = expo(info[1]);
  const steps = [];
  const sideTex = (x) => astTex(x.ast);
  steps.push(`Start with $${sideTex(info[0])} = ${sideTex(info[1])}$.`);
  const rT = T(r);
  const rB = r.d === 1 ? rT : `\\left(${rT}\\right)`;
  const asPow = (x) => {
    if (x.E) {
      if (x.tp.k === 1) return `${rB}^{${PT(x.E)}}`;
      return `(${rB}^{${x.tp.k}})^{${PT(x.E)}} = ${rB}^{${PT(expo(x))}}`;
    }
    return x.tp.k === 1 ? rT : `${rB}^{${x.tp.k}}`;
  };
  const pieces = info.filter((x) => !(x.E && x.tp.k === 1)).map((x) => `$${x.E ? sideTex(x) : T(x.q)} = ${asPow(x)}$`);
  if (pieces.length) steps.push(`Write both sides as powers of the same base $${rT}$: ${pieces.join(" and ")}.`);
  steps.push(`The bases are equal, so the exponents must be equal: $${PT(EL)} = ${PT(ER)}$.`);
  const res = linSolve(EL, ER, v, "=", steps);
  if (res.kind !== "one") return null;
  const env = { [v]: res.val };
  let check;
  try {
    const lv = evalQ(La, env), rv = evalQ(Ra, env);
    if (!qEq(lv, rv)) return null;
    check = `Check: with $${v} = ${T(res.val)}$, the left side is $${subLine(La, env)}$ and the right side is $${subLine(Ra, env)}$ ✓`;
  } catch {
    // non-integer exponent: verify numerically
    const f = (x) => Math.pow(qVal(x.q), qVal(pEval(x.E || pConst(1), env)));
    const lv = info[0].E ? f(info[0]) : qVal(info[0].q), rv = info[1].E ? f(info[1]) : qVal(info[1].q);
    if (Math.abs(lv - rv) > 1e-9 * Math.max(1, Math.abs(lv))) return null;
    check = `Check: with $${v} = ${T(res.val)}$ the left side is $${rB}^{${T(pEval(EL, env))}}$ and the right side is $${rB}^{${T(pEval(ER, env))}}$, the same power of $${rT}$ ✓`;
  }
  return result("exponential", steps, $(`${v} = ${T(res.val)}`), `${v} = ${PL(res.val)}`, check);
}

/* =============================================================== 16. systems */

// Signed sum of items: { c, kind: "var", v } | { c, kind: "val", val } | { c, kind: "expr", P }
function mixTex(items) {
  let out = "";
  for (const it of items) {
    if (it.c.n === 0) continue;
    const a = qAbs(it.c), one = a.n === 1 && a.d === 1, lead = !out;
    let body;
    if (it.kind === "var") body = termBody(a, { [it.v]: 1 }, T);
    else if (it.kind === "val") body = one ? (lead && it.c.n > 0 ? T(it.val) : pn(it.val)) : `${T(a)}(${T(it.val)})`;
    else body = `${one ? "" : T(a)}(${PT(it.P)})`;
    out += lead ? (it.c.n < 0 ? "-" : "") + body : (it.c.n < 0 ? " - " : " + ") + body;
  }
  return out || "0";
}
function hSystem(parts) {
  const eqs = parts.map((p) => {
    const sr = splitRel(p);
    if (!sr || sr.op !== "=") throw new Error("not an equation");
    const La = parse(sr.Ls), Ra = parse(sr.Rs);
    const L = evalPoly(La), R = evalPoly(Ra);
    return { La, Ra, L, R, P: pSub(L, R) };
  });
  const vars = [...new Set(eqs.flatMap((e) => pVars(e.P)))].sort();
  if (vars.length !== 2) return null;
  for (const e of eqs) if (pDeg(e.P) > 1 || !pVars(e.P).length) return null;
  DEC = eqs.some((e) => astHasDecimal(e.La) || astHasDecimal(e.Ra));
  const [x, y] = vars;
  const co = (P, v) => (P.get(v + "^1") || { c: ZERO }).c;
  const steps = [];
  // standard form with integer coefficients
  const std = eqs.map((e) => {
    let a = co(e.P, x), b = co(e.P, y), c = qNeg(pConstVal(e.P));
    const D = [a, b, c].reduce((acc, f) => lcm(acc, f.d), 1);
    a = qMul(a, Q(D)); b = qMul(b, Q(D)); c = qMul(c, Q(D));
    return { a, b, c };
  });
  const lhs = (s) => PT(pAdd(pScale(pVar(x), s.a), pScale(pVar(y), s.b)));
  const stdT = (s) => `${lhs(s)} = ${T(s.c)}`;
  const origT = (e) => `${astTex(e.La, { num: T })} = ${astTex(e.Ra, { num: T })}`;
  const changed = eqs.some((e, i) => origT(e) !== stdT(std[i]));
  steps.push(`Label the equations: (1) $${origT(eqs[0])}$ and (2) $${origT(eqs[1])}$.`);
  if (changed) steps.push(`Write both in the form $a${x} + b${y} = c$: (1) $${stdT(std[0])}$ and (2) $${stdT(std[1])}$.`);
  const [s1, s2] = std;
  const det = qSub(qMul(s1.a, s2.b), qMul(s2.a, s1.b));
  const finish = (xv, yv) => {
    const env = { [x]: xv, [y]: yv };
    for (const e of eqs) if (!qEq(evalQ(e.La, env), evalQ(e.Ra, env))) throw new Error("check failed");
    const check = `Check both original equations with $${x} = ${T(xv)}$, $${y} = ${T(yv)}$: (1) $${subLine(eqs[0].La, env)}$ and $${subLine(eqs[0].Ra, env)}$ ✓; (2) $${subLine(eqs[1].La, env)}$ and $${subLine(eqs[1].Ra, env)}$ ✓`;
    return result("system", steps, `$${x} = ${T(xv)}$, $${y} = ${T(yv)}$`, `${x} = ${PL(xv)}, ${y} = ${PL(yv)}`, check);
  };
  if (det.n === 0) {
    // parallel or identical
    const k = s1.a.n !== 0 ? qDiv(s2.a, s1.a) : qDiv(s2.b, s1.b);
    const same = qEq(qMul(s1.c, k), s2.c) && qEq(qMul(s1.a, k), s2.a) && qEq(qMul(s1.b, k), s2.b);
    steps.push(`Compare the equations: the left side of (2) is $${T(k)}$ times the left side of (1)${same ? `, and so is the right side. The two equations describe the same line.` : `, but the right side is not. The lines are parallel and never meet.`}`);
    if (same) return result("system", steps, `Infinitely many solutions (both equations describe the same line, $${stdT(s1)}$)`, "infinitely many solutions");
    return result("system", steps, `No solution (the lines are parallel)`, "no solution");
  }
  // substitution if an original equation is already solved for a variable
  const solvedFor = (e) => {
    for (const [side, other] of [[e.La, e.R], [e.Ra, e.L]]) {
      const sv = strip(side);
      if (sv.t === "var" && !pVars(other).includes(sv.v)) return { v: sv.v, expr: other };
    }
    return null;
  };
  let sIdx = -1, sol = null;
  for (let i = 0; i < 2; i++) { const r = solvedFor(eqs[i]); if (r) { sIdx = i; sol = r; break; } }
  // an equation with a single variable is solved directly
  const single = std.findIndex((s) => s.a.n === 0 || s.b.n === 0);
  if (single >= 0 && !sol) {
    const s = std[single];
    const v1 = s.a.n === 0 ? y : x;
    const coef = s.a.n === 0 ? s.b : s.a;
    const val = qDiv(s.c, coef);
    steps.push(`Equation (${single + 1}) has only $${v1}$: $${v1} = ${T(s.c)} \\div ${pn(coef)} = ${T(val)}$.`);
    sol = { v: v1, expr: pConst(val) };
    sIdx = single;
  }
  if (sol) {
    const other = eqs[1 - sIdx];
    const w = sol.v === x ? y : x;
    const os = std[1 - sIdx];
    const cw = w === x ? os.a : os.b, cv = w === x ? os.b : os.a;
    const subL = pAdd(pScale(pVar(w), cw), pScale(sol.expr, cv));
    const itW = { c: cw, kind: "var", v: w };
    const itV = pIsConst(sol.expr) ? { c: cv, kind: "val", val: pConstVal(sol.expr) } : { c: cv, kind: "expr", P: sol.expr };
    const shown = mixTex(w < sol.v ? [itW, itV] : [itV, itW]);
    if (pIsConst(sol.expr)) steps.push(`Substitute $${sol.v} = ${T(pConstVal(sol.expr))}$ into equation (${2 - sIdx}): $${shown} = ${T(os.c)}$.`);
    else steps.push(`Equation (${sIdx + 1}) gives $${sol.v} = ${PT(sol.expr)}$. Substitute this into equation (${2 - sIdx}): $${shown} = ${T(os.c)}$.`);
    void other;
    const sub = [];
    if (PT(subL) !== shown) steps.push(`Expand and simplify: $${PT(subL)} = ${T(os.c)}$.`);
    const r = linSolve(subL, pConst(os.c), w, "=", sub);
    if (r.kind !== "one") return null;
    steps.push(...sub);
    const vv = pEval(sol.expr, { [w]: r.val });
    if (!pIsConst(sol.expr)) steps.push(`Substitute back: $${sol.v} = ${polySubTex(sol.expr, { [w]: r.val })} = ${T(vv)}$.`);
    return finish(w === x ? r.val : vv, w === y ? r.val : vv);
  }
  // elimination
  const ints = std.every((s) => [s.a, s.b, s.c].every((f) => f.d === 1));
  if (!ints) return null;
  const cost = (v) => { const c1 = Math.abs((v === x ? s1.a : s1.b).n), c2 = Math.abs((v === x ? s2.a : s2.b).n); return lcm(c1, c2) * 2 + (Math.sign((v === x ? s1.a : s1.b).n) === Math.sign((v === x ? s2.a : s2.b).n) ? 1 : 0); };
  const elim = cost(y) <= cost(x) ? y : x;
  const keep = elim === x ? y : x;
  const g1 = elim === x ? s1.a.n : s1.b.n, g2 = elim === x ? s2.a.n : s2.b.n;
  const Lm = lcm(Math.abs(g1), Math.abs(g2));
  const k1 = Lm / Math.abs(g1), k2 = Lm / Math.abs(g2);
  const scale = (s, k) => ({ a: qMul(s.a, Q(k)), b: qMul(s.b, Q(k)), c: qMul(s.c, Q(k)) });
  const e1 = scale(s1, k1), e2 = scale(s2, k2);
  if (k1 !== 1 || k2 !== 1) {
    const parts2 = [];
    if (k1 !== 1) parts2.push(`multiply (1) by $${k1}$: $${stdT(e1)}$`);
    if (k2 !== 1) parts2.push(`multiply (2) by $${k2}$: $${stdT(e2)}$`);
    steps.push(`Make the $${elim}$ coefficients match in size: ${parts2.join("; ")}.`);
  }
  const same = Math.sign(g1) === Math.sign(g2);
  const comb = same ? { a: qSub(e1.a, e2.a), b: qSub(e1.b, e2.b), c: qSub(e1.c, e2.c) } : { a: qAdd(e1.a, e2.a), b: qAdd(e1.b, e2.b), c: qAdd(e1.c, e2.c) };
  const kc = keep === x ? comb.a : comb.b;
  steps.push(`${same ? "Subtract the second equation from the first" : "Add the two equations"} to eliminate $${elim}$: $${PT(pScale(pVar(keep), kc))} = ${T(comb.c)}$.`);
  const kv = qDiv(comb.c, kc);
  if (!(kc.n === 1 && kc.d === 1)) steps.push(`Divide both sides by $${T(kc)}$: $${keep} = ${T(kv)}$.`);
  // back-substitute into the equation with the smaller elim coefficient
  const useIdx = Math.abs(g1) <= Math.abs(g2) ? 0 : 1;
  const s = std[useIdx];
  const ce = elim === x ? s.a : s.b, ck = keep === x ? s.a : s.b;
  const itK = { c: ck, kind: "val", val: kv }, itE = { c: ce, kind: "var", v: elim };
  const shown = mixTex(keep < elim ? [itK, itE] : [itE, itK]);
  steps.push(`Substitute $${keep} = ${T(kv)}$ into equation (${useIdx + 1}): $${shown} = ${T(s.c)}$.`);
  const restC = qSub(s.c, qMul(ck, kv));
  const ev = qDiv(restC, ce);
  steps.push(`So $${PT(pScale(pVar(elim), ce))} = ${ck.n === 0 ? "" : `${T(s.c)} - ${pn(qMul(ck, kv))} = `}${T(restC)}$${ce.n === 1 && ce.d === 1 ? "" : `, and $${elim} = ${T(ev)}$`}.`);
  return finish(keep === x ? kv : ev, keep === y ? kv : ev);
}

/* =============================================================== 17. derivative */

function stripFx(e) {
  return e.replace(/^(?:[fgyh]\s*\(\s*[a-z]\s*\)|y)\s*=\s*/, "").trim();
}
function powerRuleLines(P, v) {
  const lines = [];
  for (const t of pTerms(P)) {
    const e = t.m[v] || 0;
    const term = termsTex([t], T);
    const D = pDiff(pMono(t.c, t.m), v);
    if (e === 0) lines.push(`$\\frac{d}{d${v}}(${term}) = 0$ (a constant)`);
    else if (e === 1) lines.push(`$\\frac{d}{d${v}}(${term}) = ${PT(D)}$`);
    else {
      const cOne = t.c.n === 1 && t.c.d === 1;
      const mid = cOne ? `${e}${v}${e - 1 > 1 ? `^{${e - 1}}` : ""}` : `${e} \\cdot ${pn(t.c)}${v}${e - 1 > 1 ? `^{${e - 1}}` : ""}`;
      const fin = PT(D);
      lines.push(`$\\frac{d}{d${v}}(${term}) = ${mid}${mid === fin ? "" : ` = ${fin}`}$`);
    }
  }
  return lines;
}
function hDerivative(s) {
  let m, order = 1, expr, wrt = null, at = null;
  if ((m = /^(?:the\s+)?(second|2nd|third|3rd)?\s*derivative\s*(?:of\s*)?(.+?)(?:\s*(?:with respect to|wrt)\s*([a-z]))?(?:\s*(?:at|when|where)\s*([a-z])\s*=\s*(-?\d+(?:\.\d+)?(?:\/\d+)?))?$/.exec(s))) {
    order = !m[1] ? 1 : /^(second|2nd)$/.test(m[1]) ? 2 : 3; expr = m[2]; wrt = m[3] || null; at = m[5] || null;
  } else if ((m = /^differentiate\s*(.+?)(?:\s*(?:with respect to|wrt)\s*([a-z]))?(?:\s*(?:at|when|where)\s*([a-z])\s*=\s*(-?\d+(?:\.\d+)?(?:\/\d+)?))?$/.exec(s))) {
    expr = m[1]; wrt = m[2] || null; at = m[4] || null;
  } else if ((m = /^d\s*(?:\^\s*(2|3))?\s*\/\s*d\s*([a-z])\s*(?:\^\s*(2|3))?\s*(?:of\s*)?(.+)$/.exec(s))) {
    if ((m[1] || "1") !== (m[3] || "1")) return null;
    order = m[1] ? Number(m[1]) : 1; wrt = m[2]; expr = m[4];
  } else if ((m = /^(?:(?:[fgh]\s*'+\s*\(\s*x\s*\))\s*(?:of|for|if|when|where|given)?\s*)?[fgh]\s*\(\s*x\s*\)\s*=\s*([^,;]+?)\s*[,;]?\s*(?:find\s*)?([fgh])\s*('+)\s*\(\s*x\s*\)$/.exec(s))) {
    expr = m[1]; order = m[3].length;
  } else if ((m = /^([fgh])\s*('+)\s*\(\s*x\s*\)\s*(?:of|for|if|when|where|given)?\s*[fgh]\s*\(\s*x\s*\)\s*=\s*(.+)$/.exec(s))) {
    expr = m[3]; order = m[2].length;
  } else return null;
  if (order > 3) return null;
  expr = stripFx(expr.trim());
  const ast = parse(expr);
  const vars = astVars(ast);
  if (vars.length > 1) return null;
  const v = wrt || vars[0] || "x";
  if (vars.length === 1 && vars[0] !== v) return null;
  DEC = astHasDecimal(ast);
  const P = evalPoly(ast);
  const steps = [];
  const dv = `\\frac{d}{d${v}}`;
  let D;
  const top = strip(ast);
  const fName = order === 1 ? "f'" : order === 2 ? "f''" : "f'''";
  if (order === 1 && top.t === "mul" && astVars(top.a).length && astVars(top.b).length && (needsExpand(top.a) || needsExpand(top.b) || isSum(strip(top.a)) || isSum(strip(top.b)))) {
    const u = evalPoly(top.a), w = evalPoly(top.b);
    const du = pDiff(u, v), dw = pDiff(w, v);
    steps.push(`This is a product $u \\cdot w$ with $u = ${PT(u)}$ and $w = ${PT(w)}$. Use the product rule: $(uw)' = u'w + uw'$.`);
    steps.push(`Differentiate each factor with the power rule: $u' = ${PT(du)}$ and $w' = ${PT(dw)}$.`);
    D = pAdd(pMul(du, w), pMul(u, dw));
    steps.push(`So $${fName}(${v}) = (${PT(du)})(${PT(w)}) + (${PT(u)})(${PT(dw)})$.`);
    steps.push(`Expand and combine like terms: $${fName}(${v}) = ${PT(D)}$.`);
    if (!pEq(D, pDiff(P, v))) throw new Error("product rule mismatch");
  } else {
    if (needsExpand(ast)) steps.push(`Expand first so every term is a power of $${v}$: $${PT(P)}$.`);
    else if (astTex(ast, { num: T }) !== PT(P)) steps.push(`Write it as a sum of powers of $${v}$: $${PT(P)}$.`);
    steps.push(`Use the power rule $${dv}(a${v}^{n}) = na${v}^{n-1}$ on each term (the derivative of a constant is $0$):\n${powerRuleLines(P, v).join("\n")}`);
    D = pDiff(P, v);
    steps.push(`Add the results: $${order === 1 ? fName : "f'"}(${v}) = ${PT(D)}$.`);
    for (let k = 2; k <= order; k++) {
      const nm = k === 2 ? "f''" : "f'''";
      steps.push(`Differentiate again for the ${k === 2 ? "second" : "third"} derivative:\n${powerRuleLines(D, v).join("\n")}`);
      D = pDiff(D, v);
      steps.push(`So $${nm}(${v}) = ${PT(D)}$.`);
    }
  }
  let answer = $(`${fName}(${v}) = ${PT(D)}`), plain = `${fName}(${v}) = ${plainPoly(D)}`;
  if (at !== null) {
    const a = qOf(at);
    const val = pEval(D, { [v]: a });
    steps.push(`Substitute $${v} = ${T(a)}$: $${fName}(${T(a)}) = ${polySubTex(D, { [v]: a })} = ${T(val)}$.`);
    answer = $(`${fName}(${T(a)}) = ${T(val)}`); plain = `${fName}(${PL(a)}) = ${PL(val)}`;
  }
  return result("derivative", steps, answer, plain);
}

/* =============================================================== 18. integral */

function hIntegral(s) {
  const m = /^(?:the\s+)?(?:indefinite\s+|definite\s+)?(?:integral|antiderivative|anti-derivative|integrate|primitive)\s*(?:of\s*)?(.+?)\s*(?:d([a-z]))?(?:\s*(?:from|between)\s*(-?\d+(?:\.\d+)?(?:\/\d+)?)\s*(?:to|and)\s*(-?\d+(?:\.\d+)?(?:\/\d+)?))?$/.exec(s);
  if (!m) return null;
  let expr = stripFx(m[1]).replace(/\s*(?:with respect to|wrt)\s*[a-z]$/, "");
  const ast = parse(expr);
  const vars = astVars(ast);
  if (vars.length > 1) return null;
  const v = m[2] || vars[0] || "x";
  if (vars.length === 1 && vars[0] !== v) return null;
  DEC = astHasDecimal(ast);
  const P = evalPoly(ast);
  const steps = [];
  if (needsExpand(ast)) steps.push(`Expand first so every term is a power of $${v}$: $${PT(P)}$.`);
  else if (astTex(ast, { num: T }) !== PT(P)) steps.push(`Write it as a sum of powers of $${v}$: $${PT(P)}$.`);
  const lines = [];
  for (const t of pTerms(P)) {
    const e = t.m[v] || 0;
    const I = pInteg(pMono(t.c, t.m), v);
    const term = termsTex([t], T);
    if (e === 0) lines.push(`$\\int ${term}\\,d${v} = ${PT(I)}$`);
    else {
      const cOne = t.c.n === 1 && t.c.d === 1;
      const mid = `${cOne ? "" : pn(t.c) + " \\cdot "}\\frac{${v}^{${e + 1}}}{${e + 1}}`;
      lines.push(`$\\int ${term}\\,d${v} = ${mid} = ${PT(I)}$`);
    }
  }
  const F = pInteg(P, v);
  if (!pEq(pDiff(F, v), P)) throw new Error("integral check");
  steps.push(`Use the power rule for integrals, $\\int a${v}^{n}\\,d${v} = \\frac{a${v}^{n+1}}{n+1}$, on each term:\n${lines.join("\n")}`);
  if (m[3] === undefined) {
    steps.push(`Add the results and the constant of integration $C$: $${PT(F)} + C$.`);
    return result("integral", steps, $(`\\int (${PT(P)})\\,d${v} = ${PT(F)} + C`), `${plainPoly(F)} + C`, `Check: differentiating $${PT(F)} + C$ gives back $${PT(P)}$ ✓`);
  }
  const a = qOf(m[3]), b = qOf(m[4]);
  const Fa = pEval(F, { [v]: a }), Fb = pEval(F, { [v]: b });
  const val = qSub(Fb, Fa);
  steps.push(`An antiderivative is $F(${v}) = ${PT(F)}$ (no $+ C$ needed for a definite integral).`);
  steps.push(`Evaluate at the upper limit: $F(${T(b)}) = ${polySubTex(F, { [v]: b })} = ${T(Fb)}$.`);
  steps.push(`Evaluate at the lower limit: $F(${T(a)}) = ${polySubTex(F, { [v]: a })} = ${T(Fa)}$.`);
  steps.push(`Subtract: $F(${T(b)}) - F(${T(a)}) = ${T(Fb)} - ${pn(Fa)} = ${T(val)}$.`);
  const fa = fracAns(val);
  return result("integral", steps, $(`\\int_{${T(a)}}^{${T(b)}} (${PT(P)})\\,d${v} = ${fa.tex}`), fa.plain);
}

/* =============================================================== 19. points */

function hPoints(s) {
  const P = "(-?\\d+(?:\\.\\d+)?(?:\\/\\d+)?)";
  const re = new RegExp(`\\(\\s*${P}\\s*,\\s*${P}\\s*\\)`, "g");
  const pts = [...s.matchAll(re)].map((x) => [qOf(x[1]), qOf(x[2])]);
  if (pts.length !== 2) return null;
  const words = s.replace(re, " ");
  if (words.replace(/\b(?:the|of|a|an|between|and|from|to|through|passing|joining|connecting|points?|line|segment|slope|gradient|distance|length|midpoint|middle|mid point|equation|find|what|is)\b|[\s,:]/g, "") !== "") return null;
  let kind = null;
  if (/equation/.test(words) || (/line/.test(words) && !/slope|gradient|distance|length|midpoint|mid point|middle/.test(words))) kind = "line";
  else if (/slope|gradient/.test(words)) kind = "slope";
  else if (/distance|length/.test(words)) kind = "distance";
  else if (/midpoint|mid point|middle/.test(words)) kind = "midpoint";
  if (!kind) return null;
  DEC = /\./.test(s);
  const [[x1, y1], [x2, y2]] = pts;
  const pt = (x, y) => `(${T(x)}, ${T(y)})`;
  const steps = [`Call the points $(x_1, y_1) = ${pt(x1, y1)}$ and $(x_2, y_2) = ${pt(x2, y2)}$.`];
  const dx = qSub(x2, x1), dy = qSub(y2, y1);
  if (kind === "slope" || kind === "line") {
    if (qEq(x1, x2) && qEq(y1, y2)) return null;
    steps.push(`Slope $m = \\frac{y_2 - y_1}{x_2 - x_1} = \\frac{${T(y2)} - ${pn(y1)}}{${T(x2)} - ${pn(x1)}} = \\frac{${T(dy)}}{${T(dx)}}${dx.n !== 0 && !(dx.n === 1 && dx.d === 1) ? ` = ${T(qDiv(dy, dx))}` : ""}$.`);
    if (dx.n === 0) {
      steps.push(`The run $x_2 - x_1$ is $0$, and we cannot divide by zero: the line is vertical.`);
      if (kind === "slope") return result("points", steps, "The slope is not defined (vertical line)", "no slope (vertical line)");
      steps.push(`Every point on a vertical line has the same $x$-coordinate.`);
      return result("points", steps, $(`x = ${T(x1)}`), `x = ${PL(x1)}`);
    }
    const mm = qDiv(dy, dx);
    if (kind === "slope") return result("points", steps, $(`m = ${T(mm)}`), `m = ${PL(mm)}`, mm.n === 0 ? `A slope of $0$ means the line is horizontal.` : undefined);
    const b = qSub(y1, qMul(mm, x1));
    steps.push(`Use $y = mx + b$ with the point $${pt(x1, y1)}$: $${T(y1)} = ${T(mm)}(${T(x1)}) + b$, so $b = ${T(y1)} - ${pn(qMul(mm, x1))} = ${T(b)}$.`);
    const lineP = pAdd(pScale(pVar("x"), mm), pConst(b));
    const lt = `y = ${PT(lineP)}`;
    if (!qEq(pEval(lineP, { x: x2 }), y2)) throw new Error("line check");
    return result("points", steps, $(lt), `y = ${plainPoly(lineP)}`, `Check with $${pt(x2, y2)}$: $${polySubTex(lineP, { x: x2 })} = ${T(y2)}$ ✓`);
  }
  if (kind === "distance") {
    const sq = qAdd(qMul(dx, dx), qMul(dy, dy));
    steps.push(`Distance $d = \\sqrt{(x_2 - x_1)^{2} + (y_2 - y_1)^{2}} = \\sqrt{(${T(dx)})^{2} + (${T(dy)})^{2}} = \\sqrt{${T(qMul(dx, dx))} + ${T(qMul(dy, dy))}} = \\sqrt{${T(sq)}}$.`);
    // simplify sqrt(p/q) = sqrt(p q)/q
    const [k, mr] = radSimplify(sq.n * sq.d || 0);
    const co = Q(k, sq.d);
    let tex, plain, num = Math.sqrt(qVal(sq));
    if (sq.n === 0) { tex = "0"; plain = "0"; }
    else if (mr === 1) { tex = T(co); plain = PL(co); steps.push(`$${T(sq)}$ is a perfect square, so $d = ${tex}$.`); }
    else {
      const body = `${co.n === 1 ? "" : co.n}\\sqrt{${mr}}`;
      tex = co.d === 1 ? body : `\\frac{${body}}{${co.d}}`;
      plain = (co.n === 1 ? "" : co.n) + "√" + mr + (co.d === 1 ? "" : "/" + co.d);
      steps.push(`Simplify the root: $\\sqrt{${T(sq)}} = ${tex} \\approx ${approx(num)}$.`);
    }
    return result("points", steps, $(`d = ${tex}`), `d = ${plain}`);
  }
  const mx = qDiv(qAdd(x1, x2), Q(2)), my = qDiv(qAdd(y1, y2), Q(2));
  steps.push(`Midpoint $= \\left(\\frac{x_1 + x_2}{2}, \\frac{y_1 + y_2}{2}\\right) = \\left(\\frac{${T(x1)} + ${pn(x2)}}{2}, \\frac{${T(y1)} + ${pn(y2)}}{2}\\right) = ${pt(mx, my)}$.`);
  return result("points", steps, $(pt(mx, my)), `(${PL(mx)}, ${PL(my)})`);
}

/* =============================================================== 20. statistics */

function hStats(s) {
  const m = /^((?:(?:the\s+)?(?:mean|average|median|mode|range|statistics|stats)\s*(?:,|and|&)?\s*)+)(?:of|for)?\s*(?:the\s+)?(?:numbers|data(?: set)?|set|values|list)?\s*(?:of)?\s*:?\s*(.+)$/.exec(s);
  if (!m) return null;
  const kw = m[1];
  const list = m[2].replace(/[{}[\]()]/g, " ").replace(/\band\b/g, " ");
  const toks = list.split(/[\s,;]+/).filter(Boolean);
  if (toks.length < 1 || toks.length > 200) return null;
  if (!toks.every((t) => new RegExp(`^${NUM}$`).test(t))) return null;
  const vals = toks.map(qDec);
  DEC = toks.some((t) => t.includes("."));
  const want = {
    mean: /mean|average|stat/.test(kw), median: /median|stat/.test(kw), mode: /mode|stat/.test(kw), range: /range|stat/.test(kw),
  };
  const steps = [], ans = [], plain = [];
  const n = vals.length;
  const showV = (arr) => arr.map((x) => T(x)).join(", ");
  const sorted = vals.slice().sort((a, b) => qCmp(a, b));
  const shownum = (v) => { const d = DEC || decStr(v) !== null ? decStr(v) : null; return d !== null && (DEC || v.d === 1 || true) ? d : `${fTex(v)} \\approx ${approx(v)}`; };
  const shownumP = (v) => { const d = decStr(v); return d !== null ? d : `${fStr(v)} ≈ ${approx(v)}`; };
  if (want.mean) {
    const sum = vals.reduce((a, b) => qAdd(a, b), ZERO);
    const mean = qDiv(sum, Q(n));
    steps.push(`**Mean:** add the values: $${vals.map((x, i) => (i ? pn(x) : T(x))).join(" + ")} = ${T(sum)}$. There are $${n}$ values, so the mean is $${T(sum)} \\div ${n} = ${shownum(mean)}$.`);
    ans.push(`mean $= ${shownum(mean)}$`); plain.push(`mean = ${shownumP(mean)}`);
  }
  if (want.median) {
    let med;
    const ord = `Put the values in order: $${showV(sorted)}$.`;
    if (n % 2) { med = sorted[(n - 1) / 2]; steps.push(`**Median:** ${ord} With $${n}$ values the middle one is value number $${(n + 1) / 2}$: $${T(med)}$.`); }
    else {
      const a = sorted[n / 2 - 1], b = sorted[n / 2];
      med = qDiv(qAdd(a, b), Q(2));
      steps.push(`**Median:** ${ord} With $${n}$ values (an even number) the median is halfway between the two middle values $${T(a)}$ and $${T(b)}$: $\\frac{${T(a)} + ${pn(b)}}{2} = ${shownum(med)}$.`);
    }
    ans.push(`median $= ${shownum(med)}$`); plain.push(`median = ${shownumP(med)}`);
  }
  if (want.mode) {
    const counts = [];
    for (const v of sorted) { const c = counts.find((x) => qEq(x.v, v)); if (c) c.k++; else counts.push({ v, k: 1 }); }
    const max = Math.max(...counts.map((c) => c.k));
    const modes = counts.filter((c) => c.k === max).map((c) => c.v);
    const tally = counts.map((c) => `$${T(c.v)}$ (${c.k}×)`).join(", ");
    if (max === 1 || modes.length === counts.length) {
      steps.push(`**Mode:** count each value: ${tally}. Every value appears the same number of times, so there is no mode.`);
      ans.push(`no mode`); plain.push(`no mode`);
    } else {
      steps.push(`**Mode:** count each value: ${tally}. The most frequent ${modes.length > 1 ? "values are" : "value is"} $${showV(modes)}$ (appearing ${max} times).`);
      ans.push(`mode $= ${showV(modes)}$`); plain.push(`mode = ${modes.map(PL).join(", ")}`);
    }
  }
  if (want.range) {
    const r = qSub(sorted[n - 1], sorted[0]);
    steps.push(`**Range:** largest $-$ smallest $= ${T(sorted[n - 1])} - ${pn(sorted[0])} = ${T(r)}$.`);
    ans.push(`range $= ${T(r)}$`); plain.push(`range = ${PL(r)}`);
  }
  if (!steps.length) return null;
  return result("stats", steps, ans.join(", "), plain.join(", "));
}

/* =============================================================== 21. logarithms */

function hLog(s) {
  let m, bs = null, xs = null;
  const QV = "(\\d+(?:\\.\\d+)?(?:\\s*\\/\\s*\\d+)?)";
  if ((m = new RegExp(`^log\\s*(?:base|to the base|to base)\\s*${QV}\\s*(?:of\\s*)?\\(?\\s*${QV}\\s*\\)?$`).exec(s))) { bs = m[1]; xs = m[2]; }
  else if ((m = new RegExp(`^log\\s*_\\s*\\{?\\s*${QV}\\s*\\}?\\s*(?:of\\s*)?\\(?\\s*${QV}\\s*\\)?$`).exec(s))) { bs = m[1]; xs = m[2]; }
  else if ((m = new RegExp(`^log\\s*(\\d+)\\s*\\(\\s*${QV}\\s*\\)$`).exec(s))) { bs = m[1]; xs = m[2]; }
  else if ((m = new RegExp(`^log\\s*(?:of\\s*)?\\(?\\s*${QV}\\s*\\)?$`).exec(s))) { bs = "10"; xs = m[1]; }
  else if ((m = new RegExp(`^log\\s*${QV}\\s*\\(?\\s*base\\s*${QV}\\s*\\)?$`).exec(s))) { bs = m[2]; xs = m[1]; }
  else return null;
  const b = qOf(bs), x = qOf(xs);
  if (b.n <= 0 || qEq(b, ONE) || x.n <= 0) return null;
  DEC = /\./.test(bs + xs);
  const tb = toPow(b), tx = toPow(x);
  if (!tb || !tx) return null;
  let y;
  if (tx.k === 0) y = ZERO;
  else { if (!qEq(tb.r, tx.r)) return null; y = Q(tx.k, tb.k); }
  const bT = T(b), xT = T(x);
  const steps = [`Let $y = \\log_{${bT}} ${xT}$. By definition of a logarithm, this means $${b.d === 1 ? bT : `\\left(${bT}\\right)`}^{y} = ${xT}$.`];
  if (tx.k === 0) steps.push(`Any non-zero number to the power $0$ is $1$, so $y = 0$.`);
  else {
    const r = tb.r, rT = r.d === 1 ? T(r) : `\\left(${T(r)}\\right)`;
    if (tb.k === 1) {
      steps.push(`Write $${xT}$ as a power of $${bT}$: $${xT} = ${rT}^{${tx.k}}$.`);
      steps.push(`So $${rT}^{y} = ${rT}^{${tx.k}}$, and equal bases mean equal exponents: $y = ${tx.k}$.`);
    } else {
      steps.push(`Write both numbers as powers of $${T(r)}$: $${bT} = ${rT}^{${tb.k}}$ and $${xT} = ${rT}^{${tx.k}}$.`);
      steps.push(`Then $(${rT}^{${tb.k}})^{y} = ${rT}^{${tx.k}}$, so $${tb.k}y = ${tx.k}$ and $y = ${T(y)}$.`);
    }
  }
  const check = y.d === 1 ? `Check: $${b.d === 1 ? bT : `\\left(${bT}\\right)`}^{${T(y)}} = ${T(qPow(b, y.n))}$ ✓` : undefined;
  if (y.d === 1 && !qEq(qPow(b, y.n), x)) return null;
  return result("logarithm", steps, $(`\\log_{${bT}} ${xT} = ${T(y)}`), PL(y), check);
}

/* =============================================================== equations dispatcher */

function hEquation(s) {
  s = s.replace(/^solve\s*(?:for\s+[a-z]\s*)?[:,]?\s*/, "").replace(/^(?:for\s+)?[a-z]\s*:\s*/, "").replace(/\s*,?\s*(?:solve\s+)?for\s+[a-z]$/, "").trim();
  if (!/[=<>]/.test(s)) return null;
  const parts = s.split(/\s*(?:;|,|\band\b|\n)\s*/).filter(Boolean);
  if (parts.length === 2 && parts.every((p) => /=/.test(p) && !/[<>]/.test(p))) return hSystem(parts);
  if (parts.length !== 1) return null;
  const sr = splitRel(s);
  if (!sr) return null;
  const La = parse(sr.Ls), Ra = parse(sr.Rs);
  const op = sr.op;
  if (astHas(La, (x) => x.t === "fn" && x.f === "abs") || astHas(Ra, (x) => x.t === "fn" && x.f === "abs")) return hAbsolute(La, Ra, op);
  if (astHas(La, (x) => x.t === "fn") || astHas(Ra, (x) => x.t === "fn")) return null;
  const varExp = (n) => astHas(n, (x) => x.t === "pow" && astVars(x.b).length > 0);
  if (varExp(La) || varExp(Ra)) return op === "=" ? hExponential(La, Ra) : null;
  const L = evalPoly(La), R = evalPoly(Ra);
  const P = pSub(L, R);
  const vars = [...new Set([...pVars(L), ...pVars(R)])];
  if (vars.length !== 1) return null;
  const v = vars[0];
  const deg = pDeg(P, v);
  if (op !== "=") return deg <= 1 ? hLinear(La, Ra, op, L, R, v) : null;
  if (deg <= 1) {
    if (pDeg(L, v) > 1 || pDeg(R, v) > 1) {
      // squares cancel: show as a linear equation after simplifying
      return hLinear(La, Ra, op, L, R, v);
    }
    return hLinear(La, Ra, op, L, R, v);
  }
  if (deg === 2) return hQuadratic(La, Ra, L, R, v);
  if (deg <= 6) return hPolyEquation(La, Ra, L, R, v);
  return null;
}

/* =============================================================== main */

function validate(r) {
  if (!r || typeof r !== "object") return null;
  const texts = [...(r.steps || []), r.answer, r.answerPlain, ...(r.check ? [r.check] : [])];
  if (!Array.isArray(r.steps) || !r.steps.length) return null;
  for (const t of texts) {
    if (typeof t !== "string" || !t.trim()) return null;
    if (/NaN|undefined|Infinity(?!\})|\[object/.test(t.replace(/\\infty/g, ""))) return null;
    const dollars = (t.replace(/\\\$/g, "").match(/\$/g) || []).length;
    if (dollars % 2) return null;
  }
  return r;
}

const HANDLERS = [
  (s) => (/^(?:the\s+)?(?:mean|average|median|mode|range|statistics|stats)\b/.test(s) ? hStats(s) : null),
  (s) => (/\(\s*-?[\d./]+\s*,\s*-?[\d./]+\s*\)/.test(s) && /slope|gradient|distance|length|midpoint|mid point|middle|line|equation/.test(s) ? hPoints(s) : null),
  (s) => hGcdLcm(s),
  (s) => hPrimeFactors(s),
  (s) => hPercent(s) || hToPercent(s),
  (s) => (/fraction|decimal|frac\b/.test(s) ? hDecimalFraction(s) : null),
  (s) => (/^log/.test(s) ? hLog(s) : null),
  (s) => (/derivative|differentiate|^d\s*\^?\s*\d?\s*\/\s*d|'\s*\(/.test(s) ? hDerivative(s) : null),
  (s) => (/integral|integrate|antiderivative|anti-derivative|primitive/.test(s) ? hIntegral(s) : null),
  (s) => (/^(?:factori[sz]e|factor|fully factor|completely factor)\b/.test(s) ? hFactor(s) : null),
  (s) => {
    const m = /^(?:expand|multiply out|multiply|foil|distribute)\s*(?:and simplify\s*)?:?\s*(.+)$/.exec(s);
    return m ? hExpandSimplify(m[1], "expand") : null;
  },
  (s) => hRadicals(s),
  (s) => hSimplifyFraction(s),
  (s) => hEquation(s),
  (s) => {
    const m = /^(?:simplify|collect like terms(?: in)?|combine like terms(?: in)?|reduce)\s*:?\s*(.+)$/.exec(s);
    if (!m) return null;
    const inner = m[1];
    if (/[a-z]/.test(inner.replace(/sqrt|cbrt|abs/g, ""))) return hExpandSimplify(inner, "simplify");
    return hFractions(inner) || hArith(inner);
  },
  (s) => {
    if (/[=<>]/.test(s)) return null;
    const quick = hPowers(s) || hFractions(s);
    if (quick) return quick;
    const letters = s.replace(/sqrt|cbrt|abs/g, "").replace(/(\d|\))\s*x\s*(?=[\d(])/g, "$1*");
    if (/[a-z]/.test(letters) && !/\b(?:times|plus|minus|divided by)\b/.test(s)) {
      const ast = parse(s);
      const P = evalPoly(ast);
      if (pIsConst(P)) return null;
      const changed = astTex(ast, { num: T }) !== PT(P);
      if (changed) return hExpandSimplify(s, needsExpand(ast) ? "expand" : "simplify");
      if (pDeg(P) >= 2) return factorExpr(s, false);
      return null;
    }
    return hArith(s);
  },
];

export function solve(text) {
  const s = normalize(text);
  if (!s) return null;
  for (const h of HANDLERS) {
    let r = null;
    try { DEC = false; r = h(s); } catch (e) { r = null; if (globalThis.__SOLVER_DEBUG) console.log("solver:", e && e.message); }
    if (r) {
      const v = validate(r);
      if (!v && globalThis.__SOLVER_DEBUG) console.log("solver: invalid output", JSON.stringify(r));
      return v;
    }
  }
  return null;
}

export function detect(text) {
  const r = solve(text);
  return r ? r.family : null;
}
