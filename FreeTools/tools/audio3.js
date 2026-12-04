// FreeTools round 3 (audio3): tone generator, spectrum analyser, hearing range
// test and speaker / stereo test. All sound is made and analysed on this
// device with the Web Audio API; the microphone is only read, never recorded.
import { h, toast, rangeFill } from "../../core/core.js";
import { btn, field, num, select, seg, toggle, range, kv, kvList, errorBox, card, ic, audio, disclaimer, parseNum, copyBtn } from "../ui.js";
import { freqToNote, midiToFreq, sweepFreq, freqToX, xToFreq, peakFrequency, hearingHint, fmtHz } from "../lib/audio3.js";

const micErr = (e) => (e && e.name === "NotAllowedError" ? "Microphone permission was denied. Allow it in the browser's site settings, then press Start again."
  : e && e.name === "NotFoundError" ? "No microphone was found on this device." : "Couldn't open the microphone" + (e && e.message ? `: ${e.message}` : "."));
const noAudio = () => toast("This browser can't make sounds (Web Audio isn't available).");
const volGain = (v) => 0.6 * (v / 100) ** 2; // slider 0-100 → gentle curve
const NOTE_OPTS = Array.from({ length: 97 }, (_, i) => i + 12).map((m) => { const n = freqToNote(midiToFreq(m)); return [m, `${n.label} · ${fmtHz(midiToFreq(m)).replace(" Hz", "")}${midiToFreq(m) < 1000 ? " Hz" : ""}`]; });
// A smoothly started / stopped oscillator → (gain) → (panner) → speakers.
function voice(c, { type = "sine", freq = 440, vol = 0.05, pan = 0 } = {}) {
  const osc = c.createOscillator(), g = c.createGain();
  osc.type = type; osc.frequency.value = freq;
  g.gain.setValueAtTime(0, c.currentTime);
  g.gain.setTargetAtTime(vol, c.currentTime, 0.015);
  let last = g;
  osc.connect(g);
  let p = null;
  if (c.createStereoPanner) { p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); last = p; }
  last.connect(c.destination);
  osc.start();
  return {
    osc, gain: g, pan: p,
    setVol(v) { g.gain.setTargetAtTime(v, c.currentTime, 0.03); },
    stop() { const t = c.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.02); try { osc.stop(t + 0.15); } catch {} setTimeout(() => { try { last.disconnect(); } catch {} }, 300); },
  };
}

/* ============================================================ tone generator */
export function tonegen(ctx) {
  let wave = ctx.pref("wave", "sine"), freq = ctx.pref("freq", 440), vol = ctx.pref("vol", 25), bal = ctx.pref("bal", 0);
  let v = null, sweeping = null;
  const freqIn = num({ value: String(freq), "aria-label": "Frequency in hertz" });
  const noteSel = select(NOTE_OPTS, 69, (m) => setFreq(midiToFreq(+m)), { "aria-label": "Musical note" });
  const slider = range(0, 1000, 1, Math.round(freqToX(freq, 20, 20000, 1000)), (x) => setFreq(Math.round(xToFreq(x, 20, 20000, 1000) * 10) / 10, "slider"), "Frequency");
  const big = h("div.a3-big", fmtHz(freq)), noteL = h("div.muted.a3-note");
  const err = errorBox();
  const setFreq = (f, from) => {
    f = Math.max(1, Math.min(22000, f)); freq = f; ctx.setPref("freq", f);
    if (from !== "input") freqIn.value = String(+f.toFixed(2));
    if (from !== "slider") { slider.value = String(Math.round(freqToX(Math.max(20, Math.min(20000, f)), 20, 20000, 1000))); rangeFill(slider); }
    const n = freqToNote(f); big.textContent = (f < 1000 ? f.toFixed(f % 1 ? 1 : 0) + " Hz" : fmtHz(f));
    noteL.textContent = n ? `${n.label} ${n.cents ? (n.cents > 0 ? "+" : "") + n.cents + " cents" : ""}` : "";
    if (n && Math.abs(n.cents) < 1) noteSel.value = String(n.midi);
    if (v && !sweeping) v.osc.frequency.setTargetAtTime(f, v.osc.context.currentTime, 0.01);
  };
  freqIn.addEventListener("input", () => { const f = parseNum(freqIn.value); if (f > 0) setFreq(f, "input"); });
  const playBtn = btn("play", "Play", () => (v ? stop() : play()), "primary lg-btn");
  const sync = () => playBtn.replaceChildren(ic(v ? "stop" : "play"), v ? "Stop" : "Play");
  const play = () => {
    const c = audio(); if (!c) return noAudio();
    stopSweep();
    v = voice(c, { type: wave, freq, vol: volGain(vol), pan: bal }); sync();
  };
  const stop = () => { stopSweep(); if (v) v.stop(); v = null; sync(); sweepBtn.replaceChildren(ic("speed"), "Start sweep"); };
  const stopSweep = () => { sweeping = null; };
  // Sweep
  const sw = ctx.pref("sweep", { from: 20, to: 20000, dur: 10, kind: "exp", loop: false });
  const fromIn = num({ value: String(sw.from), "aria-label": "Sweep from (Hz)" }), toIn = num({ value: String(sw.to), "aria-label": "Sweep to (Hz)" }), durIn = num({ value: String(sw.dur), "aria-label": "Sweep length (seconds)" });
  let kind = sw.kind, loop = sw.loop;
  const live = h("div.mono.a3-live", "");
  const saveSw = () => ctx.setPref("sweep", { from: parseNum(fromIn.value), to: parseNum(toIn.value), dur: parseNum(durIn.value), kind, loop });
  [fromIn, toIn, durIn].forEach((e) => e.addEventListener("input", saveSw));
  const startSweep = () => {
    const c = audio(); if (!c) return noAudio();
    const f0 = parseNum(fromIn.value), f1 = parseNum(toIn.value), dur = parseNum(durIn.value);
    if (!(f0 >= 1 && f1 >= 1 && f0 <= 22000 && f1 <= 22000 && dur > 0)) { err.show("Enter frequencies between 1 and 22000 Hz and a length in seconds."); return; }
    err.show("");
    if (!v) v = voice(c, { type: wave, freq: f0, vol: volGain(vol), pan: bal });
    const t0 = c.currentTime + 0.02, fq = v.osc.frequency;
    fq.cancelScheduledValues(c.currentTime); fq.setValueAtTime(f0, t0);
    if (kind === "exp") fq.exponentialRampToValueAtTime(f1, t0 + dur); else fq.linearRampToValueAtTime(f1, t0 + dur);
    sweeping = { t0, f0, f1, dur };
    sync(); sweepBtn.replaceChildren(ic("stop"), "Stop sweep");
  };
  const sweepBtn = btn("speed", "Start sweep", () => (sweeping ? (stopSweep(), v && v.osc.frequency.cancelScheduledValues(0), setFreq(freq), sweepBtn.replaceChildren(ic("speed"), "Start sweep"), live.textContent = "") : startSweep()), "");
  ctx.raf(() => {
    if (!sweeping || !v) return;
    const c = v.osc.context, t = c.currentTime - sweeping.t0;
    const f = sweepFreq(t, sweeping.f0, sweeping.f1, sweeping.dur, kind);
    live.textContent = `Now: ${fmtHz(f)}`;
    if (t >= sweeping.dur) {
      if (loop) startSweep();
      else { sweeping = null; sweepBtn.replaceChildren(ic("speed"), "Start sweep"); stop(); live.textContent = `Finished at ${fmtHz(parseNum(toIn.value))}`; }
    }
  });
  ctx.cleanup(() => { sweeping = null; if (v) v.stop(); v = null; });
  ctx.key("space", "Play / stop", () => (v ? stop() : play()));
  const step = (label, fn) => h("button.btn.ghost.sm", { type: "button", onclick: () => setFreq(fn(freq)) }, label);
  setFreq(freq);
  return h("div.stack.narrow.a3",
    h("div.a3-readout", big, noteL),
    seg([["sine", "Sine"], ["square", "Square"], ["sawtooth", "Sawtooth"], ["triangle", "Triangle"]], wave, (w) => { wave = w; ctx.setPref("wave", w); if (v) v.osc.type = w; }, "Waveform"),
    field("Frequency", slider),
    h("div.grid2", field("Hz", freqIn), field("Note", noteSel)),
    h("div.row.wrap.a3-steps", step("÷2", (f) => f / 2), step("−10", (f) => f - 10), step("−1", (f) => f - 1), step("+1", (f) => f + 1), step("+10", (f) => f + 10), step("×2", (f) => f * 2)),
    playBtn,
    field("Volume", range(0, 100, 1, vol, (x) => { vol = x; ctx.setPref("vol", x); if (v) v.setVol(volGain(x)); }, "Volume")),
    field("Balance (left · right)", range(-1, 1, 0.1, bal, (x) => { bal = x; ctx.setPref("bal", x); if (v && v.pan) v.pan.pan.setTargetAtTime(x, v.osc.context.currentTime, 0.02); }, "Balance")),
    card(h("h3", "Sweep"),
      h("div.grid3", field("From (Hz)", fromIn), field("To (Hz)", toIn), field("Seconds", durIn)),
      seg([["exp", "Logarithmic"], ["lin", "Linear"]], kind, (k) => { kind = k; saveSw(); }, "Sweep type"),
      toggle("Repeat", loop, (x) => { loop = x; saveSw(); }),
      h("div.row.wrap", sweepBtn, live), err),
    disclaimer("Start quietly, especially with headphones. Very high or very low tones can be hard to hear but still loud enough to harm hearing or speakers."));
}

/* ========================================================= spectrum analyser */
export function spectrum(ctx) {
  let stream = null, src = null, an = null, buf = null, peakHold = null;
  let fft = ctx.pref("fft", 4096), smooth = ctx.pref("smooth", 0.6), hold = ctx.pref("hold", false);
  const spec = h("canvas.a3-spec", { "aria-label": "Live frequency spectrum" });
  const gram = h("canvas.a3-gram", { "aria-label": "Spectrogram" });
  const peak = h("div.a3-big", "—"), peakNote = h("div.muted.a3-note", "Press Start and make a sound");
  const err = errorBox();
  const startBtn = btn("mic", "Start", () => (stream ? stop() : start()), "primary lg-btn");
  const FMIN = 20;
  const size = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const [c, hh] of [[spec, 180], [gram, 200]]) {
      const w = Math.max(200, Math.round(c.clientWidth * dpr));
      if (c.width !== w) { c.width = w; c.height = Math.round(hh * dpr); }
    }
  };
  const accent = () => getComputedStyle(spec).getPropertyValue("--accent").trim() || "#d84315";
  const heat = (t) => { // 0..1 → dark blue → purple → orange → yellow
    t = Math.max(0, Math.min(1, t));
    const r = Math.round(255 * Math.min(1, t * 1.8)), g = Math.round(255 * Math.max(0, t * 1.6 - 0.6)), b = Math.round(255 * (t < 0.4 ? 0.25 + t * 1.2 : Math.max(0, 0.73 - (t - 0.4) * 1.5)));
    return `rgb(${r},${g},${b})`;
  };
  const drawGrid = (g, W, H, fmax) => {
    const dpr = W / spec.clientWidth || 1;
    g.font = `${Math.round(11 * dpr)}px system-ui, sans-serif`; g.fillStyle = "rgba(128,128,128,.9)"; g.strokeStyle = "rgba(128,128,128,.25)"; g.lineWidth = 1;
    for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]) {
      if (f > fmax) continue;
      const x = freqToX(f, FMIN, fmax, W);
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
      g.fillText(fmtHz(f).replace(" ", ""), x + 3, H - 4);
    }
  };
  const frame = () => {
    if (!an) return;
    size();
    an.getFloatFrequencyData(buf);
    const rate = an.context.sampleRate, binHz = rate / an.fftSize, fmax = Math.min(20000, rate / 2);
    const g = spec.getContext("2d"), W = spec.width, H = spec.height;
    g.clearRect(0, 0, W, H); drawGrid(g, W, H, fmax);
    const MIN = -110, MAX = -20, yOf = (db) => H - ((Math.max(MIN, Math.min(MAX, db)) - MIN) / (MAX - MIN)) * H;
    if (hold) { if (!peakHold || peakHold.length !== buf.length) peakHold = new Float32Array(buf.length).fill(-200); for (let i = 0; i < buf.length; i++) peakHold[i] = Math.max(peakHold[i] - 0.15, buf[i]); }
    const line = (arr, style, fill) => {
      g.beginPath();
      for (let x = 0; x < W; x++) {
        const f0 = xToFreq(x, FMIN, fmax, W), f1 = xToFreq(x + 1, FMIN, fmax, W);
        let i0 = Math.floor(f0 / binHz), i1 = Math.max(i0, Math.floor(f1 / binHz)), m = -200;
        for (let i = i0; i <= i1 && i < arr.length; i++) m = Math.max(m, arr[i]);
        const y = yOf(m); x ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      if (fill) { g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fillStyle = fill; g.fill(); }
      else { g.strokeStyle = style; g.lineWidth = Math.max(1, W / spec.clientWidth); g.stroke(); }
    };
    const ac = accent();
    g.globalAlpha = 0.35; line(buf, null, ac); g.globalAlpha = 1; line(buf, ac);
    if (hold && peakHold) line(peakHold, "rgba(128,128,128,.8)");
    // spectrogram: scroll left by one pixel, new column on the right
    const gg = gram.getContext("2d"), GW = gram.width, GH = gram.height;
    gg.drawImage(gram, -1, 0);
    for (let y = 0; y < GH; y++) {
      const f = xToFreq(GH - y, FMIN, fmax, GH), i = Math.min(buf.length - 1, Math.round(f / binHz));
      gg.fillStyle = heat((buf[i] - MIN) / (MAX - MIN)); gg.fillRect(GW - 1, y, 1, 1);
    }
    const pk = peakFrequency(buf, binHz, 50, fmax); // below ~50 Hz is mostly rumble and hum
    if (pk && pk.level > -75) {
      const n = freqToNote(pk.hz);
      peak.textContent = pk.hz < 1000 ? pk.hz.toFixed(1) + " Hz" : (pk.hz / 1000).toFixed(2) + " kHz";
      peakNote.textContent = `${n.label} ${n.cents > 0 ? "+" : ""}${n.cents} cents · ${pk.level.toFixed(0)} dB`;
    } else { peak.textContent = "—"; peakNote.textContent = "Quiet"; }
  };
  ctx.raf(frame);
  const apply = () => { if (an) { an.fftSize = fft; an.smoothingTimeConstant = smooth; buf = new Float32Array(an.frequencyBinCount); peakHold = null; } };
  const start = async () => {
    err.show("");
    const c = audio(); if (!c) return noAudio();
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("this browser has no microphone access");
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      src = c.createMediaStreamSource(stream); an = c.createAnalyser(); an.minDecibels = -120; an.maxDecibels = -10; apply(); src.connect(an);
      const gg = gram.getContext("2d"); size(); gg.fillStyle = heat(0); gg.fillRect(0, 0, gram.width, gram.height);
      startBtn.replaceChildren(ic("stop"), "Stop");
    } catch (e) { stream = null; err.show(micErr(e)); }
  };
  const stop = () => { if (stream) stream.getTracks().forEach((t) => t.stop()); try { src && src.disconnect(); } catch {} stream = null; an = null; src = null; startBtn.replaceChildren(ic("mic"), "Start"); };
  ctx.cleanup(stop);
  return h("div.stack.a3",
    h("div.a3-readout", h("div.small.muted", "Strongest frequency"), peak, peakNote),
    h("div.a3-canvases", spec, gram),
    h("div.row.wrap", startBtn, copyBtn(() => (peak.textContent !== "—" ? `${peak.textContent} · ${peakNote.textContent}` : ""), "Copy peak")),
    err,
    h("div.grid2",
      field("Detail (FFT size)", select([[2048, "2048 · fast"], [4096, "4096"], [8192, "8192"], [16384, "16384 · fine"]], fft, (x) => { fft = +x; ctx.setPref("fft", fft); apply(); }, { "aria-label": "FFT size" })),
      field("Smoothing", range(0, 0.95, 0.05, smooth, (x) => { smooth = x; ctx.setPref("smooth", x); apply(); }, "Smoothing"))),
    toggle("Hold peaks", hold, (x) => { hold = x; ctx.setPref("hold", x); peakHold = null; }, "Keeps a slowly falling line at the loudest level of each frequency"),
    h("p.small.muted", "Phone and laptop microphones roll off at the very low and high ends, so levels there read lower than they really are. Nothing is recorded or sent anywhere."));
}

/* ========================================================= hearing range test */
export function hearing(ctx) {
  let ear = ctx.pref("ear", "both"), dir = ctx.pref("dir", "high"), vol = ctx.pref("vol", 20);
  const results = ctx.pref("results", {}); // { "high:left": hz, ... }
  let v = null, run = null;
  const big = h("div.a3-big", "—"), sub = h("div.muted.a3-note", "Press Start");
  const bar = h("div.a3-bar", h("span"));
  const res = h("div");
  const PLAN = { high: { f0: 8000, f1: 22000, dur: 40, label: "Highest pitch" }, low: { f0: 250, f1: 12, dur: 30, label: "Lowest pitch" } };
  const panOf = (e) => (e === "left" ? -1 : e === "right" ? 1 : 0);
  const startBtn = btn("play", "Start", () => start(), "primary lg-btn");
  const stopBtn = h("button.btn.danger.lg-btn.block", { type: "button", hidden: true, onclick: () => heard() }, "I can't hear it");
  const renderRes = () => {
    const rows = [];
    for (const d of ["high", "low"]) for (const e of ["left", "right", "both"]) { const f = results[d + ":" + e]; if (f) rows.push(kv(`${PLAN[d].label} · ${e === "both" ? "both ears" : e + " ear"}`, fmtHz(f))); }
    const hi = Math.max(results["high:both"] || 0, results["high:left"] || 0, results["high:right"] || 0);
    res.replaceChildren(rows.length ? h("div.stack", kvList(rows), hi ? h("p.small", hearingHint(hi)) : null, btn("delete", "Clear results", () => { for (const k in results) delete results[k]; ctx.setPref("results", results); renderRes(); }, "ghost sm")) : h("p.small.muted", "Your results appear here."));
  };
  const finish = (f) => {
    if (v) v.stop(); v = null;
    const r = run; run = null;
    startBtn.hidden = false; stopBtn.hidden = true;
    if (f && r) { results[r.dir + ":" + r.ear] = Math.round(f); ctx.setPref("results", results); big.textContent = fmtHz(f); sub.textContent = `${PLAN[r.dir].label} you heard (${r.ear === "both" ? "both ears" : r.ear + " ear"})`; renderRes(); }
  };
  const heard = () => { if (!run) return; finish(sweepFreq(run.c.currentTime - run.t0, run.f0, run.f1, run.dur)); };
  const start = () => {
    const c = audio(); if (!c) return noAudio();
    const p = PLAN[dir];
    v = voice(c, { freq: p.f0, vol: volGain(vol), pan: panOf(ear) });
    const t0 = c.currentTime + 0.05;
    v.osc.frequency.setValueAtTime(p.f0, t0); v.osc.frequency.exponentialRampToValueAtTime(p.f1, t0 + p.dur);
    run = { c, t0, f0: p.f0, f1: p.f1, dur: p.dur, dir, ear };
    startBtn.hidden = true; stopBtn.hidden = false; stopBtn.focus();
    sub.textContent = dir === "high" ? "Rising… press the button when the tone disappears" : "Falling… press the button when the tone disappears";
  };
  ctx.raf(() => {
    if (!run) return;
    const t = run.c.currentTime - run.t0, f = sweepFreq(t, run.f0, run.f1, run.dur);
    big.textContent = fmtHz(f); bar.firstChild.style.width = Math.max(0, Math.min(100, (t / run.dur) * 100)) + "%";
    if (t >= run.dur) { finish(run.f1); sub.textContent = "You heard the whole range (or the device can't play beyond it)."; }
  });
  ctx.key("space", "I can't hear it", () => (run ? heard() : start()));
  ctx.cleanup(() => { run = null; if (v) v.stop(); v = null; });
  renderRes();
  return h("div.stack.narrow.a3",
    h("p.small", ic("info"), " Use headphones at a comfortable, fairly quiet volume. Find a quiet room."),
    seg([["high", "Highest pitch"], ["low", "Lowest pitch"]], dir, (d) => { dir = d; ctx.setPref("dir", d); }, "Test"),
    seg([["left", "Left ear"], ["both", "Both"], ["right", "Right ear"]], ear, (e) => { ear = e; ctx.setPref("ear", e); }, "Ear"),
    h("div.a3-readout", big, sub), bar,
    startBtn, stopBtn,
    field("Volume", range(0, 100, 1, vol, (x) => { vol = x; ctx.setPref("vol", x); if (v) v.setVol(volGain(x)); }, "Volume")),
    card(h("h3", "Results"), res),
    disclaimer("This is a fun check, not a medical hearing test. Results depend a lot on your headphones or speakers, which often can't play the highest and lowest tones. If you notice hearing changes, see a doctor or audiologist."));
}

/* ======================================================= speaker & stereo test */
export function speakertest(ctx) {
  let vol = ctx.pref("vol", 35), speakNames = ctx.pref("speak", true);
  let nodes = [], timer = 0, alt = null, gen = 0, pendingRes = null;
  const now = h("div.a3-big", "—"), nowSub = h("div.muted.a3-note", "Choose a test");
  const spk = { left: h("div.a3-spk", { "aria-hidden": "true" }, "L"), right: h("div.a3-spk", { "aria-hidden": "true" }, "R") };
  const stage = h("div.a3-stage", spk.left, h("div.a3-head", ic("person")), spk.right);
  const light = (l, r) => { spk.left.classList.toggle("on", l); spk.right.classList.toggle("on", r); };
  const stopAll = () => {
    clearTimeout(timer); alt = null; gen++;
    if (pendingRes) { const r = pendingRes; pendingRes = null; r(); }
    altBtn.replaceChildren(ic("repeat"), "Alternate L / R");
    for (const n of nodes) { try { n.stop ? n.stop() : n.disconnect(); } catch {} }
    nodes = []; light(false, false);
    try { speechSynthesis.cancel(); } catch {}
  };
  // Pink-ish noise buffer, made once per context.
  let noiseBuf = null;
  const pink = (c) => {
    if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
    const len = c.sampleRate * 2, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12; }
    return (noiseBuf = b);
  };
  const say = (text) => new Promise((res) => {
    if (!speakNames || !window.speechSynthesis) return res();
    try { const u = new SpeechSynthesisUtterance(text); u.onend = res; u.onerror = res; speechSynthesis.speak(u); setTimeout(res, 2500); } catch { res(); }
  });
  // Plays noise on chosen channels for `sec`. invertRight = polarity test.
  const burst = (c, { left = true, right = true, sec = 1.6, invertRight = false, src } = {}) => {
    const s = src || c.createBufferSource();
    if (!src) { s.buffer = pink(c); s.loop = true; }
    const g = c.createGain(), t = c.currentTime;
    g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(volGain(vol), t, 0.02);
    const merger = c.createChannelMerger(2);
    const gl = c.createGain(), gr = c.createGain();
    gl.gain.value = left ? 1 : 0; gr.gain.value = right ? (invertRight ? -1 : 1) : 0;
    s.connect(g); g.connect(gl); g.connect(gr); gl.connect(merger, 0, 0); gr.connect(merger, 0, 1); merger.connect(c.destination);
    if (!src) s.start();
    const end = t + sec;
    g.gain.setTargetAtTime(0, end, 0.03);
    try { s.stop(end + 0.3); } catch {}
    nodes.push(s, merger);
    light(left, right);
    const my = gen;
    return new Promise((r) => { pendingRes = r; timer = setTimeout(() => { pendingRes = null; if (my === gen) light(false, false); r(); }, sec * 1000 + 100); });
  };
  const play = async (which) => {
    stopAll();
    const c = audio(); if (!c) return noAudio();
    const label = { left: "Left", right: "Right", both: "Both" }[which];
    now.textContent = label; nowSub.textContent = which === "both" ? "Should sound centred, in front of you" : `Only the ${which} speaker should play`;
    const my = gen;
    await say(label);
    if (my !== gen) return;
    await burst(c, { left: which !== "right", right: which !== "left" });
  };
  const alternate = async () => {
    if (alt) { stopAll(); now.textContent = "—"; return; }
    stopAll();
    const c = audio(); if (!c) return noAudio();
    const me = (alt = {});
    altBtn.replaceChildren(ic("stop"), "Stop");
    while (alt === me) {
      for (const side of ["left", "right"]) {
        if (alt !== me) break;
        now.textContent = side === "left" ? "Left" : "Right"; nowSub.textContent = "Alternating";
        await burst(c, { left: side === "left", right: side === "right", sec: 1 });
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    altBtn.replaceChildren(ic("repeat"), "Alternate L / R");
  };
  const polarity = async (invert) => {
    stopAll();
    const c = audio(); if (!c) return noAudio();
    now.textContent = invert ? "Out of phase" : "In phase";
    nowSub.textContent = invert ? "Should sound vague, thin, hard to place" : "Should sound focused in the centre, with more bass";
    // Low-passed noise makes the phase difference easy to hear.
    const s = c.createBufferSource(); s.buffer = pink(c); s.loop = true;
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 400;
    s.connect(lp); s.start(); s.stop(c.currentTime + 4.5);
    nodes.push(s);
    await burst(c, { sec: 4, invertRight: invert, src: lp });
  };
  const bassF = h("div.mono.a3-live", "");
  const bass = () => {
    stopAll();
    const c = audio(); if (!c) return noAudio();
    const dur = 16, v = voice(c, { freq: 20, vol: volGain(vol) * 1.2 });
    const t0 = c.currentTime + 0.05;
    v.osc.frequency.setValueAtTime(20, t0); v.osc.frequency.exponentialRampToValueAtTime(200, t0 + dur);
    nodes.push(v); light(true, true);
    now.textContent = "Bass sweep"; nowSub.textContent = "Note where you first hear (or feel) the tone";
    const tick = () => { const t = c.currentTime - t0; if (t > dur) { stopAll(); bassF.textContent = "Done"; return; } bassF.textContent = fmtHz(sweepFreq(t, 20, 200, dur)); timer = setTimeout(tick, 100); };
    tick();
  };
  const altBtn = btn("repeat", "Alternate L / R", alternate, "ghost");
  ctx.cleanup(stopAll);
  return h("div.stack.narrow.a3",
    stage, h("div.a3-readout", now, nowSub),
    h("div.a3-lr", btn("volume", "Left", () => play("left"), "primary"), btn("volume", "Both", () => play("both"), "primary"), btn("volume", "Right", () => play("right"), "primary")),
    h("div.row.wrap", altBtn, btn("stop", "Stop", () => { stopAll(); now.textContent = "—"; nowSub.textContent = "Choose a test"; }, "ghost")),
    toggle("Say the channel name first", speakNames, (x) => { speakNames = x; ctx.setPref("speak", x); }, window.speechSynthesis ? "Uses your device's voice" : "Not available in this browser"),
    card(h("h3", "Polarity (phase)"), h("p.small.muted", "Play both. If “Out of phase” sounds fuller and more centred than “In phase”, one speaker's wires are swapped (+ and −)."),
      h("div.row.wrap", btn("play", "In phase", () => polarity(false), "ghost"), btn("play", "Out of phase", () => polarity(true), "ghost"))),
    card(h("h3", "Bass"), h("p.small.muted", "A slow tone from 20 Hz to 200 Hz. Small speakers usually start somewhere around 80-150 Hz; a subwoofer goes much lower."),
      h("div.row.wrap", btn("speed", "Bass sweep", bass, "ghost"), bassF)),
    field("Volume", range(0, 100, 1, vol, (x) => { vol = x; ctx.setPref("vol", x); }, "Volume")),
    h("p.small.muted", "Start at a low volume and turn it up gradually."));
}
