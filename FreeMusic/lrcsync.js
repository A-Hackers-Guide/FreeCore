// Lyrics editor with a tap-to-sync tool: write or paste lyrics, then play the
// song and tap (Space / Enter / the big button) as each line starts. The
// result is a standard LRC file: saved on this device (karaoke and the lyrics
// panel use it) and exportable. Existing synced lyrics can be re-timed.
import { h, icon, clear, dialog, toast, downloadBlob, pickFiles } from "../core/core.js";
import * as P from "./player.js";
import { isStream } from "./store.js";
import { saveOwnLyrics } from "./sources.js";
import { buildLRC, lyricLines, parseLRC, lrcTime } from "./formats.js";

const safe = (s) => String(s || "lyrics").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80);

export function openLyricsEditor(t, v = null) {
  if (!t || isStream(t)) { toast("Lyrics can be edited for songs only."); return Promise.resolve(null); }
  const startText = v && v.synced && v.synced.length ? v.synced.map((l) => l.text).join("\n") : (v && v.plain) || "";
  let lines = [], stamps = [], at = 0, mode = "edit", reaction = 0.12, result = null, closeFn = null, keyOff = null;
  const area = h("textarea.input.lrc-area", { rows: 14, placeholder: "Paste or type the lyrics, one line per sung line.\nEmpty lines become instrumental breaks.", "aria-label": "Lyrics" }, startText);
  const body = h("div.stack.lrc-editor");
  const ensurePlaying = () => {
    const c = P.player.current;
    if (!c || c.id !== t.id) { P.setQueue([t], 0, { keepOrder: true }); return; }
  };

  const drawEdit = () => {
    mode = "edit";
    if (keyOff) { keyOff(); keyOff = null; }
    clear(body).append(
      h("p.muted.small", `“${t.title}”${t.artist ? " · " + t.artist : ""}`),
      area,
      h("div.row.wrap",
        h("button.btn.primary", { type: "button", onclick: () => startSync(false) }, h("span", { html: icon("timer"), style: "display:contents" }), "Tap to sync"),
        v && v.synced && v.synced.length ? h("button.btn", { type: "button", onclick: () => startSync(true) }, "Keep timing, edit words") : null,
        h("button.btn.ghost", { type: "button", onclick: importLRC }, h("span", { html: icon("upload"), style: "display:contents" }), "Import .lrc"),
        h("button.btn.ghost", { type: "button", onclick: savePlain }, "Save without timing")),
      h("p.muted.small", "Tip: tap a moment early rather than late. You can nudge any line afterwards."));
  };

  async function importLRC() {
    const [f] = await pickFiles({ accept: ".lrc,.txt,text/plain", multiple: false });
    if (!f) return;
    const parsed = parseLRC(await f.text());
    if (!parsed.length) { area.value = await f.text(); return; }
    lines = parsed.map((l) => l.text);
    stamps = parsed.map((l) => l.t);
    area.value = lines.join("\n");
    drawReview();
  }
  async function savePlain() {
    const text = area.value.trim();
    if (!text) return toast("Write some lyrics first.");
    result = await saveOwnLyrics(t, { synced: null, plain: text, instrumental: false, source: "Your timing" });
    toast("Lyrics saved on this device.");
    closeFn && closeFn();
  }
  function startSync(keepTimes) {
    const next = lyricLines(area.value).map((l) => l || "");
    if (!next.some(Boolean)) return toast("Write some lyrics first.");
    const old = keepTimes && v && v.synced ? v.synced.map((l) => l.t) : [];
    lines = next;
    stamps = lines.map((_, i) => (keepTimes && old[i] != null ? old[i] : null));
    if (keepTimes && old.length) return drawReview();
    at = 0;
    ensurePlaying();
    P.seek(0);
    if (!P.player.playing) P.play();
    drawSync();
  }

  let listEl = null, rows = [];
  const drawSync = () => {
    mode = "sync";
    rows = lines.map((l, i) => h("div.lrc-row" + (l ? "" : ".gap"), h("span.lrc-stamp", stamps[i] != null ? lrcTime(stamps[i]).slice(1, -1) : "—"), h("span.lrc-text", l || "♪ (break)")));
    listEl = h("div.lrc-rows", { role: "list" }, rows);
    const tapB = h("button.btn.primary.lrc-tap", { type: "button", onclick: tap }, "Tap: line starts now");
    clear(body).append(
      h("p.muted.small", "Tap as each highlighted line begins. Space or Enter works too; Backspace goes back one line."),
      listEl,
      h("div.row.wrap",
        tapB,
        h("button.btn", { type: "button", onclick: back }, "Back a line"),
        h("button.btn.ghost", { type: "button", onclick: () => { stamps = stamps.map(() => null); at = 0; P.seek(0); P.play(); mark(); } }, "Restart"),
        h("span.grow"),
        h("button.btn.ghost", { type: "button", onclick: drawEdit }, "Edit words")));
    mark();
    requestAnimationFrame(() => tapB.focus());
    if (!keyOff) {
      const k = (e) => {
        if (mode !== "sync") return;
        if (e.key === " " || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); tap(); }
        else if (e.key === "Backspace") { e.preventDefault(); e.stopPropagation(); back(); }
      };
      document.addEventListener("keydown", k, true);
      keyOff = () => document.removeEventListener("keydown", k, true);
    }
  };
  const mark = () => {
    rows.forEach((r, i) => { r.classList.toggle("on", i === at); r.classList.toggle("done", stamps[i] != null && i < at); r.querySelector(".lrc-stamp").textContent = stamps[i] != null ? lrcTime(stamps[i]).slice(1, -1) : "—"; });
    const r = rows[at];
    if (r && listEl) listEl.scrollTo({ top: Math.max(0, r.offsetTop - listEl.clientHeight / 2), behavior: document.documentElement.hasAttribute("data-reducemotion") ? "auto" : "smooth" });
  };
  function tap() {
    if (at >= lines.length) return;
    stamps[at] = Math.max(0, P.times().time - reaction);
    at++;
    if (at >= lines.length) { drawReview(); return; }
    mark();
  }
  function back() {
    if (at <= 0) return;
    at--;
    stamps[at] = null;
    const prev = stamps.slice(0, at).filter((x) => x != null).pop() || 0;
    P.seek(Math.max(0, prev - 1));
    mark();
  }

  const drawReview = () => {
    mode = "review";
    if (keyOff) { keyOff(); keyOff = null; }
    const list = h("div.lrc-rows.review", lines.map((l, i) => {
      const stamp = h("button.lrc-stamp.linkish", { type: "button", title: "Play from here", onclick: () => { if (stamps[i] != null) { ensurePlaying(); P.seek(stamps[i]); P.play(); } } }, stamps[i] != null ? lrcTime(stamps[i]).slice(1, -1) : "—");
      const nudge = (d) => { if (stamps[i] == null) return; stamps[i] = Math.max(0, Math.round((stamps[i] + d) * 100) / 100); stamp.textContent = lrcTime(stamps[i]).slice(1, -1); };
      return h("div.lrc-row" + (l ? "" : ".gap"), stamp,
        h("button.icon-btn.sm", { type: "button", "aria-label": "Earlier", title: "0.1 s earlier", onclick: () => nudge(-0.1) }, "−"),
        h("button.icon-btn.sm", { type: "button", "aria-label": "Later", title: "0.1 s later", onclick: () => nudge(0.1) }, "+"),
        h("span.lrc-text", l || "♪"));
    }));
    const all = h("div.row.wrap",
      h("span.muted.small", "Shift everything:"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => { stamps = stamps.map((s) => (s == null ? s : Math.max(0, s - 0.25))); drawReview(); } }, "0.25 s earlier"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => { stamps = stamps.map((s) => (s == null ? s : s + 0.25)); drawReview(); } }, "0.25 s later"));
    clear(body).append(
      h("p.muted.small", `${stamps.filter((s) => s != null).length} of ${lines.length} lines timed. Tap a time to hear it; nudge with − / +.`),
      list, all,
      h("div.row.wrap",
        h("button.btn.primary", { type: "button", onclick: save }, h("span", { html: icon("check"), style: "display:contents" }), "Save"),
        h("button.btn", { type: "button", onclick: () => downloadBlob(new Blob([lrc()], { type: "text/plain" }), safe(`${t.artist ? t.artist + " - " : ""}${t.title}`) + ".lrc") }, h("span", { html: icon("download"), style: "display:contents" }), "Export .lrc"),
        h("button.btn.ghost", { type: "button", onclick: () => { at = Math.max(0, stamps.findIndex((s) => s == null)); if (at < 0) at = 0; ensurePlaying(); drawSync(); } }, "Re-tap"),
        h("button.btn.ghost", { type: "button", onclick: drawEdit }, "Edit words")));
  };
  const lrc = () => buildLRC(lines, stamps, { title: t.title, artist: t.artist, album: t.album });
  async function save() {
    const synced = parseLRC(lrc());
    if (!synced.length) return toast("Time at least one line first.");
    result = await saveOwnLyrics(t, { synced, plain: lines.filter(Boolean).join("\n"), instrumental: false, source: "Your timing" });
    toast("Synced lyrics saved on this device.");
    closeFn && closeFn();
  }

  drawEdit();
  return dialog({ title: "Lyrics editor", body, wide: true, onOpen: (_, c) => { closeFn = c; } }).then(() => { if (keyOff) keyOff(); return result; });
}

