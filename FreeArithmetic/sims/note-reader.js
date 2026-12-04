// FreeArithmetic simulation: Music notation reader (arts). A drawn staff in treble or bass clef:
// explore notes on lines, spaces and ledger lines (with sharps and flats), drill note names with
// letter buttons or the a-g keys (untimed or a one-minute round), and fill a 4/4 measure with
// whole, half, quarter and eighth notes while counting the beats. Sound only after the learner acts.
// Pure at import time (no DOM) so node tests can import `model`.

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
const LETTERS = "CDEFGAB";
const NAT = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// Diatonic step number (octave * 7 + letter index) of the bottom staff line.
const BOTTOM = { treble: 4 * 7 + 2, bass: 2 * 7 + 4 }; // E4 and G2
const ACC_NAME = { "-1": "flat", 0: "", 1: "sharp" };
const ACC_SIGN = { "-1": "♭", 0: "", 1: "♯" };
const LEVELS = [
  { id: 1, name: "Lines and spaces", lo: 0, hi: 8, acc: false },
  { id: 2, name: "With ledger lines", lo: -4, hi: 12, acc: false },
  { id: 3, name: "Ledger lines + sharps and flats", lo: -4, hi: 12, acc: true },
];
const VALUES = [
  { id: "w", name: "whole", beats: 4 }, { id: "h", name: "half", beats: 2 },
  { id: "q", name: "quarter", beats: 1 }, { id: "e", name: "eighth", beats: 0.5 },
];
const VAL = Object.fromEntries(VALUES.map((v) => [v.id, v]));
const POS_MIN = -6, POS_MAX = 14;

function noteAt(clef, pos) {
  const d = BOTTOM[clef] + pos;
  const letter = LETTERS[((d % 7) + 7) % 7], octave = Math.floor(d / 7);
  return { letter, octave, name: letter + octave };
}
function posOf(clef, name) {
  const m = /^([A-G])(-?\d+)$/.exec(name);
  return m ? +m[2] * 7 + LETTERS.indexOf(m[1]) - BOTTOM[clef] : null;
}
const isLine = (pos) => ((pos % 2) + 2) % 2 === 0;
const ledgers = (pos) => (pos < 0 ? Math.floor(-pos / 2) : pos > 8 ? Math.floor((pos - 8) / 2) : 0);
const midiOf = (letter, octave, acc = 0) => 12 * (octave + 1) + NAT[letter] + acc;
const freq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
function placeName(pos) {
  if (pos >= 0 && pos <= 8) return isLine(pos) ? `line ${pos / 2 + 1}` : `space ${(pos + 1) / 2}`;
  const n = ledgers(pos), above = pos > 8;
  if (isLine(pos)) return `ledger line ${n} ${above ? "above" : "below"} the staff`;
  return n === 0 ? `the space just ${above ? "above" : "below"} the staff` : `the space ${above ? "above" : "below"} ledger line ${n}`;
}
function describeNote(clef, pos, acc = 0) {
  const n = noteAt(clef, pos);
  return `${n.letter}${acc ? " " + ACC_NAME[acc] : ""} (${n.letter}${ACC_SIGN[acc]}${n.octave}) on ${placeName(pos)} of the ${clef} clef staff`;
}
function randomNote(r, level, prevPos) {
  const L = LEVELS[level - 1];
  let pos = prevPos;
  for (let k = 0; k < 20 && pos === prevPos; k++) pos = r.int(L.lo, L.hi);
  const acc = L.acc && r.chance(0.45) ? r.pick([-1, 1]) : 0;
  return { pos, acc };
}
// Measures
const beatsOf = (list) => list.reduce((a, v) => a + VAL[v].beats, 0);
const canAdd = (list, v) => beatsOf(list) + VAL[v].beats <= 4 + 1e-9;
function counts(list) {
  let b = 0;
  return list.map((v) => {
    const n = VAL[v].beats, start = b; b += n;
    const lab = (t) => (Number.isInteger(t) ? String(t + 1) : "&");
    if (n <= 1) return lab(start);
    const beats = []; for (let t = start; t < start + n - 1e-9; t += 1) beats.push(lab(t));
    return beats.join("-");
  });
}
const fillsMeasure = (list) => Math.abs(beatsOf(list) - 4) < 1e-9;

export const model = {
  LETTERS, BOTTOM, LEVELS, VALUES, POS_MIN, POS_MAX, noteAt, posOf, isLine, ledgers, midiOf, freq, placeName, describeNote, randomNote,
  beatsOf, canAdd, counts, fillsMeasure,
  initialState: () => ({ clef: "treble", level: 1, mode: "explore", pos: 4, acc: 0, score: 0, attempts: 0, streak: 0, best: 0,
    cTreble: 0, cBass: 0, cLedger: 0, cAcc: 0, timed: false, running: false, timeLeft: 0, timedScore: 0, timedBest: 0, last: null, measure: [], bestKinds: 0, muted: false }),
  setClef: (S, clef) => ({ ...S, clef }),
  setLevel: (S, level) => ({ ...S, level }),
  setMode: (S, mode) => ({ ...S, mode, last: null }),
  move: (S, d) => ({ ...S, pos: Math.max(POS_MIN, Math.min(POS_MAX, S.pos + d)) }),
  setAcc: (S, acc) => ({ ...S, acc }),
  newNote(S, r) { const n = randomNote(r, S.level, S.pos); return { ...S, pos: n.pos, acc: n.acc }; },
  // Answer the drill note with a letter. Pure; the caller then asks for a new note.
  answer(S, letter) {
    if (S.timed && !S.running) return S;
    const n = noteAt(S.clef, S.pos), ok = letter.toUpperCase() === n.letter;
    const T = { ...S, attempts: S.attempts + 1, last: { ok, letter: letter.toUpperCase(), right: n.letter, pos: S.pos, acc: S.acc, clef: S.clef } };
    if (ok) {
      T.score++; T.streak++; T.best = Math.max(T.best, T.streak);
      if (S.clef === "treble") T.cTreble++; else T.cBass++;
      if (ledgers(S.pos) > 0) T.cLedger++;
      if (S.acc) T.cAcc++;
      if (S.timed) T.timedScore++;
    } else T.streak = 0;
    return T;
  },
  startTimed: (S) => ({ ...S, mode: "drill", timed: true, running: true, timeLeft: 60, timedScore: 0, last: null }),
  stopTimed: (S) => ({ ...S, running: false, timedBest: Math.max(S.timedBest, S.timedScore) }),
  tick(S) { if (!S.running) return S; const t = S.timeLeft - 1; return t <= 0 ? { ...S, timeLeft: 0, running: false, timedBest: Math.max(S.timedBest, S.timedScore) } : { ...S, timeLeft: t }; },
  setUntimed: (S) => ({ ...S, timed: false, running: false }),
  addValue(S, v) {
    if (!canAdd(S.measure, v)) return S;
    const measure = [...S.measure, v];
    const bestKinds = fillsMeasure(measure) ? Math.max(S.bestKinds, new Set(measure).size) : S.bestKinds;
    return { ...S, measure, bestKinds };
  },
  undoValue: (S) => ({ ...S, measure: S.measure.slice(0, -1) }),
  clearMeasure: (S) => ({ ...S, measure: [] }),
  toggleMute: (S) => ({ ...S, muted: !S.muted }),
  snapshot(S) {
    const n = noteAt(S.clef, S.pos);
    return { clef: S.clef, level: S.level, mode: S.mode, pos: S.pos, acc: S.acc, note: n.name, letter: n.letter, onLine: isLine(S.pos), ledgers: ledgers(S.pos),
      score: S.score, attempts: S.attempts, streak: S.streak, best: S.best, cTreble: S.cTreble, cBass: S.cBass, cLedger: S.cLedger, cAcc: S.cAcc,
      timed: S.timed, running: S.running, timeLeft: S.timeLeft, timedScore: S.timedScore, timedBest: S.timedBest,
      measure: S.measure.slice(), measureBeats: beatsOf(S.measure), measureFull: fillsMeasure(S.measure), bestKinds: S.bestKinds, muted: S.muted };
  },
};

/* ---------- drawing helpers (paths, no font glyphs) ---------- */
const TOP = 50, SP = 10, BOT = TOP + 4 * SP;
const yOf = (pos) => BOT - pos * 5;
function clefPaths(clef, x) {
  const T = TOP;
  if (clef === "treble") return [h("svg:path", { d: `M${x + 10} ${T + 56} C${x + 4} ${T + 58} ${x + 1} ${T + 50} ${x + 7} ${T + 48} M${x + 10} ${T + 56} L${x + 12} ${T - 10} C${x + 22} ${T - 4} ${x + 20} ${T + 8} ${x + 8} ${T + 20} C${x - 2} ${T + 30} ${x + 1} ${T + 44} ${x + 13} ${T + 43} C${x + 23} ${T + 42} ${x + 23} ${T + 28} ${x + 13} ${T + 27} C${x + 6} ${T + 27} ${x + 5} ${T + 35} ${x + 11} ${T + 37}`, fill: "none", stroke: "currentColor", "stroke-width": 2.2, "stroke-linecap": "round" })];
  return [h("svg:circle", { cx: x + 5, cy: T + 10, r: 3.4, fill: "currentColor" }),
    h("svg:path", { d: `M${x + 4} ${T + 10} C${x + 3} ${T - 1} ${x + 19} ${T - 3} ${x + 21} ${T + 9} C${x + 23} ${T + 22} ${x + 12} ${T + 32} ${x + 2} ${T + 38}`, fill: "none", stroke: "currentColor", "stroke-width": 2.4, "stroke-linecap": "round" }),
    h("svg:circle", { cx: x + 27, cy: T + 5, r: 1.9, fill: "currentColor" }), h("svg:circle", { cx: x + 27, cy: T + 15, r: 1.9, fill: "currentColor" })];
}
function accPath(acc, x, y, col) {
  if (acc === 1) return h("svg:g", { stroke: col, "stroke-linecap": "round" },
    h("svg:line", { x1: x - 2, y1: y - 9, x2: x - 2, y2: y + 9, "stroke-width": 1.3 }), h("svg:line", { x1: x + 2, y1: y - 10, x2: x + 2, y2: y + 8, "stroke-width": 1.3 }),
    h("svg:line", { x1: x - 5, y1: y - 2, x2: x + 5, y2: y - 5, "stroke-width": 2.6 }), h("svg:line", { x1: x - 5, y1: y + 5, x2: x + 5, y2: y + 2, "stroke-width": 2.6 }));
  if (acc === -1) return h("svg:path", { d: `M${x - 3} ${y - 13} L${x - 3} ${y + 5} C${x + 6} ${y} ${x + 6} ${y - 6} ${x - 3} ${y - 2}`, fill: "none", stroke: col, "stroke-width": 1.9 });
  return null;
}
function noteShape(v, x, y, col, stemUp = true) {
  const filled = v !== "w" && v !== "h";
  const g = h("svg:g", {}, h("svg:ellipse", { cx: x, cy: y, rx: 6.2, ry: 4.4, transform: `rotate(-20 ${x} ${y})`, fill: filled ? col : "none", stroke: col, "stroke-width": filled ? 1 : 2 }));
  if (v !== "w") {
    const sx = stemUp ? x + 5.6 : x - 5.6, sy = stemUp ? y - 34 : y + 34;
    g.append(h("svg:line", { x1: sx, y1: y, x2: sx, y2: sy, stroke: col, "stroke-width": 1.5 }));
    if (v === "e") g.append(h("svg:path", { d: stemUp ? `M${sx} ${sy} C${sx + 8} ${sy + 6} ${sx + 11} ${sy + 12} ${sx + 7} ${sy + 20}` : `M${sx} ${sy} C${sx + 8} ${sy - 6} ${sx + 11} ${sy - 12} ${sx + 7} ${sy - 20}`, fill: "none", stroke: col, "stroke-width": 2.2 }));
  }
  return g;
}

/* ---------- view ---------- */
const ID = "note-reader";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.sim-${ID}-row label{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.sim-${ID}-sel{min-height:42px;max-width:100%;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:8px;padding:0 8px;font:inherit}
.sim-${ID}-btn{appearance:none;border:1px solid var(--line);background:var(--panel-2);color:var(--text);border-radius:999px;padding:8px 14px;font:inherit;min-height:44px;cursor:pointer}
.sim-${ID}-btn.primary{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent);font-weight:700}
.sim-${ID}-btn[aria-pressed=true]{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent)}
.sim-${ID}-btn:disabled{opacity:.45;cursor:default}
.sim-${ID}-wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.sim-${ID}-staff{width:100%;height:auto;max-height:340px;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;color:var(--text)}
.sim-${ID}-staff text{font-family:system-ui,sans-serif;fill:currentColor}
.sim-${ID}-letters{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
.sim-${ID}-letters button{appearance:none;min-height:56px;font:800 1.4em system-ui,sans-serif;border-radius:12px;border:2px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer}
.sim-${ID}-box{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px;display:grid;gap:8px}
.sim-${ID}-box h4{margin:0}
.sim-${ID}-msg{min-height:1.4em;font-weight:700}
.sim-${ID}-msg.ok{color:#16a34a}.sim-${ID}-msg.no{color:#dc2626}
.sim-${ID}-stats{display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:6px}
.sim-${ID}-stats div{background:var(--panel-2);border:1px solid var(--line);border-radius:8px;padding:4px 8px}
.sim-${ID}-stats b{display:block;font-size:1.1em}
.sim-${ID}-stats span{font-size:.78em;color:var(--muted)}
.sim-${ID}-note{font-size:.88em;color:var(--muted);margin:0}
.sim-${ID}-vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
:root[data-form="tv"] .sim-${ID}-letters button{min-height:72px}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let S = model.initialState();
  const rng = { int: (a, b) => a + Math.floor(Math.random() * (b - a + 1)), chance: (p) => Math.random() < p, pick: (a) => a[Math.floor(Math.random() * a.length)] };
  let ac = null, master = null, timer = null;
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const live = h("div", { class: `sim-${ID}-vh`, "aria-live": "polite", role: "status" });
  const announce = (t) => { live.textContent = ""; live.textContent = t; };
  const changed = (msg) => { render(); if (msg) announce(msg); try { ctx.onChange && ctx.onChange(); } catch (e) { /* host */ } };

  const audio = () => {
    if (S.muted || (ctx && ctx.soundOn && !ctx.soundOn())) return null; // own toggle + app-wide mute
    if (!ac) {
      const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return null;
      try { ac = new AC(); master = ac.createGain(); master.gain.value = 0.22; master.connect(ac.destination); } catch (e) { ac = null; return null; }
    }
    if (ac.state === "suspended") { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); }
    return ac;
  };
  const tone = (f, dur = 0.6, when = 0) => {
    const a = audio(); if (!a) return;
    const t = a.currentTime + when, o = a.createOscillator(), g = a.createGain();
    o.type = "triangle"; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.7, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  };
  const playCurrent = () => { const n = model.noteAt(S.clef, S.pos); tone(model.freq(model.midiOf(n.letter, n.octave, S.acc))); };

  // controls
  const btn = (label, fn, extra = {}) => h("button", { type: "button", class: `sim-${ID}-btn`, onclick: fn, ...extra }, label);
  const clefSel = h("select", { class: `sim-${ID}-sel`, id: `sim-${ID}-clef`, onchange: (e) => { S = model.setClef(S, e.target.value); if (S.mode === "drill") S = model.newNote(S, rng); changed(`${S.clef} clef`); } },
    h("option", { value: "treble" }, "Treble clef"), h("option", { value: "bass" }, "Bass clef"));
  const lvSel = h("select", { class: `sim-${ID}-sel`, id: `sim-${ID}-lv`, onchange: (e) => { S = model.setLevel(S, +e.target.value); if (S.mode === "drill") S = model.newNote(S, rng); changed(); } },
    ...LEVELS.map((l) => h("option", { value: l.id }, l.name)));
  const exploreB = btn("Explore", () => { S = model.setUntimed(model.setMode(S, "explore")); stopTimer(); changed("Explore mode: move the note with the arrow buttons."); });
  const drillB = btn("Name-the-note drill", () => { stopTimer(); S = model.newNote(model.setUntimed(model.setMode(S, "drill")), rng); changed("Drill: name the note. " + model.placeName(S.pos)); });
  const timedB = btn("⏱ 1-minute round", () => { S = model.newNote(model.startTimed(S), rng); startTimer(); changed("Timed round started. 60 seconds."); });
  const muteB = btn("🔊 Sound on", () => { S = model.toggleMute(S); changed(S.muted ? "Sound off" : "Sound on"); });
  const top = h("div", { class: `sim-${ID}-row` }, h("label", { for: `sim-${ID}-clef` }, "Clef"), clefSel, h("label", { for: `sim-${ID}-lv` }, "Notes"), lvSel, muteB);
  const modes = h("div", { class: `sim-${ID}-row`, role: "group", "aria-label": "Mode" }, exploreB, drillB, timedB);

  const staff = h("svg:svg", { class: `sim-${ID}-staff`, viewBox: "0 0 260 140", role: "img" });
  const upB = btn("▲ Up", () => { S = model.move(S, 1); playCurrent(); changed(model.describeNote(S.clef, S.pos, S.acc)); }, { "aria-label": "Move note up one step" });
  const downB = btn("▼ Down", () => { S = model.move(S, -1); playCurrent(); changed(model.describeNote(S.clef, S.pos, S.acc)); }, { "aria-label": "Move note down one step" });
  const accBs = [[-1, "♭ flat"], [0, "♮ natural"], [1, "♯ sharp"]].map(([a, l]) => btn(l, () => { S = model.setAcc(S, a); playCurrent(); changed(model.describeNote(S.clef, S.pos, S.acc)); }));
  const playB = btn("▶ Play note", playCurrent);
  const exploreRow = h("div", { class: `sim-${ID}-row` }, upB, downB, ...accBs, playB);

  const answer = (L) => {
    if (S.mode !== "drill") return;
    const before = S;
    S = model.answer(S, L);
    if (S === before) return;
    const la = S.last;
    playCurrent();
    const full = model.describeNote(la.clef, la.pos, la.acc);
    if (la.ok) { S = model.newNote(S, rng); changed(`Yes! ${full}.`); }
    else changed(`Not quite: that was ${full}, not ${la.letter}.`);
    if (!la.ok) later(() => { S = model.newNote(S, rng); render(); }, ctx.reducedMotion ? 600 : 1400);
  };
  const letters = h("div", { class: `sim-${ID}-letters`, role: "group", "aria-label": "Note names" },
    ..."CDEFGAB".split("").map((L) => h("button", { type: "button", "aria-label": `Note ${L} (key ${L.toLowerCase()})`, onclick: () => answer(L) }, L)));
  const msg = h("div", { class: `sim-${ID}-msg` });
  const stats = h("div", { class: `sim-${ID}-stats` });
  const onKey = (e) => {
    if (e.target.closest && e.target.closest("select,input,textarea")) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (/^[a-g]$/.test(k) && S.mode === "drill") { e.preventDefault(); answer(k.toUpperCase()); }
    else if (S.mode === "explore" && (e.key === "ArrowUp" || e.key === "ArrowDown") && e.target.closest && e.target.closest(`.sim-${ID}-staffbox`)) { e.preventDefault(); (e.key === "ArrowUp" ? upB : downB).click(); }
  };
  root.addEventListener("keydown", onKey);

  // measure builder
  const meas = h("svg:svg", { class: `sim-${ID}-staff`, viewBox: "0 0 320 110", role: "img" });
  const valBs = VALUES.map((v) => btn(`+ ${v.name} (${v.beats === 0.5 ? "½" : v.beats} beat${v.beats === 1 || v.beats === 0.5 ? "" : "s"})`, () => {
    const b = S; S = model.addValue(S, v.id);
    if (S === b) { changed(`A ${v.name} note does not fit: only ${4 - model.beatsOf(S.measure)} beat${4 - model.beatsOf(S.measure) === 1 ? "" : "s"} left.`); return; }
    tone(660, 0.12);
    changed(`${v.name} note added. ${model.beatsOf(S.measure)} of 4 beats.${model.fillsMeasure(S.measure) ? " The measure is full!" : ""}`);
  }));
  const playRhythm = () => {
    let t = 0;
    S.measure.forEach((v) => { tone(523.25, Math.min(0.45, VAL[v].beats * 0.5 * 0.9), t); t += VAL[v].beats * 0.5; });
  };
  const measBox = h("div", { class: `sim-${ID}-box` }, h("h4", {}, "Fill a 4/4 measure"),
    h("p", { class: `sim-${ID}-note` }, "4/4 time means 4 beats in every measure and a quarter note gets one beat."),
    h("div", { class: `sim-${ID}-row` }, ...valBs), meas,
    h("div", { class: `sim-${ID}-row` }, btn("↶ Undo", () => { S = model.undoValue(S); changed("Removed the last note."); }), btn("Clear", () => { S = model.clearMeasure(S); changed("Measure cleared."); }), btn("▶ Play rhythm", playRhythm)));

  root.append(h("div", { class: `sim-${ID}-wrap` }, top, modes, h("div", { class: `sim-${ID}-staffbox`, tabindex: 0, "aria-label": "Staff. In explore mode use the up and down arrow keys." }, staff),
    exploreRow, letters, msg, stats,
    h("p", { class: `sim-${ID}-note` }, "Drill: tap a letter or press a–g on a keyboard. Explore: use ▲ ▼ to move the note and hear it."), measBox, live));

  function startTimer() { stopTimer(); timer = setInterval(() => { S = model.tick(S); if (!S.running) { stopTimer(); changed(`Time! You named ${S.timedScore} notes. Best: ${S.timedBest}.`); } else render(); }, 1000); }
  function stopTimer() { if (timer) clearInterval(timer); timer = null; }

  function drawStaff() {
    const kids = [];
    for (let i = 0; i < 5; i++) kids.push(h("svg:line", { x1: 6, y1: TOP + i * SP, x2: 254, y2: TOP + i * SP, stroke: "currentColor", "stroke-width": 1.2 }));
    kids.push(...clefPaths(S.clef, 14));
    const x = 150, y = yOf(S.pos), col = S.last && S.mode === "drill" && !S.last.ok ? "#dc2626" : "currentColor";
    for (let p = -2; p >= S.pos; p -= 2) kids.push(h("svg:line", { x1: x - 13, y1: yOf(p), x2: x + 13, y2: yOf(p), stroke: "currentColor", "stroke-width": 1.2 }));
    for (let p = 10; p <= S.pos; p += 2) kids.push(h("svg:line", { x1: x - 13, y1: yOf(p), x2: x + 13, y2: yOf(p), stroke: "currentColor", "stroke-width": 1.2 }));
    kids.push(noteShape("q", x, y, col, S.pos < 4));
    const a = accPath(S.acc, x - 18, y, col); if (a) kids.push(a);
    const n = model.noteAt(S.clef, S.pos);
    if (S.mode === "explore") kids.push(h("svg:text", { x: 200, y: 132, "font-size": 15, "font-weight": 700 }, `${n.letter}${ACC_SIGN[S.acc]}${n.octave}`));
    else kids.push(h("svg:text", { x: 200, y: 132, "font-size": 15, "font-weight": 700 }, "?"));
    staff.replaceChildren(...kids);
    staff.setAttribute("aria-label", S.mode === "explore" ? `Staff showing ${model.describeNote(S.clef, S.pos, S.acc)}.`
      : `${S.clef} clef staff with a mystery note on ${model.placeName(S.pos)}${S.acc ? ", with a " + ACC_NAME[S.acc] + " sign" : ""}. Which letter is it?`);
  }
  function drawMeasure() {
    const kids = [h("svg:line", { x1: 10, y1: 60, x2: 310, y2: 60, stroke: "currentColor", "stroke-width": 1.2 }),
      h("svg:line", { x1: 10, y1: 44, x2: 10, y2: 76, stroke: "currentColor", "stroke-width": 1.4 }), h("svg:line", { x1: 310, y1: 44, x2: 310, y2: 76, stroke: "currentColor", "stroke-width": 1.4 }),
      h("svg:text", { x: 22, y: 56, "font-size": 16, "font-weight": 800 }, "4"), h("svg:text", { x: 22, y: 76, "font-size": 16, "font-weight": 800 }, "4")];
    const cs = model.counts(S.measure);
    let b = 0;
    S.measure.forEach((v, i) => {
      const x = 50 + b * 62;
      kids.push(noteShape(v, x, 60, "currentColor", true));
      kids.push(h("svg:text", { x: x - 4, y: 98, "font-size": 13 }, cs[i]));
      b += VAL[v].beats;
    });
    for (let k = 0; k < 4; k++) kids.push(h("svg:text", { x: 46 + k * 62, y: 20, "font-size": 11, fill: "currentColor", opacity: 0.6 }, `beat ${k + 1}`));
    meas.replaceChildren(...kids);
    meas.setAttribute("aria-label", S.measure.length ? `Measure: ${S.measure.map((v) => VAL[v].name).join(", ")}. ${model.beatsOf(S.measure)} of 4 beats. Count: ${cs.join(", ")}.` : "Empty 4/4 measure, 0 of 4 beats.");
  }
  function render() {
    clefSel.value = S.clef; lvSel.value = S.level;
    exploreB.setAttribute("aria-pressed", String(S.mode === "explore"));
    drillB.setAttribute("aria-pressed", String(S.mode === "drill" && !S.timed));
    timedB.setAttribute("aria-pressed", String(S.timed));
    muteB.textContent = S.muted ? "🔇 Sound off" : "🔊 Sound on"; muteB.setAttribute("aria-pressed", String(!S.muted));
    exploreRow.hidden = S.mode !== "explore";
    letters.hidden = S.mode !== "drill";
    const la = S.last;
    msg.className = `sim-${ID}-msg` + (la ? (la.ok ? " ok" : " no") : "");
    msg.textContent = S.mode === "explore" ? model.describeNote(S.clef, S.pos, S.acc) : S.timed && !S.running && S.timeLeft === 0 ? `Time! Score ${S.timedScore}. Best ${S.timedBest}.`
      : la ? (la.ok ? `✓ ${la.right}${ACC_SIGN[la.acc]}` : `✗ It was ${la.right}${ACC_SIGN[la.acc]}`) : "Which note is this?";
    const st = model.snapshot(S);
    const cell = (v, l) => h("div", {}, h("b", {}, String(v)), h("span", {}, l));
    stats.replaceChildren(cell(`${st.score}/${st.attempts}`, "correct"), cell(st.streak, "streak"), cell(st.best, "best streak"),
      cell(S.timed ? `${st.timeLeft}s` : "—", "time left"), cell(st.timedBest, "best 1-min score"));
    stats.hidden = S.mode !== "drill";
    valBs.forEach((b, i) => { b.disabled = !model.canAdd(S.measure, VALUES[i].id); });
    drawStaff(); drawMeasure();
  }
  render();
  return {
    destroy() {
      stopTimer(); timers.forEach(clearTimeout); timers.clear();
      root.removeEventListener("keydown", onKey);
      if (ac) { try { const p = ac.close(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* closed */ } ac = null; }
      root.replaceChildren();
    },
    state: () => model.snapshot(S),
  };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  // 1. name a note on the staff (with the shared arts-staff visual)
  {
    const clef = r.pick(["treble", "bass"]), pos = r.int(-2, 10), n = model.noteAt(clef, pos);
    const wrong = r.shuffle(LETTERS.split("").filter((l) => l !== n.letter));
    out.push(mc(r, `What is the letter name of this note in the **${clef} clef**?`, n.letter, wrong,
      [clef === "treble" ? "Treble clef lines from the bottom: E G B D F. Spaces: F A C E." : "Bass clef lines from the bottom: G B D F A. Spaces: A C E G.",
        `The note is on ${model.placeName(pos)}.`],
      [`On ${model.placeName(pos)} of the ${clef} clef the note is ${n.letter} (${n.name}).`], { clef, pos }, { visual: { type: "arts-staff", clef, notes: [n.name] } }));
  }
  // 2. beats of a note value
  {
    const v = r.pick(VALUES);
    out.push({ q: `In 4/4 time, how many beats does a **${v.name} note** get?`, a: { kind: "num", value: v.beats }, unit: "beats",
      hints: ["In 4/4 time a quarter note gets 1 beat.", "Each longer note value is worth double the next shorter one."],
      steps: [`whole = 4, half = 2, quarter = 1, eighth = ½. A ${v.name} note gets ${v.beats === 0.5 ? "½" : v.beats} beat${v.beats === 1 || v.beats === 0.5 ? "" : "s"}.`], data: { value: v.id } });
  }
  // 3. which set fills a 4/4 measure
  {
    const fills = [["h", "h"], ["h", "q", "q"], ["q", "q", "q", "q"], ["h", "q", "e", "e"], ["q", "e", "e", "h"], ["w"], ["e", "e", "q", "q", "q"], ["q", "h", "q"]];
    const notFill = [["h", "h", "q"], ["h", "q"], ["q", "q", "q"], ["w", "q"], ["h", "e", "e", "e"], ["q", "q", "e"], ["h", "h", "h"], ["q", "e", "e", "e"]];
    const say = (l) => l.map((v) => VAL[v].name).join(" + ");
    const right = r.pick(fills);
    out.push(mc(r, "Which group of notes fills **exactly one measure** of 4/4 time?", say(right), r.sample(notFill, 3).map(say),
      ["Add the beats: whole 4, half 2, quarter 1, eighth ½.", "The total must be exactly 4."],
      [`${right.map((v) => (VAL[v].beats === 0.5 ? "½" : VAL[v].beats)).join(" + ")} = 4 beats.`], { notes: right }));
  }
  // 4. mnemonics / spelling the staff
  {
    const facts = [
      ["The **spaces** of the treble clef staff, from bottom to top, spell which word?", "F A C E", ["E G B D", "A C E G", "G B D F"], "Treble spaces: F, A, C, E."],
      ["Which letters name the **lines** of the treble clef staff, from bottom to top?", "E G B D F", ["F A C E G", "G B D F A", "A C E G B"], "Treble lines: E, G, B, D, F."],
      ["Which letters name the **lines** of the bass clef staff, from bottom to top?", "G B D F A", ["E G B D F", "A C E G B", "F A C E G"], "Bass lines: G, B, D, F, A."],
      ["Which letters name the **spaces** of the bass clef staff, from bottom to top?", "A C E G", ["F A C E", "G B D F", "E G B D"], "Bass spaces: A, C, E, G."],
    ];
    const [q, a, w, why] = r.pick(facts);
    out.push(mc(r, q, a, w, ["Make up a silly sentence whose words start with these letters to remember them.", "Letters go up the alphabet A to G, skipping one each time from line to line."], [why], { fact: q }));
  }
  // 5. ledger line notes
  {
    const opts = [["treble", -2], ["bass", 10], ["treble", 12], ["bass", -2], ["treble", -1], ["bass", 9]];
    const [clef, pos] = r.pick(opts), n = model.noteAt(clef, pos);
    out.push(mc(r, `In the **${clef} clef**, which note sits on **${model.placeName(pos)}**?`, n.name, r.shuffle(["C4", "A5", "E2", "D4", "B3", "G5", "C3", "A3"].filter((x) => x !== n.name)),
      ["Count up or down one letter for every line and space, starting from the nearest staff line you know.", clef === "treble" ? "The bottom line of the treble staff is E4." : "The top line of the bass staff is A3."],
      [`${model.placeName(pos)} in the ${clef} clef is ${n.name}.`], { clef, pos }));
  }
  return out;
}

export default {
  id: ID, title: "Music notation reader", area: "arts", category: "reading",
  grades: ["2", "3", "4", "5", "6", "7", "8", "9", "10"], icon: "🎼",
  desc: "Read notes on a drawn treble or bass clef staff, ledger lines and sharps or flats included, race a one-minute drill, and count beats in a 4/4 measure.",
  topics: ["reading music", "music notation", "staff", "treble clef", "bass clef", "note names", "ledger lines", "middle c", "sharps and flats", "accidentals", "note values", "whole note", "half note", "quarter note", "eighth note", "time signature", "counting beats"],
  lesson: `# The staff
Music is written on a **staff**: five lines with four spaces between them. Each line and each space stands for one note. Moving up one step (line to space, or space to line) moves up one letter of the musical alphabet: A B C D E F G, and then it starts again at A.

# Clefs
The **clef** at the start tells you which notes the lines mean. The **treble clef** (high notes) curls around the G line. Its lines from the bottom are **E G B D F**; one way to remember them is "*Every Gorilla Builds Dams Fast*". Its spaces spell **F A C E**. The **bass clef** (low notes) has two dots around the F line. Its lines are **G B D F A** ("*Giant Bears Dance For Apples*") and its spaces are **A C E G** ("*Ants Climb Every Garden*"). Make up your own sentences too: silly ones stick best.

# Ledger lines and accidentals
Notes that are too high or low for the staff sit on short **ledger lines**. Middle C sits on the first ledger line below the treble staff and on the first one above the bass staff. A **sharp** (♯) raises a note by a half step and a **flat** (♭) lowers it; the letter name stays the same.

# Note values and counting
A note's shape shows how long it lasts. In **4/4 time** every measure holds 4 beats: a **whole** note (hollow, no stem) lasts 4 beats, a **half** note (hollow with a stem) 2, a **quarter** note (filled with a stem) 1, and an **eighth** note (with a flag) half a beat. Count eighths as "1 &".

# What to try
Explore to move a note and hear it. Then try the drill with the letter buttons or the a–g keys, and race the one-minute round. Fill a measure with different note values and read the count underneath.`,
  mount,
  challenges: [
    { text: "Name **5 treble clef** notes correctly in the drill.", check: (s) => s.cTreble >= 5, hint: "Lines E G B D F, spaces F A C E. Start with the Lines and spaces level." },
    { text: "Name **5 bass clef** notes correctly.", check: (s) => s.cBass >= 5, hint: "Switch to the bass clef. Lines G B D F A, spaces A C E G." },
    { text: "Name a note on a **ledger line** (or just beyond the staff).", check: (s) => s.cLedger >= 1, hint: "Choose the With ledger lines level. Middle C is one ledger line below the treble staff." },
    { text: "Get a **streak of 8** correct answers in a row.", check: (s) => s.best >= 8, hint: "Take your time in the untimed drill; count from a line you know." },
    { text: "Fill a 4/4 measure using **at least three different note values**.", check: (s) => s.bestKinds >= 3, hint: "Try half + quarter + eighth + eighth = 2 + 1 + ½ + ½ = 4 beats." },
    { text: "Score **10 or more** in a one-minute round.", check: (s) => s.timedBest >= 10, hint: "Press ⏱ 1-minute round and use the a–g keys for speed." },
  ],
  quiz,
};
