// Shared vocabulary / glossary helpers. Pure ES module, no DOM (node tests import it).
//
// A subject glossary (subjects/<area>/glossary.js) exports
//   export const GLOSSARY = [
//     { term: "photosynthesis", def: "how plants use light energy to make sugar from water and carbon dioxide",
//       grade: "5", cat: "life", ex: "Leaves are where most photosynthesis happens." },
//     ...
//   ];
//   - term: the word or short phrase (unique in the file, case-insensitive)
//   - def:  an ORIGINAL plain-language definition (unique, must not contain the term itself)
//   - grade: the grade id where the word is first expected (prek, k, 1..12, college)
//   - cat:  optional category id of that subject (used to pick close distractors and filter)
//   - ex:   optional example sentence that contains the term (used for fill-the-blank)
//
// vocabGen(GLOSSARY) returns a contract generator. Skill params:
//   { from: "3", to: "5", cats?: ["life"] }  -> terms whose grade is within [from, to] (and cat in cats)
// Levels: 1-2 "Which word means ...?" (3-4 choices), 3 fill the blank (or word->meaning),
//         4 "What does X mean?" (4 definitions), 5 mixed with 5 choices.
import { GRADES } from "./contract.js";

const GI = Object.fromEntries(GRADES.map((g, i) => [g.id, i]));
const low = (s) => String(s).toLowerCase();
const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function termsFor(GLOSSARY, p = {}) {
  const lo = GI[p.from ?? "prek"] ?? 0, hi = GI[p.to ?? "college"] ?? GRADES.length - 1;
  return GLOSSARY.filter((t) => (GI[t.grade] ?? 0) >= lo && (GI[t.grade] ?? 0) <= hi && (!p.cats || p.cats.includes(t.cat)));
}
// Broader terms that also "fit" a narrower one: never offer one as a wrong answer for the other
// (evaporation IS a physical change; a square IS a rectangle). Lower-case, across all subjects.
const BROADER = {
  "physical change": ["evaporation", "condensation", "melting", "freezing", "boiling", "sublimation", "deposition", "dissolving"],
  "chemical change": ["rusting", "burning", "combustion", "chemical reaction", "oxidation", "fermentation"],
  "change of state": ["evaporation", "condensation", "melting", "freezing", "boiling", "sublimation", "deposition"],
  "precipitation": ["rain", "snow", "sleet", "hail"],
  "polygon": ["triangle", "quadrilateral", "pentagon", "hexagon", "octagon", "square", "rectangle", "rhombus", "trapezoid", "trapezium", "parallelogram", "kite", "regular polygon"],
  "quadrilateral": ["square", "rectangle", "rhombus", "trapezoid", "trapezium", "parallelogram", "kite"],
  "parallelogram": ["rectangle", "rhombus", "square"], "rectangle": ["square"], "rhombus": ["square"],
  "triangle": ["right triangle", "isosceles triangle", "equilateral triangle", "scalene triangle", "acute triangle", "obtuse triangle"],
  "isosceles triangle": ["equilateral triangle"],
  "consumer": ["herbivore", "carnivore", "omnivore", "predator", "scavenger", "primary consumer", "secondary consumer"],
  "vertebrate": ["mammal", "bird", "reptile", "amphibian", "fish"], "invertebrate": ["insect", "arachnid", "mollusk", "mollusc", "crustacean", "worm"],
  "figurative language": ["simile", "metaphor", "personification", "hyperbole", "idiom", "onomatopoeia", "alliteration"],
  "noun": ["proper noun", "common noun", "pronoun", "abstract noun", "collective noun"], "verb": ["action verb", "linking verb", "helping verb"],
  "energy": ["kinetic energy", "potential energy", "thermal energy", "chemical energy", "electrical energy", "light energy", "sound energy"],
  "rock": ["igneous rock", "sedimentary rock", "metamorphic rock"], "fossil fuel": ["coal", "oil", "natural gas", "petroleum"],
  "natural resource": ["renewable resource", "nonrenewable resource", "water", "soil"],
  "number": ["whole number", "integer", "fraction", "decimal", "prime number", "composite number", "rational number", "irrational number"],
  "rational number": ["integer", "whole number", "fraction"], "integer": ["whole number"],
};
const NARROW = new Map(Object.entries(BROADER).map(([k, v]) => [k, new Set(v)]));
const related = (a, b) => (NARROW.get(a) && NARROW.get(a).has(b)) || (NARROW.get(b) && NARROW.get(b).has(a));
// A wrong option must not be a broader/narrower term of the answer, nor named in its definition
// ("a quadrilateral with four right angles" -> "quadrilateral" would also be right).
export function conflicts(t, x) {
  const a = low(t.term), b = low(x.term);
  if (related(a, b)) return true;
  const wb = new RegExp("(^|[^a-z])" + escRe(b) + "($|[^a-z])"), wa = new RegExp("(^|[^a-z])" + escRe(a) + "($|[^a-z])");
  return (b.length > 3 && wb.test(low(t.def))) || (a.length > 3 && wa.test(low(x.def)));
}
// Wrong options: prefer terms of the same category, then any other term from the pool/glossary.
function distractors(r, GLOSSARY, pool, t, n, key) {
  const seen = new Set([low(t[key])]);
  const out = [];
  const tiers = [pool.filter((x) => x.cat && x.cat === t.cat), pool, GLOSSARY];
  for (const tier of tiers) {
    for (const x of r.shuffle(tier.slice())) {
      if (out.length >= n) break;
      if (x === t || seen.has(low(x[key])) || low(x.term) === low(t.term) || conflicts(t, x)) continue;
      seen.add(low(x[key])); out.push(x);
    }
  }
  return out;
}
export function blankOut(ex, term) {
  const re = new RegExp("\\b" + escRe(term) + "\\b", "i");
  return re.test(ex) ? ex.replace(re, "\\_\\_\\_") : null;
}

export function vocabGen(GLOSSARY, { label = "word" } = {}) {
  return {
    lesson: (p = {}) => {
      const list = termsFor(GLOSSARY, p).slice(0, 8);
      return "Every subject has its own **key words**. Knowing exactly what they mean makes lessons, questions and books much easier to understand.\n\n" +
        "Try this: read the meaning, picture an example, then say the word in a sentence of your own.\n\n" +
        (list.length ? "# A few words from this set\n" + list.map((t) => `**${t.term}**: ${t.def}.`).join("\n") : "");
    },
    gen(r, level, p = {}) {
      const pool = termsFor(GLOSSARY, p);
      if (pool.length < 3) throw new Error("glossary pool too small");
      const t = r.pick(pool);
      const n = [3, 4, 4, 4, 5][level - 1] - 1;
      const useEx = level === 3 && t.ex && blankOut(t.ex, t.term);
      const mode = level <= 2 ? "word" : level === 3 ? (useEx ? "blank" : "word") : level === 4 ? "meaning" : r.pick(["word", "meaning", t.ex && blankOut(t.ex, t.term) ? "blank" : "word"]);
      const key = mode === "meaning" ? "def" : "term";
      const wr = distractors(r, GLOSSARY, pool, t, n, key);
      const opts = r.shuffle([t, ...wr]);
      const choices = opts.map((x) => (key === "def" ? cap(x.def) : x.term));
      const q = mode === "word" ? `Which ${label} means: *${t.def}*?`
        : mode === "meaning" ? `What does **${t.term}** mean?`
          : `Which ${label} best completes the sentence?\n\n> ${blankOut(t.ex, t.term)}`;
      return {
        q, a: { kind: "choice", index: opts.indexOf(t) }, choices, keypad: "choice",
        hints: [mode === "meaning" ? "Think of a time you have seen or used this word. Which meaning fits that example?" : "Read the meaning slowly and picture an example. Which word names it?",
          mode === "meaning" ? `It is **not**: ${cap(wr[0].def)}.` : `The word starts with **${t.term.charAt(0).toUpperCase()}**.`],
        steps: [`**${t.term}**: ${t.def}.`, t.ex ? `Example: ${t.ex}` : `${cap(wr[0].term)} means something else: ${wr[0].def}.`, `**Answer:** ${key === "def" ? cap(t.def) : t.term}`],
        data: { term: t.term, mode, opts: opts.map((x) => x.term) },
      };
    },
  };
}

// Problems with a glossary (for tests): returns a list of messages, empty when fine.
export function glossaryProblems(GLOSSARY, catIds = null) {
  const out = [];
  const terms = new Set(), defs = new Set();
  for (const t of GLOSSARY) {
    const id = t && t.term;
    if (!id || typeof t.def !== "string" || t.def.length < 8) { out.push("bad entry " + JSON.stringify(t)); continue; }
    if (!(t.grade in GI)) out.push(`${id}: bad grade ${t.grade}`);
    if (catIds && t.cat && !catIds.includes(t.cat)) out.push(`${id}: unknown cat ${t.cat}`);
    if (terms.has(low(id))) out.push("duplicate term " + id);
    if (defs.has(low(t.def))) out.push("duplicate def " + id);
    terms.add(low(id)); defs.add(low(t.def));
    if (new RegExp("\\b" + escRe(low(id)) + "\\b").test(low(t.def))) out.push(`${id}: definition contains the term`);
    if (t.ex && !blankOut(t.ex, id)) out.push(`${id}: example does not contain the term`);
    if (/\$/.test(t.def + (t.ex || "")) && !/\\\$/.test(t.def + (t.ex || ""))) out.push(`${id}: unescaped $`);
    if (/[.]$/.test(t.def)) out.push(`${id}: definition should not end with a full stop`);
  }
  return out;
}
