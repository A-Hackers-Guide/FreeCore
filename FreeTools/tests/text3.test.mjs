import test from "node:test";
import assert from "node:assert/strict";
import {
  lineOp, wordFreq, words, syllables, readability, fleschLabel, sentences, toMorse, fromMorse, morseTiming, looksLikeMorse,
  toNato, natoString, fromNato, toBraille, fromBraille, fancy, FANCY, inspectChar, inspect, utf8Bytes, utf16Units, category, isInvisible,
  cleanInvisible, parseCells, renderTable, markdownToRows, isMarkdownTable, htmlToMarkdown, decodeEntities, cleanText,
} from "../lib/text3.js";

test("line operations", () => {
  assert.equal(lineOp("b\na\nC", "sort"), "a\nb\nC");
  assert.equal(lineOp("b\na\nC", "sortDesc"), "C\nb\na");
  assert.equal(lineOp("item10\nitem2\nitem1", "natural"), "item1\nitem2\nitem10");
  assert.equal(lineOp("10 x\n9 y\nz\n-1 w", "numeric"), "-1 w\n9 y\n10 x\nz");
  assert.equal(lineOp("ccc\na\nbb", "length"), "a\nbb\nccc");
  assert.equal(lineOp("a\nb\nc", "reverse"), "c\nb\na");
  assert.equal(lineOp("a\nA\nb\na", "dedupe"), "a\nb");
  assert.equal(lineOp("a\nA\nb\na", "dedupe", { icase: false }), "a\nA\nb");
  assert.equal(lineOp(" a \n\n  b", "trim"), "a\n\nb");
  assert.equal(lineOp("a\n\n \nb", "removeEmpty"), "a\nb");
  assert.equal(lineOp("a\nb", "number"), "1. a\n2. b");
  assert.equal(lineOp("1. a\n2) b", "unnumber"), "a\nb");
  assert.equal(lineOp("apple\nbanana\ncherry", "keep", { arg: "an" }), "banana");
  assert.equal(lineOp("apple\nbanana\ncherry", "remove", { arg: "^c", regex: true }), "apple\nbanana");
  assert.equal(lineOp("a\nb", "prefix", { arg: "<", suffix: ">" }), "<a>\n<b>");
  assert.equal(lineOp("a\nb\n\nc", "join", { sep: ", " }), "a, b, c");
  assert.equal(lineOp("a\nb", "join", { sep: ",", arg: "'", suffix: "'" }), "'a','b'");
  assert.equal(lineOp("a, b,c", "split", { sep: "," }), "a\nb\nc");
  assert.equal(lineOp("'a','b'", "split", { sep: ",", arg: "'", suffix: "'" }), "a\nb");
  let i = 0; const seq = [0.1, 0.9, 0.5];
  const sh = lineOp("1\n2\n3\n4", "shuffle", { rand: () => seq[i++ % 3] });
  assert.deepEqual(sh.split("\n").sort(), ["1", "2", "3", "4"]);
});

test("word frequency", () => {
  assert.deepEqual(words("Don’t stop, don't!"), ["don't", "stop", "don't"]);
  const f = wordFreq("The cat and the hat. The cat sat.");
  assert.deepEqual(f[0], ["cat", 2]);
  assert.ok(!f.some(([w]) => w === "the"));
  const all = wordFreq("The cat and the hat.", { hideStop: false });
  assert.deepEqual(all[0], ["the", 2]);
  const bi = wordFreq("big red dog big red cat", { n: 2, hideStop: false });
  assert.deepEqual(bi[0], ["big red", 2]);
});

test("syllables and readability", () => {
  assert.deepEqual(["cat", "table", "beautiful", "readability", "make", "jumped", "the", "simple"].map(syllables), [1, 2, 3, 5, 1, 1, 1, 2]);
  const r = readability("The cat sat on the mat.");
  assert.equal(r.words, 6); assert.equal(r.sentences, 1); assert.equal(r.syllables, 6);
  // FRE = 206.835 - 1.015*6 - 84.6*1 = 116.145 ; FK = 0.39*6 + 11.8 - 15.59 = -1.45
  assert.ok(Math.abs(r.fleschRE - 116.1) < 0.11);
  assert.ok(Math.abs(r.fkGrade - -1.45) < 0.11);
  assert.equal(sentences("One. Two! Three?").length, 3);
  const hard = readability("Unquestionably, the administrative organisation demonstrated considerable institutional inefficiency.");
  assert.ok(hard.fleschRE < 10 && hard.fkGrade > 15 && hard.complex >= 5);
  assert.equal(readability("   "), null);
  assert.match(fleschLabel(65), /Plain/);
});

test("morse", () => {
  assert.equal(toMorse("SOS"), "... --- ...");
  assert.equal(toMorse("Hi there"), ".... .. / - .... . .-. .");
  assert.equal(fromMorse("... --- ..."), "SOS");
  assert.equal(fromMorse(".... .. / - .... . .-. ."), "HI THERE");
  assert.equal(fromMorse(toMorse("Hello, World 123?")), "HELLO, WORLD 123?");
  assert.ok(looksLikeMorse("... ---")); assert.ok(!looksLikeMorse("abc"));
  // PARIS = 50 units → 1 word per minute at wpm; "E" = one dot of 1.2/wpm s
  const t = morseTiming(".", 20);
  assert.equal(t.length, 1); assert.ok(Math.abs(t[0].dur - 0.06) < 1e-9);
  const paris = morseTiming(toMorse("PARIS"), 10);
  const units = paris.reduce((a, x) => a + x.dur, 0) / (1.2 / 10);
  assert.ok(Math.abs(units - 43) < 1e-9); // 50 minus the trailing 7-unit word gap
});

test("nato", () => {
  assert.equal(natoString("Hi 39"), "Hotel India / Three Nine");
  assert.equal(natoString("39", { icao: true }), "Tree Niner");
  assert.equal(toNato("é")[0].word, "Echo");
  assert.equal(fromNato("Hotel India / Tree Niner"), "HI 39");
  assert.equal(fromNato("alpha x-ray whisky"), "AXW");
});

test("braille", () => {
  assert.equal(toBraille("Hello 12"), "⠠⠓⠑⠇⠇⠕ ⠼⠁⠃");
  assert.equal(toBraille("abc"), "⠁⠃⠉");
  assert.equal(toBraille("NASA"), "⠠⠠⠝⠁⠎⠁");
  assert.equal(toBraille("3b"), "⠼⠉⠰⠃");
  assert.equal(toBraille("1.5"), "⠼⠁⠲⠑");
  assert.equal(toBraille("wxyz"), "⠺⠭⠽⠵");
  for (const s of ["Hello 12", "NASA 3b, ok?", "it's 1.5 (yes)!", "Zebra-crossing"]) assert.equal(fromBraille(toBraille(s)), s);
});

test("fancy text", () => {
  assert.equal(fancy("bold", "Ab1"), "𝐀𝐛𝟏");
  assert.equal(fancy("italic", "ah"), "𝑎ℎ");
  assert.equal(fancy("script", "ABe"), "𝒜ℬℯ");
  assert.equal(fancy("fraktur", "CHz"), "ℭℌ𝔷");
  assert.equal(fancy("doubleStruck", "CNa1"), "ℂℕ𝕒𝟙");
  assert.equal(fancy("mono", "x0"), "𝚡𝟶");
  assert.equal(fancy("circled", "a1"), "ⓐ①");
  assert.equal(fancy("fullwidth", "A !"), "Ａ　！");
  assert.equal(fancy("smallCaps", "abc"), "ᴀʙᴄ");
  assert.equal(fancy("upsideDown", "Hello!"), "¡ollǝH");
  assert.equal(fancy("strike", "ab"), "a̶b̶");
  assert.ok(FANCY.length >= 20);
  for (const [id, , f] of FANCY) assert.equal(typeof f("Test 12"), "string", id);
});

test("unicode inspector", () => {
  assert.deepEqual(utf8Bytes("é"), [0xc3, 0xa9]);
  assert.deepEqual(utf8Bytes("😀"), [0xf0, 0x9f, 0x98, 0x80]);
  assert.deepEqual(utf16Units("😀"), [0xd83d, 0xde00]);
  const e = inspectChar("é");
  assert.equal(e.code, "U+00E9"); assert.equal(e.utf8, "C3 A9"); assert.equal(e.html, "&#xE9;"); assert.equal(e.js, "\\u00E9"); assert.equal(e.cat, "Ll");
  assert.equal(inspectChar("😀").js, "\\u{1F600}");
  assert.equal(category("A").code, "Lu"); assert.equal(category("5").code, "Nd"); assert.equal(category("​").code, "Cf");
  assert.ok(isInvisible(0x200b)); assert.ok(isInvisible(0xa0)); assert.ok(!isInvisible(0x20)); assert.ok(!isInvisible(0x0a));
  assert.equal(inspect("a😀b").length, 3);
  assert.equal(cleanInvisible("a​b c﻿"), "ab c");
  assert.equal(cleanInvisible("👨‍👩"), "👨‍👩");
  assert.equal(inspectChar("​").name, "ZERO WIDTH SPACE");
});

test("tables", () => {
  assert.deepEqual(parseCells("a\tb\n1\t2"), [["a", "b"], ["1", "2"]]);
  assert.deepEqual(parseCells('x,"y, z"\n1,"a ""q"""'), [["x", "y, z"], ["1", 'a "q"']]);
  assert.deepEqual(parseCells("a;b\n1;2"), [["a", "b"], ["1", "2"]]);
  const rows = [["Name", "Qty"], ["Apple", "3"]];
  assert.equal(renderTable(rows), "| Name  | Qty |\n| ----- | --- |\n| Apple | 3   |");
  assert.equal(renderTable(rows, { align: "right" }), "|  Name | Qty |\n| ----: | --: |\n| Apple |   3 |");
  assert.equal(renderTable(rows, { style: "ascii" }), "+-------+-----+\n| Name  | Qty |\n+-------+-----+\n| Apple | 3   |\n+-------+-----+");
  assert.match(renderTable(rows, { style: "box" }), /^┌───────┬─────┐/);
  assert.equal(renderTable(rows, { style: "html" }), "<table>\n  <thead>\n    <tr><th>Name</th><th>Qty</th></tr>\n  </thead>\n  <tbody>\n    <tr><td>Apple</td><td>3</td></tr>\n  </tbody>\n</table>");
  assert.equal(renderTable(rows, { style: "wiki" }), '{| class="wikitable"\n! Name !! Qty\n|-\n| Apple || 3\n|}');
  assert.match(renderTable([["a_b", "50%"]], { style: "latex", header: false }), /a\\_b & 50\\% \\\\/);
  const md = renderTable([["a|b", "c"], ["1", "2"]]);
  assert.ok(isMarkdownTable(md));
  assert.deepEqual(markdownToRows(md), [["a|b", "c"], ["1", "2"]]);
  assert.deepEqual(parseCells(md), [["a|b", "c"], ["1", "2"]]);
  assert.equal(renderTable([["a,b", "c"]], { style: "csv" }), '"a,b",c');
});

test("HTML to Markdown", () => {
  assert.equal(decodeEntities("&lt;a&gt; &amp; &#65;&#x42; &copy;"), "<a> & AB ©");
  assert.equal(htmlToMarkdown("<h1>Title</h1><h3>Sub</h3>"), "# Title\n\n### Sub");
  assert.equal(htmlToMarkdown("<p>Hello <strong>bold</strong> and <em>it</em> <a href=\"https://x.org\">link</a></p>"), "Hello **bold** and *it* [link](https://x.org)");
  assert.equal(htmlToMarkdown("<ul><li>one</li><li>two<ul><li>sub</li></ul></li></ul>"), "- one\n- two\n  - sub");
  assert.equal(htmlToMarkdown("<ol><li>a<li>b</ol>"), "1. a\n2. b");
  assert.equal(htmlToMarkdown('<pre><code class="language-js">let a = 1;\nlet b = 2;\n</code></pre>'), "```js\nlet a = 1;\nlet b = 2;\n```");
  assert.equal(htmlToMarkdown("<p>Use <code>npm i</code></p>"), "Use `npm i`");
  assert.equal(htmlToMarkdown("<blockquote><p>quote</p></blockquote>"), "> quote");
  assert.equal(htmlToMarkdown("<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>"), "| A   | B   |\n| --- | --- |\n| 1   | 2   |");
  assert.equal(htmlToMarkdown('<img src="a.png" alt="pic">'), "![pic](a.png)");
  assert.equal(htmlToMarkdown("<p>a<br>b</p><hr><script>alert(1)</script><style>p{}</style>"), "a  \nb\n\n---");
  assert.equal(htmlToMarkdown("<p>2 * 3</p>"), "2 \\* 3");
  assert.equal(htmlToMarkdown('<a href="javascript:alert(1)">x</a>'), "x");
});

test("clean up text", () => {
  assert.equal(cleanText("one\ntwo\n\nthree\nfour", { joinLines: true }), "one two\n\nthree four");
  assert.equal(cleanText("exam-\nple text", { joinLines: true }), "example text");
  assert.equal(cleanText("a  b\t\tc", { collapseSpaces: true }), "a b c");
  assert.equal(cleanText(" a \n b ", { trimLines: true }), "a\nb");
  assert.equal(cleanText("a\n\n\n\nb", { blankLines: true }), "a\n\nb");
  assert.equal(cleanText("“Hi” — it’s…", { quotes: true }), '"Hi" - it\'s...');
  assert.equal(cleanText("Café Ñandú straße", { accents: true }), "Cafe Nandu strasse");
  assert.equal(cleanText("<p>A &amp; <b>B</b></p>", { html: true }), "A & B\n");
  assert.equal(cleanText("hi 👍🏽 there 👨‍👩‍👧", { emoji: true }), "hi  there ");
  assert.equal(cleanText("• one\n2. two", { bullets: true }), "one\ntwo");
  assert.equal(cleanText("see https://x.org/a?b now", { urls: true }), "see  now");
  assert.equal(cleanText("a b​c", { oddSpaces: true }), "a bc");
  assert.equal(cleanText("a\nb", { removeLineBreaks: true }), "a b");
  assert.equal(cleanText("naïve ✓", { ascii: true }), "nave ");
});
