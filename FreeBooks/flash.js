// FreeBooks Study: flashcards made from a book on this device, reviewed with
// spaced repetition, a quick quiz, and export. One deck per book, kept in
// IndexedDB "freebooks" -> "decks" (included in Backup & move). Nothing leaves the device.
//   #/study            all decks and what is due
//   #/study/<bookId>   one deck: review, quiz, make cards, export   (?mode=review|quiz|make)
// The pure parts (generation, SM-2, quiz, CSV) are in flash-logic.js.
import { h, icon, iconBtn, toast, dialog, menu, confirmDialog, downloadBlob, shortcut, clamp, registerCommand, sendToMessenger } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
import { routes, openIn, NOTE_IMPORT } from "../core/intents.js";
import { getBookText } from "../core/books-api.js";
import { db, store, getBook, highlightsFor, guard, emit } from "./store.js";
import { go, bookHref, readHref, emptyState, btn, plural, backLink, studyMixLink } from "./ui.js";
import { cardsFromText, generateCards, cardFromHighlight, newCard, normDeck, normFront, pickableChapters, planAdd, skipNote, schedule, dueCards, dueCount, intervalLabel, markDue, makeQuiz, gradeQuiz,
  deckCsv, deckMarkdown, BLANK, MAX_CARDS } from "./flash-logic.js";

/* ------------------------------------------------------------- store */
export const getDeck = async (bookId) => normDeck(await db.get("decks", bookId), bookId);
export async function allDecks() { return ((await db.entries("decks")) || []).map(([k, v]) => normDeck(v, k)).filter((d) => d && d.cards.length); }
export async function saveDeck(deck) {
  deck.updated = Date.now();
  if (!deck.created) deck.created = deck.updated;
  deck.cards = deck.cards.slice(0, MAX_CARDS);
  if (!deck.cards.length) await db.del("decks", deck.bookId); else await guard(db.put("decks", deck.bookId, deck));
  emit("decks", { id: deck.bookId });
  return deck;
}
async function deckFor(bookId) {
  const d = await getDeck(bookId);
  if (d) return d;
  const rec = await getBook(bookId).catch(() => null);
  return { bookId, title: rec ? rec.title : "", author: rec ? rec.author : "", cards: [], created: 0, updated: 0 };
}
/** Adds cards (skipping any whose front is already in the deck). -> { added, skipped (count), why (counts by reason), note (text), deck } */
export async function addCards(bookId, cards) {
  const deck = await deckFor(bookId);
  const { add, skipped: why } = planAdd(deck.cards, cards, { max: MAX_CARDS });
  for (const c of add) deck.cards.push(c.id && c.due != null ? c : newCard(c));
  if (add.length) await saveDeck(deck);
  return { added: add.length, skipped: (cards || []).length - add.length, why, note: skipNote(why), deck };
}
/** One tap in the reader: a highlight becomes a card in this book's deck. */
export async function cardFromReaderHighlight(bookId, hl) {
  const c = cardFromHighlight(hl);
  if (!c) { toast("Too short for a card. Highlight a full sentence, or add a note to use as the answer."); return null; }
  const r = await addCards(bookId, [c]);
  toast(r.added ? "Flashcard added to this book's deck." : "That card is already in the deck.", r.added ? { action: "Open deck", onAction: () => go("#/study/" + encodeURIComponent(bookId)) } : {});
  return r;
}
/** [{ bookId, title, due, total }], most due first (home screen, decks list). */
export async function dueSummary(now = Date.now()) {
  const out = [];
  for (const d of await allDecks()) out.push({ bookId: d.bookId, title: d.title, due: dueCount(d.cards, now), total: d.cards.length });
  return out.sort((a, b) => b.due - a.due || a.title.localeCompare(b.title));
}

const shown = (s) => cleanIf(String(s || ""));
const deckHref = (id, mode) => "#/study/" + encodeURIComponent(id) + (mode ? "?mode=" + mode : "");
const TYPE_LABEL = { def: "Definition", cloze: "Fill in", num: "Number", hl: "Highlight", custom: "Mine" };
const typeBadge = (t) => h("span.badge.sd-type", TYPE_LABEL[t] || "Card");
const ic = (name) => h("span", { html: icon(name), style: "display:contents" });
const slug = (s) => String(s || "deck").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "deck";
// A blank in a card: show it as a gap you can see.
const withBlank = (s) => { const parts = shown(s).split(BLANK); const out = []; parts.forEach((p, i) => { if (i) out.push(h("span.sd-blank", { role: "img", "aria-label": "blank" }, "     ")); if (p) out.push(p); }); return out; };

/* ------------------------------------------------------- decks list */
export async function studyListPage() {
  const page = h("div.page.sd");
  const list = await dueSummary();
  page.append(h("div.page-head", h("h1", "Flashcards"), h("p.muted", "Cards made from your books, reviewed a little each day. Everything stays on this device.")));
  if (!list.length) {
    page.append(emptyState("history", "No flashcards yet", "Open a book you have downloaded or scanned, choose Study, and FreeBooks makes cards from its definitions, key sentences and numbers.", h("a.btn.primary", { href: "#/library" }, "Your library")));
    return page;
  }
  page.append(h("div.list", list.map((d) => h("a.item.sd-deck", { href: deckHref(d.bookId) },
    h("div.meta", h("div.title", shown(d.title) || "Untitled book"), h("div.sub", `${plural(d.total, "card")} · ${d.due ? plural(d.due, "card") + " due" : "nothing due"}`)),
    d.due ? h("span.badge.sd-due", String(d.due)) : null))));
  return page;
}

/* ------------------------------------------------------- deck page */
export async function deckPage({ id }, query = {}) {
  const root = h("div.page.sd");
  let deck = await deckFor(id);
  const rec = await getBook(id).catch(() => null);
  const title = shown((rec && rec.title) || deck.title || "Flashcards");
  if (!deck.title && rec) deck.title = rec.title;
  const offs = [];
  const mode = { v: ["review", "quiz", "make"].includes(query.mode) ? query.mode : "home" };
  let stopVoice = () => {};
  // Keyboard focus follows the screen change: to the new screen's heading (the old controls are gone).
  const focusHeading = () => { const t = body.querySelector("h2") || body.querySelector("h1"); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } };
  const focusEl = (el) => { if (el) { el.tabIndex = -1; el.focus({ preventScroll: true }); } };
  const setMode = (m) => { stopVoice(); for (const k of Object.keys(kb)) delete kb[k]; mode.v = m; render(); root.scrollIntoView?.({ block: "start" }); focusHeading(); };
  const livebox = h("div.sr-only", { role: "status", "aria-live": "polite" }); // quiz result and score
  const announce = (t) => { livebox.textContent = ""; setTimeout(() => { livebox.textContent = t; }, 30); };
  const kb = {}; // what the keys do in the current mode (set by review / quiz)
  const key = (combo, desc, fn, when) => offs.push(shortcut(combo, desc, fn, { when: () => root.isConnected && when() }));
  const body = h("div.sd-body");
  const head = () => h("div.sd-head",
    backLink("Back"), h("h1", title), h("p.muted.small", `${plural(deck.cards.length, "card")}${rec && rec.author ? " · " + shown(rec.author) : ""}`));
  root.append(body, livebox);

  /* ---- home */
  const exportMenu = (e) => menu(e, [
    { label: "Download CSV (Anki)", icon: "download", onclick: () => { downloadBlob(new Blob([deckCsv(deck.cards)], { type: "text/csv;charset=utf-8" }), `${slug(title)}-flashcards.csv`); toast("Saved a CSV: front and back, ready for Anki."); } },
    { label: "Send to FreeNotes", icon: "note", onclick: () => sendToNotes() },
    { label: "Send to FreeMessenger", icon: "chat", onclick: () => { const md = deckMarkdown(title, deck.cards); sendToMessenger({ text: md.length > 3500 ? md.slice(0, 3500) + "\n…" : md }); } },
  ]);
  function sendToNotes() {
    // Notes take up to NOTE_IMPORT.text characters: send as many whole cards as fit.
    const cards = deck.cards.slice();
    let n = cards.length, text = deckMarkdown(title, cards);
    while (n > 1 && text.length > NOTE_IMPORT.text - 60) { n = Math.max(1, Math.floor(n * 0.85)); text = deckMarkdown(title, cards.slice(0, n)); }
    const route = routes.notesImport({ kind: "text", title: title + " flashcards", text, source: title, from: "books" });
    if (!route) { toast("Couldn't prepare a note. Use the CSV export instead."); return; }
    if (n < cards.length) toast(`Sent the first ${n} of ${cards.length} cards (a note holds about ${NOTE_IMPORT.text.toLocaleString()} characters). The CSV has them all.`, { ms: 8000 });
    openIn("notes", route);
  }
  function moreMenu(e) {
    menu(e, [
      rec && rec.downloaded ? { label: "Read this book", icon: "book", onclick: () => go(readHref(id)) } : null,
      rec ? { label: "Book page", icon: "info", onclick: () => go(bookHref(id)) } : null,
      { label: "Reset the schedule (make every card due)", icon: "history", onclick: async () => { deck.cards = deck.cards.map((c) => ({ ...c, due: Date.now(), interval: 0, reps: 0 })); await saveDeck(deck); toast("Every card is due again."); render(); } },
      { label: "Delete this deck", icon: "delete", danger: true, onclick: async () => {
        if (!(await confirmDialog("Delete this deck?", `${plural(deck.cards.length, "card")} will be removed from this device. This can't be undone.`, "Delete", true))) return;
        deck.cards = []; await saveDeck(deck); toast("Deck deleted."); go("#/study");
      } },
    ].filter(Boolean));
  }
  const cardRow = (c) => h("div.item.sd-row",
    h("div.meta", h("div.sd-front", withBlank(c.front)), h("div.sd-back.small.muted", shown(c.back)), h("div.small.muted", [TYPE_LABEL[c.type], c.chTitle ? shown(c.chTitle) : "", c.due <= Date.now() ? "due" : ""].filter(Boolean).join(" · "))),
    iconBtn("edit", "Edit card: " + shown(c.front).replace(BLANK, "blank").slice(0, 50), async () => { const r = await editCard(c); if (r) { Object.assign(c, r); await saveDeck(deck); render(); } }),
    iconBtn("delete", "Delete card: " + shown(c.front).replace(BLANK, "blank").slice(0, 50), async () => { deck.cards = deck.cards.filter((x) => x.id !== c.id); await saveDeck(deck); toast("Card deleted.", { action: "Undo", onAction: async () => { deck.cards.push(c); await saveDeck(deck); render(); } }); render(); }));
  function home() {
    const due = dueCount(deck.cards);
    const acts = h("div.row.wrap.sd-actions",
      btn(due ? "primary" : "", "history", due ? `Review ${due} due` : "Review", () => (due ? setMode("review") : toast(deck.cards.length ? "Nothing is due right now. Come back later, or take a quiz." : "Make some cards first."))),
      btn("", "check", "Quick quiz", () => setMode("quiz")),
      btn(deck.cards.length ? "" : "primary", "add", "Make cards", () => setMode("make")),
      deck.cards.length ? btn("ghost", "download", "Export…", (e) => exportMenu(e)) : null,
      rec && rec.downloaded ? studyMixLink(id, "btn ghost", { label: "Study in Study Mix" }) : null,
      iconBtn("more", "More", (e) => moreMenu(e)));
    const total = deck.cards.length;
    body.replaceChildren(head(), acts,
      total ? h("div.sd-stats.row.wrap.small.muted", h("span", `${due} due`), h("span", `${deck.cards.filter((c) => c.reps === 0).length} new`), h("span", `${deck.cards.filter((c) => c.interval >= 21).length} well known`)) : null,
      total ? h("div.list.sd-list", deck.cards.slice().sort((a, b) => a.ch - b.ch || a.created - b.created).slice(0, 300).map(cardRow))
        : emptyState("history", "No cards yet", "Make cards from this book's text or from your highlights. You can review and edit each one before it's saved.", btn("primary", "add", "Make cards", () => setMode("make"))),
      total > 300 ? h("p.small.muted", `Showing 300 of ${total} cards.`) : null);
  }

  /* ---- make cards */
  async function make() {
    const pick = h("select.input", { "aria-label": "Chapter" }, h("option", { value: "all" }, "Whole book"));
    const src = h("select.input", { "aria-label": "Make cards from" }, h("option", { value: "text" }, "The book's text"), h("option", { value: "hl" }, "My highlights"));
    const results = h("div.sd-cands");
    const foot = h("div.sd-foot.row.wrap");
    let chapters = null, pickable = [], cands = [];
    const note = h("p.small.muted");
    body.replaceChildren(head(), h("h2", "Make cards"),
      h("p.small.muted", "FreeBooks finds definitions, key sentences and numbers, and you choose what to keep. Edit or remove any card first."),
      h("div.row.wrap.sd-gen", h("label.small", "From ", src), h("label.small", { class: "sd-ch" }, "Chapter ", pick), btn("primary", "tune", "Make cards", () => run())), note, results, foot);
    const loadText = async () => {
      if (chapters) return chapters;
      note.textContent = "Reading the book…";
      chapters = await getBookText(id).catch(() => []);
      note.textContent = "";
      // Front matter (contents, ads, "=TITLE=" entries) is left out of the list; "Whole book" still covers it.
      pickable = pickableChapters(chapters);
      pickable.forEach((c, n) => pick.append(h("option", { value: String(n) }, shown(c.title).replace(/^=+\s*|\s*=+$/g, "") || `Section ${c.i + 1}`)));
      return chapters;
    };
    loadText().catch(() => {});
    const renderCands = () => {
      results.replaceChildren(...cands.map((c, i) => {
        const front = h("textarea.input.sd-ta", { rows: 2, "aria-label": `Card ${i + 1} front`, oninput: () => { c.front = front.value; refresh(); } }); front.value = c.front;
        const back = h("textarea.input.sd-ta", { rows: 2, "aria-label": `Card ${i + 1} back`, oninput: () => { c.back = back.value; } }); back.value = c.back;
        return h("div.card.sd-cand", { dataset: { n: String(i) } },
          h("div.row", h("label.row.small.grow", h("input", { type: "checkbox", checked: c.keep, "aria-label": `Keep card ${i + 1}`, onchange: (e) => { c.keep = e.target.checked; refresh(); } }), typeBadge(c.type), c.chTitle ? h("span.muted.ellipsis", shown(c.chTitle)) : null),
            iconBtn("delete", `Remove card ${i + 1}`, () => { cands.splice(i, 1); renderCands(); const rm = results.querySelectorAll(".icon-btn"); (rm[Math.min(i, rm.length - 1)] || results).focus?.(); })),
          front, back);
      }));
      refresh();
    };
    const refresh = () => {
      const n = cands.filter((c) => c.keep && c.front.trim() && c.back.trim()).length;
      foot.replaceChildren(
        btn("primary", "check", n ? `Save ${plural(n, "card")} to the deck` : "Save to the deck", save, { disabled: !n, id: "sd-save" }),
        btn("ghost", "add", "Add my own card", () => { cands.push({ type: "custom", front: "", back: "", extra: "", ch: -1, chTitle: "", keep: true }); renderCands(); results.lastElementChild?.querySelector("textarea")?.focus(); }),
        cands.length ? btn("ghost", "", cands.every((c) => c.keep) ? "Select none" : "Select all", () => { const all = !cands.every((c) => c.keep); cands.forEach((c) => (c.keep = all)); renderCands(); }) : null,
        btn("ghost", "", "Cancel", () => setMode("home")));
    };
    async function save() {
      const keep = cands.filter((c) => c.keep && c.front.trim() && c.back.trim());
      const r = await addCards(id, keep);
      deck = r.deck;
      toast(r.added ? `${plural(r.added, "card")} saved.${r.note ? " " + r.note.charAt(0).toUpperCase() + r.note.slice(1) + "." : ""}` : (r.note ? "Nothing new to save: " + r.note + "." : "Those cards are already in the deck."), { ms: r.note ? 6000 : undefined });
      setMode("home");
    }
    async function run() {
      cands = [];
      results.replaceChildren(h("div.loading", h("div.spinner"), "Making cards…"));
      try {
        let found = [];
        if (src.value === "hl") {
          found = (await highlightsFor(id)).map((hl) => cardFromHighlight(hl)).filter(Boolean);
          if (!found.length) note.textContent = "No usable highlights in this book yet. Select text while reading and pick a colour.";
        } else {
          const chs = await loadText();
          if (!chs.length) { note.textContent = rec && !rec.downloaded ? "Download this book first, then make cards from it." : "This book's text isn't available on this device."; results.replaceChildren(); refresh(); return; }
          await new Promise((r) => setTimeout(r, 30)); // let the spinner paint
          if (pick.value === "all") found = generateCards(chs, { perChapter: 24, max: 120 });
          else { const pc = pickable[+pick.value]; found = cardsFromText(pc.text, { defs: 15, nums: 8, cloze: 12 }).map((c) => ({ ...c, ch: pc.i, chTitle: pc.title })); }
          if (!found.length) note.textContent = "Couldn't find definitions or key sentences there. Try another chapter, or add your own cards.";
        }
        const plan = planAdd(deck.cards, found, { max: Infinity });
        const dup = plan.skipped.inDeck, rep = plan.skipped.repeated;
        cands = plan.add.map((c) => ({ ...c, keep: true }));
        if (found.length) note.textContent = `${plural(cands.length, "card")} to look through${dup || rep ? ` (left out: ${[dup ? plural(dup, "card") + " already in the deck" : "", rep ? plural(rep, "repeat") : ""].filter(Boolean).join(", ")})` : ""}.`;
      } catch (e) { note.textContent = "Couldn't make cards: " + (e && e.message || e); }
      renderCands();
    }
    refresh();
    const q = query.src === "hl";
    if (q) { src.value = "hl"; }
  }

  /* ---- review */
  function review() {
    let queue = dueCards(deck.cards).slice(0, 100);
    const total = queue.length;
    let again0 = true; // the first draw happens while the screen is being built; setMode() puts focus on the heading then
    let flipped = false, done = 0, again = 0, voice = null, handsFree = false, speaking = 0;
    const card = () => queue[0];
    const stage = h("div.sd-stage");
    const bar = h("div.sd-bar");
    const stopSpeech = () => { speaking++; if (voice && voice.reader) { try { voice.reader.stop(); } catch {} } };
    stopVoice = () => { handsFree = false; stopSpeech(); if (voice && voice.reader) { try { voice.reader.destroy(); } catch {} voice.reader = null; } };
    const flip = () => { if (!card() || flipped) return; flipped = true; draw(); };
    async function grade(g) {
      const c = card();
      if (!c || !flipped) return;
      stopSpeech();
      const next = { ...c, ...schedule(c, g) };
      Object.assign(c, next);
      deck.cards = deck.cards.map((x) => (x.id === c.id ? c : x));
      await saveDeck(deck).catch(() => {});
      queue.shift();
      if (g === 0) { queue.push(c); again++; } else done++;
      flipped = false;
      draw();
    }
    async function speakCard(auto) {
      const c = card();
      if (!c) return;
      const my = ++speaking;
      try {
        if (!voice) {
          const { createReader, resolveVoice } = await import("../core/voice.js");
          const want = store.get("ttsVoice", "");
          const id = await resolveVoice(want ? (/^(kokoro|system|piper):/.test(want) ? want : "system:" + want) : undefined);
          if (!id) { toast("No reading voice is ready. Pick one in the reader's read-aloud settings."); handsFree = false; draw(); return; }
          voice = { reader: createReader({ voice: id, speed: store.get("ttsRate", 1) }) };
          voice.reader.on("notice", (n) => toast(n.message, { ms: 6000 }));
        }
        if (!voice.reader) return;
        const say = (text) => new Promise((res) => {
          if (my !== speaking) return res(false);
          const r = voice.reader;
          let off = () => {}, off2 = () => {};
          const fin = (ok) => { off(); off2(); res(ok && my === speaking); };
          off = r.on("state", (s) => { if (s === "ended") fin(true); else if (s === "error") fin(false); });
          off2 = r.on("error", () => fin(false));
          try { r.load(text.replace(/\s+/g, " ").trim()); r.play(); } catch { fin(false); }
        });
        const spoken = (s) => String(s).replace(new RegExp(BLANK, "g"), " blank ").replace(/\s+/g, " ").trim();
        if (!(await say(spoken(shown(c.front))))) return;
        await new Promise((r) => setTimeout(r, 2200)); // time to think
        if (my !== speaking) return;
        flip();
        if (!(await say(spoken(shown(c.back))))) return;
        if (handsFree && my === speaking) {
          await new Promise((r) => setTimeout(r, 1500));
          if (my !== speaking) return;
          queue.push(queue.shift()); flipped = false; draw(); // listening only: the schedule isn't changed
          speakCard(true);
        }
      } catch (e) { handsFree = false; toast("The voice couldn't start: " + (e && e.message || "try the reader's voice settings") + "."); }
    }
    function draw() {
      const c = card();
      if (!c) {
        stopVoice();
        stage.replaceChildren(h("div.sd-done", ic("check"), h("h2", total ? "All done for now" : "Nothing is due"), h("p.muted", total ? `${plural(done, "card")} reviewed${again ? `, ${plural(again, "slip")} to try again` : ""}.` : "Come back later, or take a quick quiz."),
          h("div.row.wrap.center", btn("primary", "", "Back to the deck", () => setMode("home")), deck.cards.length >= 3 ? btn("", "check", "Quick quiz", () => setMode("quiz")) : null)));
        bar.replaceChildren();
        if (!again0) focusEl(stage.querySelector("h2"));
        return;
      }
      bar.replaceChildren(h("span.small.muted", `${queue.length} left`), h("span.grow"),
        btn("ghost.sm", "volume", "Listen", () => speakCard(false), { id: "sd-listen", title: "Read this card aloud, answer after a pause" }),
        h("label.row.small", { title: "Keep reading cards aloud one after another. Your schedule isn't changed." }, h("span.switch", h("input", { type: "checkbox", checked: handsFree, "aria-label": "Hands-free listening", onchange: (e) => { handsFree = e.target.checked; if (handsFree) { speakCard(true); } else stopSpeech(); } }), h("i")), "Hands-free"),
        btn("ghost.sm", "", "Done", () => setMode("home")));
      stage.replaceChildren(
        h("div.sd-card", { tabindex: "-1", "data-role": "card" }, // focused after each flip / next card so a screen reader reads it

          h("div.sd-q", withBlank(c.front)),
          flipped ? h("div.sd-a", h("div.sd-ans", shown(c.back)), c.extra ? h("p.small.muted.sd-extra", shown(c.extra)) : null) : null,
          c.chTitle ? h("div.small.muted", shown(c.chTitle)) : null),
        flipped
          ? h("div.sd-grades", ["Again", "Hard", "Good", "Easy"].map((label, g) => h("button.btn.sd-g" + g, { type: "button", dataset: { grade: String(g) }, onclick: () => grade(g) }, h("span", label), h("small", intervalLabel(c, g)), h("kbd.badge", String(g + 1)))))
          : h("div.row.center", btn("primary", "", "Show answer", flip, { id: "sd-flip" }), h("span.small.muted.sd-hint", "Space")));
      const cardEl = stage.querySelector('[data-role="card"]');
      if (cardEl && !again0) cardEl.focus({ preventScroll: true });
    }
    kb.space = () => { if (!flipped) flip(); else grade(2); };
    kb.grade = (g) => { if (flipped) grade(g); };
    body.replaceChildren(head(), h("h2", "Review"), bar, stage);
    draw(); again0 = false;
  }

  /* ---- quiz */
  function quiz() {
    const qs = makeQuiz(deck.cards, { n: clamp(deck.cards.length, 5, 10) });
    if (!qs.length) {
      body.replaceChildren(head(), emptyState("check", "Not enough cards for a quiz", "A quiz needs at least three cards with different answers.", btn("primary", "add", "Make cards", () => setMode("make")), btn("", "", "Back", () => setMode("home"))));
      return;
    }
    const picks = [];
    let i = 0, answered = false, first = true;
    const stage = h("div.sd-stage");
    const cardOf = (qid) => deck.cards.find((c) => c.id === qid);
    const pickOpt = (n) => {
      if (answered || i >= qs.length || n >= qs[i].options.length) return;
      answered = true; picks[i] = n; draw();
      announce(n === qs[i].correct ? "Correct." : `Not quite. The answer is ${shown(qs[i].options[qs[i].correct])}.`);
      focusEl(stage.querySelector("#sd-next"));
    };
    const next = () => { if (!answered) return; i++; answered = false; draw(); };
    async function finish() {
      const r = gradeQuiz(qs, picks);
      if (r.missed.length) {
        const now = Date.now(), miss = new Set(r.missed);
        deck.cards = deck.cards.map((c) => (miss.has(c.id) ? markDue(c, now) : c));
        await saveDeck(deck).catch(() => {});
      }
      const pct = r.total ? r.score / r.total : 0;
      announce(`Quiz finished. You scored ${r.score} out of ${r.total}.`);
      stage.replaceChildren(h("div.sd-done", h("div.sd-score", `${r.score} / ${r.total}`), h("h2", pct === 1 ? "Perfect" : pct >= 0.7 ? "Nicely done" : "Worth another look"),
        r.missed.length ? h("p.muted", `${plural(r.missed.length, "card")} you missed ${r.missed.length === 1 ? "is" : "are"} due again.`) : h("p.muted", "You got them all."),
        r.missed.length ? h("div.list.sd-missed", r.missed.map((id) => { const c = cardOf(id); return c ? h("div.item", h("div.meta", h("div.sd-front.small", withBlank(c.front)), h("div.small.muted", shown(c.back)))) : null; })) : null,
        h("div.row.wrap.center", r.missed.length ? btn("primary", "history", "Review them now", () => setMode("review")) : null, btn(r.missed.length ? "" : "primary", "", "Quiz again", () => setMode("quiz")), btn("ghost", "", "Back to the deck", () => setMode("home")))));
      focusEl(stage.querySelector(".sd-done h2"));
    }
    function draw() {
      if (i >= qs.length) { finish(); return; }
      const q = qs[i];
      stage.replaceChildren(
        h("div.small.muted", `Question ${i + 1} of ${qs.length}`),
        h("div.sd-card", { tabindex: "-1", "data-role": "q" }, h("div.sd-q", withBlank(q.front))),
        h("div.sd-opts", { role: "group", "aria-label": "Answers" }, q.options.map((o, n) => h("button.btn.sd-opt" + (answered ? (n === q.correct ? ".right" : n === picks[i] ? ".wrong" : "") : ""), { type: "button", dataset: { opt: String(n) }, "aria-disabled": answered ? "true" : null, onclick: () => pickOpt(n) }, h("kbd.badge", String(n + 1)), h("span", shown(o)), answered && n === q.correct ? h("span.sr-only", " (correct answer)") : answered && n === picks[i] ? h("span.sr-only", " (your answer, wrong)") : null))),
        answered ? h("div.row.center", h("span.small", picks[i] === q.correct ? "Correct." : "Not quite. The answer is marked with a tick."), btn("primary", "", i + 1 >= qs.length ? "See score" : "Next", next, { id: "sd-next" })) : null);
      if (!answered && !first) focusEl(stage.querySelector('[data-role="q"]'));
      first = false;
    }
    kb.pick = pickOpt; kb.enter = next; kb.space = next; // Space after answering goes on, like Enter
    body.replaceChildren(head(), h("h2", "Quick quiz"), stage);
    draw();
  }

  key(" ", "Flashcards: show the answer, then Good", () => kb.space(), () => !!kb.space);
  [0, 1, 2, 3].forEach((g) => key(String(g + 1), g === 0 ? "Flashcards: Again / Hard / Good / Easy (1-4); quiz answers" : "", () => (kb.grade ? kb.grade(g) : kb.pick(g)), () => !!(kb.grade || kb.pick)));
  key("enter", "", () => kb.enter(), () => !!kb.enter);

  function render() { ({ home, make, review, quiz }[mode.v] || home)(); }
  render();
  // Leaving the page (or the deck changing elsewhere) stops the voice and frees the shortcuts.
  const stopAll = () => { if (!root.isConnected) { stopVoice(); offs.splice(0).forEach((o) => o()); window.removeEventListener("hashchange", stopAll); } };
  setTimeout(() => window.addEventListener("hashchange", () => setTimeout(stopAll, 0)), 0);
  return root;
}

/* ----------------------------------------------------------- editor */
function editCard(c) {
  const front = h("textarea.input.sd-ta", { rows: 3, "aria-label": "Front" }); front.value = c.front;
  const back = h("textarea.input.sd-ta", { rows: 3, "aria-label": "Back" }); back.value = c.back;
  return dialog({ title: "Edit card", body: h("div.stack", h("label.small", "Front", front), h("label.small", "Back", back)),
    actions: [{ label: "Cancel", value: null }, { label: "Save", primary: true, value: "ok" }] })
    .then((v) => (v === "ok" && front.value.trim() && back.value.trim() ? { front: front.value.trim(), back: back.value.trim() } : null));
}

/* --------------------------------------------------- home / commands */
/** Shown in the home "Continue" area: decks with cards due. null when nothing is due. */
export async function dueSection() {
  const list = (await dueSummary()).filter((d) => d.due > 0);
  if (!list.length) return null;
  return h("section.sd-home",
    h("div.section", h("h2", "Study"), h("a.small", { href: "#/study" }, "All decks")),
    h("div.row.wrap.sd-chips", list.slice(0, 4).map((d) => h("a.btn" + (d === list[0] ? ".primary" : ""), { href: deckHref(d.bookId, "review"), title: shown(d.title) }, ic("history"), h("span.ellipsis", shown(d.title) || "Deck"), h("span.badge", String(d.due))))));
}
export function registerStudyCommands() {
  registerCommand({ id: "books:study", label: "Flashcards: all decks", icon: "history", keywords: ["study", "review", "spaced repetition", "quiz", "cards"], run: () => go("#/study") });
}
