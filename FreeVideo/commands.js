// Command palette (Ctrl+K) entries for FreeVideo: every screen, source and
// action, plus the player's actions while a video is open (registered with
// the player and removed when it closes).
import { registerCommand, toast, shortcutsHelp, promptDialog } from "../core/core.js";
import { S, prefs, nav, profiles, isKids, jfVisible, sourceOK } from "./ctx.js";
import { MISSIONS } from "./sources/nasa.js";
import { TOPICS as LOC_TOPICS } from "./sources/loc.js";
import { TOPICS as WC_TOPICS } from "./sources/commons.js";
import { COLLECTIONS } from "./sources/archive.js";
import { EQ_PRESETS } from "./extras.js";
import { SPEED_PRESETS } from "./learn.js";
import { PLAYER_ACTIONS, keyLabel } from "./keys.js";
import { CHANNELS } from "./channels.js";
import { cardCommand } from "./cards.js";

const go = (path) => () => { location.hash = path; };
let profileOffs = [];

export function registerAppCommands({ keysDialog, importPicked, importFolder, profilesDialog, exportCollections, importCollections, importPlaylist }) {
  const C = (id, label, icon, run, extra = {}) => registerCommand({ id: "video." + id, label, icon, run, ...extra });
  registerCommand(cardCommand()); // "Send this video in FreeMessenger" / "…to chat" on item and watch pages
  // Screens
  C("home", "Home", "home", go("/"), { hint: "FreeVideo", keywords: ["start"] });
  C("browse", "Browse", "movie", go("/browse"), { keywords: ["categories", "films"] });
  C("search", "Search videos", "search", () => { location.hash = "/search"; setTimeout(() => { const i = document.querySelector(".big-search input"); i && i.focus(); }, 60); }, { key: "/" });
  C("library", "My videos", "folder", go("/library"), { keywords: ["local", "files", "library"] });
  C("server", "My media server", "server", go("/server"), { keywords: ["media server", "home server", "library"] });
  C("later", "Watch later", "watchLater", go("/later"));
  C("queue", "Queue: what plays next", "next", go("/queue"), { keywords: ["up next", "play next", "playlist", "auto next"] });
  C("queue.play", "Play my queue", "play", () => { const it = S.queue.list()[0]; if (!it) { toast("Your queue is empty."); return; } location.hash = `/watch/${it.source}/${encodeURIComponent(it.id)}` + (it.ep ? "?ep=" + encodeURIComponent(it.ep) : ""); }, { keywords: ["queue", "start"], when: () => S.queue.size() > 0 });
  C("queue.clear", "Clear my queue", "delete", () => { S.queue.clear(); toast("Queue cleared"); }, { when: () => S.queue.size() > 0 });
  C("continue", "Continue watching (everything in progress)", "replay10", go("/continue"), { keywords: ["resume", "in progress", "unfinished"] });
  C("collections", "Collections", "playlist", go("/collections"), { keywords: ["playlists"] });
  C("downloads", "Downloads (offline)", "download", go("/downloads"));
  C("history", "History", "history", go("/history"));
  C("stats", "Your stats", "timer", go("/stats"), { keywords: ["screen time", "watch time"] });
  C("stream", "Open network stream…", "tv", go("/stream"), { hint: "MP4, WebM, HLS link or M3U playlist", keywords: ["url", "m3u", "m3u8", "hls", "iptv", "live"] });
  C("studio", "Studio: record screen or webcam", "record", go("/studio"), { keywords: ["recorder", "screen recording", "camera", "webcam"] });
  C("classics", "Classics explorer", "movie", go("/classics"), { keywords: ["old films", "decade", "genre", "archive"] });
  C("live", "Live TV", "tv", go("/live"), { keywords: ["channels", "pluto", "guide", "epg", "now playing"] });
  C("live.guide", "Live TV guide", "grid", go("/live?view=guide"), { keywords: ["epg", "schedule", "what's on"] });
  for (const ch of CHANNELS) C("live." + ch.id, "Live channel: " + ch.name, "tv", go("/watch/channel/" + ch.id), { hint: ch.desc, keywords: ["channel", "live"], when: () => !isKids() || !!ch.kids });
  C("shows", "TV shows (your files)", "video", go("/shows"), { keywords: ["series", "episodes", "next up", "seasons"] });
  C("learn", "Learn: documentaries & courses", "book", go("/learn"), { keywords: ["mit", "lectures", "university", "documentary", "kanopy"] });
  C("goal", "Set a weekly watch goal…", "timer", go("/learn"), { keywords: ["goal", "habit"] });
  C("importPlaylist", "Import a playlist file (M3U / XSPF)…", "playlist", () => importPlaylist(), { keywords: ["xspf", "m3u", "playlist file"] });
  C("randomClassic", "Random classic film", "shuffle", go("/classics?random=1"), { keywords: ["surprise", "lucky"] });
  // Round 5: diary, editor, subtitle editor, festival, kids
  C("diary", "Diary: films you've watched", "today", go("/diary"), { keywords: ["letterboxd", "trakt", "log", "watched", "ratings", "reviews"] });
  C("diary.stats", "Diary stats: your year in film", "stats", go("/diary?view=stats"), { keywords: ["year in review", "wrapped", "statistics"] });
  C("diary.reviews", "Your reviews", "edit", go("/diary?view=reviews"), { keywords: ["review", "letterboxd"] });
  C("editor", "Video editor (Studio)", "movie", go("/studio/edit"), { keywords: ["edit", "timeline", "trim", "split", "montage", "transitions", "titles"] });
  C("editor.new", "New video editor project", "add", async () => { const { newProject } = await import("./pages/editor.js"); newProject(); }, { keywords: ["edit", "timeline"] });
  C("subeditor", "Subtitle editor (Studio)", "subtitles", go("/studio/subs"), { keywords: ["srt", "vtt", "captions", "create subtitles", "tap to time"] });
  C("festival", "Festival picks: curated programmes", "star", go("/festival"), { keywords: ["curated", "film festival", "programme", "essays"] });
  C("kidsHome", "Kids corner (big buttons)", "kids", go("/"), { keywords: ["kids", "children"], when: () => isKids() });
  C("smart.inprogress", "Smart collection: In progress", "history", go("/collection/smart:in-progress"), { keywords: ["continue"] });
  C("smart.unwatched", "Smart collection: Unwatched", "watchLater", go("/collection/smart:unwatched"));
  C("smart.short", "Smart collection: Short films (< 20 min)", "timer", go("/collection/smart:short"));
  // Round 9
  C("tonight", "Tonight: pick something to watch", "shuffle", go("/tonight"), { keywords: ["what to watch", "suggest", "recommend", "quiz", "random", "decide"] });
  C("tonight.fit", "What fits my time? (fill the time before bed)", "timer", go("/tonight?mode=fit"), { keywords: ["bedtime", "minutes", "plan", "evening", "time left"] });
  C("groups", "Smart groups of my videos (folders)", "grid", go("/groups?by=folder"), { keywords: ["folders", "next up", "my videos", "auto collections"], when: () => sourceOK("local") });
  C("groups.year", "Smart groups of my videos by year", "today", go("/groups?by=year"), { keywords: ["year", "date", "home movies"], when: () => sourceOK("local") });
  C("groups.length", "Smart groups of my videos by length", "timer", go("/groups?by=length"), { keywords: ["length", "duration", "short", "long"], when: () => sourceOK("local") });
  C("insights", "Watch insights (on this device)", "today", go("/insights"), { keywords: ["stats", "habits", "time of day", "weekday", "wrapped"] });
  C("bookmarks", "All bookmarks", "bookmark", go("/bookmarks"), { keywords: ["moments", "markers", "thumbnails", "saved moments"] });
  C("dl.pause", "Pause the download queue", "pause", async () => { const dl = await import("./downloads.js"); dl.setPaused(true); toast("Download queue paused"); }, { keywords: ["downloads", "queue", "offline"] });
  C("dl.resume", "Resume the download queue", "play", async () => { const dl = await import("./downloads.js"); dl.setPaused(false); toast("Downloads resumed"); }, { keywords: ["downloads", "queue", "offline"] });
  C("profile.sources", "Choose which sources a profile can use…", "lock", () => profilesDialog(), { keywords: ["kids", "parental", "allow", "block", "safe"], when: () => !isKids() });
  // Sources
  C("src.archive", "Source: Internet Archive films & TV", "movie", go("/search?src=archive"), { keywords: ["archive.org", "public domain"] });
  for (const c of COLLECTIONS) C("src.archive." + c.id, "Internet Archive: " + c.title, "movie", go("/browse/" + c.id));
  C("src.nasa", "Source: NASA videos", "rocket", go("/search?src=nasa"), { keywords: ["space"] });
  for (const m of MISSIONS) C("src.nasa." + m.id, "NASA mission: " + m.title, "rocket", go("/browse/nasa/" + m.id), { keywords: ["space", "mission"] });
  C("src.commons", "Source: Wikimedia Commons", "globe", go("/search?src=commons"));
  for (const t of WC_TOPICS) C("src.commons." + t.id, "Wikimedia Commons: " + t.title, "globe", go("/browse/commons/" + t.id), { keywords: ["commons", "free license"], when: () => !isKids() || !!t.kids || ["animation", "nature", "space", "science"].includes(t.id) });
  C("src.peertube", "Source: PeerTube", "video", go("/search?src=peertube"));
  C("src.loc", "Source: Library of Congress films", "library", go("/search?src=loc"), { keywords: ["loc", "national screening room"] });
  for (const t of LOC_TOPICS) C("src.loc." + t.id, "Library of Congress: " + t.title, "library", go("/browse/loc/" + t.id));
  C("src.local", "Source: My videos", "folder", go("/search?src=local"));
  C("src.jellyfin", "Source: My media server", "server", () => { location.hash = jfVisible() ? "/search?src=jellyfin" : "/server"; });
  C("src.stream", "Source: Network streams & playlists", "tv", go("/stream"));
  // Actions
  C("addVideos", "Add videos from this device…", "add", () => importPicked(), { keywords: ["import", "open file"] });
  C("addFolder", "Add a folder of videos…", "folder", () => importFolder());
  C("openLink", "Play a link…", "link", async () => { const u = await promptDialog("Play a link", { label: "MP4, WebM or HLS (.m3u8) link, or an M3U playlist", type: "url", okLabel: "Play" }); if (u && u.trim()) { const { openLink } = await import("./pages/stream.js"); openLink(u); } }, { keywords: ["url", "stream", "m3u8"] });
  C("newCollection", "New collection…", "playlistAdd", async () => { const n = await promptDialog("New collection", { label: "Name", okLabel: "Create" }); if (n && n.trim()) { const p = S.playlists.create(n.trim()); location.hash = "/collection/" + p.id; } }, { keywords: ["playlist"] });
  C("importCollections", "Import collections (JSON)…", "upload", () => importCollections());
  C("exportCollections", "Export collections (JSON)", "download", () => exportCollections());
  C("profiles", "Switch profile…", "kids", () => profilesDialog(), { keywords: ["who's watching", "user", "kids"] });
  C("recordScreen", "Record the screen", "record", go("/studio"), { keywords: ["capture"] });
  C("recordCam", "Record from the webcam", "camera", go("/studio"));
  C("keys", "Change player keys…", "keyboard", () => keysDialog(), { keywords: ["shortcuts", "remap", "keyboard"] });
  C("shortcuts", "Keyboard shortcuts", "keyboard", () => shortcutsHelp(), { key: "?" });
  const toggle = (id, key, label, icon) => C("pref." + id, label, icon, () => { const v = !prefs.get(key); prefs.set(key, v); toast(label.replace(/^Toggle /, "") + (v ? ": on" : ": off")); });
  toggle("mini", "miniPlayer", "Toggle mini-player", "pip");
  toggle("autoplay", "autoplayNext", "Toggle autoplay next episode", "next");
  toggle("autopip", "autoPiP", "Toggle automatic picture-in-picture on tab switch", "pip");
  toggle("datasaver", "dataSaver", "Toggle data saver", "speed");
  toggle("ambient", "ambient", "Toggle ambient glow", "contrast");
  toggle("smartdl", "smartDownloads", "Toggle smart downloads", "download");
  toggle("heropreview", "heroPreview", "Toggle home page previews", "movie");
  toggle("rememberSpeed", "rememberSpeed", "Toggle remembering each video's speed", "speed");
  toggle("skipSilence", "skipSilence", "Toggle skip silence (lectures)", "speed");
  toggle("mono", "mono", "Toggle mono audio", "volume");
  registerProfileCommands(profilesDialog);
  addEventListener("fv:profile", () => registerProfileCommands(profilesDialog));
}

function registerProfileCommands(profilesDialog) {
  profileOffs.forEach((f) => f()); profileOffs = [];
  const cur = profiles.current();
  for (const p of profiles.list()) {
    if (p.id === cur.id) continue;
    profileOffs.push(registerCommand({ id: "video.profile." + p.id, label: "Switch to profile: " + p.name, icon: p.kids ? "kids" : "devices",
      run: () => { if (isKids() && cur.pin) profilesDialog(); else profiles.switchTo(p.id); } }));
  }
}

// Player commands, live while `player` exists.
export function registerPlayerCommands(player) {
  const offs = [];
  const P = (id, label, icon, run, extra = {}) => offs.push(registerCommand({ id: "video.player." + id, label, icon, hint: "Player", run: () => { if (player.destroyed) return; run(player); player.poke && player.poke(); }, ...extra }));
  const icons = { toggle: "play", toggleK: "play", back10: "replay10", fwd10: "forward10", back5: "replay10", fwd5: "forward10", volUp: "volume", volDown: "volume", prevChapter: "prev", nextChapter: "next",
    framePrev: "prev", frameNext: "next", start: "replay10", end: "next", fullscreen: "fullscreen", mute: "volume", subs: "subtitles", subEarlier: "subtitles", subLater: "subtitles", ab: "repeat",
    intro: "next", screenshot: "photo", menu: "settings", pip: "pip", theater: "tv", next: "next", prev: "prev", slower: "speed", faster: "speed", audioOnly: "music", note: "edit", live: "tv", party: "devices", clip: "movie",
    chUp: "next", chDown: "prev", stats: "info", ambient: "contrast", subSync: "subtitles", companion: "pip",
    bookmark: "bookmark", burst: "camera", view360: "globe", tools: "build", chapterEdit: "listView", autoChapters: "movie", loudNorm: "equalizer", diaryLog: "today",
    prevLine: "subtitles", nextLine: "subtitles", repeatLine: "replay10", skipSilence: "speed", mono: "volume", timeMode: "timer", loadChapters: "upload", saveChapters: "download", queueNext: "playlist", sayTime: "timer", quickAccess: "accessibility", subBigger: "textsize", subSmaller: "textsize" };
  for (const a of PLAYER_ACTIONS) {
    if (a.id === "toggleK") continue;
    P(a.id, a.desc, icons[a.id] || "play", a.run, { key: keyLabel(a.id) || undefined });
  }
  P("speedMenu", "Playback speed…", "speed", (p) => p.openPanel("speed"));
  for (const s of SPEED_PRESETS) P("speedPreset." + s.id, "Speed preset: " + s.label, "speed", (p) => p.applySpeedPreset(s.id), { hint: s.hint, keywords: ["learning", "study"] });
  P("subsMenu", "Subtitles…", "subtitles", (p) => p.openPanel("subs"));
  P("subs2", "Second subtitles (dual)…", "subtitles", (p) => p.openPanel("subs2"), { keywords: ["dual", "language learning"] });
  P("quality", "Quality…", "hd", (p) => p.openPanel("quality"));
  P("picture", "Picture adjustments…", "tune", (p) => p.openPanel("picture"), { keywords: ["brightness", "contrast", "equalizer"] });
  for (const e of EQ_PRESETS) P("eq." + e.id, "Picture preset: " + e.label, "contrast", (p) => p.applyPreset(e.id));
  P("sleep", "Sleep timer…", "sleep", (p) => p.openPanel("sleep"));
  P("chapters", "Chapters…", "listView", (p) => p.openPanel("chapters"));
  P("cast", "Cast to a TV", "cast", (p) => p.cast(), { keywords: ["tv", "remote playback", "second screen"] });
  P("notes", "Notes & transcript", "edit", (p) => p.o.onNotes && p.o.onNotes(), { keywords: ["transcript", "markdown"] });
  P("transcript", "Show the transcript", "subtitles", () => { const lp = nav.mini && nav.mini.learn; if (lp) lp.open("transcript"); }, { keywords: ["search captions"] });
  P("close", "Close the player", "close", (p) => p.o.onClose && p.o.onClose());
  P("marks", "Share markers & intro (file)…", "share", (p) => p.o.onMarksFile && p.o.onMarksFile(), { keywords: ["skip intro", "export", "import"] });
  P("captionPresets", "Subtitle style presets…", "textsize", (p) => p.openPanel("substyle"), { keywords: ["captions", "accessibility", "font", "outline"] });
  const off = () => offs.splice(0).forEach((f) => f());
  const onDestroy = (e) => { if (e.detail === player) { removeEventListener("fv:player-destroy", onDestroy); off(); } };
  addEventListener("fv:player-destroy", onDestroy);
  return off;
}
