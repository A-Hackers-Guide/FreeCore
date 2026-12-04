// node --test FreeBooks/tests/restore.test.mjs
// Security round 2: a hostile backup (tests/hostile-restore.mjs) is restored
// through core's own restoreBackup() into a fake IndexedDB + localStorage, then
// read back through FreeBooks' store, exactly as the app reads it. Records must
// come back with the right types, capped, finite, #hex colours, http(s) links,
// covers only from the catalogues' image hosts, and rendering them must not
// produce markup, handlers or CSS that loads from another host.
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeDom, fakeIndexedDB } from "../../tools/fake-dom.mjs";

installFakeDom("http://localhost:8420/FreeCore/FreeBooks/");
globalThis.indexedDB = fakeIndexedDB();
const { restoreBackup } = await import("../../core/core.js");
const { hostileBackup, LEAK_HOST } = await import("./hostile-restore.mjs");
const READ = "local:harness-read";
await restoreBackup(hostileBackup({ readId: READ }));

const S = await import("../store.js");
const { scopeCss } = await import("../logic.js");
const SAFE = await import("../safe.js");

const isObj = (v) => v != null && typeof v === "object" && !Array.isArray(v);
// Every number anywhere in v is finite.
function finiteEverywhere(v, path = "") {
  if (typeof v === "number") assert.ok(Number.isFinite(v), "non-finite number at " + path);
  else if (Array.isArray(v)) v.forEach((x, i) => finiteEverywhere(x, path + "[" + i + "]"));
  else if (isObj(v)) for (const [k, x] of Object.entries(v)) finiteEverywhere(x, path + "." + k);
}
const strOrNull = (v) => v == null || typeof v === "string";
const okCover = (u) => u == null || (/^https:\/\//.test(u) && !u.includes(LEAK_HOST));
const noLeak = (v) => !JSON.stringify(v ?? null).includes(LEAK_HOST);

test("restore: books come back as clean records (types, caps, finite numbers)", async () => {
  const books = await S.allBooks();
  assert.ok(books.every(isObj), "every book is an object");
  assert.deepEqual(books.map((b) => b.id).sort(), ["g1342", "local:bad", "ok:1", "se:evil"]);
  for (const b of books) {
    finiteEverywhere(b, b.id);
    for (const k of ["title", "author", "lang"]) assert.equal(typeof b[k], "string", `${b.id}.${k}`);
    assert.ok(b.title.length <= 500, "title capped");
    for (const k of ["description", "review", "pace", "publisher", "note"]) assert.ok(strOrNull(b[k]), `${b.id}.${k} is text`);
    assert.ok(b.year == null || typeof b.year === "string" || typeof b.year === "number");
    assert.ok(Array.isArray(b.shelves) && b.shelves.every((s) => typeof s === "string"), "shelves");
    assert.ok(Array.isArray(b.subjects) && b.subjects.every((s) => typeof s === "string"), "subjects");
    assert.ok(!b.tags || b.tags.every((s) => typeof s === "string"), "tags");
    assert.ok(b.status == null || ["want", "reading", "finished", "dnf"].includes(b.status), "status " + b.status);
    assert.ok(b.format == null || ["epub", "txt", "html", "md", "fb2", "fb2z", "pdf", "cbz", "docx"].includes(b.format), "format");
    assert.ok(b.rating == null || (b.rating >= 0 && b.rating <= 5), "rating");
    assert.ok(!b.series || (typeof b.series.name === "string"), "series name");
    assert.ok(okCover(b.cover) && okCover(b.coverAlt), `${b.id} covers: ${b.cover} ${b.coverAlt}`);
    const s = b.source || {};
    for (const k of ["url", "page"]) assert.ok(!s[k] || /^https?:\/\//.test(s[k]), `${b.id}.source.${k} = ${s[k]}`);
    assert.ok(noLeak(s), `${b.id}.source points at the hostile host: ${JSON.stringify(s)}`);
  }
  const g = books.find((b) => b.id === "g1342");
  assert.equal(g.title, "Untitled");
  assert.equal(g.cover, null);
  assert.equal(g.status, null);
  assert.equal(g.readSec, 0);
  assert.deepEqual(g.source.formats, { "text/plain; charset=utf-8": "https://www.gutenberg.org/cache/epub/1342/pg1342.txt" }, "only the catalogue's own download links stay");
  const ok = books.find((b) => b.id === "ok:1");
  assert.equal(ok.cover, "https://covers.openlibrary.org/b/id/1-L.jpg", "a real catalogue cover is kept");
  assert.equal(ok.title, "Legit book");
  const se = books.find((b) => b.id === "se:evil");
  assert.equal(se.source.slug, null);
  assert.equal(se.source.epub, null);
  assert.equal(se.cover, null, "look-alike host refused");
  assert.equal(await S.getBook("nullbook"), null);
  assert.equal(await S.getBook("numbook"), null);
  assert.equal((await S.getBook("g1342")).title, "Untitled");
});

test("restore: a re-download of a restored record only asks the catalogue it came from", async () => {
  const { itemFromRecord } = await import("../books.js");
  for (const b of await S.allBooks()) assert.ok(noLeak(itemFromRecord(b)), b.id);
});

test("restore: highlights, notes, bookmarks and shelves", async () => {
  const hls = await S.allHighlights();
  assert.deepEqual(hls.map((x) => x.id).sort(), ["h1", "h3", "h4"]);
  for (const x of hls) {
    finiteEverywhere(x, x.id);
    assert.equal(typeof x.text, "string");
    assert.equal(typeof x.note, "string");
    assert.equal(typeof x.chTitle, "string");
    assert.ok(SAFE.HL_COLORS.includes(x.color), "colour " + x.color);
    assert.ok(x.end >= x.start && x.start >= 0);
  }
  assert.equal((await S.highlightsFor(READ)).length, 2);
  const bms = await S.bookmarksFor(READ);
  assert.equal(bms.length, 1);
  finiteEverywhere(bms[0]);
  assert.equal(typeof bms[0].text, "string");
  const shelves = await S.allShelves();
  assert.deepEqual(shelves.map((s) => s.id).sort(), ["s1", "s3"]);
  assert.ok(shelves.every((s) => typeof s.name === "string" && s.name.length <= 200));
  // Removing a book walks every stored highlight/bookmark: junk values must not stop it.
  await S.removeBook("numbook");
});

test("restore: reading stats and progress", async () => {
  const st = await S.allStats();
  assert.deepEqual(Object.keys(st).sort(), ["2026-12-01", "2026-12-03"]);
  finiteEverywhere(st);
  for (const d of Object.values(st)) { assert.ok(d.sec <= 2 * 86400); assert.ok(isObj(d.books)); }
  assert.ok(Number.isFinite(S.streakOf(st)));
  const pr = await S.allProgress();
  finiteEverywhere(pr);
  assert.ok(Object.values(pr).every((p) => p.pct >= 0 && p.pct <= 1));
  assert.equal(pr.g1342, undefined);
  const one = await S.getProgress("ok:1");
  assert.ok(one.pct <= 1 && one.ch >= 0 && typeof one.chTitle === "string");
  // The batched stats writer adds to a restored day without turning it into NaN/Infinity.
  S.addStats({ sec: 30, pages: 1, words: 100, bookId: READ });
  await S.flushStats();
  finiteEverywhere(await S.allStats());
});

test("restore: reader settings keep their types and colours are #hex", async () => {
  const p = S.readerPrefs();
  finiteEverywhere(p);
  assert.match(p.customBg, /^#[0-9a-f]{3,8}$/i);
  assert.match(p.customFg, /^#[0-9a-f]{3,8}$/i);
  assert.ok(["auto", "light", "sepia", "green", "dark", "black", "custom"].includes(p.theme));
  assert.ok(p.size >= 50 && p.size <= 300 && p.line >= 1 && p.line <= 3 && p.brightness >= 0.1);
  assert.ok(typeof p.mode === "string" && typeof p.spread === "string" && typeof p.anim === "string");
  assert.ok(!/leak|url\(/.test(p.font), "font " + p.font);
  S.setBookScope(READ);
  const bp = S.readerPrefs();
  assert.match(bp.customBg, /^#[0-9a-f]{3,8}$/i);
  assert.equal(typeof bp.size, "number");
  S.setBookScope(null);
  const g = S.goal();
  assert.ok(Number.isFinite(g.books) && Number.isFinite(g.minutes));
});

test("custom CSS can't load anything (url(), escapes, image-set, @import)", () => {
  const p = S.readerPrefs();
  const css = scopeCss(p.css);
  assert.ok(!/url\s*\(|image-set|leak\.invalid|@import|\\/i.test(css), css);
  assert.match(css, /color:\s*red/, "ordinary rules survive");
  assert.match(scopeCss("letter-spacing: 1px; background: url(https://x.invalid/a)"), /letter-spacing/);
  assert.ok(!/url/.test(scopeCss("letter-spacing: 1px; background: url(https://x.invalid/a)")));
  assert.ok(!/url/i.test(scopeCss("p { background: U\\52L(x) }")));
});

test("restore: every stored setting comes back with the type the app expects", () => {
  const prof = S.store.get("profiles", null);
  assert.ok(Array.isArray(prof) && prof.length === 2, JSON.stringify(prof));
  assert.ok(prof.every((x) => typeof x.name === "string" && /^#[0-9a-f]{3,8}$/i.test(x.color)));
  assert.equal(typeof S.store.get("profile", "main"), "string");
  const cats = S.store.get("opds", []);
  assert.ok(cats.every((c) => /^https?:\/\//.test(c.url) && typeof c.title === "string" && (c.desc == null || typeof c.desc === "string")));
  assert.equal(cats.length, 1);
  assert.deepEqual(S.store.get("fonts", []), []);
  const labels = S.store.get("colorLabels", {});
  assert.ok(Object.values(labels).every((v) => typeof v === "string"));
  const clubs = S.store.get("clubs", []);
  assert.equal(clubs.length, 2);
  for (const c of clubs) {
    assert.equal(typeof c.name, "string");
    assert.ok(Array.isArray(c.sessions) && c.sessions.every((s) => typeof s.label === "string" && s.q.every((q) => typeof q === "string")));
    assert.ok(!c.book.url || /^https:/.test(c.book.url));
    assert.ok(isObj(c.done) && isObj(c.notes) && Object.values(c.notes).every((n) => typeof n === "string"));
    assert.ok((c.packets || []).every((p) => typeof p.by === "string" && p.highlights.every((x) => typeof x.text === "string" && SAFE.HL_COLORS.includes(x.color))));
  }
  const vocab = S.store.get("vocab", []);
  assert.ok(vocab.every((v) => typeof v.word === "string" && typeof v.def === "string" && typeof v.context === "string"));
  assert.ok(S.store.get("challenges", []).every((c) => typeof c.label === "string" && Number.isFinite(c.n)));
  const pos = S.store.get("audiopos", {});
  assert.deepEqual(Object.keys(pos), [READ]);
  finiteEverywhere(pos);
  assert.equal(S.store.get("abLast", null), null, "an audiobook id that is a URL is refused");
  const marks = S.store.get("abmarks", {});
  assert.ok(Object.values(marks).every((l) => Array.isArray(l) && l.every((m) => typeof m.note === "string" && Number.isFinite(m.time))));
  const dict = S.store.get("dict", {});
  assert.ok(Object.values(dict).every((e) => e.v.every((d) => typeof d.pos === "string" && d.defs.every((x) => typeof x.text === "string"))));
  const sums = S.store.get("summaries", {});
  assert.ok(Object.values(sums).every((m) => Object.values(m).every((s) => typeof s.text === "string" && typeof s.title === "string")));
  assert.deepEqual(S.store.get("recentSearches", []), ["fine"]);
  assert.equal(S.store.update("recentSearches", [], (a) => a.map((x) => x.toLowerCase())).length, 1, "update() sees the checked value");
  assert.equal(S.store.get("wpm", 230), 230);
  assert.ok(Number.isFinite(S.wpm()));
  assert.equal(typeof S.store.get("libFilter", "all"), "string");
  assert.equal(typeof S.store.get("libSort", "recent"), "string");
  assert.equal(typeof S.store.get("libView", "grid"), "string");
  assert.equal(typeof S.store.get("libStack", false), "boolean");
  assert.ok(S.store.get("streakOpts", {}).min <= 86400);
  assert.ok(S.store.get("pron", []).every((p) => typeof p.from === "string" && typeof p.to === "string"));
  assert.ok(isObj(S.store.get("srs", {})));
  assert.ok(Array.isArray(S.store.get("comic", {})) === false);
  assert.equal(S.store.get("plan:" + READ, null), null);
  finiteEverywhere(S.store.get("chTime:" + READ, {}));
  const tts = S.store.get("ttsBook:" + READ, null);
  assert.ok(!tts || ((tts.voice == null || typeof tts.voice === "string") && (tts.rate == null || Number.isFinite(tts.rate))));
  assert.equal(typeof S.store.get("citeStyle", "apa"), "string");
  assert.ok(S.store.get("abRate", 1) <= 3);
});

test("restore: rendering restored books and settings makes no markup, handlers or remote CSS", async () => {
  const { cover, tile } = await import("../ui.js");
  const { profiles } = await import("../profiles.js");
  const { h } = await import("../../core/core.js");
  const els = [];
  for (const b of await S.allBooks()) els.push(cover(b), tile(b));
  for (const p of profiles()) els.push(h("span.avatar", { style: { background: p.color } }, (p.name || "?").slice(0, 1)));
  for (const x of await S.allHighlights()) els.push(h("span.swatch.c-" + x.color), h("span.qt", x.text), h("span.nt", x.note));
  for (const s of await S.allShelves()) els.push(h("span", s.name));
  await new Promise((r) => setTimeout(r, 20)); // covers set their <img> asynchronously
  for (const el of els) {
    for (const e of [el, ...el.all()]) {
      assert.ok(!["IMG", "SCRIPT", "STYLE"].includes(e.tagName) || !String(e.getAttribute("src") || "").includes(LEAK_HOST), "remote image " + e.getAttribute("src"));
      for (const [k, v] of e._attrs || []) {
        assert.ok(!/^on/i.test(k), "handler attribute " + k);
        assert.ok(!String(v).includes(LEAK_HOST), `${k}=${v}`);
      }
      for (const v of Object.values(e.style || {})) assert.ok(!/url\(/i.test(String(v)), "CSS url() in style: " + v);
      if (e.tagName === "SPAN" && /\bc-/.test(e.className)) assert.match(e.className, /^swatch c-(yellow|green|blue|pink|purple|orange)$/);
    }
    assert.ok(!/<[a-z][^>]*\son\w+=|<script/i.test(el.outerHTML), el.outerHTML.slice(0, 200));
  }
});

test("restore: club reminder and club helpers survive damaged clubs", async () => {
  const { clubNow, clubPace } = await import("../logic.js");
  for (const c of S.store.get("clubs", [])) { clubNow(c); clubPace(c, 0); }
});
