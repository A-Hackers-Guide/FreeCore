// Exact-number helpers shared by every generator. Pure, no DOM.
//   gcd, lcm, isPrime, primeFactors, divisors, factorial, nCr, nPr
//   frac(n, d) -> { n, d } in lowest terms with the sign on n (d > 0)
//   fAdd/fSub/fMul/fDiv/fEq/fCmp/fNeg/fAbs/fFromNum, fStr ("3/4"), fTex ("\frac{3}{4}"), fMixedTex, fVal
//   fmt(x, dp?) -> number as text without float noise ("0.30000000000000004" -> "0.3")
//   roundTo(x, dp), commas(n), words(n), ordinal(n), signed(n), tex helpers

export function gcd(a, b) {
  a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b));
  while (b) [a, b] = [b, a % b];
  return a;
}
export const lcm = (a, b) => (a && b ? Math.abs(a / gcd(a, b) * b) : 0);
export const gcdAll = (arr) => arr.reduce((g, x) => gcd(g, x), 0);
export const lcmAll = (arr) => arr.reduce((l, x) => lcm(l, x), 1);

export function isPrime(n) {
  if (!Number.isInteger(n) || n < 2) return false;
  if (n < 4) return true;
  if (n % 2 === 0 || n % 3 === 0) return false;
  for (let i = 5; i * i <= n; i += 6) if (n % i === 0 || n % (i + 2) === 0) return false;
  return true;
}
export function primesUpTo(n) { const out = []; for (let i = 2; i <= n; i++) if (isPrime(i)) out.push(i); return out; }
// 360 -> [2, 2, 2, 3, 3, 5]
export function primeFactors(n) {
  n = Math.abs(n);
  const out = [];
  for (let p = 2; p * p <= n; p++) while (n % p === 0) { out.push(p); n /= p; }
  if (n > 1) out.push(n);
  return out;
}
export function divisors(n) {
  n = Math.abs(n);
  const lo = [], hi = [];
  for (let i = 1; i * i <= n; i++) if (n % i === 0) { lo.push(i); if (i !== n / i) hi.unshift(n / i); }
  return lo.concat(hi);
}
export function factorial(n) { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }
export function nCr(n, k) {
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}
export function nPr(n, k) { if (k < 0 || k > n) return 0; let r = 1; for (let i = 0; i < k; i++) r *= n - i; return r; }

/* ------------------------------------------------------------- fractions */

export function frac(n, d = 1) {
  if (typeof n === "object" && n) return frac(n.n, n.d);
  if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) throw new Error(`bad fraction ${n}/${d}`);
  // Accept terminating decimals (0.25 -> 1/4).
  if (!Number.isInteger(n) || !Number.isInteger(d)) {
    const k = 10 ** Math.max(decimals(n), decimals(d));
    n = Math.round(n * k); d = Math.round(d * k);
  }
  if (d < 0) { n = -n; d = -d; }
  const g = gcd(n, d) || 1;
  return { n: n / g || 0, d: d / g };
}
function decimals(x) {
  const s = String(x);
  if (/e-/.test(s)) return Number(s.split("e-")[1]) + ((s.split("e-")[0].split(".")[1] || "").length);
  return (s.split(".")[1] || "").length;
}
export const fFromNum = (x) => frac(x, 1);
export const fAdd = (a, b) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
export const fSub = (a, b) => frac(a.n * b.d - b.n * a.d, a.d * b.d);
export const fMul = (a, b) => frac(a.n * b.n, a.d * b.d);
export const fDiv = (a, b) => frac(a.n * b.d, a.d * b.n);
export const fNeg = (a) => frac(-a.n, a.d);
export const fAbs = (a) => frac(Math.abs(a.n), a.d);
export const fEq = (a, b) => a.n * b.d === b.n * a.d;
export const fCmp = (a, b) => Math.sign(a.n * b.d - b.n * a.d);
export const fVal = (a) => a.n / a.d;
export const fIsInt = (a) => frac(a).d === 1;
export function fPow(a, k) { let r = frac(1); for (let i = 0; i < Math.abs(k); i++) r = fMul(r, a); return k < 0 ? fDiv(frac(1), r) : r; }

// "3/4", "-5/2", "3"
export function fStr(a) { a = frac(a); return a.d === 1 ? String(a.n) : `${a.n}/${a.d}`; }
// "\frac{3}{4}", "-\frac{5}{2}", "3"
export function fTex(a) {
  a = frac(a);
  if (a.d === 1) return String(a.n);
  return (a.n < 0 ? "-" : "") + `\\frac{${Math.abs(a.n)}}{${a.d}}`;
}
// Mixed number: "2\frac{1}{2}" (improper fractions only; proper ones unchanged)
export function fMixedTex(a) {
  a = frac(a);
  if (a.d === 1 || Math.abs(a.n) < a.d) return fTex(a);
  const w = Math.trunc(a.n / a.d), r = Math.abs(a.n % a.d);
  return `${w}\\frac{${r}}{${a.d}}`;
}
export function fMixedStr(a) {
  a = frac(a);
  if (a.d === 1 || Math.abs(a.n) < a.d) return fStr(a);
  const w = Math.trunc(a.n / a.d), r = Math.abs(a.n % a.d);
  return `${w} ${r}/${a.d}`;
}
// Unsimplified fraction tex (when the question itself shows e.g. 6/8).
export const texFrac = (n, d) => (n < 0 ? "-" : "") + `\\frac{${Math.abs(n)}}{${d}}`;

/* ------------------------------------------------------------- formatting */

// Clean decimal text: fmt(0.1+0.2) === "0.3", fmt(2.50) === "2.5", fmt(1/3, 3) === "0.333".
export function fmt(x, dp) {
  if (!Number.isFinite(x)) return String(x);
  if (dp != null) x = roundTo(x, dp);
  let s = String(parseFloat(x.toPrecision(12)));
  if (/e/.test(s)) s = x.toFixed(dp != null ? dp : 12).replace(/\.?0+$/, "");
  return s === "-0" ? "0" : s;
}
// Fixed decimals kept ("2.50" for money).
export const fixed = (x, dp) => roundTo(x, dp).toFixed(dp);
export function roundTo(x, dp = 0) {
  const k = 10 ** dp;
  // Nudge by a tiny epsilon so 2.675 rounds like a person would round it.
  return Math.round((x + Math.sign(x) * 1e-12) * k) / k;
}
export const commas = (n) => {
  const [i, f] = fmt(n).split(".");
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (f ? "." + f : "");
};
export const money = (x) => {
  const [i, f] = fixed(Math.abs(x), 2).split(".");
  return (x < 0 ? "-" : "") + "$" + i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + f;
};
export const signed = (n) => (n < 0 ? `- ${fmt(-n)}` : `+ ${fmt(n)}`);
// Wrap negatives in brackets for display inside expressions: 3 - (-2)
export const paren = (n) => (n < 0 ? `(${fmt(n)})` : fmt(n));

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
export function words(n) {
  if (n < 0) return "negative " + words(-n);
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "");
  if (n < 1000) return ONES[Math.floor(n / 100)] + " hundred" + (n % 100 ? " " + words(n % 100) : "");
  for (const [v, name] of [[1e9, "billion"], [1e6, "million"], [1e3, "thousand"]]) {
    if (n >= v) return words(Math.floor(n / v)) + " " + name + (n % v ? " " + words(n % v) : "");
  }
  return String(n);
}
export function ordinal(n) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/* ---------------------------------------------------- polynomial text */

// Format a*x^k terms as TeX: polyTex([3, -2, 1], "x") -> "3x^{2} - 2x + 1" (coeffs high→low)
export function polyTex(coeffs, v = "x") {
  const deg = coeffs.length - 1;
  let out = "";
  coeffs.forEach((c, i) => {
    const k = deg - i;
    if (!c) return;
    const cf = typeof c === "object" ? c : frac(c);
    const neg = cf.n < 0;
    const abs = fAbs(cf);
    let body;
    const one = abs.n === 1 && abs.d === 1;
    const coefTex = fTex(abs);
    if (k === 0) body = coefTex;
    else body = (one ? "" : coefTex) + v + (k > 1 ? `^{${k}}` : "");
    if (!out) out = (neg ? "-" : "") + body;
    else out += (neg ? " - " : " + ") + body;
  });
  return out || "0";
}
// Same but in plain expression syntax for the expr checker: "3*x^2-2*x+1"
export function polyExpr(coeffs, v = "x") {
  const deg = coeffs.length - 1;
  const parts = [];
  coeffs.forEach((c, i) => {
    const k = deg - i;
    if (!c) return;
    const cf = typeof c === "object" ? fStr(c) : fmt(c);
    parts.push(`(${cf})` + (k ? `*${v}` + (k > 1 ? `^${k}` : "") : ""));
  });
  return parts.join("+") || "0";
}
// "+ 5" / "- 5" for building "x + 5" safely; a term with a variable: term(3,"x") -> "+ 3x"
export const sgnTerm = (c, v = "") => {
  if (c === 0) return "";
  const a = Math.abs(c);
  const body = v ? (a === 1 ? v : fmt(a) + v) : fmt(a);
  return (c < 0 ? " - " : " + ") + body;
};
// Leading term without "+": lead(-1,"x") -> "-x", lead(3,"x") -> "3x", lead(0,"x") -> ""
export const lead = (c, v = "") => {
  if (c === 0) return "";
  const a = Math.abs(c);
  return (c < 0 ? "-" : "") + (v ? (a === 1 ? v : fmt(a) + v) : fmt(a));
};
// Linear expression a·v + b as TeX ("3x - 4", "-x", "7")
export function linTex(a, b, v = "x") {
  const s = lead(a, v) + (a === 0 ? (b === 0 ? "0" : fmt(b)) : sgnTerm(b));
  return s.trim();
}
