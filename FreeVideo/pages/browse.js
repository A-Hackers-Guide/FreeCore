import { h } from "../../core/core.js";
import { archiveSearch, nasaSearch } from "../ctx.js";
import { COLLECTIONS, SORTS, collectionTitle } from "../sources/archive.js";
import { TOPICS, topicById } from "../sources/nasa.js";
import { tile, skeletonTiles, errorBox, emptyBox, autoLoader, pageHead, vi } from "../ui.js";

export function browsePage() {
  const card = (href, title, desc, color, iconName) => h("a.cat", { href, style: `--c:${color}` }, h("span.cat-ic", vi(iconName)), h("strong", title), desc ? h("span", desc) : null);
  return h("div.page",
    pageHead("Browse"),
    h("div.section", h("h2", "Films & TV"), h("span.muted.small", "Internet Archive")),
    h("div.cats", COLLECTIONS.map((c) => card(`#/browse/${c.id}`, c.title, c.desc, c.color, c.id === "classic_tv" ? "tv" : "movie"))),
    h("div.section", h("h2", "Space"), h("span.muted.small", "NASA Image and Video Library")),
    h("div.cats", TOPICS.map((t) => card(`#/browse/nasa/${t.id}`, t.title, "", t.color, "rocket"))),
    h("p.muted.small.credits", "Everything here is free to watch. Internet Archive items are public domain or openly licensed; check each item's licence before reusing it. NASA media is generally not subject to copyright in the United States."));
}

// A paged grid. fetchPage(page) -> { items, total, hasNext? }
export function pagedGrid(fetchPage, { ratio = "16/9", empty } = {}) {
  const grid = h("div.grid.vgrid");
  const wrap = h("div", grid);
  let page = 0, loaded = 0, busy = false, done = false;
  const loader = autoLoader(() => more());
  async function more() {
    if (busy || done) return;
    busy = true; loader.busy(true);
    const sk = page === 0 ? skeletonTiles(12, ratio) : [];
    grid.append(...sk);
    try {
      const res = await fetchPage(page + 1);
      sk.forEach((s) => s.remove());
      page++;
      loaded += res.items.length;
      grid.append(...res.items.map((c) => tile(c)));
      done = !res.items.length || (res.hasNext === false) || (res.total && loaded >= res.total);
      if (page === 1 && !res.items.length) wrap.replaceChildren(empty ? empty() : emptyBox("search", "Nothing here", "No videos found."));
      if (done) loader.done(); else if (!loader.el.isConnected) wrap.append(loader.el);
    } catch (e) {
      sk.forEach((s) => s.remove());
      if (page === 0) wrap.replaceChildren(errorBox(e, () => { wrap.replaceChildren(grid, loader.el); more(); }));
      else loader.el.replaceChildren(h("span.muted", "Couldn't load more. "), h("button.btn.sm.ghost", { type: "button", onclick: () => { loader.el.replaceChildren(); more(); } }, "Retry"));
    } finally { busy = false; loader.busy(false); }
  }
  wrap.append(loader.el);
  more();
  return wrap;
}

export function collectionPage({ collection }, query) {
  const sort = SORTS.some((s) => s.id === query.sort) ? query.sort : SORTS[0].id;
  const chips = h("div.chips", { role: "tablist", "aria-label": "Sort" }, SORTS.map((s) =>
    h("a.chip" + (s.id === sort ? ".on" : ""), { href: `#/browse/${encodeURIComponent(collection)}?sort=${encodeURIComponent(s.id)}`, role: "tab", "aria-selected": String(s.id === sort) }, s.label)));
  return h("div.page",
    h("div.page-head", h("a.icon-btn", { href: "#/browse", "aria-label": "Back to Browse", title: "Back", html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>' }), h("h1", collectionTitle(collection))),
    chips, h("div.gap"),
    pagedGrid((page) => archiveSearch({ collection, sort, rows: 36, page })));
}

export function nasaTopicPage({ topic }) {
  const t = topicById(topic) || { title: topic, q: topic };
  return h("div.page",
    h("div.page-head", h("a.icon-btn", { href: "#/browse", "aria-label": "Back to Browse", title: "Back", html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>' }), h("h1", "NASA: " + t.title)),
    pagedGrid((page) => nasaSearch({ q: t.q, page, pageSize: 36 })));
}
