// Test EPUB generator (no deps; works in Node and in the browser).
//   import { makeEpub, makeZip, bigBookChapters } from "./epubgen.mjs";
//   const bytes = makeEpub({ title, chapters: [{ title, html }], ...options });
// Options cover the edge cases the reader has to survive: EPUB 3 nav (nested),
// EPUB 2 NCX only, no table of contents at all, right-to-left books, fixed
// layout, images and inline SVG, footnotes (same chapter and an endnotes
// chapter) and publisher CSS that would break the layout.
// Entries are STORED (no compression) so the generator stays tiny; real
// deflated EPUBs are covered by the browser itself.

const enc = new TextEncoder();
let CRC = null;
function crc32(bytes) {
  if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// files: [[name, string | Uint8Array]] -> Uint8Array (a valid zip, stored entries)
export function makeZip(files) {
  const locals = [], central = [];
  let off = 0;
  for (const [name, data] of files) {
    const nb = enc.encode(name);
    const body = typeof data === "string" ? enc.encode(data) : data;
    const crc = crc32(body);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x800, true); lh.setUint16(8, 0, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, body.length, true); lh.setUint32(22, body.length, true); lh.setUint16(26, nb.length, true);
    locals.push(new Uint8Array(lh.buffer), nb, body);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x800, true); ch.setUint16(10, 0, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, body.length, true); ch.setUint32(24, body.length, true); ch.setUint16(28, nb.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), nb);
    off += 30 + nb.length + body.length;
  }
  const cdSize = central.reduce((s, b) => s + b.length, 0);
  const eo = new DataView(new ArrayBuffer(22));
  eo.setUint32(0, 0x06054b50, true); eo.setUint16(8, files.length, true); eo.setUint16(10, files.length, true); eo.setUint32(12, cdSize, true); eo.setUint32(16, off, true);
  const parts = [...locals, ...central, new Uint8Array(eo.buffer)];
  const out = new Uint8Array(parts.reduce((s, b) => s + b.length, 0));
  let p = 0;
  for (const b of parts) { out.set(b, p); p += b.length; }
  return out;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// A 1x1 PNG (red) for image tests.
export const PNG = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0, 144, 119, 83, 222, 0, 0, 0, 12, 73, 68, 65, 84, 8, 215, 99, 248, 207, 192, 0, 0, 3, 1, 1, 0, 24, 221, 141, 176, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);

// chapters: [{ title, html, id?, sub?: [{ title, frag }] }]
export function makeEpub({ title = "Test Book", author = "Test Author", lang = "en", chapters = [], toc = "nav", rtl = false, fixed = false, images = false, css = "", bodyDir = "" } = {}) {
  const files = [["mimetype", "application/epub+zip"],
    ["META-INF/container.xml", `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`]];
  const items = [], refs = [];
  chapters.forEach((c, i) => {
    const id = c.id || "ch" + (i + 1);
    const dirAttr = bodyDir ? ` dir="${bodyDir}"` : "";
    files.push([`OEBPS/text/${id}.xhtml`, `<?xml version="1.0" encoding="utf-8"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}"${dirAttr}><head><title>${esc(c.title)}</title>${css ? `<style>${css}</style>` : ""}${fixed ? `<meta name="viewport" content="width=600, height=800"/>` : ""}</head><body${dirAttr}>${c.html}</body></html>`]);
    items.push(`<item id="${id}" href="text/${id}.xhtml" media-type="application/xhtml+xml"${images && i === 0 ? ' properties="svg"' : ""}/>`);
    refs.push(`<itemref idref="${id}"${c.linear === false ? ' linear="no"' : ""}/>`);
  });
  if (images) { files.push(["OEBPS/images/pic.png", PNG]); items.push(`<item id="pic" href="images/pic.png" media-type="image/png" properties="cover-image"/>`); }
  const navLi = (c, i) => `<li><a href="text/${c.id || "ch" + (i + 1)}.xhtml">${esc(c.title)}</a>${c.sub && c.sub.length ? `<ol>${c.sub.map((s) => `<li><a href="text/${c.id || "ch" + (i + 1)}.xhtml#${s.frag}">${esc(s.title)}</a></li>`).join("")}</ol>` : ""}</li>`;
  if (toc === "nav") {
    files.push(["OEBPS/nav.xhtml", `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="landmarks"><ol><li><a href="text/ch1.xhtml">Start</a></li></ol></nav><nav epub:type="toc"><h1>Contents</h1><ol>${chapters.map(navLi).join("")}</ol></nav></body></html>`]);
    items.push(`<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`);
  }
  if (toc === "ncx") {
    let n = 0;
    const np = (c, i) => `<navPoint id="np${++n}" playOrder="${n}"><navLabel><text>${esc(c.title)}</text></navLabel><content src="text/${c.id || "ch" + (i + 1)}.xhtml"/>${(c.sub || []).map((s) => `<navPoint id="np${++n}" playOrder="${n}"><navLabel><text>${esc(s.title)}</text></navLabel><content src="text/${c.id || "ch" + (i + 1)}.xhtml#${s.frag}"/></navPoint>`).join("")}</navPoint>`;
    files.push(["OEBPS/toc.ncx", `<?xml version="1.0" encoding="utf-8"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head/><docTitle><text>${esc(title)}</text></docTitle><navMap>${chapters.map(np).join("")}</navMap></ncx>`]);
    items.push(`<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`);
  }
  const fxl = fixed ? `<meta property="rendition:layout">pre-paginated</meta>` : "";
  files.push(["OEBPS/content.opf", `<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"${fixed ? ' prefix="rendition: http://www.idpf.org/vocab/rendition/#"' : ""}><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">test-${esc(title)}</dc:identifier><dc:title>${esc(title)}</dc:title><dc:creator>${esc(author)}</dc:creator><dc:language>${lang}</dc:language>${fxl}</metadata><manifest>${items.join("")}</manifest><spine${toc === "ncx" ? ' toc="ncx"' : ""}${rtl ? ' page-progression-direction="rtl"' : ""}>${refs.join("")}</spine></package>`]);
  return makeZip(files);
}

// Deterministic pseudo-prose: `words` words split into `chapters` chapters of
// paragraphs. War and Peace is ~587,000 words in 365 chapters.
export function bigBookChapters({ words = 587000, chapters = 365, seed = 7 } = {}) {
  const lex = "the of and to a in that he was it his with as had for on at by not be she which this from all were her but an they one so you said there what been would their who no when if more out up into could my them me then now man do some time only any very well about upon did over our more before old great little down day first prince andrew pierre natasha moscow war peace army count princess french russian battle life heart love thought eyes face hand looked".split(" ");
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const per = Math.ceil(words / chapters);
  const out = [];
  for (let c = 0; c < chapters; c++) {
    const paras = [];
    let left = per;
    while (left > 0) {
      const n = Math.min(left, 40 + Math.floor(rnd() * 120));
      const w = [];
      for (let i = 0; i < n; i++) w.push(lex[Math.floor(rnd() * lex.length)]);
      w[0] = w[0][0].toUpperCase() + w[0].slice(1);
      paras.push(`<p>${w.join(" ")}.</p>`);
      left -= n;
    }
    out.push({ title: `Chapter ${c + 1}`, html: `<h2>Chapter ${c + 1}</h2>${paras.join("")}` });
  }
  return out;
}

// The edge-case book used by tests/epub.test.mjs and the browser checks.
export function edgeCaseEpub(opts = {}) {
  return makeEpub({
    title: "Edge Cases", images: true, ...opts,
    chapters: [
      { title: "Pictures", html: `<h1>Pictures</h1><p>An image: <img src="../images/pic.png" alt="red dot"/></p><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="100" height="50" viewBox="0 0 100 50"><defs><circle id="dot" cx="10" cy="10" r="8"/></defs><use xlink:href="#dot"/><image xlink:href="../images/pic.png" width="10" height="10"/></svg><p>After the picture.</p>`, sub: [{ title: "Deep", frag: "deep" }] },
      { title: "Notes", html: `<h1 id="deep">Notes</h1><p>A claim<a epub:type="noteref" href="#n1" id="r1">1</a> and another<sup><a href="ch3.xhtml#e1">2</a></sup>.</p><aside epub:type="footnote" id="n1"><p>The first footnote.</p></aside><p style="white-space: nowrap; text-indent: -9999px; margin-left: 40em">Wide paragraph that must wrap inside the page.</p><table><tr>${Array.from({ length: 30 }, (_, i) => `<td>cell${i}</td>`).join("")}</tr></table>` },
      { title: "Endnotes", html: `<h1>Endnotes</h1><ol><li id="e1"><p>The endnote text. <a href="ch2.xhtml#r1">↩</a></p></li></ol>` },
    ],
  });
}
