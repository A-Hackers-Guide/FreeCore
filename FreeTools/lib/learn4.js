// FreeTools round 4 (learn4): pure helpers for the education tools: long
// division and column arithmetic with every step, decimal expansions with the
// repeating part, prime factor trees, exact unit-circle values, time in words,
// spaced-repetition (SM-2) flashcards, times-table weighting and essay targets.
// No DOM: tested in tests/learn4.test.mjs.

const big = (s) => {
  const t = String(s).trim().replace(/[\s,_]/g, "");
  if (!/^\d+$/.test(t)) throw new Error("Use whole numbers (no signs or decimals here).");
  return BigInt(t);
};

/* ========================================================== long division */
// Steps of the "bring down" method. Each step: { idx (digit position in the
// dividend), cur (number being divided), q (quotient digit), product, rem }.
export function longDivision(dividend, divisor, { decimals = 0 } = {}) {
  const D = String(dividend).trim().replace(/[\s,_]/g, "");
  const n = big(D), d = big(divisor);
  if (d === 0n) throw new Error("You can't divide by zero.");
  const steps = [];
  let cur = 0n, q = "";
  for (let i = 0; i < D.length; i++) {
    cur = cur * 10n + BigInt(D[i]);
    const qd = cur / d, product = qd * d, rem = cur - product;
    steps.push({ idx: i, cur, q: Number(qd), product, rem, decimal: false });
    q += String(qd);
    cur = rem;
  }
  const remainder = cur;
  let frac = "";
  for (let k = 0; k < decimals && cur !== 0n; k++) {
    cur = cur * 10n;
    const qd = cur / d, product = qd * d, rem = cur - product;
    steps.push({ idx: D.length + k, cur, q: Number(qd), product, rem, decimal: true });
    frac += String(qd);
    cur = rem;
  }
  const quotient = BigInt(q || "0");
  return { quotient, remainder, steps, digits: q, frac, expansion: decimalExpansion(n, d) };
}

// n/d as integer part, non-repeating decimals and the repeating block.
// 1/6 → { int: "0", nonRep: "1", rep: "6" }; 22/7 → { int: "3", nonRep: "", rep: "142857" }.
export function decimalExpansion(n, d, maxDigits = 2000) {
  n = BigInt(n); d = BigInt(d);
  if (d === 0n) throw new Error("You can't divide by zero.");
  const neg = (n < 0n) !== (d < 0n) && n !== 0n;
  if (n < 0n) n = -n;
  if (d < 0n) d = -d;
  const int = (n / d).toString();
  let r = n % d, digits = "";
  const seen = new Map();
  while (r !== 0n && !seen.has(r) && digits.length < maxDigits) {
    seen.set(r, digits.length);
    r *= 10n;
    digits += (r / d).toString();
    r %= d;
  }
  if (r === 0n) return { neg, int, nonRep: digits, rep: "", truncated: false };
  if (!seen.has(r)) return { neg, int, nonRep: digits, rep: "", truncated: true };
  const at = seen.get(r);
  return { neg, int, nonRep: digits.slice(0, at), rep: digits.slice(at), truncated: false };
}
export function expansionText(e, { overline = true } = {}) {
  const rep = e.rep ? (overline ? [...e.rep].map((c) => c + "̅").join("") : `(${e.rep})`) : "";
  const tail = e.nonRep || rep ? "." + e.nonRep + rep : "";
  return (e.neg ? "−" : "") + e.int + tail + (e.truncated ? "…" : "");
}

/* ===================================================== column arithmetic */
// Column addition of several whole numbers: carries[i] is the carry INTO
// column i (0 = ones). Returns { numbers, result, carries, width }.
export function columnAdd(nums) {
  const N = nums.map((s) => big(s).toString());
  const width = Math.max(...N.map((s) => s.length));
  const carries = [];
  let carry = 0, out = "";
  for (let c = 0; c < width; c++) {
    carries[c] = carry;
    let sum = carry;
    for (const s of N) { const i = s.length - 1 - c; if (i >= 0) sum += Number(s[i]); }
    out = String(sum % 10) + out;
    carry = Math.floor(sum / 10);
  }
  if (carry) { carries[width] = carry; out = String(carry) + out; }
  return { numbers: N, result: out.replace(/^0+(?=\d)/, ""), carries, width };
}
// a − b with borrows (a ≥ b): borrows[i] = 1 when column i borrowed from i+1.
export function columnSub(a, b) {
  const A = big(a).toString(), B = big(b).toString();
  if (BigInt(A) < BigInt(B)) { const r = columnSub(B, A); return { ...r, negative: true }; }
  const width = A.length, borrows = [];
  let borrow = 0, out = "";
  for (let c = 0; c < width; c++) {
    let x = Number(A[A.length - 1 - c]) - borrow;
    const y = c < B.length ? Number(B[B.length - 1 - c]) : 0;
    if (x < y) { x += 10; borrow = 1; } else borrow = 0;
    borrows[c] = borrow;
    out = String(x - y) + out;
  }
  return { top: A, bottom: B, result: out.replace(/^0+(?=\d)/, ""), borrows, negative: false, width };
}
// Long multiplication: one partial row per digit of b (ones first), with that
// row's carries; decimals are supported by counting decimal places.
export function longMultiply(a, b) {
  const clean = (s) => String(s).trim().replace(/[\s,_]/g, "");
  const sa = clean(a), sb = clean(b);
  if (!/^\d*\.?\d+$/.test(sa) || !/^\d*\.?\d+$/.test(sb)) throw new Error("Use positive numbers like 47 or 3.25.");
  const da = (sa.split(".")[1] || "").length, db = (sb.split(".")[1] || "").length;
  const A = sa.replace(".", "").replace(/^0+(?=\d)/, ""), B = sb.replace(".", "").replace(/^0+(?=\d)/, "");
  const rows = [];
  for (let k = B.length - 1, shift = 0; k >= 0; k--, shift++) {
    const digit = Number(B[k]);
    let carry = 0, val = "";
    const carries = [];
    for (let i = A.length - 1; i >= 0; i--) {
      carries.push(carry);
      const p = Number(A[i]) * digit + carry;
      val = String(p % 10) + val;
      carry = Math.floor(p / 10);
    }
    if (carry) val = String(carry) + val;
    rows.push({ digit, shift, value: val.replace(/^0+(?=\d)/, ""), carries, padded: val.replace(/^0+(?=\d)/, "") + "0".repeat(shift) });
  }
  const intResult = (BigInt(A) * BigInt(B)).toString();
  const places = da + db;
  let result = intResult;
  if (places) {
    const p = intResult.padStart(places + 1, "0");
    result = (p.slice(0, -places) + "." + p.slice(-places)).replace(/\.?0+$/, "");
  }
  return { a: A, b: B, rows, intResult, places, result };
}

/* =================================================== prime factor trees */
export function smallestFactor(n) {
  if (n % 2 === 0) return 2;
  if (n % 3 === 0) return 3;
  for (let i = 5; i * i <= n; i += 6) { if (n % i === 0) return i; if (n % (i + 2) === 0) return i + 2; }
  return n;
}
// { value, prime, left, right }: each composite splits into smallest prime × rest.
export function factorTree(n) {
  n = Number(n);
  if (!Number.isSafeInteger(n) || n < 2) throw new Error("Enter a whole number of 2 or more.");
  if (n > 1e14) throw new Error("Try a number below 100 trillion.");
  const p = smallestFactor(n);
  if (p === n) return { value: n, prime: true };
  return { value: n, prime: false, left: { value: p, prime: true }, right: factorTree(n / p) };
}
// Split into the two factors closest to √n instead: a bushier tree.
export function factorTreeBalanced(n) {
  n = Number(n);
  if (!Number.isSafeInteger(n) || n < 2) throw new Error("Enter a whole number of 2 or more.");
  if (n > 1e12) throw new Error("Try a number below 1 trillion for this style.");
  for (let d = Math.floor(Math.sqrt(n)); d >= 2; d--) if (n % d === 0) return { value: n, prime: false, left: factorTreeBalanced(d), right: factorTreeBalanced(n / d) };
  return { value: n, prime: true };
}
export function treeDepth(t) { return t.prime ? 1 : 1 + Math.max(treeDepth(t.left), treeDepth(t.right)); }
export function treePrimes(t, out = []) { if (t.prime) out.push(t.value); else { treePrimes(t.left, out); treePrimes(t.right, out); } return out; }
export function exponentForm(primes) {
  const m = new Map();
  for (const p of primes) m.set(p, (m.get(p) || 0) + 1);
  return [...m].sort((a, b) => a[0] - b[0]).map(([p, e]) => (e > 1 ? `${p}${supNum(e)}` : String(p))).join(" × ");
}
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
export const supNum = (e) => String(e).split("").map((c) => SUP[+c]).join("");

/* =========================================================== unit circle */
const gcdN = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
// 150 → "5π/6", 180 → "π", 0 → "0", 37 → "37π/180".
export function radFraction(deg) {
  if (!Number.isFinite(deg)) return "—";
  // Work in hundredths of a degree so 37.5° → 5π/24 rather than being rounded to 38°.
  const c = ((Math.round(deg * 100) % 36000) + 36000) % 36000;
  if (c === 0) return "0";
  const g = gcdN(c, 18000), num = c / g, den = 18000 / g;
  return (num === 1 ? "" : num) + "π" + (den === 1 ? "" : "/" + den);
}
const SIN_Q1 = { 0: "0", 15: "(√6 − √2)/4", 30: "1/2", 45: "√2/2", 60: "√3/2", 75: "(√6 + √2)/4", 90: "1" };
const TAN_Q1 = { 0: "0", 15: "2 − √3", 30: "√3/3", 45: "1", 60: "√3", 75: "2 + √3", 90: "undefined" };
// Exact sin, cos, tan for multiples of 15°, else null.
export function exactTrig(deg) {
  if (!Number.isInteger(deg)) return null; // 29.6° is not 30°
  deg = ((deg % 360) + 360) % 360;
  if (deg % 15) return null;
  const ref = deg <= 90 ? deg : deg <= 180 ? 180 - deg : deg <= 270 ? deg - 180 : 360 - deg;
  const q = deg < 90 ? 1 : deg < 180 ? 2 : deg < 270 ? 3 : 4;
  const sSign = deg === 0 || deg === 180 ? 1 : deg < 180 ? 1 : -1;
  const cSign = deg === 90 || deg === 270 ? 1 : q === 1 || q === 4 ? 1 : -1;
  const neg = (v, s) => (s < 0 && v !== "0" ? (v.includes(" ") && !v.startsWith("(") ? "−(" + v + ")" : "−" + v) : v);
  const sin = neg(SIN_Q1[ref], sSign), cos = neg(SIN_Q1[90 - ref], cSign);
  let tan = TAN_Q1[ref];
  if (tan !== "undefined") tan = neg(tan, sSign * cSign);
  return { sin, cos, tan, ref, quadrant: deg % 90 === 0 ? 0 : q };
}

/* ========================================================== time in words */
const W = ["twelve", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const MW = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "quarter", "sixteen", "seventeen", "eighteen", "nineteen", "twenty", "twenty-one", "twenty-two", "twenty-three", "twenty-four", "twenty-five", "twenty-six", "twenty-seven", "twenty-eight", "twenty-nine", "half"];
export function timeInWords(h, m) {
  h = ((h % 12) + 12) % 12; m = ((m % 60) + 60) % 60;
  if (m === 0) return `${W[h]} o'clock`;
  const min = (x) => MW[x] + (x === 15 || x === 30 ? "" : x % 5 === 0 ? "" : x === 1 ? " minute" : " minutes");
  if (m <= 30) return `${min(m)} past ${W[h]}`;
  return `${min(60 - m)} to ${W[(h + 1) % 12]}`;
}
export const digitalTime = (h, m, h24 = false) => (h24 ? String(h).padStart(2, "0") : String(((h + 11) % 12) + 1)) + ":" + String(m).padStart(2, "0");
// Clock hand angles in degrees clockwise from 12.
export const handAngles = (h, m) => ({ hour: ((h % 12) * 30 + m * 0.5) % 360, minute: m * 6 });

/* ============================================================ flashcards */
// SM-2. grade: 0-5 (we use 1 again, 3 hard, 4 good, 5 easy).
export function sm2(card, grade, now = Date.now()) {
  let { ease = 2.5, interval = 0, reps = 0 } = card || {};
  if (grade < 3) { reps = 0; interval = 1; }
  else {
    interval = reps === 0 ? 1 : reps === 1 ? 6 : Math.round(interval * ease);
    reps += 1;
  }
  ease = Math.max(1.3, ease + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)));
  ease = Math.round(ease * 1000) / 1000;
  return { ...card, ease, interval, reps, due: now + interval * 86400000 };
}
// "front <tab|;|::| - > back" per line; blank lines and # comments skipped.
export function parseCards(text) {
  const out = [];
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^(.*?)\s*(?:\t|::|;|\s[-–—=]\s)\s*(.+)$/.exec(line);
    if (m && m[1]) out.push({ front: m[1].trim(), back: m[2].trim() });
  }
  return out;
}
export const dueCards = (cards, now = Date.now()) => cards.filter((c) => !c.due || c.due <= now);

/* ======================================================= times tables */
// Weighted pick: facts answered wrong or slowly come up more.
export function factWeight(stat) {
  if (!stat) return 3;
  const { right = 0, wrong = 0, ms = 0 } = stat;
  const slow = ms > 6000 ? 2 : ms > 3500 ? 1 : 0;
  return 1 + wrong * 3 + slow - Math.min(right, 4) * 0.2;
}
export function pickFact(tables, upTo, stats, rand = Math.random) {
  const facts = [];
  for (const a of tables) for (let b = 1; b <= upTo; b++) facts.push([a, b]);
  if (!facts.length) return null;
  const w = facts.map(([a, b]) => Math.max(0.2, factWeight(stats[`${a}x${b}`])));
  let r = rand() * w.reduce((x, y) => x + y, 0);
  for (let i = 0; i < facts.length; i++) { r -= w[i]; if (r <= 0) return facts[i]; }
  return facts[facts.length - 1];
}

/* ========================================================= essay targets */
export function essayPlan({ target = 0, written = 0, daysLeft = 0, sessionsPerDay = 1, wpmWrite = 20, paragraphWords = 150 }) {
  const left = Math.max(0, target - written);
  const perDay = daysLeft > 0 ? Math.ceil(left / daysLeft) : left;
  const perSession = Math.ceil(perDay / Math.max(1, sessionsPerDay));
  const paragraphs = Math.max(3, Math.round(target / paragraphWords));
  const intro = Math.round(target * 0.1), conclusion = Math.round(target * 0.1);
  return {
    left, pct: target ? Math.min(100, (written / target) * 100) : 0, perDay, perSession,
    writeMinutesLeft: Math.ceil(left / Math.max(1, wpmWrite)),
    readMinutes: target / 238, speakMinutes: target / 130,
    paragraphs, intro, body: target - intro - conclusion, conclusion,
    bodyParagraphs: Math.max(1, paragraphs - 2),
  };
}
export const countWords = (t) => (String(t).match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;
