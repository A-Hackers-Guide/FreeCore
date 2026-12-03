// Home, search, Internet Archive album/collection pages, playlists and Liked songs.
import { h, icon, iconBtn, clear, debounce, menu, promptDialog, confirmDialog, toast, shareOrCopy, fmt } from "../core/core.js";
import * as P from "./player.js";
import { store, history as hist, favStations, liked, onWhile, stationTrack, norm, plural, isStream } from "./store.js";
import { libraryTracks, albumsOf, albumKey, playlists, exportPlaylist, importPlaylistFile } from "./library.js";
import { trendingStations, searchStations, archiveSearch, archiveText, archiveItem, archiveDetails, SHELVES, ARCHIVE_SORTS, GENRES } from "./sources.js";
import { trackList, tile, stationTile, stationList, emptyState, skeletonRows, skeletonTiles, loadInto, section, btn, artBox, addToPlaylist, playlistArt, totalTime, sortable, refocus, errorState, friendly, go } from "./ui.js";
import { importButtons } from "./libview.js";

const offlineNote = (what) => h("div.card.offline-card", h("span", { html: icon("wifiOff"), style: "display:contents" }), h("div", h("strong", "You're offline. "), `${what} will appear when you're back online. Your library still plays.`));
const hrefFor = (t) => t.kind === "archive" && t.ident ? "#/album/" + encodeURIComponent(t.ident) : t.kind === "local" ? "#/local-album/" + albumKey(t) : t.kind === "radio" ? "#/radio/station/" + encodeURIComponent(t.uuid) : "#/now";

/* ------------------------------------------------------------------- home */
export function homePage() {
  const hr = new Date().getHours();
  const greet = hr < 5 ? "Good night" : hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
  const cont = h("div");
  const recent = h("div");
  const favs = h("div");
  const mine = h("div");
  const trending = h("div");
  const shelves = h("div");
  const page = h("div.page.home",
    h("div.page-head", h("h1", greet), h("a.btn.ghost.search-pill", { href: "#/search" }, h("span", { html: icon("search"), style: "display:contents" }), "Search music & radio")),
    cont, recent, favs, mine,
    section("Browse radio by genre", "#/radio", h("div.chips.wrap", GENRES.slice(0, 14).map((g) => h("a.chip", { href: "#/radio/tag/" + encodeURIComponent(g) }, g)))),
    trending, shelves);

  const drawContinue = () => {
    const t = P.player.current;
    if (!t) return clear(cont);
    const { time, duration } = P.times();
    const pct = isFinite(duration) && duration > 0 ? Math.min(100, (time / duration) * 100) : 0;
    clear(cont).append(section("Continue listening", null,
      h("div.continue.card", artBox(t, "thumb.lg"),
        h("div.meta.grow", h("div.title.ellipsis", t.title), h("div.sub.muted.ellipsis", t.artist || ""),
          !isStream(t) && pct ? h("div.mini-progress", h("i", { style: { width: pct + "%" } })) : null,
          h("div.small.muted", isStream(t) ? "Live radio" : `${fmt.time(time)} of ${fmt.time(duration)}` + (P.player.queue.length > 1 ? ` · ${plural(P.player.queue.length - P.player.index - 1, "more song")} in the queue` : ""))),
        h("button.icon-btn.fill.lg", { type: "button", "aria-label": P.player.playing ? "Pause" : "Play", onclick: () => P.toggle(), html: icon(P.player.playing ? "pause" : "play") }),
        h("a.btn.ghost.sm.hide-sm", { href: "#/now" }, "Open player"))));
  };
  drawContinue();
  onWhile(page, "track", drawContinue);
  onWhile(page, "state", drawContinue);

  const drawRecent = () => {
    const list = hist.tracks().slice(0, 20);
    clear(recent);
    if (list.length) recent.append(section("Recently played", null, h("div.shelf", list.map((t, i) => tile({ href: hrefFor(t), title: t.title, sub: t.artist, art: t.art, artId: t.artId, onPlay: () => P.setQueue(list, i, { shuffle: false }) })))));
    const st = hist.stations().slice(0, 12);
    if (st.length) recent.append(section("Recent stations", "#/radio?tab=recent", h("div.shelf", st.map((s) => stationTile(s, st)))));
  };
  drawRecent();
  onWhile(page, "history", debounce(drawRecent, 500));

  const drawFavs = () => {
    const list = favStations.all();
    clear(favs);
    if (list.length) favs.append(section("Your stations", "#/radio?tab=favourites", h("div.shelf", list.slice(0, 20).map((s) => stationTile(s, list)))));
  };
  drawFavs();
  onWhile(page, "favs", drawFavs);

  libraryTracks().then((tracks) => {
    if (!tracks.length) {
      mine.append(section("Your music", null, h("div.card.cta", h("div.grow", h("h3", "Bring your own music"), h("p.muted", "Add songs or folders from this device. They play offline, with tags, cover art and lyrics.")), importButtons(true))));
      return;
    }
    const albums = albumsOf(tracks).sort((a, b) => b.added - a.added).slice(0, 16);
    mine.append(section("From your library", "#/library/albums", h("div.shelf", albums.map((a) => tile({ href: "#/local-album/" + a.key, title: a.title, sub: a.artist, artId: a.artId, onPlay: () => P.setQueue(a.tracks, 0, { shuffle: false }) })))));
  });

  if (navigator.onLine === false) { trending.append(offlineNote("Trending stations and free music")); return page; }
  const trendBox = h("div");
  trending.append(section("Trending stations", "#/radio", trendBox));
  loadInto(trendBox, skeletonTiles(8, true), async () => {
    const list = await trendingStations(18);
    return list.length ? h("div.shelf", list.map((s) => stationTile(s, list))) : emptyState("radio", "No stations right now", "");
  }, "trending stations");
  for (const s of SHELVES) {
    const box = h("div");
    shelves.append(section(s.title, "#/archive/" + s.id, h("p.muted.small.shelf-sub", s.sub), box));
    loadInto(box, skeletonTiles(8, true), async () => {
      const r = await archiveSearch(s.q, { rows: 18 });
      return h("div.shelf", r.items.map((it) => tile({ href: "#/album/" + encodeURIComponent(it.id), title: it.title, sub: it.creator || it.year, art: it.art, onPlay: () => playArchive(it.id) })));
    }, s.title.toLowerCase());
  }
  return page;
}

async function playArchive(id, shuffle = false) {
  try {
    const a = await archiveItem(id);
    if (!a.tracks.length) return toast("This item has no playable audio.");
    P.setQueue(a.tracks, 0, { shuffle });
  } catch (e) { toast("Couldn't load that album: " + friendly(e)); }
}

/* ----------------------------------------------------------------- search */
const SCOPES = [["all", "All"], ["library", "Your library"], ["radio", "Stations"], ["archive", "Free music"]];
export function searchPage(query) {
  let q = query.q || "";
  let scope = SCOPES.some(([k]) => k === query.in) ? query.in : "all";
  const input = h("input#search-input.input", { type: "search", value: q, placeholder: "Songs, artists, albums, stations…", "aria-label": "Search", autocomplete: "off", enterkeyhint: "search" });
  const chips = h("div.chips.tabs", { role: "tablist" });
  const results = h("div.results", { "aria-live": "polite" });
  const page = h("div.page.search-page", h("h1.sr-only", "Search"), h("form.search.big", { role: "search", html: icon("search"), onsubmit: (e) => { e.preventDefault(); remember(input.value); input.blur(); } }, input), chips, results);
  const drawChips = () => clear(chips).append(...SCOPES.map(([k, l]) => h("button.chip" + (k === scope ? ".on" : ""), { type: "button", role: "tab", "aria-selected": String(k === scope), onclick: () => { scope = k; drawChips(); sync(); run(); } }, l)));
  const sync = () => history.replaceState(null, "", "#/search" + (q ? "?q=" + encodeURIComponent(q) + (scope !== "all" ? "&in=" + scope : "") : ""));
  let token = 0;
  const run = async () => {
    const my = ++token;
    if (!q.trim()) { clear(results).append(idle()); return; }
    const needle = norm(q);
    clear(results);
    const all = scope === "all";
    if (scope === "all" || scope === "library") {
      const box = h("div");
      results.append(box);
      const tracks = (await libraryTracks()).filter((t) => [t.title, t.artist, t.album, t.genre].some((f) => norm(f).includes(needle)));
      if (my !== token) return;
      if (tracks.length) box.append(section("In your library", all && tracks.length > 6 ? h("button.btn.ghost.sm", { type: "button", onclick: () => { scope = "library"; drawChips(); sync(); run(); } }, `All ${tracks.length}`) : null, trackList(all ? tracks.slice(0, 6) : tracks)));
      else if (scope === "library") box.append(emptyState("library", "Nothing in your library matches", `No songs, artists or albums match "${q}".`));
    }
    if (navigator.onLine === false && scope !== "library") { results.append(offlineNote("Stations and free music")); return; }
    if (scope === "all" || scope === "radio") {
      const box = h("div");
      results.append(section("Stations", all ? h("button.btn.ghost.sm", { type: "button", onclick: () => { scope = "radio"; drawChips(); sync(); run(); } }, "More stations") : null, box));
      loadInto(box, skeletonRows(4), async () => {
        const { items } = await searchStations({ name: q }, { limit: all ? 6 : 60 });
        if (my !== token) return null;
        return items.length ? stationList(all ? items.slice(0, 5) : items) : emptyState("radio", "No stations found", `No station names match "${q}".`);
      }, "stations");
    }
    if (scope === "all" || scope === "archive") {
      const box = h("div");
      results.append(section("Free music from the Internet Archive", null, box));
      archiveGrid(box, archiveText(q), { rows: all ? 12 : 36, more: !all, emptyText: `Nothing on the Internet Archive matches "${q}".` });
    }
  };
  const idle = () => {
    const recentQ = store.get("searches", []);
    return h("div",
      recentQ.length ? section("Recent searches", h("button.btn.ghost.sm", { type: "button", onclick: () => { store.set("searches", []); run(); } }, "Clear"),
        h("div.chips.wrap", recentQ.map((s) => h("button.chip", { type: "button", onclick: () => { input.value = q = s; sync(); run(); } }, s)))) : null,
      section("Radio genres", "#/radio", h("div.chips.wrap", GENRES.map((g) => h("a.chip", { href: "#/radio/tag/" + encodeURIComponent(g) }, g)))),
      section("Free music collections", null, h("div.grid.collections", SHELVES.map((s) => h("a.card.collection", { href: "#/archive/" + s.id }, h("h3", s.title), h("p.muted.small", s.sub))))));
  };
  const remember = (s) => { s = s.trim(); if (s.length > 1) store.update("searches", [], (l) => [s, ...l.filter((x) => x.toLowerCase() !== s.toLowerCase())].slice(0, 12)); };
  input.addEventListener("input", debounce(() => { q = input.value; sync(); run(); }, 320));
  input.addEventListener("blur", () => remember(input.value));
  drawChips();
  run();
  requestAnimationFrame(() => { if (!q) input.focus(); });
  return page;
}

// An archive result grid with "Load more".
function archiveGrid(box, q, { rows = 24, sort = "downloads desc", more = true, emptyText = "Nothing found." } = {}) {
  let page = 1, items = [];
  const grid = h("div.grid");
  const moreBtn = h("button.btn.ghost.block", { type: "button", hidden: true }, "Load more");
  const load = async () => {
    moreBtn.disabled = true; moreBtn.textContent = "Loading…";
    try {
      const r = await archiveSearch(q, { rows, page, sort });
      items = items.concat(r.items);
      if (!items.length) { clear(box).append(emptyState("album", "No free music found", emptyText)); return; }
      if (page === 1) clear(box).append(grid, moreBtn);
      grid.append(...r.items.map((it) => tile({ href: "#/album/" + encodeURIComponent(it.id), title: it.title, sub: [it.creator, it.year].filter(Boolean).join(" · "), art: it.art, onPlay: () => playArchive(it.id) })));
      page++;
      moreBtn.hidden = !more || items.length >= r.total;
    } catch (e) {
      if (page === 1) clear(box).append(errorState(e, () => { clear(box).append(skeletonTiles(8)); load(); }, "free music"));
      else toast("Couldn't load more: " + friendly(e));
    }
    moreBtn.disabled = false; moreBtn.textContent = "Load more";
  };
  moreBtn.addEventListener("click", load);
  clear(box).append(skeletonTiles(Math.min(rows, 12)));
  load();
}

/* -------------------------------------------------------- archive pages */
export function archiveCollectionPage({ shelf }, query) {
  const s = SHELVES.find((x) => x.id === shelf);
  if (!s) return h("div.page", emptyState("album", "Collection not found", "", h("a.btn", { href: "#/" }, "Home")));
  const sort = ARCHIVE_SORTS.some(([k]) => k === query.sort) ? query.sort : ARCHIVE_SORTS[0][0];
  const box = h("div");
  const page = h("div.page",
    h("a.back-link", { href: "#/" }, h("span", { html: icon("back"), style: "display:contents" }), "Home"),
    h("div.page-head", h("h1", s.title)), h("p.muted", s.sub),
    h("div.chips.tabs", ARCHIVE_SORTS.map(([k, l]) => h("a.chip" + (k === sort ? ".on" : ""), { href: `#/archive/${s.id}?sort=${encodeURIComponent(k)}` }, l))),
    box);
  if (navigator.onLine === false) box.append(errorState(null, () => go(location.hash.slice(1) + (location.hash.includes("?") ? "&" : "?") + "r=" + Date.now())));
  else archiveGrid(box, s.q, { rows: 36, sort });
  return page;
}

export function archiveAlbumPage({ id }) {
  const page = h("div.page");
  loadInto(page, h("div", h("div.hero", h("div.hero-art.skeleton"), h("div.hero-meta", h("div.skeleton.line", { style: { width: "40%", height: "28px" } }), h("div.skeleton.line", { style: { width: "25%" } }))), skeletonRows(8)), async () => {
    const a = await archiveItem(id);
    const tracks = a.tracks;
    const desc = a.description;
    return h("div",
      h("a.back-link", { href: "#/", onclick: (e) => { if (history.length > 1) { e.preventDefault(); history.back(); } } }, h("span", { html: icon("back"), style: "display:contents" }), "Back"),
      h("div.hero",
        artBox({ title: a.title, art: a.art }, "hero-art"),
        h("div.hero-meta",
          h("p.eyebrow", a.collection.includes("etree") ? "Live concert" : "Album · Internet Archive"),
          h("h1", a.title),
          h("p", a.creator ? h("a", { href: "#/artist/" + encodeURIComponent(a.creator.split(",")[0].trim()) }, a.creator) : null,
            h("span.muted", [a.year, tracks.length ? plural(tracks.length, "song") : "", totalTime(tracks)].filter(Boolean).map((x, i) => (i || a.creator ? " · " : "") + x).join(""))),
          tracks.length ? h("div.row.wrap.actions",
            btn("play", "Play", () => P.setQueue(tracks, 0, { shuffle: false }), "primary"),
            btn("shuffle", "Shuffle", () => P.setQueue(tracks, 0, { shuffle: true })),
            btn("queue", "Add to queue", () => P.addToQueue(tracks), "ghost"),
            btn("playlistAdd", "Save to playlist", () => addToPlaylist(tracks), "ghost"),
            iconBtn("more", "More", (e) => menu(e, [
              { label: "Like all songs", icon: "heart", onclick: () => { const have = new Set(liked.all().map((t) => t.id)); const add = tracks.filter((t) => !have.has(t.id)); liked.set([...add.map((t) => ({ ...t, likedAt: Date.now() })), ...liked.all()]); toast(add.length ? `Added ${plural(add.length, "song")} to Liked songs.` : "All of these are already liked."); } },
              { label: "Share", icon: "share", onclick: () => shareOrCopy({ title: a.title, text: `${a.title}${a.creator ? " by " + a.creator : ""}`, url: archiveDetails(a.id) }) },
              { label: "Open on archive.org", icon: "link", onclick: () => window.open(archiveDetails(a.id), "_blank", "noopener") },
            ]))) : null)),
      desc ? h("details.desc", h("summary", "About this recording"), h("p.pre", desc), a.license ? h("p.small", h("a", { href: a.license, target: "_blank", rel: "noopener noreferrer" }, "License")) : null) : null,
      tracks.length ? trackList(tracks, { numbers: true, art: false, numberOf: (t, i) => i + 1 })
        : emptyState("album", "No playable audio", "This item doesn't include audio your browser can play.", h("a.btn", { href: archiveDetails(a.id), target: "_blank", rel: "noopener" }, "Open on archive.org")),
      h("p.muted.small.foot", "Hosted by the Internet Archive. Please consider supporting them at archive.org/donate."));
  }, "this album");
  return page;
}

/* -------------------------------------------------------------- playlists */
export function playlistsPage() {
  const page = h("div.page");
  const grid = h("div");
  const render = async () => {
    const list = await playlists.all();
    const likedList = liked.all();
    clear(grid).append(h("div.grid",
      h("div.tile.liked-tile", h("a.art.liked-art", { href: "#/liked", "aria-label": "Liked songs" }, h("span", { html: icon("heart"), style: "display:contents" })), h("a.title", { href: "#/liked" }, "Liked songs"), h("div.sub", plural(likedList.length, "song"))),
      list.map((p) => {
        const t = h("div.tile", h("a.art.pl-art", { href: "#/playlist/" + p.id, "aria-label": p.name }, playlistArt(p, "fill")), h("a.title", { href: "#/playlist/" + p.id }, p.name), h("div.sub", plural(p.tracks.length, "song")));
        if (p.tracks.length) t.querySelector(".art").append(h("button.icon-btn.fill.over", { type: "button", "aria-label": "Play " + p.name, html: icon("play"), onclick: (e) => { e.preventDefault(); P.setQueue(p.tracks, 0, { shuffle: false }); } }));
        return t;
      })),
    list.length ? null : h("p.muted.center-text", "Playlists can mix your own songs, free music and radio stations."));
  };
  page.append(h("div.page-head", h("h1", "Playlists"),
    btn("add", "New playlist", async () => { const name = await promptDialog("New playlist", { label: "Name", placeholder: "My playlist", okLabel: "Create" }); if (name != null) { const p = await playlists.create(name || "New playlist"); go("#/playlist/" + p.id); } }, "primary sm"),
    btn("upload", "Import", async () => { const p = await importPlaylistFile(); if (p) go("#/playlist/" + p.id); }, "ghost sm")), grid);
  grid.append(skeletonTiles(6));
  render();
  onWhile(page, "playlists", render);
  onWhile(page, "liked", render);
  return page;
}

function tracksHeader({ title, eyebrow, art, tracks, extraActions = [] }) {
  return h("div.hero",
    art,
    h("div.hero-meta",
      h("p.eyebrow", eyebrow),
      h("h1", title),
      h("p.muted", [plural(tracks.length, "song"), totalTime(tracks)].filter(Boolean).join(" · ")),
      h("div.row.wrap.actions",
        btn("play", "Play", () => tracks.length && P.setQueue(tracks, 0, { shuffle: false }), "primary"),
        btn("shuffle", "Shuffle", () => tracks.length && P.setQueue(tracks, 0, { shuffle: true })),
        ...extraActions)));
}

export function playlistPage({ id }) {
  const page = h("div.page");
  const render = async () => {
    const prevFocus = page._inner && page._inner.dataset.refocus;
    const p = await playlists.get(id);
    if (!p) { clear(page).append(emptyState("playlist", "Playlist not found", "It may have been deleted.", h("a.btn", { href: "#/playlists" }, "All playlists"))); return; }
    const more = iconBtn("more", "Playlist options", (e) => menu(e, [
      { label: "Add to queue", icon: "queue", onclick: () => p.tracks.length && P.addToQueue(p.tracks) },
      { label: "Rename", icon: "edit", onclick: async () => { const n = await promptDialog("Rename playlist", { label: "Name", value: p.name }); if (n != null && n.trim()) playlists.rename(p.id, n); } },
      "-",
      { label: "Export as M3U", icon: "download", onclick: () => exportPlaylist(p.name, p.tracks, "m3u") },
      { label: "Export as JSON", icon: "download", onclick: () => exportPlaylist(p.name, p.tracks, "json") },
      "-",
      { label: "Delete playlist", icon: "delete", danger: true, onclick: async () => { if (await confirmDialog(`Delete "${p.name}"?`, "The songs themselves aren't deleted.", "Delete", true)) { await playlists.remove(p.id); go("#/playlists"); } } },
    ]));
    const listBox = h("div");
    if (p.tracks.length) {
      const list = trackList(p.tracks, {
        drag: true,
        ctxFor: (t, i) => ({ extra: [{ label: "Remove from this playlist", icon: "remove", onclick: () => playlists.removeAt(p.id, i) },
          i > 0 ? { label: "Move up", icon: "sort", onclick: () => playlists.move(p.id, i, i - 1) } : null,
          i < p.tracks.length - 1 ? { label: "Move down", icon: "sort", onclick: () => playlists.move(p.id, i, i + 1) } : null].filter(Boolean), noRemove: true }),
      });
      const inner = list.querySelector(".list");
      sortable(inner, (from, to) => playlists.move(p.id, from, to));
      listBox.append(list);
      page._inner = inner;
    } else listBox.append(emptyState("playlist", "This playlist is empty", "Use “Add to playlist” from any song, album or station.", h("a.btn", { href: "#/search" }, "Find music")));
    clear(page).append(
      h("a.back-link", { href: "#/playlists" }, h("span", { html: icon("back"), style: "display:contents" }), "Playlists"),
      tracksHeader({ title: p.name, eyebrow: "Playlist", art: playlistArt(p, "hero-art"), tracks: p.tracks, extraActions: [more] }),
      listBox);
    if (prevFocus != null && page._inner) { page._inner.dataset.refocus = prevFocus; refocus(page._inner); }
  };
  page.append(skeletonRows(8));
  render();
  onWhile(page, "playlists", (pid) => { if (!pid || pid === id) render(); });
  return page;
}

export function likedPage() {
  const page = h("div.page");
  const render = () => {
    const tracks = liked.all();
    clear(page).append(
      tracksHeader({ title: "Liked songs", eyebrow: "Playlist", art: h("div.hero-art.liked-art", { html: icon("heart") }), tracks, extraActions: [
        iconBtn("more", "Liked songs options", (e) => menu(e, [
          { label: "Add to queue", icon: "queue", onclick: () => tracks.length && P.addToQueue(tracks) },
          { label: "Save as a playlist…", icon: "playlistAdd", onclick: () => tracks.length && addToPlaylist(tracks) },
          { label: "Export as M3U", icon: "download", onclick: () => exportPlaylist("Liked songs", tracks, "m3u") },
          { label: "Export as JSON", icon: "download", onclick: () => exportPlaylist("Liked songs", tracks, "json") },
        ]))] }),
      tracks.length ? trackList(tracks) : emptyState("heart", "Songs you like will appear here", "Tap the heart on any song, or press L while it plays."));
  };
  render();
  onWhile(page, "liked", debounce(render, 50));
  return page;
}
