import { test } from "node:test";
import assert from "node:assert/strict";
import { highlight, langOf } from "../highlight.js";
import { parseFlow, renderFlow, layoutFlow } from "../diagram.js";
import { renderMath } from "../math.js";
import { render, stripMarkdown } from "../md.js";
import { parseOutline, serializeOutline, indentItem, outdentItem, moveItem, subtreeEnd, visibleIndices, withBlockId, blockIdOf, extractBlocks, extractBlockRefs, plainMentions, linkFirstMention, moveBlockLines } from "../outline.js";
import { coerce, applyFilters, sortRows, groupRows, aggregate, toCSV, parseCSV, guessType } from "../dbcore.js";
import { parseQuery, matchQuery, resolveDate, findDuplicates, similarity, hasOperators } from "../search.js";
import { readability, findMatches, replaceAllText, syllables, goalProgress, htmlDocument } from "../writing.js";
import { habitStreak, bestStreak, weekStreak, heatmapWeeks, moodStats, goalProgress as goalPct, focusReport, freeSlots, slotText } from "../track.js";
import { mergeRecords, mergeById, mergeHabits, mergeMeta, mergeLog } from "../merge.js";

const md = (s, o) => render(s, o).html;

/* ------------------------------------------------------------ highlight */
test("highlighter escapes and tags tokens", () => {
  const h = highlight("const x = \"<a>\"; // hi\nfoo(1)", "javascript");
  assert.match(h, /<span class="hl-k">const<\/span>/);
  assert.match(h, /<span class="hl-s">&quot;&lt;a&gt;&quot;<\/span>/);
  assert.match(h, /<span class="hl-c">\/\/ hi<\/span>/);
  assert.match(h, /<span class="hl-f">foo<\/span>\(<span class="hl-n">1<\/span>\)/);
  assert.equal(highlight("<b>", "nope"), "&lt;b&gt;");
  assert.match(highlight("def f(x):\n  return None  # c", "py"), /<span class="hl-k">def<\/span>.*<span class="hl-l">None<\/span>.*<span class="hl-c"># c<\/span>/s);
  assert.match(highlight("SELECT a FROM t", "sql"), /<span class="hl-k">SELECT<\/span>/);
  assert.match(highlight('{"a": 1}', "json"), /<span class="hl-p">&quot;a&quot;<\/span>/);
  assert.equal(langOf("TS"), "js");
});

/* -------------------------------------------------------------- diagrams */
test("flowchart parser understands shapes, labels, chains and &", () => {
  const g = parseFlow("graph LR\nA[Start] --> B{Ok?}\nB -->|yes| C(Go) --> D((End))\nB -- no --> A\nX & Y --- D");
  assert.equal(g.dir, "LR");
  assert.deepEqual(g.nodes.map((n) => [n.id, n.shape, n.label]), [["A", "box", "Start"], ["B", "diamond", "Ok?"], ["C", "round", "Go"], ["D", "circle", "End"], ["X", "box", "X"], ["Y", "box", "Y"]]);
  assert.deepEqual(g.edges.map((e) => `${e.from}>${e.to}:${e.label}:${e.arrow ? 1 : 0}`), ["A>B::1", "B>C:yes:1", "C>D::1", "B>A:no:1", "X>D::0", "Y>D::0"]);
});
test("flowchart layout layers nodes and renders escaped SVG", () => {
  const L = layoutFlow(parseFlow("graph TD\nA-->B\nA-->C\nB-->D\nC-->D\nD-->A"));
  const y = Object.fromEntries(L.nodes.map((n) => [n.id, n.y]));
  assert.ok(y.A < y.B && y.B < y.D && y.B === y.C);
  const svg = renderFlow("graph TD\nA[<script>] --> B");
  assert.match(svg, /^<svg class="flow"/);
  assert.ok(!svg.includes("<script>"));
  assert.match(svg, /&lt;script&gt;/);
  assert.match(renderFlow(""), /Empty diagram/);
});

/* ------------------------------------------------------------------ math */
test("math renderer handles fractions, scripts, symbols and escapes", () => {
  const m = renderMath(String.raw`\frac{a}{b} + x^2_i \leq \alpha \sqrt{y}`);
  assert.match(m, /class="mfrac"/);
  assert.match(m, /<span class="msubsup"><sup><span class="mn">2<\/span><\/sup><sub><i class="mi">i<\/i><\/sub><\/span>/);
  assert.match(m, /≤/);
  assert.match(m, /α/);
  assert.match(m, /√/);
  assert.ok(!renderMath("<img onerror=x>").includes("<img"));
  assert.match(renderMath(String.raw`\sum_{i=1}^n i`, true), /math-display.*mlimits/);
});

/* --------------------------------------------------- markdown additions */
test("markdown: math, diagrams, toggles, link cards, block ids and refs", () => {
  assert.match(md("Area is $\\pi r^2$ here"), /<span class="math"/);
  assert.doesNotMatch(md("costs $5 and $10 total"), /class="math"/);
  assert.match(md("$$\nE = mc^2\n$$"), /class="math-block"/);
  assert.match(md("```flow\nA --> B\n```"), /<div class="diagram"><svg class="flow"/);
  assert.match(md("> [!toggle]- More\n> hidden"), /<details class="callout callout-toggle"><summary class="callout-title">More<\/summary><p>hidden<\/p><\/details>/);
  assert.match(md("> [!tip]+ Open\n> body"), /<details class="callout callout-tip" open>/);
  assert.match(md("@[Example site](https://example.com/page)"), /<a class="link-card" href="https:\/\/example.com\/page"[^>]*>.*Example site.*example.com/);
  assert.match(md("Remember this ^abc123"), /<p>Remember this<span class="block-id" id="blk-abc123" data-block="abc123"><\/span><\/p>/);
  const html = md("See ((abc123))", { resolveBlock: (id) => (id === "abc123" ? { text: "**the** block", href: "#/note/n1" } : null) });
  assert.match(html, /<a class="blockref" href="#\/note\/n1" data-block="abc123"[^>]*><strong>the<\/strong> block<\/a>/);
  assert.match(md("See ((zzzz99))"), /blockref missing/);
  assert.match(md("| a |\n|---|\n| 1 |", { lines: true }), /<div class="table-wrap" data-ln="0"><table class="sortable">/);
  assert.match(md("- a\n- b", { lines: true }), /^<ul data-ln="0">/);
  assert.equal(stripMarkdown("Keep me ^abc123"), "Keep me");
});

/* --------------------------------------------------------------- outline */
test("outline parse/serialize round-trips lists and keeps plain lines", () => {
  const src = "- a\n  - b\n    - c\n- d";
  const items = parseOutline(src);
  assert.deepEqual(items, [{ depth: 0, text: "a" }, { depth: 1, text: "b" }, { depth: 2, text: "c" }, { depth: 0, text: "d" }]);
  assert.equal(serializeOutline(items), src);
  assert.deepEqual(parseOutline("# Title\n\nplain\n- x"), [{ depth: 0, text: "# Title" }, { depth: 0, text: "plain" }, { depth: 0, text: "x" }]);
  // over-indented items are clamped under their parent
  assert.deepEqual(parseOutline("- a\n      - b").map((x) => x.depth), [0, 1]);
  // fenced code stays with its item
  const code = parseOutline("- run\n  ```\n  npm test\n  ```\n- next");
  assert.equal(code.length, 2);
  assert.equal(serializeOutline(code), "- run\n  ```\n  npm test\n  ```\n- next");
});
test("outline indent / outdent / move keep subtrees together", () => {
  const items = parseOutline("- a\n- b\n  - b1\n- c");
  assert.equal(subtreeEnd(items, 1), 3);
  assert.deepEqual(indentItem(items, 1).map((x) => x.depth), [0, 1, 2, 0]);
  assert.equal(indentItem(items, 0), items);
  assert.deepEqual(outdentItem(indentItem(items, 1), 1).map((x) => x.depth), [0, 0, 1, 0]);
  const up = moveItem(items, 1, -1);
  assert.deepEqual(up.items.map((x) => x.text), ["b", "b1", "a", "c"]);
  assert.equal(up.index, 0);
  const down = moveItem(items, 1, 1);
  assert.deepEqual(down.items.map((x) => x.text), ["a", "c", "b", "b1"]);
  assert.equal(down.index, 2);
  assert.deepEqual(visibleIndices(items, new Set([1])), [0, 1, 3]);
});
test("block ids, refs and unlinked mentions", () => {
  const r = withBlockId("- buy milk", "abcd12");
  assert.equal(r.text, "- buy milk ^abcd12");
  assert.equal(withBlockId(r.text).id, "abcd12");
  assert.equal(blockIdOf("x ^abcd12"), "abcd12");
  assert.deepEqual(extractBlocks("# H\n- [ ] buy milk ^abcd12\nno id"), [{ id: "abcd12", ln: 1, text: "buy milk" }]);
  assert.deepEqual(extractBlockRefs("((abcd12)) and ((abcd12)) ((efgh34))"), ["abcd12", "efgh34"]);
  const body = "I met Project Alpha today. [[Project Alpha]] `Project Alpha` project alphabet";
  assert.equal(plainMentions(body, "Project Alpha").length, 1);
  assert.equal(linkFirstMention("we talked about project alpha.", "Project Alpha"), "we talked about [[Project Alpha|project alpha]].");
  assert.equal(linkFirstMention("nothing here", "Project Alpha"), "nothing here");
});

/* ------------------------------------------------------------- databases */
const PROPS = [{ id: "s", name: "Status", type: "select", options: ["Todo", "Doing", "Done"] }, { id: "n", name: "Pts", type: "number" }, { id: "d", name: "Due", type: "date" }, { id: "c", name: "OK", type: "checkbox" }, { id: "m", name: "Tags", type: "multi" }];
const ROWS = [
  { id: "1", title: "Alpha", props: { s: "Done", n: 3, d: "2026-12-01", c: true, m: ["x"] } },
  { id: "2", title: "beta", props: { s: "Todo", n: 10, d: "2026-12-09", c: false, m: ["x", "y"] } },
  { id: "3", title: "Gamma", props: { s: "Doing", n: null } },
];
const T = (r) => r.title;
test("database values, filters, sorts, groups and totals", () => {
  assert.equal(coerce("1,234.5", "number"), 1234.5);
  assert.equal(coerce("", "number"), null);
  assert.equal(coerce("yes", "checkbox"), true);
  assert.deepEqual(coerce("a, b;c", "multi"), ["a", "b", "c"]);
  assert.equal(coerce("12/1/2026", "date"), null);
  const f = (filters) => applyFilters(ROWS, filters, PROPS, T, "2026-12-03").map((r) => r.id);
  assert.deepEqual(f([{ prop: "n", op: "gt", value: "5" }]), ["2"]);
  assert.deepEqual(f([{ prop: "s", op: "not", value: "done" }]), ["2", "3"]);
  assert.deepEqual(f([{ prop: "d", op: "next7", value: "" }]), ["2"]);
  assert.deepEqual(f([{ prop: "d", op: "past" }]), ["1"]);
  assert.deepEqual(f([{ prop: "m", op: "has", value: "y" }]), ["2"]);
  assert.deepEqual(f([{ prop: "c", op: "checked" }]), ["1"]);
  assert.deepEqual(f([{ prop: "title", op: "contains", value: "AMM" }]), ["3"]);
  assert.deepEqual(f([{ prop: "n", op: "empty" }]), ["3"]);
  assert.deepEqual(sortRows(ROWS, { prop: "n", dir: "desc" }, PROPS, T).map((r) => r.id), ["2", "1", "3"]);
  assert.deepEqual(sortRows(ROWS, { prop: "title" }, PROPS, T).map((r) => r.id), ["1", "2", "3"]);
  assert.deepEqual(sortRows(ROWS, [{ prop: "s" }], PROPS, T).map((r) => r.id), ["2", "3", "1"]);
  const g = groupRows(ROWS, PROPS[0]);
  assert.deepEqual(g.map((x) => [x.label, x.rows.length]), [["Todo", 1], ["Doing", 1], ["Done", 1], ["No status", 0]]);
  assert.deepEqual(groupRows(ROWS, PROPS[4]).map((x) => [x.label, x.rows.length]), [["x", 2], ["y", 1], ["No tags", 1]]);
  assert.equal(aggregate(ROWS, PROPS[1], "sum"), 13);
  assert.equal(aggregate(ROWS, PROPS[1], "avg"), 6.5);
  assert.equal(aggregate(ROWS, PROPS[3], "checked"), 1);
});
test("database CSV export, import and type guessing", () => {
  const csv = toCSV([{ title: 'Say "hi", ok', props: { n: 2 } }], [PROPS[1]], T);
  assert.equal(csv, 'Name,Pts\r\n"Say ""hi"", ok",2');
  assert.deepEqual(parseCSV(csv), [["Name", "Pts"], ['Say "hi", ok', "2"]]);
  assert.deepEqual(parseCSV('a,"b\nc"\n1,2\n'), [["a", "b\nc"], ["1", "2"]]);
  assert.equal(guessType(["1", "2.5", "-3"]), "number");
  assert.equal(guessType(["2026-01-01", ""]), "date");
  assert.equal(guessType(["yes", "no"]), "checkbox");
  assert.equal(guessType(["a", "b", "a", "a", "b", "a"]), "select");
  assert.equal(guessType(["some long text", "other"]), "text");
});

/* ---------------------------------------------------------------- search */
test("search query language", () => {
  const p = parseQuery('budget tag:work #home folder:Projects is:pinned has:tasks -draft "big plan" after:2026-01-01 -is:archived');
  assert.deepEqual(p.words, ["budget"]);
  assert.deepEqual(p.tags, ["work", "home"]);
  assert.equal(p.folder, "Projects");
  assert.deepEqual(p.is, ["pinned", "!archived"]);
  assert.deepEqual(p.has, ["tasks"]);
  assert.deepEqual(p.not, ["draft"]);
  assert.deepEqual(p.phrases, ["big plan"]);
  assert.ok(hasOperators(p));
  assert.ok(!hasOperators(parseQuery("plain words")));
  const helpers = { title: (n) => n.title, text: (n) => n.body, tasks: (n) => ({ total: (n.body.match(/\[[ x]\]/g) || []).length, done: (n.body.match(/\[x\]/g) || []).length }) };
  const n = { title: "Budget 2027", body: "the big plan\n- [ ] a", tags: ["work/q1", "home"], folder: "Projects/Money", pinned: true, updated: new Date(2026, 5, 1).getTime() };
  assert.ok(matchQuery(n, p, helpers));
  assert.ok(!matchQuery({ ...n, body: n.body + " draft" }, p, helpers));
  assert.ok(!matchQuery({ ...n, archived: true }, p, helpers));
  assert.ok(!matchQuery(n, parseQuery("-has:tasks"), helpers));
  assert.ok(matchQuery(n, parseQuery("before:2026-07-01"), helpers));
  assert.ok(!matchQuery(n, parseQuery("before:2026-06-01"), helpers));
  const now = new Date(2026, 11, 3, 15);
  assert.equal(resolveDate("7d", now), new Date(2026, 10, 26).getTime());
  assert.equal(resolveDate("today", now), new Date(2026, 11, 3).getTime());
});
test("duplicates finder groups same titles and near-identical bodies", () => {
  const long = "the quick brown fox jumps over the lazy dog every single morning before breakfast";
  const items = [
    { id: "a", title: "Groceries", text: "milk eggs" },
    { id: "b", title: "groceries!", text: "bread" },
    { id: "c", title: "One", text: long },
    { id: "d", title: "Two", text: long + " today" },
    { id: "e", title: "Three", text: "something else entirely different here today" },
  ];
  const g = findDuplicates(items).map((x) => x.sort().join(""));
  assert.deepEqual(g.sort(), ["ab", "cd"]);
  assert.ok(similarity(long, long) === 1);
});

/* --------------------------------------------------------------- writing */
test("readability, find/replace and goals", () => {
  assert.equal(syllables("cat"), 1);
  assert.equal(syllables("reading"), 2);
  const r = readability("The cat sat on the mat. It was happy.");
  assert.equal(r.words, 9);
  assert.equal(r.sentences, 2);
  assert.ok(r.ease > 90);
  assert.equal(readability("").ease, null);
  assert.deepEqual(findMatches("Cat cat CAT", "cat").map((m) => m.start), [0, 4, 8]);
  assert.deepEqual(findMatches("Cat cat CAT", "cat", { caseSensitive: true }).map((m) => m.start), [4]);
  assert.deepEqual(findMatches("cat concat", "cat", { wholeWord: true }).map((m) => m.start), [0]);
  assert.equal(replaceAllText("2026-12-03", "(\\d+)-(\\d+)-(\\d+)", "$3/$2/$1", { regex: true }).text, "03/12/2026");
  assert.equal(replaceAllText("a.b.c", ".", "-").text, "a-b-c");
  assert.throws(() => findMatches("x", "(", { regex: true }));
  assert.deepEqual(goalProgress(250, 500), { pct: 50, left: 250, done: false });
  assert.equal(goalProgress(10, 0), null);
  const doc = htmlDocument("T <1>", "# Hi\n```js\nx\n```", { word: true });
  assert.match(doc, /urn:schemas-microsoft-com:office:word/);
  assert.match(doc, /<title>T &lt;1&gt;<\/title>/);
  assert.doesNotMatch(doc, /code-copy" data-copy/);
});

/* -------------------------------------------------------------- trackers */
test("habit streaks, heatmap, mood, goals, focus report, free slots", () => {
  const days = { "2026-12-01": true, "2026-12-02": true, "2026-12-03": true, "2026-11-20": true, "2026-11-21": true };
  assert.equal(habitStreak(days, "2026-12-03"), 3);
  assert.equal(habitStreak(days, "2026-12-04"), 3); // not done yet today: streak still alive
  assert.equal(habitStreak(days, "2026-12-05"), 0);
  assert.equal(bestStreak(days), 3);
  // 3×/week target, weeks starting Monday: week of Nov 30 has 3 days
  assert.equal(weekStreak(days, "2026-12-03", 3, 1), 1);
  const hm = heatmapWeeks("2026-12-03", 4, 1);
  assert.equal(hm.length, 4);
  assert.equal(hm[3][0], "2026-11-30");
  assert.equal(hm[0][0], "2026-11-09");
  const ms = moodStats({ "2026-12-03": { m: 5 }, "2026-12-02": { m: 3 } }, "2026-12-03", 7);
  assert.equal(ms.avg, 4);
  assert.deepEqual(ms.counts, [0, 0, 1, 0, 1]);
  assert.equal(goalPct({ milestones: [{ done: true }, { done: false }] }), 50);
  assert.equal(goalPct({ progress: 140 }), 100);
  const rep = focusReport([{ d: "2026-12-02", mins: 25, taskId: "t1", title: "Write" }, { d: "2026-12-03", mins: 25, taskId: "t1", title: "Write", list: "Work" }, { d: "2026-12-03", mins: 15 }], "2026-12-02", "2026-12-03");
  assert.equal(rep.total, 65);
  assert.deepEqual(rep.perDay, [["2026-12-02", 25], ["2026-12-03", 40]]);
  assert.equal(rep.byTask[0].mins, 50);
  assert.deepEqual(rep.byList, [["Work", 25]]);
  const free = freeSlots([{ s: 600, e: 660 }, { s: 650, e: 720 }, { s: 900, e: 1200 }], "09:00", "17:00", 30);
  assert.deepEqual(free.map(slotText), ["09:00–10:00", "12:00–15:00"]);
});

/* ----------------------------------------------------------------- merge */
test("merge keeps the newer copy of each item and never deletes", () => {
  const local = new Map([["a", { id: "a", updated: 5 }], ["b", { id: "b", updated: 9 }], ["c", { id: "c", updated: 3 }]]);
  const r = mergeRecords(local, [{ id: "a", updated: 7 }, { id: "b", updated: 2 }, { id: "c", updated: 3 }, { id: "d", updated: 1 }]);
  assert.deepEqual(r.write.map((x) => x.id), ["a", "d"]);
  assert.equal(r.older, 1); assert.equal(r.same, 1); assert.equal(r.added, 1);
  assert.deepEqual(mergeById([{ id: 1, updated: 1, v: "old" }], [{ id: 1, updated: 2, v: "new" }, { id: 2 }]).map((x) => x.v || x.id), ["new", 2]);
  assert.deepEqual(mergeHabits([{ id: "h", updated: 2, name: "A", days: { x: true } }], [{ id: "h", updated: 1, name: "B", days: { y: true } }]), [{ id: "h", updated: 2, name: "A", days: { x: true, y: true } }]);
  assert.deepEqual(mergeMeta("folders", ["a"], ["b", "a"]), ["a", "b"]);
  assert.equal(mergeLog([{ t: 1, id: "x" }], [{ t: 1, id: "x" }, { t: 2, id: "y" }]).length, 2);
});

test("moveBlockLines moves a block before another and to the end", () => {
  const src = ["# A", "", "para a", "", "# B", "", "para b"].join("\n");
  // blocks start at lines 0 (# A), 2 (para a), 4 (# B), 6 (para b)
  const starts = [0, 2, 4, 6];
  assert.equal(moveBlockLines(src, 6, 2, starts), ["# A", "", "para b", "", "para a", "", "# B", ""].join("\n"));
  const end = moveBlockLines(src, 0, -1, starts);
  assert.ok(end.startsWith("para a"));
  assert.ok(end.trimEnd().endsWith("# A"));
  assert.equal(moveBlockLines(src, 3, 0, starts), src, "unknown start: unchanged");
});
