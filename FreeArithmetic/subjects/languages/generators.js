// FreeArithmetic Languages: generic generators shared by every language ("lang." prefix).
// Each generator reads its language object from LANGS[params.lang] (see the per-language files).
import { L, say, choose, topicPool, compatible, commonPart, acceptList, strip, TOPICS, topicIntro, cap } from "./common.js";
import { LANG as es } from "./spanish.js";
import { LANG as fr } from "./french.js";
import { LANG as de } from "./german.js";
import { LANG as it } from "./italian.js";
import { LANG as pt } from "./portuguese.js";
import { LANG as ja } from "./japanese.js";
import { LANG as zh } from "./chinese.js";
import { LANG as la } from "./latin.js";
import { LANG as en } from "./esl.js";
import { LANG as ko } from "./korean.js";
import { LANG as ar } from "./arabic.js";
import { LANG as hi } from "./hindi.js";
import { LANG as ru } from "./russian.js";

export const LANGS = { es, fr, de, it, pt, ja, zh, la, en, ko, ar, hi, ru };

/* ------------------------------------------------------------ shared bits */
const lab = (Lg, e, level) => (Lg.label ? Lg.label(e, level) : e.w);
const sayE = (Lg, e) => say(Lg.tag, Lg.sayText ? Lg.sayText(e) : e.w);
const first = (Lg, e) => (Lg.firstHint ? Lg.firstHint(e) : `It starts with **${e.w.replace(/^[¿¡]/, "").charAt(0)}**.`);
const accE = (Lg, e) => (Lg.accept ? Lg.accept(e) : acceptList([e.w, ...e.alts]));
const textAns = (accept, display) => ({ kind: "text", accept, spell: true, display });
const aOrAn = (s) => (/^[aeiou]/i.test(s) ? "an" : "a");
const OBJ_SHAPES = ["apple", "star", "ball", "heart", "fish", "car"];
const LISTEN_Q = (Lg, text) => `${say(Lg.tag, text)}\n\nWhat did you hear?`;
const LISTEN_HINT = "Press the speaker button and listen carefully. You can play it as many times as you like.";

function vocabLesson(Lg, topics) {
  const pool = topicPool(Lg, topics);
  const ts = topics && topics.length ? topics : [...new Set(pool.map((e) => e.topic))].slice(0, 3);
  const head = `# ${Lg.name}: ${ts.map((t) => TOPICS[t]).join(", ")}`;
  const intro = ts.map(topicIntro).filter(Boolean).slice(0, 2).join(" ");
  const sample = pool.slice(0, 7).map((e) => `**${lab(Lg, e, 1)}** ${sayE(Lg, e)} = ${e.en}${e.emoji ? " " + e.emoji : ""}`).join("\n");
  const tip = (Lg.topicTip && Lg.topicTip(ts[0])) || Lg.tips[0];
  return `${head}\n\n${intro}\n\n${sample}\n\n${tip}\n\nPress each speaker button and copy the sound out loud. Saying words aloud helps you remember them much better than reading silently.`;
}

/* ================================================================ GENERATORS */
const G = {};

// Picture -> word, listen -> picture, listen -> word (Pre-K to Grade 2 and ESL).
G["lang.picture"] = {
  lesson: (p) => vocabLesson(LANGS[p.lang], p.topics),
  gen(r, level, p) {
    const Lg = LANGS[p.lang];
    const pool = topicPool(Lg, p.topics).filter((e) => e.emoji);
    const n = Math.min(pool.length, L(level, [2, 3, 4, 4, 4]));
    const mode = level <= 3 ? "pic" : level === 4 ? "listenPic" : "listenWord";
    const target = r.pick(level <= 2 ? commonPart(pool, 0.7) : pool);
    const others = pool.filter((e) => compatible(e, target));
    const labelOf = mode === "listenPic" ? (e) => e.emoji : (e) => lab(Lg, e, 1);
    const { opts, index, labels } = choose(r, target, others, n, labelOf);
    let q, hints;
    if (mode === "pic") {
      q = `[[img:${target.emoji}]]\n\n${Lg.isEnglish ? "Which word matches the picture?" : `Which ${Lg.name} word matches the picture?`}`;
      hints = Lg.isEnglish
        ? ["Look at the picture. What is it? Say each word out loud.", first(Lg, target)]
        : [`The picture shows ${Lg.isEnglish ? "this" : `*${target.en}*`}. Say each choice out loud.`, first(Lg, target)];
    } else {
      q = LISTEN_Q(Lg, Lg.sayText ? Lg.sayText(target) : target.w);
      hints = [LISTEN_HINT, mode === "listenPic" ? "Say the word you heard to yourself, then think what it means." : first(Lg, target)];
    }
    const steps = [
      mode === "pic" ? `The picture shows ${target.emoji}.` : `The speaker said **${lab(Lg, target, 1)}**.`,
      Lg.isEnglish ? `${target.emoji} is **${target.w}** ${sayE(Lg, target)}.` : `**${lab(Lg, target, 1)}** ${sayE(Lg, target)} means *${target.en}* ${target.emoji}.`,
      `Answer: ${labels[index]}`,
    ];
    return { q, a: { kind: "choice", index }, choices: labels, hints, steps, keypad: "choice",
      data: { lang: p.lang, gen: "picture", mode, id: target.id, opts: opts.map((o) => o.id) } };
  },
};

// Word <-> meaning, listening, and typing the word (all grades).
G["lang.vocab"] = {
  lesson: (p) => vocabLesson(LANGS[p.lang], p.topics),
  gen(r, level, p) {
    const Lg = LANGS[p.lang];
    const pool = topicPool(Lg, p.topics);
    let mode, n;
    if (p.mode === "listen") { mode = "listen"; n = L(level, [3, 4, 4, 5, 6]); }
    else {
      mode = L(level, ["w2m", "w2m", r.pick(["m2w", "listen"]), r.pick(["m2w", "listen", "w2m"]), "type"]);
      n = L(level, [3, 4, 4, 5, 5]);
    }
    // Languages in a non-Latin script are never typed: level 5 reads the script instead.
    if (mode === "type" && Lg.noType) mode = "m2w";
    const cands = level <= 2 ? commonPart(pool) : pool;
    const e = r.pick(cands);
    const sayT = Lg.sayText ? Lg.sayText(e) : e.w;
    const word = lab(Lg, e, level);
    const note = Lg.wordNote ? Lg.wordNote(e) : "";
    const steps = [`**${lab(Lg, e, 1)}** ${sayE(Lg, e)} means *${e.en}*.`];
    if (note) steps.push(note);
    const data = { lang: p.lang, gen: "vocab", mode, id: e.id };
    if (mode === "type") {
      const accept = accE(Lg, e);
      steps.push(`Answer: **${e.w}**`);
      return { q: `Type the ${Lg.name} for **${e.en}**.${Lg.typeNote ? " " + Lg.typeNote : ""}`, a: textAns(accept, e.w), keypad: "text",
        hints: [`Topic: ${TOPICS[e.topic]}.`, first(Lg, e), Lg.lenHint ? Lg.lenHint(e) : `It has ${strip(e.w).replace(/[^\p{L}]/gu, "").length} letters.`], steps, data };
    }
    const others = pool.filter((x) => compatible(x, e));
    const labelOf = mode === "w2m" ? (x) => x.en : (x) => lab(Lg, x, level);
    const { opts, index, labels } = choose(r, e, others, n, labelOf);
    data.opts = opts.map((o) => o.id);
    steps.push(`Answer: ${labels[index]}`);
    const q = mode === "w2m" ? `What does **${word}** mean? ${say(Lg.tag, sayT)}`
      : mode === "m2w" ? `How do you say **${e.en}** in ${Lg.name}?` : LISTEN_Q(Lg, sayT);
    const hints = mode === "w2m"
      ? [`Topic: ${TOPICS[e.topic]}.`, "Cross out the meanings you are sure are wrong, then look at what is left.", `Press the speaker and listen: does it sound like an English word you know?`]
      : mode === "m2w" ? [`Topic: ${TOPICS[e.topic]}.`, first(Lg, e)] : [LISTEN_HINT, first(Lg, e)];
    return { q, a: { kind: "choice", index }, choices: labels, hints, steps, keypad: "choice", data };
  },
};

// Match pairs: select all correctly matched word = meaning pairs.
G["lang.match"] = {
  lesson: (p) => vocabLesson(LANGS[p.lang], p.topics) + "\n\nIn a matching task, check each pair on its own. Some pairs are right and some are mixed up: choose every pair that is right.",
  gen(r, level, p) {
    const Lg = LANGS[p.lang];
    const pool = r.shuffle(topicPool(Lg, p.topics).slice());
    const k = L(level, [4, 4, 5, 5, 6]);
    const items = [];
    for (const e of pool) { if (items.every((x) => compatible(x, e))) items.push(e); if (items.length >= k) break; }
    const nRight = r.int(2, items.length - 2);
    const right = items.slice(0, nRight), wrong = items.slice(nRight);
    const pairs = [...right.map((e) => [e, e]), ...wrong.map((e, i) => [e, wrong[(i + 1) % wrong.length]])];
    r.shuffle(pairs);
    const choices = pairs.map(([w, g]) => `${lab(Lg, w, level)} = ${g.en}`);
    const indices = pairs.map((pr, i) => (pr[0] === pr[1] ? i : -1)).filter((i) => i >= 0);
    return {
      q: "Select **all** the pairs that are matched correctly.", a: { kind: "multi", indices }, choices, keypad: "choice",
      hints: ["Check each pair by itself: does the word really mean that?", `${indices.length} of the ${pairs.length} pairs are correct.`],
      steps: [...pairs.map(([w, g]) => (w === g ? `✔ **${lab(Lg, w, 1)}** ${sayE(Lg, w)} does mean *${w.en}*.` : `✘ **${lab(Lg, w, 1)}** means *${w.en}*, not *${g.en}*.`)),
        `Correct pairs: ${indices.map((i) => choices[i]).join("; ")}`],
      data: { lang: p.lang, gen: "match", pairs: pairs.map(([w, g]) => [w.id, g.id]) },
    };
  },
};

// Numbers: count pictures, numeral <-> word, listening, typing.
G["lang.numbers"] = {
  lesson: (p) => LANGS[p.lang].numLesson(p.max || 10),
  gen(r, level, p) {
    const Lg = LANGS[p.lang];
    const max = p.max || 10, min = p.min ?? 1;
    const W = (n) => Lg.num(n);
    let n, mode, hi, lo;
    if (p.pic) {
      hi = Math.min(max, L(level, [5, max, max, max, max])); lo = 1;
      mode = L(level, ["count", "count", "count", "listen", "n2w"]);
    } else {
      hi = Math.max(min + 6, Math.round(max * L(level, [0.25, 0.45, 0.65, 0.85, 1])));
      hi = Math.min(max, hi); lo = level >= 3 ? Math.max(min, Math.round(hi * 0.35)) : min;
      mode = L(level, ["n2w", "w2n", "listen", "n2w", "type"]);
    }
    if (mode === "type" && Lg.noType) mode = "listen";
    n = r.int(lo, hi);
    const w = W(n);
    const near = [];
    for (const d of [1, -1, 2, -2, 10, -10, 3, 20, -20, 5]) { const x = n + d; if (x >= Math.max(0, min) && x <= max && x !== n) near.push(x); }
    if (n >= 13 && n <= 99) { const sw = (n % 10) * 10 + Math.floor(n / 10); if (sw !== n && sw >= min && sw <= max && n % 10) near.push(sw); }
    if (Lg.numConfuse) for (const x of Lg.numConfuse(n)) if (x >= min && x <= max && x !== n) near.push(x);
    const steps = [`${n} in ${Lg.name} is **${w.w}** ${say(Lg.tag, w.say)}.`];
    if (Lg.numExplain) { const ex = Lg.numExplain(n); if (ex) steps.push(ex); }
    const data = { lang: p.lang, gen: "numbers", n, mode };
    if (mode === "count" || mode === "n2w") {
      const nOpt = p.pic ? L(level, [2, 3, 4, 4, 4]) : L(level, [3, 4, 4, 5, 5]);
      const { opts, index, labels } = choose(r, n, near, nOpt, (x) => W(x).w);
      data.opts = opts;
      steps.push(`Answer: ${labels[index]}`);
      if (mode === "count") {
        const shape = r.pick(OBJ_SHAPES);
        return { q: `How many are there? Choose the ${Lg.name} number word.`, visual: { type: "objects", groups: [{ n, shape }] },
          a: { kind: "choice", index }, choices: labels, keypad: "choice", data,
          hints: ["Count the pictures one by one, touching each one once.", `There are ${n}. Which word means ${n}?`], steps: [`Count: there are ${n}.`, ...steps] };
      }
      return { q: `How do you write **${n}** in ${Lg.name}?`, a: { kind: "choice", index }, choices: labels, keypad: "choice", data,
        hints: [Lg.numHint ? Lg.numHint(n) : `Break ${n} into tens and ones.`, `Say the choices out loud and listen for each part of ${n}.`], steps };
    }
    if (mode === "w2n") {
      return { q: `What number is **${w.w}**? ${say(Lg.tag, w.say)}`, a: { kind: "num", value: n }, keypad: "num", data,
        hints: [Lg.numHint ? Lg.numHint(n) : "Find the tens word first, then the ones.", "Write the number with digits."], steps };
    }
    if (mode === "listen") {
      if (p.pic) {
        const { opts, index, labels } = choose(r, n, near, 4, (x) => String(x));
        data.opts = opts;
        return { q: LISTEN_Q(Lg, w.say), a: { kind: "choice", index }, choices: labels, keypad: "choice", data,
          hints: [LISTEN_HINT, `Count in ${Lg.name} from 1 until you reach the word you heard.`], steps: [...steps, `Answer: ${n}`] };
      }
      return { q: `${say(Lg.tag, w.say)}\n\nWhat did you hear? Write the number with digits.`, a: { kind: "num", value: n }, keypad: "num", data,
        hints: [LISTEN_HINT, "Listen for the tens part first, then the ones part."], steps };
    }
    return { q: `Write **${n}** as a ${Lg.name} word.${Lg.typeNote ? " " + Lg.typeNote : ""}`, a: textAns(Lg.numAccept(n), w.w), keypad: "text", data,
      hints: [Lg.numHint ? Lg.numHint(n) : `Break ${n} into tens and ones.`, `It starts with **${strip(w.w).charAt(0)}**.`], steps: [...steps, `Answer: ${w.w}`] };
  },
};

// Gender and articles.
G["lang.gender"] = {
  lesson: (p) => LANGS[p.lang].genderLesson,
  gen(r, level, p) {
    const Lg = LANGS[p.lang];
    const pool = topicPool(Lg, p.topics).filter((e) => Lg.isNoun(e));
    const mode = L(level, Lg.genderModes);
    const cands = level <= 1 ? commonPart(pool) : pool;
    if (mode === "which") {
      const gs = Lg.genders;
      const target = r.pick(cands);
      const g = Lg.gOf(target);
      const others = pool.filter((x) => Lg.gOf(x) !== g && compatible(x, target));
      const { opts, index, labels } = choose(r, target, others, L(level, [3, 3, 4, 4, 4]), (x) => x.w);
      return { q: `Which of these nouns is **${Lg.gName[g]}**?`, a: { kind: "choice", index }, choices: labels, keypad: "choice",
        hints: [Lg.genderHint, "Say each noun with its article in your head."],
        steps: [...opts.map((x) => `${Lg.np(x, "def")} ${sayE(Lg, x)} (${x.en}) is ${Lg.gName[Lg.gOf(x)]}.`), `Answer: ${labels[index]}`],
        data: { lang: p.lang, gen: "gender", mode, g, id: target.id, opts: opts.map((o) => o.id), gs } };
    }
    const e = r.pick(cands.filter((x) => mode !== "defpl" || Lg.pluralOf(x)));
    const art = Lg.art(e, mode);
    const set = Lg.artSet(e, mode, level);
    const { index, labels } = choose(r, art, set.filter((a) => a !== art), set.length, (x) => x);
    const noun = mode === "defpl" ? Lg.pluralOf(e) : e.w;
    const what = { def: "definite article (*the*)", indef: "indefinite article (*a / an*)", defpl: "plural article (*the*)" }[mode];
    return { q: `Choose the ${what} for **${noun}** (${e.en}${mode === "defpl" ? ", plural" : ""}).`, a: { kind: "choice", index }, choices: labels, keypad: "choice",
      hints: [Lg.genderHint, Lg.gTip(e)],
      steps: [`**${e.w}** is ${Lg.gName[Lg.gOf(e)]}${Lg.isPluralOnly && Lg.isPluralOnly(e) ? " and plural" : ""}. ${Lg.gTip(e)}`,
        `So we say **${Lg.np(e, mode)}** ${say(Lg.tag, Lg.np(e, mode))}.`, `Answer: ${art}`],
      data: { lang: p.lang, gen: "gender", mode, id: e.id, art, opts: labels } };
  },
};

// Plurals of nouns.
G["lang.plural"] = {
  lesson: (p) => LANGS[p.lang].pluralLesson,
  gen(r, level, p) {
    const Lg = LANGS[p.lang];
    const pool = topicPool(Lg, p.topics).filter((e) => Lg.isNoun(e) && Lg.pluralOf(e) && !(Lg.isPluralOnly && Lg.isPluralOnly(e)));
    const e = r.pick(level <= 2 ? commonPart(pool) : pool);
    const pl = Lg.pluralOf(e);
    const steps = [Lg.pluralWhy(e), `So the plural is **${Lg.np(e, "defpl")}** ${say(Lg.tag, Lg.np(e, "defpl"))}.`];
    const q = `What is the plural of **${Lg.np(e, "def")}** (${e.en})?`;
    const data = { lang: p.lang, gen: "plural", id: e.id, pl };
    if (level >= 4) {
      return { q: q + " Type the plural noun.", a: textAns(acceptList([pl, Lg.np(e, "defpl")]), pl), keypad: "text", data,
        hints: [Lg.pluralHint, Lg.pluralWhy(e).split(".")[0] + "."], steps: [...steps, `Answer: ${pl}`] };
    }
    const wrongs = Lg.pluralWrong(e).filter((x) => x !== pl);
    const { opts, index, labels } = choose(r, pl, wrongs, L(level, [3, 3, 4]), (x) => x);
    data.opts = opts;
    return { q, a: { kind: "choice", index }, choices: labels, keypad: "choice", data, hints: [Lg.pluralHint, "Look at the last letters of the word."], steps: [...steps, `Answer: ${pl}`] };
  },
};

// Adjective agreement.
G["lang.adj"] = {
  lesson: (p) => LANGS[p.lang].adjLesson,
  gen(r, level, p) {
    const Lg = LANGS[p.lang];
    const adjs = level <= 2 ? Lg.adjs.slice(0, Math.ceil(Lg.adjs.length * 0.6)) : Lg.adjs;
    const adj = r.pick(adjs);
    const nouns = Lg.adjNouns.filter((nn) => adj.kind === "any" || nn.kind === adj.kind || nn.kind === "both");
    const noun = r.pick(nouns);
    const plural = level === 1 ? false : level >= 5 ? r.chance(0.7) : r.chance(0.5);
    const form = Lg.agree(adj, noun.g, plural);
    const { pre, full } = Lg.adjSentence(noun, adj, plural, form);
    const steps = [`**${noun.w}** (${noun.en}) is ${Lg.gName[noun.g]}${plural ? ", and here it is plural" : " and singular"}.`,
      Lg.agreeWhy(adj, noun.g, plural), `${full} ${say(Lg.tag, full)}`];
    const data = { lang: p.lang, gen: "adj", adj: adj.base, noun: noun.w, g: noun.g, plural };
    const q = `Complete with the correct form of **${adj.base}** (${adj.en}):\n\n${pre} [[blank]].`;
    if (level >= 4) {
      return { q, a: textAns(acceptList([form]), form), keypad: "text", data, hints: [Lg.adjHint, `The noun is ${Lg.gName[noun.g]} ${plural ? "plural" : "singular"}.`], steps: [...steps, `Answer: ${form}`] };
    }
    const all = Lg.adjForms(adj);
    const pool = level === 1 ? [Lg.agree(adj, "m", false), Lg.agree(adj, "f", false)] : all;
    const { opts, index, labels } = choose(r, form, pool.filter((x) => x !== form), level === 1 ? 2 : 4, (x) => x);
    data.opts = opts;
    if (labels.length < 2) {
      // Invariable adjective at level 1: fall back to typing it.
      return { q, a: textAns(acceptList([form]), form), keypad: "text", data, hints: [Lg.adjHint, `The noun is ${Lg.gName[noun.g]} ${plural ? "plural" : "singular"}.`], steps: [...steps, `Answer: ${form}`] };
    }
    return { q, a: { kind: "choice", index }, choices: labels, keypad: "choice", data, hints: [Lg.adjHint, `The noun is ${Lg.gName[noun.g]} ${plural ? "plural" : "singular"}.`], steps: [...steps, `Answer: ${form}`] };
  },
};

// Verb conjugation (generated tables; regular rules + irregular tables in each language file).
G["lang.conj"] = {
  lesson: (p) => LANGS[p.lang].conjLesson(p),
  gen(r, level, p) {
    const Lg = LANGS[p.lang];
    const verbs = Lg.verbPool(p.set, p.tense, level);
    const v = r.pick(verbs);
    const pi = r.pick(Lg.personPool(level, p.tense));
    const pron = Lg.pronoun(r, pi, v, p.tense);
    const form = Lg.conj(v, p.tense, pi, pron);
    const accept = Lg.conjAccept(v, p.tense, pi, pron);
    const q = Lg.conjPrompt(v, p.tense, pron);
    const steps = [...Lg.conjSteps(v, p.tense, pi, pron), `Answer: **${form}**`];
    const data = { lang: p.lang, gen: "conj", inf: v.inf, tense: p.tense, p: pi, pron, reg: Lg.isRegular(v, p.tense) };
    const hints = [Lg.conjHint(v, p.tense), ...(Lg.conjHint2 ? [Lg.conjHint2(v, p.tense, pi)] : [])];
    if (level <= 2) {
      const wrong = Lg.conjDistract(v, p.tense, pi, pron).filter((x) => x !== form);
      const { opts, index, labels } = choose(r, form, wrong, level === 1 ? 3 : 4, (x) => x);
      data.opts = opts;
      return { q, a: { kind: "choice", index }, choices: labels, keypad: "choice", hints, steps, data };
    }
    return { q: q + (Lg.conjTypeNote ? `\n\n${Lg.conjTypeNote}` : ""), a: textAns(accept, form), keypad: "text", hints, steps, data };
  },
};

// Fill in the blank from hand-written item banks (ser/estar, por/para, particles, ...).
G["lang.cloze"] = {
  lesson: (p) => LANGS[p.lang].cloze[p.bank].lesson,
  gen(r, level, p) {
    const Lg = LANGS[p.lang];
    const B = Lg.cloze[p.bank];
    const items = B.items;
    const lim = level <= 2 ? Math.max(4, Math.ceil(items.length * 0.6)) : items.length;
    const i = r.int(0, lim - 1);
    // An item may carry a 6th element: other answers that are also correct when typed (e.g. 只 for fish).
    const [s, a, w, en, why, alt] = items[i];
    const filled = s.replace("___", a);
    // B.showEn: the English is needed to make the blank unambiguous (e.g. 吗 vs 吧), so show it at every level.
    const showEn = (level <= 3 || B.showEn) && en;
    const q = `${B.prompt || "Choose the word that completes the sentence."}\n\n${s.replace("___", "[[blank]]")}${showEn ? `\n\n*${en}*` : ""}`;
    const steps = [why, `${filled} ${say(Lg.tag, Lg.sayClean ? Lg.sayClean(filled) : filled)}`, `Answer: **${a}**`];
    const data = { lang: p.lang, gen: "cloze", bank: p.bank, i };
    if (level === 5 && B.type !== false && !/\s/.test(a)) {
      return { q, a: textAns(acceptList([a, ...(alt || [])]), a), keypad: "text", hints: [B.hint, `It starts with **${a.charAt(0)}**.`], steps, data };
    }
    const n = L(level, [2, 3, 4, 4, 4]);
    const { opts, index, labels } = choose(r, a, w, n, (x) => x);
    data.opts = opts;
    return { q, a: { kind: "choice", index }, choices: labels, keypad: "choice", hints: [B.hint, B.hint2 || (en && !showEn ? `The sentence means: *${en}*` : "Try each option in the blank and read the whole sentence aloud.")], steps, data };
  },
};

// Sentence building: put word tiles in order.
// An item may list other correct word orders as a third element: ["Hoy hace calor.", "It is hot today.", ["Hace calor hoy."]].
// Each alternative must use exactly the same tiles; it is accepted as a tile-text sequence (engine/check.js).
function orderAnswer(order, toks, altTexts, Lg) {
  const a = { kind: "order", order };
  const key = (arr) => arr.map((x) => x.toLowerCase().replace(/[.!?。！？]+$/, "")).sort().join("|");
  const alts = (altTexts || []).map((x) => Lg.tokens(x)).filter((ts) => ts.length === toks.length && key(ts) === key(toks));
  if (alts.length) a.alts = alts;
  return a;
}
G["lang.order"] = {
  lesson: (p) => LANGS[p.lang].orderLesson,
  gen(r, level, p) {
    const Lg = LANGS[p.lang];
    const items = Lg.sentences[p.set];
    const len = (it) => Lg.tokens(it[0]).length;
    const max = L(level, [4, 5, 6, 8, 99]), min = L(level, [3, 4, 4, 5, 6]);
    let idx = items.map((it, i) => i).filter((i) => len(items[i]) <= max && len(items[i]) >= min);
    if (idx.length < 3) idx = items.map((it, i) => i).filter((i) => len(items[i]) <= max);
    if (idx.length < 3) idx = items.map((it, i) => i);
    const i = r.pick(idx);
    const [t, en, altTexts] = items[i];
    const toks = Lg.tokens(t);
    let perm = toks.map((x, k) => k);
    for (let tries = 0; tries < 12 && perm.every((x, k) => x === k); tries++) r.shuffle(perm);
    const choices = perm.map((k) => toks[k]);
    const order = toks.map((tok, k) => perm.indexOf(k));
    return {
      q: Lg.isEnglish ? `Put the words in order to make a sentence.\n\nPicture clue: ${en}` : `Put the words in order to say:\n\n*"${en}"*`, a: orderAnswer(order, toks, altTexts, Lg), choices, keypad: "choice",
      hints: [Lg.orderTip, `The sentence starts with **${toks[0]}**.`, `It begins: ${toks.slice(0, Math.ceil(toks.length / 2)).join(" ")} ...`],
      steps: [`${t} ${say(Lg.tag, Lg.sayClean ? Lg.sayClean(t) : t)}`, `*${en}*`, `Answer: ${toks.join(" ")}`],
      data: { lang: p.lang, gen: "order", set: p.set, i, perm },
    };
  },
};

// Reading comprehension: original dialogues and passages, questions in English.
G["lang.reading"] = {
  lesson: (p) => LANGS[p.lang].readingLesson,
  gen(r, level, p) {
    const Lg = LANGS[p.lang];
    const R = Lg.readings[p.set];
    const lim = level <= 2 ? Math.max(2, Math.ceil(R.length / 2)) : R.length;
    const pi = r.int(0, lim - 1);
    const P = R[pi];
    const qi = r.int(0, P.qs.length - 1);
    const [qq, a, w, why] = P.qs[qi];
    const { opts, index, labels } = choose(r, a, w, L(level, [3, 3, 4, 4, 4]), (x) => x);
    const text = P.text.map((ln) => `> ${ln}`).join("\n");
    return {
      q: `# ${P.title}\n\n${text}\n\n**${qq}**`, a: { kind: "choice", index }, choices: labels, keypad: "choice",
      hints: ["Read the question first, then look for the part of the text that answers it.", why.split(".")[0] + "."],
      steps: [why, `Answer: ${a}`],
      data: { lang: p.lang, gen: "reading", set: p.set, pi, qi, opts },
    };
  },
};

// Translation of whole sentences (choice; near-miss distractors test the grammar).
G["lang.translate"] = {
  lesson: (p) => LANGS[p.lang].translateLesson,
  gen(r, level, p) {
    const Lg = LANGS[p.lang];
    const T = Lg.trans;
    const i = r.int(0, (level <= 2 ? Math.ceil(T.length * 0.6) : T.length) - 1);
    const [t, enS, wt, we, why] = T[i];
    const dir = level <= 2 ? "t2e" : level === 3 ? r.pick(["t2e", "e2t"]) : "e2t";
    const others = T.filter((x, k) => k !== i);
    const n = L(level, [3, 3, 4, 4, 4]);
    let pool = dir === "t2e" ? [...we] : [...wt];
    if (level >= 3) pool = pool.concat(r.sample(others, 1).map((x) => (dir === "t2e" ? x[1] : x[0])));
    const correct = dir === "t2e" ? enS : t;
    const { opts, index, labels } = choose(r, correct, pool, n, (x) => x);
    const q = dir === "t2e" ? `What does this sentence mean?\n\n**${t}** ${say(Lg.tag, Lg.sayClean ? Lg.sayClean(t) : t)}` : `Choose the best ${Lg.name} translation:\n\n*"${enS}"*`;
    return { q, a: { kind: "choice", index }, choices: labels, keypad: "choice",
      hints: ["Translate meaning, not word by word. Check who does what, and when.", why],
      steps: [why, `${t} ${say(Lg.tag, Lg.sayClean ? Lg.sayClean(t) : t)} = *${enS}*`, `Answer: ${correct}`],
      data: { lang: p.lang, gen: "translate", i, dir, opts } };
  },
};

// Question banks: idioms, culture, derivatives, classroom instructions...
G["lang.facts"] = {
  lesson: (p) => LANGS[p.lang].facts[p.bank].lesson,
  gen(r, level, p) {
    const Lg = LANGS[p.lang];
    const F = Lg.facts[p.bank];
    const lim = level <= 2 ? Math.max(4, Math.ceil(F.items.length * 0.6)) : F.items.length;
    const i = r.int(0, lim - 1);
    const [qq, a, w, expl] = F.items[i];
    const { opts, index, labels } = choose(r, a, w, L(level, [3, 4, 4, 4, 4]), (x) => x);
    return { q: qq, a: { kind: "choice", index }, choices: labels, keypad: "choice",
      hints: [F.hint || "Think about what you already know, and cross out answers that cannot be right.", expl.split(".")[0] + "."],
      steps: [expl, `Answer: ${a}`], data: { lang: p.lang, gen: "facts", bank: p.bank, i, opts } };
  },
};

// Telling time.
G["lang.time"] = {
  lesson: (p) => LANGS[p.lang].timeLesson,
  gen(r, level, p) {
    const Lg = LANGS[p.lang];
    const mins = L(level, [[0], [0, 30, 15, 45], [0, 5, 10, 15, 20, 25, 30], [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55], [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]]);
    const h = r.int(1, 12), m = r.pick(mins);
    const mode = level === 5 ? "listen" : "read";
    const key = (t) => `${t[0]}:${String(t[1]).padStart(2, "0")}`;
    const cand = [];
    for (const dh of [0, 1, -1, 2]) for (const mm of mins.length > 1 ? mins : [0]) {
      const hh = ((h - 1 + dh + 12) % 12) + 1;
      if (!(hh === h && mm === m)) cand.push([hh, mm]);
    }
    if (mins.length === 1) for (let hh = 1; hh <= 12; hh++) if (hh !== h) cand.push([hh, 0]);
    const correct = [h, m];
    const phrase = Lg.timePhrase(h, m);
    const steps = [...Lg.timeSteps(h, m), `${phrase} ${say(Lg.tag, Lg.sayClean ? Lg.sayClean(phrase) : phrase)}`];
    if (mode === "listen") {
      const { opts, index, labels } = choose(r, correct, cand, 4, key);
      return { q: LISTEN_Q(Lg, Lg.sayClean ? Lg.sayClean(phrase) : phrase), a: { kind: "choice", index }, choices: labels, keypad: "choice",
        hints: [LISTEN_HINT, "Listen for the hour first, then the minutes part."], steps: [...steps, `Answer: ${key(correct)}`],
        data: { lang: p.lang, gen: "time", h, m, mode, opts } };
    }
    const { opts, index, labels } = choose(r, correct, cand, L(level, [3, 4, 4, 4, 4]), (t) => Lg.timePhrase(t[0], t[1]));
    return { q: `What time is it? Choose the ${Lg.name} sentence.`, visual: { type: "clock", h, m }, a: { kind: "choice", index }, choices: labels, keypad: "choice",
      hints: [Lg.timeHint, `The clock shows ${key(correct)}.`], steps: [`The clock shows ${key(correct)}.`, ...steps],
      data: { lang: p.lang, gen: "time", h, m, mode, opts } };
  },
};

// Character / letter / word charts (alphabets, syllables, digits, number words, radicals).
// Lg.tables[name] = { unit, say, hint, lesson, items: [[script, romanisation, meaning?, sayText?]],
//   modes: per-level mode (or array to pick from), q?: { mode: (item, level) => markup }, stepOf?: (item) => markup }
// Modes: s2r script -> romanisation, r2s romanisation -> script, s2m script -> meaning, m2s meaning -> script,
//        listen (hear it, choose the meaning), listen2r (hear it, choose the romanisation).
const TABLE_MODES = ["s2r", "s2r", "r2s", ["s2r", "r2s"], "r2s"];
G["lang.table"] = {
  lesson: (p) => LANGS[p.lang].tables[p.table].lesson,
  gen(r, level, p) {
    const Lg = LANGS[p.lang], T = Lg.tables[p.table], items = T.items;
    const W = Lg.wrap || ((s) => s);
    const lim = level <= 2 ? Math.max(4, Math.ceil(items.length * 0.6)) : items.length;
    const i = r.int(0, lim - 1), it = items[i];
    let mode = L(level, T.modes || TABLE_MODES);
    if (Array.isArray(mode)) mode = r.pick(mode);
    const [S, R, M] = it;
    const sayT = it[3] || S;
    const scriptLab = (x) => (mode === "m2s" && level <= 2 && x[1] ? `${W(x[0])} (${x[1]})` : W(x[0]));
    const labelOf = { s2r: (x) => x[1], listen2r: (x) => x[1], r2s: scriptLab, m2s: scriptLab, s2m: (x) => x[2], listen: (x) => x[2] }[mode];
    const poolIdx = [];
    for (let k = 0; k < lim; k++) if (k !== i) poolIdx.push(k);
    const n = Math.min(lim, L(level, [3, 4, 4, 5, 5]));
    const { opts, index, labels } = choose(r, i, poolIdx, n, (k) => labelOf(items[k]));
    const unit = T.unit || "character";
    const btn = T.say ? " " + say(Lg.tag, sayT) : "";
    const custom = T.q && T.q[mode];
    let q;
    if (custom) q = custom(it, level) + (mode === "s2r" || mode === "s2m" ? btn : "");
    else if (mode === "s2r") q = `How do you read this ${unit}?

**${W(S)}**${btn}`;
    else if (mode === "r2s") q = `Which ${unit} is read **${R}**?`;
    else if (mode === "s2m") q = `What does **${W(S)}**${level <= 3 && R ? ` (${R})` : ""} mean?${btn}`;
    else if (mode === "m2s") q = `Which ${unit} means **${M}**?`;
    else q = LISTEN_Q(Lg, sayT);
    const hint2 = mode === "listen" || mode === "listen2r" ? LISTEN_HINT
      : (mode === "s2m" || mode === "m2s") && R ? `It is read **${R}**.`
      : "Say each choice out loud and compare it with the chart in the lesson.";
    const stepMain = T.stepOf ? T.stepOf(it) : `**${W(S)}**${T.say ? " " + say(Lg.tag, sayT) : ""}${R ? ` is read **${R}**` : ""}${M ? `${R ? " and" : ""} means *${M}*` : ""}.`;
    return { q, a: { kind: "choice", index }, choices: labels, keypad: "choice",
      hints: [T.hint || "Look carefully at the shape of each character.", hint2],
      steps: [stepMain, `Answer: ${labels[index]}`],
      data: { lang: p.lang, gen: "table", table: p.table, i, mode, opts } };
  },
};

export const GENERATORS = G;
export { vocabLesson, aOrAn, cap };
