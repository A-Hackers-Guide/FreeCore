// Skip counting: a manual Next early in a song (first 30 s, or before half
// of it) counts as a skip. Kept on this device only (localStorage
// "freemusic.skips": id -> { n, last, t }); used by the "Skips" smart-playlist
// rule, the built-in "Often skipped" list and the Stats page.
import { store, on } from "./store.js";

const KEY = "skips", MAX = 1000;
export const skipsOn = () => store.get("countSkips", true);
export const skipMap = () => store.get(KEY, {});
export const skipCount = (id) => (skipMap()[id] || {}).n || 0;
export function resetSkips(ids) {
  store.update(KEY, {}, (m) => { if (!ids) return {}; for (const id of ids) delete m[id]; return m; });
}
// Most-skipped songs, most first: [{ t, n, last }].
export function topSkipped(limit = 20) {
  return Object.values(skipMap()).filter((x) => x && x.t && x.n > 0).sort((a, b) => b.n - a.n || b.last - a.last).slice(0, limit);
}
on("skip", ({ track }) => {
  if (!skipsOn() || !track || track.transient || !track.id) return;
  store.update(KEY, {}, (m) => {
    const e = m[track.id] || { n: 0 };
    m[track.id] = { n: e.n + 1, last: Date.now(), t: { id: track.id, kind: track.kind, title: track.title, artist: track.artist, album: track.album, duration: track.duration, src: track.src, ident: track.ident, artId: track.artId, art: track.art, path: track.path, fileId: track.fileId, start: track.start, end: track.end } };
    const ids = Object.keys(m);
    if (ids.length > MAX) ids.sort((a, b) => m[a].last - m[b].last).slice(0, ids.length - MAX).forEach((k) => delete m[k]);
    return m;
  });
});
