// FreeNotes study features, the pure parts (no DOM, no storage): speakable text for
// "Listen", explicit card patterns (Q:/A:, term :: definition, "term - definition" in
// lists), the card list for the preview + Anki CSV, and the line rule behind "Hide answers".
// Tested in FreeNotes/tests/study.test.mjs.
import { stripMarkdown } from "./md.js";
import { splitIntoSegments } from "../core/voice-text.js";
import { cardsFromText, deckCsv } from "../FreeBooks/flash-logic.js";

/* --------------------------------------------------------- source lines */
// Lines of a note that are prose: front matter, fenced code and (optionally) math blocks dropped.
// Returns [{ ln, text }] with ln = index in the original text.
export function proseLines(md) {
  const lines = String(md || "").replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let i = 0;
  if (lines[0] && /^---\s*$/.test(lines[0])) {
    const end = lines.findIndex((l, k) => k > 0 && /^(---|\.\.\.)\s*$/.test(l));
    if (end > 0) i = end + 1;
  }
  let fence = null, math = false;
  for (; i < lines.length; i++) {
    const l = lines[i];
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(l);
    if (fence) { if (f && f[1][0] === fence[0] && f[1].length >= fence.length && /^ {0,3}[`~]+\s*$/.test(l)) fence = null; continue; }
    if (f) { fence = f[1]; continue; }
    if (/^\s*\$\$/.test(l)) { if (!(l.trim().length > 2 && /\$\$\s*$/.test(l.trim()) && l.trim() !== "$$")) math = !math; continue; }
    if (math) continue;
    out.push({ ln: i, text: l });
  }
  return out;
}

/* ----------------------------------------------------- speakable text */
const plainInline = (s) => stripMarkdown(s).replace(/\s+/g, " ").trim();

/**
 * The note as text a voice can read: markdown removed (headings, emphasis, links, task boxes, tables,
 * tags), code and math skipped, bare links said as "link", "term :: definition" read as "term: definition".
 * Every non-empty source line becomes its own paragraph (the renderer breaks lines too), so a heading
 * or a list item is a separate sentence with its own pause.
 */
export function speakableText(md) {
  const out = [];
  for (const { text } of proseLines(md)) {
    let l = text;
    if (!l.trim()) continue;
    l = l.replace(/<!--[\s\S]*?-->/g, "").replace(/<\/?[a-zA-Z][^>]*>/g, " ");
    if (/^\s*\|/.test(l)) {
      if (/^[\s|:-]+$/.test(l)) continue; // table separator row
      l = l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim()).filter(Boolean).join(", ");
    }
    l = l.replace(/\s:{2,3}\s+/g, ": ")
      .replace(/(?<!\]\()https?:\/\/[^\s)]+/g, "link")
      .replace(/\[\^[^\]]*\]/g, "")
      .replace(/(^|\s)#[\p{L}\p{N}_/-]+/gu, "$1")
      .replace(/\{\{[^}]*\}\}/g, "")
      .replace(/\s\^[a-z0-9][a-z0-9-]{3,31}\s*$/i, "");
    const t = plainInline(l).replace(/^[•▪◦]\s*/, "").replace(/\\$/, "").trim();
    if (/[\p{L}\p{N}]/u.test(t)) out.push(t);
  }
  return out.join("\n\n");
}
/** Segments (what the reader plays and the page highlights, one at a time). */
export const speakableSegments = (md) => splitIntoSegments(speakableText(md));

/* ------------------------------------------------- explicit card lines */
const MARK = /^(\s*)(?:[-*+]|\d+[.)])\s+/;
const TASK = /^\s*(?:[-*+]|\d+[.)])\s+\[[ xX]\]\s/;
// "Q:" / "A:" (one colon: "a :: b" is a term line, not an answer)
const Q_RE = /^(?:Q|Question)\s*:(?!:)\s*(\S.*)$/i;
const A_RE = /^(?:A|Answer)\s*:(?!:)\s*(\S.*)$/i;
const QA_ONE = /^(?:Q|Question)\s*:(?!:)\s*(\S.*?)\s+(?:[/|]\s*)?(?:A|Answer)\s*:(?!:)\s*(\S.*)$/i;
const TERM_RE = /^(\S.*?\S|\S)\s+:{2,3}\s+(\S.*)$/;
const DASH_RE = /^([^-–—\n]{1,60}?\S)\s+[-–—]\s+(\S.*)$/;

const unlist = (l) => l.replace(/^\s*>\s?/, "").replace(MARK, "").replace(/^\[[ xX]\]\s+/, "");

/**
 * Cards the person wrote on purpose:
 *   Q: question          (then A: answer on the next line, or "Q: … / A: …" on one line)
 *   term :: definition   (also ":::")
 *   - term - definition  (list items only; a dash or en/em dash with spaces around it)
 * Returns [{ front, back, kind: "qa" | "term" | "dash", ln, lns }] in note order (ln = first source line).
 */
export function parseStudyLines(md) {
  const lines = proseLines(md);
  const cards = [];
  const push = (front, back, kind, ln, lns = [ln]) => {
    front = plainInline(front); back = plainInline(back);
    if (front && back) cards.push({ front, back, kind, ln, lns });
  };
  let q = null; // { ln, text, a: null | string }
  const flush = () => { if (q && q.a != null) push(q.text, q.a, "qa", q.ln, q.lns); q = null; };
  for (let k = 0; k < lines.length; k++) {
    const { ln, text } = lines[k];
    const raw = text.trim();
    if (!raw) { flush(); continue; }
    if (/^ {0,3}#{1,6}\s/.test(text) || /^\s*\|/.test(text)) { flush(); continue; }
    const body = unlist(text).trim();
    let m;
    if ((m = QA_ONE.exec(body))) { flush(); push(m[1], m[2], "qa", ln); continue; }
    if ((m = Q_RE.exec(body))) { flush(); q = { ln, text: m[1], a: null, lns: [ln] }; continue; }
    if ((m = A_RE.exec(body))) {
      if (q && q.a == null) { q.a = m[1]; q.lns.push(ln); }
      else if (q) { q.a += " " + m[1]; q.lns.push(ln); }
      continue;
    }
    if (q) { // a continuation line of the question or the answer (a new list item ends it)
      if (!TERM_RE.test(body) && !(MARK.test(text) && q.a != null)) { if (q.a == null) q.text += " " + body; else q.a += " " + body; q.lns.push(ln); continue; }
      flush();
    }
    if ((m = TERM_RE.exec(body))) { push(m[1], m[2], "term", ln); continue; }
    if (MARK.test(text) && !TASK.test(text) && (m = DASH_RE.exec(body)) && words(m[1]) <= 6 && /\p{L}/u.test(m[1]) && /\p{L}{2}/u.test(m[2]) && !/^\d[\d\s.,/-]*$/.test(m[1])) push(m[1], m[2], "dash", ln);
  }
  flush();
  return cards;
}
const words = (s) => (String(s).match(/[\p{L}\p{N}'’-]+/gu) || []).length;

const normFront = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * All the cards a note can make: the explicit ones first (note order), then cardsFromText's
 * definition / number / cloze cards from the remaining prose. [{ front, back, extra, type, explicit }].
 * options: auto (false = explicit only), max.
 */
export function studyCards(md, { auto = true, max = 200 } = {}) {
  const explicit = parseStudyLines(md);
  const out = [], seen = new Set();
  const add = (c) => { const k = normFront(c.front); if (!k || !String(c.back).trim() || seen.has(k) || out.length >= max) return; seen.add(k); out.push(c); };
  for (const c of explicit) add({ front: c.front, back: c.back, extra: "", type: c.kind, explicit: true });
  if (auto) {
    // Prose without the explicit lines (their text would only make duplicate cards).
    const skip = new Set();
    for (const c of explicit) for (const n of c.lns) skip.add(n);
    const rest = proseLines(md).filter((l) => !skip.has(l.ln)).map((l) => l.text);
    const prose = speakableText(rest.join("\n"));
    if (prose) for (const c of cardsFromText(prose)) add({ front: c.front, back: c.back, extra: c.extra || "", type: c.type, explicit: false });
  }
  return out;
}

/** Anki-importable CSV (Front, Back; UTF-8 with BOM, CRLF). Use File > Import in Anki, "Allow HTML" off. */
export const toAnkiCsv = (cards) => deckCsv((cards || []).filter((c) => c && String(c.front || "").trim() && String(c.back || "").trim()));

/* -------------------------------------------------------- hide answers */
/**
 * Where the answer starts in one rendered line of text: the index after the "A:" label or after
 * " :: " / " ::: ", or -1 when the line has nothing to hide. `partial` = the text is the middle of
 * a line (after a bold term, say), so a leading "::" counts without a space before it.
 */
export function answerStart(line, { partial = false } = {}) {
  line = String(line);
  let m = partial ? null : /^\s*(?:A|Answer)\s*:(?!:)\s*(?=\S)/i.exec(line);
  if (m) return m[0].length;
  m = (partial ? /(?:^|\s):{2,3}\s+(?=\S)/ : /\s:{2,3}\s+(?=\S)/).exec(line);
  return m ? m.index + m[0].length : -1;
}

/* ----------------------------------------------------- study templates */
// Built-in templates (FreeNotes' templates.js spreads these into BUILTIN). Placeholders as in tplvars.js.
// `term :: definition` and `Q:` / `A:` lines feed "Flashcards from this note" and FreeNotes' own Flashcards.
export const STUDY_TEMPLATES = [
  { id: "b:cornell", cat: "Learning", name: "Cornell notes", icon: "note", title: "Cornell notes — {{date}}", body:
`**Course:** {{cursor}} · **Topic:** · **Date:** {{date}}

## Cues
-

## Notes
-

## Summary

` },
  { id: "b:lecture", cat: "Learning", name: "Lecture notes", icon: "book", title: "Lecture — {{prompt:Course?}} — {{date}}", body:
`**Date:** {{date}}
**Course:** {{prompt:Course?}}
**Lecturer:** {{cursor}}

## Key terms
 :: 
 :: 

## Notes
-

## Questions
Q: 
A: 

#lecture
` },
  { id: "b:vocab", cat: "Learning", name: "Vocabulary list", icon: "cards", title: "Vocabulary — {{prompt:Topic or language?}}", body:
`One entry per line: the term, two colons, then the meaning. Then use Flashcards or Hide answers to quiz yourself.

{{cursor}} :: 
 :: 
 :: 
 :: 

#vocabulary
` },
];
