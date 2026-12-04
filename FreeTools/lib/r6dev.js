// FreeTools round 6, developer helpers (pure, unit-tested in tests/r6-dev.test.mjs):
// regular-expression explainer, ID inspector (ULID, UUID, 12-byte object IDs, snowflake IDs),
// CSS specificity, HTML → JSX, CSV ⇄ SQL INSERT, CSS grid builder, SVG path tools
// and check digits (Luhn, ISBN, EAN/UPC, IBAN, ISSN).
import { parseCSV, detectDelimiter } from "./text.js";

/* ===================================================== regex explainer */
const CLASS_ESC = { d: "a digit (0-9)", D: "any character except a digit", w: "a word character (letter, digit or _)", W: "any character except a word character", s: "whitespace (space, tab, line break)", S: "any character except whitespace" };
const CTRL_ESC = { n: "a line feed (new line)", r: "a carriage return", t: "a tab", f: "a form feed", v: "a vertical tab", 0: "the NUL character" };
const FLAGS = { g: "global: find every match, not just the first", i: "ignore case", m: "multiline: ^ and $ match at each line", s: "dotAll: . also matches line breaks", u: "unicode: full Unicode, \\p{…} classes", v: "unicode sets: extended character classes", y: "sticky: match only at lastIndex", d: "indices: report where each group matched" };
const showChar = (c) => (c === " " ? "a space" : `“${c}”`);
function escDesc(p, i, inClass, uni = true) {
  // Returns [length, description] for an escape starting at p[i] === "\\".
  const c = p[i + 1];
  if (c === undefined) return [1, "a trailing backslash (error)"];
  if (CLASS_ESC[c]) return [2, CLASS_ESC[c]];
  if (CTRL_ESC[c] && !(c === "0" && /\d/.test(p[i + 2] || ""))) return [2, CTRL_ESC[c]];
  if (!inClass && c === "b") return [2, "a word boundary"];
  if (!inClass && c === "B") return [2, "not a word boundary"];
  if (inClass && c === "b") return [2, "a backspace character"];
  let m;
  if ((m = /^x([0-9a-fA-F]{2})/.exec(p.slice(i + 1)))) return [4, `the character with code 0x${m[1].toUpperCase()} (${showChar(String.fromCharCode(parseInt(m[1], 16)))})`];
  if ((m = /^u\{([0-9a-fA-F]{1,6})\}/.exec(p.slice(i + 1)))) { const cp = parseInt(m[1], 16); return [m[0].length + 1, `the character U+${m[1].toUpperCase().padStart(4, "0")}${cp <= 0x10ffff ? " (" + showChar(String.fromCodePoint(cp)) + ")" : ""}`]; }
  if ((m = /^u([0-9a-fA-F]{4})/.exec(p.slice(i + 1)))) return [6, `the character U+${m[1].toUpperCase()} (${showChar(String.fromCharCode(parseInt(m[1], 16)))})`];
  if (uni && (m = /^([pP])\{([^}]*)\}/.exec(p.slice(i + 1)))) return [m[0].length + 1, `${m[1] === "P" ? "any character NOT in" : "a character in"} the Unicode class “${m[2]}”`];
  if ((m = /^c([A-Za-z])/.exec(p.slice(i + 1)))) return [3, `the control character Ctrl+${m[1].toUpperCase()}`];
  if (!inClass && (m = /^k<([^>]+)>/.exec(p.slice(i + 1)))) return [m[0].length + 1, `the same text the group “${m[1]}” matched`];
  if (!inClass && (m = /^([1-9]\d*)/.exec(p.slice(i + 1)))) return [m[0].length + 1, `the same text group ${m[1]} matched`];
  return [2, `the character ${showChar(c)}`];
}
function quantDesc(q) {
  const lazy = q.length > 1 && q.endsWith("?") && q !== "?" ? " (as few as possible)" : "";
  const b = lazy ? q.slice(0, -1) : q;
  let m;
  if (b === "*") return "zero or more times" + lazy;
  if (b === "+") return "one or more times" + lazy;
  if (b === "?") return "optional (zero or one time)" + lazy;
  if ((m = /^\{(\d+)\}$/.exec(b))) return `exactly ${m[1]} time${m[1] === "1" ? "" : "s"}` + lazy;
  if ((m = /^\{(\d+),\}$/.exec(b))) return `${m[1]} or more times` + lazy;
  if ((m = /^\{(\d+),(\d+)\}$/.exec(b))) return `between ${m[1]} and ${m[2]} times` + lazy;
  return q;
}
function classDesc(body, uni = true) {
  // body = text between [ and ] (without a leading ^).
  const parts = [];
  let i = 0;
  const atom = () => {
    if (body[i] === "\\") { const [n, d] = escDesc(body, i, true, uni); const raw = body.slice(i, i + n); i += n; return { raw, d, single: !CLASS_ESC[raw[1]] && !/^\\[pP]/.test(raw) }; }
    const ch = String.fromCodePoint(body.codePointAt(i)); i += ch.length; return { raw: ch, d: showChar(ch), single: true };
  };
  while (i < body.length) {
    const a = atom();
    if (body[i] === "-" && i + 1 < body.length && a.single) {
      i++; const b = atom();
      parts.push(`${a.raw.length === 1 ? a.raw : a.d} to ${b.raw.length === 1 ? b.raw : b.d}`);
    } else parts.push(a.d);
  }
  return parts;
}
// Explain a JavaScript regular expression as a flat list of { src, desc, depth }.
// Returns { items, flags, error } (error is the browser's own message when it doesn't compile).
export function explainRegex(pattern, flags = "") {
  pattern = String(pattern ?? ""); flags = String(flags ?? "");
  const out = { items: [], flags: [], error: "" };
  if (pattern.length > 5000) { out.error = "That pattern is very long; the explainer handles up to 5,000 characters."; return out; }
  for (const f of flags) out.flags.push({ flag: f, desc: FLAGS[f] || "unknown flag" });
  try { new RegExp(pattern, flags); } catch (e) { out.error = String(e.message || e).replace(/^Invalid regular expression: /, ""); }
  if (!pattern) return out;
  const items = out.items;
  let depth = 0, groupNo = 0;
  const uni = /[uv]/.test(flags);
  const groupStack = [];
  let i = 0;
  const push = (src, desc) => { items.push({ src, desc, depth }); };
  while (i < pattern.length) {
    const c = pattern[i];
    let m;
    // Quantifiers attach to the previous item.
    if ((m = /^(\*\??|\+\??|\?\??|\{\d+(?:,\d*)?\}\??)/.exec(pattern.slice(i))) && (c !== "{" || /^\{\d+(,\d*)?\}/.test(pattern.slice(i)))) {
      const last = items[items.length - 1];
      if (last && !last.alt && !last.anchor) { last.src += m[1]; last.desc += ", " + quantDesc(m[1]); }
      else push(m[1], "a quantifier with nothing to repeat (error)");
      i += m[1].length; continue;
    }
    if (c === "\\") {
      const [n, d] = escDesc(pattern, i, false, uni);
      const src = pattern.slice(i, i + n);
      items.push({ src, desc: d[0].toUpperCase() + d.slice(1), depth, anchor: src === "\\b" || src === "\\B" });
      i += n; continue;
    }
    if (c === "[") {
      let j = i + 1;
      const neg = pattern[j] === "^"; if (neg) j++;
      if (pattern[j] === "]") j++; // a leading ] is literal in some flavours; JS treats [] as empty: handled below
      while (j < pattern.length && pattern[j] !== "]") j += pattern[j] === "\\" ? 2 : 1;
      const body = pattern.slice(i + 1 + (neg ? 1 : 0), j);
      const src = pattern.slice(i, j + 1);
      const parts = classDesc(body, uni);
      push(src, body === "" ? (neg ? "Any character at all" : "Nothing (an empty set never matches)") : `${neg ? "Any character except" : "One of"}: ${parts.join(", ")}`);
      i = j + 1; continue;
    }
    if (c === "(") {
      let src = "(", desc;
      const rest = pattern.slice(i + 1);
      if (rest.startsWith("?:")) { src = "(?:"; desc = "Start of a group (not captured)"; }
      else if (rest.startsWith("?=")) { src = "(?="; desc = "Followed by (look-ahead, not part of the match):"; }
      else if (rest.startsWith("?!")) { src = "(?!"; desc = "NOT followed by (negative look-ahead):"; }
      else if (rest.startsWith("?<=")) { src = "(?<="; desc = "Preceded by (look-behind, not part of the match):"; }
      else if (rest.startsWith("?<!")) { src = "(?<!"; desc = "NOT preceded by (negative look-behind):"; }
      else if ((m = /^\?<([A-Za-z_$][\w$]*)>/.exec(rest))) { groupNo++; src = "(" + m[0]; desc = `Start of group ${groupNo}, named “${m[1]}”`; }
      else if ((m = /^\?([imsx-]+):/.exec(rest))) { src = "(" + m[0]; desc = `Start of a group with flags ${m[1]}`; }
      else { groupNo++; desc = `Start of group ${groupNo} (captured)`; }
      push(src, desc);
      groupStack.push(items.length - 1);
      depth++; i += src.length; continue;
    }
    if (c === ")") {
      depth = Math.max(0, depth - 1);
      groupStack.pop();
      push(")", "End of the group");
      i++; continue;
    }
    if (c === "|") { items.push({ src: "|", desc: "OR: either what comes before or what comes after", depth, alt: true }); i++; continue; }
    if (c === "^") { items.push({ src: "^", desc: flags.includes("m") ? "Start of a line" : "Start of the text", depth, anchor: true }); i++; continue; }
    if (c === "$") { items.push({ src: "$", desc: flags.includes("m") ? "End of a line" : "End of the text", depth, anchor: true }); i++; continue; }
    if (c === ".") { push(".", flags.includes("s") ? "Any character" : "Any character except a line break"); i++; continue; }
    // A run of plain characters becomes one item ("abc"), but a quantifier only repeats the last one.
    let j = i;
    while (j < pattern.length && !/[\\[\]()|^$.*+?{]/.test(pattern[j])) j++;
    if (j === i) { push(c, `The character ${showChar(c)}`); i++; continue; }
    let lit = pattern.slice(i, j);
    if (/^(\*|\+|\?|\{\d+(,\d*)?\})/.test(pattern.slice(j)) && lit.length > 1) { lit = lit.slice(0, -1); j--; }
    push(lit, lit.length === 1 ? `The character ${showChar(lit)}` : `The text “${lit}”`);
    i = j;
  }
  return out;
}

/* ======================================================== ID inspector */
const CROCK = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export function ulidEncodeTime(ms, len = 10) {
  if (!Number.isFinite(ms) || ms < 0 || ms > 281474976710655) throw new Error("Time out of range for a ULID");
  let s = "";
  for (let i = 0; i < len; i++) { s = CROCK[ms % 32] + s; ms = Math.floor(ms / 32); }
  return s;
}
// A ULID: 48-bit milliseconds + 80 random bits, Crockford Base32 (26 chars).
export function ulid(ms = Date.now(), rand = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const r = rand(16);
  let s = "";
  for (let i = 0; i < 16; i++) s += CROCK[r[i] % 32];
  return ulidEncodeTime(ms) + s;
}
export function ulidTime(id) {
  const s = String(id).trim().toUpperCase();
  if (!/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(s)) return NaN;
  let t = 0;
  for (const c of s.slice(0, 10)) t = t * 32 + CROCK.indexOf(c);
  return t;
}
const iso = (ms) => (Number.isFinite(ms) && Math.abs(ms) < 8.64e15 ? new Date(ms).toISOString() : "");
// Work out what kind of ID a string is and pull out what's inside it.
// epoch: milliseconds added to snowflake timestamps (they count from a service's own start date).
export function inspectId(raw, { epoch = 1288834974657 } = {}) {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  if (s.length > 200) return { kind: "unknown", fields: [["Note", "That's too long to be an ID."]] };
  let m;
  if ((m = /^\{?([0-9a-f]{8})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{12})\}?$/i.exec(s))) {
    const hex = m.slice(1).join("").toLowerCase();
    const canon = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    if (/^0+$/.test(hex)) return { kind: "UUID (nil)", canonical: canon, fields: [["Version", "nil (all zeros)"]] };
    if (/^f+$/.test(hex)) return { kind: "UUID (max)", canonical: canon, fields: [["Version", "max (all ones)"]] };
    const ver = parseInt(hex[12], 16), vbits = parseInt(hex[16], 16);
    const variant = vbits >> 3 === 0 ? "NCS (old)" : vbits >> 2 === 2 ? "RFC 9562 / 4122" : vbits >> 1 === 6 ? "Reserved (legacy)" : "Reserved (future)";
    const fields = [["Version", String(ver)], ["Variant", variant]];
    let ms = NaN;
    if (ver === 7) ms = parseInt(hex.slice(0, 12), 16);
    if (ver === 1 || ver === 6) {
      const th = ver === 1 ? hex.slice(13, 16) + hex.slice(8, 12) + hex.slice(0, 8) : hex.slice(0, 12) + hex.slice(13, 16);
      const ticks = BigInt("0x" + th); // 100 ns since 1582-10-15
      ms = Number((ticks - 122192928000000000n) / 10000n);
      fields.push(["Node (MAC or random)", hex.slice(20).replace(/(..)(?=.)/g, "$1:")], ["Clock sequence", String(parseInt(hex.slice(16, 20), 16) & 0x3fff)]);
    }
    if (Number.isFinite(ms)) fields.splice(2, 0, ["Created", iso(ms)]);
    const names = { 1: "time-based", 2: "DCE security", 3: "name-based (MD5)", 4: "random", 5: "name-based (SHA-1)", 6: "time-ordered", 7: "Unix-time-ordered", 8: "custom" };
    return { kind: `UUID v${ver}${names[ver] ? " (" + names[ver] + ")" : ""}`, canonical: canon, ms, fields };
  }
  if (/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i.test(s)) {
    const ms = ulidTime(s);
    return { kind: "ULID", canonical: s.toUpperCase(), ms, fields: [["Created", iso(ms)], ["Randomness", s.slice(10).toUpperCase()]] };
  }
  if (/^[0-9a-f]{24}$/i.test(s)) {
    const sec = parseInt(s.slice(0, 8), 16);
    return { kind: "Object ID (12 bytes)", canonical: s.toLowerCase(), ms: sec * 1000, fields: [["Created", iso(sec * 1000)], ["Random / machine part", s.slice(8, 18).toLowerCase()], ["Counter", String(parseInt(s.slice(18), 16))]] };
  }
  if (/^\d{15,20}$/.test(s)) {
    const n = BigInt(s);
    if (n < 1n << 64n) {
      const ms = Number(n >> 22n) + epoch;
      return { kind: "Snowflake ID (64-bit)", canonical: s, ms, fields: [["Created", iso(ms)], ["Worker / machine", String(Number((n >> 12n) & 0x3ffn))], ["Sequence", String(Number(n & 0xfffn))], ["Epoch used", iso(epoch)]] };
    }
  }
  if (/^[A-Za-z0-9_-]{21}$/.test(s)) return { kind: "Probably a NanoID (21 characters)", canonical: s, fields: [["Note", "NanoIDs are purely random: there's no date inside."]] };
  return { kind: "unknown", fields: [["Note", "Not a UUID, ULID, 12-byte object ID, snowflake or NanoID."]] };
}

/* ====================================================== CSS specificity */
const LEGACY_PSEUDO_EL = new Set(["before", "after", "first-line", "first-letter"]);
// Split on commas that aren't inside brackets or quotes.
export function splitTop(s, sep = ",") {
  const out = []; let depth = 0, q = "", cur = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === "\\") { cur += s[++i] ?? ""; } else if (c === q) q = ""; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth = Math.max(0, depth - 1);
    if (c === sep && !depth) { out.push(cur); cur = ""; continue; }
    cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter((x) => x !== "");
}
const addS = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const cmpSpec = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const maxOf = (list, nest) => list.map((x) => specificityOne(x, nest + 1)).reduce((m, x) => (cmpSpec(x, m) > 0 ? x : m), [0, 0, 0]);
const IDENT_RE = /(?:\\.|[\w\u00a0-\uffff-])+/y;
// Specificity [ids, classes/attributes/pseudo-classes, types/pseudo-elements] of one complex selector (Selectors Level 4).
// Nesting deeper than 32 levels of :is()/:not()/\u2026 counts as nothing, so absurd input can't overflow the stack.
export function specificityOne(sel, nest = 0) {
  let s = String(sel), i = 0, r = [0, 0, 0];
  if (nest > 32) return r;
  const readParen = () => {
    let depth = 1, j = i + 1, q = "";
    while (j < s.length && depth) {
      const d = s[j];
      if (d === "\\") j++;
      else if (q) { if (d === q) q = ""; }
      else if (d === '"' || d === "'") q = d;
      else if (d === "(") depth++;
      else if (d === ")") depth--;
      j++;
    }
    const inner = s.slice(i + 1, depth ? j : j - 1); i = j; return inner;
  };
  const ident = () => { IDENT_RE.lastIndex = i; const m = IDENT_RE.exec(s); if (!m) return ""; i += m[0].length; return m[0]; };
  const maxIn = (arg) => maxOf(splitTop(arg), nest);
  while (i < s.length) {
    const c = s[i];
    if (/[\s>+~,|]/.test(c)) { i++; continue; }
    if (c === "#") { i++; ident(); r = addS(r, [1, 0, 0]); continue; }
    if (c === ".") { i++; ident(); r = addS(r, [0, 1, 0]); continue; }
    if (c === "[") { let depth = 1, j = i + 1, q = ""; while (j < s.length && depth) { const d = s[j]; if (q) { if (d === q) q = ""; } else if (d === '"' || d === "'") q = d; else if (d === "]") depth--; j++; } i = j; r = addS(r, [0, 1, 0]); continue; }
    if (c === "*") { i++; continue; }
    if (c === ":") {
      const el = s[i + 1] === ":"; i += el ? 2 : 1;
      const name = ident().toLowerCase();
      const arg = s[i] === "(" ? readParen() : null;
      if (el || LEGACY_PSEUDO_EL.has(name)) { r = addS(r, [0, 0, 1]); if (arg && name === "slotted") r = addS(r, maxIn(arg)); continue; }
      if (name === "where") continue;
      if (name === "is" || name === "not" || name === "has" || name === "matches" || name === "-webkit-any" || name === "-moz-any") { if (arg) r = addS(r, maxIn(arg)); continue; }
      if ((name === "nth-child" || name === "nth-last-child") && arg && /\sof\s/i.test(arg)) { r = addS(r, [0, 1, 0]); r = addS(r, maxIn(arg.split(/\sof\s/i).slice(1).join(" of "))); continue; }
      if (name === "host" || name === "host-context") { r = addS(r, [0, 1, 0]); if (arg) r = addS(r, maxIn(arg)); continue; }
      r = addS(r, [0, 1, 0]); continue;
    }
    if (/[A-Za-z_\u00a0-\uffff-]/.test(c) || c === "\\") {
      ident();
      if (s[i] === "|" && s[i + 1] !== "|" && s[i + 1] !== "=") { i++; continue; } // "svg|a": a namespace prefix isn't a type
      r = addS(r, [0, 0, 1]); continue;
    }
    i++; // stray character: skip
  }
  return r;
}
export function specificity(list) {
  const sels = splitTop(String(list ?? "").slice(0, 20000));
  return sels.map((sel) => ({ selector: sel, spec: specificityOne(sel) }));
}

/* =========================================================== HTML → JSX */
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const ATTR_MAP = { class: "className", for: "htmlFor", tabindex: "tabIndex", readonly: "readOnly", maxlength: "maxLength", minlength: "minLength", colspan: "colSpan", rowspan: "rowSpan", contenteditable: "contentEditable",
  crossorigin: "crossOrigin", autocomplete: "autoComplete", autofocus: "autoFocus", autoplay: "autoPlay", enctype: "encType", frameborder: "frameBorder", novalidate: "noValidate", spellcheck: "spellCheck", srcset: "srcSet", usemap: "useMap",
  datetime: "dateTime", accesskey: "accessKey", allowfullscreen: "allowFullScreen", cellpadding: "cellPadding", cellspacing: "cellSpacing", charset: "charSet", formaction: "formAction", inputmode: "inputMode", playsinline: "playsInline",
  referrerpolicy: "referrerPolicy", "accept-charset": "acceptCharset", "http-equiv": "httpEquiv", viewbox: "viewBox", preserveaspectratio: "preserveAspectRatio", "xlink:href": "xlinkHref", "xml:space": "xmlSpace", "xml:lang": "xmlLang",
  ismap: "isMap", formnovalidate: "formNoValidate", formmethod: "formMethod", formtarget: "formTarget", formenctype: "formEncType", hreflang: "hrefLang", srcdoc: "srcDoc", srclang: "srcLang", nomodule: "noModule",
  itemprop: "itemProp", itemscope: "itemScope", itemtype: "itemType", itemid: "itemID", itemref: "itemRef", enterkeyhint: "enterKeyHint", fetchpriority: "fetchPriority", autocapitalize: "autoCapitalize",
  popovertarget: "popoverTarget", popovertargetaction: "popoverTargetAction", marginheight: "marginHeight", marginwidth: "marginWidth", controlslist: "controlsList", disablepictureinpicture: "disablePictureInPicture" };
const BOOL_ATTR = new Set(["checked", "disabled", "selected", "multiple", "required", "hidden", "readonly", "autofocus", "autoplay", "controls", "loop", "muted", "novalidate", "open", "allowfullscreen", "playsinline", "defer", "async", "reversed", "default", "ismap", "formnovalidate", "itemscope"]);
const camel = (s) => s.replace(/[-:]([a-z])/g, (_, c) => c.toUpperCase());
export function styleToObject(css) {
  const parts = [];
  for (const decl of splitTop(String(css), ";")) {
    const k = decl.indexOf(":");
    if (k < 1) continue;
    const prop = decl.slice(0, k).trim(), val = decl.slice(k + 1).trim();
    if (!prop || !val) continue;
    const key = prop.startsWith("--") ? JSON.stringify(prop)
      : /^-ms-/i.test(prop) ? camel(prop.slice(1).toLowerCase())
        : /^-(webkit|moz|o)-/i.test(prop) ? camel(prop.slice(1).toLowerCase()).replace(/^./, (c) => c.toUpperCase())
          : camel(prop.toLowerCase());
    const num = !prop.startsWith("--") && /^-?\d+(\.\d+)?$/.test(val) ? val : null;
    parts.push(`${key}: ${num ?? JSON.stringify(val)}`);
  }
  return parts.length ? `{{ ${parts.join(", ")} }}` : "{{}}";
}
const jsxText = (t) => t.replace(/[{}]/g, (c) => `{"${c}"}`).replace(/</g, "&lt;").replace(/>/g, "&gt;");
// Event attributes whose JSX names have more than one capital (onmouseover → onMouseOver).
const EVENTS = new Map("AnimationEnd AnimationIteration AnimationStart AuxClick BeforeInput Blur CanPlay CanPlayThrough Change Click Close CompositionEnd CompositionStart CompositionUpdate ContextMenu Copy Cut Drag DragEnd DragEnter DragExit DragLeave DragOver DragStart Drop DurationChange Emptied Ended Error Focus GotPointerCapture Input Invalid KeyDown KeyPress KeyUp Load LoadedData LoadedMetadata LoadStart LostPointerCapture MouseDown MouseEnter MouseLeave MouseMove MouseOut MouseOver MouseUp Paste Pause Play Playing PointerCancel PointerDown PointerEnter PointerLeave PointerMove PointerOut PointerOver PointerUp Progress RateChange Reset Resize Scroll Seeked Seeking Select Stalled Submit Suspend TimeUpdate Toggle TouchCancel TouchEnd TouchMove TouchStart TransitionEnd VolumeChange Waiting Wheel"
  .split(" ").map((n) => [n.toLowerCase(), n]).concat([["dblclick", "DoubleClick"], ["focusin", "Focus"], ["focusout", "Blur"]]));
// SVG element names are case-sensitive in JSX; every other HTML tag is written in lower case.
const SVG_TAGS = new Map("animateMotion animateTransform clipPath feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting feDisplacementMap feDistantLight feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR feGaussianBlur feImage feMerge feMergeNode feMorphology feOffset fePointLight feSpecularLighting feSpotLight feTile feTurbulence foreignObject linearGradient radialGradient textPath"
  .split(" ").map((n) => [n.toLowerCase(), n]));
const RAW_TEXT = new Set(["script", "style", "textarea", "title"]);
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };
const decodeEntities = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) => {
  if (e[0] === "#") { const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all; }
  return ENT[e.toLowerCase()] ?? all;
});
// Convert an HTML snippet into JSX. Returns { jsx, warnings }.
export function htmlToJsx(html, { indent = "  " } = {}) {
  html = String(html ?? "");
  const warnings = [];
  if (html.length > 500000) return { jsx: "", warnings: ["That's over 500,000 characters: paste a smaller part."] };
  const tokens = [];
  const re = /<!--([\s\S]*?)-->|<!doctype[^>]*>|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<\/\s*([A-Za-z][\w:-]*)\s*>|<([A-Za-z][\w:-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/gi;
  let last = 0, m;
  while ((m = re.exec(html))) {
    if (m.index > last) tokens.push({ t: "text", v: html.slice(last, m.index) });
    last = re.lastIndex;
    if (m[1] !== undefined) tokens.push({ t: "comment", v: m[1] });
    else if (m[2] !== undefined) tokens.push({ t: "text", v: m[2], cdata: true });
    else if (m[3]) tokens.push({ t: "close", name: m[3] });
    else if (m[4]) {
      tokens.push({ t: "open", name: m[4], attrs: m[5] || "", self: !!m[6] });
      // <script>, <style>, <textarea> and <title> hold plain text: a "<b>" inside them isn't a tag.
      const low = m[4].toLowerCase();
      if (RAW_TEXT.has(low) && !m[6]) {
        const endRe = new RegExp("</" + low + "(?![\\w:-])", "gi"); endRe.lastIndex = last;
        const end = endRe.exec(html) ? endRe.lastIndex - low.length - 2 : -1;
        const stop = end < 0 ? html.length : end;
        if (stop > last) tokens.push({ t: "text", v: html.slice(last, stop), raw: low });
        last = re.lastIndex = stop;
      }
    } else warnings.push(/^<\?/.test(m[0]) ? "Removed the <?…?> processing instruction: JSX doesn't use it." : "Removed the <!doctype>: JSX doesn't use it.");
  }
  if (last < html.length) tokens.push({ t: "text", v: html.slice(last) });
  const parseAttrs = (s) => {
    const out = [];
    const ar = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let a;
    while ((a = ar.exec(s))) out.push([a[1], a[2] ?? a[3] ?? a[4] ?? null]);
    return out;
  };
  const attrJsx = (name, value, tag) => {
    const low = name.toLowerCase();
    if (low === "style") return value == null ? "" : `style=${styleToObject(decodeEntities(value))}`;
    if (/^on[a-z]+$/.test(low)) {
      const ev = "on" + (EVENTS.get(low.slice(2)) || low.charAt(2).toUpperCase() + low.slice(3));
      warnings.push(`${name} became ${ev} with an arrow function: check the code inside it.`);
      return `${ev}={() => { ${decodeEntities(String(value ?? "")).trim()} }}`;
    }
    let key = low.startsWith("data-") || low.startsWith("aria-") ? low : ATTR_MAP[low] || (/[-:]/.test(name) ? camel(low) : name === name.toUpperCase() ? low : name);
    if (low === "value" && (tag === "input" || tag === "textarea" || tag === "select")) key = "defaultValue";
    if (low === "checked" && tag === "input") key = "defaultChecked";
    if (value == null || (BOOL_ATTR.has(low) && (value === "" || value.toLowerCase() === low))) return key;
    return value.includes('"') ? `${key}={${JSON.stringify(decodeEntities(value))}}` : `${key}="${value}"`;
  };
  const lines = [];
  let depth = 0, roots = 0, loose = false, inPre = 0;
  const stack = [];
  const isOpenParent = (t) => t && t.t === "open" && !t.self && !VOID.has(t.name.toLowerCase());
  const close = (t) => { depth--; if (/^pre$/i.test(t)) inPre--; lines.push({ d: depth, s: `</${t}>` }); };
  for (let k = 0; k < tokens.length; k++) {
    const tk = tokens[k];
    if (tk.t === "text") {
      const raw = tk.v;
      if (tk.raw || tk.cdata || inPre) {
        // Whitespace matters here: keep the text exactly, as a string.
        if (tk.raw === "script" || tk.raw === "style" || tk.raw === "title" ? raw.trim() : raw) { if (!depth) { roots++; loose = true; } lines.push({ d: depth, s: `{${JSON.stringify(tk.cdata || tk.raw === "script" || tk.raw === "style" ? raw : decodeEntities(raw))}}` }); }
        continue;
      }
      // JSX drops whitespace at line ends, so a space between words and tags becomes {" "}.
      const text = raw.replace(/\s+/g, " ").trim();
      const prev = tokens[k - 1], next = tokens[k + 1];
      const atStart = !prev || isOpenParent(prev), atEnd = !next || next.t === "close";
      if (!text) { if (depth && !atStart && !atEnd && !/[\n\r]/.test(raw)) lines.push({ d: depth, s: '{" "}' }); continue; }
      if (!depth) { roots++; loose = true; }
      const lead = /^\s/.test(raw) && !atStart ? '{" "}' : "", trail = /\s$/.test(raw) && !atEnd ? '{" "}' : "";
      lines.push({ d: depth, s: lead + jsxText(text) + trail });
    } else if (tk.t === "comment") {
      if (!depth) { roots++; loose = true; }
      lines.push({ d: depth, s: `{/* ${tk.v.trim().replace(/\*\//g, "* /")} */}` });
    } else if (tk.t === "open") {
      const low = tk.name.toLowerCase(), tag = SVG_TAGS.get(low) || low;
      const attrs = parseAttrs(tk.attrs).map(([n, v]) => attrJsx(n, v, low)).filter(Boolean);
      const isVoid = VOID.has(low) || tk.self;
      if (!depth) roots++;
      lines.push({ d: depth, s: `<${tag}${attrs.length ? " " + attrs.join(" ") : ""}${isVoid ? " />" : ">"}` });
      if (!isVoid) { stack.push(tag); depth++; if (low === "pre") inPre++; }
    } else if (tk.t === "close") {
      const low = tk.name.toLowerCase();
      if (VOID.has(low)) continue;
      let k2 = stack.length - 1;
      while (k2 >= 0 && stack[k2].toLowerCase() !== low) k2--;
      if (k2 < 0) { warnings.push(`Ignored a stray </${tk.name}>.`); continue; }
      while (stack.length > k2 + 1) { const t = stack.pop(); close(t); warnings.push(`Closed <${t}>, which wasn't closed.`); }
      close(stack.pop());
    }
  }
  while (stack.length) { const t = stack.pop(); close(t); warnings.push(`Closed <${t}>, which wasn't closed.`); }
  // A JSX expression has exactly one root element: wrap several roots, or loose text / comments, in a fragment.
  const wrap = roots > 1 || (roots === 1 && loose);
  if (wrap) warnings.push(roots > 1 ? "Wrapped several top-level elements in a fragment <>…</>." : "Wrapped the text in a fragment <>…</>.");
  // (Indentation stops growing after 40 levels so deeply nested input can't blow up the output size.)
  const body = lines.map((l) => indent.repeat(Math.min(40, l.d + (wrap ? 1 : 0))) + l.s);
  return { jsx: (wrap ? ["<>", ...body, "</>"] : body).join("\n"), warnings: [...new Set(warnings)] };
}

/* ======================================================== CSV ⇄ SQL */
const DIALECTS = { ansi: (s) => '"' + s.replace(/"/g, '""') + '"', backtick: (s) => "`" + s.replace(/`/g, "``") + "`", bracket: (s) => "[" + s.replace(/]/g, "]]") + "]" };
export function sqlIdent(name, dialect = "ansi") {
  const s = String(name);
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(s) && !/^(select|from|where|table|order|group|user|index|key|primary|default|check|values|insert|update|delete|create|drop|join|limit|desc|asc|by|to|as|and|or|not|null|in|is|on|all|alter|any|between|both|case|cast|column|constraint|cross|current_date|current_time|current_timestamp|current_user|distinct|else|end|except|exists|false|fetch|for|foreign|full|grant|having|inner|intersect|into|left|like|natural|offset|outer|over|references|right|row|rows|set|some|then|true|union|unique|using|when|window|with)$/i.test(s) ? s : (DIALECTS[dialect] || DIALECTS.ansi)(s);
}
export function inferType(values) {
  let t = null;
  for (const raw of values) {
    const v = String(raw ?? "").trim();
    if (v === "" || /^null$/i.test(v)) continue;
    const k = /^-?(0|[1-9]\d{0,17})$/.test(v) ? "INTEGER" : /^-?(0|[1-9]\d*)?\.\d+$|^-?(0|[1-9]\d*)(\.\d+)?e[+-]?\d{1,3}$/i.test(v) && Number.isFinite(Number(v)) ? "REAL" : /^(true|false)$/i.test(v) ? "BOOLEAN" : /^\d{4}-\d{2}-\d{2}$/.test(v) ? "DATE" : /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.test(v) ? "TIMESTAMP" : "TEXT";
    if (t === null) t = k;
    else if (t !== k) t = (t === "INTEGER" && k === "REAL") || (t === "REAL" && k === "INTEGER") ? "REAL" : (t === "DATE" && k === "TIMESTAMP") || (t === "TIMESTAMP" && k === "DATE") ? "TIMESTAMP" : "TEXT";
    if (t === "TEXT") break;
  }
  return t || "TEXT";
}
// Column types per quoting style: bracket-quoting databases use TIMESTAMP for a row version
// (not a date), so dates and times become DATETIME2 there, text NVARCHAR(MAX) and booleans BIT.
const sqlType = (type, dialect) => (dialect === "bracket" ? { BOOLEAN: "BIT", TIMESTAMP: "DATETIME2", TEXT: "NVARCHAR(MAX)" }[type] || type : type);
const sqlLit = (v, type, dialect) => {
  const s = String(v ?? "");
  if (s === "" || /^null$/i.test(s.trim())) return "NULL";
  if (type === "INTEGER" || type === "REAL") return s.trim();
  if (type === "BOOLEAN") { const t = /^true$/i.test(s.trim()); return dialect === "bracket" ? (t ? "1" : "0") : t ? "TRUE" : "FALSE"; }
  // Backtick-quoting databases treat a backslash in a string as an escape by default, so it's doubled too.
  const body = s.replace(/'/g, "''");
  if (dialect === "backtick") return "'" + body.replace(/\\/g, "\\\\") + "'";
  return (dialect === "bracket" && type === "TEXT" ? "N'" : "'") + body + "'";
};
// CSV → CREATE TABLE + INSERTs. rowsPer: rows per INSERT statement (1 = one statement per row).
export function csvToSql(csv, { table = "my_table", dialect = "ansi", create = true, rowsPer = 1, header = true, delim } = {}) {
  const rows = parseCSV(String(csv ?? ""), delim || detectDelimiter(String(csv ?? "")));
  if (!rows.length) return { sql: "", rows: 0, cols: [] };
  let width = 0;
  for (const r of rows) if (r.length > width) width = r.length; // (no Math.max(...rows): that overflows the stack on big files)
  let head = header ? rows[0].map((x, i) => x.trim() || "column" + (i + 1)) : Array.from({ length: width }, (_, i) => "column" + (i + 1));
  while (head.length < width) head.push("column" + (head.length + 1));
  // Make column names unique (case-insensitively), never clashing with a name that's already there.
  const used = new Set(), keep = head.map((n) => !used.has(n.toLowerCase()) && !!used.add(n.toLowerCase()));
  const next = new Map(); // per name, the suffix to try next, so 10,000 equal headers stay linear
  head = head.map((n, j) => { if (keep[j]) return n; const k = n.toLowerCase(); let c = next.get(k) || 1, name = n; while (used.has(name.toLowerCase())) name = `${n}_${++c}`; next.set(k, c); used.add(name.toLowerCase()); return name; });
  const body = header ? rows.slice(1) : rows;
  const types = head.map((_, j) => inferType(body.map((r) => r[j])));
  const q = (n) => sqlIdent(n, dialect), tq = q(String(table || "my_table").trim() || "my_table");
  const out = [];
  if (create) out.push(`CREATE TABLE ${tq} (\n${head.map((n, j) => `  ${q(n)} ${sqlType(types[j], dialect)}`).join(",\n")}\n);`);
  const per = Math.max(1, Math.min(1000, Math.floor(Number(rowsPer)) || 1));
  const cols = head.map(q).join(", ");
  for (let i = 0; i < body.length; i += per) {
    const vals = body.slice(i, i + per).map((r) => "(" + head.map((_, j) => sqlLit(r[j], types[j], dialect)).join(", ") + ")");
    out.push(`INSERT INTO ${tq} (${cols}) VALUES${per > 1 ? "\n  " + vals.join(",\n  ") : " " + vals[0]};`);
  }
  return { sql: out.join("\n") + "\n", rows: body.length, cols: head.map((n, j) => ({ name: n, type: types[j] })) };
}
// One identifier: `back ticks`, "double quotes", [brackets] or a bare name.
const SQL_ID = String.raw`(?:\x60(?:[^\x60]|\x60\x60)*\x60|"(?:[^"]|"")*"|\[(?:[^\]]|\]\])*\]|[^\s(),;.\x60"\[]+)`;
const SQL_HEAD = new RegExp(String.raw`\binsert\s+into\s+(${SQL_ID}(?:\s*\.\s*${SQL_ID}){0,2})\s*`, "gi");
const unquoteId = (x) => {
  x = x.trim();
  if (/^\x60[\s\S]*\x60$/.test(x)) return x.slice(1, -1).replace(/\x60\x60/g, "`");
  if (/^"[\s\S]*"$/.test(x)) return x.slice(1, -1).replace(/""/g, '"');
  if (/^\[[\s\S]*\]$/.test(x)) return x.slice(1, -1).replace(/\]\]/g, "]");
  return x;
};
// Split "a, `b,c`, [d]" on top-level commas, keeping quoted identifiers whole.
const splitIds = (s) => { const out = []; let cur = "", q = ""; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { cur += c; if (c === q) { if (s[i + 1] === q) { cur += s[++i]; } else q = ""; } continue; } if (c === "`" || c === '"') q = c; else if (c === "[") q = "]"; else if (c === ",") { out.push(cur); cur = ""; continue; } cur += c; } out.push(cur); return out.map(unquoteId); };
const BS_ESC = { n: "\n", r: "\r", t: "\t", 0: "\0", b: "\b", Z: "\x1a" };
// Read INSERT INTO ... VALUES (...), (...) statements back into rows.
export function sqlToRows(sql) {
  const s = String(sql ?? "");
  const tables = [];
  const re = new RegExp(SQL_HEAD.source, "gi");
  let m;
  while ((m = re.exec(s))) {
    let i = re.lastIndex;
    let cols = null;
    if (s[i] === "(") {
      // Column list: find its closing ")" outside quoted names.
      let j = i + 1, q = "";
      for (; j < s.length; j++) { const c = s[j]; if (q) { if (c === q) q = ""; } else if (c === "`" || c === '"') q = c; else if (c === "[") q = "]"; else if (c === ")") break; }
      cols = splitIds(s.slice(i + 1, j)).filter((x) => x !== "");
      i = j + 1;
    }
    const kw = /\s*values\s*/iy; kw.lastIndex = i;
    if (!kw.exec(s)) { re.lastIndex = Math.max(i, m.index + 1); continue; }
    i = kw.lastIndex;
    const name = (m[1].match(new RegExp(SQL_ID, "g")) || []).map(unquoteId).join(".");
    // Statements that quote names with back ticks come from databases where a backslash escapes the next character.
    const bs = /\x60/.test(m[1]) || /\x60/.test(s.slice(m.index, i));
    const rows = [];
    while (i < s.length) {
      while (/\s/.test(s[i] || "")) i++;
      if (s[i] !== "(") break;
      i++;
      const row = []; let cur = "", inStr = false, quoted = false, depth = 0;
      for (; i < s.length; i++) {
        const c = s[i];
        if (inStr) {
          if (c === "'" && s[i + 1] === "'") { cur += "'"; i++; }
          else if (c === "\\" && bs && i + 1 < s.length) { const n = s[++i]; cur += BS_ESC[n] ?? n; }
          // Elsewhere a backslash is an ordinary character, but \' inside a value (not right before , or )) reads as a quote.
          else if (c === "\\" && s[i + 1] === "'" && !/^'\s*[,)]/.test(s.slice(i + 1, i + 40))) { cur += "'"; i++; }
          else if (c === "'") inStr = false;
          else cur += c;
          continue;
        }
        if (c === "'") { if (!quoted && /^\s*[NnEe]?\s*$/.test(cur)) cur = ""; inStr = true; quoted = true; continue; }
        if (c === "(") { depth++; cur += c; continue; }
        if (c === ")" && depth) { depth--; cur += c; continue; }
        if (c === "," || c === ")") { const t = quoted ? cur : cur.trim(); row.push(!quoted && /^null$/i.test(t) ? null : t); cur = ""; quoted = false; if (c === ")") { i++; break; } continue; }
        if (quoted && /\s/.test(c)) continue;
        cur += c;
      }
      rows.push(row);
      while (/\s/.test(s[i] || "")) i++;
      if (s[i] === ",") { i++; continue; }
      break;
    }
    re.lastIndex = Math.max(i, m.index + 1);
    let t = tables.find((x) => x.name === name && JSON.stringify(x.cols) === JSON.stringify(cols));
    if (!t) tables.push((t = { name, cols, rows: [] }));
    for (const r of rows) t.rows.push(r); // (not push(...rows): that overflows the stack on huge statements)
  }
  return tables;
}

/* ========================================================= CSS grid */
// A grid-template-areas cell token of only dots ("." or "...") is an empty cell.
const emptyCell = (n) => !n || /^\.+$/.test(n);
// Rectangle check for grid-template-areas: every name must form one filled rectangle.
export function checkAreas(grid) {
  const seen = {};
  grid.forEach((row, r) => row.forEach((name, c) => {
    if (emptyCell(name)) return;
    const b = Object.hasOwn(seen, name) ? seen[name] : (seen[name] = { r0: r, r1: r, c0: c, c1: c, n: 0 });
    b.r0 = Math.min(b.r0, r); b.r1 = Math.max(b.r1, r); b.c0 = Math.min(b.c0, c); b.c1 = Math.max(b.c1, c); b.n++;
  }));
  const bad = Object.entries(seen).filter(([, b]) => (b.r1 - b.r0 + 1) * (b.c1 - b.c0 + 1) !== b.n).map(([n]) => n);
  return { ok: !bad.length, bad, areas: seen };
}
const LEN = /^(?:0|\d*\.?\d+(?:fr|px|%|em|rem|vw|vh|vmin|vmax|svw|svh|lvw|lvh|dvw|dvh|ch|ex|lh|rlh|cm|mm|in|pt|pc|q))$/i;
const LINE_NAMES = /^\[[\w\s-]*\]$/;
const isLen = (t) => LEN.test(t) && !/fr$/i.test(t);
const fnArgs = (t, name) => { const m = new RegExp("^" + name + "\\(([\\s\\S]*)\\)$", "i").exec(t); return m ? splitTop(m[1]) : null; };
const tokensOf = (s) => splitTop(String(s).trim().replace(/\s+/g, " "), " ");
// One track size (or a [line name] list), as allowed in grid-template-columns / -rows.
export function validTrack(t, inRepeat = false) {
  t = String(t).trim();
  if (/^(auto|min-content|max-content)$/i.test(t) || LEN.test(t) || LINE_NAMES.test(t)) return true;
  if (/^calc\((?:[^()]|\([^()]*\))+\)$/i.test(t)) return true;
  let a;
  if ((a = fnArgs(t, "minmax"))) return a.length === 2 && a.every((x) => /^(auto|min-content|max-content)$/i.test(x) || LEN.test(x) || /^calc\(/i.test(x)) && !/fr$/i.test(a[0]);
  if ((a = fnArgs(t, "fit-content"))) return a.length === 1 && (isLen(a[0]) || /^calc\(/i.test(a[0]));
  if (!inRepeat && (a = fnArgs(t, "repeat"))) {
    if (a.length !== 2 || !(/^[1-9]\d{0,3}$/.test(a[0]) || /^auto-(fill|fit)$/i.test(a[0]))) return false;
    const inner = tokensOf(a[1]);
    return inner.length > 0 && inner.every((x) => validTrack(x, true)) && inner.some((x) => !LINE_NAMES.test(x));
  }
  return false;
}
// How many tracks a track list makes (repeat(3, a b) = 6); null when it depends on the space (auto-fill / auto-fit).
export function trackCount(list) {
  let n = 0;
  for (const t of Array.isArray(list) ? list : tokensOf(list)) {
    if (LINE_NAMES.test(t)) continue;
    const a = fnArgs(t, "repeat");
    if (!a) { n++; continue; }
    if (!/^\d+$/.test(a[0] || "")) return null;
    n += Number(a[0]) * tokensOf(a[1] || "").filter((x) => !LINE_NAMES.test(x)).length;
  }
  return n;
}
export function gridCSS({ columns = ["1fr", "1fr"], rows = ["auto"], colGap = "16px", rowGap = "16px", areas = null, cls = "grid" } = {}) {
  const lines = [`.${cls} {`, "  display: grid;", `  grid-template-columns: ${columns.join(" ")};`, `  grid-template-rows: ${rows.join(" ")};`];
  if (colGap === rowGap) lines.push(`  gap: ${colGap};`); else lines.push(`  gap: ${rowGap} ${colGap};`);
  const named = areas && areas.some((r) => r.some((n) => !emptyCell(n)));
  if (named) lines.push("  grid-template-areas:", ...areas.map((r, i) => `    "${r.map((n) => n || ".").join(" ")}"${i === areas.length - 1 ? ";" : ""}`));
  lines.push("}");
  if (named) for (const n of [...new Set(areas.flat().filter((n) => !emptyCell(n)))]) lines.push(`.${n} { grid-area: ${n}; }`);
  return lines.join("\n");
}
export function gridHTML(areas, cls = "grid", count = 0) {
  const names = areas ? [...new Set(areas.flat().filter((n) => !emptyCell(n)))] : [];
  const kids = names.length ? names.map((n) => `  <div class="${n}">${n}</div>`) : Array.from({ length: Math.max(0, Math.min(50, Math.floor(count) || 0)) }, (_, i) => `  <div>${i + 1}</div>`);
  return `<div class="${cls}">\n${kids.join("\n")}${kids.length ? "\n" : ""}</div>`;
}

/* ========================================================== SVG path */
const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const NUM_RE = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/y;
export const MAX_PATH = 2000000;
export function parsePath(d) {
  d = String(d ?? "");
  if (d.length > MAX_PATH) throw new Error("That path is over 2,000,000 characters: paste a smaller one.");
  const out = [];
  let cmd = null, nums = [];
  const flush = () => {
    if (!cmd) { if (nums.length) throw new Error("A path must start with M (move to)."); return; }
    const U = cmd.toUpperCase(), n = ARGS[U];
    if (n === 0) { if (nums.length) throw new Error("Z takes no numbers."); out.push({ c: cmd, a: [] }); return; }
    if (!nums.length || nums.length % n) throw new Error(`“${cmd}” needs ${n} number${n > 1 ? "s" : ""} per segment; got ${nums.length}.`);
    for (let i = 0; i < nums.length; i += n) out.push({ c: i && (cmd === "M" || cmd === "m") ? (cmd === "M" ? "L" : "l") : cmd, a: nums.slice(i, i + n) });
  };
  // Arc flags may be written without separators ("a1 1 0 001 1"); read them digit by digit.
  const s = d;
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/[MLHVCSQTAZmlhvcsqtaz]/.test(ch)) { flush(); cmd = ch; nums = []; i++; continue; }
    if (/[\s,]/.test(ch)) { i++; continue; }
    if (cmd && cmd.toUpperCase() === "A") {
      const k = nums.length % 7;
      if (k === 3 || k === 4) { if (!/[01]/.test(ch)) throw new Error(`An arc flag must be 0 or 1 (position ${i + 1}).`); nums.push(+ch); i++; continue; }
    }
    NUM_RE.lastIndex = i;
    const m = NUM_RE.exec(s);
    if (!m) throw new Error(`Unexpected “${ch}” at position ${i + 1}.`);
    const v = Number(m[0]);
    if (!Number.isFinite(v)) throw new Error(`The number ${m[0].slice(0, 20)} at position ${i + 1} is too big.`);
    nums.push(v); i += m[0].length;
  }
  flush();
  return out;
}
// Convert to absolute commands (keeps H/V/S/T/A as they are, just absolute).
export function toAbsolute(cmds) {
  let x = 0, y = 0, sx = 0, sy = 0;
  return cmds.map(({ c, a }) => {
    const U = c.toUpperCase(), rel = c !== U;
    let b = a.slice();
    if (rel) {
      if (U === "H") b = [a[0] + x];
      else if (U === "V") b = [a[0] + y];
      else if (U === "A") b = [a[0], a[1], a[2], a[3], a[4], a[5] + x, a[6] + y];
      else b = a.map((v, i) => v + (i % 2 ? y : x));
    }
    if (U === "Z") { x = sx; y = sy; }
    else if (U === "H") x = b[0];
    else if (U === "V") y = b[0];
    else { x = b[b.length - 2]; y = b[b.length - 1]; }
    if (U === "M") { sx = x; sy = y; }
    return { c: U, a: b };
  });
}
const roundTo = (v, p) => { const r = Number(v.toFixed(p)); return Object.is(r, -0) ? 0 : r; };
// precision (optional): the decimals the result will be written with. Each relative step is then
// measured from where the already-rounded steps end up, so rounding errors don't add up along the path.
export function toRelative(cmds, precision) {
  const P = Number.isInteger(precision) && precision >= 0 && precision <= 20 ? precision : null;
  const rd = (v) => (P === null ? v : roundTo(v, P));
  let x = 0, y = 0, sx = 0, sy = 0;
  return toAbsolute(cmds).map(({ c, a }, idx) => {
    if (idx === 0 && c === "M") { const b = a.map(rd); x = sx = b[0]; y = sy = b[1]; return { c: "M", a: b }; }
    let b;
    if (c === "Z") b = [];
    else if (c === "H") b = [rd(a[0] - x)];
    else if (c === "V") b = [rd(a[0] - y)];
    else if (c === "A") b = [rd(a[0]), rd(a[1]), rd(a[2]), a[3], a[4], rd(a[5] - x), rd(a[6] - y)];
    else b = a.map((v, i) => rd(v - (i % 2 ? y : x)));
    if (c === "Z") { x = sx; y = sy; }
    else if (c === "H") x += b[0];
    else if (c === "V") y += b[0];
    else { x += b[b.length - 2]; y += b[b.length - 1]; }
    if (c === "M") { sx = x; sy = y; }
    return { c: c.toLowerCase(), a: b };
  });
}
const fmtNum = (v, p) => roundTo(v, p).toString().replace(/^(-?)0\./, "$1.");
export function serializePath(cmds, precision = 3) {
  let s = "";
  for (const { c, a } of cmds) {
    s += c;
    let prev = "";
    a.forEach((v, i) => {
      const t = fmtNum(v, precision);
      // A separator is needed unless the next number starts with "-", or with "." right after a number that already has a "." (or an exponent).
      if (i && !(t.startsWith("-") || (t.startsWith(".") && /[.eE]/.test(prev)))) s += " ";
      s += t; prev = t;
    });
  }
  return s;
}
// Endpoint arc → centre form (SVG implementation notes, F.6). null when the arc is a straight line or nothing.
function arcCenter(x1, y1, rx, ry, phi, fa, fs, x2, y2) {
  if (x1 === x2 && y1 === y2) return null; // same end point: the arc is left out
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (!rx || !ry) return null;
  const r = (phi * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const xp = cos * dx + sin * dy, yp = -sin * dx + cos * dy;
  const lam = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp, den = rx * rx * yp * yp + ry * ry * xp * xp;
  let k = den ? Math.sqrt(Math.max(0, num / den)) : 0; if (!!fa === !!fs) k = -k;
  const cxp = (k * rx * yp) / ry, cyp = (-k * ry * xp) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2, cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
  const at = (t) => [cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos];
  return { cx, cy, rx, ry, cos, sin, t1, dt, at };
}
// Parameters t in (0, 1) where a quadratic or cubic Bézier is flat in one axis (its extremes).
const quadRoots = (a, b, c) => {
  if (Math.abs(a) < 1e-12) return Math.abs(b) < 1e-12 ? [] : [-c / b];
  const disc = b * b - 4 * a * c;
  if (disc < 0) return [];
  const sq = Math.sqrt(disc);
  return [(-b + sq) / (2 * a), (-b - sq) / (2 * a)];
};
const inside = (t) => t > 0 && t < 1;
// Bounding box { x, y, w, h } (exact, curve extremes included), total length (approximate for curves) and point count.
export function pathGeometry(cmds) {
  const abs = toAbsolute(cmds);
  let x = 0, y = 0, sx = 0, sy = 0, cpx = 0, cpy = 0, prev = "";
  let n = 0, len = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const ext = (px, py) => { if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; };
  const add = (px, py) => { len += Math.hypot(px - x, py - y); ext(px, py); n++; x = px; y = py; };
  for (const { c, a } of abs) {
    const N = 32, last = prev;
    if (c === "M") { x = a[0]; y = a[1]; sx = x; sy = y; ext(x, y); n++; prev = "M"; cpx = x; cpy = y; continue; }
    prev = c;
    if (c === "L") add(a[0], a[1]);
    else if (c === "H") add(a[0], y);
    else if (c === "V") add(x, a[0]);
    else if (c === "Z") add(sx, sy);
    else if (c === "C" || c === "S") {
      const [qx1, qy1] = c === "C" ? [a[0], a[1]] : last === "C" || last === "S" ? [2 * x - cpx, 2 * y - cpy] : [x, y];
      const [qx2, qy2, ex, ey] = c === "C" ? a.slice(2) : a;
      const px0 = x, py0 = y;
      const B = (t, p0, p1, p2, p3) => { const u = 1 - t; return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3; };
      for (const [p0, p1, p2, p3, isX] of [[px0, qx1, qx2, ex, true], [py0, qy1, qy2, ey, false]]) {
        const A = p1 - p0, Bv = p2 - p1, Cv = p3 - p2;
        for (const t of quadRoots(A - 2 * Bv + Cv, 2 * (Bv - A), A).filter(inside)) { const v = B(t, p0, p1, p2, p3); if (isX) ext(v, py0); else ext(px0, v); }
      }
      for (let i = 1; i <= N; i++) { const t = i / N; add(B(t, px0, qx1, qx2, ex), B(t, py0, qy1, qy2, ey)); }
      cpx = qx2; cpy = qy2; continue;
    } else if (c === "Q" || c === "T") {
      const [qx1, qy1] = c === "Q" ? [a[0], a[1]] : last === "Q" || last === "T" ? [2 * x - cpx, 2 * y - cpy] : [x, y];
      const [ex, ey] = c === "Q" ? a.slice(2) : a;
      const px0 = x, py0 = y;
      const B = (t, p0, p1, p2) => { const u = 1 - t; return u * u * p0 + 2 * u * t * p1 + t * t * p2; };
      for (const [p0, p1, p2, isX] of [[px0, qx1, ex, true], [py0, qy1, ey, false]]) {
        const den = p0 - 2 * p1 + p2;
        if (den) { const t = (p0 - p1) / den; if (inside(t)) { const v = B(t, p0, p1, p2); if (isX) ext(v, py0); else ext(px0, v); } }
      }
      for (let i = 1; i <= N; i++) { const t = i / N; add(B(t, px0, qx1, ex), B(t, py0, qy1, ey)); }
      cpx = qx1; cpy = qy1; continue;
    } else if (c === "A") {
      const e = arcCenter(x, y, a[0], a[1], a[2], a[3], a[4], a[5], a[6]);
      if (!e) { if (a[5] !== x || a[6] !== y) add(a[5], a[6]); }
      else {
        // Exact extremes: the angles where the ellipse turns in x or in y, if the arc's sweep reaches them.
        const tx = Math.atan2(-e.ry * e.sin, e.rx * e.cos), ty = Math.atan2(e.ry * e.cos, e.rx * e.sin);
        const lo = Math.min(e.t1, e.t1 + e.dt), hi = Math.max(e.t1, e.t1 + e.dt);
        for (const base of [tx, tx + Math.PI, ty, ty + Math.PI]) {
          let t = base + Math.ceil((lo - base) / (2 * Math.PI)) * 2 * Math.PI;
          for (; t <= hi; t += 2 * Math.PI) { const [px, py] = e.at(t); ext(px, py); }
        }
        const steps = Math.max(8, Math.min(96, Math.ceil(Math.abs(e.dt) / (Math.PI / 32))));
        for (let i = 1; i < steps; i++) { const [px, py] = e.at(e.t1 + (e.dt * i) / steps); add(px, py); }
        add(a[5], a[6]); // land exactly on the end point
      }
    }
    cpx = x; cpy = y;
  }
  if (!n) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, length: len, points: n };
}
// Move and scale every point (absolute output). Arcs scale their radii (exact when the arc isn't
// rotated or both axes use the same scale). A mirror (one negative scale) flips the sweep and the rotation.
export function transformPath(cmds, { dx = 0, dy = 0, sx = 1, sy = sx } = {}) {
  return toAbsolute(cmds).map(({ c, a }) => {
    if (c === "Z") return { c, a };
    if (c === "H") return { c, a: [a[0] * sx + dx] };
    if (c === "V") return { c, a: [a[0] * sy + dy] };
    if (c === "A") { const flip = sx * sy < 0; return { c, a: [Math.abs(a[0] * sx), Math.abs(a[1] * sy), flip && a[2] ? -a[2] : a[2], a[3], flip ? 1 - a[4] : a[4], a[5] * sx + dx, a[6] * sy + dy] }; }
    return { c, a: a.map((v, i) => (i % 2 ? v * sy + dy : v * sx + dx)) };
  });
}

/* ======================================================== check digits */
const digitsOnly = (s) => String(s ?? "").replace(/[\s-]/g, "");
export function luhnValid(s) { const d = digitsOnly(s); if (!/^\d{2,}$/.test(d)) return false; return luhnSum(d) % 10 === 0; }
function luhnSum(d) { let sum = 0; for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; } return sum; }
export function luhnDigit(partial) { const d = digitsOnly(partial); if (!/^\d+$/.test(d)) return null; return String((10 - (luhnSum(d + "0") % 10)) % 10); }
export function isbn10Digit(first9) { const d = digitsOnly(first9); if (!/^\d{9}$/.test(d)) return null; let s = 0; for (let i = 0; i < 9; i++) s += (10 - i) * +d[i]; const c = (11 - (s % 11)) % 11; return c === 10 ? "X" : String(c); }
// GTIN family: the body of an EAN-8 (7 digits), UPC-A (11), EAN-13 (12), GTIN-14 (13) or 18-digit shipping code (17).
export function gtinDigit(body) { const d = digitsOnly(body); if (!/^(\d{7}|\d{11,13}|\d{17})$/.test(d)) return null; let s = 0; for (let i = 0; i < d.length; i++) s += +d[d.length - 1 - i] * (i % 2 ? 1 : 3); return String((10 - (s % 10)) % 10); }
export function issnDigit(first7) { const d = digitsOnly(first7); if (!/^\d{7}$/.test(d)) return null; let s = 0; for (let i = 0; i < 7; i++) s += (8 - i) * +d[i]; const c = (11 - (s % 11)) % 11; return c === 10 ? "X" : String(c); }
// IBAN length per country (ISO 13616 registry, common countries).
export const IBAN_LEN = { AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22, BR: 29, BY: 28, CH: 21, CR: 22, CY: 28, CZ: 24, DE: 22, DK: 18, DO: 28, EE: 20, EG: 29, ES: 24, FI: 18, FO: 18, FR: 27, GB: 22, GE: 22, GI: 23, GL: 18, GR: 27, GT: 28, HR: 21, HU: 28, IE: 22, IL: 23, IQ: 23, IS: 26, IT: 27, JO: 30, KW: 30, KZ: 20, LB: 28, LC: 32, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27, MD: 24, ME: 22, MK: 19, MR: 27, MT: 31, MU: 30, NL: 18, NO: 15, PK: 24, PL: 28, PS: 29, PT: 25, QA: 29, RO: 24, RS: 22, SA: 24, SC: 31, SE: 24, SI: 19, SK: 24, SM: 27, ST: 25, SV: 28, TL: 23, TN: 24, TR: 26, UA: 29, VA: 22, VG: 24, XK: 20 };
export function ibanCheck(s) {
  const v = String(s ?? "").replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{1,30}$/.test(v)) return { ok: false, why: "An IBAN starts with a 2-letter country code and 2 check digits, then letters and digits." };
  const want = IBAN_LEN[v.slice(0, 2)];
  if (want && v.length !== want) return { ok: false, why: `${v.slice(0, 2)} IBANs have ${want} characters; this has ${v.length}.` };
  const moved = (v.slice(4) + v.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let r = 0;
  for (const ch of moved) r = (r * 10 + +ch) % 97;
  return r === 1 ? { ok: true, why: want ? "Check digits and length are right." : "Check digits are right (length not checked for this country)." , formatted: v.replace(/(.{4})/g, "$1 ").trim() } : { ok: false, why: "The check digits don't match: a character is wrong or two are swapped." };
}
// Look at a code and say what it could be and whether its check digit is right.
export function checkCode(raw) {
  const s = String(raw ?? "").trim();
  const out = [];
  if (!s) return out;
  if (/^[A-Za-z]{2}\d{2}/.test(s.replace(/\s/g, ""))) { const r = ibanCheck(s); out.push({ kind: "IBAN (bank account)", ok: r.ok, note: r.why, formatted: r.formatted }); return out; }
  const d = digitsOnly(s).toUpperCase();
  if (/^\d{9}[\dX]$/.test(d)) { const c = isbn10Digit(d.slice(0, 9)); out.push({ kind: "ISBN-10 (book)", ok: c === d[9], note: c === d[9] ? "Valid." : `Check digit should be ${c}.`, expected: c }); }
  if (/^\d{7}[\dX]$/.test(d)) { const c = issnDigit(d.slice(0, 7)); out.push({ kind: "ISSN (magazine / journal)", ok: c === d[7], note: c === d[7] ? "Valid." : `Check digit should be ${c}.`, expected: c }); }
  if (/^\d+$/.test(d)) {
    if ([8, 12, 13, 14].includes(d.length)) {
      const c = gtinDigit(d.slice(0, -1));
      const name = d.length === 8 ? "EAN-8 barcode" : d.length === 12 ? "UPC-A barcode" : d.length === 14 ? "GTIN-14 (carton barcode)" : /^97[89]/.test(d) ? "ISBN-13 / EAN-13 (book)" : "EAN-13 barcode";
      out.push({ kind: name, ok: c === d.slice(-1), note: c === d.slice(-1) ? "Valid." : `Check digit should be ${c}.`, expected: c });
    }
    if (d.length >= 12 && d.length <= 19) out.push({ kind: "Card number (Luhn)", ok: luhnValid(d), note: luhnValid(d) ? "Passes the Luhn check (that doesn't mean the card exists)." : `Fails the Luhn check; the last digit would need to be ${luhnDigit(d.slice(0, -1))}.` });
    else if (!out.length && d.length < 2) out.push({ kind: "Luhn (mod 10)", ok: false, note: "Type at least 2 digits: the last one is the check digit." });
    else if (!out.length) out.push({ kind: "Luhn (mod 10)", ok: luhnValid(d), note: luhnValid(d) ? "Passes the Luhn check." : `Fails; the last digit would need to be ${luhnDigit(d.slice(0, -1))}.` });
  }
  if (!out.length) out.push({ kind: "Unknown", ok: false, note: "Type an ISBN, EAN/UPC barcode, ISSN, IBAN or a number to Luhn-check." });
  return out;
}
