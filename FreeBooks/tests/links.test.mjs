// node --test FreeBooks/tests/links.test.mjs
// Security round 2: a stored or downloaded address is only ever opened or
// linked when it is http(s). A restored book's source `url` of "javascript:…"
// used to go straight into window.open().
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { installFakeDom } from "../../tools/fake-dom.mjs";

installFakeDom("http://localhost:8420/FreeCore/FreeBooks/");
const opened = [];
globalThis.open = (...a) => { opened.push(a); return null; };
window.open = globalThis.open;
const { openWeb, webUrl } = await import("../ui.js");
const DIR = fileURLToPath(new URL("..", import.meta.url));

const BAD = ["javascript:alert(1)", " javascript:alert(1)", "JAVASCRIPT:alert(1)", "java\tscript:alert(1)", "data:text/html,<script>1</script>", "vbscript:x", "blob:http://localhost/x",
  "file:///C:/x", "//evil.invalid/x", "https://user:pw@evil.invalid/", "", null, undefined, 42, { href: "https://x.invalid" }, ["https://x.invalid"], "https://" + "a".repeat(5000)];

test("openWeb opens http(s) pages only, without an opener or referrer", () => {
  for (const u of BAD) { opened.length = 0; assert.equal(openWeb(u), false, String(u)); assert.equal(opened.length, 0, "opened " + String(u)); }
  for (const u of ["https://www.gutenberg.org/ebooks/1342", "http://example.invalid/a?b=c#d"]) {
    opened.length = 0;
    assert.equal(openWeb(u), true);
    assert.equal(opened[0][0], new URL(u).href);
    assert.equal(opened[0][1], "_blank");
    assert.match(opened[0][2], /noopener/);
    assert.match(opened[0][2], /noreferrer/);
  }
  for (const u of BAD) assert.equal(webUrl(u), "");
});

// Every window.open() in the app goes through a checked address. The allowed
// forms: openWeb's own call, a value that was just passed through webUrl(), the
// PDF viewer's own blob: URL (made from the stored file, typed application/pdf),
// and the reader's in-book links (tested with /^https?:/ on the same line).
test("no window.open() of an unchecked address anywhere in the app", () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith(".js") && f !== "sw.js");
  const bad = [];
  for (const f of files) {
    const lines = readFileSync(join(DIR, f), "utf8").split("\n");
    lines.forEach((line, i) => {
      if (!/window\.open\(/.test(line)) return;
      const ok = /window\.open\(u, "_blank"/.test(line) && /webUrl\(/.test(f === "ui.js" ? lines.slice(Math.max(0, i - 3), i + 1).join("\n") : line)
        || /window\.open\(st\.pdfUrl\b/.test(line)
        || /\/\^https\?:\/i\.test\(r\.external\)\) window\.open\(r\.external/.test(line);
      if (!ok) bad.push(`${f}:${i + 1}: ${line.trim().slice(0, 120)}`);
    });
  }
  assert.deepEqual(bad, []);
});

test("the PDF viewer's tab URL is always a PDF-typed blob", () => {
  const src = readFileSync(join(DIR, "pages.js"), "utf8");
  assert.match(src, /st\.pdfUrl = URL\.createObjectURL\(blob\.type === "application\/pdf" \? blob : new Blob\(\[blob\], \{ type: "application\/pdf" \}\)\)/);
});

test("links built from stored or downloaded addresses go through webUrl()", () => {
  const views = readFileSync(join(DIR, "views.js"), "utf8"), reader = readFileSync(join(DIR, "reader.js"), "utf8");
  for (const [src, name] of [[views, "w.url"], [views, "ol.url"], [reader, "wp.url"]]) assert.ok(src.includes(`href: webUrl(${name}) || null`), name);
  assert.ok(views.includes("const site = webUrl(it.url);"));
  assert.ok(reader.includes("url: webUrl(st.record.source && st.record.source.url) || location.href"));
});

test("imported fonts are size-capped before they're read", async () => {
  const src = readFileSync(join(DIR, "fonts.js"), "utf8");
  assert.ok(/file\.size > FONT_MAX/.test(src) && src.indexOf("file.size > FONT_MAX") < src.indexOf("await file.arrayBuffer()"));
});

test("service worker: every app file is in the shell, and opaque covers are opted in with a small cap", () => {
  const sw = readFileSync(join(DIR, "sw.js"), "utf8");
  const shell = [...sw.matchAll(/"([\w./-]+\.js)"/g)].map((m) => m[1]);
  for (const f of readdirSync(DIR).filter((f) => f.endsWith(".js") && f !== "sw.js")) assert.ok(shell.includes(f), f + " missing from the sw.js shell");
  const op = /\bopaque:\s*(\d+)/.exec(sw);
  assert.ok(op && +op[1] >= 10 && +op[1] <= 50, "opaque cap " + (op && op[1]));
  assert.ok(+/version:\s*(\d+)/.exec(sw)[1] >= 9);
});
