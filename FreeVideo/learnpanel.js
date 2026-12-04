// "Notes, transcript & chapters" panel under the player on the watch page.
// Notes are timestamped, stored per video and per profile (S.notes), and
// export as Markdown. The transcript comes from the video's subtitle tracks;
// click a line to jump there, search inside it.
import { h, toast, downloadBlob, debounce, confirmDialog } from "../core/core.js";
// Smooth scrolling only when motion isn't reduced (OS setting or FreeCore's Motion preference).
const smooth = () => (document.documentElement.hasAttribute("data-reducemotion") ? "auto" : "smooth");
import { S, appURL, watchPath } from "./ctx.js";
import { transcriptLines, searchTranscript, lineAt, hms, notesMarkdown } from "./learn.js";
import { parseSubtitles } from "./subs.js";
import { vi } from "./ui.js";

export function learnPanel(player, r) {
  const { media, info } = r;
  const key = media.key;
  let tab = "notes";
  let lines = [], trackLabel = "", activeLine = -1, query = "";
  const tabs = h("div.chips.learn-tabs", { role: "tablist" });
  const body = h("div.learn-body");
  const root = h("section.learn", { id: "learn" }, h("div.section", h("h2", vi("edit"), "Notes & transcript"), tabs), body);

  const seek = (t) => { player.seekTo(t); player.play(); player.el.scrollIntoView({ block: "nearest", behavior: smooth() }); };
  const link = (t) => (info.noShare ? null : appURL(watchPath(info.source, info.id, info.ep, t)));
  const chapters = () => player.chapters || [];

  function drawTabs() {
    const n = S.notes.count(key);
    const t = (id, label) => h("button.chip" + (tab === id ? ".on" : ""), { type: "button", role: "tab", "aria-selected": String(tab === id), onclick: () => { tab = id; draw(); } }, label);
    tabs.replaceChildren(t("notes", "Notes" + (n ? ` (${n})` : "")), t("transcript", "Transcript"), t("chapters", "Chapters" + (chapters().length ? ` (${chapters().length})` : "")));
  }

  /* ----------------------------------------------------------- notes */
  let input = null;
  function drawNotes() {
    const at = h("span.muted.small.note-at", hms(player.time));
    input = h("textarea.input.note-input", { rows: 2, placeholder: "Write a note at the current time… (Ctrl+Enter saves)", "aria-label": "New note",
      onfocus: () => { at.textContent = hms(player.time); input.dataset.t = String(player.time); },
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
        input, h("div.row.wrap", h("button.btn.primary.sm", { type: "button", onclick: add }, vi("add"), "Add note"),
          h("span.grow"),
          notes.length ? h("button.btn.ghost.sm", { type: "button", onclick: exportMd }, vi("download"), "Export Markdown") : null,
          notes.length ? h("button.btn.ghost.sm", { type: "button", onclick: copyMd }, vi("link"), "Copy") : null)),
      notes.length ? h("ol.notes", notes.map((n) => noteRow(n))) : h("p.muted.small", "Notes are saved on this device for this profile. Each note remembers the moment it belongs to."));
  }
  function noteRow(n) {
    const text = h("div.note-text", n.text);
    const li = h("li.note",
      h("button.ts", { type: "button", title: "Jump to " + hms(n.t), onclick: () => seek(n.t) }, hms(n.t)), text,
      h("div.note-tools",
        h("button.icon-btn.sm", { type: "button", "aria-label": "Edit note", onclick: () => {
          const ta = h("textarea.input", { rows: 3, onkeydown: (e) => { e.stopPropagation(); if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) save(); if (e.key === "Escape") draw(); } });
          ta.value = n.text;
          const save = () => { S.notes.update(key, n.at, ta.value); draw(); };
          text.replaceChildren(ta, h("div.row", h("button.btn.primary.sm", { type: "button", onclick: save }, "Save"), h("button.btn.ghost.sm", { type: "button", onclick: draw }, "Cancel")));
          ta.focus();
        } }, vi("edit")),
        h("button.icon-btn.sm", { type: "button", "aria-label": "Delete note", onclick: async () => { if (await confirmDialog("Delete this note?", n.text.slice(0, 120), "Delete", true)) { S.notes.remove(key, n.at); draw(); } } }, vi("delete"))));
    return li;
  }
  const md = () => notesMarkdown({ title: info.title, url: info.noShare ? "" : appURL(watchPath(info.source, info.id, info.ep)), notes: S.notes.list(key), chapters: chapters(), link });
  function exportMd() { downloadBlob(new Blob([md()], { type: "text/markdown" }), (info.title || "notes").replace(/[\\/:*?"<>|]+/g, " ").slice(0, 80) + " — notes.md"); }
  async function copyMd() { try { await navigator.clipboard.writeText(md()); toast("Notes copied as Markdown"); } catch { exportMd(); } }

  /* ------------------------------------------------------ transcript */
  async function useTrack(i) {
    const s = media.subs[i];
    body.replaceChildren(h("div.center", h("span.spinner")));
    try {
      const text = await s.load();
      lines = transcriptLines(parseSubtitles(text, s.name || "x.vtt"));
      trackLabel = s.label;
      if (!lines.length) toast("That subtitle track is empty.");
    } catch (e) { toast("Couldn't load that track. " + (s.failHint || "")); lines = []; }
    draw();
  }
  function drawTranscript() {
    const subs = media.subs || [];
    if (!lines.length && player.cues && player.cues.length) { lines = transcriptLines(player.cues); trackLabel = (subs[player.subIndex] || {}).label || "Subtitles"; }
    if (!lines.length) {
      body.replaceChildren(subs.length
        ? h("div.stack", h("p.muted", "Pick a subtitle track to read along:"), h("div.row.wrap", subs.map((s, i) => h("button.chip", { type: "button", onclick: () => useTrack(i) }, vi("subtitles"), s.label))))
        : h("p.muted", "This video has no subtitles, so there's no transcript. You can load your own subtitle file from the player menu (Subtitles → Load subtitle file…)."));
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
    list.querySelectorAll(".tline.on").forEach((x) => x.classList.remove("on"));
    const el = list.querySelector(`.tline[data-i="${i}"]`);
    if (el) {
      el.classList.add("on");
      // Keep the playing line in view unless you're scrolling it yourself.
      if (!list.matches(":hover") && !list.contains(document.activeElement)) list.scrollTop = el.offsetTop - list.offsetTop - list.clientHeight / 3;
    }
  }

  /* -------------------------------------------------------- chapters */
  function drawChapters() {
    const ch = chapters();
    if (!ch.length) { body.replaceChildren(h("p.muted", "No chapters for this video. Add your own from the player menu (Chapters → Add a marker here), or with notes.")); return; }
    body.replaceChildren(h("ol.chapters-list", ch.map((c) => h("li", h("button.tline", { type: "button", onclick: () => seek(c.start) }, h("span.ts", hms(c.start)), h("span", c.title || "Chapter"))))));
  }

  function draw() {
    drawTabs();
    if (tab === "notes") drawNotes(); else if (tab === "transcript") drawTranscript(); else drawChapters();
  }
  const onTime = () => follow();
  player.v.addEventListener("timeupdate", onTime);
  player.el.addEventListener("vp:cues", () => { if (tab === "transcript" && player.cues.length) { lines = transcriptLines(player.cues); trackLabel = (media.subs[player.subIndex] || {}).label || ""; draw(); } });
  draw();
  return {
    el: root,
    open(which = "notes") { tab = which; draw(); root.scrollIntoView({ block: "start", behavior: smooth() }); if (which === "notes") setTimeout(() => input && input.focus({ preventScroll: true }), 300); },
  };
}
