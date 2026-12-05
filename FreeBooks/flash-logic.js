// FreeBooks flashcards, the pure parts (no DOM, no storage): making cards from
// textbook text, the SM-2 schedule, the multiple-choice quiz and the CSV export.
// Tested in FreeBooks/tests/flashcards.test.mjs.
//
// Card: { id, type: "def"|"cloze"|"num"|"hl"|"custom", front, back, extra, ch, chTitle, created,
//         ease, interval (days), reps, lapses, due (ms), last (ms) }
import { splitIntoSegments } from "../core/voice-text.js";
import { pickRecap, paragraphStarts, hasNumber } from "../core/study.js";

export const BLANK = "_____";
const clip = (s, n) => { s = String(s || "").trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; };
const cap = (s) => s.replace(/\p{L}/u, (c) => c.toUpperCase());
const words = (s) => (String(s).match(/[\p{L}\p{N}'’-]+/gu) || []);

/* --------------------------------------------------------- sentences */
const HEADING = /^(chapter|figure|fig\.|table|section|page|exercise|exercises|question|questions|example|problem|problems|contents|summary|review|key terms|learning objectives|objectives)\b/i;
/** A sentence worth turning into a card: a full, readable sentence (not a heading, caption, list number or question). */
export function usable(t) {
  t = String(t || "").trim();
  if (t.length < 40 || t.length > 260) return false;
  if (!/[.!]["')\]”’]*$/.test(t)) return false;
  if (!/^["“‘(]?\p{Lu}/u.test(t) || HEADING.test(t) || /^\d/.test(t)) return false;
  if (words(t).length < 7) return false;
  const letters = (t.match(/\p{L}/gu) || []).length;
  if (letters / t.replace(/\s/g, "").length < 0.72) return false;
  if (/\.{4,}|\s{3,}/.test(t)) return false; // table-of-contents leaders
  if (t === t.toUpperCase()) return false;
  return true;
}

/* ------------------------------------------------------- definitions */
const PRON = /^(it|its|this|that|these|those|they|he|she|we|you|i|there|here|which|who|what|when|where|how|why|if|as|so|but|and|or|one|some|many|most|all|each|another|both|such|then|thus|also|however)$/i;
const BAD_END = /^(and|or|of|that|which|who|than|because|but|if|when|while|as|to|in|on|at|by|for|with|from)$/i;
const NOT_DEF_START = /^(not|also|often|usually|generally|typically|always|never|only|very|more|less|most|too|both|all|able|used|found|known|called|made|based|located|likely|important|necessary|available|different|similar|related|shown|seen|given|due|about|in|on|at|by|for|to|with|from|of|as|no|there|how|why)\b/i;
const SUBJ = "\\p{L}[\\p{L}\\p{N}'’-]*(?:\\s+[\\p{L}\\p{N}'’-]+){0,4}?";
const DEF_RE = new RegExp(`^(?:(an?|the)\\s+)?(${SUBJ})\\s+(is defined as|are defined as|is called|are called|is known as|are known as|refers? to|means?|is|are)\\s+(.{12,})$`, "iu");
const DETERMINER = /^(an?|the|any|one|those|that|something|when|where|what|how|each|every|a process|a way)\b/i;
/** { subject, plural, back } when the sentence defines a term ("X is/are/means/refers to …"), else null. */
export function definitionOf(sentence) {
  const t = String(sentence || "").trim().replace(/^["“‘]+/, "");
  const m = DEF_RE.exec(t);
  if (!m) return null;
  const [, article, subjRaw, verbRaw, restRaw] = m;
  const verb = verbRaw.toLowerCase();
  const sw = subjRaw.trim().split(/\s+/);
  if (PRON.test(sw[0]) || BAD_END.test(sw[sw.length - 1]) || sw.some((w) => /^(is|are|was|were|has|have|can|will|may)$/i.test(w))) return null;
  const subj = subjRaw.trim();
  if (subj.length > 45 || /^\d/.test(subj)) return null;
  let rest = restRaw.trim().replace(/[.!]["')\]”’]*$/, "");
  if (words(rest).length < 3) return null;
  const bare = verb === "is" || verb === "are";
  if (bare) {
    if (NOT_DEF_START.test(rest)) return null;
    if (verb === "is" && !DETERMINER.test(rest)) return null;
    if (verb === "are" && !DETERMINER.test(rest) && sw.length > 2) return null;
  }
  // "X is called Y": the sentence names something, so X is described by the name; "X refers to Y" etc. read naturally.
  const subject = (article ? article.toLowerCase() + " " : "") + subj; // keep the author's capitals (proper nouns, acronyms)
  return { subject, plural: /^(are|refer)\b/.test(verb), back: cap(rest) + "." };
}

/* ---------------------------------------------------------- numbers */
const UNIT = "(?:%|°[CF]?|(?:percent|per cent|km|kilomet(?:er|re)s?|m|met(?:er|re)s?|cm|mm|kg|g|grams?|tons?|tonnes?|miles?|feet|ft|years?|centuries|days|hours|minutes|seconds|degrees|volts?|watts?|hertz|Hz|joules?|newtons?|lit(?:er|re)s?|mL|L|mph|km\\/h|m\\/s|kHz|MHz|GHz|kW|MW|GW|kJ|kcal|Pa|kPa|atm|people|species|cells|atoms|students)\\b)";
const SCALE = "(?:million|billion|trillion|thousand|hundred)";
const NUM_RE = new RegExp(`(?<![\\p{L}\\p{N}.,/-])(\\d{1,3}(?:,\\d{3})+|\\d+)(\\.\\d+)?(?:(\\s?${SCALE})?(\\s?${UNIT})?)`, "gu");
const NUM_BEFORE = /(?:figure|fig|table|page|pages|chapter|section|eq|equation|step|problem|exercise|question|vol|volume|no|number|p|pp|example|part|unit|lesson|week|grade|level|version)\.?\s*$/i;
/** { text, start, end } of the first number worth asking about (a measurement, a percentage, a year, a big number), or null. */
export function keyNumber(sentence) {
  const s = String(sentence || "");
  NUM_RE.lastIndex = 0;
  let m, best = null;
  while ((m = NUM_RE.exec(s))) {
    const [full, int, dec, scale, unit] = m;
    if (!full) { NUM_RE.lastIndex++; continue; }
    if (NUM_BEFORE.test(s.slice(Math.max(0, m.index - 14), m.index))) continue;
    const digits = int.replace(/,/g, "");
    const isYear = !dec && !scale && !unit && digits.length === 4 && +digits >= 1000 && +digits <= 2100 && /\b(?:in|by|since|until|around|from|during|circa|c\.|year|of|before|after|to)\s*$/i.test(s.slice(Math.max(0, m.index - 12), m.index));
    const big = digits.length >= 3 && !isYear && (/,/.test(int) || scale || unit || dec);
    const score = unit || scale ? 3 : dec ? 2 : isYear ? 2 : big ? 1.5 : 0;
    if (!score && !(isYear)) continue;
    if (!unit && !scale && !dec && !isYear && digits.length < 4) continue;
    const text = full.trim();
    if (!best || score > best.score) best = { text, start: m.index, end: m.index + full.length - (full.length - full.trimEnd().length), score };
    if (score >= 3) break;
  }
  return best && { text: best.text, start: best.start, end: best.end };
}

/* ------------------------------------------------------------ cloze */
const COMMON = new Set(["important", "different", "following", "because", "however", "therefore", "although", "between", "through", "another", "something", "everything", "sometimes", "usually", "generally", "especially", "particular", "possible", "necessary", "example", "examples", "several", "together", "knowledge", "information", "understand", "includes", "including", "increase", "increases", "decrease", "provides", "produces", "requires", "describes", "consider", "considered", "according", "difficult", "situation", "available", "beginning", "children", "everyone", "anything", "whatever", "whenever", "wherever", "throughout", "originally", "eventually", "currently", "approximately", "significant", "significantly", "typically", "relationship", "relationships", "development", "environment", "government", "community", "different"]);
const STOPCAP = new Set(["The", "A", "An", "In", "On", "At", "It", "This", "That", "These", "Those", "They", "He", "She", "We", "You", "I", "There", "But", "And", "Or", "If", "When", "While", "As", "For", "With", "By", "From", "Of", "To", "Some", "Many", "Most", "All", "Each", "However", "Therefore", "Thus", "Also", "Then", "Because", "Although", "Such"]);
// Words never worth blanking (function words); answers of 3 letters or fewer are refused too.
const STOPWORDS = new Set("a about above across after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each either else even every few for from further had has have having he her here hers him his how i if in into is it its itself just like may me might more most much must my no nor not now of off on once one only onto or other our out over own per same she should since so some such than that the their them then there these they this those through thus to too under until up upon us very via was we were what when where whether which while who whom whose why will with within without would yet you your".split(" "));
// A word: letters and apostrophes, with single hyphens inside ("well-known"), never a "--" dash run.
const W = "(?:[\\p{L}'’]|-(?!-))";
const TRIM = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;
/** Strips surrounding punctuation from a candidate answer and refuses stopwords, tiny words and dash artefacts; null when it isn't a good blank. */
export function cleanAnswer(text, start = 0) {
  let t = String(text || "");
  const lead = (t.match(/^[^\p{L}\p{N}]*/u) || [""])[0].length;
  t = t.replace(TRIM, "");
  if (!t || /--|—|–/.test(t)) return null;
  const ws = t.split(/[\s-]+/).filter(Boolean);
  if (ws.length === 1 && (t.replace(/[^\p{L}\p{N}]/gu, "").length <= 3 || STOPWORDS.has(t.toLowerCase()))) return null;
  if (ws.every((w) => w.length <= 3 || STOPWORDS.has(w.toLowerCase()))) return null; // "out-of-way", "of the"
  if (/-/.test(t) && !/\s/.test(t) && ws.length > 2) return null; // chains such as "state-of-the-art" make clumsy answers
  return { text: t, start: start + lead, end: start + lead + t.length };
}
/** The term to blank out of a sentence: { text, start, end } or null. */
export function clozeTerm(sentence) {
  const s = String(sentence || "");
  const called = new RegExp(String.raw`\b(?:called|termed|known as|named|referred to as|labell?ed)\s+(?:the\s+|a\s+|an\s+)?(?:term\s+)?["“‘]?(\p{L}${W}*(?:\s\p{L}${W}*){0,2}?)(?=["”’]?(?:[,.;:)]|\s(?:and|or|which|that|because|when|where|is|are|in|of|by|to)\b|$))`, "iu");
  let m = called.exec(s), r;
  if (m) { r = cleanAnswer(m[1], m.index + m[0].length - m[1].length); if (r) return r; }
  // A capitalised term in the middle of the sentence ("the Krebs cycle", "Treaty of Versailles").
  const re = new RegExp(String.raw`(?<=[\p{Ll}\p{N},;:)]\s)(\p{Lu}${W}{2,}(?:\s(?:of|de|the)?\s?\p{Lu}${W}+)*)`, "gu");
  let best = null;
  while ((m = re.exec(s))) {
    if (STOPCAP.has(m[1])) continue;
    r = cleanAnswer(m[1], m.index);
    if (r && (!best || r.text.length > best.text.length)) best = r;
  }
  if (best) return best;
  // Otherwise the longest uncommon word (8+ letters), not the first word of the sentence.
  const wre = new RegExp(String.raw`\p{L}${W}{7,}`, "gu");
  while ((m = wre.exec(s))) {
    if (m.index === 0 || COMMON.has(m[0].toLowerCase())) continue;
    if (/(?:ly|ing)$/i.test(m[0])) continue;
    r = cleanAnswer(m[0], m.index);
    if (r && (!best || r.text.length > best.text.length)) best = r;
  }
  return best;
}
/** Dash runs ("--", em and en dashes) become word boundaries so "gloves--that" is two words. */
export const normDashes = (s) => String(s || "").replace(/\s*(?:--+|[—–])\s*/g, " — ");
export const blankOut = (s, a) => s.slice(0, a.start) + BLANK + s.slice(a.end);

/* ------------------------------------------------------ generation */
let seq = 0;
const mkId = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : "c" + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6));
export const normFront = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** A fresh, due-now card. `c` = { type, front, back, extra?, ch?, chTitle? }. */
export function newCard(c, now = Date.now()) {
  return { id: mkId(), type: c.type || "custom", front: String(c.front || "").trim(), back: String(c.back || "").trim(), extra: String(c.extra || "").trim(),
    ch: Number.isFinite(c.ch) ? c.ch : -1, chTitle: String(c.chTitle || ""), created: now, ease: 2.5, interval: 0, reps: 0, lapses: 0, due: now, last: 0 };
}

/**
 * Candidate cards from one block of text. Returns [{ type, front, back, extra, source }] in reading order, deduplicated.
 * limits: defs, nums, cloze (max of each kind).
 */
export function cardsFromText(text, { defs = 15, nums = 8, cloze = 12 } = {}) {
  text = normDashes(text);
  const segs = splitIntoSegments(text);
  const starts = paragraphStarts(text, segs);
  const used = new Set();
  const out = [];
  const take = (index, card) => { used.add(index); out.push({ ...card, source: segs[index], index }); };
  let nd = 0;
  for (let i = 0; i < segs.length && nd < defs; i++) {
    if (!usable(segs[i])) continue;
    const d = definitionOf(segs[i]);
    if (!d) continue;
    take(i, { type: "def", front: `What ${d.plural ? "are" : "is"} ${d.subject}?`, back: d.back, extra: "" });
    nd++;
  }
  // Numbers: the sentences with the most telling figure first, then back in reading order.
  const numCands = [];
  for (let i = 0; i < segs.length; i++) {
    if (used.has(i) || !usable(segs[i])) continue;
    const k = keyNumber(segs[i]);
    if (k) numCands.push({ i, k, score: (/%|percent|°|\s(?:km|kg|m|cm|mm|years?)\b/.test(k.text) ? 2 : 1) + (hasNumber(segs[i]) ? 0 : 0) });
  }
  for (const c of numCands.sort((a, b) => b.score - a.score || a.i - b.i).slice(0, nums)) {
    const s = segs[c.i];
    take(c.i, { type: "num", front: blankOut(s, c.k), back: c.k.text, extra: s });
  }
  // Cloze: the sentences a recap would pick.
  const left = segs.map((t, i) => (used.has(i) ? "" : t));
  const picks = pickRecap(left, { starts, max: cloze, min: Math.min(2, cloze) });
  let nc = 0;
  for (const p of picks) {
    if (nc >= cloze) break;
    if (used.has(p.index) || !usable(p.text)) continue;
    const term = clozeTerm(p.text);
    if (!term) continue;
    take(p.index, { type: "cloze", front: blankOut(p.text, term), back: term.text, extra: p.text });
    nc++;
  }
  const seen = new Set();
  return out.sort((a, b) => a.index - b.index).filter((c) => { const k = normFront(c.front); if (!k || seen.has(k)) return false; seen.add(k); return true; })
    .map(({ index, ...c }) => c);
}

/**
 * Candidate cards from a book: chapters = [{ title, text }]. `perChapter` caps each chapter (about half definitions,
 * the rest numbers and cloze), `max` caps the whole list. Each card gets ch / chTitle.
 */
export function generateCards(chapters, { perChapter = 24, max = 150 } = {}) {
  const out = [];
  const list = (chapters || []).map((c, ch) => ({ ch, title: c.title || "", text: c.text || "" })).filter((c) => c.text && c.text.length > 120);
  const per = list.length ? Math.max(3, Math.min(perChapter, Math.ceil(max / list.length))) : 0;
  const lim = { defs: Math.ceil(per * 0.5), nums: Math.max(1, Math.round(per * 0.2)), cloze: Math.max(1, Math.round(per * 0.4)) };
  for (const c of list) {
    for (const card of cardsFromText(c.text, lim).slice(0, per)) out.push({ ...card, ch: c.ch, chTitle: c.title });
    if (out.length >= max) break;
  }
  return out.slice(0, max);
}

/**
 * Chapters worth offering in the "Make cards" chapter picker: [{ i (index in the book), title, text }].
 * Front matter (a chapter under ~300 characters, or a title wrapped in "=...=" such as a table of contents or an ad)
 * is not offered; its text is merged into the next real chapter, so "Whole book" (which uses every chapter) loses nothing.
 */
export function pickableChapters(chapters, { minChars = 300 } = {}) {
  const out = [];
  let carry = "";
  (chapters || []).forEach((c, i) => {
    const title = String((c && c.title) || "").trim(), text = String((c && c.text) || "");
    if (/^=.*=$/.test(title) || text.trim().length < minChars) { carry += text.trim() ? text.trim() + "\n\n" : ""; return; }
    out.push({ i, title, text: carry + text });
    carry = "";
  });
  return out;
}

/** Which of `cards` can join a deck holding `existing`, and why the rest can't: { add, skipped: { inDeck, repeated, empty, full } }. */
export function planAdd(existing, cards, { max = MAX_CARDS } = {}) {
  const inDeck = new Set((existing || []).map((c) => normFront(c.front)));
  const batch = new Set();
  const add = [], skipped = { inDeck: 0, repeated: 0, empty: 0, full: 0 };
  let size = (existing || []).length;
  for (const c of cards || []) {
    const k = normFront(c && c.front);
    if (!k || !String((c && c.back) || "").trim()) skipped.empty++;
    else if (inDeck.has(k)) skipped.inDeck++;
    else if (batch.has(k)) skipped.repeated++;
    else if (size >= max) skipped.full++;
    else { batch.add(k); add.push(c); size++; }
  }
  return { add, skipped };
}
/** "7 were already in the deck, 2 repeated another new card" for a toast; "" when nothing was skipped. */
export function skipNote(sk) {
  const n = (v, one, many) => (v ? `${v} ${v === 1 ? one : many}` : "");
  return [n(sk.inDeck, "was already in the deck", "were already in the deck"), n(sk.repeated, "repeated another new card", "repeated other new cards"),
    n(sk.empty, "had no front or back", "had no front or back"), n(sk.full, "didn't fit (the deck is full)", "didn't fit (the deck is full)")].filter(Boolean).join(", ");
}

/** A card from a reader highlight: your note is the answer if there is one; otherwise a definition or a blanked sentence. null if the highlight is too short to ask about. */
export function cardFromHighlight(hl) {
  const text = String(hl && hl.text || "").replace(/\s+/g, " ").trim();
  const note = String(hl && hl.note || "").trim();
  const base = { ch: hl && Number.isFinite(hl.ch) ? hl.ch : -1, chTitle: hl && hl.chTitle || "" };
  if (!text) return null;
  if (note) return { type: "hl", front: clip(text, 400), back: clip(note, 600), extra: "", ...base };
  if (words(text).length < 4) return null;
  const d = definitionOf(text);
  if (d) return { type: "def", front: `What ${d.plural ? "are" : "is"} ${d.subject}?`, back: d.back, extra: "", ...base };
  const k = keyNumber(text);
  if (k) return { type: "num", front: blankOut(text, k), back: k.text, extra: text, ...base };
  const term = clozeTerm(text);
  if (term) return { type: "cloze", front: blankOut(text, term), back: term.text, extra: text, ...base };
  return { type: "hl", front: "Recall: " + clip(text.split(/\s+/).slice(0, 6).join(" "), 80) + "…", back: clip(text, 600), extra: "", ...base };
}

/* ------------------------------------------------------------- SM-2 */
export const GRADES = ["again", "hard", "good", "easy"];
const DAY = 86400000;
/**
 * The SM-2 style schedule. `grade` is 0..3 (Again, Hard, Good, Easy). Returns the card's new
 * { ease, interval (days), reps, lapses, due, last }.
 *   Again: lapse, due again in 10 minutes, ease -0.2.   Hard: interval x1.2, ease -0.15.
 *   Good: 1 day, then 6, then interval x ease.           Easy: 4 days, then interval x ease x 1.3, ease +0.15.
 */
export function schedule(card, grade, now = Date.now()) {
  let { ease = 2.5, interval = 0, reps = 0, lapses = 0 } = card;
  grade = grade | 0;
  if (grade <= 0) {
    return { ease: Math.max(1.3, ease - 0.2), interval: 0, reps: 0, lapses: lapses + 1, due: now + 10 * 60000, last: now };
  }
  if (grade === 1) { interval = reps === 0 || interval < 1 ? 1 : Math.max(interval + 1, Math.round(interval * 1.2)); ease = Math.max(1.3, ease - 0.15); }
  else if (grade === 2) { interval = reps === 0 ? 1 : reps === 1 ? 6 : Math.max(interval + 1, Math.round(interval * ease)); }
  else { interval = reps === 0 ? 4 : Math.max(interval + 2, Math.round(interval * ease * 1.3)); ease += 0.15; }
  return { ease: Math.round(ease * 100) / 100, interval, reps: reps + 1, lapses, due: now + interval * DAY, last: now };
}
export const isDue = (card, now = Date.now()) => (card && Number.isFinite(card.due) ? card.due : 0) <= now;
export const dueCards = (cards, now = Date.now()) => (cards || []).filter((c) => isDue(c, now)).sort((a, b) => a.due - b.due);
export const dueCount = (cards, now = Date.now()) => dueCards(cards, now).length;
/** "10 min", "1 day", "6 days", "2 months" for the button under each grade. */
export function intervalLabel(card, grade, now = Date.now()) {
  const ms = schedule(card, grade, now).due - now;
  if (ms < 3600000) return Math.max(1, Math.round(ms / 60000)) + " min";
  const d = Math.round(ms / DAY);
  if (d < 1) return Math.round(ms / 3600000) + " h";
  if (d < 31) return d + (d === 1 ? " day" : " days");
  if (d < 365) { const mo = Math.round(d / 30); return mo + (mo === 1 ? " month" : " months"); }
  return Math.round(d / 365 * 10) / 10 + " years";
}
/** Put cards back into the due pile (a missed quiz question): due now, learning again. */
export function markDue(card, now = Date.now()) {
  return { ...card, due: now, interval: 0, reps: 0, lapses: (card.lapses || 0) + 1, ease: Math.max(1.3, (card.ease || 2.5) - 0.2) };
}

/* ------------------------------------------------------------- quiz */
const shuffled = (a, rnd) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const optText = (s) => clip(String(s).replace(/\s+/g, " "), 120);
/**
 * Multiple-choice questions from a deck: [{ id, front, answer, options, correct }]. 5-10 questions (fewer if the deck is
 * small). Wrong options are the answers of other cards (same kind first). Returns [] when the deck has fewer than
 * 3 different answers.
 */
export function makeQuiz(cards, { n = 8, choices = 4, rnd = Math.random } = {}) {
  const pool = (cards || []).filter((c) => c && c.front && c.back);
  const distinct = new Set(pool.map((c) => normFront(c.back)));
  if (pool.length < 3 || distinct.size < 3) return [];
  n = Math.max(1, Math.min(10, n | 0, pool.length));
  const qs = [];
  for (const c of shuffled(pool, rnd)) {
    if (qs.length >= n) break;
    const ans = normFront(c.back);
    const others = pool.filter((o) => o !== c && normFront(o.back) && normFront(o.back) !== ans);
    const seen = new Set([ans]), wrong = [];
    for (const o of [...shuffled(others.filter((o) => o.type === c.type), rnd), ...shuffled(others.filter((o) => o.type !== c.type), rnd)]) {
      const k = normFront(o.back);
      if (seen.has(k) || normFront(optText(o.back)) === normFront(optText(c.back))) continue;
      seen.add(k); wrong.push(optText(o.back));
      if (wrong.length >= choices - 1) break;
    }
    if (!wrong.length) continue;
    const options = shuffled([optText(c.back), ...wrong], rnd);
    qs.push({ id: c.id, front: c.front, answer: c.back, options, correct: options.indexOf(optText(c.back)) });
  }
  return qs;
}
/** picks[i] = chosen option index (or -1) -> { score, total, missed: [card ids] }. */
export function gradeQuiz(questions, picks) {
  const missed = [];
  let score = 0;
  questions.forEach((q, i) => { if (picks[i] === q.correct) score++; else missed.push(q.id); });
  return { score, total: questions.length, missed };
}

/* -------------------------------------------------------------- CSV */
const csvCell = (v) => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** Anki-compatible CSV: front, back (no header; a cloze card's full sentence goes under its answer). */
export function deckCsv(cards) {
  return "﻿" + (cards || []).map((c) => [c.front, c.extra ? `${c.back}\n${c.extra}` : c.back].map(csvCell).join(",")).join("\r\n") + "\r\n";
}
/** Plain text of a deck for FreeNotes (Markdown). */
export function deckMarkdown(title, cards) {
  return `# ${title || "Flashcards"}\n\n` + (cards || []).map((c) => `**${c.front.replace(/\n+/g, " ")}**\n${c.back.replace(/\n+/g, " ")}${c.extra ? "\n_" + c.extra.replace(/\n+/g, " ") + "_" : ""}`).join("\n\n");
}

/* ------------------------------------------------------ stored decks */
const num = (v, d, lo, hi) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
export const MAX_CARDS = 3000;
/** One stored card, checked (a restored backup may hold anything); null if it has no front or back. */
export function normCard(c) {
  if (!c || typeof c !== "object") return null;
  const front = str(c.front, 1200).trim(), back = str(c.back, 2000).trim();
  if (!front || !back) return null;
  const type = ["def", "cloze", "num", "hl", "custom"].includes(c.type) ? c.type : "custom";
  return { id: str(c.id, 80) || mkId(), type, front, back, extra: str(c.extra, 1200).trim(), ch: Number.isInteger(c.ch) ? c.ch : -1, chTitle: str(c.chTitle, 200),
    created: num(c.created, 0, 0, 4e12), ease: num(c.ease, 2.5, 1.3, 4), interval: num(c.interval, 0, 0, 36500), reps: num(c.reps, 0, 0, 1e4) | 0, lapses: num(c.lapses, 0, 0, 1e4) | 0,
    due: num(c.due, 0, 0, 4e12), last: num(c.last, 0, 0, 4e12) };
}
/** A stored deck, checked: { bookId, title, author, cards, created, updated } or null. */
export function normDeck(d, bookId) {
  if (!d || typeof d !== "object") return null;
  const seen = new Set();
  const cards = (Array.isArray(d.cards) ? d.cards : []).slice(0, MAX_CARDS).map(normCard).filter((c) => c && !seen.has(c.id) && seen.add(c.id));
  return { bookId: str(bookId || d.bookId, 300), title: str(d.title, 300), author: str(d.author, 300), cards, created: num(d.created, 0, 0, 4e12), updated: num(d.updated, 0, 0, 4e12) };
}
