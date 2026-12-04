// Art & music: music-reading and music-theory generators (prefix "art.").
// Pitch model: a note is { l: letter 0..6 (C..B), a: accidental -2..2, o: octave } in
// scientific pitch notation (middle C = C4). Everything is computed from letters + semitones,
// so scales, intervals and chords are always spelled with the right letter names.
import { L, cap, mc, orderQ, nCh, mod, ORDN, frac, fracTex, fracAns, fmt, roundTo } from "./lib.js";

/* ============================================================== pitch model */
export const LET = ["C", "D", "E", "F", "G", "A", "B"];
const NAT = [0, 2, 4, 5, 7, 9, 11];
const ACC_A = { "-2": "bb", "-1": "b", 0: "", 1: "#", 2: "##" };
const ACC_U = { "-2": "♭♭", "-1": "♭", 0: "", 1: "♯", 2: "♯♯" };
const ACC_W = { "-2": " double flat", "-1": " flat", 0: "", 1: " sharp", 2: " double sharp" };

export function parse(s) {
  const m = /^([A-G])(##|bb|#|b)?(-?\d+)?$/.exec(String(s));
  if (!m) throw new Error("bad note " + s);
  const a = { "##": 2, "#": 1, b: -1, bb: -2 }[m[2]] || 0;
  return { l: LET.indexOf(m[1]), a, o: m[3] === undefined ? 4 : Number(m[3]) };
}
export const nm = (n) => LET[n.l] + ACC_A[n.a] + n.o;           // "F#4" (data)
export const pcA = (n) => LET[n.l] + ACC_A[n.a];               // "F#"
export const dn = (n, oct = false) => LET[n.l] + ACC_U[n.a] + (oct ? n.o : ""); // "F♯" (display)
export const midi = (n) => 12 * (n.o + 1) + NAT[n.l] + n.a;
const dstep = (n) => n.o * 7 + n.l;
function fromStep(step, target) {
  const o = Math.floor(step / 7), l = mod(step, 7);
  return { l, a: target - (12 * (o + 1) + NAT[l]), o };
}
const up = (n, num, semis) => fromStep(dstep(n) + num - 1, midi(n) + semis);
const down = (n, num, semis) => fromStep(dstep(n) - (num - 1), midi(n) - semis);
const okAcc = (n, max = 1) => Math.abs(n.a) <= max;
const N = (l, a = 0, o = 4) => ({ l, a, o });
export function noteAccept(n) {
  const b = LET[n.l];
  const out = [b + ACC_A[n.a], b + ACC_U[n.a], b + ACC_W[n.a]];
  if (n.a === 2) out.push(b + "x");
  if (n.a === 0) out.push(b + " natural", b + "♮");
  return [...new Set(out)];
}
const noteItem = (n) => ({ kind: "text", accept: noteAccept(n), spell: true });
const keyName = (n, minor) => dn(n) + (minor ? " minor" : " major");

// Intervals
const BASE = [0, 2, 4, 5, 7, 9, 11];
const QN = { P: "perfect", M: "major", m: "minor", A: "augmented", d: "diminished" };
const isPerf = (num) => [0, 3, 4].includes((num - 1) % 7);
export function semisOf(num, q) {
  const c = (num - 1) % 7, b = BASE[c] + 12 * Math.floor((num - 1) / 7);
  return b + (isPerf(num) ? { P: 0, A: 1, d: -1 }[q] : { M: 0, m: -1, A: 1, d: -2 }[q]);
}
function qualOf(num, semis) {
  const c = (num - 1) % 7, b = BASE[c] + 12 * Math.floor((num - 1) / 7), d = semis - b;
  if (isPerf(num)) return { 0: "P", 1: "A", "-1": "d" }[d];
  return { 0: "M", "-1": "m", 1: "A", "-2": "d" }[d];
}
const numName = (num) => (num === 1 ? "unison" : num === 8 ? "octave" : ORDN(num));
const ivName = (num, q) => `${QN[q]} ${numName(num)}`;
const ivShort = (num, q) => `${q}${num}`;

// Keys: tonic from its position on the circle of fifths (C = 0, G = 1, F = -1 ...)
const fifthsOf = (n) => [0, 2, 4, -1, 1, 3, 5][n.l] + 7 * n.a;
function fromFifths(f, o = 4) {
  const idx = mod(f + 1, 7);
  return { l: LET.indexOf("FCGDAEB"[idx]), a: Math.floor((f + 1) / 7), o };
}
const MODES = {
  major: { pat: [0, 2, 4, 5, 7, 9, 11], off: 0, name: "major" },
  minor: { pat: [0, 2, 3, 5, 7, 8, 10], off: 3, name: "natural minor" },
  harmonic: { pat: [0, 2, 3, 5, 7, 8, 11], off: 3, name: "harmonic minor" },
  melodic: { pat: [0, 2, 3, 5, 7, 9, 11], off: 3, name: "melodic minor (ascending)" },
  ionian: { pat: [0, 2, 4, 5, 7, 9, 11], off: 0, name: "Ionian" },
  dorian: { pat: [0, 2, 3, 5, 7, 9, 10], off: 2, name: "Dorian" },
  phrygian: { pat: [0, 1, 3, 5, 7, 8, 10], off: 4, name: "Phrygian" },
  lydian: { pat: [0, 2, 4, 6, 7, 9, 11], off: -1, name: "Lydian" },
  mixolydian: { pat: [0, 2, 4, 5, 7, 9, 10], off: 1, name: "Mixolydian" },
  aeolian: { pat: [0, 2, 3, 5, 7, 8, 10], off: 3, name: "Aeolian" },
  locrian: { pat: [0, 1, 3, 5, 6, 8, 10], off: 5, name: "Locrian" },
};
const CHURCH = ["ionian", "dorian", "phrygian", "lydian", "mixolydian", "aeolian", "locrian"];
export function spellScale(tonic, type) {
  const pat = MODES[type].pat;
  const out = pat.map((s, i) => up(tonic, i + 1, s));
  out.push({ ...tonic, o: tonic.o + 1 });
  return out;
}
const sigText = (k) => (k === 0 ? "no sharps or flats" : k > 0 ? `${k} sharp${k > 1 ? "s" : ""}` : `${-k} flat${k < -1 ? "s" : ""}`);
const SHARPS = "FCGDAEB", FLATS = "BEADGCF";
const sigNotes = (k) => (k >= 0 ? SHARPS.slice(0, k).split("").map((c) => c + "♯") : FLATS.slice(0, -k).split("").map((c) => c + "♭"));
// Pick a key (tonic) with |key signature| <= maxAcc
function pickKey(r, type, maxAcc, minAcc = 0) {
  const ks = [];
  for (let k = -maxAcc; k <= maxAcc; k++) if (Math.abs(k) >= minAcc) ks.push(k);
  const k = r.pick(ks);
  return { k, tonic: fromFifths(k + MODES[type].off, 4) };
}

// Chords
const TRIADS = {
  major: [[3, "M"], [5, "P"]], minor: [[3, "m"], [5, "P"]],
  diminished: [[3, "m"], [5, "d"]], augmented: [[3, "M"], [5, "A"]],
};
const SEVENTHS = {
  "major 7th": [[3, "M"], [5, "P"], [7, "M"]], "dominant 7th": [[3, "M"], [5, "P"], [7, "m"]],
  "minor 7th": [[3, "m"], [5, "P"], [7, "m"]], "half-diminished 7th": [[3, "m"], [5, "d"], [7, "m"]],
  "diminished 7th": [[3, "m"], [5, "d"], [7, "d"]],
};
const chordOf = (root, spec) => [root, ...spec.map(([num, q]) => up(root, num, semisOf(num, q)))];
const chordLabel = (notes) => notes.map((n) => dn(n)).join(" – ");
const SUFFIX = { major: "", minor: "m", diminished: "°", augmented: "+" };
function triadQuality(notes) {
  const a = midi(notes[1]) - midi(notes[0]), b = midi(notes[2]) - midi(notes[0]);
  for (const [q, spec] of Object.entries(TRIADS)) if (semisOf(3, spec[0][1]) === a && semisOf(5, spec[1][1]) === b) return q;
  return null;
}
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
function numeral(deg, q) {
  const R = ROMAN[deg];
  return q === "major" ? R : q === "minor" ? R.toLowerCase() : q === "diminished" ? R.toLowerCase() + "°" : R + "+";
}
// Diatonic triad on degree (0..6). Minor keys use the raised 7th for V and vii°.
function diatonic(tonic, minor, deg) {
  const sc = spellScale(tonic, minor ? "minor" : "major").slice(0, 7);
  const raise = minor && (deg === 4 || deg === 6);
  const tone = (i) => {
    const idx = (deg + i) % 7, n = { ...sc[idx], o: sc[idx].o + Math.floor((deg + i) / 7) };
    return raise && idx === 6 ? { ...n, a: n.a + 1 } : n;
  };
  const notes = [tone(0), tone(2), tone(4)];
  return { notes, q: triadQuality(notes) };
}

/* ============================================================== shared bits */
const BOTTOM = { treble: { l: 2, o: 4, lines: "E, G, B, D, F", spaces: "F, A, C, E", name: "E4" }, bass: { l: 4, o: 2, lines: "G, B, D, F, A", spaces: "A, C, E, G", name: "G2" } };
const staffPos = (n, clef) => dstep(n) - (BOTTOM[clef].o * 7 + BOTTOM[clef].l);
const ledgerCount = (pos) => (pos < 0 ? Math.floor(-pos / 2) : pos > 8 ? Math.floor((pos - 8) / 2) : 0);
const where = (pos) => (pos % 2 === 0 ? "line" : "space");
function walk(from, to) {
  const s = [], dir = to >= from ? 1 : -1;
  for (let i = from; dir > 0 ? i <= to : i >= to; i += dir) s.push(LET[mod(i, 7)]);
  return s;
}
const staffVis = (clef, notes, extra = {}) => ({ type: "arts-staff", clef, notes, ...extra });

/* ============================================================== generators */
const G = {};

G["art.staffNote"] = {
  lesson: (p = {}) => {
    const c = p.clef || "treble", b = BOTTOM[c];
    return `A **staff** has 5 lines and 4 spaces. The **${c} clef** at the start fixes which note each line stands for.\n\n` +
      `On the ${c} clef the lines from the bottom up are **${b.lines}**, and the spaces are **${b.spaces}**.` +
      (c === "treble" ? " The curl of the treble clef wraps around the G line, which is why it is also called the G clef." : " The two dots of the bass clef sit either side of the F line, so it is also called the F clef.") +
      `\n\nNotes go up the musical alphabet A B C D E F G one step at a time: line, space, line, space. After G comes A again.\n\n` +
      `Notes too high or low for the staff sit on short extra lines called **ledger lines**. Keep counting steps as if the staff carried on. Middle C is **C4**; the number tells you which octave.`;
  },
  gen(r, level, p = {}) {
    const clef = p.clef || "treble", mode = p.mode || "letter", b = BOTTOM[clef];
    const base = b.o * 7 + b.l;
    if (mode === "ledger") {
      const maxL = L(level, [1, 2, 2, 3, 4]);
      const lines = r.int(L(level, [1, 1, 1, 2, 2]), maxL), above = r.chance();
      const pos = above ? 8 + 2 * lines + (r.chance(0.4) ? 1 : 0) : -2 * lines - (r.chance(0.4) ? 1 : 0);
      const nat = fromStep(base + pos, 12 * (Math.floor((base + pos) / 7) + 1) + NAT[mod(base + pos, 7)]);
      const cnt = ledgerCount(pos);
      return {
        q: `How many **ledger lines** do you need to write **${dn(nat, true)}** on the ${clef} clef?`,
        a: { kind: "num", value: cnt },
        visual: staffVis(clef, []),
        hints: [`The bottom line of the ${clef} staff is ${b.name} and the top line is ${dn(fromStep(base + 8, 12 * (Math.floor((base + 8) / 7) + 1) + NAT[mod(base + 8, 7)]), true)}.`,
          `Count line, space, line... ${above ? "up from the top line" : "down from the bottom line"}. Each extra *line* you land on is one ledger line.`],
        steps: [`${dn(nat, true)} is ${Math.abs(above ? pos - 8 : pos)} step${Math.abs(above ? pos - 8 : pos) === 1 ? "" : "s"} ${above ? "above the top" : "below the bottom"} line.`,
          `Steps alternate space, line, space, line, so every second step needs a ledger line.`,
          `${cnt} ledger line${cnt === 1 ? "" : "s"}.`],
        data: { clef, pos, note: nm(nat), mode },
      };
    }
    const span = L(level, [[0, 8], [-1, 9], [-2, 10], [-4, 12], [-5, 13]]);
    const pos = r.int(span[0], span[1]);
    const step = base + pos, o = Math.floor(step / 7), l = mod(step, 7);
    const acc = level >= 5 && r.chance(0.5) ? r.pick([-1, 1]) : 0;
    const n = { l, a: acc, o };
    const bottomLetter = b.l;
    const seq = walk(bottomLetter, bottomLetter + pos);
    const hints = [`On the ${clef} clef the lines are ${b.lines} (bottom to top) and the spaces are ${b.spaces}.`,
      pos >= 0 && pos <= 8 ? `This note sits on a ${where(pos)} inside the staff.` : `This note is ${pos < 0 ? "below" : "above"} the staff, on ${ledgerCount(pos) ? `${ledgerCount(pos)} ledger line${ledgerCount(pos) > 1 ? "s" : ""}` : "no ledger line"}. Keep counting steps from the ${pos < 0 ? "bottom" : "top"} line.`];
    if (acc) hints.push(`Don't forget the ${acc > 0 ? "sharp" : "flat"} sign in front of the note.`);
    const steps = [`The bottom line is ${b.name}. Count ${pos >= 0 ? "up" : "down"} one letter per line or space: ${seq.join(", ")}.`];
    if (acc) steps.push(`The ${acc > 0 ? "sharp" : "flat"} ${acc > 0 ? "raises" : "lowers"} it a half step.`);
    if (mode === "octave") {
      steps.push(`Octave numbers change at every C, and middle C is C4. So the note is **${dn(n, true)}**.`);
      const wr = [{ ...n, o: n.o + 1 }, { ...n, o: n.o - 1 }, ...[1, -1, 2].map((d) => ({ l: mod(step + d, 7), a: acc, o: Math.floor((step + d) / 7) }))];
      return mc(r, {
        q: `Name this note with its letter **and octave number** (middle C = C4).`,
        correct: n, wrongs: wr, n: nCh(level), label: (x) => dn(x, true),
        visual: staffVis(clef, [nm(n)]), hints, steps, data: { clef, pos, acc, note: nm(n), mode },
      });
    }
    steps.push(`The note is **${dn(n)}**.`);
    const wr = [];
    for (const d of [1, -1, 2, -2, 3, 4]) wr.push({ l: mod(l + d, 7), a: acc, o });
    if (acc) wr.unshift({ l, a: 0, o }, { l, a: -acc, o });
    return mc(r, {
      q: `Name this note on the **${clef} clef**.`, correct: n, wrongs: wr, n: nCh(level), label: (x) => dn(x),
      visual: staffVis(clef, [nm(n)]), hints, steps, data: { clef, pos, acc, note: nm(n), mode },
    });
  },
};

/* ------------------------------------------------------------ rhythm */
const VAL = { w: [4, 1], h: [2, 1], q: [1, 1], e: [1, 2], s: [1, 4] };
const VNAME = { w: "whole", h: "half", q: "quarter", e: "eighth", s: "sixteenth" };
const beatsOf = (it) => { const [n, d] = VAL[it.v]; const k = it.dot === 2 ? [7, 4] : it.dot === 1 ? [3, 2] : [1, 1]; return frac(n * k[0], d * k[1]); };
const addF = (a, b) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
const subF = (a, b) => frac(a.n * b.d - b.n * a.d, a.d * b.d);
const cmpF = (a, b) => a.n * b.d - b.n * a.d;
const itName = (it) => (it.dot === 2 ? "double-dotted " : it.dot ? "dotted " : "") + VNAME[it.v] + (it.rest ? " rest" : " note");
const sumF = (items) => items.reduce((s, it) => addF(s, beatsOf(it)), frac(0));
const rhythmVis = (items, extra = {}) => ({ type: "arts-rhythm", items, ...extra });
const BEAT_LESSON = "Rhythm is written with note shapes that tell you **how long** each sound lasts. In 4/4 time a **quarter note** gets 1 beat.\n\n" +
  "A **half note** (hollow head with a stem) lasts 2 beats, a **whole note** (hollow head, no stem) lasts 4 beats. An **eighth note** has a flag and lasts half a beat; a **sixteenth note** has two flags and lasts a quarter of a beat.\n\n" +
  "Every note has a matching **rest**, a silence of the same length.\n\n" +
  "A **dot** after a note adds half of the note's own value: a dotted half note is 2 + 1 = 3 beats. A **tie** is a curved line joining two notes of the same pitch; you play one sound lasting both values added together.\n\n" +
  "Example: half note + quarter note + quarter rest = 2 + 1 + 1 = 4 beats.";

G["art.noteValue"] = {
  lesson: (p = {}) => (p.mode === "count"
    ? "Music has a steady **beat**, like a heartbeat or a clock ticking. Each simple note picture stands for **one clap** on the beat.\n\nPoint to each note and clap once: 1, 2, 3...\n\nA **rest** is a quiet beat. When you see a rest, stay silent: don't clap!"
    : BEAT_LESSON),
  gen(r, level, p = {}) {
    const mode = p.mode || "single", set = p.set || "basic";
    if (mode === "count") {
      const n = r.int(L(level, [2, 3, 3, 4, 5]), L(level, [4, 5, 6, 7, 8]));
      const items = Array.from({ length: n }, () => ({ v: "q" }));
      let rests = 0;
      if (level >= 3) { rests = r.int(1, Math.min(level - 2, n - 1)); for (const i of r.sample(items.map((_, i) => i), rests)) items[i] = { v: "q", rest: true }; }
      const claps = n - rests;
      return {
        q: `[[img:👏]] Clap once for each note. How many claps?${rests ? " (Rests are quiet!)" : ""}`,
        a: { kind: "num", value: claps }, visual: rhythmVis(items),
        hints: ["Point to each note and say a number for each one.", rests ? "The squiggly signs are rests. Skip them." : "Count every note once."],
        steps: [`There are ${n} beats${rests ? `, and ${rests} of them ${rests > 1 ? "are rests" : "is a rest"}` : ""}.`, `So you clap **${claps}** time${claps === 1 ? "" : "s"}.`],
        data: { items, claps, mode },
      };
    }
    const pool = { basic: ["w", "h", "q"], eighths: ["w", "h", "q", "e"], all: ["w", "h", "q", "e", "s"] }[set];
    const pickIt = (opts = {}) => {
      const v = r.pick(opts.pool || pool);
      return { v, rest: opts.rest ?? (p.rest ? true : (level >= 3 && p.mixRests !== false && r.chance(0.25))), dot: opts.dot || 0 };
    };
    let items, q;
    if (mode === "single") {
      const lvPool = pool.slice(0, Math.min(pool.length, L(level, [3, 3, 3, 4, 5])));
      const big = level >= 5 && !pool.includes("e") ? pool.concat(["e"]) : pool;
      items = [{ v: r.pick(level <= 2 ? lvPool : big), rest: !!p.rest, dot: 0 }];
      if (level >= 4 && p.rest !== true && r.chance(level >= 5 ? 1 : 0.4)) items[0].dot = 1;
      if (items[0].dot && items[0].v === "s") items[0].v = "e";
      q = `In 4/4 time, how many beats does a **${itName(items[0])}** last?`;
      if (p.rest && level >= 4) {
        items = Array.from({ length: level - 2 }, () => ({ v: r.pick(big), rest: true, dot: 0 }));
        q = `In 4/4 time, how many beats of silence do these ${items.length} rests make altogether?`;
      }
    } else if (mode === "sum") {
      const k = r.int(L(level, [2, 2, 3, 3, 4]), L(level, [2, 3, 3, 4, 5]));
      items = Array.from({ length: k }, () => pickIt({ rest: p.rest ? r.chance(0.5) : level >= 3 && r.chance(0.3) }));
      q = `In 4/4 time, how many beats do these ${k} notes and rests last **altogether**?`;
    } else if (mode === "dotted") {
      const dPool = level <= 2 ? ["w", "h", "q"] : level === 3 ? ["w", "h", "q"] : ["w", "h", "q", "e"];
      const main = { v: r.pick(dPool), dot: level >= 5 && r.chance(0.5) ? 2 : 1, rest: false };
      if (main.dot === 2 && main.v === "e") main.v = "q";
      items = [main];
      if (level >= 3) { const extra = r.int(1, level - 2); for (let i = 0; i < extra; i++) items.push(r.chance(0.5) ? { v: r.pick(dPool), dot: 1, rest: false } : pickIt({ pool: ["h", "q", "e"], rest: false })); }
      q = items.length === 1 ? `How many beats does a **${itName(main)}** last in 4/4 time?` : `In 4/4 time, how many beats do these notes last altogether?`;
    } else { // tie
      const tPool = level <= 2 ? ["w", "h", "q"] : ["h", "q", "e"];
      const k = level >= 3 ? r.int(2, 3) : 2;
      items = Array.from({ length: k }, (_, i) => ({ v: r.pick(tPool), dot: level >= 4 && r.chance(0.3) ? 1 : 0, rest: false, tie: i < k - 1 }));
      q = `These notes are **tied** together. How many beats does the sound last in 4/4 time?`;
    }
    const total = sumF(items);
    const parts = items.map((it) => `${itName(it)} = ${fracTex(beatsOf(it))}`);
    const steps = [];
    for (const it of items) if (it.dot) {
      const base = frac(VAL[it.v][0], VAL[it.v][1]);
      steps.push(it.dot === 2 ? `A double dot adds half the value and then half of that: ${fracTex(base)} + ${fracTex(frac(base.n, base.d * 2))} + ${fracTex(frac(base.n, base.d * 4))} = ${fracTex(beatsOf(it))}.`
        : `A dot adds half the note's value: ${fracTex(base)} + ${fracTex(frac(base.n, base.d * 2))} = ${fracTex(beatsOf(it))}.`);
    }
    steps.push(parts.join("; ") + ".");
    if (items.length > 1) steps.push(`Add them: ${items.map((it) => fracTex(beatsOf(it))).join(" + ")} = ${fracTex(total)} beat${cmpF(total, frac(1)) === 0 ? "" : "s"}.`);
    else steps.push(`So it lasts ${fracTex(total)} beat${cmpF(total, frac(1)) === 0 ? "" : "s"}.`);
    return {
      q, a: fracAns(total), visual: rhythmVis(items), unit: "beats",
      hints: ["A quarter note is 1 beat, a half note 2, a whole note 4, an eighth note half a beat and a sixteenth a quarter of a beat. Rests match their notes.",
        items.some((i) => i.dot) ? "A dot adds half of the note's own value." : items.some((i) => i.tie) ? "A tie joins the notes into one longer sound: add the values." : "Write the value under each note, then add."],
      steps, data: { items, total, mode },
    };
  },
};

const SIG_UNIT = { 2: "h", 4: "q", 8: "e", 16: "s" };
const unitBeats = (bottom) => frac(4, bottom); // in quarter-note beats
G["art.measure"] = {
  lesson: "A **time signature** is two stacked numbers at the start of the music. The **top** number tells how many beats are in each measure (bar). The **bottom** number tells which note counts as one beat: 4 = quarter note, 8 = eighth note, 2 = half note.\n\n" +
    "So 3/4 means 3 quarter-note beats in every measure, and 6/8 means 6 eighth-note beats.\n\n" +
    "To finish an incomplete measure: work out how much the measure holds, add up the notes already there, and subtract.\n\n" +
    "Example: in 4/4 a measure with a half note and a quarter note has 2 + 1 = 3 beats, so 1 beat is missing: a quarter note or a quarter rest would complete it.",
  gen(r, level, p = {}) {
    const mode = p.mode || "missingBeats";
    const sigs = p.sigs === "all"
      ? L(level, [[[4, 4], [3, 4]], [[2, 4], [3, 4], [6, 8]], [[3, 8], [6, 8], [2, 2]], [[6, 8], [9, 8], [2, 2], [3, 2]], [[12, 8], [9, 8], [5, 4], [7, 8], [3, 2]]])
      : L(level, [[[4, 4]], [[4, 4], [3, 4]], [[2, 4], [3, 4], [4, 4]], [[2, 4], [3, 4], [4, 4]], [[3, 4], [4, 4], [2, 2]]]);
    const [top, bottom] = r.pick(sigs);
    const cap = frac(top * 4, bottom);
    const unit = unitBeats(bottom);
    const smallest = bottom === 8 || level >= 3 ? "e" : "q";
    const vals = ["w", "h", "q", "e"].filter((v) => cmpF(beatsOf({ v }), beatsOf({ v: smallest })) >= 0);
    const dots = level >= 3;
    const candidates = [];
    for (const v of vals) { candidates.push({ v, dot: 0 }); if (dots && v !== "e" && v !== smallest) candidates.push({ v, dot: 1 }); }
    function fill(rem) {
      const out = [];
      for (let guard = 0; cmpF(rem, frac(0)) > 0 && guard < 40; guard++) {
        const fit = candidates.filter((c) => cmpF(beatsOf(c), rem) <= 0);
        const c = r.pick(fit.length ? fit : [{ v: smallest, dot: 0 }]);
        const it = { v: c.v, dot: c.dot, rest: level >= 2 && r.chance(0.2) };
        out.push(it); rem = subF(rem, beatsOf(it));
      }
      return out;
    }
    let missing, items, missNote = null;
    if (mode === "missingNote") {
      const fits = candidates.filter((c) => cmpF(beatsOf(c), cap) < 0 || (cmpF(beatsOf(c), cap) === 0 && false));
      missNote = r.pick(fits.length ? fits : [{ v: smallest, dot: 0 }]);
      missing = beatsOf(missNote);
      items = fill(subF(cap, missing));
      if (!items.length) items = [];
    } else {
      const maxUnits = Math.max(1, top - 1);
      const k = r.int(1, Math.min(maxUnits, L(level, [2, 2, 3, 4, 5])));
      missing = frac(unit.n * k, unit.d);
      items = fill(subF(cap, missing));
    }
    const pos = r.int(0, items.length);
    const shown = items.slice(); shown.splice(pos, 0, { v: "?" });
    const have = sumF(items);
    const unitName = VNAME[SIG_UNIT[bottom]];
    const inUnits = frac(missing.n * unit.d, missing.d * unit.n);
    const steps = [`${top}/${bottom} means ${top} ${unitName}-note beats per measure${bottom !== 4 ? ` (= ${fracTex(cap)} quarter-note beats)` : ""}.`,
      `The notes shown add up to ${items.map((it) => fracTex(beatsOf(it))).join(" + ") || "0"} = ${fracTex(have)} quarter-note beat${cmpF(have, frac(1)) === 0 ? "" : "s"}.`,
      `Missing: ${fracTex(cap)} − ${fracTex(have)} = ${fracTex(missing)} quarter-note beat${cmpF(missing, frac(1)) === 0 ? "" : "s"}${bottom !== 4 ? `, which is ${fracTex(inUnits)} ${unitName}-note beat${cmpF(inUnits, frac(1)) === 0 ? "" : "s"}` : ""}.`];
    const hints = [`The top number ${top} is the number of beats; the bottom number ${bottom} says a ${unitName} note gets one beat.`,
      `Add up the notes that are already in the measure, then see how much space is left.`];
    const visual = rhythmVis(shown, { time: [top, bottom], bar: true });
    const data = { top, bottom, items, missing, mode };
    if (mode === "missingNote") {
      steps.push(`One note that lasts that long is a **${itName(missNote)}**.`);
      const wr = [];
      for (const v of ["w", "h", "q", "e", "s"]) for (const dot of [0, 1]) if (!(dot && v === "s")) wr.push({ v, dot });
      const label = (c) => cap1(itName(c));
      const sameVal = (c) => cmpF(beatsOf(c), missing) === 0;
      return mc(r, { q: `Which **one** note completes this ${top}/${bottom} measure (where the ? is)?`, correct: missNote, wrongs: wr.filter((c) => !sameVal(c)), n: nCh(level), label, visual, hints, steps, data });
    }
    steps.push(`So **${fmtF(inUnits)}** ${unitName}-note beat${cmpF(inUnits, frac(1)) === 0 ? " is" : "s are"} missing.`);
    return { q: `This measure in **${top}/${bottom}** is not full. How many **${unitName}-note beats** are missing (where the ? is)?`, a: fracAns(inUnits), visual, hints, steps, data };
  },
};
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const fmtF = (f) => (f.d === 1 ? String(f.n) : `${f.n}/${f.d}`);

function meterClass(top, bottom) {
  if ([5, 7, 11].includes(top)) return "irregular (asymmetric)";
  const compound = [6, 9, 12].includes(top);
  const beats = compound ? top / 3 : top;
  return (compound ? "compound " : "simple ") + { 2: "duple", 3: "triple", 4: "quadruple" }[beats];
}
G["art.timeSig"] = {
  lesson: "In a time signature the **top number** counts beats in a measure and the **bottom number** names the beat note (2 = half, 4 = quarter, 8 = eighth, 16 = sixteenth).\n\n" +
    "To find how many of a note fit in one measure, compare sizes: in 3/4 there are 3 quarter notes, which is the same as 6 eighth notes or 12 sixteenth notes.\n\n" +
    "**Simple** metres split each beat into 2 (2/4, 3/4, 4/4). **Compound** metres group the pulses in threes, so each beat is a dotted note: 6/8 has 2 beats, 9/8 has 3, 12/8 has 4.\n\n" +
    "Counting the main beats gives **duple** (2), **triple** (3) or **quadruple** (4). Metres such as 5/4 and 7/8 mix groups of 2 and 3 and are called **irregular** or asymmetric.",
  gen(r, level, p = {}) {
    const mode = p.mode || "howMany";
    if (mode === "classify") {
      const sigs = L(level, [[[2, 4], [3, 4], [4, 4]], [[2, 4], [3, 4], [4, 4], [6, 8]], [[3, 8], [6, 8], [9, 8], [2, 2], [3, 4]], [[6, 8], [9, 8], [12, 8], [6, 4], [3, 2], [2, 2]], [[12, 8], [9, 8], [5, 4], [7, 8], [6, 4], [3, 2], [9, 16]]]);
      const [top, bottom] = r.pick(sigs);
      const ans = meterClass(top, bottom);
      const all = ["simple duple", "simple triple", "simple quadruple", "compound duple", "compound triple", "compound quadruple"];
      if (level >= 5) all.push("irregular (asymmetric)");
      const compound = [6, 9, 12].includes(top);
      return mc(r, {
        q: `How would you describe the metre **${top}/${bottom}**?`, correct: ans, wrongs: all, n: nCh(level),
        hints: ["If the top number is 6, 9 or 12, the pulses group in threes: that is compound metre. Otherwise (2, 3 or 4) it is simple.", "Compound: divide the top number by 3 to get the number of main beats."],
        steps: [ans.startsWith("irregular") ? `${top} beats split unevenly into groups of 2 and 3, so the metre is irregular.` : compound ? `${top} is 6, 9 or 12, so ${top}/${bottom} is compound: ${top} ÷ 3 = ${top / 3} main beats.` : `${top} is 2, 3 or 4, so ${top}/${bottom} is simple with ${top} beats.`, `Answer: **${ans}**.`],
        data: { top, bottom, mode },
      });
    }
    if (mode === "meaning") {
      const [top, bottom] = r.pick(L(level, [[[4, 4], [3, 4], [2, 4]], [[3, 4], [2, 4], [2, 2]], [[6, 8], [3, 8], [2, 2]], [[6, 8], [3, 2], [9, 8]], [[12, 8], [3, 16], [5, 4], [7, 8]]]));
      if (r.chance(0.5)) {
        return { q: `In the time signature **${top}/${bottom}**, how many beats (counted in ${VNAME[SIG_UNIT[bottom]]} notes) are in one measure?`, a: { kind: "num", value: top },
          hints: ["The top number counts the beats.", "The bottom number only names the note that gets one beat."], steps: [`The top number is ${top}, so there are **${top}** beats per measure.`], data: { top, bottom, mode, ask: "top" } };
      }
      const ans = `a ${VNAME[SIG_UNIT[bottom]]} note gets one beat`;
      const wr = Object.values(SIG_UNIT).map((v) => `a ${VNAME[v]} note gets one beat`).concat([`there are ${bottom} beats in a measure`]);
      return mc(r, { q: `What does the **bottom** number of **${top}/${bottom}** tell you?`, correct: ans, wrongs: wr, n: nCh(level),
        hints: ["Bottom numbers stand for note values: 2 = half, 4 = quarter, 8 = eighth, 16 = sixteenth.", "The top number is the one that counts beats."],
        steps: [`${bottom} stands for the ${VNAME[SIG_UNIT[bottom]]} note.`, `So **${ans}**.`], data: { top, bottom, mode, ask: "bottom" } });
    }
    // howMany
    const opts = L(level, [
      [[4, 4, "q"], [4, 4, "h"], [4, 4, "w"], [3, 4, "q"], [2, 4, "q"]],
      [[3, 4, "e"], [2, 4, "e"], [4, 4, "e"], [2, 2, "q"], [4, 4, "h"]],
      [[3, 4, "s"], [6, 8, "e"], [3, 8, "e"], [2, 2, "e"], [4, 4, "s"]],
      [[6, 8, "q."], [9, 8, "q."], [12, 8, "e"], [3, 2, "q"], [6, 8, "s"]],
      [[12, 8, "q."], [9, 8, "s"], [3, 2, "e"], [6, 4, "h."], [12, 8, "s"], [9, 16, "s"]],
    ]);
    const [top, bottom, vs] = r.pick(opts);
    const it = { v: vs[0], dot: vs.length > 1 ? 1 : 0 };
    const cap = frac(top * 4, bottom), each = beatsOf(it);
    const count = frac(cap.n * each.d, cap.d * each.n);
    return {
      q: `How many **${itName(it)}s** fill exactly one measure of **${top}/${bottom}**?`, a: { kind: "num", value: count.n },
      visual: rhythmVis([it], { time: [top, bottom] }),
      hints: [`First find the measure's length in quarter-note beats: ${top} × (one ${VNAME[SIG_UNIT[bottom]]} note).`, `Then divide by the length of one ${itName(it)}.`],
      steps: [`One measure of ${top}/${bottom} = ${top} ${VNAME[SIG_UNIT[bottom]]} notes = ${fracTex(cap)} quarter-note beats.`,
        `One ${itName(it)} = ${fracTex(each)} quarter-note beat${cmpF(each, frac(1)) === 0 ? "" : "s"}.`,
        `${fracTex(cap)} ÷ ${fracTex(each)} = **${count.n}**.`],
      data: { top, bottom, item: it, mode },
    };
  },
};

/* ------------------------------------------------------------ keyboard */
const PC_LABEL = ["C", "C♯ / D♭", "D", "D♯ / E♭", "E", "F", "F♯ / G♭", "G", "G♯ / A♭", "A", "A♯ / B♭", "B"];
const isBlack = (m) => [1, 3, 6, 8, 10].includes(mod(m, 12));
const kbVis = (start, octaves, marks, extra = {}) => ({ type: "arts-keyboard", start, octaves, marks, ...extra });
// Keyboard just wide enough (whole octaves from a C) to show every marked key.
function kbFor(marks, minOct = 1) {
  const ms = marks.map((k) => k.midi);
  const lo = Math.floor(Math.min(...ms) / 12), hi = Math.floor(Math.max(...ms) / 12);
  return kbVis("C" + (lo - 1), Math.max(minOct, hi - lo + 1), marks);
}
G["art.keyboard"] = {
  lesson: (p = {}) => (p.mode === "higher"
    ? "On a piano, the keys on the **left** play **low** sounds and the keys on the **right** play **high** sounds.\n\nThe further right you go, the higher the sound. Big animals like bears growl low; little birds sing high!"
    : "The piano keyboard repeats a pattern of white keys and black keys. The black keys come in **groups of 2 and 3**.\n\n" +
      "The white key just left of a group of 2 black keys is **C**. Going right, the white keys are C D E F G A B, then C again.\n\n" +
      "A **sharp** (♯) raises a note to the very next key on the right; a **flat** (♭) lowers it to the very next key on the left. So the black key between C and D is both C♯ and D♭.\n\n" +
      "Moving from one key to the very next key (black or white) is a **half step**. Two half steps make a **whole step**. E–F and B–C are half steps even though both keys are white, because there is no black key between them."),
  gen(r, level, p = {}) {
    const mode = p.mode || "name";
    if (mode === "higher") {
      const minGap = L(level, [12, 8, 5, 3, 1]), maxGap = L(level, [20, 14, 9, 6, 3]);
      const gap = r.int(minGap, maxGap);
      const lo = r.int(48, 72 - gap), hi = lo + gap;
      const aHigh = r.chance();
      const a = aHigh ? hi : lo, b = aHigh ? lo : hi;
      const vis = kbFor([{ midi: a, label: "A" }, { midi: b, label: "B" }], 2);
      return mc(r, {
        q: `[[img:🎹]] Which key makes the **higher** sound?`, correct: aHigh ? "key A" : "key B", wrongs: ["key A", "key B"], n: 2, visual: vis,
        hints: ["High sounds are on the right side of the piano.", "Find the key that is further to the right."],
        steps: [`Key ${aHigh ? "A" : "B"} is further to the right.`, `So **key ${aHigh ? "A" : "B"}** sounds higher.`], data: { a, b, mode },
      });
    }
    if (mode === "name") {
      const black = level >= 4 && r.chance(0.5);
      let m;
      for (let i = 0; i < 50; i++) { m = r.int(60, level <= 2 ? 71 : 83); if (isBlack(m) === black) break; }
      const pc = mod(m, 12);
      const vis = kbVis("C4", level <= 2 ? 1 : 2, [{ midi: m, label: "?" }]);
      const wr = [mod(pc + 1, 12), mod(pc - 1, 12), mod(pc + 2, 12), mod(pc - 2, 12), mod(pc + 3, 12), mod(pc + 4, 12)].filter((x) => level >= 4 || !isBlack(x));
      return mc(r, {
        q: `What is the name of the marked key?`, correct: pc, wrongs: wr, n: nCh(level), label: (x) => PC_LABEL[x], visual: vis,
        hints: ["Find a group of 2 black keys. The white key just to its left is C.", black ? "A black key takes its name from the white keys beside it: sharp of the left one, flat of the right one." : "From C, the white keys go C D E F G A B."],
        steps: [`Counting from the nearest C: ${PC_LABEL.slice(0, pc + 1).filter((_, i) => !isBlack(i) || i === pc).join(", ")}.`, `The key is **${PC_LABEL[pc]}**.`], data: { midi: m, mode },
      });
    }
    if (mode === "accidental") {
      const useBlack = r.chance(level <= 2 ? 0.8 : 0.6);
      // Target spelled note
      let tgt;
      for (let i = 0; i < 50; i++) {
        tgt = N(r.int(0, 6), level >= 5 && r.chance(0.3) ? r.pick([-1, 1]) : r.pick(useBlack ? [-1, 1] : [0]), 4);
        if (level < 5 && !isBlack(midi(tgt)) && tgt.a !== 0) continue; // E#, Cb only at level 5
        break;
      }
      const m = midi(tgt);
      const others = r.sample([-3, -2, -1, 1, 2, 3].map((d) => m + d), 3);
      const keys = r.shuffle([m, ...others]);
      const labels = ["A", "B", "C", "D"];
      const vis = kbFor(keys.map((k, i) => ({ midi: k, label: labels[i] })));
      const idx = keys.indexOf(m);
      return mc(r, {
        q: `Which marked key is **${dn(tgt)}**?`, correct: labels[idx], wrongs: labels.slice(0, keys.length), n: keys.length, visual: vis,
        hints: [`Start on the white key ${LET[tgt.l]}.`, tgt.a > 0 ? "A sharp moves one key to the right." : tgt.a < 0 ? "A flat moves one key to the left." : "No sharp or flat: it is the white key itself."],
        steps: [`Find ${LET[tgt.l]}, then move ${tgt.a > 0 ? "one key right" : tgt.a < 0 ? "one key left" : "nowhere"}.`, `That is key **${labels[idx]}**.`], data: { target: pcA(tgt), keys, mode },
      });
    }
    // step
    if (level <= 2 || r.chance(0.4)) {
      const gap = r.pick(level <= 1 ? [1, 2] : [1, 2, 3]);
      const a = r.int(60, 80), b = a + gap;
      const ans = gap === 1 ? "a half step" : gap === 2 ? "a whole step" : "neither";
      const vis = kbFor([{ midi: a, label: "1" }, { midi: b, label: "2" }]);
      return mc(r, {
        q: `Is the distance from key 1 to key 2 a half step, a whole step, or neither?`, correct: ans, wrongs: ["a half step", "a whole step", "neither"], n: 3, visual: vis,
        hints: ["Count every key you move, black or white.", "1 key = half step; 2 keys = whole step."],
        steps: [`Moving from key 1 to key 2 passes ${gap} key${gap > 1 ? "s" : ""} (counting black keys too).`, `So it is **${ans}**.`], data: { a, b, mode, ask: "identify" },
      });
    }
    const pc = r.int(0, 11), whole = r.chance(), dir = level >= 4 && r.chance() ? -1 : 1;
    const res = mod(pc + dir * (whole ? 2 : 1), 12);
    const wr = [mod(res + 1, 12), mod(res - 1, 12), mod(pc + dir * (whole ? 1 : 2), 12), mod(pc - dir * (whole ? 2 : 1), 12), pc];
    return mc(r, {
      q: `Which key is a **${whole ? "whole" : "half"} step ${dir > 0 ? "above" : "below"}** ${PC_LABEL[pc]}?`, correct: res, wrongs: wr, n: nCh(level), label: (x) => PC_LABEL[x],
      visual: kbVis("C4", 2, [{ midi: 60 + pc + (dir < 0 && pc < 2 ? 12 : 0), label: "start" }]),
      hints: [`Move ${dir > 0 ? "right" : "left"} on the keyboard.`, `A half step is the very next key; a whole step skips one key.`],
      steps: [`From ${PC_LABEL[pc]}, move ${whole ? 2 : 1} key${whole ? "s" : ""} to the ${dir > 0 ? "right" : "left"}.`, `You land on **${PC_LABEL[res]}**.`], data: { pc, whole, dir, mode, ask: "find" },
    });
  },
};

/* ------------------------------------------------------------ intervals */
function pickInterval(r, level, mode) {
  const nums = mode === "number" ? L(level, [[2, 3, 4, 5], [2, 3, 4, 5, 6, 7, 8], [2, 3, 4, 5, 6, 7, 8], [2, 3, 4, 5, 6, 7, 8], [3, 5, 6, 8, 9, 10, 11, 12]])
    : L(level, [[2, 3, 4, 5], [2, 3, 4, 5, 6, 7, 8], [2, 3, 4, 5, 6, 7, 8], [2, 3, 4, 5, 6, 7, 8], [2, 3, 4, 5, 6, 7, 8]]);
  const allowAD = level >= 4 && mode !== "number";
  const acc = level >= 3;
  for (let i = 0; i < 200; i++) {
    const num = r.pick(nums);
    let qs = isPerf(num) ? ["P"] : ["M", "m"];
    if (allowAD) qs = qs.concat(num === 1 || num === 8 ? ["A"] : ["A", "d"]);
    const q = r.pick(qs);
    const n1 = N(r.int(0, 6), acc && r.chance(0.5) ? r.pick([-1, 1]) : 0, 4);
    const semis = semisOf(num, q);
    const n2 = up(n1, num, semis);
    if (!okAcc(n2)) continue;
    if (!acc && n2.a !== 0) {
      // naturals only: retry with a natural result
      continue;
    }
    if (level <= 3 && (q === "A" || q === "d")) continue;
    return { n1, n2, num, q, semis };
  }
  return { n1: N(0), n2: N(4), num: 3, q: "M", semis: 4 };
}
function semitoneWalk(n1, n2) {
  const a = midi(n1), b = midi(n2), out = [];
  for (let m = a + 1; m <= b; m++) out.push(PC_LABEL[mod(m, 12)].split(" / ")[0]);
  return out;
}
G["art.interval"] = {
  lesson: (p = {}) => {
    const base = "An **interval** is the distance between two notes. It has a **number** and a **quality**.\n\n" +
      "The **number** counts letter names, including both ends: C up to E is C-D-E, three letters, so it is a **3rd**. Sharps and flats never change the number.\n\n" +
      "The **quality** comes from counting **half steps** (semitones). Unisons, 4ths, 5ths and octaves are **perfect** (0, 5, 7 and 12 half steps). 2nds, 3rds, 6ths and 7ths are **major** with 2, 4, 9 and 11 half steps, and **minor** with one half step fewer.\n\n" +
      "One half step bigger than major or perfect is **augmented**; one smaller than minor or perfect is **diminished**.\n\n" +
      "Example: E up to G. Letters E-F-G give a 3rd. Half steps E→F→F♯→G = 3, one fewer than a major 3rd, so it is a **minor 3rd**.";
    if (p.mode === "invert") return base + "\n\n**Inverting** an interval moves the lower note up an octave. The numbers always add to 9 (3rd ↔ 6th, 2nd ↔ 7th, 4th ↔ 5th) and the quality flips: major ↔ minor, augmented ↔ diminished, perfect stays perfect.";
    if (p.mode === "transpose") return base + "\n\n**Transposing** moves every note of a melody by the same interval. Move each letter up by the interval number, then fix the sharps or flats so the half-step count is right.";
    return base;
  },
  gen(r, level, p = {}) {
    const mode = p.mode || "number";
    if (mode === "invert") {
      const qs = level <= 2 ? [["M", 3], ["m", 3], ["M", 6], ["m", 6], ["P", 4], ["P", 5]] : [["M", 2], ["m", 2], ["M", 3], ["m", 3], ["P", 4], ["P", 5], ["M", 6], ["m", 6], ["M", 7], ["m", 7]].concat(level >= 4 ? [["A", 4], ["d", 5], ["A", 2], ["d", 7], ["A", 6], ["d", 3]] : []);
      const [q, num] = r.pick(qs);
      const inum = 9 - num, iq = { P: "P", M: "m", m: "M", A: "d", d: "A" }[q];
      const wr = [[q, inum], [iq, num], [q === "P" ? "P" : q, 8 - num + 1 === inum ? inum + 1 : inum - 1]];
      for (const qq of ["M", "m", "P", "A", "d"]) wr.push([qq, inum]);
      const valid = (x) => (isPerf(x[1]) ? ["P", "A", "d"] : ["M", "m", "A", "d"]).includes(x[0]) && x[1] >= 1 && x[1] <= 8;
      return mc(r, {
        q: `What do you get when you **invert** a **${ivName(num, q)}**?`, correct: [iq, inum], wrongs: wr.filter(valid), n: nCh(level), label: (x) => ivName(x[1], x[0]),
        hints: ["Inverted interval numbers add up to 9.", "Major ↔ minor, augmented ↔ diminished, perfect stays perfect."],
        steps: [`Number: 9 − ${num} = ${inum}.`, `Quality: ${QN[q]} becomes ${QN[iq]}.`, `Check with half steps: ${semisOf(num, q)} + ${semisOf(inum, iq)} = 12.`, `Answer: **${ivName(inum, iq)}**.`],
        data: { num, q, mode },
      });
    }
    if (mode === "transpose") {
      const ivs = L(level, [[[2, "M"], [5, "P"]], [[2, "M"], [4, "P"], [5, "P"]], [[3, "M"], [3, "m"], [4, "P"], [5, "P"]], [[2, "M"], [3, "m"], [6, "M"], [4, "P"]], [[2, "m"], [3, "M"], [6, "m"], [7, "M"], [4, "A"]]]);
      for (let tries = 0; tries < 100; tries++) {
        const [num, q] = r.pick(ivs);
        const { tonic } = pickKey(r, "major", L(level, [1, 2, 3, 3, 4]));
        const sc = spellScale(tonic, "major");
        const len = L(level, [3, 3, 4, 4, 4]);
        const mel = Array.from({ length: len }, () => r.pick(sc.slice(0, 7)));
        const semis = semisOf(num, q);
        const out = mel.map((n) => up(n, num, semis));
        if (!out.every((n) => okAcc(n))) continue;
        return {
          q: `Transpose this melody **up a ${ivName(num, q)}**: ${mel.map((n) => dn(n)).join(", ")}. Write the new notes in order, separated by commas.`,
          a: { kind: "list", items: out.map(noteItem), display: out.map((n) => dn(n)).join(", ") },
          visual: staffVis("treble", mel.map(nm)), keypad: "text",
          hints: [`Move each letter up ${num - 1} letter name${num > 2 ? "s" : ""}.`, `A ${ivName(num, q)} is ${semis} half steps: adjust each new note with a sharp or flat so the count is exactly ${semis}.`],
          steps: mel.map((n, i) => `${dn(n)} up a ${ivShort(num, q)} (${semis} half steps) = ${dn(out[i])}`).concat([`Answer: **${out.map((n) => dn(n)).join(", ")}**.`]),
          data: { melody: mel.map(nm), num, q, result: out.map(nm), mode },
        };
      }
    }
    const { n1, n2, num, q, semis } = pickInterval(r, level, mode);
    const vis = staffVis("treble", [nm(n1), nm(n2)]);
    const letters = walk(dstep(n1), dstep(n2));
    const numStep = `Count letters from ${dn(n1)} to ${dn(n2)}: ${letters.join("-")} = ${letters.length} letters, so it is a ${numName(num)}.`;
    const walkS = semitoneWalk(n1, n2);
    const semiStep = `Count half steps: ${walkS.length <= 13 ? `${dn(n1)} → ${walkS.join(" → ")}` : `${midi(n2) - midi(n1)} keys`} = ${semis} half step${semis === 1 ? "" : "s"}.`;
    const data = { n1: nm(n1), n2: nm(n2), num, q, semis, mode };
    if (mode === "number") {
      return { q: `What is the **number** of this interval (${dn(n1, true)} up to ${dn(n2, true)})? Answer 2 for a 2nd, 3 for a 3rd, and so on.`, a: { kind: "num", value: num }, visual: vis,
        hints: ["Count the letter names from the lower note to the higher note, including both.", "Sharps and flats do not change the number."], steps: [numStep, `Answer: **${num}**.`], data };
    }
    if (mode === "semitones") {
      return { q: `How many **half steps** (semitones) are there from **${dn(n1, true)}** up to **${dn(n2, true)}**?`, a: { kind: "num", value: semis }, visual: kbFor([{ midi: midi(n1), label: "1" }, { midi: midi(n2), label: "2" }]),
        hints: ["Count every key you move on the piano, black and white.", "E–F and B–C are half steps with no black key between."], steps: [semiStep, `Answer: **${semis}**.`], data };
    }
    if (mode === "quality") {
      const wr = [];
      const qsAll = isPerf(num) ? ["P", "A", "d"] : ["M", "m", "A", "d"];
      for (const qq of qsAll) wr.push([qq, num]);
      for (const nn of [num - 1, num + 1]) if (nn >= 2 && nn <= 8) for (const qq of (isPerf(nn) ? ["P"] : ["M", "m"])) wr.push([qq, nn]);
      const pool = level <= 3 ? wr.filter((x) => x[0] !== "A" && x[0] !== "d") : wr;
      const ref = isPerf(num) ? `A perfect ${numName(num)} has ${semisOf(num, "P")} half steps` : `A major ${numName(num)} has ${semisOf(num, "M")} half steps`;
      return mc(r, {
        q: `Name this interval: **${dn(n1, true)}** up to **${dn(n2, true)}**.`, correct: [q, num], wrongs: pool, n: nCh(level), label: (x) => ivName(x[1], x[0]), visual: vis,
        hints: ["First find the number by counting letter names.", "Then count half steps and compare with the major or perfect size."],
        steps: [numStep, semiStep, `${ref}; ${semis} means it is **${QN[q]}**.`, `Answer: **${ivName(num, q)}**.`], data,
      });
    }
    // build
    const enh = fromStep(dstep(n2) + (r.chance() ? 1 : -1), midi(n2));
    const wr = [{ ...n2, a: n2.a + 1 }, { ...n2, a: n2.a - 1 }, enh, fromStep(dstep(n2) + 1, midi(n2) + 1), fromStep(dstep(n2) - 1, midi(n2) - 2)].filter((x) => okAcc(x, 1));
    return mc(r, {
      q: `Which note is a **${ivName(num, q)}** above **${dn(n1, true)}**?`, correct: n2, wrongs: wr, n: nCh(level), label: (x) => dn(x, true),
      visual: staffVis("treble", [nm(n1)]),
      hints: [`Count up ${num} letter names (including ${LET[n1.l]}) to find the letter.`, `A ${ivName(num, q)} is ${semis} half steps. Add a sharp or flat if needed.`],
      steps: [`Letters: ${letters.join("-")}, so the new letter is ${LET[n2.l]}.`, `${ivName(num, q)} = ${semis} half steps above ${dn(n1)}: that is ${dn(n2, true)}.`, `Answer: **${dn(n2, true)}**.`], data,
    });
  },
};

/* ------------------------------------------------------------ scales */
const DEG_NAMES = ["tonic", "supertonic", "mediant", "subdominant", "dominant", "submediant", "leading note"];
G["art.scale"] = {
  lesson: (p = {}) => {
    if (p.mode === "modeId" || p.type === "modes") return "The seven **church modes** use the notes of a major scale but start on a different degree. Each has its own pattern of whole (W) and half (H) steps:\n\n" +
      "Ionian W W H W W W H (the major scale); Dorian W H W W W H W; Phrygian H W W W H W W; Lydian W W W H W W H; Mixolydian W W H W W H W; Aeolian W H W W H W W (natural minor); Locrian H W W H W W W.\n\n" +
      "A quick way to recognise them: compare with major or natural minor. Lydian is major with a raised 4th; Mixolydian is major with a lowered 7th; Dorian is minor with a raised 6th; Phrygian is minor with a lowered 2nd; Locrian is minor with lowered 2nd and 5th.\n\n" +
      "Example: D Dorian = D E F G A B C D — all white keys, starting on D.";
    return "A **scale** is a ladder of notes using every letter name exactly once, from the starting note (the **tonic**) up to the same letter an octave higher.\n\n" +
      "The **major scale** follows the step pattern **W W H W W W H** (W = whole step, H = half step). The **natural minor** scale follows **W H W W H W W**. The **harmonic minor** raises the 7th note, and the ascending **melodic minor** raises the 6th and 7th.\n\n" +
      "To spell a scale: write the letters in order from the tonic, then add sharps or flats so each step matches the pattern. A scale never uses both sharps and flats, and never skips or repeats a letter.\n\n" +
      "Example: D major. Letters D E F G A B C D. D→E is W, E→F must be W so F becomes F♯, F♯→G is H, ... C must be C♯ so C♯→D is H. Result: D E F♯ G A B C♯ D.\n\n" +
      "Scale degrees have names: tonic (1), supertonic (2), mediant (3), subdominant (4), dominant (5), submediant (6) and leading note (7), which is also called the leading tone.";
  },
  gen(r, level, p = {}) {
    const mode = p.mode || "spell";
    if (mode === "pattern") {
      const type = level >= 4 && r.chance(0.5) ? "minor" : "major";
      const pat = MODES[type].pat.concat([12]);
      if (level >= 4 && r.chance(0.5)) {
        const deg = r.int(0, 6);
        return mc(r, { q: `What is the name of scale degree **${deg + 1}**?`, correct: DEG_NAMES[deg], wrongs: DEG_NAMES, n: nCh(level),
          hints: ["Degree 1 is the tonic and degree 5 is the dominant.", "Degree 4 is the sub-dominant (one below the dominant) and degree 6 the sub-mediant."],
          steps: [`Degree ${deg + 1} is the **${DEG_NAMES[deg]}**.`], data: { deg, mode, ask: "degname" } });
      }
      const k = r.int(0, 6);
      const size = pat[k + 1] - pat[k];
      const ans = size === 1 ? "half step" : size === 2 ? "whole step" : "step and a half";
      const wrongs = ["half step", "whole step"].concat(type !== "major" ? ["step and a half"] : []);
      return mc(r, { q: `In a **${MODES[type].name}** scale, is the step from degree ${k + 1} to degree ${k + 2} a whole step or a half step?`, correct: ans, wrongs, n: wrongs.length,
        hints: [`The ${MODES[type].name} pattern is ${type === "major" ? "W W H W W W H" : "W H W W H W W"}.`, `Step ${k + 1} of the pattern is the one from degree ${k + 1} to degree ${k + 2}.`],
        steps: [`Pattern: ${type === "major" ? "W W H W W W H" : "W H W W H W W"}.`, `Step number ${k + 1} is ${size === 1 ? "H" : "W"}: a **${ans}**.`], data: { type, k, mode, ask: "step" } });
    }
    if (mode === "modeId") {
      const modeN = r.pick(level <= 2 ? ["ionian", "dorian", "aeolian", "mixolydian"] : CHURCH);
      const { tonic } = pickKey(r, modeN, L(level, [0, 1, 2, 3, 4]));
      const sc = spellScale(tonic, modeN);
      return mc(r, {
        q: `Which mode is this scale? **${sc.map((n) => dn(n)).join(" ")}**`, correct: modeN, wrongs: CHURCH, n: nCh(level) + 1, label: (x) => MODES[x].name, visual: staffVis("treble", sc.map(nm)),
        hints: ["Work out the whole and half steps between neighbouring notes.", "Compare with major (W W H W W W H) and natural minor (W H W W H W W): which single note differs?"],
        steps: [`Steps: ${sc.slice(1).map((n, i) => (midi(n) - midi(sc[i]) === 1 ? "H" : "W")).join(" ")}.`, `That pattern is **${MODES[modeN].name}**.`],
        data: { tonic: nm(tonic), type: modeN, notes: sc.map(nm), mode },
      });
    }
    // spell
    let type = p.type || "major";
    if (type === "modes") type = r.pick(level <= 2 ? ["dorian", "mixolydian"] : CHURCH.filter((x) => x !== "ionian" && x !== "aeolian"));
    const maxAcc = p.keys === "easy" ? L(level, [1, 2, 2, 3, 4]) : L(level, [2, 3, 4, 5, 7]);
    const { tonic, k } = pickKey(r, type, maxAcc);
    const sc = spellScale(tonic, type);
    const patTxt = MODES[type].pat.concat([12]).slice(1).map((s, i) => (s - MODES[type].pat[i] === 1 ? "H" : s - MODES[type].pat[i] === 2 ? "W" : "W+H")).join(" ");
    const steps = [`Write the letters from ${LET[tonic.l]}: ${sc.map((n) => LET[n.l]).join(" ")}.`, `Apply the ${MODES[type].name} pattern ${patTxt}, adding sharps or flats so each step is the right size.`,
      `Result: **${sc.map((n) => dn(n)).join(" ")}**.`];
    const hints = [`The ${MODES[type].name} pattern is ${patTxt}.`, `Use each letter once, starting and ending on ${LET[tonic.l]}. ${type === "major" || type === "minor" ? `This key has ${sigText(k)}.` : ""}`];
    const label = `${dn(tonic)} ${MODES[type].name}`;
    const data = { tonic: nm(tonic), type, notes: sc.map(nm), mode };
    if (level <= 2 && p.full !== true) {
      const deg = r.int(1, 6);
      const ans = sc[deg];
      const wr = [{ ...ans, a: ans.a + 1 }, { ...ans, a: ans.a - 1 }, { ...sc[deg - 1] }, { ...sc[deg + 1] }].filter((x) => okAcc(x));
      return mc(r, { q: `What is the **${ORDN(deg + 1)} note** of the **${label}** scale?`, correct: ans, wrongs: wr, n: nCh(level), label: (x) => dn(x),
        hints, steps: steps.concat([`Note ${deg + 1} is **${dn(ans)}**.`]), data: { ...data, deg } });
    }
    return {
      q: `Spell the **${label}** scale going up, from ${dn(tonic)} to ${dn(tonic)} (8 notes, separated by commas).`,
      a: { kind: "list", items: sc.map(noteItem), display: sc.map((n) => dn(n)).join(", ") }, keypad: "text",
      hints, steps, data,
    };
  },
};

/* ------------------------------------------------------------ key signatures */
G["art.keySig"] = {
  lesson: "A **key signature** is the group of sharps or flats written at the start of every staff. It tells you which notes are always sharp or flat in that key.\n\n" +
    "Sharps are always added in the order **F C G D A E B**; flats in the reverse order **B E A D G C F**.\n\n" +
    "To name a **major** key: with sharps, go up a half step from the last sharp (one sharp, F♯ → G major). With flats, the second-to-last flat names the key (B♭ E♭ A♭ → E♭ major); one flat is F major.\n\n" +
    "Each major key shares its signature with a **relative minor** whose tonic is 3 half steps lower (a minor 3rd down): C major and A minor both have no sharps or flats.\n\n" +
    "The **circle of fifths** arranges keys so each step clockwise goes up a perfect 5th and adds one sharp (C → G → D → A ...). Going anticlockwise goes up a perfect 4th and adds one flat (C → F → B♭ → E♭ ...).",
  gen(r, level, p = {}) {
    const mode = p.mode || "name";
    const maxAcc = L(level, [1, 2, 4, 6, 7]);
    const minor = p.type === "minor" || (p.type === "mixed" && r.chance());
    const type = minor ? "minor" : "major";
    const keyLab = (f) => keyName(fromFifths(f), minor);
    if (mode === "name") {
      const { k, tonic } = pickKey(r, type, maxAcc);
      const clef = level >= 3 && r.chance(0.4) ? "bass" : "treble";
      const f0 = k + MODES[type].off;
      const wr = [f0 + 1, f0 - 1, f0 + 2, f0 - 2, -f0, f0 + 7, f0 - 7].filter((f) => Math.abs(f - MODES[type].off) <= 7);
      const last = sigNotes(k).slice(-1)[0];
      const steps = [`The key signature has ${sigText(k)}${k ? ": " + sigNotes(k).join(" ") : ""}.`,
        k > 0 ? `Up a half step from the last sharp (${last}) is ${dn(fromFifths(k))}: ${dn(fromFifths(k))} major.` : k < -1 ? `The second-to-last flat is ${sigNotes(k).slice(-2)[0]}: ${dn(fromFifths(k))} major.` : k === -1 ? "One flat is F major." : "No sharps or flats is C major."];
      if (minor) steps.push(`The relative minor is a minor 3rd lower: **${keyName(tonic, true)}**.`);
      else steps.push(`Answer: **${keyName(tonic, false)}**.`);
      return mc(r, { q: `Which **${type}** key has this key signature?`, correct: f0, wrongs: wr, n: nCh(level), label: keyLab, visual: staffVis(clef, [], { keySig: k }),
        hints: ["With sharps: the major key is a half step above the last sharp. With flats: the second-to-last flat names the major key (1 flat = F major).", minor ? "For the minor key, go down 3 half steps from the major key's tonic." : "Count the sharps or flats carefully."],
        steps, data: { k, type, clef, mode } });
    }
    if (mode === "count") {
      const { k, tonic } = pickKey(r, type, maxAcc);
      const wr = [k + 1, k - 1, -k, k + 2, k - 2].filter((x) => Math.abs(x) <= 7);
      return mc(r, { q: `How many sharps or flats are in the key signature of **${keyName(tonic, minor)}**?`, correct: k, wrongs: wr, n: nCh(level), label: (x) => cap(sigText(x)),
        hints: [minor ? `First find the relative major: up 3 half steps from ${dn(tonic)}.` : "Go round the circle of fifths: G D A E B F♯ C♯ add one sharp each; F B♭ E♭ A♭ D♭ G♭ C♭ add one flat each.", "Or spell the scale and count the sharps or flats."],
        steps: [minor ? `The relative major of ${keyName(tonic, true)} is ${keyName(fromFifths(k), false)}.` : `${keyName(tonic, false)} is ${Math.abs(k)} step${Math.abs(k) === 1 ? "" : "s"} ${k >= 0 ? "clockwise" : "anticlockwise"} from C on the circle of fifths.`,
          `Scale: ${spellScale(tonic, type).slice(0, 7).map((n) => dn(n)).join(" ")}.`, `Answer: **${sigText(k)}**.`], data: { k, type, tonic: nm(tonic), mode } });
    }
    if (mode === "fifths") {
      const { k } = pickKey(r, "major", Math.min(5, maxAcc));
      const s = level <= 1 ? 1 : level === 2 ? r.pick([1, -1]) : r.pick([1, -1, 2, -2, level >= 5 ? 3 : 2]);
      const f = k + s;
      if (Math.abs(f) > 7) return G["art.keySig"].gen(r, Math.max(1, level - 1), p);
      const start = fromFifths(k), end = fromFifths(f);
      const wr = [f + 1, f - 1, k - s, f + 2, -f].filter((x) => Math.abs(x) <= 7 && x !== f);
      return mc(r, { q: `On the circle of fifths, which major key is **${Math.abs(s)} step${Math.abs(s) > 1 ? "s" : ""} ${s > 0 ? "clockwise" : "anticlockwise"}** from ${dn(start)} major?`, correct: f, wrongs: wr, n: nCh(level), label: (x) => keyName(fromFifths(x), false),
        hints: ["Clockwise = up a perfect 5th (7 half steps, 5 letter names). Anticlockwise = up a perfect 4th (= down a 5th).", "Each clockwise step adds a sharp (or removes a flat)."],
        steps: [`Start: ${dn(start)} major (${sigText(k)}).`, `${Math.abs(s)} step${Math.abs(s) > 1 ? "s" : ""} ${s > 0 ? "up a 5th" : "down a 5th"} each: ${Array.from({ length: Math.abs(s) + 1 }, (_, i) => dn(fromFifths(k + Math.sign(s) * i))).join(" → ")}.`, `Answer: **${dn(end)} major** (${sigText(f)}).`],
        data: { k, s, mode } });
    }
    if (mode === "relative") {
      const toMinor = r.chance();
      const { k } = pickKey(r, "major", maxAcc);
      const maj = fromFifths(k), min = fromFifths(k + 3);
      const correct = toMinor ? keyName(min, true) : keyName(maj, false);
      const other = toMinor ? maj : min;
      const wr = toMinor ? [keyName(maj, true), keyName(fromFifths(k + 4), true), keyName(fromFifths(k + 2), true), keyName(down(maj, 3, 4), true)]
        : [keyName(min, false), keyName(fromFifths(k - 1), false), keyName(fromFifths(k + 1), false), keyName(up(min, 3, 4), false)];
      return mc(r, { q: `What is the **relative ${toMinor ? "minor" : "major"}** of **${keyName(other, !toMinor)}**?`, correct, wrongs: wr, n: nCh(level),
        hints: ["Relative keys share the same key signature.", toMinor ? "The relative minor starts on the 6th note of the major scale (3 half steps below the tonic)." : "The relative major starts on the 3rd note of the minor scale (3 half steps above the tonic)."],
        steps: [toMinor ? `Go down a minor 3rd from ${dn(maj)}: ${dn(maj)} → ${dn(min)} (3 half steps, 3 letter names).` : `Go up a minor 3rd from ${dn(min)}: ${dn(min)} → ${dn(maj)} (3 half steps, 3 letter names).`, `Both have ${sigText(k)}.`, `Answer: **${correct}**.`],
        data: { k, toMinor, mode } });
    }
    // order of sharps / flats
    const sharps = r.chance(), i = r.int(0, L(level, [2, 3, 4, 6, 6]));
    const seq = sharps ? SHARPS : FLATS, sym = sharps ? "♯" : "♭";
    const ans = seq[i] + sym;
    return mc(r, { q: `In the order of ${sharps ? "sharps" : "flats"}, which ${sharps ? "sharp" : "flat"} comes **${ORDN(i + 1)}**?`, correct: ans, wrongs: seq.split("").map((c) => c + sym), n: nCh(level),
      hints: [sharps ? "The order of sharps goes up in 5ths starting on F." : "The order of flats goes up in 4ths starting on B; it is the order of sharps backwards.", sharps ? "A saying helps: Father Charles Goes Down And Ends Battle." : "B E A D, then G C F."],
      steps: [`Order: ${seq.split("").map((c) => c + sym).join(" ")}.`, `Number ${i + 1} is **${ans}**.`], data: { sharps, i, mode } });
  },
};

/* ------------------------------------------------------------ chords */
function pickRoot(r, level, spec) {
  for (let t = 0; t < 100; t++) {
    const root = N(r.int(0, 6), level >= 3 && r.chance(0.5) ? r.pick([-1, 1]) : 0, 4);
    const ch = chordOf(root, spec);
    if (ch.every((n) => okAcc(n))) return { root, ch };
  }
  const root = N(0); return { root, ch: chordOf(root, spec) };
}
G["art.triad"] = {
  lesson: (p = {}) => {
    let s = "A **triad** is a three-note chord built from stacked 3rds: a **root**, a **3rd** above it and a **5th** above it. On the staff the notes sit all on lines or all on spaces, like a snowman.\n\n" +
      "The quality depends on the sizes of the 3rds:\n" +
      "**major** = major 3rd + minor 3rd (root to 5th = perfect 5th), e.g. C E G\n" +
      "**minor** = minor 3rd + major 3rd, e.g. A C E\n" +
      "**diminished** = minor 3rd + minor 3rd (diminished 5th), e.g. B D F\n" +
      "**augmented** = major 3rd + major 3rd (augmented 5th), e.g. C E G♯\n\n" +
      "Count half steps from the root: major 4 + 7, minor 3 + 7, diminished 3 + 6, augmented 4 + 8.";
    if (p.mode === "seventh") s += "\n\n**Seventh chords** add a 7th above the root. Major 7th = major triad + major 7th; dominant 7th = major triad + minor 7th; minor 7th = minor triad + minor 7th; half-diminished = diminished triad + minor 7th; diminished 7th = diminished triad + diminished 7th.";
    if (p.mode === "inversion") s += "\n\nA chord is in **root position** when the root is the lowest note, **first inversion** when the 3rd is lowest, **second inversion** when the 5th is lowest (and **third inversion** when the 7th of a seventh chord is lowest). To find the root, rearrange the notes into stacked 3rds.";
    return s;
  },
  gen(r, level, p = {}) {
    const mode = p.mode || "build";
    if (mode === "seventh") {
      const names = Object.keys(SEVENTHS);
      const pool = level <= 2 ? ["major 7th", "dominant 7th", "minor 7th"] : names;
      const qn = r.pick(pool);
      const { ch } = pickRoot(r, level, SEVENTHS[qn]);
      const st = ch.slice(1).map((n) => midi(n) - midi(ch[0]));
      return mc(r, { q: `What kind of seventh chord is **${chordLabel(ch)}** (root ${dn(ch[0])})?`, correct: qn, wrongs: names, n: nCh(level), visual: staffVis("treble", [ch.map(nm)]),
        hints: ["First name the triad made by the bottom three notes.", "Then measure the 7th from the root: 11 half steps = major 7th, 10 = minor 7th, 9 = diminished 7th."],
        steps: [`Half steps above the root: ${st.join(", ")}.`, `Triad: ${triadQuality(ch.slice(0, 3))}; 7th: ${st[2] === 11 ? "major" : st[2] === 10 ? "minor" : "diminished"}.`, `So it is a **${qn}** chord.`],
        data: { notes: ch.map(nm), quality: qn, mode } });
    }
    const qs = level <= 2 ? ["major", "minor"] : level === 3 ? ["major", "minor", "diminished"] : ["major", "minor", "diminished", "augmented"];
    const qual = r.pick(qs);
    const { root, ch } = pickRoot(r, level, TRIADS[qual]);
    const st = [midi(ch[1]) - midi(ch[0]), midi(ch[2]) - midi(ch[0])];
    const data = { root: nm(root), quality: qual, notes: ch.map(nm), mode };
    if (mode === "identify") {
      return mc(r, { q: `What is the quality of this triad: **${chordLabel(ch)}**?`, correct: qual, wrongs: ["major", "minor", "diminished", "augmented"], n: Math.max(qs.length, level <= 2 ? 3 : 4), visual: staffVis("treble", [ch.map(nm)]),
        hints: ["Count half steps from the root to the 3rd and from the root to the 5th.", "Major 4 + 7, minor 3 + 7, diminished 3 + 6, augmented 4 + 8."],
        steps: [`${dn(ch[0])} → ${dn(ch[1])} = ${st[0]} half steps; ${dn(ch[0])} → ${dn(ch[2])} = ${st[1]} half steps.`, `${st[0]} + ${st[1]} means **${qual}**.`], data });
    }
    if (mode === "inversion") {
      const seventh = level >= 5 && r.chance(0.5);
      const full = seventh ? pickRoot(r, level, SEVENTHS["dominant 7th"]).ch : ch;
      const inv = r.int(0, full.length - 1);
      const voiced = full.slice(inv).concat(full.slice(0, inv).map((n) => ({ ...n, o: n.o + 1 })));
      const names = ["root position", "first inversion", "second inversion", "third inversion"].slice(0, full.length);
      return mc(r, { q: `This ${seventh ? "seventh chord" : "triad"} is written from the bottom up as **${chordLabel(voiced)}**. Which position is it in?`, correct: names[inv], wrongs: names, n: names.length, visual: staffVis("treble", [voiced.map(nm)]),
        hints: ["Rearrange the notes so they stack in 3rds; the bottom note of that stack is the root.", "Then see which chord member is lowest in the given order: root, 3rd, 5th or 7th."],
        steps: [`Stacked in 3rds: ${chordLabel(full)}, so the root is ${dn(full[0])}.`, `The lowest note given is ${dn(voiced[0])}, the chord's ${["root", "3rd", "5th", "7th"][inv]}.`, `So it is in **${names[inv]}**.`],
        data: { notes: voiced.map(nm), root: nm(full[0]), inv, mode } });
    }
    // build
    const wr = Object.keys(TRIADS).filter((q) => q !== qual).map((q) => chordOf(root, TRIADS[q])).filter((c) => c.every((n) => okAcc(n, 2)));
    wr.push([ch[0], { ...ch[1], a: ch[1].a + (qual === "minor" ? 1 : -1) }, { ...ch[2], a: ch[2].a + 1 }]);
    return mc(r, { q: `Which notes make a **${dn(root)} ${qual}** triad?`, correct: ch, wrongs: wr, n: nCh(level), label: chordLabel,
      hints: [`Stack two 3rds on ${dn(root)}: skip a letter each time (${LET[root.l]}, ${LET[ch[1].l]}, ${LET[ch[2].l]}).`, `${cap(qual)}: ${{ major: "4 then 3", minor: "3 then 4", diminished: "3 then 3", augmented: "4 then 4" }[qual]} half steps.`],
      steps: [`Letters: ${LET[root.l]}–${LET[ch[1].l]}–${LET[ch[2].l]}.`, `${dn(ch[0])} to ${dn(ch[1])} = ${st[0]} half steps; ${dn(ch[1])} to ${dn(ch[2])} = ${st[1] - st[0]} half steps.`, `Answer: **${chordLabel(ch)}**.`], data });
  },
};

G["art.roman"] = {
  lesson: (p = {}) => "In a key, a triad can be built on every note of the scale. **Roman numerals** label them by scale degree: upper case for major chords, lower case for minor, lower case with ° for diminished.\n\n" +
    "In every major key the pattern is **I ii iii IV V vi vii°**. In minor keys (using the raised 7th for the dominant chords) it is **i ii° III iv V VI vii°**.\n\n" +
    "Example in G major (G A B C D E F♯): I = G B D, ii = A C E, IV = C E G, V = D F♯ A, vii° = F♯ A C.\n\n" +
    (p.mode === "secondary" ? "A **secondary dominant** is the V (or V7) chord *of* another chord in the key. V/V (\"five of five\") is the major chord a perfect 5th above the V chord's root. In C major, V is G, so V/V is D F♯ A. These chords borrow notes from outside the key to point strongly at their target." : "To find a numeral: work out which scale degree the root is, then the chord's quality."),
  gen(r, level, p = {}) {
    const mode = p.mode || "numeral";
    const minor = p.minor ?? (level >= 4 && r.chance(0.5));
    const { tonic } = pickKey(r, minor ? "minor" : "major", L(level, [1, 2, 3, 4, 5]));
    const kName = keyName(tonic, minor);
    if (mode === "secondary") {
      const targets = minor ? [3, 4, 5] : [1, 2, 3, 4, 5];
      for (let t = 0; t < 50; t++) {
        const deg = r.pick(targets), seventh = level >= 3 && r.chance(0.5);
        const tgt = diatonic(tonic, minor, deg).notes[0];
        const root = up(tgt, 5, 7);
        const ch = chordOf(root, seventh ? SEVENTHS["dominant 7th"] : TRIADS.major);
        if (!ch.every((n) => okAcc(n))) continue;
        const sym = `V${seventh ? "7" : ""}/${numeral(deg, diatonic(tonic, minor, deg).q)}`;
        const wr = [chordOf(tgt, seventh ? SEVENTHS["dominant 7th"] : TRIADS.major), chordOf(root, seventh ? SEVENTHS["minor 7th"] : TRIADS.minor), chordOf(up(tgt, 4, 5), seventh ? SEVENTHS["dominant 7th"] : TRIADS.major), chordOf(down(tgt, 2, 2), seventh ? SEVENTHS["dominant 7th"] : TRIADS.major)].filter((c) => c.every((n) => okAcc(n, 2)));
        return mc(r, { q: `In **${kName}**, which chord is **${sym}**?`, correct: ch, wrongs: wr, n: nCh(level), label: chordLabel,
          hints: [`First find the target chord's root: degree ${deg + 1} of ${kName} is ${dn(tgt)}.`, `Go up a perfect 5th from ${dn(tgt)} and build a major ${seventh ? "triad plus a minor 7th (dominant 7th)" : "triad"} there.`],
          steps: [`Degree ${deg + 1} of ${kName} is ${dn(tgt)}.`, `A perfect 5th above ${dn(tgt)} is ${dn(root)}.`, `${dn(root)} ${seventh ? "dominant 7th" : "major"}: **${chordLabel(ch)}**.`],
          data: { tonic: nm(tonic), minor, deg, seventh, notes: ch.map(nm), mode } });
      }
    }
    const pool = level <= 1 ? [0, 3, 4] : level === 2 ? [0, 1, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6];
    const deg = r.pick(pool);
    const { notes, q } = diatonic(tonic, minor, deg);
    const num = numeral(deg, q);
    const all = [0, 1, 2, 3, 4, 5, 6].map((d) => numeral(d, diatonic(tonic, minor, d).q));
    const sc = spellScale(tonic, minor ? "minor" : "major").slice(0, 7);
    const data = { tonic: nm(tonic), minor, deg, notes: notes.map(nm), mode };
    if (mode === "chord") {
      const wr = [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== deg).map((d) => diatonic(tonic, minor, d).notes);
      const altQ = chordOf(notes[0], TRIADS[q === "major" ? "minor" : "major"]);
      if (altQ.every((n) => okAcc(n, 2))) wr.push(altQ);
      return mc(r, { q: `In **${kName}**, which notes make the **${num}** chord?`, correct: notes, wrongs: wr, n: nCh(level), label: chordLabel,
        hints: [`${num} is built on scale degree ${deg + 1}.`, `Scale: ${sc.map((n) => dn(n)).join(" ")}${minor ? " (raise the 7th for V and vii°)" : ""}. Stack every other note.`],
        steps: [`Degree ${deg + 1} of ${kName} is ${dn(notes[0])}.`, `Stack scale notes in 3rds: **${chordLabel(notes)}** (${q}).`], data });
    }
    return mc(r, { q: `In **${kName}**, what is the Roman numeral of the chord **${chordLabel(notes)}**?`, correct: num, wrongs: all, n: nCh(level),
      hints: [`Scale of ${kName}: ${sc.map((n) => dn(n)).join(" ")}. Which degree is ${dn(notes[0])}?`, "Upper case = major, lower case = minor, ° = diminished."],
      steps: [`${dn(notes[0])} is degree ${deg + 1}.`, `${chordLabel(notes)} is ${q}.`, `Answer: **${num}**.`], data });
  },
};

const CADENCES = { authentic: "perfect (authentic) cadence", plagal: "plagal cadence", half: "half (imperfect) cadence", deceptive: "deceptive (interrupted) cadence" };
G["art.progression"] = {
  lesson: (p = {}) => (p.mode === "cadence"
    ? "A **cadence** is the pair of chords that ends a musical phrase, like punctuation in a sentence.\n\n" +
      "**Perfect (authentic)** V → I sounds finished, like a full stop. **Plagal** IV → I is the soft \"amen\" ending. **Half (imperfect)** ends on V (for example I → V or ii → V) and sounds like a comma: the music wants to go on. **Deceptive (interrupted)** V → vi sets up a finish and then swerves.\n\n" +
      "To identify one, find each chord's Roman numeral in the key, then look at the last two."
    : "A **chord progression** is a series of chords. Progressions are written with Roman numerals so they work in any key: I–IV–V–I in C major is C–F–G–C, and in D major it is D–G–A–D.\n\n" +
      "Chord symbols name the root and quality: \"D\" is D major, \"Bm\" is B minor, \"C♯°\" is C♯ diminished.\n\n" +
      "To translate a progression: spell the key's scale, find the root on each degree, and use the key's chord qualities (I ii iii IV V vi vii° in major)."),
  gen(r, level, p = {}) {
    const mode = p.mode || "cadence";
    const minor = level >= 4 && r.chance(0.4);
    const { tonic } = pickKey(r, minor ? "minor" : "major", L(level, [1, 2, 3, 4, 5]));
    const kName = keyName(tonic, minor);
    const chord = (d) => diatonic(tonic, minor, d);
    const sym = (d) => { const c = chord(d); return dn(c.notes[0]) + SUFFIX[c.q]; };
    if (mode === "cadence") {
      const opts = [["authentic", [4, 0]], ["plagal", [3, 0]], ["half", [0, 4]], ["half", [1, 4]], ["half", [3, 4]], ["deceptive", [4, 5]]];
      const [type, degs] = r.pick(level <= 2 ? opts.filter((o) => o[0] !== "deceptive") : opts);
      const pre = level >= 3 ? [r.pick([0, 3, 5, 1])] : [];
      const all = pre.concat(degs);
      return mc(r, { q: `A phrase in **${kName}** ends with these chords: ${all.map((d) => `**${chordLabel(chord(d).notes)}**`).join(", then ")}. What cadence is it?`, correct: CADENCES[type], wrongs: Object.values(CADENCES), n: level <= 2 ? 3 : 4,
        hints: ["Work out the Roman numeral of the last two chords.", "V→I perfect; IV→I plagal; anything→V half; V→vi deceptive."],
        steps: [`In ${kName}: ${all.map((d) => `${chordLabel(chord(d).notes)} = ${numeral(d, chord(d).q)}`).join("; ")}.`, `The last two are ${numeral(degs[0], chord(degs[0]).q)} → ${numeral(degs[1], chord(degs[1]).q)}: a **${CADENCES[type]}**.`],
        data: { tonic: nm(tonic), minor, degs: all, type, mode } });
    }
    const progs = minor ? [[0, 3, 4, 0], [0, 5, 3, 4], [0, 6, 5, 4]] : L(level, [[[0, 3, 4, 0]], [[0, 3, 4, 0], [0, 4, 5, 3]], [[0, 5, 3, 4], [1, 4, 0], [0, 4, 5, 3]], [[0, 5, 1, 4], [5, 3, 0, 4], [0, 3, 1, 4]], [[0, 5, 1, 4, 0], [2, 5, 1, 4, 0], [0, 4, 5, 2, 3]]]);
    const degs = r.pick(progs);
    const ans = degs.map(sym).join(" – ");
    const romans = degs.map((d) => numeral(d, chord(d).q)).join("–");
    const wr = [];
    const other = fromFifths(fifthsOf(tonic) + 1);
    wr.push(degs.map((d) => { const c = diatonic(other, minor, d); return dn(c.notes[0]) + SUFFIX[c.q]; }).join(" – "));
    wr.push(degs.map((d) => { const c = chord(d); return dn(c.notes[0]) + (c.q === "major" ? "m" : ""); }).join(" – "));
    wr.push(degs.map((d) => sym(mod(d + 1, 7))).join(" – "));
    wr.push(degs.map((d) => sym(mod(d + 6, 7))).join(" – "));
    return mc(r, { q: `Which chords make the progression **${romans}** in **${kName}**?`, correct: ans, wrongs: wr, n: nCh(level),
      hints: [`Scale of ${kName}: ${spellScale(tonic, minor ? "minor" : "major").slice(0, 7).map((n) => dn(n)).join(" ")}.`, "Each numeral gives the scale degree of the root; the case tells you major (upper) or minor (lower)."],
      steps: degs.map((d) => `${numeral(d, chord(d).q)} = degree ${d + 1} = ${sym(d)}`).concat([`Answer: **${ans}**.`]), data: { tonic: nm(tonic), minor, degs, mode } });
  },
};

/* ------------------------------------------------------------ sound & frequency */
const A4 = 440;
G["art.frequency"] = {
  lesson: (p = {}) => {
    const base = "Musical sounds are vibrations. The number of vibrations per second is the **frequency**, measured in **hertz (Hz)**. Higher frequency = higher pitch.\n\n" +
      "The tuning standard is **A4 = 440 Hz** (the A above middle C). Going up an **octave doubles** the frequency, and going down an octave halves it: A5 = 880 Hz, A3 = 220 Hz.";
    if (p.mode === "et") return base + "\n\nIn **equal temperament** the octave is split into 12 equal half steps, so each half step multiplies the frequency by $\\sqrt[12]{2} \\approx 1.0595$. A note n half steps above A4 has frequency $440 \\times 2^{n/12}$ (n is negative below A4).\n\nExample: C5 is 3 half steps above A4, so $440 \\times 2^{3/12} \\approx 523.3$ Hz.";
    if (p.mode === "cents" || p.mode === "just") return base + "\n\nMusicians measure small pitch differences in **cents**: one equal-tempered half step = 100 cents, an octave = 1200 cents. The size of the interval between frequencies $f_1$ and $f_2$ is $1200 \\log_2(f_2 / f_1)$ cents.\n\n**Just intonation** uses simple whole-number ratios (3:2 for a perfect 5th, 5:4 for a major 3rd). Equal temperament rounds these so every key works: its 5th is 700 cents, while a pure 3:2 is about 702 cents.";
    return base + "\n\nExample: A2 is two octaves below A4, so $440 \\div 2 \\div 2 = 110$ Hz.";
  },
  gen(r, level, p = {}) {
    const mode = p.mode || "octave";
    if (mode === "octave") {
      if (level >= 4 && r.chance(0.5)) {
        const k = r.int(1, L(level, [2, 2, 3, 4, 5]));
        const lo = r.pick([27.5, 55, 110, 65.4, 82.4, 98]);
        const hi = roundTo(lo * 2 ** k, 4);
        return { q: `A note has frequency **${fmt(lo)} Hz**. Another has **${fmt(hi)} Hz**. How many octaves apart are they?`, a: { kind: "num", value: k },
          hints: ["Each octave doubles the frequency.", `Keep doubling ${fmt(lo)} until you reach ${fmt(hi)}.`],
          steps: [`${Array.from({ length: k + 1 }, (_, i) => fmt(roundTo(lo * 2 ** i, 4))).join(" → ")}.`, `That is ${k} doublings: **${k} octaves**.`], data: { lo, hi, k, mode, ask: "octaves" } };
      }
      const pcs = L(level, [[[9, 440]], [[9, 440]], [[9, 440], [0, 261.63], [7, 392]], [[0, 261.63], [4, 329.63], [7, 392], [2, 293.66]], [[0, 261.63], [5, 349.23], [11, 493.88], [4, 329.63]]]);
      const [l9, f4] = r.pick(pcs);
      const n4 = { l: NAT.indexOf(l9), a: 0, o: 4 };
      const oct = r.int(L(level, [2, 2, 2, 1, 0]), L(level, [6, 6, 6, 7, 8]));
      const d = oct - 4 || (r.chance() ? 1 : -1);
      const target = 4 + d;
      const f = roundTo(f4 * 2 ** d, 4);
      return { q: `${dn(n4, true)} has a frequency of **${fmt(f4)} Hz**. What is the frequency of **${dn({ ...n4, o: target }, true)}**?`, a: { kind: "num", value: f, tol: 0.01, unit: "Hz" }, unit: "Hz",
        hints: ["Up one octave = double the frequency. Down one octave = halve it.", `${dn({ ...n4, o: target }, true)} is ${Math.abs(d)} octave${Math.abs(d) > 1 ? "s" : ""} ${d > 0 ? "higher" : "lower"}.`],
        steps: [`${Math.abs(d)} octave${Math.abs(d) > 1 ? "s" : ""} ${d > 0 ? "up" : "down"}: ${d > 0 ? "multiply" : "divide"} by $2^{${Math.abs(d)}} = ${2 ** Math.abs(d)}$.`, `${fmt(f4)} ${d > 0 ? "×" : "÷"} ${2 ** Math.abs(d)} = **${fmt(f)} Hz**.`],
        data: { f4, d, mode, ask: "freq" } };
    }
    if (mode === "et") {
      const span = L(level, [3, 5, 9, 12, 15]);
      let n = r.int(-span, span); if (n === 0) n = 2;
      const m = 69 + n; const pc = mod(m, 12); const o = Math.floor(m / 12) - 1;
      const sp = isBlack(m) ? { l: NAT.indexOf(pc - 1), a: 1, o } : { l: NAT.indexOf(pc), a: 0, o };
      const f = roundTo(A4 * 2 ** (n / 12), 1);
      return { q: `Using equal temperament with A4 = 440 Hz, what is the frequency of **${dn(sp, true)}**? Round to 1 decimal place.`, a: { kind: "num", value: f, tol: 0.15, unit: "Hz" }, unit: "Hz",
        hints: [`Count half steps from A4 to ${dn(sp, true)} (negative if below).`, "Frequency = $440 \\times 2^{n/12}$."],
        steps: [`${dn(sp, true)} is ${Math.abs(n)} half step${Math.abs(n) === 1 ? "" : "s"} ${n > 0 ? "above" : "below"} A4, so n = ${n}.`, `$440 \\times 2^{${n}/12} \\approx ${fmt(f)}$ Hz.`],
        data: { n, note: nm(sp), mode } };
    }
    if (mode === "cents") {
      if (r.chance(0.5) || level <= 2) {
        const ratios = L(level, [[[2, 1], [4, 1], [8, 1], [16, 1]], [[2, 1], [3, 2], [4, 3]], [[3, 2], [5, 4], [4, 3], [6, 5]], [[5, 4], [6, 5], [5, 3], [9, 8], [7, 4]], [[9, 8], [16, 15], [7, 4], [8, 5], [15, 8]]]);
        const [a, b] = r.pick(ratios);
        const c = roundTo(1200 * Math.log2(a / b), 0);
        return { q: `How many **cents** is an interval with frequency ratio **${a}:${b}**? Round to the nearest cent.`, a: { kind: "num", value: c, tol: 1, unit: "cents" }, unit: "cents",
          hints: ["Cents = $1200 \\log_2(\\text{ratio})$.", "$\\log_2 x = \\ln x \\div \\ln 2$."],
          steps: [`$1200 \\log_2(${a}/${b}) = 1200 \\times ${fmt(roundTo(Math.log2(a / b), 5))} \\approx ${c}$ cents.`], data: { ratioN: a, ratioD: b, mode, ask: "ratio" } };
      }
      const f1 = r.pick([220, 440, 261.63, 330, 392]);
      const cents = r.pick(L(level, [[100], [100, 200], [50, 100, 300], [25, 150, 400, 700], [15, 35, 386, 702]]));
      const f2 = roundTo(f1 * 2 ** (cents / 1200), 2);
      const c = roundTo(1200 * Math.log2(f2 / f1), 0);
      return { q: `Two notes have frequencies **${fmt(f1)} Hz** and **${fmt(f2)} Hz**. How many cents apart are they? Round to the nearest cent.`, a: { kind: "num", value: c, tol: 1, unit: "cents" }, unit: "cents",
        hints: ["Cents = $1200 \\log_2(f_2 / f_1)$.", `Divide first: ${fmt(f2)} ÷ ${fmt(f1)}.`],
        steps: [`Ratio = ${fmt(f2)} ÷ ${fmt(f1)} ≈ ${fmt(roundTo(f2 / f1, 5))}.`, `$1200 \\log_2(${fmt(roundTo(f2 / f1, 5))}) \\approx ${c}$ cents.`], data: { f1, f2, mode, ask: "freqs" } };
    }
    // just vs equal
    const JI = L(level, [[["perfect 5th", 3, 2, 7], ["perfect 4th", 4, 3, 5], ["major 3rd", 5, 4, 4]], [["perfect 5th", 3, 2, 7], ["perfect 4th", 4, 3, 5], ["minor 3rd", 6, 5, 3]], [["major 3rd", 5, 4, 4], ["perfect 5th", 3, 2, 7], ["minor 3rd", 6, 5, 3]], [["major 6th", 5, 3, 9], ["minor 3rd", 6, 5, 3], ["major 3rd", 5, 4, 4]], [["major 2nd", 9, 8, 2], ["minor 6th", 8, 5, 8], ["major 7th", 15, 8, 11], ["minor 2nd", 16, 15, 1]]]);
    const [name, a, b, s] = r.pick(JI);
    const just = 1200 * Math.log2(a / b);
    const diff = roundTo(Math.abs(just - 100 * s), 1);
    return { q: `A pure (just) **${name}** has the ratio **${a}:${b}**. The equal-tempered ${name} is ${s} half steps (${100 * s} cents). How many cents apart are they? Round to 1 decimal place.`, a: { kind: "num", value: diff, tol: 0.15, unit: "cents" }, unit: "cents",
      hints: ["Convert the ratio to cents with $1200 \\log_2(a/b)$.", "Subtract the equal-tempered size and ignore the sign."],
      steps: [`Just: $1200 \\log_2(${a}/${b}) \\approx ${fmt(roundTo(just, 2))}$ cents.`, `Equal: ${100 * s} cents.`, `Difference ≈ **${fmt(diff)} cents**.`], data: { a, b, s, mode } };
  },
};

G["art.pcset"] = {
  lesson: "Post-tonal theory numbers the 12 pitch classes as integers: **C = 0, C♯/D♭ = 1, D = 2, ... B = 11**. Octaves and spellings don't matter, so arithmetic is done **mod 12**.\n\n" +
    "The **interval class** between two pitch classes is the shorter way round the clock: the smaller of d and 12 − d. It is always 0 to 6.\n\n" +
    "**Transposition** $T_n$ adds n to every pitch class (mod 12). **Inversion** $T_nI$ maps each x to (n − x) mod 12.\n\n" +
    "Example: $T_3$ of {0, 4, 7} (a C major triad) is {3, 7, 10} (E♭ major). $T_0I$ of {0, 4, 7} is {0, 8, 5}, i.e. {0, 5, 8} (F minor).",
  gen(r, level, p = {}) {
    const mode = p.mode || r.pick(level <= 2 ? ["ic", "transpose"] : ["ic", "transpose", "invert"]);
    if (mode === "ic") {
      const a = r.int(0, 11), b = r.int(0, 11);
      const d = mod(b - a, 12), ic = Math.min(d, 12 - d);
      const show = level <= 2 ? `${PC_LABEL[a]} and ${PC_LABEL[b]}` : `pitch classes ${a} and ${b}`;
      return { q: `What is the **interval class** between ${show}?`, a: { kind: "num", value: ic },
        hints: ["Find the distance going up mod 12.", "If it is more than 6, subtract it from 12."],
        steps: [`${level <= 2 ? `As integers: ${a} and ${b}. ` : ""}Distance up: (${b} − ${a}) mod 12 = ${d}.`, `Interval class = min(${d}, ${12 - d}) = **${ic}**.`], data: { a, b, mode } };
    }
    const size = L(level, [3, 3, 4, 4, 5]);
    const set = r.sample([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], size).sort((x, y) => x - y);
    const n = r.int(1, 11);
    const res = set.map((x) => (mode === "invert" ? mod(n - x, 12) : mod(x + n, 12)));
    const opName = mode === "invert" ? `T${n}I` : `T${n}`;
    return { q: `Apply **${opName}** to the pitch-class set {${set.join(", ")}}. List the resulting pitch classes (any order).`,
      a: { kind: "set", items: res.map((v) => ({ kind: "num", value: v })), display: res.slice().sort((x, y) => x - y).join(", ") }, keypad: "num",
      hints: [mode === "invert" ? `${opName} sends each x to (${n} − x) mod 12.` : `${opName} adds ${n} to each pitch class.`, "Wrap around: anything 12 or more, subtract 12; anything negative, add 12."],
      steps: set.map((x, i) => `${mode === "invert" ? `${n} − ${x}` : `${x} + ${n}`} → ${res[i]}`).concat([`Result: **{${res.slice().sort((x, y) => x - y).join(", ")}}**.`]), data: { set, n, mode } };
  },
};

export const GENERATORS = G;
export const THEORY = { parse, nm, midi, spellScale, fromFifths, semisOf, MODES };
