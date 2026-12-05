// Tests for core/clean.js (Clean mode): masking with word boundaries, no false positives,
// adult-content flags, TTS segmentation and the bleep tone.
//   node --test tools/test-clean.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { cleanText, hasProfanity, bleepSegments, isAdult, hideAdult, bleepPcm, cleanMode, cleanIf } from "../core/clean.js";

test("cleanText masks profanity and keeps the first letter and the length", () => {
  assert.equal(cleanText("What the fuck is this"), "What the f*** is this");
  assert.equal(cleanText("Fucking hell, you bullshit motherfucker!"), "F****** hell, you b******* m***********!");
  assert.equal(cleanText("Oh SHIT."), "Oh S***.");
  assert.equal(cleanText("He said \"shit,\" then left."), "He said \"s***,\" then left.");
  for (const s of ["fuck", "bitches", "asshole", "pissed", "whores", "shitty"]) assert.equal(cleanText(s).length, s.length);
});
test("cleanText masks slurs", () => {
  assert.equal(cleanText("a nigger and a faggot"), "a n***** and a f*****");
  assert.equal(cleanText("he called her a cunt"), "he called her a c***");
});
test("cleanText has no false positives (Scunthorpe problem)", () => {
  const ok = ["Scunthorpe", "class", "classic", "assess", "assassin", "passage", "Dickens", "Charles Dickens wrote it", "cocktail", "peacock", "Essex", "Sussex", "shiitake", "Pissarro", "bassist",
    "Hancock", "Cockburn", "grassland", "massive", "Moby Dick", "Dick Whittington", "analysis", "therapist", "button", "mishit", "Penistone", "Lightwater", "arsenic", "farce", "scrap", "crappie",
    "dyke construction in the Netherlands", "a chink in the armour", "retarded growth rate", "hello world", "The ass and the ox", "hell and back"];
  for (const s of ok) assert.equal(cleanText(s), s, s);
});
test("cleanText: lower-case dick is masked, names are not", () => {
  assert.equal(cleanText("a dick move"), "a d*** move");
  assert.equal(cleanText("Dick said hello"), "Dick said hello");
});
test("cleanText: odd inputs", () => {
  assert.equal(cleanText(""), "");
  assert.equal(cleanText(null), null);
  assert.equal(cleanText(42), 42);
  assert.equal(cleanText("   "), "   ");
  assert.equal(cleanText("fuck fuck fuck"), "f*** f*** f***");
  assert.equal(cleanText("Don’t be a bastard—really"), "Don’t be a b******—really");
  assert.equal(cleanText("ünïcode ñ fuck ü"), "ünïcode ñ f*** ü");
});
test("hasProfanity", () => { assert.ok(hasProfanity("oh shit")); assert.ok(!hasProfanity("Scunthorpe class")); assert.ok(!hasProfanity(null)); });

test("bleepSegments splits around swear words and round-trips", () => {
  const segs = bleepSegments("Oh shit, that was a fucking lot.");
  assert.deepEqual(segs, [{ text: "Oh " }, { bleep: true, word: "shit" }, { text: ", that was a " }, { bleep: true, word: "fucking" }, { text: " lot." }]);
  assert.equal(segs.map((s) => (s.bleep ? s.word : s.text)).join(""), "Oh shit, that was a fucking lot.");
  assert.deepEqual(bleepSegments("Clean sentence."), [{ text: "Clean sentence." }]);
  assert.deepEqual(bleepSegments("shit"), [{ bleep: true, word: "shit" }]);
  assert.deepEqual(bleepSegments(""), []);
});

test("bleepPcm is a 1 kHz tone between short pauses", () => {
  const sr = 24000, pcm = bleepPcm(sr);
  assert.ok(pcm.length > sr * 0.3 && pcm.length < sr * 0.6);
  assert.equal(pcm[0], 0);
  assert.equal(pcm[pcm.length - 1], 0);
  const pad = Math.round(sr * 0.07);
  assert.ok(pcm.slice(0, pad).every((x) => x === 0), "leading pause");
  // count upward zero crossings in the tone: ~ freq * duration
  const tone = pcm.slice(pad, pcm.length - pad);
  let up = 0;
  for (let i = 1; i < tone.length; i++) if (tone[i - 1] < 0 && tone[i] >= 0) up++;
  const dur = tone.length / sr;
  assert.ok(Math.abs(up / dur - 1000) < 25, "frequency " + up / dur);
  assert.ok(Math.max(...tone) > 0.2 && Math.max(...tone) < 0.4, "audible but not loud");
  assert.equal(bleepPcm(sr, { freq: 440 }).length, pcm.length);
});

test("isAdult understands the flags of each source", () => {
  assert.ok(isAdult({ nsfw: true }));                       // PeerTube
  assert.ok(isAdult({ nsfw: "true" }));
  assert.ok(isAdult({ adult: true }));
  assert.ok(isAdult({ explicit: 1 }));
  assert.ok(isAdult({ isExplicit: true }));
  assert.ok(isAdult({ trackExplicitness: "explicit" }));    // iTunes
  assert.ok(isAdult({ collectionExplicitness: "explicit" }));
  assert.ok(isAdult({ collection: ["opensource_movies", "adultcdroms"] }));       // Archive.org (array)
  assert.ok(isAdult({ collection: "community;nsfw_stuff" }));                       // Archive.org (string)
  assert.ok(isAdult({ subject: ["Erotica", "Fiction"] }));
  assert.ok(isAdult({ tags: "music, explicit" }));
  assert.ok(!isAdult({ nsfw: false }));
  assert.ok(!isAdult({ nsfw: "false", explicit: 0, adult: "no" }));
  assert.ok(!isAdult({ trackExplicitness: "notExplicit" }));
  assert.ok(!isAdult({ trackExplicitness: "cleaned" }));
  assert.ok(!isAdult({ collection: ["prelinger", "feature_films", "classics"], subject: "Documentary" }));
  assert.ok(!isAdult(null) && !isAdult(undefined) && !isAdult("nsfw") && !isAdult({}));
});

test("Clean mode setting: on by default, off when the shared setting says so", () => {
  assert.equal(cleanMode(), true);
  assert.equal(cleanIf("shit"), "s***");
  globalThis.localStorage = { getItem: (k) => (k === "freecore.clean" ? "false" : null) };
  assert.equal(cleanMode(), false);
  assert.equal(cleanIf("shit"), "shit");
  assert.deepEqual(hideAdult([{ nsfw: true }, { nsfw: false }]), [{ nsfw: true }, { nsfw: false }]);
  globalThis.localStorage = { getItem: () => "true" };
  assert.equal(cleanMode(), true);
  assert.deepEqual(hideAdult([{ nsfw: true }, { nsfw: false }]), [{ nsfw: false }]);
  assert.deepEqual(hideAdult([{ meta: { adult: 1 } }, { meta: {} }], (x) => x.meta), [{ meta: {} }]);
  delete globalThis.localStorage;
});

test("mild swearing (damn, dammit) is masked as whole words only", async () => {
  const { cleanText } = await import("../core/clean.js");
  const assert = (await import("node:assert/strict")).default;
  assert.equal(cleanText("damn it, dammit"), "d*** it, d*****");
  assert.equal(cleanText("Amsterdam, condemn"), "Amsterdam, condemn");
});
