// Search query language (also used by smart folders) and the duplicates
// finder. Pure.
//
//   "budget tag:work folder:Projects is:pinned has:tasks -draft "exact phrase" after:2026-01-01"
//
// Operators: tag: / #tag, folder:, color:, is:pinned|archived|locked|journal|untagged,
// has:tasks|open|done|attachment|links|image, before:/after:/updated:/created: (YYYY-MM-DD,
// "today", "7d"), title:word, -word (exclude), "quoted phrase".

export function parseQuery(q) {
  const out = { words: [], phrases: [], not: [], tags: [], notTags: [], folder: null, color: null, is: [], has: [], title: [], after: null, before: null, field: "updated" };
  const re = /(-?)(?:(\w+):)?(?:"([^"]*)"|(\S+))/g;
  let m;
  while ((m = re.exec(String(q || "")))) {
    const neg = m[1] === "-", key = (m[2] || "").toLowerCase(), val = m[3] ?? m[4] ?? "";
    if (!val && !key) continue;
    if (!key) {
      if (m[3] != null) (neg ? out.not : out.phrases).push(val.toLowerCase());
      else if (val.startsWith("#") && val.length > 1) (neg ? out.notTags : out.tags).push(val.slice(1).toLowerCase());
      else (neg ? out.not : out.words).push(val.toLowerCase());
      continue;
    }
    switch (key) {
      case "tag": (neg ? out.notTags : out.tags).push(val.replace(/^#/, "").toLowerCase()); break;
      case "folder": out.folder = val; break;
      case "color": case "colour": out.color = val.toLowerCase(); break;
      case "is": out.is.push((neg ? "!" : "") + val.toLowerCase()); break;
      case "has": out.has.push((neg ? "!" : "") + val.toLowerCase()); break;
      case "title": out.title.push(val.toLowerCase()); break;
      case "after": case "since": out.after = val; break;
      case "before": case "until": out.before = val; break;
      case "created": out.field = "created"; out.after = val; break;
      case "updated": out.after = val; break;
      default: (neg ? out.not : out.words).push((key + ":" + val).toLowerCase());
    }
  }
  return out;
}
export const hasOperators = (p) => !!(p.phrases.length || p.not.length || p.notTags.length || p.folder || p.color || p.is.length || p.has.length || p.title.length || p.after || p.before);

// "2026-01-31" | "today" | "yesterday" | "7d" | "2w" | "3m" → timestamp at local midnight
export function resolveDate(s, now = new Date()) {
  if (!s) return null;
  const t = String(s).toLowerCase();
  const mid = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  if (t === "today") return mid(now);
  if (t === "yesterday") return mid(now) - 86400000;
  let m = /^(\d+)([dwmy])$/.exec(t);
  if (m) { const n = +m[1], d = new Date(now); if (m[2] === "d") d.setDate(d.getDate() - n); else if (m[2] === "w") d.setDate(d.getDate() - 7 * n); else if (m[2] === "m") d.setMonth(d.getMonth() - n); else d.setFullYear(d.getFullYear() - n); return mid(d); }
  m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/.exec(t);
  if (m) return new Date(+m[1], +m[2] - 1, +(m[3] || 1)).getTime();
  return null;
}

// note: { title, body, tags, folder, color, pinned, archived, locked, daily, atts, links, created, updated }
// helpers: { title(n), text(n) (plain, lowercase ok), tasks(n) → { total, done } }
export function matchQuery(n, p, { title, text, tasks }, now = new Date()) {
  const ti = title(n).toLowerCase();
  const body = n.locked ? "" : text(n).toLowerCase();
  const tags = n.tags || [];
  const hay = ti + "\n" + body + "\n" + tags.map((t) => "#" + t).join(" ");
  for (const w of p.words) if (!hay.includes(w)) return false;
  for (const w of p.phrases) if (!hay.includes(w)) return false;
  for (const w of p.not) if (hay.includes(w)) return false;
  for (const w of p.title) if (!ti.includes(w)) return false;
  const tagHit = (t) => tags.some((x) => x === t || x.startsWith(t + "/"));
  for (const t of p.tags) if (!tagHit(t)) return false;
  for (const t of p.notTags) if (tagHit(t)) return false;
  if (p.folder) { const f = p.folder.toLowerCase(), nf = (n.folder || "").toLowerCase(); if (!(nf === f || nf.startsWith(f + "/"))) return false; }
  if (p.color && (n.color || "") !== p.color) return false;
  for (const raw of p.is) {
    const neg = raw.startsWith("!"), k = raw.replace(/^!/, "");
    const v = { pinned: !!n.pinned, archived: !!n.archived, locked: !!n.locked, journal: !!n.daily, daily: !!n.daily, untagged: !tags.length, trashed: !!n.trashed }[k];
    if (v === undefined) continue;
    if (v === neg) return false;
  }
  for (const raw of p.has) {
    const neg = raw.startsWith("!"), k = raw.replace(/^!/, "");
    let v;
    if (k === "tasks" || k === "todo" || k === "checklist") v = tasks(n).total > 0;
    else if (k === "open") { const s = tasks(n); v = s.total > s.done; }
    else if (k === "done") { const s = tasks(n); v = s.total > 0 && s.total === s.done; }
    else if (k === "attachment" || k === "attachments" || k === "image" || k === "file") v = (n.atts || []).length > 0;
    else if (k === "links" || k === "link") v = (n.links || []).length > 0;
    else continue;
    if (v === neg) return false;
  }
  const field = n[p.field] || n.updated || 0;
  const a = resolveDate(p.after, now), b = resolveDate(p.before, now);
  if (a != null && field < a) return false;
  if (b != null && field >= b) return false;
  return true;
}

/* ------------------------------------------------------------- duplicates */
const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
function shingles(text, k = 3) {
  const w = norm(text).split(" ").filter(Boolean);
  const s = new Set();
  if (w.length < k) { if (w.length) s.add(w.join(" ")); return s; }
  for (let i = 0; i + k <= w.length; i++) s.add(w.slice(i, i + k).join(" "));
  return s;
}
export function similarity(a, b) {
  const A = shingles(a), B = shingles(b);
  if (!A.size && !B.size) return 1;
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}
// items: [{ id, title, text }] → groups (arrays of ids, 2+) that look like duplicates.
export function findDuplicates(items, { threshold = 0.8 } = {}) {
  const n = items.length;
  const parent = items.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const union = (a, b) => { parent[find(a)] = find(b); };
  const titles = items.map((x) => norm(x.title));
  const sh = items.map((x) => shingles(x.text));
  const byTitle = new Map();
  items.forEach((x, i) => { const t = titles[i]; if (!t || t === "untitled") return; if (byTitle.has(t)) union(i, byTitle.get(t)); else byTitle.set(t, i); });
  // body similarity (skip very short bodies and keep it bounded)
  const cand = items.map((x, i) => i).filter((i) => sh[i].size >= 3).slice(0, 1500);
  for (let a = 0; a < cand.length; a++) for (let b = a + 1; b < cand.length; b++) {
    const i = cand[a], j = cand[b], A = sh[i], B = sh[j];
    const small = Math.min(A.size, B.size), big = Math.max(A.size, B.size);
    if (small / big < threshold) continue;
    let inter = 0;
    for (const x of A) if (B.has(x)) inter++;
    if (inter / (A.size + B.size - inter) >= threshold) union(i, j);
  }
  const groups = new Map();
  for (let i = 0; i < n; i++) { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(items[i].id); }
  return [...groups.values()].filter((g) => g.length > 1);
}
