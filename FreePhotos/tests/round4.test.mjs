// Round 4: darkroom effects (fx.js), liquify, retouch masks, HDR / focus / long-exposure merging,
// culling filters + EXIF search tokens, smart crop for social sizes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeFx, fxColorPass, denoisePass, fxFinishPass, wbFromSample, mixGrey, toneWeights, vignetteDist, vignetteInner, leakBlobs, samplePatch } from "../fx.js";
import { normalizeLiquify, liquifyField, sampleField, liquifyMapper, fieldMax } from "../liquify.js";
import { normalizeRecipe, isIdentity, pickCopyable, hasPixelOps, hasGeometry, LOCAL_ADJ, recipeSummary } from "../recipe.js";
import { processPixels, localPass, smoothSkin, whitenTeeth } from "../pixels.js";
import { fusionWeights, fuseExposures, focusStack, stackFrames, alignOffset, shiftImage, greyOf, laplacianPyramid, collapse, levelsFor, meanBrightness } from "../mergemath.js";
import { parseSearchTokens, matchFilter, cullFilter, nextUndecided, compareCells, cullStats, swipeAction, nextLabel, parseRange, dayBounds, LABELS } from "../cullmath.js";
import { saliencyMap, bestCrop, SOCIAL_SIZES, inkFor, keptFraction } from "../socialmath.js";

const img = (w, h, f) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = f(x, y); const i = (y * w + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; } return { data: d, width: w, height: h }; };
const px = (im, x, y) => { const i = (y * im.width + x) * 4; return [im.data[i], im.data[i + 1], im.data[i + 2]]; };

/* ------------------------------------------------------------------ fx */

test("normalizeFx: drops defaults, clamps, keeps a B&W mixer even at zero", () => {
  assert.equal(normalizeFx(null), null);
  assert.equal(normalizeFx({ denoise: 0, sharpRadius: 10, vigFeather: 50 }), null);
  const f = normalizeFx({ denoise: 500, mixer: {}, grade: { sh: { h: 400, s: 30 } }, duotone: { dark: "#000000", light: "#FFFFFF" }, leak: { amount: 40, seed: 3 }, bogus: 1 });
  assert.equal(f.denoise, 100);
  assert.deepEqual(Object.values(f.mixer), [0, 0, 0, 0, 0, 0]);
  assert.equal(f.grade.sh.h, 40);
  assert.equal(f.duotone.light, "#ffffff"); assert.equal(f.duotone.amount, 100);
  assert.equal(f.bogus, undefined);
  assert.equal(normalizeFx({ duotone: { dark: "red", light: "#fff" } }), null);
});

test("recipe carries fx and liquify: identity, copy, summary, pixel / geometry flags", () => {
  const r = normalizeRecipe({ fx: { halation: 30 }, liquify: [{ m: "push", r: 0.1, s: 0.5, pts: [[0.5, 0.5], [0.6, 0.5]] }] });
  assert.ok(!isIdentity(r));
  assert.ok(hasPixelOps(r)); assert.ok(hasGeometry(r));
  assert.equal(pickCopyable(r).fx.halation, 30);
  assert.ok(recipeSummary(r).includes("Effects") && recipeSummary(r).includes("Liquify"));
  assert.ok(isIdentity(normalizeRecipe({ fx: { sharpRadius: 10 }, liquify: [{ m: "nope", pts: [[0, 0]] }] })));
  assert.ok(LOCAL_ADJ.includes("smooth") && LOCAL_ADJ.includes("whiten"));
  const L = normalizeRecipe({ local: [{ kind: "brush", strokes: [], adj: { smooth: -40, whiten: 60 } }] }).local[0];
  assert.equal(L.adj.smooth, undefined); assert.equal(L.adj.whiten, 60);
});

test("B&W mixer: output is grey; boosting reds brightens a red patch", () => {
  const a = fxColorPass(img(2, 1, () => [200, 40, 40]), { mixer: { red: 0 } });
  const b = fxColorPass(img(2, 1, () => [200, 40, 40]), { mixer: { red: 80 } });
  const [r, g, bl] = px(a, 0, 0);
  assert.equal(r, g); assert.equal(g, bl);
  assert.ok(px(b, 0, 0)[0] > r + 15);
  assert.ok(mixGrey(0.5, 0.5, 0.5, { blue: 100 }) === 0.5); // greys ignore the mixer
});

test("grading wheels tint shadows and highlights separately; duotone maps dark → light colours", () => {
  const tw = toneWeights(0.05); assert.ok(tw[0] > 0.9);
  const th = toneWeights(0.95); assert.ok(th[2] > 0.9);
  const im = img(2, 1, (x) => (x ? [230, 230, 230] : [25, 25, 25]));
  fxColorPass(im, { grade: { sh: { h: 220, s: 100, l: 0 }, mid: { h: 0, s: 0, l: 0 }, hi: { h: 40, s: 100, l: 0 }, bal: 0 } });
  const [sr, , sb] = px(im, 0, 0), [hr, , hb] = px(im, 1, 0);
  assert.ok(sb > sr, "shadows go blue"); assert.ok(hr > hb, "highlights go warm");
  const d = fxColorPass(img(2, 1, (x) => (x ? [255, 255, 255] : [0, 0, 0])), { duotone: { dark: "#102030", light: "#f0e0d0", amount: 100 } });
  assert.deepEqual(px(d, 0, 0), [16, 32, 48]); assert.deepEqual(px(d, 1, 0), [240, 224, 208]);
});

test("colour replace moves only the chosen hue", () => {
  const im = img(2, 1, (x) => (x ? [40, 60, 220] : [220, 40, 40]));
  fxColorPass(im, { replace: { from: 0, range: 30, to: 120, sat: 0, light: 0 } });
  const [r, g] = px(im, 0, 0);
  assert.ok(g > r, "red became green");
  assert.deepEqual(px(im, 1, 0), [40, 60, 220]);
});

test("denoise smooths noise in flat areas but keeps a strong edge", () => {
  let s = 1; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const im = img(40, 20, (x) => { const base = x < 20 ? 60 : 200; const n = (rnd() - 0.5) * 40; return [base + n, base + n, base + n]; });
  const sd = (m, x0, x1) => { const v = []; for (let y = 2; y < 18; y++) for (let x = x0; x < x1; x++) v.push(px(m, x, y)[0]); const mu = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / v.length); };
  const before = sd(im, 3, 16);
  denoisePass(im, { denoise: 80, colorNoise: 50 }, 1);
  assert.ok(sd(im, 3, 16) < before * 0.75, "noise reduced");
  assert.ok(px(im, 30, 10)[0] - px(im, 8, 10)[0] > 100, "edge kept");
});

test("halation and light leaks only brighten; leaks are deterministic", () => {
  const im = img(30, 30, (x, y) => (Math.hypot(x - 15, y - 15) < 3 ? [255, 255, 255] : [40, 40, 40]));
  const before = px(im, 15, 20);
  fxFinishPass(im, { halation: 100 }, 1);
  const after = px(im, 15, 20);
  assert.ok(after[0] > before[0] && after[0] - before[0] > after[2] - before[2], "warm glow near the highlight");
  assert.deepEqual(leakBlobs(7, 30), leakBlobs(7, 30));
  const lk = img(10, 10, () => [50, 50, 50]); fxFinishPass(lk, { leak: { amount: 80, seed: 5, hue: 20 } }, 1);
  for (let i = 0; i < lk.data.length; i += 4) assert.ok(lk.data[i] >= 50);
});

test("vignette shape: round = circle distance, oval and rectangle reach 1 at the corner; feather moves the inner edge", () => {
  assert.ok(Math.abs(vignetteDist(100, 50, 100, 50, 0) - 1) < 1e-9);
  assert.ok(Math.abs(vignetteDist(100, 50, 100, 50, 50) - 1) < 1e-9);
  assert.ok(Math.abs(vignetteDist(100, 50, 100, 50, 100) - 1) < 1e-9);
  assert.ok(vignetteDist(0, 50, 100, 50, 50) > vignetteDist(0, 50, 100, 50, 0)); // on a wide frame the oval reaches the top edge sooner
  assert.ok(Math.abs(vignetteInner(50) - 0.35) < 1e-9);
  assert.ok(vignetteInner(0) > vignetteInner(100));
});

test("white-balance eyedropper neutralises a colour cast", () => {
  const { temperature, tint } = wbFromSample(150, 138, 125); // warm grey
  assert.ok(temperature < -20, "cools it down: " + temperature);
  const t = temperature / 100, i = tint / 100;
  const R = 150 * (1 + 0.16 * t + 0.05 * i), G = 138 * (1 - 0.12 * i), B = 125 * (1 - 0.16 * t + 0.05 * i);
  assert.ok(Math.max(R, G, B) - Math.min(R, G, B) < 3);
  assert.deepEqual(wbFromSample(128, 128, 128), { temperature: 0, tint: 0 });
  assert.deepEqual(samplePatch(img(3, 3, () => [10, 20, 30]), 1, 1), [10, 20, 30]);
});

test("processPixels runs the fx stages (CPU export path)", () => {
  const im = img(4, 4, () => [200, 100, 50]);
  processPixels(im, normalizeRecipe({ fx: { mixer: { red: 0 } } }));
  const [r, g, b] = px(im, 1, 1); assert.equal(r, g); assert.equal(g, b);
});

/* ------------------------------------------------------------- retouch */

test("skin smoothing evens out blemishes but keeps the overall tone; teeth whitening removes yellow", () => {
  const im = img(60, 60, (x, y) => ((x * 7 + y * 3) % 11 === 0 ? [150, 90, 70] : [210, 160, 140]));
  const avg = (m) => { let s = 0; for (let i = 0; i < m.data.length; i += 4) s += m.data[i]; return s / (m.data.length / 4); };
  const var0 = (m) => { const a = avg(m); let s = 0; for (let i = 0; i < m.data.length; i += 4) s += (m.data[i] - a) ** 2; return s; };
  const a0 = avg(im), v0 = var0(im);
  smoothSkin(im, 1);
  assert.ok(Math.abs(avg(im) - a0) < 4); assert.ok(var0(im) < v0 * 0.6);
  const t = img(2, 1, () => [220, 200, 120]); whitenTeeth(t, 1);
  const [r, g, b] = px(t, 0, 0); assert.ok(r + g - 2 * b < 2 * (220 + 200 - 240) * 0.5, "less yellow"); assert.ok(b > 120);
  const m = img(20, 20, () => [210, 160, 140]);
  localPass(m, normalizeRecipe({ local: [{ kind: "radial", cx: 0.5, cy: 0.5, rx: 0.2, ry: 0.2, feather: 0, adj: { whiten: 100 } }] }));
  assert.deepEqual(px(m, 0, 0), [210, 160, 140]); assert.notDeepEqual(px(m, 10, 10), [210, 160, 140]);
});

/* ------------------------------------------------------------- liquify */

test("liquify: push moves content along the stroke, restore undoes, bloat pulls samples toward the centre", () => {
  assert.equal(normalizeLiquify([{ m: "bad", pts: [[0, 0]] }]), null);
  const push = liquifyField([{ m: "push", r: 0.2, s: 1, pts: [[0.4, 0.5], [0.6, 0.5]] }], 1, 64);
  const [dx] = sampleField(push, 0.6, 0.5);
  assert.ok(dx < -0.05, "output at the end samples from behind (content moved right)");
  assert.equal(sampleField(push, 0.05, 0.05)[0], 0);
  const both = liquifyField([{ m: "push", r: 0.2, s: 1, pts: [[0.4, 0.5], [0.6, 0.5]] }, { m: "restore", r: 0.5, s: 1, pts: [[0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]] }], 1, 64);
  assert.ok(fieldMax(both) < fieldMax(push) * 0.5);
  const bloat = liquifyField([{ m: "bloat", r: 0.3, s: 1, pts: [[0.5, 0.5]] }], 2, 64);
  const [bx] = sampleField(bloat, 1.1, 0.5); // square units: aspect 2 → frame is 2×1, centre at (1, 0.5)
  assert.ok(bx < 0, "right of centre samples nearer the centre (magnifies)");
  const map = liquifyMapper(bloat, 200, 100);
  const [sx, sy] = map(5, 5); assert.ok(Math.abs(sx - 5) < 1e-6 && Math.abs(sy - 5) < 1e-6);
});

/* --------------------------------------------------------------- merge */

test("fusion weights favour well-exposed, detailed pixels", () => {
  const mid = img(8, 8, (x, y) => ((x + y) % 2 ? [140, 120, 110] : [110, 100, 90]));
  const blown = img(8, 8, () => [255, 255, 255]);
  const wm = fusionWeights(mid), wb = fusionWeights(blown);
  assert.ok(wm[27] > wb[27] * 100);
});

test("pyramid reconstructs exactly; exposure fusion of dark + bright lands in the middle", () => {
  const g = greyOf(img(37, 23, (x, y) => [x * 6, y * 9, (x * y) % 255]));
  const L = laplacianPyramid(g, 37, 23, levelsFor(37, 23));
  const back = collapse(L);
  for (let i = 0; i < g.length; i++) assert.ok(Math.abs(back[i] - g[i]) < 1e-5);
  const scene = (k) => img(32, 32, (x, y) => { const v = Math.min(255, (40 + x * 4 + ((x ^ y) & 4) * 6) * k); return [v, v * 0.9, v * 0.8]; });
  const dark = scene(0.35), bright = scene(2.2);
  const out = fuseExposures([dark, bright]);
  const m = meanBrightness(out);
  assert.ok(m > meanBrightness(dark) && m < meanBrightness(bright));
});

test("focus stacking keeps the sharp half of each frame", () => {
  const sharpLeft = img(32, 16, (x, y) => (x < 16 ? ((x + y) % 2 ? [255, 255, 255] : [0, 0, 0]) : [128, 128, 128]));
  const sharpRight = img(32, 16, (x, y) => (x >= 16 ? ((x + y) % 2 ? [255, 255, 255] : [0, 0, 0]) : [128, 128, 128]));
  const out = focusStack([sharpLeft, sharpRight]);
  const contrast = (x0) => { let s = 0; for (let y = 4; y < 12; y++) for (let x = x0; x < x0 + 6; x++) s += Math.abs(px(out, x, y)[0] - px(out, x + 1, y)[0]); return s; };
  assert.ok(contrast(4) > 1500 && contrast(22) > 1500, "both halves sharp");
});

test("stacking modes: mean (long exposure), max (light trails), median (removes a passer-by)", () => {
  const a = img(2, 1, () => [0, 0, 0]), b = img(2, 1, () => [100, 100, 100]), c = img(2, 1, (x) => (x ? [255, 0, 0] : [0, 0, 0]));
  assert.equal(stackFrames([a, b], "mean").data[0], 50);
  assert.equal(stackFrames([a, b, c], "max").data[4], 255);
  assert.equal(stackFrames([a, a, c], "median").data[4], 0);
  assert.equal(stackFrames([a, b], "mean").data[3], 255);
});

test("alignment finds a hand-held shift even when brightness differs", () => {
  const base = (k, ox, oy) => img(96, 64, (x, y) => { const X = x - ox, Y = y - oy; const v = 128 + 70 * Math.sin(X * 0.13 + Math.cos(Y * 0.09) * 2) * Math.cos(Y * 0.11) + 40 * Math.sin(X * 0.031 - Y * 0.047); return [v * k, v * k, v * k]; });
  const ref = base(1, 0, 0), moved = base(0.6, 5, -3);
  const [dx, dy] = alignOffset(greyOf(ref), greyOf(moved), 96, 64, 16);
  assert.deepEqual([dx, dy], [-5, 3]);
  const fixed = shiftImage(moved, dx, dy);
  assert.equal(fixed.width, 96);
});

test("alignment is not pulled to big shifts when one bracket is very dark and another washed out", () => {
  const BLOBS = [[40, 50, 14], [110, 150, 20], [160, 70, 9], [230, 140, 16], [290, 40, 11], [70, 120, 7]];
  const base = (k, add, ox) => img(320, 200, (x, y) => { const X = x - ox; let v = 90 + 120 * (X / 320) + ((X > 190 && X < 270 && y > 30 && y < 80) ? 120 : 0) + (BLOBS.some(([bx, by, r]) => Math.hypot(X - bx, y - by) < r) ? -70 : 0); v = v * k + add; return [v, v, v]; });
  const ref = base(1, 0, 0), dark = base(0.35, 0, 3), bright = base(1, 70, 6);
  for (const [im, want] of [[dark, -3], [bright, -6]]) {
    const [dx, dy] = alignOffset(greyOf(ref), greyOf(im), 320, 200, 48);
    assert.ok(Math.abs(dx - want) <= 1 && Math.abs(dy) <= 1, "got " + dx + "," + dy + " want " + want + ",0");
  }
});

/* ---------------------------------------------------------------- cull */

const items = [
  { id: "a", name: "DSC1.NEF", rating: 5, flag: "pick", label: "red", taken: new Date(2024, 4, 3).getTime(), exif: { iso: 100, fNumber: 1.8, focal: 50, lens: "FE 50mm F1.8", make: "Sony", model: "A7 III", exposure: 1 / 250 }, camera: "Sony A7 III", tags: ["Beach", "family"] },
  { id: "b", name: "IMG2.JPG", rating: 2, flag: null, taken: new Date(2024, 6, 20).getTime(), exif: { iso: 3200, fNumber: 4, focal: 24, lens: "RF 24-105mm", make: "Canon" }, camera: "Canon R6" },
  { id: "c", name: "IMG3.JPG", rating: 0, flag: "reject", label: "blue", taken: new Date(2023, 1, 1).getTime(), exif: { iso: 800, fNumber: 2.8 } },
  { id: "d", name: "IMG4.JPG", taken: new Date(2024, 0, 1).getTime() },
];

test("search tokens: ranges, comparisons, dates, text fields; the rest stays as words", () => {
  const { filters, rest } = parseSearchTokens("beach iso:100-800 f/2.8 rating>=3 lens:\"50mm\" from:2024-05 to:2024-05 label:red");
  assert.equal(rest, "beach");
  assert.equal(filters.length, 7);
  assert.deepEqual(parseRange("=", "100-800"), { min: 100, max: 800 });
  assert.ok(parseRange(">", "2").min > 2);
  assert.ok(Math.abs(parseRange("=", "1/250").min - 0.004) < 1e-9);
  assert.equal(new Date(dayBounds("2024-02", true)).getDate(), 29);
  const run = (q) => items.filter((it) => parseSearchTokens(q).filters.every((f) => matchFilter(it, f))).map((i) => i.id);
  assert.deepEqual(run("iso:100-800"), ["a", "c"]);
  assert.deepEqual(run("iso>1000"), ["b"]);
  assert.deepEqual(run("f<=2.8"), ["a", "c"]);
  assert.deepEqual(run("f/1.8"), ["a"]);
  assert.deepEqual(run("lens:50mm"), ["a"]);
  assert.deepEqual(run("camera:canon"), ["b"]);
  assert.deepEqual(run("rating>=2"), ["a", "b"]);
  assert.deepEqual(run("label:red"), ["a"]);
  assert.deepEqual(run("label:none"), ["b", "d"]);
  assert.deepEqual(run("flag:pick"), ["a"]);
  assert.deepEqual(run("from:2024-05 to:2024-07"), ["a", "b"]);
  assert.deepEqual(run("keyword:beach"), ["a"]);
  assert.deepEqual(run("mm:35-70"), ["a"]);
  assert.deepEqual(run("shutter<0.01"), ["a"]);
  assert.deepEqual(run("ext:nef"), ["a"]);
  assert.deepEqual(run("nothing:here"), ["a", "b", "c", "d"]); // unknown fields are plain words
});

test("cull filters, next undecided, stats, labels, swipes and compare cells", () => {
  assert.deepEqual(cullFilter(items, { minRating: 2 }).map((i) => i.id), ["a", "b"]);
  assert.deepEqual(cullFilter(items, { flag: "notReject" }).map((i) => i.id), ["a", "b", "d"]);
  assert.deepEqual(cullFilter(items, { flag: "unflagged", label: "none" }).map((i) => i.id), ["b", "d"]);
  assert.deepEqual(cullFilter(items, { label: "blue" }).map((i) => i.id), ["c"]);
  assert.deepEqual(cullFilter(items, { query: "iso<1000" }).map((i) => i.id), ["a", "c"]);
  assert.equal(nextUndecided(items, 0), 3);
  assert.equal(nextUndecided(items, 3), 3);
  assert.equal(nextUndecided(items.slice(0, 3), 0), -1);
  const s = cullStats(items);
  assert.equal(s.picks, 1); assert.equal(s.rejects, 1); assert.equal(s.undecided, 1); assert.equal(s.stars[5], 1);
  assert.equal(nextLabel("red", "red"), null); assert.equal(nextLabel(null, "green"), "green"); assert.equal(nextLabel(null, "pink"), null);
  assert.equal(LABELS.length, 5);
  assert.equal(swipeAction(-120, 10), "next"); assert.equal(swipeAction(120, 0), "prev"); assert.equal(swipeAction(5, -90), "pick"); assert.equal(swipeAction(0, 90), "reject"); assert.equal(swipeAction(10, 10), null);
  assert.equal(compareCells(2, true)[1][0], 0.5); assert.equal(compareCells(2, false)[1][1], 0.5); assert.equal(compareCells(4).length, 4);
});

/* -------------------------------------------------------------- social */

test("smart crop follows the busy part of the picture", () => {
  // flat grey with a detailed patch on the right
  const im = img(120, 60, (x, y) => (x > 90 && y > 20 && y < 40 ? ((x + y) % 2 ? [250, 40, 40] : [20, 20, 200]) : [128, 128, 128]));
  const c = bestCrop(saliencyMap(im), 1);
  assert.equal(c.h, 1); assert.equal(c.w, 0.5);
  assert.ok(c.x > 0.4, "window moved right: " + c.x);
  const flat = bestCrop(saliencyMap(img(100, 50, () => [90, 90, 90])), 1);
  assert.ok(Math.abs(flat.x - 0.25) < 0.05, "centred when nothing stands out");
  assert.ok(SOCIAL_SIZES.find((s) => s.id === "story").h === 1920);
  assert.equal(inkFor(250, 250, 250), "#111111"); assert.equal(inkFor(10, 10, 40), "#ffffff");
  assert.equal(keptFraction(1.5, 1), 1 / 1.5);
});
