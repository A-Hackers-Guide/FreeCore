// Minimal PDF reader/writer written for FreeTools: enough to merge, split,
// reorder and rotate pages, and to build PDFs from images. Runs entirely on
// the device. Reads classic and compressed (object stream / xref stream) PDFs
// by scanning objects directly, so slightly damaged files usually work too.
// Encrypted PDFs aren't supported.
//
//   const doc = await PDFDoc.load(uint8)      doc.pages.length
//   const bytes = await buildPDF([{ doc, index: 0, rotate: 90 }, ...])
//   const bytes = imagesToPDF([{ jpeg: uint8, width, height }], { page: "a4" })

import { inflateCapped } from "./guard.js";

export class Name { constructor(v) { this.v = v; } }
export class Ref { constructor(n, g = 0) { this.n = n; this.g = g; } }
export class Str { constructor(bytes, hex = false) { this.bytes = bytes; this.hex = hex; } text() { return decodePdfString(this.bytes); } }
export class Dict {
  constructor(entries) { this.m = new Map(entries || []); }
  get(k) { return this.m.get(k); }
  set(k, v) { this.m.set(k, v); return this; }
  has(k) { return this.m.has(k); }
  delete(k) { this.m.delete(k); }
}
export class Stream { constructor(dict, data) { this.dict = dict; this.data = data; } }
const N = (v) => new Name(v);

/* ------------------------------------------------------------------ lexer */
const WS = new Set([0, 9, 10, 12, 13, 32]);
const DELIM = new Set([40, 41, 60, 62, 91, 93, 123, 125, 47, 37]);
const isWS = (c) => WS.has(c);
const isRegular = (c) => c !== undefined && !WS.has(c) && !DELIM.has(c);

class Lexer {
  constructor(b) { this.b = b; this.p = 0; }
  skip() {
    const b = this.b;
    for (;;) {
      while (this.p < b.length && isWS(b[this.p])) this.p++;
      if (b[this.p] === 37) { while (this.p < b.length && b[this.p] !== 10 && b[this.p] !== 13) this.p++; } else break;
    }
  }
  word() { const s = this.p; while (isRegular(this.b[this.p])) this.p++; return latin1(this.b.subarray(s, this.p)); }
  peekWord() { const p = this.p; this.skip(); const w = this.word(); this.p = p; return w; }
  value() {
    this.skip();
    const b = this.b, c = b[this.p];
    if (c === undefined) throw new Error("Unexpected end of PDF");
    if (c === 60 && b[this.p + 1] === 60) {
      this.p += 2;
      const d = new Dict();
      for (;;) {
        this.skip();
        if (b[this.p] === 62 && b[this.p + 1] === 62) { this.p += 2; return d; }
        const k = this.value();
        if (!(k instanceof Name)) throw new Error("Bad dictionary key");
        d.set(k.v, this.value());
      }
    }
    if (c === 60) {
      const s = ++this.p;
      while (this.p < b.length && b[this.p] !== 62) this.p++;
      const hex = latin1(b.subarray(s, this.p++)).replace(/[^0-9a-fA-F]/g, "");
      const h = hex.length % 2 ? hex + "0" : hex;
      const out = new Uint8Array(h.length / 2);
      for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
      return new Str(out, true);
    }
    if (c === 91) {
      this.p++;
      const a = [];
      for (;;) { this.skip(); if (b[this.p] === 93) { this.p++; return a; } a.push(this.value()); }
    }
    if (c === 40) return this.literal();
    if (c === 47) {
      this.p++;
      const w = this.word();
      return N(w.replace(/#([0-9a-fA-F]{2})/g, (_, x) => String.fromCharCode(parseInt(x, 16))));
    }
    if ((c >= 48 && c <= 57) || c === 43 || c === 45 || c === 46) {
      const w = this.word();
      const num = parseFloat(w);
      if (/^\d+$/.test(w)) {
        // "12 0 R" is a reference.
        const save = this.p;
        this.skip();
        const g = this.word();
        if (/^\d+$/.test(g)) { this.skip(); if (this.b[this.p] === 82 && !isRegular(this.b[this.p + 1])) { this.p++; return new Ref(+w, +g); } }
        this.p = save;
      }
      return Number.isFinite(num) ? num : 0;
    }
    const w = this.word();
    if (w === "true") return true;
    if (w === "false") return false;
    if (w === "null") return null;
    if (!w) { this.p++; return null; } // stray delimiter: skip it
    return { keyword: w };
  }
  literal() {
    const b = this.b, out = [];
    let depth = 1;
    this.p++;
    while (this.p < b.length) {
      let c = b[this.p++];
      if (c === 92) {
        c = b[this.p++];
        const map = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12, 40: 40, 41: 41, 92: 92 };
        if (map[c] !== undefined) out.push(map[c]);
        else if (c >= 48 && c <= 55) {
          let v = c - 48;
          for (let i = 0; i < 2 && b[this.p] >= 48 && b[this.p] <= 55; i++) v = v * 8 + (b[this.p++] - 48);
          out.push(v & 255);
        } else if (c === 13) { if (b[this.p] === 10) this.p++; }
        else if (c !== 10) out.push(c);
        continue;
      }
      if (c === 40) depth++;
      else if (c === 41 && --depth === 0) break;
      out.push(c);
    }
    return new Str(new Uint8Array(out));
  }
}
const latin1 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return s; };
export function decodePdfString(b) {
  if (b[0] === 0xfe && b[1] === 0xff) { let s = ""; for (let i = 2; i + 1 < b.length; i += 2) s += String.fromCharCode((b[i] << 8) | b[i + 1]); return s; }
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return new TextDecoder().decode(b.subarray(3));
  return latin1(b);
}

/* ------------------------------------------------------------ inflate */
// One stream may unpack to at most MAX_STREAM bytes, so a tiny "deflate bomb" in a PDF from elsewhere is
// refused instead of filling the memory (a 600 dpi full-colour scanned page is about 100 MB).
export const MAX_STREAM = 256 * 1024 * 1024;
export async function inflate(bytes, max = MAX_STREAM) {
  // lenient: trailing junk after the deflate data is common in real PDFs, so keep what was decoded.
  return inflateCapped(bytes, "deflate", max, { what: "A part of this PDF", lenient: true });
}

/* ------------------------------------------------------------- the reader */
let docSeq = 0;
export class PDFDoc {
  constructor(bytes) { this.bytes = bytes; this.objects = new Map(); this.id = ++docSeq; this.trailer = new Dict(); }
  static async load(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    const doc = new PDFDoc(bytes);
    await doc.scan();
    return doc;
  }
  async scan() {
    const b = this.bytes, s = latin1(b);
    if (!s.slice(0, 1024).includes("%PDF-")) throw new Error("That isn't a PDF file.");
    // Bounded repeats and "not after a digit": a long run of digits in a file can't make this scan quadratic.
    const re = /(?<!\d)(\d{1,10})\s{1,32}(\d{1,5})\s{1,32}obj\b/g;
    let m;
    const streams = [];
    // First "endstream" at or after p, remembered: thousands of streams without one can't rescan the file each time.
    let endFrom = -1, endAt = -1;
    const nextEnd = (p) => {
      if (endFrom >= 0 && p >= endFrom && (endAt < 0 || p <= endAt)) return endAt;
      endFrom = p; endAt = s.indexOf("endstream", p);
      return endAt;
    };
    // Objects that fail to parse are skipped, but the bytes read on them are counted: a file built from
    // thousands of unterminated objects (each read to the end of the file) stops early instead of hanging.
    let wasted = 0;
    const budget = 16 * b.length + (1 << 20);
    while ((m = re.exec(s))) {
      const lx = new Lexer(b);
      try {
        lx.p = m.index + m[0].length;
        let v = lx.value();
        lx.skip();
        if (latin1(b.subarray(lx.p, lx.p + 6)) === "stream" && v instanceof Dict) {
          let p = lx.p + 6;
          if (b[p] === 13) p++;
          if (b[p] === 10) p++;
          let len = v.get("Length");
          let end = -1;
          if (typeof len === "number" && p + len <= b.length) {
            const after = latin1(b.subarray(p + len, p + len + 20));
            if (/^\s*endstream/.test(after)) end = p + len;
          }
          if (end < 0) {
            end = nextEnd(p);
            if (end < 0) end = b.length;
            let e = end;
            if (b[e - 1] === 10) e--;
            if (b[e - 1] === 13) e--;
            end = e;
          }
          v = new Stream(v, b.subarray(p, end));
          lx.p = end;
          const es = nextEnd(end);
          if (es >= 0) lx.p = es + 9;
          streams.push(v);
        }
        this.objects.set(+m[1], v);
        re.lastIndex = Math.max(re.lastIndex, lx.p);
      } catch { /* not a real object here; keep scanning */ wasted += Math.max(0, lx.p - m.index); if (wasted > budget) break; }
    }
    // Trailers (classic) and xref streams both carry /Root.
    const tr = /trailer\s*<</g;
    while ((m = tr.exec(s))) { const lx = new Lexer(b); try { lx.p = m.index + 7; const d = lx.value(); if (d instanceof Dict) for (const [k, v] of d.m) this.trailer.set(k, v); } catch { wasted += Math.max(0, lx.p - m.index); if (wasted > budget) break; } }
    for (const st of streams) {
      const t = st.dict.get("Type");
      if (t instanceof Name && t.v === "XRef") for (const k of ["Root", "Info", "Encrypt", "ID"]) if (st.dict.has(k)) this.trailer.set(k, st.dict.get(k));
    }
    if (this.trailer.has("Encrypt")) throw new Error("This PDF is encrypted (password-protected). Remove the password first.");
    // Objects packed inside object streams.
    for (const st of streams) {
      const t = st.dict.get("Type");
      if (!(t instanceof Name) || t.v !== "ObjStm") continue;
      try {
        const data = await this.streamData(st);
        const n = this.resolve(st.dict.get("N")), first = this.resolve(st.dict.get("First"));
        const lx = new Lexer(data);
        const pairs = [];
        for (let i = 0; i < n; i++) { const num = lx.value(), off = lx.value(); pairs.push([num, off]); }
        for (const [num, off] of pairs) {
          if (this.objects.has(num)) continue;
          lx.p = first + off;
          this.objects.set(num, lx.value());
        }
      } catch {}
    }
    if (!this.trailer.has("Root")) {
      // No trailer found: look for the catalog directly.
      for (const [num, v] of this.objects) if (v instanceof Dict && v.get("Type") instanceof Name && v.get("Type").v === "Catalog") { this.trailer.set("Root", new Ref(num)); break; }
    }
    this.pages = this.collectPages();
    if (!this.pages.length) throw new Error("Couldn't find any pages in this PDF.");
  }
  resolve(v, depth = 0) {
    while (v instanceof Ref && depth++ < 32) v = this.objects.get(v.n);
    return v === undefined ? null : v;
  }
  async streamData(st) {
    let f = this.resolve(st.dict.get("Filter"));
    if (Array.isArray(f)) f = f.length === 1 ? this.resolve(f[0]) : f;
    if (!f) return st.data;
    if (f instanceof Name && f.v === "FlateDecode") {
      const parms = this.resolve(st.dict.get("DecodeParms"));
      const out = await inflate(st.data);
      const pred = parms instanceof Dict ? this.resolve(parms.get("Predictor")) : 1;
      if (pred >= 10) return unpredictPNG(out, this.resolve(parms.get("Columns")) || 1, this.resolve(parms.get("Colors")) || 1, this.resolve(parms.get("BitsPerComponent")) || 8);
      if (pred === 2) throw new Error("Unsupported predictor (TIFF)");
      return out;
    }
    throw new Error("Unsupported stream filter");
  }
  collectPages() {
    const root = this.resolve(this.trailer.get("Root"));
    if (!(root instanceof Dict)) return [];
    const pages = [];
    const seen = new Set();
    const walk = (ref, inherited) => {
      const node = this.resolve(ref);
      if (!(node instanceof Dict) || (ref instanceof Ref && seen.has(ref.n))) return;
      if (ref instanceof Ref) seen.add(ref.n);
      const inh = { ...inherited };
      for (const k of ["Resources", "MediaBox", "CropBox", "Rotate"]) if (node.has(k)) inh[k] = node.get(k);
      const type = this.resolve(node.get("Type"));
      const kids = this.resolve(node.get("Kids"));
      if ((type instanceof Name && type.v === "Pages") || (Array.isArray(kids) && !(type instanceof Name && type.v === "Page"))) {
        for (const k of kids || []) walk(k, inh);
      } else pages.push({ ref, dict: node, inherited: inh });
    };
    walk(root.get("Pages"), {});
    return pages;
  }
  pageInfo(i) {
    const p = this.pages[i];
    const box = this.resolve(p.inherited.CropBox || p.inherited.MediaBox) || [0, 0, 612, 792];
    const nums = (Array.isArray(box) ? box : [0, 0, 612, 792]).map((x) => Number(this.resolve(x)) || 0);
    return { width: Math.abs(nums[2] - nums[0]), height: Math.abs(nums[3] - nums[1]), rotate: ((Number(this.resolve(p.inherited.Rotate)) || 0) % 360 + 360) % 360 };
  }
  info() {
    const i = this.resolve(this.trailer.get("Info"));
    const out = {};
    if (i instanceof Dict) for (const [k, v] of i.m) { const r = this.resolve(v); if (r instanceof Str) out[k] = r.text(); }
    return out;
  }
}
export function unpredictPNG(data, columns, colors = 1, bpc = 8) {
  // Values from the file: keep them sane so a bogus /Columns can't allocate gigabytes.
  columns = Math.max(1, Math.min(Math.floor(Number(columns)) || 1, data.length || 1));
  colors = Math.max(1, Math.min(Math.floor(Number(colors)) || 1, 32));
  bpc = [1, 2, 4, 8, 16].includes(Number(bpc)) ? Number(bpc) : 8;
  const bytesRow = Math.ceil((columns * colors * bpc) / 8), bpp = Math.max(1, Math.floor((colors * bpc) / 8));
  columns = bytesRow;
  const rowLen = columns + 1, rows = Math.floor(data.length / rowLen);
  const out = new Uint8Array(rows * columns);
  let prev = new Uint8Array(columns);
  for (let r = 0; r < rows; r++) {
    const f = data[r * rowLen], row = data.subarray(r * rowLen + 1, r * rowLen + 1 + columns), cur = new Uint8Array(columns);
    for (let i = 0; i < columns; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let x = row[i];
      if (f === 1) x += a; else if (f === 2) x += b; else if (f === 3) x += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); x += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = x & 255;
    }
    out.set(cur, r * columns);
    prev = cur;
  }
  return out;
}

/* ------------------------------------------------------------- the writer */
const enc = new TextEncoder();
function serialize(v, out) {
  if (v === null || v === undefined) out.push("null");
  else if (v === true || v === false) out.push(String(v));
  else if (typeof v === "number") out.push(Number.isInteger(v) ? String(v) : String(+v.toFixed(6)));
  else if (v instanceof Name) out.push("/" + v.v.replace(/[^\x21-\x7e]|[#()<>[\]{}/%]/g, (c) => "#" + c.charCodeAt(0).toString(16).padStart(2, "0")));
  else if (v instanceof Ref) out.push(`${v.n} ${v.g} R`);
  else if (v instanceof Str) { let h = "<"; for (const x of v.bytes) h += x.toString(16).padStart(2, "0"); out.push(h + ">"); }
  else if (Array.isArray(v)) { out.push("["); v.forEach((x, i) => { if (i) out.push(" "); serialize(x, out); }); out.push("]"); }
  else if (v instanceof Dict) { out.push("<<"); for (const [k, x] of v.m) { out.push("/" + k + " "); serialize(x, out); out.push("\n"); } out.push(">>"); }
  else if (v && v.keyword) out.push(v.keyword);
  else out.push("null");
}
export class PDFWriter {
  constructor() { this.objs = []; }
  alloc() { this.objs.push(undefined); return new Ref(this.objs.length); }
  set(ref, v) { this.objs[ref.n - 1] = v; }
  add(v) { const r = this.alloc(); this.set(r, v); return r; }
  build(rootRef, info) {
    const chunks = [];
    let len = 0;
    const push = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; chunks.push(b); len += b.length; };
    push("%PDF-1.7\n");
    push(new Uint8Array([37, 0xe2, 0xe3, 0xcf, 0xd3, 10]));
    const offsets = [];
    this.objs.forEach((v, i) => {
      offsets.push(len);
      push(`${i + 1} 0 obj\n`);
      const parts = [];
      if (v instanceof Stream) {
        const d = new Dict(v.dict.m);
        d.set("Length", v.data.length);
        serialize(d, parts);
        push(parts.join("") + "\nstream\n");
        push(v.data);
        push("\nendstream\nendobj\n");
      } else { serialize(v ?? null, parts); push(parts.join("") + "\nendobj\n"); }
    });
    const xref = len;
    let x = `xref\n0 ${this.objs.length + 1}\n0000000000 65535 f \n`;
    for (const o of offsets) x += String(o).padStart(10, "0") + " 00000 n \n";
    const tr = new Dict([["Size", this.objs.length + 1], ["Root", rootRef]]);
    if (info) tr.set("Info", info);
    const parts = [];
    serialize(tr, parts);
    push(x + "trailer\n" + parts.join("") + `\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(len);
    let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }
}
export const pdfString = (s) => {
  if (/^[\x20-\x7e]*$/.test(s)) return new Str(enc.encode(s));
  const b = [0xfe, 0xff];
  // UTF-16BE code units (characters outside the BMP become surrogate pairs).
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b.push(c >> 8, c & 255); }
  return new Str(new Uint8Array(b));
};

// Overlays are drawn in "visual" coordinates: origin at the bottom-left of the
// page as it is displayed (after /Rotate), x right, y up, in points.
// Returns the cm matrix [a b c d e f] that maps visual → user space.
export function overlayMatrix(rot, box) {
  const [x0, y0, x1, y1] = box, W = x1 - x0, H = y1 - y0;
  rot = ((rot % 360) + 360) % 360;
  if (rot === 90) return [0, 1, -1, 0, x0 + W, y0];
  if (rot === 180) return [-1, 0, 0, -1, x0 + W, y0 + H];
  if (rot === 270) return [0, -1, 1, 0, x0, y0 + H];
  return [1, 0, 0, 1, x0, y0];
}
export const visualSize = (rot, box) => { const W = box[2] - box[0], H = box[3] - box[1]; return rot % 180 ? [H, W] : [W, H]; };
const normBox = (nums) => [Math.min(nums[0], nums[2]), Math.min(nums[1], nums[3]), Math.max(nums[0], nums[2]), Math.max(nums[1], nums[3])];

// Build a new PDF from pages of loaded documents: [{ doc, index, rotate, overlay? }].
// overlay: { ops, resources: { Font: { name: Dict }, XObject: { name: Stream }, ExtGState: { name: Dict } } }
//   or a function ({ index, width, height, rotate }) => that object (width/height = visual page size).
// acroForm: { doc, value } copies a form dictionary into the new catalog (fields keep working).
export function buildPDF(items, { title, author, subject, keywords, producer = "FreeTools", acroForm } = {}) {
  const w = new PDFWriter();
  const catalog = w.alloc(), pagesRef = w.alloc();
  const map = new Map(); // "docId:num" → new Ref
  const pageRefs = new Map(); // "docId:num" of page objects in the output → new Ref
  const outPages = items.map((it) => { const r = w.alloc(); const src = it.doc.pages[it.index]; if (src.ref instanceof Ref) pageRefs.set(it.doc.id + ":" + src.ref.n, r); return r; });
  let qRef = null;
  // Objects made for overlays (fonts, images, opacity) are added once and shared.
  const extCache = new Map();
  const ext = (v) => {
    if (v instanceof Stream) {
      if (extCache.has(v)) return extCache.get(v);
      const r = w.alloc(); extCache.set(v, r);
      w.set(r, new Stream(ext(v.dict), v.data));
      return r;
    }
    if (v instanceof Dict) { const d = new Dict(); for (const [k, x] of v.m) d.set(k, ext(x)); return d; }
    if (Array.isArray(v)) return v.map(ext);
    return v;
  };
  const copy = (doc, v) => {
    if (v instanceof Ref) {
      const key = doc.id + ":" + v.n;
      if (pageRefs.has(key)) return pageRefs.get(key);
      if (map.has(key)) return map.get(key);
      const target = doc.objects.get(v.n);
      if (target === undefined) return null;
      const t = target instanceof Dict ? doc.resolve(target.get("Type")) : null;
      if (t instanceof Name && (t.v === "Page" || t.v === "Pages")) return null; // a page we don't include
      const r = w.alloc();
      map.set(key, r);
      w.set(r, copy(doc, target));
      return r;
    }
    if (Array.isArray(v)) return v.map((x) => copy(doc, x));
    if (v instanceof Stream) return new Stream(copy(doc, v.dict), v.data);
    if (v instanceof Dict) { const d = new Dict(); for (const [k, x] of v.m) d.set(k, copy(doc, x)); return d; }
    return v;
  };
  items.forEach((it, i) => {
    const src = it.doc.pages[it.index];
    const d = new Dict();
    for (const [k, x] of src.dict.m) if (k !== "Parent" && k !== "Rotate" && k !== "StructParents") d.set(k, x);
    for (const k of ["Resources", "MediaBox", "CropBox"]) if (!d.has(k) && src.inherited[k] !== undefined) d.set(k, src.inherited[k]);
    if (!d.has("MediaBox")) d.set("MediaBox", [0, 0, 612, 792]);
    const copied = copy(it.doc, d);
    copied.set("Type", N("Page"));
    copied.set("Parent", pagesRef);
    const rot = (((Number(it.doc.resolve(src.inherited.Rotate)) || 0) + (it.rotate || 0)) % 360 + 360) % 360;
    if (rot) copied.set("Rotate", rot);
    if (it.overlay) addOverlay(it, copied, rot, i);
    w.set(outPages[i], copied);
  });
  function addOverlay(it, page, rot, i) {
    const raw = it.doc.resolve(page.get("CropBox")) || it.doc.resolve(page.get("MediaBox"));
    const box = normBox((Array.isArray(raw) ? raw : [0, 0, 612, 792]).map((x) => Number(it.doc.resolve(x)) || 0));
    const [vw, vh] = visualSize(rot, box);
    const ov = typeof it.overlay === "function" ? it.overlay({ index: i, width: vw, height: vh, rotate: rot }) : it.overlay;
    if (!ov || !ov.ops) return;
    const getW = (v) => (v instanceof Ref ? w.objs[v.n - 1] : v);
    const res0 = getW(page.get("Resources"));
    const res = new Dict(res0 instanceof Dict ? res0.m : []);
    for (const [cat, entries] of Object.entries(ov.resources || {})) {
      const sub0 = getW(res.get(cat));
      const sub = new Dict(sub0 instanceof Dict ? sub0.m : []);
      for (const [name, val] of Object.entries(entries)) sub.set(name, ext(val));
      res.set(cat, sub);
    }
    page.set("Resources", res);
    const orig = page.get("Contents");
    const o = getW(orig);
    const list = Array.isArray(o) ? o : orig ? [orig] : [];
    if (!qRef) qRef = w.add(new Stream(new Dict(), enc.encode("q\n")));
    const m = overlayMatrix(rot, box).map((x) => +x.toFixed(4)).join(" ");
    page.set("Contents", [qRef, ...list, w.add(new Stream(new Dict(), enc.encode(`\nQ\nq ${m} cm\n${ov.ops}\nQ\n`)))]);
  }
  w.set(pagesRef, new Dict([["Type", N("Pages")], ["Kids", outPages], ["Count", outPages.length]]));
  const cat = new Dict([["Type", N("Catalog")], ["Pages", pagesRef]]);
  if (acroForm && acroForm.value) cat.set("AcroForm", copy(acroForm.doc, acroForm.value));
  w.set(catalog, cat);
  const meta = [["Producer", pdfString(producer)]];
  for (const [k, v] of [["Title", title], ["Author", author], ["Subject", subject], ["Keywords", keywords]]) if (v) meta.push([k, pdfString(v)]);
  const info = w.add(new Dict(meta));
  return w.build(catalog, info);
}

export const PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792], legal: [612, 1008], a5: [419.53, 595.28], a3: [841.89, 1190.55] };
// images: [{ jpeg: Uint8Array, width, height }] (JPEG data, e.g. from canvas.toBlob("image/jpeg")).
// page: "fit" (page = image size at `dpi`) or a PAGE_SIZES key; margin in points; orientation auto/portrait/landscape.
export function imagesToPDF(images, { page = "fit", margin = 0, orientation = "auto", dpi = 96, title } = {}) {
  const w = new PDFWriter();
  const catalog = w.alloc(), pagesRef = w.alloc();
  const kids = [];
  images.forEach((img) => {
    const iw = (img.width * 72) / dpi, ih = (img.height * 72) / dpi;
    let pw, ph;
    if (page === "fit") { pw = iw + margin * 2; ph = ih + margin * 2; }
    else {
      [pw, ph] = PAGE_SIZES[page] || PAGE_SIZES.a4;
      const land = orientation === "landscape" || (orientation === "auto" && img.width > img.height);
      if (land) [pw, ph] = [ph, pw];
    }
    const s = Math.min((pw - margin * 2) / iw, (ph - margin * 2) / ih, page === "fit" ? 1 : Infinity);
    const dw = iw * s, dh = ih * s, x = (pw - dw) / 2, y = (ph - dh) / 2;
    const im = w.add(new Stream(new Dict([["Type", N("XObject")], ["Subtype", N("Image")], ["Width", img.width], ["Height", img.height],
      ["ColorSpace", N("DeviceRGB")], ["BitsPerComponent", 8], ["Filter", N("DCTDecode")]]), img.jpeg));
    const content = w.add(new Stream(new Dict(), enc.encode(`q ${+dw.toFixed(3)} 0 0 ${+dh.toFixed(3)} ${+x.toFixed(3)} ${+y.toFixed(3)} cm /Im0 Do Q`)));
    kids.push(w.add(new Dict([["Type", N("Page")], ["Parent", pagesRef], ["MediaBox", [0, 0, +pw.toFixed(2), +ph.toFixed(2)]],
      ["Resources", new Dict([["XObject", new Dict([["Im0", im]])]])], ["Contents", content]])));
  });
  w.set(pagesRef, new Dict([["Type", N("Pages")], ["Kids", kids], ["Count", kids.length]]));
  w.set(catalog, new Dict([["Type", N("Catalog")], ["Pages", pagesRef]]));
  const info = w.add(new Dict([["Producer", pdfString("FreeTools")], ...(title ? [["Title", pdfString(title)]] : [])]));
  return w.build(catalog, info);
}

// Parse a page list like "1-3, 5, 8-" (1-based, inclusive) into 0-based indexes.
export function parseRanges(text, count) {
  const out = [];
  // "1 - 3" and "1–3" (en dash) mean the same as "1-3".
  const norm = String(text).replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\s*-\s*/g, "-");
  for (const part of norm.split(/[,;\s]+/).filter(Boolean)) {
    const m = /^(\d*)\s*-\s*(\d*)$/.exec(part);
    if (m) {
      const a = m[1] ? +m[1] : 1, b = m[2] ? +m[2] : count;
      if (a < 1 || b > count || a > b) throw new Error(`"${part}" is outside pages 1-${count}`);
      for (let i = a; i <= b; i++) out.push(i - 1);
    } else if (/^\d+$/.test(part)) {
      const n = +part;
      if (n < 1 || n > count) throw new Error(`There's no page ${n} (1-${count})`);
      out.push(n - 1);
    } else throw new Error(`Can't read "${part}". Use e.g. 1-3, 5, 8-`);
  }
  return out;
}
