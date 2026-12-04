// Pure helpers for the round-7 features (no DOM, no audio), tested in Node by
// tests/round7.test.mjs: typed seek targets, the sleep-timer fade, resuming
// long tracks, skip detection, queue time left, silence trimming from the
// stored waveform, the volume limit, genre-based EQ presets, .lrc sidecar
// matching and the listening-log CSV.

/* ------------------------------------------------------------ seek input */
// "1:23", "01:02:03", "90" (seconds), "50%", "+30", "-15", "2m", "1m30s".
// Returns the target in seconds (clamped to the song), or null if unreadable.
export function parseSeekTarget(input, duration, now = 0) {
  let s = String(input == null ? "" : input).trim().toLowerCase().replace(/,/g, ".");
  if (!s) return null;
  const dur = isFinite(duration) && duration > 0 ? duration : Infinity;
  const clampT = (v) => (isFinite(v) ? Math.max(0, Math.min(dur === Infinity ? v : Math.max(0, dur - 0.5), v)) : null);
  let rel = 0;
  if (/^[+-]/.test(s)) { rel = s[0] === "+" ? 1 : -1; s = s.slice(1).trim(); }
  let v = null;
  let m;
  if ((m = /^(\d+(?:\.\d+)?)\s*%$/.exec(s))) {
    if (dur === Infinity) return null;
    v = (Math.min(100, +m[1]) / 100) * dur;
  } else if (/^\d+(?::\d{1,2}){1,2}(?:\.\d+)?$/.test(s)) {
    const parts = s.split(":").map(parseFloat);
    if (parts.slice(1).some((p) => p >= 60)) return null;
    v = parts.reduce((a, p) => a * 60 + p, 0);
  } else if ((m = /^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+(?:\.\d+)?)\s*m(?:in)?)?\s*(?:(\d+(?:\.\d+)?)\s*s(?:ec)?)?$/.exec(s)) && (m[1] || m[2] || m[3])) {
    v = (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
  } else if (/^\d+(?:\.\d+)?$/.test(s)) {
    v = +s;
  }
  if (v == null || !isFinite(v)) return null;
  return clampT(rel ? now + rel * v : v);
}
// Number keys 0-9 jump to 0 %-90 % of the song (the video-player convention).
export const digitSeek = (digit, duration) => (isFinite(duration) && duration > 0 && /^[0-9]$/.test(String(digit)) ? (+digit / 10) * duration : null);

/* ------------------------------------------------------------ sleep timer */
// Volume multiplier while a timed sleep timer runs out: 1 until the last
// `fadeMs`, then a smooth (equal-power-ish) ramp down to 0.
export function sleepFadeMul(leftMs, fadeMs = 15000) {
  if (!(fadeMs > 0)) return leftMs > 0 ? 1 : 0;
  if (leftMs >= fadeMs) return 1;
  if (leftMs <= 0) return 0;
  const k = leftMs / fadeMs;
  return Math.sin((k * Math.PI) / 2);
}
// Sleep "after N songs": how many songs are still to finish after this one ends.
export const songsLeftAfterEnd = (left) => Math.max(0, (left | 0) - 1);

/* ------------------------------------------------------ long-track resume */
// Long music tracks (live concerts, DJ mixes, full albums in one file) pick up
// where you stopped. Returns the position to resume at, or 0.
export const LONG_TRACK_SEC = 20 * 60;
export function resumePoint(saved, duration, { min = LONG_TRACK_SEC } = {}) {
  const pos = +saved || 0;
  if (!(duration >= min) || pos < 60) return 0;
  if (pos > duration - 60) return 0; // finished (or nearly): start over
  return Math.max(0, pos - 3); // a few seconds of context
}
// Should the current spot be remembered? (null = forget it)
export function resumeToSave(time, duration, { min = LONG_TRACK_SEC } = {}) {
  if (!(duration >= min)) return null;
  if (time < 60 || time > duration - 60) return null;
  return Math.round(time);
}

/* --------------------------------------------------------- skip counting */
// A manual Next counts as a skip when it happens early: within the first 30 s
// of a song or before half of it (and the song is long enough to judge).
export function isSkip(time, duration) {
  if (!(duration > 20) || !(time >= 0)) return false;
  if (time >= duration - 10) return false;
  return time < 30 || time < duration * 0.5;
}

/* -------------------------------------------------------- queue time left */
// Seconds left in the queue from the current song (remaining part included).
// Live streams and unknown lengths are left out; `unknown` counts them.
export function queueTimeLeft(queue, index, curTime = 0, rate = 1) {
  let sec = 0, unknown = 0;
  for (let i = Math.max(0, index); i < queue.length; i++) {
    const t = queue[i];
    const d = t && t.kind !== "radio" ? +t.duration || 0 : 0;
    if (!d) { unknown++; continue; }
    sec += i === index ? Math.max(0, d - (curTime || 0)) : d;
  }
  const r = rate > 0 ? rate : 1;
  return { sec: sec / r, unknown };
}
// Queue entries that repeat an earlier song (same track id), keeping the
// current entry and the first of each. Returns the indexes to remove.
export function duplicateIndexes(queue, index) {
  const seen = new Map();
  const drop = [];
  const cur = queue[index];
  if (cur) seen.set(cur.id, index);
  queue.forEach((t, i) => {
    if (!t || i === index) return;
    if (seen.has(t.id)) drop.push(i); else seen.set(t.id, i);
  });
  return drop;
}

/* ---------------------------------------------------- silence trimming */
// From a stored waveform (Uint8 peaks scaled to the loudest bin with a 0.7
// curve, see audiomath.peaksOf) find how much near-silence a song has at its
// start and end. Conservative: one bin of margin, and only trims of at least
// `minSec` count. Returns { start, end } in seconds (end = null: play to the end).
export function silenceTrim(peaks, duration, { threshold = 4, minSec = 0.6, maxStartFrac = 0.25, maxEndFrac = 0.35 } = {}) {
  const n = peaks ? peaks.length : 0;
  if (!n || !(duration > 10)) return { start: 0, end: null };
  const bin = duration / n;
  let a = 0;
  while (a < n && peaks[a] <= threshold) a++;
  let b = n - 1;
  while (b > a && peaks[b] <= threshold) b--;
  if (a >= n) return { start: 0, end: null }; // all silent: leave it alone
  let start = Math.max(0, (a - 1) * bin);
  let end = Math.min(duration, (b + 2) * bin);
  if (start < minSec || start > duration * maxStartFrac) start = 0;
  if (duration - end < minSec || duration - end > duration * maxEndFrac) end = null;
  return { start: Math.round(start * 100) / 100, end: end == null ? null : Math.round(end * 100) / 100 };
}

/* ---------------------------------------------------------- volume limit */
// The volume actually used with a hearing-safety limit (1 = no limit).
export const cappedVolume = (v, cap = 1) => Math.max(0, Math.min(+v || 0, cap > 0 && cap <= 1 ? cap : 1));

/* ------------------------------------------------------- genre EQ presets */
// Default genre → preset rules (first match wins; genre text is matched as
// lower-case words / phrases). `map` entries: [pattern, presetId].
export const GENRE_EQ_DEFAULT = [
  ["classical|baroque|opera|orchestral|symphon|chamber", "classical"],
  ["jazz|swing|bebop|blues", "jazz"],
  ["hip hop|hip-hop|hiphop|rap|trap|r&b|rnb", "hiphop"],
  ["electronic|electronica|techno|house|trance|edm|dance|drum and bass|dnb|dubstep|ambient", "electronic"],
  ["metal|rock|punk|grunge|alternative|indie rock", "rock"],
  ["acoustic|folk|singer-songwriter|bluegrass|country", "acoustic"],
  ["pop|k-pop|synthpop", "pop"],
  ["podcast|speech|spoken|audiobook|talk|news", "podcast"],
];
export function presetForGenre(genre, map = GENRE_EQ_DEFAULT, { spoken = false } = {}) {
  if (spoken) {
    const sp = map.find(([, id]) => id === "podcast");
    if (sp) return "podcast";
  }
  const g = String(genre || "").toLowerCase().trim();
  if (!g) return null;
  for (const [pattern, id] of map) {
    const parts = String(pattern).toLowerCase().split("|").map((p) => p.trim()).filter(Boolean);
    if (parts.some((p) => g.includes(p))) return id;
  }
  return null;
}

/* ------------------------------------------------------- .lrc sidecars */
// "Music/Artist/01 Song.flac" and "Music/Artist/01 Song.lrc" belong together.
export const sidecarKey = (path) => String(path || "").replace(/\\/g, "/").replace(/\.[^./]+$/, "").toLowerCase();
// tracks: [{ id, path }], lrcPaths: [path] → Map(trackId → lrc path).
// Exact folder + name first; otherwise a unique same-name .lrc anywhere.
export function matchSidecars(tracks, lrcPaths) {
  const exact = new Map(), byName = new Map();
  for (const p of lrcPaths) {
    const k = sidecarKey(p);
    exact.set(k, p);
    const name = k.split("/").pop();
    byName.set(name, byName.has(name) ? null : p);
  }
  const out = new Map();
  for (const t of tracks) {
    const k = sidecarKey(t.path || t.name);
    if (!k) continue;
    const hit = exact.get(k) || byName.get(k.split("/").pop());
    if (hit) out.set(t.id, hit);
  }
  return out;
}

/* ------------------------------------------------------ listening log CSV */
const csvCell = (v) => {
  const s = v == null ? "" : String(v);
  // Cells that start like a formula are prefixed so spreadsheets show text.
  const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  return /[",\n\r]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
};
export function playsToCSV(rows) {
  const head = ["played_at", "seconds", "title", "artist", "album", "kind", "duration"];
  const lines = [head.join(",")];
  for (const p of rows || []) {
    const t = p.t || {};
    lines.push([new Date(p.at).toISOString(), p.sec | 0, t.title, t.kind === "radio" ? "" : t.artist, t.album, t.kind, t.duration ? Math.round(t.duration) : ""].map(csvCell).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}
