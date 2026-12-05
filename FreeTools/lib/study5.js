// Study helpers (round 5): citation formatting (APA 7, MLA 9, Chicago 17 bibliography) and
// the focus timer's sessions-per-day count. Pure: no DOM, no storage, no network.
// Tested in tests/study5.test.mjs. (Flesch-Kincaid itself is readability() in lib/text3.js.)

/* ---------------------------------------------------------------- sessions */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Saved { "YYYY-MM-DD": n } -> a clean map (valid days, whole counts), newest 90 days. */
export function cleanSessions(v) {
  const out = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const k of Object.keys(v).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort().slice(-90)) {
    const n = v[k];
    if (typeof n === "number" && Number.isInteger(n) && n > 0 && n < 1000) out[k] = n;
  }
  return out;
}
/** One more finished focus session on `date`'s day. Returns a new map. */
export function bumpSessions(map, date = new Date()) {
  const m = cleanSessions(map), k = dayKey(date);
  m[k] = (m[k] || 0) + 1;
  return cleanSessions(m);
}
export const sessionsOn = (map, date = new Date()) => cleanSessions(map)[dayKey(date)] || 0;

/* ------------------------------------------------------------------- ISBN */
/** "978-0-14-143951-8" -> "9780141439518"; null unless it is a valid ISBN-10 or ISBN-13. */
export function cleanIsbn(s) {
  const t = String(s || "").replace(/[\s-]/g, "").toUpperCase();
  if (/^\d{9}[\dX]$/.test(t)) { let sum = 0; for (let i = 0; i < 10; i++) sum += (10 - i) * (t[i] === "X" ? 10 : Number(t[i])); return sum % 11 === 0 ? t : null; }
  if (/^\d{13}$/.test(t)) { let sum = 0; for (let i = 0; i < 13; i++) sum += Number(t[i]) * (i % 2 ? 3 : 1); return sum % 10 === 0 ? t : null; }
  return null;
}

/* ------------------------------------------------------------------ names */
const PARTICLE = /^(van|von|de|der|den|da|di|del|della|du|la|le|bin|ibn|al|st\.?)$/i;
/** "Austen, Jane" or "Jane Austen" or "Ludwig van Beethoven" -> { first, last }. */
export function parseAuthor(line) {
  const t = String(line || "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (t.includes(",")) { const i = t.indexOf(","); return { first: t.slice(i + 1).trim(), last: t.slice(0, i).trim() }; }
  const w = t.split(" ");
  if (w.length === 1) return { first: "", last: w[0] };
  let k = w.length - 1;
  while (k > 1 && PARTICLE.test(w[k - 1])) k--;
  return { first: w.slice(0, k).join(" "), last: w.slice(k).join(" ") };
}
/** One name per line (or separated by ";"). */
export const parseAuthors = (text) => String(text || "").split(/[\n;]+/).map(parseAuthor).filter(Boolean);
/** "John Ronald Reuel" -> "J. R. R."; "Jean-Paul" -> "J.-P."; "J." stays "J.". */
export function initials(first) {
  return String(first || "").split(/\s+/).filter(Boolean).map((w) => w.split("-").map((p) => (p ? p[0].toUpperCase() + "." : "")).join("-")).join(" ");
}
const full = (a) => (a.first ? `${a.first} ${a.last}` : a.last);
const inverted = (a) => (a.first ? `${a.last}, ${a.first}` : a.last);

/* ------------------------------------------------------------------ dates */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MLA_MONTHS = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec."];
/** "2023-03-04", "2023-03", "2023", "March 4, 2023", "Mar 2008" -> { y, m (1-12 | 0), d (1-31 | 0) } or null. */
export function parseDate(s) {
  const t = String(s || "").trim();
  let m = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(t);
  if (m) { const mo = Number(m[2] || 0), d = Number(m[3] || 0); return mo > 12 || d > 31 ? { y: Number(m[1]), m: 0, d: 0 } : { y: Number(m[1]), m: mo, d }; }
  const y = /\b(1[0-9]{3}|20[0-9]{2})\b/.exec(t);
  if (!y) return null;
  const mi = MONTHS.findIndex((n) => new RegExp("\\b" + n.slice(0, 3) + "[a-z]*\\b", "i").test(t));
  const dd = mi >= 0 ? /\b(\d{1,2})\b(?!\s*\d{3})/.exec(t.replace(y[0], "")) : null;
  return { y: Number(y[1]), m: mi + 1, d: dd && Number(dd[1]) >= 1 && Number(dd[1]) <= 31 ? Number(dd[1]) : 0 };
}
const apaDate = (p) => (!p ? "n.d." : p.m ? `${p.y}, ${MONTHS[p.m - 1]}${p.d ? " " + p.d : ""}` : String(p.y));
const mlaDate = (p) => (!p ? "" : p.m ? `${p.d ? p.d + " " : ""}${MLA_MONTHS[p.m - 1]} ${p.y}` : String(p.y));
const chiDate = (p) => (!p ? "" : p.m ? `${MONTHS[p.m - 1]} ${p.d ? p.d + ", " : ""}${p.y}` : String(p.y));

/* ----------------------------------------------------------- text helpers */
const clean = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
const dot = (s) => (/[.?!]$/.test(s) ? s : s + ".");
const dash = (p) => clean(p).replace(/\s*[-–—]\s*/g, "–");
const edition = (e) => { e = clean(e); return !e ? "" : /ed(ition|\.)?$/i.test(e) ? e : e + " ed."; };
const doiUrl = (d) => { d = clean(d).replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, ""); return d ? "https://doi.org/" + d : ""; };
const noProto = (u) => clean(u).replace(/^https?:\/\//i, "").replace(/\/$/, "");
const I = (text) => ({ i: text });
const tdot = (t) => (/[?!]$/.test(clean(t)) ? "" : "."); // a title that already ends in ? or ! gets no extra full stop
// A citation is an array of strings and { i: "italic text" }; neighbouring strings are merged.
function seg(parts) {
  const out = [];
  for (const p of parts) {
    if (p == null || p === "" || (typeof p === "object" && !p.i)) continue;
    if (typeof p === "string" && typeof out[out.length - 1] === "string") out[out.length - 1] += p; else out.push(p);
  }
  if (typeof out[0] === "string") out[0] = out[0].trimStart();
  const last = out.length - 1;
  if (last >= 0 && typeof out[last] === "string") out[last] = out[last].trimEnd();
  return out;
}
/** The citation as plain text (italics dropped). */
export const citationText = (segs) => segs.map((s) => (typeof s === "string" ? s : s.i)).join("");

/* ------------------------------------------------------------------ names per style */
function apaNames(list) {
  const n = list.map((a) => (a.first ? `${a.last}, ${initials(a.first)}` : a.last));
  if (n.length === 0) return "";
  if (n.length === 1) return n[0];
  if (n.length === 2) return `${n[0]}, & ${n[1]}`;
  if (n.length <= 20) return `${n.slice(0, -1).join(", ")}, & ${n[n.length - 1]}`;
  return `${n.slice(0, 19).join(", ")}, . . . ${n[n.length - 1]}`;
}
function mlaNames(list) {
  if (!list.length) return "";
  if (list.length === 1) return inverted(list[0]);
  if (list.length === 2) return `${inverted(list[0])}, and ${full(list[1])}`;
  return `${inverted(list[0])}, et al.`;
}
function chicagoNames(list) {
  if (!list.length) return "";
  if (list.length === 1) return inverted(list[0]);
  const names = list.length > 10 ? list.slice(0, 7) : list;
  const rest = names.slice(1).map(full);
  if (list.length > 10) return `${[inverted(names[0]), ...rest].join(", ")}, et al.`;
  return rest.length === 1 ? `${inverted(names[0])}, and ${rest[0]}` : `${inverted(names[0])}, ${rest.slice(0, -1).join(", ")}, and ${rest[rest.length - 1]}`;
}

/* ---------------------------------------------------------------- the styles */
function apa(s, a, d) {
  const date = `(${apaDate(d)}).`, au = a ? dot(a) + " " : "";
  if (s.type === "book") return [au, a ? date + " " : "", I(clean(s.title)), edition(s.edition) ? ` (${edition(s.edition)}).` : tdot(s.title), a ? "" : " " + date, s.publisher ? " " + dot(clean(s.publisher)) : ""];
  if (s.type === "article") {
    const doi = doiUrl(s.doi) || clean(s.url);
    return [au, a ? date + " " : "", dot(clean(s.title)), a ? "" : " " + date, " ", I(clean(s.journal)), s.volume ? ", " : "", s.volume ? I(clean(s.volume)) : "", s.issue ? `(${clean(s.issue)})` : "", s.pages ? ", " + dash(s.pages) : "", ".", doi ? " " + doi : ""];
  }
  const site = clean(s.site), sameSite = site && a && site.toLowerCase() === a.toLowerCase();
  return [au, a ? date + " " : "", I(clean(s.title)), tdot(s.title), a ? "" : " " + date, site && !sameSite ? " " + dot(site) : "", s.url ? " " + clean(s.url) : ""];
}
function mla(s, a, d) {
  const au = a ? dot(a) + " " : "";
  const when = mlaDate(d), acc = parseDate(s.accessed);
  if (s.type === "book") {
    const container = [edition(s.edition), clean(s.publisher), when].filter(Boolean).join(", ");
    return [au, I(clean(s.title)), tdot(s.title), container ? " " + dot(container) : ""];
  }
  if (s.type === "article") {
    const url = doiUrl(s.doi) || noProto(s.url);
    const mid = [s.volume ? `vol. ${clean(s.volume)}` : "", s.issue ? `no. ${clean(s.issue)}` : "", when, s.pages ? `pp. ${dash(s.pages)}` : ""].filter(Boolean).join(", ");
    return [au, `“${dot(clean(s.title))}” `, I(clean(s.journal)), mid ? ", " + mid : "", ".", url ? " " + dot(url) : ""];
  }
  const site = clean(s.site), pieces = [when, noProto(s.url)].filter(Boolean).join(", ");
  return [au, `“${dot(clean(s.title))}” `, site ? [I(site), pieces ? ", " + pieces : ""] : pieces, site || pieces ? "." : "", acc ? ` Accessed ${mlaDate(acc)}.` : ""].flat();
}
function chicago(s, a, d) {
  const au = a ? dot(a) + " " : "";
  const when = chiDate(d), acc = parseDate(s.accessed);
  if (s.type === "book") {
    const place = clean(s.city) && clean(s.publisher) ? `${clean(s.city)}: ${clean(s.publisher)}` : clean(s.publisher) || clean(s.city);
    const tail = [place, when || "n.d."].filter(Boolean).join(", ");
    return [au, I(clean(s.title)), tdot(s.title), edition(s.edition) ? " " + dot(edition(s.edition)) : "", " ", dot(tail)];
  }
  if (s.type === "article") {
    const url = doiUrl(s.doi) || clean(s.url);
    const vol = [clean(s.volume), s.issue ? `no. ${clean(s.issue)}` : ""].filter(Boolean).join(", ");
    return [au, `“${dot(clean(s.title))}” `, I(clean(s.journal)), vol ? " " + vol : "", when ? ` (${d.y})` : "", s.pages ? ": " + dash(s.pages) : "", ".", url ? " " + dot(url) : ""];
  }
  const site = clean(s.site);
  return [au, `“${dot(clean(s.title))}” `, site ? dot(site) + " " : "", when ? dot(when) + " " : acc ? `Accessed ${chiDate(acc)}. ` : "", s.url ? dot(clean(s.url)) : ""];
}

/**
 * A formatted reference. style: "apa" | "mla" | "chicago". src: { type: "book" | "website" | "article",
 * authors: [{ first, last }] (an organisation is { first: "", last: "Name" }), title, date ("2023", "2023-03-04" ...),
 * publisher, city, edition, site, url, accessed, journal, volume, issue, pages, doi }.
 * Returns an array of strings and { i } italic runs (use citationText() for plain text).
 */
export function formatCitation(style, src) {
  const s = { type: ["book", "website", "article"].includes(src && src.type) ? src.type : "book", ...src };
  const list = (Array.isArray(s.authors) ? s.authors : []).filter((a) => a && clean(a.last)).map((a) => ({ first: clean(a.first), last: clean(a.last) }));
  const d = parseDate(s.date);
  const names = style === "mla" ? mlaNames(list) : style === "chicago" ? chicagoNames(list) : apaNames(list);
  const parts = style === "mla" ? mla(s, names, d) : style === "chicago" ? chicago(s, names, d) : apa(s, names, d);
  return seg(parts.flat(Infinity));
}
export const STYLES = [["apa", "APA 7"], ["mla", "MLA 9"], ["chicago", "Chicago 17"]];

/* ------------------------------------------------------------- Open Library */
const OL = "https://openlibrary.org";
export const isbnUrl = (isbn) => `${OL}/isbn/${isbn}.json`;
export const authorUrl = (key) => (/^\/authors\/OL\d+A$/.test(String(key)) ? `${OL}${key}.json` : null);
export const workUrl = (key) => (/^\/works\/OL\d+W$/.test(String(key)) ? `${OL}${key}.json` : null);
/** Author keys in an edition ({ authors: [{ key }] }) or a work ({ authors: [{ author: { key } }] }). */
export function authorKeysOf(rec) {
  const list = rec && Array.isArray(rec.authors) ? rec.authors : [];
  return list.map((a) => (a && (typeof a.key === "string" ? a.key : a.author && a.author.key))).filter((k) => typeof k === "string" && authorUrl(k)).slice(0, 10);
}
/** Old records keep authors as text like "Austen, Jane, 1775-1817." -> "Austen, Jane". */
export const cleanLegacyAuthor = (s) => clean(typeof s === "string" ? s : "").replace(/,?\s*\(?\d{3,4}\??\s*-\s*(\d{3,4})?(\s*BC)?\)?\.?$/i, "").replace(/\.$/, "");
// Edition names on Open Library are free text ("Tanner introduction (3)"); only the ordinary ones are worth keeping.
const okEdition = (e) => e.length <= 30 && /^(\d+(st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|revised|new|updated|expanded|abridged|international|illustrated|annotated|critical|centennial|anniversary)\b[^()]*$/i.test(e);
/** An Open Library edition record (+ author names) -> the fields of a book citation. Unknown fields are left out. */
export function fromOpenLibrary(ed, authorNames = []) {
  const o = ed && typeof ed === "object" ? ed : {};
  if (!authorNames.length && Array.isArray(o.author)) authorNames = o.author.map(cleanLegacyAuthor).filter(Boolean);
  const str = (v) => (typeof v === "string" ? clean(v) : "");
  const first = (v) => (Array.isArray(v) ? str(v[0]) : str(v));
  const title = [str(o.title), str(o.subtitle)].filter(Boolean).join(": ");
  const date = parseDate(str(o.publish_date));
  const out = { type: "book", authors: authorNames.map(parseAuthor).filter(Boolean), title, publisher: first(o.publishers), city: first(o.publish_places).replace(/,\s*[A-Z]{2}$/, ""), edition: okEdition(str(o.edition_name)) ? str(o.edition_name) : "", date: date ? String(date.y) : "" };
  for (const k of Object.keys(out)) if (out[k] === "" || (Array.isArray(out[k]) && !out[k].length)) delete out[k];
  return out;
}

/* -------------------------------------------------------------- reading level */
/** A Flesch-Kincaid grade as words: "grade 8.2", "below grade 1", "post-graduate". */
export function gradeLabel(g) {
  if (typeof g !== "number" || !isFinite(g)) return "—";
  return g < 1 ? "below grade 1" : g > 18 ? "post-graduate" : `grade ${Math.round(g * 10) / 10}`;
}
