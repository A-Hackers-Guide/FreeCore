// Your own media, media-center style. Pure functions (unit-tested in
// node): TV-episode file-name parsing and grouping, "next up", .nfo and
// sidecar-poster matching, and playlist files (M3U / XSPF) matched to the
// library by file name.

const JUNK = /\b(480p|576p|720p|1080p|2160p|4k|uhd|hdr10?|dv|x26[45]|h\.?26[45]|hevc|avc|aac\d?(\.\d)?|ac3|dts|ddp?5\.1|web-?dl|web-?rip|webrip|bluray|blu-ray|bdrip|brrip|dvdrip|hdtv|proper|repack|internal|multi|subs?)\b.*$/i;
export const baseOf = (path = "") => String(path).split(/[\\/]/).pop();
export const stem = (name = "") => baseOf(name).replace(/\.[^.]+$/, "");

// "The.Show.Name.2019" -> "The Show Name (2019)" (years kept, junk dropped).
export function cleanShowName(s = "") {
  let t = String(s).replace(/[._]+/g, " ").replace(JUNK, "").replace(/\s*[-–—[(]\s*$/, "").replace(/\s+/g, " ").trim();
  const y = t.match(/^(.*?)[\s(]+((?:19|20)\d{2})\)?$/);
  if (y && y[1].trim()) t = `${y[1].trim()} (${y[2]})`;
  return t;
}
const cleanTitle = (s = "") => String(s).replace(/[._]+/g, " ").replace(JUNK, "").replace(/^[\s\-–—:]+|[\s\-–—:]+$/g, "").replace(/\s+/g, " ").trim();
const seasonFolder = (p = "") => { const m = String(p).match(/^(?:season|series|staffel|saison|temporada|s)[\s._-]*(\d{1,3})$/i); return m ? +m[1] : null; };

// Episode info from a file name and its folder path:
// { show, season, episode, episodeEnd, title } or null.
// Understands S01E02, s1e2, S01E02E03, S01E02-03, 1x02, "Season 1/Episode 2",
// "Season 1/02 - Title" and "Show/Season 2/E05".
export function parseEpisode(name = "", folder = "") {
  const file = stem(name);
  const dirs = String(folder || "").split(/[\\/]/).filter(Boolean);
  const last = dirs[dirs.length - 1] || "";
  const folderSeason = seasonFolder(last);
  const showFromFolder = () => cleanShowName(folderSeason != null ? dirs[dirs.length - 2] || "" : last);
  let m = file.match(/^(.*?)[\s._\-[(]*s(\d{1,3})[\s._-]*e(\d{1,4})(?:[\s._-]*(?:e|-)\s*(\d{1,4}))?(.*)$/i);
  if (m) return done(m[1], +m[2], +m[3], m[4] ? +m[4] : null, m[5]);
  m = file.match(/^(.*?)[\s._\-[(]+(\d{1,2})x(\d{2,3})(?:-(\d{2,3}))?(.*)$/i) || file.match(/^()(\d{1,2})x(\d{2,3})(?:-(\d{2,3}))?(.*)$/i);
  if (m) return done(m[1], +m[2], +m[3], m[4] ? +m[4] : null, m[5]);
  m = file.match(/^(.*?)\bseason[\s._-]*(\d{1,3})[\s._-]*(?:episode|ep)[\s._-]*(\d{1,4})(.*)$/i);
  if (m) return done(m[1], +m[2], +m[3], null, m[4]);
  if (folderSeason != null) {
    m = file.match(/^(.*?)\b(?:e|ep|episode)[\s._-]*(\d{1,4})\b(.*)$/i) || file.match(/^()(\d{1,3})(?:\b|[\s._-])(.*)$/);
    if (m) return done(m[1], folderSeason, +m[2], null, m[3]);
  }
  return null;
  function done(showPart, season, episode, episodeEnd, rest) {
    let show = cleanShowName(showPart);
    if (!show || /^\d+$/.test(show)) show = showFromFolder();
    if (!show) return null;
    const title = cleanTitle(rest);
    return { show, season, episode, episodeEnd: episodeEnd && episodeEnd > episode ? episodeEnd : null, title };
  }
}
export const showKey = (show = "") => String(show).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\((19|20)\d{2}\)/, "").replace(/[^a-z0-9]+/g, "");
export const epLabel = (e) => `S${String(e.season).padStart(2, "0")}E${String(e.episode).padStart(2, "0")}` + (e.episodeEnd ? `–E${String(e.episodeEnd).padStart(2, "0")}` : "");

// recs: [{ id, name, folder, ... }] -> [{ key, show, seasons: [{ season, episodes: [{ ...ep, rec }] }], count, latest }]
// Only shows with at least `min` episodes are returned (a lone S01E01 still counts).
export function groupShows(recs = [], { min = 1 } = {}) {
  const shows = new Map();
  for (const rec of recs) {
    const ep = parseEpisode(rec.name || rec.title || "", rec.folder || "");
    if (!ep) continue;
    const key = showKey(ep.show);
    if (!key) continue;
    if (!shows.has(key)) shows.set(key, { key, show: ep.show, eps: [], latest: 0 });
    const s = shows.get(key);
    if (ep.show.length > s.show.length && showKey(ep.show) === key) s.show = ep.show; // prefer the "(2019)" form
    s.eps.push({ ...ep, rec });
    s.latest = Math.max(s.latest, rec.added || 0);
  }
  const out = [];
  for (const s of shows.values()) {
    if (s.eps.length < min) continue;
    const bySeason = new Map();
    for (const e of s.eps.sort(epCmp)) { if (!bySeason.has(e.season)) bySeason.set(e.season, []); bySeason.get(e.season).push(e); }
    out.push({ key: s.key, show: s.show, count: s.eps.length, latest: s.latest, episodes: s.eps,
      seasons: [...bySeason.entries()].sort((a, b) => a[0] - b[0]).map(([season, episodes]) => ({ season, episodes })) });
  }
  return out.sort((a, b) => a.show.localeCompare(b.show, undefined, { numeric: true, sensitivity: "base" }));
}
export const epCmp = (a, b) => (a.season - b.season) || (a.episode - b.episode) || String(a.rec?.name || "").localeCompare(String(b.rec?.name || ""));

// "Next up": the episode after the last one you watched (or the one you're in
// the middle of). state(ep) -> { watched: bool, progress: 0-1, at: ms }.
export function nextUpEpisode(episodes = [], state = () => ({})) {
  if (!episodes.length) return null;
  let lastIdx = -1, lastAt = -1;
  episodes.forEach((e, i) => {
    const st = state(e) || {};
    if ((st.watched || st.progress > 0) && (st.at || 0) >= lastAt) { lastAt = st.at || 0; lastIdx = i; }
  });
  if (lastIdx < 0) return { ep: episodes[0], index: 0, resume: false };
  const st = state(episodes[lastIdx]) || {};
  if (!st.watched && st.progress > 0) return { ep: episodes[lastIdx], index: lastIdx, resume: true };
  for (let i = lastIdx + 1; i < episodes.length; i++) if (!(state(episodes[i]) || {}).watched) return { ep: episodes[i], index: i, resume: false };
  return null; // all caught up
}

/* ------------------------------------------------------- sidecar files */

const IMG = /\.(jpe?g|png|webp)$/i;
// The poster image for a video among the file names in its folder:
// "<video>.jpg", "<video>-poster.jpg", "<video>-thumb.jpg", then folder-wide
// "poster.jpg" / "folder.jpg" / "cover.jpg" (and "season01-poster.jpg").
export function posterFor(videoName, names = [], { season = null } = {}) {
  const base = stem(videoName).toLowerCase();
  const imgs = names.filter((n) => IMG.test(n));
  const by = (fn) => imgs.find((n) => fn(stem(n).toLowerCase()));
  return by((s) => s === base) || by((s) => s === base + "-poster" || s === base + ".poster") || by((s) => s === base + "-thumb" || s === base + "-fanart")
    || (season != null ? by((s) => s === `season${String(season).padStart(2, "0")}-poster` || s === `season${season}-poster`) : null)
    || by((s) => s === "poster") || by((s) => s === "folder") || by((s) => s === "cover") || null;
}
export function nfoFor(videoName, names = []) {
  const base = stem(videoName).toLowerCase();
  const nfos = names.filter((n) => /\.nfo$/i.test(n));
  return nfos.find((n) => stem(n).toLowerCase() === base) || nfos.find((n) => /^(movie|tvshow)\.nfo$/i.test(baseOf(n))) || null;
}

const xmlDecode = (s) => String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, "&").trim();
const tag = (xml, name) => { const m = String(xml).match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i")); return m ? xmlDecode(m[1]) : ""; };
const tags = (xml, name) => [...String(xml).matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "gi"))].map((m) => xmlDecode(m[1])).filter(Boolean);

// Media-center .nfo (movie / episodedetails / tvshow) -> { title, plot, year, rating (MPAA / certification), genres, season, episode, show }
export function parseNFO(text = "") {
  const t = String(text);
  if (!/<(movie|episodedetails|tvshow|musicvideo)\b/i.test(t)) return null;
  const year = (tag(t, "year") || tag(t, "premiered") || tag(t, "aired")).match(/(19|20)\d{2}/);
  const mpaa = tag(t, "mpaa") || tag(t, "certification");
  return {
    title: tag(t, "title"), plot: tag(t, "plot") || tag(t, "outline"), year: year ? year[0] : "",
    rating: mpaa.replace(/^(Rated|US:|USA:)\s*/i, "").split(/[/|]/)[0].trim(),
    genres: tags(t, "genre").slice(0, 6), show: tag(t, "showtitle"),
    season: +tag(t, "season") || null, episode: +tag(t, "episode") || null,
  };
}

/* ------------------------------------------------------- playlist files */

// XSPF (an open playlist format) -> [{ title, location, duration (s) }]
export function parseXSPF(text = "") {
  const out = [];
  for (const m of String(text).matchAll(/<track\b[^>]*>([\s\S]*?)<\/track>/gi)) {
    const loc = tag(m[1], "location");
    if (!loc) continue;
    const dur = +tag(m[1], "duration");
    out.push({ title: tag(m[1], "title"), location: decodeLocation(loc), duration: dur > 0 ? Math.round(dur / 1000) : 0 });
  }
  return out;
}
// Plain / extended M3U of local paths (or URLs) -> [{ title, location, duration }]
export function parseLocalM3U(text = "") {
  const out = [];
  let pending = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const inf = line.match(/^#EXTINF:\s*(-?\d+(?:\.\d+)?)[^,]*,(.*)$/i);
    if (inf) { pending = { duration: Math.max(0, Math.round(+inf[1])), title: inf[2].trim() }; continue; }
    if (line.startsWith("#")) continue;
    out.push({ title: pending ? pending.title : "", location: decodeLocation(line), duration: pending ? pending.duration : 0 });
    pending = null;
  }
  return out;
}
export function decodeLocation(loc = "") {
  let s = String(loc).trim();
  if (/^file:/i.test(s)) { s = s.replace(/^file:\/*/i, ""); try { s = decodeURIComponent(s); } catch {} }
  return s;
}
export function parsePlaylistFile(name = "", text = "") {
  if (/\.xspf$/i.test(name) || /<playlist\b[^>]*xspf/i.test(text)) return parseXSPF(text);
  return parseLocalM3U(text);
}
// Matches playlist entries to library records by file name (then by size-less
// title). Returns { matched: [{ entry, rec }], missing: [entry] }.
export function matchPlaylist(entries = [], recs = []) {
  const byName = new Map();
  const byStem = new Map();
  for (const r of recs) {
    const n = baseOf(r.name || "").toLowerCase();
    if (n && !byName.has(n)) byName.set(n, r);
    const s = stem(r.name || "").toLowerCase();
    if (s && !byStem.has(s)) byStem.set(s, r);
  }
  const matched = [], missing = [];
  for (const e of entries) {
    const n = baseOf(e.location).toLowerCase();
    const r = byName.get(n) || byStem.get(stem(n)) || (e.title ? byStem.get(e.title.toLowerCase()) : null);
    if (r) matched.push({ entry: e, rec: r }); else missing.push(e);
  }
  return { matched, missing };
}
// A library list -> XSPF text (to open the same playlist in other players).
export function toXSPF(title = "FreeVideo playlist", items = []) {
  const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<playlist version="1" xmlns="http://xspf.org/ns/0/">\n  <title>${esc(title)}</title>\n  <trackList>\n` +
    items.map((it) => `    <track><location>${esc(it.location)}</location><title>${esc(it.title)}</title>${it.duration ? `<duration>${Math.round(it.duration * 1000)}</duration>` : ""}</track>`).join("\n") +
    `\n  </trackList>\n</playlist>\n`;
}
