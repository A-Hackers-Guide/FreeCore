// Accessibility helpers for captions: style presets (font, edge, colour,
// background), and "sync by ear" — tap a line when you hear it and the
// subtitle offset is worked out. Pure, unit-tested in node.

export const SUB_FONTS = { default: "Default", readable: "Extra readable", serif: "Serif", mono: "Monospace", casual: "Casual", smallcaps: "Small capitals" };
export const SUB_EDGES = { default: "Default", outline: "Outline", shadow: "Drop shadow", raised: "Raised", depressed: "Depressed", none: "None" };

// Each preset sets several subtitle prefs at once.
export const CAPTION_PRESETS = [
  { id: "classic", label: "Classic", hint: "White text on a dark box", set: { subSize: "m", subColor: "white", subBg: "semi", subFont: "default", subEdge: "default" } },
  { id: "cinema", label: "Cinema", hint: "White text with a drop shadow, no box", set: { subSize: "m", subColor: "white", subBg: "none", subFont: "default", subEdge: "shadow" } },
  { id: "visibility", label: "High visibility", hint: "Large yellow text with a thick outline", set: { subSize: "l", subColor: "yellow", subBg: "none", subFont: "readable", subEdge: "outline" } },
  { id: "lowvision", label: "Low vision", hint: "Huge, extra-readable text on a solid box", set: { subSize: "xxl", subColor: "white", subBg: "solid", subFont: "readable", subEdge: "none" } },
  { id: "dyslexia", label: "Easy reading", hint: "Extra-readable font, roomy, on a solid box", set: { subSize: "l", subColor: "white", subBg: "solid", subFont: "readable", subEdge: "default" } },
  { id: "compact", label: "Compact", hint: "Small text that covers less of the picture", set: { subSize: "s", subColor: "white", subBg: "semi", subFont: "default", subEdge: "default" } },
];
const DEF = { subSize: "m", subColor: "white", subBg: "semi", subFont: "default", subEdge: "default" };
// The preset matching the current prefs ({ get(k) }), or "" for a custom style.
export function captionPresetOf(prefs) {
  const get = (k) => { const v = prefs && prefs.get ? prefs.get(k) : prefs && prefs[k]; return v == null || v === "" ? DEF[k] : v; };
  const p = CAPTION_PRESETS.find((c) => Object.entries(c.set).every(([k, v]) => get(k) === v));
  return p ? p.id : "";
}

// The next few cues starting after raw time t (cue time, before any offset),
// plus the one on screen now: [{ start, text }].
export function nextCueChoices(cues = [], t = 0, n = 4) {
  const clean = (s) => String(s || "").replace(/<[^>]*>/g, "").replace(/\s*\n\s*/g, " ").trim();
  const out = [];
  for (const c of cues) {
    if (c.end < t - 0.2) continue;
    const text = clean(c.text);
    if (!text) continue;
    out.push({ start: c.start, text });
    if (out.length >= n) break;
  }
  return out;
}
// You heard a line (cue time `cueStart`) at video time `heardAt`: the offset
// that shows it right then, rounded to 0.1 s and kept within ±10 minutes.
export function tapSyncDelay(cueStart, heardAt) {
  const d = Math.round(((+heardAt || 0) - (+cueStart || 0)) * 10) / 10;
  return Math.max(-600, Math.min(600, d));
}

// Which subtitle track to turn on when a video starts, or -1.
//   want: the language last chosen ("" = the viewer turned them off / never chose);
//   always: "Always show subtitles" (accessibility); langs: the device's languages.
// Human-made tracks beat automatic ones; with `always` and no match, the first
// human-made track (or any) is used so captions are never silently missing.
export function pickDefaultSub(subs = [], { want = "", always = false, langs = [] } = {}) {
  if (!subs.length) return -1;
  const base = (l) => String(l || "").toLowerCase().split(/[-_]/)[0];
  const find = (lang) => {
    if (!lang) return -1;
    const b = base(lang);
    const i = subs.findIndex((s) => base(s.lang) === b && !s.auto);
    return i >= 0 ? i : subs.findIndex((s) => base(s.lang) === b);
  };
  if (want) { const i = find(want); if (i >= 0 || !always) return i; }
  if (!always) return -1;
  for (const l of langs) { const i = find(l); if (i >= 0) return i; }
  const human = subs.findIndex((s) => !s.auto);
  return human >= 0 ? human : 0;
}

// What the "Say the time" key announces (on demand; the seek bar no longer
// chatters while it has focus and the video plays):
// "12:03 of 1:30:00, 1 h 18 min left, chapter: Results". Live: how far behind.
export function timeAnnouncement({ t = 0, d = 0, live = false, behind = 0, chapter = "", rate = 1, fmtTime = (s) => String(Math.round(s)), fmtDur = (s) => Math.round(s / 60) + " min" } = {}) {
  if (live) return behind > 8 ? `Live, ${fmtTime(behind)} behind` : "Live";
  const parts = [d > 0 ? `${fmtTime(t)} of ${fmtTime(d)}` : fmtTime(t)];
  if (d > 0) {
    const left = Math.max(0, d - t) / (rate > 0 ? rate : 1);
    const s = Math.round(left);
    parts.push(left < 60 ? `${s} second${s === 1 ? "" : "s"} left` : `${fmtDur(left)} left`);
  }
  if (rate && Math.abs(rate - 1) > 0.01) parts.push(`at ${rate}× speed`);
  if (chapter) parts.push(`chapter: ${chapter}`);
  return parts.join(", ");
}
