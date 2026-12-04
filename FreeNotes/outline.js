// Outliner model (Logseq/Workflowy style) on top of plain Markdown lists, plus
// block ids/references. Pure (no DOM) so it's unit-tested.
//
//   "- a\n  - b\n- c"  ⇄  [{ depth: 0, text: "a" }, { depth: 1, text: "b" }, { depth: 0, text: "c" }]
//
// Lines that aren't list items become top-level items, so switching any note
// to outline mode never loses text (blank lines are dropped). A block can carry
// an id as a trailing " ^abc123"; ((abc123)) elsewhere references it.

const LIST = /^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/;

export function parseOutline(md) {
  const items = [];
  const lines = String(md || "").replace(/\r\n?/g, "\n").replace(/\t/g, "  ").split("\n");
  let inFence = false;
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    if (!line.trim() && !inFence) continue;
    const m = !inFence && LIST.exec(line);
    if (m) {
      const depth = Math.floor(m[1].length / 2);
      const prev = items.length ? items[items.length - 1].depth : -1;
      items.push({ depth: Math.max(0, Math.min(depth, prev + 1)), text: m[2] });
    } else if (items.length && (inFence || /^\s{2,}\S/.test(line) || /^\s*(```|~~~)/.test(line))) {
      // continuation line (indented text or code fence) belongs to the previous item
      items[items.length - 1].text += "\n" + line.replace(/^\s{0,2}/, "");
    } else items.push({ depth: 0, text: line.trim() });
  }
  return items;
}
export function serializeOutline(items) {
  return items.map((it) => {
    const pad = "  ".repeat(it.depth);
    const [first, ...rest] = String(it.text).split("\n");
    return pad + "- " + first + rest.map((l) => "\n" + pad + "  " + l).join("");
  }).join("\n");
}
// Index just past the last descendant of item i.
export function subtreeEnd(items, i) {
  let j = i + 1;
  while (j < items.length && items[j].depth > items[i].depth) j++;
  return j;
}
export const hasChildren = (items, i) => i + 1 < items.length && items[i + 1].depth > items[i].depth;

// Indent item i (and its children) under the previous sibling. Returns a new array.
export function indentItem(items, i) {
  if (i <= 0) return items;
  const prevDepth = items[i - 1].depth;
  if (items[i].depth > prevDepth) return items;
  const end = subtreeEnd(items, i);
  return items.map((it, k) => (k >= i && k < end ? { ...it, depth: it.depth + 1 } : it));
}
export function outdentItem(items, i) {
  if (!items[i] || items[i].depth === 0) return items;
  // Keeps its place; following siblings end up as its children (Logseq's default).
  const end = subtreeEnd(items, i);
  return items.map((it, k) => (k >= i && k < end ? { ...it, depth: it.depth - 1 } : it));
}
// Move item i (with its subtree) above the previous sibling / below the next one.
export function moveItem(items, i, dir) {
  const end = subtreeEnd(items, i);
  const block = items.slice(i, end);
  const d = items[i].depth;
  if (dir < 0) {
    let j = i - 1;
    while (j >= 0 && items[j].depth > d) j--;
    if (j < 0 || items[j].depth < d) return { items, index: i };
    return { items: [...items.slice(0, j), ...block, ...items.slice(j, i), ...items.slice(end)], index: j };
  }
  if (end >= items.length || items[end].depth < d) return { items, index: i };
  const nEnd = subtreeEnd(items, end);
  const next = items.slice(end, nEnd);
  return { items: [...items.slice(0, i), ...next, ...block, ...items.slice(nEnd)], index: i + next.length };
}
// Indices of item i's ancestors, outermost first (for zoom breadcrumbs).
export function ancestorsOf(items, i) {
  const out = [];
  let d = items[i] ? items[i].depth : 0;
  for (let k = i - 1; k >= 0 && d > 0; k--) if (items[k].depth < d) { out.unshift(k); d = items[k].depth; }
  return out;
}
// Zoomed into block z: the indices shown (its descendants), honouring collapsed blocks.
export function zoomedIndices(items, z, collapsed) {
  if (z == null || z < 0 || !items[z]) return visibleIndices(items, collapsed);
  const end = subtreeEnd(items, z);
  return visibleIndices(items, collapsed).filter((k) => k > z && k < end);
}
// Which items are hidden because an ancestor is collapsed (collapsed: Set of indices).
export function visibleIndices(items, collapsed) {
  const out = [];
  let hideBelow = Infinity;
  items.forEach((it, i) => {
    if (it.depth > hideBelow) return;
    hideBelow = Infinity;
    out.push(i);
    if (collapsed.has(i) && hasChildren(items, i)) hideBelow = it.depth;
  });
  return out;
}

/* ---------------------------------------------------------- block ids/refs */
export const BLOCK_ID = /\s\^([a-z0-9][a-z0-9-]{3,31})\s*$/i;
export const newBlockId = () => Math.random().toString(36).slice(2, 8);
export function blockIdOf(text) { const m = BLOCK_ID.exec(String(text).split("\n")[0]); return m ? m[1] : null; }
export function withBlockId(text, id = newBlockId()) {
  const t = String(text);
  const have = blockIdOf(t);
  if (have) return { text: t, id: have };
  const [first, ...rest] = t.split("\n");
  return { text: [first.replace(/\s+$/, "") + " ^" + id, ...rest].join("\n"), id };
}
// All blocks with ids in a Markdown body: [{ id, ln, text }] (text without the id marker or list prefix).
export function extractBlocks(body) {
  const out = [];
  String(body || "").split("\n").forEach((line, ln) => {
    const m = BLOCK_ID.exec(line);
    if (!m) return;
    const text = line.replace(BLOCK_ID, "").replace(/^\s*(?:[-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, "").replace(/^\s*#{1,6}\s+/, "").trim();
    out.push({ id: m[1], ln, text });
  });
  return out;
}
export const extractBlockRefs = (body) => [...new Set([...String(body || "").matchAll(/\(\(([a-z0-9][a-z0-9-]{3,31})\)\)/gi)].map((m) => m[1]))];

/* ------------------------------------------------------- unlinked mentions */
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Ranges of a body that must not be touched (code, links, wiki links, URLs).
function protectedRanges(body) {
  const r = [];
  for (const re of [/^ {0,3}(`{3,}|~{3,})[\s\S]*?^ {0,3}\1\s*$/gm, /`[^`\n]*`/g, /\[\[[^\]\n]*\]\]/g, /!?\[[^\]\n]*\]\([^)\n]*\)/g, /https?:\/\/\S+/g]) {
    for (const m of String(body).matchAll(re)) r.push([m.index, m.index + m[0].length]);
  }
  return r;
}
const mentionRe = (title) => new RegExp("(^|[^\\p{L}\\p{N}_])(" + reEsc(title) + ")(?![\\p{L}\\p{N}_])", "giu");
// Positions where `title` appears as plain text (not already a link).
export function plainMentions(body, title) {
  const t = String(title || "").trim();
  if (t.length < 3) return [];
  const prot = protectedRanges(body);
  const out = [];
  for (const m of String(body || "").matchAll(mentionRe(t))) {
    const s = m.index + m[1].length, e = s + m[2].length;
    if (!prot.some(([a, b]) => s < b && e > a)) out.push([s, e]);
  }
  return out;
}
// Wrap the first plain mention of `title` in [[ ]] (keeping the original casing via an alias when needed).
export function linkFirstMention(body, title) {
  const m = plainMentions(body, title)[0];
  if (!m) return body;
  const found = body.slice(m[0], m[1]);
  const link = found === title ? `[[${title}]]` : `[[${title}|${found}]]`;
  return body.slice(0, m[0]) + link + body.slice(m[1]);
}

/* ------------------------------------------------------ block reordering */
// Move the block starting at line `from` before the block starting at `to` (-1 = end).
// starts: start lines of all top-level blocks, ascending.
export function moveBlockLines(src, from, to, starts) {
  const lines = src.split("\n");
  const s = [...starts].sort((a, b) => a - b);
  const k = s.indexOf(from);
  if (k < 0) return src;
  let end = k + 1 < s.length ? s[k + 1] : lines.length;
  // keep trailing blank lines with the gap, not the block
  let blockEnd = end;
  while (blockEnd > from + 1 && !lines[blockEnd - 1].trim()) blockEnd--;
  const block = lines.slice(from, blockEnd);
  const rest = [...lines.slice(0, from), ...lines.slice(end)];
  const removed = end - from;
  let at = to < 0 ? rest.length : to > from ? to - removed : to;
  while (to < 0 && at > 0 && !rest[at - 1].trim()) at--;
  const ins = [...block, ""];
  if (at > 0 && rest[at - 1] && rest[at - 1].trim()) ins.unshift("");
  rest.splice(at, 0, ...ins);
  return rest.join("\n").replace(/\n{3,}/g, "\n\n");
}
