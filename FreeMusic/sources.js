// Network sources: Radio Browser (live radio), the Internet Archive (free
// legal music) and LRCLIB (lyrics). All three are free, keyless and CORS-enabled.
import { fetchJSON, cached, shuffleArray } from "../core/core.js";
import { prefs, db, pageIsHttps, norm, collator, store } from "./store.js";
import { hideAdult } from "../core/clean.js";
import { audiusHosts, audiusSearchUrl, parseAudius, mergeTracks, AUDIUS_DISCOVERY } from "./extsources.js";

/* ============================================================ Radio Browser */
// Used when the server list itself can't be fetched (de1 / de2 answered with CORS in December 2026).
const RB_FALLBACK = ["de1.api.radio-browser.info", "de2.api.radio-browser.info", "fi1.api.radio-browser.info", "nl1.api.radio-browser.info"];
let rbHosts = null;
async function rbServers() {
  if (rbHosts) return rbHosts;
  let list = [];
  try {
    const saved = JSON.parse(sessionStorage.getItem("fm.rbhosts") || "null");
    if (Array.isArray(saved) && saved.length) list = saved;
  } catch {}
  if (!list.length) {
    try {
      const r = await fetchJSON("https://all.api.radio-browser.info/json/servers", { timeout: 6000, retries: 0 });
      list = shuffleArray([...new Set(r.map((x) => x.name).filter(Boolean))]);
    } catch {}
    list = [...list, ...shuffleArray(RB_FALLBACK).filter((x) => !list.includes(x))];
    try { sessionStorage.setItem("fm.rbhosts", JSON.stringify(list)); } catch {}
  }
  return (rbHosts = list);
}
// GET /json/<path>?params on a working mirror, failing over to the next one.
export async function rb(path, params = {}) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")).toString();
  const hosts = await rbServers();
  let err;
  for (const host of hosts.slice(0, 4)) {
    try {
      const r = await fetchJSON(`https://${host}/json/${path}${qs ? "?" + qs : ""}`, { timeout: 12000, retries: host === hosts[0] ? 1 : 0 });
      if (hosts[0] !== host) { rbHosts = [host, ...hosts.filter((x) => x !== host)]; try { sessionStorage.setItem("fm.rbhosts", JSON.stringify(rbHosts)); } catch {} }
      return r;
    } catch (e) {
      err = e;
      if (e.status && e.status !== 429 && e.status < 500) throw e;
    }
  }
  throw err || new Error("No radio server reachable");
}

const audioProbe = typeof Audio !== "undefined" ? new Audio() : null;
export const canHLS = () => !!(audioProbe && audioProbe.canPlayType("application/vnd.apple.mpegurl"));
export const isInsecure = (s) => /^http:/i.test(s.url_resolved || s.url || "");
// Stations we can't play here are dropped (HLS without native support) or,
// on an https page, dropped/marked when they only stream over plain http.
function usable(list) {
  const seen = new Set();
  const hideHttp = pageIsHttps() && !prefs.showInsecure;
  return list.filter((s) => {
    const u = s.url_resolved || s.url;
    if (!u || seen.has(u)) return false;
    seen.add(u);
    if (s.hls && !canHLS()) return false;
    if (hideHttp && isInsecure(s)) return false;
    return true;
  });
}
const secureParam = () => (pageIsHttps() && !prefs.showInsecure ? { is_https: "true" } : {});

export async function searchStations(params = {}, { limit = 40, offset = 0 } = {}) {
  const r = await rb("stations/search", { hidebroken: "true", order: "clickcount", reverse: "true", limit, offset, ...secureParam(), ...params });
  return { items: usable(r), raw: r.length };
}
export async function topStations({ limit = 40, offset = 0 } = {}) {
  // topclick doesn't take filters, so over-fetch a little and filter here.
  const r = await cached(`rb.top.${limit}.${offset}`, 30 * 60e3, () => rb(`stations/topclick/${limit + offset + 20}`, { hidebroken: "true" }));
  return { items: usable(r.slice(offset)).slice(0, limit), raw: Math.max(0, r.length - offset) };
}
export const trendingStations = (limit = 18) =>
  cached("rb.trend." + limit + (secureParam().is_https ? "s" : ""), 30 * 60e3, () => rb("stations/search", { hidebroken: "true", order: "clicktrend", reverse: "true", limit: limit + 10, ...secureParam() }))
    .then((r) => usable(r).slice(0, limit));
export const stationTags = () => cached("rb.tags", 6 * 3600e3, () => rb("tags", { order: "stationcount", reverse: "true", limit: 400, hidebroken: "true" }))
  .then((r) => r.filter((t) => t.name && t.name.length <= 28 && t.stationcount >= 20));
export const stationCountries = () => cached("rb.countries", 6 * 3600e3, () => rb("countries", { order: "stationcount", reverse: "true", hidebroken: "true" }))
  .then((r) => r.filter((c) => c.iso_3166_1 && c.stationcount > 0));
export const stationLanguages = () => cached("rb.languages", 6 * 3600e3, () => rb("languages", { order: "stationcount", reverse: "true", hidebroken: "true", limit: 200 }))
  .then((r) => r.filter((l) => l.name && l.stationcount >= 5));
export const stationsByUuid = (uuids) => rb("stations/byuuid", { uuids: uuids.join(",") });
// Stations broadcasting from within `km` of a point (Radio Browser geo search).
export async function stationsNear(lat, lon, { km = 150, limit = 40, offset = 0 } = {}) {
  const r = await rb("stations/search", { geo_lat: lat.toFixed(3), geo_long: lon.toFixed(3), geo_distance: Math.round(km * 1000), has_geo_info: "true",
    hidebroken: "true", order: "clickcount", reverse: "true", limit, offset, ...secureParam() });
  return { items: usable(r), raw: r.length };
}
// "Radio from this station": stations sharing its tags, most popular first.
export async function similarStations(s, limit = 30) {
  const tags = String(s.tags || "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 3);
  const seen = new Set([s.stationuuid]), out = [];
  for (const tag of tags.length ? tags : [""]) {
    if (!tag) break;
    const { items } = await searchStations({ tag, tagExact: "true" }, { limit: limit });
    for (const x of items) if (!seen.has(x.stationuuid)) { seen.add(x.stationuuid); out.push(x); }
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}
// Radio Browser counts a "click" when a client calls /url/<uuid>; be polite.
export function registerClick(uuid) { rb("url/" + encodeURIComponent(uuid)).catch(() => {}); }

export function nearCountry() {
  for (const l of navigator.languages || [navigator.language || ""]) {
    const m = /[-_]([A-Za-z]{2})\b/.exec(l);
    if (m) return m[1].toUpperCase();
  }
  return "";
}
const regionNames = (() => { try { return new Intl.DisplayNames(undefined, { type: "region" }); } catch { return null; } })();
export const countryName = (code, fallback) => { try { return (regionNames && regionNames.of(code.toUpperCase())) || fallback || code; } catch { return fallback || code; } };
export const flag = (code) => /^[A-Za-z]{2}$/.test(code || "") ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : "";

// The genre chips shown first; the "More genres" sheet lists the live top tags.
export const GENRES = ["pop", "rock", "jazz", "classical", "news", "talk", "dance", "electronic", "hip hop", "country", "chillout",
  "ambient", "lounge", "oldies", "80s", "90s", "metal", "blues", "soul", "reggae", "latin", "folk", "house", "techno", "christmas", "sports"];

/* ========================================================= Internet Archive */
const AFL = ["identifier", "title", "creator", "downloads", "year", "date", "venue", "coverage", "source", "avg_rating", "collection"];
export const SHELVES = [
  { id: "etree", title: "Live concerts", sub: "Live Music Archive: soundboard and audience recordings", q: "collection:(etree) AND mediatype:(etree)" },
  { id: "georgeblood", title: "78 rpm records", sub: "The Great 78 Project: early 20th-century recordings", q: "collection:(georgeblood) AND mediatype:(audio)" },
  { id: "netlabels", title: "Netlabel releases", sub: "Free Creative Commons albums from independent labels", q: "collection:(netlabels) AND mediatype:(audio)" },
  { id: "freemusicarchive", title: "Free Music Archive", sub: "Creative Commons music from independent artists", q: "collection:(freemusicarchive) AND mediatype:(audio)" },
  { id: "musopen", title: "Classical", sub: "Musopen: public-domain classical recordings", q: "collection:(musopen) AND mediatype:(audio)" },
  { id: "cc_music", title: "Popular free music", sub: "Most-played Creative Commons and public-domain music", q: "collection:(netlabels OR freemusicarchive) AND mediatype:(audio)" },
];
// Only music that's legal to stream: curated collections, or items carrying a
// Creative Commons / public-domain licence. Keeps user re-uploads out.
// A licence field alone isn't trusted: commercial albums get re-uploaded with a wrong CC
// licence, so only curated collections count.
export const LEGAL = "collection:(etree OR georgeblood OR 78rpm OR netlabels OR freemusicarchive OR musopen)";
// Stricter: curated free-music collections only. Used where mislabelled uploads of
// famous commercial albums (which can carry a wrong CC licence) are most likely.
export const CURATED = "collection:(etree OR georgeblood OR 78rpm OR netlabels OR freemusicarchive OR musopen)";
export const ARCHIVE_SORTS = [["downloads desc", "Most played"], ["week desc", "Trending this week"], ["addeddate desc", "Newest"]];

const LUCENE = /([+\-&|!(){}[\]^"~*?:\\/])/g;
// Free text -> every word must appear in the title or the creator.
export function archiveText(text) {
  const words = String(text).trim().split(/\s+/).filter(Boolean).map((w) => w.replace(LUCENE, "\\$1")).filter((w) => !/^(and|or|not)$/i.test(w));
  const t = words.length ? words.join(" AND ") : "*";
  return `(title:(${t}) OR creator:(${t})) AND mediatype:(audio OR etree) AND ${LEGAL}`;
}
export async function archiveSearch(q, { rows = 24, page = 1, sort = "downloads desc" } = {}) {
  const p = new URLSearchParams({ q, rows, page, output: "json" });
  for (const f of AFL) p.append("fl[]", f);
  p.append("sort[]", sort);
  const url = "https://archive.org/advancedsearch.php?" + p;
  const j = await cached("ia.s." + p, 20 * 60e3, () => fetchJSON(url, { timeout: 20000, retries: 1 }));
  const r = j.response || { docs: [], numFound: 0 };
  return {
    total: r.numFound || 0,
    items: hideAdult(r.docs, (d) => d).map((d) => ({
      id: d.identifier, title: one(d.title) || d.identifier, creator: one(d.creator, ", "),
      year: one(d.year) || String(one(d.date) || "").slice(0, 4), downloads: d.downloads || 0,
      art: archiveArt(d.identifier),
      date: String(one(d.date) || "").slice(0, 10), venue: one(d.venue) || "", coverage: one(d.coverage) || "", source: one(d.source, " ") || "", rating: d.avg_rating || 0,
    })),
  };
}
const one = (v, sep) => Array.isArray(v) ? (sep ? v.join(sep) : v[0]) : v || "";
export const archiveArt = (id) => `https://archive.org/services/img/${encodeURIComponent(id)}`;
export const archiveDetails = (id) => `https://archive.org/details/${encodeURIComponent(id)}`;

const QUALITY = {
  high: ["VBR MP3", "320Kbps MP3", "256Kbps MP3", "192Kbps MP3", "160Kbps MP3", "128Kbps MP3", "MP3", "96Kbps MP3", "64Kbps MP3"],
  standard: ["128Kbps MP3", "VBR MP3", "160Kbps MP3", "192Kbps MP3", "MP3", "256Kbps MP3", "320Kbps MP3", "96Kbps MP3", "64Kbps MP3"],
  saver: ["64Kbps MP3", "96Kbps MP3", "128Kbps MP3", "VBR MP3", "MP3", "160Kbps MP3", "192Kbps MP3", "256Kbps MP3", "320Kbps MP3"],
};
// Lossless / other formats are a last resort for items without an MP3 derivative.
const FALLBACK_FORMATS = ["Flac", "24bit Flac", "Ogg Vorbis", "WAVE"];
const parseLen = (l) => {
  if (!l) return 0;
  if (String(l).includes(":")) return String(l).split(":").reduce((a, x) => a * 60 + (+x || 0), 0);
  return +l || 0;
};
const stripHtml = (s) => String(s || "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n").replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\n{3,}/g, "\n\n").trim();

export async function archiveItem(id) {
  const j = await cached("ia.m." + id, 30 * 60e3, async () => {
    const r = await fetchJSON("https://archive.org/metadata/" + encodeURIComponent(id), { timeout: 20000, retries: 1 });
    // Keep only what we need so sessionStorage doesn't fill up.
    const keep = ["name", "format", "source", "original", "title", "artist", "creator", "track", "disc", "length"];
    const files = (r.files || []).filter((f) => /mp3|flac|ogg|wave/i.test(f.format || ""))
      .map((f) => Object.fromEntries(keep.filter((k) => f[k] != null).map((k) => [k, f[k]])));
    const md = r.metadata ? { ...r.metadata, description: String(one(r.metadata.description, " ")).slice(0, 6000) } : null;
    return { metadata: md, files };
  });
  if (!j.metadata) throw Object.assign(new Error("This item doesn't exist or isn't public."), { status: 404 });
  const m = j.metadata;
  const order = [...QUALITY[prefs.quality] || QUALITY.high, ...FALLBACK_FORMATS];
  const groups = new Map();
  for (const f of j.files) {
    const rank = order.indexOf(f.format);
    if (rank < 0) continue;
    const key = f.source === "derivative" && f.original ? f.original : f.name;
    const g = groups.get(key);
    if (!g || rank < g.rank) groups.set(key, { f, rank, key });
  }
  const creator = one(m.creator, ", ");
  const album = one(m.title) || id;
  const art = archiveArt(id);
  const tracks = [...groups.values()].map(({ f, key }) => {
    const tn = parseInt(String(f.track || "").split("/")[0], 10);
    const disc = parseInt(String(f.disc || "").split("/")[0], 10);
    const name = f.name.split("/").pop().replace(/\.[^.]+$/, "");
    return {
      id: "a:" + id + "/" + f.name, kind: "archive", ident: id, file: f.name,
      title: (f.title || name.replace(/_/g, " ")).trim(), artist: f.artist || f.creator || creator || "Unknown artist", album,
      duration: parseLen(f.length), art, track: isNaN(tn) || tn <= 0 ? null : tn, disc: isNaN(disc) ? null : disc, _key: key,
      src: `https://archive.org/download/${encodeURIComponent(id)}/${f.name.split("/").map(encodeURIComponent).join("/")}`,
    };
  });
  tracks.sort((a, b) => (a.disc || 0) - (b.disc || 0) || (a.track != null && b.track != null ? a.track - b.track : 0) || collator.compare(a._key, b._key));
  tracks.forEach((t) => delete t._key);
  return {
    id, title: album, creator, art, tracks,
    year: one(m.year) || String(one(m.date) || "").slice(0, 4).replace(/^0000$/, ""),
    date: one(m.date), description: stripHtml(one(m.description, "\n")).slice(0, 4000),
    collection: [].concat(m.collection || []), license: m.licenseurl || "",
    subject: [].concat(m.subject || []).flatMap((x) => String(x).split(/[;,]/)).map((x) => x.trim()).filter(Boolean).slice(0, 12),
    runtime: one(m.runtime) || "",
    // Live Music Archive details (empty for other items).
    venue: one(m.venue) || "", coverage: one(m.coverage) || "", source: one(m.source, " ") || "", lineage: String(one(m.lineage, " ") || "").slice(0, 400),
    taper: one(m.taper) || "", notes: String(one(m.notes, "\n") || "").slice(0, 3000),
  };
}

/* ================================================================== Audius */
// Hosts come from api.audius.co (checked December 2026: the list is just that host); a failed lookup
// falls back to it. One dead host never breaks a search: the next is tried, and the caller treats a
// total failure as an empty Audius section.
let auHosts = null;
async function audiusServers() {
  if (auHosts) return auHosts;
  let list = null;
  try { list = audiusHosts(await fetchJSON(AUDIUS_DISCOVERY, { timeout: 5000, retries: 0 })); } catch { list = audiusHosts(null); }
  return (auHosts = list);
}
export async function audiusSearch(q, { limit = 24 } = {}) {
  q = String(q || "").trim();
  if (q.length < 2) return [];
  let err;
  for (const host of (await audiusServers()).slice(0, 3)) {
    try {
      const j = await cached("au.s." + host + q + limit, 15 * 60e3, () => fetchJSON(audiusSearchUrl(host, q, limit), { timeout: 9000, retries: 0 }));
      return mergeTracks(parseAudius(j, host));
    } catch (e) { err = e; }
  }
  throw err || new Error("Audius isn't reachable");
}

/* ================================================================== LRCLIB */
// -> { synced: [{ t, text }], plain, instrumental, source } | null
import { parseLRC } from "./formats.js";
export { parseLRC };
const cleanTitle = (s) => String(s || "").replace(/\s*[([][^)\]]*(remaster|live|restored|version|edit|mono|stereo|mix|feat)[^)\]]*[)\]]/gi, "")
  .replace(/\s+(feat\.|ft\.|featuring)\s.+$/i, "").replace(/^\d{1,3}\s*[-.]\s*/, "").trim();
const lrcFrom = (r) => r && (r.syncedLyrics || r.plainLyrics || r.instrumental) ? {
  synced: r.syncedLyrics ? parseLRC(r.syncedLyrics) : null, plain: r.plainLyrics || "", instrumental: !!r.instrumental,
  source: `${r.artistName} · ${r.trackName}`, lrclibId: r.id,
} : null;

// Your own files stay private: their tags (artist, title, album, length) only go
// to the lyrics service when you ask for it, once ({ online: true }) or always
// (Settings, or "Always look up" on the lyrics panel).
export const lyricsOnlineForLocal = () => store.get("lyricsOnline", false) === true;
export const asksBeforeLookup = (t) => !!t && t.kind === "local" && !lyricsOnlineForLocal();
export async function getLyrics(t, { force, online } = {}) {
  if (!t || t.kind === "radio" || t.kind === "url") return null;
  const key = norm(t.artist) + "|" + norm(t.title);
  if (!force) {
    const hit = await db.get("lyrics", key).catch(() => null);
    if (hit && (hit.v || Date.now() - hit.t < 86400e3)) return hit.v;
  }
  let embedded = t.lyrics || "";
  if (!embedded && t.kind === "local") embedded = ((await db.get("tracks", t.id).catch(() => null)) || {}).lyrics || "";
  const emb = embedded ? { synced: null, plain: embedded, instrumental: false, source: "Embedded in the file" } : null;
  if (asksBeforeLookup(t) && online !== true) return emb; // nothing leaves the device
  const L = "https://lrclib.net/api/";
  const title = cleanTitle(t.title) || t.title;
  let v = null;
  try {
    const tries = [];
    if (t.artist && t.album && t.duration) tries.push({ artist_name: t.artist, track_name: title, album_name: t.album, duration: Math.round(t.duration) });
    if (t.artist) tries.push({ artist_name: t.artist, track_name: title });
    for (const p of tries) {
      try { v = lrcFrom(await fetchJSON(L + "get?" + new URLSearchParams(p), { timeout: 12000, retries: 0 })); if (v) break; }
      catch (e) { if (!e.status) throw e; }
    }
    if (!v) {
      const list = await lyricsSearch([t.artist && t.artist !== "Unknown artist" ? t.artist : "", title].filter(Boolean).join(" "));
      const best = list.find((r) => !t.duration || !r.duration || Math.abs(r.duration - t.duration) < 8) || null;
      v = best ? lrcFrom(best) : null;
    }
    if (!v && t.duration) {
      // Last resort: same title with (almost) the same length, any artist.
      const list = await lyricsSearch(title);
      const best = list.find((r) => r.duration && Math.abs(r.duration - t.duration) < 4 && norm(r.trackName) === norm(title));
      v = best ? lrcFrom(best) : null;
    }
  } catch (e) {
    if (emb) return emb; // offline: the file's own lyrics still work
    throw e;
  }
  if (emb && (!v || (!v.synced && !v.instrumental))) v = emb;
  db.put("lyrics", key, { t: Date.now(), v }).catch(() => {});
  return v;
}
// Lyrics already on this device (the saved copy, or the file's own), never
// looked up online. -> the lyrics object or null.
export async function lyricsOnDevice(t) {
  if (!t || t.kind === "radio" || t.kind === "url") return null;
  const hit = await db.get("lyrics", norm(t.artist) + "|" + norm(t.title)).catch(() => null);
  if (hit && hit.v) return hit.v;
  let embedded = t.lyrics || "";
  if (!embedded && t.kind === "local") embedded = ((await db.get("tracks", t.id).catch(() => null)) || {}).lyrics || "";
  return embedded ? { synced: null, plain: embedded } : null;
}
export async function lyricsSearch(q) {
  if (!q.trim()) return [];
  const r = await fetchJSON("https://lrclib.net/api/search?" + new URLSearchParams({ q }), { timeout: 12000, retries: 0 });
  return Array.isArray(r) ? r.filter((x) => x.syncedLyrics || x.plainLyrics).slice(0, 20) : [];
}
// Lyrics you wrote or timed yourself (lyrics editor): kept until you change them.
export async function saveOwnLyrics(t, v) {
  await db.put("lyrics", norm(t.artist) + "|" + norm(t.title), { t: Date.now(), v, own: true });
  return v;
}
export async function setLyricsChoice(t, r) {
  const v = lrcFrom(r);
  await db.put("lyrics", norm(t.artist) + "|" + norm(t.title), { t: Date.now(), v });
  return v;
}
