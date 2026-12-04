// Party / DJ mode: two decks with an equal-power crossfader, per-deck tempo
// (with key lock), tempo sync from measured BPM, and auto-mix that crossfades
// into the next song from a list near the end of each track. Big, TV-friendly
// layout; works with a remote (arrows + Enter) and keys:
//   1 / 2   play-pause deck A / B      , / .   crossfader left / right
//   X       mix to the other deck now
import { h, icon, iconBtn, clear, toast, dialog, fmt, rangeFill, keepAwake, shortcut, debounce, haptic } from "../core/core.js";
import * as P from "./player.js";
import { liked, norm, plural, isStream, on } from "./store.js";
import { libraryTracks, localFile } from "./library.js";
import { isDownloaded, offlineURL } from "./offline.js";
import { artBox, btn, pageHead, emptyState } from "./ui.js";
import { detectBPM } from "./tools.js";
import { safeOut } from "./safeout.js";

const AC = () => window.AudioContext || window.webkitAudioContext;
const playable = (t) => t && !isStream(t) && (t.kind === "local" || t.kind === "archive" || t.kind === "book" || isDownloaded(t.id));
let ctx = null, master = null;
const decks = [];
const dj = { x: 0, auto: false, mix: 8, list: [], pos: 0, mixing: null };

function makeDeck(name) {
  const el = new Audio();
  el.crossOrigin = "anonymous";
  el.preload = "auto";
  el.preservesPitch = el.mozPreservesPitch = el.webkitPreservesPitch = true;
  const d = { name, el, track: null, bpm: 0, rate: 1, keyLock: true, gain: null, blob: null };
  return d;
}
function ensure() {
  if (ctx) return true;
  if (!AC()) return false;
  ctx = new (AC())();
  master = ctx.createGain();
  master.connect(safeOut(ctx));
  for (const n of ["A", "B"]) {
    const d = makeDeck(n);
    d.gain = ctx.createGain();
    ctx.createMediaElementSource(d.el).connect(d.gain);
    d.gain.connect(master);
    d.el.addEventListener("ended", () => onEnded(d));
    d.el.addEventListener("timeupdate", () => onTime(d));
    decks.push(d);
  }
  applyX();
  return true;
}
// Equal-power crossfade: constant loudness through the middle.
function applyX() {
  if (!ctx) return;
  const t = ctx.currentTime;
  decks[0].gain.gain.setTargetAtTime(Math.cos(dj.x * Math.PI / 2), t, 0.02);
  decks[1].gain.gain.setTargetAtTime(Math.sin(dj.x * Math.PI / 2), t, 0.02);
  fire();
}
const listeners = new Set();
const fire = debounce(() => listeners.forEach((f) => f()), 30);

async function srcOf(t) {
  if (isDownloaded(t.id)) { const u = await offlineURL(t.id); if (u) return u; }
  if (t.kind === "local") return URL.createObjectURL(await localFile(t, true));
  return t.src;
}
export async function loadDeck(d, t, { play = false } = {}) {
  if (!ensure()) return toast("This browser doesn't support Web Audio.");
  if (!playable(t)) return toast("DJ mode plays your own songs, downloads and Internet Archive music (not radio or streamed podcasts).");
  if (P.player.playing) P.pause();
  try {
    const url = await srcOf(t);
    if (d.blob) URL.revokeObjectURL(d.blob);
    d.blob = url.startsWith("blob:") ? url : null;
    d.el.src = url;
    d.track = t; d.bpm = 0;
    d.el.playbackRate = d.rate;
    if (play) { await ctx.resume(); await d.el.play().catch(() => {}); }
    fire();
    detectBPM(t).then((b) => { if (d.track === t) { d.bpm = b; fire(); } }).catch(() => {});
  } catch (e) { toast(e.message || "Couldn't load that song."); }
}
export function toggleDeck(d) {
  if (!d.track) return pick(d);
  ctx.resume();
  if (d.el.paused) { if (P.player.playing) P.pause(); d.el.play().catch(() => {}); } else d.el.pause();
  haptic("tap");
  fire();
}
function setRate(d, r) { d.rate = Math.max(0.8, Math.min(1.2, r)); d.el.playbackRate = d.rate; fire(); }
function setKeyLock(d, on) { d.keyLock = on; d.el.preservesPitch = d.el.mozPreservesPitch = d.el.webkitPreservesPitch = on; fire(); }
// Match the other deck's tempo (both need a measured BPM).
function sync(d) {
  const o = decks[d === decks[0] ? 1 : 0];
  if (!d.bpm || !o.bpm) return toast("Both decks need a measured BPM (measuring happens when a song loads).");
  let target = o.bpm * o.rate;
  let r = target / d.bpm;
  if (r > 1.45) r /= 2; else if (r < 0.7) r *= 2; // half / double time
  if (r < 0.8 || r > 1.2) return toast(`Tempos are too far apart (${Math.round(d.bpm)} vs ${Math.round(target)} BPM).`);
  setRate(d, r);
  toast(`Deck ${d.name} synced to ${Math.round(target)} BPM.`);
}

/* --------------------------------------------------------------- mixing */
// Moves the crossfader to the other side over `sec` seconds.
function mixTo(side, sec = dj.mix) {
  if (dj.mixing) cancelAnimationFrame(dj.mixing.raf);
  const from = dj.x, to = side, t0 = performance.now(), dur = Math.max(0.2, sec) * 1000;
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / dur);
    dj.x = from + (to - from) * (0.5 - Math.cos(k * Math.PI) / 2);
    applyX();
    if (k < 1) dj.mixing.raf = requestAnimationFrame(step);
    else {
      dj.mixing = null;
      const off = decks[to > 0.5 ? 0 : 1];
      if (dj.auto) off.el.pause();
    }
  };
  dj.mixing = { raf: requestAnimationFrame(step) };
}
function liveDeck() { return dj.x < 0.5 ? decks[0] : decks[1]; }
function nextFromList() {
  while (dj.pos < dj.list.length) { const t = dj.list[dj.pos++]; if (playable(t)) return t; }
  return null;
}
async function mixNow() {
  if (!ctx) return;
  const live = liveDeck(), other = decks[live === decks[0] ? 1 : 0];
  if (!other.track || (other.el.ended || other.el.currentTime > 1 && dj.auto)) {
    const t = nextFromList();
    if (!t) return toast("Nothing left to mix in. Add songs to the list.");
    await loadDeck(other, t);
  }
  ctx.resume();
  if (other.el.paused) other.el.play().catch(() => {});
  mixTo(live === decks[0] ? 1 : 0);
}
function onTime(d) {
  fire();
  if (!dj.auto || dj.mixing || d !== liveDeck() || d.el.paused) return;
  const left = (d.el.duration - d.el.currentTime) / (d.el.playbackRate || 1);
  if (isFinite(left) && left <= dj.mix + 0.5) mixNow();
}
function onEnded(d) {
  fire();
  if (dj.auto && d === liveDeck() && !dj.mixing) mixNow();
}
export function setAuto(on) {
  dj.auto = on;
  if (on && !dj.list.length) dj.list = P.player.queue.filter(playable), dj.pos = Math.max(0, P.player.index + 1);
  if (on && ctx && decks.every((d) => d.el.paused)) {
    const t = nextFromList();
    if (t) { const d = liveDeck(); loadDeck(d, t, { play: true }); }
  }
  fire();
}

/* -------------------------------------------------------------- picking */
async function pick(d) {
  const lib = await libraryTracks();
  const sources = [
    ["queue", "Queue", P.player.queue.filter(playable)],
    ["liked", "Liked songs", liked.all().filter(playable)],
    ["library", "Your library", lib],
  ];
  let which = sources.find((s) => s[2].length) || sources[2];
  const filter = h("input.input", { type: "search", placeholder: "Filter", "aria-label": "Filter songs" });
  const list = h("div.list.dj-pick");
  const tabs = h("div.chips");
  let close;
  const draw = () => {
    const q = norm(filter.value);
    clear(tabs).append(...sources.map((s) => h("button.chip" + (s === which ? ".on" : ""), { type: "button", onclick: () => { which = s; draw(); } }, `${s[1]} (${s[2].length})`)));
    const items = which[2].filter((t) => !q || norm(t.title + " " + t.artist + " " + (t.album || "")).includes(q)).slice(0, 200);
    clear(list).append(...(items.length ? items.map((t) => h("button.item", { type: "button", onclick: () => { close(); loadDeck(d, t); } }, artBox(t), h("div.meta", h("div.title", t.title), h("div.sub", t.artist || "")), t.bpm ? h("span.badge", Math.round(t.bpm) + " BPM") : null))
      : [h("p.muted", "No songs here that DJ mode can play.")]));
  };
  filter.addEventListener("input", debounce(draw, 120));
  draw();
  dialog({ title: `Load deck ${d.name}`, body: h("div.stack", tabs, filter, list), wide: true, onOpen: (_, c) => { close = c; } });
}
async function setList() {
  const lib = await libraryTracks();
  const opts = [["Current queue", P.player.queue.filter(playable)], ["Liked songs", liked.all().filter(playable)], ["Whole library (shuffled)", lib.slice().sort(() => Math.random() - 0.5)]];
  const v = await dialog({ title: "Auto-mix from…", body: h("p.muted", "Auto-mix plays this list, crossfading into each next song."), actions: [{ label: "Cancel" }, ...opts.map(([l, list], i) => ({ label: `${l} (${list.length})`, value: i, primary: i === 0 }))] });
  if (v == null) return;
  dj.list = opts[v][1]; dj.pos = 0;
  toast(`Auto-mix list: ${plural(dj.list.length, "song")}.`);
  fire();
}

/* ----------------------------------------------------------------- page */
function deckView(d, side) {
  const art = h("div.dj-art");
  const title = h("div.dj-title");
  const sub = h("div.dj-sub.muted");
  const time = h("div.dj-time");
  const bar = h("div.dj-bar", { role: "slider", tabindex: "0", "aria-label": `Deck ${d.name} position`,
    onclick: (e) => { if (!d.track || !isFinite(d.el.duration)) return; const r = bar.getBoundingClientRect(); d.el.currentTime = (e.clientX - r.left) / r.width * d.el.duration; },
    onkeydown: (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); d.el.currentTime = Math.max(0, d.el.currentTime + (e.key === "ArrowLeft" ? -10 : 10)); } } }, h("i"));
  const playB = iconBtn("play", `Play deck ${d.name}`, () => toggleDeck(d), "fill lg");
  const tempo = h("input.range.dj-tempo", { type: "range", min: 0.8, max: 1.2, step: 0.005, value: d.rate, "aria-label": `Deck ${d.name} tempo` });
  const tempoFill = rangeFill(tempo);
  tempo.addEventListener("input", () => setRate(d, +tempo.value));
  const tempoV = h("span.dj-tempo-v");
  const bpm = h("span.badge.dj-bpm");
  const lock = h("input", { type: "checkbox", checked: d.keyLock, onchange: () => setKeyLock(d, lock.checked), "aria-label": "Key lock" });
  const el = h("section.card.dj-deck.deck-" + side, { "aria-label": "Deck " + d.name },
    h("div.dj-head", h("span.dj-letter", d.name), art, h("div.grow.dj-meta", title, sub), bpm),
    bar, time,
    h("div.row.dj-controls", iconBtn("prev", "Back to start", () => { d.el.currentTime = 0; fire(); }), playB, btn("folder", "Load", () => pick(d), "ghost"), btn("", "Sync", () => sync(d), "ghost")),
    h("div.row.dj-tempo-row", h("span.small", "Tempo"), tempo, tempoV),
    h("label.row.small", h("span.switch", lock, h("i")), "Key lock (keep pitch when changing tempo)"));
  let lastT; // undefined so the empty state draws once
  const draw = () => {
    if (d.track !== lastT) {
      lastT = d.track;
      clear(art).append(d.track ? artBox(d.track, "dj-cover") : h("div.dj-cover.empty-art", { html: icon("music") }));
      title.textContent = d.track ? d.track.title : "Empty deck";
      sub.textContent = d.track ? d.track.artist || "" : "Load a song to start";
    }
    const dur = d.el.duration, cur = d.el.currentTime;
    bar.firstChild.style.width = isFinite(dur) && dur ? (cur / dur * 100) + "%" : "0";
    time.textContent = d.track && isFinite(dur) ? `${fmt.time(cur)} / -${fmt.time(Math.max(0, dur - cur))}` : "";
    playB.innerHTML = icon(d.el.paused ? "play" : "pause");
    playB.setAttribute("aria-label", (d.el.paused ? "Play" : "Pause") + " deck " + d.name);
    tempoV.textContent = (d.rate >= 1 ? "+" : "") + ((d.rate - 1) * 100).toFixed(1) + "%";
    if (+tempo.value !== d.rate) { tempo.value = d.rate; tempoFill && tempoFill(); }
    bpm.textContent = d.bpm ? Math.round(d.bpm * d.rate) + " BPM" : d.track ? "… BPM" : "";
    el.classList.toggle("live", !d.el.paused);
    el.classList.toggle("loud", side === "a" ? dj.x < 0.5 : dj.x >= 0.5);
  };
  return { el, draw };
}

export function djPage() {
  if (!AC()) return h("div.page", pageHead("Party mode"), emptyState("warning", "Not available", "This browser doesn't support Web Audio, which DJ mode needs."));
  ensure();
  const A = deckView(decks[0], "a"), B = deckView(decks[1], "b");
  const xf = h("input.range.dj-xfader", { type: "range", min: 0, max: 1, step: 0.01, value: dj.x, "aria-label": "Crossfader (deck A to deck B)" });
  const xfFill = rangeFill(xf);
  xf.addEventListener("input", () => { if (dj.mixing) { cancelAnimationFrame(dj.mixing.raf); dj.mixing = null; } dj.x = +xf.value; applyX(); });
  const autoIn = h("input", { type: "checkbox", checked: dj.auto, onchange: () => setAuto(autoIn.checked), "aria-label": "Auto-mix" });
  const mixSel = h("select.input.sm", { "aria-label": "Crossfade length", onchange: () => { dj.mix = +mixSel.value; } }, [3, 5, 8, 12, 16, 24].map((s) => h("option", { value: s, selected: dj.mix === s }, `${s} s mix`)));
  const upNext = h("div.dj-next.muted.small");
  const page = h("div.page.dj-page",
    h("div.page-head", h("h1", "Party mode"), h("span.grow"), btn("playlist", "Auto-mix list", () => setList(), "ghost sm")),
    h("div.dj-decks", A.el,
      h("div.card.dj-center",
        h("div.dj-xf-labels", h("span", "A"), h("span.muted.small", "Crossfader"), h("span", "B")),
        xf,
        h("div.row.wrap.center", btn("", "◀ A", () => mixTo(0, 0.4), "ghost sm"), btn("shuffle", "Mix now", () => mixNow(), "primary"), btn("", "B ▶", () => mixTo(1, 0.4), "ghost sm")),
        h("label.row.center", h("span.switch", autoIn, h("i")), h("strong", "Auto-mix")), mixSel, upNext),
      B.el),
    h("p.muted.small", "Keys: 1 / 2 play decks, , and . move the crossfader, X mixes to the other deck. Songs from your library, downloads and the Internet Archive work; tempo sync uses each song's measured BPM."));
  const draw = () => {
    A.draw(); B.draw();
    if (Math.abs(+xf.value - dj.x) > 0.001) { xf.value = dj.x; xfFill && xfFill(); }
    autoIn.checked = dj.auto;
    const nxt = dj.list.slice(dj.pos).find(playable);
    upNext.textContent = dj.auto ? (nxt ? `Up next: ${nxt.title}${nxt.artist ? " · " + nxt.artist : ""}` : "Auto-mix list is empty") : `${plural(Math.max(0, dj.list.length - dj.pos), "song")} in the auto-mix list`;
  };
  listeners.add(draw);
  draw();
  const tick = setInterval(() => { if (!page.isConnected) { cleanup(); return; } draw(); }, 500);
  keepAwake(true, "dj");
  const offs = [
    shortcut("1", "Play / pause deck A", () => toggleDeck(decks[0]), { when: () => page.isConnected }),
    shortcut("2", "Play / pause deck B", () => toggleDeck(decks[1]), { when: () => page.isConnected }),
    shortcut(",", "Crossfader left", () => { dj.x = Math.max(0, dj.x - 0.1); applyX(); }, { when: () => page.isConnected }),
    shortcut(".", "Crossfader right", () => { dj.x = Math.min(1, dj.x + 0.1); applyX(); }, { when: () => page.isConnected }),
    shortcut("x", "Mix to the other deck", () => mixNow(), { when: () => page.isConnected }),
  ];
  function cleanup() { clearInterval(tick); listeners.delete(draw); keepAwake(false, "dj"); offs.forEach((f) => f()); }
  return page;
}
export const djPlaying = () => decks.some((d) => !d.el.paused);
export function djStop() { decks.forEach((d) => d.el.pause()); dj.auto = false; fire(); }
// The main player and the decks don't play over each other.
on("state", (s) => { if (s.playing && djPlaying()) { decks.forEach((d) => d.el.pause()); dj.auto = false; fire(); } });
