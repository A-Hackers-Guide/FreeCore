// Studio: a small multitrack recorder (a light audio workstation) plus the
// drum machine and synth. Takes come from the microphone, audio files, the
// drum machine or the synth; each track has volume, pan, mute, solo and an
// offset. The mix is rendered on this device to a WAV file (or added to your
// library). The project lives in IndexedDB "freemusic-files" → "studio".
import { h, icon, iconBtn, clear, toast, confirmDialog, promptDialog, downloadBlob, pickFiles, fmt, clamp, uid, debounce, rangeFill } from "../core/core.js";
import { filesDb, store, isQuotaError, storageFullToast } from "./store.js";
import { peaksOf, encodeWAV, decodeWAV, mixTracks } from "./audiomath.js";
import { importFiles } from "./library.js";
import { pageHead } from "./ui.js";
import { safeOut } from "./safeout.js";

export const FS = 44100;
const MAX_TRACKS = 12;
const KEY = "project";

// Calls fn once `node` has left the page.
export function whenGone(node, fn) {
  const t = setInterval(() => { if (!node.isConnected) { clearInterval(t); fn(); } }, 700);
}
let sharedCtx = null;
export function audioCtx() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) throw new Error("This browser can't play generated sound.");
  if (!sharedCtx || sharedCtx.state === "closed") sharedCtx = new AC({ latencyHint: "interactive" });
  if (sharedCtx.state === "suspended") sharedCtx.resume().catch(() => {});
  return sharedCtx;
}
export async function decodeTo44k(buf) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ac = new OAC(2, 1, FS);
  const ab = await new Promise((res, rej) => { const p = ac.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); });
  const ch = [];
  for (let c = 0; c < Math.min(2, ab.numberOfChannels); c++) ch.push(new Float32Array(ab.getChannelData(c)));
  return ch;
}

/* ----------------------------------------------------------- project data */
// In memory: { bpm, tracks: [{ id, name, channels, offset, gain, pan, mute, solo }] }.
// Stored: the same, with each take as a 16-bit WAV blob.
let project = null;
async function loadProject() {
  if (project) return project;
  const raw = await filesDb.get("studio", KEY).catch(() => null);
  project = { bpm: 100, tracks: [] };
  if (raw && Array.isArray(raw.tracks)) {
    project.bpm = clamp(+raw.bpm || 100, 40, 240);
    for (const t of raw.tracks) {
      try {
        const bytes = new Uint8Array(await t.wav.arrayBuffer());
        const { channels } = decodeWAV(bytes);
        project.tracks.push({ id: t.id || uid(), name: String(t.name || "Track"), channels, offset: +t.offset || 0, gain: isFinite(+t.gain) ? +t.gain : 1, pan: +t.pan || 0, mute: !!t.mute, solo: !!t.solo });
      } catch { /* a broken take is skipped */ }
    }
  }
  return project;
}
async function saveNow() {
  if (!project) return;
  const tracks = project.tracks.map((t) => ({ id: t.id, name: t.name, offset: t.offset, gain: t.gain, pan: t.pan, mute: t.mute, solo: t.solo,
    wav: t._wav || (t._wav = new Blob([encodeWAV(t.channels, FS)], { type: "audio/wav" })) }));
  await filesDb.put("studio", KEY, { bpm: project.bpm, tracks, saved: Date.now() }).catch((e) => (isQuotaError(e) ? storageFullToast("The studio project couldn't be saved") : toast("Couldn't save the studio project.")));
}
const save = debounce(saveNow, 600);
const listeners = new Set();
const changed = () => { save(); for (const f of listeners) f(); };

// Used by the drum machine, the synth and file import.
export async function addTake(name, channels, { offset = 0 } = {}) {
  const p = await loadProject();
  if (p.tracks.length >= MAX_TRACKS) { toast(`The studio holds up to ${MAX_TRACKS} tracks. Delete one first.`); return false; }
  if (!channels || !channels.length || !channels[0].length) return false;
  p.tracks.push({ id: uid(), name: String(name).slice(0, 60), channels, offset, gain: 1, pan: 0, mute: false, solo: false });
  changed();
  toast(`Added "${name}" to the recorder.`, { action: "Open", onAction: () => { location.hash = "#/studio?tab=recorder"; } });
  return true;
}
export const projectBpm = async () => (await loadProject()).bpm;
const projectLength = (p) => p.tracks.reduce((m, t) => Math.max(m, t.offset + (t.channels[0] ? t.channels[0].length / FS : 0)), 0);
export async function studioSize() {
  const raw = await filesDb.get("studio", KEY).catch(() => null);
  return raw && raw.tracks ? raw.tracks.reduce((a, t) => a + (t.wav ? t.wav.size : 0), 0) : 0;
}
export async function clearStudio() { project = null; await filesDb.del("studio", KEY).catch(() => {}); for (const f of listeners) f(); }

/* ------------------------------------------------------------------- page */
const TABS = [["recorder", "Recorder"], ["drums", "Drum machine"], ["synth", "Synth"]];
export function studioPage(query = {}) {
  const tab = TABS.some(([k]) => k === query.tab) ? query.tab : "recorder";
  const body = h("div");
  const page = h("div.page.studio-page",
    pageHead("Studio"),
    h("div.chips.tabs", { role: "tablist" }, TABS.map(([k, l]) =>
      h("a.chip" + (k === tab ? ".on" : ""), { href: "#/studio?tab=" + k, role: "tab", "aria-selected": String(k === tab) }, l))),
    body);
  if (tab === "drums") import("./drums.js").then((m) => body.append(m.drumsView(page)));
  else if (tab === "synth") import("./synth.js").then((m) => body.append(m.synthView(page)));
  else body.append(recorderView(page));
  return page;
}

/* --------------------------------------------------------------- recorder */
function recorderView(page) {
  const box = h("div.stack.recorder");
  const list = h("div.stack.rec-tracks");
  const status = h("p.muted.small", { "aria-live": "polite" }, "Loading the project…");
  const clock = h("span.rec-clock", "0:00");
  let playing = null, recording = null, raf = 0;

  const bpmIn = h("input.input", { type: "number", min: 40, max: 240, step: 1, value: 100, "aria-label": "Tempo (BPM)", style: "width:5.5em" });
  const clickIn = h("input", { type: "checkbox", checked: store.get("studioClick", false), onchange: () => store.set("studioClick", clickIn.checked) });
  const latIn = h("input.input", { type: "number", min: 0, max: 500, step: 5, value: store.get("studioLatency", 0), "aria-label": "Recording delay fix (ms)", style: "width:5.5em",
    onchange: () => store.set("studioLatency", clamp(+latIn.value || 0, 0, 500)) });
  const playBtn = h("button.btn.primary", { type: "button" }, h("span", { html: icon("play"), style: "display:contents" }), h("span", "Play"));
  const recBtn = h("button.btn.rec-btn", { type: "button" }, h("span", { html: icon("record"), style: "display:contents" }), h("span", "Record"));

  const stopAll = () => {
    if (playing) { for (const n of playing.nodes) { try { n.stop(); } catch {} } playing = null; }
    cancelAnimationFrame(raf);
    playBtn.lastChild.textContent = "Play";
    playBtn.firstChild.innerHTML = icon("play");
  };
  // Starts every audible track (and the click) from 0; returns the start time.
  function startPlayback(withClick) {
    const ctx = audioCtx();
    const t0 = ctx.currentTime + 0.12;
    const nodes = [];
    const anySolo = project.tracks.some((t) => t.solo && !t.mute);
    for (const t of project.tracks) {
      if (t.mute || (anySolo && !t.solo)) continue;
      const buf = ctx.createBuffer(t.channels.length, t.channels[0].length, FS);
      t.channels.forEach((c, i) => buf.copyToChannel(c, i));
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain(); g.gain.value = t.gain;
      let out = g;
      if (ctx.createStereoPanner) { const pn = ctx.createStereoPanner(); pn.pan.value = t.pan; g.connect(pn); out = pn; }
      src.connect(g); out.connect(safeOut(ctx));
      src.start(t0 + Math.max(0, t.offset), Math.max(0, -t.offset));
      nodes.push(src);
    }
    if (withClick) {
      const beat = 60 / project.bpm, until = Math.max(projectLength(project), 0) + 600;
      // Schedule clicks lazily (one bar ahead) so a long take doesn't create thousands of nodes.
      let n = 0;
      const sched = () => {
        if (!playing) return;
        while (t0 + n * beat < ctx.currentTime + 1.5 && n * beat < until) {
          const o = ctx.createOscillator(), g = ctx.createGain(), at = t0 + n * beat;
          o.frequency.value = n % 4 === 0 ? 1600 : 1000;
          g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.35, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
          o.connect(g); g.connect(safeOut(ctx)); o.start(at); o.stop(at + 0.06);
          nodes.push(o); n++;
        }
        setTimeout(sched, 400);
      };
      setTimeout(sched, 0);
    }
    playing = { nodes, t0, ctx };
    const tick = () => { if (!playing) return; clock.textContent = fmt.time(Math.max(0, ctx.currentTime - t0)); raf = requestAnimationFrame(tick); };
    tick();
    return t0;
  }
  playBtn.onclick = () => {
    if (recording) return;
    if (playing) return stopAll();
    if (!project.tracks.length) return toast("Record or add a track first.");
    startPlayback(clickIn.checked);
    playBtn.lastChild.textContent = "Stop";
    playBtn.firstChild.innerHTML = icon("stop");
    const len = projectLength(project);
    setTimeout(() => { if (playing && playing.ctx.currentTime - playing.t0 > len + 0.2 && !clickIn.checked) stopAll(); }, (len + 0.5) * 1000);
  };

  recBtn.onclick = async () => {
    if (recording) return finishRecording();
    if (project.tracks.length >= MAX_TRACKS) return toast(`The studio holds up to ${MAX_TRACKS} tracks.`);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) return toast(window.isSecureContext ? "This browser can't record audio." : "Recording needs a secure (https) page.");
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch { return toast("Microphone access was refused."); }
    stopAll();
    const chunks = [];
    const mr = new MediaRecorder(stream);
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const ctx = audioCtx();
    // A short count-in, then everything else plays while you record.
    const beat = 60 / project.bpm;
    status.textContent = "Get ready…";
    recBtn.classList.add("on");
    recBtn.lastChild.textContent = "Stop recording";
    recording = { mr, stream, chunks, started: 0 };
    for (let i = 0; i < 4; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + 0.05 + i * beat;
      o.frequency.value = i === 0 ? 1600 : 1000;
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.4, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
      o.connect(g); g.connect(safeOut(ctx)); o.start(at); o.stop(at + 0.08);
    }
    setTimeout(() => {
      if (!recording) return;
      mr.start();
      recording.started = performance.now();
      if (project.tracks.length) startPlayback(clickIn.checked); else if (clickIn.checked) startPlayback(true);
      if (!playing) { const ctx2 = audioCtx(); const t0 = ctx2.currentTime; const tick = () => { if (!recording) return; clock.textContent = fmt.time(ctx2.currentTime - t0); raf = requestAnimationFrame(tick); }; tick(); }
      status.textContent = "Recording…";
    }, (0.05 + 4 * beat) * 1000);
  };
  async function finishRecording() {
    const r = recording;
    recording = null;
    recBtn.classList.remove("on");
    recBtn.lastChild.textContent = "Record";
    stopAll();
    if (!r.started) { r.stream.getTracks().forEach((t) => t.stop()); status.textContent = "Recording cancelled."; return; }
    await new Promise((res) => { r.mr.onstop = res; r.mr.stop(); });
    r.stream.getTracks().forEach((t) => t.stop());
    status.textContent = "Processing the take…";
    try {
      const ch = await decodeTo44k(await new Blob(r.chunks, { type: r.mr.mimeType }).arrayBuffer());
      const lat = (store.get("studioLatency", 0) || 0) / 1000;
      await addTake("Take " + (project.tracks.length + 1), ch, { offset: -lat });
      status.textContent = "";
    } catch (e) { status.textContent = "Couldn't read the recording: " + (e.message || e); }
  }

  const addFile = async () => {
    const files = await pickFiles({ accept: "audio/*", multiple: true });
    for (const f of files || []) {
      try { await addTake(f.name.replace(/\.[^.]+$/, ""), await decodeTo44k(await f.arrayBuffer())); }
      catch { toast(`Couldn't open ${f.name}.`); }
    }
  };
  const render = () => mixTracks(project.tracks.map((t) => ({ channels: t.channels, offset: Math.max(0, t.offset), start: Math.max(0, -t.offset), gain: t.gain, pan: t.pan, mute: t.mute, solo: t.solo })), FS);
  const exportWav = () => {
    if (!project.tracks.length) return toast("Nothing to export yet.");
    const out = render();
    downloadBlob(new Blob([encodeWAV(out, FS)], { type: "audio/wav" }), "FreeMusic studio mix.wav");
  };
  const toLibrary = async () => {
    if (!project.tracks.length) return toast("Nothing to save yet.");
    const name = await promptDialog("Save the mix to your library", { label: "Name", value: "My recording " + new Date().toLocaleDateString() });
    if (!name) return;
    const out = render();
    const file = new File([encodeWAV(out, FS)], name.replace(/[\\/:*?"<>|]+/g, " ").trim() + ".wav", { type: "audio/wav", lastModified: Date.now() });
    await importFiles([file]);
  };

  function trackRow(t, i) {
    const canvas = h("canvas.rec-wave", { width: 400, height: 44, "aria-hidden": "true" });
    const len = t.channels[0].length / FS;
    requestAnimationFrame(() => {
      const g = canvas.getContext("2d"), W = canvas.width, H = canvas.height;
      const peaks = t._peaks || (t._peaks = peaksOf(t.channels, 400));
      g.fillStyle = getComputedStyle(canvas).getPropertyValue("--accent").trim() || "#66f";
      for (let x = 0; x < W; x++) { const v = (peaks[x] / 255) * (H / 2 - 1); g.fillRect(x, H / 2 - v, 1, v * 2 || 1); }
    });
    const vol = h("input.range", { type: "range", min: 0, max: 1.5, step: 0.01, value: t.gain, "aria-label": "Volume of " + t.name, oninput: () => { t.gain = +vol.value; save(); } });
    const pan = h("input.range", { type: "range", min: -1, max: 1, step: 0.05, value: t.pan, "aria-label": "Pan of " + t.name, oninput: () => { t.pan = +pan.value; save(); } });
    rangeFill(vol); rangeFill(pan);
    const toggle = (key, label) => h("button.btn.sm.toggle" + (t[key] ? ".on" : ""), { type: "button", "aria-pressed": String(!!t[key]), title: label,
      onclick: () => { t[key] = !t[key]; changed(); } }, label[0]);
    const offset = h("span.muted.small", (t.offset >= 0 ? "+" : "") + t.offset.toFixed(2) + " s");
    const nudge = (d) => { t.offset = Math.round((t.offset + d) * 100) / 100; offset.textContent = (t.offset >= 0 ? "+" : "") + t.offset.toFixed(2) + " s"; save(); };
    return h("div.rec-track.card",
      h("div.row",
        h("button.linklike.grow.rec-name", { type: "button", title: "Rename", onclick: async () => { const n = await promptDialog("Rename track", { value: t.name }); if (n) { t.name = n.slice(0, 60); changed(); } } }, t.name),
        h("span.muted.small", fmt.time(len)),
        toggle("mute", "Mute"), toggle("solo", "Solo"),
        iconBtn("delete", "Delete " + t.name, async () => { if (await confirmDialog("Delete this track?", `"${t.name}" will be removed from the project.`, "Delete", true)) { project.tracks.splice(i, 1); changed(); } })),
      canvas,
      h("div.row.wrap.rec-ctl",
        h("label.field", h("span", "Volume"), vol),
        h("label.field", h("span", "Pan"), pan),
        h("div.field", h("span", "Start "), h("div.row", iconBtn("remove", "Earlier by 0.05 s", () => nudge(-0.05)), offset, iconBtn("add", "Later by 0.05 s", () => nudge(0.05))))));
  }
  const draw = () => {
    if (!project) return;
    if (+bpmIn.value !== project.bpm) bpmIn.value = project.bpm;
    clear(list).append(...(project.tracks.length ? project.tracks.map(trackRow)
      : [h("div.empty", h("p", "No tracks yet."), h("p.muted.small", "Press Record to use the microphone, add an audio file, or make a beat in the drum machine and send it here."))]));
    status.textContent = project.tracks.length ? `${project.tracks.length} of ${MAX_TRACKS} tracks · ${fmt.time(projectLength(project))}` : "";
  };
  bpmIn.addEventListener("change", () => { project.bpm = clamp(Math.round(+bpmIn.value) || 100, 40, 240); bpmIn.value = project.bpm; save(); });
  listeners.add(draw);
  whenGone(page, () => { listeners.delete(draw); stopAll(); if (recording) { try { recording.mr.state !== "inactive" && recording.mr.stop(); } catch {} recording.stream.getTracks().forEach((t) => t.stop()); recording = null; } saveNow(); });

  box.append(
    h("div.row.wrap.rec-transport", playBtn, recBtn, clock,
      h("label.row.small", "Tempo ", bpmIn),
      h("label.setting.inline", h("span", "Click"), h("span.switch", clickIn, h("i")))),
    status,
    list,
    h("div.row.wrap",
      h("button.btn", { type: "button", onclick: addFile }, h("span", { html: icon("upload"), style: "display:contents" }), "Add audio file"),
      h("button.btn", { type: "button", onclick: exportWav }, h("span", { html: icon("download"), style: "display:contents" }), "Export mix (WAV)"),
      h("button.btn", { type: "button", onclick: toLibrary }, h("span", { html: icon("library"), style: "display:contents" }), "Save mix to library"),
      h("button.btn.ghost", { type: "button", onclick: async () => { if (project.tracks.length && await confirmDialog("Start a new project?", "All tracks in the studio will be deleted.", "Delete all", true)) { project.tracks = []; changed(); } } }, "New project")),
    h("details.muted.small", h("summary", "Recording sounds late?"),
      h("p", "Bluetooth headphones and some sound cards add a delay. Set how much earlier new takes should be placed: "), h("label.row", latIn, " ms")));
  loadProject().then(draw).catch(() => { status.textContent = "Couldn't open the studio project."; });
  return box;
}
