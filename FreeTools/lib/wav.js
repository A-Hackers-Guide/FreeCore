// WAV (RIFF PCM / IEEE float) encoding and small audio helpers used by the
// audio trimmer and the voice recorder. Pure functions on Float32Array
// channel data, so they're testable without a browser.
//
//   encodeWAV([left, right], 44100, { bits: 16 })  → Uint8Array (a .wav file)
//   readWAVHeader(bytes)                           → { channels, sampleRate, bits, format, dataBytes, frames }
//   processAudio(channels, rate, { start, end, fadeIn, fadeOut, gain, normalize, mono }) → Float32Array[]

export function encodeWAV(channels, sampleRate, { bits = 16 } = {}) {
  if (!channels.length) throw new Error("No audio channels");
  if (![8, 16, 24, 32].includes(bits)) throw new Error("Unsupported bit depth " + bits);
  if (!(Number.isInteger(sampleRate) && sampleRate > 0)) throw new Error("Invalid sample rate");
  const nch = channels.length, frames = channels[0].length;
  const bps = bits / 8, block = nch * bps, dataBytes = frames * block;
  const float = bits === 32;
  const buf = new ArrayBuffer(44 + dataBytes), dv = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); dv.setUint32(4, 36 + dataBytes, true); str(8, "WAVE");
  str(12, "fmt "); dv.setUint32(16, 16, true); dv.setUint16(20, float ? 3 : 1, true); dv.setUint16(22, nch, true);
  dv.setUint32(24, sampleRate, true); dv.setUint32(28, sampleRate * block, true); dv.setUint16(32, block, true); dv.setUint16(34, bits, true);
  str(36, "data"); dv.setUint32(40, dataBytes, true);
  let o = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < nch; c++) {
      let s = channels[c][i];
      if (!(s === s)) s = 0; // NaN
      s = s > 1 ? 1 : s < -1 ? -1 : s;
      if (float) dv.setFloat32(o, s, true);
      else if (bits === 16) dv.setInt16(o, s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), true);
      else if (bits === 8) dv.setUint8(o, Math.round((s + 1) * 127.5));
      else { const v = s < 0 ? Math.round(s * 8388608) : Math.round(s * 8388607); dv.setUint8(o, v & 255); dv.setUint8(o + 1, (v >> 8) & 255); dv.setUint8(o + 2, (v >> 16) & 255); }
      o += bps;
    }
  }
  return new Uint8Array(buf);
}

export function readWAVHeader(bytes) {
  if (!bytes || bytes.length < 12) throw new Error("Not a WAV file");
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("Not a WAV file");
  let p = 12, fmt = null;
  while (p + 8 <= bytes.length) {
    const id = tag(p), size = dv.getUint32(p + 4, true);
    if (id === "fmt " && p + 24 <= bytes.length) fmt = { format: dv.getUint16(p + 8, true), channels: dv.getUint16(p + 10, true), sampleRate: dv.getUint32(p + 12, true), bits: dv.getUint16(p + 22, true) };
    if (id === "data" && fmt) {
      const dataBytes = Math.min(size, bytes.length - (p + 8)), block = fmt.channels * fmt.bits / 8;
      return { ...fmt, dataOffset: p + 8, dataBytes, frames: block > 0 ? Math.floor(dataBytes / block) : 0 };
    }
    p += 8 + size + (size & 1);
  }
  throw new Error("WAV has no data chunk");
}

// Trim, fade, gain/normalise and mix down. start/end in seconds; fades in seconds; gain in dB.
export function processAudio(channels, rate, { start = 0, end = Infinity, fadeIn = 0, fadeOut = 0, gain = 0, normalize = false, mono = false } = {}) {
  if (!channels || !channels.length || !(rate > 0)) return [new Float32Array(0)];
  const num = (x, d) => (Number.isFinite(x) ? x : d);
  start = Math.max(0, num(start, 0)); end = end === Infinity ? Infinity : num(end, Infinity);
  fadeIn = Math.max(0, num(fadeIn, 0)); fadeOut = Math.max(0, num(fadeOut, 0)); gain = num(gain, 0);
  const len = channels[0].length;
  const a = Math.max(0, Math.min(len, Math.round(start * rate))), b = Math.max(a, Math.min(len, Math.round(Math.min(end, len / rate) * rate)));
  let out = channels.map((ch) => ch.slice(a, b));
  if (mono && out.length > 1) {
    const m = new Float32Array(b - a);
    for (const ch of out) for (let i = 0; i < m.length; i++) m[i] += ch[i] / out.length;
    out = [m];
  }
  const n = b - a;
  let g = Math.pow(10, gain / 20);
  if (normalize) {
    let peak = 0;
    for (const ch of out) for (let i = 0; i < n; i++) { const v = Math.abs(ch[i]); if (v > peak) peak = v; }
    if (peak > 0) g = 0.989 / peak; // -0.1 dBFS
  }
  const fi = Math.min(n, Math.round(fadeIn * rate)), fo = Math.min(n, Math.round(fadeOut * rate));
  for (const ch of out) {
    for (let i = 0; i < n; i++) {
      let k = g;
      if (i < fi) k *= i / fi;
      if (i >= n - fo) k *= (n - 1 - i) / fo;
      ch[i] *= k;
    }
  }
  return out;
}

// Min/max pairs per bucket for drawing a waveform.
export function peaks(data, buckets) {
  const out = new Float32Array(buckets * 2);
  const step = data.length / buckets;
  for (let b = 0; b < buckets; b++) {
    let mn = 0, mx = 0;
    const s = Math.floor(b * step), e = Math.max(s + 1, Math.floor((b + 1) * step));
    for (let i = s; i < e && i < data.length; i++) { const v = data[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
    out[b * 2] = mn; out[b * 2 + 1] = mx;
  }
  return out;
}

export const wavSize = (frames, channels, bits) => 44 + frames * channels * (bits / 8);
export function fmtSec(s, tenths = true) {
  if (!Number.isFinite(s)) return "0:00";
  const neg = s < 0; s = Math.abs(s);
  const m = Math.floor(s / 60), r = s - m * 60;
  const sec = tenths ? r.toFixed(1).padStart(4, "0") : String(Math.floor(r)).padStart(2, "0");
  return (neg ? "-" : "") + (m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}` : m) + ":" + sec;
}
