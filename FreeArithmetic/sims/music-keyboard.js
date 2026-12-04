// FreeArithmetic simulation: Music keyboard (arts). On-screen piano with a small WebAudio synth
// (started only after a user gesture), note names, scale / chord / interval player, and a rhythm
// tapper with a metronome. Pure at import time (no DOM) so node tests can import `model`.

/* ---------- shared sim helpers (inlined so each sim stays a single file) ---------- */
const SVGNS = "http://www.w3.org/2000/svg";
function h(tag, attrs, ...kids) {
  const svg = tag.startsWith("svg:");
  const e = svg ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}
function injectCss(id, css) { if (!document.querySelector(`style[data-sim="${id}"]`)) document.head.append(h("style", { "data-sim": id }, css)); }
function mc(r, q, correct, wrongs, hints, steps, data, extra = {}) {
  const seen = new Set([String(correct)]);
  const opts = [String(correct)];
  for (const w of wrongs) { const s = String(w); if (!seen.has(s) && opts.length < 4) { seen.add(s); opts.push(s); } }
  r.shuffle(opts);
  return { q, a: { kind: "choice", index: opts.indexOf(String(correct)) }, choices: opts, hints, steps, data, keypad: "choice", ...extra };
}

/* ---------- model (pure) ---------- */
const SHARPS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const LETTERS = "CDEFGAB";
const NAT = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ACC = { "-2": "bb", "-1": "b", 0: "", 1: "#", 2: "##" };
const SCALES = { major: [2, 2, 1, 2, 2, 2, 1], "natural minor": [2, 1, 2, 2, 1, 2, 2], "major pentatonic": [2, 2, 3, 2, 3], chromatic: Array(12).fill(1) };
const CHORDS = { major: [0, 4, 7], minor: [0, 3, 7], diminished: [0, 3, 6], augmented: [0, 4, 8], "dominant 7th": [0, 4, 7, 10] };
const INTERVALS = ["unison", "minor 2nd", "major 2nd", "minor 3rd", "major 3rd", "perfect 4th", "tritone", "perfect 5th", "minor 6th", "major 6th", "minor 7th", "major 7th", "octave"];
const ROOTS = ["C", "D", "E", "F", "G", "A", "B", "Bb", "Eb", "Ab", "F#", "Db"];
const pcOf = (name) => { const m = /^([A-G])(##|bb|#|b)?$/.exec(name); return ((NAT[m[1]] + ({ "##": 2, "#": 1, b: -1, bb: -2 }[m[2]] || 0)) % 12 + 12) % 12; };
const pretty = (n) => n.replace(/##/, "𝄪").replace(/#/, "♯").replace(/bb$/, "𝄫").replace(/([A-G])b/, "$1♭");

export const model = {
  SCALES, CHORDS, INTERVALS, ROOTS, SHARPS,
  // Equal temperament, A4 = MIDI 69 = 440 Hz.
  freq: (midi) => 440 * Math.pow(2, (midi - 69) / 12),
  name: (midi) => SHARPS[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1),
  midiOf(name) {
    const m = /^([A-G])(##|bb|#|b)?(-?\d+)$/.exec(name);
    if (!m) return null;
    return 12 * (+m[3] + 1) + NAT[m[1]] + ({ "##": 2, "#": 1, b: -1, bb: -2 }[m[2]] || 0);
  },
  isBlack: (midi) => [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12),
  scale(root, type) { const out = [root]; for (const st of SCALES[type]) out.push(out[out.length - 1] + st); return out; },
  chord(root, type) { return CHORDS[type].map((x) => root + x); },
  intervalName: (a, b) => { const d = Math.abs(b - a); return d <= 12 ? INTERVALS[d] : null; },
  // Name of the chord made by these notes (any order / inversion / octave), or null.
  chordType(midis) {
    const pcs = [...new Set(midis.map((m) => ((m % 12) + 12) % 12))];
    if (pcs.length !== midis.length || pcs.length < 3) return null;
    for (const root of pcs) {
      const rel = pcs.map((p) => (p - root + 12) % 12).sort((a, b) => a - b).join(",");
      for (const [nm, iv] of Object.entries(CHORDS)) if (iv.length === pcs.length && iv.join(",") === rel) return nm;
    }
    return null;
  },
  // Do these notes (in order) form an ascending scale of this type from any root?
  isScale(seq, type) {
    const p = SCALES[type];
    if (seq.length !== p.length + 1) return false;
    return p.every((st, i) => seq[i + 1] - seq[i] === st);
  },
  // Letter-correct spelling of a scale (heptatonic: one of each letter) or chord (stacked thirds).
  spell(root, type, isChord = false) {
    const li = LETTERS.indexOf(root[0]), rpc = pcOf(root);
    const degs = isChord ? CHORDS[type].map((x, i) => [x, 2 * i]) : model.scale(0, type).slice(0, -1).map((x, i) => [x, i]);
    return degs.map(([semi, step]) => {
      const L = LETTERS[(li + step) % 7];
      let acc = ((rpc + semi - NAT[L]) % 12 + 12) % 12; if (acc > 6) acc -= 12;
      return L + ACC[acc];
    });
  },
  pretty,
  // Taps (ms timestamps) -> tempo from the average gap between taps.
  tapBpm(times) {
    if (times.length < 2) return null;
    const gaps = []; for (let i = 1; i < times.length; i++) gaps.push(times[i] - times[i - 1]);
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    return mean > 0 ? 60000 / mean : null;
  },
  beatMs: (bpm) => 60000 / bpm,
  initialState() { return model.describe({ startOctave: 4, names: true, seq: [], bpm: 90, taps: [], metro: false }); },
  describe(s) {
    const seq = s.seq.slice(-12), last = seq[seq.length - 1];
    const tb = model.tapBpm(s.taps.slice(-8));
    let userScale = null;
    for (const t of ["major", "natural minor"]) if (seq.length >= 8 && model.isScale(seq.slice(-8), t)) userScale = t;
    return { startOctave: s.startOctave, names: s.names, seq, lastNotes: seq.slice(-8).map(model.name),
      lastNote: last == null ? null : model.name(last), lastFreq: last == null ? null : Math.round(model.freq(last) * 100) / 100,
      interval: seq.length >= 2 ? model.intervalName(seq[seq.length - 2], last) : null,
      chord: seq.length >= 3 ? model.chordType(seq.slice(-3)) : null, userScale,
      bpm: s.bpm, taps: s.taps.length, tapBpm: tb == null ? null : Math.round(tb), metronome: !!s.metro };
  },
};

/* ---------- view ---------- */
const ID = "music-keyboard";
const KEYMAP = "awsedftgyhujkolp;'"; // computer keys -> semitones from the start C
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-row label{display:flex;gap:6px;align-items:center}
.sim-${ID}-row select,.sim-${ID}-row input[type=range]{min-height:36px;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:8px;padding:0 6px}
.sim-${ID}-kb{width:100%;height:auto;max-height:320px;touch-action:none;user-select:none;-webkit-user-select:none;background:var(--panel-2);border-radius:12px}
.sim-${ID}-kb g[role=button]{cursor:pointer;outline:none}
.sim-${ID}-kb g[role=button]:focus-visible rect{stroke:var(--accent);stroke-width:4}
.sim-${ID}-kb text{font-family:system-ui,sans-serif;font-weight:700;pointer-events:none}
.sim-${ID}-box{background:var(--panel-2);border-radius:12px;padding:10px;display:grid;gap:8px}
.sim-${ID}-box h4{margin:0;font-size:1em}
.sim-${ID}-box .btn:not(.primary){background:var(--panel);border:1px solid var(--line)}
.sim-${ID}-read{line-height:1.6}
.sim-${ID}-read strong{color:var(--accent)}
.sim-${ID}-tap{min-height:64px !important;font-size:1.2em !important;min-width:140px}
.sim-${ID}-beat{display:inline-block;width:22px;height:22px;border-radius:50%;background:var(--line)}
.sim-${ID}-beat.on{background:#f59e0b}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let s = { startOctave: 4, names: true, seq: [], bpm: 90, taps: [], metro: false };
  let ac = null, master = null, wave = "triangle";
  const timers = new Set(); let metroTimer = null, nextBeat = 0, beatCount = 0, flashOn = -1;
  const lit = new Map(); // midi -> colour for highlighted keys
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };

  const audio = () => {
    if (!ac) {
      const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return null;
      ac = new AC(); master = ac.createGain(); master.gain.value = 0.25; master.connect(ac.destination);
    }
    if (ac.state === "suspended") { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); }
    return ac;
  };
  const tone = (midi, dur = 0.5, when = 0) => {
    if ((ctx && ctx.soundOn && !ctx.soundOn())) return; // app-wide mute
    const a = audio(); if (!a) return;
    const t = a.currentTime + when, o = a.createOscillator(), g = a.createGain();
    o.type = wave; o.frequency.value = model.freq(midi);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.6, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  };
  const click = (when, accent) => {
    if ((ctx && ctx.soundOn && !ctx.soundOn())) return; // app-wide mute
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.frequency.value = accent ? 1500 : 1000;
    g.gain.setValueAtTime(0.5, when); g.gain.exponentialRampToValueAtTime(0.001, when + 0.05);
    o.connect(g); g.connect(master); o.start(when); o.stop(when + 0.06);
  };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const flash = (midi, col, ms = 350) => { lit.set(midi, col); drawKeys(); later(() => { lit.delete(midi); drawKeys(); }, ms); };

  const userPlay = (midi) => { tone(midi); flash(midi, "#f59e0b"); s.seq.push(midi); if (s.seq.length > 24) s.seq.splice(0, s.seq.length - 24); changed(); };

  // keyboard (2 octaves from C of startOctave)
  const kb = h("svg:svg", { class: `sim-${ID}-kb`, viewBox: "0 0 600 220", role: "group", "aria-label": "Piano keyboard", "data-nav": "off" });
  const keysG = h("svg:g", {}); kb.append(keysG);
  let downKey = null;
  kb.addEventListener("pointerdown", (e) => {
    const g = e.target.closest && e.target.closest("g[data-midi]");
    if (!g) return;
    e.preventDefault(); downKey = +g.dataset.midi; userPlay(downKey);
  });
  const onUp = () => { downKey = null; };
  window.addEventListener("pointerup", onUp);
  root.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("select,input")) return;
    const g = e.target.closest && e.target.closest("g[data-midi]");
    if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); userPlay(+g.dataset.midi); return; }
    const k = KEYMAP.indexOf(e.key.toLowerCase());
    if (k >= 0 && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); userPlay(12 * (s.startOctave + 1) + k); }
  });

  function drawKeys() {
    const base = 12 * (s.startOctave + 1), whites = [], blacks = [];
    for (let m = base; m < base + 24; m++) (model.isBlack(m) ? blacks : whites).push(m);
    const W = 600 / whites.length;
    const focused = typeof document !== "undefined" && document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.midi : null;
    keysG.replaceChildren();
    const key = (m, x, w, hgt, black) => {
      const col = lit.get(m) || (black ? "#1f2937" : "#f8fafc");
      const g = h("svg:g", { "data-midi": m, role: "button", tabindex: 0, "aria-label": `${model.name(m)}, ${model.freq(m).toFixed(1)} hertz` },
        h("svg:rect", { x, y: 0, width: w, height: hgt, rx: 4, fill: col, stroke: "#334155", "stroke-width": 1.5 }));
      if (s.names && (!black || W > 30)) g.append(h("svg:text", { x: x + w / 2, y: hgt - 12, "text-anchor": "middle", fill: black ? "#f8fafc" : "#1f2937", "font-size": black ? 14 : 18 },
        black ? SHARPS[m % 12] : SHARPS[m % 12] + (m % 12 === 0 ? Math.floor(m / 12) - 1 : "")));
      return g;
    };
    whites.forEach((m, i) => keysG.append(key(m, i * W, W, 220, false)));
    blacks.forEach((m) => { const wi = whites.indexOf(m - 1); keysG.append(key(m, (wi + 1) * W - W * 0.32, W * 0.64, 135, true)); });
    if (focused) { const g = keysG.querySelector(`g[data-midi="${focused}"]`); if (g) g.focus(); }
  }

  // controls
  const btn = (label, fn, extra = {}) => h("button", { class: "btn sm", type: "button", onclick: fn, ...extra }, label);
  const octOut = h("span", { "aria-live": "polite" });
  const namesBtn = btn("Note names: on", () => { s.names = !s.names; changed(); }, { "aria-pressed": "true" });
  const waveSel = h("select", { "aria-label": "Sound", onchange: (e) => { wave = e.target.value; } }, ...["triangle", "sine", "square", "sawtooth"].map((w) => h("option", { value: w }, w)));
  const top = h("div", { class: `sim-${ID}-row` },
    btn("◀ Lower", () => { s.startOctave = Math.max(2, s.startOctave - 1); changed(); }, { "aria-label": "Lower octave" }), octOut,
    btn("Higher ▶", () => { s.startOctave = Math.min(6, s.startOctave + 1); changed(); }, { "aria-label": "Higher octave" }),
    namesBtn, h("label", {}, "Sound ", waveSel));

  const rootSel = h("select", { "aria-label": "Root note" }, ...ROOTS.map((r) => h("option", { value: r }, pretty(r))));
  const kindSel = h("select", { "aria-label": "What to play" },
    h("optgroup", { label: "Scales" }, ...Object.keys(SCALES).map((k) => h("option", { value: "s:" + k }, k + " scale"))),
    h("optgroup", { label: "Chords" }, ...Object.keys(CHORDS).map((k) => h("option", { value: "c:" + k }, k + " chord"))),
    h("optgroup", { label: "Intervals" }, ...INTERVALS.slice(1).map((k, i) => h("option", { value: "i:" + (i + 1) }, k))));
  const playInfo = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const playIt = () => {
    const rname = rootSel.value, base = 12 * (s.startOctave + 1) + pcOf(rname);
    const [k, v] = kindSel.value.split(":");
    const step = ctx.reducedMotion ? 0 : 0.35;
    let notes, label;
    if (k === "s") { notes = model.scale(base, v); label = v === "chromatic" ? notes.map((m) => model.name(m).replace(/-?\d+$/, "")).join(" ") : (SCALES[v].length === 7 ? model.spell(rname, v).concat([rname]) : notes.map((m) => model.name(m).replace(/-?\d+$/, ""))).map(pretty).join(" – "); notes.forEach((m, i) => { tone(m, 0.4, i * 0.35); later(() => flash(m, "#3b82f6", 330), i * 350); }); }
    else if (k === "c") { notes = model.chord(base, v); label = model.spell(rname, v, true).map(pretty).join(" – "); notes.forEach((m, i) => { tone(m, 0.9, i * step); later(() => flash(m, "#10b981", 900), i * step * 1000); }); }
    else { notes = [base, base + +v]; label = `${pretty(rname)} up ${v} semitones = ${model.name(base + +v)} (${INTERVALS[+v]})`; notes.forEach((m, i) => { tone(m, 0.6, i * 0.5); later(() => flash(m, "#8b5cf6", 550), i * 500); }); }
    playInfo.textContent = label;
  };
  const player = h("div", { class: `sim-${ID}-box` }, h("h4", {}, "Hear scales, chords and intervals"),
    h("div", { class: `sim-${ID}-row` }, rootSel, kindSel, btn("▶ Play", playIt, { class: "btn sm primary" })), playInfo);

  // rhythm
  const bpmIn = h("input", { type: "range", min: 40, max: 200, step: 1, value: s.bpm, "aria-label": "Metronome tempo in beats per minute",
    oninput: (e) => { s.bpm = +e.target.value; changed(); } });
  const bpmOut = h("strong", {});
  const beats = Array.from({ length: 4 }, () => h("span", { class: `sim-${ID}-beat` }));
  const metroBtn = btn("Start metronome", () => { s.metro ? stopMetro() : startMetro(); changed(); });
  const tapBtn = btn("TAP", () => { const now = typeof performance !== "undefined" ? performance.now() : Date.now(); if (s.taps.length && now - s.taps[s.taps.length - 1] > 2500) s.taps = []; s.taps.push(now); if (s.taps.length > 16) s.taps.shift(); click(audio() ? ac.currentTime : 0, false); changed(); }, { class: `btn primary sim-${ID}-tap`, "aria-label": "Tap the beat" });
  const tapOut = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const rhythm = h("div", { class: `sim-${ID}-box` }, h("h4", {}, "Rhythm tapper"),
    h("div", { class: `sim-${ID}-row` }, h("label", {}, "Tempo ", bpmIn), bpmOut, metroBtn, ...beats),
    h("div", { class: `sim-${ID}-row` }, tapBtn, btn("Clear taps", () => { s.taps = []; changed(); })), tapOut);

  function scheduler() {
    if (!ac || !s.metro) return;
    while (nextBeat < ac.currentTime + 0.12) {
      const n = beatCount++;
      click(nextBeat, n % 4 === 0);
      const delay = Math.max(0, (nextBeat - ac.currentTime) * 1000);
      later(() => { flashOn = n % 4; drawBeats(); }, delay);
      nextBeat += 60 / s.bpm;
    }
  }
  function startMetro() { if (!audio()) return; s.metro = true; beatCount = 0; nextBeat = ac.currentTime + 0.05; metroTimer = setInterval(scheduler, 25); }
  function stopMetro() { s.metro = false; if (metroTimer) clearInterval(metroTimer); metroTimer = null; flashOn = -1; drawBeats(); }
  const drawBeats = () => beats.forEach((b, i) => b.classList.toggle("on", i === flashOn));
  const onVis = () => { if (document.hidden && s.metro) { stopMetro(); changed(); } };
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVis);

  const read = h("div", { class: `sim-${ID}-box sim-${ID}-read`, "aria-live": "polite" });
  root.append(h("div", { class: `sim-${ID}-wrap` }, top, kb, h("div", { class: "small muted" }, "Tap or click keys, use Tab + Enter, or type A W S E D F T G Y H U J K on a computer keyboard."), read, player, rhythm));

  function draw() {
    const st = model.describe(s);
    octOut.textContent = `C${s.startOctave}–B${s.startOctave + 1}`;
    namesBtn.textContent = `Note names: ${s.names ? "on" : "off"}`; namesBtn.setAttribute("aria-pressed", String(s.names));
    drawKeys();
    read.replaceChildren(
      h("div", {}, "Last note: ", h("strong", {}, st.lastNote ? `${st.lastNote} = ${st.lastFreq} Hz` : "none yet")),
      h("div", {}, `Your notes: ${st.lastNotes.join(" ") || "—"}`),
      st.interval ? h("div", {}, `Last two notes: ${st.interval} (${Math.abs(st.seq[st.seq.length - 1] - st.seq[st.seq.length - 2])} semitones)`) : "",
      st.chord ? h("div", {}, `Last three notes make a ${st.chord} chord.`) : "",
      st.userScale ? h("div", {}, h("strong", {}, `You played a ${st.userScale} scale!`)) : "");
    bpmOut.textContent = `${s.bpm} BPM`;
    metroBtn.textContent = s.metro ? "Stop metronome" : "Start metronome";
    tapOut.textContent = st.taps < 2 ? "Tap at least four times in a steady beat." : `Your tempo: ${st.tapBpm} BPM from ${st.taps} taps (metronome ${s.bpm} BPM, off by ${Math.abs(st.tapBpm - s.bpm)}).`;
  }
  draw();
  return {
    destroy() {
      stopMetro(); timers.forEach(clearTimeout); timers.clear();
      window.removeEventListener("pointerup", onUp);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVis);
      if (ac) { try { const p = ac.close(); if (p && p.catch) p.catch(() => {}); } catch {} ac = null; }
      root.replaceChildren();
    },
    state: () => model.describe(s),
  };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  // 1 octave frequency
  {
    const k = r.pick([-2, -1, 1, 2]), f = model.freq(69 + 12 * k);
    out.push({ q: `The note A4 vibrates 440 times per second (440 Hz). What is the frequency of A${4 + k}?`, a: { kind: "num", value: f, unit: "Hz" }, unit: "Hz",
      hints: ["Going up one octave doubles the frequency; going down one octave halves it.", `A${4 + k} is ${Math.abs(k)} octave${Math.abs(k) > 1 ? "s" : ""} ${k > 0 ? "above" : "below"} A4.`],
      steps: [k > 0 ? `$440 \\times ${2 ** k} = ${f}$ Hz` : `$440 \\div ${2 ** -k} = ${f}$ Hz`], data: { k } });
  }
  // 2 spell a triad
  {
    const root = r.pick(ROOTS.slice(0, 9)), type = r.pick(["major", "minor"]);
    const show = (t) => model.spell(root, t, true).map(pretty).join(" – ");
    out.push(mc(r, `Which notes make the **${pretty(root)} ${type}** chord?`, show(type), ["major", "minor", "diminished", "augmented"].filter((t) => t !== type).map(show),
      ["A triad stacks two thirds: root, third, fifth (every other letter).", type === "major" ? "Major: 4 semitones then 3 semitones." : "Minor: 3 semitones then 4 semitones."],
      [`${pretty(root)} ${type} = ${show(type)}.`], { root, type }));
  }
  // 3 name an interval
  {
    const semis = r.int(1, 12), lo = 60 + r.int(0, 11), hi = lo + semis;
    out.push(mc(r, `How do we name the interval from **${model.name(lo)}** up to **${model.name(hi)}**?`, INTERVALS[semis], r.shuffle(INTERVALS.filter((x, i) => i !== semis && i > 0)),
      ["Count the semitones (every key, black and white) from the first note to the second.", `It is ${semis} semitone${semis > 1 ? "s" : ""}.`],
      [`${semis} semitones = ${INTERVALS[semis]}.`], { lo, hi, semis }));
  }
  // 4 degree of a major scale
  {
    const root = r.pick(["C", "D", "E", "F", "G", "A", "Bb", "Eb"]), deg = r.int(2, 7), sc = model.spell(root, "major");
    const ans = pretty(sc[deg - 1]);
    const wrongs = r.shuffle(sc.filter((x, i) => i !== deg - 1).map(pretty));
    const nat = sc[deg - 1][0];
    if (pretty(nat) !== ans) wrongs.unshift(pretty(nat));
    out.push(mc(r, `What is note number **${deg}** of the **${pretty(root)} major** scale?`, ans, wrongs,
      ["A major scale uses the steps whole, whole, half, whole, whole, whole, half.", "Use each letter once, in order, starting from the root."],
      [`${pretty(root)} major: ${sc.map(pretty).join(" ")}.`, `Note ${deg} is ${ans}.`], { root, deg }));
  }
  return out;
}

export default {
  id: ID, title: "Music keyboard", area: "arts", category: "theory",
  grades: ["k", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"], icon: "🎹",
  desc: "Play an on-screen piano, see note names and frequencies, hear scales, chords and intervals, and tap rhythms with a metronome.",
  lesson: `# Notes and pitch
Each key plays a note. Moving right, notes get **higher**: their sound waves vibrate faster. A4 vibrates 440 times per second (**440 Hz**). The same letter one octave up vibrates exactly twice as fast (A5 = 880 Hz).

# Steps on the keyboard
From any key to the very next key (black or white) is a **semitone** (half step); two semitones make a **whole step**. Twelve semitones make an **octave**, and every semitone multiplies the frequency by the same amount, about 1.0595. That even spacing is called **equal temperament**.

# Scales, chords, intervals
A **major scale** follows whole, whole, half, whole, whole, whole, half. A **chord** is several notes together: a major triad is root + 4 semitones + 3 more; a minor triad is root + 3 + 4. An **interval** is the distance between two notes; a **perfect fifth** is 7 semitones. Use the player to hear them, then try playing them yourself.

# Rhythm
The **tempo** is how many beats happen in a minute (BPM). Start the metronome and tap along to see how steady your beat is.`,
  mount,
  challenges: [
    { text: "Play **A4**, the 440 Hz tuning note.", check: (s) => s.lastNote === "A4", hint: "A is the white key between G and B. Use the octave buttons so C4 is on the left, then find the first A." },
    { text: "Play a **major scale** yourself, eight notes going up.", check: (s) => s.userScale === "major", hint: "Starting on C, play only white keys up to the next C. The step pattern is W W H W W W H." },
    { text: "Play the three notes of a **minor chord**, one after another.", check: (s) => s.chord === "minor", hint: "Try A, C, E: from A up 3 semitones to C, then 4 more to E." },
    { text: "Play a **perfect fifth** (two notes 7 semitones apart).", check: (s) => s.interval === "perfect 5th", hint: "C up to G is a perfect fifth. Count 7 keys, black ones included." },
    { text: "Tap a steady beat within **10%** of the metronome tempo (at least 4 taps).", check: (s) => s.taps >= 4 && s.tapBpm != null && Math.abs(s.tapBpm - s.bpm) <= s.bpm * 0.1, hint: "Start the metronome, listen for a few clicks, then tap TAP on each click." },
  ],
  quiz,
};
