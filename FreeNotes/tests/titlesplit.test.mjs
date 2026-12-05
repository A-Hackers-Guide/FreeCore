// The note title is a one-line <input>: line breaks put into it (Shift+Enter, a
// multi-line paste, a keyboard / dictation that inserts "\n") used to be dropped,
// running "Title⏎body text" together in the title. They now split there.
//   node --test FreeNotes/tests/titlesplit.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { splitTitleInput } from "../titlecore.js";

test("text without a line break is left to the input", () => {
  assert.equal(splitTitleInput("Tit", 3, 3, "le"), null);
  assert.equal(splitTitleInput("", 0, 0, ""), null);
});

test("typing Title then a line break then body text", () => {
  const r = splitTitleInput("Title", 5, 5, "\nbody text", "");
  assert.deepEqual(r, { title: "Title", body: "body text", caret: 9 });
});

test("Shift+Enter at the end leaves the body alone and puts the caret at its start", () => {
  assert.deepEqual(splitTitleInput("Groceries", 9, 9, "\n", "milk\neggs"), { title: "Groceries", body: "milk\neggs", caret: 0 });
});

test("Shift+Enter mid-title moves the tail to the start of the body", () => {
  assert.deepEqual(splitTitleInput("Trip notes Day 1", 10, 10, "\n", "Flew out."), { title: "Trip notes", body: " Day 1\nFlew out.", caret: 0 });
});

test("multi-line paste: first line title, rest leads the body, caret after the pasted text", () => {
  const r = splitTitleInput("", 0, 0, "Pasted title\r\nline two\r\nline three", "old body");
  assert.deepEqual(r, { title: "Pasted title", body: "line two\nline three\nold body", caret: 19 });
  // replacing a selection keeps what was before and after it
  const s = splitTitleInput("A [x] B", 2, 5, "one\ntwo", "");
  assert.deepEqual(s, { title: "A one", body: "two B", caret: 3 });
});

test("the editor wires it to the title and still moves Enter to the body", () => {
  const src = readFileSync(new URL("../editor.js", import.meta.url), "utf8");
  assert.match(src, /import \{ splitTitleInput \} from "\.\/titlecore\.js"/);
  for (const ev of ["keydown", "beforeinput", "paste", "drop"]) assert.ok(src.includes(`title.addEventListener("${ev}"`), ev);
  assert.match(src, /insertLineBreak/);
  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  assert.ok(sw.includes('"titlecore.js"'), "titlecore.js is precached for offline use");
});
