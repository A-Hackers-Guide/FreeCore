// FreeBooks: more book formats.
//   FB2 / FB2.ZIP   FictionBook 2 (popular in Eastern Europe): converted to a chapter book like HTML.
//   CBZ             comic archives: a zip of page images, shown by pages.js.
//   PDF             shown by the browser's own PDF viewer (pages.js); here we only read title/author/page count.
// Everything runs on the device.
import { openZip } from "./zip.js";
import { memoryBook, esc, decodeText, imageType, pictureUrl } from "./formats.js";

const byTag = (root, name) => Array.from(root.getElementsByTagNameNS("*", name));
const first = (root, name) => byTag(root, name)[0] || null;
const txt = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");

/* ----------------------------------------------------------------- FB2 */

export async function decodeXml(blob) {
  const head = await blob.slice(0, 200).text();
  const enc = (/encoding=["']([\w-]+)["']/i.exec(head) || [])[1];
  if (enc && !/utf-?8/i.test(enc)) {
    try { return new TextDecoder(enc).decode(await blob.arrayBuffer()); } catch {}
  }
  return decodeText(blob);
}

const XLINK = "http://www.w3.org/1999/xlink";
const hrefOf = (el) => el.getAttributeNS(XLINK, "href") || el.getAttribute("l:href") || el.getAttribute("xlink:href") || el.getAttribute("href") || "";

export function fb2ToBook(xml, fileTitle = "Untitled") {
  const d = new DOMParser().parseFromString(xml, "application/xml");
  if (d.getElementsByTagName("parsererror").length) throw new Error("This FB2 file couldn't be read (broken XML).");
  const ti = first(d, "title-info");
  const au = ti ? first(ti, "author") : null;
  const name = au ? [txt(first(au, "first-name")), txt(first(au, "middle-name")), txt(first(au, "last-name"))].filter(Boolean).join(" ") || txt(first(au, "nickname")) : "";
  const meta = {
    title: (ti && txt(first(ti, "book-title"))) || fileTitle,
    author: name,
    lang: ti ? txt(first(ti, "lang")) : "",
    description: ti ? txt(first(ti, "annotation")) : "",
    subjects: ti ? byTag(ti, "genre").map(txt).filter(Boolean).map((g) => g.replace(/_/g, " ")) : [],
    publisher: txt(first(d, "publisher")),
    date: ti ? txt(first(ti, "date")) : "",
  };
  const seq = ti ? first(ti, "sequence") : null;
  if (seq) { meta.series = seq.getAttribute("name") || ""; meta.number = seq.getAttribute("number") || ""; }

  // Embedded images (base64 <binary>) become blob: URLs, revoked on close().
  const imgs = new Map(), urls = [];
  let cover = null;
  for (const b of byTag(d, "binary")) {
    try {
      const bin = atob(b.textContent.replace(/\s+/g, ""));
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      // The declared type comes from the file: only picture types are used (SVG as a data: URL).
      const type = imageType(b.getAttribute("content-type") || "", "");
      const blob = new Blob([u8], { type });
      const u = pictureUrl(u8, type);
      urls.push(u);
      imgs.set(b.getAttribute("id"), { u, blob });
    } catch {}
  }
  const cp = ti ? first(ti, "coverpage") : null;
  if (cp) { const im = first(cp, "image"); const ref = im && hrefOf(im).replace(/^#/, ""); if (ref && imgs.has(ref)) cover = imgs.get(ref).blob; }

  const conv = (el, depth) => {
    let out = "";
    for (const n of Array.from(el.childNodes)) {
      if (n.nodeType === 3) { out += esc(n.data); continue; }
      if (n.nodeType !== 1) continue;
      const t = n.localName;
      const id = n.getAttribute("id") ? ` id="${esc(n.getAttribute("id"))}"` : "";
      const inner = () => conv(n, depth);
      const hn = (k) => Math.min(6, depth + k);
      switch (t) {
        case "p": out += `<p${id}>${inner()}</p>`; break;
        case "v": out += `<p${id} class="noindent">${inner()}</p>`; break;
        case "emphasis": out += `<em>${inner()}</em>`; break;
        case "strong": out += `<strong>${inner()}</strong>`; break;
        case "strikethrough": out += `<del>${inner()}</del>`; break;
        case "sub": out += `<sub>${inner()}</sub>`; break;
        case "sup": out += `<sup>${inner()}</sup>`; break;
        case "code": out += `<code>${inner()}</code>`; break;
        case "empty-line": out += "<br>"; break;
        case "title": out += `<h${hn(1)}${id}>${inner().replace(/<\/?p[^>]*>/g, " ").trim()}</h${hn(1)}>`; break;
        case "subtitle": out += `<h${hn(2)}${id}>${inner()}</h${hn(2)}>`; break;
        case "epigraph": out += `<blockquote class="epigraph"${id}>${inner()}</blockquote>`; break;
        case "cite": out += `<blockquote${id}>${inner()}</blockquote>`; break;
        case "text-author": out += `<p class="right">${inner()}</p>`; break;
        case "poem": out += `<div class="poem"${id}>${inner()}</div>`; break;
        case "stanza": out += `<div class="stanza">${inner()}</div>`; break;
        case "section": out += `<section${id}>${conv(n, depth + 1)}</section>`; break;
        case "image": { const im = imgs.get(hrefOf(n).replace(/^#/, "")); if (im) out += `<img src="${im.u}" alt="${esc(n.getAttribute("alt") || "")}">`; break; }
        case "a": {
          const target = hrefOf(n);
          out += n.getAttribute("type") === "note" ? `<sup><a href="${esc(target)}" epub:type="noteref" class="noteref">${inner()}</a></sup>` : `<a href="${esc(target)}">${inner()}</a>`;
          break;
        }
        case "table": out += `<table>${inner()}</table>`; break;
        case "tr": out += `<tr>${inner()}</tr>`; break;
        case "td": case "th": out += `<${t}>${inner()}</${t}>`; break;
        default: out += inner();
      }
    }
    return out;
  };

  const chapters = [];
  for (const body of byTag(d, "body")) {
    if (/notes|comments/i.test(body.getAttribute("name") || "")) {
      chapters.push({ title: txt(first(body, "title")) || "Notes", html: `<aside epub:type="footnotes" class="footnotes">${conv(body, 1)}</aside>` });
      continue;
    }
    const secs = Array.from(body.children).filter((c) => c.localName === "section");
    let lead = "";
    for (const p of Array.from(body.children).filter((c) => c.localName !== "section")) {
      const box = d.createElementNS(p.namespaceURI, "x");
      box.append(p.cloneNode(true));
      lead += conv(box, 0);
    }
    if (!secs.length) { chapters.push({ title: meta.title, html: lead }); continue; }
    secs.forEach((sec, i) => {
      const t = Array.from(sec.children).find((c) => c.localName === "title");
      chapters.push({ title: t ? txt(t) : `Part ${chapters.length + 1}`, html: (i === 0 ? lead : "") + `<section>${conv(sec, 1)}</section>` });
    });
  }
  if (!chapters.length) chapters.push({ title: meta.title, html: "<p>(This book is empty.)</p>" });
  // Tiny pieces read badly: merge sections under 600 characters into the next one.
  const merged = [];
  for (const c of chapters) { const last = merged[merged.length - 1]; if (last && last.html.length < 600) last.html += c.html; else merged.push({ ...c }); }
  return memoryBook("fb2", meta, merged, { cover, images: urls });
}

/* ---------------------------------------------------------- CBZ comics */
// A comic book archive is a zip of page images in name order ("natural" sort,
// so page2 comes before page10). ComicInfo.xml adds title, series and reading
// direction when present.

const IMG_RE = /\.(jpe?g|png|gif|webp|avif|bmp)$/i;
const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const mime = (n) => /\.png$/i.test(n) ? "image/png" : /\.gif$/i.test(n) ? "image/gif" : /\.webp$/i.test(n) ? "image/webp" : /\.avif$/i.test(n) ? "image/avif" : /\.bmp$/i.test(n) ? "image/bmp" : "image/jpeg";

export async function openComic(blob, fileTitle = "Untitled") {
  const zip = await openZip(blob);
  const pages = zip.names().filter((n) => IMG_RE.test(n) && !/(^|\/)(__MACOSX|\.)/.test(n)).sort(natural.compare);
  if (!pages.length) throw new Error("This comic archive has no images.");
  const meta = { title: fileTitle, author: "", lang: "", description: "", subjects: [], rtl: false, series: "", number: "" };
  const ci = zip.names().find((n) => /(^|\/)comicinfo\.xml$/i.test(n));
  if (ci) {
    try {
      const x = new DOMParser().parseFromString(await zip.text(ci), "application/xml");
      const g = (k) => txt(first(x, k));
      meta.series = g("Series"); meta.number = g("Number");
      meta.title = g("Title") || (meta.series ? meta.series + (meta.number ? " #" + meta.number : "") : fileTitle);
      meta.author = g("Writer") || g("Penciller") || "";
      meta.description = g("Summary");
      meta.lang = g("LanguageISO");
      meta.rtl = /yes.*right|righttoleft/i.test(g("Manga"));
      meta.subjects = g("Genre").split(/[,;]/).map((s) => s.trim()).filter(Boolean);
    } catch {}
  }
  return {
    format: "cbz", meta, pages,
    spine: pages.map((p) => ({ href: p, size: 1, title: "" })), toc: [],
    page: (i) => zip.blob(pages[i], mime(pages[i])),
    async coverBlob() { return zip.blob(pages[0], mime(pages[0])); },
    close() {},
  };
}

/* ----------------------------------------------------------------- PDF */
// Reads the title, author and page count when they're stored uncompressed
// (true for most files). Object-stream PDFs just report 0 pages.

function pdfString(all, key) {
  const lit = new RegExp("/" + key + "\\s*\\(((?:\\\\.|[^\\\\)])*)\\)").exec(all);
  if (lit) {
    const raw = lit[1].replace(/\\([()\\])/g, "$1");
    if (raw.charCodeAt(0) === 0xfe && raw.charCodeAt(1) === 0xff) {
      let s = "";
      for (let i = 2; i + 1 < raw.length; i += 2) s += String.fromCharCode((raw.charCodeAt(i) << 8) | raw.charCodeAt(i + 1));
      return s.trim();
    }
    return raw.trim();
  }
  const hex = new RegExp("/" + key + "\\s*<([0-9A-Fa-f\\s]+)>").exec(all);
  if (hex) {
    const bytes = (hex[1].replace(/\s+/g, "").match(/../g) || []).map((x) => parseInt(x, 16));
    if (bytes[0] === 0xfe && bytes[1] === 0xff) { let s = ""; for (let i = 2; i + 1 < bytes.length; i += 2) s += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]); return s.trim(); }
    return String.fromCharCode(...bytes).trim();
  }
  return "";
}

export async function pdfInfo(blob) {
  const latin = (b) => b.arrayBuffer().then((buf) => new TextDecoder("latin1").decode(buf));
  const head = await latin(blob.slice(0, Math.min(blob.size, 3e6)));
  if (!/^%PDF-/.test(head)) throw new Error("This file isn't a valid PDF.");
  const all = head + (blob.size > 3e6 ? await latin(blob.slice(blob.size - 3e5)) : "");
  const counts = [...all.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)/g), ...all.matchAll(/\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g)].map((m) => +m[1]);
  const kids = (all.match(/\/Type\s*\/Page(?![s\w])/g) || []).length;
  const title = pdfString(all, "Title");
  return {
    title: title && !/^(untitled|microsoft word)|\.(docx?|pdf)$/i.test(title) ? title : "",
    author: pdfString(all, "Author"),
    subject: pdfString(all, "Subject"),
    pages: counts.length ? Math.max(...counts) : kids,
  };
}

export async function openPdfInfo(blob, fileTitle = "Untitled") {
  const info = await pdfInfo(blob);
  const meta = { title: info.title || fileTitle, author: info.author, lang: "", description: info.subject, subjects: [], pages: info.pages };
  return { format: "pdf", meta, pageCount: info.pages, spine: [{ href: "pdf", size: Math.max(1, info.pages), title: "" }], toc: [], async coverBlob() { return null; }, close() {} };
}
