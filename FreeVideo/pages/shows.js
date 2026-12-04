// TV shows from your own files (media-center style): episodes found by file
// name (S01E02, 1x02, "Season 1" folders) grouped into shows and seasons,
// with "Next up". Also playlist files (M3U / XSPF) for your own videos.
import { h, fmt, toast, pickFiles, downloadBlob } from "../../core/core.js";
import { S, isKids, profiles, watchHref, resumeKey } from "../ctx.js";
import * as local from "../local.js";
import { groupShows, nextUpEpisode, epLabel, parsePlaylistFile, matchPlaylist, toXSPF } from "../ownmedia.js";
import { tile, emptyBox, vi, pageHead } from "../ui.js";

const epState = (e) => {
  const k = resumeKey("local", e.rec.id);
  const r = S.resume.get(k);
  return { watched: S.resume.watched(k), progress: S.resume.progress(k), at: Math.max(r ? r.at : 0, S.finishedMap()[k] || 0) };
};
const epTitle = (e) => epLabel(e) + (e.title ? " · " + e.title : "");
const canSeeLocal = () => !isKids() || !!profiles.current().allowLocal;

export async function loadShows() { return groupShows(await local.list()); }

// Next-up episode cards for the home page.
export async function nextUpCards(limit = 12) {
  if (!canSeeLocal()) return [];
  const shows = await loadShows();
  const out = [];
  for (const s of shows) {
    const nu = nextUpEpisode(s.episodes, epState);
    if (!nu || (nu.index === 0 && !nu.resume && !s.episodes.some((e) => epState(e).watched))) continue; // not started yet
    const e = nu.ep;
    out.push({ at: Math.max(...s.episodes.map((x) => epState(x).at || 0)), card: { ...local.toCard(e.rec), title: s.show, sub: epTitle(e) }, href: watchHref("local", e.rec.id), progress: epState(e).progress });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, limit);
}

export function showsPage() {
  const body = h("div", h("div.center", h("span.spinner")));
  const root = h("div.page.shows", pageHead("TV shows", h("a.btn.ghost", { href: "#/library" }, vi("folder"), "My videos")), body);
  if (!canSeeLocal()) { body.replaceChildren(emptyBox("kids", "Not in this profile", "Your own videos aren't enabled for this Kids profile.")); return root; }
  loadShows().then((shows) => {
    if (!shows.length) {
      body.replaceChildren(emptyBox("tv", "No TV shows found yet", "Name episode files like “Show Name S01E02.mp4” or “Show/Season 1/02 - Title.mkv”, then add them (or their folder) to My videos. Shows, seasons and Next up appear here automatically.",
        h("a.btn.primary", { href: "#/library" }, vi("folder"), "Open My videos")));
      return;
    }
    body.replaceChildren(h("div.grid.vgrid", shows.map((s) => {
      const nu = nextUpEpisode(s.episodes, epState);
      const first = s.episodes[0].rec;
      const card = { ...local.toCard(first), title: s.show, sub: `${s.seasons.length} season${s.seasons.length === 1 ? "" : "s"} · ${s.count} episode${s.count === 1 ? "" : "s"}` + (nu ? ` · Next: ${epLabel(nu.ep)}` : " · All watched"), runtime: 0 };
      return tile(card, { href: `#/show/${encodeURIComponent(s.key)}`, badge: nu && nu.resume ? "Resume" : null });
    })));
  }).catch((e) => body.replaceChildren(emptyBox("warning", "Couldn't read your library", e.message || String(e))));
  return root;
}

export function showPage({ key }, query) {
  const body = h("div", h("div.center", h("span.spinner")));
  const root = h("div.page.show-page", body);
  if (!canSeeLocal()) { body.replaceChildren(emptyBox("kids", "Not in this profile", "Your own videos aren't enabled for this Kids profile.")); return root; }
  loadShows().then((shows) => {
    const s = shows.find((x) => x.key === key);
    if (!s) { body.replaceChildren(emptyBox("tv", "Show not found", "Its files may have been removed from My videos.", h("a.btn.primary", { href: "#/shows" }, "All shows"))); return; }
    let season = query.s != null && s.seasons.some((x) => x.season === +query.s) ? +query.s : null;
    const nu = nextUpEpisode(s.episodes, epState);
    if (season == null) season = nu ? nu.ep.season : s.seasons[0].season;
    const poster = local.thumbURL(s.episodes[0].rec);
    const nfo = s.episodes.map((e) => e.rec.nfo).find((n) => n && n.plot);
    const draw = () => {
      const se = s.seasons.find((x) => x.season === season) || s.seasons[0];
      body.replaceChildren(
        h("div.show-head", poster ? h("img.show-art", { src: poster, alt: "" }) : null,
          h("div.stack",
            h("h1", s.show),
            h("p.muted", `${s.seasons.length} season${s.seasons.length === 1 ? "" : "s"} · ${s.count} episodes`),
            nfo ? h("p.small.clamp3", nfo.plot) : null,
            h("div.row.wrap",
              nu ? h("a.btn.primary", { href: watchHref("local", nu.ep.rec.id) }, vi("play"), (nu.resume ? "Resume " : nu.index === 0 && !s.episodes.some((e) => epState(e).watched) ? "Play " : "Next up: ") + epLabel(nu.ep)) : h("span.badge", vi("check"), "All caught up"),
              h("button.btn.ghost", { type: "button", onclick: () => exportShow(s) }, vi("download"), "Playlist (XSPF)")))),
        s.seasons.length > 1 ? h("div.chips", { role: "tablist", "aria-label": "Seasons" }, s.seasons.map((x) => h("button.chip" + (x.season === se.season ? ".on" : ""), { type: "button", role: "tab", "aria-selected": String(x.season === se.season), onclick: () => { season = x.season; history.replaceState(null, "", `#/show/${encodeURIComponent(key)}?s=${x.season}`); draw(); } }, x.season === 0 ? "Specials" : "Season " + x.season))) : null,
        h("div.list.episodes", se.episodes.map((e) => {
          const st = epState(e);
          return h("a.item.ep", { href: watchHref("local", e.rec.id) },
            h("div.thumb.wide", local.thumbURL(e.rec) ? h("img", { src: local.thumbURL(e.rec), alt: "", loading: "lazy" }) : vi("tv"), st.progress > 0.01 ? h("span.prog", { style: { width: st.progress * 100 + "%" } }) : null),
            h("div.meta", h("div.title", epTitle(e)), h("div.sub", [e.rec.duration ? fmt.time(e.rec.duration) : "", st.watched ? "Watched" : st.progress > 0.01 ? Math.round(st.progress * 100) + "%" : "", nu && nu.ep === e ? "Next up" : ""].filter(Boolean).join(" · "))));
        })));
    };
    draw();
  }).catch((e) => body.replaceChildren(emptyBox("warning", "Couldn't read your library", e.message || String(e))));
  return root;
}

function exportShow(s) {
  const items = s.episodes.map((e) => ({ location: e.rec.path || e.rec.name, title: s.show + " " + epTitle(e), duration: e.rec.duration || 0 }));
  downloadBlob(new Blob([toXSPF(s.show, items)], { type: "application/xspf+xml" }), s.show.replace(/[\\/:*?"<>|]+/g, " ").trim() + ".xspf");
  toast("Saved a playlist (XSPF) you can open in other video players");
}

// Import an M3U / XSPF playlist of your own files as a collection.
export async function importPlaylistFile() {
  const f = (await pickFiles({ accept: ".m3u,.m3u8,.xspf,audio/x-mpegurl,application/xspf+xml", multiple: false }))[0];
  if (!f) return;
  try {
    const entries = parsePlaylistFile(f.name, await f.text());
    if (!entries.length) { toast("No entries found in that playlist."); return; }
    const { matched, missing } = matchPlaylist(entries, await local.list());
    if (!matched.length) { toast(`None of its ${entries.length} files are in My videos yet. Add them (or their folder) first.`); return; }
    const p = S.playlists.create(f.name.replace(/\.(m3u8?|xspf)$/i, ""), matched.map(({ entry, rec }) => ({ source: "local", id: rec.id, ep: "", title: entry.title || rec.title, poster: "", sub: rec.folder || "" })));
    toast(`Collection created: ${matched.length} video${matched.length === 1 ? "" : "s"}` + (missing.length ? `, ${missing.length} not in My videos` : ""), { action: "Open", onAction: () => { location.hash = "/collection/" + p.id; } });
  } catch (e) { toast("Couldn't read that playlist: " + (e.message || e)); }
}
