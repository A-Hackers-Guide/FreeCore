// FreeArithmetic science, shared helpers for the "more" parts (more-elem.js, more-high.js).
// Pure ES module, no DOM. Generator prefix of the parts that use this: "sc2.".
import { fmt, roundTo } from "../../engine/num.js";

export const L = (level, arr) => arr[Math.max(0, Math.min(arr.length - 1, (level | 0) - 1))];
export const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
export const img = (e) => (e ? `[[img:${e}]]\n\n` : "");
export { fmt, roundTo };

// A rounded number written with exactly dp decimals (26.0, not 26), with thousands commas, for answer keys.
export const fixedTex = (v, dp) => {
  const s = Math.abs(v).toFixed(dp), [i, f] = s.split(".");
  return (v < 0 && Number(s) !== 0 ? "-" : "") + i.replace(/\B(?=(\d{3})+(?!\d))/g, "{,}") + (f ? "." + f : "");
};
export const dpDisplay = (v, dp, unit) => `$${fixedTex(v, dp)}$` + (unit ? " " + unit : "");

// Numeric answer rounded to dp decimal places; accepts +/- one unit in the last place.
// The answer key keeps trailing zeros ("Round to 1 decimal place" shows 26.0, not 26).
export const numA = (exact, dp, unit) => {
  const a = { kind: "num", value: roundTo(exact, dp), tol: 10 ** -dp };
  if (dp > 0 && Math.abs(exact) < 1e15) a.display = dpDisplay(a.value, dp, unit);
  if (unit) a.unit = unit;
  return a;
};
// Exact numeric answer (integers or terminating decimals).
export const numX = (value, unit) => (unit ? { kind: "num", value, unit } : { kind: "num", value });

// Multiple choice from unique string labels. `order` (array) keeps a natural order instead of shuffling.
export function mcProblem(r, { q, correct, wrongs, n = 4, hints = [], steps = [], data = {}, order = null, visual, eliminate = true }) {
  const seen = new Set([correct]);
  const pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = [correct, ...r.shuffle(pool).slice(0, Math.max(1, n - 1))];
  if (order) opts.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  else r.shuffle(opts);
  const h = hints.slice();
  if (eliminate && opts.length > 2) h.push(`It is **not** ${opts.find((c) => c !== correct)}.`);
  const p = { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints: h, steps, keypad: "choice", data: { ...data, correct } };
  if (visual) p.visual = visual;
  return p;
}

// Bank generator. BANK = { lesson, easy?, items: [[question, correct, [wrongs...], why, emoji?], ...] }
// Levels: number of options grows (easy banks start at 2); levels 1-2 favour the first half of the bank.
export function bankGen(BANK) {
  return {
    lesson: BANK.lesson,
    gen(r, level) {
      const items = BANK.items;
      const half = Math.max(3, Math.ceil(items.length * 0.6));
      const idx = level <= 2 ? r.int(0, half - 1) : r.int(0, items.length - 1);
      const [q, correct, wrongs, why, e] = items[idx];
      const n = BANK.easy ? L(level, [2, 3, 3, 4, 4]) : L(level, [3, 3, 4, 4, 5]);
      return mcProblem(r, {
        q: img(e) + q, correct, wrongs, n,
        hints: [BANK.hint || "Read every choice. Cross out the ones you are sure are wrong."],
        steps: [why, `**Answer:** ${correct}`], data: { item: idx },
      });
    },
  };
}

// Classify generator. CLS = { lesson, easy?, q: "… {x} …", cats: { label: [[item, emoji?], ...] }, why: { label: "reason" } }
export function classifyGen(CLS) {
  const labels = Object.keys(CLS.cats);
  const rows = labels.flatMap((lab) => CLS.cats[lab].map(([x, e]) => ({ x, e, lab })));
  return {
    lesson: CLS.lesson,
    gen(r, level) {
      const row = r.pick(rows);
      const n = Math.min(labels.length, CLS.easy ? L(level, [2, 2, 3, 3, 4]) : L(level, [2, 3, 3, 4, 5]));
      const wrongs = labels.filter((l) => l !== row.lab);
      return mcProblem(r, {
        q: img(row.e) + CLS.q.replace("{x}", row.x), correct: row.lab, wrongs, n, order: labels, eliminate: false,
        hints: [CLS.hint || "Think about what the things in each group have in common."],
        steps: [`**${cap(row.x)}** → **${row.lab}**. ${CLS.why[row.lab] || ""}`.trim(), `**Answer:** ${row.lab}`],
        data: { x: row.x, lab: row.lab },
      });
    },
    rows,
  };
}

/* ---- answer-key polish (applied to every generator of the area in index.js) ----
   1. A question that says "Round to two decimal places" shows its answer key as 7.90, not 7.9.
   2. Counts of exactly 1 use the singular noun ("1 week", not "1 weeks"). */
const ONE = { weeks: "week", months: "month", years: "year", days: "day", hours: "hour", minutes: "minute", cups: "cup", coins: "coin", points: "point", goals: "goal", "half-lives": "half-life", payments: "payment", servings: "serving", laps: "lap" };
const ONE_RE = new RegExp("(^|[^\\d.,/\\-−])1(\\$|\\*\\*)? (" + Object.keys(ONE).join("|") + ")\\b", "g");
const one = (s) => (typeof s === "string" ? s.replace(ONE_RE, (m, pre, close, w) => `${pre}1${close || ""} ${ONE[w]}`) : s);
const fixedTx = (v, dp) => { const t = Math.abs(v).toFixed(dp), [i, f] = t.split("."); return (v < 0 && Number(t) !== 0 ? "-" : "") + i.replace(/\B(?=(\d{3})+(?!\d))/g, "{,}") + (f ? "." + f : ""); };
export function polishProblem(p) {
  if (!p || typeof p !== "object") return p;
  p.q = one(p.q);
  if (Array.isArray(p.hints)) p.hints = p.hints.map(one);
  if (Array.isArray(p.steps)) p.steps = p.steps.map(one);
  const a = p.a;
  if (a && a.kind === "num" && !a.display && typeof a.value === "number" && Math.abs(a.value) < 1e15 && !/if needed/i.test(p.q || "")) {
    const m = /\b(one|two|three|four|[1-4]) decimal places?\b/i.exec(String(p.q || ""));
    if (m) {
      const dp = { one: 1, two: 2, three: 3, four: 4 }[m[1].toLowerCase()] ?? Number(m[1]);
      const unit = a.unit || p.unit;
      p.a = { ...a, display: `$${fixedTx(a.value, dp)}$` + (unit ? " " + unit : "") };
    }
  }
  return p;
}
// Wraps each generator's gen in place (keeps object identity; safe to call twice).
export function polishGenerators(G) {
  for (const g of Object.values(G)) {
    if (!g || typeof g.gen !== "function" || g.gen.polished) continue;
    const raw = g.gen;
    g.gen = (...args) => polishProblem(raw(...args));
    g.gen.polished = true;
  }
  return G;
}
