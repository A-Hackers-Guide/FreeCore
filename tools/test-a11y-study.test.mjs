// Accessibility pass over the study features (WCAG 2.2 AA). DOM tests on the fake DOM + source checks for
// things only a browser shows (those were also checked in headless Edge with the accessibility tree).
//   node --test tools/test-a11y-study.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { installFakeDom } from "./fake-dom.mjs";

installFakeDom({ url: "http://localhost:8420/FreeCore/FreeTools/" });
const src = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const key = (k) => { let stopped = false, prevented = false; return { key: k, preventDefault() { prevented = true; }, stopPropagation() { stopped = true; }, get prevented() { return prevented; }, get stopped() { return stopped; } }; };

test("FreeTools radio group (citation source type): one Tab stop, arrow keys move and select", async () => {
  const { seg } = await import("../FreeTools/ui.js");
  let got = null;
  const g = seg([["book", "Book"], ["website", "Website"], ["article", "Article"]], "book", (v) => { got = v; }, "Source type");
  const bs = [...g.children];
  assert.equal(g.getAttribute("role"), "radiogroup");
  assert.deepEqual(bs.map((b) => b.getAttribute("aria-checked")), ["true", "false", "false"]);
  assert.deepEqual(bs.map((b) => b.tabIndex), [0, -1, -1], "roving tabindex");
  bs[0].focus();
  const e = key("ArrowRight"); e.target = bs[0]; g.dispatchEvent({ type: "keydown", ...e, preventDefault: e.preventDefault, stopPropagation: e.stopPropagation });
  assert.equal(got, "website");
  assert.deepEqual(bs.map((b) => b.tabIndex), [-1, 0, -1]);
  assert.equal(document.activeElement, bs[1]);
  g.dispatchEvent({ type: "keydown", key: "ArrowLeft", preventDefault() {}, stopPropagation() {} });
  g.dispatchEvent({ type: "keydown", key: "ArrowLeft", preventDefault() {}, stopPropagation() {} });
  assert.equal(got, "article", "wraps around");
  g.dispatchEvent({ type: "keydown", key: "Home", preventDefault() {}, stopPropagation() {} });
  assert.equal(got, "book");
});

test("toggles keep a fixed name and use aria-pressed (no name swap that would double-announce)", () => {
  const notes = src("FreeNotes/study.js");
  assert.ok(/hideBtn[^;]*"aria-pressed": "false"/.test(notes) && !/textContent = hideOn \?/.test(notes), "Hide answers keeps its label");
  assert.ok(!/listenBtn = h\([^)]*aria-pressed/.test(notes), "Listen/Pause/Resume changes its name, so it has no aria-pressed");
  const read = src("FreeArithmetic/ui/voiceread.js");
  assert.ok(!/textContent = on \?/.test(read), "Read question aloud keeps its label");
});

test("progress and status text is announced politely and throttled", () => {
  const scan = src("FreeBooks/scan.js");
  assert.ok(/progPct = h\("span", \{ "aria-hidden": "true" \}\)/.test(scan), "OCR percentage is outside the live text");
  assert.ok(/4000 - \(Date\.now\(\) - spokeAt\)/.test(scan), "camera hints are spoken at most every 4 s");
  const mix = src("FreeMusic/studymix.js");
  assert.ok(/>= 20000/.test(mix) && /role: "status", "aria-live": "polite"/.test(mix), "Study Mix sentence: polite, at most every 20 s");
  const tfp = src("FreePhotos/textfromphoto.js");
  assert.ok(!/h\("div\.stack\.tfp", \{ "aria-live"/.test(tfp), "the text-from-photo body is not itself a live region");
});

test("falling words: calm mode (reduced motion) stops the fall", () => {
  const ui = src("FreeGames/lib/flashui.js");
  assert.ok(/let calm = reducedMotion\(\)/.test(ui));
  assert.ok(/L\.fallTick\(s, calm \? 0 : dt\)/.test(ui), "no time passes in calm mode");
  assert.ok(/if \(!calm\) L\.fallWrongTap/.test(ui), "a wrong tap cannot push the card down in calm mode");
});

test("flashcard review and quiz: focus follows the screen, answers are not colour-only", () => {
  const f = src("FreeBooks/flash.js");
  assert.ok(/focusHeading\(\)/.test(f) && /focusEl\(stage\.querySelector\("#sd-next"\)\)/.test(f));
  assert.ok(/\(correct answer\)/.test(f) && /aria-disabled/.test(f));
  assert.ok(/sd-opt\.right::after/.test(src("FreeBooks/style.css")));
});
