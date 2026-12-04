// Shared helpers for the Art & music subject. Pure ES module, no DOM.
import { frac, fMixedTex, fmt, roundTo } from "../../engine/num.js";

export { frac, fmt, roundTo };
export const L = (level, arr) => arr[Math.max(0, Math.min(arr.length - 1, (level | 0) - 1))];
export const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
export const range = (a, b) => { const o = []; for (let i = a; i <= b; i++) o.push(i); return o; };
export const mod = (a, n) => ((a % n) + n) % n;
export const nCh = (level) => L(level, [3, 4, 4, 5, 5]);
export const ORDN = (n) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
  return n + s;
};

// Fraction (in beats) as markup and as an answer.
export const fracTex = (f) => { f = frac(f); return f.d === 1 ? `$${f.n}$` : `$${fMixedTex(f)}$`; };
export const fracAns = (f) => {
  f = frac(f);
  return f.d === 1 ? { kind: "num", value: f.n } : { kind: "frac", n: f.n, d: f.d, mixed: f.n > f.d };
};

// Multiple choice from raw values; label(v) is the markup. Labels are unique.
export function mc(r, { q, correct, wrongs, n = 4, label = (v) => String(v), hints, steps, data = {}, ...extra }) {
  const seen = new Set([label(correct)]);
  const pool = [];
  for (const w of wrongs) { const k = label(w); if (!seen.has(k)) { seen.add(k); pool.push(w); } }
  const opts = [correct, ...r.shuffle(pool).slice(0, Math.max(1, n - 1))];
  r.shuffle(opts);
  const index = opts.findIndex((o) => label(o) === label(correct));
  return { q, a: { kind: "choice", index }, choices: opts.map(label), hints, steps, data: { ...data, opts, answer: correct }, keypad: "choice", ...extra };
}

// Ordering question: items (raw) shown shuffled; correct order = sorted by key ascending.
export function orderQ(r, { q, items, key, label = (v) => String(v), hints, steps, data = {}, ...extra }) {
  const opts = r.shuffle(items.slice());
  const sorted = opts.map((o, i) => i).sort((i, j) => key(opts[i]) - key(opts[j]));
  return { q, a: { kind: "order", order: sorted }, choices: opts.map(label), hints, steps, data: { ...data, opts }, ...extra };
}
