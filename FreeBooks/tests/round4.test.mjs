// node --test FreeBooks/tests/round4.test.mjs  (library tools, book clubs, stickers, audiobook helpers, study guide)
import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../logic.js";

test("duplicate finder groups the same book across editions", () => {
  const books = [
    { id: "g1342", title: "Pride and Prejudice", author: "Jane Austen", downloaded: true },
    { id: "se:x", title: "Pride & Prejudice", author: "Austen, Jane" },
    { id: "local:1", title: "The Pride and Prejudice (Illustrated)", author: "J. Austen" },
    { id: "g158", title: "Emma", author: "Jane Austen" },
    { id: "local:a", title: "notes", author: "", fileName: "Notes.txt", size: 100 },
    { id: "local:b", title: "Notes copy", author: "", fileName: "notes.TXT", size: 100 },
  ];
  // "&" and "and" normalise differently; titles with "the" and a subtitle do match.
  assert.equal(L.normTitle("The Pride and Prejudice (Illustrated)"), L.normTitle("Pride and Prejudice"));
  const g = L.findDuplicates(books);
  const ids = g.map((x) => x.map((b) => b.id).sort().join(","));
  assert.ok(ids.includes("g1342,local:1"));
  assert.ok(ids.includes("local:a,local:b"));
  assert.ok(!ids.some((x) => x.includes("g158")));
  assert.equal(L.keeperOf(g.find((x) => x.some((b) => b.id === "g1342"))).id, "g1342");
});

test("tags normalise and library CSV escapes", () => {
  assert.deepEqual(L.normTags("Classics, #school,  classics ,, Summer Reading"), ["classics", "school", "summer reading"]);
  assert.deepEqual(L.normTags(["A", "a", ""]), ["a"]);
  const csv = L.libraryCsv([{ id: "g1", title: 'He said "hi", twice', author: "A, B", tags: ["x", "y"], shelves: ["s1"], status: "finished", finishedAt: Date.UTC(2026, 0, 2), series: { name: "S", n: 2 } }], { progress: { g1: { pct: 0.5 } }, shelves: [{ id: "s1", name: "Fav" }] });
  const [head, row] = csv.replace(/^﻿/, "").split("\r\n");
  assert.match(head, /^id,title,author,series,seriesNumber,status/);
  assert.match(row, /^g1,"He said ""hi"", twice","A, B",S,2,Finished,,50,x; y,Fav,/);
  assert.match(row, /2026-01-02/);
  const rows = L.libraryRows([{ id: "z", title: "Z" }]);
  assert.equal(rows[0].status, "");
});

test("book club plan splits chapters evenly and skips front matter", () => {
  const ch = ["Cover", "Contents", ...Array.from({ length: 12 }, (_, i) => "Chapter " + (i + 1))];
  const c = L.planClub({ chapters: ch, sessions: 4, start: "2026-12-07", every: 7, book: { title: "Emma" } });
  assert.equal(c.name, "Emma club");
  assert.deepEqual(c.sessions.map((s) => [s.from, s.to]), [[2, 4], [5, 7], [8, 10], [11, 13]]);
  assert.deepEqual(c.sessions.map((s) => s.date), ["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]);
  assert.equal(c.sessions[0].label, "Chapter 1 – Chapter 3");
  assert.equal(c.sessions[0].q.length, 3);
  assert.equal(L.planClub({ chapters: ch, questions: false }).sessions[0].q.length, 0);
  // More meetings than chapters still gives valid ranges.
  const tiny = L.planClub({ chapters: ["One", "Two"], sessions: 5 });
  assert.ok(tiny.sessions.every((s) => s.to >= s.from && s.to <= 1));
});

test("club timing, pace and share code round trip", () => {
  const c = L.planClub({ chapters: Array.from({ length: 10 }, (_, i) => "Chapter " + (i + 1)), sessions: 2, start: "2026-12-10", every: 7, book: { title: "Ünïcode “Book”", author: "Ö", key: "g11", url: "https://www.gutenberg.org/ebooks/11" } });
  assert.deepEqual(L.clubNow(c, new Date(2026, 11, 8)), { index: 0, days: 2, today: false });
  assert.equal(L.clubNow(c, new Date(2026, 11, 17)).today, true);
  assert.equal(L.clubNow(c, new Date(2027, 0, 1)).index, -1);
  assert.equal(L.clubPace(c, 2, new Date(2026, 11, 8)), "on");
  assert.equal(L.clubPace(c, 7, new Date(2026, 11, 8)), "ahead");
  assert.equal(L.clubPace(c, 1, new Date(2026, 11, 15)), "behind");
  const code = L.encodeClub(c);
  assert.match(code, /^FBC1\.[A-Za-z0-9_-]+$/);
  const d = L.decodeClub("Join us: https://x/#/club?c=" + code);
  assert.equal(d.book.title, c.book.title);
  assert.equal(d.book.key, "g11");
  assert.deepEqual(d.sessions.map((s) => [s.date, s.from, s.to]), c.sessions.map((s) => [s.date, s.from, s.to]));
  assert.throws(() => L.decodeClub("nope"), /isn't a FreeBooks club/);
  assert.throws(() => L.decodeClub("FBC1.!!!!"), /club/);
  // Only https links survive decoding.
  const evil = L.encodeClub({ ...c, book: { ...c.book, url: "javascript:alert(1)" } });
  assert.equal(L.decodeClub(evil).book.url, "");
  const ics = L.clubIcs({ ...c, id: "abc" }, new Date(Date.UTC(2026, 11, 1)));
  assert.match(ics, /BEGIN:VCALENDAR\r\n/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.match(ics, /DTSTART;VALUE=DATE:20261210\r\nDTEND;VALUE=DATE:20261211/);
  assert.ok(ics.split("\r\n").every((l) => l.length <= 75));
});

test("kids stickers: one per finished book and per 10-minute day", () => {
  const s = L.stickersFor([{ id: "a", title: "A", status: "finished", finishedAt: new Date(2026, 10, 5).getTime() }, { id: "b", title: "B", status: "reading" }], { "2026-11-04": { sec: 900 }, "2026-11-03": { sec: 100 }, bad: { sec: 9999 } });
  assert.equal(s.length, 2);
  assert.equal(s[0].big, true);
  assert.equal(s[1].date, "2026-11-04");
  assert.equal(L.stickersFor([{ id: "a", title: "A", status: "finished" }])[0].emoji, L.stickersFor([{ id: "a", title: "A", status: "finished" }])[0].emoji);
});

test("sleep fade and skip-silence helpers", () => {
  assert.equal(L.fadeGain(60000, 30000), 1);
  assert.equal(L.fadeGain(0), 0);
  assert.equal(L.fadeGain(-5), 0);
  assert.ok(L.fadeGain(15000, 30000) > 0.4 && L.fadeGain(15000, 30000) < 0.6);
  assert.ok(L.fadeGain(5000) < L.fadeGain(10000));
  assert.equal(L.rmsLevel(new Float32Array([0.5, -0.5])), 0.5);
  assert.equal(L.rmsLevel(new Uint8Array([128, 128])), 0);
  const st = {};
  const rates = [];
  for (let i = 0; i < 10; i++) rates.push(L.silenceStep(st, 0.001));
  assert.equal(rates[5], 1);   // 300 ms quiet: not yet
  assert.equal(rates[6], 3);   // 350 ms: skip
  assert.equal(L.silenceStep(st, 0.2), 1); // speech resets
  assert.ok(st.savedMs > 0);
});

test("study guide markdown and html", () => {
  const g = { record: { title: "Emma", author: "Jane Austen" }, citation: { style: "APA", text: "Austen, J. (1815). Emma." },
    summaries: { 2: { title: "Chapter 3", text: "Emma meets <Harriet>." } }, highlights: [{ ch: 2, start: 5, text: "A quote", note: "why", chTitle: "Chapter 3" }, { ch: 0, start: 1, text: "First", chTitle: "Chapter 1" }],
    vocab: [{ word: "officious", def: "too eager" }], date: new Date(Date.UTC(2026, 11, 3)) };
  const md = L.studyGuideMarkdown(g);
  assert.ok(md.indexOf("### Chapter 1") < md.indexOf("### Chapter 3"));
  assert.match(md, /\*\*Summary\.\*\* Emma meets <Harriet>\./);
  assert.match(md, /> A quote\n\n- why/);
  assert.match(md, /- \*\*officious\*\* — too eager/);
  const html = L.studyGuideHtml(g);
  assert.match(html, /<h1>Emma<\/h1>/);
  assert.match(html, /&lt;Harriet&gt;/);
  assert.doesNotMatch(html, /<Harriet>/);
  assert.match(html, /<ul><li><strong>officious<\/strong>/);
});
