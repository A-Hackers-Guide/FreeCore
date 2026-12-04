// Library browsing by genre and by decade (Your library → Genres / Decades),
// with play, shuffle and album-shuffle for each group.
import { h, clear } from "../core/core.js";
import * as P from "./player.js";
import { collator, plural } from "./store.js";
import { albumsOf, byDiscTrack } from "./library.js";
import { trackList, emptyState, btn, totalTime } from "./ui.js";
import { genreGroups, decadeGroups, albumShuffle, hashSeed, paletteFor } from "./recap.js";

export const playAlbumShuffle = (tracks) => {
  const albums = albumsOf(tracks).map((a) => ({ ...a, tracks: a.tracks.slice().sort(byDiscTrack) }));
  const q = albumShuffle(albums);
  if (q.length) P.setQueue(q, 0, { keepOrder: true });
};

function groupView(groups, { label, empty, sort }) {
  const out = h("div.browse-view");
  const detail = h("div");
  const keys = [...groups.keys()].sort(sort);
  if (!keys.length) return emptyState("album", empty[0], empty[1]);
  let current = null;
  const open = (k) => {
    current = k;
    [...grid.children].forEach((c) => c.classList.toggle("on", c.dataset.k === String(k)));
    const tracks = groups.get(k).slice().sort((a, b) => collator.compare(a.artist, b.artist) || collator.compare(a.album, b.album) || byDiscTrack(a, b));
    clear(detail).append(
      h("div.row.wrap.toolbar", h("h2.grow", label(k)),
        btn("play", "Play", () => P.setQueue(tracks, 0, { shuffle: false }), "primary sm"),
        btn("shuffle", "Shuffle", () => P.setQueue(tracks, 0, { shuffle: true }), "sm"),
        btn("album", "Album shuffle", () => playAlbumShuffle(tracks), "ghost sm"),
        h("span.muted.small", `${plural(tracks.length, "song")}${totalTime(tracks) ? " · " + totalTime(tracks) : ""}`)),
      trackList(tracks, { onPlay: (t, i) => P.setQueue(tracks, i, { keepOrder: true }) }));
    detail.scrollIntoView({ block: "nearest" });
  };
  const grid = h("div.browse-grid", keys.map((k) => {
    const pal = paletteFor(hashSeed(String(k)));
    return h("button.browse-tile", { type: "button", dataset: { k: String(k) }, style: { background: `linear-gradient(135deg, ${pal[1]}, ${pal[0]})` }, onclick: () => open(k) },
      h("strong", label(k)), h("span", plural(groups.get(k).length, "song")));
  }));
  out.append(grid, detail);
  if (!current) open(keys[0]);
  return out;
}

export const genresView = (tracks) => {
  const g = genreGroups(tracks);
  return groupView(g, { label: (k) => k, empty: ["No genres yet", "Your songs don't have genre tags. Add them with Edit tags."], sort: (a, b) => g.get(b).length - g.get(a).length || collator.compare(a, b) });
};
export const decadesView = (tracks) => groupView(decadeGroups(tracks), { label: (k) => `${k}s`, empty: ["No years yet", "Your songs don't have year tags. Add them with Edit tags."], sort: (a, b) => b - a });
