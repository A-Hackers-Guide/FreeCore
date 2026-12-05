// Unit tests for the FreeVideo study tools: subtitle parsing into transcript lines, transcript search,
// note storage, the timestamped summary, shadowing, loop-this-line and the FreeNotes export.
// Run: node --test tests/studytools.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSubtitles } from "../subs.js";
import { transcriptLines, searchTranscript, lineAt } from "../learn.js";
import { transcriptSentences, transcriptText, transcriptSummary, shadowStep, shadowWait, lineLoop, notesPlainText } from "../studytools.js";
import { makeState } from "../state.js";
import { routes, readNoteImport, noteImportBody } from "../../core/intents.js";
import { cleanText } from "../../core/clean.js";

const memStore = () => { const m = new Map(); return { get: (k, d) => (m.has(k) ? JSON.parse(m.get(k)) : d), set: (k, v) => m.set(k, JSON.stringify(v)) }; };
const SRT = "1\n00:00:01,000 --> 00:00:03,500\nPhotosynthesis is the process by which plants\n\n2\n00:00:03,600 --> 00:00:06,000\nmake food from sunlight. It happens in the chloroplasts.\n\n3\n00:00:07,000 --> 00:00:10,000\n<i>Chlorophyll</i> absorbs about 70% of red light.\n\n4\n00:00:12,000 --> 00:00:15,000\nThe café is open. Remember that water is essential.\n";
const VTT = "WEBVTT\n\n00:01.000 --> 00:03.000\nHello <c.x>world</c>\n\n00:04.000 --> 00:06.000\nSecond line\n";

test("SRT and VTT parse into transcript lines (markup stripped)", () => {
  const a = transcriptLines(parseSubtitles(SRT, "x.srt"));
  assert.equal(a.length, 4);
  assert.equal(a[2].text, "Chlorophyll absorbs about 70% of red light.");
  assert.equal(a[0].start, 1);
  const b = transcriptLines(parseSubtitles(VTT, "x.vtt"));
  assert.deepEqual(b.map((x) => x.text), ["Hello world", "Second line"]);
  assert.equal(b[1].start, 4);
});

test("transcript search: all words, accents folded, highlight ranges, lineAt", () => {
  const lines = transcriptLines(parseSubtitles(SRT, "x.srt"));
  assert.deepEqual(searchTranscript(lines, "CAFE").map((x) => x.i), [3]);
  const r = searchTranscript(lines, "red light");
  assert.equal(r.length, 1);
  assert.equal(r[0].start, 7);
  assert.ok(r[0].ranges.length >= 1);
  assert.deepEqual(searchTranscript(lines, "zebra"), []);
  assert.equal(lineAt(lines, 0.2), -1);
  assert.equal(lineAt(lines, 8), 2);
});

test("Clean mode keeps line length so search ranges stay valid", () => {
  const t = "what the fuck is this";
  assert.equal(cleanText(t).length, t.length);
});

test("notes: per video, sorted by time, edit, delete, survive reload", () => {
  const store = memStore();
  const S = makeState(store);
  S.notes.add("archive:abc", 192, "third");
  S.notes.add("archive:abc", 12.34, "first");
  S.notes.add("archive:other", 5, "elsewhere");
  assert.deepEqual(S.notes.list("archive:abc").map((n) => n.text), ["first", "third"]);
  assert.equal(S.notes.list("archive:abc")[0].t, 12.3);
  assert.equal(S.notes.count("archive:other"), 1);
  assert.equal(S.notes.add("archive:abc", 1, "   "), null);
  const again = makeState(store);
  assert.equal(again.notes.count("archive:abc"), 2);
  const n = again.notes.list("archive:abc")[0];
  again.notes.update("archive:abc", n.at, "edited");
  assert.equal(again.notes.list("archive:abc")[0].text, "edited");
  again.notes.remove("archive:abc", n.at);
  assert.equal(again.notes.count("archive:abc"), 1);
});

test("sentences keep the start time of the caption line they begin in", () => {
  const lines = transcriptLines(parseSubtitles(SRT, "x.srt"));
  const s = transcriptSentences(lines);
  const photo = s.find((x) => x.text.startsWith("Photosynthesis"));
  assert.equal(photo.text, "Photosynthesis is the process by which plants make food from sunlight.");
  assert.equal(photo.start, 1);
  assert.equal(s.find((x) => x.text.startsWith("It happens")).start, 3.6);
  assert.ok(transcriptText(lines).includes("Chlorophyll absorbs"));
  assert.deepEqual(transcriptSentences([]), []);
});

test("summary: key sentences with timestamps, in video order", () => {
  const lines = transcriptLines(parseSubtitles(SRT, "x.srt"));
  const sum = transcriptSummary(lines);
  assert.ok(sum.length >= 2);
  assert.ok(sum.every((x, i) => i === 0 || x.start >= sum[i - 1].start));
  const def = sum.find((x) => /^Photosynthesis is/.test(x.text));
  assert.ok(def, "the definition is picked");
  assert.equal(def.start, 1);
  const num = sum.find((x) => /70%/.test(x.text));
  assert.ok(num && num.start === 7, "the fact with a number keeps its time");
  assert.deepEqual(transcriptSummary([]), []);
  assert.deepEqual(transcriptSummary([{ start: 0, end: 2, text: "no punctuation here at all just words" }]), []);
});

test("shadowing: pauses once at the end of each line, then not again", () => {
  const lines = [{ start: 1, end: 3, text: "a" }, { start: 4, end: 5, text: "b" }];
  let st = {};
  let r = shadowStep(lines, 2, st); assert.equal(r.pause, null); st = r.st;
  r = shadowStep(lines, 2.95, st); assert.equal(r.pause, shadowWait(lines[0])); st = r.st;
  r = shadowStep(lines, 3.05, st); assert.equal(r.pause, null); st = r.st;
  r = shadowStep(lines, 4.5, st); assert.equal(r.pause, null); st = r.st;
  r = shadowStep(lines, 4.95, st); assert.equal(r.pause, shadowWait(lines[1]));
  assert.equal(shadowStep(lines, 0.5, {}).pause, null);
  // replaying a line after seeking back pauses again
  st = r.st; r = shadowStep(lines, 1.5, st); st = r.st;
  assert.equal(shadowStep(lines, 2.95, st).pause, shadowWait(lines[0]));
  assert.ok(shadowWait({ start: 0, end: 0.2 }) >= 1.5 && shadowWait({ start: 0, end: 60 }) <= 8);
});

test("shadowing: back-to-back lines still pause when a tick lands inside the next line", () => {
  const lines = [{ start: 1, end: 3, text: "a" }, { start: 3, end: 5, text: "b" }];
  let r = shadowStep(lines, 2.5, {});
  r = shadowStep(lines, 3.2, r.st); // the tick skipped past 2.92..3.0
  assert.equal(r.pause, shadowWait(lines[0]));
  assert.equal(r.seek, 3);
  r = shadowStep(lines, 3.0, r.st); // after stepping back and resuming: no second pause for line a
  assert.equal(r.pause, null);
  r = shadowStep(lines, 4.95, r.st);
  assert.equal(r.pause, shadowWait(lines[1]));
  // a seek forward over several lines does not pause
  r = shadowStep(lines, 1.5, {}); r = shadowStep(lines, 20, r.st);
  assert.equal(r.pause, null);
});

test("loop this line: A and B around the playing caption", () => {
  const lines = transcriptLines(parseSubtitles(SRT, "x.srt"));
  assert.deepEqual(lineLoop(lines, 8), { a: 7, b: 10 });
  assert.equal(lineLoop(lines, 0.1), null);
});

test("notes for FreeNotes: title, link, times as text; routes through the notes import", () => {
  const notes = [{ t: 192, text: "later point" }, { t: 5, text: "intro\nsecond line" }];
  const n = notesPlainText({ title: "My Lecture", url: "https://x.test/FreeVideo/#/watch/archive/abc", notes });
  assert.ok(n.text.startsWith("My Lecture\nLink: https://x.test/"));
  assert.ok(n.text.indexOf("00:05 intro") < n.text.indexOf("03:12 later point"));
  assert.equal(n.count, 2);
  const route = routes.notesImport({ kind: "text", title: n.title, text: n.text, source: "My Lecture", from: "video" });
  assert.ok(route && route.startsWith("#/import?d="));
  const imp = readNoteImport(route.split("d=")[1]);
  assert.equal(imp.from, "video");
  assert.ok(noteImportBody(imp).includes("03:12 later point"));
  const big = notesPlainText({ title: "T", notes: Array.from({ length: 400 }, (_, i) => ({ t: i, text: "note number " + i + " ".repeat(10) + "x".repeat(30) })) });
  assert.ok(big.count < 400 && big.text.length <= 3900 && big.total === 400);
  assert.ok(routes.notesImport({ kind: "text", title: big.title, text: big.text, from: "video" }));
});

test("flashcard generator from the transcript (FreeBooks' generator)", async () => {
  const FB = await import("../../FreeBooks/flash-logic.js");
  const lines = transcriptLines(parseSubtitles(SRT, "x.srt"));
  const cards = FB.cardsFromText(transcriptText(lines));
  assert.ok(cards.length >= 1);
  const csv = FB.deckCsv(cards);
  assert.ok(csv.includes(","));
});
