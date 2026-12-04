// Musician tools, all on this device:
//   Tuner      microphone pitch detection (autocorrelation with parabolic
//              interpolation), needle + cents, A4 calibration, instrument strings
//   Metronome  sample-accurate Web Audio scheduling (look-ahead scheduler),
//              tap tempo, accents, time signatures and subdivisions
//   BPM        tempo of the current song (your library, downloads, Internet
//              Archive), from an onset envelope + autocorrelation; saved on
//              library songs so DJ mode can match tempos.
import { h, icon, clear, toast, rangeFill, shortcut, haptic, device } from "../core/core.js";
import * as P from "./player.js";
import { store, db, onWhile, isStream } from "./store.js";
import { localFile, loadLibrary } from "./library.js";
import { isDownloaded, offlineURL } from "./offline.js";
import { btn, pageHead } from "./ui.js";
import { safeOut } from "./safeout.js";
import { cleanMetronome } from "./safety.js";

const AC = () => window.AudioContext || window.webkitAudioContext;
const NOTES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const INSTRUMENTS = {
  chromatic: { name: "Chromatic", strings: [] },
  guitar: { name: "Guitar (standard)", strings: ["E2", "A2", "D3", "G3", "B3", "E4"] },
  dropd: { name: "Guitar (drop D)", strings: ["D2", "A2", "D3", "G3", "B3", "E4"] },
  bass: { name: "Bass (4 string)", strings: ["E1", "A1", "D2", "G2"] },
  ukulele: { name: "Ukulele", strings: ["G4", "C4", "E4", "A4"] },
  violin: { name: "Violin", strings: ["G3", "D4", "A4", "E5"] },
  cello: { name: "Cello", strings: ["C2", "G2", "D3", "A3"] },
};
const noteMidi = (n) => { const m = /^([A-G])(♯|#)?(-?\d)$/.exec(n); return m ? 12 * (+m[3] + 1) + NOTES.indexOf(m[1] + (m[2] ? "♯" : "")) : 0; };

export function toolsPage(query = {}) {
  const tab = ["tuner", "metronome", "bpm", "key"].includes(query.tab) ? query.tab : "tuner";
  const body = h("div");
  const page = h("div.page.tools-page",
    pageHead("Musician tools"),
    h("div.chips.tabs", { role: "tablist" }, [["tuner", "Tuner"], ["metronome", "Metronome"], ["bpm", "Song BPM"], ["key", "Key & chords"]].map(([k, l]) =>
      h("a.chip" + (k === tab ? ".on" : ""), { href: "#/tools?tab=" + k, role: "tab", "aria-selected": String(k === tab) }, l))),
    body);
  if (tab === "key") import("./practice.js").then((m) => body.append(m.keyView(page)));
  else body.append(tab === "metronome" ? metronomeView(page) : tab === "bpm" ? bpmView(page) : tunerView(page));
  return page;
}
// Calls fn once `node` has left the page (route change).
function whenGone(node, fn) {
  const t = setInterval(() => { if (!node.isConnected) { clearInterval(t); fn(); } }, 700);
}

/* ================================================================== tuner */
export function autoCorrelate(buf, sampleRate) {
  const n = buf.length;
  let rms = 0;
  for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / n);
  if (rms < 0.01) return { freq: -1, rms };
  // Trim the quiet edges so the correlation isn't dominated by silence.
  let r1 = 0, r2 = n - 1;
  const thres = 0.2;
  for (let i = 0; i < n / 2; i++) if (Math.abs(buf[i]) < thres) { r1 = i; break; }
  for (let i = 1; i < n / 2; i++) if (Math.abs(buf[n - i]) < thres) { r2 = n - i; break; }
  const b = buf.slice(r1, r2), m = b.length;
  // Lags up to ~38 Hz (low E on a bass is 41 Hz) are all we need.
  const maxLag = Math.min(m - 1, Math.ceil(sampleRate / 38));
  const c = new Float32Array(maxLag + 1);
  for (let lag = 0; lag <= maxLag; lag++) { let s = 0; for (let i = 0; i < m - lag; i++) s += b[i] * b[i + lag]; c[lag] = s; }
  const mm = maxLag + 1;
  let d = 0;
  while (d < mm - 1 && c[d] > c[d + 1]) d++;
  let maxv = -1, maxp = -1;
  for (let i = d; i < mm; i++) if (c[i] > maxv) { maxv = c[i]; maxp = i; }
  if (maxp <= 0) return { freq: -1, rms };
  let T0 = maxp;
  const x1 = c[T0 - 1] || 0, x2 = c[T0], x3 = c[T0 + 1] || 0;
  const a = (x1 + x3 - 2 * x2) / 2, bb = (x3 - x1) / 2;
  if (a) T0 = T0 - bb / (2 * a);
  return { freq: sampleRate / T0, rms, clarity: maxv / (c[0] || 1) };
}

function tunerView(page) {
  let a4 = store.get("tunerA4", 440);
  let inst = store.get("tunerInst", "chromatic");
  const note = h("div.tuner-note", "–");
  const octave = h("sub");
  const freq = h("div.tuner-freq.muted", "Tap Start and play a note");
  const centsEl = h("div.tuner-cents", "");
  const dial = h("div.tuner-dial", { "aria-hidden": "true", html: `<svg viewBox="0 0 200 120">
    <path d="M20 110 A80 80 0 0 1 180 110" class="arc"/>
    ${Array.from({ length: 11 }, (_, i) => { const a = (-50 + i * 10) * 0.9 * Math.PI / 180; const x1 = 100 + Math.sin(a) * 80, y1 = 110 - Math.cos(a) * 80, x2 = 100 + Math.sin(a) * (i % 5 ? 72 : 66), y2 = 110 - Math.cos(a) * (i % 5 ? 72 : 66); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="tick${i === 5 ? " mid" : ""}"/>`; }).join("")}
    <g class="needle"><line x1="100" y1="110" x2="100" y2="34"/><circle cx="100" cy="110" r="6"/></g></svg>` });
  const needle = () => dial.querySelector(".needle");
  const strings = h("div.chips.wrap.tuner-strings");
  const drawStrings = (active) => clear(strings).append(...INSTRUMENTS[inst].strings.map((s) => h("span.chip" + (s === active ? ".on" : ""), s.replace(/\d/, "")+ "", h("sub", s.replace(/\D/g, "")))));
  const status = h("p.muted.small");
  const a4In = h("input.input.sm", { type: "number", min: 415, max: 466, step: 1, value: a4, "aria-label": "A4 reference in Hz", onchange: () => { a4 = Math.max(415, Math.min(466, +a4In.value || 440)); a4In.value = a4; store.set("tunerA4", a4); } });
  const instSel = h("select.input.sm", { "aria-label": "Instrument", onchange: () => { inst = instSel.value; store.set("tunerInst", inst); drawStrings(); } }, Object.entries(INSTRUMENTS).map(([k, v]) => h("option", { value: k, selected: k === inst }, v.name)));
  let stream = null, ctx = null, raf = 0, hist = [];
  const startB = btn("mic", "Start tuner", () => (stream ? stop() : start()), "primary");
  const stop = () => {
    cancelAnimationFrame(raf);
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (ctx) ctx.close().catch(() => {});
    stream = null; ctx = null;
    startB.lastChild.textContent = "Start tuner";
    page.classList.remove("listening");
  };
  async function start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { status.textContent = window.isSecureContext ? "This browser can't use the microphone." : "The tuner needs a secure (https) page to use the microphone."; return; }
    if (!AC()) { status.textContent = "This browser doesn't support Web Audio."; return; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) {
      stream = null;
      status.textContent = e.name === "NotAllowedError" ? "Microphone access was blocked. Allow it in your browser's site settings to use the tuner."
        : e.name === "NotFoundError" ? "No microphone found on this device." : "Couldn't open the microphone (" + (e.message || e.name) + ").";
      return;
    }
    ctx = new (AC())();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 2048;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    startB.lastChild.textContent = "Stop";
    status.textContent = "Listening… play one note at a time.";
    page.classList.add("listening");
    let frame = 0;
    const every = device.lowEnd ? 6 : 3; // ~10-20 analyses a second is plenty
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (frame++ % every) return;
      an.getFloatTimeDomainData(buf);
      const r = autoCorrelate(buf, ctx.sampleRate);
      if (r.freq < 25 || r.freq > 4200 || (r.clarity != null && r.clarity < 0.5)) { page.classList.remove("in-tune"); return; }
      hist.push(r.freq); if (hist.length > 5) hist.shift();
      const f = hist.slice().sort((x, y) => x - y)[hist.length >> 1];
      const midiF = 69 + 12 * Math.log2(f / a4);
      let midi = Math.round(midiF);
      let cents = Math.round((midiF - midi) * 100);
      // With an instrument chosen, aim at its nearest string instead.
      let target = null;
      if (INSTRUMENTS[inst].strings.length) {
        target = INSTRUMENTS[inst].strings.reduce((best, s) => (Math.abs(noteMidi(s) - midiF) < Math.abs(noteMidi(best) - midiF) ? s : best));
        const tm = noteMidi(target);
        if (Math.abs(tm - midiF) <= 3) { midi = tm; cents = Math.round((midiF - tm) * 100); } else target = null;
      }
      note.firstChild.textContent = NOTES[((midi % 12) + 12) % 12];
      octave.textContent = String(Math.floor(midi / 12) - 1);
      freq.textContent = f.toFixed(1) + " Hz";
      const c = Math.max(-50, Math.min(50, cents));
      centsEl.textContent = (cents > 0 ? "+" : "") + cents + " cents" + (Math.abs(cents) <= 4 ? " · in tune" : cents < 0 ? " · tune up ↑" : " · tune down ↓");
      needle().style.transform = `rotate(${c * 0.9}deg)`;
      page.classList.toggle("in-tune", Math.abs(cents) <= 4);
      if (target) drawStrings(target);
    };
    loop();
  }
  note.append(octave);
  note.firstChild.textContent = "–";
  drawStrings();
  whenGone(page, stop);
  return h("div.stack.tuner",
    h("div.tuner-face", dial, note, centsEl, freq),
    strings,
    h("div.row.wrap.center", startB),
    status,
    h("div.card.row.wrap", h("label.field", h("span", "Instrument"), instSel), h("label.field", h("span", "A4 calibration (Hz)"), a4In), btn("history", "Reset to 440", () => { a4 = 440; a4In.value = 440; store.set("tunerA4", 440); }, "ghost sm")),
    h("p.muted.small", "Sound from the microphone is analysed on this device and never recorded or sent anywhere."));
}

/* ============================================================== metronome */
const SIGS = [[2, 4], [3, 4], [4, 4], [5, 4], [6, 8], [7, 8], [9, 8], [12, 8]];
const SUBS = [[1, "♩"], [2, "♫ 8ths"], [3, "Triplets"], [4, "16ths"]];
// Stored settings are clamped (safety.js): a tempo of 0, -1 or 1e300 would spin
// the scheduler loop below forever.
const met = { ...cleanMetronome({ bpm: store.get("metBpm", 100), sig: store.get("metSig", "4/4"), sub: store.get("metSub", 1), vol: store.get("metVol", 0.8), accent: store.get("metAccent", true) }), running: false, ctx: null, next: 0, beat: 0, tick: 0, timer: 0, queue: [] };
const beatsPerBar = () => +met.sig.split("/")[0];
function schedule() {
  const ctx = met.ctx;
  const spb = 60 / met.bpm / met.sub;
  // At most a bar's worth of clicks per call, whatever the numbers say.
  for (let n = 0; n < 64 && met.next < ctx.currentTime + 0.12; n++) {
    const step = met.tick;
    const isBeat = step % met.sub === 0;
    const beat = Math.floor(step / met.sub) % beatsPerBar();
    const accent = met.accent && isBeat && beat === 0;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = accent ? 1760 : isBeat ? 1100 : 760;
    const v = met.vol * (accent ? 1 : isBeat ? 0.7 : 0.4);
    g.gain.setValueAtTime(0.0001, met.next);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), met.next + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, met.next + 0.05);
    o.connect(g); g.connect(safeOut(ctx));
    o.start(met.next); o.stop(met.next + 0.06);
    if (isBeat) met.queue.push({ t: met.next, beat, accent });
    met.next += spb;
    met.tick = (step + 1) % (beatsPerBar() * met.sub);
  }
}
export function metronomeStart() {
  if (met.running || !AC()) return;
  if (!met.ctx) met.ctx = new (AC())();
  met.ctx.resume().catch(() => {});
  met.running = true;
  met.tick = 0;
  met.next = met.ctx.currentTime + 0.06;
  met.queue = [];
  met.timer = setInterval(schedule, 25);
  schedule();
}
// Practice mode: set the tempo (and restart on the beat when running).
export function metronomeSet({ bpm, restart } = {}) {
  if (bpm) { met.bpm = Math.max(30, Math.min(300, Math.round(bpm))); store.set("metBpm", met.bpm); }
  if (restart && met.running) { metronomeStop(); metronomeStart(); }
}
export const metronomeState = () => ({ bpm: met.bpm, running: met.running });
export function metronomeStop() { met.running = false; clearInterval(met.timer); met.queue = []; }
export const metronomeToggle = () => (met.running ? metronomeStop() : metronomeStart());
const taps = [];
function tap() {
  const now = performance.now();
  if (taps.length && now - taps[taps.length - 1] > 2000) taps.length = 0;
  taps.push(now);
  if (taps.length > 6) taps.shift();
  if (taps.length >= 2) {
    const iv = []; for (let i = 1; i < taps.length; i++) iv.push(taps[i] - taps[i - 1]);
    return Math.round(60000 / (iv.reduce((a, b) => a + b, 0) / iv.length));
  }
  return 0;
}

function metronomeView(page) {
  const bpmEl = h("div.met-bpm", String(met.bpm));
  const word = h("div.muted.met-word");
  const tempoWord = (b) => b < 60 ? "Largo" : b < 76 ? "Adagio" : b < 108 ? "Andante" : b < 120 ? "Moderato" : b < 156 ? "Allegro" : b < 176 ? "Vivace" : "Presto";
  const slider = h("input.range", { type: "range", min: 30, max: 300, step: 1, value: met.bpm, "aria-label": "Tempo (beats per minute)" });
  const fill = rangeFill(slider);
  const dots = h("div.met-dots", { "aria-hidden": "true" });
  const setBpm = (b) => { met.bpm = Math.max(30, Math.min(300, Math.round(b))); store.set("metBpm", met.bpm); bpmEl.textContent = met.bpm; word.textContent = tempoWord(met.bpm); slider.value = met.bpm; fill && fill(); };
  const drawDots = () => clear(dots).append(...Array.from({ length: beatsPerBar() }, (_, i) => h("i" + (i === 0 && met.accent ? ".accent" : ""))));
  slider.addEventListener("input", () => setBpm(+slider.value));
  const startB = btn(met.running ? "stop" : "play", met.running ? "Stop" : "Start", () => { metronomeToggle(); syncStart(); haptic("tap"); }, "primary lg-btn");
  const syncStart = () => { startB.firstChild.innerHTML = icon(met.running ? "stop" : "play"); startB.lastChild.textContent = met.running ? "Stop" : "Start"; };
  const tapB = btn("", "Tap tempo", () => { const b = tap(); if (b) setBpm(b); tapB.classList.add("flash"); setTimeout(() => tapB.classList.remove("flash"), 90); }, "lg-btn tap-btn");
  const sig = h("select.input.sm", { "aria-label": "Time signature", onchange: () => { met.sig = sig.value; store.set("metSig", met.sig); met.tick = 0; drawDots(); } }, SIGS.map(([a, b]) => h("option", { value: `${a}/${b}`, selected: met.sig === `${a}/${b}` }, `${a}/${b}`)));
  const sub = h("select.input.sm", { "aria-label": "Subdivision", onchange: () => { met.sub = +sub.value; store.set("metSub", met.sub); met.tick = 0; } }, SUBS.map(([v, l]) => h("option", { value: v, selected: met.sub === v }, l)));
  const vol = h("input.range", { type: "range", min: 0, max: 1, step: 0.05, value: met.vol, "aria-label": "Click volume" });
  rangeFill(vol);
  vol.addEventListener("input", () => { met.vol = +vol.value; store.set("metVol", met.vol); });
  const acc = h("input", { type: "checkbox", checked: met.accent, onchange: () => { met.accent = acc.checked; store.set("metAccent", met.accent); drawDots(); } });
  // Light the dots in time with what's actually heard.
  let raf = 0;
  const anim = () => {
    raf = requestAnimationFrame(anim);
    if (!met.ctx) return;
    const now = met.ctx.currentTime;
    let hit = null;
    while (met.queue.length && met.queue[0].t <= now) hit = met.queue.shift();
    if (hit) { [...dots.children].forEach((d, i) => d.classList.toggle("on", i === hit.beat)); page.classList.toggle("met-accent", hit.accent); bpmEl.classList.add("pulse"); setTimeout(() => bpmEl.classList.remove("pulse"), 80); }
    if (!met.running) [...dots.children].forEach((d) => d.classList.remove("on"));
  };
  anim();
  const offT = shortcut("t", "Tap tempo (metronome)", () => tapB.click(), { when: () => page.isConnected });
  const offUp = shortcut("+", "Metronome faster", () => setBpm(met.bpm + 1), { when: () => page.isConnected });
  const offDn = shortcut("-", "Metronome slower", () => setBpm(met.bpm - 1), { when: () => page.isConnected });
  whenGone(page, () => { cancelAnimationFrame(raf); offT(); offUp(); offDn(); });
  setBpm(met.bpm); drawDots();
  return h("div.stack.metronome",
    h("div.met-face", bpmEl, h("div.muted", "BPM"), word, dots),
    h("div.row.center.met-steps", btn("remove", "−5", () => setBpm(met.bpm - 5), "ghost"), btn("", "−1", () => setBpm(met.bpm - 1), "ghost"), slider, btn("", "+1", () => setBpm(met.bpm + 1), "ghost"), btn("add", "+5", () => setBpm(met.bpm + 5), "ghost")),
    h("div.row.wrap.center", startB, tapB),
    h("div.card.row.wrap", h("label.field", h("span", "Time signature"), sig), h("label.field", h("span", "Subdivision"), sub),
      h("label.field.grow", h("span", "Click volume"), vol), h("label.setting", h("div.grow", "Accent the first beat"), h("span.switch", acc, h("i")))),
    h("p.muted.small", "Clicks are scheduled ahead on the audio clock, so the beat stays steady even when the screen is busy. Keys: T tap, + / − tempo. It keeps going while you browse."));
}

/* ==================================================================== BPM */
export async function audioBuffer(t) {
  let blob;
  if (t.kind === "local") blob = await localFile(t, true);
  else if (isDownloaded(t.id)) blob = await (await fetch(await offlineURL(t.id))).blob();
  else if (t.src && (t.kind === "archive" || t.kind === "book")) { const r = await fetch(t.src); if (!r.ok) throw new Error("HTTP " + r.status); blob = await r.blob(); }
  else throw new Error("Tempo can only be measured for your own songs, downloads and Internet Archive music.");
  const ab = await blob.arrayBuffer();
  const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 44100, 44100);
  return await ctx.decodeAudioData(ab);
}
// Onset envelope (positive changes in short-time energy), autocorrelated over
// lags for 60-200 BPM, weighted towards ~120 BPM to pick the right octave.
export function estimateBPM(buffer) {
  const sr = buffer.sampleRate;
  const startS = Math.max(0, Math.min(buffer.duration * 0.3, buffer.duration - 45));
  const len = Math.min(buffer.duration - startS, 45);
  const ch = [...Array(buffer.numberOfChannels).keys()].map((c) => buffer.getChannelData(c));
  const s0 = Math.floor(startS * sr), n = Math.floor(len * sr);
  const hop = Math.round(sr / 200), win = hop * 2; // 200 frames per second
  const frames = Math.floor((n - win) / hop);
  if (frames < 400) return 0;
  const env = new Float32Array(frames);
  let lp = 0;
  for (let f = 0; f < frames; f++) {
    let e = 0;
    const o = s0 + f * hop;
    for (let i = 0; i < win; i += 2) {
      let x = 0; for (const d of ch) x += d[o + i]; x /= ch.length;
      lp += 0.08 * (x - lp); // light low-pass: kicks and bass matter most
      e += lp * lp + 0.25 * x * x;
    }
    env[f] = Math.log(1e-9 + e);
  }
  const onset = new Float32Array(frames);
  for (let f = 1; f < frames; f++) onset[f] = Math.max(0, env[f] - env[f - 1]);
  let mean = 0; for (const v of onset) mean += v; mean /= frames;
  for (let f = 0; f < frames; f++) onset[f] = Math.max(0, onset[f] - mean);
  const fps = sr / hop;
  const minLag = Math.floor(fps * 60 / 200), maxLag = Math.ceil(fps * 60 / 60);
  const ac = new Float32Array(maxLag + 2);
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) { let s = 0; for (let f = 0; f + lag < frames; f++) s += onset[f] * onset[f + lag]; ac[lag] = s / (frames - lag); }
  let best = 0, bestLag = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = 60 * fps / lag;
    const w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.9, 2));
    const v = ac[lag] * w;
    if (v > best) { best = v; bestLag = lag; }
  }
  if (!bestLag) return 0;
  const a = ac[bestLag - 1], b = ac[bestLag], c = ac[bestLag + 1];
  const den = a - 2 * b + c;
  const lag = den ? bestLag + 0.5 * (a - c) / den : bestLag;
  return Math.round(600 * fps / lag) / 10;
}
export async function detectBPM(t) {
  if (t.kind === "local") { const rec = (await loadLibrary()).get(t.id); if (rec && rec.bpm) return rec.bpm; }
  const buf = await audioBuffer(t);
  const bpm = estimateBPM(buf);
  if (bpm && t.kind === "local") {
    const L = await loadLibrary();
    const rec = L.get(t.id);
    if (rec) { const nr = { ...rec, bpm }; L.set(t.id, nr); db.put("tracks", t.id, nr).catch(() => {}); }
  }
  return bpm;
}

function bpmView(page) {
  const out = h("div.met-face.bpm-face", h("div.met-bpm", "–"), h("div.muted", "BPM"));
  const what = h("p.muted");
  const status = h("p.muted.small");
  const draw = () => {
    const t = P.player.current;
    what.textContent = t ? `Now playing: ${t.title}${t.artist ? " · " + t.artist : ""}` : "Play a song from your library first.";
  };
  const run = async () => {
    const t = P.player.current;
    if (!t) return toast("Play a song first.");
    if (isStream(t) || t.kind === "podcast") return (status.textContent = "Tempo can't be measured for live radio or streamed podcasts.");
    status.textContent = "Measuring… (reading and analysing the song on this device)";
    out.firstChild.textContent = "…";
    try {
      const bpm = await detectBPM(t);
      out.firstChild.textContent = bpm ? String(Math.round(bpm)) : "?";
      status.textContent = bpm ? `About ${bpm} BPM${t.kind === "local" ? " · saved with the song (used by DJ mode)" : ""}. Half or double tempo is possible for some songs.` : "Couldn't find a steady beat in this song.";
    } catch (e) { out.firstChild.textContent = "–"; status.textContent = e.message || "Couldn't read this song."; }
  };
  draw();
  onWhile(page, "track", draw);
  return h("div.stack",
    out, what,
    h("div.row.wrap.center", btn("equalizer", "Measure tempo", run, "primary"), btn("timer", "Use in metronome", () => { const v = parseFloat(out.firstChild.textContent); if (v) { met.bpm = Math.round(v); store.set("metBpm", met.bpm); location.hash = "#/tools?tab=metronome"; } else toast("Measure a song first."); }, "ghost")),
    status,
    h("p.muted.small", "Works on songs in your library, downloads and Internet Archive music. Nothing is uploaded."));
}
