// Pure helpers for the player and the app shell (no DOM): speeds, A-B loop,
// intro skipping, chapters, video adjustments, share links, shared/opened
// files. Unit-tested in tests/unit.test.mjs.

export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
export const clampSpeed = (r) => Math.min(4, Math.max(0.25, Math.round((+r || 1) * 100) / 100));
export function stepSpeed(cur, dir) {
  let i = SPEEDS.findIndex((s) => Math.abs(s - cur) < 0.01);
  if (i < 0) i = SPEEDS.findIndex((s) => s > cur) - (dir > 0 ? 1 : 0);
  if (i < 0) i = dir > 0 ? -1 : SPEEDS.length;
  return SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, i + dir))];
}

/* ------------------------------------------------------------ A-B loop */

// ab: { a, b } (seconds, either may be null). Returns the time to jump back to, or null.
export function abLoopTarget(ab, t) {
  if (!ab || ab.a == null || ab.b == null || ab.b <= ab.a) return null;
  return t >= ab.b || t < ab.a - 0.5 ? ab.a : null;
}
// Pressing "A-B" cycles: set A -> set B -> clear.
export function abNext(ab, t) {
  if (!ab || ab.a == null) return { a: t, b: null };
  if (ab.b == null) return t > ab.a + 0.2 ? { a: ab.a, b: t } : { a: t, b: null };
  return null;
}

/* ----------------------------------------------------------- intro skip */

// marks: { start, end } of the intro (start defaults to 0). Returns end when t is inside.
export function introSkipTarget(marks, t) {
  if (!marks || !(marks.end > 0)) return null;
  const s = marks.start > 0 ? marks.start : 0;
  return t >= s && t < marks.end - 1 ? marks.end : null;
}

/* ------------------------------------------------------------- chapters */

// chapters: [{ start, title }] sorted or not. Returns the index active at t (-1 if none).
export function sortChapters(ch) { return (ch || []).filter((c) => isFinite(c.start) && c.start >= 0).slice().sort((a, b) => a.start - b.start); }
export function chapterIndex(ch, t) {
  let idx = -1;
  for (let i = 0; i < ch.length; i++) { if (ch[i].start <= t + 0.01) idx = i; else break; }
  return idx;
}
// Next/previous chapter start (prev goes to the current chapter's start unless we're within 3 s of it).
export function chapterJump(ch, t, dir) {
  if (!ch.length) return null;
  const i = chapterIndex(ch, t);
  if (dir > 0) return i + 1 < ch.length ? ch[i + 1].start : null;
  if (i < 0) return 0;
  return t - ch[i].start > 3 ? ch[i].start : i > 0 ? ch[i - 1].start : 0;
}

/* ---------------------------------------------------- video adjustments */

export const ADJ_DEFAULTS = { brightness: 1, contrast: 1, saturate: 1, hue: 0, warmth: 0, zoom: 1, rotate: 0, flipH: false, flipV: false, fill: false };
export const isDefaultAdj = (a) => Object.keys(ADJ_DEFAULTS).every((k) => (a[k] ?? ADJ_DEFAULTS[k]) === ADJ_DEFAULTS[k]);
export function filterCSS(a = {}) {
  const v = { ...ADJ_DEFAULTS, ...a };
  const parts = [];
  if (v.brightness !== 1) parts.push(`brightness(${+v.brightness.toFixed(2)})`);
  if (v.contrast !== 1) parts.push(`contrast(${+v.contrast.toFixed(2)})`);
  if (v.saturate !== 1) parts.push(`saturate(${+v.saturate.toFixed(2)})`);
  if (v.hue) parts.push(`hue-rotate(${Math.round(v.hue)}deg)`);
  if (v.warmth) parts.push(`sepia(${+v.warmth.toFixed(2)})`);
  return parts.join(" ") || "none";
}
export function transformCSS(a = {}) {
  const v = { ...ADJ_DEFAULTS, ...a };
  const parts = [];
  if (v.rotate) parts.push(`rotate(${v.rotate}deg)`);
  // A 90/270° rotation of a 16:9 frame inside a 16:9 box needs shrinking to fit.
  const sideways = Math.abs(v.rotate % 180) === 90;
  const z = v.zoom * (sideways && !v.fill ? 0.5625 : 1);
  if (z !== 1 || v.flipH || v.flipV) parts.push(`scale(${+(z * (v.flipH ? -1 : 1)).toFixed(3)}, ${+(z * (v.flipV ? -1 : 1)).toFixed(3)})`);
  return parts.join(" ") || "none";
}

/* ----------------------------------------------------------- time & links */

// "754" | "12:34" | "1h2m3s" | "2m" -> seconds (NaN if not a time)
export function parseTimeParam(s) {
  if (s == null || s === "") return NaN;
  const str = String(s).trim().toLowerCase();
  if (/^\d+(\.\d+)?$/.test(str)) return +str;
  let m = str.match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})$/);
  if (m) return (+(m[1] || 0)) * 3600 + +m[2] * 60 + +m[3];
  m = str.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/);
  if (m && (m[1] || m[2] || m[3])) return (+(m[1] || 0)) * 3600 + (+(m[2] || 0)) * 60 + (+(m[3] || 0));
  return NaN;
}

// App route for a link to a video on a supported site, or null.
//   archive.org/details/<id> | images.nasa.gov/details/<id> | commons File: pages |
//   any PeerTube /w/<id> or /videos/watch/<uuid> | our own FreeVideo links
export function routeForURL(raw) {
  let u;
  try { u = new URL(String(raw).trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.toLowerCase();
  const t = parseTimeParam(u.searchParams.get("t") || (u.hash.match(/[#&?]t=([\w:.]+)/) || [])[1]);
  const tq = isFinite(t) && t > 0 ? "?t=" + Math.floor(t) : "";
  let m;
  if (u.hash.startsWith("#/watch/") || u.hash.startsWith("#/item/")) return u.hash.slice(1);
  if (/(^|\.)archive\.org$/.test(host) && (m = u.pathname.match(/^\/(?:details|embed|download)\/([^/?#]+)/))) return `/item/archive/${encodeURIComponent(decodeURIComponent(m[1]))}${tq}`;
  if (host === "images.nasa.gov" && (m = u.pathname.match(/^\/details\/([^/?#]+)/))) return `/item/nasa/${encodeURIComponent(decodeURIComponent(m[1]))}`;
  if (/(^|\.)wikimedia\.org$|(^|\.)wikipedia\.org$/.test(host)) {
    const title = u.searchParams.get("title") || decodeURIComponent((u.pathname.match(/^\/wiki\/(.+)$/) || [])[1] || "");
    m = title.match(/^(?:File|Datei|Fichier|Archivo):(.+\.(?:webm|ogv|ogg|mp4|mpg|mpeg))$/i);
    if (m) return `/item/commons/${encodeURIComponent(m[1].replace(/_/g, " "))}`;
    return null;
  }
  if ((m = u.pathname.match(/^\/(?:w|videos\/watch|videos\/embed)\/([0-9a-zA-Z-]{8,})/))) return `/item/peertube/${encodeURIComponent(host + ":" + m[1])}${tq}`;
  return null;
}

// Web Share Target GET params -> { route } | { search } | null
export function shareTargetRoute({ url = "", text = "", title = "" } = {}) {
  const urlInText = (String(text).match(/https?:\/\/\S+/) || [])[0] || "";
  for (const cand of [url, urlInText]) { const r = cand && routeForURL(cand); if (r) return { route: r }; }
  const q = String(title || text || url).replace(/https?:\/\/\S+/g, "").trim();
  return q ? { search: q.slice(0, 120) } : null;
}

// What a dropped / opened file is.
export const VIDEO_FILE = /\.(mp4|m4v|webm|mkv|mov|ogv|ogg|avi|3gp|ts|m2ts|mpg|mpeg|wmv|flv)$/i;
export const SUB_FILE = /\.(srt|vtt|ass|ssa)$/i;
export function fileKind(name = "", type = "") {
  if (SUB_FILE.test(name)) return "sub";
  if (VIDEO_FILE.test(name) || String(type).startsWith("video/")) return "video";
  return null;
}
// Pair subtitles with videos by base name ("Movie.mkv" + "Movie.en.srt").
export function matchSubs(videoName, subNames) {
  const base = videoName.replace(/\.[^.]+$/, "").toLowerCase();
  return subNames.filter((s) => { const b = s.replace(/\.[^.]+$/, "").toLowerCase(); return b === base || b.startsWith(base + ".") || b.startsWith(base + "_") || b.startsWith(base + "-"); });
}

/* ------------------------------------------------------------ sleep timer */

export const SLEEP_CHOICES = [15, 30, 45, 60, 90];
export function sleepLabel(sleep, now = Date.now()) {
  if (!sleep) return "Off";
  if (sleep.endOfVideo) return "End of video";
  const left = Math.max(0, Math.round((sleep.at - now) / 60000));
  return left + " min left";
}

/* --------------------------------------------------------- subtitle style */

export const SUB_SIZES = { xs: "Tiny", s: "Small", m: "Medium", l: "Large", xl: "Extra large", xxl: "Huge" };
export const SUB_SCALE = { xs: 0.62, s: 0.78, m: 1, l: 1.25, xl: 1.55, xxl: 1.9 };
export const SUB_COLORS = { white: ["White", "#ffffff"], yellow: ["Yellow", "#ffe14d"], cyan: ["Cyan", "#5ee7ff"], green: ["Green", "#7dff7a"], pink: ["Pink", "#ff8ad8"] };
export const SUB_BGS = { none: "None (outline)", semi: "Semi-transparent", solid: "Solid" };
export const SUB_POS = { bottom: "Bottom", raised: "Raised", top: "Top" };
