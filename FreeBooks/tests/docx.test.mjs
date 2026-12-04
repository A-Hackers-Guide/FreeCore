// node --test FreeBooks/tests/docx.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { docxToChapters, parseStyles, parseRels, parseCore, orderedLists, xmlText } from "../docx.js";

const W = (body) => `<?xml version="1.0"?><w:document xmlns:w="w" xmlns:r="r"><w:body>${body}<w:sectPr><w:pgSz w:w="12240"/></w:sectPr></w:body></w:document>`;
const P = (text, style = "", extra = "") => `<w:p>${style || extra ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${extra}</w:pPr>` : ""}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const STYLES = `<w:styles><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style><w:style w:type="paragraph" w:styleId="Titre"><w:name w:val="Title"/></w:style><w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/></w:style></w:styles>`;
const RELS = `<Relationships><Relationship Id="rId5" Type="http://x/hyperlink" Target="https://example.org/a?b=1&amp;c=2" TargetMode="External"/><Relationship Id="rId7" Type="http://x/image" Target="media/image1.png"/></Relationships>`;

test("entities and style/rel/core parsing", () => {
  assert.equal(xmlText("Tom &amp; Jerry &#8217;s &#x2014; &lt;b&gt;"), "Tom & Jerry ’s — <b>");
  assert.deepEqual(parseStyles(STYLES), { Heading1: "heading 1", Titre: "title", Quote: "quote" });
  const r = parseRels(RELS);
  assert.equal(r.rId5.target, "https://example.org/a?b=1&c=2");
  assert.equal(r.rId5.external, true);
  assert.equal(r.rId7.external, false);
  assert.deepEqual(parseCore(`<cp:coreProperties><dc:title>My Novel</dc:title><dc:creator>Ann Writer</dc:creator><dc:language>en-GB</dc:language></cp:coreProperties>`).title, "My Novel");
});

test("splits chapters at Heading 1 and keeps inline formatting", () => {
  const doc = W([
    P("The Book", "Titre"),
    P("Chapter One", "Heading1"),
    `<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Bold</w:t></w:r><w:r><w:t xml:space="preserve"> and </w:t></w:r><w:r><w:rPr><w:i/><w:b w:val="0"/></w:rPr><w:t>italic</w:t></w:r><w:r><w:br/><w:t>next line</w:t></w:r></w:p>`,
    `<w:p><w:hyperlink r:id="rId5"><w:r><w:t>a link</w:t></w:r></w:hyperlink></w:p>`,
    P("Chapter Two", "Heading1"),
    P("A wise line.", "Quote"),
    `<w:p/>`,
    P("Centered", "", `<w:jc w:val="center"/>`),
  ].join(""));
  const { meta, chapters } = docxToChapters(doc, { styles: STYLES, rels: RELS, fileTitle: "file" });
  assert.equal(meta.title, "The Book");
  assert.equal(chapters.length, 2);
  assert.equal(chapters[0].title, "Chapter One");
  assert.match(chapters[0].html, /<strong>Bold<\/strong> and <em>italic<\/em><br>next line/);
  assert.match(chapters[0].html, /<a href="https:\/\/example\.org\/a\?b=1&amp;c=2">a link<\/a>/);
  assert.match(chapters[1].html, /<blockquote><p>A wise line\.<\/p><\/blockquote>/);
  assert.match(chapters[1].html, /text-align:center/);
  assert.doesNotMatch(chapters.map((c) => c.html).join(""), /pgSz|sectPr/);
});

test("lists, tables, images and deleted text", () => {
  const NUM = `<w:numbering><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl></w:abstractNum><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>`;
  assert.deepEqual(orderedLists(NUM), { 1: true, 2: false });
  const li = (t, id, lvl = 0) => P(t, "", `<w:numPr><w:ilvl w:val="${lvl}"/><w:numId w:val="${id}"/></w:numPr>`);
  const doc = W([
    li("one", 1), li("two", 1), li("two-a", 1, 1), li("three", 1),
    P("between"),
    li("dot", 2),
    `<w:tbl><w:tr><w:tc><w:p><w:r><w:t>A1</w:t></w:r></w:p></w:tc><w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p><w:r><w:t>B1</w:t></w:r></w:p></w:tc></w:tr></w:tbl>`,
    `<w:p><w:r><w:drawing><a:blip r:embed="rId7"/></w:drawing></w:r></w:p>`,
    `<w:p><w:r><w:t>kept</w:t></w:r><w:del w:id="1"><w:r><w:delText>gone</w:delText></w:r></w:del></w:p>`,
  ].join(""));
  const { chapters, media } = docxToChapters(doc, { rels: RELS, numbering: NUM });
  const html = chapters[0].html;
  assert.equal(chapters.length, 1);
  assert.match(html, /<ol><li>\s*one\s*<\/li><li>\s*two\s*<ol><li>\s*two-a\s*<\/li><\/ol>\s*<\/li><li>\s*three/);
  assert.match(html, /<ul><li>\s*dot/);
  assert.match(html, /<table><tr><td>A1<\/td><td colspan="2">B1<\/td><\/tr><\/table>/);
  assert.match(html, /<img src="docx-media:media\/image1\.png"/);
  assert.deepEqual(media, ["media/image1.png"]);
  assert.match(html, /kept/);
  assert.doesNotMatch(html, /gone/);
  // Balanced list tags
  assert.equal((html.match(/<ol>/g) || []).length, (html.match(/<\/ol>/g) || []).length);
  assert.equal((html.match(/<li>/g) || []).length, (html.match(/<\/li>/g) || []).length);
});

test("no headings: one chapter titled from the file; outline levels count as headings", () => {
  const a = docxToChapters(W(P("Just text.")), { fileTitle: "Notes" });
  assert.equal(a.meta.title, "Notes");
  assert.equal(a.chapters.length, 1);
  const b = docxToChapters(W(P("Part A", "", `<w:outlineLvl w:val="0"/>`) + P("x") + P("Part B", "", `<w:outlineLvl w:val="0"/>`) + P("y")));
  assert.deepEqual(b.chapters.map((c) => c.title), ["Part A", "Part B"]);
});
