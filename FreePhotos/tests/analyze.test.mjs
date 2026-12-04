// On-device photo analysis: perceptual hashes, duplicates, blur, colours, documents, horizon.
import { test } from "node:test";
import assert from "node:assert/strict";
import { similarColours, dHash, hamming, groupSimilar, bestOf, sharpness, isBlurry, colourName, colourStats, colourScore, docKind, estimateHorizon, analyzeImage, ANALYSIS_VERSION } from "../analyze.js";

const img = (w, h, f) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = f(x, y); const i = (y * w + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; } return { data: d, width: w, height: h }; };
const scene = (w, h) => img(w, h, (x, y) => { const X = (x / w) * 256, Y = (y / h) * 192; const v = Math.round(128 + 90 * Math.sin(X / 9) * Math.cos(Y / 13)); return [v, (v * 0.8) | 0, 255 - v]; });
function blur(src, r = 3) {
  const { width: w, height: h, data } = src; const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) { let s = 0, n = 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const xx = Math.min(w - 1, Math.max(0, x + dx)), yy = Math.min(h - 1, Math.max(0, y + dy)); s += data[(yy * w + xx) * 4 + c]; n++; } out[(y * w + x) * 4 + c] = s / n; }
  return { data: out, width: w, height: h };
}

test("dHash is 16 hex chars, stable under resizing, different for different images", () => {
  const a = dHash(scene(256, 192)), b = dHash(scene(128, 96));
  assert.match(a, /^[0-9a-f]{16}$/);
  assert.ok(hamming(a, b) <= 6, `resize distance ${hamming(a, b)}`);
  const c = dHash(img(256, 192, (x, y) => [(y * 255 / 192) | 0, 40, (x * 255 / 256) | 0]));
  assert.ok(hamming(a, c) > 12);
});

test("hamming counts differing bits", () => {
  assert.equal(hamming("0000000000000000", "0000000000000000"), 0);
  assert.equal(hamming("0000000000000000", "000000000000000f"), 4);
  assert.equal(hamming("ffffffffffffffff", "0000000000000000"), 64);
});

test("groupSimilar groups near-duplicates transitively and drops singletons", () => {
  const e = [{ id: 1, hash: "0000000000000000" }, { id: 2, hash: "0000000000000003" }, { id: 3, hash: "000000000000000f" }, { id: 4, hash: "ffffffffffffffff" }, { id: 5, hash: "bad" }];
  const g = groupSimilar(e, 2);
  assert.equal(g.length, 1);
  assert.deepEqual(g[0].map((x) => x.id).sort(), [1, 2, 3]);
});

test("bestOf prefers favourites, then rating, then sharpness and size", () => {
  const a = { id: "a", w: 4000, h: 3000, an: { s: 40 } }, b = { id: "b", w: 1000, h: 800, fav: true, an: { s: 10 } }, c = { id: "c", w: 4000, h: 3000, an: { s: 80 } };
  assert.equal(bestOf([a, b, c]).id, "b");
  assert.equal(bestOf([a, c]).id, "c");
  assert.equal(bestOf([{ ...a, rating: 4 }, c]).id, "a");
});

test("sharpness: a blurred copy scores lower and counts as blurry", () => {
  const sharp = img(160, 120, (x, y) => (((x / 20) | 0) + ((y / 20) | 0)) & 1 ? [200, 190, 180] : [60, 70, 80]);
  const soft = blur(blur(sharp, 6), 6);
  const s1 = sharpness(sharp), s2 = sharpness(soft);
  assert.ok(s1.sharp > s2.sharp * 2, `${s1.sharp} vs ${s2.sharp}`);
  assert.ok(!isBlurry({ s: s1.sharp, d: s1.detail }));
  assert.ok(isBlurry({ s: s2.sharp, d: Math.max(0.01, s2.detail) }));
  assert.ok(!isBlurry(null));
});

test("colourName and colourStats", () => {
  assert.equal(colourName(220, 30, 30), "red");
  assert.equal(colourName(30, 60, 220), "blue");
  assert.equal(colourName(40, 180, 60), "green");
  assert.equal(colourName(250, 250, 250), "white");
  assert.equal(colourName(5, 5, 5), "black");
  assert.equal(colourName(128, 128, 128), "grey");
  const st = colourStats(img(50, 50, (x) => (x < 40 ? [30, 60, 220] : [250, 250, 250])));
  assert.equal(st.top[0][0], "blue");
  assert.ok(colourScore({ c: st.top }, "blue") > 0.6);
  assert.equal(colourScore(null, "blue"), 0);
});

test("docKind spots paper-like photos, receipts by their long shape", () => {
  assert.equal(docKind({ white: 0.7, sat: 0.05, detail: 0.05, w: 800, h: 2400 }), "receipt");
  assert.equal(docKind({ white: 0.7, sat: 0.05, detail: 0.05, w: 1200, h: 1600 }), "document");
  assert.equal(docKind({ white: 0.1, sat: 0.5, detail: 0.05, w: 1200, h: 1600 }), "");
});

test("estimateHorizon finds a tilted horizon and returns the correction", () => {
  const deg = 5, t = Math.tan((deg * Math.PI) / 180);
  // anti-aliased edge, like a real camera image
  const edge = (tt) => img(200, 150, (x, y) => { const a = Math.max(0, Math.min(1, y - (75 + (x - 100) * tt) + 0.5)); return [190 - 150 * a, 210 - 150 * a, 240 - 200 * a]; });
  const tilted = edge(t);
  const r = estimateHorizon(tilted);
  assert.ok(Math.abs(r.angle + deg) <= 1, `angle ${r.angle}`);
  assert.ok(r.confidence > 0.3);
  const level = estimateHorizon(edge(0));
  assert.ok(Math.abs(level.angle) <= 0.5);
  const other = estimateHorizon(edge(Math.tan((-8 * Math.PI) / 180)));
  assert.ok(Math.abs(other.angle - 8) <= 1, `angle ${other.angle}`);
});

test("analyzeImage returns the compact record stored on items", () => {
  const an = analyzeImage(scene(120, 90), { w: 4000, h: 3000 });
  assert.equal(an.v, ANALYSIS_VERSION);
  assert.match(an.h, /^[0-9a-f]{16}$/);
  for (const k of ["s", "d", "l"]) assert.equal(typeof an[k], "number");
  assert.ok(Array.isArray(an.c));
  assert.equal(typeof an.k, "string");
});

test("similarColours keeps same-layout photos of different colours apart", () => {
  const blue = { l: 0.5, c: [["blue", 0.7], ["white", 0.2]] }, red = { l: 0.5, c: [["red", 0.7], ["orange", 0.2]] }, blue2 = { l: 0.55, c: [["blue", 0.6], ["teal", 0.3]] };
  assert.ok(similarColours(blue, blue2));
  assert.ok(!similarColours(blue, red));
  assert.ok(!similarColours(blue, { ...blue2, l: 0.9 }));
  assert.ok(similarColours(null, blue));
  const g = groupSimilar([{ hash: "0000000000000000", an: blue }, { hash: "0000000000000001", an: red }, { hash: "0000000000000003", an: blue2 }], 4, (a, b) => similarColours(a.an, b.an));
  assert.equal(g.length, 1); assert.equal(g[0].length, 2);
});
