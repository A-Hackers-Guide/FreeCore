// PeerTube: the federated, ad-free video network. Search goes through
// SepiaSearch (Framasoft's public index, CORS-enabled, no key); video details
// and files come straight from each instance's public API (CORS-enabled).
// If SepiaSearch is down (or finds nothing), the biggest instances from the public
// index (instances.joinpeertube.org) are searched directly, a few at once, and the
// answers are merged and de-duplicated. Every request is time-limited and one dead
// instance never breaks a search.
//
// Only Creative Commons / public-domain-licensed, non-NSFW videos are listed,
// and FreeVideo refuses to play anything whose licence isn't one of those.
import { getJSON, htmlToText } from "./net.js";
import { webURL } from "../safe.js";
import { cleanIf, hideAdult } from "../../core/clean.js";

export const SEPIA = "https://sepiasearch.org/api/v1/search/videos";
export const INSTANCE_INDEX = "https://instances.joinpeertube.org/api/v1/instances";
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
    source: "peertube", id: `${host}:${v.uuid || v.shortUUID}`, title: cleanIf(v.name || "Untitled"), year,
    poster: v.thumbnailUrl || (v.previewPath && host ? `https://${host}${v.previewPath}` : ""), ratio: "16/9", runtime: v.duration || 0,
    sub: [(v.channel && v.channel.displayName) || (v.account && v.account.displayName), host].filter(Boolean).join(" · "),
    description: v.truncatedDescription || v.description || "",
    tags: v.tags || [], category: v.category ? v.category.id : null, nsfw: !!v.nsfw, licence: v.licence || null,
  };
}

export function parseSearch(json) {
  const data = (json && json.data) || [];
  return { total: (json && json.total) || 0, items: hideAdult(data.filter((v) => !v.nsfw && isFreeLicence(v.licence) && !v.isLive), (v) => ({ nsfw: v.nsfw, tags: v.tags })).map(toCard) };
}

/* ---------------------------------------------------- instances (fallback) */
export function buildInstancesURL({ count = 12 } = {}) {
  return INSTANCE_INDEX + "?" + new URLSearchParams({ count: String(count), sort: "-totalLocalVideos" });
}
// The index answer -> the hosts worth asking: healthy, not adult-only, with real content. Biggest first.
export function parseInstances(json, { max = 6 } = {}) {
  const data = (json && Array.isArray(json.data) ? json.data : []);
  return data
    .filter((i) => i && HOST_RE.test(String(i.host || "")) && !i.isNSFW && i.defaultNSFWPolicy !== "display" && (i.health == null || i.health >= 50) && (i.totalLocalVideos || 0) > 0)
    .sort((a, b) => (b.totalLocalVideos || 0) - (a.totalLocalVideos || 0))
    .map((i) => String(i.host).toLowerCase()).slice(0, max);
}
// One instance's own search endpoint (local videos only).
export function buildInstanceSearchURL(host, { q = "", start = 0, count = 24, sort = "-match", categories = null, durationMin } = {}) {
  const p = new URLSearchParams();
  if (q) p.set("search", q);
  p.set("start", String(start)); p.set("count", String(count));
  p.set("nsfw", "false"); p.set("isLive", "false"); p.set("searchTarget", "local");
  p.set("sort", q ? sort : "-publishedAt");
  for (const l of FREE_LICENCES) p.append("licenceOneOf", String(l));
  for (const c of categories || []) p.append("categoryOneOf", String(c));
  if (durationMin) p.set("durationMin", String(durationMin));
  return `https://${host}/api/v1/search/videos?` + p.toString();
}
// An instance's videos know their own host even when the JSON leaves it out.
export function parseInstanceSearch(json, host) {
  const data = ((json && json.data) || []).map((v) => ({ ...v, account: { ...(v.account || {}), host: (v.account && v.account.host) || host } }));
  return parseSearch({ total: (json && json.total) || 0, data });
}
// Several answers -> one list: same video (id) or same title and year only once, instances interleaved.
export function mergeResults(results) {
  const seen = new Set(), items = [];
  const lists = results.map((r) => r.items);
  for (let i = 0; lists.some((l) => i < l.length); i++) {
    for (const l of lists) {
      const c = l[i];
      if (!c) continue;
      const k = c.title.toLowerCase().replace(/W+/g, "") + "|" + c.year;
      if (seen.has(c.id) || seen.has(k)) continue;
      seen.add(c.id); seen.add(k); items.push(c);
    }
  }
  return { total: results.reduce((n, r) => n + (r.total || 0), 0), items };
}
const GRACE_MS = 2000;
let instCache = null;
async function topInstances(signal) {
  if (instCache && Date.now() - instCache.at < 6 * 3600e3) return instCache.hosts;
  const hosts = parseInstances(await getJSON(buildInstancesURL(), { signal, timeout: 8000, retries: 0 }));
  if (hosts.length) instCache = { at: Date.now(), hosts };
  return hosts;
}
export async function searchInstances(opts = {}, signal) {
  const hosts = await topInstances(signal);
  // Instances answer at different speeds: once one has, the rest get a short grace period, then the search ends with what arrived.
  const ok = [];
  await new Promise((done) => {
    let left = hosts.length, timer = 0;
    if (!left) return done();
    const fin = () => { clearTimeout(timer); done(); };
    for (const h of hosts) {
      getJSON(buildInstanceSearchURL(h, opts), { signal, timeout: 7000, retries: 0 }).then((j) => { ok.push(parseInstanceSearch(j, h)); if (!timer) timer = setTimeout(fin, GRACE_MS); }, () => {}).finally(() => { if (--left === 0) fin(); });
    }
  });
  if (!ok.length) throw new Error("No PeerTube instance answered.");
  return mergeResults(ok);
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
  let res, err;
  try { res = parseSearch(await getJSON(buildSearchURL(opts), { signal, timeout: 12000 })); } catch (e) { if (signal && signal.aborted) throw e; err = e; }
  if (res && (res.items.length || (opts.start || 0) > 0)) return res;
  // SepiaSearch is down or found nothing: ask the biggest instances directly.
  try { const alt = await searchInstances(opts, signal); if (alt.items.length || !res) return alt; } catch (e) { if (signal && signal.aborted) throw e; if (!res) throw err || e; }
  return res;
}
export async function getItem(id, signal) {
  const { host, vid } = splitId(id);
  const base = `https://${host}/api/v1/videos/${encodeURIComponent(vid)}`;
  const [json, caps] = await Promise.all([getJSON(base, { signal }), getJSON(base + "/captions", { signal }).catch(() => null)]);
  const out = parseVideo(json, host);
  out.episodes[0].subs = parseCaptions(caps, host);
  return out;
}
