// Every FreeMusic screen and main action in the suite command palette
// (Ctrl/Cmd+K, or Settings → Search actions). Search commands use whatever
// else you typed: "radio jazz" → search stations for "jazz".
import { registerCommand, toast, pickFiles, shareOrCopy, sendToMessenger } from "../core/core.js";
import * as P from "./player.js";
import { isSpoken, isStream, hrefFor } from "./store.js";
import { toggleLike, go } from "./ui.js";
import { openEQ } from "./nowplaying.js";
import { openKaraoke, openAmbient } from "./karaoke.js";
import { canPiP, openPiP } from "./pip.js";
import { startRadio } from "./radiofrom.js";
import { bookmarkNow } from "./books.js";
import { importFiles, addFolder } from "./library.js";
import { importStations } from "./radio.js";
import { openEffects, setFx, getFx, resetFx } from "./effects.js";
import { chaptersSheet } from "./chapters.js";
import { toggleAmbience, focusToggle, focusReset } from "./ambience.js";
import { metronomeToggle, detectBPM } from "./tools.js";
import { findMissingCovers } from "./info.js";
import { rescanAll } from "./libtools.js";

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
  ["listenbrainz", "ListenBrainz stats", "#/listenbrainz", "history", ["scrobble", "scrobbling", "last.fm"]],
];
for (const [id, label, href, icon, keywords] of SCREENS) add({ id: "go:" + id, label, icon, hint: "Go to", keywords: ["open", ...keywords], run: () => go(href) });

/* --------------------------------------------------------------- playback */
add({ id: "toggle", label: "Play / pause", icon: "play", key: "Space", keywords: ["resume", "stop"], run: () => P.toggle() });
add({ id: "next", label: "Next song", icon: "next", key: "Shift+→", keywords: ["skip"], run: () => P.next() });
add({ id: "prev", label: "Previous song", icon: "prev", key: "Shift+←", keywords: ["back"], run: () => P.prev() });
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
add({ id: "messenger", label: "Send what's playing in FreeMessenger", icon: "chat", keywords: ["message", "text", "friend"], run: need(() => { const t = P.player.current, href = hrefFor(t); sendToMessenger({ text: `Listening to ${t.title}${t.artist && !isStream(t) ? " · " + t.artist : ""}`, url: href && t.kind !== "local" ? location.origin + location.pathname + href : "" }); }) });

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

export const musicCommands = () => cmds.slice();
