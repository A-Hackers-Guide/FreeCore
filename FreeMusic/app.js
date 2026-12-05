// FreeMusic: live radio, podcasts, audiobooks, free legal music, your own
// library, lyrics and an equalizer. Entry point: shell, routes, shortcuts,
// settings, device adaptations (car / TV / gamepad / mini player) and the
// OS integrations (file handlers, share target, app badge).
import { h, shell, makeRouter, boot, shortcut, extraSettings, $, confirmDialog, toast, fmt, iconBtn, menu, device, gamepadMap } from "../core/core.js";
import * as P from "./player.js";
import { store, history, on, hashStr } from "./store.js";
import { homePage, searchPage, archiveAlbumPage, archiveCollectionPage, playlistsPage, playlistPage, likedPage, prepLists, prepSmart } from "./views.js";
import { buildDock, nowPage, openEQ } from "./nowplaying.js";
import { toggleLike, emptyState, go, btn } from "./ui.js";
import { clearLibrary, storageInfo, loadLibrary, backfillDurations, importPlaylistFile, importFiles } from "./library.js";
import { isAudioFile } from "./tags.js";
import { canPiP, openPiP } from "./pip.js";
import "./a11y.js";
import "./analysis.js"; // ReplayGain provider (needed before the first song starts)
import "./resume.js";
import "./trim.js";
import "./skips.js";
import "./genreeq.js";
import "./output.js";
import { chooseOutput, canChooseOutput, outputName } from "./output.js";
import { setGenreEq, editGenreEq } from "./genreeq.js";

// First load: only the home screen, the player and the dock are loaded up
// front. Every other screen is a separate module fetched the first time you
// open it (the service worker keeps them all for offline use), and the
// extras (command palette, effects chain, remote keys, ...) load right after
// the first screen is drawn.
const lazy = (mod, name) => async (...args) => (await import(mod))[name](...args);
const later = (mod, name) => (...args) => import(mod).then((m) => m[name](...args));
const bookmarkNow = later("./books.js", "bookmarkNow");
const openKaraoke = later("./karaoke.js", "openKaraoke");
const openAmbient = later("./karaoke.js", "openAmbient");
const voiceAction = later("./car.js", "voiceAction");
// The effects chain (and the parametric EQ that plugs into it) must be in
// place before playback when you use them: load those at once in that case.
const fxStored = store.get("fx", null), peqStored = store.get("peq", null);
const fxInUse = !!(fxStored && Object.entries(fxStored).some(([k, v]) => k !== "room" && v && v !== 0)) || !!(peqStored && peqStored.enabled);
const extras = () => Promise.all(["./effects.js", "./peq.js", "./chapters.js", "./commands.js", "./remote.js"].map((m) => import(m).catch((e) => console.warn(m, e))));
if (fxInUse) extras();

// Secondary destinations: side nav on big screens, the ☰ menu on phones.
const MORE = [
  { href: "#/discover", label: "Discover", icon: "star" },
  { href: "#/radio/map", label: "Radio map", icon: "map" },
  { href: "#/concerts", label: "Live concerts", icon: "record" },
  { href: "#/classical", label: "Classical", icon: "album" },
  { href: "#/studymix", label: "Study Mix", icon: "book" },
  { href: "#/sounds", label: "Sleep & focus sounds", icon: "sleep" },
  { href: "#/dj", label: "Party mode", icon: "equalizer" },
  { href: "#/tools", label: "Musician tools", icon: "mic" },
  { href: "#/studio", label: "Studio", icon: "record" },
  { href: "#/party", label: "Party queue", icon: "devices" },
  { href: "#/books", label: "Audiobooks", icon: "bookmark" },
  { href: "#/playlists", label: "Playlists", icon: "playlist" },
  { href: "#/liked", label: "Liked songs", icon: "heart" },
  { href: "#/downloads", label: "Downloads", icon: "download" },
  { href: "#/history", label: "Play history", icon: "history" },
  { href: "#/stats", label: "Stats & year in review", icon: "equalizer" },
  { href: "#/recap", label: "Your recap", icon: "star" },
  { href: "#/recordings", label: "Radio recordings", icon: "record" },
  { href: "#/quiz", label: "Music quiz", icon: "music" },
  { href: "#/car", label: "Car mode", icon: "car" },
  { href: "#/alarm", label: "Alarm clock", icon: "timer" },
  { href: "#/heard", label: "Heard on the radio", icon: "radio" },
  { href: "#/storage", label: "Storage", icon: "folder" },
  { href: "#/now", label: "Now playing", icon: "music" },
];
const { main, dock } = shell({
  app: "music",
  nav: [
    { href: "#/", label: "Home", icon: "home", tab: true },
    { href: "#/radio", label: "Radio", icon: "radio", tab: true },
    { href: "#/podcasts", label: "Podcasts", icon: "podcast", tab: true },
    { href: "#/search", label: "Search", icon: "search", tab: true },
    { href: "#/library", label: "Your library", short: "Library", icon: "library", tab: true },
    { href: "#/books", label: "Audiobooks", icon: "bookmark" },
    { href: "#/playlists", label: "Playlists", icon: "playlist" },
    "-",
    { label: "Discover" },
    { href: "#/discover", label: "For you & moods", icon: "star" },
    { href: "#/radio/map", label: "Radio map", icon: "map" },
    { href: "#/concerts", label: "Live concerts", icon: "record" },
    { href: "#/classical", label: "Classical", icon: "album" },
    { href: "#/studymix", label: "Study Mix", icon: "book" },
    { href: "#/sounds", label: "Sleep & focus", icon: "sleep" },
    { href: "#/dj", label: "Party mode", icon: "equalizer" },
    { href: "#/tools", label: "Musician tools", icon: "mic" },
    { href: "#/studio", label: "Studio", icon: "record" },
    { href: "#/party", label: "Party queue", icon: "devices" },
    { href: "#/quiz", label: "Music quiz", icon: "music" },
    "-",
    { label: "Your music" },
    { href: "#/liked", label: "Liked songs", icon: "heart" },
    { href: "#/library/albums", label: "Albums", icon: "album" },
    { href: "#/library/artists", label: "Artists", icon: "person" },
    { href: "#/downloads", label: "Downloads", icon: "download" },
    { href: "#/history", label: "History", icon: "history" },
    { href: "#/stats", label: "Stats", icon: "equalizer" },
    { href: "#/recap", label: "Your recap", icon: "star" },
    { href: "#/recordings", label: "Recordings", icon: "record" },
    "-",
    { href: "#/now", label: "Now playing", icon: "music" },
    { href: "#/car", label: "Car mode", icon: "car" },
    { href: "#/alarm", label: "Alarm clock", icon: "timer" },
    { href: "#/storage", label: "Storage", icon: "folder" },
  ],
  topActions: [iconBtn("menu", "More", (e) => menu(e, MORE.map((m) => ({ label: m.label, icon: m.icon, onclick: () => go(m.href) }))), "top-more")],
});
boot("music");
buildDock(dock);

const notFound = () => h("div.page", emptyState("info", "Page not found", "That link doesn't lead anywhere in FreeMusic.", h("a.btn.primary", { href: "#/" }, "Go home")));
const router = makeRouter(main, { notFound });
router
  .add("/", () => homePage())
  .add("/radio", (p, q) => lazy("./radio.js", "radioPage")(q))
  .add("/radio/map", lazy("./radiomap.js", "radioMapPage"))
  .add("/radio/tag/:tag", lazy("./radio.js", "radioTagPage"))
  .add("/radio/country/:code", lazy("./radio.js", "radioCountryPage"))
  .add("/radio/language/:lang", lazy("./radio.js", "radioLanguagePage"))
  .add("/radio/station/:id", lazy("./radio.js", "stationPage"))
  .add("/search", (p, q) => searchPage(q))
  .add("/library", () => lazy("./libview.js", "libraryPage")({ tab: "songs" }))
  .add("/library/duplicates", lazy("./libtools.js", "duplicatesPage"))
  .add("/library/:tab", (p, q) => lazy("./libview.js", "libraryPage")({ ...p, q }))
  .add("/album/:id", (p) => archiveAlbumPage(p))
  .add("/archive/:shelf", (p, q) => archiveCollectionPage(p, q))
  .add("/local-album/:key", lazy("./libview.js", "localAlbumPage"))
  .add("/artist/:name", lazy("./libview.js", "artistPage"))
  .add("/playlists", async () => { await prepSmart(); return playlistsPage(); })
  .add("/playlist/:id", async (p) => { await prepLists(); return playlistPage(p); })
  .add("/smart/:id", lazy("./smart.js", "smartPage"))
  .add("/liked", async () => { await prepLists(); return likedPage(); })
  .add("/podcasts", (p, q) => lazy("./podcasts.js", "podcastsPage")(q))
  .add("/podcast/:id", lazy("./podcasts.js", "podcastPage"))
  .add("/books", (p, q) => lazy("./books.js", "booksPage")(q))
  .add("/book/:id", lazy("./books.js", "bookPage"))
  .add("/downloads", lazy("./downloads.js", "downloadsPage"))
  .add("/stats", (p, q) => lazy("./stats.js", "statsPage")(q))
  .add("/history", lazy("./stats.js", "historyPage"))
  .add("/car", lazy("./car.js", "carPage"))
  .add("/alarm", lazy("./alarm.js", "alarmPage"))
  .add("/now", (p, q) => nowPage(q))
  .add("/concerts", (p, q) => lazy("./concerts.js", "concertsPage")(q))
  .add("/concerts/band/:id", lazy("./concerts.js", "bandPage"))
  .add("/classical", (p, q) => lazy("./classical.js", "classicalPage")(q))
  .add("/composer/:id", lazy("./classical.js", "composerPage"))
  .add("/sounds", (p, q) => lazy("./ambience.js", "soundsPage")(q))
  .add("/studymix", lazy("./studymix.js", "studyMixPage"))
  .add("/tools", (p, q) => lazy("./tools.js", "toolsPage")(q))
  .add("/dj", lazy("./dj.js", "djPage"))
  .add("/listenbrainz", (p, q) => lazy("./listenbrainz.js", "listenBrainzPage")(q))
  .add("/discover", (p, q) => lazy("./discover.js", "discoverPage")(q))
  .add("/discover/mood/:id", lazy("./discover.js", "moodPage"))
  .add("/discover/genre/:id", lazy("./discover.js", "genrePage"))
  .add("/discover/mix/:id", lazy("./discover.js", "mixPage"))
  .add("/heard", lazy("./nowonair.js", "heardPage"))
  .add("/shared", (p, q) => lazy("./share.js", "sharedPage")(q))
  .add("/party", lazy("./party.js", "partyPage"))
  .add("/studio", (p, q) => lazy("./studio.js", "studioPage")(q))
  .add("/storage", lazy("./storage.js", "storagePage"))
  .add("/recap", (p, q) => lazy("./wrapped.js", "recapPage")(q))
  .add("/recordings", lazy("./radiorec.js", "recordingsPage"))
  .add("/quiz", lazy("./quiz.js", "quizPage"));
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
// Listen along, live (listenalong.js): a card's route with ?sync=<id> asks to
// join (once per session id); nothing joins or plays until the user taps Join.
const offerListenAlong = () => { if (/[?&]sync=/.test(location.hash)) import("./listenalong.js").then((m) => m.offerFromRoute(location.hash)).catch(() => {}); };
addEventListener("hashchange", offerListenAlong);
offerListenAlong();
loadLibrary().then(() => setTimeout(backfillDurations, 4000));
// After the first screen: the extras, folder watching, car-mode hint, screensaver.
const idle = (fn, ms = 1200) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: ms + 1500 }) : setTimeout(fn, ms));
idle(() => {
  if (!fxInUse) extras();
  import("./libtools.js").then((m) => m.startWatching()).catch(() => {}); // quiet re-scans of linked folders that still have permission
  // Phones turned sideways while playing: offer car mode (once per session).
  import("./car.js").then((m) => { const carCheck = m.watchForCar(); on("state", () => carCheck()); }).catch(() => {});
  // TVs (and anyone who turns it on): ambient screensaver after idle time.
  import("./karaoke.js").then((m) => m.startAmbientIdle()).catch(() => {});
  import("./alarm.js").then((m) => m.arm()).catch(() => {});
});

/* ------------------------------------------------- device adaptations */
// Game controllers / TV remotes with extra buttons (core handles A/B/D-pad).
gamepadMap[2] = () => { if (P.player.current) toggleLike(P.player.current); };   // X: like
gamepadMap[3] = () => P.toggle();                                                // Y: play / pause
gamepadMap[4] = () => P.prev();                                                  // LB: previous
gamepadMap[5] = () => P.next();                                                  // RB: next
gamepadMap[6] = () => P.seekBy(-10);                                             // LT: back 10 s
gamepadMap[7] = () => P.seekBy(10);                                              // RT: forward 10 s
gamepadMap[8] = () => openAmbient();                                             // View: ambient
gamepadMap[9] = () => go("#/now");                                               // Menu: now playing
// TV remotes' media keys arrive as key events in some TV browsers.
addEventListener("keydown", (e) => {
  const k = e.key;
  // Same gate as the lock-screen controls, so one press never acts twice.
  if (k === "MediaPlayPause") { e.preventDefault(); P.mediaKey("toggle"); }
  else if (k === "MediaPlay") { e.preventDefault(); P.mediaKey("play"); }
  else if (k === "MediaPause" || k === "MediaStop") { e.preventDefault(); P.mediaKey("pause"); }
  else if (k === "MediaTrackNext" || k === "MediaFastForward") { e.preventDefault(); P.mediaKey("next"); }
  else if (k === "MediaTrackPrevious" || k === "MediaRewind") { e.preventDefault(); P.mediaKey("prev"); }
});

/* ------------------------------------------------ alarms, podcasts, badge */
idle(() => import("./podcasts.js").then((m) => m.updateBadge()).catch(() => {}), 3000);
setTimeout(() => import("./podcasts.js").then((m) => m.refreshSubs()).catch(() => {}), 6000); // check subscriptions for new episodes
setTimeout(() => import("./wrapped.js").then((m) => m.recapReminder()).catch(() => {}), 9000); // "your November recap is ready" (once a month)
// First visit: a short tour of the main tabs (once; "Show the tour again" in Ctrl+K).
setTimeout(() => import("./app-tour.js").then((m) => m.startTour(false)).catch(() => {}), 1500);

/* -------------------------------------------------- OS integrations */
// Files opened with FreeMusic (file_handlers in the manifest): audio files play
// right away (and can be added to the library), playlists are imported.
async function openFiles(files) {
  const audio = files.filter((f) => isAudioFile(f.name, f.type));
  const lists = files.filter((f) => /\.(m3u8?|pls|xspf|cue)$/i.test(f.name));
  for (const f of lists) { const p = await importPlaylistFile(f); if (p) go("#/playlist/" + p.id); }
  if (audio.length) {
    const tracks = audio.map((f) => ({ id: "t:" + hashStr(f.name + f.size + f.lastModified), kind: "url", transient: true, title: f.name.replace(/\.[^.]+$/, ""), artist: "Opened file", src: URL.createObjectURL(f) }));
    P.setQueue(tracks, 0, { keepOrder: true });
    toast(audio.length === 1 ? `Playing "${tracks[0].title}".` : `Playing ${audio.length} files.`, { action: "Add to library", onAction: () => importFiles(audio), ms: 8000 });
  }
}
if ("launchQueue" in window) {
  window.launchQueue.setConsumer(async (params) => {
    if (!params.files || !params.files.length) return;
    const files = [];
    for (const handle of params.files) { try { files.push(await handle.getFile()); } catch {} }
    if (files.length) openFiles(files);
  });
}
// Share target / links: ?url=…&text=…&title=… opens what was shared, or searches for it.
(function handleShared() {
  const sp = new URLSearchParams(location.search);
  const shared = [sp.get("url"), sp.get("text"), sp.get("title")].filter(Boolean).join(" ").trim();
  const q = sp.get("q");
  if (!shared && !q) return;
  window.history.replaceState(null, "", location.pathname + (location.hash || "#/"));
  if (q) { go("#/search?q=" + encodeURIComponent(q)); return; }
  const url = (shared.match(/https?:\/\/\S+/) || [""])[0];
  let m;
  if (url && url.startsWith(location.origin) && url.includes("#/")) { go(url.slice(url.indexOf("#/"))); return; }
  if ((m = /archive\.org\/(?:details|download)\/([^/?#\s]+)/i.exec(url))) { go("#/album/" + encodeURIComponent(decodeURIComponent(m[1]))); return; }
  if ((m = /podcasts\.apple\.com\/.*\/id(\d+)/i.exec(url))) { go("#/podcast/" + m[1]); return; }
  if ((m = /radio-browser\.info\/.*?([0-9a-f]{8}-[0-9a-f-]{27,})/i.exec(url))) { go("#/radio/station/" + m[1]); return; }
  const text = shared.replace(/https?:\/\/\S+/g, "").trim() || url;
  go("#/search?q=" + encodeURIComponent(text.slice(0, 120)));
})();

/* -------------------------------------------------------------- shortcuts */
// Space is play/pause, except when a button, link or similar control has
// focus: then the browser activates it, as keyboard users expect.
const ACTIVATABLE = "button, a[href], [role=button], [role=tab], summary, label, select";
const spaceFree = () => { const t = document.activeElement; return !(t && t !== document.body && t.closest && t.closest(ACTIVATABLE)); };
function focusSearch() {
  const focus = () => { const i = $("#search-input"); if (i) { i.focus(); i.select(); return true; } return false; };
  if (!focus()) { go("#/search"); requestAnimationFrame(() => requestAnimationFrame(focus)); }
}
const RATE_STEPS = [0.5, 0.75, 0.8, 0.9, 1, 1.1, 1.2, 1.25, 1.5, 1.75, 2, 2.5, 3];
const stepRate = (d) => {
  const r = P.player.rate, i = RATE_STEPS.findIndex((x) => x >= r - 0.001);
  P.setRate(RATE_STEPS[Math.max(0, Math.min(RATE_STEPS.length - 1, (i < 0 ? 4 : i) + d))]);
  toast(`Speed ${P.player.rate}×`, { ms: 1000 });
};
shortcut(" ", "Play / pause", () => P.toggle(), { when: spaceFree });
shortcut("k", "Play / pause", () => P.toggle());
shortcut("arrowleft", "Back 5 seconds", () => P.seekBy(-5));
shortcut("arrowright", "Forward 5 seconds", () => P.seekBy(5));
shortcut("shift+arrowleft", "Previous song", () => P.prev());
shortcut("shift+arrowright", "Next song", () => P.next());
shortcut("shift+arrowup", "Volume up", () => P.setVolume(P.player.volume + 0.05));
shortcut("shift+arrowdown", "Volume down", () => P.setVolume(P.player.volume - 0.05));
shortcut("j", "Back 15 seconds", () => P.seekBy(-15));
shortcut(";", "Forward 30 seconds", () => P.seekBy(30));
shortcut("<", "Slower", () => stepRate(-1));
shortcut(">", "Faster", () => stepRate(1));
shortcut("/", "Search", focusSearch);
shortcut("l", "Like / unlike what's playing", () => { if (P.player.current) toggleLike(P.player.current); });
shortcut("b", "Bookmark this spot (podcasts, audiobooks)", () => bookmarkNow());
shortcut("a", "A-B repeat: set A / set B / clear", () => { const r = P.cycleAB(); toast(!r ? "A-B repeat off" : r.b == null ? "A set" : "Repeating A-B", { ms: 1200 }); });
shortcut("m", "Mute / unmute", () => toast(P.toggleMute() ? "Muted" : "Sound on", { ms: 1200 }));
shortcut("q", "Open the queue", () => go("#/now?tab=queue"));
shortcut("n", "Now playing", () => go("#/now"));
shortcut("f", "Full-screen lyrics", () => P.player.current && openKaraoke());
shortcut("c", "Car mode", () => go("#/car"));
shortcut("p", "Mini player window", () => (canPiP() ? openPiP() : toast("This browser can't open a mini player window.")));
shortcut("s", "Shuffle on / off", () => { P.setShuffle(!P.player.shuffle); toast(P.player.shuffle ? "Shuffle on" : "Shuffle off", { ms: 1200 }); });
shortcut("r", "Repeat: off / all / one", () => { const r = P.cycleRepeat(); toast(r === "off" ? "Repeat off" : r === "all" ? "Repeat all" : "Repeat one", { ms: 1200 }); });
shortcut("e", "Equalizer", () => openEQ());
shortcut("v", "Voice command", () => voiceAction());
shortcut("ctrl+z", "Undo the last queue change", () => { const l = P.undoQueue(); toast(l ? "Undone: " + l : "Nothing to undo", { ms: 1500 }); });

/* --------------------------------------------------------------- settings */
extraSettings.music = () => {
  const toggle = (key, def, label, sub, after) => {
    const input = h("input", { type: "checkbox", checked: store.get(key, def), onchange: () => { store.set(key, input.checked); after && after(input.checked); } });
    return h("label.setting", h("div.grow", h("div", label), sub ? h("div.muted.small", sub) : null), h("span.switch", input, h("i")));
  };
  const select = (key, def, label, opts, conv = (v) => v) => {
    const s = h("select.input", { onchange: () => store.set(key, conv(s.value)) }, opts.map(([v, l]) => h("option", { value: String(v), selected: String(store.get(key, def)) === String(v) }, l)));
    return h("label.field", h("span", label), s);
  };
  const usage = h("span.muted.small", "");
  const analysed = h("div.muted.small", "Waveforms and loudness for every song, ahead of time.");
  import("./analysis.js").then((m) => m.analysisCount()).then((n) => { if (n) analysed.textContent = `${n} songs analysed. Runs one song at a time.`; });
  storageInfo().then((s) => { if (s && s.quota) usage.textContent = `Storage used on this device: ${fmt.bytes(s.usage)} of ${fmt.bytes(s.quota)}.`; });
  const eq = P.getEQ();
  const fxLine = h("div.muted.small", "Off · vocal remover, 8D, bass boost, reverb, key shift, mono, balance");
  import("./effects.js").then((m) => { const s = m.fxSummary(); if (s) fxLine.textContent = s; }).catch(() => {});
  const lbSlot = h("div");
  import("./listenbrainz.js").then((m) => lbSlot.replaceWith(m.lbSettings())).catch(() => {});
  return h("div.stack.music-settings",
    h("h3.settings-h", "FreeMusic"),
    h("div.setting", h("div.grow", h("div", "Equalizer"), h("div.muted.small", eq.enabled ? "On · " + (P.PRESETS[eq.preset] ? P.PRESETS[eq.preset].name : "Custom") : "Off")), btn("tune", "Open", () => openEQ(), "ghost sm")),
    h("div.setting", h("div.grow", h("div", "Audio effects"), fxLine), btn("tune", "Open", () => import("./effects.js").then((m) => m.openEffects()), "ghost sm")),
    toggle("normalize", false, "Volume normalisation", "Evens out loud and quiet songs (free music, your library, downloads).", (on) => P.setNormalize(on)),
    toggle("replayGain", false, "Loudness matching (ReplayGain)", "Measures each song on this device (−14 LUFS) and plays them all at the same loudness. Works for your library and downloads.", (on) => P.setReplayGain(on)),
    toggle("rgTags", true, "Use ReplayGain tags from my files", "Songs already tagged with ReplayGain by a desktop music tool use their stored loudness instead of being measured."),
    select("rgMode", "track", "ReplayGain mode", [["track", "Track (every song equally loud)"], ["album", "Album (keeps an album's quiet and loud songs)"]]),
    toggle("analyzeStreams", false, "Waveforms for streamed songs", "Also measure free Internet Archive songs (downloads each one a second time)."),
    toggle("waveSeek", true, "Waveform seek bar", "Show the song's shape behind the seek bar in Now playing."),
    toggle("smartSpeed", false, "Smart speed for spoken audio", "Shortens silences in audiobooks and downloaded podcast episodes.", (on) => P.setSmartSpeed(on)),
    h("div.setting", h("div.grow", h("div", "Analyse my library"), analysed), btn("equalizer", "Analyse", () => import("./analysis.js").then((m) => m.analyzeLibrary()), "ghost sm")),
    toggle("trimSilence", false, "Skip silence at the start and end of songs", "Uses the waveform measured on this device (library, downloads). Songs not measured yet are measured in the background and trimmed next time."),
    toggle("longResume", true, "Resume long tracks", "Live concerts, DJ mixes and other tracks of 20 minutes or more continue where you stopped."),
    toggle("countSkips", true, "Count skipped songs", "Songs you skip early are counted on this device, for the “Often skipped” smart playlist and Stats."),
    toggle("genreEq", false, "EQ preset by genre", "Picks the equalizer preset from each song's genre (podcasts get the spoken-word preset). Your own EQ comes back for other songs.", (on) => setGenreEq(on)),
    h("div.setting", h("div.grow", h("div", "Genre EQ rules"), h("div.muted.small", "Which genres use which preset.")), btn("tune", "Edit", () => editGenreEq(), "ghost sm")),
    (() => {
      const cur = P.volumeCap();
      const s = h("select.input", { onchange: () => { P.setVolumeCap(+s.value); toast(+s.value < 1 ? `Volume limited to ${Math.round(+s.value * 100)} %.` : "Volume limit off."); } },
        [[1, "No limit"], [0.9, "90 %"], [0.8, "80 %"], [0.7, "70 %"], [0.6, "60 %"], [0.5, "50 %"], [0.4, "40 %"]].map(([v, l]) => h("option", { value: String(v), selected: Math.abs(cur - v) < 0.001 }, l)));
      return h("label.field", h("span", "Volume limit (protects your hearing, e.g. for children)"), s);
    })(),
    canChooseOutput() ? h("div.setting", h("div.grow", h("div", "Audio output"), h("div.muted.small", outputName() || "System default")), btn("devices", "Choose", () => chooseOutput(), "ghost sm")) : null,
    toggle("smartShuffle", true, "Smart shuffle", "Shuffle plays liked songs a little sooner, avoids repeats and the same artist twice in a row."),
    select("fade", 0, "Crossfade between songs", [[0, "Off (gapless)"], [2, "2 seconds"], [4, "4 seconds"], [6, "6 seconds"], [8, "8 seconds"], [12, "12 seconds"]], Number),
    select("quality", "high", "Internet Archive audio quality", [["high", "High (VBR MP3, best available)"], ["standard", "Standard (128 kbps)"], ["saver", "Data saver (64 kbps when available)"]]),
    toggle("autoSkip", true, "Skip broken radio stations", "When a station can't be reached, move on to the next one in the list."),
    toggle("lyricsOnline", false, "Look up lyrics online for your own songs", "Sends the artist and title of songs from your library to the free lyrics service. Off: you're asked each time."),
    toggle("screensaver", false, "Ambient screensaver", "Show big artwork and lyrics after a few idle minutes while playing (always on for TVs)."),
    location.protocol === "https:" ? toggle("showInsecure", false, "Show HTTP-only stations", "Some stations only stream over insecure HTTP. Browsers usually block them on secure pages.") : null,
    lbSlot,
    usage,
    h("div.row.wrap",
      btn("folder", "Storage", () => go("#/storage"), "ghost sm"),
      btn("download", "Downloads", () => go("#/downloads"), "ghost sm"),
      btn("upload", "Import stations", () => import("./radio.js").then((m) => m.importStations()), "ghost sm"),
      btn("history", "Clear history", async () => {
        if (await confirmDialog("Clear listening history?", "Recently played songs, stations and searches will be forgotten. (Stats have their own reset on the Stats page.)", "Clear", true)) { history.clear(); toast("History cleared."); }
      }, "ghost sm"),
      btn("lyrics", "Clear lyrics cache", async () => { await (await import("./storage.js")).clearLyricsCache(); toast("Lyrics cache cleared (lyrics you timed yourself are kept)."); }, "ghost sm"),
      btn("delete", "Clear library", async () => {
        if (await confirmDialog("Remove all your songs?", "Every song, folder link and cover in your FreeMusic library is removed from this browser. Your original files aren't touched. Playlists and liked songs stay, but local songs in them won't play.", "Remove everything", true)) {
          await clearLibrary(); toast("Library cleared.");
        }
      }, "danger sm")));
};
