// Quality round 5: known-answer and robustness tests for the files, PDF,
// media, image and maker tools' pure helpers.
import test from "node:test";
import assert from "node:assert/strict";
import { crc32, makeZip, readZip, entryData, dosDateTime, fromDos } from "../lib/zip.js";
import { PDFDoc, PDFWriter, Dict, Name, Stream, buildPDF, imagesToPDF, parseRanges, pdfString, decodePdfString } from "../lib/pdf.js";
import { textToPDF, extractText, imposePDF, imposeLayout, cropPDF, pdfDetails, pageBox, bookletOrder } from "../lib/pdf3.js";
import { readExif, stripMetadata } from "../lib/exif.js";
import * as F from "../lib/files3.js";
import { parseTime, formatTime, parseSubs, toSRT, toVTT, shift, stretch, sync, tidy } from "../lib/subs.js";
import { makeICO, readICO } from "../lib/ico.js";
import { medianCut, mapToPalette, nearest, hex } from "../lib/quantize.js";
import { lzwEncode, lzwDecode, encodeGIF, decodeGIF } from "../lib/gif.js";
import * as I from "../lib/image3.js";
import * as M from "../lib/make4.js";
import { md5 } from "../lib/md5.js";
import { parseCSV, csvToJSON, jsonToCSV } from "../lib/text.js";

const enc = new TextEncoder();
const latin = (u8) => { let s = ""; for (const c of u8) s += String.fromCharCode(c); return s; };
const A = (s) => [...s].map((c) => c.charCodeAt(0));
const pad = (arr, n = 64) => { const u = new Uint8Array(Math.max(n, arr.length)); u.set(arr); return u; };

/* ------------------------------------------------------------------ ZIP */
test("CRC-32 known answers", () => {
  assert.equal(crc32(enc.encode("123456789")).toString(16), "cbf43926");
  assert.equal(crc32(new Uint8Array(0)), 0);
  assert.equal(crc32(enc.encode("The quick brown fox jumps over the lazy dog")).toString(16), "414fa339");
  // incremental
  assert.equal(crc32(enc.encode("6789"), crc32(enc.encode("12345"))).toString(16), "cbf43926");
});
test("ZIP store: exact layout, UTF-8 flag, duplicate names, round trip", async () => {
  const z = await makeZip([{ name: "héllo.txt", data: "hi", date: new Date(2020, 0, 2, 3, 4, 6) }, { name: "héllo.txt", data: "again" }, { name: "dir/" }], { level: "store" });
  assert.deepEqual([...z.subarray(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
  assert.equal(z[6] | (z[7] << 8), 0x0800, "UTF-8 name flag");
  const list = readZip(z);
  assert.deepEqual(list.map((e) => e.name), ["héllo.txt", "héllo (2).txt", "dir/"]);
  assert.equal(list[2].dir, true);
  assert.equal(latin(await entryData(z, list[0])), "hi");
  assert.equal(new TextDecoder().decode(await entryData(z, list[1])), "again");
  assert.equal(list[0].date.getTime(), new Date(2020, 0, 2, 3, 4, 6).getTime());
  // End of central directory: entries and offsets agree.
  const dv = new DataView(z.buffer), e = z.length - 22;
  assert.equal(dv.getUint32(e, true), 0x06054b50);
  assert.equal(dv.getUint16(e + 10, true), 3);
  assert.equal(dv.getUint32(e + 16, true) + dv.getUint32(e + 12, true), e);
});
test("ZIP deflate round trip and damage detection", async () => {
  const text = "abc ".repeat(5000);
  const z = await makeZip([{ name: "a.txt", data: text }]);
  const [e] = readZip(z);
  assert.equal(e.method, 8);
  assert.ok(e.csize < e.size);
  assert.equal(new TextDecoder().decode(await entryData(z, e)), text);
  const bad = z.slice(); bad[40] ^= 0xff;
  await assert.rejects(entryData(bad, e));
  assert.throws(() => readZip(new Uint8Array(0)), /ZIP/);
  assert.throws(() => readZip(enc.encode("PK not really a zip")), /ZIP/);
});
test("ZIP: empty archive and truncated entries fail politely", async () => {
  const z = await makeZip([]);
  assert.equal(z.length, 22);
  assert.deepEqual(readZip(z), []);
  const z2 = await makeZip([{ name: "a.txt", data: "hello" }], { level: "store" });
  const e = readZip(z2)[0];
  await assert.rejects(entryData(z2.subarray(0, 10), e), (err) => /damaged|ZIP/i.test(err.message));
});
test("DOS dates clamp before 1980", () => {
  const { date } = dosDateTime(new Date(1970, 0, 1));
  assert.equal(fromDos(date, 0).getFullYear(), 1980);
});

/* ------------------------------------------------------------------ PDF */
test("PDF writer: xref offsets point at each object", async () => {
  const { bytes } = await textToPDF("one\ftwo", { title: "Ünïcode ✓ 😀" });
  const s = latin(bytes);
  const sx = +/startxref\s+(\d+)/.exec(s)[1];
  assert.equal(s.slice(sx, sx + 4), "xref");
  const rows = s.slice(sx).split("\n").slice(3).filter((l) => / n $/.test(l));
  rows.forEach((r, i) => { const off = +r.slice(0, 10); assert.equal(s.slice(off, off + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`); });
  const doc = await PDFDoc.load(bytes);
  assert.equal(doc.pages.length, 2);
  assert.equal(doc.info().Title, "Ünïcode ✓ 😀");
  // Copying pages through buildPDF keeps them.
  const again = await PDFDoc.load(buildPDF([{ doc, index: 1 }, { doc, index: 0 }]));
  assert.equal(again.pages.length, 2);
});
test("pdfString keeps characters outside the BMP", () => {
  assert.equal(decodePdfString(pdfString("Hi 😀").bytes), "Hi 😀");
  assert.equal(decodePdfString(pdfString("plain").bytes), "plain");
});
test("page ranges", () => {
  assert.deepEqual(parseRanges("1-3, 5", 6), [0, 1, 2, 4]);
  assert.deepEqual(parseRanges("1 - 3", 6), [0, 1, 2]);
  assert.deepEqual(parseRanges("4-", 6), [3, 4, 5]);
  assert.deepEqual(parseRanges("-2", 6), [0, 1]);
  assert.deepEqual(parseRanges("2–4", 6), [1, 2, 3]);
  assert.deepEqual(parseRanges("", 6), []);
  assert.throws(() => parseRanges("7", 6), /page 7/);
  assert.throws(() => parseRanges("abc", 6));
  assert.throws(() => parseRanges("5-3", 6));
});
test("PDF reader rejects non-PDFs and empty files with a message", async () => {
  await assert.rejects(PDFDoc.load(new Uint8Array(0)), /isn't a PDF/);
  await assert.rejects(PDFDoc.load(enc.encode("hello")), /isn't a PDF/);
  await assert.rejects(PDFDoc.load(enc.encode("%PDF-1.4\n%%EOF")), /pages/);
});
test("text PDF → n-up → crop keeps page counts and boxes", async () => {
  const { bytes, pages } = await textToPDF(Array.from({ length: 150 }, (_, i) => "Row " + i).join("\n"));
  const doc = await PDFDoc.load(bytes);
  assert.equal(doc.pages.length, pages);
  const all = (await extractText(doc)).join("\n");
  assert.match(all, /Row 0\b/); assert.match(all, /Row 149/);
  const d = pdfDetails(doc);
  assert.equal(d.pages.length, pages);
  const nup = await PDFDoc.load(await imposePDF(doc, imposeLayout(doc, { mode: "nup", perSheet: 4 })));
  assert.equal(nup.pages.length, Math.ceil(pages / 4));
  const cropped = await PDFDoc.load(await cropPDF(doc, { top: 36, right: 36, bottom: 36, left: 36 }, [0]));
  assert.equal(cropped.pages.length, pages);
  assert.equal(Math.round(cropped.pageInfo(0).width), Math.round(doc.pageInfo(0).width) - 72);
  assert.deepEqual(bookletOrder(2), [0, 1, 2, 0]);
});

/* ----------------------------------------------------------------- EXIF */
// Build a minimal JPEG with an EXIF block: Orientation 6, GPS 51°30'0" N, 0°7'30" W, altitude 20 m below sea level.
function exifJpeg(le = true) {
  const t = [];
  const u16 = (v) => (le ? [v & 255, v >> 8] : [v >> 8, v & 255]);
  const u32 = (v) => (le ? [v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24] : [v >>> 24, (v >> 16) & 255, (v >> 8) & 255, v & 255]);
  // TIFF header
  t.push(...(le ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8));
  // IFD0 at 8: 2 entries (Orientation, GPS pointer)
  const ifd0 = 8, gpsOff = ifd0 + 2 + 2 * 12 + 4;
  t.push(...u16(2));
  t.push(...u16(0x0112), ...u16(3), ...u32(1), ...u16(6), 0, 0);
  t.push(...u16(0x8825), ...u16(4), ...u32(1), ...u32(gpsOff));
  t.push(...u32(0));
  // GPS IFD: 6 entries
  const n = 6, dataOff = gpsOff + 2 + n * 12 + 4;
  const rat = (a, b) => [...u32(a), ...u32(b)];
  const latData = [...rat(51, 1), ...rat(30, 1), ...rat(0, 1)], lonData = [...rat(0, 1), ...rat(7, 1), ...rat(30, 1)], altData = rat(40, 2);
  t.push(...u16(n));
  t.push(...u16(1), ...u16(2), ...u32(2), 0x4e, 0, 0, 0);
  t.push(...u16(2), ...u16(5), ...u32(3), ...u32(dataOff));
  t.push(...u16(3), ...u16(2), ...u32(2), 0x57, 0, 0, 0);
  t.push(...u16(4), ...u16(5), ...u32(3), ...u32(dataOff + 24));
  t.push(...u16(5), ...u16(1), ...u32(1), 1, 0, 0, 0);
  t.push(...u16(6), ...u16(5), ...u32(1), ...u32(dataOff + 48));
  t.push(...u32(0));
  t.push(...latData, ...lonData, ...altData);
  const payload = [...A("Exif\0\0"), ...t];
  const len = payload.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, len >> 8, len & 255, ...payload, 0xff, 0xfe, 0, 6, ...A("hey!"), 0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]);
}
test("EXIF orientation and GPS (S/W signs) in both byte orders", () => {
  for (const le of [true, false]) {
    const r = readExif(exifJpeg(le));
    assert.equal(r.type, "jpeg");
    assert.equal(r.tags.Orientation, 6);
    assert.ok(Math.abs(r.gps.lat - 51.5) < 1e-9);
    assert.ok(Math.abs(r.gps.lon - -0.125) < 1e-9);
    assert.equal(r.gps.alt, -20);
    assert.ok(r.blocks.some((b) => b.kind === "Comment" && b.text === "hey!"));
  }
});
test("EXIF strip removes metadata and keeps image data", () => {
  const src = exifJpeg();
  const out = stripMetadata(src);
  const r = readExif(out);
  assert.equal(r.gps, null);
  assert.deepEqual(r.tags, {});
  assert.deepEqual([...out.subarray(-7)], [0xda, 0, 2, 1, 2, 3, 0xff].slice(0, 7).length ? [...src.subarray(-7)] : []);
});
test("EXIF reader survives garbage, truncation and empty input", () => {
  assert.doesNotThrow(() => readExif(new Uint8Array(0)));
  const j = exifJpeg();
  for (let n = 0; n < j.length; n += 7) assert.doesNotThrow(() => readExif(j.subarray(0, n)));
  assert.doesNotThrow(() => readExif(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 0, 0xff, 0xe1, 0, 1])));
  assert.doesNotThrow(() => readExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0xff, 0xff, 0xff, 0xff, 1, 2, 3, 4])));
  assert.doesNotThrow(() => stripMetadata(j.subarray(0, 20)));
});

/* ------------------------------------------------------- file hashes, CSV */
test("MD5 known vectors", () => {
  assert.equal(md5(new Uint8Array(0)), "d41d8cd98f00b204e9800998ecf8427e");
  assert.equal(md5(enc.encode("abc")), "900150983cd24fb0d6963f7d28e17f72");
  assert.equal(md5(enc.encode("The quick brown fox jumps over the lazy dog")), "9e107d9d372bb6826bd81d3542a419d6");
});
test("CSV quoting, CRLF and JSON round trip", () => {
  assert.deepEqual(parseCSV('a,b\r\n"x, y","he said ""hi"""\r\n1,2'), [["a", "b"], ["x, y", 'he said "hi"'], ["1", "2"]]);
  assert.deepEqual(parseCSV('a,"line\nbreak"'), [["a", "line\nbreak"]]);
  const rows = [{ name: "Ann, B", n: 3, ok: true }, { name: 'Q "x"', n: -1.5, ok: false }];
  assert.deepEqual(csvToJSON(jsonToCSV(rows)), rows);
});

/* ------------------------------------------------------------ file type */
test("file type magic numbers", () => {
  const cases = [
    [[0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10], "png"], [[0xff, 0xd8, 0xff, 0xe0], "jpg"], [A("%PDF-1.7"), "pdf"],
    [[0x50, 0x4b, 3, 4], "zip"], [A("GIF89a"), "gif"], [[...A("RIFF"), 0, 0, 0, 0, ...A("WEBP")], "webp"],
    [[0, 0, 0, 0x18, ...A("ftypmp42")], "mp4"], [[0, 0, 0, 0x18, ...A("ftypisom")], "mp4"], [[0, 0, 0, 0x18, ...A("ftypheic")], "heic"],
    [[0x1f, 0x8b, 8], "gz"], [A("OggS"), "ogg"], [A("fLaC"), "flac"], [[0x1a, 0x45, 0xdf, 0xa3], "mkv"],
  ];
  for (const [b, ext] of cases) assert.equal(F.detectType(pad(b)).ext, ext, ext);
  assert.equal(F.detectType(new Uint8Array(0)).name, "Unknown");
  assert.equal(F.detectType(enc.encode("just some words\n")).ext, "txt");
  assert.equal(F.detectType(pad([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), null, "x.jpg").match, false);
  assert.equal(F.detectType(pad([0xff, 0xd8, 0xff, 0xe0]), null, "x.JPEG").match, true);
  assert.doesNotMatch(F.detectType(pad(A("glTF"))).name, /\?/);
});
test("hex rows, offsets and byte search", () => {
  const r = F.hexRow(enc.encode("Hi\n"), 0x1a, 4);
  assert.deepEqual(r, { off: "0000001A", hex: ["48", "69", "0A", "  "], ascii: "Hi. " });
  assert.equal(F.parseOffset("0x1A0"), 416); assert.equal(F.parseOffset("1A0h"), 416); assert.equal(F.parseOffset("416"), 416);
  assert.ok(Number.isNaN(F.parseOffset("zz")));
  assert.equal(F.findBytes(enc.encode("abcABC"), [...enc.encode("abc")], 1, true), 3);
  assert.equal(F.parseHexBytes("4"), null);
});
test("base64 file round trip and bad input", () => {
  const bytes = new Uint8Array(70000).map((_, i) => (i * 31) & 255);
  assert.deepEqual(F.base64ToBytes(F.bytesToBase64(bytes, 76)).bytes, bytes);
  assert.equal(F.bytesToBase64(enc.encode("Man")), "TWFu");
  assert.deepEqual(F.base64ToBytes("data:text/plain;base64,SGk=").bytes, enc.encode("Hi"));
  assert.throws(() => F.base64ToBytes("@@@"), /Base64/);
  assert.throws(() => F.base64ToBytes("data:text/plain,%E0%A4%A"), /data/i);
});
test("split plan and join sizes", () => {
  const plan = F.splitPlan(10_000_001, 1_000_000);
  assert.equal(plan.length, 11);
  assert.equal(plan.at(-1).end - plan.at(-1).start, 1);
  assert.equal(plan.reduce((a, p) => a + p.end - p.start, 0), 10_000_001);
  assert.equal(F.splitPlan(0, 10).length, 1);
  assert.throws(() => F.splitPlan(10, 0));
  assert.throws(() => F.splitPlan(10, NaN));
  assert.deepEqual(F.sortParts(["a.bin.010", "a.bin.002", "a.bin.001"]), ["a.bin.001", "a.bin.002", "a.bin.010"]);
  assert.equal(F.joinedName("movie.mp4.001"), "movie.mp4");
});
test("text encodings with and without BOMs", () => {
  assert.equal(F.guessEncoding(new Uint8Array([0xef, 0xbb, 0xbf, 0x41])).encoding, "utf-8");
  assert.equal(F.guessEncoding(F.encodeText("Hello there", "utf-16le", true)).encoding, "utf-16le");
  assert.equal(F.guessEncoding(F.encodeText("Hello there", "utf-16be", true)).encoding, "utf-16be");
  assert.equal(F.guessEncoding(F.encodeText("Hello there", "utf-16le")).encoding, "utf-16le");
  assert.equal(F.guessEncoding(F.encodeText("Hello there", "utf-16be")).encoding, "utf-16be");
  assert.equal(F.guessEncoding(new Uint8Array([0x63, 0x61, 0x66, 0xe9])).encoding, "windows-1252");
  assert.equal(F.guessEncoding(enc.encode("café")).encoding, "utf-8");
  assert.equal(new TextDecoder("utf-16le").decode(F.encodeText("😀", "utf-16le")), "😀");
});
test("duplicates and folder sizes", () => {
  assert.deepEqual(F.sameSizeGroups([5, 0, 5, 0, 7]), [[0, 2]]);
  assert.deepEqual(F.groupByHash([[0, "a"], [1, "b"], [2, "a"]]), [[0, 2]]);
  const t = F.buildTree([{ path: "top/a/x.txt", size: 10 }, { path: "top/b.txt", size: 5 }]);
  assert.equal(t.name, "top"); assert.equal(t.size, 15); assert.equal(t.dirs.get("a").size, 10);
  assert.deepEqual(F.byExtension([{ path: "a.TXT", size: 1 }, { path: "b.txt", size: 2 }, { path: "c", size: 4 }]).map((x) => [x.ext, x.size]), [["(none)", 4], ["txt", 3]]);
});

/* ------------------------------------------------------------ subtitles */
test("subtitle times: comma or dot, hours optional, negative shift clamps", () => {
  assert.equal(parseTime("01:02:03,456"), 3723456);
  assert.equal(parseTime("02:03.456"), 123456);
  assert.equal(parseTime("1:02:03.4"), 3723400);
  assert.ok(Number.isNaN(parseTime("abc")));
  assert.equal(formatTime(3723456), "01:02:03,456");
  assert.equal(formatTime(3723456, { sep: "." }), "01:02:03.456");
  const cues = [{ start: 1000, end: 2000, text: "a" }];
  assert.deepEqual(shift(cues, -1500), [{ start: 0, end: 500, text: "a" }]);
  assert.deepEqual(stretch([{ start: 25000, end: 50000, text: "x" }], 23.976 / 25), [{ start: 23976, end: 47952, text: "x" }]);
  assert.deepEqual(sync([{ start: 1000, end: 3000, text: "x" }], 1000, 2000, 3000, 6000), [{ start: 2000, end: 6000, text: "x" }]);
});
test("SRT ⇄ VTT round trip", () => {
  const srt = "1\r\n00:00:01,000 --> 00:00:02,500\r\nHello\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\n<i>World</i>\r\n";
  const p = parseSubs("﻿" + srt);
  assert.equal(p.format, "srt"); assert.equal(p.cues.length, 2);
  const vtt = toVTT(p.cues);
  assert.match(vtt, /^WEBVTT\n\n00:00:01\.000 --> 00:00:02\.500\nHello/);
  assert.deepEqual(parseSubs(vtt).cues.map((c) => [c.start, c.end, c.text]), p.cues.map((c) => [c.start, c.end, c.text]));
  assert.equal(toSRT(parseSubs(vtt).cues), srt.replace(/\r\n/g, "\n"));
  assert.deepEqual(parseSubs("").cues, []);
  assert.deepEqual(parseSubs("garbage\n\nmore --> junk").cues, []);
  assert.equal(tidy([{ start: 0, end: 5000, text: "a" }, { start: 1000, end: 2000, text: "b" }])[0].end, 999);
});

/* ------------------------------------------------------- ICO, palette, GIF */
test("ICO header", () => {
  const ico = makeICO([{ size: 256, png: new Uint8Array(10) }, { size: 16, png: new Uint8Array(3) }]);
  assert.deepEqual([...ico.subarray(0, 6)], [0, 0, 1, 0, 2, 0]);
  assert.deepEqual(readICO(ico), [{ size: 16, bytes: 3, offset: 38 }, { size: 256, bytes: 10, offset: 41 }]);
  assert.throws(() => makeICO([{ size: 300, png: new Uint8Array(1) }]));
});
test("palette quantization", () => {
  const px = new Uint8ClampedArray([255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 255, 255, 0, 0, 0, 0]);
  const pal = medianCut(px, 4);
  assert.equal(pal.length, 2);
  assert.deepEqual([pal[0].r, pal[0].g, pal[0].b], [255, 0, 0]);
  assert.ok(Math.abs(pal[0].share - 2 / 3) < 1e-9);
  assert.equal(hex(pal[1]).toLowerCase(), "#0000ff");
  assert.deepEqual(medianCut(new Uint8ClampedArray(0), 8), []);
});
test("GIF LZW and encode/decode round trip", () => {
  const data = new Uint8Array(5000).map((_, i) => (i * 7) % 13);
  assert.deepEqual(lzwDecode(4, lzwEncode(4, data), data.length), data);
  const w = 3, hh = 2, pal = [{ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }, { r: 255, g: 0, b: 0 }, { r: 0, g: 255, b: 0 }];
  const gif = encodeGIF({ width: w, height: hh, frames: [{ indices: new Uint8Array([0, 1, 2, 3, 2, 1]), palette: pal, delay: 100 }] });
  assert.equal(latin(gif.subarray(0, 6)), "GIF89a");
  const d = decodeGIF(gif);
  assert.equal(d.width, 3); assert.equal(d.frames.length, 1);
  assert.throws(() => decodeGIF(new Uint8Array(0)));
  assert.throws(() => decodeGIF(gif.subarray(0, 20)));
});

/* ---------------------------------------------------------------- image3 */
test("image3 helpers: CVD keeps grey, grid tiles exactly, diff counts", () => {
  for (const kind of Object.keys(I.CVD)) {
    const out = I.simulateColor([128, 128, 128], kind);
    for (const c of out) assert.ok(Math.abs(c - 128) <= 1, kind);
  }
  const rects = I.gridRects(1001, 333, 3, 4);
  assert.equal(rects.length, 12);
  assert.equal(rects.reduce((a, r) => a + r.w * r.h, 0), 1001 * 333);
  const a = new Uint8ClampedArray([0, 0, 0, 255, 10, 10, 10, 255]), b = new Uint8ClampedArray([0, 0, 0, 255, 200, 10, 10, 255]);
  const d = I.diffPixels(a, b, 16, new Uint8ClampedArray(8));
  assert.deepEqual(d, { count: 1, total: 2, percent: 50 });
  assert.equal(I.diffPixels(new Uint8ClampedArray(0), new Uint8ClampedArray(0)).percent, 0);
});

/* ----------------------------------------------------------------- make4 */
test("make4 helpers: avatars deterministic, initials, symmetry", () => {
  assert.equal(M.avatarSVG("Ada Lovelace"), M.avatarSVG("Ada Lovelace"));
  assert.equal(M.initials("ada lovelace"), "AL");
  assert.equal(M.initials(""), "?");
  assert.equal(M.hueFor("x"), M.hueFor("x"));
  assert.equal(M.symmetryPoints(10, 10, 100, 100, 4).length, 8);
  assert.equal(M.symmetryPoints(10, 10, 100, 100, 4, false).length, 4);
  for (const p of M.symmetryPoints(10, 0, 100, 100, 6)) assert.ok(Math.abs(Math.hypot(p[0] - 100, p[1] - 100) - Math.hypot(-90, -100)) < 1e-9);
  assert.deepEqual(M.resizeGrid(["a", "b", "c", "d"], 2, 2, 3, 1), ["a", "b", ""]);
  assert.deepEqual(M.mirrorGridH(["a", "b", "c", "d"], 2, 2), ["b", "a", "d", "c"]);
  assert.deepEqual(M.floodFill(["", "", "x", ""], 2, 2, 0, 0, "y"), ["y", "y", "x", "y"]);
  assert.equal(M.gridToSVG(["#f00", "#f00", "", "#00f"], 2, 2).match(/<rect/g).length, 2);
  for (const k of M.PATTERNS) { const s = M.patternSVG(k); assert.ok(s.startsWith("<svg") && s.endsWith("</svg>"), k); }
});

/* ------------------------------------------------------- robustness */
test("canvas sizes are capped to what browsers can allocate", () => {
  assert.deepEqual(I.fitCanvasSize(800, 600), { w: 800, h: 600, scale: 1, capped: false });
  const a = I.fitCanvasSize(40000, 1000);
  assert.ok(a.capped); assert.equal(a.w, 16384); assert.equal(a.h, Math.floor(1000 * 16384 / 40000));
  const b = I.fitCanvasSize(12000, 12000);
  assert.ok(b.w * b.h <= I.MAX_CANVAS_AREA); assert.equal(b.w, b.h);
  for (const bad of [[0, 5], [NaN, 5], [-3, 4], [Infinity, 2]]) assert.deepEqual(I.fitCanvasSize(...bad), { w: 1, h: 1, scale: 0, capped: true });
});
test("friendly error messages", () => {
  assert.match(F.friendlyError(new RangeError("Invalid array length")), /too big/);
  assert.match(F.friendlyError(new RangeError("Offset is outside the bounds of the DataView")), /damaged/);
  assert.match(F.friendlyError(new TypeError("Cannot read properties of null (reading 'x')")), /went wrong/);
  assert.equal(F.friendlyError(new Error("That isn't a PDF file.")), "That isn't a PDF file.");
  assert.match(F.friendlyError(null), /went wrong/);
  assert.match(F.friendlyError(Object.assign(new Error("x"), { name: "QuotaExceededError" })), /storage/);
});
test("GIF decoder refuses giant animations before running out of memory", () => {
  const pal = [{ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }];
  const frames = Array.from({ length: 5 }, () => ({ indices: new Uint8Array(100 * 100), palette: pal, delay: 50 }));
  const gif = encodeGIF({ width: 100, height: 100, frames });
  assert.equal(decodeGIF(gif).frames.length, 5);
  assert.throws(() => decodeGIF(gif, { maxPixels: 30000 }), /too large/);
});
test("split plans use whole bytes", () => {
  const p = F.splitPlan(1000, 307.2);
  assert.ok(p.every((x) => Number.isInteger(x.start) && Number.isInteger(x.end)));
  assert.equal(p.length, Math.ceil(1000 / 307));
  assert.throws(() => F.splitPlan(10, 0.5), /part size/);
});
