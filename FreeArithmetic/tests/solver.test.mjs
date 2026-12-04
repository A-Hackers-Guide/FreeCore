// Tests for engine/solver.js (the homework helper).
// Hand-written cases with known answers for every family, plus seeded randomised
// round trips: problems are generated from chosen solutions and the solver's
// answer is checked independently (exact fractions from engine/num.js, a small
// complex-number evaluator for roots, numeric differentiation/integration).
import test from "node:test";
import assert from "node:assert/strict";
import { solve, detect, FAMILIES } from "../engine/solver.js";
import { makeRng } from "../engine/rng.js";
import { frac, fAdd, fSub, fMul, fDiv, fStr, fEq, gcd, lcm, isPrime, polyExpr } from "../engine/num.js";

const IDS = new Set(FAMILIES.map((f) => f.id));

/* ------------------------------------------------------------ helpers */

function wellFormed(r, input) {
  assert.ok(r, `expected a solution for "${input}"`);
  assert.ok(IDS.has(r.family), `unknown family ${r.family}`);
  assert.equal(typeof r.title, "string");
  assert.ok(r.title.length > 0);
  assert.ok(Array.isArray(r.steps) && r.steps.length > 0, `no steps for "${input}"`);
  const texts = [...r.steps, r.answer, r.answerPlain, ...(r.check !== undefined ? [r.check] : [])];
  for (const t of texts) {
    assert.equal(typeof t, "string", `non-string text for "${input}"`);
    assert.ok(t.trim().length > 0, `empty text for "${input}"`);
    assert.ok(!/NaN|undefined|\[object|null/.test(t), `bad text "${t}" for "${input}"`);
    const d = (t.replace(/\\\$/g, "").match(/\$/g) || []).length;
    assert.equal(d % 2, 0, `unbalanced $ in "${t}" for "${input}"`);
    // braces balanced inside maths
    let depth = 0;
    for (const ch of t.replace(/\\[{}]/g, "")) { if (ch === "{") depth++; if (ch === "}") depth--; assert.ok(depth >= 0, `brace order in "${t}"`); }
    assert.equal(depth, 0, `unbalanced braces in "${t}" for "${input}"`);
  }
}
function S(input) { const r = solve(input); wellFormed(r, input); return r; }

// Complex/real evaluator for answerPlain expressions: numbers, variables, i, √N,
// + - * / ^ ( ), implicit multiplication.
const C = (re, im = 0) => ({ re, im });
const cadd = (a, b) => C(a.re + b.re, a.im + b.im);
const csub = (a, b) => C(a.re - b.re, a.im - b.im);
const cmul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const cdiv = (a, b) => { const d = b.re * b.re + b.im * b.im; return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
function cpow(a, n) { let r = C(1); for (let k = 0; k < Math.abs(n); k++) r = cmul(r, a); return n < 0 ? cdiv(C(1), r) : r; }
function cev(src, vars = {}) {
  const s = String(src).replace(/\s+/g, "").replace(/×/g, "*");
  let p = 0;
  const err = (m) => { throw new Error(`${m} at ${p} in "${s}"`); };
  const startsAtom = () => p < s.length && /[\d.(√a-z]/.test(s[p]);
  function expr() { let v = term(); while (s[p] === "+" || s[p] === "-") { const o = s[p++]; const t = term(); v = o === "+" ? cadd(v, t) : csub(v, t); } return v; }
  function term() {
    let v = unary();
    for (;;) {
      if (s[p] === "*" || s[p] === "/") { const o = s[p++]; const t = unary(); v = o === "*" ? cmul(v, t) : cdiv(v, t); }
      else if (startsAtom()) v = cmul(v, power());
      else return v;
    }
  }
  function unary() { if (s[p] === "-") { p++; return cmul(C(-1), unary()); } if (s[p] === "+") { p++; return unary(); } return power(); }
  function power() {
    const b = atom();
    if (s[p] === "^") { p++; let sg = 1; if (s[p] === "-") { sg = -1; p++; } const m = /^\d+/.exec(s.slice(p)); if (!m) err("exponent"); p += m[0].length; return cpow(b, sg * Number(m[0])); }
    return b;
  }
  function atom() {
    const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(p));
    if (m) { p += m[0].length; return C(parseFloat(m[0])); }
    if (s[p] === "(") { p++; const v = expr(); if (s[p] !== ")") err("missing )"); p++; return v; }
    if (s[p] === "√") { p++; const a = atom(); return C(Math.sqrt(a.re)); }
    if (s[p] === "i") { p++; return C(0, 1); }
    if (/[a-z]/.test(s[p])) { const v = s[p++]; if (!(v in vars)) err("unbound " + v); return C(vars[v]); }
    err("unexpected");
  }
  const v = expr();
  if (p !== s.length) err("trailing");
  return v;
}
const rev = (src, vars) => { const v = cev(src, vars); assert.ok(Math.abs(v.im) < 1e-9, `complex value for ${src}`); return v.re; };
const close = (a, b, tol = 1e-7) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
// "x = 2 or x = -3/2", "x = 1, x = 2" -> ["2", "-3/2"]
function roots(plain, v = "x") {
  return plain.split(/ or |, /).map((t) => { const m = new RegExp(`^${v} = (.+?)( \\(.*\\))?$`).exec(t.trim()); assert.ok(m, `bad root text "${t}"`); return m[1]; });
}
function qOfStr(s) {
  s = s.trim();
  if (/^-?\d+\/\d+$/.test(s)) { const [a, b] = s.split("/").map(Number); return frac(a, b); }
  if (/^-?\d+(\.\d+)?$/.test(s)) return frac(Number(s));
  throw new Error("not a rational: " + s);
}
const first = (plain) => plain.split(" = ")[0];

// polynomial helpers for building test problems (coeffs high -> low, numbers)
const pmul = (A, B) => { const o = Array(A.length + B.length - 1).fill(0); A.forEach((a, i) => B.forEach((b, j) => { o[i + j] += a * b; })); return o; };
function ptext(co, v = "x") { // human text like "3x^2 - 2x + 1"
  const deg = co.length - 1;
  let out = "";
  co.forEach((c, i) => {
    if (!c) return;
    const k = deg - i, a = Math.abs(c);
    const body = k === 0 ? String(a) : (a === 1 ? "" : String(a)) + v + (k > 1 ? "^" + k : "");
    out += out ? (c < 0 ? " - " : " + ") + body : (c < 0 ? "-" : "") + body;
  });
  return out || "0";
}
const peval = (co, x) => co.reduce((a, c) => a * x + c, 0);

/* ------------------------------------------------------------ hand-written cases */

const CASES = [
  // [input, family, answerPlain]
  ["12 * (3 + 4) - 6 / 2", "arithmetic", "81"],
  ["2 + 3 * 4^2", "arithmetic", "50"],
  ["(5 - 8) * 2 + 1/2", "arithmetic", "-11/2 = -5 1/2"],
  ["2 * -3", "arithmetic", "-6"],
  ["1/2 + 1/3 + 1/4", "arithmetic", "13/12 = 1 1/12"],
  ["0.1 + 0.2", "arithmetic", "0.3"],
  ["1.5 * 4 - 0.25", "arithmetic", "5.75"],
  ["3 x 4 + 2", "arithmetic", "14"],
  ["8 / 4 / 2", "arithmetic", "1"],
  ["2^(1+2) - 1", "arithmetic", "7"],
  ["sqrt(16) + 3", "arithmetic", "7"],
  ["|3 - 7| * 2", "arithmetic", "8"],
  ["what is 3 + 4 × 2?", "arithmetic", "11"],
  ["10 - 2 * (3 - 5)^2", "arithmetic", "2"],
  ["6 ÷ 2(1 + 2)", "arithmetic", "9"],
  ["1/2 + 3/4", "fractions", "5/4 = 1 1/4"],
  ["1 3/4 + 2 1/2", "fractions", "17/4 = 4 1/4"],
  ["2/3 ÷ 4/9", "fractions", "3/2 = 1 1/2"],
  ["5/6 - 1/4", "fractions", "7/12"],
  ["1/2 of 3/4", "fractions", "3/8"],
  ["-1 1/2 + 3/4", "fractions", "-3/4"],
  ["2 1/3 × 1 1/2", "fractions", "7/2 = 3 1/2"],
  ["3/4 - 3/4", "fractions", "0"],
  ["1 ½ + ¼", "fractions", "7/4 = 1 3/4"],
  ["simplify 6/8", "simplify-fraction", "3/4"],
  ["reduce 42/56", "simplify-fraction", "3/4"],
  ["simplify 7/13", "simplify-fraction", "7/13"],
  ["12/18", "simplify-fraction", "2/3"],
  ["simplify -6/8", "simplify-fraction", "-3/4"],
  ["simplify 18/4", "simplify-fraction", "9/2 = 4 1/2"],
  ["convert 0.375 to a fraction", "decimal-fraction", "3/8"],
  ["2.75 as a fraction", "decimal-fraction", "11/4 = 2 3/4"],
  ["0.5 to fraction", "decimal-fraction", "1/2"],
  ["-0.04 as a fraction", "decimal-fraction", "-1/25"],
  ["3/8 to decimal", "decimal-fraction", "0.375"],
  ["1 3/4 to a decimal", "decimal-fraction", "1.75"],
  ["2/3 as a decimal", "decimal-fraction", "0.666… (6 repeats)"],
  ["1/6 to decimal", "decimal-fraction", "0.1666… (6 repeats)"],
  ["1/7 to decimal", "decimal-fraction", "0.142857142857… (142857 repeats)"],
  ["15% of 80", "percent", "12"],
  ["12.5% of 64", "percent", "8"],
  ["what percent is 12 of 48", "percent", "25%"],
  ["what percent of 48 is 12", "percent", "25%"],
  ["12 is what percent of 48", "percent", "25%"],
  ["12 out of 48 as a percent", "percent", "25%"],
  ["what percent is 1 of 3", "percent", "100/3 ≈ 33.3333%"],
  ["12 is 25% of what", "percent", "48"],
  ["25% of what is 12", "percent", "48"],
  ["percent change from 40 to 50", "percent", "25% increase"],
  ["percent decrease from 50 to 40", "percent", "20% decrease"],
  ["increase 80 by 15%", "percent", "92"],
  ["decrease 80 by 15%", "percent", "68"],
  ["35% as a decimal", "percent", "0.35"],
  ["35% as a fraction", "percent", "7/20"],
  ["0.35 as a percent", "percent", "35%"],
  ["3/8 as a percent", "percent", "37.5%"],
  ["gcd 84 36", "gcd-lcm", "GCD = 12"],
  ["gcf of 12, 18 and 30", "gcd-lcm", "GCD = 6"],
  ["greatest common divisor of 48 and 180", "gcd-lcm", "GCD = 12"],
  ["hcf of 17 and 5", "gcd-lcm", "GCD = 1"],
  ["lcm of 4 and 6", "gcd-lcm", "LCM = 12"],
  ["lcm(4, 6, 10)", "gcd-lcm", "LCM = 60"],
  ["least common multiple of 21 and 6", "gcd-lcm", "LCM = 42"],
  ["prime factorization of 360", "prime-factors", "360 = 2^3 × 3^2 × 5"],
  ["prime factors of 1001", "prime-factors", "1001 = 7 × 11 × 13"],
  ["prime factorization of 97", "prime-factors", "97 is prime"],
  ["factor 360", "prime-factors", "360 = 2^3 × 3^2 × 5"],
  ["prime factorisation of 1024", "prime-factors", "1024 = 2^10"],
  ["sqrt(72)", "radicals", "6√2"],
  ["√72", "radicals", "6√2"],
  ["simplify √200", "radicals", "10√2"],
  ["square root of 50", "radicals", "5√2"],
  ["cube root of 54", "radicals", "3∛2"],
  ["cbrt(-54)", "radicals", "-3∛2"],
  ["sqrt(-16)", "radicals", "4i"],
  ["sqrt(-12)", "radicals", "2i√3"],
  ["sqrt(144)", "radicals", "12"],
  ["3sqrt(12)", "radicals", "6√3"],
  ["sqrt(15)", "radicals", "√15"],
  ["2^10", "powers", "1024"],
  ["(-3)^4", "powers", "81"],
  ["(-2)^5", "powers", "-32"],
  ["-2^4", "powers", "-16"],
  ["2^-3", "powers", "1/8"],
  ["(2/3)^3", "powers", "8/27"],
  ["5^0", "powers", "1"],
  ["2^64", "powers", "18446744073709551616"],
  ["3 squared", "powers", "9"],
  ["2 to the power of 5", "powers", "32"],
  ["1.5^2", "powers", "2.25"],
  ["2⁸", "powers", "256"],
  ["2x + 3 = 11", "linear", "x = 4"],
  ["2x+3=11", "linear", "x = 4"],
  ["solve 3(x-2) = 2x + 5", "linear", "x = 11"],
  ["x/2 + 1/3 = 5/6", "linear", "x = 1"],
  ["0.5x + 1.2 = 3.7", "linear", "x = 5"],
  ["5 = 2x + 1", "linear", "x = 2"],
  ["solve for x: 4x - 7 = 9", "linear", "x = 4"],
  ["solve 4x - 7 = 9 for x", "linear", "x = 4"],
  ["Find x: 3(x + 4) = 2(x - 1)", "linear", "x = -14"],
  ["2(x+1) = 2x + 2", "linear", "infinitely many solutions"],
  ["2x + 1 = 2x + 5", "linear", "no solution"],
  ["7 - 3y = 2y - 8", "linear", "y = 3"],
  ["(x + 1)/3 = (x - 1)/2", "linear", "x = 5"],
  ["x^2 + 3x = x^2 + 6", "linear", "x = 2"],
  ["3x − 7 > 5", "inequality", "x > 4"],
  ["-2x + 1 <= 9", "inequality", "x >= -4"],
  ["x/3 >= -2", "inequality", "x >= -6"],
  ["5 - x < 2", "inequality", "x > 3"],
  ["4 > 2x - 6", "inequality", "x < 5"],
  ["2x + 1 ≤ 2x + 3", "inequality", "all real numbers"],
  ["2x + 5 < 2x + 1", "inequality", "no solution"],
  ["solve |2x-1| = 5", "absolute", "x = -2 or x = 3"],
  ["3|x + 2| - 4 = 8", "absolute", "x = -6 or x = 2"],
  ["|x - 3| = -2", "absolute", "no solution"],
  ["|x| = 0", "absolute", "x = 0"],
  ["|x-3| = 2x", "absolute", "x = 1"],
  ["abs(4 - x) = 1", "absolute", "x = 3 or x = 5"],
  ["x^2 - 5x + 6 = 0", "quadratic", "x = 2 or x = 3"],
  ["x² − 5x + 6 = 0", "quadratic", "x = 2 or x = 3"],
  ["2x^2 + 3x - 2 = 0", "quadratic", "x = -2 or x = 1/2"],
  ["6x^2 = x + 2", "quadratic", "x = -1/2 or x = 2/3"],
  ["x^2 + 4x + 1 = 0", "quadratic", "x = -2 - √3 or x = -2 + √3"],
  ["2x^2 - 4x - 3 = 0", "quadratic", "x = (2 - √10)/2 or x = (2 + √10)/2"],
  ["x^2 + 2x + 5 = 0", "quadratic", "x = -1 + 2i or x = -1 - 2i"],
  ["x^2 + x + 1 = 0", "quadratic", "x = (-1 + i√3)/2 or x = (-1 - i√3)/2"],
  ["x^2 = 16", "quadratic", "x = -4 or x = 4"],
  ["x^2 = 8", "quadratic", "x = -2√2 or x = 2√2"],
  ["x^2 + 9 = 0", "quadratic", "x = 3i or x = -3i"],
  ["3x^2 = 12x", "quadratic", "x = 0 or x = 4"],
  ["x^2 - 6x + 9 = 0", "quadratic", "x = 3"],
  ["4x^2 - 12x + 9 = 0", "quadratic", "x = 3/2"],
  ["x(x+1) = 12", "quadratic", "x = -4 or x = 3"],
  ["x^2/2 - x = 4", "quadratic", "x = -2 or x = 4"],
  ["(x - 1)^2 = 4", "quadratic", "x = -1 or x = 3"],
  ["x^3 - 6x^2 + 11x - 6 = 0", "polynomial-equation", "x = 1, x = 2, x = 3"],
  ["x^3 = 4x", "polynomial-equation", "x = -2, x = 0, x = 2"],
  ["x^4 - 5x^2 + 4 = 0", "polynomial-equation", "x = -2, x = -1, x = 1, x = 2"],
  ["x^3 - 1 = 0", "polynomial-equation", "x = 1, x = (-1 + i√3)/2, x = (-1 - i√3)/2"],
  ["2x + 3y = 12 and x - y = 1", "system", "x = 3, y = 2"],
  ["y = 2x + 1, y = -x + 7", "system", "x = 2, y = 5"],
  ["3x + 2y = 7 and 5x - 3y = -1", "system", "x = 1, y = 2"],
  ["x = 3 and x + y = 5", "system", "x = 3, y = 2"],
  ["x + y = 3 and 2x + 2y = 6", "system", "infinitely many solutions"],
  ["x + y = 3; x + y = 5", "system", "no solution"],
  ["a + b = 10 and a - b = 4", "system", "a = 7, b = 3"],
  ["x/2 + y/3 = 2 and x - y = -1", "system", "x = 2, y = 3"],
  ["expand (x+2)(x-3)", "expand", "x^2 - x - 6"],
  ["expand (2x - 1)^2", "expand", "4x^2 - 4x + 1"],
  ["expand 3x(x^2 - 4)", "expand", "3x^3 - 12x"],
  ["expand (x+1)^3", "expand", "x^3 + 3x^2 + 3x + 1"],
  ["expand (x+y)(x-y)", "expand", "x^2 - y^2"],
  ["expand 2(x+3) - 4(x-1)", "expand", "-2x + 10"],
  ["expand -(x+2)", "expand", "-x - 2"],
  ["expand (x+1)(x+2)(x+3)", "expand", "x^3 + 6x^2 + 11x + 6"],
  ["(x+2)(x-3)", "expand", "x^2 - x - 6"],
  ["multiply (a + 2b)(a - b)", "expand", "a^2 + ab - 2b^2"],
  ["factor x^2+7x+12", "factor", "(x + 3)(x + 4)"],
  ["factor 6x^2 + 11x - 10", "factor", "(3x - 2)(2x + 5)"],
  ["factor x^2 - 9", "factor", "(x - 3)(x + 3)"],
  ["factor 4x^2+12x+9", "factor", "(2x + 3)^2"],
  ["factor 2x^3 - 8x", "factor", "2x(x - 2)(x + 2)"],
  ["factor x^3 + 5x^2 + 6x", "factor", "x(x + 2)(x + 3)"],
  ["factor x^3 - 27", "factor", "(x - 3)(x^2 + 3x + 9)"],
  ["factor 8x^3 + 1", "factor", "(2x + 1)(4x^2 - 2x + 1)"],
  ["factor x^4 - 16", "factor", "(x - 2)(x + 2)(x^2 + 4)"],
  ["factor x^2 + 1", "factor", "x^2 + 1"],
  ["factor -x^2 + 5x - 6", "factor", "-(x - 2)(x - 3)"],
  ["factor x^2 - y^2", "factor", "(x - y)(x + y)"],
  ["factor x^2 + 5xy + 6y^2", "factor", "(x + 2y)(x + 3y)"],
  ["factor 6x^2y + 9xy^2", "factor", "3xy(2x + 3y)"],
  ["factor 3x + 6", "factor", "3(x + 2)"],
  ["factor x^3 - 6x^2 + 11x - 6", "factor", "(x - 1)(x - 2)(x - 3)"],
  ["factor 2x^2 + 4x + 2", "factor", "2(x + 1)^2"],
  ["factorise 9x^2 - 25", "factor", "(3x - 5)(3x + 5)"],
  ["x^2+7x+12", "factor", "(x + 3)(x + 4)"],
  ["simplify 3x + 2 - x + 5", "simplify", "2x + 7"],
  ["simplify 2(x + 3) - 4(x - 1)", "simplify", "-2x + 10"],
  ["simplify 2x^2 + 3x - x^2 + 4 - x", "simplify", "x^2 + 2x + 4"],
  ["3x + 2x", "simplify", "5x"],
  ["simplify 3x + 2", "simplify", "3x + 2"],
  ["simplify 4a + 3b - a + 2b", "simplify", "3a + 5b"],
  ["derivative of 3x^4 - 2x + 1", "derivative", "f'(x) = 12x^3 - 2"],
  ["d/dx x^3", "derivative", "f'(x) = 3x^2"],
  ["derivative of (x^2+1)(x-3)", "derivative", "f'(x) = 3x^2 - 6x + 1"],
  ["differentiate x^3 + 2x", "derivative", "f'(x) = 3x^2 + 2"],
  ["second derivative of x^4", "derivative", "f''(x) = 12x^2"],
  ["d^2/dx^2 x^3", "derivative", "f''(x) = 6x"],
  ["f(x) = x^2 + 3x, find f'(x)", "derivative", "f'(x) = 2x + 3"],
  ["f'(x) for f(x) = 5x^3", "derivative", "f'(x) = 15x^2"],
  ["derivative of x^2 at x = 3", "derivative", "f'(3) = 6"],
  ["derivative of 7", "derivative", "f'(x) = 0"],
  ["d/dt t^2", "derivative", "f'(t) = 2t"],
  ["integrate 3x^2+2", "integral", "x^3 + 2x + C"],
  ["integral of x^2 dx", "integral", "(1/3)x^3 + C"],
  ["∫ 3x² dx", "integral", "x^3 + C"],
  ["antiderivative of 5", "integral", "5x + C"],
  ["integrate x^2 from 0 to 3", "integral", "9"],
  ["integral of 2x+1 from 1 to 2", "integral", "4"],
  ["integrate x^2 from -1 to 1/2", "integral", "3/8"],
  ["integrate (x+1)(x-1)", "integral", "(1/3)x^3 - x + C"],
  ["slope of (1,2) and (4,8)", "points", "m = 2"],
  ["slope between (1, 2) and (3, 2)", "points", "m = 0"],
  ["slope of (2,3) and (2,7)", "points", "no slope (vertical line)"],
  ["gradient of (0,1) and (3,0)", "points", "m = -1/3"],
  ["distance between (1,2) and (4,6)", "points", "d = 5"],
  ["distance between (0,0) and (1,1)", "points", "d = √2"],
  ["distance from (1/2, 0) to (0, 1/2)", "points", "d = √2/2"],
  ["midpoint of (-2,3) and (4,7)", "points", "(1, 5)"],
  ["midpoint of (1,2) and (4,7)", "points", "(5/2, 9/2)"],
  ["equation of the line through (1,2) and (3,6)", "points", "y = 2x"],
  ["line through (2,3) and (2,7)", "points", "x = 2"],
  ["equation of the line through (0,1) and (2,0)", "points", "y = -(1/2)x + 1"],
  ["mean of 3, 5, 7, 10", "stats", "mean = 6.25"],
  ["median 4 8 1 9", "stats", "median = 6"],
  ["median of 5, 1, 3", "stats", "median = 3"],
  ["mode of 2, 3, 3, 5", "stats", "mode = 3"],
  ["mode 1 2 3", "stats", "no mode"],
  ["mode of 1, 1, 2, 2, 3", "stats", "mode = 1, 2"],
  ["range of 12, 4, 9", "stats", "range = 8"],
  ["mean median mode and range of 2, 4, 4, 5, 10", "stats", "mean = 5, median = 4, mode = 4, range = 8"],
  ["average of 1.5, 2.5, 4", "stats", "mean = 8/3 ≈ 2.6667"],
  ["mean of -2, 4", "stats", "mean = 1"],
  ["log base 2 of 32", "logarithm", "5"],
  ["log(1000)", "logarithm", "3"],
  ["log_4 8", "logarithm", "3/2"],
  ["log₂ 64", "logarithm", "6"],
  ["log base 2 of 1/8", "logarithm", "-3"],
  ["log2(32)", "logarithm", "5"],
  ["log base 9 of 27", "logarithm", "3/2"],
  ["log base 10 of 0.001", "logarithm", "-3"],
  ["log base 5 of 1", "logarithm", "0"],
  ["2^(x) = 32", "exponential", "x = 5"],
  ["3^(2x - 1) = 27", "exponential", "x = 2"],
  ["4^x = 8", "exponential", "x = 3/2"],
  ["5^(x+1) = 1/25", "exponential", "x = -3"],
  ["2^(x+1) = 4^x", "exponential", "x = 1"],
  ["9^x = 27^(x-1)", "exponential", "x = 3"],
];

test("hand-written cases: family and answer", () => {
  for (const [input, fam, ans] of CASES) {
    const r = S(input);
    assert.equal(r.family, fam, `family for "${input}"`);
    assert.equal(r.answerPlain, ans, `answer for "${input}"`);
    assert.equal(detect(input), fam);
  }
});

test("every family has hand-written cases", () => {
  const seen = new Set(CASES.map((c) => c[1]));
  for (const f of FAMILIES) assert.ok(seen.has(f.id), `no cases for ${f.id}`);
});

test("FAMILIES examples all solve with their own family", () => {
  assert.ok(FAMILIES.length >= 20);
  for (const f of FAMILIES) {
    assert.ok(f.id && f.name && Array.isArray(f.examples) && f.examples.length >= 2, `family ${f.id}`);
    for (const ex of f.examples) {
      const r = S(ex);
      assert.equal(r.family, f.id, `example "${ex}" of ${f.id} solved as ${r.family}`);
    }
  }
});

test("linear equations and quadratics include a substitution check", () => {
  for (const q of ["2x + 3 = 11", "solve 3(x-2) = 2x + 5", "x^2 - 5x + 6 = 0", "2x + 3y = 12 and x - y = 1", "solve |2x-1| = 5", "3x - 7 > 5"]) {
    const r = S(q);
    assert.ok(r.check && /✓/.test(r.check), `check for ${q}`);
  }
});

test("inequality steps mention the sign flip when dividing by a negative", () => {
  const r = S("-3x + 2 > 11");
  assert.equal(r.answerPlain, "x < -3");
  assert.ok(r.steps.some((s) => /reverses the inequality/.test(s)));
});

test("quadratic shows the discriminant and the formula when needed", () => {
  const r = S("x^2 + 4x + 1 = 0");
  assert.ok(r.steps.some((s) => /discriminant/.test(s) && /= 12/.test(s)));
  assert.ok(r.steps.some((s) => /quadratic formula/.test(s)));
  const r2 = S("x^2 + 2x + 5 = 0");
  assert.ok(r2.steps.some((s) => /no real solutions/.test(s)));
});

test("fraction addition shows a common denominator", () => {
  const r = S("1/2 + 3/4");
  assert.ok(r.steps.some((s) => /least common denominator/.test(s)));
});

test("order of operations: one step per operation", () => {
  const r = S("12 * (3 + 4) - 6 / 2");
  assert.equal(r.steps.length, 5);
  assert.ok(/brackets/i.test(r.steps[1]));
});

/* ------------------------------------------------------------ unsupported input */

const UNSUPPORTED = [
  "", "   ", "hello", "what is love", "x", "2x + 3", "solve x^2 + y = 3", "x^2 > 4", "sin(30)", "2x + 3 = 11 = 4", "(", ")", "1/0 + 2",
  "1/(x+1) = 2", "sqrt(x) = 3", "x^100 = 1", "2^1000", "12345678901234567890 + 1", "log base 2 of 3", "abc = 5", "2^x = 7", "e^x = 5",
  "x^3 + x + 1 = 0", "factor x^4 + 4", "log base 1 of 5", "log 0", "0^0", "3/4 / 0", "5", "integral of x^-1", "derivative of x^2y",
  "prime factorization of 1", "x^2 + 3x + 1 < 0", "|x| < 3", "2x + 3y = 6", "gcd 0 5", "mean of", "mode of a, b", "slope of (1,2)",
  "solve 2x + 3 = 11 and 3x = 9 and y = 2", "....", "$$$", "\\frac{1}{2}", "x =", "= 5", "2 3 + 4", "derivative of sin x", "simplify sqrt(x)",
  null, undefined, 42, {}, "a".repeat(1000),
];
test("unsupported input returns null and never throws", () => {
  for (const q of UNSUPPORTED) {
    let r;
    assert.doesNotThrow(() => { r = solve(q); }, `threw for ${JSON.stringify(q)}`);
    assert.equal(r, null, `expected null for ${JSON.stringify(q)}, got ${r && r.family}: ${r && r.answerPlain}`);
    assert.equal(detect(q), null);
  }
});

test("fuzz: random strings never throw and any result is well formed", () => {
  const r = makeRng("solver-fuzz");
  const alphabet = "0123456789xyz+-*/^()=<>|.,  ²√%abcdefgslopqrt";
  const words = ["solve", "factor", "expand", "simplify", "derivative of", "integrate", "gcd", "lcm", "mean of", "log base", "sqrt", "percent", "of", "and", "slope of", "(1,2)", "to decimal"];
  for (let i = 0; i < 3000; i++) {
    let s = "";
    const n = r.int(1, 25);
    for (let k = 0; k < n; k++) s += r.chance(0.15) ? " " + r.pick(words) + " " : alphabet[r.int(0, alphabet.length - 1)];
    let out;
    assert.doesNotThrow(() => { out = solve(s); }, `threw for "${s}"`);
    if (out) wellFormed(out, s);
  }
});

/* ------------------------------------------------------------ randomised: linear */

const SEEDS = 150;
const fracText = (f) => (f.d === 1 ? String(f.n) : `${f.n}/${f.d}`);
const sgnTxt = (c, body = "") => (c < 0 ? ` - ${Math.abs(c) === 1 && body ? "" : Math.abs(c)}${body}` : ` + ${c === 1 && body ? "" : c}${body}`);
const lead = (c, body = "") => (c < 0 ? "-" : "") + (Math.abs(c) === 1 && body ? "" : Math.abs(c)) + body;

test("random linear equations recover the chosen solution", () => {
  const r = makeRng("linear");
  for (let i = 0; i < SEEDS * 4; i++) {
    const x0 = r.chance(0.7) ? frac(r.int(-12, 12)) : frac(r.nz(-9, 9), r.int(2, 5));
    const form = r.int(0, 3);
    let q;
    if (form === 0) { // a x + b = c
      const a = r.nz(-9, 9), b = r.int(-20, 20);
      const c = fAdd(fMul(frac(a), x0), frac(b));
      q = `${lead(a, "x")}${b ? sgnTxt(b) : ""} = ${fracText(c)}`;
    } else if (form === 1) { // a(x + p) + b = c x + d
      const a = r.nz(-6, 6), p = r.nz(-9, 9), b = r.int(-9, 9);
      let c = r.int(-6, 6); if (c === a) c = a + 1;
      const lhs = fAdd(fMul(frac(a), fAdd(x0, frac(p))), frac(b));
      const d = fSub(lhs, fMul(frac(c), x0));
      q = `solve ${a === 1 ? "" : a === -1 ? "-" : a}(x${sgnTxt(p)})${b ? sgnTxt(b) : ""} = ${c ? lead(c, "x") : ""}${c ? (d.n ? ` ${d.n < 0 ? "-" : "+"} ${fracText(frac(Math.abs(d.n), d.d))}` : "") : fracText(d)}`;
    } else if (form === 2) { // x/k + b = c
      const k = r.int(2, 9), b = r.int(-9, 9);
      const c = fAdd(fDiv(x0, frac(k)), frac(b));
      q = `x/${k}${b ? sgnTxt(b) : ""} = ${fracText(c)}`;
    } else { // c = a x + b (variable on the right), different letter
      const a = r.nz(-9, 9), b = r.int(-9, 9);
      const c = fAdd(fMul(frac(a), x0), frac(b));
      q = `${fracText(c)} = ${lead(a, "n")}${b ? sgnTxt(b) : ""}`;
    }
    const v = form === 3 ? "n" : "x";
    const res = S(q);
    assert.equal(res.family, "linear", q);
    assert.ok(fEq(qOfStr(roots(res.answerPlain, v)[0]), x0), `${q} -> ${res.answerPlain}, expected ${fStr(x0)}`);
  }
});

test("random linear inequalities: boundary and direction", () => {
  const r = makeRng("ineq");
  const ops = ["<", ">", "<=", ">="];
  const flip = { "<": ">", ">": "<", "<=": ">=", ">=": "<=" };
  for (let i = 0; i < SEEDS * 2; i++) {
    const a = r.nz(-9, 9), b = r.int(-15, 15), c = r.int(-15, 15), op = r.pick(ops);
    const q = `${lead(a, "x")}${b ? sgnTxt(b) : ""} ${op} ${c}`;
    const res = S(q);
    assert.equal(res.family, "inequality", q);
    const m = /^x (<=|>=|<|>) (.+)$/.exec(res.answerPlain);
    assert.ok(m, `${q} -> ${res.answerPlain}`);
    assert.equal(m[1], a < 0 ? flip[op] : op, q);
    assert.ok(fEq(qOfStr(m[2]), frac(c - b, a)), `${q} -> ${res.answerPlain}`);
  }
});

test("random absolute-value equations", () => {
  const r = makeRng("abs");
  for (let i = 0; i < SEEDS; i++) {
    const a = r.nz(-5, 5), b = r.int(-9, 9), c = r.int(-3, 12), k = r.int(1, 3), m = r.int(-5, 5);
    // k|a x + b| + m = k c + m
    const q = `${k === 1 ? "" : k}|${lead(a, "x")}${b ? sgnTxt(b) : ""}|${m ? sgnTxt(m) : ""} = ${k * c + m}`;
    const res = S(q);
    assert.equal(res.family, "absolute", q);
    if (c < 0) { assert.equal(res.answerPlain, "no solution", q); continue; }
    const expect = [frac(c - b, a), frac(-c - b, a)].sort((p, s) => p.n / p.d - s.n / s.d);
    const got = roots(res.answerPlain).map(qOfStr);
    if (c === 0) { assert.equal(got.length, 1, q); assert.ok(fEq(got[0], expect[0]), q); }
    else { assert.equal(got.length, 2, q); got.forEach((g, j) => assert.ok(fEq(g, expect[j]), `${q} -> ${res.answerPlain}`)); }
  }
});

/* ------------------------------------------------------------ randomised: quadratics */

test("random quadratics with rational roots (factoring path)", () => {
  const r = makeRng("quad-rational");
  for (let i = 0; i < SEEDS * 2; i++) {
    const p1 = r.int(1, 3), q1 = r.int(-9, 9), p2 = r.int(1, 3), q2 = r.int(-9, 9), k = r.pick([1, 1, 1, -1, 2, 3]);
    // k (p1 x - q1)(p2 x - q2) = 0, written with terms moved around
    const co = pmul([p1, -q1], [p2, -q2]).map((c) => c * k);
    let q;
    if (r.chance(0.5)) q = `${ptext(co)} = 0`;
    else { const s = r.int(-5, 5); q = `${ptext([co[0], co[1], 0])} = ${ptext([s, -co[2] + 0].slice(1)) === "0" ? 0 : -co[2]}`; }
    const res = S(q);
    const expect = [frac(q1, p1), frac(q2, p2)].sort((a, b) => a.n / a.d - b.n / b.d);
    const got = roots(res.answerPlain.replace(" (a double root)", "")).map(qOfStr);
    if (fEq(expect[0], expect[1])) { assert.equal(got.length, 1, `${q} -> ${res.answerPlain}`); assert.ok(fEq(got[0], expect[0])); }
    else {
      assert.equal(got.length, 2, `${q} -> ${res.answerPlain}`);
      got.forEach((g, j) => assert.ok(fEq(g, expect[j]), `${q} -> ${res.answerPlain}`));
    }
    assert.ok(res.family === "quadratic" || res.family === "linear", q);
  }
});

test("random quadratics: every root (real, irrational or complex) satisfies the equation", () => {
  const r = makeRng("quad-any");
  for (let i = 0; i < SEEDS * 3; i++) {
    const a = r.nz(-6, 6), b = r.int(-12, 12), c = r.int(-12, 12);
    if (c === 0 && b === 0) continue;
    const q = `${ptext([a, b, c])} = 0`;
    const res = S(q);
    assert.equal(res.family, "quadratic", q);
    const rs = roots(res.answerPlain.replace(" (a double root)", ""));
    const D = b * b - 4 * a * c;
    assert.equal(rs.length, D === 0 ? 1 : 2, `${q} -> ${res.answerPlain}`);
    for (const t of rs) {
      const z = cev(t);
      const val = cadd(cadd(cmul(C(a), cmul(z, z)), cmul(C(b), z)), C(c));
      assert.ok(Math.hypot(val.re, val.im) < 1e-8 * (1 + Math.abs(a) + Math.abs(b) + Math.abs(c)), `${q}: root ${t} gives ${val.re}+${val.im}i`);
      if (D >= 0) assert.ok(Math.abs(z.im) < 1e-12, `${q}: real root expected`);
      else assert.ok(Math.abs(z.im) > 1e-9, `${q}: complex root expected`);
    }
    if (D < 0) assert.ok(res.steps.some((s) => /negative/.test(s)), q);
  }
});

test("random cubics built from integer roots", () => {
  const r = makeRng("cubic");
  for (let i = 0; i < SEEDS; i++) {
    const rs = [r.int(-6, 6), r.int(-6, 6), r.int(-6, 6)];
    const k = r.pick([1, 2, -1]);
    const co = pmul(pmul([1, -rs[0]], [1, -rs[1]]), [1, -rs[2]]).map((c) => c * k);
    const q = `${ptext(co)} = 0`;
    const res = S(q);
    const got = roots(res.answerPlain.replace(" (a double root)", "")).map(qOfStr).map((f) => f.n / f.d);
    const want = [...new Set(rs)].sort((a, b) => a - b);
    assert.deepEqual(got, want, `${q} -> ${res.answerPlain}`);
  }
});

/* ------------------------------------------------------------ randomised: systems */

test("random 2x2 systems recover the chosen solution", () => {
  const r = makeRng("systems");
  for (let i = 0; i < SEEDS * 2; i++) {
    const x0 = r.int(-9, 9), y0 = r.int(-9, 9);
    let a1, b1, a2, b2;
    do { a1 = r.int(-7, 7); b1 = r.int(-7, 7); a2 = r.int(-7, 7); b2 = r.int(-7, 7); } while (a1 * b2 - a2 * b1 === 0 || (!a1 && !b1) || (!a2 && !b2));
    const eq = (a, b) => {
      const c = a * x0 + b * y0;
      if (!a) return `${lead(b, "y")} = ${c}`;
      return `${lead(a, "x")}${b ? sgnTxt(b, "y") : ""} = ${c}`;
    };
    let q;
    if (r.chance(0.25) && b1) { // y = m x + k form when it is integral
      q = `${eq(a1, b1)} and ${eq(a2, b2)}`;
    } else if (r.chance(0.3)) {
      const m = r.int(-5, 5), k = y0 - m * x0;
      q = `y = ${m ? lead(m, "x") : ""}${m ? (k ? sgnTxt(k) : "") : k}, ${eq(a2, b2)}`;
      if (a2 * 1 - m * b2 * -1 === 0) continue;
      if (-m * b2 - a2 * 1 === 0) continue; // parallel to y = mx + k
    } else q = `${eq(a1, b1)}; ${eq(a2, b2)}`;
    const res = S(q);
    assert.equal(res.family, "system", q);
    const m = /^x = (.+), y = (.+)$/.exec(res.answerPlain);
    assert.ok(m, `${q} -> ${res.answerPlain}`);
    assert.ok(fEq(qOfStr(m[1]), frac(x0)) && fEq(qOfStr(m[2]), frac(y0)), `${q} -> ${res.answerPlain}, expected x = ${x0}, y = ${y0}`);
  }
});

test("dependent and inconsistent systems are detected", () => {
  const r = makeRng("systems-degenerate");
  for (let i = 0; i < SEEDS; i++) {
    const a = r.nz(-6, 6), b = r.nz(-6, 6), c = r.int(-9, 9), k = r.nz(-4, 4);
    const same = r.chance(0.5);
    const c2 = same ? c * k : c * k + r.nz(-5, 5);
    const q = `${lead(a, "x")}${sgnTxt(b, "y")} = ${c} and ${lead(a * k, "x")}${sgnTxt(b * k, "y")} = ${c2}`;
    const res = S(q);
    assert.equal(res.answerPlain, same ? "infinitely many solutions" : "no solution", q);
  }
});

/* ------------------------------------------------------------ randomised: expand / factor */

function evalPlainPoly(plain, x, y = 0.731) { return rev(plain, { x, y }); }

test("expand-then-factor round trips", () => {
  const r = makeRng("expand-factor");
  for (let i = 0; i < SEEDS * 2; i++) {
    const kind = r.int(0, 4);
    let factors;
    if (kind === 0) factors = [[1, r.int(-9, 9)], [1, r.int(-9, 9)]];
    else if (kind === 1) factors = [[r.int(1, 4), r.int(-7, 7)], [r.int(1, 4), r.int(-7, 7)]];
    else if (kind === 2) { const p = r.int(1, 5), q = r.nz(1, 9); factors = [[p, -q], [p, q]]; }
    else if (kind === 3) factors = [[r.int(1, 3), 0, 0], [1, r.int(-6, 6)], [1, r.int(-6, 6)]].slice(0, 3);
    else factors = [[1, r.int(-5, 5)], [1, r.int(-5, 5)], [1, r.int(-5, 5)]];
    const k = r.pick([1, 1, 2, -1, 3]);
    const fx = factors.map((f) => `(${ptext(f)})`).join("");
    const q = `expand ${k === 1 ? "" : k === -1 ? "-" : k}${fx}`;
    const ex = S(q);
    assert.equal(ex.family, "expand", q);
    const co = factors.reduce((acc, f) => pmul(acc, f), [k]);
    for (const x of [-2.3, -1, 0.4, 1.7, 3]) assert.ok(close(evalPlainPoly(ex.answerPlain, x), peval(co, x)), `${q} -> ${ex.answerPlain}`);
    // and back
    const fq = `factor ${ex.answerPlain}`;
    const fr = S(fq);
    assert.equal(fr.family, "factor", fq);
    for (const x of [-2.3, -1, 0.4, 1.7, 3]) assert.ok(close(evalPlainPoly(fr.answerPlain, x), peval(co, x)), `${fq} -> ${fr.answerPlain}`);
    // fully factored: every linear factor of the input appears (no quadratic left with a perfect-square discriminant)
    assert.ok(!/\^2 [+-] \d*x [+-] \d+\)/.test(fr.answerPlain) || /x\^2 \+ \d+\)/.test(fr.answerPlain) || kind === 3, `${fq} -> ${fr.answerPlain}`);
  }
});

test("factor results multiply back to the input (random polynomials, including unfactorable)", () => {
  const r = makeRng("factor-any");
  for (let i = 0; i < SEEDS * 2; i++) {
    const deg = r.int(2, 3);
    const co = Array.from({ length: deg + 1 }, () => r.int(-9, 9));
    if (!co[0]) co[0] = 1;
    const q = `factor ${ptext(co)}`;
    const res = solve(q);
    if (!res) continue; // e.g. constant/linear after zero coefficients is still fine to skip
    wellFormed(res, q);
    for (const x of [-1.9, 0.3, 2.2]) assert.ok(close(evalPlainPoly(res.answerPlain, x), peval(co, x)), `${q} -> ${res.answerPlain}`);
  }
});

test("simplify collects like terms correctly (random)", () => {
  const r = makeRng("simplify");
  for (let i = 0; i < SEEDS; i++) {
    const terms = Array.from({ length: r.int(3, 6) }, () => ({ c: r.nz(-9, 9), k: r.int(0, 2) }));
    const q = "simplify " + terms.map((t, j) => (j === 0 ? lead(t.c, t.k ? "x" + (t.k > 1 ? "^2" : "") : "") : sgnTxt(t.c, t.k ? "x" + (t.k > 1 ? "^2" : "") : ""))).join("");
    const res = solve(q);
    const want = (x) => terms.reduce((s, t) => s + t.c * x ** t.k, 0);
    if (!res) { assert.ok([0.5, 2].every((x) => Math.abs(want(x)) < 1e-12), `null for ${q}`); continue; }
    wellFormed(res, q);
    for (const x of [-1.5, 0.5, 2]) assert.ok(close(evalPlainPoly(res.answerPlain, x), want(x)), `${q} -> ${res.answerPlain}`);
  }
});

/* ------------------------------------------------------------ randomised: calculus */

test("derivatives match numeric differentiation", () => {
  const r = makeRng("deriv");
  for (let i = 0; i < SEEDS; i++) {
    const co = Array.from({ length: r.int(2, 6) }, () => r.int(-9, 9));
    if (!co[0]) co[0] = 2;
    const useProduct = r.chance(0.3);
    let q, f;
    if (useProduct) {
      const A = [1, r.int(-5, 5)], B = [r.int(1, 3), r.int(-5, 5), r.int(-5, 5)];
      q = `derivative of (${ptext(A)})(${ptext(B)})`;
      f = (x) => peval(A, x) * peval(B, x);
    } else {
      q = r.pick(["derivative of ", "d/dx ", "differentiate "]) + ptext(co);
      f = (x) => peval(co, x);
    }
    const res = S(q);
    assert.equal(res.family, "derivative", q);
    const m = /^f'\(x\) = (.+)$/.exec(res.answerPlain);
    assert.ok(m, res.answerPlain);
    for (const x of [-1.3, 0.2, 1.1, 2.5]) {
      const h = 1e-4, num = (f(x + h) - f(x - h)) / (2 * h);
      assert.ok(Math.abs(rev(m[1], { x }) - num) < 1e-4 * (1 + Math.abs(num)), `${q} at ${x}: ${m[1]} vs ${num}`);
    }
    if (useProduct && !/^derivative of \(x\)/.test(q)) assert.ok(res.steps.some((s) => /product rule/.test(s)), q);
  }
});

test("indefinite integrals differentiate back; definite integrals match Simpson's rule", () => {
  const r = makeRng("integ");
  for (let i = 0; i < SEEDS; i++) {
    const co = Array.from({ length: r.int(1, 5) }, () => r.int(-9, 9));
    if (!co[0]) co[0] = 1;
    const f = (x) => peval(co, x);
    const res = S(`integrate ${ptext(co)}`);
    assert.equal(res.family, "integral");
    const m = /^(.+) \+ C$/.exec(res.answerPlain);
    assert.ok(m, res.answerPlain);
    for (const x of [-1.1, 0.6, 1.9]) {
      const h = 1e-4, num = (rev(m[1], { x: x + h }) - rev(m[1], { x: x - h })) / (2 * h);
      assert.ok(Math.abs(num - f(x)) < 1e-4 * (1 + Math.abs(f(x))), `integral of ${ptext(co)} at ${x}`);
    }
    const a = r.int(-4, 2), b = a + r.int(1, 4);
    const dr = S(`integrate ${ptext(co)} from ${a} to ${b}`);
    let simpson = 0;
    const N = 200, hh = (b - a) / N;
    for (let k = 0; k <= N; k++) simpson += (k === 0 || k === N ? 1 : k % 2 ? 4 : 2) * f(a + k * hh);
    simpson *= hh / 3;
    const got = qOfStr(first(dr.answerPlain));
    assert.ok(close(got.n / got.d, simpson, 1e-8), `∫ ${ptext(co)} from ${a} to ${b}: ${dr.answerPlain} vs ${simpson}`);
  }
});

/* ------------------------------------------------------------ randomised: arithmetic */

function genExpr(r, depth) {
  if (depth === 0 || r.chance(0.3)) { const v = r.int(1, 12); return { s: String(v), v: frac(v) }; }
  const op = r.pick(["+", "-", "*", "/", "+", "-", "*"]);
  const A = genExpr(r, depth - 1), B = genExpr(r, depth - 1);
  if (op === "/" && B.v.n === 0) return A;
  const v = op === "+" ? fAdd(A.v, B.v) : op === "-" ? fSub(A.v, B.v) : op === "*" ? fMul(A.v, B.v) : fDiv(A.v, B.v);
  const wrap = (X) => (/[+\-*/]/.test(X.s) ? `(${X.s})` : X.s);
  return { s: `${wrap(A)} ${op} ${wrap(B)}`, v };
}
test("random arithmetic expressions evaluate exactly", () => {
  const r = makeRng("arith");
  for (let i = 0; i < SEEDS * 3; i++) {
    const e = genExpr(r, r.int(1, 4));
    let s = e.s;
    if (r.chance(0.2)) { const k = r.int(2, 3); s = `(${s})^${k}`; e.v = Array(k - 1).fill(e.v).reduce((acc, x) => fMul(acc, x), e.v); }
    if (Math.abs(e.v.n) > 1e12 || e.v.d > 1e12) continue;
    const res = solve(s);
    if (!/[+\-*/^]/.test(s.replace(/^\(|\)$/g, ""))) continue;
    wellFormed(res, s);
    const got = qOfStr(first(res.answerPlain));
    assert.ok(fEq(got, e.v), `${s} -> ${res.answerPlain}, expected ${fStr(e.v)}`);
  }
});

test("random fraction arithmetic (with mixed numbers)", () => {
  const r = makeRng("fractions");
  const ops = { "+": fAdd, "-": fSub, "*": fMul, "÷": fDiv };
  for (let i = 0; i < SEEDS * 2; i++) {
    const mk = () => {
      const d = r.int(2, 12), n = r.int(1, 15);
      if (r.chance(0.3)) { const w = r.int(1, 5), nn = r.int(1, d - 1); return { s: `${w} ${nn}/${d}`, v: fAdd(frac(w), frac(nn, d)) }; }
      return { s: `${n}/${d}`, v: frac(n, d) };
    };
    const A = mk(), B = mk(), op = r.pick(Object.keys(ops));
    const q = `${A.s} ${op} ${B.s}`;
    const res = S(q);
    assert.equal(res.family, "fractions", q);
    assert.ok(fEq(qOfStr(first(res.answerPlain)), ops[op](A.v, B.v)), `${q} -> ${res.answerPlain}`);
  }
});

test("random fraction simplification and decimal conversions", () => {
  const r = makeRng("simp-dec");
  for (let i = 0; i < SEEDS; i++) {
    const n = r.int(1, 99), d = r.int(2, 99);
    const res = S(`simplify ${n}/${d}`);
    assert.ok(fEq(qOfStr(first(res.answerPlain)), frac(n, d)), `${n}/${d}`);
    const s = first(res.answerPlain).split("/");
    if (s.length === 2) assert.equal(gcd(Number(s[0]), Number(s[1])), 1);
    // decimal -> fraction
    const k = r.int(1, 4), m = r.int(1, 10 ** k - 1);
    const dec = (m / 10 ** k).toFixed(k);
    const df = S(`convert ${dec} to a fraction`);
    assert.ok(fEq(qOfStr(first(df.answerPlain)), frac(m, 10 ** k)), `${dec} -> ${df.answerPlain}`);
    // fraction -> decimal (terminating or repeating)
    const fd = S(`${n}/${d} to decimal`);
    const rm = /^\$(-?)(\d+)\.(\d*)\\overline\{(\d+)\}\$$/.exec(fd.answer);
    if (rm) { // exact value of a repeating decimal: int + (pre + rep / (10^k - 1)) / 10^len(pre)
      const [, sg, ip, pre, rep] = rm;
      let v = fAdd(frac(Number(ip)), fDiv(fAdd(frac(Number(pre || "0")), frac(Number(rep.slice(0, 15)), 10 ** Math.min(rep.length, 15) - 1)), frac(10 ** pre.length)));
      if (sg) v = fMul(v, frac(-1));
      if (rep.length <= 15) assert.ok(fEq(v, frac(n, d)), `${n}/${d} -> ${fd.answer}`);
      assert.ok(Math.abs(v.n / v.d - n / d) < 1e-9, `${n}/${d} -> ${fd.answer}`);
    } else assert.ok(fEq(qOfStr(fd.answerPlain), frac(n, d)), `${n}/${d} -> ${fd.answerPlain}`);
  }
});

test("random percent problems", () => {
  const r = makeRng("percent");
  for (let i = 0; i < SEEDS; i++) {
    const p = r.int(1, 200), n = r.int(1, 500);
    const a = S(`${p}% of ${n}`);
    assert.ok(Math.abs(Number(first(a.answerPlain).split(" ")[0]) - (p * n) / 100) < 1e-9 || fEq(qOfStr(a.answerPlain.split(" ≈")[0]), frac(p * n, 100)), `${p}% of ${n} -> ${a.answerPlain}`);
    const part = r.int(1, 100), whole = r.int(1, 100);
    const b = S(`what percent is ${part} of ${whole}`);
    const txt = b.answerPlain.replace("%", "").split(" ≈")[0];
    assert.ok(fEq(qOfStr(txt), frac(part * 100, whole)), `${part} of ${whole} -> ${b.answerPlain}`);
    const c = S(`${part} is ${p}% of what`);
    assert.ok(fEq(qOfStr(c.answerPlain.split(" ≈")[0]), frac(part * 100, p)), `${part} is ${p}% of what -> ${c.answerPlain}`);
  }
});

/* ------------------------------------------------------------ randomised: number theory */

test("random gcd / lcm / prime factorisation / radicals / powers", () => {
  const r = makeRng("numtheory");
  for (let i = 0; i < SEEDS; i++) {
    const a = r.int(1, 5000), b = r.int(1, 5000), c = r.int(1, 500);
    assert.equal(S(`gcd of ${a} and ${b}`).answerPlain, `GCD = ${gcd(a, b)}`);
    assert.equal(S(`lcm ${a}, ${b}`).answerPlain, `LCM = ${lcm(a, b)}`);
    assert.equal(S(`gcf of ${a}, ${b} and ${c}`).answerPlain, `GCD = ${gcd(gcd(a, b), c)}`);
    const n = r.int(2, 100000);
    const pf = S(`prime factorization of ${n}`);
    if (isPrime(n)) assert.equal(pf.answerPlain, `${n} is prime`);
    else {
      const prod = pf.answerPlain.split(" = ")[1].split(" × ").reduce((acc, t) => { const [p, e] = t.split("^").map(Number); assert.ok(isPrime(p)); return acc * p ** (e || 1); }, 1);
      assert.equal(prod, n);
    }
    const rad = r.int(1, 2000);
    const rr = S(`sqrt(${rad})`);
    const val = rev(rr.answerPlain.replace(/(\d)√/, "$1*√"));
    assert.ok(close(val, Math.sqrt(rad)), `sqrt(${rad}) -> ${rr.answerPlain}`);
    const m = /√(\d+)$/.exec(rr.answerPlain);
    if (m) { const k = Number(m[1]); for (let p = 2; p * p <= k; p++) assert.ok(k % (p * p) !== 0, `${rr.answerPlain} not simplified`); }
    const base = r.int(-9, 9), e = r.int(0, 15);
    if (base === 0 && e === 0) continue;
    const pw = S(base < 0 ? `(${base})^${e}` : `${base}^${e}`);
    assert.equal(pw.answerPlain, String(BigInt(base) ** BigInt(e)), `${base}^${e}`);
  }
});

/* ------------------------------------------------------------ randomised: geometry, stats, logs, exponentials */

test("random slope / distance / midpoint / line", () => {
  const r = makeRng("points");
  for (let i = 0; i < SEEDS; i++) {
    const [x1, y1, x2, y2] = [r.int(-9, 9), r.int(-9, 9), r.int(-9, 9), r.int(-9, 9)];
    if (x1 === x2 && y1 === y2) continue;
    const P = `(${x1}, ${y1}) and (${x2}, ${y2})`;
    const d = S(`distance between ${P}`);
    assert.ok(close(rev(d.answerPlain.replace("d = ", "").replace(/(\d)√/, "$1*√")), Math.hypot(x2 - x1, y2 - y1)), `${P} -> ${d.answerPlain}`);
    const mid = S(`midpoint of ${P}`);
    const mm = /^\((.+), (.+)\)$/.exec(mid.answerPlain);
    assert.ok(fEq(qOfStr(mm[1]), frac(x1 + x2, 2)) && fEq(qOfStr(mm[2]), frac(y1 + y2, 2)), mid.answerPlain);
    const sl = S(`slope of ${P}`);
    if (x1 === x2) assert.equal(sl.answerPlain, "no slope (vertical line)");
    else assert.ok(fEq(qOfStr(sl.answerPlain.replace("m = ", "")), frac(y2 - y1, x2 - x1)), sl.answerPlain);
    const ln = S(`equation of the line through ${P}`);
    if (x1 === x2) assert.equal(ln.answerPlain, `x = ${x1}`);
    else {
      const rhs = ln.answerPlain.replace(/^y = /, "");
      assert.ok(close(rev(rhs, { x: x1 }), y1) && close(rev(rhs, { x: x2 }), y2), `${P} -> ${ln.answerPlain}`);
    }
  }
});

test("random statistics", () => {
  const r = makeRng("stats");
  for (let i = 0; i < SEEDS; i++) {
    const vals = Array.from({ length: r.int(1, 12) }, () => r.int(-20, 50));
    const res = S(`mean, median, mode and range of ${vals.join(", ")}`);
    const sum = vals.reduce((a, b) => a + b, 0);
    const sorted = vals.slice().sort((a, b) => a - b), n = vals.length;
    const med = n % 2 ? frac(sorted[(n - 1) / 2]) : frac(sorted[n / 2 - 1] + sorted[n / 2], 2);
    const part = (name) => { const m = new RegExp(`${name} = ([^,]+(?:, -?\\d+(?=,|$))*)`).exec(res.answerPlain); return m && m[1]; };
    assert.ok(fEq(qOfStr(part("mean").split(" ≈")[0]), frac(sum, n)), res.answerPlain);
    assert.ok(fEq(qOfStr(part("median").split(" ≈")[0]), med), res.answerPlain);
    assert.ok(new RegExp(`range = ${sorted[n - 1] - sorted[0]}(,|$)`).test(res.answerPlain), res.answerPlain);
    const counts = new Map(); vals.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
    const max = Math.max(...counts.values());
    const modes = [...counts].filter(([, k]) => k === max).map(([v]) => v).sort((a, b) => a - b);
    if (max === 1 || modes.length === counts.size) assert.ok(/no mode/.test(res.answerPlain), res.answerPlain);
    else assert.ok(res.answerPlain.includes(`mode = ${modes.join(", ")}`), `${vals} -> ${res.answerPlain}`);
  }
});

test("random logarithms and exponential equations", () => {
  const r = makeRng("logs");
  for (let i = 0; i < SEEDS; i++) {
    const root = r.int(2, 7), kb = r.int(1, 3), kx = r.int(-4, 6);
    const b = root ** kb;
    const xs = kx >= 0 ? String(root ** kx) : `1/${root ** -kx}`;
    const res = S(`log base ${b} of ${xs}`);
    assert.ok(fEq(qOfStr(res.answerPlain), frac(kx, kb)), `log_${b} ${xs} -> ${res.answerPlain}`);
    // exponential: b^(p x + q) = root^m
    const p = r.nz(-3, 3), q = r.int(-4, 4), m = r.int(-6, 8);
    const rhs = m >= 0 ? String(root ** m) : `1/${root ** -m}`;
    const eq = `${b}^(${lead(p, "x")}${q ? sgnTxt(q) : ""}) = ${rhs}`;
    const er = S(eq);
    assert.equal(er.family, "exponential", eq);
    // kb (p x + q) = m
    assert.ok(fEq(qOfStr(er.answerPlain.replace("x = ", "")), frac(m - kb * q, kb * p)), `${eq} -> ${er.answerPlain}`);
  }
});

test("unicode and phrasing variants normalise to the same answer", () => {
  const pairs = [
    ["x² − 5x + 6 = 0", "x^2 - 5x + 6 = 0"],
    ["3 × (2 + 4) ÷ 9", "3 * (2 + 4) / 9"],
    ["Solve: 2x + 3 = 11.", "2x + 3 = 11"],
    ["What is the derivative of x³?", "derivative of x^3"],
    ["please simplify √72", "sqrt(72)"],
    ["calculate 15 % of 80", "15% of 80"],
    ["x ≥ 3 - 2x", "x >= 3 - 2x"],
  ];
  for (const [a, b] of pairs) assert.equal(S(a).answerPlain, S(b).answerPlain, `${a} vs ${b}`);
});

test("polyExpr sanity (num.js helper used by the app) agrees with the evaluator", () => {
  // guards the test evaluator itself
  assert.ok(close(rev(polyExpr([3, -2, 1]).replace(/\*/g, ""), { x: 2 }), 9));
  assert.ok(close(rev("(1/2)x^3", { x: 2 }), 4));
  const z = cev("(-1 + i√3)/2");
  assert.ok(close(z.re, -0.5) && close(z.im, Math.sqrt(3) / 2));
});
