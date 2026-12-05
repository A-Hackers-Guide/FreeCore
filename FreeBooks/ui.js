// FreeBooks shared UI pieces: covers, tiles, rows, empty states.
import { h, icon, hashColor, escapeHtml } from "../core/core.js";
import { coverUrl } from "./store.js";
import { netMessage } from "./logic.js";
import { webUrl } from "./safe.js";
import { cleanIf } from "../core/clean.js";
import { routes } from "../core/intents.js";

export const go = (hash) => { location.hash = hash; };
export const bookHref = (key) => "#/book/" + encodeURIComponent(key);
export const readHref = (id) => "#/read/" + encodeURIComponent(id);
export const authorHref = (name) => "#/author/" + encodeURIComponent(name);
// FreeMusic's Study Mix with this book open, ready to play (core/intents.js routes.studyMix). null when the id can't be linked.
export function studyMixHref(id, ch) { const r = routes.studyMix(String(id || ""), ch); return r ? "../FreeMusic/" + r : null; }
/** "Listen in Study Mix" link-button for a book id, or null. `cls` are the button classes. */
export function studyMixLink(id, cls = "btn ghost", { ch, label = "Listen in Study Mix" } = {}) {
  const href = studyMixHref(id, ch);
  return href ? h("a", { class: cls + " studymix-link", href, dataset: { studymix: "1" } }, h("span", { html: icon("volume"), style: "display:contents" }), label) : null;
}

// Opens a web page in a new tab: http(s) only (a stored or downloaded address
// could say javascript: or data:), without telling the page where it came from.
export function openWeb(url) {
  const u = webUrl(url);
  if (u) window.open(u, "_blank", "noopener,noreferrer");
  return !!u;
}
export { webUrl };

export const STATUS = { want: "Want to read", reading: "Reading", finished: "Finished", dnf: "Did not finish" };

// A book cover: a typeset placeholder (always there, works offline) with the
// real cover image on top once it loads.
export function cover(book, { size = "", src } = {}) {
  const title = cleanIf(book.title || "Untitled");
  const author = cleanIf(book.author || (book.authors || []).map((a) => a.name).join(", ") || "").slice(0, 60);
  const bg = hashColor(title + author);
  const el = h("div.cover" + (size ? "." + size : ""), { style: { "--c": bg } },
    h("div.ph", h("span.ph-title", title.length > 70 ? title.slice(0, 68) + "…" : title), author ? h("span.ph-author", author) : null));
  const set = (url) => {
    // Standard Ebooks blocks cross-site image hotlinking: show the typeset cover instead.
    // Only pictures from the web, this device (blob:) or inline images: never a script or document URL.
    if (typeof url !== "string" || !/^(https?:\/\/|blob:|data:image\/)/i.test(url) || /^https:\/\/standardebooks\.org\//.test(url)) return;
    const img = h("img", { alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer", draggable: false });
    img.addEventListener("load", () => { if (img.naturalWidth > 20) el.classList.add("has-img"); else img.remove(); }, { once: true });
    img.addEventListener("error", () => {
      img.remove();
      if (book.coverAlt && url !== book.coverAlt) set(book.coverAlt);
    }, { once: true });
    img.src = url;
    el.append(img);
  };
  if (src) set(src);
  else if (book.hasCover) coverUrl(book).then(set);
  else set(book.cover);
  return el;
}

export function tile(item, { href, sub, progress, badge, onmenu } = {}) {
  const author = item.author || (item.authors || []).map((a) => a.name).join(", ");
  const t = h("a.tile.book-tile", { href: href || bookHref(item.key || item.id), title: cleanIf(item.title + (author ? " — " + author : "")) },
    h("div.art", cover(item),
      progress != null ? h("div.prog", { style: { width: Math.round(progress * 100) + "%" } }) : null,
      badge ? h("span.tbadge", badge) : null),
    h("div.title", cleanIf(item.title)),
    h("div.sub", cleanIf(sub != null ? sub : author || "Unknown author")));
  if (onmenu) t.addEventListener("contextmenu", (e) => { e.preventDefault(); onmenu(e); });
  return t;
}

export function shelfRow(title, items, opts = {}) {
  return h("section.shelf-block",
    h("div.section", h("h2", title), opts.more ? h("a.small", { href: opts.more }, "See all") : null),
    opts.sub ? h("p.small.muted.shelf-sub", opts.sub) : null,
    h("div.shelf.books", items.length ? items : skeletons(6)));
}

export function skeletons(n = 8) {
  return Array.from({ length: n }, () => h("div.tile", h("div.art.skeleton", { style: { aspectRatio: "2/3" } }), h("div.skeleton.line"), h("div.skeleton.line.thin")));
}

export function emptyState(ic, title, text, ...actions) {
  return h("div.empty", h("span", { html: icon(ic), style: "display:contents" }), h("h3", title), text ? h("p", text) : null, actions.length ? h("div.row.wrap.center", actions) : null);
}

export function backLink(label = "Back") {
  return h("a.back-link", { href: "#/", onclick: (e) => { if (history.length > 1) { e.preventDefault(); history.back(); } } }, h("span", { html: icon("back"), style: "display:contents" }), label);
}

export const btn = (cls, ic, label, onclick, attrs = {}) => h("button.btn" + (cls ? "." + cls : ""), { type: "button", onclick, ...attrs }, ic ? h("span", { html: icon(ic), style: "display:contents" }) : null, label);

// Network failures say what happened and what still works; offline, the box
// links to the library and retries by itself when the connection is back.
export function errorBox(e, retry) {
  const offline = navigator.onLine === false;
  const box = h("div.note.err", { role: "alert" }, h("span", { html: icon(offline ? "wifiOff" : "warning"), style: "display:contents" }),
    h("div.grow", h("strong", offline ? "You're offline" : "Couldn't load this"), h("div.small", netMessage(e, !offline))),
    offline ? h("a.btn.sm", { href: "#/library" }, "Your library") : null,
    retry ? h("button.btn.sm", { type: "button", onclick: retry }, "Try again") : null);
  if (offline && retry) addEventListener("online", () => { if (box.isConnected) retry(); }, { once: true });
  return box;
}

export const plural = (n, one, many = one + "s") => `${n.toLocaleString()} ${n === 1 ? one : many}`;
export const safe = escapeHtml;
