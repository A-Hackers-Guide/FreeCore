// Library of Congress: the National Screening Room, free films the Library
// believes are public domain or free of known restrictions ("free to use and
// reuse"). JSON API on www.loc.gov (?fo=json, CORS); MP4, HLS and caption
// files on tile.loc.gov (CORS). No key.
import { getJSON } from "./net.js";

export const API = "https://www.loc.gov";
export const COLLECTION = "national-screening-room";

export const TOPICS = [
  { id: "newsreels", title: "Newsreels", q: "newsreel", color: "#b91c1c" },
  { id: "animation", title: "Early animation", q: "animated", color: "#ea580c" },
  { id: "silent", title: "Silent era", q: "silent", color: "#57534e" },
  { id: "documentary", title: "Documentaries", q: "documentary", color: "#0f766e" },
  { id: "industrial", title: "Industrial & educational", q: "industrial", color: "#a16207" },
  { id: "comedy", title: "Comedies", q: "comedy", color: "#ca8a04" },
  { id: "travel", title: "Travelogues", q: "travel", color: "#0369a1" },
  { id: "presidents", title: "Presidents on film", q: "president", color: "#1e3a8a" },
];
export const DECADES = [1890, 1900, 1910, 1920, 1930, 1940, 1950, 1960, 1970];

export function buildSearchURL({ q = "", page = 1, rows = 24, decade = 0 } = {}) {
  const p = new URLSearchParams();
  p.set("fo", "json");
  p.set("c", String(rows));
  p.set("sp", String(page));
  p.set("fa", "online-format:video");
  if (q) p.set("q", q);
  if (decade) p.set("dates", `${decade}/${decade + 9}`);
  return `${API}/collections/${COLLECTION}/?${p}`;
}

const fixURL = (u) => !u ? "" : String(u).startsWith("//") ? "https:" + u : String(u).replace(/^http:\/\//, "https://");
export const idFromURL = (u) => (String(u || "").match(/\/item\/([^/?#]+)/) || [])[1] || "";
const first = (v) => (Array.isArray(v) ? v[0] : v);

// The playable resource of a search result or item: { video, hls, captions, poster, duration, width, height }
export function mediaOf(resources = []) {
  for (const r of [].concat(resources || [])) {
    if (!r) continue;
    let video = fixURL(r.video), hls = fixURL(r.video_stream), cc = fixURL(r.closed_captions), poster = fixURL(r.poster || r.image);
    // Item JSON: files: [[{ download, ccUrl, poster, ... }]]
    if (!video && Array.isArray(r.files)) {
      for (const f of r.files.flat()) {
        if (!f) continue;
        if (!video && /\.mp4(\?|$)/i.test(f.download || f.url || "")) video = fixURL(f.download || f.url);
        if (!cc && f.ccUrl) cc = fixURL(f.ccUrl);
        if (!poster && f.poster) poster = fixURL(f.poster);
        if (!hls && /\.m3u8/i.test(f.streamUrl || f.url || "")) hls = fixURL(f.streamUrl || f.url);
      }
    }
    if (video || hls) return { video, hls, captions: cc, poster, duration: +r.duration || 0, width: +r.width || 0, height: +r.height || 0 };
  }
  return null;
}

export function toCard(x) {
  const id = idFromURL(x.id || x.url);
  const m = mediaOf(x.resources) || {};
  const year = String(first(x.date) || "").match(/\d{4}/)?.[0] || "";
  const imgs = [].concat(x.image_url || []);
  const genre = [].concat(x.genre || []).filter((g) => !/^(short films|nonfiction films|fiction films)$/i.test(g));
  return {
    source: "loc", id, title: String(first(x.title) || id), year,
    sub: [year, genre[0]].filter(Boolean).join(" · "), poster: m.poster || fixURL(imgs[imgs.length - 1]) || "", ratio: "4/3",
    runtime: m.duration || 0, description: String(first(x.description) || ""),
    subjects: [].concat(x.subject || []).slice(0, 8), playable: !!(m.video || m.hls),
  };
}

export function parseSearch(json) {
  const items = ((json && json.results) || []).map(toCard).filter((c) => c.id && c.playable);
  const pg = (json && json.pagination) || {};
  return { items, total: +pg.total || 0, hasNext: !!pg.next };
}

// /item/<id>/?fo=json -> { item, episodes:[{ key, title, duration, qualities, subs, hls }] }
export function parseItem(json, id = "") {
  const it = json && json.item;
  if (!it) { const e = new Error("This Library of Congress item wasn't found."); e.code = "notfound"; throw e; }
  const m = mediaOf(json.resources) || mediaOf(it.resources);
  const year = String(first(it.date) || "").match(/\d{4}/)?.[0] || "";
  const notes = [].concat(it.summary || [], it.description || []).map(String).filter((s) => !/^(MP|LP)\d+ U\.S\. Copyright Office|^Copyright:|^Sources used:|AVCMS record|^Not viewed/i.test(s));
  const rights = String(first(it.rights) || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const item = {
    source: "loc", id: id || idFromURL(it.id), title: String(first(it.title) || id), year,
    creator: [].concat(it.contributor_names || []).filter((c) => !/Library of Congress/.test(c)).slice(0, 3).join("; "),
    description: notes.join("\n\n"), poster: (m && m.poster) || fixURL([].concat(it.image_url || []).pop()), ratio: m && m.width && m.height ? `${m.width}/${m.height}` : "4/3",
    subjects: [].concat(it.subject_headings || it.subject || []).slice(0, 10).map((s) => String(s).split("--")[0]),
    genres: [].concat(it.genre || []),
    medium: String(first(it.medium) || ""),
    license: "Free to use (Library of Congress)", rights,
    pageUrl: `https://www.loc.gov/item/${encodeURIComponent(id || idFromURL(it.id))}/`,
    runtime: (m && m.duration) || 0, type: "movie",
  };
  const qualities = [];
  if (m && m.video) qualities.push({ url: m.video, label: (m.height ? m.height + "p · " : "") + "original MP4", height: m.height || 0, size: 0, rank: 0, mime: "video/mp4" });
  const subs = m && m.captions ? [{ label: "English (captions)", lang: "en", url: m.captions, name: "captions.vtt" }] : [];
  return { item, episodes: [{ key: "", title: item.title, duration: item.runtime, qualities, subs, hls: (m && m.hls) || "" }] };
}

export async function search(opts = {}, signal) {
  return parseSearch(await getJSON(buildSearchURL(opts), { signal, timeout: 30000 }));
}
export async function getItem(id, signal) {
  return parseItem(await getJSON(`${API}/item/${encodeURIComponent(id)}/?fo=json`, { signal, timeout: 30000 }), id);
}
