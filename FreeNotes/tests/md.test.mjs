// Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { render, renderMarkdown as md, extractWikiLinks, extractTags, stripMarkdown, countWords, toggleTask, taskStats, safeUrl, headings, guessTitle, attachmentIds } from "../md.js";

test("headings, paragraphs and line breaks", () => {
  assert.equal(md("# Hello"), '<h1 id="h-hello" data-ln="0">Hello</h1>');
  assert.equal(md("### Three ###"), '<h3 id="h-three" data-ln="0">Three</h3>');
  assert.equal(md("one\ntwo\n\nthree"), "<p>one<br>two</p><p>three</p>");
  assert.equal(md("#notheading"), '<p><a class="tag" data-tag="notheading" href="#/notes?tag=notheading">#notheading</a></p>');
});

test("inline formatting", () => {
  assert.equal(md("**b** *i* _i2_ ~~s~~ ==m== `c`"), "<p><strong>b</strong> <em>i</em> <em>i2</em> <del>s</del> <mark>m</mark> <code>c</code></p>");
  assert.equal(md("***both***"), "<p><strong><em>both</em></strong></p>");
  assert.equal(md("snake_case_word stays"), "<p>snake_case_word stays</p>");
  assert.equal(md("2 * 3 * 4"), "<p>2 * 3 * 4</p>");
  assert.equal(md("\\*not italic\\*"), "<p>*not italic*</p>");
  assert.equal(md("`**not bold**`"), "<p><code>**not bold**</code></p>");
});

test("HTML is escaped and unsafe links neutralised", () => {
  assert.equal(md("<script>alert(1)</script>"), "<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>");
  assert.match(md("[x](javascript:alert(1))"), /href="#"/);
  assert.equal(safeUrl("JaVaScRiPt:alert(1)"), "#");
  assert.equal(safeUrl("https://a.b/c"), "https://a.b/c");
  assert.equal(safeUrl("att:abc"), "att:abc");
  assert.equal(safeUrl("data:text/html;base64,AAAA"), "#");
  assert.match(md('[a"b](https://x.y/"onmouseover=)'), /href="https:\/\/x.y\/&quot;onmouseover="/);
});

test("links, autolinks, images and attachments", () => {
  assert.equal(md("[site](https://example.com)"), '<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">site</a></p>');
  assert.equal(md("go https://example.com/a_b."), '<p>go <a href="https://example.com/a_b" target="_blank" rel="noopener noreferrer">https://example.com/a_b</a>.</p>');
  assert.equal(md("![cat](https://x.y/c.png)"), '<p><img src="https://x.y/c.png" alt="cat" loading="lazy" referrerpolicy="no-referrer"></p>');
  assert.equal(md("![sketch](att:k1)"), '<p><img class="att" data-att="k1" alt="sketch"></p>');
  assert.deepEqual(attachmentIds("![a](att:x1) and ![b](att:y-2) ![a](att:x1)"), ["x1", "y-2"]);
});

test("wiki links resolve or show as missing", () => {
  const r = render("See [[Projects]] and [[Ideas|my ideas]] and [[Projects#Goals]].", { resolveWiki: (t) => (t === "Projects" ? { href: "#/note/p1" } : null) });
  assert.match(r.html, /<a class="wiki" data-wiki="Projects" href="#\/note\/p1">Projects<\/a>/);
  assert.match(r.html, /<a class="wiki missing" data-wiki="Ideas" href="#\/wiki\/Ideas">my ideas<\/a>/);
  assert.match(r.html, /Projects › Goals/);
  assert.deepEqual(r.wikiLinks, ["Projects", "Ideas", "Projects"]);
  assert.deepEqual(extractWikiLinks("[[A]] [[B|b]] `[[C]]` [[A]]\n```\n[[D]]\n```"), ["A", "B"]);
});

test("lists, nesting and ordered start", () => {
  assert.equal(md("- a\n- b"), "<ul><li>a</li><li>b</li></ul>");
  assert.equal(md("3. x\n4. y"), '<ol start="3"><li>x</li><li>y</li></ol>');
  assert.equal(md("- a\n  - a1\n  - a2\n- b"), "<ul><li>a<ul><li>a1</li><li>a2</li></ul></li><li>b</li></ul>");
  assert.equal(md("- a\n\n- b"), "<ul><li><p>a</p></li><li><p>b</p></li></ul>");
  assert.equal(md("para\n- item"), "<p>para</p><ul><li>item</li></ul>");
});

test("task lists know their source line and toggle", () => {
  const src = "# Todo\n- [ ] milk\n- [x] eggs\n  - [ ] nested";
  const html = md(src);
  assert.match(html, /<ul class="tasks"><li class="task-item" data-ln="1">/);
  assert.match(html, /data-ln="2" checked/);
  assert.match(html, /data-ln="3"/);
  assert.equal(toggleTask(src, 1), "# Todo\n- [x] milk\n- [x] eggs\n  - [ ] nested");
  assert.equal(toggleTask(src, 2), "# Todo\n- [ ] milk\n- [ ] eggs\n  - [ ] nested");
  assert.equal(toggleTask(src, 3, true), "# Todo\n- [ ] milk\n- [x] eggs\n  - [x] nested");
  assert.equal(toggleTask(src, 0), src);
  assert.deepEqual(taskStats(src), { total: 3, done: 1 });
});

test("code blocks are escaped and get a copy button", () => {
  const html = md("```js\nconst a = '<b>';\n```");
  assert.match(html, /<button type="button" class="code-copy" data-copy>Copy<\/button>/);
  assert.match(html, /<code class="lang-js"><span class="hl-k">const<\/span> a = <span class="hl-s">&#39;&lt;b&gt;&#39;<\/span>;<\/code>/);
  assert.match(md("~~~\n# not heading\n~~~"), /<code># not heading<\/code>/);
});

test("quotes, callouts and rules", () => {
  assert.equal(md("> quoted\n> more"), "<blockquote><p>quoted<br>more</p></blockquote>");
  assert.match(md("> [!warning] Careful\n> body"), /<div class="callout callout-warning"><div class="callout-title">Careful<\/div><p>body<\/p><\/div>/);
  assert.equal(md("---"), "<hr>");
  assert.equal(md("* * *"), "<hr>");
});

test("tables with alignment and escaped pipes", () => {
  const html = md("| Name | Qty |\n|:-----|----:|\n| a\\|b | 2 |\n| `x|y` | 3 |");
  assert.match(html, /<th style="text-align:left">Name<\/th><th style="text-align:right">Qty<\/th>/);
  assert.match(html, /<td style="text-align:left">a\|b<\/td>/);
  assert.match(html, /<code>x\|y<\/code>/);
});

test("tags, plain text, words, headings, titles", () => {
  assert.deepEqual(extractTags("Hi #work and #Home/kitchen\n# Heading #inhead\nhttps://x.y/#frag `#code`").sort(), ["home/kitchen", "inhead", "work"]);
  assert.equal(stripMarkdown("# Title\n**bold** and [link](http://x) - [ ] task"), "Title\nbold and link - [ ] task");
  assert.equal(stripMarkdown("- [x] done\n- item"), "done\n• item");
  assert.equal(countWords("# Hello world\nThis is **three** more."), 6);
  assert.equal(countWords(""), 0);
  assert.deepEqual(headings("# A\ntext\n## B #"), [{ level: 1, text: "A", ln: 0 }, { level: 2, text: "B", ln: 2 }]);
  assert.equal(guessTitle("\n\n## My *note*\nbody"), "My note");
});
