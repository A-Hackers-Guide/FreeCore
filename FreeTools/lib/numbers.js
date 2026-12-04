// Statistics, money maths and exact fractions.

/* ------------------------------------------------------------- statistics */
export function parseList(text) {
  return String(text).split(/[\s,;|\t]+/).map((s) => s.trim()).filter(Boolean).map(Number).filter((n) => Number.isFinite(n));
}
function quantile(sorted, q) {
  // Linear interpolation between closest ranks (same as Excel QUARTILE.INC / numpy default).
  const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}
export function stats(xs) {
  const n = xs.length;
  if (!n) return null;
  const s = [...xs].sort((a, b) => a - b);
  const sum = xs.reduce((a, b) => a + b, 0);
  const mean = sum / n;
  const ss = xs.reduce((a, x) => a + (x - mean) ** 2, 0);
  const counts = new Map();
  for (const x of xs) counts.set(x, (counts.get(x) || 0) + 1);
  let top = 0;
  for (const c of counts.values()) if (c > top) top = c; // (no spread: huge lists overflow the stack)
  const mode = top > 1 ? [...counts].filter(([, c]) => c === top).map(([v]) => v).sort((a, b) => a - b) : [];
  const q1 = quantile(s, 0.25), q3 = quantile(s, 0.75);
  const geo = s[0] > 0 ? Math.exp(xs.reduce((a, x) => a + Math.log(x), 0) / n) : NaN;
  const harm = s[0] > 0 ? n / xs.reduce((a, x) => a + 1 / x, 0) : NaN;
  const popVar = ss / n, sampVar = n > 1 ? ss / (n - 1) : NaN;
  const sd = Math.sqrt(sampVar);
  const skew = n > 2 && sd > 0 ? (n / ((n - 1) * (n - 2))) * xs.reduce((a, x) => a + ((x - mean) / sd) ** 3, 0) : NaN;
  return { count: n, sum, mean, median: quantile(s, 0.5), mode, min: s[0], max: s[n - 1], range: s[n - 1] - s[0],
    q1, q3, iqr: q3 - q1, popVariance: popVar, sampleVariance: sampVar, popStdDev: Math.sqrt(popVar), sampleStdDev: sd,
    stdError: sd / Math.sqrt(n), geometricMean: geo, harmonicMean: harm, skewness: skew, sorted: s };
}

/* ------------------------------------------------------------------ money */
// Monthly payment for a fixed-rate loan. rate = annual % (e.g. 5.5), years, principal.
export function loanPayment(principal, ratePct, months) {
  const r = ratePct / 100 / 12;
  if (!months) return NaN;
  if (r === 0) return principal / months;
  return (principal * r) / (1 - Math.pow(1 + r, -months));
}
// Amortisation schedule with optional extra monthly payment. Returns rows + totals.
export function amortize(principal, ratePct, months, extra = 0) {
  const r = ratePct / 100 / 12, pay = loanPayment(principal, ratePct, months);
  const rows = [];
  let bal = principal, totalInt = 0;
  for (let m = 1; m <= months && bal > 0.005; m++) {
    const interest = bal * r;
    let princ = Math.min(bal, pay - interest + extra);
    bal -= princ; totalInt += interest;
    rows.push({ month: m, payment: princ + interest, principal: princ, interest, balance: Math.max(0, bal) });
  }
  return { payment: pay, rows, totalInterest: totalInt, totalPaid: principal + totalInt, months: rows.length };
}
// Compound interest with regular contributions (at the end of each period).
// n = compounding periods per year; contribution per contribution period (monthly default).
export function compound({ principal = 0, ratePct = 0, years = 0, n = 12, contribution = 0, contribPerYear = 12 }) {
  const rows = [];
  let bal = principal, contributed = principal;
  const steps = Math.round(years * 12);
  const monthlyFactor = Math.pow(1 + ratePct / 100 / n, n / 12); // effective monthly growth
  for (let m = 1; m <= steps; m++) {
    bal *= monthlyFactor;
    if (contribPerYear && m % (12 / contribPerYear) === 0) { bal += contribution; contributed += contribution; }
    if (m % 12 === 0 || m === steps) rows.push({ year: +(m / 12).toFixed(2), balance: bal, contributed, interest: bal - contributed });
  }
  return { final: bal, contributed, interest: bal - contributed, rows };
}
export function tip(bill, tipPct, people = 1, { roundUp = false } = {}) {
  const t = (bill * tipPct) / 100;
  let total = bill + t;
  let each = total / Math.max(1, people);
  if (roundUp) { each = Math.ceil(each); total = each * Math.max(1, people); }
  return { tip: total - bill, total, each };
}
export function discount(price, pctOff, taxPct = 0) {
  const saved = (price * pctOff) / 100, after = price - saved, tax = (after * taxPct) / 100;
  return { saved, after, tax, total: after + tax };
}

/* --------------------------------------------------------------- fractions */
const bgcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
export class Frac {
  constructor(n, d = 1n) {
    n = BigInt(n); d = BigInt(d);
    if (d === 0n) throw new Error("Division by zero");
    if (d < 0n) { n = -n; d = -d; }
    const g = bgcd(n, d) || 1n;
    this.n = n / g; this.d = d / g;
  }
  static from(s) {
    s = String(s).trim();
    if (/^-?\d+$/.test(s)) return new Frac(BigInt(s));
    const m = /^(-?)(\d*)\.(\d+)$/.exec(s);
    if (m) { const den = 10n ** BigInt(m[3].length); const v = BigInt(m[2] || "0") * den + BigInt(m[3]); return new Frac(m[1] ? -v : v, den); }
    throw new Error("Bad number " + s);
  }
  add(o) { return new Frac(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { return new Frac(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { return new Frac(this.n * o.n, this.d * o.d); }
  div(o) { return new Frac(this.n * o.d, this.d * o.n); }
  pow(k) {
    if (k.d !== 1n) throw new Error("Only whole-number powers");
    if (k.n > 10000n || k.n < -10000n) throw new Error("Powers up to 10000 only");
    let e = k.n, r = new Frac(1n), b = this;
    if (e < 0n) { b = new Frac(this.d, this.n); e = -e; }
    while (e > 0n) { if (e & 1n) r = r.mul(b); b = b.mul(b); e >>= 1n; }
    return r;
  }
  toString() { return this.d === 1n ? String(this.n) : `${this.n}/${this.d}`; }
  mixed() {
    if (this.d === 1n) return String(this.n);
    const neg = this.n < 0n, a = neg ? -this.n : this.n, w = a / this.d, r = a % this.d;
    return (neg ? "-" : "") + (w ? `${w} ${r}/${this.d}` : `${r}/${this.d}`);
  }
  valueOf() {
    const v = Number(this.n) / Number(this.d);
    if (!Number.isNaN(v)) return v;
    // Both huge (Infinity / Infinity): scale them down by the same power of ten first.
    const len = (b) => (b < 0n ? -b : b).toString().length;
    const k = 10n ** BigInt(Math.max(0, len(this.d) - 300));
    return Number(this.n / k) / Number(this.d / k);
  }
}
// Evaluate "1 1/2 + 3/4 * (2 - 1/3)" exactly. Mixed numbers: "1 1/2".
export function evalFraction(src) {
  const s = String(src).replace(/[×]/g, "*").replace(/[÷]/g, "/").replace(/[−]/g, "-")
    .replace(/(\d+)\s+(\d+)\s*\/\s*(\d+)/g, "($1+$2/$3)");
  const toks = s.match(/\d+\.?\d*|\.\d+|[-+*/^()]/g) || [];
  if (toks.join("") !== s.replace(/\s+/g, "")) throw new Error("Use numbers, + - × ÷ ^ and brackets");
  let p = 0;
  const expr = () => { let v = term(); while (toks[p] === "+" || toks[p] === "-") { const op = toks[p++]; const b = term(); v = op === "+" ? v.add(b) : v.sub(b); } return v; };
  const term = () => { let v = unary(); while (toks[p] === "*" || toks[p] === "/") { const op = toks[p++]; const b = unary(); v = op === "*" ? v.mul(b) : v.div(b); } return v; };
  const unary = () => { if (toks[p] === "-") { p++; return new Frac(0n).sub(unary()); } if (toks[p] === "+") { p++; return unary(); } return power(); };
  const power = () => { const b = atom(); if (toks[p] === "^") { p++; return b.pow(unary()); } return b; };
  const atom = () => {
    const t = toks[p++];
    if (t === "(") { const v = expr(); if (toks[p++] !== ")") throw new Error("Missing )"); return v; }
    if (t == null || !/[\d.]/.test(t[0])) throw new Error("Expected a number");
    return Frac.from(t);
  };
  if (!toks.length) throw new Error("Empty");
  const v = expr();
  if (p < toks.length) throw new Error(`Unexpected '${toks[p]}'`);
  return v;
}
// Best rational approximation of a decimal (continued fractions).
export function toFraction(x, maxDen = 1e6) {
  if (!Number.isFinite(x)) throw new Error("Not a number");
  let [h1, h0, k1, k0] = [1, 0, 0, 1], b = x;
  for (let i = 0; i < 64; i++) {
    const a = Math.floor(b);
    const h2 = a * h1 + h0, k2 = a * k1 + k0;
    if (k2 > maxDen) break;
    [h0, h1, k0, k1] = [h1, h2, k1, k2];
    if (Math.abs(x - h1 / k1) < 1e-12 || b === a) break;
    b = 1 / (b - a);
  }
  return new Frac(BigInt(h1), BigInt(k1));
}
