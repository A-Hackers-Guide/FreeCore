// node --test FreeBooks/tests/round7.test.mjs  (round 7: per-book read-aloud settings, streak calendar with
// rest days, club packet files, reading level, PDF colour modes, highlight colour meanings, study guide extras)
import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../logic.js";

test("read-aloud: a book's own voice and speed win, the usual ones fill gaps", () => {
  assert.deepEqual(L.ttsFor({ voice: "v1", rate: 1.2 }), { voice: "v1", rate: 1.2, own: false });
  assert.deepEqual(L.ttsFor({ voice: "v1", rate: 1.2 }, { voice: "v2", rate: 0.8 }), { voice: "v2", rate: 0.8, own: true });
  assert.deepEqual(L.ttsFor({ voice: "v1", rate: 1.2 }, { voice: "", rate: null }), { voice: "v1", rate: 1.2, own: true });
  assert.equal(L.ttsFor({ rate: 9 }).rate, 3); // clamped
  assert.equal(L.ttsFor({ rate: "x" }).rate, 1);
});

const day = (y, m, d) => new Date(y, m - 1, d, 12);
const statsFor = (keys, sec = 600) => Object.fromEntries(keys.map((k) => [k, { sec, pages: 3, books: { b1: sec } }]));

test("streak: consecutive days, today not read yet doesn't break it", () => {
  const s = statsFor(["2026-12-01", "2026-12-02", "2026-12-03"]);
  assert.equal(L.streakDays(s, { today: day(2026, 12, 4) }).current, 3);
  assert.equal(L.streakDays(s, { today: day(2026, 12, 5) }).current, 0);
  assert.equal(L.streakDays(s, { today: day(2026, 12, 5) }).best, 3);
  assert.equal(L.streakDays({}, { today: day(2026, 12, 5) }).current, 0);
  // Under the minimum doesn't count.
  assert.equal(L.streakDays({ "2026-12-04": { sec: 30 } }, { today: day(2026, 12, 4) }).current, 0);
});

test("streak: rest days keep a streak going (per Monday-to-Sunday week) but don't add to it", () => {
  // Mon 30 Nov, Tue 1, Wed 2 read; Thu 3 skipped; Fri 4 read.
  const s = statsFor(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-04"]);
  assert.equal(L.streakDays(s, { today: day(2026, 12, 4) }).current, 1);
  const r = L.streakDays(s, { today: day(2026, 12, 4), rest: 1 });
  assert.equal(r.current, 4);
  assert.equal(r.days.get("2026-12-03").rest, true);
  // Two skips in the same week with one rest day allowed: broken.
  const s2 = statsFor(["2026-11-30", "2026-12-03", "2026-12-04"]);
  assert.equal(L.streakDays(s2, { today: day(2026, 12, 4), rest: 1 }).current, 2);
  // A new week gives a new rest day.
  const s3 = statsFor(["2026-12-05", "2026-12-07", "2026-12-09"]);
  assert.equal(L.streakDays(s3, { today: day(2026, 12, 9), rest: 1 }).current, 3);
});

test("streak calendar: whole weeks, month totals, joined runs", () => {
  const s = statsFor(["2026-12-01", "2026-12-02", "2026-11-30"]);
  const c = L.streakCalendar(s, { year: 2026, month: 11, today: day(2026, 12, 4) });
  assert.ok(c.weeks.every((w) => w.length === 7));
  const flat = c.weeks.flat();
  assert.equal(flat.filter((x) => x.inMonth).length, 31);
  assert.equal(flat[0].key, "2026-11-30"); // Monday first
  assert.equal(c.daysRead, 2); // 30 Nov is outside the month
  assert.equal(c.monthSec, 1200);
  const d1 = flat.find((x) => x.key === "2026-12-01");
  assert.ok(d1.read && d1.joinNext && d1.run === 2);
  assert.ok(flat.find((x) => x.key === "2026-12-04").today);
  assert.ok(flat.find((x) => x.key === "2026-12-05").future);
  // Sunday-first weeks.
  const sun = L.streakCalendar(s, { year: 2026, month: 11, today: day(2026, 12, 4), weekStart: 0 });
  assert.equal(sun.weeks[0][0].key, "2026-11-29");
});

test("club packet: made, cleaned, read back; bad files give readable errors", () => {
  const club = { name: "Thursday", book: { title: "Emma", author: "Jane Austen", key: "g158" }, sessions: [{ date: "2026-12-10", label: "Ch 1-10", from: 0, to: 9, q: ["Who is Emma?"] }] };
  const p = L.makeClubPacket({ club, highlights: [{ id: "x", text: "Emma Woodhouse, handsome", note: "opening", ch: 0, chTitle: "Chapter 1", start: 0, end: 24, color: "green" }], questions: ["  Why matchmaking?  ", ""], by: "Sam", note: "See you!" });
  assert.equal(p.kind, L.PACKET_KIND);
  assert.deepEqual(p.questions, ["Why matchmaking?"]);
  assert.equal(p.highlights[0].id, undefined); // ids stay on this device
  const back = L.parseClubPacket(JSON.stringify(p));
  assert.equal(back.club.book.title, "Emma");
  assert.equal(back.highlights[0].note, "opening");
  assert.equal(back.made, p.made);
  assert.throws(() => L.parseClubPacket("not json"), /isn't a FreeBooks club packet/);
  assert.throws(() => L.parseClubPacket(JSON.stringify({ kind: "other" })), /isn't a FreeBooks club packet/);
  assert.throws(() => L.parseClubPacket(JSON.stringify({ ...p, version: 9 })), /newer FreeBooks/);
  assert.throws(() => L.parseClubPacket(JSON.stringify({ ...p, club: { name: "x" } })), /no book/);
  // Junk is dropped, long text is clipped.
  const junk = L.parseClubPacket(JSON.stringify({ ...p, highlights: [null, { text: "" }, { text: "x".repeat(9000) }], club: { ...p.club, sessions: [{ date: "soon" }, ...p.club.sessions] } }));
  assert.equal(junk.highlights.length, 1);
  assert.equal(junk.highlights[0].text.length, 4000);
  assert.equal(junk.club.sessions.length, 1);
  const md = L.clubPacketMarkdown(back);
  assert.match(md, /# Thursday/);
  assert.match(md, /1\. Why matchmaking\?/);
  assert.match(md, /> Emma Woodhouse, handsome/);
});

test("reading level: easy vs hard English, LIX for other languages, too short = null", () => {
  const easy = L.readability("The cat sat on the mat. The dog ran to the cat. It was a good day. ".repeat(6));
  const hard = L.readability("Notwithstanding the considerable institutional complexities inherent in contemporary governmental administration, comprehensive organisational restructuring necessitates extraordinarily meticulous deliberation. ".repeat(6));
  assert.equal(easy.english, true);
  assert.ok(easy.ease > 80 && easy.level === "Easy", JSON.stringify(easy));
  assert.ok(hard.ease < 30 && hard.level === "Difficult" && hard.grade > easy.grade, JSON.stringify(hard));
  const fr = L.readability("Le chat est sur la table. Il dort tout le jour et la nuit aussi. ".repeat(5), { lang: "fr" });
  assert.equal(fr.english, false);
  assert.ok(Number.isFinite(fr.lix) && fr.ease === undefined);
  assert.equal(L.readability("Too short."), null);
  // No full stops at all: flagged, and the grade stays on the scale.
  const run = L.readability("word ".repeat(300) + ".");
  assert.ok(run.unreliable && run.grade <= 20);
  assert.equal(easy.unreliable, false);
  assert.equal(L.syllables("cat"), 1);
  assert.equal(L.syllables("reading"), 2);
  assert.equal(L.syllables("beautiful"), 3);
});

test("PDF colour modes", () => {
  assert.equal(L.pdfFilter("normal"), "none");
  assert.equal(L.pdfFilter("nope"), "none");
  assert.match(L.pdfFilter("night"), /invert/);
  assert.ok(L.PDF_MODES.every(([id]) => id === "normal" || L.pdfFilter(id) !== "none"));
});

test("highlight colour meanings and grouping", () => {
  const COLORS = [["yellow", "Yellow"], ["green", "Green"], ["blue", "Blue"]];
  assert.equal(L.colorLabel("yellow", { yellow: " Important " }, COLORS), "Important");
  assert.equal(L.colorLabel("green", {}, COLORS), "Green");
  const g = L.groupByColor([{ color: "blue", ch: 1, start: 5 }, { color: "yellow", ch: 2, start: 0 }, { ch: 0, start: 1 }], COLORS, { blue: "Questions" });
  assert.deepEqual(g.map((x) => [x.color, x.label, x.items.length]), [["yellow", "Yellow", 2], ["blue", "Questions", 1]]);
  assert.equal(g[0].items[0].ch, 0); // sorted by position
  const md = L.highlightsMarkdown({ title: "T" }, [{ color: "blue", ch: 0, start: 0, text: "Why?", chTitle: "One" }], { byColor: true, colors: COLORS, labels: { blue: "Questions" } });
  assert.match(md, /## Questions\n\n> Why\?\n\n\*One\*/);
  // Plain export unchanged.
  assert.match(L.highlightsMarkdown({ title: "T" }, [{ ch: 0, start: 0, text: "a", chTitle: "One" }]), /## One\n\n> a/);
});

test("tap zones: the edge layout keeps working under its old stored id", () => {
  assert.equal(L.tapLayoutId("kindle"), "edge");
  assert.equal(L.tapLayoutId(""), "sides");
  assert.equal(L.tapAction(0.5, 0.05, "edge"), L.tapAction(0.5, 0.05, "kindle"));
  assert.ok(L.TAP_LAYOUTS.some(([id]) => id === "edge"));
});

test("study guide: page notes and audiobook bookmarks", () => {
  const md = L.studyGuideMarkdown({ record: { title: "Emma" }, pageNotes: [{ ch: 2, pct: 0.25, chTitle: "Page 3", note: "map here" }, { ch: 1, note: "" }],
    audioMarks: [{ track: 1, time: 75, trackTitle: "Chapter 2", note: "great line" }, { track: 0, time: 3725, trackTitle: "Chapter 1" }] });
  assert.match(md, /## Page notes\n\n- \*\*Page 3 \(25%\)\*\* — map here/);
  assert.match(md, /## Audiobook bookmarks/);
  assert.ok(md.indexOf("Chapter 1 · 1:02:05") < md.indexOf("Chapter 2 · 1:15 **") || md.indexOf("Chapter 1 · 1:02:05") < md.indexOf("Chapter 2 · 1:15"));
  assert.match(md, /Chapter 2 · 1:15\*\* — great line/);
  assert.equal(L.audioMarksMarkdown([]), "");
});
