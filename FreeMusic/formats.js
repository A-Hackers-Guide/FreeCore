// Pure text formats (no DOM, so they run and are tested in Node):
//   XSPF playlists (import / export), CUE sheets, LRC writing for the lyrics
//   sync tool, podcast transcripts (SRT / WebVTT / Podcasting 2.0 JSON / HTML),
//   Icecast now-playing lookup, and the compact share format for playlist links
//   and the party queue.

const XML_ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
export const xmlEscape = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => XML_ESC[c]);
// Numeric references outside Unicode (or to NUL) become U+FFFD instead of throwing.
const codePoint = (n) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "�");
export const xmlUnescape = (s) => String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&#x([0-9a-f]{1,8});/gi, (_, n) => codePoint(parseInt(n, 16))).replace(/&#(\d{1,10});/g, (_, n) => codePoint(+n))
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/* ------------------------------------------------------------------- XSPF */
// tracks: [{ location, title, creator, album, duration (s), image }]
export function toXSPF(name, tracks) {
  const t = (tag, v) => (v ? `      <${tag}>${xmlEscape(v)}</${tag}>\n` : "");
  const body = tracks.map((x) => "    <track>\n" + t("location", x.location) + t("title", x.title) + t("creator", x.creator) + t("album", x.album)
    + (x.duration > 0 ? `      <duration>${Math.round(x.duration * 1000)}</duration>\n` : "") + t("image", x.image) + "    </track>").join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<playlist version="1" xmlns="http://xspf.org/ns/0/">\n  <title>${xmlEscape(name)}</title>\n  <creator>FreeMusic</creator>\n  <trackList>\n${body}\n  </trackList>\n</playlist>\n`;
}
/* ----------------------------------------------------------- playlist caps */
// Playlist files come from anywhere: they're read up to these sizes, so a
// huge or hostile file can't hang the import.
export const MAX_PLAYLIST_BYTES = 8e6;
export const MAX_PLAYLIST_ENTRIES = 10000;
const capText = (text) => String(text || "").slice(0, MAX_PLAYLIST_BYTES);
const field = (v, n = 2000) => String(v || "").slice(0, n);

// XSPF: cut at the tags with indexOf instead of lazy regexes over the whole
// file (those rescan to the end for every unclosed <track>: quadratic).
export function parseXSPF(text) {
  const s = capText(text);
  const tag = (src, name) => {
    const m = new RegExp(`<${name}(?:\\s[^>]*)?>`, "i").exec(src);
    if (!m) return "";
    const open = m.index + m[0].length;
    const close = src.toLowerCase().indexOf(`</${name.toLowerCase()}>`, open);
    return close < 0 ? "" : field(xmlUnescape(src.slice(open, close)).trim());
  };
  const lower = s.toLowerCase();
  const ls = lower.indexOf("<tracklist"), le = lower.lastIndexOf("</tracklist>");
  const listBody = ls >= 0 && le > ls ? s.slice(s.indexOf(">", ls) + 1, le) : "";
  const head = ls >= 0 ? s.slice(0, ls) + (le > ls ? s.slice(le) : "") : s;
  const entries = [];
  for (const part of listBody.split(/<track(?=[\s>])/i).slice(1)) {
    if (entries.length >= MAX_PLAYLIST_ENTRIES) break;
    const end = part.toLowerCase().indexOf("</track>");
    if (end < 0) continue;
    const b = part.slice(part.indexOf(">") + 1, end);
    const dur = parseInt(tag(b, "duration"), 10);
    entries.push({ loc: tag(b, "location"), info: { title: tag(b, "title"), artist: tag(b, "creator"), album: tag(b, "album"), duration: dur > 0 ? dur / 1000 : -1 } });
  }
  return { name: tag(head, "title").slice(0, 200), entries };
}

/* ---------------------------------------------------------------- M3U / PLS */
export function parseM3U(text) {
  const out = [];
  let info = {}, name = "";
  for (const raw of capText(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#EXTINF:")) {
      const m = /^#EXTINF:\s*(-?[\d.]{1,12})[^,]*,(.*)$/.exec(line);
      if (m) {
        const disp = field(m[2].trim(), 600);
        const i = disp.indexOf(" - ");
        info = { duration: +m[1], title: i > 0 ? disp.slice(i + 3) : disp, artist: i > 0 ? disp.slice(0, i) : "" };
      }
    } else if (line.startsWith("#PLAYLIST:")) name = field(line.slice(10).trim(), 200);
    else if (!line.startsWith("#")) { out.push({ loc: field(line), info }); info = {}; if (out.length >= MAX_PLAYLIST_ENTRIES) break; }
  }
  return { name, entries: out };
}
// PLS (classic desktop player / internet radio playlists), the other format radio sites hand out.
export function parsePLS(text) {
  const f = new Map(), ti = new Map(), le = new Map();
  const by = { file: f, title: ti, length: le };
  for (const raw of capText(text).split(/\r?\n/)) {
    const m = /^\s*(File|Title|Length)(\d{1,6})\s*=\s*(.*)$/i.exec(raw);
    if (!m) continue;
    const map = by[m[1].toLowerCase()];
    if (map === f && !f.has(+m[2]) && f.size >= MAX_PLAYLIST_ENTRIES) continue;
    map.set(+m[2], field(m[3].trim()));
  }
  const entries = [...f.keys()].sort((a, b) => a - b).map((k) => {
    const disp = ti.get(k) || "";
    const i = disp.indexOf(" - ");
    return { loc: f.get(k), info: { duration: +le.get(k) || -1, title: i > 0 ? disp.slice(i + 3) : disp, artist: i > 0 ? disp.slice(0, i) : "" } };
  });
  return { name: "", entries };
}

/* -------------------------------------------------------------------- CUE */
const cueTime = (s) => { const m = /^(\d+):(\d{1,2}):(\d{1,2})$/.exec(String(s).trim()); return m ? +m[1] * 60 + +m[2] + +m[3] / 75 : NaN; };
const unq = (s) => String(s || "").trim().replace(/^"(.*)"$/, "$1");
// -> { title, performer, genre, date, files: [{ name, tracks: [{ n, title, performer, start }] }] }
export function parseCUE(text) {
  const out = { title: "", performer: "", genre: "", date: "", files: [] };
  let file = null, track = null;
  for (const raw of String(text || "").replace(/^﻿/, "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^(\S+)\s*(.*)$/.exec(line);
    const cmd = m[1].toUpperCase(), arg = m[2];
    if (cmd === "REM") { const r = /^(GENRE|DATE)\s+(.*)$/i.exec(arg); if (r && !track) out[r[1].toLowerCase()] = unq(r[2]); }
    else if (cmd === "FILE") { const f = /^("([^"]*)"|(\S+))/.exec(arg); file = { name: f ? f[2] || f[3] : arg, tracks: [] }; out.files.push(file); track = null; }
    else if (cmd === "TRACK") { if (!file) { file = { name: "", tracks: [] }; out.files.push(file); } track = { n: parseInt(arg, 10) || file.tracks.length + 1, title: "", performer: "", start: NaN }; file.tracks.push(track); }
    else if (cmd === "TITLE") { if (track) track.title = unq(arg); else out.title = unq(arg); }
    else if (cmd === "PERFORMER") { if (track) track.performer = unq(arg); else out.performer = unq(arg); }
    else if (cmd === "INDEX" && track) { const r = /^(\d+)\s+(\S+)/.exec(arg); if (r && +r[1] === 1) track.start = cueTime(r[2]); else if (r && +r[1] === 0 && isNaN(track.start)) track.pre = cueTime(r[2]); }
  }
  for (const f of out.files) f.tracks = f.tracks.filter((t) => isFinite(t.start)).sort((a, b) => a.start - b.start);
  return out;
}
// Tracks of one FILE with start / end / duration filled in (the last one ends
// at `total` seconds when known).
export function cueTracks(cue, fileIndex = 0, total = 0) {
  const f = cue.files[fileIndex];
  if (!f) return [];
  return f.tracks.map((t, i) => {
    const next = f.tracks[i + 1];
    const end = next ? next.start : total > t.start ? total : null;
    return { n: t.n, title: t.title || `Track ${t.n}`, artist: t.performer || cue.performer || "", album: cue.title || "", start: t.start, end, duration: end != null ? end - t.start : 0 };
  });
}

/* -------------------------------------------------------------------- LRC */
// LRC text -> [{ t: seconds, text }] sorted by time ([offset:] honoured).
export function parseLRC(text) {
  const out = [];
  let offset = 0;
  for (const line of String(text || "").split(/\r?\n/)) {
    const off = /^\[offset:\s*([+-]?\d+)\]/i.exec(line);
    if (off) { offset = +off[1] / 1000; continue; }
    const stamps = [...line.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
    if (!stamps.length) continue;
    const words = line.replace(/\[[^\]]*\]/g, "").trim();
    for (const s of stamps) out.push({ t: Math.max(0, +s[1] * 60 + parseFloat(s[2].replace(":", ".")) - offset), text: words });
  }
  return out.sort((a, b) => a.t - b.t);
}

export function lrcTime(sec) {
  sec = Math.max(0, sec || 0);
  const m = Math.floor(sec / 60), s = sec - m * 60;
  const cs = Math.round(s * 100);
  const ss = Math.floor(cs / 100), frac = cs % 100;
  return `[${String(m + (ss >= 60 ? 1 : 0)).padStart(2, "0")}:${String(ss % 60).padStart(2, "0")}.${String(frac).padStart(2, "0")}]`;
}
// lines: strings; stamps: seconds (null = not synced, line is dropped).
export function buildLRC(lines, stamps, { title, artist, album, offsetMs } = {}) {
  const head = [];
  if (title) head.push(`[ti:${title}]`);
  if (artist) head.push(`[ar:${artist}]`);
  if (album) head.push(`[al:${album}]`);
  if (offsetMs) head.push(`[offset:${Math.round(offsetMs)}]`);
  head.push("[re:FreeMusic lyrics sync]");
  const body = [];
  lines.forEach((l, i) => { if (stamps[i] != null && isFinite(stamps[i])) body.push(lrcTime(stamps[i]) + String(l).trim()); });
  return [...head, ...body].join("\n") + "\n";
}
// Lyrics text -> lines worth timing (blank lines collapsed, LRC stamps removed).
export function lyricLines(text) {
  return String(text || "").split(/\r?\n/).map((l) => l.replace(/\[[^\]]*\]/g, "").trim()).filter((l, i, a) => l || (i > 0 && a[i - 1]));
}

/* ------------------------------------------------------------ transcripts */
const ts = (s) => {
  const m = /(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?/.exec(String(s || ""));
  return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + (m[4] ? +m[4].padEnd(3, "0") / 1000 : 0) : NaN;
};
// -> [{ t, end, text, speaker }]. `type` is the feed's MIME type (or a file name).
export function parseTranscript(text, type = "") {
  const s = String(text || "").replace(/^﻿/, "");
  type = String(type).toLowerCase();
  if (type.includes("json") || /^\s*[{[]/.test(s)) {
    try {
      const j = JSON.parse(s);
      const segs = Array.isArray(j) ? j : j.segments || [];
      const out = segs.map((x) => ({ t: +x.startTime || 0, end: +x.endTime || 0, text: String(x.body || x.text || "").trim(), speaker: x.speaker || "" })).filter((x) => x.text);
      return mergeSpeakers(out);
    } catch { return []; }
  }
  if (type.includes("html") || /^\s*</.test(s) && !/-->/.test(s)) {
    const plain = xmlUnescape(s.replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n").replace(/<[^>]+>/g, "")).split(/\n+/).map((x) => x.trim()).filter(Boolean);
    return plain.map((text) => ({ t: NaN, end: NaN, text, speaker: "" }));
  }
  // SRT / WebVTT cues.
  const out = [];
  for (const block of s.split(/\r?\n\s*\r?\n/)) {
    const lines = block.split(/\r?\n/).filter((l) => l.trim() && !/^WEBVTT|^NOTE\b/.test(l));
    const k = lines.findIndex((l) => l.includes("-->"));
    if (k < 0) continue;
    const [a, b] = lines[k].split("-->");
    let body = lines.slice(k + 1).join(" ").trim();
    let speaker = "";
    const v = /^<v(?:\.[^ >]*)?\s+([^>]+)>/.exec(body);
    if (v) speaker = v[1].trim();
    body = body.replace(/<[^>]+>/g, "").trim();
    const sp = /^([A-Z][\w .'-]{0,30}):\s+(.*)$/.exec(body);
    if (!speaker && sp) { speaker = sp[1]; body = sp[2]; }
    if (body) out.push({ t: ts(a), end: ts(b), text: body, speaker });
  }
  return mergeSpeakers(out);
}
// Join consecutive short cues of the same speaker into paragraphs.
function mergeSpeakers(list) {
  const out = [];
  for (const x of list) {
    const last = out[out.length - 1];
    if (last && last.speaker === x.speaker && last.text.length < 280 && (!isFinite(x.t) || x.t - (last.end || last.t) < 2.5)) { last.text += " " + x.text; last.end = x.end; }
    else out.push({ ...x });
  }
  return out;
}

/* ------------------------------------------------------- Icecast metadata */
// Icecast 2.4+ serves /status-json.xsl (with CORS). Finds the title of the
// mount that matches the stream address.
export function icecastStatusURL(streamUrl) {
  try { const u = new URL(streamUrl); return u.origin + "/status-json.xsl"; } catch { return ""; }
}
export function icecastTitle(json, streamUrl) {
  const stats = json && json.icestats;
  if (!stats) return "";
  const src = [].concat(stats.source || []).filter(Boolean);
  if (!src.length) return "";
  let path = "";
  try { path = new URL(streamUrl).pathname.replace(/\/+$/, ""); } catch {}
  const pick = (path && src.find((s) => { try { return new URL(s.listenurl).pathname.replace(/\/+$/, "") === path; } catch { return false; } })) || (src.length === 1 ? src[0] : null);
  if (!pick) return "";
  const t = [pick.artist, pick.title].filter(Boolean).join(" - ") || "";
  return cleanOnAir(t, pick.server_name || "");
}
// Drops station slogans and URLs that some stations put in their title.
export function cleanOnAir(t, station = "") {
  t = String(t || "").replace(/\s+/g, " ").trim();
  if (!t || t.length < 3) return "";
  if (/^(https?:\/\/|www\.)/i.test(t) || /tracklist:|^\W+$/i.test(t)) return "";
  if (station && t.toLowerCase() === String(station).toLowerCase()) return "";
  if (/^(unknown|untitled|live|on air|advert|commercial|jingle)\b/i.test(t)) return "";
  return t.slice(0, 160);
}
// "Artist - Title" -> { artist, title } (best effort).
export function splitOnAir(t) {
  const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(String(t || ""));
  return m ? { artist: m[1].trim(), title: m[2].trim() } : { artist: "", title: String(t || "").trim() };
}

/* ------------------------------------------------------- share format */
// Compact, legal-only track references. Local files are never shared.
//   a: Internet Archive file  [ "a", ident, file, title, artist, album, duration ]
//   b: LibriVox chapter       [ "b", ident, file, title, artist, album, duration ]
//   r: radio station          [ "r", uuid, name, favicon ]
//   p: podcast episode        [ "p", podId, guid, title, show, src, art, duration ]
export function shareRef(t) {
  if (!t) return null;
  const d = Math.round(t.duration || 0);
  if ((t.kind === "archive" || t.kind === "book") && t.ident && t.file) return [t.kind === "book" ? "b" : "a", t.ident, t.file, t.title || "", t.artist || "", t.album || "", d];
  if (t.kind === "radio" && t.uuid) return ["r", t.uuid, t.title || "", t.art || ""];
  if (t.kind === "podcast" && t.podId && t.src && /^https:\/\//.test(t.src)) return ["p", String(t.podId), t.guid || "", t.title || "", t.artist || "", t.src, t.art || "", d];
  return null;
}
const IDENT = /^[A-Za-z0-9._-]{1,120}$/;
const str = (v, n = 300) => String(v == null ? "" : v).slice(0, n);
export const archiveFileURL = (ident, file) => `https://archive.org/download/${encodeURIComponent(ident)}/${String(file).split("/").map(encodeURIComponent).join("/")}`;
// Rebuilds a playable track from a reference, validating every field. Radio
// stations come back without a stream address: the receiver looks the uuid up
// in Radio Browser itself instead of trusting a URL from someone else.
export function fromShareRef(r) {
  if (!Array.isArray(r)) return null;
  const k = r[0];
  if ((k === "a" || k === "b") && IDENT.test(r[1] || "") && typeof r[2] === "string" && r[2] && !r[2].includes("..")) {
    const ident = r[1], file = str(r[2], 400);
    return { id: "a:" + ident + "/" + file, kind: k === "b" ? "book" : "archive", ident, file, title: str(r[3]) || file.replace(/\.[^.]+$/, ""), artist: str(r[4]), album: str(r[5]),
      duration: Math.max(0, +r[6] || 0), art: `https://archive.org/services/img/${encodeURIComponent(ident)}`, src: archiveFileURL(ident, file) };
  }
  if (k === "r" && /^[0-9a-f-]{36}$/i.test(r[1] || "")) {
    const art = /^https:\/\//.test(r[3] || "") ? str(r[3], 500) : "";
    return { id: "r:" + r[1], kind: "radio", uuid: r[1], title: str(r[2], 120) || "Radio station", artist: "Live radio", art, src: "", needsLookup: true };
  }
  if (k === "p" && /^https:\/\//.test(r[5] || "")) {
    return { id: "e:" + hashStr(str(r[1], 60) + "|" + str(r[2], 300)), kind: "podcast", podId: str(r[1], 60), guid: str(r[2], 300), title: str(r[3]) || "Episode", artist: str(r[4]), album: str(r[4]),
      src: str(r[5], 1000), art: /^https:\/\//.test(r[6] || "") ? str(r[6], 500) : "", duration: Math.max(0, +r[7] || 0) };
  }
  return null;
}
// Same hash as store.js (podcast episode ids must match for resume positions).
export function hashStr(s) {
  let h1 = 0x811c9dc5, h2 = 0x1b873593;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822507); }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}
// Base64url without padding.
export function b64urlEncode(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function b64urlDecode(str) {
  const s = String(str).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "===".slice((s.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
// Runs bytes through a (de)compression stream, stopping once the output passes
// `max` bytes: a short link can't inflate into gigabytes.
export const MAX_SHARE_BYTES = 2e6;
async function pipe(bytes, stream, max = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (got > max) { try { await reader.cancel(); } catch {} throw new Error("That link is too big."); }
    parts.push(value);
  }
  const out = new Uint8Array(got);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
// Object -> "z<deflated base64url>" (or "j<base64url>" without CompressionStream).
export async function packShare(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream === "function") { try { return "z" + b64urlEncode(await pipe(raw, new CompressionStream("deflate-raw"))); } catch {} }
  return "j" + b64urlEncode(raw);
}
export async function unpackShare(code) {
  const c = String(code || "").trim();
  if (c.length > MAX_SHARE_BYTES * 1.5) throw new Error("That link is too big.");
  let bytes;
  try { bytes = b64urlDecode(c.slice(1)); } catch { throw new Error("That link is damaged."); }
  if (c[0] === "z") {
    if (typeof DecompressionStream !== "function") throw new Error("This browser can't open compressed links.");
    bytes = await pipe(bytes, new DecompressionStream("deflate-raw"), MAX_SHARE_BYTES);
  } else if (c[0] !== "j") throw new Error("That link is damaged.");
  if (bytes.length > MAX_SHARE_BYTES) throw new Error("That link is too big.");
  return JSON.parse(new TextDecoder().decode(bytes));
}
