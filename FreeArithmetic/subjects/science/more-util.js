// FreeArithmetic science, shared helpers for the "more" parts (more-elem.js, more-high.js).
// Pure ES module, no DOM. Generator prefix of the parts that use this: "sc2.".
import { fmt, roundTo } from "../../engine/num.js";

export const L = (level, arr) => arr[Math.max(0, Math.min(arr.length - 1, (level | 0) - 1))];
export const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
export const img = (e) => (e ? `[[img:${e}]]\n\n` : "");
export { fmt, roundTo };

// Numeric answer rounded to dp decimal places; accepts +/- one unit in the last place.
export const numA = (exact, dp, unit) => {
  const a = { kind: "num", value: roundTo(exact, dp), tol: 10 ** -dp };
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
