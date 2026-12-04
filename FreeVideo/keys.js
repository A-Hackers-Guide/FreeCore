// Player keyboard actions: one table used by the shortcuts, the "Change
// player keys" dialog and the command palette. Keys can be remapped per
// profile (prefs.keymap holds only the changes).
import { h, toast, dialog } from "../core/core.js";
import { prefs } from "./ctx.js";
import { mergeKeymap, rebind, keyConflicts, comboFromEvent, prettyCombo, RESERVED_KEYS } from "./extras.js";
import { vi } from "./ui.js";
// Player tools and the 360° viewer load when first used.
const tools = (fn) => (p) => import("./tools.js").then((m) => m[fn](p)).catch((e) => toast(e.message || String(e)));

// tv: arrow direction that moves focus on TV remotes instead.
export const PLAYER_ACTIONS = [
  { id: "toggle", desc: "Play / pause", key: " ", run: (p) => p.toggle() },
  { id: "toggleK", desc: "Play / pause (second key)", key: "k", run: (p) => p.toggle() },
  { id: "back10", desc: "Back 10 seconds", key: "j", run: (p) => p.skip(-10) },
  { id: "fwd10", desc: "Forward 10 seconds", key: "l", run: (p) => p.skip(10) },
  { id: "back5", desc: "Back 5 seconds", key: "arrowleft", tv: "left", run: (p) => p.skip(-5) },
  { id: "fwd5", desc: "Forward 5 seconds", key: "arrowright", tv: "right", run: (p) => p.skip(5) },
  { id: "volUp", desc: "Volume up", key: "arrowup", tv: "up", run: (p) => p.volumeBy(0.05) },
  { id: "volDown", desc: "Volume down", key: "arrowdown", tv: "down", run: (p) => p.volumeBy(-0.05) },
  { id: "prevChapter", desc: "Previous chapter", key: "shift+arrowleft", run: (p) => p.chapterJump(-1) },
  { id: "nextChapter", desc: "Next chapter", key: "shift+arrowright", run: (p) => p.chapterJump(1) },
  { id: "framePrev", desc: "Previous frame (paused)", key: ",", run: (p) => p.frameStep(-1) },
  { id: "frameNext", desc: "Next frame (paused)", key: ".", run: (p) => p.frameStep(1) },
  { id: "start", desc: "Go to start", key: "home", run: (p) => p.seekTo(0) },
  { id: "end", desc: "Go to end", key: "end", run: (p) => p.duration && p.seekTo(p.duration - 1) },
  { id: "fullscreen", desc: "Fullscreen", key: "f", run: (p) => p.toggleFullscreen() },
  { id: "mute", desc: "Mute", key: "m", run: (p) => p.toggleMute() },
  { id: "subs", desc: "Subtitles on / off", key: "c", run: (p) => p.toggleSubs() },
  { id: "subEarlier", desc: "Subtitles earlier (−0.1 s)", key: "g", run: (p) => p.setSubDelay(p.subDelay - 0.1) },
  { id: "subLater", desc: "Subtitles later (+0.1 s)", key: "h", run: (p) => p.setSubDelay(p.subDelay + 0.1) },
  { id: "ab", desc: "A–B loop (set A, set B, clear)", key: "b", run: (p) => p.abCycle() },
  { id: "intro", desc: "Skip intro / mark intro", key: "i", run: (p) => p.skipIntro() },
  { id: "screenshot", desc: "Screenshot", key: "s", run: (p) => p.screenshot() },
  { id: "menu", desc: "Player settings", key: "q", run: (p) => p.openPanel("root") },
  { id: "pip", desc: "Picture-in-picture", key: "p", run: (p) => p.togglePiP() },
  { id: "theater", desc: "Theater mode", key: "t", run: (p) => p.toggleTheater() },
  { id: "next", desc: "Next episode", key: "n", run: (p) => p.media.hasNext && p.o.onNext() },
  { id: "prev", desc: "Previous episode", key: "", run: (p) => p.media.hasPrev && p.o.onPrev() },
  { id: "slower", desc: "Slower", key: "<", run: (p) => p.speedStep(-1) },
  { id: "faster", desc: "Faster", key: ">", run: (p) => p.speedStep(1) },
  { id: "audioOnly", desc: "Audio only (screen can sleep)", key: "a", run: (p) => p.toggleAudioOnly() },
  { id: "note", desc: "Add a note at this moment", key: "e", run: (p) => p.o.onNotes && p.o.onNotes() },
  { id: "live", desc: "Jump to live", key: "", run: (p) => p.isLive() && p.goLive() },
  { id: "party", desc: "Watch together", key: "", run: (p) => p.o.onParty && p.o.onParty() },
  { id: "clip", desc: "Clip, GIF & poster frame", key: "", run: (p) => (p.canClip() ? p.o.onClip(p.time) : toast("This video can't be clipped.")) },
  { id: "chUp", desc: "Channel up / next (live TV)", key: "pageup", run: (p) => p.media.hasNext && p.o.onNext() },
  { id: "chDown", desc: "Channel down / previous (live TV)", key: "pagedown", run: (p) => p.media.hasPrev && p.o.onPrev() },
  { id: "stats", desc: "Stats for nerds", key: "shift+i", run: (p) => p.toggleStats() },
  { id: "ambient", desc: "Ambient glow on / off", key: "", run: (p) => p.setAmbient(!p.prefs.get("ambient"), true) },
  { id: "subSync", desc: "Sync subtitles by ear", key: "", run: (p) => (p.cues.length ? p.openPanel("subsync") : toast("Turn subtitles on first.")) },
  { id: "companion", desc: "Sign language / audio description track", key: "", run: (p) => p.o.onCompanion && p.o.onCompanion() },
  { id: "bookmark", desc: "Bookmark this moment (with a thumbnail)", key: "x", run: tools("bookmarkHere") },
  { id: "burst", desc: "Screenshot burst (contact sheet)", key: "shift+s", run: tools("burst") },
  { id: "view360", desc: "360° view on / off", key: "v", run: (p) => import("./vr360.js").then((m) => m.toggle360(p)).catch((e) => toast(e.message || String(e))) },
  { id: "tools", desc: "Player tools (chapters, bookmarks, 360°…)", key: "o", run: (p) => p.o.onTools && p.o.onTools() },
  { id: "chapterEdit", desc: "Chapter editor", key: "", run: tools("chapterEditor") },
  { id: "autoChapters", desc: "Automatic chapters from scene changes", key: "", run: tools("autoChapters") },
  { id: "loudNorm", desc: "Normalise loudness on / off", key: "", run: (p) => p.setNorm(!p.norm) },
  { id: "diaryLog", desc: "Log this video in your diary", key: "", run: (p) => p.o.onLog && p.o.onLog() },
  // Round 7
  { id: "prevLine", desc: "Previous subtitle line", key: "[", run: (p) => p.cueJump(-1) },
  { id: "nextLine", desc: "Next subtitle line", key: "]", run: (p) => p.cueJump(1) },
  { id: "repeatLine", desc: "Replay the current subtitle line", key: "r", run: (p) => p.cueJump(0) },
  { id: "skipSilence", desc: "Skip silence on / off (lectures)", key: "", run: (p) => p.setSkipSilence(!p.silence) },
  { id: "mono", desc: "Mono audio on / off", key: "", run: (p) => p.setMono(!p.prefs.get("mono")) },
  { id: "timeMode", desc: "Time display: elapsed, remaining, ends at", key: "", run: (p) => p.timeEl.click() },
  { id: "loadChapters", desc: "Load a chapters file", key: "", run: (p) => p.loadChapterFile() },
  { id: "saveChapters", desc: "Save chapters as WebVTT", key: "", run: (p) => p.saveChapterFile() },
  { id: "queueNext", desc: "Play the next video in your queue", key: "", run: (p) => (p.o.onQueueNext ? p.o.onQueueNext() : toast("Your queue is empty.")) },
  // Round 8
  { id: "sayTime", desc: "Say the time and chapter (screen readers)", key: "w", run: (p) => p.announceTime() },
  // Round 9
  { id: "quickAccess", desc: "Captions & audio quick menu", key: "shift+c", run: (p) => p.openPanel("quick") },
  { id: "subBigger", desc: "Bigger captions", key: "=", run: (p) => p.subSizeStep(1) },
  { id: "subSmaller", desc: "Smaller captions", key: "-", run: (p) => p.subSizeStep(-1) },
];
export const DEFAULT_KEYS = Object.fromEntries(PLAYER_ACTIONS.map((a) => [a.id, a.key]));
export const currentKeymap = () => mergeKeymap(DEFAULT_KEYS, prefs.get("keymap") || {});
export const keyLabel = (id) => { const c = currentKeymap()[id]; return c ? prettyCombo(c) : ""; };

// The "Change player keys" dialog. onChange() re-binds the shortcuts.
export function keysDialog(onChange) {
  const body = h("div.stack.keys-box");
  let listening = null;
  const onKey = (e) => {
    if (!listening) return;
    e.preventDefault(); e.stopPropagation();
    if (e.key === "Escape") { listening = null; draw(); return; }
    const c = comboFromEvent(e);
    if (!c) return;
    if (RESERVED_KEYS.has(c) || /^[0-9]$/.test(c)) { toast(`${prettyCombo(c)} is used by FreeVideo for something else.`); return; }
    const before = currentKeymap();
    const taken = Object.entries(before).find(([id, k]) => k === c && id !== listening);
    prefs.set("keymap", rebind(DEFAULT_KEYS, prefs.get("keymap") || {}, listening, c));
    if (taken) toast(`${prettyCombo(c)} moved from “${PLAYER_ACTIONS.find((a) => a.id === taken[0]).desc}”.`);
    listening = null;
    onChange && onChange();
    draw();
  };
  function draw() {
    const map = currentKeymap();
    const conf = keyConflicts(map);
    body.replaceChildren(
      h("p.muted.small", "Click a key to change it, then press the new key (Esc cancels). Number keys 0–9 always jump to 0–90 %."),
      h("div.list.keys-list", PLAYER_ACTIONS.map((a) => h("div.item",
        h("div.meta", h("div.title", a.desc), map[a.id] !== DEFAULT_KEYS[a.id] ? h("div.sub", "Default: " + (DEFAULT_KEYS[a.id] ? prettyCombo(DEFAULT_KEYS[a.id]) : "none")) : null),
        h("button.btn.sm" + (listening === a.id ? ".primary" : ".ghost") + (conf[map[a.id]] ? ".warn" : ""), { type: "button", onclick: () => { listening = a.id; draw(); } },
          listening === a.id ? "Press a key…" : map[a.id] ? h("kbd", prettyCombo(map[a.id])) : "Not set"),
        map[a.id] ? h("button.icon-btn.sm", { type: "button", "aria-label": "Remove key", title: "Remove key", onclick: () => { prefs.set("keymap", rebind(DEFAULT_KEYS, prefs.get("keymap") || {}, a.id, "")); onChange && onChange(); draw(); } }, vi("close")) : null))));
  }
  draw();
  addEventListener("keydown", onKey, true);
  return dialog({ title: "Player keys", body, wide: true, actions: [
    { label: "Reset all", value: () => { prefs.set("keymap", null); onChange && onChange(); } },
    { label: "Done", primary: true, value: null }] }).finally(() => removeEventListener("keydown", onKey, true));
}
