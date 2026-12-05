import { splitIntoSegments } from "./voice-text.js";
// Shared study logic (pure: no DOM, no storage): key-sentence pickers used by FreeMusic's
// Study Mix (gentle review, chapter recap) and by FreeBooks' flashcards.
// Tests: FreeMusic/tests/studymix.test.mjs, FreeBooks/tests/flashcards.test.mjs.

export const CUES = [/\b(is|are) (defined|known|called|termed) (as|the)\b/i, /\b(means?|refers? to|is when|are when)\b/i, /\b(key|main|important|essential|fundamental|critical|significant)\b/i,
  /\b(therefore|thus|hence|consequently|in summary|in conclusion|to summari[sz]e|remember)\b/i, /\b(is|are) (a|an|the)\b/i, /\b(because|causes?|results? in|leads? to)\b/i, /\b(law|theorem|principle|rule|formula|equation)\b/i];
/**
 * Pick a short, self-contained sentence from the last stretch of reading to replay:
 * `sentences[from..to]` (inclusive). Prefers definitions / conclusions of 40-170 characters.
 * Returns { index, text } or null.
 */
export function pickKeySentence(sentences, from, to) {
  let best = null;
  from = Math.max(0, from | 0); to = Math.min(sentences.length - 1, to | 0);
  for (let i = from; i <= to; i++) {
    const t = String(sentences[i] || "").trim();
    if (t.length < 30 || t.length > 200 || !/[.!?]["')\]]*$/.test(t) || !/\p{L}{3}/u.test(t)) continue;
    if (/^(chapter|figure|fig\.|table|section|page)\b/i.test(t) || /^\d/.test(t)) continue;
    let score = CUES.reduce((s, re, k) => s + (re.test(t) ? (k < 2 ? 3 : 1.5) : 0), 0);
    score += t.length >= 40 && t.length <= 170 ? 1 : 0;
    score += (i - from) / Math.max(1, to - from) * 0.5; // slight preference for the most recent
    if (!best || score > best.score) best = { index: i, text: t, score };
  }
  return best && { index: best.index, text: best.text };
}

/* ------------------------------------------------------- chapter recap */
// 3-5 key sentences of a chapter, in reading order, for "Chapter recap." at a chapter's end (and "Recap now").
// Scores: definitions ("X is ...", "is defined as"), sentences with numbers, the first sentence of a paragraph,
// plus the cue words pickKeySentence already uses. Segments come from splitIntoSegments(text); `starts` are the
// indexes of the segments that begin a paragraph (see paragraphStarts).
export const RECAP_INTRO = "Chapter recap.";
export const DEFINITION = /^(?:(?:an?|the)\s+)?\p{L}[\p{L}\p{N}'’ -]{1,45}?\s(?:is|are|refers? to|means?|is defined as|are defined as|is called|are called|is known as|are known as|is when|are when)\s/iu;
export const hasNumber = (t) => /(?<![\p{L}])\d[\d,.]*/u.test(t);
function recapCandidate(t) {
  return t.length >= 30 && t.length <= 220 && /[.!?]["')\]]*$/.test(t) && /\p{L}{3}/u.test(t)
    && !/^(chapter|figure|fig\.|table|section|page|exercise|question)\b/i.test(t) && !/^\d+[.)]?\s/.test(t);
}
/** Paragraph start indexes for the segments of `text` (segments are built block by block, as splitIntoSegments does). null if the counts disagree. */
export function paragraphStarts(text, segs) {
  const starts = [];
  let n = 0;
  for (const block of String(text || "").replace(/\r\n?/g, "\n").split(/\n[ \t]*\n+/)) {
    const c = splitIntoSegments(block).length;
    if (c) { starts.push(n); n += c; }
  }
  return n === segs.length ? starts : null;
}
/**
 * Key sentences for a recap: [{ index, text }] in reading order, `min`..`max` of them (fewer only when the text has
 * fewer usable sentences; [] when there are none). Longer stretches get more (about one per 8 usable sentences).
 * Options: starts (paragraph start indexes), from/to (inclusive range of segments), max (5), min (3).
 */
export function pickRecap(sentences, { starts = null, from = 0, to = Infinity, max = 5, min = 3 } = {}) {
  const first = new Set(starts || []);
  from = Math.max(0, from | 0); to = Math.min(sentences.length - 1, to);
  const cands = [];
  for (let i = from; i <= to; i++) {
    const t = String(sentences[i] || "").trim();
    if (!recapCandidate(t)) continue;
    let score = CUES.reduce((s, re, k) => s + (re.test(t) ? (k < 2 ? 1.5 : 0.75) : 0), 0);
    if (DEFINITION.test(t)) score += 4;
    if (hasNumber(t)) score += 2.5 + (/%|percent|\d\s?(?:km|kg|cm|mm|m|g|°|degrees|years|million|billion)\b/i.test(t) ? 0.5 : 0);
    if (first.has(i)) score += 2;
    score += t.length >= 40 && t.length <= 170 ? 1 : 0;
    cands.push({ index: i, text: t, score, num: hasNumber(t) });
  }
  if (!cands.length) return [];
  const want = Math.max(min, Math.min(max, Math.round(cands.length / 8)));
  const ranked = cands.slice().sort((a, b) => b.score - a.score || a.index - b.index);
  const top = ranked.slice(0, want);
  // Keep one fact with a number in the mix when the chapter has one, even if definitions outscore it.
  if (want >= 3 && !top.some((x) => x.num)) { const n = ranked.find((x) => x.num); if (n) top[top.length - 1] = n; }
  return top.sort((a, b) => a.index - b.index).map(({ index, text }) => ({ index, text }));
}

