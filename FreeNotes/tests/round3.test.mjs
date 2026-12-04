import { test } from "node:test";
import assert from "node:assert/strict";
import { crc32, makeZip, readZip, resolvePath, upTo, uniquePath, commonRoot, dirname, basename } from "../zip.js";
import { extractCards, schedule, previews, studyQueue, deckStats, hash } from "../cards.js";
import { quadrantOf, moveToQuadrant, freeIntervals, autoSchedule, minuteAt, fmtEst } from "../plancore.js";
import { fillVars, formatDate, isoWeek, promptsIn, shiftDate } from "../tplvars.js";
import { isUrl, normalizeUrl, extractMeta, wikiApi, clipNote, titleFromUrl } from "../clipcore.js";
import { splitOptions, parseTaskQuery, matchTask, runTaskQuery, sectionOf, EMBED_RE } from "../querycore.js";
import { parseQuickAdd, describeParse } from "../nlp.js";
import { linesFrom } from "../ocr.js";
import { mergeMeta } from "../merge.js";

const te = new TextEncoder(), td = new TextDecoder();

/* ------------------------------------------------------------------- zip */
test("crc32 matches the standard check value", () => {
  assert.equal(crc32(te.encode("123456789")), 0xcbf43926);
  assert.equal(crc32(new Uint8Array()), 0);
});
test("zip round-trips stored and deflated entries with UTF-8 names", async () => {
  const big = "Lorem ipsum dolor sit amet. ".repeat(200);
  const img = new Uint8Array(300).map((_, i) => (i * 37) & 255);
  for (const deflate of [false, true]) {
    const z = await makeZip([{ name: "Notes/Über café.md", data: "# Hi\nþ" }, { name: "big.txt", data: big }, { name: "attachments/a.png", data: img }], { deflate });
    assert.equal(z[0], 0x50); assert.equal(z[1], 0x4b);
    const out = await readZip(z);
    assert.deepEqual(out.map((e) => e.name), ["Notes/Über café.md", "big.txt", "attachments/a.png"]);
    assert.equal(td.decode(out[0].data), "# Hi\nþ");
    assert.equal(td.decode(out[1].data), big);
    assert.deepEqual([...out[2].data], [...img]);
    if (deflate) assert.ok(z.length < big.length, "deflate shrinks repetitive text");
  }
});
test("readZip rejects non-zips", async () => {
  await assert.rejects(() => readZip(te.encode("not a zip at all, sorry")), /Not a zip/);
});
test("zip path helpers", () => {
  assert.equal(resolvePath("Notes/Work", "../img/a%20b.png"), "Notes/img/a b.png");
  assert.equal(resolvePath("Notes", "./x.md#h"), "Notes/x.md");
  assert.equal(resolvePath("a/b", "/root.png"), "root.png");
  assert.equal(upTo("Notes/Work/x.md"), "../../");
  assert.equal(upTo("x.md"), "");
  const taken = new Set();
  assert.equal(uniquePath("Notes/A.md", taken), "Notes/A.md");
  assert.equal(uniquePath("Notes/a.md", taken), "Notes/a 2.md");
  assert.equal(uniquePath("Notes/A.md", taken), "Notes/A 3.md");
  assert.equal(commonRoot(["vault/a.md", "vault/b/c.md"]), "vault");
  assert.equal(commonRoot(["a.md", "vault/b.md"]), "");
  assert.equal(dirname("a/b/c.md"), "a/b"); assert.equal(basename("a/b/c.md"), "c.md");
});

/* ------------------------------------------------------------- flashcards */
test("cards are extracted from :: / ::: / ? blocks / cloze", () => {
  const body = "# Geo\n- Capital of France :: Paris\nBonjour ::: Hello\nnot a card: std::vector\n\nWhat is 2+2?\n?\nFour\nfor sure\n\n```\ncode :: no\n```";
  const cs = extractCards(body, { noteId: "n1" });
  assert.deepEqual(cs.map((c) => [c.kind, c.front, c.back]), [
    ["basic", "Capital of France", "Paris"], ["basic", "Bonjour", "Hello"], ["reverse", "Hello", "Bonjour"], ["multi", "What is 2+2?", "Four\nfor sure"]]);
  assert.equal(cs[0].id, extractCards("other\n- Capital of France :: Paris", { noteId: "n1" })[0].id, "ids are stable when other lines change");
  const cl = extractCards("==Mitochondria== is the ==powerhouse== of the cell", { noteId: "n", tags: ["flashcards"] });
  assert.deepEqual(cl.map((c) => [c.front, c.back]), [["[…] is the powerhouse of the cell", "Mitochondria"], ["Mitochondria is the […] of the cell", "powerhouse"]]);
  assert.equal(extractCards("==hi== there", { noteId: "n" }).length, 0, "no cloze without the tag");
  assert.equal(typeof hash("x"), "string");
});
test("SM-2 scheduling grows intervals and resets on Again", () => {
  const d = "2026-12-03";
  let s = schedule(null, 2, d);
  assert.equal(s.ivl, 1); assert.equal(s.due, "2026-12-04"); assert.equal(s.reps, 1);
  s = schedule(s, 2, "2026-12-04");
  assert.equal(s.ivl, 6);
  s = schedule(s, 2, "2026-12-10");
  assert.equal(s.ivl, 15); // 6 × 2.5
  const easy = schedule(s, 3, "2026-12-25");
  assert.ok(easy.ivl > schedule(s, 2, "2026-12-25").ivl);
  assert.ok(easy.ef > s.ef);
  const lapse = schedule(s, 0, "2026-12-25");
  assert.equal(lapse.reps, 0); assert.equal(lapse.ivl, 0); assert.equal(lapse.due, "2026-12-25"); assert.equal(lapse.lapses, 1);
  assert.ok(lapse.ef >= 1.3 && lapse.ef < s.ef);
  assert.deepEqual(previews(null, d), ["now", "1d", "1d", "4d"]);
});
test("study queue: due first, then limited new cards", () => {
  const cards = ["a", "b", "c", "d", "e"].map((id) => ({ id }));
  const states = { a: { reps: 2, due: "2026-12-01" }, b: { reps: 1, due: "2026-12-10" }, c: { reps: 3, due: "2026-11-20" } };
  const q = studyQueue(cards, states, "2026-12-03", { newLimit: 1 });
  assert.deepEqual(q.map((c) => c.id), ["c", "a", "d"]);
  assert.deepEqual(studyQueue(cards, states, "2026-12-03", { newLimit: 2, newSeenToday: 2 }).map((c) => c.id), ["c", "a"]);
  assert.deepEqual(deckStats(cards, states, "2026-12-03"), { total: 5, fresh: 2, due: 2, learned: 3 });
});
test("cards review state merges per card, newer wins", () => {
  const m = mergeMeta("cards", { a: { ivl: 1, updated: 10 }, b: { ivl: 2, updated: 50 } }, { a: { ivl: 6, updated: 20 }, b: { ivl: 9, updated: 40 }, c: { ivl: 1, updated: 1 } });
  assert.deepEqual(Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.ivl])), { a: 6, b: 2, c: 1 });
});

/* --------------------------------------------------- Eisenhower + planning */
test("Eisenhower quadrants and moves", () => {
  const today = "2026-12-03";
  assert.equal(quadrantOf({ priority: 3, due: today }, today), "do");
  assert.equal(quadrantOf({ priority: 2, due: "2026-12-20" }, today), "plan");
  assert.equal(quadrantOf({ priority: 0, due: "2026-12-04" }, today), "delegate");
  assert.equal(quadrantOf({ priority: 1 }, today), "drop");
  assert.equal(quadrantOf({ priority: 0, tags: ["important", "urgent"] }, today), "do");
  assert.equal(quadrantOf({ priority: 0, due: "2026-12-06" }, today, 3), "delegate");
  assert.deepEqual(moveToQuadrant({ priority: 0 }, "do", today), { priority: 2, due: today });
  assert.deepEqual(moveToQuadrant({ priority: 3, due: today }, "plan", today), { due: "2026-12-10" });
  assert.deepEqual(moveToQuadrant({ priority: 3, due: today, time: "10:00" }, "drop", today), { priority: 1, due: null, time: null });
  assert.deepEqual(moveToQuadrant({ priority: 2, due: today }, "do", today), {});
  for (const q of ["do", "plan", "delegate", "drop"]) for (const t of [{ priority: 0 }, { priority: 3, due: today }, { priority: 1, due: "2026-12-30", tags: ["urgent"] }]) {
    assert.equal(quadrantOf({ ...t, ...moveToQuadrant(t, q, today) }, today), q, `move ${JSON.stringify(t)} → ${q}`);
  }
});
test("free intervals and auto-scheduling around events", () => {
  assert.deepEqual(freeIntervals([{ s: 600, e: 660 }, { s: 640, e: 720 }], 540, 780), [{ s: 540, e: 600 }, { s: 720, e: 780 }]);
  assert.deepEqual(freeIntervals([], 540, 600), [{ s: 540, e: 600 }]);
  const tasks = [{ id: "low", priority: 0, est: 30, due: "2026-12-03" }, { id: "hi", priority: 3, est: 60, due: "2026-12-03" }, { id: "huge", est: 600, due: "2026-12-03" }, { id: "old", est: 15, due: "2026-12-01" }];
  const plan = autoSchedule(tasks, [{ s: 600, e: 630 }], { dayStart: 540, dayEnd: 720, gap: 0 });
  const ids = Object.fromEntries(plan.map((p) => [p.id, p.time]));
  assert.equal(ids.old, "09:00");      // earliest due first
  assert.equal(ids.hi, "10:30");       // 9:15–10:00 is too short for 60 min (event at 10:00)
  assert.equal(ids.low, "09:15");      // then fills the gap left before the event
  assert.equal(ids.huge, undefined);   // doesn't fit
  const late = autoSchedule([{ id: "x", est: 30 }], [], { dayStart: 540, dayEnd: 1200, earliest: 787 });
  assert.equal(late[0].time, "13:15"); // snapped up after "now"
  assert.equal(minuteAt(72, 420, 1.2), 480);
  assert.equal(fmtEst(90), "1.5 h"); assert.equal(fmtEst(60), "1 h"); assert.equal(fmtEst(45), "45 min");
});

/* ------------------------------------------------------------ templates */
test("template variables", () => {
  const d = new Date(2026, 11, 3, 14, 5); // Thu 3 Dec 2026 14:05
  assert.equal(formatDate(d, "YYYY-MM-DD dddd ddd D MMM MMMM HH:mm h A [W]W"), "2026-12-03 Thursday Thu 3 Dec December 14:05 2 PM W49");
  assert.equal(isoWeek(new Date(2027, 0, 1)), 53);
  assert.equal(isoWeek(new Date(2026, 0, 1)), 1);
  assert.equal(fillVars("{{date:YYYY-MM-DD}} {{date+1d:ddd}} {{date-1w}} {{week}} {{year}} {{month}}", { date: d }), "2026-12-03 Fri 2026-11-26 49 2026 December");
  assert.equal(fillVars("{{yesterday}} | {{tomorrow}}", { date: d }), "[2026-12-02](#/journal/2026-12-02) | [2026-12-04](#/journal/2026-12-04)");
  assert.equal(fillVars("Hi {{prompt:Name?}}, {{title}} {{cursor}} {{unknown}}", { date: d, title: "T", answers: { "Name?": "Ann" } }), "Hi Ann, T {{cursor}} {{unknown}}");
  assert.deepEqual(promptsIn("{{prompt:A}} {{prompt:B}}", "{{prompt:A}}"), ["A", "B"]);
  assert.equal(formatDate(shiftDate(new Date(2026, 0, 31), 1, "m"), "YYYY-MM-DD"), "2026-02-28");
});

/* ---------------------------------------------------------------- clipper */
test("clipper helpers", () => {
  assert.ok(isUrl("https://example.com/a?b=1"));
  assert.ok(!isUrl("example"));
  assert.equal(normalizeUrl("www.example.com"), "https://www.example.com");
  assert.equal(normalizeUrl("nope"), null);
  const html = `<html><head><title>Fallback &amp; title</title><meta property="og:title" content="OG &quot;Title&quot;"><meta name="description" content='A page &#8212; about things'>
    <meta property="og:image" content="/img.png"><meta property="og:site_name" content="Example"><link rel="canonical" href="https://example.com/canon"></head></html>`;
  const m = extractMeta(html, "https://example.com/page");
  assert.equal(m.title, 'OG "Title"');
  assert.equal(m.description, "A page — about things");
  assert.equal(m.image, "https://example.com/img.png");
  assert.equal(m.site, "Example");
  assert.equal(m.canonical, "https://example.com/canon");
  assert.equal(extractMeta("<title>Only</title>", "https://x.org").title, "Only");
  assert.equal(wikiApi("https://en.wikipedia.org/wiki/Markdown#History"), "https://en.wikipedia.org/api/rest_v1/page/summary/Markdown");
  assert.equal(wikiApi("https://de.m.wikipedia.org/wiki/K%C3%A4se", "html"), "https://de.wikipedia.org/api/rest_v1/page/html/K%C3%A4se");
  assert.equal(wikiApi("https://example.com/wiki/x"), null);
  const n = clipNote("https://x.org/a", { title: "A [b]", site: "X", description: "Desc" }, "", { blocked: true });
  assert.equal(n.title, "A [b]");
  assert.match(n.body, /^@\[A \\\[b\\\]\]\(https:\/\/x\.org\/a\)/);
  assert.match(n.body, /> Desc/); assert.match(n.body, /only the link was saved/); assert.match(n.body, /#clipped$/);
  assert.equal(titleFromUrl("https://www.example.com/blog/my-first_post.html"), "example.com — my first post");
});

/* --------------------------------------------------------- query blocks */
test("task queries", () => {
  const today = "2026-12-03";
  const tasks = [
    { id: 1, title: "Pay rent", due: "2026-12-01", priority: 3, tags: ["home"], list: "Inbox" },
    { id: 2, title: "Write report", due: today, priority: 2, tags: ["work/q4"], list: "Work" },
    { id: 3, title: "Call Bob", due: "2026-12-08", priority: 0, tags: [], list: "Work" },
    { id: 4, title: "Someday", due: null, priority: 1, tags: [] },
    { id: 5, title: "Done one", due: today, done: true, tags: [] },
  ];
  const ids = (q) => runTaskQuery(tasks, q, today).list.map((t) => t.id);
  assert.deepEqual(ids("due:today"), [2]);
  assert.deepEqual(ids("due:overdue"), [1]);
  assert.deepEqual(ids("due:week sort:due"), [1, 2, 3]);
  assert.deepEqual(ids("due:2d"), [1, 2]);
  assert.deepEqual(ids("due:7d"), [1, 2, 3]);
  assert.deepEqual(ids("due:none"), [4]);
  assert.deepEqual(ids("#work"), [2]);
  assert.deepEqual(ids("@work sort:title"), [3, 2]);
  assert.deepEqual(ids("!high"), [1]);
  assert.deepEqual(ids("priority:medium sort:priority"), [1, 2]);
  assert.deepEqual(ids("done:yes"), [5]);
  assert.deepEqual(ids("report"), [2]);
  assert.deepEqual(ids("sort:due limit:2"), [1, 2]);
  assert.equal(runTaskQuery(tasks, "limit:1", today).total, 4);
  assert.deepEqual(splitOptions("tag:x sort:-title limit:5 view:table").opts, { sort: "title", limit: 5, view: "table", desc: false });
  assert.equal(splitOptions("tag:x sort:updated").rest, "tag:x");
  assert.equal(parseTaskQuery("is:recurring").recurring, true);
  assert.ok(!matchTask({ title: "x", trashed: 1 }, parseTaskQuery(""), today));
});
test("embeds and sections", () => {
  const body = "# A\nintro\n## B\nb text\n### B1\ndeep\n## C\nc text";
  assert.equal(sectionOf(body, "B"), "## B\nb text\n### B1\ndeep");
  assert.equal(sectionOf(body, "c"), "## C\nc text");
  assert.equal(sectionOf(body, "Nope"), null);
  assert.deepEqual([...EMBED_RE.exec("![[My Note#Part|alias]]")].slice(1), ["My Note", "Part"]);
  assert.equal(EMBED_RE.exec("text ![[x]]"), null);
});

/* -------------------------------------------------------- NLP estimate */
test("quick add understands time estimates", () => {
  const NOW = new Date(2026, 11, 3, 10, 0);
  assert.equal(parseQuickAdd("report ~45m friday", NOW).est, 45);
  assert.equal(parseQuickAdd("write ~1.5h", NOW).est, 90);
  assert.equal(parseQuickAdd("deep work ~2", NOW).est, 120);
  assert.equal(parseQuickAdd("deep work ~2", NOW).title, "deep work");
  assert.equal(parseQuickAdd("call mom tomorrow 5pm every Monday", NOW).est, undefined);
  assert.deepEqual(describeParse(parseQuickAdd("x ~90m", NOW), { day: (d) => d, time: (t) => t, recur: () => "" }), ["~1.5 h"]);
  const p = parseQuickAdd("call mom tomorrow 5pm every Monday", NOW);
  assert.deepEqual([p.title, p.due, p.time, p.recur], ["call mom", "2026-12-04", "17:00", { freq: "weekly", interval: 1, byday: [1] }]);
});

/* ------------------------------------------------------------------- OCR */
test("OCR lines are grouped in reading order", () => {
  assert.equal(linesFrom([{ text: "world", x: 60, y: 11, h: 10 }, { text: "Hello", x: 0, y: 10, h: 10 }, { text: "Next", x: 0, y: 40, h: 10 }]), "Hello world\nNext");
});
