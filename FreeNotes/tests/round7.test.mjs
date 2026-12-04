// Round 7: security audit of everything that protects notes (crypto, locked
// notes, app lock, encrypted export, sync, Markdown sanitising, imports,
// attachments) + the DST "move only this occurrence" fix. One test (or more)
// per finding; see the audit notes at the top of each fixed module.
process.env.TZ = "Europe/London";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ITERATIONS, LEGACY_ITERATIONS, MAX_ITERATIONS, deriveKey, encryptWith, encrypt, decrypt, unlockKey, checkBox, needsUpgrade, openAndUpgrade, b64, randomBytes } from "../crypto.js";
import { render, safeUrl, cleanControls } from "../md.js";
import { safeAttachmentType, opensDirectly } from "../storecore.js";
import { dueToRelock, importKind, lockedWithHistory, isWebUrl, chunkFits } from "../securecore.js";
import { parseFrontMatter } from "../frontmatter.js";
import { makeZip, readZip } from "../zip.js";
import { parseICS, tzOccurrence, detachOccurrence } from "../ics.js";
import { occurrences } from "../recur.js";
import { fromJSONCanvas } from "../canvascore.js";

/* ------------------------------------------------ helper: HTML attributes */
// Attribute names of every start tag, tokenised the way a browser does it
// (quoted / unquoted values, "/" between attributes), so an attribute that
// escaped from its quotes shows up as its own name.
function attributeNames(html) {
  const out = [];
  const re = /<([a-zA-Z][\w-]*)/g;
  let m;
  while ((m = re.exec(html))) {
    let i = m.index + m[0].length;
    for (;;) {
      while (i < html.length && /[\s/]/.test(html[i])) i++;
      if (i >= html.length || html[i] === ">") break;
      let name = "";
      while (i < html.length && !/[\s/>=]/.test(html[i])) name += html[i++];
      while (i < html.length && /\s/.test(html[i])) i++;
      if (html[i] === "=") {
        i++;
        while (i < html.length && /\s/.test(html[i])) i++;
        if (html[i] === '"' || html[i] === "'") { const q = html[i]; const end = html.indexOf(q, i + 1); i = end < 0 ? html.length : end + 1; }
        else while (i < html.length && !/[\s>]/.test(html[i])) i++;
      }
      out.push(name.toLowerCase());
    }
    re.lastIndex = i;
  }
  return out;
}
const SAFE_ATTRS = new Set(["href", "title", "target", "rel", "class", "id", "src", "alt", "loading", "referrerpolicy", "data-wiki", "data-tag", "data-block", "data-fn", "data-fnback", "data-toc",
  "data-ln", "data-att", "data-copy", "data-lazy", "data-lang", "data-src", "data-display", "type", "aria-label", "aria-hidden", "style", "checked", "disabled", "start", "open", "role",
  "viewbox", "width", "height", "xmlns", "d", "x", "y", "cx", "cy", "r", "rx", "fill", "text-anchor", "refx", "refy", "markerwidth", "markerheight", "orient", "marker-end", "points", "x1", "x2", "y1", "y2"]);
const assertSafeHtml = (html, why) => {
  for (const a of attributeNames(html)) {
    assert.ok(!/^on/.test(a), `${why}: event handler attribute "${a}" in ${html}`);
    assert.ok(SAFE_ATTRS.has(a), `${why}: unexpected attribute "${a}" in ${html}`);
  }
  assert.doesNotMatch(html, /<(script|iframe|object|embed|svg[^>]*onload|math|style|base|form|meta|link)\b/i, why);
  for (const m of html.matchAll(/\b(?:href|src)="([^"]*)"/g)) assert.doesNotMatch(m[1].replace(/[\u0000- ]/g, ""), /^(javascript|vbscript|data:text)/i, why);
};

/* =================================================== F1 (high): stored XSS */
test("F1 Markdown: a parked HTML piece inside a link's URL or title can't break out of the attribute", () => {
  // Before round 7 this rendered <a href="<img src="https://x/autofocus/onfocus=…" …> → an onfocus handler.
  const evil = "[t](![a](https://x/autofocus/onfocus=onerror=alert;throw/1/;//))";
  const html = render(evil).html;
  assertSafeHtml(html, "image inside link URL");
  assert.doesNotMatch(html, /href="[^"]*</, "no markup inside href");
  // maths / code / footnotes inside titles, targets and URLs become plain text
  for (const src of ['[a](http://x "$a/autofocus/onfocus=alert`1`//$")', '[a](https://x "`q`")', "[[`c`]]", "[t](https://x/$a$/b)", "![a `b` c](https://x/y.png \"$t$\")"]) {
    const h = render(src).html;
    assertSafeHtml(h, src);
    assert.doesNotMatch(h, /="[^"]*</, src + ": markup inside an attribute");
  }
  assert.match(render('[a](https://x "`q`")').html, /title="q"/);
  assert.match(render("[[`c`]]").html, /data-wiki="c" href="#\/wiki\/c"/);
});
test("F1 Markdown: nested inline pieces keep their HTML (no more 'undefined' in link text)", () => {
  assert.equal(render("[`code` x](http://a)").html, '<p><a href="http://a" target="_blank" rel="noopener noreferrer"><code>code</code> x</a></p>');
});
test("F1 Markdown: control markers typed into a note can't forge parked HTML", () => {
  const html = render("![a](https://x/y.png) [t](\u00000\u0001)").html;
  assertSafeHtml(html, "forged marker");
  assert.doesNotMatch(html, /href="<img/);
  assert.equal(cleanControls("a\u0000b\u0001"), "a�b�");
});

/* ======================================= F2 (high): javascript: after controls */
test("F2 safeUrl: control characters / spaces can't hide a javascript: URL", () => {
  for (const u of ["\u0001javascript:alert(1)", "\u0000javascript:alert(1)", "\u001fjavascript:x", "java\tscript:x", " JAVASCRIPT:x", "\u007fjavascript:x", "vbscript:x", "data:text/html,x", "data:image/svg+xml;base64,PHN2Zz4="])
    assert.equal(safeUrl(u), "#", JSON.stringify(u));
  assert.equal(safeUrl("https://a.example/x"), "https://a.example/x");
  assert.equal(safeUrl("att:abc"), "att:abc");
  assert.equal(safeUrl("#/note/1"), "#/note/1");
  assert.equal(safeUrl("notes/a.md"), "notes/a.md");
  assertSafeHtml(render("[x](\u0002javascript:alert(1))").html, "control prefix");
});
test("F2 Markdown: the classic XSS list stays inert", () => {
  const vectors = [
    "<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "<svg onload=alert(1)>", "<math><mtext><img src=x onerror=alert(1)></mtext></math>",
    "[x](javascript:alert(1))", "[x](JaVaScRiPt:alert(1))", "[x](&#106;avascript:alert(1))", "![x](javascript:alert(1))", "![x](data:image/svg+xml,<svg onload=alert(1)>)",
    "@[x\" onmouseover=\"alert(1)](https://x)", "> [!note\" onclick=\"x] t", "| a |\n|---|\n| <img src=x onerror=alert(1)> |", "# h <script>alert(1)</script>",
    "```js\" onclick=\"x\ncode\n```", "$$\\text{<img src=x onerror=alert(1)>}$$", "```mermaid\ngraph TD\nA[\"<img src=x onerror=alert(1)>\"]-->B\n```",
    "<style>body{display:none}</style>", "<a href=\"javascript:alert(1)\">x</a>", "[^1]\n\n[^1]: <img src=x onerror=alert(1)>", "[x](https://a \"x\\\" onmouseover=alert(1) \\\"\")",
    "<iframe src=//evil.example></iframe>", "<base href=//evil.example/>", "<form action=//evil.example><input name=p></form>", "[TOC]\n# <img src=x onerror=alert(1)>",
  ];
  for (const v of vectors) assertSafeHtml(render(v).html, v);
});
test("F2 Markdown: every outside link opens without opener or referrer (also //host links)", () => {
  for (const src of ["[x](https://a.example)", "<https://a.example>", "https://a.example/x", "@[t](https://a.example)", "[x](//a.example/p)"]) {
    const html = render(src).html;
    for (const m of html.matchAll(/<a [^>]*>/g)) if (/href="(https?:)?\/\//.test(m[0])) assert.match(m[0], /target="_blank" rel="noopener noreferrer"/, src);
  }
});

/* =============================================== F3 (medium): PBKDF2 settings */
test("F3 crypto: new data uses 600,000 PBKDF2 iterations, a 16-byte salt and a fresh 12-byte IV", async () => {
  assert.equal(ITERATIONS, 600000);
  const box = await encrypt("correct horse", "secret");
  assert.equal(box.iter, 600000);
  assert.equal(atob(box.salt).length, 16);
  assert.equal(atob(box.iv).length, 12);
  const k = await unlockKey("correct horse", null);
  const a = await encryptWith(k, "same"), b = await encryptWith(k, "same");
  assert.notEqual(a.iv, b.iv, "IV is never reused");
  assert.notEqual(a.ct, b.ct);
  const other = await encrypt("correct horse", "secret");
  assert.notEqual(other.salt, box.salt, "salt is random per lock / export");
  assert.equal(await decrypt("correct horse", box), "secret");
  await assert.rejects(decrypt("wrong", box), (e) => e.name === "OperationError");
});
test("F3 crypto: data made with the old 310,000 iterations still opens, and is re-encrypted with the new settings", async () => {
  const salt = randomBytes(16);
  const legacy = await encryptWith({ key: await deriveKey("pass1234", salt, LEGACY_ITERATIONS), salt: b64(salt), iter: LEGACY_ITERATIONS }, "old note ✓");
  assert.equal(legacy.iter, 310000);
  assert.equal(needsUpgrade(legacy), true);
  assert.equal(await decrypt("pass1234", legacy), "old note ✓", "old boxes still decrypt");
  const r = await openAndUpgrade("pass1234", legacy);
  assert.equal(r.text, "old note ✓");
  assert.equal(r.box.iter, ITERATIONS);
  assert.notEqual(r.box.salt, legacy.salt);
  assert.equal(await decrypt("pass1234", r.box), "old note ✓");
  assert.equal(needsUpgrade(r.box), false);
  // the session key returned goes with the new box (later edits use it)
  assert.equal(r.key.salt, r.box.salt);
  const again = await openAndUpgrade("pass1234", r.box);
  assert.equal(again.box, null, "current boxes aren't rewritten");
  // a box without an iteration count is from before counts were stored: legacy
  assert.equal(needsUpgrade({ ...legacy, iter: undefined }), true);
});
test("F3 crypto: boxes from files / other devices are checked before any key derivation", async () => {
  const box = await encrypt("pw123456", "x");
  assert.throws(() => checkBox({ ...box, iter: 1e12 }), /Unsupported/, "huge counts would freeze the tab");
  assert.throws(() => checkBox({ ...box, iter: MAX_ITERATIONS + 1 }), /Unsupported/);
  assert.throws(() => checkBox({ ...box, iter: 1000 }), /Unsupported/, "too few iterations");
  assert.throws(() => checkBox({ ...box, iter: "600000" }), /Unsupported/);
  assert.throws(() => checkBox({ ...box, salt: btoa("short") }), /Unsupported/);
  assert.throws(() => checkBox({ ...box, iv: btoa("12345678") }), /Unsupported/);
  assert.throws(() => checkBox({ ...box, ct: 5 }), /Damaged/);
  assert.throws(() => checkBox(null), /Damaged/);
  await assert.rejects(decrypt("pw123456", { ...box, iter: 2 ** 31 }), /Unsupported/);
  // the round-5 front-matter fixture (iter 310000) is still a valid shape apart from its toy salt
  assert.equal(checkBox({ ...box, iter: 310000 }).iter, 310000);
});

/* ======================================= F4 (high): plaintext history kept */
test("F4 locked notes: plain-text version history of locked notes is found for deletion", () => {
  const notes = [{ id: "a", locked: { ct: "x" } }, { id: "b", locked: null }, { id: "c", locked: { ct: "y" } }];
  assert.deepEqual(lockedWithHistory(notes, ["a", "b"]), ["a"]);
  assert.deepEqual(lockedWithHistory(notes, []), []);
});

/* ============================== F5 (medium): lock all / re-lock when away */
test("F5 locked notes: unlocked notes lock again after being away (setting in minutes, 0 = never)", () => {
  const t0 = 1_000_000;
  assert.equal(dueToRelock(t0, 15, t0 + 14 * 60e3), false);
  assert.equal(dueToRelock(t0, 15, t0 + 15 * 60e3), true);
  assert.equal(dueToRelock(t0, 0, t0 + 1e9), false);
  assert.equal(dueToRelock(0, 5, t0), false, "never hidden");
});

/* ========================== F6 (low): encrypted import ran importAll too */
test("F6 import: an encrypted export is only an encrypted export", () => {
  assert.equal(importKind({ app: "FreeNotes", format: "encrypted", box: { ct: "x" } }), "encrypted");
  assert.equal(importKind({ app: "FreeNotes", format: "encrypted" }), null, "damaged encrypted file isn't a backup");
  assert.equal(importKind({ app: "FreeNotes", format: 1, notes: [] }), "backup");
  assert.equal(importKind({ textContent: "x", isPinned: false }), "keep");
  assert.equal(importKind([{ textContent: "x", isTrashed: false }]), "keep-list");
  assert.equal(importKind({ hello: 1 }), null);
  assert.equal(importKind(null), null);
});

/* ======================= F7 (medium): attachments opened as a page (SVG/HTML) */
test("F7 attachments: only image / audio types are kept; everything else is stored as opaque bytes", () => {
  assert.equal(safeAttachmentType("image/png", "a.png"), "image/png");
  assert.equal(safeAttachmentType("audio/webm;codecs=opus"), "audio/webm;codecs=opus");
  assert.equal(safeAttachmentType("image/svg+xml", "a.svg"), "image/svg+xml");
  for (const t of ["text/html", "application/xhtml+xml", "text/xml", "application/xml", "application/javascript", "image/svg", "text/plain"]) assert.equal(safeAttachmentType(t, "x"), "application/octet-stream", t);
  assert.equal(safeAttachmentType("", "photo.JPG"), "image/jpeg", "missing type from the extension");
  assert.equal(safeAttachmentType("", "page.html"), "application/octet-stream");
  // "Open full size" in a new tab only for raster images and audio
  assert.equal(opensDirectly("image/png"), true);
  assert.equal(opensDirectly("audio/mpeg"), true);
  assert.equal(opensDirectly("image/svg+xml"), false, "an SVG page runs scripts as FreeNotes");
  assert.equal(opensDirectly("application/octet-stream"), false);
});

/* ========================== F8 (low): canvas links from synced / restored data */
test("F8 canvas: only web addresses become link cards", () => {
  assert.equal(isWebUrl("https://a.example"), true);
  for (const u of ["javascript:alert(1)", " https://x", "data:text/html,x", "//x", "", null]) assert.equal(isWebUrl(u), false, String(u));
  const c = fromJSONCanvas({ nodes: [{ id: "1", type: "link", url: "javascript:alert(1)", x: 0, y: 0, width: 10, height: 10 }], edges: [] });
  assert.equal(c.items[0].url, "", "JSON Canvas import already drops it");
});

/* ============================= F9 (low): zip bombs and oversized sync peers */
test("F9 zip import: unpacking stops at the size limit", async () => {
  const zeros = new Uint8Array(4 * 1024 * 1024);
  const zip = await makeZip([{ name: "big.md", data: zeros }]);
  assert.ok(zip.length < 64 * 1024, "compresses well");
  await assert.rejects(readZip(zip, { maxEntry: 1024 * 1024 }), /too big/);
  await assert.rejects(readZip(zip, { maxEntry: 8 * 1024 * 1024, maxTotal: 1024 * 1024 }), /too big|more than/);
  const ok = await readZip(zip);
  assert.equal(ok[0].data.length, zeros.length);
});
test("F9 direct sync: a peer can't send more than it announced", () => {
  const MAX = 150 * 1024 * 1024;
  assert.equal(chunkFits(0, 16384, 100000, MAX), true);
  assert.equal(chunkFits(99000, 16384, 100000, MAX), false);
  assert.equal(chunkFits(0, 16384, 0, MAX), true, "one chunk before any start message");
  assert.equal(chunkFits(MAX, 1, 1e12, MAX), false, "announced size is capped");
});

/* ======================== F10 (low): front matter can't set __proto__ */
test("F10 front matter: __proto__ / constructor keys are ignored", () => {
  const { meta } = parseFrontMatter('---\n__proto__: {"locked": {"ct": "x", "iv": "y"}}\nconstructor: x\ntitle: T\n---\nbody');
  assert.equal(Object.getPrototypeOf(meta), Object.prototype);
  assert.equal(meta.locked, undefined);
  assert.equal(meta.title, "T");
  assert.equal(Object.hasOwn(meta, "constructor"), false);
});

/* ================================================ DST: move one occurrence */
// 19:30 New York on Thursdays = 00:30 Friday in London, except the week the
// UK has left summer time and the US hasn't (29 Oct 2026): 23:30 Thursday.
const nyLate = () => parseICS(["BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:late", "SUMMARY:late call", "DTSTART;TZID=America/New_York:20261001T193000",
  "DTEND;TZID=America/New_York:20261001T200000", "RRULE:FREQ=WEEKLY;BYDAY=TH", "END:VEVENT", "END:VCALENDAR"].join("\r\n")).events[0];
test("DST: the shifted occurrence shows on the previous local day", () => {
  const e = nyLate();
  assert.equal(e.start, "2026-10-02");
  assert.equal(e.tzShift, 1);
  assert.deepEqual(tzOccurrence(e, "2026-10-30"), { date: "2026-10-29", startTime: "23:30", end: "2026-10-30", endTime: "00:00" });
});
test("DST: 'move only this occurrence' excludes the rule's day and keeps the occurrence's own time", () => {
  const e = nyLate();
  // dragged in the month view from Thu 29 (where it shows) to Sat 31
  const { exdate, single } = detachOccurrence(e, "2026-10-30", "2026-10-31");
  assert.equal(exdate, "2026-10-30", "the rule's day (not the shown day 29 Oct) leaves the series");
  assert.deepEqual([single.start, single.startTime, single.end, single.endTime], ["2026-10-31", "23:30", "2026-11-01", "00:00"]);
  assert.equal(single.recur, null);
  assert.equal(single.tz, undefined);
  assert.equal(single.id, undefined);
  assert.deepEqual(occurrences(e.recur, e.start, "2026-10-26", "2026-11-01", { exdates: [exdate] }), [], "the series really loses that week");
  // the old code excluded the shown day, so the occurrence stayed:
  assert.deepEqual(occurrences(e.recur, e.start, "2026-10-26", "2026-11-01", { exdates: ["2026-10-29"] }), ["2026-10-30"]);
});
test("DST: moving the shifted occurrence to a new time on the day it shows stays on that day", () => {
  const e = nyLate();
  const { single } = detachOccurrence(e, "2026-10-30", "2026-10-29", "10:00");
  assert.deepEqual([single.start, single.startTime, single.end, single.endTime], ["2026-10-29", "10:00", "2026-10-29", "10:30"]);
  // a normal week: shows on the rule's day
  const n = detachOccurrence(e, "2026-11-06", "2026-11-06", "09:00").single;
  assert.deepEqual([n.start, n.startTime, n.endTime], ["2026-11-06", "09:00", "09:30"]);
  // no target: just detached where it is
  const s = detachOccurrence(e, "2026-10-30").single;
  assert.deepEqual([s.start, s.startTime], ["2026-10-29", "23:30"]);
});
test("DST: plain repeating events detach as before", () => {
  const e = { id: "p", title: "x", start: "2026-01-05", end: "2026-01-06", startTime: "22:00", endTime: "01:00", recur: { freq: "weekly", interval: 1 }, exdates: [] };
  const { exdate, single } = detachOccurrence(e, "2026-01-12", "2026-01-14");
  assert.equal(exdate, "2026-01-12");
  assert.deepEqual([single.start, single.end, single.startTime, single.endTime], ["2026-01-14", "2026-01-15", "22:00", "01:00"]);
  const t = detachOccurrence(e, "2026-01-12", "2026-01-12", "23:30").single;
  assert.deepEqual([t.start, t.end, t.endTime], ["2026-01-12", "2026-01-13", "02:30"]);
});

/* ================================================== features (round 7) */
import { addDailyWords, dailyProgress } from "../writing.js";
import { securityReport } from "../securecore.js";
test("daily writing goal: words added today across notes, deletions don't count, resets each day", () => {
  let log = null;
  log = addDailyWords(log, "2026-12-04", 120);
  log = addDailyWords(log, "2026-12-04", -50);
  log = addDailyWords(log, "2026-12-04", 30);
  assert.deepEqual(log, { d: "2026-12-04", n: 150 });
  assert.deepEqual(dailyProgress(log, "2026-12-04", 500), { n: 150, goal: 500, pct: 30, done: false });
  assert.equal(dailyProgress(log, "2026-12-05", 500).n, 0, "a new day starts at zero");
  assert.deepEqual(addDailyWords(log, "2026-12-05", 10), { d: "2026-12-05", n: 10 });
  assert.equal(dailyProgress(log, "2026-12-04", 0), null, "off");
  assert.equal(dailyProgress({ d: "2026-12-04", n: 900 }, "2026-12-04", 500).pct, 100);
});
test("security check-up: lists locked notes, old key settings, app lock, re-lock and the last encrypted export", () => {
  const now = Date.parse("2026-12-04T12:00:00Z");
  const r = securityReport({ notes: [{ locked: { iter: 310000 } }, { locked: { iter: 600000 } }, { locked: { iter: 600000 }, trashed: 1 }, { locked: null }],
    appLock: false, relockMins: 0, lastEncExport: now - 40 * 864e5, now });
  const text = r.map((x) => x.level + ": " + x.text).join("\n");
  assert.match(text, /ok: 2 locked notes are encrypted/);
  assert.match(text, /warn: 1 locked note uses older, weaker key settings/);
  assert.match(text, /info: App lock is off/);
  assert.match(text, /warn: Unlocked notes stay open/);
  assert.match(text, /warn: Your last encrypted export was 40 days ago/);
  const good = securityReport({ notes: [], appLock: true, relockMins: 15, lastEncExport: now, now }).map((x) => x.level);
  assert.ok(!good.includes("warn"));
});
