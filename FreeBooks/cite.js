// FreeBooks citations: APA 7, MLA 9, Chicago 17 (bibliography) and BibTeX for
// a book record. Pure functions (no DOM), tested in tests/cite.test.mjs.
//   book: { title, author ("Jane Austen", "Austen, Jane", "A and B", "A; B"),
//           year (original publication), publisher, url, translator, editor, edition }
//   opts: { accessed: Date }  -> { text, html }

const MONTHS_MLA = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec."];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const SMALL = new Set(["a", "an", "the", "and", "but", "or", "nor", "for", "so", "yet", "as", "at", "by", "in", "of", "off", "on", "per", "to", "up", "via", "with", "from", "into"]);

// "Jane Austen" -> { first: "Jane", last: "Austen" }; "Austen, Jane" too; "Homer" -> { last: "Homer" }.
export function splitName(n = "") {
  n = n.replace(/\s+/g, " ").replace(/\s*\(\d{3,4}\s*-\s*\d{0,4}\)\s*$/, "").trim();
  if (!n) return null;
  if (n.includes(",")) {
    const [last, ...rest] = n.split(",").map((x) => x.trim());
    const first = rest.join(" ").replace(/\b(Jr\.?|Sr\.?|III?|IV)\b/, "").trim();
    return { first, last, suffix: (/\b(Jr\.?|Sr\.?|III?|IV)\b/.exec(rest.join(" ")) || [])[0] || "" };
  }
  const parts = n.split(" ");
  if (parts.length === 1) return { first: "", last: n, suffix: "" };
  // Keep particles with the surname: "Ludwig van Beethoven", "Honoré de Balzac".
  let i = parts.length - 1;
  while (i > 1 && /^(van|von|de|der|den|du|da|di|del|della|la|le|ten|ter)$/i.test(parts[i - 1])) i--;
  return { first: parts.slice(0, i).join(" "), last: parts.slice(i).join(" "), suffix: "" };
}

// Author string -> list of names. Commas mean "Last, First" when there's exactly one and both sides look like a name part.
export function splitAuthors(a = "") {
  a = String(a || "").trim();
  if (!a) return [];
  let parts = a.split(/\s*;\s*|\s+(?:and|&)\s+/i).filter(Boolean);
  parts = parts.flatMap((p) => {
    const bits = p.split(/\s*,\s*/);
    if (bits.length === 1) return [p];
    // "Austen, Jane" (one person) vs "Jane Austen, Mark Twain" (two people)
    if (bits.length === 2 && !bits[0].includes(" ") && bits[1].split(" ").length <= 3) return [p];
    if (bits.length === 3 && !bits[0].includes(" ") && /^(Jr\.?|Sr\.?|III?|IV)$/.test(bits[2])) return [p];
    return bits.every((b) => b.includes(" ")) ? bits : [p];
  });
  return parts.map(splitName).filter(Boolean);
}

const initials = (first = "") => first.split(/[\s-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + ".").join(" ");
const lastFirst = (p) => (p.first ? `${p.last}, ${p.first}` : p.last) + (p.suffix ? ", " + p.suffix : "");
const firstLast = (p) => (p.first ? `${p.first} ${p.last}` : p.last) + (p.suffix ? ", " + p.suffix : "");

export function titleCase(t = "") {
  const words = t.split(" ");
  return words.map((w, i) => {
    const lw = w.toLowerCase();
    if (i > 0 && i < words.length - 1 && SMALL.has(lw) && !/[:.!?]$/.test(words[i - 1])) return lw;
    return w.replace(/^([("'“‘]?)(\p{L})/u, (m, p, c) => p + c.toUpperCase());
  }).join(" ");
}
// APA: sentence case, keeping proper-looking words (all caps, or capitalised words after the first that aren't small words) is
// impossible to know, so: first word, words after a colon and words that are capitalised in the source and not common words keep caps.
export function sentenceCase(t = "") {
  const words = t.split(" ");
  let cap = true;
  return words.map((w) => {
    const out = cap ? w.replace(/^([("'“‘]?)(\p{L})/u, (m, p, c) => p + c.toUpperCase())
      : /^[A-Z]{2,}$/.test(w) || /^[A-Z][a-z]+$/.test(w) && !SMALL.has(w.toLowerCase()) && !COMMON.has(w.toLowerCase()) ? w : w.toLowerCase();
    cap = /[:.!?]$/.test(w);
    return out;
  }).join(" ");
}
// Words that are capitalised in title case but are ordinary words (lower-cased in APA).
const COMMON = new Set("adventures adventure tale tales story stories history life lives book books war peace pride prejudice sense sensibility great expectations little women men woman man return island time machine world worlds heart darkness picture house mystery case journey travels sea land voyage letters notes poems collected complete works essays new old secret garden wind willows night day call wild treasure origin species art city cities two three last first lost found strange red white black blue green golden hound portrait young lady king queen prince princess land lord lords ring rings".split(" "));

const cleanTitle = (t = "") => t.replace(/\s+/g, " ").replace(/\s*[;]\s*/g, ": ").replace(/\s*\[.*?\]\s*/g, " ").trim().replace(/[.]$/, "");
const stripProto = (u = "") => u.replace(/^https?:\/\//, "").replace(/\/$/, "");
const accessedMla = (d) => `${d.getDate()} ${MONTHS_MLA[d.getMonth()]} ${d.getFullYear()}`;
const accessedChi = (d) => `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
const end = (s) => (/[.?!]$/.test(s) ? s : s + ".");

function apaAuthors(list) {
  const f = (p) => (p.first ? `${p.last}, ${initials(p.first)}` : p.last) + (p.suffix ? ", " + p.suffix : "");
  if (!list.length) return "";
  if (list.length === 1) return f(list[0]);
  if (list.length <= 20) return list.slice(0, -1).map(f).join(", ") + ", & " + f(list[list.length - 1]);
  return list.slice(0, 19).map(f).join(", ") + ", . . . " + f(list[list.length - 1]);
}
function mlaAuthors(list) {
  if (!list.length) return "";
  if (list.length === 1) return lastFirst(list[0]);
  if (list.length === 2) return `${lastFirst(list[0])}, and ${firstLast(list[1])}`;
  return `${lastFirst(list[0])}, et al.`;
}
function chicagoAuthors(list) {
  if (!list.length) return "";
  if (list.length === 1) return lastFirst(list[0]);
  if (list.length <= 10) return lastFirst(list[0]) + (list.length > 2 ? ", " + list.slice(1, -1).map(firstLast).join(", ") + "," : "") + " and " + firstLast(list[list.length - 1]);
  return list.slice(0, 7).map((p, i) => (i ? firstLast(p) : lastFirst(p))).join(", ") + ", et al.";
}

export const STYLES = [["apa", "APA (7th)"], ["mla", "MLA (9th)"], ["chicago", "Chicago (17th)"], ["bibtex", "BibTeX"]];

export function citation(book = {}, style = "apa", { accessed = new Date() } = {}) {
  const authors = splitAuthors(book.author);
  const title = cleanTitle(book.title || "Untitled");
  const year = book.year ? String(book.year).trim() : "";
  const pub = (book.publisher || "").trim();
  const url = (book.url || "").trim();
  const tr = splitAuthors(book.translator);
  const ed = (book.edition || "").trim();
  const I = (s) => ({ t: s, h: `<i>${esc(s)}</i>` });
  const P = (s) => ({ t: s, h: esc(s) });
  let parts = [];
  if (style === "apa") {
    const t = (book.apaTitle && String(book.apaTitle).trim()) || sentenceCase(title);
    const a = apaAuthors(authors);
    const extra = [ed ? ed + " ed." : "", tr.length ? tr.map((p) => (p.first ? initials(p.first) + " " : "") + p.last).join(" & ") + ", Trans." : ""].filter(Boolean).join("; ");
    parts = a ? [P(end(a) + " "), P(`(${year || "n.d."}). `)] : [];
    parts.push(I(t), P((extra ? ` (${extra})` : "") + ". "));
    if (!a) parts.push(P(`(${year || "n.d."}). `));
    if (pub) parts.push(P(end(pub) + " "));
    if (url) parts.push(P(url));
  } else if (style === "mla") {
    const a = mlaAuthors(authors);
    if (a) parts.push(P(end(a) + " "));
    parts.push(I(titleCase(title)));
    const rest = [tr.length ? `Translated by ${tr.map(firstLast).join(" and ")}` : "", ed ? ed + " ed." : "", pub, year, url ? stripProto(url) : ""].filter(Boolean);
    parts.push(P(rest.length ? ". " + rest.join(", ") + "." : "."));
    if (url) parts.push(P(` Accessed ${accessedMla(accessed)}.`));
  } else if (style === "chicago") {
    const a = chicagoAuthors(authors);
    if (a) parts.push(P(end(a) + " "));
    parts.push(I(titleCase(title)), P(". "));
    if (tr.length) parts.push(P(`Translated by ${tr.map(firstLast).join(" and ")}. `));
    if (ed) parts.push(P(`${ed} ed. `));
    const tail = [pub, year || "n.d."].filter(Boolean).join(", ");
    parts.push(P(tail + ". "));
    if (url) parts.push(P(`Accessed ${accessedChi(accessed)}. ${url}.`));
  } else {
    // BibTeX
    const key = ((authors[0] ? authors[0].last : "anon").toLowerCase().normalize("NFD").replace(/[^a-z]/g, "") || "anon") + (year.replace(/\D/g, "") || "") + ((title.toLowerCase().split(/\W+/).find((w) => w.length > 3 && !SMALL.has(w))) || "book");
    const f = [["author", authors.map(lastFirst).join(" and ")], ["title", `{${title}}`], ["year", year], ["publisher", pub], ["translator", tr.map(lastFirst).join(" and ")], ["edition", ed], ["url", url], ["urldate", url ? accessed.toISOString().slice(0, 10) : ""]].filter(([, v]) => v);
    const t = `@book{${key},\n${f.map(([k, v]) => `  ${k} = {${v.replace(/^\{(.*)\}$/, "$1")}}`).join(",\n")}\n}`;
    return { text: t, html: `<pre>${esc(t)}</pre>` };
  }
  const text = parts.map((p) => p.t).join("").replace(/\s+/g, " ").replace(/\.\./g, ".").trim();
  const html = parts.map((p) => p.h).join("").replace(/\s+/g, " ").replace(/\.\./g, ".").trim();
  return { text, html };
}

// Best-guess citation fields from a FreeBooks library record.
export function citeFields(rec = {}) {
  const s = rec.source || {};
  const pub = s.kind === "gutenberg" ? "Project Gutenberg" : s.kind === "se" ? "Standard Ebooks" : s.kind === "wikisource" ? "Wikisource" : s.kind === "ia" ? "Internet Archive" : rec.publisher || "";
  return { title: rec.title || "", author: rec.author || "", year: rec.year || "", publisher: rec.publisher || pub, url: rec.citeUrl || s.url || "", translator: rec.translator || "", edition: rec.edition || "", apaTitle: rec.apaTitle || "" };
}
