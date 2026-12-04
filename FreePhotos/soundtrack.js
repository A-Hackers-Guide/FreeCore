// Generative soundtrack for movies and slideshows, synthesised on this device
// with Web Audio (no audio files, nothing downloaded). Each mood has a chord
// progression, soft pads, bass, a gentle arpeggio, bells and (for some moods)
// light percussion. A seeded random generator picks the progression and the
// patterns, so the same seed always plays the same music. Notes are scheduled
// a bar ahead on the AudioContext clock and the music loops indefinitely.
//
// The pure parts (scales, chords, progressions, patterns, note → frequency)
// are exported and run in node without a DOM (tests/media.test.mjs).

export const MOODS = [["calm", "Calm"], ["happy", "Happy"], ["dreamy", "Dreamy"], ["upbeat", "Upbeat"], ["cinematic", "Cinematic"]];

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
};

// root: MIDI note of the key (pads sit in that octave). progs: chords as scale degrees (0 = I).
// Levels 0..1 per instrument; send = echo amount; arpRate = notes per beat.
export const MOOD_DEFS = {
  calm: { bpm: 70, root: 60, scale: "major", barsPerChord: 1, progs: [[0, 5, 3, 4], [0, 3, 0, 4], [5, 3, 0, 4], [0, 2, 3, 4]], pad: 0.5, padWave: "triangle", cutoff: 1500, bass: 0.35, bassRhythms: [[[0, 4]], [[0, 3], [3, 1]], [[0, 2], [2, 2]]], arp: 0.16, arpRate: 2, bell: 0.1, perc: 0, send: 0.35 },
  happy: { bpm: 104, root: 62, scale: "major", barsPerChord: 1, progs: [[0, 4, 5, 3], [0, 3, 4, 3], [0, 5, 1, 4], [3, 4, 0, 0]], pad: 0.3, padWave: "sawtooth", cutoff: 2200, bass: 0.4, bassRhythms: [[[0, 1.5], [1.5, 0.5], [2, 1.5], [3.5, 0.5]], [[0, 1], [1, 1], [2, 1], [3, 1]], [[0, 2], [2, 1], [3, 1]]], arp: 0.2, arpRate: 4, bell: 0.12, perc: 0.35, send: 0.22 },
  dreamy: { bpm: 62, root: 65, scale: "lydian", barsPerChord: 2, progs: [[0, 1, 5, 4], [0, 2, 5, 1], [0, 4, 1, 5]], pad: 0.55, padWave: "sine", cutoff: 1800, bass: 0.25, bassRhythms: [[[0, 8]], [[0, 4], [4, 4]]], arp: 0.12, arpRate: 2, bell: 0.2, perc: 0, send: 0.55 },
  upbeat: { bpm: 118, root: 57, scale: "major", barsPerChord: 1, progs: [[5, 3, 0, 4], [0, 4, 5, 3], [0, 0, 3, 4], [3, 0, 4, 5]], pad: 0.26, padWave: "sawtooth", cutoff: 2600, bass: 0.5, bassRhythms: [[[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 0.5], [2.5, 0.5], [3, 0.5], [3.5, 0.5]], [[0, 0.75], [0.75, 0.75], [1.5, 0.5], [2, 0.75], [2.75, 0.75], [3.5, 0.5]]], arp: 0.18, arpRate: 4, bell: 0.08, perc: 1, send: 0.18 },
  cinematic: { bpm: 76, root: 50, scale: "minor", barsPerChord: 1, progs: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6], [0, 5, 3, 4]], pad: 0.6, padWave: "sawtooth", cutoff: 1100, bass: 0.45, bassRhythms: [[[0, 4]], [[0, 2.5], [2.5, 1.5]]], arp: 0.1, arpRate: 2, bell: 0.14, perc: 0.5, send: 0.5 },
};
export const BEATS_PER_BAR = 4;

/* ------------------------------------------------------------ pure helpers */

// Small fast seeded PRNG → () => [0, 1)
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Mixes any number of integers / strings into one 32-bit seed.
export function hashSeed(...parts) {
  let h = 0x811c9dc5;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    h ^= 0xff; h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
export const rng = (...parts) => mulberry32(hashSeed(...parts));

export const noteFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const NAMES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
// "A4" → 69, "C#3" → 49, "Bb2" → 46
export function noteToMidi(name) {
  const m = /^([a-g])([#b]?)(-?\d)$/i.exec(String(name).trim());
  if (!m) return NaN;
  return NAMES[m[1].toLowerCase()] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (+m[3] + 1) * 12;
}

const moodDef = (mood) => MOOD_DEFS[mood] || MOOD_DEFS.calm;
// MIDI note of a scale degree (any integer; 7 = an octave up).
export function degreeToMidi(def, degree) {
  const sc = SCALES[def.scale] || SCALES.major;
  const o = Math.floor(degree / 7), d = ((degree % 7) + 7) % 7;
  return def.root + sc[d] + 12 * o;
}
// Triad (or 7th chord) built on a scale degree.
export function chordNotes(def, degree, { seventh = false } = {}) {
  const out = [0, 2, 4].map((k) => degreeToMidi(def, degree + k));
  if (seventh) out.push(degreeToMidi(def, degree + 6));
  return out;
}
export function progressionFor(mood, seed = 1) {
  const def = moodDef(mood);
  return def.progs[Math.floor(rng(seed, mood, "prog")() * def.progs.length)];
}
// The chords (MIDI notes) of one loop of the progression.
export const chordsFor = (mood, seed = 1) => progressionFor(mood, seed).map((d) => chordNotes(moodDef(mood), d, { seventh: mood === "dreamy" }));
// Folds chord notes into [low, low + 12) and sorts them: smooth pad voicings.
export function voiceChord(notes, low) {
  return notes.map((m) => low + ((((m - low) % 12) + 12) % 12)).sort((a, b) => a - b);
}
// Chord root in the bass octave (two octaves under the key).
export const bassNote = (def, midi) => def.root - 24 + ((((midi - def.root) % 12) + 12) % 12);
export const barSeconds = (mood) => (BEATS_PER_BAR * 60) / moodDef(mood).bpm;

// Everything that plays in one bar. Times and lengths are in beats from the bar start.
// Events: { inst: "pad", notes: [...] } or { inst: "bass"|"arp"|"bell"|"kick"|"hat"|"clap"|"boom", midi? }, plus t, dur, vel.
export function barEvents(mood, seed, bar) {
  const def = moodDef(mood);
  const bpc = def.barsPerChord || 1;
  const chords = chordsFor(mood, seed);
  const root = chords[Math.floor(bar / bpc) % chords.length];
  const chord = voiceChord(root, def.root - 3);
  const inChord = bar % bpc;                        // which bar of the chord
  const section = Math.floor(bar / 8);              // patterns change every 8 bars
  const rs = rng(seed, mood, "section", section);
  const rb = rng(seed, mood, "bar", bar);
  const B = BEATS_PER_BAR;
  const ev = [];
  if (def.pad && inChord === 0) ev.push({ inst: "pad", t: 0, dur: B * bpc, notes: chord.slice(), vel: def.pad });
  if (def.bass) {
    const rhythm = def.bassRhythms[Math.floor(rs() * def.bassRhythms.length)];
    rhythm.forEach(([t, d], i) => {
      if (t < inChord * B || t >= (inChord + 1) * B) return;      // rhythms longer than a bar span the chord
      const fifth = i > 0 && rb() < 0.3;
      ev.push({ inst: "bass", t: t - inChord * B, dur: d, midi: bassNote(def, root[0]) + (fifth ? 7 : 0), vel: def.bass * (i === 0 ? 1 : 0.8) });
    });
  }
  if (def.arp) {
    const steps = B * def.arpRate;
    const pool = [chord[0], chord[1], chord[2], chord[0] + 12, chord[1] + 12];
    const order = Math.floor(rs() * 4);              // up, down, up-down, random
    const density = 0.55 + rs() * 0.45;
    for (let s = 0; s < steps; s++) {
      const play = s === 0 || rb() < density;
      const r = rb();
      if (!play) continue;
      const i = order === 0 ? s % pool.length : order === 1 ? pool.length - 1 - (s % pool.length) : order === 2 ? [0, 1, 2, 3, 4, 3, 2, 1][s % 8] : Math.floor(r * pool.length);
      ev.push({ inst: "arp", t: s / def.arpRate, dur: 1.5 / def.arpRate, midi: pool[i] + 12, vel: def.arp * (s % def.arpRate === 0 ? 1 : 0.7) });
    }
  }
  if (def.bell) {
    const penta = [0, 1, 2, 4, 5];
    const n = rb() < def.bell * 3 ? (rb() < 0.3 ? 2 : 1) : 0;
    for (let k = 0; k < n; k++) {
      const t = Math.floor(rb() * B * 2) / 2;
      ev.push({ inst: "bell", t, dur: 2, midi: degreeToMidi(def, penta[Math.floor(rb() * penta.length)]) + 24, vel: def.bell });
    }
  }
  if (def.perc) {
    const p = def.perc;
    if (mood === "cinematic") {
      if (bar % 4 === 0) ev.push({ inst: "boom", t: 0, dur: 3, vel: p });
      if (bar % 4 === 3) for (let s = 0; s < 4; s++) ev.push({ inst: "kick", t: 2 + s * 0.5, dur: 0.5, vel: p * (0.4 + s * 0.15) });
    } else if (mood === "upbeat") {
      for (let b = 0; b < B; b++) ev.push({ inst: "kick", t: b, dur: 0.5, vel: p * 0.9 });
      for (let b = 0; b < B; b++) ev.push({ inst: "hat", t: b + 0.5, dur: 0.25, vel: p * 0.5 });
      for (let b = 0; b < B * 4; b++) if (b % 2 && rb() < 0.35) ev.push({ inst: "hat", t: b / 4, dur: 0.1, vel: p * 0.22 });
      ev.push({ inst: "clap", t: 1, dur: 0.5, vel: p * 0.6 }, { inst: "clap", t: 3, dur: 0.5, vel: p * 0.6 });
    } else {
      ev.push({ inst: "kick", t: 0, dur: 0.5, vel: p * 0.8 }, { inst: "kick", t: 2, dur: 0.5, vel: p * 0.6 });
      for (let b = 0; b < B * 2; b++) ev.push({ inst: "hat", t: b / 2, dur: 0.2, vel: p * (b % 2 ? 0.45 : 0.25) });
    }
  }
  return ev.sort((a, b) => a.t - b.t);
}

/* ------------------------------------------------------------------ audio */

// → { start(), stop({ fade }), pause(), resume(), setVolume(v), setMood(m, seed), close(), stream, context, playing }
export function createSoundtrack({ mood = "calm", seed = 1, volume = 0.6, audible = true } = {}) {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) throw new Error("This browser can't make sound (Web Audio is missing).");
  const ctx = new AC();
  const master = ctx.createGain(); master.gain.value = 0;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
  master.connect(comp);
  if (audible) comp.connect(ctx.destination);
  const dest = ctx.createMediaStreamDestination ? ctx.createMediaStreamDestination() : null;
  if (dest) comp.connect(dest);
  // echo: dry + a feedback delay with a low-pass in the loop (cheap "space")
  const dry = ctx.createGain(), send = ctx.createGain(), delay = ctx.createDelay(2), fb = ctx.createGain(), dlp = ctx.createBiquadFilter();
  dlp.type = "lowpass"; dlp.frequency.value = 2400; fb.gain.value = 0.38;
  dry.connect(master); send.connect(delay); delay.connect(dlp); dlp.connect(fb); fb.connect(delay); dlp.connect(master);
  // one second of seeded white noise for the percussion
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  { const d = noise.getChannelData(0), r = mulberry32(hashSeed(seed, "noise")); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; }

  let def, vol = volume, running = false, timer = 0, bar = 0, nextT = 0, stopT = 0;
  const live = new Set();
  const configure = () => {
    def = moodDef(mood);
    const spb = 60 / def.bpm;
    delay.delayTime.setValueAtTime(spb * 0.75, ctx.currentTime);
    send.gain.setValueAtTime(def.send, ctx.currentTime);
  };
  configure();

  const track = (src, end) => { live.add(src); src.onended = () => { live.delete(src); try { src.disconnect(); } catch {} }; src.start(Math.max(ctx.currentTime, src._t || 0)); src.stop(end); };
  const out = (node, wet = 1) => { node.connect(dry); if (wet) { const g = ctx.createGain(); g.gain.value = wet; node.connect(g); g.connect(send); } };
  const env = (g, t, a, peak, d, rel) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(0.0001, t + a + d, rel / 4);
  };
  const osc = (type, f, t) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o._t = t; return o; };

  const play = {
    pad(e, t, spb) {
      const dur = e.dur * spb, att = Math.min(1.8, dur * 0.35), rel = 1.6;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 0.4;
      lp.frequency.setValueAtTime(def.cutoff * 0.6, t); lp.frequency.linearRampToValueAtTime(def.cutoff, t + dur * 0.6);
      const g = ctx.createGain(); lp.connect(g); out(g, 1);
      const peak = (e.vel * 0.2) / e.notes.length;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + att);
      g.gain.setValueAtTime(peak, t + dur); g.gain.setTargetAtTime(0.0001, t + dur, rel / 4);
      for (const m of e.notes) for (const det of [-7, 7]) { const o = osc(def.padWave, noteFreq(m), t); o.detune.value = det; o.connect(lp); track(o, t + dur + rel * 1.5); }
    },
    bass(e, t, spb) {
      const dur = e.dur * spb;
      const o = osc("triangle", noteFreq(e.midi), t), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      lp.type = "lowpass"; lp.frequency.value = 520;
      o.connect(lp); lp.connect(g); out(g, 0);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(e.vel * 0.42, t + 0.02);
      g.gain.setTargetAtTime(e.vel * 0.28, t + 0.05, 0.1); g.gain.setTargetAtTime(0.0001, t + dur * 0.92, 0.05);
      track(o, t + dur + 0.4);
    },
    arp(e, t) {
      const o = osc("triangle", noteFreq(e.midi), t), g = ctx.createGain();
      o.connect(g); out(g, 1);
      env(g, t, 0.008, e.vel * 0.22, 0.02, 0.5);
      track(o, t + 0.8);
    },
    bell(e, t) {
      const f = noteFreq(e.midi);
      const c = osc("sine", f, t), m = osc("sine", f * 3.5, t), mg = ctx.createGain(), g = ctx.createGain();
      mg.gain.setValueAtTime(f * 1.2, t); mg.gain.exponentialRampToValueAtTime(1, t + 1.2);
      m.connect(mg); mg.connect(c.frequency); c.connect(g); out(g, 1.2);
      env(g, t, 0.005, e.vel * 0.16, 0.01, 2.2);
      track(c, t + 3); track(m, t + 3);
    },
    kick(e, t) {
      const o = osc("sine", 120, t), g = ctx.createGain();
      o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      o.connect(g); out(g, 0);
      env(g, t, 0.004, e.vel * 0.7, 0.03, 0.32);
      track(o, t + 0.5);
    },
    boom(e, t) {
      const o = osc("sine", 70, t), g = ctx.createGain();
      o.frequency.exponentialRampToValueAtTime(32, t + 1.2);
      o.connect(g); out(g, 0.6);
      env(g, t, 0.01, e.vel * 0.8, 0.1, 2.4);
      track(o, t + 3);
    },
    hat(e, t) { noiseHit(t, "highpass", 7500, e.vel * 0.14, 0.05, 0); },
    clap(e, t) { noiseHit(t, "bandpass", 1500, e.vel * 0.35, 0.16, 0.3); },
  };
  function noiseHit(t, type, freq, peak, decay, wet) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s._t = t; f.type = type; f.frequency.value = freq;
    s.connect(f); f.connect(g); out(g, wet);
    env(g, t, 0.002, peak, 0.005, decay);
    track(s, t + decay * 3 + 0.05);
  }

  function scheduleBar(n, t0) {
    const spb = 60 / def.bpm;
    for (const e of barEvents(mood, seed, n)) { try { play[e.inst](e, t0 + e.t * spb, spb); } catch {} }
  }
  function tick() {
    if (!running) return;
    // look ahead ~1.5 s: scheduled audio keeps playing when timers are throttled
    while (nextT < ctx.currentTime + 1.5) { scheduleBar(bar, nextT); nextT += barSeconds(mood); bar++; }
  }
  function killAll() { for (const s of live) { try { s.stop(); } catch {} } live.clear(); }

  const api = {
    context: ctx,
    stream: dest ? dest.stream : null,
    get playing() { return running; },
    start() {
      if (running) return;
      clearTimeout(stopT); killAll();
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      running = true; bar = 0;
      const now = ctx.currentTime;
      nextT = now + 0.06;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(vol, now + 1.5);
      tick();
      timer = setInterval(tick, 200);
    },
    stop({ fade = 1.2 } = {}) {
      if (!running) return Promise.resolve();
      running = false; clearInterval(timer);
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0.0001, now + Math.max(0.02, fade));
      return new Promise((res) => { stopT = setTimeout(() => { killAll(); res(); }, Math.max(0.02, fade) * 1000 + 60); });
    },
    pause() { if (ctx.state === "running") return ctx.suspend().catch(() => {}); return Promise.resolve(); },
    resume() { if (ctx.state === "suspended") return ctx.resume().catch(() => {}); return Promise.resolve(); },
    setVolume(v) { vol = Math.max(0, Math.min(1, +v || 0)); if (running) master.gain.setTargetAtTime(Math.max(0.0001, vol), ctx.currentTime, 0.08); },
    // Change mood / seed; takes effect from the next bar, the loop restarts from bar 0.
    setMood(m, s = seed) { mood = MOOD_DEFS[m] ? m : "calm"; seed = s; configure(); if (running) { bar = 0; } },
    async close() { running = false; clearInterval(timer); clearTimeout(stopT); killAll(); try { await ctx.close(); } catch {} },
  };
  return api;
}
