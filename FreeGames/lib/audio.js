// Synthesised sound for FreeGames: every effect and the background music are
// generated live with WebAudio (no audio files). Respects the Sound / Music
// settings. The AudioContext starts on the first tap/key (browser rule).
//   sfx("coin") · sfx("hit", { pitch: 1.2 }) · tone(440, 0.1, "square") · music.start(seed) / music.stop()
import { mem } from "./data.js";

let ac = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
function ensure() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain(); master.connect(ac.destination);
    const comp = ac.createDynamicsCompressor(); comp.connect(master);
    sfxBus = ac.createGain(); sfxBus.connect(comp);
    musicBus = ac.createGain(); musicBus.gain.value = 0.32; musicBus.connect(comp);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  master.gain.value = mem.settings.volume ?? 0.7;
  // "suspended" (autoplay rule / we paused it) or Safari's "interrupted" (call, other app): resume.
  if (ac.state !== "running" && ac.state !== "closed" && !document.hidden) ac.resume().catch(() => {});
  return ac;
}
// Browsers only let audio start (or restart after an interruption) inside a user gesture, so every
// tap / key / pad press re-checks the context; cheap when it is already running.
const unlock = () => { if (!mem.settings.sound && !mem.settings.music && !ac) return; ensure(); };
for (const ev of ["pointerdown", "keydown", "touchend"]) addEventListener(ev, unlock, { capture: true, passive: true });
// Silence everything (music keeps its place) while the tab is hidden; turn-based games aren't
// paused on hide, so without this their music would keep playing in a background tab.
document.addEventListener("visibilitychange", () => {
  if (!ac) return;
  if (document.hidden) { if (ac.state === "running") ac.suspend().catch(() => {}); }
  else if (music.playing || mem.settings.sound) ac.resume().catch(() => {});
});
export const setVolume = (v) => { if (master) master.gain.value = v; };

// One oscillator note with an envelope and optional pitch slide.
export function tone(freq, dur = 0.12, type = "square", { vol = 0.25, slide = 0, attack = 0.005, at = 0, bus, detune = 0 } = {}) {
  if (!ensure()) return;
  const t = ac.currentTime + at;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus || sfxBus);
  o.start(t); o.stop(t + dur + 0.02);
}
export function noise(dur = 0.2, { vol = 0.3, from = 3000, to = 200, at = 0, q = 1, bus } = {}) {
  if (!ensure()) return;
  const t = ac.currentTime + at;
  const s = ac.createBufferSource(); s.buffer = noiseBuf;
  const f = ac.createBiquadFilter(); f.type = "lowpass"; f.Q.value = q;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(bus || sfxBus);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}

const P = {
  move: (p) => tone(330 * p, 0.04, "triangle", { vol: 0.12 }),
  select: (p) => tone(520 * p, 0.06, "triangle", { vol: 0.18 }),
  place: (p) => { tone(220 * p, 0.08, "triangle", { vol: 0.25, slide: 0.6 }); noise(0.05, { vol: 0.08, from: 2000, to: 400 }); },
  flip: (p) => tone(700 * p, 0.07, "sine", { vol: 0.18, slide: 1.6 }),
  click: (p) => tone(1200 * p, 0.02, "square", { vol: 0.06 }),
  coin: (p) => { tone(988 * p, 0.07, "square", { vol: 0.12 }); tone(1319 * p, 0.18, "square", { vol: 0.12, at: 0.07 }); },
  jump: (p) => tone(260 * p, 0.16, "square", { vol: 0.14, slide: 2.2 }),
  hop: (p) => tone(420 * p, 0.09, "triangle", { vol: 0.2, slide: 1.8 }),
  shoot: (p) => tone(900 * p, 0.09, "square", { vol: 0.08, slide: 0.35 }),
  laser: (p) => tone(1400 * p, 0.14, "sawtooth", { vol: 0.07, slide: 0.2 }),
  hit: (p) => { tone(160 * p, 0.09, "square", { vol: 0.16, slide: 0.5 }); noise(0.07, { vol: 0.12, from: 4000, to: 600 }); },
  bounce: (p) => tone(440 * p, 0.05, "sine", { vol: 0.22 }),
  break: (p) => { noise(0.12, { vol: 0.2, from: 5000, to: 800 }); tone(600 * p, 0.06, "square", { vol: 0.08, slide: 0.7 }); },
  explode: (p) => { noise(0.6, { vol: 0.45, from: 2500 * p, to: 60 }); tone(90 * p, 0.4, "sawtooth", { vol: 0.12, slide: 0.3 }); },
  power: (p) => [0, 1, 2, 3].forEach((i) => tone([523, 659, 784, 1047][i] * p, 0.09, "square", { vol: 0.1, at: i * 0.06 })),
  match: (p) => { tone(660 * p, 0.1, "triangle", { vol: 0.2 }); tone(880 * p, 0.14, "triangle", { vol: 0.16, at: 0.06 }); },
  combo: (p) => [0, 1, 2].forEach((i) => tone(660 * p * (1 + i * 0.26), 0.1, "triangle", { vol: 0.17, at: i * 0.05 })),
  error: () => { tone(140, 0.14, "square", { vol: 0.12 }); tone(110, 0.18, "square", { vol: 0.12, at: 0.09 }); },
  win: (p) => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f * p, i === 5 ? 0.4 : 0.12, "square", { vol: 0.11, at: i * 0.1 })),
  lose: (p) => [392, 330, 262, 196].forEach((f, i) => tone(f * p, i === 3 ? 0.45 : 0.16, "triangle", { vol: 0.2, at: i * 0.14 })),
  tick: (p) => tone(1800 * p, 0.015, "square", { vol: 0.05 }),
  thud: (p) => { tone(80 * p, 0.12, "sine", { vol: 0.35, slide: 0.5 }); noise(0.06, { vol: 0.1, from: 800, to: 100 }); },
  whoosh: () => noise(0.25, { vol: 0.12, from: 600, to: 4000, q: 2 }),
  line: (p) => [0, 1, 2, 3, 4].forEach((i) => tone(440 * p * Math.pow(1.122, i), 0.07, "square", { vol: 0.09, at: i * 0.035 })),
  card: () => noise(0.05, { vol: 0.15, from: 6000, to: 2000 }),
  deal: () => [0, 1, 2].forEach((i) => noise(0.04, { vol: 0.1, from: 6000, to: 2500, at: i * 0.05 })),
};
let lastAt = {};
export function sfx(name, { pitch = 1, force = false } = {}) {
  if (!mem.settings.sound && !force) return;
  const now = performance.now();
  if (lastAt[name] && now - lastAt[name] < 25) return; // de-duplicate bursts
  lastAt[name] = now;
  const f = P[name];
  if (f) try { f(pitch); } catch {}
}
export const SFX_NAMES = Object.keys(P);

/* ------------------------------------------------------------------ music */
// Procedural chiptune: a seeded chord progression with bass, arpeggio and a
// soft pad, scheduled ahead of time so it stays in rhythm.
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10] };
const PROGS = [[0, 5, 3, 4], [0, 3, 4, 3], [5, 3, 0, 4], [0, 4, 5, 3], [0, 6, 5, 4], [0, 2, 3, 4]];
export const music = {
  timer: 0, playing: false, step: 0, nextAt: 0, cfg: null,
  start(seed = 1, { tempo } = {}) {
    if (!mem.settings.music || !ensure()) return;
    this.stop();
    let s = seed >>> 0 || 1;
    const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    const scaleName = ["major", "minor", "dorian"][Math.floor(r() * 3)];
    this.cfg = { scale: SCALES[scaleName], prog: PROGS[Math.floor(r() * PROGS.length)], root: 45 + Math.floor(r() * 7), bpm: tempo || 96 + Math.floor(r() * 40), arp: [0, 2, 4, 2, 0, 4, 2, 4].map((x, i) => (r() < 0.25 ? (x + 2) % 6 : x)), lead: r() < 0.6 };
    this.step = 0; this.nextAt = ac.currentTime + 0.1; this.playing = true;
    this.timer = setInterval(() => this.tick(), 60);
  },
  stop() { clearInterval(this.timer); this.timer = 0; this.playing = false; },
  tick() {
    if (!ac || !this.playing) return;
    const c = this.cfg, spb = 60 / c.bpm / 2; // eighth notes
    while (this.nextAt < ac.currentTime + 0.25) {
      const bar = Math.floor(this.step / 8) % c.prog.length, deg = c.prog[bar], i = this.step % 8;
      const note = (d) => { const o = Math.floor(d / 7); return c.root + c.scale[((d % 7) + 7) % 7] + 12 * o; };
      const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
      const at = this.nextAt - ac.currentTime;
      if (i % 4 === 0) tone(hz(note(deg) - 12), spb * 3.6, "triangle", { vol: 0.22, at, bus: musicBus });
      tone(hz(note(deg + c.arp[i]) + 12), spb * 0.9, "square", { vol: 0.045, at, bus: musicBus });
      if (i === 0) [0, 2, 4].forEach((k) => tone(hz(note(deg + k)), spb * 7.5, "sine", { vol: 0.03, at, attack: 0.2, bus: musicBus }));
      if (c.lead && (this.step % 32) > 15 && i % 2 === 0 && ((this.step * 7) % 5) < 3) tone(hz(note(deg + [4, 2, 5, 4][(i / 2) | 0]) + 12), spb * 1.8, "triangle", { vol: 0.06, at, bus: musicBus });
      if (i % 2 === 1) noise(0.03, { vol: 0.03, from: 9000, to: 6000, at, bus: musicBus });
      this.nextAt += spb; this.step++;
    }
  },
};
