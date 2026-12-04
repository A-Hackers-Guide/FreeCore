// FreeBooks audiobooks: free LibriVox recordings (public-domain books read by
// volunteers), found and streamed from the Internet Archive's "librivoxaudio"
// collection (CORS-enabled; the LibriVox API itself isn't readable by web apps).
// One player for the whole app (it keeps playing while you browse), with
// "read along": track <-> chapter matching so you can switch between reading
// and listening at the same place. Positions are kept on
// this device (localStorage "freebooks.audiopos").
// Player extras: speed 0.5-3x, sleep timer that fades out, bookmarks with notes
// ("freebooks.abmarks"), car mode (huge buttons) and skip silence (Web Audio
// level meter; the Internet Archive serves the MP3s with CORS headers).
import { h, icon, iconBtn, toast, dialog, menu, fetchJSON, cached, fmt, clamp, promptDialog, keepAwake, uid, plural, downloadBlob } from "../core/core.js";
import { store } from "./store.js";
import { webUrl } from "./safe.js";
import { fadeGain, rmsLevel, silenceStep, netMessage, audioMarksMarkdown } from "./logic.js";

const IA = "https://archive.org";
const iaq = (s) => String(s || "").replace(/[():"\\^~*?[\]{}!+\-/]/g, " ").replace(/\s+/g, " ").trim();

export async function findAudiobooks(title, author = "") {
  const t = iaq(title.replace(/[:;(].*$/, "")).split(" ").slice(0, 8).join(" ");
  if (!t) return [];
  const last = iaq(author).split(" ").pop();
  const parts = ["collection:librivoxaudio", `title:(${t})`];
  if (last && last.length > 2) parts.push(`creator:(${last})`);
  const qs = new URLSearchParams({ q: parts.join(" AND "), rows: "12", output: "json" });
  for (const f of ["identifier", "title", "creator", "downloads", "language", "runtime"]) qs.append("fl[]", f);
  qs.append("sort[]", "downloads desc");
  const r = await cached("lv:" + qs, 6 * 3600e3, () => fetchJSON(`${IA}/advancedsearch.php?${qs}`, { timeout: 15000, retries: 0 }));
  const words = t.toLowerCase().split(" ").filter((w) => w.length > 2);
  return ((r.response || {}).docs || [])
    .map((d) => ({ id: d.identifier, title: [].concat(d.title)[0] || d.identifier, creator: [].concat(d.creator || [])[0] || "", downloads: d.downloads || 0, lang: [].concat(d.language || [])[0] || "", runtime: d.runtime || "" }))
    // Skip collections of unrelated short works that just mention a title word.
    .filter((d) => words.every((w) => d.title.toLowerCase().includes(w)) || words.length > 3);
}

const toSec = (v) => { if (!v) return 0; if (/^\d+(\.\d+)?$/.test(v)) return +v; const p = String(v).split(":").map(Number); return p.reduce((s, x) => s * 60 + x, 0); };
export async function loadAudiobook(id) {
  const m = await cached("lvm:" + id, 6 * 3600e3, () => fetchJSON(`${IA}/metadata/${encodeURIComponent(id)}`, { timeout: 20000, retries: 1 }));
  const files = m.files || [];
  const originals = files.filter((f) => /mp3/i.test(f.format || "") && f.source === "original").sort((a, b) => (parseInt(a.track) || 0) - (parseInt(b.track) || 0) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  const small = new Map(files.filter((f) => f.format === "64Kbps MP3").map((f) => [f.original, f]));
  let list = originals.map((f) => { const s = small.get(f.name) || f; return { title: f.title || s.title || f.name.replace(/\.mp3$/i, "").replace(/_/g, " "), file: s.name, dur: toSec(f.length || s.length) }; });
  if (!list.length) list = files.filter((f) => f.format === "64Kbps MP3").sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map((f) => ({ title: f.title || f.name, file: f.name, dur: toSec(f.length) }));
  if (!list.length) throw new Error("This recording has no playable files.");
  const md = m.metadata || {};
  return {
    id, title: [].concat(md.title)[0] || id, creator: [].concat(md.creator || [])[0] || "",
    cover: `${IA}/services/img/${encodeURIComponent(id)}`, url: `https://librivox.org/search?q=${encodeURIComponent([].concat(md.title)[0] || "")}`, page: `${IA}/details/${encodeURIComponent(id)}`,
    tracks: list.map((t) => ({ ...t, url: `${IA}/download/${encodeURIComponent(id)}/${t.file.split("/").map(encodeURIComponent).join("/")}` })),
  };
}

/* ------------------------------------------------------- chapter matching */
const ROMAN = { i: 1, v: 5, x: 10, l: 50, c: 100 };
const roman = (s) => { let n = 0, prev = 0; for (const ch of s.toLowerCase().split("").reverse()) { const v = ROMAN[ch] || 0; n += v < prev ? -v : v; prev = Math.max(prev, v); } return n; };
// First chapter number mentioned in a title: "Chapters 4-5" -> 4, "Chapter XII" -> 12, "07 - Part 2" -> 7.
export function numberIn(title = "") {
  const m = /\b(?:chapters?|chap\.?|ch\.?|letter|stave|book|part|section|canto)\s+(\d+|[ivxlc]+)\b/i.exec(title) || /^\s*(\d+|[ivxlc]+)[\s.:-]/i.exec(title);
  if (!m) return null;
  return /^\d+$/.test(m[1]) ? +m[1] : roman(m[1]) || null;
}
export function rangeIn(title = "") {
  const m = /(\d+)\s*[-–&]\s*(\d+)/.exec(title);
  const a = numberIn(title);
  return a == null ? null : [a, m && +m[1] === a ? +m[2] : a];
}
// chapters: [{ title }] from the reader's spine. Returns the spine index for a track, or -1.
export function chapterForTrack(tracks, ti, chapters) {
  const r = rangeIn(tracks[ti].title);
  if (r) {
    const i = chapters.findIndex((c) => numberIn(c.title) === r[0]);
    if (i >= 0) return i;
  }
  // Proportional fallback, ignoring front matter.
  const firstReal = Math.max(0, chapters.findIndex((c) => numberIn(c.title) != null));
  return clamp(firstReal + Math.round((ti / Math.max(1, tracks.length)) * (chapters.length - firstReal)), 0, chapters.length - 1);
}
export function trackForChapter(tracks, ch, chapters) {
  const n = numberIn((chapters[ch] || {}).title || "");
  if (n != null) {
    const i = tracks.findIndex((t) => { const r = rangeIn(t.title); return r && n >= r[0] && n <= r[1]; });
    if (i >= 0) return i;
  }
  const firstReal = Math.max(0, chapters.findIndex((c) => numberIn(c.title) != null));
  return clamp(Math.floor(((ch - firstReal) / Math.max(1, chapters.length - firstReal)) * tracks.length), 0, tracks.length - 1);
}

/* ---------------------------------------------------------------- player */
// A = { bookId, bookTitle, ab, track, audio }
let A = null;
// The <audio> element can be swapped for a fresh one (turning skip silence off
// unhooks it from Web Audio, which can't be undone on the same element).
let audio = typeof Audio === "function" ? new Audio() : null;
if (audio) audio.preload = "auto";
// Each load gets a number, so a slow "loadedmetadata" from an earlier book or
// track can't seek the one that's playing now.
let loadGen = 0, pendingSeek = null;
function seekWhenReady(t) {
  const gen = ++loadGen;
  pendingSeek = t || null;
  if (!t) return;
  const el = audio;
  el.addEventListener("loadedmetadata", () => { if (gen === loadGen && el === audio) { el.currentTime = Math.max(0, Math.min(t, (el.duration || t + 1) - 1)); pendingSeek = null; } }, { once: true });
}
const offlineMsg = () => netMessage(null, false).replace("Books you've downloaded", "Audiobooks stream from the Internet Archive, but books you've downloaded");
const emit = () => dispatchEvent(new CustomEvent("fb:audio", { detail: state() }));
export const state = () => (A ? { bookId: A.bookId, title: A.ab.title, track: A.track, trackTitle: A.ab.tracks[A.track].title, playing: !audio.paused, time: audio.currentTime, dur: audio.duration || A.ab.tracks[A.track].dur, tracks: A.ab.tracks.length, rate: baseRate(), abId: A.ab.id, sleep: sleepLeft() } : null);
const baseRate = () => store.get("abRate", 1);
export const audioPos = (bookId) => (store.get("audiopos", {})[bookId] || null);
function savePos() {
  if (!A) return;
  store.update("audiopos", {}, (m) => ({ ...m, [A.bookId]: { abId: A.ab.id, abTitle: A.ab.title, track: A.track, time: Math.floor(pendingSeek != null ? pendingSeek : audio.currentTime || 0), updated: Date.now() } }));
}
let saveTimer = 0, playCalls = 0;

export async function playAudiobook(bookId, bookTitle, abId, { track = null, time = null } = {}) {
  if (!audio) { toast("Audio playback isn't supported here."); return; }
  if (navigator.onLine === false) { toast(offlineMsg()); return; }
  const call = ++playCalls;
  const ab = A && A.ab.id === abId ? A.ab : await loadAudiobook(abId);
  if (call !== playCalls) return; // another book was picked meanwhile
  if (A) savePos(); // keep the previous book's place exactly
  const pos = audioPos(bookId);
  const t = track != null ? track : pos && pos.abId === abId ? pos.track : 0;
  A = { bookId, bookTitle, ab, track: clamp(t, 0, ab.tracks.length - 1) };
  if (store.get("abSkip", false)) prepareSkip();
  audio.src = ab.tracks[A.track].url;
  audio.playbackRate = baseRate();
  const start = time != null ? time : track == null && pos && pos.abId === abId ? pos.time : 0;
  seekWhenReady(start);
  store.set("abLast", { bookId, bookTitle, abId });
  stopSpeech();
  try { await audio.play(); } catch (e) { if (e.name !== "AbortError") toast("Couldn't start the audiobook: " + e.message); }
  mediaSession();
  showBar();
  emit();
}
export function toggle() { if (!A) { resumeSession(); return; } if (audio.paused) { stopSpeech(); audio.play().catch(() => {}); } else audio.pause(); }
export function pause() { if (A && !audio.paused) audio.pause(); }
export function seek(d) { if (!A) { resumeSession(); return; } if (A) audio.currentTime = clamp(audio.currentTime + d, 0, audio.duration || 1e9); }
export function goTrack(i, time = 0) {
  if (!A) return;
  A.track = clamp(i, 0, A.ab.tracks.length - 1);
  audio.src = A.ab.tracks[A.track].url;
  audio.playbackRate = baseRate();
  seekWhenReady(time);
  audio.play().catch(() => {});
  mediaSession(); emit();
}
export function stopAudio() { store.remove("abLast"); resumeInfo = null; if (!A) { hideBar(); return; } savePos(); endSleep(); closeCar(); audio.pause(); audio.removeAttribute("src"); audio.load(); A = null; hideBar(); emit(); }
export const current = () => A;
function stopSpeech() { try { if (speechSynthesis.speaking) speechSynthesis.cancel(); } catch {} dispatchEvent(new CustomEvent("fb:audio-start")); }

function bindAudio(el) {
  // Only the current element counts (an old one being swapped out still fires pause/error).
  const on = (ev, fn) => el.addEventListener(ev, (e) => { if (el === audio) fn(e); });
  on("ended", () => {
    if (!A) return;
    if (SL.endOfTrack) { endSleep(); if (A.track < A.ab.tracks.length - 1) { A.track++; audio.src = A.ab.tracks[A.track].url; seekWhenReady(0); audio.playbackRate = baseRate(); savePos(); emit(); } toast("Sleep timer: stopped at the end of the chapter."); return; }
    if (A.track < A.ab.tracks.length - 1) goTrack(A.track + 1); else { toast("End of the audiobook."); savePos(); emit(); }
  });
  // A new src resets the rate in some browsers.
  on("loadedmetadata", () => { if (Math.abs(audio.playbackRate - baseRate()) > 0.01 && !skipping) audio.playbackRate = baseRate(); });
  for (const ev of ["play", "pause", "ratechange", "loadedmetadata"]) on(ev, () => { emit(); if (ev === "pause") savePos(); if ("mediaSession" in navigator && A) navigator.mediaSession.playbackState = audio.paused ? "paused" : "playing"; });
  on("timeupdate", () => { if (!A) return; renderBarTime(); if (Date.now() - saveTimer > 5000) { saveTimer = Date.now(); savePos(); } });
  on("error", () => { if (A && audio.getAttribute("src")) toast(navigator.onLine === false ? offlineMsg() : "Couldn't play this track (network problem?). Try again in a moment."); });
  on("play", () => { if (store.get("abSkip", false) && actx) { actx.resume().catch(() => {}); if (!skipTimer) startSkipLoop(); } });
}
if (audio) { bindAudio(audio); addEventListener("pagehide", savePos); }

function mediaSession() {
  if (!("mediaSession" in navigator) || !A) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: A.ab.tracks[A.track].title, artist: A.ab.creator || "LibriVox", album: A.ab.title, artwork: [{ src: A.ab.cover, sizes: "300x300" }] });
    const set = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch {} };
    set("play", () => toggle()); set("pause", () => toggle());
    set("seekbackward", () => seek(-30)); set("seekforward", () => seek(30));
    set("previoustrack", () => goTrack(A.track - 1)); set("nexttrack", () => goTrack(A.track + 1));
    set("stop", () => stopAudio());
  } catch {}
}

/* ----------------------------------------------------------- player bar */
let bar = null, els = null;
export let readAlongHandler = null; // set by the reader: (state) => void
export function setReadAlong(fn) { readAlongHandler = fn; }
let dockEl = null;
export function mountDock(dock) { dockEl = dock; if (A) showBar(); else restoreSession(); }

// After a reload the player comes back paused where you were (nothing streams until you press play).
let resumeInfo = null;
function restoreSession() {
  const last = store.get("abLast", null);
  const pos = last && audioPos(last.bookId);
  if (!last || !pos || pos.abId !== last.abId) return;
  resumeInfo = { ...last, pos };
  if (!bar) buildBar();
  (dockEl || document.body).append(bar);
  bar.hidden = false;
  els.play.innerHTML = icon("play");
  els.title.textContent = pos.abTitle || last.bookTitle || "Audiobook";
  els.sub.textContent = `${last.bookTitle || ""} · resume at ${fmt.time(pos.time || 0)}`;
  els.time.textContent = "";
  els.prog.firstChild.style.width = "0";
  els.img.src = `${IA}/services/img/${encodeURIComponent(last.abId)}`;
}
async function resumeSession() {
  const r = resumeInfo;
  if (!r) return false;
  resumeInfo = null;
  try { await playAudiobook(r.bookId, r.bookTitle, r.abId); }
  catch (e) { resumeInfo = r; toast(navigator.onLine === false ? offlineMsg() : "Couldn't load the audiobook: " + netMessage(e)); }
  return true;
}

function showBar() {
  if (!bar) buildBar();
  const host = document.querySelector(".reader:not(.pv)") || dockEl || document.body;
  if (bar.parentNode !== host) host.append(bar);
  bar.hidden = false;
  renderBar();
}
function hideBar() { if (bar) { bar.hidden = true; bar.remove(); } }
export function rehost() { if (A && bar) showBar(); }

function buildBar() {
  const play = h("button.icon-btn.fill", { type: "button", "aria-label": "Play or pause audiobook", onclick: toggle });
  const title = h("div.ab-title.ellipsis", ""), sub = h("div.ab-sub.small.ellipsis", "");
  const prog = h("div.ab-prog", h("i"));
  const time = h("span.small.ab-time", "");
  bar = h("div.ab-bar", { role: "region", "aria-label": "Audiobook player" },
    h("img.ab-cover", { alt: "", referrerpolicy: "no-referrer" }),
    h("div.ab-meta", title, sub, prog),
    time,
    iconBtn("replay10", "Back 30 seconds", () => seek(-30)), play, iconBtn("forward10", "Forward 30 seconds", () => seek(30)),
    iconBtn("more", "Audiobook options", (e) => barMenu(e)),
    iconBtn("close", "Stop audiobook", () => stopAudio()));
  prog.addEventListener("click", (e) => { const r = prog.getBoundingClientRect(); if (audio.duration) audio.currentTime = ((e.clientX - r.left) / r.width) * audio.duration; });
  els = { play, title, sub, prog, time, img: bar.querySelector(".ab-cover") };
  addEventListener("fb:audio", renderBar);
}
function renderBar() {
  if (!bar || !A) return;
  els.play.innerHTML = icon(audio.paused ? "play" : "pause");
  els.title.textContent = A.ab.tracks[A.track].title;
  const sl = sleepLeft();
  els.sub.textContent = `${A.bookTitle || A.ab.title} · ${A.track + 1}/${A.ab.tracks.length}${baseRate() !== 1 ? " · " + baseRate() + "×" : ""}${sl ? " · 🌙 " + sl : ""}`;
  if (els.img.getAttribute("src") !== A.ab.cover) els.img.src = A.ab.cover;
  renderBarTime();
}
function renderBarTime() {
  if (!els || !A) return;
  const d = audio.duration || A.ab.tracks[A.track].dur || 0;
  els.prog.firstChild.style.width = d ? (audio.currentTime / d) * 100 + "%" : "0";
  els.time.textContent = `${fmt.time(audio.currentTime || 0)}${d ? " / " + fmt.time(d) : ""}`;
}
function barMenu(e) {
  if (!A) { menu(e, [{ label: "Resume", icon: "play", onclick: () => resumeSession() }, { label: "Close the player", icon: "close", onclick: () => stopAudio() }]); return; }
  const marks = abMarks(A.bookId).length;
  menu(e, [
    { label: "Chapters", icon: "queue", onclick: tracksDialog },
    { label: `Speed: ${baseRate()}×…`, icon: "speed", onclick: speedDialog },
    { label: sleepLeft() ? `Sleep timer: ${sleepLeft()}` : "Sleep timer…", icon: "sleep", onclick: (ev) => sleepMenu(ev) },
    { label: "Bookmark this moment…", icon: "bookmark", onclick: addAbMark },
    marks ? { label: `Bookmarks (${marks})`, icon: "bookmark", onclick: abMarksDialog } : null,
    marks ? { label: "Next bookmark", icon: "next", onclick: () => jumpMark(1) } : null,
    { label: store.get("abSkip", false) ? "Skip silence: on" : "Skip silence", icon: "forward10", onclick: () => setSkip(!store.get("abSkip", false)) },
    { label: "Car mode (big buttons)", icon: "car", onclick: openCar },
    readAlongHandler ? { label: "Read along (show this chapter)", icon: "book", onclick: () => readAlongHandler(state(), true) } : { label: "Open the book", icon: "book", onclick: () => { location.hash = "#/read/" + encodeURIComponent(A.bookId) + "?listen=1"; } },
    { label: "About this recording", icon: "info", onclick: () => { const u = webUrl(A.ab.page); if (u) window.open(u, "_blank", "noopener,noreferrer"); } },
  ]);
}
function tracksDialog() {
  if (!A) return;
  let close;
  dialog({ title: A.ab.title, body: h("div.list.toc-list", A.ab.tracks.map((t, i) => h("button.item" + (i === A.track ? ".on" : ""), { type: "button", onclick: () => { close(); goTrack(i); } },
    h("span.meta", h("span.title", t.title), t.dur ? h("span.sub", fmt.time(t.dur)) : null)))), actions: [{ label: "Close" }],
  onOpen: (_b, c) => { close = c; const on = document.querySelector(".toc-list .on"); on && on.scrollIntoView({ block: "center" }); } });
}

/* --------------------------------------------- picking a recording for a book */
// Shows the LibriVox recordings for a book; resolves with the chosen id (or null).
export async function chooseAudiobook(title, author) {
  const body = h("div.stack", h("div.loading", h("div.spinner")));
  let close, chosen = null;
  const p = dialog({ title: "Free audiobooks (LibriVox)", wide: true, body, actions: [{ label: "Cancel" }], onOpen: (_b, c) => { close = c; } });
  try {
    const list = await findAudiobooks(title, author);
    if (!list.length) body.replaceChildren(h("p.muted", `No LibriVox recording found for "${title}".`), h("a.btn.ghost.sm", { href: `https://librivox.org/search?q=${encodeURIComponent(title)}&search_form=advanced`, target: "_blank", rel: "noopener" }, "Search LibriVox"));
    else body.replaceChildren(h("p.small.muted", "Public-domain recordings read by LibriVox volunteers, streamed from the Internet Archive."),
      h("div.list", list.map((a) => h("button.item", { type: "button", onclick: () => { chosen = a.id; close(); } },
        h("img.thumb", { src: `${IA}/services/img/${encodeURIComponent(a.id)}`, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }),
        h("span.meta", h("span.title", a.title), h("span.sub", [a.creator, a.runtime, a.lang && a.lang !== "eng" && a.lang !== "English" ? a.lang : "", a.downloads ? fmt.num(a.downloads) + " plays" : ""].filter(Boolean).join(" · ")))))));
  } catch (e) { body.replaceChildren(h("p.muted", navigator.onLine === false ? offlineMsg() : "Couldn't reach the Internet Archive. " + netMessage(e))); }
  await p;
  return chosen;
}

/* ------------------------------------------------------------------ speed */
export function setRate(r) {
  r = clamp(Math.round(r * 20) / 20, 0.5, 3);
  store.set("abRate", r);
  if (audio && !skipping) audio.playbackRate = r;
  emit();
  return r;
}
export function speedDialog() {
  const out = h("strong.ab-rate-val", baseRate() + "×");
  const range = h("input.range", { type: "range", min: "0.5", max: "3", step: "0.05", value: String(baseRate()), "aria-label": "Playback speed", oninput: () => { out.textContent = setRate(+range.value) + "×"; } });
  const presets = h("div.chips", [0.75, 1, 1.25, 1.5, 1.75, 2, 2.5].map((r) => h("button.chip", { type: "button", onclick: () => { range.value = String(r); out.textContent = setRate(r) + "×"; } }, r + "×")));
  dialog({ title: "Listening speed", body: h("div.stack", h("div.row", h("span.grow", "Speed"), out), range, presets, h("p.small.muted", "Voices keep their pitch at any speed.")), actions: [{ label: "Done" }] });
}

/* ------------------------------------------------------------ sleep timer */
// SL = { at: end time (ms) or 0, endOfTrack: bool, timer, fadeMs, vol }
const SL = { at: 0, endOfTrack: false, timer: 0, fadeMs: 30000, vol: 1 };
export function sleepLeft() {
  if (SL.endOfTrack) return "end of chapter";
  if (!SL.at) return "";
  const s = Math.max(0, Math.round((SL.at - Date.now()) / 1000));
  return s >= 60 ? Math.ceil(s / 60) + " min" : s + " s";
}
export function setSleep(min) {
  endSleep(false);
  if (!min) { toast("Sleep timer off."); emit(); return; }
  SL.vol = audio.volume || 1;
  if (min === "track") SL.endOfTrack = true; else SL.at = Date.now() + min * 60000;
  SL.timer = setInterval(tickSleep, 250);
  toast(min === "track" ? "Will stop at the end of this chapter." : `Will fade out and stop in ${plural(min, "minute")}.`);
  emit();
}
function tickSleep() {
  if (!A) { endSleep(); return; }
  let rem;
  if (SL.endOfTrack) rem = ((audio.duration || 1e9) - audio.currentTime) * 1000 / (audio.playbackRate || 1);
  else rem = SL.at - Date.now();
  if (gainNode) gainNode.gain.value = fadeGain(rem, SL.fadeMs); else audio.volume = clamp(SL.vol * fadeGain(rem, SL.fadeMs), 0, 1);
  if (!SL.endOfTrack && rem <= 0) { audio.pause(); endSleep(); savePos(); toast("Sleep timer: paused. Good night."); }
  if (Math.round(rem / 1000) % 15 === 0) renderBar();
}
function endSleep(restore = true) {
  clearInterval(SL.timer);
  if (restore || SL.at || SL.endOfTrack) { if (gainNode) gainNode.gain.value = 1; if (audio && (SL.at || SL.endOfTrack)) audio.volume = SL.vol || 1; }
  SL.at = 0; SL.endOfTrack = false; SL.timer = 0;
  emit();
}
// Shaking or touching the player during the fade gives five more minutes; here: any player button press.
function extendIfFading() { if (SL.at && SL.at - Date.now() < SL.fadeMs) { SL.at = Date.now() + 5 * 60000; audio.volume = SL.vol; toast("Sleep timer: 5 more minutes."); } }
export function sleepMenu(e) {
  menu(e, [
    ...[5, 10, 15, 30, 45, 60, 90].map((m) => ({ label: plural(m, "minute"), icon: "sleep", onclick: () => setSleep(m) })),
    { label: "End of this chapter", icon: "sleep", onclick: () => setSleep("track") },
    SL.at || SL.endOfTrack ? { label: "Turn off", icon: "close", onclick: () => setSleep(0) } : null,
  ]);
}

/* -------------------------------------------------------------- bookmarks */
// "freebooks.abmarks" = { bookId: [{ id, abId, track, trackTitle, time, note, created }] }
export const abMarks = (bookId) => (store.get("abmarks", {})[bookId] || []).slice().sort((a, b) => a.track - b.track || a.time - b.time);
const setMarks = (bookId, list) => store.update("abmarks", {}, (m) => { const o = { ...m, [bookId]: list }; if (!list.length) delete o[bookId]; return o; });
export async function addAbMark() {
  if (!A) return;
  const t = Math.floor(audio.currentTime || 0), tr = A.track, bookId = A.bookId, abId = A.ab.id, trackTitle = A.ab.tracks[tr].title;
  const note = await promptDialog(`Bookmark at ${fmt.time(t)}`, { placeholder: "Add a note (optional)", okLabel: "Save bookmark" });
  if (note == null) return;
  setMarks(bookId, [...(store.get("abmarks", {})[bookId] || []), { id: uid(), abId, track: tr, trackTitle, time: t, note: note.trim(), created: Date.now() }]);
  toast("Bookmarked.");
}
export function abMarksDialog() {
  if (!A) return;
  const bookId = A.bookId;
  let close;
  const box = h("div.list.toc-list");
  const render = () => {
    const list = abMarks(bookId);
    if (!list.length) { box.replaceChildren(h("p.muted", "No bookmarks yet.")); return; }
    box.replaceChildren(...list.map((m) => h("div.item",
      h("button.meta", { type: "button", onclick: () => { close(); if (A && A.ab.id === m.abId) goTrack(m.track, m.time); else playAudiobook(bookId, A ? A.bookTitle : "", m.abId, { track: m.track, time: m.time }); } },
        h("span.title", `${m.trackTitle} · ${fmt.time(m.time)}`), m.note ? h("span.sub", m.note) : h("span.sub", new Date(m.created).toLocaleDateString())),
      iconBtn("edit", "Edit note", async () => { const n = await promptDialog("Bookmark note", { value: m.note || "" }); if (n == null) return; setMarks(bookId, (store.get("abmarks", {})[bookId] || []).map((x) => (x.id === m.id ? { ...x, note: n.trim() } : x))); render(); }),
      iconBtn("delete", "Delete bookmark", async () => { setMarks(bookId, (store.get("abmarks", {})[bookId] || []).filter((x) => x.id !== m.id)); render(); }))));
  };
  render();
  dialog({ title: "Audiobook bookmarks", body: box, actions: [{ label: "Export notes (Markdown)", value: "md" }, { label: "Close" }], onOpen: (_b, c) => { close = c; } })
    .then((v) => { if (v === "md") exportAbMarks(bookId, A ? A.bookTitle : ""); });
}
// Round 7: bookmarks work as chapter markers: jump to the next / previous one in this recording.
export function jumpMark(dir = 1) {
  if (!A) return;
  const list = abMarks(A.bookId).filter((m) => m.abId === A.ab.id);
  if (!list.length) { toast("No bookmarks in this recording yet."); return; }
  const pos = A.track * 1e6 + (audio.currentTime || 0);
  const at = (m) => m.track * 1e6 + m.time;
  const m = dir > 0 ? list.find((x) => at(x) > pos + 1) : [...list].reverse().find((x) => at(x) < pos - 3);
  if (!m) { toast(dir > 0 ? "That was the last bookmark." : "That was the first bookmark."); return; }
  if (m.track === A.track) audio.currentTime = m.time; else goTrack(m.track, m.time);
  toast(`${m.trackTitle} · ${fmt.time(m.time)}${m.note ? ": " + m.note.slice(0, 80) : ""}`);
}
export function exportAbMarks(bookId, title = "") {
  const md = audioMarksMarkdown(abMarks(bookId), title);
  if (!md) { toast("No audiobook bookmarks to export."); return; }
  downloadBlob(new Blob([md], { type: "text/markdown" }), (title || "audiobook").replace(/[^\w\- ]+/g, "").trim().slice(0, 60) + " - audiobook bookmarks.md");
}

/* ----------------------------------------------------------- skip silence */
let actx = null, gainNode = null, analyser = null, skipTimer = 0, skipping = false;
const skipState = { quietMs: 0, savedMs: 0 };
function prepareSkip() {
  // Web Audio needs CORS-readable media; set before the next src is loaded. Once routed, it stays routed.
  if (audio.crossOrigin !== "anonymous") audio.crossOrigin = "anonymous";
  if (actx) return true;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    actx = new AC();
    const src = actx.createMediaElementSource(audio);
    analyser = actx.createAnalyser(); analyser.fftSize = 1024;
    gainNode = actx.createGain();
    src.connect(analyser); analyser.connect(gainNode); gainNode.connect(actx.destination);
    return true;
  } catch (e) { console.warn(e); actx = null; return false; }
}
// Turning skip silence off: a fresh <audio> element (not routed through Web
// Audio) takes over at the same place, and the AudioContext and its nodes are
// released. Before, the routing stayed until the page was reloaded.
function unrouteSkip() {
  if (!actx) return;
  const old = audio, t = old.currentTime, playing = !old.paused, src = old.getAttribute("src");
  const el = new Audio();
  el.preload = "auto";
  bindAudio(el);
  audio = el;
  try { old.pause(); old.removeAttribute("src"); old.load(); } catch {}
  try { analyser.disconnect(); gainNode.disconnect(); } catch {}
  actx.close().catch(() => {});
  actx = null; analyser = null; gainNode = null;
  if (src && A) {
    el.src = src;
    el.playbackRate = baseRate();
    seekWhenReady(t);
    if (playing) el.play().catch(() => {});
  }
}
function startSkipLoop() {
  clearInterval(skipTimer);
  const buf = new Float32Array(analyser.fftSize);
  skipTimer = setInterval(() => {
    if (!A || audio.paused || !store.get("abSkip", false)) return;
    analyser.getFloatTimeDomainData(buf);
    const m = silenceStep(skipState, rmsLevel(buf), { boost: 3 });
    const want = clamp(baseRate() * m, 0.5, 6);
    skipping = m > 1;
    if (Math.abs(audio.playbackRate - want) > 0.01) audio.playbackRate = want;
  }, 50);
}
export function setSkip(on) {
  if (!audio) return;
  if (on) {
    if (!(window.AudioContext || window.webkitAudioContext)) { toast("Skip silence isn't supported in this browser."); return; }
    const needReload = A && audio.crossOrigin !== "anonymous";
    if (!prepareSkip()) { toast("Skip silence isn't available here."); return; }
    store.set("abSkip", true);
    actx.resume().catch(() => {});
    if (needReload) { const t = audio.currentTime, playing = !audio.paused; audio.src = A.ab.tracks[A.track].url; seekWhenReady(t); if (playing) audio.play().catch(() => {}); }
    startSkipLoop();
    toast("Skip silence on: pauses between sentences are shortened.");
  } else {
    store.set("abSkip", false);
    clearInterval(skipTimer); skipTimer = 0; skipping = false;
    if (audio) audio.playbackRate = baseRate();
    unrouteSkip();
    toast(skipState.savedMs > 60000 ? `Skip silence off. It saved you ${fmt.duration(skipState.savedMs / 1000)}.` : "Skip silence off.");
  }
  emit();
}

/* --------------------------------------------------------------- car mode */
let car = null;
export function openCar() {
  if (!A || car) return;
  const t = h("div.car-title"), sub = h("div.car-sub"), time = h("div.car-time"), play = h("button.car-btn.car-play", { type: "button", "aria-label": "Play or pause", onclick: () => { extendIfFading(); toggle(); } });
  const b = (ic, label, fn) => h("button.car-btn", { type: "button", "aria-label": label, onclick: () => { extendIfFading(); fn(); } }, h("span", { html: icon(ic), style: "display:contents" }), h("span.car-lbl", label));
  car = h("div.ab-car", { role: "dialog", "aria-modal": "true", "aria-label": "Car mode", dataset: { nav: "capture" } },
    h("div.car-top", h("button.car-close", { type: "button", onclick: closeCar, "aria-label": "Close car mode" }, "✕ Close"), h("div.grow"), b("sleep", "Sleep", () => setSleep(sleepLeft() ? 0 : 15)), b("bookmark", "Bookmark", () => { if (!A) return; setMarks(A.bookId, [...(store.get("abmarks", {})[A.bookId] || []), { id: uid(), abId: A.ab.id, track: A.track, trackTitle: A.ab.tracks[A.track].title, time: Math.floor(audio.currentTime), note: "", created: Date.now() }]); toast("Bookmarked."); })),
    h("div.car-info", t, sub, time),
    h("div.car-row", b("prev", "Previous chapter", () => goTrack(A.track - 1)), b("replay10", "Back 30 s", () => seek(-30)), play, b("forward10", "Forward 30 s", () => seek(30)), b("next", "Next chapter", () => goTrack(A.track + 1))),
    h("div.car-row.car-small", b("speed", "Speed", () => { const rs = [0.75, 1, 1.25, 1.5, 1.75, 2]; setRate(rs[(rs.indexOf(baseRate()) + 1) % rs.length] || 1); toast(`Speed ${baseRate()}×`); })));
  const render = () => {
    if (!A || !car) return;
    t.textContent = A.ab.tracks[A.track].title; sub.textContent = `${A.bookTitle || A.ab.title} · ${A.track + 1}/${A.ab.tracks.length}${baseRate() !== 1 ? " · " + baseRate() + "×" : ""}${sleepLeft() ? " · 🌙 " + sleepLeft() : ""}`;
    play.innerHTML = icon(audio.paused ? "play" : "pause");
    const d = audio.duration || A.ab.tracks[A.track].dur || 0;
    time.textContent = `${fmt.time(audio.currentTime || 0)}${d ? " / " + fmt.time(d) : ""}`;
  };
  car._render = render;
  const onKey = (e) => { if (e.key === "Escape" || e.key === "BrowserBack") { e.preventDefault(); closeCar(); } else if (e.key === " " || e.key === "MediaPlayPause") { e.preventDefault(); toggle(); } else if (e.key === "ArrowLeft") seek(-30); else if (e.key === "ArrowRight") seek(30); };
  // Time ticks come from a timer, not the <audio> element (which can be swapped).
  const tick = setInterval(render, 1000);
  const prevFocus = document.activeElement;
  // Focus stays inside car mode (it's a modal) and returns where it was afterwards.
  const trap = (e) => {
    if (e.key !== "Tab") return;
    const f = [...car.querySelectorAll("button")].filter((b) => b.getClientRects().length);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  };
  car._off = () => { removeEventListener("fb:audio", render); clearInterval(tick); removeEventListener("keydown", onKey, true); car.removeEventListener("keydown", trap); if (prevFocus && prevFocus.isConnected) prevFocus.focus(); };
  addEventListener("fb:audio", render); addEventListener("keydown", onKey, true); car.addEventListener("keydown", trap);
  document.body.append(car);
  keepAwake(true, "books-car");
  render();
  play.focus();
}
export function closeCar() { if (!car) return; car._off(); car.remove(); car = null; keepAwake(false, "books-car"); }
export const carOpen = () => !!car;
