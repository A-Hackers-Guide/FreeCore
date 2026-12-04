// Pure queue / playback decisions used by player.js (no DOM, no audio), so
// the tricky edge cases (queue end, repeat + shuffle, crossfade rules, session
// restore) have regression tests in tests/round6.test.mjs.

// The entry that plays automatically after `index` ends (-1 = stop).
// Repeat "one" is handled by the caller (it replays the same element).
export function autoNext(index, len, repeat) {
  if (!len) return -1;
  if (index + 1 < len) return index + 1;
  return repeat === "all" ? 0 : -1;
}
// The Next button: wraps when repeating (all or one) or with a single song,
// otherwise -1 at the end of the queue ("that was the last song").
export function manualNext(index, len, repeat) {
  if (!len) return -1;
  if (index + 1 < len) return index + 1;
  return repeat !== "off" || len === 1 ? 0 : -1;
}
// The Previous button (after the "restart the song if > 3 s in" rule).
export function manualPrev(index, len, repeat) {
  if (!len) return -1;
  if (index > 0) return index - 1;
  return repeat === "all" ? len - 1 : 0;
}
// Should a crossfade into the next song start now?
// o: { fade, spoken, plain, nextOk, sameFile, duration, remaining, repeat, sleepTrack, paused, fading, abLoop }
export function shouldCrossfade(o) {
  const f = +o.fade || 0;
  if (f <= 0 || o.spoken || o.plain || o.fading || o.sameFile || o.paused || o.sleepTrack || o.abLoop) return false;
  if (o.repeat === "one" || !o.nextOk) return false;
  if (!(o.duration > f * 2 + 5)) return false;
  return o.remaining <= f && o.remaining > 0.25;
}
// Rebuild the queue from a saved session: transient entries (files opened
// from the OS, radio recordings: blob URLs that died with the page) are
// dropped, the current entry is found again and its position kept only if it
// survived. Returns null when nothing can be restored.
export function restoreSession(s, makeQid) {
  if (!s || !Array.isArray(s.queue) || !s.queue.length) return null;
  const curQ = s.queue[(s.index | 0)] || null;
  const queue = s.queue.filter((q) => q && typeof q === "object" && !q.transient && q.id).map((q) => (q.qid ? q : { ...q, qid: makeQid() }));
  if (!queue.length) return null;
  let index = curQ && !curQ.transient ? queue.findIndex((q) => q.qid === curQ.qid) : -1;
  const kept = index >= 0;
  if (index < 0) index = 0;
  index = Math.max(0, Math.min(queue.length - 1, index));
  const pos = kept ? Math.max(0, +s.pos || 0) : 0;
  const qids = new Set(queue.map((q) => q.qid));
  const orig = Array.isArray(s.orig) ? s.orig.filter((id) => qids.has(id)) : null;
  return { queue, index, pos, orig: orig && orig.length ? orig : null, fade: typeof s.fade === "number" ? s.fade : null };
}
// A start index the queue really has (callers sometimes pass -1 or a stale index).
export const safeStart = (start, len) => (len ? Math.max(0, Math.min(len - 1, start | 0)) : 0);

// IndexedDB / localStorage "disk full" errors look different per browser.
export function isQuotaError(e) {
  if (!e) return false;
  const n = e.name || "", m = String(e.message || "");
  return n === "QuotaExceededError" || n === "NS_ERROR_DOM_QUOTA_REACHED" || e.code === 22 || e.code === 1014 || /quota|disk.*full|storage.*full/i.test(m);
}

// Play-count resets ({ id: time, "*": time for every song }): does a play
// logged at `at` still count for track `id`? (Listening time always counts.)
export function countsAfterReset(resets, id, at) {
  const r = Math.max((resets && resets["*"]) || 0, (resets && resets[id]) || 0);
  return at >= r;
}
