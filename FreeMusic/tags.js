// FreeMusic tag reader: ID3v2.2/2.3/2.4 + ID3v1 (MP3), Vorbis comments
// (FLAC, Ogg Vorbis, Opus), embedded cover art and duration estimates.
// Pure JS with no DOM access, so it also runs (and is tested) in Node.
// parseTags(blob) -> { title, artist, album, albumArtist, track, disc, year,
//                      genre, duration, lyrics, picture: { mime, data } }

export const AUDIO_EXT = /\.(mp3|flac|ogg|oga|opus|m4a|mp4|aac|wav|wave|webm|weba)$/i;
export const isAudioFile = (name, type = "") => AUDIO_EXT.test(name || "") || /^audio\//.test(type);

const readBytes = async (blob, start, end) => new Uint8Array(await blob.slice(start, end).arrayBuffer());
const ascii = (b, o, n) => { let s = ""; for (let i = 0; i < n && o + i < b.length; i++) s += String.fromCharCode(b[o + i]); return s; };
const be32 = (b, o) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
const le32 = (b, o) => (b[o] + (b[o + 1] << 8) + (b[o + 2] << 16) + ((b[o + 3] << 24) >>> 0)) >>> 0;
export const syncsafe = (b, o) => ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);
const utf8 = new TextDecoder("utf-8");

function latin1(b) { let s = ""; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return s; }
function utf16(b, bigEndian) {
  let s = "";
  for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode(bigEndian ? (b[i] << 8) | b[i + 1] : b[i] | (b[i + 1] << 8));
  return s;
}
// ID3 text encodings: 0 ISO-8859-1, 1 UTF-16 with BOM, 2 UTF-16BE, 3 UTF-8.
export function decodeText(b, enc) {
  if (enc === 1) {
    if (b[0] === 0xfe && b[1] === 0xff) return utf16(b.subarray(2), true);
    if (b[0] === 0xff && b[1] === 0xfe) return utf16(b.subarray(2), false);
    return utf16(b, false);
  }
  if (enc === 2) return utf16(b, true);
  if (enc === 3) return utf8.decode(b);
  return latin1(b);
}
// Index of the string terminator (1 null byte, or 2 aligned for UTF-16).
function termIndex(b, start, enc) {
  if (enc === 1 || enc === 2) {
    for (let i = start; i + 1 < b.length; i += 2) if (b[i] === 0 && b[i + 1] === 0) return i;
    return b.length;
  }
  const i = b.indexOf(0, start);
  return i < 0 ? b.length : i;
}
const termLen = (enc) => (enc === 1 || enc === 2 ? 2 : 1);
const clean = (s) => String(s || "").replace(/\0+$/g, "").split("\0").map((x) => x.trim()).filter(Boolean).join(", ").trim();

// Undo ID3 "unsynchronisation": every 0xFF 0x00 becomes 0xFF.
function unsync(b) {
  const out = new Uint8Array(b.length);
  let j = 0;
  for (let i = 0; i < b.length; i++) { out[j++] = b[i]; if (b[i] === 0xff && b[i + 1] === 0x00) i++; }
  return out.subarray(0, j);
}

const ID3_MAP = {
  TIT2: "title", TT2: "title", TPE1: "artist", TP1: "artist", TALB: "album", TAL: "album",
  TPE2: "albumArtist", TP2: "albumArtist", TRCK: "track", TRK: "track", TPOS: "disc", TPA: "disc",
  TYER: "year", TYE: "year", TDRC: "year", TDOR: "year", TORY: "year", TCON: "genre", TCO: "genre", TLEN: "tlen", TLE: "tlen",
};

export function parseID3v2(b) {
  const out = {};
  if (b.length < 10 || ascii(b, 0, 3) !== "ID3") return out;
  const ver = b[3], flags = b[5];
  if (ver < 2 || ver > 4) return out;
  let body = b.subarray(10, Math.min(b.length, 10 + syncsafe(b, 6)));
  if (ver < 4 && flags & 0x80) body = unsync(body);
  let p = 0;
  if (flags & 0x40 && ver > 2) p = ver === 3 ? 4 + be32(body, 0) : syncsafe(body, 0);
  const idLen = ver === 2 ? 3 : 4, hdr = ver === 2 ? 6 : 10;
  const idOk = (n) => n + hdr > body.length || body[n] === 0 || /^[A-Z0-9]{3,4}$/.test(ascii(body, n, idLen));
  let pics = [];
  while (p + hdr <= body.length) {
    if (body[p] === 0) break; // padding
    const id = ascii(body, p, idLen);
    if (!/^[A-Z0-9]+$/.test(id)) break;
    let size;
    if (ver === 2) size = (body[p + 3] << 16) | (body[p + 4] << 8) | body[p + 5];
    else if (ver === 3) size = be32(body, p + 4);
    else {
      size = syncsafe(body, p + 4);
      // Some writers (old iTunes) put plain 32-bit sizes in v2.4 tags.
      const plain = be32(body, p + 4);
      if (plain !== size && !idOk(p + hdr + size) && idOk(p + hdr + plain)) size = plain;
    }
    const fflags = ver === 2 ? 0 : (body[p + 8] << 8) | body[p + 9];
    let data = body.subarray(p + hdr, Math.min(body.length, p + hdr + size));
    p += hdr + size;
    if (size <= 0) continue;
    if (ver === 3) {
      if (fflags & 0x00c0) continue; // compressed / encrypted
      if (fflags & 0x0020) data = data.subarray(1); // grouping id
    } else if (ver === 4) {
      if (fflags & 0x0008 || fflags & 0x0004) continue; // compressed / encrypted
      let skip = 0;
      if (fflags & 0x0040) skip += 1;
      if (fflags & 0x0001) skip += 4; // data length indicator
      data = data.subarray(skip);
      if (fflags & 0x0002) data = unsync(data);
    }
    try {
      if (ID3_MAP[id]) {
        const v = clean(decodeText(data.subarray(1), data[0]));
        if (v && !out[ID3_MAP[id]]) out[ID3_MAP[id]] = v;
      } else if (id === "APIC" || id === "PIC") {
        const enc = data[0];
        let i, mime;
        if (id === "PIC") { const f = ascii(data, 1, 3).toLowerCase(); mime = f === "png" ? "image/png" : "image/jpeg"; i = 4; }
        else { const e = data.indexOf(0, 1); mime = latin1(data.subarray(1, e)).toLowerCase() || "image/jpeg"; i = e + 1; }
        const type = data[i];
        const d = termIndex(data, i + 1, enc);
        const img = data.subarray(d + termLen(enc));
        if (mime === "-->") continue; // linked image, not embedded
        if (!mime.includes("/")) mime = "image/" + (mime === "png" ? "png" : "jpeg");
        if (img.length > 16) pics.push({ type, mime, data: img });
      } else if ((id === "USLT" || id === "ULT") && !out.lyrics) {
        const enc = data[0];
        const d = termIndex(data, 4, enc);
        const t = decodeText(data.subarray(d + termLen(enc)), enc).replace(/\0+$/, "").trim();
        if (t) out.lyrics = t;
      }
    } catch { /* skip a malformed frame */ }
  }
  if (out.year) out.year = (String(out.year).match(/\d{4}/) || [""])[0];
  if (out.genre) out.genre = out.genre.replace(/^\(\d+\)/, "").trim() || out.genre;
  if (out.tlen && +out.tlen > 0) out.duration = +out.tlen / 1000;
  delete out.tlen;
  if (pics.length) { const pic = pics.find((x) => x.type === 3) || pics[0]; out.picture = { mime: pic.mime, data: pic.data }; }
  return out;
}

export function parseID3v1(b) {
  if (b.length < 128 || ascii(b, b.length - 128, 3) !== "TAG") return {};
  const t = b.subarray(b.length - 128);
  const f = (s, e) => latin1(t.subarray(s, e)).replace(/\0.*$/s, "").trim();
  const out = { title: f(3, 33), artist: f(33, 63), album: f(63, 93), year: f(93, 97) };
  if (t[125] === 0 && t[126]) out.track = String(t[126]);
  for (const k of Object.keys(out)) if (!out[k]) delete out[k];
  return out;
}

// Vorbis comment structure (little endian), as in FLAC and Ogg.
const VC_MAP = { TITLE: "title", ARTIST: "artist", ALBUM: "album", ALBUMARTIST: "albumArtist", "ALBUM ARTIST": "albumArtist",
  TRACKNUMBER: "track", DISCNUMBER: "disc", DATE: "year", YEAR: "year", GENRE: "genre", LYRICS: "lyrics", UNSYNCEDLYRICS: "lyrics" };
export function parseVorbisComment(b, o = 0) {
  const out = {};
  const vlen = le32(b, o); o += 4 + vlen;
  const n = le32(b, o); o += 4;
  const multi = {};
  for (let i = 0; i < n && o + 4 <= b.length; i++) {
    const len = le32(b, o); o += 4;
    const s = utf8.decode(b.subarray(o, o + len)); o += len;
    const eq = s.indexOf("=");
    if (eq < 1) continue;
    const key = s.slice(0, eq).toUpperCase(), val = s.slice(eq + 1).trim();
    if (key === "METADATA_BLOCK_PICTURE") {
      try { const pic = parseFlacPicture(b64(val)); if (pic && (!out.picture || pic.type === 3)) out.picture = pic; } catch {}
    } else if (key === "COVERART" && !out.picture) {
      try { out.picture = { mime: "image/jpeg", data: b64(val) }; } catch {}
    } else if (VC_MAP[key] && val) {
      (multi[VC_MAP[key]] ||= []).push(val);
    }
  }
  for (const [k, v] of Object.entries(multi)) out[k] = k === "artist" || k === "genre" ? v.join(", ") : v[0];
  if (out.year) out.year = (out.year.match(/\d{4}/) || [""])[0];
  if (out.picture) out.picture = { mime: out.picture.mime, data: out.picture.data };
  return out;
}
function b64(s) {
  const bin = atob(s.replace(/\s+/g, ""));
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
export function parseFlacPicture(b) {
  let o = 0;
  const type = be32(b, o); o += 4;
  const ml = be32(b, o); o += 4;
  const mime = latin1(b.subarray(o, o + ml)) || "image/jpeg"; o += ml;
  const dl = be32(b, o); o += 4 + dl;
  o += 16; // width, height, depth, colours
  const len = be32(b, o); o += 4;
  return { type, mime, data: b.subarray(o, o + len) };
}

async function parseFLAC(file, start) {
  const out = {};
  let pos = start + 4;
  for (let n = 0; n < 64 && pos + 4 <= file.size; n++) {
    const h = await readBytes(file, pos, pos + 4);
    const last = h[0] & 0x80, type = h[0] & 0x7f, len = (h[1] << 16) | (h[2] << 8) | h[3];
    if (type === 0 || type === 4 || type === 6) {
      const b = await readBytes(file, pos + 4, pos + 4 + len);
      if (type === 0) {
        const sr = (b[10] << 12) | (b[11] << 4) | (b[12] >> 4);
        const total = (b[13] & 0x0f) * 4294967296 + be32(b, 14);
        if (sr && total) out.duration = total / sr;
      } else if (type === 4) {
        const vc = parseVorbisComment(b, 0);
        const pic = out.picture;
        Object.assign(out, vc);
        if (pic && !vc.picture) out.picture = pic;
      } else if (type === 6) {
        const pic = parseFlacPicture(b);
        if (!out.picture || pic.type === 3) out.picture = { mime: pic.mime, data: pic.data, type: pic.type };
      }
    }
    pos += 4 + len;
    if (last) break;
  }
  if (out.picture) out.picture = { mime: out.picture.mime, data: out.picture.data };
  return out;
}

async function parseOgg(file, start) {
  const out = {};
  let buf = await readBytes(file, start, Math.min(file.size, start + 131072));
  let pos = 0, cur = [], packets = [];
  const need = async (n) => {
    if (n <= buf.length || start + buf.length >= file.size) return n <= buf.length;
    const more = await readBytes(file, start + buf.length, Math.min(file.size, start + Math.max(n, buf.length * 2)));
    const nb = new Uint8Array(buf.length + more.length); nb.set(buf); nb.set(more, buf.length); buf = nb;
    return n <= buf.length;
  };
  const concat = (parts) => { const t = parts.reduce((a, p) => a + p.length, 0); const u = new Uint8Array(t); let o = 0; for (const p of parts) { u.set(p, o); o += p.length; } return u; };
  for (let pages = 0; packets.length < 2 && pages < 400; pages++) {
    if (!(await need(pos + 27)) || ascii(buf, pos, 4) !== "OggS") break;
    const nseg = buf[pos + 26];
    if (!(await need(pos + 27 + nseg))) break;
    const lace = buf.subarray(pos + 27, pos + 27 + nseg);
    let dataLen = 0; for (const l of lace) dataLen += l;
    if (!(await need(pos + 27 + nseg + dataLen))) break;
    let d = pos + 27 + nseg;
    for (const l of lace) {
      cur.push(buf.subarray(d, d + l)); d += l;
      if (l < 255) { packets.push(concat(cur)); cur = []; if (packets.length >= 2) break; }
    }
    pos += 27 + nseg + dataLen;
  }
  let rate = 0, preskip = 0;
  const [p1, p2] = packets;
  if (p1 && ascii(p1, 1, 6) === "vorbis") rate = le32(p1, 12);
  else if (p1 && ascii(p1, 0, 8) === "OpusHead") { rate = 48000; preskip = p1[10] | (p1[11] << 8); }
  if (p2 && p2[0] === 3 && ascii(p2, 1, 6) === "vorbis") Object.assign(out, parseVorbisComment(p2, 7));
  else if (p2 && ascii(p2, 0, 8) === "OpusTags") Object.assign(out, parseVorbisComment(p2, 8));
  if (rate) {
    const tailStart = Math.max(0, file.size - 65536);
    const tail = await readBytes(file, tailStart, file.size);
    for (let i = tail.length - 14; i >= 0; i--) {
      if (tail[i] === 0x4f && tail[i + 1] === 0x67 && tail[i + 2] === 0x67 && tail[i + 3] === 0x53) {
        const g = le32(tail, i + 6) + le32(tail, i + 10) * 4294967296;
        if (g > 0 && g < 2 ** 50) out.duration = Math.max(0, g - preskip) / rate;
        break;
      }
    }
  }
  return out;
}

const BR = {
  "1-1": [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
  "1-2": [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
  "1-3": [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  "2-1": [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
  "2-2": [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
// MP3 duration: Xing/Info or VBRI frame count, else constant-bitrate estimate.
export function mp3Duration(b, audioStart, fileSize) {
  for (let i = 0; i + 4 < b.length && i < 65536; i++) {
    if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) continue;
    const v = (b[i + 1] >> 3) & 3, layer = 4 - ((b[i + 1] >> 1) & 3), bri = b[i + 2] >> 4, sri = (b[i + 2] >> 2) & 3;
    if (v === 1 || layer === 4 || bri === 0 || bri === 15 || sri === 3) continue;
    const mpeg1 = v === 3;
    const kbps = BR[(mpeg1 ? "1-" : "2-") + (mpeg1 ? layer : layer === 1 ? 1 : 2)][bri];
    const sr = SR[v][sri];
    const spf = layer === 1 ? 384 : layer === 3 && !mpeg1 ? 576 : 1152;
    const mono = (b[i + 3] >> 6) === 3;
    const xo = i + 4 + (mpeg1 ? (mono ? 17 : 32) : (mono ? 9 : 17));
    const tag = ascii(b, xo, 4);
    if ((tag === "Xing" || tag === "Info") && be32(b, xo + 4) & 1) {
      const frames = be32(b, xo + 8);
      if (frames) return (frames * spf) / sr;
    }
    if (ascii(b, i + 36, 4) === "VBRI") { const frames = be32(b, i + 36 + 14); if (frames) return (frames * spf) / sr; }
    // Validate the sync with a second frame header before trusting a CBR guess.
    const flen = layer === 1 ? Math.floor((12 * kbps * 1000) / sr + ((b[i + 2] >> 1) & 1)) * 4 : Math.floor(((spf / 8) * kbps * 1000) / sr) + ((b[i + 2] >> 1) & 1);
    if (i + flen + 1 < b.length && (b[i + flen] !== 0xff || (b[i + flen + 1] & 0xe0) !== 0xe0)) continue;
    return ((fileSize - audioStart - i) * 8) / (kbps * 1000);
  }
  return 0;
}

export async function parseTags(file) {
  const size = file.size;
  let out = {};
  if (!size) return out;
  try {
    const head = await readBytes(file, 0, Math.min(size, 65536));
    let start = 0;
    if (ascii(head, 0, 3) === "ID3") {
      const tagSize = syncsafe(head, 6) + 10 + (head[5] & 0x10 ? 10 : 0);
      const tag = tagSize <= head.length ? head.subarray(0, tagSize) : await readBytes(file, 0, Math.min(size, tagSize));
      out = parseID3v2(tag);
      start = tagSize;
    }
    let at = start ? await readBytes(file, start, Math.min(size, start + 65536)) : head;
    // Skip zero padding some taggers leave after the declared tag size.
    let z = 0; while (z < at.length && at[z] === 0) z++;
    if (z && z < at.length) { start += z; at = at.subarray(z); }
    const magic = ascii(at, 0, 4);
    if (magic === "fLaC") {
      const f = await parseFLAC(file, start);
      out = { ...out, ...f, picture: f.picture || out.picture };
    } else if (magic === "OggS") {
      const o = await parseOgg(file, start);
      out = { ...out, ...o, picture: o.picture || out.picture };
    } else if (/\.(mp3|mp2|mpga)$/i.test(file.name || "") || /mpeg/.test(file.type || "") || (at[0] === 0xff && (at[1] & 0xe0) === 0xe0)) {
      const hasV1 = size >= 128 && ascii(await readBytes(file, size - 128, size - 125), 0, 3) === "TAG";
      // Trust the audio frames over TLEN (some taggers write seconds instead of ms).
      const d = mp3Duration(at, start, size - (hasV1 ? 128 : 0));
      if (d) out.duration = d;
      else if (out.duration && out.duration < 1) delete out.duration;
      if (hasV1 && (!out.title || !out.artist)) {
        const v1 = parseID3v1(await readBytes(file, size - 128, size));
        for (const [k, v] of Object.entries(v1)) if (!out[k]) out[k] = v;
      }
    }
  } catch (e) { out.error = String(e && e.message || e); }
  if (!out.picture) delete out.picture;
  for (const k of Object.keys(out)) if (out[k] === "" || out[k] == null) delete out[k];
  return out;
}

// "Artist/Album/01 - Title.mp3" -> best-effort metadata from the path.
export function guessFromPath(path) {
  const parts = String(path || "").split(/[\\/]/).filter(Boolean);
  const file = parts.pop() || "";
  let name = file.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/_/g, " ").trim();
  const out = {};
  let m = name.match(/^(\d{1,3})[\s.\-)_]+(.+)$/);
  if (m) { out.track = String(+m[1]); name = m[2].trim(); }
  const dash = name.split(/\s+[-–—]\s+/);
  if (dash.length >= 2) { out.artist = dash[0].trim(); out.title = dash.slice(1).join(" - ").trim(); }
  else out.title = name;
  if (parts.length >= 1) out.album = parts[parts.length - 1];
  if (parts.length >= 2 && !out.artist) out.artist = parts[parts.length - 2];
  return out;
}
