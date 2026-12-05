// Home, search, Internet Archive album/collection pages, playlists and Liked songs.
import { h, icon, iconBtn, clear, debounce, menu, promptDialog, confirmDialog, toast, shareOrCopy, sendToMessenger, fmt, dialog } from "../core/core.js";
import * as P from "./player.js";
import { store, history as hist, favStations, liked, onWhile, stationTrack, norm, plural, isStream, hrefFor as hrefOf, positions } from "./store.js";
import { libraryTracks, albumsOf, albumKey, playlists, exportPlaylist, importPlaylistFile } from "./library.js";
import { searchTracks } from "./libindex.js";
import { trendingStations, searchStations, audiusSearch, archiveSearch, archiveText, archiveItem, archiveDetails, SHELVES, ARCHIVE_SORTS, GENRES } from "./sources.js";
import { trackList, tile, stationTile, stationList, emptyState, skeletonRows, skeletonTiles, loadInto, section, btn, artBox, addToPlaylist, playlistArt, totalTime, sortable, refocus, errorState, friendly, go, sendCard, sendLabel, sendPlaylist } from "./ui.js";
import { albumCard } from "./msgcard.js";
import { registerCommand, isPicking } from "../core/core.js";
import { download, canDownload } from "./offline.js";
import { startRadio } from "./radiofrom.js";
// Loaded on first use, not with the home screen.
const canVoice = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);
const listen = (...a) => import("./car.js").then((m) => m.listen(...a));
// The "Concerts on this day" shelf fills in once its module has loaded.
const onThisDayShelf = () => { const slot = h("div"); import("./concerts.js").then((m) => slot.replaceWith(m.onThisDayShelf())).catch(() => slot.remove()); return slot; };
// Playlist tools and smart playlists load with the screens that use them
// (app.js awaits prepLists / prepSmart before drawing those screens).
let LT = null, SM = null;
export const prepLists = async () => { LT = LT || (await import("./libtools.js")); };
export const prepSmart = async () => { SM = SM || (await import("./smart.js")); };
const filterSortBar = (...a) => LT.filterSortBar(...a);
const importButtons = (compact) => { const slot = h("div"); import("./libview.js").then((m) => slot.replaceWith(m.importButtons(compact))).catch(() => {}); return slot; };

const offlineNote = (what) => h("div.card.offline-card", h("span", { html: icon("wifiOff"), style: "display:contents" }), h("div", h("strong", "You're offline. "), `${what} will appear when you're back online. Your library still plays.`));
const hrefFor = (t) => t.kind === "local" ? "#/local-album/" + albumKey(t) : hrefOf(t) || "#/now";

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
    section("More to listen to", null, h("div.grid.collections.discover",
      h("a.card.collection", { href: "#/podcasts" }, h("span.disc-ic", { html: icon("podcast") }), h("h3", "Podcasts"), h("p.muted.small", "Top shows, subscriptions, new episodes, offline listening.")),
      h("a.card.collection", { href: "#/books" }, h("span.disc-ic", { html: icon("bookmark") }), h("h3", "Audiobooks"), h("p.muted.small", "20,000+ free LibriVox classics with chapters and bookmarks.")),
      h("a.card.collection", { href: "#/stats" }, h("span.disc-ic", { html: icon("equalizer") }), h("h3", "Your year in review"), h("p.muted.small", "Top artists, songs, stations and hours, worked out on this device.")),
      h("a.card.collection", { href: "#/concerts" }, h("span.disc-ic", { html: icon("record") }), h("h3", "Live concerts"), h("p.muted.small", "Thousands of soundboard and audience recordings of trading-friendly bands.")),
      h("a.card.collection", { href: "#/classical" }, h("span.disc-ic", { html: icon("album") }), h("h3", "Classical"), h("p.muted.small", "Public-domain recordings by period and composer, with biographies.")),
      h("a.card.collection", { href: "#/sounds" }, h("span.disc-ic", { html: icon("sleep") }), h("h3", "Sleep & focus"), h("p.muted.small", "Rain, ocean, noise and binaural beats made on your device, plus a focus timer.")),
      h("a.card.collection", { href: "#/studymix" }, h("span.disc-ic", { html: icon("book") }), h("h3", "Study Mix"), h("p.muted.small", "A natural voice reads your textbooks over rain or your own songs. Calm, passive studying.")),
      h("a.card.collection", { href: "#/dj" }, h("span.disc-ic", { html: icon("equalizer") }), h("h3", "Party mode"), h("p.muted.small", "Two decks, a crossfader and auto-mix for parties and the big screen.")),
      h("a.card.collection", { href: "#/tools" }, h("span.disc-ic", { html: icon("mic") }), h("h3", "Musician tools"), h("p.muted.small", "Tuner, metronome and the tempo of any song.")),
      h("a.card.collection", { href: "#/car" }, h("span.disc-ic", { html: icon("car") }), h("h3", "Car mode"), h("p.muted.small", "Giant buttons, big text and voice search for the road.")))),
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
  trending.append(section("Trending stations", "#/radio", trendBox), onThisDayShelf());
  loadInto(trendBox, skeletonTiles(8, true), async () => {
    const list = await trendingStations(18);
    return list.length ? h("div.shelf", list.map((s) => stationTile(s, list))) : emptyState("radio", "No stations right now", "The station directory didn't send any. Browse by genre or country instead.", h("a.btn", { href: "#/radio" }, "Browse radio"));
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
const SCOPES = [["all", "All"], ["library", "Your library"], ["radio", "Stations"], ["archive", "Free music"], ["audius", "Audius"], ["podcasts", "Podcasts"], ["books", "Audiobooks"]];
export function searchPage(query) {
  let q = query.q || "";
  let scope = SCOPES.some(([k]) => k === query.in) ? query.in : "all";
  const input = h("input#search-input.input", { type: "search", value: q, placeholder: "Songs, artists, albums, stations…", "aria-label": "Search", autocomplete: "off", enterkeyhint: "search" });
  const chips = h("div.chips.tabs", { role: "tablist" });
  const results = h("div.results");
  // Screen readers hear a short summary, not the whole results area.
  const status = h("p.sr-only", { role: "status", "aria-live": "polite" });
  // Voice search (Web Speech API, where the browser offers it).
  const micB = canVoice() ? h("button.icon-btn.mic-btn", { type: "button", "aria-label": "Search by voice", title: "Search by voice", html: icon("mic"), onclick: async () => {
    micB.classList.add("on");
    const text = await listen({ onState: (s, t) => { if (s === "hearing") input.value = t; if (s === "error") toast(t); } });
    micB.classList.remove("on");
    if (text) { input.value = q = text; sync(); run(); remember(text); }
  } }) : null;
  const page = h("div.page.search-page", h("h1.sr-only", "Search"), h("form.search.big", { role: "search", html: icon("search"), onsubmit: (e) => { e.preventDefault(); remember(input.value); input.blur(); } }, input, micB), chips, status, results);
  const drawChips = () => clear(chips).append(...SCOPES.map(([k, l]) => h("button.chip" + (k === scope ? ".on" : ""), { type: "button", role: "tab", "aria-selected": String(k === scope), onclick: () => { scope = k; drawChips(); sync(); run(); } }, l)));
  const sync = () => history.replaceState(null, "", "#/search" + (q ? "?q=" + encodeURIComponent(q) + (scope !== "all" ? "&in=" + scope : "") : ""));
  let token = 0;
  const run = async () => {
    const my = ++token;
    if (!q.trim()) { status.textContent = ""; clear(results).append(idle()); return; }
    const needle = norm(q);
    clear(results);
    const all = scope === "all";
    if (scope === "all" || scope === "library") {
      const box = h("div");
      results.append(box);
      const tracks = searchTracks(await libraryTracks(), q);
      if (my !== token) return;
      status.textContent = tracks.length ? `${plural(tracks.length, "song")} in your library match "${q.trim()}".` : scope === "library" ? `Nothing in your library matches "${q.trim()}".` : "";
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
    if (scope === "all" || scope === "audius") {
      const box = h("div");
      results.append(section("Audius: independent artists", all ? h("button.btn.ghost.sm", { type: "button", onclick: () => { scope = "audius"; drawChips(); sync(); run(); } }, "More from Audius") : null, box));
      loadInto(box, skeletonRows(4), async () => {
        const items = await audiusSearch(q, { limit: all ? 8 : 40 }).catch(() => null);
        if (my !== token) return null;
        if (!items) return h("p.muted.small", "Audius isn't reachable right now. The other results are unaffected.");
        return items.length ? trackList(items) : emptyState("album", "Nothing on Audius", `No Audius tracks match "${q}".`);
      }, "Audius");
    }
    if (scope === "all" || scope === "podcasts") {
      const box = h("div");
      results.append(section("Podcasts", all ? h("button.btn.ghost.sm", { type: "button", onclick: () => { scope = "podcasts"; drawChips(); sync(); run(); } }, "More podcasts") : null, box));
      loadInto(box, skeletonTiles(6, all), async () => {
        const list = await (await import("./podcasts.js")).searchPodcasts(q);
        if (my !== token) return null;
        const tiles = (all ? list.slice(0, 12) : list).map((p) => tile({ href: "#/podcast/" + encodeURIComponent(p.id), title: p.title, sub: [p.author, p.via].filter(Boolean).join(" · "), art: p.art }));
        return list.length ? h(all ? "div.shelf" : "div.grid", tiles) : emptyState("podcast", "No podcasts found", `No podcasts match "${q}".`);
      }, "podcasts");
    }
    if (scope === "all" || scope === "books") {
      const box = h("div");
      results.append(section("Audiobooks", h("a.small", { href: "#/books?q=" + encodeURIComponent(q) }, "See all"), box));
      loadInto(box, skeletonTiles(6, all), async () => {
        const { bookQuery, cleanBookTitle } = await import("./books.js");
        const r = await archiveSearch(bookQuery(q), { rows: all ? 12 : 36 });
        if (my !== token) return null;
        const tiles = r.items.map((it) => tile({ href: "#/book/" + encodeURIComponent(it.id), title: cleanBookTitle(it.title), sub: it.creator, art: it.art }));
        return tiles.length ? h(all ? "div.shelf" : "div.grid", tiles) : emptyState("bookmark", "No audiobooks found", `No LibriVox audiobooks match "${q}".`);
      }, "audiobooks");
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
    if (a.collection.includes("etree")) return (await import("./concerts.js")).concertBody(a);
    const tracks = a.tracks;
    const desc = a.description;
    // FreeMessenger card for this album (a button, the menu, and the palette while this page is open).
    const card = albumCard(a);
    if (card) registerCommand({ id: "music:send-album", label: () => sendLabel("this album "), icon: "chat", keywords: ["messenger", "message", "chat", "share"], when: () => page.isConnected, run: () => sendCard(card) });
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
            card ? btn("chat", isPicking() ? "Send to chat" : "Send in FreeMessenger", () => sendCard(card), isPicking() ? "primary msg-send" : "ghost msg-send") : null,
            iconBtn("more", "More", (e) => menu(e, [
              { label: "Download album for offline", icon: "download", onclick: () => download(tracks) },
              { label: "Start radio from this album", icon: "radio", onclick: () => startRadio(tracks[0]) },
              { label: "Like all songs", icon: "heart", onclick: () => { const have = new Set(liked.all().map((t) => t.id)); const add = tracks.filter((t) => !have.has(t.id)); liked.set([...add.map((t) => ({ ...t, likedAt: Date.now() })), ...liked.all()]); toast(add.length ? `Added ${plural(add.length, "song")} to Liked songs.` : "All of these are already liked."); } },
              { label: "Share", icon: "share", onclick: () => shareOrCopy({ title: a.title, text: `${a.title}${a.creator ? " by " + a.creator : ""}`, url: location.origin + location.pathname + "#/album/" + encodeURIComponent(a.id) }) },
              { label: sendLabel(), icon: "chat", onclick: () => sendCard(albumCard(a)) },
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
    list.length ? null : h("p.muted.center-text", "Playlists can mix your own songs, free music and radio stations. Use “Add to playlist…” in any song's ⋯ menu, or import an M3U / PLS / XSPF file."),
    section("Smart playlists", h("button.btn.ghost.sm", { type: "button", onclick: async () => { const d = await (await import("./smart.js")).editSmart(); if (d) go("#/smart/" + d.id); } }, h("span", { html: icon("add"), style: "display:contents" }), "New smart playlist"),
      h("p.muted.small.shelf-sub", "These fill themselves from rules: most played, recently added, never played, a genre, a decade…"),
      h("div.grid", SM.smartLists().map((s) => h("div.tile", h("a.art.pl-art", { href: "#/smart/" + s.id, "aria-label": s.name }, SM.smartArt(s, "fill")), h("a.title", { href: "#/smart/" + s.id }, s.name), h("div.sub", s.builtin ? "Automatic" : "Smart playlist"))))));
  };
  page.append(h("div.page-head", h("h1", "Playlists"),
    btn("add", "New playlist", async () => { const name = await promptDialog("New playlist", { label: "Name", placeholder: "My playlist", okLabel: "Create" }); if (name != null) { const p = await playlists.create(name || "New playlist"); go("#/playlist/" + p.id); } }, "primary sm"),
    btn("upload", "Import", async () => { const p = await importPlaylistFile(); if (p) go("#/playlist/" + p.id); }, "ghost sm")), grid);
  grid.append(skeletonTiles(6));
  render();
  onWhile(page, "playlists", render);
  onWhile(page, "smart", render);
  onWhile(page, "liked", render);
  return page;
}

function tracksHeader({ title, eyebrow, art, tracks, extraActions = [], queueOpts = {} }) {
  return h("div.hero",
    art,
    h("div.hero-meta",
      h("p.eyebrow", eyebrow),
      h("h1", title),
      h("p.muted", [plural(tracks.length, "song"), totalTime(tracks)].filter(Boolean).join(" · ")),
      h("div.row.wrap.actions",
        btn("play", "Play", () => tracks.length && P.setQueue(tracks, 0, { ...queueOpts, shuffle: false }), "primary"),
        btn("shuffle", "Shuffle", () => tracks.length && P.setQueue(tracks, 0, { ...queueOpts, shuffle: true })),
        ...extraActions)));
}

export function playlistPage({ id }) {
  const page = h("div.page");
  // Filter / sort (the custom order with drag-to-reorder is "Custom order").
  const bar = filterSortBar("playlist", () => render());
  const render = async () => {
    const prevFocus = page._inner && page._inner.dataset.refocus;
    const typing = bar.el.contains(document.activeElement) ? document.activeElement : null;
    const p = await playlists.get(id);
    if (!p) { clear(page).append(emptyState("playlist", "Playlist not found", "It may have been deleted.", h("a.btn", { href: "#/playlists" }, "All playlists"))); return; }
    registerCommand({ id: "music:send-playlist", label: () => sendLabel("this playlist "), icon: "chat", keywords: ["messenger", "message", "chat", "share"], when: () => page.isConnected, run: () => sendPlaylist(p.name, p.tracks) });
    const more = iconBtn("more", "Playlist options", (e) => menu(e, [
      { label: "Add to queue", icon: "queue", onclick: () => p.tracks.length && P.addToQueue(p.tracks) },
      { label: "Rename", icon: "edit", onclick: async () => { const n = await promptDialog("Rename playlist", { label: "Name", value: p.name }); if (n != null && n.trim()) playlists.rename(p.id, n); } },
      "-",
      { label: "Export as M3U", icon: "download", onclick: () => exportPlaylist(p.name, p.tracks, "m3u") },
      { label: "Export as PLS", icon: "download", onclick: () => exportPlaylist(p.name, p.tracks, "pls") },
      { label: "Export as JSON", icon: "download", onclick: () => exportPlaylist(p.name, p.tracks, "json") },
      { label: "Export as XSPF", icon: "download", onclick: () => exportPlaylist(p.name, p.tracks, "xspf") },
      { label: "Share as a link", icon: "share", onclick: () => import("./share.js").then((m) => m.sharePlaylist(p.name, p.tracks)) },
      { label: "Playback settings…", icon: "tune", onclick: () => playlistSettings(p) },
      { label: p.coverId ? "Change cover…" : "Make a cover…", icon: "photo", onclick: () => import("./cards.js").then((m) => m.coverMaker(p)) },
      { label: sendLabel(), icon: "chat", onclick: () => sendPlaylist(p.name, p.tracks) },
      p.tracks.some(canDownload) ? { label: "Download for offline", icon: "download", onclick: () => download(p.tracks) } : null,
      "-",
      { label: "Delete playlist", icon: "delete", danger: true, onclick: async () => { if (await confirmDialog(`Delete "${p.name}"?`, "The songs themselves aren't deleted.", "Delete", true)) { await playlists.remove(p.id); go("#/playlists"); } } },
    ]));
    const listBox = h("div");
    const queueOpts = typeof p.fade === "number" ? { fade: p.fade } : {};
    const filtered = !!bar.q || bar.sort !== "default";
    if (p.tracks.length && filtered) {
      const shown = await bar.apply(p.tracks);
      listBox.append(shown.length ? trackList(shown, { queueOpts }) : emptyState("search", "No songs match", "Try a different filter."));
    } else if (p.tracks.length) {
      const list = trackList(p.tracks, {
        drag: true, queueOpts,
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
      tracksHeader({ title: p.name, eyebrow: "Playlist" + (typeof p.fade === "number" ? (p.fade ? ` · ${p.fade} s crossfade` : " · gapless") : ""), art: playlistArt(p, "hero-art"), tracks: p.tracks, extraActions: [more], queueOpts }),
      p.tracks.length > 5 ? bar.el : null,
      listBox);
    if (prevFocus != null && page._inner) { page._inner.dataset.refocus = prevFocus; refocus(page._inner); }
    if (typing && typing.isConnected) { typing.focus(); if (typing.setSelectionRange && typing.type === "search") { const n = typing.value.length; try { typing.setSelectionRange(n, n); } catch {} } }
  };
  page.append(skeletonRows(8));
  render();
  onWhile(page, "playlists", (pid) => { if (!pid || pid === id) render(); });
  return page;
}

// Per-playlist playback: its own crossfade (or gapless) whatever the global setting.
async function playlistSettings(p) {
  const sel = h("select.input", { "aria-label": "Crossfade" },
    [["", "Use the app setting"], ["0", "Gapless (no crossfade)"], ["2", "2 seconds"], ["4", "4 seconds"], ["6", "6 seconds"], ["8", "8 seconds"], ["12", "12 seconds"]]
      .map(([v, l]) => h("option", { value: v, selected: (typeof p.fade === "number" ? String(p.fade) : "") === v }, l)));
  const ok = await dialog({ title: p.name, body: h("div.stack", h("label.field", h("span", "Crossfade for this playlist"), sel),
    h("p.muted.small", "Live albums and DJ mixes sound best gapless; party playlists with a few seconds of crossfade.")), actions: [{ label: "Cancel", value: false }, { label: "Save", primary: true, value: true }] });
  if (!ok) return;
  const fresh = await playlists.get(p.id);
  if (!fresh) return;
  if (sel.value === "") delete fresh.fade; else fresh.fade = +sel.value;
  await playlists.save(fresh);
  toast("Saved. Applies the next time you play this playlist.");
}

export function likedPage() {
  const page = h("div.page");
  const listBox = h("div");
  const bar = filterSortBar("liked", () => drawList(), { sorts: [["default", "Recently liked"], ["title", "Title"], ["artist", "Artist"], ["album", "Album"], ["year", "Year"], ["duration", "Duration"], ["plays", "Most played"]] });
  const drawList = async () => {
    const shown = await bar.apply(liked.all());
    clear(listBox).append(liked.all().length ? (shown.length ? trackList(shown) : emptyState("search", "No songs match", "Try a different filter.")) : emptyState("heart", "Songs you like will appear here", "Tap the heart on any song, or press L while it plays."));
  };
  const render = () => {
    const tracks = liked.all();
    clear(page).append(
      tracksHeader({ title: "Liked songs", eyebrow: "Playlist", art: h("div.hero-art.liked-art", { html: icon("heart") }), tracks, extraActions: [
        iconBtn("more", "Liked songs options", (e) => menu(e, [
          { label: "Add to queue", icon: "queue", onclick: () => tracks.length && P.addToQueue(tracks) },
          { label: "Save as a playlist…", icon: "playlistAdd", onclick: () => tracks.length && addToPlaylist(tracks) },
          { label: "Export as M3U", icon: "download", onclick: () => exportPlaylist("Liked songs", tracks, "m3u") },
          { label: "Export as JSON", icon: "download", onclick: () => exportPlaylist("Liked songs", tracks, "json") },
          { label: sendLabel(), icon: "chat", onclick: () => sendPlaylist("Liked songs", tracks) },
        ]))] }),
      tracks.length > 5 ? bar.el : null,
      listBox);
    drawList();
  };
  render();
  onWhile(page, "liked", debounce(render, 50));
  return page;
}
