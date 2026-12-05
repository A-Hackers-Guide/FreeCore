// Full-screen viewer: swipe / arrows / remote / gamepad, pinch & double-tap
// zoom, pan, info panel (EXIF, map, albums, tags), video playback, and the
// slideshow (transitions, Ken Burns, optional music from a local file).
import { h, icon, iconBtn, clear, toast, fmt, menu, confirmDialog, promptDialog, keepAwake, device, pickFiles, haptic, clamp, shuffleArray, plural, openIn } from "../core/core.js";
import { mapActionFor, messengerAllowed } from "./safety.js";
import { TRANSITION_CHOICES, pickTransition, nextTrack } from "./slides.js";
import { files, store, prefs, emit, on } from "./store.js";
import { lib, thumbURL, fullURL, getEdit, setFav, trash, restore, setTags, setTaken, rename, albumsOf, addToAlbum, removeFromAlbum, updateAlbum, saveEdit, clearEdit, placeKey, setRating, setFlag, setHidden } from "./library.js";
import { nextRating } from "./organize.js";
import { cameraName, exposureLine, shutterText } from "./exif.js";
import { loadBitmap, render } from "./render.js";
import { recipeSummary, normalizeRecipe, pickCopyable } from "./recipe.js";
import { fmtDateTime, pickAlbum, btn, go } from "./ui.js";
import { shareItems, downloadItems, messengerItem, exportDialog } from "./share.js";

export const modes = { viewer: null, slideshow: null, editor: null };
export const viewerOpen = () => !!modes.viewer;

let editorOpener = null;
export const setEditorOpener = (f) => { editorOpener = f; };

const screenMax = () => Math.min(device.lowEnd ? 1600 : 2800, Math.round(Math.max(innerWidth, innerHeight) * Math.min(2, devicePixelRatio || 1)));

/* ----------------------------------------------------------------- viewer */

export function openViewer(list, index = 0, opts = {}) {
  if (modes.viewer) modes.viewer.close(true);
  list = list.filter(Boolean);
  if (!list.length) return;
  let idx = clamp(index, 0, list.length - 1);
  let infoOpen = store.get("infoOpen", false) && innerWidth > 900;
  let chrome = true;
  let media = null;
  let z = { s: 1, x: 0, y: 0 };
  let showOriginal = false;

  const title = h("div.v-title", h("div.v-name.ellipsis"), h("div.v-date.small"));
  const favBtn = iconBtn("heartOutline", "Favourite (F)", () => toggleFav());
  const infoBtn = iconBtn("info", "Info (I)", () => toggleInfo());
  const actions = h("div.v-actions",
    iconBtn("share", "Share", () => shareItems([cur()])),
    favBtn,
    iconBtn("edit", "Edit (E)", () => edit()),
    infoBtn,
    iconBtn("delete", "Move to trash (Delete)", () => del()),
    iconBtn("more", "More", (e) => moreMenu(e)));
  const top = h("div.v-top", iconBtn("back", "Back (Esc)", () => close()), title, h("div.grow"), iconBtn("slideshow", "Slideshow (S)", () => { const l = list, i = idx; close(true); startSlideshow(l, i); }, "v-ss"), actions);
  const stage = h("div.v-stage");
  const prevB = h("button.v-nav.prev", { type: "button", "aria-label": "Previous (Left arrow)", onclick: () => step(-1), html: icon("chevron") });
  const nextB = h("button.v-nav.next", { type: "button", "aria-label": "Next (Right arrow)", onclick: () => step(1), html: icon("chevron") });
  const info = h("aside.v-info", { "aria-label": "Photo info" });
  const counter = h("div.v-count.small");
  const root = h("div.viewer", { role: "dialog", "aria-modal": "true", "aria-label": "Photo viewer", dataset: { nav: "capture" }, tabindex: "-1" }, stage, top, prevB, nextB, counter, info);
  document.body.append(root);
  root.focus();
  history.pushState({ fpViewer: 1 }, "");
  const onPop = () => { if (modes.viewer === api && !(history.state && history.state.fpViewer)) close(true, true); };
  addEventListener("popstate", onPop);
  const onBack = (e) => { if (modes.viewer === api && !modes.editor && !modes.slideshow && !document.querySelector(".backdrop, .menu")) { e.preventDefault(); back(); } };
  const back = () => { if (infoOpen && innerWidth <= 900) toggleInfo(false); else close(); };
  addEventListener("fc:back", onBack);
  const offLib = on("library", () => { if (!root.isConnected) return; const it = cur(); if (!lib.items.has(it.id) || it.trashed) { list.splice(idx, 1); if (!list.length) close(); else show(Math.min(idx, list.length - 1), 0); } else { updateChrome(); if (infoOpen) renderInfo(); } });
  const offItem = on("item", (id) => { if (root.isConnected && cur().id === id) show(idx, 0); });
  // The Hidden vault locked (idle, page hidden, "Lock now"): decrypted photos leave the screen.
  const offLock = on("vaultlock", () => { if (list.some((x) => x && x.enc)) close(); });

  const cur = () => list[idx];
  function updateChrome() {
    const it = cur();
    title.firstChild.textContent = it.name;
    title.lastChild.textContent = fmtDateTime(it.taken) + (it.kind === "video" && it.duration ? " · " + fmt.time(it.duration) : "");
    favBtn.innerHTML = icon(it.fav ? "heart" : "heartOutline");
    favBtn.classList.toggle("on", !!it.fav);
    infoBtn.classList.toggle("on", infoOpen);
    counter.textContent = `${idx + 1} / ${list.length}`;
    prevB.hidden = idx === 0; nextB.hidden = idx === list.length - 1;
    root.classList.toggle("info-open", infoOpen);
  }

  async function show(i, dir = 0) {
    idx = clamp(i, 0, list.length - 1);
    const it = cur();
    updateChrome();
    if (infoOpen) renderInfo();
    resetZoom();
    showOriginal = false;
    const el = await mediaFor(it, () => idx === i && it === cur());
    if (idx !== i || it !== cur()) return;
    if (media && media.tagName === "VIDEO") { media.pause(); }
    clear(stage).append(el);
    media = el;
    if (dir && !device.lowEnd) { el.classList.add(dir > 0 ? "from-right" : "from-left"); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("from-right", "from-left"))); }
    // warm up the neighbours
    for (const n of [list[idx + 1], list[idx - 1]]) if (n && n.kind === "image" && !getEdit(n.id)) fullURL(n).catch(() => {});
  }

  async function mediaFor(it, still) {
    const thumb = await thumbURL(it).catch(() => null);
    if (it.kind === "video") {
      const v = h("video.v-media", { controls: true, playsinline: true, preload: "metadata", poster: thumb || "" });
      fullURL(it).then((u) => { if (u) { v.src = u; if (still()) v.play().catch(() => {}); } else stage.append(missingNote(it)); });
      return v;
    }
    const r = getEdit(it.id);
    if (r && !showOriginal) {
      const ph = h("img.v-media", { src: thumb || "", alt: it.name, draggable: "false" });
      (async () => {
        try {
          const bmp = await loadBitmap(it, { maxSide: screenMax() });
          if (!still()) return;
          const c = render(bmp, r, { maxSide: screenMax() });
          c.className = "v-media";
          c.setAttribute("role", "img"); c.setAttribute("aria-label", it.name);
          if (still() && media === ph) { ph.replaceWith(c); media = c; applyZoom(); }
        } catch { if (still()) stage.append(missingNote(it)); }
      })();
      return ph;
    }
    const img = h("img.v-media", { src: thumb || "", alt: it.name, draggable: "false", decoding: "async" });
    fullURL(it).then(async (u) => {
      if (!u) { if (still()) stage.append(missingNote(it)); return; }
      const full = new Image();
      full.src = u;
      try { await full.decode(); if (still() && media === img) img.src = u; }
      catch {
        // RAW / TIFF: the browser can't show the file itself, but our decoder can (raw.js)
        try {
          const bmp = await loadBitmap(it, { maxSide: screenMax() });
          if (!still() || media !== img) return;
          const c = render(bmp, null, { maxSide: screenMax() });
          c.className = "v-media"; c.setAttribute("role", "img"); c.setAttribute("aria-label", it.name);
          img.replaceWith(c); media = c; applyZoom();
          return;
        } catch {}
        if (still()) stage.append(h("div.v-note", icon("warning") && h("span", { html: icon("warning"), style: "display:contents" }), h("span", `This browser can't display ${(it.type || "this file").replace("image/", "").toUpperCase()} files.`))); }
    });
    return img;
  }
  const missingNote = (it) => h("div.v-note", h("span", { html: icon("warning"), style: "display:contents" }), h("span", it.src === "fs" ? "The folder this photo is in isn't connected. Reconnect it from the Photos page." : "The original file isn't on this device. Add it again to see it in full."));

  function step(d) {
    const n = idx + d;
    if (n < 0 || n >= list.length) { haptic("warn"); bump(d); return; }
    show(n, d);
  }
  function bump(d) { if (!media || device.lowEnd) return; media.animate([{ transform: "translateX(0)" }, { transform: `translateX(${-d * 30}px)` }, { transform: "translateX(0)" }], { duration: 260 }); }

  /* zoom & pan */
  function resetZoom() { z = { s: 1, x: 0, y: 0 }; applyZoom(); }
  function applyZoom() {
    if (!media || media.tagName === "VIDEO") return;
    clampPan();
    media.style.transform = z.s === 1 ? "" : `translate(${z.x}px, ${z.y}px) scale(${z.s})`;
    root.classList.toggle("zoomed", z.s > 1.01);
  }
  function clampPan() {
    if (!media) return;
    const r = stage.getBoundingClientRect();
    const w = media.offsetWidth * z.s, hh = media.offsetHeight * z.s;
    const mx = Math.max(0, (w - r.width) / 2), my = Math.max(0, (hh - r.height) / 2);
    z.x = clamp(z.x, -mx, mx); z.y = clamp(z.y, -my, my);
  }
  function zoomAt(ns, cx, cy) {
    const r = stage.getBoundingClientRect();
    const px = cx - (r.left + r.width / 2), py = cy - (r.top + r.height / 2);
    ns = clamp(ns, 1, 8);
    z.x = px - (px - z.x) * (ns / z.s); z.y = py - (py - z.y) * (ns / z.s);
    z.s = ns;
    if (ns === 1) { z.x = 0; z.y = 0; }
    applyZoom();
  }
  const zoomBy = (k) => { const r = stage.getBoundingClientRect(); zoomAt(z.s * k, r.left + r.width / 2, r.top + r.height / 2); };

  const pts = new Map();
  let g = null, lastTap = 0, tapTimer = 0;
  stage.addEventListener("pointerdown", (e) => {
    if (media && media.tagName === "VIDEO" && e.target === media) return;
    stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) g = { sx: e.clientX, sy: e.clientY, x0: z.x, y0: z.y, t: Date.now(), moved: false, mode: z.s > 1.01 ? "pan" : "swipe" };
    else if (pts.size === 2) { const [a, b] = [...pts.values()]; g = { mode: "pinch", d0: Math.hypot(a.x - b.x, a.y - b.y), s0: z.s, moved: true }; }
  });
  stage.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId) || !g) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g.mode === "pinch" && pts.size === 2) {
      const [a, b] = [...pts.values()];
      zoomAt(g.s0 * (Math.hypot(a.x - b.x, a.y - b.y) / (g.d0 || 1)), (a.x + b.x) / 2, (a.y + b.y) / 2);
      return;
    }
    const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
    if (Math.hypot(dx, dy) > 8) g.moved = true;
    if (g.mode === "pan") { z.x = g.x0 + dx; z.y = g.y0 + dy; applyZoom(); }
    else if (g.moved && media) {
      const vertical = Math.abs(dy) > Math.abs(dx);
      media.style.transition = "none";
      media.style.transform = vertical && dy > 0 ? `translateY(${dy}px) scale(${1 - Math.min(0.3, dy / 1500)})` : `translateX(${dx}px)`;
      root.style.setProperty("--fade", vertical && dy > 0 ? String(1 - Math.min(0.7, dy / 500)) : "1");
    }
  });
  const end = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (!g) return;
    if (g.mode === "pinch") { if (pts.size === 0) g = null; return; }
    const dx = e.clientX - g.sx, dy = e.clientY - g.sy, dt = Date.now() - g.t;
    if (g.mode === "swipe" && media) {
      media.style.transition = ""; root.style.setProperty("--fade", "1");
      const fast = dt < 300;
      if (Math.abs(dx) > Math.abs(dy) && (Math.abs(dx) > innerWidth * 0.18 || (fast && Math.abs(dx) > 40))) { media.style.transform = ""; step(dx < 0 ? 1 : -1); }
      else if (dy > 120 || (fast && dy > 60)) { close(); return; }
      else if (dy < -100 && !infoOpen) { media.style.transform = ""; toggleInfo(true); }
      else media.style.transform = "";
    }
    if (!g.moved && e.type === "pointerup") {
      const now = Date.now();
      if (now - lastTap < 300) { clearTimeout(tapTimer); lastTap = 0; zoomAt(z.s > 1.01 ? 1 : 2.5, e.clientX, e.clientY); }
      else { lastTap = now; tapTimer = setTimeout(() => { if (e.pointerType !== "mouse") toggleChrome(); }, 300); }
    }
    g = null;
  };
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", end);
  stage.addEventListener("wheel", (e) => {
    if (media && media.tagName === "VIDEO") return;
    e.preventDefault();
    zoomAt(z.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025)), e.clientX, e.clientY);
  }, { passive: false });
  stage.addEventListener("dblclick", (e) => e.preventDefault());

  function toggleChrome(v) { chrome = v == null ? !chrome : v; root.classList.toggle("bare", !chrome); }
  let idleT = 0;
  root.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    root.classList.remove("idle"); clearTimeout(idleT);
    idleT = setTimeout(() => root.classList.add("idle"), 2600);
  });

  /* actions */
  async function toggleFav() { const it = cur(); const v = await setFav([it.id]); toast(v ? "Added to favourites" : "Removed from favourites", { ms: 1200 }); haptic("tap"); }
  function toggleInfo(v) { infoOpen = v == null ? !infoOpen : v; store.set("infoOpen", infoOpen); updateChrome(); if (infoOpen) renderInfo(); }
  async function del() {
    const it = cur();
    await trash([it.id]);
    toast(`Moved to trash`, { action: "Undo", onAction: () => restore([it.id]), ms: 6000 });
  }
  function edit() {
    const it = cur();
    if (it.kind === "video") { if (media && media.tagName === "VIDEO") media.pause(); import("./video.js").then((m) => m.openVideoEditor(it)).catch((e) => toast(e.message)); return; }
    if (editorOpener) editorOpener(it, { from: "viewer" });
  }
  async function rate(n) { const it = cur(); const v = nextRating(it.rating, n); await setRating([it.id], v); toast(v ? "★".repeat(v) : "Rating cleared", { ms: 900 }); haptic("tap"); if (infoOpen) renderInfo(); }
  async function flag(f) { const it = cur(); const v = f && it.flag === f ? null : f; await setFlag([it.id], v); toast(v === "pick" ? "Flagged as a pick" : v === "reject" ? "Rejected" : "Flag cleared", { ms: 900 }); if (infoOpen) renderInfo(); }
  async function hide() {
    const it = cur();
    await setHidden([it.id], true);
    toast("Moved to Hidden. Open it from Albums → Hidden.", { action: "Undo", onAction: () => setHidden([it.id], false), ms: 6000 });
    list.splice(idx, 1);
    if (!list.length) close(); else show(Math.min(idx, list.length - 1), 0);
  }
  function moreMenu(e) {
    const it = cur();
    menu(e, [
      { label: "Download", icon: "download", onclick: () => downloadItems([it]) },
      it.kind === "image" ? { label: "Export (format, size, privacy)…", icon: "save", onclick: () => exportDialog(it) } : null,
      it.kind === "image" ? { label: "Extract text (copy, notes, flashcards)…", icon: "docScan", onclick: () => import("./textfromphoto.js").then((m) => m.textFromPhoto(it)).catch((e) => toast("Couldn't open text reading: " + e.message)) } : null,
      { label: "Download original file", icon: "file", onclick: () => downloadItems([it], { original: true }) },
      messengerAllowed(it) ? { label: "Send in FreeMessenger", icon: "chat", onclick: () => messengerItem(it) } : null,
      "-",
      { label: "Add to album", icon: "album", onclick: async () => { const a = await pickAlbum(); if (a) { await addToAlbum(a, [it.id]); toast("Added to " + lib.albums.get(a).name); } } },
      opts.albumId && lib.albums.has(opts.albumId) ? { label: "Use as album cover", icon: "photo", onclick: () => { updateAlbum(opts.albumId, { cover: it.id }); toast("Album cover updated"); } } : null,
      opts.albumId && lib.albums.has(opts.albumId) ? { label: "Remove from album", icon: "remove", onclick: () => removeFromAlbum(opts.albumId, [it.id]) } : null,
      it.kind === "image" ? { label: "Rotate", icon: "rotateRight", onclick: () => quickRotate(it) } : null,
      it.kind === "image" && getEdit(it.id) ? { label: "Copy edits", icon: "copy", onclick: () => { store.set("clipboard", pickCopyable(getEdit(it.id))); toast("Edits copied. Paste them on other photos."); } } : null,
      it.kind === "image" && store.get("clipboard", null) ? { label: "Paste edits", icon: "paste", onclick: async () => { const { pasteInto } = await import("./recipe.js"); const { renderThumbFor } = await import("./batch.js"); const r = pasteInto(getEdit(it.id), store.get("clipboard")); await saveEdit(it.id, r, await renderThumbFor(it, r)); toast("Edits pasted"); } } : null,
      it.kind === "image" && getEdit(it.id) ? { label: "Revert to original", icon: "history", onclick: async () => { if (await confirmDialog("Revert to original?", "Removes every edit on this photo. The original was never changed.", "Revert")) clearEdit(it.id); } } : null,
      "-",
      { label: "Rename", icon: "edit", onclick: async () => { const n = await promptDialog("Rename", { value: it.name }); if (n) rename(it.id, n); } },
      mapActionFor(it) ? { label: "Show on FreeMaps", icon: "map", onclick: () => showOnMaps(it) } : null,
      { label: it.gps ? "Change location…" : "Set location…", icon: "place", onclick: () => import("./insights.js").then((m) => m.locationDialog([it])) },
      { label: "Shift date & time…", icon: "history", onclick: () => import("./insights.js").then((m) => m.shiftDatesDialog([it])) },
      it.kind === "image" ? { label: "Print (ID photo, prints)…", icon: "print", onclick: () => { close(); setTimeout(() => import("./create.js").then((m) => m.createWith("print", [it])), 150); } } : null,
      it.kind === "image" && !it.hidden ? { label: "Similar photos", icon: "dupe", onclick: () => { close(); setTimeout(() => { location.hash = "#/similar?id=" + encodeURIComponent(it.id); }, 150); } } : null,
      it.hidden ? { label: "Unhide", icon: "eye", onclick: async () => { await setHidden([it.id], false); toast("Back in your library."); } } : { label: "Hide (locked album)", icon: "visibilityOff", onclick: () => hide() },
      { label: showOriginal ? "Show edited" : "Show original", icon: "compare", onclick: () => { showOriginal = !showOriginal; const keep = showOriginal; show(idx, 0).then(() => { showOriginal = keep; }); } },
      { label: "Full screen", icon: "fullscreen", onclick: () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen().catch(() => {})) },
    ]);
  }
  async function quickRotate(it) {
    const r = normalizeRecipe(getEdit(it.id) || {});
    r.rotate = (r.rotate + 90) % 360;
    const { renderThumbFor } = await import("./batch.js");
    await saveEdit(it.id, r, await renderThumbFor(it, r));
  }

  /* info panel */
  function renderInfo() {
    const it = cur();
    const e = it.exif || {};
    const rows = [];
    const row = (ic, main, sub, extra) => h("div.v-row", h("span.v-ic", { html: icon(ic) }), h("div.grow", h("div", main), sub ? h("div.muted.small", sub) : null), extra || null);
    rows.push(h("div.v-info-head", h("h3", "Info"), iconBtn("close", "Close info", () => toggleInfo(false))));
    const desc = h("textarea.input.v-desc", { rows: 2, placeholder: "Add a description", "aria-label": "Description", value: it.note || "", onchange: async () => { it.note = desc.value.trim(); const { db } = await import("./store.js"); await db.put("items", it.id, it); } });
    rows.push(desc);
    const stars = h("div.v-stars", { role: "group", "aria-label": "Rating" }, [1, 2, 3, 4, 5].map((n) => h("button.v-star" + ((it.rating || 0) >= n ? ".on" : ""), { type: "button", title: `${n} star${n > 1 ? "s" : ""} (${n})`, "aria-label": `${n} star${n > 1 ? "s" : ""}`, "aria-pressed": String((it.rating || 0) >= n), onclick: () => rate(n), html: icon((it.rating || 0) >= n ? "star" : "starOutline") })));
    rows.push(h("div.v-rate", stars, h("div.grow"),
      h("button.chip" + (it.flag === "pick" ? ".on" : ""), { type: "button", title: "Pick (P)", onclick: () => flag("pick") }, h("span", { html: icon("flag"), style: "display:contents" }), "Pick"),
      h("button.chip" + (it.flag === "reject" ? ".on" : ""), { type: "button", title: "Reject (X)", onclick: () => flag("reject") }, h("span", { html: icon("reject"), style: "display:contents" }), "Reject")));
    rows.push(row("history", fmtDateTime(it.taken), it.takenSrc === "exif" ? "From the camera" : it.takenSrc === "name" ? "From the file name" : it.takenSrc === "file" ? "File date (no camera date)" : it.takenSrc === "manual" ? "Set by you" : it.takenSrc === "video" ? "From the video" : "",
      iconBtn("edit", "Change date", async () => {
        const d = new Date(it.taken); const pad = (n) => String(n).padStart(2, "0");
        const v = await promptDialog("Date and time taken", { type: "datetime-local", value: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` });
        if (v) setTaken(it.id, new Date(v).getTime());
      }, "sm")));
    const mp = it.w && it.h ? ((it.w * it.h) / 1e6).toFixed(1) + " MP · " + it.w + " × " + it.h : "";
    rows.push(row(it.kind === "video" ? "movie" : "photo", it.name, [mp, fmt.bytes(it.size), (it.type || "").replace(/^(image|video)\//, "").toUpperCase()].filter(Boolean).join(" · ")));
    if (it.camera || e.lens) rows.push(row("camera", it.camera || cameraName(e) || "Camera", [e.lens, exposureLine(e)].filter(Boolean).join(" · ")));
    const details = [e.focal35 ? `${e.focal35} mm (35 mm equiv.)` : "", e.bias ? `${e.bias > 0 ? "+" : ""}${e.bias} EV` : "", e.flash ? "Flash " + e.flash.toLowerCase() : "", e.software ? e.software : ""].filter(Boolean);
    if (details.length) rows.push(h("div.small.muted.v-details", details.join(" · ")));
    if (it.gps) {
      const { lat, lon } = it.gps;
      // FreeMaps gets the coordinates only, and never for vault or hidden photos (safety.js mapActionFor).
      const onMap = mapActionFor(it);
      rows.push(row("place", `${lat.toFixed(5)}, ${lon.toFixed(5)}`, it.gps.alt != null ? `Altitude ${Math.round(it.gps.alt)} m` : "",
        onMap ? iconBtn("map", "Show on FreeMaps", () => showOnMaps(it), "sm") : null));
      rows.push(prefs.mapPreviews ? staticMap(lat, lon, 13, onMap ? () => showOnMaps(it) : null) : h("button.btn.ghost.sm", { type: "button", onclick: (ev) => ev.currentTarget.replaceWith(staticMap(lat, lon, 13, onMap ? () => showOnMaps(it) : null)) }, "Show map"));
      rows.push(h("div.row.wrap", onMap ? h("button.btn.ghost.sm.v-tomaps", { type: "button", onclick: () => showOnMaps(it) }, "Show on FreeMaps") : null, h("a.btn.ghost.sm", { href: "#/album/" + encodeURIComponent("smart:place:" + placeKey(it.gps)) , onclick: () => close(true) }, "Photos nearby")));
    }
    if (it.src === "fs" && it.path) rows.push(row("folder", it.path, (lib.dirs.find((d) => d.id === it.folder) || {}).name || "Linked folder"));
    const albums = albumsOf(it.id);
    rows.push(h("div.v-sec", h("div.v-sec-h", h("span", "Albums"), iconBtn("add", "Add to album", async () => { const a = await pickAlbum(); if (a) addToAlbum(a, [it.id]); }, "sm")),
      albums.length ? h("div.chips.wrap", albums.map((a) => h("a.chip", { href: "#/album/" + a.id, onclick: () => close(true) }, a.name))) : h("p.small.muted", "Not in any album.")));
    const tagIn = h("input.input", { placeholder: "Add a tag and press Enter", "aria-label": "Add tag", onkeydown: (ev) => { if (ev.key === "Enter" && tagIn.value.trim()) { setTags(it.id, [...(it.tags || []), ...tagIn.value.split(",")]); tagIn.value = ""; } } });
    rows.push(h("div.v-sec", h("div.v-sec-h", h("span", "Tags")),
      (it.tags || []).length ? h("div.chips.wrap", it.tags.map((t) => h("button.chip", { type: "button", title: "Remove tag", onclick: () => setTags(it.id, it.tags.filter((x) => x !== t)) }, t, " ×"))) : null, tagIn));
    const r = getEdit(it.id);
    if (r) rows.push(h("div.v-sec", h("div.v-sec-h", h("span", "Edits")), h("p.small", recipeSummary(r).join(", ")),
      h("div.row.wrap", btn("edit", "Edit", () => edit(), "ghost sm"), btn("history", "Revert", async () => { if (await confirmDialog("Revert to original?", "Removes every edit on this photo.", "Revert")) clearEdit(it.id); }, "ghost sm"))));
    if (it.copyOf && lib.items.has(it.copyOf)) rows.push(h("p.small.muted", "Edited copy of ", h("button.linkish", { type: "button", onclick: () => { const o = lib.items.get(it.copyOf); const i = list.indexOf(o); if (i >= 0) show(i, 0); else openViewer([o], 0); } }, lib.items.get(it.copyOf).name)));
    if (it.gps) rows.push(h("p.small.muted", "Sharing removes the location by default (change it in Export)."));
    clear(info).append(...rows);
  }

  function close(silent = false, fromPop = false) {
    if (modes.viewer !== api) return;
    modes.viewer = null;
    if (media && media.tagName === "VIDEO") media.pause();
    removeEventListener("popstate", onPop);
    removeEventListener("fc:back", onBack);
    offLib(); offItem(); offLock();
    if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
    root.remove();
    if (!fromPop && history.state && history.state.fpViewer) history.back();
    emit("viewer-closed", cur && list[idx] ? list[idx].id : null);
    void silent;
  }

  const api = {
    close, back, step, toggleFav, toggleInfo, edit, del, zoomBy, resetZoom, rate, flag, hide,
    current: cur, list: () => list,
    playPause: () => { if (media && media.tagName === "VIDEO") media.paused ? media.play() : media.pause(); else { const l = list, i = idx; close(true); startSlideshow(l, i); } },
    first: () => show(0, -1), last: () => show(list.length - 1, 1),
    rotate: () => { const it = cur(); if (it.kind === "image") quickRotate(it); },
  };
  modes.viewer = api;
  updateChrome();
  show(idx, 0);
  return api;
}

// "Show on FreeMaps": in a new tab (the library stays open here), coordinates
// only. With "Map previews" off the user has said no map requests for photo
// places, so FreeMaps (which loads map images for the spot) is opened only
// after asking.
export async function showOnMaps(it) {
  const a = mapActionFor(it);
  if (!a) { toast(it && (it.enc || it.hidden) ? "Locations of hidden and vault photos stay in FreePhotos." : "This photo has no location."); return; }
  if (!prefs.mapPreviews && !(await confirmDialog("Show on FreeMaps?", "FreeMaps loads map images around this spot from the map server. Only the coordinates go to FreeMaps, never the photo.", "Show on FreeMaps"))) return;
  openIn("maps", a.route, { newTab: true });
}
export function mapsLink(lat, lon) {
  // Coordinates only, in the #fragment (never sent to a server); no file name in the URL or history.
  return `/FreeCore/FreeMaps/#/@${(+lat).toFixed(6)},${(+lon).toFixed(6)},16z?q=Photo%20location`;
}

// A small static map from OpenStreetMap tiles with a pin. Only loads when shown.
export function staticMap(lat, lon, zoom = 13, onOpen = null) {
  const n = 2 ** zoom;
  const xt = ((lon + 180) / 360) * n;
  const yt = ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
  const W = 320, H = 170;
  // A button to FreeMaps when allowed (onOpen), else just a picture (vault / hidden photos).
  const box = onOpen ? h("button.v-map", { type: "button", onclick: onOpen, "aria-label": "Show this place on FreeMaps", style: { width: "100%", height: H + "px", padding: "0", border: "0", display: "block" } })
    : h("div.v-map", { role: "img", "aria-label": "Map of where this photo was taken", style: { width: "100%", height: H + "px" } });
  const inner = h("div.v-map-inner");
  const tx = Math.floor(xt), ty = Math.floor(yt);
  const fx = (xt - tx) * 256, fy = (yt - ty) * 256;
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const x = (((tx + dx) % n) + n) % n, y = ty + dy;
    if (y < 0 || y >= n) continue;
    inner.append(h("img", { src: `https://tile.openstreetmap.org/${zoom}/${x}/${y}.png`, alt: "", loading: "lazy", referrerpolicy: "no-referrer", draggable: "false", style: { left: `calc(50% + ${dx * 256 - fx}px)`, top: `calc(50% + ${dy * 256 - fy}px)` } }));
  }
  box.append(inner, h("span.v-pin", { html: icon("place") }), h("span.v-attr", "© OpenStreetMap"));
  void W;
  return box;
}

/* -------------------------------------------------------------- slideshow */

export const TRANSITIONS = TRANSITION_CHOICES;

// opts: { screensaver, shuffle, delay, transition }
export async function startSlideshow(list, index = 0, opts = {}) {
  if (modes.slideshow) modes.slideshow.stop();
  let items = list.filter((i) => i && !i.missing);
  if (!items.length) { toast("Nothing to show."); return; }
  if (opts.shuffle ?? store.get("slideShuffle", false)) { items = shuffleArray(items); index = 0; }
  let delay = (opts.delay || prefs.slideDelay) * 1000;
  let transition = opts.transition || prefs.slideTransition; // a choice: may be "random"
  let lastT = "";
  let i = clamp(index, 0, items.length - 1);
  let playing = true, timer = 0, gen = 0;
  const layerA = h("div.ss-layer"), layerB = h("div.ss-layer");
  let front = layerA;
  const caption = h("div.ss-caption");
  const playBtn = iconBtn("pause", "Pause (Space)", () => toggle());
  const audio = h("audio", { loop: true, preload: "auto" });
  const musicBtn = iconBtn("music", "Music from a file on this device", () => pickMusic());
  const controls = h("div.ss-controls",
    iconBtn("close", "Exit (Esc)", () => stop()),
    h("div.grow"),
    iconBtn("prev", "Previous", () => go2(i - 1)), playBtn, iconBtn("next", "Next", () => go2(i + 1)),
    h("div.grow"),
    musicBtn,
    iconBtn("settings", "Slideshow settings", () => settingsMenu()));
  const root = h("div.slideshow", { role: "dialog", "aria-label": "Slideshow", dataset: { nav: "capture" }, tabindex: "-1", class: opts.screensaver ? "screensaver" : "" }, layerA, layerB, caption, opts.screensaver ? null : controls, audio);
  document.body.append(root);
  root.focus();
  keepAwake(true, "slideshow");
  if (!opts.screensaver && !device.mobile) root.requestFullscreen && root.requestFullscreen().catch(() => {});
  // music: a local file, or a soundtrack generated on this device (no files, no network)
  let synth = null;
  const startSynth = async (mood) => {
    stopSynth();
    try {
      const { createSoundtrack } = await import("./soundtrack.js");
      if (modes.slideshow !== api) return;
      synth = createSoundtrack({ mood: mood || store.get("slideMood", "calm"), seed: (items[0] && items[0].taken) || Date.now(), volume: 0.55 });
      synth.start(); musicBtn.classList.add("on");
    } catch (e) { toast(e.message); }
  };
  const stopSynth = () => { if (synth) { const s = synth; synth = null; s.stop({ fade: 0.6 }).then(() => s.close && s.close()).catch(() => {}); } };
  // Local music: a playlist of files from this device (kept in this browser only).
  let tracks = [], track = -1, trackUrl = "";
  const trackKey = (k) => (k ? "music:slideshow:" + k : "music:slideshow");
  const loadTracks = async () => { const out = []; for (let k = 0; k < Math.max(1, store.get("slideTracks", 1)); k++) { const b = await files.get("blobs", trackKey(k)).catch(() => null); if (b) out.push(b); } return out; };
  const playTrack = (k) => {
    if (!tracks.length || k < 0) return;
    track = k;
    if (trackUrl) URL.revokeObjectURL(trackUrl);
    trackUrl = URL.createObjectURL(tracks[k]);
    audio.src = trackUrl; audio.loop = tracks.length === 1; audio.volume = 0.7;
    if (playing) audio.play().catch(() => {});
    musicBtn.classList.add("on");
  };
  audio.addEventListener("ended", () => playTrack(nextTrack(track, tracks.length, { shuffle: store.get("musicShuffle", false) })));
  const saveTracks = async (list) => {
    const old = store.get("slideTracks", 1);
    for (let k = 0; k < list.length; k++) await files.put("blobs", trackKey(k), list[k]).catch(() => {});
    for (let k = list.length; k < old; k++) await files.del("blobs", trackKey(k)).catch(() => {});
    store.set("slideTracks", list.length);
    tracks = list;
  };
  const chooseMusic = async () => {
    stopSynth();
    const fl = await pickFiles({ accept: "audio/*", multiple: true });
    if (!fl.length) return false;
    await saveTracks(fl.slice(0, 50));
    store.set("slideMusic", true); store.set("slideMusicMode", "file");
    playTrack(nextTrack(-1, tracks.length, { shuffle: store.get("musicShuffle", false) }));
    if (tracks.length > 1) toast(`Playlist: ${plural(tracks.length, "song")}. They stay on this device.`);
    return true;
  };
  const musicMode = opts.music || store.get("slideMusicMode", null) || (store.get("slideMusic", true) ? "file" : "off");
  if (!opts.screensaver && musicMode === "generated") startSynth(opts.mood);
  else if (!opts.screensaver && musicMode === "file") loadTracks().then((l) => { if (l.length && modes.slideshow === api) { tracks = l; playTrack(nextTrack(-1, l.length, { shuffle: store.get("musicShuffle", false) })); } }).catch(() => {});

  async function content(it) {
    if (it.kind === "video") {
      const v = h("video.ss-media", { muted: true, playsinline: true, preload: "auto" });
      const u = await fullURL(it); if (u) v.src = u;
      return v;
    }
    const r = getEdit(it.id);
    if (r) {
      try { const bmp = await loadBitmap(it, { maxSide: screenMax() }); const c = render(bmp, r, { maxSide: screenMax() }); c.className = "ss-media"; return c; } catch {}
    }
    const u = (await fullURL(it)) || (await thumbURL(it));
    const img = h("img.ss-media", { src: u || "", alt: "" });
    try { await img.decode(); } catch {}
    return img;
  }
  async function go2(n, auto = false) {
    clearTimeout(timer);
    if (n >= items.length) { if (opts.screensaver || store.get("slideLoop", true)) n = 0; else { stop(); return; } }
    if (n < 0) n = items.length - 1;
    i = n;
    const my = ++gen;
    const it = items[i];
    const el = await content(it);
    if (my !== gen || !root.isConnected) return;
    const back = front === layerA ? layerB : layerA;
    clear(back).append(el);
    const tr = pickTransition(transition, i, { prev: lastT, reduceMotion: document.documentElement.hasAttribute("data-reducemotion"), lowEnd: device.lowEnd });
    lastT = tr;
    back.className = "ss-layer t-" + tr;
    back.style.transition = "none"; void back.offsetWidth; back.style.transition = ""; // start from the transition's first frame
    if (tr === "kenburns") {
      const kx = (Math.random() - 0.5) * 6, ky = (Math.random() - 0.5) * 6, zoomIn = Math.random() > 0.4;
      el.style.setProperty("--kb-from", zoomIn ? `scale(1.02) translate(0,0)` : `scale(1.16) translate(${kx}%, ${ky}%)`);
      el.style.setProperty("--kb-to", zoomIn ? `scale(1.16) translate(${kx}%, ${ky}%)` : `scale(1.02) translate(0,0)`);
      el.style.setProperty("--kb-dur", (delay + 1500) / 1000 + "s");
    }
    requestAnimationFrame(() => { back.classList.add("show"); front.classList.remove("show"); front = back; });
    caption.textContent = store.get("slideCaptions", true) ? `${new Date(it.taken).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}${it.note ? " · " + it.note : ""}` : "";
    if (it.kind === "video") {
      el.play().catch(() => {});
      el.addEventListener("ended", () => { if (playing && my === gen) go2(i + 1, true); }, { once: true });
      // long videos: cap at 30 s in screensaver mode
      if (opts.screensaver) timer = setTimeout(() => go2(i + 1, true), 30000);
    } else if (playing) timer = setTimeout(() => go2(i + 1, true), delay);
    // preload next
    const nx = items[(i + 1) % items.length];
    if (nx && nx.kind === "image" && !getEdit(nx.id)) fullURL(nx).catch(() => {});
    void auto;
  }
  function toggle(v) {
    playing = v == null ? !playing : v;
    playBtn.innerHTML = icon(playing ? "pause" : "play");
    playBtn.title = playing ? "Pause (Space)" : "Play (Space)";
    if (playing) go2(i + 1); else clearTimeout(timer);
    if (audio.src && musicBtn.classList.contains("on")) playing ? audio.play().catch(() => {}) : audio.pause();
    if (synth) playing ? synth.resume() : synth.pause();
  }
  async function pickMusic() {
    if (synth) { stopSynth(); musicBtn.classList.remove("on"); store.set("slideMusicMode", "off"); return; }
    if (audio.src && !audio.paused) { audio.pause(); musicBtn.classList.remove("on"); store.set("slideMusic", false); store.set("slideMusicMode", "off"); return; }
    if (store.get("slideMusicMode", null) === "generated") { startSynth(); return; }
    // reuse the saved playlist; only ask for files when there is none yet
    if (!tracks.length) tracks = await loadTracks();
    if (tracks.length) { store.set("slideMusic", true); store.set("slideMusicMode", "file"); playTrack(track >= 0 ? track : 0); return; }
    await chooseMusic();
  }
  function settingsMenu() {
    menu({ currentTarget: controls.lastChild }, [
      ...[3, 5, 8, 12].map((s) => ({ label: `${s} seconds per photo${delay === s * 1000 ? " ✓" : ""}`, icon: "timer", onclick: () => { delay = s * 1000; store.set("slideDelay", s); } })),
      "-",
      { label: "Transition: " + ((TRANSITIONS.find(([v]) => v === transition) || [, "Fade"])[1]) + "…", icon: "slideshow", onclick: () => menu({ currentTarget: controls.lastChild }, TRANSITIONS.map(([v, l]) => ({ label: `${l}${transition === v ? " ✓" : ""}`, icon: "slideshow", onclick: () => { transition = v; store.set("slideTransition", v); } }))) },
      "-",
      { label: (store.get("slideShuffle", false) ? "✓ " : "") + "Shuffle", icon: "shuffle", onclick: () => store.set("slideShuffle", !store.get("slideShuffle", false)) },
      { label: (store.get("slideCaptions", true) ? "✓ " : "") + "Show dates", icon: "history", onclick: () => store.set("slideCaptions", !store.get("slideCaptions", true)) },
      "-",
      ...[["calm", "Calm"], ["happy", "Happy"], ["dreamy", "Dreamy"], ["upbeat", "Upbeat"], ["cinematic", "Cinematic"]].map(([m, l]) => ({ label: `Generated music: ${l}${synth && store.get("slideMood", "calm") === m ? " ✓" : ""}`, icon: "music", onclick: () => { audio.pause(); store.set("slideMood", m); store.set("slideMusicMode", "generated"); startSynth(m); } })),
      { label: "Choose music files (one or a playlist)…", icon: "music", onclick: () => { audio.pause(); chooseMusic(); } },
      tracks.length > 1 && musicBtn.classList.contains("on") && !synth ? { label: "Next song", icon: "next", onclick: () => playTrack(nextTrack(track, tracks.length, { shuffle: store.get("musicShuffle", false) })) } : null,
      tracks.length > 1 ? { label: (store.get("musicShuffle", false) ? "✓ " : "") + "Shuffle songs", icon: "shuffle", onclick: () => store.set("musicShuffle", !store.get("musicShuffle", false)) } : null,
    ]);
  }
  let hideT = 0;
  const wake = () => { root.classList.remove("idle"); clearTimeout(hideT); hideT = setTimeout(() => root.classList.add("idle"), 2500); };
  root.addEventListener("pointermove", wake);
  root.addEventListener("click", (e) => { if (opts.screensaver) { stop(); return; } if (e.target === root || e.target.closest(".ss-layer")) { wake(); } });
  const onKey = (e) => {
    if (opts.screensaver) { e.preventDefault(); stop(); return; }
    if (document.querySelector(".menu")) return;
    const k = e.key;
    if (k === "Escape" || k === "GoBack" || k === "BrowserBack" || e.keyCode === 10009 || e.keyCode === 461) { e.preventDefault(); e.stopPropagation(); stop(); }
    else if (k === " " || k === "Enter" || k === "MediaPlayPause") { e.preventDefault(); e.stopPropagation(); toggle(); }
    else if (k === "ArrowRight" || k === "MediaTrackNext") { e.preventDefault(); e.stopPropagation(); go2(i + 1); }
    else if (k === "ArrowLeft" || k === "MediaTrackPrevious") { e.preventDefault(); e.stopPropagation(); go2(i - 1); }
    wake();
  };
  document.addEventListener("keydown", onKey, true);
  const onFs = () => { if (!document.fullscreenElement && root.isConnected && !opts.screensaver && root.dataset.fs) stop(); if (document.fullscreenElement === root) root.dataset.fs = "1"; };
  document.addEventListener("fullscreenchange", onFs);
  const onBack = (e) => { if (modes.slideshow === api) { e.preventDefault(); stop(); } };
  addEventListener("fc:back", onBack);
  const offLock = on("vaultlock", () => { if (items.some((x) => x && x.enc)) stop(); });

  function stop() {
    if (modes.slideshow !== api) return;
    modes.slideshow = null;
    clearTimeout(timer); clearTimeout(hideT); gen++;
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("fullscreenchange", onFs);
    removeEventListener("fc:back", onBack);
    offLock();
    keepAwake(false, "slideshow");
    audio.pause();
    stopSynth();
    if (trackUrl) URL.revokeObjectURL(trackUrl);
    if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
    root.remove();
    opts.onStop && opts.onStop();
  }
  const api = { stop, toggle, next: () => go2(i + 1), prev: () => go2(i - 1) };
  modes.slideshow = api;
  wake();
  go2(i);
  return api;
}
void shutterText; void go;
