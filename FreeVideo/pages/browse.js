import { h } from "../../core/core.js";
import { isKids, archiveSearch, archiveCurated, nasaSearch, commonsSearch, peertubeSearch } from "../ctx.js";
import { COLLECTIONS, CURATED, SORTS, collectionTitle } from "../sources/archive.js";
import { TOPICS, topicById } from "../sources/nasa.js";
import { TOPICS as WC_TOPICS } from "../sources/commons.js";
import { TOPICS as PT_TOPICS } from "../sources/peertube.js";
import { KIDS_ARCHIVE_COLLECTIONS } from "../recs.js";
import { tile, skeletonTiles, errorBox, emptyBox, autoLoader, pageHead, vi } from "../ui.js";

const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>';
const backHead = (title) => h("div.page-head", h("a.icon-btn", { href: "#/browse", "aria-label": "Back to Browse", title: "Back", html: BACK }), h("h1", title));

export function browsePage() {
  const kids = isKids();
  const card = (href, title, desc, color, iconName) => h("a.cat", { href, style: `--c:${color}` }, h("span.cat-ic", vi(iconName)), h("strong", title), desc ? h("span", desc) : null);
  const cols = kids ? COLLECTIONS.filter((c) => KIDS_ARCHIVE_COLLECTIONS.includes(c.id)) : COLLECTIONS;
  const cur = kids ? CURATED.filter((r) => r.kids) : CURATED;
  const ptTopics = kids ? PT_TOPICS.filter((t) => [13, 15, 16, 17].includes(t.category)) : PT_TOPICS;
  const wcTopics = kids ? WC_TOPICS.filter((t) => ["animation", "nature", "space", "science"].includes(t.id)) : WC_TOPICS;
  return h("div.page",
    pageHead("Browse"),
    h("div.section", h("h2", "Hand-picked"), h("span.muted.small", "Internet Archive")),
    h("div.cats", cur.map((r) => card(`#/browse/curated/${r.id}`, r.title, r.desc, "#7a4dff", "star"))),
    h("div.section", h("h2", "Films & TV"), h("span.muted.small", "Internet Archive")),
    h("div.cats", cols.map((c) => card(`#/browse/${c.id}`, c.title, c.desc, c.color, c.id === "classic_tv" ? "tv" : "movie"))),
    h("div.section", h("h2", "Space"), h("span.muted.small", "NASA Image and Video Library")),
    h("div.cats", TOPICS.map((t) => card(`#/browse/nasa/${t.id}`, t.title, "", t.color, "rocket"))),
    h("div.section", h("h2", "Wikimedia Commons"), h("span.muted.small", "Freely licensed videos")),
    h("div.cats", wcTopics.map((t) => card(`#/browse/commons/${t.id}`, t.title, "", t.color, "globe"))),
    h("div.section", h("h2", "PeerTube"), h("span.muted.small", "Creative Commons videos, via SepiaSearch")),
    h("div.cats", ptTopics.map((t) => card(`#/browse/peertube/${t.id}`, t.title, "", t.color, "video"))),
    h("p.muted.small.credits", "Everything here is free to watch. Internet Archive items are public domain or openly licensed; Wikimedia Commons and PeerTube videos shown here carry free licences (shown on each video). Check each item's licence before reusing it. NASA media is generally not subject to copyright in the United States."));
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
  return h("div.page", backHead(collectionTitle(collection)), chips, h("div.gap"),
    pagedGrid((page) => archiveSearch({ collection, sort, rows: 36, page })));
}

export function nasaTopicPage({ topic }) {
  const t = topicById(topic) || { title: topic, q: topic };
  return h("div.page", backHead("NASA: " + t.title), pagedGrid((page) => nasaSearch({ q: t.q, page, pageSize: 36 })));
}

export function curatedPage({ id }) {
  const r = CURATED.find((x) => x.id === id);
  if (!r) return h("div.page", backHead("Not found"), emptyBox("warning", "Unknown row", ""));
  // Hand-picked rows load in one go; query rows page normally.
  const grid = r.ids
    ? pagedGrid(async (page) => (page === 1 ? archiveCurated(r) : { items: [], hasNext: false }))
    : pagedGrid((page) => archiveSearch({ extra: r.query, collection: r.collection, rows: 36, page }));
  return h("div.page", backHead(r.title), r.desc ? h("p.muted", r.desc) : null, grid);
}

export function commonsTopicPage({ topic }) {
  const t = WC_TOPICS.find((x) => x.id === topic) || { title: topic, q: topic };
  let offset = 0;
  return h("div.page", backHead(t.title + " · Wikimedia Commons"),
    pagedGrid(async (page) => { if (page === 1) offset = 0; const r = await commonsSearch({ q: t.q, limit: 36, offset }); offset = r.next || offset + 36; return r; }),
    h("p.muted.small.credits", "Videos from Wikimedia Commons. Each video's licence and author are shown on its page."));
}

export function peertubeTopicPage({ topic }) {
  const t = PT_TOPICS.find((x) => x.id === topic) || { title: topic, q: topic };
  return h("div.page", backHead(t.title + " · PeerTube"),
    pagedGrid(async (page) => { const r = await peertubeSearch({ q: t.q, categories: t.category ? [t.category] : null, start: (page - 1) * 36, count: 36 }); return { items: r.items, hasNext: page * 36 < (r.total || 0) }; }),
    h("p.muted.small.credits", "Found with SepiaSearch across the PeerTube federation. Only videos with a Creative Commons or public-domain licence are shown."));
}
