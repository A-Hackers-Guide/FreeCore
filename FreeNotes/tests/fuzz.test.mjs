// Security round 2, part 5: import parsers get size caps and fuzzing.
// Every importer's parser (Markdown + front matter, Google Keep JSON, iCalendar,
// zip, folder links, JSON Canvas, CSV, clipped HTML metadata) and the Markdown
// helpers that run on imported text must never hang or throw uncaught.
//   node --test tests/fuzz.test.mjs
// The regression cases below each took seconds to minutes (or overflowed the
// stack) before the fixes. To see that, point FN_ROOT at a copy of the old
// FreeNotes folder (with core/ and tools/ next to it):
//   FN_ROOT=/path/to/old/FreeNotes node --test tests/fuzz.test.mjs
process.env.TZ = "Europe/London";
import { test } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const ROOT = process.env.FN_ROOT ? pathToFileURL(process.env.FN_ROOT.replace(/[\\/]?$/, "/")) : new URL("../", import.meta.url);
const load = (f) => import(new URL(f, ROOT));
const md = await load("md.js");
const { parseFrontMatter, yamlList } = await load("frontmatter.js");
const { parseICS, parseRRule, parseLine, parseDateValue } = await load("ics.js");
const { fromJSONCanvas } = await load("canvascore.js");
const { parseCSV, guessType } = await load("dbcore.js");
const { extractMeta, clipNote } = await load("clipcore.js");
const { localImageRefs, rewriteImages, resolvePath, folderFor } = await load("foldercore.js");
const { readZip, makeZip } = await load("zip.js");
const { importKind } = await load("securecore.js");

// Wall-clock time of one call, and whether it threw (and what).
function timed(fn) {
  const t = performance.now();
  try { fn(); return { ms: performance.now() - t, err: null }; } catch (err) { return { ms: performance.now() - t, err }; }
}
async function timedAsync(fn) {
  const t = performance.now();
  try { await fn(); return { ms: performance.now() - t, err: null }; } catch (err) { return { ms: performance.now() - t, err }; }
}
const BUDGET = 1500; // ms for inputs that took 2–50 s before the fixes

/* -------------------------------------------- regression cases (findings) */

test("Markdown: 5,000 nested '>' no longer overflow the stack (note couldn't open)", () => {
  for (const src of [">".repeat(5000), "> ".repeat(5000) + "x", "- ".repeat(3000) + "x", "> [!note]\n" + "> > ".repeat(3000)]) {
    const r = timed(() => md.render(src));
    assert.equal(r.err, null, String(r.err));
    assert.ok(r.ms < BUDGET, r.ms + " ms");
  }
});

test("Markdown: long lines of '[', '![', '[a](' and '<http://' render in linear time", () => {
  for (const src of ["[".repeat(30000), "![".repeat(20000), "[a](".repeat(15000), "<http://".repeat(10000), "[[".repeat(20000), "![a](".repeat(12000)]) {
    const r = timed(() => md.render(src));
    assert.equal(r.err, null);
    assert.ok(r.ms < BUDGET, JSON.stringify(src.slice(0, 8)) + ": " + Math.round(r.ms) + " ms");
  }
  // links and images still work, including one level of (…) in the URL
  assert.match(md.render("[w](https://en.wikipedia.org/wiki/Foo_(bar))").html, /href="https:\/\/en\.wikipedia\.org\/wiki\/Foo_\(bar\)"/);
  assert.match(md.render("![a](https://x.example/a.png)").html, /<img src="https:\/\/x\.example\/a\.png"/);
  assert.match(md.render("[[Page|alias]] and [[Other#Head]]").html, /data-wiki="Page"[\s\S]*data-wiki="Other"/);
  assert.match(md.render("[x](javascript:alert(1))").html, /href="#"/);
});

test("Markdown: unclosed '$$' lines and table separators are linear", () => {
  for (const src of ["$$a\n".repeat(20000), "a|b\n-" + " ".repeat(100000) + "x"]) {
    const r = timed(() => md.render(src));
    assert.equal(r.err, null);
    assert.ok(r.ms < BUDGET, Math.round(r.ms) + " ms");
  }
  assert.match(md.render("$$\nx^2\n$$").html, /math-block/);
  assert.match(md.render("| a | b |\n|---|:-:|\n| 1 | 2 |").html, /<table/);
});

test("Markdown helpers: blank lines and unclosed fences no longer take minutes (lists, search, tags)", () => {
  for (const [name, fn, src] of [
    ["stripMarkdown blank lines", md.stripMarkdown, "\n".repeat(4000)],
    ["stripMarkdown CRLF", md.stripMarkdown, "\r\n".repeat(4000)],
    ["stripMarkdown table rule", md.stripMarkdown, "|" + " ".repeat(100000) + "x"],
    ["extractTags unclosed fences", md.extractTags, "```a\n".repeat(20000)],
    ["extractWikiLinks", md.extractWikiLinks, "[[".repeat(30000)],
    ["guessTitle", md.guessTitle, "[".repeat(30000)],
    ["countWords", md.countWords, "\n \n".repeat(4000)],
  ]) {
    const r = timed(() => fn(src));
    assert.equal(r.err, null, name);
    assert.ok(r.ms < BUDGET, `${name}: ${Math.round(r.ms)} ms`);
  }
  // behaviour kept
  assert.equal(md.stripMarkdown("# T\n- [x] done\n* item\n> quote\n|---|---|\n**b** [l](u) [[w|alias]]"), "T\ndone\n• item\nquote\n\nb l alias");
  assert.deepEqual(md.extractTags("#a\n```\n#b\n```\n#c `#d`"), ["a", "c"]);
});

test("CSV import: a long run of digits no longer hangs the column-type guess", () => {
  const r = timed(() => guessType(["1".repeat(120000) + "x"]));
  assert.ok(r.ms < BUDGET / 3, Math.round(r.ms) + " ms");
  assert.equal(guessType(["1", "2,000", "3.5", "-4"]), "number");
  assert.equal(guessType(["1", "x"]), "text");
});

test("Web clip: a page of unclosed <meta> / <title> tags is read in one pass", () => {
  for (const html of ['<meta property="og:title" '.repeat(2000), "<title>".repeat(30000), '<link rel="canonical" '.repeat(5000)]) {
    const r = timed(() => extractMeta(html, "https://example.com/a"));
    assert.equal(r.err, null);
    assert.ok(r.ms < BUDGET, Math.round(r.ms) + " ms");
  }
  const m = extractMeta('<title>T &amp; U</title><meta property="og:description" content="D"><link rel="canonical" href="/c">', "https://example.com/a");
  assert.equal(m.title, "T & U"); assert.equal(m.description, "D"); assert.equal(m.canonical, "https://example.com/c");
});

test("JSON Canvas import: edges and texts are capped", () => {
  const nodes = [{ id: "a", type: "text", text: "x".repeat(300000) }, { id: "b", type: "text", text: { evil: 1 } }];
  const edges = Array.from({ length: 30000 }, (_, i) => ({ id: "e" + i, fromNode: "a", toNode: "b", label: { x: 1 } }));
  const r = fromJSONCanvas({ nodes, edges }, { newId: (() => { let k = 0; return () => "n" + k++; })() });
  assert.ok(r.edges.length <= 20000);
  assert.ok(r.items[0].text.length <= 200000);
  assert.equal(r.items[1].text, "");
  assert.equal(typeof r.edges[0].label, "string");
});

/* ------------------------------------------------------------- the fuzzer */
// Deterministic: the same inputs every run (seeded), so a failure reproduces.
let seed = 0x2f6b;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = (a) => a[(rnd() * a.length) | 0];
const TOKENS = ["[", "]", "(", ")", "!", "`", "```", "~~~", "$", "$$", "*", "**", "_", "~", "=", "==", "#", "# ", "|", "\\", "<", ">", "> ", '"', "'", ":", ";", ",", "-", "- ", "1. ", "- [ ] ", "\n", "\n\n", " ", "  ", "\t", "\r", "a", "Z", "1", ".", "^", "@", "@[", "{", "}", "&", "&#", "/", "http://", "https://x.y/", "att:", "[[", "]]", "((", "))", "[^1]", "[TOC]",
  "BEGIN:VEVENT\n", "END:VEVENT\n", "BEGIN:VCALENDAR\n", "DTSTART:", "DTSTART;TZID=Europe/Paris:", "RRULE:FREQ=DAILY;COUNT=", "SUMMARY:", "\n ", "---\n", "tags: [", "title: ", "<meta ", "<title>", "content=\"", "property=\"og:title\"", "\u0000", "\u0001", "‮", "😀", "\ud800"];
function fuzzText(n) { let s = ""; while (s.length < n) s += pick(TOKENS); return s; }
const PATTERNS = (n) => [...TOKENS.map((t) => t.repeat(Math.max(1, (n / t.length) | 0))), ...TOKENS.slice(0, 30).map((t) => (t + "a ").repeat((n / (t.length + 2)) | 0))];

const PARSERS = {
  render: (s) => md.render(s, { remoteImages: false, lines: true }),
  stripMarkdown: md.stripMarkdown, extractTags: md.extractTags, extractWikiLinks: md.extractWikiLinks, guessTitle: md.guessTitle,
  headings: md.headings, taskStats: md.taskStats, countWords: md.countWords, attachmentIds: md.attachmentIds,
  parseFrontMatter, yamlList, parseICS, parseRRule, parseLine, parseDateValue: (s) => parseDateValue(s, { TZID: "Europe/Paris" }),
  parseCSV, guessType: (s) => guessType(s.split(/[\n,]/)), extractMeta: (s) => extractMeta(s, "https://example.com/"), clipNote: (s) => clipNote("https://example.com/", { title: s.slice(0, 300), description: s.slice(0, 300) }, s),
  localImageRefs, rewriteImages: (s) => rewriteImages(s, "Vault/a/b.md", () => "id"), resolvePath: (s) => resolvePath("Vault/a/b.md", s.slice(0, 500)), folderFor,
  importKind: (s) => { let v; try { v = JSON.parse(s); } catch { return; } importKind(v); },
  fromJSONCanvas: (s) => { try { fromJSONCanvas(s); } catch (e) { if (!(e instanceof Error)) throw e; } },
};

test("fuzz: every text parser survives 120 hostile and random inputs of 20,000 chars", () => {
  const inputs = [...PATTERNS(20000), ...Array.from({ length: 30 }, () => fuzzText(20000))];
  for (const [name, fn] of Object.entries(PARSERS)) {
    for (const s of inputs) {
      const r = timed(() => fn(s));
      assert.equal(r.err, null, `${name} threw on ${JSON.stringify(s.slice(0, 30))}: ${r.err && r.err.message}`);
      assert.ok(r.ms < BUDGET, `${name} took ${Math.round(r.ms)} ms on ${JSON.stringify(s.slice(0, 30))}`);
    }
  }
});

test("fuzz: JSON Canvas / Keep / backup shapes with wrong types never throw a TypeError", () => {
  const vals = () => [null, 0, -1, 1e308, NaN, "", "x", [], {}, [1, "a", null], { a: { b: { c: [] } } }, true, "javascript:alert(1)", "9".repeat(400)];
  for (let k = 0; k < 400; k++) {
    const node = Object.fromEntries(["id", "type", "x", "y", "width", "height", "text", "url", "file", "label", "color"].map((f) => [f, pick(vals())]));
    const data = { nodes: [node, pick(vals())], edges: [{ fromNode: node.id, toNode: pick(vals()), label: pick(vals()), color: pick(vals()) }, pick(vals())] };
    const r = timed(() => fromJSONCanvas(data));
    assert.ok(!r.err || !(r.err instanceof TypeError), String(r.err));
    if (!r.err) for (const it of fromJSONCanvas(data).items) { assert.equal(typeof it.text, "string"); if (it.url) assert.match(it.url, /^https?:\/\//i); }
    const keep = { textContent: pick(vals()), title: pick(vals()), labels: pick(vals()), listContent: pick(vals()), isPinned: pick(vals()) };
    assert.doesNotThrow(() => importKind(keep));
  }
});

test("fuzz: zip reader rejects damaged / hostile archives with an Error, never hangs", async () => {
  const good = await makeZip([{ name: "a.md", data: "# A\n" + "x".repeat(5000) }, { name: "img/b.png", data: new Uint8Array(300) }, { name: "c.md", data: "hello" }], { deflate: true });
  for (let k = 0; k < 300; k++) {
    const z = good.slice();
    const flips = 1 + ((rnd() * 8) | 0);
    for (let i = 0; i < flips; i++) z[(rnd() * z.length) | 0] = (rnd() * 256) | 0;
    const cut = rnd() < 0.2 ? z.subarray(0, (rnd() * z.length) | 0) : z;
    const r = await timedAsync(() => readZip(cut, { maxTotal: 8 * 1024 * 1024, maxEntries: 100 }));
    assert.ok(!r.err || r.err instanceof Error, String(r.err));
    assert.ok(r.ms < BUDGET, Math.round(r.ms) + " ms");
  }
  // an end record that claims 65,535 entries is refused before anything is read
  const many = good.slice();
  const dv = new DataView(many.buffer);
  for (let i = many.length - 22; i >= 0; i--) if (dv.getUint32(i, true) === 0x06054b50) { dv.setUint16(i + 10, 65535, true); break; }
  await assert.rejects(readZip(many, { maxEntries: 20000 }), /more than 20000 files/);
});
