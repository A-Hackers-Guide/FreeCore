// FreeTools round 3: PDF helpers built on lib/pdf.js. Text to PDF, N-up /
// booklet / fit-to-paper imposition (pages become Form XObjects), text
// extraction (ToUnicode CMaps, simple encodings, widths), margin cropping and
// document details. Everything runs on the device.
import { PDFDoc, PDFWriter, Name, Ref, Str, Dict, Stream, pdfString, buildPDF, overlayMatrix, visualSize, PAGE_SIZES } from "./pdf.js";
import { toWinAnsi, textWidth, stdFont, zlibDeflate } from "./pdfx.js";

const N = (v) => new Name(v);
const enc = new TextEncoder();
const latin1 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return s; };
const r3 = (x) => +(+x).toFixed(3);

export const PAPERS = { ...PAGE_SIZES, tabloid: [792, 1224], b5: [498.9, 708.66] };
export const PAPER_NAMES = { a3: "A3", a4: "A4", a5: "A5", b5: "B5", letter: "Letter", legal: "Legal", tabloid: "Tabloid" };
// Name of a standard paper size (either orientation, ±3 pt), or "".
export function paperName(w, h) {
  for (const [k, [pw, ph]] of Object.entries(PAPERS)) {
    if ((Math.abs(w - pw) < 3 && Math.abs(h - ph) < 3) || (Math.abs(w - ph) < 3 && Math.abs(h - pw) < 3)) return PAPER_NAMES[k] + (w > h ? " landscape" : "");
  }
  return "";
}
export const ptTo = { mm: (p) => (p * 25.4) / 72, in: (p) => p / 72 };
export const toPt = { mm: (v) => (v * 72) / 25.4, in: (v) => v * 72, pt: (v) => v };

/* ------------------------------------------------------- 2D matrices */
// PDF matrices [a b c d e f], row-vector convention: p' = p × M.
export const mmul = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
export function minv(m) {
  const det = m[0] * m[3] - m[1] * m[2];
  return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
}

/* ------------------------------------------------------------ helpers */
const num = (doc, v) => Number(doc.resolve(v)) || 0;
const normBox = (n) => [Math.min(n[0], n[2]), Math.min(n[1], n[3]), Math.max(n[0], n[2]), Math.max(n[1], n[3])];
export function pageBox(doc, i, which = "CropBox") {
  const p = doc.pages[i];
  const pick = (k) => { const v = doc.resolve(p.dict.get(k) ?? p.inherited[k]); return Array.isArray(v) && v.length === 4 ? normBox(v.map((x) => num(doc, x))) : null; };
  const media = pick("MediaBox") || [0, 0, 612, 792];
  if (which === "MediaBox") return media;
  const crop = pick("CropBox");
  if (!crop) return media;
  // CropBox is clipped to the MediaBox.
  const b = [Math.max(crop[0], media[0]), Math.max(crop[1], media[1]), Math.min(crop[2], media[2]), Math.min(crop[3], media[3])];
  return b[2] > b[0] && b[3] > b[1] ? b : media;
}
export const pageRotate = (doc, i) => ((num(doc, doc.pages[i].dict.get("Rotate") ?? doc.pages[i].inherited.Rotate) % 360) + 360) % 360;
export const pageVisual = (doc, i) => visualSize(pageRotate(doc, i), pageBox(doc, i));

// Decoded content stream bytes of a page (all parts joined).
export async function pageContent(doc, i) {
  const c = doc.resolve(doc.pages[i].dict.get("Contents"));
  const list = Array.isArray(c) ? c.map((x) => doc.resolve(x)) : c ? [c] : [];
  const parts = [];
  for (const s of list) if (s instanceof Stream) parts.push(await doc.streamData(s));
  return joinBytes(parts, 10);
}
function joinBytes(parts, sep) {
  const len = parts.reduce((a, p) => a + p.length + 1, 0);
  const out = new Uint8Array(len);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; out[o++] = sep; }
  return out;
}

// Deep-copies objects from a loaded doc into a writer (pages are never copied).
function copier(w) {
  const map = new Map();
  const copy = (doc, v) => {
    if (v instanceof Ref) {
      const key = doc.id + ":" + v.n;
      if (map.has(key)) return map.get(key);
      const t = doc.objects.get(v.n);
      if (t === undefined) return null;
      const ty = t instanceof Dict ? doc.resolve(t.get("Type")) : null;
      if (ty instanceof Name && (ty.v === "Page" || ty.v === "Pages")) return null;
      const r = w.alloc(); map.set(key, r);
      w.set(r, copy(doc, t));
      return r;
    }
    if (Array.isArray(v)) return v.map((x) => copy(doc, x));
    if (v instanceof Stream) return new Stream(copy(doc, v.dict), v.data);
    if (v instanceof Dict) { const d = new Dict(); for (const [k, x] of v.m) d.set(k, copy(doc, x)); return d; }
    return v;
  };
  return copy;
}

/* ----------------------------------------------------------- text to PDF */
// Times-Roman AFM widths for ASCII 32-126.
const TIMES = [250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,500,500,333,389,278,500,500,722,500,500,444,480,200,480,541];
export const TEXT_FONTS = { Helvetica: "Helvetica (sans-serif)", "Times-Roman": "Times (serif)", Courier: "Courier (monospace)" };
export function fontWidth(font, text, size) {
  if (font === "Courier") return toWinAnsi(text).bytes.length * 0.6 * size;
  if (font === "Times-Roman") { let w = 0; for (const b of toWinAnsi(text).bytes) w += b >= 32 && b <= 126 ? TIMES[b - 32] : 500; return (w * size) / 1000; }
  return textWidth(text, size);
}
// Word-wrap one paragraph to a width (long words are broken).
export function wrapLine(line, maxW, font, size) {
  if (line === "") return [""];
  const out = [];
  const words = line.split(/(\s+)/);
  let cur = "";
  for (const tok of words) {
    if (tok === "") continue;
    const tryLine = cur + tok;
    if (fontWidth(font, tryLine, size) <= maxW) { cur = tryLine; continue; }
    if (/^\s+$/.test(tok)) { out.push(cur); cur = ""; continue; }
    if (cur.trim()) out.push(cur.replace(/\s+$/, ""));
    cur = "";
    // A word wider than the line is cut character by character (widths simply add up), so a long line
    // without spaces (a pasted key or minified file) stays linear instead of re-measuring every prefix.
    let piece = "", pw = 0;
    for (const ch of tok) {
      const cw = fontWidth(font, ch, size);
      if (piece && pw + cw > maxW) { out.push(piece); piece = ""; pw = 0; }
      piece += ch; pw += cw;
    }
    cur = piece;
  }
  out.push(cur.replace(/\s+$/, ""));
  return out;
}
const hexStr = (bytes) => "<" + [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("") + ">";
// Plain text → PDF bytes. Returns { bytes, pages, lossy }.
export async function textToPDF(text, { paper = "a4", landscape = false, font = "Helvetica", size = 11, margin = 56.7, lineHeight = 1.35, pageNumbers = true, title = "" } = {}) {
  let [pw, ph] = PAPERS[paper] || PAPERS.a4;
  if (landscape) [pw, ph] = [ph, pw];
  const maxW = pw - margin * 2, lh = size * lineHeight;
  const bottom = margin + (pageNumbers ? size * 1.8 : 0);
  const perPage = Math.max(1, Math.floor((ph - margin - bottom) / lh) + 1);
  const lines = [];
  for (const raw of String(text).replace(/\r\n?/g, "\n").split("\n")) {
    const expanded = raw.replace(/\t/g, "    ");
    if (expanded.includes("\f")) { for (const [i, seg] of expanded.split("\f").entries()) { if (i) lines.push("\f"); lines.push(...wrapLine(seg, maxW, font, size)); } }
    else lines.push(...wrapLine(expanded, maxW, font, size));
  }
  const pages = [[]];
  for (const l of lines) {
    if (l === "\f") { pages.push([]); continue; }
    if (pages[pages.length - 1].length >= perPage) pages.push([]);
    pages[pages.length - 1].push(l);
  }
  let lossy = false;
  const w = new PDFWriter();
  const catalog = w.alloc(), pagesRef = w.alloc();
  const fontRef = w.add(stdFont(font));
  const kids = [];
  for (let p = 0; p < pages.length; p++) {
    let ops = `BT /F1 ${size} Tf ${r3(lh)} TL ${r3(margin)} ${r3(ph - margin - size)} Td\n`;
    pages[p].forEach((l, i) => {
      const t = toWinAnsi(l); if (t.lossy) lossy = true;
      ops += (i ? "T* " : "") + hexStr(t.bytes) + " Tj\n";
    });
    ops += "ET\n";
    if (pageNumbers) {
      const label = `${p + 1} / ${pages.length}`, lw = fontWidth(font, label, size * 0.85);
      ops += `BT /F1 ${r3(size * 0.85)} Tf 0.4 g ${r3((pw - lw) / 2)} ${r3(margin * 0.6)} Td ${hexStr(toWinAnsi(label).bytes)} Tj ET\n`;
    }
    const content = w.add(new Stream(new Dict([["Filter", N("FlateDecode")]]), await zlibDeflate(enc.encode(ops))));
    kids.push(w.add(new Dict([["Type", N("Page")], ["Parent", pagesRef], ["MediaBox", [0, 0, r3(pw), r3(ph)]],
      ["Resources", new Dict([["Font", new Dict([["F1", fontRef]])]])], ["Contents", content]])));
  }
  w.set(pagesRef, new Dict([["Type", N("Pages")], ["Kids", kids], ["Count", kids.length]]));
  w.set(catalog, new Dict([["Type", N("Catalog")], ["Pages", pagesRef]]));
  const info = w.add(new Dict([["Producer", pdfString("FreeTools")], ...(title ? [["Title", pdfString(title)]] : [])]));
  return { bytes: w.build(catalog, info), pages: pages.length, lossy };
}

/* ------------------------------------------------------------ imposition */
// Saddle-stitch booklet page order (1-based, 0 = blank), 2 pages per side.
export function bookletOrder(n) {
  const total = Math.max(4, Math.ceil(n / 4) * 4);
  const out = [];
  for (let i = 0; i < total / 2; i += 2) {
    out.push(total - i, i + 1, i + 2, total - i - 1);
  }
  return out.map((p) => (p > n ? 0 : p));
}
const GRIDS = { 1: [1, 1], 2: [2, 1], 4: [2, 2], 6: [3, 2], 8: [4, 2], 9: [3, 3], 16: [4, 4] };
// Best grid + paper orientation for n pages of visual size (vw, vh) on paper (pw, ph).
function bestGrid(n, vw, vh, paper, margin, gap) {
  const [a, b] = GRIDS[n] || [n, 1];
  let best = null;
  for (const [cols, rows] of [[a, b], [b, a]]) for (const [W, H] of [[paper[0], paper[1]], [paper[1], paper[0]]]) {
    const cw = (W - margin * 2 - gap * (cols - 1)) / cols, ch = (H - margin * 2 - gap * (rows - 1)) / rows;
    const s = Math.min(cw / vw, ch / vh);
    if (!best || s > best.s + 1e-6) best = { cols, rows, W, H, s };
  }
  return best;
}
function cellsFor(cols, rows, W, H, margin, gap) {
  const cw = (W - margin * 2 - gap * (cols - 1)) / cols, ch = (H - margin * 2 - gap * (rows - 1)) / rows;
  const cells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push({ x: margin + c * (cw + gap), y: H - margin - (r + 1) * ch - r * gap, w: cw, h: ch });
  return cells;
}
// Layouts → sheets: [{ size: [W, H], cells: [{ index (-1 blank), x, y, w, h }] }]
// mode: "nup" (perSheet 2..16), "booklet", "fit". paper: PAPERS key or "same" (size of the first page).
export function imposeLayout(doc, { mode = "nup", perSheet = 2, paper = "same", margin = 0, gap = 0 } = {}) {
  const n = doc.pages.length;
  const [vw, vh] = pageVisual(doc, 0);
  const sheets = [];
  if (mode === "fit") {
    for (let i = 0; i < n; i++) {
      const [w, h] = pageVisual(doc, i);
      let [W, H] = paper === "same" ? [w, h] : PAPERS[paper] || PAPERS.a4;
      if ((w > h) !== (W > H)) [W, H] = [H, W];
      sheets.push({ size: [W, H], cells: [{ index: i, x: margin, y: margin, w: W - margin * 2, h: H - margin * 2 }] });
    }
    return sheets;
  }
  if (mode === "booklet") {
    const order = bookletOrder(n);
    // A sheet side holds two pages side by side.
    const base = paper === "same" ? [vw * 2, vh] : PAPERS[paper] || PAPERS.a4;
    const W = Math.max(base[0], base[1]), H = Math.min(base[0], base[1]);
    for (let i = 0; i < order.length; i += 2) {
      const cells = cellsFor(2, 1, W, H, margin, gap);
      cells[0].index = order[i] - 1; cells[1].index = order[i + 1] - 1;
      sheets.push({ size: [W, H], cells });
    }
    return sheets;
  }
  const paperSize = paper === "same" ? [vw, vh] : PAPERS[paper] || PAPERS.a4;
  const g = bestGrid(perSheet, vw, vh, paperSize, margin, gap);
  for (let i = 0; i < n; i += perSheet) {
    const cells = cellsFor(g.cols, g.rows, g.W, g.H, margin, gap);
    cells.forEach((c, k) => { c.index = i + k < n ? i + k : -1; });
    sheets.push({ size: [g.W, g.H], cells });
  }
  return sheets;
}
// Build the imposed PDF: every used source page becomes a Form XObject.
export async function imposePDF(doc, sheets, { border = false, title } = {}) {
  const w = new PDFWriter();
  const copy = copier(w);
  const catalog = w.alloc(), pagesRef = w.alloc();
  const forms = new Map();
  const formFor = async (i) => {
    if (forms.has(i)) return forms.get(i);
    const p = doc.pages[i];
    const box = pageBox(doc, i);
    const c = doc.resolve(p.dict.get("Contents"));
    const list = (Array.isArray(c) ? c.map((x) => doc.resolve(x)) : c ? [c] : []).filter((s) => s instanceof Stream);
    const d = new Dict([["Type", N("XObject")], ["Subtype", N("Form")], ["BBox", box.map(r3)]]);
    const res = p.dict.get("Resources") ?? p.inherited.Resources;
    d.set("Resources", res ? copy(doc, res) : new Dict());
    let data;
    if (list.length === 1) {
      data = list[0].data;
      for (const k of ["Filter", "DecodeParms"]) if (list[0].dict.has(k)) d.set(k, copy(doc, list[0].dict.get(k)));
    } else {
      const parts = [];
      for (const s of list) parts.push(await doc.streamData(s));
      data = await zlibDeflate(joinBytes(parts, 10));
      d.set("Filter", N("FlateDecode"));
    }
    const ref = w.add(new Stream(d, data));
    forms.set(i, ref);
    return ref;
  };
  const kids = [];
  for (const sh of sheets) {
    const [W, H] = sh.size;
    let ops = "";
    const xo = new Dict();
    for (const cell of sh.cells) {
      if (cell.index < 0 || cell.index >= doc.pages.length) continue;
      const i = cell.index;
      const ref = await formFor(i);
      const name = "P" + i;
      xo.set(name, ref);
      const rot = pageRotate(doc, i), box = pageBox(doc, i);
      const [vw, vh] = visualSize(rot, box);
      const s = Math.min(cell.w / vw, cell.h / vh);
      const tx = cell.x + (cell.w - vw * s) / 2, ty = cell.y + (cell.h - vh * s) / 2;
      const m = mmul(minv(overlayMatrix(rot, box)), [s, 0, 0, s, tx, ty]).map((x) => +x.toFixed(5));
      ops += `q ${m.join(" ")} cm /${name} Do Q\n`;
      if (border) ops += `q 0.5 G 0.5 w ${r3(tx)} ${r3(ty)} ${r3(vw * s)} ${r3(vh * s)} re S Q\n`;
    }
    const content = w.add(new Stream(new Dict([["Filter", N("FlateDecode")]]), await zlibDeflate(enc.encode(ops))));
    kids.push(w.add(new Dict([["Type", N("Page")], ["Parent", pagesRef], ["MediaBox", [0, 0, r3(W), r3(H)]],
      ["Resources", new Dict([["XObject", xo]])], ["Contents", content]])));
  }
  w.set(pagesRef, new Dict([["Type", N("Pages")], ["Kids", kids], ["Count", kids.length]]));
  w.set(catalog, new Dict([["Type", N("Catalog")], ["Pages", pagesRef]]));
  const info = w.add(new Dict([["Producer", pdfString("FreeTools")], ...(title ? [["Title", pdfString(title)]] : [])]));
  return w.build(catalog, info);
}

/* ------------------------------------------------------------------ crop */
// Margins are given as the page is displayed: { top, right, bottom, left } in points.
// Returns the new [x0 y0 x1 y1] user-space box for page i (null if nothing would be left).
export function cropBoxFor(doc, i, m, base = null) {
  const box = base || pageBox(doc, i);
  const rot = pageRotate(doc, i);
  const vis = [m.top || 0, m.right || 0, m.bottom || 0, m.left || 0];
  const k = rot / 90;
  const u = [0, 1, 2, 3].map((j) => vis[(j + k) % 4]); // user [top, right, bottom, left]
  const b = [box[0] + u[3], box[1] + u[2], box[2] - u[1], box[3] - u[0]];
  return b[2] - b[0] >= 10 && b[3] - b[1] >= 10 ? b.map(r3) : null;
}
// Crop chosen pages (0-based indexes) and return new PDF bytes. origBoxes: boxes before any crop.
export function cropPDF(doc, margins, indexes, { origBoxes, acroForm } = {}) {
  const set = new Set(indexes);
  for (let i = 0; i < doc.pages.length; i++) {
    const base = origBoxes ? origBoxes[i] : pageBox(doc, i);
    const d = doc.pages[i].dict;
    if (!set.has(i)) { d.set("CropBox", base); d.delete("TrimBox"); continue; }
    const b = cropBoxFor(doc, i, margins, base);
    if (!b) throw new Error(`Page ${i + 1} would have nothing left: use smaller margins.`);
    d.set("CropBox", b); d.set("TrimBox", b);
  }
  const info = doc.info();
  return buildPDF(doc.pages.map((_, index) => ({ doc, index })), { title: info.Title, author: info.Author, subject: info.Subject, keywords: info.Keywords, acroForm });
}

/* --------------------------------------------------------------- details */
export function pdfVersion(doc) {
  const head = latin1(doc.bytes.subarray(0, 1024));
  const m = /%PDF-(\d\.\d)/.exec(head);
  let v = m ? m[1] : "?";
  const root = doc.resolve(doc.trailer.get("Root"));
  const cv = root instanceof Dict ? doc.resolve(root.get("Version")) : null;
  if (cv instanceof Name && parseFloat(cv.v) > parseFloat(v)) v = cv.v;
  return v;
}
// "D:20240131120000+01'00'" → Date (or null).
export function parsePdfDate(s) {
  const m = /^(?:D:)?(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?([Zz+-])?(\d{2})?'?(\d{2})?'?/.exec(String(s || "").trim());
  if (!m) return null;
  const [Y, M = "01", D = "01", h = "00", mi = "00", sec = "00"] = m.slice(1, 7).map((x, i) => x ?? [undefined, "01", "01", "00", "00", "00"][i]);
  let t = Date.UTC(+Y, +M - 1, +D, +h, +mi, +sec);
  if (m[7] === "+" || m[7] === "-") t -= (m[7] === "+" ? 1 : -1) * ((+(m[8] || 0)) * 60 + (+(m[9] || 0))) * 60000;
  return new Date(t);
}
function fontInfo(doc, f) {
  f = doc.resolve(f);
  if (!(f instanceof Dict)) return null;
  const base = doc.resolve(f.get("BaseFont"));
  const sub = doc.resolve(f.get("Subtype"));
  let desc = doc.resolve(f.get("FontDescriptor"));
  let realSub = sub instanceof Name ? sub.v : "?";
  if (realSub === "Type0") {
    const dk = doc.resolve(f.get("DescendantFonts"));
    const d0 = Array.isArray(dk) ? doc.resolve(dk[0]) : null;
    if (d0 instanceof Dict) { desc = doc.resolve(d0.get("FontDescriptor")); const s2 = doc.resolve(d0.get("Subtype")); if (s2 instanceof Name) realSub = "Type0 / " + s2.v; }
  }
  const embedded = desc instanceof Dict && ["FontFile", "FontFile2", "FontFile3"].some((k) => desc.has(k));
  const name = base instanceof Name ? base.v : "(unnamed)";
  return { name: name.replace(/^[A-Z]{6}\+/, ""), subset: /^[A-Z]{6}\+/.test(name), type: realSub, embedded: realSub === "Type3" ? true : embedded };
}
export function pdfDetails(doc) {
  const root = doc.resolve(doc.trailer.get("Root"));
  const fonts = new Map();
  const seen = new Set();
  const walkRes = (res, depth = 0) => {
    res = doc.resolve(res);
    if (!(res instanceof Dict) || depth > 6) return;
    const fd = doc.resolve(res.get("Font"));
    if (fd instanceof Dict) for (const [, v] of fd.m) {
      if (v instanceof Ref) { if (seen.has(v.n)) continue; seen.add(v.n); }
      const fi = fontInfo(doc, v);
      if (fi) { const key = fi.name + "|" + fi.type; if (!fonts.has(key)) fonts.set(key, { ...fi, pages: 0 }); }
    }
    const xd = doc.resolve(res.get("XObject"));
    if (xd instanceof Dict) for (const [, v] of xd.m) {
      if (v instanceof Ref) { if (seen.has("x" + v.n)) continue; seen.add("x" + v.n); }
      const x = doc.resolve(v);
      if (x instanceof Stream && doc.resolve(x.dict.get("Subtype"))?.v === "Form") walkRes(x.dict.get("Resources"), depth + 1);
    }
  };
  const pages = doc.pages.map((p, i) => {
    walkRes(p.dict.get("Resources") ?? p.inherited.Resources);
    const [w, h] = pageVisual(doc, i);
    return { w, h, rotate: pageRotate(doc, i), name: paperName(w, h) };
  });
  const has = (k) => root instanceof Dict && root.has(k) && doc.resolve(root.get(k)) != null;
  const mark = root instanceof Dict ? doc.resolve(root.get("MarkInfo")) : null;
  const head = latin1(doc.bytes.subarray(0, 2048));
  return {
    version: pdfVersion(doc), pages, fonts: [...fonts.values()].sort((a, b) => a.name.localeCompare(b.name)), info: doc.info(),
    objects: doc.objects.size, forms: has("AcroForm"), outlines: has("Outlines"), tagged: mark instanceof Dict && doc.resolve(mark.get("Marked")) === true,
    javascript: /\/JavaScript|\/JS\s*[(<]/.test(latin1(doc.bytes)), linearized: /\/Linearized/.test(head), attachments: has("Names") && /\/EmbeddedFiles/.test(latin1(doc.bytes)),
  };
}
// New copy with edited metadata. meta: { title, author, subject, keywords } (empty = removed).
export function withMetadata(doc, meta, acroForm) {
  return buildPDF(doc.pages.map((_, index) => ({ doc, index })), { ...meta, acroForm });
}

/* ------------------------------------------------------- text extraction */
const WIN_HI = { 0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x192, 0x84: 0x201e, 0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021, 0x88: 0x2c6, 0x89: 0x2030, 0x8a: 0x160, 0x8b: 0x2039, 0x8c: 0x152, 0x8e: 0x17d,
  0x91: 0x2018, 0x92: 0x2019, 0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014, 0x98: 0x2dc, 0x99: 0x2122, 0x9a: 0x161, 0x9b: 0x203a, 0x9c: 0x153, 0x9e: 0x17e, 0x9f: 0x178 };
const winChar = (b) => String.fromCharCode(WIN_HI[b] || b);
// A few common glyph names (for /Differences); uniXXXX and single letters are handled generically.
const GLYPHS = { space: " ", exclam: "!", quotedbl: '"', numbersign: "#", dollar: "$", percent: "%", ampersand: "&", quotesingle: "'", quoteright: "’", quoteleft: "‘", parenleft: "(", parenright: ")",
  asterisk: "*", plus: "+", comma: ",", hyphen: "-", minus: "−", period: ".", slash: "/", zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9",
  colon: ":", semicolon: ";", less: "<", equal: "=", greater: ">", question: "?", at: "@", bracketleft: "[", backslash: "\\", bracketright: "]", asciicircum: "^", underscore: "_", grave: "`",
  braceleft: "{", bar: "|", braceright: "}", asciitilde: "~", bullet: "•", endash: "–", emdash: "—", quotedblleft: "“", quotedblright: "”", quotesinglbase: "‚", quotedblbase: "„", ellipsis: "…",
  fi: "fi", fl: "fl", ff: "ff", ffi: "ffi", ffl: "ffl", copyright: "©", registered: "®", trademark: "™", degree: "°", eacute: "é", egrave: "è", agrave: "à", aacute: "á", ccedilla: "ç", udieresis: "ü",
  odieresis: "ö", adieresis: "ä", Udieresis: "Ü", Odieresis: "Ö", Adieresis: "Ä", germandbls: "ß", ntilde: "ñ", euro: "€", sterling: "£", yen: "¥", section: "§", paragraph: "¶", dagger: "†", nbspace: " " };
export function glyphToChar(name) {
  if (GLYPHS[name] !== undefined) return GLYPHS[name];
  if (/^[A-Za-z]$/.test(name)) return name;
  let m = /^uni([0-9A-Fa-f]{4,})$/.exec(name);
  if (m) return String.fromCodePoint(...m[1].match(/.{4}/g).map((x) => parseInt(x, 16)));
  m = /^u([0-9A-Fa-f]{4,6})$/.exec(name);
  if (m) return String.fromCodePoint(parseInt(m[1], 16));
  m = /^(\w)\.\w+$/.exec(name); // "a.sc"
  if (m) return m[1];
  return "";
}
const utf16be = (hex) => { let s = ""; for (let i = 0; i + 3 < hex.length; i += 4) s += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16)); return s; };
// Parse a ToUnicode CMap: { map: Map<code, string>, codeLen }.
export function parseToUnicode(text) {
  const map = new Map();
  let codeLen = 0;
  const cs = /begincodespacerange([\s\S]*?)endcodespacerange/g;
  let m;
  while ((m = cs.exec(text))) { const h = /<([0-9a-fA-F]+)>/.exec(m[1]); if (h && !codeLen) codeLen = h[1].length / 2; }
  const bfc = /beginbfchar([\s\S]*?)endbfchar/g;
  while ((m = bfc.exec(text))) {
    const re = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g;
    let p;
    while ((p = re.exec(m[1]))) { map.set(parseInt(p[1], 16), utf16be(p[2])); if (!codeLen) codeLen = p[1].length / 2; }
  }
  const bfr = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((m = bfr.exec(text))) {
    const re = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]*)>|\[([^\]]*)\])/g;
    let p;
    while ((p = re.exec(m[1]))) {
      const lo = parseInt(p[1], 16), hi = parseInt(p[2], 16);
      if (!codeLen) codeLen = p[1].length / 2;
      if (hi - lo > 65535) continue;
      if (p[3] !== undefined) {
        const base = p[3];
        const prefix = base.slice(0, -4), last = parseInt(base.slice(-4) || "0", 16);
        for (let c = lo; c <= hi; c++) map.set(c, utf16be(prefix + (last + c - lo).toString(16).padStart(4, "0")));
      } else {
        const arr = [...p[4].matchAll(/<([0-9a-fA-F]*)>/g)].map((x) => x[1]);
        arr.forEach((hx, k) => { if (lo + k <= hi) map.set(lo + k, utf16be(hx)); });
      }
    }
  }
  return { map, codeLen: codeLen || 1 };
}

// Content-stream tokenizer: yields { op, args }.
export function* contentOps(b) {
  let p = 0;
  const n = b.length;
  const isWS = (c) => c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0;
  const isDel = (c) => c === 40 || c === 41 || c === 60 || c === 62 || c === 91 || c === 93 || c === 123 || c === 125 || c === 47 || c === 37;
  let args = [];
  const stack = [];
  const push = (v) => { if (stack.length) stack[stack.length - 1].push(v); else args.push(v); };
  while (p < n) {
    const c = b[p];
    if (isWS(c)) { p++; continue; }
    if (c === 37) { while (p < n && b[p] !== 10 && b[p] !== 13) p++; continue; }
    if (c === 40) { // literal string
      let depth = 1; p++;
      const out = [];
      while (p < n) {
        let ch = b[p++];
        if (ch === 92) {
          ch = b[p++];
          const mp = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 };
          if (mp[ch] !== undefined) out.push(mp[ch]);
          else if (ch >= 48 && ch <= 55) { let v = ch - 48; for (let i = 0; i < 2 && b[p] >= 48 && b[p] <= 55; i++) v = v * 8 + (b[p++] - 48); out.push(v & 255); }
          else if (ch === 13) { if (b[p] === 10) p++; }
          else if (ch !== 10) out.push(ch);
          continue;
        }
        if (ch === 40) depth++;
        else if (ch === 41 && --depth === 0) break;
        out.push(ch);
      }
      push({ str: new Uint8Array(out) });
      continue;
    }
    if (c === 60 && b[p + 1] === 60) { p += 2; stack.push([]); stack[stack.length - 1].dict = true; continue; }
    if (c === 62 && b[p + 1] === 62) { p += 2; const d = stack.pop() || []; push({ dict: d }); continue; }
    if (c === 60) {
      const s = ++p; while (p < n && b[p] !== 62) p++;
      let hex = latin1(b.subarray(s, p++)).replace(/[^0-9a-fA-F]/g, "");
      if (hex.length % 2) hex += "0";
      const u = new Uint8Array(hex.length / 2);
      for (let i = 0; i < u.length; i++) u[i] = parseInt(hex.substr(i * 2, 2), 16);
      push({ str: u });
      continue;
    }
    if (c === 91) { p++; stack.push([]); continue; }
    if (c === 93) { p++; const a = stack.pop() || []; push(a); continue; }
    if (c === 123 || c === 125 || c === 41 || c === 62) { p++; continue; }
    if (c === 47) { const s = ++p; while (p < n && !isWS(b[p]) && !isDel(b[p])) p++; push({ name: latin1(b.subarray(s, p)) }); continue; }
    const s = p;
    while (p < n && !isWS(b[p]) && !isDel(b[p])) p++;
    const word = latin1(b.subarray(s, p));
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) { push(parseFloat(word)); continue; }
    if (word === "true" || word === "false" || word === "null") { push(word === "true"); continue; }
    if (stack.length) continue;
    if (word === "BI") { // inline image: skip to EI
      const rest = latin1(b.subarray(p, Math.min(n, p + 8192)));
      const m = /\sID\s/.exec(rest);
      let q = m ? p + m.index + m[0].length : p;
      while (q < n - 2 && !(isWS(b[q]) && b[q + 1] === 69 && b[q + 2] === 73 && (q + 3 >= n || isWS(b[q + 3]) || isDel(b[q + 3])))) q++;
      p = q + 3; args = []; continue;
    }
    yield { op: word, args };
    args = [];
  }
}

function fontDecoder(doc, fontRef) {
  const f = doc.resolve(fontRef);
  const dec = { codeLen: 1, map: null, simple: [], widths: null, first: 0, dw: 1000, cidW: null, type3: null };
  if (!(f instanceof Dict)) return dec;
  const sub = doc.resolve(f.get("Subtype"));
  const isType0 = sub instanceof Name && sub.v === "Type0";
  if (isType0) dec.codeLen = 2;
  const tu = doc.resolve(f.get("ToUnicode"));
  dec.tuPending = tu instanceof Stream ? tu : null;
  // simple encoding
  for (let i = 0; i < 256; i++) dec.simple[i] = i >= 32 ? winChar(i) : "";
  const e = doc.resolve(f.get("Encoding"));
  if (e instanceof Name && e.v === "MacRomanEncoding") {
    const MAC = "ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø¿¡¬√ƒ≈∆«»… ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄€‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ";
    for (let i = 128; i < 256; i++) dec.simple[i] = MAC[i - 128] || "";
  }
  if (e instanceof Dict) {
    const diffs = doc.resolve(e.get("Differences"));
    if (Array.isArray(diffs)) { let code = 0; for (const d of diffs) { const v = doc.resolve(d); if (typeof v === "number") code = v; else if (v instanceof Name) { if (code < 256) dec.simple[code] = glyphToChar(v.v); code++; } } }
  }
  if (isType0) {
    const dk = doc.resolve(f.get("DescendantFonts"));
    const d0 = Array.isArray(dk) ? doc.resolve(dk[0]) : null;
    if (d0 instanceof Dict) {
      dec.dw = Number(doc.resolve(d0.get("DW"))) || 1000;
      const W = doc.resolve(d0.get("W"));
      if (Array.isArray(W)) {
        dec.cidW = new Map();
        for (let i = 0; i < W.length;) {
          const a = Number(doc.resolve(W[i])), nx = doc.resolve(W[i + 1]);
          if (Array.isArray(nx)) { nx.forEach((x, k) => dec.cidW.set(a + k, Number(doc.resolve(x)) || 0)); i += 2; }
          else { const b2 = Number(nx), wv = Number(doc.resolve(W[i + 2])); for (let c = a; c <= b2 && c - a < 65536; c++) dec.cidW.set(c, wv); i += 3; }
        }
      }
    }
  } else {
    const W = doc.resolve(f.get("Widths"));
    if (Array.isArray(W)) { dec.widths = W.map((x) => Number(doc.resolve(x)) || 0); dec.first = Number(doc.resolve(f.get("FirstChar"))) || 0; }
    if (sub instanceof Name && sub.v === "Type3") {
      const fm = doc.resolve(f.get("FontMatrix"));
      dec.type3 = Array.isArray(fm) ? Number(doc.resolve(fm[0])) || 0.001 : 0.001;
    }
  }
  return dec;
}
async function readyDecoder(doc, dec) {
  if (dec.tuPending) {
    try { const t = parseToUnicode(latin1(await doc.streamData(dec.tuPending))); dec.map = t.map; if (dec.codeLen === 1 && t.codeLen === 2) dec.codeLen = 2; } catch {}
    dec.tuPending = null;
  }
  return dec;
}
// Decode string bytes with a font: [{ text, width (1/1000 em), space }]
function decodeStr(dec, bytes) {
  const out = [];
  const L = dec.codeLen;
  for (let i = 0; i + L <= bytes.length; i += L) {
    const code = L === 2 ? (bytes[i] << 8) | bytes[i + 1] : bytes[i];
    let t = dec.map ? dec.map.get(code) : undefined;
    if (t === undefined) t = L === 1 ? dec.simple[code] : "";
    let wv = L === 2 ? (dec.cidW?.get(code) ?? dec.dw) : dec.widths ? dec.widths[code - dec.first] ?? 500 : 500;
    if (dec.type3) wv = wv * dec.type3 * 1000;
    out.push({ text: t || "", width: wv, space: L === 1 && code === 32 });
  }
  return out;
}

// Extract text from page i: a string with line breaks.
export async function pageText(doc, i) {
  const p = doc.pages[i];
  const res = doc.resolve(p.dict.get("Resources") ?? p.inherited.Resources);
  return (await runText(doc, await pageContent(doc, i), res, 0)).join("").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
async function runText(doc, bytes, res, depth) {
  const out = [];
  const fonts = new Map();
  const fontDict = res instanceof Dict ? doc.resolve(res.get("Font")) : null;
  const xobjs = res instanceof Dict ? doc.resolve(res.get("XObject")) : null;
  let tm = [1, 0, 0, 1, 0, 0], lm = [1, 0, 0, 1, 0, 0];
  let font = null, fs = 12, tc = 0, tw = 0, th = 1, tl = 0;
  let lastY = null, lastX = null;
  const gstack = [];
  const nl = () => { if (out.length && !out[out.length - 1].endsWith("\n")) out.push("\n"); };
  const show = (bytes, adj = 0) => {
    if (!font) return;
    const scale = Math.hypot(tm[2], tm[3]) || 1;
    const size = fs * scale;
    const x = tm[4], y = tm[5];
    if (lastY !== null) {
      if (Math.abs(y - lastY) > size * 0.5) { nl(); if (Math.abs(y - lastY) > size * 2.2) out.push("\n"); }
      else if (x - lastX > size * 0.15) out.push(" ");
    }
    for (const g of decodeStr(font, bytes)) {
      out.push(g.text);
      const adv = ((g.width / 1000) * fs + tc + (g.space ? tw : 0)) * th;
      tm = [tm[0], tm[1], tm[2], tm[3], tm[4] + adv * tm[0], tm[5] + adv * tm[1]];
    }
    lastX = tm[4]; lastY = tm[5];
  };
  for (const { op, args } of contentOps(bytes)) {
    switch (op) {
      case "BT": tm = [1, 0, 0, 1, 0, 0]; lm = tm; break;
      case "Tf": {
        const nm = args[0]?.name; fs = Number(args[1]) || fs;
        if (nm && fontDict instanceof Dict) {
          if (!fonts.has(nm)) fonts.set(nm, await readyDecoder(doc, fontDecoder(doc, fontDict.get(nm))));
          font = fonts.get(nm);
        }
        break;
      }
      case "Tc": tc = Number(args[0]) || 0; break;
      case "Tw": tw = Number(args[0]) || 0; break;
      case "Tz": th = (Number(args[0]) || 100) / 100; break;
      case "TL": tl = Number(args[0]) || 0; break;
      case "Td": case "TD": {
        const tx = Number(args[0]) || 0, ty = Number(args[1]) || 0;
        if (op === "TD") tl = -ty;
        lm = mmul([1, 0, 0, 1, tx, ty], lm); tm = lm; break;
      }
      case "Tm": lm = args.slice(0, 6).map(Number); tm = lm; break;
      case "T*": lm = mmul([1, 0, 0, 1, 0, -tl], lm); tm = lm; break;
      case "Tj": if (args[0]?.str) show(args[0].str); break;
      case "'": lm = mmul([1, 0, 0, 1, 0, -tl], lm); tm = lm; if (args[0]?.str) show(args[0].str); break;
      case '"': tw = Number(args[0]) || 0; tc = Number(args[1]) || 0; lm = mmul([1, 0, 0, 1, 0, -tl], lm); tm = lm; if (args[2]?.str) show(args[2].str); break;
      case "TJ":
        if (Array.isArray(args[0])) for (const it of args[0]) {
          if (it && it.str) show(it.str);
          else if (typeof it === "number") {
            const adv = (-it / 1000) * fs * th;
            tm = [tm[0], tm[1], tm[2], tm[3], tm[4] + adv * tm[0], tm[5] + adv * tm[1]];
            if (-it > 180) { out.push(" "); lastX = tm[4]; }
          }
        }
        break;
      case "q": gstack.push(null); break;
      case "Q": gstack.pop(); break;
      case "Do":
        if (depth < 4 && xobjs instanceof Dict && args[0]?.name) {
          const x = doc.resolve(xobjs.get(args[0].name));
          if (x instanceof Stream && doc.resolve(x.dict.get("Subtype"))?.v === "Form") {
            try {
              const inner = await runText(doc, await doc.streamData(x), doc.resolve(x.dict.get("Resources")) || res, depth + 1);
              if (inner.length) { nl(); out.push(...inner); nl(); lastY = null; }
            } catch {}
          }
        }
        break;
    }
  }
  return out;
}
export async function extractText(doc, onPage) {
  const pages = [];
  for (let i = 0; i < doc.pages.length; i++) {
    let t = "";
    try { t = await pageText(doc, i); } catch { t = ""; }
    pages.push(t);
    if (onPage) onPage(i, t);
  }
  return pages;
}

export { PDFDoc };
