// Network streams the user brings: M3U / M3U8 playlists (channel lists) and
// XMLTV programme guides. Pure functions (no DOM), unit-tested in node.
// Nothing is bundled: every URL and file comes from the user.

const MAX_CHANNELS = 20000;
export const MAX_TEXT = 40 * 1024 * 1024;
const UNSUPPORTED = /^(rtmp|rtsp|rtp|udp|mms|srt|acestream|magnet):/i;

// A direct link the player may load: http(s) only (never javascript:, data:,
// blob:, file:). -> the link, or "".
export function playableStreamURL(u) {
  const s = String(u || "").trim();
  if (!/^https?:\/\//i.test(s) || /[\u0000-\u001f\u007f]/.test(s)) return "";
  try { return new URL(s) && s; } catch { return ""; }
}
// Picture URLs from a playlist / guide (channel logos): http(s) or a data: image.
const safeLogo = (u) => (/^https?:\/\//i.test(u) && !/[\u0000-\u001f\u007f\s"]/.test(u)) || /^data:image\/(png|jpe?g|gif|webp);/i.test(u) ? u : "";
// String.fromCodePoint that never throws ("&#99999999;").
const cp = (n) => (Number.isInteger(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "");
const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

// Response -> text, refusing anything over `max` bytes even when the server
// sends no Content-Length (the body is read in chunks and cancelled).
export async function readTextCapped(r, max = MAX_TEXT) {
  const len = +((r.headers && r.headers.get && r.headers.get("content-length")) || 0);
  const tooBig = (n) => new Error("That file is too big (" + Math.round(n / 1048576) + " MB).");
  if (len > max) throw tooBig(len);
  if (!r.body || !r.body.getReader) { const t = await r.text(); if (t.length > max) throw tooBig(t.length); return t; }
  const reader = r.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (got > max) { try { await reader.cancel(); } catch {} throw tooBig(got); }
    parts.push(value);
  }
  return new TextDecoder().decode(await new Blob(parts).arrayBuffer());
}

// What kind of stream a URL points at.
//   hls: .m3u8 (native where the browser plays HLS, hls.js elsewhere) | file: progressive MP4/WebM/...
//   dash: .mpd (not supported) | unsupported: rtmp/rtsp/udp/... | unknown: try it
export function streamKind(url = "") {
  const u = String(url).trim();
  if (!/^(https?:|blob:|data:)/i.test(u)) return /^(rtmp|rtsp|rtp|udp|mms|srt|acestream|magnet):/i.test(u) ? "unsupported" : "unknown";
  const path = u.split(/[?#]/)[0].toLowerCase();
  if (/\.m3u8$/.test(path) || /[?&](format|type)=m3u8\b/i.test(u) || /\/manifest\(format=m3u8/i.test(u)) return "hls";
  if (/\.mpd$/.test(path)) return "dash";
  if (/\.(mp4|m4v|webm|mov|ogv|ogg|mkv|mp3|m4a|aac|opus|wav|flac)$/.test(path)) return "file";
  return "unknown";
}
// A playlist (channel list) rather than a stream: .m3u / .m3u8 text that has #EXTINF lines.
export const looksLikePlaylist = (text) => /^\s*#EXTM3U/i.test(text) && /#EXTINF/i.test(text) && !/#EXT-X-(TARGETDURATION|STREAM-INF|MEDIA-SEQUENCE)/i.test(text);
export const looksLikeHlsManifest = (text) => /^\s*#EXTM3U/i.test(text) && /#EXT-X-(TARGETDURATION|STREAM-INF|MEDIA-SEQUENCE|VERSION)/i.test(text);

// Small stable hash for channel ids (djb2 -> base36).
export function hashId(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

// key="value" pairs from an #EXTINF / #EXTM3U line (also key=value without quotes).
export function parseAttrs(s) {
  const out = {};
  const re = /([\w-]+)=(?:"([^"]*)"|'([^']*)'|([^\s,]+))/g;
  let m;
  while ((m = re.exec(s))) out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
  return out;
}

function resolveURL(u, base) {
  if (!base || /^[a-z][\w+.-]*:/i.test(u)) return u;
  try { return new URL(u, base).href; } catch { return u; }
}

// M3U text -> { epgUrl, channels: [{ id, name, url, logo, group, tvgId, tvgName, duration, kind }], groups: [names] }
// Handles extended M3U (#EXTINF attributes, #EXTGRP), plain URL lists, CRLF,
// relative URLs (resolved against baseUrl), and skips comments / player-specific options.
export function parseM3U(text, baseUrl = "") {
  const lines = String(text || "").replace(/^﻿/, "").split(/\r\n?|\n/);
  let epgUrl = "";
  const channels = [];
  let pending = null, group = "";
  const seen = new Map();
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^#EXTM3U/i.test(line)) {
      const a = parseAttrs(line);
      epgUrl = playableStreamURL(a["url-tvg"] || a["x-tvg-url"] || a["tvg-url"]) || epgUrl;
      continue;
    }
    if (/^#EXTINF:/i.test(line)) {
      const body = line.slice(8);
      // "<duration> key="value" key=value ...,<display name>": skip the
      // duration and every attribute; the name starts after the next comma
      // (so names may contain commas, and attribute values too).
      const attrRe = /\s*[\w-]+=(?:"[^"]*"|'[^']*'|[^\s,"']+)/y;
      const durRe = /\s*-?\d+(?:\.\d+)?/y;
      let pos = 0;
      durRe.lastIndex = 0;
      if (durRe.test(body)) pos = durRe.lastIndex;
      for (;;) { attrRe.lastIndex = pos; if (!attrRe.test(body)) break; pos = attrRe.lastIndex; }
      let cut = body.indexOf(",", pos);
      if (cut < 0) { let inQ = false; for (let i = 0; i < body.length; i++) { const c = body[i]; if (c === '"') inQ = !inQ; else if (c === "," && !inQ) { cut = i; break; } } }
      const head = cut >= 0 ? body.slice(0, cut) : body;
      const name = cut >= 0 ? body.slice(cut + 1).trim() : "";
      const a = parseAttrs(head);
      const dur = parseFloat(head);
      pending = { name: name || a["tvg-name"] || "", logo: a["tvg-logo"] || a.logo || "", group: a["group-title"] || "", tvgId: a["tvg-id"] || "", tvgName: a["tvg-name"] || "", duration: isFinite(dur) && dur > 0 ? dur : 0 };
      continue;
    }
    if (/^#EXTGRP:/i.test(line)) { group = line.slice(8).trim(); if (pending && !pending.group) pending.group = group; continue; }
    if (line.startsWith("#")) continue;
    // A URL line.
    const url = resolveURL(line, baseUrl);
    // Streams are http(s); rtmp:// and friends stay so the player can say why
    // they don't play. javascript:, data:, file:, blob:, ... are dropped.
    if (/^[a-z][\w+.-]*:/i.test(url) && !/^https?:\/\//i.test(url) && !UNSUPPORTED.test(url)) { pending = null; continue; }
    const p = pending || { name: "", logo: "", group: group, tvgId: "", tvgName: "", duration: 0 };
    if (!p.group && group) p.group = group;
    let name = p.name || safeDecode((url.split(/[?#]/)[0].split("/").pop() || url).replace(/\+/g, " ")).replace(/\.\w{2,4}$/, "") || "Stream";
    let id = hashId(url + "|" + name);
    const n = (seen.get(id) || 0) + 1; seen.set(id, n);
    if (n > 1) id += "-" + n;
    channels.push({ id, name: name.slice(0, 200), url, logo: safeLogo(resolveURL(p.logo, baseUrl)), group: p.group.slice(0, 80), tvgId: p.tvgId, tvgName: p.tvgName, duration: p.duration, kind: streamKind(url) });
    pending = null;
    if (channels.length >= MAX_CHANNELS) break;
  }
  const groups = [...new Set(channels.map((c) => c.group).filter(Boolean))];
  return { epgUrl, channels, groups };
}

/* ---------------------------------------------------------------- XMLTV */

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export const decodeXml = (s) => String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === "#" ? cp(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e.toLowerCase()] ?? m)).trim();

// "20261203193000 +0100" | "20261203193000" (UTC) -> epoch ms (NaN if bad)
export function parseXmltvTime(s) {
  const m = String(s || "").trim().match(/^(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?\s*([+-]\d{2}:?\d{2}|Z)?/);
  if (!m) return NaN;
  const [, Y, Mo, D, hh = "00", mi = "00", ss = "00", tz] = m;
  let t = Date.UTC(+Y, +Mo - 1, +D, +hh, +mi, +ss);
  if (tz && tz !== "Z") { const sign = tz[0] === "-" ? -1 : 1; const d = tz.replace(/[^\d]/g, ""); t -= sign * (+d.slice(0, 2) * 60 + +d.slice(2, 4)) * 60000; }
  return t;
}

const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i")); return m ? decodeXml(m[1] ?? m[2]) : ""; };
const child = (body, name) => { const m = body.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, "i")); return m ? decodeXml(m[1]) : ""; };

// XMLTV text -> { channels: Map(id -> { id, names[], icon }), programmes: Map(channelId -> [{ start, stop, title, desc, cat }]) }
// opts: { from, to } keep only programmes overlapping [from, to]; { only: Set(ids) } keep these channels.
export function parseXMLTV(text, { from = -Infinity, to = Infinity, only = null, maxPerChannel = 400 } = {}) {
  const src = String(text || "");
  const channels = new Map();
  const programmes = new Map();
  const chRe = /<channel\b([^>]*)>([\s\S]*?)<\/channel>/gi;
  let m;
  while ((m = chRe.exec(src))) {
    const id = attr(m[1], "id");
    if (!id) continue;
    const names = [];
    const nRe = /<display-name\b[^>]*>([\s\S]*?)<\/display-name>/gi;
    let n;
    while ((n = nRe.exec(m[2]))) names.push(decodeXml(n[1]));
    const icon = (m[2].match(/<icon\b[^>]*\ssrc\s*=\s*"([^"]*)"/i) || [])[1] || "";
    channels.set(id, { id, names, icon: safeLogo(decodeXml(icon)) });
  }
  const pRe = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/gi;
  while ((m = pRe.exec(src))) {
    const ch = attr(m[1], "channel");
    if (!ch || (only && !only.has(ch))) continue;
    const start = parseXmltvTime(attr(m[1], "start"));
    const stop = parseXmltvTime(attr(m[1], "stop")) || start + 30 * 60000;
    if (!isFinite(start) || stop < from || start > to) continue;
    let l = programmes.get(ch);
    if (!l) programmes.set(ch, (l = []));
    if (l.length >= maxPerChannel) continue;
    l.push({ start, stop: isFinite(stop) ? stop : start + 30 * 60000, title: child(m[2], "title") || "Untitled", desc: child(m[2], "desc").slice(0, 600), cat: child(m[2], "category") });
  }
  for (const l of programmes.values()) l.sort((a, b) => a.start - b.start);
  return { channels, programmes };
}

export const normName = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\b(hd|fhd|uhd|4k|sd)\b/g, "").replace(/[^a-z0-9]+/g, "");

// Which XMLTV channel id belongs to an M3U channel: tvg-id first, then names.
export function matchEpgChannel(ch, epgChannels) {
  if (ch.tvgId && epgChannels.has(ch.tvgId)) return ch.tvgId;
  const want = new Set([normName(ch.tvgName), normName(ch.name)].filter(Boolean));
  if (ch.tvgId) want.add(normName(ch.tvgId));
  for (const [id, c] of epgChannels) if (want.has(normName(id)) || c.names.some((n) => want.has(normName(n)))) return id;
  return null;
}

// Now / next for one channel's sorted programme list.
export function nowNext(progs = [], now = Date.now()) {
  let i = progs.findIndex((p) => p.start <= now && now < p.stop);
  const cur = i >= 0 ? progs[i] : null;
  const next = i >= 0 ? progs[i + 1] || null : progs.find((p) => p.start > now) || null;
  const progress = cur ? Math.min(1, Math.max(0, (now - cur.start) / (cur.stop - cur.start))) : 0;
  return { now: cur, next, progress };
}

// Guide grid window: starts at the half hour before `now`, `hours` long.
export function guideWindow(now = Date.now(), hours = 3) {
  const start = Math.floor(now / 1800000) * 1800000;
  return { start, end: start + hours * 3600000 };
}
// Programmes clipped to a window, with left/width as fractions of it.
export function guideCells(progs = [], win) {
  const span = win.end - win.start;
  return progs.filter((p) => p.stop > win.start && p.start < win.end).map((p) => {
    const s = Math.max(p.start, win.start), e = Math.min(p.stop, win.end);
    return { ...p, left: (s - win.start) / span, width: (e - s) / span };
  });
}
