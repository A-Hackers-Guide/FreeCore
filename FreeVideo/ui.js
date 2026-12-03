// Shared UI pieces for FreeVideo pages: tiles, shelves, skeletons, states.
import { h, icon, lazyImg, hashColor, fmt } from "../core/core.js";

// A few extra Material icons (Apache 2.0) kept local so core/icons.js stays untouched.
const EXTRA = {
  camera: "M12 8.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zM9 2 7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z",
  theater: "M19 7H5c-1.1 0-2 .9-2 2v6c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V9c0-1.1-.9-2-2-2zm0 8H5V9h14v6z",
  hd: "M19 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-8 12H9.5v-2h-2v2H6V9h1.5v2.5h2V9H11v6zm2-6h4c.55 0 1 .45 1 1v4c0 .55-.45 1-1 1h-4V9zm1.5 4.5h2v-3h-2v3z",
  audiotrack: "M12 3v9.28c-.47-.17-.97-.28-1.5-.28C8.01 12 6 14.01 6 16.5S8.01 21 10.5 21c2.31 0 4.2-1.75 4.45-4H15V6h4V3h-7z",
  chevron: "M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z",
  doneAll: "M18 7l-1.41-1.41-6.34 6.34 1.41 1.41L18 7zm4.24-1.41L11.66 16.17 7.48 12l-1.41 1.41L11.66 19l12-12-1.42-1.41zM.41 13.41 6 19l1.41-1.41L1.83 12 .41 13.41z",
  refresh: "M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z",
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
};

export function itemHref(c) {
  if (c.source === "jellyfin") return `#/server/item/${encodeURIComponent(c.id)}`;
  return `#/item/${c.source}/${encodeURIComponent(c.id)}`;
}

// Video tile. opts: { href, progress (0-1), dur (sec), badge, fit: "contain"|"cover" }
export function tile(c, opts = {}) {
  const ratio = opts.ratio || c.ratio || "16/9";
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
  return h("a.tile", { href: opts.href || itemHref(c), title: c.title },
    art, h("div.title", c.title), (opts.sub ?? c.sub) ? h("div.sub", opts.sub ?? c.sub) : null);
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
  if (e.code === "timeout") return "The request timed out. The service may be busy; try again.";
  if (e.code === "network") return e.message.startsWith("Network error") ? "Couldn't reach the service. Check your connection and try again." : e.message;
  return e.message || String(e);
}
export function errorBox(e, retry) {
  return h("div.empty.error-box", vi("warning"), h("h3", "Couldn't load this"), h("p", errorText(e)),
    retry ? h("button.btn.primary", { type: "button", onclick: retry }, vi("refresh"), "Try again") : null);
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
      row.replaceChildren(h("div.shelf-err", h("span.muted", errorText(e)), h("button.btn.sm.ghost", { type: "button", onclick: run }, "Retry")));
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
