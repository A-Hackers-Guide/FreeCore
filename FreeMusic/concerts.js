// Live concerts from the Internet Archive's Live Music Archive (etree): bands
// that allow free trading of their live shows, recorded from the soundboard
// or by tapers in the audience. Browse top bands, years, venues and "on this
// day"; band pages list every show; show pages have the setlist, a SBD / AUD
// badge, other recordings of the same night, and play the whole show.
import { h, icon, iconBtn, clear, debounce, menu, toast, shareOrCopy, sendToMessenger, fmt } from "../core/core.js";
import * as P from "./player.js";
import { store, onWhile, plural } from "./store.js";
import { archiveSearch, archiveItem, archiveArt, archiveDetails } from "./sources.js";
import { tile, trackList, emptyState, skeletonRows, skeletonTiles, loadInto, section, btn, artBox, addToPlaylist, totalTime, pageHead, friendly, go } from "./ui.js";
import { download } from "./offline.js";

const ETREE = "collection:(etree) AND mediatype:(etree)";
const LUCENE = /([+\-&|!(){}[\]^"~*?:\\/])/g;
const words = (s) => String(s).trim().split(/\s+/).filter(Boolean).map((w) => w.replace(LUCENE, "\\$1")).filter((w) => !/^(and|or|not)$/i.test(w)).join(" AND ") || "*";
const VENUES = ["Fillmore", "Red Rocks", "Madison Square Garden", "Winterland", "Capitol Theatre", "Fox Theatre", "Greek Theatre", "Warfield", "Bonnaroo", "Jazz Fest", "Tabernacle", "Ryman"];
const SORTS = [["downloads desc", "Most played"], ["avg_rating desc", "Top rated"], ["date desc", "Newest"], ["date asc", "Oldest"]];

// Soundboard, matrix (board + audience mix) or audience recording, from the
// identifier, title, source and lineage notes the tapers write.
export function recordingType(x) {
  const s = [x.id || x.identifier || "", x.title || "", x.source || "", x.lineage || ""].join(" ");
  if (/matrix|\bmtx\b/i.test(s)) return { code: "MTX", label: "Matrix", tip: "A mix of the soundboard and audience microphones" };
  if (/\bsbd\b|soundboard|\bboard\b|pre-?fm|\bfm\b|broadcast|\bdsbd\b/i.test(s)) return { code: "SBD", label: "Soundboard", tip: "Recorded straight from the mixing desk" };
  if (/\baud\b|audience|\bdpa\b|schoeps|neumann|\bakg\b|\bmk ?4\b|\bmk ?41\b|nakamichi|\bcm-?\d|\bmics?\b|\bdat\b/i.test(s)) return { code: "AUD", label: "Audience", tip: "Recorded by a taper in the crowd" };
  return null;
}
const typeBadge = (x) => { const r = recordingType(x); return r ? h("span.badge.rec-" + r.code.toLowerCase(), { title: r.tip }, r.code) : null; };
const showDate = (d) => { if (!d) return ""; const t = Date.parse(d.slice(0, 10)); return isNaN(t) ? d : new Date(t + 12 * 3600e3).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }); };

async function playShow(id) {
  try {
    const a = await archiveItem(id);
    if (!a.tracks.length) return toast("This recording has no playable audio.");
    P.setQueue(a.tracks, 0, { shuffle: false });
    toast(`Playing ${a.creator || "the show"}, ${showDate(a.date)}.`);
  } catch (e) { toast("Couldn't load that show: " + friendly(e)); }
}

// A row per show: date, venue, city, badge, rating, play button.
function showRow(s, { band = true } = {}) {
  const row = h("div.item.clickable.show-row", { role: "link", tabindex: "0",
    onclick: (e) => { if (!e.target.closest("button")) go("#/album/" + encodeURIComponent(s.id)); },
    onkeydown: (e) => { if (e.key === "Enter" && e.target === row) go("#/album/" + encodeURIComponent(s.id)); } },
    h("div.show-date", h("strong", s.date ? s.date.slice(5, 7) + "/" + s.date.slice(8, 10) : "?"), h("span", s.date ? s.date.slice(0, 4) : "")),
    h("div.meta",
      h("div.title", band ? s.creator || s.title : s.venue || s.title, typeBadge(s)),
      h("div.sub", [band ? s.venue : "", s.coverage, s.rating ? "★ " + (+s.rating).toFixed(1) : "", s.downloads ? fmt.num(s.downloads) + " plays" : ""].filter(Boolean).join(" · "))),
    iconBtn("play", "Play this show", (e) => { e.stopPropagation(); playShow(s.id); }));
  return row;
}
function showList(box, q, { rows = 50, sort = "downloads desc", band = true, empty = "No shows found." } = {}) {
  let page = 1;
  const list = h("div.list.shows");
  const more = h("div.row.center");
  const load = async () => {
    const r = await archiveSearch(q, { rows, page, sort });
    if (page === 1 && !r.items.length) return emptyState("album", "Nothing here", empty);
    list.append(...r.items.map((s) => showRow(s, { band })));
    clear(more);
    if (page * rows < r.total) more.append(btn("add", "Show more", async (e) => { e.currentTarget.disabled = true; page++; try { await load(); } catch (err) { toast(friendly(err)); } }, "ghost"));
    return h("div", h("p.muted.small", plural(r.total, "recording")), list, more);
  };
  loadInto(box, skeletonRows(8), load, "concerts");
}

/* ================================================================ browse */
export function concertsPage(query = {}) {
  const tab = ["bands", "today", "years", "venues"].includes(query.tab) ? query.tab : "bands";
  const body = h("div");
  const search = h("input.input", { type: "search", placeholder: "Find a band in the Live Music Archive", "aria-label": "Find a band", value: query.q || "" });
  search.addEventListener("keydown", (e) => { if (e.key === "Enter") go("#/concerts?tab=bands&q=" + encodeURIComponent(search.value.trim())); });
  const page = h("div.page.concerts-page",
    pageHead("Live concerts"),
    h("p.muted", "Thousands of bands allow free, non-commercial trading of their live shows. Soundboard (SBD) and audience (AUD) recordings, streamed from the Internet Archive."),
    h("label.search", { html: icon("search") }, search),
    h("div.chips.tabs", { role: "tablist" }, [["bands", "Top bands"], ["today", "On this day"], ["years", "By year"], ["venues", "Venues"]].map(([k, l]) =>
      h("a.chip" + (k === tab ? ".on" : ""), { href: "#/concerts?tab=" + k, role: "tab", "aria-selected": String(k === tab) }, l))),
    body);
  if (navigator.onLine === false) { body.append(emptyState("wifiOff", "You're offline", "Concerts stream from the Internet Archive. Downloaded shows are in Downloads.", h("a.btn", { href: "#/downloads" }, "Downloads"))); return page; }
  if (tab === "bands") bandsView(body, query.q);
  else if (tab === "today") todayView(body);
  else if (tab === "years") yearsView(body, query.year);
  else venuesView(body, query.venue);
  return page;
}

function bandsView(body, text) {
  const grid = h("div");
  let page = 1;
  const rows = 48;
  const q = "collection:(etree) AND mediatype:(collection)" + (text ? ` AND title:(${words(text)})` : "");
  const more = h("div.row.center");
  const tilesBox = h("div.grid.bands");
  const load = async () => {
    const r = await archiveSearch(q, { rows, page, sort: "downloads desc" });
    if (page === 1 && !r.items.length) return emptyState("search", "No band found", `Nothing in the Live Music Archive matches "${text}".`);
    tilesBox.append(...r.items.map((b) => tile({ href: `#/concerts/band/${encodeURIComponent(b.id)}`, title: b.title, sub: b.downloads ? fmt.num(b.downloads) + " plays" : "", art: b.art })));
    clear(more);
    if (page * rows < r.total) more.append(btn("add", "More bands", async (e) => { e.currentTarget.disabled = true; page++; try { await load(); } catch (err) { toast(friendly(err)); } }, "ghost"));
    return h("div", text ? h("p.muted.small", plural(r.total, "band")) : null, tilesBox, more);
  };
  body.append(grid);
  loadInto(grid, skeletonTiles(12), load, "bands");
}

function todayView(body) {
  const d = new Date();
  const md = String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const years = [];
  for (let y = 1960; y <= d.getFullYear(); y++) years.push(`${y}-${md}`);
  const box = h("div");
  body.append(h("h2.small-h", `Played on ${d.toLocaleDateString(undefined, { month: "long", day: "numeric" })} over the years`), box);
  showList(box, `${ETREE} AND date:(${years.join(" OR ")})`, { rows: 40, empty: "No recorded shows on this date." });
}

function yearsView(body, year) {
  const now = new Date().getFullYear();
  const y = +year || 1977;
  const decades = [];
  for (let dcd = 1960; dcd <= now; dcd += 10) decades.push(dcd);
  const sort = h("select.input.sm", { "aria-label": "Sort shows" }, SORTS.map(([v, l]) => h("option", { value: v, selected: store.get("concertSort", "downloads desc") === v }, l)));
  const box = h("div");
  const draw = () => showList(box, `${ETREE} AND year:(${y})`, { sort: sort.value, empty: `No shows from ${y}.` });
  sort.addEventListener("change", () => { store.set("concertSort", sort.value); draw(); });
  body.append(
    h("div.year-picker", decades.map((dcd) => h("div.decade", h("span.muted.small", dcd + "s"), h("div.chips.wrap", Array.from({ length: 10 }, (_, i) => dcd + i).filter((x) => x <= now).map((x) =>
      h("a.chip" + (x === y ? ".on" : ""), { href: `#/concerts?tab=years&year=${x}` }, String(x))))))),
    h("div.row", h("h2.grow.small-h", `Shows from ${y}`), sort), box);
  draw();
}

function venuesView(body, venue) {
  const input = h("input.input", { type: "search", placeholder: "Venue or city, e.g. Fillmore or Chicago", "aria-label": "Venue or city", value: venue || "" });
  const box = h("div");
  const run = (v) => { if (!v) return clear(box).append(emptyState("place", "Pick a venue", "Search any venue or city, or pick a famous one above.")); showList(box, `${ETREE} AND (venue:(${words(v)}) OR coverage:(${words(v)}))`, { empty: `No shows at "${v}".` }); };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") go("#/concerts?tab=venues&venue=" + encodeURIComponent(input.value.trim())); });
  body.append(h("label.search", { html: icon("place") }, input),
    h("div.chips.wrap", VENUES.map((v) => h("a.chip" + (v === venue ? ".on" : ""), { href: "#/concerts?tab=venues&venue=" + encodeURIComponent(v) }, v))), box);
  run(venue);
}

/* ============================================================= band page */
export function bandPage({ id }, query = {}) {
  const page = h("div.page.band-page");
  const box = h("div");
  const head = h("div");
  const year = query.year || "";
  const sort = h("select.input.sm", { "aria-label": "Sort shows" }, SORTS.map(([v, l]) => h("option", { value: v, selected: (query.sort || store.get("concertSort", "downloads desc")) === v }, l)));
  const yearSel = h("select.input.sm", { "aria-label": "Year" }, h("option", { value: "" }, "All years"));
  const draw = () => showList(box, `collection:(${id.replace(LUCENE, "\\$1")}) AND mediatype:(etree)` + (yearSel.value ? ` AND year:(${yearSel.value})` : ""), { sort: sort.value, band: false, empty: "No shows found." });
  sort.addEventListener("change", () => { store.set("concertSort", sort.value); draw(); });
  yearSel.addEventListener("change", draw);
  page.append(h("a.back-link", { href: "#/concerts" }, h("span", { html: icon("back"), style: "display:contents" }), "Live concerts"), head,
    h("div.row.wrap.controls", h("h2.grow.small-h", "Shows"), yearSel, sort), box);
  (async () => {
    let name = query.name || id;
    try {
      const [first, last, meta] = await Promise.all([
        archiveSearch(`collection:(${id}) AND mediatype:(etree)`, { rows: 1, sort: "date asc" }),
        archiveSearch(`collection:(${id}) AND mediatype:(etree)`, { rows: 1, sort: "date desc" }),
        archiveSearch(`identifier:(${id.replace(LUCENE, "\\$1")})`, { rows: 1 }),
      ]);
      if (meta.items[0]) name = meta.items[0].title;
      const y0 = +(first.items[0] && first.items[0].date || "").slice(0, 4), y1 = +(last.items[0] && last.items[0].date || "").slice(0, 4);
      if (y0 && y1) for (let y = y1; y >= y0; y--) yearSel.append(h("option", { value: y, selected: String(y) === year }, String(y)));
      head.append(h("div.hero.artist-hero", artBox({ title: name, art: archiveArt(id) }, "hero-art"),
        h("div.hero-meta", h("p.eyebrow", "Live Music Archive"), h("h1", name),
          h("p.muted", [plural(first.total, "recording"), y0 && y1 ? (y0 === y1 ? String(y0) : `${y0} to ${y1}`) : ""].filter(Boolean).join(" · ")),
          h("div.row.wrap.actions",
            btn("play", "Play a top show", async () => { const r = await archiveSearch(`collection:(${id}) AND mediatype:(etree)`, { rows: 1, sort: "downloads desc" }); if (r.items[0]) playShow(r.items[0].id); }, "primary"),
            btn("shuffle", "Random show", async () => { const n = Math.min(first.total, 500); const r = await archiveSearch(`collection:(${id}) AND mediatype:(etree)`, { rows: 1, page: 1 + Math.floor(Math.random() * n), sort: "downloads desc" }); if (r.items[0]) playShow(r.items[0].id); }),
            h("a.btn.ghost", { href: "#/artist/" + encodeURIComponent(name) }, "Artist page")))));
    } catch (e) { head.append(h("h1", name)); }
    draw();
  })();
  return page;
}

/* ============================================================= show page */
// Used by the album page for anything in the etree collection.
export function concertBody(a) {
  const tracks = a.tracks;
  const rt = recordingType(a);
  const band = (a.collection || []).find((c) => c !== "etree" && c !== "stream_only");
  const others = h("div");
  const sets = new Set(tracks.map((t) => t.disc || 0)).size > 1;
  const out = h("div.concert",
    h("a.back-link", { href: band ? "#/concerts/band/" + encodeURIComponent(band) : "#/concerts", onclick: (e) => { if (history.length > 1) { e.preventDefault(); history.back(); } } }, h("span", { html: icon("back"), style: "display:contents" }), "Back"),
    h("div.hero",
      artBox({ title: a.title, art: a.art }, "hero-art"),
      h("div.hero-meta",
        h("p.eyebrow", "Live concert", rt ? h("span.badge.rec-" + rt.code.toLowerCase(), { title: rt.tip }, rt.label) : null),
        h("h1", a.creator || a.title),
        h("p.show-where", h("strong", showDate(a.date)), a.venue ? " · " + a.venue : "", a.coverage ? " · " + a.coverage : ""),
        h("p.muted", [tracks.length ? plural(tracks.length, "track") : "", totalTime(tracks), a.taper ? "taped by " + a.taper : ""].filter(Boolean).join(" · ")),
        tracks.length ? h("div.row.wrap.actions",
          btn("play", "Play whole show", () => P.setQueue(tracks, 0, { shuffle: false }), "primary"),
          btn("queue", "Add to queue", () => P.addToQueue(tracks), "ghost"),
          btn("playlistAdd", "Save to playlist", () => addToPlaylist(tracks), "ghost"),
          iconBtn("more", "More", (e) => menu(e, [
            { label: "Download show for offline", icon: "download", onclick: () => download(tracks) },
            band ? { label: "More shows by this band", icon: "album", onclick: () => go("#/concerts/band/" + encodeURIComponent(band)) } : null,
            { label: "Share", icon: "share", onclick: () => shareOrCopy({ title: a.title, text: a.title, url: location.origin + location.pathname + "#/album/" + encodeURIComponent(a.id) }) },
            { label: "Send in FreeMessenger", icon: "chat", onclick: () => sendToMessenger({ text: a.title, url: location.origin + location.pathname + "#/album/" + encodeURIComponent(a.id) }) },
            { label: "Open on archive.org", icon: "link", onclick: () => window.open(archiveDetails(a.id), "_blank", "noopener") },
          ]))) : null)),
    tracks.length ? section("Setlist", null, trackList(tracks, { numbers: true, art: false, numberOf: (t, i) => (sets && t.disc ? "S" + t.disc + "·" : "") + (i + 1), sub: "" }))
      : emptyState("album", "No playable audio", "This recording has no format your browser can play.", h("a.btn", { href: archiveDetails(a.id), target: "_blank", rel: "noopener" }, "Open on archive.org")),
    others,
    h("details.desc", h("summary", "Recording details"),
      a.source ? h("p", h("strong", "Source: "), a.source) : null,
      a.lineage ? h("p", h("strong", "Lineage: "), a.lineage) : null,
      a.notes ? h("p.pre", a.notes) : null,
      a.description ? h("p.pre", a.description) : null),
    h("p.muted.small.foot", "From the Live Music Archive at the Internet Archive. Trading-friendly bands only; please support the bands and archive.org/donate."));
  // Other recordings of the same night (often a soundboard and a few audience tapes).
  if (band && a.date) {
    archiveSearch(`collection:(${band}) AND mediatype:(etree) AND date:(${a.date.slice(0, 10)})`, { rows: 12 }).then((r) => {
      const alt = r.items.filter((x) => x.id !== a.id);
      if (alt.length) others.append(section("Other recordings of this show", null, h("div.list", alt.map((x) => showRow({ ...x, title: x.source || x.id }, { band: false })))));
    }).catch(() => {});
  }
  return out;
}

/* ======================================================= home shelf */
export function onThisDayShelf() {
  const box = h("div");
  const d = new Date();
  const md = String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const years = [];
  for (let y = 1965; y <= d.getFullYear(); y++) years.push(`${y}-${md}`);
  loadInto(box, skeletonTiles(6, true), async () => {
    const r = await archiveSearch(`${ETREE} AND date:(${years.join(" OR ")})`, { rows: 16 });
    if (!r.items.length) return null;
    return h("div.shelf", r.items.map((s) => tile({ href: "#/album/" + encodeURIComponent(s.id), title: s.creator || s.title, sub: `${s.date.slice(0, 4)} · ${s.venue || s.coverage || ""}`, art: s.art, onPlay: () => playShow(s.id) })));
  }, "concerts");
  return section("Concerts on this day", "#/concerts?tab=today", box);
}
