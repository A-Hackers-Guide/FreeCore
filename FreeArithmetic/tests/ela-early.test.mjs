// Tests for subjects/ela/early.js (English, Pre-K to Grade 5). Run from the app folder:
//   node --test "tests/ela-early.test.mjs"
// Every answer is re-derived here from problem.data with independent rules or bank lookups by key.
import test from "node:test";
import assert from "node:assert/strict";
import { GENERATORS, SKILLS, VISUALS, PASSAGES, BANKS } from "../subjects/ela/early.js";
import { makeRng } from "../engine/rng.js";

const SEEDS = 100;
const LEVELS = [1, 2, 3, 4, 5];
const GRADES = ["prek", "k", "1", "2", "3", "4", "5"];
const CATS = new Set(["phonics", "sightwords", "spelling", "vocab", "grammar", "punctuation", "reading", "literature", "writing", "figurative", "research"]);
const KINDS = new Set(["choice", "multi", "order", "text", "num"]);
const BAD = /NaN|undefined|\[object|Infinity/;
const dollarsBalanced = (s) => (s.replace(/\\\$/g, "").match(/\$/g) || []).length % 2 === 0;
const strip = (s) => String(s).replace(/\[\[img:[^\]]+\]\]\s*/g, "").trim();

let check = null, answerToInput = null;
try {
  const mod = await import("../engine/check.js");
  check = mod.check; answerToInput = mod.answerToInput;
} catch { /* engine/check.js not written yet */ }

/* ------------------------------------------------------------ independent rules */
const ABC = "abcdefghijklmnopqrstuvwxyz";
const sgrp = (c) => ({ c: "k", k: "k", q: "k" }[c] || c);
const rime = (w) => (w.match(/[aeiouy]+[^aeiouy]*e?$/) || [w])[0];
const rhymes = (a, b) => a !== b && (rime(a) === rime(b) || (a.length >= 3 && b.length >= 3 && a.slice(-3) === b.slice(-3)));

// syllable counter + hand table for the words it gets wrong
function sylCount(w) {
  let s = w.toLowerCase();
  let n = (s.match(/[aeiouy]+/g) || []).length;
  if (/[^aeiouy]e$/.test(s) && !/[^aeiouy]le$/.test(s)) n--;
  return Math.max(1, n);
}
const SYL_HAND = { "dinosaur": 3, "kangaroo": 3, "lollipop": 3, "macaroni": 4, "avocado": 4, "harmonica": 4, "celebration": 4, "television": 4,
  "imagination": 5, "vocabulary": 5, "personality": 5, "electricity": 5, "refrigerator": 5, "hippopotamus": 5, "crocodile": 3, "motorcycle": 4,
  "escalator": 4, "calculator": 4, "family": 3, "bicycle": 3, "animal": 3, "helicopter": 4 };
const syl = (w) => SYL_HAND[w] ?? sylCount(w);

const ownVowel = (w) => {
  let m = w.match(/([aeiou])[^aeiou]e$/); if (m) return `long ${m[1]}`;
  if (/igh|ie$/.test(w)) return "long i";
  if (/ai|ay/.test(w)) return "long a";
  if (/ee|ea/.test(w)) return "long e";
  if (/oa|oe$/.test(w)) return "long o";
  return `short ${w.match(/[aeiou]/)[0]}`;
};
const TEAM_SOUND = { ai: "a", ay: "a", ee: "e", ea: "e", oa: "o", igh: "i", oo: "oo", ou: "ow", ow: "ow", oi: "oy", oy: "oy", aw: "aw" };

const IRRP = { child: "children", mouse: "mice", foot: "feet", tooth: "teeth", man: "men", woman: "women", goose: "geese", person: "people", ox: "oxen",
  leaf: "leaves", wolf: "wolves", knife: "knives", half: "halves", shelf: "shelves", calf: "calves", loaf: "loaves", elf: "elves", life: "lives",
  sheep: "sheep", deer: "deer", fish: "fish", moose: "moose" };
const plural = (w) => IRRP[w] || (/(s|x|z|ch|sh)$/.test(w) ? w + "es" : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + "ies" : w + "s");
const isCVC = (w) => /^[^aeiou]*[aeiou][b-df-hj-np-tvz]$/.test(w) && !w.startsWith("qu");
function suffix(base, suf) {
  if (suf === "ing" && /ie$/.test(base)) return base.slice(0, -2) + "ying";
  if (/^[aeiouy]/.test(suf)) {
    if (/[^aeiou]y$/.test(base)) return suf === "ing" ? base + suf : base.slice(0, -1) + "i" + suf;
    if (/[^e]e$/.test(base)) return base.slice(0, -1) + suf;
    if (isCVC(base)) return base + base.at(-1) + suf;
    return base + suf;
  }
  if (/[^aeiou]y$/.test(base)) return base.slice(0, -1) + "i" + suf;
  return base + suf;
}
const s3 = (v) => (v === "have" ? "has" : /(s|x|z|ch|sh|o)$/.test(v) ? v + "es" : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + "ies" : v + "s");
const IRR = { go: "went", eat: "ate", sing: "sang", swim: "swam", fly: "flew", catch: "caught", do: "did", have: "had", run: "ran", teach: "taught" };
const PPT = { go: "gone", eat: "eaten", sing: "sung", swim: "swum", fly: "flown" };
const past = (v) => IRR[v] || suffix(v, "ed");
const ing = (v) => suffix(v, "ing");
const CMP = { good: ["better", "best"], bad: ["worse", "worst"] };
const LONGA = new Set(["beautiful", "colorful", "delicious", "exciting", "dangerous", "careful", "famous", "comfortable"]);
const comp = (a, sup) => CMP[a] ? CMP[a][sup ? 1 : 0] : LONGA.has(a) ? (sup ? "most " : "more ") + a : suffix(a, sup ? "est" : "er");
const lcNP = (s) => (/^(Grandpa|Grandma|Aunt|Uncle|Mr\.|Ms\.)/.test(s) ? s : s[0].toLowerCase() + s.slice(1));
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const capS = (s) => (s === "I" ? "I" : cap(s));
const poss = (o) => (o.endsWith("s") ? o + "'" : o + "'s");
function contraction(a, b) {
  if (a === "will" && b === "not") return "won't";
  if (a === "can" && b === "not") return "can't";
  if (b === "not") return a + "n't";
  return a + "'" + { am: "m", are: "re", is: "s", will: "ll", have: "ve", us: "s" }[b];
}
function pronounFor(np, mode) {
  let k;
  if (/ and (I|me)$/.test(np)) k = "w";
  else if (/^(the twins|my cousins|the kids|Mom and Dad)$/.test(np)) k = "p";
  else if (/(Grandpa|Uncle|boy|brother|Mr\.)/.test(np)) k = "m";
  else if (/(Grandma|Aunt|girl|sister|Ms\.)/.test(np)) k = "f";
  else k = "n";
  return { subj: { m: "He", f: "She", n: "It", p: "They", w: "We" }, obj: { m: "him", f: "her", n: "it", p: "them", w: "us" }, poss: { m: "his", f: "her", n: "its", p: "their" } }[mode][k];
}
const B = BANKS;
const CITIES = new Set(B.PLACES.flat().map((x) => x.toLowerCase()));
const PROPER = new Set([...B.NAMES, "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday", "January", "February", "March",
  "April", "May", "June", "July", "August", "September", "October", "November", "December", "Rex", "Biscuit", "Luna", "Pepper", "Ziggy", "Mochi", "Scout", "Waffles"]
  .map((x) => x.toLowerCase()).concat([...CITIES]));
const wordsIn = (concept) => [...concept.p, ...concept.n].map((x) => x.split("|")[0]);
function relOf(a, b) { // "syn" | "ant" | null using the concept bank
  for (const c of B.CONCEPTS) {
    const P = c.p.map((x) => x.split("|")[0]), N = c.n.map((x) => x.split("|")[0]);
    if ((P.includes(a) && P.includes(b)) || (N.includes(a) && N.includes(b))) return "syn";
    if ((P.includes(a) && N.includes(b)) || (N.includes(a) && P.includes(b))) return "ant";
  }
  return null;
}
const sentenceOfFig = (x) => (Array.isArray(x) ? x[0] : x);

/* ---------------------------------------------- per-generator solvers
   Each returns one of: { choice: label } | { pred: (label) => bool } (exactly one choice must pass)
   | { multi: (label) => bool } | { order: [labels in order] } | { sorted: true } | { text: w } | { num: v } */
const SOLVE = {
  "ee.letter": (p, d) => ({ choice: ["find-upper", "l2u", "hear"].includes(d.mode) ? d.letter.toUpperCase() : d.letter }),
  "ee.alphabet": (p, d) => {
    const i = ABC.indexOf(d.a);
    if (d.mode === "between") assert.equal(ABC.indexOf(d.b), i + 2);
    return { choice: ABC[d.mode === "before" ? i - 1 : i + 1] };
  },
  "ee.abc": () => ({ sorted: true }),
  "ee.dictionary": (p, d) => {
    if (d.mode === "first") return { choice: d.words.slice().sort((a, b) => a.localeCompare(b))[0] };
    return { pred: (x) => x.localeCompare(d.g1) > 0 && x.localeCompare(d.g2) < 0 };
  },
  "ee.sound": (p, d) => {
    if (d.pos === "middle") return { choice: d.word[1] };
    const at = (w) => (d.pos === "end" ? w.at(-1) : w[0]);
    if (d.mode === "pick") { assert.equal(at(d.word), d.letter); return { pred: (x) => sgrp(at(strip(x))) === sgrp(d.letter) }; }
    return { pred: (x) => sgrp(x) === sgrp(at(d.word)) };
  },
  "ee.rhyme": (p, d) => {
    if (d.mode === "odd") { const opts = d.opts; return { pred: (x) => opts.filter((y) => y !== strip(x)).every((y) => !rhymes(strip(x), y)) }; }
    return { pred: (x) => rhymes(strip(x), d.target) };
  },
  "ee.syllables": (p, d) => (d.mode === "count" ? { num: syl(d.word) } : { pred: (x) => syl(strip(x)) === d.target }),
  "ee.blend": (p, d) => { assert.equal(d.g.join(""), d.word); return d.mode === "count" ? { num: d.g.length } : { choice: d.word }; },
  "ee.vowel": (p, d) => (d.mode === "pick" ? { pred: (x) => ownVowel(strip(x)) === "long " + d.v } : { choice: ownVowel(d.word) }),
  "ee.silentE": (p, d) => (p.a.kind === "text" ? { text: d.base + "e" } : { choice: d.base + "e" }),
  "ee.digraph": (p, d) => {
    const k = d.pos === "begin" ? d.word.slice(0, d.word.length - d.rest.length) : d.word.slice(d.rest.length);
    assert.ok(Object.keys(B.DG[d.set].sets).includes(k));
    return { choice: k };
  },
  "ee.vowelTeam": (p, d) => {
    assert.ok(d.word.includes(d.team));
    if (d.set !== "rctrl") for (const c of p.choices) if (c !== d.team) assert.notEqual(TEAM_SOUND[c], TEAM_SOUND[d.team], "two teams with the same sound offered");
    return { choice: d.team };
  },
  "ee.wordFamily": (p, d) => (d.mode === "build" ? (assert.equal(d.onset + d.fam, d.word), { text: d.word }) : { pred: (x) => strip(x).endsWith(d.fam) }),
  "ee.sight": (p, d) => (d.mode === "spell" ? { text: d.word } : { choice: d.word }),
  "ee.spell": (p, d) => {
    if (d.mode === "type") return { text: d.word };
    if (d.mode === "pick") for (const c of p.choices) if (c !== d.word) assert.ok(!B.ALL_WORDS.includes(c) || false, `real word offered as misspelling: ${c}`);
    return { choice: d.word };
  },
  "ee.plural": (p, d) => {
    if (d.mode === "sp") return { choice: d.shown === d.base ? "singular" : "plural" };
    return p.a.kind === "text" ? { text: plural(d.base) } : { choice: plural(d.base) };
  },
  "ee.suffix": (p, d) => {
    if (d.mode === "root") { assert.equal(suffix(d.base, d.suf), d.word); return { choice: d.base }; }
    return p.a.kind === "text" ? { text: suffix(d.base, d.suf) } : { choice: suffix(d.base, d.suf) };
  },
  "ee.homophone": (p, d) => {
    const h = B.HOMOPHONES[d.i];
    for (const w of h[3]) assert.ok(B.HOMO_DEF[w.toLowerCase()], `definition for ${w}`);
    return { choice: h[2] };
  },
  "ee.compound": (p, d) => {
    const joined = B.COMPOUNDS.map((c) => c.replace("+", ""));
    assert.ok(joined.includes(d.word));
    if (d.mode === "join") return { text: d.word };
    if (d.mode === "pick") return { pred: (x) => joined.includes(strip(x)) };
    const c = B.COMPOUNDS[joined.indexOf(d.word)];
    return { choice: c.replace("+", " + ") };
  },
  "ee.synAnt": (p, d) => ({ pred: (x) => relOf(d.word, strip(x)) === d.rel }),
  "ee.affix": (p, d) => {
    const T = d.isPre ? B.PREFIXES : B.SUFFIXES;
    if (d.mode === "which") return { choice: d.isPre ? d.aff + "-" : "-" + d.aff };
    const w = d.isPre ? d.aff + d.base : suffix(d.base, d.aff);
    if (d.mode === "build") return { choice: w };
    return { choice: T[d.aff].g(d.base) };
  },
  "ee.roots": (p, d) => {
    const R = B.ROOTS.find((x) => x.r === d.root);
    if (d.mode === "word") return { pred: (x) => x.includes(d.root) && R.ex.includes(x) };
    return { choice: R.m };
  },
  "ee.multiMeaning": (p, d) => ({ choice: B.MULTI_MEANING[d.i].m[d.k] }),
  "ee.context": (p, d) => ({ choice: B.CONTEXT[d.i][2] }),
  "ee.pos": (p, d) => {
    if (d.young) return { pred: (x) => B.YOUNG_LEX[d.ask].includes(strip(x)) };
    const L = B.LEX;
    const tagOf = (w) => (w === "the" ? "art" : L.adj.includes(w) ? "adj" : [...L.vi, ...L.vt, ...L.vt2].includes(w) ? "verb" : L.adv.includes(w) ? "adv"
      : L.prep.includes(w) ? "prep" : [...L.pronS, ...L.pronO].includes(w) ? "pron" : "noun");
    for (const t of d.toks) assert.equal(tagOf(t.w), t.t, `tag of ${t.w}`);
    return p.a.kind === "multi" ? { multi: (x) => tagOf(x) === d.pos } : { pred: (x) => tagOf(x) === d.pos };
  },
  "ee.sva": (p, d) => {
    const f = d.verb === "be" ? (d.num === "I" ? "am" : d.num === "s" ? "is" : "are") : d.num === "s" ? s3(d.verb) : d.verb;
    return p.q.startsWith("Which sentence") ? { choice: `${capS(d.s)} ${f} ${d.comp}.` } : { choice: f };
  },
  "ee.tense": (p, d) => {
    const S = capS(d.s), pres = d.num === "s" ? s3(d.verb) : d.verb;
    if (d.mode === "identify") return { choice: { past: `${S} ${past(d.verb)} ${d.comp}.`, present: `${S} ${pres} ${d.comp}.`, future: `${S} will ${d.verb} ${d.comp}.` }[d.ask] };
    if (d.mode === "past" || d.mode === "irregular") return p.a.kind === "text" ? { text: past(d.verb) } : { choice: past(d.verb) };
    if (d.mode === "future") return { choice: "will " + d.verb };
    if (d.mode === "progressive") {
      const aux = d.past ? (d.num === "s" || d.num === "I" ? "was" : "were") : d.num === "I" ? "am" : d.num === "s" ? "is" : "are";
      return { choice: `${aux} ${ing(d.verb)}` };
    }
    return { choice: `${d.num === "s" ? "has" : "have"} ${PPT[d.verb]}` };
  },
  "ee.sentence": (p, d) => {
    const { s, v, s2, v2 } = d;
    if (d.mode === "runon") return { choice: `${s} ${v} ${lcNP(s2)} ${v2}.` };
    if (d.mode === "fix") return { choice: `${s} ${v}. ${s2} ${v2}.` };
    if (d.mode === "pick") return { choice: `${s} ${v}.` };
    return { choice: d.shown === "complete" ? "a complete sentence" : "a fragment" };
  },
  "ee.stype": (p, d) => {
    const t = d.text;
    const kind = t.endsWith("?") ? "question" : t.endsWith("!") ? "exclamation" : B.COMMANDS.some((c) => t === c + ".") ? "command" : "statement";
    assert.equal(kind, d.kind);
    if (d.mode === "mark") return { pred: (x) => x.includes({ statement: "( . )", question: "( ? )", exclamation: "( ! )" }[kind]) };
    return { choice: kind };
  },
  "ee.conj": (p, d) => ({ choice: (d.mode === "sub" ? B.SUB_PAIRS : B.CONJ_PAIRS)[d.i][0] }),
  "ee.pronoun": (p, d) => ({ choice: pronounFor(d.np, d.mode) }),
  "ee.adjComp": (p, d) => (p.a.kind === "text" ? { text: comp(d.adj, d.sup) } : { choice: comp(d.adj, d.sup) }),
  "ee.capital": (p, d) => {
    for (const [i, t] of d.toks.entries()) assert.equal(t.cap, i === 0 || t.w === "i" || PROPER.has(t.w), `cap rule for ${t.w}`);
    if (d.mode === "find") return { pred: (x) => d.toks.some((t, i) => t.w === x && i > 0 && t.cap) || (x === d.toks[0].w) };
    const good = d.toks.map((t) => (t.cap ? (t.w === "i" ? "I" : cap(t.w)) : t.w) + t.p).join(" ") + d.end;
    return { choice: good };
  },
  "ee.commas": (p, d) => {
    const it = d.items;
    const ok = { list: () => d.frame.replace("{L}", it.slice(0, -1).join(", ") + ", and " + it.at(-1)), date: () => `Our trip began on ${d.m} ${d.d}, ${d.y}.`,
      daydate: () => `The party is on ${d.day}, ${d.m} ${d.d}.`, address: () => `${d.name} lives in ${d.city}, ${d.state}.`, greeting: () => `Dear ${d.who},`,
      closing: () => `${d.c},`, intro: () => `${d.w}, ${d.cl}.`, compound: () => `${d.a}, ${d.c} ${d.b}${/^(Should|Do|Can)\b/.test(d.a) ? "?" : "."}`,
      direct: () => `${d.name}, ${d.cmd}.` }[d.kind]();
    return { choice: ok };
  },
  "ee.apos": (p, d) => {
    if (d.mode === "poss") return { choice: `${poss(d.owner)} ${d.thing}` };
    const [a, b, c] = B.CONTR[d.i];
    assert.equal(contraction(a, b), c);
    return { choice: d.mode === "expand" ? `${a} ${b}` : c };
  },
  "ee.quotes": (p, d) => ({ choice: d.pos === "before" ? `${d.name} ${d.verb}, "${d.text}${d.mark}"` : `"${d.text}${d.mark === "." ? "," : d.mark}" ${d.name} ${d.verb}.` }),
  "ee.passage": (p, d) => {
    const P = PASSAGES[d.i];
    assert.equal(P.b, d.band);
    assert.ok(p.q.includes(P.t));
    if (d.type === "seq") return { order: d.keep.map((j) => P.q.seq[j]) };
    const arr = P.q[d.key];
    return { choice: ["main", "purpose", "theme"].includes(d.key) ? arr[0] : arr[1] };
  },
  "ee.factOp": (p, d) => {
    if (d.mode === "multi") return { multi: (x) => B.OPINIONS.includes(x) };
    if (d.mode === "is") return { choice: B.FACTS.includes(d.s) ? "fact" : "opinion" };
    return { pred: (x) => (d.ask === "fact" ? B.FACTS : B.OPINIONS).includes(x) };
  },
  "ee.feature": (p, d) => ({ choice: B.FEATURES[d.set][d.k][d.mode === "desc" ? 1 : 0] }),
  "ee.purpose": (p, d) => ({ choice: "to " + B.PURPOSE_BANK[d.i][1] }),
  "ee.story": (p, d) => {
    if (d.mode === "term") return { choice: ["character", "setting", "problem", "solution"][d.k] };
    const [ch, pron] = B.ST_CHARS[d.ci];
    const short = ch.includes(" named ") ? ch.split(" named ")[1] : ch.replace(/ the \w+$/, "");
    return { choice: { char: short, setting: B.ST_SETS[d.si], problem: `${short} ${B.ST_PROBS[d.pi][0]}.`, solution: `${cap(pron)} ${B.ST_PROBS[d.pi][1]}.` }[d.mode] };
  },
  "ee.genre": (p, d) => ({ choice: B.GENRES[d.i][1] }),
  "ee.poem": (p, d) => {
    if (d.mode === "term") return { choice: B.POEM_TERMS[d.k][0] };
    const P = B.POEMS[d.i];
    if (d.mode === "lines") return { num: P.x.split(/[|/]/).length };
    if (d.mode === "stanzas") return { num: P.x.split("/").length };
    if (d.mode === "topic") return { choice: P.top[0] };
    return { pred: (x) => rhymes(x, d.x) };
  },
  "ee.para": (p, d) => {
    const P = B.PARAS[d.i];
    if (d.mode === "topic") return { choice: P.t };
    if (d.mode === "nobelong") return { pred: (x) => P.o.includes(x) };
    return { pred: (x) => P.d.includes(x) };
  },
  "ee.steps": (p, d) => {
    const P = B.PROCS[d.i];
    if (d.mode === "first") return { pred: (x) => strip(x) === P.s[0][0] };
    if (d.mode === "link") return { choice: d.last ? "Finally" : "First" };
    return { order: d.keep.map((j) => P.s[j][0]), stripLabels: true };
  },
  "ee.edit": (p, d) => {
    if (d.mode === "what") return { choice: { cap: "Begin the sentence with a capital letter.", end: "Add an end mark at the end.", agree: "Change the verb so it matches the subject." }[d.err] };
    return { choice: `${capS(d.s)} ${d.num === "s" ? s3(d.verb) : d.verb} ${d.comp}.` };
  },
  "ee.figurative": (p, d) => {
    if (d.mode === "animal") return { choice: B.ANIMAL_SOUNDS[d.k][2] };
    if (d.mode === "sound") return { choice: B.FIG.onomatopoeia[d.k][1] };
    if (d.mode === "idiom") return { choice: B.FIG.idiom[d.k][2] };
    if (d.mode === "name") { assert.ok(p.q.includes(sentenceOfFig(B.FIG[d.t][d.k]))); return { choice: d.t }; }
    return { pred: (x) => B.FIG[d.t].map(sentenceOfFig).includes(x) };
  },
  "ee.reference": (p, d) => {
    if (d.mode === "keyword") return { choice: B.KEYWORD_TASKS[d.k][1] };
    if (d.mode === "reliable") return { choice: B.RELIABLE[d.k][1] };
    return { choice: B.REF_TASKS[d.k][1] };
  },
};

/* ------------------------------------------------------------- shape helpers */
const textsOf = (p) => [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || []), p.prompt, p.unit].filter((x) => x != null).map(String);
function verify(s, p, level, seed) {
  const where = `${s.id} L${level} seed ${seed}`;
  assert.ok(typeof p.q === "string" && p.q.length > 0, `${where}: q`);
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every((h) => typeof h === "string" && h.length), `${where}: hints`);
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.length), `${where}: steps`);
  assert.ok(p.data && typeof p.data === "object", `${where}: data`);
  assert.ok(KINDS.has(p.a.kind), `${where}: kind ${p.a.kind}`);
  for (const t of textsOf(p)) {
    assert.ok(!BAD.test(t), `${where}: bad text ${t}`);
    assert.ok(dollarsBalanced(t), `${where}: unbalanced dollar`);
  }
  if (p.choices) {
    assert.ok(p.choices.length >= 2, `${where}: choices`);
    assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate choices ${JSON.stringify(p.choices)}`);
  }
  const sol = SOLVE[s.gen](p, p.data, s);
  const a = p.a;
  if (a.kind === "choice") {
    assert.ok(Number.isInteger(a.index) && a.index >= 0 && a.index < p.choices.length, `${where}: index`);
    const label = p.choices[a.index];
    if ("choice" in sol) {
      assert.equal(strip(label), strip(sol.choice), `${where}: wrong answer\n${p.q}`);
      assert.equal(p.choices.filter((c) => strip(c) === strip(sol.choice)).length, 1, `${where}: correct appears once`);
    } else {
      assert.ok(sol.pred, `${where}: solver kind`);
      const pass = p.choices.map((c) => sol.pred(c));
      assert.ok(pass[a.index], `${where}: marked answer fails check: ${label}\n${p.q}`);
      assert.equal(pass.filter(Boolean).length, 1, `${where}: ambiguous choices ${JSON.stringify(p.choices)}\n${p.q}`);
    }
  } else if (a.kind === "multi") {
    assert.ok(a.indices.length >= 1 && a.indices.every((i) => Number.isInteger(i) && i >= 0 && i < p.choices.length), `${where}: multi indices`);
    const want = p.choices.map((c, i) => (sol.multi(c) ? i : -1)).filter((i) => i >= 0);
    assert.deepEqual([...a.indices].sort((x, y) => x - y), want, `${where}: multi set`);
  } else if (a.kind === "order") {
    assert.equal(a.order.length, p.choices.length, `${where}: order length`);
    assert.deepEqual([...a.order].sort((x, y) => x - y), p.choices.map((_, i) => i), `${where}: order is a permutation`);
    const seq = a.order.map((i) => (sol.stripLabels ? strip(p.choices[i]) : p.choices[i]));
    if (sol.sorted) for (let i = 1; i < seq.length; i++) assert.ok(seq[i - 1].localeCompare(seq[i]) < 0, `${where}: not sorted ${seq}`);
    else assert.deepEqual(seq, sol.order, `${where}: order`);
  } else if (a.kind === "text") {
    assert.equal(a.spell, true, `${where}: spell flag`);
    assert.equal(a.accept[0], sol.text, `${where}: text answer`);
  } else {
    assert.equal(a.value, sol.num, `${where}: number`);
  }
}

/* --------------------------------------------------------------- the tests */
test("skill list is well formed and covers Pre-K to grade 5", () => {
  const ids = new Set();
  for (const s of SKILLS) {
    assert.ok(s.id.startsWith("ee-"), s.id);
    assert.ok(!ids.has(s.id), `duplicate id ${s.id}`); ids.add(s.id);
    assert.ok(GENERATORS[s.gen], `generator ${s.gen}`);
    assert.ok(s.gen.startsWith("ee."), s.gen);
    assert.ok(GRADES.includes(s.grade), `grade ${s.grade}`);
    assert.ok(CATS.has(s.category), `category ${s.category}`);
    assert.ok(s.name && s.topic, s.id);
    assert.ok(!("subject" in s));
  }
  for (const g of GRADES) assert.ok(SKILLS.filter((s) => s.grade === g).length >= 15, `grade ${g} has skills`);
  for (const id of Object.keys(GENERATORS)) assert.ok(SKILLS.some((s) => s.gen === id), `generator ${id} used`);
  assert.equal(typeof VISUALS, "object");
});

test("lessons exist for every skill", () => {
  for (const s of SKILLS) {
    const L = GENERATORS[s.gen].lesson;
    const t = typeof L === "function" ? L(s.params) : L;
    assert.ok(typeof t === "string" && t.length > 80 && !BAD.test(t), `${s.id} lesson`);
    const paras = t.split(/\n\s*\n/).filter((x) => x.trim()).length;
    assert.ok(paras >= 2 && paras <= 7, `${s.id} lesson paragraphs ${paras}`);
  }
});

test("banks: passages, poems, syllables, rhymes", () => {
  assert.ok(PASSAGES.length >= 60);
  assert.equal(new Set(PASSAGES.map((p) => p.t)).size, PASSAGES.length, "unique passage titles");
  for (const [w, n] of Object.entries(B.SYL)) assert.equal(syl(w), n, `syllables of ${w}`);
  for (const P of B.POEMS) for (const [x, y] of P.r) {
    assert.ok(rhymes(x, y), `${P.t}: ${x}/${y}`);
    const ends = P.x.split(/[|/]/).map((l) => l.toLowerCase().replace(/[^a-z' ]/g, "").trim().split(" ").at(-1));
    assert.ok(ends.includes(x) && ends.includes(y), `${P.t}: rhyme words end lines`);
  }
  for (const [fam, ws] of Object.entries(B.FAMILIES)) for (const w of ws) assert.ok(w.endsWith(fam), w);
  for (const t of PASSAGES.flatMap((p) => p.x)) assert.ok(!BAD.test(t) && dollarsBalanced(t));
});

for (const s of SKILLS) {
  test(`skill ${s.id}`, () => {
    const g = GENERATORS[s.gen];
    for (const level of LEVELS) {
      const seen = new Set();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const p = g.gen(makeRng(seed * 1009 + level), level, s.params);
        verify(s, p, level, seed);
        seen.add(p.q + "|" + (p.choices || []).join("|"));
        if (check && answerToInput && seed <= 5) assert.ok(check(answerToInput(p.a), p.a).ok, `${s.id}: check() accepts the answer`);
      }
      assert.ok(seen.size >= 3, `${s.id} L${level}: only ${seen.size} distinct problems`);
    }
  });
}

test("generators are deterministic", () => {
  for (const s of SKILLS) for (const level of LEVELS) {
    const a = GENERATORS[s.gen].gen(makeRng(4242 + level), level, s.params);
    const b = GENERATORS[s.gen].gen(makeRng(4242 + level), level, s.params);
    assert.deepEqual(a, b, `${s.id} L${level}`);
  }
});

test("difficulty changes with level", () => {
  const avg = (s, level, f) => { let t = 0; for (let seed = 1; seed <= 60; seed++) t += f(GENERATORS[s.gen].gen(makeRng(seed), level, s.params)); return t / 60; };
  const opts = (p) => (p.choices ? p.choices.length : 0) + (p.a.kind === "text" ? 6 : 0) + p.q.length / 400;
  let changed = 0;
  for (const s of SKILLS) if (avg(s, 5, opts) !== avg(s, 1, opts) || JSON.stringify(GENERATORS[s.gen].gen(makeRng(9), 1, s.params)) !== JSON.stringify(GENERATORS[s.gen].gen(makeRng(9), 5, s.params))) changed++;
  assert.ok(changed >= SKILLS.length * 0.9, `levels change problems in ${changed}/${SKILLS.length} skills`);
});
