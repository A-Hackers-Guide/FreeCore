import { splitIntoSegments } from "../core/voice-text.js";
// Study Mix, the pure parts (no DOM, no audio): auto-duck follower, sleep-timer
// fade, gentle-review sentence picking, generated ambience buffers, per-book
// position memory, chapter recap. Tested in FreeMusic/tests/studymix.test.mjs.

/* ------------------------------------------------------------ auto-duck */
// The music is lowered while the voice is above `threshold` (RMS 0..1) and
// comes back `hold` ms after it goes quiet, so the short gaps between
// sentences don't make the music pump up and down.
export function makeDucker({ threshold = 0.012, hold = 700 } = {}) {
  let ducked = false, lastLoud = -Infinity;
  return {
    update(level, nowMs) {
      if (level >= threshold) { lastLoud = nowMs; ducked = true; }
      else if (ducked && nowMs - lastLoud >= hold) ducked = false;
      return ducked;
    },
    get ducked() { return ducked; },
    reset() { ducked = false; lastLoud = -Infinity; },
  };
}
export const DUCK_LEVELS = [["off", "Off", 1], ["light", "Light", 0.55], ["medium", "Medium", 0.3], ["strong", "Strong", 0.14]];
/** Music gain while ducked, for a level id ("off" -> 1). */
export const duckGain = (id) => (DUCK_LEVELS.find((d) => d[0] === id) || DUCK_LEVELS[2])[2];
/** RMS of a Float32 time-domain block. */
export function rms(buf) { let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return buf.length ? Math.sqrt(s / buf.length) : 0; }

/* ---------------------------------------------------------- sleep timer */
export const SLEEP_OPTIONS = [[0, "Off"], [10, "10 minutes"], [15, "15 minutes"], [30, "30 minutes"], [45, "45 minutes"], [60, "1 hour"], [90, "1.5 hours"], [120, "2 hours"]];
/** Fade length for a timer of `minutes`: 5 s per minute, 20 s .. 90 s, never more than half the timer. */
export function fadeMs(minutes) { return Math.min(minutes * 30000, Math.max(20000, Math.min(90000, minutes * 5000))); }
/**
 * Master gain (0..1) with `remainingMs` left on the timer: 1 until the fade starts, then a smooth (cosine) fade to 0.
 * remainingMs <= 0 -> 0. No timer (remainingMs = null) -> 1.
 */
export function sleepGain(remainingMs, fade) {
  if (remainingMs == null) return 1;
  if (remainingMs <= 0) return 0;
  if (remainingMs >= fade) return 1;
  return 0.5 - 0.5 * Math.cos(Math.PI * (remainingMs / fade));
}

/* ------------------------------------------------------- gentle review */
export const REVIEW_OPTIONS = [[0, "Off"], [5, "Every 5 minutes"], [10, "Every 10 minutes"], [15, "Every 15 minutes"], [20, "Every 20 minutes"]];
const CUES = [/\b(is|are) (defined|known|called|termed) (as|the)\b/i, /\b(means?|refers? to|is when|are when)\b/i, /\b(key|main|important|essential|fundamental|critical|significant)\b/i,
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
const DEFINITION = /^(?:(?:an?|the)\s+)?\p{L}[\p{L}\p{N}'’ -]{1,45}?\s(?:is|are|refers? to|means?|is defined as|are defined as|is called|are called|is known as|are known as|is when|are when)\s/iu;
const hasNumber = (t) => /(?<![\p{L}])\d[\d,.]*/u.test(t);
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

/** When is the next review due? now + N minutes; null when off. */
export const nextReviewAt = (nowMs, minutes) => (minutes > 0 ? nowMs + minutes * 60000 : null);

/* ------------------------------------------------- generated ambience */
// Float32 filling functions (the audio module wraps them in AudioBuffers and loops them).
// `rnd` is Math.random in the browser, a seeded generator in tests.
export function fillBrown(out, rnd = Math.random) {
  let last = 0;
  for (let i = 0; i < out.length; i++) {
    last = (last + 0.02 * (rnd() * 2 - 1)) / 1.02;
    out[i] = last * 3.5;
  }
  fadeEnds(out, 2400); // loop point without a click
  return out;
}
export function fillRain(out, sr, rnd = Math.random) {
  // hiss: white noise through a 1-pole high-pass and low-pass (roughly 700 Hz .. 7 kHz), plus random drops
  let lp = 0, hp = 0, prev = 0;
  const a = Math.exp(-2 * Math.PI * 7000 / sr), b = Math.exp(-2 * Math.PI * 700 / sr);
  for (let i = 0; i < out.length; i++) {
    const w = rnd() * 2 - 1;
    lp = (1 - a) * w + a * lp;
    hp = b * (hp + lp - prev); prev = lp;
    out[i] = hp * 0.9;
  }
  const drops = Math.floor((out.length / sr) * 28);
  for (let d = 0; d < drops; d++) {
    const at = Math.floor(rnd() * out.length), len = Math.floor(sr * (0.004 + rnd() * 0.012)), amp = 0.12 + rnd() * 0.3;
    for (let i = 0; i < len && at + i < out.length; i++) out[at + i] += (rnd() * 2 - 1) * amp * Math.exp(-5 * i / len);
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.max(-1, Math.min(1, out[i]));
  fadeEnds(out, 2400);
  return out;
}
function fadeEnds(out, n) {
  n = Math.min(n, out.length >> 1);
  for (let i = 0; i < n; i++) { const g = i / n; out[i] *= g; out[out.length - 1 - i] *= g; }
}
// Soft pad: two chords of detuned partials (Hz). The audio module cross-fades between them.
export const PAD_CHORDS = [[110, 164.81, 220, 261.63, 329.63], [87.31, 130.81, 174.61, 220, 261.63], [98, 146.83, 196, 246.94, 293.66], [110, 146.83, 220, 277.18, 329.63]];
export const BED_KINDS = [["drift", "Drift (slow pad and gentle rain)"], ["rain", "Rain"], ["brown", "Brown noise"], ["pad", "Soft pad"], ["songs", "My songs"], ["liked", "My liked songs"], ["none", "None (voice only)"]];

/* -------------------------------------------------------- positions */
// Per-book reading position: { [bookId]: { ch, seg, at } }, kept under one key of a store-like object { get, set }.
const KEY = "studymix";
export function loadPositions(store) { const v = store.get(KEY, null); return v && typeof v === "object" && v.pos && typeof v.pos === "object" ? v.pos : {}; }
export function savePosition(store, bookId, ch, seg, now = Date.now()) {
  const v = store.get(KEY, null) || {};
  const pos = { ...(v.pos || {}) };
  pos[String(bookId)] = { ch: ch | 0, seg: Math.max(0, seg | 0), at: now };
  const keys = Object.keys(pos);
  if (keys.length > 60) for (const k of keys.sort((a, b) => pos[a].at - pos[b].at).slice(0, keys.length - 60)) delete pos[k]; // oldest go
  store.set(KEY, { ...v, pos });
  return pos[String(bookId)];
}
export function getPosition(store, bookId) { const p = loadPositions(store)[String(bookId)]; return p && Number.isFinite(p.ch) && Number.isFinite(p.seg) ? p : null; }
export function loadPrefs(store) { const v = store.get(KEY, null); return (v && typeof v === "object" && v.prefs && typeof v.prefs === "object") ? v.prefs : {}; }
export function savePref(store, k, val) { const v = store.get(KEY, null) || {}; store.set(KEY, { ...v, prefs: { ...(v.prefs || {}), [k]: val } }); }
