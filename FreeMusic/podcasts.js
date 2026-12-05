// Podcasts: search and top charts from the free, keyless, CORS-enabled
// iTunes Search API; episodes from the show's RSS feed when its host allows
// browsers to read it, otherwise from iTunes' episode lookup (up to 200 most
// recent). Subscriptions, new-episode badges, resume, per-show intro/outro
// skipping, OPML import/export, offline downloads (and auto-download of the
// newest episodes per show), and Podcasting 2.0 transcripts (podcast:transcript).
import { h, icon, iconBtn, clear, debounce, menu, dialog, toast, fmt, fetchJSON, cached, shareOrCopy, promptDialog, setBadge, downloadBlob, pickFiles, confirmDialog } from "../core/core.js";
import * as P from "./player.js";
import { store, emit, onWhile, hashStr, plural, positions, podPrefs, history as hist } from "./store.js";
import { chaptersFromNotes, findTimestamps } from "./chapterparse.js";
import { nearCountry } from "./sources.js";
import { hideAdult } from "../core/clean.js";
import { tile, emptyState, errorState, skeletonRows, skeletonTiles, loadInto, section, btn, artBox, friendly, go, trackMenu } from "./ui.js";
import { download, isDownloaded, isQueued, downloadProgress, removeDownloads } from "./offline.js";
import { cleanSubs, httpUrl, autoDlKey, autoDlKeys, planAutoDownloads, subsFromOutlines, readTextCapped, MAX_FEED_BYTES, MAX_FEED_ITEMS, MAX_OPML_BYTES } from "./safety.js";
import { acks } from "./deviceacks.js";
import { fyydSearchUrl, fyydShowUrl, fyydEpisodesUrl, parseFyydSearch, parseFyydEpisodes, fyydShow, isFyydId, mergePodcasts } from "./extsources.js";

/* =============================================================== sources */
const country = () => (store.get("country", "") || nearCountry() || "us").toLowerCase();
const big = (u) => String(u || "").replace(/\/\d+x\d+bb\.(jpg|png)$/, "/600x600bb.$1");

const fromItunes = (r) => ({
  id: String(r.collectionId), title: r.collectionName || r.trackName || "Podcast", author: r.artistName || "",
  art: r.artworkUrl600 || big(r.artworkUrl100) || "", feed: r.feedUrl || "", genre: r.primaryGenreName || "",
  count: r.trackCount || 0, latest: Date.parse(r.releaseDate) || 0,
});
async function itunesSearch(term) {
  const p = new URLSearchParams({ media: "podcast", entity: "podcast", term, limit: 40, country: country() });
  const j = await cached("pod.s." + p, 30 * 60e3, () => fetchJSON("https://itunes.apple.com/search?" + p, { timeout: 15000 }));
  return hideAdult((j.results || []).filter((r) => r.collectionId)).map(fromItunes);
}
// fyyd: a second free directory (no key, CORS). Its shows get ids "y:<id>" and are labelled "fyyd".
const fyydSearch = (term) => cached("pod.y." + term, 30 * 60e3, () => fetchJSON(fyydSearchUrl(term), { timeout: 9000, retries: 0 })).then(parseFyydSearch);
// Apple's directory first, then fyyd's extra shows; either one failing just leaves the other.
export async function searchPodcasts(term) {
  const [a, y] = await Promise.allSettled([itunesSearch(term), fyydSearch(term)]);
  if (a.status === "rejected" && y.status === "rejected") throw a.reason;
  return mergePodcasts(a.status === "fulfilled" ? a.value : [], y.status === "fulfilled" ? y.value : []);
}
// Apple's top-podcast chart (genre ids from Apple's podcast categories).
export const GENRES = [["", "All"], ["1489", "News"], ["1303", "Comedy"], ["1488", "True crime"], ["1324", "Society"], ["1321", "Business"], ["1545", "Sports"],
  ["1487", "History"], ["1533", "Science"], ["1318", "Technology"], ["1304", "Education"], ["1512", "Health"], ["1309", "TV & film"], ["1310", "Music"],
  ["1305", "Kids & family"], ["1483", "Fiction"], ["1301", "Arts"], ["1314", "Religion"], ["1502", "Leisure"]];
export async function topPodcasts(genre = "", cc = country()) {
  const url = `https://itunes.apple.com/${cc}/rss/toppodcasts/limit=50${genre ? "/genre=" + genre : ""}/json`;
  const j = await cached("pod.top." + cc + genre, 3 * 3600e3, () => fetchJSON(url, { timeout: 15000 }));
  const entries = [].concat((j.feed && j.feed.entry) || []);
  return entries.map((e) => ({
    id: e.id && e.id.attributes && e.id.attributes["im:id"], title: (e["im:name"] || {}).label || "", author: (e["im:artist"] || {}).label || "",
    art: big([].concat(e["im:image"] || []).pop()?.label || ""), genre: ((e.category || {}).attributes || {}).label || "",
  })).filter((x) => x.id);
}
export async function lookupPodcast(id) {
  if (String(id).startsWith("f:")) return subs.get(id) || null;
  if (isFyydId(id)) {
    const j = await cached("pod.yl." + id, 6 * 3600e3, () => fetchJSON(fyydShowUrl(String(id).slice(2)), { timeout: 12000, retries: 0 }));
    return fyydShow(j && j.data) || subs.get(id) || null;
  }
  const j = await cached("pod.l." + id, 6 * 3600e3, () => fetchJSON("https://itunes.apple.com/lookup?id=" + encodeURIComponent(id), { timeout: 15000 }));
  const r = (j.results || [])[0];
  return r ? fromItunes(r) : null;
}

// Episodes newest first: [{ guid, title, src, pubDate, duration, desc, art }]
const epCache = new Map();
export async function episodes(pod, { force } = {}) {
  const hit = epCache.get(pod.id);
  if (hit && !force && Date.now() - hit.at < 20 * 60e3) return hit.eps;
  let eps = null, err;
  if (pod.feed) { try { eps = await feedEpisodes(pod); } catch (e) { err = e; } }
  if (!eps && isFyydId(pod.id)) { try { eps = parseFyydEpisodes(await fetchJSON(fyydEpisodesUrl(String(pod.id).slice(2)), { timeout: 15000, retries: 0 })); if (!eps.length) eps = null; } catch (e) { err = e; } }
  if (!eps && !String(pod.id).startsWith("f:") && !isFyydId(pod.id)) { try { eps = await itunesEpisodes(pod); } catch (e) { err = e; } }
  if (!eps) throw err || new Error("Couldn't load episodes.");
  eps.sort((a, b) => b.pubDate - a.pubDate);
  epCache.set(pod.id, { at: Date.now(), eps });
  return eps;
}
// Show notes are HTML from the feed: they're shown as plain text (never as
// markup), without the contents of <script> / <style> blocks.
const strip = (s) => String(s || "").replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "").replace(/<br\s*\/?>|<\/p>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/\n{3,}/g, "\n\n").trim();
// Show-notes timelines ("00:00 Intro, 12:30 Interview") become chapters.
const notesChapters = (raw) => { const c = chaptersFromNotes(strip(raw)); return c.length ? c.slice(0, 100) : undefined; };
// Show notes with every timestamp as a button that plays the episode from there.
function notesNode(text, onSeek) {
  const p = h("p.pre");
  let at = 0;
  for (const ts of findTimestamps(text, { max: 200 })) {
    if (ts.index > at) p.append(text.slice(at, ts.index));
    p.append(h("button.linkish.ts-link", { type: "button", title: "Play from " + ts.text, onclick: (e) => { e.preventDefault(); onSeek(ts.sec); } }, ts.text));
    at = ts.index + ts.length;
  }
  if (at < text.length) p.append(text.slice(at));
  return p;
}
const parseDur = (v) => { v = String(v || "").trim(); if (!v) return 0; if (v.includes(":")) return v.split(":").reduce((a, x) => a * 60 + (+x || 0), 0); return +v || 0; };
async function feedEpisodes(pod) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  let xml;
  if (!httpUrl(pod.feed)) throw new Error("That feed address isn't a web address.");
  try {
    const r = await fetch(pod.feed, { signal: ctl.signal });
    if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { status: r.status });
    // A feed that never ends (or is far bigger than any real one) is cut off.
    xml = await readTextCapped(r, MAX_FEED_BYTES);
  } finally { clearTimeout(timer); }
  // Document type declarations are where XML entity tricks live; podcast feeds don't use them.
  if (/<!DOCTYPE[^>]*\[/i.test(xml.slice(0, 4096))) throw new Error("That feed isn't valid RSS.");
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  if (doc.querySelector("parsererror")) throw new Error("That feed isn't valid RSS.");
  const tx = (el, name, max = 40000) => { const n = el.getElementsByTagName(name)[0]; return n ? n.textContent.slice(0, max).trim() : ""; };
  const ch = doc.getElementsByTagName("channel")[0];
  if (ch) {
    // Fill in show details (useful for feeds added by URL).
    if (!pod.title || pod.title === "Podcast") pod.title = tx(ch, "title", 300) || pod.title;
    if (!pod.author) pod.author = tx(ch, "itunes:author", 300);
    const im = ch.getElementsByTagName("itunes:image")[0];
    if (!pod.art) pod.art = httpUrl((im && im.getAttribute("href")) || tx(ch.getElementsByTagName("image")[0] || ch, "url"));
    if (!pod.desc) pod.desc = strip(tx(ch, "itunes:summary", 20000) || tx(ch, "description", 20000)).slice(0, 1500);
  }
  const out = [];
  for (const it of doc.getElementsByTagName("item")) {
    const enc = it.getElementsByTagName("enclosure")[0];
    // Only web addresses play or download (no javascript:, data:, blob:, file: ...).
    const src = enc && httpUrl(enc.getAttribute("url"));
    if (!src || (enc.getAttribute("type") || "audio").startsWith("video")) continue;
    const im = it.getElementsByTagName("itunes:image")[0];
    // Chapter marks: Podlove Simple Chapters inline, or a Podcasting 2.0 chapters JSON link.
    const psc = [...it.getElementsByTagName("psc:chapter")].map((c) => ({ t: parseDur(String(c.getAttribute("start") || "").split(".")[0]) + (+(String(c.getAttribute("start") || "").split(".")[1] || 0) / 1000 || 0), title: (c.getAttribute("title") || "").slice(0, 120) })).filter((c) => c.title).slice(0, 100);
    const pc = it.getElementsByTagName("podcast:chapters")[0];
    // Transcripts: prefer timed formats (JSON, WebVTT, SRT) over HTML / plain text.
    const trs = [...it.getElementsByTagName("podcast:transcript")].map((x) => ({ url: x.getAttribute("url") || "", type: (x.getAttribute("type") || "").toLowerCase() })).filter((x) => /^https:\/\//.test(x.url));
    const rank = (x) => (/json/.test(x.type) ? 0 : /vtt/.test(x.type) ? 1 : /srt|subrip/.test(x.type) ? 2 : /html/.test(x.type) ? 3 : 4);
    const tr = trs.sort((a, b) => rank(a) - rank(b))[0];
    out.push({
      transcript: tr || undefined,
      chapters: psc.length ? psc : !pc ? notesChapters(tx(it, "itunes:summary") || tx(it, "description") || tx(it, "content:encoded")) : undefined, chaptersUrl: pc ? httpUrl(pc.getAttribute("url")) || undefined : undefined,
      guid: tx(it, "guid", 500) || src, title: tx(it, "title", 300) || "Episode", src, pubDate: Date.parse(tx(it, "pubDate", 80)) || 0,
      duration: parseDur(tx(it, "itunes:duration", 40)), desc: strip(tx(it, "itunes:summary", 40000) || tx(it, "description", 40000) || tx(it, "content:encoded", 40000)).slice(0, 2000),
      art: im ? httpUrl(im.getAttribute("href")) : "",
    });
    if (out.length >= MAX_FEED_ITEMS) break;
  }
  if (!out.length) throw new Error("This feed has no audio episodes.");
  return out;
}
async function itunesEpisodes(pod) {
  const j = await fetchJSON(`https://itunes.apple.com/lookup?id=${encodeURIComponent(pod.id)}&entity=podcastEpisode&limit=200&country=${country()}`, { timeout: 20000 });
  const res = j.results || [];
  const show = res.find((r) => r.kind === "podcast" || r.wrapperType === "track" && !r.episodeUrl);
  if (show && !pod.feed) pod.feed = show.feedUrl || "";
  return res.filter((r) => httpUrl(r.episodeUrl)).map((r) => ({
    guid: r.episodeGuid || r.episodeUrl, title: r.trackName || "Episode", src: r.episodeUrl, pubDate: Date.parse(r.releaseDate) || 0,
    duration: (r.trackTimeMillis || 0) / 1000, desc: strip(r.description || r.shortDescription || "").slice(0, 2000), art: r.artworkUrl600 || "",
  }));
}
// An episode as a playable track.
export const episodeTrack = (pod, e) => ({
  id: "e:" + hashStr(pod.id + "|" + e.guid), kind: "podcast", podId: pod.id, guid: e.guid, title: e.title, artist: pod.title, album: pod.title,
  art: e.art || pod.art, src: e.src, duration: e.duration || 0, pubDate: e.pubDate,
  ...(e.chapters ? { chapters: e.chapters } : {}), ...(e.chaptersUrl ? { chaptersUrl: e.chaptersUrl } : {}), ...(e.transcript ? { transcript: e.transcript } : {}),
});

/* ========================================================= subscriptions */
// store "podSubs": [{ id, title, author, art, feed, added, lastSeen, latest, checked, newCount, recent: [tracks], autoDl }]
// The stored list may come from a restored backup, so it's checked when read
// (safety.js cleanSubs: http(s) feeds, sane sizes, menu-only auto-download counts).
let subsCache = null;
store.on("podSubs", () => { subsCache = null; });
export const subs = {
  all: () => (subsCache || (subsCache = cleanSubs(store.get("podSubs", [])))).map((s) => ({ ...s })),
  get: (id) => subs.all().find((s) => s.id === id) || null,
  has: (id) => subs.all().some((s) => s.id === id),
  save(list) { subsCache = null; store.set("podSubs", cleanSubs(list)); subsCache = null; emit("podsubs"); updateBadge(); },
  patch(id, p) { subs.save(subs.all().map((s) => (s.id === id ? { ...s, ...p } : s))); },
};
export async function subscribe(pod) {
  if (subs.has(pod.id)) return;
  let latest = pod.latest || 0, recent = [];
  try { const eps = await episodes(pod); latest = eps[0] ? eps[0].pubDate : latest; recent = eps.slice(0, 3).map((e) => episodeTrack(pod, e)); } catch {}
  const s = { id: pod.id, title: pod.title, author: pod.author || "", art: pod.art || "", feed: pod.feed || "", added: Date.now(), lastSeen: latest, latest, checked: Date.now(), newCount: 0, recent };
  subs.save([s, ...subs.all()]);
  toast(`Subscribed to "${pod.title}".`);
}
export function unsubscribe(id) {
  const s = subs.get(id);
  subs.save(subs.all().filter((x) => x.id !== id));
  if (s) toast(`Unsubscribed from "${s.title}".`);
}
export function updateBadge() {
  const n = subs.all().reduce((a, s) => a + (s.newCount || 0), 0);
  setBadge(n);
  return n;
}
function markSeen(id) {
  const s = subs.get(id);
  if (s && (s.newCount || s.lastSeen < s.latest)) subs.patch(id, { newCount: 0, lastSeen: s.latest });
}
// Auto-download needs this device's go-ahead per show (deviceacks.js): given by
// opening the Podcasts pages or changing the setting here, never by a backup.
export const ackAutoDownloads = () => acks.set("pod", autoDlKeys(subs.all()));
// Check subscriptions for new episodes (on open, at most every 3 hours each).
export async function refreshSubs({ force } = {}) {
  if (navigator.onLine === false) return updateBadge();
  await acks.ready;
  if (acks.legacy) await ackAutoDownloads(); // settings from before this check count as agreed
  const list = subs.all();
  let changed = false;
  const rows = [];
  for (const s of list.slice(0, 40)) {
    if (!force && Date.now() - (s.checked || 0) < 3 * 3600e3) continue;
    try {
      const eps = await episodes(s, { force: true });
      s.checked = Date.now();
      s.latest = eps[0] ? eps[0].pubDate : s.latest;
      s.newCount = Math.min(99, eps.filter((e) => e.pubDate > (s.lastSeen || 0)).length);
      s.recent = eps.slice(0, 3).map((e) => episodeTrack(s, e));
      changed = true;
      // Auto-download: keep the newest N unplayed episodes on this device.
      if (s.autoDl > 0) rows.push({ sub: s, tracks: eps.slice(0, s.autoDl).map((e) => episodeTrack(s, e)).filter((t) => !isDownloaded(t.id) && !isQueued(t.id) && !(positions.get(t.id) || {}).done) });
    } catch {}
  }
  // Only shows this device agreed to, and a few episodes per check in all.
  const want = planAutoDownloads(rows, acks.list("pod"));
  if (want.length) download(want, { quiet: true });
  const held = rows.filter((r) => r.tracks.length && !want.some((t) => t.podId === r.sub.id) && !acks.has("pod", autoDlKey(r.sub))).length;
  if (held && !location.hash.startsWith("#/podcast")) toast(`Automatic downloads for ${plural(held, "show")} wait until you open Podcasts.`, { id: "pod-autodl-held", ms: 8000, action: "Podcasts", onAction: () => go("#/podcasts") });
  if (changed) { const fresh = subs.all(); subs.save(fresh.map((x) => list.find((y) => y.id === x.id) || x)); }
  return updateBadge();
}

/* ------------------------------------------------------------------ OPML */
function exportOPML() {
  const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const body = subs.all().filter((s) => s.feed).map((s) => `    <outline type="rss" text="${esc(s.title)}" title="${esc(s.title)}" xmlUrl="${esc(s.feed)}"${/^\d+$/.test(s.id) ? ` itunesId="${s.id}"` : ""}/>`).join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>FreeMusic podcasts</title></head>\n  <body>\n${body}\n  </body>\n</opml>\n`;
  downloadBlob(new Blob([xml], { type: "text/x-opml" }), "freemusic-podcasts.opml");
}
async function importOPML() {
  const [f] = await pickFiles({ accept: ".opml,.xml,text/xml,text/x-opml", multiple: false });
  if (!f) return;
  if (f.size > MAX_OPML_BYTES) { toast("That file is too big to be a subscription list."); return; }
  const xml = await f.text();
  if (/<!DOCTYPE[^>]*\[/i.test(xml.slice(0, 4096))) { toast("No podcasts found in that file."); return; }
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const outs = [...doc.querySelectorAll("outline[xmlUrl]")];
  if (!outs.length) { toast("No podcasts found in that file."); return; }
  // http(s) feeds only, no duplicates, at most MAX_SUBS (safety.js).
  const add = subsFromOutlines(outs.map((o) => ({ xmlUrl: o.getAttribute("xmlUrl"), title: o.getAttribute("title"), text: o.getAttribute("text"), itunesId: o.getAttribute("itunesId") })),
    { have: subs.all().map((s) => s.feed), hash: hashStr }).filter((s) => !subs.has(s.id));
  subs.save([...add, ...subs.all()]);
  toast(add.length ? `Imported ${plural(add.length, "podcast")}.` : "You're already subscribed to all of those.");
  refreshSubs();
}
async function addByURL() {
  const url = await promptDialog("Add a podcast by RSS feed", { label: "Feed address", placeholder: "https://example.com/feed.xml", okLabel: "Add", type: "url" });
  if (!url || !httpUrl(url)) return;
  const pod = { id: "f:" + hashStr(url.trim()), title: "", author: "", art: "", feed: url.trim() };
  try {
    await feedEpisodes(pod);
    await subscribe(pod);
    go("#/podcast/" + encodeURIComponent(pod.id));
  } catch (e) {
    toast(e instanceof TypeError ? "That feed's host doesn't let web apps read it. Search for the show by name instead." : "Couldn't read that feed: " + friendly(e), { ms: 6000 });
  }
}

/* ================================================================= pages */
const shareURL = (hash) => location.origin + location.pathname + hash;
const podTile = (p) => tile({ href: "#/podcast/" + encodeURIComponent(p.id), title: p.title, sub: p.newCount ? `${p.newCount} new` : [p.author, p.via].filter(Boolean).join(" · "), art: p.art, cls: p.newCount ? "has-new" : "" });

export function podcastsPage(query) {
  const input = h("input.input", { type: "search", value: query.q || "", placeholder: "Search podcasts", "aria-label": "Search podcasts", autocomplete: "off", enterkeyhint: "search" });
  const results = h("div");
  const mine = h("div"), fresh = h("div"), cont = h("div"), top = h("div");
  let genre = store.get("podGenre", "");
  const page = h("div.page.podcasts-page",
    h("div.page-head", h("h1", "Podcasts"),
      iconBtn("more", "Podcast options", (e) => menu(e, [
        { label: "Check for new episodes", icon: "history", onclick: async () => { toast("Checking…", { ms: 1200 }); const n = await refreshSubs({ force: true }); toast(n ? `${plural(n, "new episode")}.` : "No new episodes."); } },
        { label: "Add by RSS feed address…", icon: "link", onclick: addByURL },
        "-",
        { label: "Import subscriptions (OPML)…", icon: "upload", onclick: importOPML },
        { label: "Export subscriptions (OPML)", icon: "download", onclick: exportOPML },
      ]))),
    h("form.search", { role: "search", html: icon("search"), onsubmit: (e) => { e.preventDefault(); run(); } }, input),
    results, cont, mine, fresh, top);

  const run = async () => {
    const q = input.value.trim();
    history.replaceState(null, "", "#/podcasts" + (q ? "?q=" + encodeURIComponent(q) : ""));
    if (q.length < 2) { clear(results); return; }
    const box = h("div");
    clear(results).append(section(`Podcasts matching "${q}"`, null, box));
    loadInto(box, skeletonTiles(8), async () => {
      const list = await searchPodcasts(q);
      return list.length ? h("div.grid", list.map(podTile)) : emptyState("podcast", "No podcasts found", "Try another name or topic.");
    }, "podcasts");
  };
  input.addEventListener("input", debounce(run, 400));
  if (query.q) run();

  const drawMine = () => {
    const list = subs.all();
    clear(mine).append(list.length ? section("Your podcasts", null, h("div.shelf", list.map(podTile)))
      : h("div.card.cta", h("div.grow", h("h3", "Follow your favourite shows"), h("p.muted", "Search for a podcast and tap Subscribe. New episodes show up here, and on the app icon when FreeMusic is installed.")),
        btn("upload", "Import OPML", importOPML, "ghost sm")));
    const recent = list.flatMap((s) => (s.recent || []).map((t) => ({ ...t, _new: t.pubDate > (s.lastSeen || 0) || s.newCount > 0 }))).sort((a, b) => (b.pubDate || 0) - (a.pubDate || 0)).slice(0, 12);
    clear(fresh).append(recent.length ? section("Latest episodes", null, episodeList(recent)) : "");
  };
  const drawCont = () => {
    const list = hist.tracks().filter((t) => t.kind === "podcast" && positions.resumeAt(t.id)).slice(0, 6);
    clear(cont).append(list.length ? section("Continue listening", null, episodeList(list)) : "");
  };
  const drawTop = () => {
    const chips = h("div.chips", GENRES.map(([k, l]) => h("button.chip" + (k === genre ? ".on" : ""), { type: "button", onclick: () => { genre = k; store.set("podGenre", k); drawTop(); } }, l)));
    const box = h("div");
    clear(top).append(section("Top podcasts", null, chips, box));
    if (navigator.onLine === false) { box.append(errorState(null, null, "top podcasts")); return; }
    loadInto(box, skeletonTiles(12), async () => {
      const list = await topPodcasts(genre);
      return list.length ? h("div.grid", list.map(podTile)) : emptyState("podcast", "No chart for this country", "");
    }, "top podcasts");
  };
  drawCont(); drawMine(); drawTop();
  ackAutoDownloads(); // you've seen your subscriptions on this device: their auto-downloads may run
  onWhile(page, "podsubs", drawMine);
  onWhile(page, "positions", drawCont);
  return page;
}

// Episode rows: real buttons for play / download / menu (remote friendly).
function episodeRow(t, { pod, desc, onPlay } = {}) {
  const pos = positions.get(t.id);
  const done = pos && pos.done;
  const left = pos && !done && pos.p > 10 && t.duration ? t.duration - pos.p : 0;
  const dlBtn = iconBtn("download", "Download for offline", (e) => { e.stopPropagation(); download([t]); });
  const syncDl = () => {
    const d = isDownloaded(t.id), q = isQueued(t.id);
    dlBtn.innerHTML = icon(d ? "check" : "download");
    dlBtn.classList.toggle("on", d);
    const p = downloadProgress(t.id);
    dlBtn.title = d ? "Downloaded (tap to remove)" : q ? `Downloading… ${p ? Math.round(p * 100) + "%" : ""}` : "Download for offline";
    dlBtn.setAttribute("aria-label", dlBtn.title);
    dlBtn.classList.toggle("busy", q);
    dlBtn.onclick = (e) => { e.stopPropagation(); if (d) removeDownloads([t.id]).then(() => toast("Download removed.")); else if (!q) download([t]); };
  };
  syncDl();
  const play = onPlay || (() => P.setQueue([t], 0, { keepOrder: true }));
  const sub = [t.pubDate ? new Date(t.pubDate).toLocaleDateString(undefined, { month: "short", day: "numeric", year: new Date(t.pubDate).getFullYear() === new Date().getFullYear() ? undefined : "numeric" }) : "",
    done ? "Played" : left ? `${fmt.duration(left)} left` : t.duration ? fmt.duration(t.duration) : "", pod ? "" : t.album].filter(Boolean).join(" · ");
  const row = h("div.item.episode" + (done ? ".done" : "") + (t._new ? ".new" : ""), { dataset: { tid: t.id } },
    pod ? null : artBox(t),
    h("div.meta",
      h("button.ep-title", { type: "button", onclick: play, title: "Play " + t.title }, t.title),
      h("div.sub", t._new ? h("span.badge.new-badge", "New") : null, sub),
      left && pos.d ? h("div.mini-progress.ep-progress", h("i", { style: { width: Math.min(100, (pos.p / pos.d) * 100) + "%" } })) : null,
      desc ? h("details.ep-desc", h("summary", "Show notes"), notesNode(desc, (sec) => { const c = P.player.current; if (c && c.id === t.id) P.seek(sec); else P.setQueue([t], 0, { keepOrder: true, at: sec }); })) : null),
    iconBtn("play", "Play " + t.title, (e) => { e.stopPropagation(); play(); }, "ep-play"),
    dlBtn,
    iconBtn("more", "More options for " + t.title, (e) => { e.stopPropagation(); trackMenu(e, t, { extra: [
      { label: done ? "Mark as unplayed" : "Mark as played", icon: "check", onclick: () => { positions.markDone(t.id, !done); } },
      t.transcript ? { label: "Transcript", icon: "subtitles", onclick: () => import("./transcripts.js").then((m) => m.transcriptSheet(t)) } : null,
      { label: "Share episode", icon: "share", onclick: () => shareOrCopy({ title: t.title, text: `${t.title} · ${t.album}`, url: shareURL(`#/podcast/${encodeURIComponent(t.podId)}?ep=${encodeURIComponent(t.guid || "")}`) }) },
    ] }); }));
  const c = P.player.current;
  if (c && c.id === t.id) row.classList.add("playing");
  onWhile(row, "downloads", syncDl);
  onWhile(row, "dlprogress", (d) => { if (d.id === t.id) syncDl(); });
  return row;
}
function episodeList(tracks, opts = {}) {
  return h("div.list.episodes", tracks.map((t, i) => episodeRow(t, { ...opts, desc: opts.descs ? opts.descs[i] : "", onPlay: opts.onPlayAt ? () => opts.onPlayAt(i) : undefined })));
}

export function podcastPage({ id }, query) {
  const page = h("div.page.podcast-page");
  loadInto(page, h("div", h("div.hero", h("div.hero-art.skeleton"), h("div.hero-meta", h("div.skeleton.line", { style: { width: "40%", height: "28px" } }))), skeletonRows(8)), async () => {
    const pod = subs.get(id) || await lookupPodcast(id);
    if (subs.has(id)) ackAutoDownloads();
    if (!pod) throw Object.assign(new Error("Podcast not found"), { status: 404 });
    const eps = await episodes(pod);
    markSeen(id);
    let order = store.get("podOrder", {})[id] || "new";
    let shown = 60;
    const listBox = h("div");
    const subBtn = h("button.btn", { type: "button" });
    const syncSub = () => { const on = subs.has(id); subBtn.className = "btn " + (on ? "ghost" : "primary"); subBtn.innerHTML = icon(on ? "check" : "add") + `<span>${on ? "Subscribed" : "Subscribe"}</span>`; subBtn.setAttribute("aria-pressed", String(on)); };
    subBtn.onclick = () => (subs.has(id) ? unsubscribe(id) : subscribe(pod));
    syncSub();
    const drawList = () => {
      const list = order === "old" ? eps.slice().reverse() : eps;
      const tracks = list.slice(0, shown).map((e) => episodeTrack(pod, e));
      // Oldest-first (serial shows) queues the following episodes too.
      const onPlayAt = (i) => (order === "old" ? P.setQueue(tracks.slice(i), 0, { keepOrder: true }) : P.setQueue([tracks[i]], 0, { keepOrder: true }));
      clear(listBox).append(
        h("div.row.wrap.toolbar", h("span.muted.small.grow", plural(eps.length, "episode")),
          h("div.chips", [["new", "Newest first"], ["old", "Oldest first"]].map(([k, l]) => h("button.chip" + (order === k ? ".on" : ""), { type: "button", onclick: () => { order = k; store.update("podOrder", {}, (m) => ({ ...m, [id]: k })); drawList(); } }, l)))),
        episodeList(tracks, { pod, descs: list.slice(0, shown).map((e) => e.desc), onPlayAt }),
        list.length > shown ? h("button.btn.ghost.block", { type: "button", onclick: () => { shown += 100; drawList(); } }, "Show more episodes") : null);
      if (query.ep) {
        const t = tracks.find((x) => x.guid === query.ep);
        const row = t && listBox.querySelector(`[data-tid="${CSS.escape(t.id)}"]`);
        if (row) { row.classList.add("highlight"); requestAnimationFrame(() => row.scrollIntoView({ block: "center" })); }
      }
    };
    drawList();
    onWhile(page, "podsubs", syncSub);
    onWhile(page, "positions", drawList);
    const latest = eps[0] && episodeTrack(pod, eps[0]);
    const sharedEp = query.ep && eps.find((e) => e.guid === query.ep);
    return h("div",
      h("a.back-link", { href: "#/podcasts" }, h("span", { html: icon("back"), style: "display:contents" }), "Podcasts"),
      h("div.hero",
        artBox({ title: pod.title, art: pod.art }, "hero-art"),
        h("div.hero-meta",
          h("p.eyebrow", "Podcast" + (pod.genre ? " · " + pod.genre : "")),
          h("h1", pod.title),
          h("p.muted", pod.author || ""),
          h("div.row.wrap.actions",
            sharedEp ? btn("play", "Play shared episode", () => P.setQueue([episodeTrack(pod, sharedEp)], 0, { keepOrder: true }), "primary")
              : latest ? btn("play", "Play latest", () => P.setQueue([latest], 0, { keepOrder: true }), "primary") : null,
            subBtn,
            iconBtn("tune", "Playback settings for this show", () => podSettings(pod)),
            iconBtn("share", "Share podcast", () => shareOrCopy({ title: pod.title, text: pod.title, url: shareURL("#/podcast/" + encodeURIComponent(pod.id)) })),
            iconBtn("more", "More", (e) => menu(e, [
              { label: "Download the 3 latest episodes", icon: "download", onclick: () => download(eps.slice(0, 3).map((x) => episodeTrack(pod, x))) },
              { label: "Mark all as played", icon: "check", onclick: async () => { if (await confirmDialog("Mark all as played?", "", "Mark played")) { eps.forEach((x) => positions.markDone(episodeTrack(pod, x).id)); } } },
              pod.feed ? { label: "Copy RSS feed address", icon: "link", onclick: () => shareOrCopy({ title: pod.title, url: pod.feed }) } : null,
            ]))))),
      pod.desc ? h("details.desc", h("summary", "About this show"), h("p.pre", pod.desc)) : null,
      listBox);
  }, "this podcast");
  return page;
}

// Per-show playback settings: skip intro / outro.
function podSettings(pod) {
  const p = podPrefs.get(pod.id);
  const opts = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120];
  const sel = (key) => h("select.input", { onchange: (e) => podPrefs.set(pod.id, { [key]: +e.target.value }) },
    opts.map((s) => h("option", { value: s, selected: p[key] === s }, s ? `${s} seconds` : "Don't skip")));
  const sub = subs.get(pod.id);
  const auto = sub ? h("select.input", { onchange: async (e) => { subs.patch(pod.id, { autoDl: +e.target.value }); await ackAutoDownloads(); if (+e.target.value) refreshSubs({ force: true }); } },
    [[0, "Off"], [1, "Newest episode"], [3, "3 newest"], [5, "5 newest"], [10, "10 newest"]].map(([v, l]) => h("option", { value: v, selected: (sub.autoDl || 0) === v }, l))) : null;
  dialog({ title: pod.title, body: h("div.stack",
    h("label.field", h("span", "Skip intro"), sel("intro")),
    h("label.field", h("span", "Skip outro"), sel("outro")),
    auto ? h("label.field", h("span", "Download automatically"), auto) : h("p.muted.small", "Subscribe to download new episodes automatically."),
    h("p.muted.small", "Episodes you've already started resume where you stopped. Playback speed (0.5× to 3×, voices keep their pitch) is in the player."))});
}
