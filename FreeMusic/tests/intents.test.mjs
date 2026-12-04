// "Lyrics & notes to FreeNotes": text only, never for radio or web streams.
//   node --test FreeMusic/tests/intents.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { lyricsPlain, toNotesRoute } from "../msgcard.js";
import { readNoteImport, noteImportBody, intentUrl } from "../../core/intents.js";

test("lyricsPlain: plain text or synced lines, nothing else", () => {
  assert.equal(lyricsPlain({ plain: "a\nb" }), "a\nb");
  assert.equal(lyricsPlain({ synced: [{ t: 1, text: "one" }, { t: 2, text: "two" }, null, { text: 5 }] }), "one\ntwo");
  for (const v of [null, "x", {}, { plain: "  " }, { synced: "x" }]) assert.equal(lyricsPlain(v), "");
});

test("toNotesRoute: title, artist, album, your note and lyrics, as a confirmed import", () => {
  const r = toNotesRoute({ title: "Blue Danube", artist: "Strauss", album: "Waltzes", kind: "file", src: "blob:x", art: "data:image/png;base64,AAAA" }, { lyrics: "la la", note: "first dance" });
  assert.ok(r.startsWith("#/import?d="));
  assert.ok(intentUrl("notes", r).startsWith("/FreeCore/FreeNotes/#/import?d="));
  const imp = readNoteImport(r.split("?d=")[1]);
  assert.equal(imp.kind, "lyrics");
  assert.equal(imp.title, "Blue Danube · Strauss");
  assert.equal(imp.from, "music");
  assert.match(imp.text, /Strauss/); assert.match(imp.text, /My note: first dance/); assert.match(imp.text, /la la/);
  assert.ok(!JSON.stringify(imp).includes("blob:") && !JSON.stringify(imp).includes("data:image"));
  assert.match(noteImportBody(imp), /from FreeMusic/);
  assert.equal(readNoteImport(toNotesRoute({ title: "Only title" }).split("?d=")[1]).text, "Only title");
  for (const t of [null, {}, { title: "" }, { title: "Radio 1", kind: "radio" }, { title: "Stream", kind: "url" }]) assert.equal(toNotesRoute(t), null);
  const long = toNotesRoute({ title: "Epic" }, { lyrics: "verse ".repeat(3000) });
  assert.ok(long && readNoteImport(long.split("?d=")[1]).text.length <= 4000);
});
