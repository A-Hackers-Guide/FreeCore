// The note editor: title, Markdown source with a formatting toolbar and
// shortcuts, live preview (Edit / Split / Read), backlinks + outline, word
// count, focus & typewriter modes, attachments (paste/drop images, sketches,
// voice memos), locking, version history, export and sharing.
import { h, toast, menu, dialog, promptDialog, debounce, pickFiles, sendToMessenger, device, keepAwake, fmt, uid } from "../core/core.js";
import { render, toggleTask, countWords, readingMinutes, headings, stripMarkdown, taskStats } from "./md.js";
import { state, prefs, saveNote, noteTitle, trashNote, findNoteByTitle, backlinks, snapshot, versions, putFile, fileURL, allFolders, unlocked, on, newNote } from "./store.js";
import { ico, ibtn, btn, go, colorDots, plural, popover } from "./ui.js";
import { setLock, unlockNote, bodyOf, saveLockedBody, removeLock } from "./lock.js";
import { openSketch, recordVoice, canRecord } from "./media.js";
import { saveAsTemplate } from "./templates.js";
import { lineDiff, compact, diffStats } from "./diff.js";
import { exportNoteMd, exportNoteTxt, printNote, shareNote, noteToMarkdown } from "./io.js";

let current = null; // { note, el, destroy }
export const currentEditor = () => current;

// Hydrate a rendered preview: attachments, copy buttons, task toggles, links.
export function hydrate(root, note, { onToggle, readOnly } = {}) {
  root.querySelectorAll("img.att[data-att]").forEach(async (img) => {
    const f = await fileURL(img.dataset.att);
    if (!f) { img.replaceWith(h("span.att-missing", "⚠ attachment not on this device")); return; }
    if (f.type.startsWith("audio/")) {
      img.replaceWith(h("div.voice-memo", h("span", { html: ico("mic") }), h("span.small", img.alt || "Voice memo"), h("audio", { controls: true, preload: "metadata", src: f.url })));
    } else img.src = f.url;
  });
  root.addEventListener("click", (e) => {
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
export const renderNote = (body, opts = {}) => render(body, { resolveWiki, lines: true, ...opts });

/* ------------------------------------------------------------ textarea ops */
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
  let items = [], sel = 0, start = -1;
  const close = () => { box.hidden = true; start = -1; };
  const choose = (title) => {
    const pos = ta.selectionStart;
    ta.setSelectionRange(start, pos);
    insertText(ta, title + "]]");
    close();
  };
  const update = () => {
    const v = ta.value, pos = ta.selectionStart;
    const open = v.lastIndexOf("[[", pos);
    if (open < 0 || v.slice(open, pos).includes("]]") || v.slice(open, pos).includes("\n")) return close();
    start = open + 2;
    const q = v.slice(start, pos).toLowerCase();
    items = getNotes().filter((t) => t.toLowerCase().includes(q)).slice(0, 8);
    const exact = items.some((t) => t.toLowerCase() === q);
    if (q && !exact) items.push(v.slice(start, pos) + " ");
    if (!items.length) return close();
    sel = Math.min(sel, items.length - 1);
    box.replaceChildren(...items.map((t, i) => h("button", { type: "button", role: "option", class: i === sel ? "on" : "", onmousedown: (e) => { e.preventDefault(); choose(t.trim()); } },
      t.endsWith(" ") ? `Create “${t.trim()}”` : t)));
    box.hidden = false;
    const y = caretY(ta);
    box.style.top = Math.min(ta.offsetTop + y + 28, ta.offsetTop + ta.offsetHeight) + "px";
  };
  ta.addEventListener("input", update);
  ta.addEventListener("blur", () => setTimeout(close, 150));
  ta.addEventListener("keydown", (e) => {
    if (box.hidden) return;
    if (e.key === "ArrowDown") { e.preventDefault(); sel = (sel + 1) % items.length; update(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); sel = (sel - 1 + items.length) % items.length; update(); }
    else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); e.stopImmediatePropagation(); choose(items[sel].trim()); }
    else if (e.key === "Escape") { e.stopPropagation(); close(); }
  }, true);
  return box;
}

/* ------------------------------------------------------------- the editor */
export function noteEditor(note, { onBack } = {}) {
  if (current) current.destroy();
  const tv = device.form === "tv";
  let mode = prefs.get("mode", "edit"); // edit | split | read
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
  const title = h("input.note-title", { value: note.title || "", placeholder: "Title", "aria-label": "Title", maxlength: "300", readOnly: !!note.trashed });
  const ta = h("textarea.note-body", { placeholder: "Start writing… Markdown works: **bold**, - [ ] task, [[link]], #tag", "aria-label": "Note text", spellcheck: "true" });
  ta.value = body;
  const preview = h("div.md.preview", { "aria-label": "Preview" });
  const stats = h("div.editor-stats.small.muted", { "aria-live": "off" });
  const saved = h("span.saved.small.muted", "");
  const side = h("aside.editor-side");
  const wikiBox = wikiSuggest(ta, () => [...state.notes.values()].filter((n) => !n.trashed && n.id !== note.id).map(noteTitle));

  /* ---- saving */
  let dirty = false;
  const save = debounce(async () => {
    if (!dirty) return;
    dirty = false;
    note.title = title.value;
    if (note.locked) await saveLockedBody(note, body);
    else { note.body = body; await saveNote(note); }
    saved.textContent = "Saved";
    snapLater();
  }, 400);
  const snapLater = debounce(() => snapshot(note), 30000);
  const changed = () => { dirty = true; saved.textContent = "Editing…"; save(); };
  const flush = async () => { if (dirty) { save(); dirty = false; note.title = title.value; if (note.locked) await saveLockedBody(note, body); else { note.body = body; await saveNote(note); } } if (!note.locked) snapshot(note); };

  /* ---- preview + stats */
  const renderPreview = () => {
    if (mode === "edit") return;
    const r = renderNote(body, { readOnly: !!note.trashed });
    preview.innerHTML = r.html || '<p class="muted">Nothing here yet.</p>';
    hydratePreview();
  };
  let hydrated = false;
  const hydratePreview = () => {
    if (!hydrated) {
      hydrated = true;
      hydrate(preview, note, { readOnly: !!note.trashed, onToggle: (ln, checked) => { body = toggleTask(body, ln, checked); ta.value = body; changed(); updateStats(); setTimeout(renderPreview, 120); } });
      preview.addEventListener("dblclick", (e) => {
        if (note.trashed || e.target.closest("a, input, button, audio")) return;
        const b = e.target.closest("[data-ln]");
        setMode("edit");
        if (b) gotoLine(ta, +b.dataset.ln);
      });
    } else {
      preview.querySelectorAll("img.att[data-att]").forEach(async (img) => {
        const f = await fileURL(img.dataset.att);
        if (!f) return;
        if (f.type.startsWith("audio/")) img.replaceWith(h("div.voice-memo", h("span", { html: ico("mic") }), h("span.small", img.alt || "Voice memo"), h("audio", { controls: true, preload: "metadata", src: f.url })));
        else img.src = f.url;
      });
    }
  };
  const updateStats = () => {
    const words = countWords(body);
    const chars = body.length;
    const ts = taskStats(body);
    stats.textContent = `${plural(words, "word")} · ${plural(chars, "character")} · ${readingMinutes(words)} min read` + (ts.total ? ` · ${ts.done}/${ts.total} done` : "");
  };
  const renderPreviewSoon = debounce(renderPreview, 160);
  const updateSide = () => {
    const bl = backlinks(note);
    const hs = headings(body);
    side.replaceChildren(
      h("details.side-sec", { open: prefs.get("side.bl", true), ontoggle: (e) => prefs.set("side.bl", e.target.open) },
        h("summary", `Backlinks (${bl.length})`),
        bl.length ? h("div.side-list", bl.map((n) => h("a", { href: "#/note/" + n.id }, h("span", { html: ico("link") }), h("span.ellipsis", noteTitle(n))))) : h("p.small.muted", "No notes link here yet. Link to this note from another with [[" + noteTitle(note) + "]].")),
      hs.length ? h("details.side-sec", { open: prefs.get("side.outline", true), ontoggle: (e) => prefs.set("side.outline", e.target.open) },
        h("summary", "Outline"),
        h("div.side-list.outline", hs.map((x) => h("button", { type: "button", style: { paddingLeft: 6 + (x.level - 1) * 12 + "px" }, onclick: () => {
          if (mode === "edit") gotoLine(ta, x.ln);
          else { const el = preview.querySelector(`[data-ln="${x.ln}"]`); el && el.scrollIntoView({ behavior: "smooth", block: "start" }); }
        } }, x.text)))) : null,
      note.links && note.links.length ? h("details.side-sec", { open: false }, h("summary", `Links (${note.links.length})`),
        h("div.side-list", note.links.map((t) => { const n = findNoteByTitle(t); return h("a", { href: n ? "#/note/" + n.id : "#", class: n ? "" : "missing", onclick: (e) => { e.preventDefault(); openWiki(t); } }, h("span", { html: ico("link") }), h("span.ellipsis", t + (n ? "" : " (new)"))); }))) : null,
    );
  };

  /* ---- input handling */
  const autoGrow = () => { ta.style.height = "auto"; ta.style.height = Math.max(ta.scrollHeight, 240) + "px"; };
  const scrollTypewriter = () => {
    if (!typewriter || mode === "read") return;
    const pane = root.querySelector(".editor-scroll");
    const y = ta.offsetTop + caretY(ta);
    pane.scrollTo({ top: y - pane.clientHeight / 2 + 12, behavior: "auto" });
  };
  ta.addEventListener("input", () => { body = ta.value; changed(); updateStats(); autoGrow(); renderPreviewSoon(); scrollTypewriter(); });
  ta.addEventListener("click", scrollTypewriter);
  ta.addEventListener("keyup", (e) => { if (/Arrow|Page|Home|End/.test(e.key)) scrollTypewriter(); });
  title.addEventListener("input", () => { changed(); });
  title.addEventListener("keydown", (e) => { if (e.key === "Enter" || (e.key === "ArrowDown" && title.selectionStart === title.value.length)) { e.preventDefault(); if (mode === "read") setMode("edit"); ta.focus(); ta.setSelectionRange(0, 0); } });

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
      const r = await recordVoice();
      if (!r) return;
      const id = await putFile(r.blob, "voice-memo");
      ta.setSelectionRange(s, e);
      insertText(ta, `\n![Voice memo ${fmt.time(r.seconds)}](att:${id})\n`);
    },
    indent: () => indent(ta, false), outdent: () => indent(ta, true),
  };
  async function attach(file) {
    if (!file.type.startsWith("image/") && !file.type.startsWith("audio/")) { toast("Only images and audio can be attached."); return; }
    if (file.size > 25 * 1024 * 1024) { toast("That file is over 25 MB."); return; }
    const id = await putFile(file, file.name || "image");
    const name = (file.name || "image").replace(/\.[^.]+$/, "").replace(/[[\]]/g, "");
    insertText(ta, `![${name}](att:${id})`);
  }
  ta.addEventListener("paste", (e) => {
    const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith("image/"));
    if (files.length) { e.preventDefault(); files.forEach(attach); }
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
    else if (e.key === "Enter" && !mod && !e.shiftKey && !e.altKey) { if (continueList(ta)) e.preventDefault(); }
    else if (e.key === "Tab" && !mod && !e.altKey) {
      const line = ta.value.slice(ta.value.lastIndexOf("\n", ta.selectionStart - 1) + 1, ta.selectionStart);
      const multi = ta.value.slice(ta.selectionStart, ta.selectionEnd).includes("\n");
      if (multi || /^\s*([-*+]|\d+[.)])\s/.test(line)) { e.preventDefault(); indent(ta, e.shiftKey); }
    }
    else if (e.key === "Escape") { if (focusMode) { e.preventDefault(); setFocus(false); } else ta.blur(); }
  });

  /* ---- toolbar */
  const tb = (icon, label, act) => h("button.tb", { type: "button", title: label, "aria-label": label, html: ico(icon), onmousedown: (e) => e.preventDefault(), onclick: () => { if (mode === "read") setMode("edit"); actions[act](); } });
  const toolbar = h("div.toolbar", { role: "toolbar", "aria-label": "Formatting" },
    tb("heading", "Heading (Ctrl+Alt+1/2/3)", "h2"), tb("bold", "Bold (Ctrl+B)", "bold"), tb("italic", "Italic (Ctrl+I)", "italic"), tb("strike", "Strikethrough (Ctrl+Shift+X)", "strike"),
    h("span.tb-sep"),
    tb("checkbox", "Checklist (Ctrl+Shift+9)", "task"), tb("bullets", "Bulleted list (Ctrl+Shift+8)", "ul"), tb("numbers", "Numbered list (Ctrl+Shift+7)", "ol"), tb("quote", "Quote", "quote"),
    h("span.tb-sep"),
    tb("link", "Link (Ctrl+K)", "link"), tb("graph", "Link to a note [[…]]", "wiki"), tb("code", "Code (Ctrl+E)", "code"), tb("table", "Table", "table"), tb("hr", "Divider", "hr"),
    h("span.tb-sep"),
    tb("image", "Image (or paste / drop one)", "image"), tb("brush", "Sketch", "sketch"), canRecord() ? tb("mic", "Voice memo", "voice") : null);

  /* ---- mode switch */
  const modeBtns = h("div.seg", { role: "group", "aria-label": "View" },
    ...[["edit", "edit", "Edit"], ["split", "split", "Split: edit + preview"], ["read", "eye", "Read (Ctrl+Shift+P)"]].map(([m, i, l]) =>
      h("button", { type: "button", title: l, "aria-label": l, "aria-pressed": String(mode === m), dataset: { m }, html: ico(i), onclick: () => setMode(m) })));
  function setMode(m) {
    mode = m;
    if (!tv && !note.trashed) prefs.set("mode", m);
    root.dataset.mode = m;
    modeBtns.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.m === m)));
    if (m !== "edit") renderPreview();
    if (m !== "read") requestAnimationFrame(autoGrow);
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
      { label: "Remove lock", icon: "unlock", onclick: () => flush().then(() => removeLock(note)).then((ok) => { if (ok) { const ed = noteEditor(note, { onBack }); root.replaceWith(ed); } }) },
    ]);
  }, note.locked ? "on" : "");
  const more = ibtn("more", "More", (e) => menu(e, [
    { label: "Move to folder…", icon: "folder", onclick: () => moveToFolder(note) },
    { label: "Tags…", icon: "tag", onclick: () => editTags(note) },
    { label: "Version history", icon: "history", onclick: () => flush().then(() => historyDialog(note, (b, t) => { body = b; ta.value = b; title.value = t || ""; changed(); updateStats(); renderPreview(); autoGrow(); })) },
    "-",
    { label: focusMode ? "Leave focus mode" : "Focus mode", icon: "focus", onclick: () => setFocus(!focusMode) },
    { label: (typewriter ? "✓ " : "") + "Typewriter scrolling", icon: "edit", onclick: () => { typewriter = !typewriter; prefs.set("typewriter", typewriter); toast(typewriter ? "Typewriter scrolling on" : "Typewriter scrolling off", { ms: 1200 }); scrollTypewriter(); } },
    "-",
    { label: "Share…", icon: "share", onclick: () => flush().then(() => shareNote(note)) },
    { label: "Send in FreeMessenger", icon: "chat", onclick: () => flush().then(() => sendToMessenger({ text: noteToMarkdown(note, { frontMatter: false }).slice(0, 6000) })) },
    { label: "Copy as Markdown", icon: "copy", onclick: () => navigator.clipboard.writeText(noteToMarkdown(note, { frontMatter: false })).then(() => toast("Copied."), () => toast("Couldn't copy.")) },
    { label: "Download .md", icon: "download", onclick: () => flush().then(() => exportNoteMd(note)) },
    { label: "Download .txt", icon: "download", onclick: () => flush().then(() => exportNoteTxt(note)) },
    { label: "Print / save as PDF", icon: "print", onclick: () => flush().then(() => printNote(note)) },
    "-",
    { label: "Save as template", icon: "template", onclick: async () => { await flush(); const name = await promptDialog("Template name", { value: noteTitle(note) }); if (name) saveAsTemplate({ ...note, body }, name); } },
    { label: "Duplicate", icon: "copy", onclick: async () => { await flush(); if (note.locked) { toast("Remove the lock to duplicate this note."); return; } const n = newNote({ ...note, id: uid(), title: noteTitle(note) + " (copy)", body, pinned: false, daily: null, created: Date.now() }); await saveNote(n); go("#/note/" + n.id); } },
    { label: note.archived ? "Unarchive" : "Archive", icon: "archive", onclick: async () => { note.archived = !note.archived; await saveNote(note, { touch: false }); toast(note.archived ? "Archived." : "Back in your notes."); } },
    { label: "Move to trash", icon: "delete", danger: true, onclick: async () => { await flush(); await trashNote(note); toast("Moved to trash. Restore it within 30 days.", { action: "Undo", onAction: async () => { note.trashed = null; await saveNote(note, { touch: false }); go("#/note/" + note.id); } }); onBack ? onBack(true) : go("#/notes"); } },
  ]));
  const folderChip = h("button.chip.small.folder-chip", { type: "button", onclick: () => moveToFolder(note), title: "Folder" }, h("span", { html: ico("folder"), style: "display:contents" }), note.folder || "No folder");
  const offN = on("notes", (n) => { if (n === note) { folderChip.lastChild.textContent = note.folder || "No folder"; updateSide(); } else if (!n || n.id !== note.id) updateSide(); });
  offs.push(offN);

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
          h("div.editor-panes", h("div.source", ta, wikiBox), preview),
          h("div.editor-foot.row", stats, h("span.grow"), saved)),
        side)));
  root.dataset.mode = mode;
  updateStats();
  updateSide();
  setMode(mode);
  requestAnimationFrame(autoGrow);
  const onResize = () => autoGrow();
  addEventListener("resize", onResize);
  const onHide = () => { if (document.visibilityState === "hidden") flush(); };
  document.addEventListener("visibilitychange", onHide);

  current = {
    note, el: root, flush, focus: () => (note.title || body ? ta : title).focus(),
    focusBody(pos) { if (mode === "read") setMode("edit"); ta.focus(); if (pos != null) ta.setSelectionRange(pos, pos); },
    setMode, toggleFocus: () => setFocus(!focusMode), actions,
    destroy() {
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
