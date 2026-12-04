// FreeArithmetic Languages: shared builder for languages written in a non-Latin script
// (Korean, Arabic, Hindi, Russian). Words are shown in their own script with a romanisation
// in brackets at the easier levels; answers are always multiple choice or digits (typing in a
// foreign script is hard on most keyboards), so these languages set noType.
import { acceptList } from "./common.js";

// Unicode isolates keep right-to-left text (Arabic) from reordering the brackets and
// punctuation around it when it sits inside a left-to-right sentence.
export const ISO = (s) => `⁨${s}⁩`;
export const unIso = (s) => String(s).replace(/[⁦-⁩]/g, "");

// Recursively normalise every string (Hindi: NFC turns precomposed nukta letters such as
// U+095B into base + U+093C, so all comparisons see one canonical form).
export function deepNorm(x) {
  if (typeof x === "string") return x.normalize("NFC");
  if (Array.isArray(x)) return x.map(deepNorm);
  if (x && typeof x === "object") { const o = {}; for (const [k, v] of Object.entries(x)) o[k] = typeof v === "function" ? v : deepNorm(v); return o; }
  return x;
}

export function makeLang(c) {
  const W = c.wrap || ((s) => s);
  return {
    code: c.code, tag: c.tag, name: c.name, bank: c.bank, tips: c.tips,
    topicTip: c.topicTip || (() => ""),
    script: true, noType: true, wrap: c.wrap,
    label: (e, level = 1) => (level <= 3 ? `${W(e.w)} (${e.rom})` : W(e.w)),
    sayText: (e) => e.w,
    sayClean: unIso,
    accept: (e) => acceptList([e.w, ...e.alts, e.rom]),
    firstHint: (e) => `It begins with **${W([...e.w][0])}**; its romanisation starts with **${[...e.rom][0]}**.`,
    lenHint: (e) => `Its romanisation is *${e.rom.length > 3 ? e.rom.slice(0, 2) + "…" : e.rom}*.`,
    wordNote: (e) => `Romanised (${c.romName}): *${e.rom}*.${e.alts.length ? ` Also heard: ${e.alts.map(W).join(", ")}.` : ""}`,
    num: (n) => { const [s, r] = c.numWord(n); return { w: `${W(s)} (${r})`, say: s }; },
    numAccept: (n) => { const [s, r] = c.numWord(n); return acceptList([s, r, r.replace(/-/g, ""), r.replace(/-/g, " ")]); },
    numHint: c.numHint, numExplain: c.numExplain, numLesson: c.numLesson,
    cloze: c.cloze || {}, sentences: c.sentences || {}, readings: c.readings || {}, trans: c.trans || [], facts: c.facts || {}, tables: c.tables || {},
    tokens: (t) => unIso(t).split(" "),
    orderTip: c.orderTip, orderLesson: c.orderLesson, readingLesson: c.readingLesson, translateLesson: c.translateLesson,
  };
}
