import { test } from "node:test";
import assert from "node:assert/strict";
import { renderMath, envHTML } from "../math.js";
import { diagramKind, parseSequence, renderSequence, parseGantt, renderGantt, ganttTicks, parsePie, renderPie, renderDiagram } from "../charts.js";
import { render } from "../md.js";
import { groupMembers, boundsOf, drawOrder, toJSONCanvas, fromJSONCanvas, wrapText, canvasSVG, safeColor } from "../canvascore.js";
import { ancestorsOf, zoomedIndices, parseOutline } from "../outline.js";
import { promptFor, PROMPTS, weatherText, weatherUrl, parseWeather, streaks, photosIn, yearStats, fitView, tilesFor, lon2x, lat2y } from "../journalcore.js";
import { projectStats, projectHealth, ganttRows, krProgress, okrProgress, krLabel, ymdDay } from "../projcore.js";
import { hlBlockId, hlLine, newHighlights, bookNoteBody, appendHighlights, booksWithHighlights } from "../bookscore.js";
import { mergeMeta } from "../merge.js";
import { highlight } from "../highlight.js";

const BS = "\\";

/* ----------------------------------------------------------------- maths */
test("math: matrices with delimiters, rows and columns", () => {
  const html = renderMath(`${BS}begin{pmatrix} a & b ${BS}${BS} c & d ${BS}end{pmatrix}`);
  assert.match(html, /class="mmat m-matrix"/);
  assert.match(html, /grid-template-columns:repeat\(2,auto\)/);
  assert.equal((html.match(/class="mcell"/g) || []).length, 4);
  assert.match(html, /--rows:2">\(/);
  assert.match(html, /--rows:2">\)/);
  const b = renderMath(`${BS}begin{bmatrix}1&0&0${BS}${BS}0&1&0${BS}end{bmatrix}`);
  assert.match(b, /repeat\(3,auto\)/);
  assert.match(b, />\[</);
});
test("math: cases, aligned, binom, boxed, color, braces", () => {
  const c = renderMath(`f(x)=${BS}begin{cases} 1 & x>0 ${BS}${BS} 0 & ${BS}text{otherwise} ${BS}end{cases}`);
  assert.match(c, /m-cases/); assert.match(c, />\{</); assert.match(c, /otherwise/); assert.match(c, /&gt;/);
  assert.match(renderMath(`${BS}begin{aligned} a &= b ${BS}${BS} c &= d ${BS}end{aligned}`), /mcell r/);
  assert.match(renderMath(`${BS}binom{n}{k}`), /mbinom/);
  assert.match(renderMath(`${BS}boxed{E=mc^2}`), /mboxed/);
  assert.match(renderMath(`${BS}color{red}{x}`), /style="color:red"/);
  assert.doesNotMatch(renderMath(`${BS}color{red;background:url(x)}{x}`), /style=/, "unsafe colours are dropped");
  assert.match(renderMath(`${BS}underbrace{a+b}_{n}`), /mbrace under/);
  // unterminated environment doesn't throw or hang
  assert.match(renderMath(`${BS}begin{matrix} a & b`), /mmat/);
  assert.match(envHTML("vmatrix", [["1", "2"]]), />\|</);
});

/* --------------------------------------------------------------- charts */
test("diagram kind detection", () => {
  assert.equal(diagramKind("mermaid", "sequenceDiagram\nA->>B: hi"), "sequence");
  assert.equal(diagramKind("mermaid", "%% c\ngantt\ntitle x"), "gantt");
  assert.equal(diagramKind("mermaid", "pie title X"), "pie");
  assert.equal(diagramKind("gantt", "x"), "gantt");
  assert.equal(diagramKind("mermaid", "graph TD\nA-->B"), "flow");
});
test("sequence parser: participants, arrows, notes and blocks", () => {
  const g = parseSequence("sequenceDiagram\nparticipant A as Alice\nactor B as Bob\nautonumber\nA->>B: Hello\nB-->>A: Hi\nA-)B: ping\nA-xB: lost\nA->B: plain\nNote over A,B: both\nloop Daily\nA->>A: self\nend");
  assert.deepEqual(g.participants.map((p) => [p.id, p.label, p.actor]), [["A", "Alice", false], ["B", "Bob", true]]);
  assert.equal(g.autonumber, true);
  const msgs = g.items.filter((i) => i.kind === "msg");
  assert.deepEqual(msgs.map((m) => m.arrow), ["filled", "filled", "async", "cross", "open", "filled"]);
  assert.equal(msgs[1].dashed, true);
  assert.deepEqual(g.items.find((i) => i.kind === "note").over, ["A", "B"]);
  assert.ok(g.items.some((i) => i.kind === "block" && i.type === "loop" && i.label === "Daily"));
  const svg = renderSequence("sequenceDiagram\nA->>B: <b>x</b>");
  assert.match(svg, /^<svg class="flow seq"/);
  assert.match(svg, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.match(renderSequence("sequenceDiagram"), /diagram-error/);
});
test("gantt parser: ids, after, durations, dates, milestones", () => {
  const g = parseGantt("gantt\ntitle Launch\nsection Design\nResearch :done, a1, 2026-01-05, 5d\nMockups :active, a2, after a1, 1w\nReview :milestone, after a2, 0d\nsection Build\nCode :crit, 2026-01-20, 2026-02-03\nShip :after a2 a1, 3d\nTail :2d");
  assert.equal(g.title, "Launch");
  assert.deepEqual(g.sections, ["Design", "Build"]);
  const [r, m, rv, c, s, t] = g.tasks;
  assert.equal(r.id, "a1"); assert.equal(r.done, true); assert.equal(r.end - r.start, 5);
  assert.equal(m.start, r.end); assert.equal(m.end - m.start, 7); assert.equal(m.active, true);
  assert.equal(rv.milestone, true); assert.equal(rv.start, m.end); assert.equal(rv.end, rv.start);
  assert.equal(c.end - c.start, 15, "end date is inclusive");
  assert.equal(s.start, m.end);
  assert.equal(t.start, s.end, "no start → after the previous task");
  assert.ok(parseGantt("gantt\nX :after nope, 2d").errors.length);
  assert.match(renderGantt("gantt\nA :2026-01-01, 3d", { today: "2026-01-02" }), /gt-today/);
  assert.match(renderGantt("gantt"), /diagram-error/);
  assert.equal(ganttTicks(0, 10).length, 11);
  assert.ok(ganttTicks(0, 90).length <= 14);
  assert.ok(ganttTicks(20000, 20400).length >= 12);
});
test("pie parser and renderer", () => {
  const p = parsePie('pie title Pets\n"Dogs" : 386\n"Cats" : 85\nRats: 15\n"Zero": 0');
  assert.equal(p.title, "Pets");
  assert.deepEqual(p.slices.map((s) => s.label), ["Dogs", "Cats", "Rats"]);
  const svg = renderPie('pie\n"A" : 1\n"B" : 3');
  assert.match(svg, /75%/); assert.match(svg, /25%/);
  assert.match(renderPie("pie"), /diagram-error/);
  assert.match(renderDiagram("mermaid", 'pie\n"A":1'), /flow pie/);
  assert.match(render("```gantt\nA :2026-01-01, 2d\n```").html, /class="diagram"><svg class="flow gantt"/);
});

/* --------------------------------------------------------------- canvas */
test("canvas groups, bounds and draw order", () => {
  const g = { id: "g", type: "group", x: 0, y: 0, w: 500, h: 400 };
  const a = { id: "a", type: "card", x: 10, y: 30, w: 100, h: 50 };
  const b = { id: "b", type: "card", x: 450, y: 30, w: 100, h: 50 };
  assert.deepEqual(groupMembers([g, a, b], g).map((i) => i.id), ["a"]);
  assert.deepEqual(boundsOf([a], 30), { x: -20, y: -20, w: 160, h: 130 });
  assert.equal(drawOrder([a, g, b])[0].id, "g");
  assert.equal(safeColor("4"), "#44cf6e"); assert.equal(safeColor("#abc"), "#abc"); assert.equal(safeColor("red;x"), "");
});
test("JSON Canvas export and import round-trip", () => {
  const c = { items: [
    { id: "1", type: "card", x: 0, y: 0, w: 200, h: 100, text: "# Hi" },
    { id: "2", type: "note", x: 300, y: 0, w: 200, h: 100, noteId: "n1" },
    { id: "3", type: "group", x: -50, y: -50, w: 700, h: 300, label: "G" },
    { id: "4", type: "link", x: 0, y: 200, w: 200, h: 80, url: "https://example.com" },
    { id: "5", type: "sticky", x: 0, y: 300, w: 150, h: 150, text: "note" },
  ], edges: [{ id: "e", from: "1", to: "2", label: "uses" }, { id: "bad", from: "1", to: "zzz" }] };
  const j = toJSONCanvas(c, { notePath: (id) => (id === "n1" ? "Folder/My note.md" : null) });
  assert.equal(j.nodes[0].type, "group", "groups first");
  assert.deepEqual(j.nodes.map((n) => n.type).sort(), ["file", "group", "link", "text", "text"]);
  assert.equal(j.nodes.find((n) => n.type === "file").file, "Folder/My note.md");
  assert.equal(j.edges.length, 1);
  assert.equal(j.edges[0].toEnd, "arrow");
  let k = 0;
  const back = fromJSONCanvas(JSON.stringify(j), { newId: () => "id" + k++, findNote: (p) => (p === "Folder/My note.md" ? "n1" : null) });
  assert.equal(back.items.length, 5);
  assert.equal(back.items.find((i) => i.type === "note").noteId, "n1");
  assert.equal(back.items.find((i) => i.type === "group").label, "G");
  assert.equal(back.items.find((i) => i.type === "sticky").text, "note");
  assert.equal(back.edges.length, 1);
  assert.equal(back.edges[0].label, "uses");
  // files that aren't here become wiki-link cards; bad links dropped; garbage rejected
  const miss = fromJSONCanvas({ nodes: [{ id: "x", type: "file", file: "A/B.md" }, { id: "y", type: "link", url: "javascript:alert(1)" }], edges: [] });
  assert.equal(miss.items[0].text, "[[B]]"); assert.deepEqual(miss.missing, ["A/B.md"]);
  assert.equal(miss.items[1].url, "");
  assert.throws(() => fromJSONCanvas("{}"));
});
test("canvas SVG picture escapes text and wraps lines", () => {
  assert.deepEqual(wrapText("one two three four", 9), ["one two", "three", "four"]);
  assert.deepEqual(wrapText("a b c d e f", 3, 2), ["a b", "c …"]);
  const svg = canvasSVG({ items: [{ id: "a", type: "card", x: 0, y: 0, w: 200, h: 100, text: "<script>" }, { id: "b", type: "card", x: 300, y: 0, w: 200, h: 100, text: "B" }], edges: [{ id: "e", from: "a", to: "b", label: "&" }] });
  assert.match(svg, /^<svg xmlns/); assert.match(svg, /&lt;script&gt;/); assert.match(svg, /&amp;/); assert.match(svg, /marker-end/);
});

/* -------------------------------------------------------------- outliner */
test("outline zoom: ancestors and zoomed indices", () => {
  const items = parseOutline("- a\n  - b\n    - c\n  - d\n- e");
  assert.deepEqual(ancestorsOf(items, 2), [0, 1]);
  assert.deepEqual(ancestorsOf(items, 4), []);
  assert.deepEqual(zoomedIndices(items, 0, new Set()), [1, 2, 3]);
  assert.deepEqual(zoomedIndices(items, 0, new Set([1])), [1, 3], "collapsed child hides grandchildren");
  assert.deepEqual(zoomedIndices(items, -1, new Set()), [0, 1, 2, 3, 4]);
  assert.deepEqual(zoomedIndices(items, 4, new Set()), []);
});

/* --------------------------------------------------------------- journal */
test("journal prompts, weather and streaks", () => {
  assert.equal(promptFor("2026-12-04"), promptFor("2026-12-04"));
  assert.notEqual(promptFor("2026-12-04"), promptFor("2026-12-05"));
  assert.ok(PROMPTS.includes(promptFor("1999-01-01", 3)));
  assert.equal(weatherText({ code: 0, t: 21.4, unit: "°C" }), "☀️ Clear · 21°C");
  assert.equal(weatherText({ code: 63, hi: 10, lo: 4.6, unit: "°F" }), "🌧️ Rain · 10°F / 5°F");
  assert.match(weatherUrl(52.52, 13.41, "2026-12-04", "2026-12-04"), /forecast\?.*current=temperature_2m,weather_code/);
  assert.match(weatherUrl(52.52, 13.41, "2026-11-20", "2026-12-04"), /api\.open-meteo\.com\/v1\/forecast.*start_date=2026-11-20/);
  assert.match(weatherUrl(52.52, 13.41, "2025-06-01", "2026-12-04", true), /archive-api.*fahrenheit/);
  assert.equal(weatherUrl(1, 1, "2027-01-01", "2026-12-04"), null);
  assert.deepEqual(parseWeather({ current: { temperature_2m: 3, weather_code: 2 }, current_units: { temperature_2m: "°C" } }), { t: 3, code: 2, unit: "°C", src: "open-meteo" });
  assert.equal(parseWeather({ daily: { weather_code: [55], temperature_2m_max: [27], temperature_2m_min: [16] } }).hi, 27);
  assert.equal(parseWeather({}), null);
  assert.deepEqual(streaks(["2026-12-01", "2026-12-02", "2026-12-03", "2026-11-20", "2026-11-21"], "2026-12-04"), { current: 3, best: 3 });
  assert.deepEqual(streaks([], "2026-12-04"), { current: 0, best: 0 });
});
test("journal year in review and photos", () => {
  assert.deepEqual(photosIn("![a](att:x1) text ![](att:y-2) [no](att:z)"), ["x1", "y-2"]);
  const entries = [
    { id: "1", daily: "2026-01-01", body: "one two three ![p](att:a)", tags: ["journal", "travel"], jmeta: { place: { lat: 1, lon: 2, name: "Paris" }, weather: { code: 0 } } },
    { id: "2", daily: "2026-01-02", body: "four five", tags: ["travel"], jmeta: { place: { lat: 1, lon: 2, name: "Paris" } } },
    { id: "3", daily: "2026-03-10", body: "six", tags: [] },
    { id: "4", daily: "2025-03-10", body: "old" },
  ];
  const s = yearStats(entries, { "2026-01-01": { m: 5 }, "2026-01-02": { m: 3 }, "2025-01-01": { m: 1 } }, 2026);
  assert.equal(s.entries, 3); assert.equal(s.words, 6); assert.equal(s.photos, 1);
  assert.equal(s.months[0], 2); assert.equal(s.months[2], 1);
  assert.equal(s.bestStreak, 2); assert.equal(s.moodByMonth[0], 4); assert.deepEqual(s.moodCounts, [0, 0, 1, 0, 1]);
  assert.deepEqual(s.topTags, [["travel", 2]]); assert.deepEqual(s.places, [["Paris", 2]]);
  assert.equal(s.longest.id, "1"); assert.equal(s.busiestMonth, 0);
});
test("map tile maths", () => {
  assert.equal(lon2x(0, 0), 128); assert.equal(Math.round(lat2y(0, 0)), 128);
  const v = fitView([{ lat: 48.85, lon: 2.35 }, { lat: 51.5, lon: -0.12 }], 600, 400);
  assert.ok(v.z >= 5 && v.z <= 8, "Paris + London fit around zoom 6");
  const t = tilesFor(v.cx, v.cy, v.z, 600, 400);
  assert.ok(t.length >= 6 && t.every((x) => x.x >= 0 && x.x < 2 ** v.z && x.y >= 0));
  assert.equal(fitView([], 100, 100).z, 2);
});

/* -------------------------------------------------------- projects & OKRs */
const T = (o) => ({ id: Math.random().toString(36).slice(2), title: "t", list: "Home", done: false, ...o });
test("project stats, health and gantt rows", () => {
  const p = { id: "p", name: "Kitchen", list: "Home", start: "2026-11-01", due: "2026-12-31", status: "active", milestones: [{ id: "m", title: "Plans", date: "2026-11-15", done: true }, { id: "m2", title: "Built", date: "2026-12-20", done: false }] };
  const tasks = [T({ done: true }), T({ due: "2026-12-10", title: "Tiles" }), T({ due: "2026-12-01", title: "Order" }), T({ list: "Work" }), T({ trashed: 1 })];
  const st = projectStats(p, tasks, "2026-12-04");
  assert.equal(st.total, 3); assert.equal(st.done, 1); assert.equal(st.msDone, 1); assert.equal(st.pct, 40);
  assert.equal(st.overdue, 1); assert.equal(st.next.title, "Order");
  assert.equal(projectHealth(p, st, "2026-12-04"), "at-risk");
  assert.equal(projectHealth({ ...p, due: "2026-12-01" }, st, "2026-12-04"), "late");
  assert.equal(projectHealth({ ...p, status: "paused" }, st, "2026-12-04"), "paused");
  const ok = projectStats(p, [T({ due: "2026-12-30" })], "2026-11-02");
  assert.equal(projectHealth(p, ok, "2026-11-02"), "on-track");
  const rows = ganttRows([p], tasks, "2026-12-04");
  assert.equal(rows[0].name, "Kitchen"); assert.equal(rows[0].start, ymdDay("2026-11-01")); assert.equal(rows[0].end, ymdDay("2026-12-31") + 1);
  assert.equal(rows.filter((r) => r.milestone).length, 2);
  assert.equal(rows.filter((r) => r.taskId).length, 2);
  assert.equal(ganttRows([{ id: "x", name: "No dates", list: "Z" }], [], "2026-12-04").length, 0);
});
test("key results measure tasks, projects, habits and numbers", () => {
  const ctx = { tasks: [T({ list: "Read", done: true, tags: ["book"] }), T({ list: "Read", tags: ["Book"] }), T({ list: "Other", tags: ["book"], done: true })],
    projects: [{ id: "p", list: "Read", milestones: [] }], habits: [{ id: "h", days: { "2026-12-01": true, "2026-12-02": true, "2026-11-01": true } }], today: "2026-12-04" };
  assert.equal(krProgress({ kind: "tasks", list: "Read" }, ctx), 0.5);
  assert.equal(krProgress({ kind: "tasks", tag: "#book" }, ctx), 2 / 3);
  assert.equal(krProgress({ kind: "tasks" }, ctx), 0, "needs a list or tag");
  assert.equal(krProgress({ kind: "project", projectId: "p" }, ctx), 0.5);
  assert.equal(krProgress({ kind: "habit", habitId: "h", from: "2026-12-01", target: 4 }, ctx), 0.5);
  assert.equal(krProgress({ kind: "manual", current: 40, target: 100 }, ctx), 0.4);
  assert.equal(krProgress({ kind: "manual", current: 150, target: 100 }, ctx), 1);
  assert.equal(krProgress({ kind: "manual", start: 80, current: 75, target: 70 }, ctx), 0.5, "counting down works");
  assert.equal(okrProgress({ krs: [{ kind: "manual", current: 1, target: 2 }, { kind: "tasks", list: "Read" }] }, ctx), 50);
  assert.equal(okrProgress({ milestones: [{ done: true }, { done: false }] }, ctx), 50);
  assert.equal(okrProgress({ progress: 30 }), 30);
  assert.equal(krLabel({ kind: "manual", current: 4, target: 12, unit: "books" }), "4 / 12 books");
  assert.equal(krLabel({ kind: "tasks", list: "Read" }, ctx), "1 / 2 tasks");
});
test("projects merge by id like other meta lists", () => {
  const a = [{ id: "p1", name: "A", updated: 1 }], b = [{ id: "p1", name: "A2", updated: 2 }, { id: "p2", name: "B", updated: 1 }];
  assert.deepEqual(mergeMeta("projects", a, b).map((p) => p.name).sort(), ["A2", "B"]);
});

/* ---------------------------------------------------------------- books */
test("FreeBooks highlights become book notes and re-imports only add new ones", () => {
  const hs = [
    { id: "AbC123xyz", bookId: "b1", ch: 2, start: 10, text: "Second\nline", chTitle: "Two", created: 2 },
    { id: "h0", bookId: "b1", ch: 1, start: 5, text: "First ^ one", note: "my thought", created: 1 },
    { id: "h9", bookId: "b2", ch: 0, start: 0, text: "  ", created: 3 },
  ];
  assert.equal(hlBlockId("AbC 123!"), "hl-abc123");
  assert.equal(hlLine(hs[0]), "- Second line — *Two* ^hl-abc123xyz");
  assert.match(hlLine(hs[1]), /ˆ one \^hl-h0\n {2}- 💬 my thought$/);
  assert.deepEqual(booksWithHighlights(hs).map((b) => [b.bookId, b.count]), [["b1", 2]]);
  const body = bookNoteBody({ title: "T", author: "Ann", status: "reading" }, hs.slice(0, 2), { pct: 0.42, date: "2026-12-04" });
  assert.match(body, /by Ann · 42% read · Reading/);
  assert.ok(body.indexOf("^hl-h0") < body.indexOf("^hl-abc123xyz"), "sorted by chapter");
  assert.equal(newHighlights(body, hs).length, 0);
  const edited = body.replace("## My notes\n- ", "## My notes\n- I loved it");
  const more = [...hs, { id: "h5", bookId: "b1", ch: 3, start: 0, text: "Third", created: 5 }];
  const r = appendHighlights(edited, more);
  assert.equal(r.added, 1);
  assert.match(r.body, /\^hl-abc123xyz\n- Third \^hl-h5\n\n## My notes\n- I loved it/);
  assert.equal(appendHighlights(r.body, more).added, 0);
  const noHead = appendHighlights("just text", more);
  assert.match(noHead.body, /## Highlights\n- First/);
  const empty = bookNoteBody({ title: "E" }, []);
  assert.match(appendHighlights(empty, [{ id: "z1", text: "New", bookId: "b" }]).body, /## Highlights\n- New \^hl-z1\n\n## My notes/);
});

/* ------------------------------------------------------ code highlighting */
test("highlighter covers the top languages without breaking escaping", () => {
  for (const [lang, code, re] of [["js", "const a = 1; // hi", /hl-/], ["python", "def f(x):\n  return 'a'", /hl-/], ["ts", "let x: number = 2", /hl-/], ["java", "public class A {}", /hl-/],
    ["c", "int main() { return 0; }", /hl-/], ["cpp", "#include <x>", /&lt;x&gt;/], ["csharp", "var s = \"<b>\";", /&lt;b&gt;/], ["go", "func main() {}", /hl-/], ["rust", "fn main() {}", /hl-/], ["sql", "SELECT * FROM t", /hl-/], ["html", "<a href='x'>", /&lt;/], ["bash", "echo $HOME", /hl-/]]) {
    const out = highlight(code, lang);
    assert.match(out, re, lang);
    assert.doesNotMatch(out, /<(?!\/?span)/, lang + " leaves no raw tags");
  }
});
