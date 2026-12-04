// Document scanner maths. Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { toGray, otsu, boxBlurGray, findDocumentQuad, adaptiveThreshold, enhance, sortCorners, polyArea } from "../scanmath.js";

// Deterministic noise
function rng(seed = 1) { return () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296); }

function inQuad(q, x, y) {
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4];
    const z = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    if (z === 0) continue;
    if (s && Math.sign(z) !== s) return false;
    s = Math.sign(z);
  }
  return true;
}
// Dark noisy background with a bright (supersampled) quad.
function synth(w, h, quad, { bg = 40, fg = 215, noise = 18, seed = 7 } = {}) {
  const r = rng(seed), data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let cov = 0;
    for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) cov += inQuad(quad, x + 0.25 + sx * 0.5, y + 0.25 + sy * 0.5) ? 0.25 : 0;
    const v = bg + (fg - bg) * cov + (r() - 0.5) * noise;
    const i = (y * w + x) * 4;
    data[i] = v; data[i + 1] = v * 0.97; data[i + 2] = v * 0.92; data[i + 3] = 255;
  }
  return { data, width: w, height: h };
}
function rotRect(cx, cy, w, h, deg) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test("otsu splits bimodal data", () => {
  const r = rng(3), a = new Uint8ClampedArray(10000);
  for (let i = 0; i < a.length; i++) a[i] = i % 3 ? 45 + (r() - 0.5) * 20 : 195 + (r() - 0.5) * 20;
  const t = otsu(a);
  assert.ok(t >= 55 && t < 185, "threshold " + t);
  assert.ok(a.every((v, i) => (v > t) === (i % 3 === 0)), "separates the two groups");
  assert.equal(otsu(new Uint8ClampedArray([10, 10, 10, 250, 250, 250])) >= 10, true);
});

test("toGray and boxBlurGray", () => {
  const g = toGray({ data: new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255]), width: 3, height: 1 });
  assert.deepEqual([...g], [255, 0, 77]);
  const flat = new Uint8ClampedArray(100).fill(90);
  assert.ok(boxBlurGray(flat, 10, 10, 3).every((v) => v === 90));
  const step = new Uint8ClampedArray(100).map((_, i) => (i % 10 < 5 ? 0 : 200));
  const b = boxBlurGray(step, 10, 10, 1);
  assert.ok(b[4] > 0 && b[4] < 200 && b[0] === 0 && b[9] === 200);
});

test("sortCorners orders TL, TR, BR, BL", () => {
  assert.deepEqual(sortCorners([[10, 90], [90, 90], [10, 10], [90, 10]]), [[10, 10], [90, 10], [90, 90], [10, 90]]);
  const q = sortCorners([[50, 0], [100, 50], [50, 100], [0, 50]]); // diamond
  assert.equal(polyArea(q), 5000);
  const z = (q[1][0] - q[0][0]) * (q[2][1] - q[1][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[1][0]);
  assert.ok(z > 0, "clockwise on screen");
});

test("finds a rotated bright page on a dark background", () => {
  for (const [w, h, deg] of [[320, 240, 17], [300, 400, -8], [360, 270, 0]]) {
    const truth = rotRect(w * 0.5, h * 0.52, w * 0.55, h * 0.6, deg);
    const res = findDocumentQuad(synth(w, h, truth));
    assert.ok(res.found, `found (${w}x${h} ${deg}°)`);
    assert.ok(res.confidence > 0.5, "confidence " + res.confidence);
    const want = sortCorners(truth);
    res.quad.forEach((p, i) => assert.ok(dist(p, want[i]) < 3.5, `corner ${i} ${p} vs ${want[i]} (${deg}°)`));
  }
});

test("finds a perspective-distorted page in a big (downscaled) image", () => {
  const truth = [[300, 180], [1180, 260], [1100, 900], [220, 820]];
  const res = findDocumentQuad(synth(1400, 1050, truth, { seed: 11 }));
  assert.ok(res.found);
  res.quad.forEach((p, i) => assert.ok(dist(p, truth[i]) < 8, `corner ${i} ${p} vs ${truth[i]}`));
});

test("falls back to an inset frame when there is no page", () => {
  const r = rng(5), w = 200, h = 150, data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) { data[i] = data[i + 1] = data[i + 2] = 120 + (r() - 0.5) * 30; data[i + 3] = 255; }
  const res = findDocumentQuad({ data, width: w, height: h });
  assert.equal(res.found, false);
  assert.equal(res.confidence, 0);
  assert.equal(res.quad.length, 4);
  assert.ok(res.quad[0][0] > 0 && res.quad[2][0] < w);
});

test("adaptiveThreshold reads text under uneven light", () => {
  const w = 240, h = 120, g = new Uint8ClampedArray(w * h), ink = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const light = 70 + (160 * x) / w + 20 * Math.sin(y / 30);   // dim left, bright right
    // text-like strokes: short vertical bars and horizontal lines
    const stroke = (y % 20 >= 6 && y % 20 < 14 && x % 9 < 2) || (y % 20 === 15 && x % 40 < 30);
    ink[y * w + x] = stroke ? 1 : 0;
    g[y * w + x] = stroke ? light * 0.45 : light;
  }
  const out = adaptiveThreshold(g, w, h, 8, 8);
  let ok = 0, inkOk = 0, inkN = 0;
  for (let i = 0; i < out.length; i++) {
    if ((out[i] === 0) === !!ink[i]) ok++;
    if (ink[i]) { inkN++; if (out[i] === 0) inkOk++; }
  }
  assert.ok(ok / out.length > 0.97, "accuracy " + ok / out.length);
  assert.ok(inkOk / inkN > 0.9, "ink recall " + inkOk / inkN);
  // a single global threshold can't do this
  const t = otsu(g);
  let gOk = 0;
  for (let i = 0; i < g.length; i++) if ((g[i] <= t) === !!ink[i]) gOk++;
  assert.ok(gOk / g.length < ok / out.length);
});

test("enhance modes keep size and produce sane output", () => {
  const img = synth(120, 90, rotRect(60, 45, 70, 50, 5), { bg: 90, fg: 170 });
  for (const m of ["color", "gray", "bw", "magic", "none"]) {
    const o = enhance(img, m);
    assert.equal(o.width, 120); assert.equal(o.height, 90); assert.equal(o.data.length, img.data.length);
    assert.equal(o.data[3], 255);
  }
  const bw = enhance(img, "bw");
  assert.ok(bw.data.every((v, i) => i % 4 === 3 || v === 0 || v === 255));
  const col = enhance(img, "color"), g = toGray(col);
  assert.ok(Math.max(...g) >= 240 && Math.min(...g) <= 15, "levels stretched");
});
