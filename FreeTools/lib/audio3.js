// FreeTools round 3 (audio3): pure helpers for the tone generator, spectrum
// analyser, hearing test and speaker test (tested in tests/audio3.test.mjs).

export const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

// Frequency → nearest equal-tempered note.
export function freqToNote(f, a4 = 440) {
  if (!(f > 0) || !Number.isFinite(f) || !(a4 > 0)) return null;
  const n = 12 * Math.log2(f / a4) + 69, midi = Math.round(n);
  const name = NOTE_NAMES[((midi % 12) + 12) % 12], octave = Math.floor(midi / 12) - 1;
  return { midi, name, octave, label: name + octave, cents: Math.round((n - midi) * 100) };
}
export const midiToFreq = (m, a4 = 440) => a4 * 2 ** ((m - 69) / 12);
// "A4", "C#3", "Bb2", "C♯5" → MIDI number (null if not a note).
export function parseNote(s) {
  const m = /^\s*([A-Ga-g])\s*([#♯b♭]?)\s*(-?\d)\s*$/.exec(String(s));
  if (!m) return null;
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1].toUpperCase()];
  const acc = m[2] === "#" || m[2] === "♯" ? 1 : m[2] === "b" || m[2] === "♭" ? -1 : 0;
  return (+m[3] + 1) * 12 + base + acc;
}

export const dbToGain = (db) => 10 ** (db / 20);
export const gainToDb = (g) => (g > 0 ? 20 * Math.log10(g) : -Infinity);

// Vertex of the parabola through (i-1, a), (i, b), (i+1, c): offset in -0.5..0.5 and peak height.
export function parabolicPeak(a, b, c) {
  const den = a - 2 * b + c;
  // Silent FFT bins are -Infinity: no interpolation possible, keep the bin itself.
  if (!den || !Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || !Number.isFinite(den)) return { offset: 0, value: b };
  const p = Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den));
  return { offset: p, value: b - 0.25 * (a - c) * p };
}
// Strongest bin of an FFT magnitude array (dB or linear) between minHz and maxHz,
// refined with parabolic interpolation. binHz = sampleRate / fftSize.
export function peakFrequency(spec, binHz, minHz = 20, maxHz = 20000) {
  const lo = Math.max(1, Math.ceil(minHz / binHz)), hi = Math.min(spec.length - 2, Math.floor(maxHz / binHz));
  let best = -1, bv = -Infinity;
  for (let i = lo; i <= hi; i++) if (spec[i] > bv) { bv = spec[i]; best = i; }
  if (best < 0) return null;
  const p = parabolicPeak(spec[best - 1], spec[best], spec[best + 1]);
  return { hz: (best + p.offset) * binHz, level: p.value, bin: best };
}

// Frequency of a sweep after t seconds (exponential = equal time per octave).
export function sweepFreq(t, f0, f1, dur, kind = "exp") {
  const k = Math.max(0, Math.min(1, dur > 0 ? t / dur : 1));
  return kind === "lin" ? f0 + (f1 - f0) * k : f0 * (f1 / f0) ** k;
}
// Time at which an exponential sweep reaches f.
export function sweepTime(f, f0, f1, dur) { return (dur * Math.log(f / f0)) / Math.log(f1 / f0); }

// Log-frequency axis mapping.
export const freqToX = (f, fmin, fmax, width) => (width * Math.log(f / fmin)) / Math.log(fmax / fmin);
export const xToFreq = (x, fmin, fmax, width) => fmin * (fmax / fmin) ** (x / width);

// Rough guide only: the top frequency most people of an age can still hear.
export function hearingHint(maxHz) {
  if (!(maxHz > 0)) return "";
  if (maxHz >= 17500) return "Typical of people under about 25.";
  if (maxHz >= 15500) return "Typical of people under about 35-40.";
  if (maxHz >= 12500) return "Typical of people around 40-50.";
  if (maxHz >= 10000) return "Typical of people around 50-60.";
  return "Lower than average. Check your headphones and volume; if you're worried, see a hearing professional.";
}

// Level of a block of samples: RMS in dBFS, never below `floor` (silence is not -Infinity).
export function rmsDb(buf, floor = -160) {
  let s = 0, n = 0;
  for (const x of buf) if (x === x) { s += x * x; n++; }
  const rms = n ? Math.sqrt(s / n) : 0;
  return rms > 0 ? Math.max(floor, 20 * Math.log10(rms)) : floor;
}
// Peak level in dBFS (same floor rule).
export function peakDb(buf, floor = -100) {
  let pk = 0;
  for (const x of buf) { const v = Math.abs(x); if (v > pk) pk = v; }
  return pk > 0 ? Math.max(floor, 20 * Math.log10(pk)) : floor;
}

// Pitch of a mono block by autocorrelation (tuner). Returns Hz, or -1 when the
// block is too quiet or has no clear period.
export function detectPitch(buf, rate, minRms = 0.01) {
  const N = buf.length;
  if (!N || !(rate > 0)) return -1;
  let rms = 0; for (let i = 0; i < N; i++) rms += buf[i] * buf[i];
  if (!(Math.sqrt(rms / N) >= minRms)) return -1;
  // Trim the quiet ends so the correlation starts near zero crossings.
  let r1 = 0, r2 = N - 1;
  const th = 0.2;
  for (let i = 0; i < N / 2; i++) if (Math.abs(buf[i]) < th) { r1 = i; break; }
  for (let i = 1; i < N / 2; i++) if (Math.abs(buf[N - i]) < th) { r2 = N - i; break; }
  const b = buf.slice(r1, r2), n = b.length, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < n - i; j++) s += b[j] * b[j + i]; c[i] = s; }
  let d = 0; while (d < n - 1 && c[d] > c[d + 1]) d++;
  let maxv = -Infinity, T0 = -1;
  for (let i = d; i < n; i++) if (c[i] > maxv) { maxv = c[i]; T0 = i; }
  if (T0 <= 0 || T0 >= n - 1) return -1;
  const x1 = c[T0 - 1], x2 = c[T0], x3 = c[T0 + 1], a = (x1 + x3 - 2 * x2) / 2, bb = (x3 - x1) / 2;
  let T = T0;
  if (a) T -= bb / (2 * a);
  return T > 0 ? rate / T : -1;
}

export const fmtHz = (f) => !Number.isFinite(f) ? "—" : (f >= 1000 ? (f / 1000).toFixed(f >= 10000 ? 1 : 2).replace(/\.?0+$/, "") + " kHz" : Math.round(f) + " Hz");
