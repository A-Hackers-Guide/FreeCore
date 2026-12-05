// FreeTools study helpers (round 5): the citation generator. Logic is in lib/study5.js.
// (The focus timer, word counter and readability grade live with the older tools:
// time.js pomodoro, text.js counter, text3.js readability.)
import { h } from "../../core/core.js";
import * as X from "../lib/study5.js";
import { btn, field, input, textarea, seg, copyBtn, card } from "../ui.js";

const TYPES = [["book", "Book"], ["website", "Website"], ["article", "Article"]];
// [key, label, hint, control, shown for]
const FIELDS = [
  ["authors", "Authors", "One per line: Last, First or First Last", "area", "book website article"],
  ["org", "Organization as author (instead of people)", "", "text", "website book article"],
  ["title", "Title", "Type it the way you want it shown", "text", "book website article"],
  ["journal", "Journal or magazine", "", "text", "article"],
  ["site", "Website name", "", "text", "website"],
  ["date", "Year or date", "2021 or 2021-03-04", "text", "book website article"],
  ["publisher", "Publisher", "", "text", "book"],
  ["city", "City of publication", "Optional (Chicago)", "text", "book"],
  ["edition", "Edition", "For example 2nd", "text", "book"],
  ["volume", "Volume", "", "text", "article"],
  ["issue", "Issue", "", "text", "article"],
  ["pages", "Pages", "For example 45-67", "text", "article"],
  ["doi", "DOI", "", "text", "article"],
  ["url", "Web address", "", "text", "website article"],
  ["accessed", "Accessed on", "Optional: 2024-01-05", "text", "website"],
];
const OL_FAIL = "Couldn't reach Open Library (you may be offline, or the browser blocked the request). Enter the details by hand instead.";

async function getJSON(url) {
  const r = await fetch(url, { headers: { Accept: "application/json" }, credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12000) });
  if (r.status === 404) throw Object.assign(new Error("not found"), { notFound: true });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

export function citation(ctx) {
  let type = ctx.pref("type", "book");
  if (!TYPES.some(([v]) => v === type)) type = "book";
  const saved = ctx.pref("fields", {});
  const ctl = {}, rows = {};
  const out = h("div.stack.cite-out-list");
  const status = h("p.small.muted.cite-status", { role: "status", "aria-live": "polite" });
  for (const [k, label, hint, kind, show] of FIELDS) {
    const c = kind === "area" ? textarea({ rows: 3, class: "input ta", placeholder: "Austen, Jane", "aria-label": label }) : input({ "aria-label": label });
    c.value = typeof saved[k] === "string" ? saved[k] : "";
    c.dataset.field = k;
    c.addEventListener("input", update);
    ctl[k] = c;
    rows[k] = field(label, c, hint);
    rows[k].dataset.for = show;
  }
  const source = () => {
    const v = (k) => ctl[k].value.trim();
    const org = v("org");
    return { type, authors: org ? [{ first: "", last: org }] : X.parseAuthors(ctl.authors.value), title: v("title"), journal: v("journal"), site: v("site"), date: v("date"), publisher: v("publisher"), city: v("city"),
      edition: v("edition"), volume: v("volume"), issue: v("issue"), pages: v("pages"), doi: v("doi"), url: v("url"), accessed: v("accessed") };
  };
  function update() {
    ctx.setPref("type", type);
    ctx.setPref("fields", Object.fromEntries(Object.entries(ctl).map(([k, c]) => [k, c.value.slice(0, 2000)])));
    for (const [k, r] of Object.entries(rows)) r.hidden = !r.dataset.for.split(" ").includes(type);
    const src = source();
    if (!src.title) { out.replaceChildren(h("p.muted", "Enter at least a title to see the citations.")); return; }
    out.replaceChildren(...X.STYLES.map(([id, label]) => {
      const segs = X.formatCitation(id, src), plain = X.citationText(segs);
      return card(h("div.row", h("strong.grow", label), copyBtn(plain, "Copy " + label.split(" ")[0])),
        h("p.cite-text", { dataset: { style: id } }, ...segs.map((s) => (typeof s === "string" ? s : h("i", s.i)))));
    }));
  }
  const isbn = input({ placeholder: "ISBN, for example 9780141439518", "aria-label": "ISBN", inputmode: "numeric" });
  async function fillFromIsbn() {
    const code = X.cleanIsbn(isbn.value);
    if (!code) { status.textContent = "That doesn't look like a valid ISBN (10 or 13 digits; check the last digit)."; return; }
    status.textContent = "Looking it up on Open Library…";
    try {
      const ed = await getJSON(X.isbnUrl(code));
      // Authors: on the edition, or (very often) only on its work; old records keep them as plain text.
      let keys = X.authorKeysOf(ed);
      if (!keys.length) {
        const wu = X.workUrl(Array.isArray(ed.works) && ed.works[0] && ed.works[0].key);
        if (wu) { try { keys = X.authorKeysOf(await getJSON(wu)); } catch {} }
      }
      const names = [];
      for (const k of keys) {
        try { const j = await getJSON(X.authorUrl(k)); if (typeof j.name === "string" && j.name.trim()) names.push(j.name); } catch {}
      }
      const b = X.fromOpenLibrary(ed, names);
      type = "book";
      for (const k of ["title", "publisher", "city", "edition", "date", "org", "journal", "site", "volume", "issue", "pages", "doi", "url", "accessed"]) ctl[k].value = b[k] || "";
      ctl.authors.value = (b.authors || []).map((a) => (a.first ? `${a.last}, ${a.first}` : a.last)).join("\n");
      for (const x of typeSeg.children) { const on = x.dataset.v === "book"; x.classList.toggle("on", on); x.setAttribute("aria-checked", String(on)); }
      update();
      status.textContent = b.authors && b.authors.length ? "Filled in from Open Library. Please check the details before you use them." : "Filled in from Open Library, but it lists no author for this edition: add the author by hand.";
    } catch (e) {
      status.textContent = e && e.notFound ? "Open Library has no book with that ISBN. Enter the details by hand." : OL_FAIL;
    }
  }
  const typeSeg = seg(TYPES, type, (v) => { type = v; update(); }, "Source type");
  update();
  return h("div.stack.cite",
    card(h("div.row.wrap", h("div.grow", field("Fill from ISBN", isbn, "Looks the book up on Open Library; only the number is sent")), btn("search", "Fill from ISBN", fillFromIsbn, "", { "data-act": "isbn" })), status),
    h("div", h("div.small.muted", "Source type"), typeSeg),
    card(h("div.grid2.cite-fields", ...FIELDS.map(([k]) => rows[k]))),
    out,
    h("p.small.muted", "APA 7, MLA 9 and Chicago 17 (bibliography). Italics are shown here but are not kept when you copy: add them in your document. Check titles and capitalization against your style guide."));
}
