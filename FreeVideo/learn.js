// Learning helpers: transcript search, timestamped notes exported as
// Markdown, chapters found in a video's description, speed-learning presets.
// Pure functions (no DOM), unit-tested in node.

export const fold = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
// Cue markup (<i>, <c.x>, <00:01.000>) -> plain text on one line.
export const cueText = (t) => String(t || "").replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/\s*\n\s*/g, " ").trim();

// Transcript lines: consecutive identical cues (roll-up captions) are merged.
export function transcriptLines(cues = []) {
  const out = [];
  for (const c of cues) {
    const text = cueText(c.text);
    if (!text) continue;
    const last = out[out.length - 1];
    if (last && last.text === text && c.start - last.end < 1) { last.end = c.end; continue; }
    out.push({ start: c.start, end: c.end, text });
  }
  return out;
}

// Search inside transcript lines: every query word must appear (accent- and
// case-insensitive). -> [{ i, start, text, ranges: [[from, to], ...] }]
export function searchTranscript(lines = [], q = "") {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const out = [];
  lines.forEach((l, i) => {
    const f = fold(l.text);
    if (f.length !== l.text.length) { if (!words.every((w) => f.includes(w))) return; out.push({ i, start: l.start, text: l.text, ranges: [] }); return; }
    const ranges = [];
    for (const w of words) {
      let k = f.indexOf(w);
      if (k < 0) return;
      while (k >= 0) { ranges.push([k, k + w.length]); k = f.indexOf(w, k + w.length); }
    }
    ranges.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const r of ranges) { const m = merged[merged.length - 1]; if (m && r[0] <= m[1]) m[1] = Math.max(m[1], r[1]); else merged.push([...r]); }
    out.push({ i, start: l.start, text: l.text, ranges: merged });
  });
  return out;
}
// Index of the line playing at time t (-1 before the first).
export function lineAt(lines, t) {
  let lo = 0, hi = lines.length - 1, ans = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (lines[mid].start <= t + 0.05) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
  return ans;
}

export function hms(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : String(m)) + ":" + String(s).padStart(2, "0");
}

// Chapters written in a description ("0:00 Intro", "12:34 - Part two", "1:02:03 Title").
// Needs at least 2 timestamps in increasing order; returns [] otherwise.
export function chaptersFromText(text = "") {
  const out = [];
  for (const raw of String(text).split(/\r?\n/)) {
    const m = raw.trim().match(/^(?:[-•*•]\s*)?\(?((?:\d{1,2}:)?\d{1,2}:\d{2})\)?\s*(?:[-–—:|.]\s*)?(.{1,120})$/);
    if (!m) continue;
    const p = m[1].split(":").map(Number);
    const start = p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1];
    const title = m[2].trim();
    if (!title || /^\d+$/.test(title)) continue;
    out.push({ start, title });
  }
  if (out.length < 2) return [];
  for (let i = 1; i < out.length; i++) if (out[i].start <= out[i - 1].start) return [];
  return out;
}

// Notes -> Markdown. notes: [{ t, text }], chapters: [{ start, title }];
// link(t) -> URL that opens the video at t (or null).
export function notesMarkdown({ title = "Video", url = "", notes = [], chapters = [], link = null, date = new Date() } = {}) {
  const ts = (t) => { const s = hms(t); const u = link ? link(t) : null; return u ? `[${s}](${u})` : `**${s}**`; };
  const md = [`# ${title.replace(/\n/g, " ")}`, ""];
  if (url) md.push(`Video: ${url}`, "");
  md.push(`_Notes from FreeVideo, ${date.toISOString().slice(0, 10)}_`, "");
  if (chapters.length) { md.push("## Chapters", ""); for (const c of chapters) md.push(`- ${ts(c.start)} ${c.title}`); md.push(""); }
  md.push("## Notes", "");
  if (!notes.length) md.push("_No notes yet._");
  for (const n of [...notes].sort((a, b) => a.t - b.t)) {
    const lines = String(n.text || "").trim().split(/\r?\n/);
    md.push(`- ${ts(n.t)} ${lines[0]}`);
    for (const l of lines.slice(1)) md.push(`  ${l}`);
  }
  return md.join("\n") + "\n";
}

// Speed-learning presets (the player applies speed + subtitle settings).
export const SPEED_PRESETS = [
  { id: "normal", label: "Normal", speed: 1, hint: "1× · as made" },
  { id: "focus", label: "Focus", speed: 1.25, hint: "1.25× · a little quicker" },
  { id: "lecture", label: "Lecture", speed: 1.5, subs: true, hint: "1.5× · subtitles on" },
  { id: "skim", label: "Skim", speed: 2, subs: true, hint: "2× · subtitles on" },
  { id: "study", label: "Study", speed: 0.85, subs: true, hint: "0.85× · subtitles on, for hard material" },
  { id: "language", label: "Language learning", speed: 0.75, subs: true, dual: true, hint: "0.75× · two subtitle languages" },
];
