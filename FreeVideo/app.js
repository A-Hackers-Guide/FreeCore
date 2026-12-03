// FreeVideo — free films, NASA, your own videos and your own media server.
import { h, shell, boot, makeRouter, shortcut, extraSettings, iconBtn, confirmDialog, toast, closeTopDialog } from "../core/core.js";
import { S, prefs, nav, jfInfo, jfDisconnect } from "./ctx.js";
import { emptyBox } from "./ui.js";
import { homePage } from "./pages/home.js";
import { browsePage, collectionPage, nasaTopicPage } from "./pages/browse.js";
import { searchPage } from "./pages/search.js";
import { libraryPage } from "./pages/library.js";
import { serverPage, serverLibPage, serverItemPage } from "./pages/server.js";
import { itemPage } from "./pages/item.js";
import { watchPage } from "./pages/watch.js";
import { laterPage, historyPage } from "./pages/lists.js";

const { main } = shell({
  app: "video",
  nav: [
    { href: "#/", label: "Home", icon: "home", tab: true },
    { href: "#/browse", label: "Browse", icon: "movie", tab: true },
    { href: "#/search", label: "Search", icon: "search", tab: true },
    { href: "#/library", label: "My videos", icon: "folder", tab: true, short: "Library" },
    { href: "#/server", label: "My server", icon: "server", tab: true, short: "Server" },
    "-",
    { label: "Your lists" },
    { href: "#/later", label: "Watch later", icon: "watchLater" },
    { href: "#/history", label: "History", icon: "history" },
  ],
  topActions: [
    iconBtn("watchLater", "Watch later", () => { location.hash = "/later"; }),
    iconBtn("history", "History", () => { location.hash = "/history"; }),
  ],
});
boot("video");

const router = makeRouter(main, {
  notFound: () => h("div.page", emptyBox("warning", "Page not found", "That link doesn't lead anywhere in FreeVideo.", h("a.btn.primary", { href: "#/" }, "Home"))),
});
nav.router = router;

router
  .add("/", homePage)
  .add("/browse", browsePage)
  .add("/browse/nasa/:topic", nasaTopicPage)
  .add("/browse/:collection", collectionPage)
  .add("/search", searchPage)
  .add("/library", libraryPage)
  .add("/server", serverPage)
  .add("/server/lib/:id", serverLibPage)
  .add("/server/item/:id", serverItemPage)
  .add("/later", laterPage)
  .add("/history", historyPage)
  .add("/item/:source/:id", itemPage)
  .add("/watch/:source/:id", watchPage);

// Leaving (or changing) the watch page stops the player and saves progress.
router.onChange((path) => {
  if (nav.player) { nav.player.destroy(); nav.player = null; }
  const watching = path.startsWith("/watch/");
  document.documentElement.classList.toggle("watching", watching);
  if (!watching) { document.documentElement.classList.remove("theater"); nav.lastPage = path + (location.hash.includes("?") ? "?" + location.hash.split("?")[1] : ""); }
  if (!watching) document.title = "FreeVideo";
});
addEventListener("pagehide", () => { if (nav.player) nav.player.destroy(); });
addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && nav.player && nav.player.o.onProgress) nav.player.o.onProgress(nav.player.time, nav.player.duration, true); });
router.render();

/* ----------------------------------------------------- keyboard shortcuts */
// Registered once with core shortcut(); they only act while a player is open.
// Core shortcuts can't be unregistered and always preventDefault, so a capture
// listener swallows these keys when no player is open (or a dialog is up) to
// keep Space/arrows working normally on the rest of the app.
const PLAYER_KEYS = new Set([" ", "k", "j", "l", "arrowleft", "arrowright", "arrowup", "arrowdown", "f", "m", "c", "p", "t", "n", "<", ">", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]);
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (!PLAYER_KEYS.has(k) || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  const blocked = !nav.player || document.querySelector(".backdrop, .menu") ||
    // let Space/Enter press a focused button inside the player's menus and cards
    (k === " " && t && t.closest && t.closest(".vp-panel, .vp-overlay")) ||
    ((k === "arrowup" || k === "arrowdown") && t && t.closest && t.closest(".vp-panel"));
  if (blocked) e.stopImmediatePropagation();
}, true);

const P = (fn) => (e) => { if (nav.player) fn(nav.player, e); };
shortcut(" ", "Play / pause", P((p) => p.toggle()));
shortcut("k", "Play / pause", P((p) => p.toggle()));
shortcut("j", "Back 10 seconds", P((p) => p.skip(-10)));
shortcut("l", "Forward 10 seconds", P((p) => p.skip(10)));
shortcut("arrowleft", "Back 5 seconds", P((p) => p.skip(-5)));
shortcut("arrowright", "Forward 5 seconds", P((p) => p.skip(5)));
shortcut("arrowup", "Volume up", P((p) => p.volumeBy(0.05)));
shortcut("arrowdown", "Volume down", P((p) => p.volumeBy(-0.05)));
shortcut("f", "Fullscreen", P((p) => p.toggleFullscreen()));
shortcut("m", "Mute", P((p) => p.toggleMute()));
shortcut("c", "Subtitles on / off", P((p) => {
  if (p.subIndex >= 0) p.selectSub(-1);
  else if (p.media.subs && p.media.subs.length) { const want = prefs.get("subLang"); const i = p.media.subs.findIndex((s) => s.lang === want); p.selectSub(i >= 0 ? i : 0); }
  else p.flash("subtitles", "No subtitles — use Subtitles → Load subtitle file…", 2200);
}));
shortcut("p", "Picture-in-picture", P((p) => p.togglePiP()));
shortcut("t", "Theater mode", P((p) => p.toggleTheater()));
shortcut("n", "Next episode", P((p) => p.media.hasNext && p.o.onNext()));
shortcut("<", "Slower", P((p) => p.speedStep(-1)));
shortcut(">", "Faster", P((p) => p.speedStep(1)));
for (let d = 0; d <= 9; d++) shortcut(String(d), d === 0 ? "Jump to 0–90% (keys 0–9)" : "", P((p) => p.seekPercent(d / 10)));
shortcut("/", "Search", () => { location.hash = "/search"; setTimeout(() => { const i = document.querySelector(".big-search input"); i && i.focus(); }, 60); });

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
  return h("div.stack.video-settings",
    h("h3", "FreeVideo"),
    sw("autoplayNext", "Autoplay next episode", "Plays the next episode after a 5-second countdown."),
    sel("speed", "Default playback speed", [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((s) => [s, s === 1 ? "Normal" : s + "×"])),
    sel("quality", "Preferred quality", [["auto", "Automatic (best that plays reliably, up to 1080p)"], ["high", "Highest available"], ["low", "Lowest (save data)"]]),
    sw("dataSaver", "Data saver", "Always start with the smallest version of a video."),
    h("div.row.wrap",
      sel("subSize", "Subtitle size", [["s", "Small"], ["m", "Medium"], ["l", "Large"], ["xl", "Extra large"]]),
      sel("subBg", "Subtitle background", [["none", "None (outline)"], ["semi", "Semi-transparent"], ["solid", "Solid"]]),
      sel("subColor", "Subtitle colour", [["white", "White"], ["yellow", "Yellow"]])),
    h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await confirmDialog("Clear watch history?", "Your list of watched videos on this device will be deleted.", "Clear", true)) { S.history.clear(); toast("History cleared"); } } }, "Clear history"),
      h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await confirmDialog("Clear resume positions?", "Continue watching and “watched” marks will be reset on this device.", "Clear", true)) { S.resume.clear(); toast("Resume data cleared"); } } }, "Clear resume data")),
    h("div.row.setting",
      h("div.grow", h("div", "Jellyfin server"), h("div.muted.small", info ? `${info.serverName} · ${info.userName} · ${info.server}` : "Not connected")),
      info ? h("button.btn.ghost.sm", { type: "button", onclick: async () => { await jfDisconnect(); toast("Disconnected"); closeTopDialog(); router.render(); } }, "Disconnect")
        : h("button.btn.ghost.sm", { type: "button", onclick: () => { closeTopDialog(); location.hash = "/server"; } }, "Connect")));
};
