// A small animated-GIF encoder, made on this device (no library, no server).
// One global 256-colour palette picked from the frames (popularity of 15-bit
// colours), nearest-colour mapping with a cache, LZW compression. Pure: works
// on RGBA Uint8ClampedArray frames, so it's unit-testable in node.

// frames: [Uint8ClampedArray RGBA w*h*4]; -> palette Uint8Array (n*3), and a lookup for 15-bit colours.
export function buildPalette(frames, max = 256) {
  const hist = new Uint32Array(32768);
  for (const f of frames) {
    const step = f.length > 4 * 160000 ? 8 : 4; // sample big frames
    for (let i = 0; i < f.length; i += step * 1) {
      if ((i & 3) !== 0) continue;
      hist[((f[i] >> 3) << 10) | ((f[i + 1] >> 3) << 5) | (f[i + 2] >> 3)]++;
    }
  }
  const used = [];
  for (let c = 0; c < 32768; c++) if (hist[c]) used.push(c);
  used.sort((a, b) => hist[b] - hist[a]);
  // Spread the picks: skip colours too close to an already-chosen one while we have plenty.
  const chosen = [];
  const close = (a, b, d) => Math.abs((a >> 10) - (b >> 10)) <= d && Math.abs(((a >> 5) & 31) - ((b >> 5) & 31)) <= d && Math.abs((a & 31) - (b & 31)) <= d;
  for (const d of used.length > max * 4 ? [2, 1, 0] : [0]) {
    for (const c of used) {
      if (chosen.length >= max) break;
      if (chosen.includes(c)) continue;
      if (d && chosen.some((x) => close(x, c, d))) continue;
      chosen.push(c);
    }
    if (chosen.length >= max) break;
  }
  if (!chosen.length) chosen.push(0);
  const pal = new Uint8Array(chosen.length * 3);
  chosen.forEach((c, i) => { pal[i * 3] = ((c >> 10) << 3) | 4; pal[i * 3 + 1] = (((c >> 5) & 31) << 3) | 4; pal[i * 3 + 2] = ((c & 31) << 3) | 4; });
  return pal;
}

export function makeMapper(pal) {
  const n = pal.length / 3;
  const cache = new Int16Array(32768).fill(-1);
  return (r, g, b) => {
    const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let v = cache[k];
    if (v >= 0) return v;
    let best = 0, bd = Infinity;
    for (let i = 0; i < n; i++) {
      const dr = pal[i * 3] - r, dg = pal[i * 3 + 1] - g, db = pal[i * 3 + 2] - b;
      const d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
      if (d < bd) { bd = d; best = i; if (!d) break; }
    }
    cache[k] = best;
    return best;
  };
}

// GIF LZW for one frame of palette indices. -> array of bytes (sub-blocks not included).
export function lzwEncode(indices, minCodeSize) {
  const clear = 1 << minCodeSize, eoi = clear + 1;
  const out = [];
  let cur = 0, curBits = 0;
  let codeSize = minCodeSize + 1;
  const emit = (code) => {
    cur |= code << curBits; curBits += codeSize;
    while (curBits >= 8) { out.push(cur & 255); cur >>>= 8; curBits -= 8; }
  };
  let dict = new Map(), next = eoi + 1;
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
      dict = new Map(); next = eoi + 1; codeSize = minCodeSize + 1;
    }
    prefix = k;
  }
  if (indices.length) emit(prefix);
  emit(eoi);
  if (curBits > 0) out.push(cur & 255);
  return out;
}

// frames: [Uint8ClampedArray RGBA]; opts: { delayCs (1/100 s per frame), loop (0 = forever) }
export function encodeGIF(frames, width, height, { delayCs = 10, loop = 0, palette = null } = {}) {
  const pal = palette || buildPalette(frames);
  let bits = 1;
  while ((1 << bits) < pal.length / 3) bits++;
  const size = 1 << bits;
  const map = makeMapper(pal);
  const bytes = [];
  const w16 = (v) => bytes.push(v & 255, (v >> 8) & 255);
  const str = (s) => { for (const c of s) bytes.push(c.charCodeAt(0)); };
  str("GIF89a"); w16(width); w16(height);
  bytes.push(0x80 | ((bits - 1) << 4) | (bits - 1), 0, 0);   // global colour table, size
  for (let i = 0; i < size; i++) bytes.push(pal[i * 3] || 0, pal[i * 3 + 1] || 0, pal[i * 3 + 2] || 0);
  if (frames.length > 1) { bytes.push(0x21, 0xff, 11); str("NETSCAPE2.0"); bytes.push(3, 1); w16(loop); bytes.push(0); }
  const minCode = Math.max(2, bits);
  const idx = new Uint8Array(width * height);
  for (const f of frames) {
    bytes.push(0x21, 0xf9, 4, 0x04); w16(delayCs); bytes.push(0, 0);   // graphic control: do not dispose
    bytes.push(0x2c); w16(0); w16(0); w16(width); w16(height); bytes.push(0);
    for (let p = 0, i = 0; p < idx.length; p++, i += 4) idx[p] = map(f[i], f[i + 1], f[i + 2]);
    const data = lzwEncode(idx, minCode);
    bytes.push(minCode);
    for (let i = 0; i < data.length; i += 255) { const n = Math.min(255, data.length - i); bytes.push(n); for (let j = 0; j < n; j++) bytes.push(data[i + j]); }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return new Uint8Array(bytes);
}
