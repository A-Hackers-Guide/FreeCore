// Studio: screen & webcam recorders, and the clip / GIF / poster-frame tool.
// Recordings and clips are saved in My videos (on this device) and can be
// downloaded. Nothing is uploaded.
import { h, fmt, toast, dialog, downloadBlob, keepAwake, confirmDialog } from "../../core/core.js";
import { prefs, store } from "../ctx.js";
import * as T from "../timeline.js";
import * as local from "../local.js";
import { canRecord, canScreen, canCamera, screenStream, cameraStream, recordStream, extFor, exportClip, makeGif, frameAt } from "../media.js";
import { emptyBox, vi, pageHead, ownURL } from "../ui.js";
import { storageErrorText } from "../robust.js";
import { hms } from "../learn.js";

const stamp = () => new Date().toISOString().slice(0, 16).replace("T", " ").replace(":", "-");
const fileName = (base, mime) => `${base.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80)}.${extFor(mime || "video/webm")}`;

export async function saveToLibrary(blob, title, folder = "Recordings") {
  const file = new File([blob], fileName(title, blob.type), { type: blob.type, lastModified: Date.now() });
  const res = await local.importFiles([file], { folder, copy: true, title });
  return res.added[0];
}

// Result card: preview + Save / Download / Discard.
export function resultBox(blob, title, { onDone, folder = "Recordings", saved = null } = {}) {
  const isGif = blob.type === "image/gif";
  const media = isGif ? h("img.result-media", { alt: title }) : h("video.result-media", { controls: true, playsInline: true });
  // Freed when the result leaves the page (it used to be freed only on Discard).
  const own = ownURL(blob, media);
  const url = own.url;
  media.src = url;
  let savedRec = saved;
  const saveBtn = isGif ? null : h("button.btn.primary", { type: "button", onclick: async () => {
    if (savedRec) { location.hash = `/watch/local/${encodeURIComponent(savedRec.id)}`; return; }
    saveBtn.disabled = true;
    try { savedRec = await saveToLibrary(blob, title, folder); toast("Saved to My videos"); saveBtn.replaceChildren(vi("play"), "Open in My videos"); }
    catch (e) { toast("Couldn't save: " + storageErrorText(e, "this video") + (isGif ? "" : " You can still use Download.")); }
    saveBtn.disabled = false;
  } }, vi("folder"), "Save to My videos");
  return h("div.stack.result",
    media,
    h("div.muted.small", `${fmt.bytes(blob.size)} · ${isGif ? "GIF" : blob.type.split("/")[1].toUpperCase()}`),
    h("div.row.wrap", saveBtn,
      h("button.btn.ghost", { type: "button", onclick: () => downloadBlob(blob, isGif ? title.replace(/[\\/:*?"<>|]+/g, " ") + ".gif" : fileName(title, blob.type)) }, vi("download"), "Download"),
      onDone ? h("button.btn.ghost", { type: "button", onclick: () => { own.revoke(); onDone(); } }, vi("close"), savedRec ? "Done" : "Discard") : null));
}

/* ---------------------------------------------------------------- page */

export function studioPage() {
  const root = h("div.page.studio");
  const panel = h("div.studio-panel");
  let active = null; // { stopAll, rec }

  const opt = (key, label, def) => {
    const input = h("input", { type: "checkbox", checked: prefs.get(key) ?? def, onchange: () => prefs.set(key, input.checked) });
    return { input, el: h("label.row.setting", h("span.grow", label), h("span.switch", input, h("i"))) };
  };

  function home() {
    if (!canRecord()) { panel.replaceChildren(emptyBox("warning", "Recording isn't supported", "This browser can't record video (MediaRecorder is missing).")); return; }
    const mic = opt("studioMic", "Record my microphone", true);
    const sys = opt("studioSys", "Record the sound of the screen / tab", true);
    const camMic = opt("studioCamMic", "Record sound", true);
    panel.replaceChildren(
      h("div.studio-grid",
        h("div.card.studio-card",
          h("h2", vi("devices"), "Screen recorder"),
          h("p.muted.small", "Record your whole screen, a window or a browser tab. Great for tutorials and bug reports."),
          mic.el, sys.el,
          h("button.btn.primary", { type: "button", disabled: !canScreen(), onclick: () => startScreen(mic.input.checked, sys.input.checked) }, vi("record"), canScreen() ? "Choose what to record" : "Not available on this device")),
        h("div.card.studio-card",
          h("h2", vi("camera"), "Webcam recorder"),
          h("p.muted.small", "Record yourself with your camera: video messages, practice talks, diaries."),
          camMic.el,
          h("button.btn.primary", { type: "button", disabled: !canCamera(), onclick: () => startCamera(camMic.input.checked) }, vi("camera"), "Start camera")),
        h("div.card.studio-card",
          h("h2", vi("movie"), "Clips, GIFs & poster frames"),
          h("p.muted.small", "Open a video (yours, or any open-licence film) and choose “Clip, GIF & poster frame” in the player menu, or press the command palette (Ctrl+K) → “Clip”."),
          h("a.btn.ghost", { href: "#/library" }, vi("folder"), "Pick from My videos")),
        h("div.card.studio-card",
          h("h2", vi("movie"), "Video editor"),
          h("p.muted.small", "Put clips on a timeline: trim, split, reorder, change speed (with ramps), crossfade, add titles and lower thirds, and background music that ducks under speech. Exports a new video on this device."),
          (() => { const l = T.makeProjects(store).list(); return l.length ? h("div.muted.small", "Recent: ", ...l.slice(0, 3).map((p, i) => [i ? ", " : "", h("a", { href: `#/studio/edit/${p.id}` }, p.name)])) : null; })(),
          h("div.row.wrap", h("a.btn.primary", { href: "#/studio/edit" }, vi("movie"), "Open the editor"))),
        h("div.card.studio-card",
          h("h2", vi("subtitles"), "Subtitle editor"),
          h("p.muted.small", "Write or fix SRT / WebVTT subtitles for your videos with tap-to-time, reading-speed checks and timing tools, then save them onto the video."),
          h("a.btn.ghost", { href: "#/studio/subs" }, vi("subtitles"), "Write subtitles"))),
      h("p.muted.small", "Recordings stay on this device (My videos → “Recordings”). The browser always asks before sharing your screen, camera or microphone."));
  }

  async function startScreen(mic, sys) {
    try {
      const s = await screenStream({ mic, systemAudio: sys });
      if (mic && !s.micOk) toast("Microphone not available: recording without it.");
      recording(s, "Screen recording " + stamp());
    } catch (e) { if (e && e.name !== "NotAllowedError" && e.name !== "AbortError") toast("Couldn't start: " + (e.message || e)); }
  }
  async function startCamera(audio) {
    try {
      const s = await cameraStream({ audio });
      preview(s, audio);
    } catch (e) { toast(e && e.name === "NotAllowedError" ? "Camera permission was denied." : "Couldn't open the camera: " + (e.message || e)); }
  }
  // Camera: show the preview first, record when ready.
  function preview(s, audio) {
    active = { stopAll: s.stopAll };
    const v = h("video.rec-preview.mirror", { autoplay: true, muted: true, playsInline: true });
    v.srcObject = s.stream;
    panel.replaceChildren(h("div.stack.rec-box", v,
      h("div.row.wrap.center",
        h("button.btn.primary.rec-btn", { type: "button", onclick: () => recording(s, "Webcam " + stamp(), v) }, vi("record"), "Start recording"),
        h("button.btn.ghost", { type: "button", onclick: () => { s.stopAll(); active = null; home(); } }, "Cancel"))));
  }
  function recording(s, title, existingPreview = null) {
    const v = existingPreview || h("video.rec-preview", { autoplay: true, muted: true, playsInline: true });
    if (!existingPreview) v.srcObject = s.stream;
    const r = recordStream(s.stream);
    active = { stopAll: s.stopAll, rec: r };
    keepAwake(true, "studio");
    const time = h("span.rec-time", "0:00");
    const dot = h("span.rec-dot");
    const pauseBtn = h("button.btn.ghost", { type: "button", onclick: () => {
      if (r.state === "recording") { r.pause(); pauseBtn.replaceChildren(vi("play"), "Resume"); dot.classList.add("paused"); }
      else { r.resume(); pauseBtn.replaceChildren(vi("pause"), "Pause"); dot.classList.remove("paused"); }
    } }, vi("pause"), "Pause");
    const iv = setInterval(() => { time.textContent = hms(r.elapsed()); if (!root.isConnected) { clearInterval(iv); } }, 500);
    const finish = async () => {
      clearInterval(iv);
      const out = await r.stop();
      s.stopAll(); active = null; keepAwake(false, "studio");
      if (!out.blob.size) { toast("Nothing was recorded."); home(); return; }
      panel.replaceChildren(h("h2", title), resultBox(out.blob, title, { onDone: home }));
    };
    r.done.then(() => { if (active && active.rec === r) finish(); });
    panel.replaceChildren(h("div.stack.rec-box", v,
      h("div.row.wrap.center.rec-bar", dot, time,
        h("button.btn.primary.rec-btn", { type: "button", onclick: finish }, vi("stop"), "Stop & review"), pauseBtn)));
  }

  root.append(pageHead("Studio"), panel);
  home();
  // Leaving the page stops any recording (and releases the camera / screen).
  const stopOnLeave = () => {
    if (root.isConnected) return;
    if (active) { if (active.rec) active.rec.stop(); active.stopAll(); active = null; keepAwake(false, "studio"); }
    removeEventListener("hashchange", onHash);
  };
  const onHash = () => setTimeout(stopOnLeave, 0);
  addEventListener("hashchange", onHash);
  return root;
}

/* ------------------------------------------------- clip / GIF / poster */

// From the player: cut a clip, make a GIF or pick a poster frame.
export function clipDialog(player, r, at = player.time) {
  const media = r.media;
  const q = media.qualities[player.qi];
  const url = q.url;
  const cors = !media.local;
  const dur = player.duration || 0;
  let a = Math.max(0, Math.floor(at)), b = Math.min(dur || a + 10, a + 10);
  // An A–B loop that's set is the natural clip: start from it.
  if (player.ab && player.ab.a != null && player.ab.b > player.ab.a) { a = player.ab.a; b = player.ab.b; }
  let mode = "clip";
  const body = h("div.stack.clip-box");
  let close = null, job = null;
  const title = media.title || "Clip";

  const timeInput = (get, set) => {
    const i = h("input.input.time-in", { value: hms(get()), "aria-label": "Time", inputmode: "numeric", onkeydown: (e) => e.stopPropagation(),
      onchange: () => { const p = i.value.split(":").map(Number); const t = p.reduce((s, x) => s * 60 + (x || 0), 0); if (isFinite(t)) set(Math.max(0, Math.min(dur || t, t))); draw(); } });
    return i;
  };
  function draw() {
    if (b <= a) b = Math.min(dur || a + 1, a + 1);
    const len = b - a;
    const maxGif = 15;
    const tabs = h("div.chips", [["clip", "Clip"], ["gif", "GIF"], ["poster", "Poster frame"]].map(([id, l]) => h("button.chip" + (mode === id ? ".on" : ""), { type: "button", onclick: () => { mode = id; draw(); } }, l)));
    const range = mode === "poster" ? h("div.row.wrap.clip-range", h("span", "Frame at"), timeInput(() => a, (t) => { a = t; }),
      h("button.btn.ghost.sm", { type: "button", onclick: () => { a = player.time; draw(); } }, "Use current time")) :
      h("div.stack",
        h("div.row.wrap.clip-range",
          h("span", "From"), timeInput(() => a, (t) => { a = t; }), h("button.btn.ghost.sm", { type: "button", onclick: () => { a = player.time; draw(); } }, "Now"),
          h("span", "to"), timeInput(() => b, (t) => { b = t; }), h("button.btn.ghost.sm", { type: "button", onclick: () => { b = player.time; draw(); } }, "Now"),
          h("button.btn.ghost.sm", { type: "button", onclick: () => { player.seekTo(a); player.play(); } }, vi("play"), "Preview")),
        dur ? rangeBar() : null,
        h("p.muted.small", `Length ${hms(len)}` + (mode === "gif" && len > maxGif ? ` — GIFs are limited to ${maxGif} s, so only the first ${maxGif} s are used.` : mode === "clip" ? " · exporting takes as long as the clip (it's re-recorded in real time)." : "")));
    const size = h("select.input", { "aria-label": "Size" }, mode === "gif"
      ? [[240, "Small (240 px)"], [360, "Medium (360 px)"], [480, "Large (480 px)"]].map(([v, l]) => h("option", { value: String(v), selected: v === 360 }, l))
      : [[480, "480p"], [720, "720p"], [1080, "1080p (if the source has it)"]].map(([v, l]) => h("option", { value: String(v), selected: v === 720 }, l)));
    const fps = mode === "gif" ? h("select.input", { "aria-label": "Frames per second" }, [[8, "8 fps"], [10, "10 fps"], [15, "15 fps"]].map(([v, l]) => h("option", { value: String(v), selected: v === 10 }, l))) : null;
    const go = h("button.btn.primary", { type: "button", onclick: () => run(+size.value, fps ? +fps.value : 0) }, vi(mode === "poster" ? "camera" : "movie"), mode === "clip" ? "Export clip" : mode === "gif" ? "Make GIF" : "Grab frame");
    body.replaceChildren(tabs, range, mode === "poster" ? null : h("div.row.wrap", h("label.field", h("span", "Size"), size), fps ? h("label.field", h("span", "Smoothness"), fps) : null), h("div.row.wrap", go));
  }
  function rangeBar() {
    const bar = h("div.clip-bar", h("div.clip-sel", { style: { left: (a / dur) * 100 + "%", width: ((b - a) / dur) * 100 + "%" } }), h("div.clip-now", { style: { left: (player.time / dur) * 100 + "%" } }));
    bar.addEventListener("click", (e) => { const rc = bar.getBoundingClientRect(); const t = ((e.clientX - rc.left) / rc.width) * dur; if (Math.abs(t - a) < Math.abs(t - b)) a = t; else b = t; draw(); });
    return bar;
  }
  async function run(sz, f) {
    player.pause();
    const prog = h("progress", { max: 1, value: 0 });
    const status = h("p.muted.small", mode === "clip" ? "Recording the clip…" : mode === "gif" ? "Grabbing frames…" : "Reading the frame…");
    body.replaceChildren(h("div.stack.center", status, prog, h("button.btn.ghost", { type: "button", onclick: () => { job && job.cancel(); draw(); } }, "Cancel")));
    const onProgress = (p) => { prog.value = p; if (mode === "gif" && p >= 0.7) status.textContent = "Encoding the GIF…"; };
    try {
      if (mode === "poster") {
        const blob = await frameAt(url, a, { cors });
        const imgEl = h("img.result-media", { alt: "Frame at " + hms(a) });
        imgEl.src = ownURL(blob, imgEl).url;
        body.replaceChildren(imgEl,
          h("div.row.wrap",
            media.local && media.key.startsWith("local:") ? h("button.btn.primary", { type: "button", onclick: async () => {
              const id = media.key.slice(6);
              const small = await frameAt(url, a, { cors, maxW: 480 });
              await local.update(id, { thumb: small, posterAt: a });
              toast("Poster frame set for this video");
            } }, vi("check"), "Use as this video's poster") : null,
            h("button.btn.ghost", { type: "button", onclick: () => downloadBlob(blob, `${title} ${hms(a).replace(/:/g, "-")}.jpg`) }, vi("download"), "Download JPEG"),
            h("button.btn.ghost", { type: "button", onclick: draw }, "Back")));
        return;
      }
      job = mode === "clip" ? exportClip(url, a, b, { cors, maxH: sz, onProgress }) : makeGif(url, a, Math.min(b, a + 15), { cors, width: sz, fps: f, onProgress });
      const out = await job.promise;
      const name = `${title} (${hms(a)}–${hms(b)})`.replace(/:/g, "·");
      body.replaceChildren(resultBox(out.blob, name, { folder: "Clips", onDone: draw }));
    } catch (e) {
      if (e && e.code === "cancel") return;
      body.replaceChildren(h("p", "Couldn't make it: " + (e.message || e)), h("p.muted.small", "Clips and GIFs need the video's pixels, which only open-licence sources with CORS and your own files allow."), h("button.btn.ghost", { type: "button", onclick: draw }, "Back"));
    }
  }
  draw();
  dialog({ title: "Clip, GIF & poster frame", body, wide: true, onOpen: (_, c) => { close = c; } }).then(() => { if (job) job.cancel(); });
}
