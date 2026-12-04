// Number theory (BigInt): primality, factorisation, GCD/LCM, divisors, totient,
// sieves; and Roman numerals.

const abs = (a) => (a < 0n ? -a : a);
export function toBig(s) {
  const t = String(s).trim().replace(/[\s,_']/g, "");
  if (!/^[-+]?\d+$/.test(t)) throw new Error(`"${String(s).trim()}" isn't a whole number.`);
  return BigInt(t);
}
export function gcd(a, b) { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a; }
export const lcm = (a, b) => (a === 0n || b === 0n ? 0n : abs(a / gcd(a, b) * b));
export const gcdList = (xs) => xs.reduce((a, b) => gcd(a, b), 0n);
export const lcmList = (xs) => xs.reduce((a, b) => lcm(a, b), 1n);

export function modpow(b, e, m) {
  let r = 1n; b %= m; if (b < 0n) b += m;
  while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; }
  return r;
}
const SMALL = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n, 41n];
// Deterministic for n < 3.3·10^24 with these bases; a very strong probable-prime test beyond.
export function isPrime(n) {
  n = BigInt(n);
  if (n < 2n) return false;
  for (const p of SMALL) { if (n === p) return true; if (n % p === 0n) return false; }
  let d = n - 1n, s = 0n;
  while (!(d & 1n)) { d >>= 1n; s++; }
  const bases = n < 3317044064679887385961981n ? SMALL : [...SMALL, 43n, 47n, 53n, 59n, 61n, 67n, 71n, 73n, 79n, 83n, 89n, 97n];
  outer: for (const a of bases) {
    let x = modpow(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    for (let r = 1n; r < s; r++) { x = (x * x) % n; if (x === n - 1n) continue outer; }
    return false;
  }
  return true;
}
export const isPrimeCertain = (n) => BigInt(n) < 3317044064679887385961981n;

function rho(n) {
  if (n % 2n === 0n) return 2n;
  for (let c = 1n; c < 50n; c++) {
    // Brent's variant.
    let y = 2n + c, m = 128n, g = 1n, r = 1n, q = 1n, x = 0n, ys = 0n;
    const f = (v) => (v * v + c) % n;
    while (g === 1n) {
      x = y;
      for (let i = 0n; i < r; i++) y = f(y);
      let k = 0n;
      while (k < r && g === 1n) {
        ys = y;
        const lim = m < r - k ? m : r - k;
        for (let i = 0n; i < lim; i++) { y = f(y); q = (q * abs(x - y)) % n; }
        g = gcd(q, n); k += m;
      }
      r *= 2n;
      if (r > 1n << 26n) break;
    }
    if (g === n) { do { ys = f(ys); g = gcd(abs(x - ys), n); } while (g === 1n); }
    if (g !== n && g !== 1n) return g;
  }
  return null;
}
// Prime factors as [[p, exponent], ...] (BigInt). `deadline` (ms) guards huge inputs.
export function factorize(n, { deadline = Date.now() + 4000 } = {}) {
  n = abs(BigInt(n));
  const out = new Map(), add = (p) => out.set(p, (out.get(p) || 0n) + 1n);
  if (n < 2n) return { factors: [], complete: true };
  for (const p of [2n, 3n, 5n]) while (n % p === 0n) { add(p); n /= p; }
  for (let p = 7n, i = 0; p * p <= n && p < 100000n; i++) {
    while (n % p === 0n) { add(p); n /= p; }
    p += [4n, 2n, 4n, 2n, 4n, 6n, 2n, 6n][i % 8];
  }
  let complete = true;
  const stack = n > 1n ? [n] : [];
  while (stack.length) {
    const m = stack.pop();
    if (m === 1n) continue;
    if (isPrime(m)) { add(m); continue; }
    if (Date.now() > deadline) { add(m); complete = false; continue; }
    const d = rho(m);
    if (!d) { add(m); complete = false; continue; }
    stack.push(d, m / d);
  }
  return { factors: [...out.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)), complete };
}
export const formatFactors = (f) => f.map(([p, e]) => (e > 1n ? `${p}^${e}` : String(p))).join(" × ");

export function divisors(factors) {
  let ds = [1n];
  for (const [p, e] of factors) { const next = []; for (const d of ds) { let m = d; for (let i = 0n; i <= e; i++) { next.push(m); m *= p; } } ds = next; }
  return ds.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}
export const divisorCount = (f) => f.reduce((a, [, e]) => a * (e + 1n), 1n);
export const divisorSum = (f) => f.reduce((a, [p, e]) => a * ((p ** (e + 1n) - 1n) / (p - 1n)), 1n);
export const totient = (n, f) => f.reduce((a, [p]) => a / p * (p - 1n), BigInt(n));
export function classify(n, f) {
  if (n < 2n) return "neither";
  const s = divisorSum(f) - n;
  return s === n ? "perfect" : s > n ? "abundant" : "deficient";
}
export function nextPrime(n) { n = BigInt(n); if (n < 2n) return 2n; let m = n + 1n; if (m > 2n && !(m & 1n)) m++; while (!isPrime(m)) m += m === 2n ? 1n : 2n; return m; }
export function prevPrime(n) { n = BigInt(n); if (n <= 2n) return null; let m = n - 1n; if (m > 2n && !(m & 1n)) m--; while (m >= 2n && !isPrime(m)) m -= m === 3n ? 1n : 2n; return m >= 2n ? m : null; }

// Primes in [lo, hi] with a segmented sieve (Numbers; hi up to 2^53).
export function primesBetween(lo, hi, cap = 10000) {
  lo = Math.max(2, Math.floor(lo)); hi = Math.floor(hi);
  if (hi > Number.MAX_SAFE_INTEGER) throw new Error("Range too large.");
  const out = [];
  if (hi < lo) return { primes: out, more: false };
  // Base primes are sieved only as far as the segments reached so far need (√ of the
  // segment end), so "primes from 2 to 10^15" stops after the first few thousand
  // without first sieving up to 3·10^7.
  let root = 0, base = [];
  const grow = (need) => {
    if (need <= root) return;
    root = Math.max(need, Math.min(Math.floor(Math.sqrt(hi)), root * 2));
    const small = new Uint8Array(root + 1); base = [];
    for (let i = 2; i <= root; i++) if (!small[i]) { base.push(i); for (let j = i * i; j <= root; j += i) small[j] = 1; }
  };
  const SEG = 1 << 16;
  for (let s = lo; s <= hi; s += SEG) {
    const e = Math.min(hi, s + SEG - 1), mark = new Uint8Array(e - s + 1);
    grow(Math.floor(Math.sqrt(e)));
    for (const p of base) { let st = Math.max(p * p, Math.ceil(s / p) * p); for (let j = st; j <= e; j += p) mark[j - s] = 1; }
    for (let i = 0; i < mark.length; i++) if (!mark[i]) { out.push(s + i); if (out.length >= cap) return { primes: out, more: s + i < hi }; }
  }
  return { primes: out, more: false };
}

/* ---------------------------------------------------------- Roman numerals */
const ROMAN = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
const OVER = "̅";
function basic(n) { let s = ""; for (const [v, r] of ROMAN) while (n >= v) { s += r; n -= v; } return s; }
// toRoman(n) for 1–3,999; with { vinculum: true } up to 3,999,999 (thousands overlined: each letter + U+0305).
export function toRoman(n, { vinculum = false } = {}) {
  if (!Number.isInteger(n)) throw new Error("Roman numerals are whole numbers only.");
  if (n < 1) throw new Error("Romans had no numeral for zero or negative numbers.");
  if (n <= 3999) return basic(n);
  if (!vinculum) throw new Error("Standard Roman numerals stop at 3,999 (MMMCMXCIX). Turn on large numbers for up to 3,999,999.");
  if (n > 3999999) throw new Error("Up to 3,999,999 only.");
  const th = Math.floor(n / 1000), rest = n % 1000;
  // Thousands under 4 can stay as M's (e.g. 3,500 = MMMD), but keep it consistent: overline when n > 3,999.
  return [...basic(th)].map((c) => c + OVER).join("") + basic(rest);
}
// Split a vinculum numeral into { over: "IV", rest: "CD" } for HTML rendering.
export function splitVinculum(s) { const m = /^((?:[IVXLCDM]̅)*)(.*)$/.exec(s); return { over: m[1].replace(/̅/g, ""), rest: m[2] }; }

export function fromRoman(input) {
  let s = String(input).trim().toUpperCase().replace(/\s+/g, "");
  if (!s) throw new Error("Type a Roman numeral.");
  // Accept overline via U+0305, or (…) / _X style for thousands.
  let over = "";
  const m = /^((?:[IVXLCDM]̅)+)(.*)$/.exec(s) || /^\(([IVXLCDM]+)\)(.*)$/.exec(s);
  if (m) { over = m[1].replace(/̅/g, ""); s = m[2]; }
  const parseStrict = (t, label) => {
    if (!t) return 0;
    if (/[^IVXLCDM]/.test(t)) throw new Error(`"${t.match(/[^IVXLCDM]/)[0]}" isn't a Roman numeral letter (I V X L C D M).`);
    let n = 0, i = 0;
    const map = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
    while (i < t.length) { const a = map[t[i]], b = map[t[i + 1]] || 0; if (a < b) { n += b - a; i += 2; } else { n += a; i++; } }
    if (basic(n) !== t) throw new Error(`"${t}" isn't written the standard way${label}; did you mean ${basic(n)} (${n})?`);
    return n;
  };
  const hi = over ? parseStrict(over, " (overlined part)") : 0;
  const lo = parseStrict(s, "");
  if (over && lo >= 1000) throw new Error("After the overlined thousands, the rest must be under 1,000.");
  return hi * 1000 + lo;
}
// 2026-12-03 → "MMXXVI·XII·III"
export function romanDate(iso, sep = "·") {
  const m = /^(\d{1,4})-(\d{1,2})-(\d{1,2})$/.exec(String(iso).trim());
  if (!m) throw new Error("Use a date like 2026-12-03.");
  return [+m[1], +m[2], +m[3]].map((x) => toRoman(x)).join(sep);
}
