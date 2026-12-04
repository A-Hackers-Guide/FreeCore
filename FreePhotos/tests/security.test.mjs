// Round 8 security audit: hostile files and imports.
//   - parsers (EXIF/TIFF/WebP, RAW/TIFF decoder, .cube LUTs, presets, designs,
//     ZIP writer) never hang, never blow up memory and never throw uncaught,
//     including a seeded fuzz pass over random and corrupted bytes;
//   - files are never shown from a same-origin URL that could run script
//     (SVG / unknown types);
//   - "remove location" really removes it (JPEG and video), sharing honours the
//     sharing setting, and no file names go into URLs or logs.
// Hang-prone cases run in a worker with a time limit, so a regression fails
// the test instead of freezing the run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Worker } from "node:worker_threads";
import { resolveObjectURL } from "node:buffer";
import { parseMeta, parseTiff, sniff, stripJpegMetadata, stripPngMetadata, exifSegment, insertExifSegment, setOrientation, stripGps, parseMoov, findBox } from "../exif.js";
import { rawImage, findPreviews, readIfds, decodeTiff, lzwDecode, packBitsDecode, tiffOrientation } from "../raw.js";
import { parseCube, unpackLut, packLut } from "../lut.js";
import { normalizeRecipe, parsePreset, presetFromCode, presetToCode, makePreset } from "../recipe.js";
import { parseDesignFile } from "../designmath.js";
import { zipParts, uniqueNames } from "../zip.js";
import { albumHtml } from "../organize.js";

const BASE = new URL("../", import.meta.url).href;
const src = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

// Runs `fn` (source of an async function taking { base, data }) in a worker; resolves
// { ok, r } / { ok: false, err } / { timeout: true }.
function isolated(fn, data = null, ms = 5000) {
  return new Promise((resolve) => {
    const w = new Worker(`const { parentPort, workerData } = require("node:worker_threads");
      (async () => { try { const r = await (${fn})(workerData); parentPort.postMessage({ ok: true, r }); }
        catch (e) { parentPort.postMessage({ ok: false, err: String((e && e.stack) || e) }); } })();`,
      { eval: true, workerData: { base: BASE, data } });
    const t = setTimeout(() => { w.terminate(); resolve({ timeout: true }); }, ms);
    w.on("message", (m) => { clearTimeout(t); w.terminate(); resolve(m); });
    w.on("error", (e) => { clearTimeout(t); resolve({ ok: false, err: String(e) }); });
  });
}
const finished = (res, what) => { assert.ok(!res.timeout, what + ": hung (timed out)"); assert.ok(res.ok, what + ": " + res.err); return res.r; };

/* ------------------------------------------------------------- builders */

const ascii = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const cat = (...a) => { const n = a.reduce((s, x) => s + x.length, 0), o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
// Little-endian GPS IFD at `at` (TIFF-relative offset), data right after it.
function gpsIfd(at, lat = [48, 51, 30], lon = [2, 17, 40]) {
  const n = 4, size = 2 + n * 12 + 4, b = new Uint8Array(size + 48), dv = new DataView(b.buffer);
  dv.setUint16(0, n, true);
  const ent = (i, tag, type, count, val) => { const e = 2 + i * 12; dv.setUint16(e, tag, true); dv.setUint16(e + 2, type, true); dv.setUint32(e + 4, count, true); dv.setUint32(e + 8, val, true); };
  ent(0, 1, 2, 2, 0x4e); // "N"
  ent(1, 2, 5, 3, at + size);
  ent(2, 3, 2, 2, 0x45); // "E"
  ent(3, 4, 5, 3, at + size + 24);
  [...lat, ...lon].forEach((v, i) => { dv.setUint32(size + i * 8, v, true); dv.setUint32(size + i * 8 + 4, 1, true); });
  return b;
}
// JPEG: SOI, APP1 Exif (IFD0 with orientation + GPS pointer), [extra segments], DQT, SOS, data, EOI.
// gpsWhere: "inside" (GPS IFD inside APP1) or "app2" (GPS IFD in a following APP2 segment).
function gpsJpeg(gpsWhere = "inside") {
  const ifd0Size = 2 + 2 * 12 + 4;
  const tiffHead = new Uint8Array(8); tiffHead.set([0x49, 0x49, 42, 0, 8, 0, 0, 0]);
  const appHeadLen = 4 + 6; // FF E1 len len "Exif\0\0"
  let gpsAt;
  let tail = new Uint8Array(0), app2 = new Uint8Array(0);
  if (gpsWhere === "inside") { gpsAt = 8 + ifd0Size; tail = gpsIfd(gpsAt); }
  else {
    // APP2 starts right after APP1; payload "ICC_PROFILE\0" + 2 bytes, then the GPS IFD
    const app1Len = appHeadLen + 8 + ifd0Size;
    // TIFF starts at file offset 2 + 10 = 12; APP2 at 2 + app1Len; GPS at APP2 + 4 + 14
    gpsAt = (2 + app1Len + 4 + 14) - 12;
    const g = gpsIfd(gpsAt);
    app2 = cat(Uint8Array.from([0xff, 0xe2, 0, 0]), ascii("ICC_PROFILE\0"), Uint8Array.from([1, 1]), g);
    new DataView(app2.buffer).setUint16(2, app2.length - 2);
  }
  const ifd0 = new Uint8Array(ifd0Size), dv = new DataView(ifd0.buffer);
  dv.setUint16(0, 2, true);
  dv.setUint16(2, 0x0112, true); dv.setUint16(4, 3, true); dv.setUint32(6, 1, true); dv.setUint16(10, 6, true);
  dv.setUint16(14, 0x8825, true); dv.setUint16(16, 4, true); dv.setUint32(18, 1, true); dv.setUint32(22, gpsAt, true);
  const body = cat(ascii("Exif\0\0"), tiffHead, ifd0, tail);
  const app1 = cat(Uint8Array.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]), body);
  const dqt = Uint8Array.from([0xff, 0xdb, 0, 67, 0, ...new Array(64).fill(1)]);
  const sof = Uint8Array.from([0xff, 0xc0, 0, 11, 8, 0, 16, 0, 16, 1, 1, 0x11, 0]);
  const sos = Uint8Array.from([0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 1, 2, 3, 4, 0xff, 0xd9]);
  return cat(Uint8Array.from([0xff, 0xd8]), app1, app2, dqt, sof, sos);
}
const boxB = (typeBytes, body) => { const b = cat(new Uint8Array(4), typeBytes, body); new DataView(b.buffer).setUint32(0, b.length); return b; };
const box = (type, ...kids) => boxB(ascii(type), cat(...kids));
const cbox = (t3, body) => boxB(cat(Uint8Array.from([0xa9]), ascii(t3)), body); // QuickTime '©xxx' atoms
const qtText = (s) => { const t = ascii(s), b = new Uint8Array(4 + t.length); new DataView(b.buffer).setUint16(0, t.length); b.set(t, 4); return b; };
function videoMoov() {
  const mvhd = new Uint8Array(100), dv = new DataView(mvhd.buffer);
  dv.setUint32(4, 3786825600); dv.setUint32(12, 1000); dv.setUint32(16, 5000);
  const loci = cat(new Uint8Array(4), Uint8Array.from([0x15, 0xc7]), ascii('Home\0'), Uint8Array.from([0, 0x00, 0x30, 0xd9, 0x7b, 0x00, 0x02, 0x4c, 0x9b, 0, 0, 0, 0]), ascii('Earth\0\0'));
  return box('moov', box('mvhd', mvhd),
    box('udta', cbox('xyz', qtText('+48.8584+002.2945/')), box('loci', loci), cbox('mod', qtText('Cam1'))),
    box('meta', box('ilst', box('data', new Uint8Array(8), ascii('+48.8584+002.2945+035.000/')))));
}

/* ------------------------------------------------- 1. script execution */

test("safe display URLs: SVG never gets a same-origin blob: URL, unknown types are inert, photos stay as they are", async () => {
  const { safeObjectURL, inlineSafe, inertBlob } = await import("../safety.js");
  const svg = new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><script>parent.__pwned=1</script></svg>'], { type: "image/svg+xml" });
  const u = await safeObjectURL(svg);
  assert.ok(u.startsWith("data:image/svg+xml;base64,"), "SVG shown from an opaque-origin data: URL, not blob:");
  for (const t of ["text/html", "", "application/xhtml+xml", "image/svg+xml; charset=utf-8", "text/xml", "image/x-raw", "application/octet-stream"]) {
    assert.equal(inlineSafe(t), false, t);
    const b = inertBlob(new Blob(["<html><script>1</script>"], { type: t }));
    assert.equal(b.type, t.startsWith("image/svg") ? "image/svg+xml" : "application/octet-stream", "inert: " + t);
  }
  for (const t of ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/heic", "video/mp4", "video/quicktime"]) assert.equal(inlineSafe(t), true, t);
  const html = await safeObjectURL(new Blob(["<script>1</script>"], { type: "text/html" }));
  assert.ok(html.startsWith("blob:"));
  assert.equal(resolveObjectURL(html).type, "application/octet-stream");
  const jpg = await safeObjectURL(new Blob([new Uint8Array([0xff, 0xd8])], { type: "image/jpeg" }));
  assert.equal(resolveObjectURL(jpg).type, "image/jpeg");
});

test("originals (incl. decrypted Hidden photos) are opened through safeObjectURL", () => {
  const lib = src("library.js");
  const body = lib.slice(lib.indexOf("export async function fullURL"), lib.indexOf("/* -------------------------------------------------------------- actions */"));
  assert.match(body, /safeObjectURL\(/);
  assert.doesNotMatch(body, /URL\.createObjectURL\(f\)/);
});

test("album HTML export escapes names and captions (regression)", () => {
  const html = albumHtml('<img src=x onerror=alert(1)>', [{ src: "data:image/jpeg;base64,AA==", w: 1, h: 1, caption: '"><script>alert(1)</script>' }]);
  assert.doesNotMatch(html, /<img src=x/);
  assert.doesNotMatch(html, /<script>alert/);
});

/* ------------------------------------------------------------ 2. parsers */

test("WebP with a negative chunk length does not hang parseMeta", async () => {
  const b = new Uint8Array(40); b.set(ascii("RIFF"), 0); b.set(ascii("WEBP"), 8); b.set(ascii("VP8X"), 12); b.set([0xf8, 0xff, 0xff, 0xff], 16);
  const r = finished(await isolated(`async ({ base, data }) => { const m = await import(base + "exif.js"); return m.parseMeta(data).format; }`, b), "webp");
  assert.equal(r, "webp");
});

test("EXIF: huge strings are capped, control characters removed, odd pointers ignored", () => {
  // A TIFF whose description is 200 000 characters (with a control character and markup),
  // and whose EXIF pointer is an array instead of a number.
  const long = "A".repeat(200000) + "\u0007<b>";
  const tif = new Uint8Array(8 + 30 + long.length + 1), dv = new DataView(tif.buffer);
  tif.set([0x49, 0x49, 42, 0]); dv.setUint32(4, 8, true);
  dv.setUint16(8, 2, true);
  dv.setUint16(10, 0x010e, true); dv.setUint16(12, 2, true); dv.setUint32(14, long.length + 1, true); dv.setUint32(18, 38, true);
  dv.setUint16(22, 0x8769, true); dv.setUint16(24, 4, true); dv.setUint32(26, 2, true); dv.setUint32(30, 38, true);
  tif.set(ascii(long), 38);
  const t = parseTiff(tif, 0);
  assert.ok(t.description.length <= 65536, "raw ASCII reads are capped");
  const m = parseMeta(tif);
  assert.equal(m.format, "tiff");
  assert.ok(m.exif.description.length <= 2000, "description capped");
  assert.doesNotMatch(m.exif.description, /[\u0000-\u001f\u007f]/, "control characters removed");
  assert.equal(m.gps, null);
});

test("EXIF rewriting never throws on truncated segments", () => {
  const short = [new Uint8Array(0), Uint8Array.from([0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x49, 0x49]), Uint8Array.from([0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x49, 0x49, 42, 0, 0xff, 0xff, 0xff, 0x7f])];
  for (const s of short) { assert.doesNotThrow(() => stripGps(s)); assert.doesNotThrow(() => setOrientation(s, 1)); }
});

test("remove location: GPS stored outside the EXIF segment can't survive (pointer is cut)", () => {
  for (const where of ["inside", "app2"]) {
    const jpg = gpsJpeg(where);
    assert.ok(parseMeta(jpg).gps, where + ": test file has GPS");
    const seg = exifSegment(jpg);
    const out = insertExifSegment(stripJpegMetadata(jpg), stripGps(seg));
    assert.equal(parseMeta(out).gps, null, where + ": no GPS after remove-location");
    assert.equal(parseMeta(out).orientation, 6, where + ": orientation kept");
  }
});

test("remove location: jpegWithoutGps verifies the result and falls back to a full strip", async () => {
  const { jpegWithoutGps } = await import("../exif.js");
  for (const where of ["inside", "app2"]) {
    const out = jpegWithoutGps(gpsJpeg(where));
    assert.equal(parseMeta(out).gps, null);
    assert.equal(parseMeta(out).orientation, 6);
  }
});

test("remove all: a JPEG the segment walker can't follow is never handed out with its metadata", async () => {
  const { jpegStripAll, jpegWithoutGps } = await import("../exif.js");
  const good = gpsJpeg("inside");
  const junk = cat(good.subarray(0, 2), Uint8Array.from([0x00]), good.subarray(2)); // a stray byte browsers ignore
  assert.ok(parseMeta(junk).gps, "readers still find the location");
  assert.ok(parseMeta(stripJpegMetadata(junk)).gps, "the lossless strip can't walk it (returns it unchanged)");
  assert.equal(jpegStripAll(junk), null, "so the caller must re-encode");
  assert.equal(jpegWithoutGps(junk), null);
  const ok = jpegStripAll(good);
  assert.equal(parseMeta(ok).gps, null); assert.equal(parseMeta(ok).orientation, 6);
  const rs = src("render.js");
  const fn = rs.slice(rs.indexOf("export async function originalForSharing"), rs.indexOf("async function scrubVideo"));
  assert.match(fn, /jpegStripAll\(/);
  assert.doesNotMatch(fn, /catch \{ return f; \}/, "a photo that can't be re-encoded is not shared as is");
});

test("videos: location (and on request camera) atoms are blanked in place, size unchanged", async () => {
  const { scrubMoov } = await import("../exif.js");
  const moov = videoMoov();
  assert.ok(parseMoov(moov).gps, "test video has a location");
  const r = scrubMoov(moov, { camera: true });
  assert.equal(r.bytes.length, moov.length, "same size: chunk offsets stay valid");
  assert.equal(parseMoov(r.bytes).gps, null);
  assert.ok(r.changed >= 2);
  const txt = String.fromCharCode(...r.bytes);
  assert.doesNotMatch(txt, /loci|©xyz|©mod|Cam1/);
  assert.ok(parseMoov(r.bytes).duration > 0, "duration still readable");
  // render.js no longer hands videos out untouched when location should be removed
  const rs = src("render.js");
  const fn = rs.slice(rs.indexOf("export async function originalForSharing"), rs.indexOf("export async function originalForSharing") + 1600);
  assert.doesNotMatch(fn, /metadata === "keep" \|\| item\.kind === "video"\) return f/);
  assert.match(fn, /scrubVideo|scrubMoov/);
});

test("RAW: a SubIFD list with 400 000 entries doesn't hang readIfds", async () => {
  const N = 400000, b = new Uint8Array(26 + N * 4), dv = new DataView(b.buffer);
  b.set([0x49, 0x49, 42, 0]); dv.setUint32(4, 8, true);
  dv.setUint16(8, 1, true); dv.setUint16(10, 330, true); dv.setUint16(12, 4, true); dv.setUint32(14, N, true); dv.setUint32(18, 26, true);
  for (let i = 0; i < N; i++) dv.setUint32(26 + i * 4, 8, true);
  const r = finished(await isolated(`async ({ base, data }) => { const m = await import(base + "raw.js"); return m.readIfds(data).ifds.length; }`, b, 4000), "subifd");
  assert.equal(r, 1);
});

test("RAW: the last-resort JPEG scan is linear (no quadratic walk over nested SOI markers)", async () => {
  const blk = [0xff, 0xfe, 0, 8, 0xff, 0xd8, 0xff, 0xe0, 0, 2], N = 100000, b = new Uint8Array(N * blk.length);
  for (let i = 0; i < N; i++) b.set(blk, i * blk.length);
  const r = finished(await isolated(`async ({ base, data }) => { const m = await import(base + "raw.js"); return m.findPreviews(data).length; }`, b, 4000), "scan");
  assert.equal(r, 0);
});

// LZW stream: 0, then 258..4094 (each one byte longer), then code 4094 over and over.
function lzwBomb(repeats) {
  const codes = [0]; for (let c = 258; c < 4095; c++) codes.push(c); for (let i = 0; i < repeats; i++) codes.push(4094);
  const bits = []; let next = 258, len = 9, prev = -1;
  for (const c of codes) { for (let k = len - 1; k >= 0; k--) bits.push((c >> k) & 1); if (prev >= 0 && next < 4096) next++; prev = c; if (next + 1 >= (1 << len) && len < 12) len++; }
  const out = new Uint8Array(Math.ceil(bits.length / 8)); bits.forEach((v, i) => { if (v) out[i >> 3] |= 128 >> (i & 7); });
  return out;
}
test("RAW: an LZW decompression bomb in a 16×16 TIFF stops at the image size", async () => {
  const strip = lzwBomb(1500000); // would inflate to ~5.7 GB
  const ents = [[256, 3, 16], [257, 3, 16], [258, 3, 8], [259, 3, 5], [262, 3, 1], [273, 4, 0], [277, 3, 1], [278, 3, 16], [279, 4, strip.length]];
  const ifdAt = 8, ifdSize = 2 + ents.length * 12 + 4, dataAt = ifdAt + ifdSize;
  const b = new Uint8Array(dataAt + strip.length), dv = new DataView(b.buffer);
  b.set([0x49, 0x49, 42, 0]); dv.setUint32(4, ifdAt, true); dv.setUint16(ifdAt, ents.length, true);
  ents.forEach(([tag, type, v], i) => { const e = ifdAt + 2 + i * 12; dv.setUint16(e, tag, true); dv.setUint16(e + 2, type, true); dv.setUint32(e + 4, 1, true); if (type === 3) dv.setUint16(e + 8, v, true); else dv.setUint32(e + 8, tag === 273 ? dataAt : v, true); });
  b.set(strip, dataAt);
  const r = finished(await isolated(`async ({ base, data }) => { const m = await import(base + "raw.js"); const t = m.decodeTiff(data); return t ? [t.width, t.height] : null; }`, b, 6000), "lzw bomb");
  assert.deepEqual(r, [16, 16]);
  assert.ok(lzwDecode(lzwBomb(200000), 4096).length <= 4096 + 4096, "lzwDecode honours its limit");
  assert.ok(packBitsDecode(new Uint8Array(200000).fill(0x81), 1000).length <= 1000 + 128, "packBits honours its limit");
});

test(".cube LUTs: DOMAIN lines need three numbers, entry count is capped, stored LUTs are validated", async () => {
  const lut = (head) => head + "\n" + Array.from({ length: 8 }, (_, i) => `${i & 1} ${(i >> 1) & 1} ${(i >> 2) & 1}`).join("\n");
  assert.ok(parseCube(lut("LUT_3D_SIZE 2")).size === 2);
  assert.throws(() => parseCube(lut("LUT_3D_SIZE 2\nDOMAIN_MIN 0")), /DOMAIN/);
  assert.throws(() => parseCube(lut("LUT_3D_SIZE 2\nDOMAIN_MAX 1 1")), /DOMAIN/);
  assert.throws(() => parseCube("LUT_3D_SIZE 1000\n0 0 0"), /size/i);
  const { MAX_CUBE_BYTES } = await import("../lut.js");
  assert.ok(MAX_CUBE_BYTES > 0 && MAX_CUBE_BYTES <= 128 * 1048576);
  assert.throws(() => parseCube("LUT_3D_SIZE 2\n" + "0 0 0\n".repeat(129 ** 3 + 10)), /too many|too big/i);
  assert.throws(() => parseCube("LUT_3D_SIZE 2\n" + " ".repeat(MAX_CUBE_BYTES + 1)), /too big/i);
  const ok = packLut(parseCube(lut("LUT_3D_SIZE 2")));
  assert.ok(unpackLut(ok));
  for (const bad of [{ ...ok, min: "abc" }, { ...ok, max: [0, 0, 0] }, { ...ok, size: 2.5 }, { ...ok, size: 1e9 }, { ...ok, kind: "4d" }, { ...ok, b64: "@@@" }]) assert.equal(unpackLut(bad), null, JSON.stringify(bad).slice(0, 60));
  assert.match(src("luts.js"), /MAX_CUBE_BYTES/, "importCubeFile checks the file size before reading it");
});

test("presets: malformed parts never throw, sizes are capped, no prototype pollution", () => {
  const bad = [
    { type: "freephotos-preset", look: { curves: { rgb: [5, null, "x", [0, 0], [1, 1]] } } },
    { type: "freephotos-preset", look: { curves: { rgb: null, r: [[NaN, 1], [2]] } } },
  ];
  for (const p of bad) { let got; assert.doesNotThrow(() => { got = parsePreset(JSON.stringify(p)); }); assert.ok(got && got.length === 1); }
  assert.doesNotThrow(() => normalizeRecipe({ warp: [null, 1, "a", [0]], local: [{ kind: "brush", strokes: [{ points: [null, 5, [0.1, 0.2]] }] }], curves: { g: [null] } }));
  const many = normalizeRecipe({ curves: { rgb: Array.from({ length: 5000 }, (_, i) => [i / 5000, i / 5000 * 0.9]) } });
  assert.ok(many.curves.rgb.length <= 64, "curve points capped");
  const brush = normalizeRecipe({ local: [{ kind: "brush", strokes: Array.from({ length: 2000 }, () => ({ size: 0.1, points: Array.from({ length: 6000 }, () => [0.5, 0.5]) })) }] });
  const pts = brush.local[0].strokes.reduce((s, x) => s + x.points.length, 0);
  assert.ok(pts <= 200000, "brush points capped (" + pts + ")");
  for (const c of Object.values(normalizeRecipe({ curves: { rgb: [[NaN, 1], [0.5, Infinity], [1, 1]] } }).curves || {})) for (const [x, y] of c) assert.ok(Number.isFinite(x) && Number.isFinite(y));
  // size cap
  const big = JSON.stringify({ ...makePreset("big", {}), note: "x".repeat(2 * 1048576) });
  assert.equal(parsePreset(big), null, "a 2 MB preset file is refused");
  assert.equal(presetFromCode("FP1." + "A".repeat(300000)), null, "a huge preset code is refused");
  assert.ok(presetFromCode(presetToCode(makePreset("ok", { adj: { exposure: 10 } }))));
  // prototype pollution (regression)
  parsePreset('{"type":"freephotos-preset","look":{"__proto__":{"polluted":1},"adj":{"__proto__":{"polluted":1}},"curves":{"__proto__":{"polluted":1}}}}');
  normalizeRecipe(JSON.parse('{"__proto__":{"polluted":1},"adj":{"constructor":{"prototype":{"polluted":1}}}}'));
  assert.equal(({}).polluted, undefined);
  assert.match(src("editor.js"), /MAX_PRESET_BYTES/, "the preset import checks the file size before reading it");
});

test("designs: oversize files are refused before parsing", async () => {
  const { MAX_DESIGN_BYTES } = await import("../designmath.js");
  assert.ok(MAX_DESIGN_BYTES > 0 && MAX_DESIGN_BYTES <= 16 * 1048576);
  const d = { format: "freephotos-design", w: 1080, h: 1080, layers: [{ type: "text", text: "hi" }], pad: "x".repeat(MAX_DESIGN_BYTES) };
  assert.throws(() => parseDesignFile(JSON.stringify(d)), /too big/i);
  const ok = parseDesignFile(JSON.stringify({ format: "freephotos-design", w: 1080, h: 1080, layers: [{ type: "sticker", svg: "star", color: '"><script>alert(1)</script>' }] }));
  assert.equal(ok.layers[0].color, "#ff2d55", "sticker colour can't carry markup");
  assert.match(src("design.js"), /MAX_DESIGN_BYTES/, "importDesign checks the file size before reading it");
});

test("ZIP writer refuses archives it can't describe (65 535 entries, long names) instead of writing a broken file", () => {
  const e = { name: "a.jpg", data: new Uint8Array(1) };
  assert.throws(() => zipParts(Array.from({ length: 65536 }, (_, i) => ({ ...e, name: i + ".jpg" }))), /65.?535|too many/i);
  assert.throws(() => zipParts([{ name: "é".repeat(40000), data: new Uint8Array(1) }]), /name/i);
  assert.ok(zipParts(Array.from({ length: 1000 }, (_, i) => ({ ...e, name: i + ".jpg" }))).length > 0);
  const names = uniqueNames(Array.from({ length: 30000 }, () => "a.jpg"));
  assert.equal(new Set(names.map((n) => n.toLowerCase())).size, 30000);
  assert.equal(names[1], "a (2).jpg");
  for (const f of ["libraryui.js", "batchexport.js", "social.js"]) assert.match(src(f), /ZIP_MAX_ENTRIES/, f + " splits before the entry limit");
});

/* ------------------------------------------------------------------ fuzz */

test("fuzz: random and corrupted files never hang or throw uncaught", async () => {
  const seeds = {
    jpeg: gpsJpeg("inside"), jpeg2: gpsJpeg("app2"),
    png: cat(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), Uint8Array.from([0, 0, 0, 13]), ascii("IHDR"), new Uint8Array([0, 0, 0, 4, 0, 0, 0, 4, 8, 6, 0, 0, 0]), new Uint8Array(4), Uint8Array.from([0, 0, 0, 0]), ascii("IEND"), new Uint8Array(4)),
    webp: (() => { const b = new Uint8Array(60); b.set(ascii("RIFF"), 0); b.set(ascii("WEBP"), 8); b.set(ascii("VP8X"), 12); b[16] = 10; b.set(ascii("EXIF"), 30); b[34] = 20; return b; })(),
    tiff: (() => { const b = new Uint8Array(200), dv = new DataView(b.buffer); b.set([0x49, 0x49, 42, 0]); dv.setUint32(4, 8, true); dv.setUint16(8, 6, true); [[256, 3, 4], [257, 3, 4], [258, 3, 8], [262, 3, 2], [273, 4, 100], [277, 3, 3]].forEach(([t, ty, v], i) => { const e = 10 + i * 12; dv.setUint16(e, t, true); dv.setUint16(e + 2, ty, true); dv.setUint32(e + 4, 1, true); dv.setUint32(e + 8, v, true); }); return b; })(),
    moov: videoMoov(),
  };
  const r = finished(await isolated(`async ({ base, data }) => {
    const ex = await import(base + "exif.js"), raw = await import(base + "raw.js"), lut = await import(base + "lut.js"), rc = await import(base + "recipe.js"), dm = await import(base + "designmath.js");
    let s = 12345; const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
    const mutate = (b) => { const o = b.slice(0, Math.max(1, Math.floor(b.length * (rnd() < 0.2 ? rnd() : 1)))); const n = 1 + Math.floor(rnd() * 8);
      for (let k = 0; k < n; k++) { const i = Math.floor(rnd() * o.length); const m = rnd(); if (m < 0.4) o[i] = Math.floor(rnd() * 256); else if (m < 0.6) o[i] = 0xff; else if (m < 0.8) { for (let j = 0; j < 4 && i + j < o.length; j++) o[i + j] = rnd() < 0.5 ? 0xff : 0x80; } else o[i] = 0; }
      return o; };
    const errors = [];
    const must = (name, fn) => { try { fn(); } catch (e) { errors.push(name + ": " + (e && e.message)); } };
    const seeds = Object.values(data);
    for (let it = 0; it < 1500; it++) {
      const b = it % 5 === 0 ? Uint8Array.from({ length: Math.floor(rnd() * 600) }, () => Math.floor(rnd() * 256)) : mutate(seeds[it % seeds.length]);
      must("sniff", () => ex.sniff(b)); must("parseMeta", () => ex.parseMeta(b)); must("parseTiff", () => ex.parseTiff(b, 0));
      must("stripJpeg", () => ex.stripJpegMetadata(b)); must("stripPng", () => ex.stripPngMetadata(b)); must("hasXmp", () => ex.hasXmp(b));
      must("exifSegment", () => { const sg = ex.exifSegment(b); if (sg) { ex.stripGps(sg); ex.setOrientation(sg, 1); ex.insertExifSegment(b, sg); } });
      must("stripGps", () => ex.stripGps(b)); must("setOrientation", () => ex.setOrientation(b, 1)); must("jpegWithoutGps", () => ex.jpegWithoutGps(b));
      must("parseMoov", () => ex.parseMoov(b)); must("findBox", () => ex.findBox(b, "moov")); must("scrubMoov", () => ex.scrubMoov(b, { camera: true }));
      must("rawImage", () => raw.rawImage(b, { maxSide: 64 })); must("findPreviews", () => raw.findPreviews(b)); must("readIfds", () => raw.readIfds(b));
      must("decodeTiff", () => raw.decodeTiff(b, { maxSide: 64 })); must("tiffOrientation", () => raw.tiffOrientation(b));
      must("lzw", () => raw.lzwDecode(b, 1 << 16)); must("packBits", () => raw.packBitsDecode(b, 1 << 16));
      const text = String.fromCharCode(...b.subarray(0, 400));
      must("parseCube", () => { try { lut.parseCube(text); } catch (e) { if (!(e instanceof Error) || !e.message) throw e; } });
      must("parsePreset", () => rc.parsePreset(text)); must("presetFromCode", () => rc.presetFromCode("FP1." + text.replace(/[^A-Za-z0-9_-]/g, "")));
      must("parseDesign", () => { try { dm.parseDesignFile(text); } catch (e) { if (!(e instanceof Error) || !e.message) throw e; } });
    }
    // random JSON-like recipes / presets / designs
    const keys = ["adj", "curves", "rgb", "r", "hsl", "local", "kind", "brush", "strokes", "points", "warp", "overlays", "type", "lut", "id", "levels", "fx", "liquify", "pts", "m", "optics", "split", "crop", "filter", "layers", "w", "h", "text", "svg", "color", "src", "__proto__", "constructor", "look"];
    const val = (d) => { const m = rnd(); if (d > 4 || m < 0.3) return [0, 1, -1, 0.5, NaN, 1e308, "x", null, true, "brush", "radial", "text", "sticker"][Math.floor(rnd() * 13)];
      if (m < 0.6) return Array.from({ length: Math.floor(rnd() * 5) }, () => val(d + 1));
      const o = {}; for (let k = 0; k < 1 + rnd() * 5; k++) o[keys[Math.floor(rnd() * keys.length)]] = val(d + 1); return o; };
    for (let it = 0; it < 3000; it++) {
      const v = val(0);
      must("normalizeRecipe", () => rc.normalizeRecipe(v));
      must("pickCopyable", () => rc.pickCopyable(v));
      must("parsePreset obj", () => rc.parsePreset(JSON.stringify({ type: "freephotos-preset", look: v })));
      must("design", () => { try { dm.parseDesignFile(JSON.stringify({ format: "freephotos-design", w: 100, h: 100, layers: [v, v] })); } catch (e) { if (!(e instanceof Error) || !e.message) throw e; } });
    }
    return { errors: [...new Set(errors)].slice(0, 20), polluted: ({}).polluted };
  }`, seeds, 60000), "fuzz");
  assert.deepEqual(r.errors, [], "parsers threw:\n" + r.errors.join("\n"));
  assert.equal(r.polluted, undefined);
});

/* --------------------------------------------------------------- privacy */

test("sharing uses the 'when sharing' setting (it was ignored: shares followed the export setting)", () => {
  assert.match(src("store.js"), /get shareMetadata\(\)\s*\{\s*return store\.get\("shareMetadata", "strip"\)/);
  const share = src("share.js");
  const shareItems = share.slice(share.indexOf("export async function shareItems"), share.indexOf("async function saveFiles"));
  assert.match(shareItems, /(fileFor\(it|filesFor\(items), \{ metadata: prefs\.shareMetadata \}\)/);
  const msg = share.slice(share.indexOf("export async function messengerItem("), share.indexOf("export async function shareBlob"));
  assert.match(msg, /prefs\.shareMetadata/);
});

test("no file names or other metadata in URLs or console logs", () => {
  const share = src("share.js");
  for (const m of share.matchAll(/sendToMessenger\(\{[^)]*\}\)/g)) assert.doesNotMatch(m[0], /\.name|item\.|f \?/, "messenger link text carries no file name: " + m[0]);
  const viewer = src("viewer.js");
  const ml = viewer.slice(viewer.indexOf("export function mapsLink"), viewer.indexOf("export function mapsLink") + 300);
  assert.doesNotMatch(ml, /encodeURIComponent\(name\)|\$\{name\}/, "map link carries no file name");
  for (const f of readdirSync(new URL("../", import.meta.url)).filter((n) => n.endsWith(".js"))) {
    for (const m of src(f).matchAll(/console\.(log|info|warn|error|debug)\(([^;]*)\)/g)) assert.doesNotMatch(m[2], /\b(it|item|file|f|blob|p|l|d)\.name\b|\.gps|\.exif|\.path\b|caption|\.note\b/, `${f}: ${m[0].slice(0, 120)}`);
  }
});

test("the only network requests are map tiles (no referrer); photos never travel", () => {
  const hosts = new Set();
  for (const f of readdirSync(new URL("../", import.meta.url)).filter((n) => n.endsWith(".js") && n !== "sw.js")) {
    const s = src(f);
    for (const m of s.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) hosts.add(m[1]);
    assert.doesNotMatch(s, /\bfetch\(|sendBeacon|XMLHttpRequest|new WebSocket|EventSource/, f + " makes no network calls");
    for (const line of s.split("\n").filter((l) => l.includes("https://tile.openstreetmap.org/${"))) assert.match(line, /referrerpolicy: "no-referrer"/, f);
  }
  assert.deepEqual([...hosts].filter((x) => !/^(tile\.openstreetmap\.org|www\.openstreetmap\.org|www\.w3\.org|ns\.adobe\.com)$/.test(x)), []);
});

void sniff; void findBox; void rawImage; void findPreviews; void readIfds; void tiffOrientation;
