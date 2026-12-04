// node --test FreeBooks/tests/logic.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../logic.js";

test("RSVP tokenizer keeps offsets and paragraph breaks", () => {
  const t = "Call me Ishmael.\n\nSome years ago";
  const w = L.tokenizeRsvp(t);
  assert.deepEqual(w.map((x) => x.w), ["Call", "me", "Ishmael.", "Some", "years", "ago"]);
  assert.equal(t.slice(w[2].i, w[2].i + w[2].w.length), "Ishmael.");
  assert.equal(w[3].para, true);
  assert.equal(w[1].para, false);
});

test("ORP index skips leading punctuation", () => {
  assert.equal(L.orpIndex("a"), 0);
  assert.equal(L.orpIndex("word"), 1);
  assert.equal(L.orpIndex("“Hello"), 2);
  assert.equal(L.orpIndex("extraordinary"), 3);
});

test("RSVP delays pause at punctuation and paragraphs", () => {
  const base = L.rsvpDelay("cat", 300);
  assert.equal(base, 200);
  assert.ok(L.rsvpDelay("cat.", 300) > L.rsvpDelay("cat,", 300));
  assert.ok(L.rsvpDelay("cat,", 300) > base);
  assert.ok(L.rsvpDelay({ w: "cat", para: true }, 300) > base);
  assert.ok(L.rsvpDelay("incomprehensibilities", 300) > base);
});

const CLIP = `﻿Pride and Prejudice (Austen, Jane)
- Your Highlight on page 1 | Location 5-6 | Added on Monday, March 5, 2018 10:12:34 PM

It is a truth universally acknowledged
==========
Pride and Prejudice (Austen, Jane)
- Your Highlight on page 1 | Location 5-7 | Added on Monday, March 5, 2018 10:12:40 PM

It is a truth universally acknowledged, that a single man
==========
Pride and Prejudice (Austen, Jane)
- Your Note on page 1 | Location 7 | Added on Monday, March 5, 2018 10:13:00 PM

famous opening
==========
Moby Dick (Herman Melville)
- Your Bookmark on Location 300 | Added on Tuesday, March 6, 2018 9:00:00 AM


==========
Moby Dick (Herman Melville)
- Your Highlight on Location 410-411 | Added on Tuesday, March 6, 2018 9:01:00 AM

Call me Ishmael.
==========
`;

test("Kindle clippings: grouping, longer duplicates win, notes attach", () => {
  assert.ok(L.looksLikeClippings(CLIP));
  assert.ok(!L.looksLikeClippings("Just a story.\nIt was a dark night."));
  const books = L.parseClippings(CLIP);
  assert.equal(books.length, 2);
  const pp = books.find((b) => b.title === "Pride and Prejudice");
  assert.equal(pp.author, "Jane Austen");
  assert.equal(pp.highlights.length, 1);
  assert.match(pp.highlights[0].text, /single man$/);
  assert.equal(pp.highlights[0].note, "famous opening");
  assert.equal(pp.highlights[0].loc, 5);
  assert.ok(pp.highlights[0].date > 0);
  const md = books.find((b) => b.title === "Moby Dick");
  assert.equal(md.author, "Herman Melville");
  assert.equal(md.bookmarks, 1);
  assert.equal(md.highlights[0].text, "Call me Ishmael.");
});

test("forecast and daily pace", () => {
  const now = new Date(2026, 11, 3);
  const stats = { [L.ymd(now)]: { sec: 1800, books: { b1: 1800 } }, [L.ymd(new Date(2026, 11, 1))]: { sec: 1800, books: { b1: 1800 } } };
  const daily = L.bookDailySec(stats, "b1", 14, now);
  assert.equal(daily, 1200); // 3600 s over the 3 days since first read
  const f = L.forecastFinish({ pct: 0.25, readSec: 3600, dailySec: daily, now });
  assert.equal(f.remainingSec, 10800);
  assert.equal(f.days, 9);
  assert.equal(f.date, "2026-12-12");
  assert.equal(L.forecastFinish({ pct: 0.01, readSec: 3600 }), null);
  assert.equal(L.forecastFinish({ pct: 0.5, readSec: 3600, dailySec: 0 }).days, null);
  assert.equal(L.bookDailySec(stats, "nope", 14, now), 0);
});

test("goal pace", () => {
  const mid = new Date(2026, 6, 2);
  assert.equal(L.goalPace({ finished: 2, goal: 12, now: mid }).status, "behind");
  assert.equal(L.goalPace({ finished: 9, goal: 12, now: mid }).status, "ahead");
  assert.equal(L.goalPace({ finished: 6, goal: 12, now: mid }).status, "on");
  assert.equal(L.goalPace({ finished: 12, goal: 12, now: mid }).status, "done");
});

test("heatmap shape, levels and best streak", () => {
  const end = new Date(2026, 11, 3); // a Thursday
  const stats = { "2026-12-03": { sec: 45 * 60 }, "2026-12-02": { sec: 5 * 60 }, "2026-12-01": { sec: 12 * 60 }, "2026-11-20": { sec: 3 * 3600 } };
  const hm = L.heatmapWeeks(stats, { end, weeks: 53, goalMin: 20 });
  assert.equal(hm.weeks.length, 53);
  const lastWeek = hm.weeks[52];
  assert.equal(lastWeek[4].key, "2026-12-03");
  assert.equal(lastWeek[4].level, 4);
  assert.equal(lastWeek[3].level, 1);
  assert.equal(lastWeek[2].level, 2);
  assert.equal(lastWeek[5].future, true);
  assert.equal(hm.daysRead, 4);
  assert.equal(L.bestStreak(stats), 3);
  assert.equal(L.bestStreak({}), 0);
});

test("achievements", () => {
  const list = L.achievements({ stats: { "2026-01-01": { sec: 7300, pages: 10 } }, books: [{ status: "finished", lang: "en", moods: ["dark"] }, { status: "dnf" }], highlights: [{ note: "x" }, {}], vocab: 3 });
  const by = Object.fromEntries(list.map((a) => [a.id, a]));
  assert.equal(by.first.got, true);
  assert.equal(by.marathon.got, true);
  assert.equal(by.dnf.got, true);
  assert.equal(by.ten.got, false);
  assert.equal(by.ten.progress, 0.1);
  assert.equal(by.notes.value, 1);
  assert.ok(list.every((a) => a.progress >= 0 && a.progress <= 1 && a.title && a.icon));
});

test("reading mix", () => {
  const m = L.readingMix([{ status: "finished", moods: ["dark", "tense"], pace: "fast", format: "epub", lang: "en", author: "A", rating: 4, readSec: 3600 }, { status: "reading", moods: ["dark"], format: "pdf", lang: "fr", author: "B", rating: 5 }, { status: "want", moods: ["funny"] }]);
  assert.equal(m.n, 2);
  assert.deepEqual(m.moods[0], ["dark", 2]);
  assert.equal(m.avgRating, 4.5);
  assert.equal(m.hours, 1);
  assert.ok(!m.moods.some(([k]) => k === "funny"));
});

test("tap zones", () => {
  assert.equal(L.tapAction(0.1, 0.5), "prev");
  assert.equal(L.tapAction(0.9, 0.5), "next");
  assert.equal(L.tapAction(0.5, 0.5), "menu");
  assert.equal(L.tapAction(0.1, 0.5, "sides", true), "next");
  assert.equal(L.tapAction(0.5, 0.05, "kindle"), "menu");
  assert.equal(L.tapAction(0.5, 0.5, "kindle"), "next");
  assert.equal(L.tapAction(0.1, 0.5, "kindle"), "prev");
  assert.equal(L.tapAction(0.5, 0.1, "topbottom"), "prev");
  assert.equal(L.tapAction(0.5, 0.9, "topbottom"), "next");
  assert.equal(L.tapAction(0.1, 0.5, "reverse"), "next");
});

test("tags and context sentences", () => {
  assert.deepEqual(L.extractTags("Great line #Love #theme-2 and #love again, not a&#39; or mid#word"), ["love", "theme-2"]);
  const t = "First one here. The quick brown fox jumps! Last bit";
  const s = t.indexOf("brown");
  assert.equal(L.contextSentence(t, s, s + 5), "The quick brown fox jumps!");
  assert.equal(L.contextSentence("no punctuation at all", 3, 5), "no punctuation at all");
  assert.ok(L.contextSentence("x ".repeat(1000), 1000, 1001, 100).length <= 100);
});

test("Wikisource subpages", () => {
  const hrefs = ["./The_Time_Machine", "./Author:H._G._Wells", "./The_Time_Machine_(Heinemann_text)/Chapter_1", "./The_Time_Machine_(Heinemann_text)/Chapter_2#x", "./The_Time_Machine_(Heinemann_text)/Chapter_1", "./The%20Time%20Machine%20(Heinemann%20text)/Chapter_3"];
  assert.deepEqual(L.wsSubpages(hrefs, "The Time Machine (Heinemann text)"), ["The_Time_Machine_(Heinemann_text)/Chapter_1", "The_Time_Machine_(Heinemann_text)/Chapter_2", "The_Time_Machine_(Heinemann_text)/Chapter_3"]);
});

test("night shift schedule", () => {
  assert.equal(L.warmActive("off", 23), false);
  assert.equal(L.warmActive("on", 12), true);
  assert.equal(L.warmActive("night", 22), true);
  assert.equal(L.warmActive("night", 6), true);
  assert.equal(L.warmActive("night", 12), false);
  assert.equal(L.warmActive("night", 14, 13, 15), true);
});

test("custom CSS is scoped to the book text", () => {
  assert.equal(L.scopeCss("p { text-indent: 3em }"), ".reader .rd-flow p { text-indent: 3em }");
  assert.equal(L.scopeCss("color: red"), ".reader .rd-flow { color: red }");
  assert.equal(L.scopeCss("h1, h2 { color: red } body { margin: 0 }"), ".reader .rd-flow h1, .reader .rd-flow h2 { color: red }\n.reader .rd-flow { margin: 0 }");
  assert.equal(L.scopeCss("@import url(x.css); </style><script>p{color:red}"), ".reader .rd-flow <script>p { color:red }");
  assert.equal(L.scopeCss(""), "");
});

test("exports escape content", () => {
  const html = L.highlightsHtml({ title: "A <b>book</b>", author: "Me" }, [{ ch: 0, start: 0, text: "x < y", note: "n & m", color: "green", chTitle: "One" }]);
  assert.match(html, /A &lt;b&gt;book&lt;\/b&gt;/);
  assert.match(html, /x &lt; y/);
  assert.match(html, /n &amp; m/);
  const csv = L.vocabCsv([{ word: "quixotic", def: 'idealistic, "unrealistic"', context: "a, b", added: 0 }]);
  assert.match(csv, /"idealistic, ""unrealistic"""/);
  assert.ok(csv.startsWith("﻿Word,"));
});
