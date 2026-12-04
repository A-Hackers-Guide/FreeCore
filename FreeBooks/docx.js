// FreeBooks: word-processor document (.docx) import. The text, headings, lists, tables, links and
// pictures of a DOCX are turned into a reflowable book (one chapter per
// top-level heading). The XML is read with plain string parsing (no DOM), so
// the converter runs in Node too (tests/docx.test.mjs). The zip is opened with
// FreeBooks' own reader (zip.js) on top of the browser's DecompressionStream.

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
// Character references outside Unicode (or NUL) become U+FFFD instead of throwing and failing the import.
const cp = (n) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "�");
export const xmlText = (s = "") => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === "#" ? cp(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const attr = (tag, name) => { const m = new RegExp(`\\b${name}="([^"]*)"`).exec(tag); return m ? xmlText(m[1]) : null; };
// Elements "<tag …>inner</tag>" in order, found in one pass. A lazy
// /<x>[\s\S]*?<\/x>/g regex scans to the end of the text again for every opening
// tag that has no closing tag, which takes minutes on a hostile document; this
// stops at the first opening tag that is never closed. `open` is a global regex
// for the opening tag (attributes as [^<>]*, so a tag can't run past the next "<").
function* elements(xml, open, close) {
  open.lastIndex = 0;
  let m;
  while ((m = open.exec(xml))) {
    const from = m.index + m[0].length;
    const end = xml.indexOf(close, from);
    if (end < 0) return;
    yield { open: m, index: m.index, whole: xml.slice(m.index, end + close.length), inner: xml.slice(from, end) };
    open.lastIndex = end + close.length;
  }
}
const firstEl = (xml, open, close) => { for (const e of elements(xml, open, close)) return e; return null; };
const innerOf = (xml, open, close) => { const e = firstEl(xml, open, close); return e ? e.inner : ""; };
const dropEls = (xml, open, close) => { let out = "", last = 0; for (const e of elements(xml, open, close)) { out += xml.slice(last, e.index); last = e.index + e.whole.length; } return out + xml.slice(last); };

// <w:b/> is on, <w:b w:val="0"/> or "false" is off.
const flag = (rpr, name) => { const m = new RegExp(`<w:${name}(\\s[^<>]*)?/?>`).exec(rpr); if (!m) return false; const v = attr(m[0], "w:val"); return v == null || !/^(0|false|none)$/i.test(v); };

// styleId -> lower-case style name ("heading 1", "title", "list paragraph"...)
export function parseStyles(xml = "") {
  const out = {};
  for (const e of elements(xml, /<w:style\b([^<>]*)>/g, "</w:style>")) {
    const m = [e.whole, e.open[1], e.inner];
    const id = attr(m[1], "w:styleId");
    const nm = /<w:name\b[^<>]*w:val="([^"]*)"/.exec(m[2]);
    if (id) out[id] = (nm ? xmlText(nm[1]) : id).toLowerCase();
  }
  return out;
}
// rId -> { target, external }
export function parseRels(xml = "") {
  const out = {};
  const re = /<Relationship\b([^<>]*)\/?>/g;
  let m;
  while ((m = re.exec(xml))) {
    const id = attr(m[1], "Id"), target = attr(m[1], "Target");
    if (id && target) out[id] = { target, external: attr(m[1], "TargetMode") === "External", type: (attr(m[1], "Type") || "").split("/").pop() };
  }
  return out;
}
// Dublin Core title / author from docProps/core.xml.
export function parseCore(xml = "") {
  const get = (tag) => { const e = firstEl(xml, new RegExp(`<${tag}\\b[^<>]*>`, "g"), `</${tag}>`); return e ? xmlText(e.inner).trim() : ""; };
  return { title: get("dc:title"), author: get("dc:creator"), description: get("dc:description"), subject: get("dc:subject"), lang: get("dc:language") };
}

// Heading level of a paragraph (0 = body text, 1..6 = heading; "title" counts as 0.5 -> treated as the book title).
function headingLevel(styleName = "", outline = null) {
  if (outline != null) return Math.min(6, outline + 1);
  if (/^title$/.test(styleName)) return "title";
  const m = /^heading\s*(\d)/.exec(styleName);
  return m ? +m[1] : 0;
}

function runsToHtml(pxml, rels) {
  let html = "";
  // Hyperlinks wrap runs; handle them first by marking a link start/end around their runs.
  const parts = pxml.split(/(<w:hyperlink\b[^<>]*>|<\/w:hyperlink>)/);
  let link = null;
  for (const part of parts) {
    if (part.startsWith("<w:hyperlink")) {
      const rid = attr(part, "r:id"), anchor = attr(part, "w:anchor");
      const rel = rid && rels[rid];
      link = rel && rel.external && /^(https?:|mailto:)/i.test(rel.target) ? rel.target : anchor ? "#" + anchor : null;
      if (link) html += `<a href="${esc(link)}">`;
      continue;
    }
    if (part === "</w:hyperlink>") { if (link) html += "</a>"; link = null; continue; }
    for (const run of elements(part, /<w:r\b[^<>]*>/g, "</w:r>")) {
      const r = run.inner;
      const rpr = innerOf(r, /<w:rPr>/g, "</w:rPr>");
      let text = "";
      // Self-closing <w:t/> first; "<w:t …>" then reads up to its own "</w:t>".
      const tre = /<w:t\b[^<>]*\/>|<w:t\b[^<>]*>|<w:(tab|br|cr|noBreakHyphen)\b[^<>]*\/>|<a:blip\b[^<>]*>|<v:imagedata\b[^<>]*>|<w:footnoteReference\b[^<>]*\/>/g;
      let t;
      while ((t = tre.exec(r))) {
        const tag = t[0];
        if (/^<w:t\b/.test(tag)) {
          if (tag.endsWith("/>")) continue;
          const end = r.indexOf("</w:t>", tre.lastIndex);
          if (end < 0) break;
          text += esc(xmlText(r.slice(tre.lastIndex, end)));
          tre.lastIndex = end + 6;
        }
        else if (t[1] === "tab") text += " ";
        else if (t[1] === "br" || t[1] === "cr") text += /w:type="page"/.test(tag) ? "" : "<br>";
        else if (t[1] === "noBreakHyphen") text += "‑";
        else if (/^<(a:blip|v:imagedata)\b/.test(tag)) { const id = attr(tag, tag.startsWith("<a:") ? "r:embed" : "r:id"); const rel = id && rels[id]; if (rel && !rel.external) text += `<img src="docx-media:${esc(rel.target)}" alt="">`; }
        else { const id = attr(tag, "w:id"); if (id) text += `<sup>[${esc(id)}]</sup>`; }
      }
      if (!text) continue;
      if (/<w:vertAlign\b[^<>]*w:val="superscript"/.test(rpr)) text = `<sup>${text}</sup>`;
      else if (/<w:vertAlign\b[^<>]*w:val="subscript"/.test(rpr)) text = `<sub>${text}</sub>`;
      if (flag(rpr, "strike")) text = `<s>${text}</s>`;
      if (/<w:u\b/.test(rpr) && !/<w:u\b[^<>]*w:val="none"/.test(rpr) && !link) text = `<u>${text}</u>`;
      if (flag(rpr, "i")) text = `<em>${text}</em>`;
      if (flag(rpr, "b")) text = `<strong>${text}</strong>`;
      html += text;
    }
  }
  return html.replace(/<\/strong><strong>|<\/em><em>|<\/u><u>/g, "");
}

function paragraph(pxml, styles, rels) {
  const pe = firstEl(pxml, /<w:pPr>/g, "</w:pPr>");
  const ppr = pe ? pe.inner : "";
  const sid = (/<w:pStyle\b[^<>]*w:val="([^"]*)"/.exec(ppr) || [, ""])[1];
  const sname = styles[sid] || sid.toLowerCase();
  const ol = /<w:outlineLvl\b[^<>]*w:val="(\d)"/.exec(ppr);
  const level = headingLevel(sname, ol && +ol[1] < 6 ? +ol[1] : null);
  const ne = firstEl(ppr, /<w:numPr>/g, "</w:numPr>");
  const num = ne ? [ne.whole, ne.inner] : null;
  const list = num ? { lvl: +((/<w:ilvl\b[^<>]*w:val="(\d+)"/.exec(num[1]) || [, 0])[1]), id: (/<w:numId\b[^<>]*w:val="(\d+)"/.exec(num[1]) || [, "0"])[1] } : /list bullet/.test(sname) ? { lvl: 0, id: "b" } : null;
  const align = (/<w:jc\b[^<>]*w:val="(center|right|end)"/.exec(ppr) || [])[1];
  const quote = /quote/.test(sname);
  const html = runsToHtml(pe ? pxml.slice(0, pe.index) + pxml.slice(pe.index + pe.whole.length) : pxml, rels).trim();
  return { level, list, align, quote, html, text: html.replace(/<[^>]+>/g, "") };
}

function tableHtml(txml, styles, rels) {
  const rows = [];
  for (const tr of elements(txml, /<w:tr\b[^<>]*>/g, "</w:tr>")) {
    const r = [tr.whole, tr.inner];
    const cells = [];
    for (const tc of elements(r[1], /<w:tc\b[^<>]*>/g, "</w:tc>")) {
      const c = [tc.whole, tc.inner];
      const ps = [...elements(c[1], /<w:p\b[^<>]*>/g, "</w:p>")].map((p) => paragraph(p.whole, styles, rels).html).filter(Boolean);
      const span = /<w:gridSpan\b[^<>]*w:val="(\d+)"/.exec(c[1]);
      cells.push(`<td${span && +span[1] > 1 ? ` colspan="${span[1]}"` : ""}>${ps.join("<br>")}</td>`);
    }
    rows.push(`<tr>${cells.join("")}</tr>`);
  }
  return `<table>${rows.join("")}</table>`;
}

// documentXml (+ styles.xml, document.xml.rels, docProps/core.xml) -> { meta, chapters: [{ title, html }], media: [paths] }
export function docxToChapters(documentXml = "", { styles = "", rels = "", core = "", numbering = "", fileTitle = "Untitled" } = {}) {
  const S = parseStyles(styles), R = parseRels(rels), meta0 = parseCore(core), ORD = orderedLists(numbering);
  const bo = /<w:body\b[^<>]*>/.exec(documentXml), bc = documentXml.lastIndexOf("</w:body>");
  let body = bo && bc > bo.index ? documentXml.slice(bo.index + bo[0].length, bc) : documentXml;
  // Drop alternate renderings, text boxes (they nest paragraphs), deleted text and section properties.
  body = dropEls(dropEls(dropEls(dropEls(body, /<mc:Fallback>/g, "</mc:Fallback>"), /<w:txbxContent>/g, "</w:txbxContent>"), /<w:del\b[^<>]*>/g, "</w:del>"), /<w:sectPr\b/g, "</w:sectPr>")
    .replace(/<w:p\b[^<>]*\/>/g, "");
  const blocks = [];
  // Tables and paragraphs in document order (one pass; see elements()).
  const OPEN = /<w:tbl>|<w:p\b[^<>]*>/g;
  const done = { tbl: false, p: false };
  let m;
  while ((m = OPEN.exec(body))) {
    const kind = m[0] === "<w:tbl>" ? "tbl" : "p";
    if (done[kind]) continue;
    const close = kind === "tbl" ? "</w:tbl>" : "</w:p>";
    const end = body.indexOf(close, OPEN.lastIndex);
    if (end < 0) { done[kind] = true; continue; }
    const whole = body.slice(m.index, end + close.length);
    blocks.push(kind === "tbl" ? { table: tableHtml(whole, S, R) } : paragraph(whole, S, R));
    OPEN.lastIndex = end + close.length;
  }

  let title = meta0.title;
  const tIdx = blocks.findIndex((b) => b.level === "title" && b.text.trim());
  if (tIdx >= 0 && !title) title = blocks[tIdx].text.trim();
  // Split at the highest heading level that occurs more than once (or at all).
  const levels = blocks.map((b) => (typeof b.level === "number" ? b.level : 0)).filter(Boolean);
  let split = 0;
  for (const l of [1, 2, 3]) { const n = levels.filter((x) => x === l).length; if (n >= 2 || (n === 1 && !split && l === 1)) { split = l; if (n >= 2) break; } }

  const chapters = [];
  let cur = { title: "", parts: [] };
  let listStack = []; // [{ tag, lvl }]
  const closeLists = (toLvl = -1) => { while (listStack.length && listStack[listStack.length - 1].lvl > toLvl) cur.parts.push(`</li></${listStack.pop().tag}>`); };
  const push = () => { closeLists(); if (cur.parts.join("").replace(/<[^>]+>/g, "").trim() || cur.parts.some((p) => p.includes("<img"))) chapters.push({ title: cur.title, html: cur.parts.join("\n") }); cur = { title: "", parts: [] }; };
  for (const b of blocks) {
    if (b.table) { closeLists(); cur.parts.push(b.table); continue; }
    if (b.level === "title") { if (b.text.trim() && b.text.trim() !== title) cur.parts.push(`<h1>${b.html}</h1>`); continue; }
    if (split && b.level === split && b.text.trim()) { push(); cur.title = b.text.trim(); cur.parts.push(`<h2>${b.html}</h2>`); continue; }
    if (b.level && b.text.trim()) { closeLists(); const lv = Math.min(6, 2 + Math.max(1, b.level - (split || 1))); cur.parts.push(`<h${lv}>${b.html}</h${lv}>`); continue; }
    if (b.list && b.html) {
      const tag = ORD[b.list.id] ? "ol" : "ul";
      const top = listStack[listStack.length - 1];
      if (!top || b.list.lvl > top.lvl) { cur.parts.push(`<${tag}><li>`); listStack.push({ tag, lvl: b.list.lvl }); }
      else { closeLists(b.list.lvl); cur.parts.push("</li><li>"); }
      cur.parts.push(b.html);
      continue;
    }
    closeLists();
    if (!b.html) continue;
    const style = b.align === "center" ? ' style="text-align:center"' : b.align ? ' style="text-align:right"' : "";
    cur.parts.push(b.quote ? `<blockquote><p>${b.html}</p></blockquote>` : `<p${style}>${b.html}</p>`);
  }
  push();
  if (!chapters.length) chapters.push({ title: "", html: "<p></p>" });
  const media = [...new Set(chapters.flatMap((c) => [...c.html.matchAll(/docx-media:([^"]+)/g)].map((x) => x[1])))];
  return { meta: { title: title || fileTitle, author: meta0.author, lang: (meta0.lang || "").slice(0, 2).toLowerCase(), description: meta0.description, subjects: meta0.subject ? [meta0.subject] : [] }, chapters, media };
}

// Mark which list ids are numbered (decimal, roman, letters) from numbering.xml.
export function orderedLists(numberingXml = "") {
  const abs = {};
  for (const e of elements(numberingXml, /<w:abstractNum\b[^<>]*w:abstractNumId="(\d+)"[^<>]*>/g, "</w:abstractNum>")) {
    const m = [e.whole, e.open[1], e.inner];
    const first = /<w:numFmt\b[^<>]*w:val="([^"]+)"/.exec(m[2]);
    abs[m[1]] = first ? first[1] !== "bullet" && first[1] !== "none" : false;
  }
  const out = {};
  for (const e of elements(numberingXml, /<w:num\b[^<>]*w:numId="(\d+)"[^<>]*>/g, "</w:num>")) {
    const m = [e.whole, e.open[1], e.inner];
    const a = /<w:abstractNumId\b[^<>]*w:val="(\d+)"/.exec(m[2]);
    out[m[1]] = a ? !!abs[a[1]] : false;
  }
  return out;
}

// Browser: open a .docx Blob as an in-memory book (same shape as formats.js books).
export async function openDocx(blob, fileTitle = "Untitled") {
  const [{ openZip }, { memoryBook, resolvePath, pictureUrl }] = await Promise.all([import("./zip.js"), import("./formats.js")]);
  const zip = await openZip(blob);
  const read = (n) => (zip.has(n) ? zip.text(n) : Promise.resolve(""));
  if (!zip.has("word/document.xml")) throw new Error("This isn't a Word document (no word/document.xml inside).");
  const [doc, styles, rels, core, numbering] = await Promise.all(["word/document.xml", "word/styles.xml", "word/_rels/document.xml.rels", "docProps/core.xml", "word/numbering.xml"].map(read));
  const { meta, chapters, media } = docxToChapters(doc, { styles, rels, core, numbering, fileTitle });
  const urls = new Map(), images = [];
  let cover = null;
  for (const m of media) {
    const path = resolvePath("word/", m);
    if (!zip.has(path)) continue;
    const ext = (path.split(".").pop() || "").toLowerCase();
    const type = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", bmp: "image/bmp" }[ext];
    if (!type) continue; // EMF/WMF can't be shown in a browser
    const u8 = await zip.bytes(path);
    const b = new Blob([u8], { type });
    if (!cover && b.size > 8000 && type !== "image/svg+xml") cover = b;
    const u = pictureUrl(u8, type); // SVG becomes a data: URL, never a same-origin blob document
    urls.set(m, u); images.push(u);
  }
  for (const c of chapters) c.html = c.html.replace(/docx-media:([^"]+)/g, (x, p) => urls.get(p) || "").replace(/<img src="" alt="">/g, "");
  return memoryBook("docx", meta, chapters, { cover, images });
}
