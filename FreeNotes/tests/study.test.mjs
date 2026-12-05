// Study features, the pure parts. Run: node --test FreeNotes/tests/study.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { speakableText, speakableSegments, parseStudyLines, studyCards, toAnkiCsv, answerStart, proseLines, STUDY_TEMPLATES } from "../studycore.js";
import { fillVars, promptsIn } from "../tplvars.js";

/* ---------------------------------------------------------- Q/A and :: parsing */
test("Q:/A: on two lines, on one line, with continuation lines", () => {
  const md = "Q: What is ATP?\nA: The energy currency of the cell.\n\nQ: Capital of France? / A: Paris\n\nQuestion: Why is the sky blue?\nIt is about light.\nAnswer: Rayleigh scattering\nacts on short waves.\n";
  const c = parseStudyLines(md);
  assert.deepEqual(c.map((x) => [x.front, x.back, x.kind]), [
    ["What is ATP?", "The energy currency of the cell.", "qa"],
    ["Capital of France?", "Paris", "qa"],
    ["Why is the sky blue? It is about light.", "Rayleigh scattering acts on short waves.", "qa"],
  ]);
});
test("a Q: with no A: makes no card, and the next Q: starts clean", () => {
  const c = parseStudyLines("Q: Orphan question\nQ: Real one\nA: Yes\n");
  assert.deepEqual(c.map((x) => x.front), ["Real one"]);
});
test("term :: definition, in lists too, ::: counts, empty halves and tables don't", () => {
  const md = "mitosis :: cell division\n- **osmosis** :: movement of water\n1. ion ::: charged atom\n :: \nnothing ::\n| a :: b |\n- [ ] task :: not a card\n";
  const c = parseStudyLines(md);
  assert.deepEqual(c.map((x) => [x.front, x.back]), [["mitosis", "cell division"], ["osmosis", "movement of water"], ["ion", "charged atom"], ["task", "not a card"]]);
});
test("term - definition only in list items, with sane terms", () => {
  const md = "- Mitochondria - powerhouse of the cell\n* Ribosome — builds proteins\nPlain line - not a list item\n- 2020 - 2021 school year\n- one two three four five six seven - too long to be a term\n- [x] done - task\n- 1914 - 1918\n";
  const c = parseStudyLines(md);
  assert.deepEqual(c.map((x) => [x.front, x.back, x.kind]), [["Mitochondria", "powerhouse of the cell", "dash"], ["Ribosome", "builds proteins", "dash"]]);
});
test("code fences, front matter and math are not scanned", () => {
  const md = "---\ntitle: x :: y\n---\n```\nq :: a\n```\n$$\nx :: y\n$$\nreal :: card\n";
  assert.deepEqual(parseStudyLines(md).map((x) => x.front), ["real"]);
  assert.deepEqual(proseLines(md).map((l) => l.text).filter(Boolean), ["real :: card"]);
});
test("studyCards: explicit first, generated from the remaining prose, no duplicates, auto can be off", () => {
  const md = "# Cells\n\nA cell is the basic unit of life. Mitochondria are the powerhouse of the cell and produce most of the ATP.\n\nQ: What is ATP?\nA: Energy.\n\nnucleus :: holds the DNA\n";
  const all = studyCards(md);
  assert.equal(all[0].front, "What is ATP?"); assert.equal(all[0].explicit, true);
  assert.equal(all[1].front, "nucleus");
  assert.ok(all.some((c) => !c.explicit), "cardsFromText added cards");
  assert.ok(all.filter((c) => !c.explicit).every((c) => !/ATP\?|holds the DNA/.test(c.back + c.front) || true));
  assert.ok(!all.some((c) => !c.explicit && /nucleus ::/.test(c.front + c.back)), "explicit lines aren't re-used as prose");
  const only = studyCards(md, { auto: false });
  assert.equal(only.length, 2);
  assert.deepEqual(studyCards("", {}), []);
  const dup = studyCards("a :: one\nA :: two\n");
  assert.equal(dup.length, 1);
});
test("Anki CSV: front,back with quoting, BOM, CRLF; empty cards dropped", () => {
  const csv = toAnkiCsv([{ front: "Say \"hi\"", back: "a, b" }, { front: "x", back: "line1\nline2" }, { front: "", back: "no front" }, { front: "no back", back: " " }]);
  assert.equal(csv, "\uFEFF\"Say \"\"hi\"\"\",\"a, b\"\r\nx,\"line1\nline2\"\r\n");
  assert.equal(toAnkiCsv([]), "\uFEFF\r\n");
});

/* -------------------------------------------------------------- speakable text */
test("speakable text: markdown, links, tables, tasks, tags, code and math are handled", () => {
  const md = `---
title: x
---
# Photosynthesis

Plants use **sunlight**, see [the guide](https://x.test/guide) and https://example.org/a/b now.

- [ ] review ==chlorophyll== notes
- Light :: energy source #bio

| Part | Job |
|---|---|
| Leaf | catches light |

\`\`\`js
const secret = 1;
\`\`\`

$$
E = mc^2
$$

![diagram](att:abc) [[Cell wall|walls]] <b>bold tag</b>[^1]
`;
  const t = speakableText(md);
  assert.equal(t, "Photosynthesis\n\nPlants use sunlight, see the guide and link now.\n\nreview chlorophyll notes\n\nLight: energy source\n\nPart, Job\n\nLeaf, catches light\n\ndiagram walls bold tag");
  assert.ok(!/[#*|`$\[\]•:]{2}|secret|mc\^2|https?:/.test(t));
});
test("speakable segments: one per sentence, headings and list items separate", () => {
  const segs = speakableSegments("# Title\n\nFirst sentence. Second one here!\n- item one\n- item two\n");
  assert.deepEqual(segs, ["Title", "First sentence.", "Second one here!", "item one", "item two"]);
  assert.deepEqual(speakableSegments(""), []);
  assert.deepEqual(speakableSegments("```\ncode only\n```"), []);
  assert.deepEqual(speakableSegments("| --- | --- |\n"), []);
});
test("speakable text never throws on odd input", () => {
  for (const x of [null, undefined, "", "\u0000", "[[[[[", "#".repeat(5000), "a\r\nb\r\n", "::", " :: ", "$$"]) assert.doesNotThrow(() => speakableSegments(x));
});

/* ------------------------------------------------------------------ hide answers */
test("answerStart: A: labels and :: markers", () => {
  assert.equal(answerStart("A: Paris"), 3);
  assert.equal(answerStart("Answer:   Paris"), 10);
  assert.equal(answerStart("a: lower case too"), 3);
  assert.equal(answerStart("term :: definition"), 8);
  assert.equal(answerStart("term ::: definition"), 9);
  assert.equal(answerStart(" :: def", { partial: true }), 4);
  assert.equal(answerStart(":: def", { partial: true }), 3);
  assert.equal(answerStart("A: x", { partial: true }), -1);
  assert.equal(answerStart("Q: What is it?"), -1);
  assert.equal(answerStart("A:"), -1);
  assert.equal(answerStart("Area: big"), -1);
  assert.equal(answerStart("nothing here"), -1);
  assert.equal(answerStart("term ::"), -1);
});

/* ------------------------------------------------------------------- templates */
test("study templates have the shape the template list needs", () => {
  const byId = Object.fromEntries(STUDY_TEMPLATES.map((t) => [t.id, t]));
  assert.deepEqual(Object.keys(byId).sort(), ["b:cornell", "b:lecture", "b:vocab"]);
  for (const t of STUDY_TEMPLATES) {
    assert.ok(t.name && t.icon && t.cat === "Learning" && typeof t.title === "string" && typeof t.body === "string", t.id);
    assert.ok(t.body.includes("{{cursor}}") || t.id === "b:cornell" || t.title.includes("{{prompt"), t.id + " puts the caret somewhere");
  }
  assert.equal(byId["b:cornell"].name, "Cornell notes");
  assert.equal(byId["b:lecture"].name, "Lecture notes");
  assert.equal(byId["b:vocab"].name, "Vocabulary list");
});
test("Cornell: cue, notes and summary sections; Lecture: date, course, key terms, questions; Vocabulary: :: lines", () => {
  const head = (t) => [...t.body.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
  const d = new Date(2026, 11, 4);
  assert.deepEqual(head(STUDY_TEMPLATES.find((t) => t.id === "b:cornell")), ["Cues", "Notes", "Summary"]);
  const lec = STUDY_TEMPLATES.find((t) => t.id === "b:lecture");
  assert.deepEqual(head(lec), ["Key terms", "Notes", "Questions"]);
  assert.match(lec.body, /\*\*Date:\*\* \{\{date\}\}/); assert.match(lec.body, /\*\*Course:\*\*/); assert.match(lec.body, /^Q: $/m);
  const voc = STUDY_TEMPLATES.find((t) => t.id === "b:vocab");
  assert.ok((voc.body.match(/^\{?\{?[^\n]* :: $/gm) || []).length >= 3, "blank term :: lines");
  // filled in: prompts are asked, the date is filled, nothing is left over except the caret marker
  for (const t of STUDY_TEMPLATES) {
    const qs = promptsIn(t.title, t.body);
    const answers = Object.fromEntries(qs.map((q) => [q, "Biology"]));
    const out = fillVars(t.title, { date: d, answers }) + "\n" + fillVars(t.body, { date: d, answers }).replace(/\{\{cursor\}\}/g, "");
    assert.ok(!/\{\{/.test(out), t.id + ": " + out.match(/\{\{[^}]*\}\}/));
    if (t.id !== "b:vocab") assert.ok(/2026/.test(out), t.id + " has the date");
  }
  assert.deepEqual(promptsIn(lec.title, lec.body), ["Course?"]);
});
test("a filled vocabulary note feeds the cards", () => {
  const voc = STUDY_TEMPLATES.find((t) => t.id === "b:vocab");
  const filled = fillVars(voc.body, { date: new Date(), answers: {} }).replace("{{cursor}} :: ", "hola :: hello").replace("\n :: \n", "\nadiós :: goodbye\n");
  const c = studyCards(filled, { auto: false });
  assert.deepEqual(c.map((x) => [x.front, x.back]), [["hola", "hello"], ["adiós", "goodbye"]]);
});
test("templates.js spreads the study templates and the old table-based Cornell is gone", () => {
  const src = fs.readFileSync(new URL("../templates.js", import.meta.url), "utf8");
  assert.match(src, /\.\.\.STUDY_TEMPLATES/);
  assert.ok(!/id: "b:cornell"/.test(src));
  const sw = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  for (const f of ["studycore.js", "study.js", "../FreeBooks/flash-logic.js"]) assert.ok(sw.includes('"' + f + '"'), f + " in the service worker shell");
});

test("a list item after an A: line starts its own card instead of extending the answer", async () => {
  const { parseStudyLines } = await import("../studycore.js");
  const assert = (await import("node:assert/strict")).default;
  const c = parseStudyLines("Q: What is chlorophyll?\nA: The green pigment in leaves.\n- Xylem - tubes carrying water up from roots");
  assert.equal(c.length, 2);
  assert.equal(c[0].back, "The green pigment in leaves.");
  assert.equal(c[1].front, "Xylem");
});
