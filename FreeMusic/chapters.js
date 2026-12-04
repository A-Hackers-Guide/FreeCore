// Chapter marks for spoken word: podcast chapters (Podlove inline or a
// Podcasting 2.0 chapters JSON file) and audiobook / podcast bookmarks. They go
// to the lock screen (MediaMetadata.chapterInfo where supported), drive the
// next / previous buttons for spoken word, and are listed in a small sheet.
import { h, dialog, fmt, fetchJSON } from "../core/core.js";
import * as P from "./player.js";
import { on, isSpoken } from "./store.js";
import { bookmarks } from "./books.js";

const jsonCache = new Map();
async function chaptersFor(t) {
  let list = [];
  if (t.kind === "podcast") {
    if (Array.isArray(t.chapters) && t.chapters.length) list = t.chapters;
    else if (t.chaptersUrl) {
      try {
        if (!jsonCache.has(t.chaptersUrl)) jsonCache.set(t.chaptersUrl, fetchJSON(t.chaptersUrl, { timeout: 10000, retries: 0 }));
        const j = await jsonCache.get(t.chaptersUrl);
        list = (j.chapters || []).filter((c) => c.toc !== false && c.title).map((c) => ({ t: +c.startTime || 0, title: String(c.title).slice(0, 120) }));
      } catch { jsonCache.delete(t.chaptersUrl); /* many hosts don't allow CORS: no chapters then */ }
    }
  }
  // Your own bookmarks in this chapter / episode count as marks too.
  const marks = bookmarks.all().filter((b) => b.trackId === t.id).map((b) => ({ t: b.pos || 0, title: "Bookmark" + (b.note ? ": " + b.note : " at " + fmt.time(b.pos || 0)), mark: true }));
  return [...list, ...marks];
}
async function load() {
  const t = P.player.current;
  if (!t || !isSpoken(t)) return;
  const list = await chaptersFor(t);
  if (list.length) P.setChapters(list, t.id);
}
on("track", () => setTimeout(load, 50));
on("bookmarks", load);

export function chaptersSheet() {
  const list = P.getChapters();
  const cur = P.chapterAt();
  let close;
  dialog({
    title: "Chapters",
    body: list.length ? h("div.list", list.map((c, i) => h("button.item" + (i === cur ? ".on" : ""), { type: "button", onclick: () => { P.seek(c.t); close && close(); } },
      h("span.num.chap-time", fmt.time(c.t)), h("div.meta", h("div.title", c.title))))) : h("p.muted", "No chapter marks for this episode. Add your own with a bookmark (B)."),
    onOpen: (_, c) => { close = c; },
  });
}
