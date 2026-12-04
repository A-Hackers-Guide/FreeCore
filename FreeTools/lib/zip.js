// ZIP archives on the device: create (stored or deflated) and extract.
// Deflate/inflate use the browser's CompressionStream("deflate-raw"); where
// that's missing, new archives are stored uncompressed (still valid ZIPs).
// No ZIP64 (archives and files up to 4 GB) and no encryption.
//
//   const bytes = await makeZip([{ name: "a.txt", data: Uint8Array|string, date? }], { level: "deflate" | "store" })
//   const entries = readZip(bytes)          // [{ name, size, csize, method, date, dir, crc }]
//   const data = await entryData(bytes, entry)

import { inflateCapped } from "./guard.js";

// Limits for archives from elsewhere: an entry may unpack to at most MAX_ENTRY bytes (and never to more than
// the size its header declares), so a "zip bomb" (a few KB that inflate to gigabytes) is refused instead of
// filling the memory. Names are cleaned of "..", drive letters and leading slashes.
export const MAX_ENTRY = 1 << 30; // 1 GB
export const MAX_ENTRIES = 65534;
// "a/../../b" → "a/b": no parent-directory steps, no absolute paths, no drive letters, no control characters.
export function safeEntryName(name) {
  const s = String(name ?? "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\\/g, "/");
  const dir = s.endsWith("/");
  const parts = s.split("/").map((p) => p.trim()).filter((p) => p && p !== "." && p !== "..");
  if (parts.length && /^[A-Za-z]:$/.test(parts[0])) parts.shift();
  const out = parts.join("/");
  return out ? out + (dir ? "/" : "") : "";
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(data, crc = 0) {
  crc = ~crc >>> 0;
  for (let i = 0; i < data.length; i++) crc = CRC_TABLE[(crc ^ data[i]) & 255] ^ (crc >>> 8);
  return ~crc >>> 0;
}

const enc = new TextEncoder();
const toBytes = (d) => (typeof d === "string" ? enc.encode(d) : d instanceof Uint8Array ? d : new Uint8Array(d));
export const canDeflate = () => typeof CompressionStream === "function" && (() => { try { new CompressionStream("deflate-raw"); return true; } catch { return false; } })();

async function pipe(bytes, stream) {
  const w = stream.writable.getWriter();
  w.write(bytes).catch(() => {}); w.close().catch(() => {});
  const r = stream.readable.getReader();
  const chunks = []; let total = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; chunks.push(value); total += value.length; }
  const out = new Uint8Array(total); let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
export const deflateRaw = (b) => pipe(b, new CompressionStream("deflate-raw"));
export const inflateRaw = (b, max = MAX_ENTRY) => inflateCapped(b, "deflate-raw", max, { what: "This file" });

export function dosDateTime(d = new Date()) {
  const y = Math.max(1980, d.getFullYear());
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((y - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}
export const fromDos = (date, time) => new Date(((date >> 9) & 127) + 1980, ((date >> 5) & 15) - 1, date & 31, (time >> 11) & 31, (time >> 5) & 63, (time & 31) * 2);

export async function makeZip(files, { level = "deflate", onProgress } = {}) {
  const useDeflate = level !== "store" && canDeflate();
  const parts = [], central = [];
  let offset = 0;
  const seen = new Map();
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    let name = safeEntryName(f.name || "file") || "file";
    // Duplicate names get " (2)", " (3)"…
    if (seen.has(name)) { const n = seen.get(name) + 1; seen.set(name, n); name = name.replace(/(\.[^./]+)?$/, ` (${n})$1`); } else seen.set(name, 1);
    const dir = name.endsWith("/");
    const data = dir ? new Uint8Array(0) : toBytes(f.data);
    const crc = crc32(data);
    let comp = data, method = 0;
    if (useDeflate && data.length > 64) { const d = await deflateRaw(data); if (d.length < data.length) { comp = d; method = 8; } }
    if (offset + comp.length > 0xffffffff) throw new Error("This archive would be over 4 GB, which isn't supported.");
    const nameB = enc.encode(name), { time, date } = dosDateTime(f.date instanceof Date ? f.date : new Date(f.date || Date.now()));
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, method, true);
    lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true); lh.setUint32(18, comp.length, true);
    lh.setUint32(22, data.length, true); lh.setUint16(26, nameB.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), nameB, comp);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 0x031e, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, method, true);
    ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true); ch.setUint32(20, comp.length, true); ch.setUint32(24, data.length, true);
    ch.setUint16(28, nameB.length, true); ch.setUint32(38, dir ? 0x41ed0010 : 0x81a40000, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), nameB);
    offset += 30 + nameB.length + comp.length;
    if (onProgress) onProgress(i + 1, files.length);
  }
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
  let o = 0;
  for (const p of all) { out.set(p, o); o += p.length; }
  return out;
}

export function readZip(bytes) {
  const b = toBytes(bytes), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error("That isn't a ZIP file (or it's damaged).");
  const count = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  if (p === 0xffffffff || count === 0xffff || count > MAX_ENTRIES) throw new Error("ZIP64 archives (over 4 GB or 65,535 files) aren't supported.");
  const out = [];
  const utf = new TextDecoder("utf-8"), cp437 = new TextDecoder("latin1");
  for (let i = 0; i < count; i++) {
    if (p + 46 > b.length || dv.getUint32(p, true) !== 0x02014b50) throw new Error("The ZIP's file list is damaged.");
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true);
    const time = dv.getUint16(p + 12, true), date = dv.getUint16(p + 14, true), crc = dv.getUint32(p + 16, true);
    const csize = dv.getUint32(p + 20, true), size = dv.getUint32(p + 24, true);
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const nameB = b.subarray(p + 46, p + 46 + nl);
    const name = (flags & 0x800 ? utf : (() => { try { return new TextDecoder("utf-8", { fatal: true }); } catch { return cp437; } })()).decode(nameB);
    out.push({ name, size, csize, method, crc, local, encrypted: !!(flags & 1), dir: name.endsWith("/"), date: fromDos(date, time) });
    p += 46 + nl + xl + cl;
  }
  return out;
}

export async function entryData(bytes, entry) {
  const b = toBytes(bytes), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (entry.encrypted) throw new Error(`${entry.name} is password-protected.`);
  const p = entry.local;
  if (p + 30 > b.length || dv.getUint32(p, true) !== 0x04034b50) throw new Error(`${entry.name}: damaged entry.`);
  const start = p + 30 + dv.getUint16(p + 26, true) + dv.getUint16(p + 28, true);
  if (start + entry.csize > b.length) throw new Error(`${entry.name} is damaged (the archive is cut short).`);
  const raw = b.subarray(start, start + entry.csize);
  let data;
  if (entry.method === 0) data = raw.slice();
  else if (entry.method === 8) {
    if (entry.size > MAX_ENTRY) throw new Error(`${entry.name} unpacks to over 1 GB, which is too big to open here.`);
    // Never more than the size the archive declares: anything beyond it is a damaged or hostile entry.
    try { data = await inflateRaw(raw, entry.size); }
    catch (e) { if (e && e.code === "TOO_BIG") throw new Error(`${entry.name} unpacks to more than its declared size (damaged, or a "zip bomb"), so it wasn't opened.`); throw e; }
  }
  else throw new Error(`${entry.name} uses a compression method (${entry.method}) that isn't supported.`);
  if (crc32(data) !== entry.crc) throw new Error(`${entry.name} is damaged (checksum mismatch).`);
  return data;
}
