// Subtitles: SRT / ASS / VTT -> WebVTT text -> cue list. Pure functions (no DOM),
// so they run in node tests too. The player renders cues itself, which is what
// makes custom size/background and the +/- offset possible for every source.

const BOM = /^﻿/;
// Limits for hostile or broken files: a film has a few thousand cues, none
// longer than a few lines, none on screen for more than minutes. Text past
// MAX_SUB_CHARS is ignored, extra cues are dropped, long cues are cut, and a
// cue stays on screen at most MAX_CUE_SECONDS (a cue "until hour 99999"
// would otherwise make every frame scan the whole list).
export const MAX_CUES = 50000;
export const MAX_CUE_CHARS = 2000;
export const MAX_CUE_SECONDS = 3600;
export const MAX_SUB_CHARS = 16 * 1024 * 1024;
const norm = (t) => { const s = String(t || ""); return (s.length > MAX_SUB_CHARS ? s.slice(0, MAX_SUB_CHARS) : s).replace(BOM, "").replace(/\r\n?/g, "\n"); };

// "01:02:03,456" | "02:03.4" | "1:02:03.45" -> seconds. Fractions of 1-3 digits
// are read as a decimal fraction (Archive's auto captions use ",95" = .950).
export function parseTimestamp(s) {
  const m = String(s).trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,:](\d{1,3}))?$/);
  if (!m) return NaN;
  const [, h = "0", mi, se, fr = "0"] = m;
  return (+h) * 3600 + (+mi) * 60 + (+se) + Number("0." + fr);
}

export function formatTimestamp(sec) {
  sec = Math.max(0, sec || 0);
  let ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3600000); ms -= h * 3600000;
  const m = Math.floor(ms / 60000); ms -= m * 60000;
  const s = Math.floor(ms / 1000); ms -= s * 1000;
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return `${p(h)}:${p(m)}:${p(s)}.${p(ms, 3)}`;
}

const ARROW = /^\s*([\d:.,]+)\s*-->\s*([\d:.,]+)(.*)$/;
const cleanText = (t) => t.replace(/-->/g, "→");

// SubRip -> WebVTT
export function srtToVtt(text) {
  const blocks = norm(text).split(/\n[ \t]*\n/);
  const out = ["WEBVTT", ""];
  for (const b of blocks) {
    const lines = b.split("\n");
    const i = lines.findIndex((l) => ARROW.test(l));
    if (i < 0) continue;
    const m = lines[i].match(ARROW);
    const start = parseTimestamp(m[1]), end = parseTimestamp(m[2]);
    if (!isFinite(start) || !isFinite(end)) continue;
    let body = lines.slice(i + 1).join("\n");
    // Positioning: {\an7} {\an8} {\an9} put the line at the top (signs, speaker names).
    const top = /\{\\an[789]\}/.test(body);
    // {\i1}...{\i0} (and b / u) inside SRT become tags we keep.
    body = body.replace(/\{\\([ibu])1\}/g, "<$1>").replace(/\{\\([ibu])0?\}/g, "</$1>");
    body = body.replace(/\{\\[^}]*\}/g, "").trim();
    if (!body) continue;
    out.push(`${formatTimestamp(start)} --> ${formatTimestamp(end)}${top ? " line:5%" : ""}`, cleanText(body), "");
  }
  return out.join("\n");
}

// Advanced SubStation Alpha (basic): Dialogue lines of [Events], override
// tags stripped, \N -> line break. Styling/positioning is not kept.
export function assToVtt(text) {
  const lines = norm(text).split("\n");
  let fmt = null, inEvents = false;
  const cues = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (/^\[.*\]$/.test(line)) { inEvents = /^\[events\]$/i.test(line); continue; }
    if (!inEvents) continue;
    if (/^format\s*:/i.test(line)) { fmt = line.replace(/^format\s*:/i, "").split(",").map((s) => s.trim().toLowerCase()); continue; }
    if (!/^dialogue\s*:/i.test(line)) continue;
    const f = fmt || ["layer", "start", "end", "style", "name", "marginl", "marginr", "marginv", "effect", "text"];
    const parts = line.replace(/^dialogue\s*:/i, "").split(",");
    const textIdx = f.indexOf("text");
    const vals = parts.slice(0, textIdx).map((s) => s.trim());
    vals.push(parts.slice(textIdx).join(","));
    const get = (k) => vals[f.indexOf(k)];
    const start = parseTimestamp(get("start")), end = parseTimestamp(get("end"));
    if (!isFinite(start) || !isFinite(end)) continue;
    let t = get("text") || "";
    const italic = /\{[^}]*\\i1[^}]*\}/.test(t);
    t = t.replace(/\{[^}]*\}/g, "").replace(/\\N/gi, "\n").replace(/\\h/g, " ").trim();
    if (!t) continue;
    if (italic) t = `<i>${t}</i>`;
    cues.push({ start, end, text: cleanText(t) });
  }
  cues.sort((a, b) => a.start - b.start);
  return "WEBVTT\n\n" + cues.map((c) => `${formatTimestamp(c.start)} --> ${formatTimestamp(c.end)}\n${c.text}\n`).join("\n");
}

// WebVTT -> [{ start, end, text }]
export function parseVtt(text) {
  const blocks = norm(text).split(/\n[ \t]*\n/);
  const cues = [];
  for (const b of blocks) {
    const lines = b.split("\n");
    if (/^(WEBVTT|NOTE|STYLE|REGION)\b/.test(lines[0]) && !lines.some((l) => ARROW.test(l))) continue;
    const i = lines.findIndex((l) => ARROW.test(l));
    if (i < 0) continue;
    const m = lines[i].match(ARROW);
    const start = parseTimestamp(m[1]), end = parseTimestamp(m[2]);
    const body = lines.slice(i + 1).join("\n").trim();
    if (!isFinite(start) || !isFinite(end) || !body) continue;
    const cue = { start, end: Math.min(Math.max(start, end), start + MAX_CUE_SECONDS), text: body.length > MAX_CUE_CHARS ? body.slice(0, MAX_CUE_CHARS) : body };
    if (cueOnTop(m[3])) cue.top = true;
    cues.push(cue);
    if (cues.length >= MAX_CUES) break;
  }
  cues.sort((a, b) => a.start - b.start || a.end - b.end);
  return cues;
}

// WebVTT cue settings: a line in the top part of the picture ("line:0",
// "line:10%", "line:2") is drawn at the top instead of the bottom.
export function cueOnTop(settings = "") {
  const m = String(settings).match(/(?:^|\s)line:(-?[\d.]+)(%?)/);
  if (!m) return false;
  const v = +m[1];
  return m[2] ? v < 40 : v >= 0 && v <= 3;
}

// The cues on screen at time t (cues sorted by start). Binary search, so a
// 3,000-line file costs the same per frame as a short one; overlapping cues
// are all returned (in start order) and exact duplicates only once.
export function activeCues(cues, t) {
  const out = [];
  if (!cues || !cues.length) return out;
  if (cues._maxDur == null) {
    let m = 0;
    for (const c of cues) m = Math.max(m, c.end - c.start);
    Object.defineProperty(cues, "_maxDur", { value: m, writable: true, enumerable: false });
  }
  let lo = 0, hi = cues.length; // lo = first cue starting after t
  while (lo < hi) { const mid = (lo + hi) >> 1; if (cues[mid].start <= t) lo = mid + 1; else hi = mid; }
  const seen = new Set();
  for (let i = lo - 1; i >= 0 && cues[i].start >= t - cues._maxDur; i--) {
    const c = cues[i];
    if (t < c.end && !seen.has(c.text)) { seen.add(c.text); out.push(c); }
  }
  return out.reverse();
}

// Encoding detection lives in textcodec.js (net.js uses it without the parsers).
export { decodeSubtitleBytes, readSubtitleFile, MAX_SUB_BYTES } from "./textcodec.js";

export function detectFormat(text, name = "") {
  const n = name.toLowerCase();
  const t = norm(text).trimStart();
  // Content that is already WebVTT wins over the file name: subtitles from
  // your own .srt files are stored converted, and re-reading them as SubRip
  // dropped their cue settings (top position).
  if (t.startsWith("WEBVTT")) return "vtt";
  if (/\.(ass|ssa)$/.test(n)) return "ass";
  if (/\.vtt$/.test(n)) return "vtt";
  if (/\.srt$/.test(n)) return "srt";
  if (/^\[script info\]/i.test(t) || /\n\[events\]/i.test(t)) return "ass";
  return "srt";
}

// Any supported subtitle text -> WebVTT text.
export function toVtt(text, name = "") {
  const f = detectFormat(text, name);
  if (f === "vtt") return norm(text);
  if (f === "ass") return assToVtt(text);
  return srtToVtt(text);
}
export const parseSubtitles = (text, name = "") => parseVtt(toVtt(text, name));

const safeChar = (n) => (n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "");
// Cue text -> safe segments: [{ text, i, b, u }] lines; only <i>/<b>/<u> kept.
export function cueSegments(text) {
  const out = [];
  const st = { i: 0, b: 0, u: 0 };
  // [^<>]* (not [^>]*): a run of unclosed "<a" can't make this quadratic.
  const re = /<\/?([a-z]+)[^<>]*>|<[\d:.]+>|([^<]+)|</gi;
  let m;
  while ((m = re.exec(text))) {
    if (m[1]) {
      const tag = m[1].toLowerCase();
      if (tag in st) st[tag] = Math.max(0, st[tag] + (m[0][1] === "/" ? -1 : 1));
    } else if (m[2] != null || m[0] === "<") {
      const t = (m[2] || "<").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lrm;|&rlm;/g, "")
        .replace(/&#(\d+);/g, (_, n) => safeChar(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => safeChar(parseInt(n, 16))).replace(/&amp;/g, "&");
      out.push({ text: t, i: !!st.i, b: !!st.b, u: !!st.u });
    }
  }
  return out;
}

// "Movie.en.srt" -> { lang: "en", label: "English" }; ".asr." -> auto-generated.
const LANGS = { en: "English", eng: "English", english: "English", es: "Spanish", spa: "Spanish", fr: "French", fre: "French", fra: "French",
  de: "German", ger: "German", deu: "German", it: "Italian", ita: "Italian", pt: "Portuguese", por: "Portuguese", nl: "Dutch", ru: "Russian",
  ja: "Japanese", jpn: "Japanese", zh: "Chinese", chi: "Chinese", ko: "Korean", ar: "Arabic", sv: "Swedish", pl: "Polish", tr: "Turkish" };
export function subInfoFromName(name, videoBase = "") {
  let base = String(name).replace(/\.(srt|vtt|ass|ssa)$/i, "");
  if (videoBase && base.startsWith(videoBase)) base = base.slice(videoBase.length);
  const parts = base.split(/[._-]/).filter(Boolean).map((s) => s.toLowerCase());
  const auto = parts.includes("asr");
  const code = parts.reverse().find((p) => LANGS[p]);
  const lang = code ? (code.length === 2 ? code : { eng: "en", english: "en", spa: "es", fre: "fr", fra: "fr", ger: "de", deu: "de", ita: "it", por: "pt", jpn: "ja", chi: "zh" }[code] || code) : "";
  const label = (code ? LANGS[code] : "Subtitles") + (auto ? " (auto-generated)" : "") + (parts.includes("forced") ? " (forced)" : "") + (parts.includes("sdh") ? " (SDH)" : "");
  return { lang, label, auto };
}
