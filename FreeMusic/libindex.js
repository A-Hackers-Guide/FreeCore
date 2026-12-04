// Fast library search and list maths (pure, tested in tests/round6.test.mjs).
//
// Search: every track gets one normalised "haystack" string (title, artist,
// album, album artist, genre, year), built once and cached per track object
// (records are replaced, never mutated, when tags change, so the cache stays
// right). A query matches when every word appears somewhere in it, so
// "beatles help" finds Help! by The Beatles. Accents and case are ignored.
//
// Sorting: comparing with Intl.Collator is the slow part of sorting 20,000
// songs, so each field's collation key is computed once per track and the
// sort compares plain strings. Numbers inside text sort naturally ("Track 2"
// before "Track 10") because digit runs are zero-padded in the key.

export const normText = (s) => String(s == null ? "" : s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").trim();

const hay = new WeakMap();
export function haystack(t) {
  let s = hay.get(t);
  if (s == null) {
    s = normText([t.title, t.artist, t.album, t.albumArtist, t.genre, t.year].filter(Boolean).join(" \u0001 "));
    hay.set(t, s);
  }
  return s;
}
export const queryWords = (q) => normText(q).split(/\s+/).filter(Boolean);
export function matches(t, words) {
  if (!words.length) return true;
  const s = haystack(t);
  for (const w of words) if (!s.includes(w)) return false;
  return true;
}
export function searchTracks(tracks, q, limit = Infinity) {
  const words = Array.isArray(q) ? q : queryWords(q);
  if (!words.length) return limit < tracks.length ? tracks.slice(0, limit) : tracks.slice();
  const out = [];
  for (const t of tracks) { if (matches(t, words)) { out.push(t); if (out.length >= limit) break; } }
  return out;
}

// A collation key: lower case, no accents, leading "the " kept (as the
// collator does), digit runs padded so they compare numerically.
export const sortKey = (s) => normText(s).replace(/\d+/g, (d) => d.replace(/^0+(?=\d)/, "").padStart(12, "0"));
const keys = new WeakMap();
export function keyOf(t, field) {
  let m = keys.get(t);
  if (!m) keys.set(t, (m = {}));
  return m[field] != null ? m[field] : (m[field] = sortKey(t[field] || ""));
}
const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const num = (v) => parseInt(v, 10) || 0;
const discTrack = (a, b) => (a.disc || 0) - (b.disc || 0) || (a.track || 0) - (b.track || 0) || cmpStr(keyOf(a, "path") || keyOf(a, "title"), keyOf(b, "path") || keyOf(b, "title"));
// Comparators for the library's song sorts (same orders as before, faster).
export const FAST_SORTS = {
  title: (a, b) => cmpStr(keyOf(a, "title"), keyOf(b, "title")),
  artist: (a, b) => cmpStr(keyOf(a, "artist"), keyOf(b, "artist")) || cmpStr(keyOf(a, "album"), keyOf(b, "album")) || discTrack(a, b),
  album: (a, b) => cmpStr(keyOf(a, "album"), keyOf(b, "album")) || discTrack(a, b),
  year: (a, b) => num(b.year) - num(a.year) || cmpStr(keyOf(a, "album"), keyOf(b, "album")) || discTrack(a, b),
  genre: (a, b) => cmpStr(keyOf(a, "genre") || "￿", keyOf(b, "genre") || "￿") || cmpStr(keyOf(a, "artist"), keyOf(b, "artist")),
  added: (a, b) => (b.added || 0) - (a.added || 0),
  duration: (a, b) => (b.duration || 0) - (a.duration || 0),
  bpm: (a, b) => (a.bpm || 999) - (b.bpm || 999),
};

// Decorate-sort: each track's whole sort key for a field (artist → album →
// disc → track → path, ...) is one string, built once per track and cached, so
// sorting 20,000 songs is a single plain string comparison per step instead
// of up to five. Same order as FAST_SORTS (tests/round8.test.mjs checks it);
// "\u0000" separates the parts (it sorts before every other character).
const SEP = "\u0000";
const pad = (n, w) => String(Math.max(0, Math.min(10 ** w - 1, n | 0))).padStart(w, "0");
const dtKey = (t) => pad(t.disc || 0, 4) + SEP + pad(t.track || 0, 6) + SEP + (keyOf(t, "path") || keyOf(t, "title"));
const KEYERS = {
  title: (t) => keyOf(t, "title"),
  artist: (t) => keyOf(t, "artist") + SEP + keyOf(t, "album") + SEP + dtKey(t),
  album: (t) => keyOf(t, "album") + SEP + dtKey(t),
  year: (t) => pad(99999 - Math.max(0, Math.min(99999, num(t.year))), 5) + SEP + keyOf(t, "album") + SEP + dtKey(t),
  genre: (t) => (keyOf(t, "genre") || "\uffff") + SEP + keyOf(t, "artist"),
};
const fullKeys = new WeakMap();
const fullKey = (t, field) => {
  let m = fullKeys.get(t);
  if (!m) fullKeys.set(t, (m = {}));
  return m[field] != null ? m[field] : (m[field] = KEYERS[field](t));
};
export const canSortByKey = (field) => !!KEYERS[field];
// Returns a new sorted array (stable, like Array.prototype.sort).
export function sortByKey(list, field) {
  if (!KEYERS[field]) return list.slice().sort(FAST_SORTS[field]);
  const dec = list.map((t, i) => ({ k: fullKey(t, field), t, i }));
  dec.sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : a.i - b.i));
  return dec.map((d) => d.t);
}

// Virtual list window: which rows to render for a scroll position.
// Returns { start, end } (end exclusive), padded by `overscan` rows each side.
export function visibleRange(scrollTop, viewport, rowH, count, overscan = 8) {
  if (!count || !(rowH > 0)) return { start: 0, end: 0 };
  const first = Math.floor(Math.max(0, scrollTop) / rowH);
  const last = Math.ceil((Math.max(0, scrollTop) + Math.max(0, viewport)) / rowH);
  const start = Math.max(0, Math.min(count, first - overscan));
  const end = Math.max(start, Math.min(count, last + overscan));
  return { start, end };
}
