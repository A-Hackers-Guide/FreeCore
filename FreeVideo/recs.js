// Recommendations and the Kids filter, computed on this device only.
// Pure functions: unit-tested in node.
//
// Every watched item leaves a few "terms" behind (subjects, creator,
// collection, NASA keywords, PeerTube tags...). A taste profile weights those
// terms by recency, finishing and thumbs up/down; candidates are scored by how
// many of their terms you like. Nothing leaves the device.

const GENERIC = new Set(["movies", "moviesandfilms", "feature_films", "film", "films", "movie", "video", "videos", "public domain", "publicdomain",
  "opensource_movies", "community", "stream_only", "nasa", "feature film", "feature films", "full movie", "classic", "classics", "hd", "1080p", "720p"]);

export function normTerm(t) {
  return String(t || "").toLowerCase().replace(/[“”"']/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
}

// meta: { subjects, collections, creator, keywords, tags, category } -> unique terms
export function termsOf(meta = {}) {
  const out = new Set();
  const add = (prefix, v) => { const n = normTerm(v); if (n && n.length > 1 && !GENERIC.has(n) && !/^fav-/.test(n)) out.add(prefix + n); };
  for (const s of [].concat(meta.subjects || [], meta.keywords || [], meta.tags || [])) add("", s);
  for (const c of [].concat(meta.collections || [])) add("col:", c);
  for (const c of String(meta.creator || "").split(/[,;]\s*/)) add("by:", c);
  if (meta.category) add("cat:", meta.category);
  return [...out].slice(0, 24);
}

const DAY = 86400000;
// history: [{ key, at, terms }], ratings: { key: 1 | -1 }, finished: { key: ts }
export function buildTaste(history = [], ratings = {}, finished = {}, now = Date.now()) {
  const w = new Map();
  for (const e of history) {
    if (!e.terms || !e.terms.length) continue;
    const age = Math.max(0, (now - (e.at || now)) / DAY);
    let f = Math.pow(0.5, age / 30);          // half-life: a month
    const r = ratings[e.key];
    if (r === 1) f *= 2.2; else if (r === -1) f *= -2;
    else if (finished[e.key]) f *= 1.4;
    for (const t of e.terms) w.set(t, (w.get(t) || 0) + f);
  }
  return w;
}

export function scoreTerms(taste, terms = []) {
  if (!terms.length) return 0;
  let s = 0;
  for (const t of terms) s += taste.get(t) || 0;
  return s / Math.sqrt(terms.length);
}

// Rank cards ({ key?, source, id, terms }) excluding already-watched keys.
export function rankCandidates(taste, cards, exclude = new Set()) {
  return cards
    .filter((c) => !exclude.has(c.key || `${c.source}:${c.id}`))
    .map((c, i) => ({ c, s: scoreTerms(taste, c.terms || []), i }))
    .sort((a, b) => (b.s - a.s) || (a.i - b.i))
    .map((x) => x.c);
}

export function topTerms(taste, n = 5, { plainOnly = false } = {}) {
  return [...taste.entries()].filter(([t, v]) => v > 0 && (!plainOnly || !t.includes(":"))).sort((a, b) => b[1] - a[1]).slice(0, n).map(([t]) => t);
}

// Your own files, your own server and pasted links are private: their terms
// (folder names, server genres / tags / studios) may rank results on this
// device, but never go into a search sent to an online catalogue.
export const PRIVATE_SOURCES = new Set(["local", "jellyfin", "stream"]);
const sourceOf = (e) => (e && (e.source || String(e.key || "").split(":")[0])) || "";
export const publicHistory = (history = []) => history.filter((e) => e && !PRIVATE_SOURCES.has(sourceOf(e)));

// The "Because you watched X" seed: the latest public item with terms you didn't dislike.
export function becauseSeed(history = [], ratings = {}) {
  const e = publicHistory(history).find((x) => x.terms && x.terms.some((t) => !t.startsWith("col:")) && ratings[x.key] !== -1);
  if (!e) return null;
  const plain = e.terms.filter((t) => !t.includes(":"));
  const by = e.terms.filter((t) => t.startsWith("by:")).map((t) => t.slice(3));
  return { entry: e, subjects: plain.slice(0, 4), creators: by.slice(0, 2) };
}

/* ------------------------------------------------------------------ Kids */

export const KIDS_ARCHIVE_COLLECTIONS = ["animationandcartoons", "vintage_cartoons", "classic_cartoons", "more_animation", "open-film-trust"];
const BLOCK_COLLECTIONS = new Set(["film_noir", "scifi_horror", "film_scifi", "newsandpublicaffairs", "prelinger", "ephemera", "educationalfilms", "fedflix", "feature_films_unsorted"]);
const BLOCK_WORDS = /\b(horror|noir|crime|murder|kill|sex|sexual|adult|nude|nudity|erotic|violence|violent|gore|blood|war|exploitation|drug|drugs|reefer|zombie|vampire|devil|satan|gangster|mature|18\+|nsfw)\b/i;
// PeerTube categories considered family friendly: 13 Education, 15 Science & Technology, 16 Animals, 17 Kids.
export const KIDS_PEERTUBE_CATEGORIES = [13, 15, 16, 17];
const KIDS_RATINGS = /^(G|TV-Y|TV-Y7|TV-Y7-FV|TV-G|PG|U|0|6|7|FSK-0|FSK-6|ALL|E|APPROVED)$/i;

// item: { source, collections, subjects, title, description, nsfw, category, official }
export function kidsAllowed(item = {}) {
  const text = [item.title, ...(item.subjects || []), ...(item.keywords || []), ...(item.tags || []), ...(item.categories || [])].join(" ");
  if (item.nsfw) return false;
  if (BLOCK_WORDS.test(text)) return false;
  switch (item.source) {
    case "archive": {
      const cols = (item.collections || []).map((c) => c.toLowerCase());
      if (cols.some((c) => BLOCK_COLLECTIONS.has(c))) return false;
      return cols.some((c) => KIDS_ARCHIVE_COLLECTIONS.includes(c)) || /\b(children|kids|cartoon|family|animation)\b/i.test(text);
    }
    case "nasa": return true;
    case "peertube": return item.category == null || KIDS_PEERTUBE_CATEGORIES.includes(+item.category);
    case "jellyfin": return !!item.official && KIDS_RATINGS.test(String(item.official).trim());
    case "commons": return /\b(animation|animated|cartoon|nature|animals?|space|science|education)\b/i.test(text);
    case "loc": return /\b(animat\w*|cartoons?|children|puppet\w*)\b/i.test(text);
    case "local": return false; // your own files: allowed only if the Kids profile opts in
    default: return false;
  }
}

// Extra Archive query restricting searches for a Kids profile.
export function kidsArchiveQuery() {
  return `(collection:(${KIDS_ARCHIVE_COLLECTIONS.join(" OR ")}) OR subject:(children OR kids OR cartoon OR family)) AND -subject:(horror OR crime OR war OR noir OR adult OR sex OR violence) AND -collection:(Film_Noir OR SciFi_Horror OR film_scifi)`;
}

// The terms of a search-result card (same mapping the watch page uses).
export function cardTerms(c = {}) {
  return termsOf({
    subjects: [].concat(c.subjects || [], c.categories || [], c.genres || []),
    keywords: c.keywords, tags: c.tags, collections: c.collections,
    creator: c.creator || "", category: c.category != null ? String(c.category) : "",
  });
}

/* --------------------------------------------------------- maturity limit */

// Ratings mapped to a level: 0 all ages, 1 PG, 2 PG-13 / 12, 3 R / 15, 4 adults only.
const RATING_LEVEL = [
  [/^(G|U|TV-Y|TV-Y7|TV-Y7-FV|TV-G|E|ALL|APPROVED|PASSED|0|FSK-?0|K-?3|AL|TP|6|FSK-?6)$/i, 0],
  [/^(PG|TV-PG|7|8|9|10|FSK-?\d?)$/i, 1],
  [/^(PG-?13|12|12A|13|14|TV-14|M|FSK-?12|K-?12)$/i, 2],
  [/^(R|15|16|MA|TV-MA|FSK-?16|K-?16|18A)$/i, 3],
  [/^(NC-?17|18|R18|X|XXX|FSK-?18|K-?18|ADULT|AO)$/i, 4],
];
export function ratingLevel(r) {
  const s = String(r || "").trim().replace(/^(rated|us:|usa:|uk:|de:)\s*/i, "").replace(/\s+/g, "");
  if (!s || /^(NR|UNRATED|NOTRATED|N\/A)$/i.test(s)) return -1;
  for (const [re, lv] of RATING_LEVEL) if (re.test(s)) return lv;
  return -1;
}
// Unknown / unrated passes (we can only filter what has a rating).
export function ratingAllowed(rating, max) {
  if (!max) return true;
  const lv = ratingLevel(rating), cap = ratingLevel(max);
  return lv < 0 || cap < 0 || lv <= cap;
}
