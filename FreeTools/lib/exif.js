// EXIF reader and lossless metadata remover for JPEG, PNG and WebP.
//   readExif(uint8) → { tags: { Make: "Canon", ... }, gps: { lat, lon } | null }
//   stripMetadata(uint8, type) → Uint8Array without EXIF/XMP/IPTC/comments
//   (the image data is copied byte for byte: no recompression, no quality loss).

const TAGS = {
  0x010f: "Make", 0x0110: "Model", 0x0112: "Orientation", 0x011a: "XResolution", 0x011b: "YResolution", 0x0128: "ResolutionUnit",
  0x0131: "Software", 0x0132: "DateTime", 0x013b: "Artist", 0x8298: "Copyright", 0x010e: "ImageDescription",
  0x829a: "ExposureTime", 0x829d: "FNumber", 0x8822: "ExposureProgram", 0x8827: "ISO", 0x9000: "ExifVersion",
  0x9003: "DateTimeOriginal", 0x9004: "DateTimeDigitized", 0x9010: "OffsetTime", 0x9201: "ShutterSpeedValue", 0x9202: "ApertureValue",
  0x9204: "ExposureBias", 0x9205: "MaxAperture", 0x9207: "MeteringMode", 0x9209: "Flash", 0x920a: "FocalLength",
  0x927c: "MakerNote", 0x9286: "UserComment", 0xa001: "ColorSpace", 0xa002: "PixelWidth", 0xa003: "PixelHeight",
  0xa402: "ExposureMode", 0xa403: "WhiteBalance", 0xa404: "DigitalZoom", 0xa405: "FocalLength35mm", 0xa406: "SceneType",
  0xa430: "OwnerName", 0xa431: "BodySerialNumber", 0xa432: "LensSpecification", 0xa433: "LensMake", 0xa434: "LensModel", 0xa435: "LensSerialNumber",
  0x0001: "GPSLatitudeRef", 0x0002: "GPSLatitude", 0x0003: "GPSLongitudeRef", 0x0004: "GPSLongitude", 0x0005: "GPSAltitudeRef", 0x0006: "GPSAltitude",
  0x0007: "GPSTimeStamp", 0x000c: "GPSSpeedRef", 0x000d: "GPSSpeed", 0x0010: "GPSImgDirectionRef", 0x0011: "GPSImgDirection", 0x001d: "GPSDateStamp",
};
const SKIP = new Set(["MakerNote"]);
export const SENSITIVE = ["GPSLatitude", "GPSLongitude", "GPSAltitude", "BodySerialNumber", "LensSerialNumber", "OwnerName", "Artist", "Make", "Model", "DateTimeOriginal"];

function parseTiff(view, start, len) {
  const le = view.getUint16(start) === 0x4949;
  const u16 = (o) => view.getUint16(start + o, le), u32 = (o) => view.getUint32(start + o, le), s32 = (o) => view.getInt32(start + o, le);
  if (u16(2) !== 42) throw new Error("Bad TIFF header");
  const tags = {}, gpsRaw = {};
  const sizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  const readVal = (type, count, off) => {
    const vals = [];
    for (let i = 0; i < count && i < 64; i++) {
      const o = off + i * sizes[type];
      if (o + sizes[type] > len) break;
      if (type === 1 || type === 7) vals.push(view.getUint8(start + o));
      else if (type === 3) vals.push(u16(o));
      else if (type === 4) vals.push(u32(o));
      else if (type === 9) vals.push(s32(o));
      else if (type === 5) vals.push(u32(o) / (u32(o + 4) || 1));
      else if (type === 10) vals.push(s32(o) / (s32(o + 4) || 1));
    }
    return vals;
  };
  // A hostile file can declare 65,535 entries per directory, point several sub-directories at the same
  // place and give every text tag a huge length: each directory is read once, at most MAX_ENTRIES entries
  // are read in all, and text values stop at MAX_TEXT bytes, so reading stays fast whatever the file says.
  const MAX_ENTRIES = 2000, MAX_TEXT = 8192, seenIFD = new Set();
  let entries = 0;
  const readIFD = (off, into, depth = 0) => {
    if (!off || off + 2 > len || depth > 3 || seenIFD.has(off)) return;
    seenIFD.add(off);
    const n = u16(off);
    for (let i = 0; i < n; i++) {
      if (++entries > MAX_ENTRIES) break;
      const e = off + 2 + i * 12;
      if (e + 12 > len) break;
      const tag = u16(e), type = u16(e + 2), count = u32(e + 4);
      if (!sizes[type]) continue;
      const bytes = sizes[type] * count;
      const vo = bytes <= 4 ? e + 8 : u32(e + 8);
      if (tag === 0x8769 || tag === 0x8825) { readIFD(u32(e + 8), tag === 0x8825 ? gpsRaw : into, depth + 1); continue; }
      const name = TAGS[tag] || (into === gpsRaw ? "GPS0x" : "0x") + tag.toString(16).padStart(4, "0");
      if (SKIP.has(name)) { into[name] = `(${count} bytes)`; continue; }
      let v;
      if (type === 2) { const arr = []; for (let k = 0; k < count && k < MAX_TEXT && vo + k < len; k++) { const c = view.getUint8(start + vo + k); if (!c) break; arr.push(c); } v = new TextDecoder().decode(new Uint8Array(arr)).trim(); }
      else if (type === 7 && count > 4) v = name === "UserComment" ? new TextDecoder().decode(new Uint8Array(view.buffer, view.byteOffset + start + vo + 8, Math.max(0, Math.min(count - 8, len - vo - 8, MAX_TEXT)))).replace(/\0+$/, "").trim() : `(${count} bytes)`;
      else { const vals = readVal(type, count, vo); v = vals.length === 1 ? vals[0] : vals; }
      into[name] = v;
    }
    return u32(off + 2 + n * 12);
  };
  readIFD(u32(4), tags);
  let gps = null;
  if (gpsRaw.GPSLatitude && gpsRaw.GPSLongitude) {
    const dms = (a) => (Array.isArray(a) ? a[0] + (a[1] || 0) / 60 + (a[2] || 0) / 3600 : a);
    const lat = dms(gpsRaw.GPSLatitude) * (gpsRaw.GPSLatitudeRef === "S" ? -1 : 1), lon = dms(gpsRaw.GPSLongitude) * (gpsRaw.GPSLongitudeRef === "W" ? -1 : 1);
    if (Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon)) gps = { lat, lon, alt: typeof gpsRaw.GPSAltitude === "number" ? gpsRaw.GPSAltitude * (gpsRaw.GPSAltitudeRef === 1 ? -1 : 1) : null };
  }
  return { tags: { ...tags, ...gpsRaw }, gps };
}

export function detectType(b) {
  if (b[0] === 0xff && b[1] === 0xd8) return "jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return "webp";
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "gif";
  if ((b[0] === 0x49 && b[1] === 0x49) || (b[0] === 0x4d && b[1] === 0x4d)) return "tiff";
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return "heic";
  return "unknown";
}

// Every metadata block we find: [{ kind: "EXIF"|"XMP"|"ICC"|"IPTC"|"Comment"|"Text", size, text? }]
export function readExif(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const type = detectType(b);
  const blocks = [];
  let exif = null;
  if (type === "jpeg") {
    let o = 2;
    while (o + 4 <= b.length && b[o] === 0xff) {
      const m = b[o + 1];
      if (m === 0xd9 || m === 0xda) break;
      if (m >= 0xd0 && m <= 0xd7) { o += 2; continue; }
      const len = view.getUint16(o + 2);
      const seg = b.subarray(o + 4, o + 2 + len);
      const head = String.fromCharCode(...seg.subarray(0, 29));
      if (m === 0xe1 && head.startsWith("Exif\0")) { blocks.push({ kind: "EXIF", size: len }); try { exif = parseTiff(view, o + 10, len - 8); } catch {} }
      else if (m === 0xe1 && head.startsWith("http://ns.adobe.com/xap/1.0/")) blocks.push({ kind: "XMP", size: len, text: new TextDecoder().decode(seg.subarray(29)) });
      else if (m === 0xe2 && head.startsWith("ICC_PROFILE")) blocks.push({ kind: "ICC colour profile", size: len });
      else if (m === 0xed) blocks.push({ kind: "IPTC / Photoshop", size: len });
      else if (m === 0xfe) blocks.push({ kind: "Comment", size: len, text: new TextDecoder().decode(seg) });
      else if (m >= 0xe3 && m <= 0xef) blocks.push({ kind: "APP" + (m - 0xe0), size: len });
      o += 2 + len;
    }
  } else if (type === "png") {
    let o = 8;
    while (o + 12 <= b.length) {
      const len = view.getUint32(o), t = String.fromCharCode(...b.subarray(o + 4, o + 8));
      const data = b.subarray(o + 8, o + 8 + len);
      if (t === "eXIf") { blocks.push({ kind: "EXIF", size: len }); try { exif = parseTiff(view, o + 8, len); } catch {} }
      else if (t === "tEXt" || t === "iTXt" || t === "zTXt") { const s = new TextDecoder("latin1").decode(data); const k = s.split("\0")[0]; blocks.push({ kind: k === "XML:com.adobe.xmp" ? "XMP" : "Text", size: len, text: t === "zTXt" ? k + ": (compressed)" : s.replace(/\0+/g, ": ").slice(0, 2000) }); }
      else if (t === "iCCP") blocks.push({ kind: "ICC colour profile", size: len });
      else if (t === "tIME") blocks.push({ kind: "Modification time", size: len });
      if (t === "IEND") break;
      o += 12 + len;
    }
  } else if (type === "webp") {
    let o = 12;
    while (o + 8 <= b.length) {
      const t = String.fromCharCode(...b.subarray(o, o + 4)), len = view.getUint32(o + 4, true);
      if (t === "EXIF") { blocks.push({ kind: "EXIF", size: len }); const s = b[o + 8] === 0x45 ? o + 14 : o + 8; try { exif = parseTiff(view, s, len); } catch {} }
      else if (t === "XMP ") blocks.push({ kind: "XMP", size: len, text: new TextDecoder().decode(b.subarray(o + 8, o + 8 + len)) });
      else if (t === "ICCP") blocks.push({ kind: "ICC colour profile", size: len });
      o += 8 + len + (len & 1);
    }
  } else if (type === "tiff") {
    try { exif = parseTiff(view, 0, b.length); blocks.push({ kind: "EXIF", size: b.length }); } catch {}
  }
  return { type, blocks, tags: exif ? exif.tags : {}, gps: exif ? exif.gps : null };
}

// Lossless removal. keepICC keeps colour profiles (recommended: colours stay right).
export function stripMetadata(bytes, { keepICC = true } = {}) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const type = detectType(b);
  const parts = [];
  if (type === "jpeg") {
    parts.push(b.subarray(0, 2));
    let o = 2;
    while (o + 4 <= b.length && b[o] === 0xff) {
      const m = b[o + 1];
      if (m === 0xda) break;
      const len = view.getUint16(o + 2);
      const seg = b.subarray(o + 4, o + 4 + 14);
      const isICC = m === 0xe2 && String.fromCharCode(...seg.subarray(0, 11)) === "ICC_PROFILE";
      const keep = m === 0xe0 || m === 0xee || m < 0xe0 || (isICC && keepICC);
      if (keep && m !== 0xfe) parts.push(b.subarray(o, o + 2 + len));
      o += 2 + len;
    }
    parts.push(b.subarray(o));
  } else if (type === "png") {
    parts.push(b.subarray(0, 8));
    let o = 8;
    while (o + 12 <= b.length) {
      const len = view.getUint32(o), t = String.fromCharCode(...b.subarray(o + 4, o + 8));
      const drop = ["eXIf", "tEXt", "iTXt", "zTXt", "tIME"].includes(t) || (t === "iCCP" && !keepICC);
      if (!drop) parts.push(b.subarray(o, o + 12 + len));
      o += 12 + len;
      if (t === "IEND") break;
    }
  } else if (type === "webp") {
    const chunks = [];
    let o = 12;
    while (o + 8 <= b.length) {
      const t = String.fromCharCode(...b.subarray(o, o + 4)), len = view.getUint32(o + 4, true), total = 8 + len + (len & 1);
      if (!(t === "EXIF" || t === "XMP " || (t === "ICCP" && !keepICC))) chunks.push(b.slice(o, o + total));
      o += total;
    }
    for (const c of chunks) if (String.fromCharCode(...c.subarray(0, 4)) === "VP8X") c[8] &= ~(0x08 | 0x04 | (keepICC ? 0 : 0x20));
    const size = 4 + chunks.reduce((a, c) => a + c.length, 0);
    const head = new Uint8Array(12);
    head.set(b.subarray(0, 12));
    new DataView(head.buffer).setUint32(4, size, true);
    parts.push(head, ...chunks);
  } else throw new Error("Only JPEG, PNG and WebP can be cleaned losslessly.");
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let k = 0;
  for (const p of parts) { out.set(p, k); k += p.length; }
  return out;
}

export function describeTag(name, v) {
  if (name === "ExposureTime" && typeof v === "number") return v < 1 ? `1/${Math.round(1 / v)} s` : `${v} s`;
  if (name === "FNumber" && typeof v === "number") return `f/${+v.toFixed(1)}`;
  if (name === "FocalLength" && typeof v === "number") return `${+v.toFixed(1)} mm`;
  if (name === "Orientation") return ["", "Normal", "Mirrored", "Rotated 180°", "Mirrored vertically", "Mirrored, rotated 90°", "Rotated 90° clockwise", "Mirrored, rotated 270°", "Rotated 90° counter-clockwise"][v] || v;
  if (name === "Flash" && typeof v === "number") return v & 1 ? "Fired" : "Did not fire";
  if (Array.isArray(v)) return v.map((x) => (typeof x === "number" ? +x.toFixed(4) : x)).join(", ");
  if (typeof v === "number") return String(+v.toFixed(4));
  return String(v);
}
