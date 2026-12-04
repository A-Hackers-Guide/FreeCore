// Synth: a polyphonic subtractive synthesiser played from the on-screen
// keyboard, the computer keyboard (A W S E D F T G Y H U J K, Z/X for octave)
// or a MIDI keyboard (Web MIDI, only when you press "Connect MIDI"). What you
// play can be recorded and sent to the recorder or saved as WAV.
import { h, icon, toast, downloadBlob, clamp, rangeFill } from "../core/core.js";
import { store } from "./store.js";
import { encodeWAV } from "./audiomath.js";
import { audioCtx, whenGone, FS } from "./studio.js";
import { safeLevel } from "./drums.js";
import { safeOut } from "./safeout.js";

const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const KEYMAP = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15 };
export const midiFreq = (n) => 440 * Math.pow(2, (n - 69) / 12);
export const noteName = (n) => NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
const DEFAULTS = { wave: "sawtooth", attack: 0.01, decay: 0.2, sustain: 0.6, release: 0.3, cutoff: 3000, reso: 2, vol: 0.5, octave: 4, detune: 6 };
const PRESETS = {
  lead: { name: "Lead", wave: "sawtooth", attack: 0.01, decay: 0.15, sustain: 0.7, release: 0.2, cutoff: 3200, reso: 4, detune: 8 },
  pad: { name: "Pad", wave: "sawtooth", attack: 0.6, decay: 0.8, sustain: 0.7, release: 1.2, cutoff: 1400, reso: 1, detune: 14 },
  bass: { name: "Bass", wave: "square", attack: 0.005, decay: 0.25, sustain: 0.4, release: 0.12, cutoff: 700, reso: 6, detune: 3, octave: 2 },
  keys: { name: "Electric keys", wave: "triangle", attack: 0.005, decay: 0.9, sustain: 0.15, release: 0.4, cutoff: 5000, reso: 0.7, detune: 2 },
  pluck: { name: "Pluck", wave: "square", attack: 0.002, decay: 0.18, sustain: 0, release: 0.15, cutoff: 2400, reso: 8, detune: 4 },
};
// One voice: two detuned oscillators → low-pass filter → ADSR gain. Works in
// both live and offline contexts. Returns release(at).
export function voice(ctx, out, note, at, p, vel = 1) {
  const f = midiFreq(note);
  const g = ctx.createGain();
  const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = p.cutoff; fl.Q.value = p.reso;
  const oscs = [-1, 1].map((d) => { const o = ctx.createOscillator(); o.type = p.wave; o.frequency.value = f; o.detune.value = d * p.detune; o.connect(fl); o.start(at); return o; });
  fl.connect(g); g.connect(out);
  const peak = 0.35 * vel;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + Math.max(0.002, p.attack));
  g.gain.setTargetAtTime(peak * p.sustain, at + Math.max(0.002, p.attack), Math.max(0.01, p.decay / 3));
  return (rt) => {
    const end = Math.max(rt, at + 0.01);
    if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(end);
    else { g.gain.cancelScheduledValues(end); g.gain.setValueAtTime(peak * p.sustain, end); }
    g.gain.setTargetAtTime(0, end, Math.max(0.01, p.release / 4));
    for (const o of oscs) o.stop(end + p.release * 1.5 + 0.05);
  };
}
// Renders recorded note events [{ n, t, d, v }] to stereo channels.
export async function renderNotes(events, p) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const end = events.reduce((m, e) => Math.max(m, e.t + e.d), 0) + p.release * 1.5 + 0.2;
  const ctx = new OAC(2, Math.ceil(end * FS), FS);
  const master = ctx.createGain(); master.gain.value = p.vol; master.connect(ctx.destination);
  for (const e of events) voice(ctx, master, e.n, e.t, p, e.v)(e.t + e.d);
  const ab = await ctx.startRendering();
  return safeLevel([new Float32Array(ab.getChannelData(0)), new Float32Array(ab.getChannelData(1))]);
}

export function synthView(page) {
  const p = { ...DEFAULTS, ...store.get("synth", {}) };
  const persist = () => store.set("synth", p);
  let ctx = null, master = null;
  const held = new Map(); // note -> { release, start, vel }
  let rec = null; // { t0, events }
  const ensure = () => {
    const c = audioCtx();
    if (ctx !== c) { ctx = c; master = c.createGain(); master.connect(safeOut(c)); }
    master.gain.value = p.vol;
    return c;
  };
  const keyEls = new Map();
  const noteOn = (n, vel = 0.9) => {
    if (held.has(n) || n < 0 || n > 127) return;
    const c = ensure();
    held.set(n, { release: voice(c, master, n, c.currentTime, p, vel), start: c.currentTime, vel });
    const k = keyEls.get(n); if (k) k.classList.add("on");
  };
  const noteOff = (n) => {
    const v = held.get(n);
    if (!v) return;
    held.delete(n);
    v.release(ctx.currentTime);
    if (rec) rec.events.push({ n, t: v.start - rec.t0, d: Math.max(0.03, ctx.currentTime - v.start), v: v.vel });
    const k = keyEls.get(n); if (k) k.classList.remove("on");
  };
  const allOff = () => { for (const n of [...held.keys()]) noteOff(n); };

  // On-screen keyboard: two octaves from the current octave.
  const kb = h("div.synth-keys", { role: "group", "aria-label": "Keyboard" });
  const drawKeys = () => {
    allOff();
    kb.textContent = "";
    keyEls.clear();
    const base = 12 * (p.octave + 1);
    for (let i = 0; i <= 24; i++) {
      const n = base + i, black = [1, 3, 6, 8, 10].includes(i % 12);
      const el = h("button.synth-key" + (black ? ".black" : ""), { type: "button", "aria-label": noteName(n), dataset: { n } }, black ? "" : (i % 12 === 0 ? noteName(n) : ""));
      keyEls.set(n, el);
      kb.append(el);
    }
    octLbl.textContent = "Octave " + p.octave;
  };
  const pointers = new Map();
  kb.addEventListener("pointerdown", (e) => { const k = e.target.closest(".synth-key"); if (!k) return; e.preventDefault(); kb.setPointerCapture(e.pointerId); pointers.set(e.pointerId, +k.dataset.n); noteOn(+k.dataset.n); });
  kb.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const k = el && el.closest && el.closest(".synth-key");
    const n = k ? +k.dataset.n : null, prev = pointers.get(e.pointerId);
    if (n !== prev) { if (prev != null) noteOff(prev); if (n != null) noteOn(n); pointers.set(e.pointerId, n); }
  });
  const up = (e) => { const n = pointers.get(e.pointerId); pointers.delete(e.pointerId); if (n != null) noteOff(n); };
  kb.addEventListener("pointerup", up);
  kb.addEventListener("pointercancel", up);

  const octLbl = h("span.muted.small");
  const shiftOct = (d) => { p.octave = clamp(p.octave + d, 1, 6); persist(); drawKeys(); };

  // Computer keyboard while this page is open (ignored while typing in a field).
  const typing = (e) => e.target.closest && e.target.closest("input, textarea, select, [contenteditable]");
  const kd = (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e) || !page.isConnected) return;
    const k = e.key.toLowerCase();
    if (k in KEYMAP) { e.preventDefault(); e.stopPropagation(); noteOn(12 * (p.octave + 1) + KEYMAP[k]); }
    else if (k === "z") { e.preventDefault(); e.stopPropagation(); shiftOct(-1); }
    else if (k === "x") { e.preventDefault(); e.stopPropagation(); shiftOct(1); }
  };
  const ku = (e) => { const k = e.key.toLowerCase(); if (k in KEYMAP) noteOff(12 * (p.octave + 1) + KEYMAP[k]); };
  window.addEventListener("keydown", kd, true);
  window.addEventListener("keyup", ku, true);
  window.addEventListener("blur", allOff);

  // Web MIDI, only on request.
  let midi = null;
  const midiStatus = h("span.muted.small");
  const onMidi = (e) => {
    const [st, n, v] = e.data;
    const type = st & 0xf0;
    if (type === 0x90 && v > 0) noteOn(n, v / 127);
    else if (type === 0x80 || (type === 0x90 && v === 0)) noteOff(n);
  };
  const connectMidi = async () => {
    if (!navigator.requestMIDIAccess) return toast("This browser can't use MIDI keyboards.");
    try {
      midi = await navigator.requestMIDIAccess();
      const hook = () => { let n = 0; for (const inp of midi.inputs.values()) { inp.onmidimessage = onMidi; n++; } midiStatus.textContent = n ? `${n} MIDI input${n === 1 ? "" : "s"} connected` : "No MIDI keyboard found. Plug one in."; };
      midi.onstatechange = hook;
      hook();
    } catch { toast("MIDI access was refused."); }
  };

  const slider = (key, label, min, max, step, fmtv = (v) => v) => {
    const out = h("span.muted.small", String(fmtv(p[key])));
    const r = h("input.range", { type: "range", min, max, step, value: p[key], "aria-label": label, oninput: () => { p[key] = +r.value; out.textContent = String(fmtv(p[key])); if (key === "vol" && master) master.gain.value = p.vol; persist(); } });
    const fill = rangeFill(r);
    r._sync = () => { r.value = p[key]; out.textContent = String(fmtv(p[key])); fill(); };
    return h("label.field", h("span", label, " ", out), r);
  };
  const wave = h("select.input", { "aria-label": "Waveform", onchange: () => { p.wave = wave.value; persist(); } },
    [["sawtooth", "Saw"], ["square", "Square"], ["triangle", "Triangle"], ["sine", "Sine"]].map(([v, l]) => h("option", { value: v, selected: p.wave === v }, l)));
  const sliders = [
    slider("attack", "Attack", 0.002, 2, 0.002, (v) => v.toFixed(2) + " s"),
    slider("decay", "Decay", 0.01, 2, 0.01, (v) => v.toFixed(2) + " s"),
    slider("sustain", "Sustain", 0, 1, 0.01, (v) => Math.round(v * 100) + "%"),
    slider("release", "Release", 0.01, 3, 0.01, (v) => v.toFixed(2) + " s"),
    slider("cutoff", "Filter", 120, 12000, 10, (v) => Math.round(v) + " Hz"),
    slider("reso", "Resonance", 0.1, 15, 0.1, (v) => (+v).toFixed(1)),
    slider("detune", "Detune", 0, 30, 1, (v) => v + " ct"),
    slider("vol", "Volume", 0, 1, 0.01, (v) => Math.round(v * 100) + "%"),
  ];
  const preset = h("select.input", { "aria-label": "Sound preset", onchange: () => {
    const pr = PRESETS[preset.value]; if (!pr) return;
    Object.assign(p, DEFAULTS, { vol: p.vol }, pr); delete p.name;
    wave.value = p.wave; sliders.forEach((s) => s.querySelector("input")._sync()); persist(); drawKeys(); preset.value = "";
  } }, h("option", { value: "" }, "Load a sound…"), Object.entries(PRESETS).map(([k, v]) => h("option", { value: k }, v.name)));

  // Recording what you play.
  const recBtn = h("button.btn.rec-btn", { type: "button" }, h("span", { html: icon("record"), style: "display:contents" }), h("span", "Record"));
  const recInfo = h("span.muted.small", { "aria-live": "polite" });
  let last = null;
  const sendBtn = h("button.btn", { type: "button", disabled: true }, h("span", { html: icon("playlistAdd"), style: "display:contents" }), "Send to recorder");
  const saveBtn = h("button.btn", { type: "button", disabled: true }, h("span", { html: icon("download"), style: "display:contents" }), "Save WAV");
  recBtn.onclick = () => {
    if (rec) {
      allOff();
      last = rec.events.sort((a, b) => a.t - b.t);
      rec = null;
      recBtn.classList.remove("on"); recBtn.lastChild.textContent = "Record";
      recInfo.textContent = last.length ? `${last.length} notes recorded.` : "Nothing was played.";
      sendBtn.disabled = saveBtn.disabled = !last.length;
      return;
    }
    const c = ensure();
    rec = { t0: c.currentTime, events: [] };
    recBtn.classList.add("on"); recBtn.lastChild.textContent = "Stop";
    recInfo.textContent = "Recording: play something.";
  };
  // Trim the silence before the first note.
  const trimmed = () => { const s = last[0].t; return last.map((e) => ({ ...e, t: e.t - s + 0.02 })); };
  sendBtn.onclick = async () => { const ch = await renderNotes(trimmed(), p); const m = await import("./studio.js"); await m.addTake("Synth", ch); };
  saveBtn.onclick = async () => { const ch = await renderNotes(trimmed(), p); downloadBlob(new Blob([encodeWAV(ch, FS)], { type: "audio/wav" }), "FreeMusic synth.wav"); };

  whenGone(page, () => { allOff(); window.removeEventListener("keydown", kd, true); window.removeEventListener("keyup", ku, true); window.removeEventListener("blur", allOff); if (midi) for (const inp of midi.inputs.values()) inp.onmidimessage = null; });
  const view = h("div.stack.synth",
    h("div.row.wrap.rec-transport", recBtn, recInfo, sendBtn, saveBtn),
    h("div.row.wrap", h("button.btn.sm", { type: "button", onclick: () => shiftOct(-1), "aria-label": "Octave down" }, "−"), octLbl,
      h("button.btn.sm", { type: "button", onclick: () => shiftOct(1), "aria-label": "Octave up" }, "+"), preset,
      h("button.btn.sm.ghost", { type: "button", onclick: connectMidi }, "Connect MIDI"), midiStatus),
    h("div.synth-scroll", kb),
    h("p.muted.small", "Computer keys: A W S E D F T G Y H U J K play notes, Z and X change the octave."),
    h("div.synth-params", h("label.field", h("span", "Waveform"), wave), ...sliders));
  drawKeys();
  return view;
}
