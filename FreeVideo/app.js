// FreeVideo — free films, open movies, NASA, Wikimedia Commons, PeerTube,
// your own videos and your own media server.
import { h, shell, boot, makeRouter, shortcut, shortcutsHelp, extraSettings, iconBtn, menu, confirmDialog, toast, closeTopDialog, device, gamepadMap, registerCommand, clamp, fmt } from "../core/core.js";
import { S, prefs, nav, jfInfo, jfDisconnect, profiles, isKids, sourceOK } from "./ctx.js";
import { routeSource } from "./allow.js";
import { emptyBox, tileHooks } from "./ui.js";
import { queueMenuItems } from "./queueui.js";
import { remoteAction, stickSeekRate } from "./remote.js";
import { avatarSVG } from "./avatars.js";
import { wbConfig, wbSummary } from "./wellbeing.js";
import { shareTargetRoute, fileKind, SUB_SIZES, SUB_COLORS, SUB_BGS, SUB_POS } from "./logic.js";
// Big modules that the first screen doesn't need load on first use.
const localMod = () => import("./local.js");
import { homePage } from "./pages/home.js";
import { PLAYER_ACTIONS, currentKeymap, keysDialog } from "./keys.js";
import { SUB_FONTS, SUB_EDGES } from "./a11y.js";
import { installOverlayGuards } from "./overlays.js";
import { startTour, resetTour } from "./tour.js";

// Screens other than Home load on first use (the editor, Studio, the player
// and the rest stay off the first load). They're all in the service worker's
// shell, so this works offline once the app has been opened online.
const PAGES = {
  browse: () => import("./pages/browse.js"), search: () => import("./pages/search.js"), library: () => import("./pages/library.js"),
  stream: () => import("./pages/stream.js"), studio: () => import("./pages/studio.js"), server: () => import("./pages/server.js"),
  item: () => import("./pages/item.js"), watch: () => import("./pages/watch.js"), lists: () => import("./pages/lists.js"),
  collections: () => import("./pages/collections.js"), me: () => import("./pages/me.js"), learn: () => import("./pages/learnhub.js"),
  diary: () => import("./pages/diary.js"), editor: () => import("./pages/editor.js"), subeditor: () => import("./pages/subeditor.js"),
  festival: () => import("./pages/festival.js"),
  live: () => import("./pages/live.js"), shows: () => import("./pages/shows.js"),
  // Round 9
  tonight: () => import("./pages/tonight.js"), groups: () => import("./pages/groups.js"),
  insights: () => import("./pages/insights.js"), bookmarks: () => import("./pages/bookmarks.js"),
};
const lazy = (mod, name) => async (params, query, isCurrent) => {
  // Round 9: a profile limited to some sources can't open the others' screens.
  const src = routeSource(location.hash);
  if (src && !sourceOK(src)) return h("div.page", emptyBox("lock", "Not on this profile", "This profile can only use the sources chosen for it. Switch profile to open this.",
    h("a.btn.primary", { href: "#/" }, "Home"), h("button.btn.ghost", { type: "button", onclick: () => profilesDialog() }, "Switch profile")));
  let m;
  try { m = await PAGES[mod](); }
  catch (e) {
    const off = navigator.onLine === false;
    return h("div.page", emptyBox("warning", "Couldn't open this screen",
      off ? "You're offline and this part of FreeVideo isn't saved on this device yet. Connect to the internet and try again." : "Part of FreeVideo didn't load. Reloading usually fixes it.",
      h("button.btn.primary", { type: "button", onclick: () => location.reload() }, "Reload"), h("a.btn.ghost", { href: "#/" }, "Home")));
  }
  return m[name](params, query, isCurrent);
};
// Functions other modules call before their screen was opened.
const later = (mod, name) => async (...a) => (await PAGES[mod]())[name](...a);
const importPicked = later("library", "importPicked"), importFolder = later("library", "importFolder");
const profilesDialog = later("me", "profilesDialog");
const exportAllCollections = later("collections", "exportAllCollections"), importCollectionsFile = later("collections", "importCollectionsFile");
const importPlaylistFile = later("shows", "importPlaylistFile");

/* --------------------------------------------------------------- profile */

const avatar = h("button.icon-btn.avatar-btn", { type: "button", onclick: () => profilesDialog() });
const drawAvatar = () => {
  const p = profiles.current();
  avatar.style.setProperty("--c", p.color);
  avatar.title = avatar.ariaLabel = `Profile: ${p.name} (switch)`;
  avatar.setAttribute("aria-label", avatar.title);
  avatar.innerHTML = avatarSVG(p);
};
drawAvatar();

const { main, dock } = shell({
  app: "video",
  nav: [
    { href: "#/", label: "Home", icon: "home", tab: true },
    { href: "#/browse", label: "Browse", icon: "movie", tab: true },
    { href: "#/live", label: "Live TV", icon: "tv", tab: true, short: "Live" },
    { href: "#/search", label: "Search", icon: "search", tab: true },
    { href: "#/library", label: "My videos", icon: "folder", tab: true, short: "Library" },
    { href: "#/shows", label: "TV shows", icon: "video" },
    { href: "#/learn", label: "Learn", icon: "book" },
    { href: "#/server", label: "My server", icon: "server" },
    { href: "#/stream", label: "Network stream", icon: "tv" },
    { href: "#/studio", label: "Studio", icon: "record" },
    { href: "#/tonight", label: "Tonight", icon: "shuffle" },
    { href: "#/groups", label: "Smart groups", icon: "grid" },
    { href: "#/festival", label: "Festival picks", icon: "star" },
    { href: "#/classics", label: "Classics explorer", icon: "movie" },
    "-",
    { label: "Your lists" },
    { href: "#/later", label: "Watch later", icon: "watchLater" },
    { href: "#/queue", label: "Queue", icon: "next" },
    { href: "#/continue", label: "Continue watching", icon: "replay10", short: "Continue" },
    { href: "#/collections", label: "Collections", icon: "playlist" },
    { href: "#/downloads", label: "Downloads", icon: "download" },
    { href: "#/history", label: "History", icon: "history" },
    { href: "#/diary", label: "Diary", icon: "today" },
    { href: "#/stats", label: "Your stats", icon: "timer" },
    { href: "#/insights", label: "Watch insights", icon: "today" },
    { href: "#/bookmarks", label: "Bookmarks", icon: "bookmark" },
  ],
  topActions: [
    iconBtn("library", "Your lists", (e) => menu(e.currentTarget, [
      { label: "Watch later", icon: "watchLater", onclick: () => { location.hash = "/later"; } },
      { label: "Queue", icon: "next", onclick: () => { location.hash = "/queue"; } },
      { label: "Continue watching", icon: "replay10", onclick: () => { location.hash = "/continue"; } },
      { label: "Collections", icon: "playlist", onclick: () => { location.hash = "/collections"; } },
      { label: "Downloads", icon: "download", onclick: () => { location.hash = "/downloads"; } },
      { label: "History", icon: "history", onclick: () => { location.hash = "/history"; } },
      { label: "Diary", icon: "today", onclick: () => { location.hash = "/diary"; } },
      { label: "Your stats", icon: "timer", onclick: () => { location.hash = "/stats"; } },
      { label: "Bookmarks", icon: "bookmark", onclick: () => { location.hash = "/bookmarks"; } },
      { label: "Tonight: pick something", icon: "shuffle", onclick: () => { location.hash = "/tonight"; } },
      "-",
      { label: "My server", icon: "server", onclick: () => { location.hash = "/server"; } },
      { label: "TV shows (your files)", icon: "video", onclick: () => { location.hash = "/shows"; } },
      { label: "Learn", icon: "book", onclick: () => { location.hash = "/learn"; } },
      { label: "Network stream", icon: "tv", onclick: () => { location.hash = "/stream"; } },
      { label: "Studio (record)", icon: "record", onclick: () => { location.hash = "/studio"; } },
      { label: "Video editor", icon: "movie", onclick: () => { location.hash = "/studio/edit"; } },
      { label: "Festival picks", icon: "star", onclick: () => { location.hash = "/festival"; } },
      { label: "Keyboard shortcuts", icon: "keyboard", onclick: () => shortcutsHelp() },
    ])),
    avatar,
  ],
});
boot("video");
document.documentElement.classList.toggle("kids", isKids());

const router = makeRouter(main, {
  notFound: () => h("div.page", emptyBox("warning", "Page not found", "That link doesn't lead anywhere in FreeVideo.", h("a.btn.primary", { href: "#/" }, "Home"))),
});
nav.router = router;

router
  .add("/", homePage)
  .add("/browse", lazy("browse", "browsePage"))
  .add("/browse/nasa/:topic", lazy("browse", "nasaTopicPage"))
  .add("/browse/curated/:id", lazy("browse", "curatedPage"))
  .add("/browse/commons/:topic", lazy("browse", "commonsTopicPage"))
  .add("/browse/peertube/:topic", lazy("browse", "peertubeTopicPage"))
  .add("/browse/loc/:topic", lazy("browse", "locTopicPage"))
  .add("/classics", lazy("browse", "classicsPage"))
  .add("/stream", lazy("stream", "streamPage"))
  .add("/stream/list/:id", lazy("stream", "streamListPage"))
  .add("/studio", lazy("studio", "studioPage"))
  .add("/studio/edit", lazy("editor", "editorListPage"))
  .add("/studio/edit/:id", lazy("editor", "editorPage"))
  .add("/studio/subs", lazy("subeditor", "subEditorPage"))
  .add("/diary", lazy("diary", "diaryPage"))
  .add("/festival", lazy("festival", "festivalPage"))
  .add("/festival/:id", lazy("festival", "programmePage"))
  .add("/browse/:collection", lazy("browse", "collectionPage"))
  .add("/search", lazy("search", "searchPage"))
  .add("/library", lazy("library", "libraryPage"))
  .add("/server", lazy("server", "serverPage"))
  .add("/server/lib/:id", lazy("server", "serverLibPage"))
  .add("/server/item/:id", lazy("server", "serverItemPage"))
  .add("/later", lazy("lists", "laterPage"))
  .add("/history", lazy("lists", "historyPage"))
  .add("/queue", lazy("lists", "queuePage"))
  .add("/continue", lazy("lists", "continuePage"))
  .add("/collections", lazy("collections", "collectionsPage"))
  .add("/collection/:id", lazy("collections", "collectionPage"))
  .add("/downloads", lazy("me", "downloadsPage"))
  .add("/stats", lazy("me", "statsPage"))
  .add("/live", lazy("live", "livePage"))
  .add("/shows", lazy("shows", "showsPage"))
  .add("/show/:key", lazy("shows", "showPage"))
  .add("/learn", lazy("learn", "learnPage"))
  .add("/item/:source/:id", lazy("item", "itemPage"))
  .add("/tonight", lazy("tonight", "tonightPage"))
  .add("/groups", lazy("groups", "groupsPage"))
  .add("/insights", lazy("insights", "insightsPage"))
  .add("/bookmarks", lazy("bookmarks", "bookmarksPage"))
  .add("/watch/:source/:id", lazy("watch", "watchPage"));
installOverlayGuards(router);
// Right-click / long-press on any tile: Play next / Add to queue.
tileHooks.menu = (c) => queueMenuItems(c);

/* ----------------------------------------------------------- mini-player */
// Leaving the watch page while a video plays shrinks it into a mini-player
// (bottom corner) instead of stopping it. The watch page adopts it back.

const playerOn = () => !!nav.player && !nav.player.mini;
nav.closeMini = () => {
  if (nav.player) nav.player.destroy();
  nav.player = null;
  nav.mini = null;
  dock.querySelectorAll(".vp").forEach((x) => x.remove());
  document.documentElement.classList.remove("has-mini");
};
nav.onAdopt = () => document.documentElement.classList.remove("has-mini");
// Picture-in-picture keeps playing while you browse even with the mini-player off.
const inPiP = (p) => document.pictureInPictureElement === p.v;
const canMini = (p) => (prefs.get("miniPlayer") || inPiP(p)) && !device.tenFoot && p.media && !p.v.ended && !p.destroyed && !!p.v.getAttribute("src") && nav.mini;

router.onChange((path) => {
  const watching = path.startsWith("/watch/");
  const p = nav.player;
  if (p) {
    if (watching) {
      // Same video again (back from the mini-player): the page adopts it.
      if (!(p.mini && nav.mini && nav.mini.path === path)) nav.closeMini();
    } else if (!p.mini) {
      if (canMini(p) && (!p.v.paused || inPiP(p))) {
        // Synchronous move between two in-document parents: playback continues.
        p.setMini(true);
        dock.append(p.el);
        document.documentElement.classList.add("has-mini");
      } else nav.closeMini();
    }
  }
  document.documentElement.classList.toggle("watching", watching);
  if (!watching) { document.documentElement.classList.remove("theater"); nav.lastPage = path + (location.hash.includes("?") ? "?" + location.hash.split("?")[1] : ""); }
  if (!watching) document.title = "FreeVideo";
});
addEventListener("pagehide", () => { if (nav.player) nav.player.destroy(); });
addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && nav.player && nav.player.o.onProgress) nav.player.o.onProgress(nav.player.time, nav.player.duration, true); });

// Switching profile: everything (lists, history, recommendations) changes.
addEventListener("fv:profile-leave", () => nav.closeMini());
addEventListener("fv:profile", () => {
  nav.closeMini();
  drawAvatar();
  document.documentElement.classList.toggle("kids", isKids());
  if (location.hash.startsWith("#/watch/")) location.hash = "/"; else router.render();
});

/* ------------------------------------------- open links, files and shares */

// Share target (?url=&text=&title=) and links to archive.org / PeerTube /
// Commons / NASA pages open the matching video here.
(() => {
  const qs = new URLSearchParams(location.search);
  if (!qs.has("url") && !qs.has("text") && !qs.has("title")) return;
  const r = shareTargetRoute({ url: qs.get("url") || "", text: qs.get("text") || "", title: qs.get("title") || "" });
  history.replaceState(null, "", location.pathname + (r.route ? "#" + r.route : r.search ? "#/search?q=" + encodeURIComponent(r.search) : "#/"));
  if (!r.route && !r.search) toast("Nothing FreeVideo can open was shared.");
})();

// Videos and subtitle files: dropped on the window, or opened with FreeVideo
// from the system (file handlers, installed app).
async function openFiles(files, handles = null) {
  const subs = files.filter((f) => fileKind(f.name, f.type) === "sub");
  const vids = files.filter((f) => fileKind(f.name, f.type) === "video");
  if (!vids.length && subs.length) {
    if (playerOn()) { await nav.player.loadSubFile(subs[0]); return; }
    toast("Open a video first, then drop the subtitle file on it.");
    return;
  }
  if (!vids.length) { toast("That isn't a video or subtitle file FreeVideo can open."); return; }
  try {
    const local = await localMod();
    const res = handles && handles.length ? await local.importHandles(handles) : await local.importFiles(files);
    const first = res.added[0];
    if (!first) return;
    toast(res.added.length > 1 ? `Added ${res.added.length} videos to My videos` : "Added to My videos");
    location.hash = `/watch/local/${encodeURIComponent(first.id)}`;
  } catch (e) { toast("Couldn't open the file: " + (e.message || e)); }
}
let dragDepth = 0;
const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");
addEventListener("dragenter", (e) => { if (!hasFiles(e)) return; dragDepth++; document.documentElement.classList.add("dropping"); });
addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; document.documentElement.classList.remove("dropping"); } });
addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
addEventListener("drop", async (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0; document.documentElement.classList.remove("dropping");
  // Prefer file handles (Chromium): big files stay linked without a copy.
  const items = Array.from(e.dataTransfer.items || []).filter((i) => i.kind === "file");
  const files = Array.from(e.dataTransfer.files || []);
  let handles = null;
  if (items.length && items[0].getAsFileSystemHandle && files.some((f) => fileKind(f.name, f.type) === "video")) {
    try { handles = (await Promise.all(items.map((i) => i.getAsFileSystemHandle()))).filter((x) => x && x.kind === "file"); } catch { handles = null; }
  }
  openFiles(files, handles);
});
if ("launchQueue" in window) {
  window.launchQueue.setConsumer(async (params) => {
    if (!params.files || !params.files.length) return;
    const handles = params.files;
    const files = await Promise.all(handles.map((x) => x.getFile()));
    openFiles(files, handles);
  });
}

router.render().then(() => {
  (window.requestIdleCallback || ((f) => setTimeout(f, 300)))(() => appCommands().catch(() => {}), { timeout: 2000 });
  // First visit: a short tour of the main tabs (on Home only, never over a shared link).
  const onHome = () => (location.hash.slice(1) || "/").split("?")[0] === "/";
  // Only if the viewer is still on Home when it's due (not over another screen or a player).
  if (onHome()) setTimeout(() => { if (onHome() && !nav.player) startTour(); }, 1200);
});
registerCommand({ id: "video.tour", label: "Take the FreeVideo tour", icon: "help", keywords: ["onboarding", "help", "intro", "welcome"], run: () => { resetTour(); location.hash = "/"; setTimeout(() => startTour({ force: true }), 400); } });
// Warm the player in the background once the first screen is up (skipped when saving data).
(() => {
  const conn = navigator.connection || {};
  if (prefs.get("dataSaver") || conn.saveData || device.lowEnd) return;
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1));
  setTimeout(() => idle(() => PAGES.watch().catch(() => {})), 5000);
})();

/* ----------------------------------------------------- keyboard shortcuts */
// Registered once with core shortcut(); they only act while a full player is
// open. Core shortcuts always preventDefault, so a capture listener swallows
// these keys when no player is open (or a dialog is up) to keep Space/arrows
// working normally on the rest of the app.
// Rebuilt from the (remappable) player key table; digits are fixed.
const PLAYER_KEYS = new Set();
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (!PLAYER_KEYS.has(k) || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  // The welcome tour uses ← / → / Enter itself (they were swallowed here, so
  // the tour couldn't be stepped through from the keyboard or a TV remote).
  if (document.querySelector(".fc-tour-layer")) return;
  const blocked = !playerOn() || document.querySelector(".backdrop, .menu") ||
    // let Space/Enter press a focused button inside the player's menus and cards
    (k === " " && t && t.closest && t.closest(".vp-panel, .vp-overlay"));
  if (blocked) { e.stopImmediatePropagation(); return; }
  // Round 9: Up / Down inside the player's menu move between its rows (the
  // menu's own handler stops the key before the volume shortcut sees it).
  // Stopping it here, as before, also kept it from the menu, so the arrows did
  // nothing there with a keyboard or a TV remote.
}, true);

const when = playerOn;
const P = (fn) => (e) => { if (playerOn()) fn(nav.player, e); };
const S_ = (combo, desc, fn) => shortcut(combo, desc, P(fn), { when });
const arrow = (dir, fallback) => (p, e) => {
  // TV remotes: hidden controls seek, visible controls get D-pad focus moves.
  if (device.tenFoot) { p.tvArrow(dir); return; }
  fallback(p, e);
};
let keyOffs = [];
function bindPlayerKeys() {
  keyOffs.forEach((f) => f());
  keyOffs = [];
  PLAYER_KEYS.clear();
  for (let d = 0; d <= 9; d++) PLAYER_KEYS.add(String(d));
  const map = currentKeymap();
  for (const a of PLAYER_ACTIONS) {
    const c = map[a.id];
    if (!c) continue;
    keyOffs.push(S_(c, a.desc, a.tv ? arrow(a.tv, a.run) : a.run));
    if (!/(^|\+)(ctrl|alt)\+/.test(c)) PLAYER_KEYS.add(c.replace(/^shift\+/, ""));
  }
}
bindPlayerKeys();
nav.keysDialog = () => keysDialog(bindPlayerKeys);
addEventListener("fv:profile", bindPlayerKeys);
// Digits jump to 0–90 %; on a live channel they type a channel number like a TV remote (101, 102…).
let chanBuf = "", chanTimer = 0;
async function channelDigit(p, d) {
  chanBuf = (chanBuf + d).slice(-3);
  const { channelsFor } = await import("./channels.js"); // already loaded by the channel page
  const list = channelsFor({ kids: isKids() });
  const go = () => {
    const n = +chanBuf; chanBuf = "";
    const ch = list[n - 101];
    if (!ch) { p.flash("tv", `No channel ${n}`, 1500); return; }
    location.hash = `/watch/channel/${ch.id}`;
  };
  clearTimeout(chanTimer);
  const want = list[+chanBuf - 101];
  p.flash("tv", chanBuf.padEnd(3, "–") + (want ? " · " + want.name : ""), 1600);
  if (chanBuf.length >= 3) go(); else chanTimer = setTimeout(go, 1500);
}
const onChannel = () => !!(nav.mini && nav.mini.r && nav.mini.r.channel);
for (let d = 0; d <= 9; d++) shortcut(String(d), d === 0 ? "Jump to 0–90% (keys 0–9); on live TV: channel number" : "", P((p) => (onChannel() ? channelDigit(p, d) : p.seekPercent(d / 10))), { when });
shortcut("/", "Search", () => { location.hash = "/search"; setTimeout(() => { const i = document.querySelector(".big-search input"); i && i.focus(); }, 60); });
shortcut("?", "Keyboard shortcuts", () => shortcutsHelp());
// Command palette entries: registered right after the first screen is up
// (commands.js pulls in the channel list and other tables).
const appCommands = () => import("./commands.js").then((m) => m.registerAppCommands({ keysDialog: () => nav.keysDialog(), importPicked, importFolder, profilesDialog, exportCollections: exportAllCollections, importCollections: importCollectionsFile, importPlaylist: importPlaylistFile }));

// TV remotes with channel keys (and media keys on keyboards) surf live channels.
addEventListener("keydown", (e) => {
  if (!playerOn() || document.querySelector(".backdrop")) return;
  if (e.key === "ChannelUp" || e.key === "ChannelDown") {
    e.preventDefault();
    const p = nav.player;
    if (e.key === "ChannelUp" && p.media.hasNext) p.o.onNext(); else if (e.key === "ChannelDown" && p.media.hasPrev) p.o.onPrev();
  }
});
// Folder watch: rescan saved folders in the background a little after start.
setTimeout(() => { localMod().then((local) => { local.autoRescan({ maxAgeMin: 60 }).catch(() => {}); local.watchDirs(() => {}).catch(() => {}); }).catch(() => {}); }, 8000);

// Game controllers (standard mapping): X subtitles, Y play/pause, LB/RB −10/+10 s,
// LT/RT previous/next, Menu the player menu, View chapters, L3 A–B loop,
// R3 replay the subtitle line; the right stick scrubs left / right.
// A/B/D-pad are core navigation.
const G = (fn) => () => { if (playerOn()) { fn(nav.player); nav.player.poke(); } };
Object.assign(gamepadMap, {
  2: G((p) => p.toggleSubs()),
  3: G((p) => p.toggle()),
  4: G((p) => p.skip(-10)),
  5: G((p) => p.skip(10)),
  6: G((p) => p.media && p.media.hasPrev && p.o.onPrev()),
  7: G((p) => p.media && p.media.hasNext && p.o.onNext()),
  9: G((p) => (p.panel.hidden ? p.openPanel("root") : p.closePanel())),
  8: G((p) => (p.panel.hidden || p.panelPage !== "chapters" ? p.openPanel("chapters") : p.closePanel())),
  10: G((p) => p.abCycle()),
  11: G((p) => p.cueJump(0)),
});
// Right stick (x axis) scrubs while held: faster the further it's pushed; the seek happens on release.
let padRaf = 0, padLast = 0, padScrub = null, padOsd = 0;
function padLoop(t) {
  padRaf = 0;
  const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
  if (!pads.length) { padScrub = null; padLast = 0; return; }
  const p = nav.player;
  if (playerOn() && !p.isLive() && p.duration && !document.querySelector(".backdrop")) {
    const x = pads.map((g) => g.axes[2] || 0).find((v) => Math.abs(v) > 0.25) || 0;
    const rate = stickSeekRate(x);
    const dt = padLast ? Math.min(0.1, (t - padLast) / 1000) : 0;
    if (rate) {
      if (!padScrub) padScrub = { t: p.time };
      padScrub.t = clamp(padScrub.t + rate * dt, 0, p.duration);
      p.scrubTo(padScrub.t, false);
      p.showControls();
      if (t - padOsd > 150) { padOsd = t; p.flash(rate < 0 ? "replay10" : "forward10", fmt.time(padScrub.t) + " / " + fmt.time(p.duration), 600); }
    } else if (padScrub) { p.scrubTo(padScrub.t, true); padScrub = null; }
  } else padScrub = null;
  padLast = t;
  padRaf = requestAnimationFrame(padLoop);
}
const padStart = () => { if (!padRaf) padRaf = requestAnimationFrame(padLoop); };
addEventListener("gamepadconnected", padStart);
addEventListener("focus", () => { if (navigator.getGamepads && Array.from(navigator.getGamepads()).some(Boolean)) padStart(); });

// TV remotes: media keys and the four colour keys (red subtitles, green audio
// only, yellow chapters, blue speed), Info for stats. See remote.js.
addEventListener("keydown", (e) => {
  const a = remoteAction(e);
  if (!a || !playerOn() || document.querySelector(".backdrop")) return;
  const p = nav.player;
  e.preventDefault(); e.stopImmediatePropagation();
  const now = performance.now();
  if (/^(play|pause|playPause|forward|rewind|next|prev|stop)$/.test(a) && now - (p._msAt || 0) < 500) return; // the media session already did it
  p._remoteAt = now;
  if (a === "play") p.play();
  else if (a === "pause") p.pause();
  else if (a === "playPause") p.toggle();
  else if (a === "stop") { p.pause(); p.o.onClose && p.o.onClose(); return; }
  else if (a === "forward") p.skip(10);
  else if (a === "rewind") p.skip(-10);
  else if (a === "next") { if (p.media.hasNext) p.o.onNext(); }
  else if (a === "prev") { if (p.media.hasPrev) p.o.onPrev(); }
  else if (a === "red") p.toggleSubs();
  else if (a === "green") p.toggleAudioOnly();
  else if (a === "yellow") p.openPanel("chapters");
  else if (a === "blue") p.openPanel("speed");
  else if (a === "info") p.toggleStats();
  p.poke();
}, true);

/* ---------------------------------------------------------------- settings */

extraSettings.video = () => {
  const sw = (key, label, hint) => {
    const input = h("input", { type: "checkbox", checked: !!prefs.get(key), onchange: () => prefs.set(key, input.checked) });
    return h("label.row.setting", h("div.grow", h("div", label), hint ? h("div.muted.small", hint) : null), h("span.switch", input, h("i")));
  };
  const sel = (key, label, opts) => {
    const s = h("select.input", { onchange: () => prefs.set(key, typeof prefs.get(key) === "number" ? +s.value : s.value) },
      opts.map(([v, l]) => h("option", { value: String(v), selected: String(prefs.get(key)) === String(v) }, l)));
    return h("label.field", h("span", label), s);
  };
  const info = jfInfo();
  const p = profiles.current();
  return h("div.stack.video-settings",
    h("h3", "FreeVideo"),
    h("div.row.setting", h("div.grow", h("div", "Profile: " + p.name + (p.kids ? " (Kids)" : "")), h("div.muted.small", "Each profile has its own history, lists and recommendations.")),
      h("button.btn.ghost.sm", { type: "button", onclick: () => { closeTopDialog(); profilesDialog(); } }, "Switch / manage")),
    sw("autoplayNext", "Autoplay next episode", "Plays the next episode after a 5-second countdown."),
    sw("autoSkipIntro", "Skip intros automatically", "When you've marked a series' intro (player menu → Intro)."),
    sw("miniPlayer", "Mini-player", "Keep watching in a small player while you browse. On a computer, drag it by its bar and resize it from the corner."),
    sw("autoPiP", "Picture-in-picture when switching tabs", "A playing video pops out into a floating window when you switch to another tab or app."),
    sw("seekPreview", "Seek bar previews", "Thumbnails while scrubbing (uses a little extra data)."),
    sw("gestures", "Touch gestures", "Double-tap to skip, swipe for volume / brightness, pinch to zoom."),
    sw("ambient", "Ambient glow", "A soft glow of the picture's colours around the player (off on low-end devices and TVs)."),
    sw("heroPreview", "Previews on the home page", "A short muted preview in the featured banner (never with data saver or reduced motion)."),
    sw("smartDownloads", "Smart downloads", "Finishing a downloaded episode downloads the next one."),
    sw("smartDelete", "…and delete the finished episode", "Frees space automatically (with smart downloads)."),
    sw("diaryAuto", "Log finished videos in my diary", "Adds a diary entry (without a rating) when you watch something to the end."),
    sw("loudNorm", "Normalise loudness", "Keeps videos at a similar volume where the host allows sound processing (your files, NASA, Commons, PeerTube)."),
    sw("subsAlways", "Always show subtitles", "Turns captions on whenever a video has them, in your device's language when there's a choice."),
    sw("rememberSpeed", "Remember the speed of each video", "A video (and every episode of a series or course) plays at the speed you last chose for it."),
    sw("skipSilence", "Skip silence", "Quiet parts of lectures and talks play fast. Works where the sound can be processed (your files, downloads, NASA, Commons, PeerTube)."),
    sw("mono", "Mono audio", "Mixes left and right together, for one earbud or hearing on one side (where the sound can be processed)."),
    sel("speed", "Default playback speed", [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((s) => [s, s === 1 ? "Normal" : s + "×"])),
    sel("quality", "Preferred quality", [["auto", "Automatic (best that plays reliably, up to 1080p)"], ["high", "Highest available"], ["low", "Lowest (save data)"]]),
    sw("dataSaver", "Data saver", "Always start with the smallest version of a video." + (device.lowEnd ? " (On automatically on this device.)" : "")),
    h("div.row.wrap",
      sel("subSize", "Subtitle size", Object.entries(SUB_SIZES)),
      sel("subBg", "Subtitle background", Object.entries(SUB_BGS)),
      sel("subColor", "Subtitle colour", Object.entries(SUB_COLORS).map(([k, [l]]) => [k, l])),
      sel("subPos", "Subtitle position", Object.entries(SUB_POS)),
      sel("subFont", "Subtitle font", Object.entries(SUB_FONTS)),
      sel("subEdge", "Subtitle edge", Object.entries(SUB_EDGES))),
    h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await confirmDialog("Clear watch history?", "This profile's list of watched videos on this device will be deleted. Recommendations start fresh.", "Clear", true)) { S.history.clear(); toast("History cleared"); } } }, "Clear history"),
      h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await confirmDialog("Clear resume positions?", "Continue watching and “watched” marks will be reset for this profile.", "Clear", true)) { S.resume.clear(); toast("Resume data cleared"); } } }, "Clear resume data"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => { closeTopDialog(); shortcutsHelp(); } }, "Keyboard shortcuts"),
      device.touch ? null : h("button.btn.ghost.sm", { type: "button", onclick: () => { closeTopDialog(); nav.keysDialog(); } }, "Change player keys"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => { closeTopDialog(); resetTour(); location.hash = "/"; setTimeout(() => startTour({ force: true }), 400); } }, "Show the welcome tour")),
    h("div.row.setting", h("div.grow", h("div", "Screen time & wellbeing"), h("div.muted.small", wbSummary(wbConfig(p)) + " · set per profile (daily limit, bedtime, “still watching?”, breaks)")),
      isKids() ? null : h("button.btn.ghost.sm", { type: "button", onclick: () => { closeTopDialog(); profilesDialog(); } }, "Edit profiles")),
    h("div.row.setting",
      h("div.grow", h("div", "Media server"), h("div.muted.small", info ? `${info.serverName} · ${info.userName} · ${info.server}` : "Not connected")),
      info ? h("button.btn.ghost.sm", { type: "button", onclick: async () => { await jfDisconnect(); toast("Disconnected"); closeTopDialog(); router.render(); } }, "Disconnect")
        : h("button.btn.ghost.sm", { type: "button", onclick: () => { closeTopDialog(); location.hash = "/server"; } }, "Connect")));
};
