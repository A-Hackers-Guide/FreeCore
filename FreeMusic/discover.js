// Discover: ways into music you don't know yet, all free and legal.
//   For you      daily mixes from your library, likes and plays (same mix all
//                day), forgotten favourites, and "because you listen to X":
//                similar artists from ListenBrainz (open data) looked up in the
//                Internet Archive's free collections
//   Moods        focus, workout, sleep, chill… mixes from curated collections
//   Genres       a genre explorer with short descriptions written for FreeMusic,
//                free albums, live stations and related genres
//   On this day  music history from Wikipedia's "on this day" feed
//   New          the newest netlabel and Free Music Archive uploads
// Every Internet Archive query is limited to the curated free-music
// collections (sources.js LEGAL), never to licence fields alone.
import { h, icon, clear, fetchJSON, cached, toast, shuffleArray } from "../core/core.js";
import * as P from "./player.js";
import { liked, plural } from "./store.js";
import { archiveSearch, archiveItem, LEGAL, searchStations } from "./sources.js";
import { libraryTracks } from "./library.js";
import { ruleContext } from "./smart.js";
import { dailyMixes, forgottenFavourites, daySeed } from "./rules.js";
import { mb } from "./info.js";
import { tile, stationTile, emptyState, skeletonTiles, skeletonRows, loadInto, section, btn, friendly, go, playlistArt, trackList } from "./ui.js";

const TABS = [["you", "For you"], ["moods", "Moods"], ["genres", "Genres"], ["today", "On this day"], ["new", "New"]];
const q = (s) => `"${String(s).replace(/["\\]/g, "")}"`;
const subj = (...words) => `subject:(${words.map(q).join(" OR ")})`;

/* ------------------------------------------------------------ moods */
export const MOODS = [
  { id: "focus", name: "Deep focus", icon: "🎧", sub: "Calm instrumentals that stay out of the way", q: subj("ambient", "minimal", "instrumental", "piano", "lo-fi", "downtempo") },
  { id: "workout", name: "Workout", icon: "🏃", sub: "Driving beats to keep you moving", q: subj("techno", "drum and bass", "electro", "house", "punk", "breakbeat", "dubstep") },
  { id: "sleep", name: "Sleep", icon: "🌙", sub: "Slow, soft and quiet", q: subj("drone", "ambient", "lullaby", "dark ambient", "meditation") },
  { id: "chill", name: "Chill", icon: "🌴", sub: "Laid-back grooves", q: subj("chillout", "trip-hop", "lounge", "downtempo", "dub") },
  { id: "party", name: "Party", icon: "🎉", sub: "Dance floor fillers", q: subj("dance", "disco", "funk", "house", "electro swing") },
  { id: "study", name: "Study classics", icon: "📚", sub: "Public-domain classical for reading and studying", q: "collection:(musopen) AND " + subj("piano", "baroque", "classical", "chamber music", "sonata") },
  { id: "morning", name: "Morning coffee", icon: "☕", sub: "Acoustic, warm and gentle", q: subj("acoustic", "folk", "singer-songwriter", "indie folk") },
  { id: "rainy", name: "Rainy day", icon: "🌧", sub: "Moody jazz, blues and slowcore", q: subj("jazz", "blues", "slowcore", "post-rock") },
  { id: "throwback", name: "Way back", icon: "📻", sub: "Records from the 1900s to the 1950s", q: "collection:(georgeblood OR 78rpm)" },
  { id: "live", name: "Live energy", icon: "🎸", sub: "The crowd, the jams, the long solos", q: "collection:(etree)" },
];

/* ------------------------------------------------------------ genres */
// Descriptions written for FreeMusic. `s`: Internet Archive subjects,
// `tag`: Radio Browser tag, `rel`: related genre ids.
export const GENRE_INFO = [
  { id: "jazz", name: "Jazz", tag: "jazz", s: ["jazz", "bebop", "swing", "free jazz"], rel: ["blues", "soul", "latin"], d: "Born in New Orleans around 1900 from blues, ragtime and brass bands. Built on improvisation and swing: musicians take a tune and reinvent it every night." },
  { id: "blues", name: "Blues", tag: "blues", s: ["blues", "delta blues", "chicago blues"], rel: ["jazz", "rock", "soul"], d: "Twelve bars, three chords and a lot of feeling. From the Mississippi Delta to Chicago's electric clubs, it's the root of rock, soul and much of pop." },
  { id: "rock", name: "Rock", tag: "rock", s: ["rock", "indie rock", "garage rock", "hard rock"], rel: ["punk", "metal", "blues"], d: "Guitars, bass and drums turned loud. From 1950s rock'n'roll to garage bands recording in basements today." },
  { id: "punk", name: "Punk", tag: "punk", s: ["punk", "hardcore", "post-punk", "pop punk"], rel: ["rock", "metal", "electronic"], d: "Short, fast and do-it-yourself. Punk proved you don't need a label or lessons to make a record, and netlabels are full of that spirit." },
  { id: "metal", name: "Metal", tag: "metal", s: ["metal", "doom metal", "black metal", "heavy metal"], rel: ["rock", "punk"], d: "Heavy riffs, big drums and serious volume, from doom's slow crawl to black metal's blizzards." },
  { id: "electronic", name: "Electronic", tag: "electronic", s: ["electronic", "idm", "synthpop", "electronica"], rel: ["techno", "ambient", "house"], d: "Music made with synthesizers, drum machines and computers. Creative Commons netlabels have released thousands of electronic albums since the early 2000s." },
  { id: "techno", name: "Techno", tag: "techno", s: ["techno", "minimal techno", "detroit techno"], rel: ["house", "electronic"], d: "Repetitive, hypnotic and machine-made, born in Detroit in the 1980s and raised in Berlin's clubs." },
  { id: "house", name: "House", tag: "house", s: ["house", "deep house", "tech house"], rel: ["techno", "disco", "electronic"], d: "Four-on-the-floor kick drums and soulful hooks, from Chicago warehouses to every dance floor." },
  { id: "ambient", name: "Ambient", tag: "ambient", s: ["ambient", "drone", "dark ambient", "field recording"], rel: ["electronic", "classical", "experimental"], d: "Music as atmosphere: textures, drones and slow change. Great for focus, reading and sleep." },
  { id: "hiphop", name: "Hip hop", tag: "hip hop", s: ["hip hop", "hip-hop", "rap", "instrumental hip hop"], rel: ["soul", "funk", "electronic"], d: "Beats, samples and rhymes, born at block parties in the Bronx. Netlabels host lots of instrumental beats and underground rap." },
  { id: "soul", name: "Soul & funk", tag: "soul", s: ["soul", "funk", "rhythm and blues", "r&b"], rel: ["jazz", "hiphop", "disco"], d: "Gospel feeling meets rhythm and blues; funk tightens it into the groove." },
  { id: "disco", name: "Disco", tag: "disco", s: ["disco", "nu disco", "italo disco"], rel: ["house", "soul"], d: "Strings, basslines and mirror balls from the 1970s, still alive in today's nu-disco edits." },
  { id: "folk", name: "Folk", tag: "folk", s: ["folk", "traditional", "folk rock", "americana"], rel: ["country", "acoustic", "world"], d: "Songs passed from person to person, and new songs written the same way: voices, guitars, fiddles and stories." },
  { id: "country", name: "Country & old-time", tag: "country", s: ["country", "old-time", "bluegrass", "hillbilly"], rel: ["folk", "blues"], d: "Fiddles, banjos and close harmonies; the Great 78 Project holds many of the earliest recordings." },
  { id: "acoustic", name: "Acoustic & singer-songwriter", tag: "acoustic", s: ["acoustic", "singer-songwriter", "indie folk"], rel: ["folk", "rock"], d: "One voice, one instrument, nowhere to hide." },
  { id: "classical", name: "Classical", tag: "classical", s: ["classical", "symphony", "piano", "baroque", "opera"], rel: ["ambient", "jazz"], d: "Five centuries of written music, from Bach's counterpoint to Debussy's colours. Musopen's recordings are in the public domain." },
  { id: "latin", name: "Latin", tag: "latin", s: ["latin", "salsa", "bossa nova", "cumbia", "tango", "son"], rel: ["jazz", "world"], d: "From Havana and Rio to Buenos Aires: clave rhythms, bossa nova's hush and tango's drama." },
  { id: "reggae", name: "Reggae & dub", tag: "reggae", s: ["reggae", "dub", "ska", "rocksteady"], rel: ["world", "hiphop"], d: "Jamaica's offbeat skank, and dub's echo-drenched remixes that invented the remix." },
  { id: "world", name: "World", tag: "world music", s: ["world", "african", "afrobeat", "celtic", "indian classical", "klezmer"], rel: ["folk", "latin", "reggae"], d: "A catch-all for the planet's traditions: highlife, ragas, celtic reels, klezmer and much more." },
  { id: "experimental", name: "Experimental", tag: "experimental", s: ["experimental", "noise", "avant-garde", "musique concrete"], rel: ["ambient", "electronic"], d: "Music that asks what music can be: tape loops, noise, found sounds and unusual instruments." },
  { id: "postrock", name: "Post-rock", tag: "post-rock", s: ["post-rock", "shoegaze", "math rock"], rel: ["rock", "ambient"], d: "Rock instruments used for slow-building soundscapes; often long, often instrumental, often huge." },
  { id: "chiptune", name: "Chiptune", tag: "chiptune", s: ["chiptune", "8bit", "8-bit", "bitpop"], rel: ["electronic"], d: "Melodies from old game consoles and home computers, a netlabel favourite." },
  { id: "early", name: "Early recordings", tag: "oldies", s: ["78rpm", "dance band", "ragtime", "vaudeville", "big band"], rel: ["jazz", "country", "blues"], d: "Shellac discs from about 1900 to 1950, digitised by the Great 78 Project: dance bands, ragtime, early jazz and crooners." },
  { id: "live", name: "Live concerts", tag: "live", s: ["live", "concert", "jam band"], rel: ["rock", "jazz", "folk"], d: "The Live Music Archive: bands that allow taping and sharing of their shows, recorded from the soundboard or the crowd." },
];
const genreQuery = (g) => g.id === "live" ? "collection:(etree) AND mediatype:(etree)" : g.id === "early" ? "collection:(georgeblood OR 78rpm) AND mediatype:(audio)"
  : `${subj(...g.s)} AND mediatype:(audio OR etree) AND ${LEGAL}`;

// A shuffled queue from a query: a few songs from several random items.
export async function playMix(query, { label = "mix", items = 8, perItem = 4 } = {}) {
  toast(`Building your ${label}…`, { ms: 1800 });
  try {
    const r = await archiveSearch(query.includes("collection:") ? query : `${query} AND mediatype:(audio OR etree) AND ${LEGAL}`, { rows: 60 });
    const picks = shuffleArray(r.items).slice(0, items);
    const albums = await Promise.all(picks.map((it) => archiveItem(it.id).catch(() => null)));
    const tracks = [];
    for (const a of albums) if (a && a.tracks.length) tracks.push(...shuffleArray(a.tracks.filter((x) => !x.duration || (x.duration > 60 && x.duration < 900))).slice(0, perItem));
    if (!tracks.length) { toast("Couldn't find songs for that right now."); return; }
    P.setQueue(shuffleArray(tracks), 0, { keepOrder: true });
  } catch (e) { toast("Couldn't build the mix: " + friendly(e)); }
}

/* --------------------------------------------------------- similar artists */
async function mbidFor(name) {
  const r = await mb("artist", { query: `artist:${q(name)}`, limit: 3 });
  const a = (r.artists || []).find((x) => x.score >= 90);
  return a ? a.id : null;
}
// ListenBrainz's open similar-artists data (keyless, CORS-enabled).
export async function similarArtists(name, limit = 12) {
  const id = await mbidFor(name);
  if (!id) return [];
  const url = "https://labs.api.listenbrainz.org/similar-artists/json?" + new URLSearchParams({ artist_mbids: id, algorithm: "session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30" });
  const list = await cached("lb.sim." + id, 24 * 3600e3, () => fetchJSON(url, { timeout: 15000, retries: 0 }));
  return (Array.isArray(list) ? list : []).map((x) => x.name).filter(Boolean).slice(0, limit);
}
// Free albums by artists similar to `name` (only in the curated collections).
export async function similarFree(name) {
  const names = await similarArtists(name, 15);
  if (!names.length) return [];
  const r = await archiveSearch(`creator:(${names.map(q).join(" OR ")}) AND mediatype:(audio OR etree) AND ${LEGAL}`, { rows: 24 });
  return r.items;
}

/* ------------------------------------------------------------- the page */
export function discoverPage(query) {
  const tab = TABS.some(([k]) => k === query.tab) ? query.tab : "you";
  const body = h("div");
  const page = h("div.page.discover-page",
    h("div.page-head", h("h1", "Discover")),
    h("div.chips.tabs", { role: "tablist" }, TABS.map(([k, l]) => h("a.chip" + (k === tab ? ".on" : ""), { href: "#/discover?tab=" + k, role: "tab", "aria-selected": String(k === tab) }, l))),
    body);
  ({ you: forYou, moods: moodsTab, genres: genresTab, today: todayTab, new: newTab })[tab](body, page);
  return page;
}

function forYou(body, page) {
  const mixes = h("div"), fav = h("div"), sim = h("div");
  body.append(mixes, fav, sim, section("Moods & activities", "#/discover?tab=moods", moodGrid(MOODS.slice(0, 6))));
  const draw = async () => {
    const lib = await libraryTracks();
    const { counts, ctx } = await ruleContext();
    const m = new Map(lib.map((t) => [t.id, t]));
    for (const t of liked.all()) if (!m.has(t.id)) m.set(t.id, t);
    for (const [id, c] of counts) if (!m.has(id) && c.t) m.set(id, c.t);
    const known = [...m.values()];
    const list = dailyMixes(known, ctx, { seed: daySeed() });
    clear(mixes).append(section("Your daily mixes", null, list.length
      ? h("div.shelf", list.map((x) => tile({ href: "#/discover/mix/" + x.id, title: `${x.title}: ${x.label}`, sub: x.sub, art: (x.tracks.find((t) => t.art) || {}).art, artId: (x.tracks.find((t) => t.artId) || {}).artId, onPlay: () => P.setQueue(x.tracks, 0, { keepOrder: true }) })))
      : emptyState("music", "No mixes yet", "Add music to your library, like songs or listen for a while: daily mixes are made from what you play.", h("a.btn", { href: "#/library" }, "Your library"))));
    const ff = forgottenFavourites(known, ctx, { limit: 30 });
    clear(fav).append(ff.length ? section("Forgotten favourites", "#/smart/forgotten", h("p.muted.small.shelf-sub", "Songs you loved but haven't played for two months."),
      h("div.shelf", ff.slice(0, 16).map((t, i) => tile({ href: "#/smart/forgotten", title: t.title, sub: t.artist, art: t.art, artId: t.artId, onPlay: () => P.setQueue(ff, i, { keepOrder: true }) })))) : "");
    // "Because you listen to …": your two most-played artists.
    const top = new Map();
    for (const [, c] of counts) if (c.t && c.t.artist && c.t.kind !== "radio" && c.t.kind !== "podcast" && c.t.kind !== "book" && !/unknown/i.test(c.t.artist)) top.set(c.t.artist, (top.get(c.t.artist) || 0) + c.n);
    const artists = [...top.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([a]) => a);
    clear(sim);
    if (navigator.onLine === false) { sim.append(h("p.note.small", "You're offline: suggestions from the Internet Archive come back when you reconnect. Mixes from your own songs still play.")); return; }
    for (const a of artists) {
      const box = h("div");
      sim.append(section("Because you listen to " + a, null, h("p.muted.small.shelf-sub", "Similar artists (ListenBrainz open data) with free albums in the Internet Archive."), box));
      loadInto(box, skeletonTiles(6, true), async () => {
        const items = await similarFree(a);
        return items.length ? h("div.shelf", items.map((it) => tile({ href: "#/album/" + encodeURIComponent(it.id), title: it.title, sub: it.creator || it.year, art: it.art }))) : h("p.muted.small", "No free albums by similar artists yet.");
      }, "similar artists");
    }
  };
  draw();
}

function moodGrid(list) {
  return h("div.grid.mood-grid", list.map((m) => h("div.card.mood-card",
    h("a.mood-main", { href: "#/discover/mood/" + m.id }, h("span.mood-ic", { "aria-hidden": "true" }, m.icon), h("h3", m.name), h("p.muted.small", m.sub)),
    h("button.icon-btn.fill.mood-play", { type: "button", "aria-label": "Play " + m.name, title: "Play a " + m.name.toLowerCase() + " mix", html: icon("play"), onclick: () => playMix(m.q, { label: m.name.toLowerCase() + " mix" }) }))));
}
function moodsTab(body) {
  body.append(h("p.muted", "Mixes from free, legal collections: netlabels, the Free Music Archive, Musopen, the Great 78 Project and the Live Music Archive. Each tap builds a fresh one."), moodGrid(MOODS));
}

export function moodPage({ id }) {
  const m = MOODS.find((x) => x.id === id);
  if (!m) return h("div.page", emptyState("info", "Mood not found", "", h("a.btn", { href: "#/discover?tab=moods" }, "All moods")));
  const box = h("div");
  const page = h("div.page",
    h("a.back-link", { href: "#/discover?tab=moods" }, h("span", { html: icon("back"), style: "display:contents" }), "Moods"),
    h("div.hero", h("div.hero-art.artbox.mood-hero", { "aria-hidden": "true" }, h("span", m.icon)),
      h("div.hero-meta", h("p.eyebrow", "Mood"), h("h1", m.name), h("p.muted", m.sub),
        h("div.row.wrap.actions", btn("play", "Play a mix", () => playMix(m.q, { label: m.name.toLowerCase() + " mix" }), "primary")))),
    box);
  loadInto(box, skeletonTiles(12), async () => {
    const r = await archiveSearch(m.q.includes("collection:") ? m.q + " AND mediatype:(audio OR etree)" : `${m.q} AND mediatype:(audio OR etree) AND ${LEGAL}`, { rows: 36 });
    return h("div.grid", r.items.map((it) => tile({ href: "#/album/" + encodeURIComponent(it.id), title: it.title, sub: it.creator || it.year, art: it.art })));
  }, "albums");
  return page;
}

function genresTab(body) {
  body.append(h("p.muted", "Pick a genre to read what it's about, hear a free mix, browse free albums and tune in to live stations."),
    h("div.grid.genre-grid", GENRE_INFO.map((g) => h("a.card.genre-card", { href: "#/discover/genre/" + g.id }, h("h3", g.name), h("p.muted.small", g.d.split(". ")[0] + ".")))));
}
export function genrePage({ id }) {
  const g = GENRE_INFO.find((x) => x.id === id);
  if (!g) return h("div.page", emptyState("info", "Genre not found", "", h("a.btn", { href: "#/discover?tab=genres" }, "All genres")));
  const albums = h("div"), radio = h("div");
  const page = h("div.page.genre-page",
    h("a.back-link", { href: "#/discover?tab=genres" }, h("span", { html: icon("back"), style: "display:contents" }), "Genres"),
    h("div.page-head", h("h1", g.name)),
    h("p.genre-desc", g.d),
    h("div.row.wrap.actions", btn("play", "Play a " + g.name + " mix", () => playMix(genreQuery(g), { label: g.name + " mix" }), "primary"),
      h("a.btn.ghost", { href: "#/radio/tag/" + encodeURIComponent(g.tag) }, h("span", { html: icon("radio"), style: "display:contents" }), "All " + g.name + " stations")),
    h("div.chips.wrap", h("span.muted.small", "Related: "), g.rel.map((r) => { const x = GENRE_INFO.find((y) => y.id === r); return x ? h("a.chip", { href: "#/discover/genre/" + x.id }, x.name) : null; })),
    section("Free albums", null, albums),
    section("Live stations", "#/radio/tag/" + encodeURIComponent(g.tag), radio));
  loadInto(albums, skeletonTiles(12), async () => {
    const r = await archiveSearch(genreQuery(g), { rows: 30 });
    return r.items.length ? h("div.grid", r.items.map((it) => tile({ href: "#/album/" + encodeURIComponent(it.id), title: it.title, sub: it.creator || it.year, art: it.art }))) : emptyState("album", "No free albums found", "");
  }, "albums");
  loadInto(radio, skeletonTiles(8, true), async () => {
    const { items } = await searchStations({ tag: g.tag, tagExact: "true" }, { limit: 16 });
    return items.length ? h("div.shelf", items.map((s) => stationTile(s, items))) : h("p.muted.small", "No stations found.");
  }, "stations");
  return page;
}

/* ------------------------------------------------------------ on this day */
const MUSIC = /\b(singer|musician|composer|rapper|songwriter|band|guitarist|pianist|drummer|conductor|bassist|violinist|cellist|saxophonist|trumpeter|vocalist|organist|DJ|record producer|opera|symphony|album|song|concert|orchestra|music|musical|Grammy|Beatles|Eurovision)\b/i;
export async function musicOnThisDay(date = new Date()) {
  const mm = String(date.getMonth() + 1).padStart(2, "0"), dd = String(date.getDate()).padStart(2, "0");
  const j = await cached(`wp.otd.${mm}${dd}`, 12 * 3600e3, () => fetchJSON(`https://en.wikipedia.org/api/rest_v1/feed/onthisday/all/${mm}/${dd}`, { timeout: 15000, retries: 1 }));
  const pick = (list = []) => list.filter((e) => MUSIC.test(e.text || "")).map((e) => {
    const p = (e.pages || [])[0] || {};
    return { year: e.year, text: e.text, title: p.titles ? p.titles.normalized : "", url: p.content_urls && p.content_urls.desktop ? p.content_urls.desktop.page : "", thumb: p.thumbnail ? p.thumbnail.source : "" };
  });
  return { events: pick(j.events).concat(pick(j.selected)).filter((e, i, a) => a.findIndex((x) => x.text === e.text) === i).sort((a, b) => b.year - a.year), births: pick(j.births), deaths: pick(j.deaths) };
}
function todayTab(body) {
  const box = h("div");
  const d = new Date();
  body.append(h("p.muted", `Music history for ${d.toLocaleDateString(undefined, { day: "numeric", month: "long" })}, from Wikipedia. `, h("a", { href: "#/concerts?tab=today" }, "Live concerts recorded on this day →")), box);
  loadInto(box, skeletonRows(8), async () => {
    const r = await musicOnThisDay(d);
    const row = (e, kind) => h("div.item.otd",
      e.thumb ? h("img.thumb", { src: e.thumb, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : h("span.thumb.otd-year", String(e.year)),
      h("div.meta", h("div.title", e.text), h("div.sub", [String(e.year), kind].filter(Boolean).join(" · "))),
      e.title && kind !== "Event" ? h("a.btn.ghost.sm", { href: "#/search?q=" + encodeURIComponent(e.title.replace(/\s*\(.*\)$/, "")) }, "Find music") : null,
      e.url ? h("a.icon-btn", { href: e.url, target: "_blank", rel: "noopener noreferrer", "aria-label": "Read on Wikipedia", title: "Read on Wikipedia", html: icon("link") }) : null);
    const blocks = [["Events", r.events, "Event"], ["Born on this day", r.births, "Born"], ["Died on this day", r.deaths, "Died"]].filter(([, l]) => l.length);
    if (!blocks.length) return emptyState("history", "Nothing musical found for today", "Wikipedia's list for today has no music entries.");
    return h("div", blocks.map(([title, list, kind]) => section(title, null, h("div.list", list.slice(0, 25).map((e) => row(e, kind))))),
      h("p.muted.small", "Text from Wikipedia, available under CC BY-SA."));
  }, "music history");
}

function newTab(body) {
  for (const [title, qq] of [["New on netlabels", "collection:(netlabels) AND mediatype:(audio)"], ["New in the Free Music Archive", "collection:(freemusicarchive) AND mediatype:(audio)"], ["Newly added live shows", "collection:(etree) AND mediatype:(etree)"]]) {
    const box = h("div");
    body.append(section(title, null, box));
    loadInto(box, skeletonTiles(8, true), async () => {
      const r = await archiveSearch(qq, { rows: 18, sort: "addeddate desc" });
      return h("div.shelf", r.items.map((it) => tile({ href: "#/album/" + encodeURIComponent(it.id), title: it.title, sub: it.creator || it.year, art: it.art })));
    }, title.toLowerCase());
  }
}

/* -------------------------------------------------------------- mix page */
export function mixPage({ id }) {
  const page = h("div.page");
  (async () => {
    const lib = await libraryTracks();
    const { counts, ctx } = await ruleContext();
    const m = new Map(lib.map((t) => [t.id, t]));
    for (const t of liked.all()) if (!m.has(t.id)) m.set(t.id, t);
    for (const [k, c] of counts) if (!m.has(k) && c.t) m.set(k, c.t);
    const mix = dailyMixes([...m.values()], ctx, { seed: daySeed() }).find((x) => x.id === id);
    if (!mix) { page.append(emptyState("music", "Mix not found", "Daily mixes change every day.", h("a.btn", { href: "#/discover" }, "Discover"))); return; }
    page.append(
      h("a.back-link", { href: "#/discover" }, h("span", { html: icon("back"), style: "display:contents" }), "Discover"),
      h("div.hero", playlistArt({ name: mix.title, tracks: mix.tracks }, "hero-art"),
        h("div.hero-meta", h("p.eyebrow", "Daily mix · " + mix.label), h("h1", mix.title), h("p.muted", mix.sub + " · " + plural(mix.tracks.length, "song")),
          h("div.row.wrap.actions", btn("play", "Play", () => P.setQueue(mix.tracks, 0, { keepOrder: true }), "primary"), btn("shuffle", "Shuffle", () => P.setQueue(mix.tracks, 0, { shuffle: true }))))),
      trackList(mix.tracks));
  })();
  return page;
}

