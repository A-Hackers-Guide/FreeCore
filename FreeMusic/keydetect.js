// Key and chord detection on this device, pure JS (no DOM), tested in Node.
//   chromagram(samples, fs)  12-bin pitch-class energy per frame (FFT, 4096
//                            points on a ~11 kHz copy, 55 Hz - 2 kHz)
//   estimateKey(chroma)      Krumhansl-Kessler key profiles, correlation
//   chordTimeline(frames)    major / minor triad templates, smoothed
// It's a simple, honest estimate: great for pop, folk and rock, rougher for
// jazz or heavy distortion.

export const PITCHES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
// Krumhansl & Kessler (1982) probe-tone profiles.
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
// Camelot wheel numbers (B = major, A = minor) by tonic pitch class.
const CAMELOT_MAJ = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1];
const CAMELOT_MIN = [5, 12, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10];

// In-place iterative radix-2 FFT on (re, im) of length n (power of two).
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}

// Averages blocks of `factor` samples (a crude but adequate low-pass + decimate).
export function downsample(x, factor) {
  if (factor <= 1) return x;
  const n = Math.floor(x.length / factor), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; const o = i * factor; for (let k = 0; k < factor; k++) s += x[o + k]; out[i] = s / factor; }
  return out;
}

// Returns { frames: Float32Array[12][], secPerFrame }.
export function chromagram(samples, fs, { size = 4096, hop = 2048, maxSec = 360, lo = 55, hi = 2000 } = {}) {
  const factor = Math.max(1, Math.floor(fs / 11025));
  const x = downsample(samples.length > maxSec * fs ? samples.subarray(0, maxSec * fs) : samples, factor);
  const sr = fs / factor;
  // Bin -> pitch class map (only bins whose frequency is close to a note).
  const map = new Int8Array(size / 2).fill(-1), weight = new Float32Array(size / 2);
  for (let k = 1; k < size / 2; k++) {
    const f = (k * sr) / size;
    if (f < lo || f > hi) continue;
    const midi = 69 + 12 * Math.log2(f / 440);
    const near = Math.round(midi), dev = Math.abs(midi - near);
    if (dev > 0.4) continue;
    map[k] = ((near % 12) + 12) % 12;
    weight[k] = 1 - dev * 1.5;
  }
  const win = new Float32Array(size);
  for (let i = 0; i < size; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
  const re = new Float32Array(size), im = new Float32Array(size);
  const frames = [];
  for (let o = 0; o + size <= x.length; o += hop) {
    let energy = 0;
    for (let i = 0; i < size; i++) { const v = x[o + i]; re[i] = v * win[i]; im[i] = 0; energy += v * v; }
    const c = new Float32Array(12);
    if (energy / size > 1e-7) {
      fft(re, im);
      for (let k = 1; k < size / 2; k++) if (map[k] >= 0) c[map[k]] += Math.sqrt(re[k] * re[k] + im[k] * im[k]) * weight[k];
    }
    frames.push(c);
  }
  return { frames, secPerFrame: hop / sr };
}

export function sumChroma(frames) {
  const s = new Float32Array(12);
  for (const f of frames) { let m = 0; for (let i = 0; i < 12; i++) m = Math.max(m, f[i]); if (m > 0) for (let i = 0; i < 12; i++) s[i] += f[i] / m; }
  return s;
}

function corr(a, b) {
  let ma = 0, mb = 0; for (let i = 0; i < 12; i++) { ma += a[i]; mb += b[i]; } ma /= 12; mb /= 12;
  let n = 0, da = 0, db = 0;
  for (let i = 0; i < 12; i++) { const x = a[i] - ma, y = b[i] - mb; n += x * y; da += x * x; db += y * y; }
  return da && db ? n / Math.sqrt(da * db) : 0;
}

export const keyName = (tonic, mode) => PITCHES[tonic] + (mode === "minor" ? " minor" : " major");
export const camelot = (tonic, mode) => (mode === "minor" ? CAMELOT_MIN[tonic] + "A" : CAMELOT_MAJ[tonic] + "B");

// Best key for a 12-bin chroma: { tonic, mode, name, camelot, score, confidence, ranked }
export function estimateKey(chroma) {
  const ranked = [];
  for (let t = 0; t < 12; t++) {
    const rot = (p) => Array.from({ length: 12 }, (_, i) => p[(i - t + 12) % 12]);
    ranked.push({ tonic: t, mode: "major", score: corr(chroma, rot(MAJOR)) });
    ranked.push({ tonic: t, mode: "minor", score: corr(chroma, rot(MINOR)) });
  }
  ranked.sort((a, b) => b.score - a.score);
  const best = ranked[0], second = ranked[1];
  return { ...best, name: keyName(best.tonic, best.mode), camelot: camelot(best.tonic, best.mode),
    confidence: Math.max(0, Math.min(1, (best.score - second.score) * 4 + best.score * 0.5)), ranked: ranked.slice(0, 5).map((r) => ({ ...r, name: keyName(r.tonic, r.mode) })) };
}

// Chord templates: 12 major + 12 minor triads.
const TEMPLATES = [];
for (let r = 0; r < 12; r++) {
  for (const [q, iv] of [["", [0, 4, 7]], ["m", [0, 3, 7]]]) {
    const t = new Float32Array(12);
    for (const i of iv) t[(r + i) % 12] = 1;
    t[r] = 1.25; // the root counts a little more
    TEMPLATES.push({ name: PITCHES[r] + q, root: r, minor: q === "m", t });
  }
}
export function chordOf(chroma) {
  let best = null, bs = -1, energy = 0;
  for (let i = 0; i < 12; i++) energy += chroma[i];
  if (energy <= 1e-9) return { name: "N", score: 0 };
  for (const c of TEMPLATES) {
    let s = 0, n = 0;
    for (let i = 0; i < 12; i++) { s += chroma[i] * c.t[i]; n += c.t[i] * c.t[i]; }
    s /= Math.sqrt(n) * Math.sqrt(chroma.reduce((a, v) => a + v * v, 0));
    if (s > bs) { bs = s; best = c; }
  }
  return { name: bs < 0.55 ? "N" : best.name, score: bs };
}

// Chords over time: each window of `win` frames is labelled, then runs are
// merged and very short ones folded into their neighbours.
export function chordTimeline(frames, secPerFrame, { win = 4, minSec = 1.2 } = {}) {
  const segs = [];
  for (let i = 0; i < frames.length; i += win) {
    const c = new Float32Array(12);
    for (let k = i; k < Math.min(frames.length, i + win); k++) { const f = frames[k]; let m = 0; for (let j = 0; j < 12; j++) m = Math.max(m, f[j]); if (m) for (let j = 0; j < 12; j++) c[j] += f[j] / m; }
    const ch = chordOf(c).name;
    const t = i * secPerFrame, end = Math.min(frames.length, i + win) * secPerFrame;
    if (segs.length && segs[segs.length - 1].chord === ch) segs[segs.length - 1].end = end;
    else segs.push({ t, end, chord: ch });
  }
  // Fold short segments into the previous one (or the next for the first).
  const out = [];
  for (const s of segs) {
    if (out.length && s.end - s.t < minSec) { out[out.length - 1].end = s.end; continue; }
    if (out.length && out[out.length - 1].chord === s.chord) { out[out.length - 1].end = s.end; continue; }
    out.push({ ...s });
  }
  return out;
}

// Mixes channels to mono and runs everything: { key, chords, chroma }.
export function analyzeKey(channels, fs, opts = {}) {
  const n = channels[0].length, mono = new Float32Array(n);
  for (const ch of channels) for (let i = 0; i < n; i++) mono[i] += ch[i] / channels.length;
  const { frames, secPerFrame } = chromagram(mono, fs, opts);
  const chroma = sumChroma(frames);
  return { key: estimateKey(chroma), chords: chordTimeline(frames, secPerFrame), chroma: Array.from(chroma), secPerFrame };
}
