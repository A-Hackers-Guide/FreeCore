// FreeBooks audiobooks: free LibriVox recordings (public-domain books read by
// volunteers), found and streamed from the Internet Archive's "librivoxaudio"
// collection (CORS-enabled; the LibriVox API itself isn't readable by web apps).
// One player for the whole app (it keeps playing while you browse), with
// "read along": track <-> chapter matching so you can switch between reading
// and listening at the same place (Whispersync-style). Positions are kept on
// this device (localStorage "freebooks.audiopos").
import { h, icon, iconBtn, toast, dialog, menu, fetchJSON, cached, fmt, clamp } from "../core/core.js";
import { store } from "./store.js";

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
const audio = typeof Audio === "function" ? new Audio() : null;
if (audio) audio.preload = "auto";
const emit = () => dispatchEvent(new CustomEvent("fb:audio", { detail: state() }));
export const state = () => (A ? { bookId: A.bookId, title: A.ab.title, track: A.track, trackTitle: A.ab.tracks[A.track].title, playing: !audio.paused, time: audio.currentTime, dur: audio.duration || A.ab.tracks[A.track].dur, tracks: A.ab.tracks.length, rate: audio.playbackRate, abId: A.ab.id } : null);
export const audioPos = (bookId) => (store.get("audiopos", {})[bookId] || null);
function savePos() {
  if (!A) return;
  store.update("audiopos", {}, (m) => ({ ...m, [A.bookId]: { abId: A.ab.id, abTitle: A.ab.title, track: A.track, time: Math.floor(audio.currentTime || 0), updated: Date.now() } }));
}
let saveTimer = 0;

export async function playAudiobook(bookId, bookTitle, abId, { track = null, time = null } = {}) {
  if (!audio) { toast("Audio playback isn't supported here."); return; }
  const ab = A && A.ab.id === abId ? A.ab : await loadAudiobook(abId);
  const pos = audioPos(bookId);
  const t = track != null ? track : pos && pos.abId === abId ? pos.track : 0;
  A = { bookId, bookTitle, ab, track: clamp(t, 0, ab.tracks.length - 1) };
  audio.src = ab.tracks[A.track].url;
  audio.playbackRate = store.get("abRate", 1);
  const start = time != null ? time : track == null && pos && pos.abId === abId ? pos.time : 0;
  audio.addEventListener("loadedmetadata", () => { if (start) audio.currentTime = Math.min(start, (audio.duration || start + 1) - 1); }, { once: true });
  stopSpeech();
  try { await audio.play(); } catch (e) { if (e.name !== "AbortError") toast("Couldn't start the audiobook: " + e.message); }
  mediaSession();
  showBar();
  emit();
}
export function toggle() { if (!A) return; if (audio.paused) { stopSpeech(); audio.play().catch(() => {}); } else audio.pause(); }
export function pause() { if (A && !audio.paused) audio.pause(); }
export function seek(d) { if (A) audio.currentTime = clamp(audio.currentTime + d, 0, audio.duration || 1e9); }
export function goTrack(i, time = 0) {
  if (!A) return;
  A.track = clamp(i, 0, A.ab.tracks.length - 1);
  audio.src = A.ab.tracks[A.track].url;
  if (time) audio.addEventListener("loadedmetadata", () => { audio.currentTime = time; }, { once: true });
  audio.play().catch(() => {});
  mediaSession(); emit();
}
export function stopAudio() { if (!A) return; savePos(); audio.pause(); audio.removeAttribute("src"); audio.load(); A = null; hideBar(); emit(); }
export const current = () => A;
function stopSpeech() { try { if (speechSynthesis.speaking) speechSynthesis.cancel(); } catch {} dispatchEvent(new CustomEvent("fb:audio-start")); }

if (audio) {
  audio.addEventListener("ended", () => { if (!A) return; if (A.track < A.ab.tracks.length - 1) goTrack(A.track + 1); else { toast("End of the audiobook."); savePos(); emit(); } });
  for (const ev of ["play", "pause", "ratechange", "loadedmetadata"]) audio.addEventListener(ev, () => { emit(); if (ev === "pause") savePos(); if ("mediaSession" in navigator && A) navigator.mediaSession.playbackState = audio.paused ? "paused" : "playing"; });
  audio.addEventListener("timeupdate", () => { if (!A) return; renderBarTime(); if (Date.now() - saveTimer > 5000) { saveTimer = Date.now(); savePos(); } });
  audio.addEventListener("error", () => { if (A && audio.getAttribute("src")) toast("Couldn't play this track (network problem?)."); });
  addEventListener("pagehide", savePos);
}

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
export function mountDock(dock) { dockEl = dock; if (A) showBar(); }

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
  els.sub.textContent = `${A.bookTitle || A.ab.title} · ${A.track + 1}/${A.ab.tracks.length} · LibriVox`;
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
  if (!A) return;
  const rates = [0.75, 1, 1.25, 1.5, 1.75, 2];
  menu(e, [
    { label: "Chapters", icon: "queue", onclick: tracksDialog },
    { label: `Speed: ${audio.playbackRate}×`, icon: "speed", onclick: () => { const r = rates[(rates.indexOf(audio.playbackRate) + 1) % rates.length] || 1; audio.playbackRate = r; store.set("abRate", r); toast(`Speed ${r}×`); } },
    readAlongHandler ? { label: "Read along (show this chapter)", icon: "book", onclick: () => readAlongHandler(state(), true) } : { label: "Open the book", icon: "book", onclick: () => { location.hash = "#/read/" + encodeURIComponent(A.bookId) + "?listen=1"; } },
    { label: "About this recording", icon: "info", onclick: () => window.open(A.ab.page, "_blank", "noopener") },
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
  } catch (e) { body.replaceChildren(h("p.muted", "Couldn't reach the Internet Archive: " + e.message)); }
  await p;
  return chosen;
}
