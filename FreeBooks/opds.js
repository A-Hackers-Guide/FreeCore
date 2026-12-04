// FreeBooks OPDS catalogs: browse and download from any OPDS feed (OPDS 1.x
// Atom/XML and OPDS 2 JSON), e.g. a library server you run yourself, as long as
// the server allows web apps to read it (CORS). Downloads are imported like your
// own files and stay on this device. Feed list: localStorage "freebooks.opds".
import { h, icon, toast, dialog, promptDialog, confirmDialog, uid, fmt } from "../core/core.js";
import { store } from "./store.js";
import { importFiles } from "./books.js";
import { downloadItem } from "./sources.js";
import { formatOf } from "./formats.js";
import { emptyState, btn, go, readHref, errorBox, backLink, cover } from "./ui.js";
import { text as str, webUrl } from "./safe.js";

export const BUILTIN = [
  { id: "ol", title: "Open Library — free to read", url: "https://openlibrary.org/opds/search?query=classics&mode=open_access", builtin: true, desc: "Open-access books listed by the Internet Archive's Open Library (many are Standard Ebooks editions)." },
];
export const catalogs = () => [...BUILTIN, ...store.get("opds", [])];
const feedHref = (u) => "#/opds/feed?u=" + encodeURIComponent(u);
// Your own catalogs always show where they point (a description alone could pretend to be anything).
const hostOf = (u) => { try { return new URL(u).host; } catch { return ""; } };

const ACQ_TYPES = /epub|pdf|cbz|comicbook|fictionbook|fb2|x-mobipocket|text\/plain|text\/html/i;
const typeLabel = (t, href = "") => /epub/i.test(t) ? "EPUB" : /pdf/i.test(t) ? "PDF" : /cbz|comicbook/i.test(t) ? "CBZ" : /fb2|fictionbook/i.test(t) ? "FB2" : /mobi/i.test(t) ? "MOBI" : /text\/plain/i.test(t) ? "Text" : /html/i.test(t) ? "HTML" : (href.split(".").pop() || "File").toUpperCase();
const canOpen = (t) => !/mobi/i.test(t);

/* --------------------------------------------------------------- parsing */
// Normalised feed: { title, entries: [{ kind: "nav"|"pub", title, href, author, summary, cover, acq: [{ href, type, rel }], alt: [href] }],
//                    next, prev, search (template with {searchTerms}), facets: [{ title, href }] }

// Feeds come from any server the user adds: only web addresses are fetched, and
// a feed is read with a size cap (a huge or endless answer can't eat the memory).
export const FEED_MAX = 20 * 1024 * 1024;
// A book file from a catalog is read with a cap too (the biggest comics are a few hundred MB).
export const BOOK_MAX = 400 * 1024 * 1024;
const MAX_ENTRIES = 2000, MAX_LINKS = 60, MAX_FACETS = 200;
const arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
export const okUrl = (u) => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } };
async function readCapped(r, max, msg) {
  const len = +r.headers.get("content-length") || 0;
  if (len > max) throw new Error(msg);
  if (!r.body) return new Blob([]);
  const reader = r.body.getReader(), parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (got > max) { reader.cancel().catch(() => {}); throw new Error(msg); }
    parts.push(value);
  }
  return new Blob(parts, { type: r.headers.get("content-type") || "" });
}
export async function readLimited(r, max = FEED_MAX) {
  return new TextDecoder().decode(await (await readCapped(r, max, "This catalog page is too big to read.")).arrayBuffer());
}

async function fetchFeed(url) {
  if (!okUrl(url)) throw new Error("That isn't a web address (it must start with https://).");
  let r;
  try { r = await fetch(url, { headers: { Accept: "application/opds+json, application/atom+xml, application/xml;q=0.9, */*;q=0.8" } }); }
  catch { throw new Error("Couldn't reach this catalog. It may be offline, or it doesn't allow web apps to read it (the server must send an Access-Control-Allow-Origin header)."); }
  if (r.status === 401 || r.status === 403) throw new Error("This catalog needs a login. FreeBooks only supports open catalogs.");
  if (!r.ok) throw new Error("The catalog answered with an error (HTTP " + r.status + ").");
  const type = r.headers.get("content-type") || "";
  const text = await readLimited(r);
  const base = r.url || url;
  if (/json/.test(type) || /^\s*\{/.test(text)) {
    let j;
    try { j = JSON.parse(text); } catch { throw new Error("This address isn't an OPDS catalog (couldn't read the feed)."); }
    return parseJson(j, base);
  }
  return parseAtom(text, base);
}

const abs = (href, base) => { try { return new URL(String(href ?? ""), base).href; } catch { return ""; } };
// A picture address from a feed: web addresses only.
const pic = (href, base) => webUrl(abs(href, base));

// Feeds are read as untrusted text: every field is a capped string, lists are
// capped, and a damaged feed gives a readable error instead of a crash.
export function parseAtom(text, base) {
  const d = new DOMParser().parseFromString(text, "application/xml");
  if (d.getElementsByTagName("parsererror").length) throw new Error("This address isn't an OPDS catalog (couldn't read the feed).");
  const feed = d.documentElement;
  const kids = (el, name) => Array.from(el.children).filter((c) => c.localName === name);
  const kid = (el, name) => kids(el, name)[0] || null;
  const text1 = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
  const links = (el) => kids(el, "link").slice(0, MAX_LINKS).map((l) => ({ rel: l.getAttribute("rel") || "", type: l.getAttribute("type") || "", href: abs(l.getAttribute("href") || "", base), title: l.getAttribute("title") || "", facetGroup: l.getAttributeNS("http://opds-spec.org/2010/catalog", "facetGroup") || l.getAttribute("opds:facetGroup") || "" }));
  const fl = links(feed);
  const out = { title: str(text1(kid(feed, "title")), 300) || "Catalog", entries: [], facets: [] };
  out.next = (fl.find((l) => l.rel === "next") || {}).href || "";
  out.prev = (fl.find((l) => l.rel === "previous" || l.rel === "prev") || {}).href || "";
  const s = fl.find((l) => l.rel === "search");
  if (s) out.searchDesc = s;
  out.facets = fl.filter((l) => /facet/.test(l.rel)).slice(0, MAX_FACETS).map((l) => ({ title: str((l.facetGroup ? l.facetGroup + ": " : "") + l.title, 200), href: l.href }));
  for (const e of kids(feed, "entry").slice(0, MAX_ENTRIES)) {
    const ls = links(e);
    const acq = ls.filter((l) => /acquisition/.test(l.rel) && !/sample|preview|borrow|buy|subscribe/.test(l.rel));
    const img = ls.find((l) => /image\/thumbnail|thumbnail/.test(l.rel)) || ls.find((l) => /opds-spec.org\/image|cover/.test(l.rel));
    const nav = ls.find((l) => /atom\+xml|opds\+json|opds-catalog/.test(l.type) && !/alternate|related/.test(l.rel) || /subsection|collection|start/.test(l.rel));
    const authors = kids(e, "author").slice(0, 20).map((a) => text1(kid(a, "name"))).filter(Boolean);
    const summary = str(text1(kid(e, "summary")) || text1(kid(e, "content")), 4000);
    const title = str(text1(kid(e, "title")), 500);
    if (acq.length || ls.some((l) => /acquisition/.test(l.rel))) out.entries.push({ kind: "pub", title, author: str(authors.join(", "), 500), summary, cover: img ? webUrl(img.href) : "", acq, alt: [], samples: ls.filter((l) => /sample|preview/.test(l.rel)) });
    else if (nav) out.entries.push({ kind: "nav", title, summary, href: nav.href });
  }
  return out;
}

export function parseJson(j, base) {
  if (!j || typeof j !== "object" || Array.isArray(j)) throw new Error("This address isn't an OPDS catalog (couldn't read the feed).");
  const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  const L = (list) => arr(list, MAX_LINKS).map(obj).map((l) => ({ rel: arr([].concat(l.rel || []), 10).map((r) => str(r, 200)).join(" "), type: str(l.type, 200), href: abs(l.href, base), title: str(l.title, 200), templated: l.templated === true }));
  const fl = L(j.links);
  const out = { title: str(obj(j.metadata).title, 300) || "Catalog", entries: [], facets: [] };
  out.next = (fl.find((l) => /\bnext\b/.test(l.rel)) || {}).href || "";
  out.prev = (fl.find((l) => /\bprev(ious)?\b/.test(l.rel)) || {}).href || "";
  const s = fl.find((l) => /\bsearch\b/.test(l.rel) && l.templated);
  if (s) out.search = s.href.replace(/\{\?([^}]+)\}/, (_, vars) => "?" + vars.split(",").filter((v) => v === "query").map((v) => v + "={searchTerms}").join("&")).replace(/\{query\}/, "{searchTerms}");
  for (const f of arr(j.facets, MAX_FACETS).map(obj)) for (const l of L(f.links)) if (out.facets.length < MAX_FACETS) out.facets.push({ title: str((str(obj(f.metadata).title, 100) ? str(obj(f.metadata).title, 100) + ": " : "") + l.title, 200), href: l.href });
  const groups = arr(j.groups, 100).map(obj);
  const navs = [...arr(j.navigation, MAX_ENTRIES), ...groups.flatMap((g) => arr(g.navigation, MAX_ENTRIES))].slice(0, MAX_ENTRIES).map(obj);
  for (const n of navs) out.entries.push({ kind: "nav", title: str(n.title, 300), href: abs(n.href, base), summary: "" });
  const pubs = [...arr(j.publications, MAX_ENTRIES), ...groups.flatMap((g) => arr(g.publications, MAX_ENTRIES))].slice(0, MAX_ENTRIES).map(obj);
  for (const p of pubs) {
    const m = obj(p.metadata);
    const ls = L(p.links);
    const acq = ls.filter((l) => /acquisition/.test(l.rel) && !/sample|preview|borrow|buy|subscribe/.test(l.rel));
    const alt = ls.filter((l) => /opds-publication\+json/.test(l.type) && /alternate/.test(l.rel) && !/loans\/loan/.test(l.href)).map((l) => l.href);
    const img = obj(arr(p.images, 1)[0]);
    const authors = arr([].concat(m.author || []), 20).map((a) => str(typeof a === "string" ? a : obj(a).name, 200)).filter(Boolean);
    out.entries.push({ kind: "pub", title: str(m.title, 500), author: str(authors.join(", "), 500), summary: str(m.description, 4000), cover: img.href ? pic(img.href, base) : "", acq, alt });
  }
  return out;
}

async function searchTemplate(feed) {
  if (feed.search) return feed.search;
  if (!feed.searchDesc) return "";
  if (/atom\+xml/.test(feed.searchDesc.type) && /\{searchTerms\}/.test(feed.searchDesc.href)) return feed.searchDesc.href;
  if (!okUrl(feed.searchDesc.href)) return "";
  try {
    const r = await fetch(feed.searchDesc.href);
    const d = new DOMParser().parseFromString(await readLimited(r, 1024 * 1024), "application/xml");
    const urls = Array.from(d.getElementsByTagNameNS("*", "Url"));
    const u = urls.find((x) => /atom|opds/.test(x.getAttribute("type") || "")) || urls[0];
    return u ? abs(u.getAttribute("template"), feed.searchDesc.href) : "";
  } catch { return ""; }
}

/* ---------------------------------------------------------------- pages */

export function opdsPage() {
  const page = h("div.page");
  const list = h("div.list");
  const render = () => list.replaceChildren(...catalogs().map((c) => h("div.item",
    h("span.thumb", { html: icon("library") }),
    h("a.meta", { href: feedHref(c.url) }, h("span.title", c.title), h("span.sub", c.builtin ? c.desc : [c.desc, hostOf(c.url)].filter(Boolean).join(" · "))),
    c.builtin ? null : h("button.icon-btn", { type: "button", "aria-label": "Remove " + c.title, html: icon("delete"), onclick: async () => {
      if (!(await confirmDialog("Remove catalog?", `"${c.title}" is removed from FreeBooks. Books you downloaded stay.`, "Remove", true))) return;
      store.set("opds", store.get("opds", []).filter((x) => x.id !== c.id)); render();
    } }))));
  render();
  page.append(h("div.page-head", h("h1", "Catalogs (OPDS)"), btn("primary", "add", "Add catalog", () => addCatalog().then(render))),
    h("p.muted", "Browse online libraries that publish an OPDS feed, including a library server you run yourself. Downloads are added to your library on this device."),
    list,
    h("details.card.small.opds-help", h("summary", "Your own server doesn't load?"),
      h("p", "Web apps can only read servers that allow it with a CORS header (Access-Control-Allow-Origin). Many home servers don't send it by default: put the server behind a reverse proxy (Caddy, nginx) that adds the header, or enable CORS in the server's settings if it has the option. Catalogs that need a login aren't supported.")));
  return page;
}

async function addCatalog() {
  const url = await promptDialog("Catalog address (OPDS feed URL)", { placeholder: "https://my-server.example/opds", okLabel: "Add", type: "url" });
  if (!url || !url.trim()) return;
  let u = url.trim();
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  toast("Checking the catalog…");
  try {
    const f = await fetchFeed(u);
    store.set("opds", [...store.get("opds", []), { id: uid(), title: f.title || new URL(u).host, url: u }]);
    toast(`Added "${f.title}".`);
  } catch (e) { dialog({ title: "Couldn't add this catalog", body: h("p", e.message) }); }
}

export async function opdsFeedPage(q = {}) {
  const url = q.u;
  const page = h("div.page");
  if (!url) { go("#/opds"); return page; }
  page.append(backLink("Back"));
  const body = h("div", h("div.loading", h("div.spinner")));
  page.append(body);
  let feed;
  try { feed = await fetchFeed(url); }
  catch (e) { body.replaceChildren(errorBox(e, () => dispatchEvent(new HashChangeEvent("hashchange")))); return page; }
  const tpl = await searchTemplate(feed);
  const parts = [h("div.page-head", h("h1", feed.title))];
  if (tpl) {
    const input = h("input.input", { type: "search", placeholder: "Search this catalog", "aria-label": "Search this catalog", value: q.q || "" });
    parts.push(h("form.search", { role: "search", onsubmit: (e) => { e.preventDefault(); const t = input.value.trim(); if (t) go(feedHref(tpl.replace("{searchTerms}", encodeURIComponent(t)).replace(/\{[^}]*\?\}/g, "")) + "&q=" + encodeURIComponent(t)); } },
      h("span", { html: icon("search"), style: "display:contents" }), input));
  }
  if (feed.facets.length) parts.push(h("div.chips.wrap.opds-facets", feed.facets.slice(0, 24).map((f) => h("a.chip", { href: feedHref(f.href) }, f.title))));
  const navs = feed.entries.filter((e) => e.kind === "nav");
  const pubs = feed.entries.filter((e) => e.kind === "pub");
  if (navs.length) parts.push(h("div.list.opds-nav", navs.map((n) => h("a.item", { href: feedHref(n.href) }, h("span.thumb", { html: icon("folder") }), h("span.meta", h("span.title", n.title), n.summary ? h("span.sub", n.summary.slice(0, 140)) : null)))));
  if (pubs.length) parts.push(h("div.opds-pubs", pubs.map(pubCard)));
  if (!navs.length && !pubs.length) parts.push(emptyState("library", "Nothing here", "This part of the catalog is empty."));
  parts.push(h("div.row.wrap.center.pt", feed.prev ? h("a.btn.ghost", { href: feedHref(feed.prev) }, "Previous page") : null, feed.next ? h("a.btn.ghost", { href: feedHref(feed.next) }, "Next page") : null));
  body.replaceChildren(...parts);
  return page;
}

function pubCard(p) {
  const actions = h("div.row.wrap.opds-acq");
  const fill = (acq) => {
    const usable = acq.filter((a) => ACQ_TYPES.test(a.type) || /\.(epub|pdf|cbz|fb2|txt)(\?|$)/i.test(a.href));
    actions.replaceChildren(...(usable.length ? usable.map((a) => btn(canOpen(a.type) ? "sm" : "sm.ghost", "download", typeLabel(a.type, a.href), () => getPub(p, a), canOpen(a.type) ? {} : { disabled: true, title: "FreeBooks can't open this format" }))
      : [h("span.small.muted", acq.length ? "Not available in a format FreeBooks opens." : "No free download.")]));
  };
  if (p.acq.length) fill(p.acq);
  else if (p.alt.length) actions.append(btn("sm.ghost", "download", "Get", async (e) => {
    e.currentTarget.disabled = true;
    try { const f = await fetchFeed(p.alt[0]); const pub = f.entries.find((x) => x.kind === "pub"); fill(pub ? pub.acq : []); }
    catch (er) { actions.replaceChildren(h("span.small.muted", er.message)); }
  }));
  else fill([]);
  return h("article.card.opds-pub",
    h("div.opds-cover", cover({ title: p.title, author: p.author }, { size: "mini", src: p.cover })),
    h("div.grow", h("h3", p.title), p.author ? h("p.small.muted", p.author) : null, p.summary ? h("p.small.opds-sum", p.summary.replace(/<[^>]+>/g, " ").slice(0, 260) + (p.summary.length > 260 ? "…" : "")) : null, actions));
}

async function getPub(p, a) {
  // Standard Ebooks links need their download-token dance (handled in sources.js).
  const se = /^https:\/\/standardebooks\.org\/ebooks\/(.+?)\/downloads\//.exec(a.href);
  try {
    let file;
    toast("Downloading…");
    if (se) {
      const { blob } = await downloadItem({ source: "se", slug: se[1], epub: a.href.replace(/\?.*$/, "") });
      file = new File([blob], `${p.title}.epub`, { type: "application/epub+zip" });
    } else {
      if (!okUrl(a.href)) throw new Error("That download link isn't a web address.");
      const r = await fetch(a.href);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const blob = await readCapped(r, BOOK_MAX, "This book file is too big to download.");
      const ext = typeLabel(a.type, a.href).toLowerCase().replace("text", "txt");
      const cd = r.headers.get("content-disposition") || "";
      const fname = (/filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(cd.slice(0, 2000)) || [])[1];
      let dec = "";
      try { dec = fname ? decodeURIComponent(fname) : ""; } catch { dec = fname || ""; }
      const name = dec ? dec.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").slice(0, 120) : `${p.title.replace(/[\\/:*?"<>|]+/g, " ").slice(0, 80)}.${ext}`;
      file = new File([blob], formatOf(name, blob.type) ? name : `${name}.${ext}`, { type: a.type.split(";")[0] || blob.type });
    }
    const added = await importFiles([file], { source: { kind: "opds", url: a.href } });
    if (added[0]) {
      const { patchBook } = await import("./store.js");
      await patchBook(added[0].id, (b) => ({ title: b.title && b.title !== file.name.replace(/\.[^.]+$/, "") ? b.title : p.title, author: b.author || p.author }));
      toast(`Added "${p.title}".`, { action: "Read", onAction: () => go(readHref(added[0].id)) });
    }
  } catch (e) {
    dialog({ title: "Couldn't download", body: h("p", (e && e.message === "Failed to fetch") ? "The catalog's file server doesn't allow web apps to download from it (no CORS header)." : e.message) });
  }
}
