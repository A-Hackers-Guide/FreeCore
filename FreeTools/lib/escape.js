// String escaping for many languages, plus slugify. Each format has
// escape(s) and unescape(s); unescape throws on malformed input.

// String.fromCodePoint with a readable error for values past U+10FFFF.
function codePoint(n) { if (!(n >= 0 && n <= 0x10ffff)) throw new Error(`U+${Number(n).toString(16).toUpperCase()} is past the last Unicode character (U+10FFFF)`); return String.fromCodePoint(n); }
const hex2 = (n) => n.toString(16).padStart(2, "0");
const hex4 = (n) => n.toString(16).padStart(4, "0");
// Common backslash unescaper (JS, JSON, Java, C#, Python, C, Go).
function backslashUnescape(s, { octal = false, bigU = false, braces = false } = {}) {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c !== "\\") { out += c; continue; }
    const n = s[++i];
    if (n === undefined) throw new Error("Ends with a lone backslash");
    const simple = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v", a: "\x07", "0": "\0", "\\": "\\", "'": "'", '"': '"', "/": "/", "`": "`", "?": "?", $: "$", "\n": "" };
    if (n === "x") { const h = s.slice(i + 1, i + 3); if (!/^[0-9a-f]{2}$/i.test(h)) throw new Error("Bad \\x escape"); out += String.fromCharCode(parseInt(h, 16)); i += 2; continue; }
    if (n === "u") {
      if (braces && s[i + 1] === "{") { const e = s.indexOf("}", i); const h = s.slice(i + 2, e); if (e < 0 || !/^[0-9a-f]{1,6}$/i.test(h)) throw new Error("Bad \\u{…} escape"); out += codePoint(parseInt(h, 16)); i = e; continue; }
      const h = s.slice(i + 1, i + 5); if (!/^[0-9a-f]{4}$/i.test(h)) throw new Error("Bad \\u escape"); out += String.fromCharCode(parseInt(h, 16)); i += 4; continue;
    }
    if (n === "U" && bigU) { const h = s.slice(i + 1, i + 9); if (!/^[0-9a-f]{8}$/i.test(h)) throw new Error("Bad \\U escape"); out += codePoint(parseInt(h, 16)); i += 8; continue; }
    if (octal && /[0-7]/.test(n)) { const m = /^[0-7]{1,3}/.exec(s.slice(i)); out += String.fromCharCode(parseInt(m[0], 8)); i += m[0].length - 1; continue; }
    if (n in simple) { out += simple[n]; continue; }
    out += n; // unknown escape: keep the character
  }
  return out;
}
function cLike(s, { quote = '"', extra = {}, nonAscii = "keep", ctrl = "" } = {}) {
  const map = { "\\": "\\\\", "\n": "\\n", "\r": "\\r", "\t": "\\t", "\b": "\\b", "\f": "\\f", "\v": "\\v", "\0": "\\0", ...extra };
  if (quote) map[quote] = "\\" + quote;
  let out = "";
  for (const ch of s) {
    const code = ch.codePointAt(0);
    if (map[ch] !== undefined) out += map[ch];
    else if (code < 0x20 || code === 0x7f) out += nonAscii === "octal" ? "\\" + code.toString(8).padStart(3, "0") : nonAscii === "x" || ctrl === "x" ? "\\x" + hex2(code) : "\\u" + hex4(code);
    else if (code > 0x7e && nonAscii !== "keep") {
      if (nonAscii === "octal") out += [...new TextEncoder().encode(ch)].map((b) => "\\" + b.toString(8).padStart(3, "0")).join("");
      else if (nonAscii === "U" && code > 0xffff) out += "\\U" + code.toString(16).padStart(8, "0");
      else out += ch.split("").map((u) => "\\u" + hex4(u.charCodeAt(0))).join("");
    } else out += ch;
  }
  return out;
}

// C escapes are bytes: turn byte-chars back into UTF-8 text when they form valid UTF-8.
function utf8Bytes(str) {
  if (![...str].every((c) => c.charCodeAt(0) < 256) || !/[\x80-\xff]/.test(str)) return str;
  try { return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(str, (c) => c.charCodeAt(0))); } catch { return str; }
}
export const FORMATS = {
  json: { name: "JSON string", esc: (s) => JSON.stringify(s).slice(1, -1), unesc: (s) => JSON.parse('"' + s.replace(/(^|[^\\])((?:\\\\)*)"/g, '$1$2\\"').replace(/\n/g, "\\n").replace(/\t/g, "\\t") + '"') },
  js: { name: "JavaScript", esc: (s) => cLike(s, { quote: "'", extra: { '"': '"', "\u2028": "\\u2028", "\u2029": "\\u2029" } }).replace(/"/g, '"'), unesc: (s) => backslashUnescape(s, { braces: true }) },
  java: { name: "Java / C#", esc: (s) => cLike(s, { quote: '"', nonAscii: "u", extra: { "\v": "\\u000b", "\0": "\\u0000" } }), unesc: (s) => backslashUnescape(s, { octal: true }) },
  python: { name: "Python", esc: (s) => cLike(s, { quote: "'", nonAscii: "keep", extra: { "\0": "\\x00" }, ctrl: "x" }), unesc: (s) => backslashUnescape(s, { octal: true, bigU: true }) },
  c: { name: "C / C++", esc: (s) => cLike(s, { quote: '"', nonAscii: "octal", extra: { "\0": "\\000", "\x07": "\\a", "?": "\\?" } }), unesc: (s) => utf8Bytes(backslashUnescape(s, { octal: true })) },
  go: { name: "Go", esc: (s) => cLike(s, { quote: '"', extra: { "\0": "\\x00", "\x07": "\\a" }, ctrl: "x" }), unesc: (s) => backslashUnescape(s, { octal: true, bigU: true }) },
  sql: { name: "SQL string", esc: (s) => s.replace(/'/g, "''"), unesc: (s) => s.replace(/''/g, "'") },
  // "-" isn't escaped: "\-" outside a character class is an error in regexes with the u or v flag.
  regex: { name: "Regular expression", esc: (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"), unesc: (s) => s.replace(/\\([.*+?^${}()|[\]\\/-])/g, "$1") },
  shell: { name: "Shell (POSIX)", esc: (s) => "'" + s.replace(/'/g, "'\\''") + "'", unesc: shellUnquote },
  powershell: { name: "PowerShell", esc: (s) => "'" + s.replace(/'/g, "''") + "'", unesc: (s) => { const m = /^'([\s\S]*)'$/.exec(s.trim()); if (!m) throw new Error("Expected a single-quoted string"); return m[1].replace(/''/g, "'"); } },
  csv: { name: "CSV field", esc: (s) => (/[",\n\r]|^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s), unesc: (s) => { const t = s.trim(); if (!t.startsWith('"')) return s; if (!t.endsWith('"') || t.length < 2) throw new Error("Unclosed quote"); return t.slice(1, -1).replace(/""/g, '"'); } },
  xml: { name: "XML / HTML text", esc: (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"), unesc: entityDecode },
  xmlattr: { name: "XML / HTML attribute", esc: (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;").replace(/\n/g, "&#10;"), unesc: entityDecode },
  url: { name: "URL component", esc: (s) => encodeURIComponent(s.toWellFormed ? s.toWellFormed() : s),
    unesc: (s) => { try { return decodeURIComponent(s.replace(/\+/g, " ")); } catch { throw new Error("Broken %-escape: each % needs two hex digits that make valid UTF-8"); } } },
  unicode: { name: "Unicode \\u escapes", esc: (s) => s.replace(/\\/g, "\\\\").split("").map((u) => { const c = u.charCodeAt(0); return c > 0x7e || c < 0x20 ? "\\u" + hex4(c) : u; }).join(""), unesc: (s) => backslashUnescape(s, { braces: true }) },
};
function entityDecode(s) {
  const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => (e[0] === "#" ? codePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : named[e.toLowerCase()] ?? m));
}
function shellUnquote(s) {
  let out = "", i = 0;
  s = s.trim();
  while (i < s.length) {
    const c = s[i];
    if (c === "'") { const e = s.indexOf("'", i + 1); if (e < 0) throw new Error("Unclosed single quote"); out += s.slice(i + 1, e); i = e + 1; }
    else if (c === '"') { let j = i + 1; let t = ""; while (j < s.length && s[j] !== '"') { if (s[j] === "\\" && /["\\$`\n]/.test(s[j + 1])) { t += s[j + 1]; j += 2; } else t += s[j++]; } if (j >= s.length) throw new Error("Unclosed double quote"); out += t; i = j + 1; }
    else if (c === "\\") { out += s[i + 1] ?? ""; i += 2; }
    else { out += c; i++; }
  }
  return out;
}
export const escapeAs = (fmt, s) => FORMATS[fmt].esc(String(s));
export const unescapeAs = (fmt, s) => FORMATS[fmt].unesc(String(s));

const TRANSLIT = { ß: "ss", æ: "ae", Æ: "AE", ø: "o", Ø: "O", đ: "d", Đ: "D", ł: "l", Ł: "L", œ: "oe", Œ: "OE", þ: "th", Þ: "Th", ð: "d", Ð: "D", ı: "i", "&": " and ", "@": " at " };
export function slugify(s, { sep = "-", lower = true, max = 0, translit = true } = {}) {
  let t = String(s);
  if (translit) t = t.replace(/[ßæÆøØđĐłŁœŒþÞðÐı&@]/g, (c) => TRANSLIT[c]).normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  if (lower) t = t.toLowerCase();
  t = t.replace(/[^\p{L}\p{N}]+/gu, sep);
  const e = sep.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (sep) t = t.replace(new RegExp(`(${e})+`, "g"), sep).replace(new RegExp(`^${e}|${e}$`, "g"), "");
  if (max > 0 && t.length > max) {
    t = t.slice(0, max);
    const cut = sep ? t.lastIndexOf(sep) : -1;
    if (cut > max / 2) t = t.slice(0, cut);
    if (sep) t = t.replace(new RegExp(`${e}$`), "");
  }
  return t;
}
