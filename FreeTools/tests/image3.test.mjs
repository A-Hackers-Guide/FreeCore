import test from "node:test";
import assert from "node:assert/strict";
import { adjustPixel, adjustPixels, contrastFactor, hueMatrix, simulateColor, simulatePixels, toLinear, toSRGB, fitAspect, constrainCrop, rotatedBounds, straightenScale,
  gridRects, LAYOUTS, collageRects, coverRect, placeBox, tilePositions, diffPixels, FILTERS } from "../lib/image3.js";

const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const nearArr = (a, b, eps = 0.01) => { assert.equal(a.length, b.length); a.forEach((x, i) => near(x, b[i], eps)); };

test("adjustments on sample pixels", () => {
  nearArr(adjustPixel(100, 150, 200, { brightness: 10 }), [125.5, 175.5, 225.5]);
  near(contrastFactor(50), 99067.5 / 33532.5, 1e-9);
  nearArr(adjustPixel(100, 150, 200, { contrast: 50 }), [45.2776, 192.9962, 255], 1e-3);
  nearArr(adjustPixel(255, 0, 0, { grayscale: 1 }), [54.213, 54.213, 54.213], 1e-3); // Rec.709 luma of red
  nearArr(adjustPixel(100, 100, 100, { sepia: 1 }), [135.1, 120.3, 93.7], 1e-3);
  assert.deepEqual(adjustPixel(10, 20, 30, { invert: true }), [245, 235, 225]);
  assert.deepEqual(adjustPixel(200, 200, 200, { vignette: 1 }, 0, 0), [0, 0, 0]); // full vignette darkens corners
  assert.deepEqual(adjustPixel(200, 200, 200, { vignette: 1 }, 0.5, 0.5), [200, 200, 200]); // centre untouched
  nearArr(adjustPixel(120, 120, 120, { saturation: 100 }), [120, 120, 120]); // grey has no saturation
  const m = hueMatrix(0); nearArr(m, [1, 0, 0, 0, 1, 0, 0, 0, 1], 1e-9);
  nearArr(adjustPixel(10, 20, 30, { hue: 360 }), [10, 20, 30], 1e-6);
  const buf = new Uint8ClampedArray([100, 150, 200, 255, 0, 0, 0, 255]);
  adjustPixels(buf, 2, 1, { brightness: 10 });
  assert.deepEqual([...buf], [126, 176, 226, 255, 26, 26, 26, 255]);
  assert.ok(Object.keys(FILTERS).length >= 10);
});

test("colour-blindness (Machado 2009) on primaries", () => {
  near(toLinear(255), 1, 1e-12); near(toLinear(0), 0); assert.equal(toSRGB(1), 255); assert.equal(toSRGB(toLinear(128)), 128);
  assert.deepEqual(simulateColor([255, 0, 0], "protanopia"), [109, 95, 0]);
  assert.deepEqual(simulateColor([255, 0, 0], "deuteranopia"), [163, 144, 0]);
  assert.deepEqual(simulateColor([0, 0, 255], "tritanopia"), [0, 107, 150]);
  assert.deepEqual(simulateColor([255, 0, 0], "achromatopsia"), [127, 127, 127]);
  assert.deepEqual(simulateColor([255, 255, 255], "protanopia"), [255, 255, 255]); // white stays white
  const px = new Uint8ClampedArray([255, 0, 0, 255]);
  simulatePixels(px, "protanopia");
  assert.ok(Math.abs(px[0] - 109) <= 1 && Math.abs(px[1] - 95) <= 1 && px[2] === 0 && px[3] === 255);
});

test("crop maths", () => {
  assert.deepEqual(fitAspect(1920, 1080, 1), { x: 420, y: 0, w: 1080, h: 1080 });
  assert.deepEqual(fitAspect(1000, 1000, 16 / 9), { x: 0, y: (1000 - 562.5) / 2, w: 1000, h: 562.5 });
  const c = constrainCrop({ x: 900, y: -50, w: 400, h: 300 }, 1000, 800, { aspect: 1 });
  assert.deepEqual(c, { x: 700, y: 0, w: 300, h: 300 });
  const big = constrainCrop({ x: 0, y: 0, w: 5000, h: 5000 }, 1000, 800, { aspect: 16 / 9 });
  near(big.w / big.h, 16 / 9, 1e-9); assert.ok(big.w <= 1000 && big.h <= 800);
  const tiny = constrainCrop({ x: 10, y: 10, w: 1, h: 1 }, 100, 100, { min: 8 });
  assert.equal(tiny.w, 8); assert.equal(tiny.h, 8);
  const rb = rotatedBounds(100, 50, 90); near(rb.w, 50, 1e-9); near(rb.h, 100, 1e-9);
  near(rotatedBounds(100, 100, 45).w, 141.421, 1e-3);
  near(straightenScale(100, 100, 0), 1, 1e-12);
  near(straightenScale(100, 100, 45), Math.SQRT2, 1e-9);
});

test("grid rects tile the image exactly", () => {
  for (const [W, H, r, c] of [[1080, 1080, 3, 3], [1001, 777, 2, 5], [4000, 1000, 1, 4]]) {
    const g = gridRects(W, H, r, c);
    assert.equal(g.length, r * c);
    assert.equal(g.reduce((s, t) => s + t.w * t.h, 0), W * H);
    assert.equal(g.filter((t) => t.row === 0).reduce((s, t) => s + t.w, 0), W);
    assert.equal(g.filter((t) => t.col === 0).reduce((s, t) => s + t.h, 0), H);
  }
});

test("collage layouts cover the canvas", () => {
  for (const [n, list] of Object.entries(LAYOUTS)) for (const lay of list) {
    assert.equal(lay.cells.length, +n, lay.id);
    const area = lay.cells.reduce((s, [, , w, h]) => s + w * h, 0);
    near(area, 1, 1e-9);
    const rects = collageRects(lay, 1200, 900, 0);
    assert.equal(rects.reduce((s, r) => s + r.w * r.h, 0), 1200 * 900, lay.id);
    for (const r of rects) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 1200 && r.y + r.h <= 900);
  }
  const g = collageRects(LAYOUTS[2][0], 1000, 500, 10);
  assert.deepEqual(g, [{ x: 10, y: 10, w: 485, h: 480 }, { x: 505, y: 10, w: 485, h: 480 }]);
  const cr = coverRect(2000, 1000, 500, 500); assert.deepEqual(cr, { x: 500, y: 0, w: 1000, h: 1000 });
  assert.equal(coverRect(2000, 1000, 500, 500, -1).x, 0);
  assert.equal(coverRect(2000, 1000, 500, 500, 1).x, 1000);
});

test("watermark placement", () => {
  assert.deepEqual(placeBox(1000, 800, 200, 100, "br", 20), { x: 780, y: 680 });
  assert.deepEqual(placeBox(1000, 800, 200, 100, "tl", 20), { x: 20, y: 20 });
  assert.deepEqual(placeBox(1000, 800, 200, 100, "c", 20), { x: 400, y: 350 });
  assert.deepEqual(placeBox(1000, 800, 200, 100, "tc", 0), { x: 400, y: 0 });
  const t = tilePositions(1000, 800, 200, 100, 100);
  assert.ok(t.length > 10);
  assert.ok(t.some((p) => p.x <= 0 && p.y <= 0));
});

test("image diff counting", () => {
  const a = new Uint8ClampedArray([0, 0, 0, 255, 10, 10, 10, 255, 200, 0, 0, 255, 5, 5, 5, 255]);
  const b = new Uint8ClampedArray([0, 0, 0, 255, 20, 10, 10, 255, 0, 0, 0, 255, 5, 5, 5, 0]);
  const out = new Uint8ClampedArray(16);
  const d = diffPixels(a, b, 16, out);
  assert.equal(d.count, 2); assert.equal(d.total, 4); assert.equal(d.percent, 50);
  assert.deepEqual([...out.slice(8, 12)], [255, 0, 64, 255]);
  assert.equal(diffPixels(a, b, 5).count, 3);
});
