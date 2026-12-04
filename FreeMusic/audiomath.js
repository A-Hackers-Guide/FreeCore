// Pure audio maths shared by the analyser, the player and the studio. No DOM,
// no Web Audio: plain Float32Arrays in, numbers / arrays out, so everything
// here also runs (and is tested) in Node.
//
//   loudness()     integrated loudness in LUFS (ITU-R BS.1770-4: K-weighting,
//                  400 ms blocks with 75 % overlap, absolute + relative gates)
//   trackGain()    ReplayGain-style gain to reach a target loudness without clipping
//   peaksOf()      a compact waveform (0-255 per bin) for seek bars and editors
//   encodeWAV()    16-bit PCM WAV file bytes
//   trimFade(), mixTracks()   the studio's editing and mix-down
//   smartSpeedStep()          silence detection for podcasts' "smart speed"

/* ------------------------------------------------------------ K-weighting */
// Biquad coefficients for the two K-weighting stages at any sample rate
// (high-shelf "head" filter + RLB high-pass), from the analogue prototypes.
export function kWeighting(fs) {
  // Same derivation as libebur128 (bilinear transform with pre-warping).
  let f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
  let K = Math.tan((Math.PI * f0) / fs);
  const Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Q + K * K;
  const shelf = { b0: (Vh + (Vb * K) / Q + K * K) / a0, b1: (2 * (K * K - Vh)) / a0, b2: (Vh - (Vb * K) / Q + K * K) / a0, a1: (2 * (K * K - 1)) / a0, a2: (1 - K / Q + K * K) / a0 };
  f0 = 38.13547087602444; Q = 0.5003270373238773;
  K = Math.tan((Math.PI * f0) / fs);
  a0 = 1 + K / Q + K * K;
  const hp = { b0: 1, b1: -2, b2: 1, a1: (2 * (K * K - 1)) / a0, a2: (1 - K / Q + K * K) / a0 };
  return [shelf, hp];
}

// Direct form I biquad; returns a new array.
export function biquad(x, c) {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    const o = c.b0 * v + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = o;
    y[i] = o;
  }
  return y;
}

/* --------------------------------------------------------------- loudness */
// Integrated loudness (LUFS) of 1+ channels at sample rate fs. -Infinity for silence.
export function loudness(channels, fs) {
  if (!channels.length || !channels[0].length) return -Infinity;
  const [k1, k2] = kWeighting(fs);
  const seg = Math.max(1, Math.round(fs * 0.1)); // 100 ms
  const nSeg = Math.floor(channels[0].length / seg);
  if (nSeg < 4) return -Infinity;
  const sums = new Float64Array(nSeg);
  for (const ch of channels) {
    const y = biquad(biquad(ch, k1), k2);
    for (let s = 0; s < nSeg; s++) {
      let acc = 0;
      const o = s * seg;
      for (let i = 0; i < seg; i++) { const v = y[o + i]; acc += v * v; }
      sums[s] += acc;
    }
  }
  const blockLen = seg * 4;
  const z = [];
  for (let s = 0; s + 4 <= nSeg; s++) z.push((sums[s] + sums[s + 1] + sums[s + 2] + sums[s + 3]) / blockLen);
  const L = (v) => -0.691 + 10 * Math.log10(v);
  const abs = z.filter((v) => v > 0 && L(v) > -70);
  if (!abs.length) return -Infinity;
  const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const gated = abs.filter((v) => L(v) > rel);
  if (!gated.length) return -Infinity;
  return L(gated.reduce((a, b) => a + b, 0) / gated.length);
}
export function peakOf(channels) {
  let p = 0;
  for (const ch of channels) for (let i = 0; i < ch.length; i++) { const v = Math.abs(ch[i]); if (v > p) p = v; }
  return p;
}
// dB of gain that brings `lufs` to `target`, limited so the peak stays below
// -1 dBFS and to a sane range. 0 when unknown.
export function trackGain(lufs, peak, target = -14) {
  if (!isFinite(lufs)) return 0;
  let g = target - lufs;
  if (peak > 0) g = Math.min(g, -1 - 20 * Math.log10(peak));
  return Math.round(Math.max(-15, Math.min(9, g)) * 100) / 100;
}
export const dbToGain = (db) => Math.pow(10, (db || 0) / 20);

/* --------------------------------------------------------------- waveform */
// n bins, each the loudest sample (0-255) of all channels in that slice.
export function peaksOf(channels, n = 600) {
  const out = new Uint8Array(n);
  const len = channels.length ? channels[0].length : 0;
  if (!len) return out;
  let max = 0;
  const raw = new Float32Array(n);
  for (let b = 0; b < n; b++) {
    const a = Math.floor((b * len) / n), e = Math.max(a + 1, Math.floor(((b + 1) * len) / n));
    let p = 0;
    for (const ch of channels) for (let i = a; i < e && i < len; i++) { const v = Math.abs(ch[i]); if (v > p) p = v; }
    raw[b] = p;
    if (p > max) max = p;
  }
  // Scale to the loudest bin, with a gentle curve so quiet parts stay visible.
  for (let b = 0; b < n; b++) out[b] = max > 0 ? Math.round(Math.pow(raw[b] / max, 0.7) * 255) : 0;
  return out;
}

/* -------------------------------------------------------------------- WAV */
export function encodeWAV(channels, fs) {
  const nc = Math.max(1, channels.length), len = channels.length ? channels[0].length : 0;
  const bytes = len * nc * 2;
  const buf = new ArrayBuffer(44 + bytes);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + bytes, true); str(8, "WAVE");
  str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nc, true);
  v.setUint32(24, fs, true); v.setUint32(28, fs * nc * 2, true); v.setUint16(32, nc * 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, bytes, true);
  let o = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < nc; c++) {
      const s = Math.max(-1, Math.min(1, channels[c] ? channels[c][i] : 0));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Uint8Array(buf);
}
// Reads a 16-bit PCM WAV back (used by tests and by the studio's project loader).
export function decodeWAV(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("Not a WAV file");
  let o = 12, fs = 44100, nc = 1, bits = 16, data = null;
  while (o + 8 <= bytes.length) {
    const id = tag(o), size = v.getUint32(o + 4, true);
    if (id === "fmt ") { nc = v.getUint16(o + 10, true); fs = v.getUint32(o + 12, true); bits = v.getUint16(o + 22, true); }
    else if (id === "data") { data = { at: o + 8, size }; break; }
    o += 8 + size + (size & 1);
  }
  if (!data || bits !== 16) throw new Error("Unsupported WAV");
  const len = Math.floor(data.size / (2 * nc));
  const ch = Array.from({ length: nc }, () => new Float32Array(len));
  for (let i = 0; i < len; i++) for (let c = 0; c < nc; c++) ch[c][i] = v.getInt16(data.at + (i * nc + c) * 2, true) / 0x8000;
  return { channels: ch, sampleRate: fs };
}

/* ---------------------------------------------------------------- editing */
// Cut [start, end) seconds out of a clip and apply linear fades (seconds).
export function trimFade(channels, fs, { start = 0, end = Infinity, fadeIn = 0, fadeOut = 0, gain = 1 } = {}) {
  const len = channels.length ? channels[0].length : 0;
  const a = Math.max(0, Math.min(len, Math.round(start * fs)));
  const b = Math.max(a, Math.min(len, isFinite(end) ? Math.round(end * fs) : len));
  const n = b - a, fi = Math.min(n, Math.round(fadeIn * fs)), fo = Math.min(n, Math.round(fadeOut * fs));
  return channels.map((ch) => {
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let g = gain;
      if (fi && i < fi) g *= i / fi;
      if (fo && i >= n - fo) g *= (n - 1 - i) / fo;
      out[i] = ch[a + i] * g;
    }
    return out;
  });
}
// Mix clips into stereo. Each clip: { channels, offset (s), start, end, fadeIn,
// fadeOut, gain, pan (-1..1), mute, solo }. Equal-power pan; the result is
// scaled down if it would clip.
export function mixTracks(clips, fs, { length, normalize = true } = {}) {
  const anySolo = clips.some((c) => c.solo && !c.mute);
  const live = clips.filter((c) => !c.mute && (!anySolo || c.solo) && c.channels && c.channels.length);
  const parts = live.map((c) => ({ c, d: trimFade(c.channels, fs, c) }));
  let n = length != null ? Math.round(length * fs) : 0;
  if (length == null) for (const { c, d } of parts) n = Math.max(n, Math.round((c.offset || 0) * fs) + d[0].length);
  const L = new Float32Array(n), R = new Float32Array(n);
  for (const { c, d } of parts) {
    const pan = Math.max(-1, Math.min(1, c.pan || 0));
    const ang = ((pan + 1) * Math.PI) / 4;
    const gl = Math.cos(ang) * Math.SQRT2, gr = Math.sin(ang) * Math.SQRT2; // centre = unity on both sides
    const o = Math.round((c.offset || 0) * fs);
    const l = d[0], r = d[1] || d[0];
    for (let i = 0; i < l.length; i++) {
      const k = o + i;
      if (k < 0 || k >= n) continue;
      if (d.length === 1) { L[k] += l[i] * gl; R[k] += l[i] * gr; }
      else { L[k] += l[i] * (pan > 0 ? 1 - pan : 1); R[k] += r[i] * (pan < 0 ? 1 + pan : 1); }
    }
  }
  if (normalize) {
    const p = peakOf([L, R]);
    if (p > 0.98) { const s = 0.98 / p; for (let i = 0; i < n; i++) { L[i] *= s; R[i] *= s; } }
  }
  return [L, R];
}

/* ------------------------------------------------------------ smart speed */
// One step of silence detection: feed the current level (dBFS) and the time
// since the last step. Returns the new state; `fast` is true while a silence
// longer than minSilence ms is going on (the player then speeds through it).
export function smartSpeedStep(st, levelDb, dtMs, { threshold = -42, minSilence = 280, hangover = 60 } = {}) {
  const s = { silentMs: 0, loudMs: 0, fast: false, saved: 0, ...st };
  if (levelDb < threshold) { s.silentMs += dtMs; s.loudMs = 0; }
  else { s.loudMs += dtMs; if (s.loudMs >= hangover) s.silentMs = 0; }
  const was = s.fast;
  s.fast = s.silentMs >= minSilence;
  if (was && s.fast) s.saved += dtMs;
  return s;
}
// RMS level in dBFS of a time-domain block (floats -1..1).
export function rmsDb(block) {
  let acc = 0;
  for (let i = 0; i < block.length; i++) acc += block[i] * block[i];
  const r = Math.sqrt(acc / Math.max(1, block.length));
  return r > 0 ? 20 * Math.log10(r) : -Infinity;
}
