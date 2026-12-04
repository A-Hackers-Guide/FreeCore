// A small animated-GIF encoder: median-cut palette shared by all frames,
// ordered dithering and LZW. Pure (works on RGBA arrays), no dependencies.
//   encodeGIF([{ data, width, height }, ...], { delay: 120, loop: 0, dither: true }) → Uint8Array

export function buildPalette(frames, maxColors = 256) {
  // Sample pixels across all frames (5 bits per channel buckets).
  const counts = new Map();
  for (const f of frames) {
    const d = f.data;
    const step = Math.max(1, Math.floor(d.length / 4 / 60000)) * 4;
    for (let i = 0; i < d.length; i += step) {
      const k = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
  }
  let colors = [...counts.entries()].map(([k, n]) => ({ r: ((k >> 10) & 31) * 8 + 4, g: ((k >> 5) & 31) * 8 + 4, b: (k & 31) * 8 + 4, n }));
  if (!colors.length) colors = [{ r: 0, g: 0, b: 0, n: 1 }];
  const boxes = [colors];
  while (boxes.length < maxColors) {
    // split the box with the largest (range × population)
    let bi = -1, best = 0, axis = "r";
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.length < 2) continue;
      let pop = 0;
      const mn = { r: 255, g: 255, b: 255 }, mx = { r: 0, g: 0, b: 0 };
      for (const c of b) { pop += c.n; for (const a of ["r", "g", "b"]) { if (c[a] < mn[a]) mn[a] = c[a]; if (c[a] > mx[a]) mx[a] = c[a]; } }
      for (const a of ["r", "g", "b"]) { const s = (mx[a] - mn[a]) * Math.sqrt(pop); if (s > best) { best = s; bi = i; axis = a; } }
    }
    if (bi < 0) break;
    const b = boxes[bi].sort((x, y) => x[axis] - y[axis]);
    const total = b.reduce((s, c) => s + c.n, 0);
    let acc = 0, cut = 1;
    for (let i = 0; i < b.length - 1; i++) { acc += b[i].n; if (acc >= total / 2) { cut = i + 1; break; } }
    boxes.splice(bi, 1, b.slice(0, cut), b.slice(cut));
  }
  const pal = boxes.map((b) => {
    let r = 0, g = 0, bl = 0, n = 0;
    for (const c of b) { r += c.r * c.n; g += c.g * c.n; bl += c.b * c.n; n += c.n; }
    return [Math.round(r / n), Math.round(g / n), Math.round(bl / n)];
  });
  return pal;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v / 16 - 0.5) * 24);

export function indexFrame(frame, pal, dither = true) {
  const { data: d, width: w, height: h } = frame;
  const out = new Uint8Array(w * h);
  const cache = new Int16Array(32768).fill(-1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const o = dither ? BAYER[(y & 3) * 4 + (x & 3)] : 0;
      const r = clamp255(d[i] + o), g = clamp255(d[i + 1] + o), b = clamp255(d[i + 2] + o);
      const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      let idx = cache[k];
      if (idx < 0) {
        let best = 1e9;
        for (let p = 0; p < pal.length; p++) {
          const dr = pal[p][0] - r, dg = pal[p][1] - g, db = pal[p][2] - b;
          const dist = dr * dr * 2 + dg * dg * 4 + db * db * 3;
          if (dist < best) { best = dist; idx = p; }
        }
        cache[k] = idx;
      }
      out[y * w + x] = idx;
    }
  }
  return out;
}
const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);

class ByteWriter {
  constructor() { this.buf = new Uint8Array(1 << 16); this.n = 0; }
  byte(b) { if (this.n >= this.buf.length) { const nb = new Uint8Array(this.buf.length * 2); nb.set(this.buf); this.buf = nb; } this.buf[this.n++] = b; }
  bytes(a) { for (const b of a) this.byte(b); }
  u16(v) { this.byte(v & 255); this.byte((v >> 8) & 255); }
  str(s) { for (const c of s) this.byte(c.charCodeAt(0)); }
  done() { return this.buf.slice(0, this.n); }
}

// GIF LZW, variable code size, emitted in ≤255-byte sub-blocks.
export function lzwEncode(indices, minCodeSize, w) {
  const clear = 1 << minCodeSize, eoi = clear + 1;
  let codeSize = minCodeSize + 1, next = eoi + 1;
  let dict = new Map();
  let cur = 0, bits = 0;
  const bytes = [];
  const emit = (code) => {
    cur |= code << bits; bits += codeSize;
    while (bits >= 8) { bytes.push(cur & 255); cur >>>= 8; bits -= 8; }
  };
  emit(clear);
  let prefix = indices.length ? indices[0] : 0;
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = prefix * 4096 + k;
    const hit = dict.get(key);
    if (hit !== undefined) { prefix = hit; continue; }
    emit(prefix);
    if (next < 4096) {
      dict.set(key, next++);
      if (next > (1 << codeSize) && codeSize < 12) codeSize++;
    } else {
      emit(clear);
      dict = new Map(); codeSize = minCodeSize + 1; next = eoi + 1;
    }
    prefix = k;
  }
  emit(prefix);
  emit(eoi);
  if (bits > 0) bytes.push(cur & 255);
  w.byte(minCodeSize);
  for (let i = 0; i < bytes.length; i += 255) {
    const n = Math.min(255, bytes.length - i);
    w.byte(n);
    for (let j = 0; j < n; j++) w.byte(bytes[i + j]);
  }
  w.byte(0);
}

export function encodeGIF(frames, { delay = 120, loop = 0, dither = true, delays = null } = {}) {
  if (!frames.length) throw new Error("No frames");
  const { width, height } = frames[0];
  const pal = buildPalette(frames, 256);
  let bitsPer = 1;
  while ((1 << bitsPer) < pal.length) bitsPer++;
  const size = 1 << bitsPer;
  const w = new ByteWriter();
  w.str("GIF89a"); w.u16(width); w.u16(height);
  w.byte(0x80 | ((bitsPer - 1) << 4) | (bitsPer - 1)); // global colour table
  w.byte(0); w.byte(0);
  for (let i = 0; i < size; i++) { const c = pal[i] || [0, 0, 0]; w.byte(c[0]); w.byte(c[1]); w.byte(c[2]); }
  if (frames.length > 1) { // NETSCAPE2.0 looping
    w.byte(0x21); w.byte(0xff); w.byte(11); w.str("NETSCAPE2.0"); w.byte(3); w.byte(1); w.u16(loop); w.byte(0);
  }
  frames.forEach((f, fi) => {
    const cs = Math.round((delays ? delays[fi] : delay) / 10);
    w.byte(0x21); w.byte(0xf9); w.byte(4); w.byte(0x04); w.u16(Math.max(2, cs)); w.byte(0); w.byte(0);
    w.byte(0x2c); w.u16(0); w.u16(0); w.u16(f.width); w.u16(f.height); w.byte(0);
    lzwEncode(indexFrame(f, pal, dither), Math.max(2, bitsPer), w);
  });
  w.byte(0x3b);
  return w.done();
}
