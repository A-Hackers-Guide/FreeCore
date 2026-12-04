// Quick question items for games, flashcards and drills: every item has 3-4
// multiple-choice options even when the skill's own answer is typed. Pure.
//   quickItem(skills, level, rng) -> { q, qText, a, choices, correct, answerText, short, skill, problem }
import { makeProblem } from "./curriculum.js";
import { formatAnswer, check, answerToInput } from "./check.js";
import { plain } from "./render.js";
import { frac, fTex, fmt } from "./num.js";

const NUMERIC = new Set(["num", "money", "frac"]);

function numericDistractors(a, rng) {
  const out = new Set();
  const v = a.kind === "frac" ? a.n / a.d : a.value;
  const fmtA = (x) => {
    if (a.kind === "money") return "\\$" + Math.max(0, x).toFixed(2);
    if (a.kind === "frac") return null;
    return "$" + fmt(x) + "$";
  };
  if (a.kind === "frac") {
    const f = frac(a.n, a.d);
    const cands = [frac(f.d, Math.max(1, Math.abs(f.n)) * Math.sign(f.n || 1)), frac(f.n + 1, f.d), frac(Math.max(1, f.n - 1), f.d), frac(f.n, f.d + 1), frac(f.n * 2, f.d + 1), frac(f.n + f.d, f.d), frac(f.n, Math.max(1, f.d - 1))];
    for (const c of rng.shuffle(cands)) if (!(c.n === f.n && c.d === f.d)) out.add("$" + fTex(c) + "$");
    return [...out];
  }
  const isInt = Number.isInteger(v);
  const step = isInt ? 1 : Math.pow(10, -Math.min(3, (String(v).split(".")[1] || "").length));
  const spread = [1, 2, 10, 3, -1, -2, -10, 5, 4];
  for (const k of rng.shuffle(spread.slice())) {
    let d = v + k * step * (Math.abs(v) >= 50 && isInt && Math.abs(k) === 10 ? 1 : 1);
    if (Math.abs(k) === 10 && isInt) d = v + Math.sign(k) * 10;
    if (v >= 0 && d < 0) continue;
    const s = fmtA(Math.round(d / step) * step);
    if (s) out.add(s);
  }
  if (isInt && v !== 0) { out.add(fmtA(v * 2)); out.add(fmtA(Math.round(v / 2))); }
  out.delete(fmtA(v));
  return [...out];
}

export function quickItem(skills, level, rng, tries = 0) {
  const sk = rng.pick(skills);
  const p = makeProblem(sk, level, (rng() * 4294967296) >>> 0);
  const answerText = formatAnswer(p.a, p);
  let choices, correct;
  if (p.a.kind === "choice" && p.choices) { choices = p.choices.slice(); correct = p.a.index; }
  else if (p.a.kind === "compare") { choices = ["$<$", "$=$", "$>$"]; correct = ["<", "=", ">"].indexOf(p.a.value); }
  else {
    let wrong = [];
    if (NUMERIC.has(p.a.kind)) wrong = numericDistractors(p.a, rng);
    if (wrong.length < 3) {
      // answers to sibling problems of the same skill make believable distractors
      for (let i = 0; i < 12 && wrong.length < 6; i++) {
        try {
          const o = makeProblem(sk, level, (rng() * 4294967296) >>> 0);
          if (o.a.kind === "multi" || o.a.kind === "order") continue;
          const t = formatAnswer(o.a, o);
          if (t !== answerText && !check(answerToInput(o.a), p.a).ok) wrong.push(t);
        } catch {}
      }
    }
    wrong = [...new Set(wrong.filter((w) => w && w !== answerText))];
    if (wrong.length < 2 || p.a.kind === "multi" || p.a.kind === "order") {
      if (tries < 8) return quickItem(skills, level, rng, tries + 1);
    }
    choices = rng.shuffle([answerText, ...rng.shuffle(wrong).slice(0, 3)]);
    correct = choices.indexOf(answerText);
  }
  const qText = plain(p.q);
  return { q: p.q, qText, a: p.a, choices, correct, answerText, short: qText.length <= 22 && !p.visual, skill: sk.id, problem: p };
}
