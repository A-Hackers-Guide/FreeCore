// Studio → Video editor: a multi-clip timeline (trim, split, reorder, speed
// and speed ramps, crossfade / fade / wipe transitions, titles and lower
// thirds, background music with automatic ducking) exported on this device
// as a WebM (or MP4 where that's what the browser records). Projects are
// saved in this browser (freevideo.editor.projects); clips stay in My videos.
import { h, fmt, toast, dialog, confirmDialog, promptDialog, pickFiles, menu } from "../../core/core.js";
import { store } from "../ctx.js";
import * as local from "../local.js";
import * as T from "../timeline.js";
import { EditorEngine, mediaDuration, saveMusicFile, musicURL } from "../editor.js";
import { canRecord } from "../media.js";
import { objectURL } from "../safe.js";
import { emptyBox, vi, pageHead } from "../ui.js";
import { setPageKeys, comboOf } from "../pagekeys.js";
import { resultBox } from "./studio.js";

export const projects = T.makeProjects(store);
const accent = () => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#7a4dff";
const tc = (s) => { s = Math.max(0, s || 0); const m = Math.floor(s / 60), x = s - m * 60; return `${m}:${x < 10 ? "0" : ""}${x.toFixed(1)}`; };
const resolveSrc = async (src) => {
  if (src.startsWith("f")) { try { return await musicURL(src); } catch (e) { if (!(await local.get(src))) throw e; } }
  const rec = await local.get(src);
  if (!rec) throw new Error("This clip's video was removed from My videos.");
  return local.urlFor(rec);
};

/* ------------------------------------------------------- projects list */

export function editorListPage() {
  const root = h("div.page.editor-list");
  const list = h("div.list.ed-projects");
  const draw = () => {
    const l = projects.list();
    list.replaceChildren(...(l.length ? l.map((p) => h("div.item",
      h("a.meta", { href: `#/studio/edit/${p.id}` }, h("div.title", p.name),
        h("div.sub", [fmt.time(T.totalDuration(p)), `${p.clips.length} clip${p.clips.length === 1 ? "" : "s"}`, p.titles.length ? `${p.titles.length} title${p.titles.length === 1 ? "" : "s"}` : "", p.music ? "music" : "", "edited " + fmt.ago(p.updated)].filter(Boolean).join(" · "))),
      h("button.icon-btn", { type: "button", "aria-label": "More for " + p.name, title: "More", onclick: (e) => menu(e.currentTarget, [
        { label: "Rename…", icon: "edit", onclick: async () => { const n = await promptDialog("Rename project", { value: p.name, okLabel: "Rename" }); if (n && n.trim()) { projects.save({ ...p, name: n.trim().slice(0, 80) }); draw(); } } },
        { label: "Duplicate", icon: "add", onclick: () => { projects.save({ ...T.sanitizeProject(p), id: T.newId("ed"), name: p.name + " (copy)" }); draw(); } },
        { label: "Delete", icon: "delete", onclick: async () => { if (await confirmDialog("Delete this project?", `“${p.name}” will be removed. Your videos in My videos stay.`, "Delete", true)) { projects.remove(p.id); draw(); } } },
      ]) }, vi("more")))) : [emptyBox("movie", "No projects yet", "Put clips from My videos on a timeline, trim and split them, add titles, transitions and music, then export a new video. Everything happens on this device.",
        h("button.btn.primary", { type: "button", onclick: () => newProject() }, vi("add"), "Start a project"),
        h("a.btn.ghost", { href: "#/library" }, vi("folder"), "Add videos first"))]));
  };
  draw();
  root.append(pageHead("Video editor", h("a.btn.ghost.sm", { href: "#/studio" }, vi("back"), "Studio"),
    h("button.btn.primary.sm", { type: "button", onclick: () => newProject() }, vi("add"), "New project")), list);
  if (!canRecord()) root.append(h("p.muted.small", "This browser can't record video, so projects can be edited and previewed but not exported here."));
  return root;
}
export function newProject(name) {
  const p = projects.save(T.newProject({ name: name || "My video " + new Date().toLocaleDateString() }));
  location.hash = `/studio/edit/${p.id}`;
  return p;
}

/* ------------------------------------------------------------- editor */

export function editorPage({ id }) {
  let p = projects.get(id);
  if (!p) return h("div.page", emptyBox("warning", "Project not found", "It may have been deleted.", h("a.btn.primary", { href: "#/studio/edit" }, "All projects")));
  const root = h("div.page.editor");
  const canvas = h("canvas.ed-canvas", { width: p.w, height: p.h, "aria-label": "Preview" });
  const timeLbl = h("span.ed-time", "0:00.0 / 0:00.0");
  const playBtn = h("button.icon-btn.lg.fill", { type: "button", "aria-label": "Play", title: "Play / pause (Space)", onclick: () => eng.toggle() }, vi("play"));
  const inspector = h("div.ed-inspector");
  const tracks = h("div.ed-tracks");
  const playhead = h("div.ed-playhead");
  const scroller = h("div.ed-scroll", { tabindex: "0", "aria-label": "Timeline" }, tracks, playhead);
  const status = h("div.muted.small.ed-status");
  let sel = null; // { kind: "clip" | "title" | "music", id }
  let pps = 0;    // pixels per second (0 = fit)
  const undo = [], redo = [];
  const recs = new Map();

  const eng = new EditorEngine(p, {
    canvas, resolve: resolveSrc, accent: accent(),
    onTime: (t) => { timeLbl.textContent = `${tc(t)} / ${tc(eng.duration)}`; placeHead(t); },
    onState: (on) => { playBtn.replaceChildren(vi(on ? "pause" : "play")); playBtn.setAttribute("aria-label", on ? "Pause" : "Play"); },
  });

  // Every edit goes through here: saved, undoable, re-rendered.
  async function commit(next, { keepSel = true } = {}) {
    if (next === p) return;
    undo.push(p); if (undo.length > 100) undo.shift();
    redo.length = 0;
    p = projects.save(next);
    if (!keepSel) sel = null;
    if (sel && sel.kind === "clip" && !p.clips.some((c) => c.id === sel.id)) sel = null;
    if (sel && sel.kind === "title" && !p.titles.some((c) => c.id === sel.id)) sel = null;
    drawAll();
    await eng.setProject(p);
    warnMissing();
  }
  async function stepHistory(from, to) {
    if (!from.length) { toast("Nothing to " + (from === undo ? "undo" : "redo")); return; }
    to.push(p);
    p = projects.save(from.pop());
    drawAll();
    await eng.setProject(p);
  }

  /* ----------------------------------------------------------- header */
  const nameIn = h("input.input.ed-name", { value: p.name, "aria-label": "Project name", maxlength: "80", onchange: () => commit({ ...p, name: nameIn.value.trim() || "My video" }) });
  const sizeSel = h("select.input", { "aria-label": "Video size", onchange: () => { const [w, hh] = sizeSel.value.split("x").map(Number); commit({ ...p, w, h: hh }); } },
    Object.entries(T.SIZES).map(([k, l]) => h("option", { value: k, selected: k === `${p.w}x${p.h}` }, l)));
  const fpsSel = h("select.input", { "aria-label": "Frame rate", onchange: () => commit({ ...p, fps: +fpsSel.value }) }, [24, 25, 30, 60].map((f) => h("option", { value: String(f), selected: f === p.fps }, f + " fps")));
  const exportBtn = h("button.btn.primary", { type: "button", onclick: () => doExport() }, vi("download"), "Export");

  /* -------------------------------------------------------- transport */
  const tool = (icon, label, onclick, key) => h("button.btn.ghost.sm", { type: "button", title: key ? `${label} (${key})` : label, onclick }, vi(icon), h("span.ed-tl", label));
  const transport = h("div.row.wrap.ed-transport",
    playBtn, timeLbl,
    tool("prev", "Start", () => eng.seek(0), "Home"),
    tool("movie", "Split", () => split(), "S"),
    tool("textsize", "Title", () => addTitleAt(), "T"),
    tool("add", "Clips", () => addClips(), "A"),
    tool("music", "Music", () => musicDialog(), "M"),
    h("span.grow"),
    h("button.icon-btn", { type: "button", "aria-label": "Undo", title: "Undo (Ctrl+Z)", onclick: () => stepHistory(undo, redo) }, vi("history")),
    h("button.icon-btn", { type: "button", "aria-label": "Redo", title: "Redo (Ctrl+Shift+Z)", onclick: () => stepHistory(redo, undo) }, vi("refresh")),
    h("button.icon-btn", { type: "button", "aria-label": "Zoom out", title: "Zoom out (−)", onclick: () => zoom(1 / 1.5) }, vi("remove")),
    h("button.icon-btn", { type: "button", "aria-label": "Zoom in", title: "Zoom in (+)", onclick: () => zoom(1.5) }, vi("add")));

  function zoom(k) { const cur = curPPS(); pps = Math.max(2, Math.min(400, cur * k)); drawTracks(); }
  function curPPS() { const d = Math.max(5, eng.duration); return pps || Math.max(2, (scroller.clientWidth - 24) / d); }
  function placeHead(t) {
    const x = 12 + t * curPPS();
    playhead.style.transform = `translateX(${x}px)`;
    if (eng.playing) { const l = scroller.scrollLeft, w = scroller.clientWidth; if (x > l + w - 40 || x < l) scroller.scrollLeft = x - 40; }
  }

  /* ---------------------------------------------------------- tracks */
  function drawTracks() {
    const k = curPPS();
    const lay = T.layout(p);
    const D = Math.max(eng.duration, 5);
    const width = D * k + 60;
    const ruler = h("div.ed-ruler", { style: { width: width + "px" } });
    const stepS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((s) => s * k >= 60) || 600;
    for (let s = 0; s <= D; s += stepS) ruler.append(h("span", { style: { left: 12 + s * k + "px" } }, fmt.time(s)));
    const vtrack = h("div.ed-track.ed-vtrack", { style: { width: width + "px" }, "aria-label": "Video track" },
      ...lay.map((e) => {
        const c = e.clip;
        const rec = recs.get(c.src);
        const th = rec ? local.thumbURL(rec) : "";
        const b = h("button.ed-clip" + (sel && sel.kind === "clip" && sel.id === c.id ? ".on" : "") + (rec ? "" : ".missing"), {
          type: "button", style: { left: 12 + e.start * k + "px", width: Math.max(14, (e.end - e.start) * k) + "px", backgroundImage: th ? `url("${th}")` : "" },
          title: `${c.name || "Clip"} · ${fmt.time(e.end - e.start)}`, "aria-label": `Clip ${e.i + 1}: ${c.name || "video"}, ${fmt.time(e.end - e.start)}` + (T.clipSoundNote(c) ? ", silent at this speed" : ""),
          onclick: (ev) => { if (b._dragged) return; sel = { kind: "clip", id: c.id }; drawAll(); if (!eng.playing) eng.seek(Math.max(e.start, Math.min(eng.t, e.end - 0.05))); ev.stopPropagation(); } },
          h("span.ed-clip-n", c.name || "Clip"),
          c.speed !== 1 || c.speedEnd != null ? h("span.ed-badge", c.speedEnd != null ? `${c.speed}→${c.speedEnd}×` : c.speed + "×") : null,
          T.clipSoundNote(c) ? h("span.ed-badge.mute", { title: "No sound at this speed in most browsers", "aria-label": "silent at this speed" }, "🔇") : null,
          e.i > 0 && c.trans.type !== "cut" ? h("span.ed-trans", { title: T.TRANSITIONS[c.trans.type] }, c.trans.type === "crossfade" ? "⨯" : c.trans.type === "fade" ? "◐" : "▸") : null);
        dragReorder(b, c, k);
        return b;
      }));
    const ttrack = h("div.ed-track.ed-ttrack", { style: { width: width + "px" }, "aria-label": "Titles track" },
      ...p.titles.map((x) => {
        const b = h("button.ed-title" + (sel && sel.kind === "title" && sel.id === x.id ? ".on" : ""), { type: "button",
          style: { left: 12 + x.start * k + "px", width: Math.max(14, x.dur * k) + "px" }, title: x.text, "aria-label": `Title: ${x.text} at ${fmt.time(x.start)}`,
          onclick: (ev) => { if (b._dragged) return; sel = { kind: "title", id: x.id }; drawAll(); if (!eng.playing) eng.seek(x.start + Math.min(0.5, x.dur / 2)); ev.stopPropagation(); } }, vi("textsize"), h("span", x.text));
        dragTitle(b, x, k);
        return b;
      }));
    const mtrack = h("div.ed-track.ed-mtrack", { style: { width: width + "px" }, "aria-label": "Music track" },
      p.music ? h("button.ed-music" + (sel && sel.kind === "music" ? ".on" : ""), { type: "button", style: { left: "12px", width: Math.max(14, eng.duration * k) + "px" },
        onclick: (ev) => { sel = { kind: "music" }; drawAll(); ev.stopPropagation(); } }, vi("music"), h("span", p.music.name || "Music"), h("span.ed-badge", "ducks to " + Math.round(p.music.duck * 100) + "%"))
        : h("button.ed-music.empty", { type: "button", style: { left: "12px" }, onclick: () => musicDialog() }, vi("add"), "Add background music"));
    tracks.replaceChildren(ruler, vtrack, ttrack, mtrack);
    placeHead(eng.t);
  }
  // Click / drag on the timeline background moves the playhead.
  scroller.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".ed-clip, .ed-title, .ed-music")) return;
    const seekTo = (ev) => { const r = tracks.getBoundingClientRect(); eng.seek(Math.max(0, (ev.clientX - r.left - 12) / curPPS())); };
    if (eng.playing) eng.pause();
    seekTo(e);
    const mv = (ev) => seekTo(ev);
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up);
  });
  function dragReorder(b, c, k) {
    b.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const x0 = e.clientX; let moved = false; b._dragged = false;
      const mv = (ev) => { const dx = ev.clientX - x0; if (Math.abs(dx) > 6) { moved = true; b.classList.add("dragging"); b.style.transform = `translateX(${dx}px)`; } };
      const up = (ev) => {
        removeEventListener("pointermove", mv); removeEventListener("pointerup", up);
        b.classList.remove("dragging"); b.style.transform = "";
        if (!moved) return;
        b._dragged = true; setTimeout(() => { b._dragged = false; }, 50);
        const r = tracks.getBoundingClientRect();
        const t = (ev.clientX - r.left - 12) / k;
        const lay = T.layout(p);
        const from = p.clips.findIndex((x) => x.id === c.id);
        const j = lay.findIndex((x) => t < (x.start + x.end) / 2);
        // before clip j (indices shift by one once the dragged clip is taken out)
        const to = j < 0 ? lay.length - 1 : j > from ? j - 1 : j;
        if (to !== from) { sel = { kind: "clip", id: c.id }; commit(T.moveClip(p, c.id, to)); }
      };
      addEventListener("pointermove", mv); addEventListener("pointerup", up);
    });
  }
  function dragTitle(b, x, k) {
    b.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const x0 = e.clientX; let moved = false; b._dragged = false;
      const mv = (ev) => { const dx = ev.clientX - x0; if (Math.abs(dx) > 6) { moved = true; b.style.transform = `translateX(${dx}px)`; } };
      const up = (ev) => {
        removeEventListener("pointermove", mv); removeEventListener("pointerup", up);
        b.style.transform = "";
        if (!moved) return;
        b._dragged = true; setTimeout(() => { b._dragged = false; }, 50);
        sel = { kind: "title", id: x.id };
        commit(T.updateTitle(p, x.id, { start: Math.max(0, x.start + (ev.clientX - x0) / k) }));
      };
      addEventListener("pointermove", mv); addEventListener("pointerup", up);
    });
  }

  /* -------------------------------------------------------- inspector */
  const field = (label, input, hint) => h("label.field", h("span", label), input, hint ? h("span.muted.small", hint) : null);
  const numIn = (value, onchange, { step = 0.1, min = 0, max = 99999, label } = {}) => {
    const i = h("input.input.ed-num", { type: "number", step: String(step), min: String(min), max: String(max), value: String(Math.round(value * 1000) / 1000), "aria-label": label || "",
      onchange: () => { const v = parseFloat(i.value); if (Number.isFinite(v)) onchange(v); } });
    return i;
  };
  function drawInspector() {
    if (!sel) {
      inspector.replaceChildren(h("h3", "Project"),
        h("p.muted.small", `${p.clips.length} clip${p.clips.length === 1 ? "" : "s"} · ${fmt.time(eng.duration)} · ${p.w}×${p.h} · ${p.fps} fps`),
        h("div.row.wrap", field("Size", sizeSel), field("Frame rate", fpsSel)),
        h("p.muted.small", "Tap a clip, title or the music to edit it. Drag clips to reorder, drag titles to move them. Keys: Space play, S split, T title, Delete remove, ←/→ step, Ctrl+Z undo."));
      return;
    }
    if (sel.kind === "clip") {
      const c = p.clips.find((x) => x.id === sel.id);
      if (!c) { sel = null; drawInspector(); return; }
      const i = p.clips.indexOf(c);
      const lay = T.layout(p)[i];
      const ramp = c.speedEnd != null;
      const speedSel = (val, on) => h("select.input", { "aria-label": "Speed", onchange: (e) => on(+e.target.value) },
        [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4].map((s) => h("option", { value: String(s), selected: Math.abs(s - val) < 0.001 }, s === 1 ? "Normal (1×)" : s + "×")));
      const srcAtHead = () => { const loc = T.locate(p, eng.t); return loc && loc.clip.id === c.id ? c.in + T.srcOffsetAt(c, loc.u) : null; };
      inspector.replaceChildren(
        h("h3", `Clip ${i + 1}`, h("span.muted.small", " · " + (c.name || "video"))),
        h("p.muted.small", `On the timeline ${tc(lay.start)}–${tc(lay.end)} · uses ${tc(c.in)}–${tc(c.out)} of ${tc(c.srcDur)}`),
        h("div.row.wrap",
          field("Start in source", numIn(c.in, (v) => commit(T.trimClip(p, c.id, { in: v })), { max: c.srcDur, label: "Start in source (seconds)" })),
          field("End in source", numIn(c.out, (v) => commit(T.trimClip(p, c.id, { out: v })), { max: c.srcDur, label: "End in source (seconds)" }))),
        h("div.row.wrap",
          h("button.btn.ghost.sm", { type: "button", onclick: () => { const s = srcAtHead(); if (s == null) toast("Move the playhead into this clip first."); else commit(T.trimClip(p, c.id, { in: s })); } }, "Trim start to playhead"),
          h("button.btn.ghost.sm", { type: "button", onclick: () => { const s = srcAtHead(); if (s == null) toast("Move the playhead into this clip first."); else commit(T.trimClip(p, c.id, { out: s })); } }, "Trim end to playhead")),
        h("div.row.wrap",
          field(ramp ? "Speed at start" : "Speed", speedSel(c.speed, (v) => commit(T.setClip(p, c.id, { speed: v })))),
          ramp ? field("Speed at end", speedSel(c.speedEnd, (v) => commit(T.setClip(p, c.id, { speedEnd: v })))) : null,
          h("label.row.setting.ed-ramp", h("span", "Speed ramp"), h("span.switch", h("input", { type: "checkbox", checked: ramp, onchange: (e) => commit(T.setClip(p, c.id, { speedEnd: e.target.checked ? (c.speed === 1 ? 2 : 1) : null })) }), h("i")))),
        field("Clip volume", (() => { const r = h("input.range", { type: "range", min: "0", max: "2", step: "0.05", value: String(c.vol), "aria-label": "Clip volume", onchange: () => commit(T.setClip(p, c.id, { vol: +r.value })) }); return r; })(), Math.round(c.vol * 100) + "%"),
        T.clipSoundNote(c) ? h("p.ed-note", { role: "note" }, vi("warning"), T.clipSoundNote(c)) : null,
        i > 0 ? h("div.row.wrap",
          field("Transition from previous clip", h("select.input", { onchange: (e) => commit(T.setClip(p, c.id, { trans: { type: e.target.value } })) },
            Object.entries(T.TRANSITIONS).map(([k2, l]) => h("option", { value: k2, selected: k2 === c.trans.type }, l)))),
          c.trans.type !== "cut" ? field("Length (s)", numIn(c.trans.dur, (v) => commit(T.setClip(p, c.id, { trans: { dur: v } })), { min: 0.1, max: 5, label: "Transition length" })) : null) : null,
        h("div.row.wrap",
          h("button.btn.ghost.sm", { type: "button", disabled: i === 0, onclick: () => commit(T.moveClip(p, c.id, i - 1)) }, vi("back"), "Move left"),
          h("button.btn.ghost.sm", { type: "button", disabled: i === p.clips.length - 1, onclick: () => commit(T.moveClip(p, c.id, i + 1)) }, "Move right", vi("chevron")),
          h("button.btn.ghost.sm", { type: "button", onclick: () => commit(T.duplicateClip(p, c.id)) }, vi("add"), "Duplicate"),
          h("button.btn.ghost.sm.danger", { type: "button", onclick: () => commit(T.removeClip(p, c.id), { keepSel: false }) }, vi("delete"), "Remove")));
      return;
    }
    if (sel.kind === "title") {
      const x = p.titles.find((y) => y.id === sel.id);
      if (!x) { sel = null; drawInspector(); return; }
      const text = h("input.input", { value: x.text, maxlength: "120", "aria-label": "Title text", onchange: () => commit(T.updateTitle(p, x.id, { text: text.value })) });
      const sub = h("input.input", { value: x.sub, maxlength: "160", placeholder: "Optional second line", "aria-label": "Second line", onchange: () => commit(T.updateTitle(p, x.id, { sub: sub.value })) });
      inspector.replaceChildren(h("h3", "Title"),
        field("Text", text), field("Second line", sub),
        h("div.row.wrap",
          field("Style", h("select.input", { onchange: (e) => commit(T.updateTitle(p, x.id, { style: e.target.value })) }, Object.entries(T.TITLE_STYLES).map(([k2, l]) => h("option", { value: k2, selected: k2 === x.style }, l)))),
          field("Colour", h("input.input.ed-color", { type: "color", value: x.color, onchange: (e) => commit(T.updateTitle(p, x.id, { color: e.target.value })) }))),
        h("div.row.wrap",
          field("Starts at (s)", numIn(x.start, (v) => commit(T.updateTitle(p, x.id, { start: v })), { label: "Title start" })),
          field("Length (s)", numIn(x.dur, (v) => commit(T.updateTitle(p, x.id, { dur: v })), { min: 0.5, label: "Title length" }))),
        h("div.row.wrap",
          h("button.btn.ghost.sm", { type: "button", onclick: () => commit(T.updateTitle(p, x.id, { start: eng.t })) }, "Start at playhead"),
          h("button.btn.ghost.sm.danger", { type: "button", onclick: () => commit(T.removeTitle(p, x.id), { keepSel: false }) }, vi("delete"), "Remove")));
      return;
    }
    if (sel.kind === "music" && p.music) {
      const m = p.music;
      const rng = (label, key, val, fmtV) => { const r = h("input.range", { type: "range", min: "0", max: "1", step: "0.05", value: String(val), "aria-label": label, onchange: () => commit(T.setMusic(p, { ...m, [key]: +r.value })) }); return field(label, r, fmtV(val)); };
      inspector.replaceChildren(h("h3", "Background music"), h("p.muted.small", m.name + (m.srcDur ? " · " + fmt.time(m.srcDur) + (m.srcDur < eng.duration ? " (loops)" : "") : "")),
        rng("Music volume", "vol", m.vol, (v) => Math.round(v * 100) + "%"),
        rng("Level while clips have sound (ducking)", "duck", m.duck, (v) => Math.round(v * 100) + "% of the music volume"),
        field("Fade in / out (s)", numIn(m.fade, (v) => commit(T.setMusic(p, { ...m, fade: v })), { min: 0, max: 10, label: "Music fade" })),
        h("div.row.wrap", h("button.btn.ghost.sm", { type: "button", onclick: () => musicDialog() }, vi("music"), "Change"), h("button.btn.ghost.sm.danger", { type: "button", onclick: () => commit(T.setMusic(p, null), { keepSel: false }) }, vi("delete"), "Remove music")));
      return;
    }
    sel = null; drawInspector();
  }
  function drawAll() { drawTracks(); drawInspector(); }

  /* ---------------------------------------------------------- actions */
  function split() {
    if (eng.playing) eng.pause();
    const q = T.splitAt(p, eng.t);
    if (q === p) { toast("Move the playhead inside a clip (not at its very edge) to split."); return; }
    const loc = T.locate(q, eng.t);
    if (loc) sel = { kind: "clip", id: loc.clip.id };
    commit(q);
  }
  function addTitleAt() {
    if (eng.playing) eng.pause();
    const q = T.addTitle(p, { text: p.titles.length ? "New title" : p.name, start: eng.t, dur: 3, style: p.titles.length ? "lower" : "title" });
    sel = { kind: "title", id: q.titles.find((x) => !p.titles.some((y) => y.id === x.id)).id };
    commit(q);
  }
  async function durationOf(rec) {
    if (rec.duration > 0) return rec.duration;
    try { return await mediaDuration(await local.urlFor(rec)); } catch { return 0; }
  }
  async function addClips() {
    const all = (await local.list()).filter((r) => local.isAvailable(r));
    const picked = new Set();
    const listEl = h("div.list.ed-pick", all.length ? all.map((r) => {
      const cb = h("input", { type: "checkbox", "aria-label": "Add " + (r.title || r.name), onchange: () => { if (cb.checked) picked.add(r.id); else picked.delete(r.id); } });
      const th = local.thumbURL(r);
      return h("label.item", cb, h("div.thumb.wide", th ? h("img", { src: th, alt: "" }) : vi("movie")), h("div.meta", h("div.title", r.title || r.name), h("div.sub", [r.duration ? fmt.time(r.duration) : "", r.folder].filter(Boolean).join(" · "))));
    }) : [h("p.muted", "My videos is empty. Add videos from this device first.")]);
    const fromDevice = h("button.btn.ghost", { type: "button", onclick: async () => {
      const files = await pickFiles({ accept: "video/*", multiple: true });
      if (!files || !files.length) return;
      const res = await local.importFiles(files, { folder: "Editor", copy: true });
      close && close(res.added.map((r) => r.id));
    } }, vi("upload"), "From this device…");
    let close = null;
    const ids = await dialog({ title: "Add clips", wide: true, body: h("div.stack", h("p.muted.small", "Pick videos from My videos, in the order to add them. They're added at the end of the timeline."), listEl, fromDevice),
      onOpen: (_, c) => { close = c; }, actions: [{ label: "Cancel", value: null }, { label: "Add", primary: true, value: () => [...picked] }] });
    const list = typeof ids === "function" ? ids() : ids;
    if (!list || !list.length) return;
    status.textContent = "Adding clips…";
    let q = p;
    for (const vid of list) {
      const rec = await local.get(vid);
      if (!rec) continue;
      recs.set(rec.id, rec);
      const d = await durationOf(rec);
      if (!(d > 0)) { toast(`Couldn't read the length of “${rec.title || rec.name}”.`); continue; }
      q = T.addClip(q, T.newClip({ id: rec.id, name: rec.title || rec.name, duration: d }));
    }
    status.textContent = "";
    if (q !== p) { sel = { kind: "clip", id: q.clips[q.clips.length - 1].id }; commit(q); }
  }
  async function musicDialog() {
    const vids = (await local.list()).filter((r) => local.isAvailable(r));
    let close = null;
    const choose = async (src, name, url, temp = false) => {
      close && close();
      status.textContent = "Reading the music…";
      const d = await mediaDuration(url, "audio");
      if (temp) URL.revokeObjectURL(url); // only needed to read the length
      status.textContent = "";
      sel = { kind: "music" };
      commit(T.setMusic(p, { ...(p.music || { vol: 0.6, duck: 0.3, fade: 1.5 }), src, name, srcDur: d }));
    };
    const body = h("div.stack",
      h("p.muted.small", "Pick a song or sound file from this device (it's kept in this browser, not uploaded), or use the sound of one of your videos. The music gets quieter by itself whenever your clips have sound (ducking) and loops if it's shorter than the video."),
      h("button.btn.primary", { type: "button", onclick: async () => {
        const files = await pickFiles({ accept: "audio/*,.mp3,.m4a,.ogg,.opus,.wav,.flac,.aac" });
        if (!files || !files[0]) return;
        const f = await saveMusicFile(files[0]);
        await choose(f.id, f.name, objectURL(files[0]), true);
      } }, vi("music"), "Pick a music file…"),
      vids.length ? h("details", h("summary", "…or use the sound of a video"), h("div.list.ed-pick", vids.slice(0, 200).map((r) => h("button.item", { type: "button", onclick: async () => choose(r.id, r.title || r.name, await local.urlFor(r)) },
        h("div.meta", h("div.title", r.title || r.name), h("div.sub", r.duration ? fmt.time(r.duration) : "")))))) : null);
    dialog({ title: "Background music", body, onOpen: (_, c) => { close = c; } });
  }

  async function doExport() {
    if (!canRecord()) { toast("This browser can't record video, so it can't export."); return; }
    if (!p.clips.length) { toast("Add some clips first."); return; }
    const miss = eng.missing();
    if (miss.length) { toast(`${miss.length} clip${miss.length === 1 ? " is" : "s are"} missing a video. Remove ${miss.length === 1 ? "it" : "them"} or re-link the files in My videos.`); return; }
    const prog = h("progress", { max: 1, value: 0 });
    const info = h("p.muted.small", `Exporting plays the whole project once in real time (${fmt.time(eng.duration)}). Keep this tab open and visible.`);
    let job = null, closeDlg = null, finished = false;
    const body = h("div.stack", info, prog);
    const dlg = dialog({ title: "Exporting “" + p.name + "”", body, wide: true, onOpen: (_, c) => { closeDlg = c; }, actions: [{ label: "Cancel", value: "cancel" }] });
    dlg.then(() => { if (!finished && job) job.cancel(); });
    try {
      const msg = info.textContent;
      job = eng.exportVideo({ onProgress: (x, why) => { prog.value = x; info.textContent = why === "hidden" ? "Paused while this tab is hidden. It carries on when you come back." : msg; } });
      const out = await job.promise;
      finished = true;
      body.replaceChildren(resultBox(out.blob, p.name, { folder: "Edits", onDone: () => closeDlg && closeDlg() }));
      const actions = body.closest(".dialog") && body.closest(".dialog").querySelector(".actions");
      if (actions) actions.hidden = true;
    } catch (e) {
      if (e && e.code === "cancel") return;
      finished = true;
      body.replaceChildren(h("p", "Export failed: " + (e.message || e)));
    }
  }

  async function warnMissing() {
    const m = eng.missing();
    status.textContent = m.length ? `${m.length} clip${m.length === 1 ? "" : "s"} can't be played (the video was removed or needs re-linking in My videos).` : "";
  }

  /* --------------------------------------------------------------- keys */
  setPageKeys(root, (e) => {
    const c = comboOf(e);
    if (c === " " || c === "k") { eng.toggle(); return true; }
    if (c === "s") { split(); return true; }
    if (c === "t") { addTitleAt(); return true; }
    if (c === "a") { addClips(); return true; }
    if (c === "m") { musicDialog(); return true; }
    if (c === "home") { eng.seek(0); return true; }
    if (c === "end") { eng.seek(eng.duration); return true; }
    if (c === "arrowleft" || c === "arrowright") { if (eng.playing) eng.pause(); eng.seek(eng.t + (c === "arrowleft" ? -1 : 1) * (e.shiftKey ? 1 / p.fps : 1)); return true; }
    if (c === "shift+arrowleft" || c === "shift+arrowright") { if (eng.playing) eng.pause(); eng.seek(eng.t + (c.endsWith("left") ? -1 : 1) / p.fps); return true; }
    if (c === "delete" || c === "backspace") {
      if (sel && sel.kind === "clip") { commit(T.removeClip(p, sel.id), { keepSel: false }); return true; }
      if (sel && sel.kind === "title") { commit(T.removeTitle(p, sel.id), { keepSel: false }); return true; }
      return false;
    }
    if (c === "ctrl+z") { stepHistory(undo, redo); return true; }
    if (c === "ctrl+y" || (c === "ctrl+z" && e.shiftKey) || (e.key === "Z" && (e.ctrlKey || e.metaKey))) { stepHistory(redo, undo); return true; }
    if (c === "+" || c === "=") { zoom(1.5); return true; }
    if (c === "-") { zoom(1 / 1.5); return true; }
    if (c === "escape") { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); if (sel) { sel = null; drawAll(); } return true; }
    return false;
  });

  root.append(
    h("div.row.wrap.ed-head", h("a.icon-btn", { href: "#/studio/edit", "aria-label": "All projects", title: "All projects" }, vi("back")), nameIn, h("span.grow"), exportBtn),
    h("div.ed-main", h("div.ed-stage", h("div.ed-canvas-wrap", { style: { aspectRatio: `${p.w} / ${p.h}` } }, canvas), transport, status), inspector),
    scroller);
  // Stop media when the page goes away.
  const onHash = () => setTimeout(() => { if (!root.isConnected) { eng.destroy(); removeEventListener("hashchange", onHash); removeEventListener("resize", onResize); } }, 0);
  const onResize = () => { if (!pps) drawTracks(); };
  addEventListener("hashchange", onHash);
  addEventListener("resize", onResize);

  (async () => {
    for (const s of T.projectSources(p)) { const r = await local.get(s).catch(() => null); if (r) recs.set(s, r); }
    drawAll();
    await eng.prepare();
    await eng.seek(0);
    drawAll();
    warnMissing();
  })();
  drawAll();
  return root;
}
