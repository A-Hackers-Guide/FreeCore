// Shared helpers for the Money & life skills subject. Pure ES module, no DOM.
// Bank-driven generators (multiple choice, classify/sort, put-in-order) plus small formatting helpers.
import { fmt, fixed, roundTo, money } from "../../engine/num.js";

export { fmt, fixed, roundTo };
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const L = (level, arr) => arr[clamp(level | 0, 1, arr.length) - 1];
export const sum = (a) => a.reduce((s, x) => s + x, 0);
export const num = (value, extra = {}) => ({ kind: "num", value, ...extra });
// Markup-safe money text: "\$1,234.50" (a bare $ would start maths).
export const usd = (x) => (x < 0 ? "-\\" + money(-x) : "\\" + money(x));
// Plain money for SVG/HTML visuals (not markup).
export const usdRaw = (x) => money(x);
export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const NAMES = ["Ava", "Ben", "Chloe", "Dev", "Elena", "Femi", "Grace", "Hiro", "Isla", "Jamal", "Kira", "Luis", "Maya", "Noah",
  "Omar", "Priya", "Quinn", "Rosa", "Sami", "Tara", "Uma", "Victor", "Wren", "Yusuf", "Zoe"];

// Build a multiple-choice problem from a correct label and wrong labels (all markup strings).
export function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {}, ...extra }) {
  const pool = [];
  const seen = new Set([correct]);
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, Math.max(1, n - 1))]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, keypad: "choice", hints, steps, data: { ...data, correct, opts }, ...extra };
}

export const nChoices = (level) => L(level, [3, 3, 4, 4, 5]);

/* ------------------------------------------------------------------ banks
   Multiple-choice bank: { lesson, hint, items: [[q, correct, [wrongs...], why, img?], ...] }
   Level sets how many distractors are shown (3 -> 5 options). */
export function bankGen(BANKS) {
  return {
    lesson: (p = {}) => (BANKS[p.bank] || {}).lesson || "",
    gen(r, level, p = {}) {
      const bank = BANKS[p.bank];
      const idx = r.int(0, bank.items.length - 1);
      const [q, a, w, why, img] = bank.items[idx];
      const n = Math.min(nChoices(level), 1 + w.length);
      const wr = r.sample(w, n - 1);
      const opts = r.shuffle([a, ...wr]);
      return {
        q: (img ? `[[img:${img}]]\n\n` : "") + q,
        a: { kind: "choice", index: opts.indexOf(a) }, choices: opts, keypad: "choice",
        hints: [bank.hint, `You can rule out: *${wr[0]}*.`],
        steps: [why, `**Answer:** ${a}`],
        data: { bank: p.bank, item: idx, opts },
      };
    },
  };
}

/* Classify set: { lesson, hint, cats: { id: "Label" }, items: [[name, cat, img?], ...],
     q1: "Which ... does {x} ...?", qm: "Select ALL ... {c}.", qo: "...odd one out...", note: { cat: "why" } }
   Levels 1-2: name the group (2 -> 4 options), 3-4: select all that belong (4 -> 6 items), 5: odd one out. */
export function classifyGen(SETS) {
  return {
    lesson: (p = {}) => (SETS[p.set] || {}).lesson || "",
    gen(r, level, p = {}) {
      const set = SETS[p.set];
      const catIds = p.cats || Object.keys(set.cats);
      const items = set.items.map((it, i) => ({ name: it[0], cat: it[1], img: it[2], i })).filter((it) => catIds.includes(it.cat));
      const lbl = (it) => (it.img ? `${it.img} ${it.name}` : it.name);
      const cname = (c) => set.cats[c];
      const why = (it) => `**${it.name}** belongs with **${cname(it.cat)}**.` + (set.note && set.note[it.cat] ? " " + set.note[it.cat] : "");
      const mode = level <= 2 ? "one" : level <= 4 ? "all" : "odd";
      const usable = catIds.filter((c) => items.filter((it) => it.cat === c).length >= 3);
      if (mode === "one" || (mode === "odd" && usable.length < 2) || catIds.length < 2) {
        const it = r.pick(items);
        const n = Math.min(catIds.length, level === 1 ? 2 : 4);
        const others = r.sample(catIds.filter((c) => c !== it.cat), n - 1);
        const opts = r.shuffle([it.cat, ...others]);
        return {
          q: (it.img ? `[[img:${it.img}]]\n\n` : "") + set.q1.replace("{x}", `**${it.name}**`),
          a: { kind: "choice", index: opts.indexOf(it.cat) }, choices: opts.map(cname), keypad: "choice",
          hints: [set.hint, `Ask yourself what ${it.name} is mostly like. It is not ${cname(others[0])}.`],
          steps: [why(it), `**Answer:** ${cname(it.cat)}`],
          data: { set: p.set, mode: "one", item: it.i, opts },
        };
      }
      if (mode === "all") {
        const k = Math.min(items.length, level === 3 ? 4 : 6);
        const target = r.pick(catIds);
        const ins = items.filter((it) => it.cat === target), outs = items.filter((it) => it.cat !== target);
        const nIn = clamp(r.int(1, Math.min(3, k - 1)), 1, ins.length);
        const pickd = r.shuffle([...r.sample(ins, nIn), ...r.sample(outs, Math.min(outs.length, k - nIn))]);
        const indices = pickd.map((it, i) => (it.cat === target ? i : -1)).filter((i) => i >= 0);
        return {
          q: set.qm.replace("{c}", cname(target)),
          a: { kind: "multi", indices }, choices: pickd.map(lbl), keypad: "choice",
          hints: [set.hint, `There ${indices.length === 1 ? "is" : "are"} ${indices.length} correct ${indices.length === 1 ? "choice" : "choices"}.`],
          steps: [...pickd.map((it) => `${it.name}: ${cname(it.cat)}.`), `**Answer:** ${indices.map((i) => pickd[i].name).join(", ")}`],
          data: { set: p.set, mode: "all", target, items: pickd.map((it) => it.i) },
        };
      }
      const [ca, cb] = r.sample(usable, 2);
      const three = r.sample(items.filter((it) => it.cat === ca), 3);
      const odd = r.pick(items.filter((it) => it.cat === cb));
      const pickd = r.shuffle([...three, odd]);
      return {
        q: set.qo,
        a: { kind: "choice", index: pickd.indexOf(odd) }, choices: pickd.map(lbl), keypad: "choice",
        hints: [set.hint, `Three of them are ${cname(ca)}.`],
        steps: [`${three.map((t) => t.name).join(", ")} are all **${cname(ca)}**.`, why(odd), `**Answer:** ${odd.name}`],
        data: { set: p.set, mode: "odd", items: pickd.map((it) => it.i), odd: odd.i },
      };
    },
  };
}

/* Order bank: { lesson, hint, items: [{ q, seq: [...], why }] }. Level sets how many steps (3 -> 6). */
export function orderGen(ORDERS) {
  return {
    lesson: (p = {}) => (ORDERS[p.bank] || {}).lesson || "",
    gen(r, level, p = {}) {
      const bank = ORDERS[p.bank];
      const idx = r.int(0, bank.items.length - 1);
      const it = bank.items[idx];
      const k = Math.min(it.seq.length, L(level, [3, 3, 4, 5, 6]));
      const keep = r.sample(it.seq.map((_, i) => i), k).sort((a, b) => a - b);
      const steps = keep.map((i) => it.seq[i]);
      let perm = steps.map((_, i) => i);
      for (let t = 0; t < 6; t++) { r.shuffle(perm); if (perm.some((v, i) => v !== i)) break; }
      const choices = perm.map((i) => steps[i]);
      const order = steps.map((_, i) => perm.indexOf(i));
      return {
        q: it.q + "\n\nTap the steps in the right order.",
        a: { kind: "order", order }, choices, keypad: "choice",
        hints: [bank.hint, `The first step is: *${steps[0]}*.`],
        steps: [it.why, ...steps.map((s, i) => `${i + 1}. ${s}`)],
        data: { bank: p.bank, item: idx, keep },
      };
    },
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
