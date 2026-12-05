// Tests for core/voice.js + core/voice-text.js: sentence splitting, textbook
// normalisation, the voice list shape (fake speechSynthesis), and the reader state
// machine driven by a fake engine and a fake AudioContext.
//   node --test tools/test-voice.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { splitIntoSegments, normalizeForSpeech, chunkForSynthesis, romanToInt, estimateWordTimes } from "../core/voice-text.js";

/* ------------------------------------------------------------ splitIntoSegments */

test("splitIntoSegments: abbreviations, initials, decimals don't split", () => {
  const s = splitIntoSegments("Dr. Smith met Mrs. Jones at 3 p.m. on Jan. 5. They discussed Fig. 3.2 and e.g. the U.S. economy. J. K. Rowling wrote it. Pi is 3.14159 roughly.");
  assert.deepEqual(s, [
    "Dr. Smith met Mrs. Jones at 3 p.m. on Jan. 5.",
    "They discussed Fig. 3.2 and e.g. the U.S. economy.",
    "J. K. Rowling wrote it.",
    "Pi is 3.14159 roughly.",
  ]);
});

test("splitIntoSegments: questions, exclamations, quotes, ellipsis", () => {
  assert.deepEqual(splitIntoSegments("Is it true? Yes! \"Go now.\" She left."), ["Is it true?", "Yes!", "\"Go now.\"", "She left."]);
  assert.deepEqual(splitIntoSegments("Wait... What? Fine."), ["Wait...", "What?", "Fine."]);
  assert.deepEqual(splitIntoSegments("See pp. 12–15 for details, etc. The end."), ["See pp. 12–15 for details, etc.", "The end."]);
  assert.deepEqual(splitIntoSegments("Smith et al. found it. It works, i.e. it runs."), ["Smith et al. found it.", "It works, i.e. it runs."]);
});

test("splitIntoSegments: headings, paragraphs, lists", () => {
  const t = "Chapter IV\nThe Cell\n\nCells are small. They divide.\n\nKey points:\n1. Cells are small.\n2. They divide, i.e. split.\n- Bullet one\n- Bullet two\n\n# Summary\nDone.";
  assert.deepEqual(splitIntoSegments(t), ["Chapter IV", "The Cell", "Cells are small.", "They divide.", "Key points:", "1. Cells are small.", "2. They divide, i.e. split.", "- Bullet one", "- Bullet two", "Summary", "Done."]);
});

test("splitIntoSegments: hard-wrapped / OCR text is joined, hyphenation repaired", () => {
  const t = "The mitochondria is the power-\nhouse of the cell and pro-\nduces energy\nfor the cell. Next sentence.";
  assert.deepEqual(splitIntoSegments(t), ["The mitochondria is the powerhouse of the cell and produces energy for the cell.", "Next sentence."]);
});

test("splitIntoSegments: edge cases", () => {
  assert.deepEqual(splitIntoSegments(""), []);
  assert.deepEqual(splitIntoSegments(null), []);
  assert.deepEqual(splitIntoSegments("   \n\n  "), []);
  assert.deepEqual(splitIntoSegments("No final punctuation"), ["No final punctuation"]);
  assert.deepEqual(splitIntoSegments("... --- ..."), []);
  assert.deepEqual(splitIntoSegments("Version 2. Then 3."), ["Version 2.", "Then 3."]);
  assert.deepEqual(splitIntoSegments("It costs $3.50. Cheap."), ["It costs $3.50.", "Cheap."]);
  assert.deepEqual(splitIntoSegments("Visit https://example.com/a.b now. Ok."), ["Visit https://example.com/a.b now.", "Ok."]);
  // CRLF and non-breaking spaces
  assert.deepEqual(splitIntoSegments("One.\r\n\r\nTwo words."), ["One.", "Two words."]);
});

test("splitIntoSegments: long sentences are cut at clause boundaries, each <= 260 chars", () => {
  const long = Array.from({ length: 30 }, (_, i) => `clause number ${i} goes here`).join(", ") + ".";
  const s = splitIntoSegments(long);
  assert.ok(s.length > 1);
  for (const x of s) assert.ok(x.length <= 260, x.length);
  assert.equal(s.join(" ").replace(/\s+/g, " "), long);
  assert.deepEqual(chunkForSynthesis("short", 260), ["short"]);
  const cut = chunkForSynthesis("a".repeat(600), 200);
  assert.equal(cut.join(""), "a".repeat(600));
});

/* ------------------------------------------------------------ normalisation */

test("normalizeForSpeech: textbook references", () => {
  const n = (s, o) => normalizeForSpeech(s, o);
  assert.equal(n("See Fig. 3.2."), "See figure 3 point 2.");
  assert.equal(n("As in Figs. 2–3"), "As in figures 2 to 3");
  assert.equal(n("Eq. (4) holds"), "equation 4 holds");
  assert.equal(n("See Sec. 4.1.2 and p. 7."), "See section 4 point 1 point 2 and page 7.");
  assert.equal(n("Read pp. 12–15"), "Read pages 12 to 15");
  assert.equal(n("Many, e.g. cats, i.e. pets, etc. are here"), "Many, for example cats, that is pets, et cetera are here");
  assert.equal(n("Dr. Smith and Prof. Lee"), "Doctor Smith and Professor Lee");
  assert.equal(n("cf. Table 2 vs. Table 3"), "compare Table 2 versus Table 3");
});

test("normalizeForSpeech: maths symbols", () => {
  const n = normalizeForSpeech;
  assert.equal(n("x² + y² ≤ r²"), "x squared plus y squared is less than or equal to r squared");
  assert.equal(n("3 × 4 ÷ 2 ≈ 6"), "3 times 4 divided by 2 is approximately 6");
  assert.equal(n("√x"), "the square root of x");
  assert.equal(n("√(a+b)"), "the square root of a plus b");
  assert.equal(n("a ≠ b, c ≥ d"), "a is not equal to b, c is greater than or equal to d");
  assert.equal(n("10³ and 2⁴"), "10 cubed and 2 to the power of 4");
  assert.equal(n("x^2 and e^(-3)"), "x squared and e to the power of minus 3");
  assert.equal(n("H₂O"), "H 2O");
  assert.equal(n("5 ± 0.1"), "5 plus or minus 0.1");
  assert.equal(n("θ = 2π"), "theta equals 2 pi");
  assert.equal(n("50% of 37°C"), "50 percent of 37 degrees Celsius");
});

test("normalizeForSpeech: units", () => {
  const n = normalizeForSpeech;
  assert.equal(n("A 5 km run at 1 m/s weighing 1 kg."), "A 5 kilometers run at 1 meter per second weighing 1 kilogram.");
  assert.equal(n("It took 3 s and 2 h."), "It took 3 seconds and 2 hours.");
  assert.equal(n("250 mL of water, 9.8 m/s²"), "250 milliliters of water, 9.8 meters per second squared");
  assert.equal(n("1 in 3 people"), "1 in 3 people");
  assert.equal(n("120 V at 60 Hz"), "120 volts at 60 hertz");
});

test("normalizeForSpeech: Roman numerals, citations, links", () => {
  const n = normalizeForSpeech;
  assert.equal(n("Chapter XII"), "Chapter 12");
  assert.equal(n("Part iv of Book II"), "Part 4 of Book 2");
  assert.equal(n("World War II ended"), "World War 2 ended");
  assert.equal(n("I think so"), "I think so");
  assert.equal(n("Chapter I"), "Chapter 1");
  assert.equal(n("XII. The Return", { heading: true }), "12. The Return");
  assert.equal(n("I. Introduction", { heading: true }), "I. Introduction"); // ambiguous, left alone
  assert.equal(n("as shown [12] and [3, 4] or [5–7]."), "as shown and or.");
  assert.equal(n("as shown [12].", { citations: "keep" }), "as shown [12].");
  assert.equal(n("see https://www.example.org/path?q=1 today"), "see example.org today");
  assert.equal(romanToInt("XIV"), 14);
  assert.equal(romanToInt("IIII"), null);
  assert.equal(romanToInt("MCMXCIX"), 1999);
  assert.equal(romanToInt("hello"), null);
});

test("estimateWordTimes covers 0..1 in order", () => {
  const w = estimateWordTimes("Hello there, big world.");
  assert.equal(w.length, 4);
  assert.equal(w[0].t0, 0);
  assert.ok(Math.abs(w[3].t1 - 1) < 1e-9);
  for (let i = 1; i < w.length; i++) assert.ok(w[i].t0 >= w[i - 1].t0 && w[i].charIndex > w[i - 1].charIndex);
});

/* ------------------------------------------------------------ voice listing */

function fakeSpeech(voices) {
  const spoken = [];
  const ss = {
    speaking: false,
    getVoices: () => voices,
    addEventListener() {}, removeEventListener() {},
    cancel() { const u = ss.current; ss.current = null; if (u && u.onerror) u.onerror({ error: "interrupted" }); },
    speak(u) {
      spoken.push(u);
      ss.current = u;
      setTimeout(() => { if (ss.current !== u) return; u.onstart && u.onstart(); u.onboundary && u.onboundary({ name: "word", charIndex: 0, charLength: 3 }); setTimeout(() => { if (ss.current === u) { ss.current = null; u.onend && u.onend(); } }, 15); }, 5);
    },
  };
  return { ss, spoken };
}
globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
const SYS = [
  { name: "Microsoft David - English (United States)", lang: "en-US", localService: true, voiceURI: "Microsoft David - English (United States)", default: true },
  { name: "Microsoft Hazel - English (United Kingdom)", lang: "en-GB", localService: true, voiceURI: "Microsoft Hazel - English (United Kingdom)" },
  { name: "Microsoft Aria Online (Natural) - English (United States)", lang: "en-US", localService: false, voiceURI: "Microsoft Aria Online (Natural) - English (United States)" },
  { name: "Google US English", lang: "en-US", localService: false, voiceURI: "Google US English" },
];
const sp = fakeSpeech(SYS);
globalThis.speechSynthesis = sp.ss;

const voice = await import("../core/voice.js");

test("listVoices shape: Kokoro voices + offline system voices only by default", async () => {
  const vs = await voice.listVoices();
  const kok = vs.filter((v) => v.engine === "kokoro");
  assert.equal(kok.length, 28);
  for (const v of vs) {
    for (const k of ["id", "name", "engine", "lang", "gender", "accent", "quality", "sizeMB", "ready"]) assert.ok(k in v, `${v.id} missing ${k}`);
    assert.ok(["kokoro", "piper", "system"].includes(v.engine));
    assert.ok(["neural", "standard"].includes(v.quality));
    assert.equal(typeof v.ready, "boolean");
    assert.equal(typeof v.sizeMB, "number");
    assert.ok(v.id.startsWith(v.engine + ":"));
  }
  assert.ok(kok.every((v) => v.quality === "neural" && !v.ready && v.sizeMB > 90 && v.sizeMB < 95));
  assert.ok(kok.some((v) => v.recommended && v.id === "kokoro:af_heart"));
  assert.deepEqual(new Set(kok.map((v) => v.accent)), new Set(["American", "British"]));
  assert.deepEqual(new Set(kok.map((v) => v.gender)), new Set(["female", "male"]));
  const sys = vs.filter((v) => v.engine === "system");
  assert.deepEqual(sys.map((v) => v.name), ["David", "Hazel"]);
  assert.equal(sys[0].gender, "male");
  assert.equal(sys[1].gender, "female");
  assert.equal(sys[1].accent, "British");
  assert.ok(sys.every((v) => v.ready && v.quality === "standard"));
});

test("listVoices({ online: true }) adds online system voices, clearly labelled", async () => {
  const vs = await voice.listVoices({ online: true });
  const on = vs.filter((v) => v.online);
  assert.equal(on.length, 2);
  assert.ok(on.every((v) => /\(online\)$/.test(v.name)));
});

/* ------------------------------------------------------------ reader with a fake engine */

const SCALE = 5; // fake audio clock runs 5x real time
function fakeAudioContext() {
  const t0 = Date.now();
  const ctx = {
    state: "running",
    get currentTime() { return ((Date.now() - t0) / 1000) * SCALE; },
    destination: { kind: "destination" },
    started: [],
    resume: async () => {},
    createGain: () => ({ gain: { value: 1 }, connect() {}, disconnect() {} }),
    createBuffer: (ch, len, sr) => { const d = new Float32Array(len); return { duration: len / sr, getChannelData: () => d }; },
    createBufferSource() {
      const src = {
        buffer: null, onended: null, timer: null, connect() {}, disconnect() {},
        start(when, off = 0) {
          ctx.started.push({ when, off, dur: src.buffer.duration });
          const endIn = (when + src.buffer.duration - off - ctx.currentTime) / SCALE * 1000;
          src.timer = setTimeout(() => src.onended && src.onended(), Math.max(0, endIn));
        },
        stop() { clearTimeout(src.timer); },
      };
      return src;
    },
  };
  return ctx;
}
function fakeEngine({ delay = 10, fail = null } = {}) {
  const calls = [];
  return {
    calls,
    synth(text, voiceKey, speed) {
      calls.push({ text, voiceKey, speed });
      return new Promise((res, rej) => setTimeout(() => {
        if (fail && fail(text)) { rej(new Error("boom")); return; }
        const pcm = new Float32Array(Math.round(24000 * 0.4)).fill(0.2); // 0.4 s of "speech"
        res({ pcm, sr: 24000 });
      }, delay));
    },
  };
}
function record(r) {
  const log = { states: [], segments: [], progress: [], words: [] };
  r.on("state", (s) => log.states.push(s));
  r.on("segment", (i) => log.segments.push(i));
  r.on("progress", (f) => log.progress.push(f));
  r.on("word", (w) => log.words.push(w));
  return log;
}
const until = (fn, ms = 8000) => new Promise((res, rej) => {
  const t0 = Date.now();
  const iv = setInterval(() => { if (fn()) { clearInterval(iv); res(); } else if (Date.now() - t0 > ms) { clearInterval(iv); rej(new Error("timeout")); } }, 5);
});
const SEGS = ["First sentence here.", "Second one, Fig. 2.1.", "Third: x² ≤ 4.", "Fourth and last."];

test("reader plays all segments in order, gapless queue, then ends", async () => {
  voice._internal.audioCache.clear();
  const eng = fakeEngine();
  const ctx = fakeAudioContext();
  const r = voice.createReader({ voice: "kokoro:bf_emma", engine: eng, audioContext: ctx, tickMs: 10 });
  assert.ok(r.output && r.output.gain, "neural reader exposes a GainNode");
  const log = record(r);
  r.load(SEGS);
  assert.equal(r.state, "idle");
  r.play();
  await until(() => r.state === "ended");
  assert.equal(log.states[0], "loading");
  assert.ok(log.states.includes("playing"));
  assert.equal(log.states.at(-1), "ended");
  assert.deepEqual(log.segments, [0, 1, 2, 3]);
  assert.equal(log.progress.at(-1), 1);
  for (let i = 1; i < log.progress.length; i++) assert.ok(log.progress[i] >= log.progress[i - 1] - 1e-9, "progress never goes back");
  assert.ok(log.words.length > 0 && log.words.every((w) => w.estimated && typeof w.charIndex === "number"));
  // engine got normalised text and the voice key
  assert.ok(eng.calls.every((c) => c.voiceKey === "bf_emma" && c.speed === 1));
  assert.ok(eng.calls.some((c) => c.text === "Second one, figure 2 point 1."));
  assert.ok(eng.calls.some((c) => c.text === "Third: x squared is less than or equal to 4."));
  // sources were scheduled back to back with a sentence pause, never overlapping
  const st = ctx.started;
  for (let i = 1; i < st.length; i++) assert.ok(st[i].when >= st[i - 1].when + st[i - 1].dur - 1e-6, "no overlap");
  r.destroy();
});

test("reader pause / resume / seek / speed / cache", async () => {
  voice._internal.audioCache.clear();
  const eng = fakeEngine({ delay: 20 });
  const r = voice.createReader({ voice: "kokoro:af_heart", engine: eng, audioContext: fakeAudioContext(), tickMs: 10 });
  const log = record(r);
  r.load(SEGS);
  r.play();
  await until(() => log.segments.includes(1));
  r.pause();
  assert.equal(r.state, "paused");
  const segAtPause = r.index;
  const n = log.segments.length;
  await new Promise((res) => setTimeout(res, 250));
  assert.equal(log.segments.length, n, "nothing plays while paused");
  r.play();
  await until(() => r.state === "playing");
  await until(() => r.index > segAtPause || r.state === "ended");
  // seek back to 0 while playing: cached audio means no new synthesis for segment 0
  const before = eng.calls.filter((c) => c.text === "First sentence here.").length;
  r.seek(0);
  await until(() => log.segments.at(-1) === 0);
  assert.equal(eng.calls.filter((c) => c.text === "First sentence here.").length, before, "segment 0 came from the LRU cache");
  // speed change: later synthesis uses the new speed
  r.setSpeed(1.5);
  assert.equal(r.speed, 1.5);
  await until(() => r.state === "ended");
  assert.ok(eng.calls.some((c) => c.speed === 1.5));
  assert.equal(log.states.at(-1), "ended");
  // play again after the end starts over
  r.play();
  await until(() => log.segments.filter((s) => s === 0).length >= 3);
  r.stop();
  assert.equal(r.state, "ended");
  r.destroy();
});

test("reader load({ startAt }), seek while paused, stop", async () => {
  voice._internal.audioCache.clear();
  const r = voice.createReader({ voice: "kokoro:af_heart", engine: fakeEngine(), audioContext: fakeAudioContext(), tickMs: 10 });
  const log = record(r);
  r.load(SEGS, { startAt: 2 });
  assert.equal(r.index, 2);
  r.seek(3);
  assert.equal(r.state, "idle");
  assert.equal(r.index, 3);
  r.play();
  await until(() => r.state === "ended");
  assert.deepEqual(log.segments.filter((x) => x !== 3 || true).at(-1), 3);
  assert.ok(!log.segments.includes(0) && !log.segments.includes(1) && !log.segments.includes(2));
  r.destroy();
});

test("reader reports engine errors as state 'error'", async () => {
  voice._internal.audioCache.clear();
  const r = voice.createReader({ voice: "kokoro:af_heart", engine: fakeEngine({ fail: (t) => /Second/.test(t) }), audioContext: fakeAudioContext(), tickMs: 10 });
  const errs = [];
  r.on("error", (e) => errs.push(e));
  r.load(SEGS).play();
  await until(() => r.state === "error");
  assert.equal(errs.length, 1);
  r.destroy();
});

test("reader with a system voice: speechSynthesis, word events, output null, switching voice", async () => {
  sp.spoken.length = 0;
  const r = voice.createReader({ voice: "system:Microsoft David - English (United States)", speed: 1.25 });
  assert.equal(r.output, null);
  const log = record(r);
  r.load(SEGS).play();
  await until(() => r.state === "ended");
  assert.deepEqual(log.segments, [0, 1, 2, 3]);
  assert.ok(log.words.length >= 4);
  assert.equal(sp.spoken.length, 4);
  assert.equal(sp.spoken[0].rate, 1.25);
  assert.equal(sp.spoken[0].voice.name, SYS[0].name);
  assert.equal(sp.spoken[1].text, "Second one, figure 2 point 1.");
  // switch to a neural (fake) voice mid-way is covered by setVoice: here just check it changes id and output
  r.setVoice("kokoro:af_heart");
  assert.equal(r.voice, "kokoro:af_heart");
  r.destroy();
});

test("splitIntoSegments + reader accept plain text in load()", async () => {
  voice._internal.audioCache.clear();
  const r = voice.createReader({ voice: "kokoro:af_heart", engine: fakeEngine(), audioContext: fakeAudioContext(), tickMs: 10 });
  r.load("One. Two. Three.");
  assert.deepEqual(r.segments, ["One.", "Two.", "Three."]);
  r.destroy();
});

test("trimSilence keeps speech, trims ends, pauseAfter is longer for headings", () => {
  const { trimSilence, pauseAfter } = voice._internal;
  const pcm = new Float32Array(24000);
  pcm.fill(0.3, 6000, 18000);
  const t = trimSilence(pcm, 24000);
  assert.ok(t.length > 12000 && t.length < 15000, t.length);
  assert.equal(trimSilence(new Float32Array(100), 24000).length, 0);
  assert.ok(pauseAfter("Chapter One") > pauseAfter("A sentence."));
});

/* ------------------------------------------------------------ Clean mode: swear words become a bleep */

test("clean reader: a swear word is never sent to the engine; a 1 kHz bleep plays through the output instead", async () => {
  voice._internal.audioCache.clear();
  const eng = fakeEngine();
  const ctx = fakeAudioContext();
  const made = [];
  const cb = ctx.createBuffer;
  ctx.createBuffer = (ch, len, sr) => { const b = cb(ch, len, sr); made.push({ len, sr, data: b.getChannelData(0) }); return b; };
  const connected = [];
  ctx.createGain = () => ({ gain: { value: 1 }, connect(d) { connected.push(d); }, disconnect() {} });
  const dest = { kind: "mix-bus" };
  const r = voice.createReader({ voice: "kokoro:af_heart", engine: eng, audioContext: ctx, destination: dest, tickMs: 10, clean: true });
  assert.equal(r.clean, true);
  r.load(["Well, this is some bullshit, my friend.", "A clean sentence."]);
  r.play();
  await until(() => r.state === "ended");
  const said = eng.calls.map((c) => c.text).join(" | ");
  assert.ok(!/bullshit/i.test(said), said);
  assert.ok(eng.calls.some((c) => /^Well, this is some/.test(c.text)) && eng.calls.some((c) => /, my friend\.$/.test(c.text)), said);
  assert.ok(eng.calls.every((c) => !c.text.includes("\u0007")), "the marker never reaches the engine");
  const bleep = made.find((m) => (m.sr === 24000 && m.data.some((x) => x !== 0) && Math.abs(m.len / m.sr - 0.42) < 0.005));
  assert.ok(bleep, "a bleep buffer was scheduled");
  let up = 0;
  for (let i = 1; i < bleep.data.length; i++) if (bleep.data[i - 1] < 0 && bleep.data[i] >= 0) up++;
  assert.ok(Math.abs(up / (0.28) - 1000) < 40, "about 1 kHz");
  assert.ok(connected.includes(dest), "the reader's output is connected to the destination (the bleep goes through it)");
  assert.ok(ctx.started.length >= 4, "speech, bleep, speech, next sentence");
  r.destroy();
});

test("clean reader: Clean mode off speaks the word; the setting is read live", async () => {
  voice._internal.audioCache.clear();
  const eng = fakeEngine();
  const r = voice.createReader({ voice: "kokoro:af_heart", engine: eng, audioContext: fakeAudioContext(), tickMs: 10, clean: false });
  r.load(["This is bullshit."]);
  r.play();
  await until(() => r.state === "ended");
  assert.ok(eng.calls.some((c) => /bullshit/.test(c.text)));
  r.destroy();
  // no explicit option: follows localStorage "freecore.clean" (default on)
  globalThis.localStorage = { getItem: (k) => (k === "freecore.clean" ? "true" : null) };
  voice._internal.audioCache.clear();
  const eng2 = fakeEngine();
  const r2 = voice.createReader({ voice: "kokoro:af_heart", engine: eng2, audioContext: fakeAudioContext(), tickMs: 10 });
  r2.load(["This is bullshit."]).play();
  await until(() => r2.state === "ended");
  assert.ok(eng2.calls.every((c) => !/bullshit/.test(c.text)));
  r2.destroy();
  delete globalThis.localStorage;
});

test("clean reader with a system voice: clean parts are spoken, the swear word is replaced by a beep, the segment still advances", async () => {
  sp.spoken.length = 0;
  const r = voice.createReader({ voice: "system:Microsoft David - English (United States)", clean: true });
  const log = record(r);
  r.load(["You are a fucking genius.", "Next one."]).play();
  await until(() => r.state === "ended", 12000);
  assert.deepEqual(log.segments, [0, 1]);
  const texts = sp.spoken.map((u) => u.text);
  assert.ok(texts.every((t) => !/fuck/i.test(t)), texts.join("|"));
  assert.ok(texts.includes("You are a ") && texts.includes(" genius.") && texts.includes("Next one."), texts.join("|"));
  r.destroy();
});

test("resolveVoice: a ready voice is kept, an undownloaded natural voice falls back to a device voice", async () => {
  assert.equal(await voice.resolveVoice("system:Microsoft Hazel - English (United Kingdom)"), "system:Microsoft Hazel - English (United Kingdom)");
  assert.equal(await voice.resolveVoice("Microsoft Hazel - English (United Kingdom)"), "system:Microsoft Hazel - English (United Kingdom)");
  assert.equal(await voice.resolveVoice("kokoro:af_heart"), "system:Microsoft David - English (United States)");
  assert.equal(await voice.resolveVoice(), "system:Microsoft David - English (United States)");
});
