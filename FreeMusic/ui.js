// Shared FreeMusic UI pieces: artwork, track/station rows, tiles, menus,
// dialogs, drag-to-reorder, loading / empty / error states.
import { h, icon, iconBtn, menu, dialog, toast, promptDialog, confirmDialog, lazyImg, hashColor, fmt, shareOrCopy, sendToMessenger, clear, $$, isPicking, returnCard } from "../core/core.js";
import { trackCard, playlistCard } from "./msgcard.js";
import * as P from "./player.js";
import { liked, favStations, stationTrack, onWhile, on, trackSub, compactStation, plural, hrefFor } from "./store.js";
import { artURL, playlists, albumKey, removeTracks } from "./library.js";
import { archiveDetails, countryName, flag, isInsecure } from "./sources.js";
import { canDownload, isDownloaded, download, removeDownloads } from "./offline.js";
import { startRadio } from "./radiofrom.js";
import { rateItems, rating, starText } from "./ratings.js";
import { visibleRange } from "./libindex.js";
import { hasNote, editNote, resetPlayCount } from "./notes.js";
import { cleanIf } from "../core/clean.js";

export const go = (hash) => { location.hash = hash; };

/* --------------------------------------------------- FreeMessenger cards */
// msgcard.js builds the cards. Normally they open FreeMessenger with the card
// ready to check and send; in pick mode (FreeMessenger opened FreeMusic to
// choose something) the same buttons say "Send to chat" and hand it back.
export const sendLabel = (what = "") => (isPicking() ? `Send ${what}to chat` : `Send ${what}in FreeMessenger`);
export const LOCAL_NOTE = "Songs from your own files stay on this device, so they can't be sent. Free music, stations, audiobooks and podcasts can.";
export function sendCard(card, { fallbackText = "" } = {}) {
  if (!card) { toast(LOCAL_NOTE); return false; }
  if (isPicking()) { if (!returnCard(card)) toast("Couldn't hand this back to FreeMessenger."); return true; }
  sendToMessenger(fallbackText ? { card, text: fallbackText } : { card });
  return true;
}
export const sendTrack = (t) => sendCard(trackCard(t));
// A playlist travels inside the card's link; a card holds about a handful of
// songs, so a longer list asks: send the first ones as a card, or (outside
// pick mode) the full list as a link in the message text.
export async function sendPlaylist(name, tracks) {
  const r = await playlistCard(name, tracks);
  if (!r.card) { toast(r.total ? LOCAL_NOTE : "This playlist is empty."); return; }
  const own = r.skipped ? ` ${plural(r.skipped, "song")} from your own files ${r.skipped === 1 ? "stays" : "stay"} on this device.` : "";
  if (r.shared < r.total - r.skipped) {
    const picking = isPicking();
    const v = await dialog({
      title: sendLabel("“" + r.card.title + "” "),
      body: h("div.stack", h("p", `A chat card holds the first ${plural(r.shared, "item")} of this list.${own}`),
        picking ? null : h("p.muted.small", "Or send a link to the whole list as text (long links may be cut short by some chat apps).")),
      actions: [{ label: "Cancel" }, picking ? null : { label: "Whole list as a link", value: "link" }, { label: `Send first ${r.shared}`, value: "card", primary: true }].filter(Boolean),
    });
    if (v === "link") { const m = await import("./share.js"); const l = await m.shareLink(name, tracks); if (l) sendToMessenger({ text: `Playlist “${r.card.title}” (${plural(l.shared, "item")})`, url: l.url }); return; }
    if (v !== "card") return;
  } else if (own) toast(own.trim());
  sendCard(r.card);
}
// The party module is only loaded once a party starts; it announces itself with "party" events.
let partyMod = null;
on("party", () => { if (!partyMod) import("./party.js").then((m) => { partyMod = m; }); });
const initial = (s) => ((String(s).match(/[\p{L}\p{N}]/u) || ["♪"])[0]).toUpperCase();

/* ---------------------------------------------------------------- artwork */
// A square with a coloured initial, covered by the artwork once it loads.
export function artBox(t, cls = "thumb") {
  const label = t.title || t.name || "?";
  const box = h("div." + cls + ".artbox", { style: { background: hashColor(label) }, "aria-hidden": "true" }, h("span.initial", initial(label)));
  const src = t.art || t.favicon;
  if (src) box.append(lazyImg(src));
  else if (t.artId) artURL(t.artId).then((u) => { if (u) { const img = h("img", { src: u, alt: "" }); img.onerror = () => img.remove(); box.append(img); } });
  return box;
}

/* ------------------------------------------------------------- like state */
export const isLiked = (t) => (t.kind === "radio" ? favStations.has(t.uuid) : liked.has(t.id));
export function toggleLike(t) {
  if (!t) return;
  if (t.kind === "radio") {
    const on = favStations.toggle(t.station || { stationuuid: t.uuid, name: t.title, url_resolved: t.src, favicon: t.art });
    toast(on ? `Added "${t.title}" to your stations.` : `Removed "${t.title}" from your stations.`);
  } else {
    const on = liked.toggle(t);
    toast(on ? "Added to Liked songs." : "Removed from Liked songs.");
  }
}
export function likeButton(t, cls = "") {
  const label = () => (t.kind === "radio" ? (isLiked(t) ? "Remove from your stations" : "Add to your stations") : isLiked(t) ? "Remove from Liked songs" : "Add to Liked songs");
  const b = iconBtn("heartOutline", label(), (e) => { e.stopPropagation(); toggleLike(t); }, cls);
  const sync = () => {
    const on = isLiked(t);
    b.innerHTML = icon(on ? "heart" : "heartOutline");
    b.classList.toggle("liked", on);
    b.setAttribute("aria-label", label()); b.title = label();
    b.setAttribute("aria-pressed", on ? "true" : "false");
  };
  sync();
  onWhile(b, t.kind === "radio" ? "favs" : "liked", sync);
  return b;
}

/* ------------------------------------------------------- playing markers */
export function markPlaying(root = document) {
  const t = P.player.current;
  $$("[data-tid]", root).forEach((r) => r.classList.toggle("playing", !!t && r.dataset.tid === t.id));
}
on("track", () => markPlaying());
on("state", (s) => document.documentElement.classList.toggle("is-playing", !!s.playing));

/* ----------------------------------------------------------------- tracks */
export function trackMenu(e, t, ctx = {}) {
  const items = [];
  if (t.kind !== "radio") {
    items.push({ label: "Play next", icon: "queue", onclick: () => P.playNext([t]) });
    items.push({ label: "Add to queue", icon: "playlistAdd", onclick: () => P.addToQueue([t]) });
  }
  if (partyMod && partyMod.isGuest() && (t.kind === "archive" || t.kind === "book" || t.kind === "radio")) items.push({ label: "Add to the party queue", icon: "devices", onclick: () => partyMod.guestAdd([t]) });
  items.push({ label: "Add to playlist…", icon: "playlist", onclick: () => addToPlaylist([t]) });
  if (t.kind !== "podcast" && t.kind !== "book") items.push({ label: isLiked(t) ? (t.kind === "radio" ? "Remove from your stations" : "Remove from Liked songs") : (t.kind === "radio" ? "Add to your stations" : "Add to Liked songs"), icon: "heart", onclick: () => toggleLike(t) });
  if (t.kind !== "podcast" && t.kind !== "book") items.push({ label: t.kind === "radio" ? "Start station radio" : "Start radio from this song", icon: "radio", onclick: () => startRadio(t) });
  if (t.kind !== "radio" && t.kind !== "url" && t.kind !== "podcast" && t.kind !== "book") items.push({ label: rating(t.id) ? `Rating ${starText(rating(t.id))}` : "Rate…", icon: "star", onclick: () => setTimeout(() => menu(e, [{ label: "Rate this song", icon: "star" }, "-", ...rateItems(t)]), 0) });
  if (canDownload(t)) {
    items.push(isDownloaded(t.id)
      ? { label: "Remove download", icon: "delete", onclick: () => removeDownloads([t.id]).then(() => toast("Download removed.")) }
      : { label: "Download for offline", icon: "download", onclick: () => download([t]) });
  }
  items.push("-");
  if (t.kind === "archive" && t.ident) items.push({ label: "Go to album", icon: "album", onclick: () => go("#/album/" + encodeURIComponent(t.ident)) });
  if (t.kind === "book" && t.ident) items.push({ label: "Go to audiobook", icon: "bookmark", onclick: () => go("#/book/" + encodeURIComponent(t.ident)) });
  if (t.kind === "podcast" && t.podId) items.push({ label: "Go to podcast", icon: "podcast", onclick: () => go("#/podcast/" + encodeURIComponent(t.podId)) });
  if (t.kind === "local") items.push({ label: "Go to album", icon: "album", onclick: () => go("#/local-album/" + albumKey(t)) });
  if ((t.kind === "local" || t.kind === "archive") && t.artist) items.push({ label: "Go to artist", icon: "person", onclick: () => go("#/artist/" + encodeURIComponent(t.artist)) });
  if (t.kind === "radio" && t.station) items.push({ label: "Station details", icon: "info", onclick: () => stationSheet(t.station) });
  // Share links open the same station / album / book / podcast inside FreeMusic.
  const href = hrefFor(t);
  const shareText = t.kind === "radio" ? `${t.title} (live radio)` : `${t.title}${t.artist ? " · " + t.artist : ""}`;
  if (href && t.kind !== "local") items.push({ label: "Share", icon: "share", onclick: () => shareOrCopy({ title: t.title, text: shareText, url: location.origin + location.pathname + href }) });
  // FreeMessenger card (msgcard.js): stations, free music, audiobooks, podcasts. Your own files have no card.
  if (trackCard(t)) items.push({ label: sendLabel(), icon: "chat", onclick: () => sendTrack(t) });
  if (t.kind === "local" && !t.fileId) items.push({ label: "Edit tags…", icon: "edit", onclick: () => import("./libtools.js").then((m) => m.editTags([t])) });
  if (t.kind === "local" && !t.fileId) items.push({ label: "Change cover…", icon: "photo", onclick: () => import("./library.js").then((m) => m.setCover([t])) });
  if (t.kind !== "radio" && t.kind !== "url" && t.kind !== "podcast" && t.kind !== "book") items.push({ label: "Edit / sync lyrics…", icon: "lyrics", onclick: () => import("./lrcsync.js").then(async (m) => m.openLyricsEditor(t, await import("./sources.js").then((x) => x.getLyrics(t).catch(() => null)))) });
  if (t.kind === "local" || (t.kind === "archive" && t.src)) items.push({ label: "Make a ringtone…", icon: "timer", onclick: () => import("./ringtone.js").then((m) => m.ringtoneFor(t)) });
  if ((t.kind === "archive" || t.kind === "book") && t.ident) items.push({ label: "Open on archive.org", icon: "link", onclick: () => window.open(archiveDetails(t.ident), "_blank", "noopener") });
  if (t.kind !== "radio" && !t.transient) items.push({ label: hasNote(t.id) ? "Edit note…" : "Add a note…", icon: "edit", onclick: () => editNote(t) });
  if (t.kind !== "radio" && t.kind !== "url" && !t.transient) items.push({ label: "Reset play count", icon: "history", onclick: () => { resetPlayCount([t.id]); toast(`"${t.title}" is back to 0 plays (stats keep the listening time).`); } });
  if (ctx.extra && ctx.extra.length) items.push("-", ...ctx.extra);
  if (t.kind === "local" && !t.fileId && !ctx.noRemove) {
    items.push("-", { label: "Remove from library", icon: "delete", danger: true, onclick: async () => {
      if (await confirmDialog("Remove from library?", `"${t.title}" will be removed from FreeMusic. The original file on your device isn't touched.`, "Remove", true)) removeTracks([t.id]);
    } });
  }
  menu(e, items);
}

// opts: { onPlay, num, art, ctx, drag, idx }
export function trackRow(t, opts = {}) {
  const { onPlay = () => P.setQueue([t], 0), num, art = true, ctx, drag, idx } = opts;
  const sub = opts.sub != null ? opts.sub : trackSub(t);
  const row = h("div.item.track.clickable", {
    role: "button", tabindex: "0", "aria-label": cleanIf(`${t.title}${t.artist ? ", " + t.artist : ""}`),
    dataset: { tid: t.id, idx: idx != null ? String(idx) : undefined },
    onclick: (e) => { if (e.target.closest("button, a, .drag")) return; onPlay(); },
    onkeydown: (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === row) { e.preventDefault(); onPlay(); } },
    oncontextmenu: (e) => { e.preventDefault(); trackMenu(e, t, ctx); },
  },
  drag ? h("button.drag", { type: "button", "aria-label": `Reorder ${t.title}: drag, or use the up and down arrow keys`, title: "Drag to reorder", html: icon("drag") }) : null,
  num != null ? h("span.num", h("span.n", String(num)), h("span.eq-anim", { "aria-hidden": "true" }, h("i"), h("i"), h("i"))) : null,
  art ? artBox(t) : null,
  h("div.meta", h("div.title", cleanIf(t.title)), sub ? h("div.sub", cleanIf(sub)) : null),
  opts.noLike ? null : likeButton(t, "hide-sm"),
  h("span.dur", t.kind === "radio" ? "" : t.duration ? fmt.time(t.duration) : ""),
  opts.actions || iconBtn("more", "More options for " + t.title, (e) => { e.stopPropagation(); trackMenu(e, t, ctx); }));
  if (row.dataset.idx === "undefined") delete row.dataset.idx;
  const c = P.player.current;
  if (c && c.id === t.id) row.classList.add("playing");
  return row;
}

// A list of tracks where clicking one plays the whole list from there.
// Long lists (300+ rows, not reorderable) are virtualised: only the rows on
// screen exist in the page, so 20,000 songs scroll as smoothly as 20.
export const VIRTUAL_MIN = 300;
export function trackList(tracks, opts = {}) {
  const list = h("div.list.tracks");
  const render = (t, i) => {
    const row = trackRow(t, { ...opts, idx: opts.drag ? i : undefined, num: opts.numbers ? (opts.numberOf ? opts.numberOf(t, i) : i + 1) : undefined,
      onPlay: () => (opts.onPlay ? opts.onPlay(t, i) : P.setQueue(tracks, i, opts.queueOpts || {})), ctx: opts.ctxFor ? opts.ctxFor(t, i) : opts.ctx });
    if (opts.decorate) opts.decorate(row, t, i);
    return row;
  };
  if (!opts.drag && opts.virtual !== false && tracks.length >= VIRTUAL_MIN) return virtualList(list, tracks, render, { label: opts.label || plural(tracks.length, "song") });
  return chunked(list, tracks, render, opts.chunk || 150);
}

// Windowed rendering for long lists of equal-height rows. Spacers above and
// below stand in for the rows that aren't rendered; rows are reused while
// they stay in view (so a focused row keeps focus), and arrow keys move
// between rows, rendering more as needed.
export function virtualList(container, items, render, { label, overscan = 10 } = {}) {
  container.classList.add("vlist");
  if (label) container.setAttribute("aria-label", label);
  const top = h("div.vpad", { "aria-hidden": "true" }), bottom = h("div.vpad", { "aria-hidden": "true" });
  container.append(top, bottom);
  const wrap = h("div.chunked.vwrap", container);
  const nodes = new Map(); // index -> row
  let rowH = 0, scroller = null, raf = 0, attached = false, start = 0, end = 0, io = null;
  const findScroller = () => {
    for (let e = container.parentElement; e; e = e.parentElement) {
      const o = getComputedStyle(e).overflowY;
      if ((o === "auto" || o === "scroll") && e.scrollHeight > e.clientHeight) return e;
    }
    return document.getElementById("main") || document.scrollingElement;
  };
  const rowFor = (i) => {
    let n = nodes.get(i);
    if (!n) { n = render(items[i], i); n.dataset.vi = String(i); nodes.set(i, n); }
    return n;
  };
  const measure = () => {
    if (rowH) return true;
    const probe = rowFor(Math.min(1, items.length - 1)); // the 2nd row has the row divider like the rest
    if (!probe.isConnected) container.insertBefore(probe, bottom);
    const hgt = probe.getBoundingClientRect().height;
    if (!hgt) return false;
    rowH = Math.ceil(hgt);
    container.style.setProperty("--vrow", rowH + "px");
    return true;
  };
  const update = () => {
    raf = 0;
    if (!container.isConnected) { if (attached) detach(); return; }
    if (!scroller) scroller = findScroller();
    if (!measure()) return;
    const sr = scroller === document.scrollingElement ? { top: 0, height: innerHeight } : scroller.getBoundingClientRect();
    const listTop = container.getBoundingClientRect().top - sr.top; // where the list starts, relative to the viewport of the scroller
    const r = visibleRange(-listTop, sr.height || innerHeight, rowH, items.length, overscan);
    if (r.start === start && r.end === end && container.childElementCount === end - start + 2) return;
    start = r.start; end = r.end;
    const keep = document.activeElement && container.contains(document.activeElement) ? document.activeElement.closest("[data-vi]") : null;
    for (const [i, n] of nodes) if ((i < start || i >= end) && n !== keep) { n.remove(); nodes.delete(i); }
    let before = top.nextSibling;
    for (let i = start; i < end; i++) {
      const n = rowFor(i);
      if (n !== before) container.insertBefore(n, before);
      else before = before.nextSibling;
      before = n.nextSibling;
    }
    // A focused row scrolled far away stays in the page (focus isn't lost) but out of the flow.
    if (keep && (+keep.dataset.vi < start || +keep.dataset.vi >= end)) keep.classList.add("v-away"); else if (keep) keep.classList.remove("v-away");
    top.style.height = start * rowH + "px";
    bottom.style.height = Math.max(0, items.length - end) * rowH + "px";
  };
  const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };
  const onResize = () => { rowH = 0; container.style.removeProperty("--vrow"); schedule(); };
  const attach = () => {
    if (attached) return;
    attached = true;
    scroller = findScroller();
    (scroller === document.scrollingElement ? window : scroller).addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", onResize);
  };
  const detach = () => {
    attached = false;
    if (scroller) (scroller === document.scrollingElement ? window : scroller).removeEventListener("scroll", schedule);
    removeEventListener("resize", onResize);
    if (io) io.disconnect();
  };
  // Arrow keys move between rows (TV remotes and keyboards), Home/End jump.
  container.addEventListener("keydown", (e) => {
    const row = e.target.closest && e.target.closest("[data-vi]");
    if (!row || row !== e.target || e.altKey || e.ctrlKey || e.metaKey) return;
    let i = +row.dataset.vi;
    if (e.key === "ArrowDown") i++; else if (e.key === "ArrowUp") i--;
    else if (e.key === "Home") i = 0; else if (e.key === "End") i = items.length - 1;
    else if (e.key === "PageDown") i += 10; else if (e.key === "PageUp") i -= 10;
    else return;
    i = Math.max(0, Math.min(items.length - 1, i));
    e.preventDefault(); e.stopPropagation();
    focusIndex(i);
  });
  function focusIndex(i) {
    if (!scroller) scroller = findScroller();
    if (rowH && scroller) {
      const sr = scroller === document.scrollingElement ? { top: 0, height: innerHeight } : scroller.getBoundingClientRect();
      const y = container.getBoundingClientRect().top - sr.top + i * rowH; // row top inside the scroller's viewport
      if (y < 0) scroller.scrollTop += y - rowH;
      else if (y + rowH > sr.height) scroller.scrollTop += y + rowH * 2 - sr.height;
    }
    update();
    const n = nodes.get(i) || rowFor(i);
    if (!n.isConnected) update();
    n.focus({ preventScroll: true });
  }
  // First rows right away (no blank flash), the rest once we're in the page.
  for (let i = 0; i < Math.min(items.length, 30); i++) container.insertBefore(rowFor(i), bottom);
  end = Math.min(items.length, 30);
  bottom.style.height = Math.max(0, items.length - end) * 60 + "px";
  io = "IntersectionObserver" in window ? new IntersectionObserver(() => { if (container.isConnected) { attach(); schedule(); } }, {}) : null;
  if (io) io.observe(container); else requestAnimationFrame(() => { attach(); schedule(); });
  requestAnimationFrame(() => requestAnimationFrame(() => { if (container.isConnected) { attach(); schedule(); } }));
  wrap.vscrollTo = focusIndex;
  return wrap;
}

// Renders long lists in chunks as you scroll.
export function chunked(container, items, render, size = 150) {
  let i = 0;
  const wrap = h("div.chunked", container);
  const sentinel = h("div.sentinel", { "aria-hidden": "true" });
  const more = () => {
    const end = Math.min(items.length, i + size);
    const frag = document.createDocumentFragment();
    for (; i < end; i++) frag.append(render(items[i], i));
    container.append(frag);
    if (i >= items.length) { sentinel.remove(); io && io.disconnect(); }
  };
  const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) more(); }, { rootMargin: "800px" }) : null;
  more();
  if (i < items.length) {
    wrap.append(sentinel);
    if (io) io.observe(sentinel); else while (i < items.length) more();
  }
  return wrap;
}

/* ------------------------------------------------------------- playlists */
export async function addToPlaylist(tracks) {
  if (!tracks.length) return;
  const list = await playlists.all();
  let close;
  const what = tracks.length === 1 ? `"${tracks[0].title}"` : plural(tracks.length, "song");
  const body = h("div.list.pick",
    h("button.item", { type: "button", onclick: async () => {
      close();
      const name = await promptDialog("New playlist", { label: "Name", placeholder: "My playlist", okLabel: "Create" });
      if (name == null) return;
      const p = await playlists.create(name || "New playlist", tracks);
      toast(`Created "${p.name}" with ${what}.`, { action: "Open", onAction: () => go("#/playlist/" + p.id) });
    } }, h("span.thumb", { html: icon("add") }), h("div.meta", h("div.title", "New playlist"))),
    list.map((p) => h("button.item", { type: "button", onclick: async () => {
      close();
      const n = await playlists.add(p.id, tracks);
      toast(n ? `Added ${n === tracks.length ? what : plural(n, "song")} to "${p.name}".` : `Already in "${p.name}".`);
    } }, playlistArt(p), h("div.meta", h("div.title", p.name), h("div.sub", plural(p.tracks.length, "song"))))));
  dialog({ title: "Add to playlist", body, onOpen: (_, c) => { close = c; } });
}
export function playlistArt(p, cls = "thumb") {
  if (p.coverId) return artBox({ title: p.name, artId: p.coverId }, cls);
  const withArt = p.tracks.filter((t) => t.art || t.artId);
  const uniq = [];
  for (const t of withArt) { const k = t.art || t.artId; if (!uniq.some((u) => (u.art || u.artId) === k)) uniq.push(t); if (uniq.length === 4) break; }
  if (uniq.length >= 4) return h("div." + cls + ".mosaic", { "aria-hidden": "true" }, uniq.map((t) => artBox(t, "cell")));
  if (uniq.length) return artBox({ ...uniq[0], title: p.name }, cls);
  return h("div." + cls + ".artbox.pl-icon", { "aria-hidden": "true", html: icon("playlist") });
}

/* ------------------------------------------------------------------ tiles */
// { href, title, sub, art, artId, onPlay, round, label }
export function tile(o) {
  const artEl = artBox({ title: o.title, art: o.art, artId: o.artId }, "art" + (o.round ? ".round" : ""));
  artEl.removeAttribute("aria-hidden");
  artEl.prepend(h("a.cover", { href: o.href, tabindex: "-1", "aria-hidden": "true" }));
  if (o.onPlay) artEl.append(h("button.icon-btn.fill.over", { type: "button", "aria-label": "Play " + o.title, title: "Play", html: icon("play"),
    onclick: (e) => { e.preventDefault(); e.stopPropagation(); o.onPlay(); } }));
  return h("div.tile" + (o.cls ? "." + o.cls : ""), artEl, h("a.title", { href: o.href }, cleanIf(o.title)), o.sub ? h("div.sub", cleanIf(o.sub)) : null);
}

/* --------------------------------------------------------------- stations */
const stationSub = (s) => [flag(s.countrycode) + " " + (s.countrycode ? countryName(s.countrycode, s.country) : s.country || ""), s.codec && s.codec !== "UNKNOWN" ? s.codec + (s.bitrate ? " " + s.bitrate + " kbps" : "") : "",
  s.tags.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 3).join(", ")].map((x) => x.trim()).filter(Boolean).join(" · ");

export function stationRow(s, { onPlay } = {}) {
  s = compactStation(s);
  const t = stationTrack(s);
  const row = h("div.item.track.station.clickable", {
    role: "button", tabindex: "0", "aria-label": "Play " + s.name, dataset: { tid: t.id },
    onclick: (e) => { if (e.target.closest("button, a")) return; (onPlay || (() => P.setQueue([t], 0)))(); },
    onkeydown: (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === row) { e.preventDefault(); (onPlay || (() => P.setQueue([t], 0)))(); } },
    oncontextmenu: (e) => { e.preventDefault(); trackMenu(e, t); },
  },
  artBox({ title: s.name, art: s.favicon }, "thumb.station-art"),
  h("div.meta", h("div.title", s.name, isInsecure(s) ? h("span.badge.warn", { title: "This station only streams over insecure HTTP and may be blocked." }, "HTTP") : null, s.hls ? h("span.badge", "HLS") : null),
    h("div.sub", stationSub(s))),
  likeButton(t, "hide-sm"),
  iconBtn("info", "Details for " + s.name, (e) => { e.stopPropagation(); stationSheet(s); }));
  const c = P.player.current;
  if (c && c.id === t.id) row.classList.add("playing");
  return row;
}
// Rows where playing one queues the whole list (so next/previous change station).
export function stationList(stations, opts = {}) {
  const list = h("div.list.tracks");
  const tracks = stations.map(stationTrack);
  return chunked(list, stations, (s, i) => stationRow(s, { onPlay: () => P.setQueue(tracks, i, { keepOrder: true }) }), opts.chunk || 100);
}
export function stationTile(s, list) {
  s = compactStation(s);
  const tracks = (list || [s]).map(stationTrack);
  const i = Math.max(0, (list || [s]).findIndex((x) => x.stationuuid === s.stationuuid));
  return tile({ href: "#/radio/station/" + encodeURIComponent(s.stationuuid), title: s.name, sub: [flag(s.countrycode), s.tags.split(",")[0]].filter(Boolean).join(" "),
    art: s.favicon, cls: "station-tile", onPlay: () => P.setQueue(tracks, i, { keepOrder: true }) });
}

export function stationSheet(s) {
  s = compactStation(s);
  const t = stationTrack(s);
  let close;
  const tags = s.tags.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 16);
  const row = (k, v) => v ? h("div.kv", h("span.muted", k), h("span", v)) : null;
  const link = (href, text) => h("a", { href, onclick: () => close && close() }, text);
  const body = h("div.station-sheet",
    h("div.row", artBox({ title: s.name, art: s.favicon }, "thumb.xl"),
      h("div.grow", h("p.muted.small", "Live radio"), s.homepage ? h("a.small.ellipsis", { href: s.homepage, target: "_blank", rel: "noopener noreferrer" }, s.homepage.replace(/^https?:\/\//, "").replace(/\/$/, "")) : null)),
    h("div.kvs",
      row("Country", s.countrycode ? link("#/radio/country/" + s.countrycode, flag(s.countrycode) + " " + countryName(s.countrycode, s.country)) : s.country),
      row("Language", s.language ? link("#/radio/language/" + encodeURIComponent(s.language.split(",")[0].trim()), s.language) : ""),
      row("Format", [s.codec, s.bitrate ? s.bitrate + " kbps" : ""].filter(Boolean).join(" · ") + (s.hls ? " · HLS" : "")),
      row("Popularity", s.votes || s.clickcount ? `${fmt.num(s.votes)} votes · ${fmt.num(s.clickcount)} plays today` : "")),
    tags.length ? h("div.chips.wrap", tags.map((tg) => h("a.chip", { href: "#/radio/tag/" + encodeURIComponent(tg), onclick: () => close && close() }, tg))) : null,
    isInsecure(s) ? h("p.note", h("span", { html: icon("warning") }), "This station only streams over plain HTTP. Secure (https) pages may block it; FreeMusic will try a secure address first.") : null,
    h("p.muted.small", "Station data from the community-run Radio Browser directory."));
  dialog({
    title: s.name, body, onOpen: (_, c) => { close = c; },
    actions: [{ label: "Close" }, { label: favStations.has(s.stationuuid) ? "Remove from your stations" : "Add to your stations", value: "fav" }, { label: "Play", primary: true, value: "play" }],
  }).then((v) => {
    if (v === "play") P.setQueue([t], 0, { keepOrder: true });
    if (v === "fav") toggleLike(t);
  });
}

/* ------------------------------------------------------------ drag & drop */
// Reorder rows (children with data-idx) by dragging their .drag handle,
// or with the arrow keys while the handle is focused.
export function sortable(container, onMove) {
  container.addEventListener("keydown", (e) => {
    const handle = e.target.closest && e.target.closest(".drag");
    if (!handle || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault(); e.stopPropagation();
    const rows = [...container.querySelectorAll("[data-idx]")];
    const from = rows.indexOf(handle.closest("[data-idx]"));
    const to = from + (e.key === "ArrowUp" ? -1 : 1);
    if (from < 0 || to < 0 || to >= rows.length) return;
    container.dataset.refocus = String(to);
    onMove(from, to);
  });
  container.addEventListener("pointerdown", (e) => {
    const handle = e.target.closest(".drag");
    if (!handle || !container.contains(handle) || e.button > 0) return;
    const row = handle.closest("[data-idx]");
    if (!row) return;
    e.preventDefault();
    const rows = [...container.querySelectorAll("[data-idx]")];
    const from = rows.indexOf(row);
    const rect = row.getBoundingClientRect();
    const mids = rows.map((r) => { const b = r.getBoundingClientRect(); return b.top + b.height / 2; });
    const scroller = document.getElementById("main");
    const scroll0 = scroller ? scroller.scrollTop : 0;
    let startY = e.clientY, to = from, lastY = e.clientY, raf = 0;
    row.classList.add("dragging");
    container.classList.add("sorting");
    try { handle.setPointerCapture(e.pointerId); } catch {}
    const layout = () => {
      const ds = scroller ? scroller.scrollTop - scroll0 : 0;
      const dy = lastY - startY + ds;
      row.style.transform = `translateY(${dy}px)`;
      const y = rect.top + rect.height / 2 + dy;
      to = from;
      for (let i = 0; i < from; i++) if (y < mids[i]) { to = i; break; }
      if (to === from) for (let i = rows.length - 1; i > from; i--) if (y > mids[i]) { to = i; break; }
      rows.forEach((r, i) => {
        if (r === row) return;
        let sh = 0;
        if (from < to && i > from && i <= to) sh = -rect.height;
        if (from > to && i >= to && i < from) sh = rect.height;
        r.style.transform = sh ? `translateY(${sh}px)` : "";
      });
    };
    const tick = () => {
      // Auto-scroll near the edges of the scrolling area.
      if (scroller) {
        const b = scroller.getBoundingClientRect();
        const edge = 60;
        if (lastY < b.top + edge) scroller.scrollTop -= Math.ceil((b.top + edge - lastY) / 6);
        else if (lastY > b.bottom - edge) scroller.scrollTop += Math.ceil((lastY - (b.bottom - edge)) / 6);
      }
      layout();
      raf = requestAnimationFrame(tick);
    };
    const move = (ev) => { lastY = ev.clientY; };
    const up = () => {
      cancelAnimationFrame(raf);
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      rows.forEach((r) => { r.style.transform = ""; });
      row.classList.remove("dragging");
      container.classList.remove("sorting");
      if (to !== from) onMove(from, to);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
    raf = requestAnimationFrame(tick);
  });
}
// After a list re-renders, put focus back on the moved row's handle.
export function refocus(container) {
  const i = container.dataset.refocus;
  if (i == null) return;
  delete container.dataset.refocus;
  const r = container.querySelectorAll("[data-idx]")[+i];
  const d = r && r.querySelector(".drag");
  if (d) d.focus();
}

/* ----------------------------------------------------------------- states */
export const skeletonRows = (n = 8) => h("div.list", { "aria-busy": "true", "aria-label": "Loading" }, Array.from({ length: n }, () =>
  h("div.item", h("div.thumb.skeleton"), h("div.meta", h("div.skeleton.line", { style: { width: "55%" } }), h("div.skeleton.line.thin", { style: { width: "32%" } })))));
export const skeletonTiles = (n = 8, shelf = false) => h(shelf ? "div.shelf" : "div.grid", { "aria-busy": "true", "aria-label": "Loading" }, Array.from({ length: n }, () =>
  h("div.tile", h("div.art.skeleton"), h("div.skeleton.line", { style: { width: "80%" } }), h("div.skeleton.line.thin", { style: { width: "50%" } }))));
export function emptyState(iconName, title, text, ...actions) {
  return h("div.empty", h("span", { html: icon(iconName), style: "display:contents" }), h("h3", title), text ? h("p", text) : null, actions.length ? h("div.row.wrap.center", actions) : null);
}
export function errorState(err, retry, what = "this") {
  const off = navigator.onLine === false;
  return h("div.empty.error-state", h("span", { html: icon(off ? "wifiOff" : "warning"), style: "display:contents" }),
    h("h3", off ? "You're offline" : `Couldn't load ${what}`),
    h("p", off ? "Connect to the internet to browse radio and free music. Your own library still plays offline." : friendly(err)),
    retry ? h("button.btn.primary", { type: "button", onclick: retry }, h("span", { html: icon("history"), style: "display:contents" }), "Try again") : null,
    off ? h("a.btn.ghost", { href: "#/library" }, "Open your library") : null);
}
export function friendly(e) {
  if (navigator.onLine === false) return "You're offline. Connect to the internet and try again; your own library still plays.";
  if (!e) return "Something went wrong.";
  if (e.name === "AbortError") return "The server took too long to answer.";
  if (e instanceof TypeError) return "The server couldn't be reached.";
  if (e.status === 404) return "It doesn't exist (any more).";
  if (e.status === 429) return "Too many requests. Wait a moment and try again.";
  return e.message || String(e);
}
// Show a skeleton, run fn, and replace with its node or an error with retry.
export async function loadInto(el, skeleton, fn, what) {
  clear(el).append(skeleton);
  try {
    const node = await fn();
    if (node) clear(el).append(node); else clear(el);
  } catch (e) {
    console.warn(e);
    clear(el).append(errorState(e, () => loadInto(el, skeleton, fn, what), what));
  }
}
export function section(title, more, ...kids) {
  return h("section.block", h("div.section", h("h2", title), more ? (typeof more === "string" ? h("a.small", { href: more }, "See all") : more) : null), ...kids);
}
export function pageHead(title, ...actions) { return h("div.page-head", h("h1", title), ...actions); }
export function btn(iconName, label, onclick, cls = "") {
  return h("button.btn" + (cls ? "." + cls.split(" ").join(".") : ""), { type: "button", onclick }, iconName ? h("span", { html: icon(iconName), style: "display:contents" }) : null, label);
}
export const totalTime = (tracks) => { const s = tracks.reduce((a, t) => a + (t.duration || 0), 0); return s ? fmt.duration(s) : ""; };
