// A compact YAML 1.2 reader/writer for FreeTools (YAML ⇄ JSON). Supports block
// mappings and sequences, flow [ ] / { }, plain/quoted scalars with core-schema
// types, comments, literal | and folded > blocks (with +/- chomping), several
// documents (---), simple anchors & aliases (&a / *a), merge keys (<<) and the
// basic !!str/!!int/!!float/!!bool/!!null tags. Not supported: complex keys (?),
// tabs for indentation, custom tag semantics.
//
//   parseYAML(text) → value (first document)   parseYAMLAll(text) → [docs]
//   stringifyYAML(value, { indent: 2 }) → text

export class YAMLError extends Error { constructor(msg, line) { super(line ? `${msg} (line ${line})` : msg); this.line = line; } }

const setKey = (o, k, v) => Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
const isSeqItem = (t) => /^-(\s|$)/.test(t);
// Limits against hostile input: nesting deeper than MAX_DEPTH is refused (it would only exhaust the stack), and
// so is a document whose aliases expand to more than MAX_NODES values (the "billion laughs" trick: a few lines
// of nested aliases that become billions of items once converted to JSON).
export const MAX_DEPTH = 200, MAX_NODES = 1_000_000;
function checkExpansion(v) {
  const memo = new Map();
  const size = (x, depth) => {
    if (x === null || typeof x !== "object") return 1;
    if (memo.has(x)) return memo.get(x);
    if (depth > MAX_DEPTH) throw new YAMLError("This YAML is nested too deeply.");
    let n = 1;
    for (const c of Array.isArray(x) ? x : Object.values(x)) { n += size(c, depth + 1); if (n > MAX_NODES) break; }
    memo.set(x, n);
    if (n > MAX_NODES) throw new YAMLError(`This YAML's aliases (*name) expand to more than ${MAX_NODES.toLocaleString("en")} values, which is too big to convert safely.`);
    return n;
  };
  size(v, 0);
}

export function stripComment(s) {
  let q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === "\\" && q === '"') i++;
      else if (c === q) { if (q === "'" && s[i + 1] === "'") i++; else q = null; }
    } else if (c === '"' || c === "'") { if (i === 0 || /[\s[{,:]/.test(s[i - 1])) q = c; }
    else if (c === "#" && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i).trimEnd();
  }
  return s.trimEnd();
}
function quoteEndAt(s, p) {
  const q = s[p];
  for (let i = p + 1; i < s.length; i++) {
    if (q === '"' && s[i] === "\\") { i++; continue; }
    if (s[i] === q) { if (q === "'" && s[i + 1] === "'") { i++; continue; } return i; }
  }
  return -1;
}
const ESC = { 0: "\0", a: "\x07", b: "\b", t: "\t", "\t": "\t", n: "\n", v: "\v", f: "\f", r: "\r", e: "\x1b", " ": " ", '"': '"', "/": "/", "\\": "\\", N: "\x85", _: "\xa0", L: "", P: "" };
function fold(s) { return s.replace(/[ \t]*(\n[ \t]*)+/g, (m) => { const n = m.split("\n").length - 1; return n === 1 ? " " : "\n".repeat(n - 1); }); }
export function unquote(q) {
  let body = q.slice(1, -1);
  if (q[0] === "'") return fold(body).replace(/''/g, "'");
  body = fold(body.replace(/\\\n[ \t]*/g, ""));
  return body.replace(/\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|.)/g, (m, e) => {
    if (e.length > 1) return String.fromCodePoint(parseInt(e.slice(1), 16));
    if (e in ESC) return ESC[e];
    throw new YAMLError(`Unknown escape \\${e}`);
  });
}
export function scalar(s) {
  if (s === "" || s === "~" || /^(null|Null|NULL)$/.test(s)) return null;
  if (/^(true|True|TRUE)$/.test(s)) return true;
  if (/^(false|False|FALSE)$/.test(s)) return false;
  if (/^[-+]?[0-9]+$/.test(s)) return Number(s);
  if (/^0x[0-9a-fA-F]+$/.test(s)) return parseInt(s.slice(2), 16);
  if (/^0o[0-7]+$/.test(s)) return parseInt(s.slice(2), 8);
  if (/^[-+]?(\.[0-9]+|[0-9]+(\.[0-9]*)?)([eE][-+]?[0-9]+)?$/.test(s)) return Number(s);
  if (/^[-+]?\.(inf|Inf|INF)$/.test(s)) return s[0] === "-" ? -Infinity : Infinity;
  if (/^\.(nan|NaN|NAN)$/.test(s)) return NaN;
  return s;
}
function flowBalanced(s) {
  let d = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if ((c === '"' || c === "'") && (i === 0 || /[\s[{,:]/.test(s[i - 1]))) { const e = quoteEndAt(s, i); if (e < 0) return false; i = e; continue; }
    if (c === "[" || c === "{") d++; else if (c === "]" || c === "}") d--;
  }
  return d <= 0;
}
function keyOf(t) {
  if (!t || isSeqItem(t) || t[0] === "[" || t[0] === "{" || t[0] === "&" || t[0] === "*" || t[0] === "!" || t[0] === "|" || t[0] === ">") return null;
  if (t[0] === '"' || t[0] === "'") {
    const e = quoteEndAt(t, 0);
    if (e < 0) return null;
    const m = /^\s*:(\s|$)/.exec(t.slice(e + 1));
    if (!m) return null;
    return { key: unquote(t.slice(0, e + 1)), rest: t.slice(e + 1 + m[0].length).trim() };
  }
  if (t.startsWith("? ")) throw new YAMLError("Complex keys (?) aren't supported");
  const m = /:(\s|$)/.exec(t);
  if (!m) return null;
  return { key: t.slice(0, m.index).trim(), rest: t.slice(m.index + m[0].length).trim() };
}

function parseFlow(s, line, anchors) {
  let p = 0;
  const err = (m) => { throw new YAMLError(m, line); };
  const ws = () => { while (p < s.length && /\s/.test(s[p])) p++; };
  const tok = (isKey) => {
    ws();
    const c = s[p];
    if (c === '"' || c === "'") { const e = quoteEndAt(s, p); if (e < 0) err("Unclosed quote"); const r = unquote(s.slice(p, e + 1)); p = e + 1; return r; }
    if (c === "*") { const m = /^\*([^\s,[\]{}]+)/.exec(s.slice(p)); p += m[0].length; if (!anchors.has(m[1])) err(`Unknown alias *${m[1]}`); return anchors.get(m[1]); }
    if (c === "[" || c === "{") return val();
    const start = p;
    while (p < s.length) {
      const ch = s[p];
      if (",[]{}".includes(ch)) break;
      if (ch === ":" && isKey && /[\s,[\]{}]/.test(s[p + 1] ?? " ")) break;
      p++;
    }
    const raw = s.slice(start, p).trim();
    return isKey ? raw : scalar(raw);
  };
  let depth = 0;
  const val = () => {
    if (++depth > MAX_DEPTH) err("This YAML is nested too deeply.");
    try { return val1(); } finally { depth--; }
  };
  const val1 = () => {
    ws();
    const c = s[p];
    if (c === "[") {
      p++; const a = []; ws();
      if (s[p] === "]") { p++; return a; }
      for (;;) {
        ws();
        const save = p;
        let item;
        if (s[p] !== "[" && s[p] !== "{" && s[p] !== '"' && s[p] !== "'") {
          const k = tok(true); ws();
          if (s[p] === ":") { p++; const o = {}; setKey(o, String(k), val()); item = o; } else { p = save; item = tok(false); }
        } else item = val();
        a.push(item); ws();
        if (s[p] === ",") { p++; ws(); if (s[p] === "]") { p++; return a; } continue; }
        if (s[p] === "]") { p++; return a; }
        err("Expected , or ] in a [ ] list");
      }
    }
    if (c === "{") {
      p++; const o = {}; ws();
      if (s[p] === "}") { p++; return o; }
      for (;;) {
        const k = tok(true); ws();
        let v = null;
        if (s[p] === ":") { p++; ws(); v = s[p] === "," || s[p] === "}" ? null : tok(false); }
        setKey(o, String(k ?? ""), v); ws();
        if (s[p] === ",") { p++; ws(); if (s[p] === "}") { p++; return o; } continue; }
        if (s[p] === "}") { p++; return o; }
        err("Expected , or } in a { } map");
      }
    }
    return tok(false);
  };
  const v = val(); ws();
  if (p < s.length) err("Unexpected text after a [ ] or { } value");
  return v;
}

function applyTag(v, tag, raw) {
  if (!tag) return v;
  switch (tag) {
    case "!!str": return raw != null ? raw : v == null ? "" : String(v);
    case "!!int": return parseInt(v, 10);
    case "!!float": return parseFloat(v);
    case "!!bool": return v === true || v === "true";
    case "!!null": return null;
    default: return v; // custom tags: value kept as is
  }
}

class Parser {
  // anchors is a Map, so "*toString" or "&__proto__" are just names, never Object.prototype members.
  constructor(lines, base) { this.L = lines; this.i = 0; this.base = base; this.anchors = new Map(); this.depth = 0; }
  ln(i = this.i) { return this.base + i + 1; }
  ind(i) { return /^ */.exec(this.L[i])[0].length; }
  txt(i) { return stripComment(this.L[i].slice(this.ind(i))); }
  blank(i) { return this.txt(i) === ""; }
  skip() { while (this.i < this.L.length && this.blank(this.i)) this.i++; }
  node(min) {
    if (++this.depth > MAX_DEPTH) { this.depth = 0; throw new YAMLError("This YAML is nested too deeply.", this.ln()); }
    try { return this.node1(min); } finally { this.depth = Math.max(0, this.depth - 1); }
  }
  node1(min) {
    this.skip();
    if (this.i >= this.L.length) return null;
    const ind = this.ind(this.i);
    if (ind < min) return null;
    const t = this.txt(this.i);
    if (isSeqItem(t)) return this.seq(ind);
    if (keyOf(t)) return this.map(ind);
    return this.value(t, ind - 1, false);
  }
  seq(ind) {
    const out = [];
    for (;;) {
      this.skip();
      if (this.i >= this.L.length) break;
      const li = this.ind(this.i), t = this.txt(this.i);
      if (li < ind) break;
      if (li > ind) throw new YAMLError("Unexpected indentation", this.ln());
      if (!isSeqItem(t)) break;
      const raw = this.L[this.i];
      const after = raw.slice(li + 1);
      const col = li + 1 + /^ */.exec(after)[0].length;
      const rest = stripComment(raw.slice(col));
      if (rest === "") { this.i++; out.push(this.block(ind, false)); continue; }
      if (isSeqItem(rest) || keyOf(rest)) { this.L[this.i] = " ".repeat(col) + raw.slice(col); out.push(this.node(col)); continue; }
      out.push(this.value(rest, ind, false));
    }
    return out;
  }
  map(ind) {
    const out = {}, merged = new Set();
    for (;;) {
      this.skip();
      if (this.i >= this.L.length) break;
      const li = this.ind(this.i);
      if (li < ind) break;
      if (li > ind) throw new YAMLError("Unexpected indentation", this.ln());
      const t = this.txt(this.i);
      const kv = keyOf(t);
      if (!kv) { if (isSeqItem(t)) throw new YAMLError("A list item can't sit at the same level as map keys here", this.ln()); throw new YAMLError("Expected 'key: value'", this.ln()); }
      const line = this.ln();
      if (kv.key === "<<") {
        const v = this.value(kv.rest, ind, true);
        for (const src of Array.isArray(v) ? v : [v]) if (src && typeof src === "object") for (const [k, x] of Object.entries(src)) if (!Object.prototype.hasOwnProperty.call(out, k)) { setKey(out, k, x); merged.add(k); }
        continue;
      }
      if (merged.has(kv.key)) merged.delete(kv.key);
      else if (Object.prototype.hasOwnProperty.call(out, kv.key)) throw new YAMLError(`Duplicate key "${kv.key}"`, line);
      setKey(out, kv.key, this.value(kv.rest, ind, true));
    }
    return out;
  }
  block(ind, allowSeq) {
    this.skip();
    if (this.i >= this.L.length) return null;
    const li = this.ind(this.i);
    if (li > ind) return this.node(li);
    if (li === ind && allowSeq && isSeqItem(this.txt(this.i))) return this.seq(li);
    return null;
  }
  value(rest, ind, inMap) {
    let anchor = null, tag = null, m;
    for (;;) {
      if ((m = /^&([^\s,[\]{}]+)\s*/.exec(rest))) { anchor = m[1]; rest = rest.slice(m[0].length); }
      else if ((m = /^(![^\s]*)\s*/.exec(rest))) { tag = m[1]; rest = rest.slice(m[0].length); }
      else break;
    }
    let v, raw = null;
    if (rest === "") { this.i++; v = this.block(ind, inMap); }
    else if (/^[|>]/.test(rest)) v = this.blockScalar(rest, ind);
    else if (rest[0] === "*") {
      const name = rest.slice(1).trim();
      if (!this.anchors.has(name)) throw new YAMLError(`Unknown alias *${name}`, this.ln());
      v = this.anchors.get(name); this.i++;
    } else {
      if (tag === "!!str" && !/^["'[{]/.test(rest)) raw = rest;
      v = this.inline(rest, ind);
      if (raw != null && typeof v === "string") raw = v; // multi-line plain
    }
    v = applyTag(v, tag, raw);
    if (anchor) this.anchors.set(anchor, v);
    return v;
  }
  inline(s, ind) {
    const start = this.ln();
    this.i++;
    const c = s[0];
    if (c === '"' || c === "'") {
      while (quoteEndAt(s, 0) < 0 && this.i < this.L.length) { s += "\n" + this.L[this.i].trim(); this.i++; }
      const e = quoteEndAt(s, 0);
      if (e < 0) throw new YAMLError("Unclosed quoted string", start);
      if (stripComment(s.slice(e + 1)).trim()) throw new YAMLError("Unexpected text after a quoted string", start);
      return unquote(s.slice(0, e + 1));
    }
    if (c === "[" || c === "{") {
      while (!flowBalanced(s) && this.i < this.L.length) { s += " " + this.txt(this.i); this.i++; }
      return parseFlow(s, start, this.anchors);
    }
    while (this.i < this.L.length) {
      if (this.blank(this.i)) {
        let j = this.i;
        while (j < this.L.length && this.blank(j)) j++;
        if (j < this.L.length && this.ind(j) > ind && !keyOf(this.txt(j)) && !isSeqItem(this.txt(j))) { s += "\n".repeat(j - this.i); this.i = j; continue; }
        break;
      }
      if (this.ind(this.i) <= ind) break;
      const t = this.txt(this.i);
      if (keyOf(t) || isSeqItem(t)) break;
      s += (s.endsWith("\n") ? "" : " ") + t;
      this.i++;
    }
    return scalar(s.trim());
  }
  blockScalar(head, ind) {
    const m = /^([|>])([+-]?)([1-9]?)([+-]?)$/.exec(head.trim());
    if (!m) throw new YAMLError("Bad block scalar header " + head, this.ln());
    const folded = m[1] === ">", chomp = m[2] || m[4], explicit = m[3] ? +m[3] : 0;
    this.i++;
    const lines = [];
    let cind = explicit ? Math.max(0, ind) + explicit : 0;
    while (this.i < this.L.length) {
      const raw = this.L[this.i];
      if (raw.trim() === "") { lines.push(""); this.i++; continue; }
      const li = this.ind(this.i);
      if (!cind) { if (li <= ind) break; cind = li; }
      if (li < cind) break;
      lines.push(raw.slice(cind)); this.i++;
    }
    let end = lines.length;
    while (end > 0 && lines[end - 1] === "") end--;
    const body = lines.slice(0, end), trail = lines.length - end;
    let text;
    if (!folded) text = body.join("\n");
    else {
      text = body[0] ?? "";
      for (let k = 1; k < body.length; k++) {
        const l = body[k], p = body[k - 1];
        const normal = (x) => x !== "" && !/^\s/.test(x);
        const sep = normal(p) && normal(l) ? " " : l === "" && normal(p) ? "" : "\n";
        text += sep + l;
      }
    }
    if (!body.length) return chomp === "+" ? "\n".repeat(trail) : "";
    if (chomp === "-") return text;
    if (chomp === "+") return text + "\n" + "\n".repeat(trail);
    return text + "\n";
  }
}

export function parseYAMLAll(text) {
  const raw = String(text ?? "").replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");
  if (raw.length > 1 && raw[raw.length - 1] === "") raw.pop(); // a final newline ends the last line, it isn't an extra empty one (matters for |+ blocks)
  const docs = [];
  let cur = [], base = 0, explicit = false, inDoc = false;
  const flush = () => {
    if (explicit || cur.some((l) => stripComment(l.trim()))) {
      const bad = cur.findIndex((l) => /^ *\t/.test(l) && l.trim());
      if (bad >= 0) throw new YAMLError("Tabs can't be used for indentation", base + bad + 1);
      const p = new Parser(cur, base);
      const v = p.node(0);
      p.skip();
      if (p.i < cur.length) throw new YAMLError("Unexpected content: check the indentation", p.ln());
      checkExpansion(v);
      docs.push(v);
    }
    cur = []; explicit = false;
  };
  raw.forEach((line, i) => {
    if (!inDoc && /^%/.test(line)) { base = i + 1; return; }
    const m = /^---(\s+(.*))?$/.exec(line);
    if (m) { if (inDoc || cur.length) flush(); explicit = true; inDoc = true; base = i; cur = [m[2] ? m[2] : ""]; return; }
    if (/^\.\.\.\s*$/.test(line)) { flush(); inDoc = false; base = i + 1; return; }
    if (!cur.length) base = i;
    if (stripComment(line.trim())) inDoc = true;
    cur.push(line);
  });
  flush();
  return docs;
}
export function parseYAML(text) { const d = parseYAMLAll(text); return d.length ? d[0] : null; }

/* ---------------------------------------------------------------- writer */
function quoteStr(s) {
  if (s === "" || /^\s|\s$/.test(s) || /^[-?:,[\]{}#&*!|>'"%@`]/.test(s) || /: |:$| #|[\x00-\x1f\x7f\x85]/.test(s) ||
    scalar(s) !== s || /^(---|\.\.\.)/.test(s) || /^(y|n|yes|no|on|off)$/i.test(s)) return JSON.stringify(s);
  return s;
}
function inl(v) {
  if (v === null || v === undefined) return "null";
  if (typeof v === "boolean") return String(v);
  if (typeof v === "number") return Number.isNaN(v) ? ".nan" : v === Infinity ? ".inf" : v === -Infinity ? "-.inf" : String(v);
  if (Array.isArray(v)) return "[]";
  if (typeof v === "object") return "{}";
  return quoteStr(String(v));
}
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const nonEmpty = (v) => (Array.isArray(v) ? v.length > 0 : isObj(v) && Object.keys(v).length > 0);
function lit(s, n) {
  if (s.trim() === "" || /^\s/.test(s) || /[\r\x00-\x08\x0b-\x1f\x7f]/.test(s)) return JSON.stringify(s);
  let head, body;
  if (!s.endsWith("\n")) { head = "|-"; body = s; } else if (s.endsWith("\n\n")) { head = "|+"; body = s.slice(0, -1); } else { head = "|"; body = s.slice(0, -1); }
  return head + "\n" + body.split("\n").map((l) => (l ? " ".repeat(n) + l : "")).join("\n");
}
function block(v, n, I) {
  const p = " ".repeat(n), lines = [];
  if (Array.isArray(v)) {
    for (const x of v) {
      if (nonEmpty(x)) lines.push(p + "-" + " ".repeat(I - 1) + block(x, n + I, I).slice(n + I));
      else if (typeof x === "string" && x.includes("\n")) lines.push(p + "- " + lit(x, n + I));
      else lines.push(p + "- " + inl(x));
    }
  } else {
    for (const [k, x] of Object.entries(v)) {
      const key = p + quoteStr(k) + ":";
      if (nonEmpty(x)) lines.push(key + "\n" + block(x, n + I, I));
      else if (typeof x === "string" && x.includes("\n")) lines.push(key + " " + lit(x, n + I));
      else lines.push(key + " " + inl(x));
    }
  }
  return lines.join("\n");
}
export function stringifyYAML(v, { indent = 2 } = {}) {
  const I = Math.max(2, Math.min(8, indent | 0));
  if (nonEmpty(v)) return block(v, 0, I) + "\n";
  if (typeof v === "string" && v.includes("\n")) return lit(v, I) + "\n";
  return inl(v) + "\n";
}
