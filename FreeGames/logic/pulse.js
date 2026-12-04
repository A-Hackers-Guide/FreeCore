// Pulse Lanes — song composer, chart generator and judging. Pure (no DOM), so
// node tests can check that charts are deterministic and sit on the beat grid.
//
// A song is composed from a preset (tempo, scale, groove, chord loop) plus a
// seed. composeSong() returns every musical event on a 16th-note grid; the
// game plays those events through WebAudio and makeChart() turns the lead
// melody (and, on Hard, the downbeat kicks) into the notes you tap — so every
// note you hit is a note you hear.
import { mulberry32 } from "../lib/rng.js";

export const LANES = 4;
export const STEPS_PER_BAR = 16;
// Judgement windows in seconds (± around the note time).
export const WINDOWS = { perfect: 0.045, great: 0.09, good: 0.135 };
export const POINTS = { perfect: 300, great: 200, good: 100, miss: 0 };
export const ACC_WEIGHT = { perfect: 1, great: 0.7, good: 0.4, miss: 0 };

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], harmonic: [0, 2, 3, 5, 7, 8, 11],
};
// 16-step drum grooves: x = hit. Each has kick, snare and hat lines.
export const GROOVES = {
  straight: { kick: "x.......x.......", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x." },
  drive: { kick: "x...x...x...x...", snare: "....x.......x...", hat: "xxxxxxxxxxxxxxxx" },
  bounce: { kick: "x.....x...x.....", snare: "....x.......x..x", hat: "x.xxx.xxx.xxx.xx" },
  halftime: { kick: "x......x..x.....", snare: "........x.......", hat: "x.x.x.x.x.x.x.x." },
  shuffle: { kick: "x.....x.x.......", snare: "....x.......x...", hat: "x..x.xx..x.xx..x" },
};

// Song presets. `seed` fixes the melody so a song always sounds (and charts) the same.
export const SONGS = [
  { id: "practice", name: "First Steps", tag: "Practice", bpm: 84, scale: "major", root: 60, prog: [0, 3, 4, 0], groove: "straight", lead: "triangle", seed: 101, bars: 8, color: "#38d9a9", practice: true },
  { id: "drizzle", name: "Neon Drizzle", tag: "Synth pop", bpm: 112, scale: "major", root: 62, prog: [0, 5, 3, 4], groove: "straight", lead: "square", seed: 2024, color: "#f06595" },
  { id: "comet", name: "Copper Comet", tag: "Funk", bpm: 124, scale: "dorian", root: 57, prog: [0, 3, 0, 4], groove: "bounce", lead: "sawtooth", seed: 7331, color: "#ff922b" },
  { id: "moss", name: "Moss & Mirrors", tag: "Downtempo", bpm: 92, scale: "minor", root: 57, prog: [0, 5, 2, 6], groove: "halftime", lead: "triangle", seed: 4410, color: "#69db7c" },
  { id: "kite", name: "Kite Engine", tag: "Chip rush", bpm: 140, scale: "mixolydian", root: 60, prog: [0, 6, 3, 0], groove: "drive", lead: "square", seed: 9001, color: "#4dabf7" },
  { id: "velvet", name: "Velvet Static", tag: "Shuffle", bpm: 104, scale: "harmonic", root: 55, prog: [0, 3, 4, 4], groove: "shuffle", lead: "sawtooth", seed: 5150, color: "#b197fc" },
  { id: "harbor", name: "Glass Harbor", tag: "Dream", bpm: 118, scale: "lydian", root: 64, prog: [0, 1, 5, 4], groove: "straight", lead: "triangle", seed: 6262, color: "#3bc9db" },
  { id: "ferris", name: "Midnight Ferris", tag: "Hyper", bpm: 152, scale: "minor", root: 58, prog: [0, 5, 6, 4], groove: "drive", lead: "square", seed: 8118, color: "#ffd43b" },
];

// A song from any seed (daily / random jam): style picked from the seed.
export function jamSong(seed, name = "Daily Jam") {
  const r = mulberry32(seed >>> 0);
  const scales = Object.keys(SCALES), grooves = Object.keys(GROOVES);
  const progs = [[0, 5, 3, 4], [0, 3, 4, 0], [0, 4, 5, 3], [0, 6, 5, 4], [0, 2, 3, 4], [5, 3, 0, 4]];
  return {
    id: "jam", name, tag: "Seeded", bpm: 96 + r.int(9) * 6, scale: scales[r.int(scales.length)], root: 55 + r.int(9),
    prog: progs[r.int(progs.length)], groove: grooves[r.int(grooves.length)], lead: ["square", "triangle", "sawtooth"][r.int(3)],
    seed: seed >>> 0, color: ["#f06595", "#ff922b", "#69db7c", "#4dabf7", "#b197fc", "#ffd43b"][r.int(6)],
  };
}

export const stepDur = (bpm) => 60 / bpm / 4;

// Song structure: [name, bars, melody density 0..1, drums on]
function sections(song) {
  if (song.practice) return [["intro", 2, 0, true], ["a", song.bars || 8, 0.35, true], ["end", 1, 0, false]];
  return [["intro", 2, 0, true], ["a", 8, 0.5, true], ["b", 8, 0.8, true], ["break", 4, 0.3, false], ["a2", 8, 0.65, true], ["outro", 2, 0, true]];
}

// Scale degree (can be negative / above 7) -> MIDI note.
export function degToMidi(song, deg) {
  const sc = SCALES[song.scale] || SCALES.major, n = sc.length;
  const o = Math.floor(deg / n);
  return song.root + sc[((deg % n) + n) % n] + 12 * o;
}

const POS_WEIGHT = [1, 0.25, 0.55, 0.3, 0.9, 0.25, 0.55, 0.3, 0.95, 0.25, 0.55, 0.3, 0.85, 0.3, 0.6, 0.35];

// Melody degrees stay within [-3, 4] so they map cleanly onto 4 lanes.
const DEG_LO = -3, DEG_HI = 4;

export function composeSong(song) {
  const rng = mulberry32((song.seed >>> 0) ^ 0x9e3779b9);
  const groove = GROOVES[song.groove] || GROOVES.straight;
  const events = []; // { step, kind: kick|snare|hat|bass|pad|lead, midi?, len (steps) }
  const lead = [];
  let bar = 0, deg = 0;
  const secs = sections(song);
  for (const [name, bars, density, drums] of secs) {
    // two-bar motifs, repeated with variation inside a section
    let motif = null;
    for (let b = 0; b < bars; b++, bar++) {
      const base = bar * STEPS_PER_BAR;
      const chord = song.prog[bar % song.prog.length];
      // drums
      const ending = name === "end";
      for (let s = 0; s < 16 && !ending; s++) {
        if (drums || s % 8 === 0) {
          if (groove.kick[s] === "x" && (drums || s === 0)) events.push({ step: base + s, kind: "kick" });
          if (drums && groove.snare[s] === "x") events.push({ step: base + s, kind: "snare" });
          if (drums && groove.hat[s] === "x" && name !== "intro") events.push({ step: base + s, kind: "hat" });
          if (name === "intro" && s % 4 === 2) events.push({ step: base + s, kind: "hat" });
        }
      }
      if (ending) { events.push({ step: base, kind: "kick" }); events.push({ step: base, kind: "pad", midi: degToMidi(song, chord) - 12, len: 16 }); continue; }
      // bass: root on the beat, octave pop on the and-of-3
      for (let s = 0; s < 16; s += 4) events.push({ step: base + s, kind: "bass", midi: degToMidi(song, chord) - 24, len: 3 });
      if (drums) events.push({ step: base + 10, kind: "bass", midi: degToMidi(song, chord) - 12, len: 2 });
      // pad: chord tones held for the bar
      [0, 2, 4].forEach((k) => events.push({ step: base, kind: "pad", midi: degToMidi(song, chord + k) - 12, len: 16 }));
      if (density <= 0) continue;
      // melody rhythm
      if (b % 4 === 0 || !motif) {
        motif = [];
        for (let s = 0; s < 32; s++) {
          const w = POS_WEIGHT[s % 16];
          const p = s % 4 === 0 ? 0.35 + density * 0.6 : s % 2 === 0 ? density * 0.55 : density * density * 0.45;
          if (rng() < p * (0.6 + w * 0.5)) motif.push(s);
        }
        if (!motif.includes(0)) motif.unshift(0);
      }
      const half = (b % 2) * 16;
      const onsets = motif.filter((s) => s >= half && s < half + 16).map((s) => s - half);
      // variation: the 4th bar of a phrase drops some notes and lands on a long note
      const phraseEnd = b % 4 === 3;
      const use = phraseEnd ? onsets.filter((s) => s < 10) : onsets;
      if (phraseEnd && !use.includes(8)) use.push(8);
      use.sort((x, y) => x - y);
      for (let i = 0; i < use.length; i++) {
        const s = use[i];
        const next = i + 1 < use.length ? use[i + 1] : 16;
        const strong = s % 8 === 0;
        if (strong) {
          // snap to the nearest chord tone
          const tones = [chord, chord + 2, chord + 4, chord - 3, chord - 5, chord + 7].filter((d) => d >= DEG_LO && d <= DEG_HI);
          if (tones.length) deg = tones.reduce((a, d) => (Math.abs(d - deg) < Math.abs(a - deg) ? d : a), tones[0]);
        } else {
          const stepBy = [-2, -1, -1, 1, 1, 2, 0][rng.int(7)];
          deg += stepBy;
        }
        if (deg < DEG_LO) deg = DEG_LO + 1;
        if (deg > DEG_HI) deg = DEG_HI - 1;
        const len = Math.max(1, Math.min(next - s, phraseEnd && s === use[use.length - 1] ? 16 - s : 6));
        lead.push({ step: base + s, len, deg });
      }
    }
  }
  for (const n of lead) events.push({ step: n.step, kind: "lead", midi: degToMidi(song, n.deg) + 12, len: n.len });
  const order = { kick: 0, snare: 1, hat: 2, bass: 3, pad: 4, lead: 5 };
  events.sort((a, b) => a.step - b.step || order[a.kind] - order[b.kind]);
  return { song, bpm: song.bpm, stepDur: stepDur(song.bpm), steps: bar * STEPS_PER_BAR, events, lead };
}

export const laneOf = (deg) => Math.max(0, Math.min(LANES - 1, Math.floor((deg - DEG_LO) / 2)));

// Notes for a difficulty (0 Easy, 1 Normal, 2 Hard). Each note:
// { step, t (s), lane, endStep, end (s), hold (bool) }. Sorted by step, then lane.
export function makeChart(comp, diff) {
  const grid = [4, 2, 1][diff] ?? 2, minGap = [4, 2, 1][diff] ?? 2;
  const sd = comp.stepDur;
  const notes = [];
  const laneFree = new Array(LANES).fill(-1); // last step occupied by a hold
  // Candidates: the lead melody, plus drum fills (kicks on Normal+, snares on Hard)
  // where the melody rests, so busy grooves still give you something to tap.
  const cands = comp.lead.map((m) => ({ step: m.step, len: m.len, deg: m.deg, src: "lead" }));
  const leadSteps = new Set(comp.lead.map((m) => m.step));
  const near = (s, r) => { for (let k = -r; k <= r; k++) if (leadSteps.has(s + k)) return true; return false; };
  if (diff >= 1) for (const e of comp.events) {
    if (e.kind === "kick" && e.step % 8 === 0 && !near(e.step, 2)) cands.push({ step: e.step, len: 1, src: "kick" });
    if (diff >= 2 && e.kind === "snare" && !near(e.step, 1)) cands.push({ step: e.step, len: 1, src: "snare" });
  }
  cands.sort((a, b) => a.step - b.step);
  let lastStep = -99, lastLane = 1;
  for (const m of cands) {
    if (m.step % grid) continue;
    if (m.step - lastStep < minGap) continue;
    let lane = m.src === "lead" ? laneOf(m.deg) : m.src === "kick" ? (lastLane >= 2 ? 0 : 3) : (lastLane >= 2 ? 1 : 2);
    if (laneFree[lane] >= m.step) { const alt = [0, 1, 2, 3].find((l) => laneFree[l] < m.step); if (alt == null) continue; lane = alt; }
    let endStep = m.step;
    if (diff >= 2 && m.len >= 6) endStep = m.step + m.len - 1;
    notes.push({ step: m.step, lane, endStep, hold: endStep > m.step });
    laneFree[lane] = endStep;
    lastStep = m.step; lastLane = lane;
  }
  if (diff >= 2) {
    // doubles: a second note on bar downbeats where the kick lands with the melody
    const kicks = new Set(comp.events.filter((e) => e.kind === "kick" && e.step % 16 === 0).map((e) => e.step));
    for (const n of notes.slice()) {
      if (!kicks.has(n.step) || n.step % 32) continue;
      const lane = (n.lane + 2) % LANES;
      if (laneFree[lane] >= n.step && notes.some((o) => o.lane === lane && o.step <= n.step && o.endStep >= n.step)) continue;
      notes.push({ step: n.step, lane, endStep: n.step, hold: false });
    }
  }
  notes.sort((a, b) => a.step - b.step || a.lane - b.lane);
  for (const n of notes) { n.t = n.step * sd; n.end = n.endStep * sd; }
  return notes;
}

// Which judgement does an offset (seconds, press time minus note time) earn? null = too far to count.
export function judge(dt) {
  const a = Math.abs(dt);
  if (a <= WINDOWS.perfect) return "perfect";
  if (a <= WINDOWS.great) return "great";
  if (a <= WINDOWS.good) return "good";
  return null;
}
export function accuracy(counts) {
  const n = counts.perfect + counts.great + counts.good + counts.miss;
  if (!n) return 100;
  return (100 * (counts.perfect * ACC_WEIGHT.perfect + counts.great * ACC_WEIGHT.great + counts.good * ACC_WEIGHT.good)) / n;
}
export function grade(acc, fullCombo = false) {
  if (acc >= 97 && fullCombo) return "S+";
  if (acc >= 94) return "S";
  if (acc >= 88) return "A";
  if (acc >= 78) return "B";
  if (acc >= 65) return "C";
  return "D";
}
// Combo multiplier: +10% every 10 combo, up to x2.
export const comboMul = (combo) => 1 + Math.min(10, Math.floor(combo / 10)) * 0.1;
