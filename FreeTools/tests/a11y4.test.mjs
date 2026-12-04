import test from "node:test";
import assert from "node:assert/strict";
import { adjustToContrast, fixPair, checkAlt, scanTags, lintHTML, plainCheck, PLAIN, boldSplit, chunkParagraphs } from "../lib/a11y4.js";
import { contrast, parseColor } from "../lib/color.js";

test("contrast fixer finds passing colours", () => {
  const ok = adjustToContrast("#000000", "#ffffff");
  assert.equal(ok.changed, false);
  const r = adjustToContrast("#7f9fbf", "#ffffff", 4.5);
  assert.equal(r.changed, true);
  assert.ok(r.ratio >= 4.5);
  assert.ok(contrast(parseColor(r.color), parseColor("#ffffff")) >= 4.5);
  assert.equal(r.dir, "darker");
  const dark = adjustToContrast("#555555", "#111111", 7);
  assert.equal(dark.dir, "lighter");
  assert.ok(dark.ratio >= 7);
  const p = fixPair("#888", "#999");
  assert.ok(p.text.ratio >= 4.5 && p.background.ratio >= 4.5);
  assert.throws(() => adjustToContrast("nope", "#fff"));
});

test("alt text checks", () => {
  const lv = (a, o) => checkAlt(a, o).map((x) => x.level);
  assert.deepEqual(lv(""), ["error"]);
  assert.ok(lv("IMG_2041.jpg").includes("error"));
  assert.ok(lv("image").includes("error"));
  assert.ok(lv("Image of a dog catching a frisbee").includes("warn"));
  assert.deepEqual(lv("Golden retriever catching a red frisbee in a park"), ["ok"]);
  assert.deepEqual(lv("", { decorative: true }), ["ok"]);
  assert.deepEqual(lv("swirl", { decorative: true }), ["warn"]);
  assert.ok(lv("x".repeat(200)).includes("warn"));
  assert.ok(lv("Sales up 20%", { context: "sales up 20%" }).includes("warn"));
});

test("tag scanner", () => {
  const t = scanTags('<a href="/x" target=_blank>Hi</a><img alt src=a.png/>');
  assert.deepEqual(t.map((x) => [x.name, x.close]), [["a", false], ["a", true], ["img", false]]);
  assert.deepEqual(t[0].attrs, { href: "/x", target: "_blank" });
  assert.equal(t[2].attrs.alt, "");
});

test("HTML accessibility lint", () => {
  const html = `<html><head><meta name="viewport" content="width=device-width, user-scalable=no"></head><body>
<h1>Title</h1>
<h3>Skipped</h3>
<img src="cat.jpg">
<img src="d.png" alt="IMG_0001.png">
<a href="/more">click here</a>
<a href="/x"></a>
<button></button>
<input type="text" name="email" placeholder="Email">
<label for="n">Name</label><input id="n">
<label>Phone <input name="phone"></label>
<div onclick="go()">Go</div>
<span id="dup"></span><span id="dup"></span>
<div tabindex="3"></div>
<table><tr><td>1</td></tr></table>
<iframe src="x"></iframe>
</body></html>`;
  const i = lintHTML(html), has = (re, level) => i.some((x) => re.test(x.msg) && (!level || x.level === level));
  assert.ok(has(/lang attribute/, "error"));
  assert.ok(has(/no <title>/, "error"));
  assert.ok(has(/blocks zooming/, "error"));
  assert.ok(has(/h1 to h3/, "warn"));
  assert.ok(has(/cat\.jpg"> has no alt/, "error"));
  assert.ok(has(/file name/));
  assert.ok(has(/"click here"/, "warn"));
  assert.ok(has(/Link has no text/, "error"));
  assert.ok(has(/Button has no accessible name/, "error"));
  assert.ok(has(/name="email"> has no label/, "error"));
  assert.ok(!has(/name="phone"> has no label/));
  assert.ok(!i.some((x) => /<input> has no label/.test(x.msg)));
  assert.ok(has(/Clickable <div>/));
  assert.ok(has(/Duplicate id="dup"/, "error"));
  assert.ok(has(/tabindex="3"/));
  assert.ok(has(/Table without <th>/));
  assert.ok(has(/<iframe> needs a title/));
  assert.ok(has(/No <main>/));
  assert.equal(lintHTML('<p>Hello <a href="/about">About us</a></p>').length, 0);
});

test("plain language", () => {
  const h = plainCheck("In order to utilize the system, users must commence the process. The form was submitted by the manager.");
  const words = h.filter((x) => x.kind === "word").map((x) => [x.text.toLowerCase(), x.suggestion]);
  assert.deepEqual(words, [["in order to", "to"], ["utilize", "use"], ["commence", "start"]]);
  assert.ok(h.some((x) => x.kind === "passive" && x.text === "was submitted"));
  assert.ok(plainCheck(Array(30).fill("word").join(" ") + ".").some((x) => x.kind === "long"));
  assert.ok(Object.keys(PLAIN).length > 80);
});

test("dyslexia helpers", () => {
  assert.deepEqual(boldSplit("reading"), ["read", "ing"]);
  assert.deepEqual(boldSplit("a"), ["a", ""]);
  assert.deepEqual(boldSplit("cat"), ["c", "at"]);
  assert.deepEqual(boldSplit("\"Hello,"), ["\"Hel", "lo,"]);
  assert.deepEqual(chunkParagraphs("One. Two. Three. Four.\n\nFive.", 2), ["One. Two.", "Three. Four.", "Five."]);
});
