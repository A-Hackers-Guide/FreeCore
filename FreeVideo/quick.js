// Round 9: the "Captions & audio" quick menu (Shift+C in the player, or the
// palette). One short list with what people reach for mid-film: captions on /
// off, bigger / smaller, position, background, audio track, audio description
// and the hearing helpers. Pure helpers here (tests/v9.test.mjs); the panel
// itself is drawn by player.js (openPanel("quick")).
import { SUB_SIZES, SUB_POS, SUB_BGS } from "./logic.js";

const SIZE_ORDER = Object.keys(SUB_SIZES);   // xs … xxl
const POS_ORDER = Object.keys(SUB_POS);      // bottom raised top
const BG_ORDER = Object.keys(SUB_BGS);       // none semi solid

// One step bigger (+1) or smaller (-1), stopping at the ends.
export function stepSubSize(cur, dir) {
  const i = SIZE_ORDER.indexOf(cur);
  const at = i < 0 ? SIZE_ORDER.indexOf("m") : i;
  return SIZE_ORDER[Math.max(0, Math.min(SIZE_ORDER.length - 1, at + (dir > 0 ? 1 : -1)))];
}
export const atSizeEnd = (cur, dir) => stepSubSize(cur, dir) === cur;

// Next value in a list, wrapping round (unknown -> the first).
export function cycle(list, cur) {
  const i = list.indexOf(cur);
  return list[(i + 1) % list.length];
}
export const nextSubPos = (cur) => cycle(POS_ORDER, cur || "bottom");
export const nextSubBg = (cur) => cycle(BG_ORDER, cur || "semi");

// "Large (4 of 6)" for the size row.
export function sizeLabel(cur) {
  const i = SIZE_ORDER.indexOf(cur);
  const k = i < 0 ? "m" : cur;
  return `${SUB_SIZES[k]} (${SIZE_ORDER.indexOf(k) + 1} of ${SIZE_ORDER.length})`;
}

// Which audio tracks are there? media.audio (server / HLS) wins over the
// browser's own audioTracks. -> { list: [{ label, on }], kind: "media" | "native" | "none" }
export function audioChoices(mediaAudio, nativeTracks) {
  if (Array.isArray(mediaAudio) && mediaAudio.length > 1) return { kind: "media", list: mediaAudio.map((a, i) => ({ label: String(a.label || "Track " + (i + 1)), on: !!a.on })) };
  const n = Array.isArray(nativeTracks) ? nativeTracks : [];
  if (n.length > 1) return { kind: "native", list: n.map((t, i) => ({ label: String(t.label || t.language || "Track " + (i + 1)), on: !!t.enabled })) };
  return { kind: "none", list: [] };
}
// Audio-description tracks often say so in their label or language tag.
export const isDescribedTrack = (label = "") => /\b(audio[ -]?description|described|descriptive|\bAD\b)\b/i.test(String(label));
