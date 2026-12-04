// A tiny ZIP writer ("store" method: photos are already compressed), pure and
// dependency-free. zipParts() returns pieces for `new Blob(parts)` so big
// exports don't need one huge buffer. UTF-8 names, DOS timestamps, CRC-32.

let CRC_TABLE = null;
function table() {
  if (CRC_TABLE) return CRC_TABLE;
  CRC_TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC_TABLE[n] = c >>> 0; }
  return CRC_TABLE;
}
export function crc32(bytes, crc = 0) {
  const t = table();
  let c = (crc ^ 0xffffffff) >>> 0;
  for (let i = 0; i < bytes.length; i++) c = t[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export function dosDateTime(ms = Date.now()) {
  const d = new Date(ms);
  const y = Math.max(1980, Math.min(2107, d.getFullYear()));
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((y - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}
// Round 8 (security audit): the classic ZIP format can't describe more than 65 535
// entries, names over 65 535 bytes or offsets past 4 GB; those used to be written as a
// silently broken archive, now they throw (the exporters split before ZIP_MAX_ENTRIES).
export const ZIP_MAX_ENTRIES = 65535;

// Makes names unique inside the archive: "a.jpg", "a (2).jpg"… and strips path tricks.
// The next number to try is remembered per name, so thousands of duplicates stay fast.
export function uniqueNames(names) {
  const seen = new Set(), next = new Map(), out = [];
  for (let n of names) {
    n = String(n || "file").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").replace(/^\.+/, "_").slice(0, 180) || "file";
    let cand = n;
    const key = n.toLowerCase();
    const dot = n.lastIndexOf("."), stem = dot > 0 ? n.slice(0, dot) : n, ext = dot > 0 ? n.slice(dot) : "";
    let k = next.get(key) || 2;
    while (seen.has(cand.toLowerCase())) cand = `${stem} (${k++})${ext}`;
    next.set(key, k);
    seen.add(cand.toLowerCase()); out.push(cand);
  }
  return out;
}

// entries: [{ name, data: Uint8Array, date?: ms }] → array of Uint8Array parts (a valid .zip when concatenated).
export function zipParts(entries) {
  if (entries.length > ZIP_MAX_ENTRIES) throw new Error("Too many files for one ZIP (65 535 at most). Export fewer at a time.");
  const enc = new TextEncoder();
  const parts = [], central = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(String(e.name));
    if (name.length > 0xffff) throw new Error("A file name is too long for a ZIP.");
    const data = e.data, crc = crc32(data), { time, date } = dosDateTime(e.date);
    if (offset + data.length > 0xfffffff0) throw new Error("The ZIP would be over 4 GB. Export fewer photos at a time.");
    const lh = new Uint8Array(30 + name.length), v = new DataView(lh.buffer);
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, 0, true);
    v.setUint16(10, time, true); v.setUint16(12, date, true); v.setUint32(14, crc, true);
    v.setUint32(18, data.length, true); v.setUint32(22, data.length, true); v.setUint16(26, name.length, true); v.setUint16(28, 0, true);
    lh.set(name, 30);
    parts.push(lh, data);
    const ch = new Uint8Array(46 + name.length), w = new DataView(ch.buffer);
    w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); w.setUint16(6, 20, true); w.setUint16(8, 0x0800, true); w.setUint16(10, 0, true);
    w.setUint16(12, time, true); w.setUint16(14, date, true); w.setUint32(16, crc, true); w.setUint32(20, data.length, true); w.setUint32(24, data.length, true);
    w.setUint16(28, name.length, true); w.setUint32(42, offset, true);
    ch.set(name, 46);
    central.push(ch);
    offset += lh.length + data.length;
  }
  const cdSize = central.reduce((a, c) => a + c.length, 0);
  if (offset + cdSize > 0xffffffff) throw new Error("The ZIP would be over 4 GB. Export fewer photos at a time.");
  const end = new Uint8Array(22), x = new DataView(end.buffer);
  x.setUint32(0, 0x06054b50, true); x.setUint16(8, entries.length, true); x.setUint16(10, entries.length, true);
  x.setUint32(12, cdSize, true); x.setUint32(16, offset, true);
  return [...parts, ...central, end];
}
export function zipBytes(entries) {
  const parts = zipParts(entries);
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
// Reads back the names + data of a stored ZIP (for tests and sanity checks).
export function readZip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let e = bytes.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("Not a ZIP");
  const n = v.getUint16(e + 10, true);
  let p = v.getUint32(e + 16, true);
  const dec = new TextDecoder(), out = [];
  for (let i = 0; i < n; i++) {
    const len = v.getUint16(p + 28, true), extra = v.getUint16(p + 30, true), cmt = v.getUint16(p + 32, true);
    const size = v.getUint32(p + 20, true), crc = v.getUint32(p + 16, true), lo = v.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + len));
    const nl = v.getUint16(lo + 26, true), el = v.getUint16(lo + 28, true);
    const data = bytes.subarray(lo + 30 + nl + el, lo + 30 + nl + el + size);
    out.push({ name, data, crcOk: crc32(data) === crc });
    p += 46 + len + extra + cmt;
  }
  return out;
}
