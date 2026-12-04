// GIF decoder and encoder written for FreeTools (no libraries).
//
//   const gif = decodeGIF(bytes)
//     → { width, height, loop, frames: [{ rgba, delay, disposal, x, y, w, h, transparent }] }
//     every frame's `rgba` is the full composited picture (disposal methods applied).
//   const bytes = encodeGIF({ width, height, loop: 0, frames: [{ indices, palette: [{r,g,b}], delay, transparent }] })
//     loop 0 = forever, n = repeat n times, -1 = play once (no loop block). delay in ms.

/* ------------------------------------------------------------------- LZW */
export function lzwDecode(minSize, data, pixelCount) {
  const out = new Uint8Array(pixelCount);
  const clear = 1 << minSize, eoi = clear + 1;
  let codeSize = minSize + 1, next = eoi + 1;
  const prefix = new Uint16Array(4096), suffix = new Uint8Array(4096), stack = new Uint8Array(4097);
  for (let i = 0; i < clear; i++) suffix[i] = i;
  let prev = -1, first = 0, op = 0, bits = 0, buf = 0, pos = 0;
  outer: while (op < pixelCount) {
    while (bits < codeSize) { if (pos >= data.length) break outer; buf |= data[pos++] << bits; bits += 8; }
    const code = buf & ((1 << codeSize) - 1);
    buf >>>= codeSize; bits -= codeSize;
    if (code === clear) { codeSize = minSize + 1; next = eoi + 1; prev = -1; continue; }
    if (code === eoi) break;
    if (prev === -1) { if (code >= clear) continue; out[op++] = code; prev = code; first = code; continue; }
    let c = code, sp = 0;
    if (code >= next) { stack[sp++] = first; c = prev; }
    while (c >= clear && sp < 4096) { stack[sp++] = suffix[c]; c = prefix[c]; }
    first = c; stack[sp++] = c;
    while (sp && op < pixelCount) out[op++] = stack[--sp];
    if (next < 4096) { prefix[next] = prev; suffix[next] = first; next++; if (next === 1 << codeSize && codeSize < 12) codeSize++; }
    prev = code;
  }
  return out;
}

export function lzwEncode(minSize, idx) {
  const bytes = [];
  let cur = 0, nbits = 0;
  const clear = 1 << minSize, eoi = clear + 1;
  let codeSize = minSize + 1, next = eoi + 1;
  const write = (code) => { cur |= code << nbits; nbits += codeSize; while (nbits >= 8) { bytes.push(cur & 255); cur >>>= 8; nbits -= 8; } };
  const dict = new Map();
  write(clear);
  if (!idx.length) { write(eoi); if (nbits) bytes.push(cur & 255); return new Uint8Array(bytes); }
  let prefix = idx[0];
  for (let i = 1; i < idx.length; i++) {
    const k = idx[i], key = (prefix << 8) | k, v = dict.get(key);
    if (v !== undefined) { prefix = v; continue; }
    write(prefix);
    if (next < 4096) { dict.set(key, next++); if (next > 1 << codeSize && codeSize < 12) codeSize++; }
    else { write(clear); dict.clear(); codeSize = minSize + 1; next = eoi + 1; }
    prefix = k;
  }
  write(prefix);
  write(eoi);
  if (nbits) bytes.push(cur & 255);
  return new Uint8Array(bytes);
}

/* --------------------------------------------------------------- decoder */
// maxPixels: total decoded pixels (width × height × frames) before giving up with a clear message.
export function decodeGIF(input, { maxPixels = 250e6 } = {}) {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (b.length < 13) throw new Error("That isn't a GIF file (or it's empty).");
  const sig = String.fromCharCode(...b.subarray(0, 6));
  if (sig !== "GIF87a" && sig !== "GIF89a") throw new Error("That isn't a GIF file.");
  const u16 = (p) => b[p] | (b[p + 1] << 8);
  const width = u16(6), height = u16(8), packed = b[10];
  if (!width || !height) throw new Error("This GIF has no size.");
  let p = 13;
  let gct = null;
  const readTable = (n) => { const t = []; for (let i = 0; i < n; i++) t.push([b[p + i * 3], b[p + i * 3 + 1], b[p + i * 3 + 2]]); p += n * 3; return t; };
  if (packed & 0x80) gct = readTable(2 << (packed & 7));
  const canvas = new Uint8ClampedArray(width * height * 4);
  const frames = [];
  let gce = null, loop = -1, prevDisposal = 0, prevRect = null, saved = null;
  const subBlocks = () => {
    const parts = []; let total = 0;
    while (p < b.length) { const n = b[p++]; if (!n) break; parts.push(b.subarray(p, p + n)); total += n; p += n; }
    const out = new Uint8Array(total); let o = 0;
    for (const x of parts) { out.set(x, o); o += x.length; }
    return out;
  };
  while (p < b.length) {
    const t = b[p++];
    if (t === 0x3b) break;
    if (t === 0x21) {
      const label = b[p++];
      if (label === 0xf9) {
        const n = b[p];
        const pk = b[p + 1];
        gce = { disposal: (pk >> 2) & 7, transparent: pk & 1 ? b[p + 4] : -1, delay: u16(p + 2) * 10 };
        p += n + 1;
        subBlocks();
      } else if (label === 0xff) {
        const data = subBlocks();
        const id = String.fromCharCode(...data.subarray(0, 11));
        if ((id === "NETSCAPE2.0" || id === "ANIMEXTS1.0") && data[11] === 1) loop = data[12] | (data[13] << 8);
      } else subBlocks();
      continue;
    }
    if (t === 0x2c) {
      const x = u16(p), y = u16(p + 2), w = u16(p + 4), hh = u16(p + 6), pk = b[p + 8];
      p += 9;
      const table = pk & 0x80 ? readTable(2 << (pk & 7)) : gct;
      const minSize = b[p++];
      const data = subBlocks();
      if (!table) throw new Error("This GIF has no colour table.");
      if (minSize < 1 || minSize > 11) throw new Error("This GIF is damaged.");
      let idx = lzwDecode(minSize, data, w * hh);
      if (pk & 0x40) { // interlaced
        const out = new Uint8Array(w * hh);
        let row = 0;
        for (const [start, step] of [[0, 8], [4, 8], [2, 4], [1, 2]]) for (let yy = start; yy < hh; yy += step) { out.set(idx.subarray(row * w, row * w + w), yy * w); row++; }
        idx = out;
      }
      // Dispose the previous frame.
      if (prevDisposal === 2 && prevRect) clearRect(canvas, width, height, prevRect);
      else if (prevDisposal === 3 && saved) canvas.set(saved);
      const g = gce || { disposal: 0, transparent: -1, delay: 0 };
      saved = g.disposal === 3 ? canvas.slice() : null;
      for (let yy = 0; yy < hh; yy++) {
        const cy = y + yy;
        if (cy >= height) break;
        for (let xx = 0; xx < w; xx++) {
          const cx = x + xx;
          if (cx >= width) break;
          const k = idx[yy * w + xx];
          if (k === g.transparent) continue;
          const c = table[k] || [0, 0, 0], o = (cy * width + cx) * 4;
          canvas[o] = c[0]; canvas[o + 1] = c[1]; canvas[o + 2] = c[2]; canvas[o + 3] = 255;
        }
      }
      if ((frames.length + 1) * width * height > maxPixels) throw new Error("This GIF is too large to open in the browser (too many frames at this size).");
      frames.push({ rgba: canvas.slice(), delay: g.delay, disposal: g.disposal, transparent: g.transparent, x, y, w, h: hh });
      prevDisposal = g.disposal; prevRect = { x, y, w, h: hh };
      gce = null;
      continue;
    }
    break; // unknown block: stop
  }
  if (!frames.length) throw new Error("No frames found in this GIF.");
  return { width, height, loop, frames };
}
function clearRect(c, W, H, r) {
  for (let y = r.y; y < Math.min(H, r.y + r.h); y++) c.fill(0, (y * W + r.x) * 4, (y * W + Math.min(W, r.x + r.w)) * 4);
}

/* --------------------------------------------------------------- encoder */
export function encodeGIF({ width, height, frames, loop = 0 }) {
  const out = [];
  const push = (...xs) => { for (const x of xs) out.push(x); };
  const u16 = (v) => push(v & 255, (v >> 8) & 255);
  for (const ch of "GIF89a") out.push(ch.charCodeAt(0));
  u16(width); u16(height); push(0, 0, 0);
  if (loop >= 0) { push(0x21, 0xff, 11); for (const ch of "NETSCAPE2.0") out.push(ch.charCodeAt(0)); push(3, 1); u16(loop); push(0); }
  for (const f of frames) {
    const pal = f.palette.length ? f.palette : [{ r: 0, g: 0, b: 0 }];
    let bits = 1;
    while (1 << bits < pal.length) bits++;
    const tr = f.transparent >= 0 ? f.transparent : -1;
    push(0x21, 0xf9, 4, ((f.disposal || (tr >= 0 ? 2 : 1)) << 2) | (tr >= 0 ? 1 : 0)); u16(Math.round((f.delay || 0) / 10)); push(tr >= 0 ? tr : 0, 0);
    const fx = f.x || 0, fy = f.y || 0, fw = f.w || width, fh = f.h || height;
    push(0x2c); u16(fx); u16(fy); u16(fw); u16(fh); push(0x80 | (bits - 1));
    for (let i = 0; i < 1 << bits; i++) { const c = pal[i] || { r: 0, g: 0, b: 0 }; push(c.r, c.g, c.b); }
    const minSize = Math.max(2, bits);
    push(minSize);
    const data = lzwEncode(minSize, f.indices);
    for (let i = 0; i < data.length; i += 255) { const n = Math.min(255, data.length - i); out.push(n); for (let j = 0; j < n; j++) out.push(data[i + j]); }
    push(0);
  }
  push(0x3b);
  return Uint8Array.from(out);
}
