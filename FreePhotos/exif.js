// FreePhotos metadata reader/writer. Pure functions on bytes (no DOM), so they
// run in the app, in workers and in node tests alike.
//
//   parseMeta(bytes)        JPEG / PNG / WebP / TIFF → { width, height, exif, gps, date, ... }
//   parseTiff(bytes, off)   the EXIF (TIFF) block itself
//   stripJpegMetadata(b)    drop EXIF / XMP / IPTC / comments, keep colour profile
//   stripPngMetadata(b)     drop eXIf / text / time chunks
//   exifSegment(b)          the APP1 "Exif" segment of a JPEG (to carry over to an export)
//   insertExifSegment(b, s) put an APP1 segment into a (canvas-made) JPEG
//   setOrientation(s, 1)    rewrite the orientation tag inside an APP1 segment
//   stripGps(s)             wipe the GPS block inside an APP1 segment
//   parseMoov(bytes)        MP4 / MOV "moov" box → { created, duration, gps }
//   scrubMoov(moov, o)      blank location (and, with o.camera, camera) atoms in place (same size)
//   jpegWithoutGps(b)       JPEG with camera info but no location, verified (null: can't be done losslessly)
//   jpegStripAll(b)         JPEG with no metadata but its orientation, verified (null: re-encode instead)
//
// Round 8 (security audit): every parser here takes hostile bytes. Chunk lengths
// are unsigned and bounded (a negative WebP length used to loop forever), value
// counts and strings are capped, sub-IFD pointers must be numbers, rewriting
// never reads past a segment, and "remove location" cuts the GPS pointer and
// checks the result instead of trusting the in-place wipe.

const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 };
const MAX_VALUES = 4096;   // numbers per tag (no tag we read needs more)
const MAX_ASCII = 65536;   // characters read from one text tag

const IFD0_TAGS = { 0x010e: "description", 0x010f: "make", 0x0110: "model", 0x0112: "orientation", 0x0131: "software", 0x0132: "dateTime", 0x013b: "artist", 0x8298: "copyright", 0x8769: "exifIFD", 0x8825: "gpsIFD", 0x0100: "imageWidth", 0x0101: "imageHeight" };
const EXIF_TAGS = { 0x829a: "exposureTime", 0x829d: "fNumber", 0x8827: "iso", 0x9003: "dateTimeOriginal", 0x9004: "dateTimeDigitized", 0x9010: "offsetTime", 0x9011: "offsetTimeOriginal", 0x9204: "exposureBias", 0x9207: "meteringMode", 0x9209: "flash", 0x920a: "focalLength", 0x9291: "subSecOriginal", 0xa002: "pixelWidth", 0xa003: "pixelHeight", 0xa405: "focal35", 0xa403: "whiteBalance", 0xa433: "lensMake", 0xa434: "lensModel", 0x8822: "exposureProgram", 0xa420: "uniqueId", 0xa406: "sceneType" };
const GPS_TAGS = { 1: "latRef", 2: "lat", 3: "lonRef", 4: "lon", 5: "altRef", 6: "alt", 7: "timeStamp", 0x1d: "dateStamp", 0x11: "direction", 0x10: "directionRef", 0x0c: "speedRef", 0x0d: "speed" };

const u8 = (b) => (b instanceof Uint8Array ? b : b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
const ascii = (b, s, n) => { let o = ""; for (let i = 0; i < n && s + i < b.length; i++) o += String.fromCharCode(b[s + i]); return o; };

/* ------------------------------------------------------------------ TIFF */

// Reads a TIFF structure (the body of an EXIF block). `start` is where the
// "II*\0" / "MM\0*" header begins; all offsets inside are relative to it.
export function parseTiff(bytes, start = 0) {
  const b = u8(bytes);
  if (start + 8 > b.length) return null;
  const order = ascii(b, start, 2);
  if (order !== "II" && order !== "MM") return null;
  const le = order === "II";
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const len = b.length;
  const u16 = (o) => dv.getUint16(o, le);
  const u32 = (o) => dv.getUint32(o, le);
  if (u16(start + 2) !== 42) return null;
  const seen = new Set();

  function readValue(type, count, valueOffset) {
    const size = (TYPE_SIZE[type] || 1) * count;
    const at = size <= 4 ? valueOffset : start + u32(valueOffset);
    if (at < 0 || at + size > len) return undefined;
    if (type !== 2 && count > MAX_VALUES) return undefined;
    switch (type) {
      case 2: { let s = ascii(b, at, Math.min(count, MAX_ASCII)); const z = s.indexOf("\0"); if (z >= 0) s = s.slice(0, z); return s.trim(); }
      case 1: case 6: case 7: return count === 1 ? b[at] : b.slice(at, at + count);
      case 3: case 8: { const a = []; for (let i = 0; i < count; i++) a.push(type === 8 ? dv.getInt16(at + i * 2, le) : u16(at + i * 2)); return count === 1 ? a[0] : a; }
      case 4: case 9: { const a = []; for (let i = 0; i < count; i++) a.push(type === 9 ? dv.getInt32(at + i * 4, le) : u32(at + i * 4)); return count === 1 ? a[0] : a; }
      case 5: case 10: {
        const a = [];
        for (let i = 0; i < count; i++) {
          const n = type === 10 ? dv.getInt32(at + i * 8, le) : u32(at + i * 8);
          const d = type === 10 ? dv.getInt32(at + i * 8 + 4, le) : u32(at + i * 8 + 4);
          a.push(d ? n / d : 0);
        }
        return count === 1 ? a[0] : a;
      }
      default: return undefined;
    }
  }
  function readIFD(offset, names) {
    const out = {};
    const at = start + offset;
    if (!offset || seen.has(at) || at + 2 > len) return out;
    seen.add(at);
    const n = u16(at);
    if (n > 1000) return out;
    for (let i = 0; i < n; i++) {
      const e = at + 2 + i * 12;
      if (e + 12 > len) break;
      const tag = u16(e), type = u16(e + 2), count = u32(e + 4);
      const name = names[tag];
      if (!name) continue;
      const v = readValue(type, count, e + 8);
      if (v !== undefined) out[name] = v;
    }
    return out;
  }
  const ptr = (v) => (typeof v === "number" && v > 0 ? v : 0); // a pointer is one number, not a list
  const ifd0 = readIFD(u32(start + 4), IFD0_TAGS);
  const exif = ptr(ifd0.exifIFD) ? readIFD(ifd0.exifIFD, EXIF_TAGS) : {};
  const gpsRaw = ptr(ifd0.gpsIFD) ? readIFD(ifd0.gpsIFD, GPS_TAGS) : {};
  delete ifd0.exifIFD; delete ifd0.gpsIFD;
  return { ...ifd0, ...exif, gps: gpsFrom(gpsRaw) };
}

function dms(v) {
  if (Array.isArray(v)) return (v[0] || 0) + (v[1] || 0) / 60 + (v[2] || 0) / 3600;
  return typeof v === "number" ? v : NaN;
}
function gpsFrom(g) {
  if (g.lat == null || g.lon == null) return null;
  let lat = dms(g.lat), lon = dms(g.lon);
  if (!isFinite(lat) || !isFinite(lon)) return null;
  if (/S/i.test(g.latRef || "")) lat = -lat;
  if (/W/i.test(g.lonRef || "")) lon = -lon;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) return null;
  const out = { lat: +lat.toFixed(7), lon: +lon.toFixed(7) };
  if (typeof g.alt === "number" && isFinite(g.alt)) out.alt = Math.round((g.altRef === 1 ? -g.alt : g.alt) * 10) / 10;
  if (typeof g.direction === "number") out.dir = Math.round(g.direction);
  return out;
}

/* ------------------------------------------------------------- formats */

export function sniff(bytes) {
  const b = u8(bytes);
  if (b[0] === 0xff && b[1] === 0xd8) return "jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "webp";
  if (ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a") return "gif";
  if ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 42) || (b[0] === 0x4d && b[1] === 0x4d && b[3] === 42)) return "tiff";
  if (ascii(b, 4, 4) === "ftyp") {
    const brand = ascii(b, 8, 4);
    if (/^(heic|heix|hevc|heim|heis|mif1|msf1)$/.test(brand)) return "heic";
    if (/^avi[fs]$/.test(brand)) return "avif";
    if (/^qt {2}$/.test(brand)) return "mov";
    return "mp4";
  }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "webm";
  return "";
}

// Everything we can learn from the first part of an image file.
export function parseMeta(bytes) {
  const b = u8(bytes);
  const fmt = sniff(b);
  let width = 0, height = 0, tiff = null;
  try {
    if (fmt === "jpeg") {
      let i = 2;
      while (i + 4 <= b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m === 0xff) { i++; continue; }
        if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { i += 2; continue; }
        if (m === 0xd9 || m === 0xda) break;
        const L = (b[i + 2] << 8) | b[i + 3];
        if (L < 2) break;
        if (m === 0xe1 && !tiff && ascii(b, i + 4, 6) === "Exif\0\0") tiff = parseTiff(b, i + 10);
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc && i + 9 <= b.length) {
          height = (b[i + 5] << 8) | b[i + 6];
          width = (b[i + 7] << 8) | b[i + 8];
        }
        i += 2 + L;
      }
    } else if (fmt === "png") {
      width = readU32BE(b, 16); height = readU32BE(b, 20);
      let i = 8;
      while (i + 8 <= b.length) {
        const L = readU32BE(b, i), type = ascii(b, i + 4, 4);
        if (type === "eXIf") { tiff = parseTiff(b.subarray(i + 8, i + 8 + L), 0); break; }
        if (type === "IDAT" || type === "IEND") break;
        i += 12 + L;
      }
    } else if (fmt === "webp") {
      let i = 12;
      while (i + 8 <= b.length) {
        // unsigned: a length with the top bit set used to step backwards and loop forever
        const type = ascii(b, i, 4), L = (b[i + 4] | (b[i + 5] << 8) | (b[i + 6] << 16) | (b[i + 7] << 24)) >>> 0;
        const d = i + 8;
        if (type === "VP8X") { width = 1 + (b[d + 4] | (b[d + 5] << 8) | (b[d + 6] << 16)); height = 1 + (b[d + 7] | (b[d + 8] << 8) | (b[d + 9] << 16)); }
        else if (type === "VP8 " && !width) { width = (b[d + 6] | (b[d + 7] << 8)) & 0x3fff; height = (b[d + 8] | (b[d + 9] << 8)) & 0x3fff; }
        else if (type === "VP8L" && !width) { const v = b[d + 1] | (b[d + 2] << 8) | (b[d + 3] << 16) | (b[d + 4] << 24); width = (v & 0x3fff) + 1; height = ((v >>> 14) & 0x3fff) + 1; }
        else if (type === "EXIF") { const off = ascii(b, d, 6) === "Exif\0\0" ? 6 : 0; tiff = parseTiff(b.subarray(d + off, d + L), 0); }
        i = d + L + (L & 1);
      }
    } else if (fmt === "gif") {
      width = b[6] | (b[7] << 8); height = b[8] | (b[9] << 8);
    } else if (fmt === "tiff") {
      tiff = parseTiff(b, 0);
    }
  } catch { /* truncated or odd file: keep what we have */ }
  return summarize(fmt, width, height, tiff);
}

function summarize(format, width, height, t) {
  const out = { format, width, height, orientation: 1, exif: null, gps: null, date: "" };
  if (!t) return out;
  out.orientation = typeof t.orientation === "number" && t.orientation >= 1 && t.orientation <= 8 ? t.orientation : 1;
  out.gps = t.gps || null;
  const short = (v) => (typeof v === "string" ? v.slice(0, 40) : "");
  out.date = short(t.dateTimeOriginal) || short(t.dateTimeDigitized) || short(t.dateTime) || "";
  out.offset = short(t.offsetTimeOriginal) || short(t.offsetTime) || "";
  if (!width && t.pixelWidth) { width = t.pixelWidth; height = t.pixelHeight; }
  out.width = width || t.imageWidth || 0; out.height = height || t.imageHeight || 0;
  const e = {};
  const set = (k, v) => { if (v !== undefined && v !== null && v !== "" && !(typeof v === "number" && !isFinite(v))) e[k] = v; };
  set("make", clean(t.make, 120)); set("model", clean(t.model, 120)); set("lens", clean(t.lensModel, 120));
  set("iso", Array.isArray(t.iso) ? t.iso[0] : t.iso);
  set("fNumber", t.fNumber ? Math.round(t.fNumber * 10) / 10 : undefined);
  set("exposure", t.exposureTime || undefined);
  set("focal", t.focalLength ? Math.round(t.focalLength * 10) / 10 : undefined);
  set("focal35", t.focal35 || undefined);
  set("bias", typeof t.exposureBias === "number" && t.exposureBias ? Math.round(t.exposureBias * 100) / 100 : undefined);
  set("flash", typeof t.flash === "number" ? (t.flash & 1 ? "Fired" : "Off") : undefined);
  set("software", clean(t.software, 120));
  set("artist", clean(t.artist, 200)); set("copyright", clean(t.copyright, 300)); set("description", clean(t.description, 2000));
  out.exif = Object.keys(e).length ? e : null;
  return out;
}
// Text from a file: no control characters, single spaces, capped length (shown as text, never as HTML).
const clean = (s, max = 256) => (typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\ufeff]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim() || undefined : undefined);
const readU32BE = (b, i) => ((b[i] << 24) >>> 0) + ((b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]);

/* ---------------------------------------------------- friendly formatting */

export function cameraName(exif) {
  if (!exif) return "";
  const make = (exif.make || "").replace(/\b(corporation|corp\.?|co\.,? ?ltd\.?|company|inc\.?|imaging|camera|optical)\b/gi, "").replace(/\s+/g, " ").trim();
  const model = exif.model || "";
  if (!make) return model;
  if (!model) return titleCase(make);
  return model.toLowerCase().startsWith(make.toLowerCase().split(" ")[0]) ? model : titleCase(make) + " " + model;
}
const titleCase = (s) => (s === s.toUpperCase() && s.length > 3 ? s[0] + s.slice(1).toLowerCase() : s);
export function shutterText(sec) {
  if (!sec) return "";
  if (sec >= 1) return (Math.round(sec * 10) / 10) + " s";
  return "1/" + Math.round(1 / sec) + " s";
}
export function exposureLine(e) {
  if (!e) return "";
  return [e.fNumber ? "ƒ/" + e.fNumber : "", e.exposure ? shutterText(e.exposure) : "", e.iso ? "ISO " + e.iso : "", e.focal ? e.focal + " mm" : ""].filter(Boolean).join(" · ");
}

/* ------------------------------------------------------ JPEG rewriting */

// Segments of a JPEG up to (not including) the scan data: [{ marker, start, end }].
function jpegSegments(b) {
  const segs = [];
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return { segs, scan: -1 };
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m === 0xda) return { segs, scan: i };
    if ((m >= 0xd0 && m <= 0xd7) || m === 0x01) { i += 2; continue; }
    const L = (b[i + 2] << 8) | b[i + 3];
    segs.push({ marker: m, start: i, end: i + 2 + L });
    i += 2 + L;
  }
  return { segs, scan: -1 };
}
const isExifSeg = (b, s) => s.marker === 0xe1 && ascii(b, s.start + 4, 6) === "Exif\0\0";
const isXmpSeg = (b, s) => s.marker === 0xe1 && ascii(b, s.start + 4, 28) === "http://ns.adobe.com/xap/1.0/";

// Removes EXIF (incl. GPS and thumbnails), XMP, IPTC/Photoshop and comments.
// Keeps JFIF, ICC colour profiles (APP2) and Adobe (APP14) so colours stay right.
export function stripJpegMetadata(bytes) {
  const b = u8(bytes);
  if (sniff(b) !== "jpeg") return b;
  const { segs, scan } = jpegSegments(b);
  if (scan < 0) return b;
  const drop = (s) => s.marker === 0xe1 || s.marker === 0xed || s.marker === 0xfe || s.marker === 0xec || (s.marker >= 0xe3 && s.marker <= 0xeb) || s.marker === 0xef;
  const parts = [b.subarray(0, 2)];
  for (const s of segs) if (!drop(s)) parts.push(b.subarray(s.start, s.end));
  parts.push(b.subarray(scan));
  return concat(parts);
}
export function exifSegment(bytes) {
  const b = u8(bytes);
  if (sniff(b) !== "jpeg") return null;
  const { segs } = jpegSegments(b);
  const s = segs.find((x) => isExifSeg(b, x));
  return s ? b.slice(s.start, s.end) : null;
}
export function insertExifSegment(jpeg, seg) {
  const b = u8(jpeg);
  if (!seg || sniff(b) !== "jpeg") return b;
  const { segs, scan } = jpegSegments(b);
  if (scan < 0) return b;
  const parts = [b.subarray(0, 2)];
  let placed = false;
  for (const s of segs) {
    if (isExifSeg(b, s)) continue;
    if (!placed && s.marker !== 0xe0) { parts.push(u8(seg)); placed = true; }
    parts.push(b.subarray(s.start, s.end));
  }
  if (!placed) parts.push(u8(seg));
  parts.push(b.subarray(scan));
  return concat(parts);
}
export const hasXmp = (bytes) => { const b = u8(bytes); return jpegSegments(b).segs.some((s) => isXmpSeg(b, s)); };

// Walks the IFD0 entries of an APP1 segment copy; calls fn(entryOffset, tag, le, dv, tiffStart).
function walkIfd0(seg, fn) {
  const b = u8(seg);
  const t = 10; // FF E1 len(2) "Exif\0\0"
  if (b.length < t + 8) return;
  const order = ascii(b, t, 2);
  if (order !== "II" && order !== "MM") return;
  const le = order === "II";
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const ifd = t + dv.getUint32(t + 4, le);
  if (ifd + 2 > b.length) return;
  const n = dv.getUint16(ifd, le);
  for (let i = 0; i < n; i++) {
    const e = ifd + 2 + i * 12;
    if (e + 12 > b.length) return;
    fn(e, dv.getUint16(e, le), le, dv, t);
  }
}
export function setOrientation(seg, value = 1) {
  const out = u8(seg).slice();
  walkIfd0(out, (e, tag, le, dv) => { if (tag === 0x0112) dv.setUint16(e + 8, value, le); });
  return out;
}
// A minimal APP1 segment that only carries the orientation tag (for "strip" exports
// of rotated JPEGs, so the photo still shows the right way up).
export function orientationSegment(value = 1) {
  const b = new Uint8Array(2 + 2 + 6 + 8 + 2 + 12 + 4);
  const dv = new DataView(b.buffer);
  b.set([0xff, 0xe1]); dv.setUint16(2, b.length - 2);
  b.set([0x45, 0x78, 0x69, 0x66, 0, 0], 4); // "Exif  "
  b.set([0x49, 0x49, 42, 0, 8, 0, 0, 0], 10); // little-endian TIFF, IFD0 at 8
  dv.setUint16(18, 1, true);
  dv.setUint16(20, 0x0112, true); dv.setUint16(22, 3, true); dv.setUint32(24, 1, true); dv.setUint16(28, value, true);
  dv.setUint32(32, 0, true);
  return b;
}
// Wipes the GPS block: every GPS value is zeroed and the block is emptied, so
// no location is left in the file (not just hidden).
export function stripGps(seg) {
  const out = u8(seg).slice();
  walkIfd0(out, (e, tag, le, dv, t) => {
    if (tag !== 0x8825) return;
    const g = t + dv.getUint32(e + 8, le);
    // Cut the pointer first: GPS data stored outside this segment (a crafted file can put it
    // in a later APP2 that "remove location" keeps) is then unreachable too.
    dv.setUint32(e + 8, 0, le);
    if (g + 2 > out.length) return;
    const n = dv.getUint16(g, le);
    for (let i = 0; i < n; i++) {
      const ge = g + 2 + i * 12;
      if (ge + 12 > out.length) break;
      const type = dv.getUint16(ge + 2, le), count = dv.getUint32(ge + 4, le);
      const size = (TYPE_SIZE[type] || 1) * count;
      if (size > 4) { const at = t + dv.getUint32(ge + 8, le); if (at + size <= out.length) out.fill(0, at, at + size); }
      out.fill(0, ge, ge + 12);
    }
    dv.setUint16(g, 0, le);
  });
  // Trust, but verify: if a location can still be read, keep only the orientation.
  const left = out.length >= 18 ? parseTiff(out, 10) : null;
  if (left && left.gps) return orientationSegment(typeof left.orientation === "number" && left.orientation >= 1 && left.orientation <= 8 ? left.orientation : 1);
  return out;
}

// A JPEG ready to leave the app with camera info but no location, losslessly (the picture
// data is untouched). The result is parsed again; null when that can't be guaranteed
// (the caller re-encodes the picture instead).
export function jpegWithoutGps(bytes) {
  const b = u8(bytes);
  if (sniff(b) !== "jpeg" || jpegSegments(b).scan < 0) return null;
  const seg = exifSegment(b);
  const clean = stripJpegMetadata(b);
  let out = seg ? insertExifSegment(clean, stripGps(seg)) : clean;
  if (parseMeta(out.subarray(0, 262144)).gps) out = jpegStripAll(b);
  return out && !parseMeta(out.subarray(0, 262144)).gps ? out : null;
}
// A JPEG with every metadata block removed except its orientation (so it still shows the right
// way up). Null when the file can't be walked safely: the caller re-encodes it.
export function jpegStripAll(bytes) {
  const b = u8(bytes);
  if (sniff(b) !== "jpeg" || jpegSegments(b).scan < 0) return null;
  const orient = parseMeta(b.subarray(0, 262144)).orientation || 1;
  const clean = stripJpegMetadata(b);
  const out = orient > 1 ? insertExifSegment(clean, orientationSegment(orient)) : clean;
  const m = parseMeta(out.subarray(0, 262144));
  return m.gps || (m.exif && Object.keys(m.exif).length) ? null : out;
}

/* ------------------------------------------------------ PNG rewriting */

export function stripPngMetadata(bytes) {
  const b = u8(bytes);
  if (sniff(b) !== "png") return b;
  const parts = [b.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= b.length) {
    const L = readU32BE(b, i), type = ascii(b, i + 4, 4);
    if (!/^(eXIf|tEXt|zTXt|iTXt|tIME)$/.test(type)) parts.push(b.subarray(i, i + 12 + L));
    i += 12 + L;
    if (type === "IEND") break;
  }
  return concat(parts);
}

export function concat(parts) {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/* ------------------------------------------------------------- MP4 / MOV */

// Bytes as text with everything that isn't printable ASCII turned into spaces (same length).
function printable(b, from, to) {
  let s = "";
  for (let i = Math.max(0, from); i < to && i < b.length; i += 0x8000) {
    const part = b.subarray(i, Math.min(to, b.length, i + 0x8000));
    s += String.fromCharCode.apply(null, part);
  }
  return s.replace(/[^\x20-\x7e]/g, " ");
}
const ISO6709 = /[+-]\d{1,2}\.\d+[+-]\d{1,3}\.\d+(?:[+-]\d+(?:\.\d+)?)?\/?/g;
// Removes where a video was taken (and with { camera: true } the camera make, model and
// software) from a "moov" box, in place and without changing any size, so the chunk
// offsets in the file stay valid: location / camera atoms become "free" atoms (which
// every player skips) and ISO 6709 location strings (Apple's location key) are blanked.
// → { bytes, changed }
export function scrubMoov(bytes, { camera = false } = {}) {
  const out = u8(bytes).slice();
  let changed = 0;
  // Only metadata containers are walked (never the sample tables), so no picture data is touched.
  const kill = new Set(["©xyz", "loci"]);
  if (camera) for (const t of ["©mak", "©mod", "©swr"]) kill.add(t);
  const blankText = (from, to) => {
    for (const m of printable(out, from, to).matchAll(ISO6709)) { out.fill(0x20, from + m.index, from + m.index + m[0].length); changed++; }
  };
  const walk = (from, to, depth) => {
    if (depth > 8) return;
    let i = from;
    while (i + 8 <= to) {
      let size = readU32BE(out, i), head = 8;
      if (size === 1) { if (i + 16 > to) return; size = readU32BE(out, i + 8) * 4294967296 + readU32BE(out, i + 12); head = 16; }
      else if (size === 0) size = to - i;
      if (size < head || i + size > to) return;
      const type = ascii(out, i + 4, 4), end = i + size;
      if (kill.has(type)) {
        out.set([0x66, 0x72, 0x65, 0x65], i + 4); // "free": players skip it
        out.fill(0, i + head, end);
        changed++;
      } else if (type === "meta") {
        // QuickTime "meta" holds boxes directly; ISO "meta" starts with 4 bytes of version/flags.
        const body = i + head, kids = readU32BE(out, body) === 0 ? body + 4 : body;
        blankText(i + head, end); // Apple's location key value (ISO 6709 text)
        walk(kids, end, depth + 1);
      } else if (type === "moov" || type === "trak" || type === "udta" || type === "ilst") {
        if (type === "udta") blankText(i + head, end);
        walk(i + head, end, depth + 1);
      }
      i = end;
    }
  };
  walk(0, out.length, 0);
  return { bytes: out, changed };
}

// Finds a child box inside [from, to). Returns { start, end, body } or null.
export function findBox(b, type, from = 0, to = b.length) {
  let i = from;
  while (i + 8 <= to) {
    let size = readU32BE(b, i);
    const t = ascii(b, i + 4, 4);
    let head = 8;
    if (size === 1) { size = readU32BE(b, i + 8) * 4294967296 + readU32BE(b, i + 12); head = 16; }
    else if (size === 0) size = to - i;
    if (size < head) return null;
    if (t === type) return { start: i, end: Math.min(i + size, to), body: i + head };
    i += size;
  }
  return null;
}
const MAC_EPOCH = 2082844800; // seconds between 1904-01-01 and 1970-01-01
// `bytes` = the whole moov box (or a buffer that contains it at offset 0).
export function parseMoov(bytes) {
  const b = u8(bytes);
  const moov = ascii(b, 4, 4) === "moov" ? { body: 8, end: Math.min(b.length, readU32BE(b, 0) || b.length) } : { body: 0, end: b.length };
  const out = { created: 0, duration: 0, gps: null };
  const mvhd = findBox(b, "mvhd", moov.body, moov.end);
  if (mvhd) {
    const v = b[mvhd.body], p = mvhd.body + 4;
    let created, scale, dur;
    if (v === 1) { created = readU32BE(b, p) * 4294967296 + readU32BE(b, p + 4); scale = readU32BE(b, p + 16); dur = readU32BE(b, p + 20) * 4294967296 + readU32BE(b, p + 24); }
    else { created = readU32BE(b, p); scale = readU32BE(b, p + 8); dur = readU32BE(b, p + 12); }
    if (created > MAC_EPOCH) out.created = (created - MAC_EPOCH) * 1000;
    if (scale) out.duration = dur / scale;
  }
  // GPS: "©xyz" (Android, older iOS) or the ISO 6709 string in Apple's keys.
  const text = printable(b, moov.body, moov.end);
  const m = /([+-]\d{1,2}\.\d+)([+-]\d{1,3}\.\d+)([+-]\d+(?:\.\d+)?)?\/?/.exec(text);
  if (m) {
    const lat = parseFloat(m[1]), lon = parseFloat(m[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0)) out.gps = { lat, lon };
  }
  return out;
}
