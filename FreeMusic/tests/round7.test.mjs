// Round 7 tests: typed seek targets, sleep fade, long-track resume, skip
// detection, queue time left / duplicates, silence trimming, the volume
// limit, genre EQ presets, .lrc sidecar matching, the listening-log CSV and
// the new "skips" smart-playlist field.
// Run: node --test FreeMusic/tests/round7.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseSeekTarget, digitSeek, sleepFadeMul, songsLeftAfterEnd, resumePoint, resumeToSave, LONG_TRACK_SEC, isSkip,
  queueTimeLeft, duplicateIndexes, silenceTrim, cappedVolume, presetForGenre, GENRE_EQ_DEFAULT, sidecarKey, matchSidecars, playsToCSV,
} from "../playmath.js";
import { testCondition, sortTracks, FIELDS } from "../rules.js";

test("seek input: clock times, seconds, units, percent and relative jumps", () => {
  assert.equal(parseSeekTarget("1:23", 300), 83);
  assert.equal(parseSeekTarget("01:02:03", 7200), 3723);
  assert.equal(parseSeekTarget("90", 300), 90);
  assert.equal(parseSeekTarget("50%", 300), 150);
  assert.equal(parseSeekTarget("2m", 300), 120);
  assert.equal(parseSeekTarget("1m30s", 300), 90);
  assert.equal(parseSeekTarget("1 h 2 min", 7200), 3720);
  assert.equal(parseSeekTarget("+30", 300, 100), 130);
  assert.equal(parseSeekTarget("-15", 300, 10), 0, "never before the start");
  assert.equal(parseSeekTarget("1:2,5", 300), 62.5, "decimal comma");
  assert.equal(parseSeekTarget("99:00", 300), 299.5, "clamped just before the end");
  assert.equal(parseSeekTarget("150%", 300), 299.5);
  assert.equal(parseSeekTarget("50%", Infinity), null, "percent needs a known length");
  assert.equal(parseSeekTarget("soon", 300), null);
  assert.equal(parseSeekTarget("", 300), null);
  assert.equal(parseSeekTarget("1:99", 300), null, "seconds field over 99 is not a time");
});

test("number keys jump to tenths of the song", () => {
  assert.equal(digitSeek(0, 200), 0);
  assert.equal(digitSeek("5", 200), 100);
  assert.equal(digitSeek(9, 200), 180);
  assert.equal(digitSeek(5, Infinity), null, "live radio");
  assert.equal(digitSeek("x", 200), null);
});

test("sleep timer fade: full volume until the fade, then down to silence", () => {
  assert.equal(sleepFadeMul(60000, 15000), 1);
  assert.equal(sleepFadeMul(15000, 15000), 1);
  assert.equal(sleepFadeMul(0, 15000), 0);
  const mid = sleepFadeMul(7500, 15000);
  assert.ok(mid > 0.6 && mid < 0.8, "equal-power curve keeps it audible half way: " + mid);
  assert.ok(sleepFadeMul(1000, 300000) < sleepFadeMul(200000, 300000), "monotonic");
  assert.equal(sleepFadeMul(5000, 0), 1, "no fade: full volume until the end");
  assert.equal(sleepFadeMul(0, 0), 0);
  assert.equal(songsLeftAfterEnd(3), 2);
  assert.equal(songsLeftAfterEnd(0), 0);
});

test("long tracks: resume only for 20+ minute tracks, not near either end", () => {
  const long = LONG_TRACK_SEC + 600;
  assert.equal(resumePoint(600, long), 597, "a few seconds of context");
  assert.equal(resumePoint(600, 300), 0, "short songs always start at 0");
  assert.equal(resumePoint(30, long), 0, "barely started");
  assert.equal(resumePoint(long - 30, long), 0, "finished: start over");
  assert.equal(resumeToSave(600.4, long), 600);
  assert.equal(resumeToSave(20, long), null);
  assert.equal(resumeToSave(long - 10, long), null);
  assert.equal(resumeToSave(100, 300), null);
});

test("skips: early manual Next counts, late or short ones don't", () => {
  assert.equal(isSkip(10, 240), true);
  assert.equal(isSkip(100, 240), true, "before half");
  assert.equal(isSkip(150, 240), false, "past half");
  assert.equal(isSkip(235, 240), false, "the last seconds");
  assert.equal(isSkip(5, 15), false, "jingles / very short tracks");
  assert.equal(isSkip(5, Infinity), true, "unknown end is judged by the 30 s rule");
});

test("queue time left skips radio and unknown lengths and honours speed", () => {
  const q = [{ id: "a", duration: 200 }, { id: "b", duration: 100 }, { id: "r", kind: "radio" }, { id: "c" }];
  assert.deepEqual(queueTimeLeft(q, 0, 50), { sec: 250, unknown: 2 });
  assert.deepEqual(queueTimeLeft(q, 1, 0, 2), { sec: 50, unknown: 2 });
  assert.deepEqual(queueTimeLeft([], 0), { sec: 0, unknown: 0 });
});

test("queue duplicates keep the current entry and the first copy", () => {
  const q = ["a", "b", "a", "c", "b", "a"].map((id) => ({ id }));
  assert.deepEqual(duplicateIndexes(q, 0), [2, 4, 5]);
  assert.deepEqual(duplicateIndexes(q, 2), [0, 4, 5], "the playing copy stays even if an earlier one exists");
  assert.deepEqual(duplicateIndexes([{ id: "x" }], 0), []);
});

test("silence trim from the stored waveform", () => {
  const peaks = new Uint8Array(100).fill(120);
  for (let i = 0; i < 10; i++) peaks[i] = 0;          // 10 % silent intro
  for (let i = 85; i < 100; i++) peaks[i] = 2;        // 15 % near-silent outro
  const r = silenceTrim(peaks, 200);
  assert.equal(r.start, 18, "one bin of margin before the music");
  assert.equal(r.end, 172, "one bin of margin after");
  assert.deepEqual(silenceTrim(new Uint8Array(100).fill(100), 200), { start: 0, end: null }, "no silence");
  assert.deepEqual(silenceTrim(new Uint8Array(100), 200), { start: 0, end: null }, "all silent: untouched");
  const tiny = new Uint8Array(100).fill(100); tiny[0] = 0;
  assert.deepEqual(silenceTrim(tiny, 30), { start: 0, end: null }, "under the minimum trim");
  const hidden = new Uint8Array(100).fill(100); for (let i = 40; i < 100; i++) hidden[i] = 0;
  assert.equal(silenceTrim(hidden, 600).end, null, "very long silences (hidden tracks) are left alone");
  assert.deepEqual(silenceTrim(null, 200), { start: 0, end: null });
});

test("volume limit", () => {
  assert.equal(cappedVolume(0.9, 0.6), 0.6);
  assert.equal(cappedVolume(0.3, 0.6), 0.3);
  assert.equal(cappedVolume(0.9, 1), 0.9);
  assert.equal(cappedVolume(0.9, 0), 0.9, "a broken cap means no cap");
  assert.equal(cappedVolume(-1, 1), 0);
});

test("genre EQ presets", () => {
  assert.equal(presetForGenre("Classical"), "classical");
  assert.equal(presetForGenre("Baroque; Chamber"), "classical");
  assert.equal(presetForGenre("Hip-Hop"), "hiphop");
  assert.equal(presetForGenre("Deep House"), "electronic");
  assert.equal(presetForGenre("Indie Rock"), "rock");
  assert.equal(presetForGenre("Bluegrass"), "acoustic");
  assert.equal(presetForGenre(""), null);
  assert.equal(presetForGenre("Polka"), null);
  assert.equal(presetForGenre("", GENRE_EQ_DEFAULT, { spoken: true }), "podcast");
  assert.equal(presetForGenre("jazz", [["jazz", "bass"]]), "bass", "custom rules");
  assert.equal(presetForGenre("x", [["", "bass"]]), null, "empty patterns never match");
});

test(".lrc sidecars match by folder + name, then by a unique name", () => {
  assert.equal(sidecarKey("Music\\A\\01 Song.FLAC"), "music/a/01 song");
  const tracks = [
    { id: "1", path: "Music/A/01 Song.flac" },
    { id: "2", path: "Music/B/Intro.mp3" },
    { id: "3", path: "Music/C/Intro.mp3" },
    { id: "4", name: "Loose.ogg" },
    { id: "5", path: "Music/D/None.mp3" },
  ];
  const m = matchSidecars(tracks, ["Music/A/01 Song.lrc", "Music/B/Intro.lrc", "Lyrics/Loose.lrc"]);
  assert.equal(m.get("1"), "Music/A/01 Song.lrc");
  assert.equal(m.get("2"), "Music/B/Intro.lrc");
  assert.equal(m.get("3"), "Music/B/Intro.lrc", "unique same-name file elsewhere");
  assert.equal(m.get("4"), "Lyrics/Loose.lrc");
  assert.equal(m.has("5"), false);
  const amb = matchSidecars([{ id: "x", path: "Z/Intro.mp3" }], ["A/Intro.lrc", "B/Intro.lrc"]);
  assert.equal(amb.has("x"), false, "ambiguous names are not guessed");
});

test("listening log CSV: header, escaping and formula guarding", () => {
  const csv = playsToCSV([
    { at: Date.UTC(2026, 0, 2, 3, 4, 5), sec: 61.7, t: { title: 'Say "hi", world', artist: "=SUM(A1)", album: "Line\nbreak", kind: "local", duration: 200.4 } },
    { at: Date.UTC(2026, 0, 3), sec: 120, t: { title: "Jazz FM", artist: "Somewhere", kind: "radio" } },
  ]);
  const lines = csv.split("\r\n");
  assert.equal(lines[0], "played_at,seconds,title,artist,album,kind,duration");
  assert.ok(lines[1].startsWith("2026-01-02T03:04:05.000Z,61,\"Say \"\"hi\"\", world\",'=SUM(A1),\"Line\nbreak\",local,200"));
  assert.ok(csv.includes("Jazz FM,,,radio,"), "stations have no artist");
  assert.ok(csv.endsWith("\r\n"));
  assert.equal(playsToCSV([]), "played_at,seconds,title,artist,album,kind,duration\r\n");
});

test("smart playlists: the skips field and sort", () => {
  assert.ok(FIELDS.skips);
  const ctx = { plays: () => 0, last: () => 0, rating: () => 0, liked: () => false, skips: (id) => ({ a: 3, b: 1 })[id] || 0 };
  assert.equal(testCondition({ field: "skips", cmp: "gte", value: "2" }, { id: "a" }, ctx), true);
  assert.equal(testCondition({ field: "skips", cmp: "gte", value: "2" }, { id: "b" }, ctx), false);
  assert.equal(testCondition({ field: "skips", cmp: "lte", value: "0" }, { id: "z" }, ctx), true);
  assert.deepEqual(sortTracks([{ id: "b" }, { id: "z" }, { id: "a" }], "skips", ctx).map((t) => t.id), ["a", "b", "z"]);
  const old = { plays: () => 0, last: () => 0, rating: () => 0, liked: () => false };
  assert.equal(testCondition({ field: "skips", cmp: "lte", value: "0" }, { id: "a" }, old), true, "contexts without skip data count 0");
});
