// Tests for subjects/arts (Art & music). Run from the app folder:  node --test "tests/arts.test.mjs"
// Every answer is recomputed independently from problem.data with separate tables:
// pitch classes / letter steps for theory, W/H patterns for scales, 1/64-beat integer units for
// rhythm, index arithmetic on a 12-step wheel for colour, and the factual tables for banks.
import test from "node:test";
import assert from "node:assert/strict";
import { SUBJECT, GENERATORS, SKILLS, VISUALS } from "../subjects/arts/index.js";
import { BANKS } from "../subjects/arts/banks.js";
import { SKILLS as MORE_SKILLS } from "../subjects/arts/more.js";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const SEEDS = 100;
// The expansion pack (more.js / morebanks.js / glossary.js) has its own independent checks in arts-more.test.mjs.
const MORE_IDS = new Set(MORE_SKILLS.map((s) => s.id));
const CORE = SKILLS.filter((s) => !MORE_IDS.has(s.id));
const CORE_GENS = new Set(CORE.map((s) => s.gen));
const LEVELS = [1, 2, 3, 4, 5];
const BUILTIN = new Set(["objects", "tenframe", "dice", "fingers", "clock", "coins", "base10", "numberline", "fracbar", "fraccircle", "array", "areamodel", "grid", "shape", "shapes", "polygon", "rect", "circle", "solid", "angle", "lines", "righttri", "plane", "bars", "pictograph", "lineplot", "linegraph", "histogram", "boxplot", "scatter", "pie", "table", "tally", "spinner", "venn", "pattern", "ruler", "scale", "thermometer", "cup", "tree", "graph", "unitcircle", "vectors", "transform"]);
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);

/* ------------------------------------------------------------ independent pitch tables */
const LT = "CDEFGAB";
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SYM = { "-2": "♭♭", "-1": "♭", 0: "", 1: "♯", 2: "♯♯" };
function P(s) {
  const m = /^([A-G])(##|bb|#|b)?(-?\d+)$/.exec(s);
  assert.ok(m, "note name " + s);
  return { L: m[1], li: LT.indexOf(m[1]), acc: { "##": 2, "#": 1, b: -1, bb: -2 }[m[2]] || 0, oct: +m[3] };
}
const midiOf = (n) => 12 * (n.oct + 1) + PC[n.L] + n.acc;
const stepOf = (n) => 7 * n.oct + n.li;
const show = (n, oct = false) => n.L + SYM[n.acc] + (oct ? n.oct : "");
const pcOf = (n) => ((PC[n.L] + n.acc) % 12 + 12) % 12;
const PCLAB = ["C", "C♯ / D♭", "D", "D♯ / E♭", "E", "F", "F♯ / G♭", "G", "G♯ / A♭", "A", "A♯ / B♭", "B"];
const mod = (a, n) => ((a % n) + n) % n;
// Interval: name from (letter span, semitones)
const MAJ = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 8: 12 };
const PERF = new Set([1, 4, 5, 8]);
function ivQual(num, semis) {
  const red = ((num - 1) % 7) + 1, oct = Math.floor((num - 1) / 7);
  const ref = MAJ[red === 1 && num > 1 ? 8 : red] + 12 * (red === 1 && num > 1 ? oct - 1 : oct);
  const d = semis - ref;
  if (PERF.has(red)) return { 0: "perfect", 1: "augmented", "-1": "diminished" }[d];
  return { 0: "major", "-1": "minor", 1: "augmented", "-2": "diminished" }[d];
}
const ordS = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
const numWord = (n) => (n === 1 ? "unison" : n === 8 ? "octave" : ordS(n));
const ivSemis = (num, q) => { const base = MAJ[((num - 1) % 7) + 1] + 12 * Math.floor((num - 1) / 7); return base + (PERF.has(((num - 1) % 7) + 1) ? { P: 0, A: 1, d: -1 }[q] : { M: 0, m: -1, A: 1, d: -2 }[q]); };
const QW = { P: "perfect", M: "major", m: "minor", A: "augmented", d: "diminished" };
// Build a note num letters and semis above n
function above(n, num, semis) {
  const st = stepOf(n) + num - 1, oct = Math.floor(st / 7), L = LT[mod(st, 7)];
  const acc = midiOf(n) + semis - (12 * (oct + 1) + PC[L]);
  return { L, li: LT.indexOf(L), acc, oct };
}
// Scales from W/H patterns (steps in half steps)
const PAT = { major: [2, 2, 1, 2, 2, 2, 1], minor: [2, 1, 2, 2, 1, 2, 2], harmonic: [2, 1, 2, 2, 1, 3, 1], melodic: [2, 1, 2, 2, 2, 2, 1],
  ionian: [2, 2, 1, 2, 2, 2, 1], dorian: [2, 1, 2, 2, 2, 1, 2], phrygian: [1, 2, 2, 2, 1, 2, 2], lydian: [2, 2, 2, 1, 2, 2, 1], mixolydian: [2, 2, 1, 2, 2, 1, 2], aeolian: [2, 1, 2, 2, 1, 2, 2], locrian: [1, 2, 2, 1, 2, 2, 2] };
function buildScale(tonic, type) {
  const out = [tonic];
  for (const s of PAT[type]) { const prev = out[out.length - 1]; out.push(above(prev, 2, s)); }
  const letters = out.slice(0, 7).map((n) => n.L);
  assert.equal(new Set(letters).size, 7, "each letter once");
  return out;
}
const sigCount = (scale) => { const acc = scale.slice(0, 7).map((n) => n.acc); const s = acc.filter((a) => a > 0).length, f = acc.filter((a) => a < 0).length; assert.ok(!(s && f), "no mixed accidentals"); return s - f; };
const sigLabel = (k) => (k === 0 ? "No sharps or flats" : k > 0 ? `${k} sharp${k > 1 ? "s" : ""}` : `${-k} flat${k < -1 ? "s" : ""}`);
// Major key from a key signature by the classic rules
function majorFromSig(k) {
  if (k === 0) return { L: "C", li: 0, acc: 0, oct: 4 };
  if (k === -1) return { L: "F", li: 3, acc: 0, oct: 4 };
  if (k > 0) { const sh = "FCGDAEB".slice(0, k); const last = sh[k - 1]; const L = LT[(LT.indexOf(last) + 1) % 7]; return { L, li: LT.indexOf(L), acc: sh.includes(L) ? 1 : 0, oct: 4 }; }
  const fl = "BEADGCF".slice(0, -k); const L = fl[fl.length - 2]; return { L, li: LT.indexOf(L), acc: -1, oct: 4 };
}
const relMinor = (maj) => buildScale(maj, "major")[5];
function triadQ(notes) {
  const a = midiOf(notes[1]) - midiOf(notes[0]), b = midiOf(notes[2]) - midiOf(notes[0]);
  return { "4,7": "major", "3,7": "minor", "3,6": "diminished", "4,8": "augmented" }[a + "," + b];
}
const chordLab = (ns) => ns.map((n) => show(n)).join(" – ");
const ROM = ["I", "II", "III", "IV", "V", "VI", "VII"];
const numeralOf = (deg, q) => (q === "major" ? ROM[deg] : q === "minor" ? ROM[deg].toLowerCase() : q === "diminished" ? ROM[deg].toLowerCase() + "°" : ROM[deg] + "+");

/* ------------------------------------------------------------ rhythm units (1/16 of a quarter) */
const U = { w: 64, h: 32, q: 16, e: 8, s: 4 };
const units = (it) => U[it.v] * (it.dot === 2 ? 7 : it.dot === 1 ? 6 : 4) / 4;
const VN = { w: "whole", h: "half", q: "quarter", e: "eighth", s: "sixteenth" };
const ansVal = (a) => (a.kind === "num" ? a.value : a.n / a.d);
const near = (x, y, tol = 1e-9) => Math.abs(x - y) <= tol;

/* ------------------------------------------------------------ colour tables */
const WN = ["red", "red-orange", "orange", "yellow-orange", "yellow", "yellow-green", "green", "blue-green", "blue", "blue-violet", "violet", "red-violet"];
const WHX = ["#e53935", "#f4511e", "#fb8c00", "#ffb300", "#fdd835", "#9ccc65", "#43a047", "#00897b", "#1e88e5", "#5e35b1", "#8e24aa", "#c2185b"];
const cdist = (a, b) => Math.min(mod(a - b, 12), mod(b - a, 12));
const wFull = (i) => (i === 10 ? "violet (purple)" : WN[i]);
const wYoung = (i) => (i === 10 ? "purple" : WN[i]);
const hx = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
const rgbOf = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const PHI = 1.6180339887;

/* ------------------------------------------------------------ solvers: return expected */
// { label } for choice (correct label), { value, tol } for numbers, { order } for order, { custom } handled inside.
const label = (p) => p.choices[p.a.index];
const CHK = {
  "art.staffNote": (p, d) => {
    const base = d.clef === "treble" ? { li: 2, oct: 4 } : { li: 4, oct: 2 };
    if (d.mode === "ledger") {
      const n = P(d.note); const pos = stepOf(n) - (7 * base.oct + base.li);
      assert.equal(pos, d.pos);
      assert.equal(p.a.value, pos < 0 ? Math.floor(-pos / 2) : pos > 8 ? Math.floor((pos - 8) / 2) : 0);
      assert.ok(pos < -1 || pos > 9, "ledger notes are off the staff");
      return;
    }
    const st = 7 * base.oct + base.li + d.pos, L = LT[mod(st, 7)], oct = Math.floor(st / 7);
    const exp = L + SYM[d.acc] + (d.mode === "octave" ? oct : "");
    assert.equal(label(p), exp);
    assert.equal(d.note, L + { "-1": "b", 0: "", 1: "#" }[d.acc] + oct);
  },
  "art.noteValue": (p, d) => {
    if (d.mode === "count") { assert.equal(p.a.value, d.items.filter((i) => !i.rest).length); return; }
    const tot = d.items.reduce((s, it) => s + units(it), 0) / 16;
    assert.ok(near(ansVal(p.a), tot), `beats ${ansVal(p.a)} vs ${tot}`);
    assert.deepEqual(p.visual.items, d.items);
    if (d.mode === "tie") assert.ok(d.items.slice(0, -1).every((i) => i.tie));
    if (d.mode === "dotted") assert.ok(d.items.some((i) => i.dot));
  },
  "art.measure": (p, d) => {
    const cap = (d.top * 64) / d.bottom, have = d.items.reduce((s, it) => s + units(it), 0);
    const miss = cap - have;
    assert.ok(miss > 0, "something is missing");
    assert.equal(p.visual.items.filter((i) => i.v === "?").length, 1);
    if (d.mode === "missingNote") {
      const vals = p.data.opts.map(units);
      assert.equal(vals.filter((v) => v === miss).length, 1, "exactly one option fits");
      assert.equal(units(p.data.opts[p.a.index]), miss);
    } else assert.ok(near(ansVal(p.a), miss / (64 / d.bottom)));
  },
  "art.timeSig": (p, d) => {
    if (d.mode === "classify") {
      let exp;
      if ([5, 7].includes(d.top)) exp = "irregular (asymmetric)";
      else { const comp = d.top % 3 === 0 && d.top > 3; const beats = comp ? d.top / 3 : d.top; exp = (comp ? "compound " : "simple ") + ["", "", "duple", "triple", "quadruple"][beats]; }
      assert.equal(label(p), exp); return;
    }
    if (d.mode === "meaning") {
      if (d.ask === "top") assert.equal(p.a.value, d.top);
      else assert.equal(label(p), `a ${{ 2: "half", 4: "quarter", 8: "eighth", 16: "sixteenth" }[d.bottom]} note gets one beat`);
      return;
    }
    const cap = (d.top * 64) / d.bottom;
    assert.equal(p.a.value, cap / units(d.item));
  },
  "art.keyboard": (p, d) => {
    if (d.mode === "higher") { assert.equal(label(p), d.a > d.b ? "key A" : "key B"); return; }
    if (d.mode === "name") { assert.equal(label(p), PCLAB[mod(d.midi, 12)]); return; }
    if (d.mode === "accidental") {
      const m = /^([A-G])(#|b)?$/.exec(d.target); const tpc = mod(PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0), 12);
      const marks = p.visual.marks; const chosen = marks.find((k) => k.label === label(p));
      assert.equal(mod(chosen.midi, 12), tpc);
      assert.equal(marks.filter((k) => mod(k.midi, 12) === tpc).length, 1);
      return;
    }
    if (d.ask === "identify") { const g = d.b - d.a; assert.equal(label(p), g === 1 ? "a half step" : g === 2 ? "a whole step" : "neither"); return; }
    assert.equal(label(p), PCLAB[mod(d.pc + d.dir * (d.whole ? 2 : 1), 12)]);
  },
  "art.interval": (p, d) => {
    if (d.mode === "invert") {
      const inum = 9 - d.num, iq = { P: "P", M: "m", m: "M", A: "d", d: "A" }[d.q];
      assert.equal(ivSemis(d.num, d.q) + ivSemis(inum, iq), 12);
      assert.equal(label(p), `${QW[iq]} ${numWord(inum)}`); return;
    }
    if (d.mode === "transpose") {
      const s = ivSemis(d.num, d.q);
      d.melody.forEach((x, i) => {
        const a = P(x), b = P(d.result[i]);
        assert.equal(stepOf(b) - stepOf(a), d.num - 1); assert.equal(midiOf(b) - midiOf(a), s);
        const acc = p.a.items[i].accept;
        assert.ok(acc.includes(b.L + { "-2": "bb", "-1": "b", 0: "", 1: "#", 2: "##" }[b.acc]) && acc.includes(show(b)));
      });
      assert.equal(p.a.kind, "list"); assert.equal(p.a.items.length, d.melody.length); return;
    }
    const a = P(d.n1), b = P(d.n2);
    const num = stepOf(b) - stepOf(a) + 1, semis = midiOf(b) - midiOf(a);
    assert.equal(num, d.num); assert.equal(semis, d.semis);
    assert.equal(ivSemis(d.num, d.q), semis);
    if (d.mode === "number") assert.equal(p.a.value, num);
    else if (d.mode === "semitones") assert.equal(p.a.value, semis);
    else if (d.mode === "quality") assert.equal(label(p), `${ivQual(num, semis)} ${numWord(num)}`);
    else assert.equal(label(p), show(b, true));
  },
  "art.scale": (p, d) => {
    if (d.mode === "pattern") {
      if (d.ask === "degname") { assert.equal(label(p), ["tonic", "supertonic", "mediant", "subdominant", "dominant", "submediant", "leading note"][d.deg]); return; }
      const s = PAT[d.type][d.k]; assert.equal(label(p), s === 1 ? "half step" : s === 2 ? "whole step" : "step and a half"); return;
    }
    const tonic = P(d.tonic);
    const sc = buildScale(tonic, d.type);
    assert.deepEqual(d.notes.map(P).map((n) => show(n, true)), sc.map((n) => show(n, true)));
    if (d.mode === "modeId") { assert.equal(p.data.answer, d.type); return; }
    if (p.a.kind === "list") {
      assert.equal(p.a.items.length, 8);
      p.a.items.forEach((it, i) => assert.ok(it.accept.includes(show(sc[i])), "list item " + i));
    } else assert.equal(label(p), show(sc[d.deg]));
    if (d.type === "major" || d.type === "minor") assert.ok(Math.abs(sigCount(sc)) <= 7);
  },
  "art.keySig": (p, d) => {
    if (d.mode === "name") {
      const maj = majorFromSig(d.k);
      assert.equal(sigCount(buildScale(maj, "major")), d.k, "rule agrees with spelled scale");
      const exp = d.type === "minor" ? show(relMinor(maj)) + " minor" : show(maj) + " major";
      assert.equal(label(p), exp); assert.equal(p.visual.keySig, d.k); return;
    }
    if (d.mode === "count") {
      const t = P(d.tonic); const k = sigCount(buildScale(t, d.type === "minor" ? "minor" : "major"));
      assert.equal(k, d.k); assert.equal(label(p), sigLabel(k)); return;
    }
    if (d.mode === "fifths") {
      let n = majorFromSig(d.k);
      for (let i = 0; i < Math.abs(d.s); i++) n = d.s > 0 ? above(n, 5, 7) : above(n, 4, 5);
      assert.equal(sigCount(buildScale(n, "major")), d.k + d.s);
      assert.equal(label(p), show(n) + " major"); return;
    }
    if (d.mode === "relative") {
      const maj = majorFromSig(d.k);
      assert.equal(label(p), d.toMinor ? show(relMinor(maj)) + " minor" : show(maj) + " major"); return;
    }
    const seq = d.sharps ? "FCGDAEB" : "BEADGCF";
    assert.equal(label(p), seq[d.i] + (d.sharps ? "♯" : "♭"));
  },
  "art.triad": (p, d) => {
    const ns = d.notes.map(P);
    if (d.mode === "seventh") {
      const st = ns.slice(1).map((n) => midiOf(n) - midiOf(ns[0])).join(",");
      const exp = { "4,7,11": "major 7th", "4,7,10": "dominant 7th", "3,7,10": "minor 7th", "3,6,10": "half-diminished 7th", "3,6,9": "diminished 7th" }[st];
      assert.equal(label(p), exp); return;
    }
    if (d.mode === "inversion") {
      // find the arrangement that stacks in 3rds
      const L = ns.length;
      let rootIdx = -1;
      for (let i = 0; i < L; i++) {
        const order = ns.slice(i).concat(ns.slice(0, i));
        if (order.every((n, j) => j === 0 || mod(n.li - order[j - 1].li, 7) === 2)) rootIdx = i;
      }
      assert.ok(rootIdx >= 0);
      const inv = rootIdx === 0 ? 0 : L - rootIdx;
      assert.equal(label(p), ["root position", "first inversion", "second inversion", "third inversion"][inv]);
      assert.equal(show(ns[rootIdx]), show(P(d.root)));
      return;
    }
    assert.equal(mod(ns[1].li - ns[0].li, 7), 2); assert.equal(mod(ns[2].li - ns[0].li, 7), 4);
    assert.equal(triadQ(ns), d.quality);
    if (d.mode === "identify") assert.equal(label(p), d.quality);
    else assert.equal(label(p), chordLab(ns));
  },
  "art.roman": (p, d) => {
    const tonic = P(d.tonic), ns = d.notes.map(P);
    if (d.mode === "secondary") {
      const sc = buildScale(tonic, d.minor ? "minor" : "major");
      const tgt = sc[d.deg]; const root = above(tgt, 5, 7);
      assert.equal(show(ns[0]), show(root));
      assert.equal(triadQ(ns.slice(0, 3)), "major");
      if (d.seventh) assert.equal(midiOf(ns[3]) - midiOf(ns[0]), 10);
      assert.equal(label(p), chordLab(ns)); return;
    }
    const deg = mod(ns[0].li - tonic.li, 7);
    assert.equal(deg, d.deg);
    const sc = buildScale(tonic, d.minor ? "minor" : "major");
    const pcs = new Set(sc.slice(0, 7).map(pcOf));
    if (d.minor) pcs.add(mod(pcOf(sc[6]) + 1, 12));
    assert.ok(ns.every((n) => pcs.has(pcOf(n))), "diatonic");
    const q = triadQ(ns);
    assert.equal(q, d.minor ? ["minor", "diminished", "major", "minor", "major", "major", "diminished"][deg] : ["major", "minor", "minor", "major", "major", "minor", "diminished"][deg]);
    if (d.mode === "chord") assert.equal(label(p), chordLab(ns)); else assert.equal(label(p), numeralOf(deg, q));
  },
  "art.progression": (p, d) => {
    if (d.mode === "cadence") {
      const [x, y] = d.degs.slice(-2);
      const exp = y === 4 ? "half (imperfect) cadence" : x === 4 && y === 0 ? "perfect (authentic) cadence" : x === 3 && y === 0 ? "plagal cadence" : x === 4 && y === 5 ? "deceptive (interrupted) cadence" : null;
      assert.equal(label(p), exp); return;
    }
    const tonic = P(d.tonic), sc = buildScale(tonic, d.minor ? "minor" : "major");
    const sym = (deg) => {
      const q = d.minor ? ["minor", "diminished", "major", "minor", "major", "major", "diminished"][deg] : ["major", "minor", "minor", "major", "major", "minor", "diminished"][deg];
      const root = d.minor && deg === 6 ? { ...sc[6], acc: sc[6].acc + 1 } : sc[deg];
      return show(root) + { major: "", minor: "m", diminished: "°" }[q];
    };
    assert.equal(label(p), d.degs.map(sym).join(" – "));
  },
  "art.frequency": (p, d) => {
    if (d.mode === "octave") {
      if (d.ask === "octaves") { assert.equal(p.a.value, d.k); assert.ok(near(d.hi, d.lo * 2 ** d.k, 1e-3)); }
      else assert.ok(near(p.a.value, d.f4 * 2 ** d.d, 0.005));
      return;
    }
    if (d.mode === "et") { const n = P(d.note); assert.equal(midiOf(n) - 69, d.n); assert.ok(near(p.a.value, 440 * 2 ** (d.n / 12), 0.06)); return; }
    if (d.mode === "cents") {
      const c = d.ask === "ratio" ? 1200 * Math.log2(d.ratioN / d.ratioD) : 1200 * Math.log2(d.f2 / d.f1);
      assert.ok(near(p.a.value, c, 0.51)); return;
    }
    assert.ok(near(p.a.value, Math.abs(1200 * Math.log2(d.a / d.b) - 100 * d.s), 0.06));
  },
  "art.pcset": (p, d) => {
    if (d.mode === "ic") { const x = mod(d.b - d.a, 12); assert.equal(p.a.value, Math.min(x, 12 - x)); return; }
    const exp = d.set.map((x) => (d.mode === "invert" ? mod(d.n - x, 12) : mod(x + d.n, 12))).sort((a, b) => a - b);
    assert.deepEqual(p.a.items.map((i) => i.value).sort((a, b) => a - b), exp);
  },
  "art.colorName": (p, d) => assert.equal(label(p), d.mode === "object" ? d.color : d.name),
  "art.mixing": (p, d) => {
    assert.equal(cdist(d.res, d.a), cdist(d.res, d.b)); assert.ok(cdist(d.a, d.b) <= 4);
    const nm = d.mode === "tertiary" ? wFull : wYoung;
    if (d.mode === "tertiary") assert.equal(d.res % 2, 1); else assert.equal(d.res % 4, 2);
    if (d.reverse) assert.equal(label(p), `${nm(Math.min(d.a, d.b))} + ${nm(Math.max(d.a, d.b))}`);
    else assert.equal(label(p), nm(d.res));
  },
  "art.colorWheel": (p, d) => {
    if (d.mode === "warmcool") {
      assert.ok(d.idx !== 5 && d.idx !== 11);
      if (d.ask) assert.equal(d.idx <= 4, d.ask === "warm"); else assert.equal(label(p), d.idx <= 4 ? "warm" : "cool");
      return;
    }
    if (d.mode === "name") { assert.equal(label(p), wFull(d.idx)); assert.deepEqual(p.visual.highlight, [d.idx]); return; }
    if (d.ask === "pick") { assert.equal(d.idx % 4, 0); return; }
    assert.equal(label(p), d.idx % 4 === 0 ? "primary" : d.idx % 2 === 0 ? "secondary" : "tertiary");
  },
  "art.harmony": (p, d) => {
    const offs = { complement: [0, 6], analogous: [11, 0, 1], triadic: [0, 4, 8], split: [0, 5, 7], tetradic: [0, 3, 6, 9] }[d.mode];
    const isSch = (s) => { const t = s.slice().sort((a, b) => a - b).join(); for (let b = 0; b < 12; b++) if (offs.map((o) => mod(b + o, 12)).sort((x, y) => x - y).join() === t) return true; return false; };
    if (d.ask === "set") {
      assert.ok(isSch(d.set));
      p.data.opts.forEach((o, i) => assert.equal(isSch(o), i === p.a.index));
      return;
    }
    const set = offs.map((o) => mod(d.base + o, 12));
    assert.ok(set.includes(d.ans) && d.ans !== d.base);
    assert.equal(label(p), wFull(d.ans));
    p.data.opts.forEach((o, i) => { if (i !== p.a.index) assert.ok(!set.includes(o) || o === d.base, "distractor not in scheme"); });
  },
  "art.tintShade": (p, d) => {
    if (d.mode === "order") {
      const cols = p.data.colors; const ord = p.a.order;
      for (let i = 1; i < ord.length; i++) assert.ok(lum(rgbOf(cols[ord[i - 1]])) > lum(rgbOf(cols[ord[i]])), "lightest first");
      return;
    }
    const w = { tint: 255, shade: 0, tone: 128 }[d.kind];
    assert.equal(d.result, hx(rgbOf(WHX[d.base]).map((x) => Math.round(x + (w - x) * d.t))));
    assert.equal(p.data.answer, d.kind);
  },
  "art.rgb": (p, d) => {
    if (d.mode === "additive") {
      const k = d.pair.slice().sort().join("+");
      const T = d.light ? { "green+red": "yellow", "blue+green": "cyan", "blue+red": "magenta", "blue+green+red": "white" } : { "cyan+magenta": "blue", "magenta+yellow": "red", "cyan+yellow": "green", "cyan+magenta+yellow": "black" };
      assert.equal(label(p), T[k]); return;
    }
    const c = d.rgb;
    if (d.mode === "hex2rgb") { assert.equal(p.a.value, c[d.i]); assert.equal(p.visual.colors[0], hx(c)); return; }
    if (d.mode === "rgb2hex") { assert.ok(p.a.accept.includes(hx(c))); return; }
    if (d.mode === "invert") { assert.ok(p.a.accept.includes(hx(c.map((x) => 255 - x)))); return; }
    if (d.mode === "gray") { const g = d.weighted ? 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] : (c[0] + c[1] + c[2]) / 3; assert.ok(near(p.a.value, g, 0.51)); return; }
    const [R, Gr, B] = c, mx = Math.max(R, Gr, B), mn = Math.min(R, Gr, B), dd = mx - mn;
    let h = mx === R ? 60 * (((Gr - B) / dd + 6) % 6) : mx === Gr ? 60 * ((B - R) / dd + 2) : 60 * ((R - Gr) / dd + 4);
    h = mod(h, 360);
    assert.ok(Math.min(Math.abs(p.a.value - h), 360 - Math.abs(p.a.value - h)) <= 0.51 + 1e-9, `hue ${p.a.value} vs ${h}`);
  },
  "art.proportion": (p, d) => {
    if (d.mode === "golden") {
      if (d.ask === "check") { assert.equal(label(p), Math.abs(d.l / d.s - PHI) < 0.03 ? "yes" : "no"); return; }
      assert.ok(near(p.a.value, d.kind === "long" ? d.x * PHI : d.x / PHI, 0.051)); return;
    }
    if (d.mode === "thirds") { const L = d.ask[0] === "v" ? d.w : d.h; assert.equal(p.a.value, (L * +d.ask[1]) / 3); assert.ok(Number.isInteger(p.a.value)); return; }
    if (d.mode === "face") { assert.equal(p.a.value, d.ask === "eyeW" ? d.W / 5 : d.ask === "eyes" ? d.H / 2 : d.ask === "nose" ? (3 * d.H) / 4 : (3 * d.H) / 4 + d.H / 12); return; }
    assert.ok(near(p.a.value, d.small ? d.len : d.len * d.k, 1e-9));
  },
  "art.symmetry": (p, d) => {
    const T = { square: 4, rectangle: 2, pentagon: 5, hexagon: 6, octagon: 8, heart: 1, rhombus: 2, kite: 1, parallelogram: 0, star: 5, H: 2, I: 2, X: 2, A: 1, B: 1, C: 1, D: 1, E: 1, M: 1, T: 1, U: 1, V: 1, W: 1, Y: 1, F: 0, G: 0, J: 0, L: 0, N: 0, P: 0, R: 0, S: 0, Z: 0 };
    const exp = T[d.mode === "letter" ? d.letter : d.shape];
    assert.equal(p.a.kind === "choice" ? Number(label(p)) : p.a.value, exp);
  },
  "art.film": (p, d) => {
    if (d.mode === "frames") assert.equal(p.a.value, (d.fps * d.sec) / (d.twos ? 2 : 1));
    else if (d.mode === "seconds") assert.equal(p.a.value, d.frames / d.fps);
    else { assert.equal(d.w * d.rh, d.h * d.rw); assert.equal(p.a.value, d.askW ? d.w : d.h); }
  },
  "art.pairs": (p, d) => {
    const bank = BANKS.PAIRS[d.bank], item = bank.items[d.idx], f = d.dir === "def" ? 1 : 0;
    assert.equal(label(p), item[f]);
    const all = bank.items.map((x) => x[f]);
    assert.equal(new Set(all).size, all.length, "bank field unique");
    p.choices.forEach((c) => assert.ok(all.includes(c)));
  },
  "art.quiz": (p, d) => {
    const it = BANKS.QUIZ[d.bank].items[d.idx];
    assert.equal(label(p), it[2]);
    p.choices.forEach((c, i) => { if (i !== p.a.index) assert.ok(it[3].includes(c)); });
  },
  "art.order": (p, d) => {
    const EXP = { dynamics: ["ppp", "pp", "p", "mp", "mf", "f", "ff", "fff"], tempo: ["largo", "adagio", "andante", "moderato", "allegretto", "allegro", "presto", "prestissimo"],
      voices: ["soprano", "mezzo-soprano", "alto", "tenor", "baritone", "bass"], strings: ["violin", "viola", "cello", "double bass"], brass: ["trumpet", "French horn", "trombone", "tuba"] }[d.bank];
    const got = p.a.order.map((i) => p.choices[i]);
    assert.deepEqual(got, got.slice().sort((a, b) => EXP.indexOf(a) - EXP.indexOf(b)));
    got.forEach((g) => assert.ok(EXP.includes(g)));
  },
  "art.history": (p, d) => {
    const { ARTWORKS, MOVEMENTS, COMPOSERS, PERIODS, STYLES } = BANKS;
    const YEAR = { Renaissance: 1400, Baroque: 1600, Rococo: 1720, Neoclassicism: 1760, Romanticism: 1800, Realism: 1840, Impressionism: 1870, "Post-Impressionism": 1885, "Art Nouveau": 1890, Expressionism: 1905, Cubism: 1908, Dada: 1916, Surrealism: 1924, "Abstract Expressionism": 1945, "Pop Art": 1955, Minimalism: 1962,
      Medieval: 500, Classical: 1750, Romantic: 1820, "20th century": 1900 };
    const REL = { Renaissance: ["Northern Renaissance"], "Northern Renaissance": ["Renaissance"], Realism: ["American Realism"], "American Realism": ["Realism", "Regionalism"], Regionalism: ["American Realism", "Realism"] };
    const wrongs = p.a.kind === "choice" ? p.choices.filter((_, i) => i !== p.a.index) : [];
    switch (d.mode) {
      case "workArtist": { const w = ARTWORKS[d.idx]; assert.equal(label(p), w[1]); wrongs.forEach((x) => assert.ok(!ARTWORKS.some((y) => y[1] === x && y[0] === w[0]))); break; }
      case "artistWork": { const w = ARTWORKS[d.idx]; assert.equal(label(p), `*${w[0]}*`); wrongs.forEach((x) => assert.ok(ARTWORKS.find((y) => `*${y[0]}*` === x)[1] !== w[1])); break; }
      case "workMovement": case "artistMovement": { const w = ARTWORKS[d.idx]; assert.equal(label(p), w[2]); wrongs.forEach((x) => assert.ok(x !== w[2] && !(REL[w[2]] || []).includes(x))); break; }
      case "workEra": { const w = ARTWORKS[d.idx]; assert.equal(label(p), ordS(Math.ceil(w[3] / 100)) + " century"); break; }
      case "movementTrait": { const m = MOVEMENTS[d.idx]; assert.equal(label(p), d.rev ? m[3] : m[0]); break; }
      case "movementOrder": case "periodOrder": {
        const got = p.a.order.map((i) => p.choices[i]);
        for (let i = 1; i < got.length; i++) assert.ok(YEAR[got[i - 1]] < YEAR[got[i]], got.join(","));
        break;
      }
      case "periodTrait": assert.equal(label(p), PERIODS[d.idx][0]); break;
      case "composerPeriod": { const c = COMPOSERS[d.idx]; assert.equal(label(p), c[1]); wrongs.forEach((x) => assert.ok(!(c[5] || []).includes(x))); break; }
      case "composerWork": assert.equal(label(p), COMPOSERS[d.idx][0]); break;
      case "composerNationality": { const c = COMPOSERS[d.idx]; assert.equal(label(p), c[2]); wrongs.forEach((x) => assert.ok(!(c[5] || []).includes(x) && !(x.includes("German") && c[2].includes("German")))); break; }
      case "styleTrait": assert.equal(label(p), STYLES[d.idx][0]); break;
      case "styleOrigin": assert.equal(label(p), d.rev ? STYLES[d.idx][0] : STYLES[d.idx][1]); break;
      default: assert.fail("unknown history mode " + d.mode);
    }
  },
  "art.instrument": (p, d) => {
    const { INSTRUMENTS, HOW_LABEL } = BANKS;
    if (d.mode === "ensemble") {
      const SZ = { duet: 2, trio: 3, quartet: 4, quintet: 5, sextet: 6, septet: 7, octet: 8, nonet: 9 };
      if (d.kindQ === "count") assert.equal(p.a.value, SZ[d.name]);
      else if (d.kindQ === "name") assert.equal(label(p), Object.keys(SZ).find((k) => SZ[k] === d.size));
      else assert.equal(p.a.value, [2, 2, 1, 3, 1][d.i]);
      return;
    }
    const it = INSTRUMENTS[d.idx];
    if (d.mode === "name") assert.equal(label(p), it[0] === "snare drum" ? "drum" : it[0]);
    else if (d.mode === "howPlayed") assert.equal(label(p), HOW_LABEL[it[2]]);
    else if (d.mode === "reed") assert.equal(label(p), { none: "no reed (air across or through a hole)", single: "a single reed", double: "a double reed" }[it[4]]);
    else if (d.rev) { assert.equal(label(p), it[0]); p.choices.forEach((c, i) => { if (i !== p.a.index) { const o = INSTRUMENTS.find((x) => x[0] === c); assert.ok(o[1] !== it[1] && !(o[8] || []).includes(it[1])); } }); }
    else { assert.equal(label(p), it[1]); p.choices.forEach((c) => assert.ok(c === it[1] || !(it[8] || []).includes(c))); }
  },
  "art.opposites": (p, d) => {
    const ranks = d.items.map((x) => x[1]);
    const best = d.askMore ? Math.max(...ranks) : Math.min(...ranks);
    assert.equal(ranks.filter((x) => x === best).length, 1, "unique extreme");
    const idx = ranks.indexOf(best);
    assert.ok(label(p).includes(d.items[idx][0]));
  },
};

/* ------------------------------------------------------------ generic shape checks */
function texts(p) {
  const out = [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || [])];
  if (p.a && p.a.display) out.push(p.a.display);
  return out;
}
function shapeCheck(p, s) {
  assert.equal(typeof p.q, "string"); assert.ok(p.q.trim().length > 0, "q");
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every((h) => typeof h === "string" && h.trim()), "hints");
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.trim()), "steps");
  assert.ok(p.data && typeof p.data === "object", "data");
  assert.ok(KINDS.has(p.a.kind), "kind " + p.a.kind);
  for (const t of texts(p)) {
    assert.ok(!/NaN|undefined|\[object|Infinity/.test(t), "bad text: " + t);
    const dollars = (t.replace(/\\\$/g, "").match(/\$/g) || []).length;
    assert.equal(dollars % 2, 0, "stray $ in: " + t);
  }
  if (p.a.kind === "choice" || p.a.kind === "multi" || p.a.kind === "order") {
    assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 6, "2-6 choices");
    assert.equal(new Set(p.choices).size, p.choices.length, "duplicate labels: " + p.choices.join(" | "));
    p.choices.forEach((c) => assert.ok(typeof c === "string" && c.trim()));
  }
  if (p.a.kind === "choice") assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length);
  if (p.a.kind === "order") assert.deepEqual(p.a.order.slice().sort((a, b) => a - b), p.choices.map((_, i) => i));
  if (p.a.kind === "num") assert.ok(Number.isFinite(p.a.value));
  if (p.a.kind === "frac") assert.ok(Number.isInteger(p.a.n) && Number.isInteger(p.a.d) && p.a.d > 1);
  if (p.a.kind === "text") assert.ok(p.a.accept.length >= 1 && p.a.accept.every((x) => typeof x === "string" && x));
  if (p.a.kind === "list" || p.a.kind === "set") assert.ok(p.a.items.length >= 1 && p.a.items.every((i) => KINDS.has(i.kind)));
  if (p.visual) {
    const t = p.visual.type;
    assert.ok(BUILTIN.has(t) || (t.startsWith("arts-") && VISUALS[t]), "visual type " + t);
    if (VISUALS[t]) { const svg = VISUALS[t](p.visual); assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>")); assert.ok(!/NaN|undefined/.test(svg)); }
  }
}

/* ------------------------------------------------------------ tests */
test("subject metadata, skills and coverage", () => {
  assert.equal(SUBJECT.id, "arts");
  assert.equal(SUBJECT.categories.length, 8);
  const cats = new Set(SUBJECT.categories.map((c) => c.id));
  const grades = new Set(GRADES.map((g) => g.id));
  const ids = new Set();
  const perGrade = {};
  for (const s of SKILLS) {
    assert.ok(/^art-/.test(s.id), s.id);
    assert.ok(!ids.has(s.id), "duplicate id " + s.id); ids.add(s.id);
    assert.ok(grades.has(s.grade), "grade " + s.grade);
    assert.ok(cats.has(s.category), "category " + s.category);
    assert.ok(GENERATORS[s.gen], "generator " + s.gen);
    assert.ok(/^art\./.test(s.gen));
    assert.ok(s.name && s.topic);
    perGrade[s.grade] = (perGrade[s.grade] || 0) + 1;
  }
  for (const g of grades) assert.ok((perGrade[g] || 0) >= 6, `grade ${g} has ${perGrade[g] || 0} skills`);
  for (const c of cats) assert.ok(SKILLS.some((s) => s.category === c), "category used " + c);
  for (const [id, g] of Object.entries(GENERATORS).filter(([id]) => CORE_GENS.has(id))) {
    assert.ok(/^art\./.test(id));
    assert.ok(CHK[id], "test solver for " + id);
    const lessons = SKILLS.filter((s) => s.gen === id).map((s) => (typeof g.lesson === "function" ? g.lesson(s.params) : g.lesson));
    lessons.forEach((l) => { assert.ok(typeof l === "string" && l.length > 80, "lesson " + id); assert.ok(!/undefined|NaN/.test(l)); assert.equal((l.replace(/\\\$/g, "").match(/\$/g) || []).length % 2, 0); });
  }
  assert.ok(SKILLS.length >= 110, "about 110+ skills");
});

for (const s of CORE) {
  test(`skill ${s.id} (${s.gen})`, () => {
    const g = GENERATORS[s.gen];
    for (const lv of LEVELS) {
      const seen = new Set();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const p = g.gen(makeRng(`${s.id}:${lv}:${seed}`), lv, s.params);
        try {
          shapeCheck(p, s);
          CHK[s.gen](p, p.data, s);
        } catch (e) {
          e.message = `[${s.id} L${lv} seed ${seed}] ${e.message}\nq: ${p.q}\nchoices: ${(p.choices || []).join(" | ")}\na: ${JSON.stringify(p.a)}\ndata: ${JSON.stringify(p.data).slice(0, 600)}`;
          throw e;
        }
        seen.add(p.q + "|" + (p.choices || []).join("|") + "|" + JSON.stringify(p.visual || ""));
      }
      assert.ok(seen.size >= 3, `${s.id} L${lv}: only ${seen.size} distinct problems`);
      // determinism
      const a = JSON.stringify(g.gen(makeRng("det" + lv), lv, s.params)), b = JSON.stringify(g.gen(makeRng("det" + lv), lv, s.params));
      assert.equal(a, b, "deterministic");
    }
  });
}

test("difficulty: level changes the problems", () => {
  for (const s of CORE) {
    const g = GENERATORS[s.gen];
    const set = (lv) => new Set(Array.from({ length: 40 }, (_, i) => (() => { const p = g.gen(makeRng(`lv:${s.id}:${i}`), lv, s.params); return p.q + JSON.stringify(p.choices || "") + JSON.stringify(p.visual || ""); })()));
    const a = set(1), b = set(5);
    const overlap = [...a].filter((x) => b.has(x)).length;
    assert.ok(overlap < a.size, `${s.id}: level 1 and 5 identical`);
  }
});

test("visuals render many random inputs", () => {
  const r = makeRng("visuals");
  const notes = ["C4", "F#5", "Bb3", "G2", "A5", "C6", "E4", "D#4", "Gb4", "B##3", "Cbb5", "A0", "C8"];
  for (let i = 0; i < 300; i++) {
    const vs = [
      { type: "arts-staff", clef: r.pick(["treble", "bass", "weird"]), notes: r.sample(notes, r.int(0, 5)).map((n) => (r.chance(0.2) ? [n, notes[r.int(0, notes.length - 1)]] : n)), keySig: r.int(-9, 9), time: r.chance() ? [r.int(2, 12), r.pick([2, 4, 8])] : undefined, labels: r.chance() ? ["a", "b"] : undefined },
      { type: "arts-rhythm", items: Array.from({ length: r.int(0, 8) }, () => ({ v: r.pick(["w", "h", "q", "e", "s", "?", "zz"]), dot: r.int(0, 2), rest: r.chance(), tie: r.chance() })), time: r.chance() ? [3, 4] : null, bar: r.chance() },
      { type: "arts-keyboard", start: r.pick(["C3", "C4", "F2", "bad"]), octaves: r.int(0, 6), marks: [{ midi: r.int(40, 90), label: "?" }, { note: r.pick(notes), label: "x" }, { midi: "nope" }], names: r.chance() },
      { type: "arts-wheel", highlight: [r.int(-20, 20), r.int(0, 11)], numbers: r.chance(), marks: r.chance() ? { 3: "?" } : undefined },
      { type: "arts-swatch", colors: Array.from({ length: r.int(0, 14) }, () => r.pick(["#ff0000", "#abc", "red", "javascript:x", "#12345678"])), labels: r.chance() ? ["A", "B", null] : undefined },
    ];
    for (const v of vs) {
      const out = VISUALS[v.type](v);
      assert.ok(typeof out === "string" && (out.startsWith("<svg") || out.startsWith("<div")), v.type);
      assert.ok(!/NaN|undefined/.test(out), v.type + " " + JSON.stringify(v));
    }
  }
  for (const t of Object.keys(VISUALS)) { assert.ok(t.startsWith("arts-")); assert.ok(VISUALS[t]({}).startsWith("<svg")); }
});

test("engine/check.js accepts canonical answers (if present)", async (t) => {
  let check, answerToInput;
  try { ({ check, answerToInput } = await import("../engine/check.js")); } catch { t.skip("engine/check.js not present yet"); return; }
  if (typeof check !== "function" || typeof answerToInput !== "function") { t.skip("check/answerToInput not exported"); return; }
  for (const s of SKILLS) for (const lv of [1, 3, 5]) for (let seed = 0; seed < 5; seed++) {
    const p = GENERATORS[s.gen].gen(makeRng(`chk:${s.id}:${lv}:${seed}`), lv, s.params);
    const res = check(answerToInput(p.a, p), p.a, p);
    assert.ok(res && res.ok, `${s.id} L${lv}: ${JSON.stringify(p.a)} -> ${JSON.stringify(res)}`);
  }
});
