// Internet Archive: public-domain / openly licensed films and TV.
// Search: advancedsearch.php (CORS). Details: /metadata/<id> (CORS).
// Video plays from /download/<id>/<file> (range requests, no CORS needed for
// <video>). Subtitle text is fetched through /cors/<id>/<file>, the only
// Archive path that sends CORS headers for item files.
import { getJSON } from "./net.js";
import { webURL } from "../safe.js";
import { hideAdult } from "../../core/clean.js";

export const ARCHIVE = "https://archive.org";

export const COLLECTIONS = [
  { id: "feature_films", title: "Feature films", desc: "Classic public-domain movies", color: "#7a4dff" },
  { id: "classic_tv", title: "Classic TV", desc: "Vintage television series", color: "#e0405e" },
  { id: "animationandcartoons", title: "Cartoons", desc: "Animation & classic cartoons", color: "#f29d38" },
  { id: "silent_films", title: "Silent films", desc: "Chaplin, Keaton, Méliès and more", color: "#6b7280" },
  { id: "Film_Noir", title: "Film noir", desc: "Shadows, crime and detectives", color: "#334155" },
  { id: "SciFi_Horror", title: "Sci-fi & horror", desc: "B-movies and cult classics", color: "#16a34a" },
  { id: "Comedy_Films", title: "Comedy", desc: "Slapstick to screwball", color: "#eab308" },
  { id: "short_films", title: "Short films", desc: "Shorts from every era", color: "#0ea5e9" },
  { id: "prelinger", title: "Prelinger Archives", desc: "Ephemeral, industrial & educational films", color: "#a16207" },
  { id: "computerchronicles", title: "Computer Chronicles", desc: "The classic PBS computing show", color: "#2563eb" },
  { id: "FedFlix", title: "FedFlix", desc: "US government films", color: "#0f766e" },
  { id: "newsandpublicaffairs", title: "News & public affairs", desc: "Newsreels and public affairs", color: "#b91c1c" },
  { id: "film_scifi", title: "Sci-fi classics", desc: "Rockets, robots and saucers", color: "#0d9488" },
  { id: "silenthalloffame", title: "Silent Hall of Fame", desc: "Landmarks of the silent era", color: "#78716c" },
  { id: "vintage_cartoons", title: "Vintage cartoons", desc: "Popeye, Betty Boop, Superman…", color: "#ea580c" },
  { id: "open-film-trust", title: "Open movies", desc: "Blender films and other open movies", color: "#7c3aed" },
  { id: "culturalandacademicfilms", title: "Lectures & courses", desc: "University lectures and talks", color: "#1e40af", noSearch: true },
  { id: "educationalfilms", title: "Educational films", desc: "Classroom films of the 20th century", color: "#9a3412", noSearch: true },
];

// Hand-picked rows (Open Culture-style lists), verified on archive.org.
export const CURATED = [
  { id: "blender", title: "Blender open movies", desc: "Free (CC BY) animated films from the Blender Studio",
    ids: ["BigBuckBunny_124", "ElephantsDream", "Sintel", "Tears-of-Steel", "CosmosLaundromatFirstCycle", "agent327operationbarbershop", "Caminandes1LlamaDrama", "Caminandes2GranDillama", "CaminandesLlamigos"] },
  { id: "essentials", title: "Essential classics", desc: "Public-domain films everyone should see",
    ids: ["his_girl_friday", "Detour", "night_of_the_living_dead_dvd", "TheGeneral_201312", "MyMovie_20190318", "DasKabinettdesDoktorCaligariTheCabinetofDrCaligari", "Nosferatu_most_complete_version_93_mins.", "BattleshipPotemkin", "ChelovekskinoapparatomManWithAMovieCamera", "ThePhantomOfTheOpera_201612", "CarnivalofSouls", "ScarletStreet"] },
  { id: "noir", title: "Film noir nights", desc: "Detectives, dames and double-crosses",
    ids: ["Detour", "ScarletStreet", "Hitch_Hiker", "kansascityconfidencial", "his_girl_friday", "Charade_1953"] },
  { id: "toons", title: "Saturday-morning cartoons", desc: "Golden-age animation", kids: true,
    ids: ["POPEYEMeetsSindbadTheSailor1936", "Superman_cartoons", "bb_snow_white", "bb_minnie_the_moocher", "woody_woodpecker_pantry_panic", "felix_the_cat_the_goos_that_laid_the_golden_egg", "Felix_BoldKingCole", "GulliversTravels1939_201509", "BigBuckBunny_124", "Caminandes1LlamaDrama"] },
  { id: "scifi", title: "Retro sci-fi", desc: "Visions of the future from the past",
    ids: ["things_to_come_ipod", "teenagers_from_outerspace", "night_of_the_living_dead_dvd", "Tears-of-Steel"] },
  { id: "docs", title: "Documentaries", desc: "Real life on film", query: "subject:(documentary)", collection: "feature_films" },
];
export const curatedById = (id) => CURATED.find((c) => c.id === id);
export const collectionTitle = (id) => (COLLECTIONS.find((c) => c.id === id) || {}).title || id;

export const SORTS = [
  { id: "downloads desc", label: "Most popular" },
  { id: "addeddate desc", label: "Recently added" },
  { id: "year asc", label: "Oldest" },
  { id: "year desc", label: "Newest" },
  { id: "titleSorter asc", label: "Title A–Z" },
];

// Formats a browser can normally play, best first. rank: 0 = h.264 derivative
// made by the Archive (reliable), 1 = low-bitrate h.264, 2 = uploader's own MP4
// (codec unknown), 3 = WebM.
const FORMATS = {
  "h.264 hd": 0, "h.264": 0, "h.264 ia": 0, "hires mpeg4": 1, "512kb mpeg4": 1, "mpeg4": 2, "webm": 3,
};
const PLAYABLE_QUERY = 'format:(MPEG4 OR h.264 OR "512Kb MPEG4" OR "h.264 IA" OR "h.264 HD" OR WebM)';
const SCOPE = "collection:(" + COLLECTIONS.filter((c) => !c.noSearch).map((c) => c.id).join(" OR ") + ")";
// Searches skip the news collection: it's full of local-TV uploads that drown out films.
const SEARCH_SCOPE = "collection:(" + COLLECTIONS.filter((c) => !c.noSearch).map((c) => c.id).filter((id) => id !== "newsandpublicaffairs").join(" OR ") + ")";
const quoteTerm = (s) => '"' + String(s).replace(/["\\]/g, " ").trim() + '"';

// Escape Lucene specials in user text.
export const escapeQuery = (s) => String(s).replace(/([+\-!(){}[\]^"~*?:\\/]|&&|\|\|)/g, "\\$1").trim();

// opts: q (user text), collection, ids (exact identifiers), subjects / creators (for
// "Because you watched"), extra (raw Lucene, e.g. the Kids filter), sort, rows, page.
export function buildSearchURL({ q = "", collection = "", sort = "downloads desc", rows = 24, page = 1, broad = false, ids = null, subjects = null, creators = null, extra = "" } = {}) {
  const parts = [];
  const e = q ? escapeQuery(q) : "";
  // Match titles/subjects/creators first (relevant), full text only as a fallback.
  if (q) parts.push(broad ? `(${e})` : `(title:(${e}) OR subject:(${e}) OR creator:(${e}))`);
  if (ids && ids.length) parts.push(`identifier:(${ids.map(quoteTerm).join(" OR ")})`);
  const or = [];
  if (subjects && subjects.length) or.push(`subject:(${subjects.map(quoteTerm).join(" OR ")})`);
  if (creators && creators.length) or.push(`creator:(${creators.map(quoteTerm).join(" OR ")})`);
  if (or.length) parts.push("(" + or.join(" OR ") + ")");
  if (!(ids && ids.length)) parts.push(collection ? `collection:(${collection})` : q ? SEARCH_SCOPE : SCOPE);
  if (extra) parts.push("(" + extra + ")");
  parts.push("mediatype:(movies)", PLAYABLE_QUERY, "-access-restricted-item:(true)");
  const p = new URLSearchParams();
  p.set("q", parts.join(" AND "));
  for (const f of ["identifier", "title", "year", "date", "creator", "description", "downloads", "runtime", "collection", "subject"]) p.append("fl[]", f);
  p.set("rows", rows);
  p.set("page", page);
  p.append("sort[]", sort);
  p.set("output", "json");
  return `${ARCHIVE}/advancedsearch.php?${p}`;
}

// "1:31:44" | "20:33" | "85 min" | "6 minutes" | "5504.57" -> seconds
export function parseRuntime(v) {
  if (v == null || v === "") return 0;
  if (Array.isArray(v)) v = v[0];
  const s = String(v).trim().toLowerCase();
  let m = s.match(/^(\d+):(\d{1,2}):(\d{1,2})(?:\.\d+)?$/);
  if (m) return +m[1] * 3600 + +m[2] * 60 + +m[3];
  m = s.match(/^(\d+):(\d{1,2})(?:\.\d+)?$/);
  if (m) return +m[1] * 60 + +m[2];
  m = s.match(/^(\d+(?:\.\d+)?)$/);
  if (m) return Math.round(+m[1]);
  let t = 0;
  m = s.match(/(\d+(?:\.\d+)?)\s*h/); if (m) t += +m[1] * 3600;
  m = s.match(/(\d+(?:\.\d+)?)\s*m(?:in|inutes?)?\b/); if (m) t += +m[1] * 60;
  m = s.match(/(\d+(?:\.\d+)?)\s*s(?:ec|econds?)?\b/); if (m) t += +m[1];
  return Math.round(t);
}

const first = (v) => (Array.isArray(v) ? v[0] : v);
export const thumbURL = (id) => `${ARCHIVE}/services/img/${encodeURIComponent(id)}`;
export const downloadURL = (id, name) => `${ARCHIVE}/download/${encodeURIComponent(id)}/${name.split("/").map(encodeURIComponent).join("/")}`;
export const corsURL = (id, name) => `${ARCHIVE}/cors/${encodeURIComponent(id)}/${name.split("/").map(encodeURIComponent).join("/")}`;
const yearOf = (d) => { const y = String(first(d.year) || first(d.date) || "").match(/\d{4}/); return y ? y[0] : ""; };

export function toCard(d) {
  return {
    source: "archive", id: d.identifier, title: String(first(d.title) || d.identifier), year: yearOf(d),
    sub: [yearOf(d), first(d.creator)].filter(Boolean).join(" · "),
    poster: thumbURL(d.identifier), ratio: "16/9", runtime: parseRuntime(d.runtime),
    description: first(d.description) || "",
    subjects: [].concat(d.subject || []).flatMap((s) => String(s).split(/;\s*/)).filter(Boolean).slice(0, 8),
    collections: [].concat(d.collection || []),
    creator: first(d.creator) || "",
  };
}
// Keep a hand-picked order for identifier lists.
export function orderByIds(items, ids) {
  const pos = new Map(ids.map((id, i) => [id, i]));
  return items.slice().sort((a, b) => (pos.get(a.id) ?? 999) - (pos.get(b.id) ?? 999));
}

export function parseSearch(json) {
  const r = (json && json.response) || {};
  return { total: r.numFound || 0, items: hideAdult((r.docs || []).filter((d) => d.identifier), (d) => d).map(toCard) };
}

export function licenseName(url) {
  if (!url) return "";
  const u = String(url).toLowerCase();
  if (u.includes("publicdomain/zero")) return "CC0 (public domain dedication)";
  if (u.includes("publicdomain")) return "Public domain";
  const m = u.match(/licenses\/([a-z-]+)\/([\d.]+)/);
  if (m) return `CC ${m[1].toUpperCase()} ${m[2]}`;
  return "See licence";
}

const ext = (n) => (n.match(/\.([a-z0-9]+)$/i) || [, ""])[1].toLowerCase();
const VIDEO_EXT = /\.(mp4|m4v|webm|mov|ogv|mpeg|mpg|avi|mkv|flv|wmv|3gp|dv|vob)$/i;
const SUB_EXT = /\.(srt|vtt)$/i;
// Base name shared by an original and all its derivatives.
export function stripVideoName(n) {
  return n.replace(VIDEO_EXT, "").replace(/(_512kb|\.ia|_edit|\.hd|_hd)$/i, "");
}
function groupKey(f, byName, depth = 0) {
  if (depth < 4 && f.source === "derivative" && f.original && VIDEO_EXT.test(f.original) && byName[f.original]) return groupKey(byName[f.original], byName, depth + 1);
  return stripVideoName(f.name);
}
export function prettyName(base) {
  const name = base.split("/").pop().replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  return name;
}

// /metadata/<id> JSON -> { item, episodes:[{ key, title, duration, qualities, subs }] }
export function parseItem(json) {
  if (!json || !json.metadata) {
    const e = new Error(json && json.is_dark ? "This item has been removed from the Internet Archive." : "Item not found.");
    e.code = "notfound";
    throw e;
  }
  const m = json.metadata;
  const id = first(m.identifier);
  const files = json.files || [];
  const byName = Object.fromEntries(files.map((f) => [f.name, f]));
  const groups = new Map();
  for (const f of files) {
    const fmt = String(f.format || "").toLowerCase();
    if (!(fmt in FORMATS) || !/\.(mp4|m4v|webm)$/i.test(f.name)) continue;
    const key = groupKey(f, byName);
    if (!groups.has(key)) groups.set(key, { key, files: [], title: "" });
    const g = groups.get(key);
    g.files.push(f);
    if (f.title && !g.title) g.title = String(f.title);
  }
  const subFiles = files.filter((f) => SUB_EXT.test(f.name) && !/\.asr\.js$/.test(f.name));
  const episodes = [...groups.values()].map((g) => {
    const qualities = g.files.map((f) => {
      const fmt = String(f.format).toLowerCase();
      const height = +f.height || 0;
      const size = +f.size || 0;
      const fmtLabel = fmt === "mpeg4" ? "original MP4" : fmt === "512kb mpeg4" ? "low bitrate" : fmt === "webm" ? "WebM" : "h.264";
      return {
        url: downloadURL(id, f.name), name: f.name, height, size, rank: FORMATS[fmt], format: f.format,
        mime: ext(f.name) === "webm" ? "video/webm" : "video/mp4",
        label: [height ? height + "p" : "", fmtLabel].filter(Boolean).join(" · "),
        duration: parseRuntime(f.length),
      };
    }).sort((a, b) => (b.height - a.height) || (a.rank - b.rank) || (b.size - a.size));
    const duration = Math.max(0, ...qualities.map((q) => q.duration || 0));
    return { key: g.key, title: g.title || prettyName(g.key), duration, qualities, subs: [] };
  }).sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true, sensitivity: "base" }));

  for (const s of subFiles) {
    const base = s.name.replace(SUB_EXT, "").replace(/\.asr$/i, "");
    let target = episodes.find((e) => base === e.key) ||
      episodes.filter((e) => base.startsWith(e.key)).sort((a, b) => b.key.length - a.key.length)[0];
    if (!target && episodes.length === 1) target = episodes[0];
    if (!target) continue;
    const rest = s.name.slice(target.key.length);
    const auto = /\.asr\./i.test(s.name);
    const lm = rest.replace(SUB_EXT, "").match(/[._-]([a-z]{2,3})$/i);
    const lang = lm && !/^(asr)$/i.test(lm[1]) ? lm[1].toLowerCase() : (auto ? "en" : "");
    target.subs.push({
      label: (lang ? langName(lang) : "Subtitles") + (auto ? " (auto-generated)" : ""),
      lang, auto, name: s.name, url: corsURL(id, s.name),
    });
  }
  for (const e of episodes) e.subs.sort((a, b) => (a.auto - b.auto) || a.label.localeCompare(b.label));

  const item = {
    source: "archive", id, title: String(first(m.title) || id), year: yearOf(m),
    creator: [].concat(m.creator || []).join(", "),
    description: [].concat(m.description || []).join("\n"),
    runtime: parseRuntime(m.runtime) || (episodes.length === 1 ? episodes[0].duration : 0),
    poster: thumbURL(id), ratio: "16/9",
    license: licenseName(first(m.licenseurl)), licenseUrl: webURL(first(m.licenseurl)), // uploader-supplied: http(s) only
    collections: [].concat(m.collection || []),
    subjects: [].concat(m.subject || []).flatMap((s) => String(s).split(/;\s*/)).filter(Boolean).slice(0, 8),
    pageUrl: `${ARCHIVE}/details/${encodeURIComponent(id)}`,
    type: episodes.length > 1 ? "series" : "movie",
  };
  return { item, episodes };
}

const LANG = { en: "English", es: "Spanish", fr: "French", de: "German", it: "Italian", pt: "Portuguese", nl: "Dutch", ru: "Russian", ja: "Japanese",
  zh: "Chinese", ko: "Korean", ar: "Arabic", eng: "English", spa: "Spanish", fre: "French", fra: "French", ger: "German", deu: "German", ita: "Italian" };
const langName = (c) => LANG[c] || c.toUpperCase();

/* --------------------------------------------------------------- network */

export async function search(opts = {}, signal) {
  const res = parseSearch(await getJSON(buildSearchURL(opts), { signal }));
  const empty = Array.isArray(res) ? !res.length : res && Array.isArray(res.items) ? !res.items.length : false;
  if (opts.q && !opts.broad && empty && (opts.page || 1) === 1) return parseSearch(await getJSON(buildSearchURL({ ...opts, broad: true }), { signal }));
  return res;
}
export async function getItem(id, signal) {
  return parseItem(await getJSON(`${ARCHIVE}/metadata/${encodeURIComponent(id)}`, { signal, timeout: 20000 }));
}
