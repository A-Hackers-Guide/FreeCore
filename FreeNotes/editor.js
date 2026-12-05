// The note editor: title, Markdown source with a formatting toolbar and
// shortcuts, live preview (Edit / Split / Read), backlinks + outline, word
// count, focus & typewriter modes, attachments (paste/drop images, sketches,
// voice memos), locking, version history, export and sharing. Plus: "/" block
// menu, outline mode, find & replace, dictation, word goals, writing stats,
// unlinked mentions, local graph, block references, image annotation.
import { h, toast, menu, dialog, promptDialog, debounce, pickFiles, sendToMessenger, device, keepAwake, fmt, uid } from "../core/core.js";
import { render, toggleTask, countWords, readingMinutes, headings, stripMarkdown, taskStats, upgradeLazy, loadRenderers, renderersReady, isRemoteUrl, safeUrl } from "./md.js";
import { state, prefs, saveNote, noteTitle, trashNote, findNoteByTitle, backlinks, snapshot, versions, putFile, fileURL, allFolders, unlocked, on, newNote, blockIndex, getFile } from "./store.js";
import { ico, ibtn, btn, go, colorDots, plural, popover } from "./ui.js";
import { setLock, unlockNote, bodyOf, saveLockedBody, removeLock, beforeLockAll, changePasscode } from "./lock.js";
import { opensDirectly } from "./storecore.js";
import { splitTitleInput } from "./titlecore.js";
import { isMine, markFor, remoteImagesFor } from "./trust.js";
import { openSketch, recordVoice, canRecord } from "./media.js";
import { saveAsTemplate } from "./templates.js";
import { studyBar } from "./study.js";
import { lineDiff, compact, diffStats } from "./diff.js";
import { exportNoteMd, exportNoteTxt, printNote, shareNote, noteToMarkdown } from "./io.js";
import { noteCard } from "./msgcard.js";
import { canSend, sendCard, sendLabel } from "./calendar.js";
import { isPicking, registerCommand } from "../core/core.js";

// Notes stay on this device: sending one is always a copy of its text, and the
// user chooses how much. The card (msgcard.js noteCard) carries only the title
// and first line and opens the receiver's own notes list; the whole text goes as
// a plain message (not in pick mode: a chat card can't carry it).
export async function sendNoteDialog(note) {
  if (!canSend() || note.locked) return;
  const card = noteCard({ ...note, body: bodyOf(note) ?? "" });
  if (!card) { toast("This note can't be sent."); return; }
  const picking = isPicking();
  const v = await dialog({
    title: sendLabel("“" + card.title + "” "),
    body: h("div.stack",
      h("p", "Your notes stay on this device. This sends a copy of the text you choose; the note itself isn't shared or linked."),
      h("div.card.note-card-preview", h("strong", card.title), card.subtitle ? h("div.small.muted", card.subtitle) : null)),
    actions: [{ label: "Cancel", value: null }, picking ? null : { label: "Whole note as text", value: "text" }, { label: "Title and first line", value: "card", primary: true }].filter(Boolean),
  });
  if (v === "card") sendCard(card);
  else if (v === "text") sendToMessenger({ text: noteToMarkdown(note, { frontMatter: false }).slice(0, 6000) });
}
import { slashMenu } from "./slash.js";
import { outliner } from "./outliner.js";
import { linkFirstMention, moveBlockLines } from "./outline.js";
import { goalProgress, addDailyWords, dailyProgress } from "./writing.js";
import { todayYmd } from "./dates.js";
import { findBar, canDictate, dictate, prepareRecognizer, stopDictation, writingPanel, mentionsPanel, localGraph, sortableTables, blockHandles, annotateAttachment, exportHtml } from "./edtools.js";

import { hydrateLive } from "./queries.js";
import { ocrAvailable, ocrImage } from "./ocr.js";
import { htmlToMarkdown } from "./clip.js";
import { savedAnnouncer, announce } from "./a11y.js";
import { pasteWantsMarkdown } from "./clipcore.js";
import { wikiQuery, rankTitles, headingTargets, backlinkContexts } from "./linkcore.js";
import { findTableAt, tsvToTable } from "./tablecore.js";

let current = null; // { note, el, destroy }

/* ------------------------------------- web images that wait for a click */
// Security round 2: md.js renders a web image in an imported / restored note
// (or with "Load web images: never") as a "Load image" placeholder. Clicking it
// (or Enter / Space) swaps in the picture, fetched without a referrer.
function loadRemoteImage(el) {
  const src = safeUrl(el.dataset.rimg || "");
  if (!isRemoteUrl(src)) return;
  const img = document.createElement("img");
  img.referrerPolicy = "no-referrer";
  img.alt = el.dataset.alt || "";
  if (el.dataset.title) img.title = el.dataset.title;
  img.src = src;
  el.replaceWith(img);
}
const rimgTarget = (e) => (e.target && e.target.closest ? e.target.closest(".rimg[data-rimg]") : null);
addEventListener("click", (e) => { const el = rimgTarget(e); if (!el) return; e.preventDefault(); e.stopPropagation(); loadRemoteImage(el); }, true);
addEventListener("keydown", (e) => { if (e.key !== "Enter" && e.key !== " ") return; const el = rimgTarget(e); if (!el) return; e.preventDefault(); e.stopPropagation(); loadRemoteImage(el); }, true);
// The bar above a note whose web images are waiting.
function remoteImagesBar(note, { onceAll, always }) {
  return h("div.rimg-bar.small", { role: "note" },
    h("span.grow", "Web images in this note weren't loaded. Loading them lets those sites see that you opened it."),
    h("button.btn.ghost.sm", { type: "button", onclick: onceAll }, "Load images"),
    isMine(note) ? null : h("button.btn.ghost.sm", { type: "button", onclick: always }, "Always load in this note"));
}
// Database row properties: collections.js is only fetched for notes that are database rows.
function lazyRowProps(note) {
  const slot = h("div.row-props-slot");
  import("./collections.js").then((m) => { if (slot.parentNode) slot.replaceWith(m.rowPropsPanel(note)); }).catch((e) => console.error(e));
  return slot;
}
export const currentEditor = () => current;

// Hydrate a rendered preview: attachments, copy buttons, task toggles, links.
export function hydrateAtts(root) {
  hydrateLive(root);
  // maths / diagrams / highlighting rendered before those modules loaded (round 6)
  if (root.querySelector("[data-lazy]")) { if (renderersReady()) upgradeLazy(root); else loadRenderers().then(() => upgradeLazy(root), () => {}); }
  root.querySelectorAll("img.att[data-att]:not([src])").forEach(async (img) => {
    const f = await fileURL(img.dataset.att);
    if (!f) { img.replaceWith(h("span.att-missing", "⚠ attachment not on this device")); return; }
    if (f.type.startsWith("audio/")) {
      img.replaceWith(h("div.voice-memo", h("span", { html: ico("mic") }), h("span.small", img.alt || "Voice memo"), h("audio", { controls: true, preload: "metadata", src: f.url })));
    } else img.src = f.url;
  });
}
export function hydrate(root, note, { onToggle, readOnly, onImage } = {}) {
  hydrateAtts(root);
  root.addEventListener("click", (e) => {
    const bref = e.target.closest("a.blockref");
    if (bref) {
      e.preventDefault();
      const id = bref.dataset.block;
      go(bref.getAttribute("href"));
      // show the referenced block once its note is open
      setTimeout(() => {
        const el = document.getElementById("blk-" + id);
        const blk = el && el.closest("[data-ln], li, p");
        if (blk) { blk.scrollIntoView({ behavior: "smooth", block: "center" }); blk.classList.add("blk-flash"); setTimeout(() => blk.classList.remove("blk-flash"), 1600); }
      }, 350);
      return;
    }
    const img = e.target.closest("img.att[data-att]");
    if (img && onImage && !readOnly) { onImage(img.dataset.att, e); return; }
    const copy = e.target.closest("[data-copy]");
    if (copy) {
      const code = copy.parentNode.querySelector("code").textContent;
      navigator.clipboard.writeText(code).then(() => { copy.textContent = "Copied"; setTimeout(() => { copy.textContent = "Copy"; }, 1500); }, () => toast("Couldn't copy."));
      return;
    }
    const wiki = e.target.closest("a.wiki");
    if (wiki) {
      e.preventDefault();
      openWiki(wiki.dataset.wiki);
      return;
    }
  });
  if (!readOnly) root.addEventListener("change", (e) => {
    const cb = e.target.closest('input[type="checkbox"][data-ln]');
    if (cb && onToggle) onToggle(+cb.dataset.ln, cb.checked);
  });
}
export async function openWiki(target) {
  let n = findNoteByTitle(target);
  if (!n) {
    n = newNote({ title: target.trim(), body: "" });
    await saveNote(n);
    toast(`Created "${target}".`);
  }
  go("#/note/" + n.id);
}
const resolveWiki = (t) => { const n = findNoteByTitle(t); return n ? { href: "#/note/" + n.id } : null; };
const resolveBlock = (id) => {
  const b = blockIndex().get(id);
  if (!b) return null;
  const n = state.notes.get(b.noteId);
  return { text: b.text || "(empty block)", href: "#/note/" + b.noteId, from: n ? "From " + noteTitle(n) : "" };
};
// Security round 2: web images load only in notes written on this device (or
// as the "Load web images" setting says); elsewhere they wait for a click.
// Pass { note } (or { remoteImages }) — without either, they wait.
export const renderNote = (body, opts = {}) => render(body, { resolveWiki, resolveBlock, lines: true, remoteImages: remoteImagesFor(opts.note || null), ...opts });
// One outline block → HTML (a leading [ ] / [x] becomes a checkbox).
const renderBlock = (t, note = null) => {
  const m = /^\[([ xX])\]\s+([\s\S]*)$/.exec(t);
  const inner = renderNote(m ? m[2] : t, { lines: false, note }).html;
  return m ? `<span class="ol-task${m[1] !== " " ? " done" : ""}"><label class="task-box"><input type="checkbox"${m[1] !== " " ? " checked" : ""} aria-label="Done"><span></span></label><span class="ol-task-text">${inner}</span></span>` : inner;
};

/* ------------------------------------------------------------ textarea ops */
// While an IME (Chinese, Japanese, Korean, …) is composing, Enter / Tab /
// arrows belong to the IME's candidate window, not to our shortcuts.
export const composing = (e) => !!(e && (e.isComposing || e.keyCode === 229));
function insertText(ta, text) {
  ta.focus();
  // execCommand keeps the browser's undo stack; fall back to setRangeText.
  if (!document.execCommand || !document.execCommand("insertText", false, text)) {
    ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, "end");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }
}
function wrap(ta, before, after = before, placeholder = "text") {
  const { selectionStart: s, selectionEnd: e, value } = ta;
  const sel = value.slice(s, e);
  // toggle off if already wrapped
  if (value.slice(s - before.length, s) === before && value.slice(e, e + after.length) === after) {
    ta.setSelectionRange(s - before.length, e + after.length);
    insertText(ta, sel);
    ta.setSelectionRange(s - before.length, s - before.length + sel.length);
    return;
  }
  insertText(ta, before + (sel || placeholder) + after);
  const start = s + before.length;
  ta.setSelectionRange(start, start + (sel || placeholder).length);
}
function lineRange(ta) {
  const v = ta.value;
  const s = v.lastIndexOf("\n", ta.selectionStart - 1) + 1;
  let e = v.indexOf("\n", ta.selectionEnd - (ta.selectionEnd > ta.selectionStart && v[ta.selectionEnd - 1] === "\n" ? 1 : 0));
  if (e < 0) e = v.length;
  return [s, e];
}
// Toggle a prefix on every selected line ("- ", "1. ", "- [ ] ", "> ", "## ").
function prefixLines(ta, kind) {
  const [s, e] = lineRange(ta);
  const lines = ta.value.slice(s, e).split("\n");
  const strip = (l) => l.replace(/^(\s*)(?:#{1,6}\s+|>\s?|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+[.)]\s+)/, "$1");
  const has = {
    ul: (l) => /^\s*[-*+]\s+(?!\[[ xX]\])/.test(l), ol: (l) => /^\s*\d+[.)]\s+/.test(l), task: (l) => /^\s*[-*+]\s+\[[ xX]\]\s+/.test(l),
    quote: (l) => /^\s*>/.test(l), h1: (l) => /^#\s/.test(l), h2: (l) => /^##\s/.test(l), h3: (l) => /^###\s/.test(l),
  }[kind];
  const all = lines.filter((l) => l.trim()).every(has);
  const out = lines.map((l, i) => {
    if (!l.trim() && lines.length > 1) return l;
    const base = strip(l), ind = base.match(/^\s*/)[0], text = base.slice(ind.length);
    if (all) return base;
    switch (kind) {
      case "ul": return ind + "- " + text;
      case "ol": return ind + (i + 1) + ". " + text;
      case "task": return ind + "- [ ] " + text;
      case "quote": return "> " + base;
      case "h1": return "# " + text;
      case "h2": return "## " + text;
      case "h3": return "### " + text;
    }
    return l;
  });
  ta.setSelectionRange(s, e);
  insertText(ta, out.join("\n"));
  const end = s + out.join("\n").length;
  ta.setSelectionRange(lines.length > 1 ? s : end, end);
}
function indent(ta, back) {
  const [s, e] = lineRange(ta);
  const lines = ta.value.slice(s, e).split("\n");
  const out = lines.map((l) => back ? l.replace(/^ {1,2}|^\t/, "") : "  " + l);
  ta.setSelectionRange(s, e);
  insertText(ta, out.join("\n"));
  ta.setSelectionRange(s, s + out.join("\n").length);
}
// Enter inside a list continues it (or ends it on an empty item).
function continueList(ta) {
  if (ta.selectionStart !== ta.selectionEnd) return false;
  const v = ta.value, pos = ta.selectionStart;
  const s = v.lastIndexOf("\n", pos - 1) + 1;
  const line = v.slice(s, pos);
  const m = /^(\s*)(>\s?)?([-*+]|(\d+)([.)]))(\s+)(\[[ xX]\]\s+)?/.exec(line);
  const q = !m && /^(\s*>\s?)/.exec(line);
  if (!m && !q) return false;
  if (q) {
    if (!line.slice(q[0].length).trim()) { ta.setSelectionRange(s, pos); insertText(ta, ""); return true; }
    insertText(ta, "\n" + q[1]);
    return true;
  }
  const rest = line.slice(m[0].length);
  if (!rest.trim() && pos === s + line.length) {
    ta.setSelectionRange(s, pos); insertText(ta, ""); return true; // end the list
  }
  const marker = m[4] ? (+m[4] + 1) + m[5] : m[3];
  insertText(ta, "\n" + m[1] + (m[2] || "") + marker + m[6] + (m[7] ? "[ ] " : ""));
  return true;
}
function toggleTaskAtCursor(ta) {
  const v = ta.value;
  const ln = v.slice(0, ta.selectionStart).split("\n").length - 1;
  const next = toggleTask(v, ln);
  if (next === v) { prefixLines(ta, "task"); return; }
  const [s, e] = lineRange(ta);
  const pos = ta.selectionStart;
  ta.setSelectionRange(s, e);
  insertText(ta, next.split("\n")[ln]);
  ta.setSelectionRange(pos, pos);
}
// Alt+↑/↓: move the selected line(s) up or down.
function moveLines(ta, dir) {
  const [s, e] = lineRange(ta);
  const v = ta.value;
  if (dir < 0 && s === 0) return;
  if (dir > 0 && e >= v.length) return;
  const block = v.slice(s, e);
  const selS = ta.selectionStart - s, selE = ta.selectionEnd - s;
  if (dir < 0) {
    const ps = v.lastIndexOf("\n", s - 2) + 1;
    const prev = v.slice(ps, s - 1);
    ta.setSelectionRange(ps, e);
    insertText(ta, block + "\n" + prev);
    ta.setSelectionRange(ps + selS, ps + selE);
  } else {
    let ne = v.indexOf("\n", e + 1);
    if (ne < 0) ne = v.length;
    const next = v.slice(e + 1, ne);
    ta.setSelectionRange(s, ne);
    insertText(ta, next + "\n" + block);
    const ns = s + next.length + 1;
    ta.setSelectionRange(ns + selS, ns + selE);
  }
}
function caretLine(ta) { return ta.value.slice(0, ta.selectionStart).split("\n").length - 1; }
function gotoLine(ta, ln) {
  const lines = ta.value.split("\n");
  let pos = 0;
  for (let i = 0; i < ln && i < lines.length; i++) pos += lines[i].length + 1;
  ta.focus();
  ta.setSelectionRange(pos, pos);
}
// Caret pixel offset inside the textarea (mirror-div technique), for typewriter mode.
function caretY(ta) {
  const cs = getComputedStyle(ta);
  const m = h("div", { style: { position: "absolute", visibility: "hidden", whiteSpace: "pre-wrap", wordWrap: "break-word", top: "0", left: "-9999px",
    width: ta.clientWidth + "px", font: cs.font, lineHeight: cs.lineHeight, padding: cs.padding, letterSpacing: cs.letterSpacing, tabSize: cs.tabSize } });
  m.textContent = ta.value.slice(0, ta.selectionStart);
  const mark = h("span", "|");
  m.append(mark);
  document.body.append(m);
  const y = mark.offsetTop;
  m.remove();
  return y;
}

/* ------------------------------------------------------- wiki autocomplete */
function wikiSuggest(ta, getNotes) {
  const box = h("div.wiki-suggest", { role: "listbox", hidden: true });
  let items = [], sel = 0, start = -1, lastQ = null;
  const close = () => { box.hidden = true; start = -1; lastQ = null; };
  // items: { label, insert, create? }
  const choose = (it) => {
    const pos = ta.selectionStart;
    ta.setSelectionRange(start, pos);
    insertText(ta, it.insert + "]]");
    close();
  };
  const update = () => {
    const v = ta.value, pos = ta.selectionStart;
    // only look back on the current line (a 50k-word note used to be scanned on every key)
    const ls = v.lastIndexOf("\n", pos - 1) + 1;
    const wq = wikiQuery(v.slice(ls, pos));
    if (!wq) return close();
    start = ls + v.slice(ls, pos).lastIndexOf("[[") + 2;
    const key = wq.kind + "\u0000" + (wq.note || "") + "\u0000" + wq.q;
    if (key !== lastQ) sel = 0;
    lastQ = key;
    if (wq.kind === "heading") {
      // Round 6: "[[Note#" lists that note's headings ("[[#" = this note's)
      const n = wq.note ? findNoteByTitle(wq.note) : null;
      const src = wq.note ? (n && !n.locked ? n.body : "") : v;
      const hs = rankTitles(wq.q, headingTargets(src), { limit: 10 });
      items = hs.map((x) => ({ label: "# " + x, insert: (wq.note ? wq.note : "") + "#" + x }));
    } else {
      // Round 6: fuzzy ranking (prefix, word start, letters in order) with recently edited notes first on ties
      const notes = getNotes();
      const upd = new Map(notes.map((n) => [noteTitle(n), n.updated || 0]));
      const now = Date.now();
      const recent = (t) => { const age = (now - (upd.get(t) || 0)) / 864e5; return age < 1 ? 30 : age < 7 ? 15 : age < 30 ? 5 : 0; };
      const q = wq.q;
      items = rankTitles(q, [...upd.keys()], { recent }).map((t) => ({ label: t, insert: t }));
      const exact = items.some((t) => t.label.toLowerCase() === q.trim().toLowerCase());
      if (q.trim() && !exact) items.push({ label: `Create “${q.trim()}”`, insert: q.trim(), create: true });
    }
    if (!items.length) return close();
    sel = Math.min(sel, items.length - 1);
    box.replaceChildren(...items.map((it, i) => h("button", { type: "button", role: "option", "aria-selected": String(i === sel), class: (i === sel ? "on" : "") + (it.create ? " create" : ""), onmousedown: (e) => { e.preventDefault(); choose(it); } }, it.label)));
    box.hidden = false;
    const y = caretY(ta);
    box.style.top = Math.min(ta.offsetTop + y + 28, ta.offsetTop + ta.offsetHeight) + "px";
  };
  ta.addEventListener("input", update);
  ta.addEventListener("blur", () => setTimeout(close, 150));
  ta.addEventListener("keydown", (e) => {
    if (box.hidden || composing(e)) return;
    if (e.key === "ArrowDown") { e.preventDefault(); sel = (sel + 1) % items.length; update(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); sel = (sel - 1 + items.length) % items.length; update(); }
    else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); e.stopImmediatePropagation(); choose(items[sel]); }
    else if (e.key === "Escape") { e.stopPropagation(); close(); }
  }, true);
  return box;
}

/* ------------------------------------------------------------- the editor */
export function noteEditor(note, { onBack } = {}) {
  if (current) current.destroy();
  const tv = device.form === "tv";
  let mode = note.outline ? "outline" : prefs.get("mode", "edit"); // edit | split | read | outline
  // Sample notes open as a finished page until you change them (round 6).
  if (note.sample && !note.outline && (note.updated || 0) <= (note.created || 0)) mode = "read";
  if (tv || device.form === "watch") mode = "read";
  if (note.trashed) mode = "read";
  let focusMode = false, typewriter = prefs.get("typewriter", false);
  const root = h("div.editor", { dataset: { color: note.color || "" } });
  const offs = [];

  // Locked and not yet unlocked: show the lock screen.
  if (note.locked && !unlocked.has(note.id)) {
    const pass = h("input.input", { type: "password", placeholder: "Passcode", "aria-label": "Passcode", autocomplete: "current-password" });
    const tryUnlock = async () => { if (await unlockNote(note, pass.value)) { const e = noteEditor(note, { onBack }); root.replaceWith(e); } else { pass.select(); } };
    root.append(
      h("div.editor-top", onBack ? ibtn("back", "Back to list", onBack, "editor-back") : null, h("div.grow.ellipsis.locked-title", noteTitle(note))),
      h("div.lock-screen", h("span.lock-big", { html: ico("lock") }), h("h2", "This note is locked"),
        h("form.row", { onsubmit: (e) => { e.preventDefault(); tryUnlock(); } }, pass, h("button.btn.primary", { type: "submit" }, "Unlock")),
        h("p.small.muted", "Enter the passcode you chose when you locked it.")));
    setTimeout(() => pass.focus(), 50);
    current = { note, el: root, destroy() { current = null; } };
    return root;
  }

  let body = bodyOf(note) ?? "";
  const title = h("input.note-title", { value: note.title || "", placeholder: "Title", "aria-label": "Title", maxlength: "300", enterkeyhint: "next", readOnly: !!note.trashed, dir: "auto" });
  // dir=auto + CSS unicode-bidi: plaintext → each paragraph of Arabic / Hebrew runs right-to-left.
  const ta = h("textarea.note-body", { placeholder: "Start writing… Type / for blocks. Markdown works: **bold**, - [ ] task, [[link]], #tag", "aria-label": "Note text", dir: "auto", spellcheck: String(prefs.get("spellcheck", true)) });
  ta.value = body;
  const preview = h("div.md.preview", { "aria-label": "Preview" });
  const stats = h("div.editor-stats.small.muted", { "aria-live": "off" });
  const saved = h("span.saved.small.muted", "");
  const side = h("aside.editor-side");
  const wikiBox = wikiSuggest(ta, () => [...state.notes.values()].filter((n) => !n.trashed && n.id !== note.id));
  const goalBox = h("div.goal-bar", { hidden: true });
  const fbar = findBar(ta, { onReplace: (text, caret) => { ta.focus(); ta.setSelectionRange(0, ta.value.length); insertText(ta, text); ta.setSelectionRange(caret, caret); } });
  let ol = null; // outline view (made on first use)
  const olPane = h("div.outline-pane");
  const ensureOutline = () => {
    if (!ol) {
      ol = outliner({ note, getBody: () => body, setBody: (b) => { body = b; ta.value = b; changed(); updateStats(); }, renderInline: (t) => renderBlock(t, note), hydrateLinks: hydrateAtts });
      olPane.append(ol.el);
      hydrate(olPane, note, { readOnly: true });
    } else ol.reload();
  };

  /* ---- saving */
  let dirty = false;
  const save = debounce(async () => {
    if (!dirty) return;
    dirty = false;
    note.title = title.value;
    if (note.locked) await saveLockedBody(note, body);
    else { note.body = body; await saveNote(note); }
    saved.textContent = "Saved";
    sayer.saved();
    snapLater();
  }, 400);
  const sayer = savedAnnouncer();
  const snapLater = debounce(() => snapshot(note), 30000);
  const changed = () => { dirty = true; saved.textContent = "Editing…"; sayer.typing(); save(); };
  const flush = async () => { if (dirty) { save(); dirty = false; note.title = title.value; if (note.locked) await saveLockedBody(note, body); else { note.body = body; await saveNote(note); } } if (!note.locked) snapshot(note); };

  /* ---- preview + stats */
  let showImages = false; // "Load images" for this visit only
  const renderPreview = () => {
    if (mode === "edit") return;
    const r = renderNote(body, { readOnly: !!note.trashed, note, ...(showImages ? { remoteImages: true } : {}) });
    preview.innerHTML = r.html || '<p class="muted">Nothing here yet.</p>';
    if (preview.querySelector(".rimg")) preview.prepend(remoteImagesBar(note, {
      onceAll: () => { showImages = true; renderPreview(); },
      always: async () => { note.mark = markFor(note.id); showImages = true; renderPreview(); await saveNote(note, { touch: false, quiet: true }); },
    }));
    hydratePreview();
    study.afterRender();
  };
  let hydrated = false;
  const hydratePreview = () => {
    if (!hydrated) {
      hydrated = true;
      hydrate(preview, note, { readOnly: !!note.trashed, onToggle: (ln, checked) => { body = toggleTask(body, ln, checked); ta.value = body; changed(); updateStats(); setTimeout(renderPreview, 120); },
        onImage: (att, e) => menu(e, [
          { label: "Annotate (draw on a copy)", icon: "brush", onclick: async () => {
            const id = await annotateAttachment(att);
            if (!id) return;
            body = body.replace("(att:" + att + ")", "(att:" + id + ")");
            ta.value = body; changed(); renderPreview();
            toast("Annotated copy saved in the note. The original image is kept in older versions.");
          } },
          // Round 7: only raster images open in their own tab; an SVG opened as a page could run scripts as FreeNotes
          { label: "Open full size", icon: "image", onclick: async () => {
            const f = await fileURL(att);
            if (!f) return;
            if (opensDirectly(f.type)) { window.open(f.url, "_blank", "noopener"); return; }
            dialog({ title: f.name || "Image", wide: true, body: h("div.att-full", h("img", { src: f.url, alt: f.name || "Image" })), actions: [{ label: "Close", value: null, primary: true }] });
          } },
          ocrAvailable() ? { label: "Copy text from image (on this device)", icon: "copy", onclick: async () => {
            try {
              const rec = await getFile(att);
              const text = rec ? await ocrImage(rec.blob) : "";
              if (!text) { toast("No text found in that image."); return; }
              const i = body.indexOf("(att:" + att + ")");
              const nl = i < 0 ? -1 : body.indexOf("\n", i);
              const end = nl < 0 ? body.length : nl;
              body = body.slice(0, end) + "\n\n> " + text.split("\n").join("\n> ") + "\n" + body.slice(end);
              ta.value = body; changed(); renderPreview();
              toast("Text added under the image.");
            } catch (err) { toast("Couldn't read text: " + err.message); }
          } } : null,
        ].filter(Boolean)) });
      sortableTables(preview);
      if (!note.trashed) blockHandles(preview, (from, to, starts) => { body = moveBlockLines(body, from, to, starts); ta.value = body; changed(); renderPreview(); });
      preview.addEventListener("dblclick", (e) => {
        if (note.trashed || e.target.closest("a, input, button, audio, .rimg, .rimg-bar")) return;
        const b = e.target.closest("[data-ln]");
        setMode("edit");
        if (b) gotoLine(ta, +b.dataset.ln);
      });
    } else hydrateAtts(preview);
  };
  let lastWords = null; // round 7: daily writing goal counts the words added here
  const updateStats = () => {
    const words = countWords(body);
    const chars = body.length;
    const ts = taskStats(body);
    const today = todayYmd();
    if (lastWords != null && words > lastWords && !note.trashed) prefs.set("wordsDay", addDailyWords(prefs.get("wordsDay", null), today, words - lastWords));
    lastWords = words;
    const daily = dailyProgress(prefs.get("wordsDay", null), today, +prefs.get("dailyWords", 0) || 0);
    stats.textContent = `${plural(words, "word")} · ${plural(chars, "character")} · ${readingMinutes(words)} min read` + (ts.total ? ` · ${ts.done}/${ts.total} done` : "") +
      (daily ? ` · today ${daily.n}/${daily.goal} words${daily.done ? " ✓" : ""}` : "");
    const g = goalProgress(words, note.goal);
    goalBox.hidden = !g;
    if (g) goalBox.replaceChildren(h("div.meter", { role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(g.pct), "aria-label": "Word goal" }, h("i", { style: { width: g.pct + "%" }, class: g.done ? "done" : "" })),
      h("span.small.muted", g.done ? `Goal reached: ${note.goal} words 🎉` : `${g.left} words to your goal of ${note.goal}`));
    fbar.refresh();
  };
  const renderPreviewSoon = debounce(renderPreview, 160);
  // Word counts over a 50k-word note cost several ms: count after a pause instead of on every key.
  const updateStatsSoon = debounce(updateStats, 400);
  const statsOnInput = () => (body.length > 20000 ? updateStatsSoon() : updateStats());
  const updateSide = () => {
    const bl = backlinks(note);
    const hs = headings(body);
    side.replaceChildren(
      h("details.side-sec", { open: prefs.get("side.bl", true), ontoggle: (e) => prefs.set("side.bl", e.target.open) },
        h("summary", `Backlinks (${bl.length})`),
        bl.length ? h("div.side-list.bl-list", bl.map((n) => {
          // Round 6: the line that links here, under each backlink
          const ctx = n.locked ? [] : backlinkContexts(n.body, noteTitle(note), { max: 2, width: 140 });
          return h("a.bl-item", { href: "#/note/" + n.id }, h("span", { html: ico("link") }), h("span.bl-text", h("span.ellipsis.bl-title", noteTitle(n)), ...ctx.map((c) => h("span.bl-ctx.small.muted", c.text))));
        })) : h("p.small.muted", "No notes link here yet. Link to this note from another with [[" + noteTitle(note) + "]].")),
      hs.length ? h("details.side-sec", { open: prefs.get("side.outline", true), ontoggle: (e) => prefs.set("side.outline", e.target.open) },
        h("summary", "Outline"),
        h("div.side-list.outline", hs.map((x) => h("button", { type: "button", style: { paddingLeft: 6 + (x.level - 1) * 12 + "px" }, onclick: () => {
          if (mode === "edit") gotoLine(ta, x.ln);
          else { const el = preview.querySelector(`[data-ln="${x.ln}"]`); el && el.scrollIntoView({ behavior: "smooth", block: "start" }); }
        } }, x.text)))) : null,
      note.links && note.links.length ? h("details.side-sec", { open: false }, h("summary", `Links (${note.links.length})`),
        h("div.side-list", note.links.map((t) => { const n = findNoteByTitle(t); return h("a", { href: n ? "#/note/" + n.id : "#", class: n ? "" : "missing", onclick: (e) => { e.preventDefault(); openWiki(t); } }, h("span", { html: ico("link") }), h("span.ellipsis", t + (n ? "" : " (new)"))); }))) : null,
      note.trashed ? null : localGraph(note),
      note.trashed || note.locked ? null : mentionsPanel(note, (t) => { const nb = linkFirstMention(body, t); if (nb !== body) { body = nb; ta.value = nb; changed(); renderPreview(); updateSide(); toast(`Linked to “${t}”.`); } }),
      writingPanel(body, note.goal),
    );
  };
  const updateSideSoon = debounce(updateSide, 1500);

  /* ---- input handling */
  // Grow the textarea to its content. Collapsing it to "auto" first made the
  // scroll pane jump (and the caret leave the screen) in long notes, so the
  // pane's scroll position is kept, and we only shrink when text was removed.
  let lastLen = -1;
  const autoGrow = () => {
    const pane = ta.closest(".editor-scroll");
    const top = pane ? pane.scrollTop : 0;
    const shrinking = ta.value.length < lastLen;
    lastLen = ta.value.length;
    if (shrinking || !ta.style.height) ta.style.height = "auto";
    const want = Math.max(ta.scrollHeight, 240);
    if (ta.style.height !== want + "px") ta.style.height = want + "px";
    if (pane && pane.scrollTop !== top) pane.scrollTop = top;
  };
  const scrollTypewriter = () => {
    if (!typewriter || mode === "read") return;
    const pane = root.querySelector(".editor-scroll");
    const y = ta.offsetTop + caretY(ta);
    pane.scrollTo({ top: y - pane.clientHeight / 2 + 12, behavior: "auto" });
  };
  ta.addEventListener("input", () => { body = ta.value; changed(); statsOnInput(); autoGrow(); renderPreviewSoon(); scrollTypewriter(); updateSideSoon(); });
  ta.addEventListener("click", scrollTypewriter);
  ta.addEventListener("keyup", (e) => { if (/Arrow|Page|Home|End/.test(e.key)) scrollTypewriter(); });
  title.addEventListener("input", () => { changed(); });
  // Enter (or ↓ at the end) in the title moves the caret to the start of the body.
  // Shift+Enter, a multi-line paste / drop and an IME or keyboard that sends a
  // line break as input split there: first line title, the rest leads the body
  // (an <input> would drop the newlines and run it all into the title).
  const toBody = (caret = 0) => {
    if (mode === "read") setMode("edit");
    if (mode === "outline" && ol) { ol.focusFirst(); return; }
    ta.focus(); ta.setSelectionRange(caret, caret);
  };
  const splitTitle = (text) => {
    if (title.readOnly) return false;
    const r = splitTitleInput(title.value, title.selectionStart, title.selectionEnd, text, mode === "outline" ? body : ta.value);
    if (!r) return false;
    if (mode === "outline" && r.body !== body) setMode("edit");
    title.value = r.title; changed();
    if (r.body !== ta.value) { ta.value = r.body; body = r.body; changed(); updateStats(); autoGrow(); renderPreviewSoon(); }
    toBody(r.caret);
    return true;
  };
  title.addEventListener("keydown", (e) => {
    if (composing(e)) return;
    if (e.key === "Enter" && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); if (!e.repeat) splitTitle("\n"); return; }
    if (e.key === "Enter" || (e.key === "ArrowDown" && title.selectionStart === title.value.length)) { e.preventDefault(); toBody(0); }
  });
  title.addEventListener("beforeinput", (e) => {
    const it = e.inputType || "";
    if (it === "insertLineBreak" || it === "insertParagraph") { e.preventDefault(); toBody(0); return; }
    if (!/^insert/.test(it)) return;
    const text = e.data != null ? e.data : e.dataTransfer ? e.dataTransfer.getData("text/plain") : "";
    if (/[\r\n]/.test(text) && splitTitle(text)) e.preventDefault();
  });
  title.addEventListener("paste", (e) => {
    const text = e.clipboardData ? e.clipboardData.getData("text/plain") : "";
    if (/[\r\n]/.test(text) && splitTitle(text)) e.preventDefault();
  });
  title.addEventListener("drop", (e) => {
    const text = e.dataTransfer ? e.dataTransfer.getData("text/plain") : "";
    if (/[\r\n]/.test(text) && splitTitle(text)) e.preventDefault();
  });

  const actions = {
    bold: () => wrap(ta, "**"), italic: () => wrap(ta, "*"), strike: () => wrap(ta, "~~"), mark: () => wrap(ta, "=="), code: () => {
      const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
      if (sel.includes("\n")) wrap(ta, "```\n", "\n```", "code"); else wrap(ta, "`");
    },
    h1: () => prefixLines(ta, "h1"), h2: () => prefixLines(ta, "h2"), h3: () => prefixLines(ta, "h3"),
    ul: () => prefixLines(ta, "ul"), ol: () => prefixLines(ta, "ol"), task: () => prefixLines(ta, "task"), quote: () => prefixLines(ta, "quote"),
    link: async () => {
      const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
      if (/^https?:\/\//.test(sel)) { wrap(ta, "[", `](${sel})`, "link"); return; }
      const s = ta.selectionStart, e = ta.selectionEnd;
      const url = await promptDialog("Insert link", { label: "Web address", placeholder: "https://", okLabel: "Insert" });
      if (!url) return;
      ta.setSelectionRange(s, e);
      insertText(ta, `[${sel || url.replace(/^https?:\/\//, "")}](${url.includes(":") ? url : "https://" + url})`);
    },
    wiki: () => { wrap(ta, "[[", "]]", ""); ta.dispatchEvent(new Event("input")); },
    table: () => insertText(ta, (ta.selectionStart && ta.value[ta.selectionStart - 1] !== "\n" ? "\n\n" : "") + "| Column | Column |\n|---|---|\n|  |  |\n"),
    hr: () => insertText(ta, (ta.selectionStart && ta.value[ta.selectionStart - 1] !== "\n" ? "\n" : "") + "\n---\n\n"),
    image: async () => {
      const files = await pickFiles({ accept: "image/*", multiple: true });
      for (const f of files) await attach(f);
    },
    sketch: async () => {
      const s = ta.selectionStart, e = ta.selectionEnd;
      const blob = await openSketch();
      if (!blob) return;
      const id = await putFile(blob, "sketch.png");
      ta.setSelectionRange(s, e);
      insertText(ta, `\n![Sketch](att:${id})\n`);
    },
    voice: async () => {
      const s = ta.selectionStart, e = ta.selectionEnd;
      const recognizer = canDictate() && prefs.get("voiceTranscribe", true) ? await prepareRecognizer({ quiet: true }) : null;
      const r = await recordVoice({ recognizer });
      if (!r) return;
      const id = await putFile(r.blob, "voice-memo");
      ta.setSelectionRange(s, e);
      insertText(ta, `\n![Voice memo ${fmt.time(r.seconds)}](att:${id})\n` + (r.transcript ? `\n> [!quote]- Transcript\n> ${r.transcript}\n` : ""));
    },
    indent: () => indent(ta, false), outdent: () => indent(ta, true),
    dictate: () => dictate((t) => { if (mode === "read" || mode === "outline") setMode("edit"); insertText(ta, t); }, { onState: (on) => { root.classList.toggle("dictating", on); } }),
    find: () => { if (mode === "read" || mode === "outline") setMode("edit"); fbar.open(false); },
    replace: () => { if (mode === "read" || mode === "outline") setMode("edit"); fbar.open(true); },
    // Round 6: grid editor for the table under the caret (or a new one)
    table: async () => {
      if (mode === "read" || mode === "outline") setMode("edit");
      const pos = ta.selectionStart;
      const found = findTableAt(ta.value, pos);
      const { tableEditor } = await import("./tableedit.js");
      const md = await tableEditor(found ? found.table : null, found ? { row: found.row, col: found.col } : { isNew: true });
      if (md == null) return;
      ta.focus();
      if (found) { ta.setSelectionRange(found.start, found.end); insertText(ta, md); return; }
      const before = ta.value.slice(0, pos);
      const pre = !before ? "" : before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
      ta.setSelectionRange(pos, pos);
      insertText(ta, pre + md + "\n");
    },
    // Round 6: footnote — "[^n]" at the caret, its definition at the end of the note
    footnote: () => {
      if (mode === "read" || mode === "outline") setMode("edit");
      const nums = [...ta.value.matchAll(/\[\^(\d+)\]/g)].map((m) => +m[1]);
      const n = (nums.length ? Math.max(...nums) : 0) + 1;
      const pos = ta.selectionEnd;
      ta.focus(); ta.setSelectionRange(pos, pos);
      insertText(ta, `[^${n}]`);
      const end = ta.value.length;
      const tail = ta.value.endsWith("\n\n") ? "" : ta.value.endsWith("\n") ? "\n" : "\n\n";
      ta.setSelectionRange(end, end);
      insertText(ta, `${tail}[^${n}]: `);
      toast(`Footnote ${n} added — type its text at the end of the note.`, { ms: 2500 });
    },
    toc: () => {
      if (mode === "read" || mode === "outline") setMode("edit");
      if (/^ {0,3}\[{1,2}_?toc_?\]{1,2}\s*$/im.test(ta.value)) { toast("This note already has a table of contents."); return; }
      // after a leading title heading, else at the top
      const m = /^ {0,3}# .*\n/.exec(ta.value);
      const at = m ? m[0].length : 0;
      ta.focus(); ta.setSelectionRange(at, at);
      insertText(ta, (at ? "\n" : "") + "[TOC]\n\n");
      toast("Added a table of contents. It lists the headings in Read view.", { ms: 2500 });
    },
    template: async () => {
      const { pickTemplate, fillAsync } = await import("./templates.js");
      const s = ta.selectionStart, e = ta.selectionEnd;
      const t = await pickTemplate();
      if (!t) return;
      const x = await fillAsync(t);
      if (!x) return;
      ta.setSelectionRange(s, e);
      insertText(ta, x.body.replace(/\u0000/g, ""));
    },
  };
  async function attach(file) {
    if (!file.type.startsWith("image/") && !file.type.startsWith("audio/")) { toast("Only images and audio can be attached."); return; }
    if (file.size > 25 * 1024 * 1024) { toast("That file is over 25 MB."); return; }
    const id = await putFile(file, file.name || "image");
    const name = (file.name || "image").replace(/\.[^.]+$/, "").replace(/[[\]]/g, "");
    insertText(ta, `![${name}](att:${id})`);
  }
  // Ctrl+Shift+V (or Cmd+Shift+V) always pastes plain text.
  let plainPaste = false;
  ta.addEventListener("keydown", (e) => { plainPaste = (e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "v"; }, true);
  ta.addEventListener("paste", (e) => {
    const cd = e.clipboardData;
    const files = [...(cd?.files || [])].filter((f) => f.type.startsWith("image/"));
    if (files.length) { e.preventDefault(); (async () => { for (const f of files) await attach(f); })(); return; }
    // Rich text from a web page / word processor → Markdown (links, lists, headings…)
    const html = cd && cd.getData("text/html"), plain = (cd && cd.getData("text/plain")) || "";
    const inCode = ((ta.value.slice(0, ta.selectionStart).match(/^ {0,3}(```|~~~)/gm) || []).length % 2) === 1;
    // Round 6: cells copied from a spreadsheet become a Markdown table
    if (!plainPaste && !inCode) { const tbl = tsvToTable(plain); if (tbl) { e.preventDefault(); const b = ta.value.slice(0, ta.selectionStart); insertText(ta, (b && !b.endsWith("\n") ? "\n\n" : "") + tbl + "\n"); toast("Pasted as a table. Ctrl+Shift+V pastes plain text.", { ms: 2500 }); return; } }
    if (plainPaste || inCode || !pasteWantsMarkdown(html, plain)) { plainPaste = false; return; }
    try {
      const doc = new DOMParser().parseFromString(html, "text/html");
      const md = htmlToMarkdown(doc.body, location.href).trim();
      if (!md) return;
      e.preventDefault();
      insertText(ta, md);
    } catch { /* let the browser paste plain text */ }
  });
  ta.addEventListener("dragover", (e) => { if ([...e.dataTransfer.items].some((i) => i.kind === "file")) { e.preventDefault(); ta.classList.add("drop"); } });
  ta.addEventListener("dragleave", () => ta.classList.remove("drop"));
  ta.addEventListener("drop", async (e) => {
    ta.classList.remove("drop");
    const files = [...e.dataTransfer.files];
    if (!files.length) return;
    e.preventDefault();
    for (const f of files) {
      if (/\.(md|markdown|txt)$/i.test(f.name) || f.type === "text/plain" || f.type === "text/markdown") insertText(ta, await f.text());
      else await attach(f);
    }
  });
  ta.addEventListener("keydown", (e) => {
    if (composing(e)) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && !e.shiftKey && !e.altKey && k === "b") { e.preventDefault(); actions.bold(); }
    else if (mod && !e.shiftKey && !e.altKey && k === "i") { e.preventDefault(); actions.italic(); }
    else if (mod && e.shiftKey && k === "x") { e.preventDefault(); actions.strike(); }
    else if (mod && e.shiftKey && k === "h") { e.preventDefault(); actions.mark(); }
    else if (mod && !e.shiftKey && k === "k") { e.preventDefault(); actions.link(); }
    else if (mod && k === "e" && !e.shiftKey) { e.preventDefault(); actions.code(); }
    else if (mod && e.shiftKey && (k === "8" || k === "*")) { e.preventDefault(); actions.ul(); }
    else if (mod && e.shiftKey && (k === "7" || k === "&")) { e.preventDefault(); actions.ol(); }
    else if (mod && e.shiftKey && (k === "9" || k === "(")) { e.preventDefault(); actions.task(); }
    else if (mod && e.altKey && /^[123]$/.test(e.key)) { e.preventDefault(); actions["h" + e.key](); }
    else if (mod && k === "enter") { e.preventDefault(); toggleTaskAtCursor(ta); }
    else if (mod && k === "s") { e.preventDefault(); flush().then(() => snapshot(note, true)).then(() => toast("Saved a version.", { ms: 1400 })); }
    else if (mod && k === "p" && e.shiftKey) { e.preventDefault(); setMode(mode === "read" ? "edit" : "read"); }
    else if (mod && !e.shiftKey && !e.altKey && k === "f") { e.preventDefault(); fbar.open(false); }
    else if (mod && !e.shiftKey && k === "h") { e.preventDefault(); fbar.open(true); }
    else if (e.altKey && !mod && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); moveLines(ta, e.key === "ArrowUp" ? -1 : 1); }
    else if (e.key === "Enter" && !mod && !e.shiftKey && !e.altKey) { if (continueList(ta)) e.preventDefault(); }
    else if (e.key === "Tab" && !mod && !e.altKey) {
      const line = ta.value.slice(ta.value.lastIndexOf("\n", ta.selectionStart - 1) + 1, ta.selectionStart);
      const multi = ta.value.slice(ta.selectionStart, ta.selectionEnd).includes("\n");
      if (multi || /^\s*([-*+]|\d+[.)])\s/.test(line)) { e.preventDefault(); indent(ta, e.shiftKey); }
    }
    else if (e.key === "Escape") { if (focusMode) { e.preventDefault(); setFocus(false); } else ta.blur(); }
  });

  const slashBox = slashMenu(ta, { run: (a) => actions[a] && actions[a](), insert: (t) => insertText(ta, t), caretY: () => caretY(ta) });

  /* ---- toolbar */
  const tb = (icon, label, act) => h("button.tb", { type: "button", title: label, "aria-label": label, html: ico(icon), onmousedown: (e) => e.preventDefault(), onclick: () => { if (mode === "read") setMode("edit"); actions[act](); } });
  const toolbar = h("div.toolbar", { role: "toolbar", "aria-label": "Formatting" },
    tb("heading", "Heading (Ctrl+Alt+1/2/3)", "h2"), tb("bold", "Bold (Ctrl+B)", "bold"), tb("italic", "Italic (Ctrl+I)", "italic"), tb("strike", "Strikethrough (Ctrl+Shift+X)", "strike"),
    h("span.tb-sep"),
    tb("checkbox", "Checklist (Ctrl+Shift+9)", "task"), tb("bullets", "Bulleted list (Ctrl+Shift+8)", "ul"), tb("numbers", "Numbered list (Ctrl+Shift+7)", "ol"), tb("quote", "Quote", "quote"),
    h("span.tb-sep"),
    tb("link", "Link (Ctrl+K)", "link"), tb("graph", "Link to a note [[…]]", "wiki"), tb("code", "Code (Ctrl+E)", "code"), tb("table", "Table", "table"), tb("hr", "Divider", "hr"),
    h("span.tb-sep"),
    tb("image", "Image (or paste / drop one)", "image"), tb("brush", "Sketch", "sketch"), canRecord() ? tb("mic", "Voice memo", "voice") : null,
    canDictate() ? tb("dictate", "Dictate (speech to text)", "dictate") : null,
    h("span.tb-sep"),
    tb("findreplace", "Find & replace (Ctrl+F / Ctrl+H)", "replace"),
    h("span.tb-hint.small.muted", "Type / for blocks"));
  // One Tab stop for the whole toolbar; ←/→/Home/End move between buttons (ARIA toolbar pattern).
  const tbButtons = () => [...toolbar.querySelectorAll("button.tb")];
  tbButtons().forEach((b, i) => { b.tabIndex = i ? -1 : 0; });
  toolbar.addEventListener("keydown", (e) => {
    const list = tbButtons(), i = list.indexOf(document.activeElement);
    if (i < 0) return;
    const j = e.key === "ArrowRight" ? (i + 1) % list.length : e.key === "ArrowLeft" ? (i - 1 + list.length) % list.length : e.key === "Home" ? 0 : e.key === "End" ? list.length - 1 : -1;
    if (j < 0) return;
    e.preventDefault(); e.stopPropagation();
    list[i].tabIndex = -1; list[j].tabIndex = 0; list[j].focus();
  });

  /* ---- study tools: Listen, flashcards, Hide answers (study.js) */
  const study = studyBar({ note, getBody: () => (mode === "outline" && ol ? (ol.flush(), body) : body), preview, getMode: () => mode, setMode: (m) => setMode(m, true), rerender: () => renderPreview() });

  /* ---- mode switch */
  const modeBtns = h("div.seg", { role: "group", "aria-label": "View" },
    ...[["edit", "edit", "Edit"], ["split", "split", "Split: edit + preview"], ["read", "eye", "Read (Ctrl+Shift+P)"], ["outline", "outline", "Outline: bullets you can fold, move and reference"]].map(([m, i, l]) =>
      h("button", { type: "button", title: l, "aria-label": l, "aria-pressed": String(mode === m), dataset: { m }, html: ico(i), onclick: () => setMode(m) })));
  function setMode(m, temp) { // temp: a switch made for Listen / Hide answers, not remembered as the default view
    const was = mode;
    if (was === "outline" && ol) ol.flush();
    mode = m;
    if (!tv && !note.trashed && m !== "outline" && !temp) prefs.set("mode", m);
    // Outline mode is remembered per note.
    if (!note.trashed && !!note.outline !== (m === "outline") && (m === "outline" || was === "outline")) { note.outline = m === "outline"; saveNote(note, { touch: false, quiet: true }); }
    root.dataset.mode = m;
    study.setMode(m);
    modeBtns.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.m === m)));
    if (m === "outline") { stopDictation(); fbar.hidden = true; ensureOutline(); }
    else if (was === "outline") ta.value = body;
    if (m !== "edit" && m !== "outline") renderPreview();
    if (m !== "read" && m !== "outline") requestAnimationFrame(autoGrow);
  }
  function setFocus(on) {
    focusMode = on;
    document.documentElement.classList.toggle("focus-mode", on);
    keepAwake(on, "focus-mode");
    if (on) { if (mode === "read") setMode("edit"); ta.focus(); toast("Focus mode — Esc to leave", { ms: 1600 }); }
  }

  /* ---- top bar */
  const pinBtn = ibtn("pin", note.pinned ? "Unpin" : "Pin", async () => { note.pinned = !note.pinned; await saveNote(note, { touch: false }); pinBtn.classList.toggle("on", note.pinned); pinBtn.title = note.pinned ? "Unpin" : "Pin"; }, note.pinned ? "on" : "");
  const colorBtn = ibtn("palette", "Colour", (e) => {
    const pop = popover(e, colorDots(note.color || "", async (c) => { note.color = c; root.dataset.color = c; await saveNote(note, { touch: false }); pop.close(); }));
  });
  const lockBtn = ibtn(note.locked ? "lock" : "unlock", note.locked ? "Locked — click to lock now / remove lock" : "Lock with passcode", (e) => {
    if (!note.locked) { flush().then(() => setLock(note)).then((ok) => { if (ok) { const ed = noteEditor(note, { onBack }); root.replaceWith(ed); } }); return; }
    menu(e, [
      { label: "Lock now", icon: "lock", onclick: () => { flush().then(() => { unlocked.delete(note.id); const ed = noteEditor(note, { onBack }); root.replaceWith(ed); }); } },
      { label: "Change passcode…", icon: "lock", onclick: () => flush().then(() => changePasscode(note)) },
      { label: "Remove lock", icon: "unlock", onclick: () => flush().then(() => removeLock(note)).then((ok) => { if (ok) { const ed = noteEditor(note, { onBack }); root.replaceWith(ed); } }) },
    ]);
  }, note.locked ? "on" : "");
  const more = ibtn("more", "More", (e) => menu(e, [
    { label: "Move to folder…", icon: "folder", onclick: () => moveToFolder(note) },
    { label: "Tags…", icon: "tag", onclick: () => editTags(note) },
    { label: "Version history", icon: "history", onclick: () => flush().then(() => historyDialog(note, (b, t) => {
      if (mode === "read" || mode === "outline") setMode("edit");
      // replace through the undo stack, so Ctrl+Z brings the text back
      ta.focus(); ta.setSelectionRange(0, ta.value.length); insertText(ta, b); ta.setSelectionRange(0, 0);
      body = ta.value; title.value = t || ""; changed(); updateStats(); renderPreview(); autoGrow();
    })) },
    "-",
    { label: focusMode ? "Leave focus mode" : "Focus mode", icon: "focus", onclick: () => setFocus(!focusMode) },
    { label: (typewriter ? "✓ " : "") + "Typewriter scrolling", icon: "edit", onclick: () => { typewriter = !typewriter; prefs.set("typewriter", typewriter); toast(typewriter ? "Typewriter scrolling on" : "Typewriter scrolling off", { ms: 1200 }); scrollTypewriter(); } },
    { label: (prefs.get("spellcheck", true) ? "✓ " : "") + "Spellcheck", icon: "check", onclick: () => { const v = !prefs.get("spellcheck", true); prefs.set("spellcheck", v); ta.spellcheck = v; ta.blur(); ta.focus(); toast(v ? "Spellcheck on" : "Spellcheck off", { ms: 1200 }); } },
    { label: "Find & replace", icon: "findreplace", onclick: () => actions.replace() },
    { label: "Table editor", icon: "table", onclick: () => actions.table() },
    { label: "Insert table of contents", icon: "outline", onclick: () => actions.toc() },
    { label: note.goal ? `Word goal (${note.goal})…` : "Set a word goal…", icon: "target", onclick: async () => {
      const v = await promptDialog("Word goal for this note", { label: "Words (0 to remove)", value: String(note.goal || 500), type: "number", okLabel: "Set goal" });
      if (v == null) return;
      note.goal = Math.max(0, Math.round(+v || 0)) || null;
      await saveNote(note, { touch: false });
      updateStats(); updateSide();
    } },
    { label: mode === "outline" ? "Leave outline mode" : "Outline mode", icon: "outline", onclick: () => setMode(mode === "outline" ? prefs.get("mode", "edit") : "outline") },
    "-",
    { label: "Share…", icon: "share", onclick: () => flush().then(() => shareNote(note)) },
    // FreeMessenger: notes stay on this device, so the user picks what text goes (sendNoteDialog). Not offered with the app lock on.
    canSend() ? { label: sendLabel() + "…", icon: "chat", onclick: () => {
      // Round 7: the text would travel in a link and stay in the browser history
      if (note.locked) { toast("A locked note's text isn't sent as a link. Use Share or Copy as Markdown instead."); return; }
      flush().then(() => sendNoteDialog(note));
    } } : null,
    { label: "Copy as Markdown", icon: "copy", onclick: () => navigator.clipboard.writeText(noteToMarkdown(note, { frontMatter: false })).then(() => toast("Copied."), () => toast("Couldn't copy.")) },
    { label: "Download .md", icon: "download", onclick: () => flush().then(() => exportNoteMd(note)) },
    { label: "Download .txt", icon: "download", onclick: () => flush().then(() => exportNoteTxt(note)) },
    { label: "Download web page (.html)", icon: "download", onclick: () => flush().then(() => exportHtml(note, body, false)) },
    { label: "Download for Word (.doc)", icon: "download", onclick: () => flush().then(() => exportHtml(note, body, true)) },
    { label: "Print / save as PDF", icon: "print", onclick: () => flush().then(() => printNote(note)) },
    "-",
    { label: "Save as template", icon: "template", onclick: async () => { await flush(); const name = await promptDialog("Template name", { value: noteTitle(note) }); if (name) saveAsTemplate({ ...note, body }, name); } },
    { label: "Duplicate", icon: "copy", onclick: async () => { await flush(); if (note.locked) { toast("Remove the lock to duplicate this note."); return; } const n = newNote({ ...note, id: uid(), title: noteTitle(note) + " (copy)", body, pinned: false, daily: null, created: Date.now(), mark: isMine(note) ? undefined : null }); await saveNote(n); go("#/note/" + n.id); } },
    { label: note.archived ? "Unarchive" : "Archive", icon: "archive", onclick: async () => { note.archived = !note.archived; await saveNote(note, { touch: false }); toast(note.archived ? "Archived." : "Back in your notes."); } },
    { label: "Move to trash", icon: "delete", danger: true, onclick: async () => { await flush(); await trashNote(note); toast("Moved to trash. Restore it within 30 days.", { action: "Undo", onAction: async () => { note.trashed = null; await saveNote(note, { touch: false }); go("#/note/" + note.id); } }); onBack ? onBack(true) : go("#/notes"); } },
  ]));
  // One palette entry, always for the editor that's open (another editor replaces it; `when` hides a closed one).
  registerCommand({ id: "notes:send-note", label: () => sendLabel("this note ") + "…", icon: "chat", keywords: ["messenger", "message", "chat", "share", "card"],
    when: () => root.isConnected && canSend() && !note.locked, run: () => flush().then(() => sendNoteDialog(note)) });
  const folderChip = h("button.chip.small.folder-chip", { type: "button", onclick: () => moveToFolder(note), title: "Folder" }, h("span", { html: ico("folder"), style: "display:contents" }), note.folder || "No folder");
  // Our own saves (every pause while typing) only refresh the side panel after
  // a quiet moment: rebuilding backlinks + mentions over 5k notes each time was the
  // main typing lag in big collections.
  const offN = on("notes", (n) => { if (n === note) folderChip.lastChild.textContent = note.folder || "No folder"; updateSideSoon(); });
  offs.push(offN);
  // The same note changed in another tab (store.js updates `note` in place).
  offs.push(on("remote", (r) => {
    if (r.kind === "all") { if (!state.notes.has(note.id)) toast("This note was removed in another tab."); return; }
    if (r.kind !== "note" || r.id !== note.id) return;
    if (r.deleted) { toast("This note was deleted in another tab. Keep typing to save your copy here.", { id: "fn-remote" }); dirty = true; return; }
    const theirs = bodyOf(note);
    if (theirs == null) return; // locked there and not unlocked here
    if (theirs === body && (note.title || "") === title.value) return;
    if (dirty) {
      // Both changed: keep ours (saved next), keep theirs as a version.
      snapshot({ ...note, body: theirs }, true);
      toast("This note was also edited in another tab. Your text is kept; theirs is in Version history.", { id: "fn-remote", ms: 9000 });
      return;
    }
    const s0 = ta.selectionStart, e0 = ta.selectionEnd, had = document.activeElement === ta;
    body = theirs; ta.value = theirs; lastWords = null; // another tab's words aren't counted twice
    if (document.activeElement !== title) title.value = note.title || "";
    if (had) ta.setSelectionRange(Math.min(s0, theirs.length), Math.min(e0, theirs.length));
    if (ol && mode === "outline") ol.reload();
    updateStats(); renderPreview(); autoGrow();
    saved.textContent = "Updated from another tab";
    announce("This note was updated from another tab.");
  }));

  // Round 7: "Lock all", the app lock, re-locking after being away or another
  // tab locking: save what was typed, then swap the open text for the lock screen.
  if (note.locked) {
    offs.push(beforeLockAll(() => { if (ol) ol.flush(); return flush(); }));
    offs.push(on("locked-all", () => {
      if (unlocked.has(note.id) || !root.isConnected) return;
      dirty = false; body = ""; ta.value = ""; preview.replaceChildren();
      root.replaceWith(noteEditor(note, { onBack }));
    }));
  }

  const top = h("div.editor-top",
    onBack ? ibtn("back", "Back to list", () => { flush(); onBack(); }, "editor-back") : null,
    h("div.grow"),
    note.trashed ? null : modeBtns,
    note.trashed ? null : pinBtn, note.trashed ? null : colorBtn, note.trashed ? null : lockBtn, note.trashed ? null : more,
    ibtn("focus", "Focus mode", () => setFocus(!focusMode), "focus-exit"));
  const trashBar = note.trashed ? h("div.trash-bar", h("span.grow", "This note is in the trash."),
    btn("history", "Restore", async () => { note.trashed = null; await saveNote(note, { touch: false }); const ed = noteEditor(note, { onBack }); root.replaceWith(ed); }, "sm primary")) : null;

  root.append(top, trashBar,
    note.trashed ? null : toolbar,
    h("div.editor-scroll",
      h("div.editor-grid",
        h("div.editor-main",
          title,
          h("div.editor-meta.row.wrap", folderChip, note.daily ? h("span.badge", "Journal · " + note.daily) : null, h("span.small.muted", "Edited " + fmt.ago(note.updated))),
          note.coll ? lazyRowProps(note) : null,
          fbar,
          study.el,
          h("div.editor-panes", h("div.source", ta, wikiBox, slashBox), preview),
          olPane,
          goalBox,
          h("div.editor-foot.row", stats, h("span.grow"), saved)),
        side)));
  root.dataset.mode = mode;
  updateStats();
  // Side panel (backlinks, mentions, local graph) scans every note: build it after the
  // note itself has painted so opening stays quick with thousands of notes.
  let sideTimer = requestAnimationFrame(() => { sideTimer = setTimeout(() => { sideTimer = 0; if (current && current.el === root) updateSide(); }, 0); });
  setMode(mode);
  requestAnimationFrame(autoGrow);
  const onResize = () => autoGrow();
  addEventListener("resize", onResize);
  const onHide = () => { if (document.visibilityState === "hidden") flush(); };
  document.addEventListener("visibilitychange", onHide);

  current = {
    note, el: root, flush, focus: () => (note.title || body ? ta : title).focus(),
    focusBody(pos) { if (mode === "read") setMode("edit"); ta.focus(); if (pos != null) ta.setSelectionRange(pos, pos); },
    study, setMode, getMode: () => mode, toggleFocus: () => setFocus(!focusMode), actions, insert: (t) => { if (mode === "read" || mode === "outline") setMode("edit"); insertText(ta, t); },
    destroy() {
      if (sideTimer) { cancelAnimationFrame(sideTimer); clearTimeout(sideTimer); }
      sayer.stop();
      study.destroy();
      if (ol) ol.flush();
      stopDictation();
      flush();
      if (focusMode) setFocus(false);
      removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onHide);
      offs.forEach((f) => f());
      current = null;
    },
  };
  return root;
}

/* ------------------------------------------------------------ dialogs */
export async function moveToFolder(note) {
  const folders = allFolders();
  const sel = h("select.input", { "aria-label": "Folder" }, h("option", { value: "" }, "No folder"), folders.map((f) => h("option", { value: f, selected: f === note.folder }, f)), h("option", { value: "\u0000new" }, "New folder…"));
  const v = await dialog({ title: "Move to folder", body: sel, actions: [{ label: "Cancel", value: null }, { label: "Move", primary: true, value: () => sel.value }] });
  if (v == null) return;
  let folder = v;
  if (v === "\u0000new") {
    folder = (await promptDialog("New folder", { label: "Name (use / for subfolders, e.g. Work/Clients)", okLabel: "Create" }) || "").trim();
    if (!folder) return;
    if (!state.folders.includes(folder)) { state.folders.push(folder); (await import("./store.js")).saveMeta("folders"); }
  }
  note.folder = folder;
  await saveNote(note, { touch: false });
  toast(folder ? `Moved to ${folder}.` : "Removed from folder.");
}
export async function editTags(note) {
  const input = h("input.input", { value: (note.manualTags || []).map((t) => "#" + t).join(" "), placeholder: "#work #ideas", "aria-label": "Tags" });
  const inBody = (note.tags || []).filter((t) => !(note.manualTags || []).includes(t));
  const v = await dialog({ title: "Tags", body: h("div.stack", input,
    inBody.length ? h("p.small.muted", "From the text: " + inBody.map((t) => "#" + t).join(" ")) : null,
    h("p.small.muted", "You can also type #tags anywhere in the note.")),
    actions: [{ label: "Cancel", value: null }, { label: "Save", primary: true, value: () => input.value }] });
  if (v == null) return;
  note.manualTags = [...new Set(v.split(/[\s,]+/).map((t) => t.replace(/^#/, "").toLowerCase()).filter(Boolean))];
  if (note.locked) note.tags = note.manualTags;
  await saveNote(note, { touch: false });
}
export async function historyDialog(note, onRestore) {
  if (note.locked) { toast("Locked notes don't keep version history."); return; }
  const list = await versions(note.id);
  if (!list.length) { toast("No earlier versions yet. Versions are saved as you write (and with Ctrl+S)."); return; }
  const view = h("div.diff");
  const items = h("div.list.versions");
  let pick = 0;
  const show = (i) => {
    pick = i;
    items.querySelectorAll(".item").forEach((x, k) => x.classList.toggle("on", k === i));
    const v = list[i];
    const d = lineDiff(v.body, note.body);
    const s = diffStats(d);
    view.replaceChildren(h("p.small.muted", `Compared with now: ${s.removed} line(s) only in this version, ${s.added} line(s) added since.`),
      h("pre.diff-body", compact(d, 3).map((x) => x.type === "gap" ? h("div.gap", `⋯ ${x.count} unchanged line(s)`) : h("div", { class: x.type }, (x.type === "add" ? "+ " : x.type === "del" ? "− " : "  ") + x.text)).slice(0, 800)));
  };
  list.forEach((v, i) => items.append(h("button.item", { type: "button", onclick: () => show(i) },
    h("div.meta", h("div.title", new Date(v.t).toLocaleString()), h("div.sub", (v.title || stripMarkdown(v.body).slice(0, 60) || "(empty)") + " · " + plural(countWords(v.body), "word"))))));
  show(0);
  const ok = await dialog({ title: "Version history", wide: true, body: h("div.history", items, view),
    actions: [{ label: "Close", value: false }, { label: "Restore this version", primary: true, value: true }] });
  if (!ok) return;
  await snapshot(note, true); // keep the current text as a version too
  const v = list[pick];
  onRestore(v.body, v.title);
  toast("Restored. The text you replaced is in the history too.");
}
