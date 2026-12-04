// FreeTools round 3 (dev3): pure helpers for the developer tools: JSON → code
// types, URL parts, semantic versions and ranges, TOML / INI / .env parsing and
// writing, cubic-bezier easing, type scales and clamp(), meta tags, seeded mock
// data, placeholder SVGs, TOTP/HOTP (RFC 4226/6238) and CSS unit conversion.
// Tested in tests/dev3.test.mjs. No DOM, no network.
import { parseYAML, stringifyYAML } from "./yaml.js";
import { ownGet, ownSet } from "./guard.js";

/* =================================================================== names */
const words = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, "$1 $2").split(/[^A-Za-z0-9]+/).filter(Boolean);
export const pascal = (s) => { const w = words(s); const r = w.map((x) => x[0].toUpperCase() + x.slice(1).toLowerCase()).join(""); return /^[0-9]/.test(r) ? "T" + r : r || "Field"; };
export const camel = (s) => { const p = pascal(s); return p[0].toLowerCase() + p.slice(1); };
export const snake = (s) => { const r = words(s).map((x) => x.toLowerCase()).join("_"); return /^[0-9]/.test(r) ? "f_" + r : r || "field"; };
const singular = (s) => (/ies$/i.test(s) ? s.slice(0, -3) + "y" : /(ss|us)$/i.test(s) ? s : /s$/i.test(s) && s.length > 2 ? s.slice(0, -1) : s + "Item");

/* ======================================================= JSON → code types */
function infer(v) {
  if (v === null) return { k: "null" };
  if (Array.isArray(v)) { let it = null; for (const x of v) it = it ? merge(it, infer(x)) : infer(x); return { k: "array", item: it || { k: "any" } }; }
  if (typeof v === "object") { const f = new Map(); for (const [k, x] of Object.entries(v)) f.set(k, { t: infer(x), opt: false }); return { k: "object", fields: f }; }
  if (typeof v === "number") return { k: Number.isInteger(v) ? "int" : "float" };
  if (typeof v === "boolean") return { k: "bool" };
  return { k: "string" };
}
function merge(a, b) {
  if (a.k === "null" && b.k === "null") return a;
  if (a.k === "null") return { ...b, nullable: true };
  if (b.k === "null") return { ...a, nullable: true };
  const nullable = a.nullable || b.nullable;
  const w = (n) => (nullable ? { ...n, nullable: true } : n);
  if (a.k === b.k && a.k !== "array" && a.k !== "object") return w({ ...a });
  if ((a.k === "int" && b.k === "float") || (a.k === "float" && b.k === "int")) return w({ k: "float" });
  if (a.k === "array" && b.k === "array") return w({ k: "array", item: merge(a.item, b.item) });
  if (a.k === "object" && b.k === "object") {
    const f = new Map();
    for (const [k, x] of a.fields) { const y = b.fields.get(k); f.set(k, y ? { t: merge(x.t, y.t), opt: x.opt || y.opt } : { t: x.t, opt: true }); }
    for (const [k, y] of b.fields) if (!a.fields.has(k)) f.set(k, { t: y.t, opt: true });
    return w({ k: "object", fields: f });
  }
  if (a.k === "any") return a;
  return w({ k: "any" });
}
const GO_INIT = { id: "ID", url: "URL", uri: "URI", api: "API", http: "HTTP", json: "JSON", ip: "IP", uuid: "UUID", html: "HTML", sql: "SQL" };
const goName = (s) => { const w = words(s); const r = w.map((x) => GO_INIT[x.toLowerCase()] || x[0].toUpperCase() + x.slice(1).toLowerCase()).join(""); return /^[0-9]/.test(r) ? "F" + r : r || "Field"; };
export const LANGS = [["ts", "TypeScript"], ["go", "Go"], ["python", "Python"], ["csharp", "C#"], ["rust", "Rust"], ["kotlin", "Kotlin"]];

export function jsonToTypes(value, lang = "ts", rootName = "Root") {
  let root = infer(value), rootArray = false;
  if (root.k === "array") { rootArray = true; root = root.item; }
  if (root.k !== "object") throw new Error("Give a JSON object (or an array of objects) to make types from.");
  rootName = pascal(rootName) || "Root";
  const decls = [], used = new Set();
  const name = (base) => { let n = base, i = 2; while (used.has(n)) n = base + i++; used.add(n); return n; };
  const collect = (node, base) => {
    if (node.k === "object") {
      if (!node.name) { node.name = name(base); decls.push(node); for (const [k, f] of node.fields) collect(f.t, pascal(k)); }
    } else if (node.k === "array") collect(node.item, singular(base));
  };
  collect(root, rootArray ? rootName + "Item" : rootName);
  const prim = {
    ts: { string: "string", int: "number", float: "number", bool: "boolean", any: "any", null: "null" },
    go: { string: "string", int: "int64", float: "float64", bool: "bool", any: "interface{}", null: "interface{}" },
    python: { string: "str", int: "int", float: "float", bool: "bool", any: "Any", null: "None" },
    csharp: { string: "string", int: "long", float: "double", bool: "bool", any: "object", null: "object" },
    rust: { string: "String", int: "i64", float: "f64", bool: "bool", any: "serde_json::Value", null: "Option<serde_json::Value>" },
    kotlin: { string: "String", int: "Long", float: "Double", bool: "Boolean", any: "JsonElement", null: "JsonElement?" },
  }[lang];
  if (!prim) throw new Error("Unknown language");
  const tx = (n) => {
    let s;
    if (n.k === "object") s = n.name;
    else if (n.k === "array") {
      const i = tx(n.item);
      s = lang === "ts" ? (/[| ]/.test(i) ? `(${i})[]` : i + "[]") : lang === "go" ? "[]" + i : lang === "python" ? `List[${i}]` : lang === "csharp" ? `List<${i}>` : lang === "rust" ? `Vec<${i}>` : `List<${i}>`;
    } else s = prim[n.k];
    if (n.nullable && n.k !== "null" && n.k !== "any") {
      if (lang === "ts") s += " | null"; else if (lang === "go") s = n.k === "array" ? s : "*" + s; else if (lang === "python") s = `Optional[${s}]`;
      else if (lang === "csharp") s += "?"; else if (lang === "rust") s = `Option<${s}>`; else s += "?";
    }
    return s;
  };
  const out = [];
  if (lang === "ts") {
    for (const d of decls) {
      out.push(`export interface ${d.name} {`);
      for (const [k, f] of d.fields) out.push(`  ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}${f.opt ? "?" : ""}: ${tx(f.t)};`);
      out.push("}", "");
    }
    if (rootArray) out.push(`export type ${rootName} = ${decls[0].name}[];`, "");
  } else if (lang === "go") {
    for (const d of decls) {
      const rows = [...d.fields].map(([k, f]) => [goName(k), (f.opt && f.t.k === "object" ? "*" : "") + tx(f.t), `\`json:"${k}${f.opt ? ",omitempty" : ""}"\``]);
      const w1 = Math.max(0, ...rows.map((r) => r[0].length)), w2 = Math.max(0, ...rows.map((r) => r[1].length));
      out.push(`type ${d.name} struct {`, ...rows.map((r) => `\t${r[0].padEnd(w1)} ${r[1].padEnd(w2)} ${r[2]}`), "}", "");
    }
  } else if (lang === "python") {
    out.push("from dataclasses import dataclass", "from typing import Any, List, Optional", "", "");
    for (const d of [...decls].reverse()) {
      out.push("@dataclass", `class ${d.name}:`);
      const fs = [...d.fields].sort((a, b) => a[1].opt - b[1].opt);
      if (!fs.length) out.push("    pass");
      for (const [k, f] of fs) { let t = tx(f.t); if (f.opt && !t.startsWith("Optional[")) t = `Optional[${t}]`; out.push(`    ${snake(k)}: ${t}${f.opt ? " = None" : ""}`); }
      out.push("", "");
    }
  } else if (lang === "csharp") {
    out.push("using System.Collections.Generic;", "using System.Text.Json.Serialization;", "");
    for (const d of decls) {
      out.push(`public class ${d.name}`, "{");
      for (const [k, f] of d.fields) { let t = tx(f.t); if (f.opt && !t.endsWith("?")) t += "?"; out.push(`    [JsonPropertyName("${k}")]`, `    public ${t} ${pascal(k)} { get; set; }`, ""); }
      if (out[out.length - 1] === "") out.pop();
      out.push("}", "");
    }
  } else if (lang === "rust") {
    out.push("use serde::{Deserialize, Serialize};", "");
    for (const d of decls) {
      out.push("#[derive(Debug, Clone, Serialize, Deserialize)]", `pub struct ${d.name} {`);
      for (const [k, f] of d.fields) {
        let t = tx(f.t); if (f.opt && !t.startsWith("Option<")) t = `Option<${t}>`;
        const n = snake(k), safe = ["type", "match", "fn", "struct", "enum", "use", "mod", "ref", "self", "move", "loop", "impl", "trait", "where"].includes(n) ? "r#" + n : n;
        if (n !== k) out.push(`    #[serde(rename = "${k}")]`);
        out.push(`    pub ${safe}: ${t},`);
      }
      out.push("}", "");
    }
  } else {
    out.push("import kotlinx.serialization.SerialName", "import kotlinx.serialization.Serializable", "import kotlinx.serialization.json.JsonElement", "");
    for (const d of decls) {
      out.push("@Serializable", `data class ${d.name}(`);
      for (const [k, f] of d.fields) { let t = tx(f.t); const opt = f.opt || t.endsWith("?"); if (opt && !t.endsWith("?")) t += "?"; out.push(`    @SerialName("${k}") val ${camel(k)}: ${t}${opt ? " = null" : ""},`); }
      out.push(")", "");
    }
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/* ===================================================================== URL */
export function parseURL(s) {
  const u = new URL(String(s).trim());
  return { href: u.href, protocol: u.protocol.replace(/:$/, ""), username: decodeURIComponent(u.username), password: decodeURIComponent(u.password),
    hostname: u.hostname, port: u.port, defaultPort: { http: "80", https: "443", ftp: "21", ws: "80", wss: "443" }[u.protocol.replace(/:$/, "")] || "",
    pathname: u.pathname, segments: u.pathname.split("/").filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return x; } }),
    params: [...u.searchParams.entries()], hash: u.hash.replace(/^#/, ""), origin: u.origin };
}
export function buildURL(base, params, hash) {
  const u = new URL(String(base).trim());
  u.search = "";
  for (const [k, v] of params) if (k !== "") u.searchParams.append(k, v);
  if (hash !== undefined) u.hash = hash ? "#" + hash : "";
  return u.href;
}

/* ================================================================== semver */
const SV = /^\s*[v=]?\s*(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?\s*$/;
export function parseSemver(s) {
  const m = SV.exec(String(s));
  if (!m || [m[1], m[2], m[3]].some((x) => +x > Number.MAX_SAFE_INTEGER)) return null; // as other semver tools do
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split(".") : [], build: m[5] ? m[5].split(".") : [] };
}
export const fmtSemver = (v) => `${v.major}.${v.minor}.${v.patch}${v.pre.length ? "-" + v.pre.join(".") : ""}${v.build && v.build.length ? "+" + v.build.join(".") : ""}`;
const asV = (v) => { const p = typeof v === "string" ? parseSemver(v) : v; if (!p) throw new Error(`"${v}" isn't a valid version (like 1.2.3)`); return p; };
function cmpIds(a, b) {
  const an = /^\d+$/.test(a), bn = /^\d+$/.test(b);
  if (an && bn) return Math.sign(+a - +b);
  if (an) return -1; if (bn) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}
export function compareSemver(a, b) {
  a = asV(a); b = asV(b);
  for (const k of ["major", "minor", "patch"]) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
  if (!a.pre.length && !b.pre.length) return 0;
  if (!a.pre.length) return 1; if (!b.pre.length) return -1;
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    if (a.pre[i] === undefined) return -1; if (b.pre[i] === undefined) return 1;
    const c = cmpIds(a.pre[i], b.pre[i]); if (c) return c;
  }
  return 0;
}
export const sortSemver = (list) => [...list].sort(compareSemver);
const PART = /^[v=]?(\*|x|X|0|[1-9]\d*)(?:\.(\*|x|X|0|[1-9]\d*))?(?:\.(\*|x|X|0|[1-9]\d*))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
function partial(s) {
  const m = PART.exec(s);
  if (!m) throw new Error(`"${s}" isn't a version or range`);
  if ([m[1], m[2], m[3]].some((x) => x && +x > Number.MAX_SAFE_INTEGER)) throw new Error(`"${s.length > 40 ? s.slice(0, 40) + "…" : s}" has a number that's too big`);
  const n = (x) => (x === undefined || /^[*xX]$/.test(x) ? null : +x);
  const r = { major: n(m[1]), minor: n(m[2]), patch: n(m[3]), pre: m[4] ? m[4].split(".") : [] };
  if (r.major === null) r.minor = r.patch = null; else if (r.minor === null) r.patch = null;
  return r;
}
const V = (M, m, p, pre = []) => ({ major: M, minor: m, patch: p, pre, build: [] });
const C = (op, v) => ({ op, v });
function desugar(tok) {
  const m = /^(\^|~>?|>=|<=|>|<|=)?(.*)$/.exec(tok);
  const op = m[1] || "", p = partial(m[2] || "*");
  const { major: M, minor: mi, patch: pa, pre } = p;
  if (M === null) return op === "<" || op === ">" ? [C("<", V(0, 0, 0, ["0"]))] : [];
  if (op === "^") {
    if (mi === null) return [C(">=", V(M, 0, 0)), C("<", V(M + 1, 0, 0, ["0"]))];
    if (pa === null) return M > 0 ? [C(">=", V(M, mi, 0)), C("<", V(M + 1, 0, 0, ["0"]))] : [C(">=", V(0, mi, 0)), C("<", V(0, mi + 1, 0, ["0"]))];
    const lo = C(">=", V(M, mi, pa, pre));
    if (M > 0) return [lo, C("<", V(M + 1, 0, 0, ["0"]))];
    if (mi > 0) return [lo, C("<", V(0, mi + 1, 0, ["0"]))];
    return [lo, C("<", V(0, 0, pa + 1, ["0"]))];
  }
  if (op === "~" || op === "~>") {
    if (mi === null) return [C(">=", V(M, 0, 0)), C("<", V(M + 1, 0, 0, ["0"]))];
    return [C(">=", V(M, mi, pa ?? 0, pa === null ? [] : pre)), C("<", V(M, mi + 1, 0, ["0"]))];
  }
  if (op === "" || op === "=") {
    if (mi === null) return [C(">=", V(M, 0, 0)), C("<", V(M + 1, 0, 0, ["0"]))];
    if (pa === null) return [C(">=", V(M, mi, 0)), C("<", V(M, mi + 1, 0, ["0"]))];
    return [C("=", V(M, mi, pa, pre))];
  }
  if (op === ">") {
    if (mi === null) return [C(">=", V(M + 1, 0, 0))];
    if (pa === null) return [C(">=", V(M, mi + 1, 0))];
    return [C(">", V(M, mi, pa, pre))];
  }
  if (op === ">=") return [C(">=", V(M, mi ?? 0, pa ?? 0, pa === null ? [] : pre))];
  if (op === "<") return [C("<", pa === null ? V(M, mi ?? 0, 0, ["0"]) : V(M, mi, pa, pre))];
  // <=
  if (mi === null) return [C("<", V(M + 1, 0, 0, ["0"]))];
  if (pa === null) return [C("<", V(M, mi + 1, 0, ["0"]))];
  return [C("<=", V(M, mi, pa, pre))];
}
export function parseRange(range) {
  return String(range).split("||").map((set) => {
    set = set.trim().replace(/(\^|~>?|>=|<=|>|<|=)\s+/g, "$1");
    const hy = /^(\S+)\s+-\s+(\S+)$/.exec(set);
    if (hy) {
      const lo = partial(hy[1]), hi = partial(hy[2]);
      const out = lo.major === null ? [] : [C(">=", V(lo.major, lo.minor ?? 0, lo.patch ?? 0, lo.patch === null ? [] : lo.pre))];
      if (hi.major !== null) out.push(hi.minor === null ? C("<", V(hi.major + 1, 0, 0, ["0"])) : hi.patch === null ? C("<", V(hi.major, hi.minor + 1, 0, ["0"])) : C("<=", V(hi.major, hi.minor, hi.patch, hi.pre)));
      return out;
    }
    return set ? set.split(/\s+/).flatMap(desugar) : [];
  });
}
const test1 = (v, { op, v: c }) => { const r = compareSemver(v, c); return op === "=" ? r === 0 : op === ">" ? r > 0 : op === ">=" ? r >= 0 : op === "<" ? r < 0 : r <= 0; };
export function satisfies(version, range) {
  const v = asV(version);
  return parseRange(range).some((set) => {
    if (!set.every((c) => test1(v, c))) return false;
    if (!v.pre.length) return true;
    // A prerelease only matches if a comparator in the set has a prerelease on the same x.y.z.
    return set.some((c) => c.v.pre.length && !(c.v.pre.length === 1 && c.v.pre[0] === "0" && c.op === "<") && c.v.major === v.major && c.v.minor === v.minor && c.v.patch === v.patch);
  });
}
export const describeRange = (range) => parseRange(range).map((set) => (set.length ? set.map((c) => c.op + fmtSemver(c.v)).join(" ") : "any version")).join("  or  ");
export function bumpSemver(version, kind, id = "") {
  const v = { ...asV(version) }; v.pre = [...v.pre]; v.build = [];
  const preStart = id ? [id, "0"] : ["0"];
  if (kind === "major") { if (!(v.pre.length && v.minor === 0 && v.patch === 0)) v.major++; v.minor = 0; v.patch = 0; v.pre = []; }
  else if (kind === "minor") { if (!(v.pre.length && v.patch === 0)) v.minor++; v.patch = 0; v.pre = []; }
  else if (kind === "patch") { if (!v.pre.length) v.patch++; v.pre = []; }
  else if (kind === "premajor") { v.major++; v.minor = 0; v.patch = 0; v.pre = preStart; }
  else if (kind === "preminor") { v.minor++; v.patch = 0; v.pre = preStart; }
  else if (kind === "prepatch") { v.patch++; v.pre = preStart; }
  else if (kind === "prerelease") {
    if (!v.pre.length) { v.patch++; v.pre = preStart; }
    else if (id && v.pre[0] !== id) v.pre = preStart;
    else { let i = v.pre.length - 1; while (i >= 0 && !/^\d+$/.test(v.pre[i])) i--; if (i < 0) v.pre.push("0"); else v.pre[i] = String(+v.pre[i] + 1); }
  }
  return fmtSemver(v);
}

/* ==================================================================== TOML */
export class ConfigError extends Error { constructor(msg, line) { super(line ? `Line ${line}: ${msg}` : msg); this.line = line; } }
const DT = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?|^\d{2}:\d{2}:\d{2}(?:\.\d+)?/;
export function parseTOML(src) {
  const s = String(src).replace(/\r\n?/g, "\n");
  let p = 0;
  const line = (q = p) => s.slice(0, q).split("\n").length;
  const fail = (m, q) => { throw new ConfigError(m, line(q)); };
  const root = {};
  const defined = new Set(); // objects created by [table] headers or key assignments (inline/frozen)
  const frozen = new WeakSet(); // inline tables / static arrays
  let cur = root;
  const ws = () => { while (s[p] === " " || s[p] === "\t") p++; };
  const wsnl = () => { for (;;) { ws(); if (s[p] === "#") { while (p < s.length && s[p] !== "\n") p++; } if (s[p] === "\n") { p++; continue; } break; } };
  const eol = () => { ws(); if (s[p] === "#") while (p < s.length && s[p] !== "\n") p++; if (p < s.length && s[p] !== "\n") fail(`Unexpected "${s[p]}" after the value`); };
  const esc = (q) => {
    const c = s[p++];
    const map = { b: "\b", t: "\t", n: "\n", f: "\f", r: "\r", '"': '"', "\\": "\\", e: "\x1b" };
    if (c in map) return map[c];
    if (c === "u" || c === "U") { const n = c === "u" ? 4 : 8, hx = s.slice(p, p + n); if (!/^[0-9a-fA-F]+$/.test(hx) || hx.length !== n) fail("Bad \\u escape", q); p += n; return String.fromCodePoint(parseInt(hx, 16)); }
    fail(`Unknown escape \\${c}`, p - 1);
  };
  const str = () => {
    const q = p;
    if (s.startsWith('"""', p)) {
      p += 3; if (s[p] === "\n") p++;
      let out = "";
      for (;;) {
        if (p >= s.length) fail('Unclosed """ string', q);
        if (s.startsWith('"""', p)) { let n = 3; while (s[p + n] === '"' && n < 5) n++; out += '"'.repeat(n - 3); p += n; return out; }
        if (s[p] === "\\") { const m = /^\\[ \t]*\n\s*/.exec(s.slice(p, p + 10000)); if (m) { p += m[0].length; continue; } p++; out += esc(q); continue; }
        out += s[p++];
      }
    }
    if (s.startsWith("'''", p)) {
      p += 3; if (s[p] === "\n") p++;
      const e =s.indexOf("'''", p); if (e < 0) fail("Unclosed ''' string", q);
      let n = 3; while (s[e + n] === "'" && n < 5) n++;
      const out = s.slice(p, e + n - 3); p = e + n; return out;
    }
    if (s[p] === "'") { const e = s.indexOf("'", p + 1), nl = s.indexOf("\n", p + 1); if (e < 0 || (nl >= 0 && nl < e)) fail("Unclosed ' string", q); const out = s.slice(p + 1, e); p = e + 1; return out; }
    p++;
    let out = "";
    for (;;) {
      const c = s[p];
      if (c === undefined || c === "\n") fail('Unclosed " string', q);
      if (c === '"') { p++; return out; }
      if (c === "\\") { p++; out += esc(q); continue; }
      out += c; p++;
    }
  };
  const key = () => {
    const parts = [];
    for (;;) {
      ws();
      if (s[p] === '"' || s[p] === "'") parts.push(str());
      else { const m = /^[A-Za-z0-9_-]+/.exec(s.slice(p, p + 256)); if (!m) fail(p >= s.length || s[p] === "\n" ? "Expected a key" : `Unexpected "${s[p]}" in a key`); parts.push(m[0]); p += m[0].length; }
      ws();
      if (s[p] === ".") { p++; continue; }
      return parts;
    }
  };
  const value = () => {
    ws();
    const c = s[p], q = p;
    if (c === '"' || c === "'") return str();
    if (c === "[") {
      p++; const arr = [];
      for (;;) { wsnl(); if (s[p] === "]") { p++; break; } arr.push(value()); wsnl(); if (s[p] === ",") { p++; continue; } if (s[p] === "]") { p++; break; } fail("Expected , or ] in the array", p); }
      frozen.add(arr); return arr;
    }
    if (c === "{") {
      p++; const obj = {}; ws();
      if (s[p] === "}") { p++; frozen.add(obj); return obj; }
      for (;;) { const k = key(); if (s[p] !== "=") fail("Expected = in the inline table"); p++; assign(obj, k, value(), q); ws(); if (s[p] === ",") { p++; continue; } if (s[p] === "}") { p++; break; } fail("Expected , or } in the inline table"); }
      frozen.add(obj); return obj;
    }
    const rest = s.slice(p, p + 64);
    let m;
    if ((m = /^(true|false)(?![A-Za-z0-9_-])/.exec(rest))) { p += m[0].length; return m[1] === "true"; }
    if ((m = DT.exec(rest))) { p += m[0].length; return m[0]; }
    if ((m = /^[+-]?(inf|nan)\b/.exec(rest))) { p += m[0].length; return m[1] === "nan" ? NaN : m[0][0] === "-" ? -Infinity : Infinity; }
    if ((m = /^0x[0-9A-Fa-f](?:_?[0-9A-Fa-f])*|^0o[0-7](?:_?[0-7])*|^0b[01](?:_?[01])*/.exec(rest))) { p += m[0].length; const t = m[0].replace(/_/g, ""); return Number(t[1] === "o" ? "0o" + t.slice(2) : t); }
    if ((m = /^[+-]?(?:0|[1-9](?:_?\d)*)(?:\.\d(?:_?\d)*)?(?:[eE][+-]?\d(?:_?\d)*)?/.exec(rest)) && m[0] && !/^[A-Za-z_]/.test(rest.slice(m[0].length))) { p += m[0].length; return Number(m[0].replace(/_/g, "")); }
    fail(c === undefined || c === "\n" ? "Missing value after =" : `Can't read the value starting "${rest.split("\n")[0].slice(0, 20)}"`, q);
  };
  function assign(obj, parts, v, q) {
    let o = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      const k = parts[i];
      // Own keys only: "__proto__" or "constructor" in a file is plain data, never the object's prototype.
      let n = ownGet(o, k);
      if (n === undefined) n = ownSet(o, k, {});
      else if (typeof n !== "object" || Array.isArray(n) || frozen.has(n)) fail(`"${parts.slice(0, i + 1).join(".")}" is already set to a value`, q);
      o = n;
    }
    const last = parts[parts.length - 1];
    if (Object.prototype.hasOwnProperty.call(o, last)) fail(`Duplicate key "${parts.join(".")}"`, q);
    ownSet(o, last, v);
  }
  for (;;) {
    wsnl();
    if (p >= s.length) break;
    const q = p;
    if (s[p] === "[") {
      const arrT = s[p + 1] === "[";
      p += arrT ? 2 : 1;
      const parts = key();
      if (arrT ? !s.startsWith("]]", p) : s[p] !== "]") fail(`Expected ${arrT ? "]]" : "]"} to close the header`);
      p += arrT ? 2 : 1;
      eol();
      let o = root;
      for (let i = 0; i < parts.length - 1; i++) {
        const k = parts[i];
        let n = ownGet(o, k);
        if (n === undefined) n = ownSet(o, k, {});
        if (Array.isArray(n)) { if (frozen.has(n)) fail(`"${k}" is a static array`, q); n = n[n.length - 1]; }
        else if (typeof n !== "object" || frozen.has(n)) fail(`"${parts.slice(0, i + 1).join(".")}" is already set to a value`, q);
        o = n;
      }
      const last = parts[parts.length - 1];
      if (arrT) {
        let a = ownGet(o, last);
        if (a === undefined) a = ownSet(o, last, []);
        if (!Array.isArray(a) || frozen.has(a)) fail(`"${parts.join(".")}" isn't an array of tables`, q);
        const t = {}; a.push(t); cur = t;
      } else {
        let t = ownGet(o, last);
        if (t === undefined) t = ownSet(o, last, {});
        else if (typeof t !== "object" || Array.isArray(t) || frozen.has(t) || defined.has(t)) fail(`Table [${parts.join(".")}] is defined twice`, q);
        defined.add(t); cur = t;
      }
      continue;
    }
    const parts = key();
    if (s[p] !== "=") fail(`Expected = after the key "${parts.join(".")}"`);
    p++;
    const v = value();
    assign(cur, parts, v, q);
    eol();
  }
  return root;
}
const tomlKey = (k) => (/^[A-Za-z0-9_-]+$/.test(k) ? k : JSON.stringify(k));
function tomlVal(v, path) {
  if (v === null || v === undefined) throw new ConfigError(`TOML has no null/empty value (at "${path}")`);
  if (typeof v === "string") return JSON.stringify(v).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  if (typeof v === "number") return Number.isNaN(v) ? "nan" : v === Infinity ? "inf" : v === -Infinity ? "-inf" : Number.isInteger(v) && Math.abs(v) < 1e21 ? String(v) : (String(v).includes(".") || String(v).includes("e") ? String(v) : String(v) + ".0");
  if (typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return "[" + v.map((x, i) => tomlVal(x, path + "[" + i + "]")).join(", ") + "]";
  return "{ " + Object.entries(v).map(([k, x]) => tomlKey(k) + " = " + tomlVal(x, path + "." + k)).join(", ") + " }";
}
const isTable = (v) => v && typeof v === "object" && !Array.isArray(v);
const isTableArr = (v) => Array.isArray(v) && v.length > 0 && v.every(isTable);
export function stringifyTOML(obj) {
  if (!isTable(obj)) throw new ConfigError("TOML needs an object at the top level.");
  const out = [];
  const emit = (o, path, header) => {
    const simple = Object.entries(o).filter(([, v]) => v !== undefined && !isTable(v) && !isTableArr(v));
    const nested = Object.entries(o).filter(([, v]) => isTable(v) || isTableArr(v));
    if (header && (simple.length || !nested.length || header.startsWith("[["))) out.push((out.length ? "\n" : "") + header);
    for (const [k, v] of simple) out.push(`${tomlKey(k)} = ${tomlVal(v, path.concat(k).join("."))}`);
    for (const [k, v] of nested) {
      const p = path.concat(tomlKey(k));
      if (isTable(v)) emit(v, p, `[${p.join(".")}]`);
      else for (const t of v) emit(t, p, `[[${p.join(".")}]]`);
    }
  };
  emit(obj, [], "");
  return out.join("\n").replace(/^\n+/, "") + "\n";
}

/* ===================================================================== INI */
const iniScalar = (raw) => {
  const v = raw.trim();
  if (/^".*"$/.test(v)) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
  if (/^'.*'$/.test(v)) return v.slice(1, -1);
  if (/^(true|yes|on)$/i.test(v)) return true;
  if (/^(false|no|off)$/i.test(v)) return false;
  if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(v) && v.length < 16) return Number(v);
  return v;
};
export function parseINI(src) {
  const root = {};
  let cur = root;
  String(src).replace(/\r\n?/g, "\n").split("\n").forEach((raw, i) => {
    const t = raw.trim();
    if (!t || t[0] === ";" || t[0] === "#") return;
    let m;
    if ((m = /^\[([^\]]+)\]\s*(?:[;#].*)?$/.exec(t))) {
      cur = root;
      for (const part of m[1].trim().split(".").map((x) => x.trim())) {
        let n = ownGet(cur, part); // own keys only: a [__proto__] section is plain data
        if (n === undefined) n = ownSet(cur, part, {});
        else if (!isTable(n)) throw new ConfigError(`Section "${m[1]}" clashes with a value`, i + 1);
        cur = n;
      }
      return;
    }
    if ((m = /^([^=:]+?)\s*[=:]\s*(.*)$/.exec(t))) {
      let k = m[1].trim(), v = m[2];
      if (!/^["']/.test(v.trim())) v = v.replace(/\s+[;#].*$/, "");
      const val = iniScalar(v);
      if (k.endsWith("[]")) { k = k.slice(0, -2); const a = ownGet(cur, k); (Array.isArray(a) ? a : ownSet(cur, k, [])).push(val); return; }
      ownSet(cur, k, val);
      return;
    }
    throw new ConfigError(`Expected "key = value" or [section], got "${t.slice(0, 40)}"`, i + 1);
  });
  return root;
}
const iniVal = (v) => {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return /^\s|\s$|[;#"=]|^$/.test(v) || /^(true|false|yes|no|on|off|-?\d+(\.\d+)?)$/i.test(v) ? JSON.stringify(v) : v.replace(/\n/g, "\\n");
  if (typeof v === "object") return JSON.stringify(JSON.stringify(v));
  return String(v);
};
export function stringifyINI(obj) {
  if (!isTable(obj)) throw new ConfigError("INI needs an object at the top level.");
  const out = [];
  const emit = (o, path) => {
    const simple = Object.entries(o).filter(([, v]) => !isTable(v));
    if (path.length && (simple.length || !Object.keys(o).length)) out.push((out.length ? "\n" : "") + `[${path.join(".")}]`);
    for (const [k, v] of simple) {
      if (Array.isArray(v) && v.every((x) => !x || typeof x !== "object")) for (const x of v) out.push(`${k}[] = ${iniVal(x)}`);
      else out.push(`${k} = ${iniVal(v)}`);
    }
    for (const [k, v] of Object.entries(o)) if (isTable(v)) emit(v, path.concat(k));
  };
  emit(obj, []);
  return out.join("\n") + "\n";
}

/* ==================================================================== .env */
export function parseEnv(src) {
  const out = {};
  const lines = String(src).replace(/\r\n?/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t || t[0] === "#") continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(.*)$/.exec(t);
    if (!m) throw new ConfigError(`Expected KEY=value, got "${t.slice(0, 40)}"`, i + 1);
    let v = m[2];
    const start = i + 1;
    if (v.startsWith('"')) {
      let body = v.slice(1);
      while (!/(^|[^\\])(\\\\)*"\s*(#.*)?$/.test(body)) { if (++i >= lines.length) throw new ConfigError('Unclosed " quote', start); body += "\n" + lines[i]; }
      body = body.replace(/"\s*(#.*)?$/, "");
      v = body.replace(/\\(n|r|t|"|\\|\$)/g, (x, c) => ({ n: "\n", r: "\r", t: "\t", '"': '"', "\\": "\\", $: "$" })[c]);
    } else if (v.startsWith("'")) {
      let body = v.slice(1);
      while (!/'\s*(#.*)?$/.test(body)) { if (++i >= lines.length) throw new ConfigError("Unclosed ' quote", start); body += "\n" + lines[i]; }
      v = body.replace(/'\s*(#.*)?$/, "");
    } else v = v.replace(/(^|\s+)#.*$/, "").trim();
    ownSet(out, m[1], v);
  }
  return out;
}
export function flattenEnv(obj, prefix = "") {
  const out = {};
  const walk = (v, key) => {
    if (v && typeof v === "object") { const ents = Array.isArray(v) ? v.map((x, i) => [String(i), x]) : Object.entries(v); if (!ents.length) out[key] = ""; for (const [k, x] of ents) walk(x, key ? key + "_" + k : k); }
    else out[key] = v === null || v === undefined ? "" : String(v);
  };
  walk(obj, prefix);
  const norm = {};
  for (const [k, v] of Object.entries(out)) norm[k.replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/[^A-Za-z0-9_]/g, "_").toUpperCase().replace(/^(\d)/, "_$1")] = v;
  return norm;
}
export function stringifyEnv(obj) {
  const flat = flattenEnv(obj);
  return Object.entries(flat).map(([k, v]) => `${k}=${/^[A-Za-z0-9_./:@+,-]*$/.test(v) ? v : '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t") + '"'}`).join("\n") + "\n";
}

/* ========================================================= config convert */
export const CONFIG_FORMATS = [["json", "JSON"], ["yaml", "YAML"], ["toml", "TOML"], ["ini", "INI"], ["env", ".env"]];
export function parseConfig(text, from) {
  if (from === "json") { try { return JSON.parse(text); } catch (e) { const m = /position (\d+)/.exec(e.message); throw new ConfigError("Not valid JSON: " + e.message.replace(/^JSON\.parse: /, ""), m ? text.slice(0, +m[1]).split("\n").length : 0); } }
  if (from === "yaml") return parseYAML(text);
  if (from === "toml") return parseTOML(text);
  if (from === "ini") return parseINI(text);
  if (from === "env") return parseEnv(text);
  throw new Error("Unknown format");
}
export function stringifyConfig(v, to) {
  if (to === "json") return JSON.stringify(v, (k, x) => (typeof x === "number" && !Number.isFinite(x) ? null : x), 2) + "\n";
  if (to === "yaml") return stringifyYAML(v);
  if (to === "toml") return stringifyTOML(v);
  if (to === "ini") return stringifyINI(v);
  if (to === "env") return stringifyEnv(v);
  throw new Error("Unknown format");
}
export function detectConfig(text) {
  const t = text.trim();
  if (/^[{[]/.test(t)) { try { JSON.parse(t); return "json"; } catch {} }
  if (/^\s*\[\[?[^\]]+\]\]?\s*$/m.test(t) && /^\s*[A-Za-z0-9_."'-]+\s*=\s*("|'|\d|true|false|\[|\{)/m.test(t)) return "toml";
  if (/^\s*(export\s+)?[A-Z_][A-Z0-9_]*=/m.test(t) && !/^\s*\[/m.test(t) && !/:\s/.test(t)) return "env";
  if (/^\s*\[[^\]]+\]\s*$/m.test(t)) return "ini";
  if (/^\s*[\w"'.-]+\s*=\s*/m.test(t) && !/^\s*[\w-]+:\s/m.test(t)) return "toml";
  return "yaml";
}

/* ========================================================== cubic-bezier */
export function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t, sy = (t) => ((ay * t + by) * t + cy) * t, dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  const solve = (x) => {
    let t = x;
    for (let i = 0; i < 8; i++) { const e = sx(t) - x; if (Math.abs(e) < 1e-7) return t; const d = dx(t); if (Math.abs(d) < 1e-6) break; t -= e / d; }
    let lo = 0, hi = 1; t = x;
    for (let i = 0; i < 60; i++) { const v = sx(t); if (Math.abs(v - x) < 1e-7) return t; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; }
    return t;
  };
  const f = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : sy(solve(x)));
  f.point = (t) => [sx(t), sy(t)];
  return f;
}
export const EASINGS = [["ease", [0.25, 0.1, 0.25, 1]], ["linear", [0, 0, 1, 1]], ["ease-in", [0.42, 0, 1, 1]], ["ease-out", [0, 0, 0.58, 1]], ["ease-in-out", [0.42, 0, 0.58, 1]],
  ["easeInSine", [0.12, 0, 0.39, 0]], ["easeOutSine", [0.61, 1, 0.88, 1]], ["easeInOutSine", [0.37, 0, 0.63, 1]], ["easeInQuad", [0.11, 0, 0.5, 0]], ["easeOutQuad", [0.5, 1, 0.89, 1]],
  ["easeInOutQuad", [0.45, 0, 0.55, 1]], ["easeInCubic", [0.32, 0, 0.67, 0]], ["easeOutCubic", [0.33, 1, 0.68, 1]], ["easeInOutCubic", [0.65, 0, 0.35, 1]], ["easeInExpo", [0.7, 0, 0.84, 0]],
  ["easeOutExpo", [0.16, 1, 0.3, 1]], ["easeInOutExpo", [0.87, 0, 0.13, 1]], ["easeInBack", [0.36, 0, 0.66, -0.56]], ["easeOutBack", [0.34, 1.56, 0.64, 1]], ["easeInOutBack", [0.68, -0.6, 0.32, 1.6]]];

/* ================================================================ type scale */
export const RATIOS = [[1.067, "Minor second"], [1.125, "Major second"], [1.2, "Minor third"], [1.25, "Major third"], [1.333, "Perfect fourth"], [1.414, "Augmented fourth"], [1.5, "Perfect fifth"], [1.618, "Golden ratio"]];
export function typeScale(base, ratio, below = 2, above = 6, root = 16) {
  const out = [];
  for (let s = above; s >= -below; s--) { const px = base * Math.pow(ratio, s); out.push({ step: s, px, rem: px / root }); }
  return out;
}
const trimN = (x, d = 4) => String(+x.toFixed(d));
export function fluidClamp(minPx, maxPx, minW = 320, maxW = 1280, root = 16) {
  if (![minPx, maxPx, minW, maxW, root].every(Number.isFinite) || root <= 0) throw new Error("Fill in every size with a number.");
  if (!(maxW > minW)) throw new Error("The largest screen width must be bigger than the smallest.");
  const slope = (maxPx - minPx) / (maxW - minW), icpt = minPx - slope * minW;
  const lo = Math.min(minPx, maxPx), hi = Math.max(minPx, maxPx);
  return `clamp(${trimN(lo / root)}rem, ${trimN(icpt / root)}rem + ${trimN(slope * 100)}vw, ${trimN(hi / root)}rem)`;
}

/* ================================================================ meta tags */
export const escAttr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export function metaTags(f) {
  const L = [];
  const m = (name, v) => { if (v) L.push(`<meta name="${name}" content="${escAttr(v)}">`); };
  const p = (prop, v) => { if (v) L.push(`<meta property="${prop}" content="${escAttr(v)}">`); };
  if (f.title) L.push(`<title>${escAttr(f.title)}</title>`);
  m("description", f.description);
  if (f.url) L.push(`<link rel="canonical" href="${escAttr(f.url)}">`);
  m("author", f.author); m("theme-color", f.themeColor);
  if (f.noindex) m("robots", "noindex, nofollow");
  L.push("", "<!-- Open Graph -->");
  p("og:type", f.type || "website"); p("og:title", f.title); p("og:description", f.description); p("og:url", f.url); p("og:image", f.image);
  p("og:image:alt", f.imageAlt); p("og:site_name", f.siteName); p("og:locale", f.locale);
  L.push("", "<!-- Large link previews (twitter:* tags are read by several social sites) -->");
  m("twitter:card", f.image ? f.card || "summary_large_image" : "summary"); m("twitter:site", f.twitter); m("twitter:title", f.title); m("twitter:description", f.description); m("twitter:image", f.image);
  return L.join("\n").replace(/\n\n<!-- [^>]+ -->(?=\n\n|$)/g, "") + "\n";
}

/* ================================================================ mock data */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const seedFrom = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
const FIRST = "Ava Ben Chloe Daniel Ella Finn Grace Hugo Isla Jack Kai Lena Mia Noah Olivia Priya Quinn Ravi Sofia Tom Uma Victor Wen Xavier Yara Zoe Amir Bea Carlos Dana Emeka Fatima Gabriel Hana Ivan Jun Keiko Liam Mateo Nadia Omar Paula Rosa Sami Tariq Valentina".split(" ");
const LAST = "Smith Garcia Chen Okafor Novak Kim Rossi Müller Silva Patel Johnson Nguyen Kowalski Haddad Larsen Tanaka Dubois Moreno Ivanova Brown Singh Costa Murphy Schmidt Yilmaz Andersson Lopez Wright Ali Mendes".split(" ");
const STREETS = "Oak Maple High Church Station Mill Park Elm Cedar River Lake Hill Victoria King Queen Bridge Market Willow Spring Forest".split(" ");
const ST_T = "Street Road Avenue Lane Close Drive Way Place".split(" ");
const CITIES = [["Lisbon", "Portugal"], ["Toronto", "Canada"], ["Osaka", "Japan"], ["Lagos", "Nigeria"], ["Austin", "United States"], ["Leeds", "United Kingdom"], ["Lyon", "France"], ["Melbourne", "Australia"], ["Seville", "Spain"], ["Gdańsk", "Poland"], ["Bergen", "Norway"], ["Pune", "India"], ["Cork", "Ireland"], ["Porto Alegre", "Brazil"], ["Graz", "Austria"], ["Busan", "South Korea"], ["Denver", "United States"], ["Turin", "Italy"], ["Utrecht", "Netherlands"], ["Nairobi", "Kenya"]];
// Invented company names (no real or fictional brands).
const COMPANIES = "Bluefield Brightway Cobalt Driftwood Evergreen Foxglove Granite Harborview Ironleaf Juniper Keystone Lumen Meadowlark Northstar Oakridge".split(" ");
const CO_SUF = "Ltd Inc Group Labs Co Systems Partners".split(" ");
const JOBS = "Engineer Designer Teacher Nurse Accountant Chef Analyst Manager Developer Writer Pharmacist Electrician Architect Librarian Consultant".split(" ");
const LOREM = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat".split(" ");
export const MOCK_TYPES = [["id", "Row number"], ["uuid", "UUID"], ["firstName", "First name"], ["lastName", "Last name"], ["fullName", "Full name"], ["email", "Email"], ["username", "Username"], ["phone", "Phone"],
  ["street", "Street address"], ["city", "City"], ["country", "Country"], ["zip", "Postcode"], ["company", "Company"], ["job", "Job title"], ["int", "Number (1-1000)"], ["price", "Price"],
  ["bool", "True / false"], ["date", "Date (last 5 years)"], ["datetime", "Date & time"], ["url", "Website"], ["ipv4", "IPv4 address"], ["color", "Colour (hex)"], ["word", "Word"], ["sentence", "Sentence"]];
export function mockRows(fields, count, seed = 1) {
  const r = mulberry32(typeof seed === "number" ? seed : seedFrom(seed));
  const pick = (a) => a[Math.floor(r() * a.length)];
  const int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const base = Date.UTC(2026, 0, 1);
  const rows = [];
  for (let i = 0; i < count; i++) {
    const first = pick(FIRST), last = pick(LAST), place = pick(CITIES);
    const user = (first + "." + last).toLowerCase().normalize("NFD").replace(/[^a-z.]/g, "") + (r() < 0.5 ? int(1, 99) : "");
    const row = {};
    for (const f of fields) {
      let v;
      switch (f.type) {
        case "id": v = i + 1; break;
        case "uuid": { const hx = Array.from({ length: 32 }, () => int(0, 15).toString(16)); hx[12] = "4"; hx[16] = "89ab"[int(0, 3)]; const s = hx.join(""); v = `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`; break; }
        case "firstName": v = first; break;
        case "lastName": v = last; break;
        case "fullName": v = first + " " + last; break;
        case "email": v = user + "@example." + pick(["com", "org", "net"]); break;
        case "username": v = user.replace(".", "_"); break;
        case "phone": v = `+1 555 ${String(int(100, 999))} ${String(int(0, 9999)).padStart(4, "0")}`; break;
        case "street": v = `${int(1, 250)} ${pick(STREETS)} ${pick(ST_T)}`; break;
        case "city": v = place[0]; break;
        case "country": v = place[1]; break;
        case "zip": v = String(int(10000, 99999)); break;
        case "company": v = pick(COMPANIES) + " " + pick(CO_SUF); break;
        case "job": v = pick(["Senior ", "", "Junior ", "Lead ", ""]) + pick(JOBS); break;
        case "int": v = int(1, 1000); break;
        case "price": v = Math.round(r() * 50000) / 100; break;
        case "bool": v = r() < 0.5; break;
        case "date": v = new Date(base - int(0, 5 * 365) * 86400000).toISOString().slice(0, 10); break;
        case "datetime": v = new Date(base - Math.floor(r() * 5 * 365 * 86400) * 1000).toISOString().replace(/\.\d+Z$/, "Z"); break;
        case "url": v = `https://www.${pick(COMPANIES).toLowerCase().replace(/\s/g, "")}.example`; break;
        case "ipv4": v = `${int(1, 223)}.${int(0, 255)}.${int(0, 255)}.${int(1, 254)}`; break;
        case "color": v = "#" + int(0, 0xffffff).toString(16).padStart(6, "0"); break;
        case "word": v = pick(LOREM); break;
        case "sentence": { const n = int(5, 12), w = Array.from({ length: n }, () => pick(LOREM)); w[0] = w[0][0].toUpperCase() + w[0].slice(1); v = w.join(" ") + "."; break; }
        default: v = null;
      }
      row[f.name || f.type] = v;
    }
    rows.push(row);
  }
  return rows;
}
const csvCell = (v) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n\r]/.test(s) || /^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export function rowsToCSV(rows) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  return [cols.map(csvCell).join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n") + "\n";
}
const sqlId = (s) => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(s) ? s : '"' + String(s).replace(/"/g, '""') + '"');
const sqlVal = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : "'" + String(v).replace(/'/g, "''") + "'");
export function rowsToSQL(rows, table = "people") {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  return rows.map((r) => `INSERT INTO ${sqlId(table)} (${cols.map(sqlId).join(", ")}) VALUES (${cols.map((c) => sqlVal(r[c])).join(", ")});`).join("\n") + "\n";
}

/* ============================================================== placeholder */
export function placeholderSVG(w, hgt, bg = "#cccccc", fg = "#555555", text = "") {
  const t = text || `${w}×${hgt}`;
  const size = Math.max(8, Math.round(Math.min(w / Math.max(4, t.length * 0.62), hgt / 3)));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${hgt}" viewBox="0 0 ${w} ${hgt}"><rect width="100%" height="100%" fill="${escAttr(bg)}"/><text x="50%" y="50%" fill="${escAttr(fg)}" font-family="system-ui,sans-serif" font-size="${size}" font-weight="600" text-anchor="middle" dominant-baseline="central">${escAttr(t)}</text></svg>`;
}
export const svgDataURI = (svg) => "data:image/svg+xml," + encodeURIComponent(svg).replace(/%20/g, " ").replace(/%3D/g, "=").replace(/%3A/g, ":").replace(/%2F/g, "/").replace(/%22/g, "'");

/* ==================================================================== TOTP */
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function base32Decode(s) {
  const t = String(s).toUpperCase().replace(/[\s=-]/g, "");
  if (!t) throw new Error("The secret is empty.");
  let bits = 0, val = 0;
  const out = [];
  for (const c of t) {
    const i = B32.indexOf(c);
    if (i < 0) throw new Error(`"${c}" can't be in a Base32 secret (only A-Z and 2-7).`);
    val = (val << 5) | i; bits += 5;
    if (bits >= 8) { bits -= 8; out.push((val >>> bits) & 255); }
  }
  return new Uint8Array(out);
}
export function base32Encode(bytes) {
  let bits = 0, val = 0, out = "";
  for (const b of bytes) { val = (val << 8) | b; bits += 8; while (bits >= 5) { bits -= 5; out += B32[(val >>> bits) & 31]; } }
  if (bits) out += B32[(val << (5 - bits)) & 31];
  return out;
}
const ALG = { SHA1: "SHA-1", "SHA-1": "SHA-1", SHA256: "SHA-256", "SHA-256": "SHA-256", SHA512: "SHA-512", "SHA-512": "SHA-512" };
export async function hotp(key, counter, digits = 6, algo = "SHA1") {
  const hash = ALG[String(algo).toUpperCase()];
  if (!hash) throw new Error("Unsupported algorithm " + algo);
  const msg = new Uint8Array(8);
  let c = BigInt(Math.floor(counter));
  for (let i = 7; i >= 0; i--) { msg[i] = Number(c & 255n); c >>= 8n; }
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash }, false, ["sign"]);
  const hm = new Uint8Array(await crypto.subtle.sign("HMAC", k, msg));
  const o = hm[hm.length - 1] & 15;
  const bin = ((hm[o] & 127) << 24) | (hm[o + 1] << 16) | (hm[o + 2] << 8) | hm[o + 3];
  return String(bin % 10 ** digits).padStart(digits, "0");
}
export const totp = (key, timeSec, { period = 30, digits = 6, algorithm = "SHA1" } = {}) => hotp(key, Math.floor(timeSec / period), digits, algorithm);
export function parseOtpauth(uri) {
  const u = new URL(String(uri).trim());
  if (u.protocol !== "otpauth:") throw new Error("Not an otpauth:// link.");
  const type = (u.hostname || u.pathname.replace(/^\/\//, "").split("/")[0]).toLowerCase();
  const path = decodeURIComponent(u.pathname.replace(/^\/\/[^/]*/, "").replace(/^\//, ""));
  const label = type && u.hostname ? path : path.split("/").slice(1).join("/");
  const q = u.searchParams;
  const [li, la] = label.includes(":") ? label.split(/:(.*)/s) : ["", label];
  const secret = q.get("secret");
  if (!secret) throw new Error("The link has no secret.");
  base32Decode(secret);
  return { type: type === "hotp" ? "hotp" : "totp", issuer: q.get("issuer") || li.trim(), account: (la || "").trim(), secret: secret.toUpperCase().replace(/[\s=]/g, ""),
    algorithm: (q.get("algorithm") || "SHA1").toUpperCase(), digits: +(q.get("digits") || 6), period: +(q.get("period") || 30), counter: +(q.get("counter") || 0) };
}
export function otpauthURI({ type = "totp", issuer = "", account = "", secret, algorithm = "SHA1", digits = 6, period = 30, counter = 0 }) {
  const label = encodeURIComponent(issuer ? `${issuer}:${account}` : account);
  const q = new URLSearchParams({ secret });
  if (issuer) q.set("issuer", issuer);
  if (algorithm !== "SHA1") q.set("algorithm", algorithm);
  if (digits !== 6) q.set("digits", String(digits));
  if (type === "totp" && period !== 30) q.set("period", String(period));
  if (type === "hotp") q.set("counter", String(counter));
  return `otpauth://${type}/${label}?${q}`;
}

/* =============================================================== CSS units */
export const CSS_UNITS = ["px", "rem", "em", "%", "pt", "pc", "in", "cm", "mm", "vw", "vh", "vmin", "vmax"];
export function cssPerUnit({ root = 16, parent = 16, vw = 1440, vh = 900 } = {}) {
  return { px: 1, rem: root, em: parent, "%": parent / 100, pt: 96 / 72, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, vw: vw / 100, vh: vh / 100, vmin: Math.min(vw, vh) / 100, vmax: Math.max(vw, vh) / 100 };
}
export function cssConvert(value, unit, ctx = {}) {
  const per = cssPerUnit(ctx);
  if (!(unit in per)) throw new Error("Unknown unit " + unit);
  const px = value * per[unit];
  return Object.fromEntries(CSS_UNITS.map((u) => [u, px / per[u]]));
}
export const fmtCss = (x) => (Number.isFinite(x) ? String(+x.toFixed(4)) : "—");
