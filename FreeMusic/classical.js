// Classical music that's free to stream: Musopen's public-domain recordings,
// the Great 78 Project's historic records and other Creative Commons / public
// domain classical items on the Internet Archive. Browse by period and
// composer; composer pages add a short Wikipedia biography.
import { h, icon, toast } from "../core/core.js";
import * as P from "./player.js";
import { archiveSearch, archiveItem } from "./sources.js";
import { tile, emptyState, skeletonTiles, loadInto, section, btn, artBox, pageHead, friendly, go } from "./ui.js";
import { wikiSummary } from "./info.js";

export const PERIODS = [
  { id: "medieval", name: "Medieval", years: "500–1400", desc: "Plainchant, troubadours and the first written polyphony." },
  { id: "renaissance", name: "Renaissance", years: "1400–1600", desc: "Flowing vocal polyphony, lute songs and madrigals." },
  { id: "baroque", name: "Baroque", years: "1600–1750", desc: "Ornament, counterpoint, the concerto and the first operas." },
  { id: "classical", name: "Classical", years: "1750–1820", desc: "Clarity and balance: the symphony, sonata and string quartet." },
  { id: "romantic", name: "Romantic", years: "1820–1910", desc: "Big emotions, big orchestras, virtuoso piano." },
  { id: "modern", name: "Early modern", years: "1890–1950", desc: "Impressionism, new harmonies and new rhythms." },
];
// [id, name, search term, Wikipedia title, period, born–died]
const C = [
  ["hildegard", "Hildegard of Bingen", "Hildegard", "Hildegard of Bingen", "medieval", "1098–1179"],
  ["machaut", "Guillaume de Machaut", "Machaut", "Guillaume de Machaut", "medieval", "c.1300–1377"],
  ["josquin", "Josquin des Prez", "Josquin", "Josquin des Prez", "renaissance", "c.1450–1521"],
  ["palestrina", "Giovanni Pierluigi da Palestrina", "Palestrina", "Giovanni Pierluigi da Palestrina", "renaissance", "1525–1594"],
  ["byrd", "William Byrd", "Byrd", "William Byrd", "renaissance", "1543–1623"],
  ["dowland", "John Dowland", "Dowland", "John Dowland", "renaissance", "1563–1626"],
  ["monteverdi", "Claudio Monteverdi", "Monteverdi", "Claudio Monteverdi", "baroque", "1567–1643"],
  ["purcell", "Henry Purcell", "Purcell", "Henry Purcell", "baroque", "1659–1695"],
  ["corelli", "Arcangelo Corelli", "Corelli", "Arcangelo Corelli", "baroque", "1653–1713"],
  ["vivaldi", "Antonio Vivaldi", "Vivaldi", "Antonio Vivaldi", "baroque", "1678–1741"],
  ["telemann", "Georg Philipp Telemann", "Telemann", "Georg Philipp Telemann", "baroque", "1681–1767"],
  ["bach", "Johann Sebastian Bach", "Bach", "Johann Sebastian Bach", "baroque", "1685–1750"],
  ["handel", "George Frideric Handel", "Handel OR Händel", "George Frideric Handel", "baroque", "1685–1759"],
  ["scarlatti", "Domenico Scarlatti", "Scarlatti", "Domenico Scarlatti", "baroque", "1685–1757"],
  ["haydn", "Joseph Haydn", "Haydn", "Joseph Haydn", "classical", "1732–1809"],
  ["mozart", "Wolfgang Amadeus Mozart", "Mozart", "Wolfgang Amadeus Mozart", "classical", "1756–1791"],
  ["beethoven", "Ludwig van Beethoven", "Beethoven", "Ludwig van Beethoven", "classical", "1770–1827"],
  ["schubert", "Franz Schubert", "Schubert", "Franz Schubert", "romantic", "1797–1828"],
  ["mendelssohn", "Felix Mendelssohn", "Mendelssohn", "Felix Mendelssohn", "romantic", "1809–1847"],
  ["chopin", "Frédéric Chopin", "Chopin", "Frédéric Chopin", "romantic", "1810–1849"],
  ["schumann", "Robert Schumann", "Schumann", "Robert Schumann", "romantic", "1810–1856"],
  ["liszt", "Franz Liszt", "Liszt", "Franz Liszt", "romantic", "1811–1886"],
  ["wagner", "Richard Wagner", "Wagner", "Richard Wagner", "romantic", "1813–1883"],
  ["verdi", "Giuseppe Verdi", "Verdi", "Giuseppe Verdi", "romantic", "1813–1901"],
  ["brahms", "Johannes Brahms", "Brahms", "Johannes Brahms", "romantic", "1833–1897"],
  ["saintsaens", "Camille Saint-Saëns", "Saint-Saens OR Saint-Saëns", "Camille Saint-Saëns", "romantic", "1835–1921"],
  ["tchaikovsky", "Pyotr Ilyich Tchaikovsky", "Tchaikovsky", "Pyotr Ilyich Tchaikovsky", "romantic", "1840–1893"],
  ["dvorak", "Antonín Dvořák", "Dvorak OR Dvořák", "Antonín Dvořák", "romantic", "1841–1904"],
  ["grieg", "Edvard Grieg", "Grieg", "Edvard Grieg", "romantic", "1843–1907"],
  ["rimsky", "Nikolai Rimsky-Korsakov", "Rimsky-Korsakov", "Nikolai Rimsky-Korsakov", "romantic", "1844–1908"],
  ["puccini", "Giacomo Puccini", "Puccini", "Giacomo Puccini", "romantic", "1858–1924"],
  ["mahler", "Gustav Mahler", "Mahler", "Gustav Mahler", "romantic", "1860–1911"],
  ["debussy", "Claude Debussy", "Debussy", "Claude Debussy", "modern", "1862–1918"],
  ["strauss", "Richard Strauss", "\"Richard Strauss\"", "Richard Strauss", "modern", "1864–1949"],
  ["sibelius", "Jean Sibelius", "Sibelius", "Jean Sibelius", "modern", "1865–1957"],
  ["satie", "Erik Satie", "Satie", "Erik Satie", "modern", "1866–1925"],
  ["rachmaninoff", "Sergei Rachmaninoff", "Rachmaninoff OR Rachmaninov", "Sergei Rachmaninoff", "modern", "1873–1943"],
  ["holst", "Gustav Holst", "Holst", "Gustav Holst", "modern", "1874–1934"],
  ["ravel", "Maurice Ravel", "Ravel", "Maurice Ravel", "modern", "1875–1937"],
  ["joplin", "Scott Joplin", "Joplin", "Scott Joplin", "modern", "1868–1917"],
  ["gershwin", "George Gershwin", "Gershwin", "George Gershwin", "modern", "1898–1937"],
];
export const COMPOSERS = C.map(([id, name, term, wiki, period, life]) => ({ id, name, term, wiki, period, life }));

// Legal classical sources only (a subset of sources.js LEGAL).
const NOT = " AND NOT collection:(librivoxaudio) AND NOT collection:(podcasts) AND NOT collection:(ISGM_Podcast)";
const SRC = {
  musopen: "collection:(musopen)",
  g78: "collection:(georgeblood) AND subject:(classical)",
  open: "subject:(classical) AND mediatype:(audio) AND (licenseurl:*publicdomain* OR licenseurl:*creativecommons*)" + NOT,
};
const byTerm = (term) => `(creator:(${term}) OR title:(${term}))`;

async function playItem(id) {
  try {
    const a = await archiveItem(id);
    if (!a.tracks.length) return toast("This recording has no playable audio.");
    P.setQueue(a.tracks, 0, { shuffle: false });
  } catch (e) { toast("Couldn't load it: " + friendly(e)); }
}
const itemTile = (it) => tile({ href: "#/album/" + encodeURIComponent(it.id), title: it.title.replace(/^MUSOPEN:\s*/i, "").replace(/\s*\(Compressed\)$/i, ""), sub: it.creator || it.year, art: it.art, onPlay: () => playItem(it.id) });
function shelfOf(title, q, { rows = 18, grid = false, sort = "downloads desc", empty } = {}) {
  const box = h("div");
  const sec = section(title, null, box);
  loadInto(box, skeletonTiles(6, !grid), async () => {
    const r = await archiveSearch(q, { rows, sort });
    if (!r.items.length) { if (empty) return emptyState("album", "Nothing yet", empty); sec.remove(); return null; }
    return h(grid ? "div.grid" : "div.shelf", r.items.map(itemTile));
  }, title.toLowerCase());
  return sec;
}

// Portraits from Wikipedia, a few at a time.
function portraits(list) {
  let i = 0;
  const next = () => {
    const c = list[i++];
    if (!c) return;
    wikiSummary(c.wiki).then((w) => {
      if (w && w.thumb && c.el.isConnected) { const img = h("img", { src: w.thumb, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }); img.onerror = () => img.remove(); c.el.querySelector(".art").append(img); }
    }).catch(() => {}).finally(next);
  };
  for (let k = 0; k < 4; k++) next();
}

export function classicalPage(query = {}) {
  const period = PERIODS.some((p) => p.id === query.period) ? query.period : "";
  const list = COMPOSERS.filter((c) => !period || c.period === period);
  const page = h("div.page.classical-page",
    pageHead("Classical"),
    h("p.muted", "Public-domain and Creative Commons classical recordings: Musopen, historic 78 rpm records and more, with composer biographies from Wikipedia."),
    h("div.chips.wrap.tabs", { role: "tablist" },
      h("a.chip" + (!period ? ".on" : ""), { href: "#/classical", role: "tab" }, "All periods"),
      PERIODS.map((p) => h("a.chip" + (p.id === period ? ".on" : ""), { href: "#/classical?period=" + p.id, role: "tab", title: p.years }, p.name))));
  const pinfo = PERIODS.find((p) => p.id === period);
  if (pinfo) page.append(h("p.period-desc", h("strong", `${pinfo.name} (${pinfo.years}). `), pinfo.desc));
  const tiles = list.map((c) => ({ ...c, el: tile({ href: "#/composer/" + c.id, title: c.name, sub: c.life, round: true }) }));
  page.append(section("Composers", null, h("div.grid.artists.composers", tiles.map((c) => c.el))));
  portraits(tiles);
  if (navigator.onLine === false) { page.append(emptyState("wifiOff", "You're offline", "Recordings stream from the Internet Archive.")); return page; }
  if (!period) {
    page.append(shelfOf("Musopen collection", SRC.musopen, { rows: 40 }),
      shelfOf("Historic 78 rpm classical records", SRC.g78),
      shelfOf("More free classical recordings", SRC.open));
  } else {
    const terms = list.map((c) => c.term.split(" OR ").join(" OR ")).join(" OR ");
    page.append(shelfOf(`${pinfo.name} recordings`, `((${SRC.musopen}) OR (${SRC.g78}) OR (${SRC.open})) AND ${byTerm(terms)}`, { rows: 30, grid: true, empty: "No free recordings found for this period yet." }));
  }
  return page;
}

export function composerPage({ id }) {
  const c = COMPOSERS.find((x) => x.id === id);
  if (!c) return h("div.page", emptyState("person", "Composer not found", "", h("a.btn", { href: "#/classical" }, "All composers")));
  const p = PERIODS.find((x) => x.id === c.period);
  const bio = h("div");
  const hero = artBox({ title: c.name }, "hero-art.round");
  const page = h("div.page.composer-page",
    h("a.back-link", { href: "#/classical?period=" + c.period }, h("span", { html: icon("back"), style: "display:contents" }), p ? p.name : "Classical"),
    h("div.hero.artist-hero", hero, h("div.hero-meta", h("p.eyebrow", `Composer · ${p ? p.name : ""}`), h("h1", c.name), h("p.muted", c.life),
      h("div.row.wrap.actions", btn("play", "Play something", async () => {
        try {
          const r = await archiveSearch(`((${SRC.musopen}) OR (${SRC.g78}) OR (${SRC.open})) AND ${byTerm(c.term)}`, { rows: 10 });
          if (!r.items.length) return toast("No free recordings found.");
          playItem(r.items[Math.floor(Math.random() * Math.min(5, r.items.length))].id);
        } catch (e) { toast(friendly(e)); }
      }, "primary"), h("a.btn.ghost", { href: "#/search?q=" + encodeURIComponent(c.term.split(" OR ")[0].replace(/"/g, "")) + "&in=archive" }, "Search everything")))),
    bio);
  wikiSummary(c.wiki).then((w) => {
    if (!w) return;
    if (w.thumb && !hero.querySelector("img")) { const img = h("img", { src: w.thumb, alt: "", referrerpolicy: "no-referrer" }); img.onerror = () => img.remove(); hero.append(img); }
    bio.append(section("About", null, h("div.card.about", h("div.grow", w.description ? h("p.muted.small", w.description) : null, h("p.about-text", w.extract),
      h("p.small.about-links", h("a", { href: w.url, target: "_blank", rel: "noopener noreferrer" }, "Read more on Wikipedia")), h("p.muted.tiny", "Biography from Wikipedia (CC BY-SA).")))));
  }).catch(() => {});
  if (navigator.onLine === false) { page.append(emptyState("wifiOff", "You're offline", "Recordings stream from the Internet Archive.")); return page; }
  page.append(
    shelfOf("Musopen", `${SRC.musopen} AND ${byTerm(c.term)}`),
    shelfOf("Historic 78 rpm records", `collection:(georgeblood) AND ${byTerm(c.term)}`),
    shelfOf("More free recordings", `${SRC.open} AND ${byTerm(c.term)}`, { rows: 24, grid: true, empty: `No other free recordings of ${c.name} found.` }));
  return page;
}
