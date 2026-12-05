// Per-note derived text, cached (round 5 performance). Lists, search, smart
// folders and operator queries used to run stripMarkdown / taskStats /
// toLowerCase over every note on every redraw or keystroke; with 5,000 notes
// that was most of the typing and searching lag. Entries are keyed by the note
// object and checked against its body/title, so an edit (here or synced from
// another tab) refreshes them. Pure (tested in Node).
import { stripMarkdown, previewText, taskStats, guessTitle } from "./md.js";

const cache = new WeakMap();
const NO_TASKS = Object.freeze({ total: 0, done: 0 });

export function titleOf(n) {
  return (n.title && n.title.trim()) || (n.locked ? "Locked note" : guessTitle(n.body || "")) || "Untitled";
}
function entry(n) {
  let c = cache.get(n);
  const body = n.locked ? "" : n.body || "";
  if (c && c.body === body && c.rawTitle === n.title && c.tagsRef === n.tags) return c;
  c = { body, rawTitle: n.title, tagsRef: n.tags };
  cache.set(n, c);
  return c;
}
const lazy = (c, k, fn) => (c[k] !== undefined ? c[k] : (c[k] = fn()));

export const plainOf = (n) => { const c = entry(n); return lazy(c, "plain", () => stripMarkdown(c.body)); };
export const previewOf = (n) => { const c = entry(n); return lazy(c, "preview", () => previewText(c.body)); };
export const tasksOf = (n) => { const c = entry(n); return lazy(c, "tasks", () => (c.body ? taskStats(c.body) : NO_TASKS)); };
export const lowerBodyOf = (n) => { const c = entry(n); return lazy(c, "lower", () => c.body.toLowerCase()); };
export const lowerTitleOf = (n) => { const c = entry(n); return lazy(c, "ltitle", () => titleOf(n).toLowerCase()); };
export const tagListOf = (n) => { const c = entry(n); return lazy(c, "tags", () => (n.tags || []).map((t) => String(t).toLowerCase())); };

// Full-text score over title, tags and (unlocked) text; every word must match.
// Title hits beat tag hits beat body hits. 0 = no match.
export function searchScore(n, q) {
  const words = typeof q === "string" ? q.toLowerCase().split(/\s+/).filter(Boolean) : q;
  if (!words.length) return 1;
  const title = lowerTitleOf(n);
  let text = null, tags = null;
  let s = 0;
  for (const w of words) {
    const wt = w.replace(/^#/, "");
    if (title.includes(w)) { s += 10 + (title.startsWith(w) ? 5 : 0); continue; }
    tags = tags || tagListOf(n);
    if (w.startsWith("#") ? tags.includes(wt) : tags.some((t) => t.includes(wt))) { s += 6; continue; }
    text = text ?? lowerBodyOf(n);
    if (text.includes(w)) { s += 2; continue; }
    return 0;
  }
  return s;
}
// Score a whole list once: words are split a single time, not per note.
export function searchNotes(notes, q) {
  const words = String(q || "").toLowerCase().split(/\s+/).filter(Boolean);
  const out = [];
  for (const n of notes) { const s = searchScore(n, words); if (s > 0) out.push([n, s]); }
  return out.sort((a, b) => b[1] - a[1] || b[0].updated - a[0].updated).map((x) => x[0]);
}
