// Library pages: Songs / Albums / Artists with sort + filter, local album and
// artist pages, folder management, import (picker, folder, drag & drop).
import { h, icon, clear, pickFiles, confirmDialog, fmt, debounce, menu } from "../core/core.js";
import * as P from "./player.js";
import { store, onWhile, norm, collator, plural } from "./store.js";
import { libraryTracks, albumsOf, artistsOf, albumKey, byDiscTrack, importFiles, addFolder, canPickFolder, folders, rescanFolder, removeFolder, storageInfo, removeTracks, albumArtistOf, setCover, removeCover } from "./library.js";
import { archiveSearch, CURATED } from "./sources.js";
import { trackList, tile, emptyState, skeletonRows, skeletonTiles, loadInto, section, btn, artBox, addToPlaylist, totalTime, go } from "./ui.js";
import { selection, selectionBar, editTags, rescanAll, sortTracks } from "./libtools.js";
import { artistInfo, coverForAlbum, findMissingCovers } from "./info.js";
import { rating } from "./ratings.js";

const TABS = [["songs", "Songs"], ["albums", "Albums"], ["artists", "Artists"], ["genres", "Genres"], ["decades", "Decades"], ["files", "Files"], ["folders", "Folders"]];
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

const SONG_SORTS = [["title", "Title"], ["artist", "Artist"], ["album", "Album"], ["year", "Year"], ["genre", "Genre"], ["added", "Recently added"], ["duration", "Duration"], ["plays", "Most played"], ["rating", "Rating"], ["bpm", "Tempo (BPM)"]];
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
    if (tab === "files" && tracks.length) return clear(body).append((await import("./filebrowser.js")).filesView(tracks, (params.q || {}).path || ""));
    if (!tracks.length) return clear(body).append(emptyLibrary());
    if (tab === "genres" || tab === "decades") { const m = await import("./browse.js"); return clear(body).append(tab === "genres" ? m.genresView(tracks) : m.decadesView(tracks)); }
    clear(body).append(tab === "albums" ? albumsView(tracks) : tab === "artists" ? artistsView(tracks) : songsView(tracks));
  };
  body.append(tab === "albums" ? skeletonTiles(12) : skeletonRows(10));
  render();
  onWhile(page, "library", debounce(render, 300));
  onWhile(page, "dirs", () => { if (tab === "folders") render(); });
  return page;
}

function songsView(all) {
  const out = h("div.songs-view");
  const list = h("div");
  const count = h("span.muted.small");
  const c = controls("songs", SONG_SORTS, () => draw());
  let shown = [];
  // Multi-select: checkboxes on every row, Shift extends, Ctrl+A all, Escape done.
  const sel = selection(() => shown, () => { markSel(); bar.sync(); });
  const bar = selectionBar(sel, { onExit: () => setSelecting(false), onRemoved: () => {} });
  const setSelecting = (on) => {
    sel.active = on;
    out.classList.toggle("selecting", on);
    bar.el.hidden = !on;
    if (!on) sel.none();
    draw();
  };
  const markSel = () => list.querySelectorAll("[data-tid]").forEach((r) => { const on = sel.sel.has(r.dataset.tid); r.classList.toggle("sel", on); r.setAttribute("aria-pressed", sel.active ? String(on) : null); if (!sel.active) r.removeAttribute("aria-pressed"); });
  const genre = h("select.input.sort", { "aria-label": "Genre" }, h("option", { value: "" }, "All genres"),
    [...new Set(all.map((t) => (t.genre || "").trim()).filter(Boolean))].sort(collator.compare).slice(0, 200).map((g) => h("option", { value: g, selected: store.get("filter.genre", "") === g }, g)));
  genre.addEventListener("change", () => { store.set("filter.genre", genre.value); draw(); });
  const draw = async () => {
    const q = norm(c.filter.value);
    const key = c.sort.value;
    const g = genre.value;
    let res = all.filter((t) => match(q, t.title, t.artist, t.album, t.genre, t.year) && (!g || (t.genre || "").trim() === g));
    const cmp = {
      title: (a, b) => collator.compare(a.title, b.title),
      artist: (a, b) => collator.compare(a.artist, b.artist) || collator.compare(a.album, b.album) || byDiscTrack(a, b),
      album: (a, b) => collator.compare(a.album, b.album) || byDiscTrack(a, b),
      year: (a, b) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0) || collator.compare(a.album, b.album) || byDiscTrack(a, b),
      genre: (a, b) => collator.compare(a.genre || "\uffff", b.genre || "\uffff") || collator.compare(a.artist, b.artist),
      added: (a, b) => (b.added || 0) - (a.added || 0),
      duration: (a, b) => (b.duration || 0) - (a.duration || 0),
      bpm: (a, b) => (a.bpm || 999) - (b.bpm || 999),
      rating: (a, b) => rating(b.id) - rating(a.id) || collator.compare(a.title, b.title),
    }[key];
    res = cmp ? res.sort(cmp) : await sortTracks(res, key);
    shown = res;
    count.textContent = `${plural(shown.length, "song")}${totalTime(shown) ? " · " + totalTime(shown) : ""}`;
    clear(list).append(shown.length ? trackList(shown, {
      onPlay: (t, i) => (sel.active ? sel.toggle(t, i) : P.setQueue(shown, i)),
      ctxFor: (t) => ({ extra: [{ label: "Edit tags…", icon: "edit", onclick: () => editTags([t]) }, { label: "Select", icon: "check", onclick: () => { if (!sel.active) setSelecting(true); sel.sel.add(t.id); markSel(); bar.sync(); } }] }),
    }) : emptyState("search", "No songs match", "Try a different filter."));
    markSel();
  };
  out.addEventListener("keydown", (e) => {
    if (!sel.active) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a" && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { e.preventDefault(); sel.all(); }
    else if (e.key === "Escape") { e.preventDefault(); setSelecting(false); }
  });
  bar.el.hidden = true;
  c.el.append(genre);
  out.append(c.el, h("div.row.wrap.toolbar",
    btn("play", "Play", () => shown.length && P.setQueue(shown, 0, { shuffle: false }), "primary sm"),
    btn("shuffle", "Shuffle", () => shown.length && P.setQueue(shown, 0, { shuffle: true }), "sm"),
    btn("check", "Select", () => setSelecting(!sel.active), "ghost sm"),
    btn("more", "More", (e) => menu(e, [
      { label: "Add all to queue", icon: "queue", onclick: () => shown.length && P.addToQueue(shown) },
      { label: "Add all to a playlist…", icon: "playlistAdd", onclick: () => addToPlaylist(shown) },
      { label: "Edit tags of these songs…", icon: "edit", onclick: () => shown.length && editTags(shown) },
      "-",
      { label: "Find duplicates", icon: "album", onclick: () => go("#/library/duplicates") },
      { label: "Find missing album covers", icon: "search", onclick: () => findMissingCovers() },
      { label: "Re-scan linked folders", icon: "history", onclick: () => rescanAll() },
      "-",
      { label: "Remove these from library…", icon: "delete", danger: true, onclick: async () => {
        if (shown.length && await confirmDialog("Remove songs?", `Remove ${plural(shown.length, "song")} from FreeMusic? Files on your device aren't touched.`, "Remove", true)) removeTracks(shown.map((t) => t.id));
      } },
    ]), "ghost sm"), h("span.grow"), count), bar.el, list);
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
  out.append(c.el, h("div.row.wrap", h("p.muted.small.grow", plural(albums.length, "album")),
    btn("album", "Album shuffle", () => import("./browse.js").then((m) => m.playAlbumShuffle(tracks)), "ghost sm")), grid);
  draw();
  return out;
}

function artistsView(tracks) {
  const out = h("div");
  const listBox = h("div");
  const c = controls("artists", [["name", "Name"], ["songs", "Most songs"]], () => draw());
  // Artists as tagged on each song, or album artists (compilations under "Various artists").
  let mode = store.get("artistMode", "artist");
  let artists = [];
  const modeChips = h("div.chips.artist-mode");
  const build = () => {
    artists = mode === "album" ? artistsOf(tracks.map((t) => ({ ...t, artist: albumArtistOf(t) }))) : artistsOf(tracks);
    clear(modeChips).append(...[["artist", "Track artists"], ["album", "Album artists"]].map(([k, l]) => h("button.chip" + (mode === k ? ".on" : ""), { type: "button", "aria-pressed": String(mode === k), onclick: () => { mode = k; store.set("artistMode", k); build(); draw(); } }, l)));
    countEl.textContent = plural(artists.length, "artist");
  };
  const countEl = h("p.muted.small");
  const draw = () => {
    const q = norm(c.filter.value);
    const list = artists.filter((a) => match(q, a.name));
    list.sort(c.sort.value === "songs" ? (a, b) => b.tracks.length - a.tracks.length : (a, b) => collator.compare(a.name, b.name));
    clear(listBox).append(list.length ? h("div.grid.artists", list.map((a) => tile({ href: "#/artist/" + encodeURIComponent(a.name), title: a.name, round: true, artId: a.artId,
      sub: `${plural(a.albums.size, "album")} · ${plural(a.tracks.length, "song")}`, onPlay: () => P.setQueue(a.tracks.slice().sort(byDiscTrack), 0, { shuffle: false }) })))
      : emptyState("search", "No artists match", "Try a different filter."));
  };
  out.append(c.el, h("div.row.wrap", modeChips, h("span.grow"), countEl), listBox);
  build();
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
  const watch = h("input", { type: "checkbox", checked: store.get("watchFolders", true), onchange: () => store.set("watchFolders", watch.checked) });
  return h("div.stack",
    dirs.length ? h("div.row.wrap", btn("history", "Re-scan all", () => rescanAll(), "sm"), h("label.setting.grow", h("div.grow", h("div", "Watch folders"), h("div.muted.small", "Re-scan linked folders quietly every 30 minutes while FreeMusic is open (when the browser still has permission).")), h("span.switch", watch, h("i")))) : null,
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
          h("p.eyebrow", a.compilation ? "Compilation" : "Album"),
          h("h1", a.title),
          h("p", h("a", { href: "#/artist/" + encodeURIComponent(a.artist) }, a.artist), h("span.muted", [a.year, plural(tracks.length, "song"), totalTime(tracks)].filter(Boolean).map((x) => " · " + x).join(""))),
          h("div.row.wrap.actions",
            btn("play", "Play", () => P.setQueue(tracks, 0, { shuffle: false }), "primary"),
            btn("shuffle", "Shuffle", () => P.setQueue(tracks, 0, { shuffle: true })),
            btn("queue", "Add to queue", () => P.addToQueue(tracks), "ghost"),
            btn("playlistAdd", "Save to playlist", () => addToPlaylist(tracks), "ghost"),
            btn("more", "More", (e) => menu(e, [
              { label: "Edit album tags…", icon: "edit", onclick: () => editTags(tracks) },
              { label: a.artId ? "Replace cover from Cover Art Archive" : "Find the cover online", icon: "album", onclick: () => coverForAlbum(tracks) },
              { label: "Use my own cover image…", icon: "photo", onclick: () => setCover(tracks.filter((t) => !t.fileId)) },
              a.artId ? { label: "Remove cover", icon: "delete", onclick: () => removeCover(tracks.filter((t) => !t.fileId)) } : null,
            ]), "ghost")))),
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
    artistInfo(name), local, online);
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
      const q = `creator:("${name.replace(/["\\]/g, "")}") AND mediatype:(audio OR etree) AND ${CURATED}`;
      const r = await archiveSearch(q, { rows: 24 });
      if (!r.items.length) return mine.length ? null : emptyState("person", "Nothing found", `No songs by ${name} in your library or on the Internet Archive.`);
      return section("Free on the Internet Archive", r.total > 24 ? h("a.small", { href: "#/search?q=" + encodeURIComponent(name) + "&in=archive" }, "See all") : null,
        h("div.grid", r.items.map((it) => tile({ href: "#/album/" + encodeURIComponent(it.id), title: it.title, sub: it.year || it.creator, art: it.art }))));
    }, "Internet Archive results");
  })();
  return page;
}
