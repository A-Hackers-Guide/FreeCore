// Flashcards: study cards written inside your notes (question :: answer,
// a ::: b, "?" blocks, ==cloze== in #flashcards notes) with spaced repetition
// (SM-2). Review state lives in state.cards (meta store: in backups + sync).
import { h, toast, haptic, device } from "../core/core.js";
import { state, prefs, liveNotes, noteTitle, saveMeta, on } from "./store.js";
import { extractCards, schedule, previews, studyQueue, deckStats, GRADES } from "./cards.js";
import { renderMarkdown } from "./md.js";
import { remoteImagesFor } from "./trust.js";
import { todayYmd } from "./dates.js";
import { ibtn, btn, go, emptyState, plural } from "./ui.js";

let cache = null;
on("notes", () => { cache = null; });
export function allCards() {
  if (cache) return cache;
  cache = [];
  for (const n of liveNotes()) {
    if (n.locked || n.archived || !n.body) continue;
    if (!n.body.includes("::") && !/\n\?\s*\n/.test(n.body) && !(n.body.includes("==") && (n.tags || []).some((t) => t === "flashcards" || t === "cards" || t.startsWith("flashcards/")))) continue;
    for (const c of extractCards(n.body, { noteId: n.id, tags: n.tags || [] })) cache.push(c);
  }
  return cache;
}
const dayLog = () => { const d = prefs.get("cardsDay", null); return d && d.d === todayYmd() ? d : { d: todayYmd(), n: 0, fresh: 0 }; };
export const dueCount = () => studyQueue(allCards(), state.cards || {}, todayYmd(), { newLimit: prefs.get("cardsNew", 20), newSeenToday: dayLog().fresh }).length;
const inline = (s, note = null) => renderMarkdown(s, { readOnly: true, remoteImages: remoteImagesFor(note) }).replace(/^<p[^>]*>|<\/p>$/g, "");

export function cardsPage(params, query) {
  const page = h("div.page.cards-page");
  const draw = () => {
    if (!page.isConnected && page.firstChild) return page._off && page._off();
    if (page.classList.contains("studying")) return;
    const today = todayYmd(), st = state.cards || {};
    const cards = allCards();
    const byNote = new Map();
    for (const c of cards) { if (!byNote.has(c.noteId)) byNote.set(c.noteId, []); byNote.get(c.noteId).push(c); }
    const total = deckStats(cards, st, today);
    const log = dayLog();
    const queueAll = studyQueue(cards, st, today, { newLimit: prefs.get("cardsNew", 20), newSeenToday: log.fresh });
    const newSel = h("select.input.sm", { "aria-label": "New cards per day", onchange: () => { prefs.set("cardsNew", +newSel.value); draw(); } },
      [5, 10, 20, 30, 50, 100].map((v) => h("option", { value: v, selected: v === prefs.get("cardsNew", 20) }, v + " new / day")));
    page.replaceChildren(
      h("div.page-head", h("h1", "Flashcards"), h("span.grow"), queueAll.length ? btn("play", `Study ${queueAll.length}`, () => study(page, queueAll, draw), "primary") : null),
      h("div.row.wrap.cards-stats",
        stat(queueAll.length, "to study now"), stat(total.due, "due reviews"), stat(total.fresh, "new"), stat(total.learned, "learned"), stat(log.n, "reviewed today"), h("span.grow"), newSel),
      cards.length ? h("div.list.deck-list", [...byNote.entries()].map(([id, cs]) => {
        const n = state.notes.get(id);
        const s = deckStats(cs, st, today);
        const q = studyQueue(cs, st, today, { newLimit: prefs.get("cardsNew", 20), newSeenToday: log.fresh });
        return h("div.item.deck",
          h("div.meta", h("div.title", n ? noteTitle(n) : "Note"), h("div.sub", `${plural(s.total, "card")} · ${s.due} due · ${s.fresh} new`)),
          ibtn("note", "Open note", () => go("#/note/" + id)),
          btn("play", q.length ? `Study ${q.length}` : "Done", () => q.length ? study(page, q, draw) : toast("Nothing due in this deck. Come back later!"), q.length ? "sm" : "ghost sm"));
      })) : emptyState("book", "No flashcards yet", "Write cards in any note: one per line as “question :: answer” (or “a ::: b” for both ways). Notes tagged #flashcards also turn every ==highlight== into a fill-in-the-blank card.",
        btn("add", "New study note", async () => { const { allTemplates, fillAsync } = await import("./templates.js"); const t = allTemplates().find((x) => x.id === "b:study"); const x = t && (await fillAsync(t)); if (!x) return; const { newNote, saveNote } = await import("./store.js"); const n = newNote({ title: x.title, body: x.body }); await saveNote(n); go("#/note/" + n.id); }, "primary")),
      h("p.small.muted", "Spaced repetition (SM-2): cards you know come back less often. Everything stays on this device."));
  };
  const off = on("meta:cards", () => draw());
  const off2 = on("notes", () => setTimeout(draw, 50));
  const offAll = () => { off(); off2(); };
  page._off = offAll;
  draw();
  return page;
}
const stat = (n, label) => h("div.cstat", h("b", String(n)), h("span.small.muted", label));

function study(page, queue, done) {
  page.classList.add("studying");
  const today = todayYmd();
  const q = queue.slice();
  const again = new Map();
  let i = 0, shown = false, reviewed = 0;
  const box = h("div.study");
  page.replaceChildren(box);
  const finish = () => { page.classList.remove("studying"); document.removeEventListener("keydown", keys, true); done(); toast(`Session done: ${plural(reviewed, "review")}.`); };
  const grade = async (g) => {
    const c = q[i];
    const prev = (state.cards || {})[c.id];
    const wasNew = !prev || !prev.reps;
    state.cards = state.cards || {};
    state.cards[c.id] = schedule(prev, g, today);
    const log = dayLog(); log.n++; if (wasNew && !again.has(c.id)) log.fresh++; prefs.set("cardsDay", log);
    reviewed++;
    haptic(g === 0 ? "warn" : "select");
    if (g === 0 && (again.get(c.id) || 0) < 3) { again.set(c.id, (again.get(c.id) || 0) + 1); q.push(c); }
    saveMeta("cards");
    i++; shown = false;
    if (i >= q.length) finish(); else draw();
  };
  const draw = () => {
    const c = q[i];
    const n = state.notes.get(c.noteId);
    const pv = previews((state.cards || {})[c.id], today);
    const card = h("div.flashcard", { class: shown ? "flipped" : "", tabindex: "-1" },
      h("div.fc-front.md", { html: inline(c.front, n).replace(/\[…\]/g, '<span class="cloze">[…]</span>') }),
      shown ? h("div.fc-back.md", { html: inline(c.kind === "cloze" ? c.full.replace(c.back, "==" + c.back + "==") : c.back, n) }) : null);
    const actions = shown
      ? h("div.fc-grades", GRADES.map(([id, label], g) => h("button.btn.fc-g", { type: "button", class: "g-" + id, onclick: () => grade(g) }, h("b", label), h("span.small", pv[g]), h("kbd.small", String(g + 1)))))
      : h("div.fc-grades", h("button.btn.primary.fc-show", { type: "button", onclick: () => { shown = true; draw(); } }, "Show answer", h("kbd.small", "Space")));
    box.replaceChildren(
      h("div.row.study-top", ibtn("close", "End session", finish), h("div.meter.grow", h("i", { style: { width: Math.round((i / q.length) * 100) + "%" } })), h("span.small.muted", `${i + 1} / ${q.length}`)),
      h("div.small.muted.fc-src", n ? h("a", { href: "#/note/" + n.id, onclick: () => finish() }, noteTitle(n)) : null),
      card, actions);
    (box.querySelector(".fc-show") || box.querySelector(".g-good"))?.focus();
    if (device.touch) swipe(card);
  };
  const swipe = (card) => {
    let x0 = null;
    card.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    card.addEventListener("touchend", (e) => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) < 70) { if (!shown) { shown = true; draw(); } return; }
      if (!shown) { shown = true; draw(); return; }
      grade(dx > 0 ? 2 : 0); // right = Good, left = Again
    });
  };
  const keys = (e) => {
    if (!page.isConnected) { document.removeEventListener("keydown", keys, true); return; }
    if (document.querySelector(".backdrop")) return;
    if (!shown && (e.key === " " || e.key === "Enter")) { e.preventDefault(); e.stopPropagation(); shown = true; draw(); }
    else if (shown && /^[1-4]$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); grade(+e.key - 1); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(); }
  };
  document.addEventListener("keydown", keys, true);
  draw();
}
