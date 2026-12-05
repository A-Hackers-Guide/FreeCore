// node --test FreeBooks/tests/scan.test.mjs
// Textbook scanning: text clean-up (hyphenation, running heads and page numbers,
// headings → chapters, two-column reading order, paragraphs across pages) and the
// picture maths (page edge detection on synthetic photos, perspective fix, blur score).
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "../scan-text.js";
import * as I from "../scan-image.js";

/* ------------------------------------------------------ helpers */
// A synthetic OCR line: text at (x, y) with a given height; width from the text length.
let blk = 0;
const L = (text, x, y, { h = 30, w, block = 0, para = 0, stroke } = {}) => ({ text, bbox: { x0: x, y0: y, x1: x + (w ?? text.length * h * 0.5), y1: y + h }, conf: 95, block, para, height: h, stroke, words: text.split(" ").map((t) => ({ text: t, conf: 95, bbox: { x0: x, y0: y, x1: x + 10, y1: y + h } })) });
const pageOf = (lines, width = 1200, height = 1700) => ({ lines, width, height });
const body = (y0, texts, opts = {}) => texts.map((t, i) => L(t, opts.x ?? 100, y0 + i * 44, { w: opts.w ?? 1000, para: opts.para ?? 0, block: opts.block ?? blk, ...opts }));

/* ------------------------------------------------- hyphenation */
test("hyphenated line breaks are joined, real compounds keep their hyphen", () => {
  assert.equal(T.joinHyphen("response to the environ-", "ment and growth"), "response to the environment and growth");
  assert.equal(T.joinHyphen("the self-", "aware reader"), "the self-aware reader");
  assert.equal(T.joinHyphen("a well-", "known fact"), "a well-known fact");
  assert.equal(T.joinHyphen("Smith-", "Jones"), null, "upper-case continuation is a name, not a split word");
  assert.equal(T.joinHyphen("no hyphen", "here"), null);
  assert.equal(T.joinHyphen("photo­", "synthesis"), "photosynthesis", "soft hyphen");
  assert.equal(T.joinHyphen("Français-", "écrit"), "Françaisécrit", "accented letters count as letters");
  // The document's own words decide: "co-operate" seen mid-line stays hyphenated, "cooperate" seen whole gets joined.
  assert.equal(T.joinHyphen("they co-", "operate", new Set(["co-operate"])), "they co-operate");
  assert.equal(T.joinHyphen("they co-", "operate", new Set(["cooperate"])), "they cooperate");
});

/* --------------------------------------- page numbers, running heads */
test("page numbers at the top or bottom are dropped, numbers in the text stay", () => {
  for (const s of ["42", " 42 ", "- 42 -", "Page 42", "xii", "(7)", "p. 3"]) assert.ok(T.PAGE_NUMBER.test(s), s);
  for (const s of ["42 apples", "Chapter 3", "In 1942 the war", "3.2 Cells"]) assert.ok(!T.PAGE_NUMBER.test(s), s);
  const p = pageOf([L("12", 590, 40, { h: 20 }), ...body(200, ["The year 1942 was long.", "It rained."]), L("12", 590, 1640, { h: 20 })]);
  const [out] = T.analyzePages([p]);
  assert.ok(!/^12$/m.test(out.text), out.text);
  assert.match(out.text, /1942/);
  assert.equal(out.removed.length, 2);
});

test("running heads repeated across pages (with changing page numbers) are removed", () => {
  const mk = (n, head, h = 20) => pageOf([L(head.replace("#", n), 100, 40, { h, w: 700 }), ...body(200, [`Text of page ${n} goes here and continues on.`, `More words on page ${n} for good measure.`]), L(String(n), 590, 1640, { h: 20 })]);
  const pages = [mk(10, "CHAPTER 3 THE CELL   #"), mk(11, "# BIOLOGY TODAY"), mk(12, "CHAPTER 3 THE CELL   #"), mk(13, "# BIOLOGY TODAY")];
  const out = T.analyzePages(pages);
  for (const o of out) {
    assert.ok(!/BIOLOGY TODAY|THE CELL/.test(o.text), o.text);
    assert.match(o.text, /Text of page/);
  }
  // A full-size line that appears once is not a running head...
  const once = T.analyzePages([mk(1, "Introduction to cells", 30), pageOf(body(200, ["Something else entirely written here."]))]);
  assert.match(once[0].text, /Introduction to cells/);
  // ...but small print alone at the very top is, even on a single page.
  const single = T.analyzePages([mk(7, "BIOLOGY TODAY")]);
  assert.ok(!/BIOLOGY/.test(single[0].text), single[0].text);
  assert.deepEqual(single[0].removed, ["BIOLOGY TODAY", "7"]);
});

/* ------------------------------------------------------ headings */
test("headings: chapter words, numbered sections, bigger and bolder lines", () => {
  const stats = { bodyHeight: 30, bodyStroke: 3 };
  const lvl = (text, o = {}) => T.headingLevel(L(text, 100, 100, o), stats);
  assert.equal(lvl("Chapter 3"), 1);
  assert.equal(lvl("CHAPTER THREE The Cell"), 1);
  assert.equal(lvl("Unit 4: Forces"), 1);
  assert.equal(lvl("3.2 Cell membranes"), 2);
  assert.equal(lvl("3.2.1 Diffusion"), 3);
  assert.equal(lvl("Photosynthesis", { h: 60 }), 1, "much bigger type");
  assert.equal(lvl("Photosynthesis", { h: 42 }), 2, "bigger type");
  assert.equal(lvl("Key terms", { stroke: 4.5 }), 3, "bold");
  assert.equal(lvl("KEY IDEAS"), 3, "all caps");
  assert.equal(lvl("This is an ordinary sentence of body text that ends."), 0);
  assert.equal(lvl("3.5 grams of salt were added to the water."), 0, "a number at the start of a sentence");
  assert.equal(lvl("Photosynthesis", { h: 30 }), 0, "same size, not bold");
});

test("two-line chapter headings are joined; sections become sub-headings", () => {
  const p = pageOf([
    L("Chapter 3", 100, 150, { h: 56, block: 0 }), L("The Cell", 100, 215, { h: 56, block: 1 }),
    ...body(330, ["All living things are made of cells.", "A cell is the smallest unit of life."], { block: 2 }),
    L("3.1 Membranes", 100, 470, { h: 36, block: 3 }),
    ...body(540, ["The membrane controls what enters and leaves."], { block: 4 }),
  ]);
  const [out] = T.analyzePages([p]);
  assert.match(out.text, /^# Chapter 3 The Cell$/m);
  assert.match(out.text, /^## 3\.1 Membranes$/m);
  assert.match(out.text, /All living things are made of cells\. A cell is the smallest unit of life\./);
});

/* -------------------------------------------------- two columns */
test("two-column pages read the left column, then the right; full-width title first", () => {
  const W = 1200;
  const left = ["Left one starts the story", "left two continues it", "left three goes on and", "left four ends it."];
  const right = ["Right one is next", "right two follows", "right three as well", "right four is last."];
  // Tesseract may hand lines over row by row across the gutter: shuffle them that way.
  const lines = [L("A Two Column Title", 100, 60, { h: 50, w: 900 })];
  for (let i = 0; i < 4; i++) { lines.push(L(right[i], 640, 200 + i * 44, { w: 460, block: 2 })); lines.push(L(left[i], 100, 200 + i * 44, { w: 460, block: 1 })); }
  assert.ok(Math.abs(T.findGutter(lines, W) - 600) < 60, "gutter found near the middle");
  const ordered = T.orderLines(lines, W).map((l) => l.text);
  assert.deepEqual(ordered, ["A Two Column Title", ...left, ...right]);
  const [out] = T.analyzePages([pageOf(lines, W)]);
  assert.ok(out.text.indexOf("left four") < out.text.indexOf("Right one"), out.text);
  assert.equal(out.columns, 2);
  // A one-column page is not split.
  assert.equal(T.findGutter(body(100, ["a full width line of text here", "another full width line", "and a third", "fourth", "fifth", "sixth"]), W), null);
});

/* ------------------------------------------------- paragraphs */
test("paragraphs: gaps, short last lines and indents start new ones; lines join with hyphenation", () => {
  const p = pageOf([
    L("Cells grow and divide to make new cells. This", 100, 100, { w: 1000 }),
    L("process is called cell divi-", 100, 144, { w: 1000 }),
    L("sion and it never stops.", 100, 188, { w: 500 }),
    L("A second paragraph starts after a short line.", 140, 232, { w: 1000 }),
    L("It goes on here.", 100, 276, { w: 400 }),
    L("Far below, a third paragraph after a gap.", 100, 400, { w: 1000 }),
  ]);
  const [out] = T.analyzePages([p]);
  const paras = out.text.split("\n\n");
  assert.equal(paras.length, 3, out.text);
  assert.match(paras[0], /cell division and it never stops\.$/);
});

test("a paragraph broken by the page turn is joined across pages", () => {
  const blocks = T.parseBlocks(["# Chapter 1 Start\n\nThe first page ends in the middle of a", "sentence that goes on here.\n\nA new paragraph."]);
  assert.equal(blocks.length, 3);
  assert.equal(blocks[1].text, "The first page ends in the middle of a sentence that goes on here.");
  const hy = T.parseBlocks(["Ends with a hyphen-", "ated word, then more."]);
  assert.equal(hy[0].text, "Ends with a hyphenated word, then more.");
  // A finished sentence is not joined to the next page.
  assert.equal(T.parseBlocks(["Done here.", "new start lower case"]).length, 2);
});

/* ------------------------------------------------------ chapters */
test("assemble: chapters from # headings, sections nested, HTML escaped", () => {
  const ch = T.assemble([
    "Preface text before any chapter. It explains how to use this book, where the exercises are, and how the chapters build on each other.",
    "# CHAPTER 1 THE CELL\n\nCells are small. <b>not markup</b>\n\n## 1.1 Membranes\n\nThey wrap the cell.",
    "# Chapter 2 Tissues\n\nCells group into tissues & organs.",
  ], { title: "Biology" });
  assert.equal(ch.length, 3);
  assert.equal(ch[0].title, "Before Chapter 1 The Cell");
  assert.equal(ch[1].title, "Chapter 1 The Cell", "ALL CAPS titles are tidied");
  assert.match(ch[1].html, /^<section><h2>Chapter 1 The Cell<\/h2>/);
  assert.match(ch[1].html, /<h3>1\.1 Membranes<\/h3>/);
  assert.match(ch[1].html, /&lt;b&gt;not markup&lt;\/b&gt;/);
  assert.match(ch[2].html, /tissues &amp; organs/);
  assert.match(ch[2].text, /^Chapter 2 Tissues\n\nCells group/);
  // A tiny scrap before the first chapter joins it instead of becoming a chapter.
  const scrap = T.assemble(["BIOLOGY\n\n# Chapter 1 Cells\n\nText.", "# Chapter 2 More\n\nText."]);
  assert.deepEqual(scrap.map((c) => c.title), ["Chapter 1 Cells", "Chapter 2 More"]);
  assert.match(scrap[0].html, /<p>BIOLOGY<\/p>/);
});

test("assemble: without chapter headings, numbered sections split; else page ranges or one chapter", () => {
  const bySection = T.assemble(["## 3.1 One\n\nText one.", "## 3.2 Two\n\nText two."], { title: "Notes" });
  assert.deepEqual(bySection.map((c) => c.title), ["3.1 One", "3.2 Two"]);
  const single = T.assemble(["Just some text.", "More text."], { title: "My Notes" });
  assert.equal(single.length, 1);
  assert.equal(single[0].title, "My Notes");
  const many = T.assemble(Array.from({ length: 25 }, (_, i) => `Page ${i + 1} text.`), { title: "Long" });
  assert.deepEqual(many.map((c) => c.title), ["Long", "Pages 11–20", "Pages 21–25"]);
  assert.equal(T.assemble([""], { title: "Empty" })[0].title, "Empty");
});

/* -------------------------------------------- review helpers */
test("low-confidence words are found in edited text, in order", () => {
  const lines = [{ words: [{ text: "Tbe", conf: 40 }, { text: "cell", conf: 96 }, { text: "rnembrane", conf: 51 }, { text: ",", conf: 10 }] }];
  const text = "Tbe cell rnembrane, Tbe end";
  assert.deepEqual(T.lowConfidence(text, lines), [[0, 3], [9, 18]]);
  assert.deepEqual(T.lowConfidence("The cell membrane", lines), [], "fixed words are no longer marked");
});

test("junk from page edges and rules (|, _) is dropped before layout", () => {
  const lines = [L("|", 511, 300, { w: 1 }), L("membrane. The membrane controls | | |", 47, 457), L("___", 40, 600)];
  const out = T.dropJunk(lines);
  assert.equal(out.length, 1);
  assert.equal(out[0].text, "membrane. The membrane controls");
});

test("character accuracy", () => {
  assert.equal(T.charAccuracy("hello world", "hello  world\n"), 1);
  assert.ok(Math.abs(T.charAccuracy("abcdefghij", "abcdefghiX") - 0.9) < 1e-9);
  assert.equal(T.charAccuracy("abc", ""), 0);
});

/* ------------------------------------------------ picture maths */
// A synthetic photo: dark desk, a bright page at the given corners, some "text" rows.
function photo(W, H, corners, { desk = 40, paper = 235 } = {}) {
  const g = new Uint8Array(W * H).fill(desk);
  const Hm = I.homography(corners, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = I.applyH(Hm, x + 0.5, y + 0.5);
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) g[y * W + x] = (u > 0.1 && u < 0.9 && v > 0.1 && v < 0.9 && Math.floor(v * 40) % 2 === 0 && Math.floor(u * 60) % 3 !== 0) ? 30 : paper;
  }
  return g;
}
const near = (a, b, tol) => a.every((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]) <= tol);

test("page edges are found on synthetic photos (straight, turned, in perspective)", () => {
  const W = 800, H = 600;
  const cases = [
    [[200, 60], [600, 60], [600, 540], [200, 540]],
    [[260, 40], [640, 110], [560, 560], [170, 490]],   // turned ~10°
    [[300, 80], [520, 90], [650, 560], [140, 540]],    // strong perspective
  ];
  for (const c of cases) {
    const d = I.detectQuad(photo(W, H, c), W, H);
    assert.ok(d, "found " + JSON.stringify(c));
    assert.ok(near(d.corners, c, 14), `corners ${JSON.stringify(d.corners.map((p) => p.map(Math.round)))} vs ${JSON.stringify(c)}`);
  }
  // No page: a flat grey picture, or a page filling the whole photo.
  assert.equal(I.detectQuad(new Uint8Array(W * H).fill(128), W, H), null);
  assert.equal(I.detectQuad(photo(W, H, [[0, 0], [W, 0], [W, H], [0, H]]), W, H), null);
});

test("corners are ordered top-left, top-right, bottom-right, bottom-left", () => {
  assert.deepEqual(I.orderCorners([[10, 90], [90, 10], [10, 10], [90, 90]]), [[10, 10], [90, 10], [90, 90], [10, 90]]);
});

test("perspective fix maps the page corners to the corners of the output", () => {
  const W = 400, H = 300;
  const c = [[100, 40], [300, 60], [320, 280], [80, 260]];
  const g = new Uint8Array(W * H).fill(0);
  // Mark the four corner regions with distinct grey values.
  const mark = (x, y, v) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) g[(y + dy) * W + x + dx] = v; };
  mark(104, 44, 50); mark(296, 64, 100); mark(316, 276, 150); mark(84, 256, 200);
  const { width: OW, height: OH } = I.pageSize(c, 1000);
  const out = I.warpGray(g, W, H, c, OW, OH);
  assert.equal(out[2 * OW + 2], 50);
  assert.equal(out[2 * OW + OW - 3], 100);
  assert.equal(out[(OH - 3) * OW + OW - 3], 150);
  assert.equal(out[(OH - 3) * OW + 2], 200);
});

test("quarter turns rotate pixels and corners consistently", () => {
  const g = Uint8Array.from([1, 2, 3, 4, 5, 6]); // 3 x 2
  assert.deepEqual([...I.rotateGray(g, 3, 2, 1).gray], [4, 1, 5, 2, 6, 3]);
  assert.deepEqual([...I.rotateGray(g, 3, 2, 2).gray], [6, 5, 4, 3, 2, 1]);
  assert.deepEqual([...I.rotateGray(g, 3, 2, 3).gray], [3, 6, 2, 5, 1, 4]);
  assert.deepEqual(I.rotateCorners([[0, 0]], 3, 2, 1), [[2, 0]]);
});

test("blur score drops for blurred text; enhance whitens a shadowed page", () => {
  const W = 400, H = 300;
  const g = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[y * W + x] = (Math.floor(y / 6) % 2 === 0 && Math.floor(x / 3) % 4 !== 0) ? 30 : 230;
  const sharp = I.blurScore(g, W, H), soft = I.blurScore(I.boxBlur(I.boxBlur(g, W, H, 2), W, H, 2), W, H);
  assert.ok(sharp > soft * 5, `sharp ${sharp} vs blurred ${soft}`);
  // A page with a dark shadow over its left half: after enhance both halves' paper is white.
  const sh = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const ink = Math.floor(y / 10) % 3 === 0 && x % 7 < 3; const paper = x < W / 2 ? 120 : 220; sh[y * W + x] = ink ? paper * 0.2 : paper; }
  const e = I.enhance(sh, W, H);
  const at = (x, y) => e[y * W + x];
  assert.ok(at(50, 15) > 230 && at(350, 15) > 230, `paper ${at(50, 15)} / ${at(350, 15)}`);
  assert.ok(at(50, 0) < 90 && at(351, 0) < 90, `ink ${at(50, 0)} / ${at(351, 0)}`);
});

test("stroke width is larger for bold strokes", () => {
  const W = 100, H = 20;
  const thin = new Uint8Array(W * H).fill(255), bold = new Uint8Array(W * H).fill(255);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (x % 10 < 2) thin[y * W + x] = 0; if (x % 10 < 5) bold[y * W + x] = 0; }
  const box = { x0: 0, y0: 0, x1: W, y1: H };
  assert.ok(I.strokeWidth(bold, W, H, box) > I.strokeWidth(thin, W, H, box) * 2);
});
