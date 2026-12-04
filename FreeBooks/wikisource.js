// FreeBooks: more free sources and "read it later" (Pocket-style) without a server.
//  - Wikisource: search the free library of source texts in many languages and
//    turn a whole work (all its chapter subpages) into a book on this device.
//  - Wikipedia: save any article as a book to read offline.
//  - Paste: turn copied text, Markdown or HTML (or a Wikipedia/Wikisource link)
//    into a book.
// All through Wikimedia's public, keyless, CORS-enabled APIs (CC BY-SA texts).
import { h, icon, toast, dialog, fetchJSON } from "../core/core.js";
import { patchBook } from "./store.js";
import { importFiles } from "./books.js";
import { wsSubpages } from "./logic.js";
import { emptyState, btn, go, readHref, errorBox } from "./ui.js";
import { esc } from "./formats.js";

export const WS_LANGS = [["en", "English"], ["fr", "Français"], ["de", "Deutsch"], ["es", "Español"], ["it", "Italiano"], ["pt", "Português"], ["ru", "Русский"], ["pl", "Polski"], ["nl", "Nederlands"], ["sv", "Svenska"], ["la", "Latina"], ["zh", "中文"]];
const SUGGEST = { en: ["Shakespeare sonnets", "Gettysburg Address", "Grimm fairy tales", "Emily Dickinson poems", "Federalist Papers", "Sherlock Holmes"], fr: ["Victor Hugo", "Fables de La Fontaine", "Baudelaire"], de: ["Goethe", "Kafka", "Grimm Märchen"], es: ["Cervantes", "Bécquer"] };
const MAX_PAGES = 200;
const restUrl = (site, lang, title) => `https://${lang}.${site}.org/api/rest_v1/page/html/${encodeURIComponent(title.replace(/ /g, "_"))}`;
const pageUrl = (site, lang, title) => `https://${lang}.${site}.org/wiki/${encodeURIComponent(title.replace(/ /g, "_")).replace(/%2F/g, "/")}`;

async function fetchHtml(url, timeout = 20000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (r.status === 404) throw new Error("That page doesn't exist.");
    if (!r.ok) throw new Error("Wikimedia answered with an error (HTTP " + r.status + ").");
    return new DOMParser().parseFromString(await r.text(), "text/html");
  } catch (e) {
    if (e.name === "AbortError") throw new Error("Wikimedia took too long to answer.");
    if (e instanceof TypeError) throw new Error(navigator.onLine === false ? "You're offline." : "Couldn't reach Wikimedia.");
    throw e;
  } finally { clearTimeout(t); }
}

/* --------------------------------------------------------------- search */
export async function searchWikisource(q, lang = "en") {
  const u = `https://${lang}.wikisource.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srnamespace=0&srlimit=40&srprop=snippet%7Cwordcount&format=json&origin=*`;
  const j = await fetchJSON(u, { timeout: 15000, retries: 1 });
  const seen = new Set(), out = [];
  for (const r of (j.query && j.query.search) || []) {
    const root = r.title.split("/")[0];
    if (seen.has(root)) continue;
    seen.add(root);
    const snip = new DOMParser().parseFromString(r.snippet || "", "text/html").body.textContent.replace(/\s+/g, " ").trim();
    out.push({ title: root, snippet: root === r.title ? snip : "", sub: root !== r.title });
  }
  return out;
}

// Clean a Parsoid page: drop headers/navigation/edit links, images and styles.
function clean(doc, site) {
  doc.querySelectorAll("script, style, link, meta, .ws-noexport, .noprint, #ws-data, .wst-header, .mw-editsection, img, figure, .thumb, .navbox, .infobox, .hatnote, .metadata, .ambox, .sistersitebox, .mw-empty-elt, .reference, .mw-ref, .portalbox, .side-box").forEach((n) => n.remove());
  if (site === "wikipedia") doc.querySelectorAll("section").forEach((s) => { const hd = s.querySelector(":scope > h2"); if (hd && /^(references|external links|notes|sources|further reading|bibliography|citations|footnotes|see also)$/i.test(hd.textContent.trim())) s.remove(); });
  // Relative links between wiki pages can't be followed inside the book.
  doc.querySelectorAll("a[href^='./']").forEach((a) => a.replaceWith(...a.childNodes));
  return doc.body ? doc.body.innerHTML : "";
}
const textLen = (doc) => (doc.body ? doc.body.textContent.replace(/\s+/g, " ").trim().length : 0);

// Main page of a work: details, chapter list, or other versions.
export async function workInfo(title, lang = "en") {
  const doc = await fetchHtml(restUrl("wikisource", lang, title));
  const q = (s) => (doc.querySelector(s) || {}).textContent;
  const author = (q("#ws-author") || "").replace(/\s+/g, " ").trim();
  const year = (q("#ws-year") || "").trim();
  const hrefs = [...doc.querySelectorAll("a[href^='./']")].map((a) => a.getAttribute("href"));
  const subs = wsSubpages(hrefs, title);
  const linked = [...new Set(hrefs.map((x) => { try { return decodeURIComponent(x.slice(2).split("#")[0]).replace(/_/g, " "); } catch { return ""; } }).filter((t) => t && !t.includes(":") && t !== title))];
  // "Versions of …" pages link to editions whose titles start with the work's title.
  const editions = linked.filter((t) => t.startsWith(title + " (") || (t.startsWith(title + "/") === false && t.includes("/" + title)));
  const disambig = !subs.length && (editions.length >= 2 || !!doc.querySelector(".disambig, #disambig, .mw-disambig, .versionpage, .wst-versions") || /(versions of|this is a disambiguation|other versions)/i.test(doc.body.textContent.slice(0, 1500)) || textLen(doc) < 1500);
  const versions = disambig ? (editions.length >= 2 ? editions : linked.filter((t) => !t.includes("/"))).slice(0, 30) : [];
  const first = [...doc.querySelectorAll("p")].map((p) => p.textContent.replace(/\s+/g, " ").trim()).find((t) => t.length > 80) || "";
  return { title, lang, author, year, subs, versions, disambig, first, doc };
}

// Download the whole work and add it to the library as a book.
export async function downloadWork(info, onProgress = () => {}) {
  const { title, lang, author, year } = info;
  const sections = [];
  const lead = clean(info.doc, "wikisource");
  sections.push(`<section><h1>${esc(title)}</h1>${author ? `<p><em>${esc(author)}</em>${year ? ", " + esc(year) : ""}</p>` : ""}<p class="ws-credit">From Wikisource, the free library (CC BY-SA 4.0 / public domain).</p>${info.subs.length ? "" : lead}</section>`);
  // Expand one level of nesting: parts that are just lists of chapters.
  let queue = info.subs.slice(0, MAX_PAGES);
  const pages = [];
  let done = 0;
  const fetchOne = async (sub) => {
    const d = await fetchHtml(restUrl("wikisource", lang, sub)).catch(() => null);
    done++; onProgress(done, queue.length);
    return d;
  };
  const run = async (list) => {
    const out = new Array(list.length);
    let i = 0;
    await Promise.all(Array.from({ length: 3 }, async () => { while (i < list.length) { const k = i++; out[k] = await fetchOne(list[k]); } }));
    return out;
  };
  const docs = await run(queue);
  for (let k = 0; k < queue.length; k++) {
    const d = docs[k];
    if (!d) continue;
    const kids = wsSubpages([...d.querySelectorAll("a[href^='./']")].map((a) => a.getAttribute("href")), queue[k]);
    if (kids.length && textLen(d) < 2500 && pages.length + kids.length < MAX_PAGES) {
      const sub = await run(kids);
      kids.forEach((kt, j) => sub[j] && pages.push([kt, sub[j]]));
    } else pages.push([queue[k], d]);
  }
  for (const [sub, d] of pages) {
    const name = sub.split("/").pop().replace(/_/g, " ");
    sections.push(`<section><h2>${esc(name)}</h2>${clean(d, "wikisource")}</section>`);
  }
  if (info.subs.length && !pages.length) throw new Error("Couldn't download the chapters of this work.");
  return addHtmlBook({ title, author, lang, sections, url: pageUrl("wikisource", lang, title), origin: "wikisource", subjects: ["Wikisource"] });
}

async function addHtmlBook({ title, author, lang, sections, url, origin, subjects = [] }) {
  const html = `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><title>${esc(title)}</title>${author ? `<meta name="author" content="${esc(author)}">` : ""}</head><body>\n${sections.join("\n")}\n</body></html>`;
  const file = new File([html], `${title.replace(/[\\/:*?"<>|]+/g, " ").slice(0, 80)} (${origin === "wikipedia" ? "Wikipedia" : origin === "paste" ? "pasted" : "Wikisource"}).html`, { type: "text/html" });
  const added = await importFiles([file], { source: { origin, url } });
  if (!added.length) throw new Error("Couldn't add the book.");
  const b = added[0];
  await patchBook(b.id, { title, author: author || b.author || "", lang: lang || b.lang, subjects: [...new Set([...(b.subjects || []), ...subjects])], status: "reading" });
  return b;
}

/* ------------------------------------------------------------ Wikipedia */
export async function saveWikipedia(input, lang = "en") {
  let title = String(input || "").trim();
  const m = /^https?:\/\/([a-z-]+)\.(?:m\.)?wikipedia\.org\/wiki\/([^?#]+)/i.exec(title);
  if (m) { lang = m[1]; title = decodeURIComponent(m[2]).replace(/_/g, " "); }
  if (!title) throw new Error("Type an article name.");
  const doc = await fetchHtml(restUrl("wikipedia", lang, title));
  const real = (doc.querySelector("title") || {}).textContent || title;
  const body = clean(doc, "wikipedia");
  if (!body.trim()) throw new Error("That article is empty.");
  return addHtmlBook({ title: real.replace(/<[^>]+>/g, ""), author: "Wikipedia", lang, sections: [`<section><h1>${esc(real)}</h1><p class="ws-credit">From Wikipedia, the free encyclopedia (CC BY-SA 4.0). Saved ${esc(new Date().toLocaleDateString())}.</p></section>`, body], url: pageUrl("wikipedia", lang, title), origin: "wikipedia", subjects: ["Wikipedia"] });
}

/* ------------------------------------------------------------ preview UI */
export async function workDialog(title, lang = "en") {
  const body = h("div.stack", h("div.loading", h("div.spinner")));
  let close = () => {};
  dialog({ title, wide: true, body, actions: [{ label: "Close" }], onOpen: (_b, c) => { close = c; } });
  let info;
  try { info = await workInfo(title, lang); } catch (e) { body.replaceChildren(errorBox(e, () => { close(); workDialog(title, lang); })); return; }
  const status = h("p.small.muted", "");
  const get = btn("primary", "download", info.subs.length ? `Add all ${info.subs.length} parts to my library` : "Add to my library", async () => {
    get.disabled = true;
    status.textContent = "Downloading…";
    try {
      const b = await downloadWork(info, (n, of) => { status.textContent = `Downloading part ${n} of ${of}…`; });
      close(); go(readHref(b.id));
    } catch (e) { status.textContent = e.message; get.disabled = false; }
  });
  body.replaceChildren(
    h("p", [info.author, info.year].filter(Boolean).join(", ") || h("span.muted", "Author unknown")),
    info.first ? h("p.small.ws-first", info.first.length > 500 ? info.first.slice(0, 500) + "…" : info.first) : null,
    info.disambig && info.versions.length ? h("div.stack", h("p.small.muted", "This page lists several versions or works. Pick one:"),
      h("div.list", info.versions.map((v) => h("button.item", { type: "button", onclick: () => { close(); workDialog(v, lang); } }, h("span.meta", h("span.title", v)))))) : null,
    !(info.disambig && info.versions.length) ? h("div.row.wrap", get, h("a.btn.ghost", { href: pageUrl("wikisource", lang, title), target: "_blank", rel: "noopener" }, "Open on Wikisource")) : h("a.btn.ghost", { href: pageUrl("wikisource", lang, title), target: "_blank", rel: "noopener" }, "Open on Wikisource"),
    status,
    h("p.small.muted", "Wikisource texts are public domain or CC BY-SA. The book is built on this device and works offline."));
}

export function wikisourcePage(q = {}) {
  const lang = q.lang || "en";
  const page = h("div.page.ws-page");
  const input = h("input.input", { type: "search", name: "q", value: q.q || "", placeholder: "Search Wikisource: poems, speeches, novels, letters", "aria-label": "Search Wikisource", enterkeyhint: "search" });
  const langSel = h("select.input.sm-select", { "aria-label": "Wikisource language" }, WS_LANGS.map(([v, l]) => h("option", { value: v, selected: v === lang }, l)));
  const submit = (e) => { e && e.preventDefault(); const v = input.value.trim(); go(`#/wikisource?lang=${langSel.value}` + (v ? "&q=" + encodeURIComponent(v) : "")); };
  langSel.addEventListener("change", submit);
  const out = h("div");
  const wpIn = h("input.input", { type: "search", placeholder: "Article name or wikipedia.org link", "aria-label": "Wikipedia article" });
  const wpStatus = h("span.small.muted", "");
  page.append(
    h("div.page-head", h("h1", "Wikisource & Wikipedia")),
    h("p.muted", "Wikisource is a free library of public-domain texts transcribed by volunteers: novels, poetry, speeches, letters and historical documents in many languages."),
    h("form.row.wrap.ws-search", { role: "search", onsubmit: submit }, h("div.search.grow", h("span", { html: icon("search"), style: "display:contents" }), input), langSel, h("button.btn.primary", { type: "submit" }, "Search")),
    out,
    h("section.card.ws-card",
      h("h2.sm-h", "Save a Wikipedia article"),
      h("p.small.muted", "Read any article as a book, offline, with highlights and read-aloud."),
      h("form.row.wrap", { onsubmit: async (e) => {
        e.preventDefault();
        wpStatus.textContent = "Saving…";
        try { const b = await saveWikipedia(wpIn.value, langSel.value); go(readHref(b.id)); } catch (er) { wpStatus.textContent = er.message; }
      } }, h("div.grow", wpIn), h("button.btn", { type: "submit" }, "Save")), wpStatus),
    h("section.card.ws-card",
      h("h2.sm-h", "Read it later"),
      h("p.small.muted", "Paste an article, notes, a story or any text and read it here like a book."),
      btn("", "file", "Paste text…", () => pasteDialog())));
  if (!q.q) {
    out.append(h("div.chips.wrap.ws-suggest", (SUGGEST[lang] || SUGGEST.en).map((s) => h("a.chip", { href: `#/wikisource?lang=${lang}&q=${encodeURIComponent(s)}` }, s))));
  } else {
    out.append(h("div.loading", h("div.spinner")));
    searchWikisource(q.q, lang).then((rs) => {
      out.replaceChildren(rs.length ? h("div.list.ws-results", rs.map((r) => h("button.item", { type: "button", onclick: () => workDialog(r.title, lang) },
        h("span.thumb", { html: icon("book") }), h("span.meta", h("span.title", r.title), r.snippet ? h("span.sub", r.snippet.slice(0, 160)) : r.sub ? h("span.sub", "Has chapters") : null))))
        : emptyState("search", "No results", `Nothing on Wikisource for "${q.q}". Try fewer words or another language.`));
    }, (e) => out.replaceChildren(errorBox(e, () => dispatchEvent(new HashChangeEvent("hashchange")))));
  }
  return page;
}

/* ------------------------------------------------------------- paste */
export async function pasteDialog(initial = "") {
  const title = h("input.input", { placeholder: "Title (optional)", "aria-label": "Title" });
  const ta = h("textarea.input.paste-ta", { rows: 10, placeholder: "Paste text, Markdown or HTML here. A Wikipedia or Wikisource link works too.", "aria-label": "Text to read" }, initial);
  const status = h("p.small.muted", "");
  const fromClip = btn("ghost.sm", "file", "Paste from clipboard", async () => {
    try { ta.value = await navigator.clipboard.readText(); if (!ta.value) status.textContent = "The clipboard is empty."; } catch { status.textContent = "Clipboard access was blocked. Long-press or Ctrl+V into the box instead."; }
  });
  const v = await dialog({ title: "Read it later", wide: true, body: h("div.stack", title, ta, h("div.row.wrap", navigator.clipboard && navigator.clipboard.readText ? fromClip : null, h("span.grow"), status)),
    actions: [{ label: "Cancel", value: null }, { label: "Read", primary: true, value: () => ({ t: title.value.trim(), x: ta.value }) }], onOpen: () => setTimeout(() => ta.focus(), 30) });
  if (!v || !v.x.trim()) return;
  const text = v.x.trim();
  try {
    const wp = /^https?:\/\/[a-z-]+\.(?:m\.)?wikipedia\.org\/wiki\/\S+$/i.test(text);
    const ws = /^https?:\/\/([a-z-]+)\.wikisource\.org\/wiki\/([^?#\s]+)$/i.exec(text);
    if (wp) { toast("Saving the article…"); const b = await saveWikipedia(text); go(readHref(b.id)); return; }
    if (ws) { workDialog(decodeURIComponent(ws[2]).replace(/_/g, " "), ws[1]); return; }
    const isHtml = /^<(!doctype|html|body|article|div|p|h\d|section)\b/i.test(text);
    const isMd = !isHtml && /(^|\n)(#{1,6} |\* |- |> |\d+\. )|\*\*[^*]+\*\*/.test(text);
    const name = (v.t || text.split("\n").find((l) => l.trim()).replace(/^#+\s*/, "").slice(0, 60) || "Pasted text").replace(/[\\/:*?"<>|]+/g, " ").trim();
    const file = new File([text], `${name}.${isHtml ? "html" : isMd ? "md" : "txt"}`, { type: isHtml ? "text/html" : isMd ? "text/markdown" : "text/plain" });
    const added = await importFiles([file], { source: { origin: "paste" } });
    if (added[0]) { if (v.t) await patchBook(added[0].id, { title: v.t }); go(readHref(added[0].id)); }
  } catch (e) { toast(e.message); }
}
