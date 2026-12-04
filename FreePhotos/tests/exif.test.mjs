// EXIF / metadata tests with tiny synthetic files built byte by byte.
// Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMeta, parseTiff, sniff, stripJpegMetadata, exifSegment, insertExifSegment, setOrientation, stripGps, stripPngMetadata, parseMoov, cameraName, shutterText, exposureLine, concat } from "../exif.js";

// --- a tiny TIFF/EXIF writer (test helper) -------------------------------
// entries: [tag, type, value]; value: string (ASCII), number, number[] (SHORT/LONG), or [[n,d],...] (RATIONAL)
function buildTiff({ ifd0 = [], exif = [], gps = [] }, le = true) {
  const parts = [];
  const head = new Uint8Array(8);
  const dvh = new DataView(head.buffer);
  head.set(le ? [0x49, 0x49] : [0x4d, 0x4d]);
  dvh.setUint16(2, 42, le); dvh.setUint32(4, 8, le);
  // Layout: header | IFD0 | ExifIFD | GPSIFD | data
  const ifds = [ifd0.slice(), exif, gps];
  if (exif.length) ifds[0].push([0x8769, 4, 0]);
  if (gps.length) ifds[0].push([0x8825, 4, 0]);
  ifds[0].sort((a, b) => a[0] - b[0]);
  const ifdSize = (n) => 2 + n * 12 + 4;
  const off0 = 8, offE = off0 + ifdSize(ifds[0].length), offG = offE + (exif.length ? ifdSize(exif.length) : 0);
  let dataOff = offG + (gps.length ? ifdSize(gps.length) : 0);
  const data = [];
  const writeIFD = (entries) => {
    const buf = new Uint8Array(ifdSize(entries.length));
    const dv = new DataView(buf.buffer);
    dv.setUint16(0, entries.length, le);
    entries.forEach(([tag, type, val], i) => {
      const e = 2 + i * 12;
      if (tag === 0x8769) val = offE;
      if (tag === 0x8825) val = offG;
      let bytes;
      if (type === 2) { bytes = new TextEncoder().encode(val + "\0"); }
      else if (type === 3) { const a = [].concat(val); bytes = new Uint8Array(a.length * 2); const d = new DataView(bytes.buffer); a.forEach((v, j) => d.setUint16(j * 2, v, le)); }
      else if (type === 4) { const a = [].concat(val); bytes = new Uint8Array(a.length * 4); const d = new DataView(bytes.buffer); a.forEach((v, j) => d.setUint32(j * 4, v, le)); }
      else if (type === 5) { bytes = new Uint8Array(val.length * 8); const d = new DataView(bytes.buffer); val.forEach(([n, dd], j) => { d.setUint32(j * 8, n, le); d.setUint32(j * 8 + 4, dd, le); }); }
      const count = type === 2 ? bytes.length : type === 3 ? bytes.length / 2 : type === 4 ? bytes.length / 4 : bytes.length / 8;
      dv.setUint16(e, tag, le); dv.setUint16(e + 2, type, le); dv.setUint32(e + 4, count, le);
      if (bytes.length <= 4) buf.set(bytes, e + 8);
      else { dv.setUint32(e + 8, dataOff, le); data.push(bytes); dataOff += bytes.length; }
    });
    return buf;
  };
  parts.push(head, writeIFD(ifds[0]));
  if (exif.length) parts.push(writeIFD(exif));
  if (gps.length) parts.push(writeIFD(gps));
  parts.push(...data);
  return concat(parts);
}
function jpegWith(tiff, { w = 640, h = 480, extra = [] } = {}) {
  const app1Body = concat([new TextEncoder().encode("Exif\0\0"), tiff]);
  const app1 = concat([new Uint8Array([0xff, 0xe1, (app1Body.length + 2) >> 8, (app1Body.length + 2) & 255]), app1Body]);
  const app0 = new Uint8Array([0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  const sof = new Uint8Array([0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]);
  const sos = new Uint8Array([0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 0x12, 0x34, 0x56, 0xff, 0xd9]);
  return concat([new Uint8Array([0xff, 0xd8]), app0, app1, ...extra, sof, sos]);
}

const SAMPLE = {
  ifd0: [[0x010f, 2, "Canon"], [0x0110, 2, "Canon EOS R6"], [0x0112, 3, 6], [0x0131, 2, "Firmware 1.5"]],
  exif: [[0x829a, 5, [[1, 250]]], [0x829d, 5, [[28, 10]]], [0x8827, 3, 400], [0x9003, 2, "2023:05:01 12:34:56"], [0x920a, 5, [[50, 1]]], [0xa434, 2, "RF24-105mm F4 L IS USM"], [0x9209, 3, 16]],
  gps: [[1, 2, "N"], [2, 5, [[51, 1], [30, 1], [2664, 100]]], [3, 2, "W"], [4, 5, [[0, 1], [7, 1], [3960, 100]]], [6, 5, [[35, 1]]]],
};

test("sniffs formats", () => {
  assert.equal(sniff(new Uint8Array([0xff, 0xd8, 0xff])), "jpeg");
  assert.equal(sniff(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10])), "png");
  assert.equal(sniff(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ")), "webp");
  assert.equal(sniff(new TextEncoder().encode("GIF89a")), "gif");
  assert.equal(sniff(new TextEncoder().encode("\0\0\0\x18ftypheic")), "heic");
  assert.equal(sniff(new TextEncoder().encode("\0\0\0\x18ftypisom")), "mp4");
});

for (const le of [true, false]) {
  test(`parses a synthetic JPEG's EXIF (${le ? "little" : "big"} endian)`, () => {
    const m = parseMeta(jpegWith(buildTiff(SAMPLE, le), { w: 6000, h: 4000 }));
    assert.equal(m.format, "jpeg");
    assert.equal(m.width, 6000);
    assert.equal(m.height, 4000);
    assert.equal(m.orientation, 6);
    assert.equal(m.date, "2023:05:01 12:34:56");
    assert.equal(m.exif.make, "Canon");
    assert.equal(m.exif.model, "Canon EOS R6");
    assert.equal(m.exif.iso, 400);
    assert.equal(m.exif.fNumber, 2.8);
    assert.equal(m.exif.exposure, 1 / 250);
    assert.equal(m.exif.focal, 50);
    assert.equal(m.exif.lens, "RF24-105mm F4 L IS USM");
    assert.equal(m.exif.flash, "Off");
    assert.ok(Math.abs(m.gps.lat - (51 + 30 / 60 + 26.64 / 3600)) < 1e-6);
    assert.ok(Math.abs(m.gps.lon + (7 / 60 + 39.6 / 3600)) < 1e-6);
    assert.equal(m.gps.alt, 35);
  });
}

test("friendly camera and exposure text", () => {
  assert.equal(cameraName({ make: "Canon", model: "Canon EOS R6" }), "Canon EOS R6");
  assert.equal(cameraName({ make: "NIKON CORPORATION", model: "D750" }), "Nikon D750");
  assert.equal(cameraName({ make: "Apple", model: "iPhone 15 Pro" }), "Apple iPhone 15 Pro");
  assert.equal(shutterText(1 / 250), "1/250 s");
  assert.equal(shutterText(2), "2 s");
  assert.equal(exposureLine({ fNumber: 2.8, exposure: 0.004, iso: 100, focal: 50 }), "ƒ/2.8 · 1/250 s · ISO 100 · 50 mm");
});

test("handles files without EXIF and garbage safely", () => {
  const plain = jpegWith(new Uint8Array(0)).slice(); // APP1 with empty body
  const m = parseMeta(plain);
  assert.equal(m.exif, null);
  assert.equal(m.width, 640);
  assert.equal(parseMeta(new Uint8Array([1, 2, 3])).format, "");
  assert.equal(parseTiff(new Uint8Array([0x49, 0x49, 42, 0, 0xff, 0xff, 0xff, 0x7f]), 0).gps, null);
  // truncated JPEG: no throw
  const full = jpegWith(buildTiff(SAMPLE));
  assert.doesNotThrow(() => parseMeta(full.subarray(0, 60)));
});

test("strips EXIF/GPS from a JPEG but keeps the image data", () => {
  const icc = new Uint8Array([0xff, 0xe2, 0, 6, 1, 2, 3, 4]);
  const full = jpegWith(buildTiff(SAMPLE), { extra: [icc] });
  const out = stripJpegMetadata(full);
  const m = parseMeta(out);
  assert.equal(m.exif, null);
  assert.equal(m.gps, null);
  assert.equal(m.width, 640);
  assert.ok(out.length < full.length);
  // ICC profile kept, scan data kept intact
  assert.ok(findSeq(out, icc) >= 0);
  assert.deepEqual([...out.subarray(out.length - 5)], [0x12, 0x34, 0x56, 0xff, 0xd9]);
});

test("moves the EXIF segment to a new JPEG, resets orientation, wipes GPS", () => {
  const full = jpegWith(buildTiff(SAMPLE));
  const seg = exifSegment(full);
  assert.ok(seg && seg[0] === 0xff && seg[1] === 0xe1);
  const fresh = stripJpegMetadata(full);
  const rot = setOrientation(seg, 1);
  const noGps = stripGps(rot);
  const out = insertExifSegment(fresh, noGps);
  const m = parseMeta(out);
  assert.equal(m.orientation, 1);
  assert.equal(m.gps, null);
  assert.equal(m.exif.model, "Canon EOS R6");
  assert.equal(m.date, "2023:05:01 12:34:56");
  // the latitude rational bytes are really gone (not just unlinked)
  const lat = new Uint8Array([51, 0, 0, 0, 1, 0, 0, 0, 30, 0, 0, 0, 1, 0, 0, 0]);
  assert.ok(findSeq(seg, lat) >= 0);
  assert.equal(findSeq(noGps, lat), -1);
  // APP0 stays first
  assert.equal(out[3 - 1], 0xff); assert.equal(out[3], 0xe0);
});

test("reads and strips PNG eXIf", () => {
  const tiff = buildTiff(SAMPLE);
  const chunk = (type, data) => {
    const b = new Uint8Array(12 + data.length);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, data.length);
    b.set(new TextEncoder().encode(type), 4);
    b.set(data, 8);
    return b;
  };
  const ihdr = new Uint8Array(13); new DataView(ihdr.buffer).setUint32(0, 300); new DataView(ihdr.buffer).setUint32(4, 200);
  const png = concat([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("eXIf", tiff), chunk("tEXt", new TextEncoder().encode("Comment\0hi")), chunk("IDAT", new Uint8Array([1, 2, 3])), chunk("IEND", new Uint8Array(0))]);
  const m = parseMeta(png);
  assert.equal(m.width, 300); assert.equal(m.height, 200);
  assert.equal(m.exif.model, "Canon EOS R6");
  const s = stripPngMetadata(png);
  const m2 = parseMeta(s);
  assert.equal(m2.exif, null);
  assert.equal(m2.width, 300);
  assert.equal(findSeq(s, new TextEncoder().encode("tEXt")), -1);
});

test("reads MP4 creation time, duration and ©xyz location", () => {
  const box = (type, body) => { const b = new Uint8Array(8 + body.length); new DataView(b.buffer).setUint32(0, b.length); b.set(new TextEncoder().encode(type), 4); b.set(body, 8); return b; };
  const mvhd = new Uint8Array(100);
  const dv = new DataView(mvhd.buffer);
  const t = Date.UTC(2022, 6, 4, 10, 0, 0) / 1000 + 2082844800;
  dv.setUint32(4, t); dv.setUint32(12, 600); dv.setUint32(16, 600 * 42);
  const xyz = concat([new Uint8Array([0, 18, 0x15, 0xc7]), new TextEncoder().encode("+48.8584+002.2945/")]);
  const udta = box("udta", box("©xyz", xyz));
  const moov = box("moov", concat([box("mvhd", mvhd), udta]));
  const r = parseMoov(moov);
  assert.equal(r.created, Date.UTC(2022, 6, 4, 10, 0, 0));
  assert.equal(r.duration, 42);
  assert.deepEqual(r.gps, { lat: 48.8584, lon: 2.2945 });
});

function findSeq(hay, needle) {
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}

test("orientationSegment survives a strip round-trip", async () => {
  const { orientationSegment } = await import("../exif.js");
  const j = jpegWith(buildTiff(SAMPLE));
  const out = insertExifSegment(stripJpegMetadata(j), orientationSegment(6));
  const m = parseMeta(out);
  assert.equal(m.orientation, 6);
  assert.ok(!m.exif || !m.exif.model);
  assert.equal(m.gps, null);
});
