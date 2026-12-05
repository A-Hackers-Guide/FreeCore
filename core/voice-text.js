// Text helpers for core/voice.js: sentence splitting and "say it like a person
// would" normalisation for textbooks. Pure (no DOM), so Node tests import it.
//   splitIntoSegments(text) -> string[]          what the reader plays, one by one (and highlights)
//   normalizeForSpeech(text, opts) -> string     what the engine is actually given
//   chunkForSynthesis(text, max) -> string[]     a long segment cut at clause boundaries

// Abbreviations that end with a period but don't end a sentence (lower-cased, no final dot).
const ABBR = new Set(("mr mrs ms mx dr prof sr jr st mt ft rev hon gen col lt sgt capt cmdr maj gov sen rep pres supt " +
  "fig figs eq eqs eqn ch chap sec secs pt pts vol vols no nos pp p para paras ed eds trans approx ca cf vs viz al " +
  "inc ltd co corp dept univ assn bros est min max avg dia temp tel ext " +
  "jan feb mar apr jun jul aug sep sept oct nov dec mon tue tues wed thu thur thurs fri sat sun " +
  "e.g i.e a.m p.m u.s u.k u.n ph.d m.d b.a m.a b.sc m.sc d.c n.b a.d b.c op cit ibid illus").split(" "));
// Abbreviations that may also end a sentence: split if the next word is capitalised.
const SOFT_END = new Set(["etc", "al", "inc", "ltd", "co", "corp", "bros", "u.s", "u.k", "a.m", "p.m", "a.d", "b.c", "ibid", "ph.d", "m.d"]);

const LIST_RE = /^\s*(?:[-*•▪◦‣–—]|\(?\d{1,3}[.)]|\(?[a-zA-Z][.)]|\(?[ivxlcdm]{1,6}[.)])\s+/i;
const HEADING_MD = /^\s*#{1,6}\s+/;
const MAX_SEG = 260;

/** Split text into speakable segments (sentences, headings, list items). */
export function splitIntoSegments(text) {
  if (text == null) return [];
  let s = String(text).replace(/\r\n?/g, "\n").replace(/[   ]/g, " ").replace(/[​-‍⁠﻿­]/g, "");
  // OCR / hard-wrapped text: "exam-\nple" -> "example" (lower-case continuation only).
  s = s.replace(/([a-z])-\n[ \t]*([a-z])/g, "$1$2");
  const out = [];
  for (const block of s.split(/\n[ \t]*\n+/)) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    let para = "";
    const flush = () => { if (para) { for (const x of splitSentences(para)) out.push(...chunkForSynthesis(x, MAX_SEG)); para = ""; } };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (HEADING_MD.test(line)) { flush(); pushClean(out, line.replace(HEADING_MD, "")); continue; }
      if (LIST_RE.test(line) && (i === 0 || para === "" || LIST_RE.test(lines[i - 1]) || /[:.!?]$/.test(lines[i - 1]))) {
        flush(); para = line; continue;
      }
      const nextLine = lines[i + 1] || "";
      const isHeadingLike = lines.length > 1 && i === 0 && line.length <= 80 && line.split(" ").length <= 10 && !/[.,;:!?"”’)-]$/.test(line) && !LIST_RE.test(line) &&
        /^[\p{Lu}\p{N}"“]/u.test(line) && /^[\p{Lu}\p{N}"“(]/u.test(nextLine) && !/\b(?:the|a|an|and|or|of|to|in|for|with|that)$/i.test(line);
      if (isHeadingLike) { flush(); pushClean(out, line); continue; }
      para = para ? para + " " + line : line;
    }
    flush();
  }
  return out;
}

function pushClean(out, seg) {
  seg = seg.replace(/\s+/g, " ").trim();
  if (seg && /[\p{L}\p{N}]/u.test(seg)) out.push(seg);
}

function splitSentences(p) {
  p = p.replace(/\s+/g, " ").trim();
  const res = [];
  let start = 0;
  // Candidate ends: . ! ? … (possibly repeated) plus closing quotes/brackets, then a space.
  const re = /([.!?…]+)(["'”’»)\]]*)(\s+)/g;
  let m;
  while ((m = re.exec(p))) {
    const endPunct = m[1];
    const before = p.slice(start, m.index);
    const after = p.slice(m.index + m[0].length);
    const word = (before.match(/(\S+)$/) || ["", ""])[1];
    const next = after.match(/^\S+/)?.[0] || "";
    if (!after) break;
    if (endPunct === "." && !m[2]) {
      const w = word.replace(/^[("'“‘[]+/, "").toLowerCase();
      // Numbers "1." at the start of a list item, or "3." before a lower-case word.
      if (/^\d+$/.test(w) && (before.trim() === word || /^[a-z]/.test(next))) continue;
      if (ABBR.has(w) || ABBR.has(w.replace(/\.$/, ""))) {
        if (!(SOFT_END.has(w) && /^[A-Z"“]/.test(next) && !/^(?:[A-Z]\.)+$/.test(next))) continue;
      }
      // Initials: "J. K. Rowling", "U.S.A. is"
      if (/^(?:[A-Za-z]\.)*[A-Z]$/.test(word) || /^(?:[a-z]\.){2,}[a-z]?$/i.test(w)) {
        if (/^[A-Z][a-z]/.test(next) || /^[A-Z]\./.test(next) || /^[a-z]/.test(next)) continue;
      }
      if (/^[a-z0-9(]/.test(next) && !/^\d/.test(next)) continue; // "...the U.S. economy", "see p. iv"
    }
    if (/^[a-z]/.test(next) && endPunct !== "." && endPunct !== "…") continue; // "Really?! she said" keeps going? only lower-case after ?/!
    const seg = p.slice(start, m.index + m[1].length + m[2].length).trim();
    if (seg) res.push(seg);
    start = m.index + m[0].length;
  }
  const tail = p.slice(start).trim();
  if (tail) res.push(tail);
  // Merge fragments that carry no words (e.g. "...") into the previous sentence.
  const merged = [];
  for (const s of res) {
    if (merged.length && !/[\p{L}\p{N}]/u.test(s)) merged[merged.length - 1] += " " + s;
    else merged.push(s);
  }
  return merged.filter((s) => /[\p{L}\p{N}]/u.test(s));
}

/** Cut a long sentence at ; : , — or spaces so no piece exceeds `max` characters. */
export function chunkForSynthesis(text, max = MAX_SEG) {
  text = String(text || "").trim();
  if (text.length <= max) return text ? [text] : [];
  const out = [];
  let rest = text;
  while (rest.length > max) {
    const win = rest.slice(0, max);
    let cut = -1;
    for (const re of [/[;:]\s/g, /[,—–)]\s/g, /\s(?:and|but|or|which|that|because|while|where|when)\s/g, /\s/g]) {
      let m, last = -1;
      re.lastIndex = 0;
      while ((m = re.exec(win))) if (m.index > max * 0.35) last = m.index + (m[0].trim() ? m[0].trimEnd().length : 0);
      if (last > 0) { cut = last; break; }
    }
    if (cut <= 0) cut = max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out.filter(Boolean);
}

/* ---------------------------------------------------------------- normalisation */

const ROMAN = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
/** "XIV" -> 14; null if it isn't a well-formed Roman numeral (1..3999). */
export function romanToInt(s) {
  if (!s || !/^[ivxlcdm]+$/i.test(s)) return null;
  const t = s.toLowerCase();
  let n = 0;
  for (let i = 0; i < t.length; i++) {
    const v = ROMAN[t[i]], nx = ROMAN[t[i + 1]] || 0;
    n += v < nx ? -v : v;
  }
  if (n <= 0 || n >= 4000 || intToRoman(n) !== t) return null;
  return n;
}
function intToRoman(n) {
  const T = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
  let r = "";
  for (const [v, s] of T) while (n >= v) { r += s; n -= v; }
  return r;
}

const GREEK = { α: "alpha", β: "beta", γ: "gamma", δ: "delta", Δ: "delta", ε: "epsilon", θ: "theta", λ: "lambda", μ: "mu", π: "pi", ρ: "rho", σ: "sigma", Σ: "sigma", τ: "tau", φ: "phi", ω: "omega", Ω: "omega" };
const SUP = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-", "ⁿ": "n" };
const SUB = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9" };
// [symbol, singular, plural]
const UNITS = [
  ["km/h", "kilometer per hour", "kilometers per hour"], ["mph", "mile per hour", "miles per hour"], ["m/s²", "meter per second squared", "meters per second squared"],
  ["m/s", "meter per second", "meters per second"], ["km", "kilometer", "kilometers"], ["cm", "centimeter", "centimeters"], ["mm", "millimeter", "millimeters"],
  ["µm", "micrometer", "micrometers"], ["μm", "micrometer", "micrometers"], ["nm", "nanometer", "nanometers"], ["kg", "kilogram", "kilograms"], ["mg", "milligram", "milligrams"],
  ["µg", "microgram", "micrograms"], ["g", "gram", "grams"], ["mL", "milliliter", "milliliters"], ["ml", "milliliter", "milliliters"], ["L", "liter", "liters"],
  ["kWh", "kilowatt hour", "kilowatt hours"], ["kW", "kilowatt", "kilowatts"], ["MW", "megawatt", "megawatts"], ["W", "watt", "watts"], ["mV", "millivolt", "millivolts"], ["kV", "kilovolt", "kilovolts"], ["V", "volt", "volts"],
  ["mA", "milliamp", "milliamps"], ["kJ", "kilojoule", "kilojoules"], ["J", "joule", "joules"], ["kN", "kilonewton", "kilonewtons"], ["N", "newton", "newtons"],
  ["kPa", "kilopascal", "kilopascals"], ["Pa", "pascal", "pascals"], ["atm", "atmosphere", "atmospheres"], ["mol", "mole", "moles"], ["GHz", "gigahertz", "gigahertz"], ["MHz", "megahertz", "megahertz"],
  ["kHz", "kilohertz", "kilohertz"], ["Hz", "hertz", "hertz"], ["ms", "millisecond", "milliseconds"], ["min", "minute", "minutes"], ["hr", "hour", "hours"], ["h", "hour", "hours"], ["s", "second", "seconds"],
  ["kcal", "kilocalorie", "kilocalories"], ["cal", "calorie", "calories"], ["GB", "gigabyte", "gigabytes"], ["MB", "megabyte", "megabytes"], ["KB", "kilobyte", "kilobytes"], ["kB", "kilobyte", "kilobytes"], ["TB", "terabyte", "terabytes"],
  ["m", "meter", "meters"], ["ft", "foot", "feet"], ["in", "inch", "inches"], ["lb", "pound", "pounds"], ["lbs", "pound", "pounds"], ["oz", "ounce", "ounces"], ["K", "kelvin", "kelvin"],
];
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const UNIT_RE = new RegExp("(\\d+(?:[.,]\\d+)?)\\s?(" + UNITS.map((u) => escRe(u[0])).sort((a, b) => b.length - a.length).join("|") + ")(?![\\p{L}\\p{N}])", "gu");
const UNIT_MAP = new Map(UNITS.map((u) => [u[0], u]));
// Units written without a space that are also plain words ("5 in", "3 s", "2 h", "1 m") need the number right before them.
const AMBIGUOUS = new Set(["in", "s", "h", "m", "g", "L", "K", "N", "J", "W", "V", "min"]);

const HEAD_WORDS = "chapter|part|book|section|volume|vol\\.?|act|scene|appendix|unit|lesson|canto|article|stage|level|phase|world war|war|title|schedule|annex|psalm|table|plate";

/**
 * Text as a voice should read it: textbook abbreviations, figure numbers, units,
 * simple maths, Roman numerals in headings, citation brackets.
 * opts: { citations: "skip" | "keep" (default skip), heading: bool (treat a lone Roman numeral as a number) }
 */
export function normalizeForSpeech(text, opts = {}) {
  const skipCites = opts.citations !== "keep";
  let s = String(text ?? "");
  s = s.replace(/[​-‍⁠﻿­]/g, "").replace(/[   ]/g, " ");
  // Citation brackets: [12], [3, 4], [5–7], [12, p. 4]; also superscript citation digits after a word.
  if (skipCites) s = s.replace(/\s?\[(?:\d+[a-z]?(?:\s*[-–,]\s*\d+[a-z]?)*(?:,\s*p+\.\s*\d+(?:[-–]\d+)?)?)\]/g, "");
  // Links: say the site, not the address.
  s = s.replace(/\bhttps?:\/\/(?:www\.)?([^\s/?#]+)[^\s]*/gi, (m, host) => host.replace(/\.$/, ""));
  // Figures, tables, equations, sections: "Fig. 3.2" -> "figure 3 point 2", "Eq. (4)" -> "equation 4"
  const NUMREF = "(\\(?)(\\d+(?:\\.\\d+)*[a-z]?)(\\)?)";
  const REFS = [["figs?\\.", (w) => (/s/i.test(w[3] || "") ? "figures" : "figure")], ["fig(?:ure)?s?", null], ["tab\\.", () => "table"], ["eqn?s?\\.", (w) => (/s\./i.test(w) ? "equations" : "equation")],
    ["ch\\.|chap\\.", () => "chapter"], ["secs?\\.|§§?", (w) => (/s|§§/.test(w.slice(1)) ? "sections" : "section")], ["pp\\.", () => "pages"], ["p\\.", () => "page"],
    ["vols?\\.", (w) => (/s/i.test(w.slice(3)) ? "volumes" : "volume")], ["nos?\\.", (w) => (/s/i.test(w.slice(2)) ? "numbers" : "number")], ["ex\\.", () => "example"], ["thm\\.", () => "theorem"], ["def\\.", () => "definition"], ["prop\\.", () => "proposition"]];
  for (const [abbr, word] of REFS) {
    const re = new RegExp("(^|[^\\p{L}])(" + abbr + ")\\s?" + NUMREF + "((?:\\s*(?:[-–—]|and|to|,)\\s*\\d+(?:\\.\\d+)*[a-z]?)*)", "giu");
    s = s.replace(re, (m, pre, w, _o, num, _c, more) => {
      const label = word ? word(w) : w.toLowerCase().startsWith("fig") ? (/s$/i.test(w) ? "figures" : "figure") : w;
      const rest = more ? more.replace(/\s*[-–—]\s*/g, " to ").replace(/(\d+(?:\.\d+)+)/g, (x) => dotted(x)) : "";
      return `${pre}${label} ${dotted(num)}${rest}`;
    });
  }
  // Latin and common abbreviations.
  const AB = [[/\be\.\s?g\.(?=\s|,|$)/gi, "for example"], [/\bi\.\s?e\.(?=\s|,|$)/gi, "that is"], [/\betc\.(?=\s*[a-z,;:)]|\s*$)/g, "et cetera"], [/\betc\.(?=\s+[A-Z])/g, "et cetera."], [/\bcf\./gi, "compare"],
    [/\bvs\.?(?=\s)/gi, "versus"], [/\bapprox\./gi, "approximately"], [/\bet al\./gi, "et al"], [/\bviz\./gi, "namely"], [/\bca\.\s?(?=\d)/g, "circa "], [/\bN\.B\./g, "note"],
    [/\bDr\.(?=\s[A-Z])/g, "Doctor"], [/\bProf\.(?=\s[A-Z])/g, "Professor"], [/\bSt\.(?=\s[A-Z])/g, "Saint"], [/\bMt\.(?=\s[A-Z])/g, "Mount"], [/\bJr\./g, "Junior"], [/\bSr\.(?=\s|,|$)/g, "Senior"], [/\bibid\./gi, "ibid"]];
  for (const [re, rep] of AB) s = s.replace(re, rep);
  // Roman numerals after heading words: "Chapter IV" -> "Chapter 4", "World War II" -> "World War 2".
  s = s.replace(new RegExp("\\b(" + HEAD_WORDS + ")\\s+([IVXLCDM]+)\\b(?![\\p{L}'])", "giu"), (m, w, r) => { const n = romanToInt(r); return n && (r === r.toUpperCase() || r.length > 1) ? `${w} ${n}` : m; });
  // A heading that is only a Roman numeral ("XII." or "IV The Return"), when the caller says it's a heading.
  if (opts.heading) s = s.replace(/^\s*([IVXLCDM]{1,7})(?=[.:\s]|$)(\.?)/, (m, r, dot) => { const n = romanToInt(r); return n && r !== "I" ? `${n}${dot}` : m; });
  // Maths.
  s = s.replace(/√\s?\(([^)]{1,40})\)/g, " the square root of $1 ").replace(/√\s?(\w+)/g, " the square root of $1").replace(/∛\s?(\w+)/g, " the cube root of $1");
  s = s.replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹⁻ⁿ]+)/g, (m) => {
    const v = [...m].map((c) => SUP[c]).join("");
    return v === "2" ? " squared" : v === "3" ? " cubed" : ` to the power of ${v.replace(/^-/, "minus ")}`;
  });
  s = s.replace(/([₀₁₂₃₄₅₆₇₈₉]+)/g, (m) => " " + [...m].map((c) => SUB[c]).join(""));
  s = s.replace(/(\w)\^\(?(-?\w+)\)?/g, (m, b, e) => `${b}${e === "2" ? " squared" : e === "3" ? " cubed" : " to the power of " + e.replace(/^-/, "minus ")}`);
  s = s.replace(/(\d)\s?°\s?C\b/g, "$1 degrees Celsius").replace(/(\d)\s?°\s?F\b/g, "$1 degrees Fahrenheit").replace(/(\d)\s?°/g, "$1 degrees");
  const OPS = [[/\s?×\s?/g, " times "], [/\s?÷\s?/g, " divided by "], [/\s?≤\s?/g, " is less than or equal to "], [/\s?≥\s?/g, " is greater than or equal to "], [/\s?≠\s?/g, " is not equal to "],
    [/\s?≈\s?/g, " is approximately "], [/\s?±\s?/g, " plus or minus "], [/\s?∓\s?/g, " minus or plus "], [/\s?∞/g, " infinity"], [/\s?→\s?/g, " gives "], [/\s?⇒\s?/g, " implies "], [/\s?∝\s?/g, " is proportional to "],
    [/∑/g, "the sum of "], [/∫/g, "the integral of "], [/∂/g, "partial "], [/∈/g, " in "], [/\s?·\s?(?=\d|\w)/g, " times "],
    [/(\d)\s?\/\s?(\d)/g, "$1 over $2"], [/(\d|\w)\s?<\s?(?=[\w\d-])/g, "$1 is less than "], [/(\d|\w)\s?>\s?(?=[\w\d-])/g, "$1 is greater than "],
    [/(\s|^)[−-](?=\d)/g, "$1minus "], [/(\w)\s?[−]\s?(\w)/g, "$1 minus $2"], [/(\d)\s?\+\s?(\d)/g, "$1 plus $2"], [/\s\+\s/g, " plus "], [/([a-z0-9])\+([a-z0-9(])/gi, "$1 plus $2"],[/\s−\s/g, " minus "],[/(\w)\s*=\s*(?=[\w\d(-])/g, "$1 equals "], [/(\d)\s?%/g, "$1 percent"], [/&/g, " and "]];
  s = s.replace(/[αβγδΔεθλμπρσΣτφωΩ]/g, (c) => ` ${GREEK[c]} `);
  for (const [re, rep] of OPS) s = s.replace(re, rep);
  // Number ranges: "12–15" -> "12 to 15" (en/em dash only; "3-4" can be a score or a code).
  s = s.replace(/(\d)\s?[–—]\s?(\d)/g, "$1 to $2");
  // Units after numbers.
  s = s.replace(UNIT_RE, (m, num, u, off, str) => {
    const def = UNIT_MAP.get(u);
    if (!def) return m;
    if (AMBIGUOUS.has(u)) {
      // Only when the unit is spaced from a number and followed by an end/punctuation or lower-case word, e.g. "5 m long", "in 3 s.", not "1 in 3".
      const after = str.slice(off + m.length);
      if (u === "in" && /^\s+\d/.test(after)) return m;
      if (u === "s" && !/\d\s?s$/.test(m)) return m;
      if (/^[a-z]/i.test(u) && /^\s*[A-Z]/.test(after) && u.length === 1 && u !== "s" && u !== "m" && u !== "g" && u !== "h") return m;
    }
    const one = /^1(?:\.0+)?$/.test(num);
    return `${num} ${one ? def[1] : def[2]}`;
  });
  // Bullets, stray symbols.
  s = s.replace(/^[\s•▪◦‣*-]+(?=\S)/, "").replace(/[•▪◦‣]/g, ",");
  return s.replace(/\s+([,.;:!?])/g, "$1").replace(/\s{2,}/g, " ").trim();
}

// "3.2" -> "3 point 2", "4.1.2" -> "4 point 1 point 2"
function dotted(n) { return String(n).split(".").join(" point "); }

/** Rough word timing inside one segment (Kokoro gives none): [{ charIndex, length, t0, t1 }] as fractions 0..1. */
export function estimateWordTimes(text) {
  const words = [];
  const re = /\S+/g;
  let m, total = 0;
  while ((m = re.exec(text))) {
    const w = m[0];
    const weight = Math.max(1, w.replace(/[^\p{L}\p{N}]/gu, "").length) + (/[,;:]$/.test(w) ? 2.5 : /[.!?]$/.test(w) ? 3.5 : 0.6);
    words.push({ charIndex: m.index, length: w.length, weight });
    total += weight;
  }
  let acc = 0;
  return words.map((w) => { const t0 = acc / total; acc += w.weight; return { charIndex: w.charIndex, length: w.length, t0, t1: acc / total }; });
}
