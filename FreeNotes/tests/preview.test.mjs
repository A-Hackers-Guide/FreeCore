// Note-list previews: plain text, no markdown, cut at a word boundary. Run: node --test FreeNotes/tests/preview.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { previewText } from "../md.js";

// snippet() lives in ui.js, which needs a DOM; the same word-boundary rule is checked on the real file in the browser run.
test("headings, bullets, table pipes, emphasis, links and checkboxes become plain words", () => {
  const md = "# Plan\n\n- [ ] **Buy** milk\n- [x] call [Ann](https://x.test)\n\n| Type | Qty |\n|---|---|\n| Apple | 3 |\n\n* write *notes*\n";
  const t = previewText(md);
  assert.equal(t, "Plan Buy milk call Ann Type · Qty Apple · 3 write notes");
  assert.ok(!/[#|*\[\]•]/.test(t));
});
test("empty and weird input", () => {
  assert.equal(previewText(""), "");
  assert.equal(previewText(null), "");
  assert.equal(previewText("| | |\n|--|--|"), "");
});
