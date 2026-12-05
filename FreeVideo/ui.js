// Shared UI pieces for FreeVideo pages: tiles, shelves, skeletons, states.
import { h, icon, lazyImg, hashColor, fmt, menu } from "../core/core.js";
import { routeHref, safeRatio, objectURL } from "./safe.js";
import { cleanIf } from "../core/clean.js";

// Right-click / long-press menu for every tile (set by app.js: queue actions).
// tileHooks.menu(card, opts) -> core menu() items or null.
export const tileHooks = { menu: null };

// A few extra Material icons (Apache 2.0) kept local so core/icons.js stays untouched.
const EXTRA = {
  camera: "M12 8.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zM9 2 7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z",
  theater: "M19 7H5c-1.1 0-2 .9-2 2v6c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V9c0-1.1-.9-2-2-2zm0 8H5V9h14v6z",
  hd: "M19 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-8 12H9.5v-2h-2v2H6V9h1.5v2.5h2V9H11v6zm2-6h4c.55 0 1 .45 1 1v4c0 .55-.45 1-1 1h-4V9zm1.5 4.5h2v-3h-2v3z",
  audiotrack: "M12 3v9.28c-.47-.17-.97-.28-1.5-.28C8.01 12 6 14.01 6 16.5S8.01 21 10.5 21c2.31 0 4.2-1.75 4.45-4H15V6h4V3h-7z",
  chevron: "M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z",
  doneAll: "M18 7l-1.41-1.41-6.34 6.34 1.41 1.41L18 7zm4.24-1.41L11.66 16.17 7.48 12l-1.41 1.41L11.66 19l12-12-1.42-1.41zM.41 13.41 6 19l1.41-1.41L1.83 12 .41 13.41z",
  refresh: "M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z",
  flip: "M15 21h2v-2h-2v2zm4-12h2V7h-2v2zM3 5v14c0 1.1.9 2 2 2h4v-2H5V5h4V3H5c-1.1 0-2 .9-2 2zm16-2v2h2c0-1.1-.9-2-2-2zm-8 20h2V1h-2v22zm8-6h2v-2h-2v2zM15 5h2V3h-2v2zm4 8h2v-2h-2v2zm0 8c1.1 0 2-.9 2-2h-2v2z",
  qr: "M3 11h8V3H3v8zm2-6h4v4H5V5zM3 21h8v-8H3v8zm2-6h4v4H5v-4zM13 3v8h8V3h-8zm6 6h-4V5h4v4zM19 19h2v2h-2zM13 13h2v2h-2zM15 15h2v2h-2zM13 17h2v2h-2zM15 19h2v2h-2zM17 17h2v2h-2zM17 13h2v2h-2zM19 15h2v2h-2z",
  thumbUp: "M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z",
  thumbDown: "M15 3H6c-.83 0-1.54.5-1.84 1.22l-3.02 7.05c-.09.23-.14.47-.14.73v2c0 1.1.9 2 2 2h6.31l-.95 4.57-.03.32c0 .41.17.79.44 1.06L9.83 23l6.59-6.59c.36-.36.58-.86.58-1.41V5c0-1.1-.9-2-2-2zm4 0v12h4V3h-4z",
  stats: "M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z",
  offline: "M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 0 0 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM10 17l-3.5-3.5 1.41-1.41L10 14.17 15.18 9l1.41 1.41L10 17z",
  globe2: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z",
  kids: "M14.5 11.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm-5 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM12 17.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5zM11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z",
  arrowUp: "M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z",
  arrowDown: "M20 12l-1.41-1.41L13 16.17V4h-2v12.17l-5.58-5.59L4 12l8 8 8-8z",
  lock: "M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z",
};
export const vicon = (name) => EXTRA[name] ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${EXTRA[name]}"/></svg>` : icon(name);
export const vi = (name) => h("span", { html: vicon(name), style: "display:contents" });
export const vbtn = (name, label, onclick, cls = "") =>
  h("button.icon-btn" + (cls ? "." + cls.split(" ").join(".") : ""), { type: "button", title: label, "aria-label": label, onclick, html: vicon(name) });

export const SOURCES = {
  archive: { label: "Internet Archive", short: "Archive", icon: "movie" },
  nasa: { label: "NASA", short: "NASA", icon: "rocket" },
  local: { label: "My videos", short: "My videos", icon: "folder" },
  jellyfin: { label: "My server", short: "Server", icon: "server" },
  commons: { label: "Wikimedia Commons", short: "Commons", icon: "globe" },
  peertube: { label: "PeerTube", short: "PeerTube", icon: "globe2" },
  loc: { label: "Library of Congress", short: "LOC", icon: "library" },
  stream: { label: "Network stream", short: "Stream", icon: "tv" },
};

export function itemHref(c) {
  if (c.source === "jellyfin") return `#/server/item/${encodeURIComponent(c.id)}`;
  if (c.source === "stream") return `#/watch/stream/${encodeURIComponent(c.id)}`;
  return `#/item/${c.source}/${encodeURIComponent(c.id)}`;
}

// Video tile. opts: { href, progress (0-1), dur (sec), badge, fit: "contain"|"cover" }
export function tile(c, opts = {}) {
  const ratio = safeRatio(opts.ratio || c.ratio); // saved lists may come back from a backup: keep it out of the style
  const contain = (opts.fit || (c.source === "archive" ? "contain" : "cover")) === "contain";
  const art = h("div.art" + (contain ? ".fit" : ""), { style: `--ratio:${ratio};` + (c.poster ? "" : `background:${hashColor(c.title || c.id)}`) });
  if (c.poster) {
    if (contain) { const bg = lazyImg(c.poster, ""); bg.className = "blur"; art.append(bg); }
    const img = lazyImg(c.poster, "");
    img.addEventListener("error", () => { art.style.background = hashColor(c.title || c.id); art.insertAdjacentHTML("beforeend", vicon(SOURCES[c.source]?.icon || "movie")); }, { once: true });
    art.append(img);
  } else art.insertAdjacentHTML("beforeend", vicon(c.type === "Series" ? "tv" : SOURCES[c.source]?.icon || "movie"));
  const dur = opts.dur ?? c.runtime;
  if (dur) art.append(h("span.dur", fmt.time(dur)));
  if (opts.badge) art.append(h("span.vbadge", opts.badge));
  const p = opts.progress ?? c.progress;
  if (p > 0.005) art.append(h("span.prog", { style: { width: Math.min(100, p * 100) + "%" } }));
  if (c.played && !(p > 0.005)) art.append(h("span.seen", { title: "Watched", html: vicon("check") }));
  // Saved hrefs (history, downloads, lists) may come from an imported backup: app routes only.
  const el = h("a.tile", { href: routeHref(opts.href || itemHref(c)), title: cleanIf(c.title) },
    art, h("div.title", cleanIf(c.title)), (opts.sub ?? c.sub) ? h("div.sub", cleanIf(opts.sub ?? c.sub)) : null);
  if (tileHooks.menu && !opts.noMenu) el.addEventListener("contextmenu", (e) => { const items = tileHooks.menu(c, opts); if (items && items.length) { e.preventDefault(); menu(e, items); } });
  return el;
}

export function skeletonTiles(n = 8, ratio = "16/9") {
  return Array.from({ length: n }, () => h("div.tile", { "aria-hidden": "true" },
    h("div.art.skeleton", { style: `--ratio:${ratio}` }), h("div.skeleton.sk-line"), h("div.skeleton.sk-line.short")));
}

export function emptyBox(iconName, title, text, ...actions) {
  return h("div.empty", vi(iconName), h("h3", title), text ? h("p", text) : null, actions.length ? h("div.row.wrap.center", actions) : null);
}

export function errorText(e) {
  if (!e) return "Something went wrong.";
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "You're offline. Connect to the internet and try again.";
  if (e.code === "offline") return "You're offline. Connect to the internet and try again.";
  if (e.code === "busy" || e.status === 429) return "This service is getting too many requests right now. FreeVideo waits a little between tries; try again in a minute.";
  if (e.code === "server" || e.status >= 500) return "The service is having trouble right now (it isn't your connection). Try again in a few minutes.";
  if (e.code === "timeout") return "The request timed out. The service may be busy; try again.";
  if (e.code === "network") return e.message.startsWith("Network error") ? "Couldn't reach the service. Check your connection and try again." : e.message;
  return e.message || String(e);
}
export function errorBox(e, retry) {
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const box = h("div.empty.error-box", { role: "alert" }, vi(offline ? "wifiOff" : "warning"), h("h3", offline ? "You're offline" : "Couldn't load this"), h("p", errorText(e)),
    h("div.row.wrap.center",
      retry ? h("button.btn.primary", { type: "button", onclick: retry }, vi("refresh"), "Try again") : null,
      offline ? h("a.btn.ghost", { href: "#/downloads" }, vi("download"), "Downloads") : null,
      offline ? h("a.btn.ghost", { href: "#/library" }, vi("folder"), "My videos") : null));
  // Back online: retry by itself (once, and only while still on screen).
  if (offline && retry) addEventListener("online", () => { if (box.isConnected) retry(); }, { once: true });
  return box;
}

// An object URL that's freed when `el` leaves the page (checked lazily on the
// next call, and when the returned revoke() is called).
const owned = new Set();
export function ownURL(blob, el) {
  for (const o of [...owned]) if (!o.el.isConnected && o.seen) { URL.revokeObjectURL(o.url); owned.delete(o); } else if (o.el.isConnected) o.seen = true;
  const o = { url: objectURL(blob), el, seen: false };
  owned.add(o);
  return { url: o.url, revoke: () => { if (owned.delete(o)) URL.revokeObjectURL(o.url); } };
}

// A shelf (horizontal row) section that loads itself.
// load: () => Promise<{ items: cards[] }> ; tileOpts(card) for per-tile options
export function shelf({ title, href, load, ratio = "16/9", tileW, tileOpts, empty, more }) {
  const row = h("div.shelf", { style: tileW ? `--tile:${tileW}` : null });
  const sec = h("section.shelf-sec", h("div.section", h("h2", title), href ? h("a.small", { href }, more || "See all") : null), row);
  const run = async () => {
    row.replaceChildren(...skeletonTiles(6, ratio));
    try {
      const res = await load();
      const items = (res && res.items) || res || [];
      if (!items.length) { if (empty) row.replaceWith(empty()); else sec.remove(); return; }
      row.replaceChildren(...items.map((c) => tile(c, tileOpts ? tileOpts(c) : {})));
    } catch (e) {
      if (e && e.name === "AbortError") return;
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      // Offline: one quiet line per shelf (the page shows a single offline
      // notice) and the shelf fills itself in when the connection returns.
      row.replaceChildren(h("div.shelf-err", h("span.muted", offline ? "Waiting for a connection…" : errorText(e)), h("button.btn.sm.ghost", { type: "button", onclick: run }, "Retry")));
      if (offline) addEventListener("online", () => { if (sec.isConnected) run(); }, { once: true });
    }
  };
  run();
  return sec;
}

export function pageHead(title, ...right) {
  return h("div.page-head", h("h1", title), ...right);
}

// "\n"-separated plain text -> paragraphs (always as text, never HTML).
export function paragraphs(text, cls = "desc") {
  const parts = String(text || "").split(/\n{2,}|\n/).map((s) => s.trim()).filter(Boolean);
  return h("div." + cls, parts.map((p) => h("p", p)));
}

// Infinite list helper: calls loadMore when the sentinel scrolls into view.
export function autoLoader(loadMore) {
  const btn = h("button.btn.ghost", { type: "button", onclick: () => loadMore() }, "Load more");
  const el = h("div.loader-row", btn);
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting) && !btn.disabled) loadMore(); }, { rootMargin: "600px" });
    io.observe(el);
    el._io = io;
  }
  return {
    el,
    busy(on) { btn.disabled = on; btn.textContent = on ? "Loading…" : "Load more"; },
    done() { el._io && el._io.disconnect(); el.remove(); },
  };
}
