// Pure logic for smart playlists and mixes (no DOM; tested in Node).
//
// A smart playlist is { match, sort, limit, pool } where `match` is a group:
//   { op: "and" | "or", rules: [ condition | group, ... ] }
//   condition: { field, cmp, value }
// Old single-rule playlists ({ rule, value }) are converted by fromLegacy().

export const FIELDS = {
  title: { label: "Title", type: "text" },
  artist: { label: "Artist", type: "text" },
  albumArtist: { label: "Album artist", type: "text" },
  album: { label: "Album", type: "text" },
  genre: { label: "Genre", type: "text" },
  year: { label: "Year", type: "num" },
  duration: { label: "Length (minutes)", type: "num" },
  plays: { label: "Play count", type: "num" },
  skips: { label: "Skips (skipped early)", type: "num" },
  lastPlayed: { label: "Last played (days ago)", type: "days" },
  added: { label: "Added (days ago)", type: "days" },
  rating: { label: "Rating (stars)", type: "num" },
  bpm: { label: "Tempo (BPM)", type: "num" },
  liked: { label: "Liked", type: "bool" },
  source: { label: "Source", type: "enum", options: [["local", "Your library"], ["archive", "Internet Archive"], ["book", "Audiobook"], ["podcast", "Podcast"]] },
};
export const CMPS = {
  text: [["has", "contains"], ["not", "doesn't contain"], ["is", "is"], ["starts", "starts with"], ["empty", "is empty"]],
  num: [["gte", "at least"], ["lte", "at most"], ["eq", "is"], ["between", "between"], ["empty", "is unknown"]],
  days: [["lt", "less than"], ["gt", "more than"], ["never", "never"]],
  bool: [["yes", "yes"], ["no", "no"]],
  enum: [["is", "is"], ["isnt", "is not"]],
};
export const SORTS = [["none", "As found"], ["plays", "Most played"], ["recent", "Recently played"], ["added", "Recently added"], ["rating", "Highest rated"], ["skips", "Most skipped"],
  ["title", "Title"], ["artist", "Artist"], ["year", "Newest year"], ["random", "Random"]];

const nrm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").trim();
const DAY = 86400e3;

// ctx: { plays(id) -> n, last(id) -> ms or 0, rating(id) -> 0..5, liked(id) -> bool, skips(id) -> n (optional), now }
function value(t, field, ctx) {
  switch (field) {
    case "plays": return ctx.plays(t.id) || 0;
    case "skips": return ctx.skips ? ctx.skips(t.id) || 0 : 0;
    case "lastPlayed": return ctx.last(t.id) || 0;
    case "rating": return ctx.rating(t.id) || 0;
    case "liked": return !!ctx.liked(t.id);
    case "duration": return t.duration ? t.duration / 60 : NaN;
    case "year": { const y = parseInt(t.year, 10); return isNaN(y) ? NaN : y; }
    case "bpm": return t.bpm ? +t.bpm : NaN;
    case "added": return t.added || 0;
    case "source": return t.kind;
    default: return t[field];
  }
}
export function testCondition(c, t, ctx) {
  const f = FIELDS[c.field];
  if (!f) return false;
  const v = value(t, c.field, ctx);
  const now = ctx.now || Date.now();
  switch (f.type) {
    case "text": {
      const a = nrm(v), b = nrm(c.value);
      if (c.cmp === "empty") return !a;
      if (!b) return true;
      return c.cmp === "not" ? !a.includes(b) : c.cmp === "is" ? a === b : c.cmp === "starts" ? a.startsWith(b) : a.includes(b);
    }
    case "num": {
      if (c.cmp === "empty") return !isFinite(v) || (c.field === "rating" && !v);
      if (!isFinite(v)) return false;
      const [x, y] = String(c.value ?? "").split(/\s*(?:-|–|to|and)\s*/).map(Number);
      if (c.cmp === "between") return v >= (isFinite(x) ? x : -Infinity) && v <= (isFinite(y) ? y : isFinite(x) ? x : Infinity);
      if (!isFinite(x)) return true;
      return c.cmp === "lte" ? v <= x : c.cmp === "eq" ? Math.abs(v - x) < 1e-9 || (c.field === "duration" && Math.round(v) === x) : v >= x;
    }
    case "days": {
      if (c.cmp === "never") return !v;
      if (!v) return false;
      const ago = (now - v) / DAY, n = +c.value || 0;
      return c.cmp === "gt" ? ago > n : ago < n;
    }
    case "bool": return c.cmp === "no" ? !v : !!v;
    case "enum": return c.cmp === "isnt" ? v !== c.value : v === c.value;
  }
  return false;
}
export function testGroup(g, t, ctx, depth = 0) {
  if (!g || !Array.isArray(g.rules) || !g.rules.length || depth > 8) return true;
  const test = (r) => (r && r.rules ? testGroup(r, t, ctx, depth + 1) : testCondition(r, t, ctx));
  return g.op === "or" ? g.rules.some(test) : g.rules.every(test);
}

export function sortTracks(list, sort, ctx, seed = Date.now()) {
  const out = list.slice();
  const by = {
    plays: (a, b) => (ctx.plays(b.id) || 0) - (ctx.plays(a.id) || 0) || (ctx.last(b.id) || 0) - (ctx.last(a.id) || 0),
    recent: (a, b) => (ctx.last(b.id) || 0) - (ctx.last(a.id) || 0),
    added: (a, b) => (b.added || 0) - (a.added || 0),
    rating: (a, b) => (ctx.rating(b.id) || 0) - (ctx.rating(a.id) || 0) || (ctx.plays(b.id) || 0) - (ctx.plays(a.id) || 0),
    title: (a, b) => nrm(a.title).localeCompare(nrm(b.title)),
    artist: (a, b) => nrm(a.artist).localeCompare(nrm(b.artist)) || nrm(a.album).localeCompare(nrm(b.album)) || (a.track || 0) - (b.track || 0),
    year: (a, b) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0),
    skips: (a, b) => (ctx.skips ? (ctx.skips(b.id) || 0) - (ctx.skips(a.id) || 0) : 0),
  }[sort];
  if (by) return out.sort(by);
  if (sort === "random") return seededShuffle(out, seed);
  return out;
}
export function applyRules(def, pool, ctx) {
  const hits = pool.filter((t) => testGroup(def.match, t, ctx));
  return sortTracks(hits, def.sort || "none", ctx).slice(0, def.limit || 100);
}

// Old one-rule smart playlists -> the rule tree.
export function fromLegacy(def) {
  if (def.match) return def;
  const v = String(def.value || "").trim();
  const g = (rules, sort = "none") => ({ ...def, match: { op: "and", rules }, sort });
  switch (def.rule) {
    case "most": return g([{ field: "plays", cmp: "gte", value: "1" }], "plays");
    case "recentPlayed": return g([{ field: "lastPlayed", cmp: "lt", value: "3650" }], "recent");
    case "recentAdded": return g([{ field: "added", cmp: "lt", value: String(+v || 30) }], "added");
    case "never": return g([{ field: "plays", cmp: "lte", value: "0" }]);
    case "liked": return g([{ field: "liked", cmp: "yes", value: "" }]);
    case "genre": return g([{ field: "genre", cmp: "has", value: v }]);
    case "artist": return g([{ field: "artist", cmp: "has", value: v }]);
    case "year": return g([{ field: "year", cmp: "between", value: v }]);
    case "long": return g([{ field: "duration", cmp: "gte", value: String(+v || 6) }]);
    default: return g([]);
  }
}
// One line summary: "Genre contains jazz and rating at least 4".
export function describe(group, depth = 0) {
  if (!group || !group.rules || !group.rules.length) return "All songs";
  const joiner = group.op === "or" ? " or " : " and ";
  return group.rules.map((r) => {
    if (r.rules) return "(" + describe(r, depth + 1) + ")";
    const f = FIELDS[r.field];
    if (!f) return "?";
    const cmp = (CMPS[f.type].find(([k]) => k === r.cmp) || ["", ""])[1];
    const val = f.type === "bool" || r.cmp === "empty" || r.cmp === "never" ? "" : " " + (f.type === "enum" ? ((f.options.find(([k]) => k === r.value) || [0, r.value])[1]) : r.value);
    return `${f.label.replace(/ \(.*\)$/, "")} ${cmp}${val}`.trim();
  }).join(joiner);
}

/* --------------------------------------------------------------- mixes */
// Small deterministic PRNG (mulberry32) so a "daily" mix stays the same all day.
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function seededShuffle(list, seed) {
  const r = rng(seed), a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const daySeed = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();

// Groups songs you know (library, liked, played) into up to `max` mixes by
// genre (or artist when genres are missing). Each mix favours songs you play
// and like, keeps some you haven't heard in a while and never puts the same
// artist twice in a row.
export function dailyMixes(tracks, ctx, { max = 6, size = 30, seed = daySeed() } = {}) {
  const r = rng(seed);
  const key = (t) => nrm(String(t.genre || "").split(/[;,/]/)[0]) || "";
  const groups = new Map();
  for (const t of tracks) {
    if (!t || t.kind === "radio" || t.kind === "url" || t.kind === "podcast" || t.kind === "book") continue;
    const k = key(t);
    if (!k) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  // Without genres, fall back to artist families.
  if (groups.size < 2) {
    groups.clear();
    for (const t of tracks) {
      if (!t || !t.artist || t.kind === "radio" || t.kind === "url" || t.kind === "podcast" || t.kind === "book") continue;
      const k = "@" + nrm(t.artist);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(t);
    }
  }
  const score = (t) => (ctx.plays(t.id) || 0) * 2 + (ctx.liked(t.id) ? 6 : 0) + (ctx.rating(t.id) || 0) * 2;
  const ranked = [...groups.entries()].filter(([, l]) => l.length >= 4)
    .map(([k, l]) => ({ k, l, s: l.reduce((a, t) => a + score(t), 0) + l.length * 0.5 }))
    .sort((a, b) => b.s - a.s).slice(0, max);
  return ranked.map(({ k, l }, i) => {
    const weighted = l.map((t) => ({ t, w: (score(t) + 1) * (0.5 + r()) })).sort((a, b) => b.w - a.w).map((x) => x.t);
    const picked = spreadArtists(weighted.slice(0, size));
    const artists = [...new Set(picked.map((t) => t.artist).filter(Boolean))].slice(0, 3);
    const name = k.startsWith("@") ? (picked[0] && picked[0].artist) || "Mix" : k.replace(/\b\w/g, (c) => c.toUpperCase());
    return { id: "mix" + (i + 1), title: `Daily Mix ${i + 1}`, label: name, sub: artists.join(", "), tracks: picked };
  });
}
export function spreadArtists(list) {
  const pool = list.slice(), out = [];
  while (pool.length) {
    const last = out.length ? out[out.length - 1].artist : null;
    let k = pool.findIndex((t) => !last || t.artist !== last);
    if (k < 0) k = 0;
    out.push(pool.splice(k, 1)[0]);
  }
  return out;
}
// Songs you loved (liked, 4+ stars or 5+ plays) but haven't played for `days`.
export function forgottenFavourites(tracks, ctx, { days = 60, now = Date.now(), limit = 50 } = {}) {
  return tracks.filter((t) => {
    const loved = ctx.liked(t.id) || (ctx.rating(t.id) || 0) >= 4 || (ctx.plays(t.id) || 0) >= 5;
    const last = ctx.last(t.id) || 0;
    return loved && last && now - last > days * DAY;
  }).sort((a, b) => (ctx.last(a.id) || 0) - (ctx.last(b.id) || 0)).slice(0, limit);
}
