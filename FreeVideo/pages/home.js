import { h, fmt } from "../../core/core.js";
import { S, jf, jfInfo, archiveSearch, nasaSearch } from "../ctx.js";
import { COLLECTIONS } from "../sources/archive.js";
import { TOPICS } from "../sources/nasa.js";
import * as local from "../local.js";
import { tile, shelf, vbtn } from "../ui.js";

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

export function homePage() {
  const root = h("div.page.home");
  const top = h("div.home-hero",
    h("div", h("h1", "Watch something good"), h("p.muted", "Classic films and TV, NASA, your own videos and your own media server. Free, no account, no ads.")),
    h("form.search.home-search", { role: "search", onsubmit: (e) => { e.preventDefault(); const q = e.target.q.value.trim(); location.hash = "/search" + (q ? "?q=" + encodeURIComponent(q) : ""); } },
      h("span", { html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>', style: "display:contents" }),
      h("input.input", { name: "q", type: "search", placeholder: "Search films, NASA, your videos…", "aria-label": "Search" })));
  root.append(top);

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

  // Watch later
  const later = S.later.list();
  if (later.length) {
    root.append(h("section.shelf-sec", h("div.section", h("h2", "Watch later"), h("a.small", { href: "#/later" }, "See all")),
      h("div.shelf", later.slice(0, 20).map((c) => tile({ ...c, ratio: c.source === "jellyfin" ? c.ratio || "2/3" : "16/9" }, { fit: c.source === "archive" ? "contain" : "cover" })))));
  }

  // Your server
  const c = jf();
  if (c) {
    const info = jfInfo();
    root.append(shelf({ title: "Continue on " + (info.serverName || "your server"), href: "#/server", more: "Open server", load: () => c.resume(16), ratio: "16/9",
      tileOpts: (x) => ({ ratio: "16/9", sub: x.sub || x.year, href: `#/watch/jellyfin/${x.id}` }) }));
    root.append(shelf({ title: "Next up", href: "#/server", load: () => c.nextUp(16), ratio: "16/9", tileOpts: () => ({ ratio: "16/9" }) }));
  }

  // My videos
  local.list().then((recs) => {
    if (!recs.length) return;
    const recent = recs.sort((a, b) => b.added - a.added).slice(0, 16);
    const sec = h("section.shelf-sec", h("div.section", h("h2", "My videos"), h("a.small", { href: "#/library" }, "Library")),
      h("div.shelf", recent.map((r) => tile(local.toCard(r)))));
    const anchor = root.querySelector(".src-shelves");
    anchor ? anchor.before(sec) : root.append(sec);
  }).catch(() => {});

  // Free sources
  const src = h("div.src-shelves");
  for (const col of COLLECTIONS.slice(0, 7)) {
    src.append(shelf({ title: col.title, href: `#/browse/${col.id}`, load: () => archiveSearch({ collection: col.id, rows: 18 }), tileW: "200px" }));
    if (col.id === "classic_tv") src.append(shelf({ title: "NASA: Artemis", href: "#/browse/nasa/artemis", load: () => nasaSearch({ q: "artemis", pageSize: 18 }), tileW: "200px" }));
    if (col.id === "silent_films") src.append(shelf({ title: "NASA: Mars", href: "#/browse/nasa/mars", load: () => nasaSearch({ q: TOPICS.find((t) => t.id === "mars").q, pageSize: 18 }), tileW: "200px" }));
  }
  root.append(src);
  root.append(h("p.muted.small.credits", "Films and TV from the Internet Archive (public domain and openly licensed collections). Space videos from the NASA Image and Video Library. FreeVideo isn't affiliated with either."));
  return root;
}
