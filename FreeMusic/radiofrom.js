// "Start radio": an endless-feeling queue of similar things, built only from
// free sources. Songs: same artist + same subjects on the Internet Archive,
// similar artists (ListenBrainz open data) with free albums, plus matching
// songs from your library. Stations: stations sharing its tags.
import { toast, shuffleArray } from "../core/core.js";
import * as P from "./player.js";
import { norm, stationTrack } from "./store.js";
import { archiveSearch, archiveItem, similarStations, LEGAL } from "./sources.js";
import { libraryTracks } from "./library.js";

const q = (s) => `"${String(s).replace(/["\\]/g, "")}"`;

export async function startRadio(t) {
  if (!t) return;
  if (t.kind === "podcast" || t.kind === "book") { toast("Radio works for songs and stations."); return; }
  toast(`Starting radio from "${t.title}"…`, { ms: 2000 });
  try {
    if (t.kind === "radio") {
      const list = await similarStations(t.station || { stationuuid: t.uuid, tags: "" }, 40);
      if (!list.length) { toast("No similar stations found."); return; }
      P.setQueue([t, ...list.map(stationTrack)], 0, { keepOrder: true });
      return;
    }
    const pool = [];
    // Your own library: same artist or genre.
    const lib = await libraryTracks();
    const genre = norm(t.genre);
    pool.push(...shuffleArray(lib.filter((x) => x.id !== t.id && ((t.artist && norm(x.artist) === norm(t.artist)) || (genre && norm(x.genre) === genre)))).slice(0, 25));
    // The Internet Archive: the same creator and the same subjects/genres.
    if (navigator.onLine !== false) {
      let subjects = [];
      if ((t.kind === "archive") && t.ident) { try { subjects = (await archiveItem(t.ident)).subject.slice(0, 4); } catch {} }
      if (!subjects.length && t.genre) subjects = [t.genre];
      const parts = [];
      if (t.artist && t.artist !== "Unknown artist") parts.push(`creator:(${q(t.artist)})`);
      for (const s of subjects) parts.push(`subject:(${q(s)})`);
      if (parts.length) {
        const r = await archiveSearch(`(${parts.join(" OR ")}) AND mediatype:(audio OR etree) AND ${LEGAL}`, { rows: 30 });
        const items = shuffleArray(r.items.filter((x) => x.id !== t.ident)).slice(0, 6);
        const albums = await Promise.all(items.map((it) => archiveItem(it.id).catch(() => null)));
        for (const a of albums) if (a && a.tracks.length) pool.push(...shuffleArray(a.tracks.filter((x) => !x.duration || x.duration < 1200)).slice(0, 4));
      }
      // Similar artists (ListenBrainz open data) that have free albums.
      if (t.artist && t.artist !== "Unknown artist") {
        try {
          const { similarFree } = await import("./discover.js");
          const items = shuffleArray(await similarFree(t.artist)).slice(0, 4);
          const albums = await Promise.all(items.map((it) => archiveItem(it.id).catch(() => null)));
          for (const a of albums) if (a && a.tracks.length) pool.push(...shuffleArray(a.tracks.filter((x) => !x.duration || x.duration < 1200)).slice(0, 3));
        } catch {}
      }
    }
    if (!pool.length) { toast("Couldn't find anything similar yet."); return; }
    const seen = new Set([t.id]);
    const list = shuffleArray(pool).filter((x) => !seen.has(x.id) && seen.add(x.id));
    P.setQueue([t, ...list], 0, { keepOrder: true, at: P.player.current && P.player.current.id === t.id ? P.times().time : 0 });
    toast(`Radio: ${list.length} songs like "${t.title}".`);
  } catch (e) {
    toast("Couldn't start radio: " + (e.message || e));
  }
}
