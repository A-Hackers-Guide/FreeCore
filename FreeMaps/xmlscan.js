// Linear-time helpers for reading GPX / KML text without DOMParser (pure, no
// DOM, so they run in node tests too). Imported files are untrusted:
//   - Element bodies are found with one forward scan. The old lazy regexes
//     (`<trk>([\s\S]*?)</trk>`) rescanned to the end of the file for every
//     unclosed tag, so a few thousand of them hung the app.
//   - Open tags may be at most 4,000 characters long, so a "<trk" with no ">"
//     costs nothing.
//   - Only the five XML entities, numeric references and CDATA are decoded.
//     A DTD is never read, so entity tricks ("billion laughs", external
//     entities) can't expand. Numeric references outside Unicode are dropped
//     (String.fromCodePoint used to throw on "&#99999999;").

export const XML_MAX_CHARS = 64 * 1024 * 1024; // bigger files are refused before parsing
const OPEN_MAX = 4000;

const reCache = new Map();
function tagRes(name) {
  let r = reCache.get(name);
  if (!r) {
    r = { open: `<(?:[\\w.-]+:)?${name}(?![\\w.:-])([^<>]{0,${OPEN_MAX}}?)(/?)>`, close: `</(?:[\\w.-]+:)?${name}\\s*>` };
    reCache.set(name, r);
  }
  return { open: new RegExp(r.open, "gi"), close: new RegExp(r.close, "gi") };
}

// Every <name ...>body</name> (or <name .../>) in text[from, to), in order:
// { attrs, body, start, end }. An element that is never closed ends the scan
// (everything after it would be inside it anyway). Same-name nesting is not
// supported (GPX/KML elements read here never nest in themselves).
export function* elements(text, name, from = 0, to = text.length) {
  const { open, close } = tagRes(name);
  open.lastIndex = from;
  let m;
  while ((m = open.exec(text)) && m.index < to) {
    const bodyStart = open.lastIndex;
    if (m[2] === "/") { yield { attrs: m[1], body: "", start: m.index, end: bodyStart }; continue; }
    close.lastIndex = bodyStart;
    const c = close.exec(text);
    if (!c || close.lastIndex > to) return;
    yield { attrs: m[1], body: text.slice(bodyStart, c.index), start: m.index, end: close.lastIndex };
    open.lastIndex = close.lastIndex;
  }
}
export const elementList = (text, name, from, to) => [...elements(text, name, from, to)];

// Text of the first <name> element (decoded, trimmed, capped), or "".
export function firstText(text, name, max = 2000) {
  for (const el of elements(text, name)) return xmlText(el.body, max);
  return "";
}

// A numeric attribute ("lat", "lon"), or NaN.
export function attrNum(attrs, a) {
  const m = new RegExp(`(?:^|\\s)${a}\\s*=\\s*["']\\s*([-+]?[\\d.eE+-]{1,40})\\s*["']`, "i").exec(attrs || "");
  return m ? +m[1] : NaN;
}

const ENT = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };
const codePoint = (n) => (Number.isInteger(n) && n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "");
// XML text content → plain string: CDATA unwrapped, entities decoded once
// ("&amp;lt;" stays "&lt;"), control characters removed, length capped.
export function xmlText(s, max = 2000) {
  return String(s ?? "").slice(0, max * 4)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(lt|gt|quot|apos|amp|#\d{1,8}|#x[0-9a-f]{1,7});/gi, (_, e) => {
      const k = e.toLowerCase();
      if (k in ENT) return ENT[k];
      return codePoint(k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10));
    })
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim().slice(0, max);
}
