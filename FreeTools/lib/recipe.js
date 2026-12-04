// "Recipe chain" operations (CyberChef-style). Each op turns text into text;
// some are async (hashes, gzip). runRecipe() applies the enabled steps in order
// and reports each step's output or error.

import * as T from "./text.js";
import { md5 } from "./md5.js";
import { parseYAMLAll, stringifyYAML } from "./yaml.js";
import { formatXML } from "./xml.js";
import { inflateCapped } from "./guard.js";

const lines = (s) => s.split(/\r?\n/);
const rotN = (s, n, from, size) => s.replace(new RegExp(`[${from}]`, "g"), (c) => String.fromCharCode(((c.charCodeAt(0) - from.charCodeAt(0) + n) % size + size) % size + from.charCodeAt(0)));
export function caesar(s, shift) { const k = ((Math.round(shift) % 26) + 26) % 26; return s.replace(/[a-z]/g, (c) => String.fromCharCode((c.charCodeAt(0) - 97 + k) % 26 + 97)).replace(/[A-Z]/g, (c) => String.fromCharCode((c.charCodeAt(0) - 65 + k) % 26 + 65)); }
export function vigenere(s, key, decrypt = false) {
  const k = String(key).toLowerCase().replace(/[^a-z]/g, "");
  if (!k) throw new Error("The key needs at least one letter.");
  let j = 0;
  return s.replace(/[a-z]/gi, (c) => {
    const base = c <= "Z" ? 65 : 97, sh = k.charCodeAt(j++ % k.length) - 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + (decrypt ? 26 - sh : sh)) % 26) + base);
  });
}
export const atbash = (s) => s.replace(/[a-z]/g, (c) => String.fromCharCode(219 - c.charCodeAt(0))).replace(/[A-Z]/g, (c) => String.fromCharCode(155 - c.charCodeAt(0)));
export const rot47 = (s) => s.replace(/[!-~]/g, (c) => String.fromCharCode(33 + ((c.charCodeAt(0) - 33 + 47) % 94)));
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function digest(algo, s) {
  if (!globalThis.crypto?.subtle) throw new Error("Hashes need a secure (https) page.");
  return toHex(await crypto.subtle.digest(algo, new TextEncoder().encode(s)));
}
async function pipeBytes(bytes, stream) {
  const w = stream.writable.getWriter();
  w.write(bytes).catch(() => {}); w.close().catch(() => {});
  const r = stream.readable.getReader(), chunks = [];
  let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; chunks.push(value); n += value.length; }
  const out = new Uint8Array(n); let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
const needStreams = () => { if (typeof CompressionStream !== "function") throw new Error("This browser can't compress (no CompressionStream)."); };
const compress = async (s, fmt) => { needStreams(); return T.b64encode(await pipeBytes(new TextEncoder().encode(s), new CompressionStream(fmt))); };
export const MAX_UNPACKED = 64 * 1024 * 1024;
const decompress = async (s, fmt) => {
  needStreams();
  // Capped: a few KB of pasted Base64 can expand to gigabytes (a "zip bomb").
  let bytes;
  try { bytes = await inflateCapped(T.b64decodeBytes(s.trim()), fmt, MAX_UNPACKED, { what: "The decompressed text" }); }
  catch (e) { if (e && e.code === "TOO_BIG") throw e; throw new Error(`That isn't valid Base64 ${fmt} data.`); }
  return new TextDecoder().decode(bytes);
};
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s\-_/("'])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
const swapCase = (s) => [...s].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join("");
const sortLines = (s, how) => {
  const L = lines(s);
  const cmp = { az: (a, b) => a.localeCompare(b), za: (a, b) => b.localeCompare(a), num: (a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0), len: (a, b) => a.length - b.length || a.localeCompare(b) }[how];
  return L.sort(cmp).join("\n");
};
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
const parseJSON = (s) => { try { return JSON.parse(s); } catch (e) { throw new Error("Input isn't valid JSON: " + e.message); } };

// args: [name, type ("text" | "number" | "bool" | select-options array), default]
export const OPS = {
  b64enc: { name: "To Base64", cat: "Encode", run: (s) => T.b64encode(s) },
  b64dec: { name: "From Base64", cat: "Encode", run: (s) => { try { return new TextDecoder("utf-8", { fatal: false }).decode(T.b64decodeBytes(s)); } catch { throw new Error("That isn't valid Base64."); } } },
  b64urlenc: { name: "To Base64URL", cat: "Encode", run: (s) => T.b64encode(s, { url: true }) },
  hexenc: { name: "To hex", cat: "Encode", args: [["Separator", "text", " "]], run: (s, [sep]) => [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, "0")).join(sep) },
  hexdec: { name: "From hex", cat: "Encode", run: (s) => T.hexDecode(s) },
  binenc: { name: "To binary", cat: "Encode", run: (s) => T.binEncode(s) },
  bindec: { name: "From binary", cat: "Encode", run: (s) => T.binDecode(s) },
  urlenc: { name: "URL encode", cat: "Encode", args: [["Encode everything (component)", "bool", true]], run: (s, [all]) => (all ? encodeURIComponent(s) : encodeURI(s)) },
  urldec: { name: "URL decode", cat: "Encode", run: (s) => { try { return decodeURIComponent(s.replace(/\+/g, " ")); } catch { throw new Error("Malformed %-encoding."); } } },
  htmlenc: { name: "HTML entities encode", cat: "Encode", args: [["Encode all non-ASCII", "bool", false]], run: (s, [all]) => T.htmlEncode(s, all) },
  htmldec: { name: "HTML entities decode", cat: "Encode", run: (s) => T.htmlDecode(s) },
  uniesc: { name: "Unicode escape (\\u)", cat: "Encode", run: (s) => s.split("").map((u) => { const c = u.charCodeAt(0); return c > 126 || c < 32 ? "\\u" + c.toString(16).padStart(4, "0") : u; }).join("") },
  uniunesc: { name: "Unicode unescape", cat: "Encode", run: (s) => s.replace(/\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})/gi, (m, a, b, c) => { const cp = parseInt(a || b || c, 16); return cp <= 0x10ffff ? String.fromCodePoint(cp) : m; }) },
  rot13: { name: "ROT13", cat: "Cipher", run: (s) => T.rot13(s) },
  rot47: { name: "ROT47", cat: "Cipher", run: rot47 },
  caesar: { name: "Caesar shift", cat: "Cipher", args: [["Shift", "number", 3]], run: (s, [n]) => caesar(s, Number(n) || 0) },
  vigenc: { name: "Vigenère encrypt", cat: "Cipher", args: [["Key", "text", "KEY"]], run: (s, [k]) => vigenere(s, k) },
  vigdec: { name: "Vigenère decrypt", cat: "Cipher", args: [["Key", "text", "KEY"]], run: (s, [k]) => vigenere(s, k, true) },
  atbash: { name: "Atbash", cat: "Cipher", run: atbash },
  reverse: { name: "Reverse text", cat: "Text", args: [["By", ["chars", "lines", "words"], "chars"]], run: (s, [by]) => (by === "lines" ? lines(s).reverse().join("\n") : by === "words" ? s.split(/(\s+)/).reverse().join("") : [...s].reverse().join("")) },
  upper: { name: "UPPER CASE", cat: "Text", run: (s) => s.toUpperCase() },
  lower: { name: "lower case", cat: "Text", run: (s) => s.toLowerCase() },
  title: { name: "Title Case", cat: "Text", run: titleCase },
  swap: { name: "sWAP cASE", cat: "Text", run: swapCase },
  trim: { name: "Trim spaces", cat: "Text", args: [["Each line", "bool", true]], run: (s, [each]) => (each ? lines(s).map((l) => l.trim()).join("\n") : s.trim()) },
  replace: { name: "Find & replace", cat: "Text", args: [["Find", "text", ""], ["Replace with", "text", ""]], run: (s, [f, r]) => (f ? s.split(f).join(r) : s) },
  regex: { name: "Regex replace", cat: "Text", args: [["Pattern", "text", "\\s+"], ["Flags", "text", "g"], ["Replacement", "text", " "]], run: (s, [p, f, r]) => { let re; try { re = new RegExp(p, f); } catch (e) { throw new Error("Bad regex: " + e.message); } return s.replace(re, r); } },
  extract: { name: "Extract regex matches", cat: "Text", args: [["Pattern", "text", "[\\w.+-]+@[\\w-]+\\.[\\w.]+"], ["Flags", "text", "gi"], ["Group (0 = whole)", "number", 0]], run: (s, [p, f, g]) => { let re; try { re = new RegExp(p, f.includes("g") ? f : f + "g"); } catch (e) { throw new Error("Bad regex: " + e.message); } return [...s.matchAll(re)].map((m) => m[Number(g) || 0] ?? "").join("\n"); } },
  count: { name: "Count", cat: "Text", run: (s) => { const c = T.countText(s); return `Characters: ${c.chars}\nWords: ${c.words}\nLines: ${c.lines}\nBytes (UTF-8): ${c.bytes}`; } },
  sort: { name: "Sort lines", cat: "Lines", args: [["Order", ["az", "za", "num", "len"], "az"]], run: (s, [o]) => sortLines(s, o) },
  dedupe: { name: "Remove duplicate lines", cat: "Lines", args: [["Ignore case", "bool", false]], run: (s, [ic]) => { const seen = new Set(); return lines(s).filter((l) => { const k = ic ? l.toLowerCase() : l; if (seen.has(k)) return false; seen.add(k); return true; }).join("\n"); } },
  noempty: { name: "Remove empty lines", cat: "Lines", run: (s) => lines(s).filter((l) => l.trim()).join("\n") },
  number: { name: "Number lines", cat: "Lines", args: [["Separator", "text", ". "]], run: (s, [sep]) => { const L = lines(s), w = String(L.length).length; return L.map((l, i) => String(i + 1).padStart(w, " ") + sep + l).join("\n"); } },
  shuffle: { name: "Shuffle lines", cat: "Lines", run: (s) => shuffle(lines(s)).join("\n") },
  jsonfmt: { name: "JSON format", cat: "Data", args: [["Indent", "number", 2]], run: (s, [n]) => JSON.stringify(parseJSON(s), null, Math.max(0, Math.min(8, Number(n) || 0))) },
  jsonmin: { name: "JSON minify", cat: "Data", run: (s) => JSON.stringify(parseJSON(s)) },
  json2yaml: { name: "JSON → YAML", cat: "Data", run: (s) => stringifyYAML(parseJSON(s)) },
  yaml2json: { name: "YAML → JSON", cat: "Data", run: (s) => { const d = parseYAMLAll(s); return JSON.stringify(d.length === 1 ? d[0] : d, null, 2); } },
  csv2json: { name: "CSV → JSON", cat: "Data", run: (s) => JSON.stringify(T.csvToJSON(s), null, 2) },
  json2csv: { name: "JSON → CSV", cat: "Data", run: (s) => T.jsonToCSV(parseJSON(s)) },
  xmlfmt: { name: "XML format", cat: "Data", run: (s) => formatXML(s) },
  urlparse: { name: "Parse URL", cat: "Data", run: (s) => { let u; try { u = new URL(s.trim()); } catch { throw new Error("That isn't a full URL (include https://)."); } return JSON.stringify({ protocol: u.protocol, username: u.username || undefined, host: u.host, hostname: u.hostname, port: u.port || undefined, path: u.pathname, query: Object.fromEntries(u.searchParams), hash: u.hash || undefined }, null, 2); } },
  md5: { name: "MD5", cat: "Hash", run: (s) => md5(s) },
  sha1: { name: "SHA-1", cat: "Hash", run: (s) => digest("SHA-1", s) },
  sha256: { name: "SHA-256", cat: "Hash", run: (s) => digest("SHA-256", s) },
  sha512: { name: "SHA-512", cat: "Hash", run: (s) => digest("SHA-512", s) },
  gzip: { name: "Gzip → Base64", cat: "Compress", run: (s) => compress(s, "gzip") },
  gunzip: { name: "Base64 → gunzip", cat: "Compress", run: (s) => decompress(s, "gzip") },
  deflate: { name: "Raw deflate → Base64", cat: "Compress", run: (s) => compress(s, "deflate-raw") },
  inflate: { name: "Base64 → raw inflate", cat: "Compress", run: (s) => decompress(s, "deflate-raw") },
};
export const defaultArgs = (id) => (OPS[id].args || []).map((a) => a[2]);

// steps: [{ op, args?, off? }] → { output, steps: [{ out, error }] }
export async function runRecipe(input, steps) {
  let cur = String(input ?? "");
  const res = [];
  for (const st of steps) {
    const op = OPS[st.op];
    if (!op) { res.push({ error: `Unknown operation "${st.op}"`, out: cur }); break; }
    if (st.off) { res.push({ out: cur, skipped: true }); continue; }
    try {
      const args = (op.args || []).map((a, i) => (st.args && st.args[i] !== undefined ? st.args[i] : a[2]));
      cur = String(await op.run(cur, args));
      res.push({ out: cur });
    } catch (e) { res.push({ error: e.message || String(e), out: cur }); return { output: cur, steps: res, failed: res.length - 1 }; }
  }
  return { output: cur, steps: res, failed: -1 };
}

export const STARTERS = [
  { name: "Decode a Base64 gzip blob", steps: [{ op: "gunzip" }] },
  { name: "Clean up a word list", steps: [{ op: "trim", args: [true] }, { op: "noempty" }, { op: "lower" }, { op: "dedupe", args: [false] }, { op: "sort", args: ["az"] }] },
  { name: "Extract email addresses", steps: [{ op: "extract" }, { op: "lower" }, { op: "dedupe", args: [false] }] },
  { name: "Pretty-print URL-encoded JSON", steps: [{ op: "urldec" }, { op: "jsonfmt", args: [2] }] },
  { name: "Secret note (ROT13 + Base64)", steps: [{ op: "rot13" }, { op: "b64enc" }] },
];
export function validRecipe(r) {
  return r && typeof r === "object" && Array.isArray(r.steps) && r.steps.every((s) => s && typeof s.op === "string" && OPS[s.op] && (s.args === undefined || Array.isArray(s.args)));
}
