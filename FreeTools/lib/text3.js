// FreeTools round 3 (text3): pure helpers for the text tools: line operations,
// word frequency, readability formulas, Morse, NATO alphabet, Braille (grade 1),
// fancy Unicode text, Unicode inspection, text tables, HTML → Markdown and text
// clean-up. No DOM, so everything is tested in tests/text3.test.mjs.

/* ================================================================== lines */
const collator = new Intl.Collator(undefined, { numeric: false, sensitivity: "base" });
const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const leadNum = (s) => { const m = /-?\d+(?:[.,]\d+)?/.exec(s); return m ? Number(m[0].replace(",", ".")) : NaN; };
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const splitLines = (t) => String(t).replace(/\r\n?/g, "\n").split("\n");

// op: sort | sortDesc | natural | numeric | length | reverse | dedupe | shuffle | trim | removeEmpty |
//     number | keep | remove | prefix | join | split
// opts: { icase, arg (filter text / prefix / separator), suffix, regex, rand }
export function lineOp(text, op, opts = {}) {
  const { icase = true, arg = "", suffix = "", regex = false, rand = Math.random } = opts;
  let L = splitLines(text);
  switch (op) {
    case "sort": return L.sort((a, b) => (icase ? collator.compare(a, b) : a < b ? -1 : a > b ? 1 : 0)).join("\n");
    case "sortDesc": return L.sort((a, b) => (icase ? collator.compare(b, a) : a < b ? 1 : a > b ? -1 : 0)).join("\n");
    case "natural": return L.sort((a, b) => natural.compare(a, b)).join("\n");
    case "numeric": return L.sort((a, b) => { const x = leadNum(a), y = leadNum(b); if (isNaN(x) && isNaN(y)) return 0; if (isNaN(x)) return 1; if (isNaN(y)) return -1; return x - y; }).join("\n");
    case "length": return L.sort((a, b) => [...a].length - [...b].length).join("\n");
    case "reverse": return L.reverse().join("\n");
    case "dedupe": { const seen = new Set(); return L.filter((l) => { const k = icase ? l.toLowerCase() : l; if (seen.has(k)) return false; seen.add(k); return true; }).join("\n"); }
    case "shuffle": for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L.join("\n");
    case "trim": return L.map((l) => l.trim()).join("\n");
    case "removeEmpty": return L.filter((l) => l.trim()).join("\n");
    case "number": { const w = String(L.length).length; return L.map((l, i) => `${String(i + 1).padStart(w, " ")}. ${l}`).join("\n"); }
    case "unnumber": return L.map((l) => l.replace(/^\s*\d+[.):]\s*/, "")).join("\n");
    case "keep": case "remove": {
      if (!arg) return L.join("\n");
      const re = new RegExp(regex ? arg : escRe(arg), icase ? "iu" : "u");
      return L.filter((l) => re.test(l) === (op === "keep")).join("\n");
    }
    case "prefix": return L.map((l) => arg + l + suffix).join("\n");
    case "join": return L.filter((l) => l.trim() !== "").map((l) => arg + l.trim() + suffix).join(opts.sep ?? ", ");
    case "split": { const sep = opts.sep ?? ","; if (!sep) return L.join("\n"); return L.join("\n").split(sep).map((s) => s.trim()).filter(Boolean).map((s) => s.replace(new RegExp("^" + escRe(arg)), "").replace(new RegExp(escRe(suffix) + "$"), "")).join("\n"); }
    default: throw new Error("Unknown line operation " + op);
  }
}

/* ========================================================= word frequency */
export const STOP_WORDS = new Set(("a about above after again against all am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves " +
  "i'm it's don't can't won't isn't i've you're that's there's let's also").split(/\s+/));
export function words(text) { return String(text).toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.map((w) => w.replace(/’/g, "'").replace(/['-]+$/, "")) || []; }
// → [[term, count]] sorted by count desc then term.
export function wordFreq(text, { n = 1, hideStop = true, minLen = 1 } = {}) {
  const ws = words(text);
  const m = new Map();
  for (let i = 0; i + n <= ws.length; i++) {
    const g = ws.slice(i, i + n);
    if (hideStop && (n === 1 ? STOP_WORDS.has(g[0]) : STOP_WORDS.has(g[0]) || STOP_WORDS.has(g[n - 1]))) continue;
    if (n === 1 && g[0].length < minLen) continue;
    const k = g.join(" ");
    m.set(k, (m.get(k) || 0) + 1);
  }
  return [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

/* ============================================================ readability */
export function syllables(word) {
  let w = String(word).toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|[^laeiouydt]ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = w.match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : 1);
}
export function sentences(text) {
  const t = String(text).replace(/\r\n?/g, "\n");
  const out = [];
  const re = /[^.!?…\n]+(?:[.!?…]+["'”’)\]]*|\n|$)/g;
  let m;
  while ((m = re.exec(t))) { if (m[0] === "") { re.lastIndex++; continue; } if (m[0].trim()) out.push({ text: m[0], start: m.index }); }
  return out;
}
export function readability(text) {
  const sents = sentences(text).map((s) => {
    const ws = s.text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [];
    const syl = ws.reduce((a, w) => a + syllables(w), 0);
    const complex = ws.filter((w) => syllables(w) >= 3 && !/^[A-Z]/.test(w)).length;
    return { ...s, words: ws.length, syllables: syl, complex };
  }).filter((s) => s.words > 0);
  const W = sents.reduce((a, s) => a + s.words, 0), S = sents.length || 0;
  if (!W) return null;
  const syl = sents.reduce((a, s) => a + s.syllables, 0);
  const complex = sents.reduce((a, s) => a + s.complex, 0);
  const letters = (String(text).match(/[\p{L}\p{N}]/gu) || []).length;
  const wps = W / S, spw = syl / W;
  const r = (x) => Math.round(x * 10) / 10;
  return {
    words: W, sentences: S, syllables: syl, complex, letters,
    wordsPerSentence: wps, syllablesPerWord: spw,
    fleschRE: r(206.835 - 1.015 * wps - 84.6 * spw),
    fkGrade: r(0.39 * wps + 11.8 * spw - 15.59),
    fog: r(0.4 * (wps + (100 * complex) / W)),
    smog: r(1.043 * Math.sqrt((complex * 30) / S) + 3.1291),
    coleman: r(0.0588 * ((letters / W) * 100) - 0.296 * ((S / W) * 100) - 15.8),
    ari: r(4.71 * (letters / W) + 0.5 * wps - 21.43),
    list: sents,
  };
}
export function fleschLabel(s) {
  return s >= 90 ? "Very easy (age 11)" : s >= 80 ? "Easy" : s >= 70 ? "Fairly easy" : s >= 60 ? "Plain English (age 13-15)" : s >= 50 ? "Fairly difficult" : s >= 30 ? "Difficult (college)" : "Very difficult (graduate)";
}

/* ================================================================== morse */
export const MORSE = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--",
  N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
  0: "-----", 1: ".----", 2: "..---", 3: "...--", 4: "....-", 5: ".....", 6: "-....", 7: "--...", 8: "---..", 9: "----.",
  ".": ".-.-.-", ",": "--..--", "?": "..--..", "'": ".----.", "!": "-.-.--", "/": "-..-.", "(": "-.--.", ")": "-.--.-", "&": ".-...",
  ":": "---...", ";": "-.-.-.", "=": "-...-", "+": ".-.-.", "-": "-....-", _: "..--.-", '"': ".-..-.", $: "...-..-", "@": ".--.-.",
};
const MORSE_REV = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
export function toMorse(text) {
  return String(text).toUpperCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').trim().split(/\s+/)
    .map((w) => [...w].map((c) => MORSE[c]).filter(Boolean).join(" ")).filter(Boolean).join(" / ");
}
export function fromMorse(code) {
  return String(code).replace(/[—–_]/g, "-").replace(/[·•]/g, ".").trim().split(/\s*[/|]\s*|\s{3,}/)
    .map((w) => w.split(/\s+/).filter(Boolean).map((c) => MORSE_REV[c] ?? "�").join("")).join(" ");
}
export const looksLikeMorse = (s) => /^[\s.\-·•—–_/|]+$/.test(s) && /[.\-·•—–_]/.test(s);
// On/off schedule in units (1 unit = 1.2/wpm s). Optional Farnsworth spacing (fwpm < wpm).
export function morseTiming(code, wpm = 18, fwpm = wpm) {
  const unit = 1.2 / wpm;
  const fUnit = fwpm < wpm ? (60 / fwpm - 31 * unit) / 19 : unit; // stretched gaps
  const out = [];
  const words = String(code).trim().split(/\s*\/\s*/);
  words.forEach((w, wi) => {
    const letters = w.split(/\s+/).filter(Boolean);
    letters.forEach((l, li) => {
      [...l].forEach((s, si) => {
        out.push({ on: true, dur: (s === "-" ? 3 : 1) * unit });
        if (si < l.length - 1) out.push({ on: false, dur: unit });
      });
      if (li < letters.length - 1) out.push({ on: false, dur: 3 * fUnit });
    });
    if (wi < words.length - 1) out.push({ on: false, dur: 7 * fUnit });
  });
  return out;
}

/* =================================================================== NATO */
export const NATO = {
  A: "Alfa", B: "Bravo", C: "Charlie", D: "Delta", E: "Echo", F: "Foxtrot", G: "Golf", H: "Hotel", I: "India", J: "Juliett", K: "Kilo", L: "Lima", M: "Mike",
  N: "November", O: "Oscar", P: "Papa", Q: "Quebec", R: "Romeo", S: "Sierra", T: "Tango", U: "Uniform", V: "Victor", W: "Whiskey", X: "X-ray", Y: "Yankee", Z: "Zulu",
  0: "Zero", 1: "One", 2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six", 7: "Seven", 8: "Eight", 9: "Nine",
  ".": "Stop", ",": "Comma", "-": "Dash", "/": "Slash", "@": "At", "&": "And", "+": "Plus", "?": "Question mark", "!": "Exclamation mark", "#": "Hash", "_": "Underscore", ":": "Colon",
};
export const NATO_SAY = { 3: "Tree", 5: "Fife", 9: "Niner" }; // ICAO radio pronunciation
// → [{ ch, word }] (word null for unknown; ch " " for spaces)
export function toNato(text, { icao = false } = {}) {
  const out = [];
  for (const c of String(text).normalize("NFD").replace(/\p{M}/gu, "")) {
    if (/\s/.test(c)) { if (out.length && out[out.length - 1].ch !== " ") out.push({ ch: " ", word: null }); continue; }
    const u = c.toUpperCase();
    out.push({ ch: c, word: (icao && NATO_SAY[u]) || NATO[u] || null });
  }
  while (out.length && out[out.length - 1].ch === " ") out.pop();
  return out;
}
export const natoString = (text, opts) => toNato(text, opts).map((x) => (x.ch === " " ? "/" : x.word ?? x.ch)).join(" ");
export function fromNato(text) {
  const rev = new Map();
  for (const [k, v] of Object.entries(NATO)) rev.set(v.toLowerCase(), k);
  for (const [k, v] of Object.entries(NATO_SAY)) rev.set(v.toLowerCase(), k);
  rev.set("alpha", "A"); rev.set("juliet", "J"); rev.set("xray", "X"); rev.set("whisky", "W");
  return String(text).split(/\s*\/\s*|\n/).map((w) => w.split(/[\s,]+/).filter(Boolean).map((t) => { const k = t.toLowerCase().replace(/[^a-z-]/g, ""); return rev.get(k) ?? rev.get(k.replace(/-/g, "")) ?? ""; }).join("")).join(" ").trim();
}

/* ================================================================ braille */
// Unified English Braille, grade 1 (uncontracted) subset.
const BR_LET = "⠁⠃⠉⠙⠑⠋⠛⠓⠊⠚⠅⠇⠍⠝⠕⠏⠟⠗⠎⠞⠥⠧⠺⠭⠽⠵";
const BR_PUNCT = { ",": "⠂", ";": "⠆", ":": "⠒", ".": "⠲", "!": "⠖", "?": "⠦", "'": "⠄", "-": "⠤", "/": "⠸⠌", "(": "⠐⠣", ")": "⠐⠜", '"': "⠠⠶", "@": "⠈⠁", "&": "⠈⠯", "+": "⠐⠖", "=": "⠐⠶", "*": "⠐⠔", "%": "⠨⠴", "$": "⠈⠎", "#": "⠸⠹" };
export const BR = { cap: "⠠", num: "⠼", letter: "⠰" };
const letterCell = (c) => BR_LET[c.charCodeAt(0) - 97];
const digitCell = (d) => BR_LET[(d === "0" ? 10 : +d) - 1];
export function toBraille(text) {
  const src = String(text).normalize("NFD").replace(/\p{M}/gu, "").replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
  let out = "", i = 0, numMode = false;
  while (i < src.length) {
    const c = src[i];
    if (/\d/.test(c)) { if (!numMode) { out += BR.num; numMode = true; } out += digitCell(c); i++; continue; }
    if (numMode && (c === "." || c === ",") && /\d/.test(src[i + 1] || "")) { out += c === "." ? "⠲" : "⠂"; i++; continue; }
    if (/[A-Za-z]/.test(c)) {
      if (numMode && /[a-jA-J]/.test(c)) out += BR.letter;
      numMode = false;
      // whole word in capitals (2+ letters) → ⠠⠠
      const word = /^[A-Za-z]+/.exec(src.slice(i))[0];
      if (word.length >= 2 && word === word.toUpperCase() && /^[A-Z]/.test(c)) { out += BR.cap + BR.cap + [...word.toLowerCase()].map(letterCell).join(""); i += word.length; continue; }
      out += (c !== c.toLowerCase() ? BR.cap : "") + letterCell(c.toLowerCase()); i++; continue;
    }
    numMode = false;
    if (c === "\n") { out += "\n"; i++; continue; }
    if (/\s/.test(c)) { out += " "; i++; continue; }
    out += BR_PUNCT[c] ?? c; i++;
  }
  return out;
}
export function fromBraille(br) {
  const multi = Object.entries(BR_PUNCT).filter(([, v]) => v.length === 2).map(([k, v]) => [v, k]);
  const single = new Map(Object.entries(BR_PUNCT).filter(([, v]) => v.length === 1).map(([k, v]) => [v, k]));
  const s = [...String(br).replace(/\u2800/g, " ")];
  let out = "", numMode = false, capNext = false, capWord = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i], pair = c + (s[i + 1] || "");
    if (/\s/.test(c)) { out += c; numMode = capWord = capNext = false; continue; }
    if (c === BR.num) { numMode = true; continue; }
    if (c === BR.letter) { numMode = false; continue; }
    const mp = multi.find(([v]) => v === pair);
    if (mp && !(c === BR.cap && BR_LET.includes(s[i + 1]))) { out += mp[1]; i++; continue; }
    if (c === BR.cap) { if (s[i + 1] === BR.cap) { capWord = true; i++; } else capNext = true; continue; }
    const li = BR_LET.indexOf(c);
    if (li >= 0) {
      if (numMode && li < 10) { out += li === 9 ? "0" : String(li + 1); continue; }
      numMode = false;
      const ch = String.fromCharCode(97 + li);
      out += capWord || capNext ? ch.toUpperCase() : ch; capNext = false; continue;
    }
    if (numMode && (c === "⠲" || c === "⠂") && BR_LET.indexOf(s[i + 1]) >= 0 && BR_LET.indexOf(s[i + 1]) < 10) { out += c === "⠲" ? "." : ","; continue; }
    numMode = false;
    out += single.get(c) ?? c;
  }
  return out;
}

/* ============================================================= fancy text */
const MATH = { // [upper A, lower a, digit 0 or null]
  bold: [0x1d400, 0x1d41a, 0x1d7ce], italic: [0x1d434, 0x1d44e, null], boldItalic: [0x1d468, 0x1d482, null],
  script: [0x1d49c, 0x1d4b6, null], boldScript: [0x1d4d0, 0x1d4ea, null], fraktur: [0x1d504, 0x1d51e, null],
  doubleStruck: [0x1d538, 0x1d552, 0x1d7d8], boldFraktur: [0x1d56c, 0x1d586, null], sans: [0x1d5a0, 0x1d5ba, 0x1d7e2],
  sansBold: [0x1d5d4, 0x1d5ee, 0x1d7ec], sansItalic: [0x1d608, 0x1d622, null], sansBoldItalic: [0x1d63c, 0x1d656, null],
  mono: [0x1d670, 0x1d68a, 0x1d7f6],
};
// Letters that already existed in Unicode's Letterlike Symbols block, so the math block has holes.
const HOLES = {
  italic: { h: "ℎ" },
  script: { B: "ℬ", E: "ℰ", F: "ℱ", H: "ℋ", I: "ℐ", L: "ℒ", M: "ℳ", R: "ℛ", e: "ℯ", g: "ℊ", o: "ℴ" },
  fraktur: { C: "ℭ", H: "ℌ", I: "ℑ", R: "ℜ", Z: "ℨ" },
  doubleStruck: { C: "ℂ", H: "ℍ", N: "ℕ", P: "ℙ", Q: "ℚ", R: "ℝ", Z: "ℤ" },
};
const mapChars = (text, f) => [...String(text)].map((c) => f(c) ?? c).join("");
function mathStyle(name) {
  const [U, l, d] = MATH[name], holes = HOLES[name] || {};
  return (t) => mapChars(t, (c) => {
    if (holes[c]) return holes[c];
    const k = c.charCodeAt(0);
    if (k >= 65 && k <= 90) return String.fromCodePoint(U + k - 65);
    if (k >= 97 && k <= 122) return String.fromCodePoint(l + k - 97);
    if (d && k >= 48 && k <= 57) return String.fromCodePoint(d + k - 48);
    return null;
  });
}
const SMALL_CAPS = "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ";
const FLIP = { a: "ɐ", b: "q", c: "ɔ", d: "p", e: "ǝ", f: "ɟ", g: "ƃ", h: "ɥ", i: "ᴉ", j: "ɾ", k: "ʞ", l: "l", m: "ɯ", n: "u", o: "o", p: "d", q: "b", r: "ɹ", s: "s", t: "ʇ", u: "n", v: "ʌ", w: "ʍ", x: "x", y: "ʎ", z: "z",
  A: "∀", B: "ᗺ", C: "Ɔ", D: "ᗡ", E: "Ǝ", F: "Ⅎ", G: "⅁", H: "H", I: "I", J: "ſ", K: "ꓘ", L: "˥", M: "W", N: "N", O: "O", P: "Ԁ", Q: "Ό", R: "ᴚ", S: "S", T: "⊥", U: "∩", V: "Λ", W: "M", X: "X", Y: "⅄", Z: "Z",
  1: "Ɩ", 2: "ᄅ", 3: "Ɛ", 4: "ㄣ", 5: "ϛ", 6: "9", 7: "ㄥ", 8: "8", 9: "6", 0: "0", ".": "˙", ",": "'", "'": ",", '"': "„", "?": "¿", "!": "¡", "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<", _: "‾", "&": "⅋", ";": "؛" };
const comb = (mark) => (t) => [...String(t)].map((c) => (/\s/.test(c) ? c : c + mark)).join("");
const ZALGO = ["\u0300", "\u0301", "\u0302", "\u0303", "\u0308", "\u030a", "\u030b", "\u030c", "\u0310", "\u0311", "\u0312", "\u031b", "\u0323", "\u0324", "\u0325", "\u0326", "\u0329", "\u032a", "\u032b", "\u0330", "\u0331", "\u0334", "\u0335", "\u0346", "\u034a", "\u0352", "\u0357", "\u035b"];
export const FANCY = [
  ["bold", "Bold", mathStyle("bold")], ["italic", "Italic", mathStyle("italic")], ["boldItalic", "Bold italic", mathStyle("boldItalic")],
  ["sans", "Sans", mathStyle("sans")], ["sansBold", "Sans bold", mathStyle("sansBold")], ["sansItalic", "Sans italic", mathStyle("sansItalic")], ["sansBoldItalic", "Sans bold italic", mathStyle("sansBoldItalic")],
  ["script", "Script", mathStyle("script")], ["boldScript", "Bold script", mathStyle("boldScript")],
  ["fraktur", "Gothic (Fraktur)", mathStyle("fraktur")], ["boldFraktur", "Bold gothic", mathStyle("boldFraktur")],
  ["doubleStruck", "Double-struck", mathStyle("doubleStruck")], ["mono", "Monospace", mathStyle("mono")],
  ["circled", "Circled", (t) => mapChars(t, (c) => { const k = c.charCodeAt(0); if (k >= 65 && k <= 90) return String.fromCodePoint(0x24b6 + k - 65); if (k >= 97 && k <= 122) return String.fromCodePoint(0x24d0 + k - 97); if (c === "0") return "⓪"; if (k >= 49 && k <= 57) return String.fromCodePoint(0x2460 + k - 49); return null; })],
  ["negCircled", "Negative circled", (t) => mapChars(t, (c) => { const k = c.toUpperCase().charCodeAt(0); if (k >= 65 && k <= 90) return String.fromCodePoint(0x1f150 + k - 65); if (c === "0") return "⓿"; if (/[1-9]/.test(c)) return String.fromCodePoint(0x2776 + +c - 1); return null; })],
  ["squared", "Squared", (t) => mapChars(t, (c) => { const k = c.toUpperCase().charCodeAt(0); return k >= 65 && k <= 90 ? String.fromCodePoint(0x1f130 + k - 65) : null; })],
  ["negSquared", "Negative squared", (t) => mapChars(t, (c) => { const k = c.toUpperCase().charCodeAt(0); return k >= 65 && k <= 90 ? String.fromCodePoint(0x1f170 + k - 65) : null; })],
  ["fullwidth", "Fullwidth", (t) => mapChars(t, (c) => { const k = c.charCodeAt(0); if (c === " ") return "\u3000"; return k >= 0x21 && k <= 0x7e ? String.fromCharCode(k + 0xfee0) : null; })],
  ["smallCaps", "Small caps", (t) => mapChars(t, (c) => { const k = c.toLowerCase().charCodeAt(0); return k >= 97 && k <= 122 ? SMALL_CAPS[k - 97] : null; })],
  ["upsideDown", "Upside down", (t) => [...mapChars(t, (c) => FLIP[c] ?? null)].reverse().join("")],
  ["strike", "Strikethrough", comb("\u0336")], ["underline", "Underline", comb("\u0332")], ["slash", "Slashed", comb("\u0338")],
  ["zalgo", "Glitch (zalgo)", (t, rand = Math.random) => [...String(t)].map((c) => (/\s/.test(c) ? c : c + Array.from({ length: 1 + Math.floor(rand() * 3) }, () => ZALGO[Math.floor(rand() * ZALGO.length)]).join(""))).join("")],
];
export const fancy = (style, text, rand) => { const f = FANCY.find((x) => x[0] === style); if (!f) throw new Error("Unknown style"); return f[2](text, rand); };

/* ================================================================ unicode */
const CATS = [["Lu", "Uppercase letter"], ["Ll", "Lowercase letter"], ["Lt", "Titlecase letter"], ["Lm", "Modifier letter"], ["Lo", "Other letter"],
  ["Mn", "Combining mark"], ["Mc", "Spacing mark"], ["Me", "Enclosing mark"], ["Nd", "Digit"], ["Nl", "Letter number"], ["No", "Other number"],
  ["Pc", "Connector punctuation"], ["Pd", "Dash"], ["Ps", "Open punctuation"], ["Pe", "Close punctuation"], ["Pi", "Initial quote"], ["Pf", "Final quote"], ["Po", "Other punctuation"],
  ["Sm", "Math symbol"], ["Sc", "Currency symbol"], ["Sk", "Modifier symbol"], ["So", "Other symbol"], ["Zs", "Space"], ["Zl", "Line separator"], ["Zp", "Paragraph separator"],
  ["Cc", "Control"], ["Cf", "Format (invisible)"], ["Cs", "Surrogate"], ["Co", "Private use"], ["Cn", "Unassigned"]].map(([c, n]) => [c, n, new RegExp(`^\\p{${c}}$`, "u")]);
export function category(ch) { for (const [c, n, re] of CATS) if (re.test(ch)) return { code: c, name: n }; return { code: "Cn", name: "Unassigned" }; }
export const NAMES = {
  0x09: "CHARACTER TABULATION", 0x0a: "LINE FEED", 0x0d: "CARRIAGE RETURN", 0x20: "SPACE", 0xa0: "NO-BREAK SPACE", 0xad: "SOFT HYPHEN", 0x34f: "COMBINING GRAPHEME JOINER",
  0x61c: "ARABIC LETTER MARK", 0x115f: "HANGUL CHOSEONG FILLER", 0x1160: "HANGUL JUNGSEONG FILLER", 0x180e: "MONGOLIAN VOWEL SEPARATOR",
  0x2000: "EN QUAD", 0x2001: "EM QUAD", 0x2002: "EN SPACE", 0x2003: "EM SPACE", 0x2004: "THREE-PER-EM SPACE", 0x2005: "FOUR-PER-EM SPACE", 0x2006: "SIX-PER-EM SPACE",
  0x2007: "FIGURE SPACE", 0x2008: "PUNCTUATION SPACE", 0x2009: "THIN SPACE", 0x200a: "HAIR SPACE", 0x200b: "ZERO WIDTH SPACE", 0x200c: "ZERO WIDTH NON-JOINER",
  0x200d: "ZERO WIDTH JOINER", 0x200e: "LEFT-TO-RIGHT MARK", 0x200f: "RIGHT-TO-LEFT MARK", 0x2028: "LINE SEPARATOR", 0x2029: "PARAGRAPH SEPARATOR",
  0x202a: "LEFT-TO-RIGHT EMBEDDING", 0x202b: "RIGHT-TO-LEFT EMBEDDING", 0x202c: "POP DIRECTIONAL FORMATTING", 0x202d: "LEFT-TO-RIGHT OVERRIDE", 0x202e: "RIGHT-TO-LEFT OVERRIDE",
  0x202f: "NARROW NO-BREAK SPACE", 0x205f: "MEDIUM MATHEMATICAL SPACE", 0x2060: "WORD JOINER", 0x2061: "FUNCTION APPLICATION", 0x2062: "INVISIBLE TIMES",
  0x2063: "INVISIBLE SEPARATOR", 0x2064: "INVISIBLE PLUS", 0x2066: "LEFT-TO-RIGHT ISOLATE", 0x2067: "RIGHT-TO-LEFT ISOLATE", 0x2068: "FIRST STRONG ISOLATE",
  0x2069: "POP DIRECTIONAL ISOLATE", 0x3000: "IDEOGRAPHIC SPACE", 0x3164: "HANGUL FILLER", 0xfe0e: "VARIATION SELECTOR-15 (text)", 0xfe0f: "VARIATION SELECTOR-16 (emoji)",
  0xfeff: "ZERO WIDTH NO-BREAK SPACE (BOM)", 0xfffc: "OBJECT REPLACEMENT CHARACTER", 0xfffd: "REPLACEMENT CHARACTER", 0xffa0: "HALFWIDTH HANGUL FILLER",
};
const ODD_SPACE = /[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/;
export function isInvisible(cp) {
  if (cp === 0x09 || cp === 0x0a || cp === 0x0d || cp === 0x20) return false;
  if ([0x115f, 0x1160, 0x3164, 0xffa0, 0x180e, 0x34f, 0xad].includes(cp)) return true;
  if (cp >= 0xfe00 && cp <= 0xfe0f) return true;
  const ch = String.fromCodePoint(cp);
  return /^[\p{Cf}\p{Cc}\p{Zl}\p{Zp}]$/u.test(ch) || ODD_SPACE.test(ch);
}
export function utf8Bytes(ch) { return [...new TextEncoder().encode(ch)]; }
export function utf16Units(ch) { const out = []; for (let i = 0; i < ch.length; i++) out.push(ch.charCodeAt(i)); return out; }
const hex = (n, w = 4) => n.toString(16).toUpperCase().padStart(w, "0");
export function inspectChar(ch) {
  const cp = ch.codePointAt(0);
  const cat = category(ch);
  return {
    ch, cp, code: "U+" + hex(cp), cat: cat.code, catName: cat.name, name: NAMES[cp] || "",
    utf8: utf8Bytes(ch).map((b) => hex(b, 2)).join(" "), utf16: utf16Units(ch).map((u) => hex(u)).join(" "),
    html: `&#x${hex(cp, 1)};`, js: cp > 0xffff ? `\\u{${hex(cp, 1)}}` : `\\u${hex(cp)}`, css: `\\${hex(cp, 1)}`,
    invisible: isInvisible(cp), oddSpace: ODD_SPACE.test(ch),
  };
}
// Count invisible / unusual-space characters in any amount of text without inspecting each one.
const INVIS_RE = /[\p{Cf}\p{Cc}\p{Zl}\p{Zp}   -   　ᅟᅠㅤﾠ᠎͏­︀-️]/gu;
export function countInvisible(text) { let n = 0; for (const m of String(text).matchAll(INVIS_RE)) if (m[0] !== "\t" && m[0] !== "\n" && m[0] !== "\r") n++; return n; }
export function countCodePoints(text) { let n = 0; for (const _ of String(text)) n++; return n; }
export const inspect = (text, max = Infinity) => { const out = []; for (const ch of String(text)) { if (out.length >= max) break; out.push(inspectChar(ch)); } return out; };
// Remove invisible characters; odd spaces become normal spaces. Emoji joiners (ZWJ, VS16) next to pictographs are kept.
export function cleanInvisible(text, { keepEmoji = true } = {}) {
  const cps = [...String(text)];
  return cps.map((c, i) => {
    const cp = c.codePointAt(0);
    if (!isInvisible(cp)) return c;
    if (ODD_SPACE.test(c)) return " ";
    if (cp === 0x0a || cp === 0x0d || cp === 0x09) return c;
    if (keepEmoji && (cp === 0x200d || cp === 0xfe0f || cp === 0xfe0e) && /\p{Extended_Pictographic}/u.test(cps[i - 1] || "")) return c;
    return "";
  }).join("");
}

/* ================================================================= tables */
// Parse cells pasted from a spreadsheet (tabs) or CSV / semicolon / pipe text.
export function parseCells(text) {
  const t = String(text).replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  if (!t.trim()) return [];
  if (isMarkdownTable(t)) return markdownToRows(t);
  const first = t.split("\n")[0];
  const delim = first.includes("\t") ? "\t" : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"' && cell === "") q = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  row.push(cell); rows.push(row);
  return rows.map((r) => r.map((c) => c.trim()));
}
export const isMarkdownTable = (t) => { const L = String(t).trim().split("\n"); return L.length >= 2 && L[0].includes("|") && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(L[1]); };
export function markdownToRows(t) {
  const L = String(t).trim().split("\n").filter((l) => l.trim());
  const cells = (r) => r.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
  return [cells(L[0]), ...L.slice(2).map(cells)];
}
const wlen = (s) => [...String(s)].length;
// Math.max(...list) overflows the call stack on very long lists (100k+ rows).
export const maxOf = (list, start = -Infinity) => { let m = start; for (const x of list) if (x > m) m = x; return m; };
const pad = (s, w, a) => { const d = w - wlen(s); if (d <= 0) return s; if (a === "right") return " ".repeat(d) + s; if (a === "center") return " ".repeat(d >> 1) + s + " ".repeat(d - (d >> 1)); return s + " ".repeat(d); };
const htmlEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// style: markdown | ascii | box | html | wiki | latex | csv | tsv
export function renderTable(rows, { style = "markdown", align = "left", header = true } = {}) {
  if (!rows.length) return "";
  const n = maxOf(rows.map((r) => r.length), 0);
  const R = rows.map((r) => Array.from({ length: n }, (_, i) => String(r[i] ?? "").replace(/\n/g, " ")));
  const W = Array.from({ length: n }, (_, i) => maxOf(R.map((r) => wlen(r[i])), style === "markdown" ? 3 : 1));
  if (style === "markdown") {
    const esc = R.map((r) => r.map((c) => c.replace(/\|/g, "\\|")));
    const W2 = Array.from({ length: n }, (_, i) => maxOf(esc.map((r) => wlen(r[i])), 3));
    const line = (r) => "| " + r.map((c, i) => pad(c, W2[i], align)).join(" | ") + " |";
    const sep = "| " + W2.map((w) => (align === "center" ? ":" + "-".repeat(w - 2) + ":" : align === "right" ? "-".repeat(w - 1) + ":" : "-".repeat(w))).join(" | ") + " |";
    const head = header ? esc[0] : W2.map(() => "");
    const body = header ? esc.slice(1) : esc;
    return [line(head), sep, ...body.map(line)].join("\n");
  }
  if (style === "ascii" || style === "box") {
    const B = style === "box" ? { h: "─", v: "│", tl: "┌", tm: "┬", tr: "┐", ml: "├", mm: "┼", mr: "┤", bl: "└", bm: "┴", br: "┘" } : { h: "-", v: "|", tl: "+", tm: "+", tr: "+", ml: "+", mm: "+", mr: "+", bl: "+", bm: "+", br: "+" };
    const rule = (l, m, r) => l + W.map((w) => B.h.repeat(w + 2)).join(m) + r;
    const line = (r) => B.v + r.map((c, i) => " " + pad(c, W[i], align) + " ").join(B.v) + B.v;
    const out = [rule(B.tl, B.tm, B.tr)];
    R.forEach((r, i) => { out.push(line(r)); if (header && i === 0 && R.length > 1) out.push(rule(B.ml, B.mm, B.mr)); });
    out.push(rule(B.bl, B.bm, B.br));
    return out.join("\n");
  }
  if (style === "html") {
    const st = align === "left" ? "" : ` style="text-align:${align}"`;
    const tr = (r, tag) => "    <tr>" + r.map((c) => `<${tag}${st}>${htmlEsc(c)}</${tag}>`).join("") + "</tr>";
    const out = ["<table>"];
    if (header) out.push("  <thead>", tr(R[0], "th"), "  </thead>");
    out.push("  <tbody>", ...(header ? R.slice(1) : R).map((r) => tr(r, "td")), "  </tbody>", "</table>");
    return out.join("\n");
  }
  if (style === "wiki") {
    const st = align === "left" ? "" : `style="text-align:${align}" | `;
    const out = ['{| class="wikitable"'];
    R.forEach((r, i) => { if (i) out.push("|-"); out.push((header && i === 0 ? "! " : "| ") + r.map((c) => st + c).join(header && i === 0 ? " !! " : " || ")); });
    out.push("|}");
    return out.join("\n");
  }
  if (style === "latex") {
    const a = align[0];
    const esc = (s) => s.replace(/([&%$#_{}])/g, "\\$1").replace(/~/g, "\\textasciitilde{}").replace(/\^/g, "\\textasciicircum{}");
    const out = [`\\begin{tabular}{${"|" + Array(n).fill(a).join("|") + "|"}}`, "\\hline"];
    R.forEach((r, i) => { out.push(r.map(esc).join(" & ") + " \\\\"); if (header && i === 0) out.push("\\hline"); });
    out.push("\\hline", "\\end{tabular}");
    return out.join("\n");
  }
  if (style === "csv" || style === "tsv") {
    const d = style === "csv" ? "," : "\t";
    return R.map((r) => r.map((c) => (style === "csv" && /[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(d)).join("\n");
  }
  throw new Error("Unknown table style");
}

/* ========================================================= HTML → Markdown */
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "©", reg: "®", trade: "™", mdash: "—", ndash: "–", hellip: "…", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", middot: "·", euro: "€", pound: "£", yen: "¥", cent: "¢", deg: "°", times: "×", divide: "÷", laquo: "«", raquo: "»", sect: "§", para: "¶", eacute: "é", egrave: "è", aacute: "á", agrave: "à", ouml: "ö", uuml: "ü", auml: "ä", szlig: "ß", ccedil: "ç", ntilde: "ñ" };
export function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);?/gi, (m, e) => {
    if (e[0] === "#") { const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(n); } catch { return m; } }
    const v = ENT[e] ?? ENT[e.toLowerCase()];
    return v !== undefined && (m.endsWith(";") || ["amp", "lt", "gt", "nbsp", "quot"].includes(e)) ? v : m;
  });
}
const VOID = new Set(["br", "hr", "img", "input", "meta", "link", "area", "base", "col", "embed", "source", "track", "wbr"]);
const SKIP = new Set(["script", "style", "head", "title", "noscript", "template", "svg", "iframe", "object", "button", "select", "textarea"]);
function attrs(s) {
  const out = {};
  const re = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m;
  while ((m = re.exec(s))) out[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  return out;
}
export function parseHTML(html) {
  const root = { tag: "#root", attrs: {}, children: [] };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/\s*([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+)|</gi;
  let m;
  const top = () => stack[stack.length - 1];
  const src = String(html);
  while ((m = re.exec(src))) {
    if (m[1]) { // close tag
      const t = m[1].toLowerCase();
      const i = stack.map((n) => n.tag).lastIndexOf(t);
      if (i > 0) stack.length = i;
    } else if (m[2]) {
      const t = m[2].toLowerCase();
      if (SKIP.has(t) && !/\/\s*$/.test(m[3])) { // skip until its closing tag
        const end = new RegExp(`</\\s*${t}\\s*>`, "gi");
        end.lastIndex = re.lastIndex;
        const e = end.exec(src);
        re.lastIndex = e ? e.index + e[0].length : src.length;
        continue;
      }
      const closeUpTo = (targets, barriers) => { for (let i = stack.length - 1; i > 0; i--) { if (barriers.includes(stack[i].tag)) return; if (targets.includes(stack[i].tag)) { stack.length = i; return; } } };
      if (t === "li") closeUpTo(["li"], ["ul", "ol"]);
      else if (t === "td" || t === "th") closeUpTo(["td", "th"], ["tr", "table"]);
      else if (t === "tr") closeUpTo(["tr"], ["table", "tbody", "thead", "tfoot"]);
      else if (t === "option") closeUpTo(["option"], ["select"]);
      if (BLOCK.has(t) && t !== "li" && top().tag === "p") stack.pop();
      const node = { tag: t, attrs: attrs(m[3] || ""), children: [] };
      top().children.push(node);
      if (!VOID.has(t) && !/\/\s*$/.test(m[3] || "")) stack.push(node);
    } else if (m[4] !== undefined) top().children.push({ text: decodeEntities(m[4]) });
    else if (m[0] === "<") top().children.push({ text: "<" });
  }
  return root;
}
const BLOCK = new Set(["p", "div", "section", "article", "main", "header", "footer", "nav", "aside", "figure", "figcaption", "body", "html", "form", "fieldset", "address", "details", "summary", "dl", "dt", "dd", "center",
  "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "pre", "blockquote", "hr", "table", "#root"]);
const rawText = (n) => (n.text !== undefined ? n.text : n.tag === "br" ? "\n" : n.children.map(rawText).join(""));
const mdEscape = (s) => s.replace(/([\\`*])/g, "\\$1").replace(/^(\s*)([#>+-]|\d+\.)(\s)/, "$1\\$2$3");
function inlineMD(nodes) {
  let s = "";
  for (const n of nodes) {
    if (n.text !== undefined) { s += mdEscape(n.text.replace(/\s+/g, " ")); continue; }
    const kids = () => inlineMD(n.children);
    const wrap = (mark) => { const k = kids(); if (!k.trim()) return k; const lead = /^\s*/.exec(k)[0], trail = /\s*$/.exec(k)[0]; return lead + mark + k.trim() + mark + trail; };
    switch (n.tag) {
      case "strong": case "b": s += wrap("**"); break;
      case "em": case "i": case "cite": case "dfn": s += wrap("*"); break;
      case "del": case "s": case "strike": s += wrap("~~"); break;
      case "code": case "kbd": case "samp": case "tt": { const t = rawText(n); const tick = t.includes("`") ? "``" : "`"; s += tick + (tick === "``" ? " " + t + " " : t) + tick; break; }
      case "a": { const k = kids().trim(); const href = n.attrs.href || ""; const title = n.attrs.title ? ` "${n.attrs.title.replace(/"/g, '\\"')}"` : ""; s += href && !/^javascript:/i.test(href) ? (k === href || (!k && href) ? (k ? `<${href}>` : `<${href}>`) : `[${k}](${href.replace(/ /g, "%20").replace(/\)/g, "%29")}${title})`) : k; break; }
      case "img": s += `![${(n.attrs.alt || "").replace(/[[\]]/g, "")}](${(n.attrs.src || "").replace(/ /g, "%20")}${n.attrs.title ? ` "${n.attrs.title}"` : ""})`; break;
      case "br": s += "  \n"; break;
      case "sup": s += "^" + kids(); break;
      default: s += BLOCK.has(n.tag) ? " " + blocksMD(n.children).replace(/\n+/g, " ") + " " : kids();
    }
  }
  return s;
}
const tidyInline = (s) => s.replace(/[ \t]*  \n[ \t]*/g, "\u0001").replace(/[ \t\n]+/g, " ").trim().replace(/ ?\u0001 ?/g, "  \n");
function listMD(n, depth) {
  const ordered = n.tag === "ol";
  let i = Number(n.attrs.start) || 1;
  const out = [];
  for (const li of n.children) {
    if (li.text !== undefined) { if (li.text.trim()) out.push("- " + li.text.trim()); continue; }
    if (li.tag === "ul" || li.tag === "ol") { out.push(listMD(li, depth).replace(/^/gm, "  ")); continue; }
    const marker = ordered ? `${i++}. ` : "- ";
    const kids = li.tag === "li" ? li.children : [li];
    const body = blocksMD(kids, true).replace(/\n{2,}/g, "\n");
    out.push(marker + body.split("\n").map((l, j) => (j ? " ".repeat(marker.length) + l : l)).join("\n"));
  }
  return out.join("\n");
}
function tableMD(n) {
  const rows = [];
  const walk = (x) => { for (const c of x.children || []) { if (c.tag === "tr") rows.push(c.children.filter((d) => d.tag === "td" || d.tag === "th").map((d) => tidyInline(inlineMD(d.children)).replace(/\s*\n\s*/g, " "))); else if (c.tag && c.tag !== "table") walk(c); } };
  walk(n);
  if (!rows.length) return "";
  return renderTable(rows, { style: "markdown" });
}
function blocksMD(nodes, tight = false) {
  const out = [];
  let para = [];
  const flush = () => { if (para.length) { const t = tidyInline(inlineMD(para)); if (t) out.push(t); para = []; } };
  for (const n of nodes) {
    if (n.text !== undefined || !BLOCK.has(n.tag)) { para.push(n); continue; }
    flush();
    const t = n.tag;
    if (/^h[1-6]$/.test(t)) { const s = tidyInline(inlineMD(n.children)).replace(/\s*\n\s*/g, " "); if (s) out.push("#".repeat(+t[1]) + " " + s); }
    else if (t === "p") { const s = tidyInline(inlineMD(n.children)); if (s) out.push(s); }
    else if (t === "hr") out.push("---");
    else if (t === "pre") {
      const code = n.children.find((c) => c.tag === "code");
      const lang = ((code?.attrs.class || n.attrs.class || "").match(/(?:lang(?:uage)?-)([\w+#-]+)/) || [])[1] || "";
      out.push("```" + lang + "\n" + rawText(n).replace(/^\n/, "").replace(/\n$/, "") + "\n```");
    }
    else if (t === "blockquote") { const s = blocksMD(n.children); if (s) out.push(s.split("\n").map((l) => (l ? "> " + l : ">")).join("\n")); }
    else if (t === "ul" || t === "ol") { const s = listMD(n, 0); if (s) out.push(s); }
    else if (t === "table") { const s = tableMD(n); if (s) out.push(s); }
    else { const s = blocksMD(n.children, tight); if (s) out.push(s); }
  }
  flush();
  return out.join(tight ? "\n" : "\n\n");
}
export function htmlToMarkdown(html) { return blocksMD(parseHTML(html).children).replace(/\n{3,}/g, "\n\n").trim(); }

/* ============================================================ text clean */
export const CLEAN_OPS = [
  ["joinLines", "Join broken lines", "Single line breaks inside a paragraph become spaces (fixes text copied from PDFs); words split with a hyphen are rejoined."],
  ["removeLineBreaks", "Remove all line breaks", "Everything on one line."],
  ["collapseSpaces", "Collapse extra spaces", "Runs of spaces and tabs become one space."],
  ["trimLines", "Trim each line", "Spaces at the start and end of lines are removed."],
  ["blankLines", "Remove extra blank lines", "At most one empty line between paragraphs."],
  ["oddSpaces", "Fix odd and invisible characters", "Non-breaking and other unusual spaces become normal spaces; zero-width characters are removed."],
  ["quotes", "Straighten quotes and dashes", "“ ” ‘ ’ become \" and ', – — become -, … becomes ..."],
  ["accents", "Remove accents", "é → e, ñ → n, ü → u…"],
  ["html", "Strip HTML tags", "Tags are removed and entities like &amp;amp; decoded."],
  ["emoji", "Remove emoji", ""],
  ["bullets", "Remove bullets and numbering", "• ▪ - * and 1. at line starts."],
  ["urls", "Remove links", "http(s) and www addresses."],
  ["ascii", "Keep only plain ASCII", "Drops every other character."],
];
export function cleanText(text, ops = {}) {
  let t = String(text).replace(/\r\n?/g, "\n");
  if (ops.html) t = decodeEntities(t.replace(/<(script|style)[\s\S]*?<\/\1\s*>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n").replace(/<[^>]+>/g, ""));
  if (ops.oddSpaces) t = cleanInvisible(t, { keepEmoji: !ops.emoji });
  if (ops.quotes) t = t.replace(/[“”„‟″«»]/g, '"').replace(/[‘’‚‛′`]/g, "'").replace(/[–—―‒−]/g, "-").replace(/…/g, "...");
  if (ops.accents) t = t.normalize("NFD").replace(/\p{M}/gu, "").replace(/ß/g, "ss").replace(/æ/g, "ae").replace(/Æ/g, "AE").replace(/ø/g, "o").replace(/Ø/g, "O").replace(/œ/g, "oe").replace(/Œ/g, "OE").replace(/ł/g, "l").replace(/Ł/g, "L").replace(/đ/g, "d").normalize("NFC");
  if (ops.emoji) t = t.replace(/\p{Extended_Pictographic}(\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*/gu, "").replace(/[\uFE0F\u200D]/g, "");
  if (ops.urls) t = t.replace(/\b(?:https?:\/\/|www\.)[^\s<>"')\]]+/gi, "");
  if (ops.bullets) t = t.replace(/^[ \t]*(?:[•▪◦‣●○■□➢►*-]|\d+[.)])[ \t]+/gm, "");
  if (ops.joinLines) t = t.split(/\n[ \t]*\n/).map((p) => p.replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2").replace(/[ \t]*\n[ \t]*/g, " ")).join("\n\n");
  if (ops.removeLineBreaks) t = t.replace(/[ \t]*\n+[ \t]*/g, " ");
  if (ops.collapseSpaces) t = t.replace(/[ \t]{2,}/g, " ");
  if (ops.trimLines) t = t.split("\n").map((l) => l.trim()).join("\n");
  if (ops.blankLines) t = t.replace(/\n[ \t]*(\n[ \t]*)+\n/g, "\n\n").replace(/^\s*\n/, "");
  if (ops.ascii) t = t.replace(/[^\x09\x0a\x20-\x7e]/g, "");
  return t;
}
