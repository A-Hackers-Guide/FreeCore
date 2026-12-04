// RAW and TIFF files, in plain JS (no codecs, nothing uploaded).
//  - Finds the JPEG previews cameras embed in RAW files (DNG, CR2, NEF, ARW,
//    ORF, RW2, PEF, SRW, RAF, CR3...) by walking the TIFF structure (IFDs,
//    SubIFDs, JPEGInterchangeFormat, RW2 JpgFromRaw, Fujifilm's RAF header) or,
//    as a last resort, scanning for complete JPEG streams.
//  - Decodes uncompressed / LZW / PackBits TIFFs (Chrome and Firefox can't show
//    TIFF) and uncompressed DNGs: linear RGB or a Bayer mosaic (half-size
//    demosaic with black / white level and as-shot white balance).
// Pure: works on ArrayBuffer / Uint8Array, returns { width, height, data } or JPEG bytes.
//
// Round 8 (security audit): hostile files can't hang or exhaust memory. SubIFD
// lists and the IFD walk are capped (400 000 SubIFD pointers used to hang the
// tab), decompression stops at the size the image needs (an LZW strip could
// inflate to gigabytes), the last-resort JPEG scan has a work budget (nested
// SOI markers made it quadratic), and decodeTiff never throws.

export const RAW_EXT = /\.(dng|cr2|cr3|crw|nef|nrw|arw|srf|sr2|orf|rw2|raf|pef|srw|3fr|erf|kdc|dcr|mrw|iiq|rwl|x3f)$/i;
export const isRawName = (name) => RAW_EXT.test(String(name || ""));
const u8 = (b) => (b instanceof Uint8Array ? b : new Uint8Array(b.buffer ? b.buffer : b, b.byteOffset || 0, b.byteLength));
const ascii = (b, o, n) => { let s = ""; for (let i = 0; i < n && o + i < b.length; i++) s += String.fromCharCode(b[o + i]); return s; };

/* ------------------------------------------------------------------ TIFF */

const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };

// Byte order + first IFD offset, or null. Accepts TIFF (42), ORF (0x4f52 / 0x5352) and RW2 (0x55).
export function tiffHeader(bytes, base = 0) {
  const b = u8(bytes);
  if (b.length < base + 8) return null;
  const le = b[base] === 0x49 && b[base + 1] === 0x49, be = b[base] === 0x4d && b[base + 1] === 0x4d;
  if (!le && !be) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const magic = dv.getUint16(base + 2, le);
  if (![42, 0x4f52, 0x5352, 0x55].includes(magic)) return null;
  return { le, magic, first: dv.getUint32(base + 4, le), dv, b, base };
}

// All IFDs (main chain, SubIFDs, and the EXIF IFD), each { offset, tags: Map(tag → entry) }.
export function readIfds(bytes, base = 0) {
  const H = tiffHeader(bytes, base);
  if (!H) return { ifds: [], le: true };
  const { dv, b, le } = H;
  const ifds = [], seen = new Set();
  const queue = [[H.first, "main"]];
  let visits = 0;
  while (queue.length && ifds.length < 64 && visits++ < 512) {
    const [off, kind] = queue.shift();
    const at = base + off;
    if (!off || seen.has(off) || at + 2 > b.length) continue;
    seen.add(off);
    const n = dv.getUint16(at, le);
    if (n > 1000 || at + 2 + n * 12 > b.length) continue;
    const tags = new Map();
    for (let k = 0; k < n; k++) {
      const e = at + 2 + k * 12;
      const tag = dv.getUint16(e, le), type = dv.getUint16(e + 2, le), count = dv.getUint32(e + 4, le);
      const size = (TYPE_SIZE[type] || 1) * count;
      const voff = size <= 4 ? e + 8 : base + dv.getUint32(e + 8, le);
      tags.set(tag, { tag, type, count, voff, size });
    }
    const ifd = { offset: off, kind, tags };
    ifds.push(ifd);
    if (kind === "main") { const next = dv.getUint32(at + 2 + n * 12, le); if (next) queue.push([next, "main"]); }
    for (const t of [330, 34665]) {
      const e = tags.get(t);
      if (e) for (const v of values(H, e, 32)) if (queue.length < 256) queue.push([v, t === 330 ? "sub" : "exif"]);
    }
  }
  return { ifds, le, H };
}

// Numeric values of a tag (rationals as numbers).
export function values(H, e, max = 1 << 20) {
  if (!e) return [];
  const { dv, b, le } = H;
  const out = [];
  const n = Math.min(e.count, max), sz = TYPE_SIZE[e.type] || 1;
  if (e.voff + n * sz > b.length) return out;
  for (let i = 0; i < n; i++) {
    const o = e.voff + i * sz;
    switch (e.type) {
      case 1: case 7: case 2: out.push(b[o]); break;
      case 6: out.push(dv.getInt8(o)); break;
      case 3: out.push(dv.getUint16(o, le)); break;
      case 8: out.push(dv.getInt16(o, le)); break;
      case 4: case 13: out.push(dv.getUint32(o, le)); break;
      case 9: out.push(dv.getInt32(o, le)); break;
      case 5: { const d = dv.getUint32(o + 4, le); out.push(d ? dv.getUint32(o, le) / d : 0); break; }
      case 10: { const d = dv.getInt32(o + 4, le); out.push(d ? dv.getInt32(o, le) / d : 0); break; }
      case 11: out.push(dv.getFloat32(o, le)); break;
      case 12: out.push(dv.getFloat64(o, le)); break;
      default: out.push(b[o]);
    }
  }
  return out;
}
const one = (H, ifd, tag, def = 0) => { const v = values(H, ifd.tags.get(tag), 1); return v.length ? v[0] : def; };

/* ------------------------------------------------------------------ JPEG */

// Walks a JPEG stream at `off`: { end, width, height } or null if it isn't a complete JPEG.
// `budget` ({ left }) is shared work across calls: each step costs 1, null once it runs out.
export function jpegExtent(bytes, off = 0, limit = 0, budget = null) {
  const b = u8(bytes);
  const stop = limit ? Math.min(b.length, off + limit) : b.length;
  if (b[off] !== 0xff || b[off + 1] !== 0xd8) return null;
  let i = off + 2, width = 0, height = 0;
  while (i + 2 <= stop) {
    if (budget && --budget.left < 0) return null;
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m === 0xd9) return { end: i + 2, width, height };
    if (i + 4 > stop) return null;
    if ((m >= 0xd0 && m <= 0xd7) || m === 0x01) { i += 2; continue; }
    const L = (b[i + 2] << 8) | b[i + 3];
    if (L < 2) return null;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { height = (b[i + 5] << 8) | b[i + 6]; width = (b[i + 7] << 8) | b[i + 8]; }
    i += 2 + L;
    if (m === 0xda) {
      // entropy-coded data: runs until a marker that isn't a stuffed byte or a restart
      while (i + 1 < stop) {
        if (budget && --budget.left < 0) return null;
        if (b[i] === 0xff) { const n = b[i + 1]; if (n === 0 || (n >= 0xd0 && n <= 0xd7) || n === 0xff) { i += n === 0xff ? 1 : 2; continue; } break; }
        i++;
      }
    }
  }
  return null;
}

// Every embedded JPEG we can find: [{ offset, length, width, height, from }], biggest first.
export function findPreviews(bytes) {
  const b = u8(bytes);
  const out = [];
  const add = (offset, length, from) => {
    if (!(offset > 0) || offset + 4 > b.length || out.some((p) => p.offset === offset)) return;
    const x = jpegExtent(b, offset, length ? length + 16 : 0);
    if (x && x.width && x.height) out.push({ offset, length: x.end - offset, width: x.width, height: x.height, from });
  };
  // Fujifilm RAF: big-endian offset/length of the JPEG at 84 / 88
  if (ascii(b, 0, 15) === "FUJIFILMCCD-RAW" && b.length > 100) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    add(dv.getUint32(84, false), dv.getUint32(88, false), "raf");
  }
  const { ifds, H } = readIfds(b);
  for (const ifd of ifds) {
    const jo = one(H, ifd, 513), jl = one(H, ifd, 514);
    if (jo && jl) add(jo, jl, "jpegif");
    const rw2 = ifd.tags.get(46); // Panasonic JpgFromRaw (bytes stored in place)
    if (rw2 && rw2.size > 100) add(rw2.voff, rw2.size, "rw2");
    const comp = one(H, ifd, 259), photo = one(H, ifd, 262, -1);
    if ((comp === 6 || comp === 7) && photo !== 32803 && photo !== 34892) {
      const so = values(H, ifd.tags.get(273), 4), sc = values(H, ifd.tags.get(279), 4);
      if (so.length === 1 && sc.length === 1) add(so[0], sc[0], "strip");
    }
  }
  if (!out.length) {
    // last resort (CR3, unknown makers): scan for whole JPEG streams, with a work budget of a
    // few passes over the file (nested SOI markers would otherwise make this quadratic)
    const budget = { left: 4 * b.length + 65536 };
    for (let i = 0; i + 3 < b.length && out.length < 12 && budget.left > 0; i++) {
      if (b[i] === 0xff && b[i + 1] === 0xd8 && b[i + 2] === 0xff && (b[i + 3] === 0xdb || b[i + 3] === 0xe0 || b[i + 3] === 0xe1 || b[i + 3] === 0xc4 || b[i + 3] === 0xc0)) {
        const x = jpegExtent(b, i, 0, budget);
        if (x && x.width && x.height) { out.push({ offset: i, length: x.end - i, width: x.width, height: x.height, from: "scan" }); i = x.end - 1; }
      }
    }
  }
  return out.sort((p, q) => q.width * q.height - p.width * p.height);
}
export function largestPreview(bytes) {
  const b = u8(bytes);
  const p = findPreviews(b)[0];
  return p ? { ...p, jpeg: b.subarray(p.offset, p.offset + p.length) } : null;
}
// EXIF orientation of IFD0 (1 if none).
export function tiffOrientation(bytes) {
  const { ifds, H } = readIfds(bytes);
  const main = ifds.find((i) => i.kind === "main");
  const o = main ? one(H, main, 274, 1) : 1;
  return o >= 1 && o <= 8 ? o : 1;
}

/* ---------------------------------------------------------- decompress */

export function lzwDecode(src, expected = 0) {
  // prefix / suffix tables (4096 codes), output grown as needed
  const prefix = new Int16Array(4096), suffix = new Uint8Array(4096), first = new Uint8Array(4096), len = new Uint16Array(4096);
  for (let i = 0; i < 256; i++) { prefix[i] = -1; suffix[i] = i; first[i] = i; len[i] = 1; }
  let out = new Uint8Array(expected ? expected + 4096 : Math.max(1024, src.length * 3)), op = 0;
  let bitPos = 0, codeLen = 9, next = 258, prev = -1;
  const total = src.length * 8;
  const ensure = (n) => { if (op + n > out.length) { const nb = new Uint8Array(Math.max(out.length * 2, op + n)); nb.set(out); out = nb; } };
  const emit = (code) => { const L = len[code]; ensure(L); let c = code; for (let k = L - 1; k >= 0; k--) { out[op + k] = suffix[c]; c = prefix[c]; } op += L; };
  while (bitPos + codeLen <= total) {
    let code = 0;
    for (let k = 0; k < codeLen; k++) { const p = bitPos + k; code = (code << 1) | ((src[p >> 3] >> (7 - (p & 7))) & 1); }
    bitPos += codeLen;
    if (code === 257) break;
    if (code === 256) { codeLen = 9; next = 258; prev = -1; continue; }
    if (prev < 0) { if (code > 255) break; emit(code); prev = code; continue; }
    if (code < next) {
      emit(code);
      if (next < 4096) { prefix[next] = prev; suffix[next] = first[code]; first[next] = first[prev]; len[next] = len[prev] + 1; next++; }
    } else if (code === next && next < 4096) {
      prefix[next] = prev; suffix[next] = first[prev]; first[next] = first[prev]; len[next] = len[prev] + 1; next++;
      emit(code);
    } else break;
    prev = code;
    if (next + 1 >= (1 << codeLen) && codeLen < 12) codeLen++;
    if (expected && op >= expected) break;
  }
  return out.subarray(0, op);
}

// `expected` > 0 caps the output (the strip's size): no runaway expansion.
export function packBitsDecode(src, expected = 0) {
  let out = new Uint8Array(expected || Math.max(1024, src.length * 2)), op = 0;
  const room = (n) => { if (op + n > out.length) { if (expected) return false; const nb = new Uint8Array(Math.max(out.length * 2, op + n)); nb.set(out); out = nb; } return true; };
  for (let i = 0; i < src.length && (!expected || op < expected);) {
    const n = (src[i] << 24) >> 24; i++;
    if (n >= 0) { const c = Math.min(n + 1, src.length - i); if (!room(c)) break; out.set(src.subarray(i, i + c), op); op += c; i += c; }
    else if (n !== -128) { if (i >= src.length) break; const c = 1 - n; if (!room(c)) break; out.fill(src[i++], op, op + c); op += c; }
  }
  return out.subarray(0, op);
}

/* -------------------------------------------------------------- decode */

const srgb = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
function gammaLUT(n) { const l = new Uint8ClampedArray(n); for (let i = 0; i < n; i++) l[i] = Math.round(srgb(i / (n - 1)) * 255); return l; }

// Picks the main image IFD (largest, prefers NewSubFileType 0).
function mainImage(ifds, H) {
  let best = null, bs = -1;
  for (const ifd of ifds) {
    if (ifd.kind === "exif") continue;
    const w = one(H, ifd, 256), h = one(H, ifd, 257);
    if (!w || !h || !ifd.tags.has(273)) continue;
    const s = w * h * (one(H, ifd, 254, 0) === 0 ? 4 : 1);
    if (s > bs) { bs = s; best = ifd; }
  }
  return best;
}

// Raw sample bytes of an IFD's strips, decompressed. null when unsupported.
function stripBytes(H, ifd, expected) {
  const comp = one(H, ifd, 259, 1);
  if (![1, 5, 32773].includes(comp)) return null;
  const so = values(H, ifd.tags.get(273)), sc = values(H, ifd.tags.get(279));
  if (!so.length || so.length !== sc.length) return null;
  const parts = [];
  let total = 0;
  for (let i = 0; i < so.length && total < expected; i++) {
    if (so[i] + sc[i] > H.b.length) return null;
    let chunk = H.b.subarray(so[i], so[i] + sc[i]);
    // never decompress more than the image still needs
    if (comp === 5) chunk = lzwDecode(chunk, expected - total);
    else if (comp === 32773) chunk = packBitsDecode(chunk, expected - total);
    if (chunk.length > expected - total) chunk = chunk.subarray(0, expected - total);
    parts.push(chunk); total += chunk.length;
  }
  const out = new Uint8Array(Math.max(total, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out.length >= expected ? out : null;
}

// Decodes an uncompressed (or LZW / PackBits) TIFF or uncompressed DNG.
// Returns { width, height, data: Uint8ClampedArray RGBA, orientation } or null.
export function decodeTiff(bytes, opts = {}) {
  try { return decodeTiffInner(bytes, opts); } catch { return null; }
}
function decodeTiffInner(bytes, { maxSide = 0 } = {}) {
  const { ifds, H } = readIfds(bytes);
  if (!H) return null;
  const ifd = mainImage(ifds, H);
  if (!ifd) return null;
  const W = one(H, ifd, 256), Ht = one(H, ifd, 257);
  const photo = one(H, ifd, 262, 2), spp = one(H, ifd, 277, 1), bits = one(H, ifd, 258, 8), planar = one(H, ifd, 284, 1), pred = one(H, ifd, 317, 1);
  if (planar !== 1 || (bits !== 8 && bits !== 16) || !Number.isInteger(W) || !Number.isInteger(Ht) || W < 1 || Ht < 1 || W * Ht > 100e6 || !(spp >= 1 && spp <= 4)) return null;
  const bpp = bits / 8;
  const raw = stripBytes(H, ifd, W * Ht * spp * bpp);
  if (!raw) return null;
  const le = H.le;
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const sample = bits === 8 ? (i) => raw[i] : (i) => dv.getUint16(i * 2, le);
  if (pred === 2 && bits === 8) for (let y = 0; y < Ht; y++) for (let x = 1; x < W; x++) for (let c = 0; c < spp; c++) { const i = (y * W + x) * spp + c; raw[i] = (raw[i] + raw[i - spp]) & 255; }
  const orientation = tiffOrientation(bytes);
  const maxV = (1 << bits) - 1;
  if (photo === 32803) return decodeCFA(H, ifd, W, Ht, sample, maxV, orientation, maxSide);
  // DNG levels (LinearRaw), else plain 0..max
  const black = values(H, ifd.tags.get(50714), 4), white = values(H, ifd.tags.get(50717), 4);
  const bl = black.length ? black[0] : 0, wl = white.length ? white[0] : maxV;
  const linear = photo === 34892;
  const neutral = linear ? asShotGains(H, ifds) : [1, 1, 1];
  const step = maxSide && Math.max(W, Ht) > maxSide ? Math.ceil(Math.max(W, Ht) / maxSide) : 1;
  const ow = Math.ceil(W / step), oh = Math.ceil(Ht / step);
  const out = new Uint8ClampedArray(ow * oh * 4);
  const g = linear ? gammaLUT(4096) : null;
  for (let y = 0, oy = 0; y < Ht; y += step, oy++) for (let x = 0, ox = 0; x < W; x += step, ox++) {
    const i = (y * W + x) * spp, o = (oy * ow + ox) * 4;
    if (photo === 2 || linear) {
      for (let c = 0; c < 3; c++) {
        let v = (sample(i + Math.min(c, spp - 1)) - bl) / (wl - bl);
        if (linear) out[o + c] = g[Math.max(0, Math.min(4095, Math.round(v * neutral[c] * 4095)))];
        else out[o + c] = Math.round(Math.max(0, Math.min(1, v)) * 255);
      }
    } else if (photo === 0 || photo === 1) {
      let v = (sample(i) - bl) / (wl - bl); if (photo === 0) v = 1 - v;
      out[o] = out[o + 1] = out[o + 2] = Math.round(Math.max(0, Math.min(1, v)) * 255);
    } else return null;
    out[o + 3] = spp === 4 && photo === 2 && one(H, ifd, 338, 0) ? Math.round(sample(i + 3) / maxV * 255) : 255;
  }
  return { width: ow, height: oh, data: out, orientation };
}
// White-balance gains from DNG AsShotNeutral (normalised to green).
function asShotGains(H, ifds) {
  for (const ifd of ifds) {
    const n = values(H, ifd.tags.get(50728), 3);
    if (n.length === 3 && n.every((v) => v > 0)) return [n[1] / n[0], 1, n[1] / n[2]];
  }
  return [1, 1, 1];
}
// Bayer mosaic → half-size RGB (one pixel per 2×2 cell), levels, white balance, sRGB gamma.
function decodeCFA(H, ifd, W, Ht, sample, maxV, orientation, maxSide) {
  const dim = values(H, ifd.tags.get(33421), 2);
  if (dim.length === 2 && (dim[0] !== 2 || dim[1] !== 2)) return null;
  const pat = values(H, ifd.tags.get(33422), 4);
  const cfa = pat.length === 4 ? pat : [0, 1, 1, 2]; // RGGB
  const black = values(H, ifd.tags.get(50714), 4), white = values(H, ifd.tags.get(50717), 1);
  const bl = black.length ? black.reduce((a, v) => a + v, 0) / black.length : 0, wl = white.length ? white[0] : maxV;
  const { ifds } = readIfds(H.b);
  const gains = asShotGains(H, ifds);
  const cw = W >> 1, ch = Ht >> 1;
  const step = maxSide && Math.max(cw, ch) > maxSide ? Math.ceil(Math.max(cw, ch) / maxSide) : 1;
  const ow = Math.ceil(cw / step), oh = Math.ceil(ch / step);
  const out = new Uint8ClampedArray(ow * oh * 4);
  const g = gammaLUT(4096);
  const acc = [0, 0, 0], cnt = [0, 0, 0];
  for (let cy = 0, oy = 0; cy < ch; cy += step, oy++) for (let cx = 0, ox = 0; cx < cw; cx += step, ox++) {
    acc[0] = acc[1] = acc[2] = 0; cnt[0] = cnt[1] = cnt[2] = 0;
    for (let k = 0; k < 4; k++) {
      const x = cx * 2 + (k & 1), y = cy * 2 + (k >> 1);
      const c = cfa[k]; if (c > 2) continue;
      acc[c] += sample(y * W + x); cnt[c]++;
    }
    const o = (oy * ow + ox) * 4;
    for (let c = 0; c < 3; c++) {
      const v = cnt[c] ? (acc[c] / cnt[c] - bl) / (wl - bl) : 0;
      out[o + c] = g[Math.max(0, Math.min(4095, Math.round(v * gains[c] * 4095)))];
    }
    out[o + 3] = 255;
  }
  return { width: ow, height: oh, data: out, orientation };
}

// The best picture in a RAW / TIFF file: a big embedded JPEG if there is one,
// else a decoded image, else a small preview. { kind: "jpeg", jpeg, orientation } | { kind: "pixels", ... } | null
export function rawImage(bytes, { maxSide = 0, minPreview = 1000 } = {}) {
  const b = u8(bytes);
  let orientation = 1;
  try { orientation = tiffOrientation(b); } catch {}
  let prev = null;
  try { prev = largestPreview(b); } catch {}
  if (prev && Math.max(prev.width, prev.height) >= minPreview) return { kind: "jpeg", jpeg: prev.jpeg, width: prev.width, height: prev.height, orientation };
  let px = null;
  try { px = decodeTiff(b, { maxSide }); } catch {}
  if (px) return { kind: "pixels", ...px };
  if (prev) return { kind: "jpeg", jpeg: prev.jpeg, width: prev.width, height: prev.height, orientation };
  return null;
}
// Size of a w×h image after an EXIF orientation (5..8 swap the sides).
export const orientedSize = (w, h, o) => (o >= 5 ? { w: h, h: w } : { w, h });
