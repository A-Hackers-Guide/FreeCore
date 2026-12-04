// Round 5: regression tests for the bugs fixed this round + performance guards.
import { test } from "node:test";
import assert from "node:assert/strict";
import { render } from "../md.js";
import { tokens, parseTaskQuery, matchTask, runTaskQuery, splitOptions, normName } from "../querycore.js";
import { renameListRefs } from "../projcore.js";
import { addDays, daysBetween } from "../dates.js";
import { parseICS, zonedInstant, ianaZone } from "../ics.js";
import { parseFrontMatter, yamlList, yamlScalar } from "../frontmatter.js";
import { nextVersions, writeErrorMessage, assignInPlace } from "../storecore.js";
import { searchScore, searchNotes, plainOf, tasksOf, titleOf } from "../notecache.js";
import { buildGraph } from "../graphcore.js";
import { pasteWantsMarkdown } from "../clipcore.js";
import { sampleNotebookData, SAMPLE_FOLDER } from "../samples.js";
import { extractWikiLinks } from "../md.js";

const BS = String.fromCharCode(92);

/* ------------------------------------------------------------ markdown */
test("inline $…$ matrices keep their \\\\ row breaks (round 4 known issue)", () => {
  const html = render(`Inline $${BS}begin{pmatrix} a & b ${BS}${BS} c & d ${BS}end{pmatrix}$ end`).html;
  assert.match(html, /class="mmat m-matrix"/);
  assert.match(html, /--rows:2/, "two rows, not one");
  assert.match(html, /repeat\(2,auto\)/, "two columns");
});
test("code spans keep backslashes; \\$ is a literal dollar; $5 and $10 stay text", () => {
  const html = render(`\`a${BS}*b\` and ${BS}$5 and $5 or $10 and $x$`).html;
  assert.match(html, /<code>a\\\*b<\/code>/);
  assert.match(html, / and \$5 and \$5 or \$10 and <span class="math"/);
  assert.doesNotMatch(render("`$x$`").html, /class="math"/);
});

/* -------------------------------------------------------- task queries */
test("list: queries with spaces (quoted) and underscores (round 4 known issue)", () => {
  assert.deepEqual(tokens(`list:"Home office" due:week "exact words" #x`), [`list:"Home office"`, "due:week", `"exact words"`, "#x"]);
  const q = parseTaskQuery(`list:"Home office" sort:due`);
  assert.deepEqual(q.lists, ["home office"]);
  assert.equal(q.sort, "due");
  assert.deepEqual(parseTaskQuery(`@"Home office"`).lists, ["home office"]);
  assert.deepEqual(parseTaskQuery(`list:home_office`).lists, ["home office"]);
  const t = { id: "1", title: "Call", list: "Home Office", done: false };
  assert.ok(matchTask(t, parseTaskQuery(`list:"home office"`), "2026-12-04"));
  assert.ok(matchTask(t, parseTaskQuery(`list:Home-Office`), "2026-12-04"));
  assert.ok(!matchTask({ ...t, list: "Home" }, parseTaskQuery(`list:"home office"`), "2026-12-04"));
  assert.equal(runTaskQuery([t, { ...t, id: "2", title: "x", list: "Work" }], `@"Home Office"`, "2026-12-04").total, 1);
  assert.equal(normName("  A_b-c  "), "a b c");
  // options still split out of a notes query, quotes kept for the search language
  assert.deepEqual(splitOptions(`"a b" sort:title limit:3`), { opts: { sort: "title", limit: 3, view: "list", desc: true }, rest: `"a b"` });
});

/* -------------------------------------------------------- list rename */
test("renaming a task list follows projects, key results and trashed tasks", () => {
  const data = {
    lists: ["Inbox", "Reno", "Kitchen"],
    tasks: [{ id: "a", list: "Reno" }, { id: "b", list: "Reno", trashed: 1 }, { id: "c", list: "Work" }],
    projects: [{ id: "p", list: "Reno" }, { id: "q", list: "Work" }],
    goals: [{ id: "g", krs: [{ kind: "tasks", list: "Reno" }, { kind: "manual" }] }],
  };
  const ch = renameListRefs(data, "Reno", "Kitchen"); // merge into an existing list
  assert.deepEqual(data.lists, ["Inbox", "Kitchen"]);
  assert.deepEqual(ch.tasks.map((t) => t.id), ["a", "b"]);
  assert.equal(data.projects[0].list, "Kitchen");
  assert.equal(data.projects[1].list, "Work");
  assert.equal(data.goals[0].krs[0].list, "Kitchen");
  assert.equal(ch.krs, 1);
  assert.equal(renameListRefs(data, "X", "X").tasks.length, 0);
});

/* ---------------------------------------------------------- dates / DST */
test("addDays is plain calendar arithmetic (no local-midnight Date, DST-proof)", () => {
  let d = "2016-01-01";
  for (let i = 0; i < 4000; i++) { const n = addDays(d, 1); assert.equal(daysBetween(d, n), 1, d); d = n; }
  assert.equal(d, "2026-12-14");
  assert.equal(addDays("2024-02-28", 1), "2024-02-29");
  assert.equal(addDays("2023-02-28", 1), "2023-03-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2018-11-04", 0), "2018-11-04"); // Brazil's DST started at midnight that day
});

/* ------------------------------------------------------------- ICS zones */
test("ICS TZID times are converted to this device's zone, rules follow a day shift", () => {
  assert.equal(ianaZone("Europe/Paris"), "Europe/Paris");
  assert.equal(ianaZone("W. Europe Standard Time"), "Europe/Berlin");
  assert.equal(ianaZone("/mozilla.org/20050126_1/Europe/Berlin"), "Europe/Berlin");
  assert.equal(ianaZone("Mars/Olympus"), null);
  // 09:00 in Paris in winter = 08:00 UTC; in summer = 07:00 UTC (DST honoured)
  assert.equal(new Date(zonedInstant(2026, 1, 15, 9, 0, "Europe/Paris")).toISOString(), "2026-01-15T08:00:00.000Z");
  assert.equal(new Date(zonedInstant(2026, 7, 15, 9, 0, "Europe/Paris")).toISOString(), "2026-07-15T07:00:00.000Z");
  // the hour that doesn't exist (spring forward) and New York's change day
  assert.equal(new Date(zonedInstant(2026, 3, 8, 12, 0, "America/New_York")).toISOString(), "2026-03-08T16:00:00.000Z");
  const local = (iso) => { const d = new Date(iso); return { date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, time: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` }; };
  const ics = ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:x", "DTSTART;TZID=Asia/Tokyo:20261207T090000", "DTEND;TZID=Asia/Tokyo:20261207T100000", "RRULE:FREQ=WEEKLY;BYDAY=MO", "SUMMARY:Tokyo standup", "END:VEVENT",
    "BEGIN:VEVENT", "UID:y", "DTSTART;TZID=Unknown/Zone:20261207T090000", "SUMMARY:Floating", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const [ev, fl] = parseICS(ics).events;
  const want = local("2026-12-07T00:00:00Z");
  assert.equal(ev.start, want.date);
  assert.equal(ev.startTime, want.time);
  assert.equal(ev.endTime, local("2026-12-07T01:00:00Z").time);
  const shift = daysBetween("2026-12-07", ev.start);
  assert.deepEqual(ev.recur.byday, [((1 + shift) % 7 + 7) % 7], "Monday in Tokyo moves with the date");
  assert.equal(fl.startTime, "09:00"); // unknown zone: floating as before
});

/* ---------------------------------------------------- front matter */
test("front matter: quoted titles, lists with commas, block lists, locked box, archived", () => {
  assert.equal(yamlScalar(JSON.stringify(`He said "hi": #1`)), `He said "hi": #1`);
  assert.deepEqual(yamlList(`a, "b, c", 'd''s'`), ["a", "b, c", "d's"]);
  const box = { v: 1, alg: "AES-GCM-256", iter: 310000, salt: "c2FsdA==", iv: "aXY=", ct: "Y3Q=" };
  const text = ["---", `title: ${JSON.stringify('Plan: "Q1", v2')}`, "tags: [work, \"two words\"]", "aliases:", "  - one", "  - two", "archived: true", `locked: ${JSON.stringify(box)}`, "---", "", "# Plan", "Body"].join("\n");
  const { meta, body } = parseFrontMatter(text);
  assert.equal(meta.title, 'Plan: "Q1", v2');
  assert.deepEqual(meta.tags, ["work", "two words"]);
  assert.deepEqual(meta.aliases, ["one", "two"]);
  assert.equal(meta.archived, "true");
  assert.deepEqual(meta.locked, box);
  assert.equal(body, "\n# Plan\nBody");
  assert.deepEqual(parseFrontMatter("no front matter").meta, {});
});

/* ------------------------------------------------- version history */
test("version history: a forced snapshot is never overwritten by coalescing", () => {
  const t0 = 1_000_000;
  let v = nextVersions([], { title: "T", body: "one" }, false, t0);
  v = nextVersions(v, { title: "T", body: "one two" }, false, t0 + 60e3);
  assert.equal(v.length, 1, "coalesced within 5 minutes");
  v = nextVersions(v, { title: "T", body: "before restore" }, true, t0 + 70e3);
  assert.equal(v.length, 2);
  // 30 s later the restored text is snapshotted (not forced): must not replace the kept one
  v = nextVersions(v, { title: "T", body: "restored text" }, false, t0 + 100e3);
  assert.equal(v.length, 3);
  assert.equal(v[1].body, "before restore");
  assert.ok(v[1].keep);
  // identical text: no new entry; forcing marks it kept
  assert.equal(nextVersions(v, { title: "T", body: "restored text" }, false, t0 + 200e3).length, 3);
  assert.ok(nextVersions(v, { title: "T", body: "restored text" }, true, t0 + 200e3)[2].keep);
  // capped at 60
  let w = [];
  for (let i = 0; i < 80; i++) w = nextVersions(w, { title: "", body: "v" + i }, true, i);
  assert.equal(w.length, 60);
  assert.equal(w[0].body, "v20");
});
test("write errors become actionable messages; in-place updates keep identity", () => {
  assert.match(writeErrorMessage({ name: "QuotaExceededError" }), /full.*Trash/);
  assert.match(writeErrorMessage({ name: "InvalidStateError", message: "The database connection is closing." }), /Reload/);
  assert.match(writeErrorMessage(new Error("boom")), /boom/);
  const note = { id: "n", body: "old", extra: 1 };
  const same = assignInPlace(note, { id: "n", body: "new" });
  assert.equal(same, note);
  assert.deepEqual(note, { id: "n", body: "new" });
});

/* ------------------------------------------------- search + caches */
const mkNotes = (n) => Array.from({ length: n }, (_, i) => ({
  id: "n" + i, title: i % 10 ? "" : "Title " + i, updated: i, tags: i % 7 ? [] : ["work"],
  body: `# Heading ${i}\nSome **markdown** text about topic${i % 50} and [[Title ${(i * 7) % n - ((i * 7) % n) % 10}]]\n- [ ] task ${i}\n- [x] done\n` + "lorem ipsum dolor sit amet ".repeat(20),
  links: [`Title ${(i * 7) % n - ((i * 7) % n) % 10}`],
}));
test("cached note text: search, plain text and task counts", () => {
  const notes = mkNotes(50);
  assert.equal(titleOf(notes[1]), "Heading 1");
  assert.equal(tasksOf(notes[1]).total, 2);
  assert.equal(tasksOf(notes[1]).done, 1);
  assert.doesNotMatch(plainOf(notes[1]), /\*\*/);
  assert.ok(searchScore(notes[0], "title 0") > searchScore(notes[3], "topic3"));
  assert.equal(searchScore(notes[1], "nothing-like-this"), 0);
  assert.ok(searchScore(notes[7], "#work") > 0);
  // edits refresh the cache
  notes[1].body = "changed entirely";
  assert.equal(tasksOf(notes[1]).total, 0);
  assert.equal(searchScore(notes[1], "changed"), 15, "the guessed title follows the new text (title + prefix bonus)");
  // locked notes: no text, no tasks
  const locked = { id: "l", title: "", locked: { ct: "x" }, body: "", tags: [] };
  assert.equal(titleOf(locked), "Locked note");
  assert.equal(tasksOf(locked).total, 0);
  assert.equal(searchNotes(notes, "topic49").length, 1);
});
test("perf: searching 5,000 notes stays fast once the cache is warm", () => {
  const notes = mkNotes(5000);
  searchNotes(notes, "warmup");
  const t = performance.now();
  for (const q of ["topic4", "lorem ipsum", "#work", "heading 12", "zzz"]) searchNotes(notes, q);
  const ms = (performance.now() - t) / 5;
  assert.ok(ms < 60, `average ${ms.toFixed(1)} ms per query`);
});

/* ------------------------------------------------------------- graph */
test("graph: node limit keeps the most linked notes; tags as hubs", () => {
  const notes = mkNotes(1000).map((n) => ({ ...n, tags: n.tags }));
  const g = buildGraph(notes, { titleOf, limit: 150 });
  assert.equal(g.nodes.length, 150);
  assert.equal(g.total, 1000);
  const minDeg = Math.min(...g.nodes.map((x) => x.deg));
  assert.ok(g.edges.length > 0 && minDeg >= 0);
  const all = buildGraph(notes, { titleOf, limit: 0, orphans: false });
  assert.ok(all.nodes.every((x) => x.deg > 0));
  const withTags = buildGraph(notes, { titleOf, limit: 100, showTags: true });
  assert.ok(withTags.nodes.some((x) => x.tag === "work"));
});
test("perf: a layout step for 5,000 nodes takes milliseconds (grid, not all pairs)", () => {
  const g = buildGraph(mkNotes(5000), { titleOf, limit: 0 });
  g.tick(1);
  const t = performance.now();
  for (let i = 0; i < 5; i++) g.tick(0.8);
  const ms = (performance.now() - t) / 5;
  assert.ok(ms < 80, `${ms.toFixed(1)} ms per tick`);
  assert.ok(g.nodes.every((a) => Number.isFinite(a.x) && Number.isFinite(a.y)));
});

/* ------------------------------------------------------------- paste */
test("rich paste becomes Markdown only for structured HTML", () => {
  assert.ok(pasteWantsMarkdown(`<p>See <a href="https://x.org">x</a></p>`, "See x"));
  assert.ok(pasteWantsMarkdown(`<ul><li>a</li></ul>`, "a"));
  assert.ok(!pasteWantsMarkdown(`<div><span style="color:red">const x = 1</span></div>`, "const x = 1"));
  assert.ok(!pasteWantsMarkdown(`<meta charset="utf-8"><div class="hljs"><b>x</b></div>`, "x"));
  assert.ok(!pasteWantsMarkdown("", "plain"));
});

/* ------------------------------------------------------- onboarding */
test("sample notebook: every [[link]] points at another sample note", () => {
  const notes = sampleNotebookData("2026-12-04");
  assert.equal(SAMPLE_FOLDER, "Welcome");
  const titles = new Set(notes.map((n) => n.title.toLowerCase()));
  const allowedNew = new Set(["my first idea"]); // shows how a missing link creates a note
  for (const n of notes) for (const l of extractWikiLinks(n.body)) assert.ok(titles.has(l.toLowerCase()) || allowedNew.has(l.toLowerCase()), `${n.title} → ${l}`);
  assert.ok(notes.some((n) => n.pinned));
  assert.match(notes.find((n) => n.key === "tasks").body, /2026-12-05/);
  assert.match(render(notes.find((n) => n.key === "markdown").body).html, /class="math/);
});
test("graph: notes linking each other make one edge, not two", () => {
  const mk = (id, title, links) => ({ id, title, body: links.map((l) => "[[" + l + "]]").join(" "), links, tags: [], updated: 1 });
  const notes = [mk("a", "Alpha", ["Beta", "Gamma"]), mk("b", "Beta", ["Alpha"]), mk("c", "Gamma", ["Alpha", "Gamma"])];
  const g = buildGraph(notes, { titleOf: (n) => n.title, limit: 0 });
  assert.equal(g.edges.length, 2);
  assert.equal(g.nodes.find((x) => x.id === "a").deg, 2);
});
