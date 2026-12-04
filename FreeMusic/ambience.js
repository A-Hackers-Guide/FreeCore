// Sleep & focus sounds, generated on this device with Web Audio (nothing is
// downloaded, so they work offline): white / pink / brown noise, rain, ocean,
// fan and binaural beats, mixed with a volume per sound, plus a sleep timer
// with a slow fade-out. And a Pomodoro "Focus timer" that can pause / resume
// whatever music is playing at each break.
import { h, icon, fmt, toast, rangeFill, haptic } from "../core/core.js";
import * as P from "./player.js";
import { store, emit, onWhile } from "./store.js";
import { btn, pageHead } from "./ui.js";
import { safeOut } from "./safeout.js";

/* ============================================================= the sounds */
export const SOUNDS = [
  { id: "rain", name: "Rain", icon: "🌧", sub: "Steady rain with drops" },
  { id: "ocean", name: "Ocean", icon: "🌊", sub: "Slow waves on a beach" },
  { id: "fan", name: "Fan", icon: "🌀", sub: "Soft hum of a fan" },
  { id: "white", name: "White noise", icon: "◻", sub: "Bright, masks voices" },
  { id: "pink", name: "Pink noise", icon: "◼", sub: "Balanced, like steady wind" },
  { id: "brown", name: "Brown noise", icon: "▪", sub: "Deep rumble, great for sleep" },
  { id: "binaural", name: "Binaural beats", icon: "🎧", sub: "Use headphones" },
];
export const BEATS = [[2, "Delta 2 Hz · deep sleep"], [6, "Theta 6 Hz · meditation"], [10, "Alpha 10 Hz · relax"], [16, "Beta 16 Hz · focus"], [40, "Gamma 40 Hz · alertness"]];
const PRESETS = [
  ["Deep sleep", { brown: 0.7, rain: 0.35 }],
  ["Rainy night", { rain: 0.8, fan: 0.2 }],
  ["Beach", { ocean: 0.8, pink: 0.12 }],
  ["Focus", { pink: 0.4, binaural: 0.25 }, { beat: 16 }],
  ["Bedroom fan", { fan: 0.75 }],
];
const DEF = { vol: { rain: 0.6, ocean: 0.6, fan: 0.6, white: 0.4, pink: 0.5, brown: 0.6, binaural: 0.3 }, on: {}, master: 0.8, beat: 10, carrier: 200, fadeMin: 5 };
let cfg = { ...DEF, ...store.get("ambience", {}) };
cfg.vol = { ...DEF.vol, ...(cfg.vol || {}) };
cfg.on = {}; // never start making noise by itself after a reload
const save = () => store.set("ambience", { ...cfg, on: {} });

let ctx = null, master = null, timerGain = null;
const voices = new Map(); // id -> { gain, stop() }
let sleepAt = 0, sleepTick = 0, fadeLen = 0;

function context() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  timerGain = ctx.createGain();
  master = ctx.createGain();
  master.gain.value = cfg.master;
  master.connect(timerGain);
  timerGain.connect(safeOut(ctx));
  return ctx;
}

// Noise buffers are computed once and looped (a few seconds is enough).
const bufs = {};
function noiseBuffer(kind) {
  if (bufs[kind]) return bufs[kind];
  const sr = ctx.sampleRate, len = Math.floor(sr * (kind === "rain" ? 7 : 5));
  const b = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "white") d[i] = w * 0.5;
      else if (kind === "pink" || kind === "rain") {
        // Paul Kellet's refined pink noise filter.
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      } else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } // brown: leaky random walk
    }
    if (kind === "rain") {
      // Raindrops: short bright ticks of different sizes scattered over the loop.
      const drops = Math.floor(len / sr * 90);
      for (let k = 0; k < drops; k++) {
        const at = Math.floor(Math.random() * (len - 2000)), amp = 0.08 + Math.random() ** 3 * 0.6, dec = 80 + Math.random() * 600;
        for (let j = 0; j < 1400; j++) d[at + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / dec);
      }
    }
    // Fade the loop seam.
    const f = Math.min(2000, len / 10);
    for (let i = 0; i < f; i++) { const k = i / f; d[i] *= k; d[len - 1 - i] *= k; }
  }
  return (bufs[kind] = b);
}

function startVoice(id) {
  if (!context() || voices.has(id)) return;
  const out = ctx.createGain();
  out.gain.value = 0;
  out.gain.setTargetAtTime(cfg.vol[id], ctx.currentTime, 0.4);
  out.connect(master);
  const stops = [];
  const loop = (kind) => { const s = ctx.createBufferSource(); s.buffer = noiseBuffer(kind); s.loop = true; s.loopStart = 0; s.start(ctx.currentTime, Math.random() * 2); stops.push(s); return s; };
  const osc = (type, freq) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.start(); stops.push(o); return o; };
  const filt = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  if (id === "white" || id === "pink" || id === "brown") loop(id).connect(out);
  else if (id === "rain") { const hp = filt("highpass", 400), lp = filt("lowpass", 9000); loop("rain").connect(hp); hp.connect(lp); lp.connect(out); }
  else if (id === "ocean") {
    // Brown noise through a low-pass whose level and brightness swell like waves.
    const lp = filt("lowpass", 700), swell = ctx.createGain(); swell.gain.value = 0.55;
    const lfo = osc("sine", 0.085), depth = ctx.createGain(); depth.gain.value = 0.45;
    const lfo2 = osc("sine", 0.085), bright = ctx.createGain(); bright.gain.value = 450;
    lfo.connect(depth); depth.connect(swell.gain); lfo2.connect(bright); bright.connect(lp.frequency);
    loop("brown").connect(lp); lp.connect(swell); swell.connect(out);
    const hiss = filt("bandpass", 2500, 0.4), hg = ctx.createGain(); hg.gain.value = 0.05;
    const lfo3 = osc("sine", 0.085), hd = ctx.createGain(); hd.gain.value = 0.05; lfo3.connect(hd); hd.connect(hg.gain);
    loop("pink").connect(hiss); hiss.connect(hg); hg.connect(out);
  } else if (id === "fan") {
    const lp = filt("lowpass", 520, 1.2), blade = ctx.createGain(); blade.gain.value = 0.9;
    const lfo = osc("sine", 18), depth = ctx.createGain(); depth.gain.value = 0.08; lfo.connect(depth); depth.connect(blade.gain);
    loop("pink").connect(lp); lp.connect(blade); blade.connect(out);
    const hum = osc("sine", 96), hg = ctx.createGain(); hg.gain.value = 0.025; hum.connect(hg); hg.connect(out);
  } else if (id === "binaural") {
    const merge = ctx.createChannelMerger(2);
    const l = osc("sine", cfg.carrier), r = osc("sine", cfg.carrier + cfg.beat);
    const lg = ctx.createGain(), rg = ctx.createGain(); lg.gain.value = rg.gain.value = 0.35;
    l.connect(lg); r.connect(rg); lg.connect(merge, 0, 0); rg.connect(merge, 0, 1); merge.connect(out);
    voices.set(id, { gain: out, stops, retune: () => { r.frequency.setTargetAtTime(cfg.carrier + cfg.beat, ctx.currentTime, 0.3); l.frequency.setTargetAtTime(cfg.carrier, ctx.currentTime, 0.3); } });
  }
  if (!voices.has(id)) voices.set(id, { gain: out, stops });
  if (ctx.state !== "running") ctx.resume().catch(() => {});
}
function stopVoice(id) {
  const v = voices.get(id);
  if (!v) return;
  voices.delete(id);
  v.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
  setTimeout(() => { v.stops.forEach((s) => { try { s.stop(); } catch {} }); try { v.gain.disconnect(); } catch {} }, 1200);
}

export const ambienceOn = () => voices.size > 0;
export function setSound(id, on) {
  cfg.on[id] = !!on;
  if (on) startVoice(id); else stopVoice(id);
  if (!voices.size) setSleep(0);
  emit("ambience");
}
export function setSoundVolume(id, v) {
  cfg.vol[id] = v; save();
  const vo = voices.get(id);
  if (vo) vo.gain.gain.setTargetAtTime(v, ctx.currentTime, 0.1);
}
export function setMaster(v) { cfg.master = v; save(); if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.1); }
export function setBeat(beat) { cfg.beat = beat; save(); const v = voices.get("binaural"); if (v && v.retune) v.retune(); emit("ambience"); }
export function stopAll() { [...voices.keys()].forEach((id) => { cfg.on[id] = false; stopVoice(id); }); setSleep(0); emit("ambience"); }
export function applyPreset(mix, extra = {}) {
  stopAll();
  Object.assign(cfg, extra);
  for (const [id, v] of Object.entries(mix)) { cfg.vol[id] = v; setSound(id, true); }
  save(); emit("ambience");
}
export function toggleAmbience() {
  if (ambienceOn()) { stopAll(); toast("Sleep sounds off."); }
  else { applyPreset(PRESETS[0][1]); toast("Playing sleep sounds: " + PRESETS[0][0] + "."); }
}

// Sleep timer with a slow fade-out (cfg.fadeMin minutes at the end).
export function setSleep(min) {
  clearInterval(sleepTick);
  sleepAt = min ? Date.now() + min * 60000 : 0;
  fadeLen = Math.min(cfg.fadeMin * 60000, (min || 0) * 60000 * 0.5);
  if (timerGain) timerGain.gain.setTargetAtTime(1, ctx.currentTime, 0.2);
  if (sleepAt) sleepTick = setInterval(() => {
    const left = sleepAt - Date.now();
    if (left <= 0) { stopAll(); toast("Sleep sounds stopped. Good night!"); return; }
    if (timerGain && left < fadeLen) timerGain.gain.setTargetAtTime(Math.max(0.0001, left / fadeLen) ** 2, ctx.currentTime, 0.5);
    emit("ambienceTimer", left);
  }, 1000);
  emit("ambienceTimer", sleepAt ? sleepAt - Date.now() : 0);
}
export const sleepLeft = () => (sleepAt ? Math.max(0, sleepAt - Date.now()) : 0);

/* ============================================================ focus timer */
const FDEF = { focus: 25, short: 5, long: 15, every: 4, music: true, chime: true };
let fset = { ...FDEF, ...store.get("focusTimer", {}) };
const focus = { phase: "focus", running: false, endAt: 0, left: fset.focus * 60000, done: 0, tick: 0 };
const phaseLen = (p) => (p === "focus" ? fset.focus : p === "short" ? fset.short : fset.long) * 60000;
const phaseName = (p) => (p === "focus" ? "Focus" : p === "short" ? "Short break" : "Long break");

function chime(up = true) {
  if (!fset.chime || !context()) return;
  const t = ctx.currentTime;
  [0, 0.18, 0.36].forEach((d, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine"; o.frequency.value = (up ? [660, 880, 1320] : [880, 660, 440])[i];
    g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(0.25, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.9);
    o.connect(g); g.connect(safeOut(ctx)); o.start(t + d); o.stop(t + d + 1);
  });
  if (ctx.state !== "running") ctx.resume().catch(() => {});
}
function focusTick() {
  if (!focus.running) return;
  focus.left = Math.max(0, focus.endAt - Date.now());
  if (focus.left <= 0) {
    const was = focus.phase;
    if (was === "focus") focus.done++;
    focus.phase = was === "focus" ? (focus.done % fset.every === 0 ? "long" : "short") : "focus";
    focus.left = phaseLen(focus.phase);
    focus.endAt = Date.now() + focus.left;
    chime(focus.phase === "focus");
    haptic("success");
    toast(focus.phase === "focus" ? "Break's over: back to focus." : `${phaseName(focus.phase)}: ${focus.phase === "long" ? fset.long : fset.short} minutes.`);
    if (fset.music && P.player.current) { if (focus.phase === "focus") P.play(); else P.pause(); }
    if (document.hidden && "Notification" in window && Notification.permission === "granted") { try { new Notification("FreeMusic focus timer", { body: phaseName(focus.phase), icon: "icon-192.png", silent: true }); } catch {} }
  }
  emit("focus", focusState());
}
export const focusState = () => ({ ...focus, total: phaseLen(focus.phase), name: phaseName(focus.phase) });
export function focusStart() {
  if (focus.running) return;
  focus.running = true;
  focus.endAt = Date.now() + focus.left;
  clearInterval(focus.tick);
  focus.tick = setInterval(focusTick, 500);
  if (fset.music && focus.phase === "focus" && P.player.current && !P.player.playing) P.play();
  if ("Notification" in window && Notification.permission === "default") Notification.requestPermission().catch(() => {});
  emit("focus", focusState());
}
export function focusPause() { if (!focus.running) return; focus.running = false; focus.left = Math.max(0, focus.endAt - Date.now()); clearInterval(focus.tick); emit("focus", focusState()); }
export function focusReset() { focusPause(); focus.phase = "focus"; focus.done = 0; focus.left = phaseLen("focus"); emit("focus", focusState()); }
export function focusSkip() { focus.endAt = Date.now(); if (!focus.running) { focus.running = true; focus.tick = setInterval(focusTick, 500); } focusTick(); }
export const focusToggle = () => (focus.running ? focusPause() : focusStart());

/* ================================================================== page */
export function soundsPage(query = {}) {
  const tab = query.tab === "focus" ? "focus" : "sounds";
  const body = h("div");
  const page = h("div.page.sounds-page",
    pageHead("Sleep & focus"),
    h("div.chips.tabs", { role: "tablist" },
      h("a.chip" + (tab === "sounds" ? ".on" : ""), { href: "#/sounds", role: "tab", "aria-selected": String(tab === "sounds") }, "Sleep sounds"),
      h("a.chip" + (tab === "focus" ? ".on" : ""), { href: "#/sounds?tab=focus", role: "tab", "aria-selected": String(tab === "focus") }, "Focus timer")),
    body);
  body.append(tab === "focus" ? focusView(page) : mixerView(page));
  return page;
}

function mixerView(page) {
  if (!(window.AudioContext || window.webkitAudioContext)) return h("div.empty", h("h3", "Not available"), h("p", "This browser doesn't support Web Audio, which these sounds are made with."));
  const cards = SOUNDS.map((s) => {
    const vol = h("input.range", { type: "range", min: 0, max: 1, step: 0.01, value: cfg.vol[s.id], "aria-label": s.name + " volume" });
    rangeFill(vol);
    vol.addEventListener("input", () => setSoundVolume(s.id, +vol.value));
    const toggle = h("button.sound-toggle", { type: "button", "aria-pressed": "false", "aria-label": `${s.name}: ${s.sub}`, onclick: () => { setSound(s.id, !voices.has(s.id)); haptic("select"); } },
      h("span.sound-ic", { "aria-hidden": "true" }, s.icon), h("span.sound-name", s.name), h("span.sound-sub", s.sub));
    const extra = s.id === "binaural" ? h("select.input.sm", { "aria-label": "Beat frequency", onchange: (e) => setBeat(+e.target.value) }, BEATS.map(([v, l]) => h("option", { value: v, selected: cfg.beat === v }, l))) : null;
    const card = h("div.card.sound-card", toggle, vol, extra);
    return { s, card, toggle };
  });
  const sync = () => cards.forEach(({ s, card, toggle }) => { const on = voices.has(s.id); card.classList.toggle("on", on); toggle.setAttribute("aria-pressed", String(on)); });
  const masterR = h("input.range", { type: "range", min: 0, max: 1, step: 0.01, value: cfg.master, "aria-label": "Master volume" });
  rangeFill(masterR);
  masterR.addEventListener("input", () => setMaster(+masterR.value));
  const timerLabel = h("span.muted.small");
  const showTimer = () => { const l = sleepLeft(); timerLabel.textContent = l ? `Stops in ${fmt.time(l / 1000)} (fades out over the last ${Math.round(Math.min(cfg.fadeMin, l / 60000))} min)` : "No timer: plays until you stop it."; };
  const timers = h("div.chips.wrap", [15, 30, 45, 60, 90, 120, 240].map((m) => h("button.chip", { type: "button", onclick: () => { if (!voices.size) return toast("Turn on a sound first."); setSleep(m); toast(`Sounds will fade out and stop in ${m < 60 ? m + " minutes" : m / 60 + " h"}.`); } }, m < 60 ? m + " min" : m / 60 + " h")),
    h("button.chip", { type: "button", onclick: () => setSleep(0) }, "No timer"));
  const fade = h("select.input.sm", { "aria-label": "Fade-out length", onchange: (e) => { cfg.fadeMin = +e.target.value; save(); showTimer(); } }, [1, 3, 5, 10, 15].map((m) => h("option", { value: m, selected: cfg.fadeMin === m }, `Fade over ${m} min`)));
  const view = h("div.stack",
    h("p.muted", "Made on your device, so they work offline and never run out. Mix as many as you like."),
    h("div.chips.wrap.presets", PRESETS.map(([name, mix, extra]) => h("button.chip", { type: "button", onclick: () => { applyPreset(mix, extra); toast(name); } }, name)),
      h("button.chip", { type: "button", onclick: () => stopAll() }, h("span", { html: icon("stop"), style: "display:contents" }), "Stop all")),
    h("div.sound-grid", cards.map((c) => c.card)),
    h("div.card.stack",
      h("div.row", h("span", { html: icon("volume"), style: "display:contents" }), h("strong", "Master volume"), masterR),
      h("div.row.wrap", h("span", { html: icon("sleep"), style: "display:contents" }), h("strong.grow", "Sleep timer"), fade), timers, timerLabel),
    h("p.muted.small", "Binaural beats need headphones: each ear hears a slightly different tone and your brain hears the difference as a slow beat. Sounds keep playing while you browse the rest of FreeMusic, and mix with your music."));
  sync(); showTimer();
  onWhile(page, "ambience", () => { sync(); showTimer(); });
  onWhile(page, "ambienceTimer", showTimer);
  return view;
}

function focusView(page) {
  const R = 54, C = 2 * Math.PI * R;
  const ring = h("div.focus-ring", { "aria-hidden": "true", html: `<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="${R}" class="bg"/><circle cx="60" cy="60" r="${R}" class="fg" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg>` });
  const time = h("div.focus-time", { role: "timer", "aria-live": "off" });
  const label = h("div.focus-phase");
  const count = h("div.muted.small");
  const startB = btn("play", "Start", () => focusToggle(), "primary lg-btn");
  const draw = () => {
    const s = focusState();
    time.textContent = fmt.time(Math.ceil(s.left / 1000));
    label.textContent = s.name;
    count.textContent = s.phase === "focus" ? `Session ${(s.done % fset.every) + 1} of ${fset.every}` : `${s.done} done`;
    ring.querySelector(".fg").setAttribute("stroke-dashoffset", String(C * (1 - s.left / s.total)));
    page.dataset.phase = s.phase;
    startB.lastChild.textContent = s.running ? "Pause" : s.left < s.total ? "Resume" : "Start";
    startB.firstChild.innerHTML = icon(s.running ? "pause" : "play");
  };
  const num = (key, label, min, max) => {
    const i = h("input.input.sm", { type: "number", min, max, value: fset[key], "aria-label": label, onchange: () => { fset[key] = Math.max(min, Math.min(max, +i.value || FDEF[key])); i.value = fset[key]; store.set("focusTimer", fset); if (!focus.running) focus.left = phaseLen(focus.phase); draw(); } });
    return h("label.field.focus-num", h("span", label), i);
  };
  const check = (key, label) => h("label.setting", h("div.grow", label), h("span.switch", h("input", { type: "checkbox", checked: fset[key], onchange: (e) => { fset[key] = e.target.checked; store.set("focusTimer", fset); } }), h("i")));
  const view = h("div.stack.focus-view",
    h("div.focus-dial", ring, h("div.focus-center", label, time, count)),
    h("div.row.wrap.center", startB, btn("next", "Skip", () => focusSkip(), "ghost"), btn("history", "Reset", () => focusReset(), "ghost")),
    h("div.card.stack",
      h("div.row.wrap", num("focus", "Focus (min)", 1, 180), num("short", "Short break", 1, 60), num("long", "Long break", 1, 90), num("every", "Long break every", 2, 10)),
      check("music", "Pause music during breaks and resume it for focus"),
      check("chime", "Play a chime when a session ends")),
    h("p.muted.small", "Pair it with any music, a station or the sleep sounds (pink noise and beta binaural beats help many people focus)."),
    h("a.btn.ghost", { href: "#/sounds" }, "Open the sound mixer"));
  draw();
  onWhile(page, "focus", draw);
  return view;
}
