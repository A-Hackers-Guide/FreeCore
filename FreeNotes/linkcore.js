// Round 6: smarter [[wiki link]] autocomplete and backlink context snippets.
// Pure (tested in Node).
//
// wikiQuery(lineBeforeCaret) → null | { kind: "note", q } | { kind: "heading", note, q }
// rankTitles(q, titles, { recent }) → titles, best first (prefix > word start >
//   substring > letters in order), recently edited notes win ties.
// headingTargets(body) → heading texts usable after "[[Note#".
// backlinkContexts(body, title) → [{ ln, text }] lines that link to `title`.
import { stripMarkdown } from "./md.js";

// What the user is typing inside an unfinished "[[" on this line.
export function wikiQuery(before) {
  const s = String(before || "");
  const open = s.lastIndexOf("[[");
  if (open < 0) return null;
  const inside = s.slice(open + 2);
  if (inside.includes("]]") || inside.includes("|")) return null;
  const hash = inside.indexOf("#");
  if (hash >= 0) return { kind: "heading", note: inside.slice(0, hash).trim(), q: inside.slice(hash + 1) };
  return { kind: "note", q: inside };
}

// 0 = no match; higher is better.
export function matchScore(q, title) {
  const t = String(title || "").toLowerCase();
  const s = String(q || "").toLowerCase().trim();
  if (!s) return 1;
  if (t === s) return 1000;
  if (t.startsWith(s)) return 800 - Math.min(t.length, 200);
  const words = t.split(/[\s\-_/.:]+/);
  if (words.some((w) => w.startsWith(s))) return 600 - Math.min(t.length, 200);
  const at = t.indexOf(s);
  if (at >= 0) return 400 - at;
  // every typed word appears somewhere ("meet notes" → "Notes from the meeting")
  const parts = s.split(/\s+/).filter(Boolean);
  if (parts.length > 1 && parts.every((p) => t.includes(p))) return 300;
  // letters in order ("mtg" → "meeting"), tighter is better
  let i = 0, gaps = 0, last = -1;
  for (const c of s) {
    if (c === " ") continue;
    const k = t.indexOf(c, i);
    if (k < 0) return 0;
    if (last >= 0) gaps += k - last - 1;
    last = k; i = k + 1;
  }
  return Math.max(1, 200 - gaps * 4);
}

export function rankTitles(q, titles, { recent = null, limit = 8 } = {}) {
  const out = [];
  for (const t of titles) {
    const sc = matchScore(q, t);
    if (sc > 0) out.push([t, sc + (recent ? recent(t) : 0)]);
  }
  return out.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map((x) => x[0]);
}

// Headings of a note (outside code fences), plain text, no duplicates.
export function headingTargets(body) {
  const out = [];
  let fence = false;
  for (const l of String(body || "").split("\n")) {
    if (/^ {0,3}(```|~~~)/.test(l)) { fence = !fence; continue; }
    if (fence) continue;
    const m = /^ {0,3}#{1,6}\s+(.*?)\s*#*$/.exec(l);
    if (m) { const t = stripMarkdown(m[1]).trim(); if (t && !out.includes(t)) out.push(t); }
  }
  return out;
}

const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Lines of `body` that link to `title` ([[Title]], [[Title|alias]], [[Title#h]]),
// as short plain-text snippets centred on the link.
export function backlinkContexts(body, title, { max = 3, width = 160 } = {}) {
  const re = new RegExp("\\[\\[\\s*" + escRe(String(title).trim()) + "\\s*(?:[#|][^\\]]*)?\\]\\]", "i");
  const out = [];
  let fence = false;
  const lines = String(body || "").split("\n");
  for (let ln = 0; ln < lines.length && out.length < max; ln++) {
    const l = lines[ln];
    if (/^ {0,3}(```|~~~)/.test(l)) { fence = !fence; continue; }
    if (fence || !re.test(l)) continue;
    // [[Title]] → Title so the snippet reads naturally
    let text = stripMarkdown(l.replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, "")).replace(/\s+/g, " ").trim();
    if (!text) continue;
    if (text.length > width) {
      const at = Math.max(0, text.toLowerCase().indexOf(String(title).toLowerCase()));
      const from = Math.max(0, Math.min(at - Math.floor(width / 3), text.length - width));
      text = (from > 0 ? "…" : "") + text.slice(from, from + width).trim() + (from + width < text.length ? "…" : "");
    }
    out.push({ ln, text });
  }
  return out;
}
