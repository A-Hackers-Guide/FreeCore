// Companion tracks (accessibility): a sign-language video shown picture-in-
// picture over the film, or an audio-description / commentary track, loaded
// by you (a file on this device or a link) and kept in sync with the player.
import { h, pickFiles, toast, dialog, clamp } from "../core/core.js";
import { vi } from "./ui.js";
import { objectURL as inertURL } from "./safe.js";

const CORNERS = { br: "Bottom right", bl: "Bottom left", tr: "Top right", tl: "Top left" };

// Keeps a second media element in step with the main one.
export function syncCompanion(main, comp, getOffset) {
  let raf = 0, last = 0;
  const target = () => main.currentTime + getOffset();
  const fix = (force) => {
    const t = target();
    if (t < 0) { if (!comp.paused) comp.pause(); return; }
    if (force || Math.abs(comp.currentTime - t) > 0.35) { try { comp.currentTime = t; } catch {} }
  };
  const onPlay = () => { fix(true); if (target() >= 0) comp.play().catch(() => {}); };
  const onPause = () => comp.pause();
  const onSeek = () => fix(true);
  const onRate = () => { comp.playbackRate = main.playbackRate; };
  const loop = (ts) => {
    if (ts - last > 1000) { last = ts; if (!main.paused) { fix(false); if (comp.paused && target() >= 0) comp.play().catch(() => {}); } }
    raf = requestAnimationFrame(loop);
  };
  main.addEventListener("play", onPlay); main.addEventListener("pause", onPause); main.addEventListener("seeked", onSeek); main.addEventListener("ratechange", onRate);
  raf = requestAnimationFrame(loop);
  onRate();
  if (!main.paused) onPlay(); else fix(true);
  return () => {
    cancelAnimationFrame(raf);
    main.removeEventListener("play", onPlay); main.removeEventListener("pause", onPause); main.removeEventListener("seeked", onSeek); main.removeEventListener("ratechange", onRate);
  };
}

export function removeCompanion(player) {
  const c = player._companion;
  if (!c) return;
  c.stop(); c.el.pause(); c.el.removeAttribute("src"); try { c.el.load(); } catch {}
  c.box.remove();
  if (c.url) URL.revokeObjectURL(c.url);
  if (c.duck) player.v.volume = c.duck;
  player._companion = null;
}

export function attachCompanion(player, { src, name = "", kind = "sign", offset = 0, corner = "br", size = 28, volume = 1, duck = false, objectURL = "" }) {
  removeCompanion(player);
  const isSign = kind === "sign";
  const el = isSign ? h("video.vp-comp-video", { playsInline: true, muted: true, preload: "auto" }) : h("audio", { preload: "auto" });
  el.src = src;
  el.volume = clamp(volume, 0, 1);
  const st = { offset, corner, size };
  const close = h("button.vp-comp-x", { type: "button", "aria-label": "Remove companion track", title: "Remove", onclick: (e) => { e.stopPropagation(); removeCompanion(player); } }, vi("close"));
  const box = h("div.vp-comp" + (isSign ? "" : ".audio"), { dataset: { corner }, style: { "--size": size + "%" }, "aria-label": isSign ? "Sign-language video" : "Audio description track" },
    isSign ? el : h("span.vp-comp-label", vi("audiotrack"), name || "Audio description"), close, isSign ? null : el);
  player.el.append(box);
  const prevVol = duck ? player.v.volume : 0;
  if (duck) player.v.volume = Math.max(0.15, player.v.volume * 0.45);
  const stop = syncCompanion(player.v, el, () => -st.offset);
  player._companion = { el, box, stop, url: objectURL, kind, name, st, duck: prevVol || 0 };
  const onDestroy = (e) => { if (e.detail === player) { removeEventListener("fv:player-destroy", onDestroy); removeCompanion(player); } };
  addEventListener("fv:player-destroy", onDestroy);
  el.addEventListener("error", () => { toast("The companion track couldn't be played (format or link)."); removeCompanion(player); }, { once: true });
  return player._companion;
}

// The dialog: pick a sign-language video or an audio-description track.
export async function companionDialog(player) {
  const cur = player._companion;
  let kind = cur ? cur.kind : "sign", file = null;
  const kindSel = h("select.input", { "aria-label": "Kind of track" },
    h("option", { value: "sign", selected: kind === "sign" }, "Sign-language video (picture-in-picture)"),
    h("option", { value: "ad", selected: kind === "ad" }, "Audio description / commentary (sound only)"));
  const url = h("input.input", { type: "url", placeholder: "https://… (MP4 / WebM / MP3 / M4A link) — or pick a file", "aria-label": "Link" });
  const fileLbl = h("span.muted.small", cur ? "Now: " + (cur.name || "companion track") : "No file picked");
  const offset = h("input.input", { type: "number", step: "0.1", value: String(cur ? cur.st.offset : 0), "aria-label": "Offset in seconds" });
  const corner = h("select.input", { "aria-label": "Corner" }, Object.entries(CORNERS).map(([k, l]) => h("option", { value: k, selected: (cur ? cur.st.corner : "br") === k }, l)));
  const size = h("input.range", { type: "range", min: "15", max: "50", step: "1", value: String(cur ? cur.st.size : 28), "aria-label": "Size" });
  const duck = h("input", { type: "checkbox" });
  const v = await dialog({
    title: "Companion track",
    body: h("div.stack",
      h("p.muted.small", "Add a sign-language interpretation video or an audio-description track for this film. It stays in sync with the player (play, pause, seek, speed). Nothing is uploaded."),
      h("label.field", h("span", "Kind"), kindSel),
      h("div.row.wrap", h("button.btn.ghost.sm", { type: "button", onclick: async () => { const f = await pickFiles({ accept: "video/*,audio/*", multiple: false }); if (f[0]) { file = f[0]; fileLbl.textContent = file.name; } } }, vi("upload"), "Pick a file…"), fileLbl),
      h("label.field", h("span", "…or a link"), url),
      h("label.field", h("span", "Starts this many seconds after the film starts (negative = before)"), offset),
      h("div.row.wrap", h("label.field", h("span", "Corner (sign language)"), corner), h("label.field.grow", h("span", "Size"), size)),
      h("label.row.setting", h("div.grow", h("div", "Lower the film's volume"), h("div.muted.small", "Makes the description easier to hear.")), h("span.switch", duck, h("i")))),
    actions: [
      ...(cur ? [{ label: "Remove", danger: true, value: "remove" }] : []),
      { label: "Cancel", value: null }, { label: cur && !file && !url.value ? "Update" : "Add", primary: true, value: "ok" }],
  });
  if (v === "remove") { removeCompanion(player); return; }
  if (v !== "ok") return;
  if (cur && !file && !url.value.trim()) {
    cur.st.offset = +offset.value || 0; cur.st.corner = corner.value; cur.st.size = +size.value;
    cur.box.dataset.corner = corner.value; cur.box.style.setProperty("--size", size.value + "%");
    try { cur.el.currentTime = Math.max(0, player.v.currentTime - cur.st.offset); } catch {}
    return;
  }
  let src = url.value.trim(), objectURL = "", name = "";
  if (file) { objectURL = src = inertURL(file); name = file.name; }
  else if (src) { if (!/^https?:\/\//i.test(src)) { toast("Use an http(s) link or pick a file."); return; } try { name = decodeURIComponent(new URL(src).pathname.split("/").pop()); } catch { name = src; } }
  else { toast("Pick a file or paste a link first."); return; }
  attachCompanion(player, { src, objectURL, name, kind: kindSel.value, offset: +offset.value || 0, corner: corner.value, size: +size.value, duck: duck.checked });
  player.flash(kindSel.value === "sign" ? "pip" : "audiotrack", kindSel.value === "sign" ? "Sign-language video on" : "Audio description on", 1600);
}
