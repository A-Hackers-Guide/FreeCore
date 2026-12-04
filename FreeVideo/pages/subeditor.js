// Studio → Subtitle editor for your own videos: create or fix SRT / WebVTT
// subtitles with tap-to-time (tap once when a line starts, again when it
// ends), split / merge / shift / stretch, reading-speed warnings, and save the
// result onto the video in My videos or download it. Drafts are kept in this
// browser (freevideo.subdraft.<id>). Optional auto-captions use the browser's
// ON-DEVICE speech recognition only, where the browser offers it.
import { h, fmt, toast, pickFiles, downloadBlob, confirmDialog, dialog } from "../../core/core.js";
import { store } from "../ctx.js";
import * as local from "../local.js";
import * as E from "../subedit.js";
import { parseTimestamp, readSubtitleFile } from "../subs.js";
import { emptyBox, vi, pageHead } from "../ui.js";
import { setPageKeys, comboOf } from "../pagekeys.js";

const ts = (s) => { const v = E.vttTime(s); return v.startsWith("00:") ? v.slice(3) : v; };
const draftKey = (id) => "subdraft." + id;

// On-device speech recognition (the browser's processLocally + audio track input). null when not offered.
export function onDeviceSpeech() {
  const SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
  if (!SR || typeof SR.available !== "function") return null;
  try { if (!("processLocally" in SR.prototype)) return null; } catch { return null; }
  return SR;
}

// Chooser when no video was given: your own videos.
export function subEditorPage(_, query) {
  if (query.v) return editorFor(query.v);
  const root = h("div.page.subed-list");
  const list = h("div.list");
  root.append(pageHead("Subtitle editor", h("a.btn.ghost.sm", { href: "#/studio" }, vi("back"), "Studio")),
    h("p.muted", "Pick one of your videos to write or fix its subtitles. Work in progress is saved in this browser as you type."), list);
  local.list().then((recs) => {
    const ok = recs.filter((r) => local.isAvailable(r));
    list.replaceChildren(...(ok.length ? ok.map((r) => h("a.item", { href: `#/studio/subs?v=${encodeURIComponent(r.id)}` },
      h("div.thumb.wide", local.thumbURL(r) ? h("img", { src: local.thumbURL(r), alt: "" }) : vi("movie")),
      h("div.meta", h("div.title", r.title || r.name), h("div.sub", [r.duration ? fmt.time(r.duration) : "", (r.subs || []).length ? `${r.subs.length} subtitle track${r.subs.length === 1 ? "" : "s"}` : "no subtitles", store.get(draftKey(r.id), null) ? "draft saved" : ""].filter(Boolean).join(" · "))))) :
      [emptyBox("subtitles", "No videos yet", "Add videos to My videos first.", h("a.btn.primary", { href: "#/library" }, "My videos"))]));
  });
  return root;
}

function editorFor(id) {
  const root = h("div.page.subed");
  const video = h("video.subed-video", { controls: true, playsInline: true, preload: "auto" });
  const overlay = h("div.subed-cue", { "aria-live": "off" });
  const list = h("div.subed-cues");
  const tapBtn = h("button.btn.primary.subed-tap", { type: "button", title: "Tap when a line starts, tap again when it ends (key T)", onclick: () => doTap() });
  const status = h("div.muted.small");
  let rec = null, cues = [], open = -1, selIdx = -1, dirty = false;
  const undo = [];

  const save = () => { store.set(draftKey(id), { cues, at: Date.now() }); dirty = true; };
  const set = (next, { sel = selIdx, keepOpen = false } = {}) => { undo.push(cues); if (undo.length > 100) undo.shift(); cues = next; if (!keepOpen) open = -1; selIdx = sel; save(); draw(); };

  function drawTap() {
    tapBtn.replaceChildren(vi(open >= 0 ? "stop" : "record"), open >= 0 ? `Tap: end line ${open + 1}` : "Tap: start a line");
    tapBtn.classList.toggle("open", open >= 0);
  }
  function doTap() {
    const r = E.tap(cues, video.currentTime, open);
    undo.push(cues);
    cues = r.cues; open = r.open; selIdx = r.index;
    if (video.paused && open >= 0) video.play().catch(() => {});
    save(); draw();
    if (r.open < 0) { const ta = list.querySelector(`[data-i="${r.index}"] textarea`); if (ta && !ta.value) { video.pause(); ta.focus(); } }
  }

  function row(c, i, issues) {
    const tIn = (val, key) => {
      const inp = h("input.input.subed-t", { value: ts(val), "aria-label": `${key === "start" ? "Start" : "End"} of line ${i + 1}`, inputmode: "decimal",
        onchange: () => { const t = parseTimestamp(inp.value.includes(":") ? inp.value : "0:" + inp.value); if (Number.isFinite(t)) { const r = E.setCue(cues, i, { [key]: t }); set(r.cues, { sel: r.index }); } else inp.value = ts(val); } });
      return inp;
    };
    const ta = h("textarea.input.subed-text", { rows: 2, value: c.text, placeholder: "What's said…", "aria-label": `Text of line ${i + 1}`,
      oninput: () => { cues[i] = { ...cues[i], text: ta.value }; save(); markIssues(); },
      onfocus: () => { selIdx = i; highlight(); },
      onkeydown: (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); ta.blur(); video.play().catch(() => {}); } } });
    const b = (icon, label, fn) => h("button.icon-btn.sm", { type: "button", title: label, "aria-label": label, onclick: fn }, vi(icon));
    return h("div.subed-row" + (i === selIdx ? ".on" : ""), { "data-i": String(i) },
      h("div.subed-n", String(i + 1)),
      h("div.subed-times",
        h("div.row", tIn(c.start, "start"), b("today", "Start at the current time", () => { const r = E.setCue(cues, i, { start: video.currentTime }); set(r.cues, { sel: r.index }); })),
        h("div.row", tIn(c.end, "end"), b("today", "End at the current time", () => { const r = E.setCue(cues, i, { end: Math.max(cues[i].start + E.MIN_CUE, video.currentTime) }); set(r.cues, { sel: r.index }); }))),
      h("div.subed-body", ta, h("div.row.wrap.subed-tools",
        b("play", "Play this line", () => { video.currentTime = c.start; video.play().catch(() => {}); }),
        b("movie", "Split in two", () => set(E.splitCue(cues, i), { sel: i })),
        i < cues.length - 1 ? b("playlistAdd", "Merge with the next line", () => set(E.mergeCues(cues, i), { sel: i })) : null,
        b("delete", "Delete line", () => set(E.removeCue(cues, i), { sel: Math.min(i, cues.length - 2) })),
        h("span.subed-cps.muted.small", E.cps(c) ? E.cps(c) + " chars/s" : ""),
        ...issues.map((x) => h("span.badge.subed-issue", { title: x.kind === "fast" ? "Hard to read in time: shorten it or show it longer" : x.kind === "overlap" ? "Overlaps the next line" : "No text" }, x.kind === "fast" ? "too fast" : x.kind)))));
  }
  function markIssues() {
    const lint = E.lint(cues);
    list.querySelectorAll(".subed-row").forEach((r) => {
      const i = +r.dataset.i;
      const has = lint.filter((x) => x.i === i);
      r.classList.toggle("warn", has.length > 0);
      const cps = r.querySelector(".subed-cps");
      if (cps) cps.textContent = cues[i] && E.cps(cues[i]) ? E.cps(cues[i]) + " chars/s" : "";
    });
  }
  function draw() {
    const lint = E.lint(cues);
    list.replaceChildren(...(cues.length ? cues.map((c, i) => row(c, i, lint.filter((x) => x.i === i))) :
      [h("p.muted.subed-empty", "No lines yet. Play the video and press “Tap: start a line” (or T) when someone starts talking, again when they stop, then type what was said. Or open an existing SRT / VTT file.")]));
    markIssues();
    drawTap();
    status.textContent = `${cues.length} line${cues.length === 1 ? "" : "s"}` + (lint.length ? ` · ${lint.length} to check` : "") + (dirty ? " · draft saved in this browser" : "");
    tick(true);
  }
  function highlight() {
    list.querySelectorAll(".subed-row").forEach((r) => r.classList.toggle("on", +r.dataset.i === selIdx));
  }
  let lastActive = -2;
  function tick(force = false) {
    const i = E.cueIndexAt(cues, video.currentTime);
    if (i === lastActive && !force) return;
    lastActive = i;
    overlay.textContent = i >= 0 ? cues[i].text : "";
    overlay.hidden = i < 0 || !cues[i].text;
    list.querySelectorAll(".subed-row.now").forEach((r) => r.classList.remove("now"));
    const el = i >= 0 && list.querySelector(`[data-i="${i}"]`);
    if (el) { el.classList.add("now"); if (!video.paused && !list.contains(document.activeElement)) el.scrollIntoView({ block: "nearest" }); }
  }
  video.addEventListener("timeupdate", () => tick());
  video.addEventListener("seeked", () => tick(true));

  const fileName = (ext) => `${(rec && (rec.title || rec.name) || "subtitles").replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|]+/g, " ").trim()}.${ext}`;
  async function openFile() {
    const files = await pickFiles({ accept: ".srt,.vtt,.ass,.ssa,text/vtt" });
    if (!files || !files[0]) return;
    const next = E.fromText(await readSubtitleFile(files[0]), files[0].name);
    if (!next.length) { toast("No subtitle lines found in that file."); return; }
    if (cues.length && !(await confirmDialog("Replace the current lines?", `The ${cues.length} lines you have now will be replaced by ${next.length} from “${files[0].name}”. (Undo brings them back.)`, "Replace"))) return;
    set(next, { sel: 0 });
  }
  async function loadTrack() {
    const subs = (rec && rec.subs) || [];
    if (!subs.length) { openFile(); return; }
    const pick = await dialog({ title: "Edit which subtitles?", body: h("p.muted.small", "Start from a subtitle track this video already has, or open a file."),
      actions: [...subs.map((s, i) => ({ label: s.label || s.name || "Track " + (i + 1), value: i })), { label: "Open a file…", value: "file" }, { label: "Cancel", value: null }] });
    if (pick === "file") { openFile(); return; }
    if (pick == null) return;
    set(E.fromText(subs[pick].vtt, "x.vtt"), { sel: 0 });
  }
  async function saveToVideo() {
    if (!cues.length) { toast("Nothing to save yet."); return; }
    const lang = (navigator.language || "en").split("-")[0];
    const name = fileName(`${lang}.edited.vtt`);
    await local.addSubtitle(id, new File([E.toVTT(cues, { header: "Made with FreeVideo" })], name, { type: "text/vtt" }));
    rec = await local.get(id);
    toast("Saved on the video: choose it under Subtitles in the player");
    store.remove(draftKey(id)); dirty = false; draw();
  }
  function tools() {
    const shiftIn = h("input.input", { type: "number", step: "0.1", value: "0.5", "aria-label": "Seconds" });
    return h("details.subed-more", h("summary", "Timing tools"),
      h("div.row.wrap",
        h("label.field", h("span", "Shift by (s)"), shiftIn),
        h("button.btn.ghost.sm", { type: "button", onclick: () => set(E.shiftCues(cues, -(+shiftIn.value || 0))) }, "All earlier"),
        h("button.btn.ghost.sm", { type: "button", onclick: () => set(E.shiftCues(cues, +shiftIn.value || 0)) }, "All later"),
        h("button.btn.ghost.sm", { type: "button", disabled: selIdx < 0, onclick: () => set(E.shiftCues(cues, +shiftIn.value || 0, Math.max(0, selIdx))) }, "Selected line onwards later")),
      h("div.row.wrap",
        h("button.btn.ghost.sm", { type: "button", onclick: () => set(E.fixOverlaps(cues)) }, "Fix overlaps"),
        h("button.btn.ghost.sm", { type: "button", onclick: () => stretchDialog() }, "Stretch to fit (drift)…")),
      h("p.muted.small", "Drift (subtitles get later and later): play to the first line, Stretch → set it, then the last line, and every line in between is re-timed."));
  }
  async function stretchDialog() {
    if (cues.length < 2) { toast("Needs at least two lines."); return; }
    const a = 0, b = cues.length - 1;
    const ok = await confirmDialog("Stretch to fit", `Line 1 will start at ${ts(cues[a].start)} → now (${ts(video.currentTime)})?\nUse this when the video is at the moment line 1 is spoken. You'll then set the last line the same way.`, "Set line 1 here");
    if (!ok) return;
    const ta = video.currentTime;
    const ok2 = await confirmDialog("Now the last line", `Play to where the last line (“${cues[b].text.slice(0, 40)}”) is spoken, then press Set.`, "Set last line here");
    if (!ok2) return;
    set(E.retime(cues, a, ta, b, video.currentTime));
  }
  async function autoCaptions() {
    const SR = onDeviceSpeech();
    if (!SR) return;
    const lang = navigator.language || "en-US";
    let state = "unavailable";
    try { state = await SR.available({ langs: [lang], processLocally: true }); } catch {}
    if (state === "downloadable" || state === "downloading") {
      if (!(await confirmDialog("Download speech recognition?", `Your browser can recognise ${lang} speech on this device after a one-time download by the browser. Audio never leaves the device.`, "Download"))) return;
      try { await SR.install({ langs: [lang], processLocally: true }); state = "available"; } catch { state = "unavailable"; }
    }
    if (state !== "available") { toast("On-device speech recognition isn't available for " + lang + " in this browser."); return; }
    let track = null;
    try { const st = (video.captureStream || video.mozCaptureStream).call(video); track = st.getAudioTracks()[0]; } catch {}
    if (!track) { toast("Play the video first so its sound can be read."); return; }
    const r = new SR();
    r.lang = lang; r.continuous = true; r.interimResults = false; r.processLocally = true;
    let from = video.currentTime;
    const added = [];
    r.onresult = (e) => {
      for (let k = e.resultIndex; k < e.results.length; k++) {
        if (!e.results[k].isFinal) continue;
        const text = e.results[k][0].transcript.trim();
        if (!text) continue;
        const end = video.currentTime;
        added.push({ start: Math.max(0, Math.min(from, end - 0.5)), end: Math.max(end, from + E.MIN_CUE), text });
        from = end;
        status.textContent = `Auto-captions: ${added.length} lines so far (rough timing; fix them afterwards)`;
      }
    };
    r.onend = () => { if (added.length) set(E.fixOverlaps([...cues, ...added])); toast(added.length ? `Added ${added.length} auto-caption lines` : "No speech recognised"); };
    r.onerror = (e) => toast("Speech recognition stopped: " + (e.error || "error"));
    video.addEventListener("pause", () => { try { r.stop(); } catch {} }, { once: true });
    try { r.start(track); video.play().catch(() => {}); toast("Listening on this device… pause the video to stop"); } catch (e) { toast("Couldn't start: " + (e.message || e)); }
  }

  setPageKeys(root, (e) => {
    const c = comboOf(e);
    if (c === "t" || c === "enter") { if (c === "enter" && document.activeElement && document.activeElement.closest && document.activeElement.closest("button, a")) return false; doTap(); return true; }
    if (c === " " || c === "k") { if (video.paused) video.play().catch(() => {}); else video.pause(); return true; }
    if (c === "arrowleft" || c === "j") { video.currentTime = Math.max(0, video.currentTime - 2); return true; }
    if (c === "arrowright" || c === "l") { video.currentTime = video.currentTime + 2; return true; }
    if (c === "n") { const r = E.insertCue(cues, video.currentTime); set(r.cues, { sel: r.index }); const ta = list.querySelector(`[data-i="${r.index}"] textarea`); if (ta) { video.pause(); ta.focus(); } return true; }
    if (c === "ctrl+z") { if (undo.length) { cues = undo.pop(); open = -1; save(); draw(); } return true; }
    if (c === "escape") { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); return true; }
    return false;
  });

  root.append(pageHead("Subtitle editor", h("a.btn.ghost.sm", { href: "#/studio/subs" }, vi("back"), "Videos")));
  local.get(id).then(async (r) => {
    rec = r;
    if (!r) { root.append(emptyBox("warning", "Video not found", "It may have been removed from My videos.")); return; }
    try { video.src = await local.urlFor(r); } catch (e) { root.append(emptyBox("lock", "Can't open the video", e.message || String(e), h("a.btn.primary", { href: `#/item/local/${encodeURIComponent(id)}` }, "Open details"))); return; }
    const draft = store.get(draftKey(id), null);
    if (draft && Array.isArray(draft.cues)) { cues = E.normalize(draft.cues); dirty = true; status.textContent = "Draft restored"; }
    const SR = onDeviceSpeech();
    root.append(
      h("h2.subed-title", r.title || r.name),
      h("div.subed-main",
        h("div.subed-stage", h("div.subed-vwrap", video, overlay), h("div.row.wrap.center.subed-bar", tapBtn,
          h("button.btn.ghost", { type: "button", title: "New line at the current time (N)", onclick: () => { const x = E.insertCue(cues, video.currentTime); set(x.cues, { sel: x.index }); } }, vi("add"), "New line")),
          h("p.muted.small", "Keys: T or Enter tap · Space play/pause · ←/→ 2 s · N new line · Ctrl+Enter (in text) done, keep playing · Ctrl+Z undo"),
          tools(),
          h("div.row.wrap",
            h("button.btn.ghost.sm", { type: "button", onclick: () => loadTrack() }, vi("upload"), "Open subtitles…"),
            h("button.btn.ghost.sm", { type: "button", onclick: () => downloadBlob(new Blob([E.toSRT(cues)], { type: "application/x-subrip" }), fileName("srt")) }, vi("download"), "SRT"),
            h("button.btn.ghost.sm", { type: "button", onclick: () => downloadBlob(new Blob([E.toVTT(cues)], { type: "text/vtt" }), fileName("vtt")) }, vi("download"), "VTT"),
            h("button.btn.primary.sm", { type: "button", onclick: () => saveToVideo() }, vi("check"), "Save on this video"),
            SR ? h("button.btn.ghost.sm", { type: "button", title: "Uses your browser's on-device speech recognition; nothing is uploaded", onclick: () => autoCaptions() }, vi("mic"), "Auto-captions (on device)") : null,
            h("button.btn.ghost.sm.danger", { type: "button", onclick: async () => { if (cues.length && await confirmDialog("Start over?", "All lines in this draft will be removed (Undo brings them back).", "Clear", true)) set([]); } }, vi("delete"), "Clear")),
          status),
        list));
    draw();
  });
  return root;
}
