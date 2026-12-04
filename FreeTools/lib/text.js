// Text utilities: counting, case conversion, diff, CSV, Markdown, encodings, JWT.

/* ---------------------------------------------------------------- counting */
// User-perceived characters (grapheme clusters): an emoji family, a flag or
// "é" typed as e + combining accent count as one. Falls back to code points.
const graphemeSeg = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
export function graphemeCount(t) {
  t = String(t ?? "");
  if (!graphemeSeg || t.length > 2e6) return [...t].length;
  let n = 0;
  for (const _ of graphemeSeg.segment(t)) n++;
  return n;
}
export function countText(t) {
  t = String(t ?? "");
  // Numbers like 3.14 or 1,000 count as one word; combining accents stay in their word.
  const words = (t.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’_-]*(?:[.,]\p{N}+)*/gu) || []).length;
  // Sentences end in . ! ? … followed by a space or the end; unterminated text after the last one counts too.
  // (?<![.!?…]): a match may only start where a run of end marks starts, else "!!!!…" takes quadratic time.
  const sentences = t.split(/(?<![.!?…])[.!?…]+["'”’)\]]*(?=\s|$)/u).filter((p) => /[\p{L}\p{N}]/u.test(p)).length;
  const paragraphs = t.split(/\n\s*\n/).filter((p) => p.trim()).length;
  const lines = t ? t.split(/\r?\n/).length : 0;
  const chars = graphemeCount(t);
  const noSpaces = graphemeCount(t.replace(/\s/g, ""));
  const bytes = new TextEncoder().encode(t).length;
  return { words, chars, noSpaces, sentences, paragraphs, lines, bytes, readingMin: words / 238, speakingMin: words / 140 };
}
export function topWords(t, n = 10) {
  t = String(t ?? "");
  const stop = new Set("the a an and or of to in is it that for on with as was at by be this are from but not have has had you i he she they we his her its their our your my me them so if do did no yes".split(" "));
  const m = new Map();
  for (const w of t.toLowerCase().match(/[\p{L}][\p{L}'’-]*/gu) || []) if (w.length > 2 && !stop.has(w)) m.set(w, (m.get(w) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, n);
}

/* ------------------------------------------------------------------- cases */
const splitWords = (s) => s.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
const SMALL = new Set("a an and as at but by for if in nor of on or per so the to up via vs yet".split(" "));
export const CASES = {
  upper: { name: "UPPER CASE", fn: (s) => s.toUpperCase() },
  lower: { name: "lower case", fn: (s) => s.toLowerCase() },
  sentence: { name: "Sentence case", fn: (s) => s.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\bi\b/g, "I") },
  // Small words stay lower case, except the first and last word of a line and after : — . ? !
  title: { name: "Title Case", fn: (s) => s.split("\n").map((line) => {
    const low = line.toLowerCase(), ws = [...low.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’]*/gu)];
    let out = "", last = 0;
    ws.forEach((m, k) => {
      const small = k > 0 && k < ws.length - 1 && SMALL.has(m[0]) && !/[:—–.?!]\s*$/.test(low.slice(0, m.index));
      out += low.slice(last, m.index) + (small ? m[0] : cap(m[0]));
      last = m.index + m[0].length;
    });
    return out + low.slice(last);
  }).join("\n") },
  capital: { name: "Capitalise Each Word", fn: (s) => s.replace(/[\p{L}\p{N}][\p{L}\p{N}'’]*/gu, cap) },
  alternating: { name: "aLtErNaTiNg", fn: (s) => { let i = 0; return [...s].map((c) => (/\p{L}/u.test(c) ? (i++ % 2 ? c.toUpperCase() : c.toLowerCase()) : c)).join(""); } },
  inverse: { name: "iNVERSE cASE", fn: (s) => [...s].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join("") },
  camel: { name: "camelCase", fn: (s) => s.split(/\n/).map((l) => splitWords(l).map((w, i) => (i ? cap(w) : w.toLowerCase())).join("")).join("\n") },
  pascal: { name: "PascalCase", fn: (s) => s.split(/\n/).map((l) => splitWords(l).map(cap).join("")).join("\n") },
  snake: { name: "snake_case", fn: (s) => s.split(/\n/).map((l) => splitWords(l).map((w) => w.toLowerCase()).join("_")).join("\n") },
  constant: { name: "CONSTANT_CASE", fn: (s) => s.split(/\n/).map((l) => splitWords(l).map((w) => w.toUpperCase()).join("_")).join("\n") },
  kebab: { name: "kebab-case", fn: (s) => s.split(/\n/).map((l) => splitWords(l).map((w) => w.toLowerCase()).join("-")).join("\n") },
  dot: { name: "dot.case", fn: (s) => s.split(/\n/).map((l) => splitWords(l).map((w) => w.toLowerCase()).join(".")).join("\n") },
  slug: { name: "url-slug", fn: (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") },
};

/* -------------------------------------------------------------------- diff */
// Line (or word) diff with the Myers O(ND) algorithm. Returns [{ op: "=", "+", "-", text }].
export function diff(a, b, { mode = "line", ignoreCase = false, ignoreSpace = false } = {}) {
  const split = mode === "word" ? (s) => s.split(/(\s+)/).filter((x) => x !== "") : mode === "char" ? (s) => [...s] : (s) => s.split(/\r?\n/);
  const A0 = split(String(a ?? "")), B0 = split(String(b ?? ""));
  const key = (s) => { if (ignoreSpace) s = s.replace(/\s+/g, " ").trim(); if (ignoreCase) s = s.toLowerCase(); return s; };
  const ka0 = A0.map(key), kb0 = B0.map(key);
  // The common start and end are equal without running the O(ND) search over them.
  let pre = 0;
  while (pre < A0.length && pre < B0.length && ka0[pre] === kb0[pre]) pre++;
  let suf = 0;
  while (suf < A0.length - pre && suf < B0.length - pre && ka0[A0.length - 1 - suf] === kb0[B0.length - 1 - suf]) suf++;
  const head = A0.slice(0, pre).map((t, i) => ({ op: "=", text: t, b: B0[i] }));
  const tail = A0.slice(A0.length - suf).map((t, i) => ({ op: "=", text: t, b: B0[B0.length - suf + i] }));
  const A = A0.slice(pre, A0.length - suf), B = B0.slice(pre, B0.length - suf);
  const ka = ka0.slice(pre, ka0.length - suf), kb = kb0.slice(pre, kb0.length - suf);
  const N = A.length, M = B.length, max = N + M;
  // Very different inputs would need memory growing with the square of the edit
  // distance; past this limit the middle is shown as removed + added instead.
  const LIMIT = 3000;
  const coarse = () => [...head, ...A.map((t) => ({ op: "-", text: t })), ...B.map((t) => ({ op: "+", text: t })), ...tail];
  if (!N || !M) return coarse();
  const v = new Map([[1, 0]]), trace = [];
  let reached = false;
  outer: for (let d = 0; d <= max; d++) {
    trace.push(new Map(v));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && (v.get(k - 1) ?? -1) < (v.get(k + 1) ?? -1)) ? v.get(k + 1) ?? 0 : (v.get(k - 1) ?? 0) + 1;
      let y = x - k;
      while (x < N && y < M && ka[x] === kb[y]) { x++; y++; }
      v.set(k, x);
      if (x >= N && y >= M) { reached = true; break outer; }
    }
    if (d > LIMIT) break;
  }
  if (!reached) return coarse();
  // Backtrack.
  const out = [];
  let x = N, y = M;
  for (let d = trace.length - 1; d >= 0; d--) {
    const vv = trace[d], k = x - y;
    const prevK = k === -d || (k !== d && (vv.get(k - 1) ?? -1) < (vv.get(k + 1) ?? -1)) ? k + 1 : k - 1;
    const px = vv.get(prevK) ?? 0, py = px - prevK;
    while (x > px && y > py) { out.push({ op: "=", text: A[x - 1], b: B[y - 1] }); x--; y--; }
    if (d > 0) { if (x === px) out.push({ op: "+", text: B[y - 1] }); else out.push({ op: "-", text: A[x - 1] }); }
    x = px; y = py;
  }
  return [...head, ...out.reverse().filter((e) => e.text !== undefined), ...tail];
}

/* ---------------------------------------------------------- find & replace */
// The search for the find & replace tool: plain text (escaped) or a regular
// expression, optional case-insensitivity and whole words. Returns null for an
// empty search; throws (with the browser's message) on an invalid pattern.
export function findRegex(find, { regex = false, icase = true, whole = false } = {}) {
  if (!find) return null;
  let src = regex ? String(find) : String(find).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (whole) src = `(?<![\\p{L}\\p{N}_])(?:${src})(?![\\p{L}\\p{N}_])`;
  return new RegExp(src, "g" + (icase ? "i" : "") + "u");
}
// Replace every match. With regex on, $1 / $<name> / $& in the replacement work;
// with it off the replacement is used literally (a "$" stays a "$").
export function replaceAllText(text, find, rep, opts = {}) {
  const re = findRegex(find, opts);
  if (!re) return { text: String(text), count: 0 };
  let count = 0;
  const out = String(text).replace(re, (...a) => {
    count++;
    if (!opts.regex) return String(rep);
    const m = a[0], groups = typeof a[a.length - 1] === "object" ? a[a.length - 1] : undefined;
    const caps = a.slice(1, groups ? -3 : -2);
    return String(rep).replace(/\$(\$|&|\d{1,2}|<([^>]*)>)/g, (x, k, name) => k === "$" ? "$" : k === "&" ? m : name !== undefined ? (groups?.[name] ?? "") : +k >= 1 && +k <= caps.length ? (caps[+k - 1] ?? "") : x);
  });
  return { text: out, count };
}

/* -------------------------------------------------------------- timestamps */
// "1700000000" (seconds), "1700000000000" (ms), 16+ digits (µs) or any date
// string Date.parse understands → milliseconds, or NaN when it isn't a real date.
export function parseTimestamp(s) {
  s = String(s ?? "").trim();
  if (!s) return NaN;
  let ms;
  if (/^-?\d+(\.\d+)?$/.test(s)) { const n = Number(s); ms = Math.abs(n) >= 1e14 ? n / 1000 : Math.abs(n) >= 1e11 ? n : n * 1000; }
  else ms = Date.parse(s);
  return Number.isFinite(ms) && Math.abs(ms) <= 8.64e15 ? ms : NaN;
}

/* --------------------------------------------------------------------- CSV */
// Picks the delimiter that appears most in the first lines, ignoring anything inside quotes.
export function detectDelimiter(text) {
  const line = String(text ?? "").replace(/^\uFEFF/, "").split(/\r?\n/).slice(0, 5).join("\n").replace(/"(?:[^"]|"")*"/g, "");
  let best = ",", n = 0;
  for (const d of [",", ";", "\t", "|"]) { const c = line.split(d).length; if (c > n) { n = c; best = d; } }
  return best;
}
export function parseCSV(text, delim) {
  text = String(text ?? "").replace(/^\uFEFF/, ""); // spreadsheet exports often start with a byte order mark
  if (!delim) delim = detectDelimiter(text);
  const rows = [];
  let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"' && field === "") q = true;
    else if (c === delim) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(field); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}
export function toCSV(rows, delim = ",") {
  const esc = (v) => { const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v); return /[",\n\r]/.test(s) || s.includes(delim) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return rows.map((r) => r.map(esc).join(delim)).join("\n");
}
export function csvToJSON(text, { header = true, types = true, delim } = {}) {
  const rows = parseCSV(text, delim);
  if (!rows.length) return [];
  // Numbers with a leading zero ("007", ZIP / phone codes) stay text so the zeros aren't lost.
  const conv = (s) => { if (!types) return s; if (/^-?(0|[1-9]\d*)(\.\d+)?(e[+-]?\d+)?$/i.test(s) && s.length < 16) return Number(s); if (s === "true" || s === "false") return s === "true"; if (s === "") return null; return s; };
  if (!header) return rows.map((r) => r.map(conv));
  const keys = rows[0].map((k, i) => k.trim() || "column" + (i + 1));
  return rows.slice(1).map((r) => Object.fromEntries(keys.map((k, i) => [k, conv(r[i] ?? "")])));
}
export function jsonToCSV(json, delim = ",") {
  const data = typeof json === "string" ? JSON.parse(json) : json;
  const arr = Array.isArray(data) ? data : [data];
  if (arr.every(Array.isArray)) return toCSV(arr, delim);
  const flat = arr.map((o) => flatten(o));
  const keys = [...new Set(flat.flatMap((o) => Object.keys(o)))];
  return toCSV([keys, ...flat.map((o) => keys.map((k) => o[k]))], delim);
}
function flatten(o, pre = "", out = {}) {
  // Own data properties only, so a "__proto__" key in the JSON stays a column instead of vanishing.
  const put = (k, v) => Object.defineProperty(out, k, { value: v, enumerable: true, writable: true, configurable: true });
  if (o === null || typeof o !== "object") { put(pre || "value", o); return out; }
  for (const [k, v] of Object.entries(o)) {
    const key = pre ? pre + "." + k : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flatten(v, key, out); else put(key, v);
  }
  return out;
}

/* ---------------------------------------------------------------- Markdown */
// Small, safe Markdown renderer (HTML in the source is escaped, links are
// limited to http(s)/mailto/#). Headings, emphasis, code, lists, quotes, tables, rules, images.
export const escHTML = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// Control characters and spaces are dropped before checking, so "java\tscript:" can't slip through.
const safeUrl = (u) => { const t = String(u).replace(/[\u0000- \u007f]/g, ""); return /^(https?:|mailto:|#|\.{0,2}\/)/i.test(t) ? t : "#"; };
function inline(s) {
  const codes = [], tags = [];
  s = String(s).replace(/[\u0000\u0001]/g, "");
  s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = escHTML(s);
  // Generated tags (and the URLs in them) are parked so * _ ~ inside a URL aren't read as emphasis.
  const park = (html) => { tags.push(html); return `\u0001${tags.length - 1}\u0001`; };
  const href = (u) => escHTML(safeUrl(u.replace(/&amp;/g, "&")));
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (_, alt, u) => park(`<img alt="${alt}" src="${href(u)}">`))
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => park(`<a href="${href(u)}" target="_blank" rel="noopener noreferrer">`) + t + "</a>")
    .replace(/(^|[\s(])(https?:\/\/[^\s<)\u0001]+)/g, (_, p, u) => p + park(`<a href="${u}" target="_blank" rel="noopener noreferrer">`) + park(u) + "</a>")
    .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_, a, b) => `<strong>${a || b}</strong>`)
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>").replace(/(^|\W)_([^_\s][^_]*)_(?=\W|$)/g, "$1<em>$2</em>")
    .replace(/~~([^~]+)~~/g, "<del>$1</del>");
  return s.replace(/\u0001(\d+)\u0001/g, (_, i) => tags[i]).replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${escHTML(codes[i])}</code>`);
}
export function markdown(src) {
  const lines = String(src).replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let i = 0;
  const para = [];
  const flush = () => { if (para.length) { out.push(`<p>${inline(para.join(" "))}</p>`); para.length = 0; } };
  while (i < lines.length) {
    const l = lines[i];
    let m;
    if ((m = /^```(\w*)/.exec(l))) {
      flush(); const code = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++]);
      i++; out.push(`<pre><code${m[1] ? ` class="lang-${escHTML(m[1])}"` : ""}>${escHTML(code.join("\n"))}</code></pre>`); continue;
    }
    if ((m = /^(#{1,6})\s+(.*?)\s*#*$/.exec(l))) { flush(); out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { flush(); out.push("<hr>"); i++; continue; }
    if (/^>\s?/.test(l)) {
      flush(); const q = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, ""));
      out.push(`<blockquote>${markdown(q.join("\n"))}</blockquote>`); continue;
    }
    if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) {
      flush();
      const ordered = /^\s*\d/.test(l), items = [];
      while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
        let t = lines[i++].replace(/^\s*([-*+]|\d+[.)])\s+/, "");
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) t += " " + lines[i++].trim();
        const task = /^\[( |x)\]\s+/i.exec(t);
        items.push(task ? `<li class="task"><input type="checkbox" disabled${task[1] !== " " ? " checked aria-label=\"Done\"" : " aria-label=\"Not done\""}> ${inline(t.slice(task[0].length))}</li>` : `<li>${inline(t)}</li>`);
      }
      out.push(ordered ? `<ol>${items.join("")}</ol>` : `<ul>${items.join("")}</ul>`); continue;
    }
    if (/\|/.test(l) && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(lines[i + 1])) {
      flush();
      const cells = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const head = cells(l), align = cells(lines[i + 1]).map((c) => (c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : ""));
      i += 2; const body = [];
      while (i < lines.length && /\|/.test(lines[i]) && lines[i].trim()) body.push(cells(lines[i++]));
      const td = (tag, c, j) => `<${tag}${align[j] ? ` style="text-align:${align[j]}"` : ""}>${inline(c)}</${tag}>`;
      out.push(`<table><thead><tr>${head.map((c, j) => td("th", c, j)).join("")}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c, j) => td("td", c, j)).join("")}</tr>`).join("")}</tbody></table>`);
      continue;
    }
    if (!l.trim()) { flush(); i++; continue; }
    para.push(l.trim()); i++;
  }
  flush();
  return out.join("\n");
}

/* --------------------------------------------------------------- encodings */
export function b64encode(str, { url = false } = {}) {
  const bytes = typeof str === "string" ? new TextEncoder().encode(str) : str;
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  const b = btoa(bin);
  return url ? b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : b;
}
export function b64decodeBytes(s) {
  s = String(s).replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (/[^A-Za-z0-9+/=]/.test(s) || /=[^=]/.test(s) || s.replace(/=+$/, "").length % 4 === 1) throw new Error("That isn't valid Base64.");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export const b64decode = (s) => new TextDecoder("utf-8", { fatal: false }).decode(b64decodeBytes(s));
export const htmlEncode = (s, all = false) => all ? [...s].map((c) => (/[A-Za-z0-9 ]/.test(c) ? c : `&#${c.codePointAt(0)};`)).join("") : escHTML(s);
export function htmlDecode(s) {
  const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "©", reg: "®", trade: "™", hellip: "…", mdash: "—", ndash: "–", euro: "€", pound: "£", yen: "¥", cent: "¢", deg: "°", laquo: "«", raquo: "»" };
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] !== "#") return named[e.toLowerCase()] ?? m;
    const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m; // out-of-range numbers stay as typed
  });
}
export const hexEncode = (s) => [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, "0")).join(" ");
export function hexDecode(s) {
  const clean = s.replace(/0x/gi, "").replace(/[^0-9a-f]/gi, "");
  if (clean.length % 2) throw new Error("Odd number of hex digits");
  return new TextDecoder().decode(new Uint8Array(clean.match(/../g)?.map((x) => parseInt(x, 16)) || []));
}
export const binEncode = (s) => [...new TextEncoder().encode(s)].map((b) => b.toString(2).padStart(8, "0")).join(" ");
export function binDecode(s) {
  const bits = s.replace(/[^01]/g, "");
  if (bits.length % 8) throw new Error("Bits must come in groups of 8");
  return new TextDecoder().decode(new Uint8Array(bits.match(/.{8}/g)?.map((x) => parseInt(x, 2)) || []));
}
export function rot13(s) { return s.replace(/[a-z]/gi, (c) => String.fromCharCode(((c.charCodeAt(0) - (c <= "Z" ? 65 : 97) + 13) % 26) + (c <= "Z" ? 65 : 97))); }

/* --------------------------------------------------------------------- JWT */
export function decodeJWT(token) {
  const parts = String(token).trim().split(".");
  if (parts.length < 2) throw new Error("A JWT has three parts separated by dots.");
  const part = (s, name) => { try { return JSON.parse(b64decode(s)); } catch { throw new Error(`The ${name} isn't valid Base64URL JSON.`); } };
  const header = part(parts[0], "header"), payload = part(parts[1], "payload");
  const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
  if (!isObj(header)) throw new Error("The header must be a JSON object.");
  if (!isObj(payload)) throw new Error("The payload must be a JSON object.");
  const now = Date.now() / 1000;
  // Only real dates count (seconds since 1970, within the range a Date can hold).
  const num = (v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 8.64e12;
  const times = {};
  for (const k of ["iat", "nbf", "exp", "auth_time"]) if (num(payload[k])) times[k] = new Date(payload[k] * 1000);
  return { header, payload, signature: parts[2] || "", times, expired: num(payload.exp) ? payload.exp < now : null, notYet: num(payload.nbf) ? payload.nbf > now : false };
}

/* ------------------------------------------------------------- lorem ipsum */
const LOREM = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum curabitur pretium tincidunt lacus nunc pulvinar sapien ligula viverra mauris faucibus integer vitae justo eget magna fermentum iaculis morbi tristique senectus netus malesuada fames ac turpis egestas pellentesque habitant varius quam quisque porttitor leo vel orci porta non pulvinar neque laoreet suspendisse interdum".split(" ");
export function lorem({ kind = "paragraphs", count = 3, classic = true, rand = Math.random } = {}) {
  const pick = () => LOREM[Math.floor(rand() * LOREM.length)];
  const sentence = () => { const n = 6 + Math.floor(rand() * 10); const w = Array.from({ length: n }, pick); if (rand() < 0.3) w[Math.floor(n / 2)] += ","; const s = w.join(" "); return s[0].toUpperCase() + s.slice(1) + "."; };
  const paragraph = () => Array.from({ length: 4 + Math.floor(rand() * 4) }, sentence).join(" ");
  let out;
  if (kind === "words") out = Array.from({ length: count }, pick).join(" ");
  else if (kind === "sentences") out = Array.from({ length: count }, sentence).join(" ");
  else if (kind === "list") out = Array.from({ length: count }, () => "- " + sentence()).join("\n");
  else out = Array.from({ length: count }, paragraph).join("\n\n");
  if (classic) {
    const start = "Lorem ipsum dolor sit amet, consectetur adipiscing elit";
    out = kind === "words" ? (start.split(" ").slice(0, count).join(" ").replace(/,$/, "") + " " + out.split(" ").slice(8).join(" ")).trim().split(" ").slice(0, count).join(" ")
      : kind === "list" ? "- " + start + ". " + out.slice(2) : start + ". " + out;
  }
  return out;
}
