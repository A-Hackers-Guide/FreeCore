// FreeBooks vocabulary builder (Kindle's Vocabulary Builder, on this device):
// every word you look up while reading is saved with the sentence it came
// from, then practised as flashcards until you've mastered it.
// Storage: localStorage "freebooks.vocab" (included in Backup & move).
import { h, icon, iconBtn, toast, dialog, confirmDialog, downloadBlob, uid } from "../core/core.js";
import { store } from "./store.js";
import { define } from "./sources.js";
import { vocabCsv } from "./logic.js";
import { emptyState, btn, plural } from "./ui.js";

const MAX = 5000;
export const vocabList = () => store.get("vocab", []);
const saveList = (list) => store.set("vocab", list.slice(0, MAX));
const keyOf = (w, lang) => (lang || "en").slice(0, 2) + ":" + w.toLowerCase();
export const vocabOn = () => store.get("vocabAuto", true);

export function saveWord({ word, lang = "en", context = "", bookId = "", bookTitle = "", author = "", ch = 0, off = 0, def = "" }) {
  word = String(word || "").trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  if (!word || word.length > 40 || /\s/.test(word)) return null;
  const list = vocabList();
  const k = keyOf(word, lang);
  let v = list.find((x) => keyOf(x.word, x.lang) === k);
  if (v) {
    v.lookups = (v.lookups || 1) + 1;
    if (context && !v.context) Object.assign(v, { context, bookId, bookTitle, author, ch, off });
    if (def && !v.def) v.def = def;
    v.mastered = false;
    saveList([v, ...list.filter((x) => x !== v)]);
  } else {
    v = { id: uid(), word, lang: (lang || "en").slice(0, 2), def, context, bookId, bookTitle, author, ch, off, added: Date.now(), lookups: 1, mastered: false, streak: 0 };
    saveList([v, ...list]);
  }
  return v;
}
function patch(id, p) { saveList(vocabList().map((x) => (x.id === id ? { ...x, ...p } : x))); }
export function setVocabDef(id, def) { if (id && def) patch(id, { def }); }
function remove(id) { saveList(vocabList().filter((x) => x.id !== id)); }

function speak(word, lang) {
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(word); u.lang = lang || "en"; speechSynthesis.speak(u); } catch { toast("Read-aloud isn't available here."); }
}
const ctxNode = (v) => {
  if (!v.context) return null;
  const i = v.context.toLowerCase().indexOf(v.word.toLowerCase());
  if (i < 0) return h("span.vc-ctx", v.context);
  return h("span.vc-ctx", v.context.slice(0, i), h("b", v.context.slice(i, i + v.word.length)), v.context.slice(i + v.word.length));
};
async function fetchDef(v) {
  if (v.def || navigator.onLine === false) return v.def;
  const defs = await define(v.word).catch(() => null);
  const d = defs && defs[0] ? `${defs[0].pos ? defs[0].pos + ": " : ""}${defs[0].defs[0].text}` : "";
  if (d) { patch(v.id, { def: d }); v.def = d; }
  return d;
}

/* ---------------------------------------------------------------- page */
export function vocabPage(q = {}) {
  const page = h("div.page.vocab-page");
  let filter = q.f || "learning", book = q.book || "";
  const body = h("div");
  const render = () => {
    const all = vocabList();
    const books = [...new Map(all.filter((v) => v.bookId).map((v) => [v.bookId, v.bookTitle || "Unknown book"])).entries()];
    const search = page.querySelector(".vocab-search input");
    const needle = search ? search.value.trim().toLowerCase() : "";
    const list = all.filter((v) => (filter === "all" || (filter === "mastered" ? v.mastered : !v.mastered)) && (!book || v.bookId === book) && (!needle || (v.word + " " + (v.def || "")).toLowerCase().includes(needle)));
    const learning = all.filter((v) => !v.mastered).length;
    const chip = (id, label) => h("button.chip" + (filter === id ? ".on" : ""), { type: "button", onclick: () => { filter = id; render(); } }, label);
    body.replaceChildren(
      h("div.row.wrap.vocab-tools",
        h("div.chips", chip("learning", `Learning ${learning}`), chip("mastered", `Mastered ${all.length - learning}`), chip("all", `All ${all.length}`)),
        books.length > 1 ? h("select.input.sm-select", { "aria-label": "Book", onchange: (e) => { book = e.target.value; render(); } }, h("option", { value: "" }, "All books"), books.map(([id, t]) => h("option", { value: id, selected: id === book }, t.slice(0, 50)))) : null),
      list.length ? h("div.list.vocab-list", list.slice(0, 400).map((v) => h("div.item.vocab-item",
        h("div.meta",
          h("span.title", v.word, v.lookups > 1 ? h("span.small.muted", ` · looked up ${v.lookups}×`) : null),
          v.def ? h("span.sub.vc-def", v.def) : h("button.btn.ghost.sm.vc-get", { type: "button", onclick: async (e) => { e.currentTarget.textContent = "…"; await fetchDef(v); render(); } }, "Get definition"),
          ctxNode(v),
          v.bookTitle ? h("span.small.muted", v.bookTitle) : null),
        h("div.row.vc-act",
          iconBtn("volume", "Say it", () => speak(v.word, v.lang)),
          iconBtn(v.mastered ? "replay10" : "check", v.mastered ? "Learn again" : "Mark as mastered", () => { patch(v.id, { mastered: !v.mastered, streak: 0 }); render(); }),
          v.bookId ? h("a.icon-btn", { href: `#/read/${encodeURIComponent(v.bookId)}?ch=${v.ch || 0}&off=${v.off || 0}`, title: "Open in the book", "aria-label": "Open in the book", html: icon("book") }) : null,
          iconBtn("delete", "Remove", () => { remove(v.id); render(); }))))) :
        emptyState("textsize", all.length ? "Nothing in this list" : "No words yet", all.length ? "" : "While reading, select a single word and tap Define. It's saved here with its sentence so you can practise it later."),
      list.length > 400 ? h("p.small.muted", `Showing 400 of ${list.length}. Search to find others.`) : null);
  };
  page.append(
    h("div.page-head", h("h1", "Vocabulary")),
    h("p.small.muted", "Words you look up while reading, with the sentence they came from. Kept only on this device."),
    h("div.row.wrap.vocab-actions",
      btn("primary", "history", "Flashcards", () => flashcards(book)),
      btn("ghost", "download", "Export (Anki CSV)", () => {
        const all = vocabList();
        if (!all.length) { toast("No words to export yet."); return; }
        downloadBlob(new Blob([vocabCsv(all)], { type: "text/csv;charset=utf-8" }), "freebooks-vocabulary.csv");
      })),
    h("div.row.wrap",
      h("div.search.grow.vocab-search", h("span", { html: icon("search"), style: "display:contents" }), h("input.input", { type: "search", placeholder: "Search words and definitions", "aria-label": "Search vocabulary", oninput: () => render() })),
      h("label.row.small", h("span", "Save words I look up"), h("span.switch", h("input", { type: "checkbox", checked: vocabOn(), onchange: (e) => { store.set("vocabAuto", e.target.checked); toast(e.target.checked ? "Looked-up words will be saved." : "Looked-up words won't be saved."); } }), h("i")))),
    body,
    h("div.row.wrap.pt", btn("ghost.sm", "delete", "Clear mastered words", async () => {
      const n = vocabList().filter((v) => v.mastered).length;
      if (!n) { toast("No mastered words."); return; }
      if (await confirmDialog("Clear mastered words?", `${plural(n, "word")} will be removed from this device.`, "Clear", true)) { saveList(vocabList().filter((v) => !v.mastered)); render(); }
    })));
  render();
  return page;
}

/* ---------------------------------------------------------- flashcards */
// Front: the word in its sentence. Back: the definition. "Got it" three times
// in a row masters a word.
export async function flashcards(bookId = "") {
  const pool = vocabList().filter((v) => !v.mastered && (!bookId || v.bookId === bookId));
  if (!pool.length) { toast(vocabList().length ? "Every word is mastered. Nice!" : "Look up some words while reading first."); return; }
  const deck = pool.sort((a, b) => (a.streak || 0) - (b.streak || 0) || (a.lastSeen || 0) - (b.lastSeen || 0)).slice(0, 20);
  let i = 0, shown = false, right = 0, close;
  const box = h("div.stack.flash");
  const render = async () => {
    const v = deck[i];
    if (!v) {
      box.replaceChildren(h("div.flash-done", h("span", { html: icon("check"), style: "display:contents" }), h("h3", "Session done"), h("p.muted", `${right} of ${deck.length} known.`)));
      return;
    }
    const back = h("div.flash-back", { hidden: !shown }, h("p.vc-def", v.def || "…"));
    box.replaceChildren(
      h("div.small.muted", `${i + 1} of ${deck.length}`),
      h("div.flash-card", h("div.flash-word", v.word, iconBtn("volume", "Say it", () => speak(v.word, v.lang))), v.context ? h("p", ctxNode(v)) : null, v.bookTitle ? h("p.small.muted", v.bookTitle) : null, back),
      shown ? h("div.row.wrap.center",
        btn("", "replay10", "Still learning", () => { patch(v.id, { streak: 0, lastSeen: Date.now() }); i++; shown = false; render(); }),
        btn("primary", "check", "Got it", () => { const s = (v.streak || 0) + 1; patch(v.id, { streak: s, mastered: s >= 3, lastSeen: Date.now() }); right++; if (s >= 3) toast(`"${v.word}" mastered.`); i++; shown = false; render(); }))
        : h("div.row.center", btn("primary", "", "Show definition", () => { shown = true; render(); })));
    if (shown && !v.def) { const d = await fetchDef(v); back.firstChild.textContent = d || "No definition found (offline?)."; }
  };
  render();
  await dialog({ title: "Vocabulary flashcards", body: box, actions: [{ label: "Done" }], onOpen: (_b, c) => { close = c; } });
  return close;
}
