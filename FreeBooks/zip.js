// FreeBooks: a minimal ZIP reader for EPUB files (and nothing else).
// Uses the browser's own DecompressionStream("deflate-raw"), so no library is
// needed. Reads only the bytes it needs from the Blob (central directory +
// the one entry asked for), so opening a 30 MB illustrated EPUB is instant.

const SIG_EOCD = 0x06054b50, SIG_CEN = 0x02014b50, SIG_LOC = 0x04034b50;

export const canUnzip = () => typeof DecompressionStream === "function" && (() => {
  try { new DecompressionStream("deflate-raw"); return true; } catch { return false; }
})();

// Limits for untrusted archives (zip bombs, absurd directories). Sizes are what
// an entry inflates to; an entry may never inflate past what its directory
// record declares either, so the declared total bounds the whole archive.
export const ZIP_LIMITS = { maxEntry: 256 * 1024 * 1024, maxTotal: 2 * 1024 * 1024 * 1024, maxEntries: 20000 };
const TOO_BIG = "This file is too big to open safely (it may be a zip bomb).";
// Names that try to climb out of the archive or are absolute are never listed or opened.
const badName = (n) => !n || /\u0000/.test(n) || /^([\\/]|[a-z]:)/i.test(n) || /(^|[\\/])\.\.([\\/]|$)/.test(n);

export async function openZip(blob, opts = {}) {
  const lim = { ...ZIP_LIMITS, ...opts };
  const size = blob.size;
  if (size < 22) throw new Error("This file is too small to be an EPUB.");
  const tailLen = Math.min(size, 65557);
  const tail = new DataView(await blob.slice(size - tailLen).arrayBuffer());
  let eocd = -1;
  for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === SIG_EOCD) { eocd = i; break; }
  if (eocd < 0) throw new Error("This file isn't a valid EPUB (zip) file.");
  const count = tail.getUint16(eocd + 10, true);
  const cdSize = tail.getUint32(eocd + 12, true);
  const cdOff = tail.getUint32(eocd + 16, true);
  if (count > lim.maxEntries) throw new Error("This archive has too many files to open safely.");
  if (cdOff + cdSize > size) throw new Error("This file isn't a valid EPUB (zip) file: its directory is damaged.");
  const cd = new DataView(await blob.slice(cdOff, cdOff + cdSize).arrayBuffer());
  const utf8 = new TextDecoder("utf-8");
  const latin = new TextDecoder("windows-1252");
  const entries = new Map();
  const lower = new Map();
  let p = 0, total = 0;
  for (let n = 0; n < count && p + 46 <= cd.byteLength; n++) {
    if (cd.getUint32(p, true) !== SIG_CEN) break;
    const flags = cd.getUint16(p + 8, true);
    const method = cd.getUint16(p + 10, true);
    const csize = cd.getUint32(p + 20, true);
    const usize = cd.getUint32(p + 24, true);
    const nlen = cd.getUint16(p + 28, true), xlen = cd.getUint16(p + 30, true), clen = cd.getUint16(p + 32, true);
    const local = cd.getUint32(p + 42, true);
    const raw = new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nlen);
    let name;
    try { name = (flags & 0x800) ? utf8.decode(raw) : new TextDecoder("utf-8", { fatal: true }).decode(raw); } catch { name = latin.decode(raw); }
    p += 46 + nlen + xlen + clen;
    if (badName(name)) continue;
    const e = { name, method, csize, usize, local };
    total += usize;
    entries.set(name, e);
    lower.set(name.toLowerCase(), e);
  }
  if (total > lim.maxTotal) throw new Error(TOO_BIG);

  const find = (name) => {
    if (!name) return null;
    name = name.replace(/^\/+/, "");
    let e = entries.get(name) || lower.get(name.toLowerCase());
    if (!e) { try { const d = decodeURIComponent(name); e = entries.get(d) || lower.get(d.toLowerCase()); } catch {} }
    return e || null;
  };

  async function bytes(name) {
    const e = find(name);
    if (!e) throw new Error("Missing file in EPUB: " + name);
    if (e.usize > lim.maxEntry || e.csize > lim.maxEntry) throw new Error(TOO_BIG);
    if (e.local + 30 > size) throw new Error("Damaged EPUB entry: " + name);
    const head = new DataView(await blob.slice(e.local, e.local + 30).arrayBuffer());
    if (head.getUint32(0, true) !== SIG_LOC) throw new Error("Damaged EPUB entry: " + name);
    const start = e.local + 30 + head.getUint16(26, true) + head.getUint16(28, true);
    const data = blob.slice(start, start + e.csize);
    if (e.method === 0) return new Uint8Array(await data.arrayBuffer());
    if (e.method !== 8) throw new Error("Unsupported compression in EPUB.");
    // Inflate as a stream and stop as soon as it grows past what the entry declared (or the cap).
    const max = Math.min(e.usize, lim.maxEntry);
    const reader = data.stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.length;
      if (got > max) {
        reader.cancel().catch(() => {});
        throw new Error(e.usize > lim.maxEntry || got > lim.maxEntry ? TOO_BIG : "Damaged EPUB entry (bigger than it says): " + name);
      }
      chunks.push(value);
    }
    const out = new Uint8Array(got);
    let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }

  return {
    names: () => [...entries.keys()],
    has: (name) => !!find(name),
    size: (name) => (find(name) || {}).usize || 0,
    bytes,
    async text(name) {
      const b = await bytes(name);
      try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return latin.decode(b); }
    },
    async blob(name, type = "") { return new Blob([await bytes(name)], { type }); },
  };
}
