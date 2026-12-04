// Mini player window (desktop Chrome / Edge): the Document Picture-in-Picture
// API opens a small always-on-top window with art, title and controls.
import { h, icon, toast } from "../core/core.js";
import * as P from "./player.js";
import { on, isStream, isSpoken } from "./store.js";
import { artBox, likeButton } from "./ui.js";

export const canPiP = () => "documentPictureInPicture" in window && window.isSecureContext;
let win = null;

export async function openPiP() {
  if (!canPiP()) { toast("This browser can't open a mini player window."); return; }
  if (win && !win.closed) { win.focus(); return; }
  if (!P.player.current) { toast("Play something first."); return; }
  try { win = await documentPictureInPicture.requestWindow({ width: 340, height: 400 }); }
  catch { toast("Couldn't open the mini player window."); return; }
  const d = win.document;
  // Same look: copy the stylesheets and theme attributes.
  for (const l of document.querySelectorAll('link[rel="stylesheet"]')) d.head.append(Object.assign(d.createElement("link"), { rel: "stylesheet", href: l.href }));
  for (const a of ["data-theme", "data-app"]) { const v = document.documentElement.getAttribute(a); if (v) d.documentElement.setAttribute(a, v); }
  d.documentElement.setAttribute("data-input", "mouse");
  d.title = "FreeMusic";
  const art = h("div.pip-art"), title = h("div.pip-title.ellipsis"), sub = h("div.pip-sub.ellipsis");
  const playB = h("button.icon-btn.fill.lg2", { type: "button", "aria-label": "Play / pause", onclick: () => P.toggle() });
  const prevB = h("button.icon-btn", { type: "button", "aria-label": "Previous", html: icon("prev"), onclick: () => P.prev() });
  const nextB = h("button.icon-btn", { type: "button", "aria-label": "Next", html: icon("next"), onclick: () => P.next() });
  const likeSlot = h("span");
  const seek = h("input.range.pip-seek", { type: "range", min: 0, max: 1000, value: 0, "aria-label": "Seek" });
  let dragging = false;
  seek.addEventListener("pointerdown", () => { dragging = true; });
  seek.addEventListener("change", () => { const { duration } = P.times(); if (isFinite(duration)) P.seek((seek.value / 1000) * duration); dragging = false; });
  const time = h("div.pip-time.muted.small");
  const root = h("div.pip", art, h("div.pip-meta", h("div.grow", title, sub), likeSlot), seek, time, h("div.pip-controls", prevB, playB, nextB));
  d.body.append(root);
  const drawTrack = () => {
    const t = P.player.current;
    if (!t) return;
    const a = artBox(t, "pip-cover");
    // Lazy images watch the main window; load this one straight away.
    const img = a.querySelector("img");
    if (img && img.dataset.src) img.src = img.dataset.src;
    art.replaceChildren(a);
    title.textContent = t.title; sub.textContent = t.artist || "";
    likeSlot.replaceChildren(isSpoken(t) ? "" : likeButton(t));
    seek.disabled = isStream(t);
  };
  const drawState = () => { const p = P.player.playing || P.player.buffering; playB.innerHTML = icon(p ? "pause" : "play"); };
  const offs = [on("track", drawTrack), on("state", drawState), on("time", (tm) => {
    if (!dragging) seek.value = isFinite(tm.duration) && tm.duration > 0 ? Math.round((tm.time / tm.duration) * 1000) : 0;
    time.textContent = tm.live ? "LIVE" : `${fmtT(tm.time)} / ${fmtT(tm.duration)}`;
  })];
  // Keyboard inside the mini window: space / arrows.
  d.addEventListener("keydown", (e) => {
    if (e.key === " " && e.target.tagName !== "BUTTON") { e.preventDefault(); P.toggle(); }
    else if (e.key === "ArrowRight" && e.shiftKey) P.next();
    else if (e.key === "ArrowLeft" && e.shiftKey) P.prev();
  });
  win.addEventListener("pagehide", () => { offs.forEach((f) => f()); win = null; });
  drawTrack(); drawState();
}
const fmtT = (s) => { if (!isFinite(s)) return "--:--"; s = Math.floor(s); const m = Math.floor(s / 60); return (m >= 60 ? Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0") : m) + ":" + String(s % 60).padStart(2, "0"); };
