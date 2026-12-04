// Every FreeMusic screen and main action in the suite command palette
// (Ctrl/Cmd+K, or Settings → Search actions). Search commands use whatever
// else you typed: "radio jazz" → search stations for "jazz".
import { registerCommand, toast, pickFiles, shareOrCopy, sendToMessenger } from "../core/core.js";
import * as P from "./player.js";
import { isSpoken, isStream, hrefFor, store } from "./store.js";
import { toggleLike, go, sendTrack } from "./ui.js";
import { openEQ, saveToNotes } from "./nowplaying.js";
import { openKaraoke, openAmbient } from "./karaoke.js";
import { canPiP, openPiP } from "./pip.js";
import { startRadio } from "./radiofrom.js";
import { bookmarkNow } from "./books.js";
import { listenTarget } from "./msgcard.js";
import { importFiles, addFolder } from "./library.js";
import { importStations } from "./radio.js";
import { openEffects, setFx, getFx, resetFx } from "./effects.js";
import { chaptersSheet } from "./chapters.js";
import { toggleAmbience, focusToggle, focusReset } from "./ambience.js";
import { metronomeToggle, detectBPM } from "./tools.js";
import { findMissingCovers } from "./info.js";
import { rescanAll } from "./libtools.js";
import { MOODS, GENRE_INFO, playMix } from "./discover.js";
import { setRating } from "./ratings.js";
import { VIZ_STYLES } from "./nowplaying.js";
import { voiceAction } from "./car.js";
import { analyzeLibrary } from "./analysis.js";
import { importPlaylistFile } from "./library.js";
import { isRinging as alarmRinging } from "./alarm.js";

// What's left of the typed text once the command's own words are removed.
function rest(input, cmd) {
  const own = new Set([cmd.label, ...(cmd.keywords || [])].join(" ").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  return String(input || "").split(/\s+/).filter((w) => w && !own.has(w.toLowerCase())).join(" ").trim();
}
const cmds = [];
const add = (c) => { cmds.push(c); registerCommand({ ...c, id: "music:" + c.id, run: (input) => c.run(input, c) }); };
const need = (fn) => () => { if (!P.player.current) return toast("Nothing is playing."); fn(); };

/* ---------------------------------------------------------------- screens */
const SCREENS = [
  ["home", "Home", "#/", "home", ["start", "main"]],
  ["radio", "Radio", "#/radio", "radio", ["stations", "live"]],
  ["podcasts", "Podcasts", "#/podcasts", "podcast", ["episodes", "shows"]],
  ["search", "Search", "#/search", "search", ["find"]],
  ["library", "Your library: songs", "#/library/songs", "library", ["music", "local", "files"]],
  ["albums", "Your library: albums", "#/library/albums", "album", []],
  ["artists", "Your library: artists", "#/library/artists", "person", []],
  ["folders", "Your library: folders", "#/library/folders", "folder", ["watch", "rescan"]],
  ["duplicates", "Find duplicate songs", "#/library/duplicates", "album", ["library", "clean", "dupes"]],
  ["books", "Audiobooks", "#/books", "bookmark", ["librivox"]],
  ["playlists", "Playlists", "#/playlists", "playlist", []],
  ["liked", "Liked songs", "#/liked", "heart", ["favourites", "favorites"]],
  ["downloads", "Downloads", "#/downloads", "download", ["offline"]],
  ["history", "Play history", "#/history", "history", ["recent"]],
  ["stats", "Stats & year in review", "#/stats", "equalizer", ["wrapped"]],
  ["now", "Now playing", "#/now", "music", ["player", "lyrics"]],
  ["queue", "Open the queue", "#/now?tab=queue", "queue", ["up next"]],
  ["car", "Car mode", "#/car", "car", ["drive", "driving"]],
  ["alarm", "Alarm clock", "#/alarm", "timer", ["wake"]],
  ["concerts", "Live concerts", "#/concerts", "record", ["etree", "live music archive", "bootleg", "shows", "grateful dead"]],
  ["concerts-today", "Concerts on this day", "#/concerts?tab=today", "record", ["live", "anniversary"]],
  ["concerts-years", "Concerts by year", "#/concerts?tab=years", "record", ["live"]],
  ["classical", "Classical music", "#/classical", "album", ["musopen", "composers", "baroque", "symphony"]],
  ["sounds", "Sleep sounds", "#/sounds", "sleep", ["noise", "rain", "ocean", "fan", "white noise", "binaural", "ambient"]],
  ["focus", "Focus timer (Pomodoro)", "#/sounds?tab=focus", "timer", ["pomodoro", "work", "study"]],
  ["tuner", "Tuner", "#/tools?tab=tuner", "mic", ["guitar", "tune", "pitch"]],
  ["metronome", "Metronome", "#/tools?tab=metronome", "timer", ["tempo", "click", "beat"]],
  ["bpm", "Song BPM", "#/tools?tab=bpm", "equalizer", ["tempo", "beats per minute"]],
  ["dj", "Party mode (DJ decks)", "#/dj", "equalizer", ["dj", "party", "crossfade", "mix", "decks"]],
  ["listenbrainz", "ListenBrainz stats", "#/listenbrainz", "history", ["scrobble", "scrobbling"]],
  ["discover", "Discover: made for you", "#/discover", "star", ["daily mix", "recommendations", "for you", "forgotten"]],
  ["moods", "Discover: moods & activities", "#/discover?tab=moods", "star", ["mood", "activity", "workout", "focus", "chill"]],
  ["genres", "Discover: genre explorer", "#/discover?tab=genres", "star", ["genre", "styles", "explore"]],
  ["onthisday", "Discover: on this day in music", "#/discover?tab=today", "history", ["anniversary", "wikipedia", "today"]],
  ["newuploads", "Discover: new free uploads", "#/discover?tab=new", "upload", ["netlabel", "new", "fresh", "latest"]],
  ["radiomap", "Radio map", "#/radio/map", "map", ["world", "globe", "stations near", "openstreetmap"]],
  ["heard", "Heard on the radio", "#/heard", "radio", ["now playing", "song log", "icy", "what was that song"]],
  ["files", "Your library: files & folders", "#/library/files", "folder", ["browse", "file browser", "tree"]],
  ["party", "Party queue (friends add songs)", "#/party", "devices", ["party", "guests", "webrtc", "collaborative", "jam"]],
  ["studio", "Studio: multitrack recorder", "#/studio?tab=recorder", "record", ["record", "mixer", "multitrack", "daw", "wav"]],
  ["drums", "Studio: drum machine", "#/studio?tab=drums", "record", ["beat", "sequencer", "808", "drum"]],
  ["synth", "Studio: synth keyboard", "#/studio?tab=synth", "keyboard", ["piano", "synthesizer", "midi", "keys"]],
  ["storage", "Storage manager", "#/storage", "folder", ["space", "disk", "clear", "cache", "persist"]],
  ["recap", "Your recap (month / year in music)", "#/recap", "star", ["wrapped", "year in review", "top artists", "listening clock", "replay"]],
  ["recordings", "Radio recordings", "#/recordings", "record", ["record", "recorder", "tape", "saved radio"]],
  ["genres-lib", "Your library: genres", "#/library/genres", "album", ["genre", "browse"]],
  ["decades", "Your library: decades", "#/library/decades", "album", ["years", "80s", "90s", "era", "browse"]],
  ["keychords", "Key & chords of this song", "#/tools?tab=key", "tune", ["key", "chords", "camelot", "harmonic", "detect"]],
  ["quiz", "Music quiz (guess the song)", "#/quiz", "music", ["game", "guess", "trivia", "name that tune", "clip"]],
];
for (const [id, label, href, icon, keywords] of SCREENS) add({ id: "go:" + id, label, icon, hint: "Go to", keywords: ["open", ...keywords], run: () => go(href) });

/* --------------------------------------------------------------- playback */
add({ id: "toggle", label: "Play / pause", icon: "play", key: "Space", keywords: ["resume", "stop"], run: () => P.toggle() });
add({ id: "next", label: "Next song", icon: "next", key: "Shift+→", keywords: ["skip"], run: () => P.next() });
add({ id: "prev", label: "Previous song", icon: "prev", key: "Shift+←", keywords: ["back"], run: () => P.prev() });
add({ id: "to-notes", label: "Save lyrics & notes of what's playing to FreeNotes", icon: "note", keywords: ["notes", "lyrics", "save", "text"],
  when: () => !!P.player.current && !isStream(P.player.current), run: need(() => saveToNotes(P.player.current)) });
add({ id: "like", label: "Like / unlike what's playing", icon: "heart", key: "L", keywords: ["favourite", "love"], run: need(() => toggleLike(P.player.current)) });
add({ id: "shuffle", label: "Shuffle on / off", icon: "shuffle", key: "S", run: () => { P.setShuffle(!P.player.shuffle); toast(P.player.shuffle ? "Shuffle on" : "Shuffle off"); } });
add({ id: "repeat", label: "Repeat: off / all / one", icon: "repeat", key: "R", run: () => { const r = P.cycleRepeat(); toast(r === "off" ? "Repeat off" : r === "all" ? "Repeat all" : "Repeat one"); } });
add({ id: "mute", label: "Mute / unmute", icon: "volumeOff", key: "M", run: () => toast(P.toggleMute() ? "Muted" : "Sound on") });
add({ id: "back30", label: "Back 15 seconds", icon: "replay10", key: "J", keywords: ["rewind"], run: () => P.seekBy(-15) });
add({ id: "fwd30", label: "Forward 30 seconds", icon: "forward10", key: ";", keywords: ["skip ahead"], run: () => P.seekBy(30) });
add({ id: "clearqueue", label: "Clear the queue", icon: "delete", keywords: ["up next", "empty"], run: () => { P.clearQueue(); toast("Queue cleared."); } });
for (const m of [15, 30, 60]) add({ id: "sleep" + m, label: `Sleep timer: ${m} minutes`, icon: "sleep", keywords: ["stop", "night", "timer"], run: () => { P.setSleep(m); toast(`Playback will stop in ${m} minutes.`); } });
add({ id: "sleepend", label: "Sleep timer: end of this song", icon: "sleep", keywords: ["stop", "night", "timer", "episode", "chapter"], run: () => { P.setSleep("track"); toast("Playback will stop at the end of this one."); } });
add({ id: "sleepoff", label: "Sleep timer off", icon: "close", keywords: ["cancel", "timer"], run: () => { P.setSleep(null); toast("Sleep timer off."); } });
add({ id: "radiofrom", label: "Start radio from this song", icon: "radio", keywords: ["similar", "mix"], run: need(() => startRadio(P.player.current)) });
add({ id: "bookmark", label: "Bookmark this spot", icon: "bookmark", key: "B", keywords: ["podcast", "audiobook"], run: need(() => bookmarkNow()) });
add({ id: "chapters", label: "Chapters of this episode", icon: "listView", keywords: ["podcast", "audiobook", "chapter marks"], run: need(() => chaptersSheet()) });
add({ id: "share", label: "Share what's playing", icon: "share", run: need(() => { const t = P.player.current, href = hrefFor(t); shareOrCopy({ title: t.title, text: `${t.title}${t.artist ? " · " + t.artist : ""}`, url: href ? location.origin + location.pathname + href : "" }); }) });
// A FreeMessenger card (msgcard.js); your own files have none (the toast explains). In pick mode it goes back to the chat.
add({ id: "messenger", label: "Send what's playing in FreeMessenger", icon: "chat", keywords: ["message", "text", "friend", "chat", "card", "station", "song"], run: need(() => sendTrack(P.player.current)) });
// Listen along, live, in a chat (listenalong.js): online albums and stations only.
add({ id: "listenalong", label: "Listen along in a chat", icon: "devices", keywords: ["listen", "together", "sync", "live", "friend", "chat", "party"], when: () => listenTarget(P.player.current) != null, run: () => import("./listenalong.js").then((m) => m.startListenAlong()) });

add({ id: "note", label: "Add / edit a note for this song", icon: "edit", keywords: ["notes", "memo", "comment", "chords"], run: need(() => import("./notes.js").then((m) => m.editNote(P.player.current))) });
add({ id: "resetcount", label: "Reset this song's play count", icon: "history", keywords: ["plays", "most played", "zero"], run: need(() => import("./notes.js").then((m) => { m.resetPlayCount([P.player.current.id]); toast("Play count reset."); })) });
add({ id: "tour", label: "Show the FreeMusic tour again", icon: "info", keywords: ["help", "onboarding", "intro", "welcome", "guide"], run: () => import("./app-tour.js").then((m) => m.startTour(true)) });

/* ------------------------------------------------------------------ views */
add({ id: "lyrics", label: "Full-screen lyrics", icon: "lyrics", key: "F", keywords: ["karaoke", "sing"], run: need(() => openKaraoke()) });
add({ id: "ambient", label: "Ambient view / screensaver", icon: "tv", keywords: ["tv", "art", "clock"], run: () => openAmbient() });
add({ id: "pip", label: "Mini player window", icon: "pip", key: "P", keywords: ["picture in picture", "float"], run: () => (canPiP() ? openPiP() : toast("This browser can't open a mini player window.")) });

/* ------------------------------------------------------------- sound */
add({ id: "eq", label: "Equalizer", icon: "tune", key: "E", keywords: ["bass", "treble", "eq"], run: () => openEQ() });
add({ id: "fx", label: "Audio effects", icon: "tune", keywords: ["reverb", "8d", "karaoke", "vocal remover", "key", "pitch", "mono", "balance"], run: () => openEffects() });
const fxToggle = (id, key, label, keywords) => add({ id: "fx:" + id, label, icon: "tune", keywords: ["effect", ...keywords], run: () => { const on = !getFx()[key]; setFx({ [key]: on }); toast(`${label.replace(/ on \/ off$/, "")} ${on ? "on" : "off"}.`); } });
fxToggle("vocal", "vocal", "Vocal remover on / off", ["karaoke", "instrumental", "remove vocals"]);
fxToggle("8d", "eightD", "8D audio on / off", ["spatial", "pan", "headphones"]);
fxToggle("mono", "mono", "Mono on / off", ["one ear", "downmix"]);
fxToggle("vinyl", "vinyl", "Vinyl speed on / off", ["pitch", "speed", "turntable"]);
add({ id: "fx:bass", label: "Bass boost on / off", icon: "tune", keywords: ["effect", "low end"], run: () => { const on = !getFx().bass; setFx({ bass: on ? 6 : 0 }); toast(on ? "Bass boost +6 dB." : "Bass boost off."); } });
add({ id: "fx:off", label: "Turn all audio effects off", icon: "close", keywords: ["reset", "effects"], run: () => { resetFx(); toast("Effects off."); } });

/* ---------------------------------------------------------- search */
const searches = [];
const search = (id, label, keywords, hrefOf) => { searches.push({ id, label, keywords, hrefOf }); add({ id: "search:" + id, label, icon: "search", hint: "Or type what to look for, e.g. \"radio jazz\"", keywords, run: (input, c) => go(hrefOf(encodeURIComponent(rest(input, c)))) }); };
// The palette only lists commands whose words you typed, so while it is open
// we offer live "Search … for “what you typed”" entries.
let live = [];
document.addEventListener("input", (e) => {
  const t = e.target;
  if (!t || !t.closest || !t.closest(".palette")) return;
  live.forEach((off) => off()); live = [];
  const q = t.value.trim();
  if (q.length < 2) return;
  for (const s of searches) {
    const what = rest(q, s) || q;
    live.push(registerCommand({ id: "music:find:" + s.id, label: `${s.label} for “${what}”`, icon: "search", keywords: [q], run: () => go(s.hrefOf(encodeURIComponent(what))) }));
  }
}, true);
document.addEventListener("focusin", (e) => { if (e.target && e.target.closest && e.target.closest(".palette") && !e.target.value) { live.forEach((off) => off()); live = []; } }, true);
search("music", "Search music & radio", ["find", "song", "album", "artist"], (q) => "#/search" + (q ? "?q=" + q : ""));
search("radio", "Search radio stations", ["find", "station", "live"], (q) => "#/radio" + (q ? "?q=" + q : ""));
search("archive", "Search free music (Internet Archive)", ["find", "archive", "legal"], (q) => "#/search?in=archive" + (q ? "&q=" + q : ""));
search("podcasts", "Search podcasts", ["find", "show", "episode"], (q) => "#/podcasts" + (q ? "?q=" + q : ""));
search("books", "Search audiobooks", ["find", "librivox", "book"], (q) => "#/books" + (q ? "?q=" + q : ""));
search("bands", "Find a band's live concerts", ["find", "concert", "live", "etree"], (q) => "#/concerts?tab=bands" + (q ? "&q=" + q : ""));
search("venue", "Concerts at a venue", ["find", "venue", "city", "live"], (q) => "#/concerts?tab=venues" + (q ? "&venue=" + q : ""));

/* --------------------------------------------------------- library */
add({ id: "addfiles", label: "Add music files", icon: "upload", keywords: ["import", "library", "mp3", "flac"], run: async () => { const f = await pickFiles({ accept: "audio/*,.mp3,.flac,.ogg,.oga,.opus,.m4a,.aac,.wav,.webm", multiple: true }); if (f.length) importFiles(f); } });
add({ id: "addfolder", label: "Add a music folder", icon: "folder", keywords: ["import", "library", "link"], run: () => addFolder() });
add({ id: "rescan", label: "Re-scan linked folders", icon: "history", keywords: ["refresh", "library", "watch"], run: () => rescanAll() });
add({ id: "covers", label: "Find missing album covers", icon: "album", keywords: ["artwork", "cover art", "musicbrainz"], run: () => findMissingCovers() });
add({ id: "stations", label: "Import radio stations", icon: "upload", keywords: ["m3u", "pls", "json"], run: () => importStations() });

/* ----------------------------------------------------- sleep / focus / tools */
add({ id: "ambience", label: "Sleep sounds on / off", icon: "sleep", keywords: ["noise", "rain", "white noise", "brown noise"], run: () => toggleAmbience() });
add({ id: "focus:toggle", label: "Focus timer: start / pause", icon: "timer", keywords: ["pomodoro", "work"], run: () => { focusToggle(); toast("Focus timer toggled.", { action: "Open", onAction: () => go("#/sounds?tab=focus") }); } });
add({ id: "focus:reset", label: "Focus timer: reset", icon: "history", keywords: ["pomodoro"], run: () => focusReset() });
add({ id: "metronome:toggle", label: "Metronome start / stop", icon: "timer", keywords: ["click", "tempo"], run: () => metronomeToggle() });
add({ id: "bpm:now", label: "Measure the tempo (BPM) of this song", icon: "equalizer", keywords: ["bpm", "tempo", "beats"], run: need(async () => {
  const t = P.player.current;
  if (isStream(t) || isSpoken(t)) return toast("Tempo can only be measured for songs.");
  toast("Measuring tempo…", { ms: 1500 });
  try { const b = await detectBPM(t); toast(b ? `"${t.title}": about ${Math.round(b)} BPM.` : "Couldn't find a steady beat."); } catch (e) { toast(e.message || "Couldn't read this song."); }
}) });

/* ------------------------------------------------------ new in this round */
for (const m of MOODS) add({ id: "mood:" + m.id, label: `Play a ${m.name.toLowerCase()} mix`, icon: "star", hint: "Mood", keywords: ["mood", "mix", "activity", m.id], run: () => playMix(m.q, { label: m.name.toLowerCase() + " mix" }) });
for (const g of GENRE_INFO) add({ id: "genre:" + g.id, label: `Genre: ${g.name}`, icon: "album", hint: "Go to", keywords: ["genre", "explore", "style"], run: () => go("#/discover/genre/" + g.id) });
for (let n = 0; n <= 5; n++) add({ id: "rate" + n, label: n ? `Rate this song ${n} star${n === 1 ? "" : "s"}` : "Remove this song's rating", icon: "star", keywords: ["rating", "stars", String(n)], run: need(() => {
  const t = P.player.current;
  if (t.kind === "radio" || t.kind === "podcast" || t.kind === "book" || t.kind === "url") return toast("Only songs can be rated.");
  setRating(t, n); toast(n ? `Rated "${t.title}" ${"★".repeat(n)}` : "Rating removed.");
}) });
add({ id: "undoqueue", label: "Undo the last queue change", icon: "history", key: "Ctrl+Z", keywords: ["undo", "queue", "restore"], run: () => { const l = P.undoQueue(); toast(l ? "Undone: " + l : "Nothing to undo."); } });
add({ id: "earlierqueues", label: "Bring back an earlier queue", icon: "queue", keywords: ["queue history", "previous queue", "restore"], run: () => go("#/now?tab=queue") });
add({ id: "replaygain", label: "Loudness matching (ReplayGain) on / off", icon: "volume", keywords: ["replaygain", "loudness", "lufs", "normalize", "level"], run: () => { const on = !P.replayGainInfo().on; P.setReplayGain(on); toast(on ? "Loudness matching on." : "Loudness matching off."); } });
add({ id: "analyze", label: "Measure my library (waveforms & loudness)", icon: "equalizer", keywords: ["analyse", "analyze", "replaygain", "waveform"], run: () => analyzeLibrary() });
add({ id: "smartspeed", label: "Smart speed (shorten silences) on / off", icon: "speed", keywords: ["silence", "podcast", "audiobook", "skip"], run: () => { const on = !P.smartSpeedInfo().on; P.setSmartSpeed(on); toast(on ? "Smart speed on for spoken audio." : "Smart speed off."); } });
add({ id: "voiceboost", label: "Voice boost on / off", icon: "mic", keywords: ["podcast", "speech", "clarity", "dialogue"], run: () => { const on = !getFx().voice; setFx({ voice: on }); toast(on ? "Voice boost on (podcasts & audiobooks)." : "Voice boost off."); } });
for (const [id, name] of VIZ_STYLES) add({ id: "viz:" + id, label: `Visualizer style: ${name}`, icon: "equalizer", keywords: ["visualizer", "visualiser", "animation"], run: () => { localStorage.setItem("freemusic.vizStyle", JSON.stringify(id)); toast(`Visualizer: ${name}.`, { action: "Show", onAction: () => go("#/now") }); } });
add({ id: "lyricsedit", label: "Edit / sync the lyrics of this song", icon: "lyrics", keywords: ["lrc", "karaoke", "timing", "tap sync"], run: need(async () => {
  const t = P.player.current;
  if (isStream(t) || isSpoken(t) || t.kind === "url") return toast("Lyrics can only be timed for songs.");
  const [{ openLyricsEditor }, { getLyrics }] = await Promise.all([import("./lrcsync.js"), import("./sources.js")]);
  openLyricsEditor(t, await getLyrics(t).catch(() => null));
}) });
add({ id: "transcript", label: "Show this episode's transcript", icon: "subtitles", keywords: ["podcast", "text", "captions"], run: need(() => {
  const t = P.player.current;
  if (!t.transcript) return toast("This episode has no transcript.");
  import("./transcripts.js").then((m) => m.transcriptSheet(t));
}) });
add({ id: "importlist", label: "Import a playlist or CUE sheet", icon: "upload", keywords: ["m3u", "m3u8", "pls", "xspf", "cue", "playlist"], run: async () => {
  const files = await pickFiles({ accept: ".m3u,.m3u8,.pls,.xspf,.cue,.json", multiple: true });
  for (const f of files) { const p = await importPlaylistFile(f); if (p) go("#/playlist/" + p.id); }
} });
add({ id: "sharequeue", label: "Share the queue as a link", icon: "share", keywords: ["send", "link", "playlist", "friends"], run: () => {
  const q = P.player.queue || [];
  if (!q.length) return toast("The queue is empty.");
  import("./share.js").then((m) => m.sharePlaylist("Queue", q));
} });
add({ id: "voice", label: "Voice command", icon: "mic", key: "V", keywords: ["speak", "say", "voice", "hands free", "assistant"], run: () => voiceAction() });
add({ id: "ringtone", label: "Make a ringtone from this song", icon: "timer", keywords: ["ringtone", "clip", "cut", "trim"], run: need(() => {
  const t = P.player.current;
  if (!(t.kind === "local" || (t.kind === "archive" && t.src))) return toast("Ringtones can be made from your library and free music.");
  import("./ringtone.js").then((m) => m.ringtoneFor(t));
}) });

/* ---------------------------------------------------------- round 5 */
add({ id: "peq", label: "Parametric EQ & headphone correction", icon: "tune", keywords: ["autoeq", "parametric", "headphones", "stereo width", "widener", "eq profile"], run: () => import("./peq.js").then((m) => m.openPEQ()) });
add({ id: "peq:toggle", label: "Parametric EQ on / off", icon: "tune", keywords: ["autoeq", "headphone correction"], run: () => import("./peq.js").then((m) => { const on = !m.peqEnabled(); m.setPeq({ enabled: on }); toast(on ? "Parametric EQ on." : "Parametric EQ off."); }) });
add({ id: "practice", label: "Practice mode (speed, A-B loop, key, click)", icon: "speed", keywords: ["slow down", "loop", "transcribe", "learn", "trainer", "tempo", "pitch"], run: need(() => import("./practice.js").then((m) => m.openPractice())) });
add({ id: "record", label: "Record this radio station", icon: "record", keywords: ["record", "tape", "save radio"], run: need(() => import("./radiorec.js").then((m) => m.recording() ? m.stopRecording() : m.recordStation(P.player.current))) });
add({ id: "songofday", label: "Song of the day card", icon: "share", keywords: ["share", "image", "card", "story"], run: need(() => import("./cards.js").then((m) => m.songOfTheDay(P.player.current))) });
add({ id: "albumshuffle", label: "Album shuffle my library", icon: "album", keywords: ["shuffle albums", "random album"], run: async () => { const [{ libraryTracks }, m] = await Promise.all([import("./library.js"), import("./browse.js")]); const ts = await libraryTracks(); if (!ts.length) return toast("Your library is empty."); m.playAlbumShuffle(ts); } });

/* ---------------------------------------------------------- round 7 */
const lazy = (mod, fn) => (...a) => import(mod).then((m) => m[fn](...a));
const flip = (key, def, on, off, after) => () => { const v = !store.get(key, def); store.set(key, v); if (after) after(v); toast(v ? on : off); };
add({ id: "go:skipped", label: "Often skipped songs", icon: "next", hint: "Go to", keywords: ["skips", "skipped", "smart playlist"], run: () => go("#/smart/skipped") });
add({ id: "jumpto", label: "Jump to a time in this song", icon: "speed", keywords: ["seek", "goto", "position", "minute", "percent"], run: (input, c) => import("./remote.js").then((m) => m.jumpTo(rest(input, c))) });
add({ id: "sleepcustom", label: "Sleep timer: custom minutes", icon: "sleep", keywords: ["stop", "night", "timer"], run: lazy("./nowplaying.js", "customSleep") });
add({ id: "sleepsongs", label: "Sleep timer: after a number of songs", icon: "sleep", keywords: ["stop", "night", "timer", "tracks"], run: lazy("./nowplaying.js", "sleepAfterSongs") });
add({ id: "sleepqueue", label: "Sleep timer: when the queue ends", icon: "sleep", keywords: ["stop", "night", "timer", "end"], run: () => { P.setSleep("queue"); toast("Playback will stop when the queue ends."); } });
add({ id: "sleepmore", label: "Sleep timer: add 10 minutes", icon: "sleep", keywords: ["extend", "snooze", "longer", "timer"], run: () => { const s = P.extendSleep(10); toast(`Playback will stop in ${Math.ceil(s.left / 60000)} minutes.`); } });
for (const [v, l] of [[0, "no fade"], [60, "1 minute"], [300, "5 minutes"]]) add({ id: "sleepfade" + v, label: `Sleep timer fade-out: ${l}`, icon: "volume", keywords: ["sleep", "fade", "timer", "gentle"], run: () => { store.set("sleepFade", v); toast(`Sleep timer fades out over ${l}.`); } });
add({ id: "dedupequeue", label: "Remove repeated songs from the queue", icon: "remove", keywords: ["duplicates", "dupes", "queue", "clean"], run: () => { const n = P.dedupeQueue(); toast(n ? `Removed ${n} repeated song${n === 1 ? "" : "s"}.` : "No repeats in the queue."); } });
add({ id: "lrcfiles", label: "Load .lrc lyric files", icon: "lyrics", keywords: ["lrc", "synced lyrics", "karaoke", "import", "sidecar"], run: lazy("./sidecar.js", "loadLrcFiles") });
add({ id: "exportcsv", label: "Export listening history (CSV)", icon: "download", keywords: ["stats", "history", "spreadsheet", "plays", "backup"], run: () => import("./stats.js").then((m) => m.exportListeningLog("csv")) });
add({ id: "exportjson", label: "Export listening history (JSON)", icon: "download", keywords: ["stats", "history", "plays", "backup"], run: () => import("./stats.js").then((m) => m.exportListeningLog("json")) });
add({ id: "trim", label: "Skip silence at song start / end on / off", icon: "speed", keywords: ["silence", "trim", "gap", "gapless"], run: flip("trimSilence", false, "Silence at the start and end of songs will be skipped.", "Songs play in full again.") });
add({ id: "longresume", label: "Resume long tracks on / off", icon: "history", keywords: ["resume", "concert", "mix", "position"], run: flip("longResume", true, "Long tracks resume where you stopped.", "Long tracks start from the beginning.") });
add({ id: "countskips", label: "Count skipped songs on / off", icon: "next", keywords: ["skips", "stats"], run: flip("countSkips", true, "Skipped songs are counted.", "Skipped songs are no longer counted.") });
add({ id: "genreeq", label: "EQ preset by genre on / off", icon: "tune", keywords: ["equalizer", "auto eq", "genre", "preset"], run: () => import("./genreeq.js").then((m) => { const on = !m.genreEqOn(); m.setGenreEq(on); toast(on ? "EQ follows each song's genre." : "EQ by genre off."); }) });
add({ id: "genreeqedit", label: "Edit EQ presets by genre", icon: "tune", keywords: ["equalizer", "genre", "rules"], run: lazy("./genreeq.js", "editGenreEq") });
add({ id: "output", label: "Choose audio output (speakers / headphones)", icon: "devices", keywords: ["output", "device", "speaker", "headphones", "dac", "hdmi", "sink"], run: lazy("./output.js", "chooseOutput") });
for (const v of [1, 0.8, 0.6]) add({ id: "volcap" + Math.round(v * 100), label: v < 1 ? `Volume limit: ${Math.round(v * 100)} %` : "Volume limit off", icon: "volume", keywords: ["hearing", "max volume", "kids", "limit", "cap"], run: () => { P.setVolumeCap(v); toast(v < 1 ? `Volume limited to ${Math.round(v * 100)} %.` : "Volume limit off."); } });
add({ id: "alarmsnooze", label: "Snooze the alarm", icon: "timer", keywords: ["alarm", "snooze", "later"], when: () => alarmRinging(), run: lazy("./alarm.js", "snoozeAlarm") });
add({ id: "alarmstop", label: "Stop the alarm", icon: "close", keywords: ["alarm", "off", "wake"], when: () => alarmRinging(), run: lazy("./alarm.js", "stopAlarm") });

export const musicCommands = () => cmds.slice();
