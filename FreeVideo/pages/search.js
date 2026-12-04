import { h, debounce } from "../../core/core.js";
import { store, jf, jfVisible, isKids, profiles, sourceOK, archiveSearch, nasaSearch, commonsSearch, peertubeSearch, locSearch } from "../ctx.js";
import * as local from "../local.js";
import { tile, skeletonTiles, emptyBox, errorText, SOURCES } from "../ui.js";
import { pagedGrid } from "./browse.js";
import { virtualGrid, lazyArt } from "../vgrid.js";
import { filterSort, queryWords } from "../robust.js";

const SRCS = [["all", "All"], ["archive", "Films & TV"], ["nasa", "NASA"], ["commons", "Commons"], ["peertube", "PeerTube"], ["loc", "Library of Congress"], ["local", "My videos"], ["jellyfin", "My server"]];
const localOK = () => !isKids() || !!profiles.current().allowLocal;
const srcOK = (k) => (k !== "jellyfin" || jfVisible()) && (k !== "local" || localOK()) && (k === "all" || sourceOK(k));
const SUGGEST = ["Charlie Chaplin", "Buster Keaton", "Popeye", "Superman", "Night of the Living Dead", "Hitchcock", "Apollo 11", "Mars rover", "Hubble", "Twilight", "Western", "Sherlock Holmes"];

// Matching records (every word must appear; best-known first). Cards are made
// only for the tiles actually shown, so thousands of matches stay cheap.
async function localSearch(q) {
  if (!queryWords(q).length) return [];
  return filterSort(await local.list(), { q, sort: "name" });
}

export function searchPage(_, query) {
  let q = (query.q || "").trim();
  let src = SRCS.some(([k]) => k === query.src) ? query.src : "all";
  if (!srcOK(src)) src = "all";
  const input = h("input.input", { type: "search", value: q, placeholder: "Search films, TV, NASA, your videos…", "aria-label": "Search", enterkeyhint: "search", autocomplete: "off" });
  const form = h("form.search.big-search", { role: "search", onsubmit: (e) => { e.preventDefault(); input.blur(); run(input.value.trim(), true); } },
    h("span", { html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>', style: "display:contents" }), input);
  const chips = h("div.chips", { role: "tablist", "aria-label": "Source" });
  const results = h("div.results", { "aria-live": "polite" });
  const root = h("div.page", h("h1.sr-only", "Search"), form, chips, results);

  const drawChips = () => chips.replaceChildren(...SRCS.filter(([k]) => srcOK(k)).map(([k, l]) =>
    h("button.chip" + (k === src ? ".on" : ""), { type: "button", role: "tab", "aria-selected": String(k === src), onclick: () => { src = k; drawChips(); run(input.value.trim(), false); } }, l)));

  const setURL = () => {
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (src !== "all") qs.set("src", src);
    const s = qs.toString();
    history.replaceState(null, "", "#/search" + (s ? "?" + s : ""));
  };

  function suggestions() {
    const recent = store.get("recentSearches", []);
    return h("div.suggest",
      recent.length ? h("div", h("div.section", h("h2", "Recent searches"), h("button.btn.sm.ghost", { type: "button", onclick: () => { store.set("recentSearches", []); results.replaceChildren(suggestions()); } }, "Clear")),
        h("div.chips.wrap", recent.map((r) => h("button.chip", { type: "button", onclick: () => { input.value = r; run(r, true); } }, r)))) : null,
      h("div.section", h("h2", "Try")),
      h("div.chips.wrap", SUGGEST.map((r) => h("button.chip", { type: "button", onclick: () => { input.value = r; run(r, true); } }, r))));
  }

  let token = 0;
  function run(text, remember) {
    q = text;
    setURL();
    const my = ++token;
    if (!q) { results.replaceChildren(suggestions()); return; }
    if (remember) store.update("recentSearches", [], (l) => [q, ...l.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 10));
    if (src === "all") {
      const sections = [
        ["archive", () => archiveSearch({ q, rows: 18 })],
        ["nasa", () => nasaSearch({ q, pageSize: 18 })],
        ["commons", () => commonsSearch({ q, limit: 18 })],
        ["peertube", () => peertubeSearch({ q, count: 18 })],
        ["loc", () => locSearch({ q, rows: 18 })],
        ...(localOK() ? [["local", async () => { const recs = await localSearch(q); return { items: recs.slice(0, 18).map((r) => local.toCard(r)) }; }]] : []),
        ...(jfVisible() ? [["jellyfin", () => jf().items({ search: q, limit: 18, types: "Movie,Series,Episode,Video" })]] : []),
      ];
      const nodes = sections.filter(([k]) => sourceOK(k)).map(([k, load]) => {
        const grid = h("div.shelf", skeletonTiles(6));
        const sec = h("section.shelf-sec", h("div.section", h("h2", SOURCES[k].label), h("button.btn.sm.ghost", { type: "button", onclick: () => { src = k; drawChips(); run(q, false); } }, "See all")), grid);
        load().then((res) => {
          if (my !== token) return;
          const items = (res && res.items) || [];
          if (!items.length) { grid.replaceChildren(h("p.muted.small.none", "No matches.")); sec.classList.add("dim"); return; }
          grid.replaceChildren(...items.map((c) => tile(c)));
        }).catch((e) => { if (my === token) grid.replaceChildren(h("p.muted.small.none", errorText(e))); });
        return sec;
      });
      results.replaceChildren(...nodes);
      return;
    }
    if (src === "local") {
      results.replaceChildren(h("div.grid.vgrid", skeletonTiles(6)));
      localSearch(q).then((recs) => {
        if (my !== token) return;
        if (!recs.length) { results.replaceChildren(emptyBox("folder", "No matches in your videos", "Search looks at titles, file names and folders, and every word must appear. Try fewer words.", h("a.btn.ghost", { href: "#/library" }, "Open My videos"), h("button.btn.ghost", { type: "button", onclick: () => { src = "all"; drawChips(); run(q, false); } }, "Search everywhere"))); return; }
        const vg = virtualGrid({ render: (r) => lazyArt(tile(local.toCard(r, { noPoster: true })), () => local.thumbURL(r)), label: `${recs.length} of your videos match` });
        results.replaceChildren(h("p.muted.small", `${recs.length} match${recs.length === 1 ? "" : "es"}`), vg.el);
        vg.set(recs);
      }).catch((e) => { if (my === token) results.replaceChildren(emptyBox("warning", "Couldn't search your videos", errorText(e))); });
      return;
    }
    const empty = () => {
      const box = emptyBox("search", "No results", `Nothing matched “${q}” here.`,
        src !== "all" ? h("a.btn.primary", { href: "#/search?q=" + encodeURIComponent(q) }, "Search every source") : null,
        h("a.btn.ghost", { href: "#/browse" }, "Browse instead"));
      box.querySelector("p").after(h("ul.try",
        h("li", "Use fewer words: “moon landing” finds more than “apollo 11 moon landing 1969 footage”."),
        h("li", "Old films are often listed by their original title or year."),
        h("li", "Your own files are searched by title, file name and folder (choose “My videos”).")));
      return box;
    };
    if (src === "archive") results.replaceChildren(pagedGrid((page) => archiveSearch({ q, rows: 36, page }), { empty }));
    else if (src === "nasa") results.replaceChildren(pagedGrid((page) => nasaSearch({ q, page, pageSize: 36 }), { empty }));
    else if (src === "commons") { let off = 0; results.replaceChildren(pagedGrid(async (page) => { if (page === 1) off = 0; const r = await commonsSearch({ q, limit: 36, offset: off }); off = r.next || off + 36; return r; }, { empty })); }
    else if (src === "peertube") results.replaceChildren(pagedGrid(async (page) => { const r = await peertubeSearch({ q, start: (page - 1) * 36, count: 36 }); return { items: r.items, hasNext: page * 36 < (r.total || 0) }; }, { empty }));
    else if (src === "loc") results.replaceChildren(pagedGrid((page) => locSearch({ q, page, rows: 30 }), { empty, ratio: "4/3" }));
    else if (src === "jellyfin") results.replaceChildren(pagedGrid(async (page) => { const r = await jf().items({ search: q, start: (page - 1) * 48, limit: 48, types: "Movie,Series,Episode,Video" }); return r; }, { empty, ratio: "2/3" }));
  }

  const live = debounce(() => { const v = input.value.trim(); if (v !== q && (v.length >= 3 || !v)) run(v, false); }, 650);
  input.addEventListener("input", live);
  drawChips();
  run(q, false);
  setTimeout(() => { if (!q) input.focus(); }, 50);
  return root;
}
