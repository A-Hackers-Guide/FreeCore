// RAW / TIFF parsing: embedded JPEG previews, orientation, uncompressed and LZW TIFF, uncompressed DNG (Bayer).
import { test } from "node:test";
import assert from "node:assert/strict";
import { findPreviews, largestPreview, jpegExtent, tiffOrientation, decodeTiff, lzwDecode, packBitsDecode, rawImage, isRawName, readIfds, orientedSize } from "../raw.js";

// A tiny structurally valid JPEG (SOI, SOF0 with size, SOS + entropy bytes incl. stuffed FF00, EOI).
function fakeJpeg(w, h, extra = 20) {
  const sof = [0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  const sos = [0xff, 0xda, 0, 12, 3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0];
  const data = []; for (let i = 0; i < extra; i++) data.push(i === 5 ? 0xff : (i * 37) & 0x7f, ...(i === 5 ? [0] : []));
  return Uint8Array.from([0xff, 0xd8, ...sof, ...sos, ...data, 0xff, 0xd9]);
}
// Minimal little-endian TIFF writer: ifds = [{ entries: [[tag, type, values]], data?: { [tag]: Uint8Array } }]
function tiff(build) {
  const buf = new Uint8Array(1 << 16), dv = new DataView(buf.buffer);
  buf.set([0x49, 0x49, 42, 0]); let end = 8;
  const alloc = (n) => { const o = end; end += n + (n & 1); return o; };
  const sizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1 };
  const writeIfd = (entries) => {
    const off = alloc(2 + entries.length * 12 + 4);
    dv.setUint16(off, entries.length, true);
    entries.sort((a, b) => a[0] - b[0]).forEach(([tag, type, vals], k) => {
      const e = off + 2 + k * 12, n = vals.length, size = sizes[type] * n;
      dv.setUint16(e, tag, true); dv.setUint16(e + 2, type, true); dv.setUint32(e + 4, n, true);
      const at = size <= 4 ? e + 8 : alloc(size);
      if (size > 4) dv.setUint32(e + 8, at, true);
      vals.forEach((v, i) => { const o = at + i * sizes[type]; if (type === 3) dv.setUint16(o, v, true); else if (type === 4) dv.setUint32(o, v, true); else if (type === 5) { dv.setUint32(o, Math.round(v * 1000), true); dv.setUint32(o + 4, 1000, true); } else buf[o] = v; });
    });
    return off;
  };
  const blob = (bytes) => { const o = alloc(bytes.length); buf.set(bytes, o); return o; };
  const first = build({ writeIfd, blob, dv });
  dv.setUint32(4, first, true);
  return buf.slice(0, end);
}

test("raw names", () => {
  assert.ok(isRawName("IMG_0001.CR2") && isRawName("a.dng") && isRawName("x.NEF") && isRawName("y.arw") && isRawName("z.raf"));
  assert.ok(!isRawName("a.jpg") && !isRawName("dng.png"));
});

test("jpegExtent walks markers, skips stuffed bytes, finds size and end", () => {
  const j = fakeJpeg(640, 480);
  const x = jpegExtent(j, 0);
  assert.equal(x.width, 640); assert.equal(x.height, 480); assert.equal(x.end, j.length);
  assert.equal(jpegExtent(Uint8Array.from([1, 2, 3]), 0), null);
});

test("CR2/NEF-style TIFF: finds the biggest JPEGInterchangeFormat preview and the orientation", () => {
  const small = fakeJpeg(160, 120), big = fakeJpeg(1620, 1080, 60);
  const file = tiff(({ writeIfd, blob }) => {
    const s = blob(small), b = blob(big);
    const sub = writeIfd([[513, 4, [b]], [514, 4, [big.length]]]);
    return writeIfd([[274, 3, [6]], [513, 4, [s]], [514, 4, [small.length]], [330, 4, [sub]]]);
  });
  const all = findPreviews(file);
  assert.equal(all.length, 2);
  assert.equal(all[0].width, 1620);
  const p = largestPreview(file);
  assert.equal(p.jpeg[0], 0xff); assert.equal(p.jpeg[1], 0xd8); assert.equal(p.jpeg.length, big.length);
  assert.equal(tiffOrientation(file), 6);
  assert.deepEqual(orientedSize(1620, 1080, 6), { w: 1080, h: 1620 });
  const r = rawImage(file);
  assert.equal(r.kind, "jpeg"); assert.equal(r.orientation, 6);
});

test("DNG preview in a strip (compression 7, YCbCr) is found; the CFA raw strip is not mistaken for a JPEG", () => {
  const prev = fakeJpeg(1024, 683, 40);
  const file = tiff(({ writeIfd, blob }) => {
    const p = blob(prev);
    const rawData = blob(new Uint8Array(64));
    const rawIfd = writeIfd([[254, 4, [0]], [256, 4, [4]], [257, 4, [4]], [258, 3, [16]], [259, 3, [7]], [262, 3, [32803]], [273, 4, [rawData]], [279, 4, [64]]]);
    return writeIfd([[254, 4, [1]], [256, 4, [1024]], [257, 4, [683]], [259, 3, [7]], [262, 3, [6]], [273, 4, [p]], [279, 4, [prev.length]], [330, 4, [rawIfd]]]);
  });
  const all = findPreviews(file);
  assert.equal(all.length, 1);
  assert.equal(all[0].from, "strip");
  assert.equal(readIfds(file).ifds.length, 2);
});

test("Fujifilm RAF header and the scan fallback", () => {
  const j = fakeJpeg(1920, 1280, 30);
  const raf = new Uint8Array(200 + j.length);
  raf.set(new TextEncoder().encode("FUJIFILMCCD-RAW 0201"), 0);
  new DataView(raf.buffer).setUint32(84, 200, false); new DataView(raf.buffer).setUint32(88, j.length, false);
  raf.set(j, 200);
  assert.equal(findPreviews(raf)[0].from, "raf");
  const junk = new Uint8Array(500 + j.length); junk.fill(7); junk.set(j, 333);
  const p = findPreviews(junk);
  assert.equal(p[0].from, "scan"); assert.equal(p[0].offset, 333); assert.equal(p[0].width, 1920);
});

test("uncompressed 8-bit RGB TIFF decodes; LZW + predictor and PackBits work", () => {
  const px = [255, 0, 0, 0, 255, 0, 0, 0, 255, 128, 128, 128];
  const file = tiff(({ writeIfd, blob }) => { const s = blob(Uint8Array.from(px)); return writeIfd([[256, 4, [2]], [257, 4, [2]], [258, 3, [8, 8, 8]], [259, 3, [1]], [262, 3, [2]], [277, 3, [3]], [273, 4, [s]], [279, 4, [12]]]); });
  const img = decodeTiff(file);
  assert.equal(img.width, 2); assert.equal(img.height, 2);
  assert.deepEqual([...img.data.slice(0, 4)], [255, 0, 0, 255]);
  assert.deepEqual([...img.data.slice(12, 16)], [128, 128, 128, 255]);
  // LZW: encode with a tiny reference encoder
  const enc = lzwEncode(Uint8Array.from([1, 2, 3, 1, 2, 3, 1, 2, 3, 4, 4, 4, 4, 4]));
  assert.deepEqual([...lzwDecode(enc)], [1, 2, 3, 1, 2, 3, 1, 2, 3, 4, 4, 4, 4, 4]);
  const long = Uint8Array.from({ length: 3000 }, (_, i) => (i * 7) % 251);
  assert.deepEqual([...lzwDecode(lzwEncode(long))], [...long]);
  assert.deepEqual([...packBitsDecode(Uint8Array.from([2, 1, 2, 3, 0xfd, 9]))], [1, 2, 3, 9, 9, 9, 9]);
});

test("uncompressed DNG with a Bayer mosaic: half-size demosaic, levels, white balance", () => {
  // 4×4 RGGB, 16-bit: R=white level, G=quarter, B=0 → reddish pixels
  const W = 4, H = 4, data = new Uint8Array(W * H * 2), dv = new DataView(data.buffer);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = (y & 1) * 2 + (x & 1); const v = c === 0 ? 4095 : c === 3 ? 0 : 1024; dv.setUint16((y * W + x) * 2, v, true); }
  const file = tiff(({ writeIfd, blob }) => {
    const s = blob(data);
    const raw = writeIfd([[254, 4, [0]], [256, 4, [W]], [257, 4, [H]], [258, 3, [16]], [259, 3, [1]], [262, 3, [32803]], [277, 3, [1]], [273, 4, [s]], [279, 4, [data.length]], [33421, 3, [2, 2]], [33422, 1, [0, 1, 1, 2]], [50714, 3, [0]], [50717, 3, [4095]]]);
    return writeIfd([[254, 4, [1]], [330, 4, [raw]], [50728, 5, [1, 1, 1]]]);
  });
  const img = decodeTiff(file);
  assert.equal(img.width, 2); assert.equal(img.height, 2);
  const [r, g, b] = img.data;
  assert.equal(r, 255); assert.equal(b, 0);
  assert.ok(g > 100 && g < 160, "green ≈ sRGB(0.25) ≈ 137, got " + g);
  const ri = rawImage(file);
  assert.equal(ri.kind, "pixels");
});

function lzwEncode(data) {
  const bits = []; let codeLen = 9;
  const put = (v) => { for (let k = codeLen - 1; k >= 0; k--) bits.push((v >> k) & 1); };
  let dict = new Map(); for (let i = 0; i < 256; i++) dict.set(String(i), i);
  let next = 258; put(256);
  let w = "";
  for (const c of data) {
    const wc = w ? w + "," + c : String(c);
    if (dict.has(wc)) { w = wc; continue; }
    put(dict.get(w)); dict.set(wc, next++);
    if (next >= 1 << codeLen && codeLen < 12) codeLen++;
    w = String(c);
  }
  if (w) put(dict.get(w));
  put(257);
  const out = new Uint8Array(Math.ceil(bits.length / 8));
  bits.forEach((b, i) => { if (b) out[i >> 3] |= 0x80 >> (i & 7); });
  return out;
}
