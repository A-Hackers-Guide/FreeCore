// Pure maths for the playback audio graph (no DOM, no Web Audio objects), so
// every gain decision the player makes is tested in Node
// (tests/round8.test.mjs). The graph is:
//
//   element A/B → elGain (crossfade × ReplayGain) ─┐
//                                                   ├→ preamp → 10-band EQ → compressor → make-up
//   → effects (fxIn … fxOut) → analyser → limiter → clipper → master (volume × limit × sleep fade) → speakers
//
// Radio streams play on a plain element (no Web Audio): its element volume
// carries everything, never above the limit and never boosted.
//
// The volume limit (hearing safety) is applied LAST: whatever the EQ, ReplayGain,
// normalisation or effects add before it, the limiter + hard clipper keep the
// signal at or below full scale, and the master gain (≤ the limit) scales that.
import { biquadCoeffs, magnitudeDb, logFreqs } from "./eqmath.js";

export const dbToLin = (db) => Math.pow(10, (+db || 0) / 20);
export const linToDb = (g) => (g > 0 ? 20 * Math.log10(g) : -Infinity);

/* ------------------------------------------------------------- EQ headroom */
// The 10-band graphic EQ as Web Audio builds it: low shelf, 8 peaking bands
// (Q 1.1), high shelf. BiquadFilterNode shelves have a fixed slope (S = 1),
// which is the cookbook shelf with Q = 1/√2.
export const EQ_BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const EQ_Q = 1.1;
export function eqFilters(gains, bands = EQ_BANDS) {
  return bands.map((f, i) => ({
    type: i === 0 ? "lowshelf" : i === bands.length - 1 ? "highshelf" : "peaking",
    f, gain: +gains[i] || 0, q: i === 0 || i === bands.length - 1 ? Math.SQRT1_2 : EQ_Q,
  }));
}
// Loudest point of the whole EQ curve in dB (neighbouring bands overlap, so a
// +6 / +6 pair peaks above +6). 0 for a flat or cut-only EQ.
const FREQS = logFreqs(240, 20, 20000);
export function eqPeakDb(gains, fs = 48000, bands = EQ_BANDS) {
  if (!gains || !gains.some((g) => +g > 0)) return 0;
  const cs = eqFilters(gains, bands).filter((f) => f.gain !== 0).map((f) => biquadCoeffs(f.type, f.f, f.gain, f.q, fs));
  let peak = 0;
  for (const f of FREQS) {
    if (f >= fs / 2) break;
    let db = 0;
    for (const c of cs) db += magnitudeDb(c, f, fs);
    if (db > peak) peak = db;
  }
  return peak;
}
// Preamp (linear) that keeps the boosted EQ curve at or below 0 dB, so turning
// bands up never pushes loud songs into the limiter.
export const eqPreamp = (gains, enabled = true, fs = 48000) => (enabled ? dbToLin(-eqPeakDb(gains, fs)) : 1);

/* ------------------------------------------------------------------ levels */
// Volume after mute, the hearing-safety limit and the sleep-timer fade.
export function outputVolume({ volume = 1, muted = false, cap = 1, sleepMul = 1 } = {}) {
  const c = cap > 0 && cap <= 1 ? cap : 1;
  const v = Math.max(0, Math.min(+volume || 0, 1, c));
  return muted ? 0 : v * Math.max(0, Math.min(1, +sleepMul || 0));
}
// Where each factor goes for one element.
//   graph: the element runs through Web Audio → element volume stays 1, its own
//          gain node carries crossfade × ReplayGain (which may boost; the
//          limiter catches it), master carries the volume.
//   plain: element volume carries everything, boosts dropped (an element
//          can't go above 1, and must never go above the limit).
export function levelPlan({ volume, muted, cap, sleepMul, mul = 1, rg = 1, graph = false }) {
  const out = outputVolume({ volume, muted, cap, sleepMul });
  const m = Math.max(0, Math.min(1, mul == null ? 1 : +mul));
  const g = Math.max(0, +rg || 1);
  if (graph) return { elVolume: 1, elGain: m * Math.min(g, MAX_RG), master: out / limiterMakeup() };
  return { elVolume: Math.max(0, Math.min(1, out * m * Math.min(1, g))), elGain: null, master: null };
}
// ReplayGain boosts are limited to +9 dB (the analyser's own range).
export const MAX_RG = dbToLin(9);

// Worst case output level (linear, relative to full scale) for a graph-mode
// element: the limiter + clipper hold the pre-master signal to `ceiling`, so
// the result can never exceed the master gain (≤ the volume limit).
export const maxOutput = (plan, ceiling = 1) => (plan.master == null ? plan.elVolume : ceiling * plan.master);

/* ----------------------------------------------------------------- limiter */
// A fast, hard-knee compressor just under full scale, then a clipper (a
// WaveShaper whose curve is a straight line from -1 to 1: everything outside
// is clamped to ±1). The clipper is the guarantee; the limiter keeps it from
// being needed in normal listening.
export const LIMITER = { threshold: -1, knee: 0, ratio: 20, attack: 0.002, release: 0.15 };
// DynamicsCompressorNode adds its own make-up gain, (1 / gain at full scale)^0.6
// (Web Audio spec), which would lift quiet music by ~0.6 dB. The master gain
// divides it back out, so the limiter is transparent below its threshold.
export function limiterMakeup({ threshold, knee, ratio } = LIMITER) {
  // Level out at 0 dBFS in (hard knee): threshold + (0 - threshold) / ratio.
  const outDb = threshold + -threshold / ratio;
  return Math.pow(1 / dbToLin(outDb), 0.6);
}
export const clipCurve = () => new Float32Array([-1, 1]);
// What the clipper does to one sample (curve of 2 points, linear between).
export const clipSample = (x) => Math.max(-1, Math.min(1, x));

/* --------------------------------------------------------------- crossfade */
// Equal-power crossfade: constant loudness through the middle (a linear
// fade dips about 3 dB half-way for different songs).
export function xfadeGains(k) {
  const x = Math.max(0, Math.min(1, +k || 0));
  return { out: Math.cos((x * Math.PI) / 2), in: Math.sin((x * Math.PI) / 2) };
}
// Real-time length of the fade-out: the song time left divided by the speed
// (at 2× a 6-second tail lasts 3 seconds), at least half a second.
export function fadeLengthSec(remaining, rate = 1, fallback = 6) {
  const r = rate > 0 ? rate : 1;
  const d = isFinite(remaining) && remaining > 0 ? remaining : fallback;
  return Math.max(0.5, d / r);
}
// Time constant for smoothing gain changes so they never click: about 63 % of
// the way in `tau` seconds, 99 % in 5 × tau.
export const SMOOTH_TAU = 0.012;
// Largest sample-to-sample step a gain change produces with exponential
// smoothing at sample rate fs (from 1 to 0): (1 - e^(-1/(fs·tau))).
export const smoothStep = (fs = 48000, tau = SMOOTH_TAU) => 1 - Math.exp(-1 / (fs * tau));
