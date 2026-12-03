// FreeMusic: live radio, free legal music, your own library, lyrics and an
// equalizer. Entry point: shell, routes, shortcuts and settings.
import { h, shell, makeRouter, boot, shortcut, extraSettings, $, confirmDialog, toast, fmt } from "../core/core.js";
import * as P from "./player.js";
import { store, history, on } from "./store.js";
import { homePage, searchPage, archiveAlbumPage, archiveCollectionPage, playlistsPage, playlistPage, likedPage } from "./views.js";
import { radioPage, radioTagPage, radioCountryPage, radioLanguagePage, stationPage } from "./radio.js";
import { libraryPage, localAlbumPage, artistPage } from "./libview.js";
import { buildDock, nowPage, openEQ } from "./nowplaying.js";
import { toggleLike, emptyState, go, btn } from "./ui.js";
import { clearLibrary, storageInfo, loadLibrary, backfillDurations } from "./library.js";
import { db } from "./store.js";

const { main, dock } = shell({
  app: "music",
  nav: [
    { href: "#/", label: "Home", icon: "home", tab: true },
    { href: "#/radio", label: "Radio", icon: "radio", tab: true },
    { href: "#/search", label: "Search", icon: "search", tab: true },
    { href: "#/library", label: "Your library", short: "Library", icon: "library", tab: true },
    { href: "#/playlists", label: "Playlists", icon: "playlist", tab: true },
    "-",
    { label: "Your music" },
    { href: "#/liked", label: "Liked songs", icon: "heart" },
    { href: "#/library/albums", label: "Albums", icon: "album" },
    { href: "#/library/artists", label: "Artists", icon: "person" },
    { href: "#/now", label: "Now playing", icon: "equalizer" },
  ],
});
boot("music");
buildDock(dock);

const notFound = () => h("div.page", emptyState("info", "Page not found", "That link doesn't lead anywhere in FreeMusic.", h("a.btn.primary", { href: "#/" }, "Go home")));
const router = makeRouter(main, { notFound });
router
  .add("/", () => homePage())
  .add("/radio", (p, q) => radioPage(q))
  .add("/radio/tag/:tag", (p) => radioTagPage(p))
  .add("/radio/country/:code", (p) => radioCountryPage(p))
  .add("/radio/language/:lang", (p) => radioLanguagePage(p))
  .add("/radio/station/:id", (p) => stationPage(p))
  .add("/search", (p, q) => searchPage(q))
  .add("/library", () => libraryPage({ tab: "songs" }))
  .add("/library/:tab", (p) => libraryPage(p))
  .add("/album/:id", (p) => archiveAlbumPage(p))
  .add("/archive/:shelf", (p, q) => archiveCollectionPage(p, q))
  .add("/local-album/:key", (p) => localAlbumPage(p))
  .add("/artist/:name", (p) => artistPage(p))
  .add("/playlists", () => playlistsPage())
  .add("/playlist/:id", (p) => playlistPage(p))
  .add("/liked", () => likedPage())
  .add("/now", (p, q) => nowPage(q));
router.onChange((path) => { document.documentElement.dataset.route = path.split("/")[1] || "home"; });

// Window title follows what's playing.
const setTitle = () => {
  const t = P.player.current;
  document.title = t && P.player.playing ? `${t.title}${t.artist && t.kind !== "radio" ? " · " + t.artist : ""} - FreeMusic` : "FreeMusic";
};
on("track", setTitle);
on("state", setTitle);

P.restore();
router.render();
loadLibrary().then(() => setTimeout(backfillDurations, 4000));

/* -------------------------------------------------------------- shortcuts */
// Space is play/pause, except when a button, link or similar control has
// focus: then the browser activates it, as keyboard users expect.
const ACTIVATABLE = "button, a[href], [role=button], [role=tab], summary, label, select";
const spaceFree = () => { const t = document.activeElement; return !(t && t !== document.body && t.closest && t.closest(ACTIVATABLE)); };
function focusSearch() {
  const focus = () => { const i = $("#search-input"); if (i) { i.focus(); i.select(); return true; } return false; };
  if (!focus()) { go("#/search"); requestAnimationFrame(() => requestAnimationFrame(focus)); }
}
shortcut(" ", "Play / pause", () => P.toggle(), { when: spaceFree });
shortcut("k", "Play / pause", () => P.toggle());
shortcut("arrowleft", "Back 5 seconds", () => P.seekBy(-5));
shortcut("arrowright", "Forward 5 seconds", () => P.seekBy(5));
shortcut("shift+arrowleft", "Previous song", () => P.prev());
shortcut("shift+arrowright", "Next song", () => P.next());
shortcut("shift+arrowup", "Volume up", () => P.setVolume(P.player.volume + 0.05));
shortcut("shift+arrowdown", "Volume down", () => P.setVolume(P.player.volume - 0.05));
shortcut("/", "Search", focusSearch);
shortcut("ctrl+k", "Search", focusSearch);
shortcut("l", "Like / unlike what's playing", () => { if (P.player.current) toggleLike(P.player.current); });
shortcut("m", "Mute / unmute", () => toast(P.toggleMute() ? "Muted" : "Sound on", { ms: 1200 }));
shortcut("q", "Open the queue", () => go("#/now?tab=queue"));
shortcut("n", "Now playing", () => go("#/now"));
shortcut("s", "Shuffle on / off", () => { P.setShuffle(!P.player.shuffle); toast(P.player.shuffle ? "Shuffle on" : "Shuffle off", { ms: 1200 }); });
shortcut("r", "Repeat: off / all / one", () => { const r = P.cycleRepeat(); toast(r === "off" ? "Repeat off" : r === "all" ? "Repeat all" : "Repeat one", { ms: 1200 }); });
shortcut("e", "Equalizer", () => openEQ());

/* --------------------------------------------------------------- settings */
extraSettings.music = () => {
  const toggle = (key, def, label, sub) => {
    const input = h("input", { type: "checkbox", checked: store.get(key, def), onchange: () => store.set(key, input.checked) });
    return h("label.setting", h("div.grow", h("div", label), sub ? h("div.muted.small", sub) : null), h("span.switch", input, h("i")));
  };
  const select = (key, def, label, opts, conv = (v) => v) => {
    const s = h("select.input", { onchange: () => store.set(key, conv(s.value)) }, opts.map(([v, l]) => h("option", { value: String(v), selected: String(store.get(key, def)) === String(v) }, l)));
    return h("label.field", h("span", label), s);
  };
  const usage = h("span.muted.small", "");
  storageInfo().then((s) => { if (s && s.quota) usage.textContent = `Storage used on this device: ${fmt.bytes(s.usage)} of ${fmt.bytes(s.quota)}.`; });
  const eq = P.getEQ();
  return h("div.stack.music-settings",
    h("h3.settings-h", "FreeMusic"),
    h("div.setting", h("div.grow", h("div", "Equalizer"), h("div.muted.small", eq.enabled ? "On · " + (P.PRESETS[eq.preset] ? P.PRESETS[eq.preset].name : "Custom") : "Off")), btn("tune", "Open", () => openEQ(), "ghost sm")),
    select("fade", 0, "Crossfade between songs", [[0, "Off"], [2, "2 seconds"], [4, "4 seconds"], [6, "6 seconds"], [8, "8 seconds"], [12, "12 seconds"]], Number),
    select("quality", "high", "Internet Archive audio quality", [["high", "High (VBR MP3, best available)"], ["standard", "Standard (128 kbps)"], ["saver", "Data saver (64 kbps when available)"]]),
    toggle("autoSkip", true, "Skip broken radio stations", "When a station can't be reached, move on to the next one in the list."),
    location.protocol === "https:" ? toggle("showInsecure", false, "Show HTTP-only stations", "Some stations only stream over insecure HTTP. Browsers usually block them on secure pages.") : null,
    usage,
    h("div.row.wrap",
      btn("history", "Clear history", async () => {
        if (await confirmDialog("Clear listening history?", "Recently played songs, stations and searches will be forgotten.", "Clear", true)) { history.clear(); toast("History cleared."); }
      }, "ghost sm"),
      btn("lyrics", "Clear lyrics cache", async () => { await db.clear("lyrics"); toast("Lyrics cache cleared."); }, "ghost sm"),
      btn("delete", "Clear library", async () => {
        if (await confirmDialog("Remove all your songs?", "Every song, folder link and cover in your FreeMusic library is removed from this browser. Your original files aren't touched. Playlists and liked songs stay, but local songs in them won't play.", "Remove everything", true)) {
          await clearLibrary(); toast("Library cleared.");
        }
      }, "danger sm")));
};
