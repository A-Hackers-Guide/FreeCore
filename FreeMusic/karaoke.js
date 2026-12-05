// Full-screen views: the karaoke lyrics view (synced highlight, adjustable
// text size) and the ambient / TV screensaver (big art, clock, current lyric).
// Both are overlays with real buttons, so they work with a remote or keyboard.
import { h, icon, iconBtn, clear, fmt, keepAwake, device, clamp } from "../core/core.js";
import * as P from "./player.js";
import { on, store, isStream } from "./store.js";
import { getLyrics, asksBeforeLookup } from "./sources.js";
import { artBox } from "./ui.js";
import { cleanIf } from "../core/clean.js";

let open = null; // the overlay currently shown (one at a time)

function overlay(cls, label) {
  if (open) open.close();
  const el = h("div." + cls, { role: "dialog", "aria-modal": "true", "aria-label": label, tabindex: "-1" });
  const offs = [];
  const prevFocus = document.activeElement;
  const close = () => {
    if (!el.isConnected) return;
    el.remove(); offs.forEach((f) => f());
    removeEventListener("hashchange", close);
    document.removeEventListener("keydown", onKey, true);
    if (open && open.el === el) open = null;
    keepAwake(false, "karaoke");
    if (prevFocus && prevFocus.focus) prevFocus.focus();
  };
  // Keep Tab inside the overlay (it's modal) and start on its first button.
  const focusables = () => [...el.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter((n) => !n.disabled && n.getClientRects().length);
  const trap = (e) => {
    if (e.key !== "Tab") return;
    const f = focusables();
    if (!f.length) { e.preventDefault(); return; }
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
  };
  el.addEventListener("keydown", trap);
  requestAnimationFrame(() => { if (el.isConnected && !el.contains(document.activeElement)) { const f = focusables(); (f[0] || el).focus({ preventScroll: true }); } });
  const onKey = (e) => { if (e.key === "Escape" || e.key === "GoBack" || e.key === "BrowserBack" || e.keyCode === 10009 || e.keyCode === 461) { e.preventDefault(); e.stopPropagation(); close(); } };
  addEventListener("hashchange", close);
  document.addEventListener("keydown", onKey, true);
  document.body.append(el);
  keepAwake(true, "karaoke");
  open = { el, close };
  return { el, close, offs };
}

// Loads lyrics for the current track and calls back with { lines, plain, text }.
async function loadLyrics(t, cb) {
  if (!t || isStream(t)) return cb({ text: t && t.kind === "radio" ? "Live radio" : "" });
  try {
    const v = await getLyrics(t);
    if (!v) cb({ text: asksBeforeLookup(t) ? "No lyrics on this device. Look them up online from Now Playing." : "No lyrics found for this song." });
    else if (v.synced && v.synced.length) cb({ lines: v.synced });
    else if (v.plain) cb({ plain: v.plain });
    else cb({ text: v.instrumental ? "Instrumental" : "No lyrics found for this song." });
  } catch { cb({ text: "Couldn't load lyrics." }); }
}
const lineAt = (lines, time) => { let lo = 0, hi = lines.length - 1, i = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (lines[m].t <= time + 0.25) { i = m; lo = m + 1; } else hi = m - 1; } return i; };

/* --------------------------------------------------------------- karaoke */
export function openKaraoke() {
  const { el, close, offs } = overlay("karaoke", "Full-screen lyrics");
  let size = store.get("karaokeSize", 1);
  const title = h("div.k-title.ellipsis"), sub = h("div.k-sub.ellipsis.muted");
  const body = h("div.k-lyrics", { tabindex: "-1" });
  const playB = iconBtn("play", "Play / pause", () => P.toggle(), "fill lg2");
  const bar = h("div.k-progress", h("i"));
  const setSize = (d) => { size = clamp(Math.round((size + d) * 10) / 10, 0.6, 2.4); store.set("karaokeSize", size); el.style.setProperty("--k-size", size); };
  el.append(
    h("div.k-top",
      h("div.grow", title, sub),
      iconBtn("textsize", "Smaller text", () => setSize(-0.15)),
      h("button.icon-btn.k-bigger", { type: "button", "aria-label": "Bigger text", title: "Bigger text", onclick: () => setSize(0.15), html: icon("textsize") }),
      iconBtn("close", "Close (Esc)", close)),
    body,
    h("div.k-bottom", iconBtn("prev", "Previous", () => P.prev()), playB, iconBtn("next", "Next", () => P.next()), bar));
  el.style.setProperty("--k-size", size);
  let lines = null, els = [], cur = -1, userScroll = 0;
  body.addEventListener("wheel", () => { userScroll = Date.now(); }, { passive: true });
  body.addEventListener("touchmove", () => { userScroll = Date.now(); }, { passive: true });
  const draw = () => {
    const t = P.player.current;
    if (!t) return close();
    title.textContent = cleanIf(t.title); sub.textContent = cleanIf(t.artist || "");
    lines = null; els = []; cur = -1;
    clear(body).append(h("div.loading", h("div.spinner")));
    const my = t.id;
    loadLyrics(t, (r) => {
      if (!P.player.current || P.player.current.id !== my) return;
      if (r.lines) {
        lines = r.lines;
        els = lines.map((l) => h("button.k-line" + (l.text ? "" : ".gap"), { type: "button", onclick: () => { P.seek(l.t); userScroll = 0; } }, cleanIf(l.text) || "♪"));
        clear(body).append(h("div.k-pad"), ...els, h("div.k-pad"));
        sync(P.times().time);
      } else if (r.plain) clear(body).append(h("div.k-plain", cleanIf(r.plain)));
      else clear(body).append(h("p.k-empty", r.text));
    });
  };
  const sync = (time) => {
    if (!lines) return;
    const i = lineAt(lines, time);
    if (i === cur) return;
    els.forEach((e, k) => { e.classList.toggle("past", k < i); e.classList.toggle("on", k === i); });
    cur = i;
    if (i >= 0 && Date.now() - userScroll > 4000) els[i].scrollIntoView({ block: "center", behavior: device.lowEnd || document.documentElement.hasAttribute("data-reducemotion") ? "auto" : "smooth" });
  };
  const playIcon = () => { const p = P.player.playing || P.player.buffering; playB.innerHTML = icon(p ? "pause" : "play"); };
  offs.push(on("track", draw), on("state", playIcon), on("time", (tm) => {
    sync(tm.time);
    bar.firstChild.style.width = isFinite(tm.duration) && tm.duration > 0 ? (tm.time / tm.duration) * 100 + "%" : "0%";
  }));
  draw(); playIcon();
  el.querySelector(".k-top .icon-btn:last-child").focus();
}

/* --------------------------------------------------------------- ambient */
export function openAmbient() {
  if (!P.player.current) return;
  const { el, close, offs } = overlay("ambient", "Ambient view");
  const bg = h("div.amb-bg", { "aria-hidden": "true" });
  const art = h("div.amb-art");
  const title = h("div.amb-title"), sub = h("div.amb-sub");
  const line = h("div.amb-line"), next = h("div.amb-next");
  const clock = h("div.amb-clock");
  const bar = h("div.amb-progress", h("i"));
  // One big focusable button so OK / A / Enter / a click all close it.
  const exit = h("button.amb-exit", { type: "button", "aria-label": "Close ambient view" }, h("span.small", "Press any key to return"));
  exit.addEventListener("click", close);
  el.append(bg, h("div.amb-wrap", art, h("div.amb-meta", clock, title, sub, line, next, bar)), exit);
  let lines = null, plain = "";
  const draw = () => {
    const t = P.player.current;
    if (!t) return close();
    clear(art).append(artBox(t, "amb-cover"));
    title.textContent = t.title; sub.textContent = t.kind === "radio" ? "Live radio" + (t.artist ? " · " + t.artist : "") : t.artist || "";
    line.textContent = ""; next.textContent = ""; lines = null; plain = "";
    setTimeout(() => { const i = art.querySelector("img"); bg.style.backgroundImage = i ? `url("${i.currentSrc || i.src}")` : ""; }, 800);
    const my = t.id;
    loadLyrics(t, (r) => { if (P.player.current && P.player.current.id === my) { lines = r.lines || null; plain = r.plain ? r.plain.split("\n").find((x) => x.trim()) || "" : ""; if (!lines) line.textContent = plain; } });
  };
  const tick = () => { clock.textContent = fmt.clock(); };
  const timer = setInterval(tick, 10000);
  offs.push(() => clearInterval(timer), on("track", draw), on("time", (tm) => {
    bar.firstChild.style.width = isFinite(tm.duration) && tm.duration > 0 ? (tm.time / tm.duration) * 100 + "%" : tm.live ? "100%" : "0%";
    if (!lines) return;
    const i = lineAt(lines, tm.time);
    line.textContent = i >= 0 ? lines[i].text || "♪" : "";
    next.textContent = lines[i + 1] ? lines[i + 1].text : "";
  }));
  // Any key or click returns.
  const anyKey = (e) => { if (!/^(Shift|Control|Alt|Meta)$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); close(); } };
  document.addEventListener("keydown", anyKey, true);
  el.addEventListener("pointerdown", close);
  offs.push(() => document.removeEventListener("keydown", anyKey, true));
  tick(); draw();
  exit.focus();
}

// TV / installed screensaver: open the ambient view after a few idle minutes
// while something is playing (TV form factor, or when turned on in Settings).
export function startAmbientIdle() {
  let last = Date.now();
  const bump = () => { last = Date.now(); };
  for (const ev of ["keydown", "pointerdown", "pointermove", "wheel", "touchstart"]) addEventListener(ev, bump, { capture: true, passive: true });
  setInterval(() => {
    const want = device.form === "tv" || store.get("screensaver", false);
    if (!want || open || !P.player.playing || document.visibilityState !== "visible") return;
    if (document.querySelector(".backdrop, .menu, .car")) return;
    if (Date.now() - last > (device.form === "tv" ? 90e3 : 180e3)) openAmbient();
  }, 5000);
}
