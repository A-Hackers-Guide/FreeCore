// FreeBooks scanning: from OCR lines to clean book text. No DOM; tested in Node.
//
// A page is { lines: [{ text, bbox: {x0,y0,x1,y1}, conf, block, para, height, xheight?, stroke?, words? }], width, height }
// (core/ocr.js output, plus `stroke` = stroke width measured on the page picture).
//
//   orderLines(lines, width)        reading order, two-column pages read left column then right
//   analyzePages(pages)             -> per page: { text, removed: [lines dropped as running heads/page numbers] }
//                                      text: paragraphs split by blank lines, headings as "# ", "## ", "### "
//   joinHyphen(left, right, vocab)  "environ-" + "ment" -> "environment"; "self-" + "aware" stays hyphenated
//   assemble(pageTexts, { title })  -> chapters [{ title, html, text }] for the library
//   lowConfidence(text, lines, min) -> [[start, end]] ranges of words the OCR wasn't sure about
//   charAccuracy(expected, actual)  -> 0..1 (1 - edit distance / length), whitespace-insensitive

const median = (xs) => { if (!xs.length) return 0; const s = xs.slice().sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const lineH = (l) => l.height || (l.bbox.y1 - l.bbox.y0);

/* ------------------------------------------------------------- junk */

// Page edges, rules and gutters come out of OCR as "|", "||", "_" or lone marks.
const JUNK_WORD = /^[|¦‖‚„_~^`´¨•·:;'"=+*<>\/\[\]{}()-]+$/;
export function dropJunk(lines) {
  const out = [];
  for (const l of lines) {
    const words = (l.words && l.words.length ? l.words : l.text.split(/\s+/).map((t) => ({ text: t }))).filter((w) => w.text && !(JUNK_WORD.test(w.text) && /[|¦‖_]/.test(w.text)));
    const text = words.map((w) => w.text).join(" ").trim();
    if (!/[\p{L}\p{N}]/u.test(text)) continue;
    out.push(words.length === (l.words || []).length ? l : { ...l, text, words });
  }
  return out;
}

/* ------------------------------------------------------- reading order */

// Finds a vertical gutter between two text columns: an x band in the middle of
// the page that no narrow line crosses, with enough lines on each side.
export function findGutter(lines, width) {
  if (lines.length < 6 || !width) return null;
  const real = (l) => (l.text.match(/[\p{L}\p{N}]{2,}/gu) || []).length >= 2;
  const narrow = lines.filter((l) => l.bbox.x1 - l.bbox.x0 < width * 0.62 && real(l));
  if (narrow.length < 6) return null;
  const step = Math.max(1, Math.round(width / 200));
  const bins = Math.ceil(width / step);
  const cover = new Uint16Array(bins);
  for (const l of narrow) for (let b = Math.floor(l.bbox.x0 / step); b < Math.min(bins, Math.ceil(l.bbox.x1 / step)); b++) cover[b]++;
  let best = null;
  for (let b = Math.floor(bins * 0.28); b < Math.ceil(bins * 0.72); b++) {
    if (cover[b]) continue;
    let e = b; while (e + 1 < bins && !cover[e + 1]) e++;
    const g = ((b + e + 1) / 2) * step;
    const left = narrow.filter((l) => l.bbox.x1 <= g).length, right = narrow.filter((l) => l.bbox.x0 >= g).length;
    // On a one-column page most lines run straight across any "gap" between short lines.
    const across = lines.filter((l) => real(l) && l.bbox.x0 < g && l.bbox.x1 > g).length;
    if (left >= 3 && right >= 3 && across <= Math.max(2, (left + right) * 0.25) && (!best || Math.min(left, right) > best.score)) best = { x: g, score: Math.min(left, right) };
    b = e;
  }
  return best ? best.x : null;
}

export function orderLines(lines, width) {
  const ls = lines.slice();
  const g = findGutter(ls, width);
  if (g == null) {
    // One column: Tesseract's own order, unless its blocks run out of vertical order
    // (then sort by position, top to bottom).
    const byY = ls.slice().sort((a, b) => a.bbox.y0 - b.bbox.y0 || a.bbox.x0 - b.bbox.x0);
    let backwards = 0;
    for (let i = 1; i < ls.length; i++) if (ls[i].bbox.y1 < ls[i - 1].bbox.y0 - lineH(ls[i - 1]) * 2 && ls[i].bbox.x0 < ls[i - 1].bbox.x1) backwards++;
    return (backwards ? byY : ls).map((l) => ({ ...l, col: 0 }));
  }
  const span = [], left = [], right = [];
  for (const l of ls) (l.bbox.x1 <= g ? left : l.bbox.x0 >= g ? right : span).push(l);
  span.sort((a, b) => a.bbox.y0 - b.bbox.y0);
  const out = [];
  const cuts = [-Infinity, ...span.map((s) => s.bbox.y0), Infinity];
  for (let i = 0; i < cuts.length - 1; i++) {
    if (i > 0) out.push({ ...span[i - 1], col: 0 });
    const inBand = (l) => { const c = (l.bbox.y0 + l.bbox.y1) / 2; return c >= cuts[i] && c < cuts[i + 1]; };
    for (const l of left.filter(inBand).sort((a, b) => a.bbox.y0 - b.bbox.y0)) out.push({ ...l, col: 1 });
    for (const l of right.filter(inBand).sort((a, b) => a.bbox.y0 - b.bbox.y0)) out.push({ ...l, col: 2 });
  }
  return out;
}

/* ------------------------------------------- running heads, page numbers */

export const PAGE_NUMBER = /^\s*(?:page\s+|p\.\s*)?(?:[-–—(\[]\s*)?(?:\d{1,4}|[ivxlcdm]{1,7})(?:\s*[-–—)\]])?\s*$/i;
// Running heads repeat with only the page number changing: compare a normal form.
export const headNorm = (s) => String(s).toLowerCase().replace(/\b[ivxlcdm]{1,7}\b/g, "#").replace(/\d+/g, "#").replace(/[^a-z#À-ɏ]+/g, "");
function lev(a, b, cap = Infinity) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Uint32Array(b.length + 1), cur = new Uint32Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca === b.charCodeAt(j - 1) ? 0 : 1));
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > cap) return rowMin;
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}
const similar = (a, b) => a === b || (Math.min(a.length, b.length) >= 6 && lev(a, b, Math.ceil(Math.max(a.length, b.length) * 0.2)) <= Math.max(a.length, b.length) * 0.18);

// Lines near the top or bottom edge of a page (at most two at each end).
function edgeLines(page) {
  const H = page.height || Math.max(1, ...page.lines.map((l) => l.bbox.y1));
  const byY = page.lines.slice().sort((a, b) => a.bbox.y0 - b.bbox.y0);
  const short = (l) => (l.text.match(/\S+/g) || []).length <= 14;
  const top = byY.slice(0, 2).filter((l) => l.bbox.y1 < H * 0.11 && short(l));
  const bottom = byY.slice(-2).filter((l) => l.bbox.y0 > H * 0.89 && short(l) && !top.includes(l));
  return { top, bottom };
}
function runningHeads(pages) {
  const cands = pages.map((p) => { const e = edgeLines(p); return [...e.top.map((l) => ({ l, top: true })), ...e.bottom.map((l) => ({ l, top: false }))].map((c) => ({ ...c, n: headNorm(c.l.text) })).filter((c) => c.n.replace(/#/g, "").length >= 3); });
  const drop = new Set();
  if (pages.length < 2) return drop;
  const need = pages.length <= 4 ? 2 : Math.max(2, Math.ceil(pages.length * 0.2));
  for (let i = 0; i < cands.length; i++) {
    for (const c of cands[i]) {
      let hits = 1;
      for (let j = 0; j < cands.length && hits < need; j++) if (j !== i && cands[j].some((d) => d.top === c.top && similar(c.n, d.n))) hits++;
      if (hits >= need) drop.add(c.l);
    }
  }
  return drop;
}

/* ------------------------------------------------------------ headings */

const NUMWORD = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty";
export const CHAPTER_RE = new RegExp(`^(chapter|unit|part|lesson|module|topic|book|section)\\s+(\\d{1,3}|[ivxlcdm]{1,7}|${NUMWORD})\\b`, "i");
export const SUBSECTION_RE = /^(\d{1,3})\.(\d{1,3})((?:\.\d{1,3})*)\.?\s+\S/;
const SECTION_WORDS = /^(introduction|summary|review|exercises|questions|key (terms|words|points|ideas|concepts)|glossary|index|contents|preface|appendix|conclusion|objectives|learning (objectives|outcomes)|practice( problems)?|activity|activities|further reading|references|bibliography)\b/i;

// 0 = body text, 1 = chapter, 2 = section, 3 = subsection.
export function headingLevel(line, stats, { alone = true } = {}) {
  const t = line.text.trim();
  if (!t || t.length > 100) return 0;
  const words = t.split(/\s+/).length;
  if (words > 14) return 0;
  const ratio = stats.bodyHeight ? lineH(line) / stats.bodyHeight : 1;
  const bold = stats.bodyStroke && line.stroke ? line.stroke / stats.bodyStroke : 1;
  const endsLikeText = /[.,;]$/.test(t) && !/\b(etc|no|vol|fig)\.$/i.test(t);
  if (CHAPTER_RE.test(t) && words <= 12 && !endsLikeText) return 1;
  const sub = SUBSECTION_RE.exec(t);
  if (sub && words <= 12 && !endsLikeText && /[A-Za-z]/.test(t.slice(sub[1].length + sub[2].length + 1))) return sub[3] ? 3 : 2;
  if (endsLikeText) return 0;
  if (ratio >= 1.75 && words <= 12) return 1;
  if (ratio >= 1.3 && words <= 12) return 2;
  const letters = t.replace(/[^A-Za-z]/g, "");
  const caps = letters.length >= 4 && letters === letters.toUpperCase();
  if (alone && (caps || bold >= 1.3) && words <= 10 && ratio >= 0.9) return 3;
  if (alone && SECTION_WORDS.test(t) && words <= 5 && (ratio >= 1.1 || bold >= 1.15)) return 3;
  return 0;
}

/* ---------------------------------------------------------- hyphenation */

// Hyphenated compounds that stay hyphenated when split at the line end.
const KEEP = new Set(["self", "well", "ex", "all", "half", "cross", "long", "short", "high", "low", "full", "non", "anti", "co", "post", "pre", "multi",
  "semi", "mid", "two", "three", "four", "first", "second", "third", "one", "so", "quasi", "x", "t", "e", "u", "up", "off", "on", "great", "step", "vice"]);
const HY = /([\p{L}\p{M}]+)[-­‐‑¬]$/u;
export function joinHyphen(left, right, vocab = null) {
  const m = HY.exec(left);
  const first = /^([\p{Ll}][\p{L}\p{M}'’]*)/u.exec(right);
  if (!m || !first) return null;
  const a = m[1], b = first[1].replace(/['’].*$/, "");
  const joined = (a + b).toLowerCase(), hy = (a + "-" + b).toLowerCase();
  let keep;
  if (vocab && vocab.has(joined) && !vocab.has(hy)) keep = false;
  else if (vocab && vocab.has(hy) && !vocab.has(joined)) keep = true;
  else keep = KEEP.has(a.toLowerCase()) || /\d/.test(b);
  const base = left.slice(0, left.length - 1);
  return keep ? base + "-" + right : base + right;
}
// Words seen whole (and hyphenated) in the middle of lines: decides hard cases.
export function vocabulary(texts) {
  const v = new Set();
  for (const t of texts) for (const w of String(t).toLowerCase().match(/[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*/gu) || []) v.add(w);
  return v;
}

/* --------------------------------------------------------- paragraphs */

const ENDS = /[.!?:;"”’)\]»…]$/;
function bodyStats(pages) {
  const hs = [], ss = [];
  for (const p of pages) for (const l of p.lines) {
    const n = (l.text.match(/\S+/g) || []).length;
    if (n >= 4) { for (let i = 0; i < Math.min(n, 12); i++) hs.push(lineH(l)); if (l.stroke) ss.push(l.stroke); }
  }
  return { bodyHeight: median(hs) || median(pages.flatMap((p) => p.lines.map(lineH))) || 0, bodyStroke: median(ss) || 0 };
}

// Lines → paragraphs and headings for one page.
function pageBlocks(lines, stats, vocab, width) {
  const out = [];
  let cur = null;
  const pitch = median(lines.slice(1).map((l, i) => l.bbox.y0 - lines[i].bbox.y0).filter((d) => d > 0)) || stats.bodyHeight * 1.4;
  const colW = (col) => { const xs = lines.filter((l) => l.col === col); return xs.length ? Math.max(...xs.map((l) => l.bbox.x1)) - Math.min(...xs.map((l) => l.bbox.x0)) : width; };
  const widths = { 0: colW(0), 1: colW(1), 2: colW(2) };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], prev = lines[i - 1], next = lines[i + 1];
    const t = l.text.replace(/\s+/g, " ").trim();
    if (!t) continue;
    const alone = (!prev || prev.para !== l.para || prev.block !== l.block) && (!next || next.para !== l.para || next.block !== l.block);
    const level = headingLevel(l, stats, { alone: alone || (lineH(l) > stats.bodyHeight * 1.2) });
    if (level) {
      // Two-line headings ("Chapter 3" / "The Cell"): join a big line straight under a chapter line.
      const last = out[out.length - 1];
      if (last && last.level && last.level === level && prev && l.bbox.y0 - prev.bbox.y1 < lineH(l) * 0.8 && last.text.length + t.length < 90 && !SUBSECTION_RE.test(t) && !CHAPTER_RE.test(t)) last.text += " " + t;
      else out.push({ level, text: t });
      cur = null;
      continue;
    }
    let start = !cur;
    if (cur && prev) {
      const gap = l.bbox.y0 - prev.bbox.y1;
      const prevShort = prev.bbox.x1 - prev.bbox.x0 < (widths[prev.col || 0] || width) * 0.78;
      const indent = l.bbox.x0 - Math.min(prev.bbox.x0, l.bbox.x0) > stats.bodyHeight * 1.2 && l.bbox.x0 > prev.bbox.x0 + stats.bodyHeight;
      if ((l.col || 0) !== (prev.col || 0) && !(prev.col === 1 && l.col === 2)) start = true;
      else if (gap > Math.max(pitch - lineH(prev), 0) + stats.bodyHeight * 0.9) start = true;
      else if (prevShort && ENDS.test(cur.text)) start = true;
      else if (indent && ENDS.test(cur.text)) start = true;
      else if (/^[•▪◦●■–—-]\s/.test(t) || /^\(?\d{1,2}[.)]\s/.test(t) && ENDS.test(cur.text)) start = true;
    }
    if (start) { cur = { level: 0, text: t }; out.push(cur); continue; }
    const j = joinHyphen(cur.text, t, vocab);
    cur.text = j != null ? j : cur.text + " " + t;
  }
  return out;
}

const blocksToText = (blocks) => blocks.map((b) => (b.level ? "#".repeat(b.level) + " " + b.text : b.text)).join("\n\n");

export function analyzePages(pages) {
  pages = pages.map((p) => ({ ...p, lines: dropJunk(p.lines || []) }));
  const stats = bodyStats(pages);
  const heads = runningHeads(pages);
  const vocab = vocabulary(pages.flatMap((p) => p.lines.map((l) => l.text.split(/\s+/).slice(0, -1).join(" "))));
  return pages.map((p) => {
    const removed = [];
    const { top, bottom } = edgeLines(p);
    const byY = p.lines.slice().sort((a, b) => a.bbox.y0 - b.bbox.y0);
    const keep = p.lines.filter((l) => {
      const edge = top.includes(l) || bottom.includes(l);
      // Small print alone at the very top (a running head), even on a single page.
      const next = byY[byY.indexOf(l) + 1];
      const smallHead = top.includes(l) && stats.bodyHeight && lineH(l) <= stats.bodyHeight * 0.8 && (l.text.match(/\S+/g) || []).length <= 8
        && next && next.bbox.y0 - l.bbox.y1 > stats.bodyHeight * 0.8;
      if (heads.has(l) || smallHead || (edge && PAGE_NUMBER.test(l.text))) { removed.push(l.text); return false; }
      return true;
    });
    const ordered = orderLines(keep, p.width);
    return { text: blocksToText(pageBlocks(ordered, stats, vocab, p.width || 1)), removed, columns: ordered.some((l) => l.col) ? 2 : 1 };
  });
}

/* ------------------------------------------------------------ assemble */

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Page texts (as edited in review) → paragraphs with their page number.
export function parseBlocks(pageTexts) {
  const out = [];
  pageTexts.forEach((txt, page) => {
    const parts = String(txt || "").replace(/\r\n?/g, "\n").split(/\n\s*\n/);
    let firstOnPage = true;
    for (const raw of parts) {
      const s = raw.trim();
      if (!s) continue;
      const m = /^(#{1,3})\s+(.+)$/s.exec(s);
      if (m) out.push({ level: m[1].length, text: m[2].replace(/\s+/g, " ").trim(), page });
      else {
        const text = s.split("\n").map((x) => x.trim()).filter(Boolean).reduce((acc, line) => (acc ? joinHyphen(acc, line) ?? acc + " " + line : line), "");
        const prev = out[out.length - 1];
        // A paragraph broken by the page turn: no full stop before, lower-case start after.
        if (firstOnPage && prev && !prev.level && prev.page === page - 1 && !ENDS.test(prev.text) && /^[\p{Ll}(,;]/u.test(text)) {
          prev.text = joinHyphen(prev.text, text) ?? prev.text + " " + text;
        } else out.push({ level: 0, text, page });
      }
      firstOnPage = false;
    }
  });
  return out;
}

const titleCase = (s) => (s.length > 4 && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : s);

export function assemble(pageTexts, { title = "Scanned book", pagesPerPart = 10 } = {}) {
  const blocks = parseBlocks(pageTexts);
  const levels = blocks.filter((b) => b.level).map((b) => b.level);
  const split = levels.includes(1) ? 1 : levels.includes(2) && levels.filter((l) => l === 2).length >= 2 ? 2 : 0;
  const chapters = [];
  let cur = null;
  const open = (t, fromPage) => { cur = { title: t, blocks: [], fromPage }; chapters.push(cur); };
  for (const b of blocks) {
    if (split && b.level === split) { open(titleCase(b.text), b.page); continue; }
    if (!split && !cur) open(title, b.page);
    if (!split && pagesPerPart && pageTexts.length > pagesPerPart + 2 && cur.blocks.length && b.page - cur.fromPage >= pagesPerPart && !b.level) {
      open(null, b.page);
    }
    if (!cur) open(null, b.page);
    cur.blocks.push(b);
  }
  // A scrap before the first chapter (a stray caption or heading line) joins that chapter.
  if (split && chapters.length > 1 && !chapters[0].title && chapters[0].blocks.reduce((n, b) => n + b.text.length, 0) < 120) {
    chapters[1].blocks.unshift(...chapters[0].blocks);
    chapters.shift();
  }
  // Untitled pieces: front matter before the first heading, or page ranges.
  chapters.forEach((c, i) => {
    if (c.title) return;
    const pages = c.blocks.map((b) => b.page);
    const a = Math.min(...pages) + 1, z = Math.max(...pages) + 1;
    c.title = split && i === 0 ? "Before " + (chapters[1] ? chapters[1].title : "the first chapter") : a === z ? `Page ${a}` : `Pages ${a}–${z}`;
  });
  const out = chapters.filter((c) => c.blocks.length || c.title).map((c) => {
    const body = c.blocks.map((b) => {
      if (!b.level) return `<p>${esc(b.text)}</p>`;
      const tag = "h" + Math.min(6, 2 + Math.max(1, b.level - (split || 0)));
      return `<${tag}>${esc(titleCase(b.text))}</${tag}>`;
    });
    const text = [c.title, ...c.blocks.map((b) => b.text)].join("\n\n");
    return { title: c.title, html: `<section><h2>${esc(c.title)}</h2>\n${body.join("\n")}\n</section>`, text };
  });
  return out.length ? out : [{ title, html: `<section><h2>${esc(title)}</h2>\n<p>(No text was recognised.)</p>\n</section>`, text: title }];
}

/* ----------------------------------------------------------- review aids */

// Text for a page straight from OCR lines (when analysis isn't available yet).
export function plainText(page) { const p = { ...page, lines: dropJunk(page.lines || []) }; return blocksToText(pageBlocks(orderLines(p.lines, p.width), bodyStats([p]), null, p.width || 1)); }

// Where the low-confidence words sit in (possibly edited) text: searched in order.
export function lowConfidence(text, lines, min = 70) {
  const words = [];
  for (const l of lines || []) for (const w of l.words || []) if (w.conf < min && /[\p{L}\p{N}]/u.test(w.text)) words.push(w.text);
  const out = [];
  let from = 0;
  for (const w of words) {
    const at = text.indexOf(w, from);
    if (at < 0) continue;
    out.push([at, at + w.length]);
    from = at + w.length;
  }
  return out;
}

const squash = (s) => String(s).replace(/\s+/g, " ").trim();
export function charAccuracy(expected, actual) {
  const a = squash(expected), b = squash(actual);
  if (!a.length) return b.length ? 0 : 1;
  return Math.max(0, 1 - lev(a, b) / a.length);
}
