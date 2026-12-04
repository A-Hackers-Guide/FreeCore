// Subtitles: parse SRT / WebVTT, convert, shift, stretch, sync and tidy.
// A cue is { start, end, text } with times in milliseconds.

// "01:02:03,456" · "02:03.456" · "1:02:03.4" · "83.5" → ms
export function parseTime(s) {
  s = String(s).trim().replace(",", ".");
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/.exec(s) || /^()()(\d+(?:\.\d+)?)$/.exec(s);
  if (!m) return NaN;
  return Math.round(((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + parseFloat(m[3])) * 1000);
}
export function formatTime(ms, { sep = ",", hours = true } = {}) {
  const neg = ms < 0;
  ms = Math.max(0, Math.round(Math.abs(ms)));
  const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, f = ms % 1000;
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return (neg ? "-" : "") + (hours || h ? p(h) + ":" : "") + `${p(m)}:${p(s)}${sep}${p(f, 3)}`;
}

// Parse SRT or VTT (detected). Returns { format, cues, header }.
export function parseSubs(text) {
  text = String(text).replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const isVTT = /^WEBVTT/.test(text.trimStart());
  const blocks = text.split(/\n{2,}/);
  const cues = [];
  let header = isVTT ? "WEBVTT" : "";
  for (const raw of blocks) {
    const lines = raw.split("\n").filter((l, i, a) => !(i === 0 && l.trim() === "" && a.length > 1));
    const ti = lines.findIndex((l) => l.includes("-->"));
    if (ti < 0) {
      if (isVTT && /^WEBVTT/.test(lines[0] || "")) header = lines.join("\n").trim();
      continue; // NOTE / STYLE / stray numbers
    }
    const m = /^\s*([\d:.,]+)\s*-->\s*([\d:.,]+)(.*)$/.exec(lines[ti]);
    if (!m) continue;
    const start = parseTime(m[1]), end = parseTime(m[2]);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    const cue = { start, end, text: lines.slice(ti + 1).join("\n").trim() };
    const settings = m[3].trim();
    if (isVTT && settings) cue.settings = settings;
    if (isVTT && ti > 0 && !/^\d+$/.test(lines[ti - 1].trim())) cue.id = lines[ti - 1].trim();
    cues.push(cue);
  }
  return { format: isVTT ? "vtt" : "srt", cues, header };
}
export function toSRT(cues) {
  return cues.map((c, i) => `${i + 1}\n${formatTime(c.start)} --> ${formatTime(c.end)}\n${stripVTT(c.text)}`).join("\n\n") + "\n";
}
export function toVTT(cues, header = "WEBVTT") {
  return (header || "WEBVTT") + "\n\n" + cues.map((c) => `${c.id ? c.id + "\n" : ""}${formatTime(c.start, { sep: "." })} --> ${formatTime(c.end, { sep: "." })}${c.settings ? " " + c.settings : ""}\n${c.text}`).join("\n\n") + "\n";
}
export const toText = (cues) => cues.map((c) => stripTags(c.text).replace(/\n/g, " ")).join("\n") + "\n";
// VTT-only markup SRT players don't understand (voice/class tags, timestamps); keeps <b>/<i>/<u>.
const stripVTT = (t) => t.replace(/<\d[\d:.]*>/g, "").replace(/<\/?(?:v|c|lang|ruby|rt)(?:[.\s][^>]*)?>/g, "");
export const stripTags = (t) => t.replace(/<[^>]+>/g, "").replace(/\{\\[^}]*\}/g, "");

export const shift = (cues, ms) => cues.map((c) => ({ ...c, start: Math.max(0, c.start + ms), end: Math.max(0, c.end + ms) }));
// Multiply every time by `factor` (frame-rate change: from 23.976 to 25 fps → factor 23.976 / 25).
export const stretch = (cues, factor) => cues.map((c) => ({ ...c, start: Math.round(c.start * factor), end: Math.round(c.end * factor) }));
// Linear sync: cue time a1 should be b1, a2 should be b2.
export function sync(cues, a1, b1, a2, b2) {
  if (a1 === a2) return shift(cues, b1 - a1);
  const k = (b2 - b1) / (a2 - a1);
  const map = (t) => Math.max(0, Math.round(b1 + (t - a1) * k));
  return cues.map((c) => ({ ...c, start: map(c.start), end: map(c.end) }));
}
// Sort, drop empty cues, end each cue before the next starts (gap ms), make sure end > start.
export function tidy(cues, { gap = 1, minDur = 200 } = {}) {
  const out = cues.filter((c) => c.text.trim()).map((c) => ({ ...c })).sort((a, b) => a.start - b.start);
  for (let i = 0; i < out.length; i++) {
    const c = out[i], n = out[i + 1];
    if (n && c.end > n.start - gap) c.end = Math.max(c.start + 1, n.start - gap);
    if (c.end <= c.start) c.end = c.start + minDur;
  }
  return out;
}
export const stripAll = (cues) => cues.map((c) => ({ ...c, text: stripTags(c.text) }));
