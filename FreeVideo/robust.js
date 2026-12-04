// Round 6: small pure helpers that make playback and storage sturdier, kept
// free of the DOM so they're unit-tested in node (tests/v6.test.mjs).
//   - HLS fatal-error policy (back-off retries, offline wait, codec swap)
//   - storage quota errors -> a clear message
//   - live channel tuning and drift
//   - continuous-watching bookkeeping that survives reloads
//   - My videos search index + sorting for big libraries
//   - virtual grid window maths
//   - focus-trap index cycling

/* ----------------------------------------------------------- HLS errors */

export const HLS_MAX_NET = 4, HLS_MAX_MEDIA = 2;
export const backoff = (n, base = 1000, max = 8000) => Math.min(max, base * Math.pow(2, Math.max(0, n)));
const MANIFEST = new Set(["manifestLoadError", "manifestLoadTimeOut", "manifestParsingError"]);

// What to do with an hls.js error event.
// -> { kind: "ignore" | "retry" | "reload" | "wait-online" | "recover" | "swap" | "fatal", delay?, why? }
//   retry: hls.startLoad() after `delay` ms; reload: loadSource(url) again after `delay`;
//   recover: recoverMediaError(); swap: swapAudioCodec() + recoverMediaError().
export function hlsErrorAction({ type = "", details = "", fatal = false, netRetry = 0, mediaRetry = 0, swapped = false, online = true, code = 0 } = {}) {
  if (!fatal) return { kind: "ignore" };
  if (type === "networkError") {
    if (!online) return { kind: "wait-online", why: "You're offline. The stream continues when you're back online." };
    if (MANIFEST.has(details)) {
      if (details === "manifestParsingError") return { kind: "fatal", why: "That link isn't a stream FreeVideo can read (the playlist is broken or not HLS)." };
      // A definite "no" from the server isn't worth retrying.
      if (code === 401 || code === 403 || code === 404 || code === 410) return { kind: "fatal", why: `The stream answered ${code}${code === 404 || code === 410 ? " (not found: the link may have expired)" : " (not allowed)"}.` };
      if (netRetry < 2) return { kind: "reload", delay: backoff(netRetry) };
      return { kind: "fatal", why: code ? `The stream answered ${code}.` : "The stream couldn't be loaded. Its server may not allow playback from web pages (CORS), or the link has expired." };
    }
    if (netRetry < HLS_MAX_NET) return { kind: "retry", delay: backoff(netRetry) };
    return { kind: "fatal", why: "The stream stopped loading (network or CORS error)." };
  }
  if (type === "mediaError") {
    if (mediaRetry < HLS_MAX_MEDIA) return { kind: "recover" };
    if (!swapped) return { kind: "swap" };
    return { kind: "fatal", why: "The stream couldn't be decoded by this browser." };
  }
  return { kind: "fatal", why: "The stream can't be played (" + (details || type || "unknown error") + ")." };
}

/* -------------------------------------------------------- storage quota */

export function isQuotaError(e) {
  if (!e) return false;
  const n = e.name || "", m = String(e.message || "");
  return n === "QuotaExceededError" || n === "NS_ERROR_DOM_QUOTA_REACHED" || e.code === 22 || e.code === 1014 ||
    /quota|exceed.*(storage|space)|not enough (storage|space)|disk (is )?full/i.test(m);
}
// A sentence for a toast. what: "this download", "the recording", ...
export function storageErrorText(e, what = "this") {
  if (isQuotaError(e)) return `There isn't enough storage space in this browser to save ${what}. Free some space (Downloads, or videos copied into My videos) and try again.`;
  return (e && e.message) || String(e || "Something went wrong.");
}

/* ------------------------------------------------------------ live TV */

// Seconds into a scheduled programme at `now` (ms), kept inside the file.
export function liveTuneTarget(start, now, dur = 0) {
  const t = Math.max(0, (now - start) / 1000);
  return dur > 0 ? Math.min(t, Math.max(0, dur - 1)) : t;
}
// Should a live channel jump back in step with the schedule? Only when the
// viewer didn't pause or seek on purpose (that's time-shifting), it's playing,
// and it has fallen behind (stalls) or run ahead by more than `threshold` s.
export function liveResync({ edge, current, paused = false, userShifted = false, threshold = 20 } = {}) {
  if (paused || userShifted || !isFinite(edge) || !isFinite(current)) return false;
  return Math.abs(edge - current) > threshold;
}

/* ------------------------------------------- continuous watching (kids) */

// { sec, last } -> with `addSec` more watched at `now`; a gap longer than
// `gapMs` since the last watched moment counts as a break.
export function contAfter(c, now, addSec = 0, gapMs = 10 * 60000) {
  const cur = c && isFinite(c.sec) && isFinite(c.last) ? c : { sec: 0, last: 0 };
  const sec = now - cur.last > gapMs ? 0 : cur.sec;
  return addSec > 0 ? { sec: sec + addSec, last: now } : { sec, last: cur.last };
}

/* ------------------------------------------------- big library search */

// Lower-cased text a video is found by (title, NFO title, file name, folder).
export const searchHay = (r) => [r.title, r.nfo && r.nfo.title, r.name, r.folder].filter(Boolean).join(" \u0001 ").toLowerCase();
// Every word of the query must appear (in any order).
export function queryWords(q) { return String(q || "").toLowerCase().split(/\s+/).filter(Boolean); }
export function matches(hay, words) { for (const w of words) if (!hay.includes(w)) return false; return true; }

let collator = null;
const coll = () => collator || (collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }));
export const SORT_CMP = {
  added: (a, b) => (b.added || 0) - (a.added || 0),
  name: (a, b) => coll().compare(a.title || "", b.title || ""),
  duration: (a, b) => (b.duration || 0) - (a.duration || 0),
  size: (a, b) => (b.size || 0) - (a.size || 0),
  folder: (a, b) => coll().compare(a.folder || "", b.folder || "") || coll().compare(a.title || "", b.title || ""),
};
// recs: the library; hays: Map id -> searchHay (built once, see makeIndex).
export function filterSort(recs, { q = "", sort = "added", hays = null } = {}) {
  const words = queryWords(q);
  const list = words.length ? recs.filter((r) => matches(hays && hays.has(r.id) ? hays.get(r.id) : searchHay(r), words)) : recs.slice();
  return list.sort(SORT_CMP[sort] || SORT_CMP.added);
}
// Reusable index: hays are recomputed only for records that changed.
export function makeIndex() {
  const hays = new Map(), sigs = new Map();
  return {
    hays,
    update(recs) {
      const keep = new Set();
      for (const r of recs) {
        keep.add(r.id);
        const sig = (r.title || "") + "\u0001" + (r.nfo && r.nfo.title || "") + "\u0001" + (r.name || "") + "\u0001" + (r.folder || "");
        if (sigs.get(r.id) !== sig) { sigs.set(r.id, sig); hays.set(r.id, searchHay(r)); }
      }
      for (const id of [...hays.keys()]) if (!keep.has(id)) { hays.delete(id); sigs.delete(id); }
      return hays;
    },
  };
}

/* ------------------------------------------------------- virtual grid */

// Which rows of a virtual grid to render.
//   count items, cols per row, rowH (px, incl. gap), viewTop (px scrolled past
//   the grid's top; may be negative), viewH (px visible), overscan (rows).
export function gridWindow({ count = 0, cols = 1, rowH = 1, viewTop = 0, viewH = 0, overscan = 2 } = {}) {
  cols = Math.max(1, cols | 0); rowH = Math.max(1, rowH);
  const rows = Math.ceil(count / cols);
  // Scrolled past the end (e.g. a filter just shrank the list): show the last
  // rows rather than nothing.
  const fit = Math.ceil(Math.max(0, viewH) / rowH) + overscan;
  const first = Math.max(0, Math.min(rows - fit, Math.floor(viewTop / rowH) - overscan));
  const last = Math.max(first, Math.min(rows, Math.ceil((viewTop + viewH) / rowH) + overscan));
  return { rows, first, last, start: first * cols, end: Math.min(count, last * cols), padTop: first * rowH, total: rows * rowH };
}

/* ---------------------------------------------------------- focus trap */

// Next index when Tab (or Shift+Tab) is pressed inside a dialog of `len`
// focusable elements while element `cur` (-1 = outside) has focus.
export function trapIndex(len, cur, back = false) {
  if (len <= 0) return -1;
  if (cur < 0 || cur >= len) return back ? len - 1 : 0;
  return back ? (cur - 1 + len) % len : (cur + 1) % len;
}

/* ------------------------------------------------- up-next countdown */

// The "Up next in 5 s" countdown waits while something else needs the viewer:
// a dialog or menu is open (it used to navigate away underneath it), the tour
// is showing, or the page is in the background. `doc` is a Document-like
// object ({ hidden, querySelector }).
export function upNextHeld(doc) {
  if (!doc) return false;
  if (doc.hidden || doc.visibilityState === "hidden") return true;
  return !!doc.querySelector(".backdrop, .menu, .fc-tour-layer");
}
