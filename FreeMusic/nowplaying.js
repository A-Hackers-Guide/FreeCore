// Player UI: the mini player in the dock, the full-screen "Now playing" view
// (big art, visualizer, synced lyrics, queue), the equalizer, speed and sleep timer.
import { h, icon, iconBtn, clear, menu, dialog, fmt, rangeFill, toast, debounce, promptDialog, keepAwake, device } from "../core/core.js";
import * as P from "./player.js";
import { on, onWhile, store, isStream, isSpoken, snapshot, plural, hrefFor } from "./store.js";
import { getLyrics, lyricsSearch, setLyricsChoice, asksBeforeLookup, lyricsOnDevice } from "./sources.js";
import { albumKey, playlists } from "./library.js";
import { artBox, likeButton, toggleLike, trackRow, trackMenu, addToPlaylist, emptyState, errorState, sortable, refocus, chunked, btn, go, sendTrack, sendLabel } from "./ui.js";
import { trackCard, toNotesRoute, lyricsPlain, listenTarget } from "./msgcard.js";
import { openIn } from "../core/core.js";
import { canPiP, openPiP } from "./pip.js";
import { startRadio } from "./radiofrom.js";
import { stars } from "./ratings.js";
import { waveformFor } from "./analysis.js";
import { onAirLine } from "./nowonair.js";
// Screens opened from here load on first use (smaller first load).
const later = (mod, name) => (...args) => import(mod).then((m) => m[name](...args));
const bookmarkNow = later("./books.js", "bookmarkNow");
const openKaraoke = later("./karaoke.js", "openKaraoke");
const openAmbient = later("./karaoke.js", "openAmbient");
const openEffects = later("./effects.js", "openEffects");
const chaptersSheet = later("./chapters.js", "chaptersSheet");
const openLyricsEditor = later("./lrcsync.js", "openLyricsEditor");
import { noteFor, editNote } from "./notes.js";
import { queueTimeLeft } from "./playmath.js";
import { cleanIf } from "../core/clean.js";

const RATES = [0.5, 0.75, 0.8, 0.9, 1, 1.1, 1.2, 1.25, 1.5, 1.75, 2, 2.5, 3];
const SLEEP = [5, 10, 15, 30, 45, 60, 90, 120];
const albumHref = (t) => t.kind === "local" ? "#/local-album/" + albumKey(t) : hrefFor(t);
// Books and podcasts get a bookmark button where songs have a heart.
const likeOrMark = (t, cls) => isSpoken(t) ? iconBtn("bookmark", "Bookmark this spot", () => bookmarkNow(), cls) : likeButton(t, cls);
// "Lyrics & notes to FreeNotes" (core/intents.js): text only, from this device.
export async function saveToNotes(t = P.player.current) {
  const r = t && toNotesRoute(t, { lyrics: lyricsPlain(await lyricsOnDevice(t).catch(() => null)), note: noteFor(t.id) });
  if (!r) { toast("Live radio and web streams can't be saved as a note."); return; }
  openIn("notes", r);
}
// "More" menu shared by Now playing and the mini player.
export function playerMenu(e) {
  const t = P.player.current;
  if (!t) return;
  menu(e, [
    !isStream(t) ? { label: "Full-screen lyrics", icon: "lyrics", onclick: () => openKaraoke() } : null,
    { label: "Ambient view", icon: "tv", onclick: () => openAmbient() },
    { label: "Car mode", icon: "car", onclick: () => go("#/car") },
    canPiP() ? { label: "Mini player window", icon: "pip", onclick: () => openPiP() } : null,
    !isSpoken(t) ? { label: t.kind === "radio" ? "Start station radio" : "Start radio from this song", icon: "radio", onclick: () => startRadio(t) } : null,
    "-",
    { label: "Alarm clock…", icon: "timer", onclick: () => go("#/alarm") },
    { label: "Equalizer…", icon: "tune", onclick: () => openEQ() },
    { label: "Audio effects…", icon: "tune", onclick: () => openEffects() },
    { label: "Parametric EQ…", icon: "tune", onclick: () => import("./peq.js").then((m) => m.openPEQ()) },
    !isStream(t) && !isSpoken(t) ? { label: "Practice (speed, loop, key)…", icon: "speed", onclick: () => import("./practice.js").then((m) => m.openPractice()) } : null,
    t.kind === "radio" ? { label: "Record this station…", icon: "record", onclick: () => import("./radiorec.js").then((m) => m.recordStation(t)) } : null,
    !isSpoken(t) && t.kind !== "radio" ? { label: "Song of the day card…", icon: "share", onclick: () => import("./cards.js").then((m) => m.songOfTheDay(t)) } : null,
    isSpoken(t) ? { label: P.getChapters().length ? `Chapters (${P.getChapters().length})` : "Chapters", icon: "listView", onclick: () => chaptersSheet() } : null,
    isSpoken(t) && t.transcript ? { label: "Transcript", icon: "subtitles", onclick: () => import("./transcripts.js").then((m) => m.transcriptSheet(t)) } : null,
    isSpoken(t) ? { label: P.smartSpeedInfo().on ? "Smart speed: on" : "Smart speed: off", icon: "speed", onclick: () => { const on = !P.smartSpeedInfo().on; P.setSmartSpeed(on); toast(on ? "Smart speed on: silences are skipped (works for audiobooks and downloaded episodes)." : "Smart speed off."); } } : null,
    !isStream(t) ? { label: "Lyrics & notes to FreeNotes", icon: "note", onclick: () => saveToNotes(t) } : null,
    { label: "Sleep & focus sounds", icon: "sleep", onclick: () => go("#/sounds") },
    "-",
    { label: "Song options…", icon: "more", onclick: () => setTimeout(() => trackMenu(e, t), 0) },
  ]);
}

function playIcon(btnEl) {
  const playing = P.player.playing || P.player.buffering;
  btnEl.innerHTML = icon(playing ? "pause" : "play");
  btnEl.setAttribute("aria-label", playing ? "Pause" : "Play");
  btnEl.title = playing ? "Pause (Space)" : "Play (Space)";
  btnEl.classList.toggle("busy", P.player.buffering);
}
function repeatBtn(b) {
  const r = P.player.repeat;
  b.innerHTML = icon(r === "one" ? "repeatOne" : "repeat");
  b.classList.toggle("on", r !== "off");
  const l = r === "off" ? "Repeat: off" : r === "all" ? "Repeat: all" : "Repeat: one";
  b.setAttribute("aria-label", l); b.title = l;
}
function shuffleBtn(b) {
  b.classList.toggle("on", P.player.shuffle);
  b.setAttribute("aria-pressed", String(P.player.shuffle));
  const l = P.player.shuffle ? "Shuffle: on" : "Shuffle: off";
  b.setAttribute("aria-label", l); b.title = l;
}
function volumeControl() {
  const b = iconBtn("volume", "Mute (M)", () => P.toggleMute());
  const r = h("input.range.vol", { type: "range", min: 0, max: 100, step: 1, value: Math.round(P.player.volume * 100), "aria-label": "Volume" });
  const fill = rangeFill(r);
  r.addEventListener("input", () => P.setVolume(r.value / 100));
  const sync = () => {
    const m = P.player.muted || P.player.volume === 0;
    b.innerHTML = icon(m ? "volumeOff" : "volume");
    b.setAttribute("aria-label", m ? "Unmute (M)" : "Mute (M)");
    if (document.activeElement !== r) { r.value = P.player.muted ? 0 : Math.round(P.player.volume * 100); fill(); }
  };
  sync();
  onWhile(b, "mode", sync);
  return h("div.volume", b, r);
}
// A seek slider that doesn't fight the playback position while dragging.
function seekBar(cls, onTimeText) {
  const r = h("input.range." + cls, { type: "range", min: 0, max: 1000, step: 1, value: 0, "aria-label": "Seek" });
  const fill = rangeFill(r);
  let dragging = false;
  r.addEventListener("pointerdown", () => { dragging = true; });
  r.addEventListener("input", () => { const { duration } = P.times(); if (isFinite(duration)) onTimeText && onTimeText((r.value / 1000) * duration, duration); fill(); });
  r.addEventListener("change", () => { const { duration } = P.times(); if (isFinite(duration) && duration > 0) P.seek((r.value / 1000) * duration); dragging = false; });
  r.addEventListener("pointerup", () => { setTimeout(() => { dragging = false; }, 50); });
  // Keyboard: arrows jump 5 s (not 0.1 % of the song), Page Up/Down 30 s, Home/End.
  r.addEventListener("keydown", (e) => {
    const { time, duration } = P.times();
    if (!isFinite(duration) || !duration || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key;
    const to = k === "ArrowRight" || k === "ArrowUp" ? time + 5 : k === "ArrowLeft" || k === "ArrowDown" ? time - 5
      : k === "PageUp" ? time + 30 : k === "PageDown" ? time - 30 : k === "Home" ? 0 : k === "End" ? duration - 1 : null;
    if (to == null) return;
    e.preventDefault(); e.stopPropagation();
    P.seek(Math.max(0, Math.min(duration - 0.5, to)));
  });
  const update = ({ time, duration, live }) => {
    r.disabled = !!live || !isFinite(duration) || !duration;
    r.setAttribute("aria-valuetext", live ? "Live" : `${fmt.time(time)} of ${fmt.time(duration)}`);
    if (dragging) return;
    r.value = isFinite(duration) && duration > 0 ? Math.round((time / duration) * 1000) : live ? 1000 : 0;
    fill();
    onTimeText && onTimeText(time, duration, live);
  };
  return { el: r, update };
}

/* ------------------------------------------------------------ mini player */
export function buildDock(dock) {
  const art = h("button.mini-art", { type: "button", "aria-label": "Open Now playing", onclick: () => go("#/now") });
  const pipB = canPiP() ? iconBtn("pip", "Mini player window (P)", () => openPiP(), "hide-sm") : null;
  const title = h("a.mini-title.ellipsis", { href: "#/now" });
  const sub = h("div.mini-sub.ellipsis");
  const likeSlot = h("span.like-slot");
  const playB = iconBtn("play", "Play", () => P.toggle(), "fill play-btn");
  const prevB = iconBtn("prev", "Previous (Shift+Left)", () => P.prev(), "hide-xs");
  const nextB = iconBtn("next", "Next (Shift+Right)", () => P.next());
  const shuffleB = iconBtn("shuffle", "Shuffle", () => P.setShuffle(!P.player.shuffle), "hide-sm");
  const repeatB = iconBtn("repeat", "Repeat", () => P.cycleRepeat(), "hide-sm");
  const timeEl = h("span.mini-time.hide-sm", "0:00");
  const durEl = h("span.mini-time.hide-sm", "0:00");
  const seek = seekBar("mini-seek", (t, d, live) => { timeEl.textContent = live ? "LIVE" : fmt.time(t); durEl.textContent = live ? "" : fmt.time(d); });
  const el = h("div.mini", { role: "region", "aria-label": "Player", hidden: true },
    h("div.mini-row",
      h("div.mini-left", art, h("div.mini-info", title, sub), likeSlot),
      h("div.mini-center",
        h("div.mini-controls", shuffleB, prevB, playB, nextB, repeatB),
        h("div.mini-seekrow.hide-sm", timeEl, seek.el, durEl)),
      h("div.mini-right.hide-sm", volumeControl(),
        iconBtn("queue", "Queue (Q)", () => go("#/now?tab=queue")),
        pipB,
        iconBtn("fullscreen", "Now playing", () => go("#/now")))),
    h("div.mini-progress-line", h("i")));
  const line = el.querySelector(".mini-progress-line i");
  // Screen readers hear what starts playing (not on page load, not on every tick).
  const live = h("div.sr-only", { role: "status", "aria-live": "polite", "aria-atomic": "true" });
  let lastSaid = P.player.current ? P.player.current.qid : null, sayT = 0;
  on("track", (t) => {
    if (!t || t.qid === lastSaid) return;
    lastSaid = t.qid;
    clearTimeout(sayT);
    sayT = setTimeout(() => { live.textContent = `Now playing: ${t.title}${t.artist && t.kind !== "radio" ? ", by " + t.artist : t.kind === "radio" ? ", live radio" : ""}.`; }, 600);
  });
  on("queueend", () => { live.textContent = "End of the queue."; });
  dock.append(el, live);
  const onTrack = (t) => {
    el.hidden = !t;
    if (!t) return;
    clear(art).append(artBox(t, "thumb"));
    title.textContent = cleanIf(t.title);
    sub.textContent = cleanIf(t.kind === "radio" ? "Live radio · " + (t.artist || "") : t.artist || "");
    clear(likeSlot).append(likeOrMark(t));
    el.classList.toggle("radio", t.kind === "radio");
  };
  on("track", onTrack);
  on("state", () => { playIcon(playB); el.classList.toggle("buffering", P.player.buffering); });
  on("time", (tm) => {
    seek.update(tm);
    line.style.width = tm.live ? "100%" : isFinite(tm.duration) && tm.duration > 0 ? (tm.time / tm.duration) * 100 + "%" : "0%";
  });
  on("mode", () => { shuffleBtn(shuffleB); repeatBtn(repeatB); });
  onTrack(P.player.current);
  playIcon(playB); shuffleBtn(shuffleB); repeatBtn(repeatB);
  seek.update(P.times());
}

/* ------------------------------------------------------------ now playing */
export function nowPage(query) {
  const t0 = P.player.current;
  if (!t0) {
    return h("div.page", emptyState("music", "Nothing playing", "Pick a station, an album or one of your own songs.",
      h("a.btn.primary", { href: "#/radio" }, "Listen to radio"), h("a.btn", { href: "#/" }, "Browse music"), h("a.btn.ghost", { href: "#/library" }, "Your library")));
  }
  let tab = ["lyrics", "queue"].includes(query.tab) ? query.tab : store.get("npTab", "lyrics");
  const bg = h("div.np-bg", { "aria-hidden": "true" });
  const stage = h("div.np-stage");
  const canvas = h("canvas.np-viz", { "aria-hidden": "true" });
  const titleEl = h("h1.np-title");
  const subEl = h("p.np-sub");
  const note = h("p.np-note");
  const starSlot = h("div.np-stars");
  const noteSlot = h("div");
  const drawNote = () => {
    const t = P.player.current, n = t ? noteFor(t.id) : "";
    clear(noteSlot).append(n ? h("p.np-songnote", { role: "button", tabindex: "0", title: "Edit note", "aria-label": "Your note: " + n + ". Activate to edit.",
      onclick: () => editNote(t), onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); editNote(t); } } }, n) : "");
  };
  const timeEl = h("span.np-time"), durEl = h("span.np-time");
  const seek = seekBar("np-seek", (t, d, live) => { timeEl.textContent = live ? "" : fmt.time(t); durEl.textContent = live ? "LIVE" : fmt.time(d); });
  const wave = waveSeek(seek.el);
  const playB = iconBtn("play", "Play", () => P.toggle(), "fill lg play-btn");
  const shuffleB = iconBtn("shuffle", "Shuffle (S)", () => P.setShuffle(!P.player.shuffle));
  const repeatB = iconBtn("repeat", "Repeat (R)", () => P.cycleRepeat());
  const likeSlot = h("span");
  const speedB = h("button.btn.ghost.sm.speed", { type: "button", "aria-label": "Playback speed", onclick: (e) => speedMenu(e) });
  const sleepB = iconBtn("sleep", "Sleep timer", (e) => sleepMenu(e));
  const vizB = iconBtn("equalizer", "Visualizer (right-click for styles)", () => toggleViz());
  // FreeMessenger card for what's playing; hidden for your own files and web streams (no card).
  const sendB = iconBtn("chat", sendLabel(), () => sendTrack(P.player.current), "msg-send");
  // Listen along, live, in a chat (listenalong.js): online albums and stations.
  const listenB = iconBtn("devices", "Listen along in a chat", () => import("./listenalong.js").then((m) => m.startListenAlong()), "listen-along");
  vizB.addEventListener("contextmenu", (e) => { e.preventDefault(); vizStyleMenu(e, () => { if (vizOn) { viz.stop(); applyViz(); } }); });
  const eqB = iconBtn("tune", "Equalizer", () => openEQ());
  // A-B repeat: tap at A, tap at B, tap again to clear.
  const abB = h("button.btn.ghost.sm.ab-btn", { type: "button", title: "A-B repeat", "aria-label": "A-B repeat", onclick: () => {
    const r = P.cycleAB();
    toast(!r ? "A-B repeat off." : r.b == null ? `A set at ${fmt.time(r.a)}. Tap again to set B.` : `Repeating ${fmt.time(r.a)} to ${fmt.time(r.b)}.`, { ms: 1600 });
  } }, "A-B");
  const syncAB = () => { const r = P.abInfo(); abB.classList.toggle("on", !!r); abB.textContent = !r ? "A-B" : r.b == null ? "A-…" : "A-B ✓"; };
  // Spoken word: replay 15 s / skip 30 s instead of shuffle / repeat.
  const backB = h("button.icon-btn.skip-btn", { type: "button", "aria-label": "Back 15 seconds", title: "Back 15 seconds", onclick: () => P.seekBy(-15) }, "−15");
  const fwdB = h("button.icon-btn.skip-btn", { type: "button", "aria-label": "Forward 30 seconds", title: "Forward 30 seconds", onclick: () => P.seekBy(30) }, "+30");
  const ctrls = h("div.np-controls");
  const side = h("div.np-side");
  const tabsEl = h("div.chips.tabs.np-tabs", { role: "tablist" });
  const panel = h("div.np-panel");
  const page = h("div.np",
    bg,
    h("div.np-main",
      h("div.np-top", iconBtn("back", "Close", () => (history.length > 1 ? history.back() : go("#/"))), h("span.np-from.muted.small"),
        h("div.row.np-top-actions", iconBtn("car", "Car mode (C)", () => go("#/car"), "hide-xs"), canPiP() ? iconBtn("pip", "Mini player window (P)", () => openPiP()) : null, sendB, listenB, iconBtn("more", "More options", (e) => playerMenu(e)))),
      stage,
      h("div.np-meta", h("div.grow", titleEl, subEl, onAirLine(), starSlot, noteSlot), likeSlot),
      h("div.np-seekrow", timeEl, wave.el, durEl),
      ctrls,
      h("div.np-extras", volumeControl(), h("span.grow"), speedB, abB, sleepB, eqB, vizB, iconBtn("playlistAdd", "Add to playlist", () => P.player.current && addToPlaylist([P.player.current]))),
      note),
    h("div.np-side-wrap", side));
  side.append(tabsEl, panel);

  // Artwork / visualizer
  let vizOn = store.get("viz", false);
  const viz = makeVisualizer(canvas);
  function toggleViz() {
    if (device.lowEnd && !vizOn) { toast("The visualizer is off to save battery and data on this device. Change it in Settings → This device."); return; }
    vizOn = !vizOn;
    store.set("viz", vizOn);
    applyViz();
  }
  function applyViz() {
    const t = P.player.current;
    const ok = t && P.processingFor(t) && !device.lowEnd;
    vizB.hidden = device.lowEnd;
    vizB.classList.toggle("on", vizOn && ok);
    vizB.setAttribute("aria-pressed", String(vizOn && ok));
    if (vizOn && ok && viz.start()) stage.classList.add("viz");
    else { viz.stop(); stage.classList.remove("viz"); if (vizOn && t && !ok && !device.lowEnd) toast(t.kind === "podcast" ? "The visualizer works for podcast episodes once they're downloaded." : "The visualizer isn't available for radio: stations don't allow audio analysis."); }
  }

  const drawTrack = () => {
    const t = P.player.current;
    if (!t) { go("#/"); return; }
    bg.style.removeProperty("--np-art");
    const a = artBox(t, "np-art");
    clear(stage).append(a, canvas);
    const img = () => { const i = a.querySelector("img"); if (i && (i.currentSrc || i.src)) bg.style.setProperty("--np-art", `url("${i.currentSrc || i.src}")`); };
    setTimeout(img, 400); setTimeout(img, 1500);
    titleEl.textContent = cleanIf(t.title);
    const ah = albumHref(t);
    clear(subEl).append(
      (t.kind === "local" || t.kind === "archive") && t.artist ? h("a", { href: "#/artist/" + encodeURIComponent(t.artist) }, t.artist)
        : isSpoken(t) && ah && t.artist === t.album ? null : h("span", t.artist || ""),
      t.album && ah && !(isSpoken(t) && t.artist === t.album) ? h("span.muted", " · ") : null, t.album && ah ? h("a", { href: ah }, t.album) : null);
    page.querySelector(".np-from").textContent = { radio: "Live radio", archive: "Internet Archive", local: "Your library", podcast: "Podcast", book: "Audiobook · LibriVox" }[t.kind] || "Web stream";
    clear(likeSlot).append(likeOrMark(t, "lg2"));
    sendB.hidden = !trackCard(t);
    listenB.hidden = !listenTarget(t);
    clear(starSlot).append(!isStream(t) && !isSpoken(t) ? stars(t, { size: "sm" }) : "");
    drawNote();
    wave.load(t);
    const stream = isStream(t);
    const spoken = isSpoken(t);
    const fx = P.processingFor(t);
    note.textContent = stream ? "Equalizer and visualizer don't apply to radio streams: most stations don't allow browsers to process their audio."
      : !fx ? "Equalizer, normalisation and visualizer apply to this episode once it's downloaded (its host doesn't allow audio processing while streaming)." : "";
    note.hidden = !note.textContent;
    speedB.disabled = stream; eqB.disabled = !fx; abB.disabled = stream;
    speedB.textContent = (stream ? 1 : P.player.rate) + "×";
    clear(ctrls).append(spoken ? backB : shuffleB, iconBtn("prev", spoken ? "Previous chapter / episode" : "Previous", () => P.prev(), "lg2"), playB,
      iconBtn("next", spoken ? "Next chapter / episode" : "Next", () => P.next(), "lg2"), spoken ? fwdB : repeatB);
    page.classList.toggle("spoken", spoken);
    syncAB();
    applyViz();
  };
  const drawTabs = () => {
    clear(tabsEl).append(...[["lyrics", "Lyrics"], ["queue", `Queue (${P.player.queue.length})`]].map(([k, l]) =>
      h("button.chip" + (k === tab ? ".on" : ""), { type: "button", role: "tab", "aria-selected": String(k === tab), onclick: () => { tab = k; store.set("npTab", k); drawTabs(); drawPanel(); } }, l)));
  };
  let panelOff = null;
  const drawPanel = () => {
    if (panelOff) panelOff();
    const p = tab === "queue" ? queuePanel() : lyricsPanel();
    panelOff = p.off;
    clear(panel).append(p.el);
  };
  drawTrack(); drawTabs(); drawPanel();
  playIcon(playB); shuffleBtn(shuffleB); repeatBtn(repeatB);
  seek.update(P.times());
  onWhile(page, "track", () => { drawTrack(); if (tab === "lyrics") drawPanel(); });
  onWhile(page, "queue", drawTabs);
  onWhile(page, "ab", syncAB);
  onWhile(page, "notes", drawNote);
  onWhile(page, "state", () => playIcon(playB));
  onWhile(page, "time", (tm) => { seek.update(tm); wave.progress(tm); });
  onWhile(page, "analysis", (d) => { const t = P.player.current; if (t && d && (d.id === t.id || d.id === t.fileId)) wave.load(t); });
  onWhile(page, "mode", () => { shuffleBtn(shuffleB); repeatBtn(repeatB); const t = P.player.current; speedB.textContent = (t && !isStream(t) ? P.player.rate : 1) + "×"; });
  onWhile(page, "sleep", (s) => { sleepB.classList.toggle("on", !!s); sleepB.title = sleepLabel(s); });
  const sl = P.sleepInfo();
  if (sl) { sleepB.classList.add("on"); }
  return page;
}

function speedMenu(e) {
  const t = P.player.current;
  if (!t || isStream(t)) return;
  const sp = isSpoken(t);
  menu(e, [
    { label: sp ? "Speed for podcasts & audiobooks" : "Speed for music", icon: "speed" },
    "-",
    ...RATES.map((r) => ({ label: (r === 1 ? "Normal (1×)" : r + "×") + (Math.abs(P.player.rate - r) < 0.01 ? "  ✓" : ""), icon: "speed", onclick: () => P.setRate(r) })),
  ]);
}
const endLabel = () => { const t = P.player.current; return t && t.kind === "podcast" ? "End of this episode" : t && t.kind === "book" ? "End of this chapter" : "End of this song"; };
export const sleepLabel = (s) => !s ? "Sleep timer" : s.mode === "track" ? "Stops at the end of this one" : s.mode === "queue" ? "Stops when the queue ends"
  : s.mode === "songs" ? `Stops after ${plural(s.left, "more song")}` : `Stops in ${Math.ceil(s.left / 60000)} min`;
export async function customSleep() {
  const v = await promptDialog("Sleep timer", { label: "Minutes (1-600)", value: "20", okLabel: "Start", type: "number" });
  const m = Math.round(+v);
  if (v == null) return;
  if (!(m >= 1 && m <= 600)) return toast("Enter between 1 and 600 minutes.");
  P.setSleep(m); toast(`Playback will stop in ${m} minutes.`);
}
export async function sleepAfterSongs(n) {
  if (n == null) { const v = await promptDialog("Stop after how many songs?", { label: "Songs (counting this one)", value: "3", okLabel: "Start", type: "number" }); if (v == null) return; n = Math.round(+v); }
  if (!(n >= 1 && n <= 200)) return toast("Enter between 1 and 200 songs.");
  P.setSleep("songs", { songs: n }); toast(n === 1 ? "Playback will stop at the end of this one." : `Playback will stop after ${n} songs.`);
}
function sleepMenu(e) {
  const s = P.sleepInfo();
  const fade = P.sleepFadeSec();
  const anchor = e && e.target && e.target.closest ? e.target.closest("button") || e.target : e;
  menu(e, [
    s ? { label: sleepLabel(s), icon: "timer" } : null,
    s && s.mode === "time" ? { label: "Add 10 minutes", icon: "add", onclick: () => { P.extendSleep(10); toast(sleepLabel(P.sleepInfo()) + "."); } } : null,
    s ? { label: "Turn off sleep timer", icon: "close", onclick: () => { P.setSleep(null); toast("Sleep timer off."); } } : null,
    s ? "-" : null,
    ...SLEEP.map((m) => ({ label: m < 60 ? `${m} minutes` : `${m / 60} hour${m > 60 ? "s" : ""}`, icon: "sleep", onclick: () => { P.setSleep(m); toast(`Playback will stop in ${m} minutes.`); } })),
    { label: "Custom minutes…", icon: "timer", onclick: () => customSleep() },
    { label: endLabel(), icon: "sleep", onclick: () => { P.setSleep("track"); toast(`Playback will stop at the ${endLabel().toLowerCase()}.`); } },
    { label: "After a number of songs…", icon: "queue", onclick: () => sleepAfterSongs() },
    { label: "When the queue ends", icon: "queue", onclick: () => { P.setSleep("queue"); toast("Playback will stop when the queue ends (repeat is ignored)."); } },
    "-",
    { label: `Fade out: ${fade >= 60 ? fade / 60 + " min" : fade + " s"} (change)`, icon: "volume", onclick: () => menu(anchor, [[0, "No fade"], [15, "15 seconds"], [60, "1 minute"], [180, "3 minutes"], [300, "5 minutes"], [600, "10 minutes"]].map(([v, l]) =>
      ({ label: l + (v === fade ? "  ✓" : ""), icon: "volume", onclick: () => { store.set("sleepFade", v); toast(`Sleep timer fades out over ${l.toLowerCase()}.`); } }))) },
  ]);
}

/* --------------------------------------------------------------- queue */
function queuePanel() {
  const box = h("div.queue-panel");
  const render = () => {
    const q = P.player.queue, idx = P.player.index;
    const prevFocus = box._inner && box._inner.dataset.refocus;
    if (!q.length) { clear(box).append(emptyState("queue", "The queue is empty", "Play something to fill it up.")); return; }
    const upcoming = q.length - idx - 1;
    const left = queueTimeLeft(q, idx, P.times().time, P.player.rate);
    const ends = left.sec > 0 ? new Date(Date.now() + left.sec * 1000) : null;
    const hasDupes = new Set(q.map((t) => t.id)).size < q.length;
    const list = h("div.list.tracks.queue-list");
    const wrap = chunked(list, q, (t, i) => {
      const row = trackRow(t, {
        idx: i, drag: true, noLike: true,
        sub: (t.kind === "radio" ? "Radio · " : "") + (t.artist || ""),
        onPlay: () => P.jump(i),
        // Up / down buttons reorder with a remote or keyboard (drag works too).
        actions: h("span.q-actions",
          i > 0 ? iconBtn("back", "Move " + t.title + " up", (e) => { e.stopPropagation(); box._qfocus = { i: i - 1, cls: ".q-up" }; P.move(i, i - 1); }, "q-move q-up") : null,
          i < q.length - 1 ? iconBtn("back", "Move " + t.title + " down", (e) => { e.stopPropagation(); box._qfocus = { i: i + 1, cls: ".q-down" }; P.move(i, i + 1); }, "q-move q-down") : null,
          iconBtn("close", "Remove " + t.title + " from the queue", (e) => { e.stopPropagation(); P.removeAt(i); })),
        ctx: { extra: [{ label: "Remove from queue", icon: "remove", onclick: () => P.removeAt(i) }], noRemove: true },
      });
      row.classList.toggle("current", i === idx);
      row.classList.toggle("played", i < idx);
      if (i === idx) row.setAttribute("aria-current", "true");
      return row;
    }, 200);
    sortable(list, (from, to) => P.move(from, to));
    box._inner = list;
    clear(box).append(
      h("div.row.wrap.queue-head",
        h("span.muted.small.grow", upcoming > 0 ? `${plural(upcoming, "song")} up next` : "Last song in the queue",
          ends ? h("span.queue-ends", ` · ${fmt.duration(left.sec)} left${left.unknown ? "+" : ""}, ends about ${fmt.clock(ends)}`) : null),
        hasDupes ? btn("remove", "Duplicates", () => { const n = P.dedupeQueue(); toast(n ? `Removed ${plural(n, "repeated song")}.` : "No repeats in the queue.", { ms: 1800 }); }, "ghost sm") : null,
        P.undoLabel() ? btn("history", "Undo", () => { const l = P.undoQueue(); if (l) toast(`Undid "${l}".`, { ms: 1500 }); }, "ghost sm") : null,
        P.queueHistory().length ? btn("queue", "Earlier", (e) => earlierQueues(e), "ghost sm") : null,
        btn("playlistAdd", "Save", () => saveQueue(), "ghost sm"),
        btn("delete", "Clear", () => { P.clearQueue(); toast("Cleared the queue. The current song keeps playing."); }, "ghost sm")),
      wrap);
    if (box._qfocus) {
      // Keep focus on the same move button after reordering with a remote.
      const { i, cls } = box._qfocus; box._qfocus = null;
      const row = list.querySelector(`[data-idx="${i}"]`);
      const b = row && (row.querySelector(cls) || row.querySelector(".q-move") || row.querySelector("button"));
      if (b) b.focus();
    } else if (prevFocus != null) { list.dataset.refocus = prevFocus; refocus(list); }
    else requestAnimationFrame(() => { const c = list.querySelector(".current"); if (c && box.isConnected) box.scrollTop = Math.max(0, c.offsetTop - 60); });
  };
  render();
  const offs = [onWhile(box, "queue", render), onWhile(box, "track", render), onWhile(box, "undo", render)];
  return { el: box, off: () => offs.forEach((f) => f()) };
}
function earlierQueues(e) {
  const list = P.queueHistory();
  menu(e, [{ label: "Earlier queues", icon: "history" }, "-", ...list.map((q, i) => ({ label: `${q.title || "Queue"} + ${q.n - 1} more · ${fmt.ago ? fmt.ago(q.at) : new Date(q.at).toLocaleTimeString()}`, icon: "queue", onclick: () => { P.restoreQueue(i); toast("Queue restored."); } }))]);
}
async function saveQueue() {
  const q = P.player.queue;
  if (!q.length) return;
  const name = await promptDialog("Save queue as playlist", { label: "Name", value: "Queue " + new Date().toLocaleDateString(), okLabel: "Save" });
  if (name == null) return;
  const p = await playlists.create(name || "Queue", q.map(snapshot));
  toast(`Saved "${p.name}".`, { action: "Open", onAction: () => go("#/playlist/" + p.id) });
}

/* --------------------------------------------------------------- lyrics */
function lyricsPanel() {
  const box = h("div.lyrics-panel", { tabindex: "-1" });
  let lines = null, els = [], cur = -1, tok = 0, userScroll = 0;
  const t = P.player.current;
  const offs = [];
  const quietScroll = () => { userScroll = Date.now(); };
  box.addEventListener("wheel", quietScroll, { passive: true });
  box.addEventListener("touchmove", quietScroll, { passive: true });

  const render = (v) => {
    lines = null; els = []; cur = -1;
    if (!v && asksBeforeLookup(t)) {
      // Your own songs: nothing is looked up online until you say so.
      clear(box).append(emptyState("lyrics", "No lyrics on this device", "Look them up online? That sends this song's artist and title to the free lyrics service.",
        btn("search", "Look up online", () => load(true, true), "sm"),
        btn("check", "Always for my songs", () => { store.set("lyricsOnline", true); load(true, true); }, "ghost sm"),
        btn("edit", "Write & sync", () => openLyricsEditor(t, v).then((nv) => { if (nv) render(nv); }), "ghost sm")));
      return;
    }
    if (!v || (!v.synced && !v.plain && !v.instrumental)) {
      clear(box).append(emptyState("lyrics", "No lyrics found", `We couldn't find lyrics for “${t.title}”.`, btn("search", "Search lyrics", () => manual(), "ghost sm"),
        btn("edit", "Write & sync", () => openLyricsEditor(t, v).then((nv) => { if (nv) render(nv); }), "ghost sm")));
      return;
    }
    const own = v.source === "Embedded in the file" || v.source === "Your timing" || v.source === "LRC file next to the song";
    const foot = h("p.lyrics-foot.muted.small", `Lyrics: ${v.source || "LRCLIB"}${own ? "" : " via LRCLIB.net"} · `, h("button.linkish", { type: "button", onclick: () => manual() }, "Wrong lyrics?"),
      " · ", h("button.linkish", { type: "button", onclick: () => openLyricsEditor(t, v).then((nv) => { if (nv) render(nv); }) }, v.synced ? "Edit timing" : "Sync these lyrics"),
      " · ", h("button.linkish.np-tonotes", { type: "button", onclick: () => saveToNotes(t) }, "Save to FreeNotes"));
    if (v.synced && v.synced.length) {
      lines = v.synced;
      const wrap = h("div.lrc", { role: "list" });
      els = lines.map((l) => h("button.lrc-line" + (l.text ? "" : ".gap"), { type: "button", role: "listitem", onclick: () => { P.seek(l.t); userScroll = 0; }, title: "Jump to " + fmt.time(l.t) }, cleanIf(l.text) || "♪"));
      wrap.append(...els);
      clear(box).append(h("p.lyrics-badge.small.muted", h("span", { html: icon("lyrics"), style: "display:contents" }), h("span.grow", "Synced lyrics: tap a line to jump there"),
        h("button.btn.ghost.sm", { type: "button", onclick: () => openKaraoke() }, h("span", { html: icon("fullscreen"), style: "display:contents" }), "Full screen")), wrap, foot);
      sync(P.times().time);
    } else if (v.plain) {
      clear(box).append(h("p.lyrics-badge.small.muted", "Lyrics (not time-synced)"), h("div.plain-lyrics", cleanIf(v.plain)), foot);
    } else {
      clear(box).append(emptyState("music", "Instrumental", "This track has no lyrics."), foot);
    }
  };
  const sync = (time) => {
    if (!lines) return;
    let lo = 0, hi = lines.length - 1, i = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (lines[m].t <= time + 0.25) { i = m; lo = m + 1; } else hi = m - 1; }
    if (i === cur) return;
    if (cur >= 0 && els[cur]) els[cur].classList.remove("on");
    els.forEach((e, k) => e.classList.toggle("past", k < i));
    cur = i;
    if (i < 0) return;
    els[i].classList.add("on");
    if (Date.now() - userScroll > 4000 && box.isConnected) {
      const el = els[i];
      const top = el.offsetTop - box.clientHeight / 2 + el.offsetHeight / 2;
      box.scrollTo({ top, behavior: document.documentElement.hasAttribute("data-reducemotion") ? "auto" : "smooth" });
    }
  };
  const load = async (force, online) => {
    const my = ++tok;
    if (!t) return;
    if (isSpoken(t)) {
      const saved = P.smartSpeedInfo().saved;
      clear(box).append(emptyState(t.kind === "podcast" ? "podcast" : "bookmark", t.kind === "podcast" ? "Podcast episode" : "Audiobook chapter", "Speed, skip ±15/30 s, bookmarks (B), smart speed and the sleep timer's “end of episode” are in the controls and the ⋯ menu." + (saved > 60 ? ` Smart speed has saved you ${fmt.duration(saved)}.` : ""),
        t.kind === "podcast" ? h("a.btn.ghost.sm", { href: albumHref(t) }, "All episodes") : h("a.btn.ghost.sm", { href: albumHref(t) }, "All chapters"),
        t.transcript ? h("button.btn.ghost.sm", { type: "button", onclick: () => import("./transcripts.js").then((m) => m.transcriptSheet(t)) }, "Transcript") : null));
      return;
    }
    if (isStream(t)) { clear(box).append(emptyState("radio", "Lyrics aren't available for live radio", "Play a song from your library or the Internet Archive to see its lyrics.")); return; }
    clear(box).append(h("div.loading", h("div.spinner"), h("p.muted.small", "Looking for lyrics…")));
    try {
      const v = await getLyrics(t, { force, online });
      if (my === tok) render(v || (online ? { none: true } : v)); // looked online and found nothing
    } catch (e) {
      if (my === tok) clear(box).append(errorState(e, () => load(true), "lyrics"));
    }
  };
  const manual = async () => {
    const input = h("input.input", { type: "search", value: [t.artist !== "Unknown artist" ? t.artist : "", t.title].filter(Boolean).join(" "), "aria-label": "Search lyrics" });
    const res = h("div.list.pick.scroll");
    let close;
    const run = async () => {
      clear(res).append(h("div.loading", h("div.spinner")));
      try {
        const list = await lyricsSearch(input.value);
        clear(res).append(...(list.length ? list.map((r) => h("button.item", { type: "button", onclick: async () => { close(); render(await setLyricsChoice(t, r)); } },
          h("div.meta", h("div.title", r.trackName), h("div.sub", [r.artistName, r.albumName, r.duration ? fmt.time(r.duration) : "", r.syncedLyrics ? "synced" : "plain"].filter(Boolean).join(" · "))))) : [h("p.muted.small", "No results. Try fewer words.")]));
      } catch (e) { clear(res).append(errorState(e, run, "lyrics")); }
    };
    const form = h("form.stack", { onsubmit: (e) => { e.preventDefault(); run(); } }, h("label.search", { html: icon("search") }, input), res);
    dialog({ title: "Search lyrics", body: form, onOpen: (_, c) => { close = c; } });
    run();
  };
  offs.push(onWhile(box, "time", (tm) => sync(tm.time)));
  load(false);
  return { el: box, off: () => offs.forEach((f) => f()) };
}

/* ------------------------------------------------------------ visualizer */
// Several original styles, picked from the visualizer button's context menu
// (or the palette). With "reduce motion" they redraw only 4 times a second
// with heavy smoothing (levels drift instead of flicker), and the particle
// and waveform styles are replaced by bars.
export const VIZ_STYLES = [["bars", "Bars"], ["wave", "Waveform"], ["ring", "Ring"], ["hills", "Hills"], ["dots", "Particles"], ["mirror", "Mirror"]];
export function vizStyleMenu(e, after) {
  const cur = store.get("vizStyle", "bars");
  menu(e, [{ label: "Visualizer style", icon: "equalizer" }, "-", ...VIZ_STYLES.map(([k, l]) => ({ label: l + (k === cur ? "  ✓" : ""), onclick: () => { store.set("vizStyle", k); after && after(); } }))]);
}
function makeVisualizer(canvas) {
  let raf = 0, analyser = null, data = null, wave = null, color = "#e0405e", last = 0;
  const parts = [];
  const draw = (now) => {
    if (!canvas.isConnected) { raf = 0; return; }
    raf = requestAnimationFrame(draw);
    const calm = document.documentElement.hasAttribute("data-reducemotion");
    if (calm && now - last < 250) return;
    last = now;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = canvas.clientWidth * dpr, hgt = canvas.clientHeight * dpr;
    if (!w || !hgt) return;
    if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; }
    const g = canvas.getContext("2d");
    g.clearRect(0, 0, w, hgt);
    // Frequency smoothing only changes the picture (smart speed reads the waveform).
    const sm = calm ? 0.96 : 0.82;
    if (analyser.smoothingTimeConstant !== sm) analyser.smoothingTimeConstant = sm;
    analyser.getByteFrequencyData(data);
    let style = store.get("vizStyle", "bars");
    if (calm && (style === "dots" || style === "wave")) style = "bars";
    const nyq = (analyser.context.sampleRate || 44100) / 2, n = data.length;
    const lo = Math.log(30), hi = Math.log(Math.min(16000, nyq));
    // Log-spaced band levels 0..1.
    const bandsOf = (count) => {
      const out = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const f0 = Math.exp(lo + ((hi - lo) * i) / count), f1 = Math.exp(lo + ((hi - lo) * (i + 1)) / count);
        const a = Math.floor((f0 / nyq) * n), b = Math.max(a + 1, Math.floor((f1 / nyq) * n));
        let v = 0;
        for (let k = a; k < b && k < n; k++) v = Math.max(v, data[k]);
        out[i] = v / 255;
      }
      return out;
    };
    const grad = g.createLinearGradient(0, hgt, 0, 0);
    grad.addColorStop(0, color);
    grad.addColorStop(1, "rgba(255,255,255,0.85)");
    if (style === "wave") {
      analyser.getByteTimeDomainData(wave);
      g.lineWidth = 3 * dpr; g.strokeStyle = color; g.lineJoin = "round";
      g.beginPath();
      for (let i = 0; i < wave.length; i += 4) { const x = (i / wave.length) * w, y = (wave[i] / 255) * hgt; i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
      g.globalAlpha = 0.35; g.lineWidth = 9 * dpr; g.stroke(); g.globalAlpha = 1;
    } else if (style === "ring") {
      const b = bandsOf(64), cx = w / 2, cy = hgt / 2, r0 = Math.min(w, hgt) * 0.24;
      g.strokeStyle = grad; g.lineWidth = Math.max(2, (Math.PI * 2 * r0) / 64 * 0.55); g.lineCap = "round";
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2 - Math.PI / 2, len = r0 * 0.15 + b[i] ** 1.3 * r0 * 0.95;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len)); g.stroke();
      }
      const bass = (b[0] + b[1] + b[2]) / 3;
      g.globalAlpha = 0.25 + bass * 0.5; g.fillStyle = color; g.beginPath(); g.arc(cx, cy, r0 * (0.55 + bass * 0.3), 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
    } else if (style === "hills") {
      const b = bandsOf(48);
      for (let layer = 2; layer >= 0; layer--) {
        g.globalAlpha = 0.35 + (2 - layer) * 0.3; g.fillStyle = layer ? color : grad;
        g.beginPath(); g.moveTo(0, hgt);
        for (let i = 0; i <= 48; i++) {
          const v = b[Math.min(47, i)] ** 1.5 * (1 - layer * 0.25), x = (i / 48) * w, y = hgt - v * hgt * 0.9 - layer * 6 * dpr;
          if (i === 0) g.lineTo(x, y); else { const px = ((i - 0.5) / 48) * w; g.quadraticCurveTo(px, y, x, y); }
        }
        g.lineTo(w, hgt); g.closePath(); g.fill();
      }
      g.globalAlpha = 1;
    } else if (style === "dots") {
      const b = bandsOf(32), bass = (b[0] + b[1] + b[2] + b[3]) / 4, treble = (b[24] + b[26] + b[28]) / 3;
      const want = 60 + Math.round(bass * 140);
      while (parts.length < want) parts.push({ x: Math.random() * w, y: Math.random() * hgt, vx: (Math.random() - 0.5) * dpr, vy: (Math.random() - 0.5) * dpr, r: (1 + Math.random() * 2.5) * dpr, hue: Math.random() });
      parts.length = Math.min(parts.length, 220);
      for (const p of parts) {
        p.x += p.vx * (1 + bass * 6); p.y += p.vy * (1 + bass * 6) - treble * 0.6 * dpr;
        if (p.x < 0) p.x += w; if (p.x > w) p.x -= w; if (p.y < 0) p.y += hgt; if (p.y > hgt) p.y -= hgt;
        g.globalAlpha = 0.35 + p.hue * 0.6; g.fillStyle = p.hue > 0.6 ? "#fff" : color;
        g.beginPath(); g.arc(p.x, p.y, p.r * (1 + bass * 1.8), 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
    } else {
      const bars = Math.max(24, Math.min(72, Math.floor(w / (10 * dpr))));
      const b = bandsOf(bars), bw = w / bars, mirror = style === "mirror";
      g.fillStyle = grad;
      for (let i = 0; i < bars; i++) {
        const bh = Math.max(2 * dpr, b[i] ** 1.4 * hgt * (mirror ? 0.46 : 0.92));
        const x = i * bw + bw * 0.18, bwid = bw * 0.64, r = Math.min(bwid / 2, 6 * dpr);
        g.beginPath();
        if (mirror) { const y = hgt / 2 - bh; if (g.roundRect) g.roundRect(x, y, bwid, bh * 2, r); else g.rect(x, y, bwid, bh * 2); }
        else if (g.roundRect) g.roundRect(x, hgt - bh, bwid, bh, [r, r, 0, 0]); else g.rect(x, hgt - bh, bwid, bh);
        g.fill();
      }
    }
  };
  return {
    start() {
      analyser = P.getAnalyser();
      if (!analyser) return false;
      data = new Uint8Array(analyser.frequencyBinCount);
      wave = new Uint8Array(analyser.fftSize);
      color = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || color;
      if (!raf) raf = requestAnimationFrame(draw);
      return true;
    },
    stop() { cancelAnimationFrame(raf); raf = 0; parts.length = 0; },
  };
}

/* ------------------------------------------------------- waveform seek bar */
// The song's waveform (measured on this device, see analysis.js) drawn behind
// the seek slider; the played part is in the accent colour. Falls back to the
// plain slider when the song can't be measured.
function waveSeek(range) {
  const canvas = h("canvas.wave-canvas", { "aria-hidden": "true" });
  const el = h("div.wave-seek", canvas, range);
  let peaks = null, frac = 0, tok = 0;
  const draw = () => {
    if (!peaks || !canvas.isConnected) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * dpr), hh = Math.round(canvas.clientHeight * dpr);
    if (!w || !hh) return;
    if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
    const g = canvas.getContext("2d");
    g.clearRect(0, 0, w, hh);
    const cs = getComputedStyle(document.documentElement);
    const acc = cs.getPropertyValue("--accent").trim() || "#e0405e";
    const rest = cs.getPropertyValue("--muted").trim() || "#888";
    const bar = Math.max(2, Math.round(3 * dpr)), gap = Math.max(1, Math.round(dpr)), n = Math.floor(w / (bar + gap));
    for (let i = 0; i < n; i++) {
      const a = Math.floor((i / n) * peaks.length), b = Math.max(a + 1, Math.floor(((i + 1) / n) * peaks.length));
      let v = 0;
      for (let k = a; k < b; k++) v = Math.max(v, peaks[k]);
      const bh = Math.max(dpr * 2, (v / 255) * hh * 0.92);
      g.fillStyle = (i + 0.5) / n <= frac ? acc : rest;
      g.globalAlpha = (i + 0.5) / n <= frac ? 1 : 0.45;
      g.fillRect(i * (bar + gap), (hh - bh) / 2, bar, bh);
    }
    g.globalAlpha = 1;
  };
  let raf = 0;
  const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
  if ("ResizeObserver" in window) new ResizeObserver(later).observe(canvas);
  return {
    el,
    async load(t) {
      const my = ++tok;
      peaks = null; el.classList.remove("has-wave");
      if (!t || isStream(t) || store.get("waveSeek", true) === false) return;
      const p = await waveformFor(t, { compute: !device.lowEnd }).catch(() => null);
      if (my !== tok || !p) return;
      peaks = p; el.classList.add("has-wave"); later();
    },
    progress(tm) {
      const f = isFinite(tm.duration) && tm.duration > 0 ? tm.time / tm.duration : 0;
      if (Math.abs(f - frac) * (canvas.clientWidth || 300) < 1.5) return;
      frac = f; if (peaks) later();
    },
  };
}

/* -------------------------------------------------------------- equalizer */
export function openEQ() {
  const e = P.getEQ();
  const t = P.player.current;
  const sw = h("input", { type: "checkbox", checked: e.enabled, "aria-label": "Equalizer on" });
  const preset = h("select.input", { "aria-label": "Preset" },
    Object.entries(P.PRESETS).map(([k, p]) => h("option", { value: k, selected: e.preset === k }, p.name)),
    h("option", { value: "custom", selected: e.preset === "custom" }, "Custom"));
  const sliders = P.BANDS.map((f, i) => {
    const val = h("span.eq-val", fmtDb(e.gains[i]));
    const r = h("input.range.eq-range", { type: "range", min: -12, max: 12, step: 0.5, value: e.gains[i], "aria-label": `${f < 1000 ? f + " Hz" : f / 1000 + " kHz"} band`, "aria-orientation": "vertical" });
    const fill = rangeFill(r);
    r.addEventListener("input", () => {
      val.textContent = fmtDb(+r.value);
      const gains = sliders.map((s) => +s.r.value);
      preset.value = "custom";
      if (!sw.checked) sw.checked = true;
      P.setEQ({ gains, preset: "custom", enabled: true });
    });
    return { r, fill, val, el: h("div.eq-band", val, h("div.eq-slot", r), h("span.eq-f", f < 1000 ? String(f) : f / 1000 + "k")) };
  });
  const syncSliders = () => { const g = P.getEQ().gains; sliders.forEach((s, i) => { s.r.value = g[i]; s.fill(); s.val.textContent = fmtDb(g[i]); }); };
  sw.addEventListener("change", () => P.setEQ({ enabled: sw.checked }));
  preset.addEventListener("change", () => { if (preset.value !== "custom") { P.setEQ({ preset: preset.value, enabled: true }); sw.checked = true; syncSliders(); } });
  const body = h("div.stack.eq",
    h("div.row", h("label.row.grow", h("span.switch", sw, h("i")), h("span", "Equalizer")), preset),
    h("label.row.setting", h("div.grow", h("div", "Volume normalisation"), h("div.muted.small", "Evens out loud and quiet songs (Internet Archive, your library, downloads).")),
      h("span.switch", h("input", { type: "checkbox", checked: P.player.normalize, onchange: (e) => P.setNormalize(e.target.checked), "aria-label": "Volume normalisation" }), h("i"))),
    h("div.eq-bands", { role: "group", "aria-label": "Equalizer bands" }, sliders.map((s) => s.el)),
    h("div.row.wrap", btn("history", "Reset to flat", () => { P.setEQ({ preset: "flat" }); preset.value = "flat"; syncSliders(); }, "ghost sm"), btn("tune", "Audio effects…", () => { eqClose && eqClose(); setTimeout(openEffects, 50); }, "ghost sm"), btn("tune", "Parametric & headphone EQ…", () => { eqClose && eqClose(); setTimeout(() => import("./peq.js").then((m) => m.openPEQ()), 50); }, "ghost sm"), h("span.grow"), h("span.muted.small", "Saved automatically")),
    t && isStream(t) ? h("p.note.small", h("span", { html: icon("info") }), "The equalizer works on your own music and Internet Archive songs. Radio stations don't allow browsers to process their audio, so it doesn't apply to them.") : null,
    !(window.AudioContext || window.webkitAudioContext) ? h("p.note.small", "This browser doesn't support Web Audio, so the equalizer isn't available.") : null);
  let eqClose;
  dialog({ title: "Equalizer", body, wide: true, onOpen: (_, c) => { eqClose = c; } });
}
const fmtDb = (v) => (v > 0 ? "+" : "") + (Math.round(v * 10) / 10) + " dB";
