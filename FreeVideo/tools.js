// Player power tools: bookmarks with thumbnails, a chapter editor, automatic
// chapters from scene changes, a screenshot burst (contact sheet PNG), the
// 360° view, the loudness normaliser and shortcuts to the subtitle editor and
// diary. Pixel tools need CORS-clean video (your own files, downloads,
// Commons, NASA, PeerTube); everything runs on this device.
import { h, fmt, toast, dialog, downloadBlob, confirmDialog } from "../core/core.js";
import { S } from "./ctx.js";
import { sourceVideo, seek, fitSize } from "./media.js";
import { frameDiff, detectScenes, scenesToChapters, samplePlan, sheetGrid } from "./scenes.js";
import { chaptersFromText, hms } from "./learn.js";
import { toggle360, is360On } from "./vr360.js";
import { vi } from "./ui.js";

const fileSafe = (s) => String(s || "video").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 60);
const pixelsOK = (player) => player.canClip();
const srcURL = (player) => { const q = player.media.qualities[player.qi]; return q && q.url; };

// A small JPEG of the current frame (null when the host doesn't allow reading pixels).
export function thumbOf(video, w = 160) {
  try {
    if (!video.videoWidth) return null;
    const s = fitSize(video.videoWidth, video.videoHeight, w);
    const c = document.createElement("canvas"); c.width = s.w; c.height = s.h;
    c.getContext("2d").drawImage(video, 0, 0, s.w, s.h);
    const d = c.toDataURL("image/jpeg", 0.6);
    return d.length < 12000 ? d : c.toDataURL("image/jpeg", 0.4);
  } catch { return null; }
}

/* -------------------------------------------------------------- bookmarks */

export function bookmarkHere(player) {
  const m = player.media;
  if (!m || !m.key || !player.o.marks) return;
  const t = player.time;
  const thumb = thumbOf(player.v) || "";
  player.o.marks.addMarker(m.key, t, "", thumb);
  player.drawTicks && player.drawTicks();
  player.flash("bookmark", "Bookmarked " + fmt.time(t) + (thumb ? "" : " (no picture: the host doesn't share pixels)"));
}

/* ---------------------------------------------------------- chapter editor */

export function chapterEditor(player) {
  const m = player.media;
  if (!m || !m.key) return;
  let list = S.marks.markers(m.key).map((x) => ({ ...x }));
  const fromSource = (m.chapters || []).filter((c) => !c.marker);
  const body = h("div.stack.chap-ed");
  const parseT = (s) => { const p = String(s).trim().split(":").map(Number); return p.some((x) => !Number.isFinite(x)) ? NaN : p.reduce((a, x) => a * 60 + x, 0); };
  function draw() {
    list.sort((a, b) => a.start - b.start);
    body.replaceChildren(
      h("p.muted.small", "Your chapters and bookmarks for this video (only on this device). Titles show on the seek bar and in Chapters; Shift+←/→ jumps between them."),
      h("div.list.chap-list", list.length ? list.map((c, i) => {
        const ti = h("input.input.chap-time", { value: hms(c.start), "aria-label": "Time", inputmode: "numeric", onkeydown: (e) => e.stopPropagation(), onchange: () => { const t = parseT(ti.value); if (Number.isFinite(t) && t >= 0) { c.start = t; draw(); } else ti.value = hms(c.start); } });
        const nm = h("input.input.grow", { value: c.title || "", placeholder: "Chapter " + (i + 1), maxlength: "80", "aria-label": "Title", onkeydown: (e) => e.stopPropagation(), oninput: () => { c.title = nm.value; } });
        return h("div.item.chap-row", c.thumb ? h("img.chap-thumb", { src: c.thumb, alt: "" }) : h("span.chap-thumb", vi("bookmark")), ti, nm,
          h("button.icon-btn.sm", { type: "button", "aria-label": "Go there", title: "Go there", onclick: () => player.seekTo(c.start) }, vi("play")),
          h("button.icon-btn.sm", { type: "button", "aria-label": "Delete", title: "Delete", onclick: () => { list.splice(i, 1); draw(); } }, vi("delete")));
      }) : [h("p.muted", "No chapters yet.")]),
      h("div.row.wrap",
        h("button.btn.ghost.sm", { type: "button", onclick: () => { list.push({ start: Math.round(player.time * 10) / 10, title: "", thumb: thumbOf(player.v) || undefined }); draw(); } }, vi("add"), "Add at " + fmt.time(player.time)),
        fromSource.length ? h("button.btn.ghost.sm", { type: "button", onclick: () => { for (const c of fromSource) if (!list.some((x) => Math.abs(x.start - c.start) < 1)) list.push({ start: c.start, title: c.title || "" }); draw(); } }, "Copy the video's own chapters") : null,
        h("button.btn.ghost.sm", { type: "button", onclick: () => pasteDialog() }, "Paste chapter list…"),
        h("button.btn.ghost.sm", { type: "button", onclick: () => { const txt = list.map((c, i) => `${hms(c.start)} ${c.title || "Chapter " + (i + 1)}`).join("\n"); navigator.clipboard && navigator.clipboard.writeText(txt).then(() => toast("Chapter list copied"), () => downloadBlob(new Blob([txt], { type: "text/plain" }), fileSafe(m.title) + " chapters.txt")); } }, "Copy as text")));
  }
  async function pasteDialog() {
    const ta = h("textarea.input", { rows: 8, placeholder: "0:00 Intro\n1:23 The heist\n12:05 Credits", onkeydown: (e) => e.stopPropagation() });
    const v = await dialog({ title: "Paste chapters", body: h("div.stack", h("p.muted.small", "One per line: a time then a title (the format video descriptions often use)."), ta), actions: [{ label: "Cancel", value: null }, { label: "Add", primary: true, value: () => ta.value }] });
    if (!v) return;
    const ch = chaptersFromText(v);
    if (!ch.length) { toast("No “0:00 Title” lines found."); return; }
    for (const c of ch) if (!list.some((x) => Math.abs(x.start - c.start) < 1)) list.push({ start: c.start, title: c.title });
    draw();
  }
  draw();
  dialog({ title: "Chapter editor", body, wide: true, actions: [{ label: "Cancel", value: null }, { label: "Save", primary: true, value: "save" }] }).then((v) => {
    if (v !== "save") return;
    S.marks.setMarkers(m.key, list);
    player.drawTicks && player.drawTicks();
    toast(list.length ? `Saved ${list.length} chapter${list.length === 1 ? "" : "s"}` : "Chapters removed");
  });
}

/* --------------------------------------------------------- auto chapters */

// Samples small frames every second or so, finds scene cuts, offers them as chapters.
export function autoChapters(player) {
  const m = player.media;
  if (!pixelsOK(player)) { toast("Automatic chapters need the video's pixels: they work for your own videos, downloads, Commons, NASA and PeerTube."); return; }
  const dur = player.duration;
  if (!(dur > 5)) { toast("Wait until the video has loaded."); return; }
  let cancelled = false;
  const prog = h("progress", { max: 1, value: 0 });
  const status = h("p.muted.small", "Looking for scene changes…");
  const body = h("div.stack", status, prog);
  const sens = { minGap: dur > 1800 ? 60 : dur > 600 ? 30 : dur > 120 ? 10 : 4 };
  let closeDlg = null;
  const done = dialog({ title: "Automatic chapters", body, wide: true, actions: [{ label: "Close", value: null }], onOpen: (_, c) => { closeDlg = c; } });
  done.then((v) => { if (v !== "save") cancelled = true; });
  (async () => {
    let src;
    try {
      src = await sourceVideo(srcURL(player), { cors: !m.local });
      const W = 64, H = 36;
      const c = document.createElement("canvas"); c.width = W; c.height = H;
      const g = c.getContext("2d", { willReadFrequently: true });
      const times = samplePlan(dur, { step: dur > 3600 ? 4 : dur > 900 ? 2 : 1, maxSamples: 900 });
      const diffs = [], thumbs = new Map();
      let prev = null;
      const t0 = performance.now();
      for (let i = 0; i < times.length; i++) {
        if (cancelled) return;
        await seek(src.v, times[i]);
        g.drawImage(src.v, 0, 0, W, H);
        const cur = g.getImageData(0, 0, W, H).data;
        diffs.push(prev ? frameDiff(prev, cur) : 0);
        prev = cur;
        prog.value = (i + 1) / times.length;
        if (i % 10 === 0) { const el = (performance.now() - t0) / 1000; const left = (el / (i + 1)) * (times.length - i - 1); status.textContent = `Looking for scene changes… ${Math.round(prog.value * 100)}% · about ${fmt.duration(left)} left`; }
      }
      const cuts = detectScenes(diffs, times, sens);
      const ch = scenesToChapters(cuts, dur);
      // thumbnails for the result
      const tc = document.createElement("canvas");
      for (const x of ch) { if (cancelled) return; await seek(src.v, x.start + 0.5); const s = fitSize(src.v.videoWidth, src.v.videoHeight, 160); tc.width = s.w; tc.height = s.h; tc.getContext("2d").drawImage(src.v, 0, 0, s.w, s.h); thumbs.set(x.start, tc.toDataURL("image/jpeg", 0.6)); }
      if (cancelled) return;
      if (ch.length < 2) { body.replaceChildren(h("p", "No clear scene changes found. Try the chapter editor to add your own.")); return; }
      body.replaceChildren(h("p.muted.small", `Found ${ch.length} scenes. Rename them in the chapter editor afterwards.`),
        h("div.scene-grid", ch.map((x) => h("button.scene", { type: "button", onclick: () => player.seekTo(x.start) }, h("img", { src: thumbs.get(x.start), alt: "" }), h("span", `${x.title} · ${fmt.time(x.start)}`)))),
        h("div.row.wrap",
          h("button.btn.primary", { type: "button", onclick: async () => {
            const existing = S.marks.markers(m.key);
            const keep = existing.length && await confirmDialog("Keep your existing chapters?", `This video already has ${existing.length} of your chapters or bookmarks.`, "Keep them too") ? existing : [];
            S.marks.setMarkers(m.key, [...keep, ...ch.filter((x) => !keep.some((k) => Math.abs(k.start - x.start) < 2)).map((x) => ({ ...x, thumb: thumbs.get(x.start) }))]);
            player.drawTicks && player.drawTicks();
            toast("Chapters saved");
            closeDlg && closeDlg("save");
          } }, vi("check"), "Use as chapters")));
    } catch (e) {
      body.replaceChildren(h("p", "Couldn't analyse this video: " + (e.message || e)));
    } finally { if (src) src.close(); }
  })();
}

/* ---------------------------------------------------- screenshot burst */

// Frames every `gap` seconds from now -> one contact-sheet PNG (plus the frames on request).
export async function burst(player, { n = 9, gap = 0.5 } = {}) {
  if (!pixelsOK(player)) { toast("Burst needs the video's pixels: it works for your own videos, downloads, Commons, NASA and PeerTube."); return; }
  const m = player.media;
  const at = player.time;
  player.flash("camera", `Burst: ${n} frames…`, 1500);
  let src;
  try {
    src = await sourceVideo(srcURL(player), { cors: !m.local });
    const v = src.v;
    const aspect = (v.videoWidth / v.videoHeight) || 16 / 9;
    const grid = sheetGrid(n, aspect, Math.min(480, v.videoWidth || 480));
    const c = document.createElement("canvas"); c.width = grid.w; c.height = grid.h + 40;
    const g = c.getContext("2d");
    g.fillStyle = "#111"; g.fillRect(0, 0, c.width, c.height);
    const full = [];
    for (let i = 0; i < n; i++) {
      const t = Math.min(player.duration - 0.05, at + i * gap);
      await seek(v, t);
      const x = (i % grid.cols) * grid.cw, y = Math.floor(i / grid.cols) * grid.ch;
      g.drawImage(v, x, y, grid.cw, grid.ch);
      g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(x + 6, y + grid.ch - 26, 74, 20);
      g.fillStyle = "#fff"; g.font = "600 13px system-ui, sans-serif"; g.fillText(hms(t) + "." + String(Math.round((t % 1) * 10)), x + 10, y + grid.ch - 11);
      const fc = document.createElement("canvas"); fc.width = v.videoWidth; fc.height = v.videoHeight; fc.getContext("2d").drawImage(v, 0, 0);
      full.push({ t, c: fc });
    }
    g.fillStyle = "#ccc"; g.font = "600 16px system-ui, sans-serif"; g.fillText(`${m.title || "Video"} · ${n} frames from ${hms(at)} every ${gap}s`, 12, grid.h + 26, c.width - 24);
    const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("empty"))), "image/png"));
    const url = URL.createObjectURL(blob);
    const v2 = await dialog({ title: "Screenshot burst", wide: true, body: h("div.stack", h("img.result-media", { src: url, alt: "Contact sheet" }), h("p.muted.small", `${n} frames, ${gap} s apart, starting at ${hms(at)}.`)),
      actions: [{ label: "Close", value: null }, { label: "Save each frame (PNG)", value: "each" }, { label: "Save contact sheet", primary: true, value: "sheet" }] });
    if (v2 === "sheet") downloadBlob(blob, `${fileSafe(m.title)} burst ${hms(at).replace(/:/g, "-")}.png`);
    if (v2 === "each") for (const f of full) { const b = await new Promise((r) => f.c.toBlob(r, "image/png")); if (b) downloadBlob(b, `${fileSafe(m.title)} ${hms(f.t).replace(/:/g, "-")}.${String(Math.round((f.t % 1) * 10))}.png`); await new Promise((r) => setTimeout(r, 150)); }
    URL.revokeObjectURL(url);
  } catch (e) {
    toast("Couldn't take the burst: " + (e.message || e));
  } finally { if (src) src.close(); }
}

/* ---------------------------------------------------------- tools menu */

export function toolsDialog(player, r) {
  const m = player.media;
  const px = pixelsOK(player);
  const localId = m.local && m.key && m.key.startsWith("local:") ? m.key.slice(6) : "";
  const item = (icon, title, sub, fn, disabled = false) => h("button.item.tool-item", { type: "button", disabled, onclick: () => { close && close(); fn(); } },
    h("div.thumb", vi(icon)), h("div.meta", h("div.title", title), h("div.sub", sub)));
  let close = null;
  const body = h("div.list.tools-list",
    item("bookmark", "Bookmark this moment", "A marker with a thumbnail at " + fmt.time(player.time) + " (key X)", () => bookmarkHere(player)),
    item("listView", "Chapter editor", "Name, move, paste or copy chapters and bookmarks", () => chapterEditor(player)),
    item("movie", "Automatic chapters", px ? "Find scene changes and make chapters from them" : "Needs a video whose host shares pixels (your own files, NASA, Commons, PeerTube)", () => autoChapters(player), !px),
    item("camera", "Screenshot burst", px ? "9 frames half a second apart, as a contact sheet PNG (Shift+S)" : "Needs a video whose host shares pixels", () => burst(player), !px),
    item("photo", "Frame as PNG", "Full-resolution PNG of this frame (key S)", () => player.screenshot()),
    item("globe", is360On(player) ? "360° view: on" : "360° view", "For equirectangular 360° videos: drag, pinch, arrow keys or motion to look around (key V)", () => { try { toggle360(player); } catch (e) { toast(e.message || String(e)); } }, !px),
    item("equalizer", "Normalise loudness: " + (player.norm ? "on" : "off"), "Keep every video at a similar volume", () => player.setNorm(!player.norm), !player.canProcessAudio()),
    localId ? item("subtitles", "Subtitle editor", "Write or fix this video's subtitles with tap-to-time", () => { location.hash = `/studio/subs?v=${encodeURIComponent(localId)}`; }) : null,
    r && r.info && !r.channel ? item("today", "Log in your diary", "Rate it, review it, see how often you've watched it", () => import("./pages/diary.js").then((d) => d.logDialog({ ...r.info.card, poster: r.info.source === "local" ? "" : r.info.card.poster }, { ep: r.info.ep || "" }))) : null);
  dialog({ title: "Tools", body, onOpen: (_, c) => { close = c; } });
}
