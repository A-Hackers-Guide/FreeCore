// Study helpers: citation formatting (APA, MLA, Chicago), ISBN, Open Library mapping,
// the focus timer's per-day session count, and the Flesch-Kincaid grade the word counter shows.
//   node --test tests/study5.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as S from "../lib/study5.js";
import { readability } from "../lib/text3.js";
import { TOOLS } from "../registry.js";

const text = (style, src) => S.citationText(S.formatCitation(style, src));
const book = { type: "book", authors: S.parseAuthors("Austen, Jane"), title: "Pride and Prejudice", date: "2003", publisher: "Penguin Books", city: "London" };
const web = { type: "website", authors: [{ first: "", last: "World Health Organization" }], title: "Physical activity", site: "WHO", date: "2022-10-05", url: "https://www.who.int/news-room/fact-sheets/detail/physical-activity", accessed: "2024-01-05" };
const art = { type: "article", authors: S.parseAuthors("Smith, John Paul; Lee, Ann; Van der Berg, Hans"), title: "Sleep and memory", journal: "Journal of Learning", volume: "12", issue: "3", pages: "45-67", date: "2020", doi: "10.1000/xyz123" };

test("APA 7: book, website, article", () => {
  assert.equal(text("apa", book), "Austen, J. (2003). Pride and Prejudice. Penguin Books.");
  assert.equal(text("apa", web), "World Health Organization. (2022, October 5). Physical activity. WHO. https://www.who.int/news-room/fact-sheets/detail/physical-activity");
  assert.equal(text("apa", art), "Smith, J. P., Lee, A., & Van der Berg, H. (2020). Sleep and memory. Journal of Learning, 12(3), 45–67. https://doi.org/10.1000/xyz123");
});
test("MLA 9: book, website, article", () => {
  assert.equal(text("mla", book), "Austen, Jane. Pride and Prejudice. Penguin Books, 2003.");
  assert.equal(text("mla", web), "World Health Organization. “Physical activity.” WHO, 5 Oct. 2022, www.who.int/news-room/fact-sheets/detail/physical-activity. Accessed 5 Jan. 2024.");
  assert.equal(text("mla", art), "Smith, John Paul, et al. “Sleep and memory.” Journal of Learning, vol. 12, no. 3, 2020, pp. 45–67. https://doi.org/10.1000/xyz123.");
});
test("Chicago 17 bibliography: book, website, article", () => {
  assert.equal(text("chicago", book), "Austen, Jane. Pride and Prejudice. London: Penguin Books, 2003.");
  assert.equal(text("chicago", web), "World Health Organization. “Physical activity.” WHO. October 5, 2022. https://www.who.int/news-room/fact-sheets/detail/physical-activity.");
  assert.equal(text("chicago", art), "Smith, John Paul, Ann Lee, and Hans Van der Berg. “Sleep and memory.” Journal of Learning 12, no. 3 (2020): 45–67. https://doi.org/10.1000/xyz123.");
});
test("italics: titles of books and journals are italic runs, the rest is plain text", () => {
  assert.deepEqual(S.formatCitation("apa", book), ["Austen, J. (2003). ", { i: "Pride and Prejudice" }, ". Penguin Books."]);
  assert.deepEqual(S.formatCitation("mla", art).filter((x) => typeof x === "object"), [{ i: "Journal of Learning" }]);
});
test("author counts: two, many; APA initials; an organisation has none", () => {
  const two = { ...book, authors: S.parseAuthors("Smith, John\nJane Doe") };
  assert.equal(text("apa", two), "Smith, J., & Doe, J. (2003). Pride and Prejudice. Penguin Books.");
  assert.equal(text("mla", two), "Smith, John, and Jane Doe. Pride and Prejudice. Penguin Books, 2003.");
  assert.equal(text("chicago", two), "Smith, John, and Jane Doe. Pride and Prejudice. London: Penguin Books, 2003.");
  const many = { ...book, authors: Array.from({ length: 12 }, (_, i) => ({ first: "F" + i, last: "L" + i })) };
  assert.match(text("chicago", many), /^L0, F0, F1 L1, F2 L2, F3 L3, F4 L4, F5 L5, F6 L6, et al\. Pride/);
  assert.match(text("mla", many), /^L0, F0, et al\. Pride/);
  assert.match(text("apa", { ...book, authors: [{ first: "Jean-Paul", last: "Sartre" }] }), /^Sartre, J\.-P\. \(/);
  assert.equal(S.initials("John Ronald Reuel"), "J. R. R.");
});
test("no author: the title leads; no date: n.d. in APA; a title ending in ? gets no extra full stop", () => {
  const nb = { type: "book", title: "Who Moved My Cheese?", date: "1998", publisher: "Putnam", edition: "2nd" };
  assert.equal(text("apa", nb), "Who Moved My Cheese? (2nd ed.). (1998). Putnam.");
  assert.equal(text("mla", nb), "Who Moved My Cheese? 2nd ed., Putnam, 1998.");
  assert.equal(text("chicago", nb), "Who Moved My Cheese? 2nd ed. Putnam, 1998.");
  const nw = { type: "website", title: "Cats are great", url: "https://ex.com/a" };
  assert.equal(text("apa", nw), "Cats are great. (n.d.). https://ex.com/a");
  assert.equal(text("mla", nw), "“Cats are great.” ex.com/a.");
  assert.equal(text("chicago", nw), "“Cats are great.” https://ex.com/a.");
  assert.equal(text("chicago", { ...nw, accessed: "March 4, 2023" }), "“Cats are great.” Accessed March 4, 2023. https://ex.com/a.");
  assert.equal(text("apa", { type: "book", authors: [{ first: "A", last: "B" }], title: "Done", date: "", publisher: "" }), "B, A. (n.d.). Done.");
});
test("hostile and odd input never throws and never prints undefined / null", () => {
  for (const style of ["apa", "mla", "chicago"]) {
    for (const src of [null, undefined, {}, { type: "nope" }, { type: "article", authors: "x", title: 5 }, { type: "website", authors: [null, {}, { last: "  " }], title: "T", date: "zzz", url: 3 }]) {
      const t = text(style, src);
      assert.equal(typeof t, "string");
      assert.ok(!/undefined|null|NaN|\[object/.test(t), style + ": " + t);
    }
  }
});

test("parseAuthor: Last, First / First Last / particles / single names", () => {
  assert.deepEqual(S.parseAuthor("Austen, Jane"), { first: "Jane", last: "Austen" });
  assert.deepEqual(S.parseAuthor("Jane Austen"), { first: "Jane", last: "Austen" });
  assert.deepEqual(S.parseAuthor("Ludwig van Beethoven"), { first: "Ludwig", last: "van Beethoven" });
  assert.deepEqual(S.parseAuthor("Plato"), { first: "", last: "Plato" });
  assert.equal(S.parseAuthor("  "), null);
  assert.equal(S.parseAuthors("A B\n\n; C D;").length, 2);
});
test("parseDate: year, full dates, month names, nonsense", () => {
  assert.deepEqual(S.parseDate("2023-03-04"), { y: 2023, m: 3, d: 4 });
  assert.deepEqual(S.parseDate("2023-03"), { y: 2023, m: 3, d: 0 });
  assert.deepEqual(S.parseDate("1999"), { y: 1999, m: 0, d: 0 });
  assert.deepEqual(S.parseDate("March 4, 2023"), { y: 2023, m: 3, d: 4 });
  assert.deepEqual(S.parseDate("Oct 2008"), { y: 2008, m: 10, d: 0 });
  assert.equal(S.parseDate("soon"), null);
  assert.equal(S.parseDate(""), null);
});

test("ISBN: valid 10 and 13 (with hyphens), bad check digit, junk", () => {
  assert.equal(S.cleanIsbn("978-0-14-143951-8"), "9780141439518");
  assert.equal(S.cleanIsbn("0-14-143951-3"), "0141439513");
  assert.equal(S.cleanIsbn("080442957x"), "080442957X");
  assert.equal(S.cleanIsbn("9780141439519"), null);
  assert.equal(S.cleanIsbn("12345"), null);
  assert.equal(S.cleanIsbn("../../etc"), null);
  assert.equal(S.cleanIsbn(null), null);
  assert.equal(S.isbnUrl("9780141439518"), "https://openlibrary.org/isbn/9780141439518.json");
  assert.equal(S.authorUrl("/authors/OL21594A"), "https://openlibrary.org/authors/OL21594A.json");
  assert.equal(S.authorUrl("/authors/../x"), null);
  assert.equal(S.authorUrl("https://evil.example/authors/OL1A"), null);
});
test("Open Library record -> citation fields", () => {
  const b = S.fromOpenLibrary({ title: "Pride and Prejudice", subtitle: "A Novel", publishers: ["Penguin Classics"], publish_places: ["London, UK"], publish_date: "December 31, 2002", edition_name: "Revised ed." }, ["Jane Austen"]);
  assert.deepEqual(b, { type: "book", authors: [{ first: "Jane", last: "Austen" }], title: "Pride and Prejudice: A Novel", publisher: "Penguin Classics", city: "London", edition: "Revised ed.", date: "2002" });
  assert.equal(text("apa", b), "Austen, J. (2002). Pride and Prejudice: A Novel (Revised ed.). Penguin Classics.");
  assert.deepEqual(S.fromOpenLibrary(null), { type: "book" });
  assert.deepEqual(S.fromOpenLibrary({ title: 5, publishers: [7] }), { type: "book" });
});

test("sessions per day: bump, per-day separation, clean-up of hostile saved data", () => {
  const d1 = new Date(2026, 11, 4, 9), d2 = new Date(2026, 11, 5, 9);
  let m = S.bumpSessions({}, d1);
  m = S.bumpSessions(m, d1); m = S.bumpSessions(m, d2);
  assert.deepEqual(m, { "2026-12-04": 2, "2026-12-05": 1 });
  assert.equal(S.sessionsOn(m, d1), 2); assert.equal(S.sessionsOn(m, new Date(2026, 11, 6)), 0);
  assert.deepEqual(S.cleanSessions({ "2026-01-01": 3, "bad": 2, "2026-01-02": -1, "2026-01-03": 1.5, "2026-01-04": "9", "2026-01-05": 5000 }), { "2026-01-01": 3 });
  assert.deepEqual(S.cleanSessions(null), {}); assert.deepEqual(S.cleanSessions([1]), {});
  const old = Object.fromEntries(Array.from({ length: 120 }, (_, i) => [`2026-${String(1 + Math.floor(i / 28)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`, 1]));
  assert.equal(Object.keys(S.cleanSessions(old)).length, 90);
  assert.equal(S.dayKey(new Date(2026, 0, 2)), "2026-01-02");
});
test("the focus timer counts a session only when it runs out, not when skipped", () => {
  const src = readFileSync(new URL("../services.js", import.meta.url), "utf8");
  assert.match(src, /if \(rang && p\.phase === "focus"\) p\.sessions = bumpSessions\(p\.sessions\)/);
  assert.match(src, /export const pomoToday/);
  assert.match(src, /function pomoSkip|export function pomoSkip\(\) \{ advancePomo\(false\); \}/);
  // Notifications for the focus timer are fixed text (no user-entered words).
  const tick = src.slice(src.indexOf("if (p && p.endAt && p.endAt <= now)"), src.indexOf("const d = new Date();"));
  assert.match(tick, /Time for a break/); assert.ok(!/\.name|label|title/.test(tick.replace(/alertRing\(was/, "")), "no user text in the notification");
});

test("Flesch-Kincaid grade (as the word counter shows it)", () => {
  // 9 words, 11 syllables, 1 sentence: 0.39 x 9 + 11.8 x 11/9 - 15.59 = 2.34
  const r = readability("The quick brown fox jumps over the lazy dog.");
  assert.equal(r.words, 9); assert.equal(r.sentences, 1); assert.equal(r.syllables, 11);
  assert.equal(r.fkGrade, 2.3);
  assert.equal(r.fleschRE, Math.round((206.835 - 1.015 * 9 - 84.6 * (11 / 9)) * 10) / 10);
  assert.ok(readability("Photosynthesis demonstrates extraordinarily sophisticated biochemical interdependence among chloroplasts, mitochondria, and environmental conditions.").fkGrade > 15);
  assert.equal(readability(""), null);
  assert.equal(S.gradeLabel(8.24), "grade 8.2"); assert.equal(S.gradeLabel(-1.5), "below grade 1"); assert.equal(S.gradeLabel(25), "post-graduate"); assert.equal(S.gradeLabel(NaN), "—");
});

test("registry: the citation tool is listed (and findable); the older focus timer and word counter mention the new features", () => {
  const byId = Object.fromEntries(TOOLS.map((t) => [t.id, t]));
  const c = byId.citation;
  assert.ok(c && c.mod === "study5" && c.cat === "learn" && c.how && c.keywords.includes("apa") && c.keywords.includes("isbn"));
  assert.match(byId.pomodoro.how, /each day/); assert.match(byId.counter.keywords, /flesch/);
  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  for (const f of ["tools/study5.js", "lib/study5.js"]) assert.ok(sw.includes(`"${f}"`), f);
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /connect-src[^;]*https:\/\/openlibrary\.org/);
});

test("Open Library quirks: authors only on the work, legacy text authors, junk edition names", () => {
  assert.deepEqual(S.authorKeysOf({ authors: [{ key: "/authors/OL1A" }, { key: "/nope" }, null] }), ["/authors/OL1A"]);
  assert.deepEqual(S.authorKeysOf({ authors: [{ author: { key: "/authors/OL21594A" }, type: { key: "/type/author_role" } }] }), ["/authors/OL21594A"], "a work lists { author: { key } }");
  assert.deepEqual(S.authorKeysOf({}), []); assert.deepEqual(S.authorKeysOf(null), []);
  assert.equal(S.workUrl("/works/OL66554W"), "https://openlibrary.org/works/OL66554W.json");
  assert.equal(S.workUrl("/works/../x"), null);
  assert.equal(S.cleanLegacyAuthor("Austen, Jane, 1775-1817."), "Austen, Jane");
  assert.equal(S.cleanLegacyAuthor("Lee, Ann, 1950-"), "Lee, Ann");
  assert.equal(S.cleanLegacyAuthor("Tolkien, J. R. R."), "Tolkien, J. R. R");
  const real = { title: "Pride and Prejudice", publishers: ["Penguin Books"], publish_places: ["London"], publish_date: "2003", edition_name: "Tanner introduction (3)", author: ["Austen, Jane, 1775-1817."], works: [{ key: "/works/OL66554W" }] };
  assert.deepEqual(S.fromOpenLibrary(real), { type: "book", authors: [{ first: "Jane", last: "Austen" }], title: "Pride and Prejudice", publisher: "Penguin Books", city: "London", date: "2003" }, "the odd edition name is dropped");
  assert.equal(S.fromOpenLibrary({ title: "X", edition_name: "2nd ed." }).edition, "2nd ed.");
  assert.equal(S.fromOpenLibrary({ title: "X", edition_name: "Revised edition" }).edition, "Revised edition");
  assert.equal(S.fromOpenLibrary({ title: "X", edition_name: "Anything (4)" }).edition, undefined);
  assert.deepEqual(S.fromOpenLibrary(real, ["Jane Austen"]).authors, [{ first: "Jane", last: "Austen" }], "looked-up names win over the old text field");
});
