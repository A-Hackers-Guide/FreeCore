import test from "node:test";
import assert from "node:assert/strict";
import { medianCut, mapToPalette, nearest, hex } from "../lib/quantize.js";
import { lzwEncode, lzwDecode, encodeGIF, decodeGIF } from "../lib/gif.js";
import { makeICO, readICO } from "../lib/ico.js";

const rgbaOf = (colors, w, h, fn) => { const a = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { const c = colors[fn(i % w, Math.floor(i / w))]; a.set([c[0], c[1], c[2], c[3] ?? 255], i * 4); } return a; };

test("median cut finds the dominant colours", () => {
  // 75% red, 25% blue, with a little noise
  const px = rgbaOf([[250, 10, 10], [10, 10, 245], [240, 20, 5]], 20, 20, (x, y) => (y < 15 ? (x % 2 ? 0 : 2) : 1));
  const pal = medianCut(px, 2);
  assert.equal(pal.length, 2);
  assert.ok(pal[0].r > 200 && pal[0].b < 30);
  assert.ok(Math.abs(pal[0].share - 0.75) < 0.01);
  assert.ok(pal[1].b > 200);
  assert.equal(hex({ r: 255, g: 0, b: 16 }), "#ff0010");
});
test("median cut ignores transparent pixels and handles flat images", () => {
  const px = rgbaOf([[0, 0, 0, 0], [5, 6, 7]], 4, 4, (x) => (x < 2 ? 0 : 1));
  const pal = medianCut(px, 8);
  assert.deepEqual(pal.map((c) => [c.r, c.g, c.b]), [[5, 6, 7]]);
  assert.deepEqual(medianCut(new Uint8ClampedArray(16), 4), []);
});
test("palette mapping (plain and dithered)", () => {
  const pal = [{ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }];
  assert.equal(nearest(pal, 200, 200, 200), 1);
  const px = rgbaOf([[128, 128, 128]], 8, 8, () => 0);
  const plain = mapToPalette(px, 8, 8, pal);
  assert.ok(plain.every((v) => v === plain[0]));
  const dith = mapToPalette(px, 8, 8, pal, { dither: true });
  const ones = dith.reduce((a, v) => a + v, 0);
  assert.ok(ones > 20 && ones < 44, "dithering mixes both colours about half and half");
  const tr = mapToPalette(rgbaOf([[0, 0, 0, 0]], 2, 1, () => 0), 2, 1, pal, { transparent: 3 });
  assert.deepEqual([...tr], [3, 3]);
});
test("LZW round trip, including dictionary resets", () => {
  for (const [min, n] of [[2, 10], [8, 50000], [4, 9000]]) {
    const data = Uint8Array.from({ length: n }, (_, i) => ((i * 7919) ^ (i >> 3)) % (1 << min));
    assert.deepEqual(lzwDecode(min, lzwEncode(min, data), n), data);
  }
  const flat = new Uint8Array(100000).fill(1);
  const enc = lzwEncode(2, flat);
  assert.ok(enc.length < 2000);
  assert.deepEqual(lzwDecode(2, enc, flat.length), flat);
});
test("GIF encode → decode round trip with animation, loop and transparency", () => {
  const W = 13, H = 7;
  const pal = [{ r: 255, g: 0, b: 0 }, { r: 0, g: 255, b: 0 }, { r: 0, g: 0, b: 255 }];
  const f1 = Uint8Array.from({ length: W * H }, (_, i) => i % 3);
  const f2 = Uint8Array.from({ length: W * H }, (_, i) => (i < W ? 3 : 2)); // first row transparent
  const bytes = encodeGIF({ width: W, height: H, loop: 0, frames: [{ indices: f1, palette: pal, delay: 100, disposal: 1 }, { indices: f2, palette: [...pal, { r: 0, g: 0, b: 0 }], delay: 250, transparent: 3, disposal: 1 }] });
  assert.equal(String.fromCharCode(...bytes.subarray(0, 6)), "GIF89a");
  const g = decodeGIF(bytes);
  assert.equal(g.width, W); assert.equal(g.height, H); assert.equal(g.loop, 0);
  assert.equal(g.frames.length, 2);
  assert.equal(g.frames[0].delay, 100); assert.equal(g.frames[1].delay, 250);
  const px = (f, i) => [...g.frames[f].rgba.subarray(i * 4, i * 4 + 4)];
  assert.deepEqual(px(0, 0), [255, 0, 0, 255]);
  assert.deepEqual(px(0, 4), [0, 255, 0, 255]);
  // frame 2: transparent first row keeps frame 1 underneath (disposal 1 = keep)
  assert.deepEqual(px(1, 1), [0, 255, 0, 255]);
  assert.deepEqual(px(1, W + 1), [0, 0, 255, 255]);
});
test("GIF disposal 2 clears to transparent and play-once has no loop block", () => {
  const pal = [{ r: 9, g: 9, b: 9 }, { r: 0, g: 0, b: 0 }];
  const bytes = encodeGIF({ width: 2, height: 1, loop: -1, frames: [{ indices: Uint8Array.of(0, 0), palette: pal, delay: 10, disposal: 2 }, { indices: Uint8Array.of(1, 0), palette: pal, delay: 10, transparent: 1, disposal: 1 }] });
  const g = decodeGIF(bytes);
  assert.equal(g.loop, -1);
  assert.deepEqual([...g.frames[1].rgba], [0, 0, 0, 0, 9, 9, 9, 255]);
  assert.throws(() => decodeGIF(new Uint8Array(20)), /GIF/);
});
test("ICO header and directory", () => {
  const a = new Uint8Array([1, 2, 3]), b = new Uint8Array([4, 5, 6, 7, 8]);
  const ico = makeICO([{ size: 256, png: b }, { size: 16, png: a }]);
  assert.deepEqual([...ico.subarray(0, 6)], [0, 0, 1, 0, 2, 0]);
  // first entry: 16 px, planes 1, 32 bpp, 3 bytes at offset 38
  assert.deepEqual([...ico.subarray(6, 22)], [16, 16, 0, 0, 1, 0, 32, 0, 3, 0, 0, 0, 38, 0, 0, 0]);
  assert.equal(ico[22], 0); // 256 stored as 0
  assert.deepEqual(readICO(ico), [{ size: 16, bytes: 3, offset: 38 }, { size: 256, bytes: 5, offset: 41 }]);
  assert.deepEqual([...ico.subarray(38)], [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.throws(() => makeICO([{ size: 300, png: a }]));
});
