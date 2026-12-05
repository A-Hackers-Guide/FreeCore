// "Notes, transcript & chapters" panel under the player on the watch page.
// Notes are timestamped, stored per video and per profile (S.notes), and
// export as Markdown. The transcript comes from the video's subtitle tracks;
// click a line to jump there, search inside it.
import { h, toast, downloadBlob, debounce, confirmDialog, openIn, routes } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
// Smooth scrolling only when motion isn't reduced (OS setting or FreeCore's Motion preference).
const smooth = () => (document.documentElement.hasAttribute("data-reducemotion") ? "auto" : "smooth");
import { S, appURL, watchPath } from "./ctx.js";
import { transcriptLines, searchTranscript, lineAt, hms, notesMarkdown } from "./learn.js";
import { parseSubtitles } from "./subs.js";
import { vi } from "./ui.js";
import { transcriptText, transcriptSummary, summaryLine, lineLoop, notesPlainText } from "./studytools.js";
import { SPEEDS } from "./logic.js";

export function learnPanel(player, r) {
  const { media, info } = r;
  const key = media.key;
  let tab = "notes";
  let lines = [], trackLabel = "", activeLine = -1, query = "";
  const tabs = h("div.chips.learn-tabs", { role: "tablist" });
  const body = h("div.learn-body", { role: "tabpanel", "aria-label": "Notes and transcript" });
  const status = h("p.sr-only", { role: "status" }); // polite: "Summary ready", "12 flashcards made", loop changes
  const announce = (t) => { status.textContent = ""; setTimeout(() => { status.textContent = t; }, 30); };
  const root = h("section.learn", { id: "learn" }, h("div.section", h("h2", vi("edit"), "Notes & transcript"), tabs), body, status);

  // Transcript lines, passed through Clean mode (same length, so search ranges still line up).
  const mk = (cues) => transcriptLines(cues).map((l) => ({ ...l, text: cleanIf(l.text) }));
  const seek = (t) => { player.seekTo(t); player.play(); player.el.scrollIntoView({ block: "nearest", behavior: smooth() }); };
  const link = (t) => (info.noShare ? null : appURL(watchPath(info.source, info.id, info.ep, t)));
  const chapters = () => player.chapters || [];

  // Arrow keys / Home / End move between the tabs (roving tabindex); the tab row is rebuilt on every draw, so focus is put back on the selected tab.
  const ORDER = ["notes", "transcript", "study", "chapters"];
  const focusTab = () => { const b = tabs.querySelector('[aria-selected="true"]'); if (b) b.focus({ preventScroll: true }); };
  tabs.addEventListener("keydown", (e) => {
    const i = ORDER.indexOf(tab);
    const j = e.key === "ArrowRight" ? (i + 1) % ORDER.length : e.key === "ArrowLeft" ? (i + ORDER.length - 1) % ORDER.length : e.key === "Home" ? 0 : e.key === "End" ? ORDER.length - 1 : -1;
    if (j < 0) return;
    e.preventDefault(); e.stopPropagation(); tab = ORDER[j]; pendingFocus = null; draw(); focusTab();
  });
  // draw() rebuilds the whole body, which would drop keyboard focus (Set A, a speed chip, Make flashcards...). Remember which control had it.
  let pendingFocus = null;
  const FOCUSABLE = "button,input,textarea,select";
  function drawTabs() {
    const n = S.notes.count(key);
    const t = (id, label) => h("button.chip" + (tab === id ? ".on" : ""), { type: "button", role: "tab", id: "learn-tab-" + id, dataset: { tab: id }, "aria-selected": String(tab === id), "aria-controls": "learn-panel", tabindex: tab === id ? "0" : "-1", onclick: () => { tab = id; pendingFocus = null; draw(); focusTab(); } }, label);
    tabs.replaceChildren(t("notes", "Notes" + (n ? ` (${n})` : "")), t("transcript", "Transcript"), t("study", "Study"), t("chapters", "Chapters" + (chapters().length ? ` (${chapters().length})` : "")));
  }

  /* ----------------------------------------------------------- notes */
  let input = null, syncAdd = null;
  function drawNotes() {
    const at = h("span.muted.small.note-at", hms(player.time));
    const addBtn = h("button.btn.primary.sm", { type: "button", onclick: () => add() }, vi("add"), h("span.add-at", "Add note at " + hms(player.time)));
    syncAdd = () => { const t = input && input.dataset.t != null ? +input.dataset.t : player.time; const s = addBtn.querySelector(".add-at"); if (s) s.textContent = "Add note at " + hms(t); at.textContent = hms(t); };
    input = h("textarea.input.note-input", { rows: 2, placeholder: "Write a note at the current time… (Ctrl+Enter saves)", "aria-label": "New note",
      onfocus: () => { input.dataset.t = String(player.time); syncAdd && syncAdd(); },
      onkeydown: (e) => { e.stopPropagation(); if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); add(); } } });
    const add = () => {
      const text = input.value.trim();
      if (!text) { input.focus(); return; }
      S.notes.add(key, input.dataset.t != null ? +input.dataset.t : player.time, text);
      input.value = ""; delete input.dataset.t;
      draw(); setTimeout(() => input && input.focus(), 0);
    };
    const notes = S.notes.list(key);
    body.replaceChildren(
      h("div.note-new", h("div.row", at, h("button.btn.ghost.sm", { type: "button", title: "Pause while writing", onclick: () => { player.pause(); input.focus(); } }, vi("pause"), "Pause & write")),
        input, h("div.row.wrap", addBtn,
          h("span.grow"),
          notes.length ? h("button.btn.ghost.sm", { type: "button", onclick: sendNotes }, vi("share"), "Send notes to FreeNotes") : null,
          notes.length ? h("button.btn.ghost.sm", { type: "button", onclick: exportMd }, vi("download"), "Export Markdown") : null,
          notes.length ? h("button.btn.ghost.sm", { type: "button", onclick: copyMd }, vi("link"), "Copy") : null)),
      notes.length ? h("ol.notes", notes.map((n) => noteRow(n))) : h("p.muted.small", "Notes are saved on this device for this profile. Each note remembers the moment it belongs to."));
  }
  function noteRow(n) {
    const text = h("div.note-text", n.text);
    const li = h("li.note",
      h("button.ts", { type: "button", title: "Jump to " + hms(n.t), "aria-label": "Jump to " + hms(n.t), onclick: () => seek(n.t) }, hms(n.t)), text,
      h("div.note-tools",
        h("button.icon-btn.sm", { type: "button", "aria-label": "Edit note", onclick: () => {
          const ta = h("textarea.input", { rows: 3, "aria-label": "Edit note text", onkeydown: (e) => { e.stopPropagation(); if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) save(); if (e.key === "Escape") draw(); } });
          ta.value = n.text;
          const save = () => { S.notes.update(key, n.at, ta.value); draw(); };
          text.replaceChildren(ta, h("div.row", h("button.btn.primary.sm", { type: "button", onclick: save }, "Save"), h("button.btn.ghost.sm", { type: "button", onclick: draw }, "Cancel")));
          ta.focus();
        } }, vi("edit")),
        h("button.icon-btn.sm", { type: "button", "aria-label": "Delete note", onclick: async () => { if (await confirmDialog("Delete this note?", n.text.slice(0, 120), "Delete", true)) { S.notes.remove(key, n.at); draw(); } } }, vi("delete"))));
    return li;
  }
  const md = () => notesMarkdown({ title: info.title, url: info.noShare ? "" : appURL(watchPath(info.source, info.id, info.ep)), notes: S.notes.list(key), chapters: chapters(), link });
  // FreeNotes import (core/intents.js notesImport): plain text, title and link on top, times written as 03:12.
  function sendNotes() {
    const n = notesPlainText({ title: info.title, url: info.noShare ? "" : appURL(watchPath(info.source, info.id, info.ep)), notes: S.notes.list(key) });
    const route = routes.notesImport({ kind: "text", title: n.title, text: n.text, source: info.title || "", from: "video" });
    if (!route) { toast("Couldn't prepare the note. Use Export Markdown instead."); return; }
    if (n.count < n.total) toast(`Sent the first ${n.count} of ${n.total} notes (a note holds about 4,000 characters). Export Markdown has them all.`, { ms: 8000 });
    openIn("notes", route);
  }
  function exportMd() { downloadBlob(new Blob([md()], { type: "text/markdown" }), (info.title || "notes").replace(/[\\/:*?"<>|]+/g, " ").slice(0, 80) + " — notes.md"); }
  async function copyMd() { try { await navigator.clipboard.writeText(md()); toast("Notes copied as Markdown"); } catch { exportMd(); } }

  /* ------------------------------------------------------ transcript */
  async function useTrack(i) {
    const s = media.subs[i];
    body.replaceChildren(h("div.center", h("span.spinner")));
    try {
      const text = await s.load();
      lines = mk(parseSubtitles(text, s.name || "x.vtt"));
      trackLabel = s.label;
      if (!lines.length) toast("That subtitle track is empty.");
    } catch (e) { toast("Couldn't load that track. " + (s.failHint || "")); lines = []; }
    draw();
  }
  function drawTranscript() {
    const subs = media.subs || [];
    if (!lines.length && player.cues && player.cues.length) { lines = mk(player.cues); trackLabel = (subs[player.subIndex] || {}).label || "Subtitles"; }
    if (!lines.length) {
      body.replaceChildren(subs.length
        ? h("div.stack", h("p.muted", "Pick a subtitle track to read along:"), h("div.row.wrap", subs.map((s, i) => h("button.chip", { type: "button", onclick: () => useTrack(i) }, vi("subtitles"), s.label))))
        : h("div.stack", h("p.muted", "This video has no captions, so there's no transcript."), h("div.row", h("button.btn.primary.sm", { type: "button", onclick: () => player.loadSubFile() }, vi("upload"), "Load a subtitle file"), h("span.muted.small", ".srt, .vtt or .ass"))));
      return;
    }
    const search = h("input.input", { type: "search", placeholder: "Search the transcript", value: query, "aria-label": "Search the transcript",
      onkeydown: (e) => e.stopPropagation(),
      oninput: debounce(() => { query = search.value; drawLines(); }, 120) });
    const count = h("span.muted.small");
    const list = h("div.transcript", { tabindex: "-1" });
    function drawLines() {
      const hits = query.trim() ? searchTranscript(lines, query) : null;
      count.textContent = hits ? `${hits.length} match${hits.length === 1 ? "" : "es"}` : `${lines.length} lines · ${trackLabel}`;
      const show = hits ? hits : lines.map((l, i) => ({ i, start: l.start, text: l.text, ranges: [] }));
      list.replaceChildren(...show.slice(0, 3000).map((x) => {
        const parts = [];
        let k = 0;
        for (const [a, b] of x.ranges) { if (a > k) parts.push(x.text.slice(k, a)); parts.push(h("mark", x.text.slice(a, b))); k = b; }
        parts.push(x.text.slice(k));
        return h("button.tline", { type: "button", "data-i": String(x.i), onclick: () => seek(x.start) }, h("span.ts", hms(x.start)), h("span", ...parts));
      }));
      activeLine = -1; follow();
    }
    body.replaceChildren(h("div.row.wrap.transcript-head", search, count,
      subs.length > 1 ? h("select.input.sm", { "aria-label": "Transcript track", onchange: (e) => useTrack(+e.target.value) }, subs.map((s, i) => h("option", { value: String(i), selected: s.label === trackLabel }, s.label))) : null), list);
    drawLines();
  }
  function follow() {
    if (tab !== "transcript" || !lines.length) return;
    const i = lineAt(lines, player.time);
    if (i === activeLine) return;
    activeLine = i;
    const list = body.querySelector(".transcript");
    if (!list) return;
    list.querySelectorAll(".tline.on").forEach((x) => { x.classList.remove("on"); x.removeAttribute("aria-current"); });
    const el = list.querySelector(`.tline[data-i="${i}"]`);
    if (el) {
      el.classList.add("on"); el.setAttribute("aria-current", "true");
      // Keep the playing line in view unless you're scrolling it yourself.
      if (!list.matches(":hover") && !list.contains(document.activeElement)) list.scrollTop = el.offsetTop - list.offsetTop - list.clientHeight / 3;
    }
  }

  /* ----------------------------------------------------------- study */
  // Lines for the study tools: what the transcript shows, else the playing captions, else the first track.
  async function getLines() {
    if (lines.length) return lines;
    if (player.cues && player.cues.length) { lines = mk(player.cues); trackLabel = (media.subs[player.subIndex] || {}).label || "Subtitles"; return lines; }
    const subs = media.subs || [];
    if (!subs.length) return [];
    try { lines = mk(parseSubtitles(await subs[0].load(), subs[0].name || "x.vtt")); trackLabel = subs[0].label; } catch { lines = []; }
    return lines;
  }
  let summary = null, cards = null, busy = "";
  const noCaps = () => h("p.muted.small", "These tools read the captions. This video has none yet: ", h("button.btn.ghost.sm", { type: "button", onclick: () => player.loadSubFile() }, vi("upload"), "Load a subtitle file"));
  async function makeSummary() {
    busy = "summary"; draw();
    const l = await getLines();
    summary = l.length ? transcriptSummary(l) : [];
    busy = ""; draw();
    announce(summary.length ? `Summary ready: ${summary.length} key sentence${summary.length === 1 ? "" : "s"}.` : "No key sentences found.");
  }
  async function makeCards() {
    busy = "cards"; draw();
    const l = await getLines();
    try {
      // The same generator FreeBooks' flashcards use. FreeBooks has no way to import a deck made elsewhere, so the cards leave as Anki CSV.
      const FB = await import("../FreeBooks/flash-logic.js");
      cards = l.length ? FB.cardsFromText(transcriptText(l)) : [];
      cards.csv = () => FB.deckCsv(cards);
    } catch { cards = []; toast("Couldn't load the flashcard generator."); }
    busy = ""; draw();
    announce(cards.length ? `${cards.length} flashcard${cards.length === 1 ? "" : "s"} made.` : "No flashcards could be made.");
  }
  function drawStudy() {
    const sec = (title, ...kids) => h("div.study-sec", h("h3", title), ...kids);
    const ab = player.ab;
    const chip = (label, on, fn, extra = {}) => h("button.chip" + (on ? ".on" : ""), { type: "button", "aria-pressed": String(!!on), onclick: fn, ...extra }, label);
    const hasCaps = (media.subs || []).length > 0 || (player.cues && player.cues.length > 0);
    const playback = sec("Playback",
      h("div.chips", { role: "group", "aria-label": "Playback speed" }, SPEEDS.filter((x) => [0.75, 1, 1.25, 1.5, 2].includes(x)).map((x) => chip(x === 1 ? "1×" : x + "×", Math.abs(player.baseRate - x) < 0.01, () => { player.setSpeed(x); draw(); }, { "data-speed": String(x) }))),
      h("div.row.wrap",
        chip("Pause after each line", !!player.shadow, () => { player.setShadow(!player.shadow); draw(); }, { "data-act": "shadow", title: "Shadowing: playback stops after each caption line so you can say it" }),
        chip("Skip silence", !!player.silence, () => { player.setSkipSilence(!player.silence); setTimeout(draw, 50); }, { "data-act": "silence" })),
      h("div.row.wrap",
        h("button.btn.ghost.sm", { type: "button", "data-act": "seta", onclick: () => { player.markLoop("a"); draw(); } }, "Set A " + hms(player.time)),
        h("button.btn.ghost.sm", { type: "button", "data-act": "setb", onclick: () => { player.markLoop("b"); draw(); } }, "Set B " + hms(player.time)),
        h("button.btn.ghost.sm", { type: "button", "data-act": "loopline", onclick: async () => { const l = await getLines(); const r = lineLoop(l, player.time - player.subDelay); if (!r) { toast("No caption line at this moment."); return; } player.setLoop(r.a + player.subDelay, r.b + player.subDelay); player.seekTo(r.a + player.subDelay); player.play(); draw(); } }, "Loop this line"),
        ab ? h("button.btn.ghost.sm", { type: "button", "data-act": "clearloop", onclick: () => { player.setLoop(null); draw(); } }, "Clear loop") : null),
      h("p.muted.small.loop-state", { role: "status" }, ab && ab.a != null ? (ab.b != null ? `Looping ${hms(ab.a)} – ${hms(ab.b)}` : `Loop starts at ${hms(ab.a)}: set B later in the video`) : "A–B loop off. Set A and B, or loop the current caption line."));
    const sum = sec("Summary",
      h("div.row.wrap", h("button.btn.sm", { type: "button", "data-act": "summary", disabled: busy === "summary" || undefined, onclick: makeSummary }, busy === "summary" ? "Working…" : summary ? "Summarize again" : "Key sentences"), summary && summary.length ? h("button.btn.ghost.sm", { type: "button", onclick: async () => { try { await navigator.clipboard.writeText(summary.map(summaryLine).join("\n")); toast("Summary copied"); } catch { toast("Couldn't copy."); } } }, vi("link"), "Copy") : null),
      summary == null ? (hasCaps ? h("p.muted.small", "The most informative sentences from the transcript, with their times.") : noCaps())
        : summary.length ? h("ol.study-summary", summary.map((x) => h("li", h("button.tline", { type: "button", onclick: () => seek(x.start) }, h("span.ts", hms(x.start)), h("span", x.text)))))
        : h("p.muted.small", "No clear key sentences found. Captions without punctuation (some auto-captions) can't be split into sentences."));
    const fc = sec("Flashcards",
      h("div.row.wrap", h("button.btn.sm", { type: "button", "data-act": "cards", disabled: busy === "cards" || undefined, onclick: makeCards }, busy === "cards" ? "Working…" : "Make flashcards"),
        cards && cards.length ? h("button.btn.primary.sm", { type: "button", "data-act": "csv", onclick: () => { downloadBlob(new Blob([cards.csv()], { type: "text/csv;charset=utf-8" }), (info.title || "video").replace(/[\\/:*?"<>|]+/g, " ").slice(0, 60) + " — flashcards.csv"); toast("Saved a CSV: front and back, ready for Anki."); } }, vi("download"), `Download ${cards.length} cards (Anki CSV)`) : null),
      cards == null ? (hasCaps ? h("p.muted.small", "Definition, number and fill-in-the-blank cards from the transcript (the generator FreeBooks uses). Saved as an Anki CSV.") : noCaps())
        : cards.length ? h("ul.study-cards", cards.slice(0, 5).map((c) => h("li", h("b", cleanIf(c.front)), h("div.muted.small", cleanIf(c.back)))), cards.length > 5 ? h("li.muted.small", `…and ${cards.length - 5} more`) : null)
        : h("p.muted.small", "Couldn't find definitions or facts to ask about in this transcript."));
    body.replaceChildren(h("div.study", sum, fc, playback));
  }

  /* -------------------------------------------------------- chapters */
  function drawChapters() {
    const ch = chapters();
    if (!ch.length) { body.replaceChildren(h("p.muted", "No chapters for this video. Add your own from the player menu (Chapters → Add a marker here), or with notes.")); return; }
    body.replaceChildren(h("ol.chapters-list", ch.map((c) => h("li", h("button.tline", { type: "button", onclick: () => seek(c.start) }, h("span.ts", hms(c.start)), h("span", c.title || "Chapter"))))));
  }

  function draw() {
    const act = document.activeElement;
    if (act && body.contains(act) && act.matches(FOCUSABLE)) pendingFocus = [...body.querySelectorAll(FOCUSABLE)].indexOf(act);
    const hadTabFocus = !!(act && tabs.contains(act));
    drawTabs();
    body.setAttribute("aria-labelledby", "learn-tab-" + tab); body.id = "learn-panel";
    if (tab === "notes") drawNotes(); else if (tab === "transcript") drawTranscript(); else if (tab === "study") drawStudy(); else drawChapters();
    if (hadTabFocus) focusTab();
    if (pendingFocus != null) {
      const el = [...body.querySelectorAll(FOCUSABLE)][pendingFocus];
      if (el && !el.disabled) { pendingFocus = null; el.focus({ preventScroll: true }); }
    }
  }
  const onTime = () => { follow(); if (tab === "notes" && syncAdd && input && document.activeElement !== input) syncAdd(); };
  player.v.addEventListener("timeupdate", onTime);
  player.el.addEventListener("vp:cues", () => { if ((tab === "transcript" || tab === "study") && player.cues.length) { lines = mk(player.cues); trackLabel = (media.subs[player.subIndex] || {}).label || ""; draw(); } });
  player.el.addEventListener("vp:loop", () => { if (tab === "study") draw(); });
  draw();
  return {
    el: root,
    open(which = "notes") { tab = which; draw(); root.scrollIntoView({ block: "start", behavior: smooth() }); if (which === "notes") setTimeout(() => input && input.focus({ preventScroll: true }), 300); },
  };
}
