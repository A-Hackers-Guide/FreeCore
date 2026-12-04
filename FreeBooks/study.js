// FreeBooks study tools: citations (APA / MLA / Chicago / BibTeX), your own
// chapter summaries, and a study guide (summaries + highlights + notes +
// vocabulary) exported as Markdown or a printable page. Summaries are kept on
// this device in localStorage "freebooks.summaries" ({ bookId: { ch: { title, text, updated } } }).
import { h, toast, dialog, downloadBlob, shareOrCopy, plural } from "../core/core.js";
import { store, getBook, patchBook, highlightsFor, bookmarksFor } from "./store.js";
import { citation, citeFields, STYLES, sentenceCase } from "./cite.js";
import { studyGuideMarkdown, studyGuideHtml } from "./logic.js";
import { vocabList } from "./vocab.js";
import { openStored } from "./books.js";

export const summaries = (bookId) => (store.get("summaries", {})[bookId] || {});
export function saveSummary(bookId, ch, title, text) {
  store.update("summaries", {}, (all) => {
    const mine = { ...(all[bookId] || {}) };
    if (text.trim()) mine[ch] = { title, text: text.trim(), updated: Date.now() }; else delete mine[ch];
    const out = { ...all, [bookId]: mine };
    if (!Object.keys(mine).length) delete out[bookId];
    return out;
  });
}

const slug = (s) => String(s || "book").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "book";
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("Copied."); } catch { shareOrCopy({ title: "Citation", text }); }
}

// Chapter titles of a downloaded book (spine order), or [] when it isn't on this device.
export async function chapterTitles(bookId) {
  try {
    const { book } = await openStored(bookId);
    const t = book.spine.map((s, i) => s.title || (book.toc.find((x) => x.href.split("#")[0] === s.href) || {}).label || `Section ${i + 1}`);
    book.close();
    return t;
  } catch { return []; }
}

/* ------------------------------------------------------------ citation */
function citePanel(rec) {
  const fields = citeFields(rec);
  const style = h("select.input", { "aria-label": "Citation style" }, STYLES.map(([v, l]) => h("option", { value: v, selected: v === store.get("citeStyle", "apa") }, l)));
  const inputs = {};
  const row = (k, label, ph = "") => { inputs[k] = h("input.input", { value: fields[k] || "", placeholder: ph, oninput: render }); return h("label.field", h("span", label), inputs[k]); };
  const out = h("div.cite-out", { "aria-live": "polite" });
  // APA wants sentence case, but only you know which words are names: the guess is editable.
  const apaRow = row("apaTitle", "APA title (sentence case: capitals only for names)", sentenceCase(fields.title || ""));
  const apaNote = h("p.small.muted.apa-note", "");
  function render() {
    const f = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value]));
    const c = citation(f, style.value);
    out.innerHTML = c.html;
    out.dataset.text = c.text;
    const apa = style.value === "apa";
    apaRow.hidden = !apa;
    apaNote.textContent = apa && !f.apaTitle.trim() ? `APA titles use sentence case. FreeBooks guessed "${sentenceCase(f.title)}"; if a word is a name (a person, place or holiday) keep its capital: set the APA title below.` : "";
  }
  style.addEventListener("change", () => { store.set("citeStyle", style.value); render(); });
  const panel = h("div.stack",
    h("label.field", h("span", "Style"), style),
    out,
    apaNote,
    apaRow,
    h("div.row.wrap",
      h("button.btn.primary.sm", { type: "button", onclick: () => copy(out.dataset.text) }, "Copy citation"),
      h("button.btn.ghost.sm", { type: "button", onclick: async () => {
        const f = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value.trim()]));
        await patchBook(rec.id, { year: f.year, publisher: f.publisher, translator: f.translator, edition: f.edition, apaTitle: f.apaTitle, citeUrl: f.url !== ((rec.source || {}).url || "") ? f.url : rec.citeUrl || "" });
        toast("Citation details saved with the book.");
      } }, "Save these details")),
    h("details", h("summary.small", "Edit the details"),
      h("div.stack", row("title", "Title"), row("author", "Author(s)", "Jane Austen; Mark Twain"), h("div.row.wrap", row("year", "Year first published", "1813"), row("edition", "Edition", "2nd")),
        row("publisher", "Publisher / site", "Project Gutenberg"), row("translator", "Translator"), row("url", "Link", "https://…"))),
    h("p.small.muted", "Check capitalisation of names and places in APA titles, and your teacher's preferred style."));
  render();
  return panel;
}

/* ------------------------------------------------------- chapter summaries */
export async function summaryDialog(bookId, ch, title) {
  const cur = summaries(bookId)[ch];
  const ta = h("textarea.input.summary-input", { rows: 8, placeholder: "In your own words: what happened, who changed, what it means…", "aria-label": "Chapter summary" }, cur ? cur.text : "");
  const count = h("span.small.muted", "");
  const upd = () => { const n = ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0; count.textContent = plural(n, "word"); };
  ta.addEventListener("input", upd); upd();
  const v = await dialog({ title: "Summary: " + (title || `Section ${ch + 1}`), wide: true, body: h("div.stack", ta, count), actions: [{ label: "Cancel" }, { label: "Save", primary: true, value: () => ta.value }] });
  if (v == null) return false;
  saveSummary(bookId, ch, title || `Section ${ch + 1}`, v);
  toast(v.trim() ? "Summary saved." : "Summary removed.");
  return true;
}

function summariesPanel(rec, titles) {
  const box = h("div.stack");
  const render = () => {
    const mine = summaries(rec.id);
    const list = titles.length ? titles.map((t, i) => [i, t]) : Object.entries(mine).map(([i, s]) => [+i, s.title]);
    if (!list.length) { box.replaceChildren(h("p.muted", "Download the book to write summaries chapter by chapter (or use \"Summary of this chapter\" in the reader's menu).")); return; }
    const done = list.filter(([i]) => mine[i]).length;
    box.replaceChildren(h("p.small.muted", `${done} of ${plural(list.length, "chapter")} summarised.`),
      h("div.list.summary-list", list.map(([i, t]) => h("button.item", { type: "button", onclick: async () => { if (await summaryDialog(rec.id, i, t)) render(); } },
        h("span.meta", h("span.title", (mine[i] ? "✓ " : "") + t), h("span.sub", mine[i] ? mine[i].text.slice(0, 140) + (mine[i].text.length > 140 ? "…" : "") : "Tap to write a summary"))))));
  };
  render();
  return box;
}

/* ------------------------------------------------------------ study guide */
export async function studyGuide(bookId, kind = "md") {
  const rec = await getBook(bookId);
  if (!rec) return;
  const style = store.get("citeStyle", "apa");
  const c = citation(citeFields(rec), style === "bibtex" ? "apa" : style);
  const guide = { record: rec, citation: { style: (STYLES.find((s) => s[0] === style) || STYLES[0])[1], text: c.text }, summaries: summaries(bookId), highlights: await highlightsFor(bookId), vocab: vocabList().filter((v) => v.bookId === bookId),
    pageNotes: (await bookmarksFor(bookId)).filter((b) => b.note), audioMarks: store.get("abmarks", {})[bookId] || [], date: new Date() };
  if (kind === "html") downloadBlob(new Blob([studyGuideHtml(guide)], { type: "text/html" }), `${slug(rec.title)}-study-guide.html`);
  else downloadBlob(new Blob([studyGuideMarkdown(guide)], { type: "text/markdown" }), `${slug(rec.title)}-study-guide.md`);
  toast("Study guide exported.");
}

export async function studyDialog(bookId, tab = "cite") {
  const rec = await getBook(bookId);
  if (!rec) { toast("Add this book to your library first."); return; }
  const titles = rec.downloaded ? await chapterTitles(bookId) : [];
  const hls = await highlightsFor(bookId);
  const pageNotes = (await bookmarksFor(bookId)).filter((b) => b.note).length;
  const audioMarks = (store.get("abmarks", {})[bookId] || []).length;
  const panes = { cite: () => citePanel(rec), summaries: () => summariesPanel(rec, titles), guide: () => h("div.stack",
    h("p", "A study guide collects your chapter summaries, every highlight and note, page notes, audiobook bookmarks and the words you looked up in this book, with a citation at the top."),
    h("p.small.muted", [plural(Object.keys(summaries(bookId)).length, "summary", "summaries"), plural(hls.length, "highlight"), plural(vocabList().filter((v) => v.bookId === bookId).length, "word"),
      pageNotes ? plural(pageNotes, "page note") : "", audioMarks ? plural(audioMarks, "audiobook bookmark") : ""].filter(Boolean).join(" · ")),
    h("div.row.wrap", h("button.btn.primary.sm", { type: "button", onclick: () => studyGuide(bookId, "md") }, "Export Markdown"), h("button.btn.ghost.sm", { type: "button", onclick: () => studyGuide(bookId, "html") }, "Printable page"))) };
  const body = h("div.stack.study");
  const tabs = h("div.chips.study-tabs", { role: "tablist" });
  const show = (k) => {
    tabs.querySelectorAll(".chip").forEach((c) => { c.classList.toggle("on", c.dataset.k === k); c.setAttribute("aria-selected", c.dataset.k === k); });
    pane.replaceChildren(panes[k]());
  };
  const pane = h("div");
  for (const [k, l] of [["cite", "Cite"], ["summaries", "Chapter summaries"], ["guide", "Study guide"]]) tabs.append(h("button.chip", { type: "button", role: "tab", dataset: { k }, onclick: () => show(k) }, l));
  body.append(tabs, pane);
  show(panes[tab] ? tab : "cite");
  await dialog({ title: rec.title, wide: true, body, actions: [{ label: "Close" }] });
}
