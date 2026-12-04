// Edit-recipe math, pixel pipeline and GIF encoder. Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultRecipe, normalizeRecipe, isIdentity, pickCopyable, pasteInto, effectiveAdjust, coverScale, fitAspect, clampCrop, croppedSize, resizeTo, monotoneCurve, curveLUT, autoEnhance, FILTERS, recipeSummary, rotatedSize } from "../recipe.js";
import { toneLUT, processPixels, colorPass, boxBlur, fixRedEye, histogram, pixelate, rgbToHsl, hslToRgb } from "../pixels.js";
import { encodeGIF } from "../gif.js";

const img = (w, h, fill) => { const data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { const c = fill(i % w, (i / w) | 0); data.set([c[0], c[1], c[2], 255], i * 4); } return { width: w, height: h, data }; };

test("normalizes recipes and detects untouched ones", () => {
  assert.ok(isIdentity(defaultRecipe()));
  assert.ok(isIdentity(null));
  assert.ok(isIdentity({ crop: { x: 0, y: 0, w: 1, h: 1 }, adj: { exposure: 0 } }));
  const n = normalizeRecipe({ rotate: -90, straighten: 99, adj: { exposure: 250, bogus: 5, contrast: 12.4 }, filter: { id: "vivid" }, crop: { x: 0.9, y: 0, w: 0.5, h: 2 } });
  assert.equal(n.rotate, 270);
  assert.equal(n.straighten, 45);
  assert.deepEqual(n.adj, { exposure: 100, contrast: 12 });
  assert.deepEqual(n.filter, { id: "vivid", amount: 100 });
  assert.deepEqual(n.crop, { x: 0.5, y: 0, w: 0.5, h: 1 });
  assert.equal(normalizeRecipe({ filter: { id: "nope" } }).filter, null);
  assert.equal(normalizeRecipe({ curves: { rgb: [[0, 0], [1, 1]] } }).curves, null);
  assert.ok(!isIdentity({ overlays: [{ type: "text", text: "hi" }] }));
});

test("copy / paste edits carries the look, not the crop or markup", () => {
  const src = normalizeRecipe({ crop: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 }, adj: { exposure: 30 }, filter: { id: "warm", amount: 50 }, hsl: { blue: { s: -40 } }, overlays: [{ type: "text", text: "x" }] });
  const c = pickCopyable(src);
  assert.deepEqual(Object.keys(c).sort(), ["adj", "curves", "filter", "fx", "hsl", "lens", "levels", "lut", "optics", "split"]);
  const target = normalizeRecipe({ rotate: 90, crop: { x: 0.2, y: 0.2, w: 0.3, h: 0.3 }, adj: { contrast: 50 } });
  const out = pasteInto(target, c);
  assert.equal(out.rotate, 90);
  assert.deepEqual(out.crop, target.crop);
  assert.deepEqual(out.adj, { exposure: 30 });
  assert.deepEqual(out.filter, { id: "warm", amount: 50 });
  assert.deepEqual(out.hsl, { blue: { h: 0, s: -40, l: 0 } });
  assert.equal(out.overlays.length, 0);
  assert.deepEqual(recipeSummary(src), ["Cropped", "Warm filter", "Exposure", "Colour mix", "1 markup"]);
});

test("filters scale with their amount and stack on sliders", () => {
  assert.ok(FILTERS.length >= 20);
  assert.equal(new Set(FILTERS.map((f) => f.id)).size, FILTERS.length);
  const e = effectiveAdjust({ adj: { contrast: 10 }, filter: { id: "vivid", amount: 50 } });
  assert.equal(e.contrast, 10 + 18 * 0.5);
  assert.equal(e.saturation, 12.5);
  assert.deepEqual(effectiveAdjust({ adj: { exposure: 5 } }), { exposure: 5 });
});

test("geometry: cover scale, aspect fitting, sizes", () => {
  assert.equal(coverScale(400, 300, 0), 1);
  const s = coverScale(400, 300, 10);
  // rotated rectangle scaled by s must contain the original corners
  const a = 10 * Math.PI / 180;
  for (const [x, y] of [[200, 150], [-200, 150]]) {
    const rx = (x * Math.cos(a) + y * Math.sin(a)) / s, ry = (-x * Math.sin(a) + y * Math.cos(a)) / s;
    assert.ok(Math.abs(rx) <= 200 + 1e-9 && Math.abs(ry) <= 150 + 1e-9);
  }
  const sq = fitAspect(null, 1, 400, 300);
  assert.ok(Math.abs(sq.w * 400 - sq.h * 300) < 0.01);
  assert.equal(sq.h, 1);
  assert.ok(Math.abs(sq.x - (1 - sq.w) / 2) < 1e-4);
  const tall = fitAspect({ x: 0, y: 0, w: 1, h: 1 }, 9 / 16, 1600, 900);
  assert.ok(Math.abs((tall.w * 1600) / (tall.h * 900) - 9 / 16) < 0.001);
  assert.deepEqual(clampCrop({ x: -1, y: 0.95, w: 0.5, h: 0.5 }), { x: 0, y: 0.5, w: 0.5, h: 0.5 });
  assert.deepEqual(rotatedSize(4000, 3000, 90), { w: 3000, h: 4000 });
  assert.deepEqual(croppedSize(4000, 3000, { rotate: 90, crop: { x: 0, y: 0, w: 0.5, h: 0.25 } }), { w: 1500, h: 1000 });
  assert.deepEqual(resizeTo(4000, 3000, { mode: "long", long: 2048 }), { w: 2048, h: 1536 });
  assert.deepEqual(resizeTo(1000, 500, { mode: "long", long: 2048 }), { w: 1000, h: 500 });
  assert.deepEqual(resizeTo(4000, 3000, { mode: "exact", w: 800 }), { w: 800, h: 600 });
  assert.deepEqual(resizeTo(4000, 3000, { mode: "percent", percent: 25 }), { w: 1000, h: 750 });
  assert.deepEqual(resizeTo(4000, 3000, { mode: "original" }), { w: 4000, h: 3000 });
});

test("curves are monotone and pass through their points", () => {
  const pts = [[0, 0], [0.25, 0.15], [0.5, 0.5], [0.75, 0.9], [1, 1]];
  const f = monotoneCurve(pts);
  for (const [x, y] of pts) assert.ok(Math.abs(f(x) - y) < 1e-9);
  let prev = -1;
  for (let i = 0; i <= 100; i++) { const v = f(i / 100); assert.ok(v >= prev - 1e-9); prev = v; }
  const lut = curveLUT([[0, 0], [1, 1]]);
  for (let i = 0; i < 256; i++) assert.equal(lut[i], i);
  const inv = curveLUT([[0, 1], [1, 0]]);
  assert.equal(inv[0], 255); assert.equal(inv[255], 0);
});

test("tone LUT: identity at zero, exposure brightens, contrast spreads", () => {
  const id = toneLUT({});
  for (let i = 0; i < 256; i++) assert.equal(id[i], i);
  const up = toneLUT({ exposure: 50 });
  assert.ok(up[128] > 150);
  assert.equal(up[0], 0);
  const c = toneLUT({ contrast: 60 });
  assert.ok(c[60] < 60 && c[200] > 200);
  assert.ok(Math.abs(c[128] - 128) <= 2);
  const lo = toneLUT({ contrast: -60 });
  assert.ok(lo[0] > 0 && lo[255] < 255);
  const fade = toneLUT({ fade: 100 });
  assert.ok(fade[0] > 30);
  // every LUT stays monotone
  for (const adj of [{ exposure: 100 }, { exposure: -100 }, { brightness: 100 }, { whites: 100 }, { blacks: -100 }, { contrast: 100 }, { blacks: 100, whites: -100 }]) {
    const l = toneLUT(adj);
    for (let i = 1; i < 256; i++) assert.ok(l[i] >= l[i - 1], JSON.stringify(adj) + " at " + i);
  }
});

test("pixel pipeline: identity, saturation, B&W filter, warmth", () => {
  const src = () => img(8, 8, (x, y) => [x * 30, y * 30, 100]);
  const a = src();
  processPixels(a, normalizeRecipe({}));
  assert.deepEqual([...a.data], [...src().data]);
  const g = src();
  colorPass(g, normalizeRecipe({ adj: { saturation: -100 } }));
  for (let i = 0; i < g.data.length; i += 4) assert.ok(Math.abs(g.data[i] - g.data[i + 1]) <= 1 && Math.abs(g.data[i + 1] - g.data[i + 2]) <= 1);
  const bw = src();
  colorPass(bw, normalizeRecipe({ filter: { id: "bw" } }));
  for (let i = 0; i < bw.data.length; i += 4) assert.ok(Math.abs(bw.data[i] - bw.data[i + 2]) <= 1);
  const warm = img(1, 1, () => [128, 128, 128]);
  colorPass(warm, normalizeRecipe({ adj: { temperature: 80 } }));
  assert.ok(warm.data[0] > warm.data[2]);
  const hsl = img(1, 1, () => [40, 80, 220]); // blue
  colorPass(hsl, normalizeRecipe({ hsl: { blue: { s: -100 } } }));
  assert.ok(Math.abs(hsl.data[0] - hsl.data[2]) < 20);
  const [h, s, l] = rgbToHsl(1, 0.5, 0);
  assert.ok(Math.abs(h - 30) < 1e-9 && s === 1 && l === 0.5);
  assert.deepEqual(hslToRgb(30, 1, 0.5).map((v) => Math.round(v * 100) / 100), [1, 0.5, 0]);
});

test("vignette darkens corners, grain is deterministic", () => {
  const a = img(40, 40, () => [128, 128, 128]);
  processPixels(a, normalizeRecipe({ adj: { vignette: 80 } }));
  const at = (im, x, y) => im.data[(y * im.width + x) * 4];
  assert.ok(at(a, 0, 0) < 80 && at(a, 20, 20) > 120);
  const g1 = img(20, 20, () => [128, 128, 128]), g2 = img(20, 20, () => [128, 128, 128]);
  processPixels(g1, normalizeRecipe({ adj: { grain: 60 } }));
  processPixels(g2, normalizeRecipe({ adj: { grain: 60 } }));
  assert.deepEqual([...g1.data], [...g2.data]);
  assert.ok(new Set(g1.data).size > 3);
});

test("blur averages, red-eye removes red, pixelate makes blocks", () => {
  const a = img(9, 1, (x) => (x === 4 ? [255, 255, 255] : [0, 0, 0]));
  const out = boxBlur(a.data, 9, 1, 1);
  assert.equal(out[4 * 4], 85); assert.equal(out[3 * 4], 85); assert.equal(out[0], 0);
  const eye = img(10, 10, () => [220, 30, 40]);
  const n = fixRedEye(eye, 5, 5, 3);
  assert.ok(n > 10);
  assert.ok(eye.data[(5 * 10 + 5) * 4] < 60);
  assert.equal(eye.data[0], 220); // outside the circle untouched
  const p = img(4, 4, (x, y) => [x * 60, y * 60, 0]);
  pixelate(p, 2);
  assert.equal(p.data[0], p.data[4]);
  assert.equal(p.data[0], p.data[16]);
});

test("auto-enhance stretches a flat, dark, blue image", () => {
  const im = img(32, 32, (x, y) => [40 + x, 50 + y, 90 + x]);
  const adj = autoEnhance(histogram(im.data));
  assert.ok(adj.exposure > 0, "brighter");
  assert.ok(adj.blacks < 0, "deeper blacks");
  assert.ok(adj.whites > 0, "brighter whites");
  assert.ok(adj.temperature > 0, "warms a blue cast");
  const ok = img(32, 32, (x, y) => [x * 8, y * 8, ((x + y) * 4) | 0]);
  const adj2 = autoEnhance(histogram(ok.data));
  assert.ok((adj2.blacks || 0) > -15 && Math.abs(adj2.exposure || 0) < 25, "a well-exposed image barely changes");
});

test("GIF encoder writes a valid, decodable animation", () => {
  const f1 = img(5, 3, (x, y) => (x < 2 ? [255, 0, 0] : y === 1 ? [0, 255, 0] : [0, 0, 255]));
  const f2 = img(5, 3, (x) => (x % 2 ? [255, 255, 255] : [0, 0, 0]));
  const gif = encodeGIF([f1, f2], { delay: 200, dither: false });
  const s = String.fromCharCode(...gif.subarray(0, 6));
  assert.equal(s, "GIF89a");
  assert.equal(gif[6] | (gif[7] << 8), 5);
  assert.equal(gif[gif.length - 1], 0x3b);
  const frames = decodeGIF(gif);
  assert.equal(frames.length, 2);
  const px = (fr, x, y) => fr.pal[fr.idx[y * 5 + x]];
  assert.deepEqual(px(frames[0], 0, 0).map((v) => v > 128), [true, false, false]);
  assert.deepEqual(px(frames[0], 3, 1).map((v) => v > 128), [false, true, false]);
  assert.deepEqual(px(frames[0], 4, 2).map((v) => v > 128), [false, false, true]);
  assert.deepEqual(px(frames[1], 1, 0).map((v) => v > 128), [true, true, true]);
  assert.deepEqual(px(frames[1], 2, 2).map((v) => v > 128), [false, false, false]);
  assert.equal(frames[0].delay, 20);
  // a big noisy frame exercises code-size growth and dictionary resets
  const noise = img(64, 64, (x, y) => [(x * 37 + y * 11) & 255, (x * 7 ^ y * 13) & 255, (x * y) & 255]);
  const big = decodeGIF(encodeGIF([noise], { dither: false }));
  assert.equal(big[0].idx.length, 64 * 64);
});

// Minimal GIF decoder for the test (global palette, full frames).
function decodeGIF(b) {
  let p = 6;
  const w = b[p] | (b[p + 1] << 8); p += 4;
  const flags = b[p]; p += 3;
  const gsize = 2 << (flags & 7);
  const pal = [];
  for (let i = 0; i < gsize; i++) pal.push([b[p + i * 3], b[p + i * 3 + 1], b[p + i * 3 + 2]]);
  p += gsize * 3;
  const frames = [];
  let delay = 0;
  while (p < b.length) {
    const t = b[p++];
    if (t === 0x3b) break;
    if (t === 0x21) {
      const label = b[p++];
      if (label === 0xf9) delay = b[p + 2] | (b[p + 3] << 8);
      while (b[p]) p += b[p] + 1;
      p++;
      continue;
    }
    if (t === 0x2c) {
      const fw = b[p + 4] | (b[p + 5] << 8), fh = b[p + 6] | (b[p + 7] << 8);
      p += 9;
      const min = b[p++];
      const data = [];
      while (b[p]) { for (let i = 1; i <= b[p]; i++) data.push(b[p + i]); p += b[p] + 1; }
      p++;
      frames.push({ idx: lzwDecode(data, min, fw * fh), pal, delay, w: fw || w });
    }
  }
  return frames;
}
function lzwDecode(data, min, n) {
  const clear = 1 << min, eoi = clear + 1;
  let size = min + 1, dict = [], next = 0, prev = null;
  const reset = () => { dict = []; for (let i = 0; i < clear; i++) dict[i] = [i]; dict[clear] = []; dict[eoi] = null; next = eoi + 1; size = min + 1; prev = null; };
  reset();
  const out = [];
  let bit = 0;
  const read = () => { let v = 0; for (let i = 0; i < size; i++) { const byte = data[(bit + i) >> 3]; v |= ((byte >> ((bit + i) & 7)) & 1) << i; } bit += size; return v; };
  while (out.length < n && bit + size <= data.length * 8) {
    const code = read();
    if (code === clear) { reset(); continue; }
    if (code === eoi) break;
    let entry;
    if (code < next && dict[code]) entry = dict[code];
    else if (code === next && prev) entry = prev.concat(prev[0]);
    else throw new Error("bad code " + code);
    out.push(...entry);
    if (prev && next < 4096) { dict[next++] = prev.concat(entry[0]); if (next === (1 << size) && size < 12) size++; }
    prev = entry;
  }
  return out;
}
