// NASA Image and Video Library (public domain in the US, generally).
// Search + asset lists come from images-api.nasa.gov (CORS). The per-item
// collection.json on images-assets.nasa.gov has no CORS headers, so the asset
// list is read from images-api.nasa.gov/asset/<nasa_id> instead.
import { getJSON } from "./net.js";

export const API = "https://images-api.nasa.gov";

export const TOPICS = [
  { id: "apollo", title: "Apollo", q: "apollo", color: "#475569" },
  { id: "artemis", title: "Artemis", q: "artemis", color: "#7a4dff" },
  { id: "mars", title: "Mars", q: "mars rover", color: "#c2410c" },
  { id: "hubble", title: "Hubble", q: "hubble", color: "#1d4ed8" },
  { id: "webb", title: "James Webb", q: "james webb telescope", color: "#b45309" },
  { id: "iss", title: "Space Station", q: "international space station", color: "#0f766e" },
  { id: "spacewalk", title: "Spacewalks", q: "spacewalk", color: "#334155" },
  { id: "launch", title: "Launches", q: "launch", color: "#dc2626" },
  { id: "earth", title: "Earth", q: "earth from space", color: "#15803d" },
  { id: "sun", title: "The Sun", q: "solar dynamics observatory sun", color: "#ca8a04" },
  { id: "moon", title: "The Moon", q: "moon", color: "#64748b" },
  { id: "aeronautics", title: "Aeronautics", q: "aeronautics aircraft", color: "#0369a1" },
];
// Missions: a query plus the years the mission flew (narrows the archive).
export const MISSIONS = [
  { id: "apollo8", title: "Apollo 8", q: "apollo 8", color: "#475569" },
  { id: "apollo11", title: "Apollo 11", q: "apollo 11", color: "#1f2937" },
  { id: "apollo13", title: "Apollo 13", q: "apollo 13", color: "#7c2d12" },
  { id: "skylab", title: "Skylab", q: "skylab", color: "#365314" },
  { id: "shuttle", title: "Space Shuttle", q: "space shuttle", color: "#1e40af" },
  { id: "hubbleservicing", title: "Hubble servicing missions", q: "hubble servicing", color: "#1d4ed8" },
  { id: "voyager", title: "Voyager", q: "voyager", color: "#312e81" },
  { id: "cassini", title: "Cassini at Saturn", q: "cassini saturn", color: "#a16207" },
  { id: "newhorizons", title: "New Horizons", q: "new horizons pluto", color: "#6d28d9" },
  { id: "juno", title: "Juno at Jupiter", q: "juno jupiter", color: "#b45309" },
  { id: "perseverance", title: "Perseverance & Ingenuity", q: "perseverance rover", color: "#c2410c" },
  { id: "artemis1", title: "Artemis I", q: "artemis i", yearStart: 2022, color: "#7a4dff" },
  { id: "dart", title: "DART", q: "dart asteroid", color: "#0f766e" },
  { id: "osirisrex", title: "OSIRIS-REx", q: "osiris-rex", color: "#0e7490" },
];
export const CENTERS = ["JSC", "KSC", "GSFC", "JPL", "MSFC", "ARC", "AFRC", "LaRC", "GRC", "SSC", "HQ"];
export const topicById = (id) => TOPICS.find((t) => t.id === id) || MISSIONS.find((t) => t.id === id);

export function buildSearchURL({ q = "", page = 1, pageSize = 24, nasaId = "", yearStart = 0, yearEnd = 0, center = "" } = {}) {
  const p = new URLSearchParams();
  if (nasaId) p.set("nasa_id", nasaId);
  else {
    p.set("q", q); p.set("media_type", "video"); p.set("page", page); p.set("page_size", pageSize);
    if (yearStart) p.set("year_start", String(yearStart));
    if (yearEnd) p.set("year_end", String(yearEnd));
    if (center) p.set("center", center);
  }
  return `${API}/search?${p}`;
}

// NASA hrefs contain raw spaces and use http:// — fix both.
export function fixURL(href) {
  try { const u = new URL(href); u.protocol = "https:"; return u.href; } catch { return ""; }
}

export function toCard(it) {
  const d = (it.data && it.data[0]) || {};
  const links = it.links || [];
  const img = (re) => (links.find((l) => l.render === "image" && re.test(l.href)) || {}).href;
  const poster = fixURL(img(/~medium\.jpg$/i) || img(/~thumb\.jpg$/i) || img(/~small\.jpg$/i) || (links.find((l) => l.render === "image") || {}).href || "");
  const cap = links.find((l) => l.rel === "captions");
  const year = String(d.date_created || "").slice(0, 4);
  return {
    source: "nasa", id: d.nasa_id, title: d.title || d.nasa_id, year,
    sub: [year, d.center].filter(Boolean).join(" · "), poster, ratio: "16/9",
    description: d.description || d.description_508 || "",
    date: d.date_created || "", center: d.center || "",
    credit: d.photographer || d.secondary_creator || "",
    keywords: (d.keywords || []).slice(0, 10),
    captions: cap ? fixURL(cap.href) : "",
  };
}

export function parseSearch(json) {
  const c = (json && json.collection) || {};
  const items = (c.items || []).filter((it) => it.data && it.data[0] && it.data[0].media_type === "video").map(toCard);
  return { total: (c.metadata && c.metadata.total_hits) || 0, items, hasNext: (c.links || []).some((l) => l.rel === "next") };
}

const VARIANTS = [
  // rank = preference for "auto"; height is an estimate used for low/high choices
  { tag: "large", label: "Large (HD)", rank: 0, height: 720 },
  { tag: "medium", label: "Medium", rank: 1, height: 480 },
  { tag: "small", label: "Small", rank: 2, height: 360 },
  { tag: "preview", label: "Preview quality", rank: 3, height: 300 },
  { tag: "mobile", label: "Mobile (data saver)", rank: 4, height: 240 },
  { tag: "orig", label: "Original (very large)", rank: 5, height: 1080 },
];

// A malformed %-escape in a file name must not break the whole item.
const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
// asset JSON -> { qualities, subs }
export function pickAssets(json) {
  const hrefs = [...new Set(((json && json.collection && json.collection.items) || []).map((i) => fixURL(i.href)).filter(Boolean))];
  const qualities = [];
  for (const v of VARIANTS) {
    const h = hrefs.find((u) => new RegExp(`~${v.tag}\\.(mp4|m4v|webm)$`, "i").test(safeDecode(u)));
    if (h) qualities.push({ url: h, label: v.label, rank: v.rank, height: v.height, size: 0, mime: /\.webm$/i.test(h) ? "video/webm" : "video/mp4", tag: v.tag });
  }
  // Some items only have an un-suffixed mp4.
  if (!qualities.length) {
    const any = hrefs.find((u) => /\.(mp4|m4v)$/i.test(u));
    if (any) qualities.push({ url: any, label: "Video", rank: 0, height: 0, size: 0, mime: "video/mp4", tag: "video" });
  }
  qualities.sort((a, b) => b.height - a.height);
  const subs = hrefs.filter((u) => /\.(vtt|srt)$/i.test(u)).map((u) => ({ label: /\.srt$/i.test(u) ? "English (SRT)" : "English", lang: "en", url: u, name: safeDecode(u.split("/").pop()) }));
  return { qualities, subs };
}

export async function search(opts = {}, signal) {
  return parseSearch(await getJSON(buildSearchURL(opts), { signal }));
}
export async function getItem(nasaId, signal) {
  const [meta, assets] = await Promise.all([
    getJSON(buildSearchURL({ nasaId }), { signal }),
    getJSON(`${API}/asset/${encodeURIComponent(nasaId)}`, { signal }),
  ]);
  const found = parseSearch(meta).items[0];
  if (!found) { const e = new Error("This NASA video wasn't found."); e.code = "notfound"; throw e; }
  const { qualities, subs } = pickAssets(assets);
  if (found.captions && !subs.some((s) => s.url === found.captions)) subs.push({ label: "English", lang: "en", url: found.captions, name: found.captions.split("/").pop() });
  return {
    item: { ...found, type: "video", pageUrl: `https://images.nasa.gov/details/${encodeURIComponent(nasaId)}`, license: "Public domain (NASA media, US)", licenseUrl: "https://www.nasa.gov/nasa-brand-center/images-and-media/" },
    episodes: [{ key: "", title: found.title, duration: 0, qualities, subs }],
  };
}
