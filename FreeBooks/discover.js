// FreeBooks discovery extras: original reading lists (all public domain, ids
// checked against Project Gutenberg and its Internet Archive mirror), authors
// born on this day (Wikipedia "On this day"), a kids' corner, "books like this"
// from shared subjects, and random picks.
import { h, icon, toast, fetchJSON, cached, shuffleArray, celebrate, plural } from "../core/core.js";
import { store, allStats } from "./store.js";
import { stickersFor } from "./logic.js";
import { searchGutenberg, searchStandard, gutendexDown, personName } from "./sources.js";
import { myBooks, currentProfile } from "./profiles.js";
import { tile, skeletons, emptyState, btn, go, bookHref, readHref, authorHref, errorBox } from "./ui.js";

// [Gutenberg id, title, author]
const L = (gid, title, author) => ({ gid, title, author });
export const LISTS = [
  { id: "short", title: "Classics in 100 pages", icon: "timer", desc: "Great books you can finish in an evening or two.", books: [
    L(5200, "Metamorphosis", "Franz Kafka"), L(46, "A Christmas Carol", "Charles Dickens"), L(43, "The Strange Case of Dr Jekyll and Mr Hyde", "Robert Louis Stevenson"),
    L(219, "Heart of Darkness", "Joseph Conrad"), L(209, "The Turn of the Screw", "Henry James"), L(1952, "The Yellow Wallpaper", "Charlotte Perkins Gilman"),
    L(844, "The Importance of Being Earnest", "Oscar Wilde"), L(2500, "Siddhartha", "Hermann Hesse"), L(19942, "Candide", "Voltaire"),
    L(600, "Notes from the Underground", "Fyodor Dostoyevsky"), L(11231, "Bartleby, the Scrivener", "Herman Melville"), L(4517, "Ethan Frome", "Edith Wharton"),
    L(160, "The Awakening", "Kate Chopin"), L(208, "Daisy Miller", "Henry James"), L(215, "The Call of the Wild", "Jack London"), L(35, "The Time Machine", "H. G. Wells"),
    L(1232, "The Prince", "Niccolò Machiavelli"), L(132, "The Art of War", "Sun Tzu"), L(1080, "A Modest Proposal", "Jonathan Swift"), L(41, "The Legend of Sleepy Hollow", "Washington Irving")] },
  { id: "adventure", title: "Adventure", icon: "compass", desc: "Treasure, shipwrecks, journeys and daring escapes.", books: [
    L(120, "Treasure Island", "Robert Louis Stevenson"), L(164, "Twenty Thousand Leagues under the Sea", "Jules Verne"), L(103, "Around the World in Eighty Days", "Jules Verne"),
    L(18857, "A Journey to the Centre of the Earth", "Jules Verne"), L(1184, "The Count of Monte Cristo", "Alexandre Dumas"), L(1257, "The Three Musketeers", "Alexandre Dumas"),
    L(521, "Robinson Crusoe", "Daniel Defoe"), L(829, "Gulliver's Travels", "Jonathan Swift"), L(2852, "The Hound of the Baskervilles", "Arthur Conan Doyle"),
    L(421, "Kidnapped", "Robert Louis Stevenson"), L(82, "Ivanhoe", "Walter Scott"), L(3836, "The Swiss Family Robinson", "Johann David Wyss"),
    L(910, "White Fang", "Jack London"), L(36, "The War of the Worlds", "H. G. Wells"), L(159, "The Island of Doctor Moreau", "H. G. Wells")] },
  { id: "spooky", title: "Ghosts, monsters & gothic", icon: "moon", desc: "Read with the lights on.", books: [
    L(84, "Frankenstein", "Mary Shelley"), L(345, "Dracula", "Bram Stoker"), L(43, "Dr Jekyll and Mr Hyde", "Robert Louis Stevenson"), L(174, "The Picture of Dorian Gray", "Oscar Wilde"),
    L(209, "The Turn of the Screw", "Henry James"), L(932, "The Fall of the House of Usher", "Edgar Allan Poe"), L(41, "The Legend of Sleepy Hollow", "Washington Irving"),
    L(2852, "The Hound of the Baskervilles", "Arthur Conan Doyle"), L(1952, "The Yellow Wallpaper", "Charlotte Perkins Gilman"), L(768, "Wuthering Heights", "Emily Brontë")] },
  { id: "big", title: "The big ones", icon: "star", desc: "Long, rewarding masterpieces for when you have time.", books: [
    L(2600, "War and Peace", "Leo Tolstoy"), L(1399, "Anna Karenina", "Leo Tolstoy"), L(28054, "The Brothers Karamazov", "Fyodor Dostoyevsky"), L(135, "Les Misérables", "Victor Hugo"),
    L(996, "Don Quixote", "Miguel de Cervantes"), L(2701, "Moby Dick", "Herman Melville"), L(145, "Middlemarch", "George Eliot"), L(1184, "The Count of Monte Cristo", "Alexandre Dumas"),
    L(4300, "Ulysses", "James Joyce"), L(8800, "The Divine Comedy", "Dante Alighieri"), L(1727, "The Odyssey", "Homer"), L(26, "Paradise Lost", "John Milton")] },
  { id: "ideas", title: "Big ideas", icon: "info", desc: "Philosophy and thinking that shaped the world.", books: [
    L(2680, "Meditations", "Marcus Aurelius"), L(1497, "The Republic", "Plato"), L(1232, "The Prince", "Niccolò Machiavelli"), L(132, "The Art of War", "Sun Tzu"),
    L(205, "Walden", "Henry David Thoreau"), L(147, "Common Sense", "Thomas Paine"), L(1228, "On the Origin of Species", "Charles Darwin"),
    L(23, "Narrative of the Life of Frederick Douglass", "Frederick Douglass"), L(2376, "Up from Slavery", "Booker T. Washington"), L(1322, "Leaves of Grass", "Walt Whitman")] },
];

// School reading lists by grade (US-style grade bands; all public domain).
export const SCHOOL = [
  { id: "k2", title: "Grades K–2", age: 5, books: [L(14838, "The Tale of Peter Rabbit", "Beatrix Potter"), L(11757, "The Velveteen Rabbit", "Margery Williams"), L(11339, "Aesop's Fables", "Aesop"), L(2781, "Just So Stories", "Rudyard Kipling"), L(55, "The Wonderful Wizard of Oz", "L. Frank Baum")] },
  { id: "35", title: "Grades 3–5", age: 8, books: [L(11, "Alice's Adventures in Wonderland", "Lewis Carroll"), L(16, "Peter Pan", "J. M. Barrie"), L(271, "Black Beauty", "Anna Sewell"), L(113, "The Secret Garden", "Frances Hodgson Burnett"), L(1448, "Heidi", "Johanna Spyri"), L(289, "The Wind in the Willows", "Kenneth Grahame"), L(500, "The Adventures of Pinocchio", "Carlo Collodi"), L(236, "The Jungle Book", "Rudyard Kipling"), L(1874, "The Railway Children", "E. Nesbit"), L(778, "Five Children and It", "E. Nesbit"), L(146, "A Little Princess", "Frances Hodgson Burnett"), L(708, "The Princess and the Goblin", "George MacDonald")] },
  { id: "68", title: "Grades 6–8", age: 11, books: [L(120, "Treasure Island", "Robert Louis Stevenson"), L(74, "The Adventures of Tom Sawyer", "Mark Twain"), L(215, "The Call of the Wild", "Jack London"), L(514, "Little Women", "Louisa May Alcott"), L(45, "Anne of Green Gables", "L. M. Montgomery"), L(46, "A Christmas Carol", "Charles Dickens"), L(103, "Around the World in Eighty Days", "Jules Verne"), L(521, "Robinson Crusoe", "Daniel Defoe"), L(2591, "Grimm's Fairy Tales", "Brothers Grimm"), L(1597, "Andersen's Fairy Tales", "Hans Christian Andersen")] },
  { id: "910", title: "Grades 9–10", age: 14, books: [L(1513, "Romeo and Juliet", "William Shakespeare"), L(84, "Frankenstein", "Mary Shelley"), L(1400, "Great Expectations", "Charles Dickens"), L(1727, "The Odyssey", "Homer"), L(98, "A Tale of Two Cities", "Charles Dickens"), L(43, "Dr Jekyll and Mr Hyde", "Robert Louis Stevenson"), L(1533, "Macbeth", "William Shakespeare"), L(36, "The War of the Worlds", "H. G. Wells")] },
  { id: "1112", title: "Grades 11–12", age: 16, books: [L(1342, "Pride and Prejudice", "Jane Austen"), L(76, "Adventures of Huckleberry Finn", "Mark Twain"), L(64317, "The Great Gatsby", "F. Scott Fitzgerald"), L(1524, "Hamlet", "William Shakespeare"), L(219, "Heart of Darkness", "Joseph Conrad"), L(1260, "Jane Eyre", "Charlotte Brontë"), L(2554, "Crime and Punishment", "Fyodor Dostoyevsky"), L(23, "Narrative of the Life of Frederick Douglass", "Frederick Douglass"), L(205, "Walden", "Henry David Thoreau"), L(33, "The Scarlet Letter", "Nathaniel Hawthorne")] },
];

// Catalogue item for a list entry (works offline / when Gutendex is down: the book page fetches details).
export const listItem = (b) => ({ key: "g" + b.gid, source: "gutenberg", gid: b.gid, title: b.title, authors: [{ name: b.author }], cover: `https://www.gutenberg.org/cache/epub/${b.gid}/pg${b.gid}.cover.medium.jpg`, langs: ["en"], subjects: [], url: `https://www.gutenberg.org/ebooks/${b.gid}` });

export function listsPage(q = {}) {
  const page = h("div.page");
  const one = q.id && [...LISTS, ...SCHOOL].find((l) => l.id === q.id);
  if (one) {
    page.append(h("div.page-head", h("h1", one.title)), one.desc ? h("p.muted", one.desc) : null,
      h("div.grid.books", one.books.map((b) => tile(listItem(b)))));
    return page;
  }
  page.append(h("div.page-head", h("h1", "Reading lists")), h("p.muted", "Hand-picked public-domain classics, free to read."));
  for (const l of LISTS) page.append(h("div.section", h("h2", l.title), h("a.small", { href: "#/lists?id=" + l.id }, "See all")), h("p.small.muted.shelf-sub", l.desc), h("div.shelf.books", l.books.slice(0, 12).map((b) => tile(listItem(b)))));
  page.append(h("div.section", h("h2", "School reading lists by grade")));
  for (const l of SCHOOL) page.append(h("div.section.sub", h("h3", l.title), h("a.small", { href: "#/lists?id=" + l.id }, "See all")), h("div.shelf.books", l.books.map((b) => tile(listItem(b)))));
  return page;
}

/* ----------------------------------------------------- authors born today */
const WRITER = /\b(writer|novelist|poet|author|playwright|dramatist|essayist|philosopher|journalist|historian|lyricist|screenwriter)\b/i;
export async function authorsBornToday(date = new Date()) {
  const mm = String(date.getMonth() + 1).padStart(2, "0"), dd = String(date.getDate()).padStart(2, "0");
  const r = await cached("otd:" + mm + dd, 12 * 3600e3, () => fetchJSON(`https://en.wikipedia.org/api/rest_v1/feed/onthisday/births/${mm}/${dd}`, { timeout: 10000, retries: 0 }));
  const out = [];
  for (const b of r.births || []) {
    const p = (b.pages || [])[0];
    if (!p || !WRITER.test(p.description || "") || (b.year && b.year > 1920)) continue;
    out.push({ name: (p.normalizedtitle || p.title || "").replace(/_/g, " ").replace(/\s*\(.*\)$/, ""), year: b.year, desc: p.description, thumb: (p.thumbnail || {}).source || null, url: ((p.content_urls || {}).desktop || {}).page || "" });
  }
  return out.sort((a, b) => (a.year || 0) - (b.year || 0)).slice(0, 12);
}

export function bornTodaySection() {
  const box = h("div.born-row", skeletons(4).map((s) => h("div.born.skeleton", { style: { height: "64px" } })));
  const sec = h("section.born-today", h("div.section", h("h2", "Born on this day"), h("span.small.muted", new Date().toLocaleDateString(undefined, { month: "long", day: "numeric" }))), box);
  authorsBornToday().then((list) => {
    if (!list.length) { sec.remove(); return; }
    box.replaceChildren(...list.map((a) => h("a.born", { href: authorHref(a.name), title: a.desc },
      a.thumb ? h("img", { src: a.thumb, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : h("span.born-ph", a.name.slice(0, 1)),
      h("span.grow", h("strong.ellipsis", a.name), h("span.small.muted.ellipsis", `${a.year || ""} · ${a.desc || ""}`)))));
  }).catch(() => sec.remove());
  return sec;
}

/* -------------------------------------------------------------- kids */
export async function kidsPage() {
  const page = h("div.page.kids");
  const prof = currentProfile();
  const age = prof.kid ? prof.age || 7 : 0;
  page.append(h("div.hero.kids-hero", h("div.grow", h("p.eyebrow", prof.kid ? `Hi ${prof.name}!` : "Kids' corner"), h("h1", "Stories for young readers"),
    h("p.muted", "Picture books, fairy tales and adventures, free and safe to read. Read-aloud works on every book."))));
  page.append(await stickerBook(prof));
  const picture = h("div.shelf.books", skeletons(8));
  const fairy = h("div.shelf.books", skeletons(8));
  const se = h("div.shelf.books", skeletons(8));
  const grades = SCHOOL.filter((l) => !age || l.age <= age + 2);
  page.append(
    h("div.section", h("h2", "Picture books")), h("p.small.muted.shelf-sub", "From Project Gutenberg's children's picture book shelf."), picture,
    h("div.section", h("h2", "Fairy tales & fables")), fairy,
    h("div.section", h("h2", "Beautiful editions")), se,
    ...grades.flatMap((l) => [h("div.section", h("h2", l.title), h("a.small", { href: "#/lists?id=" + l.id }, "See all")), h("div.shelf.books", l.books.map((b) => tile(listItem(b))))]));
  const fill = (el, p) => p.then((r) => el.replaceChildren(...(r.items.length ? r.items.slice(0, 24).map((it) => tile(it)) : [h("p.small.muted", "Nothing here right now.")]))).catch((e) => el.replaceChildren(errorBox(e)));
  fill(picture, searchGutenberg({ topic: "picture books" }));
  fill(fairy, searchGutenberg({ topic: "fairy tales" }));
  fill(se, searchStandard({ tag: "childrens", sort: "popularity", per: 24 }));
  return page;
}

/* ----------------------------------------------------- books like this */
// Gutenberg/Standard Ebooks books that share subjects with this one.
export function similarSection(it) {
  const subjects = (it.subjects || []).map((s) => s.replace(/\s*--.*$/, "").replace(/^Browsing:\s*/, "").trim()).filter((s) => s && s.length < 40 && !/^(fiction|literature|text|ebook)/i.test(s));
  if (!subjects.length) return null;
  const grid = h("div.shelf.books", skeletons(6));
  const sec = h("section", h("div.section", h("h2", "Books like this"), h("span.small.muted", "sharing subjects: " + subjects.slice(0, 2).join(", "))), grid);
  const myLast = ((it.authors || [])[0] || {}).name || "";
  Promise.allSettled(subjects.slice(0, 2).map((s) => searchGutenberg({ topic: s.toLowerCase() }))).then((rs) => {
    const seen = new Set([it.key]);
    const score = new Map();
    for (const r of rs) for (const x of (r.value || { items: [] }).items) {
      if (seen.has(x.key)) { score.get(x.key).n++; continue; }
      seen.add(x.key);
      const shared = (x.subjects || []).filter((s) => subjects.some((t) => s.toLowerCase().includes(t.toLowerCase()))).length;
      score.set(x.key, { x, n: shared + (((x.authors || [])[0] || {}).name === myLast ? -1 : 0), d: x.downloads || 0 });
    }
    const items = [...score.values()].sort((a, b) => b.n - a.n || b.d - a.d).map((v) => v.x).slice(0, 18);
    if (!items.length) { sec.remove(); return; }
    grid.replaceChildren(...items.map((x) => tile(x)));
  });
  return sec;
}

/* ------------------------------------------------------------- random */
export async function randomBook() {
  // Gutenberg ids are dense up to ~75,000; try a few until one exists.
  toast("Picking a random book…");
  try {
    if (!gutendexDown()) {
      const r = await searchGutenberg({ page: 1 + Math.floor(Math.random() * 120) });
      if (r.items.length) { go(bookHref(shuffleArray(r.items)[0].key)); return; }
    }
  } catch {}
  const all = [...LISTS, ...SCHOOL].flatMap((l) => l.books);
  go(bookHref("g" + all[Math.floor(Math.random() * all.length)].gid));
}

// Opens one of your downloaded books at a random place.
export async function randomPage() {
  const books = (await myBooks()).filter((b) => b.downloaded && !/^(pdf|cbz)$/.test(b.format || ""));
  if (!books.length) { toast("Download or import a book first."); return; }
  const b = books[Math.floor(Math.random() * books.length)];
  const ch = Math.floor(Math.random() * Math.max(1, b.chapters || 1));
  go(readHref(b.id).split("?")[0] + `?ch=${ch}&off=${Math.floor(Math.random() * 4000)}`);
}

/* --------------------------------------------------------- sticker book */
// Kids earn a sticker for every book they finish and every day they read 10+ minutes.
export async function stickerBook(prof = currentProfile()) {
  const [books, stats] = await Promise.all([myBooks(), allStats()]);
  const list = stickersFor(books, stats);
  const key = "stickersSeen:" + (prof.id || "main");
  const seen = store.get(key, 0);
  if (list.length > seen) { store.set(key, list.length); if (seen && prof.kid) setTimeout(() => celebrate(list.length - seen === 1 ? "You earned a new sticker!" : `You earned ${list.length - seen} new stickers!`), 300); }
  const sec = h("section.sticker-book", { "aria-label": "Sticker book" },
    h("div.section", h("h2", prof.kid ? "Your sticker book" : "Sticker book"), h("span.small.muted", plural(list.length, "sticker"))));
  if (!list.length) { sec.append(h("p.small.muted", "Finish a book or read for 10 minutes in a day to earn your first sticker.")); return sec; }
  sec.append(h("div.stickers", list.slice(0, 60).map((x, i) => h("span.sticker" + (x.big ? ".big" : "") + (seen && i < list.length - seen ? ".new" : ""), { title: `${x.label}${x.date ? " · " + x.date : ""}`, role: "img", "aria-label": x.label }, x.emoji))));
  return sec;
}
