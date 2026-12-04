// Small XML parser/formatter: well-formedness check with line/column errors,
// pretty-print, minify and XML → JSON. Handles comments, CDATA, processing
// instructions, DOCTYPE (with internal subset), entities and self-closing tags.
// Attribute values and text are kept as written (entities untouched) so
// formatting never changes escaping.

export class XMLError extends Error { constructor(msg, line, col) { super(msg); this.line = line; this.col = col; } }

export function decodeEntities(s) {
  const named = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
  return String(s).replace(/&(#x[0-9a-fA-F]+|#\d+|[A-Za-z_][\w.-]*);/g, (m, e) => {
    if (e[0] !== "#") return named[e] ?? m;
    const cp = e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
  });
}

export function parseXML(src) {
  const s = String(src ?? "").replace(/^﻿/, "");
  let p = 0;
  const lc = (i) => { let line = 1, last = -1; for (let k = 0; k < i && k < s.length; k++) if (s[k] === "\n") { line++; last = k; } return { line, col: i - last }; };
  const err = (m, i = p) => { const { line, col } = lc(i); throw new XMLError(`${m} (line ${line}, column ${col})`, line, col); };
  const root = { type: "doc", children: [] };
  const stack = [root];
  const add = (n) => stack[stack.length - 1].children.push(n);
  const checkAmp = (t, off) => {
    const m = /&(?!(?:[A-Za-z_][\w.-]*|#\d+|#x[0-9a-fA-F]+);)/.exec(t);
    if (m) err("Use &amp; for a literal & character", off + m.index);
    // Without a DOCTYPE only the five built-in entities exist; character references must be valid code points.
    for (const r of t.matchAll(/&(#x[0-9a-fA-F]+|#\d+|[A-Za-z_][\w.-]*);/g)) {
      const e = r[1];
      if (e[0] === "#") { const cp = e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); if (!(cp > 0 && cp <= 0x10ffff)) err(`&${e}; isn't a valid character`, off + r.index); }
      else if (!/^(lt|gt|amp|quot|apos)$/.test(e) && !root.children.some((c) => c.type === "doctype")) err(`Unknown entity &${e}; (only &lt; &gt; &amp; &quot; &apos; exist without a DOCTYPE)`, off + r.index);
    }
  };
  const ws = () => { while (p < s.length && /\s/.test(s[p])) p++; };
  while (p < s.length) {
    if (s[p] === "<") {
      if (s.startsWith("<!--", p)) {
        const e = s.indexOf("-->", p + 4);
        if (e < 0) err("Comment isn't closed");
        add({ type: "comment", value: s.slice(p + 4, e) }); p = e + 3;
      } else if (s.startsWith("<![CDATA[", p)) {
        const e = s.indexOf("]]>", p);
        if (e < 0) err("CDATA section isn't closed");
        if (stack.length === 1) err("CDATA outside the root element");
        add({ type: "cdata", value: s.slice(p + 9, e) }); p = e + 3;
      } else if (s.startsWith("<?", p)) {
        const e = s.indexOf("?>", p);
        if (e < 0) err("Processing instruction isn't closed");
        add({ type: "pi", value: s.slice(p + 2, e) }); p = e + 2;
      } else if (/^<!DOCTYPE/i.test(s.slice(p, p + 9))) {
        let i = p + 9, depth = 0;
        for (; i < s.length; i++) { if (s[i] === "[") depth++; else if (s[i] === "]") depth--; else if (s[i] === ">" && depth <= 0) break; }
        if (i >= s.length) err("DOCTYPE isn't closed");
        add({ type: "doctype", value: s.slice(p + 2, i) }); p = i + 1;
      } else if (s[p + 1] === "/") {
        const m = /^<\/([^\s>/]+)\s*>/.exec(s.slice(p, p + 400));
        if (!m) err("Bad closing tag");
        if (stack.length === 1) err(`Closing tag </${m[1]}> has no opening tag`);
        const top = stack[stack.length - 1];
        if (top.name !== m[1]) err(`Expected </${top.name}> but found </${m[1]}>`);
        stack.pop(); p += m[0].length;
      } else {
        const start = p;
        p++;
        const nm = /^[^\s/>"'=<]+/.exec(s.slice(p, p + 400));
        if (!nm || !/^[A-Za-z_:À-￿]/.test(nm[0])) err("Bad tag name", start);
        p += nm[0].length;
        const attrs = [], seen = new Set();
        let self = false;
        for (;;) {
          ws();
          if (p >= s.length) err(`<${nm[0]}> tag isn't closed`, start);
          if (s[p] === ">") { p++; break; }
          if (s.startsWith("/>", p)) { p += 2; self = true; break; }
          const an = /^[^\s/>"'=<]+/.exec(s.slice(p, p + 400));
          if (!an) err("Bad attribute");
          const at = p;
          p += an[0].length; ws();
          if (s[p] !== "=") err(`Attribute "${an[0]}" needs a value`, at);
          p++; ws();
          const q = s[p];
          if (q !== '"' && q !== "'") err("Attribute values need quotes");
          const e = s.indexOf(q, p + 1);
          if (e < 0) err("Attribute value isn't closed");
          const v = s.slice(p + 1, e);
          if (v.includes("<")) err("'<' isn't allowed in attribute values", p + 1 + v.indexOf("<"));
          checkAmp(v, p + 1);
          if (seen.has(an[0])) err(`Duplicate attribute "${an[0]}"`, at);
          seen.add(an[0]);
          attrs.push([an[0], v, q]);
          p = e + 1;
          if (!/[\s/>]/.test(s[p] || "")) err("Expected a space between attributes");
        }
        if (stack.length === 1 && root.children.some((c) => c.type === "el")) err("Only one root element is allowed", start);
        const el = { type: "el", name: nm[0], attrs, children: [], self };
        add(el);
        if (!self) stack.push(el);
      }
    } else {
      const e = s.indexOf("<", p), end = e < 0 ? s.length : e, t = s.slice(p, end);
      if (stack.length === 1 && t.trim()) err("Text outside the root element", p + t.search(/\S/));
      checkAmp(t, p);
      if (stack.length > 1) add({ type: "text", value: t });
      p = end;
    }
  }
  if (stack.length > 1) err(`<${stack[stack.length - 1].name}> isn't closed`);
  if (!root.children.some((c) => c.type === "el")) err("No root element found", 0);
  return root;
}

const attrStr = (el) => el.attrs.map(([k, v, q]) => ` ${k}=${q}${v}${q}`).join("");
const PRESERVE = (el) => el.attrs.some(([k, v]) => k === "xml:space" && v === "preserve");

export function serializeXML(tree, { indent = 2, minify = false, comments = true } = {}) {
  const I = minify ? "" : typeof indent === "string" ? indent : " ".repeat(indent);
  const out = [];
  const leaf = (c) => c.type === "text" ? (minify ? c.value.replace(/\s+/g, " ") : c.value.trim().replace(/\s*\n\s*/g, " ")) : c.type === "cdata" ? `<![CDATA[${c.value}]]>` : "";
  const walk = (n, d) => {
    const pad = I.repeat(d);
    if (n.type === "el") {
      // xml:space="preserve" and mixed content (text between child elements) are kept exactly as written,
      // so pretty-printing never changes the text.
      if (PRESERVE(n) || (!minify && n.children.some((c) => c.type === "el") && n.children.some((c) => c.type === "text" && c.value.trim()))) { out.push(pad + rawEl(n)); return; }
      const kids = n.children.filter((c) => !(c.type === "text" && !c.value.trim()) && (comments || c.type !== "comment"));
      if (!kids.length) out.push(`${pad}<${n.name}${attrStr(n)}/>`);
      else if (kids.every((c) => c.type === "text" || c.type === "cdata")) out.push(`${pad}<${n.name}${attrStr(n)}>${kids.map(leaf).join("")}</${n.name}>`);
      else { out.push(`${pad}<${n.name}${attrStr(n)}>`); kids.forEach((c) => walk(c, d + 1)); out.push(`${pad}</${n.name}>`); }
    } else if (n.type === "text") out.push(pad + leaf(n).trim());
    else if (n.type === "cdata") out.push(pad + leaf(n));
    else if (n.type === "comment") { if (comments) out.push(`${pad}<!--${n.value}-->`); }
    else if (n.type === "pi") out.push(`${pad}<?${n.value}?>`);
    else if (n.type === "doctype") out.push(`${pad}<!${n.value}>`);
  };
  tree.children.forEach((c) => { if (c.type !== "text") walk(c, 0); });
  return out.join(minify ? "" : "\n");
}
function rawEl(n) {
  if (n.type === "text") return n.value;
  if (n.type === "cdata") return `<![CDATA[${n.value}]]>`;
  if (n.type === "comment") return `<!--${n.value}-->`;
  if (n.type === "pi") return `<?${n.value}?>`;
  if (n.self && !n.children.length) return `<${n.name}${attrStr(n)}/>`;
  return `<${n.name}${attrStr(n)}>${n.children.map(rawEl).join("")}</${n.name}>`;
}
export const formatXML = (src, opts = {}) => serializeXML(parseXML(src), opts);
export const minifyXML = (src, opts = {}) => serializeXML(parseXML(src), { ...opts, minify: true });

// XML → JSON: attributes as "@name", text as "#text"; repeated children become arrays;
// an element with only text and no attributes becomes a plain string.
export function xmlToJSON(src) {
  const tree = typeof src === "string" ? parseXML(src) : src;
  const conv = (el) => {
    const o = {};
    for (const [k, v] of el.attrs) o["@" + k] = decodeEntities(v);
    let text = "";
    for (const c of el.children) {
      if (c.type === "text") text += decodeEntities(c.value);
      else if (c.type === "cdata") text += c.value;
      else if (c.type === "el") {
        const v = conv(c);
        if (Object.prototype.hasOwnProperty.call(o, c.name)) { if (!Array.isArray(o[c.name]) || !o[c.name].__multi) { o[c.name] = [o[c.name]]; Object.defineProperty(o[c.name], "__multi", { value: true }); } o[c.name].push(v); }
        else Object.defineProperty(o, c.name, { value: v, enumerable: true, writable: true, configurable: true });
      }
    }
    text = text.trim();
    const keys = Object.keys(o);
    if (!keys.length) return text === "" ? null : text;
    if (text) o["#text"] = text;
    return o;
  };
  const rootEl = tree.children.find((c) => c.type === "el");
  return { [rootEl.name]: conv(rootEl) };
}
