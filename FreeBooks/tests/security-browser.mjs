// In-browser security checks for hostile books (they need DOMParser, so they
// can't run in Node). Books come from tests/evilgen.mjs. Run from a page of the
// app (tests/browser-harness.mjs does, and also watches the network):
//   const m = await import("./tests/security-browser.mjs"); console.table(await m.runSecurityChecks());
// Returns [{ name, ok, detail }].
import { openEpub, htmlToBook } from "../formats.js";
import { fb2ToBook } from "../formats-more.js";
import { evilEpub, evilHtml, evilFb2, laughsFeed, LEAK_HOST } from "./evilgen.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Element names that must never reach the page.
const BANNED = ["script", "iframe", "frame", "object", "embed", "style", "link", "meta", "base", "form", "input", "button", "video", "audio", "animate", "set", "portal"];
const SCRIPT_URL = /^(javascript|vbscript|data:text|data:application)/i;
const squash = (v) => String(v).replace(/[\u0000- \u007f]+/g, "").toLowerCase();

// Problems found in a rendered chapter root: [string].
export function audit(root) {
  const bad = [];
  for (const el of [root, ...root.querySelectorAll("*")]) {
    const tag = el.localName.toLowerCase();
    if (BANNED.includes(tag)) bad.push("<" + tag + ">");
    for (const a of Array.from(el.attributes)) {
      const n = a.name.toLowerCase(), v = a.value;
      if (/^on/.test(a.localName.toLowerCase())) bad.push(`${tag}[${n}]`);
      if (SCRIPT_URL.test(squash(v).replace(/^url\(['"]?/, ""))) bad.push(`${tag}[${n}=${v.slice(0, 40)}]`);
      if (v.includes(LEAK_HOST)) bad.push(`${tag}[${n}] remote`);
      if (["name", "srcset", "srcdoc", "background", "poster", "ping", "action", "formaction", "xml:base"].includes(n)) bad.push(`${tag}[${n}]`);
      if (/^(href|xlink:href)$/.test(n) && tag !== "a" && !/^(#|blob:|data:image\/)/.test(v)) bad.push(`${tag}[${n}=${v.slice(0, 40)}]`);
    }
  }
  return [...new Set(bad)];
}

export async function runSecurityChecks() {
  const out = [];
  const check = (name, ok, detail = "") => out.push({ name, ok: !!ok, detail: String(detail).slice(0, 300) });
  window.__fbPwned = [];
  const box = document.createElement("div");
  box.hidden = true;
  box.className = "fb-security-check";
  document.body.append(box);
  try {
    // 1. Hostile EPUB: XHTML chapter + malformed (HTML-parsed) chapter.
    const b = await openEpub(new Blob([evilEpub()], { type: "application/epub+zip" }));
    check("evil EPUB opens", b.spine.length === 2, b.spine.length);
    check("description is plain text", !/[<>]/.test(b.meta.description), b.meta.description);
    const c1 = await b.chapter(0), c2 = await b.chapter(1);
    box.append(c1, c2);
    check("XHTML chapter: nothing dangerous left", audit(c1).length === 0, audit(c1).join(" "));
    check("HTML-fallback chapter: nothing dangerous left", audit(c2).length === 0, audit(c2).join(" "));
    check("legitimate text survives", /Text that must survive/.test(c1.textContent) && /Second chapter text/.test(c2.textContent));
    check("no DOM clobbering of document", typeof document.getElementById === "function" && typeof document.cookie === "string");
    const ext = c1.querySelector("#fbx-ev-ext");
    check("external link: new tab, noopener noreferrer, marked", ext && ext.target === "_blank" && /noopener/.test(ext.rel) && /noreferrer/.test(ext.rel) && ext.classList.contains("bk-ext") && /example\.invalid/.test(ext.title || ""), ext && ext.outerHTML);
    const int = c1.querySelector("#fbx-ev-int");
    check("internal link stays internal (no target)", int && int.dataset.href && !int.hasAttribute("target"), int && int.outerHTML);
    const svga = c1.querySelector("#fbx-ev-svga");
    check("SVG link with a script URL is defused", svga && !svga.getAttribute("href") && !svga.getAttributeNS("http://www.w3.org/1999/xlink", "href"), svga && svga.outerHTML.slice(0, 160));
    const grad = c1.querySelector("#fbx-ev-fillgrad");
    check("SVG url(#id) follows the prefixed id", grad && grad.getAttribute("fill") === "url(#fbx-grad)", grad && grad.getAttribute("fill"));
    const svgimg = c1.querySelector("#fbx-ev-svgimg");
    check("SVG picture is a data: URL (never a same-origin blob document)", svgimg && /^data:image\/svg\+xml/.test(svgimg.getAttribute("src") || ""), svgimg && (svgimg.getAttribute("src") || "").slice(0, 40));
    const himg = c1.querySelector("#fbx-ev-htmlimg");
    let htype = "";
    if (himg && /^blob:/.test(himg.getAttribute("src") || "")) htype = (await (await fetch(himg.getAttribute("src"))).blob()).type;
    check("picture blobs never carry a document type", himg && !/html|xml|javascript/.test(htype), htype || (himg && himg.getAttribute("src")));
    const cover = await b.coverBlob();
    check("cover blob never carries a document type", !cover || !/html|xml|javascript/.test(cover.type), cover && cover.type);
    const t = await b.chapterText(0);
    check("text-only chapter has no script text", !/__fbPwned/.test(t), t.slice(0, 80));
    b.close();

    // 2. HTML import with several chapters (nodes move between documents while splitting).
    const hb = htmlToBook(evilHtml(), "evil.html");
    const hroots = [];
    for (let i = 0; i < hb.spine.length; i++) hroots.push(await hb.chapter(i));
    box.append(...hroots);
    check("HTML import: split into chapters", hb.spine.length >= 2, hb.spine.length);
    check("HTML import: nothing dangerous left", hroots.every((r) => !audit(r).length), hroots.map(audit).flat().join(" "));

    // 3. FB2: a binary that claims to be HTML, and an SVG binary.
    const fb = fb2ToBook(evilFb2(), "evil.fb2");
    const froot = await fb.chapter(0);
    box.append(froot);
    check("FB2: nothing dangerous left", !audit(froot).length, audit(froot).join(" "));
    const types = [];
    for (const im of froot.querySelectorAll("img")) { const s = im.getAttribute("src") || ""; types.push(/^blob:/.test(s) ? "blob " + (await (await fetch(s)).blob()).type : s.slice(0, 18)); }
    check("FB2: no document-typed picture blobs (SVG as data:)", types.every((x) => !/^blob .*(html|xml|javascript|svg)/.test(x)), types.join(", "));
    fb.close();

    // 4. Entity expansion in an XML feed stays bounded.
    const t0 = performance.now();
    const d = new DOMParser().parseFromString(laughsFeed(), "application/xml");
    const len = (d.documentElement.textContent || "").length, ms = Math.round(performance.now() - t0);
    check("XML entity expansion is bounded", ms < 3000 && len < 5e6, `${ms} ms, ${len} chars`);

    // 5. Remote feeds are read with a size cap.
    const opds = await import("../opds.js");
    let capped = false;
    try { await opds.readLimited(new Response(new Blob([new Uint8Array(2048)])), 1024); } catch { capped = true; }
    check("catalog feed size is capped", capped && typeof opds.readLimited === "function");
    check("catalog only fetches http(s)", opds.okUrl("https://x.example/feed") && !opds.okUrl("javascript:alert(1)") && !opds.okUrl("file:///etc/passwd") && !opds.okUrl("blob:" + location.origin + "/x"));

    // Let any image error / load events fire, then look for script hits.
    await sleep(800);
    check("no payload ran", !(window.__fbPwned || []).length, (window.__fbPwned || []).join(", "));
  } catch (e) {
    check("security checks ran", false, e && e.stack || e);
  } finally { box.remove(); }
  return out;
}
