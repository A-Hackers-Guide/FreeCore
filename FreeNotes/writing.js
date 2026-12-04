// Writing tools, pure: readability (Flesch reading ease + grade), find &
// replace (plain / whole word / regex), word-goal progress, and standalone
// HTML / Word-compatible (.doc) documents for export.
import { stripMarkdown, render, escapeHtml } from "./md.js";

export function syllables(word) {
  let w = String(word).toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const m = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, m ? m.length : 1);
}
// → { words, sentences, syllables, ease (0-100, higher = easier), grade, label, avgSentence, longSentences: [text] }
export function readability(md) {
  const text = stripMarkdown(md).replace(/\s+/g, " ").trim();
  const sentences = text.split(/(?<=[.!?…])\s+(?=[A-Z0-9"'“(])|\n+/).map((s) => s.trim()).filter((s) => /[\p{L}]/u.test(s));
  const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  if (!words.length) return { words: 0, sentences: 0, syllables: 0, ease: null, grade: null, label: "—", avgSentence: 0, longSentences: [] };
  const syl = words.reduce((a, w) => a + syllables(w), 0);
  const S = Math.max(1, sentences.length), W = words.length;
  const ease = Math.max(0, Math.min(100, 206.835 - 1.015 * (W / S) - 84.6 * (syl / W)));
  const grade = Math.max(0, 0.39 * (W / S) + 11.8 * (syl / W) - 15.59);
  const label = ease >= 90 ? "Very easy" : ease >= 70 ? "Easy" : ease >= 60 ? "Plain English" : ease >= 50 ? "Fairly difficult" : ease >= 30 ? "Difficult" : "Very difficult";
  const longSentences = sentences.filter((s) => s.split(/\s+/).length > 30).slice(0, 5);
  return { words: W, sentences: S, syllables: syl, ease: Math.round(ease), grade: Math.round(grade * 10) / 10, label, avgSentence: Math.round((W / S) * 10) / 10, longSentences };
}

/* ---------------------------------------------------------- find/replace */
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Build the RegExp for a search; throws SyntaxError for a bad regex.
export function searchRegex(query, { regex = false, caseSensitive = false, wholeWord = false } = {}) {
  if (!query) return null;
  let src = regex ? query : reEsc(query);
  if (wholeWord) src = "(?<![\\p{L}\\p{N}_])(?:" + src + ")(?![\\p{L}\\p{N}_])";
  return new RegExp(src, "g" + (caseSensitive ? "" : "i") + "u" + "m");
}
export function findMatches(text, query, opts) {
  const re = searchRegex(query, opts);
  if (!re) return [];
  const out = [];
  let m;
  while ((m = re.exec(text)) && out.length < 10000) {
    if (m[0] === "") { re.lastIndex++; continue; }
    out.push({ start: m.index, end: m.index + m[0].length, groups: m.slice(1) });
  }
  return out;
}
// Replacement text for one match: $1.. / $& in regex mode, literal otherwise.
export function expandReplacement(rep, match, text, regex) {
  if (!regex) return rep;
  return rep.replace(/\$(\$|&|\d{1,2})/g, (_, k) => (k === "$" ? "$" : k === "&" ? text.slice(match.start, match.end) : match.groups[+k - 1] ?? ""));
}
export function replaceAllText(text, query, rep, opts = {}) {
  const ms = findMatches(text, query, opts);
  let out = "", last = 0;
  for (const m of ms) { out += text.slice(last, m.start) + expandReplacement(rep, m, text, opts.regex); last = m.end; }
  return { text: out + text.slice(last), count: ms.length };
}

export function goalProgress(words, goal) {
  if (!goal || goal <= 0) return null;
  return { pct: Math.min(100, Math.round((words / goal) * 100)), left: Math.max(0, goal - words), done: words >= goal };
}

/* ------------------------------------------------------------- documents */
const DOC_CSS = `body{font:16px/1.6 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;color:#1b1d22}
h1,h2,h3{line-height:1.25}code{font-family:Consolas,Menlo,monospace;background:#f2f2f4;padding:1px 4px;border-radius:4px}
pre{background:#f6f6f8;border:1px solid #e3e3e8;border-radius:8px;padding:10px;overflow:auto}pre code{background:none}
blockquote{border-left:4px solid #e08a00;margin:0 0 1em;padding:.2em 1em;color:#555}table{border-collapse:collapse}th,td{border:1px solid #ccc;padding:4px 8px}
.callout{border-left:4px solid #e08a00;background:#fff6e6;padding:8px 12px;border-radius:6px;margin:0 0 1em}.callout-title{font-weight:700}
.task-box input{margin-right:6px}ul.tasks{list-style:none;padding-left:.2em}.code-copy{display:none}.tag{color:#b36b00}
img{max-width:100%}mark{background:#ffe066}.math-display{display:block;text-align:center;margin:1em 0}.mfrac{display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center}.mfrac .mden{border-top:1px solid}
.hl-k{color:#8e44ad}.hl-s{color:#1f7a3a}.hl-c{color:#888;font-style:italic}.hl-n,.hl-l{color:#b35900}.hl-f{color:#2f6fed}`;
export function htmlDocument(title, md, { word = false, resolveWiki } = {}) {
  const body = render(md, { readOnly: true, resolveWiki }).html.replace(/<button[^>]*class="code-copy"[^>]*>.*?<\/button>/g, "");
  const head = word ? `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">` : `<!doctype html><html lang="en">`;
  return `${head}<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>${DOC_CSS}</style></head><body><h1>${escapeHtml(title)}</h1>\n${body}\n</body></html>`;
}

/* ------------------------------------------- daily writing goal (round 7) */
// Words added today across all notes: each save adds what the note grew by
// (deleting text never takes away from today's count). log = { d, n }.
export function addDailyWords(log, today, delta) {
  const cur = log && log.d === today ? log : { d: today, n: 0 };
  return delta > 0 ? { d: today, n: cur.n + Math.round(delta) } : cur;
}
// → null (no goal) or { n, goal, pct, done }
export function dailyProgress(log, today, goal) {
  if (!goal || goal <= 0) return null;
  const n = log && log.d === today ? log.n : 0;
  return { n, goal, pct: Math.min(100, Math.round((n / goal) * 100)), done: n >= goal };
}
