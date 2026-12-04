// PeerTube: the federated, ad-free video network. Search goes through
// SepiaSearch (Framasoft's public index, CORS-enabled, no key); video details
// and files come straight from each instance's public API (CORS-enabled).
//
// Only Creative Commons / public-domain-licensed, non-NSFW videos are listed,
// and FreeVideo refuses to play anything whose licence isn't one of those.
import { getJSON, htmlToText } from "./net.js";
import { webURL } from "../safe.js";

export const SEPIA = "https://sepiasearch.org/api/v1/search/videos";
// PeerTube licence ids: 1 CC BY, 2 CC BY-SA, 3 CC BY-ND, 4 CC BY-NC, 5 CC BY-NC-SA, 6 CC BY-NC-ND, 7 Public domain.
export const FREE_LICENCES = [1, 2, 3, 4, 5, 6, 7];
const LICENCE_NAMES = { 1: "CC BY", 2: "CC BY-SA", 3: "CC BY-ND", 4: "CC BY-NC", 5: "CC BY-NC-SA", 6: "CC BY-NC-ND", 7: "Public domain" };
export const licenceName = (l) => (l && LICENCE_NAMES[l.id]) || (l && l.label) || "Unknown licence";
export const isFreeLicence = (l) => !!l && FREE_LICENCES.includes(+l.id);

export const TOPICS = [
  { id: "blender", title: "Blender open movies", q: "blender open movie", color: "#f29d38" },
  { id: "science", title: "Science & tech", q: "science", category: 15, color: "#0e7490" },
  { id: "education", title: "Education", q: "", category: 13, color: "#2563eb" },
  { id: "animals", title: "Animals", q: "", category: 16, color: "#15803d" },
  { id: "kids", title: "Kids", q: "", category: 17, color: "#e0405e" },
  { id: "music", title: "Music", q: "concert", category: 1, color: "#7a4dff" },
];

const HOST_RE = /^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?$/i;
// Our id: "<host>:<uuid or shortUUID>"
export function splitId(id) {
  const s = String(id || "");
  const i = s.lastIndexOf(":");
  // host may contain a port ("host:8443:uuid") — the video id never has a colon
  const host = s.slice(0, i), vid = s.slice(i + 1);
  if (!HOST_RE.test(host) || !/^[0-9a-zA-Z-]{8,}$/.test(vid)) { const e = new Error("That isn't a valid PeerTube video link."); e.code = "notfound"; throw e; }
  return { host: host.toLowerCase(), vid };
}

export function buildSearchURL({ q = "", start = 0, count = 24, sort = "-match", categories = null, durationMin } = {}) {
  const p = new URLSearchParams();
  if (q) p.set("search", q);
  p.set("start", String(start));
  p.set("count", String(count));
  p.set("nsfw", "false");
  p.set("isLive", "false");
  p.set("sort", q ? sort : "-publishedAt");
  for (const l of FREE_LICENCES) p.append("licenceOneOf", String(l));
  for (const c of categories || []) p.append("categoryOneOf", String(c));
  if (durationMin) p.set("durationMin", String(durationMin));
  return SEPIA + "?" + p.toString();
}

export function toCard(v) {
  const host = (v.account && v.account.host) || (v.channel && v.channel.host) || "";
  const year = String(v.originallyPublishedAt || v.publishedAt || "").slice(0, 4);
  return {
    source: "peertube", id: `${host}:${v.uuid || v.shortUUID}`, title: v.name || "Untitled", year,
    poster: v.thumbnailUrl || (v.previewPath && host ? `https://${host}${v.previewPath}` : ""), ratio: "16/9", runtime: v.duration || 0,
    sub: [(v.channel && v.channel.displayName) || (v.account && v.account.displayName), host].filter(Boolean).join(" · "),
    description: v.truncatedDescription || v.description || "",
    tags: v.tags || [], category: v.category ? v.category.id : null, nsfw: !!v.nsfw, licence: v.licence || null,
  };
}

export function parseSearch(json) {
  const data = (json && json.data) || [];
  return { total: (json && json.total) || 0, items: data.filter((v) => !v.nsfw && isFreeLicence(v.licence) && !v.isLive).map(toCard) };
}

// /api/v1/videos/<id> -> { item, episodes }
export function parseVideo(json, host) {
  if (!json || !json.uuid) { const e = new Error("This PeerTube video wasn't found."); e.code = "notfound"; throw e; }
  const qualities = [];
  const add = (f, kind) => {
    if (!f || !webURL(f.fileUrl)) return; // the instance is untrusted: http(s) files only
    if (f.hasAudio === false || f.hasVideo === false) return; // split audio/video HLS files can't play alone
    const h = (f.resolution && f.resolution.id) || 0;
    if (!h) return; // audio-only
    qualities.push({ url: f.fileUrl, height: h, size: f.size || 0, rank: kind === "web" ? 0 : 1, mime: "video/mp4", label: `${h}p${kind === "hls" ? " · fragmented" : ""}` });
  };
  for (const f of json.files || []) add(f, "web");
  for (const pl of json.streamingPlaylists || []) for (const f of pl.files || []) add(f, "hls");
  // HLS playlist as a last resort (plays natively where the browser supports HLS).
  const hls = (json.streamingPlaylists || []).find((p) => p.playlistUrl);
  const seen = new Set();
  const qs = qualities.sort((a, b) => (b.height - a.height) || (a.rank - b.rank)).filter((q) => { if (seen.has(q.height)) return false; seen.add(q.height); return true; });
  const card = toCard({ ...json, account: { ...(json.account || {}), host: (json.account && json.account.host) || host } });
  const item = {
    ...card, id: `${host}:${json.uuid}`, type: "video",
    poster: json.previewPath ? `https://${host}${json.previewPath}` : card.poster,
    description: htmlToText(json.description || json.truncatedDescription || ""),
    license: licenceName(json.licence), freeLicence: isFreeLicence(json.licence),
    pageUrl: webURL(json.url) || `https://${host}/w/${encodeURIComponent(json.shortUUID || json.uuid)}`,
    host, live: !!json.isLive, channel: (json.channel && json.channel.displayName) || "",
  };
  return { item, episodes: [{ key: "", title: item.title, duration: json.duration || 0, qualities: qs, subs: [], hls: hls ? hls.playlistUrl : "" }] };
}

export function parseCaptions(json, host) {
  return ((json && json.data) || []).map((c) => {
    const path = webURL(c.fileUrl || (c.captionPath ? `https://${host}${c.captionPath}` : ""));
    return path ? { label: (c.language && c.language.label) || "Subtitles", lang: (c.language && c.language.id) || "", url: path, name: path.split("/").pop() } : null;
  }).filter(Boolean);
}

export async function search(opts = {}, signal) {
  return parseSearch(await getJSON(buildSearchURL(opts), { signal }));
}
export async function getItem(id, signal) {
  const { host, vid } = splitId(id);
  const base = `https://${host}/api/v1/videos/${encodeURIComponent(vid)}`;
  const [json, caps] = await Promise.all([getJSON(base, { signal }), getJSON(base + "/captions", { signal }).catch(() => null)]);
  const out = parseVideo(json, host);
  out.episodes[0].subs = parseCaptions(caps, host);
  return out;
}
