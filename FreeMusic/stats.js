// Listening stats, all computed on this device: a play log in IndexedDB
// ("plays"), the Stats / Year in review screen and the play history page.
import { h, icon, clear, fmt, confirmDialog, toast, uid, downloadBlob, menu } from "../core/core.js";
import * as P from "./player.js";
import { db, on, onWhile, plural, hrefFor, stationTrack } from "./store.js";
import { trackList, emptyState, skeletonRows, section, btn, artBox, go } from "./ui.js";
import { countResets, countsAfterReset, resetAllPlayCounts } from "./notes.js";
import { playsToCSV } from "./playmath.js";
import { topSkipped, resetSkips, skipsOn } from "./skips.js";

// Your listening log as a file (CSV for spreadsheets, JSON for other apps).
// Made on this device and saved straight to your downloads; nothing is uploaded.
export async function exportListeningLog(format = "csv", year = "all") {
  const all = await plays();
  const list = year === "all" ? all : all.filter((p) => new Date(p.at).getFullYear() === +year);
  if (!list.length) return toast("There's no listening history to export yet.");
  const stamp = new Date().toISOString().slice(0, 10);
  const name = `freemusic-listening-${year === "all" ? "all" : year}-${stamp}.${format}`;
  if (format === "json") {
    const rows = list.map((p) => ({ at: new Date(p.at).toISOString(), seconds: p.sec, continued: !!p.cont, title: p.t.title || "", artist: p.t.kind === "radio" ? "" : p.t.artist || "", album: p.t.album || "", kind: p.t.kind || "", duration: p.t.duration ? Math.round(p.t.duration) : null }));
    downloadBlob(new Blob([JSON.stringify({ app: "FreeMusic", exported: new Date().toISOString(), plays: rows }, null, 1)], { type: "application/json" }), name);
  } else downloadBlob(new Blob([playsToCSV(list)], { type: "text/csv" }), name);
  toast(`Exported ${plural(list.length, "listen")}.`);
}

/* ------------------------------------------------------------- the log */
// One record per listen of 5+ seconds: { at, sec, t: track snapshot }.
on("listen", ({ track, sec, cont }) => {
  if (!track || track.transient) return;
  const t = { ...track };
  if (t.kind === "radio" && t.station) t.station = { stationuuid: t.station.stationuuid, name: t.station.name, favicon: t.station.favicon, url_resolved: t.station.url_resolved, countrycode: t.station.countrycode, tags: t.station.tags };
  db.put("plays", Date.now().toString(36) + uid(), { at: Date.now(), sec, t, cont: !!cont }).then(() => { cache = null; }).catch(() => {});
});

let cache = null;
export async function plays() {
  if (cache) return cache;
  const all = await db.all("plays").catch(() => []);
  return (cache = all.sort((a, b) => a.at - b.at));
}
// id -> { n: plays, sec, last } (a "play" is a listen of 30 s or more, or most of a short song)
// Worked out once and reused until a new listen is logged or a count is reset
// (smart playlists, sorting by plays and stats all ask for it).
let countsMemo = null; // { list, rk, m }
export async function playCounts() {
  const resets = countResets(); // songs whose play count you reset (stats keep the time)
  const list = await plays();
  const rk = JSON.stringify(resets || {});
  if (countsMemo && countsMemo.list === list && countsMemo.rk === rk) return countsMemo.m;
  const m = new Map();
  for (const p of list) {
    // Continuation chunks (same listen, logged in parts) add time but not plays.
    const counts = !p.cont && (p.sec >= 30 || (p.t.duration && p.sec >= p.t.duration * 0.6)) && countsAfterReset(resets, p.t.id, p.at);
    const x = m.get(p.t.id) || { n: 0, sec: 0, last: 0, t: p.t };
    if (counts) x.n++;
    x.sec += p.sec; x.last = Math.max(x.last, p.at); x.t = p.t;
    m.set(p.t.id, x);
  }
  countsMemo = { list, rk, m };
  return m;
}

/* ----------------------------------------------------------- the stats */
function aggregate(list) {
  const by = (keyFn, labelFn) => {
    const m = new Map();
    for (const p of list) {
      const k = keyFn(p);
      if (!k) continue;
      const x = m.get(k) || { key: k, label: labelFn(p), sec: 0, n: 0, t: p.t };
      x.sec += p.sec; if (!p.cont) x.n++; m.set(k, x);
    }
    return [...m.values()].sort((a, b) => b.sec - a.sec);
  };
  const music = list.filter((p) => p.t.kind !== "radio" && p.t.kind !== "podcast" && p.t.kind !== "book");
  const months = Array(12).fill(0), hours = Array(24).fill(0);
  for (const p of list) { const d = new Date(p.at); months[d.getMonth()] += p.sec; hours[d.getHours()] += p.sec; }
  const days = new Set(list.map((p) => new Date(p.at).toDateString())).size;
  return {
    total: list.reduce((a, p) => a + p.sec, 0), days,
    artists: by((p) => music.includes(p) && p.t.artist && p.t.artist !== "Unknown artist" ? p.t.artist.toLowerCase() : "", (p) => p.t.artist),
    tracks: by((p) => music.includes(p) ? p.t.id : "", (p) => p.t.title),
    stations: by((p) => p.t.kind === "radio" ? p.t.id : "", (p) => p.t.title),
    podcasts: by((p) => p.t.kind === "podcast" ? p.t.podId || p.t.album : "", (p) => p.t.album || p.t.artist),
    books: by((p) => p.t.kind === "book" ? p.t.ident : "", (p) => p.t.album),
    kinds: by((p) => p.t.kind, (p) => ({ radio: "Radio", podcast: "Podcasts", book: "Audiobooks", local: "Your library", archive: "Free music", url: "Web streams" })[p.t.kind] || p.t.kind),
    months, hours,
  };
}
const hrs = (sec) => sec >= 3600 ? (sec / 3600).toFixed(sec >= 36000 ? 0 : 1) + " h" : Math.max(1, Math.round(sec / 60)) + " min";

function bars(values, labels, label) {
  const max = Math.max(1, ...values);
  return h("div.bars", { role: "img", "aria-label": label },
    values.map((v, i) => h("div.bar", { title: `${labels[i]}: ${hrs(v)}` }, h("i", { style: { height: Math.max(2, (v / max) * 100) + "%" } }), h("span", labels[i]))));
}
function topList(items, render, n = 10) {
  if (!items.length) return h("p.muted.small", "Nothing yet.");
  return h("ol.toplist", items.slice(0, n).map((x, i) => h("li", h("span.rank", String(i + 1)), render(x), h("span.muted.small", hrs(x.sec) + (x.n > 1 ? " · " + plural(x.n, "play") : "")))));
}

export function statsPage(query) {
  const page = h("div.page.stats-page");
  (async () => {
    page.append(skeletonRows(6));
    const all = await plays();
    const years = [...new Set(all.map((p) => new Date(p.at).getFullYear()))].sort((a, b) => b - a);
    const year = query.year === "all" ? "all" : +query.year || years[0] || new Date().getFullYear();
    const list = year === "all" ? all : all.filter((p) => new Date(p.at).getFullYear() === year);
    clear(page);
    page.append(h("div.page-head", h("h1", year === "all" ? "Your listening" : `${year} in review`), h("div.row", h("a.btn.sm", { href: "#/recap" + (year === "all" ? "?p=all" : "?p=" + year) }, h("span", { html: icon("star"), style: "display:contents" }), "Recap & share"), h("a.btn.ghost.sm", { href: "#/history" }, h("span", { html: icon("history"), style: "display:contents" }), "Play history"))),
      h("div.chips.tabs", { role: "tablist" }, [...years.map((y) => [String(y), String(y)]), ["all", "All time"]].map(([k, l]) =>
        h("a.chip" + (String(year) === k ? ".on" : ""), { href: "#/stats?year=" + k, role: "tab", "aria-selected": String(String(year) === k) }, l))));
    if (!list.length) {
      page.append(emptyState("equalizer", "No listening yet", "Play some music, radio or podcasts. Your stats are worked out on this device and never leave it.", h("a.btn.primary", { href: "#/" }, "Find something to play")));
      return;
    }
    const s = aggregate(list);
    const playTrack = (x) => { const t = x.t; if (t.kind === "radio") P.setQueue([t.station ? stationTrack(t.station) : t], 0, { keepOrder: true }); else P.setQueue([t], 0); };
    const link = (x, text) => { const href = hrefFor(x.t); return href ? h("a.grow.ellipsis", { href }, text) : h("span.grow.ellipsis", text); };
    const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString(undefined, { month: "narrow" }));
    page.append(
      h("div.stat-cards",
        h("div.card.stat", h("strong", hrs(s.total)), h("span.muted.small", "listened")),
        h("div.card.stat", h("strong", fmt.num(list.filter((p) => !p.cont).length)), h("span.muted.small", "plays")),
        h("div.card.stat", h("strong", fmt.num(s.artists.length)), h("span.muted.small", "artists")),
        h("div.card.stat", h("strong", fmt.num(s.days)), h("span.muted.small", "days with music"))),
      s.artists[0] || s.stations[0] ? h("div.card.review-hero",
        artBox(s.artists[0] ? s.artists[0].t : s.stations[0].t, "thumb.xl"),
        h("div.grow", h("p.eyebrow", s.artists[0] ? "Top artist" : "Top station"), h("h2", s.artists[0] ? s.artists[0].label : s.stations[0].label),
          h("p.muted", `${hrs((s.artists[0] || s.stations[0]).sec)} together` + (s.tracks[0] ? ` · favourite song: “${s.tracks[0].label}”` : "")))) : null,
      h("div.stats-grid",
        section("Top artists", null, topList(s.artists, (x) => h("a.grow.ellipsis", { href: "#/artist/" + encodeURIComponent(x.label) }, x.label))),
        section("Top songs", null, topList(s.tracks, (x) => h("button.linkish.grow.ellipsis.plain", { type: "button", onclick: () => playTrack(x) }, x.label, h("span.muted", " · " + (x.t.artist || ""))))),
        s.stations.length ? section("Top stations", null, topList(s.stations, (x) => h("button.linkish.grow.ellipsis.plain", { type: "button", onclick: () => playTrack(x) }, x.label))) : null,
        s.podcasts.length ? section("Top podcasts", null, topList(s.podcasts, (x) => link(x, x.label))) : null,
        s.books.length ? section("Audiobooks", null, topList(s.books, (x) => link(x, x.label))) : null,
        section("What you listen to", null, topList(s.kinds, (x) => h("span.grow", x.label)))),
      year !== "all" ? section("By month", null, bars(s.months, MONTHS, "Listening time by month")) : null,
      section("By time of day", null, bars(s.hours, s.hours.map((_, i) => (i % 6 === 0 ? String(i) : "")), "Listening time by hour of day")),
      skipsOn() && topSkipped(1).length ? section("Most skipped", null, h("ol.toplist", topSkipped(10).map((x, i) => h("li", h("span.rank", String(i + 1)),
        h("button.linkish.grow.ellipsis.plain", { type: "button", onclick: () => P.setQueue([x.t], 0) }, x.t.title || "Untitled", h("span.muted", " · " + (x.t.artist || ""))),
        h("span.muted.small", plural(x.n, "skip"))))),
        h("p.muted.small", h("a", { href: "#/smart/skipped" }, "All often-skipped songs"), " · ", h("button.linkish", { type: "button", onclick: async () => { if (await confirmDialog("Forget skips?", "Skip counts start over. Nothing else changes.", "Forget", true)) { resetSkips(); go("#/stats?r=" + Date.now()); } } }, "Forget skips"))) : null,
      h("p.muted.small.foot", "Stats are computed from your play history on this device only. ",
        h("button.linkish", { type: "button", onclick: (e) => menu(e, [
          { label: "Export as CSV (spreadsheets)", icon: "download", onclick: () => exportListeningLog("csv", year) },
          { label: "Export as JSON", icon: "download", onclick: () => exportListeningLog("json", year) }]) }, "Export listening history"), " · ", h("button.linkish", { type: "button", onclick: clearAll }, "Clear play history"), " · ",
        h("button.linkish", { type: "button", onclick: resetCounts }, "Reset play counts only")));
  })();
  return page;
}

async function resetCounts() {
  if (!(await confirmDialog("Reset all play counts?", "Every song starts again at 0 plays (for “Most played” sorting and smart playlists). Your listening time and stats are kept.", "Reset", true))) return;
  resetAllPlayCounts();
  toast("Play counts reset.");
}
async function clearAll() {
  if (!(await confirmDialog("Clear play history?", "Your stats, play counts and smart playlists based on them start over.", "Clear", true))) return;
  await db.clear("plays"); cache = null;
  toast("Play history cleared.");
  go("#/stats?r=" + Date.now());
}

/* ------------------------------------------------------------- history */
export function historyPage() {
  const page = h("div.page.history-page");
  const render = async () => {
    const all = (await plays()).slice().reverse().slice(0, 1500);
    clear(page).append(h("div.page-head", h("h1", "Play history"), h("a.btn.ghost.sm", { href: "#/stats" }, h("span", { html: icon("equalizer"), style: "display:contents" }), "Stats")));
    if (!all.length) { page.append(emptyState("history", "Nothing played yet", "Everything you listen to for a few seconds shows up here, newest first. It stays on this device.", h("a.btn.primary", { href: "#/radio" }, "Try live radio"), h("a.btn", { href: "#/discover" }, "Discover free music"))); return; }
    // Group by day, collapse repeats of the same track in a row.
    const groups = new Map();
    let prev = null;
    for (const p of all) {
      if (prev && prev.t.id === p.t.id && prev.at - p.at < 3600e3) { prev.sec += p.sec; continue; }
      const day = new Date(p.at).toDateString();
      if (!groups.has(day)) groups.set(day, []);
      const x = { ...p };
      groups.get(day).push(x); prev = x;
    }
    const today = new Date().toDateString(), yest = new Date(Date.now() - 86400e3).toDateString();
    for (const [day, items] of groups) {
      const tracks = items.map((x) => x.t.kind === "radio" && x.t.station ? stationTrack(x.t.station) : x.t);
      page.append(section(day === today ? "Today" : day === yest ? "Yesterday" : new Date(day).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" }), null,
        trackList(tracks, { onPlay: (t, i) => P.setQueue(tracks, i, { keepOrder: true }), sub: undefined })));
    }
  };
  page.append(skeletonRows(8));
  render();
  onWhile(page, "listen", () => setTimeout(() => { cache = null; }, 100));
  return page;
}
