// FreeTools round 4 (lang4): pure word & cipher helpers: classic ciphers with
// frequency analysis and automatic cracking, Soundex & Metaphone, Pig Latin and
// other language games, palindromes (incl. reverse-and-add), anagrams, word
// finder / crossword patterns, word-game tile scores, rhymes and haiku syllables.
// No DOM: tested in tests/lang4.test.mjs.
import { syllables } from "./text3.js";

const A = 65, a = 97;
const isUp = (c) => c >= "A" && c <= "Z", isLow = (c) => c >= "a" && c <= "z";
const shiftChar = (c, k) => {
  if (isUp(c)) return String.fromCharCode(((c.charCodeAt(0) - A + k) % 26 + 26) % 26 + A);
  if (isLow(c)) return String.fromCharCode(((c.charCodeAt(0) - a + k) % 26 + 26) % 26 + a);
  return c;
};

/* ================================================================ ciphers */
export const caesar = (t, k) => [...String(t)].map((c) => shiftChar(c, k)).join("");
export const atbash = (t) => [...String(t)].map((c) => (isUp(c) ? String.fromCharCode(155 - c.charCodeAt(0)) : isLow(c) ? String.fromCharCode(219 - c.charCodeAt(0)) : c)).join("");
export function vigenere(t, key, decrypt = false) {
  const K = String(key).toLowerCase().replace(/[^a-z]/g, "");
  if (!K) return String(t);
  let j = 0;
  return [...String(t)].map((c) => { if (!isUp(c) && !isLow(c)) return c; const k = K.charCodeAt(j++ % K.length) - a; return shiftChar(c, decrypt ? -k : k); }).join("");
}
const modInv = (x, m) => { for (let i = 1; i < m; i++) if ((x * i) % m === 1) return i; return null; };
export const AFFINE_A = [1, 3, 5, 7, 9, 11, 15, 17, 19, 21, 23, 25];
export function affine(t, ka, kb, decrypt = false) {
  const inv = modInv(((ka % 26) + 26) % 26, 26);
  if (inv == null) throw new Error("'a' must have no common factor with 26 (1, 3, 5, 7, 9, 11, 15, 17, 19, 21, 23 or 25).");
  return [...String(t)].map((c) => {
    const base = isUp(c) ? A : isLow(c) ? a : 0;
    if (!base) return c;
    const x = c.charCodeAt(0) - base;
    const y = decrypt ? (inv * (x - kb)) % 26 : (ka * x + kb) % 26;
    return String.fromCharCode(((y % 26) + 26) % 26 + base);
  }).join("");
}
export function railFence(t, rails, decrypt = false) {
  const s = [...String(t)], n = s.length;
  rails = Math.max(2, Math.min(rails | 0, n || 2));
  const pattern = [];
  for (let i = 0, r = 0, d = 1; i < n; i++) { pattern.push(r); if (r === 0) d = 1; else if (r === rails - 1) d = -1; r += d; }
  const order = pattern.map((r, i) => [r, i]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map((x) => x[1]);
  if (!decrypt) return order.map((i) => s[i]).join("");
  const out = Array(n);
  order.forEach((i, k) => { out[i] = s[k]; });
  return out.join("");
}

/* ===================================================== frequency analysis */
export const EN_FREQ = [8.167, 1.492, 2.782, 4.253, 12.702, 2.228, 2.015, 6.094, 6.966, 0.153, 0.772, 4.025, 2.406, 6.749, 7.507, 1.929, 0.095, 5.987, 6.327, 9.056, 2.758, 0.978, 2.36, 0.15, 1.974, 0.074];
export function letterCounts(t) {
  const c = Array(26).fill(0);
  for (const ch of String(t).toLowerCase()) { const i = ch.charCodeAt(0) - a; if (i >= 0 && i < 26) c[i]++; }
  return c;
}
export function chiSquared(counts) {
  const n = counts.reduce((x, y) => x + y, 0);
  if (!n) return Infinity;
  return counts.reduce((s, c, i) => { const e = (EN_FREQ[i] / 100) * n; return s + ((c - e) ** 2) / e; }, 0);
}
export function indexOfCoincidence(t) {
  const c = letterCounts(t), n = c.reduce((x, y) => x + y, 0);
  return n < 2 ? 0 : c.reduce((s, x) => s + x * (x - 1), 0) / (n * (n - 1));
}
// Every Caesar shift ranked (best first) by how English the result looks.
export function crackCaesar(t) {
  return Array.from({ length: 26 }, (_, k) => { const p = caesar(t, -k); return { shift: k, text: p, score: chiSquared(letterCounts(p)) }; }).sort((x, y) => x.score - y.score);
}
export function crackAffine(t) {
  const out = [];
  for (const ka of AFFINE_A) for (let kb = 0; kb < 26; kb++) { const p = affine(t, ka, kb, true); out.push({ a: ka, b: kb, text: p, score: chiSquared(letterCounts(p)) }); }
  return out.sort((x, y) => x.score - y.score);
}
// Vigenère: guess key length from column IoC, then each column's Caesar shift.
export function crackVigenere(t, maxLen = 16) {
  const L = String(t).toLowerCase().replace(/[^a-z]/g, "");
  if (L.length < 20) throw new Error("Paste at least a few sentences: cracking needs plenty of letters.");
  const lens = [];
  for (let k = 1; k <= Math.min(maxLen, Math.floor(L.length / 2)); k++) {
    let sum = 0;
    for (let c = 0; c < k; c++) { let col = ""; for (let i = c; i < L.length; i += k) col += L[i]; sum += indexOfCoincidence(col); }
    lens.push({ len: k, ioc: sum / k });
  }
  const best = Math.max(...lens.map((x) => x.ioc));
  // The smallest length close to the best avoids picking a multiple of the key.
  const ranked = lens.filter((x) => x.ioc >= best * 0.88).sort((x, y) => x.len - y.len).concat(lens.slice().sort((x, y) => y.ioc - x.ioc)).filter((x, i, arr) => arr.findIndex((y) => y.len === x.len) === i).slice(0, 4);
  return ranked.map(({ len, ioc }) => {
    let key = "";
    for (let c = 0; c < len; c++) {
      let col = ""; for (let i = c; i < L.length; i += len) col += L[i];
      key += String.fromCharCode(a + crackCaesar(col)[0].shift);
    }
    for (let p = 1; p < key.length; p++) if (key.length % p === 0 && key.slice(0, p).repeat(key.length / p) === key) { key = key.slice(0, p); break; }
    const text = vigenere(t, key, true);
    return { key, len: key.length, ioc, text, score: chiSquared(letterCounts(text)) };
  }).filter((x, i, arr) => arr.findIndex((y) => y.key === x.key) === i).sort((x, y) => x.score - y.score);
}

/* ============================================================== phonetic */
export function soundex(name) {
  const s = String(name).toUpperCase().replace(/[^A-Z]/g, "");
  if (!s) return "";
  const code = (c) => ("BFPV".includes(c) ? "1" : "CGJKQSXZ".includes(c) ? "2" : "DT".includes(c) ? "3" : c === "L" ? "4" : "MN".includes(c) ? "5" : c === "R" ? "6" : "");
  let out = s[0], last = code(s[0]);
  for (let i = 1; i < s.length && out.length < 4; i++) {
    const c = s[i], d = code(c);
    if (d && d !== last) out += d;
    if (c !== "H" && c !== "W") last = d;
  }
  return out.padEnd(4, "0");
}
// Lawrence Philips' original Metaphone (1990).
export function metaphone(word) {
  let w = String(word).toUpperCase().replace(/[^A-Z]/g, "");
  if (!w) return "";
  if (/^(KN|GN|PN|AE|WR)/.test(w)) w = w.slice(1);
  if (w[0] === "X") w = "S" + w.slice(1);
  if (w.startsWith("WH")) w = "W" + w.slice(2);
  const V = (c) => !!c && "AEIOU".includes(c);
  let out = "";
  for (let i = 0; i < w.length; i++) {
    const c = w[i], p = w[i - 1], n = w[i + 1], n2 = w[i + 2];
    if (c === p && c !== "C") continue;
    switch (c) {
      case "A": case "E": case "I": case "O": case "U": if (i === 0) out += c; break;
      case "B": if (!(p === "M" && i === w.length - 1)) out += "B"; break;
      case "C":
        if (n === "I" && n2 === "A") out += "X";
        else if (n === "H") { out += p === "S" ? "K" : "X"; i++; }
        else if ("IEY".includes(n || "_")) { if (p !== "S") out += "S"; }
        else out += "K";
        break;
      case "D": if (n === "G" && "EIY".includes(n2 || "_")) { out += "J"; i++; } else out += "T"; break;
      case "G":
        if (n === "H" && !(i + 2 >= w.length || V(n2))) break; // GH not before vowel: silent
        if (n === "N" && (i + 2 === w.length || (n2 === "E" && w[i + 3] === "D" && i + 4 === w.length))) break;
        if (p === "G") { out += "K"; break; }
        out += "EIY".includes(n || "_") ? "J" : "K";
        break;
      case "H": if (V(n) && !"CGPST".includes(p || "_")) out += "H"; break;
      case "K": if (p !== "C") out += "K"; break;
      case "P": if (n === "H") { out += "F"; i++; } else out += "P"; break;
      case "Q": out += "K"; break;
      case "S":
        if (n === "H") { out += "X"; i++; }
        else if (n === "I" && (n2 === "O" || n2 === "A")) out += "X";
        else out += "S";
        break;
      case "T":
        if (n === "I" && (n2 === "O" || n2 === "A")) out += "X";
        else if (n === "H") { out += "0"; i++; }
        else if (!(n === "C" && n2 === "H")) out += "T";
        break;
      case "V": out += "F"; break;
      case "W": case "Y": if (V(n)) out += c; break;
      case "X": out += "KS"; break;
      case "Z": out += "S"; break;
      default: out += c; // F J L M N R
    }
  }
  return out;
}

/* ========================================================= language games */
const VOW = "aeiouAEIOU";
const caseLike = (src, out) => (src === src.toUpperCase() && src.length > 1 ? out.toUpperCase() : src[0] === src[0].toUpperCase() ? out[0].toUpperCase() + out.slice(1).toLowerCase() : out.toLowerCase());
export function pigLatinWord(w, vowelEnd = "way") {
  if (!/[a-z]/i.test(w)) return w;
  const low = w.toLowerCase();
  if (VOW.includes(low[0])) return caseLike(w, low + vowelEnd);
  let i = 0;
  while (i < low.length && !(VOW.includes(low[i]) || (low[i] === "y" && i > 0))) { if (low[i] === "q" && low[i + 1] === "u") i++; i++; }
  return caseLike(w, low.slice(i) + low.slice(0, i) + "ay");
}
export const pigLatin = (t, vowelEnd) => String(t).replace(/[A-Za-z]+(?:'[A-Za-z]+)?/g, (w) => pigLatinWord(w, vowelEnd));
export const ubbiDubbi = (t) => String(t).replace(/[A-Za-z]+/g, (w) => w.replace(/[aeiouy]+/gi, (v, i) => (v[0] === "y" || v[0] === "Y") && i === 0 ? v : (v[0] === v[0].toUpperCase() && i === 0 ? "Ub" + v.toLowerCase() : "ub" + v)));
export const opish = (t) => String(t).replace(/[b-df-hj-np-tv-z]/gi, (c) => c + "op");
export const reverseWords = (t) => String(t).replace(/[A-Za-z']+/g, (w) => caseLike(w, [...w].reverse().join("")));
const ONSETS = new Set("b c d f g h j k l m n p r s t v w x y z bl br ch cl cr dr fl fr gl gr kn pl pr sc sh sk sl sm sn sp st sw th tr tw wh wr ph gn ps rh sch scr shr sph spl spr str thr".split(" "));
// Undo Pig Latin. It's ambiguous ("eatway" could be "weat"), so the moved
// consonants are taken as the longest real English word start.
export function fromPigLatin(t) {
  return String(t).replace(/[A-Za-z]+/g, (w) => {
    const low = w.toLowerCase();
    if (/way$/.test(low) && VOW.includes(low[0])) return caseLike(w, low.slice(0, -3));
    if (!/ay$/.test(low)) return w;
    let body = low.slice(0, -2), qu = "";
    if (body.endsWith("qu")) { qu = "qu"; body = body.slice(0, -2); }
    const run = /[^aeiou]*$/.exec(body)[0];
    let k = run.length;
    if (qu) k = run.endsWith("s") ? 1 : 0;
    else while (k > 0 && !ONSETS.has(run.slice(run.length - k))) k--;
    if (!k && !qu) return w;
    const moved = run.slice(run.length - k) + qu;
    return caseLike(w, moved + body.slice(0, body.length - k));
  });
}

/* ============================================================ palindromes */
const norm = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]/gu, "");
export const isPalindrome = (s) => { const n = norm(s); return n.length > 0 && n === [...n].reverse().join(""); };
export function longestPalindrome(s, maxLen = 5000) {
  const t = String(s).slice(0, maxLen); // O(n²): long pastes only search the start
  let best = [0, 0];
  for (let c = 0; c < t.length; c++) for (const odd of [0, 1]) {
    let l = c, r = c + odd;
    while (l >= 0 && r < t.length && t[l].toLowerCase() === t[r].toLowerCase()) { l--; r++; }
    if (r - l - 1 > best[1] - best[0]) best = [l + 1, r];
  }
  return t.slice(best[0], best[1]);
}
export function reverseAdd(n, maxSteps = 300) {
  if (!/^\s*\d{1,1000}\s*$/.test(String(n))) throw new Error("Type a whole number.");
  let x = BigInt(String(n).trim());
  const steps = [];
  const pal = (v) => { const s = v.toString(); return s === [...s].reverse().join(""); };
  while (steps.length < maxSteps) {
    if (steps.length && pal(x)) return { steps, result: x, done: true };
    const r = BigInt([...x.toString()].reverse().join(""));
    steps.push([x, r, x + r]);
    x = x + r;
    if (pal(x)) return { steps, result: x, done: true };
  }
  return { steps, result: x, done: false };
}

/* =================================================== anagrams & word finder */
export const signature = (w) => [...String(w).toLowerCase().replace(/[^a-z]/g, "")].sort().join("");
export function anagrams(word, list) {
  const sig = signature(word), low = String(word).toLowerCase();
  return list.filter((w) => w.length === sig.length && w !== low && signature(w) === sig);
}
const countLetters = (s) => { const m = {}; for (const c of s) m[c] = (m[c] || 0) + 1; return m; };
// Words that can be made from these letters ("?" = blank tile).
export function wordsFrom(letters, list, { min = 2 } = {}) {
  const L = String(letters).toLowerCase().replace(/[^a-z?]/g, "");
  const have = countLetters(L.replace(/\?/g, "")), blanks = (L.match(/\?/g) || []).length;
  return list.filter((w) => {
    if (w.length < min || w.length > L.length) return false;
    const need = countLetters(w);
    let short = 0;
    for (const [c, n] of Object.entries(need)) short += Math.max(0, n - (have[c] || 0));
    return short <= blanks;
  });
}
// Crossword pattern: "?" or "." = one letter, "*" = any run. "c?t", "s*ing".
export function patternMatch(pattern, list) {
  // Runs of * collapse to one, so a pattern like "*****a" can't make the regex backtrack forever.
  const p = String(pattern).toLowerCase().replace(/[^a-z?.*]/g, "").replace(/\*+/g, "*").slice(0, 64);
  if (!p) return [];
  const re = new RegExp("^" + p.replace(/[?.]/g, "[a-z]").replace(/\*/g, "[a-z]*") + "$");
  return list.filter((w) => re.test(w));
}
// Letter values of the classic English word-game tile set.
const TILE = { a: 1, b: 3, c: 3, d: 2, e: 1, f: 4, g: 2, h: 4, i: 1, j: 8, k: 5, l: 1, m: 3, n: 1, o: 1, p: 3, q: 10, r: 1, s: 1, t: 1, u: 1, v: 4, w: 4, x: 8, y: 4, z: 10 };
export const tileScore = (w) => [...String(w).toLowerCase()].reduce((s, c) => s + (TILE[c] || 0), 0);

/* =================================================================== rhymes */
// A rough phonetic spelling: long vowels become capitals (A E I O U), common
// silent letters and spellings are folded together. Then a rhyme is a match
// from the last vowel sound to the end.
const SUBS = [[/eigh/g, "A"], [/igh/g, "I"], [/(?:tion|sion)$/, "shun"], [/ph/g, "f"], [/ck/g, "k"], [/^kn/, "n"], [/^wr/, "r"], [/mb$/, "m"], [/ould$/, "ud"],
  [/ee|ea/g, "E"], [/oa|oe$/g, "O"], [/ai|ay/g, "A"], [/ey$/, "A"], [/oo|ew|ue$/g, "U"], [/ie$/, "I"]];
export function sound(word) {
  let w = String(word).toLowerCase().replace(/[^a-z]/g, "");
  for (const [re, rep] of SUBS) w = w.replace(re, rep);
  w = w.replace(/([aeiou])([^aeiouAEIOU]{1,2})e$/, (m, v, c) => v.toUpperCase() + c);
  w = w.replace(/([^aeiouAEIOU])y$/, (m, c, i) => c + (/[aeiouAEIOU]/.test(w.slice(0, i)) ? "E" : "I"));
  w = w.replace(/([^aeiouAEIOU])o$/, "$1O");
  return w;
}
export function rhymeKey(word) { const s = sound(word), m = /[aeiouAEIOU]+[^aeiouAEIOU]*$/.exec(s); return m ? m[0] : s; }
const tailOf = (k) => k.replace(/^[aeiouAEIOU]+/, "");
export function rhymes(word, list) {
  const low = String(word).toLowerCase().trim(), k = rhymeKey(low), s = sound(low);
  if (!k) return { perfect: [], near: [] };
  const common = (x) => { let n = 0; while (n < x.length && n < s.length && x[x.length - 1 - n] === s[s.length - 1 - n]) n++; return n; };
  const perfect = [], near = [];
  for (const w of list) {
    if (w === low) continue;
    const wk = rhymeKey(w);
    if (wk === k) perfect.push([w, common(sound(w))]);
    else if (tailOf(k) && tailOf(wk) === tailOf(k) && wk.toLowerCase()[0] === k.toLowerCase()[0]) near.push([w, 0]);
  }
  const by = (x, y) => y[1] - x[1] || x[0].length - y[0].length || (x[0] < y[0] ? -1 : 1);
  return { perfect: perfect.sort(by).map((x) => x[0]), near: near.sort(by).map((x) => x[0]) };
}

/* ==================================================================== haiku */
export function lineSyllables(line) { return (String(line).match(/[A-Za-z]+(?:'[A-Za-z]+)?/g) || []).reduce((s, w) => s + syllables(w), 0); }
export function haikuCheck(text, pattern = [5, 7, 5]) {
  const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const counts = lines.map(lineSyllables);
  return { lines, counts, ok: counts.length === pattern.length && counts.every((c, i) => c === pattern[i]) };
}
