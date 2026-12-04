// Artist info and missing artwork, from free keyless open-data services:
//   MusicBrainz     artist facts, tags, links (≤ 1 request a second, as they ask)
//   Wikidata        MusicBrainz → the artist's Wikipedia article
//   Wikipedia       short biography + photo (REST summary API)
//   Cover Art Archive   album covers for library albums that have none
// Browsers send their own User-Agent, which MusicBrainz accepts; we add no
// custom headers so no CORS preflight is needed.
import { h, icon, fetchJSON, cached, toast, dialog, sleep, clear } from "../core/core.js";
import { db, emit, hashStr, norm, plural } from "./store.js";
import { loadLibrary, albumsOf } from "./library.js";
import { btn, section } from "./ui.js";

/* ------------------------------------------------------------- Wikipedia */
const WIKI_LANG = (navigator.language || "en").split("-")[0].toLowerCase();
export async function wikiSummary(title, lang = "en") {
  if (!title) return null;
  return cached(`wiki.${lang}.${title}`, 24 * 3600e3, async () => {
    try {
      const j = await fetchJSON(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`, { timeout: 12000, retries: 0 });
      if (!j || j.type === "disambiguation" || !j.extract) return null;
      return { title: j.title, extract: j.extract, description: j.description || "", thumb: j.thumbnail ? j.thumbnail.source : "", image: j.originalimage ? j.originalimage.source : "", url: j.content_urls && j.content_urls.desktop ? j.content_urls.desktop.page : `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`, lang };
    } catch (e) { if (e.status === 404) return null; throw e; }
  });
}
const MUSICAL = /band|musician|singer|rapper|group|composer|songwriter|DJ|duo|trio|orchestra|ensemble|guitarist|pianist|drummer|producer|vocalist|artist|conductor|violinist|music/i;
// Best guess of an artist's article when we don't have a MusicBrainz link.
export async function wikiForArtist(name) {
  for (const t of [name, `${name} (band)`, `${name} (musician)`, `${name} (singer)`, `${name} (rapper)`, `${name} (composer)`]) {
    const s = await wikiSummary(t).catch(() => null);
    if (s && MUSICAL.test(s.description + " " + s.extract.slice(0, 300))) return s;
  }
  return null;
}

/* ----------------------------------------------------------- MusicBrainz */
let mbLast = 0, mbChain = Promise.resolve();
// Requests are queued so we never send more than one a second.
export function mb(path, params = {}) {
  const url = `https://musicbrainz.org/ws/2/${path}?` + new URLSearchParams({ ...params, fmt: "json" });
  return cached("mb." + url, 12 * 3600e3, () => {
    const run = mbChain.then(async () => {
      const wait = mbLast + 1100 - Date.now();
      if (wait > 0) await sleep(wait);
      mbLast = Date.now();
      return fetchJSON(url, { timeout: 15000, retries: 1 });
    });
    mbChain = run.catch(() => {});
    return run;
  });
}
const q = (s) => '"' + String(s).replace(/["\\]/g, " ").trim() + '"';
export async function mbArtist(name) {
  const r = await mb("artist", { query: `artist:${q(name)}`, limit: 5 });
  const list = r.artists || [];
  const best = list.find((a) => norm(a.name) === norm(name) && a.score >= 90) || (list[0] && list[0].score >= 95 ? list[0] : null);
  if (!best) return null;
  const full = await mb("artist/" + best.id, { inc: "url-rels+tags+genres" });
  const rels = full.relations || [];
  const link = (type) => (rels.find((x) => x.type === type && x.url) || {}).url;
  const wd = link("wikidata");
  return {
    id: full.id, name: full.name, type: full.type || "", country: full.country || (full.area && full.area.name) || "", area: full.area ? full.area.name : "",
    begin: full["life-span"] ? full["life-span"].begin || "" : "", end: full["life-span"] && full["life-span"].ended ? full["life-span"].end || "ended" : "",
    disambiguation: full.disambiguation || "",
    tags: [...(full.genres || []), ...(full.tags || [])].sort((a, b) => b.count - a.count).map((t) => t.name).filter((t, i, a) => a.indexOf(t) === i).slice(0, 10),
    wikidata: wd ? wd.resource.split("/").pop() : "",
    links: rels.filter((x) => x.url && ["official homepage", "bandcamp", "soundcloud", "free streaming", "download for free"].includes(x.type)).map((x) => ({ type: x.type, url: x.url.resource })).filter((x, k, a) => a.findIndex((y) => y.type === x.type) === k).slice(0, 5),
  };
}
async function wikiFromWikidata(qid) {
  if (!qid) return null;
  const sites = [WIKI_LANG + "wiki", "enwiki"].filter((s, i, a) => a.indexOf(s) === i);
  const j = await cached("wd." + qid, 24 * 3600e3, () => fetchJSON(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=sitelinks&sitefilter=${sites.join("|")}&format=json&origin=*`, { timeout: 12000, retries: 0 }));
  const sl = (j.entities && j.entities[qid] && j.entities[qid].sitelinks) || {};
  for (const s of sites) if (sl[s]) { const w = await wikiSummary(sl[s].title, s.replace(/wiki$/, "")).catch(() => null); if (w) return w; }
  return null;
}

/* ------------------------------------------------------ artist info block */
export function artistInfo(name) {
  const box = h("div.artist-info");
  if (!name || /^unknown artist$/i.test(name) || navigator.onLine === false) return box;
  (async () => {
    let a = null, w = null;
    try { a = await mbArtist(name); } catch {}
    try { w = a && a.wikidata ? await wikiFromWikidata(a.wikidata) : null; } catch {}
    if (!w) w = await wikiForArtist(name).catch(() => null);
    if (!a && !w) return;
    const facts = a ? [a.type, a.area || a.country, a.begin ? (a.type === "Person" ? "born " : "from ") + a.begin.slice(0, 4) + (a.end ? (a.end === "ended" ? " (ended)" : ` to ${a.end.slice(0, 4)}`) : "") : "", a.disambiguation].filter(Boolean) : [];
    box.append(section("About", null, h("div.card.about",
      w && w.thumb ? h("img.about-img", { src: w.thumb, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : null,
      h("div.grow",
        facts.length ? h("p.muted.small", facts.join(" · ")) : null,
        w ? h("p.about-text", w.extract) : null,
        a && a.tags.length ? h("div.chips.wrap", a.tags.map((t) => h("a.chip", { href: "#/radio/tag/" + encodeURIComponent(t) }, t))) : null,
        h("p.small.about-links",
          w ? h("a", { href: w.url, target: "_blank", rel: "noopener noreferrer" }, "Wikipedia") : null,
          a ? h("a", { href: "https://musicbrainz.org/artist/" + a.id, target: "_blank", rel: "noopener noreferrer" }, "MusicBrainz") : null,
          ...(a ? a.links.map((l) => h("a", { href: l.url, target: "_blank", rel: "noopener noreferrer" }, l.type === "official homepage" ? "Website" : l.type[0].toUpperCase() + l.type.slice(1))) : [])),
        h("p.muted.tiny", "From MusicBrainz and Wikipedia (CC BY-SA).")))));
    const hero = document.querySelector(".artist-hero .hero-art");
    if (w && w.thumb && hero && !hero.querySelector("img")) { const img = h("img", { src: w.thumb, alt: "", referrerpolicy: "no-referrer" }); img.onerror = () => img.remove(); hero.append(img); }
  })();
  return box;
}

/* ------------------------------------------------------- missing artwork */
// Cover from the Cover Art Archive for a library album: MusicBrainz release
// group search (artist + album), then its front cover (500 px).
export async function findCover(artist, album) {
  if (!album || /^unknown album$/i.test(album)) return null;
  const query = `releasegroup:${q(album)}` + (artist && !/^unknown artist$/i.test(artist) ? ` AND artist:${q(artist)}` : "");
  const r = await mb("release-group", { query, limit: 5 });
  const groups = (r["release-groups"] || []).filter((g) => g.score >= 80);
  for (const g of groups.slice(0, 3)) {
    try {
      const res = await fetch(`https://coverartarchive.org/release-group/${g.id}/front-500`);
      if (!res.ok) continue;
      const blob = await res.blob();
      if (blob.size > 1000 && /^image\//.test(blob.type)) return { blob, mbid: g.id };
    } catch {}
  }
  return null;
}
async function saveCover(tracks, found) {
  const artId = "art" + hashStr("caa:" + found.mbid);
  await db.put("art", artId, found.blob);
  const L = await loadLibrary();
  for (const t of tracks) {
    const rec = L.get(t.id);
    if (!rec) continue;
    const nr = { ...rec, artId, artSource: "caa" };
    L.set(t.id, nr);
    await db.put("tracks", t.id, nr);
  }
  emit("library");
  return artId;
}
export async function coverForAlbum(tracks) {
  const a = albumsOf(tracks)[0];
  if (!a) return false;
  try {
    const found = await findCover(a.artist, a.title);
    if (!found) { toast(`No cover found for "${a.title}".`); return false; }
    await saveCover(a.tracks, found);
    toast(`Added the cover for "${a.title}".`);
    return true;
  } catch (e) { toast("Couldn't look up covers right now."); return false; }
}
// Every album in the library without art, one MusicBrainz request a second.
export async function findMissingCovers() {
  const albums = albumsOf([...(await loadLibrary()).values()]).filter((a) => !a.artId && a.title && !/^unknown album$/i.test(a.title));
  if (!albums.length) return toast("Every album in your library already has a cover.");
  if (navigator.onLine === false) return toast("You're offline.");
  let stop = false, close;
  const bar = h("progress", { max: albums.length, value: 0, style: "width:100%" });
  const label = h("p.muted.small", "Starting…");
  dialog({ title: "Finding album covers", body: h("div.stack", h("p", `Looking up ${plural(albums.length, "album")} on MusicBrainz and the Cover Art Archive (about one a second).`), bar, label), actions: [{ label: "Stop", value: "stop" }], onOpen: (_, c) => { close = c; } }).then(() => { stop = true; });
  let found = 0;
  for (let i = 0; i < albums.length && !stop; i++) {
    const a = albums[i];
    label.textContent = `${a.artist} · ${a.title}`;
    try { const f = await findCover(a.artist, a.title); if (f) { await saveCover(a.tracks, f); found++; } } catch {}
    bar.value = i + 1;
  }
  if (close) close();
  toast(`Found ${plural(found, "cover")} for ${plural(albums.length, "album")}.`);
}
