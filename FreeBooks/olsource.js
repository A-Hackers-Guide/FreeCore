// Open Library as a search source (catalogue + "read free" links). Pure mappers and
// parsers only (no network, no DOM) so node tests run them on fixture JSON; the
// fetching is in sources.js. Only books Open Library lists as freely readable
// (ebook_access "public") with an Internet Archive scan are shown, and the Archive
// is asked which of the scans really are unrestricted.
import { cleanIf, hideAdult } from "../core/clean.js";

export const OL = "https://openlibrary.org";
const FIELDS = "key,title,author_name,first_publish_year,cover_i,ia,ebook_access,language,subject";
// FreeBooks language codes -> Open Library's 3-letter codes.
export const OL_LANG = { en: "eng", fr: "fre", de: "ger", es: "spa", it: "ita", pt: "por", nl: "dut", fi: "fin", la: "lat", sv: "swe", da: "dan", ru: "rus", zh: "chi", el: "gre", pl: "pol", hu: "hun", eo: "epo" };
const LANG2 = Object.fromEntries(Object.entries(OL_LANG).map(([a, b]) => [b, a]));

export function olSearchUrl({ q = "", lang = "", page = 1, limit = 24 } = {}) {
  const parts = [q.trim() ? q.trim() : "*:*", "ebook_access:public", "has_fulltext:true"];
  if (lang && OL_LANG[lang]) parts.push(`language:${OL_LANG[lang]}`);
  return `${OL}/search.json?` + new URLSearchParams({ q: parts.join(" "), fields: FIELDS, limit: String(limit), page: String(page), sort: "readinglog" });
}

const IA_ID = /^[A-Za-z0-9._-]{3,120}$/;
// -> [{ olKey, title, authors, year, cover, langs, subjects, ia: [ids] }]
export function parseOlSearch(json) {
  const docs = json && Array.isArray(json.docs) ? json.docs : [];
  const rows = docs.filter((d) => d && /^\/works\/OL\d+W$/.test(d.key || "") && d.title && d.ebook_access === "public" && Array.isArray(d.ia))
    .map((d) => ({ ...d, ia: d.ia.filter((x) => typeof x === "string" && IA_ID.test(x)).slice(0, 6) })).filter((d) => d.ia.length);
  return hideAdult(rows, (d) => ({ subjects: d.subject })).map((d) => ({
    olKey: d.key, title: cleanIf(String(d.title)), authors: (d.author_name || []).slice(0, 3).map((n) => ({ name: cleanIf(String(n)) })),
    year: d.first_publish_year || null, cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${+d.cover_i}-M.jpg` : "",
    langs: [...new Set((d.language || []).map((l) => LANG2[l]).filter(Boolean))].slice(0, 4), subjects: (d.subject || []).slice(0, 8).map((s) => cleanIf(String(s))), ia: d.ia,
  }));
}

// Ask the Archive which of these scans can be read without borrowing.
export function freeScansUrl(rows) {
  const ids = [...new Set(rows.flatMap((r) => r.ia))].slice(0, 120);
  const q = `identifier:(${ids.map((i) => `"${i}"`).join(" OR ")}) AND mediatype:texts AND -access-restricted-item:true`;
  const p = new URLSearchParams({ q, rows: String(ids.length || 1), output: "json" });
  p.append("fl[]", "identifier");
  return "https://archive.org/advancedsearch.php?" + p;
}
export const freeScanSet = (json) => new Set((((json || {}).response || {}).docs || []).map((d) => d.identifier));

// Rows -> catalogue items (the same shape as iaItem: they open as "ia:" books and download as text).
// `free` is the Set from the Archive; null (Archive unreachable) trusts Open Library's list.
export function olItems(rows, free = null) {
  const out = [];
  for (const r of rows) {
    const ia = free ? r.ia.find((i) => free.has(i)) : r.ia[0];
    if (!ia) continue;
    out.push({
      key: "ia:" + ia, source: "ia", ia, via: "Open Library", olKey: r.olKey, gid: null, title: r.title, authors: r.authors,
      cover: r.cover || `https://archive.org/services/img/${ia}`, coverAlt: `https://archive.org/services/img/${ia}`,
      langs: r.langs, subjects: r.subjects, downloads: 0, summary: "", year: r.year,
      url: OL + r.olKey, readUrl: `https://archive.org/details/${ia}`,
    });
  }
  return out;
}

const norm = (s) => String(s || "").toLowerCase().replace(/^(the|a|an)\s+/, "").replace(/[^\p{L}\p{N}]+/gu, "");
const surname = (a) => norm(String((a && a.name) || "").trim().split(/\s+/).pop());
export const bookKey = (it) => norm(it.title) + "|" + surname((it.authors || [])[0]);
// Open Library items already present under another source (same title + author surname) or twice are dropped.
export function dedupeBooks(items, ...others) {
  const seen = new Set(others.flat().map(bookKey));
  const out = [];
  for (const it of items) { const k = bookKey(it); if (seen.has(k)) continue; seen.add(k); out.push(it); }
  return out;
}
