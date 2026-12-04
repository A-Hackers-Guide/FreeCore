// Classics explorer over the Internet Archive's free film & TV collections
// (feature_films, classic_tv, prelinger, silent films, noir...), with decade
// and genre facets and a "random classic" pick. Uses archive.js search.
import * as archive from "./archive.js";

export const CLASSIC_COLLECTIONS = [
  { id: "feature_films", title: "Feature films" },
  { id: "classic_tv", title: "Classic TV" },
  { id: "prelinger", title: "Prelinger Archives" },
  { id: "silent_films", title: "Silent films" },
  { id: "Film_Noir", title: "Film noir" },
  { id: "Comedy_Films", title: "Comedy" },
  { id: "SciFi_Horror", title: "Sci-fi & horror" },
  { id: "short_films", title: "Short films" },
  { id: "animationandcartoons", title: "Cartoons" },
];
export const DECADES = [1900, 1910, 1920, 1930, 1940, 1950, 1960, 1970, 1980];
export const GENRES = [
  { id: "comedy", title: "Comedy", terms: ["comedy", "comedies", "slapstick"] },
  { id: "drama", title: "Drama", terms: ["drama", "melodrama"] },
  { id: "western", title: "Western", terms: ["western", "westerns", "cowboy"] },
  { id: "mystery", title: "Mystery & crime", terms: ["mystery", "detective", "crime"], adult: true },
  { id: "horror", title: "Horror", terms: ["horror"], adult: true },
  { id: "scifi", title: "Science fiction", terms: ["science fiction", "sci-fi"] },
  { id: "romance", title: "Romance", terms: ["romance", "romantic comedy"] },
  { id: "adventure", title: "Adventure", terms: ["adventure", "action"] },
  { id: "documentary", title: "Documentary", terms: ["documentary"] },
  { id: "musical", title: "Musical", terms: ["musical", "music"] },
  { id: "animation", title: "Animation", terms: ["animation", "cartoon", "cartoons"] },
  { id: "family", title: "Family", terms: ["family", "children"] },
];
const q = (s) => '"' + String(s).replace(/["\\]/g, " ") + '"';

// Extra Lucene for archive.search: decade (e.g. 1950) and genre id.
export function facetQuery({ decade = 0, genre = "" } = {}) {
  const parts = [];
  if (decade) parts.push(`year:[${decade} TO ${decade + 9}]`);
  const g = GENRES.find((x) => x.id === genre);
  if (g) parts.push(`subject:(${g.terms.map(q).join(" OR ")})`);
  return parts.join(" AND ");
}

// Pick a random page index (1-based) for rows=1 within the first `cap` results.
export const randomPage = (total, rnd = Math.random, cap = 5000) => 1 + Math.floor(rnd() * Math.max(1, Math.min(total, cap)));

// search: (opts) => Promise<{ items, total }> (the app's cached, Kids-aware archive search)
export async function randomClassic({ collection = "feature_films", decade = 0, genre = "" } = {}, search = archive.search, rnd = Math.random) {
  const extra = facetQuery({ decade, genre });
  const base = { collection, extra, sort: "downloads desc" };
  const head = await search({ ...base, rows: 1, page: 1 });
  if (!head.total) return null;
  // Favour well-loved films: pick among the top 40% by popularity, at least 50.
  const pool = Math.max(1, Math.min(head.total, Math.max(50, Math.round(head.total * 0.4))));
  const page = randomPage(pool, rnd);
  if (page === 1) return head.items[0] || null;
  const res = await search({ ...base, rows: 1, page });
  return res.items[0] || head.items[0] || null;
}
