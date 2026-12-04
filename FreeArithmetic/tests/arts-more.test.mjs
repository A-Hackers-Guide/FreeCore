// Tests for the Art & music expansion (subjects/arts/more.js, morebanks.js, glossary.js).
// Run from the app folder:  node --test tests/arts-more.test.mjs
// Every answer is recomputed independently from problem.data with this file's own tables:
// letter/semitone arithmetic for pitch, W/H step patterns for scales, 1/16-beat integer units for
// rhythm, stop indices for exposure, plain arithmetic for tempo/ratio/perspective maths.
import test from "node:test";
import assert from "node:assert/strict";
import { SUBJECT, GENERATORS, SKILLS, VISUALS } from "../subjects/arts/index.js";
import { SKILLS as MORE_SKILLS, GENERATORS as MOREG } from "../subjects/arts/more.js";
import { FACTS, GENERATORS as FACTG } from "../subjects/arts/morebanks.js";
import { GLOSSARY } from "../subjects/arts/glossary.js";
import { glossaryProblems } from "../engine/vocab.js";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const SEEDS = 100;
const LEVELS = [1, 2, 3, 4, 5];
const ids = new Set(MORE_SKILLS.map((s) => s.id));
const NEW = SKILLS.filter((s) => ids.has(s.id));
const label = (p) => p.choices[p.a.index];
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

/* ------------------------------------------------------------ independent pitch tables */
const LT = "CDEFGAB";
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SYM = { "-2": "♭♭", "-1": "♭", 0: "", 1: "♯", 2: "♯♯" };
const mod = (a, n) => ((a % n) + n) % n;
function P(s) {
  const m = /^([A-G])(##|bb|#|b)?(-?\d+)$/.exec(s);
  assert.ok(m, "note name " + s);
  return { L: m[1], li: LT.indexOf(m[1]), acc: { "##": 2, "#": 1, b: -1, bb: -2 }[m[2]] || 0, oct: +m[3] };
}
const midiOf = (n) => 12 * (n.oct + 1) + PC[n.L] + n.acc;
const stepOf = (n) => 7 * n.oct + n.li;
const show = (n, oct = false) => n.L + SYM[n.acc] + (oct ? n.oct : "");
const pcOf = (n) => mod(PC[n.L] + n.acc, 12);
function above(n, num, semis) {
  const st = stepOf(n) + num - 1, oct = Math.floor(st / 7), L = LT[mod(st, 7)];
  return { L, li: LT.indexOf(L), acc: midiOf(n) + semis - (12 * (oct + 1) + PC[L]), oct };
}
function below(n, num, semis) {
  const st = stepOf(n) - (num - 1), oct = Math.floor(st / 7), L = LT[mod(st, 7)];
  return { L, li: LT.indexOf(L), acc: midiOf(n) - semis - (12 * (oct + 1) + PC[L]), oct };
}
const MAJI = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11 };
const PERF = new Set([1, 4, 5]);
const ivSemis = (num, q) => { const red = ((num - 1) % 7) + 1, base = MAJI[red] + 12 * Math.floor((num - 1) / 7); return base + (PERF.has(red) ? { P: 0, A: 1, d: -1 }[q] : { M: 0, m: -1, A: 1, d: -2 }[q]); };
const QW = { P: "perfect", M: "major", m: "minor", A: "augmented", d: "diminished" };
const ordS = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
const numWord = (n) => (n === 1 ? "unison" : n === 8 ? "octave" : ordS(n));
const ivLab = (num, q) => `${QW[q]} ${numWord(num)}`;
const PATS = { major: [2, 2, 1, 2, 2, 2, 1], minor: [2, 1, 2, 2, 1, 2, 2], harmonic: [2, 1, 2, 2, 1, 3, 1], melodic: [2, 1, 2, 2, 2, 2, 1] };
function scale7(tonic, type) {
  const out = [tonic];
  for (const s of PATS[type].slice(0, 6)) out.push(above(out[out.length - 1], 2, s));
  assert.equal(new Set(out.map((x) => x.L)).size, 7);
  return out;
}
// Major key with signature k (classic rules: last sharp + half step; second-to-last flat)
function majorFromSig(k) {
  if (k === 0) return P("C4");
  if (k === -1) return P("F4");
  if (k > 0) { const sh = "FCGDAEB".slice(0, k), last = sh[k - 1], L = LT[(LT.indexOf(last) + 1) % 7]; return { L, li: LT.indexOf(L), acc: sh.includes(L) ? 1 : 0, oct: 4 }; }
  const fl = "BEADGCF".slice(0, -k), L = fl[fl.length - 2];
  return { L, li: LT.indexOf(L), acc: -1, oct: 4 };
}
const relMinorOf = (maj) => scale7(maj, "major")[5];
const sigOfScale = (sc) => { const s = sc.filter((n) => n.acc > 0).length, f = sc.filter((n) => n.acc < 0).length; assert.ok(!(s && f)); return s - f; };

/* ------------------------------------------------------------ independent rhythm units (1/16 note) */
const UNITS = { w: 16, h: 8, q: 4, e: 2, s: 1 };
const uOf = (it) => UNITS[it.v] * (it.dot ? 1.5 : 1);
const capOf = (sig) => (sig[0] * 16) / sig[1];
const cntLab = (u) => { const beat = Math.floor(u / 4) + 1, sub = u % 4; return sub === 0 ? String(beat) : `${beat} ${{ 1: "e", 2: "&", 3: "a" }[sub]}`; };

/* ------------------------------------------------------------ checkers */
const CHK = {};
CHK["art.countBeats"] = (p, d) => { assert.equal(p.a.value, d.seq.filter((x) => x === d.target).length); assert.ok(p.q.includes(d.seq.join(" "))); };
CHK["art.oddColor"] = (p, d) => {
  const counts = {}; d.fams.forEach((f) => (counts[f] = (counts[f] || 0) + 1));
  const odd = d.fams.findIndex((f) => counts[f] === 1);
  assert.equal(Object.keys(counts).length, 2); assert.equal(counts[d.fams[odd]], 1);
  assert.equal(p.a.index, odd); assert.deepEqual(p.visual.colors, d.hexes);
  assert.ok(!d.hexes.some((h, i) => i !== odd && h === d.hexes[odd]));
};
CHK["art.soundPattern"] = (p, d) => {
  const len = d.core.length, letter = d.core[d.shown % len], ans = d.units["ABCD".indexOf(letter)];
  assert.ok(d.shown >= 2 * len);
  assert.ok(label(p).endsWith(ans)); assert.equal(p.choices.filter((c) => c.endsWith(ans)).length, 1);
  if (d.visual) assert.equal(p.visual.items.length, d.shown + 1);
};
const RB7 = ["red", "orange", "yellow", "green", "blue", "indigo", "violet"], RB6 = ["red", "orange", "yellow", "green", "blue", "purple"];
const capW = (s) => s[0].toUpperCase() + s.slice(1);
CHK["art.rainbow"] = (p, d) => {
  assert.ok(JSON.stringify(d.seq) === JSON.stringify(RB7) || JSON.stringify(d.seq) === JSON.stringify(RB6));
  if (d.mode === "order") { const got = p.a.order.map((i) => p.choices[i].toLowerCase()); assert.deepEqual(got, got.slice().sort((a, b) => d.seq.indexOf(a) - d.seq.indexOf(b))); return; }
  let exp;
  if (d.mode === "after") { const m = /after (\w+)/.exec(p.q); exp = d.seq[d.seq.indexOf(m[1]) + 1]; }
  else if (d.mode === "before") { const m = /before (\w+)/.exec(p.q); exp = d.seq[d.seq.indexOf(m[1]) - 1]; }
  else if (d.mode === "between") { const m = /between (\w+) and (\w+)/.exec(p.q); const a = d.seq.indexOf(m[1]), b = d.seq.indexOf(m[2]); assert.equal(b - a, 2); exp = d.seq[a + 1]; }
  else exp = p.q.includes("outside") ? d.seq[0] : d.seq[d.seq.length - 1];
  assert.equal(label(p), capW(exp));
};
const SHAPE_LABEL = { circle: "circle", square: "square", triangle: "triangle", rectangle: "rectangle", star: "star", heart: "heart", oval: "oval", pentagon: "pentagon", hexagon: "hexagon", octagon: "octagon", rhombus: "rhombus (diamond)" };
const SIDES = { triangle: 3, square: 4, rectangle: 4, rhombus: 4, pentagon: 5, hexagon: 6, octagon: 8 };
CHK["art.shapeName"] = (p, d) => {
  assert.equal(p.visual.name, d.name);
  if (d.mode === "sides") { assert.equal(p.a.value, SIDES[d.name]); return; }
  assert.equal(label(p), SHAPE_LABEL[d.name]);
  if (d.name === "square") assert.ok(!p.choices.some((c) => c === "rectangle" || c.startsWith("rhombus")), "square is also a rectangle/rhombus");
  if (d.name === "circle") assert.ok(!p.choices.includes("oval"));
};
CHK["art.shapeCount"] = (p, d) => { assert.equal(p.a.value, d.items.filter((it) => it.name === d.target.name && (!d.target.color || it.color === d.target.color)).length); assert.ok(p.a.value >= 1); };
CHK["art.longShort"] = (p, d) => {
  const vals = d.items.map((x) => x[1]), ext = d.askLong ? Math.max(...vals) : Math.min(...vals);
  assert.equal(vals.filter((v) => v === ext).length, 1, "unique extreme");
  const best = d.items.find((x) => x[1] === ext);
  assert.ok(label(p).endsWith(best[0]));
};
const syl = (w) => w.split("-").length;
CHK["art.wordRhythm"] = (p, d) => {
  if (d.mode === "match") {
    const c = syl(d.target);
    const raw = d.opts; assert.equal(raw.length, p.choices.length);
    raw.forEach((w, i) => assert.equal(p.choices[i], w.replace(/-/g, "")));
    assert.equal(raw.filter((w) => syl(w) === c).length, 1); assert.equal(syl(raw[p.a.index]), c); assert.notEqual(raw[p.a.index], d.target);
    return;
  }
  assert.equal(p.a.value, d.words.reduce((s, w) => s + syl(w), 0));
};
const SYLT = { ta: [1, 1], titi: [1, 2], taa: [2, 1], sh: [1, 0] };
CHK["art.syllableRhythm"] = (p, d) => { assert.equal(p.a.value, d.items.reduce((s, k) => s + SYLT[k][d.ask === "beats" ? 0 : 1], 0)); };
const lum = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
CHK["art.lightDark"] = (p, d) => {
  const L = d.hexes.map(lum);
  if (d.ask === "order") { const got = p.a.order.map((i) => L["ABCDEF".indexOf(p.choices[i])]); for (let i = 1; i < got.length; i++) assert.ok(got[i - 1] > got[i]); return; }
  const target = d.ask === "lightest" ? Math.max(...L) : Math.min(...L);
  assert.equal(L.indexOf(target), p.a.index);
};
CHK["art.higherNote"] = (p, d) => {
  const st = d.notes.map((s) => stepOf(P(s)));
  assert.equal(new Set(st).size, st.length);
  const t = d.ask === "lowest" ? Math.min(...st) : Math.max(...st);
  assert.equal(st.indexOf(t), p.a.index);
};
const CONT = { up: "goes up", down: "goes down", same: "stays the same", updown: "goes up, then down", downup: "goes down, then up" };
CHK["art.melodicMotion"] = (p, d) => {
  const st = d.notes.map((s) => stepOf(P(s)));
  if (d.mode === "contour") {
    const diffs = st.slice(1).map((x, i) => Math.sign(x - st[i]));
    let kind;
    if (diffs.every((x) => x === 0)) kind = "same"; else if (diffs.every((x) => x > 0)) kind = "up"; else if (diffs.every((x) => x < 0)) kind = "down";
    else { const k = diffs.findIndex((x) => x !== diffs[0]); assert.ok(diffs.slice(k).every((x) => x === -diffs[0]) && diffs[0] !== 0); kind = diffs[0] > 0 ? "updown" : "downup"; }
    assert.equal(label(p), CONT[kind]);
    return;
  }
  const g = Math.abs(st[1] - st[0]);
  assert.ok(label(p).startsWith(g === 0 ? "repeat" : g === 1 ? "step" : g === 2 ? "skip" : "leap"));
};
CHK["art.barlines"] = (p, d) => {
  const cap = capOf(d.sig), us = d.items.map(uOf), tot = us.reduce((a, b) => a + b, 0);
  assert.equal(tot % cap, 0, "whole measures");
  let acc = 0; for (const u of us) { const before = Math.floor(acc / cap); acc += u; assert.ok(Math.floor((acc - 1e-9) / cap) === before, "no note crosses a bar line"); }
  if (d.mode === "count") assert.equal(p.a.value, tot / cap);
  else { let a = 0, i = 0; while (a < cap) a += us[i++]; assert.equal(a, cap); assert.equal(p.a.value, i); }
};
CHK["art.countRhythm"] = (p, d) => {
  const us = d.items.map(uOf); assert.equal(us.reduce((a, b) => a + b, 0), capOf(d.sig));
  const u = us.slice(0, d.k - 1).reduce((a, b) => a + b, 0);
  assert.equal(label(p), cntLab(u));
  const cnt = p.choices.filter((c) => c === cntLab(u)).length; assert.equal(cnt, 1);
};
CHK["art.danceCounts"] = (p, d) => { const v = d.mode === "total" ? 8 * d.n : d.mode === "groups" ? d.n : (8 * d.n * 60) / d.bpm; assert.ok(near(p.a.value, v)); assert.ok(Number.isInteger(v)); };
const ROWN = ["upstage", "center stage", "downstage"];
const stageName = ([i, j]) => (i === 1 ? (j === 1 ? "center stage" : `center stage ${j === 0 ? "right" : "left"}`) : `${ROWN[i]} ${["right", "center", "left"][j]}`);
const DELTA = { D: [1, 0], U: [-1, 0], SL: [0, 1], SR: [0, -1], AL: [0, -1], AR: [0, 1] }; // actor faces the audience: audience's left = actor's right
CHK["art.stageGrid"] = (p, d) => {
  if (d.mode === "name") {
    assert.equal(label(p), stageName(d.at));
    // the picture is drawn from the audience: first column = stage RIGHT
    assert.equal(p.visual.rows[d.at[0]][d.at[1]], "★");
    return;
  }
  let pos = d.start.slice();
  for (const m of d.moves) { pos = [pos[0] + DELTA[m][0], pos[1] + DELTA[m][1]]; assert.ok(pos.every((x) => x >= 0 && x <= 2)); }
  assert.equal(label(p), stageName(pos));
};
CHK["art.radial"] = (p, d) => { assert.equal(360 % d.n, 0); const v = d.mode === "angle" ? 360 / d.n : d.mode === "count" ? d.n : (d.k * 360) / d.n; assert.ok(near(p.a.value, v)); };
CHK["art.paintRatio"] = (p, d) => {
  const S = d.parts.reduce((a, b) => a + b, 0);
  let v;
  if (d.mode === "three" || d.mode === "total") v = (d.total / S) * d.parts[d.ask];
  else if (d.mode === "percent") v = (100 * d.parts[0]) / S;
  else v = (d.given / d.parts[0]) * d.parts[1];
  assert.ok(near(p.a.value, v)); assert.ok(Number.isInteger(v), "whole-number answer");
};
CHK["art.tempoMath"] = (p, d) => {
  let v;
  if (d.mode === "beats") v = (d.bpm * d.sec) / 60;
  else if (d.mode === "secPerBeat") v = d.rev ? d.bpm : 60 / d.bpm;
  else if (d.mode === "length") v = d.rev ? (d.sec * d.bpm) / 60 / d.top : (d.M * d.top * 60) / d.bpm;
  else if (d.mode === "bpm") v = (d.N * 60) / d.sec;
  else { const f = { quarter: 1, eighth: 1 / 2, dottedEighth: 3 / 4, sixteenth: 1 / 4, half: 2, triplet: 1 / 3 }[d.kind]; v = (60000 / d.bpm) * f; }
  assert.ok(near(p.a.value, v, 1e-6), `${p.a.value} vs ${v}`);
};
CHK["art.enharmonic"] = (p, d) => {
  const g = P(d.given), a = P(d.ans);
  assert.equal(pcOf(a), pcOf(g)); assert.notEqual(a.L, g.L); assert.equal(label(p), show(a));
  // all other options are a different key
  const parseLab = (s) => { const m = /^([A-G])(♯♯|♭♭|♯|♭)?$/.exec(s); assert.ok(m, s); return { L: m[1], acc: { "♯♯": 2, "♭♭": -2, "♯": 1, "♭": -1 }[m[2]] || 0 }; };
  p.choices.forEach((c, i) => { if (i !== p.a.index) assert.notEqual(pcOf(parseLab(c)), pcOf(g), "second correct option " + c); });
};
CHK["art.gridMethod"] = (p, d) => {
  let v;
  if (d.mode === "squares") v = d.k * d.S; else if (d.mode === "factor") v = d.S / d.s; else if (d.mode === "canvas") v = d.W / d.cols;
  else if (d.mode === "reverse") v = d.L * d.s / d.S; else v = (d.len / d.s) * d.S;
  assert.ok(near(p.a.value, v)); assert.ok(Number.isInteger(v));
};
const DEGN = ["tonic", "supertonic", "mediant", "subdominant", "dominant", "submediant", "leading tone"];
const SOL = ["do", "re", "mi", "fa", "sol", "la", "ti"];
CHK["art.scaleDegree"] = (p, d) => {
  const t = P(d.tonic), sc = scale7(t, d.minor ? "minor" : "major");
  if (d.minor) assert.equal(midiOf(sc[0]) + 12 - midiOf(sc[6]), 2, "natural minor 7th is a whole step below");
  const names = d.minor ? DEGN.slice(0, 6).concat(["subtonic"]) : DEGN;
  if (d.dir === "degree") assert.equal(label(p), names[d.deg]);
  else if (d.dir === "syll") assert.equal(label(p), SOL[d.deg]);
  else if (d.dir === "key") { assert.equal(label(p), show(t)); assert.ok(p.q.includes(show(sc[d.deg]))); }
  else assert.equal(label(p), show(sc[d.deg]));
  if (d.dir !== "degree" && d.dir !== "syll") assert.equal(p.choices.filter((c) => c === label(p)).length, 1);
};
CHK["art.pentatonic"] = (p, d) => {
  const t = P(d.tonic);
  const sc = d.type === "major" ? [0, 1, 2, 4, 5].map((i) => scale7(t, "major")[i]) : [0, 2, 3, 4, 6].map((i) => scale7(t, "minor")[i]);
  const semis = sc.map((x) => mod(midiOf(x) - midiOf(t), 12));
  assert.deepEqual(semis, d.type === "major" ? [0, 2, 4, 7, 9] : [0, 3, 5, 7, 10]);
  if (d.mode === "missing") assert.equal(label(p), show(sc[d.i]));
  else if (d.mode === "notIn") {
    const pcs = new Set(sc.map(pcOf));
    const out = P(d.out); assert.ok(!pcs.has(pcOf(out))); assert.equal(label(p), show(out));
    d.opts.forEach((s, i) => { if (i !== p.a.index) assert.ok(sc.some((x) => show(x) === show(P(s)))); });
  } else assert.equal(label(p), sc.map((x) => show(x)).join(" "));
};
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
CHK["art.aspect"] = (p, d) => {
  if (d.mode === "scale") { const v = d.askLong ? d.b * d.f : d.a * d.f; assert.ok(near(p.a.value, v)); return; }
  if (d.mode === "same") {
    const red = (x, y) => `${x / gcd(x, y)}:${y / gcd(x, y)}`, t = red(d.t[0], d.t[1]);
    const ok = p.choices.map((c) => { const m = /(\d+) × (\d+)/.exec(c); return red(+m[1], +m[2]) === t; });
    assert.equal(ok.filter(Boolean).length, 1); assert.ok(ok[p.a.index]); assert.notEqual(label(p), `${d.t[0]} × ${d.t[1]}`);
    return;
  }
  if (d.mode === "dpi") { assert.equal(p.a.value, d.ask === "px" ? d.inch * d.ppi : d.px / d.ppi); return; }
  const g = gcd(d.w, d.h); assert.equal(label(p), `${d.w / g} : ${d.h / g}`);
};
CHK["art.keyAcc"] = (p, d) => {
  if (d.mode === "list" || d.mode === "listMinor") {
    const maj = majorFromSig(d.k), t = d.minor ? relMinorOf(maj) : maj;
    assert.equal(show(t), show(P(d.tonic)));
    const sc = scale7(maj, "major");
    const acc = sc.filter((n) => n.acc !== 0);
    const order = d.k > 0 ? "FCGDAEB" : "BEADGCF";
    const exp = acc.sort((a, b) => order.indexOf(a.L) - order.indexOf(b.L)).map((n) => show(n)).join(", ");
    assert.equal(label(p), exp);
    return;
  }
  if (d.mode === "minorName") { assert.equal(label(p), `${show(relMinorOf(majorFromSig(d.k)))} minor`); assert.equal(sigOfScale(scale7(majorFromSig(d.k), "major")), d.k); return; }
  if (d.mode === "inKey") {
    const maj = majorFromSig(d.k), t = d.minor ? relMinorOf(maj) : maj;
    const sc = scale7(t, d.minor ? "minor" : "major");
    assert.equal(label(p), show(sc.find((n) => n.li === d.letter)));
    return;
  }
  const t = relMinorOf(majorFromSig(d.k)), sc = scale7(t, "harmonic");
  assert.equal(midiOf(t) + 12 - midiOf(sc[6]), 1);
  assert.equal(label(p), show(sc[6]));
};
const TRIQ = { major: [[3, "M"], [5, "P"]], minor: [[3, "m"], [5, "P"]], diminished: [[3, "m"], [5, "d"]], augmented: [[3, "M"], [5, "A"]],
  "dominant 7th": [[3, "M"], [5, "P"], [7, "m"]], "major 7th": [[3, "M"], [5, "P"], [7, "M"]], "minor 7th": [[3, "m"], [5, "P"], [7, "m"]], "half-diminished 7th": [[3, "m"], [5, "d"], [7, "m"]], "diminished 7th": [[3, "m"], [5, "d"], [7, "d"]] };
const chordOf = (root, q) => [root, ...TRIQ[q].map(([n, qq]) => above(root, n, ivSemis(n, qq)))];
CHK["art.chordTones"] = (p, d) => {
  const ch = chordOf(P(d.root), d.qual);
  const tone = ch[[1, 3, 5, 7].indexOf(d.tone)];
  assert.equal(label(p), show(tone));
  assert.equal(mod(tone.li - P(d.root).li, 7), d.tone - 1, "letter distance");
  assert.equal(p.choices.filter((c) => c === show(tone)).length, 1);
};
const SER = { 2: 12, 3: 19, 4: 24, 5: 28, 6: 31, 8: 36 };
CHK["art.harmonics"] = (p, d) => {
  if (d.mode === "harmonic") assert.equal(p.a.value, d.f * d.h);
  else if (d.mode === "which") assert.equal(p.a.value, d.F / d.f);
  else if (d.mode === "wavelength") { if (d.rev) assert.equal(p.a.value, Math.round(343 / d.lam)); else assert.ok(near(p.a.value, Math.round((343 / d.f) * 100) / 100)); }
  else if (d.mode === "beats") { if (d.rev) assert.ok(near(p.a.value, d.f1 + d.s * d.d)); else assert.ok(near(p.a.value, Math.abs(d.f1 - d.f2))); }
  else {
    const f = P(d.fund), lab = label(p), m = /^([A-G])(♯♯|♭♭|♯|♭)?(-?\d+)$/.exec(lab);
    const n = { L: m[1], li: LT.indexOf(m[1]), acc: { "♯♯": 2, "♭♭": -2, "♯": 1, "♭": -1 }[m[2]] || 0, oct: +m[3] };
    assert.equal(midiOf(n) - midiOf(f), SER[d.h]);
    // ratio check: h * f(fund) is within 15 cents of the equal-tempered note
    const cents = 1200 * Math.log2(d.h / 2 ** (SER[d.h] / 12)); assert.ok(Math.abs(cents) < 15);
    // letter must be the diatonic one (e.g. the 5th harmonic of C is E, not F♭)
    const num = { 12: 8, 19: 12, 24: 15, 28: 17, 31: 19, 36: 22 }[SER[d.h]];
    assert.equal(stepOf(n) - stepOf(f), num - 1);
  }
};
CHK["art.sightSize"] = (p, d) => {
  if (d.mode === "ratio") { assert.equal(p.a.kind, "frac"); assert.equal(p.a.n, 1); assert.equal(p.a.d, d.k); return; }
  if (d.mode === "distance") assert.ok(near(p.a.value, (d.H * d.d) / (d.h / 100), 1e-6));
  else assert.ok(near(p.a.value, (d.H * d.d * 100) / d.D, 1e-9));
};
const FS = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22];
const SHT = [1, 1 / 2, 1 / 4, 1 / 8, 1 / 15, 1 / 30, 1 / 60, 1 / 125, 1 / 250, 1 / 500, 1 / 1000, 1 / 2000];
const ISO = [100, 200, 400, 800, 1600, 3200, 6400];
CHK["art.exposure"] = (p, d) => {
  if (d.mode === "stops" || d.mode === "light") {
    const list = d.kind === "f" ? FS : d.kind === "t" ? SHT : ISO;
    // stops from actual values: f-number squared ratio / time ratio / ISO ratio (nominal values round to whole stops)
    const ratio = d.kind === "f" ? (list[d.a] / list[d.b]) ** 2 : list[d.a] / list[d.b];
    const stops = Math.round(Math.abs(Math.log2(ratio)));
    assert.equal(p.a.value, d.mode === "stops" ? stops : 2 ** stops);
    return;
  }
  // equivalence: light ∝ t × ISO / N²; must stay (nearly) constant
  const tFor = (lab) => { const m = /^(?:1\/(\d+)|(\d+)) s$/.exec(lab); return m[1] ? 1 / +m[1] : +m[2]; };
  const iso0 = ISO[d.ii], iso1 = ISO[d.ii + d.di];
  const e0 = (SHT[d.ti] * iso0) / FS[d.fi] ** 2;
  const vals = p.choices.map((c) => Math.abs(Math.log2(((tFor(c) * iso1) / FS[d.fi + d.df] ** 2) / e0)));
  const best = Math.min(...vals);
  assert.ok(best < 0.2, "equivalent exposure within a fifth of a stop"); assert.equal(vals.indexOf(best), p.a.index);
  assert.equal(vals.filter((v) => v < 0.5).length, 1);
};
CHK["art.hueMath"] = (p, d) => {
  if (d.mode === "name") { assert.equal(label(p), { 0: "red", 60: "yellow", 120: "green", 180: "cyan", 240: "blue", 300: "magenta" }[d.h]); return; }
  const nums = (p.q.match(/\*\*(\d+)°\*\*/g) || []).map((x) => +x.replace(/\D/g, ""));
  const all = (p.q.match(/(\d+)°/g) || []).map((x) => parseInt(x));
  const h = d.h, v = p.a.value;
  assert.ok(v >= 0 && v < 360);
  const w = (x) => mod(x, 360);
  if (d.mode === "comp") assert.equal(v, w(h + 180));
  else if (d.mode === "triad") { assert.deepEqual(new Set([h, nums[1], v]), new Set([h, w(h + 120), w(h + 240)])); }
  else if (d.mode === "analog") assert.deepEqual(new Set([nums[1], v]), new Set([w(h - 30), w(h + 30)]));
  else if (d.mode === "split") assert.deepEqual(new Set([nums[1], v]), new Set([w(h + 150), w(h + 210)]));
  else { const seg = /Three of them are \*\*([^*]+)\*\*/.exec(p.q)[1]; const shown = (seg.match(/\d+/g) || []).map(Number).concat([v]); assert.equal(shown.length, 4); assert.deepEqual(new Set(shown), new Set([0, 90, 180, 270].map((x) => w(h + x)))); }
};
CHK["art.compoundInterval"] = (p, d) => {
  const simple = d.num - 7;
  if (d.mode === "simple") assert.equal(label(p), ivLab(simple, d.qual));
  else if (d.mode === "name") assert.equal(label(p), ivLab(d.num, d.qual));
  else if (d.mode === "semis") assert.equal(p.a.value, 12 + ivSemis(simple, d.qual));
  else {
    const r = P(d.root), t = above(r, d.num, ivSemis(d.num, d.qual));
    assert.equal(label(p), show(t, true)); assert.equal(midiOf(t) - midiOf(r), 12 + ivSemis(simple, d.qual));
  }
};
const TR = { "B♭ clarinet": [2, 2], "B♭ trumpet": [2, 2], "B♭ tenor saxophone": [9, 14], "E♭ alto saxophone": [6, 9], "F French horn": [5, 7], "E♭ baritone saxophone": [13, 21] };
CHK["art.transposeInstr"] = (p, d) => {
  const [num, semis] = TR[d.inst];
  if (d.mode === "key") {
    const concert = majorFromSig(d.k), written = above(concert, num, semis);
    assert.equal(label(p), `${show(written)} major`);
    // written key's signature from its own scale
    const sig = sigOfScale(scale7(written, "major")); assert.ok(Math.abs(sig) <= 7);
    return;
  }
  const s = P(d.src), t = d.mode === "concert" ? below(s, num, semis) : above(s, num, semis);
  assert.equal(label(p), show(t));
  assert.equal(mod((d.mode === "concert" ? midiOf(s) - midiOf(t) : midiOf(t) - midiOf(s)) - semis, 12), 0);
};
const F3 = ["5/3 (root position)", "6", "6/4"], F7 = ["7", "6/5", "4/3", "4/2"], INVN = ["root position", "first inversion", "second inversion", "third inversion"];
CHK["art.figured"] = (p, d) => {
  const figs = d.sev ? F7 : F3;
  if (d.mode === "symbol") { assert.equal(label(p), figs[d.inv]); assert.ok(p.q.includes(INVN[d.inv])); return; }
  if (d.mode === "meaning") { assert.equal(label(p), `a ${d.sev ? "seventh chord" : "triad"} in ${INVN[d.inv]}`); return; }
  if (d.mode === "bass") { const ch = chordOf(P(d.root), d.qual); assert.equal(label(p), show(ch[d.inv])); return; }
  // identify: find the root by stacking thirds, then which member is in the bass
  const ns = d.notes.map(P);
  assert.equal(ns.length, d.sev ? 4 : 3);
  for (let i = 1; i < ns.length; i++) assert.ok(midiOf(ns[i]) > midiOf(ns[i - 1]), "ascending voicing");
  let rootIdx = -1;
  for (let i = 0; i < ns.length; i++) { const lets = ns.map((n) => mod(n.li - ns[i].li, 7)).sort(); if (JSON.stringify(lets) === JSON.stringify(d.sev ? [0, 2, 4, 6] : [0, 2, 4])) rootIdx = i; }
  assert.ok(rootIdx >= 0);
  const bassMember = mod(ns[0].li - ns[rootIdx].li, 7) / 2; // 0 root, 1 third, 2 fifth, 3 seventh
  assert.equal(label(p), figs[bassMember]);
};
const SPAT = { "major": [2, 2, 1, 2, 2, 2, 1], "natural minor": [2, 1, 2, 2, 1, 2, 2], "harmonic minor": [2, 1, 2, 2, 1, 3, 1], "melodic minor (ascending)": [2, 1, 2, 2, 2, 2, 1], "major pentatonic": [2, 2, 3, 2, 3], "minor pentatonic": [3, 2, 2, 3, 2], "whole-tone": [2, 2, 2, 2, 2, 2] };
CHK["art.scaleId"] = (p, d) => {
  const ns = d.notes.map(P), steps = ns.slice(1).map((n, i) => midiOf(n) - midiOf(ns[i]));
  const match = Object.keys(SPAT).filter((k) => JSON.stringify(SPAT[k]) === JSON.stringify(steps));
  assert.equal(match.length, 1); assert.equal(label(p), match[0]);
  if (steps.length === 7) assert.equal(new Set(ns.slice(0, 7).map((n) => n.L)).size, 7, "one of each letter");
  p.choices.forEach((c) => assert.ok(SPAT[c]));
};
CHK["art.facts"] = (p, d) => {
  const it = FACTS[d.bank].items[d.idx];
  assert.equal(label(p), it[2]);
  p.choices.forEach((c, i) => { if (i !== p.a.index) assert.ok(it[3].includes(c)); });
};
const capF = (s) => s.charAt(0).toUpperCase() + s.slice(1);
CHK["art.vocab"] = (p, d, s) => {
  const t = GLOSSARY.find((x) => x.term === d.term);
  assert.ok(t);
  const GI = Object.fromEntries(GRADES.map((g, i) => [g.id, i]));
  assert.ok(GI[t.grade] >= GI[s.params.from] && GI[t.grade] <= GI[s.params.to], "term in grade window");
  assert.equal(label(p), d.mode === "meaning" ? capF(t.def) : t.term);
};
// re-used generator from music.js (bass clef octave/ledger skills)
CHK["art.staffNote"] = (p, d) => {
  if (d.mode === "ledger") {
    const pos = d.pos; const cnt = pos < 0 ? Math.floor(-pos / 2) : pos > 8 ? Math.floor((pos - 8) / 2) : 0;
    assert.equal(p.a.value, cnt);
    const n = P(d.note); assert.equal(stepOf(n) - (d.clef === "bass" ? 2 * 7 + 4 : 4 * 7 + 2), pos);
    return;
  }
  const n = P(d.note); assert.equal(stepOf(n) - (d.clef === "bass" ? 2 * 7 + 4 : 4 * 7 + 2), d.pos);
  assert.equal(label(p), d.mode === "octave" ? show(n, true) : show(n));
};

/* ------------------------------------------------------------ shape checks */
function texts(p) { return [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || [])]; }
function shapeCheck(p) {
  assert.ok(typeof p.q === "string" && p.q.trim());
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 1);
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1);
  for (const t of texts(p)) {
    assert.ok(typeof t === "string" && t.trim().length, "empty text");
    assert.ok(!/NaN|undefined|\[object|Infinity|null/.test(t), "bad text: " + t);
    assert.equal((t.replace(/\\\$/g, "").match(/\$/g) || []).length % 2, 0, "unbalanced $: " + t);
  }
  assert.ok(p.data && typeof p.data === "object", "data");
  if (p.a.kind === "choice" || p.a.kind === "order") {
    assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 6, "2-6 choices");
    assert.equal(new Set(p.choices).size, p.choices.length, "duplicate choices: " + p.choices.join(" | "));
  }
  if (p.a.kind === "choice") assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length);
  if (p.a.kind === "order") assert.deepEqual(p.a.order.slice().sort((a, b) => a - b), p.choices.map((_, i) => i));
  if (p.a.kind === "num") assert.ok(Number.isFinite(p.a.value));
  if (p.visual) {
    const t = p.visual.type;
    if (VISUALS[t]) { const svg = VISUALS[t](p.visual); assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>")); assert.ok(!/NaN|undefined/.test(svg)); }
  }
}

/* ------------------------------------------------------------ tests */
test("expansion: metadata, coverage and per-grade counts", () => {
  const cats = new Set(SUBJECT.categories.map((c) => c.id));
  const all = new Set();
  for (const s of SKILLS) { assert.ok(!all.has(s.id), "duplicate id " + s.id); all.add(s.id); }
  const per = {};
  for (const s of NEW) {
    assert.ok(/^art-/.test(s.id)); assert.ok(cats.has(s.category), s.id); assert.ok(GENERATORS[s.gen], s.gen); assert.ok(/^art\./.test(s.gen));
    assert.ok(CHK[s.gen], "independent checker for " + s.gen);
    per[s.grade] = (per[s.grade] || 0) + 1;
    const g = GENERATORS[s.gen], l = typeof g.lesson === "function" ? g.lesson(s.params) : g.lesson;
    assert.ok(typeof l === "string" && l.length > 120, "lesson " + s.id); assert.ok(!/undefined|NaN/.test(l));
    assert.equal((l.replace(/\\\$/g, "").match(/\$/g) || []).length % 2, 0, "lesson $ " + s.id);
  }
  for (const g of GRADES) {
    assert.ok((per[g.id] || 0) >= 8, `grade ${g.id}: ${per[g.id] || 0} new skills`);
    assert.ok(SKILLS.filter((s) => s.grade === g.id).length >= 15, `grade ${g.id} total`);
    assert.ok(NEW.filter((s) => s.grade === g.id && s.gen === "art.vocab").length <= 1, "one vocab skill per grade");
  }
  for (const id of [...Object.keys(MOREG), ...Object.keys(FACTG)]) assert.ok(/^art\./.test(id) && CHK[id], id);
});

test("glossary is clean and large", () => {
  assert.ok(GLOSSARY.length >= 120, "glossary size " + GLOSSARY.length);
  assert.deepEqual(glossaryProblems(GLOSSARY, SUBJECT.categories.map((c) => c.id)), []);
  for (const t of GLOSSARY) assert.ok(t.ex, "example for " + t.term);
});

test("fact banks: size, distractors, uniqueness", () => {
  for (const [k, b] of Object.entries(FACTS)) {
    assert.ok(b.items.length >= 10, `${k} has ${b.items.length} items`);
    assert.ok(typeof b.lesson === "string" && b.lesson.length > 120 && b.hint);
    const qs = new Set();
    for (const [lv, q, a, wr, why] of b.items) {
      assert.ok([1, 2, 3].includes(lv)); assert.ok(q && a && why);
      assert.ok(!qs.has(q), "duplicate question " + q); qs.add(q);
      assert.ok(wr.length >= 3, k + ": 3+ wrongs for " + q);
      assert.ok(!wr.includes(a), k + ": answer among wrongs " + q);
      assert.equal(new Set(wr).size, wr.length);
      assert.ok(!/\$/.test(q + a + wr.join("") + why));
    }
  }
});

for (const s of NEW) {
  test(`new skill ${s.id} (${s.gen})`, () => {
    const g = GENERATORS[s.gen];
    for (const lv of LEVELS) {
      const seen = new Set();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const p = g.gen(makeRng(`${s.id}:${lv}:${seed}`), lv, s.params);
        try { shapeCheck(p); CHK[s.gen](p, p.data, s); }
        catch (e) { e.message = `[${s.id} L${lv} seed ${seed}] ${e.message}\nq: ${p.q}\nchoices: ${(p.choices || []).join(" | ")}\na: ${JSON.stringify(p.a)}\ndata: ${JSON.stringify(p.data).slice(0, 600)}`; throw e; }
        seen.add(p.q + "|" + (p.choices || []).join("|") + "|" + JSON.stringify(p.visual || ""));
      }
      assert.ok(seen.size >= 3, `${s.id} L${lv}: only ${seen.size} distinct problems`);
      const a = JSON.stringify(g.gen(makeRng("det" + lv), lv, s.params)), b = JSON.stringify(g.gen(makeRng("det" + lv), lv, s.params));
      assert.equal(a, b, "deterministic");
    }
  });
}

test("expansion difficulty: level 1 and level 5 differ", () => {
  for (const s of NEW) {
    const g = GENERATORS[s.gen];
    const set = (lv) => new Set(Array.from({ length: 40 }, (_, i) => { const p = g.gen(makeRng(`lv:${s.id}:${i}`), lv, s.params); return p.q + JSON.stringify(p.choices || "") + JSON.stringify(p.visual || ""); }));
    const a = set(1), b = set(5);
    assert.ok([...a].filter((x) => b.has(x)).length < a.size, `${s.id}: level 1 and 5 identical`);
  }
});

test("expansion answers pass engine/check.js", async () => {
  const { check, answerToInput } = await import("../engine/check.js");
  for (const s of NEW) for (const lv of LEVELS) for (let seed = 0; seed < 8; seed++) {
    const p = GENERATORS[s.gen].gen(makeRng(`chk:${s.id}:${lv}:${seed}`), lv, s.params);
    const res = check(answerToInput(p.a, p), p.a, p);
    assert.ok(res && res.ok, `${s.id} L${lv}: ${JSON.stringify(p.a)} -> ${JSON.stringify(res)}`);
  }
});

test("enharmonic spelling spot checks", () => {
  // the major third above E is G sharp; the leading tone of C harmonic minor is B natural
  assert.equal(show(above(P("E4"), 3, 4)), "G♯");
  assert.equal(show(scale7(relMinorOf(majorFromSig(-3)), "harmonic")[6]), "B");
  assert.equal(show(below(P("E4"), 2, 2)), "D"); // written E on B♭ trumpet sounds D
  assert.equal(show(below(P("C4"), 6, 9)), "E♭"); // written C on alto sax sounds E♭
});
