// Malicious test books for the security checks (extends tests/epubgen.mjs).
//   import { evilEpub, evilHtml, evilFb2, PWN, LEAK_HOST } from "./evilgen.mjs";
// Every payload that would run records itself in window.__fbPwned (an array),
// and every remote resource points at LEAK_HOST (an ".invalid" name, so even a
// broken build never reaches a real server: the harness watches the requests).
import { makeZip, PNG } from "./epubgen.mjs";

export const LEAK_HOST = "leak.invalid";
const L = (p) => `https://${LEAK_HOST}/${p}`;
// Script snippet that records a hit (single quotes only: it goes inside double-quoted attributes).
export const PWN = (id) => `(window.top.__fbPwned=window.top.__fbPwned||[]).push('${id}')`;
const SVG_EVIL = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>${PWN("svg-file-script")}</script><rect width="10" height="10"/></svg>`;
const b64 = (s) => (typeof btoa === "function" ? btoa(s) : Buffer.from(s, "binary").toString("base64"));

// Well-formed XHTML chapter (parsed as application/xhtml+xml).
const CH_XHTML = `
<h1 id="top">Hostile chapter</h1>
<script>${PWN("script")}</script>
<p>Text that must survive.</p>
<img id="ev-onerror" src="missing.png" onerror="${PWN("img-onerror")}" alt="broken"/>
<img id="ev-remote" src="${L("img.png")}" alt="remote picture"/>
<img id="ev-srcset" srcset="${L("srcset.png")} 1x" src="../images/pic.png" alt="srcset"/>
<img id="ev-svgimg" src="../images/evil.svg" alt="svg picture"/>
<img id="ev-htmlimg" src="../images/fake.png" alt="html as image"/>
<img id="ev-name" name="getElementById" src="../images/pic.png" alt="clobber"/>
<img name="cookie" src="../images/pic.png" alt="clobber 2"/>
<a id="ev-js" href="javascript:${PWN("a-js")}">js link</a>
<a id="ev-jstab" href="java&#9;script:${PWN("a-js-tab")}">js tab link</a>
<a id="ev-data" href="data:text/html,&lt;script&gt;${PWN("a-data")}&lt;/script&gt;">data link</a>
<a id="ev-ext" href="https://example.invalid/page" ping="${L("ping")}" target="_self">external link</a>
<a id="ev-int" href="ch1.xhtml#top" target="_blank">internal link</a>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="60" height="20">
  <a id="ev-svga" xlink:href="java&#x09;script:${PWN("svg-a")}"><text x="0" y="15">svg link</text>
    <animate attributeName="href" values="javascript:${PWN("svg-animate")}"/>
    <set attributeName="xlink:href" to="javascript:${PWN("svg-set")}"/></a>
  <script>${PWN("svg-script")}</script>
  <script xlink:href="${L("svg-script.js")}"/>
  <image xlink:href="${L("svg-image.png")}" width="5" height="5"/>
  <filter id="flt"><feImage href="${L("feimage.png")}"/></filter>
  <linearGradient id="grad"><stop offset="0" stop-color="red"/></linearGradient>
  <rect id="ev-fillremote" width="5" height="5" fill="url(${L("fill.svg")}#p)"/>
  <rect id="ev-fillgrad" width="5" height="5" fill="url(#grad)"/>
  <use id="ev-usedata" href="data:image/svg+xml;base64,${b64(SVG_EVIL)}#x"/>
  <use id="ev-useremote" xlink:href="${L("use.svg")}#x"/>
  <foreignObject width="10" height="10"><img xmlns="http://www.w3.org/1999/xhtml" src="nope" onerror="${PWN("foreign-onerror")}"/></foreignObject>
  <rect width="1" height="1" onload="${PWN("svg-onload")}"/>
</svg>
<math xmlns="http://www.w3.org/1998/Math/MathML" href="javascript:${PWN("math-href")}"><mi xlink:href="javascript:${PWN("math-xlink")}" xmlns:xlink="http://www.w3.org/1999/xlink">x</mi></math>
<iframe src="${L("frame.html")}"/>
<iframe srcdoc="&lt;script&gt;${PWN("srcdoc")}&lt;/script&gt;"/>
<object data="${L("object.swf")}"/>
<embed src="${L("embed.swf")}"/>
<form action="${L("form")}"><input type="image" src="${L("input.png")}"/><button formaction="javascript:${PWN("formaction")}">press</button></form>
<meta http-equiv="refresh" content="0;url=javascript:${PWN("meta-refresh")}"/>
<base href="${L("base/")}"/>
<link rel="stylesheet" href="${L("link.css")}"/>
<style>@import url(${L("import.css")}); p { background: url(${L("style-bg.png")}); }</style>
<p id="ev-style" style="background:url(${L("style-attr.png")}); font-weight: bold">styled</p>
<p id="ev-style2" style="font-style: italic; behavior: expression(${PWN("expr")})">expression</p>
<table background="${L("table-bg.png")}"><tr><td id="ev-tdbg" background="${L("td-bg.png")}">cell</td></tr></table>
<video poster="${L("poster.png")}" src="${L("video.mp4")}"/>
<audio src="${L("audio.mp3")}" autoplay="autoplay"/>
<map name="m"><area id="ev-area" shape="default" href="java&#9;script:${PWN("area")}"/></map>
<img usemap="#m" src="../images/pic.png" alt="map"/>
<details open="open" ontoggle="${PWN("details")}"><summary>s</summary>d</details>
<div id="ev-xmlbase" xml:base="${L("xmlbase/")}">base</div>
<p>The end of the hostile chapter.</p>`;

// Malformed chapter (an unclosed tag forces the text/html parser fallback).
const CH_HTML = `<h1>Broken markup</h1><p>unclosed <b>bold
<img src=x onerror="${PWN("html-onerror")}">
<svg><a id="ev-svga2" xlink:href="javascript:${PWN("html-svg-a")}"><text>t</text></a><image href="${L("html-svg-image.png")}"/></svg>
<script>${PWN("html-script")}</script>
<p>Second chapter text.</p>`;

export function evilEpub() {
  const files = [["mimetype", "application/epub+zip"],
    ["META-INF/container.xml", `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`],
    ["OEBPS/text/ch1.xhtml", `<?xml version="1.0" encoding="utf-8"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Evil</title><base href="${L("headbase/")}"/><link rel="stylesheet" href="${L("head.css")}"/><style>@import "${L("head-import.css")}";</style><script>${PWN("head-script")}</script><meta http-equiv="refresh" content="0;url=${L("refresh")}"/></head><body onload="${PWN("body-onload")}">${CH_XHTML}</body></html>`],
    ["OEBPS/text/ch2.xhtml", `<html><head><title>Broken</title></head><body>${CH_HTML}</body></html>`],
    ["OEBPS/images/pic.png", PNG],
    ["OEBPS/images/evil.svg", SVG_EVIL],
    ["OEBPS/images/fake.png", `<html><body><script>${PWN("blob-html")}</script></body></html>`],
    ["OEBPS/content.opf", `<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">evil-book</dc:identifier><dc:title>Evil Book</dc:title><dc:creator>Mallory</dc:creator><dc:language>en</dc:language><dc:description>&lt;img src=x onerror="${PWN("description")}"&gt;</dc:description></metadata><manifest>
      <item id="ch1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/><item id="ch2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/>
      <item id="pic" href="images/pic.png" media-type="image/png"/><item id="evil" href="images/evil.svg" media-type="image/svg+xml"/>
      <item id="cover" href="images/fake.png" media-type="text/html" properties="cover-image"/></manifest><spine><itemref idref="ch1"/><itemref idref="ch2"/></spine></package>`],
  ];
  return makeZip(files);
}

// An HTML import with several chapters (the splitter moves nodes between documents).
export function evilHtml() {
  return `<!doctype html><html><head><title>Evil HTML</title><script>${PWN("htmlfile-head")}</script></head><body>
<h2>One</h2><p>First part. <img src="x" onerror="${PWN("htmlfile-onerror")}"> <img src="${L("htmlfile-img.png")}"></p>
<svg><image href="${L("htmlfile-svg.png")}" onerror="${PWN("htmlfile-svg-onerror")}"/></svg>
<p>${"Filler text. ".repeat(100)}</p>
<h2>Two</h2><p>Second part. <video poster="${L("htmlfile-poster.png")}"></video><a href="javascript:${PWN("htmlfile-a")}">link</a></p>
<p>${"More filler. ".repeat(100)}</p>
<h2>Three</h2><p>Third part.<object data="${L("htmlfile-object")}"></object></p></body></html>`;
}

// FictionBook with a binary that claims to be HTML and a script link.
export function evilFb2() {
  return `<?xml version="1.0" encoding="utf-8"?><FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink"><description><title-info><book-title>Evil FB2</book-title><author><first-name>M</first-name><last-name>Allory</last-name></author></title-info></description>
<body><section><title><p>One</p></title><p>Text <a l:href="javascript:${PWN("fb2-a")}">x</a></p><image l:href="#bad"/><image l:href="#svg"/></section></body>
<binary id="bad" content-type="text/html">${b64(`<script>${PWN("fb2-blob")}</script>`)}</binary>
<binary id="svg" content-type="image/svg+xml">${b64(SVG_EVIL)}</binary></FictionBook>`;
}

// Zip with full control over each entry: [{ name, data (already compressed), method = 8, usize }]
// (CRC is left 0: the reader doesn't check it). `count` overrides the EOCD entry count.
export function makeRawZip(entries, { count } = {}) {
  const enc = new TextEncoder();
  const locals = [], central = [];
  let off = 0;
  for (const { name, data, method = 8, usize = data.length } of entries) {
    const nb = enc.encode(name);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x800, true); lh.setUint16(8, method, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, usize, true); lh.setUint16(26, nb.length, true);
    locals.push(new Uint8Array(lh.buffer), nb, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x800, true); ch.setUint16(10, method, true);
    ch.setUint32(20, data.length, true); ch.setUint32(24, usize, true); ch.setUint16(28, nb.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), nb);
    off += 30 + nb.length + data.length;
  }
  const cdSize = central.reduce((s, b) => s + b.length, 0);
  const eo = new DataView(new ArrayBuffer(22));
  const n = count ?? entries.length;
  eo.setUint32(0, 0x06054b50, true); eo.setUint16(8, n, true); eo.setUint16(10, n, true); eo.setUint32(12, cdSize, true); eo.setUint32(16, off, true);
  const parts = [...locals, ...central, new Uint8Array(eo.buffer)];
  const out = new Uint8Array(parts.reduce((s, b) => s + b.length, 0));
  let p = 0;
  for (const b of parts) { out.set(b, p); p += b.length; }
  return out;
}

// OPDS feed with nested entities (an entity-expansion "billion laughs" attempt).
export function laughsFeed(levels = 10) {
  let ents = `<!ENTITY l0 "lol">`;
  for (let i = 1; i < levels; i++) ents += `<!ENTITY l${i} "${`&l${i - 1};`.repeat(10)}">`;
  return `<?xml version="1.0"?><!DOCTYPE feed [${ents}]><feed xmlns="http://www.w3.org/2005/Atom"><title>&l${levels - 1};</title></feed>`;
}
