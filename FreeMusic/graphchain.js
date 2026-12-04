// Builds the playback graph's shared chain on any BaseAudioContext (the live
// AudioContext in player.js, an OfflineAudioContext in the headless check
// tests/webaudio.check.mjs), so what is tested is exactly what plays.
//
//   input (preamp) → 10-band EQ → compressor → make-up → fxIn ┄ effects ┄ fxOut
//   → analyser → limiter → clipper → master → (destination)
import { EQ_BANDS, EQ_Q, LIMITER, clipCurve, xfadeGains } from "./graphmath.js";

export function buildChain(ctx) {
  const preamp = ctx.createGain();
  const eqNodes = EQ_BANDS.map((f, i) => {
    const b = ctx.createBiquadFilter();
    b.type = i === 0 ? "lowshelf" : i === EQ_BANDS.length - 1 ? "highshelf" : "peaking";
    b.frequency.value = f;
    b.Q.value = EQ_Q;
    b.gain.value = 0;
    return b;
  });
  // Volume normalisation: a gentle compressor evens out loud and quiet songs,
  // the make-up gain brings the level back up. Neutral when off.
  const comp = ctx.createDynamicsCompressor();
  comp.attack.value = 0.005;
  comp.release.value = 0.3;
  const makeup = ctx.createGain();
  const fxIn = ctx.createGain(), fxOut = ctx.createGain();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.82;
  // Safety stage: a fast limiter just under full scale, then a hard clipper
  // (a straight-line WaveShaper clamps anything beyond ±1). The master gain
  // after it is the volume (≤ the limit), so nothing before can bypass it.
  const limiter = ctx.createDynamicsCompressor();
  for (const k of ["threshold", "knee", "ratio", "attack", "release"]) limiter[k].value = LIMITER[k];
  const clip = ctx.createWaveShaper();
  clip.curve = clipCurve();
  clip.oversample = "none";
  const master = ctx.createGain();
  let n = preamp;
  for (const f of eqNodes) { n.connect(f); n = f; }
  n.connect(comp);
  comp.connect(makeup);
  makeup.connect(fxIn);
  fxIn.connect(fxOut);
  fxOut.connect(analyser);
  analyser.connect(limiter);
  limiter.connect(clip);
  clip.connect(master);
  return { preamp, eqNodes, comp, makeup, fxIn, fxOut, analyser, limiter, clip, master };
}

// Normalisation settings (on = compress quiet/loud differences + make-up gain).
export function normalizeSettings(on) {
  return on ? { threshold: -26, knee: 24, ratio: 4, makeup: 1.7 } : { threshold: 0, knee: 0, ratio: 1, makeup: 1 };
}

// The equal-power crossfade, scheduled on the audio clock: `outParam` goes
// from 1 to 0 and `inParam` from 0 to 1 over `dur` seconds from time t.
export function xfadeCurves(n = 64) {
  const outC = new Float32Array(n), inC = new Float32Array(n);
  for (let i = 0; i < n; i++) { const g = xfadeGains(i / (n - 1)); outC[i] = g.out; inC[i] = g.in; }
  return { outC, inC };
}
export function scheduleCurve(param, curve, t, dur) {
  param.cancelScheduledValues(0);
  param.setValueAtTime(curve[0], t);
  param.setValueCurveAtTime(curve, t, dur);
}
