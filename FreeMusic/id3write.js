// ID3v2.3 tag writer for MP3 files, pure JS (no DOM), tested in Node.
// retagMP3(bytes, fields) returns a new file: a fresh ID3v2.3 tag with the
// edited fields + every frame we don't edit copied from the old tag (cover
// art, comments, ReplayGain, ...), followed by the untouched audio frames.
// Text is written as UTF-16 with a BOM, which every ID3v2.3 reader supports.

const FRAME_OF = { title: "TIT2", artist: "TPE1", album: "TALB", albumArtist: "TPE2", genre: "TCON", year: "TYER", track: "TRCK", disc: "TPOS" };
export const WRITTEN = new Set([...Object.values(FRAME_OF), "USLT", "TDRC", "TDAT", "TIME", "TORY", "TDOR"]);

const ascii = (b, o, n) => { let s = ""; for (let i = 0; i < n && o + i < b.length; i++) s += String.fromCharCode(b[o + i]); return s; };
const be32 = (b, o) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
const syncsafe = (b, o) => ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);
const putSyncsafe = (b, o, n) => { b[o] = (n >>> 21) & 0x7f; b[o + 1] = (n >>> 14) & 0x7f; b[o + 2] = (n >>> 7) & 0x7f; b[o + 3] = n & 0x7f; };
const put32 = (b, o, n) => { b[o] = (n >>> 24) & 0xff; b[o + 1] = (n >>> 16) & 0xff; b[o + 2] = (n >>> 8) & 0xff; b[o + 3] = n & 0xff; };

function utf16(str, terminate = false) {
  const s = String(str);
  const out = new Uint8Array(2 + s.length * 2 + (terminate ? 2 : 0));
  out[0] = 0xff; out[1] = 0xfe; // little-endian BOM
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); out[2 + i * 2] = c & 0xff; out[3 + i * 2] = c >> 8; }
  return out;
}
const latin1 = (s) => Uint8Array.from(String(s), (c) => c.charCodeAt(0) & 0xff);
const concat = (parts) => {
  const n = parts.reduce((a, p) => a + p.length, 0), out = new Uint8Array(n);
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
function frame(id, data) {
  const f = new Uint8Array(10 + data.length);
  f.set(latin1(id), 0); put32(f, 4, data.length); // flags stay 0
  f.set(data, 10);
  return f;
}
const textFrame = (id, value) => frame(id, concat([Uint8Array.of(1), utf16(value)]));

// Size of the ID3v2 tag at the start (0 if none), including a footer.
export function id3Size(b) {
  if (b.length < 10 || ascii(b, 0, 3) !== "ID3") return 0;
  return 10 + syncsafe(b, 6) + (b[5] & 0x10 ? 10 : 0);
}
// Audio data without any leading ID3v2 tags (some files have two) or the zero
// padding some taggers leave after the declared size.
export function stripID3v2(b) {
  let o = 0, guard = 0;
  while (guard++ < 4 && ascii(b, o, 3) === "ID3") o += id3Size(b.subarray(o));
  while (o < b.length && b[o] === 0) o++;
  return b.subarray(o);
}

// Raw frames of an existing tag as { id, data } (v2.3 and v2.4, frames with
// compression / encryption / unsynchronisation are skipped, not copied).
export function readFrames(b) {
  const out = [];
  const size = id3Size(b);
  if (!size) return out;
  const ver = b[3], flags = b[5];
  if (ver < 3 || ver > 4 || (flags & 0x80)) return out; // v2.2 or whole-tag unsync: rewrite from parsed fields only
  const end = Math.min(b.length, 10 + syncsafe(b, 6));
  let p = 10;
  if (flags & 0x40) p += ver === 3 ? 4 + be32(b, p) : syncsafe(b, p);
  while (p + 10 <= end) {
    if (b[p] === 0) break;
    const id = ascii(b, p, 4);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const fsize = ver === 4 ? syncsafe(b, p + 4) : be32(b, p + 4);
    const ff = (b[p + 8] << 8) | b[p + 9];
    const data = b.subarray(p + 10, Math.min(end, p + 10 + fsize));
    p += 10 + fsize;
    const unsafe = ver === 3 ? ff & 0x00e0 : ff & 0x004f;
    if (!unsafe && data.length === fsize) out.push({ id, data: data.slice() });
  }
  return out;
}

// Builds a complete ID3v2.3 tag. fields: { title, artist, album, albumArtist,
// genre, year, track, disc, lyrics }; keep: raw frames to copy; picture: { mime, data }.
export function buildID3v23(fields = {}, { keep = [], picture = null, padding = 1024 } = {}) {
  const frames = [];
  for (const [k, id] of Object.entries(FRAME_OF)) {
    const v = fields[k];
    if (v != null && String(v).trim() !== "") frames.push(textFrame(id, String(v).trim()));
  }
  if (fields.lyrics && String(fields.lyrics).trim()) {
    frames.push(frame("USLT", concat([Uint8Array.of(1), latin1("eng"), utf16("", true).subarray(0, 4), utf16(String(fields.lyrics))])));
  }
  if (picture && picture.data && picture.data.length) {
    frames.push(frame("APIC", concat([Uint8Array.of(0), latin1(picture.mime || "image/jpeg"), Uint8Array.of(0, 3, 0), picture.data])));
  }
  for (const f of keep) {
    if (WRITTEN.has(f.id) || (picture && f.id === "APIC")) continue;
    frames.push(frame(f.id, f.data));
  }
  const body = concat(frames);
  const total = body.length + padding;
  const head = new Uint8Array(10);
  head.set(latin1("ID3"), 0); head[3] = 3; head[4] = 0; head[5] = 0;
  putSyncsafe(head, 6, total);
  return concat([head, body, new Uint8Array(padding)]);
}

// The whole retag: returns a new Uint8Array (the input is not modified).
export function retagMP3(bytes, fields, opts = {}) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const keep = opts.keepFrames === false ? [] : readFrames(b);
  const audio = stripID3v2(b);
  return concat([buildID3v23(fields, { keep, picture: opts.picture || null, padding: opts.padding ?? 1024 }), audio]);
}

export const isMP3Name = (name, type = "") => /\.(mp3|mp2|mpga)$/i.test(name || "") || /audio\/(mpeg|mp3)/i.test(type);
