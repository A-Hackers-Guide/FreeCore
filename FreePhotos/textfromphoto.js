// "Text from photo": read the text in a photo ON THIS DEVICE (core/ocr.js, the engine FreeBooks' scanner uses),
// edit it, copy it, save it to FreeNotes or turn it into flashcards. Plus the library "Documents" scan: reads
// every photo only when the person taps the button, remembers the result per photo (IndexedDB "freephotos-ocr",
// not part of the suite backup: it can always be rebuilt) and can be cancelled at any moment.
// Nothing is uploaded. The photo itself is never changed. Pure parts: ocrtext.js.
import { h, icon, toast, dialog, downloadBlob, openIn, routes, openDB, plural, fmt } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
import { getFile, allItems } from "./library.js";
import { tidyOcr, textStats, noteFields, scanRecord, scanTodo, scanDocs } from "./ocrtext.js";

const ic = (name) => h("span", { html: icon(name), style: "display:contents" });
const isAbort = (e) => !!e && (e.name === "AbortError" || /cancel/i.test(String(e.message || "")));
const STAGES = { prepare: "Preparing the photo", engine: "Starting the text reader", recognize: "Reading the text" };

/* ------------------------------------------------------------- one photo */

export async function textFromPhoto(it) {
  if (!it || it.kind !== "image") { toast("Text can only be read from photos."); return null; }
  const ac = new AbortController();
  // Not a live region itself: it is rebuilt for every stage, and the percentage changes constantly. The status line below
  // announces the stage (not every percent), then the result.
  const body = h("div.stack.tfp");
  const live = h("p.sr-only", { role: "status", "aria-live": "polite" });
  const say = (t) => { if (live.textContent !== t) live.textContent = t; };
  const wrap = h("div", body, live);
  let text = "";

  const progress = () => {
    const bar = h("progress.tfp-bar", { max: "100", "aria-label": "Reading the text" });
    bar.value = 0;
    const label = h("span.small.muted", "Preparing the photo…");
    say("Preparing the photo…");
    let lastStage = "";
    body.replaceChildren(h("div.row", h("div.spinner.sm"), h("div.grow", label)), bar,
      h("p.small.muted", "Read on this device. The photo never leaves it."));
    return (p, stage) => {
      bar.value = Math.round(p * 100); label.textContent = `${STAGES[stage] || "Reading"}… ${Math.round(p * 100)}%`;
      if (stage !== lastStage) { lastStage = stage; say(`${STAGES[stage] || "Reading"}…`); }
    };
  };
  const failure = (msg) => { body.replaceChildren(h("p", msg), h("p.small.muted", "Nothing was changed.")); say(msg); };

  async function run() {
    const report = progress();
    try {
      const f = await getFile(it, { ask: true });
      if (!f) return failure("This photo's file can't be reached (a linked folder may not be connected).");
      const { recognize } = await import("../core/ocr.js");
      const r = await recognize(f, { lang: "eng", signal: ac.signal, onProgress: report });
      if (ac.signal.aborted) return;
      text = tidyOcr(r.text);
      result(r);
    } catch (e) {
      if (ac.signal.aborted || isAbort(e)) return;
      failure("Couldn't read the text: " + String((e && e.message) || e).slice(0, 160));
    }
  }

  function result(r) {
    const stats = textStats(text);
    const area = h("textarea.input.tfp-text", { rows: 10, "aria-label": "Recognized text", spellcheck: "false", placeholder: "No text was found. You can type or paste here.", value: cleanIf(text) });
    const info = h("p.small.muted.tfp-info", text ? `${plural(stats.words, "word")} found${Number.isFinite(r.conf) ? ` · ${Math.round(r.conf)}% sure` : ""}. Check it and fix any mistakes.` : "No text found in this photo.");
    const cur = () => area.value.trim();
    const canSend = !it.hidden && !it.enc; // hidden and vault photos keep their contents inside FreePhotos
    const copy = async () => {
      const t = cur();
      if (!t) return toast("There's no text to copy.");
      try { await navigator.clipboard.writeText(t); toast("Text copied"); } catch { area.select(); toast("Press Ctrl+C to copy the selected text."); }
    };
    const toNotes = () => {
      const t = cur();
      if (!t) return toast("There's no text to save.");
      const route = routes.notesImport(noteFields({ text: t, name: it.name, taken: it.taken }));
      if (!route || !openIn("notes", route, { newTab: true })) toast("Couldn't hand the text to FreeNotes.");
    };
    const cards = async () => {
      const t = cur();
      if (!t) return toast("There's no text to make cards from.");
      let list;
      try { list = (await import("../FreeBooks/flash-logic.js")).cardsFromText(t); } catch { return toast("Couldn't load the flashcard maker."); }
      if (!list.length) return toast("No flashcards from this: it needs full sentences, like definitions or facts with numbers. Try a page of a book or notes.", { ms: 6000 });
      showCards(list, t);
    };
    const showCards = async (list, t) => {
      const { deckCsv } = await import("../FreeBooks/flash-logic.js");
      const csv = () => { downloadBlob(new Blob([deckCsv(list)], { type: "text/csv;charset=utf-8" }), (it.name || "photo").replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|]+/g, " ").slice(0, 60) + " - flashcards.csv"); toast("Saved a CSV: front and back, ready for Anki."); };
      body.replaceChildren(
        h("p", { "data-cards": String(list.length) }, `${plural(list.length, "flashcard")} from this text.`),
        h("div.list.tfp-cards", list.slice(0, 8).map((c) => h("div.item", h("div.meta", h("div.title", cleanIf(c.front)), h("div.sub", cleanIf(c.back)))))),
        list.length > 8 ? h("p.small.muted", `+ ${list.length - 8} more in the file.`) : null,
        h("div.row.wrap", h("button.btn.primary", { type: "button", dataset: { act: "csv" }, onclick: csv }, ic("download"), `Download ${list.length} cards (Anki CSV)`),
          h("button.btn.ghost", { type: "button", onclick: () => { text = t; result(r); } }, "Back to the text")));
      say(`${plural(list.length, "flashcard")} made.`);
      const first = body.querySelector("[data-cards]"); if (first) { first.tabIndex = -1; first.focus({ preventScroll: true }); }
    };
    body.replaceChildren(area, info,
      h("div.row.wrap",
        h("button.btn.primary", { type: "button", dataset: { act: "copy" }, onclick: copy }, ic("copy"), "Copy"),
        canSend ? h("button.btn.ghost", { type: "button", dataset: { act: "notes" }, onclick: toNotes }, ic("note"), "Save to FreeNotes") : null,
        h("button.btn.ghost", { type: "button", dataset: { act: "cards" }, onclick: cards }, ic("task"), "Make flashcards")),
      canSend ? null : h("p.small.muted", "This is a hidden photo, so its text stays in FreePhotos."));
    say(info.textContent);
    area.focus({ preventScroll: true });
  }

  await dialog({ title: "Text from photo", body: wrap, wide: true, actions: [{ label: "Close", value: undefined }], onOpen: () => { run(); } });
  ac.abort();
  return text;
}

/* ------------------------------------------------- the library Documents scan */

const ocrDb = openDB("freephotos-ocr", ["text"]);
const scan = { running: false, done: 0, total: 0, skipped: 0, ac: null, listeners: new Set() };
const tell = () => scan.listeners.forEach((f) => { try { f(); } catch {} });

async function loadCache() {
  try { return Object.fromEntries(((await ocrDb.entries("text")) || []).map(([k, v]) => [k, v])); } catch { return {}; }
}
export const scanState = () => ({ running: scan.running, done: scan.done, total: scan.total, skipped: scan.skipped });

/** Reads the photos that have no up-to-date result yet, one at a time. Resolves { done, skipped, cancelled }. */
export async function scanLibrary() {
  if (scan.running) return null;
  scan.running = true; scan.done = 0; scan.skipped = 0;
  const ac = scan.ac = new AbortController();
  let cancelled = false;
  try {
    const todo = scanTodo(allItems(), await loadCache());
    scan.total = todo.length; tell();
    if (!todo.length) return { done: 0, skipped: 0, cancelled: false };
    const { recognize } = await import("../core/ocr.js");
    for (const it of todo) {
      if (ac.signal.aborted) { cancelled = true; break; }
      try {
        const f = await getFile(it, { ask: false });
        if (!f) { scan.skipped++; continue; }
        const r = await recognize(f, { lang: "eng", signal: ac.signal, maxSide: 1600 });
        await ocrDb.put("text", it.id, scanRecord(it, r));
      } catch (e) {
        if (ac.signal.aborted || isAbort(e)) { cancelled = true; break; }
        await ocrDb.put("text", it.id, scanRecord(it, null)).catch(() => {}); // unreadable: remembered, so it isn't retried every time
      }
      scan.done++; tell();
    }
    return { done: scan.done, skipped: scan.skipped, cancelled };
  } finally {
    scan.running = false; scan.ac = null; tell();
    try { (await import("../core/ocr.js")).terminate(); } catch {}
  }
}
export const cancelScan = () => { if (scan.ac) scan.ac.abort(); };
export async function forgetScan() { try { await ocrDb.clear("text"); } catch {} tell(); }

/** The Documents tab's "found by reading the text" section. `photoGrid` and `onOpen` come from the page (smart.js). */
export function docScanPanel({ photoGrid, onOpen }) {
  const box = h("div.stack.doc-scan");
  let cache = null, docs = [], todo = [];
  const run = { el: null, txt: null, bar: null };
  const draw = () => {
    box.dataset.seen = box.isConnected ? "1" : box.dataset.seen || "";
    const s = scanState();
    const hadFocus = box.contains(document.activeElement);
    if (s.running && run.el && box.contains(run.el)) { // update in place: rebuilding would drop focus from the Cancel button on every photo
      run.txt.textContent = `Reading photos on this device… ${fmt.num(s.done)} of ${fmt.num(s.total)}`;
      run.bar.max = Math.max(1, s.total); run.bar.value = s.done;
      return;
    }
    run.el = null;
    const head = h("div.section", h("h2", "Found by reading the text"), docs.length ? h("span.muted.small", String(docs.length)) : null);
    const actions = [];
    if (s.running) {
      const bar = h("progress.tfp-bar", { max: String(Math.max(1, s.total)), "aria-label": "Scanning photos" });
      bar.value = s.done;
      const txt = h("div.grow", `Reading photos on this device… ${fmt.num(s.done)} of ${fmt.num(s.total)}`);
      const row = h("div.row", h("div.spinner.sm"), txt, h("button.btn.ghost.sm", { type: "button", dataset: { act: "cancel-scan" }, onclick: cancelScan }, "Cancel"));
      box.replaceChildren(head, row, bar, docs.length ? photoGrid({ items: docs, group: "none", onOpen }) : null);
      run.el = row; run.txt = txt; run.bar = bar;
      return;
    }
    if (cache) actions.push(h("button.btn.primary.sm", { type: "button", dataset: { act: "scan-docs" }, disabled: !todo.length ? "" : null, onclick: start }, ic("docScan"),
      todo.length ? (todo.length === allItems().filter((i) => i.kind === "image").length ? "Scan library for documents" : `Scan ${plural(todo.length, "new photo")} for documents`) : "Library already scanned"));
    if (cache && Object.keys(cache).length) actions.push(h("button.btn.ghost.sm", { type: "button", onclick: async () => { await forgetScan(); await refresh(); } }, "Forget results"));
    box.replaceChildren(head,
      h("p.small.muted", "Reads the text in your photos to find pages, receipts, notes and slides. It only runs when you tap the button, takes a while for a big library, stays on this device and can be cancelled."),
      h("div.row.wrap", actions),
      docs.length ? photoGrid({ items: docs, group: "none", onOpen }) : cache && Object.keys(cache).length ? h("p.small.muted", "No photos with a page of text were found.") : null);
    if (hadFocus && !box.contains(document.activeElement)) { const b = box.querySelector("button:not([disabled])"); if (b) b.focus({ preventScroll: true }); } // the button that had focus is gone: keep the keyboard in the panel
  };
  const refresh = async () => {
    cache = await loadCache();
    const items = allItems();
    todo = scanTodo(items, cache);
    docs = scanDocs(items, cache);
    draw();
  };
  async function start() {
    const r = await scanLibrary();
    await refresh();
    if (r && r.cancelled) toast(`Stopped. ${plural(r.done, "photo")} read so far are kept.`);
    else if (r) toast(`Done: ${plural(r.done, "photo")} read${r.skipped ? `, ${r.skipped} couldn't be reached` : ""}.`);
  }
  // A scan that ends (here or in another copy of this panel) means the results changed: read them again.
  let was = scan.running;
  const sync = () => {
    if (!box.isConnected && box.dataset.seen) { scan.listeners.delete(sync); return; }
    if (was && !scan.running) refresh(); else draw();
    was = scan.running;
  };
  scan.listeners.add(sync);
  refresh();
  draw();
  return box;
}
