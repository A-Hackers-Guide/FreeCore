// Library pages: Songs / Albums / Artists with sort + filter, local album and
// artist pages, folder management, import (picker, folder, drag & drop).
import { h, icon, clear, pickFiles, confirmDialog, fmt, debounce, menu } from "../core/core.js";
import * as P from "./player.js";
import { store, onWhile, norm, collator, plural } from "./store.js";
import { libraryTracks, albumsOf, artistsOf, albumKey, byDiscTrack, importFiles, addFolder, canPickFolder, folders, rescanFolder, removeFolder, storageInfo, removeTracks } from "./library.js";
import { archiveSearch } from "./sources.js";
import { trackList, tile, emptyState, skeletonRows, skeletonTiles, loadInto, section, btn, artBox, addToPlaylist, totalTime, go } from "./ui.js";

const TABS = [["songs", "Songs"], ["albums", "Albums"], ["artists", "Artists"], ["folders", "Folders"]];
const ACCEPT = "audio/*,.mp3,.flac,.ogg,.oga,.opus,.m4a,.aac,.wav,.webm";

export const importButtons = (compact) => h("div.row.wrap",
  btn("upload", compact ? "Add files" : "Add music files", async () => { const f = await pickFiles({ accept: ACCEPT, multiple: true }); if (f.length) importFiles(f); }, "primary" + (compact ? " sm" : "")),
  btn("folder", compact ? "Add folder" : "Add a folder", () => addFolder(), "ghost" + (compact ? " sm" : "")));

function dropZone(page) {
  const over = (e) => { if ([...(e.dataTransfer && e.dataTransfer.types || [])].includes("Files")) { e.preventDefault(); page.classList.add("drop"); } };
  page.addEventListener("dragover", over);
  page.addEventListener("dragleave", (e) => { if (!page.contains(e.relatedTarget)) page.classList.remove("drop"); });
  page.addEventListener("drop", async (e) => {
    e.preventDefault();
    page.classList.remove("drop");
    const files = [];
    const items = [...(e.dataTransfer.items || [])];
    const entries = items.map((i) => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    if (entries.length) {
      const readAll = (dir) => new Promise((res) => { const r = dir.createReader(); const out = []; const step = () => r.readEntries((b) => { if (!b.length) res(out); else { out.push(...b); step(); } }, () => res(out)); step(); });
      const walk = async (en, path) => {
        if (en.isFile) await new Promise((res) => en.file((f) => { try { Object.defineProperty(f, "webkitRelativePath", { value: path + f.name }); } catch {} files.push(f); res(); }, res));
        else if (en.isDirectory) for (const c of await readAll(en)) await walk(c, path + en.name + "/");
      };
      for (const en of entries) await walk(en, "");
    } else files.push(...e.dataTransfer.files);
    if (files.length) importFiles(files);
  });
}

function emptyLibrary() {
  return h("div.empty.library-empty",
    h("span", { html: icon("library"), style: "display:contents" }),
    h("h3", "Your music, right here"),
    h("p", "Add songs or a whole folder from this device. FreeMusic reads the tags and cover art, and everything plays offline. Nothing is uploaded anywhere."),
    importButtons(false),
    h("p.small.muted", "MP3, FLAC, Ogg/Opus, M4A, WAV. You can also drag and drop files here."));
}

const SONG_SORTS = [["title", "Title"], ["artist", "Artist"], ["album", "Album"], ["added", "Recently added"], ["duration", "Duration"]];
const ALBUM_SORTS = [["title", "Title"], ["artist", "Artist"], ["year", "Year"], ["added", "Recently added"]];

function controls(kind, sorts, onChange) {
  const filter = h("input.input", { type: "search", placeholder: `Filter ${kind}`, "aria-label": `Filter ${kind}`, value: store.get("filter." + kind, "") });
  const sort = h("select.input.sort", { "aria-label": "Sort by" }, sorts.map(([v, l]) => h("option", { value: v, selected: store.get("sort." + kind, sorts[0][0]) === v }, l)));
  filter.addEventListener("input", debounce(() => { store.set("filter." + kind, filter.value); onChange(); }, 150));
  sort.addEventListener("change", () => { store.set("sort." + kind, sort.value); onChange(); });
  return { el: h("div.controls", h("label.search.grow", { html: icon("search") }, filter), sort), filter, sort };
}
const match = (q, ...fields) => !q || fields.some((f) => norm(f).includes(q));

export function libraryPage(params) {
  const tab = TABS.some(([k]) => k === params.tab) ? params.tab : "songs";
  const body = h("div");
  const usage = h("span.muted.small");
  const page = h("div.page.library-page",
    h("div.page-head", h("h1", "Your library"), importButtons(true)),
    // Shortcuts to everything else you've saved (these live in the side menu on big screens).
    h("nav.chips.wrap.lib-links", { "aria-label": "Your collection" },
      [["#/playlists", "playlist", "Playlists"], ["#/liked", "heart", "Liked songs"], ["#/downloads", "download", "Downloads"], ["#/podcasts", "podcast", "Podcasts"],
        ["#/books", "bookmark", "Audiobooks"], ["#/history", "history", "History"], ["#/stats", "equalizer", "Stats"]].map(([href, ic, label]) =>
        h("a.chip.link-chip", { href }, h("span", { html: icon(ic), style: "display:contents" }), label))),
    h("div.chips.tabs", { role: "tablist" }, TABS.map(([k, l]) => h("a.chip" + (k === tab ? ".on" : ""), { href: "#/library/" + k, role: "tab", "aria-selected": String(k === tab) }, l))),
    body,
    h("p.foot", usage));
  dropZone(page);
  storageInfo().then((s) => { if (s && s.quota) usage.textContent = `Using ${fmt.bytes(s.usage)} of ${fmt.bytes(s.quota)} available browser storage.`; });
  const render = async () => {
    const tracks = await libraryTracks();
    if (tab === "folders") return clear(body).append(await foldersView());
    if (!tracks.length) return clear(body).append(emptyLibrary());
    clear(body).append(tab === "albums" ? albumsView(tracks) : tab === "artists" ? artistsView(tracks) : songsView(tracks));
  };
  body.append(tab === "albums" ? skeletonTiles(12) : skeletonRows(10));
  render();
  onWhile(page, "library", debounce(render, 300));
  onWhile(page, "dirs", () => { if (tab === "folders") render(); });
  return page;
}

function songsView(all) {
  const out = h("div");
  const list = h("div");
  const count = h("span.muted.small");
  const c = controls("songs", SONG_SORTS, () => draw());
  let shown = [];
  const draw = () => {
    const q = norm(c.filter.value);
    const key = c.sort.value;
    shown = all.filter((t) => match(q, t.title, t.artist, t.album, t.genre));
    const cmp = {
      title: (a, b) => collator.compare(a.title, b.title),
      artist: (a, b) => collator.compare(a.artist, b.artist) || collator.compare(a.album, b.album) || byDiscTrack(a, b),
      album: (a, b) => collator.compare(a.album, b.album) || byDiscTrack(a, b),
      added: (a, b) => (b.added || 0) - (a.added || 0),
      duration: (a, b) => (b.duration || 0) - (a.duration || 0),
    }[key];
    shown.sort(cmp);
    count.textContent = `${plural(shown.length, "song")}${totalTime(shown) ? " · " + totalTime(shown) : ""}`;
    clear(list).append(shown.length ? trackList(shown) : emptyState("search", "No songs match", "Try a different filter."));
  };
  out.append(c.el, h("div.row.wrap.toolbar",
    btn("play", "Play", () => shown.length && P.setQueue(shown, 0, { shuffle: false }), "primary sm"),
    btn("shuffle", "Shuffle", () => shown.length && P.setQueue(shown, 0, { shuffle: true }), "sm"),
    btn("more", "More", (e) => menu(e, [
      { label: "Add all to queue", icon: "queue", onclick: () => shown.length && P.addToQueue(shown) },
      { label: "Add all to a playlist…", icon: "playlistAdd", onclick: () => addToPlaylist(shown) },
      { label: "Remove these from library…", icon: "delete", danger: true, onclick: async () => {
        if (shown.length && await confirmDialog("Remove songs?", `Remove ${plural(shown.length, "song")} from FreeMusic? Files on your device aren't touched.`, "Remove", true)) removeTracks(shown.map((t) => t.id));
      } },
    ]), "ghost sm"), h("span.grow"), count), list);
  draw();
  return out;
}

function albumsView(tracks) {
  const out = h("div");
  const grid = h("div");
  const c = controls("albums", ALBUM_SORTS, () => draw());
  const albums = albumsOf(tracks);
  const draw = () => {
    const q = norm(c.filter.value);
    const list = albums.filter((a) => match(q, a.title, a.artist, a.year));
    const cmp = {
      title: (a, b) => collator.compare(a.title, b.title),
      artist: (a, b) => collator.compare(a.artist, b.artist) || collator.compare(a.title, b.title),
      year: (a, b) => (b.year || 0) - (a.year || 0),
      added: (a, b) => b.added - a.added,
    }[c.sort.value];
    list.sort(cmp);
    clear(grid).append(list.length ? h("div.grid", list.map((a) => tile({ href: "#/local-album/" + a.key, title: a.title, sub: a.artist + (a.year ? " · " + a.year : ""), artId: a.artId,
      onPlay: () => P.setQueue(a.tracks, 0, { shuffle: false }) }))) : emptyState("search", "No albums match", "Try a different filter."));
  };
  out.append(c.el, h("p.muted.small", plural(albums.length, "album")), grid);
  draw();
  return out;
}

function artistsView(tracks) {
  const out = h("div");
  const listBox = h("div");
  const c = controls("artists", [["name", "Name"], ["songs", "Most songs"]], () => draw());
  const artists = artistsOf(tracks);
  const draw = () => {
    const q = norm(c.filter.value);
    const list = artists.filter((a) => match(q, a.name));
    list.sort(c.sort.value === "songs" ? (a, b) => b.tracks.length - a.tracks.length : (a, b) => collator.compare(a.name, b.name));
    clear(listBox).append(list.length ? h("div.grid.artists", list.map((a) => tile({ href: "#/artist/" + encodeURIComponent(a.name), title: a.name, round: true, artId: a.artId,
      sub: `${plural(a.albums.size, "album")} · ${plural(a.tracks.length, "song")}`, onPlay: () => P.setQueue(a.tracks.slice().sort(byDiscTrack), 0, { shuffle: false }) })))
      : emptyState("search", "No artists match", "Try a different filter."));
  };
  out.append(c.el, h("p.muted.small", plural(artists.length, "artist")), listBox);
  draw();
  return out;
}

async function foldersView() {
  const dirs = await folders();
  const tracks = await libraryTracks();
  const copied = tracks.filter((t) => t.source === "file").length;
  const rows = dirs.map((d) => h("div.item",
    h("span.thumb", { html: icon("folder") }),
    h("div.meta", h("div.title", d.name), h("div.sub", `${plural(tracks.filter((t) => t.dirId === d.id).length, "song")}${d.scanned ? " · scanned " + fmt.ago(d.scanned) : ""}`)),
    btn("history", "Rescan", () => rescanFolder(d.id), "ghost sm"),
    btn("delete", "Remove", async () => {
      if (await confirmDialog(`Remove "${d.name}"?`, "Its songs are removed from FreeMusic. Your files aren't touched.", "Remove", true)) removeFolder(d.id);
    }, "ghost sm")));
  return h("div.stack",
    canPickFolder()
      ? h("p.muted", "Folders you add are linked, not copied: FreeMusic reads them from your device and can re-scan them for new or changed songs. After a restart your browser may ask again for permission to read them.")
      : h("p.muted", "This browser can't link folders, so songs you add are copied into FreeMusic's storage on this device."),
    rows.length ? h("div.list", rows) : emptyState("folder", "No linked folders", canPickFolder() ? "Add a folder to keep it in sync." : "", btn("folder", "Add a folder", () => addFolder(), "primary")),
    copied ? h("p.muted.small", `${plural(copied, "song")} imported as copies (from file pickers or drag and drop).`) : null);
}

/* -------------------------------------------------------- album / artist */
export function localAlbumPage({ key }) {
  const page = h("div.page");
  const enc = encodeURIComponent(key);
  const render = async () => {
    const tracks = (await libraryTracks()).filter((t) => albumKey(t) === enc).sort(byDiscTrack);
    if (!tracks.length) { clear(page).append(emptyState("album", "Album not found", "It may have been removed from your library.", h("a.btn", { href: "#/library/albums" }, "All albums"))); return; }
    const a = albumsOf(tracks)[0];
    const discs = new Set(tracks.map((t) => t.disc || 1)).size > 1;
    clear(page).append(
      h("a.back-link", { href: "#/library/albums" }, h("span", { html: icon("back"), style: "display:contents" }), "Albums"),
      h("div.hero",
        artBox({ title: a.title, artId: a.artId }, "hero-art"),
        h("div.hero-meta",
          h("p.eyebrow", "Album"),
          h("h1", a.title),
          h("p", h("a", { href: "#/artist/" + encodeURIComponent(a.artist) }, a.artist), h("span.muted", [a.year, plural(tracks.length, "song"), totalTime(tracks)].filter(Boolean).map((x) => " · " + x).join(""))),
          h("div.row.wrap.actions",
            btn("play", "Play", () => P.setQueue(tracks, 0, { shuffle: false }), "primary"),
            btn("shuffle", "Shuffle", () => P.setQueue(tracks, 0, { shuffle: true })),
            btn("queue", "Add to queue", () => P.addToQueue(tracks), "ghost"),
            btn("playlistAdd", "Save to playlist", () => addToPlaylist(tracks), "ghost")))),
      trackList(tracks, { numbers: true, art: false, numberOf: (t, i) => (discs && t.disc ? t.disc + "." : "") + (t.track || i + 1), sub: undefined }));
  };
  page.append(skeletonRows(8));
  render();
  onWhile(page, "library", debounce(render, 300));
  return page;
}

export function artistPage({ name }) {
  const page = h("div.page");
  const online = h("div");
  const local = h("div");
  page.append(h("a.back-link", { href: "#/library/artists", onclick: (e) => { e.preventDefault(); history.length > 1 ? history.back() : go("#/library/artists"); } }, h("span", { html: icon("back"), style: "display:contents" }), "Back"),
    h("div.hero.artist-hero", artBox({ title: name }, "hero-art.round"), h("div.hero-meta", h("p.eyebrow", "Artist"), h("h1", name), h("div.row.wrap.actions.artist-actions"))),
    local, online);
  const actions = page.querySelector(".artist-actions");
  (async () => {
    const mine = (await libraryTracks()).filter((t) => norm(t.artist) === norm(name) || norm(t.albumArtist) === norm(name));
    if (mine.length) {
      const art = mine.find((t) => t.artId);
      if (art) page.querySelector(".hero-art").replaceWith(artBox({ title: name, artId: art.artId }, "hero-art.round"));
      const albums = albumsOf(mine).sort((a, b) => (b.year || 0) - (a.year || 0));
      const songs = mine.slice().sort((a, b) => collator.compare(a.album, b.album) || byDiscTrack(a, b));
      actions.append(btn("play", "Play", () => P.setQueue(songs, 0, { shuffle: false }), "primary"), btn("shuffle", "Shuffle", () => P.setQueue(songs, 0, { shuffle: true })));
      local.append(
        section("Albums in your library", null, h("div.grid", albums.map((a) => tile({ href: "#/local-album/" + a.key, title: a.title, sub: a.year || plural(a.tracks.length, "song"), artId: a.artId, onPlay: () => P.setQueue(a.tracks, 0, { shuffle: false }) })))),
        section("Songs", null, trackList(songs)));
    }
    if (navigator.onLine === false) { if (!mine.length) online.append(emptyState("wifiOff", "You're offline", "Connect to search the Internet Archive for this artist.")); return; }
    loadInto(online, skeletonTiles(6), async () => {
      const q = `creator:("${name.replace(/["\\]/g, "")}") AND mediatype:(audio OR etree)`;
      const r = await archiveSearch(q, { rows: 24 });
      if (!r.items.length) return mine.length ? null : emptyState("person", "Nothing found", `No songs by ${name} in your library or on the Internet Archive.`);
      return section("Free on the Internet Archive", r.total > 24 ? h("a.small", { href: "#/search?q=" + encodeURIComponent(name) + "&in=archive" }, "See all") : null,
        h("div.grid", r.items.map((it) => tile({ href: "#/album/" + encodeURIComponent(it.id), title: it.title, sub: it.year || it.creator, art: it.art }))));
    }, "Internet Archive results");
  })();
  return page;
}
