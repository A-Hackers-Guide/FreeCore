// Levels, LUTs (.cube), lens blur masks, preset codes, ZIP, print layouts, insights, vault crypto.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeRecipe, isIdentity, levelsLUT, channelLUTs, autoLevels, presetToCode, presetFromCode, makePreset, LOCAL_ADJ, recipeSummary } from "../recipe.js";
import { colorPass, processPixels, localPass, bokehRadius } from "../pixels.js";
import { parseCube, applyLUT, packLut, unpackLut, identityImage, cubeFromImage, setLut, dropLut } from "../lut.js";
import { crc32, zipBytes, readZip, uniqueNames, dosDateTime } from "../zip.js";
import { fitGrid, contactPages, coverCrop, containRect, mmToPx, watermarkRect, paperById, ID_SIZES } from "../printmath.js";
import { libraryInsights, monthGrid, heatLevel, shiftPlan, focalBucket, countsByDay, parseLatLon } from "../stats.js";
import { createVault, openVault, changePassphrase, newItemKey, unwrapItemKey, aesEncrypt, aesDecrypt, importPub, passphraseOK } from "../vaultcrypto.js";

const img = (w, h, f) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = f(x, y); const i = (y * w + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; } return { data: d, width: w, height: h }; };

/* ---------------------------------------------------------------- levels */
test("levels: identity, black/white points, gamma, output range; normalise", () => {
  const id = levelsLUT([0, 1, 255, 0, 255]);
  for (let i = 0; i < 256; i++) assert.equal(id[i], i);
  const l = levelsLUT([20, 1, 235, 0, 255]);
  assert.equal(l[20], 0); assert.equal(l[10], 0); assert.equal(l[235], 255); assert.equal(l[250], 255);
  assert.ok(levelsLUT([0, 2, 255, 0, 255])[128] > 128, "gamma > 1 brightens midtones");
  assert.ok(levelsLUT([0, 0.5, 255, 0, 255])[128] < 128);
  const o = levelsLUT([0, 1, 255, 30, 200]);
  assert.equal(o[0], 30); assert.equal(o[255], 200);
  const r = normalizeRecipe({ levels: { rgb: [300, 99, -5, 0, 255] } });
  assert.ok(r.levels.rgb[0] <= 253 && r.levels.rgb[2] > r.levels.rgb[0] && r.levels.rgb[1] <= 9.99);
  assert.equal(normalizeRecipe({ levels: { rgb: [0, 1, 255, 0, 255] } }).levels, null, "identity levels drop out");
  assert.ok(isIdentity({ levels: { r: [0, 1, 255, 0, 255] } }));
  assert.ok(recipeSummary({ levels: { rgb: [10, 1, 255, 0, 255] } }).includes("Levels"));
});
test("channelLUTs composes levels then curves; colorPass applies them", () => {
  assert.equal(channelLUTs(normalizeRecipe({})), null);
  const r = normalizeRecipe({ levels: { rgb: [0, 1, 255, 0, 255], r: [0, 1, 128, 0, 255] } });
  const c = channelLUTs(r);
  assert.equal(c.r[128], 255); assert.equal(c.g[128], 128);
  const im = img(2, 1, () => [100, 100, 100]);
  colorPass(im, r);
  assert.ok(im.data[0] > 190 && im.data[1] === 100);
  const auto = autoLevels({ r: Array.from({ length: 256 }, (_, i) => (i >= 40 && i <= 200 ? 10 : 0)), g: new Array(256).fill(1), b: new Array(256).fill(1), l: new Array(256).fill(1) });
  assert.equal(auto.r[0], 40); assert.equal(auto.r[2], 200);
});

/* ------------------------------------------------------------------ LUTs */
const cubeText = (n, f, extra = "") => { const out = [`TITLE "Test"`, `LUT_3D_SIZE ${n}`, extra]; for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) out.push(f(r / (n - 1), g / (n - 1), b / (n - 1)).map((v) => v.toFixed(5)).join(" ")); return out.join("\n"); };
test("parseCube reads 3D and 1D LUTs and rejects broken files", () => {
  const l = parseCube("# comment\n" + cubeText(2, (r, g, b) => [r, g, b]));
  assert.equal(l.size, 2); assert.equal(l.kind, "3d"); assert.equal(l.title, "Test"); assert.equal(l.data.length, 24);
  const one = parseCube("LUT_1D_SIZE 3\n0 0 0\n0.5 0.5 0.5\n1 1 1\n");
  assert.equal(one.kind, "1d");
  assert.throws(() => parseCube("hello"), /cube/i);
  assert.throws(() => parseCube("LUT_3D_SIZE 2\n0 0 0\n"), /incomplete/);
  assert.throws(() => parseCube("LUT_3D_SIZE 2\nDOMAIN_MIN 1 1 1\nDOMAIN_MAX 0 0 0\n" + "0 0 0\n".repeat(8)), /DOMAIN/);
});
test("applyLUT: identity keeps pixels, invert LUT inverts, amount mixes, 1D works", () => {
  const id = parseCube(cubeText(17, (r, g, b) => [r, g, b]));
  const im = img(4, 4, (x, y) => [x * 60, y * 60, 128]);
  const before = Array.from(im.data);
  applyLUT(im, id, 1);
  for (let i = 0; i < before.length; i++) assert.ok(Math.abs(im.data[i] - before[i]) <= 1, "identity LUT");
  const inv = parseCube(cubeText(5, (r, g, b) => [1 - r, 1 - g, 1 - b]));
  const a = img(1, 1, () => [200, 50, 10]);
  applyLUT(a, inv, 1);
  assert.deepEqual([a.data[0], a.data[1], a.data[2]], [55, 205, 245]);
  const half = img(1, 1, () => [200, 200, 200]);
  applyLUT(half, inv, 0.5);
  assert.ok(Math.abs(half.data[0] - 128) <= 1);
  const lin = parseCube("LUT_1D_SIZE 2\n1 1 1\n0 0 0\n");
  const q = img(1, 1, () => [0, 255, 100]);
  applyLUT(q, lin);
  assert.deepEqual([q.data[0], q.data[1], q.data[2]], [255, 0, 155]);
});
test("LUT pack/unpack, recipe lutPass via registry, and a look exported as a cube round-trips", () => {
  const warm = parseCube(cubeText(9, (r, g, b) => [Math.min(1, r * 1.1), g, b * 0.8]));
  const u = unpackLut(packLut(warm));
  assert.equal(u.size, 9); assert.equal(u.data.length, warm.data.length);
  for (let i = 0; i < u.data.length; i++) assert.ok(Math.abs(u.data[i] - Math.min(1, warm.data[i])) < 0.003);
  setLut("t1", u);
  const r = normalizeRecipe({ lut: { id: "t1", amount: 100 } });
  assert.ok(!isIdentity(r));
  const p = img(2, 2, () => [100, 100, 200]);
  processPixels(p, r);
  assert.ok(p.data[2] < 170 && p.data[0] > 100, "LUT applied in the pipeline");
  dropLut("t1");
  const p2 = img(1, 1, () => [100, 100, 200]);
  processPixels(p2, r);
  assert.equal(p2.data[2], 200, "missing LUT is skipped, not an error");
  // export: run the colour pass on the identity cube, parse it back, apply = same as the recipe
  const look = normalizeRecipe({ adj: { saturation: -100 } });
  const n = 17, idImg = identityImage(n);
  assert.equal(idImg.width, n ** 3);
  colorPass(idImg, look);
  const back = parseCube(cubeFromImage(idImg, n, "Grey"));
  const t = img(1, 1, () => [220, 40, 90]), ref = img(1, 1, () => [220, 40, 90]);
  applyLUT(t, back); colorPass(ref, look);
  for (let c = 0; c < 3; c++) assert.ok(Math.abs(t.data[c] - ref.data[c]) <= 3, `channel ${c}: ${t.data[c]} vs ${ref.data[c]}`);
});

/* ------------------------------------------------------------- lens blur */
test("lens blur (bokeh) in masks: normalised to 0..100 and blurs only the masked part", () => {
  assert.ok(LOCAL_ADJ.includes("bokeh"));
  const r = normalizeRecipe({ local: [{ kind: "linear", x1: 0.5, y1: 0, x2: 0.5, y2: 0.01, adj: { bokeh: -40, exposure: 0 } }] });
  assert.equal(r.local[0].adj.bokeh, undefined, "negative blur is dropped");
  const w = 40, h = 40;
  const stripes = () => img(w, h, (x) => (x % 2 ? [255, 255, 255] : [0, 0, 0]));
  // mask: full at the top, none at the bottom (linear from y=0 to y=0.5)
  const rec = normalizeRecipe({ local: [{ kind: "linear", x1: 0.5, y1: 0.0, x2: 0.5, y2: 0.5, feather: 0, adj: { bokeh: 100 } }] });
  const im = stripes();
  localPass(im, rec);
  const at = (x, y) => im.data[(y * w + x) * 4];
  assert.ok(Math.abs(at(10, 1) - at(11, 1)) < 60, "top is blurred");
  assert.equal(Math.abs(at(10, 38) - at(11, 38)), 255, "bottom stays sharp");
  assert.ok(bokehRadius(100, 4000, 3000) > bokehRadius(100, 400, 300));
});

/* ---------------------------------------------------------- preset codes */
test("preset codes round-trip, ignore LUT ids and reject junk", () => {
  const p = makePreset("Café ☕", normalizeRecipe({ adj: { exposure: 20, contrast: -10 }, split: { sh: 200, ss: 30, hi: 40, hs: 20 }, levels: { rgb: [10, 1.2, 245, 0, 255] }, lut: { id: "abc", amount: 50 } }));
  const code = presetToCode(p);
  assert.match(code, /^FP1\.[A-Za-z0-9_-]+$/);
  const back = presetFromCode("look at this: " + code + " !");
  assert.equal(back.name, "Café ☕");
  assert.equal(back.look.adj.exposure, 20);
  assert.equal(back.look.levels.rgb[0], 10);
  assert.equal(back.look.lut, null);
  assert.equal(presetFromCode("FP1.!!!"), null);
  assert.equal(presetFromCode("nothing"), null);
});

/* -------------------------------------------------------------------- zip */
test("zip: CRC-32, unique names, a valid archive that reads back", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  const un = uniqueNames(["a.jpg", "A.jpg", "a.jpg", "../x/y.png", ""]);
  assert.deepEqual([un[0], un[1], un[2], un[4]], ["a.jpg", "A (2).jpg", "a (3).jpg", "file"]);
  assert.ok(!uniqueNames(["../x/y.png"])[0].includes("/"));
  const enc = new TextEncoder();
  const z = zipBytes([{ name: "hello.txt", data: enc.encode("hi there"), date: new Date(2024, 4, 1, 12, 30).getTime() }, { name: "photos/ünï.jpg", data: new Uint8Array([1, 2, 3, 255]) }]);
  assert.deepEqual([...z.subarray(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
  const back = readZip(z);
  assert.equal(back.length, 2);
  assert.equal(back[0].name, "hello.txt"); assert.equal(new TextDecoder().decode(back[0].data), "hi there");
  assert.equal(back[1].name, "photos/ünï.jpg"); assert.deepEqual([...back[1].data], [1, 2, 3, 255]);
  assert.ok(back.every((e) => e.crcOk));
  const d = dosDateTime(new Date(2024, 4, 1, 12, 30, 10).getTime());
  assert.equal(d.date >> 9, 44); assert.equal((d.date >> 5) & 15, 5); assert.equal(d.time >> 11, 12);
});

/* ---------------------------------------------------------- print layouts */
test("print layouts: ID photos on 4×6, rotation when it fits more, contact pages, crops", () => {
  const P = paperById("4x6"), eu = ID_SIZES.find((s) => s.id === "eu");
  const g = fitGrid(P.w, P.h, eu.w, eu.h, { margin: 3, gap: 2 });
  assert.ok(g.count >= 6, "at least six 35×45 photos on a 4×6");
  for (const c of g.cells) { assert.ok(c.x >= 3 - 1e-6 && c.y >= 3 - 1e-6 && c.x + c.w <= P.w - 3 + 1e-6 && c.y + c.h <= P.h - 3 + 1e-6); }
  const wide = fitGrid(100, 60, 50, 90, { margin: 0, gap: 0 });
  assert.equal(wide.rotated, true); assert.equal(wide.count, 1);
  assert.equal(fitGrid(10, 10, 50, 50).count, 0);
  const cp = contactPages(45, 210, 297, { cols: 5 });
  assert.equal(cp.pages.reduce((a, p) => a + p.cells.length, 0), 45);
  assert.ok(cp.pages.length >= 2);
  assert.equal(cp.pages[1].cells[0].i, cp.per);
  const cc = coverCrop(4000, 3000, 100, 100, 1, 0.5, 0.5);
  assert.equal(cc.h, 3000); assert.equal(cc.w, 3000); assert.equal(cc.x, 500);
  const z = coverCrop(4000, 3000, 100, 100, 2, 0, 1);
  assert.equal(z.w, 1500); assert.equal(z.x, 0); assert.equal(z.y, 1500);
  const ct = containRect(400, 200, 100, 100);
  assert.deepEqual([ct.w, ct.h, ct.y], [100, 50, 25]);
  assert.equal(mmToPx(25.4, 300), 300);
  assert.deepEqual(watermarkRect(1000, 800, 100, 20, "br", 0.05), { x: 860, y: 740, w: 100, h: 20 });
  assert.deepEqual(watermarkRect(1000, 800, 100, 20, "tl", 0.05), { x: 40, y: 40, w: 100, h: 20 });
  assert.deepEqual(watermarkRect(1000, 800, 100, 20, "c"), { x: 450, y: 390, w: 100, h: 20 });
});

/* ---------------------------------------------------------------- insights */
test("insights: counts, cameras, focal buckets, calendar grid, heat, date shift, lat/lon", () => {
  const t = (y, m, d, hh = 12) => new Date(y, m, d, hh).getTime();
  const items = [
    { kind: "image", taken: t(2023, 4, 1, 9), size: 1000, camera: "Pixel 8", exif: { focal35: 24, fNumber: 1.8, iso: 100 }, gps: { lat: 1, lon: 2 }, fav: true, takenSrc: "exif" },
    { kind: "image", taken: t(2023, 4, 1, 18), size: 3000, camera: "Pixel 8", exif: { focal: 50, iso: 800 }, takenSrc: "exif" },
    { kind: "video", taken: t(2024, 0, 2), size: 9000, duration: 12, takenSrc: "file" },
  ];
  const s = libraryInsights(items, { placeOf: (i) => `${i.gps.lat},${i.gps.lon}` });
  assert.equal(s.photos, 2); assert.equal(s.videos, 1); assert.equal(s.bytes, 13000); assert.equal(s.favs, 1); assert.equal(s.withGps, 1);
  assert.deepEqual(s.years, [[2023, 2], [2024, 1]]);
  assert.deepEqual(s.cameras, [["Pixel 8", 2]]);
  assert.equal(s.byHour[9], 1); assert.equal(s.byHour[12], 0, "file dates don't count for time of day");
  assert.equal(s.busiestDay.count, 2);
  assert.deepEqual(s.places, [["1,2", 1]]);
  assert.equal(focalBucket(24), "Wide (20–29 mm)"); assert.equal(focalBucket(0), null);
  const g = monthGrid(2024, 1, 1); // Feb 2024 starts on a Thursday
  assert.equal(g[0][0].d, 29); assert.equal(g[0][0].inMonth, false); assert.equal(g[0][3].d, 1);
  assert.ok(g.every((w) => w.length === 7));
  assert.equal(g.flat().filter((c) => c.inMonth).length, 29);
  assert.equal(monthGrid(2024, 8, 0)[0][0].d, 1, "Sept 2024 starts on a Sunday");
  assert.equal(countsByDay(items).get("2023-05-01").length, 2);
  assert.equal(heatLevel(0, 10), 0); assert.equal(heatLevel(10, 10), 4); assert.ok(heatLevel(1, 100) >= 1);
  const plan = shiftPlan(items, { hours: -2, minutes: 30 });
  assert.equal(plan[0].to - plan[0].from, -90 * 60000);
  assert.deepEqual(parseLatLon(" 48.8584, 2.2945 "), { lat: 48.8584, lon: 2.2945 });
  assert.equal(parseLatLon("95, 10"), null); assert.equal(parseLatLon("hello"), null);
});

/* ------------------------------------------------------------- vault crypto */
test("vault: encrypt with the public key, decrypt only with the passphrase, change passphrase", async () => {
  const { record, pub } = await createVault("correct horse", 100000);
  assert.ok(record.salt && record.pub && record.priv);
  const data = new TextEncoder().encode("photo bytes ".repeat(100));
  const { key, wrapped } = await newItemKey(await importPub(record));
  const ct = await aesEncrypt(key, data);
  assert.notDeepEqual(ct.subarray(12, 40), data.subarray(0, 28));
  assert.equal(await openVault(record, "wrong"), null);
  const priv = await openVault(record, "correct horse");
  assert.ok(priv);
  const k2 = await unwrapItemKey(priv, wrapped);
  assert.deepEqual(await aesDecrypt(k2, ct), data);
  const rec2 = await changePassphrase(record, "correct horse", "battery staple", 100000);
  assert.equal(await changePassphrase(record, "nope", "x", 100000), null);
  assert.equal(await openVault(rec2, "correct horse"), null);
  const priv2 = await openVault(rec2, "battery staple");
  assert.deepEqual(await aesDecrypt(await unwrapItemKey(priv2, wrapped), ct), data, "same key pair after the change");
  await assert.rejects(aesDecrypt(k2, ct.map((b, i) => (i === 20 ? b ^ 1 : b))), "tampering is detected");
  assert.ok(passphraseOK("12345678") && !passphraseOK("short") && !passphraseOK("aaaaaaaaaa"));
  void pub;
});
