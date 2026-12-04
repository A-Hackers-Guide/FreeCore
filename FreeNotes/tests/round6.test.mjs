// Round 6: round 5 leftovers (version history in exports, per-occurrence TZID
// offsets, deleting a list, lazy renderers) and the new features (footnotes,
// [TOC], link autocomplete + backlink context, table editor, spreadsheet paste,
// journal rollover, folder import, natural-language reminders).
process.env.TZ = "Europe/London";
import { test } from "node:test";
import assert from "node:assert/strict";
import { render, tocEntries, renderersReady, upgradeLazy } from "../md.js";
import { wikiQuery, matchScore, rankTitles, headingTargets, backlinkContexts } from "../linkcore.js";
import { parseTable, formatTable, findTableAt, tsvToTable, insertRow, deleteRow, insertCol, deleteCol, moveRow, moveCol, sortByCol, splitCells, emptyTable } from "../tablecore.js";
import { unfinishedItems, addCarried, previousDaily } from "../rollover.js";
import { folderFor, resolvePath, localImageRefs, rewriteImages, skipPath, isNoteFile } from "../foldercore.js";
import { parseQuickAdd, nthDow } from "../nlp.js";
import { parseICS, tzOccurrence } from "../ics.js";
import { deleteListRefs } from "../projcore.js";
import { mergeVersionLists } from "../storecore.js";
import { occurrences } from "../recur.js";

/* -------------------------------------------------------- lazy renderers */
test("in Node the maths / diagram / highlight renderers are loaded up front (render stays synchronous)", () => {
  assert.equal(renderersReady(), true);
  const html = render("$x^2$\n\n```js\nconst a = 1;\n```\n\n```flow\ngraph TD\nA-->B\n```").html;
  assert.doesNotMatch(html, /data-lazy/);
  assert.match(html, /class="math"/);
  assert.match(html, /<svg/);
  assert.equal(upgradeLazy(null), 0);
});

/* ------------------------------------------------------------ footnotes */
test("footnotes: numbered in order of first use, definitions at the end, unknown refs left as text", () => {
  const html = render("Alpha[^b] beta[^a] again[^b] and [^none].\n\n[^a]: First def\n[^b]: Second\n    continued").html;
  const refs = [...html.matchAll(/aria-label="Footnote (\d)">(\d)</g)].map((m) => m[2]);
  assert.deepEqual(refs, ["1", "2", "1"]);
  assert.match(html, /\[\^none\]/);
  assert.match(html, /<section class="footnotes"[^>]*>.*<li id="fn-b">Second continued/s);
  assert.match(html, /<li id="fn-a">First def/);
  assert.doesNotMatch(html, /<p[^>]*>\[\^a\]:/, "definitions are not shown as text");
});
test("footnote definitions inside code fences stay code; idPrefix keeps ids unique", () => {
  const html = render("```\n[^a]: not a def\n```\nText[^a]\n\n[^a]: real", { idPrefix: "n1-" }).html;
  assert.match(html, /<code>\[\^a\]: not a def<\/code>/);
  assert.match(html, /id="n1-fn-a"/);
  assert.match(html, /data-fn="n1-fn-a"/);
});

/* ------------------------------------------------------------------ TOC */
test("[TOC] lists headings (not ones in code) with links to the heading ids", () => {
  const src = "# Title\n\n[TOC]\n\n## Part **one**\n```\n# not a heading\n```\n### Sub\n";
  const html = render(src).html;
  assert.match(html, /<nav class="toc"/);
  const links = [...html.matchAll(/data-toc="([^"]+)">([^<]+)</g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(links, [["h-title", "Title"], ["h-part-one", "Part one"], ["h-sub", "Sub"]]);
  for (const [id] of links) assert.match(html, new RegExp(`<h\\d id="${id}"`), "each TOC link has a heading");
  assert.equal(tocEntries(src).length, 3);
  assert.match(render("[[_TOC_]]\n\n# A").html, /class="toc"/);
  assert.doesNotMatch(render("Use [TOC] inline").html, /class="toc"/);
});

/* ------------------------------------------------------ link autocomplete */
test("wikiQuery: note names, headings after #, nothing after ]] or |", () => {
  assert.deepEqual(wikiQuery("see [[Meet"), { kind: "note", q: "Meet" });
  assert.deepEqual(wikiQuery("see [[Project plan#Ris"), { kind: "heading", note: "Project plan", q: "Ris" });
  assert.deepEqual(wikiQuery("[[#Intro"), { kind: "heading", note: "", q: "Intro" });
  assert.equal(wikiQuery("[[Done]] and"), null);
  assert.equal(wikiQuery("[[Note|alias"), null);
  assert.equal(wikiQuery("no link"), null);
});
test("rankTitles: exact > prefix > word start > substring > letters in order; recency breaks ties", () => {
  const titles = ["Team meeting notes", "Meeting", "Meetup ideas", "Some meeting", "Mortgage tracking", "Recipes"];
  const r = rankTitles("meet", titles);
  assert.equal(r[0], "Meeting");
  assert.ok(r.indexOf("Meeting") < r.indexOf("Team meeting notes"));
  assert.ok(!r.includes("Recipes"));
  assert.ok(matchScore("mtg", "Meeting") > 0, "letters in order");
  assert.equal(matchScore("xyz", "Meeting"), 0);
  assert.ok(matchScore("meet notes", "Notes from the meeting") > 0, "all words anywhere");
  const recent = (t) => (t === "Some meeting" ? 500 : 0);
  assert.equal(rankTitles("meeting", ["Team meeting notes", "Some meeting"], { recent })[0], "Some meeting");
});
test("headingTargets skips code and duplicates", () => {
  assert.deepEqual(headingTargets("# One\n## Two *x*\n```\n# Code\n```\n## Two *x*"), ["One", "Two x"]);
});
test("backlinkContexts: the linking lines as plain text, centred on the link", () => {
  const body = "Intro\n- [ ] Ask about [[Budget 2027]] tomorrow\n```\n[[Budget 2027]] in code\n```\nAlso see [[budget 2027|the budget]] and [[Budget 2027#Q1]].";
  const c = backlinkContexts(body, "Budget 2027");
  assert.equal(c.length, 2);
  assert.equal(c[0].ln, 1);
  assert.match(c[0].text, /^Ask about Budget 2027 tomorrow$/);
  assert.match(c[1].text, /the budget/);
  const long = "word ".repeat(80) + "[[Target]] " + "tail ".repeat(80);
  const s = backlinkContexts(long, "Target", { width: 60 })[0].text;
  assert.ok(s.length <= 62 && s.includes("Target") && s.startsWith("…") && s.endsWith("…"));
});

/* ---------------------------------------------------------- table editor */
test("parse → format round trip keeps cells, alignment and escaped pipes", () => {
  const t = parseTable("| Name | Qty | Note |\n|:--|--:|:-:|\n| a \\| b | 2 | x |\n| c | 10 |");
  assert.deepEqual(t.header, ["Name", "Qty", "Note"]);
  assert.deepEqual(t.align, ["left", "right", "center"]);
  assert.deepEqual(t.rows, [["a | b", "2", "x"], ["c", "10", ""]]);
  const md = formatTable(t);
  assert.equal(md.split("\n")[1], "| :----- | --: | :--: |");
  assert.deepEqual(parseTable(md), t);
  assert.deepEqual(splitCells("| `a|b` | c |"), ["`a|b`", "c"]);
});
test("findTableAt finds the table, row and column under the caret", () => {
  const text = "Intro\n\n| A | B |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |\n\nAfter";
  const pos = text.indexOf("4");
  const f = findTableAt(text, pos);
  assert.ok(f);
  assert.equal(text.slice(f.start, f.end), "| A | B |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |");
  assert.equal(f.row, 1);
  assert.equal(f.col, 1);
  assert.equal(findTableAt(text, text.indexOf("A")).row, -1);
  assert.equal(findTableAt(text, 2), null);
  assert.equal(findTableAt("a | b\nno separator", 2), null);
});
test("grid edits: rows, columns, moves and sorting", () => {
  let t = parseTable("| n | v |\n|---|---|\n| b | 10 |\n| a | 9 |\n| c | 100 |");
  assert.deepEqual(sortByCol(t, 1).rows.map((r) => r[1]), ["9", "10", "100"], "numbers sort numerically");
  assert.deepEqual(sortByCol(t, 0, true).rows.map((r) => r[0]), ["c", "b", "a"]);
  t = insertRow(t, 0);
  assert.deepEqual(t.rows[0], ["", ""]);
  t = deleteRow(t, 0);
  t = insertCol(t, 1);
  assert.equal(t.header.length, 3);
  assert.deepEqual(t.rows[0], ["b", "", "10"]);
  t = moveCol(t, 2, 1);
  assert.deepEqual(t.header, ["n", "v", "Column 3"]);
  t = deleteCol(t, 2);
  assert.deepEqual(t.header, ["n", "v"]);
  t = moveRow(t, 0, 1);
  assert.deepEqual(t.rows.map((r) => r[0]), ["a", "b", "c"]);
  assert.equal(deleteCol(parseTable("| x |\n|---|"), 0).header.length, 1, "keeps at least one column");
  assert.equal(emptyTable(3, 2).rows.length, 2);
});
test("tsvToTable: spreadsheet cells become a table; tab-indented text does not", () => {
  const md = tsvToTable("Name\tCity\nAda\tLondon\nLin\tTaipei\n");
  assert.equal(md, "| Name | City   |\n| ---- | ------ |\n| Ada  | London |\n| Lin  | Taipei |");
  assert.equal(tsvToTable("\tindented\n\tcode"), null);
  assert.equal(tsvToTable("one line\tonly"), null);
  assert.equal(tsvToTable("a\tb\nc"), null, "ragged rows");
});

/* -------------------------------------------------------- journal rollover */
test("unfinishedItems: open items with their sub-items; empty placeholders and code skipped", () => {
  const body = "## Today\n- [x] done\n- [ ] call Sam\n  - [ ] find number\n  - note\n- [ ] \n```\n- [ ] in code\n```\n* [ ] buy milk";
  assert.deepEqual(unfinishedItems(body), ["- [ ] call Sam\n  - [ ] find number\n  - note", "- [ ] buy milk"]);
});
test("addCarried: under a to-do heading (replacing empty placeholders), else a section on top; no duplicates", () => {
  const items = ["- [ ] call Sam", "- [ ] buy milk"];
  const r = addCarried("Mood: ok\n\n## To do\n- [ ] \n\n## Notes", items);
  assert.equal(r.added, 2);
  assert.equal(r.body, "Mood: ok\n\n## To do\n- [ ] call Sam\n- [ ] buy milk\n\n## Notes");
  const r2 = addCarried("Free text", items, { from: "Journal 3 Dec" });
  assert.match(r2.body, /^## Carried over \(from \[\[Journal 3 Dec\]\]\)\n- \[ \] call Sam\n- \[ \] buy milk\n\nFree text$/);
  assert.equal(addCarried("## Tasks\n- [x] Call Sam", ["- [ ] call sam"]).added, 0, "already there (even done)");
  // the journal template's "## Today I'm grateful for" is not a task heading (found in the browser smoke test)
  assert.match(addCarried("## Today I'm grateful for\n1. \n\n## Tomorrow I want to\n- [ ]\n", items).body, /^## Carried over\n- \[ \] call Sam/);
  assert.match(addCarried("### Today's tasks\n", items).body, /^### Today's tasks\n- \[ \] call Sam/);
});
test("previousDaily picks the latest earlier, non-trashed journal entry", () => {
  const notes = [{ daily: "2026-12-01" }, { daily: "2026-12-03", trashed: 1 }, { daily: "2026-12-02" }, { daily: "2026-12-04" }, { title: "x" }];
  assert.equal(previousDaily(notes, "2026-12-04").daily, "2026-12-02");
  assert.equal(previousDaily(notes, "2026-12-01"), null);
});

/* ---------------------------------------------------------- folder import */
test("folder import helpers: folders, hidden paths, relative image links", () => {
  assert.equal(folderFor("Vault/Work/Clients/acme.md"), "Work/Clients");
  assert.equal(folderFor("Vault/top.md"), "");
  assert.ok(skipPath("Vault/.git/x.md") && skipPath("Vault/.trash/a.md") && !skipPath("Vault/a/b.md"));
  assert.ok(isNoteFile("a.MD") && isNoteFile("b.txt") && !isNoteFile("c.png"));
  assert.equal(resolvePath("Vault/Work/a.md", "../img/My%20pic.png"), "Vault/img/My pic.png");
  assert.equal(resolvePath("Vault/Work/a.md", "./b.png"), "Vault/Work/b.png");
  assert.equal(resolvePath("Vault/Work/a.md", "/assets/c.png"), "Vault/assets/c.png");
  assert.equal(resolvePath("Vault/a.md", "https://x.org/a.png"), null);
  const body = "![one](../img/a.png) ![web](https://x.org/b.png) ![[c.png|300]] ![[Other note]] ![att](att:abc)";
  assert.deepEqual(localImageRefs(body).map((r) => r.ref), ["../img/a.png", "c.png"]);
  const ids = { "Vault/img/a.png": "id1", "c.png": "id2" };
  const out = rewriteImages(body, "Vault/Work/n.md", (p, name) => ids[p] || ids[name] || null);
  assert.equal(out, "![one](att:id1) ![web](https://x.org/b.png) ![c](att:id2) ![[Other note]] ![att](att:abc)");
});

/* -------------------------------------------------- natural-language input */
test("natural-language reminders and times (round 6)", () => {
  const now = new Date(2026, 11, 4, 10, 0); // Friday 4 Dec 2026, 10:00
  const p = (s) => parseQuickAdd(s, now);
  let x = p("remind me to call mom at 5pm");
  assert.deepEqual([x.title, x.due, x.time, x.remind], ["call mom", "2026-12-04", "17:00", 0]);
  x = p("remind me tomorrow to buy milk");
  assert.deepEqual([x.title, x.due, x.remind], ["buy milk", "2026-12-05", 0]);
  x = p("dentist friday 3pm remind me 30 minutes before");
  assert.deepEqual([x.title, x.time, x.remind], ["dentist", "15:00", 30]);
  assert.equal(p("flight dec 20 9am remind me the day before").remind, 1440);
  assert.equal(p("talk remind me an hour before at 4pm").remind, 60);
  assert.equal(p("remind bob about the report").title, "remind bob about the report");
  assert.equal(p("tea half past 4").time, "16:30");
  assert.equal(p("call quarter to 6 pm").time, "17:45");
  assert.equal(p("bus quarter past 8 am").time, "08:15");
  assert.equal(p("standup in half an hour").time, "10:30");
  x = p("run at 7 in the morning");
  assert.deepEqual([x.due, x.time, x.title], ["2026-12-05", "07:00", "run"]);
  assert.equal(p("party sat at 8 in the evening").time, "20:00");
  assert.equal(p("report end of the month").due, "2026-12-31");
  assert.equal(p("wrap up eow").due, "2026-12-04");
  assert.equal(p("plan eom").due, "2026-12-31");
});
test("every first / last / 2nd weekday of the month", () => {
  const now = new Date(2026, 11, 4, 10, 0);
  let x = parseQuickAdd("pay rent every first monday", now);
  assert.deepEqual(x.recur, { freq: "monthly", interval: 1, nth: 1, byday: [1] });
  assert.equal(x.due, "2026-12-07");
  x = parseQuickAdd("retro every last friday 4pm", now);
  assert.deepEqual([x.recur.nth, x.recur.byday[0], x.due, x.title], [-1, 5, "2026-12-25", "retro"]);
  x = parseQuickAdd("book club every 2nd tuesday of the month", now);
  assert.deepEqual([x.recur.nth, x.due, x.title], [2, "2026-12-08", "book club"]);
  assert.equal(nthDow(2026, 1, 0, -1), "2026-02-22");
  assert.equal(nthDow(2026, 1, 1, 5), null, "no 5th Monday in Feb 2026");
  // the recurrence engine agrees with the first due date
  assert.equal(occurrences(x.recur, x.due, "2027-01-01", "2027-01-31")[0], "2027-01-12");
});

/* ------------------------------------------------ TZID per-occurrence offset */
test("repeating TZID events use each occurrence's offset (New York meeting seen from London)", () => {
  const ics = ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:x", "SUMMARY:NY standup", "DTSTART;TZID=America/New_York:20261001T090000",
    "DTEND;TZID=America/New_York:20261001T093000", "RRULE:FREQ=WEEKLY;BYDAY=TH", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const ev = parseICS(ics).events[0];
  assert.deepEqual([ev.startTime, ev.tz, ev.tzTime, ev.tzDur], ["14:00", "America/New_York", "09:00", 30]);
  // 29 Oct: London is back on GMT, New York still on EDT → 13:00 that week only
  assert.deepEqual(tzOccurrence(ev, "2026-10-29"), { date: "2026-10-29", startTime: "13:00", end: "2026-10-29", endTime: "13:30" });
  assert.equal(tzOccurrence(ev, "2026-11-05").startTime, "14:00");
  assert.equal(tzOccurrence(ev, "2027-03-18").startTime, "13:00", "US switches before the UK in March too");
  assert.equal(tzOccurrence({ ...ev, tz: null }, "2026-10-29"), null);
  // floating and UTC events are unchanged
  const plain = parseICS("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:x\r\nDTSTART:20261001T090000\r\nRRULE:FREQ=DAILY\r\nEND:VEVENT\r\nEND:VCALENDAR").events[0];
  assert.equal(plain.tz, undefined);
});
test("a TZID crossing midnight keeps the weekday shift for every occurrence", () => {
  // 20:00 in Los Angeles on Thursdays = 04:00 Friday in London (03:00 for the week the UK has switched and the US hasn't)
  const ics = ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:y", "SUMMARY:late", "DTSTART;TZID=America/Los_Angeles:20261001T200000", "DTEND;TZID=America/Los_Angeles:20261001T210000",
    "RRULE:FREQ=WEEKLY;BYDAY=TH", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const ev = parseICS(ics).events[0];
  assert.equal(ev.start, "2026-10-02");
  assert.deepEqual(ev.recur.byday, [5]);
  assert.equal(ev.tzShift, 1);
  assert.equal(tzOccurrence(ev, "2026-10-30").startTime, "03:00");
  assert.equal(tzOccurrence(ev, "2026-11-06").startTime, "04:00");
});

/* ------------------------------------------------------------ delete list */
test("deleting a list moves tasks, KRs and projects sensibly", () => {
  const data = () => ({ lists: ["Inbox", "Home", "Work"], tasks: [{ list: "Home" }, { list: "Work" }, { list: "Home", trashed: 1 }],
    projects: [{ name: "Reno", list: "Home" }, { name: "Job", list: "Work" }], goals: [{ krs: [{ list: "Home" }] }] });
  let d = data();
  let r = deleteListRefs(d, "Home", "Work");
  assert.deepEqual(d.lists, ["Inbox", "Work"]);
  assert.deepEqual(d.tasks.map((t) => t.list), ["Work", "Work", "Work"]);
  assert.equal(d.projects[0].list, "Work");
  assert.equal(d.goals[0].krs[0].list, "Work");
  assert.equal(r.unlinked.length, 0);
  d = data();
  r = deleteListRefs(d, "Home", "Inbox");
  assert.deepEqual(d.tasks.map((t) => t.list), ["Inbox", "Work", "Inbox"]);
  assert.equal(d.projects[0].list, "", "a project can't own the whole Inbox");
  assert.equal(r.unlinked[0].name, "Reno");
  assert.equal(d.goals[0].krs[0].list, "");
  assert.equal(deleteListRefs(data(), "Inbox", "Work").tasks.length, 0, "the Inbox can't be deleted");
});

/* -------------------------------------------------- version history export */
test("mergeVersionLists: union by time + text, sorted, capped, keep marks survive", () => {
  const a = [{ t: 1, title: "A", body: "one" }, { t: 3, title: "A", body: "three", keep: true }];
  const b = [{ t: 1, title: "A", body: "one", keep: true }, { t: 2, title: "A", body: "two" }, { t: 4, title: "A", body: "four" }, { bad: true }];
  const m = mergeVersionLists(a, b);
  assert.deepEqual(m.map((v) => v.t), [1, 2, 3, 4]);
  assert.equal(m[0].keep, true);
  assert.equal(m[1].keep, undefined);
  assert.equal(mergeVersionLists(a, b, 2).length, 2);
  assert.deepEqual(mergeVersionLists(null, undefined), []);
});
