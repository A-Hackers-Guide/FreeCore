// Car mode: a glanceable, landscape-friendly screen with giant controls, big
// text, one-tap favourite stations and voice search (Web Speech API where the
// browser has it). Auto-offered on phones turned sideways while playing.
import { h, icon, clear, toast, fmt, keepAwake, device, haptic } from "../core/core.js";
import * as P from "./player.js";
import { onWhile, favStations, history as hist, liked, stationTrack, isSpoken, norm } from "./store.js";
import { searchStations, archiveSearch, archiveText, archiveItem } from "./sources.js";
import { libraryTracks } from "./library.js";
import { artBox, toggleLike, isLiked, go } from "./ui.js";
import { bookmarkNow } from "./books.js";

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canVoice = () => !!SR;

// Listen once; resolves with the recognised text ("" if nothing / not allowed).
export function listen({ onState } = {}) {
  return new Promise((resolve) => {
    if (!SR) { resolve(""); return; }
    const r = new SR();
    r.lang = navigator.language || "en-US";
    r.interimResults = true;
    r.maxAlternatives = 1;
    let final = "";
    r.onresult = (e) => {
      const txt = [...e.results].map((x) => x[0].transcript).join(" ").trim();
      onState && onState("hearing", txt);
      if (e.results[e.results.length - 1].isFinal) final = txt;
    };
    r.onerror = (e) => { onState && onState("error", e.error === "not-allowed" ? "Microphone access was blocked." : e.error === "no-speech" ? "Didn't hear anything." : "Voice search isn't available right now."); };
    r.onend = () => resolve(final);
    try { r.start(); onState && onState("listening", ""); } catch { resolve(""); }
  });
}

// Understand a spoken request and act on it. Returns a short description.
export async function voiceCommand(text) {
  const s = norm(text).replace(/[.!?]/g, "");
  if (!s) return "";
  if (/^(pause|stop)( (the )?(music|radio|playback))?$/.test(s)) { P.pause(); return "Paused"; }
  if (/^(play|resume|continue)$/.test(s)) { P.play(); return "Playing"; }
  if (/^(next|skip)( (song|track|station|one))?$/.test(s)) { P.next(); return "Next"; }
  if (/^(previous|back|go back)( (song|track|station))?$/.test(s)) { P.prev(); return "Previous"; }
  if (/^(like|love)( (this|it|song))?$/.test(s)) { if (P.player.current) toggleLike(P.player.current); return "Liked"; }
  if (/^(play )?(my )?(liked|favou?rite) songs$/.test(s)) { const l = liked.all(); if (l.length) { P.setQueue(l, 0, { shuffle: true }); return "Playing your liked songs"; } return "No liked songs yet"; }
  const ctl = await controlCommand(s);
  if (ctl) return ctl;
  const q = s.replace(/^(play|put on|listen to|start|tune (in )?to)\s+/, "");
  // 1. Your saved stations, 2. your library, 3. any station, 4. free music.
  const fav = favStations.all().find((x) => norm(x.name).includes(q) || q.includes(norm(x.name)));
  if (fav) { P.setQueue([stationTrack(fav)], 0, { keepOrder: true }); return "Playing " + fav.name; }
  const lib = (await libraryTracks()).filter((t) => [t.title, t.artist, t.album].some((f) => norm(f).includes(q)));
  if (lib.length) { P.setQueue(lib, 0, { shuffle: lib.length > 1 }); return `Playing ${lib.length} from your library`; }
  // Moods: "play something for focus", "play workout music", "a chill mix".
  const moodQ = q.replace(/^(some|something|a|an)\s+/, "").replace(/^(for|to)\s+/, "").replace(/\s+(music|songs|mix|playlist)$/, "");
  const { MOODS, playMix } = await import("./discover.js");
  const mood = MOODS.find((m) => m.id === moodQ || norm(m.name) === moodQ || (moodQ.length > 3 && norm(m.name).split(" ").includes(moodQ)));
  if (mood) { playMix(mood.q, { label: mood.name.toLowerCase() + " mix" }); return "Playing a " + mood.name.toLowerCase() + " mix"; }
  try {
    // "jazz radio" / "play some classical stations": stations tagged with that genre.
    const genre = /^(.+?)\s+(radio|stations?)$/.exec(q);
    if (genre) {
      const g = genre[1].replace(/^(some|a)\s+/, "");
      const r = await searchStations({ tag: g, tagExact: "false" }, { limit: 30 });
      if (r.items.length > 2) { P.setQueue(r.items.map(stationTrack), 0, { keepOrder: true }); return `Playing ${g} radio: ${r.items[0].name}`; }
    }
    const { items } = await searchStations({ name: q.replace(/\s+(radio|station|fm)$/, "") }, { limit: 5 });
    if (items.length) { P.setQueue(items.map(stationTrack), 0, { keepOrder: true }); return "Playing " + items[0].name; }
    const r = await archiveSearch(archiveText(q), { rows: 3 });
    if (r.items.length) {
      const a = await archiveItem(r.items[0].id);
      if (a.tracks.length) { P.setQueue(a.tracks, 0, { shuffle: false }); return "Playing " + a.title; }
    }
  } catch { return "You seem to be offline"; }
  return `Nothing found for "${text}"`;
}

const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty five": 45, sixty: 60, ninety: 90, half: 0.5 };
const num = (w) => (/^\d+(\.\d+)?$/.test(w) ? +w : NUM[w]);
// Playback controls by voice: volume, shuffle, repeat, sleep timer, "what's playing".
async function controlCommand(s) {
  let m;
  if (/^(what('?s| is) (this|playing|on)|what song is (this|playing)|who('?s| is) (this|singing|playing)|what am i listening to)( song| now| right now)?$/.test(s)) {
    const t = P.player.current;
    if (!t) return "Nothing is playing";
    if (t.kind === "radio") {
      const { onAir } = await import("./nowonair.js");
      const a = onAir();
      return a && a.title ? `On ${t.title}: ${a.title}` : `You're listening to ${t.title}`;
    }
    return t.artist ? `${t.title} by ${t.artist}` : t.title;
  }
  if (/^(volume up|louder|turn (it )?up|increase (the )?volume)$/.test(s)) { P.setVolume(P.player.volume + 0.15); return `Volume ${Math.round(P.player.volume * 100)}%`; }
  if (/^(volume down|quieter|softer|turn (it )?down|lower (the )?volume|decrease (the )?volume)$/.test(s)) { P.setVolume(P.player.volume - 0.15); return `Volume ${Math.round(P.player.volume * 100)}%`; }
  if ((m = /^(set (the )?)?volume (to )?(\d{1,3})( percent| %)?$/.exec(s))) { P.setVolume(Math.min(100, +m[4]) / 100); return `Volume ${Math.round(P.player.volume * 100)}%`; }
  if (/^(mute|silence)$/.test(s)) { P.setVolume(0); return "Muted"; }
  if (/^(unmute|sound on)$/.test(s)) { P.setVolume(Math.max(0.5, P.player.volume)); return "Sound on"; }
  if (/^(shuffle|shuffle on|turn on shuffle|shuffle (it|this|the queue))$/.test(s)) { P.setShuffle(true); return "Shuffle on"; }
  if (/^(shuffle off|stop shuffling|turn off shuffle|no shuffle)$/.test(s)) { P.setShuffle(false); return "Shuffle off"; }
  if (/^(cancel|stop|turn off) (the )?sleep timer$/.test(s)) { P.setSleep(null); return "Sleep timer off"; }
  if (/^(sleep|stop|pause|stop playing)( timer)? (at|after) (the )?end of (the |this )?(song|track|episode|chapter)$/.test(s)) { P.setSleep("track"); return "Stopping after this one"; }
  if ((m = /^(set (a )?)?(sleep|stop|pause|stop playing|turn off)( timer)?( for| in| after)? (\d+|an?|one|two|three|four|five|ten|fifteen|twenty|thirty|forty|forty five|sixty|ninety|half an?)( more)? (minutes?|hours?)$/.exec(s))) {
    let n = num(m[6].replace(/^half an?$/, "half"));
    if (!n) return "";
    if (/^hour/.test(m[8])) n *= 60;
    n = Math.min(600, Math.max(1, Math.round(n)));
    P.setSleep(n);
    return `Sleep timer: ${n} minute${n === 1 ? "" : "s"}`;
  }
  if (/^(repeat( this)?( one| song| track)?|repeat on)$/.test(s)) { while (P.player.repeat !== (/one|song|track|this/.test(s) ? "one" : "all")) P.cycleRepeat(); return /one|song|track|this/.test(s) ? "Repeating this one" : "Repeat on"; }
  if (/^(repeat off|stop repeating)$/.test(s)) { while (P.player.repeat !== "off") P.cycleRepeat(); return "Repeat off"; }
  return "";
}

// Voice command from anywhere (the "v" shortcut / command palette).
export async function voiceAction() {
  if (!SR) { toast("This browser can't do voice commands."); return; }
  const tt = toast("Listening… say \"play jazz radio\", \"sleep in 20 minutes\", \"what's playing\"", { ms: 8000 });
  const text = await listen({ onState: (st, t) => { if (st === "error") toast(t); } });
  if (tt) tt.remove();
  if (!text) return;
  const r = await voiceCommand(text);
  toast(r ? `“${text}”: ${r}` : `“${text}”`);
}

export function carPage() {
  const page = h("div.car", { role: "region", "aria-label": "Car mode" });
  const art = h("div.car-art");
  const title = h("div.car-title.ellipsis"), sub = h("div.car-sub.ellipsis");
  const status = h("div.car-status", { "aria-live": "polite" });
  const clock = h("div.car-clock");
  const big = (name, label, fn, cls = "") => h("button.car-btn" + (cls ? "." + cls : ""), { type: "button", "aria-label": label, title: label, onclick: () => { haptic("tap"); fn(); }, html: icon(name) });
  const playB = big("play", "Play / pause", () => P.toggle(), "main");
  const likeB = big("heartOutline", "Like", () => { const t = P.player.current; if (!t) return; if (isSpoken(t)) bookmarkNow(); else toggleLike(t); syncLike(); }, "side");
  const micB = h("button.car-btn.side.mic", { type: "button", "aria-label": "Voice search", title: "Voice search", html: icon("mic"), onclick: () => voice() });
  if (!canVoice()) micB.hidden = true;
  const back15 = h("button.car-btn.side.txt", { type: "button", "aria-label": "Back 15 seconds", onclick: () => P.seekBy(-15) }, "−15");
  const fwd30 = h("button.car-btn.side.txt", { type: "button", "aria-label": "Forward 30 seconds", onclick: () => P.seekBy(30) }, "+30");
  const bar = h("div.car-progress", h("i"));
  const quick = h("div.car-quick");
  page.append(
    h("div.car-top",
      h("button.car-exit", { type: "button", onclick: () => (history.length > 1 ? history.back() : go("#/")) }, h("span", { html: icon("close"), style: "display:contents" }), "Exit"),
      clock, micB),
    h("div.car-main",
      art,
      h("div.car-right",
        h("div.car-meta", title, sub, bar),
        h("div.car-controls", big("prev", "Previous", () => P.prev()), playB, big("next", "Next", () => P.next())),
        h("div.car-row2", likeB, back15, fwd30),
        status)),
    quick);

  const syncLike = () => {
    const t = P.player.current;
    if (!t) return;
    const sp = isSpoken(t);
    likeB.innerHTML = icon(sp ? "bookmark" : isLiked(t) ? "heart" : "heartOutline");
    likeB.setAttribute("aria-label", sp ? "Bookmark" : isLiked(t) ? "Unlike" : "Like");
    likeB.classList.toggle("on", !sp && isLiked(t));
    back15.hidden = fwd30.hidden = !sp;
  };
  const drawTrack = () => {
    const t = P.player.current;
    clear(art).append(t ? artBox(t, "car-cover") : h("div.car-cover.artbox", { html: icon("music") }));
    title.textContent = t ? t.title : "Nothing playing";
    sub.textContent = t ? (t.kind === "radio" ? "Live radio" : t.artist || "") : "Tap a station below or use voice search";
    syncLike();
  };
  const drawState = () => { const p = P.player.playing || P.player.buffering; playB.innerHTML = icon(p ? "pause" : "play"); playB.classList.toggle("busy", P.player.buffering); };
  // One-tap shortcuts: saved stations, then recent stations, then liked songs.
  const drawQuick = () => {
    const st = favStations.all().length ? favStations.all() : hist.stations();
    const items = st.slice(0, 8).map((s, i) => h("button.car-tile", { type: "button", onclick: () => P.setQueue(st.map(stationTrack), i, { keepOrder: true }) }, artBox({ title: s.name, art: s.favicon }, "car-tile-art"), h("span.ellipsis", s.name)));
    if (liked.all().length) items.unshift(h("button.car-tile", { type: "button", onclick: () => P.setQueue(liked.all(), 0, { shuffle: true }) }, h("div.car-tile-art.artbox.liked-art", { html: icon("heart") }), h("span.ellipsis", "Liked songs")));
    clear(quick).append(...items);
    if (!items.length) quick.append(h("p.muted", "Save stations with the heart and they appear here."));
  };
  async function voice() {
    micB.classList.add("on");
    const text = await listen({ onState: (s, t) => { status.textContent = s === "listening" ? "Listening…" : s === "hearing" ? `“${t}”` : t; } });
    micB.classList.remove("on");
    if (!text) { if (status.textContent === "Listening…") status.textContent = "Didn't catch that."; return; }
    status.textContent = `“${text}” …`;
    const r = await voiceCommand(text);
    status.textContent = r;
    if (r && "speechSynthesis" in window && !/^(Paused|Playing|Next|Previous)$/.test(r)) { try { speechSynthesis.speak(new SpeechSynthesisUtterance(r)); } catch {} }
  }
  const tick = () => { clock.textContent = fmt.clock(); };
  const timer = setInterval(() => { if (!page.isConnected) { clearInterval(timer); keepAwake(false, "car"); return; } tick(); }, 10000);
  keepAwake(true, "car");
  drawTrack(); drawState(); drawQuick(); tick();
  onWhile(page, "track", drawTrack);
  onWhile(page, "state", drawState);
  onWhile(page, "liked", syncLike);
  onWhile(page, "favs", () => { syncLike(); drawQuick(); });
  onWhile(page, "time", (tm) => { bar.firstChild.style.width = tm.live ? "100%" : isFinite(tm.duration) && tm.duration > 0 ? (tm.time / tm.duration) * 100 + "%" : "0%"; });
  requestAnimationFrame(() => playB.focus({ preventScroll: true }));
  return page;
}

// Offer car mode once per session when a phone is turned sideways while playing.
export function watchForCar() {
  let offered = sessionStorage.getItem("fm.carOffered") === "1";
  const check = () => {
    if (offered || device.form !== "phone" || device.orient !== "landscape" || !P.player.playing) return;
    if ((location.hash || "").startsWith("#/car")) return;
    offered = true;
    try { sessionStorage.setItem("fm.carOffered", "1"); } catch {}
    toast("Driving? Car mode has big buttons and voice search.", { action: "Car mode", onAction: () => go("#/car"), ms: 8000 });
  };
  addEventListener("fc:device", check);
  return check;
}
