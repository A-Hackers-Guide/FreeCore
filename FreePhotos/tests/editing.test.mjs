// New editing features: presets, split toning, masks, healing, dehaze, perspective in recipes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultRecipe, normalizeRecipe, isIdentity, makePreset, parsePreset, pasteInto, pickCopyable, recipeSummary, FILTERS, LOCAL_ADJ } from "../recipe.js";
import { localMask, healSpot, colorPass, processPixels, airlight } from "../pixels.js";

const img = (w, h, f) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = f(x, y); const i = (y * w + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; } return { data: d, width: w, height: h }; };

test("default recipe is identity; new fields normalise safely", () => {
  assert.ok(isIdentity(defaultRecipe()));
  const r = normalizeRecipe({ split: { sh: 400, ss: 50, hi: -20, hs: 30, bal: 999 }, lens: 500, warp: [[0, 0], [1, 0], [1, 1], [0, 1]], local: [{ kind: "radial", cx: 0.5, cy: 0.5, rx: 0, ry: 0.2, adj: { exposure: 40, bogus: 5 } }, { kind: "nope" }] });
  assert.ok(r.split.sh >= 0 && r.split.sh <= 360);
  assert.ok(r.split.bal <= 100);
  assert.equal(r.lens, 100);
  assert.equal(r.warp, null); // identity quad is dropped
  assert.equal(r.local.length, 1);
  assert.equal(r.local[0].adj.bogus, undefined);
  assert.equal(r.local[0].rx, 0.005); // clamped to the minimum, not replaced by the 0.25 default
  assert.ok(!isIdentity(r));
  assert.ok(LOCAL_ADJ.includes("dehaze"));
});

test("presets: make, parse (single, list, wrapped), reject junk, paste", () => {
  const r = normalizeRecipe({ adj: { exposure: 50, contrast: 20 }, filter: { id: FILTERS[1].id, amount: 80 }, crop: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } });
  const p = makePreset("Warm", r);
  assert.equal(p.type, "freephotos-preset");
  assert.equal(p.look.adj.exposure, 50);
  assert.equal(p.look.crop, undefined); // looks never carry crops
  assert.equal(parsePreset(JSON.stringify(p)).length, 1);
  assert.equal(parsePreset(JSON.stringify([p, p])).length, 2);
  assert.equal(parsePreset(JSON.stringify({ presets: [p] })).length, 1);
  assert.equal((parsePreset("not json") || []).length, 0);
  const target = normalizeRecipe({ crop: { x: 0.2, y: 0.2, w: 0.3, h: 0.3 } });
  const out = pasteInto(target, p.look);
  assert.equal(out.adj.exposure, 50);
  assert.equal(out.crop.x, 0.2);
  assert.deepEqual(Object.keys(pickCopyable(r)).sort(), Object.keys(p.look).sort());
});

test("recipeSummary mentions masks, split toning, perspective and lens", () => {
  const s = recipeSummary(normalizeRecipe({ split: { sh: 200, ss: 30, hi: 40, hs: 30, bal: 0 }, lens: 30, warp: [[0.1, 0], [1, 0], [1, 1], [0, 1]], local: [{ kind: "linear", x1: 0, y1: 0, x2: 0, y2: 1, adj: { exposure: 40 } }] })).join(" ").toLowerCase();
  for (const w of ["split", "mask", "perspective", "lens"]) assert.ok(s.includes(w), `${w} in "${s}"`);
});

test("localMask: radial is 1 at the centre and 0 far away; inverted linear gradient; brush paints", () => {
  const W = 50, H = 50;
  const r = localMask({ kind: "radial", cx: 0.5, cy: 0.5, rx: 0.2, ry: 0.2, rot: 0, feather: 50 }, W, H);
  assert.ok(r[25 * W + 25] > 0.99);
  assert.ok(r[0] < 0.01);
  const l = localMask({ kind: "linear", x1: 0, y1: 0, x2: 0, y2: 1, feather: 50 }, W, H);
  assert.ok(l[0] > 0.9 && l[(H - 1) * W] < 0.1);
  const b = localMask({ kind: "brush", feather: 0, strokes: [{ size: 0.1, flow: 1, erase: false, points: [[0.5, 0.5, 1]] }] }, W, H);
  assert.ok(b[25 * W + 25] > 0.9 && b[0] === 0);
  // crop maps output pixels into frame coordinates
  const c = localMask({ kind: "radial", cx: 0.25, cy: 0.25, rx: 0.05, ry: 0.05, rot: 0, feather: 0 }, W, H, { x: 0, y: 0, w: 0.5, h: 0.5 });
  assert.ok(c[25 * W + 25] > 0.99);
});

test("local adjustments only change the masked area", () => {
  const src = img(40, 40, () => [100, 100, 100]);
  const r = normalizeRecipe({ local: [{ kind: "radial", cx: 0.5, cy: 0.5, rx: 0.15, ry: 0.15, feather: 0, adj: { exposure: 80 } }] });
  const out = processPixels({ data: src.data.slice(), width: 40, height: 40 }, r);
  assert.ok(out.data[(20 * 40 + 20) * 4] > 130);
  assert.equal(out.data[0], 100);
});

test("healSpot replaces a blemish with surrounding texture", () => {
  const base = () => img(40, 40, (x, y) => (Math.hypot(x - 20, y - 20) < 3 ? [0, 0, 0] : [180, 170, 160]));
  const a = base();
  const snap = new Uint8ClampedArray(a.data);
  healSpot(a, snap, 20, 20, 5, 8, 8, "heal");
  const i = (20 * 40 + 20) * 4;
  assert.ok(a.data[i] > 140, `healed ${a.data[i]}`);
  const b = base();
  healSpot(b, new Uint8ClampedArray(b.data), 20, 20, 5, 8, 8, "clone");
  assert.ok(b.data[i] > 140);
});

test("dehaze adds contrast to a hazy image; split toning tints shadows", () => {
  const hazy = img(30, 30, (x) => { const v = 150 + Math.round(x * 2); return [v, v, v + 10]; });
  const A = airlight(hazy);
  assert.ok(A >= 0.55 && A <= 1);
  const d = colorPass({ data: hazy.data.slice(), width: 30, height: 30 }, normalizeRecipe({ adj: { dehaze: 60 } }), { A });
  const span = (im) => im.data[(15 * 30 + 29) * 4] - im.data[(15 * 30) * 4];
  assert.ok(span(d) > span(hazy), `${span(d)} > ${span(hazy)}`);
  const dark = img(4, 4, () => [40, 40, 40]);
  const t = colorPass({ data: dark.data.slice(), width: 4, height: 4 }, normalizeRecipe({ split: { sh: 220, ss: 80, hi: 40, hs: 0, bal: 0 } }));
  assert.ok(t.data[2] > t.data[0], "shadows tinted blue");
});
