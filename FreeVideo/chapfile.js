// Chapters from files (no DOM, unit-tested in tests/v7.test.mjs):
//  * chapter files: WebVTT chapter tracks, SRT, FFmetadata, OGM-style
//    "CHAPTER01=" lists and plain "0:00 Title" lists, and WebVTT export;
//  * chapters embedded in your own video files, read on the device:
//    MP4/M4V/MOV (the "chpl" list and QuickTime chapter text tracks) and
//    Matroska/WebM (the Chapters element).
// chapters: [{ start (seconds), title }]

import { parseSubtitles, formatTimestamp } from "./subs.js";

// Hostile files: at most MAX_CHAPTERS chapters, and a title is cut before the
// tag-stripping regex runs (a 2 MB title of "<<<<" was quadratic).
export const MAX_CHAPTERS = 2000;
const tidy = (list) => {
  const out = list.filter((c) => c && isFinite(c.start) && c.start >= 0).slice(0, MAX_CHAPTERS)
    .map((c) => ({ start: Math.round(c.start * 1000) / 1000, title: String(c.title || "").slice(0, 1000).replace(/<[^<>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 120) }))
    .sort((a, b) => a.start - b.start);
  return out.filter((c, i) => i === 0 || c.start - out[i - 1].start > 0.05).map((c, i) => ({ ...c, title: c.title || `Chapter ${i + 1}` }));
};
// "1:02:03.5", "02:03", "123.4" -> seconds
function clock(s) {
  const m = String(s).trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:[.,]\d+)?)$/);
  if (m) return (+m[1] || 0) * 3600 + +m[2] * 60 + parseFloat(m[3].replace(",", "."));
  return NaN;
}

/* ------------------------------------------------------- chapter files */

export function parseChapterFile(text = "", name = "") {
  const t = String(text).replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  // FFmetadata ([CHAPTER] blocks)
  if (/^;FFMETADATA/i.test(t.trimStart()) || /\n\[CHAPTER\]/i.test("\n" + t)) {
    const out = [];
    for (const block of t.split(/\n\[CHAPTER\]\s*\n/i).slice(1)) {
      const kv = {};
      for (const line of block.split("\n")) { if (/^\[/.test(line)) break; const i = line.indexOf("="); if (i > 0) kv[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim(); }
      const [num, den] = String(kv.timebase || "1/1000").split("/").map(Number);
      const base = num > 0 && den > 0 ? num / den : 0.001;
      if (kv.start != null && isFinite(+kv.start)) out.push({ start: +kv.start * base, title: kv.title || "" });
    }
    return tidy(out);
  }
  // OGM / simple chapter format: CHAPTER01=00:00:00.000 / CHAPTER01NAME=Intro
  if (/^CHAPTER\d+\s*=/im.test(t)) {
    const times = {}, names = {};
    for (const line of t.split("\n")) {
      let m = line.match(/^CHAPTER(\d+)NAME\s*=(.*)$/i);
      if (m) { names[+m[1]] = m[2].trim(); continue; }
      m = line.match(/^CHAPTER(\d+)\s*=(.*)$/i);
      if (m) times[+m[1]] = clock(m[2]);
    }
    return tidy(Object.keys(times).map((k) => ({ start: times[k], title: names[k] || "" })));
  }
  // WebVTT / SRT cues: each cue is a chapter.
  if (/^WEBVTT/.test(t.trimStart()) || /\.(vtt|srt)$/i.test(name) || /-->/.test(t)) {
    return tidy(parseSubtitles(t, name).map((c) => ({ start: c.start, title: c.text.split("\n")[0] })));
  }
  // Plain list: "0:00 Intro", "00:01:02.500 - Part two", "(12:30) Title"
  const out = [];
  for (const raw of t.split("\n")) {
    const m = raw.trim().match(/^(?:[-*•]\s*)?\(?((?:\d+:)?\d{1,2}:\d{1,2}(?:[.,]\d+)?)\)?\s*(?:[-–—:|.]\s*)?(.*)$/);
    if (m && isFinite(clock(m[1]))) out.push({ start: clock(m[1]), title: m[2] });
  }
  return tidy(out);
}

// WebVTT chapter track. The last chapter ends at `duration` (or a minute later).
export function chaptersToVtt(chapters = [], duration = 0) {
  const ch = tidy(chapters);
  const lines = ["WEBVTT", "", "NOTE Chapters saved by FreeVideo", ""];
  ch.forEach((c, i) => {
    const end = i + 1 < ch.length ? ch[i + 1].start : duration > c.start ? duration : c.start + 60;
    lines.push(String(i + 1), `${formatTimestamp(c.start)} --> ${formatTimestamp(end)}`, c.title.replace(/-->/g, "→"), "");
  });
  return lines.join("\n");
}

/* --------------------------------------------------------- MP4 / MOV */

const u32 = (b, o) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
const u64 = (b, o) => u32(b, o) * 4294967296 + u32(b, o + 4);
const fourcc = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
const utf8 = (b) => { try { return new TextDecoder("utf-8").decode(b); } catch { return String.fromCharCode(...b); } };

// Child boxes of b[start, end): [{ type, start (payload), end }]
export function mp4Boxes(b, start = 0, end = b.length) {
  const out = [];
  let o = start;
  while (o + 8 <= end) {
    let size = u32(b, o), hdr = 8;
    const type = fourcc(b, o + 4);
    if (size === 1) { if (o + 16 > end) break; size = u64(b, o + 8); hdr = 16; }
    else if (size === 0) size = end - o;
    if (size < hdr || o + size > end) break;
    out.push({ type, start: o + hdr, end: o + size });
    o += size;
  }
  return out;
}
const child = (b, box, type) => box && mp4Boxes(b, box.start, box.end).find((x) => x.type === type);
const children = (b, box, type) => (box ? mp4Boxes(b, box.start, box.end).filter((x) => x.type === type) : []);

// Nero "chpl" payload: version, flags, [reserved u32 if version 1], count u8, then (u64 start in 100 ns, u8 len, title).
export function parseChpl(b, start = 0, end = b.length) {
  let o = start;
  const version = b[o]; o += 4;
  if (version === 1) o += 4;
  const n = b[o]; o += 1;
  const out = [];
  for (let i = 0; i < n && o + 9 <= end; i++) {
    const t = u64(b, o); o += 8;
    const len = b[o]; o += 1;
    const title = utf8(b.subarray(o, Math.min(end, o + len))); o += len;
    out.push({ start: t / 1e7, title });
  }
  return tidy(out);
}

// moov bytes -> { chpl: chapters|null, qt: { offsets, sizes, times } | null }
// (QuickTime chapter tracks need the sample bytes, read separately.)
export function mp4ChapterInfo(moov) {
  const root = { start: 0, end: moov.length };
  const top = mp4Boxes(moov, 0, moov.length);
  const moovBox = top.find((x) => x.type === "moov") || root;
  const udta = child(moov, moovBox, "udta");
  const chplBox = child(moov, udta, "chpl");
  const chpl = chplBox ? parseChpl(moov, chplBox.start, chplBox.end) : null;
  // QuickTime: a track whose tref/chap points at a text track.
  let qt = null;
  const traks = children(moov, moovBox, "trak");
  const idOf = (trak) => { const tkhd = child(moov, trak, "tkhd"); if (!tkhd) return -1; const v = moov[tkhd.start]; return u32(moov, tkhd.start + (v === 1 ? 20 : 12)); };
  let chapId = -1;
  for (const t of traks) { const chap = child(moov, child(moov, t, "tref"), "chap"); if (chap && chap.end - chap.start >= 4) { chapId = u32(moov, chap.start); break; } }
  const ct = chapId >= 0 && traks.find((t) => idOf(t) === chapId);
  if (ct) {
    const mdia = child(moov, ct, "mdia"), mdhd = child(moov, mdia, "mdhd"), stbl = child(moov, child(moov, mdia, "minf"), "stbl");
    if (mdhd && stbl) {
      const v = moov[mdhd.start];
      const scale = u32(moov, mdhd.start + (v === 1 ? 20 : 12)) || 1;
      const stts = child(moov, stbl, "stts"), stsz = child(moov, stbl, "stsz"), stsc = child(moov, stbl, "stsc");
      const stco = child(moov, stbl, "stco"), co64 = child(moov, stbl, "co64");
      if (stts && stsz && stsc && (stco || co64)) {
        // Entry counts come from the file: never loop past what the box can
        // hold (a count of 0xFFFFFFFF used to spin for many seconds), nor past 1000.
        const count = (b, at, head, size) => Math.max(0, Math.min(u32(moov, at) || 0, Math.floor((b.end - b.start - head) / size), 1000));
        const times = []; let t = 0;
        for (let i = 0, n = count(stts, stts.start + 4, 8, 8); i < n && times.length < 1000; i++) { const cnt = u32(moov, stts.start + 8 + i * 8), d = u32(moov, stts.start + 12 + i * 8); for (let k = 0; k < cnt && times.length < 1000; k++) { times.push(t / scale); t += d; } }
        const fixed = u32(moov, stsz.start + 4);
        const sizes = []; for (let i = 0, n = fixed ? Math.min(u32(moov, stsz.start + 8) || 0, 1000) : count(stsz, stsz.start + 8, 12, 4); i < n; i++) sizes.push(fixed || u32(moov, stsz.start + 12 + i * 4));
        const chunks = []; const co = co64 || stco;
        for (let i = 0, n = count(co, co.start + 4, 8, co64 ? 8 : 4); i < n; i++) chunks.push(co64 ? u64(moov, co.start + 8 + i * 8) : u32(moov, co.start + 8 + i * 4));
        // stsc: runs of chunks with the same samples-per-chunk.
        const runs = []; for (let i = 0, n = count(stsc, stsc.start + 4, 8, 12); i < n; i++) runs.push({ first: u32(moov, stsc.start + 8 + i * 12), per: u32(moov, stsc.start + 12 + i * 12) });
        const offsets = []; let s = 0;
        for (let c = 0; c < chunks.length && s < sizes.length; c++) {
          const run = runs.filter((r) => r.first <= c + 1).pop();
          let off = chunks[c];
          for (let k = 0; k < (run ? run.per : 1) && s < sizes.length; k++) { offsets.push(off); off += sizes[s]; s++; }
        }
        const n = Math.min(times.length, sizes.length, offsets.length);
        if (n) qt = { offsets: offsets.slice(0, n), sizes: sizes.slice(0, n), times: times.slice(0, n) };
      }
    }
  }
  return { chpl: chpl && chpl.length ? chpl : null, qt };
}
// A QuickTime text sample: u16 length + text (UTF-8, or UTF-16 with a BOM).
export function qtTextSample(b) {
  if (b.length < 2) return "";
  const n = Math.min(b.length - 2, (b[0] << 8) | b[1]);
  const s = b.subarray(2, 2 + n);
  if (s[0] === 0xfe && s[1] === 0xff) { try { return new TextDecoder("utf-16be").decode(s.subarray(2)); } catch { return ""; } }
  return utf8(s);
}

/* --------------------------------------------------- Matroska / WebM */

// EBML variable-length integers. id keeps its marker bits; size drops them.
export function vint(b, o, keepMarker = false) {
  const first = b[o];
  if (first === undefined) return null;
  let len = 1, mask = 0x80;
  while (len <= 8 && !(first & mask)) { len++; mask >>= 1; }
  if (len > 8 || o + len > b.length) return null;
  let v = keepMarker ? first : first & (mask - 1);
  let allOnes = (first & (mask - 1)) === mask - 1;
  for (let i = 1; i < len; i++) { v = v * 256 + b[o + i]; if (b[o + i] !== 0xff) allOnes = false; }
  return { value: v, len, unknown: !keepMarker && allOnes };
}
// Elements in b[start, end): [{ id, start (data), end, unknown }]
export function ebmlElements(b, start = 0, end = b.length) {
  const out = [];
  let o = start;
  while (o < end) {
    const id = vint(b, o, true); if (!id) break;
    const sz = vint(b, o + id.len); if (!sz) break;
    const ds = o + id.len + sz.len;
    const de = sz.unknown ? end : Math.min(end, ds + sz.value);
    out.push({ id: id.value, at: o, start: ds, end: de, unknown: sz.unknown, full: sz.unknown || ds + sz.value <= end });
    if (sz.unknown) break;
    o = ds + sz.value;
  }
  return out;
}
// EBML unsigned ints are at most 8 bytes; a longer one is broken (NaN, then skipped).
const uint = (b, el) => { if (el.end - el.start > 8) return NaN; let v = 0; for (let i = el.start; i < el.end; i++) v = v * 256 + b[i]; return v; };
export const MKV = { EBML: 0x1a45dfa3, Segment: 0x18538067, SeekHead: 0x114d9b74, Seek: 0x4dbb, SeekID: 0x53ab, SeekPosition: 0x53ac, Chapters: 0x1043a770, Cluster: 0x1f43b675,
  EditionEntry: 0x45b9, EditionFlagDefault: 0x45db, ChapterAtom: 0xb6, ChapterTimeStart: 0x91, ChapterFlagHidden: 0x98, ChapterFlagEnabled: 0x4598, ChapterDisplay: 0x80, ChapString: 0x85 };

// The payload of a Chapters element -> chapters (default edition, top-level atoms, hidden ones skipped).
export function parseMkvChaptersElement(b, start = 0, end = b.length) {
  const eds = ebmlElements(b, start, end).filter((e) => e.id === MKV.EditionEntry);
  if (!eds.length) return [];
  const ed = eds.find((e) => ebmlElements(b, e.start, e.end).some((x) => x.id === MKV.EditionFlagDefault && uint(b, x) === 1)) || eds[0];
  const out = [];
  for (const atom of ebmlElements(b, ed.start, ed.end).filter((e) => e.id === MKV.ChapterAtom).slice(0, MAX_CHAPTERS)) {
    const kids = ebmlElements(b, atom.start, atom.end);
    const ts = kids.find((x) => x.id === MKV.ChapterTimeStart);
    if (!ts) continue;
    if (kids.some((x) => x.id === MKV.ChapterFlagHidden && uint(b, x) === 1)) continue;
    if (kids.some((x) => x.id === MKV.ChapterFlagEnabled && uint(b, x) === 0)) continue;
    const disp = kids.find((x) => x.id === MKV.ChapterDisplay);
    const str = disp && ebmlElements(b, disp.start, disp.end).find((x) => x.id === MKV.ChapString);
    out.push({ start: uint(b, ts) / 1e9, title: str ? utf8(b.subarray(str.start, str.end)) : "" });
  }
  return tidy(out);
}
// The head of a Matroska file -> { chapters } if the Chapters element is in
// it, or { seek: absolute byte offset } where a SeekHead says it is, or null.
export function mkvChapterInfo(head) {
  const top = ebmlElements(head, 0, head.length);
  const seg = top.find((e) => e.id === MKV.Segment);
  if (!seg) return null;
  let seek = null;
  for (const el of ebmlElements(head, seg.start, head.length)) {
    if (el.id === MKV.Chapters) return el.full ? { chapters: parseMkvChaptersElement(head, el.start, el.end) } : { seek: el.at, partial: true };
    if (el.id === MKV.SeekHead) {
      for (const s of ebmlElements(head, el.start, el.end).filter((x) => x.id === MKV.Seek)) {
        const k = ebmlElements(head, s.start, s.end);
        const id = k.find((x) => x.id === MKV.SeekID), pos = k.find((x) => x.id === MKV.SeekPosition);
        if (id && pos && uint(head, id) === MKV.Chapters) seek = seg.start + uint(head, pos);
      }
    }
    if (el.id === MKV.Cluster || !el.full) break;
  }
  return seek != null ? { seek } : null;
}

/* ----------------------------------------------- reading a File / Blob */

const MAX_MOOV = 64 * 1024 * 1024;
const read = async (blob, start, end) => new Uint8Array(await blob.slice(start, end).arrayBuffer());

// Chapters embedded in a local video file, or [] (never throws).
export async function readEmbeddedChapters(blob, name = "") {
  try {
    if (!blob || !blob.size) return [];
    const head = await read(blob, 0, Math.min(blob.size, 1024 * 1024));
    if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) {
      const info = mkvChapterInfo(head);
      if (!info) return [];
      if (info.chapters) return info.chapters;
      const at = Math.max(0, info.seek);
      const b = await read(blob, at, Math.min(blob.size, at + 2 * 1024 * 1024));
      const el = ebmlElements(b, 0, b.length).find((e) => e.id === MKV.Chapters);
      return el ? parseMkvChaptersElement(b, el.start, el.end) : [];
    }
    if (fourcc(head, 4) !== "ftyp" && !/\.(mp4|m4v|mov|m4a)$/i.test(name)) return [];
    // Walk the top-level boxes by their headers to find moov (it can be at the end).
    // Real files have a handful of top-level boxes (thousands for fragmented
    // MP4 with moov first); millions of tiny ones would mean millions of reads.
    let o = 0, boxes = 0;
    while (o + 8 <= blob.size) {
      if (++boxes > 10000) return [];
      const hb = o + 16 <= head.length ? head.subarray(o, o + 16) : await read(blob, o, Math.min(blob.size, o + 16));
      let size = u32(hb, 0), hdr = 8;
      const type = fourcc(hb, 4);
      if (size === 1) { size = u64(hb, 8); hdr = 16; } else if (size === 0) size = blob.size - o;
      if (size < hdr) return [];
      if (type === "moov") {
        if (size > MAX_MOOV) return [];
        const moov = await read(blob, o, o + size);
        const { chpl, qt } = mp4ChapterInfo(moov);
        if (qt && qt.times.length) {
          const out = [];
          for (let i = 0; i < qt.times.length && i < 300; i++) {
            const s = await read(blob, qt.offsets[i], qt.offsets[i] + Math.min(qt.sizes[i], 1024));
            out.push({ start: qt.times[i], title: qtTextSample(s) });
          }
          const ch = tidy(out);
          if (ch.length) return ch;
        }
        return chpl || [];
      }
      o += size;
    }
    return [];
  } catch { return []; }
}
