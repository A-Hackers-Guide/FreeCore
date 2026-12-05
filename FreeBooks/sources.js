// FreeBooks catalogue sources. All free, keyless and CORS-enabled (checked):
//   Project Gutenberg via Gutendex   gutendex.com/books          (catalogue, covers, EPUB links)
//   Standard Ebooks                  standardebooks.org          (search pages + EPUB downloads send CORS headers)
//   Internet Archive                 archive.org advancedsearch / metadata / .txt downloads (Gutenberg mirror)
//   Open Library                     openlibrary.org search/works (search results with free-to-read scans, first published year, subjects, descriptions, covers)
//   (checked December 2026, dropped: Standard Ebooks OPDS answers 401 without auth; the LibriVox API sends no CORS headers,
//    so audiobooks stay on the Internet Archive route in audio.js)
//   Wikipedia / Wiktionary REST      author summaries, word definitions
// Only public-domain / openly licensed books are listed.
import { fetchJSON, cached } from "../core/core.js";
import { hideAdult } from "../core/clean.js";
import { olSearchUrl, parseOlSearch, freeScansUrl, freeScanSet, olItems, dedupeBooks } from "./olsource.js";

/* ------------------------------------------------------------ helpers */

const GD = "https://gutendex.com/books";
const SE = "https://standardebooks.org";
const IA = "https://archive.org";

// "Austen, Jane" -> "Jane Austen"
export function personName(n = "") {
  n = String(n).replace(/\s*\(.*?\)\s*/g, " ").replace(/,?\s*\d{3,4}\??-\d{0,4}\??.*$/, "").trim();
  const m = /^([^,]+),\s*(.+)$/.exec(n);
  return (m ? `${m[2]} ${m[1]}` : n).replace(/\s+/g, " ").trim();
}

async function fetchText(url, { timeout = 15000 } = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { status: r.status });
    return await r.text();
  } finally { clearTimeout(t); }
}

// Gutendex/Gutenberg can be slow or down for maintenance; after a failure we
// skip it for a few minutes and use the Internet Archive's Gutenberg mirror.
let gdDownUntil = 0;
export const gutendexDown = () => Date.now() < gdDownUntil;
async function gutendex(params) {
  if (gutendexDown()) throw new Error("Gutendex unavailable");
  const qs = new URLSearchParams({ copyright: "false", ...params });
  const url = `${GD}?${qs}`;
  try {
    return await cached("gd:" + qs, 30 * 60e3, () => fetchJSON(url, { timeout: 6000, retries: 0 }));
  } catch (e) { gdDownUntil = Date.now() + 5 * 60e3; throw e; }
}

/* ------------------------------------------------------- normalisers */
// Catalogue item: { key, source, title, authors: [{ name, birth, death }], cover, langs, subjects,
//                   downloads, summary, gid, formats, url }

export function gdItem(b) {
  return {
    key: "g" + b.id,
    source: "gutenberg",
    gid: b.id,
    title: b.title,
    authors: (b.authors || []).map((a) => ({ name: personName(a.name), sort: a.name, birth: a.birth_year, death: a.death_year })),
    translators: (b.translators || []).map((a) => personName(a.name)),
    cover: (b.formats || {})["image/jpeg"] || `https://www.gutenberg.org/cache/epub/${b.id}/pg${b.id}.cover.medium.jpg`,
    langs: b.languages || [],
    subjects: [...new Set([...(b.bookshelves || []).map((s) => s.replace(/^Browsing:\s*/, "")), ...(b.subjects || []).map((s) => s.split(" -- ")[0])])].slice(0, 10),
    downloads: b.download_count || 0,
    summary: (b.summaries || [])[0] || "",
    formats: b.formats || {},
    url: `https://www.gutenberg.org/ebooks/${b.id}`,
  };
}

const IA_LANG = { eng: "en", english: "en", fre: "fr", french: "fr", ger: "de", german: "de", spa: "es", spanish: "es", ita: "it", italian: "it", por: "pt", dut: "nl", fin: "fi", lat: "la", swe: "sv", dan: "da", nor: "no", rus: "ru", chi: "zh", jpn: "ja", gre: "el", pol: "pl", hun: "hu", cze: "cs", tgl: "tl", esp: "eo" };
export function iaItem(d) {
  const m = /(\d+)gut$/.exec(d.identifier || "");
  const gid = m ? +m[1] : null;
  const creator = Array.isArray(d.creator) ? d.creator[0] : d.creator;
  const langs = [].concat(d.language || []).map((l) => IA_LANG[String(l).toLowerCase()] || String(l).slice(0, 2).toLowerCase());
  return {
    key: gid ? "g" + gid : "ia:" + d.identifier,
    source: gid ? "gutenberg" : "ia",
    gid,
    ia: d.identifier,
    title: Array.isArray(d.title) ? d.title[0] : d.title || d.identifier,
    authors: creator ? [{ name: personName(creator), sort: creator }] : [],
    cover: gid ? `https://www.gutenberg.org/cache/epub/${gid}/pg${gid}.cover.medium.jpg` : `${IA}/services/img/${d.identifier}`,
    coverAlt: `${IA}/services/img/${d.identifier}`,
    langs,
    subjects: [].concat(d.subject || []).slice(0, 8),
    downloads: d.downloads || 0,
    summary: "",
    url: gid ? `https://www.gutenberg.org/ebooks/${gid}` : `${IA}/details/${d.identifier}`,
  };
}

function seItemsFromHtml(html) {
  const d = new DOMParser().parseFromString(html, "text/html");
  const items = [];
  for (const li of d.querySelectorAll('li[typeof="schema:Book"]')) {
    const slug = (li.getAttribute("about") || "").replace(/^\/ebooks\//, "");
    if (!slug) continue;
    const title = (li.querySelector('[property="schema:name"]') || {}).textContent || slug;
    const authors = Array.from(li.querySelectorAll('.author [property="schema:name"]')).map((a) => ({ name: a.textContent.trim() }));
    const img = li.querySelector("img");
    items.push(seBase(slug, title.trim(), authors, img ? new URL(img.getAttribute("src"), SE).href : ""));
  }
  const next = d.querySelector('nav.pagination a[rel="next"]');
  const total = Number(((d.querySelector(".ebooks-toolbar, main")?.textContent || "").match(/of\s+([\d,]+)\s+ebooks/i) || [])[1]?.replace(/,/g, "") || 0);
  return { items, next: !!next || items.length >= 12, total };
}
function seBase(slug, title, authors, cover) {
  return {
    key: "se:" + slug, source: "se", slug, title, authors, cover: cover || `${SE}/ebooks/${slug}/downloads/cover-thumbnail.jpg`,
    langs: ["en"], subjects: [], downloads: 0, summary: "", url: `${SE}/ebooks/${slug}`,
  };
}

/* ------------------------------------------------------------ search */

export const SE_TAGS = ["adventure", "autobiography", "biography", "childrens", "comedy", "drama", "fantasy", "fiction", "horror", "memoir", "mystery", "nonfiction", "philosophy", "poetry", "satire", "science-fiction", "shorts", "spirituality", "travel"];

export async function searchStandard({ q = "", tag = "", sort = "popularity", page = 1, per = 24 } = {}) {
  // Standard Ebooks now redirects tag searches (tags[]=x) to /subjects/x, which
  // has no CORS header; a keyword search matches the subject tags and does.
  const query = [q, tag ? tag.replace(/-/g, " ") : ""].filter(Boolean).join(" ");
  const qs = new URLSearchParams({ query, sort, "per-page": String(per), page: String(page), view: "grid" });
  const html = await cached("se:" + qs, 60 * 60e3, () => fetchText(`${SE}/ebooks?${qs}`));
  return seItemsFromHtml(html);
}

export async function searchGutenberg({ q = "", topic = "", lang = "", page = 1, sort = "popular", author = "" } = {}) {
  try {
    const p = { page: String(page), sort };
    if (q || author) p.search = q || author;
    if (topic) p.topic = topic;
    if (lang) p.languages = lang;
    const r = await gutendex(p);
    return { items: hideAdult((r.results || []).filter((b) => b.media_type === "Text" || !b.media_type).map(gdItem), (b) => ({ subjects: b.subjects })), next: !!r.next, total: r.count || 0, via: "gutendex" };
  } catch {
    return searchArchiveGutenberg({ q, topic, lang, page, author });
  }
}

const LANG_IA = { en: "eng OR english", fr: "fre OR french", de: "ger OR german", es: "spa OR spanish", it: "ita OR italian", pt: "por OR portuguese", nl: "dut OR dutch", fi: "fin OR finnish", la: "lat OR latin", sv: "swe OR swedish", da: "dan OR danish", ru: "rus OR russian", zh: "chi OR chinese", el: "gre OR greek", pl: "pol OR polish", hu: "hun OR hungarian", eo: "esp OR esperanto" };
const iaq = (s) => s.replace(/[():"\\^~*?[\]{}!+-]/g, " ").trim();
export async function searchArchiveGutenberg({ q = "", topic = "", lang = "", page = 1, author = "", rows = 24 } = {}) {
  const parts = ["collection:gutenberg", "mediatype:texts"];
  if (q) parts.push(`(title:(${iaq(q)}) OR creator:(${iaq(q)}) OR subject:(${iaq(q)}))`);
  if (author) parts.push(`creator:(${iaq(author)})`);
  if (topic) parts.push(`subject:(${iaq(topic)})`);
  if (lang && LANG_IA[lang]) parts.push(`language:(${LANG_IA[lang]})`);
  const qs = new URLSearchParams({ q: parts.join(" AND "), rows: String(rows), page: String(page), output: "json" });
  for (const f of ["identifier", "title", "creator", "subject", "language", "downloads", "collection"]) qs.append("fl[]", f);
  qs.append("sort[]", "downloads desc");
  const r = await cached("ia:" + qs, 60 * 60e3, () => fetchJSON(`${IA}/advancedsearch.php?${qs}`, { timeout: 15000 }));
  const docs = (r.response || {}).docs || [];
  return { items: hideAdult(docs, (d) => d).map(iaItem), next: page * rows < ((r.response || {}).numFound || 0), total: (r.response || {}).numFound || 0, via: "archive" };
}

// Open Library: books it lists as freely readable, checked against the Archive's access flags.
// Fails soft: any error gives an empty list (the other sources carry on).
export async function searchOpenLibrary({ q = "", lang = "", page = 1, limit = 18 } = {}) {
  if (!q.trim()) return { items: [], next: false };
  try {
    const j = await cached("ol.s:" + q + lang + page, 30 * 60e3, () => fetchJSON(olSearchUrl({ q, lang, page, limit }), { timeout: 10000, retries: 0 }));
    const rows = parseOlSearch(j);
    if (!rows.length) return { items: [], next: false };
    let free = null;
    // The Archive rejects very long identifier lists (no CORS headers on that error), so ask in chunks of 30.
    const ids = [...new Set(rows.flatMap((r) => r.ia || []))].slice(0, 120), chunks = [];
    for (let i = 0; i < ids.length; i += 30) chunks.push(ids.slice(i, i + 30));
    const got = await Promise.allSettled(chunks.map((c) => cached("ol.f:" + c.join(), 30 * 60e3, () => fetchJSON(freeScansUrl([{ ia: c }]), { timeout: 10000, retries: 0 }))));
    if (got.some((g) => g.status === "fulfilled")) { free = new Set(); for (const g of got) if (g.status === "fulfilled") for (const id of freeScanSet(g.value)) free.add(id); }
    return { items: olItems(rows, free), next: (j.docs || []).length >= limit };
  } catch { return { items: [], next: false, failed: true }; }
}

// Everything at once: Standard Ebooks first (beautiful editions), then Gutenberg, then
// Open Library's free scans (without books already listed above).
export async function searchAll(q, { lang = "", page = 1 } = {}) {
  const [se, pg, ol] = await Promise.allSettled([
    lang && lang !== "en" ? Promise.resolve({ items: [] }) : searchStandard({ q, page, sort: "relevance", per: 12 }),
    searchGutenberg({ q, lang, page }),
    searchOpenLibrary({ q, lang, page }),
  ]);
  const seItems = se.status === "fulfilled" ? se.value.items : [], pgItems = pg.status === "fulfilled" ? pg.value.items : [];
  const olAll = ol.status === "fulfilled" ? ol.value.items : [];
  return {
    se: seItems,
    pg: pgItems,
    ol: dedupeBooks(olAll, seItems, pgItems),
    pgNext: pg.status === "fulfilled" && pg.value.next,
    via: pg.status === "fulfilled" ? pg.value.via : "",
    failed: se.status === "rejected" && pg.status === "rejected" && !olAll.length,
  };
}

/* ------------------------------------------------------------ details */

export async function gutenbergBook(gid) {
  try {
    if (gutendexDown()) throw new Error("down");
    const b = await cached("gdb:" + gid, 60 * 60e3, () => fetchJSON(`${GD}/${gid}`, { timeout: 10000, retries: 0 }));
    return gdItem(b);
  } catch (e) {
    gdDownUntil = Date.now() + 5 * 60e3;
    const ia = await findArchiveMirror(gid).catch(() => null);
    if (!ia) throw e;
    const r = await fetchJSON(`${IA}/metadata/${ia}`, { timeout: 15000 });
    const m = r.metadata || {};
    return { ...iaItem({ identifier: ia, title: m.title, creator: m.creator, subject: m.subject, language: m.language, downloads: 0 }), summary: [].concat(m.description || [])[0] || "" };
  }
}

export async function standardBook(slug) {
  const html = await cached("seb:" + slug, 6 * 3600e3, () => fetchText(`${SE}/ebooks/${slug}`));
  const d = new DOMParser().parseFromString(html, "text/html");
  const title = (d.querySelector('h1[property="schema:name"]') || d.querySelector("h1") || {}).textContent || slug;
  const authors = Array.from(d.querySelectorAll('[property="schema:author"] [property="schema:name"]')).map((a) => ({ name: a.textContent.trim() }));
  const uniq = [...new Map(authors.map((a) => [a.name, a])).values()];
  const desc = d.querySelector('#description [property="schema:description"]') || d.querySelector("#description");
  const tags = Array.from(d.querySelectorAll("ul.tags a")).map((a) => a.textContent.trim());
  const words = Number((d.querySelector('meta[property="schema:wordCount"]') || {}).content || 0);
  const epub = d.querySelector('a[property="schema:contentUrl"].epub');
  const cover = (d.querySelector('meta[property="schema:image"]') || {}).content || `${SE}/ebooks/${slug}/downloads/cover.jpg`;
  const item = seBase(slug, title.trim(), uniq, cover);
  item.summary = desc ? desc.textContent.replace(/\s+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim() : "";
  item.subjects = tags;
  item.words = words;
  item.epub = epub ? new URL(epub.getAttribute("href"), SE).href : `${SE}/ebooks/${slug}/downloads/${slug.replace(/\//g, "_")}.epub`;
  const ease = /reading ease of ([\d.]+) \(([^)]+)\)/.exec(d.body.textContent || "");
  if (ease) item.ease = `${ease[2]} (reading ease ${Math.round(+ease[1])})`;
  return item;
}

export async function archiveBook(id) {
  const r = await fetchJSON(`${IA}/metadata/${id}`, { timeout: 15000 });
  const m = r.metadata || {};
  return { ...iaItem({ identifier: id, title: m.title, creator: m.creator, subject: m.subject, language: m.language }), summary: [].concat(m.description || [])[0] || "", files: r.files || [] };
}

export function itemByKey(key) {
  if (/^g\d+$/.test(key)) return gutenbergBook(+key.slice(1));
  if (key.startsWith("se:")) return standardBook(key.slice(3));
  if (key.startsWith("ia:")) return archiveBook(key.slice(3));
  return Promise.reject(new Error("Unknown book"));
}

// Open Library: first published year, subjects, description (best effort).
export async function openLibraryInfo(title, author) {
  const qs = new URLSearchParams({ title, limit: "1", fields: "key,first_publish_year,subject,cover_i,number_of_pages_median,ratings_average" });
  if (author) qs.set("author", author);
  return cached("ol:" + qs, 24 * 3600e3, async () => {
    const r = await fetchJSON(`https://openlibrary.org/search.json?${qs}`, { timeout: 12000, retries: 0 });
    const d = (r.docs || [])[0];
    if (!d) return null;
    let description = "";
    try {
      const w = await fetchJSON(`https://openlibrary.org${d.key}.json`, { timeout: 10000, retries: 0 });
      description = typeof w.description === "string" ? w.description : (w.description || {}).value || "";
    } catch {}
    return {
      year: d.first_publish_year, pages: d.number_of_pages_median, rating: d.ratings_average,
      subjects: (d.subject || []).slice(0, 12), cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : null,
      description: description.replace(/\(\[source\]\[\d+\]\)|\[\d+\]:.*$/gms, "").replace(/-{5,}[\s\S]*$/, "").trim(), url: `https://openlibrary.org${d.key}`,
    };
  });
}

export async function wikiSummary(title, lang = "en") {
  const get = (t) => fetchJSON(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(t.replace(/ /g, "_"))}`, { timeout: 10000, retries: 0 });
  return cached("wp:" + lang + title, 24 * 3600e3, async () => {
    let r = await get(title).catch(() => null);
    if (r && r.type === "disambiguation") r = await get(title + " (writer)").catch(() => r);
    if (!r || r.type === "disambiguation" || !r.extract) return null;
    return { title: r.title, extract: r.extract, thumb: (r.thumbnail || {}).source || null, url: ((r.content_urls || {}).desktop || {}).page || "" };
  });
}

export async function define(word) {
  const get = (w) => fetchJSON(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(w)}`, { timeout: 10000, retries: 0 });
  let r = await get(word).catch(() => null);
  if (!r && word !== word.toLowerCase()) r = await get(word.toLowerCase()).catch(() => null);
  if (!r) return null;
  const strip = (s) => new DOMParser().parseFromString(s || "", "text/html").body.textContent.trim();
  const out = [];
  for (const [lang, entries] of Object.entries(r)) {
    for (const e of entries) {
      const defs = (e.definitions || []).map((d) => ({ text: strip(d.definition), example: (d.examples || []).map(strip)[0] || "" })).filter((d) => d.text).slice(0, 4);
      if (defs.length) out.push({ lang: e.language || lang, pos: e.partOfSpeech, defs });
    }
  }
  out.sort((a, b) => (b.lang === "English") - (a.lang === "English"));
  return out.slice(0, 5);
}

/* ---------------------------------------------------------- downloads */

const isZip = (u8) => u8[0] === 0x50 && u8[1] === 0x4b;
async function fetchBlob(url, { timeout = 90000, onProgress } = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { status: r.status });
    const total = +r.headers.get("content-length") || 0;
    if (!r.body || !onProgress) return await r.blob();
    const reader = r.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length;
      onProgress(got, total);
    }
    return new Blob(chunks, { type: r.headers.get("content-type") || "" });
  } finally { clearTimeout(t); }
}

export async function findArchiveMirror(gid) {
  const pad = String(gid).padStart(5, "0");
  const qs = new URLSearchParams({ q: `collection:gutenberg AND identifier:*${pad}gut`, rows: "5", output: "json" });
  qs.append("fl[]", "identifier");
  const r = await cached("iam:" + gid, 24 * 3600e3, () => fetchJSON(`${IA}/advancedsearch.php?${qs}`, { timeout: 20000 }));
  const docs = ((r.response || {}).docs || []).map((d) => d.identifier).filter((id) => new RegExp(`(^|\\D)0*${gid}gut$`).test(id));
  return docs[0] || null;
}

// Picks the best plain-text file of an IA Gutenberg mirror item (.txt is the
// only format the archive serves with CORS headers).
function pickTxt(files, gid) {
  const names = files.map((f) => f.name).filter((n) => /\.txt$/i.test(n) && !/^__|_djvu\.txt$|readme/i.test(n));
  const pref = [`${gid}-0.txt`, `pg${gid}.txt`, `${gid}.txt`, `${gid}-8.txt`];
  for (const p of pref) { const n = names.find((x) => x.toLowerCase() === p.toLowerCase()); if (n) return n; }
  return names.sort((a, b) => (files.find((f) => f.name === b).size || 0) - (files.find((f) => f.name === a).size || 0))[0] || null;
}

// Scanned books only have the Archive's OCR text (…_djvu.txt): the biggest one is the whole book.
function pickOcr(files) {
  return files.filter((f) => /_djvu\.txt$/i.test(f.name)).sort((a, b) => (+b.size || 0) - (+a.size || 0))[0]?.name || null;
}

// Downloads a catalogue item. Returns { blob, format, note }.
// Gutenberg: EPUB (with or without images) -> plain text on gutenberg.org -> plain text from the IA mirror.
export async function downloadItem(item, { images = true, onProgress, onStep } = {}) {
  const step = (s) => onStep && onStep(s);
  if (item.source === "se") {
    step("Asking Standard Ebooks for the EPUB…");
    const fileUrl = item.epub || `${SE}/ebooks/${item.slug}/downloads/${item.slug.replace(/\//g, "_")}.epub`;
    // The download URL first answers with a "your download has started" page whose
    // meta refresh carries a short-lived token; follow it like a browser would.
    const page = await fetchText(fileUrl + (fileUrl.includes("?") ? "&" : "?") + "source=download");
    const m = /http-equiv="refresh"\s+content="\d+;\s*url=([^"]+)"/i.exec(page) || /url=([^"']+download-token[^"']+)/i.exec(page);
    const target = m ? new URL(m[1].replace(/&amp;/g, "&"), SE).href : fileUrl;
    step("Downloading…");
    const blob = await fetchBlob(target, { onProgress });
    const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
    if (!isZip(head)) throw new Error("Standard Ebooks didn't send an EPUB file. Try again in a minute.");
    return { blob, format: "epub", note: "" };
  }
  const gid = item.gid;
  if (gid) {
    const f = item.formats || {};
    const epubs = images
      ? [f["application/epub+zip"], `https://www.gutenberg.org/ebooks/${gid}.epub3.images`, `https://www.gutenberg.org/cache/epub/${gid}/pg${gid}-images-3.epub`, `https://www.gutenberg.org/ebooks/${gid}.epub.noimages`]
      : [`https://www.gutenberg.org/ebooks/${gid}.epub.noimages`, `https://www.gutenberg.org/cache/epub/${gid}/pg${gid}.epub`, f["application/epub+zip"]];
    for (const url of [...new Set(epubs.filter(Boolean))]) {
      try {
        step("Downloading the EPUB from Project Gutenberg…");
        const blob = await fetchBlob(url, { onProgress, timeout: 120000 });
        const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
        if (isZip(head)) return { blob, format: "epub", note: "" };
      } catch {}
    }
    for (const url of [f["text/plain; charset=utf-8"], f["text/plain; charset=us-ascii"], `https://www.gutenberg.org/cache/epub/${gid}/pg${gid}.txt`].filter(Boolean)) {
      try {
        step("Trying Project Gutenberg's plain-text edition…");
        const blob = await fetchBlob(url, { onProgress, timeout: 60000 });
        const head = await blob.slice(0, 200).text();
        if (!/<html|<!doctype/i.test(head)) return { blob, format: "txt", note: "Plain-text edition (the EPUB couldn't be downloaded from this browser)." };
      } catch {}
    }
    step("Project Gutenberg isn't reachable. Trying the Internet Archive's copy…");
    const ia = item.ia || await findArchiveMirror(gid);
    if (ia) {
      const meta = await fetchJSON(`${IA}/metadata/${ia}`, { timeout: 20000 });
      const name = pickTxt(meta.files || [], gid);
      if (name) {
        step("Downloading from the Internet Archive…");
        const blob = await fetchBlob(`${IA}/download/${ia}/${name.split("/").map(encodeURIComponent).join("/")}`, { onProgress, timeout: 90000 });
        return { blob, format: "txt", note: "Plain-text edition from the Internet Archive's Project Gutenberg mirror." };
      }
    }
    throw new Error("Project Gutenberg isn't reachable right now (it may be down for maintenance) and no mirror copy was found. Try again later.");
  }
  if (item.source === "ia") {
    const meta = await fetchJSON(`${IA}/metadata/${item.ia}`, { timeout: 20000 });
    if ((meta.metadata || {})["access-restricted-item"] === "true") throw new Error("This copy can only be borrowed, not downloaded. Try another search result.");
    const name = pickTxt(meta.files || [], "");
    const ocr = name ? null : pickOcr(meta.files || []);
    if (!name && !ocr) throw new Error("This Internet Archive item has no plain-text edition that can be downloaded here.");
    const blob = await fetchBlob(`${IA}/download/${item.ia}/${(name || ocr).split("/").map(encodeURIComponent).join("/")}`, { onProgress });
    return { blob, format: "txt", note: ocr ? "Scanned book: text recognised by the Internet Archive, so it may contain mistakes." : "Plain-text edition from the Internet Archive." };
  }
  throw new Error("This book can't be downloaded.");
}

/* ------------------------------------------------------------ shelves */
// Curated shelves: Standard Ebooks tag (English, beautiful editions) + Gutenberg topic.
export const CURATED = [
  { id: "classics", label: "Timeless classics", icon: "star", se: { tag: "fiction", sort: "popularity" }, pg: { topic: "" } },
  { id: "scifi", label: "Science fiction", icon: "rocket", se: { tag: "science-fiction" }, pg: { topic: "science fiction" } },
  { id: "mystery", label: "Mystery & detective", icon: "search", se: { tag: "mystery" }, pg: { topic: "detective" } },
  { id: "adventure", label: "Adventure", icon: "compass", se: { tag: "adventure" }, pg: { topic: "adventure" } },
  { id: "horror", label: "Horror & gothic", icon: "moon", se: { tag: "horror" }, pg: { topic: "horror" } },
  { id: "fantasy", label: "Fantasy & fairy tales", icon: "sun", se: { tag: "fantasy" }, pg: { topic: "fairy tales" } },
  { id: "children", label: "Children's books", icon: "heart", se: { tag: "childrens" }, pg: { topic: "children" } },
  { id: "poetry", label: "Poetry", icon: "note", se: { tag: "poetry" }, pg: { topic: "poetry" } },
  { id: "philosophy", label: "Philosophy", icon: "info", se: { tag: "philosophy" }, pg: { topic: "philosophy" } },
  { id: "drama", label: "Plays & drama", icon: "person", se: { tag: "drama" }, pg: { topic: "drama" } },
  { id: "romance", label: "Love stories", icon: "heart", se: { tag: "" , q: "love" }, pg: { topic: "love stories" } },
  { id: "history", label: "History", icon: "history", se: { tag: "nonfiction", q: "history" }, pg: { topic: "history" } },
  { id: "travel", label: "Travel & exploration", icon: "globe", se: { tag: "travel" }, pg: { topic: "travel" } },
  { id: "biography", label: "Lives & memoirs", icon: "person", se: { tag: "biography" }, pg: { topic: "biography" } },
];

export const LANGS = [["", "Any language"], ["en", "English"], ["fr", "Français"], ["de", "Deutsch"], ["es", "Español"], ["it", "Italiano"], ["pt", "Português"], ["nl", "Nederlands"], ["fi", "Suomi"], ["sv", "Svenska"], ["da", "Dansk"], ["la", "Latina"], ["el", "Ελληνικά"], ["ru", "Русский"], ["zh", "中文"], ["pl", "Polski"], ["hu", "Magyar"], ["eo", "Esperanto"]];
