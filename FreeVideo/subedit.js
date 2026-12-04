// Subtitle editor model: cue list operations and SRT / WebVTT writers.
// Pure (no DOM), unit-tested in node. Cues: { start, end, text } in seconds.
import { parseSubtitles } from "./subs.js";

export const MIN_CUE = 0.3;      // shortest cue we create (seconds)
export const DEFAULT_CUE = 2.5;  // length of a new cue
const r3 = (x) => Math.round(Math.max(0, x) * 1000) / 1000;
const pad = (n, w = 2) => String(n).padStart(w, "0");

function stamp(sec, sep) {
  let ms = Math.round(Math.max(0, sec) * 1000);
  const h = Math.floor(ms / 3600000); ms -= h * 3600000;
  const m = Math.floor(ms / 60000); ms -= m * 60000;
  const s = Math.floor(ms / 1000); ms -= s * 1000;
  return `${pad(h)}:${pad(m)}:${pad(s)}${sep}${pad(ms, 3)}`;
}
export const srtTime = (s) => stamp(s, ",");
export const vttTime = (s) => stamp(s, ".");
const cleanText = (t) => String(t || "").replace(/\r\n?/g, "\n").replace(/-->/g, "→").replace(/\n{2,}/g, "\n").trim();

export function toSRT(cues = []) {
  return normalize(cues).filter((c) => c.text).map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${cleanText(c.text)}\n`).join("\n");
}
export function toVTT(cues = [], { header = "" } = {}) {
  const body = normalize(cues).filter((c) => c.text).map((c) => `${vttTime(c.start)} --> ${vttTime(c.end)}\n${cleanText(c.text)}\n`).join("\n");
  return "WEBVTT" + (header ? " - " + header.replace(/\n/g, " ") : "") + "\n\n" + body;
}
// Any SRT / VTT / ASS text -> editable cues.
export const fromText = (text, name = "") => normalize(parseSubtitles(text, name));

// Sorted copies with sane times (end after start, at least MIN_CUE long).
export function normalize(cues = []) {
  return cues.filter((c) => c && Number.isFinite(+c.start)).map((c) => {
    const start = r3(+c.start);
    let end = Number.isFinite(+c.end) ? r3(+c.end) : start + DEFAULT_CUE;
    if (end < start + MIN_CUE / 3) end = r3(start + MIN_CUE);
    return { start, end, text: String(c.text ?? "") };
  }).sort((a, b) => a.start - b.start || a.end - b.end);
}

export function cueIndexAt(cues, t) {
  for (let i = cues.length - 1; i >= 0; i--) if (t >= cues[i].start && t < cues[i].end) return i;
  return -1;
}
// Index where a cue starting at t belongs.
const insertPos = (cues, t) => { let i = 0; while (i < cues.length && cues[i].start <= t) i++; return i; };

// New cue at t (shortened so it doesn't run into the next one). -> { cues, index }
export function insertCue(cues, t, text = "", dur = DEFAULT_CUE) {
  const l = normalize(cues);
  const i = insertPos(l, t);
  const next = l[i];
  let end = t + dur;
  if (next && end > next.start) end = Math.max(t + MIN_CUE, next.start);
  l.splice(i, 0, { start: r3(t), end: r3(end), text });
  return { cues: l, index: i };
}
export function setCue(cues, i, patch = {}) {
  const l = cues.map((c) => ({ ...c }));
  if (!l[i]) return { cues: l, index: i };
  Object.assign(l[i], patch);
  if (patch.start != null && l[i].end < l[i].start + MIN_CUE / 3) l[i].end = l[i].start + Math.max(MIN_CUE, DEFAULT_CUE / 2);
  const moved = l[i];
  const out = normalize(l);
  return { cues: out, index: out.findIndex((c) => c.start === r3(moved.start) && c.text === String(moved.text)) };
}
export const removeCue = (cues, i) => cues.filter((_, k) => k !== i);

// Shift every cue (or those from index `from`) by d seconds.
export function shiftCues(cues, d, from = 0) {
  return normalize(cues.map((c, k) => (k >= from ? { ...c, start: Math.max(0, c.start + d), end: Math.max(0, c.end + d) } : c)));
}
// Stretch timings linearly so cue a lands at ta and cue b at tb (fixes frame-rate drift).
export function retime(cues, a, ta, b, tb) {
  const l = normalize(cues);
  if (!l[a] || !l[b] || a === b) return l;
  const k = (tb - ta) / (l[b].start - l[a].start);
  if (!Number.isFinite(k) || k <= 0) return l;
  const f = (t) => ta + (t - l[a].start) * k;
  return normalize(l.map((c) => ({ ...c, start: f(c.start), end: f(c.end) })));
}
// Cuts overlapping cues so each ends `gap` before the next starts.
export function fixOverlaps(cues, gap = 0.04) {
  const l = normalize(cues);
  for (let i = 0; i < l.length - 1; i++) if (l[i].end > l[i + 1].start - gap) l[i].end = r3(Math.max(l[i].start + 0.05, l[i + 1].start - gap));
  return l;
}
// Splits a cue in two (at its line break if it has one, else halfway through the words).
export function splitCue(cues, i) {
  const l = normalize(cues);
  const c = l[i];
  if (!c) return l;
  let a, b;
  const lines = c.text.split("\n");
  if (lines.length > 1) { const h = Math.ceil(lines.length / 2); a = lines.slice(0, h).join("\n"); b = lines.slice(h).join("\n"); }
  else { const w = c.text.split(/\s+/); const h = Math.ceil(w.length / 2); a = w.slice(0, h).join(" "); b = w.slice(h).join(" "); }
  const share = (a.length || 1) / ((a.length + b.length) || 2);
  const mid = r3(c.start + (c.end - c.start) * share);
  l.splice(i, 1, { start: c.start, end: mid, text: a }, { start: mid, end: c.end, text: b });
  return l;
}
// Joins a cue with the next one.
export function mergeCues(cues, i) {
  const l = normalize(cues);
  if (!l[i] || !l[i + 1]) return l;
  l.splice(i, 2, { start: l[i].start, end: Math.max(l[i].end, l[i + 1].end), text: [l[i].text, l[i + 1].text].filter(Boolean).join("\n") });
  return l;
}

// Tap-to-time while the video plays: the first tap starts a cue, the second
// ends it (at least MIN_CUE later) -> { cues, index, open } (open: waiting for the end tap).
export function tap(cues, t, openIndex = -1) {
  if (openIndex >= 0 && cues[openIndex]) {
    const r = setCue(cues, openIndex, { end: Math.max(cues[openIndex].start + MIN_CUE, t) });
    return { cues: r.cues, index: r.index, open: -1 };
  }
  const r = insertCue(cues, t, "", 60);
  return { ...r, open: r.index };
}

// Reading speed check (characters per second), as subtitle guidelines use (~17-20 cps max).
export function cps(c) { const len = String(c.text || "").replace(/\s+/g, " ").trim().length; const d = c.end - c.start; return d > 0 ? Math.round((len / d) * 10) / 10 : 0; }
export const tooFast = (c, max = 20) => cps(c) > max;
// Problems worth flagging: overlaps, empty or very fast cues.
export function lint(cues = []) {
  const out = [];
  cues.forEach((c, i) => {
    if (!String(c.text || "").trim()) out.push({ i, kind: "empty" });
    else if (tooFast(c)) out.push({ i, kind: "fast" });
    if (cues[i + 1] && c.end > cues[i + 1].start + 0.001) out.push({ i, kind: "overlap" });
  });
  return out;
}
