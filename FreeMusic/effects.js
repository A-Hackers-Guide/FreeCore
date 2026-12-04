// Audio effects, all inside the player's Web Audio chain (between the
// equalizer/normaliser and the analyser), so they work on your own music,
// Internet Archive songs, concerts, classical and downloads. (Radio streams and
// most podcast hosts don't allow browsers to process their audio.)
//
//   Vocal remover   centre-channel cancel (L - R) with the bass kept in mono
//   8D audio        slow automatic left-right panning
//   Bass boost      low shelf at 100 Hz
//   Reverb          convolver with a generated (noise, exponential decay) impulse
//   Key shift       delay-line ("Jungle") pitch shifter: changes the key, not the tempo
//   Vinyl speed     speed changes also change the pitch (preservesPitch off)
//   Mono, balance   downmix and left/right balance
//   Voice boost     podcasts & audiobooks only: rumble cut, presence lift and a
//                   compressor so quiet speakers are as clear as loud ones
//
// Heavy effects (reverb, key shift, 8D) are off on low-end devices unless the
// user turns them on anyway.
import { h, icon, dialog, toast, rangeFill, device } from "../core/core.js";
import * as P from "./player.js";
import { store, emit, isStream, isSpoken, on } from "./store.js";
import { btn } from "./ui.js";

const DEF = { voice: false, vocal: false, eightD: false, eightDRate: 0.12, bass: 0, reverb: 0, room: 2.4, pitch: 0, vinyl: false, mono: false, balance: 0, lowEndOk: false };
let fx = { ...DEF, ...store.get("fx", {}) };
const heavyAllowed = () => !device.lowEnd || fx.lowEndOk;
export const getFx = () => ({ ...fx });
const voiceNow = () => fx.voice && isSpoken(P.player.current);
// Other modules (parametric EQ) add their own stages to the end of the chain:
// { active: () => bool, build: (ctx, inputNode, keep) => outputNode }.
const stages = [];
export function addStage(stage) { stages.push(stage); if (stage.active()) P.ensureGraph(); rebuild(); }
export function rebuildFx() { if (fxActive()) P.ensureGraph(); rebuild(); }
const stagesActive = () => stages.some((s) => { try { return s.active(); } catch { return false; } });
export const fxActive = () => stagesActive() || voiceNow() || fx.vocal || fx.mono || fx.bass > 0 || fx.balance !== 0 || (heavyAllowed() && (fx.eightD || fx.reverb > 0 || fx.pitch !== 0));
export const fxSummary = () => [fx.voice && "Voice boost", fx.vocal && "Vocal remover", fx.eightD && heavyAllowed() && "8D", fx.bass > 0 && `Bass +${fx.bass} dB`, fx.reverb > 0 && heavyAllowed() && "Reverb",
  fx.pitch && heavyAllowed() && `Key ${fx.pitch > 0 ? "+" : ""}${fx.pitch}`, fx.vinyl && "Vinyl speed", fx.mono && "Mono", fx.balance && `Balance ${fx.balance > 0 ? "R" : "L"}${Math.round(Math.abs(fx.balance) * 100)}`].filter(Boolean).join(" · ");

P.setFxWanted(fxActive);
P.setPreservePitch(!fx.vinyl);

/* ---------------------------------------------------------- the chain */
let parts = null;   // { ctx, fxIn, fxOut }
let nodes = [];     // everything built for the current chain (to tear down)
let sources = [];   // oscillators / buffer sources to stop
let irCache = null; // { room, buf }

function teardown() {
  if (!parts) return;
  try { parts.fxIn.disconnect(); } catch {}
  for (const s of sources) { try { s.stop(); } catch {} }
  for (const n of nodes) { try { n.disconnect(); } catch {} }
  nodes = []; sources = [];
}
const keep = (n) => { nodes.push(n); return n; };

function rebuild() {
  if (!parts) return;
  teardown();
  const { ctx, fxIn, fxOut } = parts;
  let at = fxIn;
  const link = (n) => { at.connect(n); at = n; return n; };
  const heavy = heavyAllowed();

  if (voiceNow()) {
    const hp = keep(ctx.createBiquadFilter()); hp.type = "highpass"; hp.frequency.value = 90; link(hp);
    const pres = keep(ctx.createBiquadFilter()); pres.type = "peaking"; pres.frequency.value = 2800; pres.Q.value = 0.9; pres.gain.value = 5; link(pres);
    const c = keep(ctx.createDynamicsCompressor()); c.threshold.value = -30; c.knee.value = 12; c.ratio.value = 5; c.attack.value = 0.004; c.release.value = 0.25; link(c);
    const mk = keep(ctx.createGain()); mk.gain.value = 1.8; link(mk);
  }
  if (fx.vocal) at = vocalRemover(ctx, at);
  if (fx.mono) { const m = keep(ctx.createGain()); m.channelCount = 1; m.channelCountMode = "explicit"; m.channelInterpretation = "speakers"; link(m); }
  if (fx.bass > 0) { const b = keep(ctx.createBiquadFilter()); b.type = "lowshelf"; b.frequency.value = 100; b.gain.value = fx.bass; link(b); }
  if (heavy && fx.pitch) { const j = jungle(ctx, fx.pitch); at.connect(j.input); at = j.output; }
  if (heavy && fx.eightD && ctx.createStereoPanner) {
    const pan = keep(ctx.createStereoPanner());
    const lfo = keep(ctx.createOscillator()); lfo.frequency.value = fx.eightDRate;
    const depth = keep(ctx.createGain()); depth.gain.value = 0.92;
    lfo.connect(depth); depth.connect(pan.pan); lfo.start(); sources.push(lfo);
    link(pan);
  }
  if (fx.balance && ctx.createStereoPanner) { const b = keep(ctx.createStereoPanner()); b.pan.value = fx.balance; link(b); }
  if (heavy && fx.reverb > 0) {
    const mix = keep(ctx.createGain());
    const dry = keep(ctx.createGain()); dry.gain.value = 1 - fx.reverb * 0.45;
    const wet = keep(ctx.createGain()); wet.gain.value = fx.reverb * 0.9;
    const conv = keep(ctx.createConvolver()); conv.buffer = impulse(ctx, fx.room);
    at.connect(dry); dry.connect(mix);
    at.connect(conv); conv.connect(wet); wet.connect(mix);
    at = mix;
  }
  for (const s of stages) {
    try { if (s.active()) at = s.build(ctx, at, keep) || at; } catch (e) { console.warn("FreeMusic: effect stage failed", e); }
  }
  at.connect(fxOut);
}

// L - R removes what's identical in both channels (usually the lead vocal);
// the bass (also centred) is put back from a low-passed mono mix.
function vocalRemover(ctx, from) {
  const split = keep(ctx.createChannelSplitter(2));
  const l = keep(ctx.createGain()), r = keep(ctx.createGain()); r.gain.value = -1;
  const diff = keep(ctx.createGain()); diff.channelCount = 1; diff.channelCountMode = "explicit";
  const hp = keep(ctx.createBiquadFilter()); hp.type = "highpass"; hp.frequency.value = 140;
  const lp = keep(ctx.createBiquadFilter()); lp.type = "lowpass"; lp.frequency.value = 140;
  const out = keep(ctx.createGain()); out.channelCount = 2; out.channelCountMode = "explicit";
  from.connect(split);
  split.connect(l, 0); split.connect(r, 1);
  l.connect(diff); r.connect(diff);
  diff.connect(hp); hp.connect(out);
  from.connect(lp); lp.connect(out);
  return out;
}

function impulse(ctx, seconds) {
  if (irCache && irCache.room === seconds && irCache.rate === ctx.sampleRate) return irCache.buf;
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  irCache = { room: seconds, rate: ctx.sampleRate, buf };
  return buf;
}

// Delay-line pitch shifter (after Chris Wilson's "Jungle"): two delay lines
// whose delay ramps up or down, cross-faded so the jumps aren't heard.
function jungle(ctx, semitones) {
  const delayTime = 0.1, fadeTime = 0.05, bufferTime = 0.1;
  const sr = ctx.sampleRate;
  const fadeBuffer = (() => {
    const l1 = bufferTime * sr, l2 = (bufferTime - 2 * fadeTime) * sr, len = Math.floor(l1 + l2);
    const b = ctx.createBuffer(1, len, sr), p = b.getChannelData(0);
    const fl = fadeTime * sr, i1 = fl, i2 = l1 - fl;
    for (let i = 0; i < l1; i++) p[i] = i < i1 ? Math.sqrt(i / fl) : i >= i2 ? Math.sqrt(1 - (i - i2) / fl) : 1;
    return b;
  })();
  const delayBuffer = (up) => {
    const l1 = bufferTime * sr, l2 = (bufferTime - 2 * fadeTime) * sr, len = Math.floor(l1 + l2);
    const b = ctx.createBuffer(1, len, sr), p = b.getChannelData(0);
    for (let i = 0; i < l1; i++) p[i] = up ? (l1 - i) / len : i / l1;
    return b;
  };
  const down = delayBuffer(false), upB = delayBuffer(true);
  const src = (buf) => { const s = keep(ctx.createBufferSource()); s.buffer = buf; s.loop = true; sources.push(s); return s; };
  const input = keep(ctx.createGain()), output = keep(ctx.createGain());
  const m1 = src(down), m2 = src(down), m3 = src(upB), m4 = src(upB);
  const g1 = keep(ctx.createGain()), g2 = keep(ctx.createGain()), g3 = keep(ctx.createGain()), g4 = keep(ctx.createGain());
  m1.connect(g1); m2.connect(g2); m3.connect(g3); m4.connect(g4);
  const mg1 = keep(ctx.createGain()), mg2 = keep(ctx.createGain());
  g1.connect(mg1); g3.connect(mg1); g2.connect(mg2); g4.connect(mg2);
  const d1 = keep(ctx.createDelay(1)), d2 = keep(ctx.createDelay(1));
  mg1.connect(d1.delayTime); mg2.connect(d2.delayTime);
  const f1 = src(fadeBuffer), f2 = src(fadeBuffer);
  const mix1 = keep(ctx.createGain()), mix2 = keep(ctx.createGain()); mix1.gain.value = 0; mix2.gain.value = 0;
  f1.connect(mix1.gain); f2.connect(mix2.gain);
  input.connect(d1); input.connect(d2); d1.connect(mix1); d2.connect(mix2); mix1.connect(output); mix2.connect(output);
  // Pitch ratio r = 1 ± 0.5·|mult| (see the delay ramps above).
  const r = Math.pow(2, semitones / 12);
  const mult = r >= 1 ? 2 * (r - 1) : -2 * (1 - r);
  const upward = mult > 0;
  g1.gain.value = g2.gain.value = upward ? 0 : 1;
  g3.gain.value = g4.gain.value = upward ? 1 : 0;
  mg1.gain.value = mg2.gain.value = 0.5 * delayTime * Math.abs(mult);
  const t = ctx.currentTime + 0.05, t2 = t + bufferTime - fadeTime;
  m1.start(t); m2.start(t2); m3.start(t); m4.start(t2); f1.start(t); f2.start(t2);
  return { input, output };
}

P.onGraph((p) => { parts = p; rebuild(); });
// Voice boost follows what's playing (only spoken word gets it).
let lastSpoken = null;
on("track", (t) => { const sp = isSpoken(t); if (fx.voice && sp !== lastSpoken) { if (sp) P.ensureGraph(); rebuild(); } lastSpoken = sp; });

export function setFx(patch) {
  fx = { ...fx, ...patch };
  store.set("fx", fx);
  if ("vinyl" in patch) P.setPreservePitch(!fx.vinyl);
  if (fxActive()) P.ensureGraph();
  rebuild();
  emit("fx", getFx());
}
export function resetFx() { setFx({ ...DEF, lowEndOk: fx.lowEndOk }); }

/* ------------------------------------------------------------- the sheet */
export function openEffects() {
  const t = P.player.current;
  const sw = (key, label, sub) => {
    const input = h("input", { type: "checkbox", checked: !!fx[key], onchange: () => setFx({ [key]: input.checked }), "aria-label": label });
    return h("label.setting", h("div.grow", h("div", label), sub ? h("div.muted.small", sub) : null), h("span.switch", input, h("i")));
  };
  const slider = (key, label, min, max, step, fmtV, sub) => {
    const val = h("span.fx-val", fmtV(fx[key]));
    const r = h("input.range", { type: "range", min, max, step, value: fx[key], "aria-label": label });
    rangeFill(r);
    r.addEventListener("input", () => { val.textContent = fmtV(+r.value); setFx({ [key]: +r.value }); });
    return h("div.fx-slider", h("div.row", h("span.grow", label), val), r, sub ? h("div.muted.small", sub) : null);
  };
  const heavyNote = device.lowEnd ? h("label.setting", h("div.grow", h("div", "Use heavy effects on this device"), h("div.muted.small", "This looks like a low-power device, so reverb, key shift and 8D are off to keep playback smooth.")),
    h("span.switch", h("input", { type: "checkbox", checked: fx.lowEndOk, onchange: (e) => setFx({ lowEndOk: e.target.checked }) }), h("i"))) : null;
  const body = h("div.stack.fx-sheet",
    sw("voice", "Voice boost (podcasts & audiobooks)", "Cuts rumble, lifts voices and evens out loud and quiet speakers. Works for audiobooks and downloaded episodes."),
    sw("vocal", "Vocal remover (karaoke)", "Cancels what's in the centre of the stereo mix, usually the lead vocal. Works best on studio recordings."),
    sw("eightD", "8D audio", "The sound slowly circles around your head. Best with headphones."),
    slider("eightDRate", "8D speed", 0.04, 0.5, 0.01, (v) => `${(1 / v).toFixed(0)} s per turn`),
    slider("bass", "Bass boost", 0, 12, 1, (v) => (v ? `+${v} dB` : "Off")),
    slider("reverb", "Reverb", 0, 1, 0.05, (v) => (v ? Math.round(v * 100) + "%" : "Off")),
    slider("room", "Room size", 0.6, 6, 0.2, (v) => v < 1.5 ? "Small room" : v < 3 ? "Hall" : v < 4.5 ? "Cathedral" : "Canyon"),
    slider("pitch", "Key shift", -6, 6, 1, (v) => (v ? `${v > 0 ? "+" : ""}${v} semitone${Math.abs(v) === 1 ? "" : "s"}` : "Original key"), "Changes the key without changing the tempo (handy for singing along or practising)."),
    sw("vinyl", "Vinyl speed", "Speed changes (Now playing → speed) also change the pitch, like a turntable."),
    sw("mono", "Mono", "Both ears get the same sound (one earbud, hearing in one ear)."),
    slider("balance", "Balance", -1, 1, 0.05, (v) => (Math.abs(v) < 0.01 ? "Centre" : (v < 0 ? "Left " : "Right ") + Math.round(Math.abs(v) * 100) + "%")),
    heavyNote,
    h("div.row.wrap", btn("history", "Turn all off", () => { resetFx(); dialogClose && dialogClose(); toast("Effects off."); }, "ghost sm"), h("span.grow"), h("span.muted.small", "Saved automatically")),
    t && P.processingFor && !P.processingFor(t) ? h("p.note.small", h("span", { html: icon("info") }), isStream(t) ? "Radio stations don't allow browsers to process their audio, so effects don't apply to them." : "This podcast's host doesn't allow audio processing. Download the episode to use effects.") : null,
    !(window.AudioContext || window.webkitAudioContext) ? h("p.note.small", "This browser doesn't support Web Audio, so effects aren't available.") : null);
  let dialogClose;
  dialog({ title: "Audio effects", body, wide: true, onOpen: (_, c) => { dialogClose = c; } });
}
