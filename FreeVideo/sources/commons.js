// Wikimedia Commons: freely licensed videos (CC / public domain).
// The MediaWiki API answers cross-origin requests with origin=* (no key).
// Files and their WebM transcodes on upload.wikimedia.org send CORS headers,
// so screenshots, audio boost and offline copies work. Subtitles come from
// TimedText (VTT, also CORS-enabled).
import { getJSON, htmlToText } from "./net.js";
import { webURL } from "../safe.js";

export const API = "https://commons.wikimedia.org/w/api.php";
const VIPROP = "url|size|mime|mediatype|extmetadata|derivatives";

export const TOPICS = [
  { id: "space", title: "Space & astronomy", q: "space astronomy", color: "#1d4ed8" },
  { id: "nature", title: "Nature & wildlife", q: "wildlife nature animals", color: "#15803d" },
  { id: "animation", title: "Animation", q: "animation animated short", color: "#f29d38" },
  { id: "history", title: "Historic footage", q: "historic footage newsreel", color: "#6b7280" },
  { id: "science", title: "Science", q: "science experiment", color: "#0e7490" },
  { id: "openmovies", title: "Open movies", q: "open movie blender", color: "#7a4dff" },
  // Round 7: community-reviewed picks and category-based topics (Commons categories).
  { id: "featured", title: "Featured & quality videos", q: "hastemplate:Assessments", color: "#b45309" },
  { id: "timelapse", title: "Time-lapse", q: 'incategory:"Time-lapse videos"', color: "#0369a1", kids: true },
  { id: "animatedfilms", title: "Animated films", q: 'incategory:"Animated films"', color: "#c2410c" },
  { id: "trains", title: "Trains", q: 'incategory:"Videos of trains"', color: "#4d7c0f", kids: true },
  { id: "cats", title: "Cats", q: 'incategory:"Videos of cats"', color: "#be185d", kids: true },
];

const baseParams = () => ({ action: "query", format: "json", formatversion: "2", origin: "*" });
const url = (p) => API + "?" + new URLSearchParams(p).toString();

export function buildSearchURL({ q = "", limit = 24, offset = 0 } = {}) {
  return url({
    ...baseParams(), generator: "search", gsrnamespace: "6", gsrsearch: `filetype:video ${q}`.trim(), gsrlimit: String(limit), gsroffset: String(offset),
    prop: "videoinfo", viprop: VIPROP, viurlwidth: "480",
  });
}
export function buildItemURL(id) {
  return url({ ...baseParams(), titles: "File:" + id, prop: "videoinfo", viprop: VIPROP + "|timedtext", viurlwidth: "960" });
}

const meta = (vi, k) => (vi.extmetadata && vi.extmetadata[k] && vi.extmetadata[k].value) || "";
const stripExt = (s) => s.replace(/\.(webm|ogv|ogg|mp4|mpg|mpeg|mov)$/i, "");
export const fileId = (title) => String(title || "").replace(/^File:/, "");

export function toCard(page) {
  const vi = (page.videoinfo || [])[0] || {};
  const id = fileId(page.title);
  const obj = htmlToText(meta(vi, "ObjectName"));
  const title = (obj && obj.length < 140 ? obj : stripExt(id)).replace(/_/g, " ");
  const year = (String(meta(vi, "DateTimeOriginal") || meta(vi, "DateTime")).match(/\b(1[89]\d\d|20\d\d)\b/) || [""])[0];
  const lic = meta(vi, "LicenseShortName");
  return {
    source: "commons", id, title, year, poster: vi.thumburl || "", ratio: "16/9", runtime: Math.round(vi.duration || 0),
    sub: [year, htmlToText(meta(vi, "Artist")).slice(0, 40), lic].filter(Boolean).join(" · "),
    description: htmlToText(meta(vi, "ImageDescription")),
    categories: String(meta(vi, "Categories")).split("|").filter(Boolean).slice(0, 10),
  };
}

export function parseSearch(json) {
  const pages = ((json && json.query && json.query.pages) || []).filter((p) => p.videoinfo && p.videoinfo[0] && (p.videoinfo[0].mediatype === "VIDEO" || /^video\//.test(p.videoinfo[0].mime || "") || /ogg/.test(p.videoinfo[0].mime || "")))
    .sort((a, b) => (a.index || 0) - (b.index || 0));
  const next = json && json.continue && json.continue.gsroffset;
  return { items: pages.map(toCard).filter((c) => c.runtime !== 0 || c.poster), hasNext: next != null, next: next ?? null };
}

// Qualities a browser can play: VP9 WebM transcodes (best), then the original
// WebM, then MP4 / Ogg originals. DASH (.mpd) and MPEG-4 Part 2 .mov are skipped.
export function pickQualities(vi) {
  const q = [];
  for (const d of vi.derivatives || []) {
    if (!webURL(d.src)) continue;
    const type = String(d.type || "");
    if (/dash|mpegurl/i.test(type) || /\.(mpd|m3u8)$/i.test(d.src)) continue;
    if (/quicktime|mp4v/i.test(type)) continue;
    const webm = /webm/i.test(type);
    const ogg = /ogg/i.test(type);
    if (!webm && !ogg && !/mp4/i.test(type)) continue;
    q.push({ url: d.src, height: d.height || 0, size: 0, rank: webm ? 0 : ogg ? 3 : 1, mime: type.split(";")[0], label: `${d.height || "?"}p · ${webm ? "WebM" : ogg ? "Ogg" : "MP4"}` });
  }
  if (webURL(vi.url)) {
    const m = String(vi.mime || "");
    const isWebm = /webm/.test(m), isMp4 = /mp4/.test(m);
    if (isWebm || isMp4 || /ogg/.test(m)) q.push({ url: vi.url, height: vi.height || 0, size: vi.size || 0, rank: isWebm || isMp4 ? 2 : 4, mime: m, label: `Original${vi.height ? " · " + vi.height + "p" : ""} · ${isWebm ? "WebM" : isMp4 ? "MP4" : "Ogg"}` });
  }
  // Drop duplicates (same height+rank), sort sharpest first.
  const seen = new Set();
  return q.filter((x) => { const k = x.height + ":" + x.rank; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => (b.height - a.height) || (a.rank - b.rank));
}

export function parseItem(json) {
  const page = ((json && json.query && json.query.pages) || [])[0];
  if (!page || page.missing || !page.videoinfo) { const e = new Error("This Commons file wasn't found."); e.code = "notfound"; throw e; }
  const vi = page.videoinfo[0];
  const card = toCard(page);
  const qualities = pickQualities(vi);
  const subs = (vi.timedtext || []).filter((t) => webURL(t.src) && /vtt|srt/i.test(t.type || "vtt"))
    .map((t) => ({ label: String(t.label || t.srclang).replace(/[‪-‮]/g, ""), lang: t.srclang || "", url: t.src, name: (t.srclang || "sub") + ".vtt" }))
    .sort((a, b) => (a.lang === "en" ? -1 : b.lang === "en" ? 1 : a.label.localeCompare(b.label)));
  const item = {
    ...card, type: "video", poster: vi.thumburl || card.poster,
    license: meta(vi, "LicenseShortName") || "Free licence", licenseUrl: webURL(meta(vi, "LicenseUrl")),
    credit: htmlToText(meta(vi, "Artist")).slice(0, 160), attribution: htmlToText(meta(vi, "Attribution")).slice(0, 200),
    pageUrl: webURL(vi.descriptionurl) || `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(card.id)}`,
    width: vi.width || 0, height: vi.height || 0,
  };
  return { item, episodes: [{ key: "", title: item.title, duration: Math.round(vi.duration || 0), qualities, subs }] };
}

export async function search(opts = {}, signal) {
  return parseSearch(await getJSON(buildSearchURL(opts), { signal }));
}
export async function getItem(id, signal) {
  return parseItem(await getJSON(buildItemURL(id), { signal }));
}
