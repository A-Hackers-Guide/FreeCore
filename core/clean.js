// FreeCore "Clean mode": masks profanity and slurs, flags adult content, and
// lets text-to-speech bleep swear words. ON by default; one switch for the whole
// suite (Settings -> "Clean mode", stored as localStorage "freecore.clean").
//
//   import { cleanText, cleanIf, isAdult, hasProfanity, bleepSegments, cleanMode } from "../core/clean.js";
//   cleanText("what the fuck")          // "what the f***"  (same length: offsets stay valid)
//   cleanIf(title)                      // cleanText when Clean mode is on, else unchanged
//   isAdult({ nsfw: true })             // true   (also adult / explicit flags, Archive.org collections, PeerTube nsfw)
//   bleepSegments("oh shit, no")        // [{text:"oh "},{bleep:true,word:"shit"},{text:", no"}]
//
// Matching is on whole words only (Unicode-aware boundaries), so "Scunthorpe",
// "class", "assess", "Dickens", "cocktail", "Essex" and "shiitake" are left alone.
// Words that are also ordinary words (dick, ass, cock, hell, retard, dyke,
// chink, coon) are deliberately not masked, except "dick" in lower case.
// Pure module: no DOM, no imports. Nothing here touches the network.

const SUFFIX = "(?:s|es|ed|ing|er|ers|y|ier|iest|in|in'|ish)?";
// [stem alternatives, optional suffix pattern, case-sensitive-lowercase-only?]
const STEMS = [
  ["fuck", SUFFIX + "(?:head|face|wit|tard|stick|up)?"], ["motherfuck", SUFFIX], ["clusterfuck", SUFFIX], ["mindfuck", SUFFIX], ["fucktard", "s?"],
  ["(?:bull|horse|dip|dumb|ape|chicken|apple)?shit", "(?:s|ty|tier|tiest|ting|ted|head|heads|face|hole|holes|storm|show|load)?"],
  ["bitch", "(?:es|y|ing|ed)?"], ["bastard", "s?"], ["asshole", "s?"], ["arsehole", "s?"], ["arse", "s?"], ["dumbass", "(?:es)?"], ["jackass", "(?:es)?"],
  ["dickhead", "s?"], ["dickwad", "s?"], ["cunt", "(?:s|y)?"], ["twat", "s?"], ["wank", "(?:s|er|ers|ed|ing)?"], ["bollock", "(?:s)?"], ["bugger", "(?:s|ed|ing)?"],
  ["piss", "(?:es|ed|ing|er|y)?"], ["crap", "(?:s|py|ped|ping|per)?"], ["prick", "(?:s)?(?=\\W*(?:off|head))"],
  ["whore", "(?:s|d)?"], ["slut", "(?:s|ty)?"], ["skank", "(?:s|y)?"], ["douche", "(?:s|bag|bags)?"], ["cocksucker", "s?"], ["pussy", "(?:ies)?"],
  ["goddamn", "(?:ed|it)?"], ["damn", "(?:ed|it|s|ing)?"], ["dammit", ""], ["goddam", "(?:ned)?"],
  // slurs
  ["nigg(?:er|a|az|as|ers)", ""], ["fag", "(?:got|gots|s)?"], ["faggot", "(?:s|ry)?"], ["spic", "(?:s)?"], ["kike", "s?"], ["gook", "s?"], ["wetback", "s?"],
  ["paki", "s?"], ["jap", "s?"], ["tranny", "(?:ies)?"], ["towelhead", "s?"], ["raghead", "s?"], ["beaner", "s?"], ["coolie", "s?"],
];
const CASE_SENSITIVE = [["dick", "(?:s)?"]]; // "Moby Dick" and "Dick Whittington" stay

const B = "(?<![\\p{L}\\p{N}_])", E = "(?![\\p{L}\\p{N}_])";
const RE = new RegExp(`${B}(?:${STEMS.map(([s, x]) => s + x).join("|")})${E}`, "giu");
const RE_CS = new RegExp(`${B}(?:${CASE_SENSITIVE.map(([s, x]) => s + x).join("|")})${E}`, "gu");

const mask = (w) => w[0] + "*".repeat(Math.max(0, [...w].length - 1)); // [...w]: astral-safe; same length for BMP text

/** Matches in order: [{ index, word }]. */
function find(str) {
  const out = [];
  for (const re of [RE, RE_CS]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(str))) { out.push({ index: m.index, word: m[0] }); if (!m[0]) re.lastIndex++; }
  }
  out.sort((a, b) => a.index - b.index);
  // drop overlaps (the two patterns can't overlap in practice, but be safe)
  return out.filter((m, i) => i === 0 || m.index >= out[i - 1].index + out[i - 1].word.length);
}

/** Masks profanity and slurs: "fuck" -> "f***". Same length as the input. Non-strings come back unchanged. */
export function cleanText(str) {
  if (typeof str !== "string" || !str) return str;
  const ms = find(str);
  if (!ms.length) return str;
  let out = "", last = 0;
  for (const m of ms) { out += str.slice(last, m.index) + mask(m.word); last = m.index + m.word.length; }
  return out + str.slice(last);
}
/** True when the text has a word cleanText would mask. */
export function hasProfanity(str) { return typeof str === "string" && !!str && find(str).length > 0; }

/** Text split for speech: [{ text }, { bleep: true, word }, ...]. Concatenating the `text` parts and the words gives the input back. */
export function bleepSegments(str) {
  str = typeof str === "string" ? str : String(str ?? "");
  const out = [];
  let last = 0;
  for (const m of find(str)) {
    if (m.index > last) out.push({ text: str.slice(last, m.index) });
    out.push({ bleep: true, word: m.word });
    last = m.index + m.word.length;
  }
  if (last < str.length) out.push({ text: str.slice(last) });
  return out;
}

/* ------------------------------------------------------------ the setting */

/** Clean mode on? Default true. Reads the suite-wide setting (localStorage "freecore.clean"). */
export function cleanMode() {
  try { const v = globalThis.localStorage && globalThis.localStorage.getItem("freecore.clean"); return v == null ? true : JSON.parse(v) !== false; } catch { return true; }
}
/** cleanText when Clean mode is on, the text as it is otherwise. */
export function cleanIf(str) { return cleanMode() ? cleanText(str) : str; }

/* ------------------------------------------------------------ adult content */

const truthy = (v) => v === true || v === 1 || (typeof v === "string" && /^(true|1|yes|y|explicit|adult|nsfw|x|r18|18\+?)$/i.test(v.trim()));
const ADULT_ID = /^(adult|nsfw|xxx|porn|erotic|explicit)/i;
const ADULT_TAG = /^(adult|nsfw|explicit|porn|pornography|xxx|erotica|18\+|r18)$/i;
const list = (v) => (Array.isArray(v) ? v : v == null ? [] : String(v).split(/[;,]/)).map((x) => String(x).trim()).filter(Boolean);

/**
 * Does this source metadata say the item is adult / explicit? Understands:
 *   nsfw / isNsfw / adult / explicit / isExplicit / is_adult / adult_content flags (PeerTube `nsfw`),
 *   iTunes trackExplicitness / collectionExplicitness ("explicit" yes, "cleaned" / "notExplicit" no),
 *   contentAdvisoryRating "Explicit", Archive.org `collection` ids starting with adult/nsfw/xxx...
 *   and `subject` / `tags` / `genre` words such as "adult" or "explicit".
 */
export function isAdult(meta) {
  if (!meta || typeof meta !== "object") return false;
  for (const k of ["nsfw", "isNsfw", "adult", "isAdult", "is_adult", "explicit", "isExplicit", "is_explicit", "adult_content", "adultContent", "over18"]) if (truthy(meta[k])) return true;
  for (const k of ["trackExplicitness", "collectionExplicitness", "contentAdvisoryRating", "rating"]) {
    const v = meta[k];
    if (typeof v === "string" && /^(explicit|x|nc-17|r18|adults? only)$/i.test(v.trim())) return true;
  }
  for (const k of ["collection", "collections"]) if (list(meta[k]).some((c) => ADULT_ID.test(c))) return true;
  for (const k of ["subject", "subjects", "tags", "genre", "genres", "categories"]) if (list(meta[k]).some((t) => ADULT_TAG.test(t))) return true;
  return false;
}
/** Items to show: with Clean mode on, adult / explicit ones are dropped. `metaOf(item)` defaults to the item itself. */
export function hideAdult(items, metaOf = (x) => x) {
  return cleanMode() ? (items || []).filter((x) => !isAdult(metaOf(x))) : items;
}

/** The sound that replaces a swear word: a short pause, 1 kHz sine, a short pause. Float32 mono PCM. */
export function bleepPcm(sr = 24000, { freq = 1000, ms = 280, padMs = 70, gain = 0.28 } = {}) {
  const pad = Math.round((sr * padMs) / 1000), n = Math.round((sr * ms) / 1000), fade = Math.min(Math.round(sr * 0.01), n >> 1);
  const pcm = new Float32Array(pad * 2 + n);
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / fade, (n - 1 - i) / fade);
    pcm[pad + i] = Math.sin((2 * Math.PI * freq * i) / sr) * gain * env;
  }
  return pcm;
}
