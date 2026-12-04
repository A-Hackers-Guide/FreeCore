// FreeBooks: turns a book file (EPUB, plain text, HTML or Markdown) into one
// common "book" object the reader understands:
//
//   { format, meta: { title, author, lang, description, subjects, publisher, date },
//     spine: [{ href, size, title }],          // reading order, size = weight for progress
//     toc:   [{ label, href, depth }],         // table of contents ("path#frag")
//     chapter(i)  -> Promise<HTMLElement>      // sanitised, ids prefixed, images as blob: URLs
//     resolve(i, href) -> { index, frag } | { external } | null
//     coverBlob() -> Promise<Blob|null>, close() }
//
// Everything runs on the device. Book markup is sanitised (no scripts, no
// styles, no remote loads) before it is shown.
import { openZip } from "./zip.js";
import { fb2ToBook, decodeXml, openComic, openPdfInfo } from "./formats-more.js";
import { cleanStyle, packageInfo, isRtlLang } from "./logic.js";

const XHTML = "http://www.w3.org/1999/xhtml";
export const ID_PREFIX = "fbx-";

/* -------------------------------------------------------------- helpers */

export function dirname(p) { const i = p.lastIndexOf("/"); return i < 0 ? "" : p.slice(0, i + 1); }
export function resolvePath(base, rel) {
  if (!rel || rel.startsWith("#")) return base; // "#frag" = the same file
  if (/^[a-z][a-z0-9+.-]*:/i.test(rel)) return rel;
  rel = rel.split("#")[0].split("?")[0];
  try { rel = decodeURIComponent(rel); } catch {}
  const parts = (rel.startsWith("/") ? "" : dirname(base)).split("/").concat(rel.split("/"));
  const out = [];
  for (const s of parts) {
    if (!s || s === ".") continue;
    if (s === "..") out.pop(); else out.push(s);
  }
  return out.join("/");
}
const byTag = (root, name) => Array.from(root.getElementsByTagNameNS("*", name));
const first = (root, name) => byTag(root, name)[0] || null;
const txt = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");

function parseXML(text) {
  const d = new DOMParser().parseFromString(text, "application/xml");
  if (d.getElementsByTagName("parsererror").length) return new DOMParser().parseFromString(text, "text/html");
  return d;
}
function parseXHTML(text) {
  // Strip the XML prolog's DOCTYPE entities that some old EPUBs carry.
  let d = new DOMParser().parseFromString(text, "application/xhtml+xml");
  if (d.getElementsByTagName("parsererror").length || d.getElementsByTagNameNS("*", "parsererror").length) {
    d = new DOMParser().parseFromString(text, "text/html");
  }
  return d;
}

/* ------------------------------------------------------------ sanitiser */
// Book markup is untrusted (EPUBs, imports and pages from anywhere). It is
// cleaned while it still lives in an inert document (a DOMParser document or a
// <template>), so nothing in it can load or run before it is clean: no scripts,
// event handlers, script URLs, frames, forms, media, publisher CSS, SVG
// animation, or remote resources of any kind (pictures come from the book file
// itself). External links are kept, marked, and open in a new tab without
// opener or referrer.

const DROP = new Set(["script", "style", "link", "meta", "title", "base", "iframe", "frame", "frameset", "object", "embed", "applet",
  "noscript", "template", "canvas", "audio", "video", "source", "track", "input", "textarea", "select", "option", "head", "portal", "fencedframe",
  "param", "keygen", "isindex", "slot",
  // SVG animation can rewrite a link's href after cleaning; SVG event listeners.
  "animate", "set", "animatemotion", "animatetransform", "animatecolor", "discard", "handler", "listener"]);
const UNWRAP = new Set(["form", "button", "font", "center", "html", "body"]);
// Attributes that load something, submit somewhere or name things in the page's global scope.
const DROP_ATTR = new Set(["srcset", "srcdoc", "formaction", "action", "background", "poster", "ping", "lowsrc", "dynsrc", "longdesc", "codebase",
  "data", "manifest", "xml:base", "target", "contenteditable", "tabindex", "autofocus", "is", "popover", "popovertarget", "imagesrcset", "attributionsrc"]);
// Text attributes that may legitimately start with "data:" or "javascript:" as words.
const TEXT_ATTR = /^(alt|title|aria-.*|lang|xml:lang|dir|class|id)$/;
// Control characters and whitespace are ignored by URL parsers ("java\tscript:" is javascript:).
const squashUrl = (v) => String(v).replace(/[\u0000-\u0020\u007f-\u009f]+/g, "").toLowerCase();
export const isScriptUrl = (v) => /^(javascript|vbscript|livescript|data|blob|filesystem|file):/.test(squashUrl(v));
const prefixRef = (v) => "#" + ID_PREFIX + v.trim().slice(1);
// SVG paint/filter/clip references: url(#id) follows the prefixed ids; anything else (a remote file) is refused.
function fixUrlRefs(v) {
  let ok = true;
  const out = v.replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (m, q, ref) => { if (ref.trim().startsWith("#")) return `url(${prefixRef(ref)})`; ok = false; return m; });
  return ok && !/url\(/i.test(out.replace(/url\(#[^)]*\)/gi, "")) ? out : null;
}
const hostOf = (u) => { try { return new URL(u).host; } catch { return ""; } };

// Clean `root` in place. opts.url(path) -> blob URL or null for images,
// opts.link(href) -> value for data-href (internal) or { external }.
export function sanitize(root, opts = {}) {
  const pending = [];
  const walk = (el) => {
    for (const child of Array.from(el.children)) {
      const tag = child.localName.toLowerCase();
      if (DROP.has(tag)) { child.remove(); continue; }
      walk(child);
      cleanAttrs(child, tag, opts, pending);
      if (UNWRAP.has(tag)) {
        if (tag === "center") { const d = child.ownerDocument.createElementNS(XHTML, "div"); d.setAttribute("style", "text-align:center"); d.append(...child.childNodes); child.replaceWith(d); }
        else child.replaceWith(...child.childNodes);
      }
    }
  };
  walk(root);
  // Remove comments / processing instructions.
  const tw = (root.ownerDocument || document).createTreeWalker(root, NodeFilter.SHOW_COMMENT | NodeFilter.SHOW_PROCESSING_INSTRUCTION);
  const dead = [];
  while (tw.nextNode()) dead.push(tw.currentNode);
  dead.forEach((n) => n.remove());
  return Promise.all(pending);
}

function cleanAttrs(el, tag, opts, pending) {
  let link = null;
  for (const a of Array.from(el.attributes)) {
    const n = a.name.toLowerCase();
    const local = (a.localName || n).toLowerCase();
    const v = a.value;
    if (local.startsWith("on") || DROP_ATTR.has(n) || DROP_ATTR.has(local)) { el.removeAttributeNode(a); continue; }
    if (n === "style") {
      // Only typographic properties survive, minus values that break paginated columns.
      const keep = cleanStyle(v);
      if (keep) el.setAttribute("style", keep); else el.removeAttribute("style");
      continue;
    }
    if (n === "id") { el.setAttribute("id", ID_PREFIX + v); continue; }
    if (n === "name") {
      // <a name> / <map name> are anchors: keep them as (prefixed) ids. A name anywhere else
      // would put the element on `document` (document.cookie, document.getElementById...).
      el.removeAttributeNode(a);
      if ((tag === "a" || tag === "map") && !el.hasAttribute("id")) el.setAttribute("id", ID_PREFIX + v);
      continue;
    }
    if (n === "usemap") { if (v.trim().startsWith("#")) el.setAttribute("usemap", prefixRef(v)); else el.removeAttributeNode(a); continue; }
    if (local === "href") {
      el.removeAttributeNode(a);
      const t = v.trim();
      if (tag === "a") { link = t; continue; } // set after the loop, once the book's target/rel/title are gone
      // Internal references (<use href="#dot">, gradients, text paths) point at ids we prefix.
      if (t.startsWith("#")) { el.setAttribute("href", prefixRef(t)); continue; }
      // Pictures inside SVG come from the book file only (never another site, never a data: document).
      if ((tag === "image" || tag === "feimage" || tag === "use") && opts.url && !(tag === "use" && /^data:/i.test(t))) {
        pending.push(Promise.resolve(opts.url(t)).then((u) => { if (u && u !== true) el.setAttribute("href", u); }));
      }
      continue;
    }
    if (n === "src") {
      el.removeAttribute("src");
      if (tag === "img" && opts.url) pending.push(Promise.resolve(opts.url(v)).then((u) => { if (u) { if (u !== true) el.setAttribute("src", u); } else el.replaceWith((el.ownerDocument || document).createTextNode(el.getAttribute("alt") || "")); }));
      else if (tag === "img") el.replaceWith((el.ownerDocument || document).createTextNode(el.getAttribute("alt") || ""));
      continue;
    }
    if (/url\(/i.test(v)) { const f = fixUrlRefs(v); if (f == null) el.removeAttributeNode(a); else if (f !== v) a.value = f; continue; }
    if (!TEXT_ATTR.test(n) && isScriptUrl(v)) { el.removeAttributeNode(a); continue; }
  }
  if (link != null) linkHref(el, link, opts);
  if (tag === "img") { el.setAttribute("loading", "eager"); el.setAttribute("decoding", "async"); el.setAttribute("draggable", "false"); }
  if (tag === "table") el.classList.add("bk-table");
}

// <a href>: web and mail links stay, marked as external (new tab, no opener, no referrer);
// links inside the book become data-href (the reader follows them); everything else is dropped.
function linkHref(el, v, opts) {
  const setData = (x) => { if (el.dataset) el.dataset.href = x; else el.setAttribute("data-href", x); };
  if (!v || isScriptUrl(v)) return;
  if (/^(https?|mailto):/i.test(v)) {
    el.setAttribute("href", v);
    el.setAttribute("target", "_blank");
    el.setAttribute("rel", "noopener noreferrer");
    el.setAttribute("referrerpolicy", "no-referrer");
    if (el.classList) el.classList.add("bk-ext");
    const host = /^mailto:/i.test(v) ? "" : hostOf(v);
    el.setAttribute("title", host ? `Opens ${host} in a new tab` : "Opens your mail app");
    return;
  }
  if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(v)) return; // other schemes, protocol-relative links
  const link = opts.link ? opts.link(v) : null;
  if (link) { el.setAttribute("href", "#"); setData(link); }
}

/* ------------------------------------------------------------ pictures */
// Book pictures are shown from blob: URLs. A blob URL opened on its own (a new
// tab, "open image") is a document of this app's origin, so it must never be
// typed as HTML/XML/script: only raster image types are used, and SVG (which
// can carry script) is given as a data: URL, which never gets our origin.
const RASTER = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", jpe: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", bmp: "image/bmp", ico: "image/x-icon" };
export const SAFE_IMAGE = /^image\/(png|jpeg|gif|webp|avif|bmp|x-icon)$/;
export function imageType(type = "", name = "") {
  const t = String(type).toLowerCase().split(";")[0].trim();
  if (SAFE_IMAGE.test(t)) return t;
  if (t === "image/jpg") return "image/jpeg";
  if (t === "image/svg+xml" || /\.svgz?$/i.test(name)) return "image/svg+xml";
  return RASTER[(String(name).split(/[?#]/)[0].split(".").pop() || "").toLowerCase()] || "application/octet-stream";
}
export function bytesToBase64(u8) {
  let bin = "";
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(bin);
}
// Raster type from the first bytes (for covers stored with whatever type a file claimed).
export function sniffImageType(u8) {
  const b = (i) => u8[i];
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return "image/png";
  if (b(0) === 0xff && b(1) === 0xd8) return "image/jpeg";
  if (b(0) === 0x47 && b(1) === 0x49 && b(2) === 0x46) return "image/gif";
  if (b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && b(8) === 0x57 && b(9) === 0x45 && b(10) === 0x42 && b(11) === 0x50) return "image/webp";
  if (b(0) === 0x42 && b(1) === 0x4d) return "image/bmp";
  if (b(4) === 0x66 && b(5) === 0x74 && b(6) === 0x79 && b(7) === 0x70) return "image/avif";
  return "";
}
// A URL for picture bytes: data: for SVG, otherwise a blob: URL with a raster type.
export function pictureUrl(u8, type) {
  if (type === "image/svg+xml") return "data:image/svg+xml;base64," + bytesToBase64(u8);
  return URL.createObjectURL(new Blob([u8], { type: SAFE_IMAGE.test(type) ? type : sniffImageType(u8) || "application/octet-stream" }));
}
// Same for a stored Blob (covers): never hands out a document-typed blob URL.
export async function safePictureUrl(blob) {
  if (!blob) return null;
  const u8 = new Uint8Array(await blob.arrayBuffer());
  const t = imageType(blob.type);
  return pictureUrl(u8, t === "image/svg+xml" ? t : sniffImageType(u8) || (SAFE_IMAGE.test(t) ? t : ""));
}

/* ---------------------------------------------------------------- EPUB */

export async function openEpub(blob) {
  const zip = await openZip(blob);
  if (!zip.has("META-INF/container.xml")) throw new Error("This EPUB is missing its container file.");
  const container = parseXML(await zip.text("META-INF/container.xml"));
  const rootfile = first(container, "rootfile");
  const opfPath = rootfile && rootfile.getAttribute("full-path");
  if (!opfPath || !zip.has(opfPath)) throw new Error("This EPUB is missing its package file.");
  const opfText = await zip.text(opfPath);
  const opf = parseXML(opfText);
  const pkg = packageInfo(opfText);
  const md = first(opf, "metadata") || opf;
  const creators = byTag(md, "creator");
  const author = creators.filter((c) => !c.getAttribute("opf:role") || /aut/.test(c.getAttribute("opf:role") || "")).map(txt).filter(Boolean)[0] || creators.map(txt)[0] || "";
  const meta = {
    title: txt(first(md, "title")) || "Untitled",
    author,
    lang: txt(first(md, "language")),
    description: htmlToText(txt(first(md, "description"))),
    subjects: byTag(md, "subject").map(txt).filter(Boolean).slice(0, 12),
    publisher: txt(first(md, "publisher")),
    date: txt(first(md, "date")),
    identifier: txt(first(md, "identifier")),
  };
  // Page direction: the spine says so, or the language is written right to left.
  meta.rtl = pkg.rtl != null ? pkg.rtl : isRtlLang(meta.lang);
  // Fixed layout (picture books, comics): shown reflowed, one page per spine item.
  meta.fixed = pkg.fixed;
  const manifest = new Map();
  for (const it of byTag(opf, "item")) {
    manifest.set(it.getAttribute("id"), { id: it.getAttribute("id"), href: resolvePath(opfPath, it.getAttribute("href") || ""), type: it.getAttribute("media-type") || "", props: it.getAttribute("properties") || "" });
  }
  const spineEl = first(opf, "spine");
  const spine = [];
  for (const ref of byTag(opf, "itemref")) {
    const item = manifest.get(ref.getAttribute("idref"));
    if (!item || !/x?html|xml/i.test(item.type + item.href)) continue;
    if (!zip.has(item.href)) continue;
    spine.push({ href: item.href, size: Math.max(400, zip.size(item.href)), linear: ref.getAttribute("linear") !== "no", title: "" });
  }
  if (!spine.length) throw new Error("This EPUB has no readable chapters.");

  // Cover image
  let coverHref = null;
  for (const it of manifest.values()) if (/cover-image/.test(it.props)) coverHref = it.href;
  if (!coverHref) {
    const m = byTag(md, "meta").find((x) => x.getAttribute("name") === "cover");
    const it = m && manifest.get(m.getAttribute("content"));
    if (it && /image/.test(it.type)) coverHref = it.href;
  }
  if (!coverHref) for (const it of manifest.values()) if (/image/.test(it.type) && /cover/i.test(it.id + it.href)) { coverHref = it.href; break; }
  // An SVG cover usually wraps a raster image a lone blob can't load: prefer that raster.
  if (coverHref && /\.svg$/i.test(coverHref)) {
    const raster = [...manifest.values()].find((it) => /image\/(jpe?g|png|webp)/.test(it.type) && /cover/i.test(it.id + it.href));
    if (raster) coverHref = raster.href;
  }

  // Table of contents: EPUB 3 nav, then EPUB 2 NCX.
  let toc = [];
  const navItem = [...manifest.values()].find((it) => /\bnav\b/.test(it.props));
  if (navItem && zip.has(navItem.href)) {
    try {
      const d = parseXHTML(await zip.text(navItem.href));
      const navs = byTag(d, "nav");
      const nav = navs.find((n) => /toc/.test(n.getAttribute("epub:type") || n.getAttributeNS("http://www.idpf.org/2007/ops", "type") || n.getAttribute("role") || "")) || navs[0];
      if (nav) {
        const walk = (ol, depth) => {
          for (const li of Array.from(ol.children).filter((c) => c.localName === "li")) {
            const a = Array.from(li.children).find((c) => c.localName === "a" || c.localName === "span");
            const href = a && a.getAttribute("href");
            if (a && txt(a)) toc.push({ label: txt(a), href: href ? resolvePath(navItem.href, href) + (href.includes("#") ? "#" + href.split("#")[1] : "") : "", depth });
            const sub = Array.from(li.children).find((c) => c.localName === "ol" || c.localName === "ul");
            if (sub) walk(sub, depth + 1);
          }
        };
        const ol = Array.from(nav.children).find((c) => c.localName === "ol" || c.localName === "ul");
        if (ol) walk(ol, 0);
      }
    } catch {}
  }
  if (!toc.length) {
    const ncxItem = manifest.get(spineEl && spineEl.getAttribute("toc")) || [...manifest.values()].find((it) => /ncx/.test(it.type));
    if (ncxItem && zip.has(ncxItem.href)) {
      try {
        const d = parseXML(await zip.text(ncxItem.href));
        const walk = (parent, depth) => {
          for (const np of Array.from(parent.children).filter((c) => c.localName === "navPoint")) {
            const label = txt(first(np, "text"));
            const src = (first(np, "content") || { getAttribute: () => "" }).getAttribute("src") || "";
            if (label) toc.push({ label, href: resolvePath(ncxItem.href, src) + (src.includes("#") ? "#" + src.split("#")[1] : ""), depth });
            walk(np, depth + 1);
          }
        };
        const map = first(d, "navMap");
        if (map) walk(map, 0);
      } catch {}
    }
  }
  // Chapter titles from the TOC (first entry pointing at each file).
  for (const t of toc) {
    const path = t.href.split("#")[0];
    const s = spine.find((x) => x.href === path);
    if (s && !s.title) s.title = t.label;
  }
  // No table of contents at all: one entry per chapter, titled from its first heading once opened.
  if (!toc.length) spine.forEach((s, i) => toc.push({ label: s.title || `Section ${i + 1}`, href: s.href, depth: 0, synth: true }));

  const urls = new Map();
  // Picture type: what the manifest says if it's a picture type, else from the file name. Never a document type.
  const mimeOf = (p) => { for (const it of manifest.values()) if (it.href === p && /^image\//i.test(it.type)) return imageType(it.type, p); return imageType("", p); };
  const urlFor = (path) => {
    if (!urls.has(path)) urls.set(path, zip.has(path) ? zip.bytes(path).then((u8) => pictureUrl(u8, mimeOf(path))).catch(() => null) : Promise.resolve(null));
    return urls.get(path);
  };
  const indexOf = (path) => spine.findIndex((s) => s.href === path);

  return {
    format: "epub",
    meta,
    spine,
    toc,
    async chapter(i, { text = false } = {}) {
      const s = spine[i];
      const d = parseXHTML(await zip.text(s.href));
      const body = d.body || first(d, "body") || d.documentElement;
      // Built and cleaned inside the parsed document (inert: nothing loads or runs there),
      // and only then moved into the page.
      const root = d.createElementNS(XHTML, "div");
      root.setAttribute("class", "ch-root");
      // Text direction and language live on <html>/<body>, which aren't copied.
      const html = d.documentElement;
      const dir = (body.getAttribute && body.getAttribute("dir")) || (html && html.getAttribute && html.getAttribute("dir")) || "";
      if (/^(rtl|ltr)$/i.test(dir)) root.setAttribute("dir", dir.toLowerCase()); else if (meta.rtl) root.setAttribute("dir", "rtl");
      const lang = (body.getAttribute && (body.getAttribute("xml:lang") || body.getAttribute("lang"))) || (html && html.getAttribute && (html.getAttribute("xml:lang") || html.getAttribute("lang") || html.getAttributeNS("http://www.w3.org/XML/1998/namespace", "lang"))) || "";
      if (lang) root.setAttribute("lang", lang);
      for (const n of Array.from(body.childNodes)) root.append(n);
      await sanitize(root, {
        // Text-only (search, X-Ray, speed reader): same text, but images aren't unpacked.
        url: (v) => /^data:image\//i.test(v) ? v : /^[a-z]+:/i.test(v) ? null : text ? zip.has(resolvePath(s.href, v)) : urlFor(resolvePath(s.href, v)),
        link: (v) => {
          const [p, frag] = v.split("#");
          const path = p ? resolvePath(s.href, p) : s.href;
          return path + (frag ? "#" + frag : "");
        },
      });
      document.adoptNode(root);
      if (!s.title && !text) {
        const hd = root.querySelector("h1, h2, h3");
        const t = hd ? txt(hd).slice(0, 80) : "";
        if (t) { s.title = t; const e = toc.find((x) => x.synth && x.href === s.href); if (e) e.label = t; }
      }
      return root;
    },
    async chapterText(i) { return (await this.chapter(i, { text: true })).textContent; },
    resolve(fromIndex, href) {
      if (/^https?:/i.test(href)) return { external: href };
      const [p, frag] = href.split("#");
      const index = p ? indexOf(p) : fromIndex;
      return index < 0 ? null : { index, frag: frag || "" };
    },
    async coverBlob() { return coverHref && zip.has(coverHref) ? zip.blob(coverHref, mimeOf(coverHref)) : null; },
    close() { for (const p of urls.values()) p.then((u) => u && u.startsWith("blob:") && URL.revokeObjectURL(u)); urls.clear(); },
  };
}

function htmlToText(s) {
  if (!s || !/[<&]/.test(s)) return s || "";
  return new DOMParser().parseFromString(s, "text/html").body.textContent.replace(/\s+/g, " ").trim();
}

/* ------------------------------------------------- in-memory chapter books */

export function memoryBook(format, meta, chapters, { cover = null, images = [] } = {}) {
  // chapters: [{ title, html }]
  const holder = (frag) => chapters.findIndex((c) => c.html.includes(`id="${frag}"`) || c.html.includes(`name="${frag}"`));
  const spine = chapters.map((c, i) => ({ href: "ch" + i, size: Math.max(400, c.html.length), title: c.title || "" }));
  const toc = chapters.map((c, i) => ({ label: c.title || (chapters.length === 1 ? meta.title : `Part ${i + 1}`), href: "ch" + i, depth: 0 }));
  return {
    format, meta, spine, toc,
    async chapter(i) {
      // Parsed and cleaned in the template's inert document, then moved into the page.
      const tpl = document.createElement("template");
      tpl.innerHTML = chapters[i].html;
      const root = tpl.content.ownerDocument.createElement("div");
      root.className = "ch-root";
      root.append(tpl.content);
      await sanitize(root, { url: (v) => (/^(data:image\/|blob:)/i.test(v) ? v : null), link: (v) => {
        if (!v.startsWith("#")) return null;
        const at = holder(v.slice(1)); // footnotes often live in another chapter
        return "ch" + (at < 0 ? i : at) + v;
      } });
      return document.adoptNode(root);
    },
    resolve(fromIndex, href) {
      if (/^https?:/i.test(href)) return { external: href };
      const [p, frag] = href.split("#");
      const m = /^ch(\d+)$/.exec(p || "");
      const index = m ? +m[1] : fromIndex;
      if (frag && !m) { // find which chapter holds the id
        const idx = chapters.findIndex((c) => c.html.includes(`id="${frag}"`) || c.html.includes(`name="${frag}"`));
        return { index: idx < 0 ? fromIndex : idx, frag };
      }
      return { index, frag: frag || "" };
    },
    async coverBlob() { return cover; },
    close() { images.forEach((u) => URL.revokeObjectURL(u)); },
  };
}

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/* ---------------------------------------------------------- plain text */

const HEADING = /^(chapter|book|part|volume|act|scene|canto|letter|section|stave|prologue|epilogue|preface|introduction|contents|appendix|footnotes|chap\.)\b|^[IVXLCDM]{1,8}\.?$|^\d{1,3}\.?$/i;

export function textToBook(text, fileTitle = "Untitled") {
  text = text.replace(/\r\n?/g, "\n").replace(/^﻿/, "");
  const meta = { title: fileTitle, author: "", lang: "", description: "", subjects: [] };
  // Project Gutenberg header / footer
  const head = text.slice(0, 6000);
  const t = /^Title:\s*(.+)$/m.exec(head), a = /^Author:\s*(.+)$/m.exec(head), l = /^Language:\s*(.+)$/m.exec(head);
  if (t) meta.title = t[1].trim();
  if (a) meta.author = a[1].trim();
  if (l) meta.lang = l[1].trim();
  const s = /\*{3}\s*START OF (THE|THIS) PROJECT GUTENBERG[^\n]*\n/i.exec(text);
  if (s) text = text.slice(s.index + s[0].length);
  const e = /\*{3}\s*END OF (THE|THIS) PROJECT GUTENBERG/i.exec(text) || /\n[ \t]*End of (the )?Project Gutenberg/i.exec(text);
  if (e) text = text.slice(0, e.index);

  // (trimEnd / split-and-trim instead of /\s+$/ and /\s*\n\s*/: those backtrack for
  // minutes on a long run of spaces in a hostile file.)
  const paras = text.split(/\n[ \t]*\n+/).map((p) => p.replace(/^\n+/, "").trimEnd()).filter((p) => p.trim());
  const chapters = [];
  let cur = { title: "", parts: [] };
  const flush = () => { if (cur.parts.length) chapters.push({ title: cur.title, html: cur.parts.join("\n") }); };
  for (const p of paras) {
    const lines = p.split("\n");
    const one = lines.length <= 2 && p.length < 90;
    const trimmed = p.trim();
    const isHead = one && (HEADING.test(trimmed) || (trimmed.length > 2 && trimmed.length < 60 && trimmed === trimmed.toUpperCase() && /[A-Z]/.test(trimmed) && !/[.,;:!?]["”’]?$/.test(trimmed)));
    if (isHead && (HEADING.test(trimmed) || cur.parts.length > 3 || !chapters.length)) {
      if (cur.parts.length > 1 || chapters.length) { flush(); cur = { title: "", parts: [] }; }
      if (!cur.title) cur.title = trimmed.replace(/\s+/g, " ");
      cur.parts.push(`<h2>${esc(trimmed).replace(/\n/g, "<br>")}</h2>`);
      continue;
    }
    const avg = p.length / lines.length;
    const verse = lines.length > 1 && avg < 48;
    const indented = lines.every((x) => /^\s{2,}/.test(x));
    if (verse || indented) cur.parts.push(`<p class="verse">${lines.map((x) => esc(x.trim())).join("<br>")}</p>`);
    else cur.parts.push(`<p>${esc(lines.map((x) => x.trim()).filter(Boolean).join(" ")).replace(/_([^_]+)_/g, "<i>$1</i>")}</p>`);
  }
  flush();
  // No headings found: split into evenly sized parts so pages stay quick.
  if (chapters.length <= 1) {
    const all = chapters.length ? chapters[0].html.split("\n") : [];
    chapters.length = 0;
    const per = 60;
    for (let i = 0; i < all.length; i += per) chapters.push({ title: all.length > per ? `Part ${i / per + 1}` : meta.title, html: all.slice(i, i + per).join("\n") });
  }
  // Merge a tiny title page into the next chapter.
  if (chapters.length > 1 && chapters[0].html.length < 300 && !HEADING.test(chapters[0].title || "")) {
    chapters[1].html = chapters[0].html + chapters[1].html;
    chapters.shift();
  }
  if (!chapters.length) chapters.push({ title: meta.title, html: "<p>(This file is empty.)</p>" });
  return memoryBook("txt", meta, chapters);
}

/* ------------------------------------------------------------ Markdown */

function mdInlineBase(s) {
  s = esc(s);
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  // Link text can't hold "[" and a link title must start with a space: without that,
  // "[[[[…" or "[a](http:aaaa…" made these patterns backtrack for minutes.
  s = s.replace(/!\[([^[\]]*)\]\([^()]*\)/g, "$1");
  s = s.replace(/\[([^[\]]+)\]\((https?:[^)\s]+)(?:\s[^)]*)?\)/g, '<a href="$2">$1</a>');
  s = s.replace(/\[([^[\]]+)\]\((#[^)\s]+)\)/g, '<a href="$2">$1</a>');
  s = s.replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_, a, b) => `<strong>${a || b}</strong>`);
  s = s.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\*)|(^|[^_\w])_([^_\n]+)_(?!\w)/g, (_, p1, a, p2, b) => `${p1 || p2 || ""}<em>${a || b}</em>`);
  s = s.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  return s;
}
export function markdownToHtml(md, notes = null, depth = 0) {
  const top = !notes;
  notes = notes || { defs: new Map(), order: [] };
  // Footnote definitions "[^id]: text" are collected and listed at the end.
  md = md.replace(/\r\n?/g, "\n").replace(/^\[\^([^[\]\n]+)\]:[ \t]*(.+)$/gm, (_, id, text) => { notes.defs.set(id, text); return ""; });
  const mdInline = (s) => mdInlineBase(s).replace(/\[\^([^[\]]+)\]/g, (_, id) => {
    if (!notes.order.includes(id)) notes.order.push(id);
    const n = notes.order.indexOf(id) + 1;
    return `<sup><a href="#fn-${esc(id)}" id="fnref-${esc(id)}" epub:type="noteref" class="noteref">${n}</a></sup>`;
  });
  const lines = md.split("\n");
  const out = [];
  let i = 0;
  const slug = (s) => s.toLowerCase().replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");
  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line)) {
      const buf = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push(`<pre><code>${esc(buf.join("\n"))}</code></pre>`);
      continue;
    }
    const hm = /^(#{1,6})\s+(.*?)\s*#*$/.exec(line);
    if (hm) { out.push(`<h${hm[1].length} id="${slug(hm[2])}">${mdInline(hm[2])}</h${hm[1].length}>`); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { out.push("<hr>"); i++; continue; }
    // Quotes nest at most 8 deep ("> > > …" a thousand times deep was quadratic and could overflow the stack).
    if (/^>\s?/.test(line) && depth < 8) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ""));
      out.push(`<blockquote>${markdownToHtml(buf.join("\n"), notes, depth + 1)}</blockquote>`);
      continue;
    }
    if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d/.test(line);
      const items = [];
      while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
        let item = lines[i++].replace(/^\s*([-*+]|\d+[.)])\s+/, "");
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) item += " " + lines[i++].trim();
        const task = /^\[( |x)\]\s+/i.exec(item);
        items.push(`<li>${task ? (task[1].trim() ? "☑ " : "☐ ") : ""}${mdInline(task ? item.slice(task[0].length) : item)}</li>`);
      }
      out.push(`<${ordered ? "ol" : "ul"}>${items.join("")}</${ordered ? "ol" : "ul"}>`);
      continue;
    }
    if (/^\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\|?\s*:?-+/.test(lines[i + 1])) {
      const row = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const head = row(line);
      i += 2;
      const body = [];
      while (i < lines.length && /^\|.*\|\s*$/.test(lines[i])) body.push(row(lines[i++]));
      out.push(`<table><thead><tr>${head.map((c) => `<th>${mdInline(c)}</th>`).join("")}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${mdInline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
      continue;
    }
    if (!line.trim()) { i++; continue; }
    // The first line always belongs to the paragraph (so the loop always moves on).
    const buf = [lines[i++]];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|>|\s*([-*+]|\d+[.)])\s+)/.test(lines[i])) buf.push(lines[i++]);
    // Two spaces at the end of a line = line break (counted per line: / {2,}\n/ backtracks on long runs of spaces).
    const marked = buf.map((l, k) => { let j = l.length; while (j && l[j - 1] === " ") j--; return k < buf.length - 1 && l.length - j >= 2 ? l.slice(0, j) + "\u0001" : l; });
    out.push(`<p>${mdInline(marked.join("\n")).replace(/\u0001\n/g, "<br>").replace(/\u0001/g, "").replace(/\n/g, " ")}</p>`);
  }
  if (top && notes.order.length) {
    out.push(`<aside class="footnotes" epub:type="footnotes"><hr><ol>${notes.order.map((id) => `<li id="fn-${esc(id)}" epub:type="footnote">${mdInline(notes.defs.get(id) || "")} <a href="#fnref-${esc(id)}" class="backref">↩</a></li>`).join("")}</ol></aside>`);
  }
  return out.join("\n");
}

export function markdownToBook(md, fileTitle = "Untitled") {
  const fm = /^---\n([\s\S]*?)\n---\n?/.exec(md.replace(/\r\n?/g, "\n"));
  const meta = { title: fileTitle, author: "", lang: "", description: "", subjects: [] };
  if (fm) {
    const t = /^title:\s*["']?(.+?)["']?$/m.exec(fm[1]), a = /^author:\s*["']?(.+?)["']?$/m.exec(fm[1]);
    if (t) meta.title = t[1];
    if (a) meta.author = a[1];
    md = md.replace(/\r\n?/g, "\n").slice(fm[0].length);
  } else {
    const h1 = /^#\s+(.+)$/m.exec(md);
    if (h1) meta.title = h1[1].trim();
  }
  return memoryBook("md", meta, splitHtml(markdownToHtml(md)));
}

/* ----------------------------------------------------------------- HTML */

// Splits a run of HTML into chapters at h1/h2 boundaries (also Gutenberg's
// <div class="chapter"><h2>…).
function splitHtml(html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  let box = tpl.content;
  while (box.children.length === 1 && box.firstElementChild.children.length && !/^h[1-6]$/i.test(box.firstElementChild.localName)) box = box.firstElementChild;
  const isHead = (el) => el.nodeType === 1 && (/^h[12]$/i.test(el.localName)
    || (/^(section|div|article)$/i.test(el.localName) && el.firstElementChild && /^h[1-3]$/i.test(el.firstElementChild.localName))
    || /\bchapter\b/i.test(typeof el.className === "string" ? el.className : ""));
  const heads = Array.from(box.children).filter(isHead);
  if (heads.length < 2) {
    const h = tpl.content.querySelector("h1, h2, h3");
    return [{ title: h ? h.textContent.trim() : "", html }];
  }
  const chapters = [];
  // The pieces are collected in the template's own (inert) document: moving book
  // nodes into a page element would let <img onerror> and friends load and run.
  const inert = tpl.content.ownerDocument;
  let cur = inert.createElement("div"), title = "";
  for (const n of Array.from(box.childNodes)) {
    if (isHead(n) && cur.textContent.trim().length > 0) { chapters.push({ title, html: cur.innerHTML }); cur = inert.createElement("div"); title = ""; }
    if (!title && n.nodeType === 1) { const hh = /^h[1-6]$/i.test(n.localName) ? n : n.querySelector && n.querySelector("h1, h2, h3"); if (hh) title = hh.textContent.replace(/\s+/g, " ").trim(); }
    cur.append(n);
  }
  if (cur.textContent.trim()) chapters.push({ title, html: cur.innerHTML });
  // Very long chapter lists of tiny pieces read badly: merge pieces under 1 KB.
  const merged = [];
  for (const c of chapters) {
    const last = merged[merged.length - 1];
    if (last && last.html.length < 1000) { last.html += c.html; if (!last.title) last.title = c.title; } else merged.push({ ...c });
  }
  return merged;
}

export function htmlToBook(html, fileTitle = "Untitled") {
  const d = new DOMParser().parseFromString(html, "text/html");
  const meta = { title: (d.title || "").trim() || fileTitle, author: "", lang: d.documentElement.lang || "", description: "", subjects: [] };
  const am = d.querySelector('meta[name="author"], meta[name="DC.Creator"], meta[name="dc.creator"]');
  if (am) meta.author = am.content;
  d.querySelectorAll("script, style, link, noscript").forEach((n) => n.remove());
  // Strip the Gutenberg licence boilerplate when present.
  d.querySelectorAll("#pg-header, #pg-footer, section.pg-boilerplate, .pg-boilerplate").forEach((n) => n.remove());
  return memoryBook("html", meta, splitHtml(d.body ? d.body.innerHTML : html));
}

/* ------------------------------------------------------------ dispatcher */

export function formatOf(name = "", type = "") {
  const n = name.toLowerCase();
  if (/\.epub$/.test(n) || /epub/.test(type)) return "epub";
  if (/\.pdf$/.test(n) || /application\/pdf/.test(type)) return "pdf";
  if (/\.cbz$/.test(n) || /comicbook\+zip|x-cbz/.test(type)) return "cbz";
  if (/\.fb2\.zip$|\.fbz$/.test(n)) return "fb2z";
  if (/\.fb2$/.test(n) || /fictionbook/.test(type)) return "fb2";
  if (/\.docx$/.test(n) || /wordprocessingml\.document/.test(type)) return "docx";
  if (/\.(md|markdown|mdown)$/.test(n) || /markdown/.test(type)) return "md";
  if (/\.(x?html?)$/.test(n) || /html/.test(type)) return "html";
  if (/\.(txt|text)$/.test(n) || /^text\/plain/.test(type)) return "txt";
  return null;
}

export async function decodeText(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { return new TextDecoder("windows-1252").decode(buf); }
}

// Fixed-layout formats are shown by pages.js, not the reflowing reader.
export const FIXED = new Set(["pdf", "cbz"]);

// Text formats are read into memory whole: refuse files bigger than any real
// book (the longest plain-text novels are ~10 MB) before reading a byte.
export const TEXT_MAX = 100 * 1024 * 1024;
const tooBig = () => new Error("This book file is too big to open (more than 100 MB of text).");

export async function openBookFile(blob, format, title = "Untitled") {
  if (/^(txt|md|html|fb2)$/.test(format) && blob.size > TEXT_MAX) throw tooBig();
  if (format === "epub") return openEpub(blob);
  if (format === "fb2") return fb2ToBook(await decodeXml(blob), title);
  if (format === "fb2z") {
    const zip = await openZip(blob);
    const name = zip.names().find((n) => /\.fb2$/i.test(n));
    if (!name) throw new Error("This archive has no FB2 book inside.");
    if (zip.size(name) > TEXT_MAX) throw tooBig();
    return fb2ToBook(await decodeXml(await zip.blob(name)), title);
  }
  if (format === "cbz") return openComic(blob, title);
  if (format === "pdf") return openPdfInfo(blob, title);
  if (format === "docx") return (await import("./docx.js")).openDocx(blob, title);
  const text = await decodeText(blob);
  if (format === "md") return markdownToBook(text, title);
  if (format === "html") return htmlToBook(text, title);
  return textToBook(text, title);
}
