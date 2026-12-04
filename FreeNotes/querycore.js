// Live query blocks inside notes (like Obsidian Dataview / Logseq queries), pure.
//
//   ```query                      notes matching the search language (see search.js)
//   tag:work is:pinned -draft     plus  sort:updated|created|title  limit:N  view:list|table
//   ```
//   ```tasks                      tasks: due:today|tomorrow|overdue|week|none|7d|YYYY-MM-DD
//   due:week tag:home !high       before:/after: YYYY-MM-DD, done:yes|no|any, is:recurring,
//   ```                           tag:x / #x, list:x / @x, priority:high|medium|low|none (!high),
//                                 sort:due|priority|title|created, limit:N, other words = title text
import { addDays } from "./dates.js";

const OPT = /^(sort|limit|view|order):(.+)$/i;
// Whitespace-separated tokens, but quoted parts stay together:
//   list:"Home office"  @"Home office"  tag:"x y"  "exact words"
export const tokens = (text) => String(text || "").match(/[^\s"]*"[^"]*"?[^\s"]*|\S+/g) || [];
const unq = (s) => s.replace(/"/g, "");
// "Home office" ≈ home_office ≈ home-office (lists can't be typed with spaces otherwise)
export const normName = (s) => String(s || "").toLowerCase().replace(/[\s_-]+/g, " ").trim();
// Split options (sort/limit/view) from the rest of a query.
export function splitOptions(text) {
  const opts = { sort: "", limit: 0, view: "list", desc: true };
  const rest = [];
  for (const tok of tokens(text)) {
    const m = OPT.exec(tok);
    if (!m) { rest.push(tok); continue; }
    const k = m[1].toLowerCase(), v = m[2].toLowerCase();
    if (k === "sort") { opts.sort = v.replace(/^-/, ""); if (v.startsWith("-")) opts.desc = false; }
    else if (k === "order") opts.desc = v !== "asc";
    else if (k === "limit") opts.limit = Math.max(0, Math.min(500, parseInt(v, 10) || 0));
    else if (k === "view") opts.view = v;
  }
  return { opts, rest: rest.join(" ") };
}
const PRI = { high: 3, h: 3, "3": 3, medium: 2, med: 2, m: 2, "2": 2, low: 1, l: 1, "1": 1, none: 0, "0": 0 };
export function parseTaskQuery(text) {
  const { opts, rest } = splitOptions(String(text || "").replace(/\n/g, " "));
  const q = { due: null, before: null, after: null, done: "no", tags: [], lists: [], priority: null, recurring: null, words: [], ...opts };
  for (const raw of tokens(rest)) {
    let m;
    const tok = unq(raw), t = tok.toLowerCase();
    if ((m = /^due:(.+)$/.exec(t))) q.due = m[1];
    else if ((m = /^before:(\d{4}-\d{2}-\d{2})$/.exec(t))) q.before = m[1];
    else if ((m = /^after:(\d{4}-\d{2}-\d{2})$/.exec(t))) q.after = m[1];
    else if ((m = /^done:(.+)$/.exec(t))) q.done = /^(yes|true|1)$/.test(m[1]) ? "yes" : /^(any|all)$/.test(m[1]) ? "any" : "no";
    else if (t === "is:done" || t === "is:completed") q.done = "yes";
    else if (t === "is:open") q.done = "no";
    else if (t === "is:overdue") q.due = "overdue";
    else if (t === "is:recurring" || t === "is:repeating") q.recurring = true;
    else if ((m = /^(?:tag:|#)(.+)$/.exec(tok))) q.tags.push(m[1].toLowerCase());
    else if ((m = /^(?:list:|@)(.+)$/.exec(tok))) q.lists.push(normName(m[1]));
    else if ((m = /^(?:priority:|p:|!)(\w+)$/.exec(t)) && m[1] in PRI) q.priority = PRI[m[1]];
    else q.words.push(t);
  }
  return q;
}
export function matchTask(t, q, today) {
  if (t.trashed) return false;
  if (q.done === "no" && t.done) return false;
  if (q.done === "yes" && !t.done) return false;
  if (q.recurring && !t.recur) return false;
  if (q.priority != null && (q.priority === 0 ? (t.priority || 0) !== 0 : (t.priority || 0) < q.priority)) return false;
  for (const tag of q.tags) if (!(t.tags || []).some((x) => x === tag || x.startsWith(tag + "/"))) return false;
  if (q.lists.length && !q.lists.includes(normName(t.list || "Inbox"))) return false;
  for (const w of q.words) if (!String(t.title || "").toLowerCase().includes(w) && !String(t.notes || "").toLowerCase().includes(w)) return false;
  if (q.before && !(t.due && t.due < q.before)) return false;
  if (q.after && !(t.due && t.due > q.after)) return false;
  const d = q.due;
  if (d) {
    const due = t.due;
    if (d === "none") { if (due) return false; }
    else if (!due) return false;
    else if (d === "today") { if (due !== today) return false; }
    else if (d === "tomorrow") { if (due !== addDays(today, 1)) return false; }
    else if (d === "overdue") { if (!(due < today) || t.done) return false; }
    else if (d === "week") { if (due > addDays(today, 6)) return false; }
    else if (/^\d+d$/.test(d)) { if (due > addDays(today, parseInt(d, 10))) return false; }
    else if (/^\d{4}-\d{2}-\d{2}$/.test(d)) { if (due !== d) return false; }
    else if (d === "any") { /* has a date */ }
  }
  return true;
}
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export function sortTasks(list, sort) {
  const by = {
    due: (a, b) => cmp(a.due || "9999", b.due || "9999") || cmp(a.time || "99", b.time || "99") || (b.priority || 0) - (a.priority || 0),
    priority: (a, b) => (b.priority || 0) - (a.priority || 0) || cmp(a.due || "9999", b.due || "9999"),
    title: (a, b) => String(a.title).localeCompare(String(b.title)),
    created: (a, b) => (b.created || 0) - (a.created || 0),
  }[sort || "due"] || ((a, b) => 0);
  return list.slice().sort(by);
}
export function runTaskQuery(tasks, text, today) {
  const q = parseTaskQuery(text);
  const list = sortTasks(tasks.filter((t) => matchTask(t, q, today)), q.sort);
  return { q, list: q.limit ? list.slice(0, q.limit) : list, total: list.length };
}
// Embeds: a line that is only ![[Note title]] (or ![[Note#Heading]]).
export const EMBED_RE = /^\s*!\[\[([^\]|#]+)(?:#([^\]|]+))?(?:\|[^\]]*)?\]\]\s*$/;
// Text of one section (heading → next heading of the same or higher level).
export function sectionOf(body, heading) {
  const lines = String(body || "").split("\n");
  const want = String(heading || "").trim().toLowerCase();
  let start = -1, level = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(lines[i]);
    if (!m) continue;
    if (start < 0 && m[2].trim().toLowerCase() === want) { start = i; level = m[1].length; continue; }
    if (start >= 0 && m[1].length <= level) return lines.slice(start, i).join("\n");
  }
  return start >= 0 ? lines.slice(start).join("\n") : null;
}
