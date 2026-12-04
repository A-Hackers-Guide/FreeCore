// FreeArithmetic social studies: shared helpers. Pure ES module, no DOM.
import { commas, fixed, fmt, ordinal, roundTo } from "../../engine/num.js";

export { commas, fixed, fmt, ordinal, roundTo };

// Pick a value by level (1..5) from an array of 5 (or fewer) entries.
export const L = (level, arr) => arr[Math.max(0, Math.min(arr.length - 1, (level | 0) - 1))];
export const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const range = (a, b) => { const o = []; for (let i = a; i <= b; i++) o.push(i); return o; };
// Money as escaped markup: \$1,250.00 (or without cents when whole and cents=false).
export const usd = (x, cents = false) => {
  const neg = x < 0; x = Math.abs(x);
  const s = cents || !Number.isInteger(x) ? fixed(x, 2) : String(x);
  const [i, f] = s.split(".");
  return (neg ? "-" : "") + "\\$" + i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (f ? "." + f : "");
};
export const num = (value, extra = {}) => ({ kind: "num", value, ...extra });

// Multiple choice from string labels (correct first, wrongs deduped and trimmed to n-1).
export function mcq(r, correct, wrongs, n = 4) {
  const seen = new Set([correct]);
  const pool = [];
  for (const w of wrongs) if (w != null && !seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = [correct, ...r.shuffle(pool).slice(0, Math.max(1, n - 1))];
  r.shuffle(opts);
  return { choices: opts, a: { kind: "choice", index: opts.indexOf(correct) } };
}

// Order question: items is an array of labels already in the correct order.
export function orderQ(r, items) {
  const idx = r.shuffle(items.map((_, i) => i));
  for (let t = 0; t < 5 && idx.every((v, i) => v === i); t++) r.shuffle(idx);
  if (idx.length > 1 && idx.every((v, i) => v === i)) idx.push(idx.shift());
  const choices = idx.map((i) => items[i]);
  const order = items.map((_, i) => idx.indexOf(i));
  return { choices, a: { kind: "order", order } };
}

// Select all that apply: labels with a boolean "correct" flag.
export function multiQ(r, entries) {
  const sh = r.shuffle(entries.slice());
  return { choices: sh.map((e) => e.label), a: { kind: "multi", indices: sh.map((e, i) => (e.ok ? i : -1)).filter((i) => i >= 0) } };
}

// Wrong-choice elimination hint.
export function elimHint(choices, index, r, k = 1) {
  const wrong = choices.filter((_, i) => i !== index);
  const out = r.sample(wrong, Math.min(k, Math.max(0, wrong.length - 1)));
  if (!out.length) return "Read each choice and ask: does it really answer the question?";
  return `You can rule out ${out.map((x) => `"${x}"`).join(" and ")}.`;
}

export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Years: negative = BCE. There is no year 0.
export const yearText = (y, forceEra = false) => (y < 0 ? `${-y} BCE` : forceEra ? `${y} CE` : String(y));
export const yearsBetween = (a, b) => {
  const [lo, hi] = a < b ? [a, b] : [b, a];
  return lo < 0 && hi > 0 ? hi - lo - 1 : hi - lo;
};
export const centuryOf = (y) => Math.ceil(Math.abs(y) / 100);
export const centuryText = (y) => `the ${ordinal(centuryOf(y))} century ${y < 0 ? "BCE" : "CE"}`;

export const DIR8 = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
export const DIR_ABBR = { north: "N", northeast: "NE", east: "E", southeast: "SE", south: "S", southwest: "SW", west: "W", northwest: "NW" };
// Direction from (r1,c1) to (r2,c2) on a map where row 0 is the top (north).
export function dirFrom(r1, c1, r2, c2) {
  const dx = c2 - c1, dy = r1 - r2;
  if (!dx && !dy) return null;
  const ns = dy > 0 ? "north" : dy < 0 ? "south" : "";
  const ew = dx > 0 ? "east" : dx < 0 ? "west" : "";
  return ns + ew;
}

export const NAMES = ["Mia", "Leo", "Ava", "Sam", "Zoe", "Ben", "Ivy", "Max", "Lila", "Omar", "Nia", "Theo", "Ruby", "Kai",
  "Ella", "Finn", "Rosa", "Jai", "Maya", "Eli", "Tess", "Ravi", "June", "Amir", "Pia", "Hugo", "Lena", "Tariq", "Sofia", "Wen"];
