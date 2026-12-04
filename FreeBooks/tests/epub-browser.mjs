// In-browser EPUB edge-case checks (they need DOMParser, so they can't run in
// Node). Run from a page of the app, e.g. in the console or headless:
//   const m = await import("./tests/epub-browser.mjs"); console.table(await m.runEpubChecks());
// Returns [{ name, ok, detail }].
import { openEpub } from "../formats.js";
import { edgeCaseEpub, makeEpub } from "./epubgen.mjs";

export async function runEpubChecks() {
  const out = [];
  const check = (name, ok, detail = "") => out.push({ name, ok: !!ok, detail: String(detail) });
  const open = (bytes) => openEpub(new Blob([bytes], { type: "application/epub+zip" }));

  // Nested EPUB 3 nav + images + SVG + footnotes + hostile inline CSS.
  const b = await open(edgeCaseEpub());
  check("nav: nested entries", b.toc.length === 4 && b.toc[1].depth === 1, JSON.stringify(b.toc.map((t) => [t.label, t.depth])));
  check("nav: landmarks nav is not used as the TOC", b.toc[0].label === "Pictures", b.toc[0].label);
  check("nav: fragment kept", b.toc[1].href.endsWith("ch1.xhtml#deep"), b.toc[1].href);
  check("spine titles from TOC", b.spine.map((s) => s.title).join("|") === "Pictures|Notes|Endnotes", b.spine.map((s) => s.title).join("|"));
  const c1 = await b.chapter(0);
  const img = c1.querySelector("img");
  check("image becomes a blob: URL", img && img.getAttribute("src").startsWith("blob:"), img && img.getAttribute("src"));
  const use = c1.querySelector("use");
  check("inline SVG <use> keeps its internal reference", use && (use.getAttribute("href") || "") === "#fbx-dot", use && use.outerHTML);
  check("SVG id prefixed to match", !!c1.querySelector("#fbx-dot"));
  const simg = c1.querySelector("svg image");
  check("SVG <image> loads from the book", simg && (simg.getAttribute("href") || "").startsWith("blob:"), simg && simg.outerHTML);
  const c2 = await b.chapter(1);
  const wide = [...c2.querySelectorAll("p")].find((p) => /Wide paragraph/.test(p.textContent));
  const st = wide ? wide.getAttribute("style") || "" : "?";
  check("nowrap / -9999px indent / 40em margin dropped", !/nowrap|9999|40em/.test(st), st);
  check("noteref link points inside the book", c2.querySelector("a[data-href]") && c2.querySelector("a[data-href]").dataset.href.includes("#n1"));
  check("footnote target id prefixed", !!c2.querySelector("#fbx-n1"));
  const r = b.resolve(1, c2.querySelectorAll("a[data-href]")[1].dataset.href);
  check("endnote link resolves to chapter 3", r && r.index === 2 && r.frag === "e1", JSON.stringify(r));
  check("table marked for scrolling", !!c2.querySelector("table.bk-table"));
  // Text-only chapters (search, X-Ray) don't decode images but match the reader's text exactly.
  if (typeof b.chapterText === "function") {
    const t = await b.chapterText(0);
    check("chapterText matches rendered text", t === c1.textContent, JSON.stringify([t.slice(0, 60), c1.textContent.slice(0, 60)]));
  } else check("chapterText available", false);
  b.close();

  // EPUB 2: NCX only, nested navPoints.
  const n = await open(makeEpub({ toc: "ncx", chapters: [{ title: "One", html: "<p>1</p>", sub: [{ title: "One A", frag: "a" }] }, { title: "Two", html: "<p>2</p>" }] }));
  check("NCX: nested entries", n.toc.length === 3 && n.toc[1].depth === 1, JSON.stringify(n.toc));
  n.close();

  // No TOC at all: falls back to the spine and picks up headings as titles.
  const none = await open(makeEpub({ toc: "none", chapters: [{ title: "x", html: "<h2>The Start</h2><p>a</p>" }, { title: "y", html: "<p>no heading</p>" }] }));
  check("no TOC: one entry per chapter", none.toc.length === 2, JSON.stringify(none.toc));
  await none.chapter(0);
  check("no TOC: heading becomes the chapter title", none.spine[0].title === "The Start" && none.toc[0].label === "The Start", none.spine[0].title + " / " + none.toc[0].label);
  none.close();

  // Right-to-left: from the spine direction, and from the language.
  const rtl = await open(makeEpub({ lang: "ar", rtl: true, chapters: [{ title: "a", html: "<p>مرحبا بالعالم</p>" }] }));
  check("RTL: spine direction read", rtl.meta.rtl === true);
  const rc = await rtl.chapter(0);
  check("RTL: chapter text is right-to-left", rc.dir === "rtl", rc.dir);
  check("RTL: chapter language kept", rc.lang === "ar", rc.lang);
  rtl.close();
  const heb = await open(makeEpub({ lang: "he", chapters: [{ title: "a", html: "<p>שלום</p>" }] }));
  check("RTL: Hebrew without spine direction", heb.meta.rtl === true);
  heb.close();
  const ltrBody = await open(makeEpub({ lang: "en", bodyDir: "rtl", chapters: [{ title: "a", html: "<p>x</p>" }] }));
  check("body dir attribute kept", (await ltrBody.chapter(0)).dir === "rtl");
  ltrBody.close();

  // Fixed layout.
  const fx = await open(makeEpub({ fixed: true, chapters: [{ title: "p1", html: "<div style='position:absolute;left:10px'><p>Page one</p></div>" }] }));
  check("fixed layout detected", fx.meta.fixed === true);
  const fc = await fx.chapter(0);
  check("fixed layout: absolute positioning removed", !/position/.test(fc.innerHTML), fc.innerHTML.slice(0, 120));
  fx.close();
  return out;
}
