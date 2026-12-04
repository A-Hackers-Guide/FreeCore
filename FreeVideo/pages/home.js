// Home: a hero banner, Continue watching, recommendations computed on this
// device, curated rows and the free sources. Profile-aware (Kids rows).
import { h, fmt, device } from "../../core/core.js";
import { S, jf, jfInfo, jfVisible, isKids, profiles, archiveSearch, archiveCurated, nasaSearch, commonsSearch, peertubeSearch, watchHref } from "../ctx.js";
import { COLLECTIONS, CURATED } from "../sources/archive.js";
import { TOPICS as NASA_TOPICS } from "../sources/nasa.js";
import { TOPICS as WC_TOPICS } from "../sources/commons.js";
import { TOPICS as PT_TOPICS } from "../sources/peertube.js";
import { buildTaste, becauseSeed, rankCandidates, cardTerms, topTerms } from "../recs.js";
import * as local from "../local.js";
import * as dl from "../downloads.js";
import { tile, shelf, vbtn, vi, itemHref } from "../ui.js";

// Tiles for resume entries (Continue watching), each with a remove button.
export function resumeTiles(entries, localMap = new Map()) {
  return entries.map((e) => {
    const rec = e.source === "local" ? localMap.get(e.id) : null;
    const card = { source: e.source, id: e.id, title: e.title || "Untitled", poster: rec ? local.thumbURL(rec) : e.poster, sub: e.sub || "", ratio: "16/9" };
    const t = tile(card, { href: e.href, progress: e.dur ? e.pos / e.dur : 0, dur: 0, fit: e.source === "archive" ? "contain" : "cover",
      sub: [e.sub, e.dur ? fmt.time(Math.max(0, e.dur - e.pos)) + " left" : ""].filter(Boolean).join(" · ") });
    const x = vbtn("close", "Remove from Continue watching", (ev) => { ev.preventDefault(); ev.stopPropagation(); S.resume.remove(e.key); t.remove(); }, "tile-x");
    t.querySelector(".art").append(x);
    return t;
  });
}

const searchIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>';

// Big featured banner (Netflix style). Pictures only, never auto-playing video.
function featured(root) {
  const box = h("section.feature", { "aria-label": "Featured" });
  const row = CURATED.find((r) => r.id === (isKids() ? "toons" : "blender")) || CURATED[0];
  archiveCurated(row).then((res) => {
    const items = (res.items || []).filter((c) => c.poster);
    if (!items.length) { box.remove(); return; }
    // A different pick each day, stable within the day.
    const c = items[Math.floor(Date.now() / 86400000) % items.length];
    box.style.setProperty("--img", `url("${String(c.poster).replace(/"/g, "%22")}")`);
    box.replaceChildren(
      device.lowEnd ? null : h("div.feature-bg", { "aria-hidden": "true" }),
      h("div.feature-in",
        h("img.feature-art", { src: c.poster, alt: "", referrerpolicy: "no-referrer" }),
        h("div.feature-text",
          h("span.badge", row.title),
          h("h2", c.title),
          h("p.muted", [c.year, c.creator].filter(Boolean).join(" · ") || row.desc),
          h("div.row.wrap",
            h("a.btn.primary", { href: watchHref(c.source, c.id) }, vi("play"), "Play"),
            h("a.btn.ghost", { href: itemHref(c) }, vi("info"), "Details")))));
  }).catch(() => box.remove());
  root.append(box);
}

export function homePage() {
  const kids = isKids();
  const prof = profiles.current();
  const root = h("div.page.home" + (kids ? ".kids" : ""));
  const top = h("div.home-hero",
    h("div", h("h1", kids ? `Hi, ${prof.name}!` : "Watch something good"),
      h("p.muted", kids ? "Cartoons, space and animals. Picked to be family-friendly." : "Classic films, open movies, NASA, Wikimedia Commons, PeerTube, your own videos and your own media server. Free, no account, no ads.")),
    h("form.search.home-search", { role: "search", onsubmit: (e) => { e.preventDefault(); const q = e.target.q.value.trim(); location.hash = "/search" + (q ? "?q=" + encodeURIComponent(q) : ""); } },
      h("span", { html: searchIcon, style: "display:contents" }),
      h("input.input", { name: "q", type: "search", placeholder: "Search films, NASA, your videos…", "aria-label": "Search" })));
  root.append(top);
  featured(root);

  // Continue watching
  const cont = S.resume.list().slice(0, 20);
  if (cont.length) {
    const row = h("div.shelf");
    root.append(h("section.shelf-sec", h("div.section", h("h2", "Continue watching"), h("a.small", { href: "#/history" }, "History")), row));
    const needLocal = cont.some((e) => e.source === "local");
    (needLocal ? local.list() : Promise.resolve([])).then((recs) => {
      row.replaceChildren(...resumeTiles(cont, new Map(recs.map((r) => [r.id, r]))));
    }).catch(() => row.replaceChildren(...resumeTiles(cont)));
  }

  // Recommendations (only once there is some history).
  const hist = S.history.list();
  const ratings = S.ratings.all();
  const seed = becauseSeed(hist, ratings);
  if (seed) {
    const taste = buildTaste(hist, ratings, S.finishedMap());
    const seen = new Set(hist.map((e) => e.key));
    const rank = (res) => rankCandidates(taste, (res.items || []).map((c) => ({ ...c, terms: cardTerms(c) })), seen).slice(0, 18);
    const s = seed.entry.source;
    const q = seed.subjects.slice(0, 2).join(" ");
    const load = s === "nasa" ? () => nasaSearch({ q: seed.subjects[0] || "space", pageSize: 30 })
      : s === "peertube" ? () => peertubeSearch({ q: q || "blender", count: 30 })
      : s === "commons" ? () => commonsSearch({ q: seed.subjects[0] || "animation", limit: 30 })
      : (seed.subjects.length || seed.creators.length) ? () => archiveSearch({ subjects: seed.subjects, creators: seed.creators, rows: 36 })
      : null;
    if (load) root.append(shelf({ title: `Because you watched “${seed.entry.title || "that"}”`, load: () => load().then((r) => ({ items: rank(r) })), tileW: "200px" }));
    const plain = topTerms(taste, 3, { plainOnly: true });
    if (plain.length && !(plain.length === seed.subjects.length && plain.every((t) => seed.subjects.includes(t))))
      root.append(shelf({ title: "Picked for you", href: "#/stats", more: "Why?", load: () => archiveSearch({ subjects: plain, rows: 36 }).then((r) => ({ items: rank(r) })), tileW: "200px" }));
  }

  // Watch later
  const later = S.later.list();
  if (later.length) {
    root.append(h("section.shelf-sec", h("div.section", h("h2", "Watch later"), h("a.small", { href: "#/later" }, "See all")),
      h("div.shelf", later.slice(0, 20).map((c) => tile({ ...c, ratio: c.source === "jellyfin" ? c.ratio || "2/3" : "16/9" }, { fit: c.source === "archive" ? "contain" : "cover" })))));
  }

  // Downloads (play offline)
  const offSec = h("div");
  root.append(offSec);
  dl.list().then((all) => {
    const recs = kids ? all.filter((r) => r.kids) : all;
    if (!recs.length) return;
    offSec.replaceWith(h("section.shelf-sec", h("div.section", h("h2", "Downloaded"), h("a.small", { href: "#/downloads" }, "Manage")),
      h("div.shelf", recs.slice(0, 16).map((r) => tile({ source: r.source, id: r.id, title: r.title, poster: r.poster, sub: r.label }, { href: r.href, badge: "Offline" })))));
  }).catch(() => {});

  // Your server
  const c = jf();
  if (c && jfVisible()) {
    const info = jfInfo();
    root.append(shelf({ title: "Continue on " + (info.serverName || "your server"), href: "#/server", more: "Open server", load: () => c.resume(16), ratio: "16/9",
      tileOpts: (x) => ({ ratio: "16/9", sub: x.sub || x.year, href: `#/watch/jellyfin/${x.id}` }) }));
    if (!kids) root.append(shelf({ title: "Next up", href: "#/server", load: () => c.nextUp(16), ratio: "16/9", tileOpts: () => ({ ratio: "16/9" }) }));
  }

  // My videos
  if (!kids || prof.allowLocal) {
    local.list().then((recs) => {
      if (!recs.length) return;
      const recent = recs.sort((a, b) => b.added - a.added).slice(0, 16);
      const sec = h("section.shelf-sec", h("div.section", h("h2", "My videos"), h("a.small", { href: "#/library" }, "Library")),
        h("div.shelf", recent.map((r) => tile(local.toCard(r)))));
      const anchor = root.querySelector(".src-shelves");
      anchor ? anchor.before(sec) : root.append(sec);
    }).catch(() => {});
  }

  // Free sources: curated rows mixed with collections, NASA, Commons, PeerTube.
  const src = h("div.src-shelves");
  const W = "200px";
  const curated = (id) => { const r = CURATED.find((x) => x.id === id); return shelf({ title: r.title, href: `#/browse/curated/${r.id}`, load: () => archiveCurated(r, 18), tileW: W }); };
  const nasa = (id) => { const t = NASA_TOPICS.find((x) => x.id === id); return shelf({ title: "NASA: " + t.title, href: `#/browse/nasa/${t.id}`, load: () => nasaSearch({ q: t.q, pageSize: 18 }), tileW: W }); };
  const wc = (id) => { const t = WC_TOPICS.find((x) => x.id === id); return shelf({ title: t.title + " · Wikimedia Commons", href: `#/browse/commons/${t.id}`, load: () => commonsSearch({ q: t.q, limit: 18 }), tileW: W }); };
  const pt = (id) => { const t = PT_TOPICS.find((x) => x.id === id); return shelf({ title: t.title + " · PeerTube", href: `#/browse/peertube/${t.id}`, load: () => peertubeSearch({ q: t.q, categories: t.category ? [t.category] : null, count: 18 }), tileW: W }); };
  const col = (id) => { const t = COLLECTIONS.find((x) => x.id === id); return t ? shelf({ title: t.title, href: `#/browse/${t.id}`, load: () => archiveSearch({ collection: t.id, rows: 18 }), tileW: W }) : null; };
  const rows = kids
    ? [curated("toons"), col("animationandcartoons"), nasa("artemis"), pt("kids"), pt("animals"), wc("animation"), wc("nature"), nasa("mars"), col("vintage_cartoons")]
    : [curated("blender"), curated("essentials"), col("feature_films"), nasa("artemis"), pt("blender"), col("classic_tv"), curated("noir"), wc("space"), curated("scifi"),
      col("silent_films"), pt("science"), curated("docs"), nasa("mars"), wc("history"), curated("toons"), col("animationandcartoons"), wc("nature")];
  src.append(...rows.filter(Boolean));
  root.append(src);
  root.append(h("p.muted.small.credits", "Films and TV from the Internet Archive (public domain and openly licensed collections), space videos from the NASA Image and Video Library, freely licensed videos from Wikimedia Commons, and Creative Commons videos from PeerTube (found with SepiaSearch). FreeVideo isn't affiliated with any of them."));
  return root;
}
