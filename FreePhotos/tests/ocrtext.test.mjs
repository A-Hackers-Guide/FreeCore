// node --test FreePhotos/tests/ocrtext.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { tidyOcr, textStats, looksLikeDocument, noteFields, photoSig, scanRecord, scanTodo, scanDocs } from "../ocrtext.js";

test("tidyOcr: newlines, control characters, hyphenated line ends, noise lines, blank runs", () => {
  assert.equal(tidyOcr("Hello  world\r\nsecond\tline  \r\n\r\n\r\n\r\nthird"), "Hello world\nsecond line\n\nthird");
  assert.equal(tidyOcr("an exam-\nple of text, well-\nKnown thing"), "an example of text, well-\nKnown thing");
  assert.equal(tidyOcr("Title\n|\n~\n_ -\nBody text"), "Title\nBody text");
  assert.equal(tidyOcr("a\u0000b​c﻿"), "abc");
  assert.equal(tidyOcr(null), "");
  assert.equal(tidyOcr("   \n \n"), "");
  assert.equal(tidyOcr("Price: 12.50\n---- ----\nTotal"), "Price: 12.50\n---- ----\nTotal");
});
test("textStats counts words of 3+ letters", () => {
  assert.deepEqual(textStats("The cat is on 12 mats."), { words: 3, letters: 14, chars: 17 });
  assert.deepEqual(textStats(""), { words: 0, letters: 0, chars: 0 });
});
test("looksLikeDocument: paragraphs yes, a word or noise no", () => {
  const para = "This letter confirms your appointment on Tuesday at the clinic, please bring your insurance card and a photo identification with you";
  assert.equal(looksLikeDocument({ text: para, conf: 85 }), true);
  assert.equal(looksLikeDocument({ text: para, conf: 10 }), false, "17 words at very low confidence is noise");
  assert.equal(looksLikeDocument({ text: para + " " + para, conf: 10 }), true, "plenty of words is enough on its own");
  assert.equal(looksLikeDocument({ text: "Exit", conf: 95 }), false);
  assert.equal(looksLikeDocument({ text: "Open every day from nine until five", conf: 90 }), true);
  assert.equal(looksLikeDocument({ text: "Open every day", conf: 40 }), false);
  assert.equal(looksLikeDocument({ text: "!!@@ ## $$ %% ^^ && ** (( )) __ ++ == ~~ 1234 5678 9012", conf: 90 }), false);
  assert.equal(looksLikeDocument({}), false);
  assert.equal(looksLikeDocument(), false);
});
test("noteFields: title, source and sender for FreeNotes", () => {
  const f = noteFields({ text: "  Hello  ", name: "IMG_1.jpg", taken: Date.UTC(2026, 5, 14, 12), locale: "en-US" });
  assert.equal(f.kind, "text");
  assert.equal(f.text, "Hello");
  assert.equal(f.from, "photos");
  assert.match(f.title, /^Text from photo, Jun 1[34], 2026$/);
  assert.match(f.source, /^Photo IMG_1\.jpg · Jun 1[34], 2026$/);
  const g = noteFields({ text: "x" });
  assert.equal(g.title, "Text from photo");
  assert.equal(g.source, "Photo");
});
test("scan records and the to-do list", () => {
  const a = { id: "a", kind: "image", size: 10, w: 2, h: 3, taken: 5 };
  const b = { id: "b", kind: "image", size: 11, w: 2, h: 3, taken: 7 };
  const v = { id: "v", kind: "video" }, hid = { id: "h", kind: "image", hidden: true }, tr = { id: "t", kind: "image", trashed: true }, enc = { id: "e", kind: "image", enc: 1 };
  const items = [a, b, v, hid, tr, enc];
  assert.deepEqual(scanTodo(items, {}).map((i) => i.id), ["a", "b"]);
  const rec = scanRecord(a, { text: "A real sentence with many ordinary words in it so that it is a document of text indeed yes", conf: 88.4 }, 123);
  assert.equal(rec.doc, true); assert.equal(rec.conf, 88); assert.equal(rec.at, 123); assert.equal(rec.sig, photoSig(a)); assert.ok(rec.preview.length <= 160);
  const cache = { a: rec, b: scanRecord(b, { text: "x", conf: 3 }) };
  assert.deepEqual(scanTodo(items, cache), []);
  assert.deepEqual(scanDocs(items, cache).map((i) => i.id), ["a"]);
  // an edited/replaced file (size changed) is read again, and its old record no longer counts
  const a2 = { ...a, size: 99 };
  assert.deepEqual(scanTodo([a2, b], cache).map((i) => i.id), ["a"]);
  assert.deepEqual(scanDocs([a2], cache), []);
  assert.equal(scanRecord(a, null).words, 0);
});
