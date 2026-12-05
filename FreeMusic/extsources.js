// Extra free, keyless sources: Audius (independent artists, public API) and fyyd
// (a second podcast directory). Pure parsers and mappers only: no network, no
// DOM, so node tests can run them on fixture JSON. The fetching lives in
// sources.js (Audius) and podcasts.js (fyyd).
import { cleanIf, hideAdult, isAdult } from "../core/clean.js";

/* ================================================================== Audius */
export const AUDIUS_DISCOVERY = "https://api.audius.co"; // answers {data:[host,...]}; the host itself also serves /v1
export const AUDIUS_APP = "FreeCore";

const httpsUrl = (u) => (typeof u === "string" && /^https:\/\//i.test(u) ? u : "");
const hostOk = (h) => typeof h === "string" && /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(h.replace(/\/+$/, ""));
// The directory answer -> clean https hosts; a failed or odd answer gives the discovery host itself.
export function audiusHosts(json) {
  const list = (json && Array.isArray(json.data) ? json.data : []).filter(hostOk).map((h) => h.replace(/\/+$/, ""));
  return [...new Set([...list, AUDIUS_DISCOVERY])];
}
export const audiusSearchUrl = (host, q, limit = 24) =>
  `${host}/v1/tracks/search?` + new URLSearchParams({ query: q, app_name: AUDIUS_APP, limit: String(limit) });
export const audiusStreamUrl = (host, id) => `${host}/v1/tracks/${encodeURIComponent(id)}/stream?app_name=${AUDIUS_APP}`;

// One Audius track -> a FreeMusic track, or null when it can't be streamed freely
// (gated, unlisted, deleted, or flagged explicit while Clean mode is on).
export function audiusTrack(r, host = AUDIUS_DISCOVERY) {
  if (!r || typeof r !== "object" || !r.id) return null;
  if (r.is_delete || r.is_unlisted || r.is_streamable === false || r.is_stream_gated || (r.access && r.access.stream === false)) return null;
  const art = r.artwork || {};
  const user = r.user || {};
  return {
    id: "au:" + r.id, kind: "audius", audiusId: r.id,
    title: cleanIf(String(r.title || "Untitled")), artist: cleanIf(String(user.name || user.handle || "Unknown artist")), album: "Audius",
    duration: Math.max(0, +r.duration || 0), art: httpsUrl(art["480x480"] || art["150x150"] || art["1000x1000"]),
    adult: isAdult(audiusMeta(r)), src: audiusStreamUrl(host, r.id), genre: r.genre || "", plays: +r.play_count || 0, source: "Audius",
    link: r.permalink && /^\/(?!\/)[\w./-]+$/.test(r.permalink) ? "https://audius.co" + r.permalink : "",
  };
}
// Audius' own flag for explicit tracks, plus the tags / genre / mood words clean.js knows.
const audiusMeta = (r) => ({
  explicit: typeof r.parental_warning_type === "string" && /^explicit$/i.test(r.parental_warning_type),
  tags: typeof r.tags === "string" ? r.tags.split(",").map((s) => s.trim()).filter(Boolean) : r.tags,
  genre: r.genre,
});
export function parseAudius(json, host = AUDIUS_DISCOVERY) {
  const data = json && Array.isArray(json.data) ? json.data : [];
  const seen = new Set();
  return hideAdult(data.filter((r) => r && typeof r === "object"), audiusMeta)
    .map((r) => audiusTrack(r, host)).filter((t) => t && !seen.has(t.id) && seen.add(t.id));
}

/* ==================================================================== fyyd */
export const FYYD = "https://api.fyyd.de/0.2";
export const fyydSearchUrl = (term, count = 30) => `${FYYD}/search/podcast?` + new URLSearchParams({ title: term, count: String(count) });
export const fyydShowUrl = (id) => `${FYYD}/podcast?podcast_id=${encodeURIComponent(id)}`;
export const fyydEpisodesUrl = (id, count = 100) => `${FYYD}/podcast/episodes?podcast_id=${encodeURIComponent(id)}&count=${count}`;
export const isFyydId = (id) => /^y:\d+$/.test(String(id));

const httpOnly = (u) => (typeof u === "string" && /^https?:\/\//i.test(u) ? u : "");
// fyyd show -> the same shape as the iTunes mapper in podcasts.js (id "y:<fyyd id>").
export function fyydShow(r) {
  if (!r || typeof r !== "object" || !r.id) return null;
  return {
    id: "y:" + r.id, title: cleanIf(String(r.title || "Podcast")), author: cleanIf(String(r.author || "")),
    art: httpsUrl(r.imgURL) || httpsUrl(r.layoutImageURL) || httpsUrl(r.thumbImageURL), feed: httpOnly(r.xmlURL), genre: "",
    count: +r.episode_count || 0, latest: Date.parse(r.lastpub) || 0, desc: cleanIf(String(r.description || r.subtitle || "").slice(0, 1500)), via: "fyyd",
  };
}
export function parseFyydSearch(json) {
  const data = json && Array.isArray(json.data) ? json.data : [];
  // Shows that explicitly say they are adult are dropped in Clean mode (fyyd has no flag, so title / description words count).
  return hideAdult(data.filter((r) => r && r.id && r.status !== 404), (r) => ({ tags: [r.title, r.subtitle].filter(Boolean).join(" ").match(/\b(?:adult|explicit|nsfw|erotic)\b/gi) || [] })).map(fyydShow).filter(Boolean);
}
export function parseFyydEpisodes(json) {
  const eps = json && json.data && Array.isArray(json.data.episodes) ? json.data.episodes : [];
  return eps.filter((e) => e && httpOnly(e.enclosure)).map((e) => ({
    guid: String(e.guid || e.enclosure), title: cleanIf(String(e.title || "Episode")), src: e.enclosure, pubDate: Date.parse(e.pubdate) || 0,
    duration: +e.duration || 0, desc: cleanIf(String(e.description || "").replace(/<[^>]+>/g, "").slice(0, 2000)), art: httpsUrl(e.imgURL),
  }));
}

// Merge a second directory into the first: shows already listed (same feed, or the same
// title and author) are dropped from the extra list, the rest are appended.
const key = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
export function mergePodcasts(primary, extra) {
  const feeds = new Set(primary.map((p) => key(String(p.feed || "").replace(/^https?:\/\//i, ""))).filter(Boolean));
  const names = new Set(primary.map((p) => key(p.title) + "|" + key(p.author)));
  const out = [...primary];
  for (const p of extra) {
    const f = key(String(p.feed || "").replace(/^https?:\/\//i, ""));
    if ((f && feeds.has(f)) || names.has(key(p.title) + "|" + key(p.author))) continue;
    if (f) feeds.add(f);
    names.add(key(p.title) + "|" + key(p.author));
    out.push(p);
  }
  return out;
}
// Tracks from several sources: first one wins on the same title + artist.
export function mergeTracks(...lists) {
  const seen = new Set(), out = [];
  for (const t of lists.flat()) {
    const k = t && key(t.title) + "|" + key(t.artist);
    if (!t || seen.has(k)) continue;
    seen.add(k); out.push(t);
  }
  return out;
}
