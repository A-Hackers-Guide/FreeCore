// A small ZIP writer/reader, written from scratch for Markdown "vault" export
// and import (Obsidian / Bear / Joplin / Google Keep Takeout folders). Pure
// (no DOM): works in browsers and Node 18+.
//
//   await makeZip([{ name: "Notes/a.md", data: "text" | Uint8Array, date? }], { deflate: true }) → Uint8Array
//   await readZip(uint8array) → [{ name, data: Uint8Array, dir: false }]
//
// Deflate uses the platform's CompressionStream("deflate-raw") when it exists;
// otherwise entries are stored uncompressed (still a valid zip). Reading
// supports "stored" and "deflate" entries (the two every zip tool writes).
const te = new TextEncoder(), td = new TextDecoder();

let CRC_TABLE = null;
export function crc32(u8) {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC_TABLE[n] = c >>> 0; }
  }
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const canStream = (kind) => { try { return typeof globalThis[kind] === "function" && !!new globalThis[kind]("deflate-raw"); } catch { return false; } };
async function pump(u8, Kind) {
  const s = new Blob([u8]).stream().pipeThrough(new Kind("deflate-raw"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
export const deflateRaw = (u8) => pump(u8, globalThis.CompressionStream);
// Round 7: unpacking stops once `max` bytes come out, so a tiny "zip bomb"
// can't fill the memory of the tab.
export async function inflateRaw(u8, max = Infinity) {
  if (!Number.isFinite(max)) return pump(u8, globalThis.DecompressionStream);
  const reader = new Blob([u8]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) { reader.cancel().catch(() => {}); throw new Error("A file in the zip is too big to unpack"); }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
export const ZIP_LIMITS = { entry: 256 * 1024 * 1024, total: 1024 * 1024 * 1024 };

// MS-DOS date/time
function dosTime(d) {
  const t = d instanceof Date && !isNaN(d) ? d : new Date();
  const year = Math.max(1980, t.getFullYear());
  return { time: (t.getHours() << 11) | (t.getMinutes() << 5) | (t.getSeconds() >> 1), date: ((year - 1980) << 9) | ((t.getMonth() + 1) << 5) | t.getDate() };
}

export async function makeZip(entries, { deflate = true } = {}) {
  const useDeflate = deflate && canStream("CompressionStream");
  const parts = [], central = [];
  let offset = 0;
  for (const e of entries) {
    const name = te.encode(String(e.name).replace(/\\/g, "/").replace(/^\/+/, ""));
    const raw = typeof e.data === "string" ? te.encode(e.data) : e.data instanceof Uint8Array ? e.data : new Uint8Array(e.data || []);
    const crc = crc32(raw);
    let data = raw, method = 0;
    if (useDeflate && raw.length > 64) {
      const c = await deflateRaw(raw);
      if (c.length < raw.length) { data = c; method = 8; }
    }
    const { time, date } = dosTime(e.date ? new Date(e.date) : new Date());
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, method, true);
    lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, raw.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, method, true);
    ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, raw.length, true);
    ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let p = 0;
  for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}

export async function readZip(input, { maxEntry = ZIP_LIMITS.entry, maxTotal = ZIP_LIMITS.total, maxEntries = 65535 } = {}) {
  let total = 0;
  const u8 = input instanceof Uint8Array ? input : new Uint8Array(input);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  // find the end-of-central-directory record (scan back over a possible comment)
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("Not a zip file");
  const count = dv.getUint16(eocd + 10, true);
  if (count > maxEntries) throw new Error("The zip has more than " + maxEntries + " files");
  let p = dv.getUint32(eocd + 16, true);
  const out = [];
  for (let k = 0; k < count; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("Damaged zip file");
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const loff = dv.getUint32(p + 42, true);
    const nameBytes = u8.subarray(p + 46, p + 46 + nlen);
    const name = flags & 0x0800 ? td.decode(nameBytes) : decodeCp437(nameBytes);
    p += 46 + nlen + xlen + clen;
    if (name.endsWith("/")) continue;
    const lnlen = dv.getUint16(loff + 26, true), lxlen = dv.getUint16(loff + 28, true);
    const start = loff + 30 + lnlen + lxlen;
    const comp = u8.subarray(start, start + csize);
    let data;
    if (method === 0) data = comp.slice();
    else if (method === 8) {
      if (!canStream("DecompressionStream")) throw new Error("This browser can't unzip compressed files");
      data = await inflateRaw(comp, Math.min(maxEntry, maxTotal - total));
    } else continue; // unsupported method: skip the entry
    total += data.length;
    if (total > maxTotal) throw new Error("The zip unpacks to more than " + Math.round(maxTotal / 1048576) + " MB");
    out.push({ name, data });
  }
  return out;
}
// Old zips without the UTF-8 flag: ASCII is the same; map the rest roughly.
function decodeCp437(b) { try { return td.decode(b); } catch { return String.fromCharCode(...b); } }

/* ------------------------------------------------------------ path helpers */
export const dirname = (p) => { const i = String(p).lastIndexOf("/"); return i < 0 ? "" : p.slice(0, i); };
export const basename = (p) => String(p).split("/").pop();
// Resolve a relative link ("../img/a.png", "./b.md", "c%20d.png") against a file's folder.
export function resolvePath(fromDir, rel) {
  let r = String(rel).split("#")[0].split("?")[0];
  try { r = decodeURIComponent(r); } catch {}
  const parts = (r.startsWith("/") ? [] : String(fromDir).split("/").filter(Boolean));
  for (const seg of r.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") parts.pop(); else parts.push(seg);
  }
  return parts.join("/");
}
// "../" × depth of a path's folder (to point back at the zip's root).
export const upTo = (path) => "../".repeat(String(path).split("/").length - 1);
// A file name that isn't taken yet: "Name.md", "Name 2.md", …
export function uniquePath(path, taken) {
  if (!taken.has(path.toLowerCase())) { taken.add(path.toLowerCase()); return path; }
  const dot = path.lastIndexOf("."), stem = dot > path.lastIndexOf("/") ? path.slice(0, dot) : path, ext = dot > path.lastIndexOf("/") ? path.slice(dot) : "";
  for (let i = 2; ; i++) { const c = `${stem} ${i}${ext}`; if (!taken.has(c.toLowerCase())) { taken.add(c.toLowerCase()); return c; } }
}
// If every entry sits inside one top folder (zips of a folder), that folder's name.
export function commonRoot(names) {
  if (!names.length) return "";
  const first = names[0].split("/")[0];
  return names.every((n) => n.includes("/") && n.split("/")[0] === first) ? first : "";
}

/* ------------------------------------ images inside imported notes (round 2) */
// Image links in a note from a zip → att:ID for the files stored from the same
// zip. Each distinct link is looked up once and every copy replaced in one pass
// (it used to split/join the whole note once per link: a note with 20,000
// links to one picture took minutes). find(ref, kind) → zip entry or null;
// attach(entry) → attachment id or null (called once per entry).
export const ZIP_MD_IMG = /!\[([^[\]]*)\]\(<?([^()\s<>]+)>?(?:\s+"[^"]*")?\)/g;
export const ZIP_WIKI_IMG = /!\[\[([^[\]|]+\.(?:png|jpe?g|gif|webp|svg|bmp|avif|mp3|m4a|ogg|webm|wav))(?:\|[^[\]]*)?\]\]/gi;
export async function linkZipImages(text, find, attach) {
  const ids = new Map();
  const idOf = async (e) => { if (!ids.has(e)) ids.set(e, await attach(e)); return ids.get(e); };
  // One regex: look every distinct link up once, then replace them all in one pass.
  const pass = async (src, re, refOf, label) => {
    const plan = new Map();
    for (const m of src.matchAll(re)) {
      if (plan.has(m[0])) continue;
      const ref = refOf(m), t = ref ? find(ref, re === ZIP_MD_IMG ? "md" : "wiki") : null;
      const id = t ? await idOf(t) : null;
      plan.set(m[0], id ? `![${label(m, t)}](att:${id})` : null);
    }
    return plan.size ? src.replace(re, (m0) => plan.get(m0) || m0) : src;
  };
  text = await pass(String(text), ZIP_MD_IMG, (m) => (/^[a-z]+:/i.test(m[2]) ? null : m[2]), (m, t) => m[1] || basename(t.name));
  return pass(text, ZIP_WIKI_IMG, (m) => m[1], (m) => basename(m[1]));
}
