// Round 6: lens corrections (optics.js), range masks + hue shift, the healing
// brush and single-snapshot heal pass, "paste some edits", the shared pixel
// pipeline (worker / main thread), export helpers, clipping stats, tab sync,
// plus extra coverage for per-channel curves and .cube parsing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeOptics, caScale, frameGeom, vignetteGain, caPass, defringePass, fringeHueWeight, lensVignettePass, opticsPass } from "../optics.js";
import { normalizeRecipe, defaultRecipe, isIdentity, hasPixelOps, normalizeRange, pickCopyable, copyForClipboard, pasteInto, pasteParts, partsIn, COPY_PARTS, recipeSummary, channelLUTs, LOCAL_ADJ } from "../recipe.js";
import { rangeWeight, maskWeights, localMask, localPass, shiftHue, healStroke, autoStrokeSource, healPass, healSpot, clipStats, processPixels } from "../pixels.js";
import { prePass, fullPass, needsPre, outputSharpen, canvasLimit, fitCanvas, qualityForSize } from "../pipeline.js";
import { routeSync } from "../tabsync.js";
import { parseCube, applyLUT } from "../lut.js";

const mk = (w, h, fn) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; const [r, g, b] = fn(x, y); data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; }
  return { data, width: w, height: h };
};
const px = (img, x, y) => { const i = (y * img.width + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
const copy = (img) => ({ data: new Uint8ClampedArray(img.data), width: img.width, height: img.height });
const FULL = { x: 0, y: 0, w: 1, h: 1 };

/* --------------------------------------------------------------- optics */

test("normalizeOptics clamps, rounds and drops an untouched block", () => {
  assert.equal(normalizeOptics(null), null);
  assert.equal(normalizeOptics({ ca: 0, cab: 0, defringe: 0, vig: 0 }), null);
  assert.deepEqual(normalizeOptics({ ca: 250, cab: -7.6, defringe: -5, vig: "40" }), { ca: 100, cab: -8, defringe: 0, vig: 40 });
  const r = normalizeRecipe({ optics: { vig: 30 } });
  assert.deepEqual(r.optics, { ca: 0, cab: 0, defringe: 0, vig: 30 });
  assert.equal(isIdentity(r), false);
  assert.equal(hasPixelOps(r), true);
  assert.equal(normalizeRecipe({}).optics, null);
  assert.ok(recipeSummary(r).includes("Lens correction"));
});

test("frame geometry: the frame centre follows the crop, CA scale is tiny and symmetric", () => {
  assert.deepEqual(frameGeom(100, 50), { cx: 50, cy: 25, R: Math.hypot(100, 50) / 2 });
  const g = frameGeom(50, 50, { x: 0.5, y: 0, w: 0.5, h: 1 }); // right half of a 100×50 frame
  assert.equal(g.cx, 0); assert.equal(g.cy, 25);
  assert.equal(caScale(0), 1);
  assert.ok(Math.abs(caScale(100) - 1.003) < 1e-9 && Math.abs(caScale(-100) - 0.997) < 1e-9);
});

test("caPass moves the red channel's edge and leaves green alone", () => {
  // vertical edge at x = 150 of a 200-wide image (far right of centre): red edge lands where green is
  const w = 200, h = 20;
  const img = mk(w, h, (x) => (x < 150 ? [0, 0, 0] : [255, 255, 255]));
  const before = copy(img);
  caPass(img, 100, 0);
  let changedR = 0, changedG = 0;
  for (let i = 0; i < img.data.length; i += 4) { if (img.data[i] !== before.data[i]) changedR++; if (img.data[i + 1] !== before.data[i + 1]) changedG++; }
  assert.ok(changedR > 0, "red resampled");
  assert.equal(changedG, 0, "green untouched");
  // red magnified about the centre → its edge moves outwards (right), so just right of the edge red is darker now
  assert.ok(px(img, 150, 10)[0] < 255);
  const id = mk(8, 8, (x, y) => [x * 30, y * 30, 99]);
  const id0 = copy(id);
  caPass(id, 0, 0);
  assert.deepEqual(id.data, id0.data);
});

test("lens vignetting correction brightens the corners, not the centre", () => {
  const img = mk(101, 81, () => [100, 100, 100]);
  lensVignettePass(img, 100);
  assert.ok(Math.abs(px(img, 50, 40)[0] - 100) <= 1, "centre unchanged");
  assert.ok(px(img, 0, 0)[0] > 125, "corner lifted");
  assert.ok(px(img, 0, 0)[0] > px(img, 25, 20)[0], "monotone towards the edge");
  assert.ok(vignetteGain(0, 1) === 1 && vignetteGain(100, 0) === 1 && vignetteGain(100, 1) > vignetteGain(50, 1));
});

test("defringe desaturates purple along a hard edge but keeps a flat purple area", () => {
  assert.ok(fringeHueWeight(170, 60, 220) > 0.5, "purple is a fringe colour");
  assert.ok(fringeHueWeight(60, 200, 70) > 0.5, "green too");
  assert.equal(fringeHueWeight(200, 120, 60), 0, "orange is not");
  assert.equal(fringeHueWeight(128, 128, 128), 0, "grey is not");
  // left: black, a 2px purple fringe, then white; right half: flat purple
  const img = mk(80, 10, (x) => (x < 20 ? [0, 0, 0] : x < 22 ? [150, 50, 200] : x < 40 ? [255, 255, 255] : [150, 50, 200]));
  defringePass(img, 100);
  const [r1, g1, b1] = px(img, 20, 5), [r2, g2, b2] = px(img, 60, 5);
  assert.ok(Math.max(r1, g1, b1) - Math.min(r1, g1, b1) < 60, "fringe desaturated");
  assert.deepEqual([r2, g2, b2], [150, 50, 200], "flat purple untouched");
});

test("opticsPass is a no-op for null and runs every stage otherwise", () => {
  const img = mk(30, 20, (x, y) => [x * 8, y * 10, 120]);
  const a = copy(img);
  opticsPass(a, null);
  assert.deepEqual(a.data, img.data);
  opticsPass(a, { vig: 50 });
  assert.notDeepEqual(a.data, img.data);
});

/* ---------------------------------------------------------- range masks */

test("normalizeRange: brightness band, colour band, junk", () => {
  assert.equal(normalizeRange(null), null);
  assert.equal(normalizeRange({ mode: "nope" }), null);
  assert.equal(normalizeRange({ mode: "lum", lo: 0, hi: 100 }), null, "the full range selects everything: no refinement");
  assert.deepEqual(normalizeRange({ mode: "lum", lo: 80, hi: 20 }), { mode: "lum", lo: 20, hi: 80, soft: 30 });
  assert.deepEqual(normalizeRange({ mode: "color", hue: -30, width: 200, soft: 10 }), { mode: "color", hue: 330, width: 90, soft: 10 });
  const L = normalizeRecipe({ local: [{ kind: "full", adj: { hue: 50 }, range: { mode: "color", hue: 120 } }] }).local[0];
  assert.equal(L.kind, "full");
  assert.equal(L.adj.hue, 50);
  assert.equal(L.range.hue, 120);
  assert.ok(LOCAL_ADJ.includes("hue"));
});

test("rangeWeight selects by brightness and by colour; greys never match a colour", () => {
  const lum = { mode: "lum", lo: 0, hi: 30, soft: 20 };
  assert.equal(rangeWeight(10, 10, 10, lum), 1);
  assert.equal(rangeWeight(240, 240, 240, lum), 0);
  const mid = rangeWeight(85, 85, 85, lum);
  assert.ok(mid > 0 && mid < 1, "soft edge");
  const blue = { mode: "color", hue: 220, width: 25, soft: 30 };
  assert.ok(rangeWeight(30, 80, 220, blue) > 0.9);
  assert.equal(rangeWeight(220, 40, 30, blue), 0);
  assert.equal(rangeWeight(128, 128, 130, blue), 0);
  assert.equal(rangeWeight(1, 2, 3, null), 1);
});

test("a full-photo colour-range mask with a hue shift only changes that colour", () => {
  const img = mk(20, 10, (x) => (x < 10 ? [220, 30, 30] : [30, 160, 40])); // red | green
  const m = maskWeights({ kind: "full", range: { mode: "color", hue: 0, width: 20, soft: 0 } }, img, FULL);
  assert.ok(m[0] > 0.9 && m[15] === 0);
  assert.equal(localMask({ kind: "full" }, 4, 3).every((v) => v === 1), true);
  const r = normalizeRecipe({ local: [{ kind: "full", adj: { hue: 67 }, range: { mode: "color", hue: 0, width: 20, soft: 0 } }] });
  localPass(img, r, { crop: FULL });
  const [R, G, B] = px(img, 2, 5);
  assert.ok(G > R && G > B, `red turned green-ish (${R},${G},${B})`);
  assert.deepEqual(px(img, 15, 5), [30, 160, 40], "green untouched");
  const t = mk(2, 1, () => [200, 50, 50]);
  shiftHue(t, 0);
  assert.deepEqual(px(t, 0, 0), [200, 50, 50]);
});

test("a brightness-range mask brightens only the shadows", () => {
  const img = mk(20, 4, (x) => (x < 10 ? [30, 30, 30] : [220, 220, 220]));
  const r = normalizeRecipe({ local: [{ kind: "full", adj: { exposure: 60 }, range: { mode: "lum", lo: 0, hi: 30, soft: 10 } }] });
  processPixels(img, r, { crop: FULL });
  assert.ok(px(img, 2, 1)[0] > 38, "shadows lifted");
  assert.ok(Math.abs(px(img, 15, 1)[0] - 220) <= 1, "highlights unchanged");
});

/* ------------------------------------------------------- healing brush */

test("healStroke removes a dark scratch and matches a brighter surrounding", () => {
  // flat grey 120, a dark diagonal scratch; the clean source area is offset 30px right but 20 brighter
  const img = mk(120, 60, (x, y) => [x >= 70 ? 140 : 120, x >= 70 ? 140 : 120, x >= 70 ? 140 : 120]);
  for (let t = 10; t < 40; t++) { const i = (t * 120 + t + 10) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 10; }
  const snap = new Uint8ClampedArray(img.data);
  const pts = [[20, 10], [35, 25], [49, 39]];
  const box = healStroke(img, snap, pts, 4, 60, 0); // copies from x + 60 (the brighter 140 area)
  assert.ok(Array.isArray(box) && box.length === 4);
  for (const [x, y] of [[26, 16], [35, 25], [44, 34]]) {
    const v = px(img, x, y)[0];
    assert.ok(Math.abs(v - 120) < 12, `scratch at ${x},${y} healed to the local 120, not the source's 140 (got ${v})`);
  }
  assert.deepEqual(px(img, 2, 50), [120, 120, 120], "far pixels untouched");
});

test("autoStrokeSource picks a source that doesn't overlap the stroke and stays inside", () => {
  const img = mk(200, 120, (x, y) => [100 + (y % 7), 100, 100]);
  const pts = [[60, 60], [100, 60], [140, 60]]; // horizontal stroke
  const R = 5;
  const [ox, oy] = autoStrokeSource(img, pts, R);
  assert.ok(Math.abs(oy) >= R * 2 || Math.abs(ox) > 80 + R * 2, `offset ${ox},${oy} clears the stroke`);
  for (const [x, y] of pts) { assert.ok(x + ox - R >= 0 && x + ox + R < 200 && y + oy - R >= 0 && y + oy + R < 120); }
});

test("healPass: one shared snapshot gives the same result as fresh copies for separate spots, and heals brush strokes", () => {
  const base = mk(80, 40, (x, y) => [(x * 3) & 255, (y * 5) & 255, 90]);
  const ov = [{ type: "heal", mode: "heal", x: 0.2, y: 0.5, r: 0.06, sx: 0.4, sy: 0.5 }, { type: "heal", mode: "heal", x: 0.8, y: 0.5, r: 0.06, sx: 0.6, sy: 0.5 }];
  const a = copy(base);
  healPass(a, ov, FULL);
  // reference: the old behaviour (a fresh snapshot per spot)
  const b = copy(base), M = 40;
  for (const o of ov) healSpot(b, new Uint8ClampedArray(b.data), o.x * 80, o.y * 40, o.r * M, o.sx * 80, o.sy * 40, "heal");
  assert.deepEqual(a.data, b.data);
  const c = copy(base);
  for (let y = 15; y < 22; y++) for (let x = 18; x < 23; x++) c.data.set([0, 0, 0], (y * 80 + x) * 4); // a dark blob on the stroke
  healPass(c, [{ type: "clone", heal: true, width: 0.4, dx: 0.3, dy: 0, points: [[0.2, 0.3], [0.3, 0.6]] }], FULL);
  const [R, G] = px(c, 20, 18);
  assert.ok(Math.abs(R - ((20 * 3) & 255)) < 20 && Math.abs(G - ((18 * 5) & 255)) < 20, "blob healed back to the gradient");
});

/* -------------------------------------------------- paste some edits */

const SRC = normalizeRecipe({
  adj: { exposure: 20, contrast: 10, temperature: 30, sharpen: 40, vignette: 15 },
  hsl: { blue: { h: 0, s: 20, l: 0 } }, split: { sh: 200, ss: 20, hi: 40, hs: 10, bal: 0 },
  filter: { id: "film", amount: 60 }, curves: { rgb: [[0, 0], [0.5, 0.6], [1, 1]] }, lens: 12, optics: { ca: 20 },
  fx: { denoise: 30, halation: 20 }, local: [{ kind: "radial", adj: { exposure: 10 } }],
});

test("partsIn lists only what the copy actually changes; clipboard carries masks, plain copy doesn't", () => {
  const c = copyForClipboard(SRC);
  assert.deepEqual(partsIn(c), ["light", "colour", "detail", "effects", "filter", "curves", "lens", "masks"]);
  assert.equal(pickCopyable(SRC).local, undefined);
  assert.equal(c.local.length, 1);
  assert.deepEqual(partsIn({}), []);
  assert.ok(COPY_PARTS.every((p) => p.id && p.label));
  // a plain paste still brings the lens corrections along but never masks
  const p = pasteInto(defaultRecipe(), c);
  assert.deepEqual(p.optics, SRC.optics);
  assert.equal(p.local.length, 0);
});

test("pasteParts brings only the chosen parts and keeps the rest of the target", () => {
  const target = normalizeRecipe({ adj: { exposure: -50, saturation: 40, vignette: -20 }, filter: { id: "bw", amount: 100 }, fx: { denoise: 5 }, crop: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } });
  const c = copyForClipboard(SRC);
  const a = pasteParts(target, c, ["light"]);
  assert.equal(a.adj.exposure, 20);
  assert.equal(a.adj.contrast, 10);
  assert.equal(a.adj.saturation, 40, "colour kept");
  assert.equal(a.adj.vignette, -20, "effects kept");
  assert.equal(a.filter.id, "bw", "filter kept");
  assert.deepEqual(a.crop, target.crop, "framing never pasted");
  const b = pasteParts(target, c, ["detail", "lens", "masks"]);
  assert.equal(b.adj.sharpen, 40);
  assert.equal(b.fx.denoise, 30);
  assert.equal(b.fx.halation, undefined, "effects part not chosen");
  assert.equal(b.lens, 12);
  assert.deepEqual(b.optics, SRC.optics);
  assert.equal(b.local.length, 1);
  const e = pasteParts(target, c, ["colour", "effects", "filter", "curves"]);
  assert.equal(e.adj.saturation, undefined, "colour part replaces: the source had no saturation");
  assert.equal(e.adj.temperature, 30);
  assert.equal(e.fx.halation, 20);
  assert.equal(e.fx.denoise, 5, "detail fx kept");
  assert.equal(e.filter.id, "film");
  assert.ok(e.curves && e.hsl && e.split);
  assert.deepEqual(pasteParts(target, c, []), target);
});

/* ------------------------------------------------------------ pipeline */

test("fullPass = prePass + processPixels, identical to doing it by hand (worker and main thread agree)", () => {
  const r = normalizeRecipe({ adj: { exposure: 15, sharpen: 30, vignette: 20 }, optics: { vig: 40 }, overlays: [{ type: "heal", x: 0.3, y: 0.5, r: 0.05, sx: 0.6, sy: 0.5 }, { type: "redeye", x: 0.5, y: 0.5, r: 0.05 }] });
  assert.equal(needsPre(r), true);
  assert.equal(needsPre(normalizeRecipe({ adj: { exposure: 5 } })), false);
  const img = mk(60, 40, (x, y) => [(x * 4) & 255, (y * 6) & 255, 200]);
  const a = copy(img), b = copy(img);
  fullPass(a, r, { crop: FULL, scale: 1, seed: 7 });
  prePass(b, r, FULL); processPixels(b, r, { scale: 1, seed: 7, crop: FULL });
  assert.deepEqual(a.data, b.data);
  const c = copy(img);
  fullPass(c, normalizeRecipe({}), {});
  assert.deepEqual(c.data, img.data, "identity recipe touches nothing");
});

test("outputSharpen adds edge contrast, ignores flat areas and 'off'", () => {
  const img = mk(20, 6, (x) => (x < 10 ? [80, 80, 80] : [160, 160, 160]));
  const a = copy(img);
  outputSharpen(a, "off");
  assert.deepEqual(a.data, img.data);
  outputSharpen(a, "std");
  assert.ok(px(a, 9, 3)[0] < 80 && px(a, 10, 3)[0] > 160, "edge steeper");
  assert.equal(px(a, 3, 3)[0], 80, "flat area untouched");
});

test("canvas limits: phones cap at ~16.7 MP, desktops at 16384 px a side; fitCanvas keeps the aspect", () => {
  const phone = canvasLimit({ apple: true }), desk = canvasLimit({});
  assert.equal(phone.area, 16777216);
  assert.equal(desk.side, 16384);
  const f = fitCanvas(8660, 5773, phone); // 50 MP
  assert.ok(f.scaled && f.w * f.h <= phone.area && Math.abs(f.w / f.h - 8660 / 5773) < 0.01);
  assert.deepEqual(fitCanvas(6000, 4000, desk), { w: 6000, h: 4000, scaled: false });
  const g = fitCanvas(30000, 1000, desk);
  assert.ok(g.scaled && g.w === 16384);
});

test("qualityForSize finds the highest quality under the target", async () => {
  const size = (q) => q * 1000; // a fake encoder: bytes grow with quality
  const calls = [];
  const enc = async (q) => { calls.push(q); return size(q); };
  const a = await qualityForSize(enc, 61500, { min: 30, max: 95 });
  assert.equal(a.fits, true);
  assert.ok(a.size <= 61500 && a.quality >= 59, `got ${a.quality}`);
  assert.ok(calls.length <= 8);
  const b = await qualityForSize(enc, 200000);
  assert.deepEqual(b, { quality: 95, size: 95000, fits: true });
  const c = await qualityForSize(enc, 1000);
  assert.equal(c.fits, false);
  assert.equal(c.quality, 30);
});

test("clipStats counts blown highlights and crushed shadows", () => {
  const img = mk(10, 1, (x) => (x < 2 ? [255, 200, 100] : x < 5 ? [0, 1, 0] : [128, 128, 128]));
  const s = clipStats(img.data);
  assert.equal(s.hi, 0.2);
  assert.equal(s.lo, 0.3);
  assert.deepEqual(clipStats(new Uint8ClampedArray(0)), { hi: 0, lo: 0 });
});

/* ------------------------------------------------------------- tab sync */

test("routeSync: busy replies, remote saves, own messages ignored", () => {
  const me = { tab: "A", editing: new Set(["p1"]) };
  assert.deepEqual(routeSync(me, { t: "open", id: "p1", tab: "A" }), [], "own echo");
  const r1 = routeSync(me, { t: "open", id: "p1", tab: "B" });
  assert.deepEqual(r1, [{ do: "reply", msg: { t: "busy", id: "p1", tab: "A", to: "B" } }, { do: "busy", id: "p1" }]);
  assert.deepEqual(routeSync(me, { t: "open", id: "p2", tab: "B" }), [], "not editing that photo");
  assert.deepEqual(routeSync(me, { t: "busy", id: "p1", tab: "B", to: "C" }), [], "addressed to another tab");
  assert.deepEqual(routeSync(me, { t: "busy", id: "p1", tab: "B", to: "A" }), [{ do: "busy", id: "p1" }]);
  const rec = { adj: { exposure: 5 } };
  assert.deepEqual(routeSync(me, { t: "saved", id: "p1", tab: "B", recipe: rec }), [{ do: "library", id: "p1", recipe: rec }, { do: "remoteSave", id: "p1", recipe: rec }]);
  assert.deepEqual(routeSync(me, { t: "saved", id: "p9", tab: "B" }), [{ do: "library", id: "p9", recipe: null }]);
  assert.deepEqual(routeSync(me, null), []);
});

/* ------------------------------------------ curves & .cube: extra cover */

test("per-channel curves compose with levels into separate R, G, B tables", () => {
  const r = normalizeRecipe({ curves: { rgb: [[0, 0], [1, 1]], r: [[0, 0], [0.5, 0.75], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0.2], [1, 1]] }, levels: { rgb: [0, 1, 255, 0, 255], r: [0, 1, 255, 0, 255], g: [10, 1, 245, 0, 255], b: [0, 1, 255, 0, 255] } });
  const t = channelLUTs(r);
  assert.ok(t.r[128] > 170, "red midtones lifted");
  assert.equal(t.g[10], 0, "green levels black point");
  assert.equal(t.g[245], 255);
  assert.ok(t.b[0] >= 50, "blue shadows raised");
  assert.equal(channelLUTs(normalizeRecipe({})), null);
});

test(".cube parsing: CRLF, comments, DOMAIN, 1D, errors", () => {
  const cube = "# a comment\r\nTITLE \"Warm\"\r\nLUT_3D_SIZE 2\r\nDOMAIN_MIN 0 0 0\r\nDOMAIN_MAX 1 1 1\r\n0 0 0\r\n1 0 0\r\n0 1 0\r\n1 1 0\r\n0 0 1\r\n1 0 1\r\n0 1 1\r\n1 1 1 # white\r\n";
  const l = parseCube(cube);
  assert.equal(l.title, "Warm"); assert.equal(l.size, 2); assert.equal(l.kind, "3d");
  const img = mk(2, 1, (x) => (x ? [200, 100, 50] : [10, 20, 30]));
  const before = copy(img);
  applyLUT(img, l, 1);
  for (let i = 0; i < 8; i++) assert.ok(Math.abs(img.data[i] - before.data[i]) <= 1, "identity LUT keeps colours");
  const one = parseCube("LUT_1D_SIZE 2\n0 0 0\n1 1 1\n");
  assert.equal(one.kind, "1d");
  assert.throws(() => parseCube("LUT_3D_SIZE 2\n0 0 0\n"), /incomplete/);
  assert.throws(() => parseCube("hello"), /cube/i);
  assert.throws(() => parseCube("LUT_3D_SIZE 2\nDOMAIN_MIN 1 1 1\nDOMAIN_MAX 0 0 0\n" + "0 0 0\n".repeat(8)), /DOMAIN/);
});
