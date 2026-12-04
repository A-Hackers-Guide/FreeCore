// FreeMusic: live radio, podcasts, audiobooks, free legal music, your own
// library, lyrics and an equalizer. Entry point: shell, routes, shortcuts,
// settings, device adaptations (car / TV / gamepad / mini player) and the
// OS integrations (file handlers, share target, app badge).
import { h, shell, makeRouter, boot, shortcut, extraSettings, $, confirmDialog, toast, fmt, iconBtn, menu, device, gamepadMap } from "../core/core.js";
import * as P from "./player.js";
import { store, history, on, hashStr } from "./store.js";
import { homePage, searchPage, archiveAlbumPage, archiveCollectionPage, playlistsPage, playlistPage, likedPage } from "./views.js";
import { radioPage, radioTagPage, radioCountryPage, radioLanguagePage, stationPage, importStations } from "./radio.js";
import { libraryPage, localAlbumPage, artistPage } from "./libview.js";
import { buildDock, nowPage, openEQ } from "./nowplaying.js";
import { toggleLike, emptyState, go, btn } from "./ui.js";
import { clearLibrary, storageInfo, loadLibrary, backfillDurations, importPlaylistFile, importFiles } from "./library.js";
import { podcastsPage, podcastPage, refreshSubs, updateBadge } from "./podcasts.js";
import { booksPage, bookPage, bookmarkNow } from "./books.js";
import { downloadsPage } from "./downloads.js";
import { statsPage, historyPage } from "./stats.js";
import { smartPage } from "./smart.js";
import { carPage, watchForCar, voiceAction } from "./car.js";
import { alarmPage, arm as armAlarm } from "./alarm.js";
import { openKaraoke, openAmbient, startAmbientIdle } from "./karaoke.js";
import { canPiP, openPiP } from "./pip.js";
import { isAudioFile } from "./tags.js";
import { concertsPage, bandPage } from "./concerts.js";
import { classicalPage, composerPage } from "./classical.js";
import { soundsPage } from "./ambience.js";
import { toolsPage } from "./tools.js";
import { djPage } from "./dj.js";
import { listenBrainzPage, lbSettings } from "./listenbrainz.js";
import { duplicatesPage, startWatching } from "./libtools.js";
import { openEffects, fxSummary } from "./effects.js";
import { discoverPage, moodPage, genrePage, mixPage } from "./discover.js";
import { radioMapPage } from "./radiomap.js";
import { heardPage } from "./nowonair.js";
import { sharedPage } from "./share.js";
import { partyPage } from "./party.js";
import { studioPage } from "./studio.js";
import { storagePage, clearLyricsCache } from "./storage.js";
import { analyzeLibrary, analysisCount } from "./analysis.js";
import { recapPage, recapReminder } from "./wrapped.js";
import { recordingsPage } from "./radiorec.js";
import { quizPage } from "./quiz.js";
import { startTour } from "./app-tour.js";
import "./peq.js";
import "./chapters.js";
import "./commands.js";
import "./resume.js";
import "./skips.js";
import "./trim.js";
import "./remote.js";
import { setGenreEq, editGenreEq } from "./genreeq.js";
import { chooseOutput, canChooseOutput, outputName } from "./output.js";

// Secondary destinations: side nav on big screens, the ☰ menu on phones.
const MORE = [
  { href: "#/discover", label: "Discover", icon: "star" },
  { href: "#/radio/map", label: "Radio map", icon: "map" },
  { href: "#/concerts", label: "Live concerts", icon: "record" },
  { href: "#/classical", label: "Classical", icon: "album" },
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
  .add("/radio", (p, q) => radioPage(q))
  .add("/radio/map", () => radioMapPage())
  .add("/radio/tag/:tag", (p) => radioTagPage(p))
  .add("/radio/country/:code", (p) => radioCountryPage(p))
  .add("/radio/language/:lang", (p) => radioLanguagePage(p))
  .add("/radio/station/:id", (p) => stationPage(p))
  .add("/search", (p, q) => searchPage(q))
  .add("/library", () => libraryPage({ tab: "songs" }))
  .add("/library/duplicates", () => duplicatesPage())
  .add("/library/:tab", (p, q) => libraryPage({ ...p, q }))
  .add("/album/:id", (p) => archiveAlbumPage(p))
  .add("/archive/:shelf", (p, q) => archiveCollectionPage(p, q))
  .add("/local-album/:key", (p) => localAlbumPage(p))
  .add("/artist/:name", (p) => artistPage(p))
  .add("/playlists", () => playlistsPage())
  .add("/playlist/:id", (p) => playlistPage(p))
  .add("/smart/:id", (p) => smartPage(p))
  .add("/liked", () => likedPage())
  .add("/podcasts", (p, q) => podcastsPage(q))
  .add("/podcast/:id", (p, q) => podcastPage(p, q))
  .add("/books", (p, q) => booksPage(q))
  .add("/book/:id", (p) => bookPage(p))
  .add("/downloads", () => downloadsPage())
  .add("/stats", (p, q) => statsPage(q))
  .add("/history", () => historyPage())
  .add("/car", () => carPage())
  .add("/alarm", () => alarmPage())
  .add("/now", (p, q) => nowPage(q))
  .add("/concerts", (p, q) => concertsPage(q))
  .add("/concerts/band/:id", (p, q) => bandPage(p, q))
  .add("/classical", (p, q) => classicalPage(q))
  .add("/composer/:id", (p) => composerPage(p))
  .add("/sounds", (p, q) => soundsPage(q))
  .add("/tools", (p, q) => toolsPage(q))
  .add("/dj", () => djPage())
  .add("/listenbrainz", (p, q) => listenBrainzPage(q))
  .add("/discover", (p, q) => discoverPage(q))
  .add("/discover/mood/:id", (p) => moodPage(p))
  .add("/discover/genre/:id", (p) => genrePage(p))
  .add("/discover/mix/:id", (p) => mixPage(p))
  .add("/heard", () => heardPage())
  .add("/shared", (p, q) => sharedPage(q))
  .add("/party", () => partyPage())
  .add("/studio", (p, q) => studioPage(q))
  .add("/storage", () => storagePage())
  .add("/recap", (p, q) => recapPage(q))
  .add("/recordings", () => recordingsPage())
  .add("/quiz", () => quizPage());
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
startWatching(); // quiet re-scans of linked folders that still have permission

/* ------------------------------------------------- device adaptations */
// Phones turned sideways while playing: offer car mode (once per session).
const carCheck = watchForCar();
on("state", () => carCheck());
// TVs (and anyone who turns it on): ambient screensaver after idle time.
startAmbientIdle();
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
  if (k === "MediaPlayPause") { e.preventDefault(); P.toggle(); }
  else if (k === "MediaPlay") { e.preventDefault(); P.play(); }
  else if (k === "MediaPause" || k === "MediaStop") { e.preventDefault(); P.pause(); }
  else if (k === "MediaTrackNext" || k === "MediaFastForward") { e.preventDefault(); P.next(); }
  else if (k === "MediaTrackPrevious" || k === "MediaRewind") { e.preventDefault(); P.prev(); }
});

/* ------------------------------------------------ alarms, podcasts, badge */
armAlarm();
updateBadge();
setTimeout(() => refreshSubs(), 6000); // check subscriptions for new episodes
setTimeout(() => recapReminder().catch(() => {}), 9000);
// First visit: a short tour of the main tabs (once; "Show the tour again" in Ctrl+K).
setTimeout(() => startTour(false), 1500); // "your November recap is ready" (once a month)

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
  analysisCount().then((n) => { if (n) analysed.textContent = `${n} songs analysed. Runs one song at a time.`; });
  storageInfo().then((s) => { if (s && s.quota) usage.textContent = `Storage used on this device: ${fmt.bytes(s.usage)} of ${fmt.bytes(s.quota)}.`; });
  const eq = P.getEQ();
  return h("div.stack.music-settings",
    h("h3.settings-h", "FreeMusic"),
    h("div.setting", h("div.grow", h("div", "Equalizer"), h("div.muted.small", eq.enabled ? "On · " + (P.PRESETS[eq.preset] ? P.PRESETS[eq.preset].name : "Custom") : "Off")), btn("tune", "Open", () => openEQ(), "ghost sm")),
    h("div.setting", h("div.grow", h("div", "Audio effects"), h("div.muted.small", fxSummary() || "Off · vocal remover, 8D, bass boost, reverb, key shift, mono, balance")), btn("tune", "Open", () => openEffects(), "ghost sm")),
    toggle("normalize", false, "Volume normalisation", "Evens out loud and quiet songs (free music, your library, downloads).", (on) => P.setNormalize(on)),
    toggle("replayGain", false, "Loudness matching (ReplayGain)", "Measures each song on this device (−14 LUFS) and plays them all at the same loudness. Works for your library and downloads.", (on) => P.setReplayGain(on)),
    toggle("rgTags", true, "Use ReplayGain tags from my files", "Songs already tagged with ReplayGain by a desktop music tool use their stored loudness instead of being measured."),
    select("rgMode", "track", "ReplayGain mode", [["track", "Track (every song equally loud)"], ["album", "Album (keeps an album's quiet and loud songs)"]]),
    toggle("analyzeStreams", false, "Waveforms for streamed songs", "Also measure free Internet Archive songs (downloads each one a second time)."),
    toggle("waveSeek", true, "Waveform seek bar", "Show the song's shape behind the seek bar in Now playing."),
    toggle("smartSpeed", false, "Smart speed for spoken audio", "Shortens silences in audiobooks and downloaded podcast episodes.", (on) => P.setSmartSpeed(on)),
    h("div.setting", h("div.grow", h("div", "Analyse my library"), analysed), btn("equalizer", "Analyse", () => analyzeLibrary(), "ghost sm")),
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
    toggle("screensaver", false, "Ambient screensaver", "Show big artwork and lyrics after a few idle minutes while playing (always on for TVs)."),
    location.protocol === "https:" ? toggle("showInsecure", false, "Show HTTP-only stations", "Some stations only stream over insecure HTTP. Browsers usually block them on secure pages.") : null,
    lbSettings(),
    usage,
    h("div.row.wrap",
      btn("folder", "Storage", () => go("#/storage"), "ghost sm"),
      btn("download", "Downloads", () => go("#/downloads"), "ghost sm"),
      btn("upload", "Import stations", () => importStations(), "ghost sm"),
      btn("history", "Clear history", async () => {
        if (await confirmDialog("Clear listening history?", "Recently played songs, stations and searches will be forgotten. (Stats have their own reset on the Stats page.)", "Clear", true)) { history.clear(); toast("History cleared."); }
      }, "ghost sm"),
      btn("lyrics", "Clear lyrics cache", async () => { await clearLyricsCache(); toast("Lyrics cache cleared (lyrics you timed yourself are kept)."); }, "ghost sm"),
      btn("delete", "Clear library", async () => {
        if (await confirmDialog("Remove all your songs?", "Every song, folder link and cover in your FreeMusic library is removed from this browser. Your original files aren't touched. Playlists and liked songs stay, but local songs in them won't play.", "Remove everything", true)) {
          await clearLibrary(); toast("Library cleared.");
        }
      }, "danger sm")));
};
