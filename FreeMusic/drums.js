// Drum machine: a 16-step, 8-instrument sequencer. Every sound is synthesised
// with Web Audio (no samples), so there's nothing to license. Tempo, swing,
// per-instrument volume, preset patterns; the beat can be saved as WAV or sent
// to the recorder as a track.
import { h, icon, toast, downloadBlob, clamp, rangeFill } from "../core/core.js";
import { store } from "./store.js";
import { encodeWAV, peakOf } from "./audiomath.js";

// Scales a render down if it would clip in a 16-bit WAV.
export function safeLevel(ch) {
  const p = peakOf(ch);
  if (p > 0.98) { const g = 0.98 / p; for (const c of ch) for (let i = 0; i < c.length; i++) c[i] *= g; }
  return ch;
}
import { audioCtx, whenGone, FS } from "./studio.js";
import { safeOut } from "./safeout.js";

const STEPS = 16;
let noiseBuf = null;
function noise(ctx) {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate && noiseBuf._ctx === ctx) return noiseBuf;
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = b.getChannelData(0);
  let s = 12345;
  for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x3fffffff) - 1; }
  b._ctx = ctx;
  return (noiseBuf = b);
}
const env = (g, at, peak, dec) => { g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, at + dec); };
function noiseHit(ctx, out, at, { type = "highpass", f = 7000, q = 0.7, peak = 0.5, dec = 0.05 }) {
  const s = ctx.createBufferSource(); s.buffer = noise(ctx);
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const g = ctx.createGain(); env(g, at, peak, dec);
  s.connect(fl); fl.connect(g); g.connect(out);
  s.start(at, Math.random() * 0.5); s.stop(at + dec + 0.05);
}
function tone(ctx, out, at, { f0, f1, dec, peak = 0.9, type = "sine", fdec = 0.08 }) {
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + fdec);
  const g = ctx.createGain(); env(g, at, peak, dec);
  o.connect(g); g.connect(out); o.start(at); o.stop(at + dec + 0.05);
}
export const KIT = [
  { id: "kick", name: "Kick", play: (c, o, t, v) => tone(c, o, t, { f0: 150, f1: 42, dec: 0.45, peak: v, fdec: 0.12 }) },
  { id: "snare", name: "Snare", play: (c, o, t, v) => { tone(c, o, t, { f0: 240, f1: 160, dec: 0.12, peak: v * 0.5, type: "triangle" }); noiseHit(c, o, t, { type: "highpass", f: 1800, peak: v * 0.6, dec: 0.18 }); } },
  { id: "clap", name: "Clap", play: (c, o, t, v) => { for (const d of [0, 0.011, 0.022]) noiseHit(c, o, t + d, { type: "bandpass", f: 1200, q: 1.2, peak: v * 0.55, dec: d === 0.022 ? 0.16 : 0.02 }); } },
  { id: "hat", name: "Closed hat", play: (c, o, t, v) => noiseHit(c, o, t, { f: 8000, peak: v * 0.35, dec: 0.045 }) },
  { id: "open", name: "Open hat", play: (c, o, t, v) => noiseHit(c, o, t, { f: 7000, peak: v * 0.3, dec: 0.32 }) },
  { id: "ltom", name: "Low tom", play: (c, o, t, v) => tone(c, o, t, { f0: 160, f1: 90, dec: 0.35, peak: v * 0.8, fdec: 0.2 }) },
  { id: "htom", name: "High tom", play: (c, o, t, v) => tone(c, o, t, { f0: 260, f1: 160, dec: 0.28, peak: v * 0.75, fdec: 0.18 }) },
  { id: "bell", name: "Cowbell", play: (c, o, t, v) => { for (const f of [540, 800]) tone(c, o, t, { f0: f, f1: f, dec: 0.25, peak: v * 0.18, type: "square" }); } },
];
const row = (s) => [...s].map((c) => (c === "x" ? 2 : c === "o" ? 1 : 0));
export const PRESETS = {
  four: { name: "Four on the floor", bpm: 124, p: { kick: "x...x...x...x...", clap: "....x.......x...", hat: "..o...o...o...o.", open: "..x...x...x...x." } },
  boom: { name: "Boom bap", bpm: 90, p: { kick: "x......x..x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.xo" } },
  rock: { name: "Rock", bpm: 110, p: { kick: "x.......x.x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x." } },
  bossa: { name: "Bossa nova", bpm: 128, p: { kick: "x..x..x.x..x..x.", bell: "x..x..x...x..x..", hat: "xoxoxoxoxoxoxoxo" } },
  trap: { name: "Trap", bpm: 140, p: { kick: "x.....x...x.....", snare: "........x.......", hat: "xxxxxxxoxxxxxxxx", open: "...............x" } },
  empty: { name: "Empty", bpm: 100, p: {} },
};
export function presetGrid(id) {
  const pr = PRESETS[id] || PRESETS.empty;
  return KIT.map((k) => (pr.p[k.id] ? row(pr.p[k.id].padEnd(STEPS, ".")).slice(0, STEPS) : Array(STEPS).fill(0)));
}
const loadState = () => {
  const s = store.get("drums", null);
  const ok = s && Array.isArray(s.grid) && s.grid.length === KIT.length && s.grid.every((r) => Array.isArray(r) && r.length === STEPS);
  return ok ? { bpm: clamp(+s.bpm || 100, 40, 240), swing: clamp(+s.swing || 0, 0, 0.6), grid: s.grid.map((r) => r.map((v) => clamp(v | 0, 0, 2))), vol: KIT.map((k, i) => (s.vol && isFinite(+s.vol[i]) ? clamp(+s.vol[i], 0, 1.5) : 1)) }
    : { bpm: PRESETS.boom.bpm, swing: 0.1, grid: presetGrid("boom"), vol: KIT.map(() => 1) };
};
// Time of step i (seconds from the bar start), with swing on the off-beats.
export const stepTime = (i, bpm, swing) => { const s = 60 / bpm / 4; return i * s + (i % 2 ? swing * s : 0); };

// Renders `bars` bars offline to stereo channels.
export async function renderBeat(st, bars = 4) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const barLen = (60 / st.bpm) * 4;
  const len = Math.ceil((barLen * bars + 0.6) * FS);
  const ctx = new OAC(2, len, FS);
  const master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
  const outs = KIT.map((k, i) => { const g = ctx.createGain(); g.gain.value = st.vol[i]; g.connect(master); return g; });
  for (let b = 0; b < bars; b++) for (let s = 0; s < STEPS; s++) KIT.forEach((k, i) => {
    const v = st.grid[i][s];
    if (v) k.play(ctx, outs[i], 0.01 + b * barLen + stepTime(s, st.bpm, st.swing), v === 2 ? 1 : 0.55);
  });
  const ab = await ctx.startRendering();
  return safeLevel([new Float32Array(ab.getChannelData(0)), new Float32Array(ab.getChannelData(1))]);
}

export function drumsView(page) {
  const st = loadState();
  const persist = () => store.set("drums", st);
  let timer = 0, step = 0, nextAt = 0, ctx = null, outs = null;
  const cells = [];
  const grid = h("div.drum-grid", { role: "grid", "aria-label": "Drum pattern: tap a cell to cycle off, soft, loud" });
  KIT.forEach((k, i) => {
    const vol = h("input.range", { type: "range", min: 0, max: 1.5, step: 0.05, value: st.vol[i], "aria-label": k.name + " volume", oninput: () => { st.vol[i] = +vol.value; if (outs) outs[i].gain.value = st.vol[i]; persist(); } });
    rangeFill(vol);
    const r = h("div.drum-row", { role: "row" },
      h("button.drum-name", { type: "button", title: "Hear " + k.name, onclick: () => { const c = audioCtx(); ensureOuts(c); k.play(c, outs[i], c.currentTime + 0.01, 1); } }, k.name),
      ...Array.from({ length: STEPS }, (_, s) => {
        const b = h("button.drum-cell" + (s % 4 === 0 ? ".beat" : ""), { type: "button", role: "gridcell", "aria-label": `${k.name} step ${s + 1}` });
        const paint = () => { const v = st.grid[i][s]; b.dataset.v = v; b.setAttribute("aria-pressed", v ? "true" : "false"); b.title = v === 2 ? "Loud" : v === 1 ? "Soft" : "Off"; };
        b.onclick = () => { st.grid[i][s] = (st.grid[i][s] + 1) % 3; paint(); persist(); };
        b.oncontextmenu = (e) => { e.preventDefault(); st.grid[i][s] = 0; paint(); persist(); };
        paint();
        (cells[s] = cells[s] || []).push(b);
        b._paint = paint;
        return b;
      }),
      h("span.drum-vol", vol));
    grid.append(r);
  });
  const repaint = () => cells.flat().forEach((b) => b._paint());
  function ensureOuts(c) {
    if (outs && ctx === c) return;
    ctx = c;
    const master = c.createGain(); master.gain.value = 0.8; master.connect(safeOut(c));
    outs = KIT.map((k, i) => { const g = c.createGain(); g.gain.value = st.vol[i]; g.connect(master); return g; });
  }
  const showStep = (s) => cells.forEach((col, i) => col.forEach((b) => b.classList.toggle("now", i === s)));
  const tick = () => {
    const c = ctx;
    while (nextAt < c.currentTime + 0.12) {
      const s = step % STEPS;
      const barStart = nextAt - stepTime(s, st.bpm, st.swing);
      KIT.forEach((k, i) => { const v = st.grid[i][s]; if (v) k.play(c, outs[i], nextAt, v === 2 ? 1 : 0.55); });
      const shown = s, delay = Math.max(0, (nextAt - c.currentTime) * 1000);
      setTimeout(() => timer && showStep(shown), delay);
      step++;
      const ns = step % STEPS;
      nextAt = (ns === 0 ? barStart + (60 / st.bpm) * 4 : barStart) + stepTime(ns, st.bpm, st.swing);
    }
  };
  const playBtn = h("button.btn.primary", { type: "button" }, h("span", { html: icon("play"), style: "display:contents" }), h("span", "Play"));
  const stop = () => { clearInterval(timer); timer = 0; showStep(-1); playBtn.lastChild.textContent = "Play"; playBtn.firstChild.innerHTML = icon("play"); };
  playBtn.onclick = () => {
    if (timer) return stop();
    try { const c = audioCtx(); ensureOuts(c); step = 0; nextAt = c.currentTime + 0.08; tick(); timer = setInterval(tick, 25); }
    catch (e) { return toast(e.message); }
    playBtn.lastChild.textContent = "Stop"; playBtn.firstChild.innerHTML = icon("stop");
  };
  const bpm = h("input.input", { type: "number", min: 40, max: 240, value: st.bpm, "aria-label": "Tempo (BPM)", style: "width:5.5em",
    onchange: () => { st.bpm = clamp(Math.round(+bpm.value) || 100, 40, 240); bpm.value = st.bpm; persist(); } });
  const swing = h("input.range", { type: "range", min: 0, max: 0.6, step: 0.02, value: st.swing, "aria-label": "Swing", oninput: () => { st.swing = +swing.value; persist(); } });
  rangeFill(swing);
  const preset = h("select.input", { "aria-label": "Preset pattern", onchange: () => {
    if (!preset.value) return;
    st.grid = presetGrid(preset.value); st.bpm = PRESETS[preset.value].bpm; bpm.value = st.bpm; repaint(); persist(); preset.value = "";
  } }, h("option", { value: "" }, "Load a pattern…"), Object.entries(PRESETS).map(([k, p]) => h("option", { value: k }, p.name)));
  const bars = h("select.input", { "aria-label": "Bars to export" }, [1, 2, 4, 8, 16].map((n) => h("option", { value: n, selected: n === 4 }, n + (n === 1 ? " bar" : " bars"))));
  const exportWav = async () => { const ch = await renderBeat(st, +bars.value); downloadBlob(new Blob([encodeWAV(ch, FS)], { type: "audio/wav" }), `FreeMusic beat ${st.bpm} bpm.wav`); };
  const send = async () => { const ch = await renderBeat(st, +bars.value); const m = await import("./studio.js"); await m.addTake(`Beat ${st.bpm} bpm`, ch); };
  whenGone(page, stop);
  return h("div.stack.drums",
    h("div.row.wrap.rec-transport", playBtn, h("label.row.small", "Tempo ", bpm), h("label.field.drum-swing", h("span", "Swing"), swing), preset),
    h("div.drum-scroll", grid),
    h("p.muted.small", "Tap a step to cycle off → soft → loud; right-click clears it. Tap an instrument's name to hear it."),
    h("div.row.wrap", bars,
      h("button.btn", { type: "button", onclick: send }, h("span", { html: icon("playlistAdd"), style: "display:contents" }), "Send to recorder"),
      h("button.btn", { type: "button", onclick: exportWav }, h("span", { html: icon("download"), style: "display:contents" }), "Save WAV"),
      h("button.btn.ghost", { type: "button", onclick: () => { st.grid = presetGrid("empty"); repaint(); persist(); } }, "Clear")));
}
